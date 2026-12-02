import type { HandSide } from '../gestures/types';
import type { SynthHandSpec } from './synthHand';

export interface Keyframe {
  /** ms from the scenario start */
  at: number;
  hands: SynthHandSpec[];
  jaw?: number;
  /** Eye closure 0 (open) … 1 (closed). */
  eyes?: number;
  /** One eye closed (a wink) 0 … 1. */
  wink?: number;
}

export interface Scenario {
  key: string;
  label: string;
  frames: Keyframe[];
}

export interface ScenarioSample {
  hands: SynthHandSpec[];
  jaw: number;
  eyes: number;
  wink: number;
  done: boolean;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

function lerpHand(a: SynthHandSpec, b: SynthHandSpec, t: number): SynthHandSpec {
  return {
    ...a,
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    size: lerp(a.size, b.size, t),
    roll: lerp(a.roll ?? 0, b.roll ?? 0, t),
    yaw: lerp(a.yaw ?? 0, b.yaw ?? 0, t),
    pitch: lerp(a.pitch ?? 0, b.pitch ?? 0, t),
  };
}

/** Samples a keyframed scenario: numeric fields ease between keyframes, poses switch at keyframes. */
export function sampleScenario(s: Scenario, t: number): ScenarioSample {
  const frames = s.frames;
  const last = frames[frames.length - 1]!;
  if (t >= last.at)
    return {
      hands: last.hands.map((h) => ({ ...h })),
      jaw: last.jaw ?? 0,
      eyes: last.eyes ?? 0,
      wink: last.wink ?? 0,
      done: true,
    };
  let i = 0;
  while (i < frames.length - 1 && frames[i + 1]!.at <= t) i++;
  const a = frames[i]!;
  const b = frames[i + 1] ?? a;
  const span = Math.max(1, b.at - a.at);
  const k = smooth(Math.min(1, Math.max(0, (t - a.at) / span)));
  const hands = a.hands.map((h) => {
    const next = b.hands.find((x) => x.side === h.side);
    return next && next.pose === h.pose ? lerpHand(h, next, k) : { ...h };
  });
  // Eyes snap (a blink is not a slow fade).
  return {
    hands,
    jaw: lerp(a.jaw ?? 0, b.jaw ?? a.jaw ?? 0, k),
    eyes: a.eyes ?? 0,
    wink: a.wink ?? 0,
    done: false,
  };
}

/** Plays one scenario at a time (keys 1–0 and K in debug/sim mode). */
export class ScenarioPlayer {
  private current: { s: Scenario; start: number } | null = null;
  private readonly registry = new Map<string, Scenario>();

  register(list: readonly Scenario[]): void {
    for (const s of list) this.registry.set(s.key.toLowerCase(), s);
  }

  has(key: string): boolean {
    return this.registry.has(key.toLowerCase());
  }

  keys(): string[] {
    return [...this.registry.keys()];
  }

  play(key: string, now: number): boolean {
    const s = this.registry.get(key.toLowerCase());
    if (!s) return false;
    this.current = { s, start: now };
    return true;
  }

  playScenario(s: Scenario, now: number): void {
    this.current = { s, start: now };
  }

  stop(): void {
    this.current = null;
  }

  get active(): string | null {
    return this.current?.s.key ?? null;
  }

  /** @returns null when no scenario is playing (the hands are down / out of frame). */
  sample(now: number): ScenarioSample | null {
    if (!this.current) return null;
    const out = sampleScenario(this.current.s, now - this.current.start);
    if (out.done) this.current = null;
    return out;
  }
}

/** Convenience builder for a single hand spec. */
export function hand(
  side: HandSide,
  pose: SynthHandSpec['pose'],
  x: number,
  y: number,
  extra: Partial<SynthHandSpec> = {},
): SynthHandSpec {
  return { side, pose, x, y, size: 0.3, ...extra };
}
