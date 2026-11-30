import { h } from './dom';

export const AUTHOR_URL = 'https://github.com/SyamayDev';
export const ORIGINAL_URL = 'https://rasenshuriken.vercel.app/';

/** "Made by …", "Inspired by …" and the fan-project disclaimer. */
export function creditsBlock(className = 'credits'): HTMLElement {
  return h(
    'div',
    { class: className },
    h(
      'p',
      {},
      h('span', { i18n: 'credits.madeBy' }),
      ' ',
      h(
        'a',
        { href: AUTHOR_URL, target: '_blank', rel: 'noopener noreferrer' },
        'Syahril Maimubdy (SyamayDev)',
      ),
    ),
    h(
      'p',
      {},
      h('span', { i18n: 'credits.inspired' }),
      ' ',
      h(
        'a',
        { href: ORIGINAL_URL, target: '_blank', rel: 'noopener noreferrer' },
        'rasenshuriken.vercel.app',
      ),
    ),
    h('p', { class: 'disclaimer', i18n: 'credits.disclaimer' }),
  );
}
