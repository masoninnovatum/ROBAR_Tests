// Read Only on Items fields (requirements FDM.20261116.F.1.x): designate / clear Read Only for one field of a label type through Field Definitions Management, with the database state read back.
// Used by the Read Only specs so that none of them depends on a field that someone ticked earlier: each spec sets the state it needs and puts back the state it found.
import type { Browser, Frame } from '@playwright/test';
import { login, openMenuItem, findFrame } from './robar';
import * as dui from './dynamic-ui';
import { lit, sql } from '../API/api-support';

/** Read Only flag of an Items field of a label type, straight from the database. */
export function isReadOnly(labelType: string, fieldName: string): boolean {
  const r = sql<{ ro: boolean | number }>(`select ReadOnly ro from FieldDefs where LabelType=${lit(labelType)} and FileForm='items' and FieldName=${lit(fieldName)}`, `Read Only of ${fieldName} on ${labelType}`)[0];
  if (!r) throw new Error(`label type ${labelType} has no Items field ${fieldName}`);
  return r.ro === true || r.ro === 1;
}

async function openFieldDefs(browser: Browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page);
  await openMenuItem(page, 'Field Defs Management');
  const f: Frame = await findFrame(page, 'FieldDefs');
  await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
  await page.waitForTimeout(2500);
  return { ctx, page, f };
}

/**
 * Field Definitions Management: opens the field's Edit window for the label type, ticks or unticks Read Only and saves.
 * `sharename` is the field's replacement string (I_u2 for User Defined 2), `fieldName` its column (u2). Does nothing when the field is already in the wanted state.
 * Returns the state it found.
 */
export async function setReadOnly(browser: Browser, labelType: string, sharename: string, fieldName: string, on: boolean): Promise<boolean> {
  const was = isReadOnly(labelType, fieldName);
  if (was === on) return was;
  const { ctx, page, f } = await openFieldDefs(browser);
  try {
    await f.locator('#ddlLabelTypes').selectOption({ label: labelType }, { timeout: 5000 });
    await page.waitForTimeout(1500);
    await dui.clearCriteria(page, f);
    const rows = await dui.retrieve(page, f, 'ReplacementString', 'Exactly Matches', sharename);
    if (rows.length !== 1) throw new Error(`expected 1 field definition for ${sharename} on ${labelType}, got ${rows.length}`);
    await dui.selectGridRow(f, sharename);
    const d = await dui.openFormDialog(f, 'edit');
    const box = d.locator('#ReadOnly');
    if (!(await box.isEnabled())) throw new Error(`Read Only is not available on ${sharename}`);
    if (on) await box.check(); else await box.uncheck();
    await dui.submitForm(f);
    const err = await dui.formError(f);
    if (err) throw new Error(`Field Definitions refused the change: ${err}`);
    await page.waitForTimeout(1500);
  } finally {
    await ctx.close();
  }
  if (isReadOnly(labelType, fieldName) !== on) throw new Error(`Read Only of ${fieldName} on ${labelType} is not ${on} after saving`);
  return was;
}

/** One Field Definitions Management session on a label type: `edit(sharename)` opens the Edit window of a field (cancel / submit with dui.cancelForm / dui.submitForm on `f`). */
export async function fieldDefsSession(browser: Browser, labelType: string, user?: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  if (user) { const { loginAs, PASSWORD } = await import('./robar'); await loginAs(page, user, PASSWORD); } else { await login(page); }
  await openMenuItem(page, 'Field Defs Management');
  const f: Frame = await findFrame(page, 'FieldDefs');
  await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
  await page.waitForTimeout(2500);
  const labelTypes = (await f.locator('#ddlLabelTypes option').allInnerTexts()).map((x) => x.trim());
  const chosen = labelTypes.includes(labelType) ? labelType : undefined;
  if (chosen) {
    await f.locator('#ddlLabelTypes').selectOption({ label: chosen }, { timeout: 5000 });
    await page.waitForTimeout(1500);
    await dui.clearCriteria(page, f);
  }
  return {
    page, f, labelTypes, close: () => ctx.close(),
    async select(sharename: string): Promise<void> {
      const rows = await dui.retrieve(page, f, 'ReplacementString', 'Exactly Matches', sharename);
      if (rows.length !== 1) throw new Error(`expected 1 field definition for ${sharename}, got ${rows.length}`);
      await dui.selectGridRow(f, sharename);
    },
    async edit(sharename: string) { await this.select(sharename); return dui.openFormDialog(f, 'edit'); },
  };
}

/** Database view of one Items field definition. */
export function fieldRow(labelType: string, fieldName: string, form = 'items') {
  return sql<{ ro: boolean | number; dd: boolean | number; lang: string; caption: string }>(
    `select ReadOnly ro, IsDropDown dd, isnull(DropDownLanguage,'') lang, isnull(CurrentCaption,'') caption from FieldDefs where LabelType=${lit(labelType)} and FileForm=${lit(form)} and FieldName=${lit(fieldName)}`,
    `${fieldName} of ${labelType}`)[0];
}
export const on = (v: boolean | number | undefined) => v === true || v === 1;
