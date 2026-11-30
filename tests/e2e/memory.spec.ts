import type { Page } from '@playwright/test';
import { expect, ninjutsu, startApp, test } from './fixtures';

async function heapMB(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const g = (window as unknown as { gc?: () => void }).gc;
    for (let i = 0; i < 3; i++) {
      g?.();
      await new Promise((r) => setTimeout(r, 100));
    }
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return mem ? mem.usedJSHeapSize / 1048576 : -1;
  });
}

async function fixQuality(page: Page, quality: string): Promise<void> {
  await page.addInitScript(
    (q) => localStorage.setItem('ninjutsu:v1:settings', JSON.stringify({ v: 1, data: { quality: q } })),
    quality,
  );
}

test('no memory growth after 60 s of tracking and compositing (sim)', async ({ page }) => {
  test.setTimeout(150_000);
  // A fixed tier: auto quality would legitimately resize the frame history mid-test.
  await fixQuality(page, 'medium');
  await startApp(page, 'sim=1');
  await page.evaluate(() =>
    (window as unknown as { __NINJUTSU__: { play(k: string): boolean } }).__NINJUTSU__.play('a'),
  );
  await page.waitForTimeout(10_000);
  const h1 = await heapMB(page);
  const r1 = await ninjutsu(page, (n) => n.renderInfo);
  await page.waitForTimeout(50_000);
  const h2 = await heapMB(page);
  const r2 = await ninjutsu(page, (n) => n.renderInfo);
  const frames = await ninjutsu(page, (n) => n.frames);
  expect(frames).toBeGreaterThan(300);
  expect(h1).toBeGreaterThan(0);
  expect(h2 - h1, `heap ${h1.toFixed(1)} → ${h2.toFixed(1)} MB`).toBeLessThan(8);
  expect(r2).toEqual(r1);
});

test('switching quality tiers back and forth does not leak GPU resources', async ({ page }) => {
  await fixQuality(page, 'medium');
  await startApp(page, 'sim=1');
  // GPU textures of render targets are allocated on first use: let every history slot fill.
  await page.waitForTimeout(2000);
  const before = await ninjutsu(page, (n) => n.renderInfo);
  for (const q of ['high', 'low', 'high', 'low', 'medium']) {
    await page.evaluate(
      (quality) => localStorage.setItem('ninjutsu:v1:settings', JSON.stringify({ v: 1, data: { quality } })),
      q,
    );
    await page.locator('[data-action=settings]').click();
    await page.locator(`[data-setting=quality] [data-value=${q}]`).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    expect(await ninjutsu(page, (n) => n.tier)).toBe(q);
  }
  await page.waitForTimeout(2000);
  const after = await ninjutsu(page, (n) => n.renderInfo);
  expect(after?.textures).toBe(before?.textures);
  expect(after?.geometries).toBe(before?.geometries);
});
