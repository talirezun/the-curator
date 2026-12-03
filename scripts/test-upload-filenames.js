#!/usr/bin/env node
/**
 * test-upload-filenames.js — v4.11.2 (item G). OFFLINE.
 *
 * multer reads a part's `filename="…"` as latin1 unless told otherwise, so a
 * UTF-8 name ("Block Labs’ OCC.pdf") reached raw/ as mojibake. Both upload
 * routes (POST /api/ingest and POST /api/ingest/queue) now share
 * MULTER_SHARED_OPTIONS ({ defParamCharset: 'utf8' }). This suite posts a
 * real multipart body, the way a browser sends it (the name's UTF-8 bytes,
 * no charset parameter), through EACH route's own multer instance and
 * asserts the exact bytes of the name the route goes on to save under.
 * Isolated: temp user-data and domains dirs, a fake HOME.
 */
import os from 'node:os';
import path from 'node:path';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'curator-upload-names-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(TMP, 'domains');
process.env.HOME = path.join(TMP, 'home');
process.env.CURATOR_NO_OPEN = '1';

let passed = 0; let failed = 0;
const ok = (label, cond, detail) => {
  if (cond) { passed++; console.log('  ✓ ' + label); }
  else { failed++; console.log('  ✗ ' + label + (detail ? ' — ' + detail : '')); }
};

const express = (await import('express')).default;
const ingest = await import('../src/routes/ingest.js');
const queue = await import('../src/routes/ingest-queue.js');
const { MULTER_SHARED_OPTIONS } = await import('../src/brain/upload-options.js');

const NAMES = ['Block Labs’ OCC.pdf', 'résumé é.md', '日本語のノート.txt', 'plain.txt'];

const app = express();
const seen = [];
const record = (req, res) => {
  const files = req.file ? [req.file] : (req.files || []);
  for (const f of files) { seen.push(f.originalname); try { rmSync(f.path, { force: true }); } catch { /* temp */ } }
  res.json({ n: files.length });
};
app.post('/single', ingest.__upload.single('file'), record);
app.post('/queue', queue.__upload.array('files'), record);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}`;

// A multipart body exactly as a browser writes it: the filename's raw UTF-8
// bytes inside the quotes, with no `filename*=` and no charset parameter.
function body(field, names) {
  const b = '----curatorBoundary' + Math.random().toString(16).slice(2);
  const parts = [];
  for (const n of names) {
    parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${field}"; filename="`, 'latin1'));
    parts.push(Buffer.from(n, 'utf8'));
    parts.push(Buffer.from(`"\r\nContent-Type: text/plain\r\n\r\nhello\r\n`, 'latin1'));
  }
  parts.push(Buffer.from(`--${b}--\r\n`, 'latin1'));
  return { b, buf: Buffer.concat(parts) };
}

try {
  console.log('\n§G — UTF-8 upload file names, through each route\'s own multer');
  ok('the shared options say utf8', MULTER_SHARED_OPTIONS.defParamCharset === 'utf8');
  for (const [route, field] of [['/single', 'file'], ['/queue', 'files']]) {
    for (const name of NAMES) {
      seen.length = 0;
      const { b, buf } = body(field, [name]);
      const r = await fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'multipart/form-data; boundary=' + b }, body: buf });
      const got = seen[0] || '';
      ok(`${route === '/single' ? 'POST /api/ingest' : 'POST /api/ingest/queue'}: "${name}" arrives byte-identical (${Buffer.byteLength(name)} UTF-8 bytes)`,
        r.ok && Buffer.from(got, 'utf8').equals(Buffer.from(name, 'utf8')), JSON.stringify({ status: r.status, got, hex: Buffer.from(got, 'utf8').toString('hex') }));
    }
  }
  // Cross-check: the two routes really use the shared object (one source).
  const srcA = readFileSync(new URL('../src/routes/ingest.js', import.meta.url), 'utf8');
  const srcB = readFileSync(new URL('../src/routes/ingest-queue.js', import.meta.url), 'utf8');
  ok('CROSS-CHECK: both routes spread the ONE shared options object', /\.\.\.MULTER_SHARED_OPTIONS/.test(srcA) && /\.\.\.MULTER_SHARED_OPTIONS/.test(srcB));
} finally {
  server.close();
  try { rmSync(TMP, { recursive: true, force: true }); } catch { /* best effort */ }
}

console.log(`\n${failed ? '✗' : '✓'} test-upload-filenames: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
