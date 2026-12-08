// Print Entity Management security gating (live 2026-12-07, TST703). Fixture group MBPWLoginGrp / user MBPWLogin01 only (restored to Login_WebMenu in `finally`; never a seeded group or user).
// Processes (source: PrintEntityController, requirements PE.161004.F.1.3 / F.1.4 / F.2.1 / F.2.2 / F.2.11 / F.2.12): `PE_View_PrintEntityMgmt` shows the tile and opens the page;
// `PE_Maintain_PrintEntity` enables the Add (+) and Edit (pencil) icons. Nothing is saved: the dialogs are only opened and cancelled.
import { test, expect } from '@playwright/test';
import { MB_LOGIN_GROUP, MB_LOGIN_USER } from '../support/fixture-users';
import type { Frame } from '@playwright/test';
import { login, loginAs, openMenuItem, findFrame, PASSWORD } from '../support/robar';
import * as sec from '../support/security';

test.use({ actionTimeout: 20_000 });

const GROUP = MB_LOGIN_GROUP;
const MB = MB_LOGIN_USER;
const BASE = ['Login_WebMenu'];
const deviation = (id: string, expected: string, actual: string) => {
  console.log(`DEVIATION ${id}: expected ${expected}; actual ${actual}`);
  test.info().annotations.push({ type: 'deviation', description: `${id}: expected ${expected}; actual ${actual}` });
};

test('Print Entity Management security: PE_View_PrintEntityMgmt (tile + page), PE_Maintain_PrintEntity (Add / Edit icons)', async ({ page, browser }) => {
  test.setTimeout(900_000);
  sec.assertMb(GROUP);
  await login(page);

  /** Fresh login as the MB user: the tile state, then (if the tile exists) the page's icons and the behavior of a double click on a row. */
  const look = async () => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    try {
      await loginAs(p, MB, PASSWORD);
      await p.waitForTimeout(2500);
      const tile = p.locator('button.menuIcon').filter({ hasText: /^\s*Print Entity Management\s*$/ });
      const tiles = await tile.count();
      if (!tiles) return { tiles, add: null as boolean | null, edit: null as boolean | null, message: '' };
      await openMenuItem(p, 'Print Entity Management').catch(async () => { await tile.first().click(); });
      const f: Frame = await findFrame(p, 'PrintEntity/Management');
      await f.locator('#btnReset').waitFor({ timeout: 20_000 });
      await p.waitForTimeout(4000);
      await f.click('#btnRetrieveData');
      await p.waitForTimeout(3000);
      const disabled = async (id: string) => ((await f.locator(id).getAttribute('class').catch(() => null)) ?? 'ui-state-disabled').includes('ui-state-disabled');
      const add = !(await disabled('#add_grdJqGrid'));
      const row = f.locator('tr.jqgrow').first();
      await row.click();
      const edit = !(await disabled('#edit_grdJqGrid'));
      await row.dblclick();
      await p.waitForTimeout(2000);
      const dialogs = (await f.locator('.ui-jqdialog:visible, .ui-dialog:visible').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
      const message = dialogs.join(' | ') || (await f.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 200);
      console.log(`rows=${await f.locator('tr.jqgrow').count()} add=${add} edit=${edit} dblclick -> ${message.slice(0, 160)}`);
      if (/Edit Record/.test(message)) await f.locator('.ui-jqdialog:visible #cData').click().catch(() => {});
      return { tiles, add, edit, message };
    } finally {
      await ctx.close();
    }
  };

  try {
    await test.step('PE.161004.F.1.3 / F.1.4: without PE_View_PrintEntityMgmt the module icon is not shown', async () => {
      await sec.setGroupProcesses(page, GROUP, BASE);
      const r = await look();
      expect(r.tiles).toBe(0);
    });

    await test.step('PE.161004.F.1.3 / F.2.2 / F.2.11 / F.2.12: with PE_View_PrintEntityMgmt only: page opens, Add and Edit are disabled, double click does not open the Edit dialog', async () => {
      await sec.setGroupProcesses(page, GROUP, [...BASE, 'PE_View_PrintEntityMgmt']);
      const r = await look();
      expect(r.tiles).toBe(1);
      expect(r.add, 'Add (+) enabled').toBe(false);
      expect(r.edit, 'Edit (pencil) enabled').toBe(false);
      expect(r.message).not.toMatch(/Edit Record/);
      if (!/User not authorized to edit/i.test(r.message)) deviation('PE.161004.F.2.12', '"User not authorized to edit. \'PE_Maintain_PrintEntity\'" on a double click', r.message ? `"${r.message.slice(0, 100)}"` : 'nothing happens (no message, no dialog)');
    });

    await test.step('PE.161004.F.2.1 / F.2.2: with PE_Maintain_PrintEntity too: Add and Edit are enabled and the dialogs open', async () => {
      await sec.setGroupProcesses(page, GROUP, [...BASE, 'PE_View_PrintEntityMgmt', 'PE_Maintain_PrintEntity']);
      const r = await look();
      expect(r.tiles).toBe(1);
      expect(r.add, 'Add (+) enabled').toBe(true);
      expect(r.edit, 'Edit (pencil) enabled').toBe(true);
      expect(r.message).toMatch(/Edit Record/);
    });
  } finally {
    await sec.setGroupProcesses(page, GROUP, BASE);
  }
});
