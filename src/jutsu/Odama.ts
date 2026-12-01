import * as THREE from 'three';
import { RasenganBall } from '../fx/Rasengan';
import type { TrackedHand } from '../gestures/types';
import type { CompositePass } from '../render/CompositePass';
import { presence, toWorld, type FxContext, type JutsuEffect } from './Jutsu';

const BLUE = new THREE.Color(0.38, 0.75, 1.0);

/** Big Ball Rasengan between two palms (the user's, or a clone's copy). */
export class OdamaRig {
  readonly ball: RasenganBall;

  constructor(maxWisps = 200) {
    // Large ball: dimmer per pixel so it reads as a swirling sphere, not a white blob.
    this.ball = new RasenganBall(maxWisps, new THREE.Color(0.4, 0.78, 1.7), 0.62);
  }

  update(ctx: FxContext, x: number, y: number, r: number, intensity: number, wisps: number): void {
    this.ball.update(ctx.time, x, y, 0, r, intensity, 1, wisps, 1);
  }

  hide(): void {
    this.ball.hide();
  }

  dispose(): void {
    this.ball.dispose();
  }
}

/**
 * Palms facing each other: a giant, wilder Rasengan between them (radius
 * 0.45 × palm distance) that follows the hands, refracts the video around its
 * edge (Medium/High) and hums low and loud.
 */
export class Odama implements JutsuEffect {
  private readonly rig = new OdamaRig();
  private readonly center = { x: 0, y: 0 };
  private readonly world = { x: 0, y: 0 };
  private radius = 0;
  private last: { l: TrackedHand; r: TrackedHand } | null = null;

  constructor(
    scene: THREE.Scene,
    private readonly composite: CompositePass,
  ) {
    scene.add(this.rig.ball.group);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.odama;
    const L = ctx.frame.left;
    const R = ctx.frame.right;
    if (L && R) this.last = { l: L, r: R };
    const vis = presence(j, ctx.now, 0.15, 0.4);
    if (vis <= 0.002 || !this.last) {
      this.rig.hide();
      this.composite.setOdama(0, 0, 0, 0);
      ctx.audio.loop('odama', 0);
      return;
    }
    const a = this.last.l.palmCenter;
    const b = this.last.r.palmCenter;
    this.center.x = (a.x + b.x) / 2;
    this.center.y = (a.y + b.y) / 2;
    const target = 0.45 * Math.hypot(b.x - a.x, b.y - a.y) * ctx.buff;
    this.radius += (target - this.radius) * (1 - Math.exp(-ctx.dt * 14));
    toWorld(ctx, this.center.x, this.center.y, this.world);
    this.rig.update(ctx, this.world.x, this.world.y, this.radius, vis, 200 * ctx.tier.particles);
    if (ctx.tier.haze) this.composite.setOdama(this.center.x, this.center.y, this.radius, 0.55 * vis);
    else this.composite.setOdama(0, 0, 0, 0);
    ctx.lights.push({
      x: this.center.x,
      y: this.center.y,
      radius: this.radius * 4,
      intensity: 0.38 * vis,
      color: BLUE,
    });
    ctx.audio.loop('odama', vis);
  }

  reset(): void {
    this.rig.hide();
    this.composite.setOdama(0, 0, 0, 0);
  }

  dispose(): void {
    this.reset();
    this.rig.dispose();
  }
}
