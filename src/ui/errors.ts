import type { TKey } from '../i18n';
import { Disposer, h } from './dom';
import { icons } from './icons';

export type ErrorKind =
  | 'permission'
  | 'notFound'
  | 'inUse'
  | 'overconstrained'
  | 'insecure'
  | 'webgl'
  | 'model'
  | 'contextLost'
  | 'unknown';

export class AppError extends Error {
  constructor(
    readonly kind: ErrorKind,
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
    this.name = 'AppError';
  }
}

/** Maps getUserMedia / WebGL / loader failures onto the error screens. */
export function classifyError(err: unknown): ErrorKind {
  if (err instanceof AppError) return err.kind;
  const name =
    err instanceof Error || (typeof err === 'object' && err !== null && 'name' in err)
      ? String((err as { name: unknown }).name)
      : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'permission';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'notFound';
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'inUse';
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return 'overconstrained';
    case 'SecurityError':
      return 'insecure';
    default:
      return 'unknown';
  }
}

const KEYS: Record<ErrorKind, { title: TKey; desc: TKey }> = {
  permission: { title: 'error.permission.title', desc: 'error.permission.desc' },
  notFound: { title: 'error.notFound.title', desc: 'error.notFound.desc' },
  inUse: { title: 'error.inUse.title', desc: 'error.inUse.desc' },
  overconstrained: { title: 'error.overconstrained.title', desc: 'error.overconstrained.desc' },
  insecure: { title: 'error.insecure.title', desc: 'error.insecure.desc' },
  webgl: { title: 'error.webgl.title', desc: 'error.webgl.desc' },
  model: { title: 'error.model.title', desc: 'error.model.desc' },
  contextLost: { title: 'error.contextLost.title', desc: 'error.contextLost.desc' },
  unknown: { title: 'error.unknown.title', desc: 'error.unknown.desc' },
};

/** Full-screen error with a retry button, in both languages. */
export class ErrorScreen {
  private el: HTMLElement | null = null;
  private d = new Disposer();

  constructor(private readonly parent: HTMLElement) {}

  get visible(): boolean {
    return this.el !== null;
  }

  show(kind: ErrorKind, details: string | null, onRetry: () => void): void {
    this.hide();
    const keys = KEYS[kind];
    const retry = h('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'retry' });
    retry.append(
      h('span', { html: icons.retry, style: 'display:inline-grid' }),
      h('span', { i18n: 'error.retry' }),
    );
    const card = h(
      'div',
      {
        class: 'error-card glass',
        role: 'alertdialog',
        'aria-modal': 'true',
        'aria-labelledby': 'error-title',
      },
      h('div', { class: 'error-icon', html: icons.alert }),
      h('h2', { id: 'error-title', i18n: keys.title }),
      h('p', { i18n: keys.desc }),
      kind === 'permission'
        ? h(
            'ol',
            { class: 'error-steps' },
            h('li', { i18n: 'error.permission.chrome' }),
            h('li', { i18n: 'error.permission.safari' }),
          )
        : null,
      details
        ? h(
            'details',
            { class: 'error-details' },
            h('summary', { i18n: 'error.details' }),
            h('pre', { text: details }),
          )
        : null,
      retry,
    );
    this.el = h('div', { class: 'error-screen', 'data-error': kind }, card);
    this.parent.append(this.el);
    this.d.listen(retry, 'click', () => {
      this.hide();
      onRetry();
    });
    retry.focus({ preventScroll: true });
  }

  hide(): void {
    this.d.dispose();
    this.el?.remove();
    this.el = null;
  }
}
