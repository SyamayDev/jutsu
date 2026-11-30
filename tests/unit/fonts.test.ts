import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain .mjs build script without type declarations
import { parseRanges, usedChars } from '../../scripts/gen-font-subset.mjs';

describe('Japanese font subset', () => {
  it('covers every Japanese character used in the app (re-run scripts/gen-font-subset.mjs if this fails)', () => {
    const css = readFileSync('src/ui/styles/fonts-jp.css', 'utf8');
    const ranges: [number, number][] = [];
    for (const m of css.matchAll(/font-weight:\s*900;[\s\S]*?unicode-range:\s*([^;]+);/g)) {
      ranges.push(...(parseRanges(m[1]!) as [number, number][]));
    }
    const missing = (usedChars() as number[]).filter((c) => !ranges.some(([lo, hi]) => c >= lo && c <= hi));
    expect(missing.map((c) => String.fromCodePoint(c))).toEqual([]);
  });
});
