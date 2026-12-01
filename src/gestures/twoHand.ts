import type { SealKey } from './config';
import type { HandPose, Vec2, Vec3 } from './types';

/** The parts of a tracked hand the seal rules need. */
export interface SealHand {
  pose: HandPose;
  screen: readonly Vec2[];
  palmCenter: Vec2;
  palmNormal: Vec3;
  scale: number;
}

export const SEAL_ORDER: readonly SealKey[] = ['ram', 'tiger', 'cross', 'fists', 'ball', 'push'];

const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const norm = (v: Vec2) => Math.hypot(v.x, v.y);

/** Two-finger segment: from mid(index MCP, middle MCP) to mid(index tip, middle tip). */
export function fingerSegment(h: SealHand): { base: Vec2; tip: Vec2; f: Vec2 } {
  const base = mid(h.screen[5]!, h.screen[9]!);
  const tip = mid(h.screen[8]!, h.screen[12]!);
  return { base, tip, f: sub(tip, base) };
}

export function angleDeg2(a: Vec2, b: Vec2): number {
  const la = norm(a);
  const lb = norm(b);
  if (la === 0 || lb === 0) return 0;
  const c = (a.x * b.x + a.y * b.y) / (la * lb);
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}

/**
 * Closest approach of segments p1→p2 and q1→q2.
 * @returns distance and the parameters (0 = start, 1 = end) of the closest points.
 */
export function segmentApproach(p1: Vec2, p2: Vec2, q1: Vec2, q2: Vec2): { d: number; s: number; t: number } {
  const d1 = sub(p2, p1);
  const d2 = sub(q2, q1);
  const r = sub(p1, q1);
  const a = d1.x * d1.x + d1.y * d1.y;
  const e = d2.x * d2.x + d2.y * d2.y;
  const f = d2.x * r.x + d2.y * r.y;
  let s: number;
  let t: number;
  if (a <= 1e-9 && e <= 1e-9) return { d: dist(p1, q1), s: 0, t: 0 };
  if (a <= 1e-9) {
    s = 0;
    t = Math.min(1, Math.max(0, f / e));
  } else {
    const c = d1.x * r.x + d1.y * r.y;
    if (e <= 1e-9) {
      t = 0;
      s = Math.min(1, Math.max(0, -c / a));
    } else {
      const b = d1.x * d2.x + d1.y * d2.y;
      const denom = a * e - b * b;
      s = denom !== 0 ? Math.min(1, Math.max(0, (b * f - c * e) / denom)) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.min(1, Math.max(0, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.min(1, Math.max(0, (b - c) / a));
      }
    }
  }
  const cp = { x: p1.x + d1.x * s, y: p1.y + d1.y * s };
  const cq = { x: q1.x + d2.x * t, y: q1.y + d2.y * t };
  return { d: dist(cp, cq), s, t };
}

/**
 * Cross (Kage Bunshin): both "two", fingers at 55°–125°, the two-finger
 * segments cross (tolerance 0.25 S). A crossing means the fingers overlap
 * along their length, not just tip to tip (that is the Ram tower).
 */
export function isCross(l: SealHand, r: SealHand, S: number): boolean {
  if (l.pose !== 'two' || r.pose !== 'two') return false;
  const a = fingerSegment(l);
  const b = fingerSegment(r);
  const ang = angleDeg2(a.f, b.f);
  if (ang < 55 || ang > 125) return false;
  const ap = segmentApproach(a.base, a.tip, b.base, b.tip);
  if (ap.d > 0.25 * S) return false;
  return Math.min(ap.s, ap.t) < 0.75;
}

/** Ram 未 (Kawarimi): tips touch, wrists apart, fingers at 20°–110°, both pointing up. */
export function isRam(l: SealHand, r: SealHand, S: number): boolean {
  if (l.pose !== 'two' || r.pose !== 'two') return false;
  const a = fingerSegment(l);
  const b = fingerSegment(r);
  if (dist(l.screen[8]!, r.screen[8]!) >= 0.45 * S) return false;
  if (dist(l.screen[0]!, r.screen[0]!) <= 1.1 * S) return false;
  const ang = angleDeg2(a.f, b.f);
  if (ang < 20 || ang > 110) return false;
  return a.f.y < 0 && b.f.y < 0;
}

/**
 * Tiger 寅 (Kawarimi too): fingers parallel (< 22°) pointing up, index MCPs close.
 * Wrists must not be far apart (the Ram signature), which keeps the two seals
 * mutually exclusive at the 20°–22° boundary.
 */
export function isTiger(l: SealHand, r: SealHand, S: number): boolean {
  if (l.pose !== 'two' || r.pose !== 'two') return false;
  const a = fingerSegment(l);
  const b = fingerSegment(r);
  if (angleDeg2(a.f, b.f) >= 22) return false;
  if (a.f.y / (norm(a.f) || 1) >= -0.6 || b.f.y / (norm(b.f) || 1) >= -0.6) return false;
  if (dist(l.screen[5]!, r.screen[5]!) >= 0.8 * S) return false;
  return dist(l.screen[0]!, r.screen[0]!) <= 1.1 * S;
}

/** Two fists (Chakra Mode): middle MCPs within 2 S (loosened from 1.4 S: simpler to do). */
export function isFists(l: SealHand, r: SealHand, S: number): boolean {
  if (l.pose !== 'fist' || r.pose !== 'fist') return false;
  return dist(l.screen[9]!, r.screen[9]!) < 2 * S;
}

/** Ball (Ōdama): open palms facing each other, 0.9–3.2 S apart, roughly level. */
export function isBall(l: SealHand, r: SealHand, S: number): boolean {
  if (l.pose !== 'open' || r.pose !== 'open') return false;
  const d = dist(l.palmCenter, r.palmCenter);
  if (d < 0.9 * S || d > 3.2 * S) return false;
  if (Math.abs(l.palmCenter.y - r.palmCenter.y) >= 0.9 * S) return false;
  // Each normal must point (in x) toward the other hand.
  const towardR = Math.sign(r.palmCenter.x - l.palmCenter.x) || 1;
  return l.palmNormal.x * towardR > 0.55 && r.palmNormal.x * -towardR > 0.55;
}

/**
 * Push (Shinra Tensei): both open palms toward the camera (normal z < −0.6,
 * |x| < 0.5 — the opposite of Ōdama), 1–7 S apart, roughly level.
 */
export function isPush(l: SealHand, r: SealHand, S: number): boolean {
  if (l.pose !== 'open' || r.pose !== 'open') return false;
  const d = dist(l.palmCenter, r.palmCenter);
  if (d < 1 * S || d > 7 * S) return false;
  if (Math.abs(l.palmCenter.y - r.palmCenter.y) >= 1.5 * S) return false;
  const facing = (n: Vec3) => n.z < -0.6 && Math.abs(n.x) < 0.5;
  return facing(l.palmNormal) && facing(r.palmNormal);
}

export type SealSet = Record<SealKey, boolean>;

/** Evaluates every seal for a pair of hands. */
export function detectSeals(l: SealHand | null, r: SealHand | null): SealSet {
  const none: SealSet = { ram: false, tiger: false, cross: false, fists: false, ball: false, push: false };
  if (!l || !r) return none;
  const S = (l.scale + r.scale) / 2;
  if (!(S > 0)) return none;
  return {
    ram: isRam(l, r, S),
    tiger: isTiger(l, r, S),
    cross: isCross(l, r, S),
    fists: isFists(l, r, S),
    ball: isBall(l, r, S),
    push: isPush(l, r, S),
  };
}

/** Screen point between the hands where the seal progress ring is drawn. */
export function sealCenter(l: SealHand, r: SealHand): Vec2 {
  return mid(l.palmCenter, r.palmCenter);
}
