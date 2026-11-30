import type { Sensitivity } from '../app/settings';

export const GESTURE = {
  FINGER_STRAIGHT_MAX: 40, // derajat
  FINGER_CURLED_MIN: 90, // derajat
  POSE_ENTER_MS: { open: 120, fist: 180, two: 150, point: 150 },
  HOLD_MS: { cross: 250, ram: 350, tiger: 400, fists: 700, ball: 200 },
  TAJU_HOLD_MS: 2500,
  EXIT_GRACE_MS: 250,
  LOST_HAND_GRACE_MS: 300,
  THROW: {
    minFormedMs: 800,
    pushRatio: 1.2,
    pushWindowMs: 250,
    swipeSpeed: 1.6 /* × sisi pendek viewport per detik */,
    swipeMinDist: 0.25,
    cooldownMs: 1500,
  },
  KATON: { chargeWindowMs: 5000, jawOpen: 0.4, maxFireMs: 3000, cooldownMs: 3000, noFaceFallbackMs: 1500 },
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
  tajuHold: number;
}

export function timingFor(sensitivity: Sensitivity): Timing {
  const f = SENSITIVITY_FACTOR[sensitivity];
  const scale = <T extends Record<string, number>>(o: T): T =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * f)])) as T;
  return {
    poseEnter: scale({ ...GESTURE.POSE_ENTER_MS }),
    hold: scale({ ...GESTURE.HOLD_MS }),
    // The Tajū threshold is a jutsu definition (2.5 s), not a sensitivity knob.
    tajuHold: GESTURE.TAJU_HOLD_MS,
  };
}
