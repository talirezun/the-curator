#!/usr/bin/env node
/**
 * v4.12.0 (C-9 · C-10 · C-11): the Backup page's reads over a real Express
 * dispatch of routes/sync.js — /originals, /originals/reveal, /overview and the
 * additive /status needs — against a real connected folder (file:// remote).
 *
 *   §1 /originals (not connected): count, bytes, per domain, the list (relative
 *      paths, never absolute), garbled names counted, platform; a symlinked raw/
 *      and a symlinked file are never counted or followed.
 *   §2 /originals/reveal: an unknown domain 404, a symlinked raw/ 404, a body
 *      path is ignored (only `domain`), non-darwin/win32 501, a real one opens
 *      exactly that domain's raw/.
 *   §3 /overview: 409 sync-not-configured before connecting; after: headline
 *      (originals said, not "everything"), pending, primary by state, needs from
 *      the rules, others named; /status gains needs + needsCount (additive).
 */
import { execSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'originals-route-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(TMP, 'unused');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_DOMAINS_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'folder');
mkdirSync(DOM);
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOM);
const sync = await import('../src/brain/sync.js');
sync.__setSyncTestOverrides({ gitDir: path.join(TMP, 'gitdir'), configFile: path.join(TMP, 'sync-config.json') });
const express = (await import('express')).default;
const routes = await import('../src/routes/sync.js');

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 500) : ''}`); }
const section = (s) => console.log(`\n${s}`);

function domain(name, raws = {}) {
  mkdirSync(path.join(DOM, name, 'wiki'), { recursive: true });
  writeFileSync(path.join(DOM, name, 'CLAUDE.md'), '# ' + name + '\n');
  writeFileSync(path.join(DOM, name, 'wiki', 'index.md'), '# Index\n');
  if (Object.keys(raws).length) mkdirSync(path.join(DOM, name, 'raw'), { recursive: true });
  for (const [n, c] of Object.entries(raws)) writeFileSync(path.join(DOM, name, 'raw', n), c);
}
const GARBLED = Buffer.from('Block Labs’ OCC.pdf', 'utf8').toString('latin1');
domain('early', { 'a.pdf': 'x'.repeat(1000), [GARBLED]: 'y'.repeat(500) });
domain('reading', { 'b.txt': 'z'.repeat(24) });
domain('empty');
const OUT = path.join(TMP, 'outside');
mkdirSync(OUT);
writeFileSync(path.join(OUT, 'secret.pdf'), 's'.repeat(9999));
domain('linked');
symlinkSync(OUT, path.join(DOM, 'linked', 'raw'));
symlinkSync(path.join(OUT, 'secret.pdf'), path.join(DOM, 'reading', 'raw', 'link.pdf'));

const app = express();
app.use(express.json());
app.use('/api/sync', routes.default);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}/api/sync`;
const call = (method, p, body) => fetch(base + p, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, body: await r.json() }));

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 /originals');
let r = await call('GET', '/originals');
ok(r.status === 200 && r.body.ok, '200 while not connected', JSON.stringify(r.body).slice(0, 300));
ok(r.body.count === 3 && r.body.bytes === 1524, 'count and bytes (links never counted)', JSON.stringify({ c: r.body.count, b: r.body.bytes }));
ok(JSON.stringify(r.body.domains.map((d) => [d.domain, d.count, d.bytes])) === '[["early",2,1500],["reading",1,24]]', 'per domain', JSON.stringify(r.body.domains));
ok(r.body.list.split('\n').length === 3 && r.body.list.split('\n').every((l) => !l.startsWith('/') && /\/raw\//.test(l)), 'the list: relative paths', r.body.list);
ok(!r.body.list.includes('secret') && !JSON.stringify(r.body).includes(TMP), 'nothing behind a link, no absolute path');
ok(r.body.garbled.count === 1 && r.body.garbled.domains[0] === 'early', 'garbled names counted');
ok(r.body.platform === process.platform && 'timeMachine' in r.body, 'platform and the Time Machine field');

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 /originals/reveal');
const opened = [];
routes.__setOriginalsRevealerForTest((dir, cb) => { opened.push(dir); cb(null); });
routes.__setRevealPlatformForTest(() => 'darwin');
r = await call('POST', '/originals/reveal', { domain: 'nope' });
ok(r.status === 404 && r.body.code === 'no-originals', 'unknown domain 404');
r = await call('POST', '/originals/reveal', { domain: 'linked' });
ok(r.status === 404 && opened.length === 0, 'a symlinked raw/ is refused, nothing opened');
r = await call('POST', '/originals/reveal', { domain: 'empty' });
ok(r.status === 404, 'a domain with no raw/ 404');
r = await call('POST', '/originals/reveal', { domain: 'early', path: '/etc' });
ok(r.status === 200 && opened.length === 1 && opened[0] === path.join(DOM, 'early', 'raw'), 'opens exactly that domain’s raw/ (a body path ignored)', JSON.stringify(opened));
routes.__setRevealPlatformForTest(() => 'linux');
r = await call('POST', '/originals/reveal', { domain: 'early' });
ok(r.status === 501 && r.body.code === 'reveal-unsupported' && opened.length === 1, 'non-darwin/win32: 501, nothing opened');
routes.__setRevealPlatformForTest(null);

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 /overview and /status needs');
r = await call('GET', '/overview');
ok(r.status === 409 && r.body.code === 'sync-not-configured', 'not connected: 409');
const remote = path.join(TMP, 'remote.git');
execSync(`git init -q --bare -b main "${remote}"`);
await sync.setup(`file://${remote}`, 't', 'push');
r = await call('GET', '/overview');
ok(r.status === 200 && r.body.ok && r.body.configured, 'connected: 200', JSON.stringify(r.body).slice(0, 400));
ok(r.body.headline.originals && r.body.headline.originals.count === 3, 'the headline carries the originals (never "everything")');
ok(r.body.thisComputer.pending === 0 && r.body.primary === null && Array.isArray(r.body.needs) && r.body.needs.length === 0, 'just backed up: nothing pending, no need, Back up now secondary', JSON.stringify({ p: r.body.thisComputer.pending, pr: r.body.primary, n: r.body.needs }));
ok(r.body.remote.files > 0 && r.body.remote.domains === 4, 'GitHub side counted from origin/main (dot tops excluded)', JSON.stringify(r.body.remote));
writeFileSync(path.join(DOM, 'early', 'wiki', 'new.md'), '# new\n');
r = await call('GET', '/overview');
ok(r.body.thisComputer.pending >= 1 && r.body.primary === 'back-up-now', 'a pending change: Back up now primary');
ok(typeof r.body.thisComputer.oldestPendingAt === 'string' && r.body.needs.length === 0, 'fresh change: oldest known, not stale');
const st = await call('GET', '/status');
ok(Array.isArray(st.body.needs) && st.body.needsCount === 0 && st.body.changesCount >= 1, '/status: needs and needsCount added, changesCount unchanged', JSON.stringify(st.body).slice(0, 300));
// A merge stopped part-way is a need.
writeFileSync(path.join(TMP, 'gitdir', 'MERGE_HEAD'), '0'.repeat(40) + '\n');
const st2 = await call('GET', '/status');
ok(st2.body.needs.some((n) => n.id === 'merge-stopped') && st2.body.needsCount >= 1, 'MERGE_HEAD present: merge-stopped need', JSON.stringify(st2.body.needs));
rmSync(path.join(TMP, 'gitdir', 'MERGE_HEAD'));

server.close();
rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-originals-route: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
