import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { log } from '../app/logger';
import { createTask, type WasmFileset } from './modelLoader';

export interface FaceResult {
  present: boolean;
  /** Blendshape 0..1 */
  jawOpen: number;
  /** Mouth centre (between landmarks 13 and 14) in normalized raw-video coordinates. */
  mouth: { x: number; y: number } | null;
}

/**
 * FaceLandmarker with blendshapes, used only while Katon is charged or firing
 * (~15 fps). Loaded in the background after the app starts so it never
 * delays the first frame.
 */
export class FaceTracker {
  private lastTs = -Infinity;
  lastMs = 0;

  private constructor(
    private readonly lm: FaceLandmarker,
    readonly delegate: 'GPU' | 'CPU',
  ) {}

  static async create(fileset: WasmFileset, model: Uint8Array): Promise<FaceTracker> {
    const make = (delegate: 'GPU' | 'CPU') =>
      createTask(() =>
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetBuffer: model, delegate },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: false,
          minFaceDetectionConfidence: 0.5,
          minFacePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        }),
      );
    try {
      return new FaceTracker(await make('GPU'), 'GPU');
    } catch (err) {
      log.info('face landmarker: GPU delegate unavailable, using CPU', err);
      return new FaceTracker(await make('CPU'), 'CPU');
    }
  }

  detect(video: HTMLVideoElement, ts: number): FaceResult | null {
    if (ts <= this.lastTs) return null;
    this.lastTs = ts;
    const t0 = performance.now();
    const r = this.lm.detectForVideo(video, ts);
    this.lastMs = performance.now() - t0;
    const face = r.faceLandmarks[0];
    if (!face || face.length < 15) return { present: false, jawOpen: 0, mouth: null };
    const shapes = r.faceBlendshapes[0]?.categories ?? [];
    const jaw = shapes.find((c) => c.categoryName === 'jawOpen')?.score ?? 0;
    const a = face[13]!;
    const b = face[14]!;
    return { present: true, jawOpen: jaw, mouth: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }

  close(): void {
    try {
      this.lm.close();
    } catch {
      // already closed
    }
  }
}
