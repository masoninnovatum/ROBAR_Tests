// Test-data preparation for CM_ReadOnly-1.39 (Read Only dry run, TST703), the part that does NOT need the new Read Only code. Idempotent.
//   1. CLROLtP1 gets its own field definitions (copy of Carton Label): a label type without them cannot have Read Only ticked in Field Definitions.
//   2. RO1 = field u2 "User Defined 2" (tab Other). Values are stored BEFORE Read Only is ticked (afterwards the field is disabled in the UI):
//        ITM1 = CLROMIU1  u2 = VAL1 ("CL RO VAL1")
//        ITM3 = CLROEXI3  u2 = Original Value ("CL RO Original"); the Items API update with the Updated Value is sent later, after Read Only is ticked.
import { test, expect } from '@playwright/test';
import { CLROEXI3, CLROLtP1, CLROMIU1, STD_LABEL_TYPE } from '../../support/fixtures';
import type { Frame, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { login, openMenuItem, findFrame } from '../../support/robar';
import * as cm from '../../support/campaign-manager';
import { DB_NAME, DB_SERVER } from '../../API/api-fixtures';

test.use({ actionTimeout: 20_000 });

const LT = CLROLtP1;
const SOURCE_FD = STD_LABEL_TYPE;
const VALUES: { n: string; u2: string }[] = [
  { n: CLROMIU1, u2: 'CL RO VAL1' },
  { n: CLROEXI3, u2: 'CL RO Original' },
];

function sql(q: string): string[] {
  const out = execFileSync('sqlcmd', ['-E', '-S', DB_SERVER, '-d', DB_NAME, '-W', '-h', '-1', '-Q', `SET NOCOUNT ON; ${q}`], { encoding: 'utf8' });
  return out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}
const fdCount = () => Number(sql(`SELECT COUNT(*) FROM FieldDefs WHERE LabelType='${LT}'`)[0]);
const u2Of = (n: string) => sql(`SELECT ISNULL(u2,'') FROM Items WHERE ItemNumber='${n}' AND LabelType='${LT}' AND VersionNumber=0`)[0] ?? '(no row)';

const closeTab = (page: Page, name: string) => page.locator(`li.ui-tabs-tab:has-text("${name}") .ui-icon-close`).click({ timeout: 3000 }).catch(() => {});

test('ReadOnly_Setup_11: CM_ReadOnly-1.39 preparation (field definitions + u2 values)', async ({ page }) => {
  test.setTimeout(1_200_000);
  const state: Record<string, any> = {};

  await login(page);

  await test.step(`field definitions for ${LT} (copy of ${SOURCE_FD})`, async () => {
    if (fdCount() > 0) { console.log(`${LT} already has ${fdCount()} field definitions`); return; }
    await openMenuItem(page, 'Field Defs Management');
    let f = await findFrame(page, 'FieldDefs');
    await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
    await page.waitForTimeout(2500);
    await f.locator('#drpMainActions').click();
    await page.waitForTimeout(500);
    await f.locator('#actNewFd').click({ force: true });
    await page.waitForTimeout(2000);
    await expect(f.locator('#newFieldDefsDialog')).toBeVisible();
    await f.locator('#ddlNonFdsLabelTypes').selectOption({ label: LT }, { timeout: 5000 });
    await f.locator('#ddlOrigLabelTypes').selectOption({ label: SOURCE_FD }, { timeout: 5000 });
    await f.locator('#btnSubmitNewFds').click({ timeout: 5000 });
    await page.waitForTimeout(1500);
    await f.locator('.ui-dialog:visible .ui-dialog-buttonpane button').filter({ hasText: /^Yes$/ }).first().click({ timeout: 5000 });
    await page.waitForTimeout(2500);
    await f.locator('.ui-dialog:visible .ui-dialog-buttonpane button').filter({ hasText: /^OK$/ }).first().click({ timeout: 15_000 });
    await page.waitForTimeout(3000);
    f = await findFrame(page, 'FieldDefs');
    await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
    const now = (await f.locator('#ddlLabelTypes option').allInnerTexts()).map((t) => t.trim());
    expect(now, `${LT} now has field definitions`).toContain(LT);
    await closeTab(page, 'Field Defs Management');
    expect(fdCount(), 'FieldDefs rows').toBeGreaterThan(0);
    console.log(`${LT}: ${fdCount()} field definition rows`);
    state.clonedFieldDefs = fdCount();
  });

  for (const v of VALUES) {
    await test.step(`${v.n}: u2 = "${v.u2}"`, async () => {
      if (u2Of(v.n) === v.u2) { console.log(`${v.n}: u2 already "${v.u2}"`); return; }
      await closeTab(page, 'Campaign Manager');
      await cm.goToItem(page, v.n, LT);
      const f: Frame = page.mainFrame();
      await f.locator('#groups ul a').filter({ hasText: 'Other' }).first().click({ timeout: 8000 });
      await page.waitForTimeout(500);
      await f.locator('input[name="u2"]').fill(v.u2);
      const [saved] = await Promise.all([
        page.waitForResponse((r) => r.url().includes('/items/') && r.request().method() === 'POST', { timeout: 20_000 }),
        f.click('button:has-text("Save")'),
      ]);
      expect(saved.status()).toBe(200);
      await page.waitForTimeout(2000);
      await closeTab(page, 'Campaign Manager');
      expect(u2Of(v.n), `${v.n} u2 in the Items table`).toBe(v.u2);
      console.log(`${v.n}: u2 stored`);
      state[v.n] = v.u2;
    });
  }

  fs.writeFileSync(path.join(__dirname, '..', '..', 'test-data', 'readonly-setup-cmreadonly-prep.json'), JSON.stringify({ state }, null, 1));
});
