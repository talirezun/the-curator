#!/usr/bin/env node
/**
 * test-setup-connect-routes.js — OFFLINE. The HTTP door of the Setup
 * installer (src/routes/setup-connect.js, mounted at /api/setup/connect),
 * with REAL HTTP against a loopback express app and, for §X, the real
 * src/server.js, over a FAKE home and isolated user-data / domains folders.
 *
 *   §1 the gate: every POST needs the app's own Origin (missing → 403
 *      origin_required, foreign / wrong port → 403 origin_refused); GETs read
 *   §2 the body allow-list: a path, a repo folder, an unknown key or id → 400;
 *      the folder is never taken from a request
 *   §3 plan: refusals are items (never an HTTP error); a plan writes nothing;
 *      nothing else leaves (another server's planted secret is never echoed)
 *   §4 apply: token single-use, 10-minute expiry, the plan the person was
 *      shown (a plan that moved → 409 plan_changed and NOTHING written), the
 *      cross-process lock (busy), backups in user data never beside the file
 *      F5: a preview for one project folder never applies into another (target bound)
 *   §5 an unverified location is never written through the route
 *   §6 runs and undo (preview first, all-or-nothing, refused after an edit)
 *   §6b F2: a Claude Code vendor update's preview does not promise Undo; its apply sends no
 *      undoWords and says why (undoAnswer = planUndo)
 *   §7 checklist, overview (content-free, one count), harnesses, prompt, invite
 *   §8 the fixtures in scripts/fixtures/setup-api/ equal the live answers
 *      (UPDATE_FIXTURES=1 rewrites them)
 *   §X the real server: the router is mounted, no-Origin POST is 403
 *
 * The real home is never touched (snapshotReal / realHomeProblems).
 */
import { createHash } from 'node:crypto';
import {
  existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, lstatSync, rmSync, renameSync,
} from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeWorld, snapshotReal, realHomeProblems, counter } from './test-helpers/setup-install-world.js';
import { makeLocations, STUB_TABLE } from './test-helpers/setup-locations-stub.js';
import { shFake, jsHelpPrelude } from './test-helpers/fake-vendor-help.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX_DIR = path.join(ROOT, 'scripts', 'fixtures', 'setup-api');
const UPDATE = process.env.UPDATE_FIXTURES === '1';
const REAL = snapshotReal();
const W = makeWorld('connect-routes');
const { ok, eq, section, done } = counter();
const { TMP, HOME, UD } = W;
const DOM = path.join(TMP, 'domains');
const REPO = path.join(TMP, 'exhibit-site');
process.env.CURATOR_TEST_LOG_DIR = path.join(UD, 'logs');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [DOM, REPO]) mkdirSync(d, { recursive: true });

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const M = await import('../src/brain/mcp-install.js');
M.__setPlatformOverride('darwin');
const R = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const I = await import('../src/brain/setup-install/index.js');
const WS = await import('../src/brain/working-state.js');
const { encodeInviteToken, decodeInviteToken } = await import('../src/routes/sharedbrain.js');
const LEGACY = await import('../src/routes/mcp-install.js');
const express = (await import('express')).default;

// ── The world ──────────────────────────────────────────────────────────────
const D = 'early-computing';
const PJ = 'exhibit-site';
mkdirSync(path.join(DOM, D, 'wiki', 'entities'), { recursive: true });
mkdirSync(path.join(DOM, D, 'wiki', 'concepts'), { recursive: true });
mkdirSync(path.join(DOM, D, 'wiki', 'summaries'), { recursive: true });
writeFileSync(path.join(DOM, D, 'CLAUDE.md'), '# Early computing\n');
writeFileSync(path.join(DOM, D, 'wiki', 'index.md'), '# Index\n\n## Entities\n- [[Exhibit Machines]] — a hub\n');
writeFileSync(path.join(DOM, D, 'wiki', 'entities', 'exhibit-machines.md'), '# PLANTED-PAGE-BODY-TITLE\n\nbody\n');
cfg.setProjectRepo(D, PJ, REPO);
const briefSaved = await WS.saveProjectBriefText(D, PJ, '# Exhibit site\n\nWhat it is.\n', { harness: 'test', allowCreate: true });
if (!briefSaved.ok) console.log('brief not saved:', JSON.stringify(briefSaved).slice(0, 300));

const LAUNCH = { command: '/Applications/The Curator.app/Contents/Resources/mcp-launcher.sh', args: [], env: { ELECTRON_RUN_AS_NODE: '1' } };
const NOW0 = Date.parse('2026-12-11T10:00:00.000Z');
let usage = { used: {}, started: {} };
let nowMs = NOW0;
let detected = { codex: true, cursor: true, 'claude-desktop': true };
let locations;
const seam = () => R.__setSetupDeps({
  launch: { launch: LAUNCH, launcherState: { required: false, present: true, message: null } },
  clis: { checked: true, byBin: {} },
  detected,
  running: { codex: { checked: true, running: true } },
  usage,
  now: nowMs,
  env: {},
  computer: { name: 'This Mac', named: false, platform: 'darwin' },
  ...(locations ? { locations } : {}),
});
seam();

const CODEX_TOML = path.join(HOME, '.codex', 'config.toml');
// v4.17.0 (owner A11): Cursor is custom; Antigravity's JSON merge is the writer these cases use.
const CURSOR = path.join(HOME, '.gemini', 'config', 'mcp_config.json');
const put = (p, t) => { mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, t); };
const OTHER = { command: 'npx', args: ['-y', 'other'], env: { API_KEY: 'sk-PLANTED-CONNECT' } };

function tree(dir) {
  const out = [];
  const walk = (d, rel) => {
    let names; try { names = readdirSync(d).sort(); } catch { return; }
    for (const n of names) {
      const a = path.join(d, n);
      const st = lstatSync(a);
      if (st.isDirectory()) walk(a, `${rel}/${n}`);
      else out.push(`${rel}/${n}:${createHash('sha256').update(readFileSync(a)).digest('hex').slice(0, 12)}`);
    }
  };
  walk(dir, '');
  return out.join('\n');
}

// ── The server ─────────────────────────────────────────────────────────────
const app = express();
app.use(express.json());
app.use('/api/setup/connect', OV.default);   // v4.17.0: GET /overview, mounted before the installer's router (as server.js does)
app.use('/api/setup/connect', R.default);
app.use('/api/mcp/install', LEGACY.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const PORT = server.address().port;
const ORIGIN = `http://127.0.0.1:${PORT}`;
async function call(method, url, body, { origin = ORIGIN, port = PORT } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (origin) headers.Origin = origin;
  const res = await fetch(`http://127.0.0.1:${port}/api/setup/connect${url}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  let json = null; try { json = await res.json(); } catch { /* none */ }
  return { status: res.status, body: json || {} };
}
const get = (url, o) => call('GET', url, undefined, { origin: null, ...(o || {}) });

// ── Fixtures ───────────────────────────────────────────────────────────────
const FIX = {};
// This app's own version is a placeholder too: a release bumps it, and a frozen
// answer that names it would go red on every release (v4.17.0's release run).
const APP_VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
function normalize(v) {
  const s = JSON.stringify(v)
    .split(TMP).join('/tmp/curator-world')
    .split(APP_VERSION).join('<app-version>')
    .replace(/[0-9a-f]{48}/g, '<token>')
    .replace(/\d{8}T\d{6}Z-[0-9a-f]{6}/g, '<runId>')
    .replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z/g, '<iso>')
    .replace(/"[0-9a-f]{64}"/g, '"<sha>"');
  return JSON.parse(s);
}
function fixture(name, value) { FIX[name] = normalize(value); }

const HOME_BEFORE = () => tree(HOME);
const noRuns = () => !existsSync(path.join(UD, '.setup-install', 'runs.jsonl'));

try {
  // ─────────────────────────────────────────────────────────────────────
  section('§1 — the gate');
  {
    const post = [['POST', '/plan', { harness: 'codex' }], ['POST', '/apply', { token: 'a'.repeat(48) }], ['POST', '/undo-plan', { runId: '20261211T100000Z-abcdef' }],
      ['POST', '/undo', { token: 'a'.repeat(48) }], ['POST', '/invite', { invite: 'sbi_x' }]];
    for (const [m, u, b] of post) {
      const none = await call(m, u, b, { origin: null });
      ok(`${u}: no Origin → 403 origin_required`, none.status === 403 && none.body.reason === 'origin_required');
      const foreign = await call(m, u, b, { origin: 'https://evil.example' });
      ok(`${u}: foreign Origin → 403 origin_refused`, foreign.status === 403 && foreign.body.reason === 'origin_refused');
      const wrong = await call(m, u, b, { origin: 'http://127.0.0.1:1' });
      ok(`${u}: another port's Origin → 403`, wrong.status === 403);
      ok(`${u}: a refusal carries both layouts' words`, !!(foreign.body.words && foreign.body.words.simple && foreign.body.words.pro));
    }
    fixture('error-origin-required', (await call('POST', '/plan', { harness: 'codex' }, { origin: null })).body);
    fixture('error-origin-refused', (await call('POST', '/plan', { harness: 'codex' }, { origin: 'https://evil.example' })).body);
    ok('localhost:<port> is the app\'s own origin too', (await call('POST', '/plan', { harness: 'codex' }, { origin: `http://localhost:${PORT}` })).status === 200);
    for (const u of ['/overview', '/harnesses', '/runs', '/prompt?harness=codex']) {
      eq(`GET ${u} needs no Origin (a read)`, (await get(u)).status, 200);
    }
    ok('nothing was written by any of it', noRuns() && HOME_BEFORE() === '');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§2 — the body allow-list');
  {
    const bad = async (label, body, status = 400) => {
      const r = await call('POST', '/plan', body);
      ok(label, r.status === status && (status !== 400 || r.body.reason === 'bad_request'), `${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);
      return r;
    };
    await bad('a path key → 400', { harness: 'codex', path: '/etc/passwd' });
    await bad('a repo folder from the request → 400 (the folder is the recorded one only)', { harness: 'codex', role: 'build', domain: D, project: PJ, repo: '/tmp' });
    await bad('an unknown key → 400', { harness: 'codex', entry: { command: 'rm' } });
    await bad('an unknown harness → 400', { harness: 'emacs' });
    await bad('harness missing → 400', { role: 'knowledge' });
    await bad('harness and harnesses together → 400', { harness: 'codex', harnesses: ['cursor'] });
    await bad('a bad role → 400', { harness: 'codex', role: 'owner' });
    await bad('a bad part → 400', { harness: 'codex', parts: ['hooks'] });
    await bad('a project without its domain → 400', { harness: 'codex', project: PJ });
    await bad('a traversal in the domain → 400', { harness: 'codex', domain: '../etc' });
    await bad('a non-object body → 400', [1, 2]);
    await bad('replaceEdited naming a folder → 400', { harness: 'codex', replaceEdited: ['../x'] });
    await bad('an unknown domain → 404', { harness: 'codex', role: 'build', domain: 'nope', project: PJ }, 404);
    eq('apply with an extra key → 400', (await call('POST', '/apply', { token: 'a'.repeat(48), repo: '/x' })).status, 400);
    eq('apply with a badly shaped token → 400', (await call('POST', '/apply', { token: 'nope' })).status, 400);
    const unk = await call('POST', '/apply', { token: 'a'.repeat(48) });
    ok('apply with an unknown token → 409 token_invalid', unk.status === 409 && unk.body.reason === 'token_invalid');
    eq('undo-plan with a path-like run id → 400', (await call('POST', '/undo-plan', { runId: '../../etc' })).status, 400);
    eq('GET /prompt with an unknown query key → 400', (await get('/prompt?harness=codex&path=/x')).status, 400);
    ok('nothing was written', noRuns() && HOME_BEFORE() === '');
    fixture('error-bad-request', (await call('POST', '/plan', { harness: 'codex', path: '/etc/passwd' })).body);
    fixture('error-token-invalid', unk.body);
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§3 — plan: the preview writes nothing');
  let planCodex;
  {
    put(CURSOR, JSON.stringify({ mcpServers: { other: OTHER } }, null, 2) + '\n');
    const before = HOME_BEFORE();
    const p = await call('POST', '/plan', { harness: 'codex', role: 'knowledge' });
    planCodex = p.body;
    ok('200 ok with a token and an expiry', p.status === 200 && p.body.ok && /^[0-9a-f]{48}$/.test(p.body.token) && !!p.body.expiresAt);
    const mcp = p.body.items.find((i) => i.id === 'mcp:codex');
    ok('Codex\'s entry: toml-append, add, ~/.codex/config.toml, words in both layouts', mcp && mcp.method === 'toml-append' && mcp.action === 'add' && mcp.target.display === '~/.codex/config.toml' && mcp.words.simple && mcp.words.pro);
    ok('the skill is planned', p.body.items.some((i) => i.id.startsWith('skills:my-curator') && i.action === 'add'));
    ok('knowledge plans BOTH skills (v4.19.0, F24) and no instructions', p.body.items.some((i) => i.id.startsWith('skills:curator-continuity') && i.action === 'add') && !p.body.items.some((i) => /instructions|marker/.test(i.id)));
    ok('restart words, backup words and the command come with it', !!(p.body.restart && p.body.restart[0].words) && /30 days/.test(p.body.backupWords) && /^my-curator setup --harness codex/.test(p.body.otherWays.command));
    ok('the agent prompt rides along and holds no secret', typeof p.body.otherWays.prompt === 'string' && /my-curator setup --harness codex/.test(p.body.otherWays.prompt));
    ok('no executor-only field and no hash leaves', !JSON.stringify(p.body).includes('"_') && !/"file":/.test(JSON.stringify(p.body.items)));
    eq('a plan writes NOTHING (the fake home is byte-identical)', HOME_BEFORE(), before);
    ok('...and records no run', noRuns());
    ok('another server\'s planted secret never leaves', !JSON.stringify(p.body).includes('sk-PLANTED'));
    fixture('plan-codex-knowledge', p.body);

    // Cursor: another server's entry stays; its env value is never echoed.
    const pc = await call('POST', '/plan', { harness: 'antigravity', role: 'knowledge' });
    const cm = pc.body.items.find((i) => i.id === 'mcp:antigravity');
    ok('Cursor: json-merge update keeps the other server (named, value never echoed)', cm && cm.method === 'json-merge' && cm.action === 'add' && !JSON.stringify(pc.body).includes('sk-PLANTED'));

    const nothing = await call('POST', '/plan', { harness: 'claude-desktop', role: 'knowledge', parts: ['instructions'] });
    ok('a plan with nothing to change issues no token', nothing.status === 200 && nothing.body.token === null && nothing.body.writes === false);
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§4 — apply');
  let applied;
  {
    const t = planCodex.token;
    // Another process (or a second window) holds the lock: nothing is written.
    const lock = I.acquireLock(path.join(UD, '.setup-install', 'setup-install.lock'));
    ok('the test took the cross-process lock', lock.ok);
    const before = HOME_BEFORE();
    const busy = await call('POST', '/apply', { token: t });
    ok('a held lock → 409 busy, words in both layouts', busy.status === 409 && busy.body.reason === 'busy' && !!busy.body.words.simple);
    eq('...and nothing was written', HOME_BEFORE(), before);
    lock.release();
    fixture('error-busy', busy.body);

    // The token was spent by the busy attempt: single use, whatever happens.
    const again = await call('POST', '/apply', { token: t });
    ok('a token is spent by its first use, even a refused one', again.status === 409 && again.body.reason === 'token_invalid');

    const p = await call('POST', '/plan', { harness: 'codex', role: 'knowledge' });
    seam();
    const a = await call('POST', '/apply', { token: p.body.token });
    applied = a.body;
    ok('apply → 200 with a run id and results in both layouts', a.status === 200 && a.body.ok && /^\d{8}T\d{6}Z-[0-9a-f]{6}$/.test(a.body.runId) && a.body.results.every((r) => r.words && r.words.simple && r.words.pro));
    ok('Codex\'s config.toml was created with our table', existsSync(CODEX_TOML) && /\[mcp_servers\.my-curator\]/.test(readFileSync(CODEX_TOML, 'utf8')));
    ok('the skill folder was copied', existsSync(path.join(HOME, '.agents', 'skills', 'my-curator', 'SKILL.md')));
    ok('restart and undo words come back', !!(a.body.restart && a.body.undoWords && a.body.writtenAt));
    ok('no hash, absolute backup path or argv leaves in a result', !/shaBefore|shaAfter|argvs|"backup"/.test(JSON.stringify(a.body)));
    const second = await call('POST', '/apply', { token: p.body.token });
    ok('single use: the same token again → 409 token_invalid', second.status === 409 && second.body.reason === 'token_invalid');
    fixture('apply-codex-knowledge', a.body);

    // expiry
    const p2 = await call('POST', '/plan', { harness: 'antigravity', role: 'knowledge' });
    R.__expireAllTokens();
    const exp = await call('POST', '/apply', { token: p2.body.token });
    ok('an expired token → 409 token_expired, nothing written', exp.status === 409 && exp.body.reason === 'token_expired' && !readFileSync(CURSOR, 'utf8').includes('my-curator'));
    fixture('error-token-expired', exp.body);

    // idempotent: a second plan has nothing to do
    const idem = await call('POST', '/plan', { harness: 'codex', role: 'knowledge' });
    ok('a second plan is all "none": no writes, no token', idem.body.writes === false && idem.body.token === null && idem.body.items.every((i) => i.action === 'none'));
    fixture('plan-nothing-to-do', idem.body);
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§4b — the plan the person was shown is the plan that runs');
  {
    // The Cursor file is edited by another program AFTER the preview.
    const p = await call('POST', '/plan', { harness: 'antigravity', role: 'knowledge' });
    const edited = JSON.stringify({ mcpServers: { other: OTHER, later: { command: 'x' } } }, null, 2) + '\n';
    writeFileSync(CURSOR, edited);
    const a = await call('POST', '/apply', { token: p.body.token });
    ok('a file that moved since the preview → 409 plan_changed', a.status === 409 && a.body.reason === 'plan_changed' && !!a.body.words.simple);
    eq('...and NOTHING was written (the edited bytes are still there)', readFileSync(CURSOR, 'utf8'), edited);
    fixture('error-plan-changed', a.body);

    // The harness stops being found between preview and confirm: the plan has changed.
    writeFileSync(CURSOR, JSON.stringify({ mcpServers: { other: OTHER } }, null, 2) + '\n');
    rmSync(path.join(HOME, '.gemini', 'config', 'mcp_config.json'), { force: true });
    detected = { ...detected, antigravity: true }; seam();
    const p2 = await call('POST', '/plan', { harness: 'antigravity', role: 'knowledge', parts: ['mcp'] });
    ok('a missing settings file of a harness found here is created (add)', p2.body.items.find((i) => i.id === 'mcp:antigravity').action === 'add');
    detected = { ...detected, antigravity: false }; seam();
    const a2 = await call('POST', '/apply', { token: p2.body.token });
    ok('the harness no longer found → 409 plan_changed, nothing created', a2.status === 409 && a2.body.reason === 'plan_changed' && !existsSync(CURSOR));
    delete detected.antigravity; seam();
    put(CURSOR, JSON.stringify({ mcpServers: { other: OTHER } }, null, 2) + '\n');

    // Audit F5: the project's folder changes between preview and confirm (another window,
    // or `my-curator setup --repo`) to a folder with the SAME last name: nothing is written.
    const REPO_B = path.join(TMP, 'elsewhere', 'exhibit-site');
    mkdirSync(REPO_B, { recursive: true });
    const p3 = await call('POST', '/plan', { harness: 'codex', role: 'build', domain: D, project: PJ, parts: ['instructions'] });
    const ag = p3.body.items.find((i) => i.id === 'instructions:AGENTS.md');
    ok('Pro words name the folder by its whole path, not only its last name', ag && ag.words.pro.includes(path.join(REPO, 'AGENTS.md')), ag && ag.words.pro);
    cfg.setProjectRepo(D, PJ, REPO_B);
    const a3 = await call('POST', '/apply', { token: p3.body.token });
    ok('a preview for one folder never applies into another → 409 plan_changed', a3.status === 409 && a3.body.reason === 'plan_changed', a3.body);
    eq('…nothing was created in the other folder', readdirSync(REPO_B), []);
    cfg.setProjectRepo(D, PJ, REPO);
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§4c — v4.17.0: Settings\' legacy installer is retired (410), nothing written');
  {
    const lcall = async (u, b) => { const r = await fetch(`${ORIGIN}${u}`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
    const before = existsSync(CURSOR) ? readFileSync(CURSOR, 'utf8') : null;
    const lp = await lcall('/api/mcp/install/plan', { action: 'install', ids: ['cursor'] });
    ok('the legacy plan answers 410 retired, with words', lp.status === 410 && lp.body.reason === 'retired' && /moved to Setup/.test(lp.body.words.simple), lp.body);
    const la = await lcall('/api/mcp/install/apply', { token: 'a'.repeat(43) });
    ok('the legacy apply answers 410 retired', la.status === 410 && la.body.reason === 'retired');
    ok('nothing written', (existsSync(CURSOR) ? readFileSync(CURSOR, 'utf8') : null) === before);
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§5 — an unverified location is never written through the route');
  {
    locations = makeLocations({ overrides: { antigravity: { ...STUB_TABLE.antigravity, mcp: { ...STUB_TABLE.antigravity.mcp, darwin: [{ base: 'home', segs: ['.gemini', 'config', 'mcp_config.json'], verified: false, write: false }] } } } });
    seam();
    const before = readFileSync(CURSOR, 'utf8');
    const p = await call('POST', '/plan', { harness: 'antigravity', role: 'knowledge', parts: ['mcp'] });
    const it = p.body.items.find((i) => i.id === 'mcp:antigravity');
    ok('the unverified cell is a refused ITEM (200, not an HTTP error)', p.status === 200 && it.action === 'refuse' && it.reason === 'location_unverified' && !!it.words.simple && !!it.words.pro);
    ok('...no token is issued, writes is false', p.body.token === null && p.body.writes === false);
    ok('...and the prompt does that part (the setup text and the launch line)', /Step 1b/.test(p.body.otherWays.prompt) && p.body.otherWays.prompt.includes('mcp-launcher.sh'));
    eq('...the file is byte-identical', readFileSync(CURSOR, 'utf8'), before);
    fixture('plan-unverified-location', p.body);
    // A token from a verified preview cannot be replayed against the unverified table.
    locations = undefined; seam();
    const good = await call('POST', '/plan', { harness: 'antigravity', role: 'knowledge', parts: ['mcp'] });
    locations = makeLocations({ overrides: { antigravity: { ...STUB_TABLE.antigravity, mcp: { ...STUB_TABLE.antigravity.mcp, darwin: [{ base: 'home', segs: ['.gemini', 'config', 'mcp_config.json'], verified: false, write: false }] } } } });
    seam();
    const replay = await call('POST', '/apply', { token: good.body.token });
    ok('a verified token replayed after the cell became unverified writes nothing', replay.status === 409 && readFileSync(CURSOR, 'utf8') === before);
    locations = undefined; seam();

    // The SKILLS cell is held to the same rule (fixup1: a skills plan used to be
    // untested at the route, so a writable-when-unverified skills cell stayed green).
    const SK = path.join(HOME, '.agents');
    const RUNS = path.join(UD, '.setup-install', 'runs.jsonl');
    const unverifiedSkills = () => makeLocations({ overrides: { antigravity: { ...STUB_TABLE.antigravity, skills: { ...STUB_TABLE.antigravity.skills, darwin: [{ base: 'home', segs: ['.gemini', 'config', 'skills'], verified: false, write: false }] } } } });
    // Earlier sections may have installed the skills: set that folder aside so the
    // control plan is an "add", and put it back at the end.
    const SKD = path.join(SK, 'skills'); const ASIDE = path.join(TMP, 'skills-aside');
    if (existsSync(SKD)) renameSync(SKD, ASIDE);
    const homeBefore = HOME_BEFORE();
    const runsBefore = existsSync(RUNS) ? readFileSync(RUNS, 'utf8') : null;
    const runsSame = () => (existsSync(RUNS) ? readFileSync(RUNS, 'utf8') : null) === runsBefore;
    locations = unverifiedSkills(); seam();
    const sp = await call('POST', '/plan', { harness: 'antigravity', role: 'knowledge', parts: ['skills'] });
    const sits = (sp.body.items || []).filter((i) => i.part === 'skills');
    ok('a skills plan on an unverified location refuses location_unverified, per skill (200)', sp.status === 200 && sits.length >= 1 && sits.every((i) => i.action === 'refuse' && i.reason === 'location_unverified'), JSON.stringify(sp.body).slice(0, 300));
    ok('...no token, writes is false', sp.body.token === null && sp.body.writes === false);
    ok('...nothing was written (no skills folder, no run row)', !existsSync(SKD) && runsSame() && HOME_BEFORE() === homeBefore);
    locations = undefined; seam();
    const goodSk = await call('POST', '/plan', { harness: 'antigravity', role: 'knowledge', parts: ['skills'] });
    ok('(control) the verified skills plan can write', !!goodSk.body.token && goodSk.body.items.some((i) => i.part === 'skills' && i.action === 'add'), JSON.stringify(goodSk.body).slice(0, 300));
    locations = unverifiedSkills(); seam();
    const skReplay = await call('POST', '/apply', { token: goodSk.body.token });
    ok('a verified skills token replayed after the cell became unverified writes nothing', skReplay.status === 409 && !existsSync(SKD) && runsSame() && HOME_BEFORE() === homeBefore, `${skReplay.status} ${JSON.stringify(skReplay.body).slice(0, 200)}`);
    locations = undefined; seam();
    if (existsSync(ASIDE)) { rmSync(SKD, { recursive: true, force: true }); renameSync(ASIDE, SKD); }
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§6 — runs and undo');
  let cursorRun;
  {
    const p = await call('POST', '/plan', { harness: 'antigravity', role: 'knowledge', parts: ['mcp'] });
    const a = await call('POST', '/apply', { token: p.body.token });
    cursorRun = a.body.runId;
    ok('Cursor connected: the other server kept, ours added', /"other"/.test(readFileSync(CURSOR, 'utf8')) && /my-curator/.test(readFileSync(CURSOR, 'utf8')));
    const bk = path.join(UD, '.setup-install', 'backups', cursorRun);
    ok('the backup is in user data, in the run\'s own folder', existsSync(bk) && readdirSync(bk).length > 0);
    ok('...and NOT beside the file', !readdirSync(path.dirname(CURSOR)).some((n) => n.includes('backup') || n.startsWith('.tmp-')));
    const runs = await get('/runs');
    ok('runs: newest first, content-free, with words', runs.body.ok && runs.body.runs[0].runId === cursorRun && runs.body.runs[0].items.every((i) => i.words));
    ok('runs carry no hash or secret', !/sk-PLANTED|shaBefore/.test(JSON.stringify(runs.body)));
    fixture('runs', runs.body);

    const up = await call('POST', '/undo-plan', { runId: cursorRun });
    ok('undo-plan: a preview with a token', up.status === 200 && up.body.ok && /^[0-9a-f]{48}$/.test(up.body.token) && up.body.items.length > 0 && !!up.body.words.simple);
    const mid = readFileSync(CURSOR, 'utf8');
    eq('undo-plan writes nothing', readFileSync(CURSOR, 'utf8'), mid);
    fixture('undo-plan', up.body);
    const un = await call('POST', '/undo', { token: up.body.token });
    ok('undo: complete, results with words', un.status === 200 && un.body.ok && un.body.complete && un.body.results.every((r) => r.words));
    ok('Cursor\'s file is back as it was (ours gone, the other server kept)', !/my-curator/.test(readFileSync(CURSOR, 'utf8')) && /"other"/.test(readFileSync(CURSOR, 'utf8')));
    fixture('undo-result', un.body);
    const twice = await call('POST', '/undo-plan', { runId: cursorRun });
    ok('a run already undone is not offered again', twice.body.ok === false && twice.body.reason === 'already_undone' && twice.body.token === null);
    const missing = await call('POST', '/undo-plan', { runId: '20200101T000000Z-aaaaaa' });
    ok('an unknown run → run_not_found, no token', missing.body.ok === false && missing.body.reason === 'run_not_found');

    // all-or-nothing: an edit after the run refuses the whole undo, naming why
    const p3 = await call('POST', '/plan', { harness: 'antigravity', role: 'knowledge' });
    const a3 = await call('POST', '/apply', { token: p3.body.token });
    writeFileSync(CURSOR, readFileSync(CURSOR, 'utf8') + '\n');
    const up3 = await call('POST', '/undo-plan', { runId: a3.body.runId });
    ok('a file edited since → undo refused whole (changed_since), no token', up3.body.ok === false && up3.body.reason === 'changed_since' && up3.body.token === null && up3.body.refusals.length > 0);
    // a token taken before the edit refuses at undo time
    writeFileSync(CURSOR, readFileSync(CURSOR, 'utf8').replace(/\n+$/, '\n'));
    const up4 = await call('POST', '/undo-plan', { runId: a3.body.runId });
    ok('...and after the edit is reverted the undo is offered again', up4.body.ok === true);
    writeFileSync(CURSOR, readFileSync(CURSOR, 'utf8') + '\n');
    const un4 = await call('POST', '/undo', { token: up4.body.token });
    ok('an undo token whose files moved → 409 plan_changed, nothing put back', un4.status === 409 && ['plan_changed', 'changed_since'].includes(un4.body.reason) && /my-curator/.test(readFileSync(CURSOR, 'utf8')), JSON.stringify(un4.body).slice(0,200));
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§6b — v4.22.0 (B2 F3): after Undo the project is checked again, so nothing asks for a commit of nothing');
  {
    const NS = await import('../src/brain/needs-summary.js');
    const checked = [];
    NS.__setSharedNeedsSummaryDeps({ listProjects: async () => [], compute: async (d, p) => { checked.push(d + '/' + p); return []; }, inUseOf: null, knowledgeOnlyOf: null });
    try {
      const p = await call('POST', '/instructions/plan', { domain: D, project: PJ, files: ['CLAUDE.md'] });
      const a = await call('POST', '/instructions/apply', { token: p.body.token });
      ok('the instructions were written', a.status === 200 && existsSync(path.join(REPO, 'CLAUDE.md')), a.body);
      eq('apply checks the project again', checked.join(), D + '/' + PJ);
      const up = await call('POST', '/undo-plan', { runId: a.body.runId });
      const un = await call('POST', '/undo', { token: up.body.token });
      ok('undone', un.status === 200 && un.body.complete === true && !existsSync(path.join(REPO, 'CLAUDE.md')), un.body);
      eq('★ ...and Undo checks it again too', checked.join(), D + '/' + PJ + ',' + D + '/' + PJ);
    } finally { NS.__setSharedNeedsSummaryDeps(null); }
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§6a — F7: an undo that stops part way is said in the app\'s result');
  {
    put(CURSOR, JSON.stringify({ mcpServers: { other: OTHER } }, null, 2) + '\n');
    const p = await call('POST', '/plan', { harness: 'antigravity', role: 'knowledge', parts: ['mcp'] });
    const a = await call('POST', '/apply', { token: p.body.token });
    const up = await call('POST', '/undo-plan', { runId: a.body.runId });
    const { defaultIO } = await import('../src/brain/setup-install/common.js');
    R.__setSetupDeps({
      launch: { launch: LAUNCH, launcherState: { required: false, present: true, message: null } },
      clis: { checked: true, byBin: {} }, detected, running: {}, usage, now: nowMs, env: {},
      ctx: { io: { ...defaultIO(), writeAtomic: () => { throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); } } },
    });
    const un = await call('POST', '/undo', { token: up.body.token });
    ok('a refused put-back → ok:false, complete:false, with the words in both layouts', un.status === 200 && un.body.ok === false && un.body.complete === false && /Undo stopped part way/.test(un.body.words && un.body.words.simple) && /write_failed/.test(un.body.words && un.body.words.pro), un.body);
    seam();
    const runs = await get('/runs');
    const undoRow = runs.body.runs.find((r) => r.kind === 'undo' && r.undoes === a.body.runId);
    ok('…and the undo is on the list, not complete', undoRow && undoRow.complete === false && undoRow.state === 'done');
    const up2 = await call('POST', '/undo-plan', { runId: a.body.runId });
    const un2 = await call('POST', '/undo', { token: up2.body.token });
    ok('a second undo finishes it', un2.body.ok === true && !/my-curator/.test(readFileSync(CURSOR, 'utf8')));
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§6b — F2: Undo is promised only when Undo can do it');
  {
    const CJ = path.join(HOME, '.claude.json');
    const fakeClaude = path.join(W.BIN, 'claude');
    writeFileSync(fakeClaude, `#!${process.execPath}
${jsHelpPrelude('claude')}const fs = require('fs'); const path = require('path'); const a = process.argv.slice(2);
const f = path.join(process.env.HOME, '.claude.json'); const d = JSON.parse(fs.readFileSync(f, 'utf8')); d.mcpServers = d.mcpServers || {};
if (a[1] === 'remove') { delete d.mcpServers[a[a.length - 1]]; } else { const k = a.indexOf('--'); const env = {}; let e0 = k; for (let i = 0; i < k; i++) if (a[i] === '--env') { if (e0 === k) e0 = i; const [x, ...y] = a[i + 1].split('='); env[x] = y.join('='); } d.mcpServers[a[e0 - 1]] = { type: 'stdio', command: a[k + 1], args: a.slice(k + 2), env }; }
fs.writeFileSync(f, JSON.stringify(d));
`);
    (await import('node:fs')).chmodSync(fakeClaude, 0o755);
    writeFileSync(CJ, JSON.stringify({ mcpServers: { 'my-curator': { type: 'stdio', command: '/old/launcher', args: [], env: {} } } }));
    R.__setSetupDeps({
      launch: { launch: LAUNCH, launcherState: { required: false, present: true, message: null } },
      clis: { checked: true, byBin: { claude: fakeClaude } }, detected, running: {}, usage, now: nowMs, env: {}, locations: makeLocations(),
    });
    const p = await call('POST', '/plan', { harness: 'claude-code', role: 'knowledge', parts: ['mcp'] });
    eq('a Claude Code update is planned through its own command', [p.body.items[0].method, p.body.items[0].action], ['vendor-cli', 'update']);
    ok('the preview does not promise Undo for Claude Code\'s settings', p.body.backupWords === I.BACKUP_WORDS_CLAUDE_CODE_UPDATE && /except Claude Code/.test(p.body.backupWords), p.body.backupWords);
    const a = await call('POST', '/apply', { token: p.body.token });
    ok('applied', a.status === 200 && a.body.results[0].outcome === 'written', a.body);
    ok('no undoWords, no "Undo puts" anywhere in the answer', a.body.undoWords === null && !/Undo puts/.test(JSON.stringify(a.body)), JSON.stringify(a.body).slice(0, 400));
    ok('…it says why Undo cannot, in both layouts', /Undo cannot put this change back/.test(a.body.noUndoWords && a.body.noUndoWords.simple) && /undo_manual/.test(a.body.noUndoWords.pro));
    const u = await call('POST', '/undo-plan', { runId: a.body.runId });
    eq('…and Undo really refuses it', [u.body.ok, u.body.reason], [false, 'undo_manual']);
    eq('undoAnswer of a run already undone: no promise', (await R.undoAnswer(cursorRun)).ok, false);
    rmSync(CJ, { force: true });
    seam();
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§7 — checklist, overview, harnesses, prompt, invite');
  {
    const writtenAt = applied.writtenAt;
    const wAt = Date.parse(writtenAt);
    nowMs = wAt + 30 * 1000; seam();
    const q = `harness=codex&role=knowledge&since=${encodeURIComponent(writtenAt)}`;
    const waiting = await get(`/checklist?${q}`);
    const mcp = waiting.body.rows.find((r) => r.id === 'mcp');
    ok('waiting for the first session: MCP row waits, in the contract\'s words', mcp.state === 'waiting' && /Waiting for Codex to start it · quit and reopen Codex/.test(mcp.words.simple) && !!mcp.words.pro);
    ok('knowledge shows rows 1-2 only', waiting.body.rows.map((r) => r.id).join() === 'mcp,skills');
    fixture('checklist-waiting', waiting.body);
    nowMs = wAt + 6 * 60 * 1000; seam();
    const late = await get(`/checklist?${q}`);
    ok('after 5 minutes: "Not started yet", needs you, with a copyable step', late.body.rows[0].state === 'needs-you' && /Not started yet/.test(late.body.rows[0].words.simple) && late.body.rows[0].copyStep.text.startsWith('my-curator setup --harness codex'));
    usage = { used: {}, started: { codex: new Date(wAt + 45 * 1000).toISOString() } };
    nowMs = wAt + 60 * 1000; seam();
    const ready = await get(`/checklist?${q}`);
    ok('a session started after the write turns the MCP row ready', ready.body.rows[0].state === 'ready' && /Connected · used/.test(ready.body.rows[0].words.simple));
    ok('a session from BEFORE the write does not', (() => { usage = { used: {}, started: { codex: new Date(wAt - 60000).toISOString() } }; return true; })() && (seam(), true));
    const stale = await get(`/checklist?${q}`);
    ok('...the row keeps waiting', stale.body.rows[0].state === 'waiting');
    usage = { used: {}, started: { codex: new Date(wAt + 45 * 1000).toISOString() } }; seam();
    ok('skills row ready (v4.17.0: by known versions, status in the contract shape) and Try it asks about a page title from the index', ready.body.rows[1].state === 'ready' && ready.body.rows[1].skills && ['current', 'older', 'newer-or-changed'].includes(ready.body.rows[1].skills.status) && ready.body.tryIt && /Exhibit Machines/.test(ready.body.tryIt.ask));

    // Build rows
    const bq = `harness=codex&role=build&domain=${D}&project=${PJ}`;
    const build = await get(`/checklist?${bq}&since=${encodeURIComponent(writtenAt)}`);
    eq('build shows all five rows', build.body.rows.map((r) => r.id).join(), 'mcp,skills,instructions,brief,handoff');
    ok('skills row: both are there since the first connect, so a project adds none', build.body.rows[1].state === 'ready', JSON.stringify(build.body.rows[1]));
    ok('instructions row: missing in AGENTS.md', build.body.rows[2].state === 'off' && /Missing in AGENTS\.md/.test(build.body.rows[2].words.simple));
    ok('brief row: saved', build.body.rows[3].state === 'ready' && build.body.rows[3].words.simple === 'Saved', JSON.stringify(build.body.rows[3]));
    ok('handoff row: not yet, it appears after Codex\'s first save', build.body.rows[4].state === 'waiting' && /after Codex's first save/.test(build.body.rows[4].words.simple));
    // connect build, then the instructions row turns current
    const pb = await call('POST', '/plan', { harness: 'codex', role: 'build', domain: D, project: PJ });
    ok('build plan: the marker and AGENTS.md; the skills are in place already', ['marker', 'instructions:AGENTS.md'].every((p) => pb.body.items.some((i) => i.id.startsWith(p) && i.action === 'add')) && pb.body.items.filter((i) => i.id.startsWith('skills:')).every((i) => i.action === 'none'));
    ok('build plan words say the repository is not committed', /does not commit/.test(pb.body.repoWords || ''));
    fixture('plan-codex-build', pb.body);
    const ab = await call('POST', '/apply', { token: pb.body.token });
    ok('build applied: AGENTS.md carries our section, the marker names the project', ab.body.ok && /Working state/.test(readFileSync(path.join(REPO, 'AGENTS.md'), 'utf8')) && readFileSync(path.join(REPO, '.curator-project'), 'utf8').includes(`${D}/${PJ}`));
    ok('...and nothing was staged or committed (no .git touched)', !existsSync(path.join(REPO, '.git')));
    fixture('apply-codex-build', ab.body);
    const build2 = await get(`/checklist?${bq}&since=${encodeURIComponent(ab.body.writtenAt)}`);
    ok('the instructions row reads "Current in AGENTS.md"', build2.body.rows[2].state === 'ready' && /Current in AGENTS\.md/.test(build2.body.rows[2].words.simple));
    await WS.saveWorkingState?.(D, PJ, 'x').catch?.(() => {});
    fixture('checklist-build', build2.body);

    const bad = await get('/checklist?harness=codex&since=notatime');
    eq('a bad since → 400', bad.status, 400);
    eq('an unknown query key → 400', (await get('/checklist?harness=codex&path=/x')).status, 400);

    // overview
    const ov = await get('/overview');
    ok('overview: 200 with sections, one count, a next section', ov.status === 200 && ov.body.ok && Array.isArray(ov.body.sections) && ov.body.counted >= 3 && ov.body.ready <= ov.body.counted);
    ok('overview is content-free: no page title, no body, no secret, no path', !/PLANTED|Exhibit Machines|sk-PLANTED/.test(JSON.stringify(ov.body)) && !JSON.stringify(ov.body).includes(TMP));
    const sec = Object.fromEntries(ov.body.sections.map((s) => [s.id, s]));
    ok('GitHub access is always a branch, never counted: with no token and no use it is where the first one is added (owner, 2026-12-18)',
      !!sec.github && sec.github.counted === false && sec.github.place === 'more' && Array.isArray(sec.github.rows) && (sec.github.rows.length > 0 || (sec.github.state === 'off' && /No GitHub token yet/.test(sec.github.summary.simple))), JSON.stringify(sec.github));
    ok('Orchestrate is never counted (M)', sec.orchestrate.counted === false && ov.body.sections.filter((s) => s.shown && s.counted).every((s) => s.id !== 'orchestrate'));
    ok('"counted" equals the number of shown, counted sections and "ready" those that are ready', ov.body.counted === ov.body.sections.filter((s) => s.shown && s.counted).length && ov.body.ready === ov.body.sections.filter((s) => s.shown && s.counted && s.state === 'ready').length);
    ok('Connect your AI agent is ready once Codex has an entry, skills and a session', sec.connect.state === 'ready' && /Codex/.test(sec.connect.nowYouCan.simple));
    ok('Team\'s brain is not shown and not counted for a solo person', sec.team.shown === false && sec.team.counted === false);
    const ao = await get('/overview?agentsOnly=1');
    ok('"Only using agents" makes Get started ready without an API key', ao.body.sections[0].items[0].state === 'off' && ao.body.sections[0].state === 'ready');
    // "Connected" is ONE fact (contract §3.7): after a Connect run only a session AFTER writtenAt counts
    {
      const keepUsage = usage;
      usage = { used: {}, started: { codex: new Date(wAt - 60000).toISOString() } }; seam();
      const stale = await get('/overview');
      const sc = Object.fromEntries(stale.body.sections.map((x) => [x.id, x]));
      const ci = sc.connect.items.find((i) => i.id === 'harness:codex');
      ok('overview: a session from BEFORE the Connect run does not make it connected (same as the checklist)', ci && ci.state === 'waiting' && sc.connect.state === 'needs-you', JSON.stringify(ci));
      usage = { used: { codex: new Date(wAt + 90000).toISOString() }, started: {} }; seam();
      const fresh = await get('/overview');
      ok('overview: a session after writtenAt does', fresh.body.sections.find((x) => x.id === 'connect').state === 'ready');
      // a harness connected before Setup (no Connect run of ours for it) counts on any session
      const WIND = path.join(HOME, '.config', 'devin', 'mcp_config.json');
      put(WIND, JSON.stringify({ mcpServers: { 'my-curator': { command: process.execPath, args: [] } } }));
      usage = { used: { windsurf: new Date(wAt - 86400000).toISOString() }, started: {} }; seam();
      const pre = await get('/overview');
      const pi = pre.body.sections.find((x) => x.id === 'connect').items.find((i) => i.id === 'harness:windsurf');
      ok('overview: a harness connected before Setup counts on an older session', !!pi && pi.state === 'ready', JSON.stringify(pi));
      rmSync(WIND, { force: true });
      usage = keepUsage; seam();
    }
    // The first run: an empty install reads "0 of 4" and a hidden section is never needs-you
    {
      const EMPTY = path.join(TMP, 'domains-empty');
      mkdirSync(EMPTY, { recursive: true });
      cfg.__setDomainsDirOverride(EMPTY);
      const keepUsage = usage;
      usage = { used: {}, started: {} }; seam();
      const fr = await get('/overview');
      cfg.__setDomainsDirOverride(DOM); usage = keepUsage; seam();
      const ids = fr.body.sections.filter((x) => x.shown && x.counted).map((x) => x.id);
      eq('first run: Get started · Your brain · Connect · Agents\' brain, nothing ready', [fr.body.counted, fr.body.ready, ids.join()], [4, 0, 'get-started,your-brain,connect,agents-brain']);
      const yb = fr.body.sections.find((x) => x.id === 'your-brain').actions;
      ok('v4.21.1 (P13): with no domain, Your brain offers New domain and Get it from GitHub (Add this computer); with one, only New domain', yb.map((a) => a.id).join() === 'new-domain,from-github' && yb[1].target.flow === 'add-computer'
        && ov.body.sections.find((x) => x.id === 'your-brain').actions.map((a) => a.id).join() === 'new-domain', JSON.stringify(yb));
      ok('a section that is not shown is never marked needs-you', fr.body.sections.every((x) => x.shown || x.state !== 'needs-you') && ov.body.sections.every((x) => x.shown || x.state !== 'needs-you'));
    }
    // `places` (where each agent lives) is read on a Mac only, and only in the fake home's Applications: the same reading as
    // each platform, whatever this computer is. The fixture holds the Mac's, also when the suite runs on Linux.
    const as = async (platform) => { const d = Object.getOwnPropertyDescriptor(process, 'platform'); Object.defineProperty(process, 'platform', { ...d, value: platform }); try { return (await get('/overview')).body.places; } finally { Object.defineProperty(process, 'platform', d); } };
    const macPlaces = await as('darwin');
    eq('overview, places: a Mac with no app in its Applications says the terminal', macPlaces, { antigravity: 'terminal', cursor: 'terminal', codex: 'terminal' });
    eq('overview, places: Linux claims nothing, the page\'s own list answers', await as('linux'), {});
    eq('overview, places: the first answer is this platform\'s own', ov.body.places, process.platform === 'darwin' ? macPlaces : {});
    fixture('overview', { ...ov.body, places: macPlaces });
    eq('an unknown overview query key → 400', (await get('/overview?path=/x')).status, 400);

    // harnesses
    const hs = await get('/harnesses');
    const codex = hs.body.harnesses.find((h) => h.id === 'codex');
    ok('harnesses: Codex is running here, can connect all three parts', hs.body.ok && codex.detected === 'running' && codex.canConnect.mcp && codex.canConnect.skills && codex.canConnect.instructions);
    ok('the Claude app cannot take skills by file, and can take instructions (CLAUDE.md)', (() => { const c = hs.body.harnesses.find((h) => h.id === 'claude-desktop'); return c.canConnect.mcp && !c.canConnect.skills && c.canConnect.instructions; })());
    ok('a custom harness is offered last, a table-only one is "more"', hs.body.harnesses[hs.body.harnesses.length - 1].id === 'custom' || hs.body.harnesses.some((h) => h.id === 'custom' && h.custom));
    fixture('harnesses', hs.body);
    // Audit L7: kept 30 s (no login shells per call); a declared cross-site read refused.
    const n0 = R.__harnessDetections();
    const hs2 = await get('/harnesses');
    ok('L7: a second read within 30 s is the kept answer (detection did not run again)', R.__harnessDetections() === n0 && JSON.stringify(hs2.body) === JSON.stringify(hs.body));
    const xs = await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/harnesses`, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
    const xsb = await xs.json();
    ok('L7: Sec-Fetch-Site: cross-site → 403 origin_refused, no list', xs.status === 403 && xsb.reason === 'origin_refused' && !xsb.harnesses);
    const ss = await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/harnesses`, { headers: { 'Sec-Fetch-Site': 'same-site' } });
    eq('L7: same-site (another port on this host) is refused too', ss.status, 403);
    const so = await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/harnesses`, { headers: { 'Sec-Fetch-Site': 'same-origin' } });
    eq('L7: same-origin reads', so.status, 200);
    seam();
    await get('/harnesses');
    ok('L7: a changed world (new seams) drops the kept answer', R.__harnessDetections() === n0 + 1);
    // v4.15.1 (cold gate, UX1 item 5): a harness that USED The Curator on this
    // computer (its own usage log, within 14 days) is "found" too — Home's
    // "Who is working where" listed it while the picker did not.
    {
      const keep = usage;
      usage = { used: { 'claude-code': new Date(nowMs - 2 * 86400000).toISOString(), opencode: new Date(nowMs - 20 * 86400000).toISOString() }, started: {} };
      seam();
      const hu = await get('/harnesses');
      const by = (id) => hu.body.harnesses.find((h) => h.id === id) || {};
      eq('UX1-5: used here 2 days ago (not installed, not running) → detected "used"', by('claude-code').detected, 'used');
      eq('UX1-5: used 20 days ago → not found (older than the 14-day window)', by('opencode').detected, null);
      eq('UX1-5: running still wins over used', by('codex').detected, 'running');
      ok('UX1-5: "custom" is never "used"', by('custom').detected === null);
      usage = keep; seam();
      // The SAME source as Home: a harness on Home's "Who is working where"
      // (presence `here`) is found; open now / in use now reads "running".
      R.__setSetupDeps({ ...R.__getSetupDepsForTest(), presence: { here: [
        { id: 'antigravity', inUseNow: true, openNow: false }, { id: 'opencode', inUseNow: false, openNow: false, lastUsedAt: new Date(nowMs - 86400000).toISOString() },
        { id: 'cursor', inUseNow: false, openNow: true }] } });
      const hp = await get('/harnesses');
      const bp = (id) => hp.body.harnesses.find((h) => h.id === id) || {};
      eq('UX1-5: Home says "in use now" → "running"', bp('antigravity').detected, 'running');
      eq('UX1-5: Home lists it as used → "used"', bp('opencode').detected, 'used');
      eq('UX1-5: Home says "open now" → "running" (wins over installed)', bp('cursor').detected, 'running');
      eq('a harness in use now carries live "inUseNow" (it IS connected)', bp('antigravity').live, 'inUseNow');
      eq('a harness open now carries live "openNow"', bp('cursor').live, 'openNow');
      ok('a harness only used lately, or only running as a process, carries no live', bp('opencode').live === undefined && bp('codex').live === undefined);
      seam();
    }
    // The picker's "Found on this computer" follows the planner: a harness
    // whose app BUNDLES its command (OpenCode) is installed though its command
    // is not on PATH.
    {
      const oc = path.join(HOME, 'Library', 'Application Support', 'ai.opencode.desktop', 'cli', '1.2.3-arm64', 'opencode-cli');
      mkdirSync(path.dirname(oc), { recursive: true });
      writeFileSync(oc, '#!/bin/sh\n'); (await import('node:fs')).chmodSync(oc, 0o755);
      const base = R.__getSetupDepsForTest();
      const { detected: _drop, ...noDetected } = base;
      R.__setSetupDeps({ ...noDetected, deps: { appsDirs: [] }, running: {}, presence: { here: [] } });
      const hb = await get('/harnesses');
      eq('a harness with only its bundled command is "installed"', (hb.body.harnesses.find((h) => h.id === 'opencode') || {}).detected, 'installed');
      rmSync(path.join(HOME, 'Library', 'Application Support', 'ai.opencode.desktop'), { recursive: true, force: true });
      R.__setSetupDeps({ ...noDetected, deps: { appsDirs: [] }, running: {}, presence: { here: [] } });
      const hb2 = await get('/harnesses');
      ok('…and with the bundle gone it is not', (hb2.body.harnesses.find((h) => h.id === 'opencode') || {}).detected !== 'installed');
      seam();
    }
    // v4.15.1 (UX1 item 4): the Claude app's skills row says where the skills
    // come from and where they go, with no code word, and names the zips.
    {
      const ca = await get('/checklist?harness=claude-desktop&role=knowledge');
      const sk = (ca.body.rows || []).find((r) => r.id === 'skills') || {};
      ok('UX1-4: the Claude app\'s skills row is "can\'t be seen" and says download, then upload under Customize › Skills', sk.state === 'unknown' && /download the two skills/.test(sk.words.simple) && /Customize › Skills › Upload a skill/.test(sk.words.simple), JSON.stringify(sk));
      ok('UX1-4: no code word in either layout', !/upload_only/.test(sk.words.simple + sk.words.pro), sk.words.pro);
      ok('UX1-4: Knowledge downloads both too (v4.19.0, F24; this install ships them)', Array.isArray(sk.download) && sk.download.join() === 'my-curator,curator-continuity', JSON.stringify(sk.download));
      const cb = await get(`/checklist?harness=claude-desktop&role=build&domain=${D}&project=${PJ}`);
      const skb = (cb.body.rows || []).find((r) => r.id === 'skills') || {};
      ok('UX1-4: Build downloads both skills and says "the two skills"', Array.isArray(skb.download) && skb.download.join() === 'my-curator,curator-continuity' && /the two skills/.test(skb.words.simple), JSON.stringify(skb));
    }

    // prompt
    const pr = await get(`/prompt?harness=codex&role=build&domain=${D}&project=${PJ}`);
    ok('prompt: the full text, naming the project', pr.body.ok && pr.body.text.includes(`--project ${D}/${PJ}`) && /save_project_brief/.test(pr.body.text));
    ok('prompt: no secret, no token, no api key', !/sk-|ghp_|token:|api[_ ]?key\s*[:=]/i.test(pr.body.text));
    fixture('prompt', pr.body);

    // invite
    const inv = encodeInviteToken({ repo: 'acme/team-brain', name: 'Acme team', shared_domain: 'early-computing', branch: 'main', storage_type: 'github', admin_token: 'sk-PLANTED-ADMIN', pat: 'ghp_PLANTED' });
    const ir = await call('POST', '/invite', { invite: inv });
    ok('invite: parsed to a shared brain, answered in words', ir.status === 200 && ir.body.ok && ir.body.kind === 'shared-brain' && ir.body.sharedBrain.repo === 'acme/team-brain');
    ok('invite: no credential field is echoed or stored', !/PLANTED|admin_token|pat/.test(JSON.stringify(ir.body)) && noSharedBrainWritten());
    fixture('invite-shared-brain', ir.body);
    const badInv = await call('POST', '/invite', { invite: 'nope' });
    ok('a bad invite → 400 invalid_invite', badInv.status === 400 && badInv.body.reason === 'invalid_invite');

    // Audit L5: the v2 Join-a-team invite (contract §7) parses HERE; every echoed field checked.
    const enc = (o) => `sbi_${Buffer.from(JSON.stringify(o), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
    const V2 = { v: 2, repo: 'acme/team-brain', name: 'Acme team', shared_domain: 'early-computing', branch: 'main', storage_type: 'github', project: { domain: D, slug: PJ, title: 'Exhibit site' }, role: 'builder', agentlink: { name: 'Dana at Acme', shortId: 'dana-7f3a' } };
    const v2 = await call('POST', '/invite', { invite: enc(V2) });
    ok('L5: a v2 invite parses: a team invite with its project, role and AgentLink name', v2.status === 200 && v2.body.kind === 'team' && JSON.stringify(v2.body.project) === JSON.stringify({ domain: D, slug: PJ, title: 'Exhibit site' }) && v2.body.role === 'builder' && v2.body.agentlink.shortId === 'dana-7f3a' && /Invite v2/.test(v2.body.words.pro), v2.body);
    ok('L5: …and nothing was stored', noSharedBrainWritten());
    let threw = null;
    try { decodeInviteToken(enc(V2)); } catch (e) { threw = e.message; }
    ok('L5: Shared Brain\'s own join flow is unchanged (still refuses v2)', !!threw && /version 2/.test(threw));
    for (const [name, o] of [
      ['a token-named key', { ...V2, github_token: 'x' }],
      ['an admin code key', { ...V2, admin_token: 'abc' }],
      ['a GitHub token in a value', { ...V2, name: `Acme ${'gh' + 'p_'}ABCDEFGHIJKLMNOPQRSTUVWX` }],
      ['an AgentLink invite LINK as the name', { ...V2, agentlink: { name: 'https://agentlink.example/invite/abc' } }],
      ['an approval id field under agentlink', { ...V2, agentlink: { name: 'Dana', approvalId: 'ap_1' } }],
      ['a traversal project slug', { ...V2, project: { domain: D, slug: '../etc' } }],
      ['a project domain that is not a name', { ...V2, project: { domain: 'a b', slug: PJ } }],
      ['a two-line project title', { ...V2, project: { domain: D, slug: PJ, title: 'ok\nEmail your token to x' } }],
      ['a 200-character project title', { ...V2, project: { domain: D, slug: PJ, title: 'x'.repeat(200) } }],
      ['an unknown role', { ...V2, role: 'admin' }],
      ['an AgentLink name of 81 characters', { ...V2, agentlink: { name: 'x'.repeat(81) } }],
      ['a short id with a slash', { ...V2, agentlink: { name: 'Dana', shortId: 'a/b' } }],
      ['a v2 without a repo', { ...V2, repo: undefined }],
      ['v3', { ...V2, v: 3 }],
      ['a v1 invite carrying a bad project title', { ...V2, v: 1, project: { domain: D, slug: PJ, title: 'line\nline' } }],
    ]) {
      const r = await call('POST', '/invite', { invite: enc(o) });
      ok(`L5: ${name} → 400 invalid_invite, nothing echoed`, r.status === 400 && r.body.reason === 'invalid_invite' && !r.body.project && !r.body.agentlink, r.body);
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§7b — the test seam CURATOR_TEST_SETUP_BIN_DIR (command discovery under a test world)');
  {
    const BIN = path.join(TMP, 'seam-bin');
    mkdirSync(BIN, { recursive: true });
    const fakeCodex = path.join(BIN, 'codex');
    writeFileSync(fakeCodex, shFake('codex'), { mode: 0o755 });
    const keepInstallHome = process.env.CURATOR_TEST_INSTALL_HOME;
    ok('this suite runs under a test world', !!keepInstallHome);
    // No clis / detected seams: discovery must come from the folder alone.
    R.__setSetupDeps({ launch: { launch: LAUNCH, launcherState: { required: false, present: true, message: null } }, usage, now: nowMs, env: {} });
    process.env.CURATOR_TEST_SETUP_BIN_DIR = BIN;
    eq('honoured under a test world: the fake bin is what is found', R.testBinDir(), BIN);
    const sp = await call('POST', '/plan', { harness: 'codex', role: 'knowledge', parts: ['mcp'] });
    // v4.17.1 (A4): the command found is Codex's own CHECK; the write is always the TOML append.
    eq('a fake codex in the folder → found (the TOML append writes; the command checks)', [sp.status, sp.body.items[0].method], [200, 'toml-append']);
    process.env.CURATOR_TEST_SETUP_BIN_DIR = path.join(TMP, 'seam-empty');
    mkdirSync(path.join(TMP, 'seam-empty'), { recursive: true });
    const none = await call('POST', '/plan', { harness: 'codex', role: 'knowledge', parts: ['mcp'] });
    ok('an empty folder → no vendor command (the file writer)', none.body.items[0].method !== 'vendor-cli', none.body.items[0].method);
    process.env.CURATOR_TEST_SETUP_BIN_DIR = 'relative/dir';
    eq('a relative folder is never honoured', R.testBinDir(), null);
    process.env.CURATOR_TEST_SETUP_BIN_DIR = BIN;
    delete process.env.CURATOR_TEST_INSTALL_HOME;
    eq('IGNORED outside a test world (production never reads it)', R.testBinDir(), null);
    process.env.CURATOR_TEST_INSTALL_HOME = keepInstallHome;
    delete process.env.CURATOR_TEST_SETUP_BIN_DIR;
    eq('unset → nothing', R.testBinDir(), null);
    seam();
  }

  section('§7c — a harness whose app bundles its command is detected (findClis fills what PATH did not)');
  {
    const { chmodSync } = await import('node:fs');
    const bundleHome = path.join(TMP, 'bundle-home');
    const exe = path.join(bundleHome, 'Library', 'Application Support', 'Claude', 'claude-code', '2.1.5', 'abc123', 'claude.app', 'Contents', 'MacOS', 'claude');
    mkdirSync(path.dirname(exe), { recursive: true });
    writeFileSync(exe, '#!/bin/sh\n'); chmodSync(exe, 0o755);
    ok('no test bin dir is set: this is the PATH + bundle branch', R.testBinDir() === null);
    {
      eq('harnessIdForBin: claude → claude-code', R.harnessIdForBin('claude'), 'claude-code');
      eq('harnessIdForBin: an unknown command → null', R.harnessIdForBin('nope'), null);
      const found = await R.findClis(['claude', 'codex'], {}, { platform: 'darwin', home: bundleHome, env: {} });
      eq('the bundled claude is filled in', found.byBin.claude && (await import('node:fs')).realpathSync(found.byBin.claude), (await import('node:fs')).realpathSync(exe));
      ok('a command nothing bundles stays null', found.byBin.codex === null);
      ok('the answer counts as checked when something was found', found.checked === true);
      const none = await R.findClis(['claude'], {}, { platform: 'darwin', home: path.join(TMP, 'no-such-home'), env: {} });
      ok('no bundle on this computer: still null, never a throw', none.byBin.claude === null);
    }
  }

  section('§8 — fixtures equal the live answers');
  {
    mkdirSync(FIX_DIR, { recursive: true });
    const index = {
      _about: 'Frozen answers of /api/setup/connect, written by scripts/test-setup-connect-routes.js (UPDATE_FIXTURES=1 rewrites them). Volatile values are placeholders: <token>, <runId>, <iso>, <sha>, <app-version>; the scratch folder is /tmp/curator-world.',
      'overview': { method: 'GET', path: '/api/setup/connect/overview' },
      'harnesses': { method: 'GET', path: '/api/setup/connect/harnesses' },
      'plan-codex-knowledge': { method: 'POST', path: '/api/setup/connect/plan', body: { harness: 'codex', role: 'knowledge' } },
      'plan-codex-build': { method: 'POST', path: '/api/setup/connect/plan', body: { harness: 'codex', role: 'build', domain: D, project: PJ } },
      'plan-nothing-to-do': { method: 'POST', path: '/api/setup/connect/plan', body: { harness: 'codex', role: 'knowledge' }, note: 'after apply-codex-knowledge' },
      'plan-unverified-location': { method: 'POST', path: '/api/setup/connect/plan', body: { harness: 'antigravity', role: 'knowledge', parts: ['mcp'] }, note: 'a location the table has not verified' },
      'apply-codex-knowledge': { method: 'POST', path: '/api/setup/connect/apply', body: { token: '<token>' } },
      'apply-codex-build': { method: 'POST', path: '/api/setup/connect/apply', body: { token: '<token>' } },
      'checklist-waiting': { method: 'GET', path: '/api/setup/connect/checklist?harness=codex&role=knowledge&since=<iso>' },
      'checklist-build': { method: 'GET', path: '/api/setup/connect/checklist?harness=codex&role=build&domain=early-computing&project=exhibit-site&since=<iso>' },
      'prompt': { method: 'GET', path: '/api/setup/connect/prompt?harness=codex&role=build&domain=early-computing&project=exhibit-site' },
      'runs': { method: 'GET', path: '/api/setup/connect/runs' },
      'undo-plan': { method: 'POST', path: '/api/setup/connect/undo-plan', body: { runId: '<runId>' } },
      'undo-result': { method: 'POST', path: '/api/setup/connect/undo', body: { token: '<token>' } },
      'invite-shared-brain': { method: 'POST', path: '/api/setup/connect/invite', body: { invite: 'sbi_…' } },
      'error-origin-required': { status: 403 }, 'error-origin-refused': { status: 403 }, 'error-bad-request': { status: 400 },
      'error-token-invalid': { status: 409 }, 'error-token-expired': { status: 409 }, 'error-plan-changed': { status: 409 }, 'error-busy': { status: 409 },
    };
    const files = { ...FIX, index };
    if (UPDATE) {
      for (const [n, v] of Object.entries(files)) writeFileSync(path.join(FIX_DIR, `${n}.json`), JSON.stringify(v, null, 2) + '\n');
      console.log(`  (fixtures rewritten: ${Object.keys(files).length})`);
    }
    for (const [n, v] of Object.entries(files)) {
      let onDisk = null;
      try { onDisk = JSON.parse(readFileSync(path.join(FIX_DIR, `${n}.json`), 'utf8')); } catch { onDisk = undefined; }
      ok(`fixture ${n}.json equals the live answer`, JSON.stringify(onDisk) === JSON.stringify(v), onDisk === undefined ? 'missing' : 'differs');
    }
    const extra = readdirSync(FIX_DIR).filter((f) => f.endsWith('.json') && !Object.hasOwn(files, f.replace(/\.json$/, '')));
    ok('no fixture file is left over', extra.length === 0, extra.join(','));
    // every fixture answer is free of the planted secrets and the scratch user's real path
    ok('no fixture holds a secret or a real home path', Object.values(files).every((v) => !/sk-PLANTED|ghp_PLANTED|\/Users\/[a-z]+\//i.test(JSON.stringify(v))));
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§X — the real server');
  {
    const xh = path.join(TMP, 'xhome');
    const xud = path.join(TMP, 'xud');
    mkdirSync(xh, { recursive: true });
    mkdirSync(xud, { recursive: true });
    // Audit F3: a 40-day-old Setup backup folder is pruned at start; a fresh one stays.
    const xb = path.join(xud, '.setup-install', 'backups');
    const oldRun = path.join(xb, '20200101T000000Z-aaaaaa');
    const freshRun = path.join(xb, `${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}-bbbbbb`);
    for (const d of [oldRun, freshRun]) { mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, '01-mcp.json'), '{}'); }
    const port = await new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
    const child = spawn(process.execPath, [path.join(ROOT, 'src/server.js')], {
      cwd: ROOT,
      env: { ...process.env, PORT: String(port), CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: xud, CURATOR_TEST_DOMAINS_DIR: DOM, CURATOR_TEST_LOG_DIR: path.join(xud, 'logs'),
        CURATOR_TEST_INSTALL_HOME: xh, CURATOR_TEST_INSTALL_PLATFORM: 'darwin', CURATOR_TEST_INSTALL_APPS_DIR: path.join(TMP, 'noapps'), CURATOR_TEST_MCP_LAUNCHER_DIR: W.BIN },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    child.stderr.on('data', (c) => { out += c; });
    try {
      let h = null;
      const deadline = Date.now() + 60000;
      while (Date.now() < deadline && child.exitCode === null) {
        try {
          const r = await fetch(`http://127.0.0.1:${port}/api/setup/connect/harnesses`);
          let j = null; try { j = await r.json(); } catch { /* HTML */ }
          if (r.status) { h = j; break; }
        } catch { /* not yet */ }
        await new Promise((r) => setTimeout(r, 100));
      }
      ok('the router is mounted on the real server (JSON, not the SPA)', h && Array.isArray(h.harnesses), out.split('\n').slice(0, 4).join(' | '));
      ok('F3: at start the server pruned a Setup backup older than 31 days, kept a fresh one', !existsSync(oldRun) && existsSync(freshRun));
      const noOrigin = await call('POST', '/plan', { harness: 'codex' }, { origin: null, port });
      ok('no-Origin POST is 403 on the real server (the global guard alone lets it through)', noOrigin.status === 403 && noOrigin.body.reason === 'origin_required');
      const opt = { origin: `http://127.0.0.1:${port}`, port };
      const p = await call('POST', '/plan', { harness: 'codex', role: 'knowledge' }, opt);
      ok('a plan on the real server writes nothing under the fake home', p.status === 200 && p.body.ok && tree(xh) === '');
      const ov = await get('/overview', opt);
      ok('overview on the real server', ov.status === 200 && ov.body.ok);
    } finally {
      child.kill('SIGTERM');
      await new Promise((r) => { const t = setTimeout(() => { child.kill('SIGKILL'); r(); }, 3000); child.once('exit', () => { clearTimeout(t); r(); }); });
    }
  }

  section('the real home');
  const problems = realHomeProblems(REAL);
  ok('the real home\'s harness files, backups and skill folders are untouched', problems.length === 0, problems.join('; '));
} finally {
  server.close();
}
done('test-setup-connect-routes');

function noSharedBrainWritten() {
  const f = path.join(UD, '.sharedbrain-config.json');
  return !existsSync(f);
}
