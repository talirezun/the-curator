/**
 * src/brain/plan-history.js — v4.20.0: THE PLAN AT AN EARLIER TIME.
 *
 * SPEC.md is overwritten by every save, so the journal line of a Spec save
 * (`kind: "spec"`) also keeps what it changed, under `plan`
 * (docs/spec/working-state-v1.md §6):
 *
 *   plan: { of: 12, tasks: [{ id, title, state, by?, review?, pr? } | { id, gone: true }], goal?, goalCut? }
 *
 * WHAT A LINE HOLDS: every task the save changed, and every other whose record
 * differs from what this journal already says. So the FIRST save after the update writes the whole plan, with
 * no special case; so does a new planner's first save in its own folder; and a
 * save an older app version made in between is caught up by the next one.
 *
 * THE GOAL goes the same way: written when it differs from what this journal
 * already says, as the page shows it and bounded (keptGoal). The tasks go first.
 * A new goal that has no room is written as `goal: null`: not known from there on,
 * never the older one, until a later save writes it. No `goal` key: unchanged.
 *
 * WHY IT IS CAPPED at PLAN_LINE_MAX_BYTES: a listing reads the last 16 KB of a
 * journal to find the newest HANDOFF (INDEX_JOURNAL_TAIL_BYTES, also in every
 * app version already installed). One 30 KB line would push that handoff out
 * of sight there. What does not fit is written by the next saves, and until
 * then the reader says that the plan of that moment is not complete.
 *
 * PURE: no I/O, no clock, nothing on stdout (reachable from mcp/). Every value
 * read back is another computer's file: validated and bounded here.
 */
import { keptGoal, GOAL_KEPT_CHARS } from '../public/next/shared/format.js';
import { TASK_ID_RE, TASK_STATES, SPEC_MAX_TASKS, isAgent, PERSON_REF_RE } from './spec.js';

export const PLAN_LINE_MAX_BYTES = 6 * 1024;

const agentOrPerson = (v) => (typeof v === 'string' && (isAgent(v) || PERSON_REF_RE.test(v)) ? v : null);
const line = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').slice(0, max) : '');

/** A task of a parsed Spec → what the history keeps of it. */
export function planRecord(t) {
  return { id: t.id, title: line(t.title, 200), state: t.status, ...(t.by ? { by: t.by } : {}), ...(t.review ? { review: t.review } : {}), ...(t.pr ? { pr: line(t.pr, 300) } : {}) };
}
const FIELDS = ['title', 'state', 'by', 'review', 'pr'];
const same = (a, b) => !!a && !!b && FIELDS.every((k) => (a[k] || null) === (b[k] || null));

/** A journal line's `plan`, validated; null when it has none. */
export function readPlanField(v) {
  if (!v || typeof v !== 'object' || !Array.isArray(v.tasks) || !Number.isInteger(v.of) || v.of < 0 || v.of > SPEC_MAX_TASKS) return null;
  const tasks = [];
  for (const r of v.tasks.slice(0, SPEC_MAX_TASKS * 2)) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !TASK_ID_RE.test(r.id) || r.id.length > 12) continue;
    if (r.gone === true) { tasks.push({ id: r.id, gone: true }); continue; }
    if (!TASK_STATES.includes(r.state)) continue;
    const by = agentOrPerson(r.by); const review = agentOrPerson(r.review); const pr = line(r.pr, 300);
    tasks.push({ id: r.id, title: line(r.title, 200), state: r.state, ...(by ? { by } : {}), ...(review ? { review } : {}), ...(pr ? { pr } : {}) });
  }
  const goal = v.goal === null ? { goal: null } : typeof v.goal === 'string' ? { goal: line(v.goal, GOAL_KEPT_CHARS), ...(v.goalCut === true ? { goalCut: true } : {}) } : {};
  return { of: v.of, tasks, ...goal };
}

/** The Spec lines of one journal's records, oldest first. */
export function planLines(records) {
  return (Array.isArray(records) ? records : [])
    .filter((e) => e && e.kind === 'spec' && Number.isInteger(e.version) && Number.isFinite(Date.parse(e.at)))
    .map((e) => ({
      at: Date.parse(e.at), version: e.version, plan: readPlanField(e.plan),
      changed: (Array.isArray(e.changed) ? e.changed : []).filter((id) => typeof id === 'string' && TASK_ID_RE.test(id) && id.length <= 12).slice(0, SPEC_MAX_TASKS),
    }))
    .sort((a, b) => a.version - b.version || a.at - b.at);
}

/**
 * The plan after these lines (ONE journal's, in order).
 *   known    Map id → record + `since` (ms its state was first saved; null when older than the history)
 *   unknown  ids a line changed without saying how
 *   of       how many tasks the plan had; null when no line says
 *   complete every task of that moment is known
 *   from     ms of the first line after which it was complete, or null
 *   goal     { text, cut } as that plan had it, or null: not known
 */
export function foldPlan(lines) {
  const s = emptyPlan();
  for (const e of lines) foldLine(s, e);
  return s;
}
const emptyPlan = () => ({ known: new Map(), unknown: new Set(), of: null, complete: false, from: null, goal: null });
function foldLine(s, e) {
  const said = new Set(((e.plan && e.plan.tasks) || []).map((r) => r.id));
  for (const id of e.changed) if (!said.has(id)) { s.known.delete(id); s.unknown.add(id); }
  for (const r of (e.plan && e.plan.tasks) || []) {
    const prev = s.known.get(r.id);
    s.unknown.delete(r.id);
    if (r.gone) { s.known.delete(r.id); continue; }
    // A state's first time is known when the state before it is, or when the task is new in a plan known whole.
    const since = prev ? (prev.state === r.state ? prev.since : e.at) : (s.complete || e.version === 1) ? e.at : null;
    s.known.set(r.id, { ...r, since });
  }
  if (e.plan) s.of = e.plan.of;
  // A line of an older version does not say whether the goal changed.
  if (!e.plan || e.plan.goal === null) s.goal = null; else if (e.plan.goal !== undefined) s.goal = { text: e.plan.goal, cut: e.plan.goalCut === true };
  s.complete = s.of !== null && !s.unknown.size && s.known.size === s.of;
  if (s.complete && s.from === null) s.from = e.at;
}

/**
 * WHAT EACH PLAN SAVE CHANGED, for the way of a task. `lines`: planLines() of ALL of a project's
 * journals together (who plans may have changed). Told only between two versions that follow each
 * other, and only against a record that is known; two saves with one version (two computers) tell
 * nothing, and neither does the save after them. → Map line → Map id → change:
 *   { new: true, state, by?, review?, pr? }       the task's first plan
 *   { title?: true, state?, by?, review?, pr? }   the new value of what changed; null: taken out
 */
export function planChanges(lines) {
  const out = new Map();
  const all = [...lines].sort((a, b) => a.version - b.version || a.at - b.at);
  let s = emptyPlan();
  all.forEach((e, i) => {
    const prev = all[i - 1]; const twin = (x) => !!x && x.version === e.version;
    if (twin(prev) || twin(all[i + 1])) { s = emptyPlan(); return; }
    if (prev && (e.version !== prev.version + 1 || e.at < prev.at)) s = emptyPlan();
    const told = new Map();
    for (const r of (e.plan && e.plan.tasks) || []) {
      if (r.gone || !(e.changed.includes(r.id) || e.version === 1)) continue;   // else it is only caught up here: it changed earlier
      const old = s.known.get(r.id);
      if (old) {
        const c = {};
        for (const k of FIELDS) if ((old[k] || null) !== (r[k] || null)) c[k] = k === 'title' ? true : r[k] || null;
        if (Object.keys(c).length) told.set(r.id, c);
      } else if (e.version === 1 || s.complete) told.set(r.id, { new: true, state: r.state, ...(r.by ? { by: r.by } : {}), ...(r.review ? { review: r.review } : {}), ...(r.pr ? { pr: r.pr } : {}) });
    }
    if (told.size) out.set(e, told);
    foldLine(s, e);
  });
  return out;
}

/** What the next Spec save writes: the tasks this journal does not say yet, the changed ones first, then the goal (as the Spec has it), within the cap. */
export function planFieldFor(lines, tasks, changed = [], goalText) {
  const have = foldPlan(lines);
  const now = new Map((tasks || []).map((t) => [t.id, planRecord(t)]));
  const first = new Set(changed);
  // A changed task is always written, also when only its note changed: a reader takes a changed id without a record as not known.
  const want = [...now.values()].filter((r) => first.has(r.id) || !same(have.known.get(r.id), r));
  for (const id of [...have.known.keys(), ...have.unknown]) if (!now.has(id)) want.push({ id, gone: true });
  want.sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)));
  const out = [];
  let bytes = 0;
  for (const r of want) {
    const n = Buffer.byteLength(JSON.stringify(r), 'utf8') + 1;
    if (bytes + n > PLAN_LINE_MAX_BYTES) break;
    bytes += n;
    out.push(r);
  }
  const field = { of: now.size, tasks: out };
  if (goalText === undefined) return field;
  const g = keptGoal(goalText);
  if (have.goal && have.goal.text === g.goal && have.goal.cut === g.cut) return field;
  const add = { goal: g.goal, ...(g.cut ? { goalCut: true } : {}) };
  return { ...field, ...(bytes + Buffer.byteLength(JSON.stringify(add), 'utf8') <= PLAN_LINE_MAX_BYTES ? add : { goal: null }) };
}
