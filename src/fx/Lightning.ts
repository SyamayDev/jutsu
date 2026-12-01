import * as THREE from 'three';

const MAX_LEVEL = 6;
const MAX_POINTS = (1 << MAX_LEVEL) + 1;

const VERT = /* glsl */ `
attribute float aAcross;
attribute float aAlong;
attribute float aGlow;
varying float vAcross;
varying float vAlong;
varying float vGlow;
void main() {
  vAcross = aAcross;
  vAlong = aAlong;
  vGlow = aGlow;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform vec3 uCore;
uniform vec3 uGlow;
uniform float uIntensity;
uniform float uCoreW;
varying float vAcross;
varying float vAlong;
varying float vGlow;
void main() {
  float d = abs(vAcross);
  float core = 1.0 - smoothstep(uCoreW * 0.4, uCoreW, d);
  float glow = exp(-d * d * 7.0);
  // Fade the far end of each bolt.
  float tail = 1.0 - smoothstep(0.75, 1.0, vAlong);
  vec3 c = (uCore * core * 2.6 + uGlow * glow * 1.1) * tail * vGlow;
  gl_FragColor = vec4(c * uIntensity, 1.0);
}
`;

export interface Bolt {
  /** Polyline points (world px, z = 0 plane). */
  pts: Float32Array;
  count: number;
  /** Ribbon half-width in px. */
  width: number;
  /** Brightness of this bolt (branches are dimmer). */
  glow: number;
}

/**
 * Jagged lightning via midpoint displacement, drawn as camera-facing ribbons
 * (white core + blue-violet glow in one additive pass). Geometry buffers are
 * preallocated; bolts are regenerated in place.
 */
export class Lightning {
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos: Float32Array;
  private readonly across: Float32Array;
  private readonly along: Float32Array;
  private readonly glow: Float32Array;
  private readonly index: Uint32Array;
  readonly bolts: Bolt[] = [];
  private readonly material: THREE.ShaderMaterial;
  private readonly maxBolts: number;
  private used = 0;

  /** @param coreWidth fraction of the ribbon half-width that is white-hot core */
  constructor(
    maxBolts = 40,
    core = new THREE.Color(1, 1, 1),
    glowColor = new THREE.Color(0.55, 0.55, 1.4),
    coreWidth = 0.2,
  ) {
    this.maxBolts = maxBolts;
    const verts = maxBolts * MAX_POINTS * 2;
    this.pos = new Float32Array(verts * 3);
    this.across = new Float32Array(verts);
    this.along = new Float32Array(verts);
    this.glow = new Float32Array(verts);
    this.index = new Uint32Array(maxBolts * (MAX_POINTS - 1) * 6);
    for (let b = 0; b < maxBolts; b++) {
      this.bolts.push({ pts: new Float32Array(MAX_POINTS * 2), count: 0, width: 4, glow: 1 });
    }
    this.geo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute(
      'aAcross',
      new THREE.BufferAttribute(this.across, 1).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute(
      'aAlong',
      new THREE.BufferAttribute(this.along, 1).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute('aGlow', new THREE.BufferAttribute(this.glow, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(new THREE.BufferAttribute(this.index, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uCore: { value: core },
        uGlow: { value: glowColor },
        uIntensity: { value: 1 },
        uCoreW: { value: coreWidth },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 40;
  }

  set intensity(v: number) {
    this.material.uniforms.uIntensity!.value = v;
  }

  /** Starts a new set of bolts. */
  begin(): void {
    this.used = 0;
  }

  /**
   * Adds a bolt from (x0,y0) to (x1,y1) with midpoint displacement.
   * @param rough displacement as a fraction of the segment length
   * @param branch probability of a branch at each subdivision (0.3 per spec)
   */
  add(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    width: number,
    opts: { levels?: number; rough?: number; branch?: number; glow?: number } = {},
  ): void {
    if (this.used >= this.maxBolts) return;
    const levels = Math.min(MAX_LEVEL, opts.levels ?? 5);
    const n = (1 << levels) + 1;
    const bolt = this.bolts[this.used++]!;
    bolt.count = n;
    bolt.width = width;
    bolt.glow = opts.glow ?? 1;
    const p = bolt.pts;
    p[0] = x0;
    p[1] = y0;
    p[(n - 1) * 2] = x1;
    p[(n - 1) * 2 + 1] = y1;
    const rough = opts.rough ?? 0.22;
    const branch = opts.branch ?? 0;
    for (let step = n - 1; step > 1; step >>= 1) {
      const half = step >> 1;
      for (let i = 0; i + step < n; i += step) {
        const ax = p[i * 2]!;
        const ay = p[i * 2 + 1]!;
        const bx = p[(i + step) * 2]!;
        const by = p[(i + step) * 2 + 1]!;
        const dx = bx - ax;
        const dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        const off = (Math.random() * 2 - 1) * len * rough;
        const mx = (ax + bx) / 2 + (-dy / len) * off;
        const my = (ay + by) / 2 + (dx / len) * off;
        p[(i + half) * 2] = mx;
        p[(i + half) * 2 + 1] = my;
        if (branch > 0 && step >= 8 && Math.random() < branch && this.used < this.maxBolts) {
          const ang = Math.atan2(dy, dx) + (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.6);
          const bl = len * (0.35 + Math.random() * 0.4);
          this.add(mx, my, mx + Math.cos(ang) * bl, my + Math.sin(ang) * bl, width * 0.55, {
            levels: Math.max(2, levels - 2),
            rough,
            branch: 0,
            glow: bolt.glow * 0.6,
          });
        }
      }
    }
  }

  /** Builds the ribbon geometry for all bolts added since begin(). */
  commit(): void {
    let v = 0;
    let idx = 0;
    for (let b = 0; b < this.used; b++) {
      const bolt = this.bolts[b]!;
      const p = bolt.pts;
      const n = bolt.count;
      const start = v;
      for (let i = 0; i < n; i++) {
        const ia = Math.max(0, i - 1);
        const ib = Math.min(n - 1, i + 1);
        let dx = p[ib * 2]! - p[ia * 2]!;
        let dy = p[ib * 2 + 1]! - p[ia * 2 + 1]!;
        const l = Math.hypot(dx, dy) || 1;
        dx /= l;
        dy /= l;
        const t = i / (n - 1);
        const w = bolt.width * (1 - t * 0.55);
        for (let s = -1; s <= 1; s += 2) {
          this.pos[v * 3] = p[i * 2]! + -dy * w * s;
          this.pos[v * 3 + 1] = p[i * 2 + 1]! + dx * w * s;
          this.pos[v * 3 + 2] = 1;
          this.across[v] = s;
          this.along[v] = t;
          this.glow[v] = bolt.glow;
          v++;
        }
      }
      for (let i = 0; i < n - 1; i++) {
        const a = start + i * 2;
        this.index[idx++] = a;
        this.index[idx++] = a + 1;
        this.index[idx++] = a + 2;
        this.index[idx++] = a + 1;
        this.index[idx++] = a + 3;
        this.index[idx++] = a + 2;
      }
    }
    const g = this.geo;
    for (const name of ['position', 'aAcross', 'aAlong', 'aGlow'] as const) {
      const a = g.getAttribute(name) as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, Math.max(1, v) * a.itemSize);
      a.needsUpdate = true;
    }
    const ia = g.index!;
    ia.clearUpdateRanges();
    ia.addUpdateRange(0, Math.max(1, idx));
    ia.needsUpdate = true;
    g.setDrawRange(0, idx);
    this.mesh.visible = idx > 0;
  }

  clear(): void {
    this.used = 0;
    this.geo.setDrawRange(0, 0);
    this.mesh.visible = false;
  }

  dispose(): void {
    this.geo.dispose();
    this.material.dispose();
  }
}
