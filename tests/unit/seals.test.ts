import { describe, expect, it } from 'vitest';
import { forDisplay, placeHand, sealHands, type SealKind } from '../../src/dev/seals';
import type { SynthHandSpec } from '../../src/dev/synthHand';
import { detectSeals, keepsCross, segmentApproach, type SealSet } from '../../src/gestures/twoHand';
import { observe, pair } from './helpers';

const KINDS: SealKind[] = ['cross', 'ram', 'tiger', 'fists', 'ball', 'push'];

function seals(specs: SynthHandSpec[], mirror = true, noise = 0.003, seed = 1): SealSet {
  const { l, r } = pair(observe(forDisplay(specs, mirror), 0, { mirror, noise, seed }));
  return detectSeals(l, r);
}

function onlyTrue(s: SealSet): string[] {
  return Object.entries(s)
    .filter(([, v]) => v)
    .map(([k]) => k);
}

describe('seal confusion matrix', () => {
  it('each seal triggers itself and nothing else, across position, size, tilt, mirror and noise', () => {
    const failures: string[] = [];
    let seed = 0;
    for (const kind of KINDS) {
      for (const cx of [0.42, 0.5, 0.58]) {
        for (const cy of [0.45, 0.6]) {
          for (const size of [0.22, 0.3, 0.38]) {
            for (const tilt of [-10, 0, 10]) {
              for (const mirror of [true, false]) {
                const got = onlyTrue(seals(sealHands(kind, { cx, cy, size, tilt }), mirror, 0.003, ++seed));
                if (got.length !== 1 || got[0] !== kind) {
                  failures.push(
                    `${kind} cx=${cx} cy=${cy} s=${size} tilt=${tilt} m=${mirror} → [${got.join(',')}]`,
                  );
                }
              }
            }
          }
        }
      }
    }
    expect(failures.slice(0, 12)).toEqual([]);
  });

  it('matrix: rows = performed seal, columns = detected seal', () => {
    const matrix: Record<string, Record<string, number>> = {};
    for (const performed of KINDS) {
      matrix[performed] = {};
      for (const detected of KINDS) matrix[performed]![detected] = 0;
      for (let i = 0; i < 20; i++) {
        const s = seals(
          sealHands(performed, { cx: 0.45 + i * 0.005, size: 0.25 + (i % 5) * 0.03 }),
          i % 2 === 0,
          0.003,
          i + 100,
        );
        for (const k of KINDS) if (s[k]) matrix[performed]![k]!++;
      }
    }
    for (const p of KINDS) for (const d of KINDS) expect(matrix[p]![d], `${p}→${d}`).toBe(p === d ? 20 : 0);
  });
});

describe('negative cases trigger no seal', () => {
  const base = (
    side: 'left' | 'right',
    pose: SynthHandSpec['pose'],
    x: number,
    extra: Partial<SynthHandSpec> = {},
  ) => ({ side, pose, x, y: 0.5, size: 0.3, ...extra }) as SynthHandSpec;

  const cases: [string, SynthHandSpec[]][] = [
    ['two-finger hands far apart', [base('left', 'two', 0.25), base('right', 'two', 0.75)]],
    ['one open, one two', [base('left', 'open', 0.4), base('right', 'two', 0.6)]],
    ['fists far apart', [base('left', 'fist', 0.25), base('right', 'fist', 0.75)]],
    ['point + point', [base('left', 'point', 0.45), base('right', 'point', 0.55)]],
  ];
  for (const [name, specs] of cases) {
    it(name, () => {
      expect(onlyTrue(seals(specs))).toEqual([]);
    });
  }

  it('ball with palms toward the camera (not facing each other) is the push, not the ball', () => {
    const b = sealHands('ball').map((h) => ({ ...h, yaw: 0 }));
    expect(onlyTrue(seals(b))).toEqual(['push']);
  });

  it('push with one palm turned sideways', () => {
    const p = sealHands('push');
    expect(onlyTrue(seals([{ ...p[0]!, yaw: -70 }, p[1]!]))).toEqual([]);
  });

  it('push with the hands at very different heights', () => {
    const p = sealHands('push');
    expect(
      onlyTrue(
        seals([
          { ...p[0]!, y: p[0]!.y - 0.25 },
          { ...p[1]!, y: p[1]!.y + 0.2 },
        ]),
      ),
    ).toEqual([]);
  });

  it('open palms toward the camera, wide apart, are the push', () => {
    expect(onlyTrue(seals([base('left', 'open', 0.3), base('right', 'open', 0.7)]))).toEqual(['push']);
  });

  it('ball too far apart', () => {
    const b = sealHands('ball');
    const spread = [
      { ...b[0]!, x: b[0]!.x - 0.2 },
      { ...b[1]!, x: b[1]!.x + 0.2 },
    ];
    expect(onlyTrue(seals(spread))).toEqual([]);
  });

  it('cross at too shallow an angle (40°)', () => {
    const c = sealHands('cross');
    const shallow = [{ ...c[0]!, roll: 40 }, c[1]!];
    // Re-centre the rotated hand on the crossing point so only the angle changes.
    const moved = placeHand(
      shallow[0]!,
      (p) => ({
        x: (p[5]!.x + p[9]!.x + p[8]!.x + p[12]!.x) / 4,
        y: (p[5]!.y + p[9]!.y + p[8]!.y + p[12]!.y) / 4,
      }),
      { x: 0.5, y: 0.52 },
    );
    expect(seals([moved, shallow[1]!]).cross).toBe(false);
  });

  it('tiger with the index MCPs too far apart', () => {
    const t = sealHands('tiger');
    const apart = [
      { ...t[0]!, x: t[0]!.x - 0.06 },
      { ...t[1]!, x: t[1]!.x + 0.06 },
    ];
    expect(seals(apart).tiger).toBe(false);
  });
});

describe('real-camera leniency', () => {
  it('cross where the hidden hand’s ring finger reads half-bent (pose unknown) still counts', () => {
    const c = sealHands('cross');
    // Left hand: ring and pinky only half curled — the classifier says "unknown".
    const hidden = { ...c[0]!, flex: { ring: 0.35, pinky: 0.35 } };
    const { l, r } = pair(observe([hidden, c[1]!], 0, { noise: 0 }));
    expect(l!.pose).toBe('unknown');
    expect(detectSeals(l, r).cross).toBe(true);
  });

  it('cross at 50° (an × rather than a +) counts', () => {
    const c = sealHands('cross');
    const moved = placeHand(
      { ...c[0]!, roll: 50 },
      (p) => ({
        x: (p[5]!.x + p[9]!.x + p[8]!.x + p[12]!.x) / 4,
        y: (p[5]!.y + p[9]!.y + p[8]!.y + p[12]!.y) / 4,
      }),
      { x: 0.5, y: 0.52 },
    );
    expect(onlyTrue(seals([moved, c[1]!]))).toEqual(['cross']);
  });

  it('a held cross survives one hand losing its two fingers for a moment, not the hands parting', () => {
    const c = sealHands('cross');
    const S = (h: { scale: number }[]) => (h[0]!.scale + h[1]!.scale) / 2;
    const blurred = pair(observe([{ ...c[0]!, flex: { middle: 0.6 } }, c[1]!], 0, { noise: 0 }));
    expect(detectSeals(blurred.l, blurred.r).cross).toBe(false);
    expect(keepsCross(blurred.l!, blurred.r!, S([blurred.l!, blurred.r!]))).toBe(true);
    const apart = pair(observe([{ ...c[0]!, x: c[0]!.x - 0.3 }, c[1]!], 0, { noise: 0 }));
    expect(keepsCross(apart.l!, apart.r!, S([apart.l!, apart.r!]))).toBe(false);
  });

  it('Ōdama with the palms only partly turned toward each other (55°) is still the ball', () => {
    const b = sealHands('ball');
    const partly = [
      { ...b[0]!, yaw: -55 },
      { ...b[1]!, yaw: 55 },
    ];
    expect(onlyTrue(seals(partly))).toEqual(['ball']);
  });

  it('palms shown slightly turned (35°) are the push, not the ball', () => {
    const p = sealHands('push');
    const turned = [
      { ...p[0]!, yaw: -35 },
      { ...p[1]!, yaw: 35 },
    ];
    expect(onlyTrue(seals(turned))).toEqual(['push']);
  });

  it('ball and push never hold together, whatever the palm angle', () => {
    for (let yaw = 0; yaw <= 90; yaw += 5) {
      const b = sealHands('ball').map((h) => ({ ...h, yaw: h.side === 'right' ? yaw : -yaw }));
      const s = seals(b, true, 0);
      expect(s.ball && s.push, `yaw ${yaw}`).toBe(false);
    }
  });
});

describe('Ram vs Tiger boundary', () => {
  it('a tower sweeping from parallel to wide is never both, and moves from Tiger to Ram', () => {
    const results: { roll: number; ram: boolean; tiger: boolean }[] = [];
    for (let roll = 0; roll <= 45; roll += 1) {
      // Index tips touching above the centre; only the lean changes.
      const tip = { x: 0.5, y: 0.45 };
      const right = placeHand(
        { side: 'right', pose: 'two', x: 0.5, y: 0.5, size: 0.3, roll: -roll },
        (p) => p[8]!,
        {
          x: tip.x + 0.006,
          y: tip.y,
        },
      );
      const left = placeHand({ side: 'left', pose: 'two', x: 0.5, y: 0.5, size: 0.3, roll }, (p) => p[8]!, {
        x: tip.x - 0.006,
        y: tip.y,
      });
      const s = seals([left, right], true, 0);
      results.push({ roll, ram: s.ram, tiger: s.tiger });
      expect(s.ram && s.tiger, `roll ${roll}`).toBe(false);
    }
    const firstRam = results.find((r) => r.ram)?.roll ?? Infinity;
    const lastTiger = [...results].reverse().find((r) => r.tiger)?.roll ?? -Infinity;
    expect(results.some((r) => r.tiger)).toBe(true);
    expect(results.some((r) => r.ram)).toBe(true);
    expect(lastTiger).toBeLessThan(firstRam);
  });
});

describe('segment approach', () => {
  it('finds crossing segments and their parameters', () => {
    const r = segmentApproach({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: -5 }, { x: 5, y: 5 });
    expect(r.d).toBeCloseTo(0);
    expect(r.s).toBeCloseTo(0.5);
    expect(r.t).toBeCloseTo(0.5);
  });

  it('measures the gap of separated segments', () => {
    const r = segmentApproach({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 3 }, { x: 10, y: 3 });
    expect(r.d).toBeCloseTo(3);
  });
});
