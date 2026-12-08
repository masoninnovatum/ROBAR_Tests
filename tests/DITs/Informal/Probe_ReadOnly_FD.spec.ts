import { test } from '@playwright/test';
import { CLROLtF2 } from '../../support/fixtures';
import type { Frame } from '@playwright/test';
import { openMenuItem, login, findFrame } from '../../support/robar';
import * as dui from '../../support/dynamic-ui';

test('probe: Read Only checkbox state on Field Defs edit dialog', async ({ page }) => {
  test.setTimeout(240_000);
  await login(page);
  await openMenuItem(page, 'Field Defs Management');
  const f: Frame = await findFrame(page, 'FieldDefs');
  await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
  await page.waitForTimeout(2500);
  await f.locator('#ddlLabelTypes').selectOption({ label: CLROLtF2 });
  await page.waitForTimeout(1500);
  while ((await f.locator('.criteriaFilter-Filter').count()) > 0) {
    await f.locator('.criteriaFilter-Filter span:has-text("Remove"), .criteriaFilter-Filter a:has-text("Remove")').first().click();
    await page.waitForTimeout(400);
  }
  await f.locator('#txtResultLimit').evaluate((el) => { const i = el as HTMLInputElement; i.value = '1000'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
  for (const share of ['I_u2', 'I_Pkg', 'I_Ver', 'I_Num', 'I_Temperaturenumberr', 'I_Sterile']) {
    const rows = await dui.retrieve(page, f, 'ReplacementString', 'Exactly Matches', share);
    console.log(share, 'rows', rows.length);
    await dui.selectGridRow(f, share);
    const d = await dui.openFormDialog(f, 'edit');
    const state = await d.locator('input, select').evaluateAll((els) => Object.fromEntries(els.filter((e) => (e as HTMLInputElement).id && ['ReadOnly','IsDropDown','DropDownLanguage'].includes((e as HTMLInputElement).id)).map((e) => [(e as HTMLInputElement).id, ((e as HTMLInputElement).disabled ? 'disabled' : 'enabled') + ((e as HTMLInputElement).checked ? '+checked' : '')])));
    console.log(share, 'state', JSON.stringify(state));
    console.log(share, 'text', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 160));
    await f.locator('#cData').click();
    await page.waitForTimeout(800);
  }
});
