import * as THREE from 'three';
import { ParticleSystem } from '../fx/Billboards';
import { GOLD_AURA, type CompositePass } from '../render/CompositePass';
import { toScreen } from '../render/coords';
import { BILLBOARD_VERT, RING_FRAG } from '../render/shaders/rasengan';
import { smoothstep, toWorld, type FxContext, type JutsuEffect } from './Jutsu';
import { personRect, type CloneLayer, type PersonRect } from './KageBunshin';

const GOLD = new THREE.Color(1.0, 0.75, 0.25);

/**
 * Two fists: a golden shockwave and flash, a rising drone and a boom, then a
 * gold-orange flame aura along the silhouette (composite shader), a light gold
 * tint on the body and embers rising from the silhouette's edge. Hand jutsu
 * are buffed (bigger, gold sparks) by the manager while it lasts.
 */
export class ChakraMode implements JutsuEffect {
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.ShaderMaterial;
  private readonly embers: ParticleSystem;
  private since = -1;
  private ringT = -1;
  private aura = 0;
  private readonly rect: PersonRect = { cx: 0, cy: 0, w: 0, h: 0, found: false };
  private readonly world = { x: 0, y: 0 };
  private readonly p = { x: 0, y: 0 };

  constructor(
    scene: THREE.Scene,
    private readonly composite: CompositePass,
    private readonly clones: CloneLayer,
  ) {
    this.ringMat = new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 }, uColor: { value: new THREE.Color(1.8, 1.2, 0.35) } },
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
    this.embers = new ParticleSystem(500, 'glow');
    this.embers.mesh.renderOrder = 44;
    scene.add(this.ring, this.embers.mesh);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.chakra;
    personRect(ctx, this.rect);
    if (j.phase === 'active' && this.since !== j.since) {
      this.since = j.since;
      this.ringT = 0;
      ctx.flash.trigger(ctx.now, 0.4, 0xffd35a);
      ctx.audio.play('chakraRise');
      ctx.shake.trigger(Math.min(ctx.W, ctx.H) * 0.01, 0.5);
      ctx.vibrate([40, 30, 40, 30, 120]);
    }
    const target =
      j.phase === 'active'
        ? 1
        : j.phase === 'releasing'
          ? 1 - smoothstep(0, 0.9, (ctx.now - j.since) / 1000)
          : 0;
    this.aura += (target - this.aura) * (1 - Math.exp(-ctx.dt * 5));
    if (this.aura < 0.003) this.aura = 0;
    ctx.aura(this.aura, GOLD_AURA);
    this.clones.auraLevel = ctx.tier.tier === 'high' ? this.aura : 0;

    // Embers rising from the silhouette's edge.
    const m = ctx.mask;
    if (this.aura > 0.05 && m.available && m.edgeCount > 0) {
      const n = Math.round((2 + 6 * ctx.tier.particles) * this.aura);
      const s = Math.min(ctx.W, ctx.H);
      for (let i = 0; i < n; i++) {
        const k = Math.floor(Math.random() * m.edgeCount);
        toScreen(ctx.map, m.edges[k * 2]!, m.edges[k * 2 + 1]!, this.p);
        toWorld(ctx, this.p.x, this.p.y, this.world);
        this.embers.spawn({
          x: this.world.x + (Math.random() - 0.5) * 8,
          y: this.world.y,
          vx: (Math.random() - 0.5) * s * 0.05,
          vy: s * (0.12 + Math.random() * 0.18),
          drag: 0.4,
          life: 0.7 + Math.random() * 0.8,
          size0: s * (0.006 + Math.random() * 0.008),
          size1: 0,
          r: 2.0,
          g: 1.1 + Math.random() * 0.4,
          b: 0.25,
          a: 0.9,
        });
      }
    }
    this.embers.update(ctx.dt);

    // Activation shockwave from the body centre.
    if (this.ringT >= 0) {
      this.ringT += ctx.dt;
      const p = Math.min(1, this.ringT / 0.75);
      toWorld(ctx, this.rect.cx, this.rect.cy, this.world);
      this.ring.visible = p < 1;
      this.ring.position.set(this.world.x, this.world.y, 0);
      this.ring.scale.setScalar(Math.max(ctx.W, ctx.H) * (0.15 + p * 1.1));
      this.ringMat.uniforms.uProgress!.value = p;
      if (p >= 1) this.ringT = -1;
    }
    if (this.aura > 0) {
      ctx.lights.push({
        x: this.rect.cx,
        y: this.rect.cy,
        radius: Math.max(this.rect.w, this.rect.h) * 0.9,
        intensity: 0.12 * this.aura,
        color: GOLD,
      });
    }
    ctx.audio.loop('chakra', this.aura * 0.8);
  }

  reset(): void {
    this.aura = 0;
    this.composite.setAura(0);
    this.embers.clear();
    this.ring.visible = false;
  }

  dispose(): void {
    this.reset();
    this.ringMat.dispose();
    this.ring.geometry.dispose();
    this.embers.dispose();
  }
}
