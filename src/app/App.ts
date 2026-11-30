import { AudioEngine } from '../audio/AudioEngine';
import type { Lang } from '../i18n';
import { getLang, onLangChange, setLang } from '../i18n';
import { h } from '../ui/dom';
import type { ErrorKind } from '../ui/errors';
import { ErrorScreen, classifyError } from '../ui/errors';
import { HelpSheet } from '../ui/sheets/helpSheet';
import type { TierName } from '../ui/sheets/settingsSheet';
import { SettingsSheet } from '../ui/sheets/settingsSheet';
import { StartScreen } from '../ui/startScreen';
import { Toaster } from '../ui/toast';
import { TopBar } from '../ui/topBar';
import { env, setDebug } from './env';
import { log } from './logger';
import { SettingsStore } from './settings';
import { clearAll, writeString } from './storage';
import type { Engine } from './Engine';

const loadEngine = () => import('./Engine');

export type AppState = 'start' | 'starting' | 'running' | 'error';

/** Top-level orchestrator: owns the UI shell and (from M1) the camera/vision/render engine. */
export class App {
  readonly settings = new SettingsStore();
  readonly audio = new AudioEngine();
  readonly root: HTMLElement;
  readonly toaster: Toaster;
  private readonly topBar: TopBar;
  private readonly start: StartScreen;
  private readonly errors: ErrorScreen;
  private readonly help: HelpSheet;
  private readonly settingsSheet: SettingsSheet;
  private state: AppState = 'start';
  private readonly unsubs: (() => void)[] = [];
  private readonly stage: HTMLElement;
  private engine: Engine | null = null;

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
      this.enterStage();
    } catch (err) {
      if (engine) {
        engine.destroy();
        if (this.engine === engine) this.engine = null;
      }
      this.fail(classifyError(err), err);
    }
  }

  private enterStage(): void {
    this.start.leave();
    this.topBar.setStage(true);
    this.stage.focus?.();
  }

  /** Runtime failure after start (camera unplugged, WebGL context not restored). */
  private onFatal(kind: ErrorKind, err: unknown): void {
    if (this.state !== 'running') return;
    this.engine?.destroy();
    this.engine = null;
    this.topBar.setStage(false);
    this.start.show();
    this.fail(kind, err);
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

  /** Clears settings, mastery and exam records. The display language is kept. */
  resetAll(): void {
    clearAll();
    writeString('lang', getLang());
    this.settings.reset();
    this.toaster.show('toast.resetDone');
  }

  destroy(): void {
    for (const u of this.unsubs.splice(0)) u();
    this.engine?.destroy();
    this.engine = null;
    this.audio.destroy();
    this.help.destroy();
    this.settingsSheet.destroy();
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
