import type { TKey, TParams } from '../../i18n';
import { t } from '../../i18n';
import type { Disposer } from '../dom';
import { h } from '../dom';

/** A settings control that can re-sync itself from external state without being rebuilt. */
export interface Control {
  el: HTMLElement;
  sync(): void;
}

interface FieldOpts {
  label: TKey;
  hint?: TKey;
  stack?: boolean;
  name: string;
}

function field(opts: FieldOpts, control: HTMLElement, labelId: string): HTMLElement {
  return h(
    'div',
    { class: `field${opts.stack ? ' stack' : ''}`, 'data-setting': opts.name },
    h(
      'div',
      { class: 'field-label' },
      h('span', { id: labelId, i18n: opts.label }),
      opts.hint ? h('span', { class: 'field-hint', i18n: opts.hint }) : null,
    ),
    control,
  );
}

let uid = 0;

export function switchControl(
  d: Disposer,
  opts: FieldOpts & { get: () => boolean; set: (v: boolean) => void; disabled?: boolean },
): Control {
  const labelId = `lbl-${++uid}`;
  const btn = h('button', {
    class: 'switch',
    type: 'button',
    role: 'switch',
    'aria-labelledby': labelId,
    disabled: opts.disabled ?? false,
  });
  d.listen(btn, 'click', () => opts.set(!opts.get()));
  const sync = () => btn.setAttribute('aria-checked', String(opts.get()));
  sync();
  return { el: field(opts, btn, labelId), sync };
}

export function segmentedControl<T extends string>(
  d: Disposer,
  opts: FieldOpts & {
    options: readonly { value: T; label: TKey | string; raw?: boolean }[];
    get: () => T;
    set: (v: T) => void;
  },
): Control {
  const labelId = `lbl-${++uid}`;
  const group = h('div', { class: 'segmented', role: 'radiogroup', 'aria-labelledby': labelId });
  const buttons = opts.options.map((o) => {
    const b = o.raw
      ? h('button', { type: 'button', role: 'radio', text: o.label, 'data-value': o.value })
      : h('button', { type: 'button', role: 'radio', i18n: o.label as TKey, 'data-value': o.value });
    d.listen(b, 'click', () => opts.set(o.value));
    d.listen(b, 'keydown', (e: KeyboardEvent) => {
      const i = opts.options.findIndex((x) => x.value === opts.get());
      let next = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % opts.options.length;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
        next = (i - 1 + opts.options.length) % opts.options.length;
      if (next >= 0) {
        e.preventDefault();
        opts.set(opts.options[next]!.value);
        buttons[next]?.focus();
      }
    });
    group.append(b);
    return b;
  });
  const sync = () => {
    const v = opts.get();
    buttons.forEach((b, i) => {
      const on = opts.options[i]!.value === v;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
  };
  sync();
  return { el: field({ ...opts, stack: opts.stack ?? false }, group, labelId), sync };
}

export function rangeControl(
  d: Disposer,
  opts: FieldOpts & {
    min: number;
    max: number;
    step: number;
    get: () => number;
    set: (v: number) => void;
    format: (v: number) => { key: TKey; params: TParams } | string;
  },
): Control {
  const labelId = `lbl-${++uid}`;
  const input = h('input', {
    type: 'range',
    min: opts.min,
    max: opts.max,
    step: opts.step,
    'aria-labelledby': labelId,
  });
  const out = h('output', { 'aria-hidden': 'true' });
  const render = (v: number) => {
    const f = opts.format(v);
    if (typeof f === 'string') {
      out.textContent = f;
      input.setAttribute('aria-valuetext', f);
    } else {
      out.textContent = t(f.key, f.params);
      input.setAttribute('aria-valuetext', out.textContent);
    }
  };
  d.listen(input, 'input', () => {
    const v = Number(input.value);
    render(v);
    opts.set(v);
  });
  const sync = () => {
    const v = opts.get();
    if (document.activeElement !== input) input.value = String(v);
    render(v);
  };
  sync();
  return { el: field(opts, h('div', { class: 'range-row' }, input, out), labelId), sync };
}
