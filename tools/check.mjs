// Does it all hang together? Follows every import from the page and lists what is missing, what nobody loads, and what is
// written but used nowhere, not even in its own file (page, tests, tools and dev pages all count). Syntax and import names are checked by tools/build.mjs.
//   node tools/check.mjs
import { readFile, readdir, stat } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { ROOT } from './serve.mjs';

const FROM = /(?:^|[\s;}])(?:import|export)\s*([\w*{}\s,$]+?)\s*from\s*['"]([^'"]+)['"]/g;
const LAZY = /(?:(?:const|let|var)?\s*\{([^}]*)\}\s*=\s*(?:await\s*)?)?import\(\s*['"]([^'"]+)['"]\s*\)/g;
const BARE = /(?:^|[\s;}])import\s*['"]([^'"]+)['"]/g;
const EXPORTS = [/export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([\w$]+)/g, /export\s*\{([^}]*)\}(?!\s*from)/g];
const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1'); // a comment may show an import as an example

async function under(dir) {
  const out = [];
  for (const e of await readdir(join(ROOT, dir), { withFileTypes: true }).catch(() => [])) out.push(...(e.isDirectory() ? await under(join(dir, e.name)) : [join(dir, e.name)]));
  return out;
}
const problems = [], used = new Map(), sources = new Map(), reached = new Set();
const read = async (rel) => { if (!sources.has(rel)) sources.set(rel, strip(await readFile(join(ROOT, rel), 'utf8').catch(() => ''))); return sources.get(rel); };
const use = (rel, name) => used.set(rel, (used.get(rel) || new Set()).add(name));

function importsOf(rel, src) {
  const out = [], to = (spec) => (spec.startsWith('/') ? spec.slice(1) : spec.startsWith('.') ? relative(ROOT, join(ROOT, dirname(rel), spec)) : null);
  for (const m of src.matchAll(FROM)) out.push([to(m[2]), m[1]]);
  for (const m of src.matchAll(LAZY)) out.push([to(m[2]), m[1] ? `{${m[1]}}` : '*']);
  for (const m of src.matchAll(BARE)) out.push([to(m[1]), '']);
  return out.filter(([f]) => f);
}
function note(rel, src) {
  const list = importsOf(rel, src);
  for (const [f, names] of list) {
    if (/\*/.test(names)) use(f, '*');
    for (const m of names.matchAll(/\{([^}]*)\}/g)) for (const n of m[1].split(',')) use(f, n.trim().split(/\s+as\s+|\s*:\s*/)[0]);
  }
  return list.map(([f]) => f);
}

const page = await readFile(join(ROOT, 'index.html'), 'utf8');
const queue = [/<script type="module" src="([^"]+)"/.exec(page)[1]];
while (queue.length) {
  const f = queue.pop();
  if (reached.has(f)) continue;
  reached.add(f);
  if (!(await stat(join(ROOT, f)).catch(() => null))) { problems.push(`missing: ${f}`); continue; }
  queue.push(...note(f, await read(f)));
}
const styles = [...page.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)"/g)].map((m) => m[1]);
for (const css of styles) if (!(await stat(join(ROOT, css)).catch(() => null))) problems.push(`missing: ${css}`);
for (const f of await under('css')) if (!styles.includes(f)) problems.push(`never linked: ${f}`);
for (const dir of ['tests', 'tools', 'dev']) for (const f of await under(dir)) note(f, await read(f));

for (const f of await under('js')) {
  if (!reached.has(f)) { problems.push(`never imported: ${f}`); continue; }
  const names = new Set(), src = await read(f), asked = used.get(f) || new Set();
  for (const m of src.matchAll(EXPORTS[0])) names.add(m[1]);
  for (const m of src.matchAll(EXPORTS[1])) for (const n of m[1].split(',')) names.add(n.trim().split(/\s+as\s+/).pop());
  if (!asked.has('*')) for (const n of names) if (n && !asked.has(n) && src.split(new RegExp(`(?<![\\w$])${n.replace('$', '\\$')}(?![\\w$])`)).length < 3) problems.push(`used nowhere: ${n} in ${f}`);
}
console.log(`${reached.size} modules, ${styles.length} stylesheets`);
for (const p of problems) console.log(`  ${p}`);
process.exitCode = problems.length ? 1 : 0;
