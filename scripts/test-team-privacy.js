#!/usr/bin/env node
/**
 * OFFLINE — v4.19.0 (CONTRACT-v4190 §2.6, §3, §16): WHAT LEAVES A COMPUTER.
 *
 * Ana and Ben each carry a marker word in every place that is theirs alone: the
 * brief, a full handoff, its headline, its journal, a foundation, a wiki page,
 * another project, the name of a work stream, the model, the hostname, the
 * machine name, the install id and a folder path. The bytes that would be
 * pushed hold NONE of them, while the text written for the team does arrive
 * (positive control). Every file is on the closed list, every JSON object has
 * exactly the allowed fields, and the same state gives the same bytes.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { counter } from './test-helpers/orchestration-world.mjs';
import { anaAndBen } from './test-helpers/team-world.mjs';

const { ok, section, done } = counter();
const X = await anaAndBen('team-privacy');
const { W, ana, ben, A, B, key, spec, view, answer } = X;
const P = `projects/${key}/`;

/** Everything private of one computer, each place with its own marker. */
async function plant(c, o, scope, tag) {
  await W.on(c, async () => {
    const b = await W.WS.saveProjectBriefText(o.d, o.p, `# p\n\n## Goal\n\n${tag}BRIEF\n`);
    const f = await W.WS.saveFoundation(o.d, o.p, { slug: 'architecture.md', role: 'architecture', text: `# Arch\n\n${tag}FOUNDATION\n` });
    writeFileSync(path.join(c.dom, o.d, 'wiki', 'index.md'), `# Index\n\n${tag}WIKI\n`);
    await W.WS.createProject(o.d, `${tag.toLowerCase()}otherproject`, {});
    const s = await W.WS.saveWorkingState(o.d, {
      project: o.p, scope, harness: 'codex', model: `${tag}MODEL`, headline: `${tag}HEADLINE`, nowState: `${tag}NOWSTATE`, nextSteps: [`${tag}NEXT`], decisions: [`${tag}DECISION`],
      traps: [`${tag}TRAP`], openQuestions: [`${tag}QUESTION`], observations: [`${tag}OBSERVATION`],
      tasks: [{
        id: 'T-009', state: 'in-review', pr: `https://internal.example/${tag}PRHOST/7`,
        note: `TEAMNOTE see /Users/${tag}USER/${tag}FOLDER/x.js on ${c.hostname}`,
        handoff: `TEAMHANDOFF done in ~/${tag}HOMEDIR/app and "C:\\Users\\${tag}WIN DIR\\app", saved by codex/${c.machine} (${c.machine.split('-').pop()}).`,
      }],
    });
    if (!b.ok || !f.ok || !s.ok) throw new Error(JSON.stringify([b, f, s]));
  });
}

section('the marks are set, the team works');
const sp = await spec(`# Spec: Search\n\n## Goal\nTEAMGOAL fast, see /Users/ANAUSER/ANAFOLDER/plan.md\n\n## Decisions\n- TEAMDECISION by claude-code/${ana.machine}\n\n## Tasks\n- [ ] T-001 Index on ${ana.machine} | status: in-progress | by: ${A.codex} | owner: ANAEXTRA\n- [ ] T-009 TEAMTITLE | status: todo | by: @ben-demo | note: TEAMTASKNOTE\n- [ ] T-011 ANAUNREADABLE | status: wat\n\n## Changelog\nANACHANGELOG by claude-code/${ana.machine}\n\n## Private thoughts\nANASECTION\n`);
ok(sp.ok && sp.warnings.length === 1, 'Ana\'s agent saves the Tasks', sp);
await W.round();
ok((await answer(ben, B, 'T-009', 'accepted', B.codex)).ok, 'Ben accepts');
await plant(ben, B, 'codex', 'BEN');
await plant(ana, A, 'anasecretstream', 'ANA');
// Her own agents' task, with a handoff from the agent that has it.
await W.on(ana, () => W.WS.saveWorkingState(A.d, { project: A.p, scope: 'codex', harness: 'codex', headline: 'ANAHEADLINE2', nowState: 'ANANOW2', tasks: [{ id: 'T-001', state: 'in-progress', pr: '#12', handoff: 'TEAMHANDOFF1 index half done' }] }));
const r1 = await W.send(ana); const r2 = await W.send(ben);
ok(r1.ok && r1.sent && r2.ok && r2.sent, 'both send', [r1.reason, r2.reason]);
W.receive(ana); W.receive(ben);

section('no private word, name, path or number is in the pushed bytes');
{
  // v4.24.1: the same words stand in the day file of the kept handoffs too.
  const dir = path.join(ana.dom, A.d, 'state', A.p, 'handoffs'); const names = readdirSync(dir);
  ok(names.some((n) => readFileSync(path.join(dir, n), 'utf8').includes('ANANOWSTATE')), '(her words are in the kept handoffs)', names);
  ok(!Object.values(W.hub.branches).some((x) => Object.keys(x.files).some((p) => names.some((n) => p.endsWith(n)))), 'no file of the kept handoffs is sent');
}
const all = Object.entries(W.hub.branches).flatMap(([b, x]) => Object.entries(x.files).map(([p, t]) => ({ b, p, t })));
const bytes = all.map((f) => `${f.p}\n${f.t}`).join('\n');
const PRIVATE = ['BRIEF', 'FOUNDATION', 'WIKI', 'otherproject', 'MODEL', 'HEADLINE', 'NOWSTATE', 'NEXT', 'DECISION', 'TRAP', 'QUESTION', 'OBSERVATION', 'PRHOST', 'USER', 'FOLDER', 'HOMEDIR', 'WIN'];
for (const tag of ['ANA', 'BEN']) {
  const hit = PRIVATE.filter((w) => bytes.toLowerCase().includes(`${tag}${w}`.toLowerCase()));
  ok(hit.length === 0, `${tag}: none of ${PRIVATE.length} markers`, hit);
}
for (const c of [ana, ben]) {
  for (const [what, v] of [['machine name', c.machine], ['hostname', c.hostname], ['hostname without .local', c.hostname.replace('.local', '')], ['install id', c.machine.split('-').pop()]]) {
    const at = all.filter((f) => f.t.toLowerCase().includes(v.toLowerCase()));
    // member.json carries the NAME the person gave the computer; here it equals the hostname, as the person was shown.
    const bad = at.filter((f) => !(what.startsWith('hostname') && f.p === 'member.json'));
    ok(bad.length === 0, `${c.who.name}: the ${what} is nowhere`, bad.map((f) => [f.p, f.t.slice(0, 200)]));
  }
}
for (const w of ['anasecretstream', 'ANACHANGELOG', 'ANASECTION', 'ANAUNREADABLE', 'ANAEXTRA', 'ANANOW2', B.d, B.p]) ok(!bytes.includes(w), `"${w}" is not sent`);
for (const w of ['TEAMGOAL', 'TEAMDECISION', 'TEAMTITLE', 'TEAMTASKNOTE', 'TEAMNOTE', 'TEAMHANDOFF done', 'TEAMHANDOFF1 index']) ok(bytes.includes(w), `control: "${w}", written for the team, is sent`);

{
  // v4.20.0: the plan's history in Ana's journal (control) stays in the journal.
  const j = readFileSync(path.join(ana.dom, A.d, 'state', A.p, 'claude-code', ana.machine, 'journal.jsonl'), 'utf8');
  ok(/"plan":\{"of":\d+,"tasks":\[\{"id":"T-001"/.test(j) && /"goal":"[^"]*TEAMGOAL/.test(j) && !/"plan"|"of":|goalCut/.test(bytes), 'the plan’s history, its goals included, is kept here and not sent');
}

section('a closed list of files and fields');
ok(all.every((f) => W.TV.matchTeamPath(f.p)), 'every path is on the closed list', all.map((f) => f.p));
const bf = W.hub.branches[`u200/${ben.id}`].files; const af = W.hub.branches[`u100/${ana.id}`].files;
ok(JSON.stringify(Object.keys(bf).sort()) === JSON.stringify(['format.json', 'member.json', `${P}answers.jsonl`, `${P}me.json`, `${P}reports.json`, `${P}tasks/T-009.md`]), 'Ben sends no Tasks and no record', Object.keys(bf));
ok(af[`${P}team.json`] && af[`${P}SPEC.md`], 'Ana sends both');
const keysOf = (t) => Object.keys(JSON.parse(t)).sort().join();
ok(keysOf(bf['format.json']) === 'app,v' && keysOf(bf['member.json']) === 'computer,name', 'format and member fields');
ok(keysOf(bf[`${P}me.json`]) === 'agents,joinedAt,leftAt,share' && JSON.parse(bf[`${P}me.json`]).agents.every((a) => Object.keys(a).sort().join() === 'id,label,lastSaved' && /:\d0:00\.000Z$/.test(a.lastSaved)), 'me: agents by harness, times rounded to ten minutes', bf[`${P}me.json`]);
ok(JSON.parse(bf[`${P}reports.json`]).every((x) => Object.keys(x).sort().join() === 'agent,at,note,pr,state,task' && x.pr === null), 'a report; a link outside github.com/…/pull is dropped', bf[`${P}reports.json`]);
ok(bf[`${P}answers.jsonl`].trim().split('\n').every((l) => Object.keys(JSON.parse(l)).sort().join() === 'agent,answer,at,kind,task,text' && JSON.parse(l).agent === `codex@${ben.id}`), 'an answer names the agent by harness and the computer by its number', bf[`${P}answers.jsonl`]);
ok(/by: codex@[0-9a-f]{8}/.test(af[`${P}SPEC.md`]) && af[`${P}SPEC.md`].includes(`by: codex@${ana.id}`) && /^orchestrator: claude-code@/m.test(af[`${P}SPEC.md`]), 'the Tasks name Ana\'s agents the same way', af[`${P}SPEC.md`]);
ok(!Object.keys(bf).some((p) => /current|journal|project\.md|foundations|wiki/.test(p)), 'no handoff, journal, brief or document is a file there');

section('the hash covers the same words on both sides');
{
  const t = (await view(ana, A)).tasks.find((x) => x.id === 'T-009');
  ok(t.answer === 'accepted' && t.state === 'in-review' && t.teamHandoff && t.teamHandoff.text.startsWith('TEAMHANDOFF done'), 'Ana, whose own file still has the path in the goal, sees Ben\'s acceptance', { a: t.answer, s: t.state, h: t.teamHandoff });
}

section('the same state gives the same bytes');
for (const c of [ana, ben]) { const r = await W.send(c); ok(r.ok && r.sent === false, `${c.who.name}: nothing to send`, r.reason); }

section('"Don\'t send" keeps the short handoffs here, the states still go');
{
  const v = await W.on(ben, () => W.WS.readTeam(B.d, B.p));
  ok((await W.on(ben, () => W.TR.setTeamShare(B.d, B.p, { handoffs: false, expect: v.version }))).ok, 'Ben stops sharing');
  await W.send(ben);
  const f = W.hub.branches[`u200/${ben.id}`].files;
  ok(!Object.keys(f).some((p) => p.includes('/tasks/')) && f[`${P}reports.json`] && JSON.parse(f[`${P}me.json`]).share.handoffs === false, 'no handoff file; the report is there', Object.keys(f));
  const pv = await W.on(ben, () => W.WS.teamPreview(B.d, B.p));
  ok(pv.ok && pv.files.length && pv.files.every((x) => f[x.path] === x.text), 'the preview is the sent text, verbatim');
}

section('a short handoff is trimmed and said, never refused; long scripts fit the file');
{
  const r = await W.on(ben, () => W.WS.saveWorkingState(B.d, { project: B.p, scope: 'codex', harness: 'codex', headline: 'long', nowState: 'n', tasks: [{ id: 'T-009', state: 'in-review', handoff: '漢'.repeat(9000) }] }));
  ok(r.ok && r.taskHandoffs[0].trimmed === true && r.notes.some((n) => /short handoff for T-009.*truncated/.test(n)), 'trimmed, with a note', { h: r.taskHandoffs, n: r.notes });
  const j = await W.on(ben, () => W.WS.readWorkingState(B.d, { project: B.p, scope: 'codex' }));
  ok(j.ok && !JSON.stringify(j.journal).includes('漢漢漢'), 'it is in its own file, never in the journal');
  const v = await W.on(ben, () => W.WS.readTeam(B.d, B.p));
  await W.on(ben, () => W.TR.setTeamShare(B.d, B.p, { handoffs: true, expect: v.version }));
  const s = await W.send(ben);
  ok(s.ok && s.files.every((f) => Buffer.byteLength(f.text) <= W.TV.teamFileCap(W.TV.matchTeamPath(f.path).kind)), 'the branch stays within its caps', s.reason);
}

section('the result of a review: six fields, and no word the reviewer wrote');
{
  const asked = await spec(`## Goal\ng\n\n## Tasks\n- [ ] T-001 Index | status: canceled | by: ${A.codex}\n- [ ] T-009 TEAMTITLE | status: canceled | by: @ben-demo\n- [ ] T-011 Old | status: canceled\n- [ ] T-012 Reviewed | status: in-review | by: ${A.codex} | review: @ben-demo | pr: #12\n`);
  ok(asked.ok, 'Ana asks Ben for a review', asked);
  await W.round();
  ok((await answer(ben, B, 'T-012', 'accepted', B.opencode, { kind: 'review' })).ok, 'Ben accepts it');
  await W.on(ben, () => W.WS.saveWorkingState(B.d, { project: B.p, scope: 'opencode', harness: 'opencode', headline: 'BENHEADLINE3', nowState: 'BENNOW3', tasks: [{ id: 'T-012', review: 'changes-requested', of: null, commit: 'ABCDEF1', note: 'BENREVIEWNOTE /Users/BENUSER/x', pr: 'https://internal.example/BENPRHOST/7' }] }));
  await W.send(ben);
  const f = W.hub.branches[`u200/${ben.id}`].files; const r = JSON.parse(f[`${P}reports.json`]).filter((x) => 'review' in x);
  ok(r.length === 1 && Object.keys(r[0]).sort().join() === 'about,agent,at,commit,review,task', 'exactly: task, agent, review, commit, about, at', r);
  ok(r[0].task === 'T-012' && r[0].agent === 'opencode' && r[0].review === 'changes-requested' && r[0].commit === 'abcdef1' && /^[0-9a-f]{64}$/.test(r[0].about) && r[0].at === new Date(r[0].at).toISOString(), 'each a checked value', r[0]);
  ok(!/BENREVIEWNOTE|BENUSER|BENPRHOST|BENHEADLINE3|BENNOW3/.test(Object.entries(f).map((x) => x.join('\n')).join('\n')), 'the note, the address and the handoff of the review stay on Ben\'s computer');
}

section('a record that cannot be read stops the send');
{
  const f = path.join(ben.dom, B.d, 'state', B.p, 'project.json');
  writeFileSync(f, '{ "team": broken');
  const r = await W.send(ben);
  ok(!r.ok && r.reason === 'config_unreadable', 'it never looks like a project Ben left', r);
}

done('team privacy');
