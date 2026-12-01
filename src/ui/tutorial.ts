import { readString, writeString } from '../app/storage';
import type { TKey } from '../i18n';
import type { ScrollId } from '../jutsu/meta';
import { Disposer, bindText, h } from './dom';
import { gestureArt } from './handArt';

const KEY = 'tutorial';

interface Step {
  text: TKey;
  /** Jutsu that completes the step (null = opening the scroll). */
  jutsu: ScrollId | null;
  art: ScrollId;
}

const STEPS: readonly Step[] = [
  { text: 'tutorial.step1', jutsu: 'rasenshuriken', art: 'rasenshuriken' },
  { text: 'tutorial.step2', jutsu: 'chidori', art: 'chidori' },
  { text: 'tutorial.step3', jutsu: 'kageBunshin', art: 'kageBunshin' },
  { text: 'tutorial.step4', jutsu: null, art: 'combo' },
];

export function tutorialDone(): boolean {
  return readString(KEY) === 'done';
}

/**
 * First-run tutorial: right palm → left palm → cross seal → open the scroll.
 * Advances automatically when the jutsu fires; Skip ends it; completion is saved.
 */
export class Tutorial {
  readonly el: HTMLElement;
  private readonly d = new Disposer();
  private index = 0;
  private readonly text: HTMLElement;
  private readonly progress: HTMLElement;
  private readonly art: HTMLElement;
  private readonly openBtn: HTMLButtonElement;
  private readonly skipBtn: HTMLButtonElement;
  active = false;

  constructor(
    parent: HTMLElement,
    private readonly onOpenScroll: () => void,
  ) {
    this.text = h('p', { class: 'tutorial-text' });
    this.progress = h('span', { class: 'tutorial-progress' });
    this.art = h('div', { class: 'sign-art tutorial-art' });
    this.openBtn = h('button', {
      class: 'btn btn-primary',
      type: 'button',
      i18n: 'tutorial.openScroll',
      hidden: true,
    });
    this.skipBtn = h('button', {
      class: 'btn tutorial-skip',
      type: 'button',
      i18n: 'tutorial.skip',
      'data-action': 'tutorial-skip',
    });
    this.el = h(
      'section',
      { class: 'tutorial glass', hidden: true, role: 'status', 'aria-live': 'polite', 'data-tutorial': '' },
      h(
        'div',
        { class: 'tutorial-head' },
        h('span', { class: 'tutorial-label', i18n: 'tutorial.label' }),
        this.progress,
      ),
      h('div', { class: 'tutorial-body' }, this.art, this.text),
      h('div', { class: 'tutorial-actions' }, this.openBtn, this.skipBtn),
    );
    parent.append(this.el);
    this.d.listen(this.skipBtn, 'click', () => this.finish());
    this.d.listen(this.openBtn, 'click', () => this.onOpenScroll());
  }

  /** Starts on the first run only. */
  maybeStart(): void {
    if (tutorialDone()) return;
    this.active = true;
    this.index = 0;
    this.el.hidden = false;
    this.render();
  }

  private render(): void {
    const s = STEPS[this.index]!;
    this.el.dataset.step = String(this.index + 1);
    bindText(this.text, s.text);
    bindText(this.progress, 'tutorial.progress', { n: this.index + 1 });
    this.art.innerHTML = gestureArt(s.art);
    this.openBtn.hidden = s.jutsu !== null;
    bindText(this.skipBtn, s.jutsu === null ? 'tutorial.done' : 'tutorial.skip');
  }

  /** A jutsu was cast (or reported as unsupported on this device). */
  onJutsu(id: ScrollId): void {
    if (!this.active) return;
    if (STEPS[this.index]!.jutsu === id) this.next();
  }

  /** The scroll was opened. */
  onScrollOpened(): void {
    if (this.active && STEPS[this.index]!.jutsu === null) this.finish();
  }

  private next(): void {
    this.index++;
    if (this.index >= STEPS.length) this.finish();
    else this.render();
  }

  finish(): void {
    this.active = false;
    this.el.hidden = true;
    writeString(KEY, 'done');
  }

  destroy(): void {
    this.d.dispose();
    this.el.remove();
  }
}
