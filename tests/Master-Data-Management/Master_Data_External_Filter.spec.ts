// Master Data Management > filter operator "In External Column" > Load External Filter > Upload External File (TST703, seed user, headless). A workbook is uploaded, the Filter Selections dialog
// lists EVERY sheet of the workbook (Select Sheet), choosing a sheet enables Select Column with the sheet's header cells, Submit adds the workbook to the External Filters grid and Delete Filter removes it again.
// Test data: a throw-away workbook generated with exceljs (two sheets: Sheet1 with ItemNumber / Note, Second with Code); the uploaded external filter is deleted at the end (and before, if an earlier run left one).
import { test, expect } from '@playwright/test';
import { CLExtFilter, MD_SCHEMA } from '../support/fixtures';
import * as os from 'os';
import * as path from 'path';
import ExcelJS from 'exceljs';
import * as mdm from '../support/master-data';

test.use({ actionTimeout: 20_000 });

test('Load External Filter: upload a workbook, list its sheets and columns, add it to the external filters and remove it', async ({ page }) => {
  test.setTimeout(300_000);
  const stamp = Date.now().toString().slice(-6);
  const name = `${CLExtFilter}${stamp}`;
  const file = path.join(os.tmpdir(), `${name}.xlsx`);
  const wb = new ExcelJS.Workbook();
  const s1 = wb.addWorksheet('Sheet1');
  s1.addRow(['ItemNumber', 'Note']);
  s1.addRow([`${name}A`, 'first']);
  s1.addRow([`${name}B`, 'second']);
  wb.addWorksheet('Second').addRow(['Code']);
  await wb.xlsx.writeFile(file);

  let uploadResponse = '';
  page.on('response', async (r) => { if (r.url().includes('UploadExternalFile')) uploadResponse = (await r.text().catch(() => '')).slice(0, 300); });

  const frame = await mdm.openMasterData(page);
  await mdm.selectSchema(frame, MD_SCHEMA);
  await page.waitForTimeout(2500);

  await test.step('choose "In External Column": the Load External Filter button appears', async () => {
    if ((await frame.locator("select[name$='Operator']").count()) === 0) {
      await frame.locator('.criteriaFilter-AddButton span:not(.ui-icon)').first().click({ timeout: 5000 });
      await page.waitForTimeout(1500);
    }
    // the operator list depends on the column: use a text column
    await frame.locator("select[name$='Column']").first().selectOption({ label: 'Item Number' });
    await page.waitForTimeout(800);
    await frame.locator("select[name$='Operator']").first().selectOption({ label: 'In External Column' });
    await page.waitForTimeout(800);
    await expect(frame.locator("button[id^='btnLoadExternalFilter']").first()).toBeVisible();
  });

  await test.step('Load External Filter opens the External Filters window with the Upload External File control', async () => {
    await frame.locator("button[id^='btnLoadExternalFilter']").first().click();
    await expect(frame.locator('#fileToUpload')).toHaveCount(1, { timeout: 15_000 });
    await expect(frame.getByRole('button', { name: 'Upload External File' })).toHaveCount(1);
  });

  await test.step('a stale workbook of an earlier run is removed first', async () => {
    const stale = frame.locator('#gridView tr.jqgrow').filter({ hasText: CLExtFilter });
    for (let i = 0; i < 5 && (await stale.count()) > 0; i++) {
      await stale.first().locator('input[type=checkbox]').check();
      await frame.getByRole('button', { name: 'Delete Filter' }).click();
      await page.waitForTimeout(3000);
    }
  });

  await test.step('uploading the workbook opens Filter Selections without a server error', async () => {
    await frame.locator('#fileToUpload').setInputFiles(file);
    await expect(frame.locator('#ddlSpreadsheetSelect')).toHaveCount(1, { timeout: 30_000 });
    await expect(frame.locator('#ddlColumnSelect')).toHaveCount(1);
    console.log(`upload response: ${uploadResponse || '(model returned)'}`);
    expect(uploadResponse).not.toMatch(/object reference not set/i);
    expect(uploadResponse).not.toMatch(/"ErrorMessage":"/);
  });

  await test.step('Select Sheet lists every sheet of the workbook', async () => {
    const sheets = (await frame.locator('#ddlSpreadsheetSelect option').allInnerTexts()).map((s) => s.trim()).filter((s) => s && s !== 'Select');
    console.log(`sheets: ${JSON.stringify(sheets)}`);
    expect(sheets).toEqual(expect.arrayContaining(['Sheet1', 'Second']));
    expect(sheets).toHaveLength(2);
  });

  await test.step('choosing a sheet enables Select Column with that sheet\'s header cells', async () => {
    await frame.locator('#ddlSpreadsheetSelect').selectOption({ label: 'Sheet1' });
    await page.waitForTimeout(1000);
    await expect(frame.locator('#ddlColumnSelect')).toBeEnabled();
    const cols = (await frame.locator('#ddlColumnSelect option').allInnerTexts()).map((s) => s.trim()).filter((s) => s && s !== 'Select');
    console.log(`columns of Sheet1: ${JSON.stringify(cols)}`);
    expect(cols).toEqual(['ItemNumber', 'Note']);
    await frame.locator('#ddlSpreadsheetSelect').selectOption({ label: 'Second' });
    await page.waitForTimeout(1000);
    expect((await frame.locator('#ddlColumnSelect option').allInnerTexts()).map((s) => s.trim()).filter((s) => s && s !== 'Select')).toEqual(['Code']);
    await frame.locator('#ddlSpreadsheetSelect').selectOption({ label: 'Sheet1' });
    await page.waitForTimeout(800);
  });

  await test.step('Submit: the dialog closes and the workbook is listed in the External Filters grid', async () => {
    await frame.locator('#ddlColumnSelect').selectOption({ label: 'ItemNumber' });
    await frame.locator('#btnSubmitSheet').click();
    await page.waitForTimeout(5000);
    await expect(frame.locator('#ddlSpreadsheetSelect:visible')).toHaveCount(0);
    expect((await frame.locator('#gridView').innerText()).replace(/\s+/g, ' ')).toContain(name);
  });

  await test.step('Delete Filter removes the workbook from the grid again', async () => {
    const row = frame.locator('#gridView tr.jqgrow').filter({ hasText: name }).first();
    await row.locator('input[type=checkbox]').check();
    await frame.getByRole('button', { name: 'Delete Filter' }).click();
    await page.waitForTimeout(3000);
    console.log('dialogs after Delete Filter: ' + JSON.stringify((await frame.locator('.ui-dialog:visible').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 120))));
    await expect(frame.locator('#gridView tr.jqgrow').filter({ hasText: name })).toHaveCount(0, { timeout: 10_000 });
  });
});
