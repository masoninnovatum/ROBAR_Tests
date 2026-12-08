// Test-data setup for the Read Only dry runs, step 2: label types and their field definitions on TST703 (no template, no item, no Read Only setting yet).
//   CLROLtP1, CLROLtP2   plain label types (no custom field definitions): templates / items of IM_CreateNewItem, IM_SaveAsNewItem, IM_CreateNewItemVersion, CM_SaveAsNew, CM_ItemTranslation, CM_ExcelImport
//   CLROLtF1, CLROLtF2   label types WITH custom field definitions (copied from Carton Label); F2 gets a different caption for field u1 (CM_MassItemUpdate "same field, different captions");
//                         F1 is also "LT3 / LT2" of IM_SaveAsNewItem and IM_CreateNewItem (label type security + field definition warning)
//   CLROLtFD             label type with its own field definitions for FD_BasicFunctions-1.1 (captions / sample data are edited by that script)
// Idempotent. Label types can never be deleted and creating one authorizes LT_<name> for every group and user (that is why this runs after step 1: the CLRO groups get it too).
import { test, expect } from '@playwright/test';
import { CLROLtF1, CLROLtF2, CLROLtFD, CLROLtP1, CLROLtP2, STD_LABEL_TYPE } from '../../support/fixtures';
import type { Frame, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import * as dui from '../../support/dynamic-ui';
import { openMenuItem, findFrame } from '../../support/robar';
import { login } from '../../support/robar';
import { TILE } from '../../Label-Type-Management/lt-helpers';

test.use({ actionTimeout: 20_000 });

export const PLAIN = [CLROLtP1, CLROLtP2];
export const WITH_FD = [CLROLtF1, CLROLtF2, CLROLtFD];
export const ALL_LT = [...PLAIN, ...WITH_FD];
const SOURCE_FD = STD_LABEL_TYPE;
const F2_CAPTION = 'CL Caption F2';

async function ensureLabelType(page: Page, f: Frame, name: string): Promise<boolean> {
  const existing = await dui.retrieve(page, f, 'LabelType', 'Exactly Matches', name, { expectRows: false });
  if (existing.length === 1) { console.log(`${name} exists`); return false; }
  expect(existing).toEqual([]);
  const d = await dui.openFormDialog(f, 'add');
  await d.locator('#LabelType').fill(name);
  await d.locator('#FileExtension').selectOption('.btw');
  await d.locator('#Description').fill('Read Only dry runs (do not delete)');
  await d.locator('#FilePurpose').selectOption({ index: 0 });
  await dui.submitForm(f);
  expect(await dui.formError(f), `add ${name}`).toBe('');
  await expect(f.locator('.ui-jqdialog:visible')).toHaveCount(0, { timeout: 10_000 });
  const after = await dui.retrieve(page, f, 'LabelType', 'Exactly Matches', name);
  expect(after.length).toBe(1);
  console.log(`${name} created`);
  return true;
}

const closeTab = (page: Page, name: string) => page.locator(`li.ui-tabs-tab:has-text("${name}") .ui-icon-close`).click({ timeout: 3000 }).catch(() => {});

test('ReadOnly_Setup_02: label types and field definitions', async ({ page }) => {
  test.setTimeout(1_200_000);
  const state: Record<string, any> = { created: [] as string[] };

  await test.step('create the label types', async () => {
    let f = await dui.openDynamicUi(page, TILE);
    for (const lt of ALL_LT) {
      if (await ensureLabelType(page, f, lt)) state.created.push(lt);
    }
    await closeTab(page, TILE);
  });

  await test.step('create field definitions for the WITH_FD label types (copy of Carton Label)', async () => {
    await openMenuItem(page, 'Field Defs Management');
    let f = await findFrame(page, 'FieldDefs');
    await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
    await page.waitForTimeout(2500);
    for (const lt of WITH_FD) {
      const have = (await f.locator('#ddlLabelTypes option').allInnerTexts()).map((t) => t.trim());
      if (have.includes(lt)) { console.log(`${lt} already has field definitions`); continue; }
      await f.locator('#drpMainActions').click();
      await page.waitForTimeout(500);
      await f.locator('#actNewFd').click({ force: true });
      await page.waitForTimeout(2000);
      await expect(f.locator('#newFieldDefsDialog')).toBeVisible();
      await f.locator('#ddlNonFdsLabelTypes').selectOption({ label: lt }, { timeout: 5000 });
      await f.locator('#ddlOrigLabelTypes').selectOption({ label: SOURCE_FD }, { timeout: 5000 });
      await f.locator('#btnSubmitNewFds').click({ timeout: 5000 });
      await page.waitForTimeout(1500);
      await f.locator('.ui-dialog:visible .ui-dialog-buttonpane button').filter({ hasText: /^Yes$/ }).first().click({ timeout: 5000 });
      await page.waitForTimeout(2500);
      const ok = f.locator('.ui-dialog:visible .ui-dialog-buttonpane button').filter({ hasText: /^OK$/ }).first();
      await ok.click({ timeout: 15_000 });
      await page.waitForTimeout(3000);
      f = await findFrame(page, 'FieldDefs');
      await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
      const now = (await f.locator('#ddlLabelTypes option').allInnerTexts()).map((t) => t.trim());
      expect(now, `${lt} now has field definitions`).toContain(lt);
      state.created.push(`FD:${lt}`);
      console.log(`${lt}: field definitions created`);
    }
    await closeTab(page, 'Field Defs Management');
  });

  await test.step('CLROLtF2: different caption for field u1', async () => {
    await openMenuItem(page, 'Field Defs Management');
    const f = await findFrame(page, 'FieldDefs');
    await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
    await page.waitForTimeout(2500);
    await f.locator('#ddlLabelTypes').selectOption({ label: CLROLtF2 });
    await page.waitForTimeout(1000);
    // the page remembers the last criteria rows: remove them all, then add one "Caption contains" row (text box)
    for (let i = 0; i < 5 && (await f.getByText('Remove', { exact: true }).count()) > 0; i++) {
      await f.getByText('Remove', { exact: true }).first().click({ timeout: 5000 });
      await page.waitForTimeout(500);
    }
    await f.locator('.criteriaFilter-AddButton span:not(.ui-icon)').click({ timeout: 5000 });
    await f.locator('select[name="dvFilters[0].Column"]').selectOption('CurrentCaption', { timeout: 5000 });
    await f.locator('select[name="dvFilters[0].Operator"]').selectOption({ label: 'Contains' }, { timeout: 5000 });
    await f.locator('input[name="dvFilters[0].Value"]').fill('User Defined 1', { timeout: 5000 });
    await f.click('#btnRetrieveData');
    await f.locator('#grdJqGrid tr.jqgrow').first().waitFor({ timeout: 20_000 });
    await page.waitForTimeout(1500);
    const rows = f.locator('#grdJqGrid tr.jqgrow').filter({ has: f.locator('td', { hasText: /^User Defined 1$/ }) });
    expect(await rows.count()).toBe(1);
    await rows.first().dblclick();
    await page.waitForTimeout(2000);
    await f.locator('#CurrentCaption').fill(F2_CAPTION);
    await f.locator('#sData').click({ timeout: 5000 });
    await page.waitForTimeout(3000);
    console.log(`CLROLtF2: u1 caption set to "${F2_CAPTION}"`);
    state.f2Caption = F2_CAPTION;
    await closeTab(page, 'Field Defs Management');
  });

  fs.writeFileSync(path.join(__dirname, '..', '..', 'test-data', 'readonly-setup-labeltypes.json'), JSON.stringify({ labelTypes: ALL_LT, plain: PLAIN, withFd: WITH_FD, state }, null, 1));
});
