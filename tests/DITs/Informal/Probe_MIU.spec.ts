import { test } from '@playwright/test';
import { CLROAll01, CLROEXI4 } from '../../support/fixtures';
import { loginAs, openMenuItem, findFrame, PASSWORD } from '../../support/robar';
import * as cm from '../../support/campaign-manager';

test('probe: Mass Item Update field list', async ({ page }) => {
  test.setTimeout(240_000);
  await loginAs(page, CLROAll01, PASSWORD);
  await openMenuItem(page, 'Campaign Manager');
  const g = await findFrame(page, 'campaignmanager');
  await page.waitForTimeout(1500);
  await cm.retrieveAndSelectItem(page, g, CLROEXI4);
  await cm.startBulkAction(page, g, 'massitemupdate');
  const opts = await g.locator('#UpdateField0 option').evaluateAll((os) => os.map((o) => `${(o as HTMLOptionElement).value}=${(o as HTMLOptionElement).text}`));
  console.log('MIU options', opts.length, JSON.stringify(opts));
  await page.screenshot({ path: 'test-results/probe_miu.png' });
});
