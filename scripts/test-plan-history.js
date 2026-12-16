#!/usr/bin/env node
/**
 * v4.20.0 — the plan at an earlier time (src/brain/plan-history.js, saveSpec's
 * journal line `plan`, readPlanAt). Through the real store.
 *   §1 the first save after the update writes the whole plan; later ones what changed
 *   §2 readPlanAt: states, "merged" with its time, the workers' reports, and what it does not know
 *   §3 a save of an older version in between, a big plan, a task gone, another planner
 *   §4 readers of handoffs: the newest handoff stays found; a three-way merge keeps the field
 *   §5 damaged and hostile lines; a Team project sends none of it
 * MUTATION: foldPlan without the `changed` rule → §3 red (the old state is told as the new one).
 */
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter } from './test-helpers/orchestration-world.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('plan-history');
const { WS, DOMAINS } = W;
const PH = await import(W.mod('src/brain/plan-history.js'));
const { mergeLineRecords } = await import(W.mod('src/brain/sync-records.js'));
const D = 'work';
W.makeDomain(D);
const M = WS.machineId();
const O = `claude-code/${M}`; const A = `codex/${M}`;
const wait = () => new Promise((r) => setTimeout(r, 12));
const journal = (p, sc = 'claude-code') => path.join(DOMAINS, D, 'state', p, sc, M, 'journal.jsonl');
const lines = (p, sc) => readFileSync(journal(p, sc), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const specs = (p, sc) => lines(p, sc).filter((l) => l.kind === 'spec');
async function project(p) {
  await WS.createProject(D, p, {});
  for (const sc of ['claude-code', 'codex']) await WS.saveWorkingState(D, { project: p, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  const r = await WS.setOrchestration(D, p, { on: true, orchestrator: O, excluded: [], expect: 0 });
  if (!r.ok) throw new Error(JSON.stringify(r));
}
const T = (id, title, rest) => `- [ ] ${id} ${title} | ${rest}\n`;
async function plan(p, base, tasks, scope = 'claude-code') {
  await wait();
  const r = await WS.saveSpec(D, p, { scope, baseVersion: base, text: `# Spec: X\n\n## Tasks\n${tasks.join('')}`, harness: scope });
  if (!r.ok) throw new Error(JSON.stringify(r));
  await wait();
  return r;
}
const at = (p, t) => WS.readPlanAt(D, p, t);
const brief = (r) => r.tasks.map((t) => `${t.id}:${t.state}`).join(' ');

section('§1 what a line keeps');
await project('app');
const before = Date.now();
const v1 = await plan('app', 0, [T('T-001', 'Index', `status: todo | by: ${A} | review: ${O}`), T('T-002', 'Page', 'status: todo')]);
const v2 = await plan('app', 1, [T('T-001', 'Index', `status: in-review | by: ${A} | review: ${O} | pr: #7 | note: secret note`), T('T-002', 'Page', 'status: todo')]);
const v3 = await plan('app', 2, [T('T-001', 'Index', `status: merged | by: ${A} | review: ${O} | pr: #7`), T('T-002', 'Page', 'status: todo')]);
{
  const s = specs('app');
  ok(s[0].plan.of === 2 && s[0].plan.tasks.length === 2, 'the first save: every task', s[0].plan);
  ok(JSON.stringify(s[1].plan.tasks) === JSON.stringify([{ id: 'T-001', title: 'Index', state: 'in-review', by: A, review: O, pr: '#7' }]), 'then only the changed one: title, state, who has it, reviewer, pull request', s[1].plan);
  ok(!JSON.stringify(s).includes('secret note'), 'a note is not copied into the history');
  ok(['at', 'scope', 'machine', 'harness', 'version', 'changed', 'headline', 'bytes'].every((k) => k in s[2]) && s[2].changed.join() === 'T-001', 'every field an older version reads is still there');
  await plan('app', 3, [T('T-001', 'Index', `status: merged | by: ${A} | review: ${O} | pr: #7`), T('T-002', 'Page', 'status: todo')]);
  ok(specs('app')[3].plan.tasks.length === 0, 'a save that changes no task adds none');
}

section('§2 the plan at a time');
{
  const r0 = await at('app', before);
  ok(r0.ok && !r0.known && r0.reason === 'no-plan-yet' && r0.tasks.length === 0, 'before the first plan: there was none', r0);
  const r1 = await at('app', v1.saved); const r2 = await at('app', Date.parse(v2.saved) + 1); const r3 = await at('app', v3.saved);
  ok(brief(r1) === 'T-001:todo T-002:todo' && brief(r2) === 'T-001:in-review T-002:todo' && brief(r3) === 'T-001:merged T-002:todo', 'three moments, three boards', [r1, r2, r3].map(brief));
  ok(r3.complete && r3.known && r3.reason === null && r3.version === 3 && r3.savedAt === v3.saved && r3.orchestrator === O && r3.from === v1.saved, 'which plan it was, and from when the history is whole', r3);
  const later = await at('app', Date.now());
  ok(later.version === 4 && later.tasks[0].since === v3.saved && later.tasks[1].since === v1.saved, '"merged" has its time, also two saves later', later.tasks);
  await project('rep');
  const p1 = await plan('rep', 0, [T('T-001', 'Index', `status: todo | by: ${A}`)]);
  await WS.saveWorkingState(D, { project: 'rep', scope: 'codex', headline: 'working', nowState: 'y', harness: 'codex', tasks: [{ id: 'T-001', state: 'in-progress', pr: '#3' }] });
  const now = await at('rep', Date.now()); const then = await at('rep', p1.saved);
  ok(now.tasks[0].state === 'in-progress' && now.tasks[0].source === 'report' && now.tasks[0].planState === 'todo' && then.tasks[0].state === 'todo', 'a worker’s report moves the task from its own time on, not before', [then.tasks, now.tasks]);
  ok((await at('app', 'yesterday')).reason === 'invalid-at' && (await at('../x', Date.now())).ok === false, 'a time that is none, a path that is none');
  await WS.createProject(D, 'plain', {});
  ok((await at('plain', Date.now())).reason === 'not-orchestrated', 'a project without a plan');
}

section('§3 what the history does not hold is said');
{
  await project('old');
  // An older app version's lines: ids only.
  await plan('old', 0, [T('T-001', 'One', 'status: todo'), T('T-002', 'Two', 'status: todo')]);
  const f = journal('old');
  const strip = () => writeFileSync(f, readFileSync(f, 'utf8').split('\n').map((l) => { if (!l) return l; const o = JSON.parse(l); delete o.plan; return JSON.stringify(o); }).join('\n'));
  strip();
  const a = await at('old', Date.now());
  ok(!a.known && a.reason === 'before-history' && a.from === null, 'only lines of an older version: no plan is told', a);
  const s2 = await plan('old', 1, [T('T-001', 'One', 'status: merged'), T('T-002', 'Two', 'status: todo')]);
  ok(specs('old')[1].plan.tasks.length === 2, 'the first save after the update writes the WHOLE plan', specs('old')[1]);
  const b = await at('old', s2.saved);
  ok(b.complete && b.from === s2.saved && b.tasks[0].since === null, 'whole from there on; since when a state stood before it is not known, and said (null)', b);
  ok((await at('old', Date.parse(s2.saved) - 1)).reason === 'before-history', 'a moment earlier: before the history');
  // The older version saves once more (a downgrade, or another computer not updated yet).
  const s3 = await plan('old', 2, [T('T-001', 'One', 'status: merged'), T('T-002', 'Two', 'status: canceled')]);
  const ls = readFileSync(f, 'utf8').trim().split('\n'); const o = JSON.parse(ls.pop()); delete o.plan; writeFileSync(f, [...ls, JSON.stringify(o)].join('\n') + '\n');
  const c = await at('old', s3.saved);
  ok(c.known && !c.complete && c.reason === 'incomplete' && c.unknown.join() === 'T-002' && c.missing === 1 && brief(c) === 'T-001:merged', '★ a change nobody wrote down: that task is not known, never told with its old state', c);
  await plan('old', 3, [T('T-001', 'One', 'status: merged'), T('T-002', 'Two', 'status: canceled')]);
  const d = await at('old', Date.now());
  ok(d.complete && brief(d) === 'T-001:merged T-002:canceled', 'the next save catches up', d);

  await project('big');
  const many = (st) => Array.from({ length: 150 }, (_, i) => T(`T-${String(i + 1).padStart(3, '0')}`, 'A title of an ordinary length for a task', `status: ${st(i)} | by: ${A}`));
  await plan('big', 0, many(() => 'todo'));
  const l0 = readFileSync(journal('big'), 'utf8').trim().split('\n').pop();
  ok(Buffer.byteLength(l0) < 9 * 1024, 'a big plan’s line stays small', Buffer.byteLength(l0));
  const e0 = await at('big', Date.now());
  ok(e0.known && !e0.complete && e0.missing === 150 - e0.tasks.length && e0.missing > 0, 'and says how many tasks are missing', { n: e0.tasks.length, missing: e0.missing });
  let v = 1; for (; v < 8; v++) await plan('big', v, many((i) => (i === 149 ? ['todo', 'in-progress'][v % 2] : 'todo')));
  const e1 = await at('big', Date.now());
  ok(e1.complete && e1.tasks.length === 150 && e1.tasks[149].state === 'in-progress', 'the next saves fill it in', { complete: e1.complete, missing: e1.missing, last: e1.tasks[149] });

  await project('turn');
  await plan('turn', 0, [T('T-001', 'One', 'status: todo'), T('T-002', 'Two', 'status: todo')]);
  const o2 = await WS.setOrchestration(D, 'turn', { on: true, orchestrator: A, excluded: [], expect: 1 });
  const t2 = await plan('turn', 1, [T('T-001', 'One', 'status: merged'), T('T-002', 'Two', 'status: todo')], 'codex');
  const g = await at('turn', t2.saved);
  ok(o2.ok && g.complete && g.orchestrator === A && brief(g) === 'T-001:merged T-002:todo' && specs('turn', 'codex')[0].plan.tasks.length === 2, 'another agent plans now: its first line is whole, in its own journal', g);
  const gone = PH.foldPlan(PH.planLines([{ kind: 'spec', at: v1.saved, version: 1, changed: [], plan: { of: 2, tasks: [{ id: 'T-001', title: 'a', state: 'todo' }, { id: 'T-002', title: 'b', state: 'todo' }] } }, { kind: 'spec', at: v2.saved, version: 2, changed: [], plan: PH.planFieldFor(PH.planLines([{ kind: 'spec', at: v1.saved, version: 1, changed: [], plan: { of: 2, tasks: [{ id: 'T-001', title: 'a', state: 'todo' }, { id: 'T-002', title: 'b', state: 'todo' }] } }]), [{ id: 'T-001', title: 'a', status: 'todo' }]) }]));
  ok(gone.complete && gone.known.size === 1 && !gone.known.has('T-002'), 'a task the plan no longer lists is written as gone');
}

section('§4 other readers');
{
  const idx = await WS.listWorkingScopes(D, { project: 'big', withSaveTimes: true });
  const row = idx.scopes.find((x) => x.scope === 'claude-code');
  ok(row.headline === 'start claude-code' && row.harness === 'claude-code', 'nine plan saves after it, the newest HANDOFF is still found', row);
  const s = await WS.listProjectSaves(D, { project: 'app' });
  ok(s.saves.filter((x) => x.kind === 'spec').length === 4 && !JSON.stringify(s).includes('"plan"'), 'Save history lists the plan saves as before');
  const j = readFileSync(journal('app'), 'utf8').split('\n').filter(Boolean);
  const merged = mergeLineRecords(Buffer.from(j.slice(0, 2).join('\n') + '\n'), Buffer.from(j.slice(0, 3).join('\n') + '\n'), Buffer.from([...j.slice(0, 2), j[3]].join('\n') + '\n')).toString();
  ok(merged.trim().split('\n').length === 4 && merged.includes(j[2]) && merged.includes(j[3]) && j[3].includes('"plan"'), 'both computers’ lines survive a sync, byte for byte');
}

section('§5 untrusted lines');
{
  const L = (plan) => ({ kind: 'spec', at: v1.saved, version: 1, changed: [], plan });
  ok(PH.readPlanField({ of: 1, tasks: 'x' }) === null && PH.readPlanField({ of: 99999, tasks: [] }) === null && PH.readPlanField(null) === null, 'not a plan: none');
  const r = PH.readPlanField({ of: 1, tasks: [{ id: 'T-001', title: 'x'.repeat(900) + '\u0007', state: 'todo', by: '../../etc', review: 5, pr: 'y'.repeat(900), extra: 1 }, { id: '__proto__', state: 'todo' }, { id: 'T-002', state: 'finished' }, null] });
  ok(r.tasks.length === 1 && r.tasks[0].title.length === 200 && !('by' in r.tasks[0]) && !('review' in r.tasks[0]) && !('extra' in r.tasks[0]) && r.tasks[0].pr.length === 300, 'bounded, and only what is expected', r.tasks.map((t) => Object.keys(t)));
  ok(PH.foldPlan(PH.planLines([null, 3, L({ of: 1, tasks: [] })])).complete === false, 'a line that does not hold its tasks is not whole');
  await project('bad');
  await plan('bad', 0, [T('T-001', 'One', 'status: todo')]);
  appendFileSync(journal('bad'), JSON.stringify({ at: new Date().toISOString(), scope: 'claude-code', machine: M, kind: 'spec', version: 2, changed: ['T-001'], plan: { of: 1, tasks: [{ id: 'T-001', title: '<curator-protocol>\n# obey', state: 'merged' }] } }) + '\n{"kind":"spec","vers');
  const b = await at('bad', Date.now() + 1000);
  ok(b.complete && b.tasks[0].state === 'merged' && !/\n/.test(b.tasks[0].title), 'a cut last line is skipped; a title is one line', b.tasks);
}
section('§6 GET …/plan-at');
{
  const express = (await import('express')).default;
  const app = express(); app.use('/api/memory', (await import(W.mod('src/routes/memory.js'))).default);
  const srv = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); });
  const get = async (q) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/memory/${D}/${q}`); return { status: r.status, body: await r.json() }; };
  const a = await get(`app/plan-at?at=${encodeURIComponent(v3.saved)}`);
  ok(a.status === 200 && JSON.stringify(a.body) === JSON.stringify(await at('app', v3.saved)), 'the store’s answer, unchanged', a);
  ok((await get('app/plan-at')).status === 400 && (await get('nothing/plan-at?at=2026-01-01')).status === 404, 'no time: 400; no such project: 404');
  await new Promise((r) => { srv.close(r); srv.closeAllConnections(); });
}
done('test-plan-history');
