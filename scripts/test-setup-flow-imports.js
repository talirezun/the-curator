#!/usr/bin/env node
/**
 * test-setup-flow-imports.js — OFFLINE. v4.17.0 (package F, owner A8 "one
 * place to do, many places to see"): NO module outside views/setup/ imports a
 * Setup flow (views/setup/flows/*). Every other page opens a flow only through
 * the door, openSetupAt({...}) / the `curator:open-setup` event — so a flow
 * can never grow a second copy on a page.
 *
 * Reads every .js / .mjs under src/ and desktop/ (comments stripped) and every
 * import / dynamic import / re-export specifier, resolved against the file.
 * The control proves the scan finds a planted import (a mutation-proof built in).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SETUP = path.join(ROOT, 'src/public/next/views/setup');
const FLOWS = path.join(SETUP, 'flows');
let passed = 0, failed = 0;
function ok(c, m, d) { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d ? ' — ' + JSON.stringify(d) : '')); } }

function walk(dir, out) {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.')) continue;
    const p = path.join(dir, n);
    const s = statSync(p);
    if (s.isDirectory()) walk(p, out); else if (/\.(m?js)$/.test(n)) out.push(p);
  }
  return out;
}
// Line comments first: a line comment may hold "flows/*", which must not open a block comment.
const strip = (t) => t.replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1').replace(/\/\*[\s\S]*?\*\//g, '');
/** Every module specifier a source imports (static, dynamic, re-export). */
export function specifiers(src) {
  const t = strip(src);
  const out = [];
  for (const m of t.matchAll(/\b(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g)) out.push(m[1]);
  for (const m of t.matchAll(/\bimport\s*['"]([^'"]+)['"]/g)) out.push(m[1]);
  for (const m of t.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push(m[1]);
  return out;
}
/** The files outside views/setup/ that import a flow module. */
function offenders(files, extra) {
  const bad = [];
  for (const f of files) {
    if (f.startsWith(SETUP + path.sep)) continue;
    const src = (extra && extra[f]) || readFileSync(f, 'utf8');
    for (const s of specifiers(src)) {
      if (!s.startsWith('.') && !s.startsWith('/')) continue;
      const abs = s.startsWith('/next/') ? path.join(ROOT, 'src/public', s) : path.resolve(path.dirname(f), s);
      if (abs === FLOWS || abs.startsWith(FLOWS + path.sep)) bad.push(path.relative(ROOT, f) + ' → ' + s);
    }
  }
  return bad;
}

const files = walk(path.join(ROOT, 'src'), []).concat(walk(path.join(ROOT, 'desktop'), []));
ok(files.length > 100, 'the scan read the app (' + files.length + ' modules)');
const inSetup = files.filter((f) => f.startsWith(SETUP + path.sep) && !f.startsWith(FLOWS + path.sep));
ok(inSetup.some((f) => specifiers(readFileSync(f, 'utf8')).some((s) => /flows\//.test(s))), 'control: views/setup/ itself does import the flows (the scan sees an import)');
const bad = offenders(files);
ok(bad.length === 0, 'no module outside views/setup/ imports views/setup/flows/*', bad);
// Built-in mutation: plant an import in memory.js (in memory only) → caught.
const mem = path.join(ROOT, 'src/public/next/views/memory.js');
const planted = offenders([mem], { [mem]: "import { flow } from './setup/flows/folder.js';\n" + readFileSync(mem, 'utf8') });
ok(planted.length === 1, 'mutation: an import of folder.js planted in memory.js is caught', planted);
const dyn = offenders([mem], { [mem]: "const m = await import('./setup/flows/connect.js');\n" });
ok(dyn.length === 1, 'mutation: a dynamic import is caught too', dyn);
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
