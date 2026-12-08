// Informal testing 2026-12-02: Campaign Manager Phase III (Read Only fields on Item Edit, Mass Item Update, Items API). Label type CLROLtP1, item CLROEXI4 (u2 = "CL INF Stored", u3 = "CL INF Plain").
// Needs the field definitions state left by FD_10 / FD_15 (Read Only on u2, u15, u20, u21, Item Number, Version Number, Label Type, Sterile Method of CLROLtP1).
import { test } from '@playwright/test';
import { CLAPINoApi01, CLINF, CLROAll01, CLROCIV1, CLROCNI2, CLROEXI4, CLROITR1, CLROLtF1, CLROLtP1, CLRONoEdit01, CLROTplP1a } from '../../support/fixtures';
import type { Page } from '@playwright/test';
import { login, loginAs, openMenuItem, findFrame, PASSWORD } from '../../support/robar';
import * as cm from '../../support/campaign-manager';
import { http, labelNameOf, setGroupProcess, lt as hasLt } from '../../API/api-support';
import { run, sql, freshLogin } from './informal-support';

test.use({ actionTimeout: 20_000 });
const AREA = 'Campaign Manager' as const;
const LT = CLROLtP1;
const ITEM = CLROEXI4;
const EMPTY_ITEM = CLROITR1;
const APPROVED_ITEM = CLROCIV1;

type St = Record<string, { dis: boolean; val: string }>;

/** Reads every visible Item Edit input by walking through the tabs; leaves the Other tab selected. */
async function gather(page: Page): Promise<St> {
  const out: St = {};
  const tabs = await page.locator('#groups ul a').allInnerTexts();
  for (const tName of tabs) {
    await page.locator('#groups ul a', { hasText: tName }).first().click();
    await page.waitForTimeout(400);
    const st = await page.locator('input[name^="u"], select[name^="u"]').evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => [(e as HTMLInputElement).name, (e as HTMLInputElement).disabled, (e as HTMLInputElement).value] as const));
    for (const [n, d, v] of st) out[n] = { dis: d, val: v };
  }
  return out;
}
const showTab = async (page: Page, name: string) => { await page.locator('#groups ul a', { hasText: name }).first().click(); await page.waitForTimeout(500); };
const dbItem = (item: string, labelType = LT, extra = `and isnull(ApprovedBy,'')=''`) => sql(`select isnull(u2,''), isnull(u3,''), isnull(Description,'') from Items where ItemNumber='${item}' and LabelType='${labelType}' ${extra}`)[0];
const saveItem = (page: Page) => Promise.all([page.waitForResponse((r) => r.url().includes('/items/') && r.request().method() === 'POST', { timeout: 20_000 }), page.locator('button:has-text("Save")').first().click()]);

test('Campaign Manager: Read Only informal tests', async ({ page, browser }) => {
  test.setTimeout(3_600_000);
  const stored = dbItem(ITEM);
  console.log('start state', JSON.stringify(stored));

  await run(page, { id: 'CM-01', area: AREA, kind: 'Positive', req: 'CM.20261116.F.1.1', title: 'Item Edit shows Read Only fields greyed out, with the stored value (user who may edit items)',
    did: 'Logged in as a test user who has the right to edit items, opened an Unapproved item whose label type has Read Only fields, and looked at the Other, Basic and User tabs.',
    expected: 'Fields marked Read Only are greyed out and still show their stored value. Fields that are not Read Only can still be typed into.' }, async (t) => {
    await freshLogin(page, CLROAll01);
    await cm.goToItem(page, ITEM, LT);
    const st = await gather(page);
    t.check(st.u2?.dis === true && st.u2.val === stored[0], `"User Defined 2" is greyed out and shows its stored value "${st.u2?.val}".`, `"User Defined 2": disabled=${st.u2?.dis}, value "${st.u2?.val}" (stored "${stored[0]}").`);
    t.check(st.u15?.dis === true && st.u20?.dis === true && st.u21?.dis === true, 'The three fields that were already Read Only (Temperature and two more) are greyed out too.', `u15/u20/u21 disabled: ${st.u15?.dis}/${st.u20?.dis}/${st.u21?.dis}.`);
    t.check(st.u3?.dis === false && st.u4?.dis === false, 'Fields that are not Read Only ("User Defined 3", "User Defined 4") can still be edited.', 'A field that is not Read Only is greyed out.');
    await showTab(page, 'Other'); await t.shot(page, 'Other tab: "User Defined 2" greyed out with its value; "User Defined 3" and "4" editable');
    await showTab(page, 'Basic'); await t.shot(page, 'Basic tab: two Read Only fields greyed out');
    await showTab(page, 'User'); await t.shot(page, 'User tab: the Read Only "Temperature" field greyed out');
  });

  await run(page, { id: 'CM-02', area: AREA, kind: 'Positive', req: 'CM.20261116.F.1.1', title: 'Item Edit shows Read Only fields greyed out for a user who may NOT edit items',
    did: 'Logged in as a test user without the right to edit items and opened the same Unapproved item.',
    expected: 'The Read Only field is displayed greyed out with its stored value, just as for the editing user.' }, async (t) => {
    await freshLogin(page, CLRONoEdit01);
    await cm.goToItem(page, ITEM, LT);
    const cont = page.locator('button:has-text("Continue")');
    if (await cont.count()) { t.observe('Item Edit first showed a message that the page is being edited by another user (the earlier test session still held the item). Pressed Continue to see the item.'); await t.shot(page, 'Message shown because another user still had the item open'); await cont.first().click(); await page.waitForTimeout(1000); }
    const st = await gather(page);
    t.check(st.u2?.dis === true && st.u2.val === stored[0], `"User Defined 2" is greyed out and shows "${st.u2?.val}".`, `"User Defined 2": disabled=${st.u2?.dis}, value "${st.u2?.val}".`);
    const saveBtn = page.locator('button:has-text("Save")');
    const saveEnabled = (await saveBtn.count()) > 0 && (await saveBtn.first().isEnabled({ timeout: 3000 }).catch(() => false));
    t.info(`The Save button is ${saveEnabled ? 'available' : 'not available'} for this user.`);
    await showTab(page, 'Other'); await t.shot(page, 'Item Edit for the user without edit rights: Read Only field greyed out with its value');
  });

  await run(page, { id: 'CM-03', area: AREA, kind: 'Positive', req: 'CM.20261116.F.1.2', title: 'Saving an item does not change the Read Only value',
    did: 'Opened the Unapproved item as the editing user, changed "User Defined 3" and the Description (not Read Only) and pressed Save, then compared the database. Then put the values back.',
    expected: 'The changes to the normal fields are saved; the Read Only field keeps exactly its old value.' }, async (t) => {
    await freshLogin(page, CLROAll01);
    await cm.goToItem(page, ITEM, LT);
    await showTab(page, 'Other');
    await page.locator('input[name="u3"]').fill('CL INF Plain 2');
    const desc0 = stored[2];
    await page.locator('input[name="txtDescription"]').fill(`${desc0} (informal)`);
    await t.shot(page, 'Before Save: "User Defined 3" and Description changed, "User Defined 2" greyed out');
    const [resp] = await saveItem(page);
    await page.waitForTimeout(2000);
    t.check(resp.status() === 200, 'Save succeeded.', `Save returned status ${resp.status()}.`);
    const a = dbItem(ITEM);
    t.check(a[0] === stored[0], `The Read Only value is still "${a[0]}".`, `The Read Only value changed from "${stored[0]}" to "${a[0]}".`);
    t.check(a[1] === 'CL INF Plain 2' && a[2].endsWith('(informal)'), 'The normal fields were saved.', `Normal fields not saved: u3 "${a[1]}", Description "${a[2]}".`);
    await t.shot(page, 'After Save: the item page with the Read Only value unchanged');
    await cm.goToItem(page, ITEM, LT);
    await showTab(page, 'Other');
    await page.locator('input[name="u3"]').fill(stored[1]);
    await page.locator('input[name="txtDescription"]').fill(desc0);
    await saveItem(page); await page.waitForTimeout(2000);
    const b = dbItem(ITEM);
    t.check(b[0] === stored[0] && b[1] === stored[1] && b[2] === desc0, 'Values put back to the starting state.', `Restore mismatch: ${JSON.stringify(b)}.`);
  });

  await run(page, { id: 'CM-04', area: AREA, kind: 'Regression', req: 'FDM.20261116.F.1.1 (Note)', title: 'Item Number, Version Number and Label Type behave as before even when marked Read Only',
    did: 'With Version Number marked Read Only in Field Definitions (and Item Number and Label Type too, if the previous step was run), opened Item Edit and looked at the Item Number, Version and Label Type at the top of the page.',
    expected: 'They are shown exactly as before and the item opens as usual (these three are accepted in Field Definitions but not applied in Item Edit).' }, async (t) => {
    await freshLogin(page, CLROAll01);
    await cm.goToItem(page, ITEM, LT);
    const head = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    t.check(/Item Number:\s*CLROEXI4/.test(head) && /Version:\s*0/.test(head) && /Label Type:\s*CLROLtP1/.test(head), 'Item Number, Version and Label Type are displayed normally.', 'The header of the page is not as expected.');
    const flagged = sql(`select FieldName from FieldDefs where LabelType='${LT}' and FileForm='items' and ReadOnly=1 and FieldName in ('ItemNumber','VersionNumber','LabelType') order by 1`).map((r) => r[0]);
    t.info(`Marked Read Only in Field Definitions at the time: ${flagged.join(', ') || 'none'}.`);
    const cont4 = page.locator('button:has-text("Continue")');
    if (await cont4.count()) { t.observe('A message appeared that another user still had the item open (left over from the previous test); it was dismissed with Continue.'); await cont4.first().click(); await page.waitForTimeout(800); }
    await t.shot(page, 'Item Edit header (Item Number, Version, Label Type) shown normally');
  });

  await run(page, { id: 'CM-05', area: AREA, kind: 'Regression', title: 'An Approved item looks the same as before',
    did: 'Opened an Approved item of the same label type and looked at all tabs.',
    expected: 'An approved item is locked as it always was: every field is greyed out and the stored values are shown.' }, async (t) => {
    await freshLogin(page, CLROAll01);
    await cm.goToItem(page, APPROVED_ITEM, LT);
    const st = await gather(page);
    const open = Object.entries(st).filter(([, v]) => !v.dis).map(([k]) => k);
    t.check(open.length === 0, 'Every field on the Approved item is greyed out.', `These fields are editable on an Approved item: ${open.join(', ')}.`);
    await showTab(page, 'Other'); await t.shot(page, 'Approved item: all fields locked, as before');
  });

  await run(page, { id: 'CM-06', area: AREA, kind: 'Exploratory', req: 'CM.20261116.F.1.1', title: 'An empty Read Only field cannot be typed into',
    did: 'Opened an Unapproved item whose Read Only field is empty, clicked into the greyed-out field and tried to type.',
    expected: 'Nothing can be typed; the field stays empty.' }, async (t) => {
    await freshLogin(page, CLROAll01);
    await cm.goToItem(page, EMPTY_ITEM, LT);
    await showTab(page, 'Other');
    const u2 = page.locator('input[name="u2"]');
    t.check(await u2.isDisabled(), 'The empty Read Only field is greyed out.', 'The empty Read Only field is editable.');
    await u2.click({ force: true }).catch(() => {});
    await page.keyboard.type('typed text');
    t.check((await u2.inputValue()) === '', 'Typing did nothing: the field is still empty.', `The field now holds "${await u2.inputValue()}".`);
    await t.shot(page, 'Empty Read Only field after trying to type into it');
  });

  await run(page, { id: 'CM-07', area: AREA, kind: 'Exploratory', req: 'FDM.20261116.F.1.2', title: 'The same field is editable on a label type where it is NOT Read Only',
    did: 'Opened an Unapproved item of a different test label type (where "User Defined 2" is not marked Read Only) and looked at the same field.',
    expected: 'The field is editable there: Read Only applies only to the label type it was set on.' }, async (t) => {
    await freshLogin(page, CLROAll01);
    await cm.goToItem(page, CLROCNI2, CLROLtF1);
    await showTab(page, 'Other');
    const u2 = page.locator('input[name="u2"]');
    t.check(await u2.isEnabled(), 'On the other label type the field can be edited.', 'The field is greyed out on a label type where Read Only was not set.');
    await t.shot(page, 'Same field on another label type: editable');
  });

  // ---------- Mass Item Update (seed user)
  const miu = async (field: 'u2' | 'u3', value: string) => {
    await freshLogin(page); await openMenuItem(page, 'Campaign Manager'); const cmFrame = await findFrame(page, 'campaignmanager'); await page.waitForTimeout(1000);
    await cm.retrieveAndSelectItem(page, cmFrame, ITEM);
    await cm.startBulkAction(page, cmFrame, 'massitemupdate');
    const opts = await cmFrame.locator('#UpdateField0 option').evaluateAll((os) => os.map((o) => [(o as HTMLOptionElement).value, (o as HTMLOptionElement).text]));
    return { cmFrame, opts, pick: opts.find(([v, tx]) => v === field || tx === (field === 'u2' ? 'User Defined 2' : 'User Defined 3')) };
  };

  await run(page, { id: 'CM-08', area: AREA, kind: 'Positive', req: 'CM.20261116.F.1.5', title: 'Mass Item Update does not change a Read Only field',
    did: 'Selected the Unapproved item in Campaign Manager and started Mass Item Update. Looked for the Read Only field in the list of fields; if it was offered, tried to change it and submitted the job.',
    expected: 'The Read Only field is not changed (it is either not offered, or the update is refused/skipped).' }, async (t) => {
    const { cmFrame, opts, pick } = await miu('u2', 'CL INF MIU');
    t.info(`The Mass Item Update field list has ${opts.length} entries.`);
    await t.shot(page, 'Mass Item Update form for the Unapproved item');
    if (!pick) {
      t.check(true, 'The Read Only field "User Defined 2" is not offered in the Mass Item Update field list.', '');
    } else {
      t.info(`The Read Only field is offered in the list as "${pick[1]}"; trying to change it.`);
      const res = await cm.submitJob(page, cmFrame, { jobDescription: 'Informal Read Only mass update', comment: 'Informal test', extraFields: async (fr) => { await fr.selectOption('#UpdateField0', pick[0]); await fr.fill('#NewValue0', 'CL INF MIU'); } });
      t.info(`Job submit result: ${JSON.stringify(res).slice(0, 250)}`);
      await page.waitForTimeout(4000);
      await t.shot(page, 'After submitting the Mass Item Update for the Read Only field');
    }
    t.check(dbItem(ITEM)[0] === stored[0], `The stored value of "User Defined 2" is still "${dbItem(ITEM)[0]}".`, `The Read Only value changed to "${dbItem(ITEM)[0]}".`);
  });

  await run(page, { id: 'CM-09', area: AREA, kind: 'Regression', req: 'CM.20261116.F.1.5', title: 'Mass Item Update still changes a normal (not Read Only) field',
    did: 'Ran Mass Item Update on the same item for "User Defined 3" (not Read Only) with a new value, then checked the item and put the value back.',
    expected: 'The normal field is changed; the Read Only field is untouched.' }, async (t) => {
    const { cmFrame, pick } = await miu('u3', 'CL INF MIU u3');
    if (!pick) { t.check(false, '', 'User Defined 3 is not offered in the Mass Item Update list.'); return; }
    const res = await cm.submitJob(page, cmFrame, { jobDescription: 'Informal normal field mass update', comment: 'Informal test', extraFields: async (fr) => { await fr.selectOption('#UpdateField0', pick[0]); await fr.fill('#NewValue0', 'CL INF MIU u3'); } });
    t.check(res?.Success === true, 'The job was accepted.', `The job result was ${JSON.stringify(res).slice(0, 200)}.`);
    await page.waitForTimeout(4000);
    await t.shot(page, 'After the Mass Item Update of the normal field');
    const a = dbItem(ITEM);
    t.check(a[1] === 'CL INF MIU u3', 'The normal field has the new value.', `The normal field holds "${a[1]}".`);
    t.check(a[0] === stored[0], 'The Read Only field is unchanged.', `The Read Only field changed to "${a[0]}".`);
    await freshLogin(page, CLROAll01);
    await cm.goToItem(page, ITEM, LT);
    await showTab(page, 'Other');
    await page.locator('input[name="u3"]').fill(stored[1]);
    await saveItem(page); await page.waitForTimeout(2000);
    t.info(`Put the value back: "${dbItem(ITEM)[1]}".`);
  });

  // ---------- Items API
  let apiOpen = false;
  try {
    apiOpen = hasLt(`LT_${LT}`);
    if (!apiOpen) { await setGroupProcess(browser, `LT_${LT}`, true); apiOpen = true; console.log('granted LT_CLROLtP1 to CLAPIGrp (restored at the end)'); }
  } catch (e) { console.log('API security setup failed', String(e).slice(0, 200)); }
  const granted = apiOpen;
  const labelName = sql(`select LabelName from Items where ItemNumber='${ITEM}' and LabelType='${LT}' and isnull(ApprovedBy,'')=''`)[0][0];
  const apiRec = (attrs: Array<{ shareName: string; value: string }>) => [{ itemNumber: ITEM, labelType: LT, labelName, description: stored[2], attributes: attrs }];

  await run(page, { id: 'CM-10', area: AREA, kind: 'Positive', req: 'CM.20261116.F.1.3', title: 'An external update (Items API) can write a Read Only field',
    did: 'Sent an Items API update for the Unapproved item that sets the Read Only field "User Defined 2" to a new value, then checked the database and opened the item.',
    expected: 'The API accepts the update and writes the value; Item Edit then shows the new value, still greyed out.' }, async (t) => {
    if (!granted) throw new Error('the API test user has no access to the label type (security setup failed)');
    const r = await http('POST', 'Items/CreateOrUpdate', { body: apiRec([{ shareName: 'I_u2', value: 'CL INF API Value' }]) });
    t.info(`API answer: status ${r.status}, ${JSON.stringify(r.json?.results?.[0] ?? r.json).slice(0, 200)}`);
    t.check(r.status === 200 && r.json?.success === true && r.json?.results?.[0]?.success === true, 'The API accepted the update.', `The API refused: ${r.text.slice(0, 200)}`);
    t.check(dbItem(ITEM)[0] === 'CL INF API Value', 'The database now holds the value sent by the API.', `The database holds "${dbItem(ITEM)[0]}".`);
    await freshLogin(page, CLROAll01);
    await cm.goToItem(page, ITEM, LT);
    await showTab(page, 'Other');
    t.check(await page.locator('input[name="u2"]').isDisabled(), 'Item Edit shows the new value and the field is still greyed out.', 'The field is editable in Item Edit.');
    await t.shot(page, 'Item Edit after the API update: new value shown, field greyed out');
  });

  await run(page, { id: 'CM-11', area: AREA, kind: 'Regression', req: 'CM.20261116.F.1.3', title: 'An external update of a normal field works and leaves the Read Only field alone',
    did: 'Sent an Items API update that sets only "User Defined 3" (not Read Only), then checked both fields.',
    expected: 'The normal field changes; the Read Only value written in the previous test is unchanged.' }, async (t) => {
    if (!granted) throw new Error('the API test user has no access to the label type (security setup failed)');
    const r = await http('POST', 'Items/CreateOrUpdate', { body: apiRec([{ shareName: 'I_u3', value: 'CL INF API u3' }]) });
    t.check(r.status === 200 && r.json?.results?.[0]?.success === true, 'The API accepted the update.', `The API refused: ${r.text.slice(0, 200)}`);
    const a = dbItem(ITEM);
    t.check(a[1] === 'CL INF API u3', 'The normal field has the new value.', `The normal field holds "${a[1]}".`);
    t.check(a[0] === 'CL INF API Value', 'The Read Only field kept its value.', `The Read Only field is "${a[0]}".`);
    await freshLogin(page, CLROAll01);
    await cm.goToItem(page, ITEM, LT);
    await showTab(page, 'Other');
    await t.shot(page, 'Item Edit after the second API update');
  });

  await run(page, { id: 'CM-12', area: AREA, kind: 'Negative', title: 'An external update of a Read Only field on an item the caller may not use is refused',
    did: 'Sent the same Items API update with a valid user who has no access to this label type (security removed again).',
    expected: 'The update is refused and the stored value does not change.' }, async (t) => {
    const before = dbItem(ITEM)[0];
    const r = await http('POST', 'Items/CreateOrUpdate', { body: apiRec([{ shareName: 'I_u2', value: 'CL INF API DENIED' }]), user: CLAPINoApi01 });
    t.info(`API answer: status ${r.status}, ${r.text.slice(0, 200)}`);
    t.check(!(r.status === 200 && r.json?.results?.[0]?.success === true), 'The update was refused.', 'The update was accepted for a user without API rights.');
    t.check(dbItem(ITEM)[0] === before, 'The stored value did not change.', `The stored value changed to "${dbItem(ITEM)[0]}".`);
  });

  // ---------- restore API security and item values
  try { if (granted) { await setGroupProcess(browser, `LT_${LT}`, false); console.log('restored LT_CLROLtP1 on CLAPIGrp'); } } catch (e) { console.log('API security restore failed', String(e).slice(0, 200)); }

  await run(page, { id: 'CM-13', area: AREA, kind: 'Exploratory', req: 'FDM.20261116.F.1.1 (Note)', title: 'Create New Item still works when Item Number, Version Number and Label Type are marked Read Only',
    did: 'Created a brand-new item of the test label type from Campaign Manager, looked at the new item, filled the template and description and saved it.',
    expected: 'The item is created and saved without problems; its Read Only field is greyed out (the item is Unapproved) and empty.' }, async (t) => {
    const itemNumber = CLINF + Date.now().toString().slice(-6);
    await freshLogin(page); await openMenuItem(page, 'Campaign Manager'); const cmFrame = await findFrame(page, 'campaignmanager'); await page.waitForTimeout(1000);
    await cmFrame.click('#btnCreateNew');
    await cmFrame.waitForSelector('#txtItemNumber', { state: 'visible' });
    await cmFrame.fill('#txtItemNumber', itemNumber);
    await cmFrame.selectOption('#ddlLabelType', LT);
    await cmFrame.click('.ui-dialog-buttonpane button:has-text("Submit")');
    const ef = await findFrame(page, 'items/edit');
    await ef.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(800);
    await ef.locator('#groups ul a').filter({ hasText: 'Other' }).first().click();
    await page.waitForTimeout(500);
    t.check(await ef.locator('input[name="u2"]').isDisabled(), 'On the brand-new item the Read Only field is greyed out.', 'The Read Only field is editable on the new item.');
    await t.shot(page, `New item ${itemNumber}: Read Only field greyed out and empty`);
    await ef.selectOption('select[name="txtTemplateName"]', CLROTplP1a);
    await ef.fill('input[name="txtDescription"]', 'Informal Read Only test item');
    await ef.click('button:has-text("Save")');
    await page.waitForTimeout(2000);
    const row = sql(`select ItemNumber, LabelName from Items where ItemNumber='${itemNumber}' and LabelType='${LT}'`)[0];
    t.check(!!row, `The new item ${itemNumber} was saved with template ${row?.[1]}.`, 'The new item was not saved.');
    await t.shot(page, 'The new item after Save');
  });
});
