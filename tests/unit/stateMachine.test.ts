import { describe, expect, it } from 'vitest';
import { HoldTracker, JutsuMachine, PoseStabilizer } from '../../src/gestures/stateMachine';
import type { HandPose } from '../../src/gestures/types';

const enter = (p: HandPose) => (p === 'unknown' ? 250 : 120);

describe('PoseStabilizer', () => {
  it('needs the enter time before a new pose becomes stable', () => {
    const s = new PoseStabilizer();
    expect(s.update('open', 0, enter)).toBe('unknown');
    expect(s.update('open', 100, enter)).toBe('unknown');
    expect(s.update('open', 120, enter)).toBe('open');
  });

  it('ignores one or two broken frames', () => {
    const s = new PoseStabilizer();
    for (let t = 0; t <= 300; t += 33) s.update('open', t, enter);
    expect(s.stable).toBe('open');
    expect(s.update('fist', 333, enter)).toBe('open');
    expect(s.update('unknown', 366, enter)).toBe('open');
    expect(s.update('open', 400, enter)).toBe('open');
    // A glitch never accumulates across interruptions.
    expect(s.update('fist', 433, enter)).toBe('open');
    expect(s.update('open', 466, enter)).toBe('open');
    expect(s.update('fist', 500, enter)).toBe('open');
  });

  it('a long ambiguous stretch becomes unknown', () => {
    const s = new PoseStabilizer();
    for (let t = 0; t <= 200; t += 33) s.update('two', t, enter);
    for (let t = 233; t <= 600; t += 33) s.update('unknown', t, enter);
    expect(s.stable).toBe('unknown');
  });
});

describe('HoldTracker', () => {
  it('charges, holds and reports progress', () => {
    const h = new HoldTracker();
    h.update(true, 0, 400, 250);
    expect(h.phase).toBe('charging');
    expect(h.progress(200, 400)).toBeCloseTo(0.5);
    h.update(true, 399, 400, 250);
    expect(h.phase).toBe('charging');
    h.update(true, 400, 400, 250);
    expect(h.phase).toBe('held');
    expect(h.justHeld).toBe(true);
    h.update(true, 433, 400, 250);
    expect(h.justHeld).toBe(false);
  });

  it('1–2 bad frames inside the grace keep it held', () => {
    const h = new HoldTracker();
    for (let t = 0; t <= 600; t += 33) h.update(true, t, 300, 250);
    expect(h.phase).toBe('held');
    h.update(false, 633, 300, 250);
    h.update(false, 666, 300, 250);
    h.update(true, 700, 300, 250);
    expect(h.phase).toBe('held');
  });

  it('releases after the grace', () => {
    const h = new HoldTracker();
    for (let t = 0; t <= 600; t += 33) h.update(true, t, 300, 250);
    let released = -1;
    for (let t = 633; t <= 1000; t += 33) {
      h.update(false, t, 300, 250);
      if (h.justReleased && released < 0) released = t;
    }
    expect(h.phase).toBe('idle');
    expect(released).toBeGreaterThan(594 + 250);
    expect(released).toBeLessThan(594 + 250 + 40);
  });

  it('a charge survives a short dropout but resets after the grace', () => {
    const h = new HoldTracker();
    h.update(true, 0, 400, 250);
    h.update(false, 100, 400, 250);
    h.update(true, 200, 400, 250);
    h.update(true, 400, 400, 250);
    expect(h.phase).toBe('held');
    const g = new HoldTracker();
    g.update(true, 0, 400, 250);
    g.update(false, 300, 400, 250);
    expect(g.phase).toBe('idle');
  });

  it('zero hold time goes straight to held', () => {
    const h = new HoldTracker();
    h.update(true, 10, 0, 250);
    expect(h.phase).toBe('held');
    expect(h.justHeld).toBe(true);
  });
});

describe('JutsuMachine', () => {
  it('runs idle → active → releasing → cooldown → idle and counts activations', () => {
    const m = new JutsuMachine(300, 500);
    m.set('active', 0);
    expect(m.activations).toBe(1);
    m.release(100);
    expect(m.phase).toBe('releasing');
    m.advance(399);
    expect(m.phase).toBe('releasing');
    m.advance(400);
    expect(m.phase).toBe('cooldown');
    m.advance(899);
    expect(m.phase).toBe('cooldown');
    m.advance(900);
    expect(m.phase).toBe('idle');
    m.set('active', 1000);
    expect(m.activations).toBe(2);
  });
});
