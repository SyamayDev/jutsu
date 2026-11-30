import { describe, expect, it } from 'vitest';
import { arbitrate, type ArbiterInput } from '../../src/gestures/arbiter';

const quiet: ArbiterInput = {
  kawarimi: 'idle',
  katon: 'idle',
  seals: { ram: 'idle', tiger: 'idle', cross: 'idle', fists: 'idle', ball: 'idle' },
};

describe('arbiter', () => {
  it('allows everything when nothing is going on', () => {
    const a = arbitrate(quiet);
    expect(a.blockAll).toBe(false);
    expect(a.handEffects).toBe(true);
    expect(a.oneHand).toBe(true);
    expect(a.seal).toBeNull();
    expect(Object.values(a.allowSeal).every(Boolean)).toBe(true);
  });

  it('rule 1: Kawarimi active blocks every other jutsu until the user reappears', () => {
    for (const phase of ['active', 'releasing'] as const) {
      const a = arbitrate({ ...quiet, kawarimi: phase, seals: { ...quiet.seals, cross: 'held' } });
      expect(a.blockAll).toBe(true);
      expect(a.handEffects).toBe(false);
      expect(a.oneHand).toBe(false);
      expect(Object.values(a.allowSeal).some(Boolean)).toBe(false);
    }
    // After reappearing (cooldown) nothing is blocked any more.
    expect(arbitrate({ ...quiet, kawarimi: 'cooldown' }).blockAll).toBe(false);
  });

  it('rule 2: Katon charging/active blocks hand effects, not clones or aura', () => {
    for (const phase of ['charging', 'active'] as const) {
      const a = arbitrate({ ...quiet, katon: phase });
      expect(a.handEffects).toBe(false);
      expect(a.oneHand).toBe(false);
      expect(a.blockAll).toBe(false);
      expect(a.allowSeal.cross).toBe(true);
      expect(a.allowSeal.fists).toBe(true);
    }
    expect(arbitrate({ ...quiet, katon: 'releasing' }).handEffects).toBe(true);
  });

  it('rule 3: a charging/held seal blocks one-hand effects; priority Ram > Tiger > Cross > Fists > Ball', () => {
    const a = arbitrate({ ...quiet, seals: { ...quiet.seals, ball: 'charging' } });
    expect(a.oneHand).toBe(false);
    expect(a.handEffects).toBe(true);
    expect(a.seal).toBe('ball');

    const order = ['ram', 'tiger', 'cross', 'fists', 'ball'] as const;
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const hi = order[i]!;
        const lo = order[j]!;
        const r = arbitrate({ ...quiet, seals: { ...quiet.seals, [hi]: 'charging', [lo]: 'held' } });
        expect(r.seal, `${hi} vs ${lo}`).toBe(hi);
        expect(r.allowSeal[hi]).toBe(true);
        expect(r.allowSeal[lo]).toBe(false);
      }
    }
  });

  it('rule 4: one-hand effects run when no seal is forming', () => {
    const a = arbitrate({ ...quiet, kawarimi: 'cooldown', katon: 'cooldown' });
    expect(a.oneHand).toBe(true);
    expect(a.handEffects).toBe(true);
  });
});
