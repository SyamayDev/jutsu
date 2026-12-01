import { Disposer, bindAria, bindText, h } from './dom';
import { icons } from './icons';

export interface ActionHandlers {
  onScroll(): void;
  onExam(): void;
  onPhoto(): void;
  onRecord(): void;
}

const HIDE_AFTER_MS = 4000;

/**
 * Bottom action bar: Scroll, Exam, Photo, Record. Hides itself after 4 s
 * without interaction and comes back on touch, mouse movement or keyboard
 * focus. The record button is removed when recording is unsupported.
 */
export class ActionBar {
  readonly el: HTMLElement;
  private readonly d = new Disposer();
  private timer = 0;
  private readonly rec: HTMLButtonElement | null;
  private readonly recLabel: HTMLElement | null;
  private active = false;
  private recording = false;

  constructor(parent: HTMLElement, handlers: ActionHandlers, recordSupported: boolean) {
    const btn = (key: 'scroll' | 'exam' | 'photo' | 'record', icon: string, fn: () => void) => {
      const label = h('span', { i18n: `actions.${key}` });
      const b = h(
        'button',
        { class: 'action', type: 'button', 'data-action': key },
        h('span', { html: icon, style: 'display:inline-grid' }),
        label,
      );
      this.d.listen(b, 'click', () => {
        this.poke();
        fn();
      });
      return { b, label };
    };
    const scroll = btn('scroll', icons.scroll, handlers.onScroll);
    const exam = btn('exam', icons.exam, handlers.onExam);
    const photo = btn('photo', icons.photo, handlers.onPhoto);
    const record = recordSupported ? btn('record', icons.record, handlers.onRecord) : null;
    this.rec = record?.b ?? null;
    this.recLabel = record?.label ?? null;
    this.el = h(
      'nav',
      { class: 'actionbar glass is-hidden', i18nAria: 'actions.bar', 'data-actionbar': '' },
      scroll.b,
      exam.b,
      photo.b,
      record?.b ?? null,
    );
    parent.append(this.el);
    const wake = () => this.poke();
    this.d.listen(document, 'pointermove', wake, { passive: true });
    this.d.listen(document, 'pointerdown', wake, { passive: true });
    this.d.listen(document, 'keydown', wake);
    this.d.listen(this.el, 'focusin', wake);
  }

  /** Shown only while the camera runs. */
  setActive(on: boolean): void {
    this.active = on;
    if (on) this.poke();
    else {
      window.clearTimeout(this.timer);
      this.el.classList.add('is-hidden');
    }
  }

  /** Shows the bar and restarts the auto-hide timer. */
  poke(): void {
    if (!this.active) return;
    this.el.classList.remove('is-hidden');
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      // Keep it while a button has keyboard focus, and while recording (Stop stays reachable).
      if (this.recording || this.el.contains(document.activeElement)) {
        this.poke();
        return;
      }
      this.el.classList.add('is-hidden');
    }, HIDE_AFTER_MS);
  }

  setRecording(on: boolean): void {
    this.recording = on;
    if (!this.rec || !this.recLabel) return;
    this.rec.classList.toggle('is-recording', on);
    const icon = this.rec.firstElementChild as HTMLElement;
    icon.innerHTML = on ? icons.stop : icons.record;
    bindText(this.recLabel, on ? 'actions.stop' : 'actions.record');
    bindAria(this.rec, on ? 'actions.stop' : 'actions.record');
  }

  get visible(): boolean {
    return !this.el.classList.contains('is-hidden');
  }

  destroy(): void {
    window.clearTimeout(this.timer);
    this.d.dispose();
    this.el.remove();
  }
}

/** "● 0:12" while recording. */
export class RecIndicator {
  readonly el: HTMLElement;
  private readonly time: HTMLElement;

  constructor(parent: HTMLElement) {
    this.time = h('span', { class: 'rec-time', text: '0:00' });
    this.el = h(
      'div',
      { class: 'rec-indicator', hidden: true, 'data-rec-indicator': '' },
      h('span', { class: 'sr-only', i18n: 'hud.recording' }),
      this.time,
    );
    parent.append(this.el);
  }

  update(ms: number | null): void {
    if (ms === null) {
      this.el.hidden = true;
      return;
    }
    this.el.hidden = false;
    const s = Math.floor(ms / 1000);
    this.time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  destroy(): void {
    this.el.remove();
  }
}
