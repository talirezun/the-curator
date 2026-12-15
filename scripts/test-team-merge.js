#!/usr/bin/env node
/**
 * OFFLINE — v4.19.0 (audit S1): ONE PERSON, TWO COMPUTERS, TWO PRESSES, then
 * Backup. The real presses (team-record.js), the app's own setup/push/pull and
 * real git with a local bare remote. Simulated people, no network.
 *
 *   §1 Each case in both orders: a removal or a stop on one computer survives
 *      whatever was pressed on the other; both computers end on the same bytes
 *      whoever brings the two together; another round writes nothing.
 *   §2 Let back in on purpose stays in.
 *   §3 Three computers.
 *   §4 project.json broken on one side, and on both.
 *   §5 Only `team` is decided: the other fields are git's, one side's change
 *      needs no new version, and v4.18.1's own way of merging loses nothing.
 *   §6 A member's own record: leave and "do not send handoffs" survive too.
 *   §7 The owner reads on the project what was settled; the team is not sent it.
 *   §8 The rule itself, over every pair of a set of records: the order of the
 *      two sides never matters, a removed person is removed, the result is a
 *      record this version reads.
 *
 * MUTATIONS proven red: recordKind without project.json · a person's removal
 * taken from one side · the version both had not asked (a plain union) · the
 * stop not kept · the result's order by side.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { counter } from './test-helpers/orchestration-world.mjs';
import { anaAndBen } from './test-helpers/team-world.mjs';

const { ok, section, done } = counter();
const X = await anaAndBen('team-merge', { cara: true });
const { W, ana, ben, A, B } = X;
const sync = await import(W.mod('src/brain/sync.js'));
const { recordKind } = await import(W.mod('src/brain/sync-records.js'));
const { combineTeam, mergeProjectFile } = await import(W.mod('src/brain/team-merge.js'));
const J = (o) => JSON.parse(JSON.stringify(o));

let n = 0;
/** One computer's Backup: its folder, its git folder, the shared remote. */
const on = (c, fn) => W.on(c, () => { sync.__setSyncTestOverrides({ gitDir: c.git, configFile: c.cfg }); return fn(); });
const metaOf = (c, o) => path.join(c.dom, o.d, 'state', o.p, 'project.json');
const text = (c, o = A) => readFileSync(metaOf(c, o), 'utf8');
const teamOn = (c, o = A) => JSON.parse(text(c, o)).team;
const start = text(ana);
const startBen = text(ben, B);
const head = (remote) => execFileSync('git', ['--git-dir', remote, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();

/** `count` computers of one person on a fresh remote, all holding `body`. */
async function fleet(count, { first = ana, o = A, body = start } = {}) {
  const remote = path.join(W.TMP, `remote-${++n}.git`);
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  const cs = [];
  for (let i = 0; i < count; i++) {
    const c = i === 0 ? first : await W.computer(first.who, `second-${n}-${i}`, `${n}${i}`.padEnd(8, 'd').replace(/[^0-9a-f]/g, 'd'));
    c.git = path.join(W.TMP, `git-${n}-${i}`); c.cfg = path.join(W.TMP, `cfg-${n}-${i}.json`); c.remote = remote;
    cs.push(c);
  }
  writeFileSync(metaOf(first, o), body);
  await on(cs[0], () => sync.setup(`file://${remote}`, 't', 'push'));
  for (const c of cs.slice(1)) { await on(c, () => sync.setup(`file://${remote}`, 't', 'pull')); W.receive(c); }
  return cs;
}
const back = (c) => on(c, () => sync.sync());
const press = (c, what, input = {}, o = A) => on(c, async () => {
  const v = (await W.WS.readTeam(o.d, o.p)).version;
  const r = await W.TR[what](o.d, o.p, { expect: v, ...input });
  if (!r.ok) throw new Error(`${what}: ${JSON.stringify(r)}`);
  return r;
});
const REMOVE = (id) => (c) => press(c, 'removePerson', { person: id });
const OFFER = (id) => (c) => press(c, 'offerOrchestrator', { person: id });
const STOP = (c) => press(c, 'stopTeam');
const removed = (t) => t.removed.map((r) => r.person).sort().join();
const read = (c, o = A) => on(c, () => W.WS.readTeam(o.d, o.p));

section('§1 two presses before a Backup, in both orders');
const CASES = [
  ['one removed Cara, the other asked Ben to plan', REMOVE(300), OFFER(200), (t) => removed(t) === '300' && t.next.person === 200],
  ['both removed somebody, different people', REMOVE(300), REMOVE(200), (t) => removed(t) === '200,300'],
  ['one removed Ben, the other asked Ben to plan', REMOVE(200), OFFER(200), (t) => removed(t) === '200' && t.next === null && t.orchestrator.person === 100],
  ['one stopped, the other asked Ben to plan', STOP, OFFER(200), (t) => !!t.stopped && t.next === null],
  ['one stopped, the other removed Cara', STOP, REMOVE(300), (t) => !!t.stopped && removed(t) === '300'],
  ['both asked somebody to plan, different people', OFFER(200), OFFER(300), (t) => t.next === null && removed(t) === ''],
  ['both removed Cara', REMOVE(300), REMOVE(300), (t) => removed(t) === '300'],
];
for (const [i, [what, p1, p2, good]] of CASES.entries()) {
  // Both orders through real git for the three that matter most; §8 has every pair both ways.
  for (const order of i < 3 ? ['first', 'second'] : [i % 2 ? 'second' : 'first']) {
    const [c1, c2] = await fleet(2);
    await p1(c1); await p2(c2);
    const [x, y] = order === 'first' ? [c1, c2] : [c2, c1];
    await back(x); await back(y);
    const h = head(c1.remote);
    await back(x);
    const t = teamOn(x);
    ok(good(t) && t.version === 3 && text(x) === text(y), `★ ${what} (the ${order} computer backs up first): both count, the same on both`, t);
    await back(y); await back(x);
    ok(head(c1.remote) === h && text(x) === text(y), '…and nothing more is written, however often they back up', [h, head(c1.remote)]);
  }
}
{
  const [c1, c2] = await fleet(2);
  await REMOVE(300)(c1); await OFFER(200)(c2); await back(c2); await back(c1);
  const a = J(teamOn(c1));
  const [d1, d2] = await fleet(2);
  writeFileSync(metaOf(d1, A), start); await REMOVE(300)(d1); await OFFER(200)(d2); await back(d1); await back(d2);
  const b = J(teamOn(d2));
  for (const t of [a, b]) t.removed.forEach((r) => { r.at = 'x'; });
  ok(JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort()), 'whichever computer brings them together, the record is the same', [a, b]);
}

section('§2 let back in on purpose');
{
  const [c1, c2] = await fleet(2);
  await REMOVE(300)(c1); await back(c1); await back(c2);
  ok(removed(teamOn(c2)) === '300', 'Cara is removed on both');
  await press(c1, 'readmitPerson', { person: 300 }); await OFFER(200)(c2);
  await back(c2); await back(c1); await back(c2);
  ok(removed(teamOn(c1)) === '' && teamOn(c1).next.person === 200 && text(c1) === text(c2), '★ let back in on one computer, something else on the other: she stays in', teamOn(c1));
  await REMOVE(300)(c2); await OFFER(300)(c1); await back(c1); await back(c2); await back(c1);
  ok(removed(teamOn(c1)) === '300' && teamOn(c1).next === null, 'removed again later: removed', teamOn(c1));
}

section('§3 three computers');
{
  const [c1, c2, c3] = await fleet(3);
  await REMOVE(300)(c1); await REMOVE(200)(c2); await press(c3, 'setTeamShare', { handoffs: false });
  await back(c1); await back(c2); await back(c3); await back(c1); await back(c2);
  const t = teamOn(c3); const h = head(c1.remote);
  ok(removed(t) === '200,300' && t.share.handoffs === false && text(c1) === text(c2) && text(c2) === text(c3), '★ three presses, all three count, the same everywhere', t);
  for (const c of [c3, c1, c2]) await back(c);
  ok(head(c1.remote) === h, 'and it ends there');
}

section('§4 a project.json that cannot be read');
{
  const broken = '{ "version": 1, "team": { "v": 1, <<< }\n';
  const [c1, c2] = await fleet(2);
  await REMOVE(300)(c1); writeFileSync(metaOf(c2, A), broken);
  await back(c1); await back(c2); await back(c1);
  ok(removed(teamOn(c2)) === '300' && text(c1) === text(c2), '★ broken here, a removal there: the removal, and a file that can be read', text(c2).slice(0, 200));
  const [d1, d2] = await fleet(2);
  await REMOVE(300)(d1); writeFileSync(metaOf(d2, A), broken);
  await back(d2); await back(d1); await back(d2);
  ok(removed(teamOn(d1)) === '300' && text(d1) === text(d2), 'the other way round: the same', text(d1).slice(0, 200));
  const b = (s) => Buffer.from(s);
  ok(mergeProjectFile(b(start), b('{ a'), b('{ b'), b('{ c')).toString() === '{ c', 'broken on both: left as it is, nothing is guessed');
  const torn = mergeProjectFile(b('{"team":1,"x":1}'), b('{"team":1,"x":2}'), b('{"team":1,"x":1,"y":3}'), b('{ "x": 2 "y"')).toString();
  ok(JSON.stringify(JSON.parse(torn)) === '{"team":1,"x":2,"y":3}', 'two good files whose lines git could not join: joined by field', torn);
}

section('§5 nothing but `team`, and an older version on the other computer');
{
  const [c1, c2] = await fleet(2);
  await REMOVE(300)(c1);
  const o2 = JSON.parse(text(c2)); o2.readingBudgetBytes = 90000; writeFileSync(metaOf(c2, A), `${JSON.stringify(o2, null, 2)}\n`);
  const o1 = JSON.parse(text(c1));
  await back(c1); await back(c2); await back(c1);
  const t = JSON.parse(text(c2));
  ok(t.readingBudgetBytes === 90000 && JSON.stringify(t.team) === JSON.stringify(o1.team) && !t.team.combined, '★ only one side touched the team: that record as it is, no new version, and the other side\'s setting', t.team);
  const b = (o) => Buffer.from(`${JSON.stringify(o, null, 2)}\n`);
  const base = JSON.parse(start); const committed = { zzz: { deep: [1, 2] }, ...base, readingBudgetBytes: 7 };
  const out = JSON.parse(mergeProjectFile(b(base), b(o1), b(base), b(committed)).toString());
  ok(JSON.stringify(Object.keys(out)) === JSON.stringify(Object.keys(committed)) && out.readingBudgetBytes === 7 && JSON.stringify(out.orchestration) === JSON.stringify(base.orchestration) && JSON.stringify(out.team) === JSON.stringify(o1.team), 'a press that git\'s lines lost is put back; every other field is git\'s', Object.keys(out));
  const same = b(o1);
  ok(mergeProjectFile(b(base), same, b(base), same) === same, 'nothing to settle: the very same bytes');

  // v4.18.1 has no Team projects: it presses nothing on `team` and merges with plain `-X theirs`.
  const [d1, d2] = await fleet(2);
  await REMOVE(300)(d1); await back(d1);
  const old = JSON.parse(text(d2)); old.readingBudgetBytes = 80000; writeFileSync(metaOf(d2, A), `${JSON.stringify(old, null, 2)}\n`);
  const git = (...a) => execFileSync('git', ['--git-dir', d2.git, '--work-tree', d2.dom, ...a], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@b', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@b' } });
  git('add', '-A'); git('commit', '-qm', 'old'); git('fetch', '-q', d1.remote, 'main'); git('merge', '-q', '--no-edit', '-X', 'theirs', 'FETCH_HEAD'); git('push', '-q', d1.remote, 'HEAD:main');
  await back(d1);
  ok(removed(teamOn(d1)) === '300' && JSON.parse(text(d1)).readingBudgetBytes === 80000, 'the older version merged in between: the removal stands', teamOn(d1));
}

section('§6 a member\'s own record');
for (const order of [0, 1]) {
  const cs = await fleet(2, { first: ben, o: B, body: startBen });
  await press(cs[0], 'leaveTeam', { deleteSent: true }, B); await press(cs[1], 'setTeamShare', { handoffs: false }, B);
  const [x, y] = order ? [cs[1], cs[0]] : cs;
  await back(x); await back(y); await back(x);
  const t = teamOn(x, B);
  ok(!!t.leftAt && t.deleteSent === true && t.share.handoffs === false && text(x, B) === text(y, B) && (await read(x, B)).state === 'left', '★ left on one computer, handoffs switched off on the other: both', t);
}
writeFileSync(metaOf(ben, B), startBen);

section('§7 what the owner reads, and what the team is sent');
{
  const [c1, c2] = await fleet(2);
  await REMOVE(300)(c1); await OFFER(200)(c2); await back(c1); await back(c2); await back(c1);
  for (const c of [c1, c2]) {
    const t = await read(c);
    const it = t.view.noticeItems.filter((x) => x.code === 'combined');
    ok(it.length === 1 && it[0].text === 'You changed this Team project on two of your computers before Backup brought them together. Both changes count. @cara-demo stays removed.', 'it is said on the project, on both computers', it);
    ok(t.view.people.find((p) => p.id === 300).state === 'removed', '…and Cara is removed there');
  }
  const pv = await on(c1, () => W.WS.teamPreview(A.d, A.p));
  ok(pv.ok && !JSON.stringify(pv.files).includes('combined') && JSON.parse(pv.files.find((f) => f.path.endsWith('team.json')).text).version === 3, 'the team gets the record, not that sentence');
  // Ben takes the planning on: the app writes that into the record by itself.
  await W.send(c1); W.receive(ben);
  const yes = await W.on(ben, async () => W.TR.answerOrchestrator(B.d, B.p, { offer: 2, answer: 'accepted', agent: B.codex, expect: (await W.WS.readTeam(B.d, B.p)).version }));
  await W.send(ben); W.receive(c1);
  const st = await on(c1, () => W.TR.settleTeam(A.d, A.p));
  ok(yes.ok && st.changed === true && teamOn(c1).orchestrator.person === 200 && (await read(c1)).view.noticeItems.some((x) => x.code === 'combined'), 'the app\'s own work does not take it away');
  await press(c1, 'setTeamShare', { handoffs: false });
  ok(!(await read(c1)).view.noticeItems.some((x) => x.code === 'combined') && teamOn(c1).combined === undefined, 'the next press does');
  const [d1, d2] = await fleet(2);
  await REMOVE(200)(d1); await OFFER(200)(d2); await back(d1); await back(d2);
  ok(/@ben-demo stays removed\. Nobody is asked to plan the tasks any more\. Ask again if you still want that\.$/.test((await read(d2)).view.noticeItems.find((x) => x.code === 'combined').text), 'a request that could not stay is said', (await read(d2)).view.noticeItems);
  const [e1, e2] = await fleet(2);
  await STOP(e1); await REMOVE(300)(e2); await back(e1); await back(e2);
  const s = await read(e2);
  ok(s.state === 'stopped' && /@cara-demo stays removed\. The project stays stopped\.$/.test(s.view.noticeItems.find((x) => x.code === 'combined').text), 'a stop too', s.view.noticeItems);
}

section('§8 the rule, over every pair');
{
  const base = JSON.parse(start).team;
  const v = (x, version = 2) => ({ ...J(base), version, ...x });
  const R = (person, at = '2026-12-15T10:00:00.000Z', until = {}) => ({ person, until, at });
  const set = [
    v({ removed: [R(300)] }), v({ removed: [R(200)] }), v({ removed: [R(300, '2026-12-15T11:00:00.000Z', { '1a2b3c4d': 'a'.repeat(40) })] }, 4),
    v({ next: { person: 200, offer: 2 } }), v({ next: { person: 300, offer: 3 } }, 3), v({ stopped: '2026-12-15T10:00:00.000Z' }), v({ stopped: '2026-12-15T09:00:00.000Z' }, 5),
    v({ orchestrator: { person: 200, agent: 'codex', since: 2 }, previous: [{ person: 100, since: 1 }, { person: 100, since: 0 }] }, 3),
    v({ orchestrator: { person: 300, agent: 'codex', since: 3 }, previous: [{ person: 100, since: 1 }, { person: 100, since: 0 }] }, 4),
    v({ share: { handoffs: false } }), v({ key: 'u100-00000001', joinedAt: '2026-12-15T12:00:00.000Z' }, 4), v({ unknownToday: { a: 1 } }),
  ];
  let bad = null; let pairs = 0;
  for (const b of [base, undefined]) for (const x of set) for (const y of set) {
    if (x === y) continue;
    pairs++;
    const p = combineTeam(b, J(x), J(y)); const q = combineTeam(b, J(y), J(x));
    const norm = W.TV.normaliseTeam(p);
    if (JSON.stringify(p) !== JSON.stringify(q)) bad = bad || ['order', x, y, p, q];
    if (norm.state !== 'ok' || p.version <= Math.max(x.version, y.version)) bad = bad || ['record', p];
    if (x.key !== y.key) continue;
    for (const r of [...x.removed, ...y.removed]) if (!norm.rec.removed.some((z) => z.person === r.person) || norm.rec.orchestrator.person === r.person || (norm.rec.next && norm.rec.next.person === r.person)) bad = bad || ['removed', p];
    if ((x.stopped || y.stopped) && !norm.rec.stopped) bad = bad || ['stopped', p];
  }
  ok(pairs === 264 && !bad, `${pairs} pairs: the same in either order, nothing removed or stopped is lost`, bad);
  const t = combineTeam(base, v({ orchestrator: { person: 200, agent: 'codex', since: 2 }, previous: [{ person: 100, since: 1 }] }), v({ removed: [R(200)] }), { planner: 'claude-code' });
  ok(t.orchestrator.person === 100 && t.orchestrator.agent === 'claude-code' && t.orchestrator.since === 3 && t.previous[0].person === 200, 'handed over to the person who was removed: the planning comes home, on the plan they wrote', t);
  const was = v({ removed: [R(300)] }); const inAgain = v({}, 3); const outAgain = v({ removed: [R(300, '2026-12-15T12:00:00.000Z')] }, 4);
  ok([[inAgain, outAgain], [outAgain, inAgain], [v({}, 5), outAgain]].every(([x, y]) => removed(combineTeam(was, x, y)) === '300'), 'let back in on one computer, let back in and removed again on the other: removed');
  const newer = { ...v({}), v: 2 };
  ok(combineTeam(base, newer, v({ removed: [R(300)] })) === newer, 'a record of a later version is never rewritten');
  ok(combineTeam(undefined, v({ stopped: '2026-12-15T10:00:00.000Z' }), v({ key: 'u100-00000001' })).key === 'u100-00000001', 'started again on one computer: the one that is on');
  for (const p of ['d/state/p/project.json', 'd/state/project.json']) ok(recordKind(p) === 'project', p);
  for (const p of ['d/state/p/s/m/project.json', 'd/wiki/project.json', 'd/project.json', 'd/state/../project.json']) ok(recordKind(p) === null, `never: ${p}`);
}
done('team merge');
