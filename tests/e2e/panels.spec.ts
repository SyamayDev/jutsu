import { expect, test } from './fixtures';

test.use({ locale: 'en-US' });

test.describe('Scenario 3 — help & settings panels', () => {
  test('help opens and closes with the button, Esc, close and backdrop', async ({ page }) => {
    await page.goto('/');
    const help = page.locator('[data-sheet=help]');

    await page.locator('[data-action=help]').click();
    await expect(help).toBeVisible();
    await expect(help).toHaveAttribute('role', 'dialog');
    await expect(help.locator('.guide')).toHaveCount(18);
    await page.keyboard.press('Escape');
    await expect(help).toHaveCount(0);
    await expect(page.locator('[data-action=help]')).toBeFocused();

    await page.locator('[data-action=help]').click();
    await expect(help).toBeVisible();
    await help.getByRole('button', { name: 'Close' }).click();
    await expect(help).toHaveCount(0);

    await page.locator('[data-action=help]').click();
    await expect(help).toBeVisible();
    await page.mouse.click(8, 450);
    await expect(help).toHaveCount(0);
  });

  test('focus stays trapped inside an open panel', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-action=help]').click();
    const help = page.locator('[data-sheet=help]');
    await expect(help).toBeVisible();
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      expect(await help.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Shift+Tab');
      expect(await help.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
  });

  test('settings changes are saved and survive a reload', async ({ page }) => {
    await page.goto('/');
    const sheet = page.locator('[data-sheet=settings]');
    await page.locator('[data-action=settings]').click();
    await expect(sheet).toBeVisible();

    const skeleton = sheet.locator('[data-setting=showSkeleton] [role=switch]');
    await expect(skeleton).toHaveAttribute('aria-checked', 'false');
    await skeleton.click();
    await expect(skeleton).toHaveAttribute('aria-checked', 'true');

    await sheet.locator('[data-setting=quality] [data-value=high]').click();
    await sheet.locator('[data-setting=sensitivity] [data-value=strict]').click();
    await sheet.locator('[data-setting=kawarimiSec] input[type=range]').fill('8');
    await expect(sheet.locator('[data-setting=kawarimiSec] output')).toHaveText('8 s');

    // Back camera restores the conventional mirror default (off).
    await sheet.locator('[data-setting=facing] [data-value=environment]').click();
    await expect(sheet.locator('[data-setting=mirror] [role=switch]')).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await sheet.locator('[data-setting=facing] [data-value=user]').click();
    await expect(sheet.locator('[data-setting=mirror] [role=switch]')).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);

    await page.reload();
    await page.locator('[data-action=settings]').click();
    await expect(sheet.locator('[data-setting=showSkeleton] [role=switch]')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(sheet.locator('[data-setting=quality] [data-value=high]')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(sheet.locator('[data-setting=sensitivity] [data-value=strict]')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(sheet.locator('[data-setting=kawarimiSec] output')).toHaveText('8 s');
  });

  test('language switch inside settings updates the open panel live', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-action=settings]').click();
    const sheet = page.locator('[data-sheet=settings]');
    await expect(sheet.locator('.sheet-title')).toHaveText('Settings');
    await sheet.locator('[data-setting=language] [data-value=id]').click();
    await expect(sheet.locator('.sheet-title')).toHaveText('Pengaturan');
    await expect(sheet.locator('[data-setting=kawarimiSec] output')).toHaveText('5 dtk');
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await expect(page.locator('[data-action=begin]')).toHaveText('Aktifkan kamera & mulai');
  });

  test('sound toggle in the top bar is remembered', async ({ page }) => {
    await page.goto('/');
    const sound = page.locator('[data-action=sound]');
    await expect(sound).toHaveAttribute('aria-pressed', 'true');
    await sound.click();
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    await page.reload();
    await expect(page.locator('[data-action=sound]')).toHaveAttribute('aria-pressed', 'false');
  });

  test('reset clears settings after confirmation', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-action=settings]').click();
    const sheet = page.locator('[data-sheet=settings]');
    await sheet.locator('[data-setting=swapHands] [role=switch]').click();
    await expect(sheet.locator('[data-setting=swapHands] [role=switch]')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await sheet.locator('[data-setting=reset] .btn-danger').first().click();
    await sheet.getByRole('button', { name: 'Yes, reset' }).click();
    await expect(sheet.locator('[data-setting=swapHands] [role=switch]')).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await expect(page.locator('.toast')).toHaveText('All settings & progress reset');
  });
});
