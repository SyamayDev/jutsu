import { formatNumber } from '../../i18n';
import { jutsuMeta, type JutsuId } from '../../jutsu/meta';
import type { Exam } from '../../modes/challenge';
import { Disposer, bindText, h } from '../dom';
import { gestureArt } from '../handArt';
import { icons } from '../icons';
import { Sheet } from './Sheet';

export function formatTime(ms: number): string {
  return `${formatNumber(ms / 1000, 1)} s`;
}

/** Chūnin Exam: rules, ranks and best record; afterwards the result. */
export class ExamSheet extends Sheet {
  constructor(
    host: HTMLElement,
    private readonly exam: Exam,
    private readonly onStart: () => void,
  ) {
    super(host, 'exam.title', 'exam');
  }

  protected render(body: HTMLElement, d: Disposer): void {
    const s = this.exam.state;
    if (s.phase === 'done') {
      body.append(
        h('h3', { class: 'section-title', i18n: 'exam.resultTitle' }),
        h(
          'div',
          { class: 'exam-result', 'data-exam-result': s.rank },
          h('div', { class: `exam-rank rank-${s.rank}`, text: s.rank, 'aria-label': `Rank ${s.rank}` }),
          h(
            'dl',
            { class: 'exam-stats' },
            h('dt', { i18n: 'exam.totalTime' }),
            h('dd', { text: formatTime(s.total), 'data-exam-total': String(Math.round(s.total)) }),
            h('dt', { i18n: 'exam.best' }),
            h('dd', { text: s.best !== null ? formatTime(s.best) : '—' }),
          ),
          s.newRecord
            ? h('p', { class: 'exam-new', i18n: 'exam.newRecord' })
            : h('p', { class: 'exam-new', i18n: 'exam.passed' }),
        ),
      );
    } else {
      body.append(
        h('p', { class: 'prose', i18n: 'exam.intro' }),
        h('p', { class: 'prose exam-ranks', i18n: 'exam.ranks' }),
        h(
          'p',
          { class: 'prose' },
          h('span', { i18n: 'exam.best' }),
          ': ',
          this.exam.best !== null
            ? h('strong', { text: formatTime(this.exam.best) })
            : h('span', { i18n: 'exam.noBest' }),
        ),
      );
    }
    const start = h('button', {
      class: 'btn btn-primary exam-start',
      type: 'button',
      'data-action': 'exam-start',
    });
    start.append(
      h('span', { html: icons.exam, style: 'display:inline-grid' }),
      h('span', { i18n: s.phase === 'done' ? 'exam.again' : 'exam.start' }),
    );
    d.listen(start, 'click', () => {
      this.close(false);
      this.onStart();
    });
    body.append(h('div', { class: 'exam-actions' }, start));
  }
}

/** Floating card during the exam: "Perform: <kanji>", hint, running timer, step n/5. */
export class ExamCard {
  readonly el: HTMLElement;
  private readonly d = new Disposer();
  private readonly kanji: HTMLElement;
  private readonly name: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly art: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly step: HTMLElement;
  private target: JutsuId | null = null;

  constructor(parent: HTMLElement, onCancel: () => void) {
    this.kanji = h('div', { class: 'exam-kanji', lang: 'ja' });
    this.name = h('div', { class: 'exam-name' });
    this.hint = h('div', { class: 'exam-hint' });
    this.art = h('div', { class: 'sign-art exam-art' });
    this.timer = h('div', { class: 'exam-timer', 'aria-live': 'off' });
    this.step = h('div', { class: 'exam-step' });
    const cancel = h('button', {
      class: 'icon-btn exam-cancel',
      type: 'button',
      i18nAria: 'exam.cancel',
      html: icons.close,
    });
    this.d.listen(cancel, 'click', () => onCancel());
    this.el = h(
      'section',
      { class: 'exam-card glass', hidden: true, role: 'status', 'data-exam-card': '' },
      h('div', { class: 'exam-top' }, this.step, this.timer, cancel),
      h(
        'div',
        { class: 'exam-body' },
        this.art,
        h(
          'div',
          {},
          h('div', { class: 'exam-perform', i18n: 'exam.perform' }),
          this.kanji,
          this.name,
          this.hint,
        ),
      ),
    );
    parent.append(this.el);
  }

  show(target: JutsuId, index: number): void {
    this.el.hidden = false;
    this.el.dataset.examTarget = target;
    if (this.target !== target) {
      this.target = target;
      const m = jutsuMeta(target);
      this.el.style.setProperty('--accent', m.accent);
      this.kanji.textContent = m.kanji;
      bindText(this.name, m.nameKey);
      bindText(this.hint, m.shortKey);
      this.art.innerHTML = gestureArt(target);
      // Restart the entrance animation for each new card.
      this.el.classList.remove('is-next');
      void this.el.offsetWidth;
      this.el.classList.add('is-next');
    }
    bindText(this.step, 'exam.step', { n: index + 1 });
  }

  setTime(ms: number): void {
    this.timer.textContent = formatTime(ms);
  }

  hide(): void {
    this.el.hidden = true;
    this.target = null;
  }

  destroy(): void {
    this.d.dispose();
    this.el.remove();
  }
}
