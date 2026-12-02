import * as THREE from 'three';
import { ParticleSystem } from '../fx/Billboards';
import { smokeTexture } from '../fx/proceduralTextures';
import type { AuraStyle } from '../render/CompositePass';
import { toScreen } from '../render/coords';
import { BILLBOARD_VERT, RING_FRAG } from '../render/shaders/rasengan';
import { smoothstep, toWorld, type FxContext, type JutsuEffect } from './Jutsu';
import { personRect, type PersonRect } from './KageBunshin';

const GREEN = new THREE.Color(0.35, 1.0, 0.7);
const STYLE: AuraStyle = {
  a: new THREE.Color(0.55, 1.3, 0.85),
  b: new THREE.Color(0.08, 0.85, 0.5),
  // The gates force the blood through the body: the skin turns red.
  tint: new THREE.Color(1.3, 0.84, 0.78),
  width: 18,
};

/**
 * Hachimon Tonkō (the Eight Gates): a green burst ring and a boom, then a
 * green flame aura on the silhouette, reddened skin and steam pouring off the
 * body, with a roaring loop. A mode: one hand jutsu can run on top.
 */
export class Hachimon implements JutsuEffect {
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.ShaderMaterial;
  private readonly steamTex: THREE.CanvasTexture;
  private readonly steam: ParticleSystem;
  private readonly sparks: ParticleSystem;
  private readonly rect: PersonRect = { cx: 0, cy: 0, w: 0, h: 0, found: false };
  private readonly world = { x: 0, y: 0 };
  private readonly p = { x: 0, y: 0 };
  private since = -1;
  private ringT = -1;
  private level = 0;

  constructor(scene: THREE.Scene) {
    this.ringMat = new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 }, uColor: { value: new THREE.Color(0.6, 1.8, 1.1) } },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.ringMat);
    this.ring.renderOrder = 57;
    this.ring.visible = false;
    this.steamTex = smokeTexture();
    this.steam = new ParticleSystem(260, 'smoke', this.steamTex);
    this.steam.mesh.renderOrder = 43;
    this.sparks = new ParticleSystem(220, 'glow');
    this.sparks.mesh.renderOrder = 45;
    scene.add(this.ring, this.steam.mesh, this.sparks.mesh);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.hachimon;
    personRect(ctx, this.rect);
    const s = Math.min(ctx.W, ctx.H);
    if (j.phase === 'active' && this.since !== j.since) {
      this.since = j.since;
      this.ringT = 0;
      ctx.flash.trigger(ctx.now, 0.3, 0x9dffcf);
      ctx.shake.trigger(s * 0.014, 0.5);
      ctx.audio.play('gates');
      ctx.vibrate([60, 30, 120]);
      // The gate bursts open: a puff of steam all around the body.
      toWorld(ctx, this.rect.cx, this.rect.cy, this.world);
      for (let i = 0; i < Math.round(30 * ctx.tier.particles) + 8; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = s * (0.25 + Math.random() * 0.4);
        this.steam.spawn({
          x: this.world.x + Math.cos(a) * this.rect.w * 0.3,
          y: this.world.y + Math.sin(a) * this.rect.h * 0.3,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp * 0.6 + s * 0.08,
          drag: 2.4,
          life: 1.0 + Math.random() * 0.6,
          size0: s * 0.05,
          size1: s * 0.16,
          r: 0.92,
          g: 0.96,
          b: 0.94,
          a: 0.45,
          spin: (Math.random() - 0.5) * 2,
        });
      }
    }
    const target =
      j.phase === 'active'
        ? 1
        : j.phase === 'releasing'
          ? 1 - smoothstep(0, 0.9, (ctx.now - j.since) / 1000)
          : 0;
    this.level += (target - this.level) * (1 - Math.exp(-ctx.dt * 5));
    if (this.level < 0.003) this.level = 0;
    ctx.aura(this.level, STYLE);

    const m = ctx.mask;
    if (this.level > 0.05) {
      const hasEdges = m.available && m.edgeCount > 0;
      // Steam pours off the silhouette and drifts up.
      const n = Math.round((1 + 3 * ctx.tier.particles) * this.level);
      for (let i = 0; i < n; i++) {
        this.edgePoint(ctx, hasEdges);
        this.steam.spawn({
          x: this.world.x + (Math.random() - 0.5) * 10,
          y: this.world.y,
          vx: (Math.random() - 0.5) * s * 0.04,
          vy: s * (0.08 + Math.random() * 0.1),
          drag: 0.5,
          life: 1.1 + Math.random() * 0.9,
          size0: s * (0.025 + Math.random() * 0.02),
          size1: s * (0.09 + Math.random() * 0.05),
          r: 0.9,
          g: 0.95,
          b: 0.93,
          a: 0.22 * this.level,
          spin: (Math.random() - 0.5) * 1.5,
        });
      }
      // Green sparks of chakra.
      const k = Math.round((1 + 3 * ctx.tier.particles) * this.level);
      for (let i = 0; i < k; i++) {
        this.edgePoint(ctx, hasEdges);
        this.sparks.spawn({
          x: this.world.x,
          y: this.world.y,
          vx: (Math.random() - 0.5) * s * 0.06,
          vy: s * (0.15 + Math.random() * 0.2),
          drag: 0.6,
          life: 0.5 + Math.random() * 0.6,
          size0: s * (0.005 + Math.random() * 0.006),
          size1: 0,
          r: 0.6,
          g: 2.0,
          b: 1.2,
          a: 0.9,
          stretch: 2.5,
        });
      }
      ctx.lights.push({
        x: this.rect.cx,
        y: this.rect.cy,
        radius: Math.max(this.rect.w, this.rect.h) * 0.9,
        intensity: 0.1 * this.level,
        color: GREEN,
      });
    }
    this.steam.update(ctx.dt);
    this.sparks.update(ctx.dt);

    if (this.ringT >= 0) {
      this.ringT += ctx.dt;
      const p = Math.min(1, this.ringT / 0.7);
      toWorld(ctx, this.rect.cx, this.rect.cy, this.world);
      this.ring.visible = p < 1;
      this.ring.position.set(this.world.x, this.world.y, 0);
      this.ring.scale.setScalar(Math.max(ctx.W, ctx.H) * (0.12 + p * 1.1));
      this.ringMat.uniforms.uProgress!.value = p;
      if (p >= 1) this.ringT = -1;
    }
    ctx.audio.loop('gates', this.level * 0.8);
  }

  /** A random point on the silhouette's edge (or around the person box), in world px → this.world. */
  private edgePoint(ctx: FxContext, hasEdges: boolean): void {
    const m = ctx.mask;
    if (hasEdges) {
      const k = Math.floor(Math.random() * m.edgeCount);
      toScreen(ctx.map, m.edges[k * 2]!, m.edges[k * 2 + 1]!, this.p);
    } else {
      const a = Math.random() * Math.PI * 2;
      this.p.x = this.rect.cx + Math.cos(a) * this.rect.w * 0.45;
      this.p.y = this.rect.cy + Math.sin(a) * this.rect.h * 0.4;
    }
    toWorld(ctx, this.p.x, this.p.y, this.world);
  }

  reset(): void {
    this.level = 0;
    this.steam.clear();
    this.sparks.clear();
    this.ring.visible = false;
    this.ringT = -1;
  }

  dispose(): void {
    this.reset();
    this.ringMat.dispose();
    this.ring.geometry.dispose();
    this.steam.dispose();
    this.sparks.dispose();
    this.steamTex.dispose();
  }
}
