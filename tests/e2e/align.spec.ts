import type { Page } from '@playwright/test';
import { expect, ninjutsu, startApp, test } from './fixtures';

/** The synthetic scene paints hands in this skin tone (#d4a184). */
function isSkin([r, g, b]: [number, number, number]): boolean {
  return Math.abs(r - 212) < 45 && Math.abs(g - 161) < 45 && Math.abs(b - 132) < 45 && r > g && g > b;
}

async function checkAlignment(page: Page, key: string): Promise<void> {
  await page.evaluate(
    (k) => (window as unknown as { __NINJUTSU__: { play(k: string): boolean } }).__NINJUTSU__.play(k),
    key,
  );
  await page.waitForFunction(
    () => (window as unknown as { __NINJUTSU__: { hands: unknown[] } }).__NINJUTSU__.hands.length === 2,
  );
  await page.waitForTimeout(600);
  const hands = await ninjutsu(page, (n) => n.hands);
  const view = await ninjutsu(page, (n) => n.view);
  const points = hands
    .flatMap((h) => h.screen)
    .filter((p) => p.x > 2 && p.y > 2 && p.x < view.W - 2 && p.y < view.H - 2);
  expect(points.length).toBeGreaterThan(30);
  const px = await page.evaluate(
    (pts) =>
      (
        window as unknown as { __NINJUTSU__: { pixels(p: { x: number; y: number }[]): Promise<number[][]> } }
      ).__NINJUTSU__.pixels(pts),
    points,
  );
  const misses = px.filter((c) => !isSkin(c as [number, number, number]));
  // Every landmark must land on the hand painted in the video (cover crop + mirror agree).
  expect(misses.length, JSON.stringify(misses.slice(0, 5))).toBeLessThanOrEqual(1);
}

test.describe('Skeleton overlay alignment (sim)', () => {
  test('landscape, mirror on', async ({ page }) => {
    await startApp(page, 'sim=1');
    await checkAlignment(page, 'a');
    // Right hand is shown on the right half when mirrored.
    const right = (await ninjutsu(page, (n) => n.hands)).find((h) => h.side === 'right')!;
    expect(right.screen[9]!.x).toBeGreaterThan(720);
  });

  test('landscape, mirror off', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('ninjutsu:v1:settings', JSON.stringify({ v: 1, data: { mirror: false } })),
    );
    await startApp(page, 'sim=1');
    expect((await ninjutsu(page, (n) => n.view)).mirror).toBe(false);
    await checkAlignment(page, 'a');
  });

  test.describe('portrait phone', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('cover crop on a portrait screen', async ({ page }) => {
      await startApp(page, 'sim=1');
      await checkAlignment(page, 'b');
    });
  });
});
