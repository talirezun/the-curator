/**
 * src/brain/orchestration-view.js — v4.18.0: the app's view of an orchestrated
 * project, ONE builder for every route that shows it (CONTRACT-v4180 §6):
 *
 *   tasksPayload()          GET /api/memory/:domain/:project/tasks (exact JSON)
 *   planPayload()           GET /api/memory/:domain/:project/plan: the plan's whole text
 *   orchestrationOverview() every project's orchestration, for Setup's
 *                           Orchestrate items, Home's Needs you rows and
 *                           /api/presence's task lines
 *
 * READ-ONLY: it reads through working-state.js (the store and its lane seam)
 * and names agents through computers.js. It writes nothing, anywhere. Not
 * reachable from mcp/ (no stdout rule applies, but it logs nothing anyway).
 */
import path from 'node:path';
import { readdir } from 'node:fs/promises';
import * as ws from './working-state.js';
import { agentNames, knownComputerFiles } from './computers.js';
import { saveNames } from './save-names.js';
import { normaliseHarness } from './harness-names.js';
import { agentName } from '../public/next/shared/agent-name.js';
import { agentRows, canOrchestrate, namesOf } from '../public/next/shared/agent-rows.js';
import { isNotUsed, neededNow, notUsedNow } from '../public/next/shared/not-used.js';
import { askedOf } from './task-asker.js';
import { UNNAMED_COMPUTER } from '../public/next/shared/words.js';
import { installIdOfMachine } from '../public/next/shared/machine-name.js';
import { getDomainsDir, getComputerName, getProjectRepo } from './config.js';
import { prOf, splitFrontMatter, SPEC_MAX_BYTES } from './spec.js';
import { loadLaneView, readLaneStatusFile } from './lane-read.js';
import { isPersonId, isComputerId, parseTeamBranch, teamRepoKey, matchTeamPath, prIsOwn } from './team-view.js';
import { getGithubConnectionForRepo, getSharedBrains } from './sharedbrain-config.js';
import { readTeamApart } from './team-choices.js';
import { withPulls, readPulls, pullNumberOf, isRepoName } from './pull-seen.js';
import { passReport } from './pass-reports.js';

// ── v4.19.0: THE ONE DOOR TO THE TEAM TRANSPORT ──────────────────────────
//
// sharedbrain-team.js carries a Team project's files over GitHub. It is loaded
// at the first use (a computer without a Team project never needs it), and a
// suite can replace its functions here. Every answer is { ok, … }; none throws.
const NET_FUNCTIONS = ['teamAccount', 'teamComputer', 'teamSend', 'teamCheck', 'teamStatus', 'teamSent', 'findTeamProjects', 'heldChange', 'decideHeld', 'restartTeamComputer'];
let _net = null;
/** TEST-ONLY: replace some of the transport's functions; null restores. */
export function __setTeamNetForTest(o) { _net = o || null; }
export const teamNet = Object.freeze(Object.fromEntries(NET_FUNCTIONS.map((name) => [name, async (...args) => {
  try {
    const real = await import('./sharedbrain-team.js');
    return await ((_net && _net[name]) || real[name])(...args);
  } catch { return name === 'teamStatus' ? { ok: true, repos: [] } : { ok: false, reason: 'team-io', message: 'The team’s files could not be read on this computer.' }; }
}])));

/** An agent counts as in use now when it saved within this window. */
export const IN_USE_NOW_MS = 10 * 60 * 1000;
export const USED_MS = 14 * 24 * 60 * 60 * 1000;
/** /api/presence's events cover this window (§6). */
export const EVENTS_WINDOW_MS = 2 * 60 * 1000;

function hereIds() {
  let own = null; let m = null;
  try { own = ws.installId(); } catch { own = null; }
  try { m = ws.machineId(); } catch { m = null; }
  return { installIdsHere: own ? [own] : [], machinesHere: m ? [m] : [] };
}

/** Another person's agent: their label says which harness, never which of the two Claude rows (v4.19.1). Pure. */
const teamLabel = (label) => { const n = normaliseHarness(label); return n ? agentName(n.id, null, n.label) : label; };

/** Map agent → names, for a list of agent rows: each named by its newest save, as every screen names it (save-names.js). Never throws. */
export async function namesFor(agentRows) {
  let setting = null;
  try { setting = getComputerName(); } catch { setting = null; }
  try {
    const here = hereIds();
    const ids = (agentRows || []).map((a) => installIdOfMachine(String((a && a.agent) || '').split('/')[1] || '')).filter((id) => id && !here.installIdsHere.includes(id));
    const names = await agentNames({ domainsDir: getDomainsDir(), agents: agentRows, setting, files: await knownComputerFiles(getDomainsDir(), ids), ...here });
    const { nameOf } = await saveNames();
    for (const a of agentRows || []) {
      const n = a && names.get(a.agent);
      if (!n) continue;
      const [scope, machine] = String(a.agent).split('/');
      const label = nameOf({ harness: a.harness || scope, at: a.lastSaved, machine }, n.harnessLabel);
      names.set(a.agent, { ...n, harnessLabel: label, name: `${label} · ${n.computer}` });
    }
    return names;
  } catch { return new Map(); }
}

const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);

function presenceOf(lastSaved, now) {
  const t = Date.parse(lastSaved || '');
  if (!Number.isFinite(t)) return null;
  if (now - t <= IN_USE_NOW_MS) return 'in-use-now';
  if (now - t <= USED_MS) return 'used';
  return null;
}

/**
 * v4.20.0 (F58): THE PROJECT'S GITHUB REPOSITORY as this computer knows it, for
 * `pr.url` and for pull-check.js: where the project's own folder here comes from
 * (its git origin), else the one repository its foundations are read from. Never
 * from a text an agent wrote. Files only, no git and no request; never throws.
 *   → { repo: "owner/name" | null, tokenSource: 'config' | 'sync' }  (which saved token reads it)
 */
export async function projectGitHub(domain, project) {
  let sources = [];
  try { sources = await ws.foundationGitHubSources(domain, project); } catch { sources = []; }
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  let repo = null;
  try { const dir = getProjectRepo(domain, project); repo = dir ? (await import('./setup-check.js')).originRepoOf(dir) : null; } catch { repo = null; }
  if (!repo && sources.length && sources.every((s) => same(s.repo, sources[0].repo))) repo = sources[0].repo;
  if (!isRepoName(repo)) return { repo: null, tokenSource: 'config' };
  const own = sources.find((s) => same(s.repo, repo));
  return { repo: own ? own.repo : repo, tokenSource: own && own.tokenSource === 'sync' ? 'sync' : 'config' };
}

/** Adds to `names` the agents of `ids` that have not saved here yet: harness and computer in words, never the save's id. */
async function nameUnseen(names, ids) {
  const unseen = [...new Set(ids)].filter((a) => typeof a === 'string' && a && !/^u\d/.test(a) && !names.has(a));
  for (const [a, n] of unseen.length ? await namesFor(unseen.map((agent) => ({ agent }))) : []) {
    names.set(a, n.computer.startsWith(UNNAMED_COMPUTER) ? { ...n, computer: null, name: `${n.harnessLabel} · not seen yet` } : n);
  }
}
/** For GET /api/needs: agent → { label, where, id } for those who ask. `where` is '' on this computer. Never throws. */
export async function askerNames(p, ids) {
  const out = new Map();
  try {
    const names = await namesFor((p.agents || []).filter((a) => ids.includes(a.agent)));
    await nameUnseen(names, ids);
    if (p.team) for (const [ref, n] of refNames(p.team)) if (!names.has(ref)) names.set(ref, n);
    for (const id of ids) {
      const n = names.get(id);
      if (n) out.set(id, { label: n.harnessLabel || n.name, where: n.here || !n.harnessLabel ? '' : n.computer || '', id: n.harness || null });
    }
  } catch { /* unnamed: the row says the task's number */ }
  return out;
}

/** Can this project be orchestrated now? One answer with tasksPayload (used rows only, no task board or GitHub read). */
export async function canOrchestrateProject(domain, project) {
  const [orch, stored] = await Promise.all([ws.readOrchestration(domain, project), ws.readNotUsed(domain, project)]);
  const raw = await ws.listProjectAgents(domain, project, { orchestrator: orch.orchestrator });
  const names = await namesFor(raw);
  const rowOf = (a) => names.get(a) || null;
  const away = Object.keys(stored).length ? notUsedNow(stored, neededNow({ orch, tasks: [], rowOf })) : new Set();
  const rows = agentRows(raw.map((a) => { const n = rowOf(a.agent) || {}; return { agent: a.agent, name: n.name || a.agent, harness: n.harness || null, computer: n.computer || null, lastSaved: a.lastSaved || null }; }), orch.on ? orch : null);
  return canOrchestrate(rows.filter((a) => !isNotUsed(away, a)));
}

/**
 * GET /api/memory/:domain/:project/tasks — CONTRACT-v4180 §6, exact shape.
 * On:  { ok, on: true, orchestration, spec, tasks, counts, needsYou }
 * Off: { ok, on: false, eligible, agents }
 * v4.24.0: `agents` holds ONE row per real agent and computer (shared/agent-rows.js), never one per save name;
 * a row's `names` are all its `<save name>/<machine>` and `excluded` (on only) is the stored list, so a plan, a task
 * or a tick under an old name is found again and kept.
 */
export async function tasksPayload(domain, project, { now = Date.now(), readWorkers } = {}) {
  const tb = withPulls(await ws.readTaskBoard(domain, project), domain, project);
  const { orch } = tb;
  const names = await namesFor(tb.agents);
  // An agent the plan names and that has not saved here yet: its harness and its computer in words, never the save's id.
  const said = [orch.orchestrator, ...(tb.board ? tb.board.tasks : []).flatMap((t) => [t.by, t.review, t.givenBackBy, t.reviewed && t.reviewed.agent, ...(t.otherReports || []).map((r) => r.agent)])];
  await nameUnseen(names, said);
  // v4.19.0: in a Team project another person's agent is `u200:codex@1a2b3c4d`, a
  // person alone `u200`. Both are named by the person, never by those numbers.
  if (tb.team) for (const [ref, n] of refNames(tb.team)) if (!names.has(ref)) names.set(ref, n);
  const teamOf = (id) => personOf(tb.team, id);
  const nm = (a) => (a && names.get(a) ? names.get(a) : (tb.team && /^u\d/.test(String(a || '')) ? { name: teamOf(Number(/^u(\d+)/.exec(a)[1])) } : null));
  const nameOf = (a) => (nm(a) ? nm(a).name : a || null);
  const agentRow = (a) => {
    const n = nm(a.agent) || {};
    return {
      agent: a.agent, name: n.name || a.agent, harness: n.harness || null, computer: n.computer || null,
      here: !!n.here,
      role: orch.on ? (a.agent === orch.orchestrator ? 'orchestrator' : orch.excluded.includes(a.agent) ? 'excluded' : 'worker') : null,
      lab: n.lab || null, presence: presenceOf(a.lastSaved, now), lastSaved: a.lastSaved || null,
      // v4.26.0: named in the list a person started, and has not saved here yet.
      ...(a.named ? { named: true } : {}),
    };
  };
  // v4.24.1: an agent this project does not use is on no list of agents; `notUsed` keeps its save names, so Orchestrate leaves them out when it is saved.
  const stored = await ws.readNotUsed(domain, project);
  const away = Object.keys(stored).length ? notUsedNow(stored, neededNow({ orch, tasks: tb.board ? tb.board.tasks : [], rowOf: nm })) : new Set();
  const every = agentRows(tb.agents.map(agentRow), orch.on ? orch : null);
  const put = every.filter((a) => isNotUsed(away, a));
  const used = put.length ? every.filter((a) => !put.includes(a)) : every;
  // v4.26.0: who only checks builds nothing: the list a person started says so, or it reviews a task of the plan and has none of its own.
  if (orch.on && !tb.team) {
    const does = (role) => new Set(tb.agents.filter((a) => a.inList === role).map((a) => a.agent)); const listed = [does('checks'), does('builds')];
    const by = new Set((tb.board ? tb.board.tasks : []).map((t) => t.by)); const reviews = new Set((tb.board ? tb.board.tasks : []).map((t) => t.review));
    for (const a of used) { const has = (s) => namesOf(a).some((n) => s.has(n)); if (a.role === 'worker' && !has(by) && !has(listed[1]) && (has(listed[0]) || has(reviews))) a.checks = true; }
  }
  const passAgents = tb.agents.map((a) => ({ ...a, harness: nm(a.agent)?.harness ?? null }));
  const passTasks = tb.board ? tb.board.tasks : [];
  const notUsed = put.length ? { notUsed: put.flatMap(namesOf) } : {};
  if (!orch.on) {
    const agents = used;
    const { repo } = await projectGitHub(domain, project);
    return {
      ok: true, on: false, eligible: canOrchestrate(agents), agents, ...notUsed,
      // The record's version (0 when never set): Setup sends it back as `expect`.
      version: orch.version || 0,
      ...(orch.error ? { error: orch.error, notice: orch.notice } : {}),
      passReport: await passReport(domain, project, { agents: passAgents, tasks: passTasks, repository: repo, now, readWorkers }),
    };
  }
  const o = nm(orch.orchestrator) || {};
  const spec = tb.spec;
  const specPresent = !!(spec && spec.parsed && spec.parsed.ok);
  const { repo } = specPresent ? await projectGitHub(domain, project) : { repo: null };
  const repoUrl = repo ? `https://github.com/${repo}` : null;
  const route = !spec ? null : o.here
    ? { route: 'curator', via: 'local', from: null, at: spec.saved }
    : { route: 'curator', via: spec.via === 'lane' || spec.via === 'team' ? spec.via : 'backup', from: spec.via === 'team' ? spec.from : o.computer || null, at: spec.sentAt || spec.saved };
  // The task's latest handoff: whose (agent + name), and how it got here
  // (a shared/route.js RouteFact), so the drawer can open its full text
  // (GET /api/memory/:domain/:project/handoff with the agent's scope/machine).
  // The same rule as get_project_context (audit m1): the assignee, the
  // reviewer, the orchestrator, or a save that predates the current Spec.
  const specMs = spec ? Date.parse(spec.saved || '') : NaN;
  const handoffOf = (t) => {
    const id = t.id;
    const ok = (x) => x.agent === t.by || x.agent === t.review || x.agent === orch.orchestrator || (Number.isFinite(specMs) && x.at <= specMs);
    const r = tb.reports.find((x) => ok(x) && (x.tasks.some((k) => k.id === id) || (x.reviews || []).some((k) => k.id === id)));
    if (!r) return null;
    const n = nm(r.agent) || {};
    const route = n.here ? { route: 'curator', via: 'local', from: null, at: iso(r.at) }
      : { route: 'curator', via: r.via === 'lane' ? 'lane' : 'backup', from: n.computer || null, at: iso(r.at) };
    return { saved: iso(r.at), headline: r.headline, agent: r.agent, name: nameOf(r.agent), route };
  };
  // Who asks in a blocked task, decided once (task-asker.js).
  const askedWords = (t) => { const q = askedOf(t, tb.reports, orch.orchestrator); return q ? { asked: { by: q.by, agent: q.agent, name: nameOf(q.agent), text: q.text } } : {}; };
  // v4.26.0: every new or changed task is seen with who saved it. Another person's plan has no journal here.
  const last = specPresent && !(tb.team && tb.team.plan && tb.team.plan.source === 'team') ? await ws.readPlanSaved(domain, project, spec) : null;
  const by = last ? normaliseHarness(last.harness) : null;
  const planSaved = last ? { planSaved: { at: last.at, harness: by ? by.id : null, scope: last.scope, computer: (nm(last.agent) || {}).computer || null, changed: last.changed } } : {};
  const tasks = (tb.board ? tb.board.tasks : []).map((t) => ({
    id: t.id, title: t.title, state: t.state, needsYou: t.needsYou,
    by: t.by ? nameOf(t.by) : null, byAgent: t.by,
    pr: tb.team ? teamPr(t.pr, repoUrl) : prOf(t.pr, repoUrl),
    review: t.review ? nameOf(t.review) : null, reviewAgent: t.review,
    needs: t.needs, after: t.after, note: t.note, merge: t.merge,
    ...(t.done ? { done: true } : {}),   // v4.22.0: its agent finished it; still in review while a merge or a review is left
    since: iso(t.since), source: t.source,
    // v4.20.0 (F59): what the named reviewer REPORTED; absent while it was only asked. `outdated`: it does not cover what is there now.
    ...(t.reviewed ? { reviewed: { ...t.reviewed, at: iso(t.reviewed.at), by: nameOf(t.reviewed.agent), ...(t.reviewed.from ? { from: fromWire(t.reviewed.from) } : {}) } } : {}),
    ...(t.givenBackBy ? { givenBackBy: nameOf(t.givenBackBy) } : {}),
    ...(t.reportNote ? { reportNote: t.reportNote } : {}),
    ...askedWords(t),
    // v4.20.0 (F58): what GitHub said about its pull request: { state, seenAt, mergedAt?, closedAt? }.
    ...(t.github ? { github: t.github } : {}),
    ...(t.opened ? { opened: t.opened } : {}),
    ...(t.openedNews === true ? { openedNews: true } : {}),
    // Pro: reports from agents that are not the assignee never move a task (§2.4 rule 4).
    otherReports: t.otherReports.map((r) => ({ agent: r.agent, by: nameOf(r.agent), state: r.state, at: iso(r.at) })),
    handoff: handoffOf(t),
    ...(tb.team ? teamTask(tb.team, t, repoUrl) : {}),
  }));
  const counts = tb.board ? tb.board.counts : { todo: 0, 'in-progress': 0, 'in-review': 0, merged: 0, blocked: 0, canceled: 0, done: 0 };
  return {
    ok: true, on: true,
    orchestration: {
      orchestrator: { agent: orch.orchestrator, name: o.name || orch.orchestrator, here: !!o.here },
      agents: used,
      excluded: orch.excluded, ...notUsed,
      version: orch.version,
      source: orch.source,
      ...(orch.notice ? { notice: orch.notice } : {}),
      warnings: orch.warnings,
      // Audit m3: the role disagreement, by NAME (never raw agent ids), for the Tasks tab.
      ...(orch.disagreement ? { disagreement: `The Spec names ${(nm(orch.disagreement.spec) || {}).name || 'another agent'} as the orchestrator; this computer's settings name ${(nm(orch.disagreement.settings) || {}).name || 'another agent'}. The settings win until Back up now brings both computers into step.` } : {}),
    },
    spec: !spec ? { present: false } : {
      present: specPresent, version: spec.version, saved: spec.saved, by: o.name || orch.orchestrator,
      route, title: spec.parsed.title, goal: spec.parsed.goal, decisions: spec.parsed.decisions,
      warnings: spec.parsed.warnings.map((w) => ({ line: w.line, text: w.text, reason: w.reason })),
      ...(spec.parsed.newer ? { newer: true } : {}),
      ...(!spec.parsed.ok && !spec.parsed.newer ? { error: spec.parsed.error } : {}),
      sha256: spec.sha256,
      // Whose words the title, goal, decisions and every task's title and note are. Null: your own side's.
      ...(tb.team ? { from: fromWire(tb.team.spec.from) } : {}),
    },
    tasks,
    ...planSaved,
    counts,
    needsYou: tb.board ? tb.board.needsYou : [],
    // Only while there is a pull request the page may ask GitHub about (POST …/tasks/github). Without it the page asks nothing.
    ...(tb.board && tb.board.tasks.some((t) => t.state === 'in-review' && pullNumberOf(t.pr, repo) !== null) ? { github: { ask: true } } : {}),
    ...(tb.team ? { team: teamFacts(tb.team, { state: 'active', status: await teamStatusOf(tb.team.repo), apart: isApart(domain, project), names }) } : {}),
    passReport: await passReport(domain, project, { agents: passAgents, tasks: passTasks, repository: specPresent ? repo : (await projectGitHub(domain, project)).repo, now, readWorkers }),
  };
}

/**
 * v4.21.1 (P9): THE WHOLE PLAN, to read — GET /api/memory/:domain/:project/plan.
 * The file is found by the store (readOrchestration: the one the board is drawn
 * from), never by anything in the request. Its front matter is left out: the
 * version and the time are fields.
 *
 * Off: { ok, on: false }.  On, nothing written yet: { ok, on, present: false, by, here }.
 * On:  { ok, on, present, version, saved, by, here, inherited?, bytes, whole, text,
 *        cut?, error?: 'unreadable'|'newer', from, removed? }
 *
 * `whole: false`: ANOTHER PERSON plans this Team project. Only the goal, the
 * decisions and the tasks of their file ever leave their computer (team-view.js
 * publishSpec), so that is all there is here, and `text` is composed from the
 * store's cleaned view (what the Tasks page already shows), never from the raw
 * copy. `from` says whose words they are.
 */
export async function planPayload(domain, project) {
  const orch = await ws.readOrchestration(domain, project);
  if (!orch.on) return { ok: true, on: false };
  const view = orch.team || null;
  const spec = orch.spec;
  const from = view ? fromWire(view.spec.from) : null;
  const names = await namesFor(await ws.listProjectAgents(domain, project, { orchestrator: view && !(view.orchestrator && view.orchestrator.here) ? null : orch.orchestrator }));
  if (view) for (const [ref, n] of refNames(view)) if (!names.has(ref)) names.set(ref, n);
  const n = names.get(spec ? spec.agent : orch.orchestrator);
  const who = { by: n ? n.name : from ? from.name : null, here: !!(n && n.here), from };
  if (!spec) return { ok: true, on: true, present: false, ...who };
  const head = { ok: true, on: true, present: true, version: spec.version, saved: spec.saved, ...who, ...(spec.inherited ? { inherited: true } : {}) };
  if (view && view.plan && view.plan.source === 'team') {
    const text = teamPlanText(view);
    return { ...head, whole: false, bytes: Buffer.byteLength(text, 'utf8'), text, removed: removedWire(view.spec.removed) };
  }
  return {
    ...head, whole: true, bytes: spec.bytes, text: splitFrontMatter(spec.text).body.trim(),
    ...(spec.bytes > SPEC_MAX_BYTES + 4096 ? { cut: true } : {}),
    ...(spec.parsed.ok ? {} : { error: spec.parsed.newer ? 'newer' : 'unreadable' }),
  };
}

/** Another person's plan as this computer has it: the goal, the decisions and the tasks, in the file's order. Pure. */
function teamPlanText(view) {
  const tasks = view.tasks.map((t) => `- ${t.id} ${t.title}${isPersonId(t.person) ? ` (${personOf(view, t.person)})` : ''}${t.note ? `: ${t.note}` : ''}`);
  return [['Goal', view.spec.goal], ['Decisions', view.spec.decisions], ['Tasks', tasks.join('\n')]]
    .filter(([, x]) => typeof x === 'string' && x.trim()).map(([h, x]) => `## ${h}\n\n${x.trim()}`).join('\n\n');
}

/**
 * Every project's orchestration, in one pass (≤ 200 projects). Never throws.
 *   [{ domain, project, on, eligible, orch, agents, board, reports }]
 * `onlyOn`: skip projects that are not orchestrated (Needs you, presence).
 * A project with fewer than two saved pairs is never eligible and is not
 * read further (its row's `savedCopies` says so), so the overview stays cheap.
 * Except one that two computers started with two lists (v4.26.0): it may have no save yet, and it waits for a person.
 * `listed`: listAllProjects()' rows of this very request, when the caller has them.
 */
export async function orchestrationOverview({ withBoards = true, onlyOn = false, listed = null } = {}) {
  let projects = Array.isArray(listed) ? listed : [];
  if (!Array.isArray(listed)) try { const r = await ws.listAllProjects(); projects = (r && r.projects) || []; } catch { projects = []; }
  const out = [];
  const pulls = withBoards ? readPulls() : null;   // what GitHub said, as kept: never a request
  for (const p of projects.slice(0, 200)) {
    try {
      const orch = await ws.readOrchestration(p.domain, p.project);
      if (onlyOn && !orch.on) continue;
      if (!orch.on && orch.error !== 'start-conflict' && Number.isInteger(p.savedCopies) && p.savedCopies < 2) continue;
      const tb = withBoards && orch.on ? withPulls(await ws.readTaskBoard(p.domain, p.project), p.domain, p.project, pulls)
        : { orch, agents: await ws.listProjectAgents(p.domain, p.project, { orchestrator: orch.orchestrator }), board: null, reports: [] };
      out.push({
        domain: p.domain, project: p.project, on: tb.orch.on, eligible: canOrchestrate(tb.agents),
        orch: tb.orch, agents: tb.agents, board: tb.board, reports: tb.reports || [], ...(tb.orch.team ? { team: tb.team || tb.orch.team } : {}),
      });
    } catch { /* skipped, never thrown */ }
  }
  return out;
}

// ── v4.19.0: A TEAM PROJECT, FOR THE SCREENS (contract v4190 §6, Amendment O1) ──
//
// Everything below is built field by field. A person's account number leaves
// only where a press needs it (`person`); a branch name, the project's key, a
// computer's number and a token never do. Text another person wrote sits beside
// `from` (who, which agent and computer, as of when), and nothing of it is ever
// used as a path, a key or HTML.

const iso2 = (v) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null);
const personOf = (view, id) => { const p = view && view.people.find((x) => x.id === id); return p ? p.shown : 'Someone'; };
/** A FROM of the store → what a screen needs of it. Null when the words are one's own. */
export const fromWire = (f) => (f ? { person: f.person, name: f.name, agent: f.agent ? teamLabel(f.agent) : null, computer: f.computer || null, asOf: iso2(f.as_of) } : null);

/** The names of other people's agents by their reference, for the rows a board holds. */
function refNames(view) {
  const out = new Map();
  for (const p of view.people) {
    if (!p.here) out.set(`u${p.id}`, { name: p.shown, here: false });
    for (const a of p.agents || []) {
      if (!isComputerId(a.computerId)) continue;
      const computer = a.computer || null;
      out.set(`u${p.id}:${a.id}@${a.computerId}`, { name: [p.here ? null : p.shown, teamLabel(a.label), computer].filter(Boolean).join(' · '), harness: a.id, computer, here: p.here });
    }
  }
  const o = view.orchestrator;
  if (o && !o.here && o.agent && !out.has(o.agent)) out.set(o.agent, { name: [o.name, o.label && teamLabel(o.label), o.computer].filter(Boolean).join(' · '), computer: o.computer, here: false });
  return out;
}

/** A pull request somebody names is a link only on the project's OWN repository; anywhere else it is text that names the other one. Pure. */
export function teamPr(v, repoUrl) {
  const p = prOf(v, repoUrl);
  if (!p || !p.url) return p;
  if (prIsOwn(p.url, repoUrl)) return p;
  const m = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)$/.exec(p.url);
  return { label: m ? `${m[1]}#${m[2]}` : p.label, url: null };
}
/** What the store's one cleaning took out of a text (S-API §7): the accept screen says so before the button. */
const removedWire = (v) => (Array.isArray(v) ? v.filter((x) => x === 'hidden-characters' || x === 'long-gaps') : []);
/** A task somebody asks this person to take, as the screens get it. `text` is the hash that goes back with the answer. */
export const askedWire = (a) => ({ task: a.task, kind: a.kind, title: a.title, note: a.note || null, goal: a.goal || null, text: a.text, state: a.state || 'waiting', again: a.again === true, ...(a.kind === 'review' ? { pr: teamPr(a.pr, null) } : {}), removed: removedWire(a.removed), at: iso2(a.at), from: fromWire(a.from) });

/** What a task row gains in a Team project. */
function teamTask(view, t, repoUrl) {
  const who = (id) => (isPersonId(id) ? { person: id, name: personOf(view, id), here: id === view.me.id } : null);
  return {
    person: who(t.person), answer: t.answer || null,
    offeredTo: who(t.offeredTo), offeredReview: who(t.offeredReview), declinedBy: who(t.declinedBy),
    reviewPerson: who(t.reviewPerson), reviewAnswer: t.reviewAnswer || null,
    waitsFor: isPersonId(t.waitsFor) ? personOf(view, t.waitsFor) : null,
    ...(t.reportNote && t.person && t.person !== view.me.id ? { reportNoteFrom: personOf(view, t.person) } : {}),
    teamHandoff: t.teamHandoff ? { from: fromWire(t.teamHandoff.from), saved: iso2(t.teamHandoff.saved), text: t.teamHandoff.text, removed: removedWire(t.teamHandoff.removed) } : null,
    // What the person who has it says about it (confirmed copies only: the store decides).
    teamReport: t.teamReport ? { from: fromWire(t.teamReport.from), saved: iso2(t.teamReport.saved), state: t.teamReport.state || null, pr: teamPr(t.teamReport.pr, repoUrl), note: t.teamReport.note || null, removed: removedWire(t.teamReport.removed) } : null,
  };
}

/** This repository's line of the transport's status, or null. No request, no write. */
export async function teamStatusOf(repo) {
  const r = await teamNet.teamStatus(repo);
  const key = teamRepoKey(repo);
  return (r && Array.isArray(r.repos) ? r.repos : []).find((x) => x && teamRepoKey(x.repo) === key) || null;
}
/** The changes GitHub reports as another account's, not decided yet. */
export function heldOf(view, status) {
  const list = status && Array.isArray(status.held) ? status.held : view.held || [];
  return list.filter((h) => h && h.ignored !== true && isPersonId(h.person) && isComputerId(h.computer) && view.people.some((p) => p.id === h.person)).map((h) => {
    const by = h.by && isPersonId(h.by.id) ? view.people.find((p) => p.id === h.by.id) : null;
    return { id: `${h.person}-${h.computer}`, name: personOf(view, h.person), by: by ? by.shown : (h.by && typeof h.by.login === 'string' && /^[A-Za-z0-9-]{1,39}$/.test(h.by.login) ? h.by.login : null), at: iso2(h.at) };
  });
}
/** "200-1a2b3c4d" → { person, computer } or null. */
export function parseHeldId(id) {
  const m = /^(\d{1,12})-([0-9a-f]{8})$/.exec(String(id || ''));
  return m && parseTeamBranch(`u${m[1]}/${m[2]}`);
}
/** Has GitHub confirmed this person's newest copy? confirmed | waiting (the last confirmed one is in use) | never. */
function confirmationOf(p, status) {
  if (p.here) return 'confirmed';
  if (p.verified === false) return 'never';
  return status && Array.isArray(status.waiting) && status.waiting.some((w) => w && w.person === p.id) ? 'waiting' : 'confirmed';
}
/** A person as shared/arrivals.js takes them: { name, asOf, confirmation }, plus the number a press needs. */
export function arrivalOf(p, status) {
  const confirmation = confirmationOf(p, status);
  // Amendment O1: of a first copy GitHub never confirmed, only GitHub's own name of the account is shown.
  return confirmation === 'never' ? { person: p.id, name: p.login || 'Someone', asOf: null, confirmation } : { person: p.id, name: p.shown, asOf: iso2(p.asOf), confirmation };
}
/** People whose first copy waits for GitHub and who are not in the view yet: their GitHub name and nothing else. */
export function unconfirmedOf(view, status) {
  const out = [];
  for (const w of (status && Array.isArray(status.waiting) ? status.waiting : [])) {
    const login = w && typeof w.login === 'string' && /^[A-Za-z0-9-]{1,39}$/.test(w.login) ? w.login : null;
    if (login && !view.people.some((p) => p.id === w.person) && !out.some((x) => x.name === login)) out.push({ name: login, asOf: null, confirmation: 'never', long: w.long === true });
  }
  return out;
}

/** The Shared Brain a repository belongs to on this computer: { id, label } or null. Never a token. */
export function brainOfRepo(repo) {
  try {
    const key = teamRepoKey(repo);
    const c = getSharedBrains().find((x) => x && x.storage_type === 'github' && teamRepoKey(`${x.github_repo_owner}/${x.github_repo_name}`) === key);
    return c ? { id: c.id, label: c.label } : null;
  } catch { return null; }
}

/** What this project's handoffs left unsent (a credential-shaped file): { tasks: [task ids], count }. The same rule as the needs list. Pure. */
export function notSentOf(view, status) {
  const hits = (status && Array.isArray(status.notSent) ? status.notSent : []).map((x) => matchTeamPath(String((x && x.path) || ''))).filter((m) => m && m.key === view.key);
  return { count: hits.length, tasks: [...new Set(hits.map((m) => m.task).filter(Boolean))] };
}

/** The team's part of every answer. Pure but for brainOfRepo. `status` = teamStatusOf(). */
export function teamFacts(view, { state = 'active', status = null, apart = false, names = new Map() } = {}) {
  // This person's own agents are named as their own screens name them (`names`: namesFor's map).
  const ownLabel = (p, a) => { const n = p.here ? [...names.values()].find((x) => x.harnessLabel && x.harness === a.id && (!a.computer || x.computer === a.computer)) : null; return n ? n.harnessLabel : teamLabel(a.label); };
  const o = view.orchestrator;
  return {
    state, owner: view.owner.shown, you: view.me.shown, login: view.me.login || null, youAreOwner: view.owner.id === view.me.id, brain: brainOfRepo(view.repo),
    unconfirmed: unconfirmedOf(view, status),
    people: view.people.map((p) => (confirmationOf(p, status) === 'never' ? { ...arrivalOf(p, status), login: p.login || null, here: false, state: 'waiting', owner: p.id === view.owner.id, agents: [], computers: [] } : {
      ...arrivalOf(p, status), login: p.login || null, here: p.here, state: p.state, owner: p.id === view.owner.id,
      agents: (p.agents || []).map((a) => ({ id: a.id, label: ownLabel(p, a), computer: a.computer || null, lastSaved: iso2(a.lastSaved) })),
      computers: (p.computers || []).map((c) => ({ name: c.name || null, asOf: iso2(c.asOf) })),
    })),
    planner: o ? { person: o.person, name: o.name, agent: o.label ? teamLabel(o.label) : null, computer: o.computer || null, here: o.here, gone: o.gone } : null,
    plannerOffer: view.orchestratorOffer ? { person: view.orchestratorOffer.person.id, name: view.orchestratorOffer.person.shown, number: view.orchestratorOffer.number, toYou: view.orchestratorOffer.toYou, declined: view.orchestratorOffer.declined === true } : null,
    asked: view.asked.map(askedWire),
    moved: view.moved.map((m) => ({ task: m.task, to: m.to ? m.to.shown : null, since: iso2(m.since) })),
    held: heldOf(view, status),
    connection: status ? { state: status.state, reason: status.reason || null, ...(status.reason === NO_TOKEN ? { apart } : {}), checkedAt: iso2(status.checkedAt), sentAt: iso2(status.sentAt), secondWriter: status.secondWriter === true, message: typeof status.message === 'string' && status.message ? status.message : null, notSent: notSentOf(view, status), waitingLong: (status.waiting || []).some((w) => w && w.long === true) } : null,
    notices: view.notices.slice(0, 20),
    // The same by code, with the person's name as a field: a screen builds its sentence from these.
    noticeItems: (Array.isArray(view.noticeItems) ? view.noticeItems : []).slice(0, 20).map((n) => ({ code: n.code, person: isPersonId(n.person) ? personOf(view, n.person) : null, task: n.task || null, text: n.text })),
  };
}

/**
 * The Team projects among orchestrationOverview()'s rows, each with the
 * transport's status, for the needs and presence. A Team project that is on is
 * always one of those rows, so nothing is read twice. [] without one, and then
 * the transport is not even loaded. Never throws.
 */
export async function teamsOf(projects) {
  const out = [];
  for (const p of projects || []) if (p && p.team) out.push({ domain: p.domain, project: p.project, view: p.team, status: await teamStatusOf(p.team.repo), apart: isApart(p.domain, p.project) });
  return out;
}

/**
 * v4.19.0: A PERSON'S OTHER COMPUTER. Backup brings the Team project; GitHub
 * tokens never travel, so there is no connection for it here.
 */
export const NO_TOKEN = 'team-no-connection';
const isApart = (domain, project) => readTeamApart().includes(`${domain}/${project}`);
/** The Team projects on this computer without a GitHub token: Map "domain/project" → 'missing' | 'apart' (the person said: not on this computer). Local; never throws. `listed`: as in orchestrationOverview. */
export async function teamSeats(listed = null) {
  const out = new Map();
  try {
    for (const p of await ws.listTeamProjects(listed)) if (p.state === 'active' && p.repo && !getGithubConnectionForRepo(p.repo)) out.set(`${p.domain}/${p.project}`, isApart(p.domain, p.project) ? 'apart' : 'missing');
  } catch { /* said nowhere rather than wrongly */ }
  return out;
}

/** GET /api/presence's `teams`: where each Team project's work travels, and when that was last checked. Local; pure but for brainOfRepo. */
export function teamPlacesOf(teams) {
  return (teams || []).filter((t) => t && t.view).map(({ domain, project, view, status }) => ({ domain, project, brain: brainOfRepo(view.repo), repo: view.repo, checkedAt: status ? iso2(status.checkedAt) : null }));
}

/**
 * The Team projects of one domain that are on, for the two places that delete
 * it or ask before: { ok: true, teams: [{ project, role }] }. `{ ok: false }`
 * when that cannot be told: the folder, or a project's own record, cannot be
 * read, or was written by a newer version. "Could not look" is never "none".
 */
export async function liveTeamsIn(domain) {
  try {
    try { await readdir(path.join(getDomainsDir(), domain, 'state')); } catch (err) { if (err && err.code === 'ENOENT') return { ok: true, teams: [] }; throw err; }
    const listed = await ws.listProjects(domain, { namesOnly: true });
    if (!listed || listed.ok !== true || listed.truncated) return { ok: false };
    const teams = [];
    for (const project of new Set([domain, ...listed.projects.map((p) => p.project)])) {
      const t = await ws.readTeam(domain, project);
      if (!t.ok || t.error) return { ok: false };
      if (t.on) teams.push({ project, role: t.role === 'owner' ? 'owner' : 'member' });
    }
    return { ok: true, teams };
  } catch { return { ok: false }; }
}

/**
 * GET /api/presence's `people`: the others, with what each of their agents last
 * did. One row per person over every shared project. Pure over teamsOf().
 */
export function peopleFrom(teams) {
  const by = new Map();
  for (const { domain, project, view, status } of teams || []) {
    for (const p of view.people) {
      if (p.here || (p.state !== 'joined' && p.state !== 'newer')) continue;
      const a = arrivalOf(p, status);
      if (!by.has(p.id)) by.set(p.id, { ...a, saves: [] });
      const e = by.get(p.id);
      if (a.asOf && (!e.asOf || Date.parse(a.asOf) > Date.parse(e.asOf))) Object.assign(e, { name: a.name, asOf: a.asOf });
      if (a.confirmation === 'waiting' && e.confirmation === 'confirmed') e.confirmation = 'waiting';
      if (a.confirmation === 'never') continue;   // Amendment O1: the name and nothing else
      // A task accepted by the person, not by a named agent of theirs, is shown once: on the agent that saved last.
      const latest = (p.agents || []).filter((x) => iso2(x.lastSaved)).sort((x, y) => Date.parse(y.lastSaved) - Date.parse(x.lastSaved))[0];
      for (const ag of p.agents || []) {
        if (!iso2(ag.lastSaved)) continue;
        const ref = `u${p.id}:${ag.id}@${ag.computerId}`;
        const t = view.tasks.find((x) => (x.by === ref || (ag === latest && x.by === `u${p.id}` && x.answer === 'accepted')) && TASK_RANK[x.state] !== undefined && x.state !== 'todo');
        e.saves.push({
          harnessId: ag.id, label: teamLabel(ag.label), computer: ag.computer || null, at: ag.lastSaved, domain, project,
          role: view.orchestrator && view.orchestrator.person === p.id && view.orchestrator.agent === ref ? 'orchestrator' : null,
          task: t ? { project, id: t.id, title: t.title, state: t.state, as: 'build', from: fromWire(view.spec.from) } : null,
        });
      }
    }
  }
  return [...by.values()].map((e) => ({ ...e, saves: e.saves.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 10) }))
    .sort((a, b) => (Date.parse(b.asOf || 0) || 0) - (Date.parse(a.asOf || 0) || 0));
}

/** "1 needs your review · 1 blocked" from a board. Pure. */
export function needsDetail(board) {
  if (!board) return '';
  const merge = board.tasks.filter((t) => t.needsYou === 'merge').length;
  const blocked = board.tasks.filter((t) => t.needsYou === 'blocked').length;
  return [merge ? `${merge} need${merge === 1 ? 's' : ''} your review` : null, blocked ? `${blocked} blocked` : null]
    .filter(Boolean).join(' · ');
}

// ── /api/presence (v4.18.0, §6) ──────────────────────────────────────────

const TASK_RANK = { 'in-progress': 0, blocked: 1, 'in-review': 2, done: 3, todo: 4 };

/**
 * The fast lane's facts on this computer, for presence: is it on here, and
 * per other computer (machine id) when its copy last arrived. Read-only (the
 * lane's cache index and status file); never throws.
 *   { on, machines: { <machine>: { receivedAt, sentAt } } }
 */
export async function laneFacts() {
  try {
    const st = await readLaneStatusFile();
    if (!st || !st.enabled) return { on: false, machines: {} };
    const view = await loadLaneView();
    const machines = {};
    if (view && view.machines) {
      for (const [m, info] of Object.entries(view.machines)) {
        if (m === view.own || !info || typeof info !== 'object') continue;
        machines[m] = { receivedAt: typeof info.receivedAt === 'string' ? info.receivedAt : null, sentAt: typeof info.sentAt === 'string' ? info.sentAt : null };
      }
    }
    return { on: true, machines };
  } catch { return { on: false, machines: {} }; }
}

const newestIso = (...list) => list.filter((x) => typeof x === 'string' && Number.isFinite(Date.parse(x))).sort((a, b) => Date.parse(b) - Date.parse(a))[0] || null;

/**
 * v4.19.0 (F4, contract v4190 §9.1): the facts shared/arrivals.js needs to say
 * how the CONNECTION stands, the one shape for Home, Setup, How it travels and
 * the widget: { on, trouble, sentAt, checkedAt, arrivedAt, openSince }.
 * `checkedAt` is the last check that WORKED: a failed one is not a check. Pure.
 *   st     lane.js laneContractStatus(), or null
 *   facts  laneFacts(): a copy already here proves an arrival after a restart too
 *
 * `st.state` still answers "ok" of a lane that never received anything, so it is
 * read for trouble only. Whether a quiet lane merely slept or has stopped is
 * lane.js's own verdict (`connection.state`): the hour rule of arrivals() is for
 * a caller that does not have it.
 */
export function laneInput(st, facts = null, { openSince = new Date(Date.now() - Math.round(process.uptime() * 1000)).toISOString() } = {}) {
  if (!st || st.on !== true) return { on: false, trouble: null, sentAt: null, checkedAt: null, arrivedAt: null, openSince };
  const c = st.connection && typeof st.connection === 'object' ? st.connection : null;
  const d = st.detail && typeof st.detail === 'object' ? st.detail : {};
  const copies = facts && facts.machines ? Object.values(facts.machines).map((m) => m && m.receivedAt) : [];
  const bad = typeof st.state === 'string' && st.state !== 'ok' && st.state !== 'off';
  const stopped = c && c.state === 'stopped';
  return {
    on: true, trouble: c ? (stopped ? (bad ? st.state : 'refused') : null) : bad ? st.state : null,
    sentAt: newestIso(c ? c.sentAt : null, st.lastSent),
    checkedAt: c ? newestIso(c.checkedAt) : d.lastError ? null : newestIso(d.lastCheckedAt),
    arrivedAt: newestIso(c ? c.arrivedAt : null, st.lastReceived, ...copies),
    openSince: c ? null : openSince,
  };
}

/** laneInput read on this computer. Files and memory only: no git, no request, no write. Never throws. */
export async function readLaneInput(facts = undefined) {
  try {
    const { laneContractStatus } = await import('./lane.js');
    return laneInput(await laneContractStatus(), facts === undefined ? await laneFacts() : facts);
  } catch { return { ...laneInput(null), unread: true }; }   // not read is not "off"
}

/**
 * THE FAST-LANE SEAM for presence: how another computer's facts arrive.
 * `route: 'lane'` + `laneAt` (its copy's newest arrival here) when the lane
 * is on here and carries one of that computer's machine ids; else Backup.
 */
export function laneFactForComputer(machineIds = [], lane = null) {
  if (!lane || !lane.on) return { route: 'backup', laneAt: null };
  let at = null;
  for (const m of machineIds || []) {
    const f = lane.machines && lane.machines[m];
    const t = f && (f.receivedAt || f.sentAt);
    if (t && (!at || Date.parse(t) > Date.parse(at))) at = t;
  }
  return at ? { route: 'lane', laneAt: at } : { route: 'backup', laneAt: null };
}

/**
 * Orchestration facts for Home's "Who is working where": per agent its role
 * and the task it is on (`as: 'build'` for its own, `as: 'review'` for one it
 * reviews), and EVENTS. An event fires ONCE per real event, never replayed:
 *   - a worker's report seen for the first time (`task-moved`, from the
 *     reporter to the reviewer or the orchestrator), within 2 minutes;
 *   - a Spec change seen for the first time: a task whose state or assignee
 *     moved by the Spec since this process last read the board.
 * Each key is remembered in this process (bounded), so a later read never
 * repeats it. `arrived` events: a report or a Spec version a fast-lane copy
 * brought, timed by the lane's receive of that computer. Never throws.
 *   { agents: Map agent → { role, project, domain, task }, events, projects }
 */
const _seenEvents = new Set();
const _lastBoards = new Map();
function rememberEvent(key) {
  if (_seenEvents.has(key)) return false;
  _seenEvents.add(key);
  if (_seenEvents.size > 2000) _seenEvents.delete(_seenEvents.values().next().value);
  return true;
}
/** TEST-ONLY: forget the events and boards this process has seen. */
export function __resetPresenceEventsForTest() { _seenEvents.clear(); _lastBoards.clear(); }

export async function presenceOrchestration(now = Date.now()) {
  let projects = [];
  try { projects = await orchestrationOverview({ withBoards: true, onlyOn: true }); } catch { projects = []; }
  const lane = await laneFacts();
  // When a lane copy from `agent`'s computer last arrived here (null: not by the lane).
  const arrivedAt = (agent) => {
    const m = String(agent || '').split('/')[1];
    const f = m && lane.machines[m];
    const t = f ? Date.parse(f.receivedAt || '') : NaN;
    return Number.isFinite(t) ? t : null;
  };
  const freshArrival = (t) => t !== null && now - t <= EVENTS_WINDOW_MS && t <= now + 60000;
  const agents = new Map();
  const events = [];
  for (const p of projects) {
    const tasks = p.board ? p.board.tasks : [];
    for (const a of p.agents) {
      const role = a.agent === p.orch.orchestrator ? 'orchestrator' : null;
      const mine = tasks.filter((t) => t.by === a.agent && TASK_RANK[t.state] !== undefined)
        .sort((x, y) => TASK_RANK[x.state] - TASK_RANK[y.state]);
      const reviewing = tasks.filter((t) => t.review === a.agent && t.state === 'in-review');
      // v4.22.0: a finished task is shown when nothing is in hand: the person sees that it finished.
      const t = mine.find((x) => x.state !== 'todo' && x.state !== 'done') || reviewing[0] || mine[0] || null;
      const as = !t ? null : t.by === a.agent ? 'build' : 'review';
      let movedAt = null;
      if (t && Array.isArray(p.reports)) {
        let bestMs = -Infinity;
        for (const r of p.reports) {
          if (!r || !Array.isArray(r.tasks)) continue;
          const byOwn = typeof t.by === 'string' && t.by !== '' && r.agent === t.by;
          const byRev = typeof t.review === 'string' && t.review !== '' && r.agent === t.review;
          if (!byOwn && !byRev) continue;
          const ms = typeof r.at === 'number' ? r.at : Date.parse(r.at || '');
          if (!Number.isFinite(ms)) continue;
          if (r.tasks.some((k) => k && k.id === t.id && (k.state === t.state || (t.state === 'in-review' && t.done === true && k.state === 'done'))) && ms > bestMs) bestMs = ms;
        }
        if (Number.isFinite(bestMs)) movedAt = new Date(bestMs).toISOString();
      }
      const fact = { role, project: p.project, domain: p.domain, task: t ? { project: p.project, id: t.id, title: t.title, state: t.state, as, ...(movedAt ? { movedAt } : {}), ...((askedOf(t, p.reports, p.orch.orchestrator) || {}).by === 'planner' ? { asks: 'planner' } : {}) } : null };
      const prev = agents.get(a.agent);
      // One agent in several orchestrated projects: the role wins, then a task.
      if (!prev || (!prev.role && role) || (!prev.task && fact.task)) agents.set(a.agent, fact);
    }
    // Reports seen for the first time.
    for (const r of p.reports) {
      // A report the fast lane brought: ONE `arrived` event, timed by the
      // lane's receive (the save itself may be older than the window), keyed
      // by the save so a later read never replays it.
      if (r.via === 'lane') {
        const t0 = arrivedAt(r.agent);
        if (!freshArrival(t0) || r.at > t0 + 60000) continue;
        for (const k of r.tasks) {
          const t = tasks.find((x) => x.id === k.id);
          if (!t || t.by !== r.agent) continue;
          if (!rememberEvent(`a|${p.domain}/${p.project}|${r.agent}|${r.at}|${k.id}|${k.state}`)) continue;
          const to = k.state === 'in-review' && t.review ? t.review : p.orch.orchestrator;
          events.push({ kind: 'arrived', at: new Date(t0).toISOString(), from: r.agent, to, id: k.id, state: k.state, project: p.project, domain: p.domain });
        }
        continue;
      }
      if (now - r.at > EVENTS_WINDOW_MS || r.at > now + 60000) continue;
      for (const k of r.tasks) {
        const t = tasks.find((x) => x.id === k.id);
        if (!t || t.by !== r.agent) continue;
        if (!rememberEvent(`r|${p.domain}/${p.project}|${r.agent}|${r.at}|${k.id}|${k.state}`)) continue;
        const to = k.state === 'in-review' && t.review ? t.review : p.orch.orchestrator;
        events.push({ kind: 'task-moved', at: new Date(r.at).toISOString(), from: r.agent, to, id: k.id, state: k.state, project: p.project, domain: p.domain });
      }
    }
    // A new Spec version the fast lane brought: ONE `arrived` event per version.
    const sp = p.orch.spec;
    if (sp && sp.via === 'lane') {
      const t0 = arrivedAt(p.orch.orchestrator);
      if (freshArrival(t0) && rememberEvent(`as|${p.domain}/${p.project}|${sp.version}|${sp.sha256}`)) {
        events.push({ kind: 'arrived', at: new Date(t0).toISOString(), from: p.orch.orchestrator, to: null, id: null, spec: sp.version, project: p.project, domain: p.domain });
      }
    }
    // Spec changes seen for the first time (the orchestrator moved a task).
    const key = `${p.domain}/${p.project}`;
    const before = _lastBoards.get(key);
    const nowMap = new Map(tasks.map((t) => [t.id, { by: t.by, state: t.state, source: t.source }]));
    if (before) {
      for (const t of tasks) {
        const b = before.get(t.id);
        if (t.source !== 'spec' || (b && b.by === t.by && b.state === t.state)) continue;
        if (!rememberEvent(`s|${key}|${t.id}|${t.by}|${t.state}|${p.orch.spec ? p.orch.spec.version : 0}`)) continue;
        events.push({ kind: 'task-moved', at: new Date(now).toISOString(), from: b && b.by ? b.by : p.orch.orchestrator, to: t.by || p.orch.orchestrator, id: t.id, state: t.state, project: p.project, domain: p.domain });
      }
    }
    _lastBoards.set(key, nowMap);
  }
  events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { agents, events: events.slice(0, 50), projects, lane };
}

/** The agent of a chip: a harness id on a machine, in a project if named. Pure. */
export function agentForChip(facts, { harnessId, machines = [], project = null }, harnessOf) {
  let best = null;
  for (const [agent, f] of facts.agents) {
    const [scope, machine] = agent.split('/');
    if (!machines.includes(machine)) continue;
    const h = harnessOf(agent, scope);
    if (h !== harnessId) continue;
    if (project && f.project !== project) { if (!best) best = { agent, f }; continue; }
    return { agent, ...f };
  }
  return best ? { agent: best.agent, ...best.f } : null;
}
