// Replace WHOLE quoted string literals (e.g. 'Carton Label') in TypeScript code with an imported constant. String-aware: never touches comments, template
// strings, regex literals or a literal that is only part of a longer string. Adds the import after the first single-line import.
// usage: node scripts/replace-literals.js <map.json> [--exclude=path1,path2] [--only=dirPrefix1,dirPrefix2] [--dry]
// map.json: { "importFrom": "tests/support/fixtures.ts", "map": { "Carton Label": "STD_LABEL_TYPE", ... } }
const fs = require('fs');
const path = require('path');

const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const arg = (n) => (process.argv.find((a) => a.startsWith('--' + n + '=')) || '').split('=')[1];
const exclude = (arg('exclude') || '').split(',').filter(Boolean).map((p) => path.resolve(p));
const only = (arg('only') || '').split(',').filter(Boolean).map((p) => path.resolve(p));
const dry = process.argv.includes('--dry');
const TARGET = path.resolve(cfg.importFrom);

function walk(d, out = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, out); else if (p.endsWith('.ts')) out.push(p); } return out; }

/** returns { text, used:Set, count } */
function transform(src) {
  let out = '', i = 0, n = src.length, used = new Set(), count = 0, lastSig = '';
  const REGEX_PREV = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^']);
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { const j = src.indexOf('\n', i); const e = j < 0 ? n : j; out += src.slice(i, e); i = e; continue; }
    if (c === '/' && d === '*') { const j = src.indexOf('*/', i + 2); const e = j < 0 ? n : j + 2; out += src.slice(i, e); i = e; continue; }
    if (c === '`') { // template string: copy through, honouring ${ } nesting loosely
      let j = i + 1, depth = 0;
      while (j < n) { if (src[j] === '\\') { j += 2; continue; } if (depth === 0 && src[j] === '`') break; if (src[j] === '$' && src[j + 1] === '{') { depth++; j += 2; continue; } if (depth > 0 && src[j] === '}') { depth--; j++; continue; } j++; }
      out += src.slice(i, j + 1); i = j + 1; lastSig = '`'; continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      const body = src.slice(i + 1, j);
      const name = Object.prototype.hasOwnProperty.call(cfg.map, body) ? cfg.map[body] : null;
      let k = j + 1; while (k < n && /[ 	]/.test(src[k])) k++;
      const isKey = src[k] === ':' && (lastSig === '{' || lastSig === ',');
      if (name && src[j] === c && !isKey) { out += name; used.add(name); count++; } else out += src.slice(i, j + 1);
      i = j + 1; lastSig = c; continue;
    }
    if (c === '/' && REGEX_PREV.has(lastSig)) { // regex literal
      let j = i + 1, cls = false;
      while (j < n && src[j] !== '\n') { if (src[j] === '\\') { j += 2; continue; } if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; else if (src[j] === '/' && !cls) break; j++; }
      out += src.slice(i, j + 1); i = j + 1; lastSig = '/'; continue;
    }
    out += c; if (!/\s/.test(c)) lastSig = c; i++;
  }
  return { text: out, used, count };
}

let files = 0, reps = 0;
for (const f of walk('tests')) {
  const abs = path.resolve(f);
  if (abs === TARGET || exclude.includes(abs)) continue;
  if (only.length && !only.some((p) => abs.startsWith(p))) continue;
  const raw = fs.readFileSync(f, 'utf8');
  const crlf = raw.includes('\r\n');
  const src = raw.replace(/\r\n/g, '\n');
  const r = transform(src);
  if (!r.used.size) continue;
  const lines = r.text.split('\n');
  const idx = lines.findIndex((l) => /^import .+ from '.+';\s*$/.test(l));
  if (idx < 0) throw new Error('no single-line import in ' + f);
  // add to an existing import from the same module if present
  let rel = path.relative(path.dirname(abs), TARGET.replace(/\.ts$/, '')).split(path.sep).join('/');
  if (!rel.startsWith('.')) rel = './' + rel;
  const existing = lines.findIndex((l) => new RegExp("^import \\{([^}]*)\\} from '" + rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "';").test(l));
  if (existing >= 0) {
    const m = lines[existing].match(/^import \{([^}]*)\} from/);
    const names = new Set(m[1].split(',').map((s) => s.trim()).filter(Boolean)); r.used.forEach((u) => names.add(u));
    lines[existing] = `import { ${[...names].sort().join(', ')} } from '${rel}';`;
  } else lines.splice(idx + 1, 0, `import { ${[...r.used].sort().join(', ')} } from '${rel}';`);
  let o = lines.join('\n'); if (crlf) o = o.replace(/\n/g, '\r\n');
  if (!dry) fs.writeFileSync(f, o);
  files++; reps += r.count;
}
console.log((dry ? '[dry] ' : '') + 'files', files, 'replacements', reps);
