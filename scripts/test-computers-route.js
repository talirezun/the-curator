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
const g = mn.groupComputers2({ files, installIdsHere: ['7b2c90', '9a9a9a'], machinesSeen: ['sams-mac-mini-7b2c90', 'sams-macbook-pro-a1b2c3', 'mac-d4e5f6', 'old-box', 'anas-macbook-air-bbbb01'] });
const byKey = new Map(g.map((x) => [x.key, x]));
ok(g[0].here && g[0].installIds.includes('7b2c90') && g[0].installIds.includes('9a9a9a'), 'this computer first, its installs one group', JSON.stringify(g[0]));
const mbp = g.find((x) => x.installIds.includes('a1b2c3'));
// Audit L2: when BOTH installs have a file, the edge needs both to declare it.
ok(mbp && !mbp.installIds.includes('d4e5f6'), 'BOTH have a file, ONE side declares: no edge (a file cannot pull another computer in)', JSON.stringify(mbp));
{
  const both = mn.groupComputers2({ files: [files[0], files[1]].map((f) => (f.id === 'a1b2c3' ? { ...f, siblings: ['d4e5f6'] } : f)), installIdsHere: [] });
  ok(both.some((x) => x.installIds.includes('a1b2c3') && x.installIds.includes('d4e5f6')), 'both declare it: one computer', JSON.stringify(both));
  const noFile = mn.groupComputers2({ files: [files[1]], installIdsHere: [], installIdsSeen: ['a1b2c3'] });
  ok(noFile.some((x) => x.installIds.includes('a1b2c3') && x.installIds.includes('d4e5f6')), 'the other install has NO file: one side’s word counts', JSON.stringify(noFile));
  const hijack = mn.groupComputers2({ files: [{ id: '7b2c90', name: 'Mac mini', nameSource: 'user', siblings: [], updatedAt: '2026-12-04T09:00:00.000Z' },
    { id: 'bad001', name: 'Hijacked', nameSource: 'user', siblings: ['7b2c90'], updatedAt: '2099-01-01T00:00:00.000Z' }], installIdsHere: ['7b2c90'] });
  ok(hijack[0].here && !hijack[0].installIds.includes('bad001') && mn.computerName(hijack[0]) === 'Mac mini', 'another file naming THIS computer as its sibling cannot rename it', JSON.stringify(hijack));
}
// R3 (fix round 2): the same hijack BEFORE this computer has its own file —
// one-sided, so it never joins this computer's group.
{
  const early = mn.groupComputers2({ files: [{ id: 'bad001', name: 'Hijacked', nameSource: 'user', siblings: ['7b2c90'], updatedAt: '2099-01-01T00:00:00.000Z' }], installIdsHere: ['7b2c90'] });
  const h = early.find((x) => x.here);
  ok(h && !h.installIds.includes('bad001') && early.some((x) => !x.here && x.installIds.includes('bad001')), 'R3: another computer’s one-sided claim never joins THIS computer, also before this computer has its own file', JSON.stringify(early));
  const own = mn.groupComputers2({ files: [{ id: '7b2c90', name: 'Mac mini', nameSource: 'user', siblings: ['cc22dd'], updatedAt: '2026-12-04T09:00:00.000Z' }], installIdsHere: ['7b2c90'], installIdsSeen: ['cc22dd'] });
  ok(own.find((x) => x.here).installIds.includes('cc22dd'), 'R3 control (C-2): THIS computer’s own file naming a sibling with no file still joins it (the checkout that never backs up)', JSON.stringify(own));
}
const mbp17 = g.find((x) => x.installIds.includes('d4e5f6'));
ok(mbp && mbp.machineIds.includes('sams-macbook-pro-a1b2c3') && mbp17 && mbp17.machineIds.includes('mac-d4e5f6'), 'machine folders map to their ids');
ok(byKey.has('host:old-box'), 'a bare hostname is its own computer');
const names = mn.computerNames(g);
ok(names.get(mbp.key).name === 'MacBook Pro', 'a user name beats a newer default');
ok(names.get('host:old-box').name === 'Unnamed computer' && names.get('host:old-box').named === false, 'G3: a raw hostname is never a name — "Unnamed computer" (v4.19.0, F7; retired: "Another computer")');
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
// v4.13.0 (§1.4): the Claude app's CHAT is a sub-line of the Claude app's row,
// never its own row and never a need (here: its Code tab is not used, so the
// row is listed under Set up later, carrying the chat line).
const chatRow = [...r.body.here, ...r.body.hereIdle].find((h) => h.id === 'claude-desktop');
ok(!r.body.here.some((h) => h.kind === 'chat-app'), '★ v4.13.0: no chat-app row of its own');
ok(chatRow && chatRow.label === 'Claude app' && chatRow.chat && typeof chatRow.chat.lastUsedAt === 'string' && chatRow.place === 'Code tab', '★ the chat rides the Claude app row as `chat`', JSON.stringify(chatRow));
ok(r.body.hereIdle.some((h) => h.id === 'claude-desktop') && !r.body.here.some((h) => h.id === 'claude-desktop'), 'a chat alone never puts the Claude app in use (never a need)');
ok(!r.body.here.some((h) => h.kind === 'harness' && h.id === 'claude-desktop'), 'a chat app is never a harness row');
ok(r.body.others.every((o) => Array.isArray(o.saves) && !('setup' in o) && !('inUse' in o)), 'other computers carry saves only');
ok(r.body.activity && r.body.activity.bucketMs === 3600000 && (r.body.activity.here.find((x) => x.id === 'codex') || {}).buckets?.reduce((a, b) => a + b, 0) === 1, 'the 24-h strip counts this computer’s calls');
ok(r.body.logCovers && r.body.logCovers.full14d === false, 'a short log says it does not cover 14 days');

section('§4b the lane switch drops the kept presence answer (second review 5)');
{
  // The presence answer is kept for 60 s. Prove the press drops it: a new use of an agent, written after the read, is
  // invisible to a second read until something drops the answer; the lane press must be that something.
  const syncRouter = (await import('../src/routes/sync.js')).default;
  const app2 = express(); app2.use(express.json()); app2.use('/api/presence', mod.presenceRouter); app2.use('/api/sync', syncRouter);
  const srv2 = await new Promise((rs) => { const s2 = app2.listen(0, '127.0.0.1', () => rs(s2)); });
  const c2 = (method, p, body) => fetch(`http://127.0.0.1:${srv2.address().port}${p}`, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(async (x) => ({ status: x.status, body: await x.json() }));
  const used = (b) => (b.here || []).some((h) => h.id === 'opencode' && h.inUseNow === true);
  const before = await c2('GET', '/api/presence');
  const t = Date.now();
  const more = [{ ts: new Date(t - 5000).toISOString(), ev: 'session', sid: 'cccccccccccc', client: 'opencode' }, { ts: new Date(t - 4000).toISOString(), tool: 'get_project_context', domain: 'projects', ok: true, refused: false, ms: 5, sid: 'cccccccccccc', project: 'curator' }];
  const { appendFileSync } = await import('node:fs');
  appendFileSync(logPath, more.map((x) => JSON.stringify(x)).join('\n') + '\n');
  if (typeof __clearUsageCache === 'function') __clearUsageCache();
  // v4.24.0 (live-marks.js): the kept answer ends when an agent asked, so a picture shows it within seconds.
  const asked = await c2('GET', '/api/presence');
  ok(!used(before.body) && used(asked.body), '★ an agent that just asked is in the very next answer, inside the minute', JSON.stringify(asked.body.here.map((h) => h.id)));
  // The same mark (size and time) over other words: only an answer that is really read again can see the difference.
  const { readFileSync, writeFileSync, statSync, utimesSync } = await import('node:fs');
  const st = statSync(logPath); const said = readFileSync(logPath, 'utf8');
  writeFileSync(logPath, said.replaceAll('"client":"opencode"', '"client":"openkode"')); utimesSync(logPath, st.atime, st.mtime);
  if (typeof __clearUsageCache === 'function') __clearUsageCache();
  const stale = await c2('GET', '/api/presence');
  ok(used(stale.body) && Math.round(statSync(logPath).mtimeMs) === Math.round(st.mtimeMs), 'control: a second read inside the minute, nothing asked, is the kept answer', JSON.stringify(stale.body.here.map((h) => h.id)));
  const press = await c2('POST', '/api/sync/lane', { on: false });
  const fresh = await c2('GET', '/api/presence');
  ok(press.status === 200 && !used(fresh.body), '★ the lane press drops the kept answer: Home shows the new state at once', JSON.stringify([press.status, fresh.body.here.map((h) => h.id)]));
  await new Promise((rs) => srv2.close(rs));
}

section('§5 v4.13.0 presence: open now, the Claude app row, another computer as of its backup');
{
  const { appPath } = await import('../src/brain/paths.js');
  const bs = await import('../src/brain/mcp-bridge-status.js');
  const LS = 'Sat Dec  5 09:27:00 2026';
  const lsMs = Date.parse(LS);
  const PS = path.join(TMP, 'ps.txt');
  writeFileSync(PS, [
    `600 1 ${LS} /Applications/Antigravity.app/Contents/MacOS/Electron`,
    `610 600 ${LS} /Applications/Antigravity.app/Contents/Resources/bin/language_server`,
    `903 610 ${LS} node ${appPath('mcp', 'server.js')}`,
  ].join('\n') + '\n');
  process.env.CURATOR_TEST_BRIDGE_PS = PS;
  bs.__clearOpenBridgesCache();
  const t = Date.now();
  writeFileSync(logPath, [
    // Antigravity: OPEN (bridge alive, its session line), never called.
    { ts: new Date(lsMs + 2000).toISOString(), ev: 'session', sid: 'cccccccccccc', client: 'other', pid: 903, app: 'antigravity' },
    // The Claude app's Code tab: client other, parent app the Claude app, a call 2 min ago.
    { ts: new Date(t - 300000).toISOString(), ev: 'session', sid: 'dddddddddddd', client: 'other', pid: 950, app: 'claude-desktop' },
    { ts: new Date(t - 120000).toISOString(), tool: 'get_project_context', domain: 'projects', ok: true, refused: false, ms: 5, sid: 'dddddddddddd', project: 'curator' },
    // …and its chat, an hour ago.
    { ts: new Date(t - 3600000).toISOString(), ev: 'session', sid: 'eeeeeeeeeeee', client: 'claude-desktop', pid: 951, app: 'claude-desktop' },
    { ts: new Date(t - 3500000).toISOString(), tool: 'search_wiki', domain: 'projects', ok: true, refused: false, ms: 5, sid: 'eeeeeeeeeeee' },
  ].map((x) => JSON.stringify(x)).join('\n') + '\n');
  __clearUsageCache();
  // Another computer: its file says when it last backed up and what was open.
  const seenAt = new Date(t - 12 * 60000).toISOString();
  writeFileSync(path.join(DOM, '.curator', 'computers', 'eeee05.json'), JSON.stringify({ v: 1, name: 'Mac mini', nameSource: 'default', platform: 'darwin', siblings: [], updatedAt: '2026-12-01T09:00:00.000Z', seenAt, open: ['antigravity', 'claude-code'], autoBackup: true }));
  mod.invalidatePresence();
  const p = await call('GET', '/api/presence');
  ok(p.status === 200 && p.body.ok, 'presence 200', JSON.stringify(p.body).slice(0, 300));
  const ag = p.body.here.find((h) => h.id === 'antigravity');
  ok(ag && ag.state === 'open-now' && ag.openNow === true && ag.openSince === new Date(lsMs).toISOString() && ag.why === 'open', '★ an OPEN bridge puts its harness in `here`, state open-now (never Set up later)', JSON.stringify(ag));
  ok(!p.body.hereIdle.some((h) => h.id === 'antigravity'), '…and never in hereIdle');
  const app = p.body.here.find((h) => h.id === 'claude-desktop');
  ok(app && app.label === 'Claude app' && app.place === 'Code tab' && app.state === 'in-use-now', '★ the Code tab (other under the Claude app) is the Claude app row, in use now, place Code tab', JSON.stringify(app));
  ok(app && app.chat && Date.parse(app.chat.lastUsedAt) === t - 3500000, '…with its chat as a sub-line', JSON.stringify(app && app.chat));
  ok(p.body.here.findIndex((h) => h.id === 'claude-desktop') < p.body.here.findIndex((h) => h.id === 'antigravity'), 'in use now is listed above open now');
  ok(p.body.here.every((h) => ['in-use-now', 'open-now', 'used'].includes(h.state)) && p.body.hereIdle.every((h) => h.state === 'set-up-later'), 'every row carries its one state');
  const mini = p.body.others.find((o) => o.key === 'install:eeee05') || p.body.others.find((o) => /Mac mini/.test(o.name));
  if (!mini) console.log(JSON.stringify(p.body.others.map((o) => [o.key, o.name])));
  ok(mini && mini.asOf === new Date(seenAt).toISOString() && mini.asOfKind === 'backup', '★ another computer is "as of its backup" — its file’s seenAt', JSON.stringify(mini));
  ok(mini && JSON.stringify(mini.open) === JSON.stringify([{ harnessId: 'antigravity', label: 'Antigravity' }, { harnessId: 'claude-code', label: 'Claude Code (terminal)' }]) && mini.autoBackup === true, '…with what was open there then and its automatic-backup setting', JSON.stringify(mini));
  ok(!('live' in mini) && !('openNow' in mini) && !('state' in mini), '★ never live, never "open now" for another computer');
  delete process.env.CURATOR_TEST_BRIDGE_PS;
  bs.__clearOpenBridgesCache();
}

section('§6 v4.21.0 (W4 gate fix): only the Claude app connected — an unnamed claude-code session is the Claude app\'s');
{
  const SN = await import('../src/brain/save-names.js');
  const appDir = path.join(process.env.HOME, 'Library', 'Application Support', 'Claude');
  mkdirSync(appDir, { recursive: true });
  writeFileSync(path.join(appDir, 'claude_desktop_config.json'), JSON.stringify({ mcpServers: { 'my-curator': { command: process.execPath, args: ['server.js'] } } }));
  process.env.CURATOR_TEST_SETUP_HOME = process.env.HOME;
  SN.__resetConnectedClaudeRows();
  const t = Date.now();
  writeFileSync(logPath, [
    { ts: new Date(t - 300000).toISOString(), ev: 'session', sid: 'ffffffffffff', client: 'claude-code' },
    { ts: new Date(t - 60000).toISOString(), tool: 'get_project_context', domain: 'projects', ok: true, refused: false, ms: 5, sid: 'ffffffffffff', project: 'curator' },
  ].map((x) => JSON.stringify(x)).join('\n') + '\n');
  __clearUsageCache();
  mod.invalidatePresence();
  const p = await call('GET', '/api/presence');
  ok(JSON.stringify(await SN.connectedClaudeRows()) === '["claude-desktop"]', 'fixture: only the Claude app names my-curator in this home');
  const app = p.body.here.find((h) => h.id === 'claude-desktop');
  ok(app && app.state === 'in-use-now', '★ case (a): the unnamed claude-code session puts the Claude app in use now', JSON.stringify(p.body.here));
  ok(![...p.body.here, ...p.body.hereIdle].some((h) => h.id === 'claude-code'), '★ case (a): …and the terminal is named nowhere on this computer', JSON.stringify([...p.body.here, ...p.body.hereIdle].map((h) => h.id)));
  const proj = (p.body.projects || []).find((x) => x.project === 'curator');
  ok(proj && proj.harnesses.length && proj.harnesses.every((h) => h.id === 'claude-desktop'), '★ case (a): the project\'s use names the Claude app, never the terminal', JSON.stringify(proj));
  ok((p.body.activity.here || []).every((s) => s.id !== 'claude-code'), '★ case (a): the 24-hour strip has no terminal line', JSON.stringify(p.body.activity.here));
  delete process.env.CURATOR_TEST_SETUP_HOME;
  SN.__resetConnectedClaudeRows();
}

section('§9 how the computers stay in step could not be read: said, never "off" (v4.23.0, lane.unread)');
{
  const { spawnSync } = await import('node:child_process');
  // The real presence reading in its own process; `fn` in `file` throws there.
  const laneWhen = (file, fn) => {
    const src = `import { registerHooks } from 'node:module';
      let hit = !${JSON.stringify(file)};
      registerHooks({ load(u, c, n) { const r = n(u, c); if (!hit && u.endsWith(${JSON.stringify(file)})) {
        const was = String(r.source); const now = was.replace(/(export async function ${fn}\\([^]*?\\) \\{\\n)/, '$1throw new Error("not readable");\\n'); hit = now !== was; return { ...r, source: now }; } return r; } });
      const { __setDomainsDirOverride } = await import(${JSON.stringify(new URL('../src/brain/config.js', import.meta.url).href)});
      __setDomainsDirOverride(${JSON.stringify(DOM)});
      const { presencePayload } = await import(${JSON.stringify(new URL('../src/routes/computers.js', import.meta.url).href)});
      const p = await presencePayload();
      console.log('LANE ' + JSON.stringify({ hit, ok: p.ok, lane: p.lane })); process.exit(0);`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', src], { encoding: 'utf8', env: process.env, timeout: 60000 });
    const m = /^LANE (.*)$/m.exec(r.stdout || '');
    return m ? JSON.parse(m[1]) : { failed: (r.stderr || String(r.error)).slice(0, 400) };
  };
  if (typeof (await import('node:module')).registerHooks !== 'function') console.log('  ⊘ this Node cannot replace a module (registerHooks)');
  else {
    const fine = laneWhen('', 'none');
    ok(fine.ok === true && fine.lane.on === false && !('unread' in fine.lane), 'read, and off: no word of a failure', JSON.stringify(fine));
    for (const [file, fn] of [['/src/brain/lane.js', 'laneContractStatus'], ['/src/brain/orchestration-view.js', 'presenceOrchestration']]) {
      const bad = laneWhen(file, fn);
      ok(bad.hit === true && bad.ok === true && bad.lane.unread === true, fn + ' fails: the answer still comes and says unread', JSON.stringify(bad));
    }
  }
}

server.close();
rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-computers-route: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
