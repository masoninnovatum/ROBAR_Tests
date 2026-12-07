// Read-only: re-shoots step 5 of UAT_6636 (Print History Inquiry row of the lot printed by Execute_UAT_6636) with the grid scrolled to the Printer / PrintDate / PrintStatus columns.
// Usage: HISTORY_LOT=<lot> UAT_OUT=<folder> npx playwright test tests/DITs/DIT-6636/History_Evidence.spec.ts   (headed, OS screenshot with the address bar)
import { test } from '@playwright/test';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { login } from '../../support/robar';
import * as du from '../../support/dynamic-ui';

test.use({ headless: false, actionTimeout: 20_000, viewport: { width: 1400, height: 800 } });

test('UAT 6636 step 5 evidence', async ({ page }) => {
  test.setTimeout(300_000);
  const lot = process.env.HISTORY_LOT;
  const out = process.env.UAT_OUT;
  test.skip(!lot || !out, 'set HISTORY_LOT and UAT_OUT');
  fs.mkdirSync(out!, { recursive: true });
  await login(page);
  const g = await du.reopenDynamicUi(page, 'Print History Inquiry');
  await du.clearCriteria(page, g);
  await du.retrieve(page, g, 'Lot', 'Exactly Matches', lot!, { expectRows: false });
  await page.waitForTimeout(3500);
  const rows = await du.rows(g);
  console.log(`ROWS ${rows.length}: ${(rows[0] ?? '').slice(0, 300)}`);
  await g.locator('.ui-jqgrid-bdiv').first().evaluate((e) => {
    const th = Array.from(document.querySelectorAll('.ui-jqgrid-htable th')).find((t) => (t.textContent || '').trim() === 'Printer') as HTMLElement | undefined;
    e.scrollLeft = Math.max(0, (th?.offsetLeft ?? 0) - 160);
  });
  await page.waitForTimeout(800);
  const w = await page.evaluate(() => ({ x: window.screenX, y: window.screenY, w: window.outerWidth, h: window.outerHeight }));
  const file = path.join(out!, 'step_05.png');
  await page.bringToFront();
  await page.waitForTimeout(900);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/screenshot-desktop.ps1'), '-Path', file]);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('scripts/crop-image.ps1'), '-Path', file, '-X', String(w.x), '-Y', String(w.y), '-W', String(w.w - 12), '-H', String(w.h - 16)]);
});
