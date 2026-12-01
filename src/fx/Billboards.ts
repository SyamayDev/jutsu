import * as THREE from 'three';

/** glow/spark: additive soft dots · smoke: textured, normal blend · dark: soft dots, normal blend (dark smoke). */
export type Look = 'glow' | 'smoke' | 'spark' | 'dark';

const VERT = /* glsl */ `
attribute vec3 aOffset;
attribute float aSize;
attribute vec4 aColor;
attribute float aRot;
attribute float aStretch;
attribute vec2 aDir;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  vUv = uv;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(aOffset, 1.0);
  vec2 q = position.xy;
  // Optional streak along a screen direction (sparks / embers).
  if (aStretch > 1.0) {
    vec2 d = normalize(aDir + 1e-5);
    vec2 n = vec2(-d.y, d.x);
    q = d * q.y * aStretch + n * q.x;
  } else {
    float c = cos(aRot);
    float s = sin(aRot);
    q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  }
  mv.xy += q * aSize;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG_GLOW = /* glsl */ `
varying vec2 vUv;
varying vec4 vColor;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = exp(-d * d * 4.5) * (1.0 - smoothstep(0.85, 1.0, d));
  gl_FragColor = vec4(vColor.rgb * a * vColor.a, 1.0);
}
`;

const FRAG_DARK = /* glsl */ `
varying vec2 vUv;
varying vec4 vColor;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = exp(-d * d * 3.0) * (1.0 - smoothstep(0.8, 1.0, d));
  gl_FragColor = vec4(vColor.rgb, a * vColor.a);
}
`;

const FRAG_SMOKE = /* glsl */ `
uniform sampler2D tMap;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  vec4 t = texture2D(tMap, vUv);
  gl_FragColor = vec4(t.rgb * vColor.rgb, t.a * vColor.a);
}
`;

/**
 * Instanced camera-facing quads with per-instance position, size, colour,
 * rotation and optional streak. Capacity is fixed: no allocation per frame.
 * Callers fill `count` instances through the typed arrays, then call commit().
 */
export class Billboards {
  readonly mesh: THREE.Mesh;
  readonly capacity: number;
  readonly offset: Float32Array;
  readonly size: Float32Array;
  readonly color: Float32Array;
  readonly rot: Float32Array;
  readonly stretch: Float32Array;
  readonly dir: Float32Array;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly attrs: THREE.InstancedBufferAttribute[];
  readonly material: THREE.ShaderMaterial;

  constructor(capacity: number, look: Look, map: THREE.Texture | null = null) {
    this.capacity = capacity;
    const base = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.getAttribute('position'));
    this.geo.setAttribute('uv', base.getAttribute('uv'));
    this.offset = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.color = new Float32Array(capacity * 4);
    this.rot = new Float32Array(capacity);
    this.stretch = new Float32Array(capacity);
    this.dir = new Float32Array(capacity * 2);
    const mk = (arr: Float32Array, n: number, name: string) => {
      const a = new THREE.InstancedBufferAttribute(arr, n);
      a.setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, a);
      return a;
    };
    this.attrs = [
      mk(this.offset, 3, 'aOffset'),
      mk(this.size, 1, 'aSize'),
      mk(this.color, 4, 'aColor'),
      mk(this.rot, 1, 'aRot'),
      mk(this.stretch, 1, 'aStretch'),
      mk(this.dir, 2, 'aDir'),
    ];
    this.geo.instanceCount = 0;
    const normal = look === 'smoke' || look === 'dark';
    this.material = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: map } },
      vertexShader: VERT,
      fragmentShader: look === 'smoke' ? FRAG_SMOKE : look === 'dark' ? FRAG_DARK : FRAG_GLOW,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: normal ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    base.dispose();
  }

  set count(n: number) {
    this.geo.instanceCount = Math.min(this.capacity, n);
  }

  get count(): number {
    return this.geo.instanceCount;
  }

  /** Uploads the changed instance range. */
  commit(): void {
    const n = this.geo.instanceCount;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, Math.max(1, n) * a.itemSize);
      a.needsUpdate = true;
    }
    this.mesh.visible = n > 0;
  }

  dispose(): void {
    this.geo.dispose();
    this.material.dispose();
  }
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size0: number;
  size1: number;
  r: number;
  g: number;
  b: number;
  a: number;
  drag: number;
  gravity: number;
  rot: number;
  spin: number;
  /** >1 = streak along the velocity. */
  stretch: number;
  /** Alpha curve: 0 = linear fade, 1 = grow then fade (smoke). */
  curve: number;
}

/**
 * CPU-simulated particle system on top of Billboards (ring allocation, fixed
 * capacity, no garbage per frame). World units = CSS px at z = 0.
 */
export class ParticleSystem {
  readonly board: Billboards;
  private readonly pool: Particle[];
  private alive = 0;

  constructor(capacity: number, look: Look, map: THREE.Texture | null = null) {
    this.board = new Billboards(capacity, look, map);
    this.pool = Array.from({ length: capacity }, () => ({
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 1,
      size0: 1,
      size1: 1,
      r: 1,
      g: 1,
      b: 1,
      a: 1,
      drag: 0,
      gravity: 0,
      rot: 0,
      spin: 0,
      stretch: 0,
      curve: 0,
    }));
  }

  get mesh(): THREE.Mesh {
    return this.board.mesh;
  }

  get count(): number {
    return this.alive;
  }

  /** Spawns one particle (silently dropped when full); returns it for further tweaks. */
  spawn(init: Partial<Particle>): Particle | null {
    if (this.alive >= this.pool.length) return null;
    const p = this.pool[this.alive++]!;
    p.x = init.x ?? 0;
    p.y = init.y ?? 0;
    p.z = init.z ?? 0;
    p.vx = init.vx ?? 0;
    p.vy = init.vy ?? 0;
    p.vz = init.vz ?? 0;
    p.age = 0;
    p.life = init.life ?? 1;
    p.size0 = init.size0 ?? 10;
    p.size1 = init.size1 ?? p.size0;
    p.r = init.r ?? 1;
    p.g = init.g ?? 1;
    p.b = init.b ?? 1;
    p.a = init.a ?? 1;
    p.drag = init.drag ?? 0;
    p.gravity = init.gravity ?? 0;
    p.rot = init.rot ?? 0;
    p.spin = init.spin ?? 0;
    p.stretch = init.stretch ?? 0;
    p.curve = init.curve ?? 0;
    return p;
  }

  update(dt: number): void {
    const b = this.board;
    let w = 0;
    for (let i = 0; i < this.alive; i++) {
      const p = this.pool[i]!;
      p.age += dt;
      if (p.age >= p.life) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy = p.vy * k - p.gravity * dt;
      p.vz *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.spin * dt;
      // Compact alive particles to the front.
      if (w !== i) {
        const tmp = this.pool[w]!;
        this.pool[w] = p;
        this.pool[i] = tmp;
      }
      const t = p.age / p.life;
      const alpha = p.curve > 0 ? Math.min(1, t / 0.18) * (1 - Math.max(0, (t - 0.3) / 0.7)) : 1 - t;
      const sz = p.size0 + (p.size1 - p.size0) * (p.curve > 0 ? 1 - Math.pow(1 - t, 2) : t);
      b.offset[w * 3] = p.x;
      b.offset[w * 3 + 1] = p.y;
      b.offset[w * 3 + 2] = p.z;
      b.size[w] = sz;
      b.color[w * 4] = p.r;
      b.color[w * 4 + 1] = p.g;
      b.color[w * 4 + 2] = p.b;
      b.color[w * 4 + 3] = p.a * alpha;
      b.rot[w] = p.rot;
      b.stretch[w] = p.stretch;
      b.dir[w * 2] = p.vx;
      b.dir[w * 2 + 1] = p.vy;
      w++;
    }
    this.alive = w;
    b.count = w;
    b.commit();
  }

  clear(): void {
    this.alive = 0;
    this.board.count = 0;
    this.board.commit();
  }

  dispose(): void {
    this.board.dispose();
  }
}
