// Test-data setup for the Read Only dry runs (formal scripts CM_ExcelImport-1.7, CM_MassItemUpdate-1.4, CM_ItemTranslation-1.14, CM_SaveAsNew-1.6, IM_CreateNewItem-1.26,
// IM_SaveAsNewItem-1.28, IM_CreateNewItemVersion-1.27, FD_BasicFunctions-1.1) on TST703. Step 1: security groups + users that need no label type.
//   CLROAllGrp          every process authorized (copy of AllSecurity, then any missing process ticked)  -> user CLROAll01  ("An all security user")
//   CLRONoEditGrp       all except CM_Edit_Items            -> CLRONoEdit01
//   CLRONoLockGrp       all except CM_LockTemplateVersion   -> CLRONoLock01
//   CLRONoSaveAsGrp     all except CM_SaveAsNew             -> CLRONoSaveAs01
//   CLRONoTransGrp      all except CM_ItemTranslation       -> CLRONoTrans01
//   CLRONoFdMaintGrp    all except FD_Maintain_FieldDefs    -> CLRONoFdMaint01
//   CLRONoWebFdGrp      all except Web_Field_Definitions    -> CLRONoWebFd01
// Idempotent (only creates what is missing, re-checks the process sets). Writes only CL* names (assertMb guard). Users get the seed password (sec.TEST_PASSWORD), reset-at-next-logon OFF.
import { test, expect } from '@playwright/test';
import { CLROAll01, CLROAllGrp, CLRONoEdit01, CLRONoEditGrp, CLRONoFdMaint01, CLRONoFdMaintGrp, CLRONoLock01, CLRONoLockGrp, CLRONoSaveAs01, CLRONoSaveAsGrp, CLRONoTrans01, CLRONoTransGrp, CLRONoWebFd01, CLRONoWebFdGrp } from '../../support/fixtures';
import * as fs from 'fs';
import * as path from 'path';
import * as sec from '../../support/security';
import { groupExists, userExists, addUser } from '../../Password-Management/pr-fixtures';
import { FACILITY } from '../../API/api-fixtures';

test.use({ actionTimeout: 20_000 });

export const ALL_GROUP = CLROAllGrp;
export const ALL_USER = CLROAll01;
// RO_SCOPE=current: only what the five current scripts need (CM_ExcelImport-1.7, CM_MassItemUpdate-1.4, IM_CreateNewItem-1.26, FD_BasicFunctions-1.1, CM_ReadOnly-1.39); the SaveAs / Translation users belong to removed scripts.
const CURRENT_ONLY = process.env.RO_SCOPE === 'current';
export const EXCEPTIONS = [
  { group: CLRONoEditGrp, user: CLRONoEdit01, process: 'CM_Edit_Items' },
  { group: CLRONoLockGrp, user: CLRONoLock01, process: 'CM_LockTemplateVersion' },
  { group: CLRONoSaveAsGrp, user: CLRONoSaveAs01, process: 'CM_SaveAsNew' },
  { group: CLRONoTransGrp, user: CLRONoTrans01, process: 'CM_ItemTranslation' },
  { group: CLRONoFdMaintGrp, user: CLRONoFdMaint01, process: 'FD_Maintain_FieldDefs' },
  { group: CLRONoWebFdGrp, user: CLRONoWebFd01, process: 'Web_Field_Definitions' },
].filter((e) => !CURRENT_ONLY || !['CM_SaveAsNew', 'CM_ItemTranslation'].includes(e.process));

async function addGroupCopy(page: any, f: any, group: string, description: string, copyLabel: string) {
  sec.assertMb(group);
  await sec.setView(f, 'GROUP');
  const d = await sec.openDialog(f, 'group', 'add');
  await d.locator('#group_input_groupid').fill(group);
  await d.locator('#group_input_description').fill(description);
  await d.locator('#group_input_copysecurity').selectOption({ label: copyLabel }, { timeout: 5000 });
  await sec.submitDialog(f);
  return sec.refreshFrame(page);
}

async function selectGroup(page: any, group: string) {
  const f = await sec.reopenSecurity(page);
  await sec.setView(f, 'GROUP');
  await sec.selectRow(page, f, sec.groupRow(f, group));
  return f;
}

test('ReadOnly_Setup_01_Security: groups and users for the Read Only dry runs', async ({ page }) => {
  test.setTimeout(900_000);
  const summary: Record<string, any> = {};
  let f = await sec.openSecurity(page);

  await test.step(`group ${ALL_GROUP} (all processes)`, async () => {
    if (!(await groupExists(f, ALL_GROUP))) {
      f = await addGroupCopy(page, f, ALL_GROUP, 'Read Only dry runs: all security user', 'GROUP - AllSecurity');
      console.log(`${ALL_GROUP} created`);
    } else console.log(`${ALL_GROUP} exists`);
    f = await selectGroup(page, ALL_GROUP);
    const cur = await sec.readProcesses(f);
    const missing = Object.keys(cur).filter((k) => !cur[k]);
    console.log(`${ALL_GROUP}: ${Object.keys(cur).length} processes, ${missing.length} not authorized: ${missing.join(', ')}`);
    for (const p of missing) {
      const r = await sec.toggleProcess(page, f, ALL_GROUP, p, true);
      if (!r.Success) throw new Error(`could not authorize ${p}: ${JSON.stringify(r)}`);
    }
    f = await selectGroup(page, ALL_GROUP);
    const after = await sec.readProcesses(f);
    expect(Object.values(after).every(Boolean)).toBe(true);
    summary[ALL_GROUP] = { processes: Object.keys(after).length, authorized: Object.values(after).filter(Boolean).length };
  });

  for (const e of EXCEPTIONS) {
    await test.step(`group ${e.group} (all except ${e.process})`, async () => {
      f = await sec.reopenSecurity(page);
      if (!(await groupExists(f, e.group))) {
        f = await addGroupCopy(page, f, e.group, `Read Only dry runs: all except ${e.process}`.slice(0, 80), `GROUP - ${ALL_GROUP}`);
        console.log(`${e.group} created`);
      } else console.log(`${e.group} exists`);
      f = await selectGroup(page, e.group);
      let cur = await sec.readProcesses(f);
      if (!(e.process in cur)) throw new Error(`process ${e.process} not found`);
      for (const p of Object.keys(cur)) {
        const want = p !== e.process;
        if (cur[p] !== want) {
          const r = await sec.toggleProcess(page, f, e.group, p, want);
          if (!r.Success) throw new Error(`could not set ${p}=${want} for ${e.group}: ${JSON.stringify(r)}`);
        }
      }
      f = await selectGroup(page, e.group);
      cur = await sec.readProcesses(f);
      const off = Object.keys(cur).filter((k) => !cur[k]);
      expect(off).toEqual([e.process]);
      summary[e.group] = { unauthorized: off, authorized: Object.values(cur).filter(Boolean).length };
    });
  }

  const users = [{ id: ALL_USER, group: ALL_GROUP }, ...EXCEPTIONS.map((e) => ({ id: e.user, group: e.group }))];
  for (const u of users) {
    await test.step(`user ${u.id} (${u.group})`, async () => {
      f = await sec.reopenSecurity(page);
      if (await userExists(f, u.id)) { console.log(`${u.id} exists`); return; }
      f = await addUser(page, f, u.id, FACILITY, u.group, `Read Only dry run user ${u.id}`);
      f = await sec.reopenSecurity(page);
      expect(await userExists(f, u.id)).toBe(true);
      console.log(`${u.id} created`);
    });
  }

  const out = path.join(__dirname, '..', '..', 'test-data', 'readonly-setup-security.json');
  fs.writeFileSync(out, JSON.stringify({ groups: summary, users, facility: FACILITY, passwordNote: 'seed password (sec.TEST_PASSWORD)' }, null, 1));
});
