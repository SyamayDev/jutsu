import { describe, expect, it } from 'vitest';
import { ThrowDetector } from '../../src/gestures/throw';

const SHORT = 720;

function feed(
  d: ThrowDetector,
  from: number,
  to: number,
  f: (t: number) => { s: number; x: number; y: number },
) {
  for (let t = from; t <= to; t += 33) {
    const p = f(t);
    d.push(t, p.s, p.x, p.y, 'open');
  }
}

describe('throw detection', () => {
  it('a fast push toward the camera (scale ×1.3 within 250 ms) throws', () => {
    const d = new ThrowDetector();
    feed(d, 0, 1000, () => ({ s: 100, x: 800, y: 400 }));
    feed(d, 1033, 1200, (t) => ({ s: 100 + ((t - 1000) / 200) * 30, x: 800, y: 400 }));
    expect(d.check(1200, 1200, 0, SHORT)).toBe('push');
  });

  it('a fast flick (speed and distance above the thresholds) throws', () => {
    const d = new ThrowDetector();
    feed(d, 0, 1000, () => ({ s: 100, x: 800, y: 400 }));
    // 250 px in ~200 ms ≈ 1250 px/s; speed threshold = 1.6 × 720 = 1152 px/s, distance = 180 px.
    feed(d, 1033, 1200, (t) => ({ s: 100, x: 800 - ((t - 1000) / 200) * 250, y: 400 }));
    expect(d.check(1200, 1200, 1250, SHORT)).toBe('swipe');
  });

  it('ordinary slow waving does not throw', () => {
    const d = new ThrowDetector();
    let hits = 0;
    for (let t = 0; t <= 4000; t += 33) {
      // ±120 px at 0.5 Hz: peak speed ≈ 380 px/s.
      const x = 800 + Math.sin((t / 1000) * Math.PI) * 120;
      d.push(t, 100 + Math.sin(t / 700) * 5, x, 400, 'open');
      const v = Math.abs(Math.cos((t / 1000) * Math.PI) * 120 * Math.PI);
      if (d.check(t, t, v, SHORT)) hits++;
    }
    expect(hits).toBe(0);
  });

  it('a fast but short jerk is not a throw (distance below 0.25 × short side)', () => {
    const d = new ThrowDetector();
    feed(d, 0, 1000, () => ({ s: 100, x: 800, y: 400 }));
    feed(d, 1033, 1100, (t) => ({ s: 100, x: 800 - (t - 1000) * 1.5, y: 400 }));
    expect(d.check(1100, 1100, 1500, SHORT)).toBeNull();
  });

  it('needs the Rasenshuriken to be fully formed first', () => {
    const d = new ThrowDetector();
    feed(d, 0, 300, () => ({ s: 100, x: 800, y: 400 }));
    feed(d, 333, 500, (t) => ({ s: 100 + (t - 300) * 0.3, x: 800, y: 400 }));
    expect(d.check(500, 500, 0, SHORT)).toBeNull();
    expect(d.check(500, 900, 0, SHORT)).toBe('push');
  });

  it('a closed hand pushing forward is not a throw', () => {
    const d = new ThrowDetector();
    for (let t = 0; t <= 1200; t += 33) d.push(t, t < 1000 ? 100 : 100 + (t - 1000) * 0.3, 800, 400, 'fist');
    expect(d.check(1200, 1200, 0, SHORT)).toBeNull();
  });
});
