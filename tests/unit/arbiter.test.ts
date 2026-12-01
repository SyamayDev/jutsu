import { describe, expect, it } from 'vitest';
import { arbitrate, pickOneHand, type ArbiterInput } from '../../src/gestures/arbiter';

const quiet: ArbiterInput = {
  kawarimi: 'idle',
  katon: 'idle',
  seals: { ram: 'idle', tiger: 'idle', cross: 'idle', fists: 'idle', ball: 'idle', push: 'idle' },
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

  it('rule 2: while Katon fires, hand effects and every seal wait', () => {
    const a = arbitrate({ ...quiet, katon: 'active' });
    expect(a.handEffects).toBe(false);
    expect(a.oneHand).toBe(false);
    expect(a.blockAll).toBe(false);
    expect(Object.values(a.allowSeal).some(Boolean)).toBe(false);
    expect(arbitrate({ ...quiet, katon: 'releasing' }).handEffects).toBe(true);
  });

  it('rule 3: a charging/held seal blocks one-hand effects; priority Ram > Tiger > Cross > Fists > Ball > Push', () => {
    const a = arbitrate({ ...quiet, seals: { ...quiet.seals, ball: 'charging' } });
    expect(a.oneHand).toBe(false);
    expect(a.handEffects).toBe(true);
    expect(a.seal).toBe('ball');

    const order = ['ram', 'tiger', 'cross', 'fists', 'ball', 'push'] as const;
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

  it('one hand jutsu at a time: the one on stage keeps it, otherwise the right hand first', () => {
    const none = { rasenshuriken: false, katon: false, kamui: false, chidori: false, eiso: false };
    const both = { ...none, rasenshuriken: true, chidori: true };
    expect(pickOneHand(null, none)).toBeNull();
    expect(pickOneHand(null, both)).toBe('rasenshuriken');
    expect(pickOneHand(null, { ...none, eiso: true })).toBe('eiso');
    expect(pickOneHand(null, { ...none, katon: true, chidori: true })).toBe('katon');
    // Chidori already on stage: the right palm has to wait.
    expect(pickOneHand('chidori', both)).toBe('chidori');
    // Its sign ended (grace running): nobody else starts in the meantime.
    expect(pickOneHand('chidori', { ...both, chidori: false })).toBeNull();
    // Kamui on stage blocks Chidori on the other hand too.
    expect(pickOneHand('kamui', { ...both, kamui: true })).toBe('kamui');
    // Ōdama and the throw block every one-hand jutsu.
    expect(pickOneHand('odama', both)).toBeNull();
    expect(pickOneHand('throw', both)).toBeNull();
  });
});
