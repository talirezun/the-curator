// shared/agent-rows.js: ONE ROW PER REAL AGENT AND COMPUTER (v4.24.0, stage 1).
//
// On disk an agent is `<save name>/<machine>`, and one agent leaves a new save name behind with every
// session that chose its own ("session-2026-11-27-pro-ux"). A project of some months holds dozens, so a
// list drawn from the store shows "Claude · MacBook Pro" thirty times. Every list a PERSON reads (Setup's
// Orchestrate, Who builds what, who is working where, the rows of a time line) takes its rows from here.
//
// THE RULE
//   · one row = one agent harness as it is named (shared/agent-name.js) on one computer;
//   · a Claude save that does not say which of the two Claude rows it came from ("Claude") joins the Claude
//     of that computer that is known, the one that saved last when both are; alone it stays "Claude";
//   · the row is its newest save: its time, its presence, its lab;
//   · `names` keeps every `<save name>/<machine>` of the row, newest first. Nothing on disk is renamed,
//     and a task, a plan or a tick under an old name is found with rowOfAgent().
//
// PURE, no DOM: the server reads this file too.

import { CLAUDE, CLAUDE_APP, CLAUDE_TERMINAL } from './agent-name.js';
import { isCloudMachine } from './machine-name.js';

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const at = (a) => Date.parse((a && a.lastSaved) || '') || 0;
const half = (name, i) => str(str(name).split(' · ')[i]);
const labelOf = (a) => str(a.harnessLabel) || half(a.name, 0) || str(a.harness) || str(a.agent).split('/')[0];
const computerOf = (a) => str(a.computer) || str(a.name).split(' · ').slice(1).join(' · ') || str(a.agent).split('/')[1] || '';
const KNOWN_CLAUDE = [CLAUDE_APP, CLAUDE_TERMINAL].map((x) => x.toLowerCase());

/** Every `<save name>/<machine>` a row stands for; an agent that is no row yet stands for itself. */
export const namesOf = (a) => (a && Array.isArray(a.names) && a.names.length ? a.names : a && a.agent ? [a.agent] : []);

/** Does this agent have any save name on a computer (not in the cloud)? Pure. */
export const onComputer = (a) => namesOf(a).some((n) => !isCloudMachine(str(n).split('/')[1]));

/** Can this project be orchestrated? At least 2 agents in use and at least one on a computer. Pure. */
export const canOrchestrate = (agents) => Array.isArray(agents) && agents.length >= 2 && agents.some(onComputer);

/** The row that `<save name>/<machine>` belongs to, or null. */
export function rowOfAgent(rows, agent) {
  return (agent && (rows || []).find((r) => r && namesOf(r).includes(agent))) || null;
}

/**
 * @param {Array<{agent, name, harness?, harnessLabel?, computer?, here?, lastSaved?, role?}>} agents
 *   agents already NAMED (orchestration-view.js namesFor, or the Tasks answer); rows given again stay as they are.
 * @param {{ orchestrator?: string|null, excluded?: string[] }} [orch] who plans and who is left out, by store name.
 * @returns the newest agent of each row with { agent, names, lastSaved, role? }, in the order first met.
 *   `agent` is the one to write to disk: who plans when that is in the row, else its newest name that gets tasks.
 *   `role`: 'orchestrator' when one of its names plans, 'excluded' only when EVERY name is left out, else 'worker'.
 */
export function agentRows(agents, orch = null) {
  const list = (agents || []).filter((a) => a && str(a.agent));
  if (!orch && list.length && list.every((a) => Array.isArray(a.names))) return list;   // rows already: who plans keeps its stored name
  const claudeOn = new Map();   // computer → its known Claude that saved last
  for (const a of list) {
    const l = labelOf(a).toLowerCase(); const pc = computerOf(a);
    if (KNOWN_CLAUDE.includes(l) && (!claudeOn.has(pc) || at(a) > claudeOn.get(pc).at)) claudeOn.set(pc, { label: l, at: at(a) });
  }
  const groups = new Map();
  for (const a of list) {
    const pc = computerOf(a); let label = labelOf(a).toLowerCase();
    if (label === CLAUDE.toLowerCase() && claudeOn.has(pc)) label = claudeOn.get(pc).label;
    const key = label + '\n' + pc;
    if (!groups.has(key)) groups.set(key, { label, list: [] });
    groups.get(key).list.push(a);
  }
  const plans = orch ? orch.orchestrator || null : null;
  const out = new Set((orch && orch.excluded) || []);
  return [...groups.values()].map((g) => {
    const saved = g.list.slice().sort((a, b) => at(b) - at(a));
    const names = [...new Set(saved.flatMap(namesOf))];
    // Named by a save that says which one it is, timed by the newest.
    const said = saved.find((a) => labelOf(a).toLowerCase() === g.label) || saved[0];
    const agent = plans && names.includes(plans) ? plans : names.find((n) => !out.has(n)) || names[0];
    const role = !orch ? {} : { role: agent === plans ? 'orchestrator' : names.every((n) => out.has(n)) ? 'excluded' : 'worker' };
    return { ...saved[0], name: said.name, ...(said.harnessLabel ? { harnessLabel: said.harnessLabel } : {}), harness: said.harness, ...role, agent, names };
  });
}
