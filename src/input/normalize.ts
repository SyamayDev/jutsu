import { ONE_EURO } from '../gestures/config';
import { HandednessCalibrator, resolveSide } from '../gestures/side';
import type { HandObservation, HandSide, RawHand, Vec2, Vec3 } from '../gestures/types';
import { otherSide } from '../gestures/types';
import type { CoverMap } from '../render/coords';
import { toScreen } from '../render/coords';
import { OneEuroBank } from '../vision/OneEuro';

const N = 21;
/** A hand unseen for longer than this restarts its filter (avoids gliding from a stale position). */
const FILTER_RESET_MS = 300;

interface SideState {
  screen: OneEuroBank;
  world: OneEuroBank;
  lastT: number;
  lastPalm: Vec2 | null;
  buf: Float64Array;
  wbuf: Float64Array;
}

function makeState(): SideState {
  return {
    screen: new OneEuroBank(N * 2, ONE_EURO),
    // World landmarks are filtered in millimetres so the same beta behaves like it does for px.
    world: new OneEuroBank(N * 3, ONE_EURO),
    lastT: -Infinity,
    lastPalm: null,
    buf: new Float64Array(N * 2),
    wbuf: new Float64Array(N * 3),
  };
}

export interface NormalizeOptions {
  map: CoverMap;
  swap: boolean;
  /** Filtering can be disabled for deterministic fixtures. */
  filter?: boolean;
}

/**
 * Raw MediaPipe-style detections → display-space observations:
 *  - side from resolveSide() (+ the calibrator safety net and the swap setting),
 *  - duplicate sides resolved by proximity to the previous frame (then score),
 *  - landmarks through the shared cover/mirror mapping,
 *  - world x flipped when mirrored,
 *  - One Euro filtering per hand.
 */
export class HandNormalizer {
  readonly calibrator = new HandednessCalibrator();
  private readonly state: Record<HandSide, SideState> = { left: makeState(), right: makeState() };

  update(raw: readonly RawHand[], t: number, opts: NormalizeOptions): HandObservation[] {
    const hands = raw.filter((h) => h.landmarks.length >= N && h.worldLandmarks.length >= N).slice(0, 2);
    const swap = opts.swap !== this.calibrator.inverted;
    const sides = hands.map((h) => resolveSide(h.label, false, swap));

    if (hands.length === 2 && sides[0] === sides[1]) this.dedupe(hands, sides, opts.map);

    if (hands.length === 2) {
      const ri = sides[0] === 'right' ? 0 : 1;
      const r = hands[ri]!;
      const l = hands[1 - ri]!;
      const size =
        Math.hypot(r.landmarks[9]!.x - r.landmarks[0]!.x, r.landmarks[9]!.y - r.landmarks[0]!.y) * 2;
      // The calibrator reasons about the subject's real layout, so the user's manual swap is undone here.
      const rawRightX = opts.swap ? l.landmarks[0]!.x : r.landmarks[0]!.x;
      const rawLeftX = opts.swap ? r.landmarks[0]!.x : l.landmarks[0]!.x;
      this.calibrator.observe(rawRightX, rawLeftX, size);
    }

    const out: HandObservation[] = [];
    for (let i = 0; i < hands.length; i++) {
      out.push(this.convert(hands[i]!, sides[i]!, t, opts));
    }
    return out;
  }

  private dedupe(hands: RawHand[], sides: HandSide[], map: CoverMap): void {
    const palm = (h: RawHand) => toScreen(map, h.landmarks[9]!.x, h.landmarks[9]!.y);
    const prevR = this.state.right.lastPalm;
    const prevL = this.state.left.lastPalm;
    if (prevR && prevL) {
      const p0 = palm(hands[0]!);
      const p1 = palm(hands[1]!);
      const d = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
      const keep = d(p0, prevR) + d(p1, prevL) <= d(p0, prevL) + d(p1, prevR);
      sides[0] = keep ? 'right' : 'left';
      sides[1] = otherSide(sides[0]);
      return;
    }
    const weaker = hands[0]!.score < hands[1]!.score ? 0 : 1;
    sides[weaker] = otherSide(sides[weaker]!);
  }

  private convert(h: RawHand, side: HandSide, t: number, opts: NormalizeOptions): HandObservation {
    const st = this.state[side];
    if (t - st.lastT > FILTER_RESET_MS) {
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
    st.lastPalm = screen[9]!;
    return { side, screen, world, confidence: h.score, t, mirrored: map.mirror };
  }

  /** Forget filter history (tab hidden, camera switched, mirror toggled). */
  reset(): void {
    for (const s of [this.state.left, this.state.right]) {
      s.screen.reset();
      s.world.reset();
      s.lastT = -Infinity;
      s.lastPalm = null;
    }
  }
}
