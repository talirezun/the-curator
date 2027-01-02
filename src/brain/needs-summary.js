// src/brain/needs-summary.js — M5: Agents' brain needs for Home, computed in
// the BACKGROUND and kept, so Home's count never depends on whether a project
// page was opened.
//
//   · The check is the project page's own (the compute function the route
//     hands in: setup.js `projectNeedsFor`) — free and local, no paid call.
//   · ≤ 1 run per MIN_INTERVAL_MS (5 min); a request NEVER waits for a run: it
//     answers with what is kept (possibly nothing yet, `computing: true`) and
//     starts a run when the kept answer is older than the interval.
//   · Projects are read one at a time — v4.17.0: the projects IN USE on this
//     computer first, then newest save — at most max(MAX_PROJECTS, in use)
//     (a cap of 12 by newest save alone could leave an in-use project
//     unchecked, and Setup would then say "Checking…" for ever).
//   · Memory only; nothing is written, nothing leaves this computer.
//   · v4.17.0: ONE instance (`sharedNeedsSummary()`) read by
//     /api/memory/projects/needs-summary AND Setup's overview, so Home and
//     Setup can never keep two answers; `refresh(domain, project)` re-checks
//     one project at once (after a folder is set, an apply, an instructions
//     or exclude apply). Each kept entry carries `inUse: true|false`.

import { existsSync } from 'node:fs';
import { cloudSavesDir } from './paths.js';
import { getDomainsDir } from './config.js';
import { askedOf } from './task-asker.js';
import { folderGone } from './copy-folders.js';
import { noteFolderChange } from './git-limit.js';
import { isStaleIncoming } from '../public/next/shared/project-mark.js';
import { TEAM_SEAT, TEAM_TASKS, TEAM_WRONG_PERSON, joinList, personLabel, possessive, projectRow } from '../public/next/shared/words.js';
import { fmtAge } from '../public/next/shared/format.js';
import { checkStateOf } from '../public/next/shared/needs-snooze-rule.js';
import { STOPPED } from '../public/next/shared/pass-view.js';
import { matchTeamPath } from './team-view.js';
import { fromWire, heldOf } from './orchestration-view.js';

export const MIN_INTERVAL_MS = 5 * 60 * 1000;
export const MAX_PROJECTS = 12;
/**
 * v4.17.1 (E9): the app's FIRST run waits this long after the first read, so
 * it never adds its git reads to the page-load burst (every view's first
 * reads land in the same 3–5 s). Home and Setup say "checking" meanwhile.
 */
export const FIRST_RUN_DELAY_MS = 8 * 1000;

/** How many projects one run checks: max(12, the number in use here). Pure. */
export function capFor(inUseCount, maxProjects = MAX_PROJECTS) {
  const n = Number.isInteger(inUseCount) && inUseCount > 0 ? inUseCount : 0;
  return Math.max(maxProjects, n);
}

/** When the project was saved, on the agent's clock; the file's time (when it reached this disk) only without one. Pure. */
const savedAtOf = (r) => (Number.isFinite(Date.parse(r.writtenAt || '')) ? r.writtenAt : r.lastWriteAt || null);

/**
 * The order a run checks projects in: in use here first, then the newest
 * save (the agent's own time), then the store's own order. Pure; `inUse` is a Set of
 * `domain/project` keys.
 */
export function orderForRun(rows, inUse) {
  const set = inUse instanceof Set ? inUse : new Set();
  return (Array.isArray(rows) ? rows : []).map((r, i) => ({ r, i, u: set.has(`${r.domain}/${r.project}`) ? 1 : 0 }))
    .sort((a, b) => (b.u - a.u) || ((Date.parse(savedAtOf(b.r) || '') || 0) - (Date.parse(savedAtOf(a.r) || '') || 0)) || (a.i - b.i))
    .map((x) => x.r);
}

export function createNeedsSummary({ listProjects, compute, inUseOf = null, knowledgeOnlyOf = null, readHereOf = null, afterRun = null, prepare = null, now = () => Date.now(), minIntervalMs = MIN_INTERVAL_MS, maxProjects = MAX_PROJECTS, firstDelayMs = 0 } = {}) {
  let kept = new Map();      // `${domain}/${project}` → { slug, domain, needs, checkedAt }
  let lastRunAt = -Infinity;
  let running = null;
  let waiting = null;        // the first run's delay timer (E9)
  let firstDone = false;
  let ended = false;   // has a run come to its end since the app started?
  let syncedAt = null;       // this computer's last backup (ms), from noteSynced
  const pressed = new Map();   // `${domain}/${project}` → how many checks a press is waiting for (v4.22.0)
  const forgotten = new Map(); // `${domain}/${project}` → when it was forgotten (F5): a run that began before keeps no answer for it

  // v4.17.0 gate (bug 5): a "newer handoffs" row read before the last backup
  // is stale (that backup brought them in) — never served, by the ONE rule
  // (shared/project-mark.js isStaleIncoming) Home and projectMark apply.
  // v4.26.1: a duplicate-folder row whose folder is gone on disk is dropped on every read.
  const keepNeed = (n, checkedAt) => {
    if (syncedAt !== null && isStaleIncoming(n, checkedAt, syncedAt)) return false;
    if (n && typeof n.needId === 'string' && n.needId.startsWith('copy:')) {
      const rp = n.folders && n.folders.repo && n.folders.repo.path;
      const cp = n.folders && n.folders.copy && n.folders.copy.path;
      if (typeof rp !== 'string' || !rp || typeof cp !== 'string' || !cp) return false;
      if (folderGone(rp) || folderGone(cp)) return false;
    }
    return true;
  };
  const fresh = (e) => (!Array.isArray(e.needs) ? e
    : { ...e, needs: e.needs.filter((n) => keepNeed(n, e.checkedAt)) });

  async function run() {
    lastRunAt = now();
    const startedAt = lastRunAt;
    let rows = [];
    try { rows = (await listProjects()) || []; } catch { rows = []; }
    rows = rows.filter((r) => r && typeof r.domain === 'string' && typeof r.project === 'string');
    // In use here, by the ONE rule (setup.js attachInUse via the overview's
    // projectInUseHere). A project whose use could not be read counts as not
    // in use for the ORDER only — it is still checked when the cap allows.
    const inUse = new Set();
    if (typeof inUseOf === 'function') {
      let map = null;
      try { map = await inUseOf(rows); } catch { map = null; }
      if (map instanceof Map) for (const [k, v] of map) if (v === true) inUse.add(k);
    }
    const ordered = orderForRun(rows, inUse).slice(0, capFor(inUse.size, maxProjects));
    // v4.17.1 (E2): what every project's check shares (the knowledge folder's
    // Sync status) is read ONCE per run and handed to each check.
    let ctx = {};
    // v4.19.0 (F14): when an agent harness last read each project here, read once per run.
    let reads = null;
    if (typeof readHereOf === 'function') { try { reads = await readHereOf(); } catch { reads = null; } }
    if (typeof prepare === 'function') { try { ctx = (await prepare()) || {}; } catch { ctx = {}; } }
    const next = new Map();
    for (const r of ordered) {
      const key = `${r.domain}/${r.project}`;
      if ((forgotten.get(key) || -Infinity) >= startedAt) continue;
      const entry = await checkOne(r.domain, r.project, inUse.has(key), ctx, reads);
      if (entry) next.set(key, { ...entry, savedAt: savedAtOf(r) });
      else if (kept.has(key)) next.set(key, { ...kept.get(key), inUse: inUse.has(key) });   // a failed check keeps the last answer
    }
    // A refresh that landed while this run was going is newer than anything it read.
    for (const [k, v] of kept) if (v && v.refreshedAt && v.refreshedAt >= startedAt && !next.has(k)) next.set(k, v);
    // F5: a project forgotten while this run was going (renamed away, deleted) keeps no answer from it.
    for (const [k, at] of forgotten) { if (at >= startedAt) next.delete(k); else forgotten.delete(k); }
    kept = next;
    if (typeof afterRun === 'function') { try { await afterRun(); } catch { /* the next run */ } }
  }

  async function checkOne(domain, project, inUse, ctx = {}, reads = null) {
    let needs = null;
    let commit = null;
    try {
      const got = await compute(domain, project, ctx);
      // v4.21.0 (F1): the check may answer {needs, commit}: the Curator files that wait to be committed, read from facts.
      if (Array.isArray(got)) needs = got;
      else if (got && Array.isArray(got.needs)) { needs = got.needs; commit = got.commit && Array.isArray(got.commit.files) && got.commit.files.length ? got.commit : null; }
    } catch { needs = null; }
    if (needs === null) return null;
    // `knowledgeOnly` (the domain's own project, which never needs a folder):
    // carried so every reader of this answer passes projectMark the same facts.
    let knowledgeOnly = false;
    if (typeof knowledgeOnlyOf === 'function') { try { knowledgeOnly = (await knowledgeOnlyOf(domain, project)) === true; } catch { knowledgeOnly = false; } }
    const readHereAt = reads && typeof reads.newest === 'function' ? reads.newest(domain, project) : null;
    return { slug: project, domain, needs, checkedAt: new Date(now()).toISOString(), inUse: inUse === true, knowledgeOnly, ...(readHereAt ? { readHereAt } : {}), ...(commit ? { commit } : {}) };
  }

  /**
   * Re-check ONE project now (after its folder was set, an apply, an
   * instructions or exclude apply) and keep the answer; the next read shows
   * it. Resolves to the kept entry, or null when the check could not run
   * (the last answer stays). `press`: the person just changed this project, so
   * until the check has answered the old answer is not told: it reads "Checking…".
   */
  async function refresh(domain, project, { press = false } = {}) {
    if (typeof domain !== 'string' || typeof project !== 'string') return null;
    const key = `${domain}/${project}`;
    if (!press) return refreshOne(domain, project, key);
    pressed.set(key, (pressed.get(key) || 0) + 1);
    try { return await refreshOne(domain, project, key); } finally { const n = pressed.get(key) - 1; if (n > 0) pressed.set(key, n); else pressed.delete(key); }
  }
  async function refreshOne(domain, project, key) {
    let inUse = kept.has(key) ? kept.get(key).inUse === true : false;
    if (typeof inUseOf === 'function') {
      try { const m = await inUseOf([{ domain, project }]); if (m instanceof Map && m.has(key)) inUse = m.get(key) === true; } catch { /* keep */ }
    }
    let reads = null;
    if (typeof readHereOf === 'function') { try { reads = await readHereOf(); } catch { reads = null; } }
    const entry = await checkOne(domain, project, inUse, {}, reads);
    if (!entry) return null;
    entry.refreshedAt = now();
    forgotten.delete(key);   // the name is a project again (renamed back, made anew)
    entry.savedAt = kept.has(key) ? kept.get(key).savedAt || null : null;
    kept.set(key, entry);
    return fresh(entry);
  }

  /** Start a run when due; never awaited by a request. */
  function startRun() {
    firstDone = true;
    running = run().catch(() => {}).finally(() => { running = null; ended = true; });
    return running;
  }
  function poke() {
    if (running || waiting) return true;
    if (now() - lastRunAt < minIntervalMs) return false;
    if (!firstDone && firstDelayMs > 0) {
      let fire;
      const p = new Promise((resolve) => { fire = resolve; });
      const t = setTimeout(() => { waiting = null; startRun().finally(fire); }, firstDelayMs);
      if (t && typeof t.unref === 'function') t.unref();
      waiting = p;
      return true;
    }
    startRun();
    return true;
  }

  /** What is told of an entry: while a press waits for its check, that it is being checked, never what it was before. */
  const tell = (e) => (pressed.has(`${e.domain}/${e.slug}`) ? { slug: e.slug, domain: e.domain, needs: null, checking: true, checkedAt: e.checkedAt, inUse: e.inUse, knowledgeOnly: e.knowledgeOnly } : fresh(e));

  function read() { return answer(poke()); }
  /** The same answer without starting a check: for a reading that may not write or wait (the widget, brain/glance.js). */
  function peek() {
    const at = new Map([...kept.values()].map((e) => [`${e.domain}/${e.slug}`, e.savedAt || null]));
    const a = answer(!!(running || waiting));
    return { ...a, known: kept.size > 0 || lastRunAt !== -Infinity, projects: a.projects.map((e) => ({ ...e, savedAt: at.get(`${e.domain}/${e.slug}`) })) };
  }
  function answer(computing) {
    // The answer's shape is unchanged (+ `inUse`, + `lastSyncAt`, + `first` until the first run has ended); `refreshedAt` stays inside.
    return { ok: true, computing: computing || pressed.size > 0, ...(computing && !ended ? { first: true } : {}), lastSyncAt: syncedAt === null ? null : new Date(syncedAt).toISOString(),
      projects: [...kept.values()].map(({ refreshedAt, savedAt, ...e }) => tell({ ...e, inUse: e.inUse === true })) };   // eslint-disable-line no-unused-vars
  }

  /** The kept entry of one project (no run started), or null. */
  function entryOf(domain, project) {
    const e = kept.get(`${domain}/${project}`);
    if (!e) return null;
    const { refreshedAt, savedAt, ...rest } = e;   // eslint-disable-line no-unused-vars
    return tell({ ...rest, inUse: rest.inUse === true });
  }

  /**
   * A backup finished on this computer at `at` (ISO or ms): what it brought
   * in is no longer waiting, and every project is checked again at the next
   * read (the run is due at once).
   */
  function noteSynced(at) {
    const ms = typeof at === 'string' ? Date.parse(at) : at;
    if (!Number.isFinite(ms)) return;
    if (syncedAt === null || ms > syncedAt) syncedAt = ms;
    lastRunAt = -Infinity;
  }

  /**
   * F44: the fast lane brought something here, or lost its copy. A kept "newer handoffs" row is checked again
   * at once, so Home and the widget say what the project page says; after a loss every project is, at the next read.
   */
  async function noteLane({ lost = false } = {}) {
    if (lost) lastRunAt = -Infinity;
    for (const e of [...kept.values()]) {
      if (Array.isArray(e.needs) && e.needs.some((n) => n && n.kind === 'sync-incoming')) await refresh(e.domain, e.slug);
    }
  }

  /**
   * v4.21.0 (F5): a project was renamed away or deleted here: its kept answer goes at once, so Home, Setup and
   * the widget never speak of a name that is gone (a run that is going drops it too: it is not in `kept` when it ends).
   */
  function forget(domain, project) {
    if (typeof domain !== 'string' || typeof project !== 'string') return false;
    const key = `${domain}/${project}`;
    forgotten.set(key, now());
    return kept.delete(key);
  }

  return { read, peek, poke, refresh, forget, entryOf, noteSynced, noteLane, whenIdle: () => running || waiting || Promise.resolve(), _reset() { kept = new Map(); lastRunAt = -Infinity; syncedAt = null; } };
}

// ── The ONE instance ──────────────────────────────────────────────────────
// Created on first use with the app's own functions (imported lazily: the
// project list, the project page's own check — setup.js projectNeedsFor —
// and the in-use rule — setup-overview.js projectsInUseHere). Tests replace
// the functions with __setSharedNeedsSummaryDeps (which also drops the
// instance) — never set in production.
let _shared = null;
let _sharedDeps = null;

async function defaultListProjects() {
  const ws = await import('./working-state.js');
  const r = await ws.listAllProjects();
  return r && r.ok !== false && Array.isArray(r.projects) ? r.projects : [];
}
async function defaultCompute(domain, project, ctx = {}) {
  return (await import('../routes/setup.js')).projectNeedsFor(domain, project, ctx);
}
async function defaultPrepare() {
  // E2: the knowledge folder's Sync status, read once per run (null: each check reads its own).
  try { return { syncStatus: await (await import('./sync.js')).getStatus() }; } catch { return {}; }
}
function firstDelayFromEnv() {
  const n = Number(process.env.CURATOR_NEEDS_FIRST_DELAY_MS);
  return Number.isFinite(n) && n >= 0 ? n : FIRST_RUN_DELAY_MS;
}
async function defaultKnowledgeOnlyOf(domain, project) {
  return (await import('./working-state.js')).isDefaultProject(domain, project) === true;
}
async function defaultReadHereOf() {
  return (await import('./project-reads.js')).projectReadsHere();
}
/** The run is the app's own background work, so it is where the proof of a read is kept (project-reads.js). */
async function defaultAfterRun() {
  await (await import('./project-reads.js')).keepProjectReads();
}
async function defaultInUseOf(rows) {
  return (await import('../routes/setup-overview.js')).projectsInUseHere(rows);
}

export function sharedNeedsSummary() {
  if (!_shared) {
    const d = _sharedDeps || {};
    _shared = createNeedsSummary({
      listProjects: d.listProjects || defaultListProjects,
      compute: d.compute || defaultCompute,
      inUseOf: Object.hasOwn(d, 'inUseOf') ? d.inUseOf : defaultInUseOf,
      knowledgeOnlyOf: Object.hasOwn(d, 'knowledgeOnlyOf') ? d.knowledgeOnlyOf : defaultKnowledgeOnlyOf,
      readHereOf: Object.hasOwn(d, 'readHereOf') ? d.readHereOf : (d.compute ? null : defaultReadHereOf),
      afterRun: Object.hasOwn(d, 'afterRun') ? d.afterRun : (d.compute ? null : defaultAfterRun),
      prepare: Object.hasOwn(d, 'prepare') ? d.prepare : (d.compute ? null : defaultPrepare),
      // Tests that plant their own functions run at once; the app waits (E9).
      firstDelayMs: Number.isFinite(d.firstDelayMs) ? d.firstDelayMs : (_sharedDeps ? 0 : firstDelayFromEnv()),
      ...(d.now ? { now: d.now } : {}),
      ...(Number.isFinite(d.minIntervalMs) ? { minIntervalMs: d.minIntervalMs } : {}),
    });
    if (_lastSynced !== null) _shared.noteSynced(_lastSynced);
  }
  return _shared;
}

/**
 * A backup succeeded on this computer (brain/sync.js recordSyncSuccess): the
 * ONE instance forgets what it brought in and re-checks at the next read.
 * Never throws; writes nothing (stdout stays clean for the MCP).
 */
let _lastSynced = null;
let _onBackup = null;
/** The app's one listener (server.js): a backup can bring a Team project or a first handoff, so the travel tick wakes. */
export function onBackupSucceeded(fn) { _onBackup = typeof fn === 'function' ? fn : null; }
export function noteBackupSucceeded(at) {
  try { if (_onBackup) Promise.resolve(_onBackup()).catch(() => {}); } catch { /* never fails a backup */ }
  try {
    const ms = typeof at === 'string' ? Date.parse(at) : at;
    if (!Number.isFinite(ms)) return;
    _lastSynced = _lastSynced === null ? ms : Math.max(_lastSynced, ms);
    if (_shared) _shared.noteSynced(ms);
  } catch { /* never fails a backup */ }
}

/** The fast lane's word to the ONE instance (lane.js); nothing to do before the first check. Never throws. */
export function noteLaneChanged(o) {
  // v4.24.0: what another computer sent is news to every picture on screen, like a save here: the kept answers are from before it.
  // Its copies lie outside the knowledge folder, so nobody else tells (Home and All projects saw it up to a minute late).
  noteFolderChange('state/');
  return _shared ? _shared.noteLane(o).catch(() => {}) : Promise.resolve();
}

/** TEST-ONLY: replace the instance's functions (null → the app's own) and drop the instance. */
export function __setSharedNeedsSummaryDeps(d) { _sharedDeps = d || null; _shared = null; }
/** TEST-ONLY: drop the instance (the next read makes a fresh one). */
export function __resetSharedNeedsSummary() { _shared = null; }

/** Another agent's words as one line of plain text. */
const oneLine = (v) => String(typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Whether a merge task was checked by a named reviewer other than its builder. */
function checkOfTask(t) {
  const state = checkStateOf(t);
  const rev = t && t.reviewed && typeof t.reviewed === 'object' ? t.reviewed : null;
  const agent = state !== 'none' && rev && typeof rev.agent === 'string' && rev.agent ? rev.agent : null;
  return agent ? { state, agent } : { state };
}

/**
 * v4.18.0 (CONTRACT-v4180 §6, GET /api/needs): one row per ORCHESTRATED
 * project with ◆ tasks — a task Blocked (it waits on the owner, §2.4 rule 5)
 * or In review with `merge: you`. Pure over `orchestrationOverview()` rows.
 * Never snoozable: by rule it waits on you.
 *   { kind: 'tasks', level: 'amber', title, detail, domain, project, ids, tasks: [{id, why}],
 *     fix: { kind: 'page', label: 'Review…', target: { view, tab, task, domain, project } } }
 */
export function taskNeedsRows(projects, { answered } = {}) {
  const out = [];
  const ans = answered instanceof Map ? answered : null;
  for (const p of Array.isArray(projects) ? projects : []) {
    if (!p || !p.on || !p.board || !Array.isArray(p.board.tasks)) continue;
    const skip = ans ? ans.get(`${p.domain}/${p.project}`) : null;
    const ny = p.board.tasks.filter((t) => t.needsYou === 'merge' || (t.needsYou === 'blocked' && !(skip && skip.has(t.id))));
    if (!ny.length) continue;
    const merge = ny.filter((t) => t.needsYou === 'merge').length;
    const blocked = ny.length - merge;
    const detail = [merge ? `${merge} need${merge === 1 ? 's' : ''} your review` : null, blocked ? `${blocked} blocked` : null]
      .filter(Boolean).join(' · ');
    out.push({
      kind: 'tasks', level: 'amber', title: p.project, detail, domain: p.domain, project: p.project,
      ids: ny.map((t) => t.id),
      // Per task, why it waits on you: 'merge' (In review, `merge: you`) or
      // 'blocked'. ('review' is reserved: an ordinary In review task is
      // reviewed by an agent, never by the owner, so it is never a row.)
      // v4.22.0 (C1 F8): a Blocked task carries what it asks: the worker's own note, or the planner's when the planner set it.
      tasks: ny.map((t) => {
        if (t.needsYou === 'merge') {
          return {
            id: t.id, why: 'merge', title: oneLine(t.title), check: checkOfTask(t),
            ...(t.github && t.github.clash === true ? { clash: true, ...(t.github.base ? { base: t.github.base } : {}) } : {}),
            ...(t.github && t.github.state === 'closed' ? { closed: true } : {}),
            ...(t.pr ? { pr: true } : {}),
            ...(t.opened && typeof t.opened.at === 'string' ? { opened: { at: t.opened.at } } : {}),
            ...(t.openedNews === true ? { news: true } : {}),
          };
        }
        const a = askedOf({ ...t, state: 'blocked' }, p.reports, p.orch && p.orch.orchestrator);
        const q = a ? oneLine(a.text) : '';
        return { id: t.id, why: 'blocked', ...(q ? { question: q } : {}), ...(a && a.agent ? { asker: { agent: a.agent, title: t.title || '' } } : {}) };
      }),
      fix: { kind: 'page', label: 'Review…', target: { view: 'projects', tab: 'now', task: (ny.find((t) => t.needsYou === 'blocked') || ny[0]).id, domain: p.domain, project: p.project } },
    });
  }
  return out;
}

/**
 * v4.19.0 (contract v4190 §6, §13): what a TEAM adds to Needs you, over
 * orchestration-view.js teamsOf(). Pure; [] without a Team project. A
 * merge or a question that waits for the person who started the project is the
 * `tasks` row above, and only on their computers (the store decides it).
 *
 *   offer         tasks or reviews somebody asks THIS person to take, one row a project and kind;
 *                 and the request to plan the tasks
 *   held-back     GitHub reports that another account changed someone's part, one row each
 *   not-sent      a short handoff that seems to hold a password or key stayed here
 *   team-stopped  the exchange with the team stopped, with its plain sentence
 *
 * A row: { key, kind, level: 'amber', title, detail, domain, project, ids, from?, fix }.
 * `title` and `detail` are final: Home and the widget show the same words.
 * "Waiting for GitHub to confirm" is never a row (Amendment O1), and nothing here is snoozable.
 */
export function teamNeedsRows(teams, now = Date.now()) {
  const out = [];
  for (const { domain, project, view, status, apart } of Array.isArray(teams) ? teams : []) {
    if (!view) continue;
    const at = `${domain}/${project}`;
    const base = { level: 'amber', domain, project };
    const page = (label, extra = {}) => ({ kind: 'page', label, target: { view: 'projects', tab: 'now', domain, project, ...extra } });
    for (const kind of ['build', 'review']) {
      const list = view.offers.filter((o) => o.kind === kind);
      if (!list.length) continue;
      const owner = view.owner.shown;
      // Who wrote the tasks asks (the person who plans), in their own name.
      const from = list[0].from ? fromWire(list[0].from) : null;
      const who = from ? from.name : owner;
      const say = kind === 'build' ? TEAM_TASKS.askedTitle : TEAM_TASKS.reviewAsked;
      const ids = list.map((o) => o.task);
      out.push({ ...base, key: `offer:${kind}:${at}`, kind: 'offer', title: say(who, joinList(ids), list.length === 1 ? list[0].title : '').trim(),
        detail: TEAM_TASKS.askedDetail(from ? fmtAge(from.asOf, now) : null), ids, from, fix: page(ids.length > 1 ? TEAM_TASKS.readTasks : TEAM_TASKS.readTask, { task: ids[0] }) });
    }
    const p = view.orchestratorOffer;
    if (p && p.toYou) {
      out.push({ ...base, key: `offer:plan:${at}`, kind: 'offer', title: `${view.owner.shown} asks you to plan the tasks`, detail: projectRow(project), ids: [], offer: p.number, from: null, fix: page('Answer…', { plan: true }) });
    }
    const people = view.people.map((x) => x.name || x.shown);
    for (const h of heldOf(view, status)) {
      out.push({ ...base, key: `held-back:${at}:${h.id}`, kind: 'held-back', title: TEAM_WRONG_PERSON.title(h.by || 'Another account', h.name),
        detail: TEAM_WRONG_PERSON.detail(fmtAge(h.at, now), personLabel(h.name, people)), ids: [], from: null, fix: page(TEAM_WRONG_PERSON.see, { held: h.id }) });
    }
    const unsent = (status && Array.isArray(status.notSent) ? status.notSent : []).map((x) => matchTeamPath(String((x && x.path) || ''))).filter((m) => m && m.key === view.key);
    const tasks = [...new Set(unsent.map((m) => m.task).filter(Boolean))];
    if (unsent.length) {
      out.push({ ...base, key: `not-sent:${at}`, kind: 'not-sent', title: projectRow(project),
        detail: tasks.length ? `The handoff for ${joinList(tasks)} was not sent: it seems to contain a password or key` : 'A change was not sent to the team: it seems to contain a password or key',
        ids: tasks, from: null, fix: page('Open Tasks…', tasks.length ? { task: tasks[0] } : {}) });
    }
    const noToken = !!status && status.reason === 'team-no-connection';
    // "Not on this computer" is an answer, not a need.
    if (status && status.state === 'stopped' && !(noToken && apart)) {
      out.push({ ...base, key: `team-stopped:${at}`, kind: 'team-stopped', reason: status.reason || null, title: projectRow(project),
        detail: noToken ? TEAM_SEAT.needs(project) : typeof status.message === 'string' && status.message ? status.message : 'The team’s tasks are not exchanged right now.', ids: [], from: null,
        fix: { kind: 'door', label: 'Fix in Setup', target: { section: 'agents-brain', item: `project:${at}`, flow: 'team', step: 1, args: { domain, project } } } });
    }
  }
  return out;
}

/** Pure: Home "Needs you" rows for cloud tasks waiting for the owner's answer. */
export function askRows(list) {
  const out = [];
  for (const a of Array.isArray(list) ? list : []) {
    if (!a || typeof a.domain !== 'string' || !a.domain || typeof a.project !== 'string' || !a.project || typeof a.id !== 'string' || !a.id) continue;
    const pr = Number.isInteger(a.pr) && a.pr > 0 ? a.pr : null;
    const url = typeof a.url === 'string' && a.url ? a.url : null;
    out.push({
      kind: 'asks',
      key: `asks:${a.domain}/${a.project}:${a.id}`,
      level: 'amber',
      title: `${a.id} waits for your answer`,
      detail: a.project,
      domain: a.domain,
      project: a.project,
      task: a.id,
      ids: [a.id],
      since: a.since ?? null,
      url,
      pr,
      q: typeof a.q === 'string' ? a.q : '',
      ...(a.opened && typeof a.opened.at === 'string' ? { opened: { at: a.opened.at } } : {}),
      ...(a.news === true ? { news: true } : {}),
      fix: {
        kind: 'asks',
        label: pr ? `Open #${pr}` : 'Open on GitHub',
        target: { domain: a.domain, project: a.project, task: a.id, url },
      },
    });
  }
  return out;
}

/** Pure: Home "Needs you" rows for stuck cloud tasks (order mismatch or unchecked past limit), and one for a project whose cloud agents are stopped. */
export function stuckRows(list) {
  const out = [];
  for (const s of Array.isArray(list) ? list : []) {
    if (!s || typeof s.domain !== 'string' || !s.domain || typeof s.project !== 'string' || !s.project || typeof s.id !== 'string' || !s.id) continue;
    const all = s.what === 'stopped';
    if (s.what !== 'order' && s.what !== 'unchecked' && !all) continue;
    const pr = Number.isInteger(s.pr) && s.pr > 0 ? s.pr : null;
    out.push({
      kind: 'stuck',
      key: `stuck:${s.domain}/${s.project}:${s.id}`,
      level: 'amber',
      title: all ? STOPPED : s.what === 'order' ? `${s.id} was not taken` : `${s.id} was not checked`,
      detail: s.project,
      domain: s.domain,
      project: s.project,
      task: all ? null : s.id,
      ids: all ? [] : [s.id],
      what: s.what,
      pr,
      fix: {
        kind: 'tasks',
        label: 'Review…',
        target: { domain: s.domain, project: s.project, ...(all ? {} : { task: s.id }) },
      },
    });
  }
  return out;
}

/** Waiting questions of one project right now, using the same sources as GET /api/needs. Never throws. */
export async function questionsNow(domain, project, now = Date.now()) {
  try {
    const [{ passWorkersKept }, { asksOf }, { projectGitHub }, ws] = await Promise.all([
      import('../routes/computers.js'),
      import('./pass-check.js'),
      import('./orchestration-view.js'),
      import('./working-state.js'),
    ]);
    const groups = await passWorkersKept(now);
    const grp = (Array.isArray(groups) ? groups : []).find((g) => g && g.domain === domain && g.project === project);
    const items = grp && Array.isArray(grp.items) ? grp.items : [];
    let tasks = [];
    try {
      const tb = await ws.readTaskBoard(domain, project);
      if (tb && tb.board && Array.isArray(tb.board.tasks)) tasks = tb.board.tasks;
    } catch { tasks = []; }
    let repository = null;
    try {
      const gh = await projectGitHub(domain, project);
      repository = gh && gh.repo ? gh.repo : null;
    } catch { repository = null; }
    return asksOf(domain, project, { items, tasks, repository });
  } catch {
    return [];
  }
}

async function passAndAsksOf(projects, now) {
  let groups = [];
  try {
    const { passWorkersKept } = await import('../routes/computers.js');
    const raw = await passWorkersKept(now);
    groups = Array.isArray(raw) ? raw : [];
  } catch { groups = []; }

  const projByKey = new Map();
  for (const p of Array.isArray(projects) ? projects : []) {
    if (p && p.domain && p.project) projByKey.set(`${p.domain}/${p.project}`, p);
  }

  let asked = [];
  let asksOfFn = null;
  let stuckOfFn = null;
  let passForHome = null;
  try {
    const pc = await import('./pass-check.js');
    asked = pc.askedProjects();
    asksOfFn = pc.asksOf;
    stuckOfFn = pc.stuckOf;
    passForHome = pc.passForHome;
  } catch { asked = []; asksOfFn = null; stuckOfFn = null; }

  const byKey = new Map();
  for (const g of groups) {
    if (!g || !g.domain || !g.project) continue;
    byKey.set(`${g.domain}/${g.project}`, { domain: g.domain, project: g.project, items: Array.isArray(g.items) ? g.items : [], inAsked: false });
  }
  for (const a of asked) {
    if (!a || !a.domain || !a.project) continue;
    const k = `${a.domain}/${a.project}`;
    const cur = byKey.get(k);
    if (cur) cur.inAsked = true;
    else byKey.set(k, { domain: a.domain, project: a.project, items: [], inAsked: true });
  }

  const candidates = [...byKey.values()].filter((g) => g.inAsked
    || g.items.some((it) => it && ((it.open === true && it.place === 'cloud') || (it.place === 'cloud' && typeof it.asksAt === 'string' && it.asksAt))));
  if (!candidates.length) return { asks: [], stuck: [], pass: [], answered: new Map() };

  const { projectGitHub } = await import('./orchestration-view.js');
  const enriched = await Promise.all(candidates.map(async (g) => {
    let repository = null;
    try {
      const gh = await projectGitHub(g.domain, g.project);
      repository = gh && gh.repo ? gh.repo : null;
    } catch { repository = null; }
    const p = projByKey.get(`${g.domain}/${g.project}`);
    const hasPlan = Boolean(p && p.on);
    const tasks = p && p.board && Array.isArray(p.board.tasks) ? p.board.tasks : [];
    return { ...g, repository, hasPlan, tasks };
  }));

  let asks = [];
  const answered = new Map();
  if (asksOfFn) {
    try {
      const perProj = [];
      let total = 0;
      for (const g of enriched) {
        const list = asksOfFn(g.domain, g.project, { items: g.items, tasks: g.tasks, repository: g.repository });
        if (list.length) { perProj.push({ domain: g.domain, project: g.project, list }); total += list.length; }
      }
      if (total > 0) {
        const { readOpened, withAskOpened } = await import('./pull-opened.js');
        const openedMap = readOpened();
        const flat = [];
        for (const { domain, project, list } of perProj) {
          const annotated = withAskOpened(domain, project, list, now, openedMap);
          const idSet = new Set();
          for (const item of annotated) {
            idSet.add(item.id);
            flat.push({ domain, project, ...item });
          }
          answered.set(`${domain}/${project}`, idSet);
        }
        asks = askRows(flat);
      }
    } catch { asks = []; answered.clear(); }
  }

  let stuck = [];
  if (stuckOfFn) {
    try {
      const flat = [];
      for (const g of enriched) {
        const list = stuckOfFn(g.domain, g.project, { items: g.items, tasks: g.tasks });
        for (const item of list) {
          flat.push({ domain: g.domain, project: g.project, ...item });
          // The agent that stopped before a changed order may have reported "blocked" too: one matter, one row.
          if (item.what === 'order') { const k = `${g.domain}/${g.project}`; answered.set(k, (answered.get(k) || new Set()).add(item.id)); }
        }
      }
      if (flat.length) stuck = stuckRows(flat);
    } catch { stuck = []; }
  }

  let pass = [];
  try {
    const openGroups = enriched.filter((g) => g.items.some((it) => it && it.open === true && it.place === 'cloud'));
    if (openGroups.length) {
      const { passRows } = await import('./pass-reports.js');
      pass = passRows(openGroups.map((g) => ({ ...g, check: passForHome ? passForHome(g.domain, g.project, { items: g.items, repository: g.repository }) : null })));
    }
  } catch { pass = []; }

  return { asks, stuck, pass, answered };
}

/** GET /api/needs' rows, the one list for Home's route and the widget. */
export async function readNeedsRows(at, now = at ?? Date.now()) {
  const { orchestrationOverview, teamsOf, askerNames } = await import('./orchestration-view.js');
  const projects = await orchestrationOverview({ withBoards: true, onlyOn: true });
  const { asks, stuck, pass, answered } = await passAndAsksOf(projects, now);
  const rows = taskNeedsRows(projects, { answered });
  // Who asks and who checked, in words: one askerNames() call per project; no agent id leaves the server.
  for (const r of rows) {
    const p = projects.find((x) => x.domain === r.domain && x.project === r.project);
    const asks = r.tasks.filter((t) => t.asker);
    const checks = r.tasks.filter((t) => t.check);
    const ids = [...new Set([
      ...asks.map((t) => t.asker.agent),
      ...checks.map((t) => t.check.agent).filter(Boolean),
    ])];
    const names = ids.length ? await askerNames(p, ids) : new Map();
    for (const t of asks) { const n = names.get(t.asker.agent); if (n) t.asker = { label: n.label, where: n.where, id: n.id, title: t.asker.title }; else delete t.asker; }
    for (const t of checks) {
      let by = null;
      if (t.check.state !== 'none') {
        const orig = p && p.board && Array.isArray(p.board.tasks) ? p.board.tasks.find((x) => x.id === t.id) : null;
        if (orig && orig.reviewed && orig.reviewed.from) {
          const from = fromWire(orig.reviewed.from);
          if (from && from.name) {
            const people = p && p.team && Array.isArray(p.team.people) ? p.team.people.map((x) => x.name || x.shown) : [];
            const who = personLabel(from.name, people);
            by = from.agent ? `${possessive(who)} ${from.agent}` : who;
          }
        } else if (t.check.agent) {
          const n = names.get(t.check.agent);
          if (n && n.label) by = n.label;
        }
      }
      t.check = by ? { state: t.check.state, by } : { state: t.check.state };
    }
  }
  // Not switched on and never was: one look at the settings and one for the folder, and cloud-home.js is not even loaded.
  const { readCloudSettings } = await import('./cloud-config.js'); let settings = null;
  try { settings = readCloudSettings(); } catch { /* as in cloud-home.js: no rows but the ideas */ }
  const cloud = settings?.on || existsSync(cloudSavesDir(getDomainsDir())) ? await (await import('./cloud-home.js')).cloudRows(projects, { settings, keepLast: at !== undefined }) : [];
  return [...rows, ...asks, ...stuck, ...pass, ...teamNeedsRows(await teamsOf(projects), now), ...cloud];
}
