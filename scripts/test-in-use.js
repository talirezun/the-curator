#!/usr/bin/env node
/**
 * v4.12.0 (C-3 · C-13): "in use" — src/brain/in-use.js, one pure function.
 *
 *   §1 Each clause alone: used (14 d), saved this project here (30 d), added.
 *      `why` is the first true clause in that order. Windows at 14 d / 30 d ± 1 ms.
 *   §2 An `other`/null session is named by a save here within ±2 s of one of its
 *      save calls, and not by one 3 s away.
 *   §3 `claude-desktop` (a chat app) never counts toward any harness.
 *   §4 inUseNow: a call within 10 min; lastUsedAt / lastSavedAt.
 *   §5 CLIENT_TO_HARNESS covers every canonical id mcp-clients.js can write, and
 *      maps each to a REAL adapter id (or the chat-app marker). Dumb control: the
 *      lists are read from the modules themselves.
 *   §6 sessionsFromUsage / savesFromPairs shapes; the setup payload carries
 *      tools[i].use and toFix[i].inUse (through the real route module).
 */
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'in-use-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });

const iu = await import('../src/brain/in-use.js');
const clients = await import('../src/brain/mcp-clients.js');
const adapters = await import('../src/brain/harness-adapters.js');

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`); }
const section = (s) => console.log(`\n${s}`);

const NOW = Date.parse('2026-12-04T09:12:00.000Z');
const D = 24 * 60 * 60 * 1000;
const sess = (client, lastAt, saveAts = []) => ({ sid: 'abcdef012345', client, firstAt: lastAt - 1000, lastAt, projects: ['curator'], saveAts });
const base = { harnessId: 'codex', project: { domain: 'projects', project: 'curator' }, now: NOW, sessions: [], savesHere: [], savesHereAnyProject: [], addedTools: [] };

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 each clause alone, and the windows');
let r = iu.inUseOf(base);
ok(r.inUse === false && r.why === null && r.lastUsedAt === null && r.lastSavedAt === null, 'nothing: not in use');
r = iu.inUseOf({ ...base, sessions: [sess('codex', NOW - D)] });
ok(r.inUse && r.why === 'used', 'used alone');
r = iu.inUseOf({ ...base, savesHere: [{ at: NOW - 5 * D, harnessId: 'codex' }] });
ok(r.inUse && r.why === 'saved', 'saved alone');
r = iu.inUseOf({ ...base, addedTools: ['codex'] });
ok(r.inUse && r.why === 'added', 'added alone');
r = iu.inUseOf({ ...base, sessions: [sess('codex', NOW - D)], savesHere: [{ at: NOW - D, harnessId: 'codex' }], addedTools: ['codex'] });
ok(r.why === 'used', 'all three: why = used (first clause)');
r = iu.inUseOf({ ...base, savesHere: [{ at: NOW - D, harnessId: 'codex' }], addedTools: ['codex'] });
ok(r.why === 'saved', 'saved + added: why = saved');
ok(iu.inUseOf({ ...base, sessions: [sess('codex', NOW - 14 * D)] }).why === 'used', 'used exactly 14 d ago: in');
ok(iu.inUseOf({ ...base, sessions: [sess('codex', NOW - 14 * D - 1)] }).inUse === false, 'used 14 d + 1 ms ago: out');
ok(iu.inUseOf({ ...base, savesHere: [{ at: NOW - 30 * D, harnessId: 'codex' }] }).why === 'saved', 'saved exactly 30 d ago: in');
ok(iu.inUseOf({ ...base, savesHere: [{ at: NOW - 30 * D - 1, harnessId: 'codex' }] }).inUse === false, 'saved 30 d + 1 ms ago: out');
ok(iu.USED_WINDOW_MS === 14 * D && iu.SAVED_WINDOW_MS === 30 * D && iu.IN_USE_NOW_MS === 600000 && iu.SAME_SESSION_SLACK_MS === 2000, 'constants pinned');
ok(iu.inUseOf({ ...base, savesHere: [{ at: NOW - D, harnessId: 'claude-code' }] }).inUse === false, 'another harness’s save does not count');
ok(iu.inUseOf({ ...base, sessions: [sess('claude-code', NOW - D)] }).inUse === false, 'another harness’s use does not count');

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 an other-labelled session named by a save within ±2 s');
const t = NOW - 2 * D;
ok(iu.inUseOf({ ...base, harnessId: 'antigravity', sessions: [sess('other', t, [t])], savesHereAnyProject: [{ at: t + 2000, harnessId: 'antigravity' }] }).why === 'used', '+2 s save names it');
ok(iu.inUseOf({ ...base, harnessId: 'antigravity', sessions: [sess(null, t, [t])], savesHereAnyProject: [{ at: t - 2000, harnessId: 'antigravity' }] }).why === 'used', '−2 s save names it (null client)');
ok(iu.inUseOf({ ...base, harnessId: 'antigravity', sessions: [sess('other', t, [t])], savesHereAnyProject: [{ at: t + 3000, harnessId: 'antigravity' }] }).inUse === false, 'a 3 s save does not');
ok(iu.inUseOf({ ...base, harnessId: 'antigravity', sessions: [sess('other', t, [])], savesHereAnyProject: [{ at: t, harnessId: 'antigravity' }] }).inUse === false, 'a session with no save call is never named by a save');
ok(iu.inUseOf({ ...base, harnessId: 'antigravity', sessions: [sess('codex', t, [t])], savesHereAnyProject: [{ at: t, harnessId: 'antigravity' }] }).inUse === false, 'a known client keeps its own label');

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 the chat app never counts');
for (const h of adapters.listHarnesses().map((x) => (typeof x === 'string' ? x : x.id))) {
  const res = iu.inUseOf({ ...base, harnessId: h, sessions: [sess('claude-desktop', NOW - 60000, [NOW - 60000])], savesHereAnyProject: [{ at: NOW - 60000, harnessId: h }] });
  ok(res.why !== 'used', `claude-desktop usage never makes ${h} "used"`);
}
ok(iu.isChatAppClient('claude-desktop') && iu.harnessOfClient('claude-desktop') === null, 'claude-desktop is a chat app, no harness');

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 inUseNow and the dates');
r = iu.inUseOf({ ...base, sessions: [sess('codex', NOW - 600000)], savesHere: [{ at: NOW - 3 * D, harnessId: 'codex' }] });
ok(r.inUseNow === true && r.lastUsedAt === new Date(NOW - 600000).toISOString() && r.lastSavedAt === new Date(NOW - 3 * D).toISOString(), '10 min ago: in use now; dates');
ok(iu.inUseOf({ ...base, sessions: [sess('codex', NOW - 600001)] }).inUseNow === false, '10 min + 1 ms: not now');
ok(iu.inUseOf({ ...base, addedTools: ['codex'] }).inUseNow === false, 'added only: never "now"');

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 CLIENT_TO_HARNESS covers every mcp-clients id');
const adapterIds = new Set(adapters.listHarnesses().map((x) => (typeof x === 'string' ? x : x.id)));
ok(clients.CLIENT_IDS.length >= 10, 'control: the module lists its ids', clients.CLIENT_IDS.length);
for (const id of clients.CLIENT_IDS) {
  const v = iu.CLIENT_TO_HARNESS[id];
  ok(v !== undefined, `mapped: ${id}`);
  ok((typeof v === 'string' && adapterIds.has(v)) || (v && v.chatApp === true), `maps to a real adapter id or a chat app: ${id} → ${JSON.stringify(v)}`);
}
ok(Object.keys(iu.CLIENT_TO_HARNESS).every((k) => clients.CLIENT_IDS.includes(k)), 'no stale key');

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 shapes and the setup payload');
const recs = [
  { ts: new Date(NOW - 5000).toISOString(), ev: 'session', sid: 'aaaaaaaaaaaa', client: 'codex' },
  { ts: new Date(NOW - 4000).toISOString(), tool: 'get_project_context', sid: 'aaaaaaaaaaaa', project: 'curator' },
  { ts: new Date(NOW - 3000).toISOString(), tool: 'save_working_state', sid: 'aaaaaaaaaaaa', project: 'curator' },
  { ts: new Date(NOW - 3000).toISOString(), ev: 'session', sid: 'bbbbbbbbbbbb', client: 'other' },
];
const ss = iu.sessionsFromUsage(recs);
ok(ss.length === 1 && ss[0].client === 'codex' && ss[0].saveAts.length === 1 && ss[0].projects[0] === 'curator', 'sessionsFromUsage: a session with no tool call is not a use', JSON.stringify(ss));
const saves = iu.savesFromPairs([
  { machine: 'mac-f8d40a', saveTimes: [1, 2], saveHarnesses: ['Claude Code', 'codex'] },
  { machine: 'other-a1b2c3', saveTimes: [3], saveHarnesses: ['codex'] },
], ['mac-f8d40a'], (h) => (h === 'Claude Code' ? 'claude-code' : h));
ok(JSON.stringify(saves) === '[{"at":1,"harnessId":"claude-code"},{"at":2,"harnessId":"codex"}]', 'savesFromPairs: this computer only, normalised', JSON.stringify(saves));
// Through the real route module: a project with no saves; every tool carries `use`, every fix `inUse`.
const DOM = path.join(TMP, 'domains');
mkdirSync(path.join(DOM, 'projects', 'state'), { recursive: true });
const { writeFileSync } = await import('node:fs');
writeFileSync(path.join(DOM, 'projects', 'CLAUDE.md'), '# projects\n');
const { __setDomainsDirOverride, setSetupTools } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOM);
setSetupTools(['codex']);
const setup = await import('../src/routes/setup.js');
setup.__setSetupHomeOverride(process.env.HOME);
const express = (await import('express')).default;
const app = express();
app.use(express.json());
app.use('/api/setup', setup.default);
const server = await new Promise((res) => { const s = app.listen(0, '127.0.0.1', () => res(s)); });
const body = await fetch(`http://127.0.0.1:${server.address().port}/api/setup/projects/projects/projects`).then((x) => x.json());
server.close();
const tools = Array.isArray(body.tools) ? body.tools : [];
ok(body.ok === true && tools.length > 0, 'payload has tools', JSON.stringify(body).slice(0, 300));
ok(tools.every((x) => x.use && typeof x.use.inUse === 'boolean' && 'why' in x.use && 'inUseNow' in x.use && 'lastUsedAt' in x.use && 'lastSavedAt' in x.use), 'every tool carries use');
const codex = tools.find((x) => x.id === 'codex');
ok(codex && codex.use.inUse === true && codex.use.why === 'added', 'an added tool reads in use (added)', JSON.stringify(codex && codex.use));
ok((body.toFix || []).every((f) => typeof f.inUse === 'boolean'), 'every fix carries inUse');
ok((body.toFix || []).filter((f) => f.tool === 'codex').every((f) => f.inUse === true), 'codex fixes: in use');

const fake = { tools: [{ id: 'codex' }, { id: 'zed' }], toFix: [{ tool: 'codex' }, { tool: 'zed' }, { kind: 'repo-missing' }] };
await setup.attachInUse({ project: 'projects', pairs: [], machineIds: [], result: fake });
ok(fake.toFix[0].inUse === true && fake.toFix[1].inUse === false, 'a fix takes its tool\u2019s inUse (codex added: true; zed: false)', JSON.stringify(fake.toFix));
ok(fake.toFix[2].inUse === true, 'a project-wide fix (no tool) stays in use, never demoted');

rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-in-use: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
