import { describe, expect, it } from 'vitest';
import { OneEuroBank, OneEuroFilter } from '../../src/vision/OneEuro';

const P = { minCutoff: 1.2, beta: 0.02, dCutoff: 1.0 };

describe('One Euro filter', () => {
  it('passes the first sample through', () => {
    const f = new OneEuroFilter(P);
    expect(f.filter(42, 0)).toBe(42);
  });

  it('smooths jitter on a still point', () => {
    const f = new OneEuroFilter(P);
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const inDev: number[] = [];
    const outDev: number[] = [];
    for (let i = 0; i < 600; i++) {
      const x = 100 + rand() * 4;
      const v = f.filter(x, i * 33);
      if (i > 30) {
        inDev.push(x - 100);
        outDev.push(v - 100);
      }
    }
    const std = (a: number[]) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
    expect(std(outDev)).toBeLessThan(std(inDev) * 0.5);
  });

  it('follows fast motion with little lag', () => {
    const f = new OneEuroFilter(P);
    let v = 0;
    for (let i = 0; i <= 30; i++) v = f.filter(i * 40, i * 33); // 1200 px/s
    expect(Math.abs(v - 1200)).toBeLessThan(120);
  });

  it('ignores repeated or older timestamps', () => {
    const f = new OneEuroFilter(P);
    f.filter(0, 0);
    const a = f.filter(10, 33);
    expect(f.filter(999, 33)).toBe(a);
    expect(f.filter(999, 10)).toBe(a);
  });

  it('bank filters channels independently and resets', () => {
    const b = new OneEuroBank(2, P);
    const v = [0, 100];
    b.filter(v, 0);
    expect(v).toEqual([0, 100]);
    const w = [10, 100];
    b.filter(w, 33);
    expect(w[0]).toBeGreaterThan(0);
    expect(w[0]).toBeLessThan(10);
    expect(w[1]).toBeCloseTo(100);
    b.reset();
    const x = [500, 500];
    b.filter(x, 66);
    expect(x).toEqual([500, 500]);
  });
});
