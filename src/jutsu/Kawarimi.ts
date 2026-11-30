import type * as THREE from 'three';
import { Log3D } from '../fx/Log3D';
import type { BackgroundPlate } from '../render/BackgroundPlate';
import type { CompositePass } from '../render/CompositePass';
import type { Hud } from '../ui/hud';
import { toWorld, type FxContext, type JutsuEffect } from './Jutsu';
import { personRect, type PersonRect } from './KageBunshin';

type Stage = 'idle' | 'hiding' | 'hidden' | 'revealing';

const SWAP_DELAY_MS = 150;

/**
 * Ram seal: a big puff of smoke covers the user; 150 ms later they are
 * replaced by the learned background plate and a 3D log drops in their place.
 * A subtle countdown ring runs while they are gone; then smoke, the log
 * vanishes and the user is back.
 */
export class Kawarimi implements JutsuEffect {
  private readonly log = new Log3D();
  private stage: Stage = 'idle';
  private t0 = 0;
  private amount = 0;
  private target = 0;
  private activeSince = -1;
  private thudAt = -1;
  private readonly rect: PersonRect = { cx: 0, cy: 0, w: 0, h: 0, found: false };
  private readonly logScreen = { x: 0, y: 0 };
  private logLength = 0;
  private readonly world = { x: 0, y: 0 };

  constructor(
    scene: THREE.Scene,
    private readonly plate: BackgroundPlate,
    private readonly composite: CompositePass,
    private readonly gl: THREE.WebGLRenderer,
    private readonly hud: Hud,
  ) {
    scene.add(this.log.group);
  }

  get hidden(): boolean {
    return this.amount > 0.5;
  }

  update(ctx: FxContext): void {
    const j = ctx.frame.jutsu.kawarimi;
    const now = ctx.now;
    if (j.phase === 'active' && this.activeSince !== j.since) {
      this.activeSince = j.since;
      this.stage = 'hiding';
      this.t0 = now;
      personRect(ctx, this.rect);
      toWorld(ctx, this.rect.cx, this.rect.cy, this.world);
      ctx.smoke.puff(
        this.world.x,
        this.world.y,
        Math.max(this.rect.w * 0.6, this.rect.h * 0.34),
        Math.round(40 + 20 * ctx.tier.particles),
        {
          up: 40,
        },
      );
      ctx.audio.play('bigPoof');
      ctx.vibrate([30, 40, 70]);
    }
    if (this.stage === 'hiding' && now - this.t0 >= SWAP_DELAY_MS) {
      this.stage = 'hidden';
      this.target = 1;
      // The log lands around the torso.
      this.logScreen.x = this.rect.cx;
      this.logScreen.y = this.rect.cy + this.rect.h * 0.08;
      toWorld(ctx, this.logScreen.x, this.logScreen.y, this.world);
      this.logLength = Math.min(this.rect.h * 0.62, ctx.H * 0.62);
      this.log.appear(this.world.x, this.world.y, this.logLength);
      this.thudAt = now + 280;
    }
    if (this.thudAt > 0 && now >= this.thudAt) {
      this.thudAt = -1;
      ctx.audio.play('thud');
    }
    if (this.stage === 'hidden' && j.phase !== 'active') {
      this.stage = 'revealing';
      this.t0 = now;
      toWorld(ctx, this.logScreen.x, this.logScreen.y, this.world);
      ctx.smoke.puff(
        this.world.x,
        this.world.y,
        Math.max(70, this.rect.w * 0.45),
        Math.round(30 + 16 * ctx.tier.particles),
      );
      ctx.audio.play('poof');
      this.log.vanish();
    }
    if (this.stage === 'revealing' && now - this.t0 >= SWAP_DELAY_MS) {
      this.target = 0;
      if (this.amount < 0.01) this.stage = 'idle';
    }

    this.amount += (this.target - this.amount) * (1 - Math.exp(-ctx.dt * 22));
    if (this.target === 0 && this.amount < 0.002) this.amount = 0;
    this.composite.setKawarimi(this.amount, this.amount > 0 ? this.plate.filled(this.gl) : null);
    this.log.update(ctx.dt);

    if (this.stage === 'hidden' && j.phase === 'active') {
      const left = 1 - (now - j.since) / (ctx.settings.kawarimiSec * 1000);
      this.hud.setCountdown(
        { x: this.logScreen.x + this.logLength * 0.32, y: this.logScreen.y - this.logLength * 0.42 },
        Math.max(0, left),
      );
    } else {
      this.hud.setCountdown(null, 0);
    }
  }

  reset(): void {
    this.stage = 'idle';
    this.amount = 0;
    this.target = 0;
    this.log.vanish();
    this.composite.setKawarimi(0, null);
    this.hud.setCountdown(null, 0);
  }

  dispose(): void {
    this.reset();
    this.log.dispose();
  }
}
