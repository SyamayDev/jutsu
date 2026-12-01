import * as THREE from 'three';
import { ParticleSystem } from '../fx/Billboards';
import { FIRE_FRAG } from '../render/shaders/fire';
import { BILLBOARD_VERT } from '../render/shaders/rasengan';
import type { CompositePass } from '../render/CompositePass';
import { smoothstep, toWorld, type FxContext, type JutsuEffect } from './Jutsu';

const ORANGE = new THREE.Color(1.0, 0.48, 0.12);
const TINT = new THREE.Color(1.0, 0.62, 0.32);

/**
 * Tiger seal → charged: embers circle the mouth and the face glows orange.
 * Mouth open (or the no-face fallback) → a giant fireball rushes out and grows
 * toward the camera to ~70 % of the screen, with a stream of flame particles,
 * dark smoke, heat haze, an orange tint on the video and a light shake.
 */
export class Katon implements JutsuEffect {
  private readonly ball: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private readonly embers: ParticleSystem;
  private readonly flames: ParticleSystem;
  private readonly smoke: ParticleSystem;
  private fireSince = -1;
  private grow = 0;
  private readonly origin = { x: 0, y: 0 };
  private readonly world = { x: 0, y: 0 };
  private readonly center = { x: 0, y: 0 };
  private seenToast = false;

  constructor(
    scene: THREE.Scene,
    private readonly composite: CompositePass,
    private readonly onNoFaceModel: () => void,
  ) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 } },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: FIRE_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.ball = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.ball.renderOrder = 64;
    this.ball.visible = false;
    this.embers = new ParticleSystem(220, 'glow');
    this.embers.mesh.renderOrder = 66;
    this.flames = new ParticleSystem(700, 'glow');
    this.flames.mesh.renderOrder = 65;
    this.smoke = new ParticleSystem(260, 'dark');
    this.smoke.mesh.renderOrder = 63;
    scene.add(this.smoke.mesh, this.ball, this.flames.mesh, this.embers.mesh);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.katon;
    const k = ctx.frame.katon;
    const now = ctx.now;
    const charged = j.phase === 'active' && j.sub === 'charged';
    const firing =
      (j.phase === 'active' && j.sub === 'fire') || (j.phase === 'releasing' && this.fireSince >= 0);
    const point = k.point;
    if (point) {
      this.origin.x = point.x;
      this.origin.y = point.y;
    }
    // Once per charge: the engine explains the fingertip fallback if the face model is unavailable.
    if (j.phase === 'active' && j.sub === 'charged' && !this.seenToast) {
      this.seenToast = true;
      this.onNoFaceModel();
    }
    if (j.phase === 'idle') this.seenToast = false;

    // Charged: embers circling the mouth (or the hands), orange glow.
    if (charged) {
      this.fireSince = -1;
      toWorld(ctx, this.origin.x, this.origin.y, this.world);
      const s = Math.min(ctx.W, ctx.H) * 0.07;
      if (Math.random() < 0.6 + ctx.tier.particles * 0.4) {
        const a = Math.random() * Math.PI * 2;
        this.embers.spawn({
          x: this.world.x + Math.cos(a) * s,
          y: this.world.y + Math.sin(a) * s,
          vx: -Math.sin(a) * s * 3,
          vy: Math.cos(a) * s * 3 + s * 0.6,
          drag: 1.5,
          life: 0.5 + Math.random() * 0.4,
          size0: s * 0.16,
          size1: 0,
          r: 1.8,
          g: 0.7,
          b: 0.15,
          a: 0.9,
        });
      }
      ctx.lights.push({ x: this.origin.x, y: this.origin.y, radius: s * 6, intensity: 0.4, color: ORANGE });
    }

    // Fire.
    if (j.phase === 'active' && j.sub === 'fire' && this.fireSince < 0) {
      this.fireSince = now;
      this.grow = 0;
      ctx.title('katon');
      ctx.audio.play('stinger');
      ctx.audio.play('whoosh', 0.7);
      ctx.vibrate([60, 30, 90]);
    }
    const fade = j.phase === 'releasing' ? 1 - smoothstep(0, 0.6, (now - j.since) / 1000) : 1;
    if (firing && this.fireSince >= 0 && fade > 0.001) {
      const t = (now - this.fireSince) / 1000;
      this.grow = Math.min(1, this.grow + ctx.dt / 0.9);
      const e = 1 - Math.pow(1 - this.grow, 3);
      const short = Math.min(ctx.W, ctx.H);
      // Anchored at the mouth, drifting only slightly toward the centre as it grows toward the viewer.
      this.center.x = this.origin.x + (ctx.W / 2 - this.origin.x) * e * 0.15;
      this.center.y = this.origin.y + (ctx.H / 2 - this.origin.y) * e * 0.15;
      const radius = short * (0.08 + 0.62 * e) * 0.5 * (j.phase === 'releasing' ? 1 + (1 - fade) * 0.3 : 1);
      toWorld(ctx, this.center.x, this.center.y, this.world);
      this.ball.visible = true;
      this.ball.position.set(this.world.x, this.world.y, 5);
      this.ball.scale.setScalar(radius * 2.3);
      this.mat.uniforms.uTime!.value = ctx.time;
      this.mat.uniforms.uIntensity!.value = fade;

      const n = Math.round((5 + 7 * ctx.tier.particles) * fade);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = radius * (1.2 + Math.random() * 2.2);
        this.flames.spawn({
          x: this.world.x + Math.cos(a) * radius * 0.4,
          y: this.world.y + Math.sin(a) * radius * 0.4,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp + radius * 0.4,
          drag: 1.2,
          life: 0.35 + Math.random() * 0.4,
          size0: radius * (0.12 + Math.random() * 0.14),
          size1: radius * 0.04,
          r: 1.4,
          g: 0.45 + Math.random() * 0.35,
          b: 0.08,
          a: 0.55,
        });
      }
      if (Math.random() < 0.5 * ctx.tier.particles + 0.2) {
        const a = Math.random() * Math.PI * 2;
        this.smoke.spawn({
          x: this.world.x + Math.cos(a) * radius * 0.8,
          y: this.world.y + Math.sin(a) * radius * 0.8,
          vx: Math.cos(a) * radius * 0.6,
          vy: Math.sin(a) * radius * 0.3 + radius * 0.8,
          drag: 0.6,
          life: 1.4 + Math.random() * 0.6,
          size0: radius * 0.35,
          size1: radius * 0.9,
          r: 0.09,
          g: 0.07,
          b: 0.06,
          a: 0.55 * fade,
          curve: 1,
        });
      }
      if (ctx.tier.haze) this.composite.setHaze(this.center.x, this.center.y, radius * 1.6, 0.9 * fade);
      else this.composite.setHaze(0, 0, 0, 0);
      this.composite.setTint(TINT, 0.16 * fade);
      ctx.lights.push({
        x: this.center.x,
        y: this.center.y,
        radius: radius * 2.2,
        intensity: 0.45 * fade,
        color: ORANGE,
      });
      if (t < 2.5) ctx.shake.trigger(short * 0.006, 0.15);
      ctx.audio.loop('fire', fade);
    } else {
      this.ball.visible = false;
      this.composite.setHaze(0, 0, 0, 0);
      this.composite.setTint(TINT, 0);
      ctx.audio.loop('fire', charged ? 0.15 : 0);
      if (j.phase !== 'releasing') this.fireSince = -1;
    }
    this.embers.update(ctx.dt);
    this.flames.update(ctx.dt);
    this.smoke.update(ctx.dt);
  }

  reset(): void {
    this.ball.visible = false;
    this.embers.clear();
    this.flames.clear();
    this.smoke.clear();
    this.composite.setHaze(0, 0, 0, 0);
    this.composite.setTint(TINT, 0);
  }

  dispose(): void {
    this.reset();
    this.mat.dispose();
    this.ball.geometry.dispose();
    this.embers.dispose();
    this.flames.dispose();
    this.smoke.dispose();
  }
}
