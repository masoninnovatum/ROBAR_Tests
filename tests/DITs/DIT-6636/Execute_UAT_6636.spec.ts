// Execution of UAT_6636 (DIT #6636): the Print Server now asks WMI only for the printer properties it needs instead of "SELECT * FROM Win32_Printers" (out-of-memory / slow printer list on servers
// with many printers). Mark Fredrikson (2026-11-09): purely technical, test = regression: printing must still work. So the UAT is a real Print by Lot to "Microsoft Print to PDF" (the flow of
// Browser-Printing/Print_By_Lot.spec.ts) and the print showing in Print History Inquiry. HEADED, hands off the mouse (Sentinel prompt confirmed with FlaUI, Print needs a real click).
// Evidence = OS-level desktop screenshots cropped to the browser window (address bar included). Results go to results.json; the spec reports what it observes and never fails on a product deviation.
// A real print creates the throw-away lot CLPBL<stamp> (lots can be deleted in Lot Management; print history cannot). Only Microsoft Print to PDF, Copy 1.
import { test } from '@playwright/test';
import { CLPBL, CLPBO } from '../../support/fixtures';
import type { Frame, Page } from '@playwright/test';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { login } from '../../support/robar';
import { assertPdfPrinters } from '../../support/print-by-lot';
import { readGlobalSetting } from '../../support/global-settings';
import { readParam } from '../../support/print-config';
import * as printing from '../../support/printing';
import * as bartender from '../../support/bartender';
import * as du from '../../support/dynamic-ui';

test.use({ headless: false, actionTimeout: 20_000, viewport: { width: 1400, height: 800 } });

const OUT = process.env.UAT_OUT || String.raw`C:\Users\Mason\AppData\Local\Temp\claude\7a2100a52ae82747\a480f2e1-948d-42ae-aee0-d197f8c859fc\scratchpad\uat6636_exec`;
const ITEM = process.env.UAT_ITEM || 'MI080301';
const PDF = 'Microsoft Print to PDF';
const P = 'ctl00_printContentHolder_';

const shot = async (p: Page, name: string): Promise<void> => {
  await p.bringToFront();
  await p.waitForTimeout(900);
  const w = await p.evaluate(() => ({ x: window.screenX, y: window.screenY, w: window.outerWidth, h: window.outerHeight }));
  const file = path.join(OUT, `${name}.png`);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/screenshot-desktop.ps1'), '-Path', file]);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/crop-image.ps1'), '-Path', file, '-X', String(w.x), '-Y', String(w.y), '-W', String(w.w - 12), '-H', String(w.h - 16)]);
};

test('UAT 6636 execution', async ({ page }) => {
  test.setTimeout(900_000);
  fs.mkdirSync(OUT, { recursive: true });
  const res: Record<string, { pass: boolean; observed: string }> = {};
  const rec = (n: number, pass: boolean, observed: string) => { res[String(n)] = { pass, observed }; console.log(`STEP ${n} ${pass ? 'PASS' : 'FAIL'}: ${observed}`); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(res, null, 2)); };

  await login(page);
  const setting = await readGlobalSetting(page, 'PrintEntityRequired', 'Innovatum');
  const reason = await readParam(page, 'LotNumber', 'AddLotReasonRequired').catch(() => '?');
  console.log(`PrintEntityRequired = ${setting}; LotNumber/AddLotReasonRequired = ${reason}`);
  test.skip(setting !== 'N' || reason !== 'N', `precondition not met: PrintEntityRequired=${setting} (needs N), AddLotReasonRequired=${reason} (needs N); the user flips settings`);

  const stamp = Date.now().toString().slice(-6);
  const lot = `${CLPBL}${stamp}`;
  const order = `${CLPBO}${stamp}`;
  let pid = 0;
  let f: Frame;
  const body = async () => (await f.locator('body').innerText()).replace(/\s+/g, ' ');
  const btn = (suffix: string) => f.locator(`#${P}posPrintOptions_${suffix}`);
  const next = async () => { await printing.nativeClick(f, printing.nextButtonId); await page.waitForTimeout(6000); };
  const printingFrame = async (): Promise<Frame> => {
    for (let i = 0; i < 20; i++) { const g = page.frames().filter((x) => x.url().includes('PrintScreen')).pop(); if (g) return g; await page.waitForTimeout(1000); }
    throw new Error('Print screen did not load');
  };

  // Step 1: open Print by Lot (Sentinel prompt)
  await page.locator('li.ui-tabs-tab:has-text("Main Menu")').click({ timeout: 3000 }).catch(() => {});
  await page.getByRole('button', { name: 'Print by lot', exact: true }).click();
  await page.waitForTimeout(4000);
  pid = await bartender.resolveBrowserPid(page);
  await bartender.confirmSentinelLaunchPrompt(page, pid);
  f = await printingFrame();
  await page.waitForTimeout(3000);
  const t1 = await body();
  await shot(page, 'step_01');
  rec(1, t1.includes('Lot Number:'), `Print by Lot screen open; Lot Number field shown=${t1.includes('Lot Number:')}`);

  // Step 2: new lot, item, order -> Lot panel
  await f.locator(`#${printing.lotNumberId}`).fill(lot);
  await next();
  const t2a = await body();
  await f.locator(`#${printing.itemNumberId}`).fill(ITEM);
  await f.locator(`#${printing.orderNumberId}`).fill(order);
  await shot(page, 'step_02a');
  await next();
  const t2b = await body();
  const lotPanel = t2b.includes('Override Lot') && t2b.includes(`Item: ${ITEM}`);
  await shot(page, 'step_02b');
  rec(2, t2a.includes('No lot found.') && lotPanel, `after the first Next "No lot found." shown=${t2a.includes('No lot found.')}; after the second Next the Lot panel shows lot/order/item=${lotPanel}`);

  // Step 3: label screen (poll: the screen and its printer list load after the Sentinel prompt)
  await next();
  await bartender.confirmSentinelLaunchPrompt(page, pid).catch(() => {});
  let t3 = '';
  let printers: string[] = [];
  for (let i = 0; i < 15; i++) {
    await page.waitForTimeout(2000);
    f = await printingFrame();
    t3 = await body().catch(() => '');
    printers = await btn('drpPrinters').locator('option').allInnerTexts().catch(() => []);
    if (t3.includes('Please select a label type') && printers.length) break;
  }
  const copies = await btn('txtCopies').inputValue();
  await shot(page, 'step_03');
  rec(3, t3.includes('Please select a label type') && /LCN:LCN\d+/.test(t3) && copies === '1' && printers.includes(PDF), `label screen: label type prompt shown=${t3.includes('Please select a label type')}, LCN shown=${/LCN:LCN\d+/.test(t3)}, Copy=${copies}, printers=${JSON.stringify(printers)}`);

  // Step 4: real print to the PDF printer
  await btn('drpPrinters').selectOption({ label: PDF });
  await btn('chbTestPrint').uncheck();
  await assertPdfPrinters(f);
  await btn('btnDoPrint').click(); // a REAL click: Chrome only launches the sentinel: protocol after a user activation
  let after = '';
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(2000);
    await bartender.confirmSentinelLaunchPrompt(page, pid).catch(() => {});
    f = await printingFrame();
    const text = await body().catch(() => '');
    if (/Printed PID_\w+\.prn|Timeout waiting for Sentinel|Print Failed/i.test(text)) { after = text; break; }
  }
  await shot(page, 'step_04');
  await f.locator('.ui-dialog:visible button, input[value=Ok]').filter({ hasText: /Ok/ }).first().click({ timeout: 3000 }).catch(() => {});
  const printed = after.match(/Printed (PID_\w+)\.prn to Microsoft Print to PDF/);
  rec(4, !!printed, `result text after Print: "${after.slice(-160)}"`);

  // Step 5: the print in Print History Inquiry
  const g = await du.reopenDynamicUi(page, 'Print History Inquiry');
  await du.clearCriteria(page, g);
  await du.retrieve(page, g, 'Lot', 'Exactly Matches', lot, { expectRows: false });
  await page.waitForTimeout(3500);
  const rows = await du.rows(g);
  await g.locator('.ui-jqgrid-bdiv').first().evaluate((e) => { // scroll the grid so the Printer / PrintDate / PrintStatus columns are in view
    const th = Array.from(document.querySelectorAll('.ui-jqgrid-htable th')).find((t) => (t.textContent || '').trim() === 'Printer') as HTMLElement | undefined;
    e.scrollLeft = Math.max(0, (th?.offsetLeft ?? 0) - 160);
  });
  await page.waitForTimeout(800);
  await shot(page, 'step_05');
  const row = rows[0] ?? '';
  rec(5, rows.length === 1 && row.includes(order) && row.includes(PDF) && /Printed/.test(row) && (!printed || row.includes(printed[1])), `${rows.length} row(s) for the lot; order shown=${row.includes(order)}; printer ${PDF} shown=${row.includes(PDF)}; status Printed=${/Printed/.test(row)}; print id matches=${printed ? row.includes(printed[1]) : 'n/a'}; row: ${row.slice(0, 260)}`);
});
