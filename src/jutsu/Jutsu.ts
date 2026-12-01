import type * as THREE from 'three';
import type { Settings } from '../app/settings';
import type { AudioEngine } from '../audio/AudioEngine';
import type { FlashController, ShakeController } from '../fx/screenFx';
import type { Smoke } from '../fx/Smoke';
import type { GestureFrame, JutsuView } from '../gestures/GestureEngine';
import type { TrackedHand, Vec2 } from '../gestures/types';
import type { LightDraw } from '../render/CompositePass';
import type { CoverMap } from '../render/coords';
import type { PersonMask } from '../render/PersonMask';
import type { TierConfig } from '../render/quality';
import type { ScrollId } from './meta';

/** Everything an effect needs for one frame. */
export interface FxContext {
  /** ms (performance.now) */
  now: number;
  /** seconds since the previous frame (clamped) */
  dt: number;
  /** seconds, for shader time */
  time: number;
  frame: GestureFrame;
  scene: THREE.Scene;
  W: number;
  H: number;
  map: CoverMap;
  mask: PersonMask;
  tier: TierConfig;
  settings: Readonly<Settings>;
  audio: AudioEngine;
  lights: LightDraw[];
  flash: FlashController;
  shake: ShakeController;
  smoke: Smoke;
  /** 1, or CHAKRA.buffScale while Chakra Mode runs. */
  buff: number;
  title(id: ScrollId): void;
  vibrate(pattern: number | number[]): void;
  /** The user's hands as they were `delayMs` ago (clone copies). */
  handsAt(delayMs: number): { left: TrackedHand | null; right: TrackedHand | null } | null;
}

export interface JutsuEffect {
  update(ctx: FxContext): void;
  /** Instantly hides everything (e.g. tab hidden, engine reset). */
  reset?(): void;
  dispose(): void;
}

/**
 * Flickering light level for lightning: random per frame normally, a slow gentle pulse
 * with "Reduce flashes" (no rapid luminance changes around the hand).
 */
export function flicker(ctx: FxContext, base: number, amount: number): number {
  return ctx.flash.reduce
    ? base + amount * (0.5 + 0.15 * Math.sin(ctx.time * 5))
    : base + Math.random() * amount;
}

/** Max extrapolation of hand positions toward the render time (spec 9.4). */
export const EXTRAPOLATE_MS = 50;

/** Palm centre extrapolated with the hand's velocity (≤ 50 ms) so effects feel attached. */
export function anchorOf(hand: TrackedHand, now: number, out: Vec2 = { x: 0, y: 0 }): Vec2 {
  const dt = Math.min(EXTRAPOLATE_MS, Math.max(0, now - hand.lastSeen)) / 1000;
  out.x = hand.palmCenter.x + hand.velocity.x * dt;
  out.y = hand.palmCenter.y + hand.velocity.y * dt;
  return out;
}

/** Screen px → effects-scene world position (z = 0 plane, y up). */
export function toWorld(ctx: FxContext, x: number, y: number, out: { x: number; y: number }): void {
  out.x = x - ctx.W / 2;
  out.y = ctx.H / 2 - y;
}

/** 0..1 visibility of a held effect: fade in on activation, fade out while releasing. */
export function presence(j: JutsuView, now: number, fadeIn = 0.12, fadeOut = 0.3): number {
  const t = (now - j.since) / 1000;
  if (j.phase === 'active') return Math.min(1, t / fadeIn) * j.intensity;
  if (j.phase === 'releasing') return Math.max(0, 1 - t / fadeOut) * j.intensity;
  return 0;
}

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
