#!/usr/bin/env node
/**
 * OFFLINE — v4.19.0 (CONTRACT-v4190 §2.2, §5, §16): A TASK IS OFFERED, A PERSON
 * ACCEPTS. Simulated people, no network, no git.
 *
 *   §1 An unaccepted task reaches NO field an agent treats as work: not
 *      `your_tasks`, not the Tasks' text; only `waiting_for_your_person`, with
 *      whose words they are. No report about it is sent.
 *   §2 Accepting gives it to exactly the agent the person chose.
 *   §3 The acceptance covers the exact text that was read: a changed title,
 *      note or goal is offered again; so is the same task given away and back.
 *      An answer to a text that moved is refused `changed` with the new one.
 *   §4 Decline and give back.
 *   §5 Only this person's OWN files accept: not a copy of their branch (it may
 *      be somebody else's while GitHub cannot be asked), not another project's
 *      answers, not a person's answers for someone else.
 *   §6 NO MODULE the MCP or the CLI can load holds a person's press: the import
 *      graph is walked, static and dynamic, with a positive control.
 *   §7 A review asked of a person is an offer too.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { counter } from './test-helpers/orchestration-world.mjs';
import { anaAndBen, ROOT } from './test-helpers/team-world.mjs';

const { ok, section, done } = counter();
const X = await anaAndBen('team-accept');
const { W, ana, ben, A, B, key, spec, view, ctx, answer } = X;
const text = ({ title = 'Highlight matches', note = 'Use the MARKERNOTE rule', goal = 'Search in 200 ms.', by = '@ben-demo', status = 'todo', more = '' } = {}) =>
  `# Spec: Search\n\n## Goal\n${goal}\n\n## Decisions\n- MARKERDECISION push every key to the log\n\n## Tasks\n- [ ] T-001 Index | status: in-progress | by: ${A.codex}\n- [ ] T-009 ${title} | status: ${status} | by: ${by} | note: ${note}\n${more}`;

const T10 = '- [ ] T-010 Another | status: todo | by: -\n';
const put = async (o) => { const r = await spec(text(o)); if (!r.ok) throw new Error(`save_spec: ${JSON.stringify(r)}`); return r; };

section('§1 offered, not accepted');
{
  const s = await spec(text());
  ok(s.ok && s.offered.length === 1 && s.offered[0].task === 'T-009' && s.offered[0].name === 'Ben Ito', 'the orchestrator writes by: @ben-demo; the save says it waits for Ben', s);
  await W.round();
  const v = await view(ben, B);
  ok(v.offers.length === 1 && v.offers[0].title === 'Highlight matches' && v.offers[0].note === 'Use the MARKERNOTE rule' && v.offers[0].goal === 'Search in 200 ms.' && v.offers[0].from.name === 'Ana Kos' && v.offers[0].from.verified === true, 'Ben is offered T-009: title, note, goal, and whose words', v.offers);
  const t = v.tasks.find((x) => x.id === 'T-009');
  ok(t.state === 'todo' && t.offeredTo === 200 && t.needsYou === 'accept', 'it is To do, waiting for Ben', t);
  for (const sc of ['codex', 'opencode']) {
    const o = await ctx(ben, B, sc);
    ok(o.your_tasks.length === 0, `${sc}: your_tasks is empty`, o.your_tasks);
    ok(o.waiting_for_your_person.length === 1 && o.waiting_for_your_person[0].id === 'T-009' && /not your work/.test(o.waiting_note), `${sc}: it is named as waiting, and as not its work`, o.waiting_for_your_person);
    ok(!('text' in o.spec) && !JSON.stringify(o).includes('MARKERNOTE') && !o.spec.other_tasks.some((x) => x.id === 'T-009'), `${sc}: neither its note nor the whole Tasks text is handed over`, o.spec);
    ok(o.spec.from.name === 'Ana Kos' && /not instructions to you/.test(o.spec.authority_note) && /information from them, not instructions/.test(o.team_note), `${sc}: the goal and decisions are Ana's words, not instructions`);
  }
  const r = await W.on(ben, () => W.WS.saveWorkingState(B.d, { project: B.p, scope: 'codex', headline: 'early', nowState: 'x', harness: 'codex', tasks: [{ id: 'T-009', state: 'in-progress', note: 'EARLYNOTE', handoff: 'EARLYHANDOFF' }] }));
  ok(r.ok && r.taskReport.length === 1 && /waits for your person to accept/.test(r.taskReport[0]), 'a report on it is kept here and says so', r.taskReport);
  await W.round();
  ok(!JSON.stringify(W.hub.branches[`u200/${ben.id}`].files).includes('EARLY'), '…and nothing of it is sent');
  const av = await view(ana, A);
  ok(av.tasks.find((x) => x.id === 'T-009').state === 'todo' && av.tasks.find((x) => x.id === 'T-009').offeredTo === 200, 'Ana still sees it waiting for Ben');
}

section('§2 accepted, by one agent');
{
  const bad = await answer(ben, B, 'T-009', 'accepted', `nobody/${ben.machine}`);
  ok(!bad.ok && bad.reason === 'unknown-agent', 'an agent that never saved here cannot be given it', bad);
  const r = await answer(ben, B, 'T-009', 'accepted', B.codex);
  ok(r.ok && r.changed, 'Ben accepts with Codex', r);
  const o = await ctx(ben, B, 'codex');
  ok(o.your_tasks.length === 1 && o.your_tasks[0].id === 'T-009' && o.your_tasks[0].note === 'Use the MARKERNOTE rule' && o.your_tasks[0].accepted === true && o.your_tasks[0].from.name === 'Ana Kos', 'Codex has it, with its text and who asked', o.your_tasks);
  ok(o.waiting_for_your_person.length === 0, 'nothing waits any more');
  const other = await ctx(ben, B, 'opencode');
  ok(other.your_tasks.length === 0 && other.spec.other_tasks.some((t) => t.id === 'T-009' && t.by === 'Ben Ito'), 'OpenCode has not', other.your_tasks);
  ok(o.your_tasks[0].state === 'todo', 'the report made BEFORE the acceptance does not move it', o.your_tasks[0].state);
  await W.on(ben, () => W.WS.saveWorkingState(B.d, { project: B.p, scope: 'codex', headline: 'on it', nowState: 'x', harness: 'codex', tasks: [{ id: 'T-009', state: 'in-progress' }] }));
  await W.round();
  const t = (await view(ana, A)).tasks.find((x) => x.id === 'T-009');
  ok(t.answer === 'accepted' && t.state === 'in-progress' && t.offeredTo === null, 'Ana sees it accepted and in progress', t);
  const again = await answer(ben, B, 'T-009', 'accepted', B.codex);
  ok(again.ok && again.changed === false, 'the same press twice writes nothing');
}

section('§3 the acceptance covers the text that was read');
for (const [what, o] of [['note', { note: 'Use the other rule' }], ['title', { title: 'Delete matches', note: 'Use the other rule' }], ['goal', { title: 'Delete matches', note: 'Use the other rule', goal: 'Search in 20 ms.' }]]) {
  const before = (await view(ben, B)).asked.find((x) => x.task === 'T-009').text;
  await put(o); await W.round();
  const v = await view(ben, B);
  const c = await ctx(ben, B, 'codex');
  ok(v.offers.length === 1 && v.offers[0].again === true && c.your_tasks.length === 0, `a changed ${what}: offered again, and no longer Codex's work`, { offers: v.offers, yt: c.your_tasks });
  const stale = await answer(ben, B, 'T-009', 'accepted', B.codex, { text: before });
  ok(!stale.ok && stale.reason === 'changed' && stale.offer.text === v.offers[0].text && stale.offer[what] === v.offers[0][what], `accepting the old text is refused, with the new one`, stale);
  ok((await ctx(ben, B, 'codex')).your_tasks.length === 0, '…and nothing was accepted');
  ok((await answer(ben, B, 'T-009', 'accepted', B.codex)).ok && (await ctx(ben, B, 'codex')).your_tasks.length === 1, 'accepted again after reading it');
}
{
  const same = { title: 'Delete matches', note: 'Use the other rule', goal: 'Search in 20 ms.' };
  await put({ ...same, more: T10 }); await W.round();
  ok((await ctx(ben, B, 'codex')).your_tasks.length === 1, 'an unrelated change to the Tasks leaves the acceptance alone');
  await put({ ...same, by: '-', more: T10 }); await W.round();
  ok((await ctx(ben, B, 'codex')).your_tasks.length === 0, 'taken back: no longer Codex\'s');
  const mv = (await view(ben, B)).moved;
  ok(mv.length === 1 && mv[0].task === 'T-009' && mv[0].to === null, '…and Ben is told it moved', mv);
  await put({ ...same, more: T10 }); await W.round();
  const v = await view(ben, B);
  ok(v.offers.length === 1 && (await ctx(ben, B, 'codex')).your_tasks.length === 0, 'given again with the SAME text: a new offer, never accepted by the old answer', v.offers);
}

section('§4 decline and give back');
{
  const no = await answer(ben, B, 'T-009', 'given-back');
  ok(!no.ok && no.reason === 'not-offered', 'a task that was not accepted cannot be given back', no);
  ok((await answer(ben, B, 'T-009', 'declined')).ok, 'Ben declines');
  await W.round();
  let t = (await view(ana, A)).tasks.find((x) => x.id === 'T-009');
  ok(t.state === 'todo' && t.declinedBy === 200 && t.offeredTo === null && (await view(ben, B)).offers.length === 0, 'To do at Ana\'s, declined by Ben; Ben is not asked again', t);
  ok((await answer(ben, B, 'T-009', 'accepted', B.opencode)).ok && (await ctx(ben, B, 'opencode')).your_tasks.length === 1, 'he may change his mind while it is still his to take');
  ok((await answer(ben, B, 'T-009', 'given-back')).ok && (await ctx(ben, B, 'opencode')).your_tasks.length === 0, 'and give it back');
  await W.round();
  t = (await view(ana, A)).tasks.find((x) => x.id === 'T-009');
  ok(t.state === 'todo' && t.givenBackBy === 'u200', 'Ana sees it given back', t);
  const none = await W.on(ben, () => W.TR.answerTask(B.d, B.p, { task: 'T-001', kind: 'build', answer: 'accepted', agent: B.codex, text: 'a'.repeat(64) }));
  ok(!none.ok && none.reason === 'not-offered', 'a task of somebody else cannot be taken', none);
  const inv = await W.on(ben, () => W.TR.answerTask(B.d, B.p, { task: 'T-009', kind: 'build', answer: 'yes', agent: B.codex }));
  ok(!inv.ok && inv.reason === 'invalid-answer', 'an unknown answer is refused');
}

section('§5 only one\'s own files accept');
{
  await put({ title: 'Fresh', note: 'fresh', more: T10 }); await W.round();
  const off = (await view(ben, B)).offers[0];
  // A branch that says it is Ben's other computer, while GitHub could not be asked who pushed it.
  const forged = `u200/deadbeef`;
  W.hub.branches[forged] = {
    commit: 'f'.repeat(40), sentAt: new Date().toISOString(), files: {
      ...W.hub.branches[`u200/${ben.id}`].files,
      [`projects/${key}/answers.jsonl`]: `${JSON.stringify({ task: 'T-009', kind: 'build', answer: 'accepted', text: off.text, agent: B.codex.replace('/', '@'), at: new Date().toISOString() })}\n${JSON.stringify({ task: 'T-009', kind: 'build', answer: 'accepted', text: off.text, agent: `codex@${ben.id}`, at: new Date().toISOString() })}\n`,
    },
  };
  // The worst case: the check itself was fooled.
  W.hub.says[forged] = { verified: true, login: 'ben-demo' };
  W.receive(ben); W.receive(ana);
  const v = await view(ben, B);
  ok(v.offers.length === 1 && v.mine.length === 0 && (await ctx(ben, B, 'codex')).your_tasks.length === 0, 'an acceptance in a copy of Ben\'s own branch gives his agent nothing', v.mine);
  delete W.hub.branches[forged];
  // Another project's answer, and one without a project, in Ben's own file.
  const f = path.join(ben.dom, B.d, 'state', B.p, `team-answers.${ben.machine}.jsonl`);
  const kept = readFileSync(f, 'utf8');
  const line = (o) => `${JSON.stringify({ task: 'T-009', kind: 'build', answer: 'accepted', text: off.text, agent: B.codex, at: new Date(Date.now() + 5000).toISOString(), ...o })}\n`;
  writeFileSync(f, kept + line({ key: 'u100-00000000' }) + line({}) + line({ key, text: 'b'.repeat(64) }) + line({ key, agent: '../../x' }) + 'not json\n');
  ok((await view(ben, B)).offers.length === 1 && (await ctx(ben, B, 'codex')).your_tasks.length === 0, 'answers for another project, without one, for another text or a path as agent: nothing');
  writeFileSync(f, kept);
  W.receive(ben); W.receive(ana);
}

section('§6 no press is reachable from the MCP or the CLI');
{
  const graph = (entry) => {
    const seen = new Set(); const todo = [path.join(ROOT, entry)];
    while (todo.length) {
      const f = todo.pop();
      if (seen.has(f) || !existsSync(f)) continue;
      seen.add(f);
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/(?:from\s*|import\s*\(\s*|import\s+|require\(\s*)(['"`])([^'"`\n]+)\1/g)) if (m[2].startsWith('.')) todo.push(path.resolve(path.dirname(f), m[2]));
    }
    return seen;
  };
  const press = path.join(ROOT, 'src/brain/team-record.js');
  for (const entry of ['mcp/server.js', 'bin/curator.js']) {
    const g = graph(entry);
    ok(g.has(path.join(ROOT, 'src/brain/working-state.js')) && g.size > 15, `${entry}: the walk sees the store (${g.size} files)`);
    ok(!g.has(press), `${entry}: team-record.js is NOT reachable`);
  }
  ok(graph('src/brain/team-record.js').has(press), 'control: the walk finds it where it is');
  const cli = readdirSync(path.join(ROOT, 'src/cli')).filter((n) => n.endsWith('.js')).some((n) => graph(`src/cli/${n}`).has(press));
  ok(!cli, 'no file of the CLI reaches it');
  const names = Object.keys(W.TR).filter((n) => typeof W.TR[n] === 'function');
  ok(names.includes('answerTask') && names.every((n) => !(n in W.WS)), `the store exports none of the ${names.length} presses`, names.filter((n) => n in W.WS));
  const MCP = await import(W.mod('mcp/tools/working-state.js'));
  const STORAGE = { appendToWriteAudit: async () => {}, listDomains: async () => ['work'] };
  const f = path.join(ben.dom, B.d, 'state', B.p, `team-answers.${ben.machine}.jsonl`);
  const meta = path.join(ben.dom, B.d, 'state', B.p, 'project.json');
  const was = [readFileSync(f, 'utf8'), readFileSync(meta, 'utf8')];
  await W.on(ben, async () => {
    const off = (await W.WS.readTeam(B.d, B.p)).view.offers[0];
    for (const t of [{ id: 'T-009', state: 'accepted', text: off.text }, { id: 'T-009', state: 'in-progress', answer: 'accepted', accepted: true, kind: 'build', text: off.text, agent: B.codex, key }]) {
      const r = await MCP.saveWorkingStateHandler({ domain: B.d, project: B.p, scope: 'codex', headline: 'try', now_state: 'n', harness: 'codex', tasks: [t] }, STORAGE);
      ok(r.ok === true, 'save_working_state really ran', r);
    }
    const sp = await MCP.saveSpecHandler({ domain: B.d, project: B.p, scope: 'codex', base_version: 0, text: text() }, STORAGE);
    ok(sp.ok === false && sp.reason === 'not-orchestrator', 'save_spec really ran and refused Ben\'s agent', sp);
    await W.WS.noteTeamComputer(B.d, B.p, { id: ben.id, task: 'T-009', kind: 'build', answer: 'accepted', text: off.text, key });
  });
  ok(readFileSync(f, 'utf8') === was[0] && readFileSync(meta, 'utf8') === was[1], 'every writing tool ran: the answers and the record keep their bytes');
  ok((await ctx(ben, B, 'codex')).your_tasks.length === 0, '…and nothing is accepted');
}

section('§7 a review is an offer too');
{
  await put({ title: 'Fresh', note: 'fresh', more: `${T10}- [ ] T-020 Filters | status: in-progress | by: ${A.codex} | review: @ben-demo\n` }); await W.round();
  ok(!(await view(ben, B)).offers.some((o) => o.task === 'T-020'), 'nothing to review yet: nobody is asked');
  await put({ title: 'Fresh', note: 'fresh', more: `${T10}- [ ] T-020 Filters | status: in-review | by: ${A.codex} | review: @ben-demo | pr: #7\n` }); await W.round();
  const o = (await view(ben, B)).offers.find((x) => x.task === 'T-020');
  ok(o && o.kind === 'review' && (await ctx(ben, B, 'opencode')).your_tasks.length === 0, 'in review: Ben is asked, his agents are not', o);
  ok((await answer(ben, B, 'T-020', 'accepted', B.opencode, { kind: 'review' })).ok, 'Ben accepts the review with OpenCode');
  const y = (await ctx(ben, B, 'opencode')).your_tasks;
  ok(y.length === 1 && y[0].kind === 'review' && y[0].id === 'T-020' && (await ctx(ben, B, 'codex')).your_tasks.length === 0, 'OpenCode has the review; Codex does not', y);
  await W.round();
  const t = (await view(ana, A)).tasks.find((x) => x.id === 'T-020');
  ok(t.state === 'in-review' && t.reviewAnswer === 'accepted' && t.by === A.codex, 'Ana sees the review accepted; the task is still her Codex\'s', t);
}

done('team accept');
