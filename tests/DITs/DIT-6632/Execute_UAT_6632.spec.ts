// Execution of UAT_6632 (DIT #6632): new Web Menu (http://<server>/ROBAR/) - with a long Language name selected on the login page and ten module tabs open, no tab may overlap or hide the
// user name / Language drop-down / Log off / Help group in the header (old code: the group was absolutely positioned, the tab list had a fixed width of 70%; fixed in InnovatumWebMenuSetup 7.0.3.20339).
// HEADED (evidence = OS-level desktop screenshots cropped to the browser window, address bar included). Results go to results.json; the spec reports what it observes and never fails on a product deviation.
import { test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { NEW_URL, openModuleNew, closeModuleTab } from '../../support/new-web-menu';
import { USERNAME, PASSWORD } from '../../support/robar';

test.use({ headless: false, actionTimeout: 15_000, viewport: { width: 1400, height: 800 } });

const OUT = process.env.UAT_OUT || String.raw`C:\Users\Mason\AppData\Local\Temp\claude\7a2100a52ae82747\a480f2e1-948d-42ae-aee0-d197f8c859fc\scratchpad\uat6632_exec`;
const MODS = ['Password Change', 'Schemas', 'Codes Management', 'Link Management', 'Lot Management', 'Dictionary Management', 'Security Management', 'Print History Inquiry', 'Label Control', 'Label Type Management'];
let pg: Page;

const shot = async (name: string): Promise<void> => {
  await pg.bringToFront();
  await pg.mouse.move(700, 500); // keeps the menu's inactivity timer alive
  await pg.waitForTimeout(700);
  const w = await pg.evaluate(() => ({ x: window.screenX, y: window.screenY, w: window.outerWidth, h: window.outerHeight }));
  const file = path.join(OUT, `${name}.png`);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/screenshot-desktop.ps1'), '-Path', file]);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/crop-image.ps1'), '-Path', file, '-X', String(w.x), '-Y', String(w.y), '-W', String(w.w - 12), '-H', String(w.h - 16)]);
};

/** Geometry of the header: the group (user name, Language, Log off, Help, bell, gear), the Modules button and the open tabs. */
const measure = () => pg.evaluate(() => {
  const rect = (e: Element | null) => { if (!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom) }; };
  const vis = (sel: string) => { const e = document.querySelector(sel) as HTMLElement | null; if (!e || !e.offsetWidth) return false; const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= window.innerWidth && b.top >= 0; };
  const tabs = Array.from(document.querySelectorAll('#moduleList > li')).filter((li) => (li as HTMLElement).offsetWidth > 0).map((li) => ({ text: (li.textContent || '').trim().slice(0, 20), ...rect(li)! }));
  const group = rect(document.querySelector('.navbar-right'));
  const user = rect(document.querySelector('.loggedOnUserIDLabel'));
  const modulesBtn = rect(document.querySelector('#moduleDialogToggle'));
  const hit = (a: { l: number; r: number; t: number; b: number }, o: { l: number; r: number; t: number; b: number } | null) => !!o && a.r > o.l && a.l < o.r && a.b > o.t && a.t < o.b;
  const overlapping = tabs.filter((t) => hit(t, group) || hit(t, user) || hit(t, modulesBtn)).map((t) => t.text);
  const rows = Array.from(new Set(tabs.map((t) => t.t))).sort((a, b) => a - b);
  const headerBottom = Math.max(group?.b ?? 0, modulesBtn?.b ?? 0);
  return {
    tabCount: tabs.length, tabRows: rows.length, overlapping, tabsBelowHeaderGroup: tabs.every((t) => t.t >= headerBottom), group, user,
    visible: { user: vis('.loggedOnUserIDLabel'), lang: vis('#langSelect'), logoff: vis('.navbar-right button:nth-of-type(1), .navbar-right a:nth-of-type(1)'), bell: vis('#notificationsIcon'), gear: vis('#settingsIcon'), modules: vis('#moduleDialogToggle') },
    langSelected: (document.querySelector('#langSelect') as HTMLSelectElement | null)?.selectedOptions[0]?.text ?? '',
    rightButtons: Array.from(document.querySelectorAll('.navbar-right button, .navbar-right input[type=button], .navbar-right a')).map((e) => ((e as HTMLElement).innerText || (e as HTMLInputElement).value || '').trim()).filter(Boolean),
  };
});

test('UAT 6632 execution', async ({ page }) => {
  test.setTimeout(900_000);
  pg = page;
  fs.mkdirSync(OUT, { recursive: true });
  const res: Record<string, { pass: boolean; observed: string }> = {};
  const rec = (n: number, pass: boolean, observed: string) => { res[String(n)] = { pass, observed }; console.log(`STEP ${n} ${pass ? 'PASS' : 'FAIL'}: ${observed}`); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(res, null, 2)); };
  const open = async (name: string) => { await page.mouse.move(700, 500); await openModuleNew(page, name); await page.waitForTimeout(2000); };

  // Step 1: the language with the longest name on the login page
  await page.goto(NEW_URL);
  await page.locator('#userIDInput').waitFor({ timeout: 60_000 });
  const options = await page.locator('#langSelect option').evaluateAll((os) => (os as HTMLOptionElement[]).map((o) => ({ value: o.value, text: o.text })));
  const longest = [...options].sort((a, b) => b.text.length - a.text.length)[0];
  await page.selectOption('#langSelect', longest.value);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2000);
  const selected1 = await page.locator('#langSelect').evaluate((e: HTMLSelectElement) => e.selectedOptions[0].text);
  const label1 = (await page.locator('label[for=userIDInput], label').first().innerText().catch(() => '')).trim();
  await shot('step_01');
  rec(1, selected1 === longest.text && /^en-NZ|^\w\w(-\w+)? - /.test(label1), `login page reloaded, Language shows "${selected1}" (longest of ${JSON.stringify(options.map((o) => o.text))}); first label "${label1}"`);

  // Step 2: log in
  await page.fill('#userIDInput', USERNAME);
  await page.fill('#passwordInput', PASSWORD);
  await page.click('input[type=submit]');
  await page.waitForSelector('#moduleDialogToggle', { timeout: 60_000 });
  await page.waitForTimeout(3000);
  const m2 = await measure();
  await shot('step_02');
  const allVisible2 = Object.values(m2.visible).every(Boolean);
  rec(2, allVisible2 && m2.langSelected === longest.text, `header: visible=${JSON.stringify(m2.visible)}; Language "${m2.langSelected}"; group buttons ${JSON.stringify(m2.rightButtons)}; group rect ${JSON.stringify(m2.group)}`);

  // Step 3: first module
  await open(MODS[0]);
  const m3 = await measure();
  await shot('step_03');
  rec(3, m3.overlapping.length === 0 && m3.tabsBelowHeaderGroup, `tabs=${m3.tabCount} rows=${m3.tabRows}; tabs overlapping the header group: ${JSON.stringify(m3.overlapping)}; all tabs start below the header group: ${m3.tabsBelowHeaderGroup}`);

  // Step 4: nine more modules, measuring after each
  const worst = { overlap: 0, notBelow: 0 }; const rowsSeen: number[] = [];
  for (let i = 1; i < MODS.length; i++) {
    await open(MODS[i]);
    const m = await measure();
    rowsSeen.push(m.tabRows);
    if (m.overlapping.length) worst.overlap += 1;
    if (!m.tabsBelowHeaderGroup) worst.notBelow += 1;
    console.log(`  ${i + 1} modules: tabs=${m.tabCount} rows=${m.tabRows} overlapping=${JSON.stringify(m.overlapping)}`);
  }
  const m4 = await measure();
  await shot('step_04');
  rec(4, worst.overlap === 0 && worst.notBelow === 0 && m4.tabCount >= 11 && m4.tabRows >= 2, `tabs=${m4.tabCount} (dashboard tab + ${MODS.length} modules) in ${m4.tabRows} row(s); tab rows after each open: ${JSON.stringify(rowsSeen)}; checks with an overlap: ${worst.overlap}; checks with tabs not below the group: ${worst.notBelow}`);

  // Step 5: activate tabs, close some
  const names = ['Schemas', 'Lot Management', 'Label Type Management'];
  const activated: string[] = [];
  for (const n of names) {
    await page.locator('#moduleList li', { hasText: n }).first().click();
    await page.waitForTimeout(2500);
    const shownFrames = await page.locator('#allIFrames iframe:visible').evaluateAll((fs2) => fs2.map((f) => (f as HTMLIFrameElement).src.split('?')[0].split('/').slice(-2).join('/')));
    activated.push(`${n} -> visible frame ${JSON.stringify(shownFrames)}`);
    if (n === 'Schemas') await shot('step_05a');
  }
  for (const n of ['Label Type Management', 'Label Control', 'Print History Inquiry']) await closeModuleTab(page, n);
  await page.waitForTimeout(1500);
  const m5 = await measure();
  await shot('step_05b');
  rec(5, m5.overlapping.length === 0 && m5.tabCount === m4.tabCount - 3 && Object.values(m5.visible).every(Boolean), `activated ${JSON.stringify(activated)}; after closing 3 tabs: tabs=${m5.tabCount} rows=${m5.tabRows}; overlapping=${JSON.stringify(m5.overlapping)}; header visible=${JSON.stringify(m5.visible)}`);

  // Step 6: English, open several modules again
  await page.selectOption('#langSelect', 'en');
  await page.waitForLoadState('networkidle');
  await page.waitForSelector('#moduleDialogToggle', { timeout: 60_000 });
  await page.waitForTimeout(3000);
  const m6a = await measure();
  const reopen = ['Print History Inquiry', 'Label Control', 'Label Type Management', 'Security Management'];
  for (const n of reopen) await open(n);
  const m6 = await measure();
  await shot('step_06');
  rec(6, m6a.langSelected === 'English' && m6.overlapping.length === 0 && m6.tabsBelowHeaderGroup, `after the switch Language "${m6a.langSelected}" (tabs kept: ${m6a.tabCount - 1}); after opening ${reopen.length} modules tabs=${m6.tabCount} rows=${m6.tabRows}; overlapping=${JSON.stringify(m6.overlapping)}; below the header group: ${m6.tabsBelowHeaderGroup}; buttons ${JSON.stringify(m6.rightButtons)}`);
});
