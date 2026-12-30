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
 * THE STEPS (v4.22.0, the owner's test T11/T12). A job carries `steps`, what it
 * is really doing, so a page can show it live: { id, state: 'doing'|'done'|
 * 'failed', startedAt, finishedAt?, n?, of? }. Only a step that BEGAN is listed,
 * each id at most once (one that begins again goes back to 'doing'), at most one
 * is 'doing'. sync.js says them with noteStep(): look · ask · in (n files) ·
 * join · send (n files). They stay on the finished job, so "21 came in, sending
 * failed" can be told.
 *
 * THE PHONE'S COPY IS A JOB OF ITS OWN (v4.22.0, T12): `phone`, beside the
 * backup and never inside it. A backup is finished when the notes are on GitHub;
 * building and sending the copy for Claude & ChatGPT took minutes after that,
 * with the button still turning, and the owner thought the app was broken. A
 * backup may run while the phone's copy is made; one phone copy at a time; a
 * request during one makes it run once more afterwards. A job that changes the
 * connection itself (set-up, disconnect, token, set-aside) stops it first.
 * What a stop, a failure or a closed app left undone, the next press does
 * (cloud-publish.js publishIfBehind compares the backup's commit).
 *
 * Process-local by design: the app runs one server. The MCP's separate
 * process never runs personal sync.
 */

let _running = null; // { id, kind, startedAt }
let _last = null;    // { id, kind, startedAt, finishedAt, state: 'done'|'failed', result?, error?, detail?, code? }
let _seq = 0;
let _phone = null;     // { id, kind: 'phone', startedAt, steps, finishedAt, state: 'doing'|'done'|'failed', result?, line?, code? }
let _phoneRun = null;  // { promise, again, stop } while one goes

/** Kinds that change the connection, or make the phone's copy themselves (a press in Setup): a running copy is stopped before they start. */
const STOPS_PHONE = new Set(['setup', 'disconnect', 'token', 'set-aside', 'cloud-index']);
const AUTO_KIND = 'auto-push';   // auto-backup.js AUTO_JOB_KIND (it imports this module)

const nowIso = () => new Date().toISOString();
const copyJob = (j) => (j ? { ...j, steps: (j.steps || []).map((s) => ({ ...s })) } : null);

/** `job` begins step `id` (the one before is done), or the same step goes on with new numbers. */
function beginStep(job, id, { n, of } = {}) {
  const at = nowIso();
  const doing = job.steps.find((s) => s.state === 'doing');
  let step = job.steps.find((s) => s.id === id);
  if (doing && doing !== step) { doing.state = 'done'; doing.finishedAt = at; }
  if (!step) { step = { id }; job.steps.push(step); }
  if (step !== doing) { step.state = 'doing'; step.startedAt = at; step.finishedAt = null; }
  if (Number.isInteger(n)) step.n = n;
  if (Number.isInteger(of)) step.of = of;
}
function endSteps(job, state) {
  for (const s of job.steps) if (s.state === 'doing') { s.state = state; s.finishedAt = nowIso(); }
}

/** The running backup begins a step (see THE STEPS). Nothing running → nothing. Never throws. */
export function noteStep(id, numbers) {
  if (_running) beginStep(_running, id, numbers || {});
}

export class SyncBusyError extends Error {
  constructor(running) {
    super('A backup is already running (' + running.kind + ', started ' + running.startedAt + '). ' +
          'It keeps going on its own — wait for it to finish; this one was not started.');
    this.code = 'sync_running';
    this.running = copyJob(running);
  }
}

/** The running job, the last finished one, and the phone's copy (running or last); each or null. Copies. */
export function getSyncJob() {
  return { running: copyJob(_running), last: copyJob(_last), phone: copyJob(_phone) };
}

/**
 * Start the phone's copy, beside the backup. `run({ step, signal })` does the work and answers null
 * (nothing was to do), { ok: true, … } or { ok: false, code, line }. While one goes, a second request makes
 * it run once more when it ends. → a promise of the end (never rejects), for a test and for a stop.
 * The job is there from this call on, before the backup has its answer: a page reads the job the moment the backup
 * answers, and "nothing goes" would be the last thing it ever heard of the copy.
 */
export function startPhoneJob(run) {
  if (_phoneRun) { _phoneRun.again = true; return _phoneRun.promise; }
  const stop = new AbortController();
  const me = { again: false, stop: () => stop.abort(), promise: null };
  const begin = () => { _phone = { id: ++_seq, kind: 'phone', startedAt: nowIso(), steps: [], finishedAt: null, state: 'doing', line: null, code: null }; return _phone; };
  let before = _phone;
  let job = begin();
  _phoneRun = me;
  me.promise = (async () => {
    // The backup answers first: this begins once its job is over.
    while (_running && !stop.signal.aborted) await new Promise((r) => setTimeout(r, 20));
    do {
      me.again = false;
      if (!job) { before = _phone; job = begin(); }
      if (stop.signal.aborted) { _phone = before; break; }
      let out;
      try { out = await run({ step: (id, numbers) => beginStep(job, id, numbers), signal: stop.signal }); } catch { out = { ok: false, code: 'build-failed', line: null }; }
      if (out === null || stop.signal.aborted) { _phone = before; job = null; continue; }
      endSteps(job, out.ok ? 'done' : 'failed');
      Object.assign(job, { finishedAt: nowIso(), state: out.ok ? 'done' : 'failed', ...(out.ok ? { result: out } : { line: out.line || null, code: out.code || null }) });
      job = null;
    } while (me.again);
    _phoneRun = null;
  })();
  return me.promise;
}
/** Resolves when no phone copy is being made. */
export async function phoneJobSettled() { while (_phoneRun) await _phoneRun.promise; }

/**
 * v4.26.0: who wants to know that knowledge really reached GitHub (routes/needs.js: a failure put off with Not now is over,
 * so the next one is a new row). A listener that throws never touches the run.
 */
let _worked = null;
export function onBackupWorked(fn) { _worked = typeof fn === 'function' ? fn : null; }
/** Every run that ends (last-failure.js): { kind, ok, worked, recorded, code, at }; `worked` = knowledge really reached GitHub. */
let _ended = null;
export function onRunEnded(fn) { _ended = typeof fn === 'function' ? fn : null; }
const ended = (r) => { try { if (_ended) _ended({ ...r, at: nowIso() }); } catch { /* the run stands */ } };
const sentKnowledge = (kind, record, result) => (kind === 'sync' || kind === 'push' || kind === 'setup' ? record : kind === AUTO_KIND && !!result && result.pushed === true);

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
  const job = { id: ++_seq, kind, ...(kind === AUTO_KIND ? { auto: true } : {}), startedAt: nowIso(), steps: [] };
  _running = job;
  try {
    if (_phoneRun && STOPS_PHONE.has(kind)) { _phoneRun.stop(); await _phoneRun.promise; }
    const result = await fn();
    endSteps(job, 'done');
    // A press in Setup that sent the phone's copy itself: an earlier copy that failed is made good.
    if (kind === 'cloud-index' && (!result || result.ok === true) && _phone && _phone.state === 'failed') _phone = null;
    if (record) _last = { ...job, finishedAt: new Date().toISOString(), state: 'done', result };
    ended({ kind, ok: true, worked: sentKnowledge(kind, record, result), recorded: record, code: null });
    if (_worked && sentKnowledge(kind, record, result)) { try { await _worked(); } catch { /* the run stands */ } }
    return result;
  } catch (err) {
    endSteps(job, 'failed');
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
    ended({ kind, ok: false, worked: false, recorded: true, code: extra.code || null });
    throw err;
  } finally {
    _running = null;
  }
}

/** One word that changes whenever a job (or the phone's copy) starts or ends; no content (brain/live-marks.js). */
export function syncJobMark() { return `${_seq}${_running ? 'r' : ''}${_phoneRun ? 'p' : ''}`; }

/** Test seam: forget every job. */
export function __resetSyncJobForTest() { _running = null; _last = null; _phone = null; if (_phoneRun) _phoneRun.stop(); _phoneRun = null; }
