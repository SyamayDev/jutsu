import * as THREE from 'three';
import { Billboards } from '../fx/Billboards';
import { Lightning } from '../fx/Lightning';
import type { TrackedHand } from '../gestures/types';
import { flicker, presence, smoothstep, toWorld, type FxContext, type JutsuEffect } from './Jutsu';

const GROW_S = 0.25;
const LIGHT = new THREE.Color(0.6, 0.62, 1.0);

/** One lightning spear (the user's, or a clone's copy). */
export class EisoRig {
  // A wider white core than Chidori's bolts: the spear's core is 6–10 px.
  readonly lightning = new Lightning(28, new THREE.Color(1, 1, 1), new THREE.Color(0.62, 0.58, 1.5), 0.42);
  private readonly tipGlow = new Billboards(2, 'glow');
  private next = 0;

  constructor() {
    this.lightning.mesh.renderOrder = 47;
    this.tipGlow.mesh.renderOrder = 48;
  }

  get meshes(): THREE.Mesh[] {
    return [this.lightning.mesh, this.tipGlow.mesh];
  }

  /**
   * @param x0,y0 spear origin (index fingertip, world px)
   * @param dx,dy unit direction (world)
   * @param len current length in px
   */
  update(
    ctx: FxContext,
    x0: number,
    y0: number,
    dx: number,
    dy: number,
    len: number,
    s: number,
    intensity: number,
  ): void {
    if (intensity <= 0.002 || len < 2) {
      this.hide();
      return;
    }
    if (ctx.now >= this.next) {
      this.next = ctx.now + 40 + Math.random() * 20;
      const l = this.lightning;
      l.begin();
      // Half-width of the ribbon; the white core spans ~42 % of it → 6–10 px.
      const w = Math.max(8, Math.min(12, s * 0.1));
      // The spear: a nearly straight jagged core with a second, thinner strand.
      l.add(x0, y0, x0 + dx * len, y0 + dy * len, w, { levels: 6, rough: 0.05, glow: 1.2 });
      l.add(x0, y0, x0 + dx * len * 0.96, y0 + dy * len * 0.96, w * 0.5, {
        levels: 5,
        rough: 0.09,
        glow: 0.7,
      });
      // Small flickering side branches along the length.
      const nb = 3 + Math.round(Math.random() * 3);
      for (let i = 0; i < nb; i++) {
        const t = 0.15 + Math.random() * 0.8;
        const bx = x0 + dx * len * t;
        const by = y0 + dy * len * t;
        const side = Math.random() < 0.5 ? -1 : 1;
        const ang = Math.atan2(dy, dx) + side * (0.5 + Math.random() * 0.7);
        const bl = s * (0.25 + Math.random() * 0.45);
        l.add(bx, by, bx + Math.cos(ang) * bl, by + Math.sin(ang) * bl, w * 0.45, {
          levels: 3,
          rough: 0.3,
          glow: 0.6,
        });
      }
      l.commit();
    }
    this.lightning.intensity = intensity * (0.85 + Math.random() * 0.15);
    const g = this.tipGlow;
    g.offset[0] = x0;
    g.offset[1] = y0;
    g.offset[2] = 2;
    g.size[0] = s * 0.7;
    g.color[0] = 0.7;
    g.color[1] = 0.75;
    g.color[2] = 1.9;
    g.color[3] = 0.8 * intensity;
    g.offset[3] = x0 + dx * len;
    g.offset[4] = y0 + dy * len;
    g.offset[5] = 2;
    g.size[1] = s * 0.45;
    g.color[4] = 0.9;
    g.color[5] = 0.9;
    g.color[6] = 2.2;
    g.color[7] = 0.7 * intensity;
    g.count = 2;
    g.commit();
  }

  hide(): void {
    this.lightning.clear();
    this.tipGlow.count = 0;
    this.tipGlow.commit();
  }

  dispose(): void {
    this.lightning.dispose();
    this.tipGlow.dispose();
  }
}

/**
 * Left hand pointing: a jagged lightning spear from the index fingertip along
 * the finger, growing to 4 × the hand size (or the screen edge) in 0.25 s,
 * with small branches that keep flickering.
 */
export class ChidoriEiso implements JutsuEffect {
  private readonly rig = new EisoRig();
  private lastHand: TrackedHand | null = null;
  private readonly world = { x: 0, y: 0 };

  constructor(scene: THREE.Scene) {
    scene.add(...this.rig.meshes);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.eiso;
    const hand = ctx.frame.left ?? this.lastHand;
    if (ctx.frame.left) this.lastHand = ctx.frame.left;
    const vis = presence(j, ctx.now, 0.04, 0.25);
    if (vis <= 0.002 || !hand) {
      this.rig.hide();
      ctx.audio.loop('eiso', 0);
      return;
    }
    const tip = hand.screen[8]!;
    const base = hand.screen[5]!;
    let dx = tip.x - base.x;
    let dy = tip.y - base.y;
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl;
    dy /= dl;
    const s = hand.scale * ctx.buff;
    // Length: 4 × hand size, clipped at the screen edge.
    let maxLen = s * 4;
    const toEdge = (p: number, d: number, lim: number) =>
      d > 1e-3 ? (lim - p) / d : d < -1e-3 ? -p / d : Infinity;
    maxLen = Math.min(maxLen, toEdge(tip.x, dx, ctx.W), toEdge(tip.y, dy, ctx.H));
    const t = j.phase === 'active' ? (ctx.now - j.since) / 1000 : 1;
    const len = Math.max(0, maxLen) * smoothstep(0, GROW_S, t);
    toWorld(ctx, tip.x, tip.y, this.world);
    // World y is up: flip the screen direction.
    this.rig.update(ctx, this.world.x, this.world.y, dx, -dy, len, s, vis);
    ctx.lights.push({
      x: tip.x + dx * len * 0.5,
      y: tip.y + dy * len * 0.5,
      radius: Math.max(s * 2.5, len * 0.6),
      intensity: vis * flicker(ctx, 0.3, 0.2),
      color: LIGHT,
    });
    ctx.audio.loop('eiso', vis);
  }

  reset(): void {
    this.rig.hide();
  }

  dispose(): void {
    this.rig.dispose();
  }
}
