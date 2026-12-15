#!/usr/bin/env node
/**
 * test-live-team-check.js — OFFLINE. The live test the owner runs by hand
 * (scripts/live-team-check.mjs), against the fake GitHub only.
 *   §1 a whole run on an organization, step by step: invitation, role, the
 *      empty repository; verdict yes; nothing left behind; no token, account
 *      name or repository name in anything it says.
 *   §2 a GitHub that believes the commit's author → verdict no.
 *   §3 it refuses: public, not empty, read-only, one account twice, not an
 *      address, stopped half way (and still cleans up).
 *   §5 a moment's 404, 409, 422: waited for and reported, by step and by call; one
 *      that stays ends the test after two minutes; a wanted "no" is not waited for.
 *   §4 the terminal: a hidden answer is never echoed; nothing is taken from the
 *      command line, a pipe or the environment.
 */
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeFakeGithub } from './fixtures/fake-github.js';
import { runLiveTest, resultTable, readLine, Stop } from './live-team-check.mjs';

let pass = 0; let fail = 0;
const ok = (c, label, d) => { if (c) pass++; else { fail++; console.log(`  ✗ ${label}${d === undefined ? '' : `\n      ${JSON.stringify(d).slice(0, 900)}`}`); } };
const REPO = 'acme-demo/empty-test';

function world({ ownerType = 'Organization', people = { 100: 'admin' }, isPrivate = true, empty = true, kindB = 'fine-grained' } = {}) {
  let t = 1_800_000_000_000;
  const gh = makeFakeGithub({ now: () => t });
  const a = gh.account(100, 'ana-demo'); const b = gh.account(200, 'ben-demo');
  const r = gh.repo(REPO, { ownerType, people, isPrivate, empty });
  const w = { gh, a, b, r, ta: gh.token(a), tb: gh.token(b, { kind: kindB }), said: [], answers: [], hidden: null, hook: null };
  w.hidden = [w.ta, w.tb];
  w.io = {
    ask: async (q) => { w.said.push(q); if (/owner\/name/.test(q)) return REPO; if (w.hook) { const x = await w.hook(q); if (x !== undefined) return x; } return ''; },
    askHidden: async (q) => { w.said.push(q); return w.hidden.shift() || ''; },
    say: (l) => w.said.push(l), fetch: gh.fetch, sleep: async (ms) => { t += ms; }, now: () => t,
  };
  w.run = async () => { const x = await runLiveTest(w.io); w.text = w.said.join('\n') + resultTable(x); return x; };
  return w;
}
const leaks = (w) => ['ana-demo', 'ben-demo', 'acme-demo', 'empty-test', w.ta, w.tb].filter((s) => w.text.includes(s));
const left = (w) => [...w.r.refs.keys()].filter((x) => x.includes('curator-team'));
let all1 = false;
const answer = (x, q) => (x.rows.find(([k]) => k.startsWith(q)) || [])[1];

{ // §1
  const w = world();
  w.gh.sw.activityDelayMs = 4000;
  w.hook = (q) => {
    if (/already open|already accept/.test(q)) return 'no';
    if (/accept the invitation/.test(q)) w.r.people[200] = 'read';
    if (/role "Write"/.test(q)) w.r.people[200] = 'write';
  };
  const x = await w.run();
  ok(x.verdict === 'yes' && x.cleaned, 'verdict yes, cleaned', x.rows);
  ok(left(w).length === 0 && !('README.md' in w.gh.filesAt(w.r, 'refs/heads/main')), 'no test branch and no test file is left', left(w));
  ok(leaks(w).length === 0, 'no token, account or repository name in anything it says', leaks(w));
  ok(/refused \(GitHub answers 409\)/.test(answer(x, 'First write, the direct way')), 'the empty repository refuses the first direct write');
  ok(/works/.test(answer(x, 'The same write after')), 'and takes it after a first file');
  ok(/no \(GitHub answers 404\)/.test(answer(x, 'Before the invitation: open')) && /no \(GitHub answers 404\)/.test(answer(x, 'Invited, not accepted yet: open')), 'before access: the answer GitHub gives is in the table');
  ok(answer(x, 'Accepted, same token as before: open') === 'yes' && /no \(GitHub answers 403\), and says "may write": no/.test(answer(x, 'Accepted, same token as before: send')), 'a member without Write can open and cannot send', answer(x, 'Accepted, same token as before: send'));
  ok(answer(x, 'With the role Write, same token: send') === 'yes', 'with Write the same token sends');
  ok(/GitHub answers 304, and does not count it/.test(answer(x, 'Asking again')), 'the conditional request is measured');
  ok(/after [45]/.test(answer(x, 'The first account makes a branch')), 'how soon the list shows a push is measured', answer(x, 'The first account makes a branch'));
  ok(w.gh.log.every((e) => e.path.startsWith('/user') || e.path.startsWith(`/repos/${REPO}`)), 'only the named repository is ever opened');
}
{ // a step that could not be tested says so
  const w = world({ kindB: 'classic' });
  w.hook = (q) => { if (/already open/.test(q)) return 'no'; if (/already accept/.test(q)) { w.r.people[200] = 'write'; return 'yes'; } };
  const x = await w.run();
  ok(x.verdict === 'yes' && /NOT TESTED/.test(answer(x, 'Invited, not accepted yet')) && /NOT TESTED .*Base permissions/.test(answer(x, 'A member without the role Write')) && /NOT TESTED/.test(answer(x, 'A fine-grained token')), 'accepted too early, could write at once, older token: each is named as not tested', x.rows);
}
{ // §2
  const w = world({ people: { 100: 'admin', 200: 'write' }, ownerType: 'User', kindB: 'classic' });
  w.gh.sw.actorFrom = 'author'; w.hook = (q) => (/already open/.test(q) ? 'yes' : undefined);
  const x = await w.run();
  ok(x.verdict === 'no' && /Do not switch Team projects on/.test(w.text) && left(w).length === 0, 'a GitHub that believes the commit author → NO', x.rows);
  const n = world({ people: { 100: 'admin', 200: 'write' } });
  n.gh.sw.actorMissing = true; n.hook = (q) => (/already open/.test(q) ? 'yes' : undefined);
  ok((await n.run()).verdict === 'no', 'a list without an account → NO');
}
{ // §3
  const wrote = (w) => w.gh.log.some((e) => e.method !== 'GET');
  for (const [label, o, re] of [['public', { isPrivate: false }, /not private/], ['not empty', { empty: false }, /not empty/], ['read-only', { people: { 100: 'read' } }, /cannot write/]]) {
    const w = world(o); const x = await w.run();
    ok(re.test(w.text) && x.verdict === 'unknown' && !wrote(w), `refused: ${label}, nothing written`, w.said);
  }
  const same = world(); same.hidden = [same.ta, same.gh.token(same.a)]; await same.run();
  ok(/two accounts/.test(same.text) && !wrote(same), 'refused: one account twice');
  const bad = world(); bad.io.ask = async () => 'not an address'; await bad.run();
  ok(/owner\/name/.test(bad.text) && bad.gh.log.length === 0, 'refused: not an address, before any request');
  const stop = world({ people: { 100: 'admin', 200: 'write' } });
  stop.hook = () => { throw new Stop('You stopped the test.'); };
  const x = await stop.run();
  ok(x.verdict === 'unknown' && x.cleaned && left(stop).length === 0 && !('README.md' in stop.gh.filesAt(stop.r, 'refs/heads/main')), 'stopped half way: cleaned up');
  const wild = world(); wild.io.fetch = async () => { throw new Error(`boom ${wild.ta}`); }; await wild.run();
  ok(leaks(wild).length === 0, 'an error text with a token in it is never printed');
}
{ // §5
  const access = { people: { 100: 'admin', 200: 'write' }, ownerType: 'User', kindB: 'classic' };
  const moment = async (o, flaky, people = access) => { const w = world(people); w.hook = (q) => (/already open/.test(q) ? 'yes' : undefined); let from = 0; w.gh.sw.flaky = (r) => flaky(r, () => { from = from || w.io.now(); return w.io.now() - from; }); w.x = await w.run(); return w; };
  const push = (r) => r.method === 'PATCH' && r.account === 200;
  const row = (w) => (w.x.rows.find(([k]) => k.startsWith('A moment at GitHub')) || [])[1] || '';
  for (const status of [404, 409, 422]) {
    const w = await moment({}, (r, age) => (push(r) && age() < 7000 ? status : 0));
    ok(w.x.verdict === 'yes' && w.x.cleaned && new RegExp(`^${status}, then 200 after [78][0-9.]* s \\(worked\\); open the repository: 200; read the branch: 200; the first account reads it: 200$`).test(row(w)), `★ ${status} for 7 seconds at the push: the test goes on, and says how long and that only the push was refused`, [w.x.verdict, row(w)]);
    ok(w.x.rows.some(([k]) => k === 'A moment at GitHub, second account: push over the branch') && leaks(w).length === 0, 'at which step and whose; no name, no token', leaks(w));
  }
  const all = await moment({}, (r, age) => (r.account === 200 && /\/git\/ref/.test(r.path) && !/matching/.test(r.path) && all0(r, age) ? 404 : 0));
  function all0(r, age) { return push(r) || all1 ? ((all1 = true), age() < 4000) : false; }
  ok(all.x.verdict === 'yes' && /read the branch: 404;/.test(row(all)) && /the first account reads it: 200/.test(row(all)), '★ the fresh branch not visible to one account is told apart', row(all));
  const ever = await moment({}, (r) => (push(r) ? 404 : 0));
  ok(ever.x.verdict === 'unknown' && ever.x.cleaned && left(ever).length === 0 && /did NOT work in 12\d/.test(row(ever)) && /GitHub answered 404 when the test tried to push over the branch/.test(ever.text), 'for good: stops after two minutes, says so, cleans up', [row(ever), ever.x.rows.at(-1)]);
  const n = ever.gh.log.filter((e) => e.method === 'PATCH').length; ok(n > 5 && n < 30, `and no busy loop (${n} tries)`);
  const calm = await moment({}, () => 0);
  ok(answer(calm.x, 'A moment at GitHub') === 'none in this run' && calm.gh.log.filter((e) => e.method === 'PATCH').length === 4, 'nothing odd: said, and the refused push is tried once only', calm.gh.log.filter((e) => e.method === 'PATCH').length);
  const send = await moment({}, (r, age) => (r.account === 200 && r.method === 'POST' && /git\/refs$/.test(r.path) && age() < 5000 ? 404 : 0));
  ok(/^yes \(first 404\), after [5-9]/.test(answer(send.x, 'Access given before this test: send')) && send.x.verdict === 'yes', 'just after access was given: waited for, and how long', answer(send.x, 'Access given before this test: send'));
  const many = (w) => answer(w.x, 'More than 30 branches');
  ok(many(calm) === 'yes (35 of 35)' && calm.x.cleaned && left(calm).length === 0 && /about a minute and a half/.test(calm.text) && /one a second/.test(calm.text), '★ 35 branches in one answer: yes; said before it starts how long; all deleted', many(calm));
  const paged = world(access); paged.gh.sw.pageRefs = 30; paged.hook = (q) => (/already open/.test(q) ? 'yes' : undefined); paged.x = await paged.run();
  ok(/^no \(\d+ of 35; GitHub names a next page: yes\)$/.test(many(paged)) && paged.x.cleaned && left(paged).length === 0 && paged.x.verdict === 'yes', '★ GitHub answers in pages: no, and all deleted too', [many(paged), left(paged).length]);
  const cut = world(access); cut.hook = paged.hook; let made = 0; const f = cut.io.fetch;
  cut.io.fetch = async (u, i) => { if (!/Cleaning/.test(cut.said.join()) && i.method === 'POST' && /git\/refs$/.test(u) && ++made > 20) throw new Stop('You stopped the test.'); return f(u, i); };
  cut.x = await cut.run(); ok(/You stopped/.test(cut.text) && made === 21 && cut.x.cleaned && left(cut).length === 0, 'stopped in the middle of them: all deleted', left(cut).length);
  const gaps = calm.gh.log.length; ok(gaps < 400, `about ${gaps} requests in a whole run`);
  const once = new Set(); const clean = await moment({}, (r) => (r.method === 'DELETE' && r.account === 100 && /refs/.test(r.path) && !once.has(r.path) && once.add(r.path) ? 404 : 0));
  ok(once.size > 30 && clean.x.cleaned && left(clean).length === 0, '★ a 404 while cleaning up is not taken for “deleted”', left(clean));
  const stay = await moment({}, (r) => (r.method === 'DELETE' && /refs/.test(r.path) && r.account === 100 ? 404 : 0));
  ok(stay.x.cleaned === false && /could not be deleted/.test(stay.text), 'and what stays is said');
}
{ // §4
  const input = new EventEmitter(); let raw = null;
  Object.assign(input, { isTTY: true, setRawMode: (v) => { raw = v; }, setEncoding() {}, resume() {}, pause() {} });
  let out = ''; const output = { write: (s) => { out += s; } };
  const p = readLine(input, output, 'Token: ', { hidden: true });
  ok(raw === true, 'the terminal does not echo while a token is typed');
  input.emit('data', '\x1b[200~abcSECRETx\x1b[201~'); input.emit('data', '\x7f'); input.emit('data', '\r');
  ok((await p) === 'abcSECRET' && out === 'Token: \n' && raw === false, 'a pasted token is read whole and nothing of it is shown', out);
  const q = readLine(input, output, '', { hidden: true }); input.emit('data', '\x03');
  ok(await q.then(() => false, (e) => e instanceof Stop), 'Ctrl-C stops');
  const file = fileURLToPath(new URL('./live-team-check.mjs', import.meta.url));
  const arg = spawnSync(process.execPath, [file, 'x'.repeat(40)], { encoding: 'utf8' });
  ok(arg.status === 2 && /nothing on the command line/.test(arg.stdout) && !arg.stdout.includes('xxxx'), 'an argument is refused and not repeated');
  const pipe = spawnSync(process.execPath, [file], { input: 'a\nb\n', encoding: 'utf8' });
  ok(pipe.status === 2 && /yourself in a terminal/.test(pipe.stdout), 'a pipe is refused');
  const src = readFileSync(file, 'utf8');
  ok(!/from '\.|import\('|writeFile|createWriteStream|appendFile/.test(src) && (src.match(/\benv\.\w+/g) || []).every((x) => x === 'env.NODE_DEBUG' || x === 'env.NODE_OPTIONS'), 'it loads nothing of the app, writes no file, reads no setting from the environment');
}
console.log(`\ntest-live-team-check: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
