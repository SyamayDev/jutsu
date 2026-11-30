import { readString, writeString } from '../app/storage';
import { en } from './en';
import { id, type Dict } from './id';

export type Lang = 'id' | 'en';
export type TKey = keyof Dict;
export type TParams = Record<string, string | number>;

const DICTS: Record<Lang, Dict> = { id, en };
const LANG_KEY = 'lang';

let current: Lang = 'en';
const listeners = new Set<(lang: Lang) => void>();

/** Stored choice wins; otherwise `navigator.language` starting with "id" → Indonesian, else English. */
export function detectLang(stored: string | null, navLanguage: string | undefined): Lang {
  if (stored === 'id' || stored === 'en') return stored;
  return navLanguage?.toLowerCase().startsWith('id') ? 'id' : 'en';
}

export function initLang(): Lang {
  current = detectLang(readString(LANG_KEY), globalThis.navigator?.language);
  if (typeof document !== 'undefined') document.documentElement.lang = current;
  return current;
}

export function getLang(): Lang {
  return current;
}

export function formatNumber(n: number, maxFractionDigits = 1): string {
  return new Intl.NumberFormat(current === 'id' ? 'id-ID' : 'en-US', {
    maximumFractionDigits: maxFractionDigits,
  }).format(n);
}

export function t(key: TKey, params?: TParams): string {
  const text = DICTS[current][key] ?? key;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => {
    const v = params[name];
    if (v === undefined) return m;
    return typeof v === 'number' ? formatNumber(v) : v;
  });
}

/**
 * Re-applies every `data-i18n*` binding under `root`:
 *  - data-i18n        → textContent
 *  - data-i18n-aria   → aria-label
 *  - data-i18n-title  → title
 *  - data-i18n-args   → JSON params for the keys above
 */
export function applyTranslations(root: ParentNode = document): void {
  const nodes = root.querySelectorAll<HTMLElement>('[data-i18n],[data-i18n-aria],[data-i18n-title]');
  for (const el of nodes) translateElement(el);
  if (root instanceof HTMLElement && (root.dataset.i18n || root.dataset.i18nAria || root.dataset.i18nTitle)) {
    translateElement(root);
  }
}

function translateElement(el: HTMLElement): void {
  let params: TParams | undefined;
  if (el.dataset.i18nArgs) {
    try {
      params = JSON.parse(el.dataset.i18nArgs) as TParams;
    } catch {
      params = undefined;
    }
  }
  const { i18n, i18nAria, i18nTitle } = el.dataset;
  if (i18n && isKey(i18n)) el.textContent = t(i18n, params);
  if (i18nAria && isKey(i18nAria)) el.setAttribute('aria-label', t(i18nAria, params));
  if (i18nTitle && isKey(i18nTitle)) el.title = t(i18nTitle, params);
}

export function isKey(k: string): k is TKey {
  return Object.prototype.hasOwnProperty.call(id, k);
}

/** Switches language instantly: updates <html lang>, all bound DOM text, then listeners. */
export function setLang(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  writeString(LANG_KEY, lang);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    applyTranslations(document);
    const meta = document.querySelector('meta[name="description"]');
    meta?.setAttribute('content', t('meta.description'));
  }
  for (const fn of [...listeners]) fn(lang);
}

export function onLangChange(fn: (lang: Lang) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export const dictionaries = DICTS;
