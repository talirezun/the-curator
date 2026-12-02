#!/usr/bin/env node
/**
 * test-domain-files.js — OFFLINE suite. No network, no API key, no LLM.
 *
 * The two read-only backends the rebuilt Domain page (phase 3, 2026-11-28) adds:
 *   1. GET /api/wiki/:domain/list?include=stats — per-page size, clock, links
 *      in and out for the Pro Pages table, from the reader's cached link index.
 *   2. GET /api/wiki/:domain/files and /file — the Pro Files tab: raw sources,
 *      index.md, log.md, the schema and other non-page files, read-only.
 *
 * What it proves: a flagless list is unchanged; the link counts match the
 * reader's own backlinks for the same page (a dumb cross-check); a read can
 * only PICK a listed file (traversal, absolute paths, unlisted names, a
 * symlink in raw/ and a dot-file are all refused); a read never writes.
 *
 * Isolated via CURATOR_TEST_USER_DATA_DIR + CURATOR_TEST_DOMAINS_DIR set
 * before any app module is imported.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, readdirSync, statSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const TMP = mkdtempSync(path.join(tmpdir(), 'curator-dmfiles-'));
const TMP_USER = path.join(TMP, 'userdata');
const TMP_DOMAINS = path.join(TMP, 'domains');
for (const d of [TMP_USER, TMP_DOMAINS]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = TMP_USER;
process.env.CURATOR_TEST_DOMAINS_DIR = TMP_DOMAINS;
delete process.env.DOMAINS_PATH;

const { default: wikiRouter } = await import('../src/routes/wiki.js');
const { default: express } = await import('express');
const { getBacklinks, __clearWikiReadCache } = await import('../src/brain/wiki-read.js');

let passed = 0, failed = 0;
function assert(cond, label, err) {
  if (cond) { passed++; console.log('  ✓ ' + label); } else { failed++; console.log('  ✗ ' + label + (err ? '\n    └─ ' + err : '')); }
}
const eq = (label, a, b) => assert(JSON.stringify(a) === JSON.stringify(b), label, 'got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b));
const section = (s) => console.log('\n── ' + s + ' ──');

const D = path.join(TMP_DOMAINS, 'acme');
for (const f of ['wiki/entities', 'wiki/concepts', 'wiki/summaries', 'wiki/notes/deep', 'raw']) mkdirSync(path.join(D, f), { recursive: true });
writeFileSync(path.join(D, 'CLAUDE.md'), '# schema\n');
writeFileSync(path.join(D, 'wiki/index.md'), '# Index\n- [[entities/foo]]\n');
writeFileSync(path.join(D, 'wiki/log.md'), '# Log\n');
writeFileSync(path.join(D, 'wiki/entities/foo.md'), '# Foo\nSee [[bar]] and [[concepts/bar]] and [[entities/ghost]]. Itself: [[foo]].\n');
writeFileSync(path.join(D, 'wiki/concepts/bar.md'), '# Bar\nBack to [[foo]].\n');
writeFileSync(path.join(D, 'wiki/summaries/src.md'), '---\nsource: a.md\n---\n# Src\n[[foo]] [[bar]] [[foo]]\n');
writeFileSync(path.join(D, 'wiki/stray.md'), '# Stray root note\n[[foo]]\n');
writeFileSync(path.join(D, 'wiki/notes/deep/n.md'), '# Nested\n');
writeFileSync(path.join(D, 'raw/a.md'), '# Original A\nhello\n');
writeFileSync(path.join(D, 'raw/.raw-manifest.jsonl'), '{}\n');
writeFileSync(path.join(D, 'raw/bin.dat'), Buffer.from([0, 1, 2, 0, 3]));
const OUTSIDE = path.join(TMP, 'secret.txt');
writeFileSync(OUTSIDE, 'SECRET-OUTSIDE');
let linked = false;
try { symlinkSync(OUTSIDE, path.join(D, 'raw/link.md')); linked = true; } catch { /* no symlinks on this platform */ }
// v4.4.0 fix round (audit M3 / minor 3): the "other" area skips a symlinked
// .md and a symlinked folder; a binary other file is refused; a big one is cut.
const OUTSIDE_DIR = path.join(TMP, 'outside-notes');
mkdirSync(OUTSIDE_DIR, { recursive: true });
writeFileSync(path.join(OUTSIDE_DIR, 'leak.md'), '# SECRET-DIR\n');
let linkedOther = false;
try {
  symlinkSync(path.join(OUTSIDE_DIR, 'leak.md'), path.join(D, 'wiki/linked-note.md'));
  symlinkSync(OUTSIDE_DIR, path.join(D, 'wiki/linked-dir'));
  linkedOther = true;
} catch { /* no symlinks on this platform */ }
writeFileSync(path.join(D, 'wiki/notes/binary.md'), Buffer.concat([Buffer.from('# looks like text'), Buffer.from([0, 0, 1, 2])]));
writeFileSync(path.join(D, 'wiki/notes/huge.md'), '# Huge\n' + 'é'.repeat(150 * 1024));
// A second domain whose raw/ and wiki/ are THEMSELVES links (minor 3).
const L = path.join(TMP_DOMAINS, 'linky');
mkdirSync(L, { recursive: true });
writeFileSync(path.join(L, 'CLAUDE.md'), '# schema\n');
const REAL = path.join(TMP, 'real-elsewhere');
for (const f of ['raw', 'wiki/entities']) mkdirSync(path.join(REAL, f), { recursive: true });
writeFileSync(path.join(REAL, 'raw/elsewhere.md'), 'SECRET-RAW\n');
writeFileSync(path.join(REAL, 'wiki/index.md'), 'SECRET-INDEX\n');
writeFileSync(path.join(REAL, 'wiki/note.md'), 'SECRET-NOTE\n');
let linkedDirs = false;
try { symlinkSync(path.join(REAL, 'raw'), path.join(L, 'raw')); symlinkSync(path.join(REAL, 'wiki'), path.join(L, 'wiki')); linkedDirs = true; } catch { /* no symlinks */ }

const app = express();
app.use('/api/wiki', wikiRouter);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const PORT = server.address().port;
const get = async (p) => { const res = await fetch('http://127.0.0.1:' + PORT + p); return { status: res.status, body: await res.json() }; };

function snapshot(dir) {
  const out = [];
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else out.push(f + ':' + (e.isSymbolicLink() ? 'L' : statSync(f).mtimeMs + ':' + statSync(f).size)); } };
  walk(dir); return out.sort().join('\n');
}

try {
  const before = snapshot(D);

  section('1. the list without stats is unchanged; with stats it carries four figures');
  const plain = await get('/api/wiki/acme/list');
  eq('a flagless entry has exactly the shipped fields', Object.keys(plain.body.entries[0]).sort(), ['folder', 'path', 'slug', 'title']);
  __clearWikiReadCache();
  const st = await get('/api/wiki/acme/list?include=stats');
  const by = Object.fromEntries(st.body.entries.map((e) => [e.path, e]));
  // "Your brain" (2026-12-02): + sourcesIn (summaries linking in); a summary
  // with a declared `source:` also carries `source` (test-your-brain-domain §8).
  eq('…with stats, an entry adds bytes, changedAt, linksIn, linksOut, sourcesIn',
    Object.keys(by['entities/foo.md']).sort(), ['bytes', 'changedAt', 'folder', 'linksIn', 'linksOut', 'path', 'slug', 'sourcesIn', 'title']);
  eq('foo links out to four distinct targets (bar, concepts/bar, entities/ghost, itself)', by['entities/foo.md'].linksOut, 4);
  eq('summaries/src links out twice (a repeated link counts once)', by['summaries/src.md'].linksOut, 2);
  // foo is linked from bar, src and the stray root note (three distinct pages).
  eq('foo has three OTHER pages linking in (its link to itself is not counted)', by['entities/foo.md'].linksIn, 3);
  eq('a page never counts its own links as links in (bar: foo + src)', by['concepts/bar.md'].linksIn, 2);
  eq('nothing links to the summary', by['summaries/src.md'].linksIn, 0);
  assert(by['entities/foo.md'].bytes === statSync(path.join(D, 'wiki/entities/foo.md')).size, 'bytes is the file size');
  assert(!Number.isNaN(Date.parse(by['entities/foo.md'].changedAt)), 'changedAt is an ISO date');

  section('2. DUMB CROSS-CHECK: links in equals the reader\'s own backlinks count');
  for (const [p, e] of Object.entries(by)) {
    const [folder, file] = p.split('/');
    const bl = await getBacklinks('acme', folder, file.replace(/\.md$/, ''));
    const others = bl.filter((b) => b.path !== p).length;
    eq('linksIn of ' + p + ' = backlinks (' + others + ')', e.linksIn, others);
  }

  section('3. the Files listing');
  const files = await get('/api/wiki/acme/files');
  assert(files.status === 200 && files.body.ok === true, 'GET /files answers 200');
  eq('raw: regular files only, no dot-file, no symlink', files.body.raw.map((f) => f.name), ['a.md', 'bin.dat']);
  eq('wiki: index.md and log.md', files.body.wiki.map((f) => f.name), ['index.md', 'log.md']);
  eq('schema: CLAUDE.md', files.body.schema.map((f) => f.name), ['CLAUDE.md']);
  eq('other: the stray and nested notes, never a listed page, never a symlinked file or folder (mutation 08)', files.body.other.map((f) => f.name), ['notes/binary.md', 'notes/deep/n.md', 'notes/huge.md', 'stray.md']);
  if (!linkedOther) console.log('  (symlink case for other: this platform made no symlink)');
  assert(!JSON.stringify(files.body).includes('linked'), 'no linked name appears anywhere in the listing');
  if (linkedDirs) {
    const lk = await get('/api/wiki/linky/files');
    assert(lk.status === 200 && lk.body.raw.length === 0 && lk.body.wiki.length === 0 && lk.body.other.length === 0,
      'a raw/ or wiki/ that is itself a link lists nothing (minor 3)', JSON.stringify(lk.body));
    const lr = await get('/api/wiki/linky/file?area=wiki&name=index.md');
    assert(lr.status === 404 && !JSON.stringify(lr.body).includes('SECRET'), '…and nothing behind it can be read');
  }
  assert(!JSON.stringify(files.body).includes(TMP), 'no absolute path in the listing');
  assert((await get('/api/wiki/nope/files')).status === 404, 'an unknown domain is a 404');

  section('4. a read can only PICK a listed file');
  const a = await get('/api/wiki/acme/file?area=raw&name=a.md');
  assert(a.status === 200 && a.body.text.includes('Original A'), 'a raw text source reads');
  const idx = await get('/api/wiki/acme/file?area=wiki&name=index.md');
  assert(idx.status === 200 && idx.body.text.startsWith('# Index'), 'index.md reads');
  const other = await get('/api/wiki/acme/file?area=other&name=notes%2Fdeep%2Fn.md');
  assert(other.status === 200 && other.body.text.includes('Nested'), 'a nested other file reads');
  const sch = await get('/api/wiki/acme/file?area=schema&name=CLAUDE.md');
  assert(sch.status === 200 && sch.body.text.includes('schema'), 'the schema reads');
  const obin = await get('/api/wiki/acme/file?area=other&name=notes%2Fbinary.md');
  assert(obin.status === 422 && obin.body.reason === 'binary' && !obin.body.text, 'a binary OTHER file is refused, never sent (mutation 22)', JSON.stringify(obin.body).slice(0, 200));
  const huge = await get('/api/wiki/acme/file?area=other&name=notes%2Fhuge.md');
  assert(huge.status === 200 && huge.body.truncated === true && Buffer.byteLength(huge.body.text) <= 200 * 1024 && huge.body.text.startsWith('# Huge'),
    'an OTHER file over 200 KB is cut at the read cap, on a character boundary (mutation 23)', huge.body && huge.body.truncated + ' ' + Buffer.byteLength(huge.body.text || ''));
  assert(!/\uFFFD/.test(huge.body.text || ''), '…never in the middle of a character');
  const bin = await get('/api/wiki/acme/file?area=raw&name=bin.dat');
  assert(bin.status === 422 && bin.body.reason === 'binary', 'a binary raw file is refused, never sent');
  for (const [area, name, why] of [
    ['raw', '../wiki/index.md', 'traversal'],
    ['raw', OUTSIDE, 'an absolute path'],
    ['raw', '.raw-manifest.jsonl', 'a dot-file'],
    ['raw', 'link.md', 'a symlink'],
    ['wiki', 'entities/foo.md', 'a page under the wrong area'],
    ['other', '../CLAUDE.md', 'traversal in other'],
    ['schema', '../../secret.txt', 'traversal in schema'],
    ['bogus', 'a.md', 'an unknown area'],
  ]) {
    const r = await get('/api/wiki/acme/file?area=' + area + '&name=' + encodeURIComponent(name));
    assert(r.status === 404 && !JSON.stringify(r.body).includes('SECRET'), why + ' is refused as not listed');
  }
  if (!linked) console.log('  (symlink case: this platform made no symlink; the row above still proves refusal of the name)');

  section('5. nothing was written');
  eq('the domain folder is byte-for-byte as it was (names, sizes, clocks)', snapshot(D), before);
} finally {
  server.close();
  rmSync(TMP, { recursive: true, force: true });
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) { console.log('FAIL'); process.exit(1); }
