import type { HandSide, Vec2 } from '../gestures/types';
import type { SynthHandSpec } from './synthHand';
import { synthHand } from './synthHand';

export type SealKind = 'cross' | 'ram' | 'tiger' | 'fists' | 'ball' | 'push';

export interface SealOptions {
  /** Centre of the seal in display-normalized coordinates. */
  cx?: number;
  cy?: number;
  /** Hand length as a fraction of the video height. */
  size?: number;
  /** Extra in-plane rotation (deg) applied to the whole seal. */
  tilt?: number;
  /** Video aspect (width / height). */
  aspect?: number;
}

const ASPECT = 1280 / 720;

/** Display-normalized position of landmark(s) of a synthetic hand, as seen with the mirror on. */
function displayPoint(spec: SynthHandSpec, pick: (pts: Vec2[]) => Vec2, aspect: number): Vec2 {
  const raw = synthHand(spec, { mirror: true, aspect });
  const pts = raw.landmarks.map((l) => ({ x: 1 - l.x, y: l.y }));
  return pick(pts);
}

/**
 * Seals are authored for the default mirrored display. The same physical hands
 * seen without the mirror: x → 1 − x, roll → −roll, yaw → −yaw (produces the
 * identical raw camera frame).
 */
export function forDisplay(specs: SynthHandSpec[], mirror: boolean): SynthHandSpec[] {
  if (mirror) return specs;
  return specs.map((h) => ({ ...h, x: 1 - h.x, roll: -(h.roll ?? 0), yaw: -(h.yaw ?? 0) }));
}

/** Moves `spec` so that the picked point lands on `target` (exact: translation is linear). */
export function placeHand(
  spec: SynthHandSpec,
  pick: (pts: Vec2[]) => Vec2,
  target: Vec2,
  aspect = ASPECT,
): SynthHandSpec {
  const p = displayPoint(spec, pick, aspect);
  return { ...spec, x: spec.x + (target.x - p.x), y: spec.y + (target.y - p.y) };
}

const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const segMid = (p: Vec2[]) => mid(mid(p[5]!, p[9]!), mid(p[8]!, p[12]!));
const indexTip = (p: Vec2[]) => p[8]!;
const indexMcp = (p: Vec2[]) => p[5]!;
const middleMcp = (p: Vec2[]) => p[9]!;
const palm = (p: Vec2[]) => ({
  x: (p[0]!.x + p[5]!.x + p[9]!.x + p[13]!.x + p[17]!.x) / 5,
  y: (p[0]!.y + p[5]!.y + p[9]!.y + p[13]!.y + p[17]!.y) / 5,
});

function rotateAbout(v: Vec2, c: Vec2, deg: number, aspect: number): Vec2 {
  // Rotate in pixel-proportional space (x scaled by aspect).
  const a = (deg * Math.PI) / 180;
  const dx = (v.x - c.x) * aspect;
  const dy = v.y - c.y;
  return {
    x: c.x + (dx * Math.cos(a) - dy * Math.sin(a)) / aspect,
    y: c.y + dx * Math.sin(a) + dy * Math.cos(a),
  };
}

/** S (wrist → middle MCP) in display-normalized x units for a hand of `size`. */
export function scaleX(size: number, aspect = ASPECT): number {
  return (size * 0.475) / aspect;
}

/**
 * Both hands of a seal, in display space with the mirror on (see forDisplay).
 * Every seal is built so the rule that defines it holds with a comfortable margin.
 */
export function sealHands(kind: SealKind, o: SealOptions = {}): SynthHandSpec[] {
  const cx = o.cx ?? 0.5;
  const cy = o.cy ?? 0.52;
  const size = o.size ?? 0.3;
  const tilt = o.tilt ?? 0;
  const aspect = o.aspect ?? ASPECT;
  const c = { x: cx, y: cy };
  const sx = scaleX(size, aspect);
  const base = (
    side: HandSide,
    pose: SynthHandSpec['pose'],
    extra: Partial<SynthHandSpec> = {},
  ): SynthHandSpec => ({
    side,
    pose,
    x: cx,
    y: cy,
    size,
    ...extra,
  });
  const at = (offset: Vec2) => rotateAbout({ x: cx + offset.x, y: cy + offset.y }, c, tilt, aspect);

  switch (kind) {
    case 'cross': {
      // Right hand's two fingers point up, left hand's point right: a "+" crossing at their middles.
      const right = placeHand(base('right', 'two', { roll: tilt }), segMid, c, aspect);
      const left = placeHand(base('left', 'two', { roll: 90 + tilt }), segMid, c, aspect);
      return [left, right];
    }
    case 'ram': {
      // A tower: fingers lean inward, index tips touching above the centre, wrists apart.
      const apex = at({ x: 0, y: -0.05 * size });
      const gap = 0.08 * sx;
      const right = placeHand(
        base('right', 'two', { roll: -32 + tilt }),
        indexTip,
        { x: apex.x + gap, y: apex.y },
        aspect,
      );
      const left = placeHand(
        base('left', 'two', { roll: 32 + tilt }),
        indexTip,
        { x: apex.x - gap, y: apex.y },
        aspect,
      );
      return [left, right];
    }
    case 'tiger': {
      // Fingers together pointing up, palms turned toward each other, index MCPs close.
      const right = placeHand(
        base('right', 'two', { roll: tilt, yaw: 55 }),
        indexMcp,
        at({ x: 0.16 * sx, y: 0 }),
        aspect,
      );
      const left = placeHand(
        base('left', 'two', { roll: tilt, yaw: -55 }),
        indexMcp,
        at({ x: -0.16 * sx, y: 0 }),
        aspect,
      );
      return [left, right];
    }
    case 'fists': {
      const right = placeHand(
        base('right', 'fist', { roll: tilt }),
        middleMcp,
        at({ x: 0.5 * sx, y: 0 }),
        aspect,
      );
      const left = placeHand(
        base('left', 'fist', { roll: tilt }),
        middleMcp,
        at({ x: -0.5 * sx, y: 0 }),
        aspect,
      );
      return [left, right];
    }
    case 'push': {
      // Both open palms toward the camera, shoulder-width apart ("pushing" the screen).
      const right = placeHand(base('right', 'open', { roll: tilt }), palm, at({ x: 1.6 * sx, y: 0 }), aspect);
      const left = placeHand(base('left', 'open', { roll: tilt }), palm, at({ x: -1.6 * sx, y: 0 }), aspect);
      return [left, right];
    }
    case 'ball': {
      // Open palms facing each other around an imaginary ball, ~2 S apart.
      const right = placeHand(
        base('right', 'open', { roll: tilt, yaw: 70 }),
        palm,
        at({ x: 1.0 * sx, y: 0 }),
        aspect,
      );
      const left = placeHand(
        base('left', 'open', { roll: tilt, yaw: -70 }),
        palm,
        at({ x: -1.0 * sx, y: 0 }),
        aspect,
      );
      return [left, right];
    }
  }
}
