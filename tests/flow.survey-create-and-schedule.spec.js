import { test, expect } from '@playwright/test';

const BOOKING_ID = 9;

test('survey: create and schedule for booking 9', async ({ page }) => {
  const uniq = `اختبار تلقائي ${Date.now()}`;

  await page.goto(`/admin/survey?booking_id=${BOOKING_ID}`);
  await expect(page).not.toHaveURL(/\/admin\/login/);

  // If backend/token isn't available, accept as valid negative scenario.
  const token = await page.evaluate(() => localStorage.getItem('ghuraab_token'));
  const noTokenText = page.getByText(/لا يوجد توكن تسجيل دخول للسيرفر|لا يوجد توكن|غير مصرح|صلاحية/i);
  if (!token || (await noTokenText.count())) {
    test.skip(true, 'No JWT token / API not connected (negative scenario).');
  }

  // Modal should be open (minimal crowds -> survey overlay)
  await expect(page.getByRole('button', { name: 'حفظ الاستبيان' })).toBeVisible({ timeout: 40000 });

  // Create survey
  const titleInput = page.getByPlaceholder('مثال: تقييم الفعالية');
  await expect(titleInput).toBeVisible();
  await titleInput.fill(uniq);

  // Capture the create request result (more reliable than waiting for UI text)
  const optionsBefore = await page.locator('select option').count().catch(() => 0);
  const createReqPromise = page.waitForRequest((r) => {
    return (
      r.method() === 'POST' &&
      /\/api\/admin\/bookings\/\d+\/crowds\/surveys\b/.test(r.url())
    );
  }, { timeout: 60000 });

  await page.getByRole('button', { name: 'حفظ الاستبيان' }).click();

  const createReq = await createReqPromise;
  const createResp = await createReq.response();
  if (!createResp) {
    throw new Error('Create survey request was sent but no response was received.');
  }
  const status = createResp.status();
  const respText = await createResp.text().catch(() => '');
  let createdSurveyId = null;
  try {
    const json = JSON.parse(respText || '{}');
    const id = Number(json?.id || 0);
    if (Number.isFinite(id) && id > 0) createdSurveyId = String(id);
  } catch {
    // ignore
  }
  test.info().attach('create_survey_response.txt', {
    body: `status=${status}\nurl=${createResp.url()}\n\n${respText}`.slice(0, 20000),
    contentType: 'text/plain',
  });
  if (status < 200 || status >= 300) {
    throw new Error(`Create survey failed (HTTP ${status}). See attachment: create_survey_response.txt`);
  }
  if (!createdSurveyId) {
    throw new Error('Create survey succeeded but response did not include an id.');
  }

  // Ensure it was created: it should appear as an <option> in the survey selector.
  // If the backend rejects the creation (permissions/validation), we skip with a helpful signal.
  const createdOption = page.locator(`select option[value="${createdSurveyId}"]`).first();
  await expect(createdOption).toHaveCount(1, { timeout: 20000 });

  // Schedule send (far future to avoid actual sending)
  await expect(page.getByText('جدولة إرسال الاستبيان')).toBeVisible({ timeout: 20000 });

  // Choose the newly created survey from dropdown (the one containing the option)
  const surveySelect = page.locator('select').filter({ has: page.locator(`option[value="${createdSurveyId}"]`) }).first();
  await expect(surveySelect).toHaveCount(1, { timeout: 20000 });
  await surveySelect.selectOption(createdSurveyId);

  // Set send date/time far future
  const sendDate = page.locator('input[type=\"date\"]').first();
  const sendTime = page.locator('input[type=\"time\"]').first();
  // Inputs may be inside an overflow modal and not considered "visible" by Playwright.
  // Set values via DOM events to avoid flakiness.
  await expect(sendDate).toHaveCount(1, { timeout: 20000 });
  await expect(sendTime).toHaveCount(1, { timeout: 20000 });
  await page.evaluate(() => {
    const dateEl = document.querySelector('input[type="date"]');
    const timeEl = document.querySelector('input[type="time"]');
    if (!dateEl || !timeEl) throw new Error('Missing date/time inputs');
    if (dateEl instanceof HTMLInputElement) {
      dateEl.value = '2099-01-01';
      dateEl.dispatchEvent(new Event('input', { bubbles: true }));
      dateEl.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (timeEl instanceof HTMLInputElement) {
      timeEl.value = '23:59';
      timeEl.dispatchEvent(new Event('input', { bubbles: true }));
      timeEl.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });

  // Schedule
  const scheduleBtn = page.getByRole('button', { name: 'جدولة الإرسال' });
  await expect(scheduleBtn).toBeVisible({ timeout: 20000 });
  await scheduleBtn.click();

  // Ensure dispatches section exists (may appear after refresh)
  await expect(page.getByText('إرسالات الاستبيان')).toBeVisible({ timeout: 40000 });
});

