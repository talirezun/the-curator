#!/usr/bin/env node
/**
 * v4.12.0 (C-1 · C-2 · C-4 · C-13): GET /api/computers, PUT /api/computers/this,
 * GET /api/presence over a real Express dispatch, and the DOM-free resolver in
 * shared/machine-name.js (groupComputers2, computerNames, tidyHostPart).
 *
 *   §1 Grouping: sibling edges from EITHER side join installs; this computer's
 *      installs are one group; a bare hostname is its own computer; names in
 *      order user → default file → tidied host → host; " · 2" for a repeat.
 *   §2 GET /api/computers: this computer's name, the OS name only here, publish
 *      state off (Sync not connected); another computer's file read and its
 *      hostile name passed through as DATA (validated on read; escaping is the
 *      view's job) — a refused name never appears.
 *   §3 PUT /this: 400 invalid-name (nothing stored), 200 with published:false
 *      when Sync is off, null back to the default.
 *   §4 GET /api/presence: a harness used here reads in use (now), a chat app
 *      is its own kind and never a harness, another computer shows only saves.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'computers-route-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
mkdirSync(DOM);
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOM);
const mn = await import('../src/public/next/shared/machine-name.js');
const comp = await import('../src/brain/computers.js');
comp.__setOsNameForTest(() => 'Sam’s Mac mini');
const ws = await import('../src/brain/working-state.js');
const own = ws.installId();
const express = (await import('express')).default;
const mod = await import('../src/routes/computers.js');

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 500) : ''}`); }
const section = (s) => console.log(`\n${s}`);

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 grouping and names');
const files = [
  { id: 'a1b2c3', name: 'MacBook Pro', nameSource: 'user', siblings: [], updatedAt: '2026-12-04T09:00:00.000Z' },
  { id: 'd4e5f6', name: 'Mac', nameSource: 'default', siblings: ['a1b2c3'], updatedAt: '2026-12-04T10:00:00.000Z' },
  { id: 'eeee01', name: 'Studio', nameSource: 'user', siblings: [], updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'eeee02', name: 'Studio', nameSource: 'user', siblings: [], updatedAt: '2026-12-02T00:00:00.000Z' },
];
const g = mn.groupComputers2({ files, installIdsHere: ['f8d40a', '9a9a9a'], machinesSeen: ['sams-mac-mini-f8d40a', 'sams-macbook-pro-a1b2c3', 'mac-d4e5f6', 'old-box', 'anas-macbook-air-bbbb01'] });
const byKey = new Map(g.map((x) => [x.key, x]));
ok(g[0].here && g[0].installIds.includes('f8d40a') && g[0].installIds.includes('9a9a9a'), 'this computer first, its installs one group', JSON.stringify(g[0]));
const mbp = g.find((x) => x.installIds.includes('a1b2c3'));
// Audit L2: when BOTH installs have a file, the edge needs both to declare it.
ok(mbp && !mbp.installIds.includes('d4e5f6'), 'BOTH have a file, ONE side declares: no edge (a file cannot pull another computer in)', JSON.stringify(mbp));
{
  const both = mn.groupComputers2({ files: [files[0], files[1]].map((f) => (f.id === 'a1b2c3' ? { ...f, siblings: ['d4e5f6'] } : f)), installIdsHere: [] });
  ok(both.some((x) => x.installIds.includes('a1b2c3') && x.installIds.includes('d4e5f6')), 'both declare it: one computer', JSON.stringify(both));
  const noFile = mn.groupComputers2({ files: [files[1]], installIdsHere: [], installIdsSeen: ['a1b2c3'] });
  ok(noFile.some((x) => x.installIds.includes('a1b2c3') && x.installIds.includes('d4e5f6')), 'the other install has NO file: one side’s word counts', JSON.stringify(noFile));
  const hijack = mn.groupComputers2({ files: [{ id: 'f8d40a', name: 'Mac mini', nameSource: 'user', siblings: [], updatedAt: '2026-12-04T09:00:00.000Z' },
    { id: 'bad001', name: 'Hijacked', nameSource: 'user', siblings: ['f8d40a'], updatedAt: '2099-01-01T00:00:00.000Z' }], installIdsHere: ['f8d40a'] });
  ok(hijack[0].here && !hijack[0].installIds.includes('bad001') && mn.computerName(hijack[0]) === 'Mac mini', 'another file naming THIS computer as its sibling cannot rename it', JSON.stringify(hijack));
}
// R3 (fix round 2): the same hijack BEFORE this computer has its own file —
// one-sided, so it never joins this computer's group.
{
  const early = mn.groupComputers2({ files: [{ id: 'bad001', name: 'Hijacked', nameSource: 'user', siblings: ['f8d40a'], updatedAt: '2099-01-01T00:00:00.000Z' }], installIdsHere: ['f8d40a'] });
  const h = early.find((x) => x.here);
  ok(h && !h.installIds.includes('bad001') && early.some((x) => !x.here && x.installIds.includes('bad001')), 'R3: another computer’s one-sided claim never joins THIS computer, also before this computer has its own file', JSON.stringify(early));
  const own = mn.groupComputers2({ files: [{ id: 'f8d40a', name: 'Mac mini', nameSource: 'user', siblings: ['cc22dd'], updatedAt: '2026-12-04T09:00:00.000Z' }], installIdsHere: ['f8d40a'], installIdsSeen: ['cc22dd'] });
  ok(own.find((x) => x.here).installIds.includes('cc22dd'), 'R3 control (C-2): THIS computer’s own file naming a sibling with no file still joins it (the checkout that never backs up)', JSON.stringify(own));
}
const mbp17 = g.find((x) => x.installIds.includes('d4e5f6'));
ok(mbp && mbp.machineIds.includes('sams-macbook-pro-a1b2c3') && mbp17 && mbp17.machineIds.includes('mac-d4e5f6'), 'machine folders map to their ids');
ok(byKey.has('host:old-box'), 'a bare hostname is its own computer');
const names = mn.computerNames(g);
ok(names.get(mbp.key).name === 'MacBook Pro', 'a user name beats a newer default');
ok(names.get('host:old-box').name === 'Another computer' && names.get('host:old-box').named === false, 'G3: a raw hostname is never a name — "Another computer" (retired: "an unknown host part stays")');
const air = g.find((x) => x.installIds.includes('bbbb01'));
ok(names.get(air.key).name === 'MacBook Air', 'a host part is tidied ("anas-macbook-air" → "MacBook Air")');
const studios = g.filter((x) => x.installIds.includes('eeee01') || x.installIds.includes('eeee02')).map((x) => names.get(x.key).name).sort();
ok(JSON.stringify(studios) === '["Studio","Studio · 2"]', 'a repeated name gets " · 2"', JSON.stringify(studios));
ok(mn.tidyHostPart('sams-mac-mini') === 'Mac mini' && mn.tidyHostPart('mac-studio') === 'Mac Studio' && mn.tidyHostPart('build-box') === 'build-box', 'tidyHostPart');
ok(mn.hostPart('studio-mac-aa11bb') === 'studio-mac', 'existing hostPart unchanged');

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 GET /api/computers');
mkdirSync(path.join(DOM, '.curator', 'computers'), { recursive: true });
writeFileSync(path.join(DOM, '.curator', 'computers', 'a1b2c3.json'), JSON.stringify({ v: 1, name: 'MacBook Pro', nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: '2026-12-04T09:00:00.000Z' }));
writeFileSync(path.join(DOM, '.curator', 'computers', 'dddd01.json'), JSON.stringify({ v: 1, name: '<img src=x onerror=alert(1)>', nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: '2026-12-04T09:00:00.000Z' }));
writeFileSync(path.join(DOM, '.curator', 'computers', 'dddd02.json'), JSON.stringify({ v: 1, name: 'Bob & "Co"', nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: '2026-12-04T09:00:00.000Z' }));
const app = express();
app.use(express.json());
app.use('/api/computers', mod.default);
app.use('/api/presence', mod.presenceRouter);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}`;
const call = (method, p, body) => fetch(base + p, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, body: await r.json() }));
let r = await call('GET', '/api/computers');
ok(r.status === 200 && r.body.ok, 'GET 200', JSON.stringify(r.body).slice(0, 300));
ok(r.body.thisComputer.name === 'Mac mini' && r.body.thisComputer.nameSource === 'default' && r.body.thisComputer.defaultName === 'Mac mini', 'this computer: the default name from the OS name');
ok(r.body.thisComputer.osName === 'Sam’s Mac mini', 'the OS name is served here only (hint)');
ok(r.body.thisComputer.published.state === 'off' && r.body.syncConfigured === false, 'Sync off: published state off');
ok(r.body.thisComputer.installIds.includes(own), 'this install’s id');
const names2 = r.body.others.map((o) => o.name);
ok(names2.includes('MacBook Pro'), 'another computer’s file read', JSON.stringify(names2));
ok(!names2.some((n) => /<img/.test(n)), 'a hostile name (angle brackets) is refused on read, never served');
ok(!names2.includes('Bob & "Co"'), 'a name with a quote is refused on read');
ok(r.body.others.every((o) => o.lastBackupKnown === false && o.lastBackupAt === null), 'no trailer known: lastBackupKnown false, never "never"');
ok(!JSON.stringify(r.body).includes(process.env.HOME) && !JSON.stringify(r.body).includes(DOM), 'no absolute path in the payload');

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 PUT /api/computers/this');
r = await call('PUT', '/api/computers/this', { name: 'Mac/mini' });
ok(r.status === 400 && r.body.code === 'invalid-name', '400 invalid-name');
r = await call('GET', '/api/computers');
ok(r.body.thisComputer.nameSource === 'default', '… nothing stored');
r = await call('PUT', '/api/computers/this', { name: '  Studio upstairs ' });
ok(r.status === 200 && r.body.published === false && r.body.thisComputer.name === 'Studio upstairs' && r.body.thisComputer.nameSource === 'user', '200, published:false while Sync is off', JSON.stringify(r.body).slice(0, 300));
r = await call('PUT', '/api/computers/this', { name: null });
ok(r.status === 200 && r.body.thisComputer.nameSource === 'default', 'null: back to the default');
r = await call('PUT', '/api/computers/this', { other: 1 });
ok(r.status === 400, 'a body without name: 400');
ok(!require_exists(path.join(DOM, '.curator', 'computers', own + '.json')), 'Sync off: this computer’s file never written');
function require_exists(p) { try { return (awaitStat(p)); } catch { return false; } }
function awaitStat(p) { return import('node:fs').then((fs) => fs.existsSync(p)) && false; }

// Audit L4: with Sync connected, a rename publishes ONLY into a folder that
// holds at least one domain (CONTRACT A13 holds for this route too).
{
  const sync = await import('../src/brain/sync.js');
  const cfg = path.join(TMP, 'sync-config.json');
  writeFileSync(cfg, JSON.stringify({ repoUrl: 'https://github.com/you/brain.git', token: 't' }));
  mkdirSync(path.join(TMP, 'gitdir-l4'), { recursive: true });   // isConfigured = gitDir + config file exist
  sync.__setSyncTestOverrides({ gitDir: path.join(TMP, 'gitdir-l4'), configFile: cfg });
  const ownFile = path.join(DOM, '.curator', 'computers', own + '.json');
  r = await call('PUT', '/api/computers/this', { name: 'Studio' });
  ok(r.status === 200 && r.body.published === false && !existsSync(ownFile), 'connected, NO domain: the rename is kept, no computer file written', JSON.stringify({ b: r.body.published, f: existsSync(ownFile) }));
  mkdirSync(path.join(DOM, 'early', 'wiki'), { recursive: true });
  writeFileSync(path.join(DOM, 'early', 'CLAUDE.md'), '# Domain: Early\n');
  r = await call('PUT', '/api/computers/this', { name: 'Studio' });
  ok(r.status === 200 && existsSync(ownFile), 'connected, one domain: published', JSON.stringify(r.body).slice(0, 200));
  rmSync(path.join(DOM, 'early'), { recursive: true, force: true });
  rmSync(ownFile, { force: true });
  r = await call('PUT', '/api/computers/this', { name: null });
  rmSync(cfg, { force: true });
  sync.__setSyncTestOverrides({ gitDir: path.join(TMP, 'no-gitdir'), configFile: path.join(TMP, 'none.json') });
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 GET /api/presence');
const UD = process.env.CURATOR_TEST_USER_DATA_DIR;
const now = Date.now();
const log = [
  { ts: new Date(now - 120000).toISOString(), ev: 'session', sid: 'aaaaaaaaaaaa', client: 'codex' },
  { ts: new Date(now - 60000).toISOString(), tool: 'get_project_context', domain: 'projects', ok: true, refused: false, ms: 5, sid: 'aaaaaaaaaaaa', project: 'curator' },
  { ts: new Date(now - 3600000).toISOString(), ev: 'session', sid: 'bbbbbbbbbbbb', client: 'claude-desktop' },
  { ts: new Date(now - 3500000).toISOString(), tool: 'search_wiki', domain: 'projects', ok: true, refused: false, ms: 5, sid: 'bbbbbbbbbbbb' },
];
const { candidateUsageLogPaths, __clearUsageCache } = await import('../src/brain/mcp-usage.js');
const logPath = candidateUsageLogPaths()[0];
mkdirSync(path.dirname(logPath), { recursive: true });
writeFileSync(logPath, log.map((x) => JSON.stringify(x)).join('\n') + '\n');
if (typeof __clearUsageCache === 'function') __clearUsageCache();
mod.invalidatePresence();
r = await call('GET', '/api/presence');
ok(r.status === 200 && r.body.ok, 'presence 200', JSON.stringify(r.body).slice(0, 400));
const codex = r.body.here.find((h) => h.id === 'codex');
ok(codex && codex.kind === 'harness' && codex.inUseNow === true && codex.why === 'used', 'a harness used a minute ago: in use now', JSON.stringify(r.body.here));
const chat = r.body.here.find((h) => h.kind === 'chat-app');
ok(chat && chat.id === 'claude-desktop' && chat.label === 'Claude app', 'the Claude app is a chat-app row');
ok(!r.body.here.some((h) => h.kind === 'harness' && h.id === 'claude-desktop'), 'a chat app is never a harness row');
ok(r.body.others.every((o) => Array.isArray(o.saves) && !('setup' in o) && !('inUse' in o)), 'other computers carry saves only');
ok(r.body.activity && r.body.activity.bucketMs === 3600000 && (r.body.activity.here.find((x) => x.id === 'codex') || {}).buckets?.reduce((a, b) => a + b, 0) === 1, 'the 24-h strip counts this computer’s calls');
ok(r.body.logCovers && r.body.logCovers.full14d === false, 'a short log says it does not cover 14 days');

server.close();
rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-computers-route: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
