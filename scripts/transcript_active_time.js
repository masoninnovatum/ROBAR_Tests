// Active vs wall time per window from a Claude session transcript (.jsonl).
// usage: node transcript_active_time.js <transcript.jsonl> "name|2026-11-17T14:19Z|2026-11-17T15:34Z" ["name|start|end" ...]
// Active = sum of gaps between consecutive events that are <= 15 min (override with IDLE_MIN env); Wall = end - start. Times are UTC (Mason is UTC-5).
const fs = require('fs'), rl = require('readline');
const [file, ...wins] = process.argv.slice(2);
if (!file || !wins.length) { console.error('usage: node transcript_active_time.js <transcript.jsonl> "name|startZ|endZ" ...'); process.exit(1); }
const idle = (Number(process.env.IDLE_MIN) || 15) * 60000;
const ts = []; const re = /"timestamp":"(20[0-9T:.\-]+Z)"/;
const r = rl.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
r.on('line', l => { const m = re.exec(l); if (m) ts.push(Date.parse(m[1])); });
r.on('close', () => {
  ts.sort((a, b) => a - b);
  const fmt = x => { const m = Math.round(x / 60000); return Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
  for (const w of wins) {
    const [n, a, b] = w.split('|'); const A = Date.parse(a), B = Date.parse(b);
    const e = ts.filter(t => t >= A && t <= B); let act = 0;
    for (let i = 1; i < e.length; i++) { const g = e[i] - e[i - 1]; if (g <= idle) act += g; }
    console.log(n.padEnd(55), 'wall', fmt(B - A), ' active', fmt(act), ' events', e.length);
  }
});
