#!/usr/bin/env node
/**
 * test-workers-presence.js — OFFLINE suite guarding W5 (v4.26.0):
 *   `workers`, `plans`, and `room` in GET /api/presence and src/brain/glance.js,
 *   plus `src/brain/room.js` (this computer's load & availableMemory reading).
 *
 *   §1  src/brain/room.js: hygiene, loadavg/cpus/totalmem/availableMemory,
 *       missing availableMemory (load only), 0 loadavg never "Room",
 *       Windows two-sample os.cpus() >= 5 s apart
 *   §2  Byte-identical without workers.json (and with damaged / newer v>1 files)
 *       on both GET /api/presence and GET /api/glance
 *   §3  Real routes GET /api/presence and GET /api/glance with workers, plans,
 *       links (closed table + host on presence; stripped on glance), no "works"
 *       in display text, "No worker reported", no red state / no Needs-you row
 *   §4  Send-time ageing & live room outside the 60 s store; old figures;
 *       cache invalidation on a fresh small report in the usage log
 *   §5  Hidden pairs (lane deletion), deleted/trashed projects, shared-* copies,
 *       and another computer's room + workers via the fast lane
 *   §6  One reading, nothing started, zero writes, idle cost (no extra walk)
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const tmpBase = removeOnExit(fs.mkdtempSync(path.join(os.tmpdir(), 'curator-workers-presence-')));
const userDataDir = path.join(tmpBase, 'user-data');
const domainsDir = path.join(tmpBase, 'domains');
const fakeHome = path.join(tmpBase, 'home');
fs.mkdirSync(userDataDir, { recursive: true });
fs.mkdirSync(domainsDir, { recursive: true });
fs.mkdirSync(fakeHome, { recursive: true });

process.env.CURATOR_TEST_USER_DATA_DIR = userDataDir;
process.env.CURATOR_TEST_DOMAINS_DIR = domainsDir;
process.env.CURATOR_TEST_SETUP_HOME = fakeHome;
process.env.CURATOR_TEST_INSTALL_HOME = fakeHome;
process.env.CURATOR_TEST_LOG_FALLBACK_DIR = userDataDir;
process.env.CURATOR_NO_OPEN = '1';
process.env.CURATOR_NO_FOLDER_WATCH = '1';

let networkRequests = 0;
globalThis.fetch = async () => {
  networkRequests++;
  throw new Error('no network allowed in W5');
};

const paths = await import(pathToFileURL(path.join(ROOT, 'src/brain/paths.js')).href);
const config = await import(pathToFileURL(path.join(ROOT, 'src/brain/config.js')).href);
paths.__setUserDataDirOverride(userDataDir);
config.__setDomainsDirOverride(domainsDir);

const compBrain = await import(pathToFileURL(path.join(ROOT, 'src/brain/computers.js')).href);
compBrain.__setOsNameForTest(() => 'Dev MacBook Pro');

const roomMod = await import(pathToFileURL(path.join(ROOT, 'src/brain/room.js')).href);
const ws = await import(pathToFileURL(path.join(ROOT, 'src/brain/working-state.js')).href);
const { readWorkersFile, writeWorkersFile } = await import(pathToFileURL(path.join(ROOT, 'src/brain/workers-file.js')).href);
const { WORKERS_FILENAME } = await import(pathToFileURL(path.join(ROOT, 'src/brain/workers.js')).href);
const laneRead = await import(pathToFileURL(path.join(ROOT, 'src/brain/lane-read.js')).href);
const NS = await import(pathToFileURL(path.join(ROOT, 'src/brain/needs-summary.js')).href);
const glanceBrain = await import(pathToFileURL(path.join(ROOT, 'src/brain/glance.js')).href);
const computersRoute = await import(pathToFileURL(path.join(ROOT, 'src/routes/computers.js')).href);
const glanceRoute = await import(pathToFileURL(path.join(ROOT, 'src/routes/glance.js')).href);
const express = (await import('express')).default;

let passed = 0;
let failed = 0;
function ok(cond, label, detail) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail !== undefined ? `\n      ${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 400)}` : ''}`); }
}
function eq(actual, expected, label) {
  ok(actual === expected, `${label}${actual === expected ? '' : `\n      expected: ${JSON.stringify(expected)}\n      actual:   ${JSON.stringify(actual)}`}`);
}
function section(title) { console.log(`\n${title}`); }

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const GiB = 1024 ** 3;
const iso = (ms) => new Date(ms).toISOString();

function makeCpus(count, idle, user = 1000, sys = 500) {
  return Array.from({ length: count }, () => ({ times: { user, nice: 0, sys, idle, irq: 0 } }));
}

function makeDomain(name, { readonly = false } = {}) {
  const dir = path.join(domainsDir, name);
  fs.mkdirSync(path.join(dir, 'wiki'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), readonly ? `---\nreadonly: true\n---\n# ${name}\n` : `# ${name}\n`, 'utf8');
  return dir;
}

function treeFingerprint(dir) {
  const entries = [];
  const walk = (cur) => {
    if (!fs.existsSync(cur)) return;
    for (const ent of fs.readdirSync(cur, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const abs = path.join(cur, ent.name);
      const rel = path.relative(dir, abs);
      if (ent.isDirectory()) { entries.push(`D:${rel}`); walk(abs); }
      else if (ent.isFile()) {
        const st = fs.statSync(abs);
        entries.push(`F:${rel}:${st.size}:${Math.round(st.mtimeMs)}`);
      }
    }
  };
  walk(dir);
  return entries.join('\n');
}

const app = express();
app.use(express.json());
app.use('/api/presence', computersRoute.presenceRouter);
app.use('/api/glance', glanceRoute.default);

const server = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const origin = `http://127.0.0.1:${server.address().port}`;
const getJson = (url) => new Promise((resolve, reject) => {
  const req = http.request(origin + url, { method: 'GET', headers: { origin } }, (res) => {
    let body = '';
    res.on('data', (chunk) => { body += chunk; });
    res.on('end', () => resolve({ status: res.statusCode, text: body, json: JSON.parse(body) }));
  });
  req.on('error', reject);
  req.end();
});

// Prevent needs-summary from starting any background check.
NS.__setSharedNeedsSummaryDeps({ listProjects: async () => [], compute: async () => [] });

try {
  // ═══════════════════════════════════════════════════════════════════════════
  section('§1  src/brain/room.js: hygiene, thresholds, no availableMemory, Windows');
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const roomSrc = fs.readFileSync(path.join(ROOT, 'src/brain/room.js'), 'utf8');
    ok(!/\bchild_process\b/.test(roomSrc), 'room.js imports no child_process');
    ok(!/\bsetInterval\b|\bsetTimeout\b/.test(roomSrc), 'room.js creates no timers');
    ok(!/\bfreemem\b/.test(roomSrc), 'room.js never uses os.freemem');
    ok(!/\bconsole\.(?:log|warn|error|info|debug)\b|\bprocess\.stdout\b/.test(roomSrc), 'room.js writes nothing to stdout/console');

    const T = Date.parse('2026-12-29T10:00:00.000Z');
    roomMod.__resetRoomStateForTest();

    // Non-Windows: Room for more, Busy, Full
    const rRoom = roomMod.readThisComputerRoom({
      nowMs: T, platform: 'darwin', loadavg: () => [2.8, 2.5, 2.0],
      cpus: () => makeCpus(10, 1000), totalmem: () => 32 * GiB, availableMemory: () => 16 * GiB,
    });
    eq(rRoom.state, 'fresh', 'darwin low load + plenty mem -> fresh');
    eq(rRoom.word, 'Room for more', 'darwin low load + plenty mem -> Room for more');
    eq(rRoom.cores, 10, 'cores reported');
    eq(rRoom.memGB, 32, 'memGB reported');
    eq(rRoom.memFreeGB, 16, 'memFreeGB reported');
    eq(rRoom.load, 2.8, 'load reported');

    const rBusy = roomMod.readThisComputerRoom({
      nowMs: T, platform: 'darwin', loadavg: () => [9.0, 8.0, 7.0],
      cpus: () => makeCpus(10, 1000), totalmem: () => 32 * GiB, availableMemory: () => 16 * GiB,
    });
    eq(rBusy.word, 'Busy', 'load 0.9/core -> Busy');

    const rFull = roomMod.readThisComputerRoom({
      nowMs: T, platform: 'darwin', loadavg: () => [2.0, 2.0, 2.0],
      cpus: () => makeCpus(10, 1000), totalmem: () => 32 * GiB, availableMemory: () => 1.5 * GiB,
    });
    eq(rFull.word, 'Full', 'mem < 7% -> Full even with low load');

    // Without process.availableMemory: load only
    const rLoadOnly = roomMod.readThisComputerRoom({
      nowMs: T, platform: 'linux', loadavg: () => [3.0, 3.0, 3.0],
      cpus: () => makeCpus(8, 1000), totalmem: () => 16 * GiB, availableMemory: undefined,
    });
    eq(rLoadOnly.word, 'Room for more', 'no availableMemory -> uses load only (Room for more)');
    eq(rLoadOnly.memFreeGB, null, 'no availableMemory -> memFreeGB is null');

    const rLoadOnlyFull = roomMod.readThisComputerRoom({
      nowMs: T, platform: 'linux', loadavg: () => [12.0, 12.0, 12.0],
      cpus: () => makeCpus(8, 1000), totalmem: () => 16 * GiB, availableMemory: undefined,
    });
    eq(rLoadOnlyFull.word, 'Full', 'no availableMemory + high load -> Full');

    // Load 0 on non-Windows with no availableMemory: never "Room for more" from a 0
    const rZeroLoad = roomMod.readThisComputerRoom({
      nowMs: T, platform: 'darwin', loadavg: () => [0, 0, 0],
      cpus: () => makeCpus(8, 1000), totalmem: () => 16 * GiB, availableMemory: undefined,
    });
    eq(rZeroLoad.word, null, '0 loadavg with no availableMemory -> never "Room for more"');
    eq(rZeroLoad.state, 'not-known', '0 loadavg with no availableMemory -> not-known');

    // Windows: two os.cpus() readings at least 5 s apart; never "Room" from loadavg 0
    roomMod.__resetRoomStateForTest();
    // Call 1 (t = 0): no availableMemory -> cannot say "Room" from loadavg 0
    const w1NoMem = roomMod.readThisComputerRoom({
      nowMs: T, platform: 'win32', loadavg: () => [0, 0, 0],
      cpus: () => makeCpus(8, 10000, 1000, 500), totalmem: () => 32 * GiB, availableMemory: undefined,
    });
    eq(w1NoMem.load, null, 'win32 first call omits load');
    eq(w1NoMem.word, null, 'win32 first call without availableMemory never says Room');

    // Call 2 (t = +2 s, < 5 s): still no load (memory only), and baseline at T is preserved
    const w2Early = roomMod.readThisComputerRoom({
      nowMs: T + 2000, platform: 'win32', loadavg: () => [0, 0, 0],
      cpus: () => makeCpus(8, 10200, 1800, 500), totalmem: () => 32 * GiB, availableMemory: () => 16 * GiB,
    });
    eq(w2Early.load, null, 'win32 call < 5 s later still has no load');
    eq(w2Early.word, 'Room for more', 'win32 < 5 s with availableMemory falls back to memory only');

    // Call 3 (t = +6 s, >= 5 s after Call 1): 90% busy across 8 cores -> load ~7.2 (> 0.9/core -> Busy)
    // Per core delta: dIdle = 1000, dUser = 9000, dTotal = 10000 -> busy = 0.9 -> load = 7.2
    const w3Busy = roomMod.readThisComputerRoom({
      nowMs: T + 6000, platform: 'win32', loadavg: () => [0, 0, 0],
      cpus: () => makeCpus(8, 11000, 10000, 500), totalmem: () => 32 * GiB, availableMemory: () => 16 * GiB,
    });
    eq(w3Busy.load, 7.2, 'win32 >= 5 s computes load from os.cpus() delta (7.2 on 8 cores)');
    eq(w3Busy.word, 'Busy', 'win32 0.9/core -> Busy (not memory-only Room)');

    // Call 4 (t = +7 s, 1 s after Call 3): keeps recent computed load without flickering
    const w4Keep = roomMod.readThisComputerRoom({
      nowMs: T + 7000, platform: 'win32', loadavg: () => [0, 0, 0],
      cpus: () => makeCpus(8, 11100, 10100, 500), totalmem: () => 32 * GiB, availableMemory: () => 16 * GiB,
    });
    eq(w4Keep.load, 7.2, 'win32 rapid follow-up keeps last valid cpu-delta load');

    // Call 5 (t = +12 s, >= 5 s after Call 3): 20% busy across 8 cores -> load 1.6 -> Room for more
    const w5Low = roomMod.readThisComputerRoom({
      nowMs: T + 12000, platform: 'win32', loadavg: () => [0, 0, 0],
      cpus: () => makeCpus(8, 19000, 12000, 500), totalmem: () => 32 * GiB, availableMemory: () => 16 * GiB,
    });
    eq(w5Low.load, 1.6, 'win32 low delta -> load 1.6');
    eq(w5Low.word, 'Room for more', 'win32 low delta + plenty mem -> Room for more');

    // Call 6 (t = +12 s + 3 min > WIN_CPU_MAX_MS): stale baseline resets -> memory only, never an average over hours
    const w6Stale = roomMod.readThisComputerRoom({
      nowMs: T + 12000 + 3 * MIN, platform: 'win32', loadavg: () => [0, 0, 0],
      cpus: () => makeCpus(8, 20000, 90000, 500), totalmem: () => 32 * GiB, availableMemory: () => 16 * GiB,
    });
    eq(w6Stale.load, null, '★ win32 sample older than WIN_CPU_MAX_MS resets baseline (no multi-hour average)');
    eq(w6Stale.word, 'Room for more', 'win32 stale baseline falls back to memory only');

    // Call 7 (6 s after new baseline): computes fresh delta against Call 6 (50% busy -> load 4.0)
    const w7Fresh = roomMod.readThisComputerRoom({
      nowMs: T + 12000 + 3 * MIN + 6000, platform: 'win32', loadavg: () => [0, 0, 0],
      cpus: () => makeCpus(8, 25000, 95000, 500), totalmem: () => 32 * GiB, availableMemory: () => 16 * GiB,
    });
    eq(w7Fresh.load, 4, 'win32 computes fresh CPU load against the reset baseline');
    roomMod.__resetRoomStateForTest();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  section('§2  Byte-identical without workers.json (and with damaged / newer files)');
  // ═══════════════════════════════════════════════════════════════════════════
  makeDomain('projects');
  makeDomain('shared-team', { readonly: true });
  await ws.createProject('projects', 'alpha');
  await ws.saveWorkingState('projects', {
    project: 'alpha', scope: 'claude-code', harness: 'claude-code', headline: 'Seed alpha handoff',
  });
  const ownMachine = ws.machineId();

  // Fix room probes so any accidental room inclusion would be obvious.
  roomMod.__setRoomProbesForTest({
    platform: 'darwin',
    loadavg: () => [2.5, 2.2, 2.0],
    cpus: () => makeCpus(10, 1000),
    totalmem: () => 32 * GiB,
    availableMemory: () => 16 * GiB,
  });

  const stripVolatile = (obj) => {
    const copy = JSON.parse(JSON.stringify(obj));
    delete copy.now;
    delete copy.readAt;
    if (copy.activity) delete copy.activity.from;
    if (copy.lane) delete copy.lane.openSince;
    return copy;
  };

  computersRoute.invalidatePresence();
  glanceBrain.__resetGlance();
  const basePresence = (await getJson('/api/presence')).json;
  const baseGlance = (await getJson('/api/glance')).json;

  ok(basePresence.ok === true, 'GET /api/presence ok without workers.json');
  ok(!('workers' in basePresence), 'no workers.json -> /api/presence omits `workers`');
  ok(!('plans' in basePresence), 'no workers.json -> /api/presence omits `plans`');
  ok(!('room' in basePresence), 'no workers.json -> /api/presence omits `room`');
  ok(baseGlance.ok === true, 'GET /api/glance ok without workers.json');
  ok(!('workers' in baseGlance), 'no workers.json -> /api/glance omits `workers`');
  ok(!('plans' in baseGlance), 'no workers.json -> /api/glance omits `plans`');
  ok(!('room' in baseGlance), 'no workers.json -> /api/glance omits `room`');

  // Damaged workers.json -> shown as nothing, byte-identical to no file
  const workersAbs = ws.resolveInsideState('projects', `alpha/claude-code/${ownMachine}/${WORKERS_FILENAME}`);
  fs.writeFileSync(workersAbs, '{not valid json', 'utf8');
  computersRoute.invalidatePresence();
  glanceBrain.__resetGlance();
  const damagedPresence = (await getJson('/api/presence')).json;
  const damagedGlance = (await getJson('/api/glance')).json;
  eq(JSON.stringify(stripVolatile(damagedPresence)), JSON.stringify(stripVolatile(basePresence)),
    'damaged workers.json -> /api/presence byte-identical to no file');
  eq(JSON.stringify(stripVolatile(damagedGlance)), JSON.stringify(stripVolatile(baseGlance)),
    'damaged workers.json -> /api/glance byte-identical to no file');

  // Newer format (v: 99) -> shown as nothing, byte-identical to no file
  fs.writeFileSync(workersAbs, JSON.stringify({ v: 99, saved: iso(Date.now()), workers: [], plans: [] }), 'utf8');
  computersRoute.invalidatePresence();
  glanceBrain.__resetGlance();
  const newerPresence = (await getJson('/api/presence')).json;
  const newerGlance = (await getJson('/api/glance')).json;
  eq(JSON.stringify(stripVolatile(newerPresence)), JSON.stringify(stripVolatile(basePresence)),
    'newer v:99 workers.json -> /api/presence byte-identical to no file');
  eq(JSON.stringify(stripVolatile(newerGlance)), JSON.stringify(stripVolatile(baseGlance)),
    'newer v:99 workers.json -> /api/glance byte-identical to no file');
  fs.rmSync(workersAbs, { force: true });

  // ═══════════════════════════════════════════════════════════════════════════
  section('§3  Real routes GET /api/presence and GET /api/glance with workers/plans/room');
  // ═══════════════════════════════════════════════════════════════════════════
  const NOW = Date.now();
  const wWrite = await writeWorkersFile('projects', {
    project: 'alpha',
    scope: 'claude-code',
    harness: 'claude-code',
    workers: [
      {
        id: 'cloud-builder',
        state: 'started',
        harness: 'claude-code',
        model: 'claude-opus-5-6',
        where: 'cloud',
        task: 'T-004',
        link: 'https://claude.ai/code/session_abc123?utm=1#frag',
        at: iso(NOW - 35 * MIN),
      },
      {
        id: 'local-helper',
        state: 'started',
        harness: 'antigravity',
        model: 'gemini-4-neon-medium',
        where: 'here',
        at: iso(NOW - 20 * MIN),
      },
      {
        id: 'no-place-w',
        state: 'started',
        at: iso(NOW - 10 * MIN),
      },
      {
        id: 'done-w',
        state: 'finished',
        harness: 'codex',
        where: 'here',
        at: iso(NOW - 5 * MIN),
      },
    ],
    plans: [
      {
        harness: 'claude-code',
        plan: 'Max',
        five_hour_left: 72,
        five_hour_reset: iso(NOW + 2 * HOUR),
        week_left: 38,
        week_reset: iso(NOW + 3 * DAY),
        read_at: iso(NOW - 15 * MIN),
      },
    ],
  }, { nowMs: NOW });
  ok(wWrite.ok && wWrite.written, 'seeded workers.json via writeWorkersFile');

  // Add a working heartbeat for local-helper so it is in state `works` (heard 2 min ago).
  const wBeat = await writeWorkersFile('projects', {
    project: 'alpha',
    scope: 'claude-code',
    harness: 'claude-code',
    workers: [{ id: 'local-helper', state: 'working', at: iso(NOW - 2 * MIN) }],
  }, { nowMs: NOW });
  ok(wBeat.ok && wBeat.written, 'updated local-helper with working heartbeat');

  // Second scope reports a second plan on the same harness -> two lines in plans.
  await ws.saveWorkingState('projects', {
    project: 'alpha', scope: 'codex', harness: 'codex', headline: 'Seed codex handoff',
  });
  await writeWorkersFile('projects', {
    project: 'alpha',
    scope: 'codex',
    harness: 'codex',
    plans: [
      { harness: 'claude-code', plan: 'Pro', week_left: 90, read_at: iso(NOW - 10 * MIN) },
    ],
  }, { nowMs: NOW });

  computersRoute.invalidatePresence();
  glanceBrain.__resetGlance();
  const pRes = (await getJson('/api/presence')).json;
  const gRes = (await getJson('/api/glance')).json;

  ok(pRes.workers && Array.isArray(pRes.workers.items), '/api/presence returns workers.items');
  eq(pRes.workers.items.length, 4, '4 workers reported');
  eq(pRes.workers.emptyLabel, 'No worker reported', 'emptyLabel is "No worker reported"');

  const cloudW = pRes.workers.items.find((x) => x.id === 'cloud-builder');
  ok(!!cloudW, 'cloud-builder present');
  eq(cloudW.state, 'started', 'cloud-builder state is started');
  eq(cloudW.where, 'cloud', 'cloud-builder where is cloud');
  eq(cloudW.place, 'cloud', 'cloud-builder place is cloud');
  eq(cloudW.task, 'T-004', 'cloud-builder task preserved');
  eq(cloudW.link, 'https://claude.ai/code/session_abc123', 'presence sends cleaned valid link');
  eq(cloudW.linkHost, 'claude.ai', 'presence sends linkHost');
  ok(typeof cloudW.age === 'string' && /35 min ago|36 min ago/.test(cloudW.age), 'cloud-builder age computed at send time', cloudW.age);

  const localW = pRes.workers.items.find((x) => x.id === 'local-helper');
  eq(localW.state, 'works', 'local-helper state is works');
  eq(localW.where, 'here', 'local-helper where is here');
  eq(localW.place, pRes.thisComputer.name, 'where:here resolves place to lead computer name');
  eq(localW.harnessLabel, 'Antigravity', 'known harness resolves canonical label');

  const noPlaceW = pRes.workers.items.find((x) => x.id === 'no-place-w');
  eq(noPlaceW.state, 'not-known', 'worker without place -> not-known');
  eq(noPlaceW.placeUnknown, true, 'placeUnknown is true');
  eq(noPlaceW.place, null, 'place is null');
  eq(noPlaceW.harnessLabel, 'an agent', 'omitted harness -> "an agent"');

  const doneW = pRes.workers.items.find((x) => x.id === 'done-w');
  eq(doneW.state, 'finished', 'ended worker state is finished');
  ok(doneW.ended && doneW.ended.how === 'finished', 'ended carries { at, how }');

  eq(pRes.workers.counts.active, 2, 'counts.active = started + works (2)');
  eq(pRes.workers.counts.byWhere.cloud, 1, 'counts.byWhere.cloud = 1');
  eq(pRes.workers.counts.ended, 1, 'counts.ended = 1');
  eq(pRes.workers.counts.notKnown, 1, 'counts.notKnown = 1');

  // Plans merged across scopes: Max + Pro both kept
  eq(pRes.plans.length, 2, 'two plans of one harness stay two lines');
  const maxPlan = pRes.plans.find((x) => x.plan === 'Max');
  const proPlan = pRes.plans.find((x) => x.plan === 'Pro');
  ok(maxPlan && maxPlan.week.left === 38 && maxPlan.five_hour.left === 72 && maxPlan.harnessLabel === 'Claude Code (terminal)', 'Max plan figures & label');
  ok(proPlan && proPlan.week.left === 90, 'Pro plan figures');

  // Room on this computer
  ok(pRes.room && pRes.room.here && pRes.room.here.word === 'Room for more', 'room.here evaluated via room.js');
  eq(pRes.room.here.cores, 10, 'room.here.cores');
  eq(pRes.room.here.memFreeGB, 16, 'room.here.memFreeGB');

  // Glance carries the same facts, WITHOUT worker links, and ZERO Needs-you / red rows
  ok(gRes.workers && gRes.workers.items.length === 4, '/api/glance carries the same 4 workers');
  ok(gRes.workers.items.every((x) => !('link' in x) && !('linkHost' in x)),
    '★ /api/glance NEVER sends worker links or linkHost to the widget/tray');
  eq(JSON.stringify(gRes.plans), JSON.stringify(pRes.plans), '/api/glance carries the same plans');
  eq(gRes.room.here.word, pRes.room.here.word, '/api/glance carries the same room.here');
  ok(!gRes.needs.some((n) => /worker|plan|room|cloud-builder|local-helper/i.test(n.title + n.detail)),
    'no worker/plan/room ever creates a Needs-you row');
  ok(gRes.tone !== 'red', 'no red state from workers');

  // No human-readable text contains the word "works"
  const humanStrings = [
    pRes.workers.emptyLabel,
    pRes.room.here.word || '',
    pRes.room.here.label || '',
    ...pRes.workers.items.flatMap((x) => [x.age || '', x.harnessLabel || '', x.place || '']),
  ];
  ok(humanStrings.every((s) => !/\bworks\b/i.test(s)), 'no human-readable string contains "works"', humanStrings);

  // ═══════════════════════════════════════════════════════════════════════════
  section('§4  Send-time ageing, live room outside 60 s store, old figures, invalidation');
  // ═══════════════════════════════════════════════════════════════════════════
  {
    // Test with a controlled clock T0:
    // - local-helper heard at T0 - 9.5 min -> at T0 it is `works`; at T0 + 40 s (inside 60 s cache!) it is `last-heard`
    // - plan resets at T0 + 20 s -> at T0 five_hour.left is 60; at T0 + 40 s five_hour.resetPassed is true and left is null
    const T0 = Date.parse('2026-12-29T12:00:00.000Z');
    fs.rmSync(workersAbs, { force: true });
    const codexWorkersAbs = ws.resolveInsideState('projects', `alpha/codex/${ownMachine}/${WORKERS_FILENAME}`);
    fs.rmSync(codexWorkersAbs, { force: true });

    await writeWorkersFile('projects', {
      project: 'alpha',
      scope: 'claude-code',
      harness: 'claude-code',
      workers: [{ id: 'edge-w', state: 'started', where: 'here', at: iso(T0 - 20 * MIN) }],
    }, { nowMs: T0 - 20 * MIN });
    await writeWorkersFile('projects', {
      project: 'alpha',
      scope: 'claude-code',
      harness: 'claude-code',
      workers: [{ id: 'edge-w', state: 'working', at: iso(T0 - 9.5 * MIN) }],
      plans: [{
        harness: 'claude-code', plan: 'Max',
        five_hour_left: 60, five_hour_reset: iso(T0 + 20 * 1000),
        week_left: 40, read_at: iso(T0 - 1 * MIN),
      }],
    }, { nowMs: T0 });

    roomMod.__setRoomProbesForTest({
      platform: 'darwin',
      loadavg: () => [2.0, 2.0, 2.0],
      cpus: () => makeCpus(10, 1000),
      totalmem: () => 32 * GiB,
      availableMemory: () => 16 * GiB,
    });

    computersRoute.invalidatePresence();
    const atT0 = await computersRoute.presenceKept(T0);
    ok(computersRoute.__presenceCacheHeld(T0), 'presenceAnswer cached after first call');
    eq(atT0.workers.items[0].state, 'works', 'at T0 (9.5 min since heard) -> works');
    eq(atT0.plans[0].five_hour.left, 60, 'at T0 plan five_hour.left = 60');
    eq(atT0.plans[0].five_hour.resetPassed, false, 'at T0 reset not passed');
    eq(atT0.room.here.word, 'Room for more', 'at T0 room.here is Room for more');

    // Now flip host load to Full while staying INSIDE the 60 s cache window (T0 + 40 s)
    roomMod.__setRoomProbesForTest({
      platform: 'darwin',
      loadavg: () => [15.0, 14.0, 13.0],
      cpus: () => makeCpus(10, 1000),
      totalmem: () => 32 * GiB,
      availableMemory: () => 16 * GiB,
    });

    const atT0Plus40 = await computersRoute.presenceKept(T0 + 40 * 1000);
    eq(atT0Plus40.room.here.word, 'Full', '★ room.here read live OUTSIDE the 60 s store');
    eq(atT0Plus40.workers.items[0].state, 'last-heard', '★ worker state recomputed at send time (works -> last-heard)');
    eq(atT0Plus40.plans[0].five_hour.resetPassed, true, '★ plan resetPassed recomputed at send time');
    eq(atT0Plus40.plans[0].five_hour.left, null, '★ passed reset never shows 100% (left is null)');

    // Old figures: 3 hours later -> worker is no-news (grey, out: false); 25 hours later -> pruned, emptyLabel stands
    computersRoute.invalidatePresence();
    const at3h = await computersRoute.presenceKept(T0 + 3 * HOUR);
    eq(at3h.workers.items[0].state, 'no-news', '3 h without news -> no-news');
    eq(at3h.workers.items[0].grey, true, 'no-news is grey');
    eq(at3h.workers.items[0].out, false, 'no-news is not counted as out');
    eq(at3h.workers.counts.noNews, 1, 'counts.noNews = 1');
    eq(at3h.workers.counts.active, 0, 'counts.active = 0');
    eq(at3h.plans[0].grey, true, 'plan > 1 h old is grey');

    computersRoute.invalidatePresence();
    const at25h = await computersRoute.presenceKept(T0 + 25 * HOUR);
    eq(at25h.workers.items.length, 0, '> 24 h worker pruned from Home');
    eq(at25h.workers.emptyLabel, 'No worker reported', 'empty workers still gives "No worker reported"');
    eq(at25h.plans[0].five_hour, null, '> 5 h five_hour plan figure gone');
    ok(at25h.plans[0].week && at25h.plans[0].week.left === 40, 'week plan still present at 25 h');

    computersRoute.invalidatePresence();
    const at8d = await computersRoute.presenceKept(T0 + 8 * DAY);
    eq(at8d.plans.length, 0, '> 7 d week plan figure gone');

    // Cache invalidation on a fresh small report in the usage log (no new timer!)
    const logPath = paths.getMcpUsageLogPath();
    const nowLive = Date.now();
    fs.writeFileSync(logPath, `${JSON.stringify({
      ts: iso(nowLive - 60_000), tool: 'get_project_context', domain: 'projects', project: 'alpha', ok: true, refused: false, ms: 5, sid: '111111111111',
    })}\n`, 'utf8');
    computersRoute.invalidatePresence();
    const beforeSmall = await computersRoute.presenceKept(nowLive);
    ok(!beforeSmall.workers.items.some((x) => x.id === 'fresh-after-small'), 'fresh-after-small not yet present');

    // Simulate MCP small report: write workers.json + append small:true usage line
    await writeWorkersFile('projects', {
      project: 'alpha', scope: 'claude-code', harness: 'claude-code',
      workers: [{ id: 'fresh-after-small', state: 'started', where: 'cloud', at: iso(nowLive) }],
    }, { nowMs: nowLive });
    fs.appendFileSync(logPath, `${JSON.stringify({
      ts: iso(nowLive + 1000), tool: 'save_working_state', domain: 'projects', project: 'alpha', ok: true, refused: false, ms: 4, sid: '111111111111', small: true,
    })}\n`, 'utf8');

    const afterSmall = await computersRoute.presenceKept(nowLive + 2000);
    ok(afterSmall.workers.items.some((x) => x.id === 'fresh-after-small'),
      '★ fresh small report invalidates 60 s presence cache immediately via usage log mark');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  section('§5  Hidden pairs, deleted projects, shared-* copies, other computer via lane');
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const NOW5 = Date.now();
    // 5a. Shared copy with planted workers.json is ignored
    const sharedDir = path.join(domainsDir, 'shared-team', 'state', 'claude-code', ownMachine);
    fs.mkdirSync(sharedDir, { recursive: true });
    fs.writeFileSync(path.join(sharedDir, ws.CURRENT_FILENAME), '# Shared\n', 'utf8');
    fs.writeFileSync(path.join(sharedDir, WORKERS_FILENAME), JSON.stringify({
      v: 1, saved: iso(NOW5),
      workers: [{ id: 'shared-leak', where: 'cloud', started: iso(NOW5 - 5 * MIN), heard: iso(NOW5 - 5 * MIN) }],
      plans: [],
    }), 'utf8');

    // 5b. Deleted/trashed project does not appear
    await ws.createProject('projects', 'doomed');
    await ws.saveWorkingState('projects', {
      project: 'doomed', scope: 'claude-code', harness: 'claude-code', headline: 'Soon trashed',
    });
    await writeWorkersFile('projects', {
      project: 'doomed', scope: 'claude-code', harness: 'claude-code',
      workers: [{ id: 'doomed-worker', state: 'started', where: 'here', at: iso(NOW5 - 5 * MIN) }],
    }, { nowMs: NOW5 });
    const del = await ws.deleteProject('projects', 'doomed', { confirm: 'doomed' });
    ok(del.ok === true, 'deleteProject trashed doomed');

    // 5c. Another computer via fast lane (equal journal, newer workers.json in lane cache + room snapshot)
    const otherMachine = 'mac-mini-e5e5e5';
    fs.mkdirSync(path.join(domainsDir, '.curator', 'computers'), { recursive: true });
    fs.writeFileSync(path.join(domainsDir, '.curator', 'computers', 'e5e5e5.json'), JSON.stringify({
      v: 1, name: 'Mac mini', nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: iso(NOW5 - 10 * MIN), seenAt: iso(NOW5 - 10 * MIN), open: [],
    }), 'utf8');

    const otherLocalDir = ws.resolveInsideState('projects', `alpha/codex/${otherMachine}`);
    fs.mkdirSync(otherLocalDir, { recursive: true });
    const journalLine = `${JSON.stringify({ ts: iso(NOW5 - 30 * MIN), savedAt: iso(NOW5 - 30 * MIN), headline: 'Other handoff', harness: 'codex' })}\n`;
    fs.writeFileSync(path.join(otherLocalDir, ws.CURRENT_FILENAME), '# Other\n', 'utf8');
    fs.writeFileSync(path.join(otherLocalDir, ws.JOURNAL_FILENAME), journalLine, 'utf8');
    // Folder workers.json is older; lane workers.json is newer and carries room
    fs.writeFileSync(path.join(otherLocalDir, WORKERS_FILENAME), JSON.stringify({
      v: 1, saved: iso(NOW5 - 25 * MIN),
      workers: [{ id: 'stale-folder-w', where: 'here', started: iso(NOW5 - 25 * MIN), heard: iso(NOW5 - 25 * MIN) }],
      plans: [],
    }), 'utf8');

    const laneCache = laneRead.laneCacheDir();
    const laneOtherDir = path.join(laneCache, otherMachine, 'projects', 'state', 'alpha', 'codex', otherMachine);
    fs.mkdirSync(laneOtherDir, { recursive: true });
    fs.writeFileSync(path.join(laneOtherDir, ws.CURRENT_FILENAME), '# Other\n', 'utf8');
    fs.writeFileSync(path.join(laneOtherDir, ws.JOURNAL_FILENAME), journalLine, 'utf8');
    fs.writeFileSync(path.join(laneOtherDir, WORKERS_FILENAME), JSON.stringify({
      v: 1, saved: iso(NOW5 - 3 * MIN),
      workers: [{ id: 'lane-fresh-w', where: 'here', started: iso(NOW5 - 5 * MIN), heard: iso(NOW5 - 3 * MIN) }],
      plans: [],
      room: { load: 3.0, cores: 10, memFreeGB: 14, memGB: 24, platform: 'darwin', loadSource: 'loadavg', at: iso(NOW5 - 3 * MIN) },
    }), 'utf8');

    const journalSha = createHash('sha256').update(journalLine, 'utf8').digest('hex');
    const domainsReal = fs.realpathSync.native(path.resolve(domainsDir));
    fs.writeFileSync(path.join(laneCache, laneRead.LANE_INDEX_FILE), JSON.stringify({
      v: laneRead.LANE_INDEX_VERSION,
      domainsReal,
      own: ownMachine,
      receivedAt: iso(NOW5 - 2 * MIN),
      machines: { [otherMachine]: { receivedAt: iso(NOW5 - 2 * MIN), sentAt: iso(NOW5 - 3 * MIN) } },
      pairs: {
        [`projects/state/alpha/codex/${otherMachine}`]: {
          machine: otherMachine,
          files: [ws.CURRENT_FILENAME, ws.JOURNAL_FILENAME, WORKERS_FILENAME],
          journalSize: Buffer.byteLength(journalLine, 'utf8'),
          journalSha,
          lastAt: iso(NOW5 - 30 * MIN),
          sentAt: iso(NOW5 - 3 * MIN),
        },
      },
      deletions: [],
    }), 'utf8');
    laneRead.__resetLaneViewForTest();

    computersRoute.invalidatePresence();
    const p5 = await computersRoute.presenceKept(NOW5);
    ok(!p5.workers.items.some((x) => x.id === 'shared-leak'), 'shared-* workers.json ignored');
    ok(!p5.workers.items.some((x) => x.id === 'doomed-worker'), 'deleted/trashed project workers.json ignored');
    const laneW = p5.workers.items.find((x) => x.id === 'lane-fresh-w');
    ok(!!laneW, '★ lane workers.json with equal journal wins by later saved');
    eq(laneW.place, 'Mac mini', 'other computer where:here resolves to Mac mini');
    ok(!p5.workers.items.some((x) => x.id === 'stale-folder-w'), 'older folder workers.json superseded by lane');
    const miniRoom = p5.room.others.find((r) => r.name === 'Mac mini');
    ok(miniRoom && miniRoom.state === 'fresh' && miniRoom.word === 'Room for more',
      '★ other computer room comes from its report and is aged at send time', miniRoom);

    // Other computer room ages to aged (>10 min) and stale (>2 h) at send time
    const miniAged = (await computersRoute.presenceKept(NOW5 + 20 * MIN)).room.others.find((r) => r.name === 'Mac mini');
    eq(miniAged.state, 'aged', 'other computer room aged at +20 min');
    eq(miniAged.word, null, 'aged room has no word');
    eq(miniAged.grey, true, 'aged room is grey');

    computersRoute.invalidatePresence();
    const miniStale = (await computersRoute.presenceKept(NOW5 + 3 * HOUR)).room.others.find((r) => r.name === 'Mac mini');
    eq(miniStale.state, 'stale', 'other computer room stale at +3 h');
    eq(miniStale.label, 'not known now', 'stale room says "not known now"');
    eq(miniStale.cores, 10, 'stale room keeps cores');
    eq(miniStale.memGB, 24, 'stale room keeps memGB');
    ok(!('load' in miniStale) && !('memFreeGB' in miniStale), 'stale room drops load and memFreeGB');

    // 5d. Hidden pair (explicit lane deletion record) stays hidden
    await laneRead.recordStateDeletion({
      op: 'delete', domain: 'projects', prefix: 'alpha/', scope: 'codex', at: new Date(NOW5 + 1000),
    });
    laneRead.__resetLaneViewForTest();
    computersRoute.invalidatePresence();
    const pHidden = await computersRoute.presenceKept(NOW5 + 2000);
    ok(!pHidden.workers.items.some((x) => x.id === 'lane-fresh-w'), '★ hidden pair stays hidden in presence');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  section('§6  One reading, nothing started, zero writes, idle cost (no extra walk)');
  // ═══════════════════════════════════════════════════════════════════════════
  {
    computersRoute.invalidatePresence();
    glanceBrain.__resetGlance();
    const fpDomBefore = treeFingerprint(domainsDir);
    const fpUdBefore = treeFingerprint(userDataDir);
    const netBefore = networkRequests;

    const p1 = (await getJson('/api/presence')).json;
    // Directly mutate workers.json on disk WITHOUT bumping writeEpoch or usage log:
    // proves the next /api/glance and /api/presence reuse the ONE 60 s reading!
    fs.writeFileSync(workersAbs, JSON.stringify({
      v: 1, saved: iso(Date.now()),
      workers: [{ id: 'unseen-while-cached', where: 'cloud', started: iso(Date.now()), heard: iso(Date.now()) }],
      plans: [],
    }), 'utf8');

    const g1 = (await getJson('/api/glance')).json;
    const p2 = (await getJson('/api/presence')).json;
    ok(!g1.workers.items.some((x) => x.id === 'unseen-while-cached'),
      '★ GET /api/glance reuses the cached presence reading (one reading)');
    ok(!p2.workers.items.some((x) => x.id === 'unseen-while-cached'),
      '★ second GET /api/presence within 60 s reuses the cached reading');
    eq(networkRequests, netBefore, 'zero network requests made');
    // Restore workersAbs before checking zero writes by routes
    computersRoute.invalidatePresence();
    const fpDomAfter = treeFingerprint(domainsDir);
    // Note: we manually wrote workersAbs above, so check userDataDir had zero writes by the routes
    eq(treeFingerprint(userDataDir), fpUdBefore, 'zero files written to userData by presence/glance');
    ok(p1.ok && g1.ok && p2.ok && typeof fpDomBefore === 'string' && typeof fpDomAfter === 'string', 'all reads succeeded cleanly');

    // Source guard: no second listWorkingScopes walk, no timer, no child_process in computers.js
    const compSrc = fs.readFileSync(path.join(ROOT, 'src/routes/computers.js'), 'utf8');
    const walkMatches = compSrc.match(/listWorkingScopes\s*\(/g) || [];
    eq(walkMatches.length, 1, 'src/routes/computers.js calls listWorkingScopes in only ONE place (no extra walk)');
    ok(!/\bchild_process\b|\bsetInterval\b|\bsetTimeout\b/.test(compSrc),
      'src/routes/computers.js starts no process and creates no timer');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  section('§7  W5 audit fixes: cost-first stat, cloud-*, readonly, future room, fresh otherReportAt');
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const NOW7 = Date.now();

    // 7a. Cost-first stat: when no workers.json exists (folder or lane), laneResolveRead is never called (no journal read)
    await ws.saveWorkingState('projects', {
      project: 'alpha', scope: 'no-workers-scope', harness: 'codex', headline: 'Scope without workers.json',
    });
    let laneResolveCalls = 0;
    const spyView = {
      cacheRoot: laneRead.laneCacheDir(),
      own: ownMachine,
      machines: {},
      pairs: new Map(),
      children: new Map(),
      get deletions() { laneResolveCalls++; return []; },
    };
    const rNoFile = await readWorkersFile('projects', {
      project: 'alpha', scope: 'no-workers-scope', machine: ownMachine, view: spyView, own: ownMachine,
    });
    eq(rNoFile.present, false, 'scope without workers.json reports present: false');
    eq(laneResolveCalls, 0, '★ no workers.json (folder or lane) -> laneResolveRead is never called (zero journal reads)');

    await writeWorkersFile('projects', {
      project: 'alpha', scope: 'no-workers-scope', harness: 'codex',
      workers: [{ id: 'stat-present', state: 'started', where: 'here', at: iso(NOW7) }],
    }, { nowMs: NOW7 });
    const rHasFile = await readWorkersFile('projects', {
      project: 'alpha', scope: 'no-workers-scope', machine: ownMachine, view: spyView, own: ownMachine,
    });
    eq(rHasFile.present, true, 'scope with workers.json reports present: true');
    ok(laneResolveCalls > 0, '★ pair with workers.json still resolves through laneResolveRead (hidden rules unchanged)');

    // 7b. cloud-* computer pairs are skipped
    const cloudDir = ws.resolveInsideState('projects', 'alpha/claude-code/cloud-a1b2c3-web');
    fs.mkdirSync(cloudDir, { recursive: true });
    fs.writeFileSync(path.join(cloudDir, ws.CURRENT_FILENAME), '# Cloud\n', 'utf8');
    fs.writeFileSync(path.join(cloudDir, ws.JOURNAL_FILENAME), `${JSON.stringify({ at: iso(NOW7 - 5 * MIN), headline: 'Cloud save', harness: 'claude-code' })}\n`, 'utf8');
    fs.writeFileSync(path.join(cloudDir, WORKERS_FILENAME), JSON.stringify({
      v: 1, saved: iso(NOW7),
      workers: [{ id: 'cloud-pair-leak', where: 'cloud', started: iso(NOW7 - 5 * MIN), heard: iso(NOW7 - 5 * MIN) }],
      plans: [],
    }), 'utf8');

    // 7c. Non-shared-* read-only domain (readonly: true in CLAUDE.md) is left out of workers like shared-*
    makeDomain('ro-archive', { readonly: true });
    const roDir = path.join(domainsDir, 'ro-archive', 'state', 'claude-code', ownMachine);
    fs.mkdirSync(roDir, { recursive: true });
    fs.writeFileSync(path.join(roDir, ws.CURRENT_FILENAME), '# Read-only archive\n', 'utf8');
    fs.writeFileSync(path.join(roDir, ws.JOURNAL_FILENAME), `${JSON.stringify({ at: iso(NOW7 - 5 * MIN), headline: 'RO save', harness: 'claude-code' })}\n`, 'utf8');
    fs.writeFileSync(path.join(roDir, WORKERS_FILENAME), JSON.stringify({
      v: 1, saved: iso(NOW7),
      workers: [{ id: 'readonly-domain-leak', where: 'here', started: iso(NOW7 - 5 * MIN), heard: iso(NOW7 - 5 * MIN) }],
      plans: [],
    }), 'utf8');

    // 7d. Other computer's room.at in the future (beyond small skew) must not replace a valid one
    const studioMachine = 'mac-studio-f6f6f6';
    fs.mkdirSync(path.join(domainsDir, '.curator', 'computers'), { recursive: true });
    fs.writeFileSync(path.join(domainsDir, '.curator', 'computers', 'f6f6f6.json'), JSON.stringify({
      v: 1, name: 'Mac Studio', nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: iso(NOW7 - 10 * MIN), seenAt: iso(NOW7 - 10 * MIN), open: [],
    }), 'utf8');
    for (const [scopeName, roomAt] of [
      ['scope-valid', iso(NOW7 - 3 * MIN)],
      ['scope-future', iso(NOW7 + 2 * HOUR)],
    ]) {
      const sDir = ws.resolveInsideState('projects', `alpha/${scopeName}/${studioMachine}`);
      fs.mkdirSync(sDir, { recursive: true });
      fs.writeFileSync(path.join(sDir, ws.CURRENT_FILENAME), `# ${scopeName}\n`, 'utf8');
      fs.writeFileSync(path.join(sDir, ws.JOURNAL_FILENAME), `${JSON.stringify({ at: iso(NOW7 - 10 * MIN), headline: scopeName, harness: 'codex' })}\n`, 'utf8');
      fs.writeFileSync(path.join(sDir, WORKERS_FILENAME), JSON.stringify({
        v: 1, saved: iso(NOW7 - 3 * MIN),
        workers: [],
        plans: [],
        room: { load: 2.0, cores: 12, memFreeGB: 20, memGB: 32, platform: 'darwin', loadSource: 'loadavg', at: roomAt },
      }), 'utf8');
    }

    // 7e. Worker > 24 h old with fresh otherReportAt must not be pruned before workerState sees it
    await ws.createProject('projects', 'orch-ev');
    await ws.saveWorkingState('projects', {
      project: 'orch-ev', scope: 'claude-code', harness: 'claude-code', headline: 'Orch lead handoff',
    });
    await ws.saveWorkingState('projects', {
      project: 'orch-ev', scope: 'codex', harness: 'codex', headline: 'Codex worker handoff',
    });
    const orchMetaPath = ws.resolveInsideState('projects', `orch-ev/${ws.PROJECT_META_FILENAME}`);
    fs.writeFileSync(orchMetaPath, JSON.stringify({
      v: 1,
      orchestration: {
        v: 1,
        on: true,
        orchestrator: { scope: 'claude-code', machine: ownMachine },
        excluded: [],
        since: iso(NOW7 - 30 * HOUR),
        by: ownMachine,
        version: 1,
      },
    }), 'utf8');
    const specRes = await ws.saveSpec('projects', 'orch-ev', {
      scope: 'claude-code',
      harness: 'claude-code',
      baseVersion: 0,
      text: `# Spec: Ev\n\n## Goal\nVerify fresh otherReportAt.\n\n## Decisions\n- Keep it simple.\n\n## Tasks\n- [ ] T-004 Long task | status: in-progress | by: codex/${ownMachine}\n`,
    });
    ok(specRes.ok === true, 'seeded orchestrated project orch-ev for fresh otherReportAt check', specRes);
    await writeWorkersFile('projects', {
      project: 'orch-ev', scope: 'claude-code', harness: 'claude-code',
      workers: [{ id: 'long-runner', state: 'started', harness: 'codex', where: 'here', task: 'T-004', at: iso(NOW7 - 26 * HOUR) }],
    }, { nowMs: NOW7 - 26 * HOUR });
    await ws.saveWorkingState('projects', {
      project: 'orch-ev', scope: 'codex', harness: 'codex',
      headline: 'Codex still working on T-004',
      tasks: [{ id: 'T-004', state: 'in-progress' }],
    });

    const NOW7_CHECK = Date.now() + 1000;
    computersRoute.invalidatePresence();
    const p7 = await computersRoute.presenceKept(NOW7_CHECK);

    ok(!p7.workers.items.some((x) => x.id === 'cloud-pair-leak'), '★ cloud-* computer pair workers.json is skipped');
    ok(!p7.workers.items.some((x) => x.id === 'readonly-domain-leak'), '★ readonly domain (readonly: true in CLAUDE.md) is left out of workers like shared-*');
    const studioRoom = p7.room.others.find((r) => r.name === 'Mac Studio');
    ok(studioRoom && studioRoom.state === 'fresh' && studioRoom.word === 'Room for more',
      '★ future room.at (beyond small skew) does not replace a valid room snapshot', studioRoom);
    const longW = p7.workers.items.find((x) => x.id === 'long-runner');
    ok(!!longW && longW.state === 'works' && longW.out === true,
      '★ worker > 24 h old with fresh otherReportAt is not pruned before workerState sees it', longW);
    eq(longW.taskTitle, 'Long task', '★ worker item carries taskTitle from the plan (same facts as taskState)');

    // 7f. taskTitle is capped to 120 characters on one line and omitted when the plan has no matching task
    const longTitle = 'A'.repeat(150);
    const specRes2 = await ws.saveSpec('projects', 'orch-ev', {
      scope: 'claude-code',
      harness: 'claude-code',
      baseVersion: 1,
      text: `# Spec: Ev\n\n## Goal\nVerify taskTitle cap.\n\n## Decisions\n- Keep it simple.\n\n## Tasks\n- [ ] T-004 Long task | status: in-progress | by: codex/${ownMachine}\n- [ ] T-005 ${longTitle} | status: in-progress | by: codex/${ownMachine}\n`,
    });
    ok(specRes2.ok === true, 'updated orch-ev spec with >120 char task title', specRes2);
    await writeWorkersFile('projects', {
      project: 'orch-ev', scope: 'claude-code', harness: 'claude-code',
      workers: [
        { id: 'cap-title-w', state: 'started', harness: 'codex', where: 'cloud', task: 'T-005', at: iso(NOW7) },
        { id: 'missing-task-w', state: 'started', harness: 'codex', where: 'cloud', task: 'T-999', at: iso(NOW7) },
      ],
    }, { nowMs: NOW7 });
    computersRoute.invalidatePresence();
    const p7f = await computersRoute.presenceKept(Date.now() + 2000);
    const capW = p7f.workers.items.find((x) => x.id === 'cap-title-w');
    const missW = p7f.workers.items.find((x) => x.id === 'missing-task-w');
    eq(capW && capW.taskTitle, 'A'.repeat(120), '★ worker taskTitle is capped at 120 characters');
    ok(!!missW && !('taskTitle' in missW), '★ worker whose task is not in the plan omits taskTitle', missW);

    // 7g. handedOff: true when the leader's pair saved a handoff > 60 s after ended.at (not <= 60 s, not another scope)
    await ws.createProject('projects', 'handoff-ev');
    const hSaveRes = await ws.saveWorkingState('projects', {
      project: 'handoff-ev', scope: 'claude-code', harness: 'claude-code', headline: 'Leader handoff',
    });
    const H_SAVE = Date.parse(hSaveRes.savedAt);
    const otherScopeDir = ws.resolveInsideState('projects', `handoff-ev/codex/${ownMachine}`);
    fs.mkdirSync(otherScopeDir, { recursive: true });
    fs.writeFileSync(path.join(otherScopeDir, ws.CURRENT_FILENAME), '# Other scope\n', 'utf8');
    fs.writeFileSync(path.join(otherScopeDir, ws.JOURNAL_FILENAME), `${JSON.stringify({ at: iso(H_SAVE + 5 * MIN), savedAt: iso(H_SAVE + 5 * MIN), headline: 'Other scope later handoff', harness: 'codex' })}\n`, 'utf8');
    await writeWorkersFile('projects', {
      project: 'handoff-ev', scope: 'claude-code', harness: 'claude-code',
      workers: [
        { id: 'fail-same-call', state: 'failed', harness: 'antigravity', where: 'here', at: iso(H_SAVE - 30 * 1000) },
        { id: 'fail-at-60s', state: 'failed', harness: 'antigravity', where: 'here', at: iso(H_SAVE - 60 * 1000) },
        // Ended 40 min ago and told only now, in the call that also saves the handoff: that handoff is no later one.
        { id: 'fail-told-late', state: 'failed', harness: 'antigravity', where: 'here', at: iso(H_SAVE - 40 * MIN) },
      ],
    }, { nowMs: H_SAVE });
    await writeWorkersFile('projects', {
      project: 'handoff-ev', scope: 'claude-code', harness: 'claude-code',
      workers: [{ id: 'fail-after-61s', state: 'failed', harness: 'antigravity', where: 'here', at: iso(H_SAVE - 61 * 1000) }],
    }, { nowMs: H_SAVE - 61 * 1000 });
    await writeWorkersFile('projects', {
      project: 'handoff-ev', scope: 'claude-code', harness: 'claude-code',
      workers: [{ id: 'fail-told-before', state: 'failed', harness: 'antigravity', where: 'here', at: iso(H_SAVE - 40 * MIN) }],
    }, { nowMs: H_SAVE - 5 * MIN });
    computersRoute.invalidatePresence();
    const p7g = await computersRoute.presenceKept(H_SAVE + 2000);
    const sameCallW = p7g.workers.items.find((x) => x.id === 'fail-same-call');
    const at60W = p7g.workers.items.find((x) => x.id === 'fail-at-60s');
    const after61W = p7g.workers.items.find((x) => x.id === 'fail-after-61s');
    ok(!!sameCallW && sameCallW.handedOff !== true, '★ failed worker ended 30 s before leader handoff is NOT handedOff (same-call grace)', sameCallW);
    ok(!!at60W && at60W.handedOff !== true, '★ failed worker ended exactly 60 s before leader handoff is NOT handedOff', at60W);
    ok(!!after61W && after61W.handedOff === true, '★ failed worker ended 61 s before leader handoff IS handedOff: true', after61W);
    const lateW = p7g.workers.items.find((x) => x.id === 'fail-told-late');
    const beforeW = p7g.workers.items.find((x) => x.id === 'fail-told-before');
    ok(!!lateW && lateW.handedOff !== true, '★ a failure told with its own earlier time (40 min) in the same call as the handoff is NOT handedOff', lateW);
    ok(!!beforeW && beforeW.handedOff === true, '★ the same failure told 5 min before the handoff IS handedOff: true', beforeW);
    ok(!!lateW && JSON.stringify(Object.keys(lateW.ended)) === '["at","how"]', 'the page gets no new field of the file', lateW && lateW.ended);

    // 7h. Clock-ahead save time (> now + 60 s) must not count as leader's last handoff; fallback reads pair.writtenAt
    await ws.createProject('projects', 'handoff-clock');
    const T_CLK = Date.now();
    const clkAheadDir = ws.resolveInsideState('projects', `handoff-clock/claude-code/${ownMachine}`);
    fs.mkdirSync(clkAheadDir, { recursive: true });
    fs.writeFileSync(path.join(clkAheadDir, ws.CURRENT_FILENAME), '# Clock ahead\n', 'utf8');
    fs.writeFileSync(path.join(clkAheadDir, ws.JOURNAL_FILENAME), [
      JSON.stringify({ at: iso(T_CLK - 10 * MIN), headline: 'Earlier handoff', harness: 'claude-code' }),
      JSON.stringify({ at: iso(T_CLK + 61 * 1000), headline: 'Clock ahead handoff', harness: 'claude-code' }),
    ].join('\n') + '\n', 'utf8');
    await writeWorkersFile('projects', {
      project: 'handoff-clock', scope: 'claude-code', harness: 'claude-code',
      workers: [{ id: 'fail-clock-ahead', state: 'failed', harness: 'antigravity', where: 'here', at: iso(T_CLK - 2 * MIN) }],
    }, { nowMs: T_CLK - 2 * MIN });

    const clkOkDir = ws.resolveInsideState('projects', `handoff-clock/codex/${ownMachine}`);
    fs.mkdirSync(clkOkDir, { recursive: true });
    fs.writeFileSync(path.join(clkOkDir, ws.CURRENT_FILENAME), '# Clock within 60 s\n', 'utf8');
    fs.writeFileSync(path.join(clkOkDir, ws.JOURNAL_FILENAME),
      `${JSON.stringify({ at: iso(T_CLK + 60 * 1000), headline: 'Within 60 s', harness: 'codex' })}\n`, 'utf8');
    await writeWorkersFile('projects', {
      project: 'handoff-clock', scope: 'codex', harness: 'codex',
      workers: [{ id: 'fail-clock-60s', state: 'failed', harness: 'antigravity', where: 'here', at: iso(T_CLK - 2 * MIN) }],
    }, { nowMs: T_CLK - 2 * MIN });

    computersRoute.invalidatePresence();
    const p7h = await computersRoute.presenceKept(T_CLK);
    const aheadW = p7h.workers.items.find((x) => x.id === 'fail-clock-ahead');
    const ok60W = p7h.workers.items.find((x) => x.id === 'fail-clock-60s');
    ok(!!aheadW && aheadW.handedOff !== true, '★ clock-ahead save (> now + 60 s) does not count as leader handoff', aheadW);
    ok(!!ok60W && ok60W.handedOff === true, '★ save at exactly now + 60 s still counts as leader handoff', ok60W);

    eq(computersRoute.lastHandoffAtOf({ writtenAt: iso(T_CLK - 10 * 1000) }, T_CLK), T_CLK - 10 * 1000,
      '★ lastHandoffAtOf falls back to pair.writtenAt when saveTimes is absent');
    eq(computersRoute.lastHandoffAtOf({ writtenAt: iso(T_CLK + 61 * 1000) }, T_CLK), null,
      '★ lastHandoffAtOf rejects pair.writtenAt later than now + 60 s');

    // 7i. A save of the plan (kind: 'spec') does not clear a failed helper
    await ws.createProject('projects', 'handoff-spec');
    const T_SPEC = Date.now();
    const specPairDir = ws.resolveInsideState('projects', `handoff-spec/claude-code/${ownMachine}`);
    fs.mkdirSync(specPairDir, { recursive: true });
    fs.writeFileSync(path.join(specPairDir, ws.CURRENT_FILENAME), '# Plan saved\n', 'utf8');
    fs.writeFileSync(path.join(specPairDir, ws.JOURNAL_FILENAME), [
      JSON.stringify({ at: iso(T_SPEC - 20 * MIN), headline: 'Earlier handoff', harness: 'claude-code' }),
      JSON.stringify({ at: iso(T_SPEC - 1 * MIN), kind: 'spec', version: 2, headline: 'Plan updated', harness: 'claude-code' }),
    ].join('\n') + '\n', 'utf8');
    await writeWorkersFile('projects', {
      project: 'handoff-spec', scope: 'claude-code', harness: 'claude-code',
      workers: [{ id: 'fail-before-spec', state: 'failed', harness: 'antigravity', where: 'here', at: iso(T_SPEC - 10 * MIN) }],
    }, { nowMs: T_SPEC - 10 * MIN });

    computersRoute.invalidatePresence();
    const p7i = await computersRoute.presenceKept(T_SPEC);
    const specW = p7i.workers.items.find((x) => x.id === 'fail-before-spec');
    ok(!!specW && specW.handedOff !== true, '★ a save of the plan (kind: spec) does not set handedOff on a failed helper', specW);
  }
} finally {
  roomMod.__setRoomProbesForTest(null);
  roomMod.__resetRoomStateForTest();
  server.close();
}

console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ All W5 presence, glance & room tests passed');
