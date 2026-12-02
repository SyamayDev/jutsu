import { seededRandom, synthHand, type SynthHandSpec } from '../../src/dev/synthHand';
import { timingFor } from '../../src/gestures/config';
import {
  type FaceInfo,
  type GestureContext,
  type GestureEngine,
  type GestureFrame,
} from '../../src/gestures/GestureEngine';
import { classifyPose, fingerBends, handScale, palmCenter, palmNormal } from '../../src/gestures/handPose';
import type { SealHand } from '../../src/gestures/twoHand';
import type { HandObservation } from '../../src/gestures/types';
import { HandNormalizer } from '../../src/input/normalize';
import { coverMap } from '../../src/render/coords';

export const W = 1280;
export const H = 720;
export const ASPECT = W / H;

export interface ObserveOptions {
  mirror?: boolean;
  noise?: number;
  seed?: number;
}

/** Synthetic specs → display-space observations (through the real normalizer, no filtering). */
export function observe(specs: SynthHandSpec[], t = 0, o: ObserveOptions = {}): HandObservation[] {
  const mirror = o.mirror ?? true;
  const rand = seededRandom(o.seed ?? 7);
  const raw = specs.map((s) => synthHand(s, { mirror, aspect: ASPECT, noise: o.noise ?? 0, rand }));
  return new HandNormalizer().update(raw, t, {
    map: coverMap(W, H, W, H, mirror),
    swap: false,
    filter: false,
  });
}

/** Observation → the hand fields the seal rules need (pose taken straight from the classifier). */
export function sealHand(o: HandObservation): SealHand {
  const bends = fingerBends(o.world);
  return {
    pose: classifyPose(bends),
    fingerBend: bends,
    screen: o.screen,
    palmCenter: palmCenter(o.screen),
    palmNormal: palmNormal(o.world, o.side, o.mirrored),
    scale: handScale(o.screen),
  };
}

export function pair(obs: HandObservation[]): { l: SealHand | null; r: SealHand | null } {
  const l = obs.find((h) => h.side === 'left');
  const r = obs.find((h) => h.side === 'right');
  return { l: l ? sealHand(l) : null, r: r ? sealHand(r) : null };
}

export function ctx(over: Partial<GestureContext> = {}): GestureContext {
  return {
    timing: timingFor('normal'),
    kawarimiMs: 5000,
    clonePersistMs: 12000,
    viewport: { W, H },
    segmentation: true,
    faceModel: 'ready',
    ...over,
  };
}

/** A synthetic "video": hand specs as a function of time, sampled at 30 fps. */
export interface Track {
  until: number;
  hands: SynthHandSpec[] | ((t: number) => SynthHandSpec[]);
  face?: Partial<FaceInfo>;
}

/**
 * Runs the engine at 30 fps inference / 60 fps ticks from `from` to the end of
 * the tracks. Returns every frame (for assertions on transitions).
 */
export function drive(
  engine: GestureEngine,
  tracks: Track[],
  o: { from?: number; ctx?: GestureContext; mirror?: boolean; noise?: number } = {},
): GestureFrame[] {
  const frames: GestureFrame[] = [];
  const c = o.ctx ?? ctx();
  let t = o.from ?? 0;
  let nextInfer = t;
  let seed = 1;
  for (const tr of tracks) {
    while (t < tr.until) {
      if (t >= nextInfer) {
        const specs = typeof tr.hands === 'function' ? tr.hands(t) : tr.hands;
        engine.ingest(
          observe(specs, t, { mirror: o.mirror ?? true, noise: o.noise ?? 0.002, seed: seed++ }),
          t,
          c.timing,
        );
        if (tr.face) {
          engine.setFace({ present: true, jawOpen: 0, mouth: { x: 640, y: 300 }, t, ...tr.face });
        }
        nextInfer += 1000 / 30;
      }
      frames.push(engine.tick(t, c));
      t += 1000 / 60;
    }
  }
  return frames;
}

/** First frame time at which `pred` holds, or -1. */
export function firstAt(frames: GestureFrame[], pred: (f: GestureFrame) => boolean): number {
  const f = frames.find(pred);
  return f ? f.t : -1;
}
