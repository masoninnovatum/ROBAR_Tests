// Builds X1 for CM_ReadOnly-1.39 (Read Only dry run, TST703): a two-sheet workbook, one row for ITM2 on each sheet.
//   node scripts/make-cmreadonly-x1.js [itemNumber] [outFile] [val3] [val4]
// Sheet 1 creates the NEW unapproved item <itemNumber> (default CLROEXI2, must not exist yet: one use per number, pass a fresh number for a re-run) on LT1 = CLROLtP1,
//   RO1 (= column u2) = VAL3, Approved By empty.
// Sheet 2 updates the same unapproved item (same ItemNumber / VersionNumber / LabelType; Excel Import runs UpdateOrInsertDb) with RO1 = VAL4, Approved By empty.
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

const ITEM = process.argv[2] || 'CLROEXI2';
const OUT = process.argv[3] || 'C:\\DB_Copies\\703_20198\\Script_Updates\\TestData_Files\\CM_ReadOnly_X1.xlsx';
const VAL3 = process.argv[4] || 'CL RO VAL3';
const VAL4 = process.argv[5] || 'CL RO VAL4';
const HEAD = ['ItemNumber', 'VersionNumber', 'LabelType', 'LabelName', 'Description', 'Qty1', 'Qty2', 'EffectiveBegin', 'EffectiveEnd', 'ApprovalDateTime', 'ApprovedBy', 'u2'];
const LT = 'CLROLtP1', TPL = 'CLROTplP1a', BEGIN = '11/30/2026', END = '12/31/2099', NOAPPR = '1/1/1900';
const row = (desc, u2) => [ITEM, 0, LT, TPL, desc, 5, 0, BEGIN, END, NOAPPR, '', u2];

(async () => {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet('Sheet 1').addRow(HEAD); wb.getWorksheet('Sheet 1').addRow(row('Read Only import, new item', VAL3));
  wb.addWorksheet('Sheet 2').addRow(HEAD); wb.getWorksheet('Sheet 2').addRow(row('Read Only import, update of the unapproved item', VAL4));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  await wb.xlsx.writeFile(OUT);

  // read it back
  const rb = new ExcelJS.Workbook(); await rb.xlsx.readFile(OUT);
  rb.eachSheet((ws) => { console.log(`--- ${ws.name}`); ws.eachRow((r) => console.log(JSON.stringify(r.values.slice(1)))); });
  console.log(`written ${OUT} (item ${ITEM})`);
})();
