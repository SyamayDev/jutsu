import * as THREE from 'three';
import { Camera } from '../camera/Camera';
import { DebugPanel, type DebugSection } from '../dev/DebugPanel';
import { SCENARIOS } from '../dev/jutsuScenarios';
import { ScenarioPlayer } from '../dev/scenarios';
import { MASK_H, MASK_W, SCENE_H, SCENE_W, SynthScene } from '../dev/synthScene';
import type { HandObservation, RawHand } from '../gestures/types';
import type { HandSource } from '../input/HandSource';
import { MediaPipeSource } from '../input/MediaPipeSource';
import { HandNormalizer } from '../input/normalize';
import { SyntheticSource } from '../input/SyntheticSource';
import { BackgroundPlate } from '../render/BackgroundPlate';
import { type CoverMap, coverMap } from '../render/coords';
import { FrameHistory } from '../render/FrameHistory';
import { PersonMask } from '../render/PersonMask';
import { AutoQuality, TIERS, type Tier, detectDevice, initialTier } from '../render/quality';
import { Renderer, webgl2Available } from '../render/Renderer';
import { SkeletonOverlay } from '../ui/skeleton';
import type { LoadStage } from '../ui/startScreen';
import type { Toaster } from '../ui/toast';
import { AppError, type ErrorKind } from '../ui/errors';
import { HandTracker } from '../vision/HandTracker';
import { loadVisionAssets, type VisionAssets } from '../vision/modelLoader';
import { Segmenter } from '../vision/Segmenter';
import { env } from './env';
import { log } from './logger';
import type { Settings, SettingsStore } from './settings';

export interface EngineOptions {
  stage: HTMLElement;
  settings: SettingsStore;
  toaster: Toaster;
  onFatal: (kind: ErrorKind, err: unknown) => void;
}

export type StartProgress = (stage: LoadStage, fraction: number | null) => void;

/** Rolling counters for the debug HUD and auto quality. */
class Rate {
  private count = 0;
  private acc = 0;
  value = 0;

  tick(dtSec: number): void {
    this.count++;
    this.acc += dtSec;
    if (this.acc >= 0.5) {
      this.value = this.count / this.acc;
      this.count = 0;
      this.acc = 0;
    }
  }

  event(): void {
    this.count++;
  }

  /** For event rates: call every frame with dt. */
  advance(dtSec: number): void {
    this.acc += dtSec;
    if (this.acc >= 0.5) {
      this.value = this.count / this.acc;
      this.count = 0;
      this.acc = 0;
    }
  }
}

const SEG_IDLE_MS = 200; // ~5 fps keeps the background plate fresh
const SEG_ACTIVE_MS = 50; // ~20 fps while clones / Kawarimi / aura need a crisp mask
const WARMUP_SEC = 5;
const CONTEXT_RESTORE_TIMEOUT_MS = 4000;

/**
 * The running app: camera → inference (on new video frames) → gestures →
 * jutsu → render (on animation frames). Everything it creates is released in
 * destroy(); start() may be called only once per instance.
 */
export class Engine {
  readonly camera: Camera;
  renderer: Renderer | null = null;
  private readonly canvas: HTMLCanvasElement;
  private readonly overlay: SkeletonOverlay;
  private videoTex: THREE.VideoTexture | null = null;
  readonly mask = new PersonMask();
  private plate: BackgroundPlate | null = null;
  private history: FrameHistory | null = null;
  private source: HandSource | null = null;
  private synthetic: SyntheticSource | null = null;
  private segmenter: Segmenter | null = null;
  private assets: VisionAssets | null = null;
  private scene: SynthScene | null = null;
  readonly player = new ScenarioPlayer();
  readonly normalizer = new HandNormalizer();
  observations: HandObservation[] = [];
  map: CoverMap;
  private readonly auto: AutoQuality;
  tier: Tier;
  private running = false;
  private destroyed = false;
  private raf = 0;
  private vfc = 0;
  private usingVfc = false;
  private lastVfcAt = 0;
  private lastVideoTime = -1;
  private lastNow = 0;
  private startedAt = 0;
  private lastSeg = -Infinity;
  private readonly segBuf = new Float32Array(256 * 256);
  private readonly maskBuf = new Float32Array(MASK_W * MASK_H);
  private sceneTimer = 0;
  private restoreTimer = 0;
  private debugPanel: DebugPanel | null = null;
  private readonly unsubs: (() => void)[] = [];
  private resizeObs: ResizeObserver | null = null;
  /** Set by jutsu that need a crisp, high-rate person mask. */
  maskDemand = false;
  readonly stats = { fps: new Rate(), infer: new Rate(), frames: 0, inferences: 0 };
  lastError: string | null = null;
  segmentationAvailable = false;
  private captureRequests: ((c: HTMLCanvasElement) => void)[] = [];

  constructor(private readonly opts: EngineOptions) {
    this.camera = new Camera(opts.stage);
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'gl-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    opts.stage.append(this.canvas);
    this.overlay = new SkeletonOverlay(opts.stage);
    const setting = opts.settings.get().quality;
    this.auto = new AutoQuality(initialTier(detectDevice()));
    this.tier = setting === 'auto' ? this.auto.tier : setting;
    this.map = coverMap(1, 1, SCENE_W, SCENE_H, opts.settings.get().mirror);
    this.player.register(SCENARIOS);
  }

  private get settings(): Readonly<Settings> {
    return this.opts.settings.get();
  }

  async start(progress: StartProgress): Promise<void> {
    if (this.running || this.destroyed) return;
    if (!webgl2Available()) throw new AppError('webgl', 'WebGL2 is not available');
    try {
      this.renderer = new Renderer(this.canvas, TIERS[this.tier]);
    } catch (err) {
      throw new AppError('webgl', 'Could not create a WebGL2 renderer', err);
    }
    this.renderer.onContextLost(() => this.handleContextLost());
    this.renderer.onContextRestored(() => this.handleContextRestored());

    // Synthetic hands are available in debug mode (keys 1–0) and drive everything in sim mode.
    if (env.debug) {
      this.scene = new SynthScene();
      this.synthetic = new SyntheticSource(() => this.syntheticHands());
    }

    const abort = new AbortController();
    let modelFraction = 0;
    let cameraReady = false;
    const modelsP: Promise<VisionAssets | null> = env.sim
      ? Promise.resolve(null)
      : loadVisionAssets((f) => {
          modelFraction = f;
          if (cameraReady) progress('models', f);
        }, abort.signal);
    // Avoid an unhandled rejection if the camera fails first.
    modelsP.catch(() => undefined);

    progress('camera', null);
    try {
      if (env.sim) await this.startSimCamera();
      else await this.camera.start({ facing: this.settings.facing, deviceId: this.settings.deviceId });
    } catch (err) {
      abort.abort();
      throw err;
    }
    cameraReady = true;
    progress('models', env.sim ? 1 : modelFraction);

    const assets = await modelsP;
    if (this.destroyed) return;
    progress('init', null);
    if (assets) {
      this.assets = assets;
      try {
        const tracker = await HandTracker.create(assets.fileset, assets.hand);
        this.source = new MediaPipeSource(tracker);
      } catch (err) {
        throw new AppError('model', 'Hand landmarker failed to initialise', err);
      }
      if (assets.segmenter && !env.noSeg) {
        try {
          this.segmenter = await Segmenter.create(assets.fileset, assets.segmenter);
          this.segmentationAvailable = true;
        } catch (err) {
          log.handled('segmentation unavailable on this device', err);
        }
      }
    } else {
      this.segmentationAvailable = !env.noSeg;
    }
    if (this.destroyed) return;

    this.setupGraphics();
    this.bindSettings();
    if (env.debug) this.enableDebug();
    this.running = true;
    this.startedAt = performance.now();
    this.lastNow = this.startedAt;
    document.addEventListener('visibilitychange', this.onVisibility);
    this.camera.onEnded(() => this.opts.onFatal('notFound', new Error('The camera stopped')));
    this.armVideo();
    this.raf = requestAnimationFrame(this.onFrame);
  }

  private async startSimCamera(): Promise<void> {
    const scene = this.scene ?? new SynthScene();
    this.scene = scene;
    const draw = () => this.drawScene();
    draw();
    const stream = scene.canvas.captureStream(30);
    this.sceneTimer = window.setInterval(draw, 33);
    await this.camera.startStream(stream);
  }

  /** Samples the scenario player and paints the synthetic camera frame. */
  private drawScene(): void {
    if (!this.scene) return;
    const now = performance.now();
    const s = this.player.sample(now);
    this.scene.setState({ hands: s?.hands ?? [], jawOpen: s?.jaw ?? 0, mirror: this.settings.mirror });
    if (env.sim) this.scene.draw(now);
  }

  private syntheticHands(): RawHand[] {
    if (!env.sim) this.drawScene();
    return this.scene?.rawHands ?? [];
  }

  private setupGraphics(): void {
    const r = this.renderer!;
    const video = this.camera.video;
    this.videoTex = new THREE.VideoTexture(video);
    this.videoTex.colorSpace = THREE.SRGBColorSpace;
    this.videoTex.minFilter = THREE.LinearFilter;
    this.videoTex.magFilter = THREE.LinearFilter;
    this.videoTex.generateMipmaps = false;
    r.composite.setVideo(this.videoTex);
    this.plate = new BackgroundPlate();
    this.history = new FrameHistory(TIERS[this.tier].history);
    this.onVideoResized();
    const stage = this.opts.stage;
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(stage);
    this.resize();
  }

  private onVideoResized(): void {
    const v = this.camera.video;
    this.plate?.setAspect(v.videoWidth, v.videoHeight);
    this.history?.setAspect(v.videoWidth, v.videoHeight);
  }

  private resize(): void {
    const r = this.renderer;
    if (!r) return;
    const w = this.opts.stage.clientWidth || window.innerWidth;
    const h = this.opts.stage.clientHeight || window.innerHeight;
    r.resize(w, h);
    this.overlay.resize(w, h);
    this.updateMap();
  }

  private updateMap(): void {
    const v = this.camera.video;
    const r = this.renderer;
    if (!r) return;
    const vw = v.videoWidth || SCENE_W;
    const vh = v.videoHeight || SCENE_H;
    const m = this.map;
    if (
      m.W !== r.width ||
      m.H !== r.height ||
      m.vw !== vw ||
      m.vh !== vh ||
      m.mirror !== this.settings.mirror
    ) {
      if (m.vw !== vw || m.vh !== vh) this.onVideoResized();
      this.map = coverMap(r.width, r.height, vw, vh, this.settings.mirror);
      r.composite.setViewport(this.map);
    }
  }

  private bindSettings(): void {
    this.unsubs.push(
      this.opts.settings.subscribe((next, prev) => {
        if (next.mirror !== prev.mirror) {
          this.normalizer.reset();
          this.updateMap();
        }
        if (next.quality !== prev.quality)
          this.applyTier(next.quality === 'auto' ? this.auto.tier : next.quality);
        if ((next.facing !== prev.facing || next.deviceId !== prev.deviceId) && !env.sim)
          void this.switchCamera();
        if (next.swapHands !== prev.swapHands) this.normalizer.reset();
      }),
    );
  }

  private applyTier(t: Tier): void {
    if (t === this.tier && this.renderer?.tierConfig.tier === t) return;
    this.tier = t;
    this.renderer?.applyTier(TIERS[t]);
    this.history?.setSize(TIERS[t].history);
    this.updateMap();
    log.info('quality tier', t);
  }

  private async switchCamera(): Promise<void> {
    try {
      await this.camera.start({ facing: this.settings.facing, deviceId: this.settings.deviceId });
      this.normalizer.reset();
      this.observations = [];
      this.plate?.clear();
      this.history?.reset();
      this.armVideo();
      this.updateMap();
    } catch (err) {
      log.handled('camera switch failed', err);
      this.opts.toaster.show('toast.cameraFailed');
    }
  }

  // ───────── inference ─────────

  private armVideo(): void {
    const v = this.camera.video;
    if (this.vfc && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(this.vfc);
    this.vfc = 0;
    if (typeof v.requestVideoFrameCallback === 'function') {
      this.usingVfc = true;
      this.vfc = v.requestVideoFrameCallback(this.onVideoFrame);
    } else {
      this.usingVfc = false;
    }
  }

  private readonly onVideoFrame = (): void => {
    if (!this.running) return;
    const v = this.camera.video;
    this.vfc = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(this.onVideoFrame) : 0;
    this.lastVfcAt = performance.now();
    this.lastVideoTime = v.currentTime;
    this.processFrame();
  };

  private activeSource(): HandSource | null {
    if (env.sim) return this.synthetic;
    if (this.player.active && this.synthetic) return this.synthetic;
    return this.source;
  }

  private processFrame(): void {
    if (document.hidden || !this.renderer || this.renderer.contextLost) return;
    const video = this.camera.video;
    if (video.videoWidth === 0) return;
    const t = performance.now();
    const src = this.activeSource();
    if (src) {
      try {
        const raw = src.detect(video, t);
        if (raw) {
          this.observations = this.normalizer.update(raw, t, {
            map: this.map,
            swap: this.settings.swapHands,
          });
          this.stats.infer.event();
          this.stats.inferences++;
        }
      } catch (err) {
        this.lastError = String(err);
        log.handled('hand inference failed', err);
      }
    }
    this.segmentIfDue(t);
  }

  private segmentIfDue(t: number): void {
    if (env.noSeg) return;
    const interval = this.maskDemand ? SEG_ACTIVE_MS : SEG_IDLE_MS;
    if (t - this.lastSeg < interval) return;
    this.lastSeg = t;
    if (env.sim && this.scene) {
      this.scene.readMask(this.maskBuf);
      this.mask.update(this.maskBuf, MASK_W, MASK_H, t);
      return;
    }
    if (!this.segmenter) return;
    try {
      const size = this.segmenter.segment(this.camera.video, t, this.segBuf);
      if (size) this.mask.update(this.segBuf, size.w, size.h, t);
    } catch (err) {
      this.lastError = String(err);
      log.handled('segmentation failed', err);
    }
  }

  // ───────── render loop ─────────

  private readonly onFrame = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.onFrame);
    if (document.hidden) return;
    const r = this.renderer;
    if (!r || r.contextLost) return;
    // rAF fallback: without requestVideoFrameCallback, or when the browser throttles it.
    if (!this.usingVfc || now - this.lastVfcAt > 150) {
      const ct = this.camera.video.currentTime;
      if (ct !== this.lastVideoTime) {
        this.lastVideoTime = ct;
        this.processFrame();
      }
    }
    const dt = Math.min(0.05, Math.max(0.0001, (now - this.lastNow) / 1000));
    this.lastNow = now;
    this.stats.fps.tick(dt);
    this.stats.infer.advance(dt);
    this.stats.frames++;
    this.updateQuality(dt, now);
    this.updateMap();

    const gl = r.gl;
    const comp = r.composite;
    comp.setTime(now / 1000);
    comp.setMask(this.mask.texture, this.mask.size, this.mask.available);
    if (this.videoTex && this.mask.available) {
      this.history?.capture(gl, this.videoTex, this.mask.texture, now);
      this.plate?.update(gl, this.videoTex, this.mask.texture, this.mask.size, now);
    }
    comp.setMaskDebug(env.debug && env.maskDebug ? 0.55 : 0);

    r.render(dt);
    if (this.captureRequests.length > 0) this.flushCaptures();

    if (this.settings.showSkeleton || env.debug) this.overlay.draw(this.observations, env.debug);
    else this.overlay.clear();
    this.debugPanel?.update(now, () => this.debugSections());
  };

  /**
   * A copy of the next rendered frame, taken in the same task as the render
   * (the WebGL drawing buffer is not preserved between frames).
   */
  captureFrame(timeoutMs = 3000): Promise<HTMLCanvasElement> {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.captureRequests = this.captureRequests.filter((f) => f !== done);
        reject(new Error('capture timed out'));
      }, timeoutMs);
      const done = (c: HTMLCanvasElement) => {
        window.clearTimeout(timer);
        resolve(c);
      };
      this.captureRequests.push(done);
    });
  }

  private flushCaptures(): void {
    const c = document.createElement('canvas');
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    c.getContext('2d')?.drawImage(this.canvas, 0, 0);
    for (const fn of this.captureRequests.splice(0)) fn(c);
  }

  private updateQuality(dt: number, now: number): void {
    if (this.settings.quality !== 'auto') return;
    if ((now - this.startedAt) / 1000 < WARMUP_SEC) return;
    const next = this.auto.update(dt, this.stats.fps.value);
    if (next) {
      this.applyTier(next);
      if (env.debug) this.opts.toaster.show('toast.quality', { tier: next });
    }
  }

  private readonly onVisibility = (): void => {
    if (document.hidden) return;
    // Resume without jumps: forget filter history, stale hands and the frame clock.
    this.normalizer.reset();
    this.observations = [];
    this.lastNow = performance.now();
    this.auto.resetCounters();
    this.armVideo();
  };

  private handleContextLost(): void {
    log.handled('WebGL context lost');
    window.clearTimeout(this.restoreTimer);
    this.restoreTimer = window.setTimeout(() => {
      if (this.renderer?.contextLost) this.opts.onFatal('contextLost', new Error('WebGL context lost'));
    }, CONTEXT_RESTORE_TIMEOUT_MS);
  }

  private handleContextRestored(): void {
    window.clearTimeout(this.restoreTimer);
    this.plate?.clear();
    this.history?.reset();
    this.mask.texture.needsUpdate = true;
    this.opts.toaster.show('toast.contextRestored');
  }

  // ───────── debug ─────────

  private enableDebug(): void {
    if (!this.scene) {
      this.scene = new SynthScene();
      this.synthetic = new SyntheticSource(() => this.syntheticHands());
    }
    this.debugPanel ??= new DebugPanel(this.opts.stage);
    this.exposeDebug();
  }

  /** Toggled at runtime by tapping the logo five times. */
  setDebug(on: boolean): void {
    if (on) {
      this.enableDebug();
    } else if (!env.sim) {
      this.debugPanel?.destroy();
      this.debugPanel = null;
      this.player.stop();
      delete (window as unknown as { __NINJUTSU__?: unknown }).__NINJUTSU__;
    }
  }

  debugSections(): DebugSection[] {
    const src = this.activeSource();
    const tracker = this.source instanceof MediaPipeSource ? this.source.tracker : null;
    return [
      {
        title: 'performance',
        rows: [
          ['render fps', this.stats.fps.value.toFixed(1)],
          ['inference fps', this.stats.infer.value.toFixed(1)],
          ['hand ms', (src?.lastInferenceMs ?? 0).toFixed(1)],
          ['seg ms', (this.segmenter?.lastMs ?? 0).toFixed(1)],
          ['tier', `${this.tier}${this.settings.quality === 'auto' ? ' (auto)' : ''}`],
          ['delegate', tracker ? tracker.delegate : env.sim ? 'synthetic' : '—'],
          ['source', src?.kind ?? '—'],
          ['video', `${this.camera.width}×${this.camera.height}`],
        ],
      },
      {
        title: 'hands',
        rows: [
          ...this.observations.map((o): [string, string] => [o.side, `conf ${o.confidence.toFixed(2)}`]),
          ['calibrated', this.normalizer.calibrator.inverted ? 'inverted' : 'spec'],
          ['mask', this.mask.available ? `mean ${this.mask.mean().toFixed(2)}` : 'n/a'],
        ],
      },
    ];
  }

  private exposeDebug(): void {
    (window as unknown as { __NINJUTSU__: unknown }).__NINJUTSU__ = debugApi(this);
  }

  /** Inference delegate in use (debug). */
  get delegate(): string {
    return this.source instanceof MediaPipeSource ? this.source.tracker.delegate : 'synthetic';
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.running = false;
    cancelAnimationFrame(this.raf);
    const v = this.camera.video;
    if (this.vfc && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(this.vfc);
    window.clearInterval(this.sceneTimer);
    window.clearTimeout(this.restoreTimer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const u of this.unsubs.splice(0)) u();
    this.resizeObs?.disconnect();
    this.source?.dispose();
    this.synthetic?.dispose();
    this.segmenter?.close();
    this.assets?.release();
    this.history?.dispose();
    this.plate?.dispose();
    this.mask.dispose();
    this.videoTex?.dispose();
    this.renderer?.dispose();
    this.camera.destroy();
    this.overlay.destroy();
    this.debugPanel?.destroy();
    this.canvas.remove();
    if (env.debug) delete (window as unknown as { __NINJUTSU__?: unknown }).__NINJUTSU__;
  }
}

/** `window.__NINJUTSU__` in debug mode: live state for the E2E tests and the console. */
function debugApi(engine: Engine): Record<string, unknown> {
  // Extensions cannot be queried on a lost context, so keep the handle.
  let loseExt: WEBGL_lose_context | null = null;
  return {
    get ready() {
      return engine.stats.frames > 0;
    },
    get fps() {
      return engine.stats.fps.value;
    },
    get inferFps() {
      return engine.stats.infer.value;
    },
    get frames() {
      return engine.stats.frames;
    },
    get inferences() {
      return engine.stats.inferences;
    },
    get tier() {
      return engine.tier;
    },
    get delegate() {
      return engine.delegate;
    },
    get lastError() {
      return engine.lastError ?? log.lastError();
    },
    get maskMean() {
      return engine.mask.available ? engine.mask.mean() : -1;
    },
    get segmentation() {
      return engine.segmentationAvailable;
    },
    get hands() {
      return engine.observations.map((o) => ({
        side: o.side,
        screen: o.screen.map((p) => ({ x: p.x, y: p.y })),
      }));
    },
    get view() {
      return { ...engine.map };
    },
    get renderInfo() {
      const info = engine.renderer?.gl.info;
      return info
        ? {
            geometries: info.memory.geometries,
            textures: info.memory.textures,
            programs: info.programs?.length ?? 0,
          }
        : null;
    },
    play: (key: string) => engine.player.play(key, performance.now()),
    /** RGB of the rendered frame at CSS-pixel positions. */
    pixels: async (points: { x: number; y: number }[]) => {
      const c = await engine.captureFrame();
      const ctx = c.getContext('2d')!;
      const sx = c.width / (engine.renderer?.width ?? c.width);
      const sy = c.height / (engine.renderer?.height ?? c.height);
      return points.map((pt) => {
        const d = ctx.getImageData(Math.round(pt.x * sx), Math.round(pt.y * sy), 1, 1).data;
        return [d[0], d[1], d[2]];
      });
    },
    stop: () => engine.player.stop(),
    loseContext: () => {
      loseExt = engine.renderer?.gl.getContext().getExtension('WEBGL_lose_context') ?? null;
      loseExt?.loseContext();
      return !!loseExt;
    },
    restoreContext: () => {
      loseExt?.restoreContext();
      return !!loseExt;
    },
  };
}
