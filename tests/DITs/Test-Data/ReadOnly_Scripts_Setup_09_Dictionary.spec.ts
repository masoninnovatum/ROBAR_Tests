// Read Only dry runs, step 9: the dictionary records TRANS1-TRANS3 of CM_ItemTranslation-1.14 (language CLROLang; records can never be deleted).
//   TRANS1 CLROTrans1 / CLROLang / "CL Translation 1"      version 0 approved and effective
//   TRANS2 CLROTrans1 / CLROLang / "CL Translation 1 v1"   version 1, the UNAPPROVED version of TRANS1 (New Version of the approved record)
//   TRANS3 CLROTrans3 / CLROLang / "CL Translation 3"      approved, ineffective (effective 2020-01-01 to 2020-12-31)
// Idempotent; the approvals use the seed credentials (standing decision, e-signature auto-fill on the test environment).
import { test, expect } from '@playwright/test';
import { CLROLang, CLROTrans, CLROTrans1, CLROTrans3 } from '../../support/fixtures';
import type { Frame, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import * as dm from '../../support/dictionary';
import { PASSWORD, USERNAME } from '../../support/robar';

test.use({ actionTimeout: 20_000 });

const LANG = CLROLang;
const P1 = CLROTrans1;
const P3 = CLROTrans3;
const waitJobFrame = async (page: Page, re: RegExp): Promise<Frame> => {
  for (let i = 0; i < 40; i++) {
    const f = page.frames().filter((x) => re.test(x.url())).pop();
    if (f) { await page.waitForTimeout(1500); return f; }
    await page.waitForTimeout(1000);
  }
  throw new Error(`no frame matching ${re}`);
};

async function startApprove(page: Page, frame: Frame, phrases: string[]): Promise<Frame> {
  const want = `Checked Rows:${phrases.length}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const p of phrases) {
      const box = frame.locator('#grdJqGrid tr.jqgrow').filter({ hasText: p }).first().locator('input[type=checkbox]');
      if (!(await box.isChecked())) await box.check();
      await page.waitForTimeout(700);
    }
    if ((await frame.locator('body').innerText()).includes(want)) break;
    await frame.locator('#cb_grdJqGrid').uncheck().catch(() => {});
    await page.waitForTimeout(700);
  }
  await expect(frame.locator('body')).toContainText(want, { timeout: 10_000 });
  await frame.locator('#drpActions').click();
  await page.waitForTimeout(500);
  await frame.locator('ul:visible li a').filter({ hasText: 'Mass Approve' }).click({ force: true });
  return waitJobFrame(page, /DictionaryManagement\/\w*JobSubmission/i);
}

test('ReadOnly_Setup_09: dictionary records TRANS1-TRANS3', async ({ page }) => {
  test.setTimeout(900_000);
  await dm.openDictionary(page);
  const rowsOf = async (phrase: string) => (await dm.search(page, phrase, { column: 'Phrase', operator: 'Exactly Matches', version: 'Any', latest: false, effective: false })).rows;

  await test.step('create the missing entries', async () => {
    if ((await rowsOf(P1)).length === 0) {
      await dm.openMainAction(page, 'New Entry');
      await dm.fillNewEntry(page, { phrase: P1, language: LANG, translation: 'CL Translation 1' });
      await page.waitForTimeout(2500);
      console.log(`${P1} created`);
    }
    if ((await rowsOf(P3)).length === 0) {
      await dm.openMainAction(page, 'New Entry');
      await dm.fillNewEntry(page, { phrase: P3, language: LANG, translation: 'CL Translation 3', begin: '2020-01-01', end: '2020-12-31' });
      await page.waitForTimeout(2500);
      console.log(`${P3} created (effective 2020)`);
    }
  });

  await test.step('approve TRANS1 and TRANS3 (one Mass Approve job)', async () => {
    const r1 = await rowsOf(P1);
    const r3 = await rowsOf(P3);
    const unapproved = [P1, P3].filter((p, i) => !(i === 0 ? r1 : r3).some((x) => x.toLowerCase().includes(USERNAME.toLowerCase())));
    console.log(`to approve: ${unapproved.join(', ') || 'none'}`);
    if (unapproved.length === 0) return;
    const r = await dm.search(page, CLROTrans, { column: 'Phrase', operator: 'Contains', version: 'Unapproved', latest: false, effective: false });
    const jf = await startApprove(page, r.frame, unapproved);
    await jf.locator('#txtJobDescription').fill('Read Only dry run data: approve TRANS1 / TRANS3');
    await jf.locator('#sigUser').fill(USERNAME);
    await jf.locator('#sigPassword').fill(PASSWORD);
    await jf.locator('#sigReason').selectOption({ index: 1 });
    await jf.locator('#sigComments').fill('Read Only dry run test data');
    await jf.locator('#sigPassword').press('Tab');
    await expect(jf.locator('#btnSubmit')).toBeEnabled();
    await jf.locator('#btnSubmit').click();
    const detail = await waitJobFrame(page, /DictionaryManagement\/\w*JobDetail/i);
    let text = '';
    for (let i = 0; i < 60; i++) {
      text = (await detail.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
      if (/Status:?\s*(Completed|Failed)/i.test(text) || /100%/.test(text)) break;
      await page.waitForTimeout(2000);
    }
    console.log(`approve job: ${text.slice(0, 300)}`);
    expect(text).toMatch(/Completed|100%/);
    await dm.reopenDictionary(page);
  });

  await test.step('TRANS2: unapproved version 1 of TRANS1', async () => {
    let rows = await rowsOf(P1);
    console.log(`${P1} rows: ${JSON.stringify(rows)}`);
    if (rows.length >= 2) return;
    const r = await dm.search(page, P1, { column: 'Phrase', operator: 'Exactly Matches', version: 'Any', latest: false, effective: false });
    await r.frame.locator('#grdJqGrid tr.jqgrow').first().getByText('Actions', { exact: true }).click();
    await page.waitForTimeout(400);
    await r.frame.locator('ul:visible li a').filter({ hasText: 'New Version' }).click({ force: true });
    await page.waitForTimeout(1500);
    await dm.frameOf(page).getByRole('button', { name: 'Yes' }).click();
    await page.waitForTimeout(3000);
    const ef = dm.editFrame(page);
    expect(ef, 'the New Version dialog opens').toBeDefined();
    await ef!.locator('#nonHtmlTrans').fill('CL Translation 1 v1');
    await ef!.locator('#btnSubmit').click();
    await page.waitForTimeout(3000);
    rows = await rowsOf(P1);
    expect(rows).toHaveLength(2);
  });

  const final = { P1: await rowsOf(P1), P3: await rowsOf(P3) };
  console.log(JSON.stringify(final, null, 1));
  fs.writeFileSync(path.join(__dirname, '..', '..', 'test-data', 'readonly-setup-dictionary.json'), JSON.stringify({ language: LANG, ...final }, null, 1));
});
