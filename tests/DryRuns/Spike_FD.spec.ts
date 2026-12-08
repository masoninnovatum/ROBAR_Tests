import { test } from '@playwright/test';
import { CLROAll01, CLROLtFD } from '../support/fixtures';
import { loginAs, openMenuItem, findFrame, PASSWORD } from '../support/robar';
test.use({ actionTimeout: 15_000 });
test('spike FD3', async ({ page }) => {
  test.setTimeout(200_000);
  await loginAs(page, CLROAll01, PASSWORD);
  await openMenuItem(page, 'Field Defs Management');
  const f = await findFrame(page, 'FieldDefs');
  await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 }); await page.waitForTimeout(2500);
  await f.locator('#ddlLabelTypes').selectOption({ label: CLROLtFD }); await page.waitForTimeout(1500);
  while ((await f.locator('.criteriaFilter-Filter').count()) > 0) { await f.locator('.criteriaFilter-Filter span:has-text("Remove")').first().click(); await page.waitForTimeout(400); }
  await f.locator('.criteriaFilter-AddButton span:not(.ui-icon)').click(); await page.waitForTimeout(500);
  await f.locator('select[name="dvFilters[0].Column"]').selectOption({ label: 'Caption' });
  await f.locator('select[name="dvFilters[0].Operator"]').selectOption({ label: 'Exactly Matches' }); await page.waitForTimeout(800);
  console.log('VALUE editor', await f.locator('[name="dvFilters[0].Value"]').evaluate((e) => e.tagName));
  const sel = f.locator('select[name="dvFilters[0].Value"]');
  if (await sel.count()) { console.log('OPTS', JSON.stringify((await sel.locator('option').allInnerTexts()).slice(0, 8))); await sel.selectOption({ label: 'User Defined 1' }); }
  await f.click('#btnRetrieveData'); await page.waitForTimeout(2500);
  console.log('ROWS', await f.locator('tr.jqgrow').count());
  console.log('CELLS', JSON.stringify(await f.locator('tr.jqgrow').first().locator('td').evaluateAll((t) => t.map((x) => x.getAttribute('aria-describedby') + '=' + (x.textContent || '').trim()))));
});
