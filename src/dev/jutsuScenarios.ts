import type { Keyframe, Scenario } from './scenarios';
import { hand } from './scenarios';
import { sealHands } from './seals';
import type { SynthHandSpec } from './synthHand';

const HOLD = 600_000;

/** Holds `hands` from `from` to `to` (two keyframes), optional jaw. */
function hold(from: number, to: number, hands: SynthHandSpec[], jaw = 0): Keyframe[] {
  return [
    { at: from, hands, jaw },
    { at: to, hands, jaw },
  ];
}

function scenario(key: string, label: string, frames: Keyframe[], tail = 400): Scenario {
  const end = frames[frames.length - 1]!.at;
  return { key, label, frames: [...frames, { at: end + 1, hands: [] }, { at: end + tail, hands: [] }] };
}

const R = (pose: SynthHandSpec['pose'], extra: Partial<SynthHandSpec> = {}) =>
  hand('right', pose, 0.66, 0.46, extra);
const L = (pose: SynthHandSpec['pose'], extra: Partial<SynthHandSpec> = {}) =>
  hand('left', pose, 0.34, 0.46, extra);
/** Katon: two fingers of the right hand raised beside the face. */
const KATON = R('two', { x: 0.65, y: 0.43, roll: -6 });

/** Static pose used to check that the skeleton overlay sits exactly on the drawn hands. */
export const ALIGN: Scenario = {
  key: 'a',
  label: 'align',
  frames: hold(0, HOLD, [
    // Poses that trigger no effect, so nothing covers the hands.
    hand('right', 'fist', 0.7, 0.45, { roll: -12 }),
    hand('left', 'two', 0.28, 0.46, { roll: 18, size: 0.26 }),
  ]),
};

/** Hands near the centre so they stay visible on a portrait (cropped) screen. */
export const ALIGN_CENTER: Scenario = {
  key: 'b',
  label: 'align-center',
  frames: hold(0, HOLD, [
    hand('right', 'fist', 0.57, 0.48, { roll: -20, size: 0.24 }),
    hand('left', 'two', 0.43, 0.46, { roll: 10, size: 0.24 }),
  ]),
};

/** Keys 1–0, S, M, P, V and K: one scenario per jutsu (and the clone combo). */
export const JUTSU_SCENARIOS: readonly Scenario[] = [
  scenario('1', 'rasenshuriken', [
    { at: 0, hands: [R('open')] },
    { at: 1400, hands: [R('open', { yaw: -28 })] },
    { at: 2600, hands: [R('open', { yaw: 28, roll: 10 })] },
    { at: 3800, hands: [R('open', { yaw: 0 })] },
    { at: 4400, hands: [R('open')] },
  ]),
  scenario(
    '2',
    'throw',
    [
      { at: 0, hands: [R('open', { size: 0.28 })] },
      { at: 1500, hands: [R('open', { size: 0.28 })] },
      // Fast push toward the camera: the hand grows 1.5× in 150 ms.
      { at: 1650, hands: [R('open', { size: 0.42, x: 0.62 })] },
      { at: 1900, hands: [R('open', { size: 0.42, x: 0.62 })] },
    ],
    2600,
  ),
  scenario('3', 'chidori', [
    { at: 0, hands: [L('open')] },
    { at: 1800, hands: [L('open', { y: 0.5, roll: 8 })] },
    { at: 3600, hands: [L('open')] },
  ]),
  scenario('4', 'eiso', [
    { at: 0, hands: [L('point', { roll: 55, y: 0.52 })] },
    { at: 1800, hands: [L('point', { roll: 40, y: 0.48 })] },
    { at: 3600, hands: [L('point', { roll: 55, y: 0.52 })] },
  ]),
  scenario('5', 'kageBunshin', hold(0, 1700, sealHands('cross', { cy: 0.5 })), 3200),
  scenario('6', 'taju', hold(0, 4200, sealHands('cross', { cy: 0.5 })), 600),
  scenario('7', 'kawarimi', hold(0, 1000, sealHands('ram', { cy: 0.46 }))),
  scenario('8', 'odama', [
    { at: 0, hands: sealHands('ball', { cy: 0.5, size: 0.27 }) },
    { at: 1800, hands: sealHands('ball', { cy: 0.48, size: 0.3 }) },
    { at: 3600, hands: sealHands('ball', { cy: 0.5, size: 0.27 }) },
  ]),
  scenario(
    '9',
    'katon',
    [
      // Two fingers of the right hand up, then the mouth opens.
      { at: 0, hands: [KATON], jaw: 0 },
      { at: 800, hands: [KATON], jaw: 0 },
      { at: 1000, hands: [KATON], jaw: 0.85 },
      { at: 2900, hands: [KATON], jaw: 0.85 },
      { at: 3100, hands: [KATON], jaw: 0 },
      { at: 3300, hands: [KATON], jaw: 0 },
    ],
    600,
  ),
  scenario('0', 'chakra', hold(0, 1500, sealHands('fists', { cy: 0.55 }))),
  // Sharingan: eyes closed ~1.2 s, then open. Mangekyō: closed 2.5 s.
  scenario(
    's',
    'sharingan',
    [
      { at: 0, hands: [], eyes: 1 },
      { at: 1200, hands: [], eyes: 1 },
      { at: 1201, hands: [], eyes: 0 },
      { at: 1500, hands: [], eyes: 0 },
    ],
    300,
  ),
  scenario(
    'm',
    'mangekyo',
    [
      { at: 0, hands: [], eyes: 1 },
      { at: 2500, hands: [], eyes: 1 },
      { at: 2501, hands: [], eyes: 0 },
      { at: 2800, hands: [], eyes: 0 },
    ],
    300,
  ),
  // Shinra Tensei: both palms shown at shoulder level, then pushed toward the camera (they grow).
  scenario('p', 'shinraTensei', [
    { at: 0, hands: sealHands('push', { cy: 0.46, size: 0.26 }) },
    { at: 650, hands: sealHands('push', { cy: 0.46, size: 0.26 }) },
    { at: 900, hands: sealHands('push', { cy: 0.46, size: 0.33 }) },
    { at: 1500, hands: sealHands('push', { cy: 0.46, size: 0.33 }) },
  ]),
  scenario('v', 'kamui', [
    { at: 0, hands: [R('point', { roll: -8, y: 0.44 })] },
    { at: 1400, hands: [R('point', { roll: -14, y: 0.42, x: 0.64 })] },
    { at: 2800, hands: [R('point', { roll: -8, y: 0.44 })] },
  ]),
  // Amaterasu: the Mangekyō first (eyes closed 2.5 s), then a wink.
  scenario(
    't',
    'amaterasu',
    [
      { at: 0, hands: [], eyes: 1 },
      { at: 2500, hands: [], eyes: 1 },
      { at: 2501, hands: [] },
      { at: 3000, hands: [] },
      { at: 3001, hands: [], wink: 1 },
      { at: 3700, hands: [], wink: 1 },
      { at: 3701, hands: [] },
      { at: 4000, hands: [] },
    ],
    300,
  ),
  // Susanoo: the Mangekyō first, then two fists.
  scenario(
    'u',
    'susanoo',
    [
      { at: 0, hands: [], eyes: 1 },
      { at: 2500, hands: [], eyes: 1 },
      { at: 2501, hands: [] },
      { at: 2800, hands: [] },
      ...hold(2801, 4300, sealHands('fists', { cy: 0.55 })),
    ],
    400,
  ),
  // Kirin: Chidori in the left hand, then raised above the head.
  scenario('i', 'kirin', [
    { at: 0, hands: [L('open')] },
    { at: 1000, hands: [L('open')] },
    { at: 1500, hands: [L('open', { x: 0.3, y: 0.17 })] },
    { at: 2700, hands: [L('open', { x: 0.3, y: 0.17 })] },
  ]),
  // Hachimon Tonkō: a thumbs up.
  scenario('g', 'hachimon', hold(0, 1300, [R('fist', { thumb: 'open', roll: 38, y: 0.44 })])),
  scenario(
    'k',
    'combo',
    [
      ...hold(0, 3300, sealHands('cross', { cy: 0.5 })),
      { at: 3301, hands: [] },
      { at: 3700, hands: [] },
      { at: 3701, hands: [R('open')] },
      { at: 6800, hands: [R('open', { yaw: 10 })] },
    ],
    600,
  ),
];

export const SCENARIOS: readonly Scenario[] = [ALIGN, ALIGN_CENTER, ...JUTSU_SCENARIOS];
