// Informal testing helper (not a recorded test): ticks Read Only on u2 of CLROLtP1 again, after an interrupted run left it off.
import { test } from '@playwright/test';
import { CLROLtP1 } from '../../support/fixtures';
import { openMenuItem, findFrame } from '../../support/robar';
import * as dui from '../../support/dynamic-ui';
import { sql, freshLogin } from './informal-support';

test('re-tick Read Only on u2', async ({ page }) => {
  test.setTimeout(240_000);
  await freshLogin(page);
  await openMenuItem(page, 'Field Defs Management');
  const f = await findFrame(page, 'FieldDefs');
  await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
  await page.waitForTimeout(2500);
  await f.locator('#ddlLabelTypes').selectOption({ label: CLROLtP1 });
  await page.waitForTimeout(1500);
  while ((await f.locator('.criteriaFilter-Filter').count()) > 0) {
    await f.locator('.criteriaFilter-Filter span:has-text("Remove"), .criteriaFilter-Filter a:has-text("Remove")').first().click({ timeout: 5000 });
    await page.waitForTimeout(400);
  }
  await f.locator('#txtResultLimit').evaluate((el) => { const i = el as HTMLInputElement; i.value = '1000'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
  await dui.retrieve(page, f, 'ReplacementString', 'Exactly Matches', 'I_u2');
  await dui.selectGridRow(f, 'I_u2');
  const d = await dui.openFormDialog(f, 'edit');
  await d.locator('#ReadOnly').check();
  await dui.submitForm(f);
  await page.waitForTimeout(1500);
  console.log('u2 ReadOnly =', sql(`select ReadOnly from FieldDefs where LabelType='${CLROLtP1}' and FileForm='items' and FieldName='u2'`)[0][0]);
});
