import { JUTSU_META } from '../../jutsu/meta';
import { creditsBlock } from '../credits';
import { h } from '../dom';
import { gestureArt } from '../handArt';
import { Sheet } from './Sheet';

/** Gesture guide for every jutsu, tips, privacy note, credits and disclaimer. */
export class HelpSheet extends Sheet {
  constructor(host: HTMLElement) {
    super(host, 'help.title', 'help');
  }

  protected render(body: HTMLElement): void {
    const list = h('ul', { class: 'guide-list' });
    for (const m of JUTSU_META) {
      list.append(
        h(
          'li',
          { class: 'guide', style: `--accent:${m.accent}`, 'data-jutsu': m.id },
          h('div', { class: 'sign-art', html: gestureArt(m.id) }),
          h(
            'div',
            { class: 'sign-text' },
            h('div', { class: 'sign-kanji' }, h('span', { class: 'guide-num', text: m.num }), m.kanji),
            h('div', { class: 'sign-name' }, `${m.romaji} · `, h('span', { i18n: m.nameKey })),
            h('p', { i18n: m.gestureKey }),
          ),
        ),
      );
    }

    body.append(
      h('h3', { class: 'section-title', i18n: 'help.howTitle' }),
      h('p', { class: 'prose', i18n: 'help.direction' }),
      list,
      h('h3', { class: 'section-title', i18n: 'help.tipsTitle' }),
      h(
        'ul',
        { class: 'tips' },
        h('li', { i18n: 'help.tip.light' }),
        h('li', { i18n: 'help.tip.frame' }),
        h('li', { i18n: 'help.tip.slow' }),
        h('li', { i18n: 'help.tip.background' }),
        h('li', { i18n: 'help.tip.one' }),
        h('li', { i18n: 'help.tip.face' }),
        h('li', { i18n: 'start.phoneTip' }),
      ),
      h('h3', { class: 'section-title', i18n: 'help.privacyTitle' }),
      h('div', { class: 'prose' }, h('p', { i18n: 'start.privacy' }), h('p', { i18n: 'help.debug' })),
      h('h3', { class: 'section-title', i18n: 'help.creditsTitle' }),
      creditsBlock('prose credits-help'),
    );
  }
}
