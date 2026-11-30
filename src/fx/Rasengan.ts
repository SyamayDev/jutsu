import * as THREE from 'three';
import { BILLBOARD_VERT, RASENGAN_FRAG } from '../render/shaders/rasengan';
import { Billboards } from './Billboards';

const TRAIL = 4;
/** Sphere radius in quad units (see RASENGAN_FRAG: 0.42 of the half-size). */
const SPHERE_IN_QUAD = 0.21;

/**
 * A Rasengan: shader core on a camera-facing quad plus chakra wisps orbiting
 * on random tilted orbits with short trails. Reused by Rasenshuriken, Ōdama
 * and the clones' copies.
 */
export class RasenganBall {
  readonly group = new THREE.Group();
  private readonly core: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private readonly wisps: Billboards;
  private readonly defs: Float32Array;
  private readonly n: number;
  private static geo: THREE.PlaneGeometry | null = null;
  private static users = 0;

  constructor(maxWisps: number, color = new THREE.Color(0.42, 0.8, 1.6)) {
    RasenganBall.geo ??= new THREE.PlaneGeometry(1, 1);
    RasenganBall.users++;
    this.n = maxWisps;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1 },
        uForm: { value: 1 },
        uColor: { value: color },
        uWild: { value: 0 },
      },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: RASENGAN_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.core = new THREE.Mesh(RasenganBall.geo, this.mat);
    this.core.renderOrder = 52;
    this.wisps = new Billboards(maxWisps * TRAIL, 'glow');
    this.wisps.mesh.renderOrder = 53;
    this.group.add(this.core, this.wisps.mesh);
    this.group.visible = false;
    // Per wisp: radius factor, angular speed, phase, then two orbit basis vectors (u, v).
    this.defs = new Float32Array(maxWisps * 9);
    const tmp = new THREE.Vector3();
    const u = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i < maxWisps; i++) {
      tmp.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      u.set(1, 0, 0);
      if (Math.abs(tmp.x) > 0.9) u.set(0, 1, 0);
      u.cross(tmp).normalize();
      v.copy(tmp).cross(u).normalize();
      const o = i * 9;
      this.defs[o] = 1.05 + Math.random() * 0.7;
      this.defs[o + 1] = (9 + Math.random() * 10) * (Math.random() < 0.8 ? 1 : -1);
      this.defs[o + 2] = Math.random() * Math.PI * 2;
      this.defs[o + 3] = u.x;
      this.defs[o + 4] = u.y;
      this.defs[o + 5] = u.z;
      this.defs[o + 6] = v.x;
      this.defs[o + 7] = v.y;
      this.defs[o + 8] = v.z;
    }
  }

  /**
   * @param r sphere radius in px; `count` visible wisps (quality scaled).
   * @param form 0..1 formation (white core brightness)
   */
  update(
    time: number,
    x: number,
    y: number,
    z: number,
    r: number,
    intensity: number,
    form: number,
    count: number,
    wild = 0,
  ): void {
    const visible = intensity > 0.002 && r > 0.5;
    this.group.visible = visible;
    if (!visible) return;
    this.group.position.set(x, y, z);
    this.core.scale.setScalar(r / SPHERE_IN_QUAD);
    const u = this.mat.uniforms;
    u.uTime!.value = time;
    u.uIntensity!.value = intensity;
    u.uForm!.value = form;
    u.uWild!.value = wild;
    const b = this.wisps;
    const m = Math.min(this.n, Math.max(0, Math.round(count)));
    let w = 0;
    const d = this.defs;
    const spread = 1 + wild * 0.5;
    for (let i = 0; i < m; i++) {
      const o = i * 9;
      const rad = d[o]! * r * spread * (0.6 + 0.4 * form);
      for (let k = 0; k < TRAIL; k++) {
        const th = d[o + 2]! + time * d[o + 1]! - k * 0.12 * Math.sign(d[o + 1]!);
        const c = Math.cos(th) * rad;
        const s = Math.sin(th) * rad;
        b.offset[w * 3] = d[o + 3]! * c + d[o + 6]! * s;
        b.offset[w * 3 + 1] = d[o + 4]! * c + d[o + 7]! * s;
        b.offset[w * 3 + 2] = d[o + 5]! * c + d[o + 8]! * s;
        b.size[w] = r * (0.16 - k * 0.03) * (1 + wild * 0.3);
        const a = intensity * (1 - k / TRAIL) * 0.6;
        b.color[w * 4] = 0.55;
        b.color[w * 4 + 1] = 1.0;
        b.color[w * 4 + 2] = 1.6;
        b.color[w * 4 + 3] = a;
        b.rot[w] = 0;
        b.stretch[w] = 0;
        w++;
      }
    }
    b.count = w;
    b.commit();
  }

  hide(): void {
    this.group.visible = false;
  }

  dispose(): void {
    this.mat.dispose();
    this.wisps.dispose();
    RasenganBall.users--;
    if (RasenganBall.users === 0) {
      RasenganBall.geo?.dispose();
      RasenganBall.geo = null;
    }
  }
}
