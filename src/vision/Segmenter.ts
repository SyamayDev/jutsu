import { ImageSegmenter } from '@mediapipe/tasks-vision';
import { log } from '../app/logger';
import { createTask, type WasmFileset } from './modelLoader';

/** Longest side of the image handed to the selfie segmenter (its model input is 256×256). */
export const SEG_MAX = 256;

export function segmentationSize(vw: number, vh: number): { w: number; h: number } {
  if (vw <= 0 || vh <= 0) return { w: SEG_MAX, h: Math.round((SEG_MAX * 9) / 16) };
  return vw >= vh
    ? { w: SEG_MAX, h: Math.max(16, Math.round((SEG_MAX * vh) / vw)) }
    : { w: Math.max(16, Math.round((SEG_MAX * vw) / vh)), h: SEG_MAX };
}

/**
 * Selfie segmentation on a small copy of the frame (cheap to copy back). The
 * confidence mask is copied inside the callback and every mask is closed, so
 * nothing outlives MediaPipe's buffers.
 */
export class Segmenter {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private lastTs = -Infinity;
  lastMs = 0;
  /** Index of the "person" confidence mask. */
  private readonly personIndex: number;

  private constructor(private readonly seg: ImageSegmenter) {
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: false })!;
    const labels = seg.getLabels().map((l) => l.toLowerCase());
    // selfie_segmenter has a single person channel; multiclass variants put background first.
    const i = labels.findIndex(
      (l) => l.includes('person') || l.includes('selfie') || l.includes('foreground'),
    );
    this.personIndex = labels.length <= 1 ? 0 : i >= 0 ? i : labels.length - 1;
    log.debug('segmenter labels', labels, 'person index', this.personIndex);
  }

  static async create(fileset: WasmFileset, model: Uint8Array): Promise<Segmenter> {
    // The model is tiny; the CPU delegate avoids a GPU→CPU readback stall per mask.
    const seg = await createTask(() =>
      ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
        runningMode: 'VIDEO',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      }),
    );
    return new Segmenter(seg);
  }

  /**
   * Segments the current frame into `out` (row 0 = top of the frame).
   * @returns the mask size, or null when skipped/failed.
   */
  segment(video: HTMLVideoElement, ts: number, out: Float32Array): { w: number; h: number } | null {
    if (ts <= this.lastTs) return null;
    this.lastTs = ts;
    const { w, h } = segmentationSize(video.videoWidth, video.videoHeight);
    if (w * h > out.length) return null;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.ctx.drawImage(video, 0, 0, w, h);
    const t0 = performance.now();
    let size: { w: number; h: number } | null = null;
    this.seg.segmentForVideo(this.canvas, ts, (result) => {
      const masks = result.confidenceMasks ?? [];
      const m = masks[this.personIndex] ?? masks[0];
      if (m && m.width * m.height <= out.length) {
        out.set(m.getAsFloat32Array().subarray(0, m.width * m.height));
        size = { w: m.width, h: m.height };
      }
      for (const mask of masks) mask.close();
    });
    this.lastMs = performance.now() - t0;
    return size;
  }

  close(): void {
    try {
      this.seg.close();
    } catch {
      // already closed
    }
  }
}
