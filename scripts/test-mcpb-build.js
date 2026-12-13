#!/usr/bin/env node
/**
 * test-mcpb-build.js — OFFLINE. v4.17.0 package I (owner decision + A14,
 * contract §3.5.5, §4.2, §4.4): the Claude app's per-computer Desktop
 * Extension file, `my-curator.mcpb`.
 *
 *   §1 the manifest: exactly its keys, name "my-curator" (the settings
 *      entry's key), display name "My Curator", this app's version,
 *      darwin + win32, `env: {}` — no key, no token, no value
 *   §2 the build: <user-data>/.setup-install/extension/my-curator.mcpb, 0600,
 *      three files at the zip's top, target.json EXACTLY its five keys with
 *      absolute REAL paths (a link is resolved; a relative path, a file that
 *      is not mcp/server.js, a knowledge folder that is missing → refused);
 *      never anything written into the Claude app's own folders
 *   §3 one run (kind "extension"), Undo deletes only our file and says where
 *      to uninstall it in the Claude app; a file changed since → refused;
 *      the rebuild flag when the install moved
 *   §4 "installed" is read-only: the Claude app's extensions folder on macOS;
 *      null (never a guess) on Windows
 *   §5 the routes: OFF by default (extension_unverified) — the switch is a
 *      data value; on: plan → apply → open (a token bound to the bytes made;
 *      a file changed since is never opened); /harnesses says which
 *      connection is active ("settings entry" wins)
 */
import { makeWorld, counter, snapshotReal, realHomeProblems } from './test-helpers/setup-install-world.js';
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync, symlinkSync, readdirSync } from 'node:fs';
import path from 'node:path';

const W = makeWorld('mcpb');
const REAL = snapshotReal();
const { ok, eq, section, done } = counter();
const M = await import('../src/brain/setup-install/mcpb.js');
const L = await import('../src/brain/harness-locations.js');
const { applyExtension, planUndo, executeUndo } = await import('../src/brain/setup-install/execute.js');
const { readRuns } = await import('../src/brain/setup-install/runs.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');
const { getSetupInstallDir, getUserDataDir } = await import('../src/brain/paths.js');
const io = defaultIO();

const INSTALL = path.join(W.TMP, 'Curator Install');
const SERVER = path.join(INSTALL, 'mcp', 'server.js');
mkdirSync(path.dirname(SERVER), { recursive: true });
writeFileSync(SERVER, '// fake server\n');
const DOMAINS = path.join(W.TMP, 'Knowledge', 'domains');
mkdirSync(DOMAINS, { recursive: true });
const CLAUDE_EXT = path.join(W.HOME, 'Library', 'Application Support', 'Claude', 'Claude Extensions');

section('§1 the manifest');
{
  const m = M.manifestFor('4.17.0');
  eq('exactly its keys', Object.keys(m), [...M.MANIFEST_KEYS]);
  eq('name = the settings entry\'s key; display name; version', [m.name, m.display_name, m.version], ['my-curator', 'My Curator', '4.17.0']);
  eq('server: node, the shim, env empty', [m.server.type, m.server.entry_point, m.server.mcp_config.command, m.server.mcp_config.args, m.server.mcp_config.env], ['node', 'server/index.mjs', 'node', ['${__dirname}/server/index.mjs'], {}]);
  eq('platforms: macOS and Windows', m.compatibility.platforms, ['darwin', 'win32']);
  ok('no user_config, no key, no token anywhere in it', !/user_config|API_KEY|token|sk-|ghp_/i.test(JSON.stringify(m)));
  eq('a version that is not x.y.z is never written', M.manifestFor('4.17.0; rm').version, '0.0.0');
}

let RUN;
section('§2 the build');
{
  const link = path.join(W.TMP, 'install-link');
  symlinkSync(INSTALL, link);
  const p = M.planExtension({ version: '4.17.0', serverPath: path.join(link, 'mcp', 'server.js'), domainsPath: DOMAINS, io });
  eq('the preview: our own file in user data, the REAL server path (the link resolved)', [p.ok, p.file, p.serverPath, p.exists], [true, path.join(getSetupInstallDir(), 'extension', 'my-curator.mcpb'), io.realpath(SERVER), false]);
  ok('the file is inside this app\'s user data, never the Claude app\'s folders', p.file.startsWith(getUserDataDir() + path.sep) && !p.file.includes('Claude Extensions'));
  eq('a relative server path → refused', M.planExtension({ version: '4.17.0', serverPath: 'mcp/server.js', domainsPath: DOMAINS, io }).reason, 'extension_build_failed');
  eq('a file that is not mcp/server.js → refused', M.planExtension({ version: '4.17.0', serverPath: path.join(INSTALL, 'evil.js'), domainsPath: DOMAINS, io }).reason, 'extension_build_failed');
  eq('a knowledge folder that is not there → refused', M.planExtension({ version: '4.17.0', serverPath: SERVER, domainsPath: path.join(W.TMP, 'nope'), io }).reason, 'extension_build_failed');
  process.env.ANTHROPIC_API_KEY = 'sk-ant-PLANTED-MCPB';
  const r = await applyExtension({ version: '4.17.0', serverPath: SERVER, domainsPath: DOMAINS });
  delete process.env.ANTHROPIC_API_KEY;
  RUN = r.runId;
  eq('made: one run, created', [r.ok, r.results[0].outcome], [true, 'created']);
  eq('0600', statSync(r.file).mode & 0o777, 0o600);
  const bytes = readFileSync(r.file);
  const files = M.unzipEntries(bytes);
  eq('three files at the zip\'s top', Object.keys(files).sort(), ['manifest.json', 'server/index.mjs', 'server/target.json']);
  eq('the shim is the proven template, byte for byte', files['server/index.mjs'].equals(M.shimBytes()), true);
  const t = JSON.parse(files['server/target.json'].toString('utf8'));
  eq('target.json: exactly its five keys', Object.keys(t), [...M.TARGET_KEYS]);
  ok('…both paths absolute real paths, format 1', t.format === 1 && path.isAbsolute(t.serverPath) && path.isAbsolute(t.domainsPath) && t.serverPath === io.realpath(SERVER) && t.domainsPath === io.realpath(DOMAINS));
  ok('no key, token or env value anywhere in the file', !bytes.includes(Buffer.from('PLANTED')) && !/"env":\s*\{\s*"/.test(files['manifest.json'].toString('utf8')));
  eq('the run row: kind "extension"', readRuns().rows.find((x) => x.runId === RUN).kind, 'extension');
  ok('nothing written into the Claude app\'s folders', !existsSync(CLAUDE_EXT));
}

section('§3 Undo and the rebuild flag');
{
  const moved = M.planExtension({ version: '4.17.0', serverPath: SERVER, domainsPath: path.join(W.TMP, 'Knowledge'), io });
  eq('the knowledge folder changed → rebuild', [moved.exists, moved.rebuild], [true, true]);
  eq('same place → no rebuild', M.planExtension({ version: '4.17.0', serverPath: SERVER, domainsPath: DOMAINS, io }).rebuild, false);
  const ctx = { platform: 'darwin', home: W.HOME, env: {} };
  const u = planUndo(RUN, ctx);
  ok('Undo: remove our file, and say where to uninstall it in the Claude app (both layouts)', u.ok && u.items[0].action === 'remove' && /Settings › Extensions/.test(u.items[0].words.simple) && /never touched/.test(u.items[0].words.pro), JSON.stringify(u.items));
  const file = path.join(getSetupInstallDir(), 'extension', 'my-curator.mcpb');
  const keep = readFileSync(file);
  writeFileSync(file, Buffer.concat([keep, Buffer.from('x')]));
  eq('a file changed since → Undo refused changed_since', [planUndo(RUN, ctx).ok, planUndo(RUN, ctx).reason], [false, 'changed_since']);
  writeFileSync(file, keep);
  const x = await executeUndo(RUN, ctx, { expectBasis: u.basis });
  eq('Undo done: our file gone', [x.ok, existsSync(file)], [true, false]);
}

section('§4 "installed" is read-only');
{
  eq('no extensions folder → false', M.extensionInstalled({ platform: 'darwin', home: W.HOME, io }), false);
  mkdirSync(path.join(CLAUDE_EXT, 'other'), { recursive: true });
  writeFileSync(path.join(CLAUDE_EXT, 'other', 'manifest.json'), JSON.stringify({ name: 'other' }));
  eq('another extension → false', M.extensionInstalled({ platform: 'darwin', home: W.HOME, io }), false);
  mkdirSync(path.join(CLAUDE_EXT, 'ant.dir.my-curator'), { recursive: true });
  writeFileSync(path.join(CLAUDE_EXT, 'ant.dir.my-curator', 'manifest.json'), JSON.stringify({ name: 'my-curator' }));
  eq('ours → true', M.extensionInstalled({ platform: 'darwin', home: W.HOME, io }), true);
  eq('Windows: the folder is unverified → null (never a guess)', M.extensionInstalled({ platform: 'win32', home: 'C:\\Users\\d', io }), null);
}

section('§5 the switch and the routes');
{
  // The route reads the INSTALL platform (process.platform on a CI runner); these checks are macOS's.
  const MI = await import('../src/brain/mcp-install.js');
  MI.__setPlatformOverride('darwin');
  eq('THE SWITCH: off on every OS (a data value, until the owner\'s Mac mini tests pass)', L.EXTENSION_SUPPORTED, { darwin: false, win32: false, linux: false });
  eq('the owner\'s test switch turns it on for macOS / Windows only, never Linux', [L.extensionSupported('darwin', { CURATOR_SETUP_EXTENSION: '1' }), L.extensionSupported('win32', { CURATOR_SETUP_EXTENSION: '1' }), L.extensionSupported('linux', { CURATOR_SETUP_EXTENSION: '1' }), L.extensionSupported('darwin', {})], [true, true, false, false]);
  const R = await import('../src/routes/setup-connect.js');
  const express = (await import('express')).default;
  const app = express();
  app.use(express.json());
  app.use('/api/setup/connect', R.default);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const ORIGIN = `http://127.0.0.1:${server.address().port}`;
  const call = async (u, body, origin = ORIGIN) => { const r = await fetch(`${ORIGIN}/api/setup/connect${u}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const opened = [];
  try {
    const base = { launch: { launch: { command: '/x', args: [] }, launcherState: { required: false, present: true, message: null } }, extension: { serverPath: SERVER, domainsPath: DOMAINS }, openFile: async (f) => { opened.push(f); return { ok: true }; } };
    R.__setSetupDeps({ ...base, extensionEnv: {} });
    const off = await call('/extension/plan', {});
    eq('switch off → 409 extension_unverified, with words', [off.status, off.body.reason, !!off.body.words.simple], [409, 'extension_unverified', true]);
    R.__setSetupDeps({ ...base, extensionEnv: { CURATOR_SETUP_EXTENSION: '1' } });
    eq('no Origin → 403', (await call('/extension/plan', {}, null)).status, 403);
    eq('a body with any key → 400', (await call('/extension/plan', { file: '/tmp/x' })).status, 400);
    const p = await call('/extension/plan', {});
    ok('plan: a preview (name, display name, version) and a token; Simple says no quit is needed', p.status === 200 && p.body.token && p.body.preview.manifestName === 'my-curator' && /needs no quit/.test(p.body.words.simple), p.body);
    const a = await call('/extension/apply', { token: p.body.token });
    ok('apply: made, with an open token (macOS)', a.status === 200 && a.body.open.available === true && a.body.open.token && existsSync(a.body.file), a.body);
    eq('the plan token is single use', (await call('/extension/apply', { token: p.body.token })).body.reason, 'token_invalid');
    const o = await call('/extension/open', { token: a.body.open.token });
    eq('open: the file made, nothing else; the words say to press Install', [o.status, opened, /Press Install/.test(o.body.words.simple)], [200, [a.body.file], true]);
    const p2 = await call('/extension/plan', {});
    const a2 = await call('/extension/apply', { token: p2.body.token });
    writeFileSync(a2.body.file, 'changed');
    const o2 = await call('/extension/open', { token: a2.body.open.token });
    eq('a file changed since it was made is never opened → 409', [o2.status, opened.length], [409, 1]);
    // /harnesses: which connection is active.
    const cfgFile = path.join(W.HOME, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
    R.__setSetupDeps({ ...base, extensionEnv: {}, clis: { checked: true, byBin: {} }, detected: { 'claude-desktop': true }, running: {}, env: {}, presence: { here: [] }, usage: { used: {}, started: {} } });
    let h = (await (await fetch(`${ORIGIN}/api/setup/connect/harnesses`)).json()).harnesses.find((x) => x.id === 'claude-desktop');
    eq('the extension installed, no settings entry → active "extension"', [h.extension.installed, h.extension.active], [true, 'extension']);
    mkdirSync(path.dirname(cfgFile), { recursive: true });
    writeFileSync(cfgFile, JSON.stringify({ mcpServers: { 'my-curator': { command: '/x', args: [] } } }));
    R.dropHarnessesCache();
    h = (await (await fetch(`${ORIGIN}/api/setup/connect/harnesses`)).json()).harnesses.find((x) => x.id === 'claude-desktop');
    eq('both → the settings entry wins (the app merges config over extensions); never removed by Setup', [h.extension.active, h.extension.settings, existsSync(cfgFile)], ['settings', true, true]);
    R.__setSetupDeps({ ...base, extensionEnv: {}, clis: { checked: true, byBin: {} }, detected: { 'claude-desktop': true }, running: { 'claude-desktop': { checked: true, running: true } }, env: {}, presence: { here: [] }, usage: { used: {}, started: {} } });
    h = (await (await fetch(`${ORIGIN}/api/setup/connect/harnesses`)).json()).harnesses.find((x) => x.id === 'claude-desktop');
    eq('…still "settings entry" while the Claude app runs (its plan is refused, the entry is read)', h.extension.active, 'settings');
  } finally { R.__setSetupDeps(null); server.close(); MI.__setPlatformOverride(null); }
}

section('§6 the real home');
eq('untouched', realHomeProblems(REAL), []);
done('test-mcpb-build');
