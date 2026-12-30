#!/usr/bin/env node
/**
 * test-constellation-cache.js — the map beside Ask (Constellation, 2026-12-05):
 * src/brain/constellation-cache.js and paths.js getConstellationDir() (T10).
 *
 *   §1 WHERE: the cache is `<user data>/.constellation/<domain>.json` — never
 *      under the domains folder (Personal Sync's work-tree); after a write the
 *      domains folder is byte-identical; a git work-tree over the domains folder
 *      (what Sync commits) lists no cache file; the app's .gitignore names it.
 *   §2 THE KEY: a written layout is "ready" only for the graph it was computed
 *      from: a new page or link makes it stale, a text edit does not.
 *   §3 ATOMIC: a reader polling while 40 large layouts are written never sees
 *      a partial file; no temp file is left behind.
 *   §4 A file that does not parse, names another domain or another version, or
 *      holds a coordinate outside the cube reads as absent. Odd domain names map
 *      to a hashed file name with no separator.
 *
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR + a domains override, fake HOME.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'cst-cache-')));
const UD = path.join(TMP, 'ud');
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.HOME = path.join(TMP, 'home');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [UD, process.env.HOME]) mkdirSync(d, { recursive: true });
// The bundle shape: the domains folder INSIDE the user-data folder.
const DOMAINS = path.join(UD, 'domains');
mkdirSync(DOMAINS);

const { __setDomainsDirOverride, getDomainsDir } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const { getConstellationDir, getUserDataDir } = await import('../src/brain/paths.js');
const { writeSyntheticDomain } = await import('./fixtures/constellation/brain.mjs');
const wr = await import('../src/brain/wiki-read.js');
const cg = await import('../src/brain/constellation-graph.js');
const cache = await import('../src/brain/constellation-cache.js');
const { computeLayout } = await import('../src/brain/constellation-layout.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
function tree(dir) {
  const out = {};
  const walk = (d, pre) => { for (const n of readdirSync(d, { withFileTypes: true })) { const rel = pre ? pre + '/' + n.name : n.name; if (n.isDirectory()) walk(path.join(d, n.name), rel); else out[rel] = readFileSync(path.join(d, n.name), 'base64'); } };
  walk(dir, '');
  return out;
}
const inside = (parent, child) => { const r = path.relative(parent, child); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };

writeSyntheticDomain(DOMAINS, 'ocean', 120, { seed: 3 });

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 where the cache lives');
{
  const dir = getConstellationDir();
  ok(dir === path.join(getUserDataDir(), '.constellation'), 'getConstellationDir() is <user data>/.constellation', dir);
  ok(!inside(getDomainsDir(), dir), 'never under the domains folder (Personal Sync\'s work-tree)', dir);
  ok(!existsSync(dir), 'a pure resolver: nothing is created by asking');
  const before = tree(DOMAINS);
  const g = await cg.buildDomainGraph('ocean');
  const rec = cache.layoutRecord('ocean', g, computeLayout(g), { kind: 'full' });
  await cache.writeLayoutCache('ocean', rec);
  const file = cache.cacheFilePath('ocean');
  ok(file === path.join(dir, 'ocean.json') && existsSync(file), 'written to <user data>/.constellation/ocean.json');
  ok(JSON.stringify(tree(DOMAINS)) === JSON.stringify(before), 'the domains folder is byte-identical after a write (every file read back)');
  // What Personal Sync would commit: a git work-tree over the domains folder.
  const gitDir = path.join(TMP, 'sync-git');
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };
  execFileSync('git', ['--git-dir', gitDir, '--work-tree', DOMAINS, 'init', '-q'], { env });
  execFileSync('git', ['--git-dir', gitDir, '--work-tree', DOMAINS, 'add', '-A'], { env });
  const tracked = execFileSync('git', ['--git-dir', gitDir, '--work-tree', DOMAINS, 'ls-files'], { env }).toString().split('\n').filter(Boolean);
  ok(tracked.length > 100, 'CONTROL: the work-tree tracks the wiki', tracked.length);
  ok(!tracked.some((f) => f.includes('constellation') || f.endsWith('ocean.json')), 'Sync\'s tracked-file list holds no cache file');
  const ignore = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.gitignore'), 'utf8').split('\n');
  ok(ignore.includes('.constellation/'), 'the app repository\'s .gitignore names .constellation/ (repo mode puts user data beside source)');
  const read = await cache.readLayoutCache('ocean');
  ok(read && read.key === g.key && read.nodes.length === g.nodes.length && read.version === cg.LAYOUT_VERSION, 'reads back the record it wrote');
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 the key: ready only for the graph it was computed from');
{
  const W = path.join(DOMAINS, 'ocean', 'wiki');
  const rec = await cache.readLayoutCache('ocean');
  const someEntity = readdirSync(path.join(W, 'entities'))[0];
  const p = path.join(W, 'entities', someEntity);
  writeFileSync(p, readFileSync(p, 'utf8') + '\nA new sentence with no link in it.\n');
  wr.__clearWikiReadCache('ocean');
  ok((await cg.buildDomainGraph('ocean')).key === rec.key, 'a text edit keeps the layout ready (same key)');
  writeFileSync(p, readFileSync(p, 'utf8') + '\n- [[summaries/' + readdirSync(path.join(W, 'summaries'))[0].replace(/\.md$/, '') + ']]\n');
  wr.__clearWikiReadCache('ocean');
  const k2 = (await cg.buildDomainGraph('ocean')).key;
  ok(k2 !== rec.key, 'a new link makes it stale');
  writeFileSync(path.join(W, 'concepts', 'brand-new.md'), '# Brand new\n');
  wr.__clearWikiReadCache('ocean');
  ok((await cg.buildDomainGraph('ocean')).key !== k2, 'a new page makes it stale');
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 atomic');
{
  // A large record (~3 MB) so a non-atomic write would be visible half-way.
  const g = await cg.buildDomainGraph('ocean');
  const big = { ...cache.layoutRecord('ocean', g, computeLayout(g), { kind: 'full' }) };
  const filler = [];
  for (let i = 0; i < 20000; i++) filler.push({ path: `entities/fill-${i}.md`, title: 'Fill '.repeat(20) + i, kind: 'entity', degree: 0, hub: false, x: 0, y: 0, z: 0 });
  big.nodes = big.nodes.concat(filler);
  big.count = big.nodes.length;
  let reads = 0, partial = 0, stop = false;
  const reader = (async () => {
    while (!stop) {
      let t = null;
      try { t = await readFile(cache.cacheFilePath('ocean'), 'utf8'); } catch { t = null; }
      if (t !== null) { reads++; try { JSON.parse(t); } catch { partial++; } }
      await new Promise((r) => setImmediate(r));
    }
  })();
  for (let i = 0; i < 40; i++) { big.updatedAt = new Date(1e12 + i).toISOString(); await cache.writeLayoutCache('ocean', big); }
  stop = true; await reader;
  ok(reads > 20, 'CONTROL: the reader read the file many times during the writes', reads);
  ok(partial === 0, 'a reader never saw a partial file', `${partial} of ${reads}`);
  const left = readdirSync(getConstellationDir()).filter((f) => f !== 'ocean.json');
  ok(left.length === 0, 'no temp file is left behind', left);
  ok(statSync(cache.cacheFilePath('ocean')).size > 2_000_000, 'PRECONDITION: the record was large', statSync(cache.cacheFilePath('ocean')).size);
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 unusable files read as absent; file names');
{
  const f = cache.cacheFilePath('ocean');
  const good = JSON.parse(readFileSync(f, 'utf8'));
  const tryFile = async (v) => { writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); return cache.readLayoutCache('ocean'); };
  ok(await tryFile('{not json') === null, 'a file that does not parse');
  ok(await tryFile({ ...good, domain: 'other' }) === null, 'a file naming another domain');
  ok(await tryFile({ ...good, version: 99 }) === null, 'another layout version');
  ok(await tryFile({ ...good, nodes: [{ ...good.nodes[0], x: 1.5 }].concat(good.nodes.slice(1)) }) === null, 'a coordinate outside the cube');
  ok(await tryFile({ ...good, edges: [[0, good.nodes.length]] }) === null, 'an edge to a node that is not there');
  ok((await tryFile(good)) !== null, 'CONTROL: the good file reads');
  ok(await cache.readLayoutCache('never-written') === null, 'no file: null');
  for (const odd of ['../escape', 'a/b', 'ünïcode', '.hidden', 'x'.repeat(200), 'trailing.']) {
    const name = cache.cacheFileName(odd);
    ok(/^d-[0-9a-f]{16}\.json$/.test(name), `an odd name maps to a hashed file: ${JSON.stringify(odd).slice(0, 20)}`, name);
  }
  ok(cache.cacheFileName('ocean-2') === 'ocean-2.json' && cache.cacheFileName('shared-team') === 'shared-team.json', 'a plain name is its own file');
  let threw = false;
  try { await cache.writeLayoutCache('ocean', { ...good, domain: 'other' }); } catch { threw = true; }
  ok(threw, 'a record for another domain is refused');
}

section('§ the layout goes with its domain: delete and rename over the real routes');
{
  const { default: express } = await import('express');
  const { default: domainsRouter } = await import('../src/routes/domains.js');
  const app = express(); app.use(express.json()); app.use('/api/domains', domainsRouter);
  const server = await new Promise((r) => { const sv = app.listen(0, '127.0.0.1', () => r(sv)); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/domains/';
  const arrange = async (d) => { wr.__clearWikiReadCache(d); const g = await cg.buildDomainGraph(d); await cache.writeLayoutCache(d, cache.layoutRecord(d, g, computeLayout(g, { ticks: 10 }), { kind: 'full' })); };
  try {
    writeSyntheticDomain(DOMAINS, 'gone-soon', 20, { seed: 21 });
    writeFileSync(path.join(DOMAINS, 'gone-soon', 'CLAUDE.md'), '# Domain: Gone Soon\n');
    await arrange('gone-soon');
    ok(existsSync(cache.cacheFilePath('gone-soon')), 'CONTROL: the domain has a layout file');
    const del = await fetch(base + 'gone-soon', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'gone-soon', basis: (await (await fetch(base + 'gone-soon/delete-preview')).json()).basis }) });
    ok(del.status === 200, 'the domain is deleted (moved to the trash)', del.status);
    ok(!existsSync(cache.cacheFilePath('gone-soon')), '★ deleting a domain removes its layout file (its page titles)');
    writeSyntheticDomain(DOMAINS, 'old-name', 20, { seed: 22 });
    writeFileSync(path.join(DOMAINS, 'old-name', 'CLAUDE.md'), '# Domain: Old Name\n');
    await arrange('old-name');
    const ren = await fetch(base + 'old-name', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: 'New Name' }) });
    ok(ren.status === 200, 'the domain is renamed', ren.status + ' ' + (await ren.text()).slice(0, 200));
    ok(!existsSync(cache.cacheFilePath('old-name')), '★ renaming removes the old name\'s layout file (no old map under a name used again)');
  } finally { await new Promise((r) => server.close(r)); }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
