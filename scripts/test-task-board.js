#!/usr/bin/env node
/**
 * OFFLINE — v4.18.0: THE RULE that decides a task's state on screen
 * (`taskBoard()` in src/brain/spec.js, CONTRACT-v4180 §2.4), as a truth table.
 *
 *   1 the Spec line is the base (which tasks, title, assignee, needs, review, merge)
 *   2 Merged and Canceled come ONLY from the Spec
 *   3 otherwise the ASSIGNEE's newest report wins when newer than the Spec:
 *     in-progress, in-review (with its pr), blocked, released → To do (given back)
 *   4 a report from an agent that is NOT the assignee never moves a task
 *     (kept as a note for Pro)
 *   5 Blocked always waits on you (◆ at once, owner Q5); In review with
 *     `merge: you` waits on you too
 *   6 waiting on another task stays To do with "after T-…", never Blocked
 *
 * MUTATION (§10): let a non-assignee move a task → rule 4's rows go red.
 * Proven by hand against a copy of spec.js; see the release report.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const S = await import(pathToFileURL(path.join(ROOT, process.env.TASK_BOARD_SPEC_MODULE || 'src/brain/spec.js')).href);

let passed = 0; let failed = 0;
const ok = (c, label, extra) => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${extra !== undefined ? `\n    └─ ${JSON.stringify(extra)}` : ''}`); } };

const A = 'codex/m1-aaaa';
const B = 'opencode/m2-bbbb';
const O = 'claude-code/m1-aaaa';
const SAVED = Date.parse('2026-12-14T10:00:00Z');
const before = SAVED - 60000;
const after = SAVED + 60000;
const spec = S.parseSpec(`## Tasks
- [ ] T-001 base | status: todo | by: ${A}
- [x] T-002 merged | status: merged | by: ${A}
- [ ] T-003 canceled | status: canceled | by: ${A}
- [ ] T-004 progress | status: todo | by: ${A}
- [ ] T-005 review | status: in-progress | by: ${A}
- [ ] T-006 blocked | status: in-progress | by: ${A}
- [ ] T-007 released | status: in-progress | by: ${A}
- [ ] T-008 old report | status: in-review | by: ${A} | pr: #8
- [ ] T-009 not yours | status: todo | by: ${A}
- [ ] T-010 merge you | status: in-review | by: ${B} | merge: you | pr: #10
- [ ] T-011 waits | status: todo | by: ${B} | needs: T-004, T-002
- [ ] T-012 spec blocked | status: blocked | by: ${B}
- [ ] T-013 newest wins | status: todo | by: ${A}
`);
const reports = [
  { agent: A, at: after, tasks: [{ id: 'T-002', state: 'in-progress' }, { id: 'T-003', state: 'in-progress' }, { id: 'T-004', state: 'in-progress' }] },
  { agent: A, at: after, tasks: [{ id: 'T-005', state: 'in-review', pr: '#55' }, { id: 'T-006', state: 'blocked', note: 'which limit?' }, { id: 'T-007', state: 'released' }] },
  { agent: A, at: before, tasks: [{ id: 'T-008', state: 'in-progress' }] },
  { agent: B, at: after + 5000, tasks: [{ id: 'T-009', state: 'blocked' }, { id: 'T-001', state: 'in-review' }] },
  { agent: A, at: after + 1000, tasks: [{ id: 'T-013', state: 'in-progress' }] },
  { agent: A, at: after + 2000, tasks: [{ id: 'T-013', state: 'in-review' }] },
];
const b = S.taskBoard({ spec, specSavedMs: SAVED, reports });
const T = (id) => b.tasks.find((t) => t.id === id);
const row = (id, state, extra) => ok(T(id) && T(id).state === state, `${id}: ${extra} → ${state}`, T(id));

console.log('\n── rule 1 · the Spec is the base ──');
row('T-001', 'todo', 'only a non-assignee report');
ok(b.tasks.length === 13 && b.tasks.map((t) => t.id).join() === spec.tasks.map((t) => t.id).join(), 'exactly the Spec\'s tasks, in its order');
console.log('\n── rule 2 · Merged and Canceled only from the Spec ──');
row('T-002', 'merged', 'merged in the Spec, assignee reports in-progress');
row('T-003', 'canceled', 'canceled in the Spec, assignee reports in-progress');
console.log('\n── rule 3 · the assignee\'s newest report, when newer ──');
row('T-004', 'in-progress', 'todo + assignee in-progress');
row('T-005', 'in-review', 'in-progress + assignee in-review');
ok(T('T-005').pr === '#55' && T('T-005').source === 'report' && T('T-005').since === after, '…with its pr, source report, since the report');
row('T-006', 'blocked', 'assignee blocked');
row('T-007', 'todo', 'assignee released');
ok(T('T-007').givenBackBy === A, '…"given back by" the assignee');
row('T-008', 'in-review', 'a report OLDER than the Spec');
ok(T('T-008').source === 'spec', '…the Spec stays the source');
row('T-013', 'in-review', 'two assignee reports');
console.log('\n── rule 4 · a non-assignee never moves a task ──');
row('T-009', 'todo', 'non-assignee reports blocked');
ok(T('T-009').otherReports.length === 1 && T('T-009').otherReports[0].agent === B && T('T-009').needsYou === null, '…kept as a note for Pro, and nothing waits on you', T('T-009'));
ok(T('T-001').otherReports.length === 1, '…same for T-001');
console.log('\n── rule 5 · what waits on you ──');
ok(T('T-006').needsYou === 'blocked' && T('T-012').needsYou === 'blocked', 'Blocked (reported or in the Spec) waits on you at once');
ok(T('T-010').needsYou === 'merge', 'In review with merge: you waits on you');
ok(T('T-005').needsYou === null, 'an ordinary In review does not');
ok(JSON.stringify(b.needsYou.sort()) === '["T-006","T-010","T-012"]', 'needsYou lists exactly those', b.needsYou);
console.log('\n── rule 6 · waiting on a task is To do, never Blocked ──');
row('T-011', 'todo', 'needs T-004 (open) and T-002 (merged)');
ok(JSON.stringify(T('T-011').after) === '["T-004"]', '…"after T-004" only (a merged need is done)', T('T-011').after);
console.log('\n── counts ──');
ok(b.counts.todo === 4 && b.counts['in-progress'] === 1 && b.counts['in-review'] === 4 && b.counts.blocked === 2 && b.counts.merged === 1 && b.counts.canceled === 1,
  'counts add up per state', b.counts);
ok(Object.values(b.counts).reduce((n, x) => n + x, 0) === b.tasks.length, 'every task counted once');
console.log('\n── no Spec time: reports always newer ──');
{
  const b2 = S.taskBoard({ spec, specSavedMs: null, reports: [{ agent: A, at: before, tasks: [{ id: 'T-008', state: 'in-progress' }] }] });
  ok(b2.tasks.find((t) => t.id === 'T-008').state === 'in-progress', 'a Spec with no saved time yields to the assignee');
}

{
  // v4.22.0: done.
  const R = 'claude-code/m3-cccc';
  const plan = S.parseSpec(`## Tasks
- [ ] T-101 Audit | status: todo | by: ${A}
- [ ] T-102 After the audit | status: todo | by: ${B} | needs: T-101
- [ ] T-103 Code | status: todo | by: ${A} | merge: you
- [ ] T-104 Text | status: todo | by: ${A} | review: ${R}
- [ ] T-105 Owner looks | status: todo | by: ${A} | merge: you
- [x] T-106 Closed | status: merged | by: ${A}
`);
  const said = S.sanitiseTaskReports([{ id: 'T-101', state: 'done', note: '3 findings, none important' }, { id: 'T-103', state: 'done', pr: '#7' }, { id: 'T-104', state: 'done' }, { id: 'T-105', state: 'done' }, { id: 'T-106', state: 'done' }]);
  ok(said.records.length === 5 && !said.notes.length && said.items[0] === 'T-101 · done · 3 findings, none important', 'a worker may report done', said);
  const line = JSON.parse(JSON.stringify(said.records.map(S.reportWire)));
  ok(line.every((r) => r.state === 'in-review' && r.done === true), 'on disk it is `in-review` + `done: true`: v4.21.1, which knows neither the word nor the field, shows In review', line);
  const back = S.readTaskReports(line);
  ok(back.every((r) => r.state === 'done') && back[0].note === '3 findings, none important', 'read back it is done, with its line', back);
  const at = (more = []) => S.taskBoard({ spec: plan, specSavedMs: SAVED, reports: [{ agent: A, at: after, tasks: back }, ...more] });
  const D = at(); const t = (x, id) => x.tasks.find((k) => k.id === id);
  ok(t(D, 'T-101').state === 'done' && t(D, 'T-101').done === true && t(D, 'T-101').needsYou === null && t(D, 'T-101').reportNote === '3 findings, none important', 'nothing to merge, nobody to review: done, and it waits for nobody', t(D, 'T-101'));
  ok(t(D, 'T-102').state === 'todo' && t(D, 'T-102').after.length === 0, 'what waited on it may start', t(D, 'T-102'));
  ok(t(D, 'T-103').state === 'in-review' && t(D, 'T-103').done === true && t(D, 'T-103').needsYou === 'merge', 'done with a pull request: still waits for its merge, and says that the work is finished', t(D, 'T-103'));
  ok(t(D, 'T-104').state === 'in-review' && t(D, 'T-104').done === true, 'done with a reviewer named: waits for the review', t(D, 'T-104'));
  ok(t(D, 'T-105').state === 'done' && !D.needsYou.includes('T-105'), '`merge: you` with nothing to merge never waits on the owner', t(D, 'T-105'));
  ok(t(D, 'T-106').state === 'merged' && !t(D, 'T-106').done, 'closed in the Spec: only the Spec says so');
  ok(D.counts.done === 2 && D.counts['in-review'] === 2 && D.counts.todo === 1 && D.counts.merged === 1, 'the counts add up', D.counts);
  const review = (result) => [{ agent: R, at: after + 1000, tasks: [], reviews: S.readTaskReviews([{ id: 'T-104', review: result, of: new Date(after).toISOString() }]) }];
  ok(t(at(review('approved')), 'T-104').state === 'done', 'approved by its reviewer: done');
  ok(t(at(review('changes-requested')), 'T-104').state === 'in-review', 'changes requested: not done');
  ok(S.taskBoard({ spec: plan, specSavedMs: after + 1, reports: [{ agent: A, at: after, tasks: back }] }).tasks[0].state === 'todo', 'a Spec saved after the report decides, as for every report');
  ok(S.taskBoard({ spec: plan, specSavedMs: SAVED, reports: [{ agent: B, at: after, tasks: back }] }).tasks[0].state === 'todo', 'done from an agent that does not have the task moves nothing');
  const long = S.sanitiseTaskReports([{ id: 'T-101', state: 'done', note: 'x'.repeat(309) + 'END' }]);
  ok(long.records[0].note.length === 200 && long.notes.length === 1 && /T-101 note truncated to 200 chars \(was 312\)/.test(long.notes[0]), 'a note over 200 characters is cut and said (silent until v4.21.1)', long.notes);
  ok(S.sanitiseTaskReports([{ id: 'T-101', state: 'done', note: 'y'.repeat(200) }]).notes.length === 0, 'exactly 200 characters: nothing to say');
}
console.log(`\nPassed: ${passed}   Failed: ${failed}`);
if (failed) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ task board green');
