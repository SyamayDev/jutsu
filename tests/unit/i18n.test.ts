import { describe, expect, it } from 'vitest';
import { en } from '../../src/i18n/en';
import { id } from '../../src/i18n/id';
import { detectLang, dictionaries, isKey } from '../../src/i18n';
import { JUTSU_META } from '../../src/jutsu/meta';

describe('i18n dictionaries', () => {
  it('id and en have exactly the same keys', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(id).sort());
  });

  it('has no empty strings', () => {
    for (const [lang, dict] of Object.entries(dictionaries)) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value.trim(), `${lang}:${key}`).not.toBe('');
      }
    }
  });

  it('uses the same placeholders in both languages', () => {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(id) as (keyof typeof id)[]) {
      expect(ph(en[key]), key).toEqual(ph(id[key]));
    }
  });

  it('has a name, short and gesture text for every jutsu', () => {
    for (const m of JUTSU_META) {
      expect(isKey(m.nameKey)).toBe(true);
      expect(isKey(m.shortKey)).toBe(true);
      expect(isKey(m.gestureKey)).toBe(true);
    }
  });

  it('uses the jutsu names from the spec table', () => {
    expect(id['jutsu.rasengan.name']).toBe('Bola Spiral');
    expect(en['jutsu.rasengan.name']).toBe('Spiralling Sphere');
    expect(id['jutsu.kageBunshin.name']).toBe('Jurus Klon Bayangan');
    expect(en['jutsu.taju.name']).toBe('Multi Shadow Clone Jutsu');
    expect(id['jutsu.katon.name']).toBe('Elemen Api: Bola Api Raksasa');
    expect(en['jutsu.chakra.name']).toBe('Nine-Tails Chakra Mode');
  });

  it('keeps the original site texts in English', () => {
    expect(en['start.begin']).toBe('Enable camera & begin');
    expect(en['start.privacy']).toBe(
      'Nothing is recorded, uploaded, or saved. Everything runs in this browser tab.',
    );
    expect(en['start.phoneTip']).toBe('On a phone, hold it steady or prop it up — you need both hands free.');
    expect(id['start.privacy']).toBe(
      'Tidak ada yang direkam, diunggah, atau disimpan. Semuanya berjalan di tab browser ini.',
    );
  });
});

describe('detectLang', () => {
  it('prefers the stored value', () => {
    expect(detectLang('id', 'en-US')).toBe('id');
    expect(detectLang('en', 'id-ID')).toBe('en');
  });

  it('falls back to navigator.language', () => {
    expect(detectLang(null, 'id-ID')).toBe('id');
    expect(detectLang(null, 'id')).toBe('id');
    expect(detectLang(null, 'en-GB')).toBe('en');
    expect(detectLang(null, 'ja-JP')).toBe('en');
    expect(detectLang(null, undefined)).toBe('en');
  });

  it('ignores garbage stored values', () => {
    expect(detectLang('fr', 'id-ID')).toBe('id');
    expect(detectLang('', 'en-US')).toBe('en');
  });
});
