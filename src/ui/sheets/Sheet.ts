import type { TKey } from '../../i18n';
import { Disposer, focusables, h } from '../dom';
import { icons } from '../icons';

let idCounter = 0;

/**
 * Modal panel: bottom sheet on phones, centred panel on desktop. Focus is trapped
 * inside, Esc / backdrop click / close button dismiss it, focus returns to the
 * opener. Every listener is registered on a Disposer and removed on close, so
 * opening and closing repeatedly never stacks handlers.
 */
export abstract class Sheet {
  /** Only one sheet is open at a time. */
  private static current: Sheet | null = null;
  protected backdrop: HTMLElement | null = null;
  protected panel: HTMLElement | null = null;
  protected body: HTMLElement | null = null;
  private readonly disposer = new Disposer();
  private opener: HTMLElement | null = null;
  private closeTimer = 0;
  readonly name: string;

  constructor(
    protected readonly host: HTMLElement,
    private readonly titleKey: TKey,
    name: string,
  ) {
    this.name = name;
  }

  static openSheet(): Sheet | null {
    return Sheet.current;
  }

  get isOpen(): boolean {
    return this.backdrop !== null;
  }

  open(): void {
    if (this.isOpen) return;
    if (Sheet.current && Sheet.current !== this) Sheet.current.close(false);
    Sheet.current = this;
    window.clearTimeout(this.closeTimer);
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const titleId = `sheet-title-${++idCounter}`;
    const closeBtn = h('button', {
      class: 'icon-btn sheet-close',
      type: 'button',
      i18nAria: 'nav.close',
      html: icons.close,
    });
    this.body = h('div', { class: 'sheet-body' });
    this.panel = h(
      'div',
      {
        class: `sheet sheet-${this.name}`,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': titleId,
        'data-sheet': this.name,
      },
      h(
        'div',
        { class: 'sheet-head' },
        h('h2', { class: 'sheet-title', id: titleId, i18n: this.titleKey }),
        closeBtn,
      ),
      this.body,
    );
    this.backdrop = h('div', { class: 'sheet-backdrop' }, this.panel);
    this.render(this.body, this.disposer);
    this.host.append(this.backdrop);

    // Force a style flush so the open transition runs.
    void this.backdrop.offsetHeight;
    this.backdrop.classList.add('is-open');

    this.disposer.listen(closeBtn, 'click', () => this.close());
    this.disposer.listen(this.backdrop, 'pointerdown', (e: PointerEvent) => {
      if (e.target === this.backdrop) this.close();
    });
    this.disposer.listen(document, 'keydown', (e: KeyboardEvent) => this.onKey(e));

    const first = focusables(this.body)[0] ?? closeBtn;
    first.focus({ preventScroll: true });
    this.onOpened();
  }

  close(restoreFocus = true): void {
    if (!this.backdrop) return;
    const backdrop = this.backdrop;
    this.disposer.dispose();
    this.onClosed();
    this.backdrop = null;
    this.panel = null;
    this.body = null;
    if (Sheet.current === this) Sheet.current = null;
    backdrop.classList.remove('is-open');
    this.closeTimer = window.setTimeout(() => backdrop.remove(), 320);
    if (restoreFocus && this.opener?.isConnected) this.opener.focus({ preventScroll: true });
    this.opener = null;
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  destroy(): void {
    this.close(false);
    window.clearTimeout(this.closeTimer);
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.panel) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = focusables(this.panel);
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !this.panel.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !this.panel.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  }

  /** Builds the body. Register listeners on `d` so they are removed on close. */
  protected abstract render(body: HTMLElement, d: Disposer): void;

  protected onOpened(): void {}

  protected onClosed(): void {}
}

export function currentSheet(): Sheet | null {
  return Sheet.openSheet();
}
