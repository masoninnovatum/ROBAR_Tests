import { test } from '@playwright/test';
import { CLROCIV1, CLROLtF2, CLROLtP1, CLROMIU3 } from '../../support/fixtures';
import { login, loginAs } from '../../support/robar';
import * as cm from '../../support/campaign-manager';

test('probe: Item Edit Read Only fields', async ({ page }) => {
  test.setTimeout(240_000);
  await login(page);
  for (const [item, lt] of [[CLROMIU3, CLROLtF2], [CLROCIV1, CLROLtP1]] as const) {
    await cm.goToItem(page, item, lt);
    const tabs = await page.locator('#groups ul a').allInnerTexts();
    console.log(item, 'tabs', JSON.stringify(tabs), page.url());
    for (const t of tabs) {
      await page.locator('#groups ul a', { hasText: t }).first().click();
      await page.waitForTimeout(500);
      const st = await page.locator('input[name^="u"], select[name^="u"], input[name="Description"], textarea').evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => `${(e as HTMLInputElement).name}:${(e as HTMLInputElement).disabled ? 'D' : 'E'}${(e as HTMLInputElement).readOnly ? 'ro' : ''}=${(e as HTMLInputElement).value}`));
      console.log(item, t, JSON.stringify(st));
    }
    await page.screenshot({ path: `test-results/probe_${item}.png` });
    console.log(item, 'status', await page.locator('span[data-bind*="approvedStatus"]').textContent());
  }
});
