// Official validation run of formal script FD_BasicFunctions-1.1 (FDM.190606.F.1.x-F.4.1 + FDM.20261116.F.1.1-F.1.3) on VAL703, 2026-12-03 (copy of tests/DryRuns/FD_BasicFunctions-1.1_DryRun.spec.ts; run with ROBAR_BASE_URL=http://vmsrvval703/innovatum/WebMenu/ ROBAR_DB_NAME=ROBARVAL703).
// Aliases: U01 CLROAll01, U02 CLRONoFdMaint01, U03 CLRONoWebFd01, U04 CLRONoLtFD01, LT1 CLROLtP2, LT2 CLROLtFD,
//   FD1 = u1 caption "User Defined 1" (sample "Item User Defined 1"), FD2 = u2 "User Defined 2", FD3 = PackageCode "Package Code", FD4 = ItemNumberA "Sterile Method",
//   FD5 = ItemNumber "Item Number", FD6 = VersionNumber "Version Number", FD7 = LabelType "Label Type" (all Items rows of CLROLtFD).
// HEADED=1: headed Chromium + window-scoped OS capture (address bar visible), else headless page screenshots (diagnostic).
// DR_ONLY=1.4,1.5 runs single substeps (it logs in / opens the page on demand). SQL substeps are read-only checks for the tester's information.
import { test, chromium } from '@playwright/test';
import { CLROAll01, CLROLtFD, CLROLtP2, CLRONoFdMaint01, CLRONoLtFD01, CLRONoWebFd01 } from '../support/fixtures';
import type { Frame, Page, Locator } from '@playwright/test';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { loginAs, openMenuItem, findFrame, PASSWORD } from '../support/robar';
import { sql } from '../DITs/Informal/informal-support';

const U01 = CLROAll01, U02 = CLRONoFdMaint01, U03 = CLRONoWebFd01, U04 = CLRONoLtFD01;
const LT1 = CLROLtP2, LT2 = CLROLtFD;
const FD1 = 'User Defined 1', FD1_SAMPLE = 'Item User Defined 1', FD1_NEW = 'User Defined 1 DR', FD1_SAMPLE_NEW = 'Item User Defined 1 DR';
const FD2 = 'User Defined 2', FD3 = 'Package Code', FD4 = 'Sterile Method', FD5 = 'Item Number', FD6 = 'Version Number', FD7 = 'Label Type';
const C1 = 'Caption', O1 = 'Contains', V1 = 'User Defined 1', C2 = 'Sharename', O2 = 'Exactly Matches', V2 = 'I_Pkg';
const HEADED = process.env.HEADED === '1';
const RUN = 'C:/Users/Mason/ROBAR_Tests/runs/FD_BasicFunctions-1.1_VAL703_2026-12-03';
const SHOTS = path.join(RUN, HEADED ? 'shots' : 'shots_headless');
const SHOT_PS = 'C:/Users/Mason/.claude/skills/formal-test-script-execution/scripts/shot-window.ps1';
fs.mkdirSync(SHOTS, { recursive: true });
test.use({ actionTimeout: 20_000 });

type Res = { id: string; ok: boolean; notes: string[]; shots: string[] };
const results: Res[] = [];
let pid = 0;
let page: Page;
let user = '';
let f: Frame;

async function shot(label: string, r: Res): Promise<void> {
  const file = path.join(SHOTS, `${label}.png`);
  if (HEADED) {
    // SSMS keeps the foreground after a SQL capture: bring the browser back with a real click before the OS capture
    execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'C:/Users/Mason/ROBAR_Tests/scripts/front_window.ps1', '-ProcessId', String(pid)], { stdio: 'pipe' });
    execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SHOT_PS, '-ProcessId', String(pid), '-Path', file]);
    if (fs.statSync(file).size < 38_000) throw new Error('capture looks black (screen locked or off?): ' + label);
  } else await page.screenshot({ path: file });
  r.shots.push(label);
}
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
const wait = (ms: number) => page.waitForTimeout(ms);
/** SQL substeps: runs the (read-only) select in the SSMS window the tester opened (HEADED only) and captures that window. Columns are narrowed so the checked values are visible. */
const SSMS_PS = 'C:/Users/Mason/ROBAR_Tests/scripts/ssms_query.ps1';
async function ssmsShot(label: string, query: string, r: Res): Promise<void> {
  if (!HEADED) return;
  const ssms = parseInt(execFileSync('powershell', ['-NoProfile', '-Command', "(Get-Process Ssms | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1).Id"]).toString().trim(), 10);
  if (!ssms) throw new Error('SSMS window not found');
  const qf = path.join(RUN, 'sql_' + label + '.sql');
  fs.writeFileSync(qf, query);
  const re = new RegExp('^' + label.replace('.', '\\.') + '[a-z]?\\.png$');
  for (const x of fs.readdirSync(SHOTS)) if (re.test(x)) fs.unlinkSync(path.join(SHOTS, x));
  // pages that only carry Id / rowguid / X_rowguid are not captured (Mason, 2026-12-03): page only up to the last column that is none of those
  const tbl = /\bfrom\s+(\w+)/i.exec(query)?.[1] ?? '';
  const cols = sql(`select COLUMN_NAME from INFORMATION_SCHEMA.COLUMNS where TABLE_NAME='${tbl}' order by ORDINAL_POSITION`).map((x) => String(x[0]));
  let lastRel = cols.length - 1;
  while (lastRel >= 0 && /^(id|rowguid|x_rowguid)$/i.test(cols[lastRel])) lastRel--;
  let out = '';
  try { out = execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SSMS_PS, '-ProcessId', String(ssms), '-QueryFile', qf, '-Path', path.join(SHOTS, label), '-Paged', '-WaitSec', '6', '-LastRelevantColumn', String(cols.length ? lastRel : -1), '-ExpectDb', process.env.ROBAR_DB_NAME ?? ''], { stdio: 'pipe' }).toString(); }
  catch (e) { throw new Error('SSMS capture failed: ' + String((e as { stderr?: Buffer }).stderr ?? e).replace(/\s+/g, ' ').slice(0, 300)); }
  const files = fs.readdirSync(SHOTS).filter((x) => re.test(x)).sort();
  if (!files.length) throw new Error('no SSMS capture files for ' + label + ': ' + out.slice(0, 200));
  for (const x of files) if (fs.statSync(path.join(SHOTS, x)).size < 38_000) throw new Error('SSMS capture looks black: ' + x);
  r.notes.push('[SSMS] ' + files.join(','));
  for (const x of files) r.shots.push(x.replace(/\.png$/, ''));
}
const FDQ = "select * from FieldDefs";   // literal script queries (every column; the result is paged right in ssmsShot)
const XFDQ = "select * from X_FieldDefs";

// ---------- SQL (read-only) ----------
const fdRow = (field: string) => sql(`select CurrentCaption, isnull(SampleData,''), isnull(IsDropDown,0), isnull(DropDownLanguage,''), ReadOnly from FieldDefs where LabelType='${LT2}' and FileForm='items' and FieldName='${field}'`)[0] ?? [];
const xRows = (field: string) => sql(`select top 3 convert(varchar(23), ChangeDateTime, 121), CurrentCaption, isnull(SampleData,''), ReadOnly from X_FieldDefs where LabelType='${LT2}' and FileForm='items' and FieldName='${field}' order by ChangeDateTime desc`);

// ---------- session helpers ----------
async function login(u: string): Promise<void> {
  await page.context().clearCookies();
  await page.goto('about:blank');
  await loginAs(page, u, PASSWORD);
  user = u;
}
/** Scrolls the Main Menu's scroll container to its end so the last section (Settings) is fully in view for the screenshot. */
async function scrollMenuToEnd(): Promise<void> {
  await page.evaluate(() => {
    let e: Element | null = document.querySelector('button.menuIcon');
    while (e) { if (e.scrollHeight > e.clientHeight + 5 && getComputedStyle(e).overflowY !== 'visible') { e.scrollTop = e.scrollHeight; } e = e.parentElement; }
    window.scrollTo(0, document.body.scrollHeight);
  });
  await wait(800);
}
async function logoff(): Promise<void> {
  await page.locator('li.ui-tabs-tab:has-text("Field Defs Management") .ui-icon-close').click().catch(() => {});
  await wait(1200);
  await page.locator('#logout').click();
  await page.locator('.userID').waitFor({ timeout: 30_000 });
  user = '';
}
/** Opens Field Definitions Management (closing an open tab first = "navigate back"). Setup-only tidy-ups (criteria, limit) are not evidence. */
async function openFD(opts: { tidy?: boolean } = {}): Promise<void> {
  await page.locator('li.ui-tabs-tab:has-text("Field Defs Management") .ui-icon-close').click({ timeout: 2000 }).catch(() => {});
  await page.locator('li.ui-tabs-tab:has-text("Main Menu")').click({ timeout: 3000 }).catch(() => {});
  await openMenuItem(page, 'Field Defs Management');
  f = await findFrame(page, 'FieldDefs');
  await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
  await wait(2500);
  if (opts.tidy !== false) {
    await removeCriteria();
    await f.locator('#txtResultLimit').evaluate((el) => { const i = el as HTMLInputElement; i.value = '1000'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
    await resetColumns();
  }
}
/** The Advanced Options column choice is remembered per user (Sample Data / Read Only stay selected after a run): put the Selected Fields list back to its default (setup, not a script step). */
async function resetColumns(): Promise<void> {
  const def = ['Label Type', 'File/Form', 'Caption', 'Default Caption', 'Sharename'];
  const extra = (await optTexts(f.locator('#selectedLimitColumns'))).filter((c) => !def.includes(c));
  if (!extra.length) return;
  const wasOpen = await f.locator('#availableLimitColumns').isVisible();
  await openAdvanced();
  await f.locator('#selectedLimitColumns').selectOption(extra.map((label) => ({ label })));
  await f.locator('#btSelToAvl').click();
  await wait(500);
  if (!wasOpen) { await f.getByText('Advanced Options').first().click(); await wait(600); }
}
/** Makes sure `u` is logged in with Field Definitions Management open (lets single substeps run on their own with DR_ONLY). */
async function need(u: string, opts: { reopen?: boolean } = {}): Promise<void> {
  if (user !== u) { if (user) await logoff(); await login(u); await openFD(); return; }
  if (opts.reopen || !f || f.isDetached()) await openFD();
}
async function removeCriteria(): Promise<void> {
  while ((await f.locator('.criteriaFilter-Filter').count()) > 0) {
    await f.locator('.criteriaFilter-Filter span:has-text("Remove"), .criteriaFilter-Filter a:has-text("Remove")').last().click({ timeout: 5000 });
    await wait(400);
  }
}
async function pickLt(lt: string): Promise<void> { await f.locator('#ddlLabelTypes').selectOption({ label: lt }); await wait(1500); }
async function setRow0(col: string, op: string, val: string): Promise<void> {
  if ((await f.locator('select[name="dvFilters[0].Column"]').count()) === 0) { await f.locator('.criteriaFilter-AddButton span:not(.ui-icon)').click(); await wait(500); }
  await f.locator('select[name="dvFilters[0].Column"]').selectOption({ label: col });
  await f.locator('select[name="dvFilters[0].Operator"]').selectOption({ label: op });
  await setValue(0, val);
}
/** The Value editor follows the column / operator: a text box (Contains ...) or a drop-down of the existing values (Exactly Matches). */
async function setValue(i: number, val: string): Promise<void> {
  await wait(500);
  if ((await f.locator(`input[name="dvFilters[${i}].Value"]`).count()) > 0) await f.locator(`input[name="dvFilters[${i}].Value"]`).fill(val);
  else await f.locator(`select[name="dvFilters[${i}].Value"]`).selectOption({ label: val });
}
async function retrieve(expectRows = true): Promise<void> {
  await f.click('#btnRetrieveData');
  await wait(2500);
  if (expectRows) await f.locator('tr.jqgrow').first().waitFor({ timeout: 15_000 });
}
async function queryCaption(caption: string): Promise<void> { await setRow0('Caption', 'Exactly Matches', caption); await retrieve(); }
const itemsRow = (caption: string): Locator => f.locator(`tr.jqgrow:has(td[aria-describedby$="FileForm"]:text-is("items")):has(td[aria-describedby$="CurrentCaption"]:text-is("${caption}"))`);
async function selectRow(caption: string): Promise<void> {
  const row = itemsRow(caption).first();
  await row.waitFor({ timeout: 10_000 });
  await row.click();
  await wait(500);
}
async function cell(caption: string, col: string): Promise<string> { return ((await itemsRow(caption).first().locator(`td[aria-describedby$="${col}"]`).innerText()) ?? '').trim(); }
async function openEdit(caption: string): Promise<Locator> {
  await selectRow(caption);
  await f.click('#edit_grdJqGrid');
  const d = f.locator('.ui-jqdialog:visible').last();
  await d.waitFor({ timeout: 10_000 });
  await wait(800);
  return d;
}
async function submitDialog(): Promise<void> { await f.click('#sData'); await wait(1800); }
async function cancelDialog(): Promise<void> { await f.click('#cData'); await wait(700); }
/** A native <select> list is not captured by the OS screenshot: show it as an expanded list box (selected option kept), run `body`, put it back. */
async function expanded<T>(sel: Locator, body: () => Promise<T>, max = 16): Promise<T> {
  const n = await sel.locator('option').count();
  await sel.evaluate((e, size) => { (e as HTMLSelectElement).setAttribute('size', String(size)); (e as HTMLElement).style.position = 'relative'; (e as HTMLElement).style.zIndex = '99999'; }, Math.min(n, max));
  await wait(400);
  try { return await body(); } finally { await sel.evaluate((e) => { e.removeAttribute('size'); (e as HTMLElement).style.position = ''; (e as HTMLElement).style.zIndex = ''; }); }
}
const optTexts = async (sel: Locator) => (await sel.locator('option').allInnerTexts()).map((t) => t.trim());
async function openAdvanced(): Promise<void> {
  if (!(await f.locator('#availableLimitColumns').isVisible())) { await f.getByText('Advanced Options').first().click(); await wait(800); }
}
async function selected(): Promise<string[]> { return optTexts(f.locator('#selectedLimitColumns')); }
async function addColumn(name: string): Promise<void> {
  await openAdvanced();
  if ((await selected()).includes(name)) return;
  await f.locator('#availableLimitColumns').selectOption({ label: name });
  await f.locator('#btAvlToSel').click();
  await wait(500);
}
async function actionsMenu(): Promise<{ text: string; cls: string; disabled: boolean }[]> {
  await f.locator('#drpMainActions').click();
  await wait(600);
  return f.locator('ul:visible li').evaluateAll((l) => l.filter((x) => (x as HTMLElement).offsetWidth > 0).map((x) => {
    const el = x as HTMLElement; const a = el.querySelector('a') as HTMLElement | null; const cs = getComputedStyle(a ?? el);
    return { text: (el.textContent ?? '').trim().split('document')[0].trim(), cls: el.className + '|' + (a?.className ?? ''), disabled: /disabled/i.test(el.className + (a?.className ?? '')) || el.getAttribute('aria-disabled') === 'true' || cs.pointerEvents === 'none' || parseFloat(cs.opacity) < 0.7 };
  }));
}
const closeMenu = async () => { await f.locator('#drpMainActions').click().catch(() => {}); await wait(300); };

test('FD_BasicFunctions-1.1 dry run', async () => {
  test.setTimeout(3_000_000);
  const browser = HEADED
    ? await chromium.launch({ headless: false, args: ['--window-position=0,0', '--window-size=1500,1000'] })
    : await chromium.launch({ headless: true });
  const ctxB = await browser.newContext(HEADED ? { viewport: null } : { viewport: { width: 1400, height: 950 } });
  page = await ctxB.newPage();
  if (HEADED) {
    await wait(2500);
    pid = parseInt(execFileSync('powershell', ['-NoProfile', '-Command', "(Get-Process | Where-Object { $_.Path -like '*ms-playwright*' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1).Id"]).toString().trim(), 10);
    if (!pid) throw new Error('browser window pid not found');
  }
  const names = ['u1', 'u2', 'PackageCode', 'ItemNumberA', 'ItemNumber', 'VersionNumber', 'LabelType'];
  console.log('state', JSON.stringify(Object.fromEntries(names.map((n) => [n, fdRow(n)]))));

  // ---------------- Scenario 1
  await step('1.1', async (r) => {
    await login(U03);
    const tiles = (await page.locator('button.menuIcon').allInnerTexts()).map((t) => t.trim());
    chk(r, !tiles.includes('Field Defs Management'), 'Field Defs Management not displayed', 'tile is displayed for U03');
    await scrollMenuToEnd(); // the Settings row (where the tile would sit) is below the fold of the headed window
    await shot('1.1', r);
  });
  await step('1.2', async (r) => { await page.locator('#logout').click(); await page.locator('.userID').waitFor({ timeout: 30_000 }); user = ''; r.notes.push('U03 logged off'); });
  await step('1.3', async (r) => {
    await login(U02);
    const tiles = (await page.locator('button.menuIcon').allInnerTexts()).map((t) => t.trim());
    chk(r, tiles.includes('Field Defs Management'), 'Field Defs Management displayed', 'tile missing for U02');
    await scrollMenuToEnd();
    await shot('1.3', r);
  });
  await step('1.4', async (r) => {
    await need(U02);
    await openFD({ tidy: false });
    chk(r, await f.locator('#ddlLabelTypes').isVisible(), 'Label Type drop-down', 'no Label Type drop-down');
    chk(r, await f.locator('#drpMainActions').isVisible(), 'Actions drop-down', 'no Actions drop-down');
    chk(r, (await f.locator('.criteriaFilter-AddButton').count()) > 0, '+ Add Filter', 'no + Add Filter');
    chk(r, (await f.getByText('Advanced Options').count()) > 0, 'Advanced Options', 'no Advanced Options');
    chk(r, await f.locator('#btnRetrieveData').isVisible(), 'Retrieve Data', 'no Retrieve Data');
    chk(r, await f.locator('#btnReset').isVisible(), 'Reset', 'no Reset');
    await shot('1.4', r);
  });
  await step('1.5', async (r) => {
    await need(U02);
    await removeCriteria();
    await pickLt(LT2);
    await retrieve();
    const heads = (await f.locator('.ui-jqgrid-htable th').allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    r.notes.push('columns ' + heads.join('/'));
    chk(r, ['Label Type', 'File/Form', 'Sharename', 'Default Caption', 'Caption'].every((c) => heads.includes(c)), 'grid columns', 'columns differ');
    const pager = await f.locator('.ui-paging-info').innerText();
    chk(r, /View\s+1\s*-\s*10 of \d+/.test(pager), 'page view ' + pager, 'page view ' + pager);
    chk(r, (await f.locator('input.ui-pg-input').count()) > 0, 'page counter', 'no page counter');
    chk(r, !(await f.locator('#edit_grdJqGrid').evaluate((e) => !e.classList.contains('ui-state-disabled'))), 'pencil disabled', 'pencil enabled');
    await shot('1.5', r);
  });
  await step('1.6', async (r) => {
    await need(U02);
    const sel = f.locator('select.ui-pg-selbox');
    const o = await sel.locator('option').evaluateAll((os) => os.map((x) => (x as HTMLOptionElement).value + ((x as HTMLOptionElement).selected ? '*' : '')));
    chk(r, JSON.stringify(o) === '["10*","20","30"]', 'values 10, 20, 30 with 10 default', 'values ' + JSON.stringify(o));
  });
  await step('1.7', async (r) => {
    await need(U02);
    const items = await actionsMenu();
    r.notes.push('actions ' + JSON.stringify(items));
    chk(r, items.length === 2 && items[0].text === 'Create New Field Definitions' && items[1].text === 'Item Screen Layout', 'two actions listed', 'actions ' + JSON.stringify(items));
    chk(r, items.every((i) => i.disabled), 'both disabled', 'NOT disabled for U02 (see notes)');
    await shot('1.7', r);
    await closeMenu();
  });
  await step('1.8', async (r) => {
    await need(U02);
    await f.locator('tr.jqgrow').first().dblclick();
    await wait(2000);
    const msg = (await f.locator('.ui-dialog:visible, [role=dialog]:visible').allInnerTexts()).join(' ').replace(/\s+/g, ' ');
    chk(r, /User not authorized for this task 'FD_Maintain_FieldDefs'/.test(msg), 'error dialogue: ' + msg.trim(), 'dialogue text: ' + msg);
    await shot('1.8', r);
    await f.locator('.ui-dialog:visible button:has-text("OK")').first().click().catch(() => {});
    await wait(600);
  });
  await step('1.9', async (r) => {
    await need(U02);
    await f.locator('tr.jqgrow').first().click();
    await wait(500);
    const dis = await f.locator('#edit_grdJqGrid').evaluate((e) => e.classList.contains('ui-state-disabled'));
    await f.locator('#edit_grdJqGrid').click({ force: true, timeout: 3000 }).catch(() => {});
    await wait(800);
    chk(r, dis, 'pencil disabled', 'pencil enabled');
    chk(r, (await f.locator('.ui-jqdialog:visible').count()) === 0, 'no dialogue after clicking the pencil', 'a dialogue opened');
    await shot('1.9', r);
  });
  await step('1.10', async (r) => { await logoff(); r.notes.push('U02 logged off'); });

  // ---------------- Scenario 2
  await step('2.1', async (r) => {
    await login(U01);
    await openFD();
    chk(r, (await f.locator('#ddlLabelTypes').isVisible()) && (await f.locator('#drpMainActions').isVisible()) && (await f.locator('#btnRetrieveData').isVisible()) && (await f.locator('#btnReset').isVisible()), 'page layout as expected', 'layout differs');
    await shot('2.1', r);
  });
  await step('2.2', async (r) => {
    await need(U01);
    const items = await actionsMenu();
    r.notes.push('actions ' + JSON.stringify(items));
    chk(r, items.length === 2 && items.every((i) => !i.disabled), 'both enabled', 'disabled: ' + JSON.stringify(items));
    await shot('2.2', r);
    await closeMenu();
  });
  await step('2.3', async (r) => {
    await need(U01);
    await openAdvanced();
    const av = await optTexts(f.locator('#availableLimitColumns'));
    const se = await selected();
    r.notes.push('available ' + av.join('/') + ' | selected ' + se.join('/'));
    chk(r, JSON.stringify(se) === JSON.stringify(['Label Type', 'File/Form', 'Caption', 'Default Caption', 'Sharename']), 'selected list = default', 'selected ' + se.join('/'));
    // the Available Fields list box shows ~7 of its 12 entries: one shot with the list at the top (2.3a), one scrolled to the end (2.3b)
    const avl = f.locator('#availableLimitColumns');
    await avl.evaluate((el) => { (el as HTMLSelectElement).scrollTop = 0; });
    await wait(400);
    await shot('2.3a', r);
    await avl.evaluate((el) => { (el as HTMLSelectElement).scrollTop = (el as HTMLSelectElement).scrollHeight; });
    await wait(400);
    await shot('2.3b', r);
  });
  await step('2.4', async (r) => {
    await need(U01); await openAdvanced();
    await f.locator('#selectedLimitColumns').selectOption([{ label: 'Label Type' }, { label: 'File/Form' }, { label: 'Sharename' }, { label: 'Default Caption' }, { label: 'Caption' }]);
    await f.locator('#btSelToAvl').click();
    await wait(600);
    const se = await selected();
    chk(r, se.length === 5, 'fields cannot be removed: ' + se.join('/'), 'selected after << : ' + se.join('/'));
  });
  await step('2.5', async (r) => {
    await need(U01);
    await addColumn('Sample Data');
    await pickLt(LT2);
    await retrieve();
    const heads = (await f.locator('.ui-jqgrid-htable th').allInnerTexts()).map((t) => t.trim());
    chk(r, (await selected()).includes('Sample Data') && heads.includes('Sample Data'), 'Sample Data in Selected Fields and in the grid', 'Sample Data missing; grid ' + heads.join('/'));
    await shot('2.5', r);
  });
  await step('2.6', async (r) => {
    await need(U01);
    const o = await optTexts(f.locator('#ddlLabelTypes'));
    chk(r, !o.includes(LT1), `${LT1} not in the Label Type list`, `${LT1} is listed`);
    await expanded(f.locator('#ddlLabelTypes'), () => shot('2.6', r));
  });
  await step('2.7', async (r) => {
    await need(U01);
    await pickLt(LT2);
    await removeCriteria();
    await retrieve();
    const rows = await f.locator('tr.jqgrow').allInnerTexts();
    chk(r, rows.length > 0 && rows.every((x) => x.includes(LT2)), `${rows.length} rows, all ${LT2}`, 'rows of another label type');
    await shot('2.7', r);
  });
  await step('2.8', async (r) => {
    await need(U01);
    if ((await f.locator('select[name="dvFilters[0].Column"]').count()) === 0) { await f.locator('.criteriaFilter-AddButton span:not(.ui-icon)').click(); await wait(500); }
    const o = await optTexts(f.locator('select[name="dvFilters[0].Column"]'));
    chk(r, JSON.stringify(o) === JSON.stringify(['Caption', 'Column Name', 'Default Caption', 'File/Form', 'Sharename', 'Tab Name']), 'columns ' + o.join(', '), 'columns ' + o.join(', '));
    await expanded(f.locator('select[name="dvFilters[0].Column"]'), () => shot('2.8', r));
  });
  await step('2.9', async (r) => {
    await need(U01);
    await setRow0('Caption', 'Contains', 'zzz_no_such_caption');
    await retrieve(false);
    const txt = (await f.locator('body').innerText()).replace(/\s+/g, ' ');
    chk(r, (await f.locator('tr.jqgrow').count()) === 0 && /No records to view/i.test(txt), 'empty grid, "No records to view"', 'rows ' + (await f.locator('tr.jqgrow').count()) + ' / message missing');
    await shot('2.9', r);
  });
  await step('2.10', async (r) => {
    await need(U01);
    await setRow0(C1, O1, V1);
    await retrieve();
    const n = await f.locator('tr.jqgrow').count();
    r.notes.push(`C1 ${C1} / O1 ${O1} / V1 ${V1}: ${n} rows on page 1, pager ${await f.locator('.ui-paging-info').innerText()}`);
    chk(r, n > 0 && (await f.locator('tr.jqgrow td[aria-describedby$="CurrentCaption"]').allInnerTexts()).every((t) => t.includes(V1)), 'only captions containing ' + V1, 'unexpected rows');
    await shot('2.10', r);
  });
  await step('2.11', async (r) => {
    await need(U01);
    await f.locator('.criteriaFilter-AddButton span:not(.ui-icon)').click();
    await wait(600);
    await f.locator('select[name="dvFilters[0].AndOr"]').selectOption({ label: 'Or' });
    await f.locator('select[name="dvFilters[1].Column"]').selectOption({ label: C2 });
    await f.locator('select[name="dvFilters[1].Operator"]').selectOption({ label: O2 });
    await setValue(1, V2);
    await retrieve();
    const caps = await f.locator('tr.jqgrow td[aria-describedby$="CurrentCaption"]').allInnerTexts();
    r.notes.push(`C2 ${C2} / O2 ${O2} / V2 ${V2}: captions ${caps.map((c) => c.trim()).join(' | ')}`);
    chk(r, caps.some((c) => c.includes('Package Code')) && caps.some((c) => c.includes(V1)), 'results of both criteria (Or)', 'results ' + caps.join('|'));
    await shot('2.11', r);
  });
  await step('2.12', async (r) => {
    await need(U01);
    await f.locator('.criteriaFilter-Filter span:has-text("Remove"), .criteriaFilter-Filter a:has-text("Remove")').last().click();
    await wait(500);
    await queryCaption(FD1);
    chk(r, (await itemsRow(FD1).count()) === 1, 'FD1 displayed', 'FD1 row count ' + (await itemsRow(FD1).count()) + ' rows: ' + JSON.stringify(await f.locator('tr.jqgrow').allInnerTexts()));
    await shot('2.12', r);
  });
  await step('2.13', async (r) => {
    await need(U01);
    await selectRow(FD1);
    await f.click('#edit_grdJqGrid');
    await f.locator('.ui-jqdialog:visible').last().waitFor();
    await wait(800);
    chk(r, (await f.locator('.ui-jqdialog:visible #CurrentCaption').count()) === 1, 'Edit Record dialogue displayed', 'no dialogue');
    await shot('2.13', r);
  });
  await step('2.14', async (r) => {
    await need(U01);
    await cancelDialog();
    await itemsRow(FD1).first().dblclick();
    const d = f.locator('.ui-jqdialog:visible').last();
    await d.waitFor({ timeout: 10_000 });
    await wait(800);
    const ids = ['CurrentCaption', 'ReplacementString', 'SampleData', 'IsDropDown', 'ReadOnly', 'DropDownLanguage', 'Validate', 'Translate'];
    for (const i of ids) chk(r, (await d.locator('#' + i).count()) === 1, '#' + i, 'missing #' + i);
    chk(r, (await d.locator('#sData').count()) === 1 && (await d.locator('#cData').count()) === 1, 'Submit and Cancel', 'buttons missing');
    r.notes.push('dialog text: ' + (await d.innerText()).replace(/\s+/g, ' ').slice(0, 300));
    await shot('2.14', r);
  });
  await step('2.15', async (r) => {
    await need(U01);
    const d = f.locator('.ui-jqdialog:visible').last();
    await d.locator('#IsDropDown').check();
    await wait(600);
    const o = await optTexts(d.locator('#DropDownLanguage'));
    const sortedOk = JSON.stringify(o.slice(1)) === JSON.stringify([...o.slice(1)].sort((a, b) => a.localeCompare(b)));
    chk(r, o[0] === '' && sortedOk, `blank default, ${o.length - 1} languages alphabetical`, `list ${o.slice(0, 5).join(',')}... sorted=${sortedOk}`);
    await expanded(d.locator('#DropDownLanguage'), () => shot('2.15', r), 9);
  });
  await step('2.16', async (r) => {
    await need(U01);
    const d = f.locator('.ui-jqdialog:visible').last();
    await d.locator('#IsDropDown').uncheck();
    await d.locator('#CurrentCaption').fill(FD1_NEW);
    await d.locator('#SampleData').fill(FD1_SAMPLE_NEW);
    await shot('2.16', r);
  });
  await step('2.17', async (r) => {
    await need(U01);
    await submitDialog();
    chk(r, (await f.locator('.ui-jqdialog:visible').count()) === 0, 'dialogue closed', 'dialogue still open: ' + (await f.locator('.ui-jqdialog:visible').allInnerTexts()).join(' '));
    // reworded script: "query for CAP1" (the new caption entered in 2.16)
    await queryCaption(FD1_NEW);
    const caps = await f.locator('tr.jqgrow td[aria-describedby$="CurrentCaption"]').allInnerTexts();
    chk(r, caps.some((c) => c.trim() === FD1_NEW), 'grid shows ' + FD1_NEW, 'grid shows ' + caps.join('|'));
    await shot('2.17', r);
  });
  await step('2.18', async (r) => { await logoff(); r.notes.push('U01 logged off'); });

  // ---------------- Scenario 3
  await step('3.1', async (r) => { await login(U04); await openFD(); chk(r, await f.locator('#ddlLabelTypes').isVisible(), 'FD page displayed', 'FD page missing'); });
  await step('3.2', async (r) => {
    await need(U04);
    const o = await optTexts(f.locator('#ddlLabelTypes'));
    chk(r, !o.includes(LT2), `${LT2} not in the Label Type list`, `${LT2} is listed`);
    r.notes.push('list ' + o.join(', '));
    await expanded(f.locator('#ddlLabelTypes'), () => shot('3.2', r));
  });
  await step('3.3', async (r) => {
    await need(U04);
    await f.locator('#drpMainActions').click(); await wait(500);
    await f.locator('#actNewFd').click({ force: true }); await wait(2000);
    chk(r, await f.locator('#newFieldDefsDialog').isVisible(), 'Create New Field Definitions dialogue displayed', 'dialogue missing');
  });
  await step('3.4', async (r) => {
    await need(U04);
    const o = await optTexts(f.locator('#ddlNonFdsLabelTypes'));
    chk(r, !o.includes(LT2), `${LT2} not in "Create Field Definitions for"`, `${LT2} is listed`);
    await expanded(f.locator('#ddlNonFdsLabelTypes'), () => shot('3.4', r));
  });
  await step('3.5', async (r) => {
    await need(U04);
    const o = await optTexts(f.locator('#ddlOrigLabelTypes'));
    chk(r, !o.includes(LT2), `${LT2} not in "Use Field Definitions from"`, `${LT2} is listed`);
    await expanded(f.locator('#ddlOrigLabelTypes'), () => shot('3.5', r));
  });
  await step('3.6', async (r) => {
    await need(U04);
    await f.locator('#btnCancelNewFds').click(); await wait(800);
    await f.locator('#drpMainActions').click(); await wait(500);
    await f.locator('#actItemScreen').click({ force: true }); await wait(3000);
    f = await findFrame(page, 'ItemScreenLayout');
    chk(r, (await f.locator('#ddlLabelTypes').count()) === 1, 'Item Screen Layout displayed', 'page missing');
  });
  await step('3.7', async (r) => {
    await need(U04);
    const o = await optTexts(f.locator('#ddlLabelTypes'));
    chk(r, !o.includes(LT2), `${LT2} not in the Label Type list`, `${LT2} is listed`);
    await expanded(f.locator('#ddlLabelTypes'), () => shot('3.7', r));
  });
  await step('3.8', async (r) => {
    await page.locator('li.ui-tabs-tab:has-text("Field Defs Management") .ui-icon-close').click().catch(() => {});
    await wait(1200);
    await page.locator('#logout').click(); await page.locator('.userID').waitFor({ timeout: 30_000 }); user = ''; r.notes.push('U04 logged off');
  });

  // ---------------- Scenario 4 (SQL, read-only, for the tester's information)
  await step('4.1', async (r) => { const q = fdRow('u1'); r.notes.push('[SQL] FieldDefs u1 ' + JSON.stringify(q)); await ssmsShot('4.1', `${FDQ} where LabelType = '${LT2}' and CurrentCaption = '${FD1_NEW}'`, r); chk(r, q[0] === FD1_NEW && q[1] === FD1_SAMPLE_NEW, 'CurrentCaption and SampleData match 2.17', 'differs'); });
  await step('4.2', async (r) => { const q = xRows('u1'); r.notes.push('[SQL] X_FieldDefs u1 ' + JSON.stringify(q)); await ssmsShot('4.2', `${XFDQ} where LabelType = '${LT2}' and CurrentCaption = '${FD1_NEW}'`, r); chk(r, q[0]?.[1] === FD1_NEW && q[0]?.[2] === FD1_SAMPLE_NEW, 'latest audit record matches 2.17', 'differs'); });
  await step('4.3', async (r) => { r.notes.push('no browser action'); });

  // ---------------- Scenario 5
  const roToggle = async (r: Res, caption: string, to: boolean, id: string, opts: { shot: boolean } = { shot: true }): Promise<void> => {
    const d = await openEdit(caption);
    const ro = d.locator('#ReadOnly');
    chk(r, await ro.isEnabled(), 'Read Only enabled', 'Read Only disabled');
    if (to) await ro.check(); else await ro.uncheck();
    await submitDialog();
    chk(r, (await f.locator('.ui-jqdialog:visible').count()) === 0, 'dialogue closed', 'dialogue open: ' + (await f.locator('.ui-jqdialog:visible').allInnerTexts()).join(' '));
    await retrieve();
    const v = await cell(caption, 'ReadOnly');
    chk(r, v === (to ? 'Yes' : 'No'), `Read Only = ${v}`, `Read Only = ${v}`);
    if (opts.shot) await shot(id, r);
  };
  await step('5.1', async (r) => { await login(U01); await openFD(); chk(r, await f.locator('#ddlLabelTypes').isVisible(), 'FD page displayed', 'missing'); });
  await step('5.2', async (r) => {
    await need(U01);
    await pickLt(LT2);
    await addColumn('Read Only');
    await queryCaption(FD2);
    const heads = (await f.locator('.ui-jqgrid-htable th').allInnerTexts()).map((t) => t.trim());
    chk(r, heads.includes('Read Only'), 'Read Only column in the grid', 'column missing');
    chk(r, (await cell(FD2, 'ReadOnly')) === 'No', 'FD2 Read Only = No', 'FD2 Read Only = ' + (await cell(FD2, 'ReadOnly')));
    await shot('5.2', r);
  });
  await step('5.3', async (r) => {
    await need(U01);
    const d = await openEdit(FD2);
    chk(r, /items/i.test(await d.innerText()), 'File/Form = items', 'File/Form not items');
    chk(r, !(await d.locator('#IsDropDown').isChecked()), 'Drop Down unselected', 'Drop Down selected');
    chk(r, await d.locator('#ReadOnly').isEnabled(), 'Read Only enabled', 'Read Only disabled');
    await shot('5.3', r);
    await cancelDialog();
  });
  await step('5.4', async (r) => { await need(U01); await roToggle(r, FD2, true, '5.4'); });
  await step('5.5', async (r) => {
    await need(U01);
    const d = await openEdit(FD2);
    chk(r, await d.locator('#ReadOnly').isChecked(), 'Read Only selected', 'Read Only not selected');
    await shot('5.5', r);
    await cancelDialog();
  });
  await step('5.6', async (r) => { const q = fdRow('u2'); r.notes.push('[SQL] FieldDefs u2 ' + JSON.stringify(q)); await ssmsShot('5.6', `${FDQ} where LabelType = '${LT2}' and CurrentCaption = '${FD2}'`, r); chk(r, String(q[4]) === '1', 'ReadOnly = 1', 'ReadOnly ' + q[4]); });
  await step('5.7', async (r) => { const q = xRows('u2'); r.notes.push('[SQL] X_FieldDefs u2 ' + JSON.stringify(q)); await ssmsShot('5.7', `${XFDQ} where LabelType = '${LT2}' and CurrentCaption = '${FD2}' order by ChangeDateTime desc`, r); chk(r, String(q[0]?.[3]) === '1', 'latest audit ReadOnly = 1', 'latest ' + q[0]?.[3]); });
  await step('5.8', async (r) => { r.notes.push('no browser action'); });
  await step('5.9', async (r) => {
    await need(U01, { reopen: true });
    await pickLt(LT2);
    const sel = await selected();
    r.notes.push('after "navigate back": Selected Fields = ' + (await f.locator('#availableLimitColumns').isVisible() ? sel.join('/') : '(Advanced Options collapsed)'));
    await addColumn('Read Only'); // the column picker is not persisted across a reopen: re-add so the grid shows the value (setup, not a script step)
    await queryCaption(FD3);
    const d = await openEdit(FD3);
    chk(r, /items/i.test(await d.innerText()), 'File/Form = items', 'File/Form not items');
    chk(r, !(await d.locator('#IsDropDown').isChecked()), 'Drop Down unselected', 'Drop Down selected');
    chk(r, await d.locator('#ReadOnly').isEnabled(), 'Read Only enabled', 'Read Only disabled');
    await shot('5.9', r);
    (r as Res & { open?: boolean }).open = true;
  });
  await step('5.10', async (r) => {
    await need(U01);
    if ((await f.locator('.ui-jqdialog:visible').count()) === 0) { await openEdit(FD3); }
    const ro = f.locator('.ui-jqdialog:visible #ReadOnly');
    await ro.check();
    await submitDialog();
    await retrieve();
    chk(r, (await cell(FD3, 'ReadOnly')) === 'Yes', 'FD3 Read Only = Yes', 'FD3 Read Only = ' + (await cell(FD3, 'ReadOnly')));
    await shot('5.10', r);
  });
  await step('5.11', async (r) => {
    await need(U01);
    await queryCaption(FD4);
    const d = await openEdit(FD4);
    chk(r, await d.locator('#IsDropDown').isChecked(), 'Drop Down selected', 'Drop Down unselected');
    const lang = await d.locator('#DropDownLanguage').inputValue();
    chk(r, lang !== '', 'Drop Down Language ' + lang, 'no language selected');
    chk(r, await d.locator('#ReadOnly').isEnabled(), 'Read Only enabled', 'Read Only disabled');
    await shot('5.11', r);
  });
  await step('5.12', async (r) => {
    await need(U01);
    const ro = f.locator('.ui-jqdialog:visible #ReadOnly');
    await ro.check();
    await submitDialog();
    await retrieve();
    chk(r, (await cell(FD4, 'ReadOnly')) === 'Yes', 'FD4 Read Only = Yes', 'FD4 Read Only = ' + (await cell(FD4, 'ReadOnly')));
    await shot('5.12', r);
  });
  for (const [id, cap] of [['5.13', FD2], ['5.14', FD3], ['5.15', FD4]] as const) {
    await step(id, async (r) => { await need(U01); await queryCaption(cap); await roToggle(r, cap, false, id); });
  }
  await step('5.16', async (r) => { await logoff(); r.notes.push('U01 logged off'); });

  // ---------------- Scenario 6
  await step('6.1', async (r) => {
    await login(U01);
    await openFD();
    await pickLt(LT2);
    await addColumn('Read Only');
    await queryCaption(FD5);
    chk(r, (await f.locator('#ddlLabelTypes').isVisible()), 'FD page displayed', 'missing');
    chk(r, (await cell(FD5, 'ReadOnly')) === 'No', 'FD5 Read Only = No', 'FD5 Read Only = ' + (await cell(FD5, 'ReadOnly')));
    await shot('6.1', r);
  });
  await step('6.2', async (r) => {
    await need(U01);
    const d = await openEdit(FD5);
    chk(r, /items/i.test(await d.innerText()), 'File/Form = items', 'File/Form not items');
    chk(r, await d.locator('#ReadOnly').isEnabled(), 'Read Only enabled', 'Read Only disabled');
    await shot('6.2', r);
  });
  await step('6.3', async (r) => {
    await need(U01);
    await f.locator('.ui-jqdialog:visible #ReadOnly').check();
    await submitDialog();
    chk(r, (await f.locator('.ui-jqdialog:visible').count()) === 0, 'dialogue closed', 'dialogue open: ' + (await f.locator('.ui-jqdialog:visible').allInnerTexts()).join(' '));
    await retrieve();
    chk(r, (await cell(FD5, 'ReadOnly')) === 'Yes', 'FD5 Read Only = Yes', 'FD5 Read Only = ' + (await cell(FD5, 'ReadOnly')));
    await shot('6.3', r);
  });
  await step('6.4', async (r) => { await need(U01); await queryCaption(FD6); await roToggle(r, FD6, true, '6.4'); });
  await step('6.5', async (r) => { await need(U01); await queryCaption(FD7); await roToggle(r, FD7, true, '6.5'); });
  await step('6.6', async (r) => { const q = ['ItemNumber', 'VersionNumber', 'LabelType'].map(fdRow); r.notes.push('[SQL] ' + JSON.stringify(q)); await ssmsShot('6.6', `${FDQ} where LabelType = '${LT2}' and FileForm = 'items' and CurrentCaption in ('${FD5}', '${FD6}', '${FD7}')`, r); chk(r, q.every((x) => String(x[4]) === '1'), 'ReadOnly = 1 for each', 'ReadOnly ' + q.map((x) => x[4])); });
  await step('6.7', async (r) => { const q = ['ItemNumber', 'VersionNumber', 'LabelType'].map(xRows); r.notes.push('[SQL] ' + JSON.stringify(q.map((x) => x[0]))); await ssmsShot('6.7', `${XFDQ} where LabelType = '${LT2}' and FileForm = 'items' and CurrentCaption in ('${FD5}', '${FD6}', '${FD7}') order by ChangeDateTime desc`, r); chk(r, q.every((x) => String(x[0]?.[3]) === '1'), 'latest audit ReadOnly = 1 for each', 'latest ' + q.map((x) => x[0]?.[3])); });
  await step('6.8', async (r) => { r.notes.push('no browser action'); });
  await step('6.9', async (r) => {
    await need(U01, { reopen: true });
    await pickLt(LT2);
    await addColumn('Read Only');
    await queryCaption(FD5);
    await roToggle(r, FD5, false, '6.9');
  });
  await step('6.10', async (r) => { await need(U01); await queryCaption(FD6); await roToggle(r, FD6, false, '6.10'); });
  await step('6.11', async (r) => { await need(U01); await queryCaption(FD7); await roToggle(r, FD7, false, '6.11'); });
  await step('6.12', async (r) => { await logoff(); r.notes.push('U01 logged off'); });

  // ---------------- Restore FD1 (not part of the script)
  await step('restore-FD1', async (r) => {
    await need(U01);
    await pickLt(LT2);
    await setRow0('Sharename', 'Exactly Matches', 'I_u1');
    await retrieve();
    const d = await openEdit(FD1_NEW);
    await d.locator('#CurrentCaption').fill(FD1);
    await d.locator('#SampleData').fill(FD1_SAMPLE);
    await submitDialog();
    const q = fdRow('u1');
    chk(r, q[0] === FD1 && q[1] === FD1_SAMPLE, 'FD1 restored ' + JSON.stringify(q), 'FD1 now ' + JSON.stringify(q));
    await logoff();
  });

  console.log('SUMMARY ' + results.map((x) => `${x.id}:${x.ok ? 'OK' : 'CHECK'}`).join(' '));
  console.log('final state', JSON.stringify(Object.fromEntries(names.map((n) => [n, fdRow(n)]))));
  await browser.close();
});
