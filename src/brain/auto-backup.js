/**
 * src/brain/auto-backup.js — v4.13.0 (N-5, CONTRACT §1.7, §6-4, §6-8): the
 * OPT-IN automatic backup. "Back up automatically while The Curator is open ·
 * every 15 min · sends only."
 *
 * WHAT IT IS, AND EVERY LIMIT OF IT
 *
 *   - OFF BY DEFAULT, this computer only (`autoBackup` in .curator-config.json,
 *     config.js get/setAutoBackup; only the literal `true` is on). Never synced;
 *     other computers learn it from this computer's file at a backup.
 *   - SENDS ONLY: it calls sync.js `push()` and nothing else — never `pull()`,
 *     never `sync()`. It never brings another computer's changes in, so it
 *     never merges and never overwrites anything here
 *     (docs/roadmap-automatic-sync.md: automatic PUSH is the safe half).
 *   - THE SAME GUARDS AS Back up now: the one-sync-at-a-time gate
 *     (`runSyncJob`), and it never starts while a sync job runs, a wiki write
 *     is in flight (`hasActiveWrites` — ingest, compile, Health writes), the
 *     app is updating, an ingest queue job runs, or an AI comparison runs. It
 *     then skips that tick (`skipped-busy`); nothing is queued.
 *   - IT NEVER ANSWERS A QUESTION: it never passes `confirmDeletions`. A push
 *     the deletion guard stops is `needs-you-deletions`; GitHub having changes
 *     this computer lacks is `waiting-for-back-up-now`; a refused token is
 *     `failed`. Each PAUSES the automatic backup until a person presses Back up
 *     now (a finished manual push/sync/pull) or turns it off and on — a quiet
 *     state on the Backup page (§6-8), never a ◆ of its own: its runs are not
 *     recorded as the sync job's `last` (record: false), so the existing C-10
 *     rules (backup-needs.js) see only what people ran, and "not backed up for
 *     3 days" still fires through them.
 *   - Every 15 min while the app runs; the first tick 15 min after start (or
 *     after it is turned on). A failure that is not a question (offline) is
 *     `failed` and the next tick tries again.
 *
 * The outcome of the last tick is kept in memory (this process): after a
 * restart `last` is null until the next tick.
 */
import { getSyncJob, runSyncJob } from './sync-job.js';
import { hasActiveWrites, isUpdateInProgress } from './write-registry.js';

export const AUTO_INTERVAL_MIN = 15;
export const AUTO_INTERVAL_MS = AUTO_INTERVAL_MIN * 60 * 1000;
export const AUTO_JOB_KIND = 'auto-push';
export const OUTCOMES = Object.freeze(['sent', 'nothing', 'failed', 'skipped-busy', 'needs-you-deletions', 'waiting-for-back-up-now']);
/** Outcomes that stop the automatic backup until a person presses Back up now. */
export const PAUSING = Object.freeze(new Set(['needs-you-deletions', 'waiting-for-back-up-now', 'failed-token']));
const TOKEN_CODES = new Set(['sync-token-rejected', 'sync-token-no-access', 'sync-repo-not-found']);
const PRESS_KINDS = new Set(['push', 'pull', 'sync']);

const state = {
  timer: null,
  nextAt: null,      // ms
  last: null,        // { at, outcome }
  pausedAt: null,    // ms; set by a pausing outcome
  pauseReason: null, // the pausing outcome
  ticking: false,
};

const defaultDeps = {
  now: () => Date.now(),
  enabled: async () => { const { getAutoBackup } = await import('./config.js'); return getAutoBackup(); },
  configured: async () => { const { isConfigured } = await import('./sync.js'); return isConfigured(); },
  // THE ONE CALL: push only. Never pull, never sync, never confirmDeletions.
  push: async () => { const { push } = await import('./sync.js'); return push({}); },
  describe: async (err) => {
    const s = await import('./sync.js');
    const refusal = s.syncRefusalOf(err);
    const { isDeletionCode } = await import('./sync-deletions.js');
    if (refusal && isDeletionCode(refusal.code)) return { deletion: true, code: refusal.code };
    const d = s.describeSyncError(err);
    return { deletion: false, code: d && d.code ? d.code : null };
  },
  busy: async () => {
    if (getSyncJob().running) return true;
    if (hasActiveWrites()) return true;
    if (isUpdateInProgress()) return true;
    try {
      const { getActiveJob } = await import('./ingest-queue.js');
      const j = await getActiveJob();
      if (j && j.status === 'running') return true;
    } catch { /* not known → not busy by this signal */ }
    try {
      const { anyAiComparisonRunning } = await import('./duplicate-job.js');
      if (anyAiComparisonRunning()) return true;
    } catch { /* idem */ }
    return false;
  },
  pressedSince: (ms) => {
    const { last } = getSyncJob();
    if (!last || !PRESS_KINDS.has(last.kind) || last.state !== 'done') return false;
    const t = Date.parse(last.finishedAt);
    return Number.isFinite(t) && t >= ms;
  },
};
let deps = { ...defaultDeps };
/** TEST-ONLY: replace some dependencies; null restores all. */
export function __setAutoBackupDepsForTest(o) { deps = o ? { ...defaultDeps, ...o } : { ...defaultDeps }; }
/** TEST-ONLY: forget all state and stop the timer. */
export function __resetAutoBackupForTest() {
  stopAutoBackup();
  Object.assign(state, { nextAt: null, last: null, pausedAt: null, pauseReason: null, ticking: false });
}

function record(outcome) {
  state.last = { at: new Date(deps.now()).toISOString(), outcome: outcome === 'failed-token' ? 'failed' : outcome };
  if (PAUSING.has(outcome)) { state.pausedAt = deps.now(); state.pauseReason = state.last.outcome; }
  return state.last;
}

/**
 * ONE tick. Returns the outcome recorded, or null when nothing ran and
 * nothing is said (off, not connected, paused — the pause stays as it was).
 */
export async function runAutoBackupOnce() {
  if (state.ticking) return null;
  state.ticking = true;
  try {
    if (!(await deps.enabled())) return null;
    if (!(await deps.configured())) return null;
    if (state.pausedAt !== null) {
      // A person pressed Back up now since the pause: they decided; resume.
      if (deps.pressedSince(state.pausedAt)) { state.pausedAt = null; state.pauseReason = null; }
      else return null;
    }
    if (await deps.busy()) return record('skipped-busy');
    let result;
    try {
      // record: false — the gate is held while it runs, but an automatic run
      // never becomes the sync job's `last` (the page's question, the C-10 rules).
      result = await runSyncJob(AUTO_JOB_KIND, () => deps.push(), { record: false });
    } catch (err) {
      if (err && err.code === 'sync_running') return record('skipped-busy');
      let d = { deletion: false, code: null };
      try { d = await deps.describe(err); } catch { /* unknown */ }
      if (d.deletion) return record('needs-you-deletions');
      if (d.code === 'sync-remote-ahead') return record('waiting-for-back-up-now');
      if (TOKEN_CODES.has(d.code)) return record('failed-token');
      return record('failed');
    }
    return record(result && result.pushed ? 'sent' : 'nothing');
  } finally {
    state.ticking = false;
  }
}

function schedule() {
  if (state.timer) clearTimeout(state.timer);
  state.nextAt = deps.now() + AUTO_INTERVAL_MS;
  state.timer = setTimeout(async () => {
    state.timer = null;
    try { await runAutoBackupOnce(); } catch { /* never surfaces */ }
    schedule();
  }, AUTO_INTERVAL_MS);
  if (state.timer && typeof state.timer.unref === 'function') state.timer.unref();
}

/**
 * Start the 15-minute timer (server.js, after listen). The timer runs always;
 * each tick checks the setting, so turning it on needs no restart. Not in a
 * test world unless CURATOR_AUTO_BACKUP_TIMER=1.
 */
export function startAutoBackup() {
  if (state.timer) return;
  if (process.env.CURATOR_TEST_USER_DATA_DIR && process.env.CURATOR_AUTO_BACKUP_TIMER !== '1') return;
  schedule();
}

export function stopAutoBackup() {
  if (state.timer) clearTimeout(state.timer);
  state.timer = null;
  state.nextAt = null;
}

/** Turning it on (or off and on) clears a pause and restarts the 15-minute clock. */
export function noteAutoBackupChanged(enabled) {
  state.pausedAt = null;
  state.pauseReason = null;
  if (enabled && state.timer) schedule();
}

/** GET /api/sync/auto's body (without `ok`). */
export async function autoBackupStatus() {
  let enabled = false;
  try { enabled = await deps.enabled(); } catch { enabled = false; }
  return {
    enabled,
    intervalMin: AUTO_INTERVAL_MIN,
    last: state.last ? { ...state.last } : null,
    nextAt: enabled && state.timer && state.pausedAt === null && state.nextAt ? new Date(state.nextAt).toISOString() : null,
    paused: enabled && state.pausedAt !== null ? state.pauseReason : null,
  };
}

/** The short form carried on GET /api/sync/status (the shell's one store). */
export async function autoBackupSummary() {
  const s = await autoBackupStatus();
  return { enabled: s.enabled, lastAt: s.last ? s.last.at : null, lastOutcome: s.last ? s.last.outcome : null, paused: s.paused };
}
