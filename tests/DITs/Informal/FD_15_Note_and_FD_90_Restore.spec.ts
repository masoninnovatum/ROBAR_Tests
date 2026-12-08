// Informal testing 2026-12-02. FD-16 (Note: Item Number / Label Type accepted) runs before the Campaign Manager tests; FD-17 / CM-14 (switch Read Only off again, field unlocks) after them (set INFORMAL_PART=restore).
import { test } from '@playwright/test';
import { CLROAll01, CLROEXI4, CLROLtP1 } from '../../support/fixtures';
import type { Frame, Locator, Page } from '@playwright/test';
import { openMenuItem, findFrame } from '../../support/robar';
import * as dui from '../../support/dynamic-ui';
import * as cm from '../../support/campaign-manager';
import { run, sql, freshLogin } from './informal-support';

const LT = CLROLtP1;
const PART = process.env.INFORMAL_PART ?? 'note';

async function openFD(page: Page): Promise<Frame> {
  await freshLogin(page);
  await openMenuItem(page, 'Field Defs Management');
  const f = await findFrame(page, 'FieldDefs');
  await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
  await page.waitForTimeout(2500);
  await f.locator('#ddlLabelTypes').selectOption({ label: LT });
  await page.waitForTimeout(1500);
  while ((await f.locator('.criteriaFilter-Filter').count()) > 0) {
    await f.locator('.criteriaFilter-Filter span:has-text("Remove"), .criteriaFilter-Filter a:has-text("Remove")').first().click({ timeout: 5000 });
    await page.waitForTimeout(400);
  }
  await f.locator('#txtResultLimit').evaluate((el) => { const i = el as HTMLInputElement; i.value = '1000'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
  return f;
}
async function openField(page: Page, f: Frame, sharename: string): Promise<Locator> {
  const rows = await dui.retrieve(page, f, 'ReplacementString', 'Exactly Matches', sharename);
  if (rows.length !== 1) throw new Error(`expected 1 row for ${sharename}, got ${rows.length}`);
  await dui.selectGridRow(f, sharename);
  return dui.openFormDialog(f, 'edit');
}
const ro = (fieldName: string) => sql(`select ReadOnly from FieldDefs where LabelType='${LT}' and FileForm='items' and FieldName='${fieldName}'`)[0][0];

test('Field Definitions: Note case and restore', async ({ page }) => {
  test.setTimeout(1_800_000);
  if (PART === 'note') {
    await run(page, { id: 'FD-16', area: 'Field Definitions', kind: 'Positive', req: 'FDM.20261116.F.1.1 (Note)', title: 'Read Only can be saved on Item Number and Label Type as well',
      did: 'Ticked Read Only on Item Number and on Label Type (Version Number was already ticked) and pressed Submit for each.',
      expected: 'Field Definitions accepts and saves all three without an error (the Item Edit side is checked in the Campaign Manager tests).' }, async (t) => {
      const f = await openFD(page);
      for (const [share, field] of [['I_Num', 'ItemNumber'], ['I_Ltype', 'LabelType']]) {
        const d = await openField(page, f, share);
        await d.locator('#ReadOnly').check();
        await dui.submitForm(f);
        await page.waitForTimeout(1500);
        const err = await dui.formError(f).catch(() => '');
        t.check(!err && ro(field) === '1', `${field}: saved with Read Only on, no error.`, `${field}: Read Only = ${ro(field)}, error "${err}".`);
      }
      const all = ['ItemNumber', 'VersionNumber', 'LabelType'].every((x) => ro(x) === '1');
      t.check(all, 'Item Number, Version Number and Label Type are now all marked Read Only.', 'Not all three are marked Read Only.');
      await dui.retrieve(page, f, 'FileForm', 'Exactly Matches', 'items');
      await t.shot(page, 'Field list of the test label type after the three identification fields were saved as Read Only');
    });
  } else {
    await run(page, { id: 'FD-17', area: 'Field Definitions', kind: 'Positive', title: 'Read Only can be switched off again',
      did: 'Opened each field that was ticked during testing (User Defined 2, Sterile Method, Version Number, Item Number, Label Type), unticked Read Only and pressed Submit. Checked the database against the situation before the tests.',
      expected: 'All five save as not Read Only. Only the three fields that were already Read Only before testing (Temperature and two more) remain.' }, async (t) => {
      const f = await openFD(page);
      for (const [share, field] of [['I_u2', 'u2'], ['I_Sterile', 'ItemNumberA'], ['I_Ver', 'VersionNumber'], ['I_Num', 'ItemNumber'], ['I_Ltype', 'LabelType']]) {
        const d = await openField(page, f, share);
        await d.locator('#ReadOnly').uncheck();
        if (field === 'u2') await t.shot(page, 'Read Only unticked on "User Defined 2" before Submit');
        await dui.submitForm(f);
        await page.waitForTimeout(1500);
        t.check(ro(field) === '0', `${field}: Read Only is off again.`, `${field}: Read Only is still ${ro(field)}.`);
      }
      const left = sql(`select FieldName from FieldDefs where LabelType='${LT}' and FileForm='items' and ReadOnly=1 order by 1`).map((r) => r[0]);
      t.check(left.join(',') === 'u15,u20,u21', `Only ${left.join(', ')} remain Read Only (as before the tests).`, `Read Only fields left: ${left.join(', ')}.`);
      const total = sql(`select count(*) from FieldDefs where FileForm='items' and ReadOnly=1`)[0][0];
      t.check(total === '22', `The system-wide count of Read Only Items fields is back to ${total} (it was 22 before the tests).`, `The system-wide count is ${total}, it was 22 before the tests.`);
      await t.shot(page, 'Field Definitions after switching everything back off');
    });

    await run(page, { id: 'CM-14', area: 'Campaign Manager', kind: 'Positive', req: 'CM.20261116.F.1.1', title: 'After Read Only is switched off, the field can be edited again on Item Edit',
      did: 'Opened the same Unapproved item again after Read Only was removed from "User Defined 2" in Field Definitions.',
      expected: 'The field is no longer greyed out and can be typed into.' }, async (t) => {
      await freshLogin(page, CLROAll01);
      await cm.goToItem(page, CLROEXI4, LT);
      await page.locator('#groups ul a', { hasText: 'Other' }).first().click();
      await page.waitForTimeout(500);
      const u2 = page.locator('input[name="u2"]');
      t.check(await u2.isEnabled(), 'The field can be edited again.', 'The field is still greyed out.');
      t.info(`It still shows the value written by the API earlier: "${await u2.inputValue()}".`);
      await t.shot(page, '"User Defined 2" editable again');
    });
  }
});
