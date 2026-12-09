// Field Definitions Management: designating an Items field Read Only (requirements FDM.20261116.F.1.1 - F.1.3 and the Note on Item Number / Version Number / Label Type). Headless, TST703.
// The Item Edit effect of the setting is checked in tests/Campaign-Manager/Item_Edit_Read_Only_Field.spec.ts; this spec covers the Field Definitions side:
//   * Read Only is available (and off by default) on a text field, a whole-number field and on Item Number / Version Number / Label Type; it is not available on a Containers field
//   * Submit saves it (re-opening shows it ticked), Cancel and tick-then-untick save nothing, Drop Down + language + Read Only save together, other settings (caption) of a Read Only field stay editable
//   * Version Number accepts it without an error; Read Only on one label type changes no other label type; a user without the maintain right cannot edit
// Uses the test label type CLROLtP1 (tests/DITs/Test-Data). Starting states of the fields it touches (User Defined 2 / 3 / 4, Version Number) are read first and put back in a finally block; no item is needed.
import { test, expect } from '@playwright/test';
import { CLROLtP1, CLROLtP2, CLRONoFdMaint01 } from '../support/fixtures';
import * as dui from '../support/dynamic-ui';
import { fieldDefsSession, fieldRow, on } from '../support/read-only-field';
import { sql, lit } from '../API/api-support';

test.use({ actionTimeout: 20_000 });

const LT = CLROLtP1;
const roElsewhere = () => Number(sql<{ n: number }>(`select count(*) n from FieldDefs where FileForm='items' and ReadOnly=1 and LabelType<>${lit(LT)}`, 'Read Only fields of the other label types')[0].n);

type Fd = ReturnType<typeof fieldDefsSession> extends Promise<infer T> ? T : never;
const ro = (d: any) => d.locator('#ReadOnly');

/** Brings one field to the wanted Read Only / Drop Down / caption state through its Edit window (only when the database differs). */
async function setField(s: Fd, share: string, name: string, want: { ro?: boolean; dd?: boolean; caption?: string }): Promise<void> {
  const now = fieldRow(LT, name);
  if ((want.ro === undefined || on(now.ro) === want.ro) && (want.dd === undefined || on(now.dd) === want.dd) && (want.caption === undefined || now.caption === want.caption)) return;
  const d = await s.edit(share);
  if (want.ro !== undefined) { if (want.ro) await ro(d).check(); else await ro(d).uncheck(); }
  if (want.dd !== undefined) { if (want.dd) await d.locator('#IsDropDown').check(); else await d.locator('#IsDropDown').uncheck(); }
  if (want.caption !== undefined) await d.locator('#CurrentCaption').fill(want.caption);
  await dui.submitForm(s.f);
  const err = await dui.formError(s.f).catch(() => '');
  if (err) throw new Error(`Field Definitions refused the change of ${share}: ${err}`);
  await s.page.waitForTimeout(1500);
}

test('Field Definitions: designating an Items field Read Only', async ({ browser }) => {
  test.setTimeout(1_800_000);
  test.skip(sql(`select 1 x from FieldDefs where LabelType=${lit(LT)} and FileForm='items'`).length === 0, 'precondition: tests/DITs/Test-Data must have created the test label type with its field definitions');
  const fields: Array<[string, string]> = [['I_u2', 'u2'], ['I_u3', 'u3'], ['I_u4', 'u4'], ['I_Ver', 'VersionNumber']];
  const original = Object.fromEntries(fields.map(([, n]) => [n, { ...fieldRow(LT, n) }]));
  const elsewhere0 = roElsewhere();
  const s = await fieldDefsSession(browser, LT);

  try {
    await test.step('the four fields used here start with Read Only and Drop Down off', async () => {
      for (const [share, name] of fields) await setField(s, share, name, { ro: false, dd: false });
      for (const [, name] of fields) expect(on(fieldRow(LT, name).ro), `${name} Read Only off`).toBe(false);
    });

    await test.step('Read Only is available and off on a text field, a whole-number field, Item Number, Version Number and Label Type (F.1.1)', async () => {
      for (const share of ['I_u2', 'I_Pkg', 'I_Num', 'I_Ver', 'I_Ltype']) {
        const d = await s.edit(share);
        expect(await ro(d).isEnabled(), `Read Only available on ${share}`).toBe(true);
        if (share === 'I_u2' || share === 'I_Pkg') expect(await ro(d).isChecked(), `${share} starts unticked`).toBe(false);
        await dui.cancelForm(s.f);
      }
    });

    await test.step('Read Only is not available on a Containers field (the setting applies to Items fields only)', async () => {
      const d = await s.edit('C_Lot');
      expect(await ro(d).isEnabled()).toBe(false);
      await dui.cancelForm(s.f);
    });

    await test.step('Submit saves Read Only; re-opening the field shows it ticked (F.1.2)', async () => {
      let d = await s.edit('I_u2');
      await ro(d).check();
      await dui.submitForm(s.f);
      await expect.poll(() => on(fieldRow(LT, 'u2').ro), { timeout: 10_000 }).toBe(true);
      d = await s.edit('I_u2');
      expect(await ro(d).isChecked()).toBe(true);
      await dui.cancelForm(s.f);
    });

    await test.step('Cancel saves nothing; ticking and unticking before Submit leaves it off', async () => {
      let d = await s.edit('I_u4');
      await ro(d).check();
      await dui.cancelForm(s.f);
      expect(on(fieldRow(LT, 'u4').ro), 'Cancel saved nothing').toBe(false);
      d = await s.edit('I_u4');
      expect(await ro(d).isChecked(), 'the field re-opens unticked').toBe(false);
      await ro(d).check(); await ro(d).uncheck();
      await dui.submitForm(s.f);
      await s.page.waitForTimeout(1500);
      expect(on(fieldRow(LT, 'u4').ro), 'tick then untick then Submit').toBe(false);
    });

    await test.step('Drop Down, a Drop Down Language and Read Only are saved together on one field (F.1.3)', async () => {
      const d = await s.edit('I_u3');
      await d.locator('#IsDropDown').check();
      await s.page.waitForTimeout(500);
      await d.locator('#DropDownLanguage').selectOption({ label: 'English' }).catch(() => {});
      await ro(d).check();
      await dui.submitForm(s.f);
      await expect.poll(() => { const r = fieldRow(LT, 'u3'); return `${on(r.ro)}/${on(r.dd)}/${r.lang}`; }, { timeout: 10_000 }).toBe('true/true/English');
      await setField(s, 'I_u3', 'u3', { ro: false, dd: false });
      const r = fieldRow(LT, 'u3');
      expect([on(r.ro), on(r.dd)], 'put back').toEqual([false, false]);
      if (r.lang) test.info().annotations.push({ type: 'observation', description: `after unticking Drop Down the language stays stored as "${r.lang}"` });
    });

    await test.step('Version Number accepts Read Only without an error (Note on F.1.1)', async () => {
      const d = await s.edit('I_Ver');
      await ro(d).check();
      await dui.submitForm(s.f);
      expect(await dui.formError(s.f).catch(() => ''), 'no error message').toBe('');
      await expect.poll(() => on(fieldRow(LT, 'VersionNumber').ro), { timeout: 10_000 }).toBe(true);
    });

    await test.step('other settings of a Read Only field can still be changed: the caption', async () => {
      const cap0 = fieldRow(LT, 'u2').caption;
      await setField(s, 'I_u2', 'u2', { caption: 'CL Read Only caption' });
      let r = fieldRow(LT, 'u2');
      expect([r.caption, on(r.ro)]).toEqual(['CL Read Only caption', true]);
      await setField(s, 'I_u2', 'u2', { caption: cap0 });
      r = fieldRow(LT, 'u2');
      expect([r.caption, on(r.ro)], 'caption put back, Read Only still on').toEqual([cap0, true]);
    });

    await test.step('Read Only on this label type changed no other label type', async () => {
      expect(roElsewhere(), 'Read Only fields of the other label types').toBe(elsewhere0);
    });
  } finally {
    // every touched field goes back to the state it was found in
    for (const [share, name] of fields) { const o = original[name]; await setField(s, share, name, { ro: on(o.ro), dd: on(o.dd), caption: o.caption }); }
    await s.close();
  }

  await test.step('a user without the maintain-field-definitions right cannot edit a field (no Edit button)', async () => {
    const u = await fieldDefsSession(browser, LT, CLRONoFdMaint01);
    try {
      const useLt = u.labelTypes.includes(LT);
      if (!useLt) { await u.f.locator('#ddlLabelTypes').selectOption({ label: '(Default)' }); await u.page.waitForTimeout(1500); await dui.clearCriteria(u.page, u.f); }
      await u.select(useLt ? 'I_u2' : 'I_Num');
      expect(await dui.navEnabled(u.f, 'edit'), 'Edit disabled for this user').toBe(false);
    } finally { await u.close(); }
  });

  await test.step('a label type without field definitions of its own is not offered (nothing to tick Read Only on)', async () => {
    if (sql(`select 1 x from FieldDefs where LabelType=${lit(CLROLtP2)}`).length > 0) { test.info().annotations.push({ type: 'not checked', description: 'the second test label type has field definitions here' }); return; }
    const u = await fieldDefsSession(browser, LT);
    try { expect(u.labelTypes).not.toContain(CLROLtP2); } finally { await u.close(); }
  });
});
