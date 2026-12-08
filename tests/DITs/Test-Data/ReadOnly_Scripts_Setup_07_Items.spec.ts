// Test-data setup for the Read Only dry runs, step 7: the items the formal scripts start from (everything that does NOT depend on the new Read Only code). Needs CM_MDM_Integration = N (step 6).
// Fixed item numbers (CLRO + script code + alias number), idempotent: an item that already has the wanted rows in the Items table (read-only sqlcmd check) is skipped.
//   IM_CreateNewItem-1.26   CLROCNI2 unapproved, CLROLtF1, no template | CLROCNI4 approved, P1 + P1a                  (ITM3 = workflow item: step 8; ITM1/ITM5 are created during the test)
//   IM_SaveAsNewItem-1.28   CLROSAN1 approved, P1 + P1a locked to version 0, field u1 = "CL VAL1" | CLROSAN2 approved, P2 + P2a
//   IM_CreateNewItemVersion CLROCIV1 version 0 approved + version 1 unapproved (P1a) | CLROCIV2 approved version 0 locked to P1a version 0
//   CM_SaveAsNew-1.6        CLROCSN1 approved v0 + unapproved v1 (P2) | CLROCSN2 on CLROLtF1 and CLROLtF2 | CLROCSN3 approved v0 + v1 on P2 and a second label type P1 (not its latest version)
//   CM_MassItemUpdate-1.4   CLROMIU1 (P1 + P1a) | CLROMIU2 (F1) | CLROMIU3 (F2) | CLROMIU4 retired
//   CM_ItemTranslation      CLROITR3 (F1) | CLROITR4 approved (P1 + P1a)      (ITM1/ITM2 wait for their BarTender template)
//   CM_ExcelImport-1.7      CLROEXI1 approved (P1 + P1a), base item for the "new version" row of Sheet 1
// F1/F2 have no template, so their items stay as created (a template is required to Save).
import { test, expect } from '@playwright/test';
import { CLROCIV1, CLROCIV2, CLROCNI2, CLROCNI4, CLROCSN1, CLROCSN2, CLROCSN3, CLROEXI1, CLROEXI3, CLROEXI4, CLROITR1, CLROITR2, CLROITR3, CLROITR4, CLROLtF1, CLROLtF2, CLROLtP1, CLROLtP2, CLROMIU1, CLROMIU2, CLROMIU3, CLROMIU4, CLROSAN1, CLROSAN2, CLROTplITR1, CLROTplP1a, CLROTplP2a, CLROTrans1 } from '../../support/fixtures';
import type { Frame, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';
import { login, openMenuItem, findFrame } from '../../support/robar';
import * as cm from '../../support/campaign-manager';
import { DB_NAME, DB_SERVER } from '../../API/api-fixtures';

test.use({ actionTimeout: 20_000 });

interface ItemDef {
  n: string; lt: string; tpl?: string; lock?: string; u1?: string; approve?: boolean; newVersion?: boolean; retire?: boolean; otherLabelType?: string; begin?: string; end?: string;
}
const DESC = 'Read Only dry run data (do not delete)';
// RO_SCOPE=current: only the items of the five current scripts (1.26 CLROCNI2 / CLROCNI4, 1.4 CLROMIU1-4, 1.7 CLROEXI1 / 3 / 4; 1.39 reuses CLROMIU1 and CLROEXI3)
const CURRENT_ITEMS = [CLROCNI2, CLROCNI4, CLROMIU1, CLROMIU2, CLROMIU3, CLROMIU4, CLROEXI1, CLROEXI3, CLROEXI4];
const ALL_ITEMS: ItemDef[] = [
  { n: CLROCNI2, lt: CLROLtF1 },
  { n: CLROCNI4, lt: CLROLtP1, tpl: CLROTplP1a, approve: true },
  { n: CLROSAN1, lt: CLROLtP1, tpl: CLROTplP1a, lock: '0', u1: 'CL VAL1', approve: true },
  { n: CLROSAN2, lt: CLROLtP2, tpl: CLROTplP2a, approve: true },
  { n: CLROCIV1, lt: CLROLtP1, tpl: CLROTplP1a, approve: true, newVersion: true },
  { n: CLROCIV2, lt: CLROLtP1, tpl: CLROTplP1a, lock: '0', approve: true },
  { n: CLROCSN1, lt: CLROLtP2, tpl: CLROTplP2a, approve: true, newVersion: true },
  { n: CLROCSN2, lt: CLROLtF1 },
  { n: CLROCSN2, lt: CLROLtF2 },
  { n: CLROCSN3, lt: CLROLtP2, tpl: CLROTplP2a, approve: true, newVersion: true, otherLabelType: CLROLtP1 },
  { n: CLROMIU1, lt: CLROLtP1, tpl: CLROTplP1a },
  { n: CLROMIU2, lt: CLROLtF1 },
  { n: CLROMIU3, lt: CLROLtF2 },
  { n: CLROMIU4, lt: CLROLtP1, tpl: CLROTplP1a, retire: true },
  { n: CLROITR3, lt: CLROLtF1 },
  { n: CLROITR4, lt: CLROLtP1, tpl: CLROTplP1a, approve: true },
  { n: CLROEXI1, lt: CLROLtP1, tpl: CLROTplP1a, approve: true },
  { n: CLROITR1, lt: CLROLtP1, tpl: CLROTplITR1, u1: CLROTrans1 }, // CM_ItemTranslation ITM1: unapproved, BarTender template TMP1 (text object bound to I_u1), field u1 = dictionary phrase
  { n: CLROITR2, lt: CLROLtP1, tpl: CLROTplITR1, u1: CLROTrans1 }, // ITM2
  { n: CLROEXI3, lt: CLROLtP1, tpl: CLROTplP1a }, // unapproved: Sheet 8 (ApprovedBy entered for an unapproved item)
  { n: CLROEXI4, lt: CLROLtP1, tpl: CLROTplP1a, begin: '01/01/2020', end: '12/31/2020' }, // ineffective: Sheet 7
];

const ITEMS = ALL_ITEMS.filter((d) => process.env.RO_SCOPE !== 'current' || CURRENT_ITEMS.includes(d.n));

/** Read-only sqlcmd: "version:approvedBy:active" lines of the item's rows. */
function dbRows(n: string, lt: string): string[] {
  const q = `SET NOCOUNT ON; SELECT CAST(VersionNumber AS varchar(5)) + ':' + ISNULL(ApprovedBy,'') + ':' + CAST(Active AS varchar(3)) FROM Items WHERE ItemNumber='${n}' AND LabelType='${lt}' ORDER BY VersionNumber`;
  const out = execFileSync('sqlcmd', ['-E', '-S', DB_SERVER, '-d', DB_NAME, '-W', '-h', '-1', '-Q', q], { encoding: 'utf8' });
  return out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}
function isDone(d: ItemDef): boolean {
  const rows = dbRows(d.n, d.lt);
  if (rows.length === 0) return false;
  if (!d.tpl) return true;
  if (d.newVersion) { if (rows.length < 2) return false; }
  if (d.approve && !rows[0].split(':')[1]) return false;
  if (d.retire && rows[0].split(':')[2] !== 'N') return false;
  if (d.otherLabelType && dbRows(d.n, d.otherLabelType).length === 0) return false;
  return true;
}

const closeTab = (page: Page, name: string) => page.locator(`li.ui-tabs-tab:has-text("${name}") .ui-icon-close`).click({ timeout: 3000 }).catch(() => {});
async function editFrame(page: Page): Promise<Frame> {
  const f = await findFrame(page, 'items/edit');
  await f.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(800);
  return f;
}

async function createItem(page: Page, d: ItemDef): Promise<Frame> {
  await closeTab(page, 'Campaign Manager');
  await openMenuItem(page, 'Campaign Manager');
  const cmFrame = await findFrame(page, 'campaignmanager');
  await page.waitForTimeout(1500);
  await cmFrame.click('#btnCreateNew');
  await cmFrame.waitForSelector('#txtItemNumber', { state: 'visible' });
  await cmFrame.fill('#txtItemNumber', d.n);
  await cmFrame.selectOption('#ddlLabelType', d.lt);
  await cmFrame.click('.ui-dialog-buttonpane button:has-text("Submit")');
  return editFrame(page);
}

async function runSignature(page: Page, f: Frame, action: string, dialog: string, endpoint: string): Promise<Frame> {
  await cm.openItemAction(f, action);
  // the response body is not readable when the page reloads straight away (top-level Item Edit): then success is checked in the Items table by the caller
  try {
    const r = await cm.submitSignatureDialog(page, f, dialog, endpoint, { reasonCode: undefined });
    expect(r.Success, `${action} failed: ${JSON.stringify(r)}`).toBe(true);
  } catch (e) {
    if (!/Response body is not available|No resource with given identifier/.test(String(e))) throw e;
    console.log(`${action}: response body not readable (page reloaded), verified later in the Items table`);
  }
  await page.waitForTimeout(2500);
  return editFrame(page);
}

test('ReadOnly_Setup_07: items for the Read Only dry runs', async ({ page }) => {
  test.setTimeout(5_400_000);
  await login(page);
  const done: string[] = [];
  for (const d of ITEMS) {
    const label = `${d.n} / ${d.lt}`;
    await test.step(label, async () => {
      if (isDone(d)) { console.log(`${label}: exists`); done.push(`${label} (existing)`); return; }
      const t0 = Date.now();
      let f: Frame;
      if (dbRows(d.n, d.lt).length === 0) f = await createItem(page, d);
      else { await closeTab(page, 'Campaign Manager'); f = await (async () => { await cm.goToItem(page, d.n, d.lt); return page.mainFrame(); })(); }
      if (d.tpl) {
        const opts = await f.locator('select[name="txtTemplateName"] option').allTextContents();
        expect(opts, `template ${d.tpl} offered for ${d.lt}`).toContain(d.tpl);
        await f.selectOption('select[name="txtTemplateName"]', d.tpl);
        await page.waitForTimeout(800);
        await f.fill('input[name="txtDescription"]', DESC);
        if (d.begin) { await f.locator('#dtEffectiveBegin').fill(d.begin); await f.locator('#dtEffectiveBegin').press('Tab'); }
        if (d.end) { await f.locator('#dtEffectiveEnd').fill(d.end); await f.locator('#dtEffectiveEnd').press('Tab'); }
        if (d.lock) await f.locator('select[name="txtLockedTemplateVersion"]').selectOption({ label: d.lock });
        if (d.u1) {
          await f.locator('#groups ul a').filter({ hasText: 'Other' }).first().click({ timeout: 5000 });
          await page.waitForTimeout(500);
          await f.locator('input[name="u1"]').fill(d.u1);
        }
        const [saved] = await Promise.all([
          page.waitForResponse((r) => r.url().includes('/items/') && r.request().method() === 'POST', { timeout: 20_000 }),
          f.click('button:has-text("Save")'),
        ]);
        expect(saved.status()).toBe(200);
        await page.waitForTimeout(1500);
        f = await editFrame(page);
      }
      if (d.approve) f = await runSignature(page, f, 'Approve Item', '#approveItemDialog', 'ApproveItem');
      if (d.newVersion) {
        await Promise.all([
          page.waitForResponse((r) => r.url().includes('/items/SaveAsNewItemVersion'), { timeout: 20_000 }),
          cm.openItemAction(f, 'Save As New Version'),
        ]);
        await page.waitForTimeout(2000);
        f = await editFrame(page);
      }
      if (d.otherLabelType) {
        await cm.openItemAction(f, 'Save As New Item / Label Type');
        const dlg = f.locator('#createSaveAsNewItemDialog');
        await dlg.locator('#txtItemNumberLT').fill(d.n);
        await dlg.locator('#ddlLabelTypeLT').selectOption({ label: d.otherLabelType });
        await dlg.locator('#ltDescription').fill(DESC);
        const [resp] = await Promise.all([
          page.waitForResponse((r) => r.url().includes('/items/SaveAsNewItemVersion'), { timeout: 20_000 }),
          f.locator('.ui-dialog:visible .ui-dialog-buttonpane button:has-text("Submit")').click(),
        ]);
        expect((await resp.json()).Success, `${d.n}: Save As New Item / Label Type to ${d.otherLabelType}`).toBe(true);
        await page.waitForTimeout(2000);
        f = await editFrame(page);
      }
      if (d.retire) f = await runSignature(page, f, 'Retire Item', '#retireItemDialog', 'RetireUnretireItem');
      await closeTab(page, 'Campaign Manager');
      expect(isDone(d), `${label} verified in the Items table`).toBe(true);
      console.log(`${label}: created in ${Math.round((Date.now() - t0) / 1000)} s`);
      done.push(label);
    });
  }
  fs.writeFileSync(path.join(__dirname, '..', '..', 'test-data', 'readonly-setup-items.json'), JSON.stringify({ done }, null, 1));
});
