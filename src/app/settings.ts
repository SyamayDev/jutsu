import { isRecord, readJSON, writeJSON } from './storage';

export type QualitySetting = 'auto' | 'low' | 'medium' | 'high';
export type Facing = 'user' | 'environment';
export type Sensitivity = 'relaxed' | 'normal' | 'strict';

export interface Settings {
  sound: boolean;
  /** 0..1 */
  volume: number;
  quality: QualitySetting;
  facing: Facing;
  /** Specific camera when the device has several; null = pick by `facing`. */
  deviceId: string | null;
  mirror: boolean;
  showSkeleton: boolean;
  showHud: boolean;
  showTitles: boolean;
  reduceFlash: boolean;
  vibration: boolean;
  sensitivity: Sensitivity;
  swapHands: boolean;
  /** 3..10 */
  kawarimiSec: number;
  /** 5..30 */
  clonePersistSec: number;
}

export const SETTINGS_VERSION = 1;
const KEY = 'settings';

export const KAWARIMI_RANGE = { min: 3, max: 10 } as const;
export const CLONE_RANGE = { min: 5, max: 30 } as const;

export interface SettingsEnv {
  reducedMotion: boolean;
}

export function systemEnv(): SettingsEnv {
  try {
    return { reducedMotion: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false };
  } catch {
    return { reducedMotion: false };
  }
}

export function defaultSettings(env: SettingsEnv): Settings {
  return {
    sound: true,
    volume: 0.8,
    quality: 'auto',
    facing: 'user',
    deviceId: null,
    mirror: true,
    showSkeleton: false,
    showHud: true,
    showTitles: true,
    reduceFlash: env.reducedMotion,
    vibration: true,
    sensitivity: 'normal',
    swapHands: false,
    kawarimiSec: 5,
    clonePersistSec: 12,
  };
}

function oneOf<T extends string>(v: unknown, options: readonly T[], fallback: T): T {
  return typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T) : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function num(v: unknown, min: number, max: number, fallback: number, integer = false): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  const n = integer ? Math.round(v) : v;
  return Math.min(max, Math.max(min, n));
}

/**
 * Validates stored data field by field. Unknown versions, corrupt JSON or wrong
 * types fall back to defaults without throwing.
 */
export function sanitizeSettings(raw: unknown, defaults: Settings): Settings {
  if (!isRecord(raw) || raw.v !== SETTINGS_VERSION || !isRecord(raw.data)) return { ...defaults };
  const d = raw.data;
  return {
    sound: bool(d.sound, defaults.sound),
    volume: num(d.volume, 0, 1, defaults.volume),
    quality: oneOf(d.quality, ['auto', 'low', 'medium', 'high'] as const, defaults.quality),
    facing: oneOf(d.facing, ['user', 'environment'] as const, defaults.facing),
    deviceId: typeof d.deviceId === 'string' && d.deviceId.length > 0 ? d.deviceId : null,
    mirror: bool(d.mirror, defaults.mirror),
    showSkeleton: bool(d.showSkeleton, defaults.showSkeleton),
    showHud: bool(d.showHud, defaults.showHud),
    showTitles: bool(d.showTitles, defaults.showTitles),
    reduceFlash: bool(d.reduceFlash, defaults.reduceFlash),
    vibration: bool(d.vibration, defaults.vibration),
    sensitivity: oneOf(d.sensitivity, ['relaxed', 'normal', 'strict'] as const, defaults.sensitivity),
    swapHands: bool(d.swapHands, defaults.swapHands),
    kawarimiSec: num(d.kawarimiSec, KAWARIMI_RANGE.min, KAWARIMI_RANGE.max, defaults.kawarimiSec, true),
    clonePersistSec: num(d.clonePersistSec, CLONE_RANGE.min, CLONE_RANGE.max, defaults.clonePersistSec, true),
  };
}

export type SettingsListener = (next: Settings, prev: Settings) => void;

export class SettingsStore {
  private value: Settings;
  private readonly defaults: Settings;
  private listeners = new Set<SettingsListener>();

  constructor(env: SettingsEnv = systemEnv()) {
    this.defaults = defaultSettings(env);
    this.value = readJSON(KEY, (raw) => sanitizeSettings(raw, this.defaults));
  }

  get(): Readonly<Settings> {
    return this.value;
  }

  set(patch: Partial<Settings>): void {
    const prev = this.value;
    const next = sanitizeSettings({ v: SETTINGS_VERSION, data: { ...prev, ...patch } }, this.defaults);
    this.value = next;
    writeJSON(KEY, { v: SETTINGS_VERSION, data: next });
    for (const fn of [...this.listeners]) fn(next, prev);
  }

  reset(): void {
    const prev = this.value;
    this.value = { ...this.defaults };
    writeJSON(KEY, { v: SETTINGS_VERSION, data: this.value });
    for (const fn of [...this.listeners]) fn(this.value, prev);
  }

  subscribe(fn: SettingsListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}
