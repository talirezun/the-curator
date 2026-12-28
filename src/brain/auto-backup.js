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
 *   - A MERGE THAT STOPPED PART-WAY (MERGE_HEAD in the sync repository, sync.js
 *     `mergeInProgress()` — the C-10 need "A backup stopped part-way") PAUSES
 *     it before anything is staged (`waiting-for-back-up-now`, audit F1): a
 *     push would commit, and so conclude, that merge (conflict markers
 *     included) and send it. Only a person's Back up now may do that.
 *   - A finished Back up now ends a pause AT ONCE: the status reads not paused
 *     the moment the press is recorded (audit F3), not at the next tick.
 *   - The pause (when and why) is kept in .curator-config.json's
 *     `autoBackupPause` (config.js), so a restart does not try again (F7).
 *
 * The outcome of the last tick is kept in memory (this process): after a
 * restart `last` is null until the next tick.
 */
import { getSyncJob, runSyncJob } from './sync-job.js';
import { hasActiveWrites, isUpdateInProgress } from './write-registry.js';

export const AUTO_INTERVAL_MIN = 15;
export const AUTO_INTERVAL_MS = AUTO_INTERVAL_MIN * 60 * 1000;
/** The tick's interval: 15 min; a TEST WORLD only (CURATOR_TEST_USER_DATA_DIR) may shorten it with CURATOR_TEST_AUTO_BACKUP_MS (≥ 1000). */
function intervalMs() {
  const t = Number(process.env.CURATOR_TEST_AUTO_BACKUP_MS);
  return process.env.CURATOR_TEST_USER_DATA_DIR && Number.isInteger(t) && t >= 1000 ? t : AUTO_INTERVAL_MS;
}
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
  pauseWhy: null,    // A5: the sentence a person needs (≤ 600 chars), or null
  pauseKind: null,   // re-audit F6: 'person' — a cause read from the repository, re-derived on read
  ticking: false,
  restored: false,   // the persisted pause has been read into this process
};

const defaultDeps = {
  now: () => Date.now(),
  enabled: async () => { const { getAutoBackup } = await import('./config.js'); return getAutoBackup(); },
  configured: async () => { const { isConfigured } = await import('./sync.js'); return isConfigured(); },
  // A merge stopped part-way in the sync repository (sync.js's own predicate,
  // the one the C-10 need reads). Unknown → treated as stopped (fail-safe).
  // Re-audit R1: any unfinished git state (merge, cherry-pick, revert, rebase, bisect, a HEAD off main) pauses.
  // Audit L3: conflict markers a merge done by hand left in a changed file pause it too
  // (a list git cannot give counts as one: fail-safe).
  // A5 (never-hide): the sentence a person needs, or null — any unfinished
  // git state (merge, cherry-pick, revert, rebase, bisect, a HEAD off main),
  // marker blocks, or a list git cannot give (fail-safe: a reason, a pause).
  personNeeded: async () => {
    try { const { personNeededSentence } = await import('./sync.js'); return await personNeededSentence(); }
    catch { return 'The backup could not be checked. Press Back up now to see why.'; }
  },
  loadPause: async () => { const { getAutoBackupPause } = await import('./config.js'); return getAutoBackupPause(); },
  savePause: async (p) => { const { setAutoBackupPause } = await import('./config.js'); setAutoBackupPause(p); },
  // THE ONE CALL: push only. Never pull, never sync, never confirmDeletions.
  // `automatic`: the tick never renames a branch (audit A1) — a person's press heals it.
  push: async () => { const { push } = await import('./sync.js'); return push({ automatic: true }); },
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
  stateKey: async () => { try { const { repoStateKey } = await import('./sync.js'); return repoStateKey(); } catch { return ''; } },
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
/** TEST-ONLY: set the pause as a tick would have recorded it. */
export function __setPauseForTest(p) { state.restored = true; state.pausedAt = p.at; state.pauseReason = p.reason; state.pauseWhy = p.why || null; state.pauseKind = p.kind || null; }
/** TEST-ONLY: the recorded pause kind. */
export function __pauseKindForTest() { return state.pauseKind; }
/** TEST-ONLY: forget the shared re-check. */
export function __forgetRecheckForTest() { recheck = null; }
/** TEST-ONLY: the recorded pause sentence, as stored (no re-derivation). */
export function __pauseWhyForTest() { return state.pauseWhy; }
/** TEST-ONLY: forget all state and stop the timer. */
export function __resetAutoBackupForTest() {
  stopAutoBackup();
  Object.assign(state, { nextAt: null, last: null, pausedAt: null, pauseReason: null, pauseWhy: null, pauseKind: null, ticking: false, restored: false });
}

/** Persist the pause (best-effort: a damaged settings file keeps it in memory only). */
async function persistPause() {
  try { await deps.savePause(state.pausedAt === null ? null : { at: state.pausedAt, reason: state.pauseReason, ...(state.pauseWhy ? { why: state.pauseWhy } : {}), ...(state.pauseKind ? { kind: state.pauseKind } : {}) }); } catch { /* memory still holds it */ }
}

/** Once per process: the pause a previous run recorded (F7: survives a restart). */
async function restorePause() {
  if (state.restored) return;
  state.restored = true;
  if (state.pausedAt !== null) return;
  try {
    const p = await deps.loadPause();
    if (p) { state.pausedAt = p.at; state.pauseReason = p.reason; state.pauseWhy = typeof p.why === 'string' ? p.why : null; state.pauseKind = p.kind === 'person' ? 'person' : null; }
  } catch { /* no pause known */ }
}

/** A person's finished Back up now since the pause ends it (F3), at once. */
async function clearPauseIfPressed() {
  if (state.pausedAt === null) return;
  let pressed = false;
  try { pressed = !!deps.pressedSince(state.pausedAt); } catch { pressed = false; }
  if (!pressed) return;
  state.pausedAt = null;
  state.pauseReason = null;
  state.pauseWhy = null;
  state.pauseKind = null;
  await persistPause();
}

const WHY_MAX = 600;
/** Re-audit F6: a long sentence is cut at a word boundary and ends with "…". */
export function shortWhy(why) {
  const w = typeof why === 'string' ? why.replace(/\s+/g, ' ').trim() : '';
  if (!w) return null;
  if (w.length <= WHY_MAX) return w;
  const cut = w.slice(0, WHY_MAX - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > WHY_MAX / 2 ? cut.slice(0, sp) : cut).replace(/[\s,;:—-]+$/, '') + '…';
}
async function record(outcome, why, kind) {
  state.last = { at: new Date(deps.now()).toISOString(), outcome: outcome === 'failed-token' ? 'failed' : outcome };
  if (PAUSING.has(outcome)) {
    state.pausedAt = deps.now(); state.pauseReason = state.last.outcome;
    state.pauseWhy = shortWhy(why);
    state.pauseKind = kind === 'person' ? 'person' : null;
    await persistPause();
  }
  return state.last;
}

/**
 * Re-audit F6: a pause whose cause is in the repository (`person`) is
 * re-derived when read — a cause gone (finished or aborted by hand in a
 * terminal) ends the pause; a cause still there keeps it, with today's words.
 */
// Short audit A4: ONE re-check in flight, and its answer kept for 15 s while
// the repository's state key (HEAD, index mtime, MERGE_HEAD) is unchanged.
const RECHECK_MS = 15000;
let recheck = null; // { key, at, promise }
async function personNeededShared() {
  let key = '';
  try { key = await deps.stateKey(); } catch { key = ''; }
  const now = deps.now();
  if (recheck && recheck.key === key && (recheck.pending || now - recheck.at < RECHECK_MS)) return recheck.promise;
  const entry = { key, at: now, pending: true, promise: null };
  entry.promise = Promise.resolve().then(() => deps.personNeeded()).finally(() => { entry.pending = false; entry.at = deps.now(); });
  recheck = entry;
  return entry.promise;
}
async function rederivePersonPause() {
  if (state.pausedAt === null || state.pauseKind !== 'person') return;
  const at = state.pausedAt;
  let why = null;
  try { why = await personNeededShared(); } catch { return; }
  // Short audit A2: the pause may have changed while the scan ran (a newer
  // pause — a deletion question — must never be wiped by an older re-check).
  if (state.pausedAt !== at || state.pauseKind !== 'person') return;
  if (!why) {
    state.pausedAt = null; state.pauseReason = null; state.pauseWhy = null; state.pauseKind = null;
    await persistPause();
    return;
  }
  const w = shortWhy(why);
  if (w !== state.pauseWhy) { state.pauseWhy = w; await persistPause(); }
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
    await restorePause();
    // A person pressed Back up now since the pause: they decided; resume.
    await clearPauseIfPressed();
    await rederivePersonPause();
    if (state.pausedAt !== null) return null;
    // F1: a stopped merge is a question for a person, never for a tick. A sync
    // job running now may hold MERGE_HEAD mid-merge: that is busy, not stopped.
    if (getSyncJob().running) return await record('skipped-busy');
    const why = await deps.personNeeded();
    if (why) return await record('waiting-for-back-up-now', why, 'person');
    if (await deps.busy()) return await record('skipped-busy');
    let result;
    try {
      // record: false — the gate is held while it runs, but an automatic run
      // never becomes the sync job's `last` (the page's question, the C-10 rules).
      result = await runSyncJob(AUTO_JOB_KIND, () => deps.push(), { record: false });
    } catch (err) {
      if (err && err.code === 'sync_running') return await record('skipped-busy');
      let d = { deletion: false, code: null };
      try { d = await deps.describe(err); } catch { /* unknown */ }
      if (d.deletion) return await record('needs-you-deletions');
      if (d.code === 'sync-remote-ahead' || d.code === 'sync-push-refused') return await record('waiting-for-back-up-now');
      // Saves of Claude and ChatGPT stand half made: Back up now puts them right. Not `person`: git knows nothing of it.
      if (d.code === 'sync-merge-refused') return err.curatorSyncDetails?.cause === 'locked' ? await record('skipped-busy') : await record('waiting-for-back-up-now', err.message);
      if (d.code === 'git-state-needs-person') return await record('waiting-for-back-up-now', err && err.message, 'person');
      if (TOKEN_CODES.has(d.code)) return await record('failed-token');
      return await record('failed');
    }
    return await record(result && result.pushed ? 'sent' : 'nothing');
  } finally {
    state.ticking = false;
  }
}

function schedule() {
  if (state.timer) clearTimeout(state.timer);
  state.nextAt = deps.now() + intervalMs();
  state.timer = setTimeout(async () => {
    state.timer = null;
    try { await runAutoBackupOnce(); } catch { /* never surfaces */ }
    schedule();
  }, intervalMs());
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
  state.pauseWhy = null;
  state.pauseKind = null;
  state.restored = true;
  if (enabled && state.timer) schedule();
  return persistPause(); // never rejects; callers may await the kept pause's clearing
}

/** GET /api/sync/auto's body (without `ok`). */
export async function autoBackupStatus() {
  let enabled = false;
  try { enabled = await deps.enabled(); } catch { enabled = false; }
  await restorePause();
  await clearPauseIfPressed();
  if (enabled) await rederivePersonPause();
  return {
    enabled,
    intervalMin: AUTO_INTERVAL_MIN,
    last: state.last ? { ...state.last } : null,
    nextAt: enabled && state.timer && state.pausedAt === null && state.nextAt ? new Date(state.nextAt).toISOString() : null,
    paused: enabled && state.pausedAt !== null ? state.pauseReason : null,
    // A5: the sentence a person needs, when the pause has one.
    pausedWhy: enabled && state.pausedAt !== null && state.pauseWhy ? state.pauseWhy : null,
  };
}

/** The short form carried on GET /api/sync/status (the shell's one store). */
export async function autoBackupSummary() {
  const s = await autoBackupStatus();
  return { enabled: s.enabled, lastAt: s.last ? s.last.at : null, lastOutcome: s.last ? s.last.outcome : null, paused: s.paused, pausedWhy: s.pausedWhy };
}
