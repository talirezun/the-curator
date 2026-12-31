/**
 * src/brain/all-projects.js — v4.24.0: ALL PROJECTS (Agents' brain, Pro): how far each task is, who has it, who waits
 * for whom; for a project without a plan who had it last and what comes next; when each agent was last heard of.
 *
 * NO READER OF ITS OWN. The tasks are the project page's (orchestration-view.js tasksPayload), the hands are Pro's
 * Home's save history (work-history.js workFacts), the agents are Home's presence, kept for 60 s for all who ask
 * (routes/computers.js presenceKept). Only the first next step of a project's last handoff is read here, once per save.
 * No git, no request, no timer, nothing written. A part that cannot be read is named in `missing`, never left out silently.
 */
import * as ws from './working-state.js';
import { tasksPayload, namesFor } from './orchestration-view.js';
import { workFacts, CLOCK_MARGIN_MS } from './work-history.js';
import { registerIdleCache } from './idle-caches.js';
import { CLAUDE } from '../public/next/shared/agent-name.js';
import { isNotUsed } from '../public/next/shared/not-used.js';
import { firstStep } from './first-step.js';
import { mergeItem, checkStateOf } from '../public/next/shared/needs-snooze-rule.js';
export { firstStep };

/** A finished plan keeps its lines this long; then its project is a row like the others. */
export const FINISHED_MS = 14 * 24 * 60 * 60 * 1000;
/** So many hands of a project are shown, the newest last. */
export const HANDS = 3;
/** The later of two ISO times, or null: an agent that saved here is heard of, also when the log of its calls is gone. */
const newest = (a, b) => [a, b].filter((x) => Number.isFinite(Date.parse(x || ''))).sort((x, y) => Date.parse(y) - Date.parse(x))[0] || null;

const WHO_FIELDS = ['now', 'thisComputer', 'here', 'hereIdle', 'others', 'people', 'lane', 'workers', 'plans', 'room'];
function whoOf(presence) {
  if (!presence) return null;
  const out = {};
  for (const k of WHO_FIELDS) if (presence[k] !== undefined) out[k] = presence[k];
  return out;
}

const steps = new Map();   // "domain/project" → { at, next }
const touch = registerIdleCache('all-projects', { size: () => steps.size, clear: () => { steps.clear(); } });
/** TEST-ONLY */
export function __resetAllProjects() { steps.clear(); }

/**
 * Whose hands a project went through, the newest last: [{ id, name, computer, here }], at most HANDS. `saves` oldest first.
 * A save that does not name its agent, on the computer that already has the project, is no change of hands. Pure.
 */
export function handsOf(saves) {
  const out = [];
  for (const s of saves || []) {
    const last = out[out.length - 1];
    if (last && last.key === s.computer.key && (!s.agent.id || !last.id || last.id === s.agent.id)) {
      if (!last.id) last.id = s.agent.id;
      // Named by a save that says which of the two Claude rows it was, when one does.
      if (s.agent.name && (s.agent.name !== CLAUDE || !last.name)) last.name = s.agent.name;
    } else out.push({ id: s.agent.id, name: s.agent.name, computer: s.computer.name, here: s.computer.here, key: s.computer.key });
  }
  return out.slice(-HANDS).map(({ key, ...h }) => h);
}

/**
 * Old saves say only "Claude". On a computer whose newer saves say which Claude it is, they are that one: the rule of
 * shared/agent-rows.js, over all projects. → (hands) => hands. Pure.
 */
export function namedClaude(projects) {
  const known = new Map();   // computer → { at, name }
  for (const p of projects || []) for (const s of p.saves) {
    if (s.agent.id !== 'claude-code' || !s.agent.name || s.agent.name === CLAUDE) continue;
    const k = known.get(s.computer.name);
    if (!k || s.at > k.at) known.set(s.computer.name, { at: s.at, name: s.agent.name });
  }
  return (hands) => hands.map((h) => (h.name === CLAUDE && known.has(h.computer) ? { ...h, name: known.get(h.computer).name } : h));
}

/** What a line needs of the project page's answer; the goal, the decisions and the handoffs' texts stay there. Pure. */
export function planOf(domain, project, a) {
  const o = a.orchestration;
  return {
    domain, project, team: a.team ? { you: a.team.you, planner: a.team.planner ? { name: a.team.planner.name, agent: a.team.planner.agent, here: a.team.planner.here } : null } : null,
    planner: { name: o.orchestrator.name, here: o.orchestrator.here, harness: (o.agents.find((x) => x.agent === o.orchestrator.agent) || {}).harness || null },
    version: a.spec.version, saved: a.spec.saved,
    agents: o.agents.map((x) => ({ agent: x.agent, name: x.name, harness: x.harness, computer: x.computer, here: x.here, lastSaved: x.lastSaved, ...(x.names ? { names: x.names } : {}) })),
    tasks: a.tasks.map((t) => ({
      id: t.id, title: t.title, state: t.state, needsYou: t.needsYou, by: t.by, byAgent: t.byAgent, review: t.review, reviewAgent: t.reviewAgent,
      merge: t.merge, pr: t.pr, after: t.after, note: (t.asked && t.asked.text) || t.reportNote || t.note, ...(t.asked ? { asked: { by: t.asked.by, agent: t.asked.agent, name: t.asked.name } } : {}), since: t.since, source: t.source, done: t.done === true,
      reviewed: t.reviewed ? { result: t.reviewed.result, outdated: t.reviewed.outdated } : null, github: t.github ? { state: t.github.state } : null,
        // v4.26.1: opened here, and the key a Not now on the project's page or Home is kept under.
        ...(t.opened ? { opened: { at: t.opened.at } } : {}),
        ...(t.needsYou === 'merge' ? { item: mergeItem(domain, project, { id: t.id, title: t.title, clash: !!(t.github && t.github.clash === true), closed: !!(t.github && t.github.state === 'closed'), check: checkStateOf(t) }) } : {}),
      ...(a.team ? { person: t.person, offeredTo: t.offeredTo, offeredReview: t.offeredReview, reviewPerson: t.reviewPerson, declinedBy: t.declinedBy, waitsFor: t.waitsFor } : {}),
    })),
    ask: !!(a.github && a.github.ask),   // a pull request the page may ask GitHub about, when a person looks
  };
}

/** Has everything of this plan ended, and when? { over, at } Pure. */
export function planEnd(tasks) {
  const live = tasks.filter((t) => t.state !== 'canceled');
  const over = live.length > 0 && live.every((t) => t.state === 'merged' || t.state === 'done');
  if (!over) return { over: false, at: null };
  const times = live.map((t) => Date.parse(t.since || '')).filter((ms) => Number.isFinite(ms) && ms > 0);
  return { over: true, at: times.length ? Math.max(...times) : null };
}

async function nextOf(p) {
  if (!p.writtenAt || !p.newestScope || !p.newestMachine) return '';
  const key = p.domain + '/' + p.project;
  const had = steps.get(key);
  if (had && had.at === p.writtenAt) return had.next;
  const r = await ws.readHandoffAt(p.domain, { project: p.project, scope: p.newestScope, machine: p.newestMachine, at: p.writtenAt });
  const next = r && r.ok && r.kept === 'full' ? firstStep(r.text) : '';
  steps.set(key, { at: p.writtenAt, next });
  return next;
}

/** A project without a save in the days the history keeps: its newest save says who. */
async function oldHand(p) {
  if (!p.newestScope || !p.newestMachine) return [];
  const agent = `${p.newestScope}/${p.newestMachine}`;
  const n = (await namesFor([{ agent, harness: p.harness, lastSaved: p.writtenAt }])).get(agent);
  return [{ id: p.harnessId || null, name: (n && n.harnessLabel) || p.harnessLabel || '', computer: (n && n.computer) || '', here: !!(n && n.here) }];
}

/**
 * GET /api/all-projects. o = { since? } (ms): the last time the person looked; new saves are counted from it.
 *   { ok, now, plans: [planOf()], rows: [{ domain, project, at, hands, next, saves }], presence, missing: [names] }
 */
export async function allProjects(o = {}, now = Date.now()) {
  touch();
  const missing = [];
  const part = async (name, fn, empty) => { try { return await fn(); } catch { missing.push(name); return empty; } };
  const [listed, work, presence] = await Promise.all([
    part('projects', async () => (await ws.listAllProjects()).projects, []),
    part('saves', () => workFacts(now), { projects: [], working: [] }),
    part('agents', async () => (await import('../routes/computers.js')).presenceKept(now), null),
  ]);
  const saved = new Map(work.projects.map((p) => [p.domain + '/' + p.project, p]));
  const named = namedClaude(work.projects);
  const plans = [];
  const rows = [];
  for (const p of listed) {
    const key = p.domain + '/' + p.project;
    const h = saved.get(key);
    if (h && h.unread) missing.push('saves of ' + p.project);
    const saves = h ? h.saves.filter((s) => s.at <= now + CLOCK_MARGIN_MS) : [];
    const plan = await part('the plan of ' + p.project, async () => {
      if (!(await ws.readOrchestration(p.domain, p.project)).on) return null;
      const a = await tasksPayload(p.domain, p.project, { now });
      if (!a.on || !a.spec.present || !a.tasks.length) return null;
      const end = planEnd(a.tasks);
      const endAt = end.at !== null ? end.at : (Date.parse(a.spec.saved || '') || null);
      return end.over && endAt !== null && now - endAt > FINISHED_MS ? null : planOf(p.domain, p.project, a);
    }, null);
    // v4.24.1: an agent not used in this project leaves its row, except as the one that had it last: that is what happened.
    const away = Object.keys(await part('the settings of ' + p.project, () => ws.readNotUsed(p.domain, p.project), {}));
    const count = Number.isFinite(o.since) ? saves.filter((s) => s.at > o.since).length : 0;
    if (plan) { plans.push(plan); continue; }
    if (!p.writtenAt && !saves.length) continue;   // nothing was ever saved: its own page says how to begin
    rows.push({
      domain: p.domain, project: p.project, at: p.writtenAt || null, saves: count,
      hands: named(saves.length ? handsOf(away.length ? saves.filter((s, i) => i === saves.length - 1 || !isNotUsed(away, { harness: s.agent.id, name: s.agent.name })) : saves) : await part('who had ' + p.project, () => oldHand(p), [])),
      next: await part('the last handoff of ' + p.project, () => nextOf(p), ''),
    });
  }
  const known = new Set(listed.map((p) => p.domain + '/' + p.project));
  for (const k of steps.keys()) if (!known.has(k)) steps.delete(k);
  return {
    ok: true, now: new Date(now).toISOString(), plans, rows,
    working: work.working.map((w) => ({ domain: w.domain, project: w.project, agents: w.agents.map((a) => a.id) })),
    presence: presence && {
      name: presence.thisComputer.name,
      here: presence.here.concat(presence.hereIdle).map((x) => ({ id: x.id, label: x.label, state: x.state, at: newest(x.lastUsedAt, x.lastSavedAt) })),
      others: presence.others.map((c) => ({
        name: c.name, asOf: c.asOf, backupAt: c.backupAt, open: c.open.map((x) => ({ id: x.harnessId, label: x.label })),
        saves: c.saves.map((s) => ({ id: s.harnessId, label: s.label, at: s.at })),
      })),
      people: (presence.people || []).map((x) => ({ name: x.name, asOf: x.asOf, saves: x.saves.map((s) => ({ id: s.harnessId, label: s.label, computer: s.computer, at: s.at })) })),
    },
    who: whoOf(presence),
    missing,
  };
}
