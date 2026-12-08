// Test-data setup for the Read Only dry runs, step 4: the label-type-security users (run AFTER step 2, the LT_ processes must exist).
//   CLRONoLtF1Grp  all processes except LT_CLROLtF1  -> CLRONoLtF101   (IM_SaveAsNewItem U01 "except label type security for LT3"; IM_CreateNewItem U03 "except LT_LT2")
//   CLRONoLtFDGrp  all processes except LT_CLROLtFD  -> CLRONoLtFD01   (FD_BasicFunctions-1.1 U04 "except LT_LT2")
// CLROAllGrp is first brought back to "everything authorized" (the new LT_ processes are ticked for every group at creation, this re-checks it). Idempotent; CL names only.
import { test, expect } from '@playwright/test';
import { CLROAllGrp, CLRONoLtF101, CLRONoLtF1Grp, CLRONoLtFD01, CLRONoLtFDGrp } from '../../support/fixtures';
import * as fs from 'fs';
import * as path from 'path';
import * as sec from '../../support/security';
import { groupExists, userExists, addUser } from '../../Password-Management/pr-fixtures';
import { FACILITY } from '../../API/api-fixtures';

test.use({ actionTimeout: 20_000 });

const ALL_GROUP = CLROAllGrp;
const GROUPS = [
  { group: CLRONoLtF1Grp, user: CLRONoLtF101, process: 'LT_CLROLtF1' },
  { group: CLRONoLtFDGrp, user: CLRONoLtFD01, process: 'LT_CLROLtFD' },
];

async function selectGroup(page: any, group: string) {
  const f = await sec.reopenSecurity(page);
  await sec.setView(f, 'GROUP');
  await sec.selectRow(page, f, sec.groupRow(f, group));
  return f;
}

test('ReadOnly_Setup_04: label type security groups and users', async ({ page }) => {
  test.setTimeout(900_000);
  const summary: Record<string, any> = {};
  let f = await sec.openSecurity(page);

  await test.step(`${ALL_GROUP}: everything authorized`, async () => {
    f = await selectGroup(page, ALL_GROUP);
    const cur = await sec.readProcesses(f);
    const missing = Object.keys(cur).filter((k) => !cur[k]);
    console.log(`${ALL_GROUP}: ${Object.keys(cur).length} processes, not authorized: ${missing.join(', ') || 'none'}`);
    for (const p of missing) {
      const r = await sec.toggleProcess(page, f, ALL_GROUP, p, true);
      if (!r.Success) throw new Error(`could not authorize ${p}: ${JSON.stringify(r)}`);
    }
    f = await selectGroup(page, ALL_GROUP);
    const after = await sec.readProcesses(f);
    expect(Object.values(after).every(Boolean)).toBe(true);
    summary[ALL_GROUP] = { processes: Object.keys(after).length };
  });

  for (const e of GROUPS) {
    await test.step(`group ${e.group} (all except ${e.process})`, async () => {
      f = await sec.reopenSecurity(page);
      if (!(await groupExists(f, e.group))) {
        await sec.setView(f, 'GROUP');
        const d = await sec.openDialog(f, 'group', 'add');
        await d.locator('#group_input_groupid').fill(e.group);
        await d.locator('#group_input_description').fill(`Read Only dry runs: all except ${e.process}`.slice(0, 80));
        await d.locator('#group_input_copysecurity').selectOption({ label: `GROUP - ${ALL_GROUP}` }, { timeout: 5000 });
        await sec.submitDialog(f);
        f = await sec.refreshFrame(page);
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
    await test.step(`user ${e.user} (${e.group})`, async () => {
      f = await sec.reopenSecurity(page);
      if (await userExists(f, e.user)) { console.log(`${e.user} exists`); return; }
      f = await addUser(page, f, e.user, FACILITY, e.group, `Read Only dry run user ${e.user}`);
      f = await sec.reopenSecurity(page);
      expect(await userExists(f, e.user)).toBe(true);
      console.log(`${e.user} created`);
    });
  }

  fs.writeFileSync(path.join(__dirname, '..', '..', 'test-data', 'readonly-setup-security-lt.json'), JSON.stringify({ groups: summary, users: GROUPS.map((g) => ({ id: g.user, group: g.group })) }, null, 1));
});
