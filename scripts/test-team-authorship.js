#!/usr/bin/env node
/**
 * test-team-authorship.js — OFFLINE (CONTRACT-v4190 §7, Amendment O1). Who pushed
 * a Team project's branch, and what is followed. Ana started the project, Ben and
 * Cara joined; the fake GitHub takes the account from the token of the push.
 *   §1 the one rule (whoPushed), row by row, and what it must not be fooled by.
 *   §2 Cara pushes over Ben's branch, the commit claiming to be Ben: held back, the
 *      confirmed copy stays in use; a person can look, use it once, or not.
 *   §3 a branch moved BACK to an older commit of its owner is held back too.
 *   §4 a new branch in somebody's name: that person is not there.
 *   §5 GitHub late, without an account, or refusing: the last confirmed copy stays,
 *      however long; said after a day; a first copy shows nothing but the account.
 *   §6 Ben's own computer puts its part back without dropping what Cara did.
 * Mutation-proven: comparing the commit's author, and using an unconfirmed copy.
 */
import { makeTeamNet, REPO, ANA, BEN, CARA } from './test-helpers/team-net.mjs';
import { whoPushed } from '../src/brain/sharedbrain-team-check.js';

let pass = 0; let fail = 0;
const ok = (c, label, d) => { if (c) pass++; else { fail++; console.log(`  ✗ ${label}${d === undefined ? '' : `\n      ${JSON.stringify(d).slice(0, 900)}`}`); } };
const HOUR = 3600e3;
const SPEC = (t, by = '@ben-demo') => `# Spec: Search\n\n## Goal\n${t}\n\n## Decisions\n\n## Tasks\n- [ ] T-001 Index | status: todo | by: ${by}\n`;

{ // §1
  const ref = 'refs/heads/curator-team/u200/1a2b3c4d'; const tip = 'a'.repeat(40);
  const e = (o = {}) => ({ ref, after: tip, before: '0'.repeat(40), timestamp: '2026-12-15T10:00:00Z', activity_type: 'push', actor: { id: 200, login: 'ben-demo' }, ...o });
  const w = (entries, o = {}) => whoPushed({ entries, ref, tip, person: 200, ...o });
  const v = (entries, o) => w(entries, o).verdict;
  ok(v([e()]) === 'confirmed' && w([e()]).login === 'ben-demo' && w([e()]).at === '2026-12-15T10:00:00.000Z', 'the right account → confirmed, with GitHub’s time and login');
  for (const t of ['force_push', 'branch_creation']) ok(v([e({ activity_type: t })]) === 'confirmed', `${t} by the right account → confirmed`);
  const h = w([e({ actor: { id: 300, login: 'cara-demo' } })]);
  ok(h.verdict === 'held' && h.by.id === 300 && h.by.login === 'cara-demo', 'another account → held back, and who');
  ok(w([e({ actor: { id: 300, login: '<b>' } })]).by.login === null, 'a login that is not one is not passed on');
  for (const [label, x] of [['no list', null], ['an error object', { message: 'x' }], ['an empty list', []], ['no account', [e({ actor: null })]], ['an account without a number', [e({ actor: { login: 'ben-demo' } })]], ['a number as text', [e({ actor: { id: '200' } })]],
    ['another commit', [e({ after: 'b'.repeat(40) })]], ['another branch', [e({ ref: `${ref}0` })]], ['a time that is none', [e({ timestamp: 'now' })]], ['null in the list', [null]]]) ok(v(x) === 'waiting', `${label} → waiting, never confirmed and never an accusation`, w(x));
  for (const t of ['pr_merge', 'merge_queue_merge', 'branch_deletion', 'x']) ok(v([e({ activity_type: t })]) === 'waiting', `${t} confirms nobody`);
  ok(v([e({ after: 'b'.repeat(40), actor: { id: 300 } }), e()]) === 'waiting', 'an OLDER right entry for this commit does not count');
  ok(v([e({ actor: { id: 300 } }), e()]) === 'held', 'moved back to the owner’s old commit by another account → held');
  ok(v([e(), e({ actor: { id: 300 }, after: 'c'.repeat(40), timestamp: '2026-12-15T11:00:00Z' })]) === 'waiting', 'a list that is not newest first proves nothing');
  ok(v([e()], { tip: 'A'.repeat(40) }) === 'waiting' && v([e()], { person: 201 }) === 'held', 'the commit and the number in the branch’s name must both fit');
}

const N = await makeTeamNet('team-auth', { cara: true });
const { W, gh } = N;
const benRef = await N.refOf(N.ben); const caraActor = N.accounts[300]; const benActor = N.accounts[200];
/** Cara pushes onto a branch with git; the commit says somebody else wrote it. */
const forge = (ref, files, { claim = BEN, force = true, actor = caraActor } = {}) => gh.commitTo(N.repo, ref, files, { actor, author: { name: claim.login, email: `${claim.id}+${claim.login}@users.noreply.github.com` }, force });
const state = async (c) => (await N.at(c, () => N.T.teamStatus(REPO))).repos[0];

const save2 = () => W.on(N.ben, () => W.WS.saveWorkingState(N.B.d, { project: N.B.p, scope: 'moment', headline: 'x', nowState: 'Ready.', harness: 'moment' }));
await N.round(); await N.spec(SPEC('Find things fast')); await N.round();
{ // §2
  ok((await N.view(N.ben, N.B)).offers.length === 1, 'Ben is asked to do T-001 (the world works)');
  const good = await N.entry(N.ana, N.ben);
  ok(good.verified && good.login === 'ben-demo' && good.commit === N.repo.refs.get(benRef), 'Ana uses Ben’s confirmed copy');
  const mine = gh.filesAt(N.repo, benRef);
  const bad = { ...mine, 'member.json': mine['member.json'].replace('Ben Ito', 'Ben Forged') };
  const x = forge(benRef, bad);
  const r = await N.check(N.ana);
  const e = await N.entry(N.ana, N.ben);
  ok(r.ok && r.held === 1 && e.held.commit === x && e.held.by.id === 300 && e.commit === good.commit && e.verified, 'Cara’s push in Ben’s name is held back; Ben’s own version stays in use', e);
  const v = await N.view(N.ana, N.A);
  ok(v.people.some((p) => p.name === 'Ben Ito') && !JSON.stringify(v.people).includes('Forged') && v.held.length === 1 && v.held[0].person === 200, 'no screen and no agent sees the forged text');
  ok((await state(N.ana)).held[0].by.login === 'cara-demo', 'the status says who');
  gh.since(); await N.check(N.ana);
  const asked = gh.since().filter((x) => !x.startsWith('GET /user'));   // a restart asks whose token it is
  ok(asked.join() === 'GET /git/matching-refs/heads/curator-team/ 304', 'a change held back is not asked about again', asked);
  const c = (await N.idOf(N.ben));
  const look = await N.at(N.ana, () => N.T.heldChange({ repo: REPO, person: 200, computer: c }));
  ok(look.ok && look.files.length === 1 && look.files[0].path === 'member.json' && /Ito/.test(look.files[0].before) && /Forged/.test(look.files[0].after), 'a person can see what changed', look);
  ok((await N.at(N.ana, () => N.T.decideHeld({ repo: REPO, person: 200, computer: c, commit: 'f'.repeat(40), use: true }))).reason === 'moved', 'a decision about another change than the one shown: refused');
  ok((await N.at(N.ana, () => N.T.decideHeld({ repo: REPO, person: 200, computer: c, commit: x, use: false }))).ok && (await state(N.ana)).held[0].ignored === true && (await N.entry(N.ana, N.ben)).commit === good.commit, 'Keep ignoring it: still Ben’s own version');
  ok((await N.at(N.ana, () => N.T.decideHeld({ repo: REPO, person: 200, computer: c, commit: x, use: true }))).ok, 'Use this change');
  const u = await N.entry(N.ana, N.ben);
  ok(u.commit === x && u.verified === false && !u.held && JSON.stringify((await N.view(N.ana, N.A)).people).includes('Forged'), 'used once, and marked as not confirmed', u);
  const y = forge(benRef, { ...mine, 'member.json': mine['member.json'].replace('Ben Ito', 'Ben Again') });
  await N.check(N.ana);
  ok((await N.entry(N.ana, N.ben)).held.commit === y && (await N.entry(N.ana, N.ben)).commit === x, 'the next one is held back again');
}
{ // §6, then §3
  N.later();
  await W.on(N.ben, () => W.WS.saveWorkingState(N.B.d, { project: N.B.p, scope: 'opencode', headline: 'more', nowState: 'Ready.', harness: 'opencode' }));
  const before = N.repo.refs.get(benRef);
  const s = await N.send(N.ben);
  const c = N.repo.commits.get(N.repo.refs.get(benRef));
  ok(s.ok && s.sent && c.parents[0] === before && !gh.log.some((e) => e.method === 'PATCH' && e.status === 200 && e.account === 300), 'Ben’s computer puts its part back ON TOP of Cara’s push: nothing is forced, nothing dropped from the history', s);
  await N.check(N.ana);
  const e = await N.entry(N.ana, N.ben);
  ok(e.verified && e.commit === N.repo.refs.get(benRef) && !e.held && JSON.stringify((await N.view(N.ana, N.A)).people).includes('OpenCode'), 'and everybody follows Ben again', e);
  const old = c.parents[0]; const right = N.repo.commits.get(old).parents[0];
  gh.move(N.repo, benRef, right, 'force_push', caraActor);
  await N.check(N.ana);
  const b = await N.entry(N.ana, N.ben);
  ok(b.commit === e.commit && b.held.commit === right, '§3 Cara moves Ben’s branch back to Ben’s own older commit: held back', b);
  gh.move(N.repo, benRef, e.commit, 'force_push', caraActor);
  await N.check(N.ana);
  ok(!(await N.entry(N.ana, N.ben)).held || (await N.entry(N.ana, N.ben)).commit === e.commit, 'moved to the commit in use: the same copy stays');
  for (let i = 0; i < 4; i++) {
    forge(benRef, { 'format.json': `{"v":1,"n":${i}}` });
    N.later();
    await W.on(N.ben, () => W.WS.saveWorkingState(N.B.d, { project: N.B.p, scope: `extra${i}`, headline: 'x', nowState: 'Ready.', harness: ['goose', 'cursor', 'gemini', 'hermes'][i] }));
    const r = await N.send(N.ben);
    if (i === 3) ok(!r.ok && r.reason === 'team-overwritten' && (await state(N.ben)).state === 'stopped', 'a fight is not fought: after three in a day Ben’s computer stops and says so', r);
  }
  N.later(25 * HOUR);
  ok((await N.send(N.ben)).sent, 'and goes on the next day');
  await N.round();
}
{ // the second in which GitHub does not list a push yet (measured: 0.3 to 1.2 s)
  N.later(); await save2(); const s = await N.send(N.ben); const was = (await N.entry(N.ana, N.ben)).commit;
  await N.at(N.ana, () => N.T.teamCheck(REPO));
  const e = await N.entry(N.ana, N.ben); ok(s.sent && e.commit === was && e.waiting && !e.held, 'asked in the same second: the copy in use stays, nobody is accused', e);
  await N.check(N.ana); ok((await N.entry(N.ana, N.ben)).commit === s.commit, 'the next check confirms it');
}
{ // §4
  const fake = 'refs/heads/curator-team/u200/0badcafe';
  const mine = gh.filesAt(N.repo, benRef);
  const at = (f) => Object.fromEntries(Object.entries(f).map(([k, t]) => [k, t]));
  forge(fake, at(mine)); await N.check(N.ana);
  const e = N.index(N.ana).repos; const row = Object.values(e)[0].branches['u200/0badcafe'];
  ok(row.commit === null && row.held.by.id === 300 && (await N.view(N.ana, N.A)).people.find((p) => p.id === 200).computers.length === 1, 'a new branch in Ben’s name by Cara adds no computer and no answer', row);
  const nobody = 'refs/heads/curator-team/u999/1a2b3c4d';
  forge(nobody, at(mine)); await N.check(N.ana);
  ok(!(await N.view(N.ana, N.A)).people.some((p) => p.id === 999), 'a first push by another account: that person is not there at all');
  gh.move(N.repo, fake, null, 'branch_deletion', caraActor); gh.move(N.repo, nobody, null, 'branch_deletion', caraActor);
  await N.check(N.ana);
  ok(!('u200/0badcafe' in Object.values(N.index(N.ana).repos)[0].branches), 'a branch that never counted and is gone is forgotten');
}
{ // §5
  const before = await N.entry(N.ana, N.ben);
  const change = async (label, set, reset) => {
    N.later(); set();
    await W.on(N.ben, () => W.WS.saveWorkingState(N.B.d, { project: N.B.p, scope: `s-${label}`, headline: 'x', nowState: 'Ready.', harness: 'codex' }));
    const old = await N.entry(N.ana, N.ben);
    gh.commitTo(N.repo, benRef, { ...gh.filesAt(N.repo, benRef), 'member.json': `{"name":"Ben ${label}","computer":{"id":"x","name":"${label}"}}` }, { actor: benActor });
    for (let i = 0; i < 40; i++) { N.later(40 * 60e3); await N.check(N.ana); }
    const e = await N.entry(N.ana, N.ben); const s = await state(N.ana);
    ok(e.commit === old.commit && e.verified && e.waiting && s.waiting[0].person === 200 && s.waiting[0].long === true, `${label}: a day and 40 checks later the last confirmed copy is still the one in use, and it is said`, [e, s.waiting]);
    ok(!JSON.stringify((await N.view(N.ana, N.A)).people).includes(`Ben ${label}`), `${label}: the new text is nowhere`);
    reset(); N.later(2 * HOUR); await N.check(N.ana);
    const f = await N.entry(N.ana, N.ben);
    ok(f.commit === N.repo.refs.get(benRef) && f.verified && !f.waiting && f.sentAt, `${label}: confirmed later, used at once`, f);
  };
  await change('late', () => { gh.sw.activityDelayMs = 30 * 24 * HOUR; }, () => { gh.sw.activityDelayMs = 0; });
  await change('noaccount', () => { gh.sw.actorMissing = true; }, () => { gh.sw.actorMissing = false; });
  await change('refused', () => { gh.sw.activityStatus = 403; }, () => { gh.sw.activityStatus = 0; });
  ok(before.everVerified, '(the copy was confirmed before)');
  // A first copy that GitHub never confirmed: the account's name and nothing else.
  gh.sw.activityStatus = 500;
  const dan = gh.account(400, 'dan-demo'); N.repo.people[400] = 'write';
  const key = N.key;
  gh.commitTo(N.repo, 'refs/heads/curator-team/u400/4d4d4d4d', { 'format.json': '{"v":1}', 'member.json': '{"name":"Dan Text","computer":{"name":"DanPad"}}', [`projects/${key}/me.json`]: '{"joinedAt":"2026-12-15T10:00:00Z","agents":[{"id":"codex","label":"Codex"}]}' }, { actor: dan });
  N.later(); gh.since(); const r = await N.check(N.ana);
  const asked = gh.since(); const s = await state(N.ana);
  ok(r.ok && s.waiting.some((x) => x.person === 400 && x.login === 'dan-demo' && x.long === false), 'a first copy not confirmed yet: GitHub’s name of the account', s.waiting);
  ok(!JSON.stringify([N.index(N.ana), await N.view(N.ana, N.A)].map((x) => JSON.stringify(x))).includes('Dan Text') && !asked.some((e) => /git\/(trees|blobs)/.test(e)), 'and nothing else: its files are not even fetched', asked);
  const f1 = gh.log.length; await N.check(N.ana, { force: true });
  ok(gh.log.slice(f1).some((e) => e.path.includes('/activity')), 'Try again asks at once');
  gh.sw.activityStatus = 0; await N.check(N.ana, { force: true });
  ok((await N.view(N.ana, N.A)).people.some((p) => p.name === 'Dan Text'), 'confirmed: now Dan is there');
}
console.log(`\ntest-team-authorship: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
