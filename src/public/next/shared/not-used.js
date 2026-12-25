// shared/not-used.js — "NOT USED IN THIS PROJECT" (v4.24.1, owner 2026-12-24): the one rule.
//
// A person says of an agent harness that this project does not use it, on all their computers. It leaves the project's
// pictures, lists and needs; its handoffs and save names stay. Kept in project.json (`notUsedHarnesses`), never a reason
// to refuse an agent anything. PURE, no DOM: the server and the store read this file too.
//
// NEVER HIDDEN, whatever is kept: who plans, and an agent with an open task (to build, to check, blocked, asking). When
// the task is over it leaves by itself.

import { CLAUDE, CLAUDE_APP, CLAUDE_TERMINAL } from './agent-name.js';

export const HARNESS_ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const NOT_USED_MAX = 40;
/** Two computers' clocks differ a little: only a save this much later than the press is a new one. */
export const CLOCK_MS = 5 * 60 * 1000;

/** What project.json holds, or {}: { "<harness id>": { since } }. Whatever is not of that shape is left out. */
export function cleanNotUsed(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw)) {
    if (Object.keys(out).length >= NOT_USED_MAX) break;
    if (HARNESS_ID_RE.test(id) && v && typeof v.since === 'string' && Number.isFinite(Date.parse(v.since))) out[id] = { since: v.since };
  }
  return out;
}

const BOTH = Object.freeze(['claude-desktop', 'claude-code']);
/**
 * Which harness a row or a save is: { harness, harnessLabel?, name? } → its ids. A save that only says "Claude" may be
 * either of the two Claude rows, so it is both: it leaves only when both are not used (never on a guess).
 */
export function idsOfRow(r) {
  if (!r) return [];
  const label = String(r.harnessLabel || r.name || '').split(' · ')[0].trim();
  if (label === CLAUDE_APP) return ['claude-desktop'];
  if (label === CLAUDE_TERMINAL) return ['claude-code'];
  if (r.harness === 'claude-code' || label === CLAUDE) return [...BOTH];
  return typeof r.harness === 'string' && r.harness ? [r.harness] : [];
}
/** `ids` = the harnesses not used now (a Set or a list). */
export function isNotUsed(ids, row) {
  const set = ids instanceof Set ? ids : new Set(ids || []);
  if (!set.size) return false;
  const own = idsOfRow(row);
  return own.length > 0 && own.every((id) => set.has(id));
}

const OVER = new Set(['merged', 'canceled', 'done']);
/**
 * Who cannot be put away: Map id → { plans, tasks: ['T-004'] }.
 *   orch   { on, orchestrator }, tasks = the board's ({ id, state, by, review }), rowOf(agent) → its row (idsOfRow)
 */
export function neededNow({ orch, tasks, rowOf }) {
  const out = new Map();
  if (!orch || orch.on !== true) return out;
  const add = (agent, fn) => { for (const id of agent ? idsOfRow(rowOf(agent)) : []) { if (!out.has(id)) out.set(id, { plans: false, tasks: [] }); fn(out.get(id)); } };
  add(orch.orchestrator, (x) => { x.plans = true; });
  for (const t of Array.isArray(tasks) ? tasks : []) {
    if (!t || OVER.has(t.state)) continue;
    for (const agent of [t.by, t.review]) add(agent, (x) => { if (!x.tasks.includes(t.id)) x.tasks.push(t.id); });
  }
  return out;
}
/** The harnesses that leave the screens now. */
export function notUsedNow(stored, needed) {
  return new Set(Object.keys(stored || {}).filter((id) => !(needed && needed.has(id))));
}
/** The newest save of `id` after it was put away, as ISO, or null. rows: [{ harness, name, lastSaved }]. */
export function savedSince(id, since, rows) {
  const from = Date.parse(since) + CLOCK_MS;
  let best = null;
  for (const r of rows || []) {
    const own = idsOfRow(r);
    const at = Date.parse((r && r.lastSaved) || '');
    if (own.length === 1 && own[0] === id && at > from && !(best >= at)) best = at;
  }
  return best === null ? null : new Date(best).toISOString();
}

// ── The words ─────────────────────────────────────────────────────────────
export const NOT_USED_WORDS = Object.freeze({
  press: 'Not used in this project',
  lead: 'Not used in this project:',
  back: 'Use it again',
  // The project by name: the message may still stand when another project is open.
  done: (name, project) => name + ' is not used in the project ' + project + ' now',
  doneLines: Object.freeze(['Its handoffs stay under All handoffs. On your other computers after their next backup.']),
  again: (name, project) => name + ' is used in the project ' + project + ' again',
  againLines: Object.freeze(['On your other computers after their next backup.']),
  savedAgain: (name, age) => name + ' saved in this project ' + age,
  all: 'No agent of this project is shown: each is set to “Not used in this project”.',
  none: 'None used',
  plans: (name) => name + ' plans the tasks of this project.',
  plansLine: 'Let another agent plan first.',
  tasks: (name, ids) => name + (ids.length === 1 ? ' has an open task: ' + ids[0] + '.' : ' has open tasks: ' + ids.slice(0, 5).join(', ') + (ids.length > 5 ? ' and ' + (ids.length - 5) + ' more' : '') + '.'),
  tasksLine: 'Give the work to another agent first.',
  door: 'Open Orchestrate',
  failed: 'That could not be saved just now. Nothing was changed.',
});
