import * as THREE from 'three';
import { Billboards, ParticleSystem } from '../fx/Billboards';
import { Lightning } from '../fx/Lightning';
import type { TrackedHand } from '../gestures/types';
import {
  anchorOf,
  flicker,
  followNormal,
  presence,
  toWorld,
  type FxContext,
  type JutsuEffect,
} from './Jutsu';

/** The lightning ball sits this many hand sizes out of the palm. */
const CHIDORI_LIFT = 0.3;

const LIGHT = new THREE.Color(0.55, 0.62, 1.0);
const GOLD = new THREE.Color(1.6, 1.1, 0.3);
/** Glow ball layers: outer blue haze, bright blue, white-hot core. */
const BALL_SIZE = [0.95, 0.5, 0.2];
const BALL_COLOR = [0.25, 0.28, 0.95, 0.5, 0.55, 0.62, 1.5, 0.8, 1.9, 2.0, 2.3, 1];

/** The lightning cluster of one Chidori (the user's, or a clone's copy). */
export class ChidoriRig {
  readonly lightning: Lightning;
  private readonly ball: Billboards;
  private nextBolt = 0;

  constructor(maxBolts = 40) {
    this.lightning = new Lightning(maxBolts);
    this.ball = new Billboards(3, 'glow');
    this.ball.mesh.renderOrder = 45;
  }

  get meshes(): THREE.Mesh[] {
    return [this.lightning.mesh, this.ball.mesh];
  }

  update(ctx: FxContext, x: number, y: number, s: number, intensity: number, bolts: number): void {
    if (intensity <= 0.002) {
      this.hide();
      return;
    }
    // Redraw the bolts every 40–60 ms.
    if (ctx.now >= this.nextBolt) {
      this.nextBolt = ctx.now + 40 + Math.random() * 20;
      this.lightning.begin();
      const n = Math.round(bolts);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const len = s * 1.8 * (0.55 + Math.random() * 0.45);
        const ox = (Math.random() - 0.5) * s * 0.25;
        const oy = (Math.random() - 0.5) * s * 0.25;
        this.lightning.add(
          x + ox,
          y + oy,
          x + Math.cos(a) * len,
          y + Math.sin(a) * len,
          Math.max(1.6, s * 0.045),
          {
            levels: Math.random() < 0.5 ? 5 : 6,
            rough: 0.28,
            branch: 0.3,
          },
        );
      }
      this.lightning.commit();
    }
    this.lightning.intensity = intensity * (0.75 + Math.random() * 0.25);
    const b = this.ball;
    const flick = 0.8 + Math.random() * 0.35;
    for (let i = 0; i < 3; i++) {
      b.offset[i * 3] = x;
      b.offset[i * 3 + 1] = y;
      b.offset[i * 3 + 2] = 2;
      b.size[i] = s * BALL_SIZE[i]! * flick;
      for (let k = 0; k < 3; k++) b.color[i * 4 + k] = BALL_COLOR[i * 4 + k]!;
      b.color[i * 4 + 3] = BALL_COLOR[i * 4 + 3]! * intensity;
    }
    b.count = 3;
    b.commit();
  }

  hide(): void {
    this.lightning.clear();
    this.ball.count = 0;
    this.ball.commit();
  }

  dispose(): void {
    this.lightning.dispose();
    this.ball.dispose();
  }
}

/**
 * Left open palm: a crackling ball of lightning with bolts reaching 1.8 × the
 * hand size, sparks, and a flickering blue light on the surroundings.
 */
export class Chidori implements JutsuEffect {
  private readonly rig: ChidoriRig;
  private readonly sparks: ParticleSystem;
  private readonly pos = { x: 0, y: 0 };
  private readonly normal = { x: 0, y: 0 };
  private readonly world = { x: 0, y: 0 };
  private lastHand: TrackedHand | null = null;

  constructor(scene: THREE.Scene) {
    this.rig = new ChidoriRig(44);
    this.sparks = new ParticleSystem(260, 'spark');
    this.sparks.mesh.renderOrder = 46;
    scene.add(...this.rig.meshes, this.sparks.mesh);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.chidori;
    const hand = ctx.frame.left ?? this.lastHand;
    if (ctx.frame.left) this.lastHand = ctx.frame.left;
    const vis = presence(j, ctx.now, 0.05, 0.25);
    if (vis <= 0.002 || !hand) {
      this.rig.hide();
      this.sparks.update(ctx.dt);
      ctx.audio.loop('chidori', 0);
      return;
    }
    const s = hand.scale * ctx.buff;
    followNormal(this.normal, hand, ctx.dt);
    anchorOf(hand, ctx.now, this.pos, s * CHIDORI_LIFT, this.normal);
    toWorld(ctx, this.pos.x, this.pos.y, this.world);
    this.rig.update(ctx, this.world.x, this.world.y, s, vis, 6 + Math.round(4 * ctx.tier.particles));
    const n = Math.random() < ctx.tier.particles ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = s * (2 + Math.random() * 3);
      const gold = ctx.buff > 1 && Math.random() < 0.35;
      this.sparks.spawn({
        x: this.world.x + Math.cos(a) * s * 0.3,
        y: this.world.y + Math.sin(a) * s * 0.3,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        drag: 3,
        gravity: s * 2,
        life: 0.18 + Math.random() * 0.2,
        size0: s * 0.09,
        size1: s * 0.02,
        r: gold ? GOLD.r : 1.6,
        g: gold ? GOLD.g : 1.7,
        b: gold ? GOLD.b : 2.4,
        a: vis,
        stretch: 4,
      });
    }
    this.sparks.update(ctx.dt);
    ctx.lights.push({
      x: this.pos.x,
      y: this.pos.y,
      radius: s * 3.8,
      intensity: vis * flicker(ctx, 0.25, 0.35),
      color: LIGHT,
    });
    ctx.audio.loop('chidori', vis);
  }

  reset(): void {
    this.rig.hide();
    this.sparks.clear();
  }

  dispose(): void {
    this.rig.dispose();
    this.sparks.dispose();
  }
}
