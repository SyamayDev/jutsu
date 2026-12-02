import { describe, expect, it } from 'vitest';
import { sealHands } from '../../src/dev/seals';
import type { SynthHandSpec } from '../../src/dev/synthHand';
import { GESTURE } from '../../src/gestures/config';
import { GestureEngine, type EngineJutsuId, type GestureFrame } from '../../src/gestures/GestureEngine';
import { ctx, drive, firstAt, type Track } from './helpers';

const right = (pose: SynthHandSpec['pose'], extra: Partial<SynthHandSpec> = {}): SynthHandSpec => ({
  side: 'right',
  pose,
  x: 0.68,
  y: 0.45,
  size: 0.3,
  ...extra,
});
const left = (pose: SynthHandSpec['pose'], extra: Partial<SynthHandSpec> = {}): SynthHandSpec => ({
  side: 'left',
  pose,
  x: 0.32,
  y: 0.45,
  size: 0.3,
  ...extra,
});
const phase = (frames: GestureFrame[], id: EngineJutsuId, t: number) =>
  frames.reduce<GestureFrame | null>((acc, f) => (f.t <= t ? f : acc), null)?.jutsu[id].phase;

/** Eyes at y = 300 (screen px), 100 px apart. */
const EYES = [
  { x: 590, y: 300 },
  { x: 690, y: 300 },
] as const;
const face = (blinkL: number, blinkR: number) => ({
  eyes: EYES,
  irisR: 8,
  blink: (blinkL + blinkR) / 2,
  blinkL,
  blinkR,
});
/** Eyes closed for 2.5 s, then open: the Mangekyō Sharingan. */
const MANGEKYO: Track[] = [
  { until: 2500, hands: [], face: face(1, 1) },
  { until: 3000, hands: [], face: face(0, 0) },
];

describe('Hachimon Tonkō (thumbs up)', () => {
  it('a thumbs up held → the Eight Gates mode', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 1200, hands: [right('fist', { thumb: 'open', roll: 38 })] }]);
    const on = firstAt(f, (x) => x.jutsu.hachimon.phase === 'active');
    expect(on).toBeGreaterThanOrEqual(GESTURE.HACHIMON.holdMs);
    expect(on).toBeLessThan(1000);
    expect(f[f.length - 1]!.right!.thumbUp).toBe(true);
  });

  it('works with the left hand too', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 1200, hands: [left('fist', { thumb: 'open', roll: -38 })] }]);
    expect(phase(f, 'hachimon', 1150)).toBe('active');
  });

  it('a plain fist, or a thumb pointing sideways, does nothing', () => {
    for (const hand of [right('fist'), right('fist', { thumb: 'open', roll: -60 })]) {
      const e = new GestureEngine();
      const f = drive(e, [{ until: 1500, hands: [hand] }]);
      expect(f.every((x) => x.jutsu.hachimon.phase === 'idle')).toBe(true);
    }
  });

  it('two fists together are still Chakra Mode, not the Eight Gates', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 1500, hands: sealHands('fists') }]);
    expect(phase(f, 'chakra', 1400)).toBe('active');
    expect(f.every((x) => x.jutsu.hachimon.phase === 'idle')).toBe(true);
  });
});

describe('Kirin (Chidori raised above the head)', () => {
  it('Chidori, then the left hand raised above the eyes → Kirin strikes there; the Chidori is used up', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1000, hands: [left('open')], face: face(0, 0) },
      // Palm at y ≈ 0.2 × 720 = 144 px, above the eyes (300 px).
      { until: 2400, hands: [left('open', { y: 0.2 })], face: face(0, 0) },
    ]);
    expect(phase(f, 'chidori', 900)).toBe('active');
    const on = firstAt(f, (x) => x.jutsu.kirin.phase === 'active');
    expect(on).toBeGreaterThan(1000 + GESTURE.KIRIN.holdMs);
    expect(on).toBeLessThan(2000);
    const at = f.find((x) => x.t >= on)!;
    expect(at.kirinPoint!.y).toBeLessThan(300);
    expect(phase(f, 'chidori', on + 50)).not.toBe('active');
    // No new Chidori while the lightning strikes.
    expect(f.filter((x) => x.t > on).every((x) => x.jutsu.chidori.phase !== 'active')).toBe(true);
  });

  it('the hand held at shoulder height keeps a plain Chidori', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 2500, hands: [left('open')], face: face(0, 0) }]);
    expect(f.every((x) => x.jutsu.kirin.phase === 'idle')).toBe(true);
    expect(phase(f, 'chidori', 2400)).toBe('active');
  });

  it('raising an open palm without Chidori first (right hand) does nothing', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 2500, hands: [right('open', { y: 0.2 })], face: face(0, 0) }]);
    expect(f.every((x) => x.jutsu.kirin.phase === 'idle')).toBe(true);
  });
});

describe('Amaterasu and Susanoo (from the Mangekyō)', () => {
  it('Mangekyō, then a wink → Amaterasu; the eyes stay on while it burns', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      ...MANGEKYO,
      { until: 3500, hands: [], face: face(0.95, 0.08) },
      { until: 16_000, hands: [], face: face(0, 0) },
    ]);
    expect(phase(f, 'sharingan', 2900)).toBe('active');
    expect(f.find((x) => x.t >= 2900)!.jutsu.sharingan.sub).toBe('mangekyo');
    const on = firstAt(f, (x) => x.jutsu.amaterasu.phase === 'active');
    expect(on).toBeGreaterThanOrEqual(3000 + GESTURE.AMATERASU.winkMs - 40);
    expect(on).toBeLessThan(3500);
    expect(phase(f, 'sharingan', on + 1000)).toBe('active');
    const off = firstAt(f, (x) => x.jutsu.amaterasu.phase === 'releasing');
    expect(off - on).toBeGreaterThanOrEqual(GESTURE.AMATERASU.durationMs - 20);
    expect(e.m.amaterasu.activations).toBe(1);
  });

  it('a wink without the Mangekyō, or a normal blink, does nothing', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1500, hands: [], face: face(0.95, 0.08) },
      { until: 1700, hands: [], face: face(0, 0) },
      { until: 1900, hands: [], face: face(0.9, 0.9) },
      { until: 2500, hands: [], face: face(0, 0) },
    ]);
    expect(f.every((x) => x.jutsu.amaterasu.phase === 'idle')).toBe(true);
    expect(f.every((x) => x.jutsu.sharingan.phase === 'idle')).toBe(true);
  });

  it('Mangekyō + two fists → Susanoo instead of Chakra Mode, with the eyes kept', () => {
    const e = new GestureEngine();
    const f = drive(e, [...MANGEKYO, { until: 4500, hands: sealHands('fists'), face: face(0, 0) }]);
    expect(phase(f, 'susanoo', 4400)).toBe('active');
    expect(f.every((x) => x.jutsu.chakra.phase === 'idle')).toBe(true);
    expect(phase(f, 'sharingan', 4400)).toBe('active');
  });

  it('without the Mangekyō, two fists are Chakra Mode as before', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 1500, hands: sealHands('fists'), face: face(0, 0) }]);
    expect(phase(f, 'chakra', 1400)).toBe('active');
    expect(f.every((x) => x.jutsu.susanoo.phase === 'idle')).toBe(true);
  });

  it('Susanoo needs the body mask: without segmentation it says so once', () => {
    const e = new GestureEngine();
    const f = drive(e, [...MANGEKYO, { until: 4500, hands: sealHands('fists'), face: face(0, 0) }], {
      ctx: ctx({ segmentation: false }),
    });
    expect(f.every((x) => x.jutsu.susanoo.phase !== 'active')).toBe(true);
    expect(
      f.flatMap((x) => x.events).filter((ev) => ev.type === 'unsupported' && ev.id === 'susanoo'),
    ).toHaveLength(1);
  });
});
