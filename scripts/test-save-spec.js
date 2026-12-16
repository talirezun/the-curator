#!/usr/bin/env node
/**
 * OFFLINE — v4.18.0: `save_spec`, the orchestrator's one write
 * (CONTRACT-v4180 §3.1), through the REAL MCP handler and the store.
 *
 * Each refusal, in the contract's order: read-only, orchestration-off,
 * meta-unreadable, machine-unavailable, not-orchestrator (the orchestrator
 * named in words), spec-moved (+ current; two racing saves with one
 * base_version → exactly one wins), task-removed, spec-too-large,
 * too-many-tasks, invalid-assignee. Unreadable lines are SAVED and returned as
 * warnings. The reply shape {ok, version, saved, warnings, tasks: {counts},
 * next}. The journal gets ONE `kind: 'spec'` line that no handoff reader sees
 * (the scope's headline and `current` are untouched) and Save history does.
 * The handler calls refuseIfReadonly and NOT invalidateGraph.
 *
 * MUTATION (§10): drop the orchestrator check in saveSpec → the
 * not-orchestrator rows go red (proven by hand; see the release report).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter, STORAGE } from './test-helpers/orchestration-world.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('save-spec');
const { WS, DOMAINS } = W;
const MCP = await import(W.mod('mcp/tools/working-state.js'));
const D = 'work'; const P = 'app';
W.makeDomain(D);
W.makeDomain('shared-mirror', true);
await WS.createProject(D, P, {});
const M = WS.machineId();
const O = `claude-code/${M}`; const A = `codex/${M}`; const B = `opencode/${M}`;
for (const sc of ['claude-code', 'codex', 'opencode']) await WS.saveWorkingState(D, { project: P, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
const BROKEN = '- [ ] T-003 Broken | status: building\n';
const call = (args) => MCP.saveSpecHandler({ domain: D, project: P, ...args }, STORAGE);
const SPEC1 = `# Spec: Demo\n\n## Goal\nFast.\n\n## Tasks\n- [ ] T-001 First | status: in-progress | by: ${A}\n- [ ] T-002 Second | status: todo | by: ${B} | needs: T-001\n`;

section('read-only and orchestration-off');
{
  const ro = await MCP.saveSpecHandler({ domain: 'shared-mirror', scope: 'claude-code', text: SPEC1, base_version: 0 }, STORAGE);
  ok(ro.ok === false && /read-only/i.test(ro.error || ''), 'a read-only mirror is refused first', ro);
  const off = await call({ scope: 'claude-code', text: SPEC1, base_version: 0 });
  ok(off.ok === false && off.reason === 'orchestration-off', 'orchestration-off', off);
}

section('meta-unreadable');
{
  const meta = path.join(DOMAINS, D, 'state', P, 'project.json');
  writeFileSync(meta, '{ not json');
  const r = await call({ scope: 'claude-code', text: SPEC1, base_version: 0 });
  ok(r.ok === false && r.reason === 'meta-unreadable', 'an unreadable project.json is refused (a role is never guessed)', r);
  writeFileSync(meta, '{}\n');
  const on = await WS.setOrchestration(D, P, { on: true, orchestrator: O, excluded: [], expect: 0 });
  ok(on.ok && on.version === 1, 'the app turns orchestration on', on);
}

section('machine-unavailable');
{
  const blocker = path.join(W.TMP, 'blocker');
  writeFileSync(blocker, 'x');
  W.__setUserDataDirOverride(path.join(blocker, 'sub'));
  WS.__resetInstallIdCache();
  const r = await call({ scope: 'claude-code', text: SPEC1, base_version: 0 });
  ok(r.ok === false && r.reason === 'machine-unavailable', 'no install identity → machine-unavailable', r);
  W.__setUserDataDirOverride(W.USER_DATA);
  WS.__resetInstallIdCache();
  ok(WS.machineId() === M, 'identity restored');
}

section('not-orchestrator');
{
  const r = await call({ scope: 'codex', text: SPEC1, base_version: 0 });
  ok(r.ok === false && r.reason === 'not-orchestrator', 'a worker is refused not-orchestrator', r);
  ok(/^The orchestrator is Claude Code on this computer\. Only it changes the Tasks\. Report with save_working_state's tasks field\.$/.test(r.error || ''),
    '…and the refusal names the orchestrator in words', r.error);
  ok(!existsSync(path.join(DOMAINS, D, 'state', P, 'codex', M, 'SPEC.md')), '…and nothing was written in the worker\'s folder');
  const noScope = await call({ text: SPEC1, base_version: 0 });
  ok(noScope.ok === false && noScope.reason === 'invalid-scope', 'no scope: refused, never guessed', noScope);
}

section('the first save, its reply and its journal line');
let v1;
{
  const r = await call({ scope: 'claude-code', text: SPEC1 + BROKEN, base_version: 0, harness: 'claude-code' });
  v1 = r;
  ok(r.ok === true && r.version === 1 && typeof r.saved === 'string', 'saved: version 1', r);
  ok(JSON.stringify(Object.keys(r)) === JSON.stringify(['ok', 'project', 'domain', 'version', 'saved', 'warnings', 'tasks', 'next']), 'reply keys {ok, project, domain, version, saved, warnings, tasks, next}', Object.keys(r));
  ok(r.warnings.length === 1 && /T-003 Broken/.test(r.warnings[0].text), 'an unreadable line is SAVED and returned as a warning, not refused', r.warnings);
  ok(r.tasks.counts['in-progress'] === 1 && r.tasks.counts.todo === 1, 'tasks.counts', r.tasks);
  const file = readFileSync(path.join(DOMAINS, D, 'state', P, 'claude-code', M, 'SPEC.md'), 'utf8');
  ok(/^---\ncurator-spec: 1\nproject: app\nversion: 1\norchestrator: claude-code\//.test(file) && file.includes(`agents: ${O}, `), 'the server writes the front matter', file.slice(0, 200));
  ok(file.includes('- [ ] T-003 Broken | status: building'), 'the unreadable line is on disk');
  const j = readFileSync(path.join(DOMAINS, D, 'state', P, 'claude-code', M, 'journal.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const last = j[j.length - 1];
  ok(last.kind === 'spec' && last.version === 1 && JSON.stringify(last.changed) === '["T-001","T-002"]', 'ONE journal line of kind spec {version, changed}', last);
  const st = await WS.readWorkingState(D, { project: P, scope: 'claude-code' });
  ok(st.current.present && /start claude-code/.test(st.current.text) && st.journal.entries[0].headline === 'start claude-code', 'the handoff readers never see the spec line (headline untouched)', st.journal.entries[0]);
  const saves = await WS.listProjectSaves(D, { project: P });
  ok(saves.saves.some((s) => s.kind === 'spec' && s.version === 1), 'Save history shows the Spec change', saves.saves.slice(0, 2));
}

section('spec-moved, and two racing saves');
{
  const r = await call({ scope: 'claude-code', text: SPEC1 + BROKEN, base_version: 0 });
  ok(r.ok === false && r.reason === 'spec-moved' && r.current && r.current.version === 1, 'spec-moved carries current {version, saved}', r);
  const [a, b] = await Promise.all([call({ scope: 'claude-code', text: SPEC1 + BROKEN, base_version: 1 }), call({ scope: 'claude-code', text: SPEC1 + BROKEN, base_version: 1 })]);
  const wins = [a, b].filter((x) => x.ok).length;
  const lost = [a, b].find((x) => !x.ok);
  ok(wins === 1 && lost && (lost.reason === 'spec-moved' || lost.reason === 'locked'), 'two windows with one base_version: exactly one wins', [a.reason || a.version, b.reason || b.version]);
}

section('task-removed, caps, invalid-assignee');
{
  const cur = (await WS.readOrchestration(D, P)).spec.version;
  const r = await call({ scope: 'claude-code', text: `## Tasks\n- [ ] T-001 First | status: in-progress | by: ${A}\n${BROKEN}`, base_version: cur });
  ok(r.ok === false && r.reason === 'task-removed' && JSON.stringify(r.ids) === '["T-002"]', 'a task missing from the new Spec: task-removed (cancel it instead)', r);
  const big = await call({ scope: 'claude-code', text: SPEC1 + BROKEN + '\n## Notes\n' + 'x'.repeat(70 * 1024), base_version: cur });
  ok(big.ok === false && big.reason === 'spec-too-large', 'spec-too-large', big.reason);
  const many = SPEC1 + BROKEN + Array.from({ length: 199 }, (_, i) => `- [ ] T-${String(i + 10).padStart(3, '0')} t | status: todo`).join('\n');
  const tm = await call({ scope: 'claude-code', text: many, base_version: cur });
  ok(tm.ok === false && tm.reason === 'too-many-tasks', 'too-many-tasks (over 200 task lines)', tm.reason);
  const ia = await call({ scope: 'claude-code', text: SPEC1 + BROKEN + `- [ ] T-004 Who | status: todo | by: cursor/${M}\n`, base_version: cur });
  ok(ia.ok === false && ia.reason === 'invalid-assignee' && ia.tasks[0].id === 'T-004', 'invalid-assignee: by is not an agent of this project', ia);
  const ir = await call({ scope: 'claude-code', text: (SPEC1 + BROKEN).replace(`needs: T-001`, `review: ghost/${M}`), base_version: cur });
  ok(ir.ok === false && ir.reason === 'invalid-assignee', '…and the same for review');
  const okCancel = await call({ scope: 'claude-code', text: (SPEC1 + BROKEN).replace('T-002 Second | status: todo', 'T-002 Second | status: canceled'), base_version: cur });
  ok(okCancel.ok && okCancel.version === cur + 1 && okCancel.tasks.counts.canceled === 1, 'canceling instead is accepted', okCancel);
}

section('the handler: refuseIfReadonly yes, invalidateGraph no');
{
  const src = readFileSync(path.join(W.mod('mcp/tools/working-state.js').replace('file://', '')), 'utf8');
  const body = src.slice(src.indexOf('export async function saveSpecHandler'));
  const fn = body.slice(0, body.indexOf('\n}\n') + 2);
  ok(/refuseIfReadonly\(/.test(fn), 'save_spec calls refuseIfReadonly');
  ok(!/invalidateGraph/.test(fn), 'save_spec does not call invalidateGraph (state is outside the graph cache)');
  const { tools } = await import(W.mod('mcp/tools/index.js'));
  const names = tools.map((t) => t.definition.name);
  ok(names.length === 25 && names[names.indexOf('save_foundation') + 1] === 'save_spec', 'registered after save_foundation: 25 tools', names.length);
  const def = tools.find((t) => t.definition.name === 'save_spec').definition;
  ok(Buffer.byteLength(JSON.stringify(def)) < 3200, `the definition is under the 3,200 B ceiling (${Buffer.byteLength(JSON.stringify(def))} B)`);
  ok(JSON.stringify(def.inputSchema.required) === '["scope","text","base_version"]', 'scope, text and base_version are required');
  ok(/`@login` from `orchestration\.people`: that only asks them, and they accept it themselves/.test(def.description), 'v4.19.0: a person is asked by login, and accepts');
}

void v1; void mkdirSync;
done('save_spec');
