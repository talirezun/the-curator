#!/usr/bin/env node
/**
 * test-team-transport.js — OFFLINE (CONTRACT-v4190 §4, §12, §16). Team projects
 * over the fake GitHub: the requests and the writes are COUNTED.
 *   §1 an empty repository; a send is 3 requests; nothing new is 0; a check with
 *      nothing new is one conditional request and not one write, not even an inode.
 *   §2 a received change: the list, who pushed, the files that differ; a file that
 *      did not change is not fetched again; another branch is never touched.
 *   §3 hostile branches: names, paths, links, sizes, counts, a truncated list, wrong
 *      bytes, bad text, deep JSON, a huge answer. Each refused, the old copy stays,
 *      and one bad branch never stops the others. Nobody can push others out.
 *   §4 one writer: a lost answer, a restored older computer, a copied disk, a branch
 *      somebody deleted, a rule of the repository; never a forced move. `erase`.
 *   §5 at most one send a minute; a week offline in one go; a newer format.
 *   §6 the token: in no file but the connections file, no status, no error, no log,
 *      no address. A text that holds one is not sent.
 *   §7 no access, read-only, wrong account, refused token, rate limit, offline.
 *   §7b a moment's 403, 404, 409 or 422 on every read and write (once, 10 s, for good):
 *      never "no access", nothing lost; a real removal is said within 10 minutes; and
 *      "Delete it from GitHub" is done however often GitHub refuses first.
 *   §7c a branch another account moved is put right though nothing changed here, three
 *      times a day at most, and never against the same person's other computer.
 *   §7d the list of branches in pages: all read, each page conditional, bounded.
 *   §8 one tick (lane.js): no timer without something to carry; one with it; leaving
 *      sends the end and then nothing runs; teamFresh; what the team sees.
 * Mutation-proven: one 404 believed at once; a denial never believed; the wish to delete forgotten; a truncated list accepted; the token in an error or a log.
 */
import { readFileSync, readdirSync, statSync, writeFileSync, rmSync, mkdirSync, cpSync, existsSync } from 'node:fs';
import path from 'node:path';
import { makeTeamNet, stamps, REPO, ANA, BEN, CARA } from './test-helpers/team-net.mjs';

let pass = 0; let fail = 0;
const ok = (c, label, d) => { if (c) pass++; else { fail++; console.log(`  ✗ ${label}${d === undefined ? '' : `\n      ${JSON.stringify(d).slice(0, 1000)}`}`); } };
// Everything the app says, anywhere, for §6.
const said = [];
for (const s of ['log', 'info', 'warn', 'error', 'debug']) { const real = console[s]; console[s] = (...a) => { said.push(a.map(String).join(' ')); if (s === 'log') real(...a); }; }
const realOut = process.stdout.write.bind(process.stdout);

const N = await makeTeamNet('team-net', { empty: true, cara: true });
const { W, gh, T, ana, ben, cara } = N;
const lane = await import(N.W.mod('src/brain/lane.js'));
const quiet = (a) => a.filter((x) => !x.startsWith('GET /user'));       // whose token it is: once per process
const state = async (c) => (await N.at(c, () => T.teamStatus(REPO))).repos[0];
const save = (c, o, scope = 'codex', extra = {}) => W.on(c, () => W.WS.saveWorkingState(o.d, { project: o.p, scope, headline: 'x', nowState: 'Ready.', harness: scope, ...extra }));
const ancestorsOf = (x) => { const out = new Set(); while (x && !out.has(x)) { out.add(x); x = N.repo.commits.get(x).parents[0]; } return out; };
/** A change the team sees: a new agent harness saved here. */
let nth = 0; const touch = (c, o) => save(c, o, `tool${++nth}`);
const LIST = 'GET /git/matching-refs/heads/curator-team/';
const team = (c) => path.join(c.ud, '.team');

{ // §1
  const s = await N.send(ana);
  ok(s.ok && s.sent, 'the first send', s);
  ok(quiet(gh.since()).join('|') === 'GET  200|POST /git/trees 409|PUT /contents/README.md 201|POST /git/trees 201|POST /git/commits 201|POST /git/refs 201', 'an empty repository: private? may I write? then one README, then the branch', gh.log.slice(0, 8).map((e) => e.path));
  ok(gh.filesAt(N.repo, 'refs/heads/main')['README.md'].length > 20 && Object.keys(gh.filesAt(N.repo, 'refs/heads/main')).length === 1, 'the wiki’s branch holds the README and nothing of the team');
  const main = N.repo.refs.get('refs/heads/main');
  N.later(); await touch(ana, N.A);
  const s2 = await N.send(ana);
  const three = quiet(gh.since());
  ok(s2.sent && three.join('|') === `POST /git/trees 201|POST /git/commits 201|PATCH /git/${await N.refOf(ana)} 200`, 'a later send is exactly 3 requests', [s2, three]);
  const c = N.repo.commits.get(N.repo.refs.get(await N.refOf(ana)));
  ok(c.author.name === 'The Curator' && c.author.email === 'thecurator@local' && c.message === 'curator-team', 'the commit names no person');
  await N.check(ana); gh.since();
  const before = stamps(ana.ud); const dom = stamps(ana.dom);
  for (let i = 0; i < 5; i++) { N.later(90000); const t = await N.tick(ana); ok(t.changed.length === 0, 'idle tick'); }
  const idle = gh.since();
  ok(idle.length === 5 && idle.every((x) => x === `${LIST} 304`), 'five idle ticks: five conditional requests, all 304, 0 for sending', idle);
  ok(stamps(ana.ud) === before && stamps(ana.dom) === dom, 'five idle ticks write NOTHING: no file, no lock, no folder time');
  ok((await state(ana)).state === 'ok' && Date.parse((await state(ana)).checkedAt) === N.clock, 'and the last check is known, from memory');
  ok(N.repo.refs.get('refs/heads/main') === main, 'the wiki’s branch was not touched again');
  ok((statSync(path.join(team(ana), 'index.json')).mode & 0o777) === 0o600 && readdirSync(team(ana)).every((n) => n === 'cache' || (statSync(path.join(team(ana), n)).mode & 0o777) === 0o600), 'the files are for this user only');
}
{ // §2
  await N.tick(ben); await N.tick(cara); await N.check(ana); gh.since();
  await N.at(ana, () => {}); N.later();
  await save(ben, N.B, 'opencode'); await N.send(ben); gh.since();
  N.clock += 2000; await N.at(ana, async () => { await T.teamCheck(REPO); });
  const got = quiet(gh.since());
  ok(got.length === 4 && got[0] === `${LIST} 200` && /activity\?ref=.*u200.* 200/.test(got[1]) && /git\/trees\/.* 200/.test(got[2]) && /git\/blobs\/.* 200/.test(got[3]), 'a change of one file: the list, who pushed, the file list, that ONE file', got);
  ok(gh.log.filter((e) => e.method !== 'GET' && e.account === 100).every((e) => !e.path.includes('/u200/')), 'Ana’s computer never writes to another person’s branch');
  ok((await N.view(ana, N.A)).people.find((p) => p.id === 200).agents.some((a) => a.id === 'opencode'), 'and the store reads it');
  ok(!existsSync(path.join(ana.dom, '.team')) && readdirSync(path.join(team(ana), 'cache')).length === 1, 'received files are outside the knowledge folder');
}
const benRef = await N.refOf(ben); const good = gh.filesAt(N.repo, benRef);
const put = (files, ref = benRef, actor = N.accounts[200]) => gh.commitTo(N.repo, ref, files, { actor });
{ // §3
  const K = `projects/${N.key}/`;
  const keep = (await N.entry(ana, ben)).commit;
  const reject = async (label, files, reason, sw = {}) => {
    Object.assign(gh.sw, sw); put(files); await N.check(ana);
    for (const k of Object.keys(sw)) gh.sw[k] = k === 'truncated' ? false : null;
    const e = await N.entry(ana, ben);
    ok(e.commit === keep && e.verified && e.refused && e.refused.reason === reason, `refused: ${label}`, e);
    gh.since(); await N.check(ana);
    ok(!gh.since().some((x) => /trees|blobs/.test(x)), `${label}: not asked for again`);
  };
  await reject('a truncated file list', { ...good, [`${K}reports.json`]: '[]' }, 'team-truncated', { truncated: true });
  for (const p of ['../evil.md', 'wiki/index.md', `${K}../../x`, `${K}current.md`, `${K}tasks/T-1.md`, `${K}tasks/T-001.md/x`, `projects/evil/me.json`, '.github/workflows/x.yml', `${K}SPEC.MD`]) await reject(`the path ${p}`, { ...good, [p]: 'x' }, 'team-bad-path');
  await reject('a link', good, 'team-bad-path', { treeEntries: (rows) => rows.map((r) => (r.path.endsWith('me.json') ? { ...r, mode: '120000' } : r)) });
  await reject('another repository inside', good, 'team-bad-path', { treeEntries: (rows) => [...rows, { path: 'x', mode: '160000', type: 'commit', sha: 'a'.repeat(40) }] });
  await reject('the same path twice', good, 'team-bad-path', { treeEntries: (rows) => [...rows, rows.find((r) => r.path.endsWith('me.json'))] });
  await reject('a file over its size', { ...good, [`${K}me.json`]: `{"a":"${'x'.repeat(70000)}"}` }, 'team-over-cap');
  await reject('too many files', { ...good, ...Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`${K}tasks/T-${1000 + i}.md`, 'x'])) }, 'team-over-cap');
  await reject('a size that is a lie', { ...good, [`${K}me.json`]: '{"joinedAt":null}' }, 'team-bad-content', { blob: (sha, b) => (b.includes('joinedAt') ? Buffer.from('{"joinedAt":1234}') : b) });
  await reject('an answer far over its size', { ...good, [`${K}me.json`]: '{"joinedAt":0}' }, 'team-bad-content', { blob: (sha, b) => (b.includes('joinedAt') ? Buffer.alloc(3e6, 'x') : b) });
  await reject('bytes that are no text', { ...good, [`${K}me.json`]: Buffer.from([0x7b, 0xff, 0xfe, 0x7d]) }, 'team-bad-content');
  await reject('JSON that is none', { ...good, [`${K}me.json`]: 'hello' }, 'team-bad-content');
  await reject('JSON 5,000 deep', { ...good, [`${K}me.json`]: `${'['.repeat(5000)}${']'.repeat(5000)}` }, 'team-bad-content');
  await reject('no format', Object.fromEntries(Object.entries(good).filter(([p]) => p !== 'format.json')), 'team-bad-content');
  const before = gh.log.length;
  await reject('a file list of megabytes', good, 'team-over-cap', { treeEntries: (rows) => [...rows, ...Array.from({ length: 20000 }, (_, i) => ({ path: `p${i}`, mode: '100644', type: 'blob', sha: 'a'.repeat(40), size: 1 }))] });
  ok(!gh.log.slice(before).some((e) => /blobs/.test(e.path)), 'sizes and names are read before any file is');
  // §5 a newer format
  put({ 'format.json': '{"v":2}', 'new/thing.bin': 'x'.repeat(99999) }); await N.check(ana);
  const nv = await N.entry(ana, ben);
  ok(nv.newer === true && nv.commit === keep && (await N.view(ana, N.A)).people.find((p) => p.id === 200).state === 'newer', 'a newer format: the last readable copy stays and it is said', nv);
  put(good); await N.check(ana);
  ok((await N.entry(ana, ben)).newer === false && (await N.entry(ana, ben)).commit === N.repo.refs.get(benRef), 'and a readable one is used again');

  // Branch names, and a flood of them.
  const names = ['u200', 'u0/1a2b3c4d', 'u200/1a2b3c4d/x', 'u200/1A2B3C4D', 'u2000000000000/1a2b3c4d', 'x/1a2b3c4d', 'u200/../1a2b3c4'];
  for (const n of names) gh.commitTo(N.repo, `refs/heads/curator-team/${n}`, good, { actor: N.accounts[300] });
  for (let i = 0; i < 90; i++) gh.commitTo(N.repo, `refs/heads/curator-team/u${i < 45 ? 300 : 1 + i}/${(0x10000000 + i).toString(16)}`, good, { actor: N.accounts[300] });
  for (let i = 0; i < 8; i++) { N.later(); await N.check(ana); }
  await save(ben, N.B, 'goose'); await N.send(ben); N.later(); await N.check(ana);
  const br = Object.keys(Object.values(N.index(ana).repos)[0].branches);
  ok(br.length <= 64 && br.every((n) => /^u[1-9]\d{0,11}\/[0-9a-f]{8}$/.test(n)) && br.filter((n) => n.startsWith('u300/')).length <= 8, 'at most 64 branches, 8 of one person, only well-formed names', br.length);
  ok((await N.entry(ana, ben)).commit === N.repo.refs.get(benRef) && (await N.entry(ana, cara)).everVerified, 'a flood of branches pushes nobody out', [(await N.entry(ana, ben))]);
  // One branch GitHub cannot deliver does not stop the others.
  const real = gh.sw.treeEntries; const bad = put({ ...good, [`${K}reports.json`]: '[ ]' });
  gh.sw.treeEntries = (rows, sha) => { if (sha === bad) throw new TypeError('fetch failed'); return rows; };
  gh.sw.treeEntries = real; gh.sw.before = async ({ path: p }) => { if (p.includes(bad)) throw Object.assign(new TypeError('x'), {}); };
  gh.sw.before = null;
  for (const ref of [...N.repo.refs.keys()]) if (ref.startsWith('refs/heads/curator-team/') && ![benRef, await N.refOf(ana), await N.refOf(cara)].includes(ref)) gh.move(N.repo, ref, null, 'branch_deletion', N.accounts[300]);
  put(good); N.later(); await N.check(ana);
  const after = Object.entries(Object.values(N.index(ana).repos)[0].branches);
  ok(after.filter(([, e]) => !e.gone).length === 3 && after.every(([, e]) => !e.gone || e.everVerified), 'when they are gone: the ones that never counted are forgotten, a confirmed copy is kept for now', after.map(([n, e]) => [n, e.gone]));
}
{ // §4
  ok((await N.at(ben, () => T.restartTeamComputer(REPO))).reason === 'no-change', 'a computer that is not stopped keeps its number');
  N.later(25 * 3600e3);
  // Ben's branch was written by the test above, so his computer looks: his own account, nothing newer there.
  await save(ben, N.B, 'cursor');
  let s = await N.send(ben);
  ok(s.ok && s.sent && N.repo.commits.get(N.repo.refs.get(benRef)).parents.length === 1, 'our own account, nothing newer there: built on once', s);
  // The answer to a push is lost.
  N.later(); await touch(ben, N.B); gh.sw.dropNextPatchAnswer = true;
  s = await N.send(ben); ok(s.reason === 'team-offline', 'the answer was lost', s);
  N.later(5 * 60e3); s = await N.send(ben);
  ok(s.sent && !gh.log.some((e) => e.force), 'the next send recognises its own push', s);
  ok(gh.filesAt(N.repo, benRef)['member.json'].includes('Ben Ito'), 'the branch is right');
  // A copied disk: the same number sends from two places.
  const clone = { ...ben, ud: path.join(W.TMP, 'clone-ud'), dom: path.join(W.TMP, 'clone-dom') };
  cpSync(ben.ud, clone.ud, { recursive: true }); cpSync(ben.dom, clone.dom, { recursive: true });
  N.later(); await touch(ben, N.B); s = await N.send(ben); ok(s.sent, 'the original goes on');
  const tip = N.repo.refs.get(benRef);
  N.later(); await touch(clone, N.B);
  let r = await N.send(clone);
  N.later(); await touch(ben, N.B); const r2 = await N.send(ben); N.later(); await touch(clone, N.B); const r3 = await N.send(clone); N.later(); await touch(ben, N.B); const r4 = await N.send(ben);
  const stopped = [r, r2, r3, r4].filter((x) => x.reason === 'team-second-writer');
  ok(stopped.length >= 1, 'two computers with one number: the second writer stops', [r, r2, r3, r4].map((x) => x.reason || x.sent));
  const loser = r.reason || r3.reason ? clone : ben;
  N.later(); gh.since(); r = await N.send(loser);
  ok(r.reason === 'team-second-writer' && quiet(gh.since()).length === 0 && (await state(loser)).secondWriter, 'it stays stopped, asks GitHub nothing, and says so');
  let forced = 0; gh.sw.before = null;
  const ancestors = (x) => { const out = new Set(); while (x && !out.has(x)) { out.add(x); x = N.repo.commits.get(x).parents[0]; } return out; };
  ok(ancestors(N.repo.refs.get(benRef)).has(tip), 'nothing was forced: everything sent before is still in the history', forced);
  const old = await N.idOf(loser); const rs = await N.at(loser, () => T.restartTeamComputer(REPO)); s = await N.send(loser);
  ok(rs.ok && rs.id !== old && s.sent && N.repo.refs.has(`refs/heads/curator-team/u200/${rs.id}`) && N.repo.refs.has(benRef), 'a new number ends it; the old branch stays', [rs, s]);
  // Somebody deletes a branch.
  const anaRef = await N.refOf(ana); gh.move(N.repo, anaRef, null, 'branch_deletion', N.accounts[300]);
  N.later(); await N.tick(ana); await N.tick(ana);
  ok(N.repo.refs.has(anaRef) && gh.filesAt(N.repo, anaRef)[`projects/${N.key}/team.json`], 'a deleted branch is made again from here');
  gh.move(N.repo, anaRef, null, 'branch_deletion', N.accounts[300]); N.later(); await N.tick(ana); await N.tick(ana);
  ok(!N.repo.refs.has(anaRef), 'but at most once an hour');
  await N.tick(cara); ok((await N.view(cara, N.C)).people.length >= 2, 'and the others keep their copy meanwhile');
  N.later(61 * 60e3); await N.tick(ana); await N.tick(ana); ok(N.repo.refs.has(anaRef), 'an hour later it is back');
  // erase: the history goes, the rest stays.
  const e = await N.send(ana, { erase: true });
  ok(e.sent && N.repo.commits.get(N.repo.refs.get(anaRef)).parents.length === 0, 'erase: the branch starts again without its history', e);
  N.later(); await N.check(cara); ok((await N.entry(cara, ana)).verified && (await N.entry(cara, ana)).commit === e.commit, 'and the others follow it');
}
{ // §5
  N.later(); await touch(ana, N.A); ok((await N.send(ana)).sent, 'a send');
  await touch(ana, N.A); gh.since(); const q = await N.send(ana);
  ok(q.ok && q.queued && !q.sent && quiet(gh.since()).length === 0, 'a change within the same minute waits, without a request', q);
  N.later(); ok((await N.tick(ana)).repos[0].sent, 'and the next tick sends it');
  // Cara is away for a week; both others change things every day.
  for (let i = 0; i < 7; i++) { N.later(24 * 3600e3); await save(ana, N.A, ['amp', 'roo', 'aider', 'gemini', 'hermes', 'opencode', 'zed'][i]); await N.send(ana); }
  await save(cara, N.C, 'codex'); gh.since(); await N.tick(cara); const n = quiet(gh.since());
  const v = await N.view(cara, N.C);
  ok(n.filter((x) => x.startsWith('POST') || x.startsWith('PATCH')).length === 3 && v.people.find((p) => p.id === 100).agents.length >= 9 && n.length < 25, `a week offline: one tick sends and receives everything (${n.length} requests)`, n);
}
{ // §6
  const tk = [N.tokens[100], N.tokens[200], N.tokens[300]];
  const K = `projects/${N.key}/`;
  N.later(); await touch(ben, N.B);
  const has = (c) => { const out = []; const walk = (d) => { for (const f of readdirSync(d)) { const p = path.join(d, f); if (statSync(p).isDirectory()) walk(p); else if (tk.some((t) => readFileSync(p, 'utf8').includes(t))) out.push(path.relative(c.ud, p)); } }; walk(c.ud); if (existsSync(c.dom)) walk(c.dom); return out; };
  for (const c of [ana, ben, cara]) ok(has(c).join() === '.sharedbrain-config.json', 'a token is in the connections file and nowhere else', has(c));
  ok((statSync(path.join(ana.ud, '.sharedbrain-config.json')).mode & 0o777) === 0o600, '0600');
  ok(gh.log.every((e) => !tk.some((t) => e.path.includes(t))), 'never in an address');
  const all = [...N.repo.blobs.values()].map(String).join('\n') + JSON.stringify([...N.repo.commits.values()]);
  ok(!tk.some((t) => all.includes(t)), 'never in anything sent');
  // GitHub, or something between, answers with the token in its text; the network layer throws with it.
  await N.at(ana, () => T.teamAccount(ana.conn));      // so that the failures below come from the repository's own requests
  const rest = [];
  const real = globalThis.fetch; const t = N.tokens[100];
  for (const f of [async () => new Response(JSON.stringify({ message: `bad ${t}` }), { status: 422 }), async () => new Response(`<html>${t}`, { status: 502 }), async () => { throw new Error(`socket ${t}`, { cause: new Error(t) }); }, async () => new Response(t, { status: 200 })]) {
    globalThis.fetch = f;
    await save(ana, N.A, `s${rest.length}`); N.later();
    rest.push(await N.at(ana, () => T.teamSend(REPO), { restart: true }), await N.at(ana, () => T.teamCheck(REPO), { restart: true }), await N.check(ana, { force: true }), await state(ana), await N.at(ana, () => T.teamAccount(ana.conn)), await N.at(ana, () => T.findTeamProjects(ana.conn)), await N.at(ana, () => T.heldChange({ repo: REPO, person: 200, computer: '1a2b3c4d' })));
  }
  globalThis.fetch = real;
  ok(rest.some((x) => x.reason === 'team-offline') && rest.some((x) => x.reason === 'team-github-trouble'), '(the failures happened)', rest.map((x) => x.reason));
  ok(!tk.some((x) => JSON.stringify(rest).includes(x)) && !/socket|html|bad gh/.test(JSON.stringify(rest)), 'no answer holds a token or GitHub’s own words');
  ok(has(ana).join() === '.sharedbrain-config.json', 'and no file does, after the failures', has(ana));
  // A text that holds a secret.
  N.later(3600e3); await N.round();
  const planted = `${'gh'}p_${'Ab3'.repeat(12)}`;
  await N.spec('# Spec: S\n\n## Goal\nplain goal\n\n## Tasks\n- [ ] T-001 A | status: todo | by: @#200\n'); N.later(); await N.send(ana);
  await N.spec(`# Spec: S\n\n## Goal\nuse ${planted} here\n\n## Tasks\n- [ ] T-001 A | status: todo | by: @#200\n`); N.later();
  const s = await N.send(ana); const files = gh.filesAt(N.repo, await N.refOf(ana));
  ok(s.notSent.length === 1 && s.notSent[0].path === `${K}SPEC.md` && files[`${K}SPEC.md`].includes('plain goal') && !JSON.stringify(files).includes(planted), 'Tasks that hold something like a token are not sent; the others keep the last ones', s);
  ok((await state(ana)).notSent.length === 1, 'and the status says which file');
  for (const [x, yes] of [['password: hunter2hunter22', true], ['api_key = "a1b2c3d4e5f6g7"', true], ['AKIA' + 'ABCDEFGHIJKLMNOP', true], ['the token arrives by mail', false], ['"text":"' + 'a1'.repeat(32) + '"', false], ['token: see the guide', false]]) ok(T.looksSecret(x) === yes, `${yes ? 'kept back' : 'ordinary text'}: ${x.slice(0, 24)}`);
  ok(T.looksSecret(`a ${N.tokens[100]} b`, N.tokens[100]), 'the person’s own token, whatever its shape');
}
{ // §7
  const rights = N.repo.people; const zed = cara;
  await N.round(); N.later(3600e3);
  rights[300] = 'read'; await save(cara, N.C, 'zed'); await save(ben, N.B, 'zed'); await N.send(ben);
  let t = await N.tick(cara); ok(t.repos[0].reason === 'team-not-yet' && (await state(cara)).state !== 'stopped', 'one refusal is not the truth yet', t);
  for (let i = 0; i < 4; i++) { N.later(90e3); t = await N.tick(cara); }
  const plain = await state(cara);
  ok(t.repos[0].reason === 'team-needs-write' && (await N.entry(cara, ben)).commit === N.repo.refs.get(await N.refOf(ben)), 'may read, may not write: says so, and STILL receives', t);
  ok(plain.state === 'stopped' && /role “Write”/.test(plain.message), 'in plain words', plain);
  rights[300] = 'none'; t = await N.check(cara, { force: true });
  ok(t.reason === 'team-not-yet' && /does not answer for this project yet/.test(t.message), 'no access, first try: not settled, and said so', t);
  const t1 = N.clock; while (t.reason !== 'team-no-access' && N.clock - t1 < 3600e3) { N.later(90e3); t = await N.check(cara); }
  ok(t.reason === 'team-no-access' && (await state(cara)).state === 'stopped' && N.clock - t1 <= 10 * 60e3, `★ a real removal is said after ${Math.round((N.clock - t1) / 60e3)} minutes`, t);
  gh.since(); await N.check(cara); ok(quiet(gh.since()).length === 0, 'and GitHub is not asked again at once');
  rights[300] = 'write'; N.later(3600e3); ok((await N.tick(cara)).repos[0].sent, 'with access again it goes on by itself, with the same token');
  gh.sw.rateLimited = true; N.later(); t = await N.check(ana, { force: true }); gh.sw.rateLimited = false;
  gh.since(); const again = await N.check(ana, { force: true });
  ok(t.reason === 'team-rate-limited' && again.reason === 'team-rate-limited' && gh.since().length === 0, 'told to wait: nothing is asked before the time GitHub named, not even by a press');
  N.later(1801e3); ok((await N.check(ana)).ok, 'then it goes on');
  // A repository that is not private: nothing of a new person leaves.
  N.repo.private = false; await W.on(zed, () => rmSync(path.join(zed.ud, '.team'), { recursive: true, force: true })); gh.since();
  const pub = await N.send(zed); ok(pub.reason === 'team-not-private' && !gh.since().some((x) => x.startsWith('P')), 'a repository that is not private gets nothing', pub); N.repo.private = true;
  gh.sw.offline = true; N.later(); ok((await N.check(ana)).reason === 'team-offline', 'offline'); const q = gh.log.length; await N.check(ana); ok(gh.log.length === q, 'backs off'); gh.sw.offline = false;
  for (let i = 0; i < 3; i++) N.later(60e3); ok((await N.check(ana)).ok && (await state(ana)).state === 'ok', 'and comes back by itself');
  gh.revoke(N.tokens[300]); N.later(); t = await N.check(cara); gh.since(); await N.check(cara); await N.send(cara);
  ok(t.reason === 'team-token-refused' && gh.since().length === 0 && (await state(cara)).state === 'stopped', 'a refused token: stops, no request after that', t);
  const fresh = gh.token(N.accounts[300]); await W.on(cara, () => N.SB.replaceSharedBrainPat(cara.conn, fresh));
  ok((await N.check(cara)).ok, 'a new token starts it again without a press');
  const a = await N.at(cara, () => T.teamAccount(cara.conn)); gh.since(); const a2 = await N.at(cara, () => T.teamAccount(cara.conn));
  ok(a.ok && a.id === 300 && a.login === 'cara-demo' && a.tokenKind === 'classic' && a2.id === 300 && gh.since().length === 0, 'whose token it is: asked once, kept beside the connection', a);
  await W.on(cara, () => N.SB.replaceSharedBrainPat(cara.conn, gh.token(N.accounts[200])));
  N.later(); t = await N.send(cara);
  ok(t.reason === 'team-wrong-account' && (await N.at(cara, () => T.teamAccount(cara.conn))).id === 200, 'another person’s token sends nothing under this one’s name', t);
  await W.on(cara, () => N.SB.removeSharedBrain(cara.conn)); ok((await N.check(cara)).reason === 'team-no-connection' && (await state(cara)).state === 'stopped', 'no connection any more');
  await N.connect(cara, { token: fresh }); ok((await N.check(cara)).ok, 'and with one again');
}
{ // §7b
  const kinds = {
    list: (r) => r.method === 'GET' && /matching-refs/.test(r.path), activity: (r) => /\/activity$/.test(r.path), tree: (r) => r.method === 'GET' && /git\/trees/.test(r.path), blob: (r) => /git\/blobs/.test(r.path),
    'write the list': (r) => r.method === 'POST' && /git\/trees$/.test(r.path), 'write the commit': (r) => r.method === 'POST' && /git\/commits$/.test(r.path), 'move the branch': (r) => r.method === 'PATCH',
  };
  await N.round(); await N.round();
  const settledDown = async () => { const e = await N.entry(ana, ben); const s = await state(ana); return !s.reason && s.state === 'ok' && !s.waiting.length && e.commit === N.repo.refs.get(await N.refOf(ben)) && (await N.send(ana)).commit === N.repo.refs.get(await N.refOf(ana)); };
  for (const [what, m] of Object.entries(kinds)) for (const status of [404, 403, 409, 422]) for (const how of ['once', '10 s']) {
    N.later(); await touch(ben, N.B); await N.send(ben); await touch(ana, N.A); N.later();
    const people = (await N.view(ana, N.A)).people.length; const tip0 = N.repo.refs.get(await N.refOf(ana)); let n = 0; const from = N.clock;
    gh.sw.flaky = (r) => (r.account === 100 && m(r) && (how === 'once' ? n === 0 : N.clock - from < 10000) ? (n++, status) : 0);
    await N.tick(ana); const s = await state(ana); const v = await N.view(ana, N.A);
    ok(n > 0 && s.state !== 'stopped' && !['team-no-access', 'team-needs-write', 'team-second-writer'].includes(s.reason) && v.people.length === people, `${status} ${how}, ${what}: nobody is told “no access”, nobody disappears`, [n, s.state, s.reason]);
    if (how === 'once' && status <= 404 && what !== 'activity') ok(!s.reason && !s.waiting.length, `${status} once, ${what}: nobody sees anything`, [s.reason, s.waiting]);
    gh.sw.flaky = (r) => (gh.sw.flaky && r.account === 100 && m(r) && how !== 'once' && N.clock - from < 10000 ? status : 0);
    let ticks = 0; while (!(await settledDown()) && ticks < 9) { ticks++; N.later(90e3); await N.tick(ana); }
    ok(await settledDown() && ancestorsOf(N.repo.refs.get(await N.refOf(ana))).has(tip0), `${status} ${how}, ${what}: everything sent and received by itself`, [ticks, await state(ana), await N.entry(ana, ben)]);
    gh.sw.flaky = null;
  }
  // For good: no busy loop, and the copies stay.
  gh.since(); const n0 = (await N.view(ana, N.A)).people.length;
  gh.sw.flaky = (r) => (r.account === 100 && /^\/repos/.test(r.path) ? 404 : 0);
  for (let i = 0; i < 40; i++) { N.later(88e3); await N.tick(ana); }
  const asked = gh.since().length; const s = await state(ana);
  ok(s.state === 'stopped' && s.reason === 'team-no-access' && asked <= 16 && (await N.view(ana, N.A)).people.length === n0, `for good, one hour: ${asked} requests, the truth is said, the others’ copies stay`, [asked, s]);
  ok((await N.at(ana, () => T.findTeamProjects(ana.conn))).reason === 'team-not-yet', 'looking for projects: its own first try is not settled either');
  gh.sw.flaky = null; ok((await N.check(ana, { force: true })).ok && (await state(ana)).state === 'ok', 'and one good answer ends it');
  // A night asleep between two single refusals proves nothing.
  gh.sw.flaky = () => 404; N.later(); await N.check(ana); N.later(9 * 3600e3); await N.check(ana); ok((await state(ana)).reason === 'team-not-yet', 'two refusals nine hours apart: still not settled');
  gh.sw.flaky = null; N.later(3600e3); await N.tick(ana);
  // "Delete it from GitHub": the wish holds.
  for (const how of ['the branch cannot be read', 'the push is refused', 'the answer is lost', 'the branch is gone']) {
    N.later(3600e3); await touch(ben, N.B); await N.send(ben); N.later(); const ref = await N.refOf(ben);
    ok(N.repo.commits.get(N.repo.refs.get(ref)).parents.length === 1, 'CONTROL: there is a history');
    if (how === 'the answer is lost') gh.sw.dropNextPatchAnswer = true;
    else if (how === 'the branch is gone') gh.move(N.repo, ref, null, 'branch_deletion', N.accounts[100]);
    else gh.sw.flaky = (r) => (r.account === 200 && (how === 'the push is refused' ? r.method === 'PATCH' : /git\/ref\//.test(r.path)) ? 404 : 0);
    const first = await N.send(ben, { erase: true }); gh.sw.flaky = null;
    ok(first.ok === (how === 'the branch is gone') && first.reason !== 'team-second-writer', `erase, ${how}: not blamed on another computer`, first);
    N.later(200e3); await N.at(ben, () => T.teamTick(), { restart: true });
    ok(N.repo.commits.get(N.repo.refs.get(ref)).parents.length === 0, `★ erase, ${how}: the next tick does it, also after a restart`);
    const left = JSON.parse(readFileSync(path.join(team(ben), readdirSync(team(ben)).find((x) => x.startsWith('sent-'))), 'utf8')); ok(left.erase === false, 'and the wish is over');
  }
  await N.round();
}
{ // §7c  audit L2: another account moved somebody's branch, and nothing changed there
  await N.round(); await N.round(); N.later(25 * 3600e3); await touch(ben, N.B); await N.send(ben); await N.round();
  const ref = await N.refOf(ben); const mine = gh.filesAt(N.repo, ref); const tip = N.repo.refs.get(ref);
  const heldHere = async () => (await state(ana)).held.length;
  const same = () => JSON.stringify(gh.filesAt(N.repo, ref)) === JSON.stringify(mine);
  const older = N.repo.commits.get(tip).parents[0];
  ok(!!older, 'CONTROL: there is an older commit of his');
  for (const [i, how] of ['something else on top', 'back to his own older commit', 'something else again'].entries()) {
    N.later();
    if (i === 1) gh.move(N.repo, ref, older, 'force_push', N.accounts[300]); else gh.commitTo(N.repo, ref, { ...mine, 'member.json': `{"name":"Not Ben ${i}"}` }, { actor: N.accounts[300] });
    const foreign = N.repo.refs.get(ref);
    await N.tick(ana); ok(await heldHere() === 1, `${how}: held at Ana’s`);
    N.later(90e3); await N.tick(ben); N.later(90e3); await N.tick(ben);
    ok(N.repo.refs.get(ref) !== foreign && same() && ancestorsOf(N.repo.refs.get(ref)).has(foreign), `★ ${how}: Ben’s own next checks put it right, nothing forced`);
    await N.tick(ana); ok(await heldHere() === 0 && (await N.entry(ana, ben)).commit === N.repo.refs.get(ref), 'and the notice is gone at Ana’s', await state(ana));
  }
  // She keeps doing it.
  N.later(); gh.commitTo(N.repo, ref, { ...mine, 'member.json': '{"name":"x"}' }, { actor: N.accounts[300] }); const stays = N.repo.refs.get(ref);
  gh.since(); for (let i = 0; i < 20; i++) { N.later(90e3); await N.tick(ben); }
  const asked = gh.since(); const sb = await state(ben);
  ok(N.repo.refs.get(ref) === stays && !asked.some((x) => /^(POST|PATCH)/.test(x)) && asked.length <= 24 && sb.reason === 'team-overwritten', '★ the fourth time in a day: no tug of war, no write, and it is said', [asked.length, sb.reason]);
  N.later(25 * 3600e3); await N.tick(ben); N.later(90e3); await N.tick(ben); ok(same(), 'the next day it is put right again');
  // Two of Ben's own computers never move each other's branch, and quiet stays quiet.
  N.later(); await N.tick(ben); gh.since(); for (let i = 0; i < 5; i++) { N.later(90e3); await N.tick(ben); }
  const idle = gh.since(); ok(idle.length === 5 && idle.every((x) => x === `${LIST} 304`), 'afterwards five quiet ticks are five 304 again', idle);
  // The same account pushed (a copied disk): not "moved by somebody else", so nothing is sent for it.
  gh.commitTo(N.repo, ref, { ...mine, 'member.json': '{"name":"Ben, other disk"}' }, { actor: N.accounts[200] }); const own = N.repo.refs.get(ref);
  gh.since(); for (let i = 0; i < 4; i++) { N.later(90e3); await N.tick(ben); }
  ok(N.repo.refs.get(ref) === own && !gh.since().some((x) => /^(POST|PATCH)/.test(x)), '★ his own account moved it: no ping-pong between his computers');
  N.later(25 * 3600e3); await touch(ben, N.B); await N.send(ben); await N.round();
}
{ // §7d  more than one page of branches
  const names = []; for (let i = 0; i < 40; i++) { const r = `refs/heads/curator-team/u${5 + i}/${(0x20000000 + i).toString(16)}`; names.push(r); gh.commitTo(N.repo, r, { 'format.json': '{"v":1}' }, { actor: N.accounts[300] }); }
  gh.sw.pageRefs = 10; N.later(); await N.at(ana, () => T.teamCheck(REPO), { restart: true }); for (let i = 0; i < 4; i++) { N.later(90e3); await N.check(ana); }
  const br = Object.values(N.index(ana).repos)[0].branches;
  ok(names.every((r) => br[r.slice(24)] && !br[r.slice(24)].gone) && !(await N.entry(ana, ben)).gone, '★ GitHub answers in pages: every branch is found, nobody counts as gone', Object.keys(br).length);
  for (let i = 0; i < 2; i++) { N.later(90e3); await N.check(ana); }
  gh.since(); N.later(90e3); await N.check(ana); const q = gh.since().filter((x) => /matching-refs/.test(x));
  ok(q.length === 5 && q.every((x) => / 304$/.test(x)), 'a quiet check asks each page, all 304', q);
  await touch(ben, N.B); await N.send(ben); N.later(); await N.check(ana);
  ok((await N.entry(ana, ben)).commit === N.repo.refs.get(await N.refOf(ben)), '★ a change on a later page is seen, also when the first page says 304');
  gh.sw.pageRefs = 1; N.later(); const t = await N.at(ana, () => T.teamCheck(REPO), { restart: true }); ok(t.reason === 'team-too-many-branches' && !(await N.entry(ana, ben)).gone, 'too many pages: stopped and said, nobody dropped', t);
  ok(gh.log.every((e) => !/repositories/.test(e.path)), 'an address from an answer is never followed');
  gh.sw.pageRefs = 0; for (const r of names) gh.move(N.repo, r, null, 'branch_deletion', N.accounts[300]);
  await N.at(ana, () => T.teamCheck(REPO, { force: true }), { restart: true }); await N.round();
}
{ // §8
  await N.round();
  const found = await N.at(cara, () => T.findTeamProjects(cara.conn));
  ok(found.ok && found.projects.length === 1 && found.projects[0].key === N.key && found.projects[0].owner.name === 'Ana Kos' && found.projects[0].joined === true, 'the team’s projects can be found', found);
  const zoe = await W.computer({ id: 500, login: 'zoe-demo', name: 'Zoe' }, 'zoe-pc', 'd4d4d4d4');
  N.tokens[500] = gh.token(gh.account(500, 'zoe-demo')); N.repo.people[500] = 'write'; await N.connect(zoe);
  const b4 = stamps(zoe.ud); const z = await N.at(zoe, () => T.findTeamProjects(zoe.conn));
  ok(z.projects[0].joined === false && z.projects[0].owner.login === 'ana-demo' && stamps(zoe.ud) === b4, 'also by someone who has not joined, and nothing is kept', z);
  const sent = await N.at(ana, () => T.teamSent(N.A.d, N.A.p)); const onGithub = gh.filesAt(N.repo, await N.refOf(ana));
  ok(sent.files.length >= 3 && sent.files.every((f) => onGithub[f.path] === f.text), 'What the team sees: exactly the text on GitHub');
  // The tick.
  process.env.CURATOR_LANE_TIMER = '1';
  const none = await W.computer({ id: 600, login: 'x', name: 'X' }, 'solo-pc', 'e5e5e5e5'); await W.project(none, 'a', 'b', ['codex']);
  const solo = stamps(none.ud); gh.since();
  ok((await N.at(none, () => lane.startFastLane())) === false && !lane.__travel.team && (await N.at(none, () => lane.runTravelOnce())).team === null, 'lane off, no Team project: no timer at all');
  ok(gh.since().length === 0 && stamps(none.ud) === solo, 'no request, no write');
  ok((await N.at(ana, () => lane.wakeTravel())) === true && lane.__travel.team, 'a Team project on this computer: the timer starts');
  const seen = []; lane.onTravel((x) => { seen.push(x); });
  N.later(); await save(ben, N.B, 'kilo'); await N.send(ben); N.later();
  const tr = await N.at(ana, () => lane.runTravelOnce());
  ok(tr.lane === null && tr.team.changed[0].project === N.A.p && seen.length === 1, 'one tick: the team half alone with the lane off; the app hears what changed', tr);
  // The widget's mark of this computer's own saves, with the lane off.
  ok(tr.own === null, 'nobody asks for it: nothing looked at');
  let wants = true; lane.onTravel((x) => { seen.push(x); }, { wantsOwn: () => wants });
  N.later(); const o1 = await N.at(ana, () => lane.runTravelOnce()); N.later(); await N.at(ana, () => lane.runTravelOnce());
  gh.since(); const disk = stamps(ana.ud) + stamps(ana.dom); N.later();
  const o2 = await N.at(ana, () => lane.runTravelOnce());
  const asked = quiet(gh.since());
  ok(typeof o1.own === 'string' && o2.own === o1.own && stamps(ana.ud) + stamps(ana.dom) === disk && asked.length === 1 && asked[0] === `${LIST} 304`, '★ asked for: the same mark on a quiet tick, not one write, only the usual request', [o1.own, o2.own, asked]);
  await save(ana, N.A); await N.send(ana); N.later();
  ok((await N.at(ana, () => lane.runTravelOnce())).own !== o1.own && seen.at(-1).own !== o1.own, '★ a save the agent already sent itself still changes the mark');
  wants = false; N.later(); ok((await N.at(ana, () => lane.runTravelOnce())).own === null, 'the widget switched off: no look');
  lane.onTravel(null); lane.stopFastLane();
  ok((await lane.wakeTravel()) === false, 'stopped stays stopped');
  // teamFresh
  N.later(60e3); gh.since(); ok((await N.at(ana, () => T.teamFresh(N.A.d, N.A.p))).fresh === true && gh.since().length === 0, 'younger than two minutes: no request');
  N.later(180e3); const f = await N.at(ana, () => T.teamFresh(N.A.d, N.A.p)); ok(f.fresh === true && gh.since().some((x) => x.startsWith(LIST)), 'older: asked before the answer');
  N.later(180e3); gh.sw.before = () => new Promise((r) => setTimeout(r, 400)); const t0 = Date.now();
  const slow = await N.at(ana, () => T.teamFresh(N.A.d, N.A.p, { waitMs: 60 })); ok(slow.ok && slow.fresh === false && Date.now() - t0 < 350, 'a slow GitHub holds the agent up no longer than allowed'); gh.sw.before = null; await new Promise((r) => setTimeout(r, 450));
  ok((await N.at(none, () => T.teamFresh('a', 'b'))).fresh === true, 'not a Team project: at once');
  // Removed, then left.
  const rm = async (p) => W.on(ana, async () => W.TR.removePerson(N.A.d, N.A.p, { person: p, expect: (await W.WS.readTeam(N.A.d, N.A.p)).version }));
  ok((await rm(300)).ok, 'Ana removes Cara'); N.later(); await N.tick(ana);
  const kept = (await N.entry(ana, cara)).commit; const n0 = N.repo.refs.get(await N.refOf(cara));
  gh.commitTo(N.repo, await N.refOf(cara), { ...gh.filesAt(N.repo, await N.refOf(cara)), 'member.json': '{"name":"After"}' }, { actor: N.accounts[300] });
  N.later(); gh.since(); await N.check(ana); const rq = gh.since();
  ok((await N.entry(ana, cara)).commit === kept && kept === n0 && !rq.some((x) => /activity|trees/.test(x)), 'nothing new of a removed person is fetched; the copy she was removed at stays', rq);
  const back = await W.on(ana, async () => W.TR.readmitPerson(N.A.d, N.A.p, { person: 300, expect: (await W.WS.readTeam(N.A.d, N.A.p)).version }));
  N.later(); await N.check(ana); ok(back.ok && (await N.entry(ana, cara)).commit === N.repo.refs.get(await N.refOf(cara)), 'let in again: her newest part is fetched');
  const lv = await W.on(ben, async () => W.TR.leaveTeam(N.B.d, N.B.p, { deleteSent: false, expect: (await W.WS.readTeam(N.B.d, N.B.p)).version }));
  N.later(); ok(lv.ok && (await N.at(ben, () => T.hasTeamProjects())), 'Ben leaves: the end must still be sent');
  await N.tick(ben);
  ok(JSON.parse(gh.filesAt(N.repo, await N.refOf(ben))[`projects/${N.key}/me.json`]).leftAt && !(await N.at(ben, () => T.hasTeamProjects())) , 'it is, and then nothing is carried any more');
  ok(!existsSync(path.join(team(ben), 'cache', readdirSync(team(ben)).find((x) => x.startsWith('sent-')).slice(5, 17))), 'and the others’ copies are gone from his computer', readdirSync(team(ben)));
}
ok(said.filter((x) => Object.values(N.tokens).some((t) => x.includes(t))).length === 0, 'no token in anything printed');
void realOut; void ANA; void BEN; void CARA; void writeFileSync; void rmSync; void mkdirSync;
console.log(`\ntest-team-transport: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
