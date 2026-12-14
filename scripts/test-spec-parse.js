#!/usr/bin/env node
/**
 * OFFLINE — v4.18.0: the Spec parser (src/brain/spec.js), CONTRACT-v4180 §2.2
 * rules 1–7, executed. Pure: no disk, no clock.
 *
 *   1 front matter `curator-spec: 1`; a higher number is "newer" (nothing written over it)
 *   2 the task-line grammar and ` | `-separated key: value pairs; unknown keys kept
 *   3 status / by / review / needs / merge / note validation
 *   4 an unreadable line is a WARNING with its line number and text — never dropped;
 *     an indented line under a task is its note
 *   5 a duplicate id: the first wins, the second is a warning
 *   6 the checkbox is derived: a mismatch is not a warning (status wins)
 *   7 the caps (64 KiB, 200 task lines) — counted for save_spec's refusals
 * Plus serialise → parse round trip, and an unreadable line still holds its id
 * (so save_spec's `task-removed` can never fire on a typo).
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const S = await import(pathToFileURL(path.join(ROOT, 'src/brain/spec.js')).href);

let passed = 0; let failed = 0;
const ok = (c, label, extra) => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${extra !== undefined ? `\n    └─ ${typeof extra === 'string' ? extra : JSON.stringify(extra)}` : ''}`); } };
const section = (t) => console.log(`\n── ${t} ──`);

const A = 'codex/macbook-pro-862f5b';
const B = 'antigravity/mac-mini-4b1e';
const SPEC = `---
curator-spec: 1
project: curator
version: 14
orchestrator: claude-code/macbook-pro-862f5b
agents: claude-code/macbook-pro-862f5b, ${A}, ${B}
saved: 2026-12-14T09:40:00Z
---
# Spec: Fast ticket search

## Goal
Search 40,000 tickets in under 200 ms.

## Decisions
- D1 Postgres full-text first.

## Tasks
- [x] T-001 Search index migration | status: merged | by: ${A} | pr: #409
- [ ] T-004 Results page | status: in-progress | by: ${A} | needs: T-001
- [ ] T-005 Rate limit | status: blocked | by: ${B} | note: which limit per user?
- [ ] T-006 Filter chips | status: in-review | by: ${B} | pr: #415 | review: ${A}
- [ ] T-007 Signed links | status: in-review | by: ${B} | pr: #418 | merge: you
  touches security
- [ ] T-008 Docs | status: todo | by: - | needs: T-004, T-006 | owner: docs-team
- [ ] T-009 Bad status | status: building
- [x] T-010 Mismatched box | status: todo
- [ ] T-004 Duplicate | status: todo
* T-011 not a task line
- [ ] T-012 Bad agent | status: todo | by: nobody
- [ ] T-013 Bad pair | status todo

## Changelog
- 2026-12-14 09:40 T-006 to in-review
`;

section('1 · front matter');
{
  const p = S.parseSpec(SPEC, { requireFront: true });
  ok(p.ok && p.front.format === 1 && p.front.version === 14 && p.front.orchestrator === 'claude-code/macbook-pro-862f5b', 'curator-spec 1, version, orchestrator read', p.front);
  ok(p.front.agents.length === 3 && p.front.saved === '2026-12-14T09:40:00.000Z', 'agents list and saved', p.front);
  ok(p.title === 'Fast ticket search' && /40,000/.test(p.goal) && /D1/.test(p.decisions), 'title, Goal and Decisions are free markdown', [p.title, p.goal]);
  const newer = S.parseSpec(SPEC.replace('curator-spec: 1', 'curator-spec: 2'), { requireFront: true });
  ok(!newer.ok && newer.newer === true && newer.error === 'spec-newer', 'a higher curator-spec reads as newer (nothing written over it)');
  const none = S.parseSpec('# Spec\n\n## Tasks\n', { requireFront: true });
  ok(!none.ok && none.error === 'no-front-matter', 'a stored file without front matter is a defect');
  ok(S.parseSpec('# Spec\n\n## Tasks\n- [ ] T-001 A | status: todo\n').ok, 'a body sent to save_spec needs no front matter');
}

section('2 · 3 · task lines and their keys');
const p = S.parseSpec(SPEC, { requireFront: true });
const T = (id) => p.tasks.find((t) => t.id === id);
{
  ok(T('T-001').status === 'merged' && T('T-001').pr === '#409' && T('T-001').by === A, 'T-001 merged, pr, by');
  ok(JSON.stringify(T('T-004').needs) === '["T-001"]' && T('T-004').title === 'Results page', 'needs is a list of ids, title trimmed');
  ok(T('T-005').note === 'which limit per user?', 'note read');
  ok(T('T-006').review === A, 'review read');
  ok(T('T-007').merge === 'you', 'merge: you read');
  ok(T('T-008').by === null && T('T-008').needs.length === 2 && T('T-008').extra.owner === 'docs-team', 'by "-" is unassigned; an unknown key is kept and ignored', T('T-008'));
  ok(!T('T-009') && !T('T-012') && !T('T-013'), 'an invalid status, agent or pair makes the line unreadable');
}

section('4 · unreadable lines are warnings, never dropped');
{
  const texts = p.warnings.map((w) => w.text);
  ok(texts.includes('- [ ] T-009 Bad status | status: building'), 'the bad-status line is shown verbatim', texts);
  ok(texts.includes('* T-011 not a task line'), 'a non-task line in Tasks is a warning');
  ok(texts.includes(`- [ ] T-012 Bad agent | status: todo | by: nobody`) && texts.includes('- [ ] T-013 Bad pair | status todo'), 'bad agent and bad pair are warnings');
  const w9 = p.warnings.find((w) => /T-009/.test(w.text));
  ok(w9 && w9.line === SPEC.split('\n').findIndex((l) => l.includes('T-009')) + 1, 'the warning carries the line number of the WHOLE file', w9);
  ok(T('T-007').note === 'touches security', 'an indented line under a task is that task\'s note');
  ok(['T-009', 'T-011', 'T-012', 'T-013'].every((id) => p.ids.includes(id)), 'an unreadable line still holds its id (no task "removed" by a typo)', p.ids);
}

section('5 · duplicate ids');
{
  ok(T('T-004').title === 'Results page', 'the first T-004 wins');
  ok(p.warnings.some((w) => /T-004 is listed twice/.test(w.reason)), 'the second is a warning');
}

section('6 · the checkbox is derived');
{
  ok(T('T-010') && T('T-010').status === 'todo' && T('T-010').checked === true, 'a ticked todo stays todo (status wins)');
  ok(!p.warnings.some((w) => /T-010/.test(w.text)), 'and the mismatch is not a warning');
}

section('7 · caps');
{
  ok(S.SPEC_MAX_BYTES === 64 * 1024 && S.SPEC_MAX_TASKS === 200, '64 KiB and 200 task lines');
  const many = '## Tasks\n' + Array.from({ length: 201 }, (_, i) => `- [ ] T-${String(i + 1).padStart(3, '0')} t | status: todo`).join('\n');
  ok(S.parseSpec(many).taskLines === 201, 'task lines are counted, readable or not, for too-many-tasks');
  const long = S.parseTaskLine(`- [ ] T-001 x | note: ${'n'.repeat(201)}`);
  ok(!long.ok, 'a note over 200 characters is unreadable');
}

section('serialise ↔ parse');
{
  const text = S.serialiseSpec({ project: 'p', version: 3, orchestrator: A, agents: [A, B], saved: '2026-12-14T10:00:00.000Z' }, SPEC);
  const back = S.parseSpec(text, { requireFront: true });
  ok(back.ok && back.front.version === 3 && back.front.orchestrator === A && back.front.project === 'p', 'the server\'s front matter replaces the agent\'s');
  ok((text.match(/^---$/gm) || []).length === 2, 'exactly one front matter block');
  ok(back.tasks.length === p.tasks.length && back.warnings.length === p.warnings.length, 'the body is kept verbatim (same tasks, same warnings)');
  ok(S.removedTaskIds(p, S.parseSpec(SPEC.replace(/^- \[ \] T-006.*$/m, ''))).join() === 'T-006', 'removedTaskIds names a task that vanished');
  ok(S.removedTaskIds(p, S.parseSpec(SPEC.replace('status: in-review | by: antigravity/mac-mini-4b1e | pr: #415', 'status: oops'))).length === 0,
    '…but not one whose line merely became unreadable');
}

section('reports (save_working_state `tasks`)');
{
  const r = S.sanitiseTaskReports([{ id: 'T-004', state: 'in-review', pr: '#1' }, { id: 'T-4', state: 'in-review' }, { id: 'T-005', state: 'merged' }, { id: 'T-004', state: 'blocked' }]);
  ok(r.records.length === 1 && r.notes.length === 1 && /dropped 3/.test(r.notes[0]), 'bad ids, a state a worker cannot report, and a repeat are dropped and named', r);
  ok(r.items[0] === 'T-004 · in-review · #1', 'rendered as one bullet per task');
  const big = S.sanitiseTaskReports(Array.from({ length: 25 }, (_, i) => ({ id: `T-${100 + i}`, state: 'in-progress' })));
  ok(big.records.length === 20 && /over the 20-task cap/.test(big.notes[0]), 'at most 20 per save, the rest named');
}

console.log(`\nPassed: ${passed}   Failed: ${failed}`);
if (failed) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ spec parse green');
