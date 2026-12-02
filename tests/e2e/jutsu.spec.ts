import type { Page } from '@playwright/test';
import { expect, startApp, test } from './fixtures';

test.use({ locale: 'en-US' });

interface Transition {
  id: string;
  phase: string;
  sub: string;
  t: number;
}

type Api = {
  play(k: string): boolean;
  now(): number;
  transitions(s: number): Transition[];
  jutsu: Record<string, { phase: string; sub: string }> | null;
  lastError: string | null;
};

const api = (page: Page) => ({
  play: (key: string) =>
    page.evaluate((k) => {
      const n = (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__;
      const t = n.now();
      n.play(k);
      return t;
    }, key),
  waitFor: (id: string, since: number, pred: 'active' | 'fire', timeout = 20_000) =>
    page.waitForFunction(
      ([jid, s, p]) =>
        (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__
          .transitions(s as number)
          .some((x) => x.id === jid && (p === 'fire' ? x.sub === 'fire' : x.phase === 'active')),
      [id, since, pred] as const,
      { timeout },
    ),
  waitIdle: (id: string, timeout = 45_000) =>
    page.waitForFunction(
      (jid) => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.jutsu?.[jid]?.phase === 'idle',
      id,
      { timeout },
    ),
});

interface Case {
  num: string;
  key: string;
  id: string;
  /** ms after activation (or after the fire for Katon) when the screenshot is taken */
  shot: number;
  waitFire?: boolean;
  /** Extra action before waiting for idle (e.g. end Chakra Mode early). */
  finish?: (page: Page) => Promise<void>;
}

const CASES: Case[] = [
  { num: '01', key: '1', id: 'rasenshuriken', shot: 1300 },
  { num: '02', key: '2', id: 'throw', shot: 750 },
  { num: '03', key: '3', id: 'chidori', shot: 900 },
  { num: '04', key: '4', id: 'eiso', shot: 900 },
  { num: '05', key: '5', id: 'kageBunshin', shot: 1150 },
  { num: '06', key: '6', id: 'taju', shot: 1700 },
  { num: '07', key: '7', id: 'kawarimi', shot: 1400 },
  { num: '08', key: '8', id: 'odama', shot: 1200 },
  { num: '09', key: '9', id: 'katon', shot: 900, waitFire: true },
  {
    num: '10',
    key: '0',
    id: 'chakra',
    shot: 1600,
    finish: async (page) => {
      // Two fists again end the mode early (instead of waiting 15 s).
      await page.waitForTimeout(800);
      await api(page).play('0');
    },
  },
  { num: '11', key: 's', id: 'sharingan', shot: 700 },
  { num: '11m', key: 'm', id: 'sharingan', shot: 700 },
  { num: '12', key: 'p', id: 'shinraTensei', shot: 450 },
  { num: '13', key: 'v', id: 'kamui', shot: 900 },
  { num: '14', key: 't', id: 'amaterasu', shot: 1400 },
  {
    num: '15',
    key: 'u',
    id: 'susanoo',
    shot: 1500,
    finish: async (page) => {
      // Two fists again end the mode early.
      await page.waitForTimeout(800);
      await api(page).play('0');
    },
  },
  { num: '16', key: 'i', id: 'kirin', shot: 900 },
  { num: '17', key: 'g', id: 'hachimon', shot: 1600 },
  { num: 'K', key: 'k', id: 'combo', shot: 1200 },
];

test.describe('Scenario 4 — every jutsu reaches active, then idle (sim)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        'ninjutsu:v1:settings',
        JSON.stringify({
          v: 1,
          data: { quality: 'high', kawarimiSec: 3, clonePersistSec: 5, showSkeleton: false, sound: true },
        }),
      ),
    );
    await startApp(page, 'sim=1');
    // Let the background plate learn the room before Kawarimi.
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
      const p = document.querySelector<HTMLElement>('[data-debug-panel]');
      if (p) p.style.display = 'none';
    });
  });

  for (const c of CASES) {
    test(`${c.num} ${c.id}`, async ({ page }) => {
      test.setTimeout(120_000);
      const a = api(page);
      const since = await a.play(c.key);
      await a.waitFor(c.id, since, 'active');
      if (c.waitFire) await a.waitFor(c.id, since, 'fire');
      await page.waitForTimeout(c.shot);
      await page.screenshot({ path: `test-results/jutsu-${c.num}.png` });
      await c.finish?.(page);
      await a.waitIdle(c.id);
      expect(
        await page.evaluate(() => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.lastError),
      ).toBeNull();
    });
  }
});
