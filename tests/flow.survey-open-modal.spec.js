import { test, expect } from '@playwright/test';

test('survey: pick first project and ensure modal opens', async ({ page }) => {
  await page.goto('/admin/survey');
  await expect(page).not.toHaveURL(/\/admin\/login/);

  // Permission negative scenario
  const token = await page.evaluate(() => localStorage.getItem('ghuraab_token'));
  if (!token) test.skip(true, 'No JWT token / API not connected (negative scenario).');

  // Prefer clicking first project card if present (more reliable than select)
  const projectsSection = page.getByRole('region', { name: /المشاريع/i }).first();
  const projectCardBtn = (await projectsSection.count())
    ? projectsSection.getByRole('button', { name: 'فتح الاستبيان' }).first()
    : page.getByRole('button', { name: 'فتح الاستبيان' }).nth(0);

  const picker = page.getByLabel('اختيار مشروع للاستبيان');

  // Wait for projects UI to appear (cards or picker), or an explicit empty-state.
  await Promise.race([
    projectCardBtn.first().waitFor({ state: 'visible', timeout: 30000 }).catch(() => {}),
    picker.first().waitFor({ state: 'visible', timeout: 30000 }).catch(() => {}),
    page.getByText(/لا توجد مشاريع/i).first().waitFor({ state: 'visible', timeout: 30000 }).catch(() => {}),
  ]);

  if (await page.getByText(/لا توجد مشاريع/i).count()) return;

  if (await projectCardBtn.count()) {
    await projectCardBtn.click();
  } else if (await picker.count()) {
    await expect(picker).toBeVisible({ timeout: 30000 });
    await expect(picker).toBeEnabled({ timeout: 30000 });
    const options = picker.locator('option');
    const n = await options.count();
    if (n > 1) {
      const value = await options.nth(1).getAttribute('value');
      if (value) await picker.selectOption(value);
    }
  } else {
    throw new Error('Could not find projects card button or project picker on survey page.');
  }

  // If modal already opened due to selection, don't click "open" again.
  const saveBtn = page.getByRole('button', { name: 'حفظ الاستبيان' });
  if (!(await saveBtn.count())) {
    // When booking_id is set, modal should open automatically, but we also have a button.
    const openBtn = page.getByRole('button', { name: 'فتح الاستبيان' }).first();
    if (await openBtn.count()) {
      await openBtn.click({ force: true });
    }
  }

  // If there are no projects, accept as valid empty-state
  if (await page.getByText(/لا توجد مشاريع/i).count()) return;

  // The modal content should include an obvious action button
  await expect(saveBtn).toBeVisible({ timeout: 40000 });
});

