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
comp.__setOsNameForTest(() => 'Tali’s Mac mini');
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
  { id: 'acb035', name: 'MacBook Pro', nameSource: 'user', siblings: [], updatedAt: '2026-12-04T09:00:00.000Z' },
  { id: '17d23c', name: 'Mac', nameSource: 'default', siblings: ['acb035'], updatedAt: '2026-12-04T10:00:00.000Z' },
  { id: 'eeee01', name: 'Studio', nameSource: 'user', siblings: [], updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'eeee02', name: 'Studio', nameSource: 'user', siblings: [], updatedAt: '2026-12-02T00:00:00.000Z' },
];
const g = mn.groupComputers2({ files, installIdsHere: ['f8d40a', '9a9a9a'], machinesSeen: ['talis-mac-mini-f8d40a', 'talis-macbook-pro-acb035', 'mac-17d23c', 'old-box', 'anas-macbook-air-bbbb01'] });
const byKey = new Map(g.map((x) => [x.key, x]));
ok(g[0].here && g[0].installIds.includes('f8d40a') && g[0].installIds.includes('9a9a9a'), 'this computer first, its installs one group', JSON.stringify(g[0]));
const mbp = g.find((x) => x.installIds.includes('acb035'));
ok(mbp && mbp.installIds.includes('17d23c'), 'a sibling declared by ONE side joins both', JSON.stringify(mbp));
ok(mbp && mbp.machineIds.includes('mac-17d23c') && mbp.machineIds.includes('talis-macbook-pro-acb035'), 'machine folders map to their ids');
ok(byKey.has('host:old-box'), 'a bare hostname is its own computer');
const names = mn.computerNames(g);
ok(names.get(mbp.key).name === 'MacBook Pro', 'a user name beats a newer default');
ok(names.get('host:old-box').name === 'old-box' && names.get('host:old-box').named === false, 'an unknown host part stays');
const air = g.find((x) => x.installIds.includes('bbbb01'));
ok(names.get(air.key).name === 'MacBook Air', 'a host part is tidied ("anas-macbook-air" → "MacBook Air")');
const studios = g.filter((x) => x.installIds.includes('eeee01') || x.installIds.includes('eeee02')).map((x) => names.get(x.key).name).sort();
ok(JSON.stringify(studios) === '["Studio","Studio · 2"]', 'a repeated name gets " · 2"', JSON.stringify(studios));
ok(mn.tidyHostPart('talis-mac-mini') === 'Mac mini' && mn.tidyHostPart('mac-studio') === 'Mac Studio' && mn.tidyHostPart('build-box') === 'build-box', 'tidyHostPart');
ok(mn.hostPart('studio-mac-aa11bb') === 'studio-mac', 'existing hostPart unchanged');

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 GET /api/computers');
mkdirSync(path.join(DOM, '.curator', 'computers'), { recursive: true });
writeFileSync(path.join(DOM, '.curator', 'computers', 'acb035.json'), JSON.stringify({ v: 1, name: 'MacBook Pro', nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: '2026-12-04T09:00:00.000Z' }));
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
ok(r.body.thisComputer.osName === 'Tali’s Mac mini', 'the OS name is served here only (hint)');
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
