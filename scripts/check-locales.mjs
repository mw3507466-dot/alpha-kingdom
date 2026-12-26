// Verifies Arabic and English locale files have identical key sets and no empty values.
import { readdirSync, readFileSync } from 'node:fs';
const flat = (o, p = '') =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? flat(v, p + k + '.') : [[p + k, v]],
  );
let failed = false;
for (const f of readdirSync('src/locales/en')) {
  const en = Object.fromEntries(flat(JSON.parse(readFileSync(`src/locales/en/${f}`, 'utf8'))));
  const ar = Object.fromEntries(flat(JSON.parse(readFileSync(`src/locales/ar/${f}`, 'utf8'))));
  for (const k of Object.keys(en))
    if (!(k in ar)) {
      console.error(`[${f}] missing in ar: ${k}`);
      failed = true;
    }
  for (const k of Object.keys(ar))
    if (!(k in en)) {
      console.error(`[${f}] missing in en: ${k}`);
      failed = true;
    }
  for (const [k, v] of [...Object.entries(en), ...Object.entries(ar)])
    if (!String(v).trim()) {
      console.error(`[${f}] empty: ${k}`);
      failed = true;
    }
  console.log(`${f}: ${Object.keys(en).length} keys (en) / ${Object.keys(ar).length} keys (ar)`);
}
process.exit(failed ? 1 : 0);
