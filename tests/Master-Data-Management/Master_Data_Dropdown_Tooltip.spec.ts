// Master Data Management > View/Edit of a record: the tooltip (title) of a drop-down field shows the selected option's VALUE (the Option Value, e.g. 1.3.160 for the Issuing Agency "GS1"), not its display text
// (TST703, seed user, headless; nothing is saved). The record is a CLXLI* import record left by Excel_Import.spec.ts (unapproved, so it opens for edit); the spec skips when none exists.
// A record whose STORED value is not one of the field's current option values would show the raw stored text, so the option is re-picked from the drop-down first (like a user would).
import { test, expect } from '@playwright/test';
import { CLXLI, MD_SCHEMA } from '../support/fixtures';
import * as mdm from '../support/master-data';
import { findFrame } from '../support/robar';

test.use({ actionTimeout: 20_000 });

test('Master Data record: a drop-down field\'s tooltip is the Option Value, not the Option Text', async ({ page }) => {
  test.setTimeout(240_000);
  const m = await mdm.openMasterData(page);
  const rows = await mdm.retrieve(page, m, { value: CLXLI, schema: MD_SCHEMA, forItems: 'Unapproved' });
  await page.waitForTimeout(2500);
  test.skip((await rows.count()) === 0, 'no CLXLI import record on this environment (run Excel_Import.spec.ts first)');

  await rows.first().locator('a:has-text("Actions")').click();
  await page.waitForTimeout(500);
  await m.locator('ul:visible a').filter({ hasText: 'View/Edit' }).first().click({ force: true });
  await page.waitForTimeout(3500);
  const ef = await findFrame(page, 'MasterData/Edit');
  await ef.getByText('Device Id', { exact: true }).click({ timeout: 10_000 });
  await page.waitForTimeout(800);

  const select = ef.locator('select').filter({ has: ef.locator('option', { hasText: 'HIBCC' }) }).first();
  await expect(select).toHaveCount(1);
  const container = select.locator('xpath=following-sibling::span[contains(@class,"select2")]').first();
  await container.click();
  await page.waitForTimeout(400);
  await ef.getByRole('listbox').getByText('GS1', { exact: true }).first().click();
  await page.waitForTimeout(600);

  const selected = await select.evaluate((s: HTMLSelectElement) => ({ value: s.value, text: s.selectedOptions[0]?.text.trim() ?? '', title: s.getAttribute('title') }));
  const rendered = await container.locator('.select2-selection__rendered').first().getAttribute('title').catch(() => null);
  console.log(`Issuing Agency: option text "${selected.text}", option value "${selected.value}", select title "${selected.title}", rendered title "${rendered}"`);
  expect(selected.text).toBe('GS1');
  expect(selected.value, 'the option value differs from its text (otherwise the check proves nothing)').not.toBe(selected.text);
  expect(selected.title, 'tooltip of the select').toBe(selected.value);
  if (rendered !== null) expect(rendered, 'tooltip of the rendered select2 box').toBe(selected.value);
});
