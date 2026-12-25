/**
 * src/brain/not-used.js — v4.24.1: "Not used in this project" on the server: which agent harnesses of a project leave
 * the screens now, and the one press that changes it. The rule and the words are shared/not-used.js, the record is
 * project.json `notUsedHarnesses` (working-state.js readNotUsed, setNotUsed). For the app's screens only; nothing here
 * refuses an agent anything. A project without the record costs one small read.
 */
import * as ws from './working-state.js';
import { namesFor } from './orchestration-view.js';
import { rowName } from '../public/next/shared/agent-name.js';
import { neededNow, notUsedNow, savedSince } from '../public/next/shared/not-used.js';

async function look(domain, project) {
  const tb = await ws.readTaskBoard(domain, project);
  const tasks = tb.board ? tb.board.tasks : [];
  const seen = new Set(tb.agents.map((a) => a.agent));
  // An agent the plan names before its first save is known by its save name alone.
  const named = [...new Set([tb.orch.orchestrator, ...tasks.flatMap((t) => [t.by, t.review])])].filter((a) => typeof a === 'string' && a && !/^u\d/.test(a) && !seen.has(a));
  const all = tb.agents.concat(named.map((agent) => ({ agent })));
  const names = await namesFor(all);
  const rows = all.map((a) => ({ ...(names.get(a.agent) || {}), agent: a.agent, lastSaved: a.lastSaved || null }));
  return { rows, needed: neededNow({ orch: tb.orch, tasks, rowOf: (agent) => rows.find((r) => r.agent === agent) }) };
}

/**
 * { hidden: Set of harness ids, kept: [ids that are set but needed now], line: [{ id, name, savedAt }] }
 * `savedAt`: its newest save after it was put away, or null. Never throws; what cannot be read hides nobody.
 */
export async function notUsedIn(domain, project) {
  const none = { hidden: new Set(), kept: [], line: [] };
  try {
    const stored = await ws.readNotUsed(domain, project);
    if (!Object.keys(stored).length) return none;
    const { rows, needed } = await look(domain, project);
    const hidden = notUsedNow(stored, needed);
    return { hidden, kept: Object.keys(stored).filter((id) => !hidden.has(id)),
      line: [...hidden].map((id) => ({ id, name: rowName(id), savedAt: savedSince(id, stored[id].since, rows) })).sort((a, b) => a.name.localeCompare(b.name)) };
  } catch { return none; }
}

/** THE PRESS. Refuses (`plans`, `has-task` with the tasks) while the agent is needed; bringing one back is never refused. */
export async function setAgentNotUsed(domain, project, harness, notUsed) {
  if (notUsed === true) {
    const { needed } = await look(domain, project);
    const n = needed.get(harness);
    if (n) return { ok: false, reason: n.plans ? 'plans' : 'has-task', tasks: n.tasks, message: n.plans ? 'This agent plans the tasks of this project.' : 'This agent has an open task in this project.' };
  }
  return ws.setNotUsed(domain, project, harness, notUsed);
}
