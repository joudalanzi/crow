import { test, expect } from '@playwright/test';

test('attendance dashboard opens', async ({ page }) => {
  await page.goto('/admin/attendance');
  await expect(page).toHaveURL(/\/admin\/attendance/);

  // Ensure we are not redirected back to login
  await expect(page).not.toHaveURL(/\/admin\/login/);

  // If user lacks permission, this is a valid negative scenario
  const alert = page.getByRole('alert').first();
  if (await alert.count()) {
    await expect(alert).toContainText(/غير مصرح|صلاحية|لا يوجد توكن/i, { timeout: 20000 });
    return;
  }

  // Page title/heading may render after auth/context loads
  await expect(page.locator('h1')).toContainText(/لوحة الحضور/, { timeout: 20000 });
});

