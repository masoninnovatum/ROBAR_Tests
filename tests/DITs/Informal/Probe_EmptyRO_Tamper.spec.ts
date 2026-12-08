// 2026-12-03: does the server-side Read Only restore (ServiceHelper.RestoreReadOnlyFields, source 20708) also protect a Read Only field whose STORED value is empty?
// Case A: CLINF387735 (u2 stored as empty string). Case B (control): CLROEXI4 (u2 has a stored value). Both: unlock the greyed-out u2 input in the page, type a value, Save, read the database.
// Items.u2 is NOT NULL default '' on TST703, so "empty" is always an empty string here.
import { test } from '@playwright/test';
import { CLINF387735, CLROAll01, CLROEXI4, CLROLtP1 } from '../../support/fixtures';
import type { Page } from '@playwright/test';
import * as fs from 'fs';
import { freshLogin, sql } from './informal-support';
import * as cm from '../../support/campaign-manager';

test.use({ actionTimeout: 20_000 });
const LT = CLROLtP1;
const OUT = 'C:/Users/Mason/ROBAR_Tests/runs/Informal_2026-12-03_EmptyRO';
fs.mkdirSync(OUT, { recursive: true });

const dbU2 = (item: string) => sql(`select u2, u3, isnull(ApprovedBy,'') from Items where ItemNumber='${item}' and LabelType='${LT}' and isnull(ApprovedBy,'')=''`)[0];
const showTab = async (page: Page, name: string) => { await page.locator('#groups ul a', { hasText: name }).first().click(); await page.waitForTimeout(500); };

async function tamperCase(page: Page, tag: string, item: string, value: string) {
  const before = dbU2(item);
  console.log(`[${tag}] ${item} before: u2="${before[0]}" u3="${before[1]}"`);
  await freshLogin(page, CLROAll01);
  await cm.goToItem(page, item, LT);
  const cont = page.locator('button:has-text("Continue")');
  if (await cont.count()) { await cont.first().click(); await page.waitForTimeout(1000); }
  await showTab(page, 'Other');
  const u2 = page.locator('input[name="u2"]');
  console.log(`[${tag}] u2 input disabled in the UI: ${await u2.isDisabled()}`);
  await u2.evaluate((el, v) => {
    const i = el as HTMLInputElement;
    i.disabled = false;
    i.value = v;
    i.dispatchEvent(new Event('input', { bubbles: true }));
    i.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
  await page.screenshot({ path: `${OUT}/${tag}_before_save.png` });
  let posted = '';
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/items/')) posted += (r.postData() ?? ''); });
  const saveBtn = page.locator('button:has-text("Save")').first();
  console.log(`[${tag}] Save enabled: ${await saveBtn.isEnabled()}`);
  const [resp] = await Promise.all([page.waitForResponse((r) => r.url().includes('/items/') && r.request().method() === 'POST', { timeout: 20_000 }), saveBtn.click()]);
  await page.waitForTimeout(2500);
  console.log(`[${tag}] Save status ${resp.status()}; request body contains the typed value: ${posted.includes(value)}`);
  const after = dbU2(item);
  console.log(`[${tag}] ${item} after:  u2="${after[0]}" u3="${after[1]}"  => ${after[0] === before[0] ? 'Read Only value PROTECTED' : 'Read Only value OVERWRITTEN'}`);
  await page.screenshot({ path: `${OUT}/${tag}_after_save.png` });
  return { before: before[0], after: after[0] };
}

test('Read Only tamper: empty stored value vs stored value', async ({ page }) => {
  test.setTimeout(900_000);
  const a = await tamperCase(page, 'A_empty', CLINF387735, 'TAMPER-EMPTY');
  const b = await tamperCase(page, 'B_stored', CLROEXI4, 'TAMPER-STORED');
  fs.writeFileSync(`${OUT}/result.json`, JSON.stringify({ A_empty: a, B_stored: b }, null, 2));
});
