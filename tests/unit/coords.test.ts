import { describe, expect, it } from 'vitest';
import { cameraDistance, coverMap, screenToWorld, toScreen, toVideo } from '../../src/render/coords';

describe('coords (cover + mirror)', () => {
  it('fills a same-aspect viewport exactly', () => {
    const m = coverMap(1280, 720, 1280, 720, false);
    expect(m.k).toBe(1);
    expect(toScreen(m, 0, 0)).toEqual({ x: 0, y: 0 });
    expect(toScreen(m, 1, 1)).toEqual({ x: 1280, y: 720 });
  });

  it('crops a landscape video on a portrait screen (sides cut off)', () => {
    const m = coverMap(390, 844, 1280, 720, false);
    expect(m.k).toBeCloseTo(844 / 720);
    expect(m.dh).toBeCloseTo(844);
    expect(m.dw).toBeCloseTo(1280 * (844 / 720));
    expect(m.oy).toBeCloseTo(0);
    expect(m.ox).toBeLessThan(0);
    // The video centre stays at the screen centre.
    const c = toScreen(m, 0.5, 0.5);
    expect(c.x).toBeCloseTo(195);
    expect(c.y).toBeCloseTo(422);
    // Left edge of the video is off-screen.
    expect(toScreen(m, 0, 0.5).x).toBeLessThan(0);
  });

  it('crops a portrait video on a landscape screen (top/bottom cut off)', () => {
    const m = coverMap(1440, 900, 720, 1280, false);
    expect(m.dw).toBeCloseTo(1440);
    expect(m.ox).toBeCloseTo(0);
    expect(m.oy).toBeLessThan(0);
    expect(toScreen(m, 0.5, 0.5)).toEqual({ x: 720, y: 450 });
  });

  it('mirrors horizontally only', () => {
    const a = coverMap(800, 600, 640, 480, false);
    const b = coverMap(800, 600, 640, 480, true);
    const pa = toScreen(a, 0.2, 0.3);
    const pb = toScreen(b, 0.2, 0.3);
    expect(pb.y).toBeCloseTo(pa.y);
    expect(pb.x).toBeCloseTo(800 - pa.x);
    expect(toScreen(b, 0, 0).x).toBeCloseTo(800);
  });

  it('toVideo inverts toScreen for every orientation and mirror state', () => {
    const cases: [number, number, number, number][] = [
      [390, 844, 1280, 720],
      [844, 390, 1280, 720],
      [1440, 900, 720, 1280],
      [1024, 1366, 640, 480],
    ];
    for (const [W, H, vw, vh] of cases) {
      for (const mirror of [false, true]) {
        const m = coverMap(W, H, vw, vh, mirror);
        for (const [nx, ny] of [
          [0.1, 0.2],
          [0.5, 0.5],
          [0.93, 0.71],
        ] as const) {
          const s = toScreen(m, nx, ny);
          const back = toVideo(m, s.x, s.y);
          expect(back.x).toBeCloseTo(nx, 9);
          expect(back.y).toBeCloseTo(ny, 9);
        }
      }
    }
  });

  it('guards against a zero-sized video (before loadedmetadata)', () => {
    const m = coverMap(800, 600, 0, 0, true);
    expect(Number.isFinite(m.k)).toBe(true);
    expect(Number.isFinite(toScreen(m, 0.5, 0.5).x)).toBe(true);
  });

  it('maps screen px onto the z = 0 plane of the effects camera', () => {
    expect(screenToWorld(1000, 600, 500, 300)).toEqual({ x: 0, y: 0, z: 0 });
    expect(screenToWorld(1000, 600, 0, 0)).toEqual({ x: -500, y: 300, z: 0 });
    expect(screenToWorld(1000, 600, 1000, 600)).toEqual({ x: 500, y: -300, z: 0 });
    // The camera sees exactly H px of the z = 0 plane vertically.
    const d = cameraDistance(600, 50);
    expect(2 * d * Math.tan((25 * Math.PI) / 180)).toBeCloseTo(600);
  });
});
