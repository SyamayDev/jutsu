import { AudioEngine } from '../audio/AudioEngine';
import { canvasToBlob, captureName, saveFile, watermark } from '../capture/photo';
import { extensionFor, VideoRecorder } from '../capture/videoRecorder';
import type { EngineJutsuId, GestureFrame } from '../gestures/GestureEngine';
import type { Lang } from '../i18n';
import { getLang, onLangChange, setLang, t } from '../i18n';
import { jutsuMeta } from '../jutsu/meta';
import { Exam } from '../modes/challenge';
import { MasteryStore } from '../modes/mastery';
import { ActionBar, RecIndicator } from '../ui/actionBar';
import { h } from '../ui/dom';
import type { ErrorKind } from '../ui/errors';
import { ErrorScreen, classifyError } from '../ui/errors';
import { ExamCard, ExamSheet } from '../ui/sheets/examSheet';
import { HelpSheet } from '../ui/sheets/helpSheet';
import { ScrollSheet } from '../ui/sheets/scrollSheet';
import type { TierName } from '../ui/sheets/settingsSheet';
import { SettingsSheet } from '../ui/sheets/settingsSheet';
import { StartScreen } from '../ui/startScreen';
import { Toaster } from '../ui/toast';
import { TopBar } from '../ui/topBar';
import { Tutorial } from '../ui/tutorial';
import type { Engine } from './Engine';
import { env, setDebug } from './env';
import { log } from './logger';
import { SettingsStore } from './settings';
import { clearAll, removeKey, writeString } from './storage';

const loadEngine = () => import('./Engine');

export type AppState = 'start' | 'starting' | 'running' | 'error';

/** Phones and tablets (primary input is touch) get the share sheet; laptops with a touchscreen still download. */
function isTouchDevice(): boolean {
  try {
    return matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

/**
 * Top-level orchestrator: owns the UI shell (start screen, bars, sheets,
 * toasts, error screens), the persistent stores (settings, mastery, exam)
 * and, once started, the camera/vision/render engine.
 */
export class App {
  readonly settings = new SettingsStore();
  readonly audio = new AudioEngine();
  readonly mastery = new MasteryStore();
  readonly exam = new Exam();
  readonly root: HTMLElement;
  readonly toaster: Toaster;
  private readonly topBar: TopBar;
  private readonly start: StartScreen;
  private readonly errors: ErrorScreen;
  private readonly help: HelpSheet;
  private readonly settingsSheet: SettingsSheet;
  private readonly scrollSheet: ScrollSheet;
  private readonly examSheet: ExamSheet;
  private readonly examCard: ExamCard;
  private readonly tutorial: Tutorial;
  private readonly recorder = new VideoRecorder();
  private readonly recIndicator: RecIndicator;
  private readonly actionBar: ActionBar;
  private state: AppState = 'start';
  private readonly unsubs: (() => void)[] = [];
  private engineUnsubs: (() => void)[] = [];
  private readonly stage: HTMLElement;
  private engine: Engine | null = null;
  private capturing = false;

  constructor(container: HTMLElement) {
    this.root = container;
    this.stage = h('div', { class: 'stage', 'data-stage': '' });
    this.root.append(this.stage);
    this.start = new StartScreen(this.root, () => void this.begin());
    this.topBar = new TopBar(this.root, {
      onLang: (l: Lang) => setLang(l),
      onHelp: () => this.help.toggle(),
      onSound: () => this.settings.set({ sound: !this.settings.get().sound }),
      onSettings: () => this.settingsSheet.toggle(),
      onSecretTap: () => this.toggleDebug(),
    });
    this.toaster = new Toaster(this.root);
    this.errors = new ErrorScreen(this.root);
    this.help = new HelpSheet(this.root);
    this.settingsSheet = new SettingsSheet(this.root, {
      settings: this.settings,
      currentTier: () => this.currentTier(),
      listCameras: () => listCameras(),
      resetAll: () => this.resetAll(),
      canVibrate: typeof navigator !== 'undefined' && 'vibrate' in navigator,
    });
    this.scrollSheet = new ScrollSheet(
      this.root,
      this.mastery,
      () => ({
        segmentation: this.engine?.segmentationAvailable ?? true,
        face: this.engine?.faceModel !== 'failed',
      }),
      () => this.tutorial.onScrollOpened(),
    );
    this.examSheet = new ExamSheet(this.root, this.exam, () => this.startExam());
    this.examCard = new ExamCard(this.root, () => this.cancelExam());
    this.tutorial = new Tutorial(this.root, () => this.scrollSheet.open());
    this.recIndicator = new RecIndicator(this.root);
    this.actionBar = new ActionBar(
      this.root,
      {
        onScroll: () => this.scrollSheet.toggle(),
        onExam: () => this.examSheet.toggle(),
        onPhoto: () => void this.takePhoto(),
        onRecord: () => this.toggleRecording(),
      },
      this.recorder.supported,
    );

    this.topBar.setSound(this.settings.get().sound);
    this.unsubs.push(
      this.settings.subscribe((next, prev) => {
        if (next.sound !== prev.sound) this.topBar.setSound(next.sound);
        this.applyAudioSettings();
      }),
      onLangChange(() => this.updateDocumentMeta()),
    );
    this.updateDocumentMeta();
    this.applyAudioSettings();
    this.prefetchEngine();
  }

  private applyAudioSettings(): void {
    const s = this.settings.get();
    this.audio.setMuted(!s.sound);
    this.audio.setVolume(s.volume);
  }

  /** Warms the cache for the three.js/MediaPipe chunk so "begin" reacts instantly. */
  private prefetchEngine(): void {
    const run = () => void loadEngine().catch(() => undefined);
    const ric = (
      window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    ).requestIdleCallback;
    if (ric) ric(run, { timeout: 4000 });
    else window.setTimeout(run, 2500);
  }

  get appState(): AppState {
    return this.state;
  }

  private updateDocumentMeta(): void {
    document.title = '忍術 — Ninjutsu';
  }

  private currentTier(): TierName | null {
    return this.engine?.tier ?? null;
  }

  /**
   * Begin button handler. Guarded by the state machine so a double click can
   * never open two camera streams or two render loops.
   */
  async begin(): Promise<void> {
    if (this.state === 'starting' || this.state === 'running') return;
    this.state = 'starting';
    // Must happen synchronously inside the click (autoplay policies, iOS).
    this.audio.unlock();
    this.applyAudioSettings();
    this.errors.hide();
    let engine: Engine | null = null;
    try {
      if (!window.isSecureContext) {
        throw Object.assign(new Error('Camera requires HTTPS or localhost'), { name: 'SecurityError' });
      }
      this.start.setLoading('camera', null);
      const { Engine } = await loadEngine();
      engine = new Engine({
        stage: this.stage,
        settings: this.settings,
        toaster: this.toaster,
        audio: this.audio,
        onFatal: (kind, err) => this.onFatal(kind, err),
      });
      this.engine = engine;
      await engine.start((stage, fraction) => this.start.setLoading(stage, fraction));
      if (this.engine !== engine) return;
      this.state = 'running';
      this.bindEngine(engine);
      this.enterStage();
    } catch (err) {
      if (engine) {
        engine.destroy();
        if (this.engine === engine) this.engine = null;
      }
      this.fail(classifyError(err), err);
    }
  }

  private bindEngine(engine: Engine): void {
    this.engineUnsubs.push(
      engine.events.on('cast', (id) => this.onCast(id)),
      engine.events.on('jutsu', (ev) => {
        // A jutsu the device cannot do still moves the tutorial along.
        if (ev.type === 'unsupported') this.tutorial.onJutsu(ev.id);
      }),
      engine.events.on('frame', (f) => this.onFrame(f)),
    );
  }

  private enterStage(): void {
    this.start.leave();
    this.topBar.setStage(true);
    this.actionBar.setActive(true);
    this.tutorial.maybeStart();
  }

  /** A jutsu was performed: mastery, exam, tutorial. */
  private onCast(id: EngineJutsuId): void {
    if (this.mastery.record(id)) {
      this.toaster.show('toast.mastered', { name: t(jutsuMeta(id).nameKey) });
      if (this.mastery.allMastered) this.audio.play('chime');
    }
    this.tutorial.onJutsu(id);
    if (id !== 'combo' && this.exam.state.phase === 'running') {
      const r = this.exam.performed(id, performance.now());
      if (r === 'hit') {
        this.audio.play('success');
        this.showExamCard();
      } else if (r === 'done') {
        this.audio.play('success');
        this.examCard.hide();
        this.examSheet.open();
      }
    }
  }

  private onFrame(_f: GestureFrame): void {
    if (this.exam.state.phase === 'running') this.examCard.setTime(this.exam.elapsed(performance.now()));
    this.recIndicator.update(this.recorder.recording ? this.recorder.elapsed() : null);
  }

  private startExam(): void {
    if (!this.engine) return;
    // The face model loads in the background: leave the Sharingan out until it is ready.
    this.exam.start(performance.now(), {
      segmentation: this.engine.segmentationAvailable,
      face: this.engine.faceModel === 'ready',
    });
    this.showExamCard();
  }

  private showExamCard(): void {
    const s = this.exam.state;
    const target = this.exam.target;
    if (s.phase !== 'running' || !target) return;
    this.examCard.show(target, s.index);
  }

  private cancelExam(): void {
    this.exam.cancel();
    this.examCard.hide();
  }

  // ───────── photo & video ─────────

  private async takePhoto(): Promise<void> {
    const engine = this.engine;
    if (!engine || this.capturing) return;
    this.capturing = true;
    try {
      const frame = await engine.captureFrame();
      watermark(frame);
      this.shutter();
      const blob = await canvasToBlob(frame, 'image/png');
      const result = await saveFile(blob, `${captureName()}.png`, isTouchDevice());
      if (result !== 'cancelled') this.toaster.show('toast.photoSaved');
    } catch (err) {
      log.handled('photo failed', err);
      this.toaster.show('toast.photoFailed');
    } finally {
      this.capturing = false;
    }
  }

  private shutter(): void {
    this.audio.play('shutter');
    const el = h('div', {
      class: `shutter${this.settings.get().reduceFlash ? ' soft' : ''}`,
      'aria-hidden': 'true',
    });
    this.root.append(el);
    window.setTimeout(() => el.remove(), 700);
  }

  private toggleRecording(): void {
    const engine = this.engine;
    if (!engine) return;
    if (this.recorder.busy) {
      this.recorder.stop();
      return;
    }
    const ok = this.recorder.start(engine.glCanvas, this.audio.recordStream, (blob, capped) => {
      this.actionBar.setRecording(false);
      this.recIndicator.update(null);
      if (!blob) {
        this.toaster.show('toast.recordFailed');
        return;
      }
      const name = `${captureName()}.${extensionFor(this.recorder.mime ?? 'video/webm')}`;
      void saveFile(blob, name, isTouchDevice()).then((r) => {
        if (r !== 'cancelled') this.toaster.show(capped ? 'toast.recordLimit' : 'toast.recordSaved');
      });
    });
    if (ok) this.actionBar.setRecording(true);
    else this.toaster.show('toast.recordFailed');
  }

  /** Runtime failure after start (camera unplugged, WebGL context not restored). */
  private onFatal(kind: ErrorKind, err: unknown): void {
    if (this.state !== 'running') return;
    this.stopEngine();
    this.topBar.setStage(false);
    this.start.show();
    this.fail(kind, err);
  }

  private stopEngine(): void {
    for (const u of this.engineUnsubs.splice(0)) u();
    this.recorder.destroy();
    this.actionBar.setRecording(false);
    this.recIndicator.update(null);
    this.actionBar.setActive(false);
    this.cancelExam();
    this.engine?.destroy();
    this.engine = null;
  }

  private fail(kind: ErrorKind, err: unknown): void {
    log.handled('start failed', kind, err);
    this.state = 'error';
    this.start.resetLoading();
    const details = err instanceof Error ? `${err.name}: ${err.message}` : err ? String(err) : null;
    this.errors.show(kind, details, () => {
      this.state = 'start';
      this.start.show();
      void this.begin();
    });
  }

  private toggleDebug(): void {
    setDebug(!env.debug);
    this.engine?.setDebug(env.debug);
    this.toaster.show(env.debug ? 'toast.debugOn' : 'toast.debugOff');
  }

  /** Clears settings, mastery, exam records and the tutorial flag. The display language is kept. */
  resetAll(): void {
    clearAll();
    writeString('lang', getLang());
    this.settings.reset();
    this.mastery.reset();
    this.exam.resetRecord();
    removeKey('tutorial');
    this.toaster.show('toast.resetDone');
  }

  destroy(): void {
    for (const u of this.unsubs.splice(0)) u();
    this.stopEngine();
    this.audio.destroy();
    for (const s of [this.help, this.settingsSheet, this.scrollSheet, this.examSheet]) s.destroy();
    this.examCard.destroy();
    this.tutorial.destroy();
    this.recIndicator.destroy();
    this.actionBar.destroy();
    this.errors.hide();
    this.toaster.destroy();
    this.topBar.destroy();
    this.start.destroy();
  }
}

async function listCameras(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === 'videoinput' && d.deviceId);
}
