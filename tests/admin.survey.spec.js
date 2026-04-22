import { test, expect } from '@playwright/test';

test('survey admin page opens', async ({ page }) => {
  await page.goto('/admin/survey');
  await expect(page).toHaveURL(/\/admin\/survey/);

  await expect(page).not.toHaveURL(/\/admin\/login/);

  // Wait for app shell to render (AuthContext ready)
  await page.waitForLoadState('domcontentloaded');

  // If user lacks permission, page shows an alert instead of normal content
  const alert = page.getByRole('alert');
  if (await alert.count()) {
    await expect(alert.first()).toContainText(/غير مصرح|صلاحية|تحتاج صلاحية|لا يوجد توكن/i, { timeout: 15000 });
    return;
  }

  // Title may vary (e.g., "استبيان المشاريع" / "استبيان — ...")
  await expect(page.locator('h1')).toContainText(/استبيان/, { timeout: 20000 });
});

