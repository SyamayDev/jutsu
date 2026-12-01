import type { HandPose } from './types';

/** How long an ambiguous ("unknown") pose must persist before it replaces a stable pose. */
export const UNKNOWN_ENTER_MS = 250;

/**
 * Pose hysteresis: the stable pose only changes after the new raw pose has
 * been seen continuously for its enter time. One or two odd frames never flip it.
 */
export class PoseStabilizer {
  stable: HandPose = 'unknown';
  /** When the current stable pose was entered. */
  stableSince = 0;
  private candidate: HandPose = 'unknown';
  private since = 0;

  update(raw: HandPose, t: number, enterMs: (p: HandPose) => number): HandPose {
    if (raw === this.stable) {
      this.candidate = raw;
      this.since = t;
      return this.stable;
    }
    if (raw !== this.candidate) {
      this.candidate = raw;
      this.since = t;
    }
    if (t - this.since >= enterMs(raw)) {
      this.stable = raw;
      this.stableSince = t;
    }
    return this.stable;
  }

  reset(): void {
    this.stable = 'unknown';
    this.stableSince = 0;
    this.candidate = 'unknown';
    this.since = 0;
  }
}

export type HoldPhase = 'idle' | 'charging' | 'held';

/**
 * Tracks a held condition (a seal or a pose): idle → charging (progress =
 * held time / holdMs) → held. Leaving needs the condition to be false for
 * longer than `graceMs`, so a frame or two of bad tracking changes nothing.
 */
export class HoldTracker {
  phase: HoldPhase = 'idle';
  /** Start of the current charge/hold. */
  since = 0;
  heldSince = 0;
  private lastTrue = -Infinity;
  /** Edge flags valid for the tick that produced them. */
  justHeld = false;
  justReleased = false;

  update(cond: boolean, t: number, holdMs: number, graceMs: number): void {
    this.justHeld = false;
    this.justReleased = false;
    if (cond) this.lastTrue = t;
    switch (this.phase) {
      case 'idle':
        if (cond) {
          this.phase = 'charging';
          this.since = t;
          if (holdMs <= 0) this.toHeld(t);
        }
        break;
      case 'charging':
        if (t - this.lastTrue > graceMs) {
          this.phase = 'idle';
        } else if (t - this.since >= holdMs) {
          this.toHeld(t);
        }
        break;
      case 'held':
        if (t - this.lastTrue > graceMs) {
          this.phase = 'idle';
          this.justReleased = true;
        }
        break;
    }
  }

  private toHeld(t: number): void {
    this.phase = 'held';
    this.heldSince = t;
    this.justHeld = true;
  }

  progress(t: number, holdMs: number): number {
    if (this.phase === 'held') return 1;
    if (this.phase === 'charging')
      return holdMs <= 0 ? 1 : Math.min(1, Math.max(0, (t - this.since) / holdMs));
    return 0;
  }

  /** Immediately drops to idle (e.g. blocked by the arbiter). */
  cancel(): void {
    if (this.phase === 'held') this.justReleased = true;
    this.phase = 'idle';
    this.lastTrue = -Infinity;
  }

  reset(): void {
    this.phase = 'idle';
    this.lastTrue = -Infinity;
    this.justHeld = false;
    this.justReleased = false;
  }
}

export type JutsuPhase = 'idle' | 'charging' | 'active' | 'releasing' | 'cooldown';

/** Lifecycle of one jutsu: idle → charging → active → releasing → cooldown → idle. */
export class JutsuMachine {
  phase: JutsuPhase = 'idle';
  since = 0;
  progress = 0;
  activations = 0;
  sub = '';

  constructor(
    readonly releaseMs: number,
    public cooldownMs: number,
  ) {}

  set(phase: JutsuPhase, t: number, sub = ''): void {
    if (phase === 'active' && this.phase !== 'active') this.activations++;
    this.phase = phase;
    this.since = t;
    this.sub = sub;
    if (phase !== 'charging') this.progress = phase === 'active' ? 1 : 0;
  }

  /** Releasing → cooldown → idle happen on their own. */
  advance(t: number): void {
    if (this.phase === 'releasing' && t - this.since >= this.releaseMs) {
      this.set(this.cooldownMs > 0 ? 'cooldown' : 'idle', t);
    } else if (this.phase === 'cooldown' && t - this.since >= this.cooldownMs) {
      this.set('idle', t);
    }
  }

  get busy(): boolean {
    return this.phase === 'active' || this.phase === 'releasing' || this.phase === 'cooldown';
  }

  /** active / releasing: the effect is (still) visible. */
  get live(): boolean {
    return this.phase === 'active' || this.phase === 'releasing';
  }

  release(t: number): void {
    if (this.phase === 'active' || this.phase === 'charging')
      this.set(this.phase === 'active' ? 'releasing' : 'idle', t);
  }

  reset(): void {
    this.phase = 'idle';
    this.since = 0;
    this.progress = 0;
    this.sub = '';
  }
}
