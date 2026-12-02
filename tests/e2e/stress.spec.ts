import type { Page } from '@playwright/test';
import { expect, ninjutsu, startApp, test } from './fixtures';

type Api = {
  play(k: string): boolean;
  scenario: string | null;
  jutsu: Record<string, { phase: string }> | null;
};

async function heapMB(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const g = (window as unknown as { gc?: () => void }).gc;
    for (let i = 0; i < 3; i++) {
      g?.();
      await new Promise((r) => setTimeout(r, 120));
    }
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return mem ? mem.usedJSHeapSize / 1048576 : -1;
  });
}

/** Every jutsu, one after another (K needs the Tajū clones of 6 to still be around). */
const ORDER = ['1', '3', '4', 'v', '5', '8', '2', '6', 'k', '9', '0', 'p', 's', 'i', 'g', 't', 'u', '7'];

/** Plays one simulator scenario and waits until its hands are down again. */
async function playScenario(page: Page, key: string): Promise<void> {
  await page.evaluate((k) => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.play(k), key);
  await page.waitForFunction(
    () => !(window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.scenario,
    null,
    {
      timeout: 30_000,
    },
  );
}

const allIdle = (page: Page) =>
  page.waitForFunction(
    () => {
      const j = (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.jutsu;
      return !!j && Object.values(j).every((x) => x.phase === 'idle');
    },
    null,
    { timeout: 60_000 },
  );

test('Scenario 8 — every jutsu in turn for 60 s: heap and three.js objects stay flat', async ({ page }) => {
  test.setTimeout(300_000);
  // Highest tier = most effect instances, clones and render targets.
  await page.addInitScript(() =>
    localStorage.setItem(
      'ninjutsu:v1:settings',
      JSON.stringify({ v: 1, data: { quality: 'high', kawarimiSec: 3, clonePersistSec: 5 } }),
    ),
  );
  await startApp(page, 'sim=1&debug=0');
  await page.waitForTimeout(1000);

  // Warm-up: every pool, shader program and render target gets created once.
  for (const k of ORDER) await playScenario(page, k);
  await allIdle(page);
  await page.waitForTimeout(1500);
  const h1 = await heapMB(page);
  const r1 = await ninjutsu(page, (n) => n.renderInfo);

  // At least 60 s, and at least one full cycle (Susanoo and Amaterasu need the Mangekyō first).
  let played = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 60_000 || played < ORDER.length)
    await playScenario(page, ORDER[played++ % ORDER.length]!);
  const secs = (Date.now() - t0) / 1000;
  const fps = await ninjutsu(page, (n) => n.fps);
  await allIdle(page);
  await page.waitForTimeout(1500);
  const h2 = await heapMB(page);
  const r2 = await ninjutsu(page, (n) => n.renderInfo);

  console.log(
    `[stress] ${played} jutsu in ${secs.toFixed(0)} s · fps ${fps.toFixed(0)} · heap ${h1.toFixed(1)} → ${h2.toFixed(1)} MB · ` +
      `three.js ${JSON.stringify(r1)} → ${JSON.stringify(r2)}`,
  );
  expect(played).toBeGreaterThanOrEqual(ORDER.length);
  expect(fps).toBeGreaterThan(0);
  expect(h1).toBeGreaterThan(0);
  expect(h2 - h1, `heap ${h1.toFixed(1)} → ${h2.toFixed(1)} MB`).toBeLessThan(10);
  expect(r2).toEqual(r1);
  expect(await ninjutsu(page, (n) => n.lastError)).toBeNull();
});
