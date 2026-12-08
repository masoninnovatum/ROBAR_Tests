// Execution of UAT_6635 (DIT #6635): Print History Inquiry row actions (See Image, See Detail) must open the print of the row they are used on. Old code: with a v_PrintHistory that returned no ID
// column (Fisher & Paykel's customised view) every grid row got the same blank row Id, so every row's action used one record (the last row's). Fixed by the product view keeping ID and returning
// PrintWorkflowName + DynamicUI_PrintHistory_Upgrade.sql (DynamicUISetup 7.0.3.20349). HEADED (evidence = OS-level desktop screenshots cropped to the browser window, address bar included).
// Results go to results.json; the spec reports what it observes and never fails on a product deviation. READ-ONLY (item with several older prints, nothing is printed).
import { test } from '@playwright/test';
import { CLSerItm8455875 } from '../../support/fixtures';
import type { Frame, Page } from '@playwright/test';
import { execFileSync } from 'child_process';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { login } from '../../support/robar';
import * as du from '../../support/dynamic-ui';

test.use({ headless: false, actionTimeout: 20_000, viewport: { width: 1400, height: 800 } });

const OUT = process.env.UAT_OUT || String.raw`C:\Users\Mason\AppData\Local\Temp\claude\7a2100a52ae82747\a480f2e1-948d-42ae-aee0-d197f8c859fc\scratchpad\uat6635_exec`;
const ITEM = process.env.UAT_ITEM || CLSerItm8455875; // 12 prints, one lot each (CLSPL...), same label template

const shot = async (p: Page, name: string): Promise<void> => {
  await p.bringToFront();
  await p.waitForTimeout(900);
  const w = await p.evaluate(() => ({ x: window.screenX, y: window.screenY, w: window.outerWidth, h: window.outerHeight }));
  const file = path.join(OUT, `${name}.png`);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/screenshot-desktop.ps1'), '-Path', file]);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/crop-image.ps1'), '-Path', file, '-X', String(w.x), '-Y', String(w.y), '-W', String(w.w - 12), '-H', String(w.h - 16)]);
};

test('UAT 6635 execution', async ({ page, context }) => {
  test.setTimeout(900_000);
  fs.mkdirSync(OUT, { recursive: true });
  const res: Record<string, { pass: boolean; observed: string }> = {};
  const rec = (n: number, pass: boolean, observed: string) => { res[String(n)] = { pass, observed }; console.log(`STEP ${n} ${pass ? 'PASS' : 'FAIL'}: ${observed}`); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(res, null, 2)); };

  await login(page);
  const f: Frame = await du.reopenDynamicUi(page, 'Print History Inquiry');
  await du.clearCriteria(page, f);

  // Step 1: the prints of an item with several prints
  await du.retrieve(page, f, 'ItemNumber', 'Exactly Matches', ITEM, { expectRows: false });
  await page.waitForTimeout(3500);
  const texts = await du.rows(f);
  const rowIds = await f.locator('tr.jqgrow').evaluateAll((trs) => trs.map((tr) => tr.id));
  const pids = texts.map((t) => (t.match(/PID_[0-9A-F]{32}/) || [''])[0]);
  // on VAL703 an item has several prints per lot, so rows are identified by Print ID there
  const lots = process.env.UAT_ITEM ? pids : texts.map((t) => (t.match(/\bCLSPL\d+\b/) || [''])[0]);
  await shot(page, 'step_01');
  rec(1, texts.length >= 3 && new Set(lots).size === texts.length && new Set(rowIds).size === rowIds.length, `${texts.length} prints listed on the page, ${new Set(lots).size} different Lots; grid row ids unique: ${new Set(rowIds).size === rowIds.length} (${new Set(rowIds).size} of ${rowIds.length})`);

  /** Clicks Actions > <action> in grid row i, returns the popup (left open for the caller). */
  const openAction = async (i: number, action: 'See Image' | 'See Detail'): Promise<Page> => {
    await f.locator('tr.jqgrow').nth(i).getByText('Actions').first().click();
    await page.waitForTimeout(700);
    const [pop] = await Promise.all([
      context.waitForEvent('page', { timeout: 20_000 }),
      f.locator('ul:visible li a').filter({ hasText: new RegExp('^\\s*' + action) }).first().click({ force: true }),
    ]);
    await pop.waitForLoadState('domcontentloaded');
    await pop.waitForTimeout(3000);
    return pop;
  };
  const md5s: Record<number, string> = {};
  const seeImage = async (i: number, name: string): Promise<{ ok: boolean; note: string }> => {
    const pop = await openAction(i, 'See Image');
    const url = pop.url();
    const body = await (await context.request.get(url, { failOnStatusCode: false })).body();
    md5s[i] = crypto.createHash('md5').update(body).digest('hex').slice(0, 8);
    await shot(pop, name);
    await pop.close();
    const ok = url.includes(pids[i]);
    return { ok, note: `row ${i + 1} (Lot ${lots[i]}): window ${ok ? 'opened the image of that print' : 'opened ANOTHER print'} (${url.slice(-48)}; image md5 ${md5s[i]})` };
  };

  const last = texts.length - 1;
  // Step 2: first row
  const r2 = await seeImage(0, 'step_02');
  rec(2, r2.ok, r2.note);
  // Step 3: second row, different from the first
  const r3 = await seeImage(1, 'step_03');
  rec(3, r3.ok && md5s[1] !== md5s[0], `${r3.note}; differs from the first row's image: ${md5s[1] !== md5s[0]}`);
  // Step 4: last row of the page
  const r4 = await seeImage(last, 'step_04');
  rec(4, r4.ok && md5s[last] !== md5s[0] && md5s[last] !== md5s[1], `${r4.note}; differs from the first two images: ${md5s[last] !== md5s[0] && md5s[last] !== md5s[1]}`);

  // Step 5: See Detail of the second row
  const pop5 = await openAction(1, 'See Detail');
  const detail = (await pop5.locator('body').innerText()).replace(/\s+/g, ' ');
  await shot(pop5, 'step_05');
  await pop5.close();
  const ok5 = /Print History Detail/.test(detail) && detail.includes(pids[1]) && detail.includes(lots[1]) && detail.includes(ITEM) && !detail.includes(lots[0]) && !detail.includes(lots[last]);
  rec(5, ok5, `Print History Detail of row 2: shows Print ID of row 2=${detail.includes(pids[1])}, Lot ${lots[1]}=${detail.includes(lots[1])}, item=${detail.includes(ITEM)}, Lot of row 1 / last row shown=${detail.includes(lots[0]) || detail.includes(lots[last])}`);
});
