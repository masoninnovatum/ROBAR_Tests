// Item Edit with a Read Only field (requirements FDM.20261116.F.1.1, CM.20261116.F.1.1 / F.1.2 and the Note on Item Number / Version Number / Label Type). Headless, TST703.
// The spec builds what it needs and depends on no item or field state left by anyone else:
//   1. Field Definitions Management: User Defined 2 (I_u2) of the test label type is made NOT Read Only (its starting state is remembered)
//   2. Campaign Manager: a new item is created on that label type; u2 and u3 are typed in and saved (u2 is editable at this point)
//   3. Field Definitions Management: Read Only is ticked on u2 - Item Edit now shows u2 greyed out with the stored value, u3 stays editable, for a user who may edit items and one who may not
//   4. Save changes u3 and the Description but not u2; a second new item shows an empty greyed-out u2 that cannot be typed into; Item Number / Version / Label Type are shown as usual
//   5. Read Only is unticked again: u2 of the first item is editable again. The starting state of the field is restored in a finally block.
// Needs: label type CLROLtP1 with the template CLROTplP1a, users CLROAll01 (may edit items) and CLRONoEdit01 (may not) - built by tests/DITs/Test-Data. Creates two CLROEdit* items per run (items cannot be deleted).
import { test, expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { CLROAll01, CLROEdit, CLROLtP1, CLRONoEdit01, CLROTplP1a } from '../support/fixtures';
import { loginAs, PASSWORD } from '../support/robar';
import * as cm from '../support/campaign-manager';
import { isReadOnly, setReadOnly } from '../support/read-only-field';
import { sql, lit } from '../API/api-support';

test.use({ actionTimeout: 20_000 });

const LT = CLROLtP1;
type Field = { dis: boolean; val: string };

const dbItem = (item: string) => sql<{ u2: string; u3: string; d: string }>(`select isnull(u2,'') u2, isnull(u3,'') u3, isnull(Description,'') d from Items where ItemNumber=${lit(item)} and LabelType=${lit(LT)}`)[0];

async function session(browser: Browser, user: string): Promise<{ page: Page; close: () => Promise<void> }> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await loginAs(page, user, PASSWORD);
  return { page, close: () => ctx.close() };
}
const showTab = async (page: Page, name: string) => { await page.locator('#groups ul a', { hasText: name }).first().click(); await page.waitForTimeout(500); };
async function gather(page: Page): Promise<Record<string, Field>> {
  const out: Record<string, Field> = {};
  for (const tab of await page.locator('#groups ul a').allInnerTexts()) {
    await showTab(page, tab);
    const rows = await page.locator('input[name^="u"], select[name^="u"]').evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => [(e as HTMLInputElement).name, (e as HTMLInputElement).disabled, (e as HTMLInputElement).value] as const));
    for (const [n, d, v] of rows) out[n] = { dis: d, val: v };
  }
  return out;
}
async function openItem(page: Page, item: string) {
  await cm.goToItem(page, item, LT);
  const busy = page.locator('button:has-text("Continue")'); // "being edited by another user" when an earlier session still holds the item
  if (await busy.count()) { await busy.first().click(); await page.waitForTimeout(800); }
}
const saveItem = async (page: Page) => {
  const out = await Promise.all([page.waitForResponse((r) => r.url().includes('/items/') && r.request().method() === 'POST', { timeout: 20_000 }), page.locator('button:has-text("Save")').first().click()]);
  await page.waitForLoadState('networkidle').catch(() => {}); // the page reloads itself (selectedTab=...): wait before navigating again
  await page.waitForTimeout(2000);
  return out;
};

test('Item Edit: a field designated Read Only in Field Definitions cannot be edited', async ({ browser, page }) => {
  test.setTimeout(1_200_000);
  const stamp = Date.now().toString().slice(-6);
  const A = `${CLROEdit}${stamp}A`, B = `${CLROEdit}${stamp}B`;
  const hasTemplate = sql(`select 1 x from Labels where LabelType=${lit(LT)} and LabelName=${lit(CLROTplP1a)}`).length > 0;
  test.skip(!hasTemplate, 'precondition: tests/DITs/Test-Data must have created the label type and its template');
  const startedReadOnly = isReadOnly(LT, 'u2');
  const flagged = sql<{ f: string }>(`select FieldName f from FieldDefs where LabelType=${lit(LT)} and FileForm='items' and ReadOnly=1`).map((r) => r.f);
  const marked = flagged.filter((n) => ['ItemNumber', 'VersionNumber', 'LabelType'].includes(n));
  const u2Value = `CL RO stored ${stamp}`, u3Value = `CL RO plain ${stamp}`;

  try {
    await test.step('Field Definitions: User Defined 2 of the label type is not Read Only', async () => {
      await setReadOnly(browser, LT, 'I_u2', 'u2', false);
      expect(isReadOnly(LT, 'u2')).toBe(false);
    });

    await test.step('Campaign Manager: a new item is created and u2 / u3 are filled in; u2 is editable before it is designated Read Only', async () => {
      const cmFrame = await cm.openCampaignManager(page);
      const { editFrame } = await cm.createItem(page, cmFrame, { labelType: LT, template: CLROTplP1a, itemNumber: A, description: `Read Only field test ${stamp}` });
      await editFrame.locator('#groups ul a', { hasText: 'Other' }).first().click();
      expect(await editFrame.locator('input[name="u2"]').isEnabled(), 'u2 editable while it is not Read Only').toBe(true);
      await editFrame.locator('input[name="u2"]').fill(u2Value);
      await editFrame.locator('input[name="u3"]').fill(u3Value);
      await editFrame.locator('button:has-text("Save")').click();
      await expect.poll(() => dbItem(A)?.u2, { timeout: 20_000 }).toBe(u2Value);
      expect(dbItem(A).u3).toBe(u3Value);
      await page.goto('about:blank'); // leave Item Edit: an open edit session holds the item and the next users would get it read-only
      await page.waitForTimeout(1500);
    });

    await test.step('Field Definitions: Read Only is designated on User Defined 2 (FDM.20261116.F.1.1)', async () => {
      await setReadOnly(browser, LT, 'I_u2', 'u2', true);
      expect(isReadOnly(LT, 'u2')).toBe(true);
    });

    await test.step('Item Edit, user who may edit items: u2 is greyed out with its stored value; u3 and u4 stay editable (CM.20261116.F.1.1)', async () => {
      const s = await session(browser, CLROAll01);
      try {
        await openItem(s.page, A);
        const f = await gather(s.page);
        expect(f.u2?.dis, 'User Defined 2 cannot be edited').toBe(true);
        expect(f.u2?.val, 'it still shows the stored value').toBe(u2Value);
        expect(f.u3?.dis, 'User Defined 3 (not Read Only) is editable').toBe(false);
        expect(f.u4?.dis, 'User Defined 4 (not Read Only) is editable').toBe(false);
      } finally { await s.close(); }
    });

    await test.step('Item Edit, user who may NOT edit items: u2 is displayed greyed out with its stored value', async () => {
      const s = await session(browser, CLRONoEdit01);
      try {
        await openItem(s.page, A);
        const f = await gather(s.page);
        expect(f.u2?.dis).toBe(true);
        expect(f.u2?.val).toBe(u2Value);
      } finally { await s.close(); }
    });

    await test.step('Save changes u3 and the Description but not the Read Only value (CM.20261116.F.1.2)', async () => {
      const s = await session(browser, CLROAll01);
      try {
        await openItem(s.page, A);
        await showTab(s.page, 'Other');
        await s.page.locator('input[name="u3"]').fill(`${u3Value} 2`);
        await s.page.locator('input[name="txtDescription"]').fill(`Read Only field test ${stamp} edited`);
        const [resp] = await saveItem(s.page);
        expect(resp.status()).toBe(200);
        await expect.poll(() => dbItem(A).u3, { timeout: 15_000 }).toBe(`${u3Value} 2`);
        expect(dbItem(A).u2, 'the Read Only value is untouched').toBe(u2Value);
        expect(dbItem(A).d).toBe(`Read Only field test ${stamp} edited`);
      } finally { await s.close(); }
    });

    await test.step('a new item: the empty Read Only field is greyed out and cannot be typed into', async () => {
      const ctx = await browser.newContext(); // Campaign Manager's own login helper signs in as the seed user
      const s = { page: await ctx.newPage(), close: () => ctx.close() };
      try {
        const cmFrame = await cm.openCampaignManager(s.page);
        const { editFrame } = await cm.createItem(s.page, cmFrame, { labelType: LT, template: CLROTplP1a, itemNumber: B, description: `Read Only field test ${stamp} B` });
        await editFrame.locator('#groups ul a', { hasText: 'Other' }).first().click();
        const u2 = editFrame.locator('input[name="u2"]');
        expect(await u2.isDisabled()).toBe(true);
        await u2.click({ force: true }).catch(() => {});
        await s.page.keyboard.type('typed text');
        expect(await u2.inputValue(), 'typing did nothing').toBe('');
        expect(dbItem(B)?.u2 ?? '').toBe('');
      } finally { await s.close(); }
    });

    await test.step('Item Number, Version Number and Label Type designated Read Only change nothing in Item Edit (FDM.20261116.F.1.1 Note)', async () => {
      test.info().annotations.push({ type: 'marked Read Only on the label type', description: marked.join(', ') || 'none' });
      const s = await session(browser, CLROAll01);
      try {
        await openItem(s.page, A);
        const head = (await s.page.locator('body').innerText()).replace(/\s+/g, ' ');
        expect(head).toContain(`Item Number: ${A}`);
        expect(head).toMatch(/Version:\s*0/);
        expect(head).toContain(`Label Type: ${LT}`);
      } finally { await s.close(); }
    });

    await test.step('Field Definitions: Read Only is cleared again - u2 of the same item can be edited again', async () => {
      await setReadOnly(browser, LT, 'I_u2', 'u2', false);
      const s = await session(browser, CLROAll01);
      try {
        await openItem(s.page, A);
        await showTab(s.page, 'Other');
        expect(await s.page.locator('input[name="u2"]').isEnabled()).toBe(true);
      } finally { await s.close(); }
    });
  } finally {
    await setReadOnly(browser, LT, 'I_u2', 'u2', startedReadOnly); // the field is left as it was found
  }
});
