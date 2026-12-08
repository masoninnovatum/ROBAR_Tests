// Execution of UAT_6630 (DIT #6630), steps 1-9 only (step 10 = tester switches LabelControl back to the table; NOT executed here).
// New item -> approve -> Assign LCN -> release LCN -> Recreate Master -> Link to Label Master -> View Label Master shows "View Master" (not "Master must be linked").
// Steps 1-7 run as the seed user. Steps 8-9 run as a restricted CL/MB user WITHOUT ViewUnapprovedLabelMasters (a user holding that process always gets the link, which would hide the defect);
// the restricted group's processes are set for the run and restored afterwards.
// HEADED (evidence = OS-level desktop screenshots cropped to the browser window, address bar included). Results go to results.json; the spec reports what it observes and never fails on a product deviation.
import { test } from '@playwright/test';
import { CL6630, STD_LABEL_TYPE, STD_TEMPLATE } from '../../support/fixtures';
import { MB_LOGIN_GROUP, MB_LOGIN_USER } from '../../support/fixture-users';
import type { Frame, Page } from '@playwright/test';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { login, loginAs, openMenuItem, findFrame, USERNAME, PASSWORD } from '../../support/robar';
import { resetLabelControlGrid } from '../../support/label-control';
import * as sec from '../../support/security';

test.use({ headless: false, actionTimeout: 15_000 });

const OUT = process.env.UAT_OUT || String.raw`C:\Users\Mason\AppData\Local\Temp\claude\7a2100a52ae82747\536369f8-17dc-431f-ae5f-97225d29efe3\scratchpad\uat6630_exec`;
const GROUP = MB_LOGIN_GROUP;
const RESTRICTED_USER = MB_LOGIN_USER;
const LABEL_TYPE = STD_LABEL_TYPE;
const TEMPLATE = STD_TEMPLATE;
const LC_TAB_CLOSE = 'li.ui-tabs-tab:has-text("Label Control") .ui-icon-close';

const t0 = Date.now();
const log = (m: string) => { const line = `[${((Date.now() - t0) / 1000).toFixed(0)}s] ${m}`; console.log(line); fs.appendFileSync(path.join(OUT, 'progress.log'), line + '\n'); };

const shot = async (pg: Page, name: string): Promise<void> => {
  await pg.bringToFront();
  await pg.waitForTimeout(700);
  const w = await pg.evaluate(() => ({ x: window.screenX, y: window.screenY, w: window.outerWidth, h: window.outerHeight }));
  const file = path.join(OUT, `${name}.png`);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/screenshot-desktop.ps1'), '-Path', file]);
  // keep ONLY the browser window (address bar included): the desktop holds the user's other windows
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/crop-image.ps1'), '-Path', file, '-X', String(w.x), '-Y', String(w.y), '-W', String(w.w - 12), '-H', String(w.h - 16)]);
};

async function openLC(page: Page, item: string, labelMaster = 'Any (Label Masters)', lcnStatus = 'All (LCN Status)'): Promise<Frame> {
  await page.locator(LC_TAB_CLOSE).click({ timeout: 2000 }).catch(() => {});
  await page.locator('li.ui-tabs-tab:has-text("Main Menu")').click({ timeout: 3000 }).catch(() => {});
  await openMenuItem(page, 'Label Control');
  let frame = await findFrame(page, 'LabelControl/Management');
  frame = await resetLabelControlGrid(page, frame);
  await frame.locator('#drpApproved').selectOption({ label: lcnStatus });
  await frame.locator('#drpAttachments').selectOption({ label: 'Any (Attachments)' });
  await frame.locator('#drpLabelMaster').selectOption({ label: labelMaster });
  await frame.locator('.criteriaFilter-AddButton span:not(.ui-icon)').click();
  await page.waitForTimeout(500);
  await frame.locator("select[name$='Column']").first().selectOption('LCV_ItemNumber');
  await frame.locator("select[name$='Operator']").first().selectOption('ExactlyMatches');
  await frame.locator("input[name$='Value']").first().fill(item);
  await frame.click('#btnRetrieveData');
  await frame.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
  await page.waitForTimeout(2000);
  return frame;
}

const rowText = async (frame: Frame, item: string) => (await frame.locator('#grdLabelControl tr').filter({ hasText: item }).first().innerText({ timeout: 5000 }).catch(() => '')).replace(/\s+/g, ' ').trim();

async function selectRowAndAction(page: Page, frame: Frame, item: string, actionId: string): Promise<void> {
  const row = frame.locator('#grdLabelControl tr').filter({ hasText: item });
  await row.first().waitFor({ timeout: 15_000 });
  await row.locator('input[type="checkbox"]').first().check();
  await page.waitForTimeout(600);
  await frame.click('#drpActions');
  await page.waitForTimeout(300);
  await frame.click(actionId, { force: true });
}

async function waitJobDetail(page: Page, urlPart: string): Promise<string> {
  let f = await findFrame(page, urlPart);
  await f.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
  let text = '';
  for (let i = 0; i < 40; i++) {
    text = await f.locator('body').innerText({ timeout: 3000 }).catch(() => '');
    if (/Status:?\s*(Completed|CompletedWithErrors|Failed)/.test(text) && !/Page\s+of\s+0/.test(text)) break;
    await page.waitForTimeout(2000);
    f = await findFrame(page, urlPart);
  }
  return text.replace(/\s+/g, ' ').trim();
}

async function sign(job: Frame, reason: string): Promise<void> {
  await job.fill('#sigUser', USERNAME, { timeout: 5000 });
  await job.fill('#sigPassword', PASSWORD, { timeout: 5000 });
  await job.selectOption('#sigReason', { label: reason }, { timeout: 5000 });
  await job.fill('#sigComments', 'UAT 6630 execution', { timeout: 5000 });
  await job.locator('#sigPassword').press('Tab');
}

test('UAT 6630 execution (steps 1-9)', async ({ page, browser }) => {
  test.setTimeout(1_800_000);
  fs.mkdirSync(OUT, { recursive: true });
  const res: Record<string, { pass: boolean; observed: string }> = {};
  const rec = (n: number | string, pass: boolean, observed: string) => { res[String(n)] = { pass, observed }; log(`STEP ${n} ${pass ? 'PASS' : 'FAIL'}: ${observed}`); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(res, null, 2)); };
  const item = CL6630 + Date.now().toString().slice(-6);
  let origGroup: string[] = [];
  const meta: Record<string, string> = { item, template: TEMPLATE, labelType: LABEL_TYPE, started: new Date().toISOString() };
  const saveMeta = () => fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2));
  saveMeta();

  // ---- setup: restricted group baseline (record original, then grant only Login_WebMenu + LM_View_LabelMaster) ----
  const setupStart = Date.now();
  sec.assertMb(GROUP);
  let sf = await sec.openSecurity(page);
  await sec.setView(sf, 'GROUP');
  await sec.selectRow(page, sf, sec.groupRow(sf, GROUP));
  const cur = await sec.readProcesses(sf);
  origGroup = Object.keys(cur).filter((k) => cur[k]).sort();
  meta.groupOriginal = origGroup.join(',');
  saveMeta();
  log(`${GROUP} original processes: ${origGroup.join(', ')}`);
  await sec.setGroupProcesses(page, GROUP, ['Login_WebMenu', 'LM_View_LabelMaster']);
  meta.setupSeconds = String(Math.round((Date.now() - setupStart) / 1000));
  const testStart = Date.now();

  try {
    // ---- Step 1: create item ----
    await page.locator('li.ui-tabs-tab:has-text("Main Menu")').click({ timeout: 3000 }).catch(() => {});
    await openMenuItem(page, 'Campaign Manager');
    const cmFrame = await findFrame(page, 'campaignmanager');
    await page.waitForTimeout(1500);
    await cmFrame.click('#btnCreateNew');
    await cmFrame.waitForSelector('#txtItemNumber', { state: 'visible' });
    await cmFrame.fill('#txtItemNumber', item);
    await cmFrame.selectOption('#ddlLabelType', LABEL_TYPE);
    await cmFrame.click('.ui-dialog-buttonpane button:has-text("Submit")');
    const editFrame = await findFrame(page, 'items/edit');
    await editFrame.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(1000);
    await editFrame.selectOption('select[name="txtTemplateName"]', TEMPLATE);
    await editFrame.fill('input[name="txtDescription"]', 'UAT 6630 execution item');
    const [saveResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/items/') && r.request().method() === 'POST', { timeout: 15_000 }),
      editFrame.click('button:has-text("Save")'),
    ]);
    await page.waitForTimeout(1500);
    const status1 = ((await editFrame.locator('span[data-bind*="approvedStatus"]').first().textContent().catch(() => '')) || '').trim();
    await shot(page, 'step_01');
    rec(1, saveResp.status() === 200 && !/\d+\/\d+\/\d+/.test(status1),`item ${item} saved (HTTP ${saveResp.status()}), approval status text "${status1}"`);

    // ---- Step 2: approve ----
    await editFrame.click('text=Actions');
    await editFrame.click('text=Approve Item');
    await page.waitForTimeout(700);
    const dlg = editFrame.locator('#approveItemDialog');
    await dlg.locator('#sigUser').fill(USERNAME);
    await dlg.locator('#sigPassword').fill(PASSWORD);
    await dlg.locator('#sigComments').fill('UAT 6630 execution');
    const [apprResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/items/ApproveItem'), { timeout: 15_000 }),
      editFrame.locator('.ui-dialog-buttonpane button:has-text("Submit")').click(),
    ]);
    const apprBody = await apprResp.json();
    await page.waitForTimeout(2000);
    const status2 = ((await editFrame.locator('span[data-bind*="approvedStatus"]').first().textContent().catch(() => '')) || '').trim();
    await shot(page, 'step_02');
    rec(2, apprBody.Success === true, `ApproveItem Success=${apprBody.Success}; approval status text "${status2}"`);
    await page.locator('li.ui-tabs-tab:has-text("Campaign Manager") .ui-icon-close').click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(500);

    // ---- Step 3: retrieve in Label Control ----
    let frame = await openLC(page, item);
    const n3 = await frame.locator('#grdLabelControl tr').filter({ hasText: item }).count();
    const row3 = await rowText(frame, item);
    await shot(page, 'step_03');
    rec(3, n3 === 1 && !/LCN\d+/.test(row3), `${n3} row(s) for ${item}; row: ${row3}`);

    // ---- Step 4: Assign Control Number ----
    await selectRowAndAction(page, frame, item, '#actAssignLabelControl');
    let job = await findFrame(page, 'MassAssign/JobSubmission');
    await job.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(1000);
    await job.fill('#txtJobDescription', 'UAT 6630 execution - Assign Control Number');
    await sign(job, 'General');
    const [asgResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('MassAssign/SubmitJob'), { timeout: 15_000 }),
      job.click('#submitBtn', { timeout: 5000 }),
    ]);
    const asgOk = (await asgResp.json()).Success === true;
    const asgText = await waitJobDetail(page, 'MassAssign/JobDetail');
    const lcn = asgText.match(/LCN\d+/)?.[0] ?? '';
    meta.lcn = lcn; saveMeta();
    await shot(page, 'step_04a');
    // read-back in the grid
    let lcnNow = '';
    for (let i = 0; i < 8 && !lcnNow; i++) {
      frame = await openLC(page, item);
      lcnNow = (await rowText(frame, item)).match(/LCN\d+/)?.[0] ?? '';
      if (!lcnNow) await page.waitForTimeout(2000);
    }
    await shot(page, 'step_04b');
    rec(4, asgOk && !!lcn && lcn === lcnNow && /Inserted|Updated/.test(asgText), `SubmitJob Success=${asgOk}; Job Detail: ${asgText.slice(0, 300)}; LCN in grid: ${lcnNow}`);

    // ---- Step 5: release (Manage Production Availability) ----
    await selectRowAndAction(page, frame, item, '#actManageProduct');
    job = await findFrame(page, 'ManageProduction/JobSubmission');
    await job.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(1000);
    await job.locator('#AllowPrint').check();
    await job.fill('#txtJobDescription', 'UAT 6630 execution - release LCN');
    await sign(job, 'General');
    const [relResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('ManageProduction/SubmitJob'), { timeout: 15_000 }),
      job.click('#submitBtn', { timeout: 5000 }),
    ]);
    const relOk = (await relResp.json()).Success === true;
    const relText = await waitJobDetail(page, 'ManageProduction/JobDetail');
    await shot(page, 'step_05a');
    let active = 0;
    for (let i = 0; i < 8 && !active; i++) {
      frame = await openLC(page, item, 'Any (Label Masters)', 'Active Only');
      active = await frame.locator('#grdLabelControl tr').filter({ hasText: item }).count();
      if (!active) await page.waitForTimeout(2000);
    }
    await shot(page, 'step_05b');
    rec(5, relOk && /Status:?\s*Completed\b/.test(relText) && active === 1, `SubmitJob Success=${relOk}; Job Detail: ${relText.slice(0, 300)}; rows under Active Only: ${active}`);

    // ---- Step 6: Recreate Master ----
    frame = await openLC(page, item);
    await selectRowAndAction(page, frame, item, '#actRecreateMaster');
    job = await findFrame(page, 'RecreateMaster/JobSubmission');
    await job.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await job.fill('#txtJobDescription', 'UAT 6630 execution - Recreate Master');
    await sign(job, 'DataLoad');
    const [recResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('RecreateMaster/SubmitJob'), { timeout: 15_000 }),
      job.click('#btnSubmit', { timeout: 5000 }),
    ]);
    const recOk = (await recResp.json()).Success === true;
    const recText = await waitJobDetail(page, 'RecreateMaster/JobDetail');
    await shot(page, 'step_06a');
    let withMaster = 0;
    for (let i = 0; i < 8 && !withMaster; i++) {
      frame = await openLC(page, item, 'With Label Master');
      withMaster = await frame.locator('#grdLabelControl tr').filter({ hasText: item }).count();
      if (!withMaster) await page.waitForTimeout(2000);
    }
    await shot(page, 'step_06b');
    rec(6, recOk && /Status:?\s*Completed\b/.test(recText) && withMaster === 1, `SubmitJob Success=${recOk}; Job Detail: ${recText.slice(0, 300)}; rows under With Label Master: ${withMaster}`);

    // ---- Step 7: Link to Label Master (Update Existing) ----
    frame = await openLC(page, item);
    await selectRowAndAction(page, frame, item, '#actLinkToLabelMaster');
    job = await findFrame(page, 'LinkToLabelMaster/JobSubmission');
    await job.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(1000);
    await job.locator('input[data-bind*="updateExistingLabelMaster"]').check({ timeout: 5000 });
    await job.fill('#txtJobDescription', 'UAT 6630 execution - Link to Label Master');
    await sign(job, 'General');
    const [lnkResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('LinkToLabelMaster/SubmitJob'), { timeout: 15_000 }),
      job.click('#submitBtn', { timeout: 5000 }),
    ]);
    const lnkOk = (await lnkResp.json()).Success === true;
    const lnkText = await waitJobDetail(page, 'LinkToLabelMaster/JobDetail');
    await shot(page, 'step_07a');
    frame = await openLC(page, item, 'With Label Master');
    const wm7 = await frame.locator('#grdLabelControl tr').filter({ hasText: item }).count();
    await shot(page, 'step_07b');
    rec(7, lnkOk && /Status:?\s*Completed\b/.test(lnkText) && /Updated/.test(lnkText) && wm7 === 1, `SubmitJob Success=${lnkOk}; Job Detail: ${lnkText.slice(0, 300)}; rows under With Label Master: ${wm7}`);
    await page.locator(LC_TAB_CLOSE).click({ timeout: 5000 }).catch(() => {});

    // ---- Steps 8-9: View Label Master as the restricted user in a fresh context ----
    const ctx = await browser.newContext();
    const p2 = await ctx.newPage();
    try {
      await loginAs(p2, RESTRICTED_USER, PASSWORD);
      await p2.waitForTimeout(2000);
      await openMenuItem(p2, 'View Label Master');
      const vf = await findFrame(p2, 'itemlabelmasterview');
      await vf.waitForSelector('#btnRetrieveItems');
      await p2.waitForTimeout(2500);
      await vf.locator("select[name$='Column']").first().selectOption({ label: 'ItemNumber' }).catch(() => {});
      await vf.locator("select[name$='Operator']").first().selectOption({ label: 'Exactly Matches' }).catch(() => {});
      await vf.locator("input[name$='Value']").first().fill(item);
      await vf.locator('#queryModeDd').selectOption({ label: 'With Masters' });
      await vf.locator('#btnRetrieveItems').click();
      await p2.waitForTimeout(5000);
      const vrows = await vf.locator('#gridResults tr.jqgrow').evaluateAll((trs) => trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => (td.textContent || '').trim()).filter((t) => t && !t.startsWith('/Date')).join(' | ')));
      const link = vf.locator('#gridResults tr.jqgrow a[id^="detail-"]');
      const linkCount = await link.count();
      const bodyText = await vf.locator('#gridResults').innerText().catch(() => '');
      await shot(p2, 'step_08');
      rec(8, vrows.length === 1 && linkCount === 1 && !/Master must be linked/.test(bodyText) && /View Master/.test(bodyText),
        `${vrows.length} row(s): ${JSON.stringify(vrows)}; View Master links=${linkCount}; "Master must be linked" shown=${/Master must be linked/.test(bodyText)}; user=${RESTRICTED_USER} (without ViewUnapprovedLabelMasters)`);

      if (linkCount === 1) {
        await link.first().click();
        await p2.waitForTimeout(5000);
        const dialogVisible = await vf.locator('#imageDiv').isVisible().catch(() => false);
        const dialogText = (await vf.locator('.ui-dialog:visible').allInnerTexts().catch(() => [])).join(' | ').replace(/\s+/g, ' ').slice(0, 300);
        const imgs = await vf.locator('#imageDiv img').count().catch(() => 0);
        await shot(p2, 'step_09');
        rec(9, dialogVisible && !/error|exception/i.test(dialogText), `dialog visible=${dialogVisible}; images in dialog=${imgs}; dialog text: ${dialogText}`);
      } else {
        await shot(p2, 'step_09');
        rec(9, false, 'not reachable: no View Master link');
      }
    } finally { await ctx.close(); }
  } finally {
    // ---- restore the restricted group's security ----
    try {
      await sec.setGroupProcesses(page, GROUP, origGroup);
      log(`${GROUP} restored to: ${origGroup.join(', ')}`);
      meta.groupRestored = 'yes';
    } catch (e) { log(`RESTORE FAILED: ${String(e)}`); meta.groupRestored = 'FAILED: ' + String(e); }
    meta.testSeconds = String(Math.round((Date.now() - testStart) / 1000));
    meta.totalSeconds = String(Math.round((Date.now() - t0) / 1000));
    saveMeta();
  }
});
