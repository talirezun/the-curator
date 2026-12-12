#!/usr/bin/env node
/**
 * test-setup-goals.js — OFFLINE. v4.17.0 package B, contract §3.2: "What you
 * came for".
 *
 *   PUT /api/setup/connect/goals {chosen} — gate (Origin required), body
 *   allow-list: a subset (may be empty) of exactly your-brain, team, connect,
 *   agents-brain; duplicates or any other id → 400 goals_invalid; any other
 *   key → 400 bad_request. Stored sorted, canonical, in ui.setup.goals of THIS
 *   computer's .curator-config.json (never in the knowledge folder, never
 *   synced). DELETE → back to the default. A GET never writes.
 */
import { mkdtempSync, mkdirSync, readFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'setup-goals-'));
const UD = path.join(TMP, 'ud');
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.CURATOR_TEST_INSTALL_HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [UD, process.env.CURATOR_TEST_INSTALL_HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
mkdirSync(DOM);

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const R = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const express = (await import('express')).default;

let pass = 0;
let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 400) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const onDisk = () => { try { return JSON.parse(readFileSync(path.join(UD, '.curator-config.json'), 'utf8')); } catch { return {}; } };
const storedGoals = () => { const c = onDisk(); return c.ui && c.ui.setup ? c.ui.setup.goals : undefined; };

const app = express();
app.use(express.json());
app.use('/api/setup/connect', OV.default);
app.use('/api/setup/connect', R.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const PORT = server.address().port;
const ORIGIN = `http://127.0.0.1:${PORT}`;
async function call(method, body, { origin = ORIGIN, raw = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (origin) headers.Origin = origin;
  const res = await fetch(`${ORIGIN}/api/setup/connect/goals`, { method, headers, body: raw !== null ? raw : body === undefined ? undefined : JSON.stringify(body) });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, body: json };
}

try {
  section('§1 — the default, from nothing that differs between computers');
  {
    const g = cfg.getSetupGoals();
    ok(g.source === 'default' && g.chosen.join() === 'your-brain,connect,agents-brain', 'no choice: Your brain + Connect + Agents\' brain (so both Macs read "of 4")', g);
    ok(cfg.SETUP_GOAL_IDS.join() === 'your-brain,team,connect,agents-brain', 'exactly four goal ids (Get started always counts; Orchestrate is a fifth only when it ships)');
  }

  section('§2 — PUT: the allow-list');
  {
    let r = await call('PUT', { chosen: ['agents-brain', 'your-brain', 'team'] });
    ok(r.status === 200 && r.body.ok && r.body.goals.source === 'chosen' && r.body.goals.chosen.join() === 'your-brain,team,agents-brain', '★ a valid subset is stored and answered in canonical order', r.body);
    ok(JSON.stringify(storedGoals()) === JSON.stringify(['your-brain', 'team', 'agents-brain']), '★ on disk: sorted canonical, at ui.setup.goals', storedGoals());
    r = await call('PUT', { chosen: [] });
    ok(r.status === 200 && r.body.goals.chosen.length === 0 && r.body.goals.source === 'chosen' && Array.isArray(storedGoals()) && storedGoals().length === 0, 'the empty subset is a choice (only Get started counts)', r.body);
    const before = JSON.stringify(storedGoals());
    r = await call('PUT', { chosen: ['connect', 'connect'] });
    ok(r.status === 400 && r.body.reason === 'goals_invalid' && r.body.words && r.body.words.simple, '★ duplicates → 400 goals_invalid, with words', r);
    r = await call('PUT', { chosen: ['your-brain', 'backup'] });
    ok(r.status === 400 && r.body.reason === 'goals_invalid', '★ a fifth id (backup) → 400 goals_invalid (A3 counts Backup by itself)', r);
    r = await call('PUT', { chosen: ['get-started'] });
    ok(r.status === 400 && r.body.reason === 'goals_invalid', 'get-started is not a goal (it always counts)', r);
    r = await call('PUT', { chosen: 'connect' });
    ok(r.status === 400 && r.body.reason === 'goals_invalid', 'a string is not a list', r);
    r = await call('PUT', { chosen: ['connect'], path: '/etc' });
    ok(r.status === 400 && r.body.reason === 'bad_request', '★ any other key → 400 bad_request', r);
    r = await call('PUT', {});
    ok(r.status === 400 && r.body.reason === 'bad_request', 'no chosen → 400 bad_request', r);
    r = await call('PUT', null, { raw: '[1,2]' });
    ok(r.status === 400, 'an array body → 400', r);
    ok(JSON.stringify(storedGoals()) === before, '…and nothing refused was written', storedGoals());
  }

  section('§3 — the gate');
  {
    const before = JSON.stringify(storedGoals());
    let r = await call('PUT', { chosen: ['team'] }, { origin: null });
    ok(r.status === 403 && r.body.reason === 'origin_required', '★ no Origin → 403 origin_required', r);
    r = await call('PUT', { chosen: ['team'] }, { origin: 'https://evil.example' });
    ok(r.status === 403 && r.body.reason === 'origin_refused', 'a foreign Origin → 403 origin_refused', r);
    r = await call('DELETE', undefined, { origin: null });
    ok(r.status === 403, 'DELETE without Origin → 403', r);
    // fetch refuses a GET with a body, so send one by hand (node:http).
    const http = await import('node:http');
    const payload = JSON.stringify({ chosen: ['team'] });
    r = await new Promise((resolve) => {
      const q = http.request({ host: '127.0.0.1', port: PORT, path: '/api/setup/connect/goals', method: 'GET', headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } }, (res) => { res.resume(); res.on('end', () => resolve({ status: res.statusCode })); });
      q.on('error', () => resolve({ status: 0 }));
      q.end(payload);
    });
    ok(r.status !== 200, 'GET /goals is not a route (the overview carries the goals)', r);
    ok(JSON.stringify(storedGoals()) === before, '★ a GET (even with a body) never writes', storedGoals());
    ok(JSON.stringify(storedGoals()) === before, 'nothing above wrote', storedGoals());
  }

  section('§4 — DELETE: back to the default; per computer');
  {
    await call('PUT', { chosen: ['team'] });
    cfg.setSetupState({ dismissed: true });
    ok(JSON.stringify(storedGoals()) === JSON.stringify(['team']), 'a write of Setup\'s other choices keeps the goals', onDisk().ui);
    const r = await call('DELETE');
    ok(r.status === 200 && r.body.goals.source === 'default' && r.body.goals.chosen.join() === 'your-brain,connect,agents-brain', '★ DELETE → the default', r.body);
    ok(storedGoals() === undefined && onDisk().ui.setup.dismissed === true, '…the key is gone from disk, the other choices stay', onDisk().ui);
    const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    ok(existsSync(path.join(UD, '.curator-config.json')) && walk(DOM).length === 0, '★ stored in THIS computer\'s settings file, nothing in the knowledge folder (never synced)');
    // a stored value that is not a valid subset reads as the default
    const { writeFileSync } = await import('node:fs');
    const c = onDisk(); c.ui.setup.goals = ['team', 'nonsense']; writeFileSync(path.join(UD, '.curator-config.json'), JSON.stringify(c));
    ok(cfg.getSetupGoals().source === 'default', 'a hand-edited, invalid value reads as the default');
    // the overview carries the choice
    await call('PUT', { chosen: ['connect'] });
    R.__setSetupDeps({ usage: { used: {}, started: {} }, sessions: [], machineRows: [], projects: { ok: true, projects: [] }, backup: { configured: false }, computer: { name: 'Test Mac' }, needs: { ok: true, computing: false, projects: [] }, snoozes: [] });
    const ov = await (await fetch(`${ORIGIN}/api/setup/connect/overview`)).json();
    ok(ov.goals.source === 'chosen' && ov.goals.chosen.join() === 'connect' && ov.counted === 2, 'the overview reads the choice ("of 2": Get started + Connect)', { goals: ov.goals, counted: ov.counted });
    R.__setSetupDeps(null);
  }
  section('§5 — the folder picker\'s "project" prompt (A12, the pick-path key)');
  {
    const C = await import('../src/routes/config.js');
    const said = [];
    const fakeRes = () => { const r = { code: 200, body: null, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; } }; return r; };
    const pick = async (prompt) => { const res = fakeRes(); await C.pickPathHandler({ body: { prompt } }, res, { caps: { folderPickerStyle: 'native-dialog' }, pickFolderHook: async (o) => { said.push(o.prompt); return '/picked'; } }); return res; };
    const r = await pick('project');
    ok(r.body && r.body.ok === true && r.body.path === '/picked' && said[0] === 'Choose this project’s folder:', '★ prompt "project" → the dialog says "Choose this project’s folder:" (a server literal)', { body: r.body, said });
    await pick('Delete everything');
    ok(said[1] === 'Choose a folder:', 'any other text never reaches the dialog (generic)', said[1]);
  }

} finally {
  server.close();
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${fail ? '✗' : '✓'} test-setup-goals: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
