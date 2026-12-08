// Informal testing 2026-12-02: Field Definitions Management Phase II (Read Only on Items fields). Playground label type CLROLtF2. Everything is restored in the restore spec.
import { test } from '@playwright/test';
import { CLROLtFD, CLROLtP1, CLROLtP2, CLRONoFdMaint01 } from '../../support/fixtures';
import type { Frame, Locator, Page } from '@playwright/test';
import { login, loginAs, openMenuItem, findFrame, PASSWORD } from '../../support/robar';
import * as dui from '../../support/dynamic-ui';
import { run, sql, freshLogin } from './informal-support';

const LT = CLROLtP1;
const AREA = 'Field Definitions' as const;

async function openFD(page: Page, user?: string): Promise<Frame> {
  await freshLogin(page, user);
  await openMenuItem(page, 'Field Defs Management');
  const f = await findFrame(page, 'FieldDefs');
  await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
  await page.waitForTimeout(2500);
  return f;
}
async function pickLT(page: Page, f: Frame, lt: string): Promise<void> {
  await f.locator('#ddlLabelTypes').selectOption({ label: lt }, { timeout: 5000 });
  await page.waitForTimeout(1500);
  while ((await f.locator('.criteriaFilter-Filter').count()) > 0) {
    await f.locator('.criteriaFilter-Filter span:has-text("Remove"), .criteriaFilter-Filter a:has-text("Remove")').first().click({ timeout: 5000 });
    await page.waitForTimeout(400);
  }
  await f.locator('#txtResultLimit').evaluate((el) => { const i = el as HTMLInputElement; i.value = '1000'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
}
async function openField(page: Page, f: Frame, sharename: string): Promise<Locator> {
  const rows = await dui.retrieve(page, f, 'ReplacementString', 'Exactly Matches', sharename);
  if (rows.length !== 1) throw new Error(`expected 1 row for ${sharename}, got ${rows.length}`);
  await dui.selectGridRow(f, sharename);
  return dui.openFormDialog(f, 'edit');
}
const ro = (d: Locator) => d.locator('#ReadOnly');
const fieldRow = (fieldName: string) => sql(`select ReadOnly, IsDropDown, isnull(DropDownLanguage,''), CurrentCaption from FieldDefs where LabelType='${LT}' and FileForm='items' and FieldName='${fieldName}'`)[0];
const roTotal = () => Number(sql(`select count(*) from FieldDefs where FileForm='items' and ReadOnly=1`)[0][0]);

test('Field Definitions: Read Only informal tests', async ({ page }) => {
  test.setTimeout(3_600_000);
  const before = roTotal();
  const dd0 = fieldRow('ItemNumberA');

  await run(page, { id: 'FD-01', area: AREA, kind: 'Positive', req: 'FDM.20261116.F.1.1', title: 'Read Only can be selected on an ordinary text field',
    did: 'Opened Field Definitions Management, chose the label type used for testing (CLROLtP1), opened the definition of a plain text field ("User Defined 2") and looked at the Read Only checkbox.',
    expected: 'The Read Only checkbox is available (not greyed out) and is not ticked yet.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    const d = await openField(page, f, 'I_u2');
    t.check(await ro(d).isEnabled(), 'The Read Only checkbox is available on the text field.', 'The Read Only checkbox is greyed out on a text field.');
    t.check(!(await ro(d).isChecked()), 'It starts unticked.', 'It was already ticked.');
    await t.shot(page, 'Edit window of the text field: Read Only is available');
    await dui.cancelForm(f);
  });

  await run(page, { id: 'FD-02', area: AREA, kind: 'Positive', req: 'FDM.20261116.F.1.1', title: 'Read Only can be selected on a whole-number field (a different Field Type)',
    did: 'Opened the definition of the "Package Code" field, which holds a whole number instead of text, and looked at the Read Only checkbox.',
    expected: 'The Read Only checkbox is available, whatever the Field Type is.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    const d = await openField(page, f, 'I_Pkg');
    t.info(`Field Type shown in the window: ${(await d.innerText()).match(/Field Type\s+(\S+)/)?.[1] ?? '?'}`);
    t.check(await ro(d).isEnabled(), 'The Read Only checkbox is available on the whole-number field.', 'The Read Only checkbox is greyed out on the whole-number field.');
    await t.shot(page, 'Edit window of the whole-number field: Read Only is available');
    await dui.cancelForm(f);
  });

  await run(page, { id: 'FD-03', area: AREA, kind: 'Positive', req: 'FDM.20261116.F.1.3', title: 'Read Only can be selected on a Drop Down field that has a language chosen',
    did: 'Opened the "Sterile Method" field, which has Drop Down ticked and a Drop Down Language selected, and looked at the Read Only checkbox.',
    expected: 'Read Only is still available even though Drop Down and a language are set.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    const d = await openField(page, f, 'I_Sterile');
    t.check(await d.locator('#IsDropDown').isChecked(), 'Drop Down is ticked on this field.', 'Drop Down is not ticked, so this test does not prove what it should.');
    t.info(`Drop Down Language selected: ${await d.locator('#DropDownLanguage').evaluate((e) => (e as HTMLSelectElement).selectedOptions[0]?.text ?? '')}`);
    t.check(await ro(d).isEnabled(), 'The Read Only checkbox is available.', 'The Read Only checkbox is greyed out on a Drop Down field with a language.');
    await t.shot(page, 'Drop Down field with a language: Read Only is available');
    await dui.cancelForm(f);
  });

  await run(page, { id: 'FD-04', area: AREA, kind: 'Positive', req: 'FDM.20261116.F.1.1 (Note)', title: 'Read Only is accepted for Item Number, Version Number and Label Type',
    did: 'Opened the definitions of Item Number, Version Number and Label Type one after the other and looked at the Read Only checkbox.',
    expected: 'The checkbox is available on all three (the requirement says Field Definitions accepts the setting for these, even though Item Edit and Mass Item Update ignore it).' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    for (const [share, name] of [['I_Num', 'Item Number'], ['I_Ver', 'Version Number'], ['I_Ltype', 'Label Type']]) {
      const d = await openField(page, f, share);
      t.check(await ro(d).isEnabled(), `${name}: the Read Only checkbox is available.`, `${name}: the Read Only checkbox is greyed out.`);
      await t.shot(page, `${name}: Read Only is available`);
      await dui.cancelForm(f);
    }
  });

  await run(page, { id: 'FD-05', area: AREA, kind: 'Positive', req: 'FDM.20261116.F.1.2', title: 'Ticking Read Only and pressing Submit saves the setting',
    did: 'Ticked Read Only on the text field "User Defined 2", pressed Submit, then re-opened the same field and checked the database.',
    expected: 'The window closes, the field shows Read Only ticked when re-opened, and the database holds the new setting.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    let d = await openField(page, f, 'I_u2');
    await ro(d).check();
    await t.shot(page, 'Read Only ticked, before pressing Submit');
    await dui.submitForm(f);
    await page.waitForTimeout(1500);
    t.check(fieldRow('u2')[0] === '1', 'The database now has Read Only = on for this field.', `The database still shows Read Only = ${fieldRow('u2')[0]}.`);
    d = await openField(page, f, 'I_u2');
    t.check(await ro(d).isChecked(), 'Re-opening the field shows Read Only ticked.', 'Re-opening the field shows Read Only unticked.');
    await t.shot(page, 'Field re-opened: Read Only is still ticked');
    await dui.cancelForm(f);
  });

  await run(page, { id: 'FD-06', area: AREA, kind: 'Negative', req: 'FDM.20261116.F.1.2', title: 'Ticking Read Only and pressing Cancel does not save anything',
    did: 'Ticked Read Only on "User Defined 3", pressed Cancel instead of Submit, then re-opened the field and checked the database.',
    expected: 'Nothing is saved: the field shows Read Only unticked and the database is unchanged.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    let d = await openField(page, f, 'I_u3');
    await ro(d).check();
    await t.shot(page, 'Read Only ticked, about to press Cancel');
    await dui.cancelForm(f);
    t.check(fieldRow('u3')[0] === '0', 'The database still has Read Only = off.', 'The database changed even though Cancel was pressed.');
    d = await openField(page, f, 'I_u3');
    t.check(!(await ro(d).isChecked()), 'Re-opening shows Read Only unticked.', 'Re-opening shows Read Only ticked.');
    await t.shot(page, 'Field re-opened: Read Only is not ticked');
    await dui.cancelForm(f);
  });

  await run(page, { id: 'FD-07', area: AREA, kind: 'Positive', req: 'FDM.20261116.F.1.3', title: 'Read Only on a Drop Down field keeps its Drop Down and language',
    did: 'Ticked Read Only on the "Sterile Method" Drop Down field (language Spanish) and pressed Submit. Compared the Drop Down and language settings before and after.',
    expected: 'Read Only is saved and the Drop Down tick and the language are exactly as before.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    const d = await openField(page, f, 'I_Sterile');
    await ro(d).check();
    await t.shot(page, 'Drop Down field with Read Only ticked, before Submit');
    await dui.submitForm(f);
    await page.waitForTimeout(1500);
    const a = fieldRow('ItemNumberA');
    t.check(a[0] === '1', 'Read Only was saved.', 'Read Only was not saved.');
    t.check(a[1] === dd0[1] && a[2] === dd0[2], `Drop Down (${a[1] === '1' ? 'on' : 'off'}) and language (${a[2]}) are unchanged.`, `Drop Down/language changed from ${dd0[1]}/${dd0[2]} to ${a[1]}/${a[2]}.`);
    const d2 = await openField(page, f, 'I_Sterile');
    t.check((await ro(d2).isChecked()) && (await d2.locator('#IsDropDown').isChecked()), 'Re-opened: both Read Only and Drop Down are ticked.', 'Re-opened: the ticks are not as expected.');
    await t.shot(page, 'Re-opened: Read Only and Drop Down both ticked, language kept');
    await dui.cancelForm(f);
  });

  await run(page, { id: 'FD-08', area: AREA, kind: 'Positive', req: 'FDM.20261116.F.1.1 (Note)', title: 'Read Only on Version Number is accepted and saved',
    did: 'Ticked Read Only on the Version Number field and pressed Submit (the Item Edit side of this is checked in the Campaign Manager tests).',
    expected: 'Field Definitions accepts and saves the setting without an error.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    const d = await openField(page, f, 'I_Ver');
    await ro(d).check();
    await dui.submitForm(f);
    await page.waitForTimeout(1500);
    const err = await dui.formError(f).catch(() => '');
    t.check(!err, 'No error message was shown.', `An error was shown: ${err}`);
    t.check(fieldRow('VersionNumber')[0] === '1', 'The database now has Read Only = on for Version Number.', 'The setting was not saved.');
    await dui.retrieve(page, f, 'ReplacementString', 'Exactly Matches', 'I_Ver');
    await t.shot(page, 'Field list after saving Read Only on Version Number');
  });

  await run(page, { id: 'FD-09', area: AREA, kind: 'Regression', title: 'Other settings of a Read Only field can still be changed (caption)',
    did: 'Changed the caption of the Read Only field "User Defined 2" to a new text, pressed Submit, checked it, then changed it back.',
    expected: 'The caption change saves, Read Only stays ticked, and changing it back works too.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    let d = await openField(page, f, 'I_u2');
    await d.locator('#CurrentCaption').fill('CL Informal Caption');
    await dui.submitForm(f);
    await page.waitForTimeout(1500);
    let r = fieldRow('u2');
    t.check(r[3] === 'CL Informal Caption' && r[0] === '1', 'The new caption was saved and Read Only stayed on.', `Caption "${r[3]}", Read Only ${r[0]}.`);
    await t.shot(page, 'Field list showing the new caption');
    d = await openField(page, f, 'I_u2');
    await d.locator('#CurrentCaption').fill('User Defined 2');
    await dui.submitForm(f);
    await page.waitForTimeout(1500);
    r = fieldRow('u2');
    t.check(r[3] === 'User Defined 2' && r[0] === '1', 'The caption was put back and Read Only is still on.', `Caption "${r[3]}", Read Only ${r[0]}.`);
  });

  await run(page, { id: 'FD-10', area: AREA, kind: 'Regression', title: 'Fields that are not Items fields still cannot be made Read Only',
    did: 'Opened a field from the Containers form ("Lot Number") instead of an Items field and looked at the Read Only checkbox.',
    expected: 'The Read Only checkbox stays greyed out, as before. The new feature only applies to Items fields.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    const d = await openField(page, f, 'C_Lot');
    const enabled = await ro(d).isEnabled();
    t.check(!enabled, 'The Read Only checkbox is greyed out on a Containers field.', 'The Read Only checkbox is available on a Containers field.');
    await t.shot(page, 'Containers field: Read Only is greyed out');
    await dui.cancelForm(f);
  });

  await run(page, { id: 'FD-11', area: AREA, kind: 'Negative', title: 'A user without the "maintain field definitions" right cannot change Read Only',
    did: 'Logged in as a test user who may open Field Definitions but has no right to maintain them, selected the Read Only field and looked for a way to edit it.',
    expected: 'The Edit button is not usable, so Read Only cannot be changed by this user.' }, async (t) => {
    const f = await openFD(page, CLRONoFdMaint01);
    const labelTypes = (await f.locator('#ddlLabelTypes option').allInnerTexts()).map((x) => x.trim());
    const lt = labelTypes.includes(LT) ? LT : '(Default)';
    t.info(`This user sees the label type "${lt}" in the list.`);
    await pickLT(page, f, lt);
    const share = lt === LT ? 'I_u2' : 'I_Num';
    const rows = await dui.retrieve(page, f, 'ReplacementString', 'Exactly Matches', share);
    t.check(rows.length === 1, 'The field is listed.', `The field was not listed (${rows.length} rows).`);
    if (rows.length === 1) {
      await dui.selectGridRow(f, share);
      const enabled = await dui.navEnabled(f, 'edit');
      t.check(!enabled, 'The Edit button is disabled for this user.', 'The Edit button is enabled for a user without the right.');
    }
    await t.shot(page, 'Field selected, the Edit button is not usable');
  });

  await run(page, { id: 'FD-12', area: AREA, kind: 'Exploratory', title: 'Read Only on one label type does not leak to other label types',
    did: 'After ticking Read Only on three fields of the test label type, looked at the same field on a second test label type, and counted how many Read Only fields exist in total in the database.',
    expected: 'The second label type is unaffected, and the total grew by exactly the three fields ticked here.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, CLROLtFD);
    const d = await openField(page, f, 'I_u2');
    t.check(!(await ro(d).isChecked()), 'The same field on the other label type is not Read Only.', 'The other label type shows Read Only ticked.');
    await t.shot(page, 'Same field on a different label type: Read Only is not ticked');
    await dui.cancelForm(f);
    const now = roTotal();
    t.check(now - before === 3, `Total Read Only Items fields in the system went from ${before} to ${now} (+3: User Defined 2, Sterile Method, Version Number).`, `Total went from ${before} to ${now}, expected +3.`);
  });

  await run(page, { id: 'FD-13', area: AREA, kind: 'Exploratory', title: 'Changing your mind before Submit: tick then untick leaves the setting off',
    did: 'Ticked Read Only on "User Defined 4", unticked it again, pressed Submit, and checked the database.',
    expected: 'Read Only is still off.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    const d = await openField(page, f, 'I_u4');
    await ro(d).check(); await ro(d).uncheck();
    await dui.submitForm(f);
    await page.waitForTimeout(1500);
    t.check(fieldRow('u4')[0] === '0', 'Read Only is still off in the database.', 'Read Only was saved as on.');
    await t.shot(page, 'Field list after Submit');
  });

  await run(page, { id: 'FD-14', area: AREA, kind: 'Exploratory', title: 'Tick Drop Down, pick a language and tick Read Only on a field that had neither',
    did: 'On "User Defined 3" ticked Drop Down, chose a Drop Down Language and ticked Read Only in the same edit, pressed Submit. Then put it all back.',
    expected: 'Everything is saved together; putting it back (unticking both) also works.' }, async (t) => {
    const f = await openFD(page); await pickLT(page, f, LT);
    let d = await openField(page, f, 'I_u3');
    await d.locator('#IsDropDown').check();
    await page.waitForTimeout(500);
    await d.locator('#DropDownLanguage').selectOption({ label: 'English' }).catch(() => {});
    await ro(d).check();
    await t.shot(page, 'Drop Down, language and Read Only all ticked together');
    await dui.submitForm(f);
    await page.waitForTimeout(1500);
    let r = fieldRow('u3');
    t.check(r[0] === '1' && r[1] === '1', `Saved together: Read Only ${r[0] === '1' ? 'on' : 'off'}, Drop Down ${r[1] === '1' ? 'on' : 'off'}, language "${r[2]}".`, `Saved as Read Only ${r[0]}, Drop Down ${r[1]}, language "${r[2]}".`);
    d = await openField(page, f, 'I_u3');
    await ro(d).uncheck();
    await d.locator('#IsDropDown').uncheck();
    await dui.submitForm(f);
    await page.waitForTimeout(1500);
    r = fieldRow('u3');
    t.check(r[0] === '0' && r[1] === '0', `Put back: Read Only ${r[0] === '1' ? 'on' : 'off'}, Drop Down ${r[1] === '1' ? 'on' : 'off'}, language "${r[2]}".`, `After putting back: Read Only ${r[0]}, Drop Down ${r[1]}.`);
    if (r[2]) t.observe(`After unticking Drop Down the language is still stored as "${r[2]}" (it started empty).`);
  });

  await run(page, { id: 'FD-15', area: AREA, kind: 'Negative', title: 'A label type without its own field definitions cannot have Read Only set',
    did: 'Looked in the Label Type list of Field Definitions Management for a test label type that has no field definitions of its own.',
    expected: 'It is not offered in the list, so there is nothing to tick Read Only on (it must first be created through "Create New Field Definitions").' }, async (t) => {
    const f = await openFD(page);
    const lts = (await f.locator('#ddlLabelTypes option').allInnerTexts()).map((x) => x.trim());
    t.check(!lts.includes(CLROLtP2), 'The label type without field definitions is not in the list.', 'The label type without definitions is in the list.');
    await t.shot(page, 'Field Definitions Management screen (the label type list has only label types with definitions)');
  });
});
