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
  faceModel: string;
  lastError: string | null;
};

test.describe('Katon without a face model (M5 fallback)', () => {
  test('fires from the fingertips after 1.5 s and tells the user why', async ({ page }) => {
    await startApp(page, 'sim=1&noface=1');
    expect(
      await page.evaluate(() => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.faceModel),
    ).toBe('failed');
    const since = await page.evaluate(() => {
      const api = (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__;
      const t = api.now();
      api.play('9');
      return t;
    });
    // Charged first: the prompt is shown and a toast explains the fallback.
    await expect(page.locator('.hud-prompt-text')).toHaveText('Open your mouth!');
    // (Other toasts, e.g. an automatic quality change, may be on screen too.)
    await expect(
      page.locator('.toast', { hasText: 'Face model unavailable — Katon fires from your hands' }),
    ).toBeVisible();
    await page.waitForFunction(
      (s) =>
        (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__
          .transitions(s)
          .some((x) => x.id === 'katon' && x.sub === 'fire'),
      since,
      { timeout: 10_000 },
    );
    const tr = await page.evaluate(
      (s) => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.transitions(s),
      since,
    );
    const charged = tr.find((x) => x.id === 'katon' && x.sub === 'charged')!;
    const fire = tr.find((x) => x.id === 'katon' && x.sub === 'fire')!;
    expect(fire.t - charged.t).toBeGreaterThanOrEqual(1450);
    expect(fire.t - charged.t).toBeLessThan(2200);
    await page.screenshot({ path: 'test-results/katon-fallback.png' });
    expect(
      await page.evaluate(() => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.lastError),
    ).toBeNull();
  });
});

test.describe('Face model on the real pipeline', () => {
  test('loads in the background after start without blocking or errors', async ({ page }) => {
    await startApp(page, 'debug=1');
    await page.waitForFunction(
      () => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.faceModel !== 'loading',
      null,
      { timeout: 60_000 },
    );
    expect(
      await page.evaluate(() => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.faceModel),
    ).toBe('ready');
  });
});
