import type * as THREE from 'three';
import type { TrackedHand, Vec2 } from '../gestures/types';
import { ChidoriRig } from './Chidori';
import { EisoRig } from './ChidoriEiso';
import { palmHold, presence, toWorld, type FxContext, type JutsuEffect } from './Jutsu';
import type { Clone, CloneLayer } from './KageBunshin';
import { OdamaRig } from './Odama';
import { RASEN_LIFT, RasenshurikenRig } from './Rasenshuriken';

function near(xs: readonly number[], x: number, gap: number): boolean {
  for (const v of xs) if (Math.abs(x - v) < gap) return true;
  return false;
}

function byRowThenLateral(a: Clone, b: Clone): number {
  return a.slot.row - b.slot.row || Math.abs(a.slot.lateral) - Math.abs(b.slot.lateral);
}

interface Rigs {
  rasen: RasenshurikenRig;
  chidori: ChidoriRig;
  eiso: EisoRig;
  odama: OdamaRig;
}

/**
 * The clone combo: while Tajū clones linger, each clone repeats the user's
 * hand jutsu (Rasenshuriken, Chidori, Eisō, Ōdama) with its own delay, using
 * the recorded hand history moved/scaled exactly like that clone. The number
 * of clones that copy effects is capped per quality tier (1 / 2 / all), and
 * only clones standing clear of the user and of each other copy at all: clones
 * clamped at the screen edge or in the back row would stack their additive
 * effects into a white blob.
 */
export class CloneCombo implements JutsuEffect {
  private readonly rigs: Rigs[] = [];
  private readonly world = { x: 0, y: 0 };
  private readonly a = { x: 0, y: 0 };
  private readonly b = { x: 0, y: 0 };
  private readonly p = { x: 0, y: 0 };
  /** Clones sorted front row first, inner slots first (reused, no per-frame allocation). */
  private readonly order: Clone[] = [];
  /** Centres (x) of the user and of the clones already copying this frame. */
  private readonly taken: number[] = [];

  constructor(
    private readonly scene: THREE.Scene,
    private readonly clones: CloneLayer,
  ) {}

  private rig(i: number): Rigs {
    while (this.rigs.length <= i) {
      const r: Rigs = {
        rasen: new RasenshurikenRig(70),
        chidori: new ChidoriRig(24),
        eiso: new EisoRig(),
        odama: new OdamaRig(90),
      };
      this.scene.add(r.rasen.group, ...r.chidori.meshes, ...r.eiso.meshes, r.odama.ball.group);
      this.rigs.push(r);
    }
    return this.rigs[i]!;
  }

  /** Screen position of the user's point `p` as it appears on clone `c`. */
  private onClone(p: Vec2, c: Clone, anchor: Vec2, out: Vec2): Vec2 {
    out.x = anchor.x + (p.x - anchor.x) * c.scale + c.offset.x;
    out.y = anchor.y + (p.y - anchor.y) * c.scale + c.offset.y;
    return out;
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu;
    const active = j.taju.phase === 'active';
    const list = this.clones.visible;
    const anchor = this.clones.anchor;
    let used = 0;
    if (active) {
      const cap = Math.min(list.length, ctx.tier.comboClones);
      const order = this.order;
      order.length = 0;
      for (const c of list) order.push(c);
      order.sort(byRowThenLateral);
      const taken = this.taken;
      taken.length = 0;
      taken.push(anchor.x);
      for (let i = 0; i < order.length && used < cap; i++) {
        const c = order[i]!;
        if (c.leaving >= 0 || c.alpha < 0.3) continue;
        // Too close to the user or to a clone that already copies: its effects would overlap.
        const minGap = 0.9 * (c.halfW / c.scale);
        if (near(taken, c.center.x, minGap)) continue;
        taken.push(c.center.x);
        const snap = ctx.handsAt(c.delay);
        const rig = this.rig(used++);
        this.drawClone(ctx, rig, c, anchor, snap?.left ?? null, snap?.right ?? null);
      }
    }
    for (let i = used; i < this.rigs.length; i++) this.hide(this.rigs[i]!);
  }

  private drawClone(
    ctx: FxContext,
    rig: Rigs,
    c: Clone,
    anchor: Vec2,
    L: TrackedHand | null,
    R: TrackedHand | null,
  ): void {
    const j = ctx.frame.jutsu;
    const fade = c.alpha;
    // Rasenshuriken on the clone's right hand.
    const vr = presence(j.rasenshuriken, ctx.now, 0.06, 0.32) * fade;
    if (vr > 0.01 && R) {
      this.onClone(palmHold(R, 0.55 * R.scale * RASEN_LIFT, this.p), c, anchor, this.a);
      toWorld(ctx, this.a.x, this.a.y, this.world);
      const formT = (ctx.now - j.rasenshuriken.since - c.delay) / 1000;
      rig.rasen.update(
        ctx,
        this.world.x,
        this.world.y,
        0.55 * R.scale * c.scale * ctx.buff,
        vr,
        formT,
        R.palmNormal,
        50,
      );
    } else rig.rasen.hide();
    // Chidori on the left hand.
    const vc = presence(j.chidori, ctx.now, 0.05, 0.25) * fade;
    if (vc > 0.01 && L) {
      this.onClone(palmHold(L, 0.3 * L.scale, this.p), c, anchor, this.a);
      toWorld(ctx, this.a.x, this.a.y, this.world);
      rig.chidori.update(ctx, this.world.x, this.world.y, L.scale * c.scale * ctx.buff, vc, 5);
    } else rig.chidori.hide();
    // Eisō from the left index finger.
    const ve = presence(j.eiso, ctx.now, 0.04, 0.25) * fade;
    if (ve > 0.01 && L) {
      this.onClone(L.screen[8]!, c, anchor, this.a);
      this.onClone(L.screen[5]!, c, anchor, this.b);
      let dx = this.a.x - this.b.x;
      let dy = this.a.y - this.b.y;
      const dl = Math.hypot(dx, dy) || 1;
      dx /= dl;
      dy /= dl;
      toWorld(ctx, this.a.x, this.a.y, this.world);
      rig.eiso.update(
        ctx,
        this.world.x,
        this.world.y,
        dx,
        -dy,
        L.scale * c.scale * 3.2,
        L.scale * c.scale,
        ve,
      );
    } else rig.eiso.hide();
    // Ōdama between both hands.
    const vo = presence(j.odama, ctx.now, 0.15, 0.4) * fade;
    if (vo > 0.01 && L && R) {
      this.onClone(L.palmCenter, c, anchor, this.a);
      this.onClone(R.palmCenter, c, anchor, this.b);
      const cx = (this.a.x + this.b.x) / 2;
      const cy = (this.a.y + this.b.y) / 2;
      toWorld(ctx, cx, cy, this.world);
      const r = 0.45 * Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y) * ctx.buff;
      rig.odama.update(ctx, this.world.x, this.world.y, r, vo, 70);
    } else rig.odama.hide();
  }

  private hide(r: Rigs): void {
    r.rasen.hide();
    r.chidori.hide();
    r.eiso.hide();
    r.odama.hide();
  }

  reset(): void {
    for (const r of this.rigs) this.hide(r);
  }

  dispose(): void {
    for (const r of this.rigs) {
      r.rasen.dispose();
      r.chidori.dispose();
      r.eiso.dispose();
      r.odama.dispose();
    }
    this.rigs.length = 0;
  }
}
