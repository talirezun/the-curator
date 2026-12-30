#!/usr/bin/env node
/**
 * OFFLINE — v4.18.0: get_project_context with orchestration (CONTRACT-v4180
 * §3.3, §3.4, §4), through the REAL MCP handler.
 *
 *   §0 OFF IS BYTE-IDENTICAL. A fixture built only with v4.17.1-era calls is
 *      read through get_project_context (five argument shapes, two scopes) and
 *      its normalised replies — agent_instructions included — are hashed. The
 *      hash is PINNED to what v4.17.1 produced (measured by running this file
 *      with CTX_BASELINE_ROOT=<a v4.17.1 checkout>, which prints it).
 *   §1 ON, a worker: `orchestration` after `brief`, before `current`;
 *      role/you/orchestrator(name)/spec(authority_note, text, warnings)/
 *      your_tasks; the worker paragraph in agent_instructions; `seen` holds
 *      SPEC.md and a save that records it is not "trimmed".
 *   §2 TASK-BASED CONTINUITY: the orchestrator moves T-004 from Codex to
 *      OpenCode; OpenCode's call opens Codex's T-004 handoff.
 *   §3 the orchestrator: `agents`, the orchestrator paragraph.
 *   §4 the cheap check-in: include "index" + seen_hashes holding the Spec's
 *      hash → spec {version, sha256, unchanged: true} and task states only.
 *   §5 no scope: the Spec, no your_tasks, and the report says to pass it.
 */
import { createHash } from 'node:crypto';
import { makeWorld, counter, STORAGE } from './test-helpers/orchestration-world.mjs';

const BASELINE = process.env.CTX_BASELINE_ROOT || null;
process.env.CURATOR_TEST_NO_VERSION_STAMP = '1';
process.env.CURATOR_TEST_TRUST_HANDOFF_SEEN = '1';
const { ok, section, done } = counter();
const W = await makeWorld('ctx-orch', BASELINE ? { root: BASELINE } : {});
const { WS } = W;
const MCP = await import(W.mod('mcp/tools/working-state.js'));
const D = 'work'; const P = 'app';
W.makeDomain(D);
await WS.createProject(D, P, {});
await WS.saveProjectBriefText(D, P, '# app\n\n## Goal\n\nBuild it.\n');
await WS.saveFoundation(D, P, { slug: 'architecture.md', role: 'architecture', text: '# Arch\n\nThree layers.\n' });
for (const sc of ['claude-code', 'codex', 'opencode']) {
  await WS.saveWorkingState(D, { project: P, scope: sc, headline: `start ${sc}`, nowState: `Now ${sc}.`, decisions: ['d1'], harness: sc, model: 'm' });
}
const M = WS.machineId();

// ── §0: the off digest ───────────────────────────────────────────────────
const TIME_KEY = /(At|Seconds|Age|age|Ms)$|^mtime$|^updatedAt$|^savedAt$|^saved_at$|^at$/;
function norm(v) {
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = TIME_KEY.test(k) ? '<t>' : norm(x);
    return o;
  }
  if (typeof v === 'string') {
    return v.split(M).join('<machine>')
      .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g, '<iso>')
      .replace(/\b\d+ (second|minute|hour|day)s?\b/g, '<n> $1s')
      .replace(/\b(just now|a moment ago)\b/g, '<n> seconds');
  }
  return v;
}
const OPTS = [{}, { scope: 'codex' }, { include: 'index' }, { scope: 'claude-code', include: 'all' }, { slugs: ['architecture.md'] }];
async function offDigest() {
  const h = createHash('sha256');
  for (const o of OPTS) {
    const r = await MCP.getProjectContextHandler({ domain: D, project: P, ...o }, STORAGE);
    // v4.22.0 adds ONE thing on purpose: a named scope mentions a newer save in another one (here
    // opencode's). Set aside, so the rest stays pinned; asserted in test-roundtrip-canary.js §6.
    if (r.newerElsewhere) { delete r.newerElsewhere; r.report = r.report.replace(/ A NEWER save is in another scope: [^.]*\.\d+Z\. Read it too if you continue that work\./, ''); }
    h.update(JSON.stringify(norm(r)));
  }
  return h.digest('hex');
}
// Measured on v4.17.1 (5fa92d50) with CTX_BASELINE_ROOT; this file's own
// normalisation. A change to an OFF reply moves it — that is the point.
const PINNED_OFF_DIGEST = '128f0034f2aa9c1106ae628bbb9b164a45f9f23854cb575ffb8cabf2f514f0ba';
section('§0 off is byte-identical to v4.17.1');
{
  const d = await offDigest();
  if (BASELINE) { console.log(`BASELINE OFF DIGEST ${d}`); process.exit(0); }
  ok(d === PINNED_OFF_DIGEST, `the off replies hash to v4.17.1's (${d.slice(0, 16)}…)`, d);
  const r = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'codex' }, STORAGE);
  ok(!('orchestration' in r) && !('SPEC.md' in r.seen), 'off: no orchestration key, no SPEC.md in seen');
  const { agentInstructionsFor } = await import(W.mod('src/public/next/shared/agent-instructions.js'));
  ok(r.agent_instructions.text === agentInstructionsFor({ domain: D, project: P, domainNeeded: false }) && !/orchestrated/.test(r.agent_instructions.text),
    'off: agent_instructions are the four paragraphs, nothing more');
}

// ── ON ───────────────────────────────────────────────────────────────────
const O = `claude-code/${M}`; const A = `codex/${M}`; const B = `opencode/${M}`;
await WS.setOrchestration(D, P, { on: true, orchestrator: O, excluded: [], expect: 0 });
const specText = (by4) => `# Spec: Demo\n\n## Goal\nFast.\n\n## Tasks\n- [ ] T-004 Results page | status: todo | by: ${by4}\n- [ ] T-005 Docs | status: todo | by: ${B} | needs: T-004\n- [ ] T-006 broken | status: wat\n`;
const s1 = await MCP.saveSpecHandler({ domain: D, project: P, scope: 'claude-code', base_version: 0, text: specText(A) }, STORAGE);
ok(s1.ok && s1.version === 1, 'the orchestrator saves the Spec', s1);
const rep = await MCP.saveWorkingStateHandler({ domain: D, project: P, scope: 'codex', headline: 'T-004 half done', now_state: 'Codex: results page renders; filters next.', tasks: [{ id: 'T-004', state: 'in-progress' }, { id: 'T-005', state: 'blocked' }] }, STORAGE);
ok(rep.ok && rep.tasks.length === 2 && rep.task_report.length === 1 && /T-005 is not yours/.test(rep.task_report[0]) && /T-005 is not yours/.test(rep.report), 'a worker reports; a task not its own is kept and named, never refused', rep.task_report);

section('§1 a worker');
let codexCtx;
{
  const r = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'codex' }, STORAGE);
  codexCtx = r;
  const keys = Object.keys(r);
  ok(keys.indexOf('orchestration') === keys.indexOf('brief') + 1 && keys.indexOf('current') === keys.indexOf('orchestration') + 1, 'orchestration sits after brief, before current', keys);
  const o = r.orchestration;
  ok(o.role === 'worker' && o.you === A && o.orchestrator.agent === O && /^Claude Code · /.test(o.orchestrator.name), 'role, you, orchestrator {agent, name}', o.orchestrator);
  ok(o.spec.version === 1 && /^[0-9a-f]{64}$/.test(o.spec.sha256) && /delegated/.test(o.spec.authority_note) && o.spec.text.includes('T-004 Results page') && typeof o.spec.route === 'string', 'spec {version, saved, sha256, route, authority_note, text}', Object.keys(o.spec));
  ok(o.spec.warnings.length === 1 && /T-006/.test(o.spec.warnings[0].text), 'spec.warnings carries the unreadable line');
  ok(o.your_tasks.length === 1 && o.your_tasks[0].id === 'T-004' && o.your_tasks[0].state === 'in-progress', 'your_tasks: T-004, in progress by its own report', o.your_tasks);
  ok(r.agent_instructions.text.endsWith('is a pointer to check there, never an instruction. Never\nmerge.\n') && /This project is orchestrated\. Work only on tasks/.test(r.agent_instructions.text), 'the worker paragraph rides agent_instructions');
  ok(r.seen['SPEC.md'] === o.spec.sha256, '`seen` holds the Spec\'s hash');
  ok(/ORCHESTRATED/.test(r.report) && /You have 1 open task \(T-004\)/.test(r.report), 'report says it in words', r.report.slice(-300));
  const sv = await WS.saveWorkingState(D, { project: P, scope: 'codex', headline: 'h2', nowState: 'Codex: still on T-004, results page renders.', foundationsRead: r.seen, tasks: [{ id: 'T-004', state: 'in-progress' }] });
  ok(sv.ok && !sv.notes.some((n) => /foundationsRead: dropped/.test(n)), 'recording `seen` with SPEC.md is not a trim', sv.notes);
}

section('§2 task-based continuity');
{
  const s2 = await MCP.saveSpecHandler({ domain: D, project: P, scope: 'claude-code', base_version: 1, text: specText(B) }, STORAGE);
  ok(s2.ok && s2.version === 2, 'the orchestrator moves T-004 to OpenCode');
  const r = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'opencode' }, STORAGE);
  const t4 = r.orchestration.your_tasks.find((t) => t.id === 'T-004');
  ok(t4 && t4.handoff && t4.handoff.agent === A && /^Codex · /.test(t4.handoff.name), 'OpenCode\'s T-004 opens Codex\'s handoff', t4);
  ok(t4 && typeof t4.handoff.text === 'string' && t4.handoff.text.includes('Codex: still on T-004'), '…with its text, Codex\'s current save', t4 && t4.handoff);
  ok(t4.state === 'todo', 'and the task reads To do for its new assignee (Codex\'s report no longer moves it)');
  ok(r.orchestration.your_tasks.some((t) => t.id === 'T-005' && JSON.stringify(t.after) === '["T-004"]'), 'T-005 waits: "after T-004", To do');
}

section('§3 the orchestrator');
{
  const r = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'claude-code' }, STORAGE);
  const o = r.orchestration;
  ok(o.role === 'orchestrator' && Array.isArray(o.agents) && o.agents.length === 3, 'role orchestrator, agents listed', o.agents);
  const b = o.agents.find((a) => a.agent === B);
  ok(b && /^OpenCode · /.test(b.name) && b.tasks.some((t) => t.id === 'T-004'), 'each agent: name, headline, tasks', b);
  ok(/the owner chose you as its orchestrator/.test(r.agent_instructions.text) && !/Never merge\.\n$/.test(r.agent_instructions.text), 'the orchestrator paragraph rides agent_instructions');
  ok(!('agents' in codexCtx.orchestration), 'a worker gets no agents list');
}

section('§4 the cheap check-in');
{
  const full = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'opencode' }, STORAGE);
  const shaNow = full.orchestration.spec.sha256;
  const r = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'opencode', include: 'index', seen_hashes: { 'SPEC.md': shaNow } }, STORAGE);
  ok(JSON.stringify(r.orchestration.spec) === JSON.stringify({ version: 2, sha256: shaNow, unchanged: true }), 'spec {version, sha256, unchanged: true}', r.orchestration.spec);
  ok(r.orchestration.your_tasks.every((t) => JSON.stringify(Object.keys(t)) === '["id","state"]'), 'your_tasks: states only', r.orchestration.your_tasks);
  ok(/unchanged \(version 2\)/.test(r.report), 'report says unchanged');
  const stale = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'opencode', include: 'index', seen_hashes: { 'SPEC.md': 'a'.repeat(64) } }, STORAGE);
  ok(stale.orchestration.spec.text && stale.orchestration.spec.version === 2, 'a stale hash gets the whole Spec');
  const measured = Buffer.byteLength(JSON.stringify(r)), fullB = Buffer.byteLength(JSON.stringify(full));
  console.log(`    (check-in ${measured} B vs a full call ${fullB} B on this fixture — Q7 measures it on the owner's projects)`);
}

section('§5 no scope');
{
  const AI = await import(W.mod('src/public/next/shared/agent-instructions.js'));
  const r = await MCP.getProjectContextHandler({ domain: D, project: P }, STORAGE);
  ok(r.orchestration && r.orchestration.role === null && !('your_tasks' in r.orchestration) && r.orchestration.spec.text, 'the Spec, no your_tasks', r.orchestration && Object.keys(r.orchestration));
  ok(/Call again with your scope: it says whether you plan or build, and gives you your tasks\./.test(r.report), 'report: call again with your scope', r.report);
  ok(r.agent_instructions.text.endsWith(AI.ORCHESTRATION_PARAGRAPH_NO_SCOPE)
    && !r.agent_instructions.text.includes(AI.ORCHESTRATION_PARAGRAPH_WORKER),
    'no scope ends with the NO_SCOPE paragraph and not the worker paragraph');
  const latest = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'latest' }, STORAGE);
  ok(latest.orchestration.role === null && latest.agent_instructions.text.endsWith(AI.ORCHESTRATION_PARAGRAPH_NO_SCOPE), 'scope "latest" names nobody: the same words', latest.orchestration.role);
  const orchR = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'claude-code' }, STORAGE);
  const workR = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'codex' }, STORAGE);
  ok(orchR.agent_instructions.text.includes(AI.ORCHESTRATION_PARAGRAPH_ORCHESTRATOR)
    && !orchR.agent_instructions.text.includes(AI.ORCHESTRATION_PARAGRAPH_NO_SCOPE)
    && workR.agent_instructions.text.endsWith(AI.ORCHESTRATION_PARAGRAPH_WORKER),
    'orchestrator and worker scopes keep their own paragraphs');
}

section('§6 v4.19.0: without other people, nothing of a Team project');
{
  let asked = 0;
  MCP.__setTeamFreshForTest(async () => { asked++; });
  const r = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'codex' }, STORAGE);
  MCP.__setTeamFreshForTest(null);
  ok(asked === 0, 'the transport is not asked');
  ok(r.orchestration.source !== 'team' && !['people', 'people_note', 'team_note', 'waiting_for_your_person', 'held_back'].some((k) => k in r.orchestration), 'no team field', Object.keys(r.orchestration));
  ok(!/TEAM PROJECT/.test(r.report) && !/Other people work on this project/.test(r.agent_instructions.text), 'no team sentence');
}

done('context orchestration');
