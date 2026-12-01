import { describe, expect, it } from 'vitest';
import type { SynthPose } from '../../src/dev/synthHand';
import {
  angleBetween,
  classifyPose,
  fingerBends,
  keepsPose,
  fingerState,
  palmNormal,
  thumbStraight,
} from '../../src/gestures/handPose';
import type { HandSide } from '../../src/gestures/types';
import { observe } from './helpers';

const POSES: SynthPose[] = ['open', 'fist', 'two', 'point'];
const SIDES: HandSide[] = ['left', 'right'];

describe('finger bends and pose classification', () => {
  it('classifies every pose across roll ±60°, yaw ±40°, pitch, scale, noise, side and mirror', () => {
    let n = 0;
    const failures: string[] = [];
    for (const pose of POSES) {
      for (const side of SIDES) {
        for (const mirror of [true, false]) {
          for (const roll of [-60, -30, 0, 30, 60]) {
            for (const yaw of [-40, -20, 0, 20, 40]) {
              for (const pitch of [-15, 0, 15]) {
                for (const size of [0.15, 0.3, 0.45]) {
                  const [o] = observe([{ side, pose, x: 0.5, y: 0.5, size, roll, yaw, pitch }], 0, {
                    mirror,
                    noise: 0.004,
                    seed: ++n,
                  });
                  const got = classifyPose(fingerBends(o!.world));
                  if (got !== pose)
                    failures.push(
                      `${pose} ${side} m=${mirror} r=${roll} y=${yaw} p=${pitch} s=${size} → ${got}`,
                    );
                }
              }
            }
          }
        }
      }
    }
    expect(n).toBe(4 * 2 * 2 * 5 * 5 * 3 * 3);
    expect(failures.slice(0, 10)).toEqual([]);
  });

  it('puts straight fingers below 40° and curled fingers above 90°', () => {
    const [open] = observe([{ side: 'right', pose: 'open', x: 0.5, y: 0.5, size: 0.3 }]);
    const [fist] = observe([{ side: 'right', pose: 'fist', x: 0.5, y: 0.5, size: 0.3 }]);
    const o = fingerBends(open!.world);
    const f = fingerBends(fist!.world);
    for (let i = 1; i < 5; i++) {
      expect(o[i]).toBeLessThan(40);
      expect(f[i]).toBeGreaterThan(90);
    }
  });

  it('treats the band between the thresholds as unsure → unknown pose', () => {
    expect(fingerState(20)).toBe('straight');
    expect(fingerState(40)).toBe('straight');
    expect(fingerState(65)).toBe('unsure');
    expect(fingerState(90)).toBe('curled');
    // Index half-bent: ambiguous.
    const [o] = observe([{ side: 'right', pose: 'open', x: 0.5, y: 0.5, size: 0.3, flex: { index: 0.4 } }]);
    expect(classifyPose(fingerBends(o!.world))).toBe('unknown');
  });

  it('applies the thumb rule (straight on open hand, bent on fist)', () => {
    const [open] = observe([{ side: 'left', pose: 'open', x: 0.5, y: 0.5, size: 0.3 }]);
    const [fist] = observe([{ side: 'left', pose: 'fist', x: 0.5, y: 0.5, size: 0.3 }]);
    expect(thumbStraight(open!.world, fingerBends(open!.world)[0])).toBe(true);
    expect(thumbStraight(fist!.world, fingerBends(fist!.world)[0])).toBe(false);
  });

  it('measures angles between vectors', () => {
    expect(angleBetween({ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })).toBeCloseTo(90);
    expect(angleBetween({ x: 1, y: 0, z: 0 }, { x: 2, y: 0, z: 0 })).toBeCloseTo(0);
    expect(angleBetween({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })).toBe(0);
  });
});

describe('palm normal', () => {
  for (const side of SIDES) {
    for (const mirror of [true, false]) {
      it(`points out of the palm (${side} hand, mirror ${mirror ? 'on' : 'off'})`, () => {
        const n = (yaw: number) => {
          const [o] = observe([{ side, pose: 'open', x: 0.5, y: 0.5, size: 0.3, yaw }], 0, { mirror });
          return palmNormal(o!.world, side, mirror);
        };
        // Palm facing the camera → toward the camera (−z).
        expect(n(0).z).toBeLessThan(-0.9);
        // Back of the hand to the camera → away (+z).
        expect(n(180).z).toBeGreaterThan(0.9);
        // Turned so the palm faces screen-left / screen-right.
        expect(n(70).x).toBeLessThan(-0.55);
        expect(n(-70).x).toBeGreaterThan(0.55);
      });
    }
  }
});

describe('per-finger hysteresis (a stable pose holds with looser limits)', () => {
  type B = [number, number, number, number, number];
  const fingers = (i: number, m: number, r: number, p: number): B => [20, i, m, r, p];

  it('a relaxed open hand (fingers ~60°) stays open once open, but cannot start as open', () => {
    const relaxed = fingers(60, 62, 58, 65);
    expect(classifyPose(relaxed)).toBe('unknown');
    expect(classifyPose(relaxed, 'open')).toBe('open');
    expect(keepsPose(relaxed, 'open')).toBe(true);
  });

  it('bending past the stay limit lets the next pose take over', () => {
    expect(classifyPose(fingers(80, 85, 90, 95), 'open')).toBe('unknown');
    expect(classifyPose(fingers(120, 130, 140, 150), 'open')).toBe('fist');
  });

  it('two / point / fist keep their curled fingers down to 55°', () => {
    expect(classifyPose(fingers(30, 35, 60, 58), 'two')).toBe('two');
    expect(classifyPose(fingers(30, 70, 70, 66), 'point')).toBe('point');
    expect(classifyPose(fingers(60, 58, 70, 62), 'fist')).toBe('fist');
    // …but not to a straight finger.
    expect(classifyPose(fingers(30, 35, 20, 58), 'two')).not.toBe('two');
  });

  it('never keeps "unknown"', () => {
    expect(keepsPose(fingers(10, 10, 10, 10), 'unknown')).toBe(false);
  });
});
