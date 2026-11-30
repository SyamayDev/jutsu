import type { RawHand } from '../gestures/types';
import type { HandSource } from './HandSource';

/** Replays synthetic hands (generated from scenarios or fixtures) instead of running a model. */
export class SyntheticSource implements HandSource {
  readonly kind = 'synthetic' as const;
  readonly lastInferenceMs = 0;
  private lastT = -Infinity;

  constructor(private readonly provider: () => RawHand[]) {}

  detect(_video: HTMLVideoElement, t: number): RawHand[] | null {
    if (t <= this.lastT) return null;
    this.lastT = t;
    return this.provider();
  }

  dispose(): void {}
}
