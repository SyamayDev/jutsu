export interface Vec2 {
  x: number;
  y: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** The user's real hand. */
export type HandSide = 'left' | 'right';
export type HandPose = 'open' | 'fist' | 'two' | 'point' | 'unknown';
export type MediaPipeLabel = 'Left' | 'Right';

/** A landmark as produced by MediaPipe (normalized image coords, or metres for world landmarks). */
export interface RawLandmark {
  x: number;
  y: number;
  z: number;
}

/** One detected hand in MediaPipe's own format, relative to the raw (never mirrored) camera frame. */
export interface RawHand {
  landmarks: RawLandmark[];
  worldLandmarks: RawLandmark[];
  label: MediaPipeLabel;
  score: number;
}

/** A hand after display-space normalisation (cover-crop, mirror, side resolution, One Euro). */
export interface HandObservation {
  side: HandSide;
  /** 21 points in CSS pixels of the viewport. */
  screen: Vec2[];
  /** 21 world landmarks in metres; x flipped when mirrored so they are display-aligned. */
  world: Vec3[];
  confidence: number;
  /** ms (performance.now clock) */
  t: number;
  /** The display (and world x) was mirrored; needed for the palm normal's sign. */
  mirrored: boolean;
}

export interface TrackedHand {
  side: HandSide;
  screen: Vec2[];
  world: Vec3[];
  /** Stable pose (after hysteresis). */
  pose: HandPose;
  /** This frame's pose (before hysteresis). */
  rawPose: HandPose;
  /** Degrees, thumb..pinky. */
  fingerBend: [number, number, number, number, number];
  /** Mean of points 0, 5, 9, 13, 17 (screen px). */
  palmCenter: Vec2;
  /** Out of the palm, display-aligned (x right, y down, z away from the camera). */
  palmNormal: Vec3;
  /** Screen distance 0 → 9 (px). */
  scale: number;
  /** px/s of palmCenter, smoothed. */
  velocity: Vec2;
  /** A fist with the thumb straight and pointing up (Eight Gates). */
  thumbUp: boolean;
  confidence: number;
  /** ms */
  lastSeen: number;
}

export const HAND_CONNECTIONS: readonly [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

export function otherSide(s: HandSide): HandSide {
  return s === 'left' ? 'right' : 'left';
}
