import type { RawHand } from '../gestures/types';
import type { HandTracker } from '../vision/HandTracker';
import type { HandSource } from './HandSource';

/** Real camera hands via MediaPipe HandLandmarker. */
export class MediaPipeSource implements HandSource {
  readonly kind = 'mediapipe' as const;

  constructor(readonly tracker: HandTracker) {}

  get lastInferenceMs(): number {
    return this.tracker.lastMs;
  }

  detect(video: HTMLVideoElement, t: number): RawHand[] | null {
    const r = this.tracker.detect(video, t);
    if (!r) return null;
    const out: RawHand[] = [];
    for (let i = 0; i < r.landmarks.length; i++) {
      const cat = r.handedness[i]?.[0];
      out.push({
        landmarks: r.landmarks[i]!,
        worldLandmarks: r.worldLandmarks[i] ?? [],
        label: cat?.categoryName === 'Right' ? 'Right' : 'Left',
        score: cat?.score ?? 0,
      });
    }
    return out;
  }

  dispose(): void {
    this.tracker.close();
  }
}
