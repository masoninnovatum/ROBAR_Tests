// Mass Item Update with a field designated Read Only in Field Definitions (requirement CM.20261116.F.1.5). Headless, TST703, seed user. Depends on no item or field state left by anyone else:
//   1. a new CLROMiu* item is created on the test label type (u2 and u3 typed in and saved)
//   2. Field Definitions Management: Read Only is designated on User Defined 2 of that label type (the field's starting state is remembered and put back in a finally block)
//   3. Mass Item Update on the item: the job for u2 leaves the stored value as it was (live: the field is still LISTED, the job completes without a message), the job for u3 changes u3 and leaves u2 alone
// Needs label type CLROLtP1 with the template CLROTplP1a (tests/DITs/Test-Data). Creates one item per run (items cannot be deleted).
import { test, expect } from '@playwright/test';
import type { Frame, Page } from '@playwright/test';
import { CLROLtP1, CLROMiu, CLROTplP1a } from '../support/fixtures';
import * as cm from '../support/campaign-manager';
import { isReadOnly, setReadOnly } from '../support/read-only-field';
import { sql, lit } from '../API/api-support';

test.use({ actionTimeout: 20_000 });
const LT = CLROLtP1;

const dbItem = (item: string) => sql<{ u2: string; u3: string }>(`select isnull(u2,'') u2, isnull(u3,'') u3 from Items where ItemNumber=${lit(item)} and LabelType=${lit(LT)}`)[0];

/** Selects the item in a fresh Campaign Manager grid and opens the Mass Item Update job form. */
async function openMassUpdate(page: Page, item: string): Promise<{ cmFrame: Frame; options: string[][] }> {
  await page.context().clearCookies(); // the login form is only shown when no session is left from the previous step
  await page.goto('about:blank');
  const cmFrame = await cm.openCampaignManager(page);
  await cm.retrieveAndSelectItem(page, cmFrame, item);
  await cm.startBulkAction(page, cmFrame, 'massitemupdate');
  const options = await cmFrame.locator('#UpdateField0 option').evaluateAll((os) => os.map((o) => [(o as HTMLOptionElement).value, (o as HTMLOptionElement).text]));
  return { cmFrame, options };
}
const submitUpdate = (page: Page, cmFrame: Frame, field: string, value: string, label: string) =>
  cm.submitJob(page, cmFrame, { jobDescription: label, comment: 'Read Only field test', extraFields: async (fr) => { await fr.selectOption('#UpdateField0', field); await fr.fill('#NewValue0', value); } });

test('Mass Item Update: a field designated Read Only is not changed, a normal field of the same item is', async ({ browser, page }) => {
  test.setTimeout(1_200_000);
  const stamp = Date.now().toString().slice(-6);
  const ITEM = `${CLROMiu}${stamp}`;
  const u2Value = `CL RO stored ${stamp}`;
  test.skip(sql(`select 1 x from Labels where LabelType=${lit(LT)} and LabelName=${lit(CLROTplP1a)}`).length === 0, 'precondition: tests/DITs/Test-Data must have created the label type and its template');
  const startedReadOnly = isReadOnly(LT, 'u2');

  try {
    await test.step('a new item with values in u2 and u3 (u2 is not Read Only yet)', async () => {
      await setReadOnly(browser, LT, 'I_u2', 'u2', false);
      const cmFrame = await cm.openCampaignManager(page);
      const { editFrame } = await cm.createItem(page, cmFrame, { labelType: LT, template: CLROTplP1a, itemNumber: ITEM, description: `Read Only mass update test ${stamp}` });
      await editFrame.locator('#groups ul a', { hasText: 'Other' }).first().click();
      await editFrame.locator('input[name="u2"]').fill(u2Value);
      await editFrame.locator('input[name="u3"]').fill('CL RO plain');
      await editFrame.locator('button:has-text("Save")').click();
      await expect.poll(() => dbItem(ITEM)?.u2, { timeout: 20_000 }).toBe(u2Value);
      await page.goto('about:blank');
    });

    await test.step('Field Definitions: Read Only is designated on User Defined 2', async () => {
      await setReadOnly(browser, LT, 'I_u2', 'u2', true);
      expect(isReadOnly(LT, 'u2')).toBe(true);
    });

    await test.step('the Mass Item Update job for u2: the stored value stays as it was (CM.20261116.F.1.5)', async () => {
      const { cmFrame, options } = await openMassUpdate(page, ITEM);
      const u2 = options.find(([v]) => v === 'u2');
      test.info().annotations.push({ type: 'Read Only u2 offered in the Mass Item Update list', description: u2 ? `yes ("${u2[1]}")` : 'no' });
      if (u2) {
        const res = await submitUpdate(page, cmFrame, 'u2', 'CL RO MIU u2', 'Read Only field mass update');
        test.info().annotations.push({ type: 'job answer', description: JSON.stringify(res).slice(0, 200) });
        await page.waitForTimeout(5000);
      }
      expect(dbItem(ITEM).u2, 'the Read Only value is unchanged').toBe(u2Value);
    });

    await test.step('the job for a normal field (u3) changes it and leaves u2 alone', async () => {
      const { cmFrame, options } = await openMassUpdate(page, ITEM);
      expect(options.some(([v]) => v === 'u3'), 'User Defined 3 is offered').toBe(true);
      const res = await submitUpdate(page, cmFrame, 'u3', 'CL RO MIU u3', 'Normal field mass update');
      expect(res?.Success, JSON.stringify(res).slice(0, 200)).toBe(true);
      await expect.poll(() => dbItem(ITEM).u3, { timeout: 30_000 }).toBe('CL RO MIU u3');
      expect(dbItem(ITEM).u2, 'u2 untouched').toBe(u2Value);
    });
  } finally {
    await setReadOnly(browser, LT, 'I_u2', 'u2', startedReadOnly); // the field is left as it was found
  }
});
