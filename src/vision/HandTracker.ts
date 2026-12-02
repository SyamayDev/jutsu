import { HandLandmarker, type HandLandmarkerResult } from '@mediapipe/tasks-vision';
import { log } from '../app/logger';
import { createTask, type WasmFileset } from './modelLoader';

export type Delegate = 'GPU' | 'CPU';

/**
 * HandLandmarker in VIDEO mode with two hands. Tries the GPU delegate first and
 * falls back to CPU, both at creation time and if GPU inference later throws.
 * Timestamps must strictly increase; equal/older ones are skipped.
 */
export class HandTracker {
  private lastTs = -Infinity;
  lastMs = 0;
  private recreating = false;

  private constructor(
    private lm: HandLandmarker,
    public delegate: Delegate,
    private readonly fileset: WasmFileset,
    private readonly model: Uint8Array,
  ) {}

  static async create(fileset: WasmFileset, model: Uint8Array, preferGpu = true): Promise<HandTracker> {
    if (preferGpu) {
      try {
        const lm = await HandTracker.make(fileset, model, 'GPU');
        return new HandTracker(lm, 'GPU', fileset, model);
      } catch (err) {
        log.info('hand landmarker: GPU delegate unavailable, using CPU', err);
      }
    }
    const lm = await HandTracker.make(fileset, model, 'CPU');
    return new HandTracker(lm, 'CPU', fileset, model);
  }

  private static make(fileset: WasmFileset, model: Uint8Array, delegate: Delegate): Promise<HandLandmarker> {
    return createTask(() =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: model, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        // Lower presence/tracking thresholds keep a hand tracked while crossed fingers hide part of it.
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      }),
    );
  }

  detect(video: HTMLVideoElement, ts: number): HandLandmarkerResult | null {
    if (this.recreating || ts <= this.lastTs) return null;
    this.lastTs = ts;
    const t0 = performance.now();
    try {
      const r = this.lm.detectForVideo(video, ts);
      this.lastMs = performance.now() - t0;
      return r;
    } catch (err) {
      if (this.delegate === 'GPU') {
        log.handled('hand landmarker GPU inference failed, switching to CPU', err);
        void this.fallbackToCpu();
        return null;
      }
      throw err;
    }
  }

  private async fallbackToCpu(): Promise<void> {
    this.recreating = true;
    try {
      const lm = await HandTracker.make(this.fileset, this.model, 'CPU');
      this.lm.close();
      this.lm = lm;
      this.delegate = 'CPU';
    } catch (err) {
      log.error('hand landmarker CPU fallback failed', err);
    } finally {
      this.recreating = false;
    }
  }

  close(): void {
    try {
      this.lm.close();
    } catch {
      // already closed
    }
  }
}
