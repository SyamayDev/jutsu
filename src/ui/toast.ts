import type { TKey, TParams } from '../i18n';
import { h } from './dom';

interface ActiveToast {
  el: HTMLElement;
  sig: string;
  timer: number;
}

/** Short messages in an aria-live region. Text stays bound to i18n, so it follows language switches. */
export class Toaster {
  readonly el: HTMLElement;
  private active: ActiveToast[] = [];

  constructor(parent: HTMLElement) {
    this.el = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'false' });
    parent.append(this.el);
  }

  show(key: TKey, params?: TParams, ms = 2600): void {
    const sig = key + JSON.stringify(params ?? {});
    const existing = this.active.find((a) => a.sig === sig);
    if (existing) {
      window.clearTimeout(existing.timer);
      existing.timer = window.setTimeout(() => this.dismiss(existing), ms);
      return;
    }
    const el = h('div', { class: 'toast glass', i18n: key, i18nArgs: params });
    this.el.append(el);
    const toast: ActiveToast = { el, sig, timer: 0 };
    toast.timer = window.setTimeout(() => this.dismiss(toast), ms);
    this.active.push(toast);
    while (this.active.length > 3) this.dismiss(this.active[0]!);
  }

  private dismiss(toast: ActiveToast): void {
    const i = this.active.indexOf(toast);
    if (i < 0) return;
    this.active.splice(i, 1);
    window.clearTimeout(toast.timer);
    toast.el.classList.add('is-leaving');
    window.setTimeout(() => toast.el.remove(), 260);
  }

  destroy(): void {
    for (const t of this.active) window.clearTimeout(t.timer);
    this.active = [];
    this.el.remove();
  }
}
