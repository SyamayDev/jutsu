import type { Facing, QualitySetting, Sensitivity, SettingsStore } from '../../app/settings';
import { CLONE_RANGE, KAWARIMI_RANGE } from '../../app/settings';
import type { Lang, TKey } from '../../i18n';
import { getLang, onLangChange, setLang, t } from '../../i18n';
import type { Disposer } from '../dom';
import { h } from '../dom';
import type { Control } from './controls';
import { rangeControl, segmentedControl, switchControl } from './controls';
import { Sheet } from './Sheet';

export type TierName = 'low' | 'medium' | 'high';

export interface SettingsContext {
  settings: SettingsStore;
  /** Tier actually in use (null before the engine runs). */
  currentTier(): TierName | null;
  listCameras(): Promise<MediaDeviceInfo[]>;
  resetAll(): void;
  canVibrate: boolean;
}

const TIER_KEY: Record<TierName, TKey> = {
  low: 'settings.quality.low',
  medium: 'settings.quality.medium',
  high: 'settings.quality.high',
};

export class SettingsSheet extends Sheet {
  private controls: Control[] = [];
  private tierHint: HTMLElement | null = null;

  constructor(
    host: HTMLElement,
    private readonly ctx: SettingsContext,
  ) {
    super(host, 'settings.title', 'settings');
  }

  protected render(body: HTMLElement, d: Disposer): void {
    const s = this.ctx.settings;
    const get = () => s.get();
    this.controls = [];
    const add = (c: Control) => {
      this.controls.push(c);
      return c.el;
    };

    // General
    body.append(h('h3', { class: 'section-title', i18n: 'settings.section.general' }));
    body.append(
      add(
        segmentedControl<Lang>(d, {
          name: 'language',
          label: 'settings.language',
          options: [
            { value: 'id', label: 'Indonesia', raw: true },
            { value: 'en', label: 'English', raw: true },
          ],
          get: () => getLang(),
          set: (v) => setLang(v),
        }),
      ),
      add(
        switchControl(d, {
          name: 'sound',
          label: 'settings.sound',
          get: () => get().sound,
          set: (v) => s.set({ sound: v }),
        }),
      ),
      add(
        rangeControl(d, {
          name: 'volume',
          label: 'settings.volume',
          min: 0,
          max: 100,
          step: 5,
          get: () => Math.round(get().volume * 100),
          set: (v) => s.set({ volume: v / 100 }),
          format: (v) => `${v}%`,
        }),
      ),
    );
    const quality = segmentedControl<QualitySetting>(d, {
      name: 'quality',
      label: 'settings.quality',
      stack: true,
      options: [
        { value: 'auto', label: 'settings.quality.auto' },
        { value: 'low', label: 'settings.quality.low' },
        { value: 'medium', label: 'settings.quality.medium' },
        { value: 'high', label: 'settings.quality.high' },
      ],
      get: () => get().quality,
      set: (v) => s.set({ quality: v }),
    });
    this.tierHint = h('span', { class: 'field-hint', 'data-tier-hint': '' });
    quality.el.querySelector('.field-label')?.append(this.tierHint);
    body.append(add(quality));

    // Camera
    body.append(h('h3', { class: 'section-title', i18n: 'settings.section.camera' }));
    body.append(
      add(
        segmentedControl<Facing>(d, {
          name: 'facing',
          label: 'settings.camera',
          options: [
            { value: 'user', label: 'settings.camera.front' },
            { value: 'environment', label: 'settings.camera.back' },
          ],
          get: () => get().facing,
          // Switching camera restores the conventional mirror default for it.
          set: (v) => {
            if (v !== get().facing) s.set({ facing: v, deviceId: null, mirror: v === 'user' });
          },
        }),
      ),
    );
    const deviceSlot = h('div', { 'data-device-slot': '' });
    body.append(deviceSlot);
    void this.fillDevices(deviceSlot, d);
    body.append(
      add(
        switchControl(d, {
          name: 'mirror',
          label: 'settings.mirror',
          hint: 'settings.mirror.hint',
          get: () => get().mirror,
          set: (v) => s.set({ mirror: v }),
        }),
      ),
    );

    // Display
    body.append(h('h3', { class: 'section-title', i18n: 'settings.section.display' }));
    body.append(
      add(
        switchControl(d, {
          name: 'showSkeleton',
          label: 'settings.skeleton',
          get: () => get().showSkeleton,
          set: (v) => s.set({ showSkeleton: v }),
        }),
      ),
      add(
        switchControl(d, {
          name: 'showHud',
          label: 'settings.hud',
          get: () => get().showHud,
          set: (v) => s.set({ showHud: v }),
        }),
      ),
      add(
        switchControl(d, {
          name: 'showTitles',
          label: 'settings.titles',
          get: () => get().showTitles,
          set: (v) => s.set({ showTitles: v }),
        }),
      ),
      add(
        switchControl(d, {
          name: 'reduceFlash',
          label: 'settings.reduceFlash',
          hint: 'settings.reduceFlash.hint',
          get: () => get().reduceFlash,
          set: (v) => s.set({ reduceFlash: v }),
        }),
      ),
      add(
        switchControl(d, {
          name: 'vibration',
          label: 'settings.vibration',
          hint: this.ctx.canVibrate ? undefined : 'settings.vibration.unsupported',
          disabled: !this.ctx.canVibrate,
          get: () => get().vibration && this.ctx.canVibrate,
          set: (v) => s.set({ vibration: v }),
        }),
      ),
    );

    // Gestures
    body.append(h('h3', { class: 'section-title', i18n: 'settings.section.gestures' }));
    body.append(
      add(
        segmentedControl<Sensitivity>(d, {
          name: 'sensitivity',
          label: 'settings.sensitivity',
          hint: 'settings.sensitivity.hint',
          stack: true,
          options: [
            { value: 'relaxed', label: 'settings.sensitivity.relaxed' },
            { value: 'normal', label: 'settings.sensitivity.normal' },
            { value: 'strict', label: 'settings.sensitivity.strict' },
          ],
          get: () => get().sensitivity,
          set: (v) => s.set({ sensitivity: v }),
        }),
      ),
      add(
        switchControl(d, {
          name: 'swapHands',
          label: 'settings.swapHands',
          hint: 'settings.swapHands.hint',
          get: () => get().swapHands,
          set: (v) => s.set({ swapHands: v }),
        }),
      ),
    );

    // Jutsu
    body.append(h('h3', { class: 'section-title', i18n: 'settings.section.jutsu' }));
    body.append(
      add(
        rangeControl(d, {
          name: 'kawarimiSec',
          label: 'settings.kawarimiDuration',
          min: KAWARIMI_RANGE.min,
          max: KAWARIMI_RANGE.max,
          step: 1,
          get: () => get().kawarimiSec,
          set: (v) => s.set({ kawarimiSec: v }),
          format: (v) => ({ key: 'settings.seconds', params: { n: v } }),
        }),
      ),
      add(
        rangeControl(d, {
          name: 'clonePersistSec',
          label: 'settings.cloneDuration',
          min: CLONE_RANGE.min,
          max: CLONE_RANGE.max,
          step: 1,
          get: () => get().clonePersistSec,
          set: (v) => s.set({ clonePersistSec: v }),
          format: (v) => ({ key: 'settings.seconds', params: { n: v } }),
        }),
      ),
    );

    // Data
    body.append(h('h3', { class: 'section-title', i18n: 'settings.section.data' }));
    const resetBtn = h('button', { class: 'btn btn-danger', type: 'button', i18n: 'settings.reset' });
    const confirmBox = h('div', {
      class: 'confirm',
      hidden: true,
      role: 'alertdialog',
      'aria-live': 'assertive',
    });
    const yes = h('button', { class: 'btn btn-danger', type: 'button', i18n: 'settings.reset.yes' });
    const no = h('button', { class: 'btn', type: 'button', i18n: 'settings.reset.no' });
    confirmBox.append(
      h('p', { i18n: 'settings.reset.confirm' }),
      h('div', { class: 'confirm-actions' }, yes, no),
    );
    d.listen(resetBtn, 'click', () => {
      confirmBox.hidden = false;
      no.focus();
    });
    d.listen(no, 'click', () => {
      confirmBox.hidden = true;
      resetBtn.focus();
    });
    d.listen(yes, 'click', () => {
      confirmBox.hidden = true;
      this.ctx.resetAll();
      resetBtn.focus();
    });
    body.append(h('div', { class: 'field stack', 'data-setting': 'reset' }, resetBtn, confirmBox));

    d.add(s.subscribe(() => this.syncAll()));
    d.add(onLangChange(() => this.syncAll()));
    this.syncAll();
  }

  private async fillDevices(slot: HTMLElement, d: Disposer): Promise<void> {
    let cams: MediaDeviceInfo[] = [];
    try {
      cams = await this.ctx.listCameras();
    } catch {
      cams = [];
    }
    if (cams.length < 2 || !slot.isConnected) return;
    const s = this.ctx.settings;
    const control: Control = (() => {
      const labelId = 'lbl-device';
      const select = h('select', { class: 'select', 'aria-labelledby': labelId });
      const auto = h('option', { value: '', i18n: 'settings.device.auto' });
      select.append(auto);
      cams.forEach((c, i) =>
        select.append(h('option', { value: c.deviceId, text: c.label || `Camera ${i + 1}` })),
      );
      d.listen(select, 'change', () => s.set({ deviceId: select.value || null }));
      const sync = () => {
        select.value = s.get().deviceId ?? '';
      };
      sync();
      const el = h(
        'div',
        { class: 'field', 'data-setting': 'device' },
        h('div', { class: 'field-label' }, h('span', { id: labelId, i18n: 'settings.device' })),
        select,
      );
      return { el, sync };
    })();
    this.controls.push(control);
    slot.append(control.el);
  }

  /** Re-syncs controls (e.g. after a reset or a language change from the top bar). */
  syncAll(): void {
    for (const c of this.controls) c.sync();
    if (this.tierHint) {
      const tier = this.ctx.currentTier();
      if (this.ctx.settings.get().quality === 'auto' && tier) {
        // The tier name is itself translated, so the text is composed here (re-run on language change).
        this.tierHint.hidden = false;
        this.tierHint.textContent = t('settings.quality.current', { tier: t(TIER_KEY[tier]) });
      } else {
        this.tierHint.hidden = true;
      }
    }
  }

  protected override onClosed(): void {
    this.controls = [];
    this.tierHint = null;
  }
}
