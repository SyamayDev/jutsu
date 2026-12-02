import { labelFor } from '../gestures/side';
import type { HandSide, RawHand, RawLandmark, Vec3 } from '../gestures/types';

export type SynthPose = 'open' | 'fist' | 'two' | 'point';

/**
 * A synthetic hand described the way the user sees it on screen (display space,
 * i.e. after the mirror). The generator converts it to what MediaPipe would
 * output for the raw, un-mirrored camera frame.
 */
export interface SynthHandSpec {
  side: HandSide;
  pose: SynthPose;
  /** Palm centre in display-normalized video coordinates (0..1 across the video as displayed). */
  x: number;
  y: number;
  /** Hand length (wrist → middle fingertip) as a fraction of the video height. */
  size: number;
  /** Degrees, in the screen plane, clockwise positive. */
  roll?: number;
  /** Degrees about the vertical axis; +90 turns the palm toward screen-left. */
  yaw?: number;
  /** Degrees about the horizontal axis; + tips the fingers toward the camera. */
  pitch?: number;
  /** Optional per-finger flexion scale (0 = straight, 1 = fully curled) overriding the pose. */
  flex?: Partial<Record<FingerName, number>>;
  /** Thumb extended or tucked, overriding the pose (a thumbs-up is a fist with the thumb open). */
  thumb?: 'open' | 'tucked';
}

export interface SynthOptions {
  mirror: boolean;
  /** Video width / height. */
  aspect: number;
  /** Std-dev of landmark noise as a fraction of the hand size (e.g. 0.01). */
  noise?: number;
  rand?: () => number;
  score?: number;
}

type FingerName = 'index' | 'middle' | 'ring' | 'pinky';

interface FingerDef {
  mcp: [number, number];
  lens: [number, number, number];
  spread: number;
}

/** Canonical right hand as seen in an un-mirrored frame, palm to the camera, fingers up (metres). */
const FINGERS: Record<FingerName, FingerDef> = {
  index: { mcp: [0.026, -0.08], lens: [0.04, 0.024, 0.02], spread: 5 },
  middle: { mcp: [0.004, -0.086], lens: [0.045, 0.028, 0.022], spread: 0 },
  ring: { mcp: [-0.016, -0.081], lens: [0.042, 0.026, 0.021], spread: -5 },
  pinky: { mcp: [-0.034, -0.071], lens: [0.032, 0.02, 0.018], spread: -12 },
};
const ORDER: FingerName[] = ['index', 'middle', 'ring', 'pinky'];

export const HAND_LENGTH = 0.086 + 0.045 + 0.028 + 0.022;

const STRAIGHT: [number, number, number] = [4, 6, 4];
const CURLED: [number, number, number] = [72, 100, 70];

function poseFlex(pose: SynthPose, f: FingerName): number {
  switch (pose) {
    case 'open':
      return 0;
    case 'fist':
      return 1;
    case 'two':
      return f === 'index' || f === 'middle' ? 0 : 1;
    case 'point':
      return f === 'index' ? 0 : 1;
  }
}

const rad = (d: number) => (d * Math.PI) / 180;

function buildCanonical(spec: SynthHandSpec): Vec3[] {
  const pts: Vec3[] = new Array<Vec3>(21);
  pts[0] = { x: 0, y: 0, z: 0 };
  const thumbOpen = spec.thumb ? spec.thumb === 'open' : spec.pose === 'open';
  if (thumbOpen) {
    const cmc = { x: 0.019, y: -0.022, z: -0.006 };
    const dir = norm({ x: 0.7, y: -0.7, z: -0.12 });
    const bend = norm({ x: -0.55, y: -0.25, z: -0.8 });
    const lens = [0.034, 0.03, 0.025];
    const flex = [0, 8, 8];
    pts[1] = cmc;
    let p = cmc;
    let ang = 0;
    for (let j = 0; j < 3; j++) {
      ang += flex[j]!;
      const c = Math.cos(rad(ang));
      const s = Math.sin(rad(ang));
      const d = { x: dir.x * c + bend.x * s, y: dir.y * c + bend.y * s, z: dir.z * c + bend.z * s };
      p = { x: p.x + d.x * lens[j]!, y: p.y + d.y * lens[j]!, z: p.z + d.z * lens[j]! };
      pts[2 + j] = p;
    }
  } else {
    pts[1] = { x: 0.019, y: -0.022, z: -0.006 };
    pts[2] = { x: 0.03, y: -0.046, z: -0.022 };
    pts[3] = { x: 0.016, y: -0.062, z: -0.038 };
    pts[4] = { x: -0.002, y: -0.068, z: -0.044 };
  }
  const normal = { x: 0, y: 0, z: -1 };
  ORDER.forEach((name, fi) => {
    const def = FINGERS[name];
    const together = spec.pose === 'two' && (name === 'index' || name === 'middle');
    const spread = rad(together ? def.spread * 0.3 : def.spread);
    const d0 = { x: Math.sin(spread), y: -Math.cos(spread), z: 0 };
    const k = spec.flex?.[name] ?? poseFlex(spec.pose, name);
    const flex = STRAIGHT.map((s, j) => s + (CURLED[j]! - s) * k);
    const base = 5 + fi * 4;
    let p: Vec3 = { x: def.mcp[0], y: def.mcp[1], z: 0 };
    pts[base] = p;
    let ang = 0;
    for (let j = 0; j < 3; j++) {
      ang += flex[j]!;
      const c = Math.cos(rad(ang));
      const s = Math.sin(rad(ang));
      const d = { x: d0.x * c + normal.x * s, y: d0.y * c + normal.y * s, z: d0.z * c + normal.z * s };
      p = { x: p.x + d.x * def.lens[j]!, y: p.y + d.y * def.lens[j]!, z: p.z + d.z * def.lens[j]! };
      pts[base + 1 + j] = p;
    }
  });
  return pts;
}

function norm(v: Vec3): Vec3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

/** Box–Muller normal sample. */
function gauss(rand: () => number): number {
  const u = Math.max(1e-9, rand());
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Display chirality: a right hand looks like a left hand once the image is mirrored. */
export function displayChirality(side: HandSide, mirror: boolean): HandSide {
  return mirror ? (side === 'right' ? 'left' : 'right') : side;
}

/** Builds a MediaPipe-like detection for the raw camera frame. */
export function synthHand(spec: SynthHandSpec, opts: SynthOptions): RawHand {
  const rand = opts.rand ?? Math.random;
  const pts = buildCanonical(spec);
  if (displayChirality(spec.side, opts.mirror) === 'left') for (const p of pts) p.x = -p.x;

  // Centre on the palm (mean of 0, 5, 9, 13, 17) and rotate: pitch, then yaw, then roll.
  const palmIdx = [0, 5, 9, 13, 17];
  const c = palmIdx.reduce(
    (acc, i) => ({ x: acc.x + pts[i]!.x / 5, y: acc.y + pts[i]!.y / 5, z: acc.z + pts[i]!.z / 5 }),
    { x: 0, y: 0, z: 0 },
  );
  const [cp, sp] = [Math.cos(rad(spec.pitch ?? 0)), Math.sin(rad(spec.pitch ?? 0))];
  const [cy, sy] = [Math.cos(rad(spec.yaw ?? 0)), Math.sin(rad(spec.yaw ?? 0))];
  const [cr, sr] = [Math.cos(rad(spec.roll ?? 0)), Math.sin(rad(spec.roll ?? 0))];
  const rot = pts.map((p) => {
    let x = p.x - c.x;
    let y = p.y - c.y;
    let z = p.z - c.z;
    // pitch (x axis)
    [y, z] = [y * cp - z * sp, y * sp + z * cp];
    // yaw (y axis)
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    // roll (screen plane, clockwise with y down)
    [x, y] = [x * cr - y * sr, x * sr + y * cr];
    return { x, y, z };
  });

  const s = spec.size / HAND_LENGTH; // video heights per metre
  const noise = (opts.noise ?? 0) * spec.size;
  const wrist = rot[0]!;
  const landmarks: RawLandmark[] = rot.map((p) => {
    const X = spec.x * opts.aspect + p.x * s + gauss(rand) * noise;
    const Y = spec.y + p.y * s + gauss(rand) * noise;
    return {
      x: (opts.mirror ? opts.aspect - X : X) / opts.aspect,
      y: Y,
      z: ((p.z - wrist.z) * s) / opts.aspect,
    };
  });
  const wNoise = (opts.noise ?? 0) * HAND_LENGTH;
  const worldLandmarks: RawLandmark[] = rot.map((p) => ({
    x: (opts.mirror ? -p.x : p.x) + gauss(rand) * wNoise,
    y: p.y + gauss(rand) * wNoise,
    z: p.z + gauss(rand) * wNoise,
  }));
  return { landmarks, worldLandmarks, label: labelFor(spec.side, false), score: opts.score ?? 0.97 };
}

/** Deterministic PRNG for reproducible tests (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
