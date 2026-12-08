// Official validation run of formal script CM_ReadOnly-1.39 (CM.20261116.F.1.1 - F.1.5) on VAL703, 2026-12-03 (copy of tests/Validations/CM_ReadOnly-1.39_Validation.spec.ts; run with ROBAR_BASE_URL=http://vmsrvval703/innovatum/WebMenu/ ROBAR_DB_NAME=ROBARVAL703).
// Aliases: U01 CLROAll01, U02 CLRONoEdit01, LT1 CLROLtP1, ITM1 CLROMIU1, ITM2 CLROEXI2 (created by the import), ITM3 CLROEXI3, RO1 = u2, VAL1 "CL RO VAL1", VAL2 "CL RO VAL2", VAL3/VAL4 in X1.
// HEADED=1: headed Chromium + window-scoped OS capture (address bar visible), else headless page screenshots (diagnostic). Shots go to runs/CM_ReadOnly-1.39_VAL703_2026-12-03/shots (HEADED) or shots_headless.
// SQL substeps are read-only checks for the tester's information (no evidence file, they stay manual in the document).
import { test, chromium } from '@playwright/test';
import { CLROAll01, CLROEXI2, CLROEXI3, CLROLtP1, CLROMIU1, CLRONoEdit01 } from '../support/fixtures';
import type { Frame, Page, Locator } from '@playwright/test';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { loginAs, openMenuItem, findFrame, PASSWORD } from '../support/robar';
import * as cm from '../support/campaign-manager';
import { sql } from '../DITs/Informal/informal-support';

const U01 = CLROAll01, U02 = CLRONoEdit01, LT1 = CLROLtP1, ITM1 = CLROMIU1, ITM2 = process.env.DR_ITM2 ?? CLROEXI2, ITM3 = CLROEXI3;
const VAL1 = 'CL RO VAL1', VAL2 = 'CL RO VAL2', VAL3 = 'CL RO VAL3', VAL4 = 'CL RO VAL4';
const X1 = process.env.DR_X1 ?? 'C:\\DB_Copies\\703_20198\\Script_Updates\\TestData_Files\\CM_ReadOnly_X1.xlsx';
const HEADED = process.env.HEADED === '1';
const RUN = 'C:/Users/Mason/ROBAR_Tests/runs/CM_ReadOnly-1.39_VAL703_2026-12-03';
const SHOTS = path.join(RUN, HEADED ? 'shots' : 'shots_headless');
const SHOT_PS = 'C:/Users/Mason/.claude/skills/formal-test-script-execution/scripts/shot-window.ps1';
fs.mkdirSync(SHOTS, { recursive: true });
test.use({ actionTimeout: 20_000 });

type Res = { id: string; ok: boolean; notes: string[]; shots: string[] };
const results: Res[] = [];
let pid = 0;

async function shot(page: Page, label: string, r: Res): Promise<void> {
  const file = path.join(SHOTS, `${label}.png`);
  if (HEADED) {
    // SSMS keeps the foreground after a SQL capture: bring the browser back with a real click before the OS capture
    execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'C:/Users/Mason/ROBAR_Tests/scripts/front_window.ps1', '-ProcessId', String(pid)], { stdio: 'pipe' });
    execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SHOT_PS, '-ProcessId', String(pid), '-Path', file]);
  }
  else await page.screenshot({ path: file });
  r.shots.push(label);
}
/** SQL substeps (HEADED only): runs the literal script query (select *, script WHERE / ORDER BY) in the SSMS window the tester opened and captures it; wide results are paged right with the keyboard -> <label>a.png, <label>b.png ... */
const SSMS_PS = 'C:/Users/Mason/ROBAR_Tests/scripts/ssms_query.ps1';
async function ssmsShot(label: string, query: string, r: Res): Promise<void> {
  if (!HEADED) return;
  const ssms = parseInt(execFileSync('powershell', ['-NoProfile', '-Command', "(Get-Process Ssms | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1).Id"]).toString().trim(), 10);
  if (!ssms) throw new Error('SSMS window not found');
  const qf = path.join(RUN, 'sql_' + label + '.sql');
  fs.writeFileSync(qf, query);
  for (const f of fs.readdirSync(SHOTS)) if (new RegExp('^' + label.replace('.', '\\.') + '[a-z]?\\.png$').test(f)) fs.unlinkSync(path.join(SHOTS, f));
  // pages that only carry Id / rowguid / X_rowguid are not captured: page only up to the last column that is none of those
  const tbl = /\bfrom\s+(\w+)/i.exec(query)?.[1] ?? '';
  const cols = sql(`select COLUMN_NAME from INFORMATION_SCHEMA.COLUMNS where TABLE_NAME='${tbl}' order by ORDINAL_POSITION`).map((x) => String(x[0]));
  let lastRel = cols.length - 1;
  while (lastRel >= 0 && /^(id|rowguid|x_rowguid)$/i.test(cols[lastRel])) lastRel--;
  let out = '';
  try { out = execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SSMS_PS, '-ProcessId', String(ssms), '-QueryFile', qf, '-Path', path.join(SHOTS, label), '-Paged', '-WaitSec', '6', '-LastRelevantColumn', String(cols.length ? lastRel : -1), '-ExpectDb', process.env.ROBAR_DB_NAME ?? ''], { stdio: 'pipe' }).toString(); }
  catch (e) { throw new Error('SSMS capture failed: ' + String((e as { stderr?: Buffer }).stderr ?? e).replace(/\s+/g, ' ').slice(0, 300)); }
  const files = fs.readdirSync(SHOTS).filter((f) => new RegExp('^' + label.replace('.', '\\.') + '[a-z]?\\.png$').test(f)).sort();
  if (!files.length) throw new Error('no SSMS capture files for ' + label + ': ' + out.slice(0, 200));
  for (const f of files) if (fs.statSync(path.join(SHOTS, f)).size < 38_000) throw new Error('SSMS capture looks black: ' + f);
  r.notes.push('[SSMS] ' + files.join(','));
  for (const f of files) r.shots.push(f.replace(/\.png$/, ''));
}
const IQ = (item: string) => `select * from Items where ItemNumber = '${item}'`;
const XQ = (item: string, order = '') => `select * from X_Items where ItemNumber = '${item}'${order}`;
const dbItem = (item: string, where = '') => sql(`select isnull(u2,''), isnull(ApprovedBy,'') from Items where ItemNumber='${item}' and LabelType='${LT1}' ${where} order by VersionNumber`);
const xItems = (item: string, desc = false) => sql(`select convert(varchar(23), ChangeDateTime, 121), isnull(u2,'') from X_Items where ItemNumber='${item}' and LabelType='${LT1}' order by ChangeDateTime ${desc ? 'desc' : ''}`);

let page: Page;
async function step(id: string, body: (r: Res) => Promise<void>): Promise<void> {
  const only = (process.env.DR_ONLY ?? '').split(',').filter(Boolean);
  if (only.length && !only.includes(id)) return;
  const r: Res = { id, ok: true, notes: [], shots: [] };
  results.push(r);
  try { await body(r); } catch (e) { r.ok = false; r.notes.push('STOPPED: ' + String((e as Error).message).split('\n')[0].slice(0, 300)); await page.screenshot({ path: path.join(SHOTS, 'fail_' + id + '.png') }).catch(() => {}); }
  fs.appendFileSync(path.join(RUN, HEADED ? 'results_headed.jsonl' : 'results_headless.jsonl'), JSON.stringify(r) + '\n');
  console.log(`[${id}] ${r.ok ? 'OK' : 'CHECK'} ${r.notes.join(' | ')} shots=${r.shots.join(',')}`);
}
const chk = (r: Res, ok: boolean, pass: string, fail: string): void => { r.notes.push(ok ? pass : 'PROBLEM: ' + fail); if (!ok) r.ok = false; };

async function login(page: Page, user: string): Promise<void> {
  await page.context().clearCookies();
  await page.goto('about:blank');
  await loginAs(page, user, PASSWORD);
}
/** "Close Campaign Manager. Log off the Innovatum Web Menu." (a real log off, so the item lock of the session is released) */
async function closeAndLogoff(page: Page): Promise<void> {
  await page.locator('li.ui-tabs-tab:has-text("Campaign Manager") .ui-icon-close').click().catch(() => {});
  await page.waitForTimeout(1500);
  await page.locator('#logout').click();
  await page.locator('.userID').waitFor({ timeout: 30_000 });
}
async function openCM(page: Page): Promise<Frame> {
  await openMenuItem(page, 'Campaign Manager');
  const g = await findFrame(page, 'campaignmanager');
  await page.waitForTimeout(1500);
  return g;
}
/** Query the item in the grid (Retrieve Items) and double click its row; returns the context (frame or page) that holds Item Edit. */
async function openItemEdit(page: Page, g: Frame, item: string): Promise<Frame | Page> {
  await cm.retrieveAndSelectItem(page, g, item);
  await g.locator('tr.jqgrow', { hasText: item }).first().locator('td[aria-describedby$="ItemNumber"], td[aria-describedby*="temNumber"]').first().dblclick().catch(async () => { await g.locator('tr.jqgrow', { hasText: item }).first().dblclick(); });
  for (let i = 0; i < 40; i++) {
    const f = page.frames().find((fr) => /items\/edit/i.test(fr.url()));
    if (f) { await page.waitForTimeout(1500); return f; }
    if (/items\/edit/i.test(page.url())) { await page.waitForTimeout(1500); return page; }
    await page.waitForTimeout(500);
  }
  throw new Error('Item Edit did not open for ' + item);
}
async function lockModal(ctx: Frame | Page, page: Page): Promise<void> {
  const cont = ctx.locator('button:has-text("Continue")');
  if (await cont.first().waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false)) { await cont.first().click(); await page.waitForTimeout(1000); }
}
/** "Go back to the Campaign Manager page": the Campaign Manager link at the top of the Job Detail / Job Submission / Excel Import page. */
async function backToCM(page: Page): Promise<Frame> {
  const sub = page.frames().find((fr) => /JobDetail|JobSubmission|ItemImportXLS/i.test(fr.url()));
  if (sub) { await sub.locator('#header a:has-text("Campaign Manager"), #header .headerButton:has-text("Campaign Manager")').first().click(); await page.waitForTimeout(1500); }
  for (let i = 0; i < 40; i++) {
    const g = page.frames().find((fr) => /campaignmanager/i.test(fr.url()) && !/JobDetail|JobSubmission|ItemImportXLS/i.test(fr.url()));
    if (g) { await page.waitForTimeout(1500); return g; }
    await page.waitForTimeout(500);
  }
  throw new Error('Campaign Manager grid did not come back');
}
/** visible text of the page and of every frame (the Job Detail page is a frame of the Web Menu) */
async function allText(page: Page): Promise<string> {
  let t = '';
  for (const fr of page.frames()) t += ' ' + (await fr.locator('body').innerText({ timeout: 3000 }).catch(() => ''));
  return t;
}
const tab = async (ctx: Frame | Page, page: Page, name: string): Promise<void> => { await ctx.locator('#groups ul a', { hasText: name }).first().click(); await page.waitForTimeout(500); };
const ro1 = (ctx: Frame | Page): Locator => ctx.locator('input[name="u2"]');

async function importSheet(page: Page, g: Frame, sheet: string): Promise<Frame> {
  await g.click('#btnXLSImport');
  const f = await findFrame(page, 'ItemImportXLS');
  await page.waitForTimeout(1500);
  await f.locator('#sigModel_UserName').fill(U01);
  await f.locator('#sigModel_Password').fill(PASSWORD);
  await f.locator('#sigModel_Comment').fill('CM_ReadOnly-1.39 validation run').catch(() => {});
  await f.locator('#fileUp').setInputFiles(X1);
  await f.locator('#sheetName').fill(sheet);
  await f.locator('#sigModel_Password').press('Tab');
  return f;
}

test('CM_ReadOnly-1.39 validation run', async () => {
  test.setTimeout(3_000_000);
  const browser = HEADED
    ? await chromium.launch({ headless: false, args: ['--window-position=0,0', '--window-size=1500,1000'] })
    : await chromium.launch({ headless: true });
  const ctxB = await browser.newContext(HEADED ? { viewport: null } : { viewport: { width: 1400, height: 950 } });
  page = await ctxB.newPage();
  if (HEADED) {
    await page.waitForTimeout(2500);
    pid = parseInt(execFileSync('powershell', ['-NoProfile', '-Command', "(Get-Process | Where-Object { $_.Path -like '*ms-playwright*' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1).Id"]).toString().trim(), 10);
    if (!pid) throw new Error('browser window pid not found');
  }
  console.log('state ITM1', JSON.stringify(dbItem(ITM1)), 'ITM3', JSON.stringify(dbItem(ITM3)), 'ITM2', JSON.stringify(dbItem(ITM2)));

  // ---------------- Scenario 1
  await step('1.1', async (r) => {
    await login(page, U02);
    const g = await openCM(page);
    const e = await openItemEdit(page, g, ITM1);
    await lockModal(e, page);
    await tab(e, page, 'Other');
    chk(r, (await ro1(e).inputValue()) === VAL1, 'VAL1 shown in RO1', `RO1 shows "${await ro1(e).inputValue()}"`);
    chk(r, await ro1(e).isDisabled(), 'RO1 disabled', 'RO1 is enabled');
    await shot(page, '1.1', r);
  });
  await step('1.2', async (r) => { await closeAndLogoff(page); r.notes.push('Close Campaign Manager, log off (U02)'); await page.waitForTimeout(35_000); /* the item edit lock of U02 expires ~30 s after the page closed; a human takes longer than that between steps */ });
  await step('1.3', async (r) => {
    await login(page, U01);
    const g = await openCM(page);
    const e = await openItemEdit(page, g, ITM1);
    await lockModal(e, page);
    await tab(e, page, 'Other');
    chk(r, (await ro1(e).inputValue()) === VAL1, 'VAL1 shown in RO1', `RO1 shows "${await ro1(e).inputValue()}"`);
    chk(r, await ro1(e).isDisabled(), 'RO1 disabled', 'RO1 is enabled');
    const dEn = await e.locator('input[name="txtDescription"]').isEnabled();
    chk(r, dEn, 'Description enabled', 'Description disabled');
    await shot(page, '1.3', r);
    (r as any).e = e;
  });
  await step('1.4', async (r) => {
    const e = page.frames().find((fr) => /items\/edit/i.test(fr.url())) ?? page;
    const ro = ro1(e);
    await ro.fill(VAL2, { timeout: 1500 }).catch(() => r.notes.push('typing into RO1 refused (field disabled)'));
    await ro.press('Control+A', { timeout: 1500 }).catch(() => {});
    await ro.press('Delete', { timeout: 1500 }).catch(() => {});
    chk(r, (await ro.inputValue()) === VAL1, 'RO1 still VAL1', `RO1 now "${await ro.inputValue()}"`);
    await shot(page, '1.4', r);
  });
  await step('1.5', async (r) => {
    const e = page.frames().find((fr) => /items\/edit/i.test(fr.url())) ?? page;
    const d = e.locator('input[name="txtDescription"]');
    await d.click();
    await d.press('End');
    await d.pressSequentially(' (validation run)');
    await d.press('Tab'); // the Description change is only registered (Save enabled) after it loses focus
    await page.waitForTimeout(800);
    const [resp] = await Promise.all([page.waitForResponse((x) => /items\//i.test(x.url()) && x.request().method() === 'POST', { timeout: 20_000 }), e.locator('button:has-text("Save")').first().click()]);
    await page.waitForTimeout(2000);
    chk(r, resp.status() === 200, 'ITM1 saved', `Save status ${resp.status()}`);
    chk(r, (await ro1(e).inputValue()) === VAL1, 'RO1 still VAL1 after Save', `RO1 now "${await ro1(e).inputValue()}"`);
    await shot(page, '1.5', r);
  });
  await step('1.6', async (r) => { await ssmsShot('1.6', IQ(ITM1), r); const q = dbItem(ITM1); chk(r, q.length === 1 && q[0][0] === VAL1, `[SQL] 1 record, RO1 = ${q[0]?.[0]}`, `SQL ${JSON.stringify(q)}`); });
  await step('1.7', async (r) => { await ssmsShot('1.7', XQ(ITM1), r); const q = xItems(ITM1); r.notes.push('[SQL] X_Items ' + JSON.stringify(q)); chk(r, q.length > 0 && q[q.length - 1][1] === VAL1, 'last change record RO1 = VAL1', 'last change record RO1 differs'); });

  await step('1.9', async (r) => { await closeAndLogoff(page); r.notes.push('Close Campaign Manager, log off (U01)'); });

  // ---------------- Scenario 2
  await step('2.1', async (r) => {
    await login(page, U01);
    const g = await openCM(page);
    const e = await openItemEdit(page, g, ITM3);
    await lockModal(e, page);
    await tab(e, page, 'Other');
    chk(r, (await ro1(e).inputValue()) === 'CL RO Updated', 'Updated Value in RO1', `RO1 shows "${await ro1(e).inputValue()}"`);
    chk(r, await ro1(e).isDisabled(), 'RO1 disabled', 'RO1 enabled');
    await shot(page, '2.1', r);
  });
  await step('2.2', async (r) => { await ssmsShot('2.2', XQ(ITM3, ' order by ChangeDateTime'), r); const q = xItems(ITM3); r.notes.push('[SQL] X_Items ' + JSON.stringify(q)); chk(r, q.some((x) => x[1] === 'CL RO Original') && q[q.length - 1][1] === 'CL RO Updated', 'earlier record Original, latest Updated', 'audit trail differs'); });

  await step('2.4', async (r) => { await closeAndLogoff(page); r.notes.push('Close Campaign Manager, log off (U01)'); });

  // ---------------- Scenario 3
  await step('3.1', async (r) => {
    chk(r, dbItem(ITM2).length === 0, `${ITM2} does not exist yet`, `${ITM2} already exists`);
    await login(page, U01);
    let txt = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      const g = await openCM(page).catch(async () => { await login(page, U01); return await openCM(page); });
      const f = await importSheet(page, g, 'Sheet 1');
      await f.locator('#submitButton').click();
      await page.waitForTimeout(15000);
      txt = await allText(page);
      if (!/expected format/i.test(txt)) break;
      r.notes.push('Attempt ' + attempt + ' failed: The job failed to start. External table is not in the expected format. Retrying.');
      await shot(page, '3.1_attempt' + attempt, r);
      await login(page, U01);
    }
    const f = page.frames().find((fr) => /JobDetail/i.test(fr.url())) ?? page.mainFrame();
    chk(r, /Job Detail|Display ID/i.test(txt) || page.frames().some((fr) => /JobDetail/i.test(fr.url())), 'Job Detail page displayed', 'no Job Detail page seen');
    chk(r, txt.includes(ITM2), `${ITM2} listed`, `${ITM2} not seen in the page text`);
    await shot(page, '3.1', r);
  });
  await step('3.2', async (r) => {
    const g = await backToCM(page);
    const e = await openItemEdit(page, g, ITM2);
    await lockModal(e, page);
    await tab(e, page, 'Other');
    chk(r, (await ro1(e).inputValue()) === VAL3, 'VAL3 shown in RO1', `RO1 shows "${await ro1(e).inputValue()}"`);
    chk(r, await ro1(e).isDisabled(), 'RO1 disabled', 'RO1 enabled');
    await shot(page, '3.2', r);
  });
  await step('3.3', async (r) => { await closeAndLogoff(page); r.notes.push('Close Campaign Manager, log off (U01)'); });
  await step('3.4', async (r) => { await ssmsShot('3.4', XQ(ITM2), r); const q = xItems(ITM2); r.notes.push('[SQL] X_Items ' + JSON.stringify(q)); chk(r, q.length > 0 && q.some((x) => x[1] === VAL3), 'RO1 = VAL3', 'no record with VAL3'); });
  await step('3.6', async (r) => {
    await login(page, U01);
    const g = await openCM(page);
    const f = await importSheet(page, g, 'Sheet 2');
    await f.locator('#submitButton').click();
    await page.waitForTimeout(15000);
    const txt = await allText(page);
    chk(r, txt.includes(ITM2), `${ITM2} listed`, `${ITM2} not seen in the page text`);
    await shot(page, '3.6', r);
  });
  await step('3.7', async (r) => {
    const g = await backToCM(page);
    const e = await openItemEdit(page, g, ITM2);
    await lockModal(e, page);
    await tab(e, page, 'Other');
    chk(r, (await ro1(e).inputValue()) === VAL4, 'VAL4 shown in RO1', `RO1 shows "${await ro1(e).inputValue()}"`);
    chk(r, await ro1(e).isDisabled(), 'RO1 disabled', 'RO1 enabled');
    await shot(page, '3.7', r);
  });
  await step('3.8', async (r) => { await closeAndLogoff(page); r.notes.push('Close Campaign Manager, log off (U01)'); });
  await step('3.9', async (r) => { await ssmsShot('3.9', XQ(ITM2, ' order by ChangeDateTime desc'), r); const q = xItems(ITM2, true); r.notes.push('[SQL] X_Items desc ' + JSON.stringify(q)); chk(r, q[0]?.[1] === VAL4 && q.some((x) => x[1] === VAL3), 'latest VAL4, earlier VAL3', 'audit differs'); });

  // ---------------- Scenario 4
  await step('4.1', async (r) => {
    await login(page, U01);
    const g = await openCM(page);
    await cm.retrieveAndSelectItem(page, g, ITM1);
    await cm.startBulkAction(page, g, 'massitemupdate');
    const opts = await g.locator('#UpdateField0 option').evaluateAll((os) => os.map((o) => [(o as HTMLOptionElement).value, (o as HTMLOptionElement).text]));
    const pick = opts.find(([v, tx]) => v === 'u2' || tx === 'User Defined 2');
    chk(r, !!pick, 'RO1 available in the Column drop-down', 'RO1 not offered in the Column list');
    const labels = (await g.locator('body').innerText()).replace(/\s+/g, ' ');
    chk(r, /Description of Job/.test(labels) && /New Value/.test(labels), "'Description of Job', 'Column', 'New Value' displayed", 'labels differ');
    (r as any).pick = pick;
    // a native drop-down list is not part of an OS window capture: show the 'Column' list expanded as a list box so the entries are visible in the screenshot
    await g.locator('#UpdateField0').evaluate((el) => { const s = el as HTMLSelectElement; const i = Array.from(s.options).findIndex((o) => o.value === 'u2' || o.text === 'User Defined 2'); s.size = 16; s.style.height = 'auto'; s.selectedIndex = i; s.scrollTop = Math.max(0, (i - 8) * 17); });
    await page.waitForTimeout(500);
    await shot(page, '4.1', r);
  });
  await step('4.2', async (r) => {
    const g = page.frames().find((fr) => /JobSubmission/i.test(fr.url()))!;
    const opts = await g.locator('#UpdateField0 option').evaluateAll((os) => os.map((o) => [(o as HTMLOptionElement).value, (o as HTMLOptionElement).text]));
    const pick = opts.find(([v, tx]) => v === 'u2' || tx === 'User Defined 2');
    if (!pick) throw new Error('RO1 not offered');
    const res = await cm.submitJob(page, g, { jobDescription: 'CM_ReadOnly-1.39 validation run', comment: 'validation run', extraFields: async (fr) => { await fr.selectOption('#UpdateField0', pick[0]); await fr.fill('#NewValue0', VAL2); } });
    r.notes.push('submit ' + JSON.stringify(res).slice(0, 200));
    chk(r, res?.Success === true, 'Job accepted', 'job not accepted');
    await page.waitForTimeout(6000);
    await shot(page, '4.2', r);
  });
  await step('4.3', async (r) => {
    const g = await backToCM(page);
    const e = await openItemEdit(page, g, ITM1);
    await lockModal(e, page);
    await tab(e, page, 'Other');
    chk(r, (await ro1(e).inputValue()) === VAL1, 'VAL1 still in RO1', `RO1 shows "${await ro1(e).inputValue()}"`);
    await shot(page, '4.3', r);
  });
  await step('4.4', async (r) => { await closeAndLogoff(page); r.notes.push('Close Campaign Manager, log off (U01)'); });
  await step('4.5', async (r) => { await ssmsShot('4.5', IQ(ITM1), r); const q = dbItem(ITM1); chk(r, q.length === 1 && q[0][0] === VAL1, '[SQL] RO1 = VAL1', `SQL ${JSON.stringify(q)}`); });
  await step('4.6', async (r) => { await ssmsShot('4.6', XQ(ITM1, ' order by ChangeDateTime desc'), r); const q = xItems(ITM1, true); r.notes.push('[SQL] ' + JSON.stringify(q.slice(0, 3))); chk(r, q[0]?.[1] === VAL1, 'latest change record RO1 = VAL1', 'latest differs'); });

  console.log('SUMMARY ' + results.map((x) => `${x.id}:${x.ok ? 'OK' : 'CHECK'}`).join(' '));
  await browser.close();
});
