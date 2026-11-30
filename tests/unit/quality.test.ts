import { describe, expect, it } from 'vitest';
import { AutoQuality, TIERS, initialTier } from '../../src/render/quality';

describe('quality tiers', () => {
  it('matches the tier table', () => {
    expect(TIERS.low).toMatchObject({
      maxPixelRatio: 1,
      bloom: 'off',
      particles: 0.4,
      maxClones: 2,
      history: 8,
      haze: false,
    });
    expect(TIERS.medium).toMatchObject({
      maxPixelRatio: 1.5,
      bloom: 'half',
      particles: 0.7,
      maxClones: 4,
      history: 16,
    });
    expect(TIERS.high).toMatchObject({
      maxPixelRatio: 2,
      bloom: 'full',
      particles: 1,
      maxClones: 8,
      history: 24,
    });
    expect(TIERS.low.comboClones).toBe(1);
    expect(TIERS.medium.comboClones).toBe(2);
  });

  it('starts Medium on desktop and Low on modest touch devices', () => {
    expect(initialTier({ touch: false, deviceMemory: 2, cores: 2 })).toBe('medium');
    expect(initialTier({ touch: true, deviceMemory: 4, cores: 8 })).toBe('low');
    expect(initialTier({ touch: true, deviceMemory: 8, cores: 4 })).toBe('low');
    expect(initialTier({ touch: true, deviceMemory: 8, cores: 8 })).toBe('medium');
    expect(initialTier({ touch: true })).toBe('medium');
  });
});

describe('AutoQuality', () => {
  const run = (a: AutoQuality, seconds: number, fps: number) => {
    const changes: string[] = [];
    for (let t = 0; t < seconds; t += 0.1) {
      const c = a.update(0.1, fps);
      if (c) changes.push(c);
    }
    return changes;
  };

  it('drops one tier after 3 s below 26 fps', () => {
    const a = new AutoQuality('high');
    expect(run(a, 2.5, 20)).toEqual([]);
    expect(run(a, 1, 20)).toEqual(['medium']);
  });

  it('raises one tier after 10 s above 55 fps', () => {
    const a = new AutoQuality('low');
    expect(run(a, 9.5, 60)).toEqual([]);
    expect(run(a, 1, 60)).toEqual(['medium']);
  });

  it('changes at most once per 10 s and does not oscillate', () => {
    const a = new AutoQuality('high');
    expect(run(a, 3.2, 15)).toEqual(['medium']);
    // Still slow, but the next drop must wait for the 10 s window.
    expect(run(a, 6.5, 15)).toEqual([]);
    expect(run(a, 4, 15)).toEqual(['low']);
    // Alternating fps never triggers a change.
    const b = new AutoQuality('medium');
    for (let i = 0; i < 400; i++) expect(b.update(0.1, i % 20 < 10 ? 20 : 60)).toBeNull();
  });

  it('stays within the tier range', () => {
    const a = new AutoQuality('low');
    expect(run(a, 30, 10)).toEqual([]);
    const b = new AutoQuality('high');
    expect(run(b, 30, 90)).toEqual([]);
  });
});
