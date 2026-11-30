// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { SETTINGS_VERSION, SettingsStore, defaultSettings, sanitizeSettings } from '../../src/app/settings';
import { STORAGE_PREFIX, clearAll, readJSON, writeJSON } from '../../src/app/storage';

const env = { reducedMotion: false };

describe('settings', () => {
  beforeEach(() => localStorage.clear());

  it('starts from defaults', () => {
    const s = new SettingsStore(env);
    expect(s.get()).toEqual(defaultSettings(env));
  });

  it('defaults reduceFlash to the reduced-motion preference', () => {
    expect(defaultSettings({ reducedMotion: true }).reduceFlash).toBe(true);
    expect(defaultSettings({ reducedMotion: false }).reduceFlash).toBe(false);
  });

  it('persists and reloads', () => {
    const a = new SettingsStore(env);
    a.set({ volume: 0.3, quality: 'high', kawarimiSec: 7, swapHands: true });
    const b = new SettingsStore(env);
    expect(b.get().volume).toBe(0.3);
    expect(b.get().quality).toBe('high');
    expect(b.get().kawarimiSec).toBe(7);
    expect(b.get().swapHands).toBe(true);
  });

  it('survives corrupt JSON', () => {
    localStorage.setItem(`${STORAGE_PREFIX}settings`, '{not json');
    expect(() => new SettingsStore(env)).not.toThrow();
    expect(new SettingsStore(env).get()).toEqual(defaultSettings(env));
  });

  it('falls back to defaults for an old or unknown schema version', () => {
    localStorage.setItem(`${STORAGE_PREFIX}settings`, JSON.stringify({ v: 0, data: { volume: 0.1 } }));
    expect(new SettingsStore(env).get()).toEqual(defaultSettings(env));
    localStorage.setItem(`${STORAGE_PREFIX}settings`, JSON.stringify({ volume: 0.1 }));
    expect(new SettingsStore(env).get()).toEqual(defaultSettings(env));
    localStorage.setItem(`${STORAGE_PREFIX}settings`, JSON.stringify([1, 2, 3]));
    expect(new SettingsStore(env).get()).toEqual(defaultSettings(env));
    localStorage.setItem(`${STORAGE_PREFIX}settings`, 'null');
    expect(new SettingsStore(env).get()).toEqual(defaultSettings(env));
  });

  it('repairs individual invalid fields and clamps ranges', () => {
    const d = defaultSettings(env);
    const s = sanitizeSettings(
      {
        v: SETTINGS_VERSION,
        data: {
          volume: 9,
          quality: 'ultra',
          kawarimiSec: 1,
          clonePersistSec: 99.4,
          sound: 'yes',
          deviceId: 42,
          sensitivity: 'strict',
        },
      },
      d,
    );
    expect(s.volume).toBe(1);
    expect(s.quality).toBe(d.quality);
    expect(s.kawarimiSec).toBe(3);
    expect(s.clonePersistSec).toBe(30);
    expect(s.sound).toBe(d.sound);
    expect(s.deviceId).toBeNull();
    expect(s.sensitivity).toBe('strict');
  });

  it('notifies subscribers and resets', () => {
    const s = new SettingsStore(env);
    const seen: number[] = [];
    const off = s.subscribe((n) => seen.push(n.volume));
    s.set({ volume: 0.5 });
    s.reset();
    off();
    s.set({ volume: 0.2 });
    expect(seen).toEqual([0.5, defaultSettings(env).volume]);
  });

  it('readJSON never throws and clearAll only removes app keys', () => {
    localStorage.setItem(`${STORAGE_PREFIX}x`, '}{');
    expect(readJSON('x', (raw) => raw ?? 'fallback')).toBe('fallback');
    writeJSON('y', { a: 1 });
    localStorage.setItem('other-app', 'keep');
    clearAll();
    expect(localStorage.getItem(`${STORAGE_PREFIX}y`)).toBeNull();
    expect(localStorage.getItem('other-app')).toBe('keep');
  });
});
