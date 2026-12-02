import * as THREE from 'three';
import { ParticleSystem } from '../fx/Billboards';
import type { AuraStyle } from '../render/CompositePass';
import { NOISE } from '../render/shaders/common';
import { BILLBOARD_VERT, RING_FRAG } from '../render/shaders/rasengan';
import { smoothstep, toWorld, type FxContext, type JutsuEffect } from './Jutsu';
import { personRect, type PersonRect } from './KageBunshin';

const VIOLET = new THREE.Color(0.62, 0.38, 1.0);
const STYLE: AuraStyle = {
  a: new THREE.Color(0.85, 0.55, 1.5),
  b: new THREE.Color(0.38, 0.14, 1.0),
  tint: new THREE.Color(0.96, 0.9, 1.2),
  width: 26,
};
const RIBS = 5;
/** Ribs on both sides plus the spine. */
const STRIPS = RIBS * 2 + 1;
const SEG = 24;

const RIB_VERT = /* glsl */ `
attribute float aAcross;
attribute float aAlong;
varying float vAcross;
varying float vAlong;
void main() {
  vAcross = aAcross;
  vAlong = aAlong;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Glowing ethereal bone: white-violet core, flickering violet flame around it, faded ends. */
const RIB_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
uniform vec3 uColor;
varying float vAcross;
varying float vAlong;
${NOISE}
void main() {
  float d = abs(vAcross);
  float core = exp(-d * d * 18.0);
  float glow = exp(-d * d * 3.0);
  float n = fbm(vec2(vAlong * 7.0 - uTime * 1.6, vAcross * 2.0 + uTime * 0.8));
  float ends = smoothstep(0.0, 0.08, vAlong) * (1.0 - smoothstep(0.85, 1.0, vAlong));
  float a = (core * 0.85 + glow * 0.5 * (0.5 + 0.9 * n)) * ends * uIntensity;
  vec3 c = mix(uColor, vec3(1.0, 0.92, 1.25), core * 0.7);
  gl_FragColor = vec4(c * a, 1.0);
}
`;

interface Pt {
  x: number;
  y: number;
}

/**
 * Susanoo (from the Mangekyō + two fists): a violet flame aura around the
 * silhouette and a giant ethereal ribcage of glowing bones that grows out of
 * the spine around the user, with violet wisps, a deep drone and a boom.
 * A mode: one hand jutsu can run inside it.
 */
export class Susanoo implements JutsuEffect {
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos = new Float32Array(STRIPS * SEG * 2 * 3);
  private readonly mat: THREE.ShaderMaterial;
  private readonly ribs: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.ShaderMaterial;
  private readonly wisps: ParticleSystem;
  private readonly rect: PersonRect = { cx: 0, cy: 0, w: 0, h: 0, found: false };
  private readonly world = { x: 0, y: 0 };
  private readonly ctrl: Pt[] = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];
  private readonly pt: Pt = { x: 0, y: 0 };
  private readonly ahead: Pt = { x: 0, y: 0 };
  private since = -1;
  private ringT = -1;
  private level = 0;
  /** Smoothed frame of the ribcage (screen px). */
  private frameX = 0;
  private frameTop = 0;
  private frameStep = 0;
  private frameHalf = 0;
  private framed = false;

  constructor(scene: THREE.Scene) {
    const across = new Float32Array(STRIPS * SEG * 2);
    const along = new Float32Array(STRIPS * SEG * 2);
    const index: number[] = [];
    for (let s = 0; s < STRIPS; s++) {
      for (let i = 0; i < SEG; i++) {
        const v = (s * SEG + i) * 2;
        across[v] = -1;
        across[v + 1] = 1;
        along[v] = along[v + 1] = i / (SEG - 1);
        if (i < SEG - 1) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
    this.geo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute('aAcross', new THREE.BufferAttribute(across, 1));
    this.geo.setAttribute('aAlong', new THREE.BufferAttribute(along, 1));
    this.geo.setIndex(index);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 }, uColor: { value: VIOLET.clone() } },
      vertexShader: RIB_VERT,
      fragmentShader: RIB_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.ribs = new THREE.Mesh(this.geo, this.mat);
    this.ribs.frustumCulled = false;
    this.ribs.renderOrder = 46;
    this.ribs.visible = false;
    this.ringMat = new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 }, uColor: { value: new THREE.Color(1.2, 0.7, 2.0) } },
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
    this.wisps = new ParticleSystem(300, 'glow');
    this.wisps.mesh.renderOrder = 45;
    scene.add(this.ribs, this.ring, this.wisps.mesh);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.susanoo;
    personRect(ctx, this.rect);
    const s = Math.min(ctx.W, ctx.H);
    if (j.phase === 'active' && this.since !== j.since) {
      this.since = j.since;
      this.ringT = 0;
      this.framed = false;
      ctx.flash.trigger(ctx.now, 0.35, 0xc9a8ff);
      ctx.shake.trigger(s * 0.02, 0.6);
      ctx.audio.play('susanoo');
      ctx.vibrate([80, 40, 160]);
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
    this.wisps.update(ctx.dt);

    if (this.level <= 0) {
      this.ribs.visible = false;
    } else {
      // The ribs grow out of the spine over the first 0.8 s.
      const grow = j.phase === 'active' ? smoothstep(0, 0.8, (ctx.now - j.since) / 1000) : 1;
      this.layout(ctx);
      this.build(ctx, grow);
      this.ribs.visible = true;
      this.mat.uniforms.uTime!.value = ctx.time;
      this.mat.uniforms.uIntensity!.value = this.level * (0.9 + 0.1 * Math.sin(ctx.time * 3.1));
      this.spawnWisps(ctx, s);
      ctx.lights.push({
        x: this.frameX,
        y: this.frameTop + this.frameStep * 2.5,
        radius: this.frameHalf * 2.4,
        intensity: 0.14 * this.level,
        color: VIOLET,
      });
    }

    if (this.ringT >= 0) {
      this.ringT += ctx.dt;
      const p = Math.min(1, this.ringT / 0.8);
      toWorld(ctx, this.rect.cx, this.rect.cy, this.world);
      this.ring.visible = p < 1;
      this.ring.position.set(this.world.x, this.world.y, 0);
      this.ring.scale.setScalar(Math.max(ctx.W, ctx.H) * (0.15 + p * 1.15));
      this.ringMat.uniforms.uProgress!.value = p;
      if (p >= 1) this.ringT = -1;
    }
    ctx.audio.loop('susanoo', this.level * 0.85);
  }

  /** Where the ribcage sits: around the chest, from the face (eye distance) or the person box. */
  private layout(ctx: FxContext): void {
    const face = ctx.frame.face;
    const r = this.rect;
    let x: number;
    let top: number;
    let step: number;
    let half: number;
    if (face.present && face.eyes) {
      const [a, b] = face.eyes;
      const iod = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
      x = (a.x + b.x) / 2;
      top = (a.y + b.y) / 2 + 3 * iod;
      step = 0.9 * iod;
      half = Math.min(ctx.W * 0.45, 3.6 * iod);
    } else {
      x = r.cx;
      top = r.cy - r.h / 2 + 0.38 * r.h;
      step = 0.09 * r.h;
      half = Math.min(ctx.W * 0.42, Math.max(ctx.W * 0.18, 0.55 * r.w));
    }
    if (!this.framed) {
      this.frameX = x;
      this.frameTop = top;
      this.frameStep = step;
      this.frameHalf = half;
      this.framed = true;
      return;
    }
    const k = 1 - Math.exp(-ctx.dt * 6);
    this.frameX += (x - this.frameX) * k;
    this.frameTop += (top - this.frameTop) * k;
    this.frameStep += (step - this.frameStep) * k;
    this.frameHalf += (half - this.frameHalf) * k;
  }

  /** Writes the spine and the ribs as ribbons (screen → world px). */
  private build(ctx: FxContext, grow: number): void {
    const x = this.frameX;
    const top = this.frameTop;
    const step = this.frameStep;
    const halfW = this.frameHalf;
    const w = Math.max(4, step * 0.12);
    let strip = 0;
    // Spine.
    const c = this.ctrl;
    c[0]!.x = c[1]!.x = c[2]!.x = c[3]!.x = x;
    c[0]!.y = top - step * 0.8;
    c[1]!.y = top + step;
    c[2]!.y = top + step * 3;
    c[3]!.y = top + step * (RIBS + 0.6);
    this.strip(ctx, strip++, 1, w * 1.2);
    for (let i = 0; i < RIBS; i++) {
      const y0 = top + i * step;
      const R = halfW * (0.82 + 0.18 * Math.sin((Math.PI * (i + 1)) / (RIBS + 1)));
      for (const side of [-1, 1]) {
        c[0]!.x = x + side * 0.05 * R;
        c[0]!.y = y0;
        c[1]!.x = x + side * 0.7 * R;
        c[1]!.y = y0 - 0.45 * step;
        c[2]!.x = x + side * 1.08 * R;
        c[2]!.y = y0 + 0.7 * step;
        c[3]!.x = x + side * 0.84 * R;
        c[3]!.y = y0 + (1.7 + 0.12 * i) * step;
        // The lower ribs finish growing a little later.
        const g = Math.min(1, Math.max(0, grow * 1.25 - i * 0.06));
        this.strip(ctx, strip++, g, w);
      }
    }
    this.geo.attributes.position!.needsUpdate = true;
  }

  /** One ribbon along the cubic Bézier in this.ctrl, drawn up to parameter `upTo`. */
  private strip(ctx: FxContext, s: number, upTo: number, w: number): void {
    const [p0, p1, p2, p3] = this.ctrl as [Pt, Pt, Pt, Pt];
    const bez = (u: number, out: Pt) => {
      const v = 1 - u;
      const a = v * v * v;
      const b = 3 * v * v * u;
      const cc = 3 * v * u * u;
      const d = u * u * u;
      out.x = a * p0.x + b * p1.x + cc * p2.x + d * p3.x;
      out.y = a * p0.y + b * p1.y + cc * p2.y + d * p3.y;
    };
    const len = Math.max(0.001, upTo);
    for (let i = 0; i < SEG; i++) {
      const u = (i / (SEG - 1)) * len;
      bez(u, this.pt);
      bez(Math.min(1, u + 0.01), this.ahead);
      let tx = this.ahead.x - this.pt.x;
      let ty = this.ahead.y - this.pt.y;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      // Thicker in the middle of the bone.
      const ww = w * (0.6 + 0.4 * Math.sin(Math.PI * (i / (SEG - 1))));
      const v = (s * SEG + i) * 2 * 3;
      toWorld(ctx, this.pt.x - ty * ww, this.pt.y + tx * ww, this.world);
      this.pos[v] = this.world.x;
      this.pos[v + 1] = this.world.y;
      this.pos[v + 2] = 3;
      toWorld(ctx, this.pt.x + ty * ww, this.pt.y - tx * ww, this.world);
      this.pos[v + 3] = this.world.x;
      this.pos[v + 4] = this.world.y;
      this.pos[v + 5] = 3;
    }
  }

  /** Violet flame wisps rising off the ribs. */
  private spawnWisps(ctx: FxContext, s: number): void {
    const n = Math.round((1 + 3 * ctx.tier.particles) * this.level);
    for (let i = 0; i < n; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const x = this.frameX + side * this.frameHalf * (0.3 + Math.random() * 0.75);
      const y = this.frameTop + this.frameStep * Math.random() * (RIBS + 0.5);
      toWorld(ctx, x, y, this.world);
      this.wisps.spawn({
        x: this.world.x,
        y: this.world.y,
        vx: (Math.random() - 0.5) * s * 0.03,
        vy: s * (0.06 + Math.random() * 0.1),
        drag: 0.6,
        life: 0.6 + Math.random() * 0.7,
        size0: s * (0.008 + Math.random() * 0.01),
        size1: s * 0.002,
        r: 0.9,
        g: 0.5,
        b: 1.8,
        a: 0.7,
      });
    }
  }

  reset(): void {
    this.level = 0;
    this.ribs.visible = false;
    this.ring.visible = false;
    this.ringT = -1;
    this.wisps.clear();
  }

  dispose(): void {
    this.reset();
    this.geo.dispose();
    this.mat.dispose();
    this.ringMat.dispose();
    this.ring.geometry.dispose();
    this.wisps.dispose();
  }
}
