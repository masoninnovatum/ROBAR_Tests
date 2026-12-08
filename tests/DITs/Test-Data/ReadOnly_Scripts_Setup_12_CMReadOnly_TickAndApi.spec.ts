// Test data for CM_ReadOnly-1.39 (2026-12-02): new build installed -> (1) tick Read Only on u2 (RO1) of label type CLROLtP1,
// (2) send the Items API update to CLROEXI3 (ITM3: Original "CL RO Original" -> Updated "CL RO Updated"), temporary LT_CLROLtP1 grant on CLAPIGrp restored afterwards.
// Idempotent: skips what is already done. Env: ROBAR_BASE_URL / ROBAR_DB_NAME for another environment.
import { test } from '@playwright/test';
import { CLROEXI3, CLROLtP1 } from '../../support/fixtures';
import { loginAs, openMenuItem, findFrame, PASSWORD } from '../../support/robar';
import * as dui from '../../support/dynamic-ui';
import { http, setGroupProcess, lt as hasLt, labelNameOf } from '../../API/api-support';
import { sql } from '../Informal/informal-support';

const LT = CLROLtP1;
const ITEM = CLROEXI3;
const UPDATED = 'CL RO Updated';
test.use({ actionTimeout: 20_000 });

test('CM_ReadOnly-1.39 data: tick Read Only on u2 and send the Items API update', async ({ page, browser }) => {
  test.setTimeout(480_000);
  const ro = () => sql(`select ReadOnly from FieldDefs where LabelType='${LT}' and FileForm='items' and FieldName='u2'`)[0]?.[0];
  console.log('u2 ReadOnly before =', ro());
  if (ro() !== '1') {
    const { USERNAME } = await import('../../support/robar');
    await page.context().clearCookies();
    await page.goto('about:blank');
    await loginAs(page, USERNAME, PASSWORD);
    await openMenuItem(page, 'Field Defs Management');
    const f = await findFrame(page, 'FieldDefs');
    await f.locator('#ddlLabelTypes').waitFor({ timeout: 20_000 });
    await page.waitForTimeout(2500);
    await f.locator('#ddlLabelTypes').selectOption({ label: LT });
    await page.waitForTimeout(1500);
    while ((await f.locator('.criteriaFilter-Filter').count()) > 0) {
      await f.locator('.criteriaFilter-Filter span:has-text("Remove"), .criteriaFilter-Filter a:has-text("Remove")').first().click({ timeout: 5000 });
      await page.waitForTimeout(400);
    }
    await f.locator('#txtResultLimit').evaluate((el) => { const i = el as HTMLInputElement; i.value = '1000'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
    await dui.retrieve(page, f, 'ReplacementString', 'Exactly Matches', 'I_u2');
    await dui.selectGridRow(f, 'I_u2');
    const d = await dui.openFormDialog(f, 'edit');
    await d.locator('#ReadOnly').check();
    await dui.submitForm(f);
    await page.waitForTimeout(1500);
  }
  console.log('u2 ReadOnly after =', ro());
  if (ro() !== '1') throw new Error('Read Only was not saved on u2');

  // Items API update of ITM3 (only if not done yet)
  const cur = sql(`select isnull(u2,''), isnull(Description,''), LabelName from Items where ItemNumber='${ITEM}' and LabelType='${LT}' and isnull(ApprovedBy,'')=''`)[0];
  console.log('ITM3 now', JSON.stringify(cur));
  if (cur[0] === UPDATED) { console.log('API update already done'); return; }
  let granted = false;
  try {
    if (!hasLt(`LT_${LT}`)) { await setGroupProcess(browser, `LT_${LT}`, true); granted = true; console.log('granted LT_CLROLtP1 to CLAPIGrp'); }
    const labelName = cur[2] || labelNameOf(LT);
    const r = await http('POST', 'Items/CreateOrUpdate', { body: [{ itemNumber: ITEM, labelType: LT, labelName, description: cur[1], attributes: [{ shareName: 'I_u2', value: UPDATED }] }] });
    console.log('API', r.status, JSON.stringify(r.json?.results?.[0] ?? r.json ?? r.text).slice(0, 300));
    if (r.status !== 200 || r.json?.results?.[0]?.success !== true) throw new Error('API update refused');
  } finally {
    if (granted) { await setGroupProcess(browser, `LT_${LT}`, false); console.log('restored LT_CLROLtP1 on CLAPIGrp'); }
  }
  console.log('ITM3 u2 =', sql(`select u2 from Items where ItemNumber='${ITEM}' and LabelType='${LT}'`)[0][0]);
  console.log('X_Items', JSON.stringify(sql(`select ChangeDateTime, u2 from X_Items where ItemNumber='${ITEM}' order by ChangeDateTime`)));
  console.log('LT grant after =', hasLt(`LT_${LT}`));
});
