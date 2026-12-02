import { ONE_EURO } from '../gestures/config';
import { HandIdentity, type BodyRef } from '../gestures/handIdentity';
import { HandednessCalibrator, resolveSide } from '../gestures/side';
import type { HandObservation, HandSide, RawHand, Vec2, Vec3 } from '../gestures/types';
import { otherSide } from '../gestures/types';
import type { CoverMap } from '../render/coords';
import { toScreen } from '../render/coords';
import { OneEuroBank } from '../vision/OneEuro';

const N = 21;
const PALM = [0, 5, 9, 13, 17] as const;
/** A hand unseen for longer than this restarts its filter (avoids gliding from a stale position). */
const FILTER_RESET_MS = 300;

interface SideState {
  /** Identity track currently feeding this side's filters. */
  owner: number;
  screen: OneEuroBank;
  world: OneEuroBank;
  lastT: number;
  buf: Float64Array;
  wbuf: Float64Array;
}

function makeState(): SideState {
  return {
    owner: 0,
    screen: new OneEuroBank(N * 2, ONE_EURO),
    // World landmarks are filtered in millimetres so the same beta behaves like it does for px.
    world: new OneEuroBank(N * 3, ONE_EURO),
    lastT: -Infinity,
    buf: new Float64Array(N * 2),
    wbuf: new Float64Array(N * 3),
  };
}

export interface NormalizeOptions {
  map: CoverMap;
  swap: boolean;
  /**
   * Where the user's body is (face, else person mask, else screen centre). Without it, sides come
   * from the labels and tracking only (unit fixtures).
   */
  body?: BodyRef | null;
  /** Filtering can be disabled for deterministic fixtures. */
  filter?: boolean;
}

/**
 * Raw MediaPipe-style detections → display-space observations:
 *  - side from HandIdentity: each hand is tracked and keeps its side; the label
 *    (resolveSide + the calibrator safety net) is only one piece of evidence,
 *    next to where the hand is relative to the body; then the swap setting,
 *  - landmarks through the shared cover/mirror mapping,
 *  - world x flipped when mirrored,
 *  - One Euro filtering per hand.
 */
export class HandNormalizer {
  readonly calibrator = new HandednessCalibrator();
  readonly identity = new HandIdentity();
  private readonly state: Record<HandSide, SideState> = { left: makeState(), right: makeState() };

  update(raw: readonly RawHand[], t: number, opts: NormalizeOptions): HandObservation[] {
    const hands = raw.filter((h) => h.landmarks.length >= N && h.worldLandmarks.length >= N).slice(0, 2);
    const { map } = opts;
    // The label convention (safety net), without the user's swap: that is applied last.
    let labels = hands.map((h) => resolveSide(h.label, false, this.calibrator.inverted));
    if (hands.length === 2 && labels[0] !== labels[1]) {
      const ri = labels[0] === 'right' ? 0 : 1;
      const r = hands[ri]!;
      const l = hands[1 - ri]!;
      const size =
        Math.hypot(r.landmarks[9]!.x - r.landmarks[0]!.x, r.landmarks[9]!.y - r.landmarks[0]!.y) * 2;
      const before = this.calibrator.inverted;
      this.calibrator.observe(r.landmarks[0]!.x, l.landmarks[0]!.x, size);
      // Beliefs built on the old label convention are worthless now.
      if (this.calibrator.inverted !== before) {
        this.identity.reset();
        labels = hands.map((h) => resolveSide(h.label, false, this.calibrator.inverted));
      }
    }

    const inputs = hands.map((h, i) => {
      const lm = h.landmarks;
      let x = 0;
      let y = 0;
      for (const k of PALM) {
        x += lm[k]!.x;
        y += lm[k]!.y;
      }
      const palm = toScreen(map, x / PALM.length, y / PALM.length);
      const w = toScreen(map, lm[0]!.x, lm[0]!.y);
      const m = toScreen(map, lm[9]!.x, lm[9]!.y);
      return { palm, scale: Math.hypot(m.x - w.x, m.y - w.y), label: labels[i]!, score: h.score };
    });
    // Mirrored display of a subject facing the camera: their right hand is on the right of the screen.
    const ids = this.identity.assign(inputs, t, { body: opts.body ?? null, rightOnRight: map.mirror });

    const out: HandObservation[] = [];
    for (let i = 0; i < hands.length; i++) {
      const natural = ids[i]!.side;
      const side = opts.swap ? otherSide(natural) : natural;
      out.push(this.convert(hands[i]!, side, ids[i]!.id, t, opts));
    }
    return out;
  }

  private convert(
    h: RawHand,
    side: HandSide,
    owner: number,
    t: number,
    opts: NormalizeOptions,
  ): HandObservation {
    const st = this.state[side];
    // A different hand on this side (or a long gap) must not glide from the old position.
    if (st.owner !== owner || t - st.lastT > FILTER_RESET_MS) {
      st.owner = owner;
      st.screen.reset();
      st.world.reset();
    }
    st.lastT = t;
    const { map } = opts;
    const tmp: Vec2 = { x: 0, y: 0 };
    for (let i = 0; i < N; i++) {
      const lm = h.landmarks[i]!;
      toScreen(map, lm.x, lm.y, tmp);
      st.buf[i * 2] = tmp.x;
      st.buf[i * 2 + 1] = tmp.y;
      const w = h.worldLandmarks[i]!;
      st.wbuf[i * 3] = (map.mirror ? -w.x : w.x) * 1000;
      st.wbuf[i * 3 + 1] = w.y * 1000;
      st.wbuf[i * 3 + 2] = w.z * 1000;
    }
    if (opts.filter !== false) {
      st.screen.filter(st.buf, t);
      st.world.filter(st.wbuf, t);
    }
    const screen: Vec2[] = new Array<Vec2>(N);
    const world: Vec3[] = new Array<Vec3>(N);
    for (let i = 0; i < N; i++) {
      screen[i] = { x: st.buf[i * 2]!, y: st.buf[i * 2 + 1]! };
      world[i] = { x: st.wbuf[i * 3]! / 1000, y: st.wbuf[i * 3 + 1]! / 1000, z: st.wbuf[i * 3 + 2]! / 1000 };
    }
    return { side, screen, world, confidence: h.score, t, mirrored: map.mirror };
  }

  /** Forget filter history (tab hidden, camera switched, mirror toggled). */
  reset(): void {
    for (const s of [this.state.left, this.state.right]) {
      s.screen.reset();
      s.world.reset();
      s.lastT = -Infinity;
      s.owner = 0;
    }
    this.identity.reset();
  }
}
