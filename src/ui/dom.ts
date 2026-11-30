import type { TKey, TParams } from '../i18n';
import { t } from '../i18n';

type Child = Node | string | null | undefined | false;

export interface HAttrs {
  class?: string;
  /** Text bound to an i18n key (kept in sync on language change). */
  i18n?: TKey;
  i18nAria?: TKey;
  i18nTitle?: TKey;
  i18nArgs?: TParams;
  text?: string;
  html?: string;
  [attr: string]: unknown;
}

/** Tiny DOM builder. Static SVG strings may go through `html`; user text never does. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: HAttrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    switch (k) {
      case 'class':
        el.className = String(v);
        break;
      case 'i18n':
        el.dataset.i18n = String(v);
        break;
      case 'i18nAria':
        el.dataset.i18nAria = String(v);
        break;
      case 'i18nTitle':
        el.dataset.i18nTitle = String(v);
        break;
      case 'i18nArgs':
        el.dataset.i18nArgs = JSON.stringify(v);
        break;
      case 'text':
        el.textContent = String(v);
        break;
      case 'html':
        el.innerHTML = String(v);
        break;
      default:
        if (k.startsWith('on') && typeof v === 'function') {
          el.addEventListener(k.slice(2), v as EventListener);
        } else {
          el.setAttribute(k, v === true ? '' : String(v));
        }
    }
  }
  // Resolve i18n bindings immediately so the element is correct before insertion.
  const params = attrs.i18nArgs;
  if (attrs.i18n) el.textContent = t(attrs.i18n, params);
  if (attrs.i18nAria) el.setAttribute('aria-label', t(attrs.i18nAria, params));
  if (attrs.i18nTitle) el.title = t(attrs.i18nTitle, params);
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

/** Updates the i18n binding of an existing element. */
export function bindText(el: HTMLElement, key: TKey, params?: TParams): void {
  el.dataset.i18n = key;
  if (params) el.dataset.i18nArgs = JSON.stringify(params);
  else delete el.dataset.i18nArgs;
  el.textContent = t(key, params);
}

export function bindAria(el: HTMLElement, key: TKey, params?: TParams): void {
  el.dataset.i18nAria = key;
  if (params) el.dataset.i18nArgs = JSON.stringify(params);
  el.setAttribute('aria-label', t(key, params));
}

export const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => !el.hasAttribute('hidden') && el.getClientRects().length > 0,
  );
}

export function prefersReducedMotion(): boolean {
  try {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  } catch {
    return false;
  }
}

/** Collects disposers so components can tear down every listener in `destroy()`. */
export class Disposer {
  private fns: (() => void)[] = [];

  add(fn: () => void): void {
    this.fns.push(fn);
  }

  listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement | Document | Window,
    type: K | string,
    fn: (e: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, fn as EventListener, opts);
    this.fns.push(() => target.removeEventListener(type, fn as EventListener, opts));
  }

  dispose(): void {
    for (const fn of this.fns.splice(0).reverse()) fn();
  }
}
