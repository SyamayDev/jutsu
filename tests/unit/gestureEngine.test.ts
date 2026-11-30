import { describe, expect, it } from 'vitest';
import { sealHands } from '../../src/dev/seals';
import type { SynthHandSpec } from '../../src/dev/synthHand';
import { GESTURE } from '../../src/gestures/config';
import { GestureEngine, type EngineJutsuId, type GestureFrame } from '../../src/gestures/GestureEngine';
import { ctx, drive, firstAt } from './helpers';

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

describe('GestureEngine — one-hand jutsu', () => {
  it('right open palm → Rasenshuriken; left open → Chidori; left point → Eisō', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1000, hands: [right('open')] },
      { until: 2000, hands: [left('open')] },
      { until: 3000, hands: [left('point')] },
    ]);
    expect(phase(f, 'rasenshuriken', 600)).toBe('active');
    expect(phase(f, 'chidori', 600)).toBe('idle');
    expect(phase(f, 'chidori', 1600)).toBe('active');
    expect(phase(f, 'rasenshuriken', 1600)).not.toBe('active');
    expect(phase(f, 'eiso', 2700)).toBe('active');
    expect(phase(f, 'chidori', 2700)).not.toBe('active');
  });

  it('both one-hand effects can run together', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 1000, hands: [right('open'), left('open')] }]);
    expect(phase(f, 'rasenshuriken', 900)).toBe('active');
    expect(phase(f, 'chidori', 900)).toBe('active');
  });

  it('1–2 corrupted frames do not interrupt an active effect', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1000, hands: [right('open')] },
      // ~2 inference frames with a garbage pose.
      { until: 1060, hands: [right('open', { flex: { index: 1, middle: 1 } })] },
      { until: 2000, hands: [right('open')] },
    ]);
    const states = f.filter((x) => x.t > 400 && x.t < 2000).map((x) => x.jutsu.rasenshuriken.phase);
    expect(new Set(states)).toEqual(new Set(['active']));
  });

  it('a lost hand keeps the effect for the grace with a fade, then releases', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1000, hands: [right('open')] },
      { until: 2000, hands: [] },
    ]);
    const lostAt = 1000;
    const mid = f.find((x) => x.t > lostAt + 100 && x.t < lostAt + 200)!;
    expect(mid.jutsu.rasenshuriken.phase).toBe('active');
    expect(mid.fade.right).toBeLessThan(1);
    expect(mid.fade.right).toBeGreaterThan(0);
    const released = firstAt(f, (x) => x.jutsu.rasenshuriken.phase === 'releasing');
    expect(released).toBeGreaterThanOrEqual(lostAt + GESTURE.LOST_HAND_GRACE_MS);
    expect(released).toBeLessThan(lostAt + GESTURE.LOST_HAND_GRACE_MS + 120);
    expect(phase(f, 'rasenshuriken', 1990)).toBe('idle');
  });
});

describe('GestureEngine — seals', () => {
  it('cross seal → Kage Bunshin; releasing early makes the clones vanish', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1500, hands: sealHands('cross') },
      { until: 3500, hands: [] },
    ]);
    expect(phase(f, 'kageBunshin', 1400)).toBe('active');
    expect(phase(f, 'taju', 1400)).toBe('charging');
    expect(firstAt(f, (x) => x.jutsu.kageBunshin.phase === 'releasing')).toBeGreaterThan(1500);
    expect(phase(f, 'kageBunshin', 3490)).toBe('idle');
    expect(f.some((x) => x.jutsu.taju.phase === 'active')).toBe(false);
  });

  it('holding the cross ≥ 2.5 s → Tajū; clones persist after release, then go', () => {
    const e = new GestureEngine();
    const c = ctx({ clonePersistMs: 3000 });
    const f = drive(
      e,
      [
        { until: 3200, hands: sealHands('cross') },
        { until: 9600, hands: [] },
      ],
      { ctx: c },
    );
    const tajuAt = firstAt(f, (x) => x.jutsu.taju.phase === 'active');
    expect(tajuAt).toBeGreaterThan(2500);
    expect(tajuAt).toBeLessThan(2900);
    expect(phase(f, 'taju', 3100)).toBe('active');
    const persist = f.find((x) => x.t > 3800 && x.t < 3900)!;
    expect(persist.jutsu.taju.sub).toBe('persist');
    expect(persist.persistLeft).toBeGreaterThan(0);
    const rel = firstAt(f, (x) => x.jutsu.taju.phase === 'releasing');
    expect(rel).toBeGreaterThan(3200 + 3000);
    // persist ends ~6.5 s → releasing 2.2 s → cooldown 0.5 s → idle ≈ 9.2 s
    expect(phase(f, 'taju', 9590)).toBe('idle');
  });

  it('Ram → Kawarimi for the configured time, blocking other jutsu', () => {
    const e = new GestureEngine();
    const c = ctx({ kawarimiMs: 3000 });
    const f = drive(
      e,
      [
        { until: 900, hands: sealHands('ram') },
        { until: 2500, hands: [right('open')] },
        { until: 7000, hands: [] },
      ],
      { ctx: c },
    );
    const on = firstAt(f, (x) => x.jutsu.kawarimi.phase === 'active');
    expect(on).toBeGreaterThan(300);
    expect(on).toBeLessThan(800);
    // Open right palm while vanished: no Rasenshuriken.
    expect(
      f.filter((x) => x.t > 1000 && x.t < 2500).every((x) => x.jutsu.rasenshuriken.phase !== 'active'),
    ).toBe(true);
    const off = firstAt(f, (x) => x.jutsu.kawarimi.phase === 'releasing');
    expect(off - on).toBeGreaterThanOrEqual(3000);
    expect(off - on).toBeLessThan(3100);
    expect(phase(f, 'kawarimi', 6990)).toBe('idle');
  });

  it('Kawarimi dismisses lingering clones', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 3200, hands: sealHands('cross') },
      { until: 3600, hands: [] },
      { until: 4500, hands: sealHands('ram') },
    ]);
    expect(phase(f, 'taju', 3500)).toBe('active');
    const kaw = firstAt(f, (x) => x.jutsu.kawarimi.phase === 'active');
    expect(kaw).toBeGreaterThan(0);
    expect(phase(f, 'taju', kaw + 20)).toBe('releasing');
  });

  it('Tiger → Katon charged; opening the mouth fires; closing it ends the fire', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 900, hands: sealHands('tiger'), face: { jawOpen: 0.05 } },
      { until: 1500, hands: [], face: { jawOpen: 0.05 } },
      { until: 2500, hands: [], face: { jawOpen: 0.8 } },
      { until: 3000, hands: [], face: { jawOpen: 0.05 } },
    ]);
    expect(phase(f, 'katon', 1400)).toBe('active');
    expect(f.find((x) => x.t > 1400)!.jutsu.katon.sub).toBe('charged');
    const fire = firstAt(f, (x) => x.jutsu.katon.sub === 'fire');
    expect(fire).toBeGreaterThanOrEqual(1500);
    expect(fire).toBeLessThan(1600);
    expect(f.find((x) => x.t > 2000)!.katon.origin).toBe('mouth');
    const end = firstAt(f, (x) => x.jutsu.katon.phase === 'releasing');
    expect(end).toBeGreaterThan(2500);
    expect(end).toBeLessThan(2800);
  });

  it('Katon falls back to firing from the hands without a face model', () => {
    const e = new GestureEngine();
    const f = drive(
      e,
      [
        { until: 900, hands: sealHands('tiger') },
        { until: 4000, hands: sealHands('tiger') },
      ],
      { ctx: ctx({ faceModel: 'failed' }) },
    );
    const charged = firstAt(f, (x) => x.jutsu.katon.phase === 'active');
    const fire = firstAt(f, (x) => x.jutsu.katon.sub === 'fire');
    expect(fire - charged).toBeGreaterThanOrEqual(GESTURE.KATON.noFaceFallbackMs);
    expect(fire - charged).toBeLessThan(GESTURE.KATON.noFaceFallbackMs + 60);
    expect(f.find((x) => x.t > fire)!.katon.origin).toBe('hands');
    // Hand effects stay blocked while Katon runs.
    expect(f.filter((x) => x.t > charged && x.t < fire).every((x) => !x.arbiter.handEffects)).toBe(true);
  });

  it('two fists → Chakra Mode; making fists again ends it early', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1200, hands: sealHands('fists') },
      { until: 2500, hands: [] },
      { until: 3600, hands: sealHands('fists') },
      { until: 4800, hands: [] },
    ]);
    const on = firstAt(f, (x) => x.jutsu.chakra.phase === 'active');
    expect(on).toBeGreaterThan(700);
    expect(on).toBeLessThan(1100);
    const off = firstAt(f, (x) => x.jutsu.chakra.phase === 'releasing');
    expect(off).toBeGreaterThan(2500);
    expect(off).toBeLessThan(3600);
  });

  it('palms facing each other → Ōdama, with no single-hand effects in between', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 1500, hands: sealHands('ball') }]);
    expect(phase(f, 'odama', 1400)).toBe('active');
    expect(
      f.every((x) => x.jutsu.rasenshuriken.phase !== 'active' && x.jutsu.chidori.phase !== 'active'),
    ).toBe(true);
  });

  it('without segmentation, clone/Kawarimi/aura jutsu report "unsupported" instead of starting', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 1200, hands: sealHands('cross') }], { ctx: ctx({ segmentation: false }) });
    expect(
      f.flatMap((x) => x.events).filter((ev) => ev.type === 'unsupported' && ev.id === 'kageBunshin'),
    ).toHaveLength(1);
    expect(f.every((x) => x.jutsu.kageBunshin.phase !== 'active')).toBe(true);
  });
});

describe('GestureEngine — throw and combo', () => {
  it('a fast push after the Rasenshuriken formed throws it', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1500, hands: [right('open')] },
      { until: 1700, hands: (t) => [right('open', { size: 0.3 + ((t - 1500) / 200) * 0.14 })] },
      { until: 2000, hands: [right('open', { size: 0.44 })] },
    ]);
    const thrown = firstAt(f, (x) => x.jutsu.throw.phase === 'active');
    expect(thrown).toBeGreaterThan(1500);
    expect(thrown).toBeLessThan(1700);
    expect(f.find((x) => x.t >= thrown)!.jutsu.throw.sub).toBe('push');
    expect(phase(f, 'rasenshuriken', thrown + 20)).toBe('releasing');
    // No new Rasenshuriken until the throw cooldown is over.
    expect(
      f.filter((x) => x.t > thrown && x.t < 2000).every((x) => x.jutsu.rasenshuriken.phase !== 'active'),
    ).toBe(true);
  });

  it('a push before the Rasenshuriken is formed does nothing', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 400, hands: [right('open')] },
      { until: 600, hands: (t) => [right('open', { size: 0.3 + ((t - 400) / 200) * 0.14 })] },
      { until: 900, hands: [right('open', { size: 0.44 })] },
    ]);
    expect(f.some((x) => x.jutsu.throw.phase === 'active')).toBe(false);
  });

  it('hand jutsu while Tajū clones linger counts as the combo', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 3200, hands: sealHands('cross') },
      { until: 3500, hands: [] },
      { until: 4500, hands: [right('open')] },
    ]);
    const combo = firstAt(f, (x) => x.jutsu.combo.phase === 'active');
    expect(combo).toBeGreaterThan(3500);
    expect(f.find((x) => x.t > combo)!.jutsu.taju.phase).toBe('active');
  });

  it('records activations once per cast', () => {
    const e = new GestureEngine();
    drive(e, [
      { until: 800, hands: [right('open')] },
      { until: 1500, hands: [] },
      { until: 2300, hands: [right('open')] },
    ]);
    expect(e.m.rasenshuriken.activations).toBe(2);
  });
});
