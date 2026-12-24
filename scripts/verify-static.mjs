// Static cross-checks that need no network or database:
//  1. every supabase.rpc(...) call matches a SQL function name and its parameter names
//  2. every RPC is granted to the client role
//  3. every .from('table') exists in the schema
//  4. every PostgREST FK hint (!x_y_fkey) maps to a real column that has a REFERENCES clause
//  5. every static t('key') exists in the English locale
//  6. SQL files have balanced $$ delimiters
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const sql = walk('supabase/migrations').sort().map((f) => [f, readFileSync(f, 'utf8')]);
const allSql = sql.map(([, s]) => s).join('\n');
const src = walk('src').filter((f) => /\.tsx?$/.test(f)).map((f) => [f, readFileSync(f, 'utf8')]);
let bad = 0;
const fail = (m) => { bad++; console.error('FAIL', m); };

for (const [f, s] of sql) if ((s.match(/\$\$/g) || []).length % 2) fail(`${f}: unbalanced $$`);

// functions
const fns = new Map();
for (const m of allSql.matchAll(/create (?:or replace )?function public\.(\w+)\s*\(([\s\S]*?)\)\s*(?:returns|language)/g)) {
  const params = m[2].split(',').map((x) => x.trim()).filter(Boolean).map((x) => ({ name: x.split(/\s+/)[0], optional: /\bdefault\b/i.test(x) }));
  fns.set(m[1], params);
}
const granted = new Set();
for (const m of allSql.matchAll(/grant execute on function([\s\S]*?)\bto\b/gi))
  for (const n of m[1].matchAll(/public\.(\w+)\(/g)) granted.add(n[1]);

let rpcCount = 0;
for (const [f, s] of src) {
  for (const m of s.matchAll(/\.rpc\(\s*'(\w+)'\s*(?:,\s*\{([\s\S]*?)\})?\s*\)/g)) {
    rpcCount++;
    const params = fns.get(m[1]);
    if (!params) { fail(`${f}: rpc ${m[1]} has no SQL function`); continue; }
    if (!granted.has(m[1])) fail(`${f}: rpc ${m[1]} is not granted to clients`);
    const given = new Set([...(m[2] ?? '').matchAll(/\b(p_\w+)\s*:/g)].map((x) => x[1]));
    for (const p of params) if (!p.optional && !given.has(p.name)) fail(`${f}: rpc ${m[1]} missing param ${p.name}`);
    for (const g of given) if (!params.some((p) => p.name === g)) fail(`${f}: rpc ${m[1]} unknown param ${g}`);
  }
}

// tables
const tables = new Map();
for (const m of allSql.matchAll(/create table public\.(\w+)\s*\(([\s\S]*?)\n\);/g)) tables.set(m[1], m[2]);
const views = new Set([...allSql.matchAll(/create view public\.(\w+)/g)].map((m) => m[1]));
for (const [f, s] of src) {
  for (const m of s.matchAll(/\.from\('(\w+)'\)/g)) {
    if (/storage\s*$/.test(s.slice(0, m.index))) continue; // storage bucket, not a table
    if (!tables.has(m[1]) && !views.has(m[1])) fail(`${f}: unknown table ${m[1]}`);
  }
  for (const m of s.matchAll(/!(\w+)_fkey/g)) {
    const ok = [...tables].some(([t, body]) => m[1].startsWith(t + '_') && new RegExp(`\\b${m[1].slice(t.length + 1)}\\s+\\w+[^,\\n]*references`).test(body));
    if (!ok) fail(`${f}: FK hint ${m[0]} does not match schema`);
  }
}

// translations
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, p + k + '.') : [p + k]));
const keys = new Set(flat(JSON.parse(readFileSync('src/locales/en/common.json', 'utf8'))));
let used = 0;
for (const [f, s] of src) for (const m of s.matchAll(/(?<![\w.])t\(\s*'([a-z][\w.]*)'/g)) { used++; if (!keys.has(m[1])) fail(`${f}: missing translation key ${m[1]}`); }

console.log(`rpc calls checked: ${rpcCount}, sql functions: ${fns.size}, tables: ${tables.size}, static t() keys checked: ${used}`);
process.exit(bad ? 1 : 0);
