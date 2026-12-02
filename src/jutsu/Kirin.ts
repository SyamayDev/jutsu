import * as THREE from 'three';
import { ParticleSystem } from '../fx/Billboards';
import { Lightning } from '../fx/Lightning';
import { FULLSCREEN_VERT, NOISE } from '../render/shaders/common';
import { smoothstep, toWorld, type FxContext, type JutsuEffect } from './Jutsu';

const BLUE = new THREE.Color(0.62, 0.7, 1.0);
/** Seconds: clouds gather, then the strike. */
const STRIKE_AT = 0.75;
const STRIKE_END = 1.45;

/**
 * Storm clouds: the whole screen dims (the top most) under rolling dark fbm
 * clouds, lit from inside around uGlowAt while lightning plays in them.
 */
const CLOUD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uLevel;
uniform float uGlow;
uniform vec2 uGlowAt;
uniform vec2 uViewport;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 uv = vUv;
  float aspect = uViewport.x / max(uViewport.y, 1.0);
  float n = fbm(vec2(uv.x * aspect * 2.5 + uTime * 0.15, uv.y * 3.0 - uTime * 0.05));
  float n2 = fbm(vec2(uv.x * aspect * 6.0 - uTime * 0.3, uv.y * 6.0));
  float top = smoothstep(0.35, 1.0, uv.y);
  float cloud = clamp(top * (0.6 + 0.8 * n) + n2 * 0.1, 0.0, 1.0);
  float dim = 0.26 + 0.56 * cloud;
  vec3 col = mix(vec3(0.03, 0.035, 0.06), vec3(0.13, 0.14, 0.22), n);
  float g = uGlow * exp(-pow(length((uv - uGlowAt) * vec2(aspect, 1.0)) * 2.6, 2.0)) * (0.3 + cloud);
  float a = dim * uLevel;
  gl_FragColor = vec4(col * a + vec3(0.5, 0.6, 1.0) * g * uLevel, a);
}
`;

/**
 * Kirin (Chidori raised above the head): storm clouds roll in and darken the
 * scene, lightning flickers inside them, then a colossal bolt strikes down
 * onto the raised hand — flash (photosensitivity-limited), shake, thunder —
 * and the hand keeps crackling while the storm clears.
 */
export class Kirin implements JutsuEffect {
  private readonly clouds: THREE.Mesh;
  private readonly cloudMat: THREE.ShaderMaterial;
  private readonly bolt = new Lightning(40, new THREE.Color(1, 1, 1), new THREE.Color(0.6, 0.66, 1.6), 0.32);
  private readonly sparks: ParticleSystem;
  private readonly world = { x: 0, y: 0 };
  private readonly at = { x: 0, y: 0 };
  private since = -1;
  private struck = false;
  private nextBolt = 0;
  private nextCloudFlash = 0;
  /** Where the bolt hits the ground (screen x), picked at the strike. */
  private groundX = 0;
  private cloudGlow = 0;
  private level = 0;

  constructor(scene: THREE.Scene) {
    this.cloudMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uLevel: { value: 0 },
        uGlow: { value: 0 },
        uGlowAt: { value: new THREE.Vector2(0.5, 0.85) },
        uViewport: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: CLOUD_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.clouds = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.cloudMat);
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = 50;
    this.clouds.visible = false;
    this.bolt.mesh.renderOrder = 60;
    this.sparks = new ParticleSystem(260, 'glow');
    this.sparks.mesh.renderOrder = 61;
    scene.add(this.clouds, this.bolt.mesh, this.sparks.mesh);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.kirin;
    const s = Math.min(ctx.W, ctx.H);
    if (j.phase === 'active' && this.since !== j.since) {
      this.since = j.since;
      this.struck = false;
      this.nextCloudFlash = 0;
      ctx.audio.play('wind', 0.7);
    }
    const t = j.phase === 'active' || j.phase === 'releasing' ? (ctx.now - this.since) / 1000 : Infinity;
    const target =
      j.phase === 'active'
        ? 1
        : j.phase === 'releasing'
          ? 1 - smoothstep(0, 0.7, (ctx.now - j.since) / 1000)
          : 0;
    this.level += (target - this.level) * (1 - Math.exp(-ctx.dt * 4));
    if (this.level < 0.003) this.level = 0;
    const p = ctx.frame.kirinPoint;
    if (p) {
      this.at.x = p.x;
      this.at.y = p.y;
    }

    // Clouds and the lightning inside them.
    this.clouds.visible = this.level > 0;
    if (this.level > 0) {
      if (t < STRIKE_AT && ctx.now >= this.nextCloudFlash) {
        // Localised glows, never more than ~3 per second (photosensitivity).
        this.nextCloudFlash = ctx.now + (ctx.flash.reduce ? 600 : 340 + Math.random() * 220);
        this.cloudGlow = ctx.flash.reduce ? 0.35 : 0.5 + Math.random() * 0.6;
        (this.cloudMat.uniforms.uGlowAt!.value as THREE.Vector2).set(
          0.2 + Math.random() * 0.6,
          0.75 + Math.random() * 0.2,
        );
      }
      this.cloudGlow *= Math.exp(-ctx.dt * 7);
      const u = this.cloudMat.uniforms;
      u.uTime!.value = ctx.time;
      u.uLevel!.value = this.level * smoothstep(0, 0.6, t);
      u.uGlow!.value = this.cloudGlow;
      (u.uViewport!.value as THREE.Vector2).set(ctx.W, ctx.H);
    }

    // The strike.
    if (!this.struck && t >= STRIKE_AT && t < Infinity) {
      this.struck = true;
      ctx.flash.trigger(ctx.now, 0.22, 0xdfe8ff);
      // In front of the user: between the raised hand and the middle of the screen.
      this.groundX = Math.min(
        ctx.W * 0.85,
        Math.max(ctx.W * 0.15, this.at.x + (ctx.W / 2 - this.at.x) * 0.6 + (Math.random() - 0.5) * s * 0.1),
      );
      ctx.shake.trigger(s * 0.04, 0.6);
      ctx.audio.play('thunder');
      ctx.vibrate([120, 60, 200]);
      toWorld(ctx, this.at.x, this.at.y, this.world);
      for (let i = 0; i < Math.round(80 * ctx.tier.particles) + 20; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = s * (0.4 + Math.random() * 1.2);
        this.sparks.spawn({
          x: this.world.x,
          y: this.world.y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          drag: 2.5,
          gravity: s * 0.6,
          life: 0.4 + Math.random() * 0.5,
          size0: s * (0.006 + Math.random() * 0.006),
          size1: 0,
          r: 1.6,
          g: 1.7,
          b: 2.4,
          a: 1,
          stretch: 3,
        });
      }
    }
    const strikeK = t >= STRIKE_AT ? 1 - smoothstep(STRIKE_END, STRIKE_END + 0.8, t) : 0;
    if (strikeK > 0.01 && ctx.now >= this.nextBolt) {
      this.nextBolt = ctx.now + (ctx.flash.reduce ? 90 : 55 + Math.random() * 25);
      this.drawBolts(ctx, s, t);
    } else if (
      strikeK <= 0.01 &&
      t >= STRIKE_AT &&
      t < Infinity &&
      this.level > 0 &&
      ctx.now >= this.nextBolt
    ) {
      // After the strike the hand keeps crackling.
      this.nextBolt = ctx.now + 60;
      this.crackle(ctx, s);
    }
    if (this.level <= 0) {
      this.bolt.begin();
      this.bolt.commit();
    }
    this.bolt.intensity = (t >= STRIKE_AT ? Math.max(strikeK, 0.5) : 0) * this.level;
    if (strikeK > 0.01) {
      ctx.lights.push({
        x: this.groundX,
        y: ctx.H * 0.6,
        radius: s * 0.7,
        intensity: 0.4 * strikeK,
        color: BLUE,
      });
      ctx.lights.push({
        x: this.at.x,
        y: this.at.y,
        radius: s * 0.3,
        intensity: 0.35 * strikeK,
        color: BLUE,
      });
    } else if (this.level > 0 && t >= STRIKE_AT) {
      ctx.lights.push({
        x: this.at.x,
        y: this.at.y,
        radius: s * 0.3,
        intensity: 0.3 * this.level,
        color: BLUE,
      });
    }
    this.sparks.update(ctx.dt);
  }

  /** The colossal bolt from above the screen onto the hand, with a couple of strands and branches. */
  /**
   * The colossal bolt: from the clouds down to the ground in front of the user
   * (between the raised hand and the centre), a strand into the raised hand
   * that called it, and splashes at both ends just after the impact.
   */
  private drawBolts(ctx: FxContext, s: number, t: number): void {
    const b = this.bolt;
    b.begin();
    const w = Math.max(9, s * 0.02);
    const sky = { x: 0, y: 0 };
    const ground = { x: 0, y: 0 };
    const hand = { x: 0, y: 0 };
    toWorld(ctx, this.groundX, ctx.H + s * 0.02, ground);
    toWorld(ctx, this.at.x, this.at.y, hand);
    for (let k = 0; k < 2; k++) {
      toWorld(ctx, this.groundX + (Math.random() - 0.5) * s * (0.1 + k * 0.2), -s * 0.08, sky);
      b.add(sky.x, sky.y, ground.x, ground.y, k === 0 ? w : w * 0.45, {
        levels: 7,
        rough: 0.1,
        branch: k === 0 ? 0.35 : 0.15,
        glow: k === 0 ? 1.15 : 0.6,
      });
    }
    // The raised hand is linked to the strike.
    toWorld(ctx, this.groundX + (Math.random() - 0.5) * s * 0.05, this.at.y - s * 0.15, sky);
    b.add(sky.x, sky.y, hand.x, hand.y, w * 0.45, { levels: 5, rough: 0.2, glow: 0.9 });
    if (t < STRIKE_AT + 0.4) {
      for (const at of [ground, hand]) {
        for (let k = 0; k < 3; k++) {
          const a = at === ground ? Math.PI * (0.1 + Math.random() * 0.8) : Math.random() * Math.PI * 2;
          const l = s * (0.1 + Math.random() * 0.15);
          b.add(at.x, at.y, at.x + Math.cos(a) * l, at.y + Math.sin(a) * l, w * 0.3, {
            levels: 4,
            rough: 0.25,
          });
        }
      }
    }
    b.commit();
  }

  private crackle(ctx: FxContext, s: number): void {
    const b = this.bolt;
    b.begin();
    toWorld(ctx, this.at.x, this.at.y, this.world);
    for (let k = 0; k < 5; k++) {
      const a = Math.random() * Math.PI * 2;
      const l = s * (0.06 + Math.random() * 0.1);
      b.add(this.world.x, this.world.y, this.world.x + Math.cos(a) * l, this.world.y + Math.sin(a) * l, 4, {
        levels: 4,
        rough: 0.3,
      });
    }
    b.commit();
  }

  reset(): void {
    this.level = 0;
    this.clouds.visible = false;
    this.bolt.clear();
    this.sparks.clear();
    this.since = -1;
  }

  dispose(): void {
    this.reset();
    this.cloudMat.dispose();
    this.clouds.geometry.dispose();
    this.bolt.dispose();
    this.sparks.dispose();
  }
}
