import { describe, expect, it } from 'vitest';
import { synthHand } from '../../src/dev/synthHand';
import { HandIdentity, IDENTITY, type IdentityInput } from '../../src/gestures/handIdentity';
import type { HandSide } from '../../src/gestures/types';
import { HandNormalizer } from '../../src/input/normalize';
import { coverMap } from '../../src/render/coords';

const W = 1280;
/** Face in the middle of the screen; a body half-width of ~2.5 eye distances. */
const BODY = { x: 640, half: 180 };
const MIRRORED = { body: BODY, rightOnRight: true };

const det = (x: number, label: HandSide, extra: Partial<IdentityInput> = {}): IdentityInput => ({
  palm: { x, y: 360 },
  scale: 110,
  label,
  score: 0.95,
  ...extra,
});

describe('HandIdentity', () => {
  it('a right hand raised on the user’s right stays right while the label flickers', () => {
    const id = new HandIdentity();
    for (let i = 0; i < 90; i++) {
      // MediaPipe says "left" every other frame, and for whole stretches.
      const label: HandSide = i % 2 === 0 || (i > 30 && i < 45) ? 'left' : 'right';
      const [r] = id.assign([det(900 + Math.sin(i / 5) * 30, label)], i * 33, MIRRORED);
      expect(r!.side, `frame ${i}`).toBe('right');
    }
  });

  it('a new hand takes its side from where it appears, even when the first labels are wrong', () => {
    const id = new HandIdentity();
    const first = id.assign([det(880, 'left')], 0, MIRRORED);
    expect(first[0]!.side).toBe('right');
    const id2 = new HandIdentity();
    expect(id2.assign([det(400, 'right')], 0, MIRRORED)[0]!.side).toBe('left');
  });

  it('a hand appearing in the middle with a wrong first label is corrected within a few frames', () => {
    const id = new HandIdentity();
    // In front of the chest: the position barely tells the side.
    const x = BODY.x + 0.25 * BODY.half;
    expect(id.assign([det(x, 'left')], 0, MIRRORED)[0]!.side).toBe('left');
    let t = 0;
    let side: HandSide = 'left';
    let frames = 0;
    while (side === 'left' && frames < 10) {
      side = id.assign([det(x, 'right')], (t += 33), MIRRORED)[0]!.side;
      frames++;
    }
    expect(side).toBe('right');
    // Corrected well within the one-hand hold time (180 ms at 30 fps ≈ 6 frames).
    expect(frames).toBeLessThanOrEqual(3);
    // Once settled, a single wrong label no longer flips it.
    for (let i = 0; i < 20; i++) id.assign([det(x, 'right')], (t += 33), MIRRORED);
    expect(id.assign([det(x, 'left')], (t += 33), MIRRORED)[0]!.side).toBe('right');
  });

  it('two hands reported with the same label get different sides, by position', () => {
    const id = new HandIdentity();
    for (let i = 0; i < 20; i++) {
      const out = id.assign([det(400, 'right'), det(880, 'right')], i * 33, MIRRORED);
      expect(out.map((o) => o.side)).toEqual(['left', 'right']);
    }
  });

  it('hands brought together (seals) keep the sides they had, even when they cross the centre', () => {
    const id = new HandIdentity();
    let t = 0;
    for (let i = 0; i < 10; i++, t += 33) id.assign([det(360, 'left'), det(920, 'right')], t, MIRRORED);
    // Both hands move to the middle; the right palm even ends up slightly left of the left one.
    for (let i = 0; i <= 30; i++, t += 33) {
      const k = Math.min(1, i / 15);
      const lx = 360 + (660 - 360) * k;
      const rx = 920 + (620 - 920) * k;
      const flicker: HandSide = i % 3 === 0 ? 'right' : 'left';
      const out = id.assign([det(lx, flicker), det(rx, 'right')], t, MIRRORED);
      expect(
        out.map((o) => o.side),
        `frame ${i}`,
      ).toEqual(['left', 'right']);
    }
  });

  it('without the mirror (back camera) the user’s right hand is on the left of the screen', () => {
    const id = new HandIdentity();
    const out = id.assign([det(400, 'left')], 0, { body: BODY, rightOnRight: false });
    expect(out[0]!.side).toBe('right');
  });

  it('a hand that is lost for a while starts over', () => {
    const id = new HandIdentity();
    for (let i = 0; i < 20; i++) id.assign([det(900, 'right')], i * 33, MIRRORED);
    const later = 20 * 33 + IDENTITY.keepMs + 100;
    expect(id.assign([det(380, 'left')], later, MIRRORED)[0]!.side).toBe('left');
  });

  it('without a body reference: labels decide, single-frame flips are ignored, a lasting change flips', () => {
    const id = new HandIdentity();
    const ctx = { body: null, rightOnRight: true };
    let t = 0;
    for (let i = 0; i < 12; i++, t += 33) id.assign([det(640, 'right')], t, ctx);
    expect(id.assign([det(640, 'left')], (t += 33), ctx)[0]!.side).toBe('right');
    let side: HandSide = 'right';
    let frames = 0;
    while (side === 'right' && frames < 60) {
      side = id.assign([det(640, 'left')], (t += 33), ctx)[0]!.side;
      frames++;
    }
    expect(side).toBe('left');
    expect(frames).toBeGreaterThan(4);
  });

  it('keeps the same track id for the same hand', () => {
    const id = new HandIdentity();
    const a = id.assign([det(900, 'right')], 0, MIRRORED)[0]!.id;
    const b = id.assign([det(930, 'right')], 33, MIRRORED)[0]!.id;
    expect(b).toBe(a);
  });
});

describe('HandNormalizer with a body reference', () => {
  const aspect = W / 720;

  it('a right hand beside the face is right even when MediaPipe labels it left', () => {
    for (const mirror of [true, false]) {
      const map = coverMap(W, 720, W, 720, mirror);
      const n = new HandNormalizer();
      // Display x of the hand: on the user's right (screen right when mirrored, left when not).
      const x = mirror ? 0.72 : 0.28;
      for (let i = 0; i < 30; i++) {
        const raw = synthHand({ side: 'right', pose: 'open', x, y: 0.4, size: 0.3 }, { mirror, aspect });
        // The wrong label, in most frames.
        if (i % 4 !== 3) raw.label = raw.label === 'Left' ? 'Right' : 'Left';
        const obs = n.update([raw], i * 33, { map, swap: false, filter: false, body: { x: 640, half: 180 } });
        expect(obs[0]!.side, `mirror=${mirror} frame ${i}`).toBe('right');
      }
    }
  });

  it('the swap setting still swaps', () => {
    const map = coverMap(W, 720, W, 720, true);
    const n = new HandNormalizer();
    const raw = synthHand(
      { side: 'right', pose: 'open', x: 0.72, y: 0.4, size: 0.3 },
      { mirror: true, aspect },
    );
    const obs = n.update([raw], 0, { map, swap: true, filter: false, body: { x: 640, half: 180 } });
    expect(obs[0]!.side).toBe('left');
  });
});
