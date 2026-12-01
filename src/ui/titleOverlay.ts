import type { TitleId } from '../jutsu/meta';
import { titleMeta } from '../jutsu/meta';
import { h } from './dom';

const SHOW_MS = 1600;
const REPEAT_IDLE_MS = 3000;

/**
 * Jutsu title card: big kanji with an ink-like reveal (CSS mask), romaji,
 * then the name in the active language. 1.6 s each, queued. A title is shown
 * the first time a jutsu fires, or again after it has been idle ≥ 3 s.
 */
export class TitleOverlay {
  readonly el: HTMLElement;
  private queue: TitleId[] = [];
  private current: { id: TitleId; until: number } | null = null;
  private readonly lastSeen = new Map<TitleId, number>();
  enabled = true;

  constructor(parent: HTMLElement) {
    this.el = h('div', { class: 'title-overlay', 'aria-live': 'polite', 'data-title-overlay': '' });
    parent.append(this.el);
  }

  /** Marks a jutsu as still running (resets its idle clock). */
  touch(id: TitleId, now: number): void {
    this.lastSeen.set(id, now);
  }

  /** Requests the title for `id`; ignored if it ran within the last 3 s. */
  request(id: TitleId, now: number): void {
    const last = this.lastSeen.get(id);
    this.lastSeen.set(id, now);
    if (!this.enabled) return;
    if (last !== undefined && now - last < REPEAT_IDLE_MS) return;
    if (this.queue.includes(id) || this.current?.id === id) return;
    this.queue.push(id);
  }

  update(now: number): void {
    if (this.current && now >= this.current.until) {
      this.el.replaceChildren();
      this.current = null;
    }
    if (!this.current && this.queue.length > 0) {
      const id = this.queue.shift()!;
      this.current = { id, until: now + SHOW_MS };
      this.render(id);
    }
  }

  private render(id: TitleId): void {
    const m = titleMeta(id);
    const card = h(
      'div',
      { class: 'title-card', style: `--accent:${m.accent}`, 'data-title': id },
      h('div', { class: 'title-kanji', lang: 'ja', text: m.kanji }),
      h('div', { class: 'title-romaji', text: m.romaji.replace(/^Rasengan → /, '') }),
      h('div', { class: 'title-name', i18n: m.nameKey }),
    );
    this.el.replaceChildren(card);
  }

  clear(): void {
    this.queue = [];
    this.current = null;
    this.el.replaceChildren();
  }

  destroy(): void {
    this.el.remove();
  }
}
