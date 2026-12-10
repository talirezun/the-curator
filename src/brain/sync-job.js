/**
 * sync-job.js — ONE personal-sync operation at a time, and a record of it
 * that outlives the HTTP request that started it (v3.89.2).
 *
 * WHY THIS EXISTS. The owner's report: "If you press the Sync button and then
 * move from Sync to another section, the sync gets cancelled." Measured on an
 * isolated rig (a local bare remote whose pre-receive hook sleeps 5 s), the
 * server operation was NEVER cancelled — nothing in routes/sync.js or
 * brain/sync.js listens for the request closing, and the commit reached the
 * remote every time. What the user saw was the UI:
 *
 *   1. views/sync.js kept the run in its per-mount `state`, so leaving the
 *      page dropped the result and coming back painted a fresh, IDLE page —
 *      "Back up now", enabled, no outcome, and a pending count read mid-sync
 *      ("1 local change not pushed") that was never re-read.
 *   2. Clicking "Back up now" again on that idle-looking page started a SECOND
 *      sync beside the first. The two raced each other's refs and the second
 *      one answered "Another sync check was running at the same time, so this
 *      one stopped early" — which reads exactly like "it got cancelled".
 *
 * This module is the server half of the fix: a single-flight gate around
 * push / pull / sync / setup / disconnect (a second start while one runs is
 * REFUSED with a typed error, never queued and never run beside it), and the
 * running + last job, readable by any client at GET /api/sync/job — so a
 * returning page, a reloaded window or another view can show the run it did
 * not start. The client half is src/public/next/shared/sync-run.js.
 *
 * The check-and-set below has no `await` between them, so on Node's single
 * thread two requests can never both pass it.
 *
 * Process-local by design: the app runs one server. The MCP's separate
 * process never runs personal sync.
 */

let _running = null; // { id, kind, startedAt }
let _last = null;    // { id, kind, startedAt, finishedAt, state: 'done'|'failed', result?, error?, detail?, code? }
let _seq = 0;

export class SyncBusyError extends Error {
  constructor(running) {
    super('A backup is already running (' + running.kind + ', started ' + running.startedAt + '). ' +
          'It keeps going on its own — wait for it to finish; this one was not started.');
    this.code = 'sync_running';
    this.running = { ...running };
  }
}

/** The running job (or null) and the last finished one (or null). Copies. */
export function getSyncJob() {
  return {
    running: _running ? { ..._running } : null,
    last: _last ? { ..._last } : null,
  };
}

/**
 * Run `fn` as THE sync job of kind `kind`. Throws SyncBusyError, without
 * calling `fn`, when another job is running. `describeError(err)` turns a
 * failure into what is recorded on the job: a sentence, or (2026-11-19) the
 * route shape `{error, detail?, code?}` (the routes pass describeSyncError),
 * whose `detail` and `code` are recorded beside `error` so a page that only
 * follows the job shows the same thing as the page that started it. The
 * original error is re-thrown unchanged. `record: false` runs `fn` inside the
 * same gate but leaves `last` as it was (a step that is not a sync run).
 */
export async function runSyncJob(kind, fn, { describeError, record = true } = {}) {
  if (_running) throw new SyncBusyError(_running);
  const job = { id: ++_seq, kind, startedAt: new Date().toISOString() };
  _running = job;
  try {
    const result = await fn();
    if (record) _last = { ...job, finishedAt: new Date().toISOString(), state: 'done', result };
    return result;
  } catch (err) {
    // `record: false` (the set-aside, sync fix round): the job holds the one-at-
    // a-time gate while it runs, but its outcome is the route's own answer and
    // never replaces the last RUN (whose deletion question a page may still ask).
    if (!record) throw err;
    let error = err && err.message ? err.message : String(err);
    let extra = {};
    try {
      const d = describeError ? describeError(err) : null;
      if (typeof d === 'string' && d) error = d;
      else if (d && typeof d === 'object' && typeof d.error === 'string' && d.error) {
        error = d.error;
        if (typeof d.detail === 'string' && d.detail) extra.detail = d.detail;
        if (typeof d.code === 'string' && d.code) extra.code = d.code;
        // A question the run stopped on (v4.2.1, the deletion guard): its
        // numbers and confirm token, so the Sync page can ask it.
        if (d.details && typeof d.details === 'object') extra.details = d.details;
      }
    } catch { extra = {}; /* keep the raw message */ }
    _last = { ...job, finishedAt: new Date().toISOString(), state: 'failed', error, ...extra };
    throw err;
  } finally {
    _running = null;
  }
}

/** Test seam: forget every job. */
export function __resetSyncJobForTest() { _running = null; _last = null; }
