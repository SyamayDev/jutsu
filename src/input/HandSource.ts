import type { RawHand } from '../gestures/types';

/**
 * Anything that can produce hands for the current video frame: the real
 * MediaPipe model, or the synthetic generator used by tests and `?sim=1`.
 */
export interface HandSource {
  readonly kind: 'mediapipe' | 'synthetic';
  /**
   * Detects hands in the current frame. `t` is a performance.now() timestamp;
   * implementations skip (return null) when it does not increase.
   */
  detect(video: HTMLVideoElement, t: number): RawHand[] | null;
  /** Last inference time in ms (for the debug HUD). */
  readonly lastInferenceMs: number;
  dispose(): void;
}
