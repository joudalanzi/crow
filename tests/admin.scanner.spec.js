import { test, expect } from '@playwright/test';

test('scanner page opens (no booking_id)', async ({ page }) => {
  await page.goto('/admin/attendance/scanner');
  await expect(page).toHaveURL(/\/admin\/attendance\/scanner/);

  // We only assert the page renders; different roles may show different messaging.
  await expect(page.locator('body')).toBeVisible();
});

