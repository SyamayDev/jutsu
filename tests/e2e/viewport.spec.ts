import type { Page } from '@playwright/test';
import { expect, startApp, test } from './fixtures';

const VIEWPORTS = [
  {
    name: 'phone',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  },
  {
    name: 'desktop',
    viewport: { width: 1440, height: 900 },
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1,
  },
] as const;

async function overflow(page: Page) {
  return page.evaluate(() => {
    const d = document.documentElement;
    return { sw: d.scrollWidth, cw: d.clientWidth, sh: d.scrollHeight, ch: d.clientHeight };
  });
}

/** Every visible button in `scope` is at least 44×44 px and fully on screen. */
async function checkTargets(page: Page, scope: string, W: number, H: number): Promise<number> {
  const boxes = await page.locator(`${scope} button:visible`).evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '',
        x: r.x,
        y: r.y,
        w: r.width,
        h: r.height,
      };
    }),
  );
  for (const b of boxes) {
    expect(b.w, `${scope} "${b.label}" width`).toBeGreaterThanOrEqual(44);
    expect(b.h, `${scope} "${b.label}" height`).toBeGreaterThanOrEqual(44);
    expect(b.x, `${scope} "${b.label}" left`).toBeGreaterThanOrEqual(0);
    expect(b.y, `${scope} "${b.label}" top`).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w, `${scope} "${b.label}" right`).toBeLessThanOrEqual(W + 0.5);
    expect(b.y + b.h, `${scope} "${b.label}" bottom`).toBeLessThanOrEqual(H + 0.5);
  }
  return boxes.length;
}

for (const v of VIEWPORTS) {
  test.describe(`Scenario 7 — ${v.name} ${v.viewport.width}×${v.viewport.height}`, () => {
    test.use({
      viewport: v.viewport,
      isMobile: v.isMobile,
      hasTouch: v.hasTouch,
      deviceScaleFactor: v.deviceScaleFactor,
      locale: 'en-US',
    });
    const { width: W, height: H } = v.viewport;

    test('start screen: no horizontal scroll, large targets', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('[data-action=begin]')).toBeVisible();
      const o = await overflow(page);
      expect(o.sw).toBeLessThanOrEqual(o.cw);
      expect(await checkTargets(page, '.topbar', W, H)).toBeGreaterThanOrEqual(5);
      const begin = await page.locator('[data-action=begin]').boundingBox();
      expect(begin!.height).toBeGreaterThanOrEqual(44);
      expect(begin!.x + begin!.width).toBeLessThanOrEqual(W);
      await page.screenshot({ path: `test-results/viewport-${v.name}-start.png`, fullPage: true });
    });

    test('main screen: no page scroll, bars and panels on screen', async ({ page }) => {
      await startApp(page, 'sim=1&debug=0');
      await page.evaluate(() =>
        (window as unknown as { __NINJUTSU__: { play(k: string): boolean } }).__NINJUTSU__.play('1'),
      );
      await page.waitForTimeout(1500);
      const o = await overflow(page);
      expect(o.sw).toBeLessThanOrEqual(o.cw);
      expect(o.sh).toBeLessThanOrEqual(o.ch);
      // The stage canvas covers the viewport.
      const canvas = await page.locator('canvas.gl-canvas').boundingBox();
      expect(canvas).toMatchObject({ x: 0, y: 0, width: W, height: H });

      await page.mouse.move(W / 2, H / 2);
      await expect(page.locator('[data-actionbar]')).not.toHaveClass(/is-hidden/);
      await page.waitForTimeout(400); // slide-in transition
      expect(await checkTargets(page, '.topbar', W, H)).toBeGreaterThanOrEqual(5);
      expect(await checkTargets(page, '[data-actionbar]', W, H)).toBe(4);
      await page.screenshot({ path: `test-results/viewport-${v.name}-stage.png` });

      for (const name of ['settings', 'scroll'] as const) {
        await page.mouse.move(W / 2 + 3, H / 2);
        await page.locator(`[data-action=${name}]`).click();
        const sheet = page.locator(`[data-sheet=${name}]`);
        await expect(sheet).toBeVisible();
        await page.waitForTimeout(400);
        const panel = await sheet.boundingBox();
        expect(panel!.x).toBeGreaterThanOrEqual(0);
        expect(panel!.y).toBeGreaterThanOrEqual(0);
        expect(panel!.x + panel!.width).toBeLessThanOrEqual(W + 0.5);
        expect(panel!.y + panel!.height).toBeLessThanOrEqual(H + 0.5);
        const o2 = await overflow(page);
        expect(o2.sw).toBeLessThanOrEqual(o2.cw);
        expect(o2.sh).toBeLessThanOrEqual(o2.ch);
        await page.screenshot({ path: `test-results/viewport-${v.name}-${name}.png` });
        await page.keyboard.press('Escape');
        await expect(sheet).toHaveCount(0);
      }
    });
  });
}
