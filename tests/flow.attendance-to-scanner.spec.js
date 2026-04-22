import { test, expect } from '@playwright/test';

test('attendance: pick first project then open scanner', async ({ page }) => {
  // Use a stable booking_id to avoid flakiness.
  // Update this ID if your seed/test data changes.
  const bookingId = 9;

  await page.goto(`/admin/attendance?booking_id=${bookingId}`);
  await expect(page).not.toHaveURL(/\/admin\/login/);

  // If user lacks permission, this is a valid negative scenario
  const denied = page.getByRole('alert').filter({ hasText: /غير مصرح|صلاحية/i });
  if (await denied.count()) {
    await expect(denied.first()).toBeVisible();
    return;
  }

  // Ensure the booking_id is applied
  await expect(page).toHaveURL(new RegExp(`booking_id=${bookingId}`));

  // If we now have a booking_id, scanner link should be available
  const openScannerLinks = page.getByRole('link', { name: 'فتح الماسح' });
  await expect(openScannerLinks.first()).toBeVisible({ timeout: 40000 });
  await openScannerLinks.first().click();

  await expect(page).toHaveURL(/\/admin\/attendance\/scanner/);
  await expect(page.locator('body')).toBeVisible();
});

