/**
 * src/brain/health-background.js — v4.12.0 (C-7): Home's "Not checked" domains
 * get their free, local Health scan in the background.
 *
 * What it may do: run scanAndRecord (health-summary.js) — the SAME path the
 * scan route runs — for ONE domain at a time, writing only the kept summary
 * (user data, never synced). It never fixes, never calls a provider, never
 * bypasses the scan cache, never touches a read-only mirror.
 *
 * When (all must hold the moment a scan starts — the idle gate):
 *   the app has been up ≥ 120 s; no mutating /api request in flight and none
 *   ended in the last 60 s; no wiki write registered (hasActiveWrites); no sync
 *   job; no running ingest-queue job; no app update; no compare-all run; no
 *   Health scan route in flight for that domain.
 * Cadence: a 60 s timer (unref'd; it skips a look when nothing changed since one
 * that found nothing, quiet-tick.js); one domain per tick; ≥ 60 s after a scan;
 * never two at once; a scan that throws, or is not recorded, backs its domain
 * off for 1 h. No AI comparison may be running (duplicate-job.js).
 * Candidates: listDomains() minus mirrors, whose kept summary is missing,
 * stale, or lacks `choices`; oldest scannedAt first.
 *
 * Started from server.js after listen(); not in tests unless CURATOR_BG_HEALTH=1;
 * never when CURATOR_NO_BG_HEALTH=1.
 */
import { listDomains, isDomainReadonly } from './files.js';
import { readHealthSummaries, scanAndRecord, isScanInFlight } from './health-summary.js';
import { hasActiveWrites, isUpdateInProgress } from './write-registry.js';
import { getSyncJob } from './sync-job.js';
import { quietTick } from './quiet-tick.js';

export const BG_TICK_MS = 60 * 1000;
export const BG_STARTUP_GRACE_MS = 120 * 1000;
export const BG_QUIET_MS = 60 * 1000;
export const BG_AFTER_SCAN_MS = 60 * 1000;
export const BG_BACKOFF_MS = 60 * 60 * 1000;

// ── The mutating-request lull (fed by server.js's tiny middleware) ───────────
let _inFlight = 0;
let _lastMutationAt = 0;
export function noteMutatingRequestStart(now = Date.now()) { _inFlight++; _lastMutationAt = now; }
export function noteMutatingRequestEnd(now = Date.now()) { _inFlight = Math.max(0, _inFlight - 1); _lastMutationAt = now; }
export function mutationLull(now = Date.now()) { return { inFlight: _inFlight, sinceMs: _lastMutationAt ? now - _lastMutationAt : Infinity }; }

// ── State ───────────────────────────────────────────────────────────────────
const state = {
  startedAt: null,
  timer: null,
  running: null,        // domain being scanned now
  lastAt: null,         // ISO of the last finished background scan
  lastEndMs: 0,
  waiting: null,        // candidates left at the last look (int) or null
  paused: null,         // 'busy' | 'recent-activity' | null
  backoff: new Map(),   // domain → ms until which it is skipped
};

/** The signals the gate reads. Replaceable in tests (each a function). */
const defaultSignals = {
  now: () => Date.now(),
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
  compareAllRunning: async (domain) => {
    try {
      const { compareAllStatus } = await import('./duplicate-job.js');
      const s = await compareAllStatus(domain);
      return !!(s && (s.live || s.runningElsewhere));
    } catch { return false; }
  },
  // The AI-job idle check (CONTRACT §6, audit L10): no compare-all pass in
  // ANY domain and no short semantic scan — even one whose request has
  // closed while its work goes on.
  aiJobRunning: async () => {
    try {
      const { anyAiComparisonRunning } = await import('./duplicate-job.js');
      return anyAiComparisonRunning();
    } catch { return false; }
  },
  scanRouteInFlight: (domain) => isScanInFlight(domain),
  lull: (now) => mutationLull(now),
};
let signals = { ...defaultSignals };
/** TEST-ONLY: override some signals; null restores all. */
export function __setBackgroundSignalsForTest(o) { signals = o ? { ...defaultSignals, ...o } : { ...defaultSignals }; }
/** TEST-ONLY: forget all state. */
export function __resetBackgroundForTest() {
  stopHealthBackground();
  Object.assign(state, { startedAt: null, running: null, lastAt: null, lastEndMs: 0, waiting: null, paused: null });
  state.backoff.clear();
  _inFlight = 0; _lastMutationAt = 0;
}

/**
 * Why a scan may not start now (null when it may). Never throws.
 * @returns {Promise<null|'starting'|'recent-activity'|'busy'|'running'>}
 */
export async function idleGate(domain) {
  const now = signals.now();
  if (state.running) return 'running';
  if (state.startedAt === null || now - state.startedAt < BG_STARTUP_GRACE_MS) return 'starting';
  if (state.lastEndMs && now - state.lastEndMs < BG_AFTER_SCAN_MS) return 'recent-activity';
  const l = signals.lull(now);
  if (l.inFlight > 0 || l.sinceMs < BG_QUIET_MS) return 'recent-activity';
  if (signals.hasActiveWrites()) return 'busy';
  if (signals.isUpdateInProgress()) return 'busy';
  if (signals.syncRunning()) return 'busy';
  if (await signals.ingestRunning()) return 'busy';
  if (domain && await signals.compareAllRunning(domain)) return 'busy';
  if (await signals.aiJobRunning()) return 'busy';
  if (domain && signals.scanRouteInFlight(domain)) return 'busy';
  return null;
}

/** The domains a background scan would read, oldest kept reading first. */
export async function backgroundCandidates() {
  let domains;
  try { domains = await listDomains(); } catch { return []; }
  const now = signals.now();
  const eligible = [];
  for (const d of domains) {
    if (d.startsWith('shared-')) continue;
    try { if (await isDomainReadonly(d)) continue; } catch { continue; }
    const until = state.backoff.get(d);
    if (until && until > now) continue;
    eligible.push(d);
  }
  let kept = {};
  try { kept = await readHealthSummaries(eligible); } catch { kept = {}; }
  const out = [];
  for (const d of eligible) {
    const k = kept[d];
    if (!k) { out.push({ d, at: -Infinity }); continue; }
    if (k.stale || k.choices === null || k.choices === undefined) out.push({ d, at: Date.parse(k.scannedAt) || -Infinity });
  }
  out.sort((a, b) => a.at - b.at || a.d.localeCompare(b.d));
  return out.map((x) => x.d);
}

/** One tick: at most one domain. Returns what happened (for tests). */
export async function tick() {
  if (state.running) return { scanned: null, why: 'running' };
  const cands = await backgroundCandidates();
  state.waiting = cands.length;
  if (!cands.length) { state.paused = null; return { scanned: null, why: 'nothing' }; }
  const domain = cands[0];
  const gate = await idleGate(domain);
  if (gate) {
    state.paused = gate === 'busy' ? 'busy' : (gate === 'recent-activity' ? 'recent-activity' : null);
    return { scanned: null, why: gate };
  }
  state.paused = null;
  state.running = domain;
  let result = null;
  try {
    result = await scanAndRecord(domain, { source: 'background' });
    state.lastAt = new Date(signals.now()).toISOString();
    if (result && result.recorded) state.waiting = Math.max(0, cands.length - 1);
    // A scan that was not recorded (no result, or refused — the log moved, a
    // record that failed) backs its domain off like a throw (audit L10), so a
    // domain that cannot be recorded is never rescanned every tick.
    else state.backoff.set(domain, signals.now() + BG_BACKOFF_MS);
    return { scanned: domain, recorded: !!(result && result.recorded), reason: result ? result.reason : 'no-result' };
  } catch (err) {
    state.backoff.set(domain, signals.now() + BG_BACKOFF_MS);
    process.stderr.write(`[health-background] ${domain}: ${err && err.message}\n`);
    return { scanned: domain, error: true };
  } finally {
    state.running = null;
    state.lastEndMs = signals.now();
  }
}

/** For GET /api/health/background. */
export function backgroundStatus() {
  return {
    running: state.running,
    waiting: Number.isInteger(state.waiting) ? state.waiting : null,
    lastAt: state.lastAt,
    paused: state.paused,
    enabled: state.timer !== null,
  };
}

export function healthBackgroundWanted(env = process.env) {
  if (env.CURATOR_NO_BG_HEALTH === '1') return false;
  if (env.CURATOR_BG_HEALTH === '1') return true;
  // Tests and isolated runs stay quiet unless they ask.
  if (env.CURATOR_TEST_USER_DATA_DIR || env.NODE_ENV === 'test') return false;
  return true;
}

export function startHealthBackground({ env = process.env } = {}) {
  if (state.timer || !healthBackgroundWanted(env)) return false;
  state.startedAt = signals.now();
  const look = quietTick(tick);
  state.timer = setInterval(() => { look().catch(() => {}); }, BG_TICK_MS);
  if (typeof state.timer.unref === 'function') state.timer.unref();
  return true;
}

export function stopHealthBackground() {
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

/** TEST-ONLY: mark the app as started at `ms` without a timer. */
export function __markStartedForTest(ms) { state.startedAt = ms; }
