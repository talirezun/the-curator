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

section('the phone copy holds nothing of other people (strict)');
{
  const P2 = await anaAndBen('team-phone', { cara: true });
  const { W: W2, ana: a2, ben: b2, car: c2, A: A2, B: B2, C: C2 } = P2;
  const CI = await import(W2.mod('src/brain/cloud-index.js'));
  const MCP = await import(W2.mod('mcp/tools/working-state.js'));
  const tasks = `# Spec: Search\n\n## Goal\nGOALWORD search in 200 ms.\n\n## Decisions\n- DECIDEWORD keep it local\n\n## Tasks\n- [ ] T-001 OWNWORD Index | status: in-progress | by: ${A2.codex} | review: @ben-demo\n- [ ] T-002 Ask Ben Ito about colors | status: todo | by: ${A2.codex} | note: ping @ben-demo\n- [ ] T-003 Ask Ben about sizes | status: todo | by: ${A2.codex}\n- [ ] T-004 SOLOWORD Cache | status: todo | by: ${A2.codex}\n- [ ] T-005 INDENTWORD Docs | status: todo | by: ${A2.codex}\n  ask @ben-demo for wording\n- [ ] T-009 OFFERWORD highlight | status: todo | by: @ben-demo | note: NOTEWORD use the rule\n- [ ] T-010 CARAWORD chips | status: todo | by: @cara-demo\n`;
  ok((await P2.spec(tasks)).ok, 'Ana plans the team tasks');
  await W2.round();
  ok((await P2.answer(b2, B2, 'T-009', 'accepted', B2.codex)).ok, 'Ben accepts T-009');
  await W2.on(b2, () => W2.WS.saveWorkingState(B2.d, { project: B2.p, scope: 'codex', harness: 'codex', headline: 'h', nowState: 'n', tasks: [{ id: 'T-009', state: 'blocked', note: 'BENWORD which colour?', handoff: 'HANDWORD half done' }] }));
  await W2.round();

  const buildFor = (who, o) => W2.on(who, async () => {
    const prev = process.env.CURATOR_TEST_DOMAINS_DIR;
    process.env.CURATOR_TEST_DOMAINS_DIR = who.dom;
    try { return await CI.buildCloudIndex({ domains: [o.d] }); } finally { process.env.CURATOR_TEST_DOMAINS_DIR = prev; }
  });
  const textOf = (built) => [...built.files].map(([k, v]) => `${k}\n${v}`).join('\n');

  const caraBuilt = await buildFor(c2, C2);
  const caraText = textOf(caraBuilt);
  const caraBad = ['GOALWORD', 'DECIDEWORD', 'OFFERWORD', 'NOTEWORD', 'CARAWORD', 'BENWORD', 'HANDWORD', 'Ana Kos', 'Ben Ito', 'ana-demo', 'ben-demo', 'acme-demo/search-team'].filter((w) => caraText.includes(w));
  ok(caraBad.length === 0, 'Cara (accepted nothing): none of the others\' words or names in any file', caraBad);
  const caraCtx = JSON.parse(caraBuilt.files.get(`p/${C2.d}/${C2.p}/context-latest.json`))[0];
  ok(caraCtx.orchestration.orchestrator.here === false && !('login' in caraCtx.orchestration.orchestrator) && caraCtx.orchestration.people.length === 0
    && caraCtx.orchestration.waiting_for_your_person.length === 1 && !('title' in caraCtx.orchestration.waiting_for_your_person[0])
    && typeof caraCtx.orchestration.phone_copy_note === 'string' && caraCtx.report.includes(caraCtx.orchestration.phone_copy_note),
    'Cara: allow-listed orchestrator, empty people, waiting task without title, phone_copy_note in report', caraCtx.orchestration);

  const benBuilt = await buildFor(b2, B2);
  const benText = textOf(benBuilt);
  const benBad = ['GOALWORD', 'DECIDEWORD', 'OFFERWORD', 'NOTEWORD', 'CARAWORD', 'Ana Kos', 'Cara Lund', 'ana-demo', 'cara-demo', 'acme-demo/search-team'].filter((w) => benText.includes(w));
  ok(benBad.length === 0, 'Ben (strict): no planner goal/decisions, no accepted title/note, no other names in any file', benBad);
  const benCtx = JSON.parse(benBuilt.files.get(`p/${B2.d}/${B2.p}/context-s-codex.json`))[0];
  const benTask = (benCtx.orchestration.your_tasks || []).find((t) => t.id === 'T-009');
  ok(benTask && benTask.id === 'T-009' && benTask.state === 'blocked' && !('title' in benTask) && !('note' in benTask) && !('from' in benTask),
    'Ben positive control: accepted task T-009 keeps id and blocked status, with no title, note or from', benTask);

  const anaBuilt = await buildFor(a2, A2);
  const anaText = textOf(anaBuilt);
  const anaBad = ['HANDWORD', 'BENWORD', 'OFFERWORD', 'NOTEWORD', 'CARAWORD', 'Ben Ito', 'Ask Ben', 'ben-demo', 'cara-demo'].filter((w) => anaText.includes(w));
  ok(anaBad.length === 0 && anaText.includes('GOALWORD') && anaText.includes('DECIDEWORD'), 'Ana (planner): no teammate words or names in any file; her own GOALWORD and DECIDEWORD stay', anaBad);
  const anaCodex = JSON.parse(anaBuilt.files.get(`p/${A2.d}/${A2.p}/context-s-codex.json`))[0];
  const anaSpecText = anaCodex.orchestration.spec.text || '';
  ok(anaSpecText.includes('GOALWORD') && anaSpecText.includes('DECIDEWORD') && anaSpecText.includes('SOLOWORD')
    && !anaSpecText.includes('OWNWORD') && !anaSpecText.includes('INDENTWORD') && !anaSpecText.includes('OFFERWORD') && !anaSpecText.includes('CARAWORD'),
    'Ana spec.text: own goal, decisions and solo task stay; tasks/blocks naming another person (including reviewer @ben-demo and indented note) go', anaSpecText);
  const PLANNER_NOTE = 'Lines about other people are left out of this copy. The whole plan is in The Curator on your computer.';
  ok(anaCodex.orchestration.phone_copy_note === PLANNER_NOTE && anaCodex.report.includes(PLANNER_NOTE),
    'Ana planner phone_copy_note is the planner sentence and is in the report', [anaCodex.orchestration.phone_copy_note, anaCodex.report]);
  const t1 = (anaCodex.orchestration.your_tasks || []).find((t) => t.id === 'T-001');
  const t2 = (anaCodex.orchestration.your_tasks || []).find((t) => t.id === 'T-002');
  ok(t1 && t1.title === 'OWNWORD Index' && t1.review === 'another person', 'Ana\'s own task without other names keeps title, and reviewer naming another person becomes "another person"', t1);
  ok(t2 && !('title' in t2) && !('note' in t2), 'Ana\'s own task that named another person drops title and note', t2);

  const t3 = (anaCodex.orchestration.your_tasks || []).find((t) => t.id === 'T-003');
  ok(t3 && !('title' in t3), 'a first name alone names the person too: the title is left out', t3);

  {
    // A login renamed since the Spec was written, a note set off by one tab or an empty line, and a name typed with loose accents.
    const spec = '---\npeople: ben-old=200, ana-demo=100\nearlier: ben-older=200\n---\n## Tasks\n- [ ] T-007 Ask Ben Old | by: codex/mac\n\tTABWORD\n- [ ] T-008 Ping ren\u0065\u0301e | by: codex/mac\n\n  GAPWORD\n- [ ] T-011 KEEPWORD | by: codex/mac\n';
    const t = MCP.phoneSpec({ present: true, text: spec }, { others: ['ren\u00e9e'], mine: ['ana-demo'] }).text;
    const rule = MCP.phoneSpec({ present: true, text: '## Rules\n- We ship on Friday\n- unless Ben says no\n- or Ben is away\n\n## Next\n- Print it\n' }, { others: ['ben'] }).text;
    ok(rule === '## Rules\n- We ship on Friday\n(Left out here: lines about other people.)\n\n## Next\n- Print it\n', 'where lines went it says so, once, or a rule without its exception would be untrue', rule);
    ok(['ben-old', 'ben-older', 'Ben Old', 'TABWORD', 'GAPWORD', 'Ping'].every((w) => !t.includes(w)) && t.includes('KEEPWORD'), 'a renamed login, a tab or gap note and loose accents do not let another person through', t);
  }
  {
    // Body offers:/earlier: survive; front-matter people:/offers:/earlier: go; a dropped heading drops its whole section until the next same-or-higher heading.
    const fm = '---\npeople: ben-demo=200\noffers: T-009\nearlier: ben-old=200\n---\n## Notes\noffers: two sizes\nearlier: we said Friday\n';
    const fmOut = MCP.phoneSpec({ present: true, text: fm }, { others: ['ben'], mine: ['ana-demo'] }).text;
    ok(fmOut.includes('offers: two sizes') && fmOut.includes('earlier: we said Friday') && !fmOut.includes('T-009') && !fmOut.includes('ben-old') && !fmOut.includes('ben-demo'),
      'offers:/earlier: survive in the body while front-matter people:/offers:/earlier: go', fmOut);
    // A head that is not well formed (typed by hand) is no head: there the three lines go wherever they stand.
    for (const [what, open, close] of [['a mark before the head', '\ufeff---', '---'], ['a space after the dashes', '--- ', '---'], ['an empty first line', '\n---', '---'], ['a head never closed', '---', '']]) {
      const o = MCP.phoneSpec({ present: true, text: `${open}\nstatus: open\noffers: T-009\nearlier: zoe-old=200\npeople: ana-demo=100\n${close}\n## Goal\nKEEPWORD\n` }, { others: ['ben'], mine: ['ana-demo'] }).text;
      ok(!/T-009|zoe-old|ana-demo/.test(o) && o.includes('KEEPWORD'), `${what}: people:, offers: and earlier: do not go to the phone`, o);
    }
    // No head at all: such lines are his own words, and what follows `people:` is no list of logins.
    for (const own of ['offers: two sizes, one price\n\n## Goal\nearlier: we said Friday\npeople: visitors, guests\nThe visitors come first.\n', '# Plan\npeople: visitors\n---\noffers: none\n']) {
      const o = MCP.phoneSpec({ present: true, text: own }, { others: ['ben'], mine: ['ana-demo'] }).text;
      ok(o === own, 'a plan with no head at all: every line stays', o);
    }
    const headed = '---\nstatus: open\n---\n## Goal\npeople: visitors, guests\nThe visitors come first.\n', kept = MCP.phoneSpec({ present: true, text: headed }, { others: ['ben'], mine: ['ana-demo'] }).text;
    ok(kept === headed, 'and with one that lists nobody, a body line `people:` names nobody either', kept);
    const lost = MCP.phoneSpec({ present: true, text: 'status: open\npeople: zoe-demo=300\nearlier: zoe-old=300\n---\n## Goal\nZoe-demo prints\nKEEPWORD\n' }, { others: ['ben'], mine: ['ana-demo'] }).text;
    ok(!/zoe/i.test(lost) && lost.includes('KEEPWORD'), 'a head that lost its first line: the logins, as the app writes them, do not go', lost);
    const sec = '## Plan\n### Ben\nUnindented line under Ben\n```sh\n### Not a heading\n```\n#### sub\nSub text\n\n### Next\nKeep next\n\n### Ben again\nMore under Ben\n\n## After\nKeep after\n';
    const secOut = MCP.phoneSpec({ present: true, text: sec }, { others: ['ben'] }).text;
    ok(secOut === '## Plan\n(Left out here: lines about other people.)\n\n### Next\nKeep next\n\n(Left out here: lines about other people.)\n\n## After\nKeep after\n',
      'a dropped heading drops unindented lines, fenced # lines and subheadings until the next same-or-higher heading', secOut);
  }

  ok(MCP.namesOther('Ask Li about sizes', ['li chen', 'li', 'chen']) && !MCP.namesOther('Sort the list', ['li']), 'a two-letter name is found as a word, not inside another word');

  // Control: local get_project_context (without internal.phone) still holds goal, accepted title, people and full planner spec.text.
  const localBen = await W2.on(b2, () => MCP.getProjectContextHandler({ domain: B2.d, project: B2.p, scope: 'codex', include: 'index' }, null));
  const localStr = JSON.stringify(localBen);
  ok(localStr.includes('GOALWORD') && localStr.includes('OFFERWORD') && localBen.orchestration.people.some((p) => p.name === 'Ana Kos'),
    'control: local get_project_context still holds goal, accepted title and people');
  const localAna = await W2.on(a2, () => MCP.getProjectContextHandler({ domain: A2.d, project: A2.p, scope: 'codex', include: 'index' }, null));
  ok(localAna.orchestration.spec.text.includes('OFFERWORD') && localAna.orchestration.spec.text.includes('CARAWORD') && localAna.orchestration.spec.text.includes('OWNWORD') && localAna.orchestration.spec.text.includes('INDENTWORD'),
    'control: local get_project_context for planner still holds the full spec.text');

  // Hunt 2 row 1: after Stop, source is 'project', yet the Spec still holds the team's text.
  await W2.on(a2, async () => {
    const cur = await W2.WS.readTeam(A2.d, A2.p);
    ok((await W2.TR.stopTeam(A2.d, A2.p, { expect: cur.version })).ok, 'Ana stops the Team project');
  });
  const stoppedBuilt = await buildFor(a2, A2);
  const stoppedText = textOf(stoppedBuilt);
  const stoppedBad = ['OFFERWORD', 'NOTEWORD', 'CARAWORD', 'ben-demo', 'cara-demo'].filter((w) => stoppedText.includes(w));
  const stoppedCtx = JSON.parse(stoppedBuilt.files.get(`p/${A2.d}/${A2.p}/context-s-codex.json`))[0];
  ok(stoppedBad.length === 0 && stoppedText.includes('GOALWORD') && stoppedCtx.orchestration.source === 'project'
    && stoppedCtx.orchestration.phone_copy_note === PLANNER_NOTE && stoppedCtx.report.includes(PLANNER_NOTE),
    'after Stop, the planner phone copy still strips teammates and keeps GOALWORD with phone_copy_note in report',
    { stoppedBad, note: stoppedCtx.orchestration.phone_copy_note });

  // Hunt 2 row 2: common English words, package names, emails and placeholder names stay; capitalised names and @logins go.
  {
    const tok = MCP.otherPersonTokens({ people: [{ here: false, name: 'Will Park', login: 'acme-dev' }, { here: false, name: 'GitHub account 200', login: null }] });
    const txt = '## Plan\n- This will work in dev mode\n- Use @acme/sdk and ops@acme.com\n- Check GitHub account settings\n- Ask Will about it\n- Ping @acme-dev today\n';
    const out = MCP.phoneSpec({ present: true, text: txt }, { others: tok }).text;
    ok(out.includes('This will work in dev mode') && out.includes('Use @acme/sdk and ops@acme.com') && out.includes('Check GitHub account settings')
      && !out.includes('Ask Will') && !out.includes('@acme-dev'),
      'row 2: common words, @acme/sdk, ops@acme.com and GitHub/account stay; Ask Will and @acme-dev go', { tok, out });
    ok(!MCP.namesOther('we will park here', tok) && MCP.namesOther('Ask Will Park', tok),
      'row 2: all-common phrase stays lowercase, goes when capitalised');
  }
}

done('team privacy');
