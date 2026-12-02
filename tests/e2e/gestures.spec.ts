import type { Page } from '@playwright/test';
import { expect, startApp, test } from './fixtures';

test.use({ locale: 'en-US' });

interface Transition {
  id: string;
  phase: string;
  sub: string;
  t: number;
}

async function play(page: Page, key: string): Promise<number> {
  return page.evaluate((k) => {
    const n = (window as unknown as { __NINJUTSU__: { play(k: string): boolean; now(): number } })
      .__NINJUTSU__;
    const t = n.now();
    n.play(k);
    return t;
  }, key);
}

async function transitions(page: Page, since: number): Promise<Transition[]> {
  return page.evaluate(
    (s) =>
      (
        window as unknown as { __NINJUTSU__: { transitions(s: number): Transition[] } }
      ).__NINJUTSU__.transitions(s),
    since,
  );
}

async function waitActive(page: Page, id: string, since: number, timeout = 15_000): Promise<void> {
  await page.waitForFunction(
    ([jid, s]) =>
      (window as unknown as { __NINJUTSU__: { transitions(s: number): Transition[] } }).__NINJUTSU__
        .transitions(s as number)
        .some((x) => x.id === jid && x.phase === 'active'),
    [id, since] as const,
    { timeout },
  );
}

async function waitIdle(page: Page, ids: string[], timeout = 30_000): Promise<void> {
  await page.waitForFunction(
    (list) => {
      const j = (window as unknown as { __NINJUTSU__: { jutsu: Record<string, { phase: string }> | null } })
        .__NINJUTSU__.jutsu;
      return !!j && list.every((id) => j[id]!.phase === 'idle');
    },
    ids,
    { timeout },
  );
}

const SEAL_JUTSU = ['kageBunshin', 'taju', 'kawarimi', 'katon', 'chakra', 'odama', 'shinraTensei'];

test.describe('Simulator triggers every seal and hand pose (M2)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        'ninjutsu:v1:settings',
        JSON.stringify({ v: 1, data: { quality: 'medium', kawarimiSec: 3, clonePersistSec: 5 } }),
      ),
    );
    await startApp(page, 'sim=1');
  });

  const cases: [key: string, id: string][] = [
    ['5', 'kageBunshin'],
    ['7', 'kawarimi'],
    ['0', 'chakra'],
    ['8', 'odama'],
    ['p', 'shinraTensei'],
  ];

  for (const [key, id] of cases) {
    test(`key ${key} → ${id} (and no other seal jutsu)`, async ({ page }) => {
      const since = await play(page, key);
      await waitActive(page, id, since);
      const tr = await transitions(page, since);
      const others = tr.filter((x) => SEAL_JUTSU.includes(x.id) && x.id !== id && x.phase === 'active');
      // Tajū may follow Kage Bunshin only when the seal is held long enough (key 6).
      expect(others.map((x) => x.id)).toEqual([]);
    });
  }

  test('key 6 → Tajū after holding the cross seal', async ({ page }) => {
    const since = await play(page, '6');
    await waitActive(page, 'kageBunshin', since);
    await waitActive(page, 'taju', since);
    const tr = await transitions(page, since);
    const kb = tr.find((x) => x.id === 'kageBunshin' && x.phase === 'active')!;
    const tj = tr.find((x) => x.id === 'taju' && x.phase === 'active')!;
    expect(tj.t - kb.t).toBeGreaterThan(2000);
    // Kage Bunshin shows two clones; Tajū multiplies them right away (cap 4 / 6 / 8 per tier).
    await page.waitForFunction(
      () =>
        (window as unknown as { __NINJUTSU__: { effects: { clones: number } } }).__NINJUTSU__.effects
          .clones >= 4,
      null,
      { timeout: 3000 },
    );
  });

  test('keys 1, 3, 4, V → one-hand jutsu; key 2 → throw', async ({ page }) => {
    for (const [key, id] of [
      ['1', 'rasenshuriken'],
      ['3', 'chidori'],
      ['4', 'eiso'],
      ['v', 'kamui'],
      ['2', 'throw'],
    ] as const) {
      const since = await play(page, key);
      await waitActive(page, id, since);
      await waitIdle(page, ['rasenshuriken', 'chidori', 'eiso', 'kamui', 'throw']);
    }
  });

  test('key 9 → Katon from two right fingers, the fire comes out of the mouth', async ({ page }) => {
    const since = await play(page, '9');
    await waitActive(page, 'katon', since);
    await page.waitForFunction(
      (s) =>
        (
          window as unknown as { __NINJUTSU__: { transitions(s: number): { id: string; sub: string }[] } }
        ).__NINJUTSU__
          .transitions(s)
          .some((x) => x.id === 'katon' && x.sub === 'fire'),
      since,
      { timeout: 10_000 },
    );
    const k = await page.evaluate(
      () => (window as unknown as { __NINJUTSU__: { katon: { origin: string } | null } }).__NINJUTSU__.katon,
    );
    expect(k?.origin).toBe('mouth');
    const tr = await transitions(page, since);
    expect(tr.filter((x) => SEAL_JUTSU.includes(x.id) && x.id !== 'katon' && x.phase === 'active')).toEqual(
      [],
    );
  });

  for (const [key, id] of [
    ['t', 'amaterasu'],
    ['u', 'susanoo'],
    ['i', 'kirin'],
    ['g', 'hachimon'],
  ] as const) {
    test(`key ${key.toUpperCase()} → ${id}`, async ({ page }) => {
      const since = await play(page, key);
      await waitActive(page, id, since);
      const tr = await transitions(page, since);
      // With the Mangekyō on, two fists call Susanoo, not Chakra Mode.
      if (id === 'susanoo') expect(tr.filter((x) => x.id === 'chakra' && x.phase === 'active')).toEqual([]);
      // Kirin turns the Chidori into the strike.
      if (id === 'kirin') expect(tr.some((x) => x.id === 'chidori' && x.phase === 'active')).toBe(true);
    });
  }

  test('keys S and M → Sharingan / Mangekyō from closed eyes', async ({ page }) => {
    const since = await play(page, 's');
    await waitActive(page, 'sharingan', since);
    await page.waitForFunction(
      () =>
        (window as unknown as { __NINJUTSU__: { jutsu: Record<string, { sub: string }> } }).__NINJUTSU__.jutsu
          .sharingan.sub === 'tomoe',
    );
    // Closing the eyes ≥ 2 s while it runs upgrades it to the Mangekyō.
    await play(page, 'm');
    await page.waitForFunction(
      () =>
        (window as unknown as { __NINJUTSU__: { jutsu: Record<string, { sub: string }> } }).__NINJUTSU__.jutsu
          .sharingan.sub === 'mangekyo',
      null,
      { timeout: 10_000 },
    );
  });

  test('key K → clone combo', async ({ page }) => {
    const since = await play(page, 'k');
    await waitActive(page, 'combo', since, 20_000);
  });

  test('HUD shows pose chips and a progress ring while a seal charges', async ({ page }) => {
    await play(page, '0');
    await expect(page.locator('.hud-chip-right[data-pose=fist]')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('.hud-chip-right')).toContainText('Right');
    await expect(page.locator('.hud-chip-right')).toContainText('fist');
    await expect(page.locator('[data-hud-ring]')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('.hud-ring-label')).toHaveText('Two fists');
    await page.screenshot({ path: 'test-results/m2-hud-fists.png' });
  });

  test('the landmark recorder downloads a JSON fixture', async ({ page }) => {
    await play(page, '5');
    const download = page.waitForEvent('download');
    await page.evaluate(() =>
      (window as unknown as { __NINJUTSU__: { record(s: number, l: string): void } }).__NINJUTSU__.record(
        1.2,
        'cross',
      ),
    );
    const d = await download;
    expect(d.suggestedFilename()).toMatch(/^ninjutsu-landmarks-cross-.*\.json$/);
    const path = await d.path();
    const fs = await import('node:fs');
    const data = JSON.parse(fs.readFileSync(path, 'utf8')) as {
      format: string;
      frames: { hands: unknown[] }[];
    };
    expect(data.format).toBe('ninjutsu-landmarks');
    expect(data.frames.length).toBeGreaterThan(20);
    expect(data.frames.some((f) => f.hands.length === 2)).toBe(true);
    await d.saveAs('test-results/fixture-cross.json');
  });
});
