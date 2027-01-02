#!/usr/bin/env node
/**
 * OFFLINE — v4.27.0, what the trial with real agents found (1 January 2027). Fed with GitHub's real answers of that trial
 * (fixtures/pass-trial.json, cut to the fields the app reads, repository and account renamed, times moved to now).
 *
 *   §1 Home's row, Home's box and the project's page say the same at every recorded step, and ten minutes later
 *   §2 sent again after the look: the newer report counts again
 *   §3 STOP: one row for the project, a changed order and a question stay in sight, comments are read while it is on
 *   §4 the words: what passView and Home draw of a stopped project
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter } from './test-helpers/orchestration-world.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('pass-after-trial');
const { WS, DOMAINS, TMP } = W;
globalThis.fetch = () => { throw new Error('a real request'); };
const C = await import(W.mod('src/brain/pass-check.js'));
const PullCheck = await import(W.mod('src/brain/pull-check.js'));
const NS = await import(W.mod('src/brain/needs-summary.js'));
const Comp = await import(W.mod('src/routes/computers.js'));
const { tasksPayload } = await import(W.mod('src/brain/orchestration-view.js'));
const { setProjectRepo } = await import(W.mod('src/brain/config.js'));
const { passView, homeWords, STOPPED } = await import(W.mod('src/public/next/shared/pass-view.js'));
const HM = await import(W.mod('src/public/next/views/home/model.js'));

const TRIAL = JSON.parse(readFileSync(new URL('./fixtures/pass-trial.json', import.meta.url), 'utf8')).steps;
const D = 'work'; const P = 'trial';
W.makeDomain(D);
const M = WS.machineId();
const FOLDER = path.join(TMP, 'repo');
mkdirSync(path.join(FOLDER, '.git'), { recursive: true });
writeFileSync(path.join(FOLDER, '.git', 'config'), '[remote "origin"]\n\turl = git@github.com:ana-org/site.git\n');
await WS.createProject(D, P, {});
await WS.saveWorkingState(D, { project: P, scope: 'claude-code', headline: 'start', nowState: 'x', harness: 'claude-code' });
setProjectRepo(D, P, FOLDER);

const MIN = 60 * 1000;
const iso = (ms) => new Date(ms).toISOString();
const T0 = Date.now() - 1000;
let clock = T0;
const asked = [];
/** One recorded step as GitHub answers it, its moment moved to `clock`. */
function serve(stepNo) {
  const raw = TRIAL[stepNo];
  const shift = clock - Date.parse(raw.at);
  const s = JSON.parse(JSON.stringify(raw).replace(/"(20\d\d-\d\d-\d\dT[\d:.]+Z)"/g, (_, t) => JSON.stringify(iso(Date.parse(t) + shift))));
  PullCheck.__setPullCheckForTest({ now: () => clock });
  const fetchImpl = async (url) => {
    const u = new URL(url); const rest = u.pathname.replace('/repos/ana-org/site', ''); asked.push(rest);
    const json = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (rest.endsWith('/heads/task/')) return json(s.task);
    if (rest.endsWith('/heads/claim/')) return json(s.claim);
    if (rest === '/pulls') return json(u.searchParams.get('state') === 'closed' ? s.closed : s.open);
    if (rest === '/activity') return json(s.activity.filter((a) => (!u.searchParams.get('activity_type') || a.activity_type === u.searchParams.get('activity_type')) && (!u.searchParams.get('ref') || a.ref === u.searchParams.get('ref'))));
    const c = /^\/issues\/(\d+)\/comments$/.exec(rest); if (c) return json(s.comments[c[1]] || []);
    const o = /^\/contents\/\.curator\/tickets\/(T-\d+)\.md$/.exec(rest);
    if (o) { const t = s.contents[o[1] + '@' + u.searchParams.get('ref')]; return t ? json({ type: 'file', encoding: 'base64', size: t.length, content: Buffer.from(t).toString('base64') }) : json({ message: 'Not Found' }, 404); }
    const n = /^\/pulls\/(\d+)$/.exec(rest);
    if (n) { const p = [...s.open, ...s.closed].find((x) => x.number === Number(n[1])); return p ? json({ ...p, merged: p.merged_at !== null }) : json({ message: 'Not Found' }, 404); }
    if (rest === '') return json({ default_branch: 'main' });
    throw new Error('not recorded: ' + rest);
  };
  C.__setPassCheckForTest({ now: () => clock, readToken: () => ({ ok: true, token: 'github_pat_' + 'x'.repeat(40) }), fetchImpl });
}
function report(list) {
  const dir = path.join(DOMAINS, D, 'state', P, 'claude-code', M);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'workers.json'), JSON.stringify({ v: 1, saved: iso(clock), workers: list, plans: [] }));
  Comp.invalidatePresence();
}
const out = (ids, at, more = {}) => ids.map((id) => ({ id: 'w-' + id, harness: 'claude-code', where: 'cloud', task: id, pass: true, sent: iso(at), started: iso(at), heard: iso(at), ...more }));
/** What the three places say now: the project's page, Home's rows, the tasks in Home's box. */
async function said() {
  const payload = await tasksPayload(D, P);
  const { pass } = await C.passNow(D, P, payload);
  const items = payload.passReport.items;
  const view = passView({ check: pass, report: payload.passReport, asks: C.asksOf(D, P, { items }), stuck: C.stuckOf(D, P, { items }), by: 'Claude' });
  const rows = await NS.readNeedsRows(clock, clock);
  const home = HM.homeNeeds({ taskNeeds: rows, split: true, now: clock });
  Comp.invalidatePresence();
  const presence = await Comp.presenceKept(clock);
  const box = ((presence.workers && presence.workers.items) || []).filter((w) => w.where === 'cloud' && !w.ended);
  return { pass, view, rows, home, row: home.find((r) => r.cls === 'pass') || null, box: box.map((w) => w.task).sort(), gone: ((presence.workers && presence.workers.gone) || []).map((g) => g.task).sort(), held: box.filter((w) => w.held).map((w) => w.task), states: Object.fromEntries(box.map((w) => [w.task, w.state])) };
}
const ALL = ['T-101', 'T-102', 'T-103', 'T-104', 'T-105', 'T-106'];
/** The two pages never contradict each other: same number in the cloud, and the box holds exactly what is out there. */
function agree(s, name) {
  const v = s.view; const there = [...v.places].filter(([, p]) => p.place === 'cloud' || p.place === 'not-taken').map(([id]) => id).sort();
  ok(JSON.stringify(s.box) === JSON.stringify(there), `${name}: Home's box holds what the project's page shows out there`, { box: s.box, there });
  const n = v.counts.cloud;
  const same = !s.row ? v.out === (v.counts.stopped || 0) : n ? s.row.title.startsWith(n === 1 ? '1 task is in the cloud' : `${n} tasks are in the cloud`) : v.line.startsWith(s.row.title.split(',')[0]);
  ok(same, `${name}: Home's row counts as the project's line does`, { row: s.row && s.row.title, line: v.line });
}

section('§1 Home and the project\'s page, at the recorded steps');
{
  // Nobody has looked yet: the agents' word, as before.
  C.__setPassCheckForTest(null);
  report(out(ALL, T0 - 50 * MIN));
  const s = await said();
  ok(s.row && s.row.title === '6 tasks are in the cloud' && s.box.length === 6, 'before any look Home repeats the agents', s.row);
}
{
  serve('17'); report(out(ALL, T0 - 50 * MIN));
  await C.checkPass(D, P, { pressed: true });
  let s = await said();
  ok(s.view.line === 'No task in the cloud, 6 closed without a merge.', '17, all closed: the project\'s line', s.view.line);
  ok(s.row && s.row.title === 'No task in the cloud, 6 closed without a merge' && !/since/.test(s.row.detail) && s.row.fix.label === 'Bring it back' && s.view.button === 'back', '17: Home says the same, no longer "6 tasks are in the cloud"', s.row);
  ok(s.box.length === 0, '17: nothing stands in the box In the cloud', s.box); agree(s, '17');
  const n = asked.length;
  clock = T0 + 11 * MIN;
  s = await said();
  ok(s.pass.state === 'unknown' && s.view.line === 'No task in the cloud, 6 closed without a merge.' && s.row.title === 'No task in the cloud, 6 closed without a merge' && s.box.length === 0,
    '11 minutes later: closed stays closed, on both pages', { pass: s.pass.state, line: s.view.line, row: s.row && s.row.title, box: s.box });
  ok(!/close this computer/.test(s.view.line), 'and nothing is promised of an old look');
  ok(asked.length === n, 'Home and the page asked GitHub nothing for it');
  clock = T0;
}
{
  serve('13'); report(out(['T-101', 'T-102', 'T-103', 'T-104'], T0 - 45 * MIN));
  await C.checkPass(D, P, { pressed: true });
  const s = await said();
  ok(s.view.line === '4 tasks finished in the cloud.' && s.row.title === '4 tasks finished in the cloud' && s.box.length === 0 && s.gone.join() === 'T-101,T-102,T-103,T-104', '13, four checked: finished, on both pages', { line: s.view.line, row: s.row, box: s.box }); agree(s, '13');
}
{
  serve('02'); report(out(['T-101', 'T-102', 'T-103'], T0 - 20 * MIN));
  await C.checkPass(D, P, { pressed: true });
  const s = await said();
  ok(s.view.counts.notTaken > 0 && /not taken yet/.test(s.row.title) && /not taken yet/.test(s.view.line), '02, nobody took a task: Home says it too', { line: s.view.line, row: s.row.title }); agree(s, '02');
  ok(Object.values(s.states).every((x) => x === 'sent'), '02: and the box calls no agent at work', s.states);
  // The sender says "started", no claim is there: GitHub decides, as on the project's page.
  report(out(['T-101', 'T-102', 'T-103'], T0 - 20 * MIN, { taken: iso(T0 - 15 * MIN) }));
  const t = await said();
  ok(t.states['T-103'] === 'sent', 'a report that says taken, without a claim there, is not "started" in the box', t.states);
}
{
  serve('08'); report(out(['T-101', 'T-102', 'T-103', 'T-104'], T0 - 45 * MIN));
  await C.checkPass(D, P, { pressed: true });
  const s = await said();
  ok(s.view.rows[0].kind === 'asks' && s.view.rows[0].id === 'T-104' && s.home[0].title === 'T-104 waits for your answer' && s.box.join() === 'T-104', '08, a question with Claude\'s foot under it: read on both pages, the three finished ones are gone from the box', { rows: s.view.rows, box: s.box }); agree(s, '08');
}

section('§2 sent again after the look');
{
  serve('17'); report(out(ALL, T0 - 50 * MIN));
  await C.checkPass(D, P, { pressed: true });
  clock = T0 + MIN;
  report(out(['T-101'], T0 + 30000));
  const s = await said();
  ok(s.pass.state === 'unknown' && !s.pass.ended?.some((t) => t.id === 'T-101') && s.row.title === '1 task is in the cloud' && s.box.join() === 'T-101', 'a task sent again is in the cloud again until the next look', { pass: s.pass, row: s.row, box: s.box });
  clock = T0;
}

section('§3 STOP');
{
  serve('16'); report(out(ALL, T0 - 50 * MIN)); asked.length = 0;
  await C.checkPass(D, P, { pressed: true });
  const s = await said();
  const kinds = s.view.rows.map((r) => r.kind);
  ok(kinds.filter((k) => k === 'stopped').length === 1 && !kinds.includes('not-taken'), 'one row for the project, not one for each task', s.view.rows);
  ok(s.view.rows.find((r) => r.kind === 'stopped').reason === STOPPED && /pull request #25\./.test(s.view.rows.find((r) => r.kind === 'stopped').detail), 'it names the pull request that carries the label', s.view.rows);
  ok(s.view.rows.some((r) => r.kind === 'order' && r.id === 'T-105'), 'T-105: its changed order is still said', s.view.rows);
  ok(asked.includes('/issues/24/comments'), 'the comments are read while STOP is on');
  const h = s.home.filter((r) => r.cls === 'stuck');
  ok(h.length === 2 && h.some((r) => r.title === 'T-105 was not taken' && r.order) && h.some((r) => r.title === STOPPED && !r.order && /#25\./.test(r.detail)), 'Home has the same two rows', h);
  const { waitsForYou } = await import(W.mod('src/public/next/shared/waits-for-you.js'));
  ok(waitsForYou(h.find((r) => r.title === STOPPED)) === false, 'his own STOP does not light the dot');
  ok(s.view.places.get('T-106').words === 'in the cloud · stopped' && /1 not taken yet, 1 stopped/.test(s.view.line) && !/close this computer/.test(s.view.line), 'the words of the task and the line', s.view.line);
  ok(s.held.join() === 'T-106', 'in Home\'s box T-106 stands as stopped', s.held);
  agree(s, '16');
  clock = T0 + 11 * MIN;
  const later = C.stuckOf(D, P);
  ok(later.some((x) => x.what === 'stopped' && x.pr === 25) && C.askedProjects().length === 1, 'kept until the next look', later);
  ok(!C.stuckOf(D, P, { tasks: ALL.map((id) => ({ id, state: 'merged' })) }).length, 'gone when nothing is out any more');
  clock = T0;
}
{
  const SHA = (n) => String(n).padStart(40, 'c');
  const pull = (id, number, labels, draft = true) => ({ number, state: 'open', merged: false, mergedAt: null, createdAt: iso(T0 - 30 * MIN), updatedAt: iso(T0 - 20 * MIN), head: SHA(number), branch: id, sameRepo: true, labels, defaultBranch: 'main', draft });
  const place = (labels, comments = []) => C.placeTasks({ pulls: [pull('task/T-001', 1, labels), pull('feature/x', 2, ['pass-stop'])], taskRefs: [{ name: 'task/T-001', sha: SHA(1) }], claimRefs: [], orders: new Map([['T-001', true]]), creations: new Map(), talk: new Map([['T-001', { comments }]]), owner: 'ana-org', closed: [], closedComplete: true, sent: new Map(), known: new Map(), board: [], machine: M, now: T0 });
  const q = { id: 5, opening: 'Question (T-001): which?', author: 'ana-org', association: 'OWNER', at: iso(T0) };
  const a = place(['pass-claude', 'pass-me'], [q]);
  ok(a.tasks[0].asks === true && a.tasks[0].stopped === true && a.asks.size === 1 && a.stopPr === 2, 'an open question stays a question while STOP is on', a.tasks);
  const v = passView({ check: { state: 'checked', tasks: a.tasks }, asks: [{ id: 'T-001', pr: 1 }] });
  ok(v.rows.map((r) => r.kind).join() === 'asks,stopped' && !/close this computer/.test(v.line), 'both rows, and no promise', v);
  const o = place(['pass-claude', 'pass-me'], [{ ...q, opening: 'Order does not match (T-001): changed' }]);
  ok(o.tasks[0].order === true && passView({ check: { state: 'checked', tasks: o.tasks } }).rows.some((r) => r.kind === 'stopped'), 'the only task has a changed order: STOP is still said', o.tasks);
  // The look saw the task on a computer again (`pass-here`); the report still says cloud.
  serve('17'); report(out(['T-103'], T0 - 50 * MIN));
  const { passRows } = await import(W.mod('src/brain/pass-reports.js'));
  const here = { state: 'checked', checkedAt: iso(T0), tasks: [{ id: 'T-103', place: 'here', lab: 'claude', since: null, pr: 20 }] };
  const items = [{ id: 'w', task: 'T-103', place: 'cloud', open: true, sentAt: iso(T0 - MIN), takenAt: null }];
  ok(passRows([{ domain: D, project: P, items, check: here }]).length === 0 && passRows([{ domain: D, project: P, items }]).length === 1, 'GitHub shows it back on a computer: no row "in the cloud" on Home');
  ok(place(['pass-claude']).tasks[0].stopped === true, 'CONTROL: a task without a question is stopped');
}

section('§4 the words');
{
  // Seen in the picture: with the task gone from the box, its agent's card said "In progress" and the sentence "Two agents are working".
  const { whoModel } = await import(W.mod('src/public/next/views/home/pictures/who-model.js'));
  const now = Date.now();
  const pres = (workers) => ({ ok: true, now: iso(now), thisComputer: { key: 'k', name: 'Studio Mac' }, here: [{ id: 'claude-code', label: 'Claude Code', state: 'in-use-now', inUseNow: true, lastUsedAt: iso(now), agent: 'claude-code/' + M, task: { id: 'T-001', title: 'Basket', state: 'in-progress', project: P } }], others: [], people: [], workers });
  const m1 = HM.presenceModel(pres({ items: [], gone: [{ task: 'T-001', domain: D, project: P, how: 'finished' }] }), { now });
  const m2 = HM.presenceModel(pres({ items: [] }), { now });
  ok(m1.chips[0].task.untaken === true && !/working on/.test(HM.aliveSentence(m1)) && /working on/.test(HM.aliveSentence(m2)), 'a task that ended in the cloud: nobody is said to work on it here', [HM.aliveSentence(m1), HM.aliveSentence(m2)]);
  const card = (how) => JSON.stringify(whoModel(pres({ items: [], gone: [{ task: 'T-001', domain: D, project: P, how }] }), { now }));
  ok(/finished in the cloud/.test(card('finished')) && /closed without a merge/.test(card('closed')), 'and its agent\'s card says how it ended');
  ok(homeWords({ cloud: 2, notTaken: 1, back: 1, closed: 0 }) === '2 tasks are in the cloud, 1 not taken yet, 1 finished', 'Home: in the cloud and the rest');
  ok(homeWords({ cloud: 1, notTaken: 0, back: 0, closed: 0, here: 3, elsewhere: 2 }) === '1 task is in the cloud', 'Home says nothing of what is on computers');
  ok(homeWords({ cloud: 0, notTaken: 0, stopped: 2, back: 0, closed: 0 }) === '', 'all stopped: no second row beside the row of STOP');
}
done('pass after trial');
process.exit(0);
