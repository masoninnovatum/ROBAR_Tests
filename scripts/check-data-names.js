// Guard: test data names (users, items, templates, label types ...) are defined only in seed.ts and
// tests/support/fixtures*.ts, never typed into a spec. Fails (exit 1) on a quoted CL*/MB* name or a
// shared record name (from seed.ts `data`) written as a quoted literal in a spec or helper.
// Usage: node scripts/check-data-names.js   (npm run check:data-names)
const fs = require('fs'), path = require('path');
const walk = (d, o = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, o); else if (p.endsWith('.ts')) o.push(p); } return o; };
const allowed = ['support/fixtures.ts', 'support/fixture-users.ts', 'Password-Management/pr-fixtures.ts'].map((x) => path.resolve('tests', x));
const shared = ['Carton Label', 'A1SuperTemplate', 'A1Template', 'RobarMasterData', 'MBLT1', 'ROBAR Only', 'MBPreset1'];
const bad = [];
for (const f of walk('tests')) {
  if (allowed.includes(path.resolve(f))) continue;
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    const code = line.split(' // ')[0];
    for (const m of code.matchAll(/'((?:CL|MB)[A-Za-z0-9]{3,})'/g)) bad.push(`${f}:${i + 1}  '${m[1]}'`);
    for (const n of shared) if (code.includes(`'${n}'`)) bad.push(`${f}:${i + 1}  '${n}'`);
  });
}
if (bad.length) { console.error('Test data names must come from tests/support/fixtures.ts (or seed.ts):\n' + bad.join('\n')); process.exit(1); }
console.log('check-data-names: OK');
