// scripts/test-helpers/idle-server.mjs — one isolated server that can be asked what it costs.
// Used by scripts/resource-gate.mjs (the release gate) and scripts/test-resource-budget.js
// (the short offline check).
//
//   buildIdleWorld(base, { pages }) → real-world.mjs's computer (12 project folders, the owner's
//        harness settings, scrubbed) + Backup connected to a bare repository in the same folder.
//   startMeasured(world, { background, slow, heldClock }) → the server with write-counter.mjs and
//        resource-probe.mjs preloaded: { origin, sample(), stop(), get(), log() }
//   openHome(server, projects) / homePolls / setupPolls — the REQUESTS the page makes, taken from
//        src/public/next (app.js boot, views/home.js readHome, views/setup/wire.js readOverviewOnce).
//        There is no browser: what the page itself costs is not in any figure here.
//   delta(a, b) → what happened between two samples.
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as RW from './real-world.mjs';
import { createLiveMarks } from '../../src/public/next/shared/live-marks.js';

const FX = path.join(RW.REPO, 'scripts', 'fixtures');

export async function buildIdleWorld(base, { pages = 40, beforeCommit = null } = {}) {
  const world = await RW.buildRealWorld(base, { pagesPerDomain: pages });
  // resource-gate.mjs --state long: more knowledge, written before Backup's first commit so it starts in step.
  if (beforeCommit) await beforeCommit(world);
  const gitDir = path.join(base, 'knowledge-git');
  const remote = path.join(base, 'knowledge-remote.git');
  RW.git(['init', '-q', '--bare', '-b', 'main', remote]);
  mkdirSync(gitDir, { recursive: true });
  const g = (...a) => RW.git(['--git-dir', gitDir, '--work-tree', world.domains, ...a], { cwd: world.domains });
  g('init', '-q', '-b', 'main');
  for (const [k, v] of [['user.email', 'thecurator@local'], ['user.name', 'The Curator'], ['commit.gpgsign', 'false'], ['curator.workTree', world.domains]]) g('config', k, v);
  g('remote', 'add', 'origin', remote);
  g('add', '-A'); g('commit', '-q', '-m', 'one'); g('push', '-q', 'origin', 'main'); g('fetch', '-q', 'origin');
  writeFileSync(path.join(world.userData, '.sync-config.json'), JSON.stringify({ repoUrl: 'https://github.com/example/no-such-brain.git', token: '', gitDir }) + '\n', { mode: 0o600 });
  return world;
}

/** A command that makes this computer slow for the server: background priority on the efficiency cores (macOS), the lowest priority elsewhere on POSIX. null where there is none (Windows). */
export function slowPrefix(platform = process.platform) {
  if (platform === 'darwin' && existsSync('/usr/sbin/taskpolicy')) return ['/usr/sbin/taskpolicy', '-b'];
  if (platform === 'linux') {
    try { execFileSync('taskset', ['--version'], { stdio: 'ignore' }); return ['nice', '-n', '19', 'taskset', '-c', '0']; } catch { return ['nice', '-n', '19']; }
  }
  return null;
}

export async function startMeasured(world, { background = false, slow = false, extraEnv = {}, heldClock = false } = {}) {
  const env = {
    CURATOR_WRITE_COUNTER_OUT: path.join(world.base, 'writes.json'), CURATOR_WRITE_COUNTER_MS: String(24 * 3600 * 1000),
    // The background jobs a real install runs are off in a test world; the release gate turns them on.
    ...(background ? { CURATOR_NO_BG_HEALTH: '', CURATOR_BG_HEALTH: '1', CURATOR_BG_CONSTELLATION: '1', CURATOR_LANE_TIMER: '1' } : {}),
    ...extraEnv,
  };
  const t0 = Date.now();
  const server = await RW.startRealServer(world, {
    preload: [pathToFileURL(path.join(FX, 'write-counter.mjs')).href, pathToFileURL(path.join(FX, 'resource-probe.mjs')).href,
      ...(heldClock ? [pathToFileURL(path.join(FX, 'memo-clock.mjs')).href] : [])],
    extraEnv: env, ipc: true, prefix: slow ? slowPrefix() || [] : [],
  });
  const startMs = Date.now() - t0;
  let n = 0;
  // `extra`: { gc: true } forces a garbage collection first (resource-probe.mjs).
  const sample = (extra = {}) => new Promise((resolve, reject) => {
    const id = ++n;
    const t = setTimeout(() => { server.child.off('message', on); reject(new Error('the server did not answer a sample within 20 s')); }, 20_000);
    const on = (m) => { if (m && m.sample === id) { clearTimeout(t); server.child.off('message', on); resolve(m); } };
    server.child.on('message', on);
    server.child.send({ sample: id, ...extra });
  });
  /** `heldClock` only: hold, move or release the clock of the kept git readings (fixtures/memo-clock.mjs). */
  const clock = (move) => new Promise((resolve, reject) => {
    const id = ++n;
    const t = setTimeout(() => { server.child.off('message', on); reject(new Error('the server did not answer the clock within 20 s')); }, 20_000);
    const on = (m) => { if (m && m.clock === id) { clearTimeout(t); server.child.off('message', on); resolve(); } };
    server.child.on('message', on);
    server.child.send({ clock: id, ...move });
  });
  /** One request as the page makes it. Records what a browser could have stored on disk. */
  const seen = [];
  const get = async (url, { method = 'GET', body } = {}) => {
    const r = await fetch(server.origin + url, {
      method, headers: { Origin: server.origin, 'Sec-Fetch-Site': 'same-origin', ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await r.text();
    const cc = r.headers.get('cache-control') || '';
    seen.push({ url, status: r.status, bytes: text.length, storable: method === 'GET' && !/no-store/.test(cc) });
    try { return JSON.parse(text); } catch { return null; }
  };
  return { ...server, startMs, sample, clock, get, seen, background };
}

const HOME_READS = ['/api/domains/stats', '/api/sharedbrain/list', '/api/memory', '/api/sync/status', '/api/config', '/api/presence',
  '/api/health/background', '/api/computers', '/api/memory/projects/needs-summary', '/api/needs', '/api/needs/snooze', '/api/models/needs'];
const BOOT_READS = ['/api/config/ui-detail', '/api/config/ui-state', '/api/config/setup-dock', '/api/ingest-queue/active', '/api/sync/status', '/api/sync/remote-status',
  '/api/config/instances', '/api/config/model-retirement', '/api/config/settings-files', '/api/setup/instructions-all/team-left'];

export async function readOverview(s) {
  await s.get('/api/setup/connect/overview');
  await s.get('/api/setup/instructions-all/plan', { method: 'POST', body: {} });
}
/** `own`: what only Default Home shows (home.js readDefaultPart), read when the page opens and after a change. */
export async function readHome(s, { own = false } = {}) {
  const e = encodeURIComponent;
  const talks = own ? await s.get('/api/chat?limit=2') : null;
  await Promise.all(((talks && talks.conversations) || []).map((c) => s.get('/api/chat/' + e(c.domain) + '/' + e(c.id))));
  const [stats, , memory] = await Promise.all(HOME_READS.map((u) => s.get(u)));
  const list = ((memory && memory.projects) || []).slice().sort((a, b) => String(b.lastWriteAt || '').localeCompare(String(a.lastWriteAt || ''))).slice(0, 12);
  await Promise.all(list.map((p) => s.get('/api/setup/projects/' + e(p.domain) + '/' + e(p.project) + '/last')));
  if (!own) return;
  await s.get('/api/config/api-keys');
  if (list[0]) await s.get('/api/memory/' + e(list[0].domain) + '/' + e(list[0].project) + '/tasks');
  const fed = ((stats && stats.domains) || []).filter((d) => d.lastIngestDate).sort((a, b) => String(b.lastIngestDate).localeCompare(String(a.lastIngestDate)));
  if (fed[0]) await s.get('/api/ingest/recent?domain=' + e(fed[0].slug));
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The requests of one page load that lands on Home, until the needs check is done (asked again every `pollMs`, as Home does). */
export async function openHome(s, { pollMs = 4000, maxPolls = 15 } = {}) {
  await Promise.all([Promise.all(BOOT_READS.map((u) => s.get(u))), readOverview(s), readHome(s, { own: true })]);
  for (let i = 0; i < maxPolls; i++) {
    const j = await s.get('/api/memory/projects/needs-summary');
    if (!j || j.computing !== true) break;
    await wait(pollMs);
  }
  await readHome(s);
}

/** The timers of an open, visible window: [every ms, what it asks]. */
/** Read from the view itself, so the gate asks as often as the app does. */
const PRESENCE_EVERY_MS = Number(/export const PRESENCE_EVERY_MS = ([0-9_]+);/.exec(readFileSync(path.join(RW.REPO, 'src/public/next/views/home.js'), 'utf8'))[1].replace(/_/g, ''));
/** Pro's Home and project only (shared/live-marks.js); the gate counts the dearer of the two levels. */
const LOOK_MS = Number(/export const LOOK_MS = ([0-9_]+);/.exec(readFileSync(path.join(RW.REPO, 'src/public/next/shared/live-marks.js'), 'utf8'))[1].replace(/_/g, ''));
export const HOME_POLLS = [
  [LOOK_MS, (s) => s.get('/api/presence/marks')],
  [PRESENCE_EVERY_MS, (s) => s.get('/api/presence')],
  [60_000, (s) => s.get('/api/sync/status')],                 // app.js SYNC_BADGE_REFRESH_MS
  [600_000, (s) => s.get('/api/sync/remote-status')],         // app.js SYNC_REMOTE_REFRESH_MS
];
export const SETUP_POLLS = [...HOME_POLLS, [60_000, readOverview]];   // setup/model.js OVERVIEW_POLL_SLOW_MS: nothing changes while idle

/** v4.24.0: PRO'S THREE LIVE PAGES SIDE BY SIDE, BESIDE AN AGENT THAT ASKS EVERY 3 s. The page's own look (shared/live-marks.js)
 *  decides when they read; each follower asks what its page asks: Home (views/home.js rereadPresence), a project (views/memory.js
 *  prjLookAgain), All projects (views/projects/all/wire.js). → { stop(), told, newAgent() → ms until the pages had read it } */
export async function openWorkBeside(s, world, { everyMs = 3000 } = {}) {
  const list = ((await s.get('/api/memory')) || {}).projects || [];
  const p = list[0]; const q = list[1] || p;
  if (!p) throw new Error('no project in the test world');
  const log = path.join(world.userData, '.mcp-usage.jsonl');
  const line = (o) => appendFileSync(log, JSON.stringify({ ts: new Date().toISOString(), ...o }) + '\n');
  const call = (sid, x) => line({ tool: 'search_wiki', domain: x.domain, ok: true, refused: false, ms: 12, sid, project: x.project });
  line({ ev: 'session', sid: 'a1a1a1a1a1a1', client: 'claude-code' });
  const told = { asks: 0, writes: 0 }; const waits = [];
  const e = encodeURIComponent;
  const marks = createLiveMarks({ read: () => s.get('/api/presence/marks'), hidden: () => false, now: () => Date.now(), error: () => {}, setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: (t) => clearTimeout(t) });
  const off = marks.follow(async (c) => {
    if (c.asks) told.asks++; if (c.writes) told.writes++;
    const jobs = [];
    if (c.asks || c.writes) jobs.push(s.get('/api/presence'), s.get('/api/all-projects'));
    if (c.writes) jobs.push(s.get('/api/memory'), s.get('/api/memory/' + e(p.domain) + '/' + e(p.project) + '/tasks'));
    if (c.asks) jobs.push(s.get('/api/setup/projects/' + e(p.domain) + '/' + e(p.project)));
    await Promise.all(jobs);
    if (c.asks) waits.splice(0).forEach((f) => f());
  });
  const t = setInterval(() => call('a1a1a1a1a1a1', p), everyMs);
  return {
    told,
    newAgent: () => new Promise((resolve) => { const t0 = Date.now(); line({ ev: 'session', sid: 'b2b2b2b2b2b2', client: 'codex-mcp-client' }); call('b2b2b2b2b2b2', q); waits.push(() => resolve(Date.now() - t0)); }),
    stop() { clearInterval(t); off(); },
  };
}

/** v4.26.0: three agents in the cloud and what is left of two plans, reported by a leading agent through the real MCP (resource-gate.mjs --crew). */
export async function reportCrew(world, { domain, project }) {
  const child = spawn(process.execPath, [path.join(RW.REPO, 'mcp', 'server.js'), '--domains-path', world.domains], { cwd: RW.REPO, env: { PATH: process.env.PATH, ...RW.serverEnv(world) }, stdio: ['pipe', 'pipe', 'ignore'] });
  let left = ''; const waits = new Map();
  child.stdout.on('data', (d) => { left += d; for (let i; (i = left.indexOf('\n')) >= 0;) { const line = left.slice(0, i); left = left.slice(i + 1); try { const m = JSON.parse(line); const f = waits.get(m.id); if (f) f(m); } catch { /* not an answer */ } } });
  const ask = (id, method, params) => new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error('the MCP did not answer ' + method)), 30_000); waits.set(id, (m) => { clearTimeout(t); resolve(m); }); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  try {
    await ask(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-code', version: '1' } });
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const m = await ask(2, 'tools/call', { name: 'save_working_state', arguments: { domain, project, scope: 'claude-code', harness: 'claude-code', headline: '',
      workers: ['a', 'b', 'c'].map((x, i) => ({ id: 'w-' + x, state: 'started', harness: i ? 'antigravity' : 'claude-code', where: 'cloud' })),
      plans: [{ harness: 'claude-code', week_left: 28 }, { harness: 'antigravity', five_hour_left: 58, week_left: 84 }] } });
    const r = JSON.parse(m.result.content[0].text);
    if (!r.ok) throw new Error('the crew was not taken: ' + JSON.stringify(r).slice(0, 300));
  } finally { child.kill(); }
}

/** This computer's fast lane switch, as Settings would set it (read at every tick). */
export function setLane(world, on) {
  const file = path.join(world.userData, '.curator-config.json');
  const cfg = JSON.parse(readFileSync(file, 'utf8'));
  if (on) cfg.laneOn = true; else delete cfg.laneOn;
  writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
}

/** Files and bytes under a folder (links not followed). */
export function folderSize(dir) {
  const out = { files: 0, bytes: 0 };
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else { out.files += 1; try { out.bytes += lstatSync(p).size; } catch { /* gone */ } }
    }
  };
  try { walk(dir); } catch { /* not there */ }
  return out;
}

const sum = (rows, f) => (rows || []).reduce((n, r) => n + f(r), 0);
export function delta(a, b) {
  const diff = (x, y) => {
    const m = new Map(x);
    return y.map(([k, n]) => [k, n - (m.get(k) || 0)]).filter(([, n]) => n > 0).sort((p, q) => q[1] - p[1]);
  };
  const wk = (r) => r.path + ' <- ' + r.site;
  const before = new Map((a.writes || []).map((r) => [wk(r), r.bytes]));
  const writes = (b.writes || []).map((r) => ({ path: path.basename(r.path), site: r.site, bytes: r.bytes - (before.get(wk(r)) || 0) })).filter((r) => r.bytes > 0).sort((x, y) => y.bytes - x.bytes);
  const children = diff(a.children, b.children);
  return {
    ms: b.at - a.at, listings: (b.listings || 0) - (a.listings || 0), cpuMs: b.cpuMs - a.cpuMs, rss: b.rss, rssGrowth: b.rss - a.rss,
    read: (b.read || 0) - (a.read || 0), bytes: sum(writes, (r) => r.bytes), writes,
    git: sum(children.filter(([k]) => k.startsWith('git')), ([, n]) => n), otherChildren: children.filter(([k]) => !k.startsWith('git')),
    children, where: diff(a.where, b.where), workers: diff(a.workers || [], b.workers || []),
  };
}
export { RW };
