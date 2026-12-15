/**
 * src/brain/orchestration-view.js — v4.18.0: the app's view of an orchestrated
 * project, ONE builder for every route that shows it (CONTRACT-v4180 §6):
 *
 *   tasksPayload()          GET /api/memory/:domain/:project/tasks (exact JSON)
 *   orchestrationOverview() every project's orchestration, for Setup's
 *                           Orchestrate items, Home's Needs you rows and
 *                           /api/presence's task lines
 *
 * READ-ONLY: it reads through working-state.js (the store and its lane seam)
 * and names agents through computers.js. It writes nothing, anywhere. Not
 * reachable from mcp/ (no stdout rule applies, but it logs nothing anyway).
 */
import * as ws from './working-state.js';
import { agentNames, knownComputerFiles } from './computers.js';
import { installIdOfMachine } from '../public/next/shared/machine-name.js';
import { getDomainsDir, getComputerName } from './config.js';
import { prOf } from './spec.js';
import { loadLaneView, readLaneStatusFile } from './lane-read.js';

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

/** Map agent → names, for a list of agent rows. Never throws. */
export async function namesFor(agentRows) {
  let setting = null;
  try { setting = getComputerName(); } catch { setting = null; }
  try {
    const here = hereIds();
    const ids = (agentRows || []).map((a) => installIdOfMachine(String((a && a.agent) || '').split('/')[1] || '')).filter((id) => id && !here.installIdsHere.includes(id));
    return await agentNames({ domainsDir: getDomainsDir(), agents: agentRows, setting, files: await knownComputerFiles(getDomainsDir(), ids), ...here });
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

/** The repository URL a project's foundations mirror, for `pr.url`. Never throws. */
async function repoUrlOf(domain, project) {
  try {
    const f = await ws.listFoundations(domain, project, {});
    const r = f && f.repo && f.repo.remote;
    if (r && r.owner && r.repo) return `https://github.com/${r.owner}/${r.repo}`;
  } catch { /* none */ }
  return null;
}

/**
 * GET /api/memory/:domain/:project/tasks — CONTRACT-v4180 §6, exact shape.
 * On:  { ok, on: true, orchestration, spec, tasks, counts, needsYou }
 * Off: { ok, on: false, eligible, agents }
 */
export async function tasksPayload(domain, project, { now = Date.now() } = {}) {
  const tb = await ws.readTaskBoard(domain, project);
  const { orch } = tb;
  const names = await namesFor(tb.agents);
  const nm = (a) => (a && names.get(a) ? names.get(a) : null);
  const nameOf = (a) => (nm(a) ? nm(a).name : a || null);
  const agentRow = (a) => {
    const n = nm(a.agent) || {};
    return {
      agent: a.agent, name: n.name || a.agent, harness: n.harness || null, computer: n.computer || null,
      here: !!n.here,
      role: orch.on ? (a.agent === orch.orchestrator ? 'orchestrator' : orch.excluded.includes(a.agent) ? 'excluded' : 'worker') : null,
      lab: n.lab || null, presence: presenceOf(a.lastSaved, now), lastSaved: a.lastSaved || null,
    };
  };
  if (!orch.on) {
    const agents = tb.agents.map(agentRow);
    return {
      ok: true, on: false, eligible: agents.length >= 2, agents,
      // The record's version (0 when never set): Setup sends it back as `expect`.
      version: orch.version || 0,
      ...(orch.error ? { error: orch.error, notice: orch.notice } : {}),
    };
  }
  const o = nm(orch.orchestrator) || {};
  const spec = tb.spec;
  const specPresent = !!(spec && spec.parsed && spec.parsed.ok);
  const repoUrl = specPresent ? await repoUrlOf(domain, project) : null;
  const route = !spec ? null : o.here
    ? { route: 'curator', via: 'local', from: null, at: spec.saved }
    : { route: 'curator', via: spec.via === 'lane' ? 'lane' : 'backup', from: o.computer || null, at: spec.sentAt || spec.saved };
  // The task's latest handoff: whose (agent + name), and how it got here
  // (a shared/route.js RouteFact), so the drawer can open its full text
  // (GET /api/memory/:domain/:project/handoff with the agent's scope/machine).
  // The same rule as get_project_context (audit m1): the assignee, the
  // reviewer, the orchestrator, or a save that predates the current Spec.
  const specMs = spec ? Date.parse(spec.saved || '') : NaN;
  const handoffOf = (t) => {
    const id = t.id;
    const ok = (x) => x.agent === t.by || x.agent === t.review || x.agent === orch.orchestrator || (Number.isFinite(specMs) && x.at <= specMs);
    const r = tb.reports.find((x) => ok(x) && x.tasks.some((k) => k.id === id));
    if (!r) return null;
    const n = nm(r.agent) || {};
    const route = n.here ? { route: 'curator', via: 'local', from: null, at: iso(r.at) }
      : { route: 'curator', via: r.via === 'lane' ? 'lane' : 'backup', from: n.computer || null, at: iso(r.at) };
    return { saved: iso(r.at), headline: r.headline, agent: r.agent, name: nameOf(r.agent), route };
  };
  const tasks = (tb.board ? tb.board.tasks : []).map((t) => ({
    id: t.id, title: t.title, state: t.state, needsYou: t.needsYou,
    by: t.by ? nameOf(t.by) : null, byAgent: t.by,
    pr: prOf(t.pr, repoUrl),
    review: t.review ? nameOf(t.review) : null, reviewAgent: t.review,
    needs: t.needs, after: t.after, note: t.note, merge: t.merge,
    since: iso(t.since), source: t.source,
    ...(t.givenBackBy ? { givenBackBy: nameOf(t.givenBackBy) } : {}),
    ...(t.reportNote ? { reportNote: t.reportNote } : {}),
    // Pro: reports from agents that are not the assignee never move a task (§2.4 rule 4).
    otherReports: t.otherReports.map((r) => ({ agent: r.agent, by: nameOf(r.agent), state: r.state, at: iso(r.at) })),
    handoff: handoffOf(t),
  }));
  const counts = tb.board ? tb.board.counts : { todo: 0, 'in-progress': 0, 'in-review': 0, merged: 0, blocked: 0, canceled: 0 };
  return {
    ok: true, on: true,
    orchestration: {
      orchestrator: { agent: orch.orchestrator, name: o.name || orch.orchestrator, here: !!o.here },
      agents: tb.agents.map(agentRow),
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
    },
    tasks,
    counts,
    needsYou: tb.board ? tb.board.needsYou : [],
  };
}

/**
 * Every project's orchestration, in one pass (≤ 200 projects). Never throws.
 *   [{ domain, project, on, eligible, orch, agents, board, reports }]
 * `onlyOn`: skip projects that are not orchestrated (Needs you, presence).
 * A project with fewer than two saved pairs is never eligible and is not
 * read further (its row's `savedCopies` says so), so the overview stays cheap.
 */
export async function orchestrationOverview({ withBoards = true, onlyOn = false } = {}) {
  let projects = [];
  try { const r = await ws.listAllProjects(); projects = (r && r.projects) || []; } catch { projects = []; }
  const out = [];
  for (const p of projects.slice(0, 200)) {
    try {
      const orch = await ws.readOrchestration(p.domain, p.project);
      if (onlyOn && !orch.on) continue;
      if (!orch.on && Number.isInteger(p.savedCopies) && p.savedCopies < 2) continue;
      const tb = withBoards && orch.on ? await ws.readTaskBoard(p.domain, p.project)
        : { orch, agents: await ws.listProjectAgents(p.domain, p.project, { orchestrator: orch.orchestrator }), board: null, reports: [] };
      out.push({
        domain: p.domain, project: p.project, on: tb.orch.on, eligible: tb.agents.length >= 2,
        orch: tb.orch, agents: tb.agents, board: tb.board, reports: tb.reports || [],
      });
    } catch { /* skipped, never thrown */ }
  }
  return out;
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

const TASK_RANK = { 'in-progress': 0, blocked: 1, 'in-review': 2, todo: 3 };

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
 * `st.connection` (T, v4.19.0) is read first. Without it, the last check counts
 * only while nothing has failed since.
 */
export function laneInput(st, facts = null, { openSince = new Date(Date.now() - Math.round(process.uptime() * 1000)).toISOString() } = {}) {
  if (!st || st.on !== true) return { on: false, trouble: null, sentAt: null, checkedAt: null, arrivedAt: null, openSince };
  const c = st.connection && typeof st.connection === 'object' ? st.connection : null;
  const d = st.detail && typeof st.detail === 'object' ? st.detail : {};
  const copies = facts && facts.machines ? Object.values(facts.machines).map((m) => m && m.receivedAt) : [];
  const bad = typeof st.state === 'string' && st.state !== 'ok' && st.state !== 'off';
  return {
    on: true, trouble: bad ? st.state : null,
    sentAt: newestIso(c ? c.sentAt : null, st.lastSent),
    checkedAt: c ? newestIso(c.checkedAt) : d.lastError ? null : newestIso(d.lastCheckedAt),
    arrivedAt: newestIso(c ? c.arrivedAt : null, st.lastReceived, ...copies),
    openSince,
  };
}

/** laneInput read on this computer. Files and memory only: no git, no request, no write. Never throws. */
export async function readLaneInput(facts = undefined) {
  try {
    const { laneContractStatus } = await import('./lane.js');
    return laneInput(await laneContractStatus(), facts === undefined ? await laneFacts() : facts);
  } catch { return laneInput(null); }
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
      const t = mine.find((x) => x.state !== 'todo') || reviewing[0] || mine[0] || null;
      const as = !t ? null : t.by === a.agent ? 'build' : 'review';
      const fact = { role, project: p.project, domain: p.domain, task: t ? { project: p.project, id: t.id, title: t.title, state: t.state, as } : null };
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
