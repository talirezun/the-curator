#!/usr/bin/env node
// test-handoff-view.js — OFFLINE. v4.19.1 (F52): one handoff read by a person (views/projects/handoff-view.js),
// and the saves' task numbers it draws a task's way from (GET …/saves).
import * as HV from '../src/public/next/views/projects/handoff-view.js';
import * as TT from '../src/public/next/views/projects/tasks.js';
import { readFileSync } from 'node:fs';
const MEM = readFileSync(new URL('../src/public/next/views/memory.js', import.meta.url), 'utf8');
let pass = 0; let fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (x === undefined ? '' : '\n      ' + JSON.stringify(x))); } };
const words = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
// A plain Markdown stand-in: escaped, line by line (the app's own renderer is escape-first too).
const md = (t) => String(t).split('\n').map((l) => '<p>' + l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</p>').join('');
const HASH = '3d9e50d3010aaefb8409dd26e29519deac4a1d2f3be221d0e04f07334c96c86e';
const TEXT = `Lead line.

## Where things stand
Print styles written.

## Firm decisions — do not re-litigate
- One file only

## Traps and dead ends
- Preview keeps old styles

## Next steps
- Fix two lines
- Open the pull request

## Observations (point-in-time)
- 3 files touched — observed 2026-12-16T10:31:02.075Z — recheck: \`git status --short\`

## Open questions
- Which printer?

## My own heading
OWN-WORDS
\`\`\`
## not a heading
\`\`\`

## Tasks
- T-001 · in-progress · written

## Foundations read
- SPEC.md · ${HASH}
`;
const base = { who: 'Codex', mono: 'CX', where: 'Mac mini', when: '3 min ago', text: TEXT, md };
{
  const h = HV.handoffBody(base); const w = words(h.replace(/<details[\s\S]*?<\/details>/g, ''));
  ok((h.match(/<details/g) || []).length === 1 && !w.includes(HASH) && !/2026-12-16T|recheck|git status/.test(w) && !/in-progress/.test(w), 'in sight: no hash, no raw time, no recheck command and no Tasks section');
  ok(/3 files touched/.test(w), 'what was observed stays');
  for (const t of ['Where it stands', 'What comes next', 'What to watch for', 'Open questions', 'Decided', 'My own heading']) ok(w.includes(t), 'its own part: ' + t);
  ok(w.includes('OWN-WORDS') && w.includes('## not a heading'), 'a heading the app does not know keeps its name and text; one inside a code block is text');
  ok(w.indexOf('Where it stands') < w.indexOf('What comes next') && w.indexOf('What comes next') < w.indexOf('What to watch for'), 'the order a person asks in');
  ok((w.match(/Codex/g) || []).length === 1 && (w.match(/Mac mini/g) || []).length === 1 && (w.match(/3 min ago/g) || []).length === 1, 'agent, computer and time are said once');
  ok((h.match(/data-prj-act="handoff-whole"/g) || []).length === 1, 'the whole text is one press away');
  const p = HV.handoffBody({ ...base, forAgents: 'Its state comes from the plan.' });
  ok(/<details[^>]*data-fold-key="prj-for-agents"/.test(p) && !/data-fold-key="prj-for-agents" open/.test(p) && words(p).includes(HASH) && /recheck: `git status/.test(words(p)), 'they are one press away, in one closed fold');
  for (const pro of [false, true]) {
    const all = words(HV.handoffBody({ ...base, pro, whole: true }));
    const lost = TEXT.split('\n').map((l) => l.trim()).filter((l) => l && !all.includes(l.replace(/\s+/g, ' ')));
    ok(lost.length === 0 && /Back to its parts/.test(all), 'the whole handoff is complete, word for word (' + (pro ? 'Pro' : 'Simple') + ')', lost);
  }
}
{
  const long = 'A sentence with `a. b` in it. '.repeat(80).trim();
  const [a, b] = HV.cutLong(long);
  ok(a.length < 1000 && b && (a + ' ' + b).replace(/\s+/g, ' ') === long && (a.match(/`/g) || []).length % 2 === 0, 'a long part is cut after a sentence, outside code marks, and nothing is lost');
  ok(HV.cutLong('short')[1] === '' && HV.cutLong('```\n' + 'x\n'.repeat(900) + '```')[1] === '', 'a short part and a code block are never cut');
  const h = HV.handoffBody({ ...base, text: '## Where things stand\n' + long });
  ok(/Show the rest/.test(words(h)) && words(h).split('A sentence with').length - 1 === 80, 'the rest is one press away, in the same card');
}
{
  const evil = '<img src=x onerror=alert(1)>';
  const h = HV.handoffBody({ who: evil, where: evil, when: evil, mono: 'CX', say: evil, need: { title: evil, icon: 'choice', say: evil, sub: evil }, facts: [{ icon: 'git', title: evil, sub: evil }], text: '## ' + evil + '\n' + evil, md, note: evil, trail: [{ key: 'e1', mono: 'CX', title: evil, when: evil }], forAgents: evil, pro: true });
  ok(!/<img/.test(h), 'nothing in a handoff becomes markup');
}
{
  const s = (min, stream, tasks, x = {}) => ({ at: new Date(1e12 - min * 6e4).toISOString(), stream, machine: 'm', headline: stream + min, tasks, ...x });
  const saves = [s(3, 'ag', [{ id: 'T-004', state: 'in-progress' }]), s(40, 'ag', [{ id: 'T-004', state: 'in-progress' }]), s(60, 'cc', [{ id: 'T-004' }], { kind: 'spec', version: 3 }), s(90, 'ag', [{ id: 'T-009', state: 'in-progress' }]),
    s(120, 'cx', [{ id: 'T-004', state: 'released' }]), s(150, 'cx', [{ id: 'T-004', state: 'in-progress' }]), { at: new Date(1e12).toISOString(), stream: 'x', machine: 'm', headline: 'no tasks' }];
  const o = { key: (x) => 'e' + saves.indexOf(x), mono: () => 'CX', when: () => '', skipAt: saves[0].at };
  const w = HV.taskTrail(saves, { id: 'T-004', byAgent: 'ag/m' }, o);
  ok(w.trail.map((x) => x.title).join('|') === 'ag40|Changed in plan 3|Given back: cx120|cx150', 'the way of a task: its saves and the plans that changed it, newest first, without the one shown above', w.trail);
  ok(w.startedAt === saves[1].at && HV.taskTrail(saves, { id: 'T-004', byAgent: 'cx/m' }, o).startedAt === null, 'started = the first report of the agent that has it, since it was last given back');
  ok(w.trail[0].key === 'e1', 'each line opens its own save');
}
{
  const t = (x) => ({ id: 'T-001', title: 'Chips', by: 'Codex · Mac mini', byAgent: 'codex/m', source: 'report', needs: [], after: [], ...x });
  const resp = (task) => ({ on: true, orchestration: { orchestrator: { agent: 'cc/a', name: 'Claude Code · MacBook Pro' }, agents: [{ agent: 'codex/m', name: 'Codex · Mac mini', harness: 'codex' }] }, spec: { present: true, version: 4 }, tasks: [task], needsYou: task.needsYou || task.state === 'blocked' ? ['T-001'] : [] });
  const draw = (task, o = {}) => { const r = resp(task); return TT.taskDrawerParts(TT.tasksModel(r, {}), 'T-001', { resp: r, md, ...o }); };
  const ask = draw(t({ state: 'blocked', reportNote: 'Keep the names?' }));
  ok(/^Your answer is needed Keep the names\?/.test(words(ask.body)) && /is-need/.test(ask.body) && ask.footer.end.filter((b) => b.kind === 'primary').length === 1 && (words(ask.body).match(/Keep the names\?/g) || []).length === 1, 'a question stands first, once, with one primary press', words(ask.body));
  const mg = draw(t({ state: 'in-review', needsYou: 'merge', merge: 'you', note: 'touches security', pr: { label: '#52', url: 'https://github.com/a/b/pull/52' }, review: 'Claude Code · MacBook Pro' }));
  ok(/^You merge this one It touches security\. Claude Code is asked to review it: look there first\./.test(words(mg.body)) && mg.footer.end[0].label === 'Open #52', 'a merge that waits for you: why, who reviewed it, and the pull request', words(mg.body));
  const noUrl = t({ state: 'in-review', needsYou: 'merge', pr: { label: '#2', url: null }, review: 'Claude Code · MacBook Pro' });
  const nu = draw(noUrl); const nd = TT.tasksModel(resp(noUrl), {}).needs[0];
  ok(nu.footer.end.length === 0 && nd.fix.act === 'task-open' && /if \(act === 'task-open'\) \{ showPrjDrawer\(\{ kind: 'task'/.test(MEM), 'F56: without an address, "Open T-001" opens the task, and does not stand inside its own drawer');
  ok(!/reviewed/.test(words(nu.body) + nd.detail) && /is asked to review it/.test(nd.detail), 'F57: who is asked to review is never said to have reviewed', nd.detail);
  const on = draw(t({ state: 'in-progress', reportNote: 'Half done' }));
  ok(!/is-need/.test(on.body) && /Half done/.test(on.body) && !/Its state comes from/.test(words(on.body.replace(/<details[\s\S]*?<\/details>/g, ''))) && /Its state comes from the agent’s own report\. Plan version 4/.test(words(on.body)), 'in progress: the report; where the state comes from is in the fold only');
  ok(draw(t({ id: 'T-001', state: 'todo' })) && TT.taskDrawerParts(TT.tasksModel(resp(t({ state: 'todo' })), {}), 'T-404', {}) === null, 'a task that is gone has no drawer');
}
console.log((fail ? '\n✗' : '\n✓') + ' test-handoff-view: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
