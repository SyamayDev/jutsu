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

export type AppState = 'start' | 'starting' | 'running' | 'error';

/** Top-level orchestrator: owns the UI shell and (from M1) the camera/vision/render engine. */
export class App {
  readonly settings = new SettingsStore();
  readonly root: HTMLElement;
  readonly toaster: Toaster;
  private readonly topBar: TopBar;
  private readonly start: StartScreen;
  private readonly errors: ErrorScreen;
  private readonly help: HelpSheet;
  private readonly settingsSheet: SettingsSheet;
  private state: AppState = 'start';
  private readonly unsubs: (() => void)[] = [];

  constructor(container: HTMLElement) {
    this.root = container;
    this.root.append(h('div', { class: 'stage', 'data-stage': '' }));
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
      }),
      onLangChange(() => this.updateDocumentMeta()),
    );
    this.updateDocumentMeta();
  }

  get appState(): AppState {
    return this.state;
  }

  private updateDocumentMeta(): void {
    document.title = '忍術 — Ninjutsu';
  }

  private currentTier(): TierName | null {
    return null;
  }

  /** Begin button handler. Guarded so double clicks never start two pipelines. */
  async begin(): Promise<void> {
    if (this.state === 'starting' || this.state === 'running') return;
    this.state = 'starting';
    try {
      if (!window.isSecureContext)
        throw Object.assign(new Error('Not a secure context'), { name: 'SecurityError' });
      this.start.setLoading('camera', null);
      // The camera / vision / render engine is attached in milestone M1.
      log.info('engine not available yet');
      this.state = 'start';
      this.start.resetLoading();
    } catch (err) {
      this.fail(classifyError(err), err);
    }
  }

  private fail(kind: ErrorKind, err: unknown): void {
    log.handled('start failed', kind, err);
    this.state = 'error';
    const details = err instanceof Error ? `${err.name}: ${err.message}` : err ? String(err) : null;
    this.errors.show(kind, details, () => {
      this.state = 'start';
      this.start.show();
      void this.begin();
    });
  }

  private toggleDebug(): void {
    setDebug(!env.debug);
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
