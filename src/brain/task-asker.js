/**
 * src/brain/task-asker.js — v4.24.0: WHO ASKS in a blocked task, once for every screen (Home, All projects, the project).
 *
 * The agent whose own report set the task to Blocked asks, with the words of that report; also when the planning agent has
 * written the block into the plan since (the plan's note then says it). Only a task that no report of its agent ever
 * blocked is a question of the planning agent itself. Another agent's report never moves a task, so it never asks. PURE.
 */
const str = (v) => (typeof v === 'string' ? v : '');
/** `reports` and `orchestrator` as readTaskBoard() has them. → null, or { by: 'agent'|'planner', agent, text } */
export function askedOf(t, reports, orchestrator) {
  if (!t || t.state !== 'blocked') return null;
  let own = null;
  for (const r of Array.isArray(reports) ? reports : []) {
    if (!r || !t.by || r.agent !== t.by || !Array.isArray(r.tasks) || (own && own.at >= r.at)) continue;
    const rec = r.tasks.find((x) => x && x.id === t.id);
    if (rec) own = { at: r.at, state: rec.state, note: rec.note };
  }
  if (t.source === 'report') return { by: 'agent', agent: t.by || null, text: str(t.reportNote) };
  if (own && own.state === 'blocked') return { by: 'agent', agent: t.by, text: str(t.note) || str(own.note) };
  return { by: 'planner', agent: orchestrator || null, text: str(t.note) };
}
