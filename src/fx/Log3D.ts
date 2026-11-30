import * as THREE from 'three';
import { barkTexture, ringsTexture } from './proceduralTextures';

/**
 * The Kawarimi log: a slightly irregular cylinder with procedural bark and
 * growth rings, tilted ~20°. It drops from a little above its rest position,
 * bounces once and settles.
 */
export class Log3D {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.Mesh;
  private readonly bark: THREE.CanvasTexture;
  private readonly rings: THREE.CanvasTexture;
  private readonly materials: THREE.MeshLambertMaterial[];
  private readonly geo: THREE.CylinderGeometry;
  private t = 0;
  private restY = 0;
  private dropH = 0;
  visible = false;

  constructor() {
    this.bark = barkTexture();
    this.bark.repeat.set(2, 1);
    this.rings = ringsTexture();
    this.geo = new THREE.CylinderGeometry(1, 1.06, 1, 28, 6, false);
    // A little irregularity so it does not look machined.
    const pos = this.geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const k = 1 + Math.sin(y * 9 + pos.getX(i) * 3) * 0.025;
      if (Math.abs(y) < 0.499) {
        pos.setX(i, pos.getX(i) * k);
        pos.setZ(i, pos.getZ(i) * k);
      }
    }
    this.geo.computeVertexNormals();
    this.materials = [
      new THREE.MeshLambertMaterial({ map: this.bark }),
      new THREE.MeshLambertMaterial({ map: this.rings }),
      new THREE.MeshLambertMaterial({ map: this.rings }),
    ];
    this.mesh = new THREE.Mesh(this.geo, this.materials);
    this.group.add(this.mesh);
    this.group.visible = false;
    this.group.renderOrder = 20;
  }

  /**
   * Places the log at (x, y) world px with the given length and starts the drop.
   */
  appear(x: number, y: number, length: number): void {
    const radius = length * 0.13;
    this.mesh.scale.set(radius, length, radius);
    // Tilted ~20° in the screen plane and turned so a ring face is visible.
    this.mesh.rotation.set(0.38, 0.25, 0.35);
    this.restY = y;
    this.dropH = length * 0.35;
    this.group.position.set(x, y + this.dropH, 40);
    this.group.scale.setScalar(1);
    this.t = 0;
    this.visible = true;
    this.group.visible = true;
  }

  /** Shrinks away inside the smoke. */
  vanish(): void {
    this.visible = false;
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.t += dt;
    if (this.visible) {
      // Fall with gravity, one damped bounce, then rest.
      const T = 0.28;
      let y: number;
      if (this.t < T) {
        const k = this.t / T;
        y = this.restY + this.dropH * (1 - k * k);
      } else {
        const b = this.t - T;
        y =
          this.restY +
          this.dropH *
            0.12 *
            Math.max(0, Math.sin(Math.min(Math.PI, (b / 0.22) * Math.PI))) *
            Math.exp(-b * 4);
      }
      this.group.position.y = y;
    } else {
      const s = this.group.scale.x - dt * 6;
      if (s <= 0.02) {
        this.group.visible = false;
      } else {
        this.group.scale.setScalar(s);
      }
    }
  }

  dispose(): void {
    this.geo.dispose();
    for (const m of this.materials) m.dispose();
    this.bark.dispose();
    this.rings.dispose();
  }
}
