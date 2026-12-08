// Redline Compare (Label Control bulk action): the "Master Data Ver" and "Template Ver" printed above each label must be the record's OWN Master Data
// version and Template version (they must not both show the template version, and the right-hand Sample must not borrow the left-hand Master's numbers).
// Read-only: uses the scenario records CLVerItm974655 (LCN0000653 / LCN0000654) created by Cross-Module/Scenario_Template_Item_Versions (test-data/scenario-versions.json).
// The expectation is read from the record's own Update Versions dialog (#drpTemplateVersion / #drpMasterDataVersion selected values), so it does not hard-code versions.
// Skips if the scenario records are missing. Nothing is saved: the Create Temporary Master prompt is answered Yes (as in Redline_Compare.spec.ts) only when it appears.

import { test, expect } from '@playwright/test';
import type { Frame, Page } from '@playwright/test';
import * as fs from 'fs';
import { resetLabelControlGrid } from '../support/label-control';
import { login, openMenuItem, findFrame } from '../support/robar';

test.use({ actionTimeout: 20_000 });

const scenario = JSON.parse(fs.readFileSync('test-data/scenario-versions.json', 'utf8')) as { item: string; lcnV5: string; lcnV6: string };
const LC_TAB_CLOSE = 'li.ui-tabs-tab:has-text("Label Control") .ui-icon-close';

async function openGrid(page: Page): Promise<Frame> {
  await page.locator(LC_TAB_CLOSE).click({ timeout: 2000 }).catch(() => {});
  await openMenuItem(page, 'Label Control');
  let frame = await findFrame(page, 'LabelControl/Management');
  frame = await resetLabelControlGrid(page, frame);
  await frame.locator('#drpApproved').selectOption({ label: 'All (LCN Status)' });
  await frame.locator('#drpAttachments').selectOption({ label: 'Any (Attachments)' });
  await frame.locator('#drpLabelMaster').selectOption({ label: 'Any (Label Masters)' });
  await frame.locator('.criteriaFilter-AddButton span:not(.ui-icon)').click();
  await page.waitForTimeout(500);
  await frame.locator("select[name$='Column']").first().selectOption('LCV_ItemNumber');
  await frame.locator("select[name$='Operator']").first().selectOption('ExactlyMatches');
  await frame.locator("input[name$='Value']").first().fill(scenario.item);
  await frame.click('#btnRetrieveData');
  await frame.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
  await page.waitForTimeout(1500);
  return frame;
}

test('Redline Compare: each label shows its own Master Data version and Template version', async ({ page }) => {
  test.setTimeout(300_000);
  await login(page);
  let frame = await openGrid(page);
  const rowA = frame.locator('#grdLabelControl tr').filter({ hasText: scenario.lcnV5 });
  const rowB = frame.locator('#grdLabelControl tr').filter({ hasText: scenario.lcnV6 });
  if ((await rowA.count()) !== 1 || (await rowB.count()) !== 1) {
    test.info().annotations.push({ type: 'skip', description: 'scenario records not found on this environment' });
    test.skip(true, 'scenario records not found');
  }

  // what each record says about itself, from its Update Versions dialog
  const own: Record<string, { template: string; masterData: string }> = {};
  for (const lcn of [scenario.lcnV5, scenario.lcnV6]) {
    await test.step(`${lcn}: read the record's own Template and Master Data version from Update Versions`, async () => {
      const row = frame.locator('#grdLabelControl tr').filter({ hasText: lcn });
      await row.getByText('Actions', { exact: true }).click();
      await page.waitForTimeout(500);
      await row.getByText('Update Versions', { exact: true }).click();
      await frame.locator('#drpTemplateVersion').waitFor({ state: 'visible', timeout: 15_000 });
      await page.waitForTimeout(1000);
      const sel = (id: string) => frame.locator(id).evaluate((s) => (s as HTMLSelectElement).selectedOptions[0]?.text ?? '', undefined, { timeout: 5000 }).catch(() => '');
      own[lcn] = { template: (await sel('#drpTemplateVersion')).trim(), masterData: (await sel('#drpMasterDataVersion')).trim() };
      console.log(`${lcn} own versions: ${JSON.stringify(own[lcn])}`);
      await frame.locator('.ui-dialog:visible .ui-dialog-titlebar-close').first().click();
      await page.waitForTimeout(800);
    });
  }

  await test.step('Redline Compare of the two records: each panel shows its own Master Data Ver and Template Ver', async () => {
    // the FIRST-checked record becomes the left Master, the SECOND the right Sample
    await rowB.locator('input[type="checkbox"]').first().check();
    await page.waitForTimeout(500);
    await rowA.locator('input[type="checkbox"]').first().check();
    await page.waitForTimeout(500);
    await frame.click('#drpActions');
    await page.waitForTimeout(300);
    await frame.click('#actRedlineCompare', { force: true });
    let temp = 0; let compare = 0;
    for (let i = 0; i < 20 && !temp && !compare; i++) {
      temp = await frame.locator('#createTempMasterDialog').count();
      compare = await frame.locator('#redlineCompareDiv').count();
      if (!temp && !compare) await page.waitForTimeout(1000);
    }
    if (temp) await frame.locator('.createTempClass .ui-dialog-buttonpane button', { hasText: 'Yes' }).click();
    await expect(frame.locator('#redlineCompareDiv')).toHaveCount(1, { timeout: 30_000 });
    await page.waitForTimeout(4000);
    const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
    const master = norm(await frame.locator('#divLabelMaster').innerText());
    const sample = norm(await frame.locator('#divLabelSample').innerText());
    console.log(`MASTER panel: ${master}\nSAMPLE panel: ${sample}`);
    const ver = (t: string, label: string) => (t.match(new RegExp(label + ':\\s*(\\S+)')) ?? [])[1] ?? '';
    const num = (s: string) => (s.match(/\d+/) ?? [''])[0];
    // which panel is the left Master and which the right Sample depends on the environment: check each panel against the record it shows
    const panels = [master, sample];
    for (const lcn of [scenario.lcnV5, scenario.lcnV6]) {
      const panel = panels.find((t) => t.includes(lcn));
      expect(panel, `a panel shows ${lcn}`).toBeTruthy();
      expect(ver(panel!, 'Template Ver'), `${lcn} Template Ver`).toBe(num(own[lcn].template));
      expect(ver(panel!, 'Master Data Ver'), `${lcn} Master Data Ver`).toBe(num(own[lcn].masterData));
    }
    expect(ver(master, 'Template Ver') !== ver(sample, 'Template Ver') || own[scenario.lcnV5].template === own[scenario.lcnV6].template, 'the two panels do not both show the same template version').toBe(true);
    await frame.locator('.redCompareClass .ui-dialog-buttonpane button').last().click();
  });
  await page.locator(LC_TAB_CLOSE).click({ timeout: 5000 }).catch(() => {});
});
