import { test } from '@playwright/test';
import { CLROEXI4, CLROLtP1, CLRONoEdit01 } from '../../support/fixtures';
import * as cm from '../../support/campaign-manager';
import { freshLogin } from './informal-support';

test('probe: item edit as user without CM_Edit_Items', async ({ page }) => {
  test.setTimeout(120_000);
  await freshLogin(page, CLRONoEdit01);
  await cm.goToItem(page, CLROEXI4, CLROLtP1);
  await page.waitForTimeout(2000);
  console.log('url', page.url());
  console.log('tabs', JSON.stringify(await page.locator('#groups ul a').allInnerTexts()));
  console.log('body', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 400));
  await page.screenshot({ path: 'test-results/probe_noedit.png' });
});
