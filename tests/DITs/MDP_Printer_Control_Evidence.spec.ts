// EVIDENCE run for a DIT: Multi Document Printing stops with "Primary key Template is not populated for printerControl" as soon as ONE Printer Control row matches the workstation.
// Minimal repro in five captured steps (HEADED, real mouse for the Sentinel prompt, NO Print click, no label / PDF produced, no real printer used):
//   1 MDP with NO Printer Control row for this workstation: Next opens the Labeling grid (baseline, ValMaster MDP.180418.F.25.1)
//   2 Printer Control: add ONE row (Template / Item / this workstation / Microsoft Print to PDF)
//   3 MDP with the same item: Next -> error dialog, no grid (expected per MDP.180418.F.25.13 / F.15.7: the printers of the row)
//   4 Printer Control: delete that row again
//   5 MDP once more: the grid is back (proves the row is the trigger)
// Creates and deletes ONLY a row for this workstation (the shared `* * * * N None` row is never touched); the finally block deletes it even when a step fails.
// Output: runs/DIT_MDP_PrinterControl_<date>/ (png per step + evidence.json), then: node scripts/build-dit-doc.js <that folder>/dit.json <out.docx>
// Code mirrors MDP_Printer_Control.spec.ts (same selectors); that spec is the 12-scenario exploration, this one is the short evidence version.

import { test } from '@playwright/test';
import { CLPCL, CLPCO, ENTITY_DEFAULT } from '../support/fixtures';
import type { Frame } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { openDynamicUi, openFormDialog, submitForm, cancelForm, formError, retrieve, clearCriteria } from '../support/dynamic-ui';
import * as bartender from '../support/bartender';

test.use({ headless: false, actionTimeout: 20_000 });

const OUT = process.env.MDP_EVIDENCE_DIR || path.join(__dirname, '..', '..', 'runs', `DIT_MDP_PrinterControl_${new Date().toISOString().slice(0, 10)}`);
const WS = (process.env.COMPUTERNAME || 'MASON-LAPTOP').toUpperCase();
const ITEM = process.env.MDP_EVIDENCE_ITEM || 'MI080301';
const TPL = process.env.MDP_EVIDENCE_TEMPLATE || 'A1TemplateMT';
// The value of the Printer Control row. It is only a NAME stored in the row: Print is never clicked, so nothing is ever sent to a printer (default PDF; e.g. MDP_EVIDENCE_PRINTER="Zebra 110Xi4 (300 dpi)").
const PRINTER = process.env.MDP_EVIDENCE_PRINTER || 'Microsoft Print to PDF';

test('MDP vs one matching Printer Control row: evidence run (no printing)', async ({ page }) => {
  test.setTimeout(900_000);
  fs.mkdirSync(OUT, { recursive: true });
  const ev: Record<string, unknown> = { workstation: WS, item: ITEM, template: TPL, printer: PRINTER, takenAt: new Date().toISOString(), steps: {} };
  const save = () => fs.writeFileSync(path.join(OUT, 'evidence.json'), JSON.stringify(ev, null, 1));
  const shot = async (name: string) => { await page.screenshot({ path: path.join(OUT, name + '.png') }); };

  const pc = await openDynamicUi(page, 'Printer Control');
  let g: Frame | undefined;
  let pid = 0;
  const settle = async () => { if (!pid) pid = await bartender.resolveBrowserPid(page); await bartender.confirmSentinelLaunchPrompt(page, pid); };
  const pcTab = async () => { await settle(); await page.locator('li.ui-tabs-tab:has-text("Printer Control")').click({ timeout: 5000 }); await settle(); };

  const mine = async (): Promise<string[]> => { await pcTab(); return retrieve(page, pc, 'Workstation', 'Exactly Matches', WS, { expectRows: false }); };
  const deleteMine = async () => {
    for (let i = 0; i < 12; i++) {
      const r = await mine();
      if (!r.length) return;
      await settle();
      const cb = pc.locator('tr.jqgrow').first().locator('input.cbox, input[type="checkbox"]').first();
      if (!(await cb.isChecked().catch(() => false))) await cb.click({ timeout: 5000 });
      await pc.locator('#del_grdJqGrid:not(.ui-state-disabled)').waitFor({ timeout: 8000 });
      await pc.click('#del_grdJqGrid', { timeout: 5000 });
      await pc.locator('#dData').click({ timeout: 8000 });
      await page.waitForTimeout(1500);
    }
    throw new Error('could not delete all my Printer Control rows');
  };

  /** Opens MDP from the Main Menu (or its tab), enters the item, clicks Next and reads what the page shows. */
  const runMdp = async (tag: string): Promise<Record<string, unknown>> => {
    await settle();
    await page.locator('li.ui-tabs-tab:has-text("Main Menu")').click({ timeout: 3000 }).catch(() => {});
    if (!g || g.isDetached()) {
      await page.getByRole('button', { name: 'Multi Document Printing', exact: true }).click({ timeout: 10_000 });
      await page.waitForTimeout(4000);
      await settle();
    } else {
      await page.getByRole('link', { name: 'Multi Document Printing' }).click({ timeout: 8000 });
      await page.waitForTimeout(1500);
      await settle();
    }
    g = undefined;
    for (let i = 0; i < 25 && !g; i++) {
      const x = page.frames().filter((y) => y.url().includes('MultiDocPrinting/MultiDocumentPrinting')).pop();
      if (x && (await x.locator('input[name="FlexLot_OrderNum"]').isVisible().catch(() => false))) g = x; else await page.waitForTimeout(1000);
    }
    if (!g) throw new Error('MDP page did not load');
    const stamp = Date.now().toString().slice(-5);
    await g.locator('select').first().selectOption({ label: ENTITY_DEFAULT }).catch(() => {});
    await g.locator('input[name="FlexLot_OrderNum"]').fill(`${CLPCO}${tag}${stamp}`);
    await g.locator('input[name="FlexLot_LotNum"]').fill(`${CLPCL}${tag}${stamp}`);
    await g.locator('input[name="FlexLot_ItemNumber"]').fill(ITEM);
    await g.locator('input[name="FlexLot_ItemNumber"]').press('Tab');
    await page.waitForTimeout(800);
    await shot(`${tag}-a-mdp-entry`);
    await g.getByRole('button', { name: 'Next' }).click();
    await page.waitForTimeout(4000);
    await settle();
    await page.waitForTimeout(3000);
    const out: Record<string, unknown> = {};
    const dlg = page.locator('.ui-dialog:visible, [role="dialog"]:visible');
    out.dialog = (await dlg.count()) ? (await dlg.allInnerTexts()).join(' | ').replace(/\s+/g, ' ').slice(0, 300) : '';
    const body = (await g.locator('body').innerText()).replace(/\s+/g, ' ');
    out.labelingGridShown = /Labeling/.test(body) && !out.dialog;
    out.printerRows = await g.locator('tr').filter({ has: g.locator('select') }).evaluateAll((trs) => trs.map((t) => ((t as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim().split(' ').slice(-4).join(' ')));
    await shot(`${tag}-b-mdp-after-next`);
    // dismiss a dialog if one is up, then reset the page
    for (const nm of [/^Continue$/, /^OK$/, /^Close$/]) {
      const b = g.getByRole('button', { name: nm });
      if (await b.first().isVisible().catch(() => false)) { await b.first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(4000); await settle(); }
    }
    await g.getByRole('button', { name: 'Reset' }).click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await settle();
    return out;
  };

  try {
    ev.build = ((await page.locator('body').innerText().catch(() => '')).match(/\b7\.0\.\d+\.\d+\b/) || [''])[0];
    ev.url = page.url();
    await deleteMine(); // start clean (only rows of this workstation)

    await test.step('1 baseline: no Printer Control row for this workstation', async () => {
      (ev.steps as Record<string, unknown>).s1 = await runMdp('s1');
      save();
    });

    await test.step('2 add ONE Printer Control row', async () => {
      await pcTab();
      await settle();
      await retrieve(page, pc, 'Workstation', 'Exactly Matches', '*', { expectRows: true }); // the grid is only drawn when Retrieve returns rows (the shared row exists)
      const d = await openFormDialog(pc, 'add');
      await d.locator('#Template').selectOption({ label: TPL });
      await d.locator('#Item').fill(ITEM);
      await d.locator('#Workstation').fill(WS);
      await d.locator('#Printer').fill(PRINTER);
      await shot('s2-a-printer-control-add-dialog');
      await submitForm(pc);
      const err = await formError(pc);
      if (err) { await cancelForm(pc).catch(() => {}); throw new Error('adding the Printer Control row failed: ' + err); }
      const rows = await mine();
      (ev.steps as Record<string, unknown>).s2 = { rowsForWorkstation: rows };
      await shot('s2-b-printer-control-row');
      save();
    });

    await test.step('3 MDP with the same item, Next', async () => {
      (ev.steps as Record<string, unknown>).s3 = await runMdp('s3');
      save();
    });

    await test.step('4 delete the row again', async () => {
      await deleteMine();
      const left = await mine();
      (ev.steps as Record<string, unknown>).s4 = { rowsForWorkstationAfterDelete: left };
      await shot('s4-printer-control-after-delete');
      save();
    });

    await test.step('5 MDP once more: the grid is back', async () => {
      (ev.steps as Record<string, unknown>).s5 = await runMdp('s5');
      save();
    });
  } finally {
    await deleteMine().catch((e) => { ev.cleanupError = String(e); });
    ev.cleanupLeftForWorkstation = await mine().catch(() => ['?']);
    save();
    await clearCriteria(page, pc).catch(() => {});
  }
});
