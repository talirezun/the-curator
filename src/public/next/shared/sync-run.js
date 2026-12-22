// shared/sync-run.js — a personal-sync run that belongs to the SHELL, not to
// a mount of the Sync view (v3.89.2).
//
// THE BUG THIS FIXES. "If you press the Sync button and then move from Sync
// to another section, the sync gets cancelled." Measured: the server never
// cancelled anything — the commit reached the remote every time. The Sync
// view kept the run in its per-mount `state`, which every mount replaces
// wholesale, and dropped the result on a stale mount token by design. So
// leaving the page threw the run away, and coming back painted an IDLE page
// ("Back up now", enabled, no outcome) while the sync was still running. A
// second click there started a second sync beside the first, and that one
// failed with "Another sync check was running at the same time, so this one
// stopped early" — which is what "cancelled" looked like.
//
// So the run lives here, at module level, for the life of the page:
//   · startSyncRun(kind) — the ONE place a push/pull/sync request is made.
//     It refuses (returns null, makes no request) while a run is already
//     going: two clicks never start two syncs. The check and the set are
//     synchronous, with no await between them.
//   · the request is never aborted and nothing here knows about mounts or
//     navigation; a run settles whatever the user does meanwhile.
//   · adoptServerSyncJob(payload) — GET /api/sync/job says a run is going that
//     THIS page did not start (a reload mid-sync, the Context page's Sync
//     button): track it by polling that endpoint until it ends.
//   · onSyncRunChange(fn) — the rail (app.js) and whichever Sync mount is
//     current subscribe; each paints itself from currentSyncRun() and
//     lastSyncOutcome().
//   · configureSyncRun({ beforeSettle, describe }) — `beforeSettle` is awaited
//     BEFORE the run is cleared, so the rail badge's remote refresh (a real
//     fetch) finishes before any Sync button is live again (the v3.9.x
//     release-blocker ordering, kept). `describe(kind, data)` turns a result
//     into the sentence shown.
//
// `createSyncRunner(env)` takes fetch and the timers as arguments so
// scripts/test-sync-run-survives-navigation.js drives the real code in Node.
//
// THE DELETION GUARD (v4.2.1). A run the server refused because it would
// delete more than a page or two settles with `code` one of DELETION_CODES
// and `details` (count, domains, sample, paths, confirmToken), plus
// `confirmed`: the tokens that request already carried. The Sync page turns
// that outcome into its confirm card; "Delete them" is
// startSyncRun(kind, { confirmDeletions: [...confirmed, details.confirmToken] }).
// A run started anywhere else carries no token, so it can never pass such a
// deletion: the refusal is recorded on the server's job, and
// adoptServerSyncJob() brings it to the Sync page as the same card.

//
// THE STEPS OF A RUN (v4.22.0). The server notes each step as it begins and
// ends (GET /api/sync/job: `steps` on the running and the last job; `phone`,
// the phone's copy, is its own job AFTER the backup). onSyncSteps(fn) is how
// the Backup page watches them: only while somebody listens, and only while a
// run or the phone's copy goes, that endpoint is read every 400 ms; nobody
// listening, or nothing running, reads nothing. The rail's listeners are not
// called for a step, so it is not repainted by one. When a run started here
// has its answer, the steps of the finished job are read once and stay on the
// outcome, and syncSteps().ended is set before the badges are re-read, so the
// page says the outcome when it is known. An automatic backup is never put into the
// server's `last`; when it ends its outcome says `auto` and nothing else.

export const SYNC_RUN_KINDS = ['sync', 'push', 'pull'];
export const SYNC_JOB_POLL_MS = 1000;
/** Between two looks at the steps while the page watches a run; after a minute of the phone's copy, the slower one. */
export const SYNC_STEP_POLL_MS = 400;
const FAST_POLLS = 150;
const LOST_AFTER = 20;
// A run the page only observes (it did not start it) is followed for at most
// this many polls; past it the page stops claiming anything is running.
export const SYNC_JOB_POLL_MAX = 900;
export const SYNC_DELETION_CODES = ['sync-deletions-need-confirm', 'sync-pull-deletions-need-confirm'];
export const isSyncDeletionCode = (c) => SYNC_DELETION_CODES.indexOf(c) !== -1;

export function createSyncRunner(env) {
  const listeners = new Set();
  let run = null;       // { kind, startedAt, here: boolean }
  let outcome = null;   // { kind, ok, message, error, detail, code, at, seen }
  let pollTimer = null;
  let polls = 0;
  const watchers = new Set();
  let job = null;       // the running job as the server last said it (steps, auto)
  let phone = null;     // the phone's copy: its own job after a backup
  let ended = null;     // the outcome of a run whose badges are still being re-read
  let lost = 0;         // looks in a row that got no answer
  let owed = false;     // a backup said it started the phone's copy, and no look has said how that copy stands yet
  let hooks = { beforeSettle: null, describe: null };
  // Server job ids whose deletion question this page already showed: a
  // finished job is adopted as a question once, never again after it was
  // answered (or cancelled).
  const askedJobs = new Set();
  // Confirm tokens of questions this page already answered (Cancel, or Delete
  // them), with when. A question the page's OWN run received never enters
  // askedJobs (it has no job id here), so without this the next visit adopted
  // the same server job and showed the card once more (audit m3). A job that
  // finished AFTER the answer is a new attempt (the Context page's Sync
  // button pressed later) and is still brought here. Server and page share
  // one clock: the server listens on this computer only.
  const answeredTokens = new Map();
  const answeredBefore = (last) => {
    const at = answeredTokens.get(last.details.confirmToken);
    if (at === undefined) return false;
    const fin = Date.parse(last.finishedAt);
    return !(fin > at);
  };

  function notify() {
    for (const fn of Array.from(listeners)) {
      try { fn(); } catch (err) { try { console.error('[sync-run] listener failed', err); } catch { /* no console */ } }
    }
  }

  function tellSteps() {
    for (const fn of Array.from(watchers)) {
      try { fn(); } catch (err) { try { console.error('[sync-run] a watcher failed', err); } catch { /* no console */ } }
    }
  }
  const phoneGoes = () => !!(phone && phone.state === 'doing');
  /** What a look at the job says about the steps. */
  function noteJob(payload) {
    if (!payload) return;
    if (payload.running && Array.isArray(payload.running.steps)) job = payload.running;
    phone = payload.phone || null;
    if (!run || ended) owed = false;
  }
  /** Is there something to look at? A run, the phone's copy, or one that was announced and not seen yet. */
  const goesOn = () => !!(run || phoneGoes() || owed);
  async function readJob() {
    try {
      const res = await env.fetch('/api/sync/job');
      if (res.ok) { lost = 0; return await res.json(); }
    } catch { /* no answer: looked at again */ }
    lost++;
    return null;
  }

  function describe(kind, data) {
    try { if (hooks.describe) return hooks.describe(kind, data); } catch { /* fall through */ }
    return (data && data.message) || 'Backed up.';
  }

  async function settle(next) {
    if (next && !next.steps && job && job.steps) next.steps = job.steps;
    ended = next;
    tellSteps();
    // A run that stopped on the deletion question asks it at once: the badges are read beside it, not before it.
    const asks = !!(next && next.ok === false && next.details && isSyncDeletionCode(next.code));
    try { if (hooks.beforeSettle && !(next && next.auto)) { const b = hooks.beforeSettle(); if (asks) Promise.resolve(b).catch(() => {}); else await b; } } catch { /* never blocks the settle */ }
    ended = null;
    job = null;
    outcome = next;
    run = null;
    notify();
    return next;
  }

  function schedulePoll() {
    if (pollTimer !== null) return;
    pollTimer = env.setTimeout(pollOnce, watchers.size && (run || polls < FAST_POLLS) ? SYNC_STEP_POLL_MS : SYNC_JOB_POLL_MS);
  }

  /** A look for the steps alone: a run started here (its request brings the outcome), or the phone's copy. */
  async function lookAtSteps() {
    // Nobody looks: no timer either. wake() goes on when the window is shown again.
    if (env.hidden && env.hidden()) return;
    polls++;
    noteJob(await readJob());
    tellSteps();
    if (watchers.size && lost < LOST_AFTER && goesOn()) schedulePoll();
  }

  async function pollOnce() {
    pollTimer = null;
    if (!run || run.here) { if (watchers.size && goesOn()) await lookAtSteps(); return; }
    polls++;
    const payload = await readJob();
    if (!run || run.here) return;
    noteJob(payload);
    if (!payload || payload.running) {
      tellSteps();
      if (polls >= SYNC_JOB_POLL_MAX) { await settle(unknownEnd()); return; }
      schedulePoll();
      return;
    }
    const last = payload.last;
    if (job && job.auto) {
      await settle({ kind: job.kind, auto: true, ok: null, message: null, error: null, at: new Date().toISOString(), seen: true });
    } else if (last && SYNC_RUN_KINDS.includes(last.kind)) {
      await settle(last.state === 'done'
        ? { kind: last.kind, ok: true, message: describe(last.kind, last.result), result: last.result, steps: last.steps, error: null, at: last.finishedAt, seen: false }
        : failedFromJob(last));
    } else {
      await settle(unknownEnd());
    }
    if (watchers.size && phoneGoes()) { polls = 0; schedulePoll(); }
  }

  /** A followed run whose end nobody knows (the app was restarted): nothing is claimed, least of all the outcome before it. */
  const unknownEnd = () => ({ kind: run.kind, ok: null, message: null, error: null, steps: [], at: new Date().toISOString(), seen: true });

  function failedFromJob(last) {
    const o = { kind: last.kind, ok: false, message: null, error: last.error || 'The backup did not complete.',
      detail: last.detail || null, code: last.code || null, steps: last.steps, at: last.finishedAt, seen: false };
    if (isSyncDeletionCode(last.code) && last.details && typeof last.details === 'object') {
      o.details = last.details;
      o.confirmed = [];
      if (last.id != null) askedJobs.add(last.id);
    }
    return o;
  }

  function follow(kind) {
    run = { kind, startedAt: null, here: false };
    polls = 0;
    notify();
    schedulePoll();
  }

  return {
    currentSyncRun() { return run ? { ...run } : null; },
    lastSyncOutcome() { return outcome; },
    markOutcomeSeen(o) { if (o && o === outcome) outcome.seen = true; },
    /** What is known of the steps now: { steps, auto, phone, ended }. */
    syncSteps() { return { steps: (job && job.steps) || [], auto: !!(job && job.auto), phone, ended }; },
    /** Watch the steps; → stop watching. */
    onSyncSteps(fn) {
      watchers.add(fn);
      lost = 0;
      if (goesOn()) schedulePoll();
      return () => watchers.delete(fn);
    },
    /** The window is shown again: the look that waited is made. */
    wake() { if (watchers.size && goesOn()) schedulePoll(); },
    onSyncRunChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    configureSyncRun(h) { hooks = { ...hooks, ...(h || {}) }; },

    async startSyncRun(kind, opts) {
      if (!SYNC_RUN_KINDS.includes(kind)) return null;
      if (run) return null; // one sync at a time — synchronous check-and-set
      run = { kind, startedAt: Date.now(), here: true };
      job = null; phone = null; owed = false; polls = 0; lost = 0;
      notify();
      if (watchers.size) schedulePoll();
      // Only the Sync page's "Delete them" sends tokens; every other start
      // is byte-for-byte the request it always was.
      const confirmed = opts && Array.isArray(opts.confirmDeletions)
        ? opts.confirmDeletions.filter((t) => typeof t === 'string' && t) : [];
      for (const t of confirmed) answeredTokens.set(t, Date.now());
      let next;
      try {
        const res = confirmed.length
          ? await env.fetch('/api/sync/' + kind, {
              method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ confirmDeletions: confirmed }),
            })
          : await env.fetch('/api/sync/' + kind, { method: 'POST' });
        let data = {};
        try { data = await res.json(); } catch { data = {}; }
        if (res.status === 409 && data && data.code === 'sync_running') {
          // Someone else's run (another window, the Context page) is going:
          // follow THAT one rather than reporting a failure.
          follow((data.running && data.running.kind) || kind);
          return null;
        }
        next = res.ok
          ? { kind, ok: true, message: describe(kind, data), result: data, error: null, at: new Date().toISOString(), seen: false }
          // 2026-11-19: the route's {error, detail, code} travel together, so
          // the page can show the technical detail and offer Replace token.
          : { kind, ok: false, message: null, error: (data && data.error) || 'That didn’t work.',
              detail: (data && typeof data.detail === 'string' && data.detail) || null,
              code: (data && typeof data.code === 'string' && data.code) || null,
              at: new Date().toISOString(), seen: false };
        if (!res.ok && data && isSyncDeletionCode(data.code) && data.details && typeof data.details === 'object') {
          next.details = data.details;
          next.confirmed = confirmed;
        }
      } catch (err) {
        next = { kind, ok: false, message: null, error: (err && err.message) || 'That didn’t work.', at: new Date().toISOString(), seen: false };
      }
      const push = next.result && (next.result.pushResult || next.result);
      let looked = null;
      if (watchers.size) {
        const p = looked = await readJob();
        noteJob(p);
        if (p && p.last && p.last.kind === kind && Array.isArray(p.last.steps)) next.steps = p.last.steps;
      }
      // No look since the answer (nobody watched, or it got none): the copy is still looked for once.
      if (push && push.phoneStarted && !looked) owed = true;
      const out = await settle(next);
      if (watchers.size && goesOn()) { polls = 0; schedulePoll(); }
      return out;
    },

    adoptServerSyncJob(payload) {
      if (run) return false;
      if (payload && 'phone' in payload) { phone = payload.phone || null; owed = false; }
      if (watchers.size && phoneGoes()) { polls = 0; schedulePoll(); }
      const r = payload && payload.running;
      if (!r || !SYNC_RUN_KINDS.includes(r.kind)) {
        // A run another page started (the Context page's Sync button) that
        // stopped on the deletion guard's question: bring the question here,
        // once per job, unless this page already holds that question.
        const last = payload && payload.last;
        if (last && last.state === 'failed' && SYNC_RUN_KINDS.includes(last.kind) && isSyncDeletionCode(last.code)
            && last.details && last.id != null && !askedJobs.has(last.id)
            && !answeredBefore(last)
            && !(outcome && outcome.details && outcome.details.confirmToken === last.details.confirmToken)) {
          outcome = failedFromJob(last);
          notify();
          return true;
        }
        return false;
      }
      job = Array.isArray(r.steps) ? r : null;
      follow(r.kind);
      return true;
    },

    // The person answered the question (Cancel): it is not asked again from
    // this outcome. The next sync re-counts and asks again if it still applies.
    dismissDeletionQuestion(o) {
      if (o && o === outcome && o.details) {
        if (typeof o.details.confirmToken === 'string') answeredTokens.set(o.details.confirmToken, Date.now());
        outcome = { ...o, details: null, seen: true, dismissed: true };
        notify();
      }
    },
  };
}

const runner = createSyncRunner({
  fetch: (...a) => fetch(...a),
  setTimeout: (...a) => setTimeout(...a),
  clearTimeout: (...a) => clearTimeout(...a),
  hidden: () => typeof document !== 'undefined' && document.hidden === true,
});

if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (!document.hidden) runner.wake(); });

export const currentSyncRun = runner.currentSyncRun;
export const lastSyncOutcome = runner.lastSyncOutcome;
export const markOutcomeSeen = runner.markOutcomeSeen;
export const onSyncRunChange = runner.onSyncRunChange;
export const configureSyncRun = runner.configureSyncRun;
export const startSyncRun = runner.startSyncRun;
export const adoptServerSyncJob = runner.adoptServerSyncJob;
export const dismissDeletionQuestion = runner.dismissDeletionQuestion;
export const syncSteps = runner.syncSteps;
export const onSyncSteps = runner.onSyncSteps;
