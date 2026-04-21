import { test as setup, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

function authStateHasToken(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const json = JSON.parse(raw);
    const origins = Array.isArray(json?.origins) ? json.origins : [];
    for (const o of origins) {
      const ls = Array.isArray(o?.localStorage) ? o.localStorage : [];
      const token = ls.find((i) => i?.name === 'ghuraab_token')?.value;
      if (token && String(token).trim()) return true;
    }
  } catch {
    // ignore
  }
  return false;
}

setup('authenticate (admin)', async ({ page }) => {
  setup.setTimeout(180000);
  // If auth state already exists, don't require manual login again.
  const authPath = path.resolve('.auth', 'admin.json');
  if (fs.existsSync(authPath)) {
    if (authStateHasToken(authPath)) return;
    try {
      fs.unlinkSync(authPath);
    } catch {
      // ignore
    }
  }
  await page.goto('/admin/login');

  // سجّلي دخول يدويًا في النافذة اللي تفتح.
  // بعد نجاح الدخول وانتقالك للوحة الإدارة، بنحفظ الجلسة في ملف محلي.
  // ملاحظة: لا يكفي انتظار /admin* لأن /admin/login يطابق أيضاً.
  // ننتظر توكن الدخول في localStorage ثم ننتظر صفحة لوحة الإدارة.
  await page.waitForFunction(() => Boolean(localStorage.getItem('ghuraab_token')), null, { timeout: 120000 });
  await page.waitForURL(/\/admin(?!\/login)/, { timeout: 120000 });
  await expect(page).not.toHaveURL(/\/admin\/login/);

  const authDir = path.resolve('.auth');
  fs.mkdirSync(authDir, { recursive: true });
  await page.context().storageState({ path: path.join(authDir, 'admin.json') });
});

