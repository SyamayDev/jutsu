import type { JutsuId } from '../jutsu/meta';
import { arbitrate, type ArbiterOutput } from './arbiter';
import { GESTURE, type SealKey, type Timing } from './config';
import { classifyPose, fingerBends, handScale, palmCenter, palmNormal } from './handPose';
import {
  HoldTracker,
  JutsuMachine,
  PoseStabilizer,
  UNKNOWN_ENTER_MS,
  type HoldPhase,
  type JutsuPhase,
} from './stateMachine';
import { ThrowDetector, type ThrowKind } from './throw';
import { SEAL_ORDER, detectSeals, sealCenter } from './twoHand';
import type { HandObservation, HandPose, HandSide, TrackedHand, Vec2 } from './types';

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
  /** The face could not be found while charged (hint shown). */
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
  /** Remaining clone persistence (ms) while Tajū clones linger. */
  persistLeft: number;
}

interface HandSnapshot {
  t: number;
  left: TrackedHand | null;
  right: TrackedHand | null;
}

const SIDES: readonly HandSide[] = ['left', 'right'];
const SEG_JUTSU: ReadonlySet<EngineJutsuId> = new Set(['kageBunshin', 'taju', 'kawarimi', 'chakra']);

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
  combo: [400, 0],
};

const THROW_ACTIVE_MS = 2200; // 0.6 s flight + 1.6 s blast
const KATON_HANDS_FIRE_MS = 2200;
const JAW_CLOSE = 0.3;
const HISTORY_MS = 1400;

/**
 * Turns hand observations into stable poses, two-hand seals and jutsu
 * lifecycles. Pure logic: no DOM, no WebGL — fully unit-testable.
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
  };
  private readonly poseTrackers = {
    rasen: new HoldTracker(),
    chidori: new HoldTracker(),
    eiso: new HoldTracker(),
  };
  readonly m: Record<EngineJutsuId, JutsuMachine>;
  private readonly throwDetector = new ThrowDetector();
  private face: FaceInfo = { present: false, jawOpen: 0, mouth: null, t: -Infinity };
  private katonFaceSeen = -Infinity;
  private katonChargedAt = 0;
  private katonFireOrigin: 'mouth' | 'hands' = 'mouth';
  /** Between the hands when the Tiger seal completed (fallback origin if the hands drop). */
  private katonHandsPoint: Vec2 | null = null;
  private jawClosedSince = -1;
  private persistUntil = 0;
  private chakraFistsReleased = false;
  private unsupportedShown: Partial<Record<SealKey, boolean>> = {};
  private throwInfo: ThrowInfo | null = null;
  private history: HandSnapshot[] = [];
  private events: GestureEvent[] = [];
  private lastFrame: GestureFrame | null = null;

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
      const raw = classifyPose(bends);
      const pose = this.stab[side].update(raw, t, enter);
      const pc = palmCenter(o.screen);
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
        scale: handScale(o.screen),
        velocity,
        confidence: o.confidence,
        lastSeen: t,
      };
      this.hands[side] = hand;
      if (side === 'right') this.throwDetector.push(t, hand.scale, pc.x, pc.y, pose);
    }
    this.history.push({ t, left: this.hands.left, right: this.hands.right });
    while (this.history.length > 0 && this.history[0]!.t < t - HISTORY_MS) this.history.shift();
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
    const want = {} as Record<SealKey, HoldPhase>;
    for (const k of SEAL_ORDER) {
      const tr = this.sealTrackers[k];
      want[k] = tr.phase !== 'idle' ? tr.phase : raw[k] ? 'charging' : 'idle';
    }
    const arb = arbitrate({ kawarimi: this.m.kawarimi.phase, katon: this.m.katon.phase, seals: want });
    for (const k of SEAL_ORDER) {
      const tr = this.sealTrackers[k];
      if (!arb.allowSeal[k]) {
        if (tr.phase !== 'idle') tr.cancel();
        else tr.reset();
        continue;
      }
      tr.update(raw[k], t, ctx.timing.hold[k], grace(true));
    }

    // 2) One-hand poses.
    const throwBusy = this.m.throw.phase !== 'idle';
    this.poseTrackers.rasen.update(
      R?.pose === 'open' && arb.oneHand && !throwBusy,
      t,
      0,
      grace(false, 'right'),
    );
    this.poseTrackers.chidori.update(L?.pose === 'open' && arb.oneHand, t, 0, grace(false, 'left'));
    this.poseTrackers.eiso.update(L?.pose === 'point' && arb.oneHand, t, 0, grace(false, 'left'));

    // 3) Jutsu lifecycles.
    for (const id of ALL_JUTSU) this.m[id].advance(t);
    if (arb.blockAll) this.releaseAllExcept('kawarimi', t);
    this.updateKawarimi(t, ctx);
    this.updateKaton(t, ctx, arb);
    this.updateChakra(t, ctx);
    this.updateClones(t, ctx);
    this.updateHeld('odama', this.sealTrackers.ball, ctx.timing.hold.ball, t, arb.handEffects);
    this.updateHeld('rasenshuriken', this.poseTrackers.rasen, 0, t, arb.handEffects);
    this.updateHeld('chidori', this.poseTrackers.chidori, 0, t, arb.handEffects);
    this.updateHeld('eiso', this.poseTrackers.eiso, 0, t, arb.handEffects);
    this.updateThrow(t, ctx, arb);
    this.updateCombo(t);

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
        point: this.katonPoint(L, R),
        noFace:
          this.m.katon.phase === 'active' && this.m.katon.sub === 'charged' && t - this.katonFaceSeen > 600,
      },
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
      if (lost >= GESTURE.LOST_HAND_GRACE_MS) {
        this.hands[side] = null;
        this.missingSince[side] = -1;
        this.stab[side].reset();
        if (side === 'right') this.throwDetector.reset();
        fade[side] = 0;
      } else {
        fade[side] = 1 - lost / GESTURE.LOST_HAND_GRACE_MS;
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
    } else if (m.phase === 'charging') {
      m.set('idle', t);
    }
  }

  private releaseAllExcept(keep: EngineJutsuId, t: number): void {
    for (const id of ALL_JUTSU) if (id !== keep) this.release(id, t);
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
      if (tr.phase === 'held') this.activate(id, t);
      else if (tr.phase === 'charging') {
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

  private updateKawarimi(t: number, ctx: GestureContext): void {
    const m = this.m.kawarimi;
    const tr = this.sealTrackers.ram;
    if (this.sealStart(m, tr, ctx.timing.hold.ram, t)) {
      if (this.segOk('kawarimi', 'ram', ctx, t)) {
        this.activate('kawarimi', t);
        // The user vanishes: every other jutsu (clones included) goes up in smoke.
        this.releaseAllExcept('kawarimi', t);
      } else if (m.phase === 'charging') m.set('idle', t);
    } else if (m.phase === 'active' && t - m.since >= ctx.kawarimiMs) {
      this.release('kawarimi', t);
    }
    if (tr.phase === 'idle') this.unsupportedShown.ram = false;
  }

  private updateKaton(t: number, ctx: GestureContext, arb: ArbiterOutput): void {
    const m = this.m.katon;
    const tr = this.sealTrackers.tiger;
    const K = GESTURE.KATON;
    if (arb.blockAll) return;
    if (m.phase === 'idle' || m.phase === 'charging') {
      if (this.sealStart(m, tr, ctx.timing.hold.tiger, t)) {
        this.activate('katon', t, 'charged');
        this.katonChargedAt = t;
        const L = this.hands.left;
        const R = this.hands.right;
        this.katonHandsPoint =
          L && R
            ? { x: (L.screen[8]!.x + R.screen[8]!.x) / 2, y: (L.screen[8]!.y + R.screen[8]!.y) / 2 }
            : null;
        this.katonFaceSeen = t;
        this.jawClosedSince = -1;
      }
      return;
    }
    if (m.phase !== 'active') return;
    const faceOk = ctx.faceModel === 'ready' && this.face.present && t - this.face.t < 500;
    if (faceOk) this.katonFaceSeen = t;
    if (m.sub === 'charged') {
      if (faceOk && this.face.jawOpen > K.jawOpen) {
        this.katonFireOrigin = 'mouth';
        m.sub = 'fire';
        m.since = t;
      } else if (t - this.katonFaceSeen >= K.noFaceFallbackMs) {
        // No face model / no face: the fireball comes from between the hands.
        this.katonFireOrigin = 'hands';
        m.sub = 'fire';
        m.since = t;
      } else if (t - this.katonChargedAt >= K.chargeWindowMs) {
        this.release('katon', t);
      }
      return;
    }
    // Fire.
    if (t - m.since >= (this.katonFireOrigin === 'hands' ? KATON_HANDS_FIRE_MS : K.maxFireMs)) {
      this.release('katon', t);
      return;
    }
    if (this.katonFireOrigin === 'mouth') {
      const closed = !faceOk || this.face.jawOpen < JAW_CLOSE;
      if (closed) {
        if (this.jawClosedSince < 0) this.jawClosedSince = t;
        if (t - this.jawClosedSince > 180) this.release('katon', t);
      } else {
        this.jawClosedSince = -1;
      }
    }
  }

  private updateChakra(t: number, ctx: GestureContext): void {
    const m = this.m.chakra;
    const tr = this.sealTrackers.fists;
    if (m.phase === 'idle' || m.phase === 'charging') {
      if (this.sealStart(m, tr, ctx.timing.hold.fists, t)) {
        if (this.segOk('chakra', 'fists', ctx, t)) {
          this.activate('chakra', t);
          this.chakraFistsReleased = false;
        } else if (m.phase === 'charging') m.set('idle', t);
      }
    } else if (m.phase === 'active') {
      if (tr.phase === 'idle') this.chakraFistsReleased = true;
      // Making two fists again ends the mode early.
      if (this.chakraFistsReleased && tr.justHeld) this.release('chakra', t);
      else if (t - m.since >= GESTURE.CHAKRA.durationMs) this.release('chakra', t);
    }
    if (tr.phase === 'idle') this.unsupportedShown.fists = false;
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
        if (this.segOk('kageBunshin', 'cross', ctx, t)) this.activate('kageBunshin', t);
        else if (kb.phase === 'charging') kb.set('idle', t);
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
    this.poseTrackers.rasen.cancel();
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

  private katonPoint(L: TrackedHand | null, R: TrackedHand | null): Vec2 | null {
    if (this.katonFireOrigin === 'mouth' && this.face.mouth && this.face.present) return this.face.mouth;
    if (L && R) {
      return { x: (L.screen[8]!.x + R.screen[8]!.x) / 2, y: (L.screen[8]!.y + R.screen[8]!.y) / 2 };
    }
    if (this.katonHandsPoint) return this.katonHandsPoint;
    const h = L ?? R;
    return h ? h.palmCenter : this.face.mouth;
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
  }
}
