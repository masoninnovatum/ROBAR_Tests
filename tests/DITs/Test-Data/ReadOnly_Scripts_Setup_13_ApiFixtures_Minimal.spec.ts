// 2026-12-03 (Mason chose "create minimal API fixtures"): on VAL703 (or any env without them) create group CLAPIGrp holding ONLY API_Items + LT_CLROLtP1 and user CLAPI01 in it, for the Items API update of CM_ReadOnly-1.39 data prep.
// Idempotent. Writes only CL* names. Env: ROBAR_BASE_URL / ROBAR_DB_NAME / ROBAR_FACILITY.
import { test, expect } from '@playwright/test';
import * as sec from '../../support/security';
import { addGroup, addUser, groupExists, userExists } from '../../Password-Management/pr-fixtures';
import { API_GROUP, API_USER, FACILITY } from '../../API/api-fixtures';

test.use({ actionTimeout: 20_000 });
const PROCS = ['API_Items', 'LT_CLROLtP1'];

test('Setup 13: minimal API group + user', async ({ page }) => {
  test.setTimeout(600_000);
  let f = await sec.openSecurity(page);
  if (!(await groupExists(f, API_GROUP))) { f = await addGroup(page, f, API_GROUP, 'Playwright REST API callers (do not delete)'); console.log(`${API_GROUP} created`); } else console.log(`${API_GROUP} exists`);
  f = await sec.setGroupProcesses(page, API_GROUP, PROCS);
  const now = await sec.readProcesses(f);
  expect(Object.keys(now).filter((k) => now[k]).sort()).toEqual([...PROCS].sort());
  f = await sec.reopenSecurity(page);
  if (!(await userExists(f, API_USER))) { f = await addUser(page, f, API_USER, FACILITY, API_GROUP, 'Playwright API fixture (authorized API user)'); f = await sec.reopenSecurity(page); expect(await userExists(f, API_USER)).toBe(true); console.log(`${API_USER} created`); } else console.log(`${API_USER} exists`);
});
