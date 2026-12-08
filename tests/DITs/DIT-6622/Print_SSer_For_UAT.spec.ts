// One REAL print for UAT_6622 step 4 on VAL703 (Mason approved 2026-11-18): VAL703 had no print from an S_Ser template with a recorded start value.
// Print by Lot, item MI0428033 (template MTSSerial, S_Ser component), Serial 2, Copy 1, Microsoft Print to PDF only. HEADED, real mouse (Sentinel prompt): hands off.
// Creates the lot CLSSL<stamp> (lots can be deleted in Lot Management; print history cannot).
import { test, expect } from '@playwright/test';
import { CLSSL, STD_LABEL_TYPE } from '../../support/fixtures';
import { login } from '../../support/robar';
import { PrintByLot, PDF } from '../../support/print-by-lot';

test.use({ headless: false, actionTimeout: 20_000, viewport: { width: 1400, height: 800 } });

test('print once from an S_Ser template (Serial 2) to PDF', async ({ page }) => {
  test.setTimeout(600_000);
  const item = process.env.UAT_SSER_ITEM || 'MI0428033';
  const lot = `${CLSSL}${Date.now().toString().slice(-6)}`;
  await login(page);
  const pbl = new PrintByLot(page);
  await pbl.open();
  await pbl.toLabelScreen(lot, item, `${lot}O`, STD_LABEL_TYPE);
  console.log('LABEL SCREEN: ' + (await pbl.body()).slice(0, 500));
  const ser = pbl.opt('txtSerialized');
  expect(await ser.isVisible(), 'the Serial box is shown for an S_Ser template').toBe(true);
  await ser.fill('2');
  await ser.press('Tab');
  await page.waitForTimeout(800);
  pbl.f = await pbl.frame();
  const selected = (await pbl.opt('drpPrinters').locator('option:checked').innerText()).trim();
  expect(selected, 'only the PDF printer is used').toBe(PDF);
  const text = await pbl.print();
  console.log('PRINT RESULT TAIL: ' + text.slice(-300));
  console.log('LOT ' + lot + ' ITEM ' + item);
  expect(text).toMatch(/Printed PID_\w+(\.prn)? to Microsoft Print to PDF/);
});
