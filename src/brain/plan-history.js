/**
 * src/brain/plan-history.js — v4.20.0: THE PLAN AT AN EARLIER TIME.
 *
 * SPEC.md is overwritten by every save, so the journal line of a Spec save
 * (`kind: "spec"`) also keeps what it changed, under `plan`
 * (docs/spec/working-state-v1.md §6):
 *
 *   plan: { of: 12, tasks: [{ id, title, state, by?, review?, pr? } | { id, gone: true }] }
 *
 * WHAT A LINE HOLDS: every task whose record differs from what this journal
 * already says. So the FIRST save after the update writes the whole plan, with
 * no special case; so does a new planner's first save in its own folder; and a
 * save an older app version made in between is caught up by the next one.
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
import { TASK_ID_RE, TASK_STATES, SPEC_MAX_TASKS, isAgent, PERSON_REF_RE } from './spec.js';

export const PLAN_LINE_MAX_BYTES = 6 * 1024;

const agentOrPerson = (v) => (typeof v === 'string' && (isAgent(v) || PERSON_REF_RE.test(v)) ? v : null);
const line = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').slice(0, max) : '');

/** A task of a parsed Spec → what the history keeps of it. */
export function planRecord(t) {
  return { id: t.id, title: line(t.title, 200), state: t.status, ...(t.by ? { by: t.by } : {}), ...(t.review ? { review: t.review } : {}), ...(t.pr ? { pr: line(t.pr, 300) } : {}) };
}
const same = (a, b) => !!a && !!b && ['title', 'state', 'by', 'review', 'pr'].every((k) => (a[k] || null) === (b[k] || null));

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
  return { of: v.of, tasks };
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
 */
export function foldPlan(lines) {
  const s = { known: new Map(), unknown: new Set(), of: null, complete: false, from: null };
  for (const e of lines) {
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
    s.complete = s.of !== null && !s.unknown.size && s.known.size === s.of;
    if (s.complete && s.from === null) s.from = e.at;
  }
  return s;
}

/** What the next Spec save writes: the tasks this journal does not say yet, the changed ones first, within the cap. */
export function planFieldFor(lines, tasks, changed = []) {
  const have = foldPlan(lines);
  const now = new Map((tasks || []).map((t) => [t.id, planRecord(t)]));
  const want = [...now.values()].filter((r) => !same(have.known.get(r.id), r));
  for (const id of [...have.known.keys(), ...have.unknown]) if (!now.has(id)) want.push({ id, gone: true });
  const first = new Set(changed);
  want.sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)));
  const out = [];
  let bytes = 0;
  for (const r of want) {
    bytes += Buffer.byteLength(JSON.stringify(r), 'utf8') + 1;
    if (bytes > PLAN_LINE_MAX_BYTES) break;
    out.push(r);
  }
  return { of: now.size, tasks: out };
}
