// Items API update of a field designated Read Only in Field Definitions (requirement CM.20261116.F.1.3). Headless, TST703, CL API fixture users. Depends on no item or field state left by anyone else:
//   1. an item CLROApi<stamp> is created through the API (Items/CreateOrUpdate) on the test label type with values in u2 and u3
//   2. Field Definitions Management: Read Only is designated on User Defined 2 (its starting state is remembered and put back in afterAll)
//   3. an external update writes the Read Only u2 (the API is not blocked) and Item Edit shows the new value greyed out; an update of u3 leaves u2 alone; a valid user without API rights cannot write it
// The label type is granted to the CL group CLAPIGrp (LT_CLROLtP1) through Security Management for the run and taken away again in afterAll. Needs the label type CLROLtP1 with the template CLROTplP1a (tests/DITs/Test-Data).
import { test, expect } from '@playwright/test';
import { CLROAll01, CLROApi, CLROLtP1, CLROTplP1a } from '../support/fixtures';
import { loginAs, PASSWORD } from '../support/robar';
import * as cm from '../support/campaign-manager';
import { isReadOnly, setReadOnly } from '../support/read-only-field';
import { NO_API_USER } from './api-fixtures';
import { http, lit, lt, setGroupProcess, sql, useEvidence } from './api-support';

test.use({ actionTimeout: 20_000 });

const LT = CLROLtP1;
const LT_PROCESS = `LT_${LT}`;
const stamp = Date.now().toString().slice(-6);
const ITEM = `${CLROApi}${stamp}`;
const dbItem = () => sql<{ u2: string; u3: string }>(`select isnull(u2,'') u2, isnull(u3,'') u3 from Items where ItemNumber=${lit(ITEM)} and LabelType=${lit(LT)}`)[0];
const update = (attrs: Array<{ shareName: string; value: string }>, user?: string) =>
  http('POST', 'Items/CreateOrUpdate', { body: [{ itemNumber: ITEM, labelType: LT, labelName: CLROTplP1a, description: `Read Only API test ${stamp}`, attributes: attrs }], ...(user ? { user } : {}), title: `CreateOrUpdate ${ITEM} ${attrs.map((a) => a.shareName).join(',')}` });

let granted = false;
let startedReadOnly = false;
let ready = false;
const u2Value = `CL RO stored ${stamp}`;

test.describe.configure({ mode: 'serial' });
test.describe('Items API: field designated Read Only', () => {
  useEvidence('Items_ReadOnly');
  test.setTimeout(300_000);

  test.beforeAll(async ({ browser }) => {
    test.skip(sql(`select 1 x from Labels where LabelType=${lit(LT)} and LabelName=${lit(CLROTplP1a)}`).length === 0, 'precondition: tests/DITs/Test-Data must have created the label type and its template');
    startedReadOnly = isReadOnly(LT, 'u2');
    if (!lt(LT_PROCESS)) granted = await setGroupProcess(browser, LT_PROCESS, true);
    await setReadOnly(browser, LT, 'I_u2', 'u2', false);
    const r = await update([{ shareName: 'I_u2', value: u2Value }, { shareName: 'I_u3', value: 'CL RO plain' }]);
    if (r.status !== 200 || r.json?.results?.[0]?.success !== true) throw new Error(`setup: the item was not created: ${r.status} ${r.text.slice(0, 300)}`);
    await setReadOnly(browser, LT, 'I_u2', 'u2', true);
    ready = true;
  });

  test.afterAll(async ({ browser }) => {
    if (ready || isReadOnly(LT, 'u2') !== startedReadOnly) await setReadOnly(browser, LT, 'I_u2', 'u2', startedReadOnly);
    if (granted) await setGroupProcess(browser, LT_PROCESS, false);
  });

  test('an external update writes the Read Only field; Item Edit shows it greyed out (F.1.3)', async ({ browser }) => {
    expect(dbItem().u2, 'the item starts with the value from the creating call').toBe(u2Value);
    const value = `CL RO API u2 ${stamp}`;
    const r = await update([{ shareName: 'I_u2', value }]);
    expect(r.status).toBe(200);
    expect(r.json?.success, r.text.slice(0, 300)).toBe(true);
    expect(r.json?.results?.[0]?.success, r.text.slice(0, 300)).toBe(true);
    expect(dbItem().u2, 'the database holds the value sent by the API').toBe(value);
    const ctx = await browser.newContext();
    try {
      const page = await ctx.newPage();
      await loginAs(page, CLROAll01, PASSWORD);
      await cm.goToItem(page, ITEM, LT);
      const busy = page.locator('button:has-text("Continue")');
      if (await busy.count()) { await busy.first().click(); await page.waitForTimeout(800); }
      await page.locator('#groups ul a', { hasText: 'Other' }).first().click();
      const u2 = page.locator('input[name="u2"]');
      expect(await u2.inputValue(), 'Item Edit shows the new value').toBe(value);
      expect(await u2.isDisabled(), 'and the field is greyed out').toBe(true);
    } finally { await ctx.close(); }
  });

  test('an external update of a normal field leaves the Read Only value alone (F.1.3)', async () => {
    const before = dbItem().u2;
    const value = `CL RO API u3 ${stamp}`;
    const r = await update([{ shareName: 'I_u3', value }]);
    expect(r.status).toBe(200);
    expect(r.json?.results?.[0]?.success, r.text.slice(0, 300)).toBe(true);
    expect(dbItem().u3).toBe(value);
    expect(dbItem().u2, 'the Read Only value is unchanged').toBe(before);
  });

  test('a valid user without API rights cannot write the Read Only field', async () => {
    const before = dbItem().u2;
    const r = await update([{ shareName: 'I_u2', value: 'CL RO API denied' }], NO_API_USER);
    expect(r.status === 200 && r.json?.results?.[0]?.success === true, `refused (status ${r.status})`).toBe(false);
    expect(dbItem().u2, 'the stored value did not change').toBe(before);
  });
});
