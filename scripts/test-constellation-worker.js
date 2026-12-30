#!/usr/bin/env node
/**
 * test-constellation-worker.js — the map beside Ask (Constellation, 2026-12-05):
 * the background layout job, src/brain/constellation-jobs.js +
 * constellation-worker.js (T11).
 *
 *   §1 The gate: every hard busy signal ALONE (a wiki write, an app update, a
 *      backup, an ingest, an AI comparison, a Health scan in the background or
 *      on the route) keeps a job from starting — the REAL write registry, the
 *      REAL update flag and the REAL mutating-request counter included; the
 *      Health scan's own idle gate is honoured when it runs; Off; start-up grace.
 *   §2 A real worker thread arranges a missing domain and writes its cache;
 *      a small change is PLACED (every old page keeps its exact place); a big
 *      change is a full layout; nothing to do once ready.
 *   §3 One domain at a time: while one job runs, a tick starts no other.
 *   §4 A job that is running is TERMINATED when a busy signal appears or the
 *      setting turns Off; nothing is written; the domain is tried again later.
 *   §5 The UI path never awaits a layout: the layout route answers 202 at once
 *      while a job hangs, and spawns nothing itself.
 *   §6 Started only when wanted (env), never in tests unless asked.
 *
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR + a domains override, fake HOME.
 */
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { Worker } from 'node:worker_threads';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'cst-worker-')));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.HOME = path.join(TMP, 'home');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });
const DOMAINS = path.join(TMP, 'domains');
mkdirSync(DOMAINS);

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const { writeSyntheticDomain } = await import('./fixtures/constellation/brain.mjs');
const jobs = await import('../src/brain/constellation-jobs.js');
const cache = await import('../src/brain/constellation-cache.js');
const wr = await import('../src/brain/wiki-read.js');
const reg = await import('../src/brain/write-registry.js');
const bg = await import('../src/brain/health-background.js');
const { default: router } = await import('../src/routes/constellation.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Wait until a job is RUNNING (a worker spawned), up to 10 s — never a fixed sleep (a fixed sleep failed under load). */
async function untilRunning() { const t = Date.now(); while (!jobs.jobsStatus().running && Date.now() - t < 10000) await sleep(5); }

let clock = 2_000_000_000;
let spawned = 0;
const realSpawn = (data) => { spawned++; return new Worker(new URL('../src/brain/constellation-worker.js', import.meta.url), { workerData: data }); };

const quiet = {
  now: () => clock,
  mode: () => 'auto',
  lull: () => ({ inFlight: 0, sinceMs: Infinity }),
  hasActiveWrites: () => false, isUpdateInProgress: () => false, syncRunning: () => false,
  ingestRunning: async () => false, aiJobRunning: async () => false,
  healthScanRunning: () => false, scanRouteInFlight: () => false,
  healthEnabled: () => false, healthGate: async () => null,
  timing: () => ({ grace: 120_000, quiet: 60_000, after: 0, tick: 60_000 }),
  spawn: realSpawn,
};
function fresh(over = {}) {
  jobs.__resetConstellationJobsForTest();
  jobs.__setConstellationSignalsForTest({ ...quiet, ...over });
  jobs.__markJobsStartedForTest(clock - 120_001);
}

/** A fake worker that never answers until told; records terminate(). */
function hangingSpawn(log) {
  return () => {
    spawned++;
    const w = new EventEmitter();
    w.terminated = false;
    w.terminate = () => { w.terminated = true; log.push('terminate'); return Promise.resolve(0); };
    log.push('spawn');
    log.worker = w;
    return w;
  };
}

writeSyntheticDomain(DOMAINS, 'alpha', 150, { seed: 1 });
writeSyntheticDomain(DOMAINS, 'beta', 90, { seed: 2 });

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 the gate');
fresh();
ok(await jobs.jobGate('alpha') === null, 'all quiet: the gate opens');
const blockers = {
  'a wiki write': { hasActiveWrites: () => true },
  'an app update': { isUpdateInProgress: () => true },
  'a backup (sync job)': { syncRunning: () => true },
  'an ingest': { ingestRunning: async () => true },
  'an AI comparison': { aiJobRunning: async () => true },
  'a background Health scan': { healthScanRunning: () => true },
  'a Health scan on the route for this domain': { scanRouteInFlight: (d) => d === 'alpha' },
};
for (const [label, o] of Object.entries(blockers)) {
  fresh(o);
  ok(await jobs.jobGate('alpha') === 'busy', `${label} alone closes the gate`);
  ok(typeof await jobs.busyReason('alpha') === 'string', `${label} is a hard busy reason (it also stops a running job)`);
}
fresh({ lull: () => ({ inFlight: 1, sinceMs: 0 }) });
ok(await jobs.jobGate('alpha') === 'recent-activity', 'a mutating request in flight closes the gate');
fresh({ lull: () => ({ inFlight: 0, sinceMs: 5_000 }) });
ok(await jobs.jobGate('alpha') === 'recent-activity', 'one that ended < the quiet window ago closes it');
fresh({ mode: () => 'off' });
ok(await jobs.jobGate('alpha') === 'off', 'the setting Off closes it');
// urgent: a domain the map asked for with no layout yet
fresh({ lull: () => ({ inFlight: 0, sinceMs: 5_000 }) });
ok(await jobs.jobGate('alpha', { urgent: true }) === null, '★ urgent: the quiet window after a request (every Ask) does not hold a map the person is waiting for');
jobs.__resetConstellationJobsForTest(); jobs.__setConstellationSignalsForTest(quiet); jobs.__markJobsStartedForTest(clock - 1000);
ok(await jobs.jobGate('alpha', { urgent: true }) === null, '★ urgent: nor the start-up grace');
fresh({ hasActiveWrites: () => true });
ok(await jobs.jobGate('alpha', { urgent: true }) === 'busy', '★ urgent: a hard busy signal still holds it');
fresh({ mode: () => 'off' });
ok(await jobs.jobGate('alpha', { urgent: true }) === 'off', 'urgent: Off still holds it');
fresh({ healthEnabled: () => true, healthGate: async () => 'busy' });
ok(await jobs.jobGate('alpha', { urgent: true }) === 'busy', 'urgent: the Health scan\'s busy still holds it');
jobs.__resetConstellationJobsForTest();
jobs.__setConstellationSignalsForTest(quiet);
jobs.__markJobsStartedForTest(clock - 1000);
ok(await jobs.jobGate('alpha') === 'starting', 'the start-up grace closes it');
fresh({ healthEnabled: () => true, healthGate: async () => 'busy' });
ok(await jobs.jobGate('alpha') === 'busy', 'the Health scan\'s own idle gate is honoured when it runs (busy)');
fresh({ healthEnabled: () => true, healthGate: async () => 'running' });
ok(await jobs.jobGate('alpha') === 'busy', '… and its running scan');
fresh({ healthEnabled: () => true, healthGate: async () => 'starting' });
ok(await jobs.jobGate('alpha') === 'starting', '… and its start-up grace');
fresh({ healthEnabled: () => false, healthGate: async () => 'busy' });
ok(await jobs.jobGate('alpha') === null, 'CONTROL: its gate is not read when the Health scan is not running here');
// The REAL signals, not overrides.
jobs.__setConstellationSignalsForTest({ now: () => clock, mode: () => 'auto', healthEnabled: () => false, timing: quiet.timing, spawn: realSpawn });
jobs.__markJobsStartedForTest(clock - 120_001);
bg.__resetBackgroundForTest();
ok(await jobs.jobGate('alpha') === null, 'real signals, all quiet: open');
const release = reg.registerWrite('alpha', 'ingest');
ok(await jobs.jobGate('alpha') === 'busy', 'a REAL registered wiki write closes it');
release();
ok(await jobs.jobGate('alpha') === null, 'and its release opens it again');
reg.beginUpdate();
ok(await jobs.jobGate('alpha') === 'busy', 'a REAL app update closes it');
reg.endUpdate();
bg.noteMutatingRequestStart();
ok(await jobs.jobGate('alpha') === 'recent-activity', 'a REAL mutating request (the server\'s counter) closes it');
bg.noteMutatingRequestEnd();
bg.__resetBackgroundForTest();

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 a real worker arranges, places and stays put');
fresh();
spawned = 0;
const c1 = await jobs.jobCandidates();
ok(c1.map((c) => c.domain).join(',') === 'alpha,beta', 'both domains need a layout, by name', c1.map((c) => c.domain));
const t1 = await jobs.tick();
ok(t1.domain === 'alpha' && t1.outcome === 'written' && t1.mode === 'full', 'the first tick arranges alpha in full', JSON.stringify(t1));
ok(spawned === 1, 'in one worker thread', spawned);
const a1 = await cache.readLayoutCache('alpha');
ok(a1 && a1.kind === 'full' && a1.nodes.length === 150, 'alpha\'s cache is written and valid');
ok(!(await cache.readLayoutCache('beta')), 'beta waits for the next tick (one domain per tick)');
const t2 = await jobs.tick();
ok(t2.domain === 'beta' && t2.outcome === 'written', 'the next tick arranges beta');
const t3 = await jobs.tick();
ok(t3.domain === null && t3.why === 'nothing', 'then there is nothing to do', JSON.stringify(t3));
// A small change: placed, old pages exactly where they were.
const W = path.join(DOMAINS, 'alpha', 'wiki');
const firstEntity = readdirSync(path.join(W, 'entities'))[0].replace(/\.md$/, '');
for (let i = 0; i < 5; i++) writeFileSync(path.join(W, 'concepts', `fresh-${i}.md`), `# Fresh ${i}\n\n- [[${firstEntity}]]\n`);
wr.__clearWikiReadCache('alpha');
const t4 = await jobs.tick();
ok(t4.domain === 'alpha' && t4.mode === 'place', 'five new pages are PLACED, not a full layout', JSON.stringify(t4));
const a2 = await cache.readLayoutCache('alpha');
const before = new Map(a1.nodes.map((n) => [n.path, [n.x, n.y, n.z]]));
let moved = 0;
for (const n of a2.nodes) { const b = before.get(n.path); if (b && (b[0] !== n.x || b[1] !== n.y || b[2] !== n.z)) moved++; }
ok(moved === 0 && a2.nodes.length === a1.nodes.length + 5, 'every page already on the map kept its exact place', `${moved} moved`);
ok(a2.kind === 'placed' && a2.basisKey === a1.key, 'the record says placed, from the full layout\'s key');
// A big change: a full layout again.
for (let i = 0; i < 60; i++) writeFileSync(path.join(W, 'concepts', `wave-${i}.md`), `# Wave ${i}\n`);
wr.__clearWikiReadCache('alpha');
const t5 = await jobs.tick();
ok(t5.domain === 'alpha' && t5.mode === 'full', 'more than 20% new pages: a full layout', JSON.stringify(t5));

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 one domain at a time');
{
  writeFileSync(path.join(DOMAINS, 'beta', 'wiki', 'concepts', 'nudge.md'), '# Nudge\n');
  writeFileSync(path.join(W, 'concepts', 'nudge.md'), '# Nudge\n');
  wr.__clearWikiReadCache();
  const log = [];
  fresh({ spawn: hangingSpawn(log) });
  spawned = 0;
  const first = jobs.tick();
  await untilRunning();
  ok(jobs.jobsStatus().running !== null, 'a job is running');
  const second = await jobs.tick();
  ok(second.why === 'running' && spawned === 1, 'a second tick starts nothing while it runs', JSON.stringify(second));
  ok(await jobs.jobGate('beta') === 'running', 'the gate says running for every other domain');
  jobs.stopRunningJob('test');
  const r = await first;
  ok(r.outcome === 'stopped', 'the hung job was stopped', JSON.stringify(r));
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 a busy signal or Off terminates a running job; nothing is written');
for (const [label, over] of [['a wiki write', { hasActiveWrites: () => true }], ['an ingest', { ingestRunning: async () => true }], ['a backup', { syncRunning: () => true }], ['the setting turning Off', { mode: () => 'off' }]]) {
  const log = [];
  let flip = false;
  const sig = { spawn: hangingSpawn(log) };
  for (const [k, fn] of Object.entries(over)) sig[k] = (...a) => (flip ? fn(...a) : quiet[k](...a));
  fresh(sig);
  const before = await cache.readLayoutCache('alpha');
  const p = jobs.tick();
  await untilRunning();
  ok(log.includes('spawn') && !log.includes('terminate'), `${label}: CONTROL — the job runs while all is quiet`);
  flip = true;
  const r = await Promise.race([p, sleep(4000).then(() => ({ outcome: 'timeout' }))]);
  ok(r.outcome === 'stopped', `${label}: the job stops within a few seconds`, JSON.stringify(r));
  ok(log.includes('terminate'), `${label}: the worker thread is terminated`);
  const after = await cache.readLayoutCache('alpha');
  ok(JSON.stringify(after) === JSON.stringify(before), `${label}: nothing is written`);
  ok(jobs.jobsStatus().running === null, `${label}: nothing is left running`);
}
{
  // Off while the worker ANSWERS: the answer arrives
  // after the setting turned Off and before the 1 s watch notices — nothing is written.
  const log = [];
  let off = false;
  fresh({ spawn: hangingSpawn(log), mode: () => (off ? 'off' : 'auto') });
  const p = jobs.tick();
  await untilRunning();
  const running = jobs.jobsStatus().running;
  ok(!!running && log.includes('spawn'), 'Off-at-answer: CONTROL — a job runs', running);
  const cg = await import('../src/brain/constellation-graph.js');
  wr.__clearWikiReadCache(running);
  const g = await cg.buildDomainGraph(running);
  const before = await cache.readLayoutCache(running);
  off = true;
  log.worker.emit('message', { ok: true, positions: new Array(3 * g.nodes.length).fill(0), ms: 1 });
  const r = await p;
  ok(r.outcome === 'stopped' && r.reason === 'off', '★ Off-at-answer: the job ends as stopped (off)', JSON.stringify(r));
  ok(JSON.stringify(await cache.readLayoutCache(running)) === JSON.stringify(before), '★ Off-at-answer: nothing is written');
}
{
  // Off before a tick: no worker at all.
  const log = [];
  fresh({ mode: () => 'off', spawn: hangingSpawn(log) });
  const r = await jobs.tick();
  ok(r.why === 'off' && log.length === 0, 'Off: a tick spawns no worker', JSON.stringify(r));
}

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 the UI path never awaits a layout');
{
  writeSyntheticDomain(DOMAINS, 'gamma', 80, { seed: 9 });
  const log = [];
  fresh({ spawn: hangingSpawn(log) });
  spawned = 0;
  const app = express();
  app.use('/api/constellation', router);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}/api/constellation`;
  const t0 = Date.now();
  const res = await fetch(`${base}/gamma/layout`, { signal: AbortSignal.timeout(5000) }).catch(() => ({ status: 0, json: async () => ({}) }));
  const ms = Date.now() - t0;
  const body = await res.json();
  ok(res.status === 202 && body.ready === false && body.state === 'queued', 'no layout yet: 202 queued', JSON.stringify(body));
  ok(ms < 1500, 'answered at once', `${ms} ms`);
  ok(spawned === 0, 'the route spawned no worker (the scheduler does, gated)', spawned);
  ok(jobs.jobsStatus().requested.includes('gamma'), 'the route asked for gamma first');
  // While a job hangs on gamma, the route still answers at once.
  const job = jobs.tick();
  await untilRunning();
  ok(jobs.jobsStatus().running === 'gamma', 'the requested domain is arranged first');
  const t1b = Date.now();
  const res2 = await fetch(`${base}/gamma/layout`, { signal: AbortSignal.timeout(5000) }).catch(() => ({ status: 0, json: async () => ({}) }));
  const b2 = await res2.json();
  ok(res2.status === 202 && b2.state === 'arranging' && Date.now() - t1b < 1500, 'while it arranges, the route answers 202 arranging at once', JSON.stringify(b2));
  const st = await (await fetch(`${base}/status`, { signal: AbortSignal.timeout(5000) }).catch(() => ({ json: async () => ({ domains: [] }) }))).json();
  ok((st.domains.find((d) => d.domain === 'gamma') || {}).state === 'arranging', 'status says arranging');
  jobs.stopRunningJob('test');
  await job;
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
}

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 started only when wanted');
{
  ok(jobs.constellationJobsWanted({}) === true, 'production: wanted');
  ok(jobs.constellationJobsWanted({ CURATOR_TEST_USER_DATA_DIR: '/x' }) === false, 'tests: quiet unless asked');
  ok(jobs.constellationJobsWanted({ CURATOR_TEST_USER_DATA_DIR: '/x', CURATOR_BG_CONSTELLATION: '1' }) === true, 'a test may ask');
  ok(jobs.constellationJobsWanted({ CURATOR_NO_BG_CONSTELLATION: '1', CURATOR_BG_CONSTELLATION: '1' }) === false, 'NO wins');
  jobs.__resetConstellationJobsForTest();
  jobs.__setConstellationSignalsForTest(null);
  ok(jobs.startConstellationJobs() === false && jobs.jobsStatus().enabled === false, 'this test process (isolated) starts no scheduler');
}

// ── §7 ───────────────────────────────────────────────────────────────────
section('§7 a domain the map asked for with no layout yet is arranged at once (real timing, not the fast mode)');
{
  writeSyntheticDomain(DOMAINS, 'waiting', 60, { seed: 13 });
  // the person is chatting: a request ended 5 s ago, the app started 1 s ago
  jobs.__resetConstellationJobsForTest();
  jobs.__setConstellationSignalsForTest({ ...quiet, lull: () => ({ inFlight: 0, sinceMs: 5_000 }), spawn: realSpawn });
  jobs.__markJobsStartedForTest(clock - 1000);
  // every other domain is arranged, so the map's domain is the only candidate
  for (const d of ['alpha', 'beta', 'gamma']) { const g2 = await (await import('../src/brain/constellation-graph.js')).buildDomainGraph(d); if (!(await cache.readLayoutCache(d)) || (await cache.readLayoutCache(d)).key !== g2.key) await cache.writeLayoutCache(d, cache.layoutRecord(d, g2, new Array(3 * g2.nodes.length).fill(0), { kind: 'full' })); }
  const t0 = await jobs.tick();
  ok(t0.domain === null && (t0.why === 'starting' || t0.why === 'recent-activity'), 'CONTROL: not asked for, it waits for a quiet moment', JSON.stringify(t0));
  jobs.requestLayout('waiting');
  spawned = 0;
  const t1 = await jobs.tick();
  ok(spawned === 0 && t1.mode === 'full', '★ v4.26.0: 60 pages are arranged without starting a worker (0.2 s of CPU for 5 ms of arithmetic)', { spawned, t1 });
  ok(t1.domain === 'waiting' && t1.outcome === 'written', '★ asked for by the map, it is arranged now (only hard busy signals hold it)', JSON.stringify(t1));
  ok(!!(await cache.readLayoutCache('waiting')), 'its layout exists');
  {
    const gw = await (await import('../src/brain/constellation-graph.js')).buildDomainGraph('waiting');
    const viaWorker = await new Promise((resolve, reject) => { const w = realSpawn({ mode: 'full', graph: { nodes: gw.nodes.map((n) => ({ path: n.path })), edges: gw.edges }, prev: null, seed: 0x5eed0001 }); w.once('message', resolve); w.once('error', reject); });
    const here = (await cache.readLayoutCache('waiting')).nodes;
    ok(viaWorker.ok && here.length === 60 && here.every((n, i) => n.x === viaWorker.positions[3 * i] && n.y === viaWorker.positions[3 * i + 1] && n.z === viaWorker.positions[3 * i + 2]), 'and it is exactly the picture a worker would have made');
  }

  // R3: a STALE domain asked for earlier never holds up an empty one asked for after it
  writeSyntheticDomain(DOMAINS, 'empty-now', 40, { seed: 17 });
  writeFileSync(path.join(DOMAINS, 'alpha', 'wiki', 'concepts', 'stale-maker.md'), '# Stale maker\n');
  wr.__clearWikiReadCache();
  jobs.__resetConstellationJobsForTest();
  jobs.__setConstellationSignalsForTest({ ...quiet, lull: () => ({ inFlight: 0, sinceMs: 5_000 }), spawn: realSpawn });
  jobs.__markJobsStartedForTest(clock - 1000);
  jobs.requestLayout('alpha');       // stale (it has a layout), asked first
  jobs.requestLayout('empty-now');   // no layout, asked second
  const order = (await jobs.jobCandidates()).map((c) => c.domain);
  ok(order[0] === 'empty-now', '★ R3: the asked domain with no layout comes first, before a stale one asked earlier', order.join(','));
  ok(await jobs.jobGate('alpha', { urgent: false }) === 'starting' || await jobs.jobGate('alpha') === 'recent-activity', 'a stale domain is not urgent: it waits for a quiet moment');
  const t3 = await jobs.tick();
  ok(t3.domain === 'empty-now' && t3.outcome === 'written', '★ R3: while the person chats, the empty asked domain is arranged at once', JSON.stringify(t3));
  const t4 = await jobs.tick();
  ok(t4.domain === null, 'R3: the stale one still waits for quiet (it is not urgent)', JSON.stringify(t4));
}

section('§8 v4.19.0 (F23): mapped while empty; an ask is never lost');
{
  writeSyntheticDomain(DOMAINS, 'was-empty', 100, { seed: 23 }); wr.__clearWikiReadCache();
  const g = await (await import('../src/brain/constellation-graph.js')).buildDomainGraph('was-empty');
  await cache.writeLayoutCache('was-empty', cache.layoutRecord('was-empty', { ...g, nodes: [], edges: [], degree: [], hub: [], linksIn: [], key: 'the-empty-domain' }, [], { kind: 'full' }));
  jobs.__resetConstellationJobsForTest();
  jobs.__setConstellationSignalsForTest({ ...quiet, lull: () => ({ inFlight: 0, sinceMs: 5_000 }), spawn: realSpawn });
  jobs.__markJobsStartedForTest(clock - 1000);
  jobs.requestLayout('was-empty');
  const t = await jobs.tick();
  ok(t.domain === 'was-empty' && t.outcome === 'written' && (await cache.readLayoutCache('was-empty')).nodes.length === 100, '★ a domain mapped while it was empty and then filled is arranged at once, not after a quiet minute', JSON.stringify(t));
  // asked for while the scheduler is busy with another: it looks again as soon as that ends
  writeSyntheticDomain(DOMAINS, 'first-one', 100, { seed: 29 }); writeSyntheticDomain(DOMAINS, 'second-one', 100, { seed: 31 }); wr.__clearWikiReadCache();
  jobs.__resetConstellationJobsForTest();
  jobs.__setConstellationSignalsForTest({ ...quiet, spawn: realSpawn });
  ok(jobs.startConstellationJobs({ env: { CURATOR_BG_CONSTELLATION: '1' } }) === true, 'the real scheduler, real timing (a look a minute)');
  jobs.requestLayout('first-one');
  for (let i = 0; i < 200 && !jobs.jobsStatus().running; i++) await new Promise((r) => setTimeout(r, 5));
  jobs.requestLayout('second-one');
  const t0 = Date.now(); while (Date.now() - t0 < 8000 && !(await cache.readLayoutCache('second-one'))) await new Promise((r) => setTimeout(r, 40));
  ok(!!(await cache.readLayoutCache('second-one')), '★ asked for while another was arranged: done right after it, not a minute later (' + (Date.now() - t0) + ' ms)');
}

jobs.__resetConstellationJobsForTest();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
