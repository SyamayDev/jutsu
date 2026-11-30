import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FULLSCREEN_VERT } from './shaders/common';

const PLATE_FRAG = /* glsl */ `
uniform sampler2D tPrev;
uniform sampler2D tVideo;
uniform sampler2D tMask;
uniform vec2 uMaskTexel;
varying vec2 vUv;
float maskAt(vec2 uv) { return texture2D(tMask, vec2(uv.x, 1.0 - uv.y)).r; }
void main() {
  // Dilated person mask: never learn background from pixels near the person.
  float m = maskAt(vUv);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398;
    m = max(m, maskAt(vUv + vec2(cos(a), sin(a)) * uMaskTexel * 4.0));
    m = max(m, maskAt(vUv + vec2(cos(a), sin(a)) * uMaskTexel * 7.0));
  }
  float w = 1.0 - smoothstep(0.03, 0.15, m);
  vec4 prev = texture2D(tPrev, vUv);
  vec3 frame = texture2D(tVideo, vUv).rgb;
  // plate = mix(plate, frame, 0.15 × (1 − dilate(mask))); unseen areas adopt the frame immediately.
  float rate = w * max(0.15, 1.0 - prev.a);
  gl_FragColor = vec4(mix(prev.rgb, frame, rate), prev.a + (1.0 - prev.a) * w);
}
`;

/** Alpha-weighted 2× downsample (premultiplied by coverage). */
const PUSH_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec4 acc = vec4(0.0);
  for (int y = 0; y < 2; y++) {
    for (int x = 0; x < 2; x++) {
      vec4 c = texture2D(tSrc, vUv + (vec2(float(x), float(y)) - 0.5) * uTexel);
      acc += vec4(c.rgb * c.a, c.a);
    }
  }
  gl_FragColor = acc.a > 0.0001 ? vec4(acc.rgb / acc.a, clamp(acc.a, 0.0, 1.0)) : vec4(0.0);
}
`;

/** Fill holes of the finer level from the coarser one. */
const PULL_FRAG = /* glsl */ `
uniform sampler2D tFine;
uniform sampler2D tCoarse;
varying vec2 vUv;
void main() {
  vec4 f = texture2D(tFine, vUv);
  vec4 c = texture2D(tCoarse, vUv);
  float k = smoothstep(0.2, 0.6, f.a);
  gl_FragColor = vec4(mix(c.rgb, f.rgb, k), max(f.a, c.a));
}
`;

const W = 256;

/**
 * Background plate for Kawarimi: a slowly updated picture of the room behind
 * the user (≈5 fps). Coverage is kept in alpha; when the user vanishes, areas
 * never seen are filled by a push-pull pyramid.
 */
export class BackgroundPlate {
  private ping: THREE.WebGLRenderTarget;
  private pong: THREE.WebGLRenderTarget;
  private readonly plateMat: THREE.ShaderMaterial;
  private readonly pushMat: THREE.ShaderMaterial;
  private readonly pullMat: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  private pyramid: THREE.WebGLRenderTarget[] = [];
  private pulled: THREE.WebGLRenderTarget[] = [];
  private lastUpdate = -Infinity;
  private width = W;
  private height = 144;
  private dirty = true;

  constructor() {
    this.ping = this.makeRt(this.width, this.height);
    this.pong = this.makeRt(this.width, this.height);
    this.plateMat = new THREE.ShaderMaterial({
      uniforms: {
        tPrev: { value: null },
        tVideo: { value: null },
        tMask: { value: null },
        uMaskTexel: { value: new THREE.Vector2(1 / 256, 1 / 144) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: PLATE_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.pushMat = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: PUSH_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.pullMat = new THREE.ShaderMaterial({
      uniforms: { tFine: { value: null }, tCoarse: { value: null } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: PULL_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.buildPyramid();
  }

  private makeRt(w: number, h: number): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(w, h, {
      depthBuffer: false,
      stencilBuffer: false,
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    });
  }

  private buildPyramid(): void {
    for (const rt of [...this.pyramid, ...this.pulled]) rt.dispose();
    this.pyramid = [];
    this.pulled = [];
    let w = this.width;
    let h = this.height;
    while (w > 4 && h > 4) {
      w = Math.max(2, Math.ceil(w / 2));
      h = Math.max(2, Math.ceil(h / 2));
      this.pyramid.push(this.makeRt(w, h));
    }
    // pulled[i] has the size of level i-1 (pulled[0] = full size).
    this.pulled.push(this.makeRt(this.width, this.height));
    for (let i = 0; i < this.pyramid.length - 1; i++) {
      const p = this.pyramid[i]!;
      this.pulled.push(this.makeRt(p.width, p.height));
    }
  }

  setAspect(vw: number, vh: number): void {
    if (vw <= 0 || vh <= 0) return;
    const w = vw >= vh ? W : Math.round((W * vw) / vh);
    const h = vw >= vh ? Math.round((W * vh) / vw) : W;
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.ping.setSize(w, h);
    this.pong.setSize(w, h);
    this.buildPyramid();
    this.clear();
  }

  /** Forgets the learned background (camera switched). */
  clear(): void {
    this.lastUpdate = -Infinity;
    this.dirty = true;
  }

  /** Accumulates the background at ~`fps`. */
  update(
    renderer: THREE.WebGLRenderer,
    video: THREE.Texture,
    mask: THREE.Texture,
    maskSize: { w: number; h: number },
    now: number,
    fps = 5,
  ): void {
    if (now - this.lastUpdate < 1000 / fps) return;
    this.lastUpdate = now;
    const prevTarget = renderer.getRenderTarget();
    if (this.dirty) {
      const alpha = renderer.getClearAlpha();
      for (const rt of [this.ping, this.pong]) {
        renderer.setRenderTarget(rt);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, false, false);
      }
      renderer.setClearColor(0x000000, alpha);
      this.dirty = false;
    }
    const u = this.plateMat.uniforms;
    u.tPrev!.value = this.ping.texture;
    u.tVideo!.value = video;
    u.tMask!.value = mask;
    (u.uMaskTexel!.value as THREE.Vector2).set(1 / Math.max(1, maskSize.w), 1 / Math.max(1, maskSize.h));
    this.quad.material = this.plateMat;
    renderer.setRenderTarget(this.pong);
    this.quad.render(renderer);
    renderer.setRenderTarget(prevTarget);
    [this.ping, this.pong] = [this.pong, this.ping];
  }

  /** The raw plate (alpha = coverage). */
  get texture(): THREE.Texture {
    return this.ping.texture;
  }

  /** Builds the hole-free plate with push-pull and returns it. */
  filled(renderer: THREE.WebGLRenderer): THREE.Texture {
    const prevTarget = renderer.getRenderTarget();
    let src: THREE.Texture = this.ping.texture;
    let sw = this.width;
    let sh = this.height;
    this.quad.material = this.pushMat;
    for (const level of this.pyramid) {
      this.pushMat.uniforms.tSrc!.value = src;
      (this.pushMat.uniforms.uTexel!.value as THREE.Vector2).set(1 / sw, 1 / sh);
      renderer.setRenderTarget(level);
      this.quad.render(renderer);
      src = level.texture;
      sw = level.width;
      sh = level.height;
    }
    this.quad.material = this.pullMat;
    let coarse: THREE.Texture = this.pyramid[this.pyramid.length - 1]?.texture ?? this.ping.texture;
    for (let i = this.pulled.length - 1; i >= 0; i--) {
      const fine = i === 0 ? this.ping.texture : this.pyramid[i - 1]!.texture;
      this.pullMat.uniforms.tFine!.value = fine;
      this.pullMat.uniforms.tCoarse!.value = coarse;
      renderer.setRenderTarget(this.pulled[i]!);
      this.quad.render(renderer);
      coarse = this.pulled[i]!.texture;
    }
    renderer.setRenderTarget(prevTarget);
    return this.pulled[0]!.texture;
  }

  dispose(): void {
    this.ping.dispose();
    this.pong.dispose();
    for (const rt of [...this.pyramid, ...this.pulled]) rt.dispose();
    this.plateMat.dispose();
    this.pushMat.dispose();
    this.pullMat.dispose();
    this.quad.dispose();
  }
}
