import * as THREE from 'three';
import { ParticleSystem } from '../fx/Billboards';
import type { TrackedHand } from '../gestures/types';
import type { CompositePass } from '../render/CompositePass';
import { VORTEX_FRAG } from '../render/shaders/eyes';
import { BILLBOARD_VERT } from '../render/shaders/rasengan';
import { presence, smoothstep, toWorld, type FxContext, type JutsuEffect } from './Jutsu';

const VIOLET = new THREE.Color(0.55, 0.4, 1.0);
const GROW_S = 0.5;

/**
 * Kamui: a dimensional vortex opens at the right index fingertip. The video
 * twists into it and darkens at the core (composite swirl), spiral arms wind
 * inward and loose specks get sucked in. It collapses when the finger drops.
 */
export class Kamui implements JutsuEffect {
  private readonly quad: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private readonly specks: ParticleSystem;
  private readonly pos = { x: 0, y: 0 };
  private readonly world = { x: 0, y: 0 };
  private lastHand: TrackedHand | null = null;
  private seen = false;

  constructor(
    scene: THREE.Scene,
    private readonly composite: CompositePass,
  ) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: VORTEX_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.quad.renderOrder = 57;
    this.quad.visible = false;
    this.specks = new ParticleSystem(240, 'glow');
    this.specks.mesh.renderOrder = 58;
    scene.add(this.quad, this.specks.mesh);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.kamui;
    const hand = ctx.frame.right ?? this.lastHand;
    if (ctx.frame.right) this.lastHand = ctx.frame.right;
    const vis = presence(j, ctx.now, 0.05, 0.35);
    if (vis <= 0.002 || !hand) {
      this.quad.visible = false;
      this.seen = false;
      this.composite.setSwirl(0, 0, 0, 0);
      ctx.audio.loop('kamui', 0);
      this.specks.update(ctx.dt);
      return;
    }
    // Follow the fingertip, smoothed so tracking noise does not shake the vortex.
    const tip = hand.screen[8]!;
    if (!this.seen) {
      this.pos.x = tip.x;
      this.pos.y = tip.y;
      this.seen = true;
    } else {
      const k = 1 - Math.exp(-ctx.dt * 20);
      this.pos.x += (tip.x - this.pos.x) * k;
      this.pos.y += (tip.y - this.pos.y) * k;
    }
    const t = j.phase === 'active' ? (ctx.now - j.since) / 1000 : 1;
    const grow = j.phase === 'active' ? smoothstep(0, GROW_S, t) : vis;
    const R = hand.scale * 1.7 * ctx.buff * Math.max(0.05, grow);
    const strength = 0.95 * grow * vis;
    this.composite.setSwirl(this.pos.x, this.pos.y, R, strength);
    toWorld(ctx, this.pos.x, this.pos.y, this.world);
    this.quad.visible = true;
    this.quad.position.set(this.world.x, this.world.y, 3);
    this.quad.scale.setScalar(R * 2);
    this.mat.uniforms.uTime!.value = ctx.time;
    this.mat.uniforms.uAlpha!.value = vis;
    // Specks drawn into the vortex.
    if (j.phase === 'active' && Math.random() < 0.5 + 0.5 * ctx.tier.particles) {
      const a = Math.random() * Math.PI * 2;
      const d = R * (0.85 + Math.random() * 0.3);
      const life = 0.45 + Math.random() * 0.25;
      this.specks.spawn({
        x: this.world.x + Math.cos(a) * d,
        y: this.world.y + Math.sin(a) * d,
        vx: (-Math.cos(a) * d) / life - Math.sin(a) * d * 2.2,
        vy: (-Math.sin(a) * d) / life + Math.cos(a) * d * 2.2,
        life,
        size0: R * 0.05,
        size1: R * 0.01,
        r: 0.6,
        g: 0.5,
        b: 1.2,
        a: 0.7,
        stretch: 2,
      });
    }
    this.specks.update(ctx.dt);
    ctx.lights.push({ x: this.pos.x, y: this.pos.y, radius: R * 1.8, intensity: 0.18 * vis, color: VIOLET });
    ctx.audio.loop('kamui', vis);
  }

  reset(): void {
    this.quad.visible = false;
    this.seen = false;
    this.specks.clear();
    this.composite.setSwirl(0, 0, 0, 0);
  }

  dispose(): void {
    this.mat.dispose();
    this.quad.geometry.dispose();
    this.specks.dispose();
  }
}
