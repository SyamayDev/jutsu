import type { Sensitivity } from '../app/settings';

export const GESTURE = {
  FINGER_STRAIGHT_MAX: 40, // derajat
  FINGER_CURLED_MIN: 90, // derajat
  // A pose that is already stable keeps holding with looser limits (per-finger hysteresis):
  // a relaxed open hand (fingers slightly bent) stays "open" instead of flickering to unknown.
  FINGER_STAY_STRAIGHT_MAX: 75,
  FINGER_STAY_CURLED_MIN: 55,
  POSE_ENTER_MS: { open: 120, fist: 180, two: 150, point: 150 },
  HOLD_MS: { cross: 200, ram: 350, tiger: 350, fists: 700, ball: 200, push: 200 },
  TAJU_HOLD_MS: 2500,
  EXIT_GRACE_MS: 250,
  // Tracking drop-outs: the effect stays (full strength for the first 40 %), then fades.
  LOST_HAND_GRACE_MS: 500,
  /** One-hand jutsu need the pose this long, so poses passed through on the way do not fire. */
  HAND_HOLD_MS: 180,
  /** An active hand jutsu survives an ambiguous ("unknown") pose this long: the sign is still held. */
  HAND_STICKY_MS: 1000,
  /** After a two-hand jutsu ends, one-hand jutsu wait this long while the hands relax. */
  SETTLE_MS: 400,
  THROW: {
    minFormedMs: 800,
    pushRatio: 1.2,
    pushWindowMs: 250,
    swipeSpeed: 1.6 /* × sisi pendek viewport per detik */,
    swipeMinDist: 0.25,
    cooldownMs: 1500,
  },
  // Katon: two fingers of the right hand held for signHoldMs → charged; open the mouth → fire.
  KATON: { signHoldMs: 350, jawOpen: 0.4, maxFireMs: 3000, cooldownMs: 3000, noFaceFallbackMs: 1500 },
  // Kamui: right index finger pointing, held.
  KAMUI: { holdMs: 300 },
  // Sharingan: eyes closed ≥ closeMs, then opened (≥ mangekyoMs → Mangekyō).
  SHARINGAN: {
    closeMs: 1000,
    mangekyoMs: 2200,
    durationMs: 12000,
    cooldownMs: 1500,
    closed: 0.55,
    open: 0.3,
  },
  // Shinra Tensei: both open palms shown at shoulder level (HOLD_MS.push), then pushed toward the
  // camera: within pushWindowMs both hands grow ≥ growEach and on average ≥ grow.
  SHINRA: {
    durationMs: 1600,
    cooldownMs: 3000,
    pushWindowMs: 600,
    pushGraceMs: 350,
    grow: 1.15,
    growEach: 1.08,
  },
  // Amaterasu: while the Mangekyō is on, wink (one eye closed, the other open) for winkMs.
  AMATERASU: { winkMs: 300, durationMs: 6000, cooldownMs: 4000, closed: 0.5, open: 0.3, diff: 0.3 },
  // Susanoo: the two-fist seal while the Mangekyō is on (instead of Chakra Mode).
  SUSANOO: { durationMs: 12000, cooldownMs: 5000 },
  // Kirin: with Chidori in the left hand, raise it above the eyes and hold.
  KIRIN: { holdMs: 350, durationMs: 2600, cooldownMs: 3000 },
  // Hachimon Tonkō: thumbs up (either hand), held.
  HACHIMON: { holdMs: 500, durationMs: 12000, cooldownMs: 5000 },
  KAWARIMI: { durationMs: 5000, cooldownMs: 2000 },
  CLONES: { persistMs: 12000, waveIntervalMs: 600, delayStepMs: 120 },
  CHAKRA: { durationMs: 15000, cooldownMs: 5000, buffScale: 1.35 },
} as const;

/** One Euro filter for landmarks (screen px; world landmarks are filtered in mm). */
export const ONE_EURO = { minCutoff: 1.2, beta: 0.02, dCutoff: 1.0 } as const;

/** Thumb straightness rule (section 3.2). */
export const THUMB = { maxBend: 50, minReach: 0.55 } as const;

export const SENSITIVITY_FACTOR: Record<Sensitivity, number> = {
  relaxed: 0.7,
  normal: 1,
  strict: 1.4,
};

export type PoseKey = keyof typeof GESTURE.POSE_ENTER_MS;
export type SealKey = keyof typeof GESTURE.HOLD_MS;

/** Hold / enter times scaled by the sensitivity setting. */
export interface Timing {
  poseEnter: Record<PoseKey, number>;
  hold: Record<SealKey, number>;
  /** One-hand jutsu (Rasenshuriken, Chidori, Eisō). */
  handHold: number;
  katonHold: number;
  kamuiHold: number;
  kirinHold: number;
  hachimonHold: number;
  tajuHold: number;
}

export function timingFor(sensitivity: Sensitivity): Timing {
  const f = SENSITIVITY_FACTOR[sensitivity];
  const scale = <T extends Record<string, number>>(o: T): T =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * f)])) as T;
  return {
    poseEnter: scale({ ...GESTURE.POSE_ENTER_MS }),
    hold: scale({ ...GESTURE.HOLD_MS }),
    handHold: Math.round(GESTURE.HAND_HOLD_MS * f),
    katonHold: Math.round(GESTURE.KATON.signHoldMs * f),
    kamuiHold: Math.round(GESTURE.KAMUI.holdMs * f),
    kirinHold: Math.round(GESTURE.KIRIN.holdMs * f),
    hachimonHold: Math.round(GESTURE.HACHIMON.holdMs * f),
    // The Tajū threshold is a jutsu definition (2.5 s), not a sensitivity knob.
    tajuHold: GESTURE.TAJU_HOLD_MS,
  };
}
