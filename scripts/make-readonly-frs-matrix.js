// Builds the coverage matrix of CM_ReadOnly-1.39 against the FRS of project 20261116-002 (Campaign Manager Phase III, Read Only field).
//   node scripts/make-readonly-frs-matrix.js [outFile]
// Decision 2026-12-01 (Mason): one script, CM_ReadOnly-1.39. The three-script option (IM_CreateNewItem-1.26, CM_MassItemUpdate-1.4, CM_ExcelImport-1.7) was dropped and those drafts moved out of the folder.
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');
const OUT = process.argv[2] || 'C:\\DB_Copies\\703_20198\\Script_Updates\\CM_ReadOnly_FRS_Coverage_Matrix_20261116-002.xlsx';

const BORDER = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
const HEADFILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
const GREEN = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EFDA' } };
const AMBER = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
function styleHead(row) { row.eachCell((c) => { c.font = { bold: true, name: 'Arial', size: 10 }; c.fill = HEADFILL; c.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' }; c.border = BORDER; }); }
function styleBody(row, boldFirst) { row.eachCell((c, n) => { c.font = { name: 'Arial', size: 10, bold: boldFirst && n === 1 }; c.alignment = { wrapText: true, vertical: 'top' }; c.border = BORDER; }); }
function title(ws, text) { ws.addRow([text]).font = { bold: true, size: 12, name: 'Arial' }; ws.addRow([]); }
function note(ws, text, span, height) {
  ws.addRow([]);
  const r = ws.addRow([text]);
  r.getCell(1).font = { name: 'Arial', size: 9, italic: true };
  ws.mergeCells(r.number, 1, r.number, span);
  r.getCell(1).alignment = { wrapText: true, vertical: 'top' };
  r.height = height;
}

// requirement -> what the script does about it. F.1.6 (Item Translation) and F.1.7 (Save as New) were removed from the requirements on 2026-12-01.
const COVERAGE = [
  ['CM.20261116.F.1.1', 'A field configured as Read Only is displayed disabled, with its stored value, on the Item Edit screen of an Unapproved item, whether or not the user has CM_Edit_Items.',
    'Scenario 1: 1.1 (U02, without CM_Edit_Items), 1.3 (U01, with CM_Edit_Items; the Description field is enabled)'],
  ['CM.20261116.F.1.2', 'Saving an Unapproved item does not change the stored value of the Read Only field.',
    'Scenario 1: 1.4 (attempt to change or clear the value), 1.5 (Save), 1.6 (Items query), 1.7 (X_Items query)'],
  ['CM.20261116.F.1.3', 'An update sent by an external process (Items API) to an Unapproved item is written to the Read Only field.',
    'Scenario 2: 2.1 (Item Edit shows the Updated Value of ITM3), 2.2 (X_Items audit trail: Original Value, then the update)'],
  ['CM.20261116.F.1.4', 'The Excel Import action (user with CM_ImportXLS) still writes a value into a Read Only field.',
    'Scenario 3: 3.1 to 3.4 (import Sheet 1 of X1 creates ITM2 with VAL3; Item Edit; X_Items), 3.6 to 3.9 (import Sheet 2 updates ITM2 to VAL4; Item Edit; X_Items shows VAL4 and the earlier VAL3)'],
  ['CM.20261116.F.1.5', 'Mass Item Update (CM_MassUpdate) does not change the value of a Read Only field on a selected Unapproved item.',
    'Scenario 4: 4.1 (job submission, RO1 offered in the Column list), 4.2 (submit with VAL2), 4.3 (Item Edit still shows VAL1), 4.5 (Items query), 4.6 (X_Items query)'],
];
const SCENARIOS = [
  ['1', 'Item Edit display and Save', 'F.1.1, F.1.2', '1.1 to 1.9', '9', 'U02 (CLRONoEdit01), U01 (CLROAll01)', 'ITM1, RO1, VAL1, VAL2, DTB1'],
  ['2', 'Items API update', 'F.1.3', '2.1 to 2.4', '4', 'U01', 'ITM3 (Original Value, Updated Value), RO1, DTB1'],
  ['3', 'Excel Import, create then update', 'F.1.4', '3.1 to 3.10', '10', 'U01', 'X1 (two sheets), ITM2, RO1, VAL3, VAL4, DTB1'],
  ['4', 'Mass Item Update', 'F.1.5', '4.1 to 4.7', '7', 'U01', 'ITM1, RO1, VAL1, VAL2, DTB1'],
];
// alias -> value on both environments and status (as of 2026-12-01)
const DATA = [
  ['U01', 'CLROAll01', 'CLROAll01', 'Created'],
  ['U02', 'CLRONoEdit01 (all processes except CM_Edit_Items)', 'CLRONoEdit01', 'Created'],
  ['LT1', 'CLROLtP1 (own field definitions cloned from Carton Label, 84 rows)', 'CLROLtP1 (same)', 'Created; Read Only on u2 waits for the new build'],
  ['TMP1', 'CLROTplP1a (versions 0 to 3 approved)', 'CLROTplP1a (copy of A1Template)', 'Created'],
  ['ITM1', 'CLROMIU1 (unapproved, effective), u2 = CL RO VAL1', 'CLROMIU1, u2 = CL RO VAL1', 'Created, value stored'],
  ['ITM2', 'CLROEXI2 (does not exist; created by Sheet 1 of X1, one use per item number)', 'CLROEXI2 (same; use a new number for a re-run)', 'Created at run'],
  ['ITM3', 'CLROEXI3 (unapproved, effective), u2 = CL RO Original', 'CLROEXI3, u2 = CL RO Original', 'Original stored; the Items API update (Updated Value) waits for the new build'],
  ['RO1', 'Field u2 "User Defined 2" of LT1 (text)', 'Same', 'Read Only box waits for the new build'],
  ['VAL1 to VAL4', 'CL RO VAL1 (stored in ITM1), VAL2 typed at run, CL RO VAL3 and CL RO VAL4 in X1', 'Same', 'Defined'],
  ['X1', 'C:\\DB_Copies\\703_20198\\Script_Updates\\TestData_Files\\CM_ReadOnly_X1.xlsx: Sheet 1 and Sheet 2, one CLROEXI2 row each (LT1, template CLROTplP1a, same Version Number, u2 = VAL3 / VAL4, Approved By empty)', 'Same file', 'Built, not imported'],
  ['DTB1', 'TST703 (db01 / ROBARTST703)', 'VAL703 (db01 / ROBARVAL703)', 'Nothing to create'],
];

(async () => {
  const wb = new ExcelJS.Workbook();

  const w1 = wb.addWorksheet('Coverage');
  title(w1, 'CM_ReadOnly-1.39 against the FRS of project 20261116-002 (Campaign Manager Phase III, Read Only field), as of 2026-12-01');
  styleHead(w1.addRow(['Requirement', 'Summary', 'Steps in CM_ReadOnly-1.39']));
  COVERAGE.forEach((r) => { const row = w1.addRow(r); styleBody(row, true); row.getCell(3).fill = GREEN; });
  w1.columns = [{ width: 20 }, { width: 56 }, { width: 80 }];
  note(w1, 'Green = tested in that script. All five FRS of the project are covered by one document. CM.20261116.U.1 is a URS and is not tested in formal scripts, so it is not listed; F.1.6 (Item Translation) and F.1.7 (Save as New) were removed from the requirements on 2026-12-01. '
    + 'File: C:\\DB_Copies\\703_20198\\Script_Updates\\Campaign_Manager\\CM_ReadOnly-1.39.doc (30 Read Only steps in 4 scenarios, 15 pages, 147 form fields, reviewed 2026-12-01); dry-run twin with highlighting: C:\\DB_Copies\\703_20198\\Script_Updates\\Campaign_Manager\\highlighted\\CM_ReadOnly-1.39_DryRun.doc. Not executed; nothing on the share has been changed.', 3, 62);
  w1.views = [{ state: 'frozen', ySplit: 3 }];

  const w2 = wb.addWorksheet('Scenarios and steps');
  title(w2, 'CM_ReadOnly-1.39: scenarios');
  styleHead(w2.addRow(['Scenario', 'Subject', 'Requirement(s)', 'Steps', 'Number of steps', 'Users', 'Variables used']));
  SCENARIOS.forEach((r) => styleBody(w2.addRow(r), true));
  const tot = w2.addRow(['', 'Total', '', '', '30', '6 logins (U02 once, U01 five times)', '14 aliases, 9 of them specific to Read Only (ITM1, ITM2, ITM3, RO1, VAL1, VAL2, VAL3, VAL4, X1)']);
  styleBody(tot, false); tot.eachCell((c) => { c.font = { name: 'Arial', size: 10, bold: true }; });
  w2.columns = [{ width: 10 }, { width: 34 }, { width: 16 }, { width: 14 }, { width: 12 }, { width: 34 }, { width: 52 }];

  const w3 = wb.addWorksheet('Test data');
  title(w3, 'CM_ReadOnly-1.39: test data on TST703 (dry run) and VAL703 (formal execution)');
  styleHead(w3.addRow(['Alias', 'TST703', 'VAL703', 'Status (2026-12-01)']));
  DATA.forEach((r) => { const row = w3.addRow(r); styleBody(row, true); if (/waits|at run|not imported/i.test(r[3])) row.getCell(4).fill = AMBER; else row.getCell(4).fill = GREEN; });
  w3.columns = [{ width: 14 }, { width: 62 }, { width: 44 }, { width: 44 }];
  note(w3, 'Yellow = still to do. Waiting for the new build on both environments: tick Read Only on u2 of CLROLtP1, then send one Items API CreateOrUpdate to CLROEXI3 with the Updated Value (suggested "CL RO Updated"). Details: C:\\DB_Copies\\703_20198\\Script_Updates\\TestData_ReadOnly_DryRuns_2026-11-30.md, sections 8 and 9. '
    + 'On VAL703 the CL users have facility "Atlanta Plant", the template was copied from A1Template and the workflow preset is not used by this script.', 4, 50);

  const w4 = wb.addWorksheet('Decision log');
  title(w4, 'Decision log');
  styleHead(w4.addRow(['Date', 'Item', 'Detail']));
  [
    ['2026-12-01', 'One script', 'Mason decided to use CM_ReadOnly-1.39 for project 20261116-002. The alternative, new versions of IM_CreateNewItem-1.26 (Scenarios 5 and 7), CM_MassItemUpdate-1.4 and CM_ExcelImport-1.7, was dropped and those three drafts (with their _DryRun twins) were moved out of the Campaign_Manager folder.'],
    ['2026-12-01', 'Removed requirements', 'F.1.6 (Item Translation) and F.1.7 (Save as New) were removed from the requirements. CM_ItemTranslation-1.14, CM_SaveAsNew-1.6, IM_SaveAsNewItem-1.28 and IM_CreateNewItemVersion-1.27 were archived in C:\\DB_Copies\\703_20198\\Script_Updates\\_removed_2026-12-01_F16_F17\\.'],
    ['2026-12-01', 'FDM Note regression', 'The check that Create New Item still works on a label type with Read Only set on Item Number, Version Number and Label Type (FDM.20261116.F.1.1) lived in Scenario 6 of IM_CreateNewItem-1.26. That script is out, so this check has no formal script; it is tested informally when the project code is ready. The FDM Read Only checkbox itself is covered by FD_BasicFunctions-1.1 (Field_Definitions_Management folder).'],
    ['2026-12-01', 'Test plan', 'One new row for CM_ReadOnly-1.39 (last row, after IM_RTFEditor-1.38) was added to the Campaign Manager test plan and the file on the share was replaced at 15:40 on Mason\'s instruction: \\\\diskstation\\backedup\\#Unlocked_Test_Cases\\Campaign_Manager\\7.0.3\\CM_TestPlan.doc. The previous version is kept in C:\\DB_Copies\\703_20198\\Script_Updates\\Campaign_Manager\\CM_TestPlan_share_original_backup_2026-12-01.doc.'],
    ['Open', 'ValMaster', 'The ValMaster Test Cases cell of the F.1.3 row still says UAT_20261116-002.'],
    ['Open', 'Execution', 'New build, then Read Only on u2 and the Items API update, dry run on TST703, formal execution on VAL703. Use a new item number instead of CLROEXI2 for any re-import of X1.'],
  ].forEach((r) => styleBody(w4.addRow(r), true));
  w4.columns = [{ width: 14 }, { width: 26 }, { width: 120 }];

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  await wb.xlsx.writeFile(OUT);

  // read it back
  const rb = new ExcelJS.Workbook(); await rb.xlsx.readFile(OUT);
  rb.eachSheet((ws) => console.log(`${ws.name}: ${ws.rowCount} rows`));
  console.log('written ' + OUT);
})();
