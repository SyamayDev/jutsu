import { readFileSync, statSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, startApp, test } from './fixtures';

test.use({ locale: 'en-US' });

type Api = {
  play(k: string): boolean;
  scenario: string | null;
  jutsu: Record<string, { phase: string }> | null;
  lastError: string | null;
};

const SIM = 'sim=1&debug=0';

/** Simulator key for each jutsu. */
const KEY: Record<string, string> = {
  rasenshuriken: '1',
  throw: '2',
  chidori: '3',
  eiso: '4',
  kageBunshin: '5',
  taju: '6',
  kawarimi: '7',
  odama: '8',
  katon: '9',
  chakra: '0',
  sharingan: 's',
  shinraTensei: 'p',
  kamui: 'v',
  amaterasu: 't',
  susanoo: 'u',
  kirin: 'i',
  hachimon: 'g',
};

const play = (page: Page, key: string) =>
  page.evaluate((k) => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.play(k), key);

const waitScenarioDone = (page: Page) =>
  page.waitForFunction(() => !(window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.scenario, null, {
    timeout: 30_000,
  });

const waitIdle = (page: Page, id: string) =>
  page.waitForFunction(
    (jid) => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.jutsu?.[jid]?.phase === 'idle',
    id,
    { timeout: 45_000 },
  );

/** Moves the mouse so the auto-hiding action bar comes back. */
async function wakeBar(page: Page): Promise<void> {
  await page.mouse.move(200 + Math.random() * 50, 300);
  await expect(page.locator('[data-actionbar]')).not.toHaveClass(/is-hidden/);
}

async function fastSettings(page: Page): Promise<void> {
  await page.addInitScript(() =>
    localStorage.setItem(
      'ninjutsu:v1:settings',
      JSON.stringify({ v: 1, data: { quality: 'medium', kawarimiSec: 3, clonePersistSec: 5 } }),
    ),
  );
}

test.describe('Scenario 3 — scroll & exam panels', () => {
  test('scroll and exam open and close with the buttons and Esc', async ({ page }) => {
    await startApp(page, SIM);
    for (const name of ['scroll', 'exam'] as const) {
      const sheet = page.locator(`[data-sheet=${name}]`);
      await wakeBar(page);
      await page.locator(`[data-action=${name}]`).click();
      await expect(sheet).toBeVisible();
      await expect(sheet).toHaveAttribute('role', 'dialog');
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);

      await wakeBar(page);
      await page.locator(`[data-action=${name}]`).click();
      await expect(sheet).toBeVisible();
      await sheet.getByRole('button', { name: 'Close' }).click();
      await expect(sheet).toHaveCount(0);
    }
    const scroll = page.locator('[data-sheet=scroll]');
    await wakeBar(page);
    await page.locator('[data-action=scroll]').click();
    await expect(scroll.locator('.scroll-item')).toHaveCount(18);
    await expect(scroll.locator('.scroll-count')).toHaveText('0/17 mastered');
  });
});

test.describe('Scenario 5 — Chūnin Exam (sim)', () => {
  test('five jutsu in a row give a rank and a saved record', async ({ page }) => {
    test.setTimeout(240_000);
    await fastSettings(page);
    await startApp(page, SIM);
    await page.waitForTimeout(1000);

    await wakeBar(page);
    await page.locator('[data-action=exam]').click();
    const sheet = page.locator('[data-sheet=exam]');
    await expect(sheet).toContainText('None yet');
    await sheet.locator('[data-action=exam-start]').click();
    await expect(sheet).toHaveCount(0);

    const card = page.locator('[data-exam-card]');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Jutsu 1 of 5');
    await page.screenshot({ path: 'test-results/exam-card.png' });

    const done: string[] = [];
    for (let step = 0; step < 5; step++) {
      const target = await card.getAttribute('data-exam-target');
      expect(target, `target of step ${step + 1}`).toBeTruthy();
      let moved = false;
      for (let attempt = 0; attempt < 4 && !moved; attempt++) {
        await waitScenarioDone(page);
        await play(page, KEY[target!]!);
        moved = await page
          .waitForFunction(
            (t) => {
              const c = document.querySelector<HTMLElement>('[data-exam-card]');
              return !c || c.hidden || c.dataset.examTarget !== t;
            },
            target,
            { timeout: 25_000 },
          )
          .then(
            () => true,
            () => false,
          );
      }
      expect(moved, `exam accepted ${target}`).toBe(true);
      done.push(target!);
    }
    expect(new Set(done).size).toBe(5);

    await expect(card).toBeHidden();
    const result = page.locator('[data-sheet=exam] [data-exam-result]');
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute('data-exam-result', /^[SABC]$/);
    await expect(result).toContainText('New record!');
    await page.screenshot({ path: 'test-results/exam-result.png' });

    const total = Number(await result.locator('[data-exam-total]').getAttribute('data-exam-total'));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ninjutsu:v1:exam') ?? 'null'));
    expect(saved).toMatchObject({ v: 1 });
    expect(Math.abs(saved.best - total)).toBeLessThan(2);

    // The record survives a reload.
    await page.reload();
    await page.locator('[data-action=begin]').click();
    await page.waitForFunction(
      () => (window as unknown as { __NINJUTSU__?: { frames: number } }).__NINJUTSU__?.frames,
    );
    await wakeBar(page);
    await page.locator('[data-action=exam]').click();
    await expect(page.locator('[data-sheet=exam] strong')).toHaveText(/\d+[.,]\d s/);
  });

  test('cancelling hides the card', async ({ page }) => {
    await startApp(page, SIM);
    await wakeBar(page);
    await page.locator('[data-action=exam]').click();
    await page.locator('[data-action=exam-start]').click();
    const card = page.locator('[data-exam-card]');
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Cancel exam' }).click();
    await expect(card).toBeHidden();
  });
});

test.describe('Scenario 6 — photo', () => {
  test('the photo button downloads a watermarked PNG', async ({ page }) => {
    await startApp(page, SIM);
    await play(page, '1');
    await page.waitForTimeout(1600);
    await wakeBar(page);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-action=photo]').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^ninjutsu-\d{8}-\d{6}\.png$/);
    const file = await download.path();
    const buf = readFileSync(file);
    expect([...buf.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const size = await page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>('canvas.gl-canvas');
      return c ? { w: c.width, h: c.height } : null;
    });
    expect(size).not.toBeNull();
    expect(buf.readUInt32BE(16)).toBe(size!.w);
    expect(buf.readUInt32BE(20)).toBe(size!.h);
    await download.saveAs('test-results/photo.png');
    await expect(page.locator('.toast').last()).toContainText('Photo saved');
  });
});

test.describe('Video recording', () => {
  test('record → stop downloads a short video', async ({ page }) => {
    test.setTimeout(60_000);
    await startApp(page, SIM);
    const rec = page.locator('[data-action=record]');
    await wakeBar(page);
    await rec.click();
    await expect(rec).toHaveClass(/is-recording/);
    await expect(rec).toContainText('Stop');
    await expect(page.locator('[data-rec-indicator]')).toBeVisible();
    await play(page, '3');
    await page.waitForTimeout(5200);
    // Still visible while recording (no auto-hide), and the timer runs.
    await expect(page.locator('[data-actionbar]')).not.toHaveClass(/is-hidden/);
    await expect(page.locator('[data-rec-indicator] .rec-time')).toHaveText(/^0:0[5-7]$/);
    const [download] = await Promise.all([page.waitForEvent('download'), rec.click()]);
    expect(download.suggestedFilename()).toMatch(/^ninjutsu-\d{8}-\d{6}\.(webm|mp4)$/);
    expect(statSync(await download.path()).size).toBeGreaterThan(20_000);
    await expect(page.locator('[data-rec-indicator]')).toBeHidden();
    await expect(rec).toContainText('Record');
    await expect(page.locator('.toast').last()).toContainText('Video saved');
  });
});

test.describe('Tutorial', () => {
  test('first run walks through palm, palm, cross seal and the scroll', async ({ page }) => {
    test.setTimeout(90_000);
    await startApp(page, SIM, { tutorial: true });
    const tut = page.locator('[data-tutorial]');
    await expect(tut).toBeVisible();
    await expect(tut).toHaveAttribute('data-step', '1');
    await expect(tut).toContainText('Raise your right hand');
    await page.screenshot({ path: 'test-results/tutorial.png' });

    await play(page, '1');
    await expect(tut).toHaveAttribute('data-step', '2', { timeout: 15_000 });
    await waitScenarioDone(page);
    await play(page, '3');
    await expect(tut).toHaveAttribute('data-step', '3', { timeout: 15_000 });
    await waitScenarioDone(page);
    await play(page, '5');
    await expect(tut).toHaveAttribute('data-step', '4', { timeout: 15_000 });
    await tut.getByRole('button', { name: 'Open Scroll' }).click();
    await expect(page.locator('[data-sheet=scroll]')).toBeVisible();
    await expect(tut).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('ninjutsu:v1:tutorial'))).toBe('done');

    await page.reload();
    await page.locator('[data-action=begin]').click();
    await page.waitForFunction(
      () => (window as unknown as { __NINJUTSU__?: { frames: number } }).__NINJUTSU__?.frames,
    );
    await page.waitForTimeout(500);
    await expect(tut).toBeHidden();
  });

  test('skip ends the tutorial for good', async ({ page }) => {
    await startApp(page, SIM, { tutorial: true });
    const tut = page.locator('[data-tutorial]');
    await expect(tut).toBeVisible();
    await tut.getByRole('button', { name: 'Skip' }).click();
    await expect(tut).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('ninjutsu:v1:tutorial'))).toBe('done');
  });
});

test.describe('Action bar & mastery', () => {
  test('the action bar hides after 4 s idle and returns on movement', async ({ page }) => {
    await startApp(page, SIM);
    const bar = page.locator('[data-actionbar]');
    await expect(bar).not.toHaveClass(/is-hidden/);
    await page.waitForTimeout(4600);
    await expect(bar).toHaveClass(/is-hidden/);
    await page.mouse.move(400, 400);
    await expect(bar).not.toHaveClass(/is-hidden/);
    // Keyboard users bring it back too.
    await page.waitForTimeout(4600);
    await expect(bar).toHaveClass(/is-hidden/);
    await page.keyboard.press('Shift');
    await expect(bar).not.toHaveClass(/is-hidden/);
  });

  test('casting a jutsu three times masters it', async ({ page }) => {
    test.setTimeout(90_000);
    await startApp(page, SIM);
    for (let i = 0; i < 3; i++) {
      await waitScenarioDone(page);
      await waitIdle(page, 'chidori');
      await play(page, '3');
      await page.waitForFunction(
        (n) => {
          const raw = localStorage.getItem('ninjutsu:v1:mastery');
          return !!raw && JSON.parse(raw).counts.chidori >= n;
        },
        i + 1,
        { timeout: 20_000 },
      );
    }
    await expect(page.locator('.toast', { hasText: 'Mastered: One Thousand Birds' })).toBeVisible();
    await wakeBar(page);
    await page.locator('[data-action=scroll]').click();
    const sheet = page.locator('[data-sheet=scroll]');
    await expect(sheet.locator('.scroll-count')).toHaveText('1/17 mastered');
    const item = sheet.locator('[data-jutsu=chidori]');
    await expect(item).toHaveClass(/is-mastered/);
    await expect(item.locator('[data-status]')).toHaveAttribute('data-status', 'mastered');
    await expect(item.locator('.scroll-uses')).toHaveText('Used 3×');
    await page.screenshot({ path: 'test-results/scroll.png' });
  });
});
