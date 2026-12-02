import type * as THREE from 'three';
import type { Settings } from '../app/settings';
import type { AudioEngine } from '../audio/AudioEngine';
import type { FlashController, ShakeController } from '../fx/screenFx';
import type { Smoke } from '../fx/Smoke';
import type { GestureFrame, JutsuView } from '../gestures/GestureEngine';
import type { TrackedHand, Vec2 } from '../gestures/types';
import type { AuraStyle, LightDraw } from '../render/CompositePass';
import type { CoverMap } from '../render/coords';
import type { PersonMask } from '../render/PersonMask';
import type { TierConfig } from '../render/quality';
import type { TitleId } from './meta';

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
  title(id: TitleId): void;
  vibrate(pattern: number | number[]): void;
  /** The user's hands as they were `delayMs` ago (clone copies). */
  handsAt(delayMs: number): { left: TrackedHand | null; right: TrackedHand | null } | null;
  /** Requests the silhouette aura this frame; the strongest request wins. */
  aura(level: number, style: AuraStyle): void;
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

/** How far from the wrist toward the knuckles the middle of the palm is. */
const PALM_MIDDLE = 0.55;

/**
 * Where an effect held in the hand sits: the middle of the palm (between the
 * wrist and the knuckles), lifted `lift` px out of the palm along its normal.
 * A palm facing the camera keeps the ball over the palm; a palm facing up holds
 * it above the hand, like the real thing.
 * @param normal palm normal in display axes (x right, y down); defaults to the hand's own
 */
export function palmHold(
  hand: TrackedHand,
  lift: number,
  out: Vec2,
  normal: { x: number; y: number } = hand.palmNormal,
): Vec2 {
  const s = hand.screen;
  const kx = (s[5]!.x + s[9]!.x + s[13]!.x + s[17]!.x) / 4;
  const ky = (s[5]!.y + s[9]!.y + s[13]!.y + s[17]!.y) / 4;
  out.x = s[0]!.x + (kx - s[0]!.x) * PALM_MIDDLE + normal.x * lift;
  out.y = s[0]!.y + (ky - s[0]!.y) * PALM_MIDDLE + normal.y * lift;
  return out;
}

/**
 * The hold point (see palmHold) extrapolated with the hand's velocity (≤ 50 ms)
 * so effects feel attached.
 */
export function anchorOf(
  hand: TrackedHand,
  now: number,
  out: Vec2 = { x: 0, y: 0 },
  lift = 0,
  normal?: { x: number; y: number },
): Vec2 {
  const dt = Math.min(EXTRAPOLATE_MS, Math.max(0, now - hand.lastSeen)) / 1000;
  palmHold(hand, lift, out, normal);
  out.x += hand.velocity.x * dt;
  out.y += hand.velocity.y * dt;
  return out;
}

/**
 * Smoothed palm normal for effect placement: follows the tracked normal within
 * ~80 ms, so landmark noise does not make a held ball wobble.
 */
export function followNormal(state: { x: number; y: number }, hand: TrackedHand, dt: number): void {
  const k = 1 - Math.exp(-dt * 12);
  state.x += (hand.palmNormal.x - state.x) * k;
  state.y += (hand.palmNormal.y - state.y) * k;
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
