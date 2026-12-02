import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import type { Vec2 } from '../gestures/types';
import type { CoverMap } from './coords';
import { FULLSCREEN_VERT, NOISE, VIDEO_SPACE } from './shaders/common';

export const MAX_CLONES = 8;
export const MAX_LIGHTS = 6;

export interface CloneDraw {
  tex: THREE.Texture;
  /** Screen px offset of the clone. */
  offset: Vec2;
  scale: number;
  alpha: number;
  /** Brightness multiplier (back row is darker). */
  shade: number;
  /** 0..1 softness (back row). */
  blur: number;
  /** Extra golden aura (Chakra Mode on High). */
  aura: number;
}

/** Colours of the silhouette aura (Chakra Mode gold, Susanoo violet, Eight Gates green). */
export interface AuraStyle {
  /** Flame colours, inner → outer (HDR allowed). */
  a: THREE.Color;
  b: THREE.Color;
  /** Body tint multiplier. */
  tint: THREE.Color;
  /** Band width in px. */
  width: number;
}

export const GOLD_AURA: AuraStyle = {
  a: new THREE.Color(1.0, 0.8, 0.3),
  b: new THREE.Color(1.0, 0.45, 0.08),
  tint: new THREE.Color(1.18, 1.02, 0.7),
  width: 14,
};

export interface LightDraw {
  x: number;
  y: number;
  radius: number;
  intensity: number;
  color: THREE.Color;
}

function cloneCode(n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) {
    s += `
  if (uCloneCount > ${i}) {
    vec2 q = uAnchor + (p - uAnchor - uCloneOff[${i}]) / uCloneScale[${i}];
    vec2 cn = toVideo(q);
    vec2 cuv = videoUv(cn);
    vec4 c = texture2D(uCloneTex${i}, cuv);
    if (uCloneBlur[${i}] > 0.0) {
      vec2 o = uHistTexel * 1.5 * uCloneBlur[${i}];
      c = (c + texture2D(uCloneTex${i}, cuv + vec2(o.x, 0.0)) + texture2D(uCloneTex${i}, cuv - vec2(o.x, 0.0))
             + texture2D(uCloneTex${i}, cuv + vec2(0.0, o.y)) + texture2D(uCloneTex${i}, cuv - vec2(0.0, o.y))) * 0.2;
    }
    float a = smoothstep(0.25, 0.75, c.a) * uCloneAlpha[${i}] * inside01(cn);
    vec3 cc = srgbToLinear(c.rgb) * uCloneShade[${i}];
    if (uCloneAura[${i}] > 0.0) cc += auraGlow(q, cn) * uCloneAura[${i}] * 0.8;
    col = mix(col, cc, a);
    cloneCover = max(cloneCover, a);
  }`;
  }
  return s;
}

function fragmentShader(): string {
  let samplers = '';
  for (let i = 0; i < MAX_CLONES; i++) samplers += `uniform sampler2D uCloneTex${i};\n`;
  return /* glsl */ `
uniform sampler2D tVideo;
uniform sampler2D tMask;
uniform sampler2D tPlate;
uniform vec4 uCover;      // ox, oy, dw, dh (CSS px)
uniform vec2 uViewport;   // W, H
uniform float uMirror;
uniform float uTime;
uniform vec2 uShake;
uniform vec2 uMaskTexel;
uniform vec2 uHistTexel;
uniform float uMaskOn;
uniform float uMaskDebug;
uniform float uKawarimi;
${samplers}
uniform int uCloneCount;
uniform vec2 uAnchor;
uniform vec2 uCloneOff[${MAX_CLONES}];
uniform float uCloneScale[${MAX_CLONES}];
uniform float uCloneAlpha[${MAX_CLONES}];
uniform float uCloneShade[${MAX_CLONES}];
uniform float uCloneBlur[${MAX_CLONES}];
uniform float uCloneAura[${MAX_CLONES}];
uniform float uUserOver;
uniform int uLightCount;
uniform vec4 uLight[${MAX_LIGHTS}];       // x, y, radius, intensity
uniform vec3 uLightColor[${MAX_LIGHTS}];
uniform float uAura;
uniform vec3 uAuraA;
uniform vec3 uAuraB;
uniform vec3 uAuraTint;
uniform float uAuraW;
uniform vec4 uHaze;      // x, y, radius, strength
uniform vec4 uOdama;     // x, y, radius, strength
uniform vec4 uSwirl;     // Kamui vortex: x, y, radius, strength
uniform vec4 uShock;     // Shinra Tensei shockwave: x, y, radius, strength
uniform float uShockWidth;
uniform vec4 uTint;      // rgb, amount
uniform float uFlash;
uniform vec3 uFlashColor;
varying vec2 vUv;

${NOISE}
${VIDEO_SPACE}

vec2 toVideo(vec2 p) {
  vec2 n = (p - uCover.xy) / uCover.zw;
  if (uMirror > 0.5) n.x = 1.0 - n.x;
  return n;
}
float maskAt(vec2 n) { return texture2D(tMask, n).r; }
float softMask(vec2 n) {
  float m = maskAt(n) * 0.4;
  m += maskAt(n + vec2(uMaskTexel.x, 0.0)) * 0.15;
  m += maskAt(n - vec2(uMaskTexel.x, 0.0)) * 0.15;
  m += maskAt(n + vec2(0.0, uMaskTexel.y)) * 0.15;
  m += maskAt(n - vec2(0.0, uMaskTexel.y)) * 0.15;
  return smoothstep(0.3, 0.7, m);
}
// Flame band along the outside of the silhouette, rolling upward (colours per aura style).
vec3 auraGlow(vec2 p, vec2 n) {
  float r = uAuraW / uCover.z;
  float d = 0.0;
  for (int i = 0; i < 10; i++) {
    float a = float(i) * 0.6283;
    vec2 o = vec2(cos(a), sin(a) * 1.3 + 0.55) * r;
    d = max(d, maskAt(n + o * vec2(1.0, uCover.z / uCover.w)));
  }
  float body = maskAt(n);
  // Only outside the silhouette: the band never bleeds into the body.
  float band = clamp(d - body, 0.0, 1.0) * (1.0 - smoothstep(0.3, 0.6, body));
  float fl = fbm(vec2(p.x * 0.02, p.y * 0.013 + uTime * 1.7));
  float flame = band * smoothstep(0.35, 0.8, fl + band * 0.25);
  return mix(uAuraA, uAuraB, fl) * flame * 1.15;
}

void main() {
  vec2 p = vec2(vUv.x * uViewport.x, (1.0 - vUv.y) * uViewport.y) + uShake;

  // Screen-space distortions applied to the video lookup.
  vec2 sp = p;
  if (uHaze.w > 0.0) {
    float d = length(p - uHaze.xy) / max(uHaze.z, 1.0);
    float k = uHaze.w * (1.0 - smoothstep(0.4, 1.0, d));
    vec2 w = vec2(fbm(p * 0.03 + vec2(0.0, uTime * 2.3)), fbm(p * 0.03 + vec2(7.3, uTime * 2.1))) - 0.5;
    sp += w * k * 22.0;
  }
  if (uOdama.w > 0.0) {
    vec2 dv = p - uOdama.xy;
    float d = length(dv) / max(uOdama.z, 1.0);
    float ring = exp(-pow((d - 1.05) * 5.0, 2.0));
    sp -= normalize(dv + 1e-4) * ring * uOdama.w * uOdama.z * 0.12;
  }
  // Kamui: the image twists into a vortex and is pulled toward its centre.
  float swirlCore = 0.0;
  if (uSwirl.w > 0.0) {
    vec2 dv = sp - uSwirl.xy;
    float d = length(dv) / max(uSwirl.z, 1.0);
    if (d < 1.0) {
      float k = (1.0 - d) * (1.0 - d) * uSwirl.w;
      // Bounded twist that breathes (a time-growing angle would wind the image up forever).
      float a = k * (6.0 + 1.5 * sin(uTime * 2.2));
      float c = cos(a);
      float s = sin(a);
      dv = vec2(c * dv.x - s * dv.y, s * dv.x + c * dv.y) * (1.0 + k * 0.7);
      sp = uSwirl.xy + dv;
    }
    swirlCore = uSwirl.w * exp(-d * d * 9.0);
  }
  // Shinra Tensei: a ring that pushes the image outward as it expands.
  float shockBand = 0.0;
  if (uShock.w > 0.0) {
    vec2 dv = p - uShock.xy;
    float d = length(dv);
    shockBand = exp(-pow((d - uShock.z) / max(uShockWidth, 1.0), 2.0)) * uShock.w;
    sp -= normalize(dv + 1e-4) * shockBand * 46.0;
  }
  vec2 n = toVideo(sp);
  vec3 live = srgbToLinear(texture2D(tVideo, videoUv(n)).rgb);
  vec3 col = live;
  float user = uMaskOn > 0.5 ? softMask(n) : 0.0;

  // 1) Kawarimi: the user is replaced by the learned background plate.
  if (uKawarimi > 0.0) {
    float dil = maskAt(n);
    for (int k = 0; k < 8; k++) {
      float a = float(k) * 0.785398;
      dil = max(dil, maskAt(n + vec2(cos(a), sin(a)) * uMaskTexel * 3.0));
    }
    float hide = uMaskOn > 0.5 ? smoothstep(0.08, 0.4, dil) : 0.0;
    vec3 plate = srgbToLinear(texture2D(tPlate, videoUv(n)).rgb);
    col = mix(col, plate, hide * uKawarimi);
  }

  // 2) Clones: delayed frames × delayed masks, offset / scaled per clone.
  float cloneCover = 0.0;
  ${cloneCode(MAX_CLONES)}

  // 3) The real user is redrawn on top of the clones.
  if (uUserOver > 0.0) col = mix(col, live, user * uUserOver * (1.0 - uKawarimi));

  // 4) Chakra aura, effect light, tint, flash.
  if (uAura > 0.0 && uMaskOn > 0.5) {
    col = mix(col, col * uAuraTint, user * 0.13 * uAura);
    col += auraGlow(sp, n) * uAura;
  }
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec4 L = uLight[i];
    float d = length(p - L.xy) / max(L.z, 1.0);
    float f = L.w * exp(-d * d * 3.2) * (1.0 - smoothstep(0.75, 1.0, d));
    // Lighting: proportional to the surface colour (like real light on albedo) plus a faint glow,
    // so bright skin is tinted rather than blown out to white.
    col += col * uLightColor[i] * f * 1.1 + uLightColor[i] * f * 0.06;
  }
  if (swirlCore > 0.0) col = mix(col, vec3(0.02, 0.0, 0.05), clamp(swirlCore, 0.0, 0.92));
  if (shockBand > 0.0) col += vec3(0.75, 0.72, 0.9) * shockBand * 0.18;
  if (uTint.w > 0.0) col = mix(col, col * uTint.rgb * 1.35 + uTint.rgb * 0.06, uTint.w);
  if (uMaskDebug > 0.0) col = mix(col, col * 0.55 + vec3(0.1, 0.45, 0.75) * 0.45, user * uMaskDebug);
  col = mix(col, uFlashColor, clamp(uFlash, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}
`;
}

/**
 * First pass of the frame: the camera video composited with the background
 * plate, the clone layer, the user redrawn above the clones, and the screen
 * space lighting / aura / distortions. The 3D effects scene renders on top.
 */
export class CompositePass extends Pass {
  readonly material: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private readonly blank: THREE.DataTexture;

  constructor() {
    super();
    this.needsSwap = false;
    this.blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    this.blank.needsUpdate = true;
    const u: Record<string, THREE.IUniform> = {
      tVideo: { value: this.blank },
      tMask: { value: this.blank },
      tPlate: { value: this.blank },
      uCover: { value: new THREE.Vector4(0, 0, 1, 1) },
      uViewport: { value: new THREE.Vector2(1, 1) },
      uMirror: { value: 1 },
      uTime: { value: 0 },
      uShake: { value: new THREE.Vector2() },
      uMaskTexel: { value: new THREE.Vector2(1 / 256, 1 / 144) },
      uHistTexel: { value: new THREE.Vector2(1 / 480, 1 / 270) },
      uMaskOn: { value: 0 },
      uMaskDebug: { value: 0 },
      uKawarimi: { value: 0 },
      uCloneCount: { value: 0 },
      uAnchor: { value: new THREE.Vector2() },
      uCloneOff: { value: Array.from({ length: MAX_CLONES }, () => new THREE.Vector2()) },
      uCloneScale: { value: new Array<number>(MAX_CLONES).fill(1) },
      uCloneAlpha: { value: new Array<number>(MAX_CLONES).fill(0) },
      uCloneShade: { value: new Array<number>(MAX_CLONES).fill(1) },
      uCloneBlur: { value: new Array<number>(MAX_CLONES).fill(0) },
      uCloneAura: { value: new Array<number>(MAX_CLONES).fill(0) },
      uUserOver: { value: 0 },
      uLightCount: { value: 0 },
      uLight: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4()) },
      uLightColor: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Color()) },
      uAura: { value: 0 },
      uAuraA: { value: GOLD_AURA.a.clone() },
      uAuraB: { value: GOLD_AURA.b.clone() },
      uAuraTint: { value: GOLD_AURA.tint.clone() },
      uAuraW: { value: GOLD_AURA.width },
      uHaze: { value: new THREE.Vector4() },
      uOdama: { value: new THREE.Vector4() },
      uSwirl: { value: new THREE.Vector4() },
      uShock: { value: new THREE.Vector4() },
      uShockWidth: { value: 60 },
      uTint: { value: new THREE.Vector4(1, 1, 1, 0) },
      uFlash: { value: 0 },
      uFlashColor: { value: new THREE.Color(1, 1, 1) },
    };
    for (let i = 0; i < MAX_CLONES; i++) u[`uCloneTex${i}`] = { value: this.blank };
    this.material = new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: fragmentShader(),
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  private get u(): Record<string, THREE.IUniform> {
    return this.material.uniforms;
  }

  setViewport(map: CoverMap): void {
    (this.u.uCover!.value as THREE.Vector4).set(map.ox, map.oy, map.dw, map.dh);
    (this.u.uViewport!.value as THREE.Vector2).set(map.W, map.H);
    this.u.uMirror!.value = map.mirror ? 1 : 0;
  }

  setVideo(tex: THREE.Texture): void {
    this.u.tVideo!.value = tex;
  }

  setMask(tex: THREE.Texture, size: { w: number; h: number }, on: boolean): void {
    this.u.tMask!.value = tex;
    (this.u.uMaskTexel!.value as THREE.Vector2).set(1 / Math.max(1, size.w), 1 / Math.max(1, size.h));
    this.u.uMaskOn!.value = on ? 1 : 0;
  }

  setMaskDebug(v: number): void {
    this.u.uMaskDebug!.value = v;
  }

  setTime(t: number): void {
    this.u.uTime!.value = t;
  }

  setShake(x: number, y: number): void {
    (this.u.uShake!.value as THREE.Vector2).set(x, y);
  }

  setKawarimi(amount: number, plate: THREE.Texture | null): void {
    this.u.uKawarimi!.value = amount;
    this.u.tPlate!.value = plate ?? this.blank;
  }

  setClones(list: readonly CloneDraw[], anchor: Vec2, userOver: number, histTexel: Vec2): void {
    const n = Math.min(MAX_CLONES, list.length);
    this.u.uCloneCount!.value = n;
    (this.u.uAnchor!.value as THREE.Vector2).set(anchor.x, anchor.y);
    (this.u.uHistTexel!.value as THREE.Vector2).set(histTexel.x, histTexel.y);
    const off = this.u.uCloneOff!.value as THREE.Vector2[];
    const scale = this.u.uCloneScale!.value as number[];
    const alpha = this.u.uCloneAlpha!.value as number[];
    const shade = this.u.uCloneShade!.value as number[];
    const blur = this.u.uCloneBlur!.value as number[];
    const aura = this.u.uCloneAura!.value as number[];
    for (let i = 0; i < MAX_CLONES; i++) {
      const c = list[i];
      if (i < n && c) {
        off[i]!.set(c.offset.x, c.offset.y);
        scale[i] = c.scale;
        alpha[i] = c.alpha;
        shade[i] = c.shade;
        blur[i] = c.blur;
        aura[i] = c.aura;
        this.u[`uCloneTex${i}`]!.value = c.tex;
      } else {
        alpha[i] = 0;
        this.u[`uCloneTex${i}`]!.value = this.blank;
      }
    }
    this.u.uUserOver!.value = userOver;
  }

  setLights(list: readonly LightDraw[]): void {
    const n = Math.min(MAX_LIGHTS, list.length);
    this.u.uLightCount!.value = n;
    const L = this.u.uLight!.value as THREE.Vector4[];
    const C = this.u.uLightColor!.value as THREE.Color[];
    for (let i = 0; i < n; i++) {
      const l = list[i]!;
      L[i]!.set(l.x, l.y, l.radius, l.intensity);
      C[i]!.copy(l.color);
    }
  }

  setAura(v: number, style: AuraStyle = GOLD_AURA): void {
    this.u.uAura!.value = v;
    if (v <= 0) return;
    (this.u.uAuraA!.value as THREE.Color).copy(style.a);
    (this.u.uAuraB!.value as THREE.Color).copy(style.b);
    (this.u.uAuraTint!.value as THREE.Color).copy(style.tint);
    this.u.uAuraW!.value = style.width;
  }

  setHaze(x: number, y: number, radius: number, strength: number): void {
    (this.u.uHaze!.value as THREE.Vector4).set(x, y, radius, strength);
  }

  setOdama(x: number, y: number, radius: number, strength: number): void {
    (this.u.uOdama!.value as THREE.Vector4).set(x, y, radius, strength);
  }

  /** Kamui vortex (screen px); strength 0 turns it off. */
  setSwirl(x: number, y: number, radius: number, strength: number): void {
    (this.u.uSwirl!.value as THREE.Vector4).set(x, y, radius, strength);
  }

  /** Shinra Tensei shockwave ring (screen px); strength 0 turns it off. */
  setShock(x: number, y: number, radius: number, strength: number, width: number): void {
    (this.u.uShock!.value as THREE.Vector4).set(x, y, radius, strength);
    this.u.uShockWidth!.value = width;
  }

  setTint(color: THREE.Color, amount: number): void {
    (this.u.uTint!.value as THREE.Vector4).set(color.r, color.g, color.b, amount);
  }

  setFlash(amount: number, color?: THREE.Color): void {
    this.u.uFlash!.value = amount;
    if (color) (this.u.uFlashColor!.value as THREE.Color).copy(color);
  }

  override render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ): void {
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
    this.quad.dispose();
    this.blank.dispose();
  }
}
