import * as THREE from 'three';

export const GRID = 64;
const MAX_EDGES = 512;
/** Temporal smoothing time constant (ms). */
const TAU_MS = 60;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Person segmentation mask (normalized raw-video space, row 0 = top).
 * Smoothed over time (EMA), uploaded as an R8 texture (edges are feathered in
 * the shaders), and summarised on a 64×64 CPU grid for the person's bounding
 * box, centroid and silhouette edge points.
 */
export class PersonMask {
  texture: THREE.DataTexture;
  private smooth: Float32Array;
  private bytes: Uint8Array;
  private w = 1;
  private h = 1;
  private lastT = -Infinity;
  readonly grid = new Float32Array(GRID * GRID);
  /** Normalized video coordinates of the person, or null when nobody is visible. */
  bbox: Box | null = null;
  centroid = { x: 0.5, y: 0.6 };
  coverage = 0;
  /** Pairs (x, y) of normalized edge points; `edgeCount` valid entries. */
  readonly edges = new Float32Array(MAX_EDGES * 2);
  edgeCount = 0;
  available = false;
  updatedAt = -Infinity;

  constructor() {
    this.smooth = new Float32Array(1);
    this.bytes = new Uint8Array(1);
    this.texture = this.makeTexture(1, 1);
  }

  private makeTexture(w: number, h: number): THREE.DataTexture {
    const tex = new THREE.DataTexture(this.bytes, w, h, THREE.RedFormat, THREE.UnsignedByteType);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.unpackAlignment = 1;
    tex.flipY = false;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  get size(): { w: number; h: number } {
    return { w: this.w, h: this.h };
  }

  update(data: Float32Array, w: number, h: number, now: number): void {
    const n = w * h;
    if (w !== this.w || h !== this.h || this.smooth.length !== n) {
      this.w = w;
      this.h = h;
      this.smooth = new Float32Array(n);
      this.bytes = new Uint8Array(n);
      this.texture.dispose();
      this.texture = this.makeTexture(w, h);
      this.lastT = -Infinity;
    }
    const dt = now - this.lastT;
    const a = dt > 1000 ? 1 : 1 - Math.exp(-dt / TAU_MS);
    this.lastT = now;
    const s = this.smooth;
    const b = this.bytes;
    for (let i = 0; i < n; i++) {
      const v = s[i]! + (data[i]! - s[i]!) * a;
      s[i] = v;
      b[i] = v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0;
    }
    this.texture.needsUpdate = true;
    this.available = true;
    this.updatedAt = now;
    this.summarise();
  }

  private summarise(): void {
    const { w, h, smooth } = this;
    const g = this.grid;
    let x0 = GRID;
    let y0 = GRID;
    let x1 = -1;
    let y1 = -1;
    let sum = 0;
    let cx = 0;
    let cy = 0;
    for (let gy = 0; gy < GRID; gy++) {
      const sy = Math.min(h - 1, Math.floor(((gy + 0.5) / GRID) * h));
      for (let gx = 0; gx < GRID; gx++) {
        const sx = Math.min(w - 1, Math.floor(((gx + 0.5) / GRID) * w));
        const v = smooth[sy * w + sx]!;
        g[gy * GRID + gx] = v;
        if (v > 0.5) {
          if (gx < x0) x0 = gx;
          if (gx > x1) x1 = gx;
          if (gy < y0) y0 = gy;
          if (gy > y1) y1 = gy;
          sum++;
          cx += gx;
          cy += gy;
        }
      }
    }
    this.coverage = sum / (GRID * GRID);
    // Ignore specks: at least ~1% of the frame must be person.
    if (sum < GRID * GRID * 0.01) {
      this.bbox = null;
      this.edgeCount = 0;
      return;
    }
    this.bbox = { x0: x0 / GRID, y0: y0 / GRID, x1: (x1 + 1) / GRID, y1: (y1 + 1) / GRID };
    this.centroid = { x: (cx / sum + 0.5) / GRID, y: (cy / sum + 0.5) / GRID };
    let e = 0;
    for (let gy = 1; gy < GRID - 1 && e < MAX_EDGES; gy++) {
      for (let gx = 1; gx < GRID - 1 && e < MAX_EDGES; gx++) {
        const i = gy * GRID + gx;
        if (g[i]! <= 0.5) continue;
        if (g[i - 1]! <= 0.5 || g[i + 1]! <= 0.5 || g[i - GRID]! <= 0.5 || g[i + GRID]! <= 0.5) {
          this.edges[e * 2] = (gx + 0.5) / GRID;
          this.edges[e * 2 + 1] = (gy + 0.5) / GRID;
          e++;
        }
      }
    }
    this.edgeCount = e;
  }

  /** Mean mask value (debug / tests). */
  mean(): number {
    let s = 0;
    for (let i = 0; i < this.grid.length; i++) s += this.grid[i]!;
    return s / this.grid.length;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
