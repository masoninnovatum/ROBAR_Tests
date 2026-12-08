// 2026-12-03: FD_BasicFunctions-1.1 data (alias FD4): Items field ItemNumberA "Sterile Method" of label type CLROLtFD must have Drop Down ticked and Drop Down Language = Spanish (as on TST703); VAL703 had it unticked.
// Idempotent. Env: ROBAR_BASE_URL / ROBAR_DB_NAME for another environment. Never touches Read Only.
import { test } from '@playwright/test';
import { CLROLtFD } from '../../support/fixtures';
import { loginAs, openMenuItem, findFrame, PASSWORD } from '../../support/robar';
import * as dui from '../../support/dynamic-ui';
import { sql } from '../Informal/informal-support';

const LT = CLROLtFD;
test.use({ actionTimeout: 20_000 });

test('FD4 data: Drop Down + Spanish on ItemNumberA of CLROLtFD', async ({ page }) => {
  test.setTimeout(480_000);
  const cur = () => sql(`select IsDropDown, isnull(DropDownLanguage,''), ReadOnly from FieldDefs where LabelType='${LT}' and FileForm='items' and FieldName='ItemNumberA'`)[0];
  console.log('before', JSON.stringify(cur()));
  if (cur()[0] === '1' && cur()[1] === 'Spanish') { console.log('already set'); return; }
  const { USERNAME } = await import('../../support/robar');
  await page.context().clearCookies();
  await page.goto('about:blank');
  await loginAs(page, USERNAME, PASSWORD);
  await openMenuItem(page, 'Field Defs Management');
  const f = await findFrame(page, 'FieldDefs', 60_000);
  await f.locator('#ddlLabelTypes').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(2500);
  await f.locator('#ddlLabelTypes').selectOption({ label: LT });
  await page.waitForTimeout(1500);
  while ((await f.locator('.criteriaFilter-Filter').count()) > 0) {
    await f.locator('.criteriaFilter-Filter span:has-text("Remove"), .criteriaFilter-Filter a:has-text("Remove")').first().click({ timeout: 5000 });
    await page.waitForTimeout(400);
  }
  await f.locator('#txtResultLimit').evaluate((el) => { const i = el as HTMLInputElement; i.value = '1000'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
  await dui.retrieve(page, f, 'CurrentCaption', 'Exactly Matches', 'Sterile Method');
  await dui.selectGridRow(f, 'Sterile Method');
  const d = await dui.openFormDialog(f, 'edit');
  if (!(await d.locator('#IsDropDown').isChecked())) await d.locator('#IsDropDown').check();
  await d.locator('#DropDownLanguage').selectOption({ label: 'Spanish' });
  await dui.submitForm(f);
  await page.waitForTimeout(1500);
  console.log('after', JSON.stringify(cur()));
  if (cur()[0] !== '1' || cur()[1] !== 'Spanish') throw new Error('FD4 Drop Down / language not saved');
});
