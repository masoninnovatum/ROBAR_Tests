// Print Entity Management (live 2026-12-07, TST703, seed user = seed user with every process). `InnoPages/PrintEntity/Management` is a jqGrid page (Print Entity / Description / Active) with the criteria filter,
// Add (+) and Edit (pencil) icons that open the jqGrid Add/Edit dialog (Print Entity, Print Entity Description, Active, Submit, Cancel). Requirements: ValMaster `Print Entity - Print Entity Management`
// (docs/agents/valmaster-print-entity-management.md, PE.161004.F.1.x / F.2.x, script PE_PrintEntityManagement). Source: Innovatum.Pages.PrintEntity.MVC (PrintEntityController, Management.cshtml, printEntity.js).
// Test-data policy: print entities can NOT be deleted, so ONE fixed test entity `CLPEMgmt` is created (idempotent, reused) and left INACTIVE (an inactive entity never shows on the print screens); the seeded
// entities are only read (filters / dialogs) and never saved. Security gating is in Print_Entity_Management_Security.spec.ts.
import { test, expect } from '@playwright/test';
import { CLNoSuchEntity999, CLPECancelled, CLPEMgmt, ENTITY_DEFAULT } from '../support/fixtures';
import type { Frame, Page } from '@playwright/test';
import { execFileSync } from 'child_process';
import { login, openMenuItem, findFrame } from '../support/robar';

test.use({ actionTimeout: 20_000 });

const ENTITY = CLPEMgmt;
const DESC = 'Playwright test print entity';
const deviation = (id: string, expected: string, actual: string) => {
  console.log(`DEVIATION ${id}: expected ${expected}; actual ${actual}`);
  test.info().annotations.push({ type: 'deviation', description: `${id}: expected ${expected}; actual ${actual}` });
};
/** READ-ONLY select through sqlcmd (Windows login). */
const sql = (q: string): any[] => {
  if (!/^select\b/i.test(q.trim()) || /;/.test(q)) throw new Error('read-only single select only');
  const out = execFileSync('sqlcmd.exe', ['-E', '-S', process.env.ROBAR_DB_SERVER ?? 'db01', '-d', process.env.ROBAR_DB_NAME ?? 'ROBARTST703', '-l', '15', '-y', '0', '-Q', `set nocount on; ${q} for json path, include_null_values`], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).replace(/\r?\n/g, '').trim();
  if (/^Msg \d+/.test(out)) throw new Error(out.slice(0, 300));
  return out ? JSON.parse(out) : [];
};

test('Print Entity Management: grid, filters, Reset, Add / Edit dialogs and validations, audit trail', async ({ page }) => {
  test.setTimeout(600_000);
  await login(page);
  let g: Frame;

  const open = async (): Promise<Frame> => {
    await page.locator('li.ui-tabs-tab:has-text("Print Entity Management") .ui-icon-close').click({ timeout: 2000 }).catch(() => {});
    await page.locator('li.ui-tabs-tab:has-text("Main Menu")').click({ timeout: 3000 }).catch(() => {});
    await openMenuItem(page, 'Print Entity Management');
    const f = await findFrame(page, 'PrintEntity/Management');
    await f.locator('#btnReset').waitFor({ timeout: 20_000 });
    await page.waitForTimeout(4000);
    return f;
  };
  const rows = async (f: Frame) => (await f.locator('tr.jqgrow').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  const body = async (f: Frame) => (await f.locator('body').innerText()).replace(/\s+/g, ' ');
  const dlg = (f: Frame) => f.locator('.ui-jqdialog:visible').first();
  /** Reset (clears the persisted filter rows), add ONE filter and Retrieve. */
  const filter = async (column: string, operator: string, value: string): Promise<Frame> => {
    await g.click('#btnReset');
    await page.waitForTimeout(3500);
    g = await findFrame(page, 'PrintEntity/Management');
    await g.locator('.criteriaFilter-AddButton span:not(.ui-icon)').click();
    await g.locator('select[name="dvFilters[0].Column"]').waitFor({ timeout: 5000 });
    await g.locator('select[name="dvFilters[0].Column"]').selectOption(column);
    await g.locator('select[name="dvFilters[0].Operator"]').selectOption(operator);
    await page.waitForTimeout(800); // the Value editor (text box or Yes/No drop-down) is rebuilt after the column / operator change
    const choice = g.locator('select[name="dvFilters[0].Value"]');
    if (await choice.isVisible()) await choice.selectOption({ label: value });
    else await g.locator('input[name="dvFilters[0].Value"]').fill(value);
    await g.click('#btnRetrieveData');
    await page.waitForTimeout(3500);
    return g;
  };
  const dbEntity = (name: string) => sql(`select Id, PrintEntity, Description, Active from PrintEntity where PrintEntity = N'${name}'`)[0];
  const auditCount = (name: string) => sql(`select count(*) n from X_PrintEntity where PrintEntity = N'${name}'`)[0].n as number;

  // the page saves its last filter rows and re-applies them on open: Reset (saves an empty set) and reopen so every run starts from the same state
  g = await open();
  await g.click('#btnReset');
  await page.waitForTimeout(4000);
  g = await open();

  await test.step('PE.161004.F.1.2 / F.1.7 / TRS 1.1: seeded ROBAR is active; grid columns Print Entity, Description, Active; table columns', async () => {
    const all = await rows(g);
    console.log('GRID ON LOAD', JSON.stringify(all));
    const robar = all.find((r) => /^ROBAR\b/i.test(r));
    expect(robar, 'the default print entity ROBAR is listed').toBeTruthy();
    expect(robar).toMatch(/Yes$/);
    expect(await g.locator('th[role=columnheader]:visible').allInnerTexts().then((a) => a.map((x) => x.trim()))).toEqual(['Print Entity', 'Print Entity Description', 'Active']);
    const cols = sql(`select c.name, t.name type, c.max_length, c.is_nullable from sys.columns c join sys.types t on t.user_type_id = c.user_type_id where c.object_id = object_id('PrintEntity') and c.name <> 'rowguid'`);
    console.log('PRINTENTITY COLUMNS', JSON.stringify(cols));
    const by = Object.fromEntries(cols.map((c: any) => [c.name, c]));
    expect(by.PrintEntity.type).toBe('nvarchar');
    expect(by.PrintEntity.max_length).toBe(60); // nvarchar(30)
    expect(by.Description.max_length).toBe(510); // nvarchar(255)
    expect(by.Active.type).toMatch(/char|bit/);
    if (by.Active.type === 'bit') deviation('PE.161004.F.1.1', 'Active char(1) not null', 'Active is a bit column');
    if (!(await body(g)).includes('Robar')) deviation('PE.161004.F.1.2', 'the default print entity named "Robar"', 'it is named "ROBAR"');
  });

  await test.step('PE.161004.F.1.8: results are not shown until Retrieve Data', async () => {
    const shown = (await rows(g)).length;
    if (shown > 0) deviation('PE.161004.F.1.8', 'no results until Retrieve Data is clicked', `${shown} rows are already shown when the page opens (the saved default filter set loads on open)`);
  });

  await test.step('PE.161004.F.1.10-12: page counter, record-count drop-down (10 / 20 / 30, default 10), view counter', async () => {
    await g.click('#btnRetrieveData');
    await page.waitForTimeout(3000);
    const text = await body(g);
    expect(text).toMatch(/Page\s*of\s*1/);
    expect(text).toMatch(/View 1 - \d+ of \d+/);
    const sel = g.locator('select.ui-pg-selbox').first();
    expect(await sel.locator('option').allInnerTexts()).toEqual(['10', '20', '30']);
    expect(await sel.inputValue()).toBe('10');
  });

  await test.step('PE.161004.F.1.5-F.1.7: filter by Column / Operator / Value (Contains, Exactly Matches, Active) and AND / OR', async () => {
    await filter('PrintEntity', 'Contains', 'land');
    expect(await rows(g)).toEqual([expect.stringMatching(/^England\b/)]);
    await filter('PrintEntity', 'ExactlyMatches', ENTITY_DEFAULT);
    expect((await rows(g)).length).toBe(1);
    await filter('Active', 'ExactlyMatches', 'No');
    const inactive = await rows(g);
    console.log('INACTIVE ROWS', JSON.stringify(inactive));
    expect(inactive.length).toBeGreaterThanOrEqual(2); // Mars and 1240 (Germany)
    for (const r of inactive) expect(r).toMatch(/No$/);
    // AND / OR: a second filter row
    await g.locator('.criteriaFilter-AddButton span:not(.ui-icon)').first().click();
    await page.waitForTimeout(800);
    const conj = await g.locator('.criteriaFilter-Filter select').evaluateAll((els) => els.map((e: any) => e.name + ':' + Array.from(e.options).map((o: any) => o.text).join('/')));
    console.log('FILTER SELECTS', JSON.stringify(conj));
    expect(conj.some((c) => /And\/Or|And|Or/i.test(c) && /Or/.test(c))).toBe(true);
  });

  await test.step('PE.161004.F.1.9: "No records to view" when nothing matches', async () => {
    await filter('PrintEntity', 'Contains', CLNoSuchEntity999);
    expect(await rows(g)).toHaveLength(0);
    expect(await body(g)).toContain('No records to view');
  });

  await test.step('PE.161004.F.1.13: Reset clears the search criteria AND the grid', async () => {
    await filter('PrintEntity', 'Contains', 'land');
    await g.click('#btnReset');
    await page.waitForTimeout(4000);
    g = await findFrame(page, 'PrintEntity/Management');
    const filterRows = await g.locator('.criteriaFilter-Filter').count();
    const gridRows = (await rows(g)).length;
    console.log(`AFTER RESET filter rows=${filterRows} grid rows=${gridRows}`);
    expect(filterRows).toBe(0);
    if (gridRows > 0) deviation('PE.161004.F.1.13', 'Reset clears the criteria and the Print Entities grid', `the criteria are cleared but the grid reloads with all ${gridRows} rows`);
  });

  await test.step('PE.161004.F.2.2 / F.2.3: Add opens the dialog: Print Entity Name, Description, Active (unchecked), Submit, Cancel', async () => {
    g = await open();
    await g.locator('#add_grdJqGrid').click();
    await dlg(g).waitFor({ timeout: 5000 });
    const fields = await dlg(g).locator('input[type=text]:visible, input[type=checkbox]:visible').evaluateAll((e) => e.map((x: any) => `${x.id}|${x.type}|dis=${x.disabled}|chk=${x.checked}`));
    console.log('ADD FIELDS', JSON.stringify(fields));
    expect(fields).toEqual(['printentity|text|dis=false|chk=false', 'description|text|dis=false|chk=false', 'active|checkbox|dis=false|chk=false']);
    const buttons = (await dlg(g).locator('#sData, #cData').allInnerTexts()).map((t) => t.trim());
    console.log('BUTTONS', JSON.stringify(buttons));
    if (buttons[0] !== 'Save') deviation('PE.161004.F.2.3', 'a Save button', `the button reads "${buttons[0]}"`);
    expect(buttons[1]).toBe('Cancel');
  });

  await test.step('PE.161004.F.2.8: a blank name is refused', async () => {
    await dlg(g).locator('#sData').click();
    await page.waitForTimeout(1500);
    const text = (await dlg(g).innerText()).replace(/\s+/g, ' ');
    console.log('BLANK MESSAGE', text);
    if (!text.includes('Field cannot be blank')) deviation('PE.161004.F.2.8', '"Field cannot be blank"', text.includes('Field is required') ? '"Print Entity: Field is required"' : text.slice(0, 120));
    expect(text).toMatch(/Field (is required|cannot be blank)/);
    await expect(dlg(g)).toBeVisible();
  });

  await test.step('PE.161004.F.2.7: a duplicate name is refused, case-insensitive (ROBAR = rObAr)', async () => {
    await dlg(g).locator('#printentity').fill('rObAr');
    await dlg(g).locator('#sData').click();
    await page.waitForTimeout(2000);
    const text = (await dlg(g).innerText()).replace(/\s+/g, ' ');
    console.log('DUPLICATE MESSAGE', text);
    expect(text).toContain('Print Entity already exists');
    await expect(dlg(g).locator('#sData')).not.toHaveClass(/ui-state-disabled/); // the button is usable again
    expect(sql(`select count(*) n from PrintEntity where PrintEntity = N'rObAr'`)[0].n).toBe(1);
  });

  await test.step('PE.161004.F.2.9: Cancel closes the dialog and saves nothing', async () => {
    await dlg(g).locator('#printentity').fill(CLPECancelled);
    await dlg(g).locator('#cData').click();
    await page.waitForTimeout(1000);
    expect(await g.locator('.ui-jqdialog:visible').count()).toBe(0);
    expect(sql(`select count(*) n from PrintEntity where PrintEntity = N'${CLPECancelled}'`)[0].n).toBe(0);
  });

  const existing = dbEntity(ENTITY);
  await test.step(`PE.161004.F.2.4 / F.2.14: add ${ENTITY} (Active unchecked) writes PRINTENTITY and an X_PrintEntity row${existing ? ' (already exists: skipped)' : ''}`, async () => {
    if (existing) { console.log(`${ENTITY} already exists: ${JSON.stringify(existing)}`); return; }
    const audit0 = auditCount(ENTITY);
    await g.locator('#add_grdJqGrid').click();
    await dlg(g).waitFor({ timeout: 5000 });
    await dlg(g).locator('#printentity').fill(ENTITY);
    await dlg(g).locator('#description').fill(DESC);
    await dlg(g).locator('#sData').click();
    await page.waitForTimeout(3000);
    expect(await g.locator('.ui-jqdialog:visible').count()).toBe(0);
    const row = dbEntity(ENTITY);
    console.log('NEW ROW', JSON.stringify(row));
    expect(row).toMatchObject({ PrintEntity: ENTITY, Description: DESC });
    expect([0, false, 'N']).toContain(row.Active); // Active was not ticked
    const audit1 = auditCount(ENTITY);
    console.log(`X_PrintEntity rows for ${ENTITY}: ${audit0} -> ${audit1}`);
    expect(audit1).toBeGreaterThan(audit0);
    const last = sql(`select top 1 ChangeType, ChangeUser, ChangeReason from X_PrintEntity where PrintEntity = N'${ENTITY}' order by ChangeDateTime desc`)[0];
    console.log('AUDIT ROW', JSON.stringify(last));
  });

  await test.step('PE.161004.F.2.10 / F.2.5 / F.2.13: Edit by double click and by the pencil: the name is disabled; description and Active are editable', async () => {
    g = await filter('PrintEntity', 'Contains', ENTITY);
    expect(await rows(g)).toHaveLength(1);
    // the pencil is disabled until a row is selected
    await expect(g.locator('#edit_grdJqGrid')).toHaveClass(/ui-state-disabled/);
    await g.locator('tr.jqgrow').first().click();
    await expect(g.locator('#edit_grdJqGrid')).not.toHaveClass(/ui-state-disabled/);
    await g.locator('#edit_grdJqGrid').click();
    await dlg(g).waitFor({ timeout: 5000 });
    let fields = await dlg(g).locator('input[type=text]:visible, input[type=checkbox]:visible').evaluateAll((e) => e.map((x: any) => `${x.id}|dis=${x.disabled}`));
    expect(fields).toEqual(['printentity|dis=true', 'description|dis=false', 'active|dis=false']);
    await dlg(g).locator('#cData').click();
    await page.waitForTimeout(800);
    await g.locator('tr.jqgrow').first().dblclick();
    await dlg(g).waitFor({ timeout: 5000 });
    fields = await dlg(g).locator('input[type=text]:visible, input[type=checkbox]:visible').evaluateAll((e) => e.map((x: any) => `${x.id}|dis=${x.disabled}`));
    expect(fields).toEqual(['printentity|dis=true', 'description|dis=false', 'active|dis=false']);
    await dlg(g).locator('#cData').click();
  });

  await test.step('PE.161004.F.2.13 / F.2.14: edit Description and Active (on, then off again): saved and audited', async () => {
    const audit0 = auditCount(ENTITY);
    await g.locator('tr.jqgrow').first().dblclick();
    await dlg(g).waitFor({ timeout: 5000 });
    await dlg(g).locator('#description').fill(`${DESC} edited`);
    await dlg(g).locator('#active').check();
    await dlg(g).locator('#sData').click();
    await page.waitForTimeout(3000);
    let row = dbEntity(ENTITY);
    expect(row.Description).toBe(`${DESC} edited`);
    expect([1, true, 'Y']).toContain(row.Active);
    expect(await rows(g)).toEqual([expect.stringMatching(new RegExp(`^${ENTITY}.*edited.*Yes$`))]);
    // back: inactive and the original description (leave the entity INACTIVE)
    await g.locator('tr.jqgrow').first().dblclick();
    await dlg(g).waitFor({ timeout: 5000 });
    await dlg(g).locator('#description').fill(DESC);
    await dlg(g).locator('#active').uncheck();
    await dlg(g).locator('#sData').click();
    await page.waitForTimeout(3000);
    row = dbEntity(ENTITY);
    expect(row.Description).toBe(DESC);
    expect([0, false, 'N']).toContain(row.Active);
    const audit1 = auditCount(ENTITY);
    console.log(`X_PrintEntity rows for ${ENTITY} after two edits: ${audit0} -> ${audit1}`);
    expect(audit1).toBeGreaterThanOrEqual(audit0 + 2);
  });

  await test.step('PE.161004.F.2.9 (edit): Cancel in the Edit dialog discards the change', async () => {
    await g.locator('tr.jqgrow').first().dblclick();
    await dlg(g).waitFor({ timeout: 5000 });
    await dlg(g).locator('#description').fill('should not be saved');
    await dlg(g).locator('#cData').click();
    await page.waitForTimeout(1000);
    expect(dbEntity(ENTITY).Description).toBe(DESC);
  });
});
