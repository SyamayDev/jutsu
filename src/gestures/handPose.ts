import { GESTURE, THUMB } from './config';
import type { HandPose, HandSide, Vec2, Vec3 } from './types';

export type FingerState = 'straight' | 'curled' | 'unsure';
export type Bends = [number, number, number, number, number];

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (v: Vec3) => Math.hypot(v.x, v.y, v.z);

/** Angle in degrees between two vectors (0 = same direction). */
export function angleBetween(a: Vec3, b: Vec3): number {
  const la = len(a);
  const lb = len(b);
  if (la === 0 || lb === 0) return 0;
  const c = (a.x * b.x + a.y * b.y + a.z * b.z) / (la * lb);
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}

/** Bend at joint j given the chain p[j-1] → p[j] → p[j+1]. */
function jointBend(w: readonly Vec3[], a: number, b: number, c: number): number {
  return angleBetween(sub(w[b]!, w[a]!), sub(w[c]!, w[b]!));
}

/**
 * Bend per finger in degrees (thumb..pinky), from world landmarks so it is
 * independent of hand rotation. Fingers: PIP + DIP. Thumb: MCP + IP.
 */
export function fingerBends(w: readonly Vec3[]): Bends {
  const thumb = jointBend(w, 1, 2, 3) + jointBend(w, 2, 3, 4);
  const f = (base: number) =>
    jointBend(w, base, base + 1, base + 2) + jointBend(w, base + 1, base + 2, base + 3);
  return [thumb, f(5), f(9), f(13), f(17)];
}

export function fingerState(bend: number): FingerState {
  if (bend <= GESTURE.FINGER_STRAIGHT_MAX) return 'straight';
  if (bend >= GESTURE.FINGER_CURLED_MIN) return 'curled';
  return 'unsure';
}

/** Thumb straight: MCP + IP bend < 50° and its tip far enough from the index MCP. */
export function thumbStraight(w: readonly Vec3[], thumbBend: number): boolean {
  const palmWidth = len(sub(w[5]!, w[17]!));
  return thumbBend < THUMB.maxBend && len(sub(w[4]!, w[5]!)) > THUMB.minReach * palmWidth;
}

/**
 * Thumbs up: the thumb is straight (thumbStraight), points up on screen
 * (within ~40° of vertical) and its tip is above the knuckles. Combined with
 * a fist by the caller.
 */
export function isThumbUp(
  screen: readonly Vec2[],
  world: readonly Vec3[],
  bends: Bends,
  scale: number,
): boolean {
  if (!thumbStraight(world, bends[0])) return false;
  const a = screen[2]!;
  const b = screen[4]!;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.3 * scale || dy > -0.75 * len) return false;
  return b.y < Math.min(screen[5]!.y, screen[9]!.y) - 0.2 * scale;
}

/** Fingers (index..pinky) that must be straight for each pose; the others must be curled. */
const STRAIGHT: Record<Exclude<HandPose, 'unknown'>, readonly boolean[]> = {
  open: [true, true, true, true],
  fist: [false, false, false, false],
  two: [true, true, false, false],
  point: [true, false, false, false],
};

/**
 * Whether the bends still fit `pose` with the looser "stay" limits: once a pose
 * is stable, a finger only has to stay under 75° (straight) or over 55° (curled).
 */
export function keepsPose(bends: Bends, pose: HandPose): boolean {
  if (pose === 'unknown') return false;
  const want = STRAIGHT[pose];
  for (let i = 0; i < 4; i++) {
    const b = bends[i + 1]!;
    if (want[i] ? b > GESTURE.FINGER_STAY_STRAIGHT_MAX : b < GESTURE.FINGER_STAY_CURLED_MIN) return false;
  }
  return true;
}

/**
 * Pose from the four long fingers (the thumb is free in every pose). Any
 * finger in the uncertain band makes the frame `unknown`; the stabilizer then
 * keeps the previous stable pose. `held` is the current stable pose: it wins
 * while the fingers stay within its looser limits (hysteresis per finger).
 */
export function classifyPose(bends: Bends, held: HandPose = 'unknown'): HandPose {
  if (keepsPose(bends, held)) return held;
  const s = [fingerState(bends[1]), fingerState(bends[2]), fingerState(bends[3]), fingerState(bends[4])];
  const [I, M, R, P] = s;
  if (s.includes('unsure')) return 'unknown';
  if (I === 'straight' && M === 'straight' && R === 'straight' && P === 'straight') return 'open';
  if (I === 'curled' && M === 'curled' && R === 'curled' && P === 'curled') return 'fist';
  if (I === 'straight' && M === 'straight' && R === 'curled' && P === 'curled') return 'two';
  if (I === 'straight' && M === 'curled' && R === 'curled' && P === 'curled') return 'point';
  return 'unknown';
}

/** Display chirality: a right hand looks like a left hand once the image is mirrored. */
export function displaySide(side: HandSide, mirrored: boolean): HandSide {
  return mirrored ? (side === 'right' ? 'left' : 'right') : side;
}

/**
 * Unit normal pointing out of the palm, in display-aligned world axes
 * (x right, y down, z away from the camera). cross(w5 − w0, w17 − w0) points
 * out of the palm for a hand that looks like a right hand on screen, so the
 * sign is flipped for the other display chirality.
 */
export function palmNormal(w: readonly Vec3[], side: HandSide, mirrored: boolean): Vec3 {
  const a = sub(w[5]!, w[0]!);
  const b = sub(w[17]!, w[0]!);
  let n: Vec3 = { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
  const l = len(n) || 1;
  const sign = displaySide(side, mirrored) === 'right' ? 1 : -1;
  n = { x: (n.x / l) * sign, y: (n.y / l) * sign, z: (n.z / l) * sign };
  return n;
}

export function palmCenter(screen: readonly Vec2[]): Vec2 {
  let x = 0;
  let y = 0;
  for (const i of [0, 5, 9, 13, 17]) {
    x += screen[i]!.x;
    y += screen[i]!.y;
  }
  return { x: x / 5, y: y / 5 };
}

/** Reference hand size: screen distance wrist → middle MCP. */
export function handScale(screen: readonly Vec2[]): number {
  return Math.hypot(screen[9]!.x - screen[0]!.x, screen[9]!.y - screen[0]!.y);
}
