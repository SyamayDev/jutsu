import { GESTURE } from '../gestures/config';
import type { Vec2 } from '../gestures/types';
import type { CloneDraw, CompositePass } from '../render/CompositePass';
import { toScreen } from '../render/coords';
import type { FrameHistory } from '../render/FrameHistory';
import { MAX_CLONES } from '../render/CompositePass';
import { toWorld, type FxContext, type JutsuEffect } from './Jutsu';

interface Slot {
  /** Lateral position in units of 0.75 × the person's width. */
  lateral: number;
  /** 0 = front row, 1 = back row (smaller, higher, darker, softer). */
  row: 0 | 1;
}

/** Wave order: front ±1, front ±2, back ±1.5, back ±0.55. */
const SLOTS: readonly Slot[] = [
  { lateral: 1, row: 0 },
  { lateral: -1, row: 0 },
  { lateral: 2, row: 0 },
  { lateral: -2, row: 0 },
  { lateral: 1.5, row: 1 },
  { lateral: -1.5, row: 1 },
  { lateral: 0.55, row: 1 },
  { lateral: -0.55, row: 1 },
];

export interface Clone {
  index: number;
  slot: Slot;
  /** Frame delay (ms): multiples of CLONES.delayStepMs so each clone moves on its own. */
  delay: number;
  born: number;
  /** ms when the clone starts leaving (−1 = staying). */
  leaving: number;
  /** The leaving smoke puff was emitted. */
  puffed: boolean;
  alpha: number;
  /** Screen-space placement computed each frame. */
  offset: Vec2;
  scale: number;
  center: Vec2;
  halfW: number;
}

const APPEAR_AT = 0.15;
const APPEAR_LEN = 0.12;
/** Kage Bunshin: two clones. Tajū adds waves up to the quality cap. */
const KB_CLONES = 2;
/** Tajū multiplies quickly once the seal was held long enough (no need to keep holding). */
const TAJU_WAVE_MS = 300;

export interface PersonRect {
  cx: number;
  cy: number;
  w: number;
  h: number;
  found: boolean;
}

/** Person bounding box in screen px from the mask (fallback: a centred silhouette). */
export function personRect(ctx: FxContext, out: PersonRect): PersonRect {
  const b = ctx.mask.bbox;
  if (b && ctx.mask.available) {
    const a = toScreen(ctx.map, b.x0, b.y0);
    const c = toScreen(ctx.map, b.x1, b.y1);
    const x0 = Math.min(a.x, c.x);
    const x1 = Math.max(a.x, c.x);
    out.cx = (x0 + x1) / 2;
    out.cy = (a.y + c.y) / 2;
    out.w = Math.max(40, x1 - x0);
    out.h = Math.max(60, c.y - a.y);
    out.found = true;
  } else {
    out.cx = ctx.W / 2;
    out.cy = ctx.H * 0.56;
    out.w = Math.min(ctx.W, ctx.H) * 0.42;
    out.h = ctx.H * 0.85;
    out.found = false;
  }
  return out;
}

/**
 * The clone layer used by Kage Bunshin (2 clones while the seal is held) and
 * Tajū Kage Bunshin (a wave of two more clones every 0.3 s up to the quality
 * cap — 4 / 6 / 8 — lingering after release). Clones are delayed copies of the
 * user from the frame history, composited behind the real user.
 */
export class CloneLayer implements JutsuEffect {
  readonly clones: Clone[] = [];
  private readonly draws: CloneDraw[] = [];
  private readonly order: Clone[] = [];
  private kbSince = -1;
  private tajuSince = -1;
  private nextWave = 0;
  private dismissedFor = -1;
  private readonly rect: PersonRect = { cx: 0, cy: 0, w: 0, h: 0, found: false };
  private readonly world = { x: 0, y: 0 };
  private readonly anchorPt = { x: 0, y: 0 };
  /** Chakra Mode aura on the clones (High tier). */
  auraLevel = 0;

  constructor(
    private readonly history: FrameHistory,
    private readonly composite: CompositePass,
  ) {}

  /** Clones currently visible (combo copies use this). */
  get visible(): readonly Clone[] {
    return this.clones;
  }

  /** Scale pivot shared with the composite (person centre, screen px). */
  get anchor(): { x: number; y: number } {
    this.anchorPt.x = this.rect.cx;
    this.anchorPt.y = this.rect.cy;
    return this.anchorPt;
  }

  update(ctx: FxContext): void {
    const kb = ctx.frame.jutsu.kageBunshin;
    const tj = ctx.frame.jutsu.taju;
    const now = ctx.now;
    const cap = Math.min(MAX_CLONES, tj.phase === 'active' ? ctx.tier.maxClones : KB_CLONES);
    personRect(ctx, this.rect);

    // Kage Bunshin starts: two clones on either side.
    if (kb.phase === 'active' && this.kbSince !== kb.since) {
      this.kbSince = kb.since;
      if (this.clones.length === 0) this.addWave(ctx, now, cap);
    }
    // Tajū: the clones multiply in quick waves up to the cap, held or not.
    if (tj.phase === 'active') {
      if (this.tajuSince !== tj.since) {
        this.tajuSince = tj.since;
        this.addWave(ctx, now, cap);
        this.nextWave = now + TAJU_WAVE_MS;
        ctx.title('taju');
      }
      if (now >= this.nextWave && this.liveCount() < cap) {
        this.addWave(ctx, now, cap);
        this.nextWave = now + TAJU_WAVE_MS;
      }
    }
    // Releases.
    if (kb.phase === 'releasing' && tj.phase !== 'active' && this.dismissedFor !== kb.since) {
      this.dismissedFor = kb.since;
      this.dismissAll(now, 0);
    }
    if (tj.phase === 'releasing' && this.dismissedFor !== tj.since) {
      this.dismissedFor = tj.since;
      // One by one, with staggered smoke.
      this.dismissAll(now, 150);
    }
    // Lower tier mid-way: drop the extra clones.
    let live = 0;
    for (const c of this.clones) {
      if (c.leaving >= 0) continue;
      if (++live > cap) c.leaving = now;
    }

    this.layout(ctx);
    this.animate(ctx);
    this.pushToComposite(ctx);
  }

  private liveCount(): number {
    let n = 0;
    for (const c of this.clones) if (c.leaving < 0) n++;
    return n;
  }

  private addWave(ctx: FxContext, now: number, cap: number): void {
    const live = this.liveCount();
    let added = 0;
    for (let k = 0; k < 2 && live + k < cap; k++) {
      const slot = this.freeSlot();
      if (slot < 0) break;
      const index = slot;
      const clone: Clone = {
        index,
        slot: SLOTS[slot]!,
        delay: (index + 1) * GESTURE.CLONES.delayStepMs,
        born: now,
        leaving: -1,
        puffed: false,
        alpha: 0,
        offset: { x: 0, y: 0 },
        scale: 1,
        center: { x: 0, y: 0 },
        halfW: 0,
      };
      this.clones.push(clone);
      this.placeClone(ctx, clone);
      this.puff(ctx, clone);
      added++;
    }
    if (added > 0) ctx.audio.play('poof', 0.9);
  }

  /** First slot no staying clone occupies (−1 when all are taken). */
  private freeSlot(): number {
    for (let i = 0; i < SLOTS.length; i++) {
      if (!this.clones.some((c) => c.index === i && c.leaving < 0)) return i;
    }
    return -1;
  }

  private dismissAll(now: number, stagger: number): void {
    // Outer clones go first.
    this.order.length = 0;
    for (const c of this.clones) if (c.leaving < 0) this.order.push(c);
    this.order.sort((a, b) => Math.abs(b.slot.lateral) - Math.abs(a.slot.lateral));
    this.order.forEach((c, i) => {
      c.leaving = now + i * stagger;
    });
  }

  private placeClone(ctx: FxContext, c: Clone): void {
    const r = this.rect;
    c.scale = c.slot.row === 0 ? 1 : 0.78;
    c.halfW = (r.w / 2) * c.scale;
    // Spread the slots over the room on that side, so the outer clones do not pile up at the edge
    // (but never so close that the clones hide behind the user).
    const reach = c.slot.lateral > 0 ? ctx.W - r.cx : r.cx;
    const unit = Math.max(0.3 * r.w, Math.min(0.75 * r.w, (reach - (r.w / 2) * 0.8) / 2));
    let off = c.slot.lateral * unit;
    // Keep the clone (mostly) on screen: ~20 % overflow at the edges, more for the outer slots.
    const margin = c.halfW * (0.2 + 0.3 * Math.max(0, Math.abs(c.slot.lateral) - 1));
    const minX = c.halfW - margin;
    const maxX = ctx.W - c.halfW + margin;
    const x = Math.min(maxX, Math.max(minX, r.cx + off));
    off = x - r.cx;
    c.offset.x = off;
    c.offset.y = c.slot.row === 1 ? -0.07 * r.h : 0;
    c.center.x = r.cx + c.offset.x;
    c.center.y = r.cy + c.offset.y;
  }

  private layout(ctx: FxContext): void {
    for (const c of this.clones) this.placeClone(ctx, c);
  }

  private puff(ctx: FxContext, c: Clone): void {
    toWorld(ctx, c.center.x, c.center.y, this.world);
    const radius = Math.max(50, this.rect.w * 0.42 * c.scale);
    ctx.smoke.puff(this.world.x, this.world.y, radius, Math.round(26 + 18 * ctx.tier.particles));
  }

  private animate(ctx: FxContext): void {
    const now = ctx.now;
    for (let i = this.clones.length - 1; i >= 0; i--) {
      const c = this.clones[i]!;
      const age = (now - c.born) / 1000;
      let a = Math.min(1, Math.max(0, (age - APPEAR_AT) / APPEAR_LEN));
      if (c.leaving >= 0 && now >= c.leaving) {
        const t = (now - c.leaving) / 1000;
        if (!c.puffed) {
          c.puffed = true;
          this.puff(ctx, c);
          ctx.audio.play('poof', 0.8);
        }
        a *= 1 - Math.min(1, Math.max(0, (t - 0.12) / APPEAR_LEN));
        if (t > 0.3) {
          this.clones.splice(i, 1);
          continue;
        }
      }
      c.alpha = a;
    }
  }

  private pushToComposite(ctx: FxContext): void {
    this.draws.length = 0;
    // Back row first, outer before inner, so nearer clones cover farther ones.
    const order = this.order;
    order.length = 0;
    for (const c of this.clones) order.push(c);
    order.sort((a, b) =>
      a.slot.row !== b.slot.row
        ? b.slot.row - a.slot.row
        : Math.abs(b.slot.lateral) - Math.abs(a.slot.lateral),
    );
    let over = 0;
    for (const c of order) {
      const tex = this.history.frameAt(c.delay, ctx.now);
      if (!tex || c.alpha <= 0.001) continue;
      this.draws.push({
        tex,
        offset: c.offset,
        scale: c.scale,
        alpha: c.alpha,
        shade: c.slot.row === 1 ? 0.85 : 1,
        blur: c.slot.row === 1 ? 0.7 : 0,
        aura: this.auraLevel,
      });
      over = Math.max(over, c.alpha);
    }
    this.composite.setClones(this.draws, { x: this.rect.cx, y: this.rect.cy }, over, this.history.texel);
  }

  reset(): void {
    this.clones.length = 0;
    this.composite.setClones([], { x: 0, y: 0 }, 0, this.history.texel);
  }

  dispose(): void {
    this.reset();
  }
}
