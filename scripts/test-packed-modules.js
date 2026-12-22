#!/usr/bin/env node
/**
 * test-packed-modules.js — OFFLINE (v4.22.0, audit B3 7). The app leaves parts of node_modules out
 * (desktop/electron-builder.yml, extraResources). This copies exactly what IS packed into a folder of
 * its own, beside the app's own files, and runs the app there: every module of src/brain, src/routes
 * and mcp/tools loads, so do the libraries, a PDF is read, the phone's copy is built, and every licence
 * file is still there. test-helpers/app-probe.mjs asks; check-built-app.mjs asks the BUILT app the same.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, copyFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { globRe, filesUnder } from './test-helpers/runtime-files.mjs';
import { probeApp, probeProblems, PDF_WORDS } from './test-helpers/app-probe.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0; let fail = 0;
const ok = (c, name, d) => { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 1500))); } };

const yml = readFileSync(path.join(ROOT, 'desktop', 'electron-builder.yml'), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l));
/** The filter list of the top-level extraResources entry, which copies node_modules. */
function nodeModulesFilter() {
  let i = yml.findIndex((l) => /^extraResources:\s*$/.test(l));
  i = yml.findIndex((l, n) => n > i && /^\s+filter:\s*$/.test(l));
  const out = [];
  for (let n = i + 1; n < yml.length && /^\s+-\s/.test(yml[n]); n++) out.push(yml[n].replace(/^\s+-\s+/, '').trim().replace(/^'(.*)'$/, '$1'));
  return out;
}
const filter = nodeModulesFilter();
const yes = filter.filter((g) => !g.startsWith('!'));
const no = filter.filter((g) => g.startsWith('!')).map((g) => globRe(g.slice(1)));
const packed = (rel) => !no.some((r) => r.test(rel));

const all = [];
(function walk(d, rel) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walk(path.join(d, e.name), p); else if (e.isFile()) all.push(p);
  }
}(path.join(ROOT, 'node_modules'), ''));

const tmp = mkdtempSync(path.join(os.tmpdir(), 'cur-packed-'));
try {
  const app = path.join(tmp, 'app');
  let kept = 0; let keptBytes = 0; let outBytes = 0;
  const made = new Set();
  for (const rel of all) {
    const from = path.join(ROOT, 'node_modules', ...rel.split('/'));
    const size = statSync(from).size;
    if (!packed(rel)) { outBytes += size; continue; }
    const to = path.join(app, 'node_modules', ...rel.split('/'));
    if (!made.has(path.dirname(to))) { mkdirSync(path.dirname(to), { recursive: true }); made.add(path.dirname(to)); }
    copyFileSync(from, to);
    kept++; keptBytes += size;
  }
  for (const d of ['src', 'mcp', 'bin']) cpSync(path.join(ROOT, d), path.join(app, d), { recursive: true });
  for (const f of ['cloud/worker/util.js', 'cloud/dist/worker.mjs']) { mkdirSync(path.join(app, path.dirname(f)), { recursive: true }); copyFileSync(path.join(ROOT, f), path.join(app, f)); }
  copyFileSync(path.join(ROOT, 'package.json'), path.join(app, 'package.json'));

  console.log('\n§1 what stays out');
  console.log(`  (${kept} of ${all.length} files packed: ${(keptBytes / 1048576).toFixed(1)} MB; ${(outBytes / 1048576).toFixed(1)} MB left out)`);
  ok(yes.length === 1 && yes[0] === '**/*', 'CONTROL: the list is "everything, less the exclusions"', yes);
  ok(outBytes > 25 * 1048576, 'at least 25 MB of node_modules is left out');
  const licence = all.filter((f) => /(^|\/)(licen[cs]e|copying|notice)[^/]*$/i.test(f) && !/\.(ts|map)$/i.test(f));
  ok(licence.length > 100 && licence.every(packed), `every licence and notice file is packed (${licence.length})`, licence.filter((f) => !packed(f)));
  ok(all.filter((f) => f.startsWith('pdf-parse/lib/pdf.js/v1.10.100/') && !f.endsWith('.map')).every(packed), 'the pdf.js pdf-parse opens by default is whole');
  const asked = new Set();
  for (const f of [...filesUnder(ROOT, 'src'), ...filesUnder(ROOT, 'mcp')].filter((f) => /\.m?js$/.test(f) && !f.startsWith('src/public/'))) {
    for (const m of readFileSync(path.join(ROOT, f), 'utf8').matchAll(/\bv(?:1\.9\.426|1\.10\.88|2\.0\.550)\b/g)) asked.add(`${f}: ${m[0]}`);
  }
  ok(asked.size === 0, 'no file of the app asks for a pdf.js that is left out', [...asked]);

  console.log('\n§2 the app runs on what is left');
  const { dependencies } = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const serverSha = (rel) => createHash('sha256').update(readFileSync(path.join(ROOT, ...rel))).digest('hex');
  // The same questions check-built-app.mjs asks the built app.
  const wrong = () => probeProblems(probeApp(app, { dependencies }), { serverSha });
  const a = probeApp(app, { dependencies });
  ok(a.n > 100 && a.bad.length === 0, `${a.n} modules and every library load from the packed files`, a.bad);
  ok(a.pdf[0] === PDF_WORDS, 'a PDF is read from the packed files alone, by the app\'s own reader', a.pdf);
  ok(a.pdf.length === 4 && a.pdf.every((x) => x === PDF_WORDS), 'and one whose xref table is a few bytes off', a.pdf);
  ok(a.thread && a.thread.page && a.thread.files > 0, 'the phone\'s copy is built in its thread', a.thread);
  ok(probeProblems(a, { serverSha }).length === 0, 'so the built app\'s check has nothing to say', probeProblems(a, { serverSha }));

  console.log('\n§3 an app that lacks one of them is refused');
  const without = (rel, body) => {
    const f = path.join(app, ...rel.split('/')); const had = readFileSync(f);
    if (body === undefined) rmSync(f); else writeFileSync(f, body);
    try { return wrong(); } finally { writeFileSync(f, had); }
  };
  const pdfWorker = without('node_modules/pdf-parse/lib/pdf.js/v1.10.100/build/pdf.worker.js');
  ok(pdfWorker.some((x) => /does not read a PDF/.test(x)), 'pdf.js\'s own worker left out: said', pdfWorker);
  const silent = without('src/brain/cloud-index-worker.js', '// nothing\n');
  ok(silent.some((x) => /thread/.test(x)) && silent.every((x) => /thread/.test(x)), 'a thread that never answers: said, and nothing else', silent);
  const lib = without('node_modules/jsonrepair/package.json');
  ok(lib.length > 0, 'a library that is not whole: said', lib);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
