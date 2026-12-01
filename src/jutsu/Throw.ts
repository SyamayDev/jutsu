import * as THREE from 'three';
import { Billboards, ParticleSystem } from '../fx/Billboards';
import { BILLBOARD_VERT } from '../render/shaders/rasengan';
import { BLAST_FRAG } from '../render/shaders/blast';
import { smoothstep, toWorld, type FxContext, type JutsuEffect } from './Jutsu';
import { RasenshurikenRig, type Rasenshuriken } from './Rasenshuriken';

const FLIGHT = 0.6;
const EXPAND = 0.5;
const FADE = 1.2;
const BLUE = new THREE.Color(0.55, 0.82, 1.0);
const WHITE_BLUE = new THREE.Color(0.85, 0.94, 1.0);

/**
 * Throwing the Rasenshuriken: it spins faster and grows as it flies from the
 * hand toward the middle of the screen (toward the viewer) for 0.6 s, then
 * bursts into a wind dome with thousands of fine radial needles, a 0.4 s shake,
 * a flash (photosensitivity-limited) and lingering dust.
 */
export class Throw implements JutsuEffect {
  private readonly rig: RasenshurikenRig;
  private readonly dome: THREE.Mesh;
  private readonly domeMat: THREE.ShaderMaterial;
  private readonly needles: ParticleSystem;
  private readonly dust: ParticleSystem;
  private readonly glow: Billboards;
  private since = -1;
  private exploded = false;
  private readonly from = { x: 0, y: 0 };
  private fromR = 40;
  private readonly world = { x: 0, y: 0 };

  constructor(
    scene: THREE.Scene,
    private readonly rasen: Rasenshuriken,
  ) {
    this.rig = new RasenshurikenRig(160);
    this.domeMat = new THREE.ShaderMaterial({
      uniforms: { uR: { value: 0 }, uFade: { value: 0 }, uTime: { value: 0 } },
      vertexShader: BILLBOARD_VERT,
      fragmentShader: BLAST_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dome = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.domeMat);
    this.dome.renderOrder = 60;
    this.dome.visible = false;
    this.needles = new ParticleSystem(1600, 'spark');
    this.needles.mesh.renderOrder = 61;
    this.dust = new ParticleSystem(300, 'glow');
    this.dust.mesh.renderOrder = 59;
    this.glow = new Billboards(1, 'glow');
    this.glow.mesh.renderOrder = 58;
    scene.add(this.rig.group, this.dome, this.needles.mesh, this.dust.mesh, this.glow.mesh);
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.throw;
    if (j.phase === 'active' && this.since !== j.since) {
      this.since = j.since;
      this.exploded = false;
      const info = ctx.frame.throwInfo;
      const start = this.rasen.position;
      this.from.x = start.x || info?.origin.x || ctx.W / 2;
      this.from.y = start.y || info?.origin.y || ctx.H / 2;
      this.fromR = 0.55 * (info?.scale ?? 80) * ctx.buff;
      ctx.audio.play('whoosh');
    }
    const t = this.since >= 0 ? (ctx.now - this.since) / 1000 : 99;
    const live = j.phase === 'active' || j.phase === 'releasing';

    // Flight: toward the centre, growing as if coming at the viewer.
    if (live && t < FLIGHT) {
      const k = t / FLIGHT;
      const e = k * k * (3 - 2 * k);
      const x = this.from.x + (ctx.W / 2 - this.from.x) * e;
      const y = this.from.y + (ctx.H / 2 - this.from.y) * e;
      toWorld(ctx, x, y, this.world);
      const r = this.fromR * (1 + 2.6 * k * k);
      this.rig.update(ctx, this.world.x, this.world.y, r, 1, 2 + k * 6, null, 160 * ctx.tier.particles);
      ctx.lights.push({ x, y, radius: r * 6, intensity: 0.5, color: BLUE });
      ctx.audio.loop('rasengan', 1 - k * 0.5);
    } else {
      this.rig.hide();
    }

    if (live && t >= FLIGHT && !this.exploded) {
      this.exploded = true;
      this.burst(ctx);
    }

    // Dome expansion and fade.
    const bt = t - FLIGHT;
    if (live && bt >= 0 && bt < EXPAND + FADE) {
      const size = Math.hypot(ctx.W, ctx.H) * 1.25;
      this.dome.visible = true;
      this.dome.position.set(0, 0, 0);
      this.dome.scale.setScalar(size);
      const u = this.domeMat.uniforms;
      u.uR!.value = 0.08 + 0.95 * (1 - Math.pow(1 - Math.min(1, bt / EXPAND), 3));
      u.uFade!.value = bt < EXPAND ? 1 : 1 - smoothstep(0, FADE, bt - EXPAND);
      u.uTime!.value = ctx.time;
      const g = this.glow;
      g.offset[0] = 0;
      g.offset[1] = 0;
      g.offset[2] = 0;
      g.size[0] = size * 0.6 * Math.min(1, bt / EXPAND);
      g.color[0] = 0.5;
      g.color[1] = 0.7;
      g.color[2] = 1.0;
      g.color[3] = 0.28 * (u.uFade!.value as number);
      g.count = 1;
      g.commit();
      ctx.lights.push({
        x: ctx.W / 2,
        y: ctx.H / 2,
        radius: size * 0.6,
        intensity: 0.45 * (u.uFade!.value as number),
        color: WHITE_BLUE,
      });
    } else {
      this.dome.visible = false;
      this.glow.count = 0;
      this.glow.commit();
    }
    this.needles.update(ctx.dt);
    this.dust.update(ctx.dt);
  }

  private burst(ctx: FxContext): void {
    const n = Math.round(1500 * ctx.tier.particles);
    const s = Math.min(ctx.W, ctx.H);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = s * (1.6 + Math.random() * 3.2);
      const r0 = Math.random() * s * 0.05;
      this.needles.spawn({
        x: Math.cos(a) * r0,
        y: Math.sin(a) * r0,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        drag: 1.2,
        life: 0.45 + Math.random() * 0.55,
        size0: 1.4 + Math.random() * 1.6,
        size1: 0.6,
        r: 1.3,
        g: 1.55,
        b: 2.1,
        a: 0.9,
        stretch: 22 + Math.random() * 40,
      });
    }
    const d = Math.round(220 * ctx.tier.particles);
    for (let i = 0; i < d; i++) {
      const a = Math.random() * Math.PI * 2;
      const r0 = Math.random() * s * 0.45;
      this.dust.spawn({
        x: Math.cos(a) * r0,
        y: Math.sin(a) * r0,
        vx: Math.cos(a) * 60 + (Math.random() - 0.5) * 40,
        vy: Math.sin(a) * 60 + 20,
        drag: 0.8,
        life: 1.2 + Math.random() * 1.0,
        size0: s * 0.02,
        size1: s * 0.05,
        r: 0.45,
        g: 0.6,
        b: 0.85,
        a: 0.35,
      });
    }
    ctx.shake.trigger(Math.min(ctx.W, ctx.H) * 0.022, 0.4);
    ctx.flash.trigger(ctx.now, 0.5, 0xe6f4ff);
    ctx.audio.play('boom');
    ctx.audio.play('wind');
    ctx.vibrate([80, 40, 140]);
  }

  reset(): void {
    this.rig.hide();
    this.dome.visible = false;
    this.needles.clear();
    this.dust.clear();
  }

  dispose(): void {
    this.rig.dispose();
    this.domeMat.dispose();
    this.dome.geometry.dispose();
    this.needles.dispose();
    this.dust.dispose();
    this.glow.dispose();
  }
}
