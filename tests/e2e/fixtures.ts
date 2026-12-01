import { test as base, expect, type Page } from '@playwright/test';

/**
 * Every test fails on console.error, uncaught page errors (incl. unhandled
 * rejections), failed requests and HTTP >= 400 responses.
 */
export const test = base.extend<{ problems: string[]; allowProblems: RegExp | null }>({
  /** Problems matching this pattern are expected by the test (e.g. a deliberately blocked model). */
  allowProblems: [null, { option: true }],
  // Playwright requires an object pattern here even when the fixture has no dependencies.
  // eslint-disable-next-line no-empty-pattern
  problems: async ({}, use) => {
    await use([]);
  },
  page: async ({ page, problems, allowProblems }, use) => {
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`console.error: ${m.text()}`);
    });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (r) => {
      const err = r.failure()?.errorText ?? '';
      // Requests cancelled by an intentional reload/navigation are not failures.
      if (err.includes('ERR_ABORTED')) return;
      problems.push(`requestfailed: ${r.url()} ${err}`);
    });
    page.on('response', (r) => {
      if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`);
    });
    await use(page);
    const unexpected = problems.filter((p) => !allowProblems?.test(p));
    expect(unexpected, unexpected.join('\n')).toEqual([]);
  },
});

export { expect };

export async function clearStorage(page: Page): Promise<void> {
  await page.evaluate(() => localStorage.clear());
}

/** Waits until the render loop has drawn more than `min` frames. */
export async function waitFrames(page: Page, min = 10): Promise<void> {
  await page.waitForFunction(
    (m) => {
      const n = (window as unknown as { __NINJUTSU__?: { frames: number } }).__NINJUTSU__;
      return !!n && n.frames > m;
    },
    min,
    { timeout: 120_000 },
  );
}

/** Marks the first-run tutorial as done so it does not cover the stage. */
export async function skipTutorial(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('ninjutsu:v1:tutorial', 'done'));
}

/**
 * Starts the app (`?debug=1` exposes window.__NINJUTSU__) and waits for the
 * render loop. The first-run tutorial is skipped unless `tutorial` is true.
 */
export async function startApp(
  page: Page,
  query = 'debug=1',
  opts: { tutorial?: boolean } = {},
): Promise<void> {
  if (!opts.tutorial) await skipTutorial(page);
  await page.goto(`/?${query}`);
  await page.locator('[data-action=begin]').click();
  await waitFrames(page);
}

export interface DebugApi {
  fps: number;
  inferFps: number;
  frames: number;
  inferences: number;
  tier: string;
  delegate: string;
  lastError: string | null;
  maskMean: number;
  segmentation: boolean;
  hands: { side: string; screen: { x: number; y: number }[] }[];
  view: { W: number; H: number; mirror: boolean };
  renderInfo: { geometries: number; textures: number; programs: number } | null;
  play(key: string): boolean;
  stop(): void;
  pixels(points: { x: number; y: number }[]): Promise<[number, number, number][]>;
  loseContext(): boolean;
  restoreContext(): boolean;
}

export async function ninjutsu<T>(page: Page, fn: (api: DebugApi) => T | Promise<T>): Promise<T> {
  return page.evaluate(`(${fn.toString()})(window.__NINJUTSU__)`) as Promise<T>;
}
