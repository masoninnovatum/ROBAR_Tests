// Read Only dry runs: the 8 scripts require GlobalSettings CM_MDM_Integration = N (owner Innovatum.CampaignManager.WCF). Mason asked for the change in chat on 2026-11-30 ("Yes, set it to N").
// Reads the value, refuses unless it is still Y, sets it to N through Global Settings Management, reads it back. Needs a ServiceHost restart + IIS reset afterwards to take effect. Restore value: Y.
import { test, expect } from '@playwright/test';
import { login } from '../../support/robar';
import { readGlobalSetting, setGlobalSetting } from '../../support/global-settings';

test.use({ actionTimeout: 20_000 });

test('ReadOnly_Setup_06: CM_MDM_Integration Y -> N', async ({ page }) => {
  test.setTimeout(300_000);
  await login(page);
  const before = await readGlobalSetting(page, 'CM_MDM_Integration', 'Innovatum.CampaignManager.WCF');
  console.log(`BEFORE: CM_MDM_Integration = ${before}`);
  if (before === 'N') { console.log('already N, nothing to change'); return; }
  expect(before).toBe('Y');
  const old = await setGlobalSetting(page, 'CM_MDM_Integration', 'Innovatum.CampaignManager.WCF', 'Y', 'N');
  expect(old).toBe('Y');
  const after = await readGlobalSetting(page, 'CM_MDM_Integration', 'Innovatum.CampaignManager.WCF');
  console.log(`AFTER: CM_MDM_Integration = ${after}`);
  expect(after).toBe('N');
});
