import type { Scenario } from './scenarios';
import { hand } from './scenarios';

const HOLD = 600_000;

/** Static pose used to check that the skeleton overlay sits exactly on the drawn hands. */
export const ALIGN: Scenario = {
  key: 'a',
  label: 'align',
  frames: [
    {
      at: 0,
      hands: [
        hand('right', 'open', 0.7, 0.42, { roll: -12 }),
        hand('left', 'open', 0.28, 0.5, { roll: 18, size: 0.26 }),
      ],
    },
    {
      at: HOLD,
      hands: [
        hand('right', 'open', 0.7, 0.42, { roll: -12 }),
        hand('left', 'open', 0.28, 0.5, { roll: 18, size: 0.26 }),
      ],
    },
  ],
};

/** Hands near the centre so they stay visible on a portrait (cropped) screen. */
export const ALIGN_CENTER: Scenario = {
  key: 'b',
  label: 'align-center',
  frames: [
    {
      at: 0,
      hands: [
        hand('right', 'open', 0.57, 0.45, { roll: -20, size: 0.24 }),
        hand('left', 'point', 0.43, 0.5, { roll: 10, size: 0.24 }),
      ],
    },
    {
      at: HOLD,
      hands: [
        hand('right', 'open', 0.57, 0.45, { roll: -20, size: 0.24 }),
        hand('left', 'point', 0.43, 0.5, { roll: 10, size: 0.24 }),
      ],
    },
  ],
};

export const SCENARIOS: readonly Scenario[] = [ALIGN, ALIGN_CENTER];
