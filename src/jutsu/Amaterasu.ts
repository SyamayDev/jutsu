import * as THREE from 'three';
import { ParticleSystem } from '../fx/Billboards';
import { FULLSCREEN_VERT, NOISE } from '../render/shaders/common';
import { smoothstep, toWorld, type FxContext, type JutsuEffect } from './Jutsu';

const CRIMSON = new THREE.Color(0.9, 0.08, 0.2);

/**
 * Black flames over the bottom of the screen and up its sides: tongues whose
 * ragged tops lick upward (domain-warped fbm scrolling up), a solid black core
 * and a dim crimson-violet fringe. Premultiplied alpha: the flames cover the
 * video in black; only the fringe tints it, faintly.
 */
const FLAME_FRAG = /* glsl */ `
uniform float uTime;
uniform float uLevel;
uniform float uRise;
uniform vec2 uViewport;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 uv = vUv;
  float aspect = uViewport.x / max(uViewport.y, 1.0);
  float side = pow(abs(uv.x - 0.5) * 2.0, 2.5);
  // A low wall of fire, with taller tongues climbing the sides.
  float h = (0.2 + 0.4 * side) * uRise;
  vec2 q = vec2(uv.x * aspect * 4.0, uv.y * 2.2 - uTime * 1.8);
  float n = fbm(q + vec2(0.0, fbm(q * 1.7 - vec2(0.0, uTime)) * 0.8));
  float tongues = fbm(vec2(uv.x * aspect * 9.0, uv.y * 1.2 - uTime * 2.6));
  float top = h * (0.55 + 0.9 * n + 0.7 * (tongues - 0.5));
  float m = clamp((top - uv.y) / max(top, 0.001) * 1.8, 0.0, 1.0);
  float core = smoothstep(0.12, 0.4, m);
  float fringe = smoothstep(0.0, 0.12, m) * (1.0 - core);
  vec3 tint = mix(vec3(0.42, 0.02, 0.1), vec3(0.24, 0.02, 0.36), tongues);
  float a = (core * 0.97 + fringe * 0.6) * uLevel;
  vec3 col = vec3(0.008, 0.0, 0.008) * core * uLevel + tint * fringe * 0.4 * uLevel;
  gl_FragColor = vec4(col, a);
}
`;

/**
 * Amaterasu (from the Mangekyō, with a wink): black flames that cannot be put
 * out erupt along the bottom of the screen and climb its sides, with dark and
 * crimson embers, a smothered ignition and a low roar. Lasts the jutsu's
 * duration, then dies down.
 */
export class Amaterasu implements JutsuEffect {
  private readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private readonly soot: ParticleSystem;
  private readonly embers: ParticleSystem;
  private readonly world = { x: 0, y: 0 };
  private since = -1;
  private level = 0;

  constructor(scene: THREE.Scene) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uLevel: { value: 0 },
        uRise: { value: 0 },
        uViewport: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: FLAME_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 52;
    this.mesh.visible = false;
    this.soot = new ParticleSystem(220, 'dark');
    this.soot.mesh.renderOrder = 53;
    this.embers = new ParticleSystem(220, 'glow');
    this.embers.mesh.renderOrder = 54;
    scene.add(this.mesh, this.soot.mesh, this.embers.mesh);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.amaterasu;
    const s = Math.min(ctx.W, ctx.H);
    if (j.phase === 'active' && this.since !== j.since) {
      this.since = j.since;
      ctx.audio.play('amaterasu');
      ctx.shake.trigger(s * 0.008, 0.4);
      ctx.vibrate([30, 30, 60]);
    }
    const target =
      j.phase === 'active'
        ? 1
        : j.phase === 'releasing'
          ? 1 - smoothstep(0, 1.1, (ctx.now - j.since) / 1000)
          : 0;
    this.level += (target - this.level) * (1 - Math.exp(-ctx.dt * 6));
    if (this.level < 0.003) this.level = 0;
    this.mesh.visible = this.level > 0;
    if (this.level > 0) {
      const rise = j.phase === 'active' ? smoothstep(0, 0.7, (ctx.now - j.since) / 1000) : 1;
      const u = this.mat.uniforms;
      u.uTime!.value = ctx.time;
      u.uLevel!.value = this.level;
      u.uRise!.value = rise;
      (u.uViewport!.value as THREE.Vector2).set(ctx.W, ctx.H);
      this.spawn(ctx, s, rise);
      ctx.lights.push({
        x: ctx.W / 2,
        y: ctx.H,
        radius: Math.max(ctx.W, ctx.H) * 0.5,
        intensity: 0.08 * this.level,
        color: CRIMSON,
      });
    }
    this.soot.update(ctx.dt);
    this.embers.update(ctx.dt);
    ctx.audio.loop('amaterasu', this.level);
  }

  /** Black soot and a few crimson embers rising off the flames. */
  private spawn(ctx: FxContext, s: number, rise: number): void {
    const n = Math.round((1 + 3 * ctx.tier.particles) * this.level);
    for (let i = 0; i < n; i++) {
      const x = Math.random() * ctx.W;
      const edge = Math.pow(Math.abs(x / ctx.W - 0.5) * 2, 3);
      const y = ctx.H * (1 - (0.05 + Math.random() * (0.18 + 0.35 * edge)) * rise);
      toWorld(ctx, x, y, this.world);
      const dark = Math.random() < 0.7;
      (dark ? this.soot : this.embers).spawn({
        x: this.world.x,
        y: this.world.y,
        vx: (Math.random() - 0.5) * s * 0.04,
        vy: s * (0.1 + Math.random() * 0.16),
        drag: 0.5,
        life: 0.7 + Math.random() * 0.8,
        size0: s * (dark ? 0.02 + Math.random() * 0.02 : 0.005 + Math.random() * 0.005),
        size1: dark ? s * 0.04 : 0,
        r: dark ? 0.02 : 0.9,
        g: dark ? 0.01 : 0.06,
        b: dark ? 0.02 : 0.22,
        a: dark ? 0.6 : 0.7,
      });
    }
  }

  reset(): void {
    this.level = 0;
    this.mesh.visible = false;
    this.soot.clear();
    this.embers.clear();
  }

  dispose(): void {
    this.reset();
    this.mat.dispose();
    this.mesh.geometry.dispose();
    this.soot.dispose();
    this.embers.dispose();
  }
}
