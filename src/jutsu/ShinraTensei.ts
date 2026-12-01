import * as THREE from 'three';
import { ParticleSystem } from '../fx/Billboards';
import type { CompositePass } from '../render/CompositePass';
import { BILLBOARD_VERT, RING_FRAG } from '../render/shaders/rasengan';
import { smoothstep, toWorld, type FxContext, type JutsuEffect } from './Jutsu';

const LAVENDER = new THREE.Color(0.78, 0.7, 1.0);
const RING = new THREE.Color(0.8, 0.72, 1.2);
/** Seconds for the wave to reach the farthest corner. */
const SWEEP = 1.35;

/**
 * Shinra Tensei: from between the palms a spherical shockwave sweeps across
 * the whole screen — the video is pushed outward along the ring front
 * (composite distortion), with a pale ring, flying debris and dust, a shake
 * and a soft flash (photosensitivity-limited).
 */
export class ShinraTensei implements JutsuEffect {
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.ShaderMaterial;
  private readonly debris: ParticleSystem;
  private readonly dust: ParticleSystem;
  private readonly center = { x: 0, y: 0 };
  private readonly world = { x: 0, y: 0 };
  private since = -1;

  constructor(
    scene: THREE.Scene,
    private readonly composite: CompositePass,
  ) {
    this.ringMat = new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 }, uColor: { value: RING.clone() } },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.ringMat);
    this.ring.renderOrder = 62;
    this.ring.visible = false;
    this.debris = new ParticleSystem(260, 'dark');
    this.debris.mesh.renderOrder = 63;
    this.dust = new ParticleSystem(360, 'glow');
    this.dust.mesh.renderOrder = 61;
    scene.add(this.ring, this.debris.mesh, this.dust.mesh);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.shinraTensei;
    if (j.phase === 'active' && j.since !== this.since) this.start(ctx, j.since);
    const t = this.since >= 0 ? (ctx.now - this.since) / 1000 : Infinity;
    if (t > SWEEP + 0.4) {
      this.composite.setShock(0, 0, 0, 0, 60);
      this.ring.visible = false;
    } else {
      // Far enough to sweep past the farthest corner.
      const far =
        Math.hypot(
          Math.max(this.center.x, ctx.W - this.center.x),
          Math.max(this.center.y, ctx.H - this.center.y),
        ) * 1.08;
      const k = Math.min(1, t / SWEEP);
      const radius = far * (1 - Math.pow(1 - k, 1.6));
      const strength = (1 - smoothstep(0.6, 1.0, k)) * smoothstep(0, 0.06, t);
      this.composite.setShock(this.center.x, this.center.y, radius, strength, 40 + 110 * k);
      toWorld(ctx, this.center.x, this.center.y, this.world);
      this.ring.visible = strength > 0.01;
      this.ring.position.set(this.world.x, this.world.y, 2);
      this.ring.scale.setScalar(Math.max(1, (radius / 0.92) * 2));
      this.ringMat.uniforms.uProgress!.value = 0.6 * k;
      if (t < 0.35) {
        ctx.lights.push({
          x: this.center.x,
          y: this.center.y,
          radius: Math.min(ctx.W, ctx.H) * 0.5,
          intensity: 0.5 * (1 - t / 0.35),
          color: LAVENDER,
        });
      }
    }
    this.debris.update(ctx.dt);
    this.dust.update(ctx.dt);
  }

  private start(ctx: FxContext, since: number): void {
    this.since = since;
    const c = ctx.frame.shinraCenter;
    this.center.x = c?.x ?? ctx.W / 2;
    this.center.y = c?.y ?? ctx.H / 2;
    toWorld(ctx, this.center.x, this.center.y, this.world);
    const s = Math.min(ctx.W, ctx.H);
    // The force sphere: a quick lavender burst at the centre.
    this.dust.spawn({
      x: this.world.x,
      y: this.world.y,
      life: 0.4,
      size0: s * 0.12,
      size1: s * 1.1,
      r: 1.3,
      g: 1.15,
      b: 1.8,
      a: 0.5,
    });
    const n = Math.round(90 * ctx.tier.particles);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = s * (0.9 + Math.random() * 1.8);
      const g = 0.38 + Math.random() * 0.25;
      this.debris.spawn({
        x: this.world.x + Math.cos(a) * s * 0.05,
        y: this.world.y + Math.sin(a) * s * 0.05,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        drag: 1.4,
        gravity: -s * 0.9,
        life: 0.8 + Math.random() * 0.7,
        size0: s * (0.012 + Math.random() * 0.02),
        size1: s * 0.004,
        r: g,
        g: g * 0.95,
        b: g * 1.1,
        a: 0.9,
        spin: (Math.random() - 0.5) * 12,
      });
    }
    const m = Math.round(140 * ctx.tier.particles);
    for (let i = 0; i < m; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = s * (0.6 + Math.random() * 1.4);
      this.dust.spawn({
        x: this.world.x,
        y: this.world.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        drag: 2.2,
        life: 0.9 + Math.random() * 0.9,
        size0: s * 0.03,
        size1: s * 0.09,
        r: 0.55,
        g: 0.5,
        b: 0.75,
        a: 0.22,
        stretch: 2,
      });
    }
    ctx.shake.trigger(s * 0.03, 0.55);
    ctx.flash.trigger(ctx.now, 0.35, 0xe8dcff);
    ctx.audio.play('shinra');
    ctx.audio.play('wind', 0.8);
    ctx.vibrate([100, 40, 160]);
  }

  reset(): void {
    this.since = -1;
    this.ring.visible = false;
    this.debris.clear();
    this.dust.clear();
    this.composite.setShock(0, 0, 0, 0, 60);
  }

  dispose(): void {
    this.ringMat.dispose();
    this.ring.geometry.dispose();
    this.debris.dispose();
    this.dust.dispose();
  }
}
