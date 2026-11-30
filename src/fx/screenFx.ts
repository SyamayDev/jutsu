import * as THREE from 'three';

/**
 * Full-screen flashes with photosensitivity limits:
 *  - never more than 3 flashes in any 1-second window (even without the setting);
 *  - with "Reduce flashes" on, a flash becomes a soft, dim fade (slow attack,
 *    low peak) and at most one per second.
 */
export class FlashController {
  private amount = 0;
  private peak = 0;
  private attack = 0.05;
  private decay = 0.35;
  private t = 0;
  private phase: 'idle' | 'up' | 'down' = 'idle';
  private readonly history: number[] = [];
  readonly color = new THREE.Color(1, 1, 1);
  reduce = false;

  /** @returns whether the flash was allowed. */
  trigger(now: number, strength: number, color?: THREE.ColorRepresentation): boolean {
    const windowMs = 1000;
    while (this.history.length > 0 && now - this.history[0]! > windowMs) this.history.shift();
    const limit = this.reduce ? 1 : 3;
    if (this.history.length >= limit) return false;
    this.history.push(now);
    this.color.set(color ?? 0xffffff);
    if (this.reduce) {
      this.peak = Math.min(0.18, strength * 0.25);
      this.attack = 0.25;
      this.decay = 0.6;
    } else {
      this.peak = Math.min(0.9, strength);
      this.attack = 0.04;
      this.decay = 0.4;
    }
    this.phase = 'up';
    this.t = 0;
    return true;
  }

  update(dt: number): number {
    if (this.phase === 'idle') return 0;
    this.t += dt;
    if (this.phase === 'up') {
      this.amount = this.peak * Math.min(1, this.t / this.attack);
      if (this.t >= this.attack) {
        this.phase = 'down';
        this.t = 0;
      }
    } else {
      this.amount = this.peak * Math.max(0, 1 - this.t / this.decay);
      if (this.t >= this.decay) {
        this.phase = 'idle';
        this.amount = 0;
      }
    }
    return this.amount;
  }

  /** Number of flashes started within the last second (tests). */
  recent(now: number): number {
    return this.history.filter((t) => now - t <= 1000).length;
  }
}

/** Decaying camera shake (px). Reduced motion keeps it subtle. */
export class ShakeController {
  private strength = 0;
  private time = 0;
  private duration = 0;
  reduce = false;
  readonly offset = { x: 0, y: 0 };

  trigger(strengthPx: number, seconds: number): void {
    const s = this.reduce ? strengthPx * 0.25 : strengthPx;
    if (s >= this.strength * (1 - this.time / Math.max(0.001, this.duration))) {
      this.strength = s;
      this.duration = seconds;
      this.time = 0;
    }
  }

  update(dt: number): { x: number; y: number } {
    if (this.time >= this.duration) {
      this.offset.x = 0;
      this.offset.y = 0;
      return this.offset;
    }
    this.time += dt;
    const k = this.strength * Math.max(0, 1 - this.time / this.duration);
    this.offset.x = (Math.random() * 2 - 1) * k;
    this.offset.y = (Math.random() * 2 - 1) * k;
    return this.offset;
  }
}
