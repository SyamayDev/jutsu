import type { TKey } from '../i18n';
import { formatNumber, t } from '../i18n';
import { JUTSU_IDS, JUTSU_META } from '../jutsu/meta';
import { creditsBlock } from './credits';
import { Disposer, bindText, h, prefersReducedMotion } from './dom';
import { gestureArt } from './handArt';
import { icons } from './icons';
import { Swirl } from './swirl';

export type LoadStage = 'camera' | 'models' | 'init';

const STAGE_KEY: Record<LoadStage, TKey> = {
  camera: 'start.loading.camera',
  models: 'start.loading.models',
  init: 'start.loading.init',
};

/** Pre-camera screen: title, hand-sign list, begin button, privacy note, phone tip, credits. */
export class StartScreen {
  readonly el: HTMLElement;
  private readonly d = new Disposer();
  private readonly swirl: Swirl;
  private readonly cta: HTMLElement;
  private readonly beginBtn: HTMLButtonElement;
  private progressEl: HTMLElement | null = null;
  private progressFill: HTMLElement | null = null;
  private progressPct: HTMLElement | null = null;
  private progressLabel: HTMLElement | null = null;
  private readonly title: HTMLElement;

  constructor(parent: HTMLElement, onBegin: () => void) {
    this.swirl = new Swirl(prefersReducedMotion());

    const top = JUTSU_META.filter((m) =>
      ['rasenshuriken', 'chidori', 'kageBunshin', 'kawarimi'].includes(m.id),
    );
    const rest = JUTSU_META.filter((m) => !top.includes(m));
    const list = h('ul', { class: 'sign-list', id: 'sign-list' });
    for (const m of top) list.append(this.signRow(m.id));
    const more = h('ul', { class: 'sign-list', id: 'sign-list-more', hidden: true, style: 'margin-top:8px' });
    for (const m of rest) more.append(this.signRow(m.id));

    const moreBtn = h('button', {
      class: 'sign-more',
      type: 'button',
      'aria-expanded': 'false',
      'aria-controls': 'sign-list-more',
    });
    const all = { n: JUTSU_IDS.length };
    const moreLabel = h('span', { i18n: 'start.showAll', i18nArgs: all });
    moreBtn.append(moreLabel, h('span', { html: icons.chevronDown, style: 'display:inline-grid' }));
    this.d.listen(moreBtn, 'click', () => {
      const open = more.hidden;
      more.hidden = !open;
      moreBtn.setAttribute('aria-expanded', String(open));
      if (open) bindText(moreLabel, 'start.showLess');
      else bindText(moreLabel, 'start.showAll', all);
    });

    this.beginBtn = h('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'begin' });
    this.beginBtn.append(
      h('span', { html: icons.camera, style: 'display:inline-grid' }),
      h('span', { i18n: 'start.begin' }),
    );
    this.d.listen(this.beginBtn, 'click', () => onBegin());
    this.cta = h('div', { class: 'start-cta' }, this.beginBtn);

    this.title = h(
      'h1',
      { class: 'start-title' },
      h('span', { class: 'kanji-glow' }, h('span', { class: 'kanji', lang: 'ja', text: '忍術' })),
      h('span', { class: 'latin', text: 'Ninjutsu' }),
    );

    const card = h(
      'section',
      { class: 'start-card glass', 'aria-labelledby': 'start-title' },
      this.title,
      h('p', { class: 'start-tagline', i18n: 'start.tagline' }),
      h(
        'div',
        { class: 'signs' },
        h('h2', { class: 'signs-title', i18n: 'start.signsTitle' }),
        list,
        more,
        moreBtn,
      ),
      this.cta,
      h(
        'div',
        { class: 'notes' },
        h('p', { class: 'note' }, h('span', { html: icons.lock }), h('span', { i18n: 'start.privacy' })),
        h('p', { class: 'note' }, h('span', { html: icons.phone }), h('span', { i18n: 'start.phoneTip' })),
      ),
    );
    this.title.id = 'start-title';

    this.el = h(
      'main',
      { class: 'start', 'data-screen': 'start' },
      this.swirl.canvas,
      h('div', { class: 'start-grain grain', 'aria-hidden': 'true' }),
      h('div', { class: 'start-inner' }, card, creditsBlock('credits')),
    );
    parent.append(this.el);

    this.d.listen(window, 'resize', () => this.layoutSwirl());
    this.layoutSwirl();
    this.swirl.start();
  }

  private signRow(id: (typeof JUTSU_META)[number]['id']): HTMLElement {
    const m = JUTSU_META.find((j) => j.id === id)!;
    return h(
      'li',
      { class: 'sign', style: `--accent:${m.accent}`, 'data-jutsu': m.id },
      h('div', { class: 'sign-art', html: gestureArt(m.id) }),
      h(
        'div',
        { class: 'sign-text' },
        h('div', { class: 'sign-kanji', lang: 'ja', text: m.kanji }),
        h('div', { class: 'sign-name', i18n: m.nameKey }),
        h('div', { class: 'sign-hint', i18n: m.shortKey }),
      ),
    );
  }

  private layoutSwirl(): void {
    this.swirl.resize();
    const r = this.title.getBoundingClientRect();
    if (r.width > 0) {
      this.swirl.setCenter(
        (r.left + r.width / 2) / window.innerWidth,
        (r.top + r.height * 0.4) / window.innerHeight,
      );
    }
  }

  /** Swaps the begin button for a real progress bar. */
  setLoading(stage: LoadStage, progress: number | null): void {
    if (!this.progressEl) {
      this.progressLabel = h('span', {});
      this.progressPct = h('span', { class: 'progress-pct' });
      this.progressFill = h('div', { class: 'progress-fill' });
      this.progressEl = h(
        'div',
        {
          class: 'progress',
          role: 'progressbar',
          'aria-valuemin': '0',
          'aria-valuemax': '100',
          i18nAria: 'start.loading.aria',
          'data-loading': '',
        },
        h('div', { class: 'progress-row' }, this.progressLabel, this.progressPct),
        h('div', { class: 'progress-track' }, this.progressFill),
      );
      this.beginBtn.hidden = true;
      this.cta.append(this.progressEl);
    }
    bindText(this.progressLabel!, STAGE_KEY[stage]);
    if (progress === null) {
      this.progressPct!.textContent = '';
      this.progressEl.removeAttribute('aria-valuenow');
    } else {
      const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
      this.progressFill!.style.width = `${pct}%`;
      this.progressPct!.textContent = `${formatNumber(pct, 0)}%`;
      this.progressEl.setAttribute('aria-valuenow', String(pct));
      this.progressEl.setAttribute('aria-valuetext', `${t(STAGE_KEY[stage])} ${pct}%`);
    }
  }

  /** Back to the idle state (after an error). */
  resetLoading(): void {
    this.progressEl?.remove();
    this.progressEl = null;
    this.beginBtn.hidden = false;
  }

  /** Fades out; the element stays in the DOM until destroy(). */
  leave(): void {
    this.el.classList.add('is-leaving');
    this.el.setAttribute('aria-hidden', 'true');
    this.el.inert = true;
    this.swirl.stop();
  }

  show(): void {
    this.el.classList.remove('is-leaving');
    this.el.removeAttribute('aria-hidden');
    this.el.inert = false;
    this.swirl.start();
    this.resetLoading();
  }

  focusBegin(): void {
    this.beginBtn.focus({ preventScroll: true });
  }

  destroy(): void {
    this.d.dispose();
    this.swirl.destroy();
    this.el.remove();
  }
}
