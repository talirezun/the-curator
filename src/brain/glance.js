/**
 * src/brain/glance.js — v4.19.0 (CONTRACT-v4190 §13): HOME'S THREE ANSWERS IN
 * ONE READING, for the widget.
 *
 *   needs    what needs you          (Home's red and amber rows, its titles and details)
 *   working  who is working where    (agents with a save or a call in the last 24 hours, other people's too)
 *   heard    last heard from         (shared/arrivals.js: the connection, the computers, the people)
 *
 * NO LOGIC OF ITS OWN. The facts come from the functions Home's routes call
 * (presenceKept, the needs summary, readNeedsRows, buildOverview, planAll), and
 * the rows from the very pure functions Home draws with (homeNeeds, applySnooze,
 * leftModel, homeLevels, presenceModel, arrivals). test-glance.js feeds one
 * computer to both and compares every title and detail.
 *
 * WHAT A READING COSTS. It sends no request, writes nothing and waits for
 * nothing that runs in the background: the projects' setup check is only looked
 * at (`peek`), never started, so a need it has not found yet comes when Home is
 * next opened (`setup.known`, `setup.computing` say so). The two dear parts, the
 * Setup overview and the plan of the instruction files, are kept while nothing
 * was written (git-limit.js writeEpoch) and at most KEEP_MS; everything else is
 * read each time. A part that cannot be read adds nothing and is named in `missing`.
 */
import { getUiDetail } from './config.js';
import { writeEpoch } from './git-limit.js';
import { sharedNeedsSummary, readNeedsRows } from './needs-summary.js';
import * as HM from '../public/next/views/home/model.js';
import { leftModel } from '../public/next/views/setup/left.js';
import * as SNOOZE from '../public/next/shared/needs-snooze-rule.js';
import { arrivals } from '../public/next/shared/arrivals.js';
import { fmtAge } from '../public/next/shared/format.js';
import { waitsForYou } from '../public/next/shared/waits-for-you.js';

export const WORKING_MS = 24 * 60 * 60 * 1000;
export const NOW_MS = 10 * 60 * 1000;
/** How long the dear parts are kept while nothing was written. */
export const KEEP_MS = 10 * 60 * 1000;

const kept = new Map();   // name → { epoch, at, value }
/** TEST-ONLY: forget what was kept. */
export function __resetGlance() { kept.clear(); }
async function keep(name, now, read, mark = '') {
  const k = kept.get(name);
  if (k && k.epoch === writeEpoch() && k.mark === mark && now - k.at < KEEP_MS) return k.value;
  const epoch = writeEpoch();
  const value = await read();
  if (value) kept.set(name, { epoch, at: now, value, mark });
  return value;
}

/** The facts, each part on its own: { …, missing: [names] }. Never throws. */
export async function glanceFacts(now = Date.now()) {
  const missing = [];
  const part = async (name, read, none) => { try { const v = await read(); return v === undefined || v === null ? (missing.push(name), none) : v; } catch { missing.push(name); return none; } };
  // v4.22.0 (B2 F10): the projects' check is looked at first: the Setup overview kept from before it answered has no
  // project's line in it, so it is read again when the check's answer changes.
  let summary = { projects: [], computing: false, known: false };
  try { summary = sharedNeedsSummary().peek(); } catch { missing.push('setup'); }
  const checkedMark = (summary.projects || []).map((e) => e.domain + '/' + e.slug + ':' + e.checkedAt + ':' + (Array.isArray(e.needs) ? e.needs.length : -1)).join();
  const [presence, rows, snoozes, overview, plan, team, sync, models] = await Promise.all([
    part('working', async () => (await import('../routes/computers.js')).presenceKept(now), null),
    part('tasks', () => readNeedsRows(now), []),
    part('snoozes', async () => (await import('../routes/needs.js')).readSnoozes(now), []),
    part('setup', () => keep('overview', now, async () => (await import('../routes/setup-overview.js')).buildOverview({ peek: true }), checkedMark), null),
    part('instructions', () => keep('plan', now, async () => (await import('../routes/setup-instructions-all.js')).planAll({})), null),
    part('team', () => keep('team', now, sharedBrains), { enabled: false, connections: [] }),
    part('backup', () => keep('sync', now, async () => (await import('./sync.js')).getStatus()), null),
    // The model that builds. Ask's own pick lives in a browser: only Home there can say that one is gone.
    part('models', async () => (await import('../routes/models.js')).modelsHomeRows(), []),
  ]);
  let settled = new Set();
  try { settled = new Set((await import('./team-choices.js')).readTeamLeft()); } catch { settled = new Set(); }
  let split = false;
  try { split = getUiDetail() === 'pro'; } catch { split = false; }
  return { now, presence, rows, snoozes, overview, plan, team, sync, settled, summary, models, split, missing: [...new Set(missing)] };
}
/** What GET /api/sharedbrain/list says of the pages waiting to be sent (Home's Team row). */
async function sharedBrains() {
  const { getSharedBrainEnabled } = await import('./config.js');
  if (!getSharedBrainEnabled()) return { enabled: false, connections: [] };
  const { getSharedBrains } = await import('./sharedbrain-config.js');
  const { computePendingBreakdown } = await import('./sharedbrain.js');
  const connections = await Promise.all(getSharedBrains().map(async (c) => {
    try { const b = await computePendingBreakdown(c); return { ...c, pending_pages: b.pages, pending_retry_pages: b.retry }; } catch { return { ...c, pending_pages: null, pending_retry_pages: null }; }
  }));
  return { enabled: true, connections };
}

/** Where a press on a row goes: Home's own place for it, as plain data. */
function targetOf(it) {
  const f = it.fix || {};
  if (f.kind === 'door') return { view: 'setup', ...(f.door || f.target || {}) };
  if (f.kind === 'tasks') return { view: 'projects', tab: 'now', ...f.target };
  if (f.kind === 'pass-back') { const t = f.target && typeof f.target === 'object' ? f.target : {}; return { view: 'projects', tab: 'now', domain: t.domain, project: t.project }; }
  if (f.kind === 'asks') { const t = f.target && typeof f.target === 'object' ? f.target : {}; return { view: 'projects', tab: 'now', domain: t.domain, project: t.project, task: t.task }; }
  if (f.kind === 'page') return f.target;
  if (f.kind === 'last') return { view: 'projects', domain: f.target.domain, project: f.target.project, panel: 'last', ...(f.target.stream && f.target.machine ? { stream: f.target.stream, machine: f.target.machine, ...(f.target.at ? { at: f.target.at } : {}) } : {}) };
  if (f.kind === 'open') return { view: 'projects', ...f.target };
  if (f.kind === 'send') return { view: 'team', connection: f.target };
  if (f.kind === 'back-up-now' || f.kind === 'backup') return { view: 'sync' };
  return { view: 'home' };
}

/** Home's three levels over the facts: the one answer for the rows and for Home's number. Pure. */
function levelsOf(f) {
  // Home lists the projects by their newest save (when the agent saved, never when the file arrived).
  const entries = (f.summary.projects || []).slice().sort((a, b) => (Date.parse(b.savedAt || '') || 0) - (Date.parse(a.savedAt || '') || 0));
  const projects = entries.map((e) => HM.mergeNeedsSummary({ domain: e.domain, project: e.slug, needs: null, needRows: null, resumes: null, keptAt: null, savedAnywhere: undefined }, e));
  const hereName = f.presence && f.presence.thisComputer ? f.presence.thisComputer.name : '';
  const list = HM.homeNeeds({
    now: f.now, domains: [], team: f.team, projects, presence: f.presence, sync: f.sync, hereName, setup: f.overview, taskNeeds: f.rows.filter((r) => r.kind === 'tasks' || r.kind === 'cloud' || r.kind === 'pass' || r.kind === 'asks' || r.kind === 'stuck'), modelNeeds: f.models, split: f.split === true,
  });
  // A team's rows are final as the server wrote them (needs-summary.js teamNeedsRows); once Home draws them itself they are in the list by their key.
  for (const r of f.rows) if (r.kind !== 'tasks' && r.kind !== 'cloud' && r.kind !== 'pass' && r.kind !== 'asks' && r.kind !== 'stuck' && !list.some((x) => x.key === r.key)) list.push({ ...r, brain: 'agents', cls: r.kind, ...(r.reason ? { teamReason: r.reason } : {}) });
  return HM.homeLevels(list, leftModel(f.overview, { plan: f.plan, settled: f.settled }), { rule: SNOOZE, items: f.snoozes, now: f.now });
}
/** Home's red and amber rows over the facts, and the serious ones that were put off: they stay in the number, so they stay
 *  in this list too, which says until when; `waits`: does it light the icon's dot (shared/waits-for-you.js). Pure. */
export function needsOf(f, levels = levelsOf(f)) {
  const off = (levels.put || []).filter((it) => it.serious && it.level !== 'grey');
  return [...levels.red, ...levels.amber, ...off]
    .sort((a, b) => Number(a.calm === true) - Number(b.calm === true))
    .map((it) => ({ key: it.key, level: it.level, title: it.title, detail: it.until ? 'Not now · back ' + HM.fmtBackDay(it.until, f.now) : it.detail || '', ...(it.from ? { from: it.from } : {}), ...(it.calm === true ? { calm: true } : {}), waits: waitsForYou(it), target: targetOf(it) }));
}

/** Who works where: agents of this computer, the other computers, other people. Newest first. Pure. */
export function workingOf(f) {
  const m = f.presence ? HM.presenceModel(f.presence, { now: f.now }) : null;
  const out = [];
  const t = (x) => Date.parse(x || '') || 0;
  if (m) {
    for (const c of m.chips) {
      if (c.state === 'chat') continue;
      const raw = f.presence.here.find((h) => h.id === c.id) || {};
      const at = raw.lastUsedAt || raw.lastReadAt || null;
      out.push({ who: 'here', agent: c.label, person: null, where: m.thisComputer, here: true, state: c.state, at, project: raw.project || null, task: c.task });
    }
    m.others.forEach((o) => {
      const raw = f.presence.others.find((x) => x.key === o.key) || {};
      for (const s of o.saves) {
        const save = (raw.saves || []).find((x) => x.harnessId === s.id) || {};
        out.push({ who: 'computer', agent: s.label, person: null, where: o.name, here: false, state: 'saved', at: s.at || null, project: save.project ? { domain: save.domain, project: save.project } : null, task: s.task });
      }
    });
  }
  for (const p of (f.presence && f.presence.people) || []) {
    for (const s of p.saves) out.push({ who: 'person', agent: s.label, person: p.name, where: s.computer || null, here: false, state: 'saved', at: s.at, project: { domain: s.domain, project: s.project }, task: HM.taskLineOf(s.task), ...(s.task && s.task.from ? { from: s.task.from } : {}) });
  }
  out.sort((a, b) => t(b.at) - t(a.at));
  const rows = out.filter((r) => r.state === 'in-use-now' || f.now - t(r.at) <= WORKING_MS).map((r) => ({
    ...r, now: r.state === 'in-use-now', age: r.at ? fmtAge(r.at, f.now) : null,
    target: { view: 'projects', ...(r.project || {}), ...(r.task ? { tab: 'now', task: r.task.id } : {}) },
  }));
  // "No agent is working now · last: Codex on project docs-site, 3 hr ago"
  const last = rows.length ? null : out.find((r) => t(r.at));
  return { rows, last: last ? { agent: last.agent, person: last.person, project: last.project, at: last.at, age: fmtAge(last.at, f.now) } : null };
}

/** arrivals() over the same facts Home has. Pure. */
export function heardOf(f) {
  const p = f.presence;
  const shown = p && Array.isArray(p.people) ? p.people : [];
  return arrivals({
    lane: (p && p.lane) || null,
    computers: ((p && p.others) || []).map((o) => ({ name: o.name || null, sentAt: o.sentAt || null, backupAt: o.backupAt || null, backupKind: o.backupKind || null, ...(o.cloud ? { cloud: true } : {}) })),
    people: shown.map(({ name, asOf, confirmation }) => ({ name, asOf, confirmation })),
    now: f.now,
  });
}

/** Reported workers from presence, with links stripped (never sent to the widget/tray). Pure. */
export function workersOf(f) {
  const w = f && f.presence && f.presence.workers;
  if (!w || typeof w !== 'object') return null;
  return {
    items: (Array.isArray(w.items) ? w.items : []).map(({ link: _l, linkHost: _lh, ...rest }) => rest),
    counts: w.counts,
    emptyLabel: w.emptyLabel || 'No worker reported',
  };
}

/** THE ANSWER: GET /api/glance. Never throws. */
export async function glance(now = Date.now()) {
  const f = await glanceFacts(now);
  const guard = (fn, none) => { try { return fn(); } catch { f.missing.push(fn.name || 'part'); return none; } };
  const levels = guard(function needs() { return levelsOf(f); }, null);
  const needs = levels ? needsOf(f, levels) : [];
  const w = guard(() => workingOf(f), { rows: [], last: null });
  const heard = guard(() => heardOf(f), arrivals({ now }));
  const workers = guard(() => workersOf(f), null);
  const plans = f.presence && Array.isArray(f.presence.plans) ? f.presence.plans : null;
  const room = f.presence && f.presence.room && typeof f.presence.room === 'object' ? f.presence.room : null;
  return {
    ok: true, readAt: new Date(now).toISOString(),
    needs, badge: levels ? levels.badge : null, tone: levels ? levels.tone : null, working: w.rows, lastWorking: w.last,
    heard: heard.others, connection: heard.connection, inStep: heard.inStep,
    alone: !(f.presence && f.presence.others && f.presence.others.length) && !heard.others.length,
    setup: { known: f.summary.known === true, computing: f.summary.computing === true },
    missing: f.missing,
    ...(workers ? { workers } : {}),
    ...(plans ? { plans } : {}),
    ...(room ? { room } : {}),
  };
}
