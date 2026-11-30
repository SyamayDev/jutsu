import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FULLSCREEN_VERT } from './shaders/common';

const CAPTURE_FRAG = /* glsl */ `
uniform sampler2D tVideo;
uniform sampler2D tMask;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tVideo, vUv).rgb;
  // Store the person mask (row 0 = top) in alpha, aligned with the flipped video.
  float m = texture2D(tMask, vec2(vUv.x, 1.0 - vUv.y)).r;
  gl_FragColor = vec4(c, m);
}
`;

interface Slot {
  rt: THREE.WebGLRenderTarget;
  t: number;
}

/**
 * Ring buffer of downscaled video frames with the person mask in alpha, used
 * by the clones (delayed copies of the user). Frames are stored in video
 * texture orientation; capture is capped at ~30 fps.
 */
export class FrameHistory {
  private slots: Slot[] = [];
  private head = -1;
  private readonly quad: FullScreenQuad;
  private readonly material: THREE.ShaderMaterial;
  private width = 384;
  private height = 216;
  private lastCapture = -Infinity;

  constructor(size: number) {
    this.material = new THREE.ShaderMaterial({
      uniforms: { tVideo: { value: null }, tMask: { value: null } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: CAPTURE_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
    this.setSize(size);
  }

  private makeRt(): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(this.width, this.height, {
      depthBuffer: false,
      stencilBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    });
  }

  get length(): number {
    return this.slots.length;
  }

  /** Number of frames kept (tier dependent). */
  setSize(n: number): void {
    while (this.slots.length > n) this.slots.pop()!.rt.dispose();
    while (this.slots.length < n) this.slots.push({ rt: this.makeRt(), t: -Infinity });
    this.head = Math.min(this.head, this.slots.length - 1);
  }

  /** Keeps the stored frames at the video's aspect ratio. */
  setAspect(vw: number, vh: number): void {
    if (vw <= 0 || vh <= 0) return;
    const w = vw >= vh ? 384 : Math.round((384 * vw) / vh);
    const h = vw >= vh ? Math.round((384 * vh) / vw) : 384;
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    for (const s of this.slots) {
      s.rt.setSize(w, h);
      s.t = -Infinity;
    }
  }

  capture(renderer: THREE.WebGLRenderer, video: THREE.Texture, mask: THREE.Texture, now: number): void {
    if (this.slots.length === 0 || now - this.lastCapture < 30) return;
    this.lastCapture = now;
    this.head = (this.head + 1) % this.slots.length;
    const slot = this.slots[this.head]!;
    this.material.uniforms.tVideo!.value = video;
    this.material.uniforms.tMask!.value = mask;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(slot.rt);
    this.quad.render(renderer);
    renderer.setRenderTarget(prev);
    slot.t = now;
  }

  /** The stored frame closest to `now − delayMs` (oldest available if the buffer is shorter). */
  frameAt(delayMs: number, now: number): THREE.Texture | null {
    const target = now - delayMs;
    let best: Slot | null = null;
    let bestErr = Infinity;
    for (const s of this.slots) {
      if (!Number.isFinite(s.t)) continue;
      const err = Math.abs(s.t - target);
      if (err < bestErr) {
        bestErr = err;
        best = s;
      }
    }
    return best ? best.rt.texture : null;
  }

  reset(): void {
    for (const s of this.slots) s.t = -Infinity;
  }

  dispose(): void {
    for (const s of this.slots) s.rt.dispose();
    this.slots = [];
    this.material.dispose();
    this.quad.dispose();
  }
}
