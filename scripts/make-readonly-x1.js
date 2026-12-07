// Builds X1 for CM_ExcelImport-1.7 (Read Only dry run, TST703): a workbook with the nine sheets the script describes.
//   node scripts/make-readonly-x1.js [newItemNumber] [outFile]
// Sheet 1 creates the NEW item <newItemNumber> (default CLROEXI2, must not exist yet: one use per number, pass a fresh number such as CLROEXI5 for a re-run) and a NEW VERSION (1) of the approved item CLROEXI1.
// Sheets 5, 6, 8 hit the UNAPPROVED item CLROEXI3 (5 and 8 fail by design; 6 rewrites its blank cells, harmless), sheet 7 hits the approved CLROEXI1 v0 and the ineffective CLROEXI4 (both refused).
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

const NEW_ITEM = process.argv[2] || 'CLROEXI2';
const OUT = process.argv[3] || 'C:\\DB_Copies\\703_20198\\Script_Updates\\TestData_Files\\CM_ExcelImport_X1.xlsx';
const HEAD = ['ItemNumber', 'VersionNumber', 'LabelType', 'LabelName', 'Description', 'Qty1', 'Qty2', 'EffectiveBegin', 'EffectiveEnd', 'ApprovalDateTime', 'ApprovedBy'];
const LT = 'CLROLtP1', TPL = 'CLROTplP1a', BEGIN = '11/30/2026', END = '12/31/2099', NOAPPR = '1/1/1900';
const row = (item, ver, desc, o = {}) => [item, ver, LT, TPL, desc, 5, 0, o.begin ?? BEGIN, o.end ?? END, NOAPPR, o.approvedBy ?? ''];

(async () => {
  const wb = new ExcelJS.Workbook();
  const add = (name, header, rows) => { const ws = wb.addWorksheet(name); if (header) ws.addRow(header); (rows || []).forEach((r) => ws.addRow(r)); return ws; };

  add('Sheet 1', HEAD, [row(NEW_ITEM, 0, 'Excel import new item'), row('CLROEXI1', 1, 'Excel import new version of an approved item')]);
  // sheet 2: missing column headings (no ItemNumber / VersionNumber / LabelType)
  add('Sheet 2', ['LabelName', 'Description', 'Qty1', 'EffectiveBegin', 'EffectiveEnd'], [[TPL, 'No identifying columns', 5, BEGIN, END]]);
  add('Sheet 3', HEAD, []);                    // headings only
  add('Sheet 4', null, []);                    // empty
  // sheet 5: letters in a quantity, and Effective Begin after Effective End
  const bad1 = row('CLROEXI3', 0, 'Qty with letters'); bad1[5] = 'abc';
  const bad2 = row('CLROEXI3', 0, 'Begin after end', { begin: '12/31/2099', end: '11/30/2026' });
  add('Sheet 5', HEAD, [bad1, bad2]);
  // sheet 6: a few cells empty, none of the required columns (ItemNumber, VersionNumber, LabelType, LabelName, EffectiveBegin, EffectiveEnd, ApprovalDateTime)
  const gaps = row('CLROEXI3', 0, ''); gaps[5] = ''; gaps[6] = '';
  add('Sheet 6', HEAD, [gaps]);
  // sheet 7: approved item and ineffective item
  add('Sheet 7', HEAD, [row('CLROEXI1', 0, 'Approved item'), row('CLROEXI4', 0, 'Ineffective item', { begin: '1/1/2020', end: '12/31/2020' })]);
  // sheet 8: ApprovedBy entered for an unapproved item (U01 = CLROAll01)
  add('Sheet 8', HEAD, [row('CLROEXI3', 0, 'ApprovedBy on an unapproved item', { approvedBy: 'CLROAll01' })]);
  // sheet 9: Item Number, Version Number and Label Name missing
  const miss = row('', '', 'Required data missing'); miss[3] = '';
  add('Sheet 9', HEAD, [miss]);

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  await wb.xlsx.writeFile(OUT);
  console.log(`written ${OUT} (new item ${NEW_ITEM})`);
})();
