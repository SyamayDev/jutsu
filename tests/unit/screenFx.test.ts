import { describe, expect, it } from 'vitest';
import { FlashController, ShakeController } from '../../src/fx/screenFx';

/** Runs the flash envelope for `seconds` at 60 fps; returns the luminance peak and the number of rises. */
function simulate(flash: FlashController, seconds: number, tryEveryMs: number, strength = 0.9) {
  let peak = 0;
  let rises = 0;
  let prev = 0;
  let rising = false;
  const dt = 1 / 60;
  for (let i = 0; i < seconds * 60; i++) {
    const now = i * dt * 1000;
    if (now % tryEveryMs < dt * 1000) flash.trigger(now, strength);
    const v = flash.update(dt);
    if (v > prev + 1e-6 && !rising) {
      rises++;
      rising = true;
    } else if (v < prev - 1e-6) rising = false;
    peak = Math.max(peak, v);
    prev = v;
  }
  return { peak, rises };
}

describe('photosensitivity limits (spec 7.8)', () => {
  it('never starts more than 3 full-screen flashes per second, even when spammed', () => {
    const flash = new FlashController();
    const { rises } = simulate(flash, 5, 50);
    expect(rises).toBeLessThanOrEqual(3 * 5);
    for (let t = 0; t <= 5000; t += 100) expect(flash.recent(t)).toBeLessThanOrEqual(3);
  });

  it('with "Reduce flashes": at most 1 per second and only a soft fade', () => {
    const flash = new FlashController();
    flash.reduce = true;
    const { peak, rises } = simulate(flash, 5, 50);
    expect(rises).toBeLessThanOrEqual(5);
    expect(peak).toBeLessThanOrEqual(0.18);
  });

  it('a full flash is capped below pure white', () => {
    const flash = new FlashController();
    expect(simulate(flash, 1, 2000, 5).peak).toBeLessThanOrEqual(0.9);
  });

  it('reduced motion keeps the screen shake to a quarter', () => {
    const full = new ShakeController();
    const soft = new ShakeController();
    soft.reduce = true;
    full.trigger(20, 0.4);
    soft.trigger(20, 0.4);
    let maxFull = 0;
    let maxSoft = 0;
    for (let i = 0; i < 30; i++) {
      const a = full.update(1 / 60);
      maxFull = Math.max(maxFull, Math.abs(a.x), Math.abs(a.y));
      const b = soft.update(1 / 60);
      maxSoft = Math.max(maxSoft, Math.abs(b.x), Math.abs(b.y));
    }
    expect(maxFull).toBeLessThanOrEqual(20);
    expect(maxSoft).toBeLessThanOrEqual(5);
  });
});
