import { describe, expect, it } from 'vitest';
import { siteUrl } from '../../vite.config';

describe('absolute social URLs at build time', () => {
  it('stays relative for local builds', () => {
    expect(siteUrl({})).toBeNull();
  });

  it("uses Vercel's production domain", () => {
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'ninjutsu.vercel.app' })).toBe(
      'https://ninjutsu.vercel.app',
    );
  });

  it('prefers SITE_URL and trims trailing slashes', () => {
    expect(
      siteUrl({ SITE_URL: 'https://ninjutsu.example/', VERCEL_PROJECT_PRODUCTION_URL: 'x.vercel.app' }),
    ).toBe('https://ninjutsu.example');
  });

  it('ignores values that are not plain http(s) URLs', () => {
    expect(siteUrl({ SITE_URL: 'javascript:alert(1)' })).toBeNull();
    expect(siteUrl({ SITE_URL: 'https://x.example/"><script>' })).toBeNull();
  });
});
