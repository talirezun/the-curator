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
 *   §2b /folder/reveal (fix round 3): a body `path` is never used — only the
 *      configured knowledge folder; a symlinked folder is shown; a missing one
 *      404; non-darwin/win32 501; on a Mac the command is `open -R` (reveal,
 *      never launch a folder named like an app).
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

// ── §2b ──────────────────────────────────────────────────────────────────
section('§2b /folder/reveal');
opened.length = 0;
routes.__setRevealPlatformForTest(() => 'darwin');
r = await call('POST', '/folder/reveal', { path: OUT });
ok(r.status === 200 && opened.length === 1 && opened[0] === DOM, 'a body `path` is never used: only the configured knowledge folder is shown', JSON.stringify({ s: r.status, opened }));
r = await call('POST', '/folder/reveal', { path: OUT, dir: OUT, folder: OUT, domainsDir: OUT });
ok(r.status === 200 && opened.length === 2 && opened[1] === DOM && !opened.includes(OUT), '… nor any other body field', JSON.stringify(opened));
const LINKED_FOLDER = path.join(TMP, 'linked-folder');
symlinkSync(DOM, LINKED_FOLDER);
__setDomainsDirOverride(LINKED_FOLDER);
r = await call('POST', '/folder/reveal', {});
ok(r.status === 200 && opened.length === 3 && opened[2] === LINKED_FOLDER, 'a knowledge folder that is a symlink to a folder is shown (stat, not lstat)', JSON.stringify({ s: r.status, b: r.body, opened }));
__setDomainsDirOverride(path.join(TMP, 'not-there'));
r = await call('POST', '/folder/reveal', { path: OUT });
ok(r.status === 404 && r.body.code === 'no-folder' && opened.length === 3, 'a missing folder: 404 no-folder, nothing shown (and the body path is not a fallback)', JSON.stringify(r.body));
__setDomainsDirOverride(DOM);
routes.__setRevealPlatformForTest(() => 'linux');
r = await call('POST', '/folder/reveal', {});
ok(r.status === 501 && r.body.code === 'reveal-unsupported' && opened.length === 3, 'non-darwin/win32: 501, nothing shown');
routes.__setRevealPlatformForTest(null);
ok(JSON.stringify(routes.revealCommand('darwin', '/x/Notes.app')) === JSON.stringify(['open', ['-R', '/x/Notes.app']]), 'on a Mac the folder is REVEALED (`open -R`), never opened — a folder named like an app is never launched');
ok(JSON.stringify(routes.revealCommand('win32', 'C:\\k')) === JSON.stringify(['explorer.exe', ['C:\\k']]) && routes.revealCommand('linux', '/x') === null, 'Windows: explorer.exe with the folder; elsewhere: no command');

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

// ── §4 (fix round 1) ─────────────────────────────────────────────────────
section('§4 by domain, display names, the oldest change, held-back files (audit F2 F3 F4) — and the REAL output through the page’s model (F6)');
{
  const SM = await import('../src/public/next/views/sync/model.js');
  // F3: byDomain is an object; rows carry display NAMES; '.curator' is never a
  // row; loose files at the top get plain words.
  writeFileSync(path.join(DOM, 'early', 'CLAUDE.md'), '# Domain: Early Computing\n');
  writeFileSync(path.join(DOM, 'reading', 'wiki', 'r.md'), '# r\n');
  writeFileSync(path.join(DOM, 'loose.md'), '# loose\n');
  mkdirSync(path.join(DOM, '.curator', 'computers'), { recursive: true });
  writeFileSync(path.join(DOM, '.curator', 'computers', 'zz9999.json'), '{}\n');
  r = await call('GET', '/overview');
  const pd = r.body.thisComputer.pendingDomains;
  ok(Array.isArray(pd) && pd.length === 3, 'pendingDomains: one row per domain plus the top of the folder (not [] — byDomain is an object)', JSON.stringify(pd));
  ok(pd.some((d) => d.domain === 'early' && d.name === 'Early Computing' && d.count === 2), 'a domain’s row carries its display name', JSON.stringify(pd));
  ok(pd.some((d) => d.domain === '' && d.name === 'files at the top of the folder'), 'loose files: "files at the top of the folder"');
  ok(!pd.some((d) => d.domain === '.curator'), '.curator is never a row');
  // F6: the real answer through the page's own model.
  const og = await call('GET', '/originals');
  const stn = await call('GET', '/status');
  const f = SM.backupFacts({ status: stn.body, overview: r.body, originals: og.body, computers: null });
  const { changesDrawerBody } = await import('../src/public/next/views/sync/page.js');
  // v4.23.0: the panel's By domain table, from the real /pending, named from the real /overview.
  const pending = (await call('GET', '/pending')).body;
  const ch = changesDrawerBody({ domainRows: SM.byDomainRows({ pending, remote: null, names: SM.domainNames(r.body, og.body) }), dir: 'up' }).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  ok(/Early Computing/.test(ch) && !/\bearly\b/.test(ch) && /top of the folder/.test(ch), 'the changes panel (real routes → the By domain table) names domains, never slugs', ch);
  ok(f.pending === r.body.thisComputer.pending && f.pending >= 4, 'backupFacts reads the real pending', JSON.stringify({ f: f.pending, r: r.body.thisComputer.pending }));
  const odm = SM.originalsDrawerModel(og.body);
  ok(odm && odm.domains.some((d) => d.name === 'Early Computing'), 'the original-files drawer (real /originals) says the display name', JSON.stringify(odm && odm.domains));
  // F4: a file arriving today with a 2019 mtime is NOT a 4-year-old change.
  await sync.push();
  writeFileSync(path.join(DOM, 'reading', 'wiki', 'old.md'), '# from 2019\n');
  const { utimesSync } = await import('node:fs');
  utimesSync(path.join(DOM, 'reading', 'wiki', 'old.md'), new Date('2019-03-01T00:00:00Z'), new Date('2019-03-01T00:00:00Z'));
  r = await call('GET', '/overview');
  const oldest = Date.parse(r.body.thisComputer.oldestPendingAt);
  ok(Number.isFinite(oldest) && Date.now() - oldest < 60 * 60 * 1000, 'oldestPendingAt uses the later of mtime and ctime (a 2019 mtime arriving now is fresh)', r.body.thisComputer.oldestPendingAt);
  ok(!r.body.needs.some((n) => n.id === 'stale-changes'), '… so no stale-changes need', JSON.stringify(r.body.needs));
  // F2: a held-back file with nothing pending: never "backed up".
  await sync.push();
  // An AI plugin's settings holding a key: Sync holds it back (never sent).
  mkdirSync(path.join(DOM, '.obsidian', 'plugins', 'ai'), { recursive: true });
  writeFileSync(path.join(DOM, '.obsidian', 'plugins', 'ai', 'data.json'), JSON.stringify({ apiKey: 'k'.repeat(24) }));
  r = await call('GET', '/overview');
  const stHeld = await call('GET', '/status');
  ok(r.body.thisComputer.pending === 0 && stHeld.body.heldBack >= 1, 'a key in a plugin’s settings: nothing pending, held back', JSON.stringify({ p: r.body.thisComputer.pending, h: stHeld.body.heldBack }));
  ok(r.body.headline.wikiBackedUp === false, 'the server’s headline: wikiBackedUp false while a file is held back');
  const fh = SM.backupFacts({ status: stHeld.body, overview: r.body, originals: null, computers: null });
  const { livePicture } = await import('../src/public/next/views/sync/live.js');
  const hh = livePicture({ f: fh, now: Date.now() }).lines[0];
  ok(hh.state !== 'done' && /not backed up/.test(hh.words), 'the page’s headline (real route) never says "backed up" above it', JSON.stringify(hh));
  // F6: the raw-names preview, real, through garbledPreviewModel.
  const rnRouter = (await import('../src/routes/raw-names.js')).default;
  const app2 = express(); app2.use(express.json()); app2.use('/api/raw-names', rnRouter);
  const s2 = await new Promise((res) => { const x = app2.listen(0, '127.0.0.1', () => res(x)); });
  const pv = await fetch(`http://127.0.0.1:${s2.address().port}/api/raw-names/preview`).then((x) => x.json());
  const pm = SM.garbledPreviewModel(pv);
  ok(pm && pm.items.length === 1 && pm.items[0].to === 'Block Labs’ OCC.pdf' && pm.fixable === 1 && /^rn-/.test(pm.basis), 'the real preview through garbledPreviewModel', JSON.stringify(pm));
  s2.close();
}

server.close();
rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-originals-route: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
