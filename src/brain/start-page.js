/**
 * src/brain/start-page.js — v4.26.0: what the page of a start list, and Home, are told about it. LOOKS ONLY, but for one
 * small file of its own (`.start/seen.json`: which starts of another computer were opened here).
 *
 * Every word of a list is handed on as it is, as text. What The Curator made, and where a run stands, comes from the run's
 * own file and from `project.json`; nothing here takes an agent's word for it. A list that was started is shown as it was
 * SHOWN BEFORE THE PRESS (the run's snapshot), whatever its file says today.
 */
import { lstat, mkdir, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { getComputerName, getDomainsDir } from './config.js';
import { isDomainReadonly, listDomains } from './files.js';
import { getStartDir } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';
import { harnessRowLabel, normaliseHarness } from './harness-names.js';
import { projectReadsHere } from './project-reads.js';
import { agentNames, knownComputerFiles, osComputerName, resolveOwnName } from './computers.js';
import { installId, isSafeSegment, listProjectAgents, listProjects, machineId } from './working-state.js';
import { installIdOfMachine } from '../public/next/shared/machine-name.js';
import { listHash, loadList, loadLists } from './start-list.js';
import { normaliseStarted } from './start-record.js';
import { isWorkedOn, loadRuns, mayBeDamagedRunOf } from './start-runs.js';
import { checkStart, filesFor, readersOf } from './start-check.js';
import { leadLine } from './setup-install/section-write.js';

export const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const SEEN_MAX = 200;
const META_MAX = 64 * 1024;
const LIVE = new Set(['unreadable', 'two-lists', 'draft', 'changed', 'ready']);
export const isLive = (state) => LIVE.has(state);

const named = (id) => ({ id, name: harnessRowLabel(id, id) });
const iso = (v) => (Number.isFinite(Date.parse(v || '')) ? v : null);

export async function computerHere() {
  let os = '';
  try { os = (await osComputerName()) || ''; } catch { os = ''; }
  return resolveOwnName({ setting: getComputerName(), osName: os }).name;
}

// ── the records ───────────────────────────────────────────────────────────

const read = new Map();   // project.json → { key, started }: read again only when the file changed
/** Every project of his with a record: [{brain, project, started}]. A shared copy is somebody else's. */
export async function startedRecords() {
  const out = []; const met = new Set();
  for (const brain of await listDomains()) {
    if (/^shared-/i.test(brain)) continue;
    const state = path.join(getDomainsDir(), brain, 'state');
    let readonly = null;
    for (const e of await readdir(state, { withFileTypes: true }).catch(() => [])) {
      if (!e.isDirectory()) continue;
      const file = path.join(state, e.name, 'project.json');
      try {
        const st = await lstat(file);
        if (!st.isFile() || st.size > META_MAX) continue;
        met.add(file);
        const key = `${st.ino}:${st.size}:${st.mtimeMs}:${st.ctimeMs}`;
        let kept = read.get(file);
        if (!kept || kept.key !== key) { kept = { key, started: normaliseStarted(JSON.parse(await readFile(file, 'utf8')).started) }; read.set(file, kept); }
        if (kept.started.state !== 'none') {
          if (readonly === null) readonly = await isDomainReadonly(brain);
          if (readonly) break;
          out.push({ brain, project: e.name, started: kept.started });
        }
      } catch { /* not there, or no JSON: no record is known */ }
    }
  }
  for (const f of read.keys()) if (!met.has(f)) read.delete(f);
  return out;
}

// ── seen.json ─────────────────────────────────────────────────────────────

const seenFile = () => path.join(getStartDir(), 'seen.json');
async function readSeen() {
  try {
    const st = await lstat(seenFile());
    if (!st.isFile() || st.size > META_MAX) return [];
    const v = JSON.parse(await readFile(seenFile(), 'utf8'));
    return (v && v.format === 1 && Array.isArray(v.items) ? v.items : []).filter((x) => x && typeof x.key === 'string' && Number.isSafeInteger(x.version));
  } catch { return []; }
}
let writing = Promise.resolve();
/** Opened here: the row on Home goes until a newer version of the record comes. */
export function noteSeen({ brain, project, version }) {
  const go = writing.then(async () => {
    const key = `${brain}/${project}`; const all = await readSeen();
    if (all.some((x) => x.key === key && x.version >= version)) return;
    await mkdir(getStartDir(), { recursive: true, mode: 0o700 });
    const items = [...all.filter((x) => x.key !== key), { key, version }].slice(-SEEN_MAX).map((x) => ({ key: x.key, version: x.version }));
    await writeFileAtomic(seenFile(), `${JSON.stringify({ format: 1, items })}\n`, { mode: 0o600 });
  });
  writing = go.catch(() => {});
  return go;
}

/**
 * The starts he did not see pressed here: those of another computer, and one in this computer's name for which there is no run
 * here (deleted app data, or a file somebody wrote). It is in force like any other; the row is how he hears of it.
 */
async function elsewhereOf(records, runs) {
  let me = null;
  try { me = machineId(); } catch { return []; }
  const rows = records.filter((r) => r.started.state === 'on' && (r.started.by !== me || !runs.some((x) => x.runId === r.started.run)));
  if (!rows.length) return [];
  const seen = new Map((await readSeen()).map((x) => [x.key, x.version]));
  const fresh = rows.filter((r) => !((seen.get(`${r.brain}/${r.project}`) || 0) >= r.started.version));
  if (!fresh.length) return [];
  const agents = [...new Set(fresh.map((r) => r.started.by))].map((m) => ({ agent: `start/${m}` }));
  let own = null; try { own = installId(); } catch { own = null; }
  const here = { installIdsHere: own ? [own] : [], machinesHere: [me] };
  const ids = agents.map((a) => installIdOfMachine(a.agent.split('/')[1])).filter(Boolean);
  const names = await agentNames({ domainsDir: getDomainsDir(), agents, setting: getComputerName(), files: await knownComputerFiles(getDomainsDir(), ids), ...here });
  return fresh.map((r) => ({ r, n: names.get(`start/${r.started.by}`) })).filter(({ r, n }) => r.started.by === me || !(n && n.here))
    .map(({ r, n }) => ({ brain: r.brain, project: r.project, version: r.started.version, computer: n ? n.computer : null, at: r.started.at }));
}

// ── a run ─────────────────────────────────────────────────────────────────

/** Where a run stands, as the page says it: `halfway` only when nobody works on it. `records`: an undone start that is in force again is not over. */
export function runState(run, records = []) {
  if (run.state === 'undone' && records.some((r) => r.started.state === 'on' && r.started.run === run.runId)) return 'halfway';
  if (run.state !== 'running' && run.state !== 'undoing') return run.state;
  return isWorkedOn(run.runId) ? run.state : 'halfway';
}
const namesOf = (run) => (run.snapshot ? run.snapshot.list : run);
/** Is what was shown before the press still known? Not of a run whose note was damaged, also after its Undo: then only names are left. */
const isWhole = (run) => !!run.snapshot && typeof run.snapshot.basis === 'string';
const young = (run, now) => !(now - Date.parse(run.startedAt || '') > KEEP_MS);
/** One list per project name waits at a time; a damaged run's own list is the one that names what it made. */
const idOf = (run, lists) => {
  if (run.listId) return run.listId;
  const l = lists.find((x) => mayBeDamagedRunOf(run, x));
  return l ? l.id : run.runId;
};
/** The project a run made, under its name of today, or null when it is not here. */
const placeOf = (run, records) => {
  const n = namesOf(run);
  // A record two computers disagree about, or the other one's, carries another run or none: then the place that was noted.
  const r = records.find((x) => x.started.run === run.runId) || records.find((x) => x.brain === n.brain && x.project === n.project);
  return r ? { brain: r.brain, project: r.project } : null;
};

/** The run a page is about: by the list's id, or by its own when its list is not to be found. */
export function runFor(id, runs, lists = []) { return runs.filter((r) => r.runId === id || idOf(r, lists) === id).pop() || null; }

/** GET /api/start */
export async function startOverview({ now = Date.now() } = {}) {
  const lists = await loadLists({ now }); const runs = loadRuns(); const records = await startedRecords();
  const latest = new Map();
  for (const r of runs) latest.set(idOf(r, lists), r);
  const rows = lists.filter((l) => !latest.has(l.id)).map((l) => ({
    id: l.id, state: l.state, project: l.list ? l.list.project : null, ...(l.list ? { brain: l.list.brain } : {}), sentAs: l.sentAs ? named(l.sentAs) : null, savedAt: l.savedAt,
    ...(l.line ? { line: l.line } : {}), ...(l.error ? { error: l.error } : {}),
  }));
  const halfway = [];
  for (const [id, r] of latest) {
    const state = runState(r, records); const n = namesOf(r);
    if (state === 'halfway') halfway.push({ id, brain: n.brain, project: n.project || n.brain, at: iso(r.startedAt) });
    if (!young(r, now)) continue;
    const l = lists.find((x) => x.id === id); const at = placeOf(r, records) || { brain: n.brain, project: n.project };
    rows.push({ id, state: state === 'undone' ? 'refused' : 'started', ...at, sentAs: isWhole(r) ? named(r.snapshot.sentAs) : null, savedAt: (l && l.savedAt) || iso(r.startedAt) });
  }
  return { ok: true, lists: rows, halfway, elsewhere: await elsewhereOf(records, runs) };
}

// ── what is new since he looked ───────────────────────────────────────────

const nameOf = (id) => harnessRowLabel(id, id);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const signWords = (l) => `Sign in to ${l.kind === 'sign-in' ? nameOf(l.harness) : 'GitHub'}`;

/** The tasks that stand in both, in the same order (the longest such row): everything else is new, changed or gone. */
function kept(a, b) {
  const len = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i][j] = same(a[i], b[j]) ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const A = new Set(); const B = new Set();
  for (let i = 0, j = 0; i < a.length && j < b.length;) { if (same(a[i], b[j])) { A.add(i++); B.add(j++); } else if (len[i + 1][j] >= len[i][j + 1]) i++; else j++; }
  return { A, B };
}

/** `shown` and today's list, field by field: [{where, what:'new'|'changed'|'gone', old?, now?}]. */
export function changesBetween(was, is) {
  if (!was || !is) return [];
  const out = [];
  const put = (where, old, now) => {
    const none = (v) => v === undefined || v === null || v === '';
    if (same(old, now)) return;
    out.push({ where, what: none(old) ? 'new' : none(now) ? 'gone' : 'changed', ...(none(old) ? {} : { old }), ...(none(now) ? {} : { now }) });
  };
  // In words that stand alone: the row beside the press quotes them.
  const ids = (l, verb) => (l.length ? `${l.map(nameOf).join(', ')} ${verb}` : '');
  put('brain', was.brain, is.brain);
  put('newBrain', was.newBrain ? 'a new brain' : 'a brain you have', is.newBrain ? 'a new brain' : 'a brain you have');
  put('project', was.project, is.project);
  put('folder', was.folder, is.folder);
  put('repository', was.repository ? 'a repository' : 'no repository', is.repository ? 'a repository' : 'no repository');
  put('goal', was.goal, is.goal);
  put('plans', `${nameOf(was.plans)} plans`, `${nameOf(is.plans)} plans`);
  put('builds', ids(was.builds, 'builds'), ids(is.builds, 'builds'));
  put('checks', ids(was.checks, 'checks'), ids(is.checks, 'checks'));
  put('limits.atOnce', `at most ${was.limits.atOnce} at once`, `at most ${is.limits.atOnce} at once`);
  put('limits.plannerMayStart', ids(was.limits.plannerMayStart, 'may be started by the planner'), ids(is.limits.plannerMayStart, 'may be started by the planner'));
  const { A, B } = kept(was.tasks, is.tasks); const left = new Set(was.tasks.map((_, i) => i).filter((i) => !A.has(i)));
  is.tasks.forEach((t, i) => {
    if (B.has(i)) return;
    const twin = [...left].find((k) => was.tasks[k].title === t.title);
    if (twin !== undefined) {
      left.delete(twin);
      const o = was.tasks[twin];
      if (o.by !== t.by) out.push({ where: `tasks[${i}].by`, what: 'changed', old: nameOf(o.by), now: nameOf(t.by) });
      else out.push({ where: `tasks[${i}]`, what: 'changed', old: { title: `number ${twin + 1}` }, now: { title: t.title, by: t.by } });
    } else if (left.has(i)) { left.delete(i); out.push({ where: `tasks[${i}].title`, what: 'changed', old: was.tasks[i].title, now: t.title }); } else out.push({ where: `tasks[${i}]`, what: 'new', now: { title: t.title, by: t.by } });
  });
  for (const k of left) out.push({ where: `tasks[${k}]`, what: 'gone', old: { title: was.tasks[k].title, by: was.tasks[k].by } });
  const before = was.leftForYou.map(signWords); const after = is.leftForYou.map(signWords);
  after.forEach((w, i) => { if (!before.includes(w)) out.push({ where: `leftForYou[${i}]`, what: 'new', now: w }); });
  before.forEach((w, i) => { if (!after.includes(w)) out.push({ where: `leftForYou[${i}]`, what: 'gone', old: w }); });
  put('note', was.note, is.note);
  return out;
}

// ── the page ──────────────────────────────────────────────────────────────

function drawn(list, { sentAs, parent, connect, instructions, brainFacts }) {
  return {
    sentAs: named(sentAs),
    makes: {
      brain: { name: list.brain, isNew: list.newBrain, onPhone: !!(brainFacts && brainFacts.onPhone) }, project: list.project,
      folder: { name: list.folder, in: parent || null, display: parent ? path.join(parent, list.folder) : null }, repository: list.repository,
    },
    connect: connect.map(named), instructions, goal: list.goal, plans: named(list.plans), builds: list.builds.map(named), checks: list.checks.map(named),
    atOnce: list.limits.atOnce, plannerMayStart: list.limits.plannerMayStart.map(named), tasks: list.tasks.map((t) => ({ title: t.title, by: named(t.by) })),
    leftForYou: list.leftForYou.map((l) => (l.harness ? { kind: l.kind, harness: l.harness, name: nameOf(l.harness) } : { kind: l.kind })), note: list.note ?? null,
  };
}

/** How far it is, as the project's own page reads it: from its plan when there is one, else the list's tasks, none of them done. */
async function workOf(place, list) {
  const roles = [...new Set([list.plans, ...list.builds, ...list.checks])];
  const none = { source: 'list', word: 'merged', done: 0, total: list.tasks.length, tasks: [], agents: roles.map((id) => ({ id, saved: null })) };
  if (!place) return none;
  try {
    const { tasksPayload } = await import('./orchestration-view.js');
    const p = await tasksPayload(place.brain, place.project);
    const rows = (p.on ? p.orchestration && p.orchestration.agents : p.agents) || [];
    const agents = roles.map((id) => ({ id, saved: rows.filter((a) => a.here && a.harness === id && iso(a.lastSaved)).map((a) => a.lastSaved).sort().pop() || null }));
    const byOf = (t) => { const a = rows.find((x) => x.agent === t.byAgent); return a ? a.harness : String(t.byAgent || '').split('/')[0] || null; };
    if (!p.spec || !p.spec.present || !Array.isArray(p.tasks) || !p.tasks.length) return { ...none, agents };
    const tasks = p.tasks.map((t) => ({ title: t.title, by: byOf(t), state: t.state, ...(t.needsYou ? { needsYou: t.needsYou } : {}) }));
    return { source: 'plan', word: p.counts && p.counts.done ? 'done' : 'merged', done: tasks.filter((t) => t.state === 'merged' || t.state === 'done').length, total: tasks.length, tasks, agents };
  } catch { return none; }
}

/** What the page offers for a run, and what its Undo did: the answer of the Undo itself, never what was expected before it. */
function endsOf(run, now, records) {
  const state = runState(run, records); const a = state === 'undone' && run.undo && run.undo.answer;
  return {
    state, canFinish: state === 'halfway' && run.state === 'running' && isWhole(run), canUndo: !run.newer && (state === 'halfway' || (state === 'done' && young(run, now))),
    ...(a ? { undone: { what: a.what, goes: a.goes, why: a.why ?? null, brain: a.brain, project: a.project ?? null, ...(a.folder === undefined ? {} : { folder: a.folder }), ...(Array.isArray(a.apps) && a.apps.length ? { apps: a.apps } : {}) } } : {}),
  };
}

/** Do the files stand in the folder now, each where ITS agent looks: the one with the section, the marker, and those that lead there? */
async function instructionsThere({ list, parent, instructions }) {
  const text = (name) => readFile(path.join(parent, list.folder, name), 'utf8').catch(() => null);
  const { file, also } = filesFor(readersOf(list), instructions.file);
  const main = await text(file);
  if (!main || !main.includes('get_project_context') || (await text('.curator-project')) === null) return false;
  for (const x of also) { const t = await text(x.file); if (!t || !(t.includes(leadLine(file)) || t.includes('get_project_context'))) return false; }
  return true;
}

/** The run as the page is told it. `connect[].seen`: does the harness's own settings name The Curator, as Setup read it after the write. */
async function runView(run, computer, records, now) {
  const step = run.steps.find((s) => s.name === 'connect'); const left = (step && step.facts && step.facts.left) || [];
  const ended = !!step && step.state !== 'started';
  return {
    runId: run.runId, ...endsOf(run, now, records), at: iso(run.startedAt), computer, steps: run.steps.map((s) => ({ name: s.name, state: s.state })), place: placeOf(run, records),
    instructionsThere: await instructionsThere(run.snapshot),
    connect: run.snapshot.connect.map((id) => ({ ...named(id), seen: ended && !left.includes(id) })),
  };
}

/**
 * GET /api/start/:id. `deps`: the looks, handed in by the route. → { page, check, entry, run } or null when there is no such list.
 * `check` is there only while the list can still be started; its `basis` is what the ticket is bound to.
 */
export async function startPage(id, { parent, deps, now = Date.now() }) {
  const lists = await loadLists({ now }); const entry = await loadList(id, { now });
  const run = runFor(id, loadRuns(), lists);
  if (!entry && !run) return null;
  const computer = await computerHere();
  if (run) {
    const records = await startedRecords();
    const base = { ok: true, id, state: runState(run, records) === 'undone' ? 'refused' : 'started', savedAt: (entry && entry.savedAt) || iso(run.startedAt), problems: [], computer };
    if (!isWhole(run)) {
      // Its own note cannot be read: what it may have made is known by the file's name only.
      const place = run.newer ? placeOf(run, records) : null;   // over, and written by a newer version: its names and its time are known
      return { entry, run, check: null, page: { ...base, basis: '', project: (place && place.project) || namesOf(run).project || namesOf(run).brain, sentAs: null, ...(base.state === 'refused' || run.newer ? {} : { error: 'The note of this start cannot be read, so it cannot be finished.' }), changes: [], record: null,
        run: { runId: run.runId, ...endsOf(run, now, records), at: run.newer ? iso(run.startedAt) : null, computer, steps: [], place, connect: [], damaged: !run.newer } } };
    }
    const view = await runView(run, computer, records, now); const list = run.snapshot.list;
    const rec = view.place ? records.find((r) => r.brain === view.place.brain && r.project === view.place.project) : records.find((r) => r.brain === list.brain && r.project === list.project);
    const s = rec && rec.started;
    return { entry, run, check: null, page: {
      ...base, basis: run.snapshot.basis, ...drawn(list, run.snapshot), changes: [], run: view, ...(view.state === 'done' ? { work: await workOf(view.place, list) } : {}),
      record: s ? { state: s.state, version: s.version, by: s.by, at: s.at } : null,
    } };
  }
  const head = { ok: true, id, state: entry.state, savedAt: entry.savedAt, computer, run: null, record: null };
  if (!entry.list) return { entry, run: null, check: null, page: { ...head, basis: '', project: null, sentAs: entry.sentAs ? named(entry.sentAs) : null, problems: [], changes: [], ...(entry.line ? { line: entry.line } : {}), error: entry.error } };
  const { list } = entry; const live = isLive(entry.state);
  const check = await checkStart({ list, sentAs: entry.sentAs, parent }, deps);
  let { state } = entry; const shown = entry.app && entry.app.shown;
  // By what the page draws, not only by the list: the same words with another agent to connect are something new. While
  // The Curator is busy it may not know all of it, so then only the list counts.
  if ((state === 'ready' || state === 'changed') && shown && !check.problems.some((p) => p.reason === 'busy')) state = shown.basis === check.basis ? 'ready' : 'changed';
  return { entry, run: null, check, page: {
    ...head, state, basis: check.basis || listHash(list), ...drawn(list, { sentAs: entry.sentAs, parent, ...check }),
    problems: live ? check.problems : [], changes: state === 'changed' ? changesBetween(shown && shown.list, list) : [],
  } };
}

/**
 * Has this agent app, on this computer, worked in another project than `own` ([{brain, project}]) after `since`: read it, or saved in
 * it? Or is it named in another list that is in force and waits for its first save? → true | false | 'unknown'. A Claude save names
 * both Claude rows (in-use.js rowOfSave), so it counts for both: rather one connection too many than one taken away.
 */
export async function usedElsewhere(harness, since, own = []) {
  const from = Date.parse(since); if (!Number.isFinite(from)) return 'unknown';
  const key = (b, p) => `${b}/${p}`.toLowerCase(); const mine = new Set(own.map((x) => key(x.brain, x.project)));
  const claude = ['claude-code', 'claude-desktop']; const rows = claude.includes(harness) ? claude : [harness];
  try {
    for (const [k, m] of (await projectReadsHere()).all) if (!mine.has(k) && [...m].some(([h, at]) => rows.includes(h) && at > from)) return true;
    const me = machineId();
    for (const brain of await listDomains()) {
      const names = new Set([brain, ...(await listProjects(brain, { namesOnly: true })).projects.map((p) => p.project)]);
      for (const project of names) {
        if (mine.has(key(brain, project))) continue;
        for (const a of await listProjectAgents(brain, project)) {
          const id = (normaliseHarness(a.harness) || normaliseHarness(a.scope) || {}).id;
          if (a.machine === me && rows.includes(id) && (a.named || Date.parse(a.lastSaved) > from)) return true;
        }
      }
    }
    return false;
  } catch { return 'unknown'; }
}

/** The time of a file, for "was a copy made since". → ms, null when there is none; anything else throws. */
export async function timeOfFile(file) {
  try { return (await stat(file)).mtimeMs; } catch (err) { if (err && err.code === 'ENOENT') return null; throw err; }
}
/** A brain or project name in a request. */
export const isName = (v) => typeof v === 'string' && v.length <= 100 && isSafeSegment(v);
