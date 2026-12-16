#!/usr/bin/env node
/**
 * v4.20.0 (F59): THE RESULT OF A REVIEW, reported by the reviewer (save_working_state
 * `tasks: [{id, review, commit?}]`), read by the one rule (spec.js taskBoard `reviewed`).
 *   §1 asked is not reviewed; approved, changes requested, time and commit
 *   §2 who counts: only the reviewer the plan names, never the one who builds it
 *   §3 an old approval never stands for a new state
 *   §4 older readers, hostile lines, the plan at an earlier time, what an agent is told
 * MUTATION: reviewOf without the `of` comparison → §3 red; without `t.review === t.by` → §2 red.
 */
import { makeWorld, counter, STORAGE } from './test-helpers/orchestration-world.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const { ok, section, done } = counter();
const W = await makeWorld('task-review');
const { WS, DOMAINS } = W;
const MCP = await import(W.mod('mcp/tools/working-state.js'));
const S = await import(W.mod('src/brain/spec.js'));
const V = await import(W.mod('src/brain/orchestration-view.js'));
const D = 'work'; const P = 'app'; const M = WS.machineId();
W.makeDomain(D);
await WS.createProject(D, P, {});
const wait = () => new Promise((r) => setTimeout(r, 8));
const plan = `claude-code/${M}`; const builder = `codex/${M}`; const other = `opencode/${M}`;
for (const s of ['claude-code', 'codex', 'opencode']) await WS.saveWorkingState(D, { project: P, scope: s, headline: 's', nowState: 'x', harness: s });
await WS.setOrchestration(D, P, { on: true, orchestrator: plan, excluded: [], expect: 0 });
let version = 0;
const spec = async (...lines) => { await wait(); const r = await WS.saveSpec(D, P, { scope: 'claude-code', baseVersion: version, text: `## Tasks\n${lines.map((l) => `- [ ] ${l}\n`).join('')}` }); if (!r.ok) throw new Error(JSON.stringify(r)); version = r.version; await wait(); return r; };
const report = async (scope, tasks) => { await wait(); const r = await MCP.saveWorkingStateHandler({ domain: D, project: P, scope, harness: scope, headline: 'h', now_state: 'y', tasks }, STORAGE); if (!r.ok) throw new Error(JSON.stringify(r)); return r; };
const row = async (id = 'T-001') => (await WS.readTaskBoard(D, P)).board.tasks.find((t) => t.id === id);
const L = (rest) => `T-001 Index | ${rest} | by: ${builder} | review: ${plan}`;

section('§1 asked, then reviewed');
await spec(L('status: todo'), `T-002 Own | status: in-review | by: ${builder} | review: ${builder}`);
await report('codex', [{ id: 'T-001', state: 'in-review', pr: '#2' }]);
ok(!('reviewed' in await row()), 'the plan names a reviewer and nobody reported: no result');
const a = await report('claude-code', [{ id: 'T-001', review: 'approved', commit: '1A2B3C4D', note: 'read whole' }]);
let t = await row();
ok(t.reviewed && t.reviewed.result === 'approved' && t.reviewed.commit === '1a2b3c4d' && t.reviewed.agent === plan && t.reviewed.at > 0 && t.reviewed.outdated === false, 'approved: who, when, at which commit', t.reviewed);
ok(t.state === 'in-review' && t.source === 'report', 'the result moves nothing');
ok(!JSON.stringify(a.task_report || []).includes('does not'), 'the reviewer is told nothing is wrong', a.task_report);
await report('claude-code', [{ id: 'T-001', review: 'changes-requested', note: 'the index is empty' }]);
t = await row();
ok(t.reviewed.result === 'changes-requested' && t.reviewed.note === 'the index is empty', 'the newest result stands', t.reviewed);

section('§2 who counts');
const x = await report('opencode', [{ id: 'T-001', review: 'approved' }]);
ok((await row()).reviewed.result === 'changes-requested' && /does not name you as its reviewer/.test(JSON.stringify(x)), 'an agent the plan does not name: kept, not counted, and told so', x.task_report);
const own = await report('codex', [{ id: 'T-002', review: 'approved' }]);
ok(!('reviewed' in await row('T-002')) && /your own review of it does not count/.test(JSON.stringify(own)), '★ the one who builds it never reviews it, not even when the plan names it', own.task_report);
const self = await report('codex', [{ id: 'T-001', state: 'in-review', review: 'approved', pr: '#2' }]);
ok((await row()).reviewed.agent === plan && (await row()).state === 'in-review', 'nor with a state beside it; the state counts as before', self.task_report);

section('§3 an old approval does not stand for a new state');
ok((await row()).reviewed.outdated === true, 'the builder reported again after the review: outdated');
await report('claude-code', [{ id: 'T-001', review: 'approved', commit: 'abcdef1' }]);
ok((await row()).reviewed.outdated === false, 'reviewed again: it stands');
await spec(L('status: in-review | pr: #2'), `T-002 Own | status: in-review | by: ${builder} | review: ${builder}`, 'T-003 Another | status: todo');
ok((await row()).reviewed.outdated === false, 'the planner saves the plan for another task: it still stands');
await report('codex', [{ id: 'T-001', state: 'in-progress' }]);
ok((await row()).reviewed.outdated === true, 'the builder goes on working: outdated');
await report('codex', [{ id: 'T-001', state: 'in-review', pr: '#2' }]);
ok((await row()).reviewed.outdated === true, '★ and a new "in review" does not bring the old approval back');
{
  // Two computers: the builder's clock is an hour slow, and its new report had not arrived when the review was saved.
  const T0 = Date.parse('2026-12-16T10:00:00.000Z'); const H = 3600e3;
  const sp = S.parseSpec('## Tasks\n- [ ] T-001 a | status: in-review | by: codex/win-1 | review: claude-code/mac-1\n');
  const b = (at) => ({ agent: 'codex/win-1', at, tasks: [{ id: 'T-001', state: 'in-review' }] });
  const r = { agent: 'claude-code/mac-1', at: T0, tasks: [], reviews: S.readTaskReviews([{ id: 'T-001', review: 'approved', of: new Date(T0 - 2 * H).toISOString() }]) };
  const board = (...rs) => S.taskBoard({ spec: sp, specSavedMs: 0, reports: rs }).tasks[0].reviewed;
  ok(board(b(T0 - 2 * H), r).outdated === false, 'the report it was about: stands');
  ok(board(b(T0 - 2 * H), b(T0 - H), r).outdated === true, '★ a newer report whose slow clock says "before the review" still outdates it');
  ok(board(r).outdated === true, 'the report it was about is not here: not vouched for');
  const no = { ...r, reviews: S.readTaskReviews([{ id: 'T-001', review: 'approved' }]) };
  ok(board(b(T0 - 2 * H), no).outdated === true, 'a result that does not say what it was about: outdated');
}
await report('claude-code', [{ id: 'T-001', review: 'approved' }]);
await spec(L('status: in-review | pr: #9'), `T-002 Own | status: in-review | by: ${builder} | review: ${builder}`, 'T-003 Another | status: todo');
ok((await row()).reviewed.outdated === true, 'another pull request: outdated');
await spec(`T-001 Index | status: in-review | pr: #2 | by: ${builder} | review: ${other}`, `T-002 Own | status: in-review | by: ${builder} | review: ${builder}`, 'T-003 Another | status: todo');
ok(!(await row()).reviewed || (await row()).reviewed.agent === other, 'another reviewer is named: the first one’s result is no longer asked for', (await row()).reviewed);
await spec(L('status: merged | pr: #2'), `T-002 Own | status: in-review | by: ${builder} | review: ${builder}`, 'T-003 Another | status: todo');
ok((await row()).state === 'merged' && (await row()).reviewed.result === 'approved' && !(await row()).reviewed.outdated, 'merged: the review that was given stays to be seen', (await row()).reviewed);

section('§4 other readers');
{
  const line = readFileSync(path.join(DOMAINS, D, 'state', P, 'claude-code', M, 'journal.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((l) => l.tasks).pop();
  ok(line.tasks[0].review === 'approved' && !('state' in line.tasks[0]) && S.readTaskReports(line.tasks).length === 0, 'a reader of states (every older version) skips it', line.tasks);
  const bad = S.readTaskReviews([{ id: 'T-001', review: 'perfect' }, { id: '__proto__', review: 'approved' }, { id: 'T-001', review: 'approved', commit: 'x'.repeat(99), note: 'n'.repeat(999), of: 5 }, null]);
  ok(bad.length === 1 && !bad[0].commit && bad[0].note.length === 200 && bad[0].of === undefined, 'another computer’s line: checked and bounded', bad);
  const d = S.sanitiseTaskReports([{ id: 'T-001', review: 'maybe' }, { id: 'T-002', review: 'approved', commit: 'main' }]);
  ok(d.records.length === 1 && d.notes.some((n) => /dropped 1 entry/.test(n)) && d.notes.some((n) => /commit dropped/.test(n)), 'what is not recorded is said', d);
  const pay = await V.tasksPayload(D, P);
  const r = pay.tasks.find((k) => k.id === 'T-001').reviewed;
  ok(r && r.result === 'approved' && r.by && /T.*Z$/.test(r.at), 'GET …/tasks carries it with the reviewer’s name', r);
  const p = await WS.readPlanAt(D, P, Date.now());
  ok(p.tasks[0].reviewed && p.tasks[0].reviewed.result === 'approved', 'and so does the plan at a time', p.tasks[0]);
  await spec(L('status: in-review | pr: #2'), `T-002 Own | status: in-review | by: ${builder} | review: ${builder}`, 'T-003 Another | status: todo');
  const ctx = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'codex' }, STORAGE);
  ok(ctx.orchestration.your_tasks.find((k) => k.id === 'T-001').reviewed.result === 'approved', 'the one who builds reads the result with its task', ctx.orchestration.your_tasks);
  const orch = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'claude-code' }, STORAGE);
  ok(JSON.stringify(orch.orchestration.agents).includes('"reviewed"'), 'and the one who plans');
}
done('test-task-review');
