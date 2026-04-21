import { test, expect } from '@playwright/test';

test('home page loads', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).toBeVisible();
});

test('blog page loads', async ({ page }) => {
  await page.goto('/blog');
  await expect(page.locator('body')).toBeVisible();
});

