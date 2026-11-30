import type * as THREE from 'three';
import { ParticleSystem } from './Billboards';
import { smokeTexture } from './proceduralTextures';

/**
 * Smoke puffs (normal blending): 30–50 noise sprites that swell for ~0.5 s
 * and fade over ~1.2 s. Shared by Kage Bunshin, Tajū and Kawarimi.
 */
export class Smoke {
  readonly system: ParticleSystem;
  private readonly tex: THREE.CanvasTexture;

  constructor(capacity = 420) {
    this.tex = smokeTexture();
    this.system = new ParticleSystem(capacity, 'smoke', this.tex);
    this.system.mesh.renderOrder = 30;
  }

  /**
   * @param x world x (px), y world y (px, up)
   * @param radius rough radius of the cloud in px
   */
  puff(x: number, y: number, radius: number, count = 40, opts: { tint?: number; up?: number } = {}): void {
    const tint = opts.tint ?? 0.8;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius * 0.55;
      const speed = radius * (0.6 + Math.random() * 0.9);
      const shade = tint * (0.85 + Math.random() * 0.15);
      this.system.spawn({
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r * 0.8,
        z: Math.random() * 4,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed * 0.7 + (opts.up ?? radius * 0.35),
        drag: 3.2,
        life: 1.4 + Math.random() * 0.45,
        size0: radius * (0.3 + Math.random() * 0.2),
        size1: radius * (0.75 + Math.random() * 0.45),
        r: shade,
        g: shade,
        b: shade * 1.02,
        a: 0.62,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.6,
        curve: 1,
      });
    }
  }

  update(dt: number): void {
    this.system.update(dt);
  }

  get mesh(): THREE.Mesh {
    return this.system.mesh;
  }

  clear(): void {
    this.system.clear();
  }

  dispose(): void {
    this.system.dispose();
    this.tex.dispose();
  }
}
