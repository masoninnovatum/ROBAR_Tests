// Execution of UAT_6622 (DIT #6622): Print History Inquiry > Actions > Serialization Detail must list the serial numbers of a print made with user-entered serial numbers every time
// (old code: the view ViewPrintHistorySerialDetails shifted its columns after PrintHistory.PrintWorkflowName was added, so SerialNumber came back blank -> unlogged error -> "Server error" or
// "No Serials found!"), show the start value + serialized copies for an S_Ser print, and "No Serials found!" only for a print without serials. Fixed in InnovatumWebSetup 7.0.3.20349 +
// ViewPrintHistorySerialDetails_Upgrade.sql. HEADED (evidence = OS-level desktop screenshots cropped to the browser window, address bar included). Results go to results.json; the spec
// reports what it observes and never fails on a product deviation. READ-ONLY: nothing is printed (fixture prints of test-data/phi-fixture.json and the items' older prints).
import { test } from '@playwright/test';
import { CLSerItm8455875, CLSerSItm9785379, MBBQA8457561 } from '../../support/fixtures';
import type { Frame, Page } from '@playwright/test';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { login } from '../../support/robar';
import * as du from '../../support/dynamic-ui';

test.use({ headless: false, actionTimeout: 20_000, viewport: { width: 1400, height: 800 } });

const OUT = process.env.UAT_OUT || String.raw`C:\Users\Mason\AppData\Local\Temp\claude\7a2100a52ae82747\a480f2e1-948d-42ae-aee0-d197f8c859fc\scratchpad\uat6622_exec`;
const ITEM_USER_SERIAL = process.env.UAT_ITEM_USERSERIAL || CLSerItm8455875; // S_USerial template, prints with serial numbers 001 002 003
const ITEM_S_SER = process.env.UAT_ITEM_SSER || CLSerSItm9785379; // S_Ser template (BarTender numbers the labels)
const ITEM_PLAIN = process.env.UAT_ITEM_PLAIN || MBBQA8457561; // ordinary print, no serials
const REPEATS = 4;

const shot = async (p: Page, name: string): Promise<void> => {
  await p.bringToFront();
  await p.waitForTimeout(900);
  const w = await p.evaluate(() => ({ x: window.screenX, y: window.screenY, w: window.outerWidth, h: window.outerHeight }));
  const file = path.join(OUT, `${name}.png`);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/screenshot-desktop.ps1'), '-Path', file]);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/crop-image.ps1'), '-Path', file, '-X', String(w.x), '-Y', String(w.y), '-W', String(w.w - 12), '-H', String(w.h - 16)]);
};

type Detail = { text: string; serials: string[]; rowsCells: string[][]; serverError: boolean; noSerials: boolean; headers: string[] };

test('UAT 6622 execution', async ({ page, context }) => {
  test.setTimeout(900_000);
  fs.mkdirSync(OUT, { recursive: true });
  const res: Record<string, { pass: boolean; observed: string }> = {};
  const rec = (n: number, pass: boolean, observed: string) => { res[String(n)] = { pass, observed }; console.log(`STEP ${n} ${pass ? 'PASS' : 'FAIL'}: ${observed}`); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(res, null, 2)); };

  await login(page);
  let f: Frame = await du.reopenDynamicUi(page, 'Print History Inquiry');
  await du.clearCriteria(page, f);

  const retrieveItem = async (item: string): Promise<number> => {
    await du.retrieve(page, f, 'ItemNumber', 'Exactly Matches', item, { expectRows: false });
    await page.waitForTimeout(3500);
    return (await du.rows(f)).length;
  };

  /** Actions > Serialization Detail on the first row; the action opens a new window. Returns what it shows; shoots the window when `name` is given. */
  const serializationDetail = async (name?: string, keepOpen = false): Promise<{ d: Detail; popup: Page }> => {
    await f.locator('tr.jqgrow').first().getByText('Actions').first().click();
    await page.waitForTimeout(700);
    const [popup] = await Promise.all([
      context.waitForEvent('page', { timeout: 20_000 }),
      f.locator('ul:visible li a').filter({ hasText: /^\s*Serialization Detail/ }).first().click({ force: true }),
    ]);
    await popup.waitForLoadState('domcontentloaded');
    await popup.waitForTimeout(2500);
    const text = (await popup.locator('body').innerText()).replace(/\s+/g, ' ').trim();
    const headers = (await popup.locator('#tbl_Serials th').allInnerTexts().catch(() => [])).map((t) => t.trim());
    const rowsCells = await popup.locator('#tbl_Serials tr.odd, #tbl_Serials tr.even').evaluateAll((trs) => trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => (td.textContent || '').trim())));
    const d: Detail = { text, headers, rowsCells, serials: rowsCells.map((r) => r[0]).sort(), serverError: /server error|runtime error|error/i.test(text), noSerials: /No Serials found!/.test(text) };
    if (name) await shot(popup, name);
    if (!keepOpen) await popup.close();
    return { d, popup };
  };

  // Step 1: the prints of the S_USerial item
  const n1 = await retrieveItem(ITEM_USER_SERIAL);
  await shot(page, 'step_01');
  rec(1, n1 > 0, `Print History Inquiry, ItemNumber Exactly Matches the item printed with user-entered serial numbers: ${n1} print(s) listed`);

  // Step 2: Serialization Detail of one print
  const s2 = (await serializationDetail('step_02')).d;
  const ok2 = s2.serials.length >= 1 && s2.rowsCells.every((r) => /^\d+$/.test(r[0]) && r[1] && r[2] && r[3] && /Printed/.test(r[4])) && !s2.noSerials && !s2.serverError && ['Serial #', 'User', 'Print Date', 'LabelName', 'PrintStatus'].every((h) => s2.headers.includes(h)) && s2.text.includes(ITEM_USER_SERIAL);
  rec(2, ok2, `window shows headers ${JSON.stringify(s2.headers)} and ${s2.serials.length} serial row(s): ${JSON.stringify(s2.rowsCells)}; "No Serials found!" shown=${s2.noSerials}; error text shown=${s2.serverError}`);

  // Step 3: the same action again, several times (the old fault was intermittent)
  const sets: string[] = [JSON.stringify(s2.serials)]; let bad = 0;
  for (let i = 1; i <= REPEATS; i++) {
    const last = i === REPEATS;
    const d = (await serializationDetail(last ? 'step_03' : undefined)).d;
    sets.push(JSON.stringify(d.serials));
    if (d.noSerials || d.serverError || JSON.stringify(d.serials) !== sets[0]) bad++;
  }
  rec(3, bad === 0 && new Set(sets).size === 1, `Serialization Detail opened ${REPEATS + 1} times for the same print: serial sets ${JSON.stringify(Array.from(new Set(sets)))}; attempts with an error, "No Serials found!" or a different list: ${bad}`);

  // Step 4: S_Ser item
  const n4 = await retrieveItem(ITEM_S_SER);
  const s4 = (await serializationDetail('step_04')).d;
  const ok4 = n4 > 0 && /The label template generated the serial numbers for this print, so they are not recorded individually\./.test(s4.text) && /Start value: \S+\. Serialized copies: \d+\./.test(s4.text) && !s4.noSerials;
  rec(4, ok4, `${n4} print(s) of the S_Ser item; window text: "${s4.text.slice(0, 400)}"`);

  // Step 5: ordinary print
  const n5 = await retrieveItem(ITEM_PLAIN);
  const s5 = (await serializationDetail('step_05')).d;
  const ok5 = n5 > 0 && s5.noSerials && s5.text.includes('Order Number') && s5.headers.includes('Serial #') && !/server error|runtime error/i.test(s5.text);
  rec(5, ok5, `${n5} print(s) of the plain item; window headers ${JSON.stringify(s5.headers)}; text: "${s5.text.slice(0, 300)}"`);
});
