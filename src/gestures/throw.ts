import { GESTURE } from './config';
import type { HandPose } from './types';

interface Sample {
  t: number;
  scale: number;
  x: number;
  y: number;
  pose: HandPose;
}

export type ThrowKind = 'push' | 'swipe';

/**
 * Detects a Rasenshuriken throw from the right hand's recent motion:
 *  - push: the hand grows ≥ 1.2× its minimum size of the last 250 ms (moving
 *    toward the camera) while still open;
 *  - swipe: palm speed > 1.6 × the short viewport side per second AND a
 *    displacement > 0.25 × the short side within 250 ms.
 * Ordinary slow waving triggers neither.
 */
export class ThrowDetector {
  private samples: Sample[] = [];

  push(t: number, scale: number, x: number, y: number, pose: HandPose): void {
    this.samples.push({ t, scale, x, y, pose });
    const cutoff = t - 600;
    while (this.samples.length > 0 && this.samples[0]!.t < cutoff) this.samples.shift();
  }

  /**
   * @param formedMs how long the Rasenshuriken has been fully formed
   * @param speed current smoothed palm speed (px/s)
   * @param shortSide min(viewport width, height) in px
   */
  check(t: number, formedMs: number, speed: number, shortSide: number): ThrowKind | null {
    const cfg = GESTURE.THROW;
    if (formedMs < cfg.minFormedMs || this.samples.length < 2) return null;
    const last = this.samples[this.samples.length - 1]!;
    const win = this.samples.filter((s) => t - s.t <= cfg.pushWindowMs);
    if (win.length < 2) return null;
    const minScale = Math.min(...win.map((s) => s.scale));
    if (last.pose === 'open' && minScale > 0 && last.scale >= cfg.pushRatio * minScale) return 'push';
    let maxDisp = 0;
    for (const s of win) maxDisp = Math.max(maxDisp, Math.hypot(last.x - s.x, last.y - s.y));
    if (speed > cfg.swipeSpeed * shortSide && maxDisp > cfg.swipeMinDist * shortSide) return 'swipe';
    return null;
  }

  reset(): void {
    this.samples = [];
  }
}
