import { Disposer, h } from '../ui/dom';

export interface DebugSection {
  title: string;
  rows: [string, string][];
}

export interface DebugButton {
  label: string;
  title?: string;
  onClick: () => void;
}

/**
 * Developer overlay (English only). Shows render/inference FPS, model timings,
 * quality tier, delegate, hands and gesture/jutsu state, plus simulator and
 * landmark-recorder buttons. Refreshed ~5×/s.
 */
export class DebugPanel {
  readonly el: HTMLElement;
  private readonly body: HTMLElement;
  private readonly buttons: HTMLElement;
  private readonly d = new Disposer();
  private last = 0;
  private collapsed = false;

  constructor(parent: HTMLElement) {
    const toggle = h('button', {
      class: 'debug-toggle',
      type: 'button',
      text: 'debug ▾',
      'aria-expanded': 'true',
    });
    this.body = h('div', { class: 'debug-body' });
    this.buttons = h('div', { class: 'debug-buttons' });
    this.el = h('aside', { class: 'debug-panel', 'data-debug-panel': '' }, toggle, this.body, this.buttons);
    parent.append(this.el);
    this.d.listen(toggle, 'click', () => {
      this.collapsed = !this.collapsed;
      this.body.hidden = this.collapsed;
      this.buttons.hidden = this.collapsed;
      toggle.textContent = this.collapsed ? 'debug ▸' : 'debug ▾';
      toggle.setAttribute('aria-expanded', String(!this.collapsed));
    });
  }

  setButtons(list: DebugButton[]): void {
    this.buttons.replaceChildren(
      ...list.map((b) => {
        const el = h('button', {
          type: 'button',
          text: b.label,
          title: b.title ?? b.label,
          'data-debug-btn': b.label,
        });
        this.d.listen(el, 'click', () => b.onClick());
        return el;
      }),
    );
  }

  update(now: number, sections: () => DebugSection[]): void {
    if (this.collapsed || now - this.last < 200) return;
    this.last = now;
    const frag = document.createDocumentFragment();
    for (const s of sections()) {
      frag.append(h('div', { class: 'debug-title', text: s.title }));
      for (const [k, v] of s.rows) {
        frag.append(h('div', { class: 'debug-row' }, h('span', { text: k }), h('span', { text: v })));
      }
    }
    this.body.replaceChildren(frag);
  }

  destroy(): void {
    this.d.dispose();
    this.el.remove();
  }
}
