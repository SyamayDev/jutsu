import * as THREE from 'three';
import { ParticleSystem } from '../fx/Billboards';
import { RasenganBall } from '../fx/Rasengan';
import { BILLBOARD_VERT, BLADES_FRAG, RING_FRAG } from '../render/shaders/rasengan';
import type { TrackedHand } from '../gestures/types';
import {
  anchorOf,
  followNormal,
  presence,
  smoothstep,
  toWorld,
  type FxContext,
  type JutsuEffect,
} from './Jutsu';

const FORM_CORE = 0.35;
const FORM_DONE = 0.8;
/** The ball rests this many radii out of the palm (along the palm normal). */
export const RASEN_LIFT = 1.0;
const SPIN_HZ = 12;
const BLUE = new THREE.Color(0.36, 0.78, 1.0);
const GOLD = new THREE.Color(1.6, 1.15, 0.35);

/** Everything needed to draw one Rasenshuriken (the user's, or a clone's copy). */
export class RasenshurikenRig {
  readonly group = new THREE.Group();
  readonly ball: RasenganBall;
  private readonly blades: THREE.Mesh;
  private readonly bladeMat: THREE.ShaderMaterial;
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.ShaderMaterial;
  private readonly quat = new THREE.Quaternion();
  private readonly target = new THREE.Quaternion();
  private readonly n3 = new THREE.Vector3();
  private readonly z = new THREE.Vector3(0, 0, 1);
  private ringT = -1;
  private spin = 0;

  constructor(maxWisps: number) {
    this.ball = new RasenganBall(maxWisps);
    const geo = new THREE.PlaneGeometry(1, 1);
    this.bladeMat = new THREE.ShaderMaterial({
      uniforms: {
        uRot: { value: 0 },
        uGrow: { value: 0 },
        uIntensity: { value: 1 },
        uCoreR: { value: 1 / 2.6 },
        uTime: { value: 0 },
      },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: BLADES_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.blades = new THREE.Mesh(geo, this.bladeMat);
    this.blades.renderOrder = 51;
    this.ringMat = new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 }, uColor: { value: new THREE.Color(0.8, 1.2, 1.8) } },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: RING_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ring = new THREE.Mesh(geo, this.ringMat);
    this.ring.renderOrder = 54;
    this.ring.visible = false;
    this.group.add(this.blades, this.ball.group, this.ring);
    this.group.visible = false;
  }

  /** Starts the "formation complete" ring wave. */
  pulse(): void {
    this.ringT = 0;
  }

  /**
   * @param formT seconds since the jutsu became active (formation timeline)
   * @param normal palm normal in display axes (x right, y down, z away)
   */
  update(
    ctx: FxContext,
    x: number,
    y: number,
    r: number,
    intensity: number,
    formT: number,
    normal: { x: number; y: number; z: number } | null,
    wisps: number,
  ): void {
    const on = intensity > 0.002;
    this.group.visible = on;
    if (!on) {
      this.ball.hide();
      return;
    }
    const coreK = smoothstep(0, FORM_CORE, formT);
    const grow = smoothstep(FORM_CORE, FORM_DONE, formT);
    // easeOutBack for a little "pop" when the core forms.
    const pop = coreK < 1 ? 1 + 2.2 * Math.pow(coreK - 1, 3) + 1.2 * Math.pow(coreK - 1, 2) : 1;
    this.ball.update(
      ctx.time,
      x,
      y,
      0,
      r * Math.max(0.05, pop),
      intensity,
      coreK,
      wisps * (0.3 + 0.7 * coreK),
    );

    // Tilt: the blade disc follows the palm normal (slerped).
    if (normal) {
      this.n3.set(normal.x, -normal.y, -normal.z).normalize();
      // Keep the disc facing the viewer side (a hand turned away still shows the shuriken).
      if (this.n3.z < 0) this.n3.negate();
      this.target.setFromUnitVectors(this.z, this.n3);
      this.quat.slerp(this.target, 1 - Math.exp(-ctx.dt * 12));
    }
    this.spin += ctx.dt * SPIN_HZ * Math.PI * 2;
    this.blades.position.set(x, y, 0);
    this.blades.quaternion.copy(this.quat);
    const R = r * 2.6;
    this.blades.scale.setScalar(R * 2);
    this.blades.visible = grow > 0.001;
    const bu = this.bladeMat.uniforms;
    bu.uRot!.value = this.spin;
    bu.uGrow!.value = grow;
    bu.uIntensity!.value = intensity;
    bu.uTime!.value = ctx.time;

    if (this.ringT >= 0) {
      this.ringT += ctx.dt;
      const p = Math.min(1, this.ringT / 0.5);
      this.ring.visible = p < 1;
      this.ring.position.set(x, y, 0);
      this.ring.scale.setScalar(R * (1.2 + p * 1.6) * 2);
      this.ringMat.uniforms.uProgress!.value = p;
      if (p >= 1) this.ringT = -1;
    } else {
      this.ring.visible = false;
    }
  }

  hide(): void {
    this.group.visible = false;
    this.ball.hide();
  }

  dispose(): void {
    this.ball.dispose();
    this.bladeMat.dispose();
    this.ringMat.dispose();
    this.blades.geometry.dispose();
  }
}

/**
 * Right open palm: particles gather into a Rasengan (0–0.35 s), four wind
 * blades unfold (0.35–0.8 s), a ring pulses and the title shows. The blade
 * plane tilts with the palm. Blue light spills onto the video around the hand.
 */
export class Rasenshuriken implements JutsuEffect {
  private readonly rig: RasenshurikenRig;
  private readonly gather: ParticleSystem;
  private readonly gold: ParticleSystem;
  private readonly pos = { x: 0, y: 0 };
  private readonly world = { x: 0, y: 0 };
  private readonly normal = { x: 0, y: 0 };
  private formed = false;
  private lastHand: TrackedHand | null = null;
  private activeSince = -1;

  constructor(scene: THREE.Scene, maxWisps = 240) {
    this.rig = new RasenshurikenRig(maxWisps);
    this.gather = new ParticleSystem(220, 'glow');
    this.gather.mesh.renderOrder = 55;
    this.gold = new ParticleSystem(160, 'glow');
    this.gold.mesh.renderOrder = 56;
    scene.add(this.rig.group, this.gather.mesh, this.gold.mesh);
  }

  /** Where the Rasenshuriken currently is (the throw starts from here). */
  get position(): { x: number; y: number } {
    return this.pos;
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.rasenshuriken;
    const hand = ctx.frame.right ?? this.lastHand;
    if (ctx.frame.right) this.lastHand = ctx.frame.right;
    const vis = presence(j, ctx.now, 0.06, 0.32);
    if (j.phase === 'active' && this.activeSince !== j.since) {
      this.activeSince = j.since;
      this.formed = false;
    }
    if (vis <= 0.002 || !hand) {
      this.rig.hide();
      ctx.audio.loop('rasengan', 0);
      this.gather.update(ctx.dt);
      this.gold.update(ctx.dt);
      return;
    }
    const r = 0.55 * hand.scale * ctx.buff;
    followNormal(this.normal, hand, ctx.dt);
    anchorOf(hand, ctx.now, this.pos, r * RASEN_LIFT, this.normal);
    const formT = j.phase === 'active' ? (ctx.now - j.since) / 1000 : 1;
    toWorld(ctx, this.pos.x, this.pos.y, this.world);

    // 0–0.35 s: chakra particles rush into the palm.
    if (j.phase === 'active' && formT < FORM_CORE) {
      const n = Math.ceil(ctx.tier.particles * 6);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = r * (2.6 + Math.random() * 1.6);
        const life = 0.22 + Math.random() * 0.12;
        this.gather.spawn({
          x: this.world.x + Math.cos(a) * d,
          y: this.world.y + Math.sin(a) * d,
          vx: (-Math.cos(a) * d) / life,
          vy: (-Math.sin(a) * d) / life,
          life,
          size0: r * 0.22,
          size1: r * 0.05,
          r: 0.7,
          g: 1.2,
          b: 1.9,
          a: 0.9,
          stretch: 2.5,
        });
      }
    }
    if (j.phase === 'active' && !this.formed && formT >= FORM_DONE) {
      this.formed = true;
      this.rig.pulse();
      ctx.title('rasenshuriken');
      ctx.audio.play('chime');
    }
    if (ctx.buff > 1 && Math.random() < ctx.tier.particles * 0.8) {
      const a = Math.random() * Math.PI * 2;
      this.gold.spawn({
        x: this.world.x + Math.cos(a) * r * 1.4,
        y: this.world.y + Math.sin(a) * r * 1.4,
        vx: Math.cos(a) * r * 1.5,
        vy: Math.sin(a) * r * 1.5 + r,
        life: 0.5,
        size0: r * 0.25,
        size1: 0,
        r: GOLD.r,
        g: GOLD.g,
        b: GOLD.b,
        a: 0.9,
      });
    }
    this.rig.update(
      ctx,
      this.world.x,
      this.world.y,
      r,
      vis,
      formT,
      hand.palmNormal,
      110 * ctx.tier.particles,
    );
    this.gather.update(ctx.dt);
    this.gold.update(ctx.dt);
    ctx.lights.push({ x: this.pos.x, y: this.pos.y, radius: r * 4.8, intensity: 0.32 * vis, color: BLUE });
    ctx.audio.loop('rasengan', vis * (0.6 + 0.4 * smoothstep(FORM_CORE, FORM_DONE, formT)));
  }

  reset(): void {
    this.rig.hide();
    this.gather.clear();
    this.gold.clear();
  }

  dispose(): void {
    this.rig.dispose();
    this.gather.dispose();
    this.gold.dispose();
  }
}
