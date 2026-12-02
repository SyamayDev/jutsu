import * as THREE from 'three';
import { Camera } from '../camera/Camera';
import { DebugPanel, type DebugSection } from '../dev/DebugPanel';
import { SCENARIOS } from '../dev/jutsuScenarios';
import { ScenarioPlayer } from '../dev/scenarios';
import { forDisplay } from '../dev/seals';
import { MASK_H, MASK_W, SCENE_H, SCENE_W, SynthScene } from '../dev/synthScene';
import { timingFor } from '../gestures/config';
import {
  ALL_JUTSU,
  type EngineJutsuId,
  GestureEngine,
  type FaceModelState,
  type GestureEvent,
  type GestureFrame,
} from '../gestures/GestureEngine';
import type { BodyRef } from '../gestures/handIdentity';
import type { HandObservation, RawHand, Vec2 } from '../gestures/types';
import { downloadJson, LandmarkRecorder } from '../input/LandmarkRecorder';
import type { HandSource } from '../input/HandSource';
import { MediaPipeSource } from '../input/MediaPipeSource';
import { HandNormalizer } from '../input/normalize';
import { SyntheticSource } from '../input/SyntheticSource';
import { BackgroundPlate } from '../render/BackgroundPlate';
import { type CoverMap, coverMap, toScreen } from '../render/coords';
import { FrameHistory } from '../render/FrameHistory';
import { PersonMask } from '../render/PersonMask';
import { AutoQuality, TIERS, type Tier, detectDevice, initialTier } from '../render/quality';
import { Renderer, webgl2Available } from '../render/Renderer';
import type { AudioEngine } from '../audio/AudioEngine';
import { JutsuManager } from '../jutsu/registry';
import { Hud } from '../ui/hud';
import { TitleOverlay } from '../ui/titleOverlay';
import { SkeletonOverlay } from '../ui/skeleton';
import { Emitter } from './events';
import type { LoadStage } from '../ui/startScreen';
import type { Toaster } from '../ui/toast';
import { AppError, type ErrorKind } from '../ui/errors';
import { FaceTracker } from '../vision/FaceTracker';
import { HandTracker } from '../vision/HandTracker';
import {
  ASSET,
  assetUrl,
  fetchWithProgress,
  loadVisionAssets,
  type VisionAssets,
} from '../vision/modelLoader';
import { Segmenter } from '../vision/Segmenter';
import { env } from './env';
import { log } from './logger';
import type { Settings, SettingsStore } from './settings';

export interface EngineOptions {
  stage: HTMLElement;
  settings: SettingsStore;
  toaster: Toaster;
  audio: AudioEngine;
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
// Segmentation runs on the main thread: on slow devices its share of frame time is capped
// (e.g. 52 ms per mask at 4× CPU throttling → ~6 fps while active instead of stalling rendering).
const SEG_BUDGET_IDLE = 0.08;
const SEG_BUDGET_ACTIVE = 0.3;
// Face inference: ~6–7 fps idle (eye closure for the Sharingan), ~20 fps while Katon / Sharingan run.
const FACE_IDLE_MS = 150;
/** The face stays the body reference for telling the hands apart this long after it was last seen. */
const BODY_FACE_MS = 1500;
const FACE_ACTIVE_MS = 50;
const FACE_BUDGET_IDLE = 0.06;
const FACE_BUDGET_ACTIVE = 0.25;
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
  private face: FaceTracker | null = null;
  private lastFace = -Infinity;
  /** Where the face was last seen: centre x and a body half-width (px). */
  private faceRef: { x: number; half: number; t: number } | null = null;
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
  /** Running average of the segmentation time (ms). */
  private segCost = 0;
  /** Running average of the face inference time (ms). */
  private faceCost = 0;
  private readonly segBuf = new Float32Array(256 * 256);
  private readonly maskBuf = new Float32Array(MASK_W * MASK_H);
  private sceneTimer = 0;
  private restoreTimer = 0;
  private debugPanel: DebugPanel | null = null;
  private readonly unsubs: (() => void)[] = [];
  private resizeObs: ResizeObserver | null = null;
  /** Set by jutsu that need a crisp, high-rate person mask. */
  maskDemand = false;
  /** frameMs: main-thread time of one render tick (EMA), the cost that vsync-capped fps hides. */
  readonly stats = { fps: new Rate(), infer: new Rate(), frames: 0, inferences: 0, frameMs: 0 };
  lastError: string | null = null;
  segmentationAvailable = false;
  private captureRequests: ((c: HTMLCanvasElement) => void)[] = [];
  readonly gestures = new GestureEngine();
  frame: GestureFrame | null = null;
  /** Jutsu activations / releases, for the shell (titles, mastery, exam, tutorial, sound). */
  /**
   * jutsu: raw activate/release/unsupported events · cast: a jutsu was really
   * performed (Katon counts when the fire comes out) · frame: every tick.
   */
  readonly events = new Emitter<{ jutsu: GestureEvent; cast: EngineJutsuId; frame: GestureFrame }>();
  private katonFiring = false;
  faceModel: FaceModelState = env.sim ? (env.noFace ? 'failed' : 'ready') : 'loading';
  private readonly hud: Hud;
  private readonly titles: TitleOverlay;
  jutsu: JutsuManager | null = null;
  private readonly recorder = new LandmarkRecorder();
  /** Phase/sub changes of every jutsu (debug + E2E). */
  readonly transitions: { id: string; phase: string; sub: string; t: number }[] = [];
  private readonly lastPhase = new Map<string, string>();

  constructor(private readonly opts: EngineOptions) {
    this.camera = new Camera(opts.stage);
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'gl-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    opts.stage.append(this.canvas);
    this.overlay = new SkeletonOverlay(opts.stage);
    this.hud = new Hud(opts.stage);
    this.hud.setVisible(opts.settings.get().showHud);
    this.titles = new TitleOverlay(opts.stage);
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
    if (env.debug || env.sim) {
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
    else if (env.sim) this.exposeDebug();
    this.running = true;
    this.startedAt = performance.now();
    this.lastNow = this.startedAt;
    document.addEventListener('visibilitychange', this.onVisibility);
    this.camera.onEnded(() => this.opts.onFatal('notFound', new Error('The camera stopped')));
    this.armVideo();
    this.raf = requestAnimationFrame(this.onFrame);
    if (!env.sim) void this.loadFace();
  }

  /** Face model for Katon, loaded after start so it never delays the first frame. */
  private async loadFace(): Promise<void> {
    const assets = this.assets;
    if (!assets || env.noFace) {
      this.faceModel = 'failed';
      return;
    }
    try {
      const model = await fetchWithProgress(assetUrl(ASSET.face), () => undefined);
      if (this.destroyed) return;
      const face = await FaceTracker.create(assets.fileset, model);
      if (this.destroyed) {
        face.close();
        return;
      }
      this.face = face;
      this.faceModel = 'ready';
      log.info('face landmarker ready', face.delegate);
    } catch (err) {
      this.faceModel = 'failed';
      log.handled('face model unavailable, Katon will fire from the hands', err);
    }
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
    const mirror = this.settings.mirror;
    // Scenarios are authored for the mirrored view; forDisplay keeps the same physical hands otherwise.
    this.scene.setState({
      hands: forDisplay(s?.hands ?? [], mirror),
      jawOpen: s?.jaw ?? 0,
      eyesClosed: s?.eyes ?? 0,
      wink: s?.wink ?? 0,
      mirror,
    });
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
    this.jutsu = new JutsuManager({
      renderer: r,
      history: this.history,
      plate: this.plate,
      mask: this.mask,
      audio: this.opts.audio,
      titles: this.titles,
      hud: this.hud,
      settings: () => this.opts.settings.get(),
      handsAt: (now, delayMs) => this.gestures.handsAt(now, delayMs),
      onKatonNoFace: () => {
        if (this.faceModel === 'failed') this.opts.toaster.show('toast.faceUnavailable');
      },
    });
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
          this.faceRef = null;
          this.updateMap();
        }
        if (next.quality !== prev.quality)
          this.applyTier(next.quality === 'auto' ? this.auto.tier : next.quality);
        if ((next.facing !== prev.facing || next.deviceId !== prev.deviceId) && !env.sim)
          void this.switchCamera();
        if (next.swapHands !== prev.swapHands) {
          this.normalizer.reset();
          this.faceRef = null;
          this.gestures.reset();
        }
        if (next.showHud !== prev.showHud) this.hud.setVisible(next.showHud);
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
      this.faceRef = null;
      this.gestures.reset();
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
            body: this.bodyRef(t),
          });
          this.gestures.ingest(this.observations, t, timingFor(this.settings.sensitivity));
          this.stats.infer.event();
          this.stats.inferences++;
        }
      } catch (err) {
        this.lastError = String(err);
        log.handled('hand inference failed', err);
      }
    }
    this.segmentIfDue(t);
    this.faceIfDue(t);
  }

  /**
   * Face inference: always at a low rate once the model is ready (the Sharingan
   * starts with closed eyes), faster while Katon or the Sharingan is on. Like the
   * segmenter, its share of main-thread time is capped on slow devices.
   */
  private faceIfDue(t: number): void {
    if (!this.face) return;
    const j = this.frame?.jutsu;
    const busy = !!j && (j.katon.phase === 'active' || j.sharingan.phase === 'active');
    const interval = busy
      ? Math.max(FACE_ACTIVE_MS, this.faceCost / FACE_BUDGET_ACTIVE)
      : Math.max(FACE_IDLE_MS, this.faceCost / FACE_BUDGET_IDLE);
    if (t - this.lastFace < interval) return;
    this.lastFace = t;
    try {
      const r = this.face.detect(this.camera.video, t);
      if (!r) return;
      this.faceCost += (this.face.lastMs - this.faceCost) * 0.25;
      const m = this.map;
      const eyes = r.eyes
        ? ([toScreen(m, r.eyes[0].x, r.eyes[0].y), toScreen(m, r.eyes[1].x, r.eyes[1].y)] as const)
        : null;
      this.gestures.setFace({
        present: r.present,
        jawOpen: r.jawOpen,
        mouth: r.mouth ? toScreen(m, r.mouth.x, r.mouth.y) : null,
        eyes,
        irisR: r.irisR * m.dh,
        blink: r.blink,
        blinkL: r.blinkL,
        blinkR: r.blinkR,
        t,
      });
      if (r.present && eyes) this.noteFace(eyes, t);
    } catch (err) {
      this.lastError = String(err);
      log.handled('face inference failed', err);
    }
  }

  /** Remembers where the face is: the body reference for telling the hands apart. */
  private noteFace(eyes: readonly [Vec2, Vec2], t: number): void {
    const iod = Math.hypot(eyes[0].x - eyes[1].x, eyes[0].y - eyes[1].y);
    this.faceRef = { x: (eyes[0].x + eyes[1].x) / 2, half: Math.max(30, 2.5 * iod), t };
  }

  /**
   * The user's body centre line (a raised right hand is on its right): the face
   * if seen recently, else the person mask, else the screen centre.
   */
  private bodyRef(t: number): BodyRef {
    const W = this.renderer?.width ?? window.innerWidth;
    const f = this.faceRef;
    if (f && t - f.t < BODY_FACE_MS) return { x: f.x, half: f.half };
    const b = this.mask.bbox;
    if (this.mask.available && b) {
      const c = toScreen(this.map, this.mask.centroid.x, this.mask.centroid.y);
      const a = toScreen(this.map, b.x0, b.y0);
      const z = toScreen(this.map, b.x1, b.y1);
      return { x: c.x, half: Math.max(0.08 * W, Math.min(0.3 * W, Math.abs(z.x - a.x) * 0.3)) };
    }
    return { x: W / 2, half: 0.2 * W };
  }

  private segmentIfDue(t: number): void {
    if (env.noSeg) return;
    const interval = this.maskDemand
      ? Math.max(SEG_ACTIVE_MS, this.segCost / SEG_BUDGET_ACTIVE)
      : Math.max(SEG_IDLE_MS, this.segCost / SEG_BUDGET_IDLE);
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
      this.segCost += (this.segmenter.lastMs - this.segCost) * 0.25;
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
    const t0 = performance.now();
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
    this.updateGestures(now);
    if (this.frame) this.jutsu?.update(this.frame, now, dt, this.map, TIERS[this.tier]);

    const gl = r.gl;
    const comp = r.composite;
    comp.setTime(now / 1000);
    comp.setMask(this.mask.texture, this.mask.size, this.mask.available);
    if (this.videoTex && this.mask.available) {
      this.history?.capture(gl, this.videoTex, this.mask.texture, this.mask.size, now);
      this.plate?.update(gl, this.videoTex, this.mask.texture, this.mask.size, now);
    }
    comp.setMaskDebug(env.debug && env.maskDebug ? 0.55 : 0);

    r.render(dt);
    if (this.captureRequests.length > 0) this.flushCaptures();

    const f = this.frame;
    if (this.settings.showSkeleton || env.debug) {
      const hands = f ? [f.left, f.right].filter((h) => h !== null) : this.observations;
      this.overlay.draw(hands, env.debug);
    } else this.overlay.clear();
    this.debugPanel?.update(now, () => this.debugSections());
    this.stats.frameMs += (performance.now() - t0 - this.stats.frameMs) * 0.1;
  };

  private updateGestures(now: number): void {
    if (env.sim && this.scene) {
      const face = this.scene.face;
      const m = this.map;
      const eyes = [
        toScreen(m, face.eyes[0].x, face.eyes[0].y),
        toScreen(m, face.eyes[1].x, face.eyes[1].y),
      ] as const;
      this.gestures.setFace({
        present: !env.noFace,
        jawOpen: face.jawOpen,
        mouth: toScreen(m, face.mouth.x, face.mouth.y),
        eyes,
        irisR: face.irisR * m.dh,
        blink: face.blink,
        blinkL: face.blinkL,
        blinkR: face.blinkR,
        t: now,
      });
      if (!env.noFace) this.noteFace(eyes, now);
    }
    const r = this.renderer!;
    const s = this.settings;
    const f = this.gestures.tick(now, {
      timing: timingFor(s.sensitivity),
      kawarimiMs: s.kawarimiSec * 1000,
      clonePersistMs: s.clonePersistSec * 1000,
      viewport: { W: r.width, H: r.height },
      segmentation: this.segmentationAvailable,
      faceModel: this.faceModel,
    });
    this.frame = f;
    for (const ev of f.events) {
      if (ev.type === 'unsupported') this.opts.toaster.show('toast.unsupported');
      this.jutsu?.onEvent(ev, now);
      this.events.emit('jutsu', ev);
      if (ev.type === 'activate' && ev.id !== 'katon') this.events.emit('cast', ev.id);
    }
    const firing = f.jutsu.katon.phase === 'active' && f.jutsu.katon.sub === 'fire';
    if (firing && !this.katonFiring) this.events.emit('cast', 'katon');
    this.katonFiring = firing;
    this.events.emit('frame', f);
    for (const id of ALL_JUTSU) {
      const j = f.jutsu[id];
      const key = `${j.phase}|${j.sub}`;
      if (this.lastPhase.get(id) !== key) {
        this.lastPhase.set(id, key);
        this.transitions.push({ id, phase: j.phase, sub: j.sub, t: Math.round(now) });
        if (this.transitions.length > 3000) this.transitions.splice(0, 1000);
      }
    }
    const j = f.jutsu;
    const needsMask = (id: 'kageBunshin' | 'taju' | 'kawarimi' | 'chakra') =>
      j[id].phase !== 'idle' && j[id].phase !== 'cooldown';
    this.maskDemand =
      needsMask('kageBunshin') || needsMask('taju') || needsMask('kawarimi') || needsMask('chakra');
    this.hud.update(f);
    if (this.recorder.recording) this.recorder.push(now, [f.left, f.right]);
  }

  /** Records hand landmarks for `seconds` and downloads them as a JSON fixture. */
  recordLandmarks(seconds: number, label = 'recording'): void {
    const r = this.renderer;
    if (!r || this.recorder.recording) return;
    this.recorder.begin(
      performance.now(),
      seconds,
      { viewport: { W: r.width, H: r.height }, mirror: this.settings.mirror, label },
      (fixture) => {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        downloadJson(`ninjutsu-landmarks-${label}-${stamp}.json`, fixture);
      },
    );
  }

  get recordingLandmarks(): boolean {
    return this.recorder.recording;
  }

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
    this.opts.audio.setHidden(document.hidden);
    if (document.hidden) return;
    // Resume without jumps: forget filter history, stale hands and the frame clock.
    this.normalizer.reset();
    this.faceRef = null;
    this.gestures.reset();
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
    if (!this.debugPanel) {
      this.debugPanel = new DebugPanel(this.opts.stage);
      const keys = [
        '1',
        '2',
        '3',
        '4',
        '5',
        '6',
        '7',
        '8',
        '9',
        '0',
        'S',
        'M',
        'P',
        'V',
        'T',
        'U',
        'I',
        'G',
        'K',
      ];
      this.debugPanel.setButtons([
        ...keys.map((k) => ({
          label: k,
          title: `simulate ${k}`,
          onClick: () => this.player.play(k, performance.now()),
        })),
        { label: 'stop', onClick: () => this.player.stop() },
        { label: 'rec 5s', title: 'record hand landmarks for 5 s', onClick: () => this.recordLandmarks(5) },
      ]);
      document.addEventListener('keydown', this.onDebugKey);
    }
    this.exposeDebug();
  }

  /**
   * Keys 1–0 trigger jutsu 1–10, S/M Sharingan/Mangekyō, P Shinra Tensei, V Kamui, T Amaterasu,
   * U Susanoo, I Kirin, G Hachimon, K the combo.
   */
  private readonly onDebugKey = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, select, textarea, [role=dialog]')) return;
    const k = e.key.toLowerCase();
    if (this.player.has(k) && /^[0-9gikmpstuv]$/.test(k)) {
      this.player.play(k, performance.now());
    }
  };

  /** Toggled at runtime by tapping the logo five times. */
  setDebug(on: boolean): void {
    if (on) {
      this.enableDebug();
    } else if (!env.sim) {
      this.debugPanel?.destroy();
      this.debugPanel = null;
      document.removeEventListener('keydown', this.onDebugKey);
      this.player.stop();
      delete (window as unknown as { __NINJUTSU__?: unknown }).__NINJUTSU__;
    }
  }

  debugSections(): DebugSection[] {
    const f = this.frame;
    const states: [string, string][] = f
      ? ALL_JUTSU.map((id) => {
          const j = f.jutsu[id];
          const extra =
            j.phase === 'charging' ? ` ${Math.round(j.progress * 100)}%` : j.sub ? ` (${j.sub})` : '';
          return [id, `${j.phase}${extra}`];
        })
      : [];
    const seals: [string, string][] = f
      ? (Object.keys(f.seals) as (keyof GestureFrame['seals'])[]).map((k) => [
          k,
          `${f.seals[k].phase}${f.seals[k].phase === 'charging' ? ` ${Math.round(f.seals[k].progress * 100)}%` : ''}`,
        ])
      : [];
    const hands: [string, string][] = f
      ? [f.left, f.right]
          .filter((h) => h !== null)
          .map((h) => [
            h.side,
            `${h.pose} (raw ${h.rawPose}) [${h.fingerBend.map((b) => Math.round(b)).join(' ')}]`,
          ])
      : [];
    const src = this.activeSource();
    const tracker = this.source instanceof MediaPipeSource ? this.source.tracker : null;
    return [
      {
        title: 'performance',
        rows: [
          ['render fps', this.stats.fps.value.toFixed(1)],
          ['inference fps', this.stats.infer.value.toFixed(1)],
          ['frame ms', this.stats.frameMs.toFixed(1)],
          ['hand ms', (src?.lastInferenceMs ?? 0).toFixed(1)],
          ['seg ms', (this.segmenter?.lastMs ?? 0).toFixed(1)],
          ['face ms', this.face ? this.face.lastMs.toFixed(1) : this.faceModel],
          ['tier', `${this.tier}${this.settings.quality === 'auto' ? ' (auto)' : ''}`],
          ['delegate', tracker ? tracker.delegate : env.sim ? 'synthetic' : '—'],
          ['source', src?.kind ?? '—'],
          ['video', `${this.camera.width}×${this.camera.height}`],
        ],
      },
      { title: 'jutsu', rows: states },
      { title: 'seals', rows: seals },
      {
        title: 'hands',
        rows: [
          ...hands,
          ['scenario', this.player.active ?? '—'],
          [
            'recording',
            this.recorder.recording ? `${this.recorder.remaining(performance.now()).toFixed(1)} s` : 'no',
          ],
          ['calibrated', this.normalizer.calibrator.inverted ? 'inverted' : 'spec'],
          ['identity', this.normalizer.identity.describe()],
          ['mask', this.mask.available ? `mean ${this.mask.mean().toFixed(2)}` : 'n/a'],
        ],
      },
    ];
  }

  private exposeDebug(): void {
    (window as unknown as { __NINJUTSU__: unknown }).__NINJUTSU__ = debugApi(this);
  }

  settingsSnapshot(): Readonly<Settings> {
    return this.settings;
  }

  get titlesEnabled(): boolean {
    return this.titles.enabled;
  }

  get hudVisible(): boolean {
    return this.hud.visible;
  }

  get skeletonDrawn(): boolean {
    return this.overlay.isDrawn;
  }

  get historyLength(): number {
    return this.history?.length ?? 0;
  }

  /** Last inference time per model in ms (debug, profiling). */
  get modelMs(): { hand: number; seg: number; face: number } {
    return {
      hand: this.activeSource()?.lastInferenceMs ?? 0,
      seg: this.segmenter?.lastMs ?? 0,
      face: this.face?.lastMs ?? 0,
    };
  }

  get audioLevel(): number {
    return this.opts.audio.level;
  }

  /** The WebGL canvas (video recording). */
  get glCanvas(): HTMLCanvasElement {
    return this.canvas;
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
    this.face?.close();
    this.assets?.release();
    this.history?.dispose();
    this.plate?.dispose();
    this.mask.dispose();
    this.videoTex?.dispose();
    this.renderer?.dispose();
    this.camera.destroy();
    this.jutsu?.dispose();
    this.jutsu = null;
    this.opts.audio.stopAll();
    this.overlay.destroy();
    this.titles.destroy();
    this.hud.destroy();
    this.events.clear();
    document.removeEventListener('keydown', this.onDebugKey);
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
    get frameMs() {
      return engine.stats.frameMs;
    },
    /** Last inference time per model (ms). */
    get modelMs() {
      return engine.modelMs;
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
    get faceModel() {
      return engine.faceModel;
    },
    /** Observable effects of the settings (E2E checks every option does something). */
    get effects() {
      const s = engine.settingsSnapshot();
      return {
        reduceFlash: engine.jutsu?.flash.reduce ?? null,
        reduceShake: engine.jutsu?.shake.reduce ?? null,
        titles: engine.titlesEnabled,
        hud: engine.hudVisible,
        skeletonDrawn: engine.skeletonDrawn,
        holdCross: timingFor(s.sensitivity).hold.cross,
        mirror: engine.map.mirror,
        tier: engine.tier,
        historyFrames: engine.historyLength,
        audioLevel: engine.audioLevel,
        persistLeft: engine.frame?.persistLeft ?? 0,
        /** Clones on screen (staying, not leaving). */
        clones: engine.jutsu?.clones.visible.filter((c) => c.leaving < 0).length ?? 0,
      };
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
    get scenario() {
      return engine.player.active;
    },
    get jutsu() {
      const f = engine.frame;
      if (!f) return null;
      return Object.fromEntries(
        Object.entries(f.jutsu).map(([id, j]) => [
          id,
          { phase: j.phase, sub: j.sub, activations: j.activations },
        ]),
      );
    },
    /** Katon's fire origin ('mouth' | 'hands') and point (screen px). */
    get katon() {
      const k = engine.frame?.katon;
      return k ? { origin: k.origin, point: k.point ? { ...k.point } : null } : null;
    },
    get seals() {
      const f = engine.frame;
      return f ? Object.fromEntries(Object.entries(f.seals).map(([k, v]) => [k, v.phase])) : null;
    },
    get poses() {
      const f = engine.frame;
      return f ? { left: f.left?.pose ?? null, right: f.right?.pose ?? null } : null;
    },
    transitions: (since = 0) => engine.transitions.filter((x) => x.t >= since),
    now: () => performance.now(),
    record: (seconds: number, label?: string) => engine.recordLandmarks(seconds, label),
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
