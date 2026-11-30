import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { cameraDistance } from './coords';
import { CompositePass } from './CompositePass';
import type { TierConfig } from './quality';

export const FX_FOV = 50;

/** Bloom that can run at a fraction of the composer resolution. */
class ScaledBloomPass extends UnrealBloomPass {
  scale = 1;

  override setSize(width: number, height: number): void {
    super.setSize(Math.max(2, Math.round(width * this.scale)), Math.max(2, Math.round(height * this.scale)));
  }
}

export function webgl2Available(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    const ok = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return ok;
  } catch {
    return false;
  }
}

/**
 * WebGL renderer for the stage: composite (video + clones + lighting) →
 * effects scene (perspective camera whose z = 0 plane matches the viewport in
 * CSS px) → bloom on HDR highlights only (threshold 1.0, the video never
 * exceeds it) → output pass (sRGB).
 */
export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FX_FOV, 1, 1, 20000);
  readonly composite = new CompositePass();
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly output = new OutputPass();
  private bloom: ScaledBloomPass | null = null;
  width = 1;
  height = 1;
  dpr = 1;
  private tier: TierConfig;
  contextLost = false;
  private onLost: (() => void) | null = null;
  private onRestored: (() => void) | null = null;
  private readonly lostHandler = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.onLost?.();
  };
  private readonly restoredHandler = () => {
    this.contextLost = false;
    this.resize(this.width, this.height);
    this.onRestored?.();
  };

  constructor(
    readonly canvas: HTMLCanvasElement,
    tier: TierConfig,
  ) {
    this.gl = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.toneMapping = THREE.NoToneMapping;
    this.gl.setClearColor(0x000000, 1);
    this.tier = tier;

    this.composer = new EffectComposer(this.gl);
    this.composer.addPass(this.composite);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.renderPass.clear = false;
    this.renderPass.clearDepth = true;
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.output);

    // Soft light for the few lit objects (the Kawarimi log).
    this.scene.add(new THREE.AmbientLight(0xb8c4d6, 1.4));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.2);
    key.position.set(-0.5, 0.8, 1);
    this.scene.add(key);

    canvas.addEventListener('webglcontextlost', this.lostHandler, false);
    canvas.addEventListener('webglcontextrestored', this.restoredHandler, false);
    this.applyTier(tier);
  }

  onContextLost(fn: () => void): void {
    this.onLost = fn;
  }

  onContextRestored(fn: () => void): void {
    this.onRestored = fn;
  }

  get tierConfig(): TierConfig {
    return this.tier;
  }

  applyTier(tier: TierConfig): void {
    this.tier = tier;
    if (tier.bloom === 'off') {
      if (this.bloom) {
        this.composer.removePass(this.bloom);
        this.bloom.dispose();
        this.bloom = null;
      }
    } else {
      if (!this.bloom) {
        this.bloom = new ScaledBloomPass(new THREE.Vector2(this.width, this.height), 0.6, 0.28, 1.0);
        this.bloom.threshold = 1.0;
        this.composer.insertPass(this.bloom, 2);
      }
      this.bloom.scale = tier.bloom === 'half' ? 0.5 : 1;
      this.bloom.strength = tier.bloom === 'half' ? 0.55 : 0.65;
    }
    this.resize(this.width, this.height);
  }

  resize(w: number, h: number): void {
    this.width = Math.max(1, Math.round(w));
    this.height = Math.max(1, Math.round(h));
    this.dpr = Math.min(window.devicePixelRatio || 1, this.tier.maxPixelRatio);
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(this.dpr);
    this.composer.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.position.set(0, 0, cameraDistance(this.height, FX_FOV));
    this.camera.near = 1;
    this.camera.far = this.camera.position.z * 4;
    this.camera.updateProjectionMatrix();
  }

  /** Shakes the effects camera together with the composite. */
  setShake(x: number, y: number): void {
    this.camera.position.x = x;
    this.camera.position.y = -y;
    this.composite.setShake(x, y);
  }

  render(dtSec: number): void {
    if (this.contextLost) return;
    this.composer.render(dtSec);
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.lostHandler);
    this.canvas.removeEventListener('webglcontextrestored', this.restoredHandler);
    this.bloom?.dispose();
    this.composite.dispose();
    this.output.dispose();
    this.composer.dispose();
    this.gl.dispose();
  }
}
