#!/usr/bin/env node
/**
 * test-packed-modules.js — OFFLINE (v4.22.0, audit B3 7). The app leaves parts of node_modules out
 * (desktop/electron-builder.yml, extraResources). This copies exactly what IS packed into a folder of
 * its own, beside the app's own files, and runs the app there: every module of src/brain, src/routes
 * and mcp/tools loads, so do the libraries, a PDF is read, and every licence file is still there.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, copyFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { globRe, filesUnder } from './test-helpers/runtime-files.mjs';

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
  const code = `
    const { readdirSync } = await import('node:fs'); const path = await import('node:path'); const { pathToFileURL } = await import('node:url');
    const app = process.env.PACKED_APP; const bad = []; let n = 0;
    // (skipped below: a template the app fills in, and a module that only runs as a worker thread)
    const walk = async (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (/\\.m?js$/.test(e.name) && !e.name.endsWith('.template.mjs') && e.name !== 'constellation-worker.js') { n++; try { await import(pathToFileURL(p).href); } catch (err) { bad.push(p.slice(app.length) + ': ' + err.message); } } } };
    for (const d of ['src/brain', 'src/routes', 'mcp/tools']) await walk(path.join(app, ...d.split('/')));
    const req = (await import('node:module')).createRequire(path.join(app, 'package.json'));
    const pkg = req(path.join(app, 'package.json'));
    const libs = [...Object.keys(pkg.dependencies).filter((d) => d !== 'pdf-parse' && d !== '@modelcontextprotocol/sdk'),
      ...['server/index.js', 'server/stdio.js', 'client/index.js', 'client/stdio.js', 'types.js'].map((s) => '@modelcontextprotocol/sdk/' + s)];
    for (const lib of libs) { try { await import(pathToFileURL(req.resolve(lib)).href); } catch (err) { bad.push(lib + ': ' + err.message); } }
    // Through the app's own reader (src/brain/pdf-text.js), not pdf-parse: a small Buffer handed to
    // pdf.js 1.10 lands in Node's shared pool, and that reading passes or fails by the pool's fill.
    const pdf = [];
    try {
      const { readPdf } = await import(pathToFileURL(path.join(app, 'src', 'brain', 'pdf-text.js')).href);
      const text = 'BT /F1 12 Tf 72 720 Td (Packed 12,500 EUR) Tj ET';
      const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Length ' + text.length + ' >>\\nstream\\n' + text + '\\nendstream'];
      for (const off of [0, 1, 7, -3]) {
      let out = '%PDF-1.4\\n'; const at = [];
      objs.forEach((o, i) => { at.push(out.length); out += (i + 1) + ' 0 obj\\n' + o + '\\nendobj\\n'; });
      const x = out.length;
      out += 'xref\\n0 ' + (objs.length + 1) + '\\n0000000000 65535 f \\n' + at.map((a) => String(a + off).padStart(10, '0') + ' 00000 n \\n').join('');
      out += 'trailer\\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\\nstartxref\\n' + x + '\\n%%EOF';
      pdf.push((await readPdf(Buffer.from(out, 'latin1'))).text.trim());
      }
    } catch (err) { bad.push('pdf: ' + err.message); }
    process.stdout.write('\\nANSWER ' + JSON.stringify({ n, bad, pdf }) + '\\n'); process.exit(0);`;
  for (const d of ['userdata', 'domains', 'logs', 'home']) mkdirSync(path.join(tmp, d));
  writeFileSync(path.join(tmp, 'probe.mjs'), code);
  const r = spawnSync(process.execPath, [path.join(tmp, 'probe.mjs')], {
    cwd: tmp, encoding: 'utf8', timeout: 90000, windowsHide: true,
    env: {
      PATH: process.env.PATH, ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
      HOME: path.join(tmp, 'home'), USERPROFILE: path.join(tmp, 'home'), PACKED_APP: app, CURATOR_NO_OPEN: '1', DOTENV_CONFIG_PATH: path.join(tmp, 'none.env'),
      CURATOR_TEST_USER_DATA_DIR: path.join(tmp, 'userdata'), CURATOR_TEST_DOMAINS_DIR: path.join(tmp, 'domains'), CURATOR_TEST_LOG_FALLBACK_DIR: path.join(tmp, 'logs'),
    },
  });
  const m = /^ANSWER (.*)$/m.exec(r.stdout || '');
  const a = m ? JSON.parse(m[1]) : { n: 0, bad: [String(r.stderr || r.error).slice(-800)], pdf: null };
  ok(a.n > 100 && a.bad.length === 0, `${a.n} modules and every library load from the packed files`, a.bad);
  ok(a.pdf && a.pdf[0] === 'Packed 12,500 EUR', 'a PDF is read from the packed files alone, by the app\'s own reader', a.pdf);
  ok(a.pdf && a.pdf.length === 4 && a.pdf.every((t) => t === 'Packed 12,500 EUR'), 'and one whose xref table is a few bytes off', a.pdf);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
