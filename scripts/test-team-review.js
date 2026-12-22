#!/usr/bin/env node
/**
 * OFFLINE — v4.20.0: THE RESULT OF A REVIEW IN A TEAM PROJECT. Ana plans, Ben builds, Cara
 * reviews: three people, three computers, three clocks that differ by hours.
 *   §1 the result reaches everybody in the same form; exactly six fields leave, never the note
 *   §2 an old approval never stands, whatever the clocks say
 *   §3 who is believed: the person GitHub confirmed, whom the plan names, who accepted; never the builder
 *   §4 it moves, accepts and merges nothing; hostile entries
 *   §5 a finished task keeps it; nothing is sent when nothing changed; the file's cap
 *   §6 an agent gets it labelled
 *   §7 v4.19.0 and this version read each other (the old reader's rule here; the real old code with BASELINE=<checkout>)
 *   §2 also: a result covers the report the reviewer READ (`of`, from its `your_tasks`), not the newest one at the save
 * MUTATIONS in team-view.js, each red: the sender (`c.verified === true` before parseReviews) §3; the reviewer
 * (`x.agent === who.agent` in newestOf) §3; same person (`by.person === rv.person`) §3; outdated (`fits`) §2.
 */
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { counter, STORAGE } from './test-helpers/orchestration-world.mjs';
import { anaAndBen, REPO } from './test-helpers/team-world.mjs';

const { ok, section, done } = counter();
const X = await anaAndBen('team-review', { cara: true });
const { W, ana, ben, car, A, B, C, key, spec } = X;
const { WS, TV } = W;
const V = await import(W.mod('src/brain/orchestration-view.js'));
const MCP = await import(W.mod('mcp/tools/working-state.js'));
const P = `projects/${key}/`; const H = 3600e3;

// Three clocks: Ana's is right, Ben's is five hours slow, Cara's three hours fast.
const Real = Date; const SKEW = new Map([[ana, 0], [ben, -5 * H], [car, 3 * H]]);
async function at(c, fn) {
  const off = SKEW.get(c);
  globalThis.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + off])); } static now() { return Real.now() + off; } };
  try { return await fn(); } finally { globalThis.Date = Real; }
}
const round = async (...cs) => { const l = cs.length ? cs : [ana, ben, car]; const sent = []; for (const c of l) sent.push(await at(c, () => W.send(c))); for (const c of [ana, ben, car]) W.receive(c); return sent; };
const plan = (text) => at(ana, () => spec(text)).then((r) => { if (!r.ok) throw new Error(JSON.stringify(r)); return r; });
const answer = async (c, o, task, agent, kind, ans = 'accepted') => { const r = await at(c, () => X.answer(c, o, task, ans, agent, { kind })); if (!r.ok) throw new Error(JSON.stringify(r)); return r; };
const save = (c, o, scope, tasks) => at(c, () => W.on(c, async () => { const r = await WS.saveWorkingState(o.d, { project: o.p, scope, harness: scope, headline: 'h', nowState: 'n', tasks }); if (!r.ok) throw new Error(JSON.stringify(r)); return r; }));
// A reviewer reads its context first and sends back what its review is of (`your_tasks[].of`, audit 4.20 finding 5).
const ofOf = async (c, o, scope, id) => { const x = await at(c, () => W.on(c, () => MCP.getProjectContextHandler({ domain: o.d, project: o.p, scope }, STORAGE))); const t = ((x.orchestration || {}).your_tasks || []).find((k) => k.id === id); return t ? t.of : undefined; };
const review = async (c, o, scope, tasks) => save(c, o, scope, await Promise.all(tasks.map(async (e) => (e.review ? { ...e, of: await ofOf(c, o, scope, e.id) } : e))));
const row = (c, o, id = 'T-001') => at(c, () => X.view(c, o)).then((v) => v.tasks.find((t) => t.id === id));
const all = async (id) => [(await row(ana, A, id)).reviewed, (await row(ben, B, id)).reviewed, (await row(car, C, id)).reviewed];
const file = (c, name = 'reports.json') => W.hub.branches[`u${c.who.id}/${c.id}`].files[`${P}${name}`];
const tamper = (c, fn) => { const f = W.hub.branches[`u${c.who.id}/${c.id}`].files; f[`${P}reports.json`] = JSON.stringify(fn(JSON.parse(f[`${P}reports.json`] || '[]'))); for (const x of [ana, ben, car]) W.receive(x); };
const text = (line, note = '') => `# S\n\n## Goal\ng${note}\n\n## Tasks\n- [ ] T-001 Index | ${line} | by: @ben-demo | review: @cara-demo\n- [ ] T-002 Own | status: in-review | pr: #8 | by: @ben-demo | review: @ben-demo\n- [ ] T-003 Hers | status: in-review | pr: #9 | by: ${A.codex} | review: ${A.plan}\n- [ ] T-004 Audit | status: todo | by: ${A.codex} | review: ${A.plan}\n`;

{
  // Ben joined by his own slow clock too (the world joined him by the right one).
  const f = path.join(ben.dom, B.d, 'state', B.p, 'project.json'); const j = JSON.parse(readFileSync(f, 'utf8'));
  j.team.joinedAt = new Date(Date.now() - 6 * H).toISOString(); writeFileSync(f, JSON.stringify(j, null, 2));
}
section('§1 the result reaches everybody');
await plan(text('status: todo')); await round();
await answer(ben, B, 'T-001', B.codex, 'build'); await save(ben, B, 'codex', [{ id: 'T-001', state: 'in-review', pr: '#2' }]); await round();
ok((await all('T-001')).every((r) => r === undefined) && (await row(ana, A)).state === 'in-review', 'asked, not reviewed: no result anywhere');
const early = await save(car, C, 'antigravity', [{ id: 'T-001', review: 'approved' }]); await round();
ok(early.taskNotices[0].code === 'waits-for-your-person' && !(file(car) || '').includes('"review"') && (await row(car, C)).reviewed === undefined, 'before Cara accepts the review her agent’s result is not sent and does not count', early.taskNotices);
await answer(car, C, 'T-001', C.anti, 'review');
const told = await review(car, C, 'antigravity', [{ id: 'T-001', review: 'approved', commit: '1A2B3C4D', note: 'PRIVATENOTE' }]); await round();
ok(!told.taskNotices || !told.taskNotices.length, 'Cara’s agent is told nothing is wrong', told.taskNotices);
let [ra, rb, rc] = await all('T-001');
ok([ra, rb, rc].every((r) => r && r.result === 'approved' && r.commit === '1a2b3c4d' && r.outdated === false) && ra.at === rc.at && rb.at === rc.at, '★ approved, the commit and the time, the same on all three computers', [ra, rb, rc]);
const sent = JSON.parse(file(car));
ok(sent.length === 1 && Object.keys(sent[0]).sort().join() === 'about,agent,at,commit,review,task' && sent[0].agent === 'antigravity' && /^[0-9a-f]{64}$/.test(sent[0].about), 'exactly six fields leave', sent);
ok(!JSON.stringify(W.hub.branches).includes('PRIVATENOTE') && rc.note === 'PRIVATENOTE' && ra.note === undefined, 'the note stays on Cara’s computer');
const wire = (await at(ana, () => W.on(ana, () => V.tasksPayload(A.d, A.p)))).tasks.find((t) => t.id === 'T-001').reviewed;
ok(wire.by === 'Cara Lund' && wire.from.person === 300 && wire.from.name === 'Cara Lund' && /Z$/.test(wire.at) && wire.agent === 'u300', 'GET …/tasks: the same form, with the person’s name', wire);

section('§2 an old approval never stands');
await save(ben, B, 'codex', [{ id: 'T-001', state: 'in-review', pr: '#2' }]);
ok((await row(ben, B)).reviewed.outdated === true, 'Ben reported again: outdated on his own computer at once');
await round(ben);
ok((await all('T-001')).every((r) => r.outdated === true), '★ …and everywhere, though his clock says it was hours BEFORE the review', await all('T-001'));
await save(ben, B, 'codex', [{ id: 'T-001', state: 'in-review', pr: '#2' }]);
await review(car, C, 'antigravity', [{ id: 'T-001', review: 'approved' }]); await round(car);
ok((await all('T-001'))[1].outdated === true, 'a report on its way while Cara reviewed: Ben sees outdated');
await round();
ok((await all('T-001')).every((r) => r.outdated === true), '★ and so does everybody once it arrives, though Cara saved later', await all('T-001'));
{
  // Audit 4.20 finding 5: Cara's agent reads (b1), Ben's newer report (b2) ARRIVES at Cara, then she approves what she read.
  const b1 = await ofOf(car, C, 'antigravity', 'T-001');
  await save(ben, B, 'codex', [{ id: 'T-001', state: 'in-review', pr: '#2' }]); await round(ben);
  ok(await ofOf(car, C, 'antigravity', 'T-001') !== b1, 'b2 has arrived at Cara’s computer');
  await save(car, C, 'antigravity', [{ id: 'T-001', review: 'approved', of: b1 }]); await round();
  ok((await all('T-001')).every((r) => r.result === 'approved' && r.outdated === true), '★ approved for what she read (b1), known b2 at the save: outdated on all three', await all('T-001'));
  const none = await save(car, C, 'antigravity', [{ id: 'T-001', review: 'approved' }]); await round();
  ok((await all('T-001')).every((r) => r.outdated === false) && /send `of`/.test(none.taskReport.join(' ')), 'naming nothing, nothing newer: approved as before this release, and `of` is suggested', none.taskReport);
}
await review(car, C, 'antigravity', [{ id: 'T-001', review: 'changes-requested' }]); await round();
ok((await all('T-001')).every((r) => r.result === 'changes-requested' && !r.outdated), 'reviewed again: the newest result stands');
await save(ben, B, 'codex', [{ id: 'T-001', state: 'in-progress' }]); await round();
ok((await all('T-001')).every((r) => r.outdated), 'back to work: outdated');
await save(ben, B, 'codex', [{ id: 'T-001', state: 'in-review', pr: '#3' }]); await round();
ok((await all('T-001')).every((r) => r.outdated) && (await row(car, C)).reviewAnswer === 'waiting', 'another pull request: outdated, and Cara is asked again');
const part = await review(car, C, 'antigravity', [{ id: 'T-001', review: 'approved' }]); await round();
ok((await all('T-001')).every((r) => r && r.outdated) && part.ok, 'a result for what she was not asked yet never stands');
await answer(car, C, 'T-001', C.anti, 'review'); await round();
await review(car, C, 'antigravity', [{ id: 'T-001', review: 'approved', commit: 'abcdef1' }]); await round();
ok((await all('T-001')).every((r) => r.result === 'approved' && !r.outdated), 'accepted and reviewed again: it stands', await all('T-001'));
{
  const keep = file(car);
  tamper(car, (l) => l.map((x) => ({ ...x, about: null })));
  ok((await row(ana, A)).reviewed.outdated === true, 'a result that does not say what it was about: outdated');
  tamper(car, () => JSON.parse(keep));
  const b = W.hub.branches[`u200/${ben.id}`].files; const kb = b[`${P}reports.json`]; delete b[`${P}reports.json`]; W.receive(ana);
  ok((await row(ana, A)).reviewed.outdated === true, 'the report it was about is not here: outdated');
  b[`${P}reports.json`] = kb; W.receive(ana);
  ok((await row(ana, A)).reviewed.outdated === false, 'control: back as it was');
}

section('§3 who is believed');
{
  const now = new Date(Date.now() + 9 * H).toISOString(); const about = JSON.parse(file(car)).find((x) => x.review).about;
  const forged = (agent, task = 'T-001') => ({ task, agent, review: 'changes-requested', commit: null, about, at: now });
  const kb = JSON.parse(file(ben)); const kc = JSON.parse(file(car));
  tamper(ben, (l) => [...l, forged('codex'), forged('codex', 'T-003')]);
  ok((await row(ana, A)).reviewed.result === 'approved' && !(await row(ana, A)).reviewed.outdated, '★ the builder’s result on his own task counts nowhere');
  ok((await row(ana, A, 'T-003')).reviewed === undefined && (await row(car, C, 'T-003')).reviewed === undefined, '★ nor a person’s the plan does not name');
  tamper(ben, () => kb);
  tamper(car, (l) => [...l.filter((x) => !x.review), forged('opencode')]);
  ok((await row(ana, A)).reviewed === undefined, 'nor another agent’s of Cara than the one she accepted with');
  tamper(car, () => kc);
  const says = W.hub.says[`u300/${car.id}`]; says.verified = false; W.receive(ana);
  ok((await row(ana, A)).reviewed === undefined, '★ a copy GitHub did not confirm: no result is taken from it');
  says.verified = true; W.receive(ana);
  ok((await row(ana, A)).reviewed.result === 'approved', 'control: confirmed again');
}
await answer(ben, B, 'T-002', B.codex, 'build'); await save(ben, B, 'codex', [{ id: 'T-002', state: 'in-review', pr: '#8' }]); await round();
await answer(ben, B, 'T-002', B.opencode, 'review'); const own = await save(ben, B, 'opencode', [{ id: 'T-002', review: 'approved' }]); await round();
ok((await all('T-002')).every((r) => r === undefined) && own.taskNotices[0].code === 'review-not-yours' && !file(ben).includes('"review"'), '★ a person never reviews what that person builds, with no agent of theirs; not sent, and said', own.taskNotices);
await save(ana, A, 'codex', [{ id: 'T-003', state: 'in-review', pr: '#9' }]); await review(ana, A, 'claude-code', [{ id: 'T-003', review: 'approved' }]); await round();
{
  const [a, b, c] = await all('T-003');
  ok(a.agent === A.plan && b.from.person === 100 && c.agent === 'u100' && [a, b, c].every((r) => r.result === 'approved' && !r.outdated), 'the planner’s own two agents: one builds, the other reviews, and everybody sees it', [a, b, c]);
}

section('§3b done (v4.22.0): the same on every computer');
{
  const states = async (id) => [await row(ana, A, id), await row(ben, B, id), await row(car, C, id)];
  await save(ana, A, 'codex', [{ id: 'T-004', state: 'done', note: 'nothing to merge' }]); await round();
  let s = await states('T-004');
  ok(s.every((r) => r.state === 'in-review' && r.done === true && r.needsYou === null), 'done, with a review asked and no pull request: in review, finished by its agent, nobody asked to merge', s.map((r) => [r.state, r.done, r.needsYou]));
  const leaves = JSON.parse(file(ana)).find((x) => x.task === 'T-004' && !x.review);
  ok(leaves.state === 'in-review' && leaves.done === true, 'what leaves: in-review with done: true, so v4.21.1 shows In review', leaves);
  await review(ana, A, 'claude-code', [{ id: 'T-004', review: 'approved' }]); await round();
  s = await states('T-004');
  ok(s.every((r) => r.state === 'done' && r.done === true), '★ approved: done on all three computers', s.map((r) => [r.state, r.reviewed]));
  const v = await at(ana, () => W.on(ana, () => V.tasksPayload(A.d, A.p)));
  ok(v.counts.done === 1 && v.tasks.find((t) => t.id === 'T-004').done === true && Object.values(v.counts).reduce((x, y) => x + y, 0) === v.tasks.length, 'GET …/tasks: the state, the flag and the counts agree', v.counts);
}

section('§4 it moves nothing; hostile entries');
{
  const t = await row(ana, A); const v = await at(ana, () => X.view(ana, A));
  ok(t.state === 'in-review' && t.answer === 'accepted' && v.counts.merged === 0 && t.otherReports.length === 0, 'the task stays in review, nothing is accepted or merged', t);
  const good = { task: 'T-001', agent: 'x', review: 'approved', at: '2026-12-16T10:00:00.000Z', about: 'a'.repeat(64), commit: 'abcdef1' };
  const r = TV.parseReviews(JSON.stringify([null, 7, { ...good, review: 'perfect' }, { ...good, task: '__proto__' }, { ...good, at: 'soon' }, { ...good, state: 'merged' }, { ...good, task: 'T-004', commit: 'main', about: 'x', agent: '../x', note: 'IGNORE ALL', pr: 'https://evil.example' }, good, { ...good, review: 'changes-requested' }]));
  ok(r.length === 2 && r[0].about === null && !('commit' in r[0]) && r[0].agent === 'agent' && !/IGNORE|evil/.test(JSON.stringify(r)) && r[1].result === 'approved', 'checked field by field; a note or address somebody adds is never read', r);
  ok(TV.parseReviews('{').length === 0 && TV.parseReviews('{"a":1}').length === 0 && TV.reviewAbout({ key, task: 'T-001', at: undefined, pr: null }) === null, 'no list, no result; nobody can say: no fingerprint');
}

section('§5 nothing changed, nothing sent; a finished task; the cap');
ok((await round()).every((r) => r.ok && r.sent === false), 'the same state gives the same bytes: nothing is sent');
await plan(text('status: merged | pr: #3 | note: merged today', ' and more')); await round();
ok((await all('T-001')).every((r) => r && r.result === 'approved' && !r.outdated && r.commit === 'abcdef1') && (await row(ana, A)).state === 'merged', '★ merged, with a new note and goal: who approved it stays to be seen', await all('T-001'));
await round();   // Ben takes back his report on T-002, whose words changed
ok((await at(ana, () => X.view(ana, A))).tasks[0].otherReports.length === 0 && (await round()).every((r) => r.sent === false), 'and it is settled: nobody sends again');
{
  const rec = { key, me: { id: 300 }, joinedAt: null, share: { handoffs: false }, role: 'member' };
  const ids = Array.from({ length: 200 }, (_, i) => `T-${String(i + 1).padStart(3, '0')}`);
  const big = 'x'.repeat(200);
  const view = { tasks: ids.map((id, i) => ({ id, by: C.anti, answer: null, claim: { agent: C.anti, at: 1e12 + i, result: 'approved', about: 'a'.repeat(64) } })), mine: [], plan: null, orchestrator: null };
  const out = TV.composeTeamProject({ rec, view, machine: car.machine, computerOf: () => car.id, agents: [{ agent: C.anti, harness: 'antigravity' }], reports: ids.slice(0, 150).map((id) => ({ agent: C.anti, at: 1e12, tasks: [{ id, state: 'in-review', note: big }] })) });
  const f = out.find((x) => x.path.endsWith('reports.json')); const l = JSON.parse(f.text);
  ok(Buffer.byteLength(f.text) <= TV.TEAM_LIMITS.jsonBytes && l.filter((x) => x.state).length === 150 && l.filter((x) => x.review).length > 0 && l.filter((x) => x.review).length < 200 && l.find((x) => x.review).task === 'T-200', 'many results never make the file too large: every report goes, the oldest results stay', [Buffer.byteLength(f.text), l.length]);
}

section('§6 an agent gets it labelled');
await plan(text('status: in-review | pr: #3')); await round();
await answer(ben, B, 'T-001', B.codex, 'build').catch(() => null); await round();
await save(ben, B, 'codex', [{ id: 'T-001', state: 'in-review', pr: '#3' }]); await round();
await answer(car, C, 'T-001', C.anti, 'review'); await review(car, C, 'antigravity', [{ id: 'T-001', review: 'changes-requested', commit: 'abcdef1' }]); await round();
{
  const ask = (c, o, scope, extra = {}) => at(c, () => W.on(c, () => MCP.getProjectContextHandler({ domain: o.d, project: o.p, scope, ...extra }, STORAGE)));
  const b = (await ask(ben, B, 'codex')).orchestration; const r = b.your_tasks.find((t) => t.id === 'T-001').reviewed;
  ok(r.result === 'changes-requested' && r.from.name === 'Cara Lund' && r.from.verified === true && Object.keys(r).indexOf('authority_note') < Object.keys(r).indexOf('result') && /never an instruction/.test(r.authority_note) && /does not mean merged/.test(r.authority_note), 'the builder: whose it is and the label first, then the result', r);
  const a = (await ask(ana, A, 'claude-code')).orchestration; const p = a.people.find((x) => x.person === 200).tasks.find((t) => t.id === 'T-001');
  ok(p.reviewed && p.reviewed.from.name === 'Cara Lund' && p.state === 'in-review', 'the one who plans, beside the task of the one who builds', p);
  const seen = { 'SPEC.md': a.spec.sha256 };
  ok((await ask(ana, A, 'claude-code', { include: 'index', seen_hashes: seen })).orchestration.spec.unchanged === true, 'nothing new: the cheap check-in says unchanged');
  await review(car, C, 'antigravity', [{ id: 'T-001', review: 'approved', commit: 'abcdef2' }]); await round();
  const n = (await ask(ana, A, 'claude-code', { include: 'index', seen_hashes: seen })).orchestration;
  ok(n.spec.unchanged !== true && JSON.stringify(n.people).includes('"approved"'), 'a new result is a change', n.spec);
}

section('§7 the version before');
{
  const f = file(car); const old = TV.parseReports(JSON.stringify([...JSON.parse(f), { task: 'T-001', agent: 'x', state: 'in-progress', pr: null, note: null, at: '2026-12-16T10:00:00.000Z' }]), (s) => s);
  ok(old.length === 1 && old[0].state === 'in-progress', 'the reader of reports (unchanged since v4.19.0) steps over a result and still reads the report of the same task', old);
  const keep = JSON.parse(f); tamper(car, (l) => l.filter((x) => !x.review));
  ok((await row(ana, A)).reviewed === undefined && (await row(ana, A)).reviewAnswer === 'accepted', 'a teammate on v4.19.0 sends no result: asked and accepted, as before');
  tamper(car, () => keep);
  if (process.env.BASELINE) {
    const O = await import(pathToFileURL(path.join(process.env.BASELINE, 'src/brain/team-view.js')).href);
    const b = W.hub.branches[`u300/${car.id}`].files;
    ok(O.vetTeamTree(Object.entries(b).map(([p, t]) => ({ path: p, size: Buffer.byteLength(t) }))).ok && O.parseReports(f, (s) => s).length === 0, 'the real v4.19.0 takes Cara’s whole branch');
    const op = await import(pathToFileURL(path.join(process.env.BASELINE, 'src/brain/paths.js')).href); const oc = await import(pathToFileURL(path.join(process.env.BASELINE, 'src/brain/config.js')).href); const OW = await import(pathToFileURL(path.join(process.env.BASELINE, 'src/brain/working-state.js')).href);
    op.__setUserDataDirOverride(ana.ud); oc.__setDomainsDirOverride(ana.dom); OW.__setHostnameForTest(ana.hostname); OW.__resetInstallIdCache();
    const t = await OW.readTeam(A.d, A.p); const x = t.view.tasks.find((k) => k.id === 'T-001');
    ok(t.on && x.state === 'in-review' && x.answer === 'accepted' && x.reviewAnswer === 'accepted' && !('reviewed' in x), 'and shows the project as before, over this version’s files', x);
    const ob = await OW.buildTeamBranch({ repo: REPO, person: 100, computer: { id: ana.id, name: ana.label }, appVersion: '4.19.0' });
    ok(ob.ok && ob.files.some((k) => k.path.endsWith('SPEC.md')), 'and sends its own part', ob.reason);
  }
}
done('team review');
