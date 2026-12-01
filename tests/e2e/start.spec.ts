import { expect, test } from './fixtures';

test.describe('Scenario 1 — start screen & language', () => {
  test.use({ locale: 'en-US' });

  test('shows the start screen in English by default', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('忍術 — Ninjutsu');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.start-title .kanji')).toHaveText('忍術');
    await expect(page.locator('[data-action=begin]')).toHaveText('Enable camera & begin');
    await expect(
      page.getByText('Nothing is recorded, uploaded, or saved. Everything runs in this browser tab.'),
    ).toBeVisible();
    await expect(
      page.getByText('On a phone, hold it steady or prop it up — you need both hands free.'),
    ).toBeVisible();
    // Top 4 jutsu visible, the rest behind "See all".
    await expect(page.locator('#sign-list .sign')).toHaveCount(4);
    await expect(page.locator('#sign-list-more')).toBeHidden();
    await page.getByRole('button', { name: 'See all 13 jutsu' }).click();
    await expect(page.locator('#sign-list-more')).toBeVisible();
    await expect(page.locator('#sign-list-more .sign')).toHaveCount(10);
    // Credits.
    await expect(page.locator('.credits a[href="https://github.com/SyamayDev"]')).toBeVisible();
    await expect(
      page.getByText('Non-commercial fan project. Naruto © Masashi Kishimoto / Shueisha. Not affiliated.'),
    ).toBeVisible();
  });

  test('toggles the language instantly and remembers it', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Bahasa Indonesia' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(page.locator('[data-action=begin]')).toHaveText('Aktifkan kamera & mulai');
    await expect(
      page.getByText(
        'Tidak ada yang direkam, diunggah, atau disimpan. Semuanya berjalan di tab browser ini.',
      ),
    ).toBeVisible();
    await expect(page.locator('[data-action=help]')).toHaveAttribute('aria-label', 'Bantuan');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(page.locator('[data-action=begin]')).toHaveText('Aktifkan kamera & mulai');
    await expect(
      page.getByText(
        'Proyek penggemar non-komersial. Naruto © Masashi Kishimoto / Shueisha. Tidak berafiliasi.',
      ),
    ).toBeVisible();

    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-action=begin]')).toHaveText('Enable camera & begin');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('Scenario 1 — language detection', () => {
  test.use({ locale: 'id-ID' });

  test('picks Indonesian when the browser language starts with "id"', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(page.locator('[data-action=begin]')).toHaveText('Aktifkan kamera & mulai');
  });
});
