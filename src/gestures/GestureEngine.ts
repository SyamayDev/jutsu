import type { JutsuId } from '../jutsu/meta';
import {
  ONE_HAND_ORDER,
  arbitrate,
  pickOneHand,
  type ArbiterOutput,
  type HandJutsu,
  type OneHandJutsu,
} from './arbiter';
import { GESTURE, type SealKey, type Timing } from './config';
import { classifyPose, fingerBends, handScale, isThumbUp, palmCenter, palmNormal } from './handPose';
import {
  HoldTracker,
  JutsuMachine,
  PoseStabilizer,
  UNKNOWN_ENTER_MS,
  type HoldPhase,
  type JutsuPhase,
} from './stateMachine';
import { ThrowDetector, type ThrowKind } from './throw';
import { SEAL_ORDER, detectSeals, keepsCross, sealCenter } from './twoHand';
import type { HandObservation, HandPose, HandSide, TrackedHand, Vec2 } from './types';
import { otherSide } from './types';

export type EngineJutsuId = JutsuId | 'combo';

export const ALL_JUTSU: readonly EngineJutsuId[] = [
  'rasenshuriken',
  'throw',
  'chidori',
  'eiso',
  'kageBunshin',
  'taju',
  'kawarimi',
  'odama',
  'katon',
  'chakra',
  'sharingan',
  'shinraTensei',
  'kamui',
  'amaterasu',
  'susanoo',
  'kirin',
  'hachimon',
  'combo',
];

export interface JutsuView {
  phase: JutsuPhase;
  since: number;
  progress: number;
  activations: number;
  sub: string;
  /** 0..1 visibility multiplier (fades while the driving hand is lost). */
  intensity: number;
}

export interface SealView {
  phase: HoldPhase;
  progress: number;
  center: Vec2 | null;
}

export interface FaceInfo {
  present: boolean;
  jawOpen: number;
  /** Mouth centre in screen px. */
  mouth: Vec2 | null;
  /** Iris centres in screen px, when known. */
  eyes?: readonly [Vec2, Vec2] | null;
  /** Iris radius in screen px. */
  irisR?: number;
  /** 0 = eyes open … 1 = closed (mean of both eyes). */
  blink?: number;
  /** Per eye, 0 open … 1 closed (a wink closes one). */
  blinkL?: number;
  blinkR?: number;
  t: number;
}

export type FaceModelState = 'loading' | 'ready' | 'failed';

export interface GestureEvent {
  type: 'activate' | 'release' | 'unsupported';
  id: EngineJutsuId;
  t: number;
}

export interface GestureContext {
  timing: Timing;
  kawarimiMs: number;
  clonePersistMs: number;
  viewport: { W: number; H: number };
  segmentation: boolean;
  faceModel: FaceModelState;
}

export interface ThrowInfo {
  kind: ThrowKind;
  origin: Vec2;
  scale: number;
  t: number;
}

export interface KatonInfo {
  origin: 'mouth' | 'hands';
  point: Vec2 | null;
  /** Charged but the face is not in view (hint shown). */
  noFace: boolean;
}

export interface GestureFrame {
  t: number;
  left: TrackedHand | null;
  right: TrackedHand | null;
  fade: Record<HandSide, number>;
  seals: Record<SealKey, SealView>;
  jutsu: Record<EngineJutsuId, JutsuView>;
  events: GestureEvent[];
  arbiter: ArbiterOutput;
  throwInfo: ThrowInfo | null;
  katon: KatonInfo;
  /** Latest face observation (mouth, eyes) for the face jutsu. */
  face: FaceInfo;
  /** Where the Shinra Tensei shockwave starts (between the palms when it fired). */
  shinraCenter: Vec2 | null;
  /** Where Kirin strikes: the raised Chidori hand. */
  kirinPoint: Vec2 | null;
  /** Remaining clone persistence (ms) while Tajū clones linger. */
  persistLeft: number;
}

interface HandSnapshot {
  t: number;
  left: TrackedHand | null;
  right: TrackedHand | null;
}

/** Both hands' sizes at one instant (Shinra Tensei's push toward the camera makes them grow). */
interface PushSample {
  t: number;
  l: number;
  r: number;
}

const SIDES: readonly HandSide[] = ['left', 'right'];
const SEG_JUTSU: ReadonlySet<EngineJutsuId> = new Set([
  'kageBunshin',
  'taju',
  'kawarimi',
  'chakra',
  'susanoo',
]);
/** Winking again only counts once the eyes have opened (one Amaterasu per wink). */
const WINK_USED = -2;

/** Which hand and pose each one-hand jutsu needs. */
const ONE_HAND: Readonly<Record<OneHandJutsu, { side: HandSide; pose: HandPose }>> = {
  rasenshuriken: { side: 'right', pose: 'open' },
  katon: { side: 'right', pose: 'two' },
  kamui: { side: 'right', pose: 'point' },
  chidori: { side: 'left', pose: 'open' },
  eiso: { side: 'left', pose: 'point' },
};
/** Hand jutsu, in the order checked for "who is on stage". */
const HAND_JUTSU: readonly HandJutsu[] = [
  'odama',
  'throw',
  'rasenshuriken',
  'katon',
  'kamui',
  'chidori',
  'eiso',
];
const IS_HAND: ReadonlySet<EngineJutsuId> = new Set(HAND_JUTSU);
/** Lingering modes that let exactly one hand jutsu run on top (powered up / copied by clones). */
const MODES: ReadonlySet<EngineJutsuId> = new Set(['chakra', 'taju', 'sharingan', 'susanoo', 'hachimon']);
/** Not hand jutsu, but they too run on top of the lingering modes (they come out of one). */
const ON_TOP: ReadonlySet<EngineJutsuId> = new Set(['amaterasu', 'kirin']);
/** Two-hand jutsu: when one ends, the hands relax through other poses (GESTURE.SETTLE_MS). */
const TWO_HAND: ReadonlySet<EngineJutsuId> = new Set([
  'kageBunshin',
  'taju',
  'kawarimi',
  'chakra',
  'odama',
  'shinraTensei',
  'susanoo',
]);

/** Release / cooldown durations per jutsu (ms). */
const LIFECYCLE: Record<EngineJutsuId, [number, number]> = {
  rasenshuriken: [350, 200],
  throw: [600, GESTURE.THROW.cooldownMs],
  chidori: [300, 200],
  eiso: [300, 200],
  kageBunshin: [1300, 300],
  taju: [2200, 500],
  kawarimi: [700, GESTURE.KAWARIMI.cooldownMs],
  odama: [450, 300],
  katon: [700, GESTURE.KATON.cooldownMs],
  chakra: [900, GESTURE.CHAKRA.cooldownMs],
  sharingan: [600, GESTURE.SHARINGAN.cooldownMs],
  shinraTensei: [700, GESTURE.SHINRA.cooldownMs],
  kamui: [400, 200],
  amaterasu: [1200, GESTURE.AMATERASU.cooldownMs],
  susanoo: [900, GESTURE.SUSANOO.cooldownMs],
  kirin: [700, GESTURE.KIRIN.cooldownMs],
  hachimon: [900, GESTURE.HACHIMON.cooldownMs],
  combo: [400, 0],
};

const THROW_ACTIVE_MS = 2200; // 0.6 s flight + 1.6 s blast
const KATON_HANDS_FIRE_MS = 2200;
const JAW_CLOSE = 0.3;
const HISTORY_MS = 1400;

/** Between the index and middle fingertips (where two raised fingers point). */
function fingerTips(h: TrackedHand): Vec2 {
  return { x: (h.screen[8]!.x + h.screen[12]!.x) / 2, y: (h.screen[8]!.y + h.screen[12]!.y) / 2 };
}

/**
 * Turns hand (and face) observations into stable poses, two-hand seals and
 * jutsu lifecycles. One jutsu at a time: the jutsu on stage keeps it until it
 * ends; lingering modes (Chakra Mode, Tajū clones, Sharingan) accept one hand
 * jutsu on top. Pure logic: no DOM, no WebGL — fully unit-testable.
 */
export class GestureEngine {
  private readonly hands: Record<HandSide, TrackedHand | null> = { left: null, right: null };
  private readonly missingSince: Record<HandSide, number> = { left: -1, right: -1 };
  private readonly stab: Record<HandSide, PoseStabilizer> = {
    left: new PoseStabilizer(),
    right: new PoseStabilizer(),
  };
  private readonly sealTrackers: Record<SealKey, HoldTracker> = {
    ram: new HoldTracker(),
    tiger: new HoldTracker(),
    cross: new HoldTracker(),
    fists: new HoldTracker(),
    ball: new HoldTracker(),
    push: new HoldTracker(),
  };
  private readonly poseTrackers: Record<OneHandJutsu, HoldTracker> = {
    rasenshuriken: new HoldTracker(),
    katon: new HoldTracker(),
    kamui: new HoldTracker(),
    chidori: new HoldTracker(),
    eiso: new HoldTracker(),
  };
  readonly m: Record<EngineJutsuId, JutsuMachine>;
  private readonly throwDetector = new ThrowDetector();
  /** Thumbs up held (Eight Gates). */
  private readonly thumbTracker = new HoldTracker();
  /** Chidori hand raised above the head (Kirin). */
  private readonly kirinTracker = new HoldTracker();
  private kirinPoint: Vec2 | null = null;
  private winkSince = -1;
  private face: FaceInfo = { present: false, jawOpen: 0, mouth: null, t: -Infinity };
  private katonFaceSeen = -Infinity;
  private katonChargedAt = 0;
  private katonFireOrigin: 'mouth' | 'hands' = 'mouth';
  /** Fallback fire origin (fingertips when the fire started without a face model). */
  private katonHandsPoint: Vec2 | null = null;
  /** After a fire the mouth has to close before the next one. */
  private katonNeedsClose = false;
  private jawClosedSince = -1;
  private eyesClosedSince = -1;
  private shinraCenter: Vec2 | null = null;
  /** Last time both palms were shown (Shinra Tensei ready for the push). */
  private shinraReadyAt = -Infinity;
  private pushHist: PushSample[] = [];
  private persistUntil = 0;
  private chakraFistsReleased = false;
  private unsupportedShown: Partial<Record<SealKey, boolean>> = {};
  private throwInfo: ThrowInfo | null = null;
  private history: HandSnapshot[] = [];
  private events: GestureEvent[] = [];
  private lastFrame: GestureFrame | null = null;
  /** When a two-hand seal or jutsu last ended (one-hand jutsu wait GESTURE.SETTLE_MS after it). */
  private twoHandEndedAt = -Infinity;

  constructor() {
    this.m = Object.fromEntries(
      ALL_JUTSU.map((id) => [id, new JutsuMachine(LIFECYCLE[id][0], LIFECYCLE[id][1])]),
    ) as Record<EngineJutsuId, JutsuMachine>;
  }

  // ───────── input ─────────

  ingest(obs: readonly HandObservation[], t: number, timing: Timing): void {
    const enter = (p: HandPose) => (p === 'unknown' ? UNKNOWN_ENTER_MS : timing.poseEnter[p]);
    for (const side of SIDES) {
      const o = obs.find((h) => h.side === side);
      if (!o) {
        if (this.hands[side] && this.missingSince[side] < 0) this.missingSince[side] = t;
        continue;
      }
      this.missingSince[side] = -1;
      const prev = this.hands[side];
      const bends = fingerBends(o.world);
      const raw = classifyPose(bends, this.stab[side].stable);
      const pose = this.stab[side].update(raw, t, enter);
      const pc = palmCenter(o.screen);
      const scale = handScale(o.screen);
      let velocity: Vec2 = { x: 0, y: 0 };
      if (prev) {
        const dt = (t - prev.lastSeen) / 1000;
        if (dt > 0 && dt < 0.25) {
          const vx = (pc.x - prev.palmCenter.x) / dt;
          const vy = (pc.y - prev.palmCenter.y) / dt;
          velocity = { x: prev.velocity.x * 0.4 + vx * 0.6, y: prev.velocity.y * 0.4 + vy * 0.6 };
        }
      }
      const hand: TrackedHand = {
        side,
        screen: o.screen,
        world: o.world,
        pose,
        rawPose: raw,
        fingerBend: bends,
        palmCenter: pc,
        palmNormal: palmNormal(o.world, side, o.mirrored),
        scale,
        velocity,
        thumbUp: pose === 'fist' && isThumbUp(o.screen, o.world, bends, scale),
        confidence: o.confidence,
        lastSeen: t,
      };
      this.hands[side] = hand;
      if (side === 'right') this.throwDetector.push(t, hand.scale, pc.x, pc.y, pose);
    }
    this.history.push({ t, left: this.hands.left, right: this.hands.right });
    while (this.history.length > 0 && this.history[0]!.t < t - HISTORY_MS) this.history.shift();
    const L = this.hands.left;
    const R = this.hands.right;
    if (L && R && L.lastSeen === t && R.lastSeen === t) {
      this.pushHist.push({ t, l: L.scale, r: R.scale });
      while (this.pushHist.length > 0 && this.pushHist[0]!.t < t - GESTURE.SHINRA.pushWindowMs)
        this.pushHist.shift();
    }
  }

  setFace(face: FaceInfo): void {
    this.face = face;
  }

  /** Hands as they were `delayMs` ago (clones replay the user's jutsu with their own delay). */
  handsAt(now: number, delayMs: number): HandSnapshot | null {
    const target = now - delayMs;
    let best: HandSnapshot | null = null;
    for (const s of this.history) {
      if (s.t <= target) best = s;
      else break;
    }
    return best ?? this.history[0] ?? null;
  }

  // ───────── per frame ─────────

  tick(t: number, ctx: GestureContext): GestureFrame {
    this.events = [];
    const fade = this.updateLostHands(t);
    const L = this.hands.left;
    const R = this.hands.right;
    const grace = (needsBoth: boolean, side?: HandSide) => {
      const present = needsBoth ? L !== null && R !== null : side ? this.hands[side] !== null : true;
      return present ? GESTURE.EXIT_GRACE_MS : 0;
    };

    // 1) Seals with arbitration.
    const raw = detectSeals(L, R);
    // A held cross survives the moments when the crossed fingers hide each other.
    if (!raw.cross && L && R && this.sealTrackers.cross.phase === 'held')
      raw.cross = keepsCross(L, R, (L.scale + R.scale) / 2);
    const want = {} as Record<SealKey, HoldPhase>;
    for (const k of SEAL_ORDER) {
      const tr = this.sealTrackers[k];
      want[k] = tr.phase !== 'idle' ? tr.phase : raw[k] ? 'charging' : 'idle';
    }
    const k0 = this.m.katon;
    const katonFiring = k0.phase === 'active' && k0.sub === 'fire';
    const arb = arbitrate({
      kawarimi: this.m.kawarimi.phase,
      katon: katonFiring ? 'active' : 'idle',
      seals: want,
    });
    for (const k of SEAL_ORDER) {
      const tr = this.sealTrackers[k];
      if (!arb.allowSeal[k]) {
        if (tr.phase !== 'idle') tr.cancel();
        else tr.reset();
        continue;
      }
      tr.update(raw[k], t, ctx.timing.hold[k], grace(true));
      // Hands leaving a seal pass through other poses: one-hand jutsu wait a moment.
      if (tr.justReleased) this.twoHandEndedAt = t;
    }

    // 2) One-hand jutsu — one at a time.
    const settled = t - this.twoHandEndedAt >= GESTURE.SETTLE_MS;
    const wish = {} as Record<OneHandJutsu, boolean>;
    for (const id of ONE_HAND_ORDER) wish[id] = this.signShown(id, t, arb, settled);
    // No new Rasenshuriken until the throw is over.
    wish.rasenshuriken &&= this.m.throw.phase === 'idle';
    // Katon is two fingers of the right hand only: two fingers on both hands are a seal in the making.
    wish.katon &&= L?.pose !== 'two';
    // Kirin used the Chidori up: no new one while the lightning strikes.
    wish.chidori &&= this.m.kirin.phase !== 'active' && this.m.kirin.phase !== 'releasing';
    const pick = pickOneHand(this.handOnStage(), wish);
    for (const id of ONE_HAND_ORDER) {
      this.poseTrackers[id].update(pick === id, t, this.holdFor(id, ctx), grace(false, ONE_HAND[id].side));
    }

    // 3) Jutsu lifecycles.
    for (const id of ALL_JUTSU) this.m[id].advance(t);
    if (arb.blockAll) this.releaseAllExcept('kawarimi', t);
    this.updateKawarimi(t, ctx);
    this.updateKaton(t, ctx, arb);
    this.updateChakra(t, ctx);
    this.updateClones(t, ctx);
    this.updateShinra(t, ctx);
    this.updateSharingan(t, ctx);
    this.updateAmaterasu(t, ctx);
    this.updateHachimon(t, ctx, arb, settled);
    this.updateHeld('odama', this.sealTrackers.ball, ctx.timing.hold.ball, t, arb.handEffects);
    for (const id of ['rasenshuriken', 'kamui', 'chidori', 'eiso'] as const) {
      this.updateHeld(id, this.poseTrackers[id], this.holdFor(id, ctx), t, arb.handEffects);
    }
    this.updateThrow(t, ctx, arb);
    this.updateKirin(t, ctx);
    this.updateCombo(t);

    const k = this.m.katon;
    const frame: GestureFrame = {
      t,
      left: L,
      right: R,
      fade,
      seals: this.sealViews(t, ctx, L, R),
      jutsu: this.jutsuViews(fade),
      events: this.events,
      arbiter: arb,
      throwInfo: this.throwInfo,
      katon: {
        origin: this.katonFireOrigin,
        point: this.katonPoint(R),
        noFace:
          k.phase === 'active' &&
          k.sub === 'charged' &&
          ctx.faceModel !== 'failed' &&
          t - this.katonFaceSeen > 600,
      },
      face: this.face,
      shinraCenter: this.shinraCenter,
      kirinPoint: this.kirinPoint,
      persistLeft:
        this.m.taju.phase === 'active' && this.m.taju.sub === 'persist'
          ? Math.max(0, this.persistUntil - t)
          : 0,
    };
    this.lastFrame = frame;
    return frame;
  }

  get frame(): GestureFrame | null {
    return this.lastFrame;
  }

  private holdFor(id: OneHandJutsu, ctx: GestureContext): number {
    if (id === 'katon') return ctx.timing.katonHold;
    if (id === 'kamui') return ctx.timing.kamuiHold;
    return ctx.timing.handHold;
  }

  /**
   * Is the one-hand sign of `id` being shown? An active jutsu survives an
   * ambiguous pose for a while (the sign is still held); a new one waits until
   * the hands have settled after a two-hand seal.
   */
  private signShown(id: OneHandJutsu, t: number, arb: ArbiterOutput, settled: boolean): boolean {
    const { side, pose } = ONE_HAND[id];
    const h = this.hands[side];
    if (!h || !arb.oneHand) return false;
    const active = this.m[id].phase === 'active';
    if (!active && !settled) return false;
    // Two open palms are a two-hand sign in the making (Ōdama, Shinra Tensei): no single palm starts.
    if (!active && pose === 'open' && this.hands[otherSide(side)]?.pose === 'open') return false;
    if (h.pose === pose) return true;
    return active && h.pose === 'unknown' && t - this.stab[side].stableSince < GESTURE.HAND_STICKY_MS;
  }

  private updateLostHands(t: number): Record<HandSide, number> {
    const fade: Record<HandSide, number> = { left: 1, right: 1 };
    for (const side of SIDES) {
      if (!this.hands[side]) {
        fade[side] = 0;
        continue;
      }
      const since = this.missingSince[side];
      if (since < 0) continue;
      const lost = t - since;
      const G = GESTURE.LOST_HAND_GRACE_MS;
      if (lost >= G) {
        this.hands[side] = null;
        this.missingSince[side] = -1;
        this.stab[side].reset();
        if (side === 'right') this.throwDetector.reset();
        fade[side] = 0;
      } else {
        // Short drop-outs stay invisible; only a longer loss fades the effect out.
        fade[side] = lost < G * 0.4 ? 1 : 1 - (lost - G * 0.4) / (G * 0.6);
      }
    }
    return fade;
  }

  private emit(type: GestureEvent['type'], id: EngineJutsuId, t: number): void {
    this.events.push({ type, id, t });
  }

  private activate(id: EngineJutsuId, t: number, sub = ''): void {
    this.m[id].set('active', t, sub);
    this.emit('activate', id, t);
  }

  private release(id: EngineJutsuId, t: number): void {
    const m = this.m[id];
    if (m.phase === 'active') {
      m.set('releasing', t, m.sub);
      this.emit('release', id, t);
      if (TWO_HAND.has(id)) this.twoHandEndedAt = t;
    } else if (m.phase === 'charging') {
      m.set('idle', t);
    }
  }

  private releaseAllExcept(keep: EngineJutsuId, t: number): void {
    for (const id of ALL_JUTSU) if (id !== keep) this.release(id, t);
  }

  /** The hand jutsu currently charging or active, if any. */
  private handOnStage(): HandJutsu | null {
    for (const id of HAND_JUTSU) {
      const p = this.m[id].phase;
      if (p === 'active' || p === 'charging') return id;
    }
    return null;
  }

  /** Whether any jutsu (the combo aside) is charging or active. */
  private stageBusy(): boolean {
    for (const id of ALL_JUTSU) {
      if (id === 'combo') continue;
      const p = this.m[id].phase;
      if (p === 'active' || p === 'charging') return true;
    }
    return false;
  }

  /**
   * One jutsu at a time: whatever else is on stage leaves when `id` starts.
   * A hand jutsu may run on top of a lingering mode (Chakra Mode powers it up,
   * lingering Tajū clones copy it as the combo, the Sharingan keeps watching);
   * any other jutsu ends the mode.
   */
  private takeStage(id: EngineJutsuId, t: number): void {
    const onTopOfModes = IS_HAND.has(id) || ON_TOP.has(id);
    for (const other of ALL_JUTSU) {
      if (other === id || other === 'combo') continue;
      if (onTopOfModes && MODES.has(other)) continue;
      // Susanoo is the Mangekyō's: the eyes stay.
      if (id === 'susanoo' && other === 'sharingan') continue;
      const p = this.m[other].phase;
      if (p === 'active' || p === 'charging') this.release(other, t);
    }
  }

  /** Needs segmentation; otherwise tell the user once per seal hold. */
  private segOk(id: EngineJutsuId, seal: SealKey, ctx: GestureContext, t: number): boolean {
    if (!SEG_JUTSU.has(id) || ctx.segmentation) return true;
    if (!this.unsupportedShown[seal]) {
      this.unsupportedShown[seal] = true;
      this.emit('unsupported', id, t);
    }
    return false;
  }

  /**
   * Held-gesture jutsu (level-triggered): active while the tracker holds,
   * released when it lets go. Holding through a cooldown re-forms the effect.
   */
  private updateHeld(id: EngineJutsuId, tr: HoldTracker, holdMs: number, t: number, allowed: boolean): void {
    const m = this.m[id];
    if (!allowed) {
      if (m.phase === 'active' || m.phase === 'charging') this.release(id, t);
      return;
    }
    if (m.phase === 'idle' || m.phase === 'charging') {
      if (tr.phase === 'held') {
        this.activate(id, t);
        this.takeStage(id, t);
      } else if (tr.phase === 'charging') {
        if (m.phase === 'idle') m.set('charging', t);
        m.progress = tr.progress(t, holdMs);
      } else if (m.phase === 'charging') m.set('idle', t);
    } else if (m.phase === 'active' && tr.phase !== 'held') {
      this.release(id, t);
    }
  }

  /**
   * Charging display + edge-triggered start for timed jutsu: the seal has to
   * be (re)formed while the jutsu is idle, so holding it through a cooldown
   * never fires it again by itself.
   * @returns true when the seal was just completed and the jutsu may start.
   */
  private sealStart(m: JutsuMachine, tr: HoldTracker, holdMs: number, t: number): boolean {
    if (m.phase !== 'idle' && m.phase !== 'charging') return false;
    if (tr.justHeld) return true;
    if (tr.phase === 'charging') {
      if (m.phase === 'idle') m.set('charging', t);
      m.progress = tr.progress(t, holdMs);
    } else if (m.phase === 'charging') {
      m.set('idle', t);
    }
    return false;
  }

  /** Kawarimi: the Ram or the Tiger seal — any two-finger seal with the fingers together. */
  private updateKawarimi(t: number, ctx: GestureContext): void {
    const m = this.m.kawarimi;
    const ram = this.sealTrackers.ram;
    const key: SealKey = ram.phase !== 'idle' ? 'ram' : 'tiger';
    const tr = this.sealTrackers[key];
    if (this.sealStart(m, tr, ctx.timing.hold[key], t)) {
      if (this.segOk('kawarimi', key, ctx, t)) {
        this.activate('kawarimi', t);
        // The user vanishes: every other jutsu (clones included) goes up in smoke.
        this.releaseAllExcept('kawarimi', t);
      } else if (m.phase === 'charging') m.set('idle', t);
    } else if (m.phase === 'active' && t - m.since >= ctx.kawarimiMs) {
      this.release('kawarimi', t);
    }
    if (ram.phase === 'idle') this.unsupportedShown.ram = false;
    if (this.sealTrackers.tiger.phase === 'idle') this.unsupportedShown.tiger = false;
  }

  /**
   * Katon: two fingers of the right hand → charged (embers at the mouth); open
   * the mouth → the fireball comes out of the mouth while it stays open (max
   * 3 s). Lowering the hand before that cancels it. Without a face model the
   * fire comes from the fingertips after 1.5 s instead.
   */
  private updateKaton(t: number, ctx: GestureContext, arb: ArbiterOutput): void {
    const m = this.m.katon;
    const tr = this.poseTrackers.katon;
    const K = GESTURE.KATON;
    const faceOk = ctx.faceModel === 'ready' && this.face.present && t - this.face.t < 500;
    if (faceOk) {
      this.katonFaceSeen = t;
      if (this.face.jawOpen < JAW_CLOSE) this.katonNeedsClose = false;
    }
    if (arb.blockAll) return;
    if (m.phase === 'idle' || m.phase === 'charging') {
      if (tr.phase === 'held') {
        this.activate('katon', t, 'charged');
        this.takeStage('katon', t);
        this.katonChargedAt = t;
        this.katonFaceSeen = t;
        this.jawClosedSince = -1;
      } else if (tr.phase === 'charging') {
        if (m.phase === 'idle') m.set('charging', t);
        m.progress = tr.progress(t, ctx.timing.katonHold);
      } else if (m.phase === 'charging') m.set('idle', t);
      return;
    }
    if (m.phase !== 'active') return;
    if (m.sub === 'charged') {
      // The sign was lowered before the mouth opened: no fire.
      if (tr.phase !== 'held') {
        this.release('katon', t);
        return;
      }
      if (faceOk && !this.katonNeedsClose && this.face.jawOpen > K.jawOpen) {
        this.katonFireOrigin = 'mouth';
        m.sub = 'fire';
        m.since = t;
      } else if (ctx.faceModel === 'failed' && t - this.katonChargedAt >= K.noFaceFallbackMs) {
        // No face model on this device: the fireball comes from the fingertips.
        this.katonFireOrigin = 'hands';
        this.katonHandsPoint = this.hands.right ? fingerTips(this.hands.right) : null;
        m.sub = 'fire';
        m.since = t;
      }
      return;
    }
    // Fire.
    if (t - m.since >= (this.katonFireOrigin === 'hands' ? KATON_HANDS_FIRE_MS : K.maxFireMs)) {
      this.endFire(t);
      return;
    }
    if (this.katonFireOrigin === 'mouth') {
      const closed = !faceOk || this.face.jawOpen < JAW_CLOSE;
      if (closed) {
        if (this.jawClosedSince < 0) this.jawClosedSince = t;
        if (t - this.jawClosedSince > 180) this.endFire(t);
      } else {
        this.jawClosedSince = -1;
      }
    }
  }

  private endFire(t: number): void {
    this.katonNeedsClose = true;
    this.release('katon', t);
  }

  /**
   * Two fists: Kyūbi Chakra Mode — or Susanoo while the Mangekyō is on. Making
   * two fists again ends the running mode early; otherwise it times out.
   */
  private updateChakra(t: number, ctx: GestureContext): void {
    const tr = this.sealTrackers.fists;
    if (tr.phase === 'idle') {
      this.chakraFistsReleased = true;
      this.unsupportedShown.fists = false;
    }
    const modes = [
      ['chakra', GESTURE.CHAKRA.durationMs],
      ['susanoo', GESTURE.SUSANOO.durationMs],
    ] as const;
    let running = false;
    for (const [id, dur] of modes) {
      const m = this.m[id];
      if (m.phase !== 'active') continue;
      running = true;
      if (this.chakraFistsReleased && tr.justHeld) this.release(id, t);
      else if (t - m.since >= dur) this.release(id, t);
    }
    if (running) return;
    const sh = this.m.sharingan;
    const id = sh.phase === 'active' && sh.sub === 'mangekyo' ? 'susanoo' : 'chakra';
    const other = this.m[id === 'susanoo' ? 'chakra' : 'susanoo'];
    if (other.phase === 'charging') other.set('idle', t);
    const m = this.m[id];
    if (this.sealStart(m, tr, ctx.timing.hold.fists, t)) {
      if (this.segOk(id, 'fists', ctx, t)) {
        this.activate(id, t);
        this.takeStage(id, t);
        this.chakraFistsReleased = false;
      } else if (m.phase === 'charging') m.set('idle', t);
    }
  }

  private updateClones(t: number, ctx: GestureContext): void {
    const kb = this.m.kageBunshin;
    const tj = this.m.taju;
    const tr = this.sealTrackers.cross;
    const held = tr.phase === 'held';
    if (tr.phase === 'idle') this.unsupportedShown.cross = false;

    // Kage Bunshin: two clones while the seal is held.
    if (kb.phase === 'idle' || kb.phase === 'charging') {
      if (tr.phase === 'charging' && tj.phase !== 'active') {
        if (kb.phase === 'idle') kb.set('charging', t);
        kb.progress = tr.progress(t, ctx.timing.hold.cross);
      } else if (held && tj.phase !== 'active') {
        if (this.segOk('kageBunshin', 'cross', ctx, t)) {
          this.activate('kageBunshin', t);
          this.takeStage('kageBunshin', t);
        } else if (kb.phase === 'charging') kb.set('idle', t);
      } else if (kb.phase === 'charging') kb.set('idle', t);
    } else if (kb.phase === 'active' && !held) {
      // Released before Tajū: the clones vanish in smoke.
      this.release('kageBunshin', t);
    }

    // Tajū: holding the seal ≥ 2.5 s multiplies the clones; they linger after release.
    const heldFor = held ? t - tr.since : 0;
    if (tj.phase === 'idle' || tj.phase === 'charging') {
      if (kb.phase === 'active' && held) {
        if (tj.phase === 'idle') tj.set('charging', t);
        tj.progress = Math.min(1, heldFor / ctx.timing.tajuHold);
        if (heldFor >= ctx.timing.tajuHold) {
          this.activate('taju', t, 'waves');
          // The two Kage Bunshin clones become the first wave of Tajū.
          kb.set('idle', t);
        }
      } else if (tj.phase === 'charging') tj.set('idle', t);
    } else if (tj.phase === 'active') {
      if (held) {
        tj.sub = 'waves';
      } else if (tj.sub === 'waves') {
        tj.sub = 'persist';
        this.persistUntil = t + ctx.clonePersistMs;
      }
      // Re-forming the seal while they linger extends their time.
      if (tr.justHeld && tj.sub === 'waves') this.persistUntil = t + ctx.clonePersistMs;
      if (tj.sub === 'persist' && t >= this.persistUntil) this.release('taju', t);
    }
  }

  /**
   * Shinra Tensei: show both open palms at shoulder level (charging, sub
   * "sign" → "ready": the HUD asks for the push), then push them toward the
   * camera — both hands grow — and the shockwave goes off.
   */
  private updateShinra(t: number, ctx: GestureContext): void {
    const m = this.m.shinraTensei;
    const tr = this.sealTrackers.push;
    const S = GESTURE.SHINRA;
    if (tr.phase === 'held') this.shinraReadyAt = t;
    if (m.phase === 'active') {
      if (t - m.since >= S.durationMs) this.release('shinraTensei', t);
      return;
    }
    if (m.phase !== 'idle' && m.phase !== 'charging') return;
    // The push itself may blur the sign for a moment.
    const ready = t - this.shinraReadyAt <= S.pushGraceMs;
    if (ready && this.pushedForward(t)) {
      this.activate('shinraTensei', t);
      this.takeStage('shinraTensei', t);
      this.pushHist = [];
      this.shinraReadyAt = -Infinity;
      const L = this.hands.left;
      const R = this.hands.right;
      this.shinraCenter =
        L && R
          ? { x: (L.palmCenter.x + R.palmCenter.x) / 2, y: (L.palmCenter.y + R.palmCenter.y) / 2 }
          : null;
      return;
    }
    if (ready) {
      if (m.phase === 'idle') m.set('charging', t);
      m.sub = 'ready';
      m.progress = 1;
    } else if (tr.phase === 'charging') {
      if (m.phase === 'idle') m.set('charging', t);
      m.sub = 'sign';
      m.progress = tr.progress(t, ctx.timing.hold.push);
    } else if (m.phase === 'charging') {
      m.set('idle', t);
    }
  }

  /** Both hands grew within the last moment: the palms were pushed toward the camera. */
  private pushedForward(t: number): boolean {
    const h = this.pushHist;
    const cur = h[h.length - 1];
    if (!cur || t - cur.t > 150) return false;
    let minL = Infinity;
    let minR = Infinity;
    for (const p of h) {
      minL = Math.min(minL, p.l);
      minR = Math.min(minR, p.r);
    }
    const gl = cur.l / minL;
    const gr = cur.r / minR;
    return Math.min(gl, gr) >= GESTURE.SHINRA.growEach && (gl + gr) / 2 >= GESTURE.SHINRA.grow;
  }

  /**
   * Sharingan: close both eyes for a second, then open them (two seconds or
   * more → Mangekyō). Starts only when no other jutsu is on stage; closing the
   * eyes ≥ 2.2 s while it is active upgrades it to the Mangekyō.
   */
  private updateSharingan(t: number, ctx: GestureContext): void {
    const m = this.m.sharingan;
    const S = GESTURE.SHARINGAN;
    // The eyes stay open while their techniques (Susanoo, Amaterasu) run.
    const eyesBusy = this.m.susanoo.phase === 'active' || this.m.amaterasu.phase === 'active';
    if (m.phase === 'active' && t - m.since >= S.durationMs && !eyesBusy) this.release('sharingan', t);
    const f = this.face;
    const blink = f.blink;
    if (ctx.faceModel !== 'ready' || !f.present || blink === undefined || t - f.t > 600) {
      this.eyesClosedSince = -1;
      return;
    }
    if (blink >= S.closed) {
      if (this.eyesClosedSince < 0) this.eyesClosedSince = f.t;
      return;
    }
    if (blink > S.open || this.eyesClosedSince < 0) return;
    const closedFor = f.t - this.eyesClosedSince;
    this.eyesClosedSince = -1;
    if (closedFor < S.closeMs) return;
    const sub = closedFor >= S.mangekyoMs ? 'mangekyo' : 'tomoe';
    if (m.phase === 'idle' && !this.stageBusy()) {
      this.activate('sharingan', t, sub);
    } else if (m.phase === 'active' && sub === 'mangekyo' && m.sub !== 'mangekyo') {
      m.sub = 'mangekyo';
      m.since = t;
    }
  }

  /**
   * Amaterasu: with the Mangekyō on, wink — one eye closed, the other open —
   * for a moment: black flames. One per wink.
   */
  private updateAmaterasu(t: number, ctx: GestureContext): void {
    const m = this.m.amaterasu;
    const A = GESTURE.AMATERASU;
    if (m.phase === 'active' && t - m.since >= A.durationMs) this.release('amaterasu', t);
    const f = this.face;
    const l = f.blinkL;
    const r = f.blinkR;
    const winking =
      ctx.faceModel === 'ready' &&
      f.present &&
      t - f.t < 600 &&
      l !== undefined &&
      r !== undefined &&
      Math.max(l, r) >= A.closed &&
      Math.min(l, r) <= A.open &&
      Math.abs(l - r) >= A.diff;
    if (!winking) {
      this.winkSince = -1;
      return;
    }
    if (this.winkSince === WINK_USED) return;
    if (this.winkSince < 0) this.winkSince = f.t;
    const sh = this.m.sharingan;
    if (sh.phase !== 'active' || sh.sub !== 'mangekyo' || m.phase !== 'idle') return;
    if (f.t - this.winkSince >= A.winkMs) {
      this.activate('amaterasu', t);
      this.takeStage('amaterasu', t);
      this.winkSince = WINK_USED;
    }
  }

  /** Hachimon Tonkō: thumbs up (either hand) held — a mode, when nothing else is on. */
  private updateHachimon(t: number, ctx: GestureContext, arb: ArbiterOutput, settled: boolean): void {
    const m = this.m.hachimon;
    if (m.phase === 'active') {
      if (t - m.since >= GESTURE.HACHIMON.durationMs) this.release('hachimon', t);
      return;
    }
    const up = (h: TrackedHand | null) => !!h && h.pose === 'fist' && h.thumbUp;
    const free = m.phase === 'charging' || !this.stageBusy();
    const wish = arb.oneHand && settled && free && (up(this.hands.left) || up(this.hands.right));
    const tr = this.thumbTracker;
    tr.update(wish, t, ctx.timing.hachimonHold, GESTURE.EXIT_GRACE_MS);
    if (m.phase !== 'idle' && m.phase !== 'charging') return;
    if (tr.phase === 'held') {
      this.activate('hachimon', t);
      this.takeStage('hachimon', t);
      tr.reset();
    } else if (tr.phase === 'charging') {
      if (m.phase === 'idle') m.set('charging', t);
      m.progress = tr.progress(t, ctx.timing.hachimonHold);
    } else if (m.phase === 'charging') {
      m.set('idle', t);
    }
  }

  /** Kirin: Chidori in the left hand, raised above the head and held — the lightning strikes there. */
  private updateKirin(t: number, ctx: GestureContext): void {
    const m = this.m.kirin;
    const L = this.hands.left;
    if (m.phase === 'active') {
      if (L) this.kirinPoint = L.palmCenter;
      if (t - m.since >= GESTURE.KIRIN.durationMs) this.release('kirin', t);
      return;
    }
    const raised = this.m.chidori.phase === 'active' && !!L && this.raisedHigh(L, t, ctx);
    const tr = this.kirinTracker;
    tr.update(raised, t, ctx.timing.kirinHold, GESTURE.EXIT_GRACE_MS);
    if (m.phase !== 'idle' && m.phase !== 'charging') return;
    if (tr.phase === 'held' && L) {
      this.kirinPoint = { ...L.palmCenter };
      this.activate('kirin', t);
      // The Chidori turns into the strike.
      this.takeStage('kirin', t);
      this.poseTrackers.chidori.cancel();
      tr.reset();
    } else if (tr.phase === 'charging') {
      if (m.phase === 'idle') m.set('charging', t);
      m.progress = tr.progress(t, ctx.timing.kirinHold);
    } else if (m.phase === 'charging') {
      m.set('idle', t);
    }
  }

  /** The hand is above the eyes (without a face: in the top quarter of the screen). */
  private raisedHigh(h: TrackedHand, t: number, ctx: GestureContext): boolean {
    const f = this.face;
    if (f.present && f.eyes && t - f.t < 1500) {
      const [a, b] = f.eyes;
      const iod = Math.hypot(a.x - b.x, a.y - b.y);
      return h.palmCenter.y < (a.y + b.y) / 2 - 0.5 * iod;
    }
    return h.palmCenter.y < ctx.viewport.H * 0.25;
  }

  private updateThrow(t: number, ctx: GestureContext, arb: ArbiterOutput): void {
    const rasen = this.m.rasenshuriken;
    const th = this.m.throw;
    if (th.phase === 'active' && t - th.since >= THROW_ACTIVE_MS) this.release('throw', t);
    if (th.phase !== 'idle' || rasen.phase !== 'active' || !arb.handEffects) return;
    const R = this.hands.right;
    if (!R) return;
    const short = Math.min(ctx.viewport.W, ctx.viewport.H);
    const speed = Math.hypot(R.velocity.x, R.velocity.y);
    const kind = this.throwDetector.check(t, t - rasen.since, speed, short);
    if (!kind) return;
    this.throwInfo = { kind, origin: { ...R.palmCenter }, scale: R.scale, t };
    this.activate('throw', t, kind);
    // The Rasenshuriken leaves the hand.
    this.release('rasenshuriken', t);
    this.poseTrackers.rasenshuriken.cancel();
    this.throwDetector.reset();
  }

  private updateCombo(t: number): void {
    const c = this.m.combo;
    const clones = this.m.taju.phase === 'active';
    const handJutsu =
      this.m.rasenshuriken.phase === 'active' ||
      this.m.chidori.phase === 'active' ||
      this.m.eiso.phase === 'active' ||
      this.m.odama.phase === 'active';
    if (c.phase === 'idle' && clones && handJutsu) this.activate('combo', t);
    else if (c.phase === 'active' && !(clones && handJutsu)) this.release('combo', t);
  }

  /** Where Katon's embers and fire are: the mouth when the face is in view, else the fingertips. */
  private katonPoint(R: TrackedHand | null): Vec2 | null {
    const fire = this.m.katon.sub === 'fire';
    if (this.face.present && this.face.mouth && (!fire || this.katonFireOrigin === 'mouth'))
      return this.face.mouth;
    if (R) return fingerTips(R);
    return this.katonHandsPoint ?? this.face.mouth;
  }

  private sealViews(
    t: number,
    ctx: GestureContext,
    L: TrackedHand | null,
    R: TrackedHand | null,
  ): Record<SealKey, SealView> {
    const out = {} as Record<SealKey, SealView>;
    const c = L && R ? sealCenter(L, R) : null;
    for (const k of SEAL_ORDER) {
      const tr = this.sealTrackers[k];
      out[k] = { phase: tr.phase, progress: tr.progress(t, ctx.timing.hold[k]), center: c };
    }
    return out;
  }

  private jutsuViews(fade: Record<HandSide, number>): Record<EngineJutsuId, JutsuView> {
    const anchor: Partial<Record<EngineJutsuId, number>> = {
      rasenshuriken: fade.right,
      kamui: fade.right,
      chidori: fade.left,
      eiso: fade.left,
      odama: Math.min(fade.left, fade.right),
    };
    const out = {} as Record<EngineJutsuId, JutsuView>;
    for (const id of ALL_JUTSU) {
      const m = this.m[id];
      out[id] = {
        phase: m.phase,
        since: m.since,
        progress: m.progress,
        activations: m.activations,
        sub: m.sub,
        intensity: anchor[id] ?? 1,
      };
    }
    return out;
  }

  /** Forget everything transient (tab hidden, camera switched). Activation counts survive. */
  reset(): void {
    for (const side of SIDES) {
      this.hands[side] = null;
      this.missingSince[side] = -1;
      this.stab[side].reset();
    }
    for (const k of SEAL_ORDER) this.sealTrackers[k].reset();
    for (const tr of Object.values(this.poseTrackers)) tr.reset();
    this.throwDetector.reset();
    this.history = [];
    this.twoHandEndedAt = -Infinity;
    this.eyesClosedSince = -1;
    this.katonNeedsClose = false;
    this.shinraReadyAt = -Infinity;
    this.pushHist = [];
    this.thumbTracker.reset();
    this.kirinTracker.reset();
    this.winkSince = -1;
  }
}
