/**
 * /api/start: THE LIST AN AGENT SENT, AND THE PERSON'S PRESS ON IT (v4.26.0, "Just talk").
 *
 *   GET  /                 Home and the list of projects: what waits, what stopped halfway, what another computer started
 *   GET  /:id              the page of one list. Writes nothing.
 *   POST /:id/ticket       {what:'start'|'finish'|'undo', basis?, seen?}: a ticket for exactly what the page shows
 *   POST /:id/press        {ticket}, nothing else: what the ticket kept is what gets made
 *   POST /:id/put-away {} · GET, PUT /parent {path} · POST /seen {brain, project, version}
 *
 * THE ONLY DOOR to the press (start-run.js) and its Undo (start-undo.js): test-start-reach.js holds that no agent's process
 * reaches this file. Every GET refuses another site; everything that changes something needs the app's own Origin, takes a
 * closed body, and says a refusal by its code. No list text, name or path goes into a log.
 *
 * NO STATE BUT THE TICKETS (press-gate.js), and one thing remembered to stay light: which agent apps were found, for two
 * minutes and for the drawing of the page only. A ticket and a press always look themselves.
 */
import { Router } from 'express';
import path from 'node:path';
import { sameSiteOnly } from './setup-connect.js';
import * as SC from './setup-connect.js';
import { ownPage, issueTicket, takeTicket, refusal as ticketRefusal } from './press-gate.js';
import * as SI from '../brain/setup-install/index.js';
import * as sync from '../brain/sync.js';
import { getStartParent, setStartParent } from '../brain/config.js';
import { displayFolderPath } from '../brain/display-path.js';
import { cloudConfigUnreadable, readCloudSettings, readPublished, unreadableSettings } from '../brain/cloud-config.js';
import { getCloudPublishedPath, getStartDir } from '../brain/paths.js';
import { acquireLock } from '../brain/setup-install/lock.js';
import { sharedNeedsSummary } from '../brain/needs-summary.js';
import { loadList, loadLists, pruneLists, writeApp } from '../brain/start-list.js';
import { loadRun, loadRuns, onUndoneBack } from '../brain/start-runs.js';
import { checkFolder, startRefusal } from '../brain/start-check.js';
import { finishRun, startRun, startSettled } from '../brain/start-run.js';
import { isLive, isName, noteSeen, runFor, runState, startOverview, startPage, timeOfFile, usedElsewhere } from '../brain/start-page.js';

const router = Router();
const ID_RE = /^(?:[0-9a-f]{12}|\d{8}T\d{6}Z-[0-9a-f]{6})$/;   // a list's id, or a run's when its list is gone
const KIND = 'start';
/** How long a list has to stand there before it can be pressed. */
export const READ_MS = 2000;

const SENTENCES = {
  unexpected_fields: 'This request carries something it should not.',
  // Read by the person, not by an agent: start-list.js has its own words for that one.
  'list-unknown': 'This list is not here any more.',
  'list-over': 'This list is over.',
  not_ready: 'This list cannot start.',
  not_seen: 'Something is new. Look at it first.',
  failed: 'The Curator could not do that just now. Look again.',
};
const no = (res, status, reason, error = SENTENCES[reason], more = {}) => res.status(status).json({ ok: false, reason, error, ...more });
const refuse = (res, r, more = {}) => no(res, r.status || (r.reason === 'run-unknown' ? 404 : 409), r.reason, r.error, more);
const route = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (err) {
    if (err && err.code === 'config_unreadable') return next(err);   // its own sentence, 409 (user-errors.js)
    console.error(`[start] ${(err && err.code) || (err && err.name) || 'failed'}`);
    if (!res.headersSent) no(res, 500, 'failed');
  }
};
/** The body's fields are these and no others. */
const closed = (req, keys) => {
  const b = req.body;
  return !!b && typeof b === 'object' && !Array.isArray(b) && Object.keys(b).every((k) => keys.includes(k));
};

// ── what the checks, the press and the Undo ask of the rest of the app ────

/** Is the brain open to Claude & ChatGPT? When the settings cannot be read the answer that keeps more is yes. */
function ticked(brain) {
  const s = readCloudSettings();
  if (s && s.on && s.domains.includes(brain)) return true;
  return cloudConfigUnreadable() || !!unreadableSettings();
}
/** When the phone's copy was last made. `asOf` is the time of its backup, which can be older than the copy: the later one counts. */
async function phoneCopyAt() {
  try {
    const wrote = await timeOfFile(getCloudPublishedPath());
    if (wrote === null) return null;
    const p = readPublished();
    return p ? new Date(Math.max(wrote, Date.parse(p.asOf))).toISOString() : 'unknown';
  } catch { return 'unknown'; }
}

const FOUND_MS = 2 * 60 * 1000;
const found = new Map();   // request → {at, input}
async function lookForApps(request, o = {}) {
  const input = await SC.buildSetupInput(request, o);
  if (found.size >= 20) found.clear();
  found.set(JSON.stringify([request, o]), { at: performance.now(), input });
  return input;
}
const foundApps = async (request, o = {}) => {
  const k = found.get(JSON.stringify([request, o]));
  return k && performance.now() - k.at < FOUND_MS ? k.input : lookForApps(request, o);
};

let extra = null;
/** A suite's stand-ins for single looks. */
export function __setStartDepsForTest(d) { extra = d || null; found.clear(); }
function depsNow({ drawing = false } = {}) {
  return {
    installer: {
      buildSetupInput: drawing ? foundApps : lookForApps, planSetup: SI.planSetup, fingerprintPlan: SC.fingerprintPlan, applySetup: SI.applySetup,
      planUndo: SI.planUndo, executeUndo: SI.executeUndo, undoCtx: SC.undoCtx, installerCtx: SC.installerCtx,
    },
    // Not there: the checks refuse with "busy", never a guess.
    sentBefore: sync.sentBefore, heldByBackup: sync.heldByBackup,
    ticked: async (brain) => ticked(brain), phoneCopyAt, usedElsewhere, ...(extra || {}),
  };
}
const undoView = (u) => ({ what: u.what, goes: u.goes, why: u.why ?? null, brain: u.brain ?? null, project: u.project ?? null, ...(u.folder === undefined ? {} : { folder: u.folder }), ...(Array.isArray(u.apps) && u.apps.length ? { apps: u.apps } : {}) });
const undoer = () => (extra && extra.undoer ? extra.undoer : import('../brain/start-undo.js'));
// What was undone here never comes back in force: asked after every connect, backup and restore (start-runs.js undoneStaysOff).
onUndoneBack(async () => (await import('../brain/start-undo.js')).keepUndone());

const pageOf = (id, o = {}) => startPage(id, { parent: getStartParent(), deps: depsNow(o) });

/** What was started or taken back changes what Home and Setup say of the project; also which apps are connected. */
async function tellNeeds(place, gone) {
  found.clear(); SC.dropHarnessesCache();
  if (!place || !place.project) return;
  try {
    if (gone) sharedNeedsSummary().forget(place.brain, place.project);
    else await (await import('./setup.js')).refreshNeedsOf(place.brain, place.project);
  } catch { /* the next run reads it */ }
}

// ── reading ───────────────────────────────────────────────────────────────

router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
/** After the gates, never as `router.param`: that would run before them and tell another page which names are ids. */
const anId = (req, res, next) => (ID_RE.test(req.params.id) ? next() : no(res, 404, 'list-unknown'));

router.get('/', sameSiteOnly, route(async (_req, res) => { res.json(await startOverview()); }));

const parentView = (p) => ({ ok: true, path: p, display: p ? displayFolderPath(p) || p : null });
router.get('/parent', sameSiteOnly, route(async (_req, res) => { res.json(parentView(getStartParent())); }));

router.get('/:id', sameSiteOnly, anId, route(async (req, res) => {
  const r = await pageOf(req.params.id, { drawing: true });
  if (!r) return no(res, 404, 'list-unknown');
  res.json(r.page);
}));

// ── the ticket ────────────────────────────────────────────────────────────

router.post('/:id/ticket', ownPage, anId, route(async (req, res) => {
  const { id } = req.params; const b = req.body;
  if (!closed(req, ['what', 'basis', 'seen']) || !['start', 'finish', 'undo'].includes(b.what)) return no(res, 400, 'unexpected_fields');
  const give = (hold, more = {}) => res.json({ ok: true, ...issueTicket({ kind: KIND, group: id, hold: { id, what: b.what, ...hold }, waitMs: READ_MS }), ...more });

  if (b.what !== 'start') {
    if (b.basis !== undefined || b.seen !== undefined) return no(res, 400, 'unexpected_fields');
    const run = runFor(id, loadRuns(), await loadLists());
    if (!run) return refuse(res, startRefusal('run-unknown'));
    const state = runState(run);
    if (state === 'running' || state === 'undoing') return refuse(res, startRefusal('busy'));
    if (b.what === 'finish') {
      if (run.damaged) return refuse(res, startRefusal('run-unreadable'));
      if (run.state !== 'running') return refuse(res, startRefusal(run.state === 'done' ? 'run-done' : 'run-over'));
      return give({ runId: run.runId });
    }
    const u = await (await undoer()).previewUndo(run.runId, depsNow());
    if (!u || !u.ok) return refuse(res, u && u.error ? u : startRefusal('busy'));
    return give({ runId: run.runId, promise: u.promise }, { undo: undoView(u) });   // held to what the card says
  }

  if (typeof b.basis !== 'string' || (b.seen !== undefined && b.seen !== true)) return no(res, 400, 'unexpected_fields');
  const r = await pageOf(id);
  if (!r) return no(res, 404, 'list-unknown');
  const { page, check, entry } = r; const { shown } = entry.app || {};
  const noteShown = () => writeApp(id, { shown: { basis: check.basis, list: entry.list, at: new Date().toISOString() } });
  if (r.run) return no(res, 409, 'list-over', undefined, { page });
  if (page.state !== 'ready' && page.state !== 'changed') return no(res, 409, 'not_ready', undefined, { page });
  // What stands in the way is said before "something is new": while The Curator is busy it does not know what the page would show.
  if (!check.ok) {
    // The page is read while a problem stands too: what it showed is noted, so a list that changes meanwhile is marked as new.
    if (check.basis === b.basis && (!shown || b.seen === true) && !check.problems.some((p) => p.reason === 'busy') && (await noteShown()).ok && b.seen === true) return no(res, 409, check.problems[0].reason, check.problems[0].error, { page: (await pageOf(id) || r).page });
    return no(res, 409, check.problems[0].reason, check.problems[0].error, { page });
  }
  if (check.basis !== b.basis) return refuse(res, startRefusal('list_changed'), { page });
  if (page.state === 'changed' && b.seen !== true) return no(res, 409, 'not_seen', undefined, { page });
  if (!shown || shown.basis !== check.basis) {
    const w = await noteShown();
    if (!w.ok) return refuse(res, w);
  }
  const { basis, connect, instructions, connectFp, brainFacts } = check;
  give({ snapshot: { id, basis, hash: entry.hash, list: entry.list, sentAs: entry.sentAs, parent: getStartParent(), connect, instructions, connectFp, brainFacts } });
}));

// ── the press ─────────────────────────────────────────────────────────────

router.post('/:id/press', ownPage, anId, route(async (req, res) => {
  if (!closed(req, ['ticket'])) return no(res, 400, 'unexpected_fields', 'This press takes its ticket, and nothing else.');
  const taken = takeTicket(req.body.ticket, KIND);
  // A ticket shown for another list is used up as well, and says no more than that.
  const t = taken.ok && taken.hold.id !== req.params.id ? ticketRefusal('ticket_unknown') : taken;
  if (!t.ok) return refuse(res, t);
  const { what, snapshot, runId, promise } = t.hold;

  if (what === 'undo') {
    const out = await (await undoer()).undoRun(runId, depsNow(), { expect: promise });
    if (!out || !out.ok) return refuse(res, out && out.error ? out : startRefusal('busy'));
    const said = undoView(out);
    const run = loadRun(runId); const l = run && run.snapshot && run.snapshot.list;
    await tellNeeds(l && { brain: l.brain, project: l.project }, out.goes === 'trash' || out.why === 'gone');
    return res.json({ ok: true, runId, what, undone: said, kept: Array.isArray(out.kept) ? out.kept.length : 0 });
  }

  const out = what === 'finish' ? await finishRun(runId, depsNow()) : await startRun(snapshot, depsNow());
  if (!out.ok) return refuse(res, out);
  // The steps go on. When they are over the needs are read again, as after Orchestrate; lists long over go now, not in a GET.
  startSettled(out.runId).then(async () => {
    const run = loadRun(out.runId);
    await tellNeeds(run && run.snapshot && run.state === 'done' ? run.snapshot.list : null, false);
    await pruneLists();
  }).catch(() => {});
  res.json({ ok: true, runId: out.runId, what });
}));

router.post('/:id/put-away', ownPage, anId, route(async (req, res) => {
  if (!closed(req, [])) return no(res, 400, 'unexpected_fields');
  const { id } = req.params;
  const over = async () => {
    const entry = await loadList(id);
    if (!entry) return [404, 'list-unknown'];
    return !isLive(entry.state) || runFor(id, loadRuns(), await loadLists()) ? [409, 'list-over'] : null;
  };
  let not = await over();
  if (not) return no(res, ...not);
  // A start holds this lock from before it reads the list until it is over (start-run.js press): put away between its look and its
  // first save would answer OK and then be written over.
  let lock = null;
  try { lock = acquireLock(path.join(getStartDir(), 'run.lock')); } catch { /* busy */ }
  if (!lock || !lock.ok) return refuse(res, startRefusal('busy'));
  try {
    not = await over();   // the start that just let go of the lock may have made it
    if (not) return no(res, ...not);
    const w = await writeApp(id, { end: { state: 'put-away', at: new Date().toISOString() } });
    if (!w.ok) return refuse(res, w);
    res.json({ ok: true });
  } finally { lock.release(); }
}));

// ── the folder for new projects, and "opened here" ────────────────────────

router.put('/parent', ownPage, route(async (req, res) => {
  if (!closed(req, ['path']) || typeof req.body.path !== 'string' || !req.body.path.trim()) return no(res, 400, 'unexpected_fields');
  const p = req.body.path.trim(); const { platform, home } = SC.target();
  if (!path.isAbsolute(p)) return refuse(res, startRefusal('folder-refused'));
  const parent = path.resolve(p);
  const place = await checkFolder(parent, 'new-project', { platform, home }, { mayExist: true });
  if (place.reason) return refuse(res, startRefusal(place.reason, { parent }));
  // His own choice on the page is nothing new to him: a list that stood there as he had seen it still does, with the new folder.
  const same = [];
  for (const l of (await loadLists()).filter((x) => isLive(x.state) && x.app && x.app.shown)) {
    const r = await pageOf(l.id, { drawing: true });
    if (r && r.check && r.check.basis === l.app.shown.basis) same.push({ id: l.id, hash: l.hash });
  }
  const kept = setStartParent(parent);
  for (const s of same) {
    const r = await pageOf(s.id, { drawing: true });
    if (r && r.check && r.check.basis && r.entry.hash === s.hash) await writeApp(s.id, { shown: { basis: r.check.basis, list: r.entry.list, at: new Date().toISOString() } });
  }
  res.json(parentView(kept));
}));

router.post('/seen', ownPage, route(async (req, res) => {
  const b = req.body;
  if (!closed(req, ['brain', 'project', 'version']) || !isName(b.brain) || !isName(b.project) || !Number.isSafeInteger(b.version) || b.version < 1) return no(res, 400, 'unexpected_fields');
  // Only what is there: a page cannot fill the file with names.
  if ((await startOverview()).elsewhere.some((x) => x.brain === b.brain && x.project === b.project && x.version >= b.version)) await noteSeen({ brain: b.brain, project: b.project, version: b.version });
  res.json({ ok: true });
}));

export default router;
