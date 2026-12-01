import type { Locator, Page } from '@playwright/test';
import { expect, startApp, test } from './fixtures';

test.use({ locale: 'en-US' });

/**
 * Every option in the settings panel must change something real in the
 * running app (M6 DoD). Each test changes options through the panel and reads
 * the observable result from `window.__NINJUTSU__` or the DOM.
 */

interface Effects {
  reduceFlash: boolean | null;
  reduceShake: boolean | null;
  titles: boolean;
  hud: boolean;
  skeletonDrawn: boolean;
  holdCross: number;
  mirror: boolean;
  tier: string;
  historyFrames: number;
  audioLevel: number;
  persistLeft: number;
}

interface Transition {
  id: string;
  phase: string;
  t: number;
}

type Api = {
  effects: Effects;
  play(k: string): boolean;
  now(): number;
  scenario: string | null;
  jutsu: Record<string, { phase: string }> | null;
  transitions(since: number): Transition[];
};

const SIM = 'sim=1&debug=0';

const effects = (page: Page) =>
  page.evaluate(() => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.effects);

const effect = <K extends keyof Effects>(page: Page, key: K) =>
  expect.poll(async () => (await effects(page))[key], { timeout: 5000 });

const play = (page: Page, key: string) =>
  page.evaluate((k) => {
    const n = (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__;
    const t = n.now();
    n.play(k);
    return t;
  }, key);

const waitIdle = (page: Page, id: string) =>
  page.waitForFunction(
    (jid) => (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__.jutsu?.[jid]?.phase === 'idle',
    id,
    { timeout: 45_000 },
  );

const waitActive = (page: Page, id: string, since: number) =>
  page.waitForFunction(
    ([jid, s]) =>
      (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__
        .transitions(s as number)
        .some((x) => x.id === jid && x.phase === 'active'),
    [id, since] as const,
    { timeout: 20_000 },
  );

async function openSettings(page: Page): Promise<Locator> {
  const sheet = page.locator('[data-sheet=settings]');
  if ((await sheet.count()) === 0) await page.locator('[data-action=settings]').click();
  await expect(sheet).toBeVisible();
  return sheet;
}

async function closeSettings(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-sheet=settings]')).toHaveCount(0);
}

const toggle = (sheet: Locator, name: string) => sheet.locator(`[data-setting=${name}] [role=switch]`);
const choice = (sheet: Locator, name: string, value: string) =>
  sheet.locator(`[data-setting=${name}] [data-value=${value}]`);
const slider = (sheet: Locator, name: string) => sheet.locator(`[data-setting=${name}] input[type=range]`);

async function setSwitch(sheet: Locator, name: string, on: boolean): Promise<void> {
  const sw = toggle(sheet, name);
  if ((await sw.getAttribute('aria-checked')) !== String(on)) await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', String(on));
}

/** Measures how long a jutsu stays `active` (ms) after `since`. */
async function activeDuration(page: Page, id: string, since: number): Promise<number> {
  await waitActive(page, id, since);
  await waitIdle(page, id);
  return page.evaluate(
    ([jid, s]) => {
      const list = (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__
        .transitions(s as number)
        .filter((x) => x.id === jid);
      const start = list.find((x) => x.phase === 'active');
      const end = start && list.find((x) => x.t > start.t && x.phase !== 'active');
      return start && end ? end.t - start.t : -1;
    },
    [id, since] as const,
  );
}

test.describe('Settings have real effects', () => {
  test('sound, volume, quality, mirror, overlays, flashes and sensitivity', async ({ page }) => {
    test.setTimeout(90_000);
    await startApp(page, SIM);
    const sheet = await openSettings(page);

    // Sound & volume drive the master gain.
    await effect(page, 'audioLevel').toBeCloseTo(0.8, 2);
    await setSwitch(sheet, 'sound', false);
    await effect(page, 'audioLevel').toBe(0);
    await expect(page.locator('[data-action=sound]')).toHaveAttribute('aria-pressed', 'false');
    await setSwitch(sheet, 'sound', true);
    await slider(sheet, 'volume').fill('30');
    await effect(page, 'audioLevel').toBeCloseTo(0.3, 2);

    // Quality tier: pixel ratio, bloom and the clone frame history.
    await choice(sheet, 'quality', 'low').click();
    await effect(page, 'tier').toBe('low');
    await effect(page, 'historyFrames').toBe(8);
    await choice(sheet, 'quality', 'high').click();
    await effect(page, 'tier').toBe('high');
    await effect(page, 'historyFrames').toBe(24);

    // Mirror flips the video/landmark mapping.
    await setSwitch(sheet, 'mirror', false);
    await effect(page, 'mirror').toBe(false);
    await setSwitch(sheet, 'mirror', true);
    await effect(page, 'mirror').toBe(true);

    // Overlays.
    await setSwitch(sheet, 'showHud', false);
    await effect(page, 'hud').toBe(false);
    await expect(page.locator('.hud-chips, [data-hud]').first()).toBeHidden();
    await setSwitch(sheet, 'showHud', true);
    await effect(page, 'hud').toBe(true);
    await setSwitch(sheet, 'showTitles', false);
    await effect(page, 'titles').toBe(false);
    await setSwitch(sheet, 'showTitles', true);
    await effect(page, 'titles').toBe(true);

    // Reduce flashes switches the flash limiter (and the screen shake) to the gentle mode.
    await setSwitch(sheet, 'reduceFlash', true);
    await effect(page, 'reduceFlash').toBe(true);
    await effect(page, 'reduceShake').toBe(true);
    await setSwitch(sheet, 'reduceFlash', false);
    await effect(page, 'reduceFlash').toBe(false);

    // Sensitivity multiplies every hold time (0.7 / 1 / 1.4).
    await choice(sheet, 'sensitivity', 'relaxed').click();
    await effect(page, 'holdCross').toBeCloseTo(175, 3);
    await choice(sheet, 'sensitivity', 'strict').click();
    await effect(page, 'holdCross').toBeCloseTo(350, 3);
    await choice(sheet, 'sensitivity', 'normal').click();
    await effect(page, 'holdCross').toBeCloseTo(250, 3);

    // Hand skeleton overlay.
    await setSwitch(sheet, 'showSkeleton', true);
    await closeSettings(page);
    await play(page, '3');
    await effect(page, 'skeletonDrawn').toBe(true);
    const sheet2 = await openSettings(page);
    await setSwitch(sheet2, 'showSkeleton', false);
    await effect(page, 'skeletonDrawn').toBe(false);
  });

  test('swap hands turns the right palm into Chidori', async ({ page }) => {
    test.setTimeout(60_000);
    await startApp(page, SIM);
    const sheet = await openSettings(page);
    await setSwitch(sheet, 'swapHands', true);
    await closeSettings(page);
    let since = await play(page, '1');
    await waitActive(page, 'chidori', since);
    await waitIdle(page, 'chidori');
    const rasen = await page.evaluate(
      (s) =>
        (window as unknown as { __NINJUTSU__: Api }).__NINJUTSU__
          .transitions(s)
          .some((x) => x.id === 'rasenshuriken' && x.phase === 'active'),
      since,
    );
    expect(rasen).toBe(false);

    const sheet2 = await openSettings(page);
    await setSwitch(sheet2, 'swapHands', false);
    await closeSettings(page);
    since = await play(page, '1');
    await waitActive(page, 'rasenshuriken', since);
  });

  test('vibration follows the setting', async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript(() => {
      const calls: unknown[] = [];
      (window as unknown as { __vib: unknown[] }).__vib = calls;
      Object.defineProperty(Navigator.prototype, 'vibrate', {
        configurable: true,
        writable: true,
        value: (p: unknown) => {
          calls.push(p);
          return true;
        },
      });
      localStorage.setItem('ninjutsu:v1:settings', JSON.stringify({ v: 1, data: { kawarimiSec: 3 } }));
    });
    const vib = () => page.evaluate(() => (window as unknown as { __vib: unknown[] }).__vib.length);
    await startApp(page, SIM);
    await page.waitForTimeout(1000);

    let since = await play(page, '7');
    await waitActive(page, 'kawarimi', since);
    await expect.poll(vib).toBeGreaterThan(0);
    await waitIdle(page, 'kawarimi');

    const sheet = await openSettings(page);
    await setSwitch(sheet, 'vibration', false);
    await closeSettings(page);
    const before = await vib();
    since = await play(page, '7');
    await waitActive(page, 'kawarimi', since);
    await page.waitForTimeout(1200);
    expect(await vib()).toBe(before);
  });

  test('Kawarimi and clone durations follow the sliders', async ({ page }) => {
    test.setTimeout(150_000);
    await page.addInitScript(() =>
      localStorage.setItem(
        'ninjutsu:v1:settings',
        JSON.stringify({ v: 1, data: { kawarimiSec: 3, clonePersistSec: 5, quality: 'low' } }),
      ),
    );
    await startApp(page, SIM);
    await page.waitForTimeout(1000);

    let since = await play(page, '7');
    const short = await activeDuration(page, 'kawarimi', since);
    expect(short).toBeGreaterThan(2700);
    expect(short).toBeLessThan(3500);

    let sheet = await openSettings(page);
    await slider(sheet, 'kawarimiSec').fill('5');
    await expect(sheet.locator('[data-setting=kawarimiSec] output')).toHaveText('5 s');
    await closeSettings(page);
    since = await play(page, '7');
    const long = await activeDuration(page, 'kawarimi', since);
    expect(long).toBeGreaterThan(4700);
    expect(long).toBeLessThan(5500);

    // Tajū clones linger for clonePersistSec after the seal is released.
    const maxPersist = async (key: string) => {
      await page.evaluate(() => {
        const w = window as unknown as { __maxPersist: number; __NINJUTSU__: Api };
        w.__maxPersist = 0;
        const loop = () => {
          w.__maxPersist = Math.max(w.__maxPersist, w.__NINJUTSU__.effects.persistLeft);
          requestAnimationFrame(loop);
        };
        loop();
      });
      await play(page, key);
      await page.waitForFunction(
        () => (window as unknown as { __maxPersist: number }).__maxPersist > 0,
        null,
        { timeout: 20_000 },
      );
      await waitIdle(page, 'taju');
      return page.evaluate(() => (window as unknown as { __maxPersist: number }).__maxPersist);
    };
    const p5 = await maxPersist('6');
    expect(p5).toBeGreaterThan(4500);
    expect(p5).toBeLessThanOrEqual(5000);

    sheet = await openSettings(page);
    await slider(sheet, 'clonePersistSec').fill('8');
    await closeSettings(page);
    const p8 = await maxPersist('6');
    expect(p8).toBeGreaterThan(7500);
    expect(p8).toBeLessThanOrEqual(8000);
  });

  test('language from the panel updates everything live', async ({ page }) => {
    await startApp(page, SIM);
    const sheet = await openSettings(page);
    await choice(sheet, 'language', 'id').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(sheet.locator('h2')).toHaveText('Pengaturan');
    await expect(page.locator('[data-action=scroll]')).toContainText('Gulungan');
    await choice(sheet, 'language', 'en').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-action=scroll]')).toContainText('Scroll');
  });

  test('reset clears settings, mastery, exam record and tutorial', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('ninjutsu:v1:lang', 'en');
      localStorage.setItem('ninjutsu:v1:exam', JSON.stringify({ v: 1, best: 31_000 }));
    });
    await startApp(page, SIM);
    await waitIdle(page, 'chidori');
    await play(page, '3');
    await page.waitForFunction(() => !!localStorage.getItem('ninjutsu:v1:mastery'), null, {
      timeout: 20_000,
    });
    const sheet = await openSettings(page);
    await setSwitch(sheet, 'showSkeleton', true);
    await choice(sheet, 'quality', 'low').click();

    await sheet.getByRole('button', { name: 'Reset all settings & progress' }).click();
    await sheet.getByRole('button', { name: 'Yes, reset' }).click();
    await expect(page.locator('.toast').last()).toContainText('All settings & progress reset');
    await expect(toggle(sheet, 'showSkeleton')).toHaveAttribute('aria-checked', 'false');
    await expect(choice(sheet, 'quality', 'auto')).toHaveAttribute('aria-checked', 'true');

    const stored = await page.evaluate(() => ({
      lang: localStorage.getItem('ninjutsu:v1:lang'),
      tutorial: localStorage.getItem('ninjutsu:v1:tutorial'),
      mastery: JSON.parse(localStorage.getItem('ninjutsu:v1:mastery') ?? 'null'),
      exam: JSON.parse(localStorage.getItem('ninjutsu:v1:exam') ?? 'null'),
    }));
    expect(stored.lang).toBe('en');
    expect(stored.tutorial).toBeNull();
    expect(stored.mastery.counts.chidori).toBe(0);
    expect(stored.exam.best).toBeNull();
    await closeSettings(page);
    await page.mouse.move(300, 300);
    await page.locator('[data-action=scroll]').click();
    await expect(page.locator('[data-sheet=scroll] [data-jutsu=chidori] .scroll-uses')).toHaveText('Used 0×');
  });
});

test.describe('Camera choice (fake device)', () => {
  test('switching to the back camera requests it and turns the mirror off', async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      const calls: MediaStreamConstraints[] = [];
      (window as unknown as { __gum: MediaStreamConstraints[] }).__gum = calls;
      const md = navigator.mediaDevices;
      const orig = md.getUserMedia.bind(md);
      md.getUserMedia = (c?: MediaStreamConstraints) => {
        calls.push(JSON.parse(JSON.stringify(c ?? {})) as MediaStreamConstraints);
        return orig(c);
      };
    });
    await startApp(page, 'debug=1');
    await page.evaluate(() => {
      const p = document.querySelector<HTMLElement>('[data-debug-panel]');
      if (p) p.style.display = 'none';
    });
    const calls = () =>
      page.evaluate(() =>
        (window as unknown as { __gum: { video?: { facingMode?: unknown } }[] }).__gum.map(
          (c) => c.video?.facingMode ?? null,
        ),
      );
    expect(await calls()).toEqual(['user']);
    const sheet = await openSettings(page);
    await choice(sheet, 'facing', 'environment').click();
    await expect.poll(calls).toEqual(['user', 'environment']);
    await effect(page, 'mirror').toBe(false);
    await choice(sheet, 'facing', 'user').click();
    await expect.poll(calls).toEqual(['user', 'environment', 'user']);
    await effect(page, 'mirror').toBe(true);
    // Still rendering afterwards.
    const frames = await page.evaluate(
      () => (window as unknown as { __NINJUTSU__: { frames: number } }).__NINJUTSU__.frames,
    );
    await page.waitForFunction(
      (f) => (window as unknown as { __NINJUTSU__: { frames: number } }).__NINJUTSU__.frames > f + 10,
      frames,
    );
  });
});
