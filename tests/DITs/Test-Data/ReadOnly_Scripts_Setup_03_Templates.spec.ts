// Test-data setup for the Read Only dry runs, step 3: templates on the plain CL label types, WITHOUT BarTender (server-side copies of the approved fixture template A1SuperTemplate through Template
// Management's own SaveAsNew endpoint, then one Approve Templates bulk job) -- same technique as Cross-Module/Scenario_Template_Item_Versions.spec.ts.
//   CLROTplP1a  label type CLROLtP1, versions 0-3 approved   ("template with multiple approved versions", TMP1 of IM_CreateNewItem / IM_SaveAsNewItem / IM_CreateNewItemVersion / CM_MassItemUpdate)
//   CLROTplP1b  label type CLROLtP1, version 0 approved       (TMP2 of IM_CreateNewItemVersion, TMP1 of CM_SaveAsNew)
//   CLROTplP2a  label type CLROLtP2, version 0 approved       (templates for items of the second plain label type)
// Idempotent: a template that already has all its versions approved is left alone. The template of CM_ItemTranslation (a component linked to FLD1) needs BarTender and is NOT created here.
import { test, expect } from '@playwright/test';
import { CLROLtP1, CLROLtP2, CLROTplP1a, CLROTplP1b, CLROTplP2a, STD_TEMPLATE } from '../../support/fixtures';
import type { Frame, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { login, openMenuItem, findFrame, USERNAME, PASSWORD } from '../../support/robar';

test.use({ actionTimeout: 20_000 });

const SOURCE_TEMPLATE = process.env.RO_SOURCE_TEMPLATE ?? STD_TEMPLATE; // VAL703: A1Template (approved Carton Label template)
const CURRENT_ONLY = process.env.RO_SCOPE === 'current'; // only CLROTplP1a is used by the current scripts
export const TEMPLATES = [
  { name: CLROTplP1a, labelType: CLROLtP1, versions: 4 },
  { name: CLROTplP1b, labelType: CLROLtP1, versions: 1 },
  { name: CLROTplP2a, labelType: CLROLtP2, versions: 1 },
].filter((t) => !CURRENT_ONLY || t.name === CLROTplP1a);

const closeTab = (page: Page, name: string) => page.locator(`li.ui-tabs-tab:has-text("${name}") .ui-icon-close`).click({ timeout: 3000 }).catch(() => {});

async function queryTemplates(page: Page, name: string, opts: { allVersions: boolean; approval: string }): Promise<Frame> {
  await closeTab(page, 'Template Management');
  await openMenuItem(page, 'Template Management');
  let frame = await findFrame(page, 'TemplateManagement');
  await frame.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(2000);
  await frame.selectOption('#drpApprove', { label: opts.approval });
  const latest = frame.locator('#chkLatestVersion');
  if ((await latest.isChecked()) === opts.allVersions) await latest.setChecked(!opts.allVersions);
  const eff = frame.locator('#chkEffectiveOnly');
  if (await eff.isChecked()) await eff.setChecked(false);
  if ((await frame.locator('select[name="dvFilters[0].Column"]').count()) === 0) {
    await frame.click('.criteriaFilter-AddButton');
    await page.waitForTimeout(500);
  }
  await frame.selectOption('select[name="dvFilters[0].Column"]', 'LabelName');
  await frame.selectOption('select[name="dvFilters[0].Operator"]', 'ExactlyMatches');
  await frame.fill('input[name="dvFilters[0].Value"]', name);
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/TemplateManagement/GridSessionStart') && (r.request().postData() || '').includes(name), { timeout: 20_000 }),
    frame.click('#btnRetrieveData'),
  ]);
  await page.waitForTimeout(2500);
  return frame;
}

async function templateRows(frame: Frame, name: string): Promise<{ version: number; labelType: string; text: string }[]> {
  const rows = await frame.locator('#grdJqGrid tr.jqgrow').filter({ hasText: name }).evaluateAll((trs) =>
    trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => (td as HTMLElement).innerText.trim()))
  );
  return rows.map((cells) => {
    const i = cells.findIndex((c) => c === name);
    return { version: Number(cells[i + 2]), labelType: cells[i + 1], text: cells.join('|') };
  });
}

async function postJson(frame: Frame, action: string, body: unknown): Promise<any> {
  return frame.evaluate(async ([url, payload]) => {
    const res = await fetch(url as string, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    return res.json();
  }, [action, body]);
}

test('ReadOnly_Setup_03: templates on the plain CL label types', async ({ page }) => {
  test.setTimeout(1_500_000);
  await login(page);
  const state: Record<string, any> = {};

  for (const t of TEMPLATES) {
    await test.step(`${t.name} on ${t.labelType}: versions 0-${t.versions - 1} approved`, async () => {
      let frame = await queryTemplates(page, t.name, { allVersions: true, approval: 'Approved and Unapproved' });
      let rows = await templateRows(frame, t.name);
      if (rows.length === 0) {
        const created = await postJson(frame, 'SaveAsNew', { sourceTemplateName: SOURCE_TEMPLATE, sourceVersionNumber: 0, newTemplateName: t.name, description: 'Read Only dry runs (do not delete)', newLabelType: t.labelType, saveAsType: 'Template' });
        expect(created.Success, `SaveAsNew(Template) ${t.name}: ${JSON.stringify(created)}`).toBe(true);
      }
      for (let v = Math.max(rows.length, 1); v < t.versions; v++) {
        const r = await postJson(frame, 'SaveAsNew', { sourceTemplateName: t.name, sourceVersionNumber: v - 1, newTemplateName: '', description: '', newLabelType: '', saveAsType: 'Version' });
        expect(r.Success, `SaveAsNew(Version ${v}) ${t.name}: ${JSON.stringify(r)}`).toBe(true);
      }
      frame = await queryTemplates(page, t.name, { allVersions: true, approval: 'Unapproved Only' });
      const grid = frame.locator('#grdJqGrid tr.jqgrow').filter({ hasText: t.name });
      const n = await grid.count();
      if (n > 0) {
        for (let i = 0; i < n; i++) {
          await Promise.all([
            page.waitForResponse((r) => r.url().includes('/TemplateManagement/GetSelectedItemIds'), { timeout: 10_000 }),
            grid.nth(i).locator('input[type="checkbox"]').check(),
          ]);
        }
        await page.waitForTimeout(500);
        await frame.getByText('Bulk Actions', { exact: true }).click();
        await page.waitForTimeout(500);
        await frame.getByText('Approve Templates', { exact: true }).click();
        await page.waitForTimeout(800);
        await frame.fill('#txtJobDescription', `Read Only dry run data: approve ${t.name}`);
        await frame.fill('#sigUser', USERNAME);
        await frame.fill('#sigPassword', PASSWORD);
        await frame.locator('#sigPassword').press('Tab');
        await frame.selectOption('#sigReason', { label: 'General' });
        await expect(frame.locator('#btnSubmit')).toBeEnabled({ timeout: 10_000 });
        await Promise.all([
          page.waitForResponse((r) => r.url().includes('/TemplateManagement/ApproveSubmitJob'), { timeout: 20_000 }),
          frame.locator('#btnSubmit').click(),
        ]);
        await expect(frame.getByRole('heading', { name: 'Approve Templates Job Detail' })).toBeVisible();
        await expect(frame.locator('body')).toContainText('Completed', { timeout: 60_000 });
      }
      frame = await queryTemplates(page, t.name, { allVersions: true, approval: 'Approved Only' });
      rows = await templateRows(frame, t.name);
      const approved = rows.map((r) => r.version).sort((a, b) => a - b);
      console.log(`${t.name}: approved versions ${approved.join(',')} label type ${rows[0]?.labelType}`);
      expect(approved).toEqual(Array.from({ length: t.versions }, (_, i) => i));
      expect(rows[0].labelType).toBe(t.labelType);
      state[t.name] = { labelType: t.labelType, approvedVersions: approved };
      await closeTab(page, 'Template Management');
    });
  }
  fs.writeFileSync(path.join(__dirname, '..', '..', 'test-data', 'readonly-setup-templates.json'), JSON.stringify(state, null, 1));
});
