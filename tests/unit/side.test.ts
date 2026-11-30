import { describe, expect, it } from 'vitest';
import { synthHand } from '../../src/dev/synthHand';
import { HandednessCalibrator, labelFor, resolveSide } from '../../src/gestures/side';
import type { HandSide } from '../../src/gestures/types';
import { HandNormalizer } from '../../src/input/normalize';
import { coverMap } from '../../src/render/coords';

describe('resolveSide', () => {
  // The app always feeds MediaPipe the raw (un-mirrored) frame, for the front and
  // the back camera alike. MediaPipe labels as if the image were mirrored.
  const RAW = false;

  it('flips the label for raw frames (front camera, mirror on or off)', () => {
    expect(resolveSide('Left', RAW, false)).toBe('right');
    expect(resolveSide('Right', RAW, false)).toBe('left');
  });

  it('keeps the label when the input itself was mirrored', () => {
    expect(resolveSide('Left', true, false)).toBe('left');
    expect(resolveSide('Right', true, false)).toBe('right');
  });

  it('applies the swap setting on top', () => {
    expect(resolveSide('Left', RAW, true)).toBe('left');
    expect(resolveSide('Right', RAW, true)).toBe('right');
    expect(resolveSide('Left', true, true)).toBe('right');
  });

  it('is the inverse of labelFor', () => {
    for (const side of ['left', 'right'] as HandSide[]) {
      for (const mirrored of [false, true]) {
        expect(resolveSide(labelFor(side, mirrored), mirrored, false)).toBe(side);
      }
    }
  });

  it('front/back camera × mirror ON/OFF × swap: display mirror never changes the side', () => {
    for (const camera of ['front', 'back']) {
      for (const displayMirror of [true, false]) {
        for (const swap of [false, true]) {
          const truth: HandSide = 'right';
          const label = labelFor(truth, false); // what MediaPipe says for the raw frame
          const resolved = resolveSide(label, false, swap);
          expect(resolved, `${camera} mirror=${displayMirror} swap=${swap}`).toBe(swap ? 'left' : 'right');
        }
      }
    }
  });
});

describe('HandNormalizer', () => {
  const aspect = 1280 / 720;

  it('puts each synthetic hand at its display position with the right side (mirror on/off)', () => {
    for (const mirror of [true, false]) {
      const map = coverMap(1280, 720, 1280, 720, mirror);
      const n = new HandNormalizer();
      const right = synthHand(
        { side: 'right', pose: 'open', x: 0.7, y: 0.45, size: 0.3 },
        { mirror, aspect },
      );
      const left = synthHand({ side: 'left', pose: 'open', x: 0.3, y: 0.5, size: 0.3 }, { mirror, aspect });
      const obs = n.update([left, right], 0, { map, swap: false, filter: false });
      const r = obs.find((o) => o.side === 'right')!;
      const l = obs.find((o) => o.side === 'left')!;
      const palm = (o: typeof r) => {
        const idx = [0, 5, 9, 13, 17];
        return {
          x: idx.reduce((s, i) => s + o.screen[i]!.x, 0) / 5,
          y: idx.reduce((s, i) => s + o.screen[i]!.y, 0) / 5,
        };
      };
      expect(palm(r).x).toBeCloseTo(0.7 * 1280, 0);
      expect(palm(r).y).toBeCloseTo(0.45 * 720, 0);
      expect(palm(l).x).toBeCloseTo(0.3 * 1280, 0);
    }
  });

  it('flips world x when mirrored so world landmarks stay display-aligned', () => {
    const spec = { side: 'right' as const, pose: 'open' as const, x: 0.5, y: 0.5, size: 0.3 };
    for (const mirror of [true, false]) {
      const raw = synthHand(spec, { mirror, aspect });
      const obs = new HandNormalizer().update([raw], 0, {
        map: coverMap(1280, 720, 1280, 720, mirror),
        swap: false,
        filter: false,
      });
      const o = obs[0]!;
      // Screen and world agree on which way the thumb points.
      const thumbScreen = o.screen[4]!.x - o.screen[0]!.x;
      const thumbWorld = o.world[4]!.x - o.world[0]!.x;
      expect(Math.sign(thumbScreen)).toBe(Math.sign(thumbWorld));
    }
  });

  it('resolves two hands reported with the same label', () => {
    const mirror = true;
    const map = coverMap(1280, 720, 1280, 720, mirror);
    const n = new HandNormalizer();
    const r = synthHand(
      { side: 'right', pose: 'open', x: 0.7, y: 0.5, size: 0.3 },
      { mirror, aspect, score: 0.9 },
    );
    const l = synthHand(
      { side: 'left', pose: 'open', x: 0.3, y: 0.5, size: 0.3 },
      { mirror, aspect, score: 0.6 },
    );
    n.update([r, l], 0, { map, swap: false, filter: false });
    // Next frame MediaPipe mislabels the left hand as the right one.
    const wrong = { ...l, label: r.label };
    const obs = n.update([r, wrong], 33, { map, swap: false, filter: false });
    expect(obs.map((o) => o.side).sort()).toEqual(['left', 'right']);
    const rr = obs.find((o) => o.side === 'right')!;
    expect(rr.screen[9]!.x).toBeGreaterThan(640);
  });
});

describe('HandednessCalibrator', () => {
  it('keeps the spec convention when hands sit on their natural sides', () => {
    const c = new HandednessCalibrator();
    for (let i = 0; i < 200; i++) c.observe(0.3, 0.7, 0.15);
    expect(c.inverted).toBe(false);
  });

  it('inverts after consistent contradicting evidence and never flip-flops', () => {
    const c = new HandednessCalibrator();
    for (let i = 0; i < 44; i++) c.observe(0.7, 0.3, 0.15);
    expect(c.inverted).toBe(false);
    c.observe(0.7, 0.3, 0.15);
    expect(c.inverted).toBe(true);
    // Mixed evidence afterwards does not flip it back.
    for (let i = 0; i < 200; i++) c.observe(i % 3 === 0 ? 0.3 : 0.7, i % 3 === 0 ? 0.7 : 0.3, 0.15);
    expect(c.inverted).toBe(true);
  });

  it('ignores frames where the hands are close together (seals, crossing)', () => {
    const c = new HandednessCalibrator();
    for (let i = 0; i < 500; i++) c.observe(0.52, 0.48, 0.15);
    expect(c.inverted).toBe(false);
  });

  it('corrects the sides end-to-end when MediaPipe uses the opposite convention', () => {
    const aspect = 1280 / 720;
    const mirror = true;
    const map = coverMap(1280, 720, 1280, 720, mirror);
    const n = new HandNormalizer();
    let last: string[] = [];
    for (let i = 0; i < 60; i++) {
      const r = synthHand({ side: 'right', pose: 'open', x: 0.7, y: 0.5, size: 0.3 }, { mirror, aspect });
      const l = synthHand({ side: 'left', pose: 'open', x: 0.3, y: 0.5, size: 0.3 }, { mirror, aspect });
      // Opposite convention: labels match the true side for a raw frame.
      r.label = 'Right';
      l.label = 'Left';
      const obs = n.update([r, l], i * 33, { map, swap: false, filter: false });
      last = obs.map((o) => `${o.side}:${o.screen[9]!.x > 640 ? 'R' : 'L'}`);
    }
    expect(n.calibrator.inverted).toBe(true);
    expect(last.sort()).toEqual(['left:L', 'right:R']);
  });
});
