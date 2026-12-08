// Informal testing 2026-12-02, setup: store values in u2 and u3 of CLROEXI4 (label type CLROLtP1) BEFORE u2 is made Read Only (afterwards it cannot be typed into).
import { test, expect } from '@playwright/test';
import { CLROEXI4, CLROLtP1 } from '../../support/fixtures';
import { login } from '../../support/robar';
import * as cm from '../../support/campaign-manager';
import { sql } from './informal-support';

test('informal setup: values in u2 / u3 of CLROEXI4', async ({ page }) => {
  test.setTimeout(240_000);
  await login(page);
  await cm.goToItem(page, CLROEXI4, CLROLtP1);
  const f = page.mainFrame();
  await f.locator('#groups ul a').filter({ hasText: 'Other' }).first().click({ timeout: 8000 });
  await page.waitForTimeout(500);
  await f.locator('input[name="u2"]').fill('CL INF Stored');
  await f.locator('input[name="u3"]').fill('CL INF Plain');
  const [saved] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/items/') && r.request().method() === 'POST', { timeout: 20_000 }),
    f.click('button:has-text("Save")'),
  ]);
  expect(saved.status()).toBe(200);
  await page.waitForTimeout(2000);
  const r = sql(`select u2, u3 from Items where ItemNumber='${CLROEXI4}' and LabelType='${CLROLtP1}'`)[0];
  console.log('stored', JSON.stringify(r));
  expect(r[0]).toBe('CL INF Stored');
});
