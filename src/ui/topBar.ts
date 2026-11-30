import type { Lang } from '../i18n';
import { getLang, onLangChange } from '../i18n';
import { Disposer, h } from './dom';
import { icons } from './icons';

export interface TopBarHandlers {
  onLang(lang: Lang): void;
  onHelp(): void;
  onSound(): void;
  onSettings(): void;
  /** Five quick taps on the logo. */
  onSecretTap(): void;
}

/** Logo (left) and language / help / sound / settings (right). */
export class TopBar {
  readonly el: HTMLElement;
  private readonly d = new Disposer();
  private readonly soundBtn: HTMLButtonElement;
  private readonly langBtns: Record<Lang, HTMLButtonElement>;
  private taps: number[] = [];

  constructor(parent: HTMLElement, handlers: TopBarHandlers) {
    const logo = h('button', { class: 'logo', type: 'button', i18nAria: 'nav.logo', text: '忍' });
    const id = h('button', { type: 'button', lang: 'id', text: 'ID', 'aria-label': 'Bahasa Indonesia' });
    const en = h('button', { type: 'button', lang: 'en', text: 'EN', 'aria-label': 'English' });
    this.langBtns = { id, en };
    const lang = h('div', { class: 'lang', role: 'group', i18nAria: 'nav.language' }, id, en);
    const help = h('button', { class: 'icon-btn', type: 'button', i18nAria: 'nav.help', html: icons.help });
    this.soundBtn = h('button', {
      class: 'icon-btn',
      type: 'button',
      i18nAria: 'nav.sound',
      'data-action': 'sound',
    });
    const settings = h('button', {
      class: 'icon-btn',
      type: 'button',
      i18nAria: 'nav.settings',
      html: icons.gear,
    });
    help.dataset.action = 'help';
    settings.dataset.action = 'settings';

    this.el = h(
      'header',
      { class: 'topbar' },
      logo,
      h('div', { class: 'topbar-actions' }, lang, help, this.soundBtn, settings),
    );
    parent.append(this.el);

    this.d.listen(id, 'click', () => handlers.onLang('id'));
    this.d.listen(en, 'click', () => handlers.onLang('en'));
    this.d.listen(help, 'click', () => handlers.onHelp());
    this.d.listen(settings, 'click', () => handlers.onSettings());
    this.d.listen(this.soundBtn, 'click', () => handlers.onSound());
    this.d.listen(logo, 'click', () => {
      const now = performance.now();
      this.taps = this.taps.filter((t) => now - t < 2000);
      this.taps.push(now);
      if (this.taps.length >= 5) {
        this.taps = [];
        handlers.onSecretTap();
      }
    });
    this.d.add(onLangChange((l) => this.setLang(l)));
    this.setLang(getLang());
  }

  setLang(lang: Lang): void {
    this.langBtns.id.setAttribute('aria-pressed', String(lang === 'id'));
    this.langBtns.en.setAttribute('aria-pressed', String(lang === 'en'));
  }

  setSound(on: boolean): void {
    this.soundBtn.setAttribute('aria-pressed', String(on));
    this.soundBtn.innerHTML = on ? icons.soundOn : icons.soundOff;
  }

  setStage(onStage: boolean): void {
    this.el.classList.toggle('on-stage', onStage);
  }

  destroy(): void {
    this.d.dispose();
    this.el.remove();
  }
}
