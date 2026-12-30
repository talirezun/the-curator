/**
 * src/brain/constellation-jobs.js — the map beside Ask (Constellation,
 * 2026-12-05): the background job that arranges each domain's map.
 *
 * What it may do: read a domain's link index (constellation-graph.js), compute
 * a layout in a worker thread (constellation-worker.js), and write ONE file per
 * domain under the user-data dir (constellation-cache.js). Nothing else: it
 * never writes the wiki, never calls a provider, never touches `domains/`.
 *
 * WHEN (CN-11, the C-7 pattern) — all must hold the moment a job starts:
 *   the setting is not Off; this scheduler has been up its start-up grace
 *   (the Health scan's BG_STARTUP_GRACE_MS); no job of its own running (ONE
 *   domain at a time); no mutating /api request in flight and none ended in the
 *   Health scan's BG_QUIET_MS; no wiki write registered, no app update, no
 *   backup (sync job), no running ingest-queue job, no AI comparison, no Health
 *   scan running (background or the route, for that domain); and, when the
 *   background Health scan runs in this process, its own idle gate
 *   (health-background.js idleGate) — imported, not copied.
 * While a job runs it re-checks every second; any busy signal (a write, an
 * ingest, a backup, an update, a Health scan, an AI comparison) or the setting
 * turning Off TERMINATES the worker at once; the domain is tried again later.
 * A plain request (asking a question) does not stop a job: the worker is a
 * separate thread and the answer never waits for it.
 *
 * THE UI PATH NEVER AWAITS A LAYOUT. The routes read the cache and call
 * `requestLayout(domain)`, which only marks the domain as wanted first and
 * nudges the scheduler (a timer, not awaited); the job still passes the gate.
 *
 * WHAT IT COMPUTES: no file, or more than 20% of the pages added or removed
 * since the cached layout → a full layout. Otherwise placeNew: every page
 * already on the map keeps its place, new pages are placed near their links.
 * Same pages and links (the key matches) → nothing to do.
 *
 * A TINY DOMAIN NEVER WAITS (v4.19.0, owner finding F23). Up to TINY_PAGES
 * pages the whole layout is a few milliseconds of arithmetic, far less than
 * starting the worker: `arrangeTiny` works it out at once, in the route that
 * asked, whatever else is running. Measured before this: a domain mapped while
 * it was still EMPTY and then filled with 16 pages showed an empty map, with no
 * word about it, for 180 s — its (empty) layout counted as "stale", so it
 * waited for the start-up grace and a quiet minute, and every write in the app
 * started that minute again. `hardlyMapped` is the other half of the cure: a
 * layout that holds under half of the pages is as urgent as none.
 * v4.26.0: the scheduler arranges a tiny domain the same way, without a worker (measured: about 0.2 s of CPU
 * for starting one, 5 ms for the arranging); its gate, its order and the picture are unchanged.
 *
 * Started from server.js after listen(); not in tests unless
 * CURATOR_BG_CONSTELLATION=1; never with CURATOR_NO_BG_CONSTELLATION=1.
 * Never writes to stdout.
 */
import { Worker } from 'worker_threads';
import { listDomains } from './files.js';
import { getConstellationSettings } from './config.js';
import {
  idleGate, backgroundStatus, mutationLull, BG_STARTUP_GRACE_MS, BG_QUIET_MS,
} from './health-background.js';
import { hasActiveWrites, isUpdateInProgress } from './write-registry.js';
import { getSyncJob } from './sync-job.js';
import { quietTick } from './quiet-tick.js';
import { isScanInFlight } from './health-summary.js';
import { buildDomainGraph, compareCodeUnits } from './constellation-graph.js';
import { changedFraction, computeLayout, placeNew, FULL_RELAYOUT_FRACTION, DEFAULT_SEED } from './constellation-layout.js';
import { readLayoutCache, writeLayoutCache, layoutRecord } from './constellation-cache.js';

export const JOB_TICK_MS = 60 * 1000;
export const JOB_AFTER_MS = 10 * 1000;
export const JOB_CHECK_MS = 1000;
export const JOB_TIMEOUT_MS = 15 * 60 * 1000;
export const JOB_BACKOFF_MS = 60 * 60 * 1000;
/** A domain of at most this many pages is arranged at once (about 5 ms here; tens of ms on a slow computer). */
export const TINY_PAGES = 64;

/** The kept layout holds under half of the domain's pages (or none at all): to a person, no map yet. */
export function hardlyMapped(cache, graph) {
  return !cache || cache.nodes.length < graph.nodes.length / 2;
}

/** Test servers may ask for an immediate scheduler (no grace, no quiet wait). */
function fastMode(env = process.env) {
  return env.CURATOR_CONSTELLATION_FAST === '1' && !!env.CURATOR_TEST_USER_DATA_DIR;
}
function timing(env = process.env) {
  return fastMode(env)
    ? { grace: 0, quiet: 0, after: 0, tick: 500 }
    : { grace: BG_STARTUP_GRACE_MS, quiet: BG_QUIET_MS, after: JOB_AFTER_MS, tick: JOB_TICK_MS };
}

const state = {
  startedAt: null,
  timer: null,
  running: null,          // { domain, worker, startedAt, stop(reason) }
  lastEndMs: 0,
  requested: [],          // domains the map asked for, oldest first
  backoff: new Map(),     // domain → ms until which it is skipped
  last: null,             // { domain, outcome, at }
  ticking: false,
  askedAgain: false,      // a domain was asked for while a look or a job was under way
};

function spawnWorker(workerData) {
  return new Worker(new URL('./constellation-worker.js', import.meta.url), { workerData });
}

/** The signals the gate reads. Replaceable in tests (each a function). */
const defaultSignals = {
  now: () => Date.now(),
  tinyPages: () => TINY_PAGES,
  mode: () => getConstellationSettings().mode,
  lull: (now) => mutationLull(now),
  hasActiveWrites: () => hasActiveWrites(),
  isUpdateInProgress: () => isUpdateInProgress(),
  syncRunning: () => !!(getSyncJob().running),
  ingestRunning: async () => {
    try {
      const { getActiveJob } = await import('./ingest-queue.js');
      const j = await getActiveJob();
      return !!(j && j.status === 'running');
    } catch { return false; }
  },
  aiJobRunning: async () => {
    try {
      const { anyAiComparisonRunning } = await import('./duplicate-job.js');
      return anyAiComparisonRunning();
    } catch { return false; }
  },
  healthScanRunning: () => !!backgroundStatus().running,
  scanRouteInFlight: (domain) => isScanInFlight(domain),
  healthEnabled: () => !!backgroundStatus().enabled,
  healthGate: (domain) => idleGate(domain),
  spawn: (data) => spawnWorker(data),
  timing: () => timing(),
};
let signals = { ...defaultSignals };
/** TEST-ONLY: override some signals; null restores all. */
export function __setConstellationSignalsForTest(o) { signals = o ? { ...defaultSignals, ...o } : { ...defaultSignals }; }
/** TEST-ONLY: forget all state (terminates a running worker). */
export function __resetConstellationJobsForTest() {
  stopConstellationJobs();
  Object.assign(state, { startedAt: null, running: null, lastEndMs: 0, requested: [], last: null, ticking: false, askedAgain: false });
  state.backoff.clear();
}
/** TEST-ONLY: mark the scheduler as started at `ms` without a timer. */
export function __markJobsStartedForTest(ms) { state.startedAt = ms; }

/**
 * A HARD busy signal (the wiki, a backup, an update, an ingest, a Health scan
 * or an AI comparison is working): the reason a job may neither start nor go
 * on. Null when none. Never throws.
 */
export async function busyReason(domain) {
  try {
    if (signals.hasActiveWrites()) return 'wiki-write';
    if (signals.isUpdateInProgress()) return 'update';
    if (signals.syncRunning()) return 'backup';
    if (await signals.ingestRunning()) return 'ingest';
    if (await signals.aiJobRunning()) return 'ai-comparison';
    if (signals.healthScanRunning()) return 'health-scan';
    if (domain && signals.scanRouteInFlight(domain)) return 'health-scan';
    return null;
  } catch {
    return 'unknown';
  }
}

/**
 * Why a job may not start now (null when it may). Never throws.
 * `urgent`: a domain the map ASKED for that has no
 * layout at all — the person is looking at an empty map. Only the hard busy
 * signals hold it (a wiki write, a backup, an update, an ingest, an AI
 * comparison, a Health scan, Off); the start-up grace, the quiet window after
 * a request (every Ask is one) and Health's soft answers do not.
 * @returns {Promise<null|'off'|'running'|'starting'|'recent-activity'|'busy'>}
 */
export async function jobGate(domain, { urgent = false } = {}) {
  try {
    const now = signals.now();
    const t = signals.timing();
    if (signals.mode() === 'off') return 'off';
    if (state.running) return 'running';
    if (urgent) {
      if (await busyReason(domain)) return 'busy';
      if (signals.healthEnabled()) {
        const g = await signals.healthGate(domain);
        if (g === 'busy' || g === 'running') return 'busy';
      }
      return null;
    }
    if (state.startedAt === null || now - state.startedAt < t.grace) return 'starting';
    if (state.lastEndMs && now - state.lastEndMs < t.after) return 'recent-activity';
    const l = signals.lull(now);
    if (l.inFlight > 0 || l.sinceMs < t.quiet) return 'recent-activity';
    if (await busyReason(domain)) return 'busy';
    if (signals.healthEnabled()) {
      const g = await signals.healthGate(domain);
      if (g === 'busy' || g === 'running') return 'busy';
      if (g && t.grace > 0) return g;   // 'starting' | 'recent-activity' (fast test mode ignores these two)
    }
    return null;
  } catch {
    return 'busy';
  }
}

function nudge() {
  const h = setTimeout(() => { tick().catch(() => {}); }, 0);
  if (typeof h.unref === 'function') h.unref();
}

/** Mark a domain as wanted by the map and nudge the scheduler. Never awaits a layout.
 *  again: the person pressed Try again — a failed layout's hour of rest ends. */
export function requestLayout(domain, { again = false } = {}) {
  if (typeof domain !== 'string' || !domain) return;
  if (again) state.backoff.delete(domain);
  if (!state.requested.includes(domain)) state.requested.push(domain);
  if (state.requested.length > 64) state.requested.shift();
  if (!state.timer) return;
  // asked while a look or a job is under way: look again when it ends (the ask was lost, and the
  // map waited for the next one, up to 30 s later)
  if (state.ticking || state.running) state.askedAgain = true; else nudge();
}

/** The last try at this domain failed and it rests before the next one. */
export function layoutFailed(domain) {
  const until = state.backoff.get(domain);
  return !!(until && until > signals.now());
}

/** A small graph's layout, on this thread: the same full-or-place rule and seed as the worker. */
function tinyRecord(domain, graph, cache) {
  const plan = planJob(graph, cache);
  const positions = plan.mode === 'place' ? placeNew(cache, graph, { seed: DEFAULT_SEED }).positions : computeLayout(graph, { seed: DEFAULT_SEED });
  const record = layoutRecord(domain, graph, positions, { kind: plan.mode === 'place' ? 'placed' : 'full', basisKey: plan.mode === 'place' ? (cache.basisKey || cache.key) : graph.key });
  return { record, mode: plan.mode };
}

/**
 * A tiny domain's layout, worked out now → the record (written to the cache), or null: Off,
 * too many pages, or the file could not be written (then the job's way, and its words, apply).
 * The same full-or-place rule and seed as the job, so the picture is the same one.
 */
export async function arrangeTiny(domain, graph, cache) {
  if (graph.nodes.length > TINY_PAGES || signals.mode() === 'off') return null;
  const { record } = tinyRecord(domain, graph, cache);
  try { await writeLayoutCache(domain, record); } catch (err) {
    process.stderr.write(`[constellation] ${domain}: the arranged map could not be kept (${err && err.code ? err.code : 'error'})\n`);
  }
  return record;
}

/** 'arranging' while a worker runs for `domain`; else null. */
export function jobStateFor(domain) {
  return state.running && state.running.domain === domain ? 'arranging' : null;
}

/** Domains whose cached layout is missing or stale, the map's requests first. */
export async function jobCandidates() {
  let domains;
  try { domains = await listDomains(); } catch { return []; }
  const now = signals.now();
  const out = [];
  for (const d of [...domains].sort(compareCodeUnits)) {
    const until = state.backoff.get(d);
    if (until && until > now) continue;
    let graph;
    try { graph = await buildDomainGraph(d); } catch { continue; }
    const cache = await readLayoutCache(d);
    if (cache && cache.key === graph.key) continue;
    // asked for AND no layout (or next to none) first: a stale domain asked
    // for earlier must never hold up the one the person is looking at, empty
    const asked = state.requested.includes(d);
    out.push({ domain: d, graph, cache, rank: asked ? (hardlyMapped(cache, graph) ? -1 : 0) : (cache ? 2 : 1), req: state.requested.indexOf(d) });
  }
  out.sort((a, b) => a.rank - b.rank || (a.rank <= 0 ? a.req - b.req : compareCodeUnits(a.domain, b.domain)));
  return out;
}

/** Decide full vs place for a graph against its cached layout. */
export function planJob(graph, cache) {
  if (!cache || !cache.nodes.length) return { mode: 'full' };
  const frac = changedFraction(cache.nodes.map((n) => n.path), graph.nodes.map((n) => n.path));
  if (frac > FULL_RELAYOUT_FRACTION) return { mode: 'full', changed: frac };
  return { mode: 'place', changed: frac };
}

/**
 * Run one domain's job in a worker. Resolves { outcome, ... }:
 * 'written' | 'stopped' (busy/off; tried again later) | 'failed' (backed off).
 */
async function runJob({ domain, graph, cache }) {
  const plan = planJob(graph, cache);
  const workerData = {
    mode: plan.mode,
    graph: { nodes: graph.nodes.map((n) => ({ path: n.path })), edges: graph.edges },
    prev: plan.mode === 'place' ? { nodes: cache.nodes.map(({ path, x, y, z }) => ({ path, x, y, z })) } : null,
    seed: DEFAULT_SEED,
  };
  const startedAt = signals.now();
  let worker;
  try { worker = signals.spawn(workerData); } catch (err) {
    return { outcome: 'failed', reason: String(err && err.message) };
  }
  return new Promise((resolve) => {
    let settled = false;
    let checking = false;
    const finish = (r) => {
      if (settled) return;
      settled = true;
      clearInterval(watch);
      if (state.running && state.running.worker === worker) state.running = null;
      try { worker.removeAllListeners(); } catch { /* fine */ }
      resolve(r);
    };
    const stop = (reason) => {
      try { worker.terminate(); } catch { /* fine */ }
      finish({ outcome: 'stopped', reason });
    };
    state.running = { domain, worker, startedAt, stop };
    const watch = setInterval(async () => {
      if (settled || checking) return;
      checking = true;
      try {
        if (signals.mode() === 'off') return stop('off');
        const b = await busyReason(domain);
        if (b) return stop(b);
        if (signals.now() - startedAt > JOB_TIMEOUT_MS) {
          try { worker.terminate(); } catch { /* fine */ }
          return finish({ outcome: 'failed', reason: 'timeout' });
        }
      } finally { checking = false; }
    }, JOB_CHECK_MS);
    if (typeof watch.unref === 'function') watch.unref();
    let received = false;
    worker.on('message', async (msg) => {
      if (settled || received) return;
      received = true;   // the worker exits right after it answers: 'exit' must not win the race
      if (!msg || !msg.ok || !Array.isArray(msg.positions) || msg.positions.length !== 3 * graph.nodes.length) {
        try { worker.terminate(); } catch { /* fine */ }
        return finish({ outcome: 'failed', reason: (msg && msg.error) || 'bad-result' });
      }
      // The setting may have turned Off while the worker ran: Off writes nothing.
      if (signals.mode() === 'off') { try { worker.terminate(); } catch { /* fine */ } return finish({ outcome: 'stopped', reason: 'off' }); }
      try {
        const record = layoutRecord(domain, graph, msg.positions, {
          kind: plan.mode === 'place' ? 'placed' : 'full',
          basisKey: plan.mode === 'place' ? (cache.basisKey || cache.key) : graph.key,
        });
        await writeLayoutCache(domain, record);
        finish({ outcome: 'written', mode: plan.mode, ms: msg.ms });
      } catch (err) {
        finish({ outcome: 'failed', reason: String(err && err.message) });
      }
      try { worker.terminate(); } catch { /* fine */ }
    });
    worker.on('error', (err) => { if (!received) finish({ outcome: 'failed', reason: String(err && err.message) }); });
    worker.on('exit', (code) => { if (!received) finish({ outcome: 'failed', reason: 'exited without an answer (' + code + ')' }); });
  });
}

/** One tick: at most one domain. Returns what happened (for tests). */
export async function tick() {
  if (state.running || state.ticking) return { domain: null, why: 'running' };
  state.ticking = true;
  try {
    if (signals.mode() === 'off') return { domain: null, why: 'off' };
    const cands = await jobCandidates();
    if (!cands.length) { state.requested = []; return { domain: null, why: 'nothing' }; }
    const c = cands[0];
    const gate = await jobGate(c.domain, { urgent: c.rank === -1 });
    if (gate) return { domain: null, why: gate };
    let r;
    if (c.graph.nodes.length <= signals.tinyPages()) {   // an empty one too
      try {
        const { record, mode } = tinyRecord(c.domain, c.graph, c.cache);
        await writeLayoutCache(c.domain, record);
        r = { outcome: 'written', mode };
      } catch (err) { r = { outcome: 'failed', reason: String(err && err.message) }; }
    } else {
      r = await runJob(c);
    }
    state.lastEndMs = signals.now();
    state.last = { domain: c.domain, outcome: r.outcome, at: new Date(state.lastEndMs).toISOString() };
    if (r.outcome === 'written') state.requested = state.requested.filter((d) => d !== c.domain);
    if (r.outcome === 'failed') {
      state.backoff.set(c.domain, signals.now() + JOB_BACKOFF_MS);
      process.stderr.write(`[constellation] ${c.domain}: layout failed (${r.reason})\n`);
    }
    return { domain: c.domain, ...r };
  } finally {
    state.ticking = false;
    if (state.askedAgain) { state.askedAgain = false; if (state.timer) nudge(); }
  }
}

/** Terminate a running worker (the setting turned Off, or the app stops). */
export function stopRunningJob(reason = 'off') {
  if (state.running && typeof state.running.stop === 'function') state.running.stop(reason);
}

export function jobsStatus() {
  return {
    enabled: state.timer !== null,
    running: state.running ? state.running.domain : null,
    requested: [...state.requested],
    last: state.last,
  };
}

export function constellationJobsWanted(env = process.env) {
  if (env.CURATOR_NO_BG_CONSTELLATION === '1') return false;
  if (env.CURATOR_BG_CONSTELLATION === '1') return true;
  if (env.CURATOR_TEST_USER_DATA_DIR || env.NODE_ENV === 'test') return false;
  return true;
}

export function startConstellationJobs({ env = process.env } = {}) {
  if (state.timer || !constellationJobsWanted(env)) return false;
  state.startedAt = signals.now();
  const look = quietTick(tick, { asked: () => state.requested.length > 0 });
  state.timer = setInterval(() => { look().catch(() => {}); }, timing(env).tick);
  if (typeof state.timer.unref === 'function') state.timer.unref();
  return true;
}

export function stopConstellationJobs() {
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
  stopRunningJob('stopped');
}
