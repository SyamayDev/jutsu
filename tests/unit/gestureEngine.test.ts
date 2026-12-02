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
/** Fingers bent by about `deg` degrees (PIP + DIP), thumb as in the pose. */
const bent = (deg: number) => {
  const k = (deg - 10) / 160;
  return { index: k, middle: k, ring: k, pinky: k };
};
/** Katon: two fingers of the right hand, beside the face. */
const R2 = right('two', { y: 0.4 });

const phase = (frames: GestureFrame[], id: EngineJutsuId, t: number) =>
  frames.reduce<GestureFrame | null>((acc, f) => (f.t <= t ? f : acc), null)?.jutsu[id].phase;
const between = (frames: GestureFrame[], from: number, to: number) =>
  frames.filter((x) => x.t > from && x.t < to);

describe('GestureEngine — one-hand jutsu', () => {
  it('right open → Rasenshuriken; left open → Chidori; left point → Eisō', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1000, hands: [right('open')] },
      { until: 2500, hands: [left('open')] },
      { until: 4000, hands: [left('point')] },
    ]);
    expect(phase(f, 'rasenshuriken', 600)).toBe('active');
    expect(phase(f, 'chidori', 600)).toBe('idle');
    expect(phase(f, 'chidori', 2200)).toBe('active');
    expect(phase(f, 'rasenshuriken', 2200)).not.toBe('active');
    expect(phase(f, 'eiso', 3700)).toBe('active');
    expect(phase(f, 'chidori', 3700)).not.toBe('active');
  });

  it('one jutsu at a time: the left hand waits until the right hand’s jutsu has ended', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1000, hands: [right('open'), left('point')] },
      { until: 3000, hands: [left('point')] },
    ]);
    expect(phase(f, 'rasenshuriken', 800)).toBe('active');
    // Never two hand jutsu at once.
    expect(
      f.every((x) => !(x.jutsu.rasenshuriken.phase === 'active' && x.jutsu.eiso.phase === 'active')),
    ).toBe(true);
    const rasenOff = firstAt(f, (x) => x.jutsu.rasenshuriken.phase === 'releasing');
    const eisoOn = firstAt(f, (x) => x.jutsu.eiso.phase === 'active');
    expect(eisoOn).toBeGreaterThanOrEqual(rasenOff);
    expect(phase(f, 'eiso', 2900)).toBe('active');
  });

  it('1–2 corrupted frames do not interrupt an active effect', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1000, hands: [right('open')] },
      // ~2 inference frames with a garbage pose.
      { until: 1060, hands: [right('open', { flex: { index: 1, middle: 1 } })] },
      { until: 2000, hands: [right('open')] },
    ]);
    const states = between(f, 400, 2000).map((x) => x.jutsu.rasenshuriken.phase);
    expect(new Set(states)).toEqual(new Set(['active']));
  });

  it('a relaxed open hand stays open once recognised (per-finger hysteresis)', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 700, hands: [right('open')] },
      { until: 2500, hands: [right('open', { flex: bent(58) })] },
    ]);
    expect(new Set(between(f, 400, 2500).map((x) => x.jutsu.rasenshuriken.phase))).toEqual(
      new Set(['active']),
    );
  });

  it('a relaxed hand alone does not start anything', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 1500, hands: [right('open', { flex: bent(58) })] }]);
    expect(f.some((x) => x.jutsu.rasenshuriken.phase === 'active')).toBe(false);
  });

  it('an ambiguous pose does not end an active jutsu right away (the sign is still held)', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 700, hands: [right('open')] },
      { until: 1500, hands: [right('open', { flex: bent(85) })] },
      { until: 2200, hands: [right('open')] },
    ]);
    expect(new Set(between(f, 400, 2200).map((x) => x.jutsu.rasenshuriken.phase))).toEqual(
      new Set(['active']),
    );
  });

  it('…but a long ambiguous pose ends it', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 700, hands: [right('open')] },
      { until: 4000, hands: [right('open', { flex: bent(85) })] },
    ]);
    const off = firstAt(f, (x) => x.jutsu.rasenshuriken.phase === 'releasing');
    // ~250 ms to become "unknown" + HAND_STICKY_MS + the exit grace.
    expect(off).toBeGreaterThan(700 + GESTURE.HAND_STICKY_MS);
    expect(off).toBeLessThan(700 + GESTURE.HAND_STICKY_MS + 700);
  });

  it('a lost hand keeps the effect at full strength briefly, then fades, then releases', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1000, hands: [right('open')] },
      { until: 2200, hands: [] },
    ]);
    const lostAt = 1000;
    const G = GESTURE.LOST_HAND_GRACE_MS;
    const early = f.find((x) => x.t > lostAt + 60 && x.t < lostAt + 120)!;
    expect(early.jutsu.rasenshuriken.phase).toBe('active');
    expect(early.fade.right).toBe(1);
    const late = f.find((x) => x.t > lostAt + G * 0.7 && x.t < lostAt + G * 0.8)!;
    expect(late.jutsu.rasenshuriken.phase).toBe('active');
    expect(late.fade.right).toBeLessThan(1);
    expect(late.fade.right).toBeGreaterThan(0);
    const released = firstAt(f, (x) => x.jutsu.rasenshuriken.phase === 'releasing');
    expect(released).toBeGreaterThanOrEqual(lostAt + G);
    expect(released).toBeLessThan(lostAt + G + 120);
    expect(phase(f, 'rasenshuriken', 2190)).toBe('idle');
  });

  it('after a two-hand seal, one-hand jutsu wait for the hands to settle', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1200, hands: sealHands('ball') },
      { until: 3000, hands: [right('open')] },
    ]);
    const odamaOff = firstAt(f, (x) => x.jutsu.odama.phase === 'releasing');
    const rasenOn = firstAt(f, (x) => x.jutsu.rasenshuriken.phase === 'active');
    expect(odamaOff).toBeGreaterThan(1200);
    expect(rasenOn - odamaOff).toBeGreaterThanOrEqual(GESTURE.SETTLE_MS);
  });

  it('right index pointing → Kamui while held', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1500, hands: [right('point')] },
      { until: 3000, hands: [] },
    ]);
    const on = firstAt(f, (x) => x.jutsu.kamui.phase === 'active');
    expect(on).toBeGreaterThan(GESTURE.KAMUI.holdMs);
    expect(on).toBeLessThan(GESTURE.KAMUI.holdMs + 350);
    expect(phase(f, 'kamui', 1400)).toBe('active');
    expect(phase(f, 'kamui', 2900)).not.toBe('active');
  });
});

describe('GestureEngine — Katon (two right fingers, then the mouth)', () => {
  it('two right fingers → charged; opening the mouth fires from the mouth; closing it ends the fire', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 900, hands: [R2], face: { jawOpen: 0.05 } },
      { until: 2000, hands: [R2], face: { jawOpen: 0.8 } },
      { until: 2600, hands: [R2], face: { jawOpen: 0.05 } },
    ]);
    const charged = firstAt(f, (x) => x.jutsu.katon.phase === 'active' && x.jutsu.katon.sub === 'charged');
    expect(charged).toBeGreaterThan(GESTURE.KATON.signHoldMs);
    expect(charged).toBeLessThan(900);
    const fire = firstAt(f, (x) => x.jutsu.katon.sub === 'fire');
    expect(fire).toBeGreaterThanOrEqual(900);
    expect(fire).toBeLessThan(1000);
    const during = f.find((x) => x.t > fire + 100)!;
    expect(during.katon.origin).toBe('mouth');
    expect(during.katon.point).toEqual({ x: 640, y: 300 });
    const end = firstAt(f, (x) => x.jutsu.katon.phase === 'releasing');
    expect(end).toBeGreaterThan(2000);
    expect(end).toBeLessThan(2300);
  });

  it('lowering the hand before opening the mouth cancels it', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1000, hands: [R2], face: { jawOpen: 0.05 } },
      { until: 2500, hands: [], face: { jawOpen: 0.05 } },
    ]);
    expect(phase(f, 'katon', 900)).toBe('active');
    expect(phase(f, 'katon', 2400)).not.toBe('active');
    expect(f.some((x) => x.jutsu.katon.sub === 'fire')).toBe(false);
  });

  it('with the face model ready, the fire only ever comes from the mouth', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 4000, hands: [R2], face: { present: false, mouth: null } }]);
    expect(phase(f, 'katon', 3900)).toBe('active');
    expect(f.some((x) => x.jutsu.katon.sub === 'fire')).toBe(false);
    // The HUD tells the user to face the camera.
    expect(f.find((x) => x.t > 2000)!.katon.noFace).toBe(true);
  });

  it('without a face model it fires from the fingertips after 1.5 s', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 4000, hands: [R2] }], { ctx: ctx({ faceModel: 'failed' }) });
    const charged = firstAt(f, (x) => x.jutsu.katon.phase === 'active');
    const fire = firstAt(f, (x) => x.jutsu.katon.sub === 'fire');
    expect(fire - charged).toBeGreaterThanOrEqual(GESTURE.KATON.noFaceFallbackMs);
    expect(fire - charged).toBeLessThan(GESTURE.KATON.noFaceFallbackMs + 60);
    expect(f.find((x) => x.t > fire)!.katon.origin).toBe('hands');
    // Nothing else while it fires.
    expect(between(f, fire, fire + 1500).every((x) => !x.arbiter.handEffects)).toBe(true);
  });

  it('two fingers on both hands are a seal in the making, not Katon', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 1500, hands: sealHands('cross') }]);
    expect(f.some((x) => x.jutsu.katon.phase === 'active')).toBe(false);
    expect(phase(f, 'kageBunshin', 1400)).toBe('active');
  });

  it('the mouth has to close before the next fire', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 9000, hands: [R2], face: { jawOpen: 0.8 } }]);
    const fires = f.filter((x, i) => x.jutsu.katon.sub === 'fire' && f[i - 1]?.jutsu.katon.sub !== 'fire');
    expect(fires).toHaveLength(1);
  });
});

describe('GestureEngine — seals', () => {
  it('cross seal → Kage Bunshin; releasing early makes the clones vanish', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1500, hands: sealHands('cross') },
      { until: 4200, hands: [] },
    ]);
    expect(phase(f, 'kageBunshin', 1400)).toBe('active');
    expect(phase(f, 'taju', 1400)).toBe('charging');
    expect(firstAt(f, (x) => x.jutsu.kageBunshin.phase === 'releasing')).toBeGreaterThan(1500);
    expect(phase(f, 'kageBunshin', 4190)).toBe('idle');
    expect(f.some((x) => x.jutsu.taju.phase === 'active')).toBe(false);
  });

  it('the cross held through moments where the crossed fingers hide each other still reaches Tajū', () => {
    const e = new GestureEngine();
    const c = sealHands('cross');
    // Every 700 ms the model loses the left hand's middle finger for 300 ms.
    const flicker = (t: number) => (t % 700 > 400 ? [{ ...c[0]!, flex: { middle: 0.6 } }, c[1]!] : c);
    const f = drive(e, [{ until: 3300, hands: flicker }]);
    expect(phase(f, 'kageBunshin', 600)).toBe('active');
    expect(f.some((x) => x.jutsu.kageBunshin.phase === 'releasing')).toBe(false);
    const tajuAt = firstAt(f, (x) => x.jutsu.taju.phase === 'active');
    expect(tajuAt).toBeGreaterThan(2500);
    expect(tajuAt).toBeLessThan(3000);
  });

  it('holding the cross ≥ 2.5 s → Tajū; clones persist after release, then go', () => {
    const e = new GestureEngine();
    const c = ctx({ clonePersistMs: 3000 });
    const f = drive(
      e,
      [
        { until: 3200, hands: sealHands('cross') },
        { until: 9900, hands: [] },
      ],
      { ctx: c },
    );
    const tajuAt = firstAt(f, (x) => x.jutsu.taju.phase === 'active');
    expect(tajuAt).toBeGreaterThan(2500);
    expect(tajuAt).toBeLessThan(2900);
    expect(phase(f, 'taju', 3100)).toBe('active');
    const persist = f.find((x) => x.t > 3900 && x.t < 4000)!;
    expect(persist.jutsu.taju.sub).toBe('persist');
    expect(persist.persistLeft).toBeGreaterThan(0);
    const rel = firstAt(f, (x) => x.jutsu.taju.phase === 'releasing');
    expect(rel).toBeGreaterThan(3200 + 3000);
    expect(phase(f, 'taju', 9890)).toBe('idle');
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
    expect(between(f, 1000, 2500).every((x) => x.jutsu.rasenshuriken.phase !== 'active')).toBe(true);
    const off = firstAt(f, (x) => x.jutsu.kawarimi.phase === 'releasing');
    expect(off - on).toBeGreaterThanOrEqual(3000);
    expect(off - on).toBeLessThan(3100);
    expect(phase(f, 'kawarimi', 6990)).toBe('idle');
  });

  it('the Tiger seal (fingers side by side) is Kawarimi too', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 1200, hands: sealHands('tiger') }]);
    expect(phase(f, 'kawarimi', 1100)).toBe('active');
    expect(f.some((x) => x.jutsu.katon.phase === 'active')).toBe(false);
  });

  it('Kawarimi dismisses lingering clones', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 3200, hands: sealHands('cross') },
      { until: 3600, hands: [] },
      { until: 4800, hands: sealHands('ram') },
    ]);
    expect(phase(f, 'taju', 3500)).toBe('active');
    const kaw = firstAt(f, (x) => x.jutsu.kawarimi.phase === 'active');
    expect(kaw).toBeGreaterThan(0);
    expect(phase(f, 'taju', kaw + 20)).toBe('releasing');
  });

  it('two fists → Chakra Mode; making fists again ends it early', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1200, hands: sealHands('fists') },
      { until: 2500, hands: [] },
      { until: 3800, hands: sealHands('fists') },
      { until: 4800, hands: [] },
    ]);
    const on = firstAt(f, (x) => x.jutsu.chakra.phase === 'active');
    expect(on).toBeGreaterThan(700);
    expect(on).toBeLessThan(1100);
    const off = firstAt(f, (x) => x.jutsu.chakra.phase === 'releasing');
    expect(off).toBeGreaterThan(2500);
    expect(off).toBeLessThan(3800);
  });

  it('Chakra Mode lets one hand jutsu run on top of it', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1200, hands: sealHands('fists') },
      { until: 1800, hands: [] },
      { until: 3200, hands: [right('open')] },
    ]);
    expect(phase(f, 'chakra', 3100)).toBe('active');
    expect(phase(f, 'rasenshuriken', 3100)).toBe('active');
  });

  it('a new two-hand jutsu ends a lingering mode (one at a time)', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1200, hands: sealHands('fists') },
      { until: 1800, hands: [] },
      { until: 3500, hands: sealHands('cross') },
    ]);
    const kb = firstAt(f, (x) => x.jutsu.kageBunshin.phase === 'active');
    expect(kb).toBeGreaterThan(1800);
    expect(phase(f, 'chakra', kb)).toBe('releasing');
  });

  it('palms facing each other → Ōdama, with no single-hand effects in between', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 1500, hands: sealHands('ball') }]);
    expect(phase(f, 'odama', 1400)).toBe('active');
    expect(
      f.every((x) => x.jutsu.rasenshuriken.phase !== 'active' && x.jutsu.chidori.phase !== 'active'),
    ).toBe(true);
    expect(f.some((x) => x.jutsu.shinraTensei.phase === 'active')).toBe(false);
  });

  /** Both palms shown at shoulder level from 0, pushed toward the camera at `at` (grow over 250 ms). */
  const pushAt = (at: number) => (t: number) => {
    const k = Math.min(1, Math.max(0, (t - at) / 250));
    return sealHands('push', { size: 0.26 + 0.08 * k });
  };

  it('palms shown but never pushed: ready (the HUD asks for the push), no shockwave', () => {
    const e = new GestureEngine();
    const f = drive(e, [{ until: 2500, hands: sealHands('push', { size: 0.26 }) }]);
    expect(phase(f, 'shinraTensei', 2400)).toBe('charging');
    expect(f[f.length - 1]!.jutsu.shinraTensei.sub).toBe('ready');
    expect(e.m.shinraTensei.activations).toBe(0);
    expect(f.some((x) => x.jutsu.rasenshuriken.phase !== 'idle' || x.jutsu.chidori.phase !== 'idle')).toBe(
      false,
    );
  });

  it('two open palms never start Rasengan or Chidori, even when they form no seal', () => {
    const e = new GestureEngine();
    // Open palms at very different heights: neither Shinra Tensei nor Ōdama.
    const f = drive(e, [{ until: 2000, hands: [left('open', { y: 0.25 }), right('open', { y: 0.75 })] }]);
    expect(f.every((x) => x.jutsu.rasenshuriken.phase === 'idle' && x.jutsu.chidori.phase === 'idle')).toBe(
      true,
    );
  });

  it('Rasengan first, then the left palm joins facing it → Ōdama takes over (no Chidori)', () => {
    const e = new GestureEngine();
    const ball = sealHands('ball');
    const f = drive(e, [
      { until: 900, hands: [ball[1]!] },
      { until: 2500, hands: ball },
    ]);
    expect(phase(f, 'rasenshuriken', 800)).toBe('active');
    expect(phase(f, 'odama', 2400)).toBe('active');
    expect(f.every((x) => x.jutsu.chidori.phase === 'idle')).toBe(true);
  });

  it('both palms shown, then pushed forward → Shinra Tensei, once', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1500, hands: pushAt(700) },
      { until: 4000, hands: [] },
    ]);
    // Palms shown: ready, waiting for the push (the HUD asks for it).
    expect(phase(f, 'shinraTensei', 600)).toBe('charging');
    expect(f.find((x) => x.t >= 600)!.jutsu.shinraTensei.sub).toBe('ready');
    const on = firstAt(f, (x) => x.jutsu.shinraTensei.phase === 'active');
    expect(on).toBeGreaterThan(700);
    expect(on).toBeLessThan(1000);
    expect(f.find((x) => x.t > on)!.shinraCenter).not.toBeNull();
    const off = firstAt(f, (x) => x.jutsu.shinraTensei.phase === 'releasing');
    expect(off - on).toBeGreaterThanOrEqual(GESTURE.SHINRA.durationMs);
    expect(off - on).toBeLessThan(GESTURE.SHINRA.durationMs + 40);
    expect(e.m.shinraTensei.activations).toBe(1);
    expect(
      f.some((x) => x.jutsu.rasenshuriken.phase === 'active' || x.jutsu.chidori.phase === 'active'),
    ).toBe(false);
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

describe('GestureEngine — Sharingan (eyes)', () => {
  it('eyes closed ~1 s, then opened → Sharingan', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1200, hands: [], face: { blink: 0.9 } },
      { until: 2000, hands: [], face: { blink: 0.05 } },
    ]);
    const on = firstAt(f, (x) => x.jutsu.sharingan.phase === 'active');
    expect(on).toBeGreaterThanOrEqual(1200);
    expect(on).toBeLessThan(1300);
    expect(f.find((x) => x.t > on)!.jutsu.sharingan.sub).toBe('tomoe');
  });

  it('eyes closed 2.5 s → Mangekyō Sharingan', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 2500, hands: [], face: { blink: 0.9 } },
      { until: 3000, hands: [], face: { blink: 0.05 } },
    ]);
    expect(f.find((x) => x.t > 2700)!.jutsu.sharingan.sub).toBe('mangekyo');
  });

  it('normal blinks never trigger it', () => {
    const e = new GestureEngine();
    const blinks = Array.from({ length: 12 }, (_, i) => [
      { until: i * 400 + 200, hands: [], face: { blink: 0.05 } },
      { until: i * 400 + 400, hands: [], face: { blink: 0.9 } },
    ]).flat();
    const f = drive(e, blinks);
    expect(f.some((x) => x.jutsu.sharingan.phase === 'active')).toBe(false);
  });

  it('does not start while another jutsu is on stage, and lasts its duration', () => {
    const e = new GestureEngine();
    const f = drive(e, [
      { until: 1200, hands: [right('open')], face: { blink: 0.9 } },
      { until: 1600, hands: [right('open')], face: { blink: 0.05 } },
    ]);
    expect(f.some((x) => x.jutsu.sharingan.phase === 'active')).toBe(false);

    const e2 = new GestureEngine();
    const g = drive(e2, [
      { until: 1200, hands: [], face: { blink: 0.9 } },
      { until: 1200 + GESTURE.SHARINGAN.durationMs + 300, hands: [], face: { blink: 0.05 } },
    ]);
    const on = firstAt(g, (x) => x.jutsu.sharingan.phase === 'active');
    const off = firstAt(g, (x) => x.jutsu.sharingan.phase === 'releasing');
    expect(off - on).toBeGreaterThanOrEqual(GESTURE.SHARINGAN.durationMs);
    expect(off - on).toBeLessThan(GESTURE.SHARINGAN.durationMs + 40);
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
    expect(between(f, thrown, 2000).every((x) => x.jutsu.rasenshuriken.phase !== 'active')).toBe(true);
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
      { until: 5000, hands: [right('open')] },
    ]);
    const combo = firstAt(f, (x) => x.jutsu.combo.phase === 'active');
    expect(combo).toBeGreaterThan(3500);
    expect(f.find((x) => x.t > combo)!.jutsu.taju.phase).toBe('active');
  });

  it('records activations once per cast', () => {
    const e = new GestureEngine();
    drive(e, [
      { until: 800, hands: [right('open')] },
      { until: 1800, hands: [] },
      { until: 2600, hands: [right('open')] },
    ]);
    expect(e.m.rasenshuriken.activations).toBe(2);
  });
});
