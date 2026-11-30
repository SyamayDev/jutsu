import { test as base, expect, type Page } from '@playwright/test';

/**
 * Every test fails on console.error, uncaught page errors (incl. unhandled
 * rejections), failed requests and HTTP >= 400 responses.
 */
export const test = base.extend<{ problems: string[] }>({
  // Playwright requires an object pattern here even when the fixture has no dependencies.
  // eslint-disable-next-line no-empty-pattern
  problems: async ({}, use) => {
    await use([]);
  },
  page: async ({ page, problems }, use) => {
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
    expect(problems, problems.join('\n')).toEqual([]);
  },
});

export { expect };

export async function clearStorage(page: Page): Promise<void> {
  await page.evaluate(() => localStorage.clear());
}
