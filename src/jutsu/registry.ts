import type * as THREE from 'three';
import type { Settings } from '../app/settings';
import type { AudioEngine, ShotName } from '../audio/AudioEngine';
import { FlashController, ShakeController } from '../fx/screenFx';
import { Smoke } from '../fx/Smoke';
import { GESTURE } from '../gestures/config';
import type { EngineJutsuId, GestureEvent, GestureFrame } from '../gestures/GestureEngine';
import type { BackgroundPlate } from '../render/BackgroundPlate';
import { GOLD_AURA, type AuraStyle, type LightDraw } from '../render/CompositePass';
import type { CoverMap } from '../render/coords';
import type { FrameHistory } from '../render/FrameHistory';
import type { PersonMask } from '../render/PersonMask';
import type { TierConfig } from '../render/quality';
import type { Renderer } from '../render/Renderer';
import type { Hud } from '../ui/hud';
import type { TitleOverlay } from '../ui/titleOverlay';
import type { TrackedHand } from '../gestures/types';
import { Amaterasu } from './Amaterasu';
import { ChakraMode } from './ChakraMode';
import { Chidori } from './Chidori';
import { ChidoriEiso } from './ChidoriEiso';
import type { FxContext, JutsuEffect } from './Jutsu';
import { CloneCombo } from './CloneCombo';
import { CloneLayer } from './KageBunshin';
import { Hachimon } from './Hachimon';
import { Katon } from './Katon';
import { Kirin } from './Kirin';
import { Kawarimi } from './Kawarimi';
import type { ScrollId, TitleId } from './meta';
import { Odama } from './Odama';
import { Kamui } from './Kamui';
import { Rasenshuriken } from './Rasenshuriken';
import { Sharingan } from './Sharingan';
import { ShinraTensei } from './ShinraTensei';
import { Susanoo } from './Susanoo';
import { Throw } from './Throw';

/** Live `prefers-reduced-motion` query: `matches` follows OS changes without a listener. */
const motionQuery: MediaQueryList | null = (() => {
  try {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
  } catch {
    return null;
  }
})();

export interface ManagerDeps {
  renderer: Renderer;
  history: FrameHistory;
  plate: BackgroundPlate;
  mask: PersonMask;
  audio: AudioEngine;
  titles: TitleOverlay;
  hud: Hud;
  settings: () => Readonly<Settings>;
  handsAt: (now: number, delayMs: number) => { left: TrackedHand | null; right: TrackedHand | null } | null;
  /** Called when Katon falls back to the hands because no face could be used. */
  onKatonNoFace: () => void;
}

/** Sound that marks the moment a jutsu starts. */
const STINGER: Partial<Record<EngineJutsuId, ShotName>> = {
  kageBunshin: 'stinger',
  taju: 'stinger',
  chidori: 'zap',
  eiso: 'zap',
  odama: 'stinger',
  kamui: 'whoosh',
  combo: 'chime',
};

/** Jutsu whose title appears on activation (Rasenshuriken waits for its formation, Katon for the fire). */
const TITLE_ON_ACTIVATE: ReadonlySet<EngineJutsuId> = new Set([
  'chidori',
  'eiso',
  'kageBunshin',
  'kawarimi',
  'odama',
  'chakra',
  'throw',
  'shinraTensei',
  'kamui',
  'amaterasu',
  'susanoo',
  'kirin',
  'hachimon',
  'combo',
]);

/**
 * Owns every jutsu effect and the shared helpers (smoke, flash, shake). Each
 * frame it builds the FxContext, updates the effects and forwards lights,
 * flash and shake to the renderer.
 */
export class JutsuManager {
  readonly smoke = new Smoke();
  readonly flash = new FlashController();
  readonly shake = new ShakeController();
  readonly clones: CloneLayer;
  readonly rasenshuriken: Rasenshuriken;
  private readonly effects: JutsuEffect[];
  private readonly lights: LightDraw[] = [];
  private readonly scene: THREE.Scene;
  private ctx: FxContext | null = null;
  private readonly start = performance.now();
  private nowMs = 0;
  private vibrationOn = true;
  private readonly requestTitle = (id: TitleId) => this.deps.titles.request(id, this.nowMs);
  private readonly doVibrate = (pattern: number | number[]) => {
    if (this.vibrationOn) this.deps.audio.vibrate(pattern);
  };
  private readonly handsAt = (delayMs: number) => this.deps.handsAt(this.nowMs, delayMs);
  private auraLevel = 0;
  private auraStyle: AuraStyle = GOLD_AURA;
  private readonly requestAura = (level: number, style: AuraStyle) => {
    if (level > this.auraLevel) {
      this.auraLevel = level;
      this.auraStyle = style;
    }
  };

  constructor(private readonly deps: ManagerDeps) {
    const r = deps.renderer;
    this.scene = r.scene;
    this.scene.add(this.smoke.mesh);
    this.rasenshuriken = new Rasenshuriken(this.scene);
    this.clones = new CloneLayer(deps.history, r.composite);
    this.effects = [
      this.clones,
      new Kawarimi(this.scene, deps.plate, r.composite, r.gl, deps.hud),
      this.rasenshuriken,
      new Throw(this.scene, this.rasenshuriken),
      new Chidori(this.scene),
      new ChidoriEiso(this.scene),
      new Odama(this.scene, r.composite),
      new CloneCombo(this.scene, this.clones),
      new Katon(this.scene, r.composite, () => deps.onKatonNoFace()),
      new ChakraMode(this.scene, r.composite, this.clones),
      new Sharingan(this.scene),
      new ShinraTensei(this.scene, r.composite),
      new Kamui(this.scene, r.composite),
      new Amaterasu(this.scene),
      new Susanoo(this.scene),
      new Kirin(this.scene),
      new Hachimon(this.scene),
    ];
  }

  onEvent(ev: GestureEvent, now: number): void {
    const audio = this.deps.audio;
    if (ev.type === 'activate') {
      const s = STINGER[ev.id];
      if (s) audio.play(s);
      if (TITLE_ON_ACTIVATE.has(ev.id)) this.deps.titles.request(ev.id as ScrollId, now);
    }
  }

  update(frame: GestureFrame, now: number, dt: number, map: CoverMap, tier: TierConfig): void {
    const r = this.deps.renderer;
    const settings = this.deps.settings();
    this.flash.reduce = settings.reduceFlash;
    // Reduced motion always tones the shake down, even with "reduce flashes" off.
    this.shake.reduce = settings.reduceFlash || (motionQuery?.matches ?? false);
    this.deps.titles.enabled = settings.showTitles;
    this.lights.length = 0;
    const chakra = frame.jutsu.chakra.phase === 'active';
    const ctx: FxContext = this.ctx ?? ({} as FxContext);
    ctx.now = now;
    ctx.dt = dt;
    ctx.time = (now - this.start) / 1000;
    ctx.frame = frame;
    ctx.scene = this.scene;
    ctx.W = r.width;
    ctx.H = r.height;
    ctx.map = map;
    ctx.mask = this.deps.mask;
    ctx.tier = tier;
    ctx.settings = settings;
    ctx.audio = this.deps.audio;
    ctx.lights = this.lights;
    ctx.flash = this.flash;
    ctx.shake = this.shake;
    ctx.smoke = this.smoke;
    ctx.buff = chakra ? GESTURE.CHAKRA.buffScale : 1;
    this.nowMs = now;
    this.vibrationOn = settings.vibration;
    ctx.title = this.requestTitle;
    ctx.vibrate = this.doVibrate;
    ctx.handsAt = this.handsAt;
    ctx.aura = this.requestAura;
    this.ctx = ctx;
    this.auraLevel = 0;

    for (const e of this.effects) e.update(ctx);
    r.composite.setAura(this.auraLevel, this.auraStyle);
    this.smoke.update(dt);
    // Keep running titles fresh so a jutsu held for a while does not re-announce itself.
    for (const id of [
      'rasenshuriken',
      'chidori',
      'eiso',
      'odama',
      'kageBunshin',
      'taju',
      'chakra',
      'kamui',
      'sharingan',
      'susanoo',
      'hachimon',
      'amaterasu',
    ] as const) {
      if (frame.jutsu[id].phase === 'active') this.deps.titles.touch(id, now);
    }
    this.deps.titles.update(now);

    r.composite.setLights(this.lights);
    r.composite.setFlash(this.flash.update(dt), this.flash.color);
    const sh = this.shake.update(dt);
    r.setShake(sh.x, sh.y);
  }

  reset(): void {
    for (const e of this.effects) e.reset?.();
    this.smoke.clear();
    this.deps.titles.clear();
    this.deps.audio.stopAll();
  }

  dispose(): void {
    for (const e of this.effects) e.dispose();
    this.smoke.dispose();
  }
}
