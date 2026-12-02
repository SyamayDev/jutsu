import * as THREE from 'three';
import { EYE_FRAG } from '../render/shaders/eyes';
import { BILLBOARD_VERT, RING_FRAG } from '../render/shaders/rasengan';
import { presence, toWorld, type FxContext, type JutsuEffect } from './Jutsu';

const RED = new THREE.Color(1.0, 0.12, 0.1);
const VIOLET = new THREE.Color(0.7, 0.55, 1.0);
/** The drawn iris is slightly larger than the measured one so the pattern reads at webcam size. */
const IRIS_BOOST = 1.18;
const RING_S = 0.5;

interface Eye {
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  pos: { x: number; y: number };
  seen: boolean;
}

/**
 * Sharingan / Mangekyō Sharingan: the irises turn red with three spinning
 * tomoe (or the Mangekyō pinwheel), with a red glint and glow. They follow the
 * tracked irises (smoothed) and fade when the face leaves the view. Awakening
 * sends a red ring wave from each eye. During Shinra Tensei (without the
 * Sharingan) the same eyes show the Rinnegan.
 */
export class Sharingan implements JutsuEffect {
  private readonly mat: THREE.ShaderMaterial;
  private readonly ringMat: THREE.ShaderMaterial;
  private readonly eyes: Eye[];
  private readonly world = { x: 0, y: 0 };
  private irisR = 6;
  private faceAlpha = 0;
  private ringT = -1;
  private shownSince = -1;
  private shownSub = '';
  private rinneSince = -1;

  constructor(scene: THREE.Scene) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uMode: { value: 0 } },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: EYE_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.ringMat = new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 }, uColor: { value: RED.clone() } },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const geo = new THREE.PlaneGeometry(1, 1);
    this.eyes = [0, 1].map(() => {
      const mesh = new THREE.Mesh(geo, this.mat);
      mesh.renderOrder = 70;
      mesh.visible = false;
      const ring = new THREE.Mesh(geo, this.ringMat);
      ring.renderOrder = 69;
      ring.visible = false;
      scene.add(mesh, ring);
      return { mesh, ring, pos: { x: 0, y: 0 }, seen: false };
    });
  }

  update(ctx: FxContext): void {
    const sh = ctx.frame.jutsu.sharingan;
    const st = ctx.frame.jutsu.shinraTensei;
    const rinnegan = sh.phase !== 'active' && sh.phase !== 'releasing';
    const j = rinnegan ? st : sh;
    const vis = rinnegan ? presence(st, ctx.now, 0.2, 0.7) : presence(sh, ctx.now, 0.25, 0.6);
    if (rinnegan && st.phase === 'active' && st.since !== this.rinneSince) {
      this.rinneSince = st.since;
      this.ringT = 0;
      this.ringMat.uniforms.uColor!.value.copy(VIOLET);
    }
    const face = ctx.frame.face;
    const eyes = face.present ? face.eyes : null;
    // Follow the face; fade out while it is out of view.
    this.faceAlpha += ((eyes ? 1 : 0) - this.faceAlpha) * (1 - Math.exp(-ctx.dt * 8));
    if (!rinnegan && j.phase === 'active' && (j.since !== this.shownSince || j.sub !== this.shownSub)) {
      this.shownSince = j.since;
      this.shownSub = j.sub;
      this.ringT = 0;
      this.ringMat.uniforms.uColor!.value.copy(RED);
      ctx.title(j.sub === 'mangekyo' ? 'mangekyo' : 'sharingan');
      ctx.audio.play('sharingan');
      ctx.vibrate(40);
    }
    if (vis <= 0.002) {
      for (const e of this.eyes) {
        e.mesh.visible = false;
        e.ring.visible = false;
        e.seen = false;
      }
      this.ringT = -1;
      return;
    }
    if (eyes) {
      if (face.irisR && face.irisR > 0)
        this.irisR += (face.irisR - this.irisR) * (1 - Math.exp(-ctx.dt * 10));
      const k = 1 - Math.exp(-ctx.dt * 28);
      eyes.forEach((p, i) => {
        const e = this.eyes[i]!;
        if (!e.seen) {
          e.pos.x = p.x;
          e.pos.y = p.y;
          e.seen = true;
        } else {
          e.pos.x += (p.x - e.pos.x) * k;
          e.pos.y += (p.y - e.pos.y) * k;
        }
      });
    }
    const alpha = vis * this.faceAlpha;
    const u = this.mat.uniforms;
    u.uTime!.value = ctx.time;
    u.uAlpha!.value = alpha;
    u.uMode!.value = rinnegan ? 2 : j.sub === 'mangekyo' ? 1 : 0;
    const size = this.irisR * IRIS_BOOST * 2.5;
    if (this.ringT >= 0) this.ringT += ctx.dt;
    const ringP = this.ringT >= 0 ? Math.min(1, this.ringT / RING_S) : 1;
    this.ringMat.uniforms.uProgress!.value = ringP;
    for (const e of this.eyes) {
      e.mesh.visible = e.seen && alpha > 0.002;
      e.ring.visible = e.mesh.visible && ringP < 1;
      if (!e.mesh.visible) continue;
      toWorld(ctx, e.pos.x, e.pos.y, this.world);
      e.mesh.position.set(this.world.x, this.world.y, 8);
      e.mesh.scale.setScalar(size);
      e.ring.position.set(this.world.x, this.world.y, 7);
      e.ring.scale.setScalar(this.irisR * (2 + ringP * 14));
      ctx.lights.push({
        x: e.pos.x,
        y: e.pos.y,
        radius: this.irisR * 7,
        intensity: 0.22 * alpha,
        color: rinnegan ? VIOLET : RED,
      });
    }
  }

  reset(): void {
    for (const e of this.eyes) {
      e.mesh.visible = false;
      e.ring.visible = false;
      e.seen = false;
    }
    this.ringT = -1;
  }

  dispose(): void {
    this.mat.dispose();
    this.ringMat.dispose();
    this.eyes[0]!.mesh.geometry.dispose();
  }
}
