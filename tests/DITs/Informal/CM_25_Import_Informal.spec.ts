// Informal testing 2026-12-02: Campaign Manager Excel Import (CM_ImportXLS) writes a Read Only field. Needs u2 of CLROLtP1 Read Only (set by FD_10). Item CLINFIMP01, file runs/Informal_2026-12-02/Informal_Import_X1.xlsx (Sheet 1 creates, Sheet 2 updates).
import { test } from '@playwright/test';
import { CLINFIMP01, CLROAll01, CLROLtP1 } from '../../support/fixtures';
import type { Frame, Page } from '@playwright/test';
import { openMenuItem, findFrame, PASSWORD } from '../../support/robar';
import { run, sql, freshLogin } from './informal-support';

const ITEM = process.env.INF_IMPORT_ITEM ?? CLINFIMP01;
const FILE = 'C:\\Users\\Mason\\ROBAR_Tests\\runs\\Informal_2026-12-02\\Informal_Import_X1.xlsx';
const u2Of = () => sql(`select isnull(u2,''), ApprovedBy from Items where ItemNumber='${ITEM}' and LabelType='${CLROLtP1}' and VersionNumber=0`)[0];

async function importSheet(page: Page, sheet: string, spike = false): Promise<Frame> {
  await freshLogin(page, CLROAll01);
  await openMenuItem(page, 'Campaign Manager');
  const g = await findFrame(page, 'campaignmanager');
  await page.waitForTimeout(1500);
  await g.click('#btnXLSImport');
  const f = await findFrame(page, 'ItemImportXLS');
  await page.waitForTimeout(1500);
  if (spike) console.log('import page fields', JSON.stringify(await f.locator('input, select, textarea, button').evaluateAll((els) => els.map((e) => `${e.tagName}#${(e as HTMLInputElement).id}[${(e as HTMLInputElement).name}]`))));
  await f.locator('#fileUp').setInputFiles(FILE);
  await f.locator('#sheetName').fill(sheet);
  await f.locator('#sigModel_UserName').fill(CLROAll01);
  await f.locator('#sigModel_Password').fill(PASSWORD);
  await f.locator('#sigModel_Comment').fill('Informal Read Only import test').catch(() => {});
  await f.locator('#sigModel_Password').press('Tab');
  return f;
}

test('Campaign Manager: Excel Import and Read Only', async ({ page }) => {
  test.setTimeout(1_200_000);
  const roNow = sql(`select ReadOnly from FieldDefs where LabelType='${CLROLtP1}' and FileForm='items' and FieldName='u2'`)[0][0];
  console.log('u2 Read Only now:', roNow);

  await run(page, { id: 'CM-15', area: 'Campaign Manager', kind: 'Positive', req: 'CM.20261116.F.1.4', title: 'Excel Import creates an item and writes a Read Only field',
    did: 'Imported an Excel file (sheet 1) containing a brand-new item with a value in the Read Only column "User Defined 2", waited for the import job to finish, then opened the new item.',
    expected: 'The item is created and the Read Only column holds the imported value; Item Edit shows it greyed out.' }, async (t) => {
    t.check(roNow === '1', 'Before the import "User Defined 2" was marked Read Only.', 'The field was not Read Only at the time of the test.');
    const f = await importSheet(page, 'Sheet 1', true);
    await t.shot(page, 'Excel Import page with the file, sheet name and signature filled in');
    await f.locator('#submitButton').click();
    await page.waitForTimeout(15000);
    await t.shot(page, 'Import job submitted');
    const r = u2Of();
    t.check(!!r && r[0] === 'CL INF Import 1', `The new item ${ITEM} exists and "User Defined 2" holds "${r?.[0]}".`, `The item row is ${JSON.stringify(r)}.`);
    await freshLogin(page, CLROAll01);
    const cm = await import('../../support/campaign-manager');
    await cm.goToItem(page, ITEM, CLROLtP1);
    await page.locator('#groups ul a', { hasText: 'Other' }).first().click();
    await page.waitForTimeout(500);
    const u2 = page.locator('input[name="u2"]');
    t.check((await u2.inputValue()) === 'CL INF Import 1' && (await u2.isDisabled()), 'Item Edit shows the imported value greyed out.', `Item Edit shows "${await u2.inputValue()}", disabled=${await u2.isDisabled()}.`);
    await t.shot(page, 'The imported item in Item Edit: value shown, field greyed out');
  });

  await run(page, { id: 'CM-16', area: 'Campaign Manager', kind: 'Positive', req: 'CM.20261116.F.1.4', title: 'A second Excel Import overwrites the value of a Read Only field on an Unapproved item',
    did: 'Imported sheet 2 of the same file, which has the same item with a different value in the Read Only column, then checked the item.',
    expected: 'The Read Only column now holds the second value (an import is allowed to change a Read Only field).' }, async (t) => {
    const f = await importSheet(page, 'Sheet 2');
    await f.locator('#submitButton').click();
    await page.waitForTimeout(15000);
    const r = u2Of();
    t.check(r?.[0] === 'CL INF Import 2', `"User Defined 2" now holds "${r?.[0]}".`, `"User Defined 2" holds "${r?.[0]}".`);
    await freshLogin(page, CLROAll01);
    const cm = await import('../../support/campaign-manager');
    await cm.goToItem(page, ITEM, CLROLtP1);
    await page.locator('#groups ul a', { hasText: 'Other' }).first().click();
    await page.waitForTimeout(500);
    t.check(await page.locator('input[name="u2"]').isDisabled(), 'The field is still greyed out in Item Edit.', 'The field is editable in Item Edit.');
    await t.shot(page, 'Item Edit after the second import: new value, field greyed out');
  });
});
