// Verification of the Read Only dry-run users (steps 1 and 4): every user logs in with the seed password and sees the menu its group should give. Read only, writes nothing except a JSON result file.
import { test, expect } from '@playwright/test';
import { CLROAll01, CLRONoEdit01, CLRONoFdMaint01, CLRONoLock01, CLRONoLtF101, CLRONoLtFD01, CLRONoSaveAs01, CLRONoTrans01, CLRONoWebFd01 } from '../../support/fixtures';
import type { Browser } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { loginAs, openMenuItem, findFrame, PASSWORD } from '../../support/robar';

test.use({ actionTimeout: 20_000 });

const SKIP = process.env.RO_SCOPE === 'current' ? [CLRONoSaveAs01, CLRONoTrans01] : [];
const USERS = [
  { id: CLROAll01, fd: true, cmCreate: true },
  { id: CLRONoEdit01, fd: true, cmCreate: false },
  { id: CLRONoLock01, fd: true, cmCreate: true },
  { id: CLRONoSaveAs01, fd: true, cmCreate: true },
  { id: CLRONoTrans01, fd: true, cmCreate: true },
  { id: CLRONoFdMaint01, fd: true, cmCreate: true },
  { id: CLRONoWebFd01, fd: false, cmCreate: true },
  { id: CLRONoLtF101, fd: true, cmCreate: true },
  { id: CLRONoLtFD01, fd: true, cmCreate: true },
].filter((u) => !SKIP.includes(u.id));

test('ReadOnly_Setup_05: the dry-run users log in and see the expected menu', async ({ browser }) => {
  test.setTimeout(900_000);
  const results: Record<string, any> = {};
  for (const u of USERS) {
    await test.step(u.id, async () => {
      const ctx = await (browser as Browser).newContext({ viewport: { width: 1400, height: 950 } });
      const p = await ctx.newPage();
      try {
        await loginAs(p, u.id, PASSWORD);
        await p.waitForSelector('button.menuIcon', { timeout: 30_000 });
        const tiles = (await p.locator('button.menuIcon').allInnerTexts()).map((t) => t.trim());
        const hasFd = tiles.includes('Field Defs Management');
        expect(hasFd, `${u.id}: Field Defs Management tile`).toBe(u.fd);
        expect(tiles).toContain('Campaign Manager');
        await openMenuItem(p, 'Campaign Manager');
        const cm = await findFrame(p, 'campaignmanager');
        await p.waitForTimeout(2500);
        const btn = cm.locator('#btnCreateNew');
        const disabled = await btn.isDisabled();
        const title = (await btn.getAttribute('title')) ?? '';
        expect(disabled, `${u.id}: Create New Item disabled`).toBe(!u.cmCreate);
        results[u.id] = { tiles: tiles.length, fdTile: hasFd, createNewItemDisabled: disabled, tooltip: title };
        console.log(u.id, JSON.stringify(results[u.id]));
      } finally {
        await ctx.close();
      }
    });
  }
  fs.writeFileSync(path.join(__dirname, '..', '..', 'test-data', 'readonly-setup-verify-users.json'), JSON.stringify(results, null, 1));
});
