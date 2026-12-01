import { JUTSU_IDS, JUTSU_META } from '../../jutsu/meta';
import type { Capabilities } from '../../modes/challenge';
import { MASTERY_THRESHOLD, type MasteryStore } from '../../modes/mastery';
import type { Disposer } from '../dom';
import { h } from '../dom';
import { gestureArt } from '../handArt';
import { Sheet } from './Sheet';

/**
 * Jutsu Scroll: every jutsu (and the clone combo) with its kanji, romaji,
 * name, gesture, mastery status and use count, plus "x/N mastered". A small
 * celebration plays once everything is mastered.
 */
export class ScrollSheet extends Sheet {
  private list: HTMLElement | null = null;
  private header: HTMLElement | null = null;

  constructor(
    host: HTMLElement,
    private readonly mastery: MasteryStore,
    private readonly caps: () => Capabilities,
    private readonly onOpen: () => void,
  ) {
    super(host, 'scroll.title', 'scroll');
  }

  protected render(body: HTMLElement, d: Disposer): void {
    this.header = h('div', { class: 'scroll-head' });
    this.list = h('ul', { class: 'guide-list scroll-list' });
    body.append(this.header, this.list);
    this.fill();
    d.add(this.mastery.subscribe(() => this.fill()));
  }

  protected override onOpened(): void {
    this.onOpen();
  }

  private fill(): void {
    if (!this.header || !this.list) return;
    const done = this.mastery.masteredCount();
    const all = this.mastery.allMastered;
    this.header.replaceChildren(
      h(
        'div',
        { class: 'scroll-progress' },
        h('span', {
          class: 'scroll-count',
          i18n: 'scroll.progress',
          i18nArgs: { x: done, n: JUTSU_IDS.length },
          'data-mastered': String(done),
        }),
        h(
          'div',
          { class: 'progress-track' },
          h('div', { class: 'progress-fill', style: `width:${(done / JUTSU_IDS.length) * 100}%` }),
        ),
      ),
      h('p', { class: 'prose scroll-rule', i18n: 'scroll.rule', i18nArgs: { n: MASTERY_THRESHOLD } }),
    );
    if (all) {
      this.header.append(
        h('div', { class: 'scroll-celebrate', role: 'status' }, h('span', { i18n: 'scroll.allMastered' })),
      );
    }
    const caps = this.caps();
    this.list.replaceChildren(
      ...JUTSU_META.map((m) => {
        const mastered = this.mastery.mastered(m.id);
        const uses = this.mastery.count(m.id);
        const missing = m.requires.find((r) => !caps[r]);
        return h(
          'li',
          {
            class: `guide scroll-item${mastered ? ' is-mastered' : ''}`,
            style: `--accent:${m.accent}`,
            'data-jutsu': m.id,
          },
          h('div', { class: 'sign-art', html: gestureArt(m.id) }),
          h(
            'div',
            { class: 'sign-text' },
            h('div', { class: 'sign-kanji' }, h('span', { class: 'guide-num', text: m.num }), m.kanji),
            h('div', { class: 'sign-name' }, `${m.romaji} · `, h('span', { i18n: m.nameKey })),
            h('p', { i18n: m.gestureKey }),
            missing
              ? h('p', {
                  class: 'scroll-warn',
                  i18n: missing === 'face' ? 'scroll.needsFace' : 'scroll.needsSegmentation',
                })
              : null,
            h(
              'div',
              { class: 'scroll-meta' },
              h('span', {
                class: `scroll-status${mastered ? ' ok' : ''}`,
                i18n: mastered ? 'scroll.mastered' : 'scroll.notMastered',
                'data-status': mastered ? 'mastered' : 'learning',
              }),
              h('span', { class: 'scroll-uses', i18n: 'scroll.uses', i18nArgs: { n: uses } }),
              m.id === 'combo' ? h('span', { class: 'scroll-bonus', i18n: 'scroll.bonus' }) : null,
            ),
          ),
        );
      }),
    );
  }

  protected override onClosed(): void {
    this.list = null;
    this.header = null;
  }
}
