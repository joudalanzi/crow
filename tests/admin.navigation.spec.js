import { test, expect } from '@playwright/test';

test('admin dashboard loads', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin/);

  await expect(page).not.toHaveURL(/\/admin\/login/);

  // Sidebar item may be rendered as a button or link
  const projectsNav = page.getByRole('button', { name: 'المشاريع' }).or(page.getByRole('link', { name: 'المشاريع' }));
  await expect(projectsNav).toBeVisible({ timeout: 20000 });
});

