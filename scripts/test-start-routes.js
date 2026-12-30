#!/usr/bin/env node
/**
 * test-start-routes.js — OFFLINE (v4.26.0, P6; musts 4 to 7 and 12 on the server's side). The routes of a start list over
 * HTTP, in a world of invented data with a fake home. Each check that starts nothing compares the whole world before and after.
 *
 *   §1 reading: the page's fields, nothing written by a GET, nothing for another site, no path or name in a log
 *   §2 the ticket: for the basis on the screen, not too early, once, its own list, not after the file changed, not after 10 minutes
 *   §3 something new: what changed, field by field; no ticket without "I have seen it"
 *   §4 the press: the run, the steps, what Home is told; a second press; an agent's list that goes on is no part of it
 *   §5 two lists, Put away, drafts, the folder for projects
 *   §6 stopped halfway, Finish; Undo says what happened, not what was expected; a start of another computer
 */
import http from 'node:http';
import path from 'node:path';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as W from './test-helpers/start-world.mjs';
import { counter } from './test-helpers/setup-install-world.js';

const { ok, eq, section, done } = counter();
const w = W.makeDirs('start-routes');
const m = await W.load(w);
m.RUNS.onUndoneBack(null);   // the route itself hands it in
const R = await import('../src/routes/start.js');
const PG = await import('../src/brain/start-page.js');
const { default: express } = await import('express');
const { apiErrorHandler } = await import('../src/brain/user-errors.js');
const logs = []; for (const k of ['error', 'warn', 'log', 'info']) { const was = console[k]; console[k] = (...a) => { const t = a.join(' '); if (/\[start|yoga|Projects/.test(t) && !/^\s*[✓✗]/.test(t)) logs.push(t); was(...a); }; }

const undo = { preview: { ok: true, what: 'brain', goes: 'trash', why: null }, done: { ok: true, what: 'brain', goes: 'trash', kept: [] }, calls: [] };
const standIn = { heldByBackup: async () => 'no', sentBefore: async () => 'no',
  undoer: { previewUndo: async (id) => { undo.calls.push(['preview', id]); return undo.preview; }, undoRun: async (id, _deps, o) => { undo.calls.push(['undo', id, o && o.expect]); const run = m.RUNS.loadRun(id); if (undo.done.ok) { await m.RUN.writeStarted(undo.done.brain || run.snapshot.list.brain, run.snapshot.list.project, { state: 'off', run: id }); await m.RUNS.saveRun({ ...run, state: 'undone', undo: { answer: undo.done } }); await m.SL.writeApp(run.listId, { end: { state: 'undone', at: new Date().toISOString(), runId: id } }); } return undo.done; } } };
const deps = (more = {}) => R.__setStartDepsForTest({ ...standIn, ...more });
deps();

const app = express(); app.use(express.json()); app.use('/api/start', R.default); app.use('/api', apiErrorHandler);
const srv = http.createServer(app); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const { port } = srv.address();
const own = { origin: `http://localhost:${port}`, 'sec-fetch-site': 'same-origin' };
const ask = (method, url, body, headers = own) => new Promise((resolve, reject) => {
  const text = body === undefined ? undefined : JSON.stringify(body);
  const q = http.request({ host: '127.0.0.1', port, method, path: `/api/start${url}`, headers: { ...(text ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } : {}), ...headers } }, (res) => {
    let s = ''; res.on('data', (x) => { s += x; }); res.on('end', () => { let j = null; try { j = JSON.parse(s); } catch { /* none */ } resolve({ status: res.statusCode, body: j, head: res.headers }); });
  });
  q.on('error', reject); q.end(text);
});
const get = (id) => ask('GET', `/${id}`).then((r) => r.body);
const ticket = (id, b) => ask('POST', `/${id}/ticket`, b);
const press = (id, t, headers) => ask('POST', `/${id}/press`, { ticket: t }, headers);
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const world = () => JSON.stringify([W.tree(w.HOME, { times: true }), W.tree(w.DOM, { times: true })]);
const all = () => JSON.stringify([W.tree(w.HOME, { times: true }), W.tree(w.DOM, { times: true }), W.tree(w.UD, { times: true, skip: (r) => /^logs/.test(r) })]);
const no = (r, status, reason) => r.status === status && r.body.ok === false && r.body.reason === reason && typeof r.body.error === 'string';
const CC = { id: 'claude-code', name: 'Claude Code (terminal)' };
const send = async (list = W.LIST, o = {}) => (await m.SL.saveList({ sentAs: 'claude-code', ready: true, list, ...o }));
const file = (id, app2 = false) => path.join(w.UD, '.start', 'lists', `${id}${app2 ? '.app' : ''}.json`);
// The two seconds and the ten minutes by a clock that is moved on, not by waiting.
const realNow = performance.now.bind(performance); let ahead = 0; performance.now = () => realNow() + ahead;
const later = (ms = 2100) => { ahead += ms; };

try {
  section('§1 reading');
  eq('nothing sent yet', (await ask('GET', '/')).body, { ok: true, lists: [], halfway: [], elsewhere: [] });
  ok('and nothing was made by asking', !existsSync(path.join(w.UD, '.start')));
  const s = await send(); const A = s.listId;
  let before = all();
  let p = await get(A);
  eq('without a folder for projects: that is said', p.problems, [{ reason: 'no-parent', error: 'Choose the folder for your projects first.' }]);
  await ask('GET', '/'); ok('★ no GET writes a byte', all() === before);
  ok('so there is no ticket', no(await ticket(A, { what: 'start', basis: p.basis }), 409, 'no-parent'));
  const seenOf = (id) => { try { return JSON.parse(readFileSync(file(id, true), 'utf8')).shown; } catch { return null; } };
  ok('but what the page showed is noted, and nothing else', seenOf(A).basis === p.basis && (await get(A)).state === 'ready' && !existsSync(path.join(w.UD, '.start', 'runs')));
  eq('no folder is kept yet', (await ask('GET', '/parent')).body, { ok: true, path: null, display: null });
  for (const [bad, reason] of [[w.HOME, 'folder-refused'], [w.DOM, 'folder-refused'], [path.join(w.HOME, 'nowhere'), 'parent-gone'], ['Projects', 'folder-refused'], ['/', 'folder-refused']]) ok(`the folder ${path.basename(bad) || '/'} is refused (${reason})`, no(await ask('PUT', '/parent', { path: bad }), 409, reason));
  const put = await ask('PUT', '/parent', { path: `${w.PARENT}/` });
  ok('the folder is kept', put.status === 200 && put.body.path === w.PARENT && m.cfg.getStartParent() === w.PARENT, put.body);
  before = all(); p = await get(A);
  const { basis, instructions, computer, savedAt, ...rest } = p;
  eq('★ the page, field by field', rest, {
    ok: true, id: A, state: 'ready', run: null, record: null, sentAs: CC,
    makes: { brain: { name: 'yoga-studio', isNew: true, onPhone: false }, project: 'yoga-booking', folder: { name: 'yoga-booking', in: w.PARENT, display: path.join(w.PARENT, 'yoga-booking') }, repository: true },
    connect: rest.connect, goal: W.LIST.goal, plans: CC, builds: [{ id: 'codex', name: 'Codex' }], checks: [{ id: 'antigravity', name: 'Antigravity' }],
    atOnce: 2, plannerMayStart: [{ id: 'antigravity', name: 'Antigravity' }], tasks: [{ title: 'Show the classes', by: { id: 'codex', name: 'Codex' } }],
    leftForYou: [{ kind: 'sign-in', harness: 'codex', name: 'Codex' }], note: null, problems: [], changes: [],
  });
  ok('who gets connected, the instructions whole, the basis, the computer', rest.connect.some((c) => c.id === 'codex') && instructions.file === 'AGENTS.md' && /get_project_context/.test(instructions.text) && instructions.marker === 'yoga-studio/yoga-booking' && /^[0-9a-f]{64}$/.test(basis) && !!computer && !!savedAt, [rest.connect, instructions.file]);
  eq('Home', (await ask('GET', '/')).body.lists, [{ id: A, state: 'ready', project: 'yoga-booking', brain: 'yoga-studio', sentAs: CC, savedAt }]);
  ok('★ reading it writes nothing, also not that it was shown', all() === before);
  ok('★ the folder he chose himself is nothing new to him', p.state === 'ready' && seenOf(A).basis === p.basis);
  for (const url of ['/', `/${A}`, '/parent']) ok(`another site reads nothing: ${url === '/' ? url : url.replace(A, ':id')}`, (await ask('GET', url, undefined, { 'sec-fetch-site': 'cross-site' })).status === 403);
  ok('kept by no browser', (await ask('GET', `/${A}`)).head['cache-control'] === 'no-store');
  ok('no such list, no such name', no(await ask('GET', '/000000000000'), 404, 'list-unknown') && no(await ask('GET', '/..%2f..%2fx'), 404, 'list-unknown') && no(await ask('GET', '/__proto__'), 404, 'list-unknown'));

  section('§2 the ticket');
  for (const [name, headers] of [['no Origin', {}], ['a foreign Origin', { origin: 'https://pages.example' }], ['another site', { ...own, 'sec-fetch-site': 'cross-site' }]]) {
    const r = [await ask('POST', `/${A}/ticket`, { what: 'start', basis }, headers), await ask('POST', `/${A}/press`, { ticket: 'x' }, headers), await ask('POST', `/${A}/put-away`, {}, headers), await ask('PUT', '/parent', { path: w.HOME }, headers), await ask('POST', '/seen', { brain: 'a', project: 'b', version: 1 }, headers)];
    ok(`★ ${name}: no ticket, no press, nothing else`, r.every((x) => x.status === 403), r.map((x) => x.status));
  }
  const wasSeen = JSON.stringify(seenOf(A));
  for (const b of [{}, { what: 'begin', basis }, { what: 'start' }, { what: 'start', basis, list: {} }, { what: 'start', basis, seen: 'yes' }, { what: 'undo', basis }, []]) ok(`a body of the wrong shape: ${JSON.stringify(b).slice(0, 40)}`, no(await ticket(A, b), 400, 'unexpected_fields'));
  const other = await ticket(A, { what: 'start', basis: 'f'.repeat(64) });
  ok('★ another basis than today’s: refused, with the page of now', no(other, 409, 'list_changed') && other.body.page.basis === basis, other.body.reason);
  ok('all this noted nothing as shown', JSON.stringify(seenOf(A)) === wasSeen);
  let t = await ticket(A, { what: 'start', basis });
  ok('the ticket, for two seconds from now', t.status === 200 && Object.keys(t.body).join() === 'ok,ticket,readyAt,expiresAt', t.body);
  const shown = JSON.parse(readFileSync(file(A, true), 'utf8')).shown;
  ok('what was shown is noted, whole', shown.basis === basis && JSON.stringify(shown.list) === JSON.stringify(m.SL.readList(W.LIST).list));
  before = world();
  ok('★ too early: refused', no(await press(A, t.body.ticket), 409, 'ticket_early'));
  ok('a word beside the ticket: refused', no(await ask('POST', `/${A}/press`, { ticket: t.body.ticket, basis }), 400, 'unexpected_fields') && no(await ask('POST', `/${A}/press`, {}), 400, 'ticket_missing'));
  const B = (await send({ ...W.LIST, brain: 'garden-club', project: 'garden-diary', folder: 'garden-diary' })).listId;
  later();
  ok('★ pressed on another list: refused, and used up', no(await press(B, t.body.ticket), 409, 'ticket_unknown') && no(await press(A, t.body.ticket), 409, 'ticket_unknown'));
  t = await ticket(A, { what: 'start', basis }); later(10 * 60e3 + 10);
  ok('★ ten minutes later: refused', no(await press(A, t.body.ticket), 409, 'ticket_old'));
  const t1 = await ticket(A, { what: 'start', basis }); t = await ticket(A, { what: 'start', basis }); later();
  ok('a newer ticket voids the older one', no(await press(A, t1.body.ticket), 409, 'ticket_unknown'));
  await send({ ...W.LIST, tasks: [...W.LIST.tasks, { title: 'Cancel a booking', by: 'codex' }] }, { listId: A });
  ok('★ the list changed between ticket and press: nothing starts', no(await press(A, t.body.ticket), 409, 'list_changed') && world() === before && !m.RUNS.runOf(A));

  section('§3 something new'); let r0;
  p = await get(A);
  eq('changed, and what', [p.state, p.changes], ['changed', [{ where: 'tasks[1]', what: 'new', now: { title: 'Cancel a booking', by: 'codex' } }]]);
  ok('★ no ticket for what he has not looked at', no(await ticket(A, { what: 'start', basis: p.basis }), 409, 'not_seen') && (await get(A)).state === 'changed');
  ok('nor with the old basis and "seen"', no(await ticket(A, { what: 'start', basis, seen: true }), 409, 'list_changed') && (await get(A)).state === 'changed');
  t = await ticket(A, { what: 'start', basis: p.basis, seen: true }); p = await get(A);
  ok('“I have seen it”: the ticket, and nothing is new any more', t.status === 200 && p.state === 'ready' && p.changes.length === 0);
  ok('★ and again two seconds', no(await press(A, t.body.ticket), 409, 'ticket_early'));
  mkdirSync(path.join(w.HOME, '.codex'), { recursive: true }); writeFileSync(path.join(w.HOME, '.codex', 'config.toml'), 'model = "x"\n');
  later(); ok('★ this computer’s own part of the page changed: the press is refused', no(await press(A, t.body.ticket), 409, 'list_changed') && !m.RUNS.runOf(A));
  {
    // ★ The list changes while something stands in the way of it (must 5).
    const tea = { ...W.LIST, brain: 'tea-club', project: 'tea-room', folder: 'tea-room' }; const inWay = path.join(w.PARENT, 'tea-room'); mkdirSync(inWay);
    const G = (await send(tea)).listId; let g = await get(G);
    const end = m.REG.registerWrite('yoga-studio', 'ingest'); await ticket(G, { what: 'start', basis: (await get(G)).basis }); end();
    ok('while The Curator is busy nothing is noted', seenOf(G) === null);
    ok('a folder stands in the way: no ticket, and it is noted what he read', no(await ticket(G, { what: 'start', basis: g.basis }), 409, 'folder-exists') && seenOf(G).basis === g.basis);
    await send({ ...tea, goal: 'Another goal.', limits: { ...tea.limits, atOnce: 4 } }, { listId: G }); g = await get(G);
    ok('★ it changes meanwhile: marked as new', g.state === 'changed' && g.changes.map((x) => x.where).join() === 'goal,limits.atOnce', g.changes);
    await ticket(G, { what: 'start', basis: g.basis }); rmSync(inWay, { recursive: true }); g = await get(G);
    ok('★ the way is free: still new, no ticket without “I have seen it”', g.state === 'changed' && no(await ticket(G, { what: 'start', basis: g.basis }), 409, 'not_seen'));
    mkdirSync(inWay); r0 = await ticket(G, { what: 'start', basis: g.basis, seen: true });
    ok('“I have seen it” counts also while something stands in the way', no(r0, 409, 'folder-exists') && r0.body.page.state === 'ready' && (await get(G)).state === 'ready'); rmSync(inWay, { recursive: true });
    ok('seen: the ticket', (await ticket(G, { what: 'start', basis: g.basis, seen: true })).status === 200);
    await ask('POST', `/${G}/put-away`, {});
  }
  const L = m.SL.readList(W.LIST).list; const T = (...x) => x.map(([title, by = 'codex']) => ({ title, by }));
  const diff = (o, n = {}) => PG.changesBetween({ ...L, ...n }, { ...L, ...o }).map((c) => `${c.where} ${c.what} ${[c.old, c.now].filter((v) => v !== undefined).map((v) => (v.title ? v.title : v)).join('>')}`);
  eq('nothing', diff({}), []);
  eq('words, names and limits', diff({ goal: 'G', plans: 'codex', repository: false, newBrain: false, note: 'N', limits: { atOnce: 3, plannerMayStart: [] } }),
    ['newBrain changed a new brain>a brain you have', 'repository changed a repository>no repository', 'goal changed A page where people book a yoga class.>G', 'plans changed Claude Code (terminal) plans>Codex plans', 'limits.atOnce changed at most 2 at once>at most 3 at once', 'limits.plannerMayStart gone Antigravity may be started by the planner', 'note new N']);
  eq('a task put in front does not make the others new', diff({ tasks: T(['Zero'], ['One'], ['Two']) }, { tasks: T(['One'], ['Two']) }), ['tasks[0] new Zero']);
  eq('a task with another name, one with another builder, one gone', diff({ tasks: T(['Uno'], ['Two', 'opencode']) }, { tasks: T(['One'], ['Two'], ['Three']) }), ['tasks[0].title changed One>Uno', 'tasks[1].by changed Codex>OpenCode', 'tasks[2] gone Three']);
  eq('another order is something new too', diff({ tasks: T(['Two'], ['One']) }, { tasks: T(['One'], ['Two']) }).length, 1);
  eq('left for you', diff({ leftForYou: [{ kind: 'sign-in-github' }] }), ['leftForYou[0] new Sign in to GitHub', 'leftForYou[0] gone Sign in to Codex']);

  section('§4 the press');
  p = await get(A); t = await ticket(A, { what: 'start', basis: p.basis, ...(p.state === 'changed' ? { seen: true } : {}) }); later();
  let hold; const gateOpen = new Promise((r) => { hold = r; });
  // Held a second time before: the start has read the list and has saved no run yet.
  let atCheck; const reached = new Promise((r) => { atCheck = r; }); let goOn; const checked = new Promise((r) => { goOn = r; });
  deps({ afterStep: async (name) => { if (name === 'check') { atCheck(); await checked; } if (name === 'brain') await gateOpen; } });
  const pressed = Promise.all([press(A, t.body.ticket), press(A, t.body.ticket)]);
  await reached;
  const early = await ask('POST', `/${A}/put-away`, {}); goOn();
  ok('★ Put away while this list is just starting: refused, as while it runs', no(early, 409, 'busy'), early.body);
  const both = await pressed;
  const good = both.find((r) => r.status === 200);
  ok('★ pressed twice in one moment: one start', !!good && both.filter((r) => r.status === 200).length === 1 && no(both.find((r) => r !== good), 409, 'ticket_unknown') && good.body.what === 'start', both.map((r) => r.body));
  for (let i = 0; i < 100 && !(await get(A)).run.steps.some((x) => x.name === 'brain' && x.state === 'done'); i++) await wait(20);
  p = await get(A);
  ok('while it runs: its steps, no press, no Undo', p.state === 'started' && p.run.state === 'running' && p.run.canUndo === false && p.run.steps.map((x) => x.name).join() === 'folder,brain' && !p.work, p.run);
  ok('no second ticket and no Put away while it runs', no(await ticket(A, { what: 'start', basis: p.basis }), 409, 'list-over') && no(await ticket(A, { what: 'undo' }), 409, 'busy') && no(await ask('POST', `/${A}/put-away`, {}), 409, 'list-over'));
  ok('another list says busy, and changes for nobody', (await get(B)).problems.some((x) => x.reason === 'busy') && (await get(B)).state === 'ready');
  hold(); await m.RUN.startSettled(good.body.runId); deps();
  p = await get(A);
  ok('done: every step, when, on which computer, Undo', p.run.state === 'done' && p.run.steps.every((x) => x.state === 'done' || (x.name === 'connect' && x.state === 'partly')) && p.run.steps.length === 7 && p.run.computer === computer && p.run.canUndo && p.record.state === 'on' && p.record.version === 1, p.run);
  eq('where it stands', p.run.place, { brain: 'yoga-studio', project: 'yoga-booking' });
  { // The tick at the instructions is read from the folder: every file the list's agents read, or none.
    const file = path.join(w.PARENT, p.makes.folder.name, 'CLAUDE.md'); const was = readFileSync(file);
    const seen = [p.run.instructionsThere, p.work.word]; rmSync(file); const gone = (await get(A)).run.instructionsThere;
    writeFileSync(file, 'Mine.\n'); const other = (await get(A)).run.instructionsThere; writeFileSync(file, was);
    eq('★ the instructions: all files there; one gone; one that no longer leads there', [seen, gone, other, (await get(A)).run.instructionsThere], [[true, 'merged'], false, false, true]);
  }
  eq('★ how far it is: read, not said', [p.work.source, p.work.done, p.work.total, p.work.agents.find((a) => a.id === 'codex')], ['list', 0, 2, { id: 'codex', saved: null }]);
  const home = (await ask('GET', '/')).body;
  ok('Home: started, no row that waits; it leads back here', home.lists.find((l) => l.id === A).state === 'started' && home.lists.find((l) => l.id === A).brain === 'yoga-studio' && !home.halfway.length && !home.elsewhere.length, home);
  ok('no second start of it', no(await ticket(A, { what: 'start', basis: p.basis }), 409, 'list-over'));
  r0 = await ticket(A, { what: 'finish' }); ok('★ Finish on a finished start says that, not “undone”', no(r0, 409, 'run-done') && /finished already/.test(r0.body.error) && !/undone/.test(r0.body.error), r0.body);
  const me = m.WS.machineId();
  await m.WS.saveWorkingState('yoga-studio', { project: 'yoga-booking', scope: 'codex', harness: 'Codex', headline: 'Begun', nowState: 'x' });
  const task = (n, title, state) => `- [${state === 'merged' ? 'x' : ' '}] T-00${n} ${title} | status: ${state} | by: codex/${me}`;
  const spec = await m.WS.saveSpec('yoga-studio', 'yoga-booking', { scope: 'claude-code', harness: 'claude-code', baseVersion: 0, text: `# Spec: yoga-booking\n\n## Goal\n\nIt opens.\n\n## Tasks\n\n${[task(1, 'Show the classes', 'merged'), task(2, 'Cancel a booking', 'todo'), task(3, 'Send an e-mail', 'todo')].join('\n')}\n` });
  p = await get(A);
  if (spec.ok) eq('★ with a plan: its tasks, and those done', [p.work.source, p.work.done, p.work.total, p.work.tasks.map((x) => `${x.by} ${x.state}`)], ['plan', 1, 3, ['codex merged', 'codex todo', 'codex todo']]);
  else ok('the plan of the test was saved', false, spec);
  ok('an agent’s save is seen as that, and ticks no step', !!p.work.agents.find((a) => a.id === 'codex').saved && p.run.steps.length === 7);
  rmSync(file(A)); rmSync(file(A, true));
  ok('its list’s file gone: the page and the way back stay', (await get(A)).run.state === 'done' && (await ask('GET', '/')).body.lists.find((l) => l.id === A).state === 'started');

  section('§5 two lists, Put away, drafts');
  const C = (await send({ ...W.LIST, brain: 'garden-club', project: 'garden-diary', folder: 'garden-diary' }, { sentAs: 'codex' })).listId;
  const two = [await get(B), await get(C)];
  ok('★ two for one project: neither has a ticket', two.every((x) => x.state === 'two-lists') && no(await ticket(B, { what: 'start', basis: two[0].basis }), 409, 'not_ready') && no(await ticket(C, { what: 'start', basis: two[1].basis }), 409, 'not_ready'));
  before = world(); ok('put one away', (await ask('POST', `/${C}/put-away`, {})).status === 200 && (await get(C)).state === 'refused' && (await get(B)).state === 'ready' && world() === before);
  const over = await ask('POST', `/${C}/put-away`, {}); const none = await ask('GET', '/000000000000');
  ok('★ said to him, not to an agent', [over, none].every((x) => /^This list is/.test(x.body.error) && !/list_id|Send/.test(x.body.error)), [over.body, none.body]);
  ok('once only, and no field beside', no(await ask('POST', `/${C}/put-away`, {}), 409, 'list-over') && no(await ask('POST', `/${B}/put-away`, { why: 1 }), 400, 'unexpected_fields'));
  p = await get(B); t = await ticket(B, { what: 'start', basis: p.basis }); later(); await ask('POST', `/${B}/put-away`, {});
  ok('★ put away after the ticket: the press starts nothing', no(await press(B, t.body.ticket), 409, 'list_changed') && world() === before);
  const D = (await send({ ...W.LIST, brain: 'cook-book', project: 'soup-list', folder: 'soup-list' }, { ready: false })).listId;
  ok('a draft has no ticket', (await get(D)).state === 'draft' && no(await ticket(D, { what: 'start', basis: (await get(D)).basis }), 409, 'not_ready'));
  await m.SL.withdrawList({ listId: D, sentAs: 'claude-code' });
  const X = (await send({ ...W.LIST, brain: 'cook-book', project: 'soup-list', folder: 'soup-list' })).listId;
  const raw = JSON.parse(readFileSync(file(X), 'utf8')); raw.list.tasks[0].title = 'Soup​'; writeFileSync(file(X), JSON.stringify(raw));
  p = await get(X); ok('one that cannot be read: the line, no ticket, but Put away', p.state === 'unreadable' && p.line === 'tasks[0].title' && !p.makes && no(await ticket(X, { what: 'start', basis: '' }), 409, 'not_ready') && (await ask('POST', `/${X}/put-away`, {})).status === 200, p);

  section('§6 stopped halfway, Finish, Undo, another computer');
  const E = (await send({ ...W.LIST, brain: 'cook-book', project: 'soup-list', folder: 'soup-list' }, { sentAs: 'codex' })).listId;
  p = await get(E); t = await ticket(E, { what: 'start', basis: p.basis }); later();
  deps({ afterStep: async (name) => { if (name === 'project') throw Object.assign(new Error('cook-book'), { code: 'ENOSPC' }); } });
  let r = await press(E, t.body.ticket); await m.RUN.startSettled(r.body.runId); deps();
  p = await get(E); const h = (await ask('GET', '/')).body;
  ok('halfway: said on the page and on Home, with Undo', p.run.state === 'halfway' && p.run.canUndo && p.run.canFinish && p.record === null && h.halfway.length === 1 && h.halfway[0].id === E && h.halfway[0].project === 'soup-list', [p.run, h.halfway]);
  t = await ticket(E, { what: 'finish' });
  ok('Finish has its ticket and its two seconds', t.status === 200 && no(await press(E, t.body.ticket), 409, 'ticket_early')); later();
  r = await press(E, t.body.ticket); await m.RUN.startSettled(r.body.runId);
  ok('and makes the rest', r.body.what === 'finish' && (await get(E)).run.state === 'done');
  deps({ undoer: { previewUndo: async () => { throw new Error('cook-book in /Users/ana/Projects'); } } }); r = await ticket(E, { what: 'undo' }); deps();
  ok('★ a fault inside: a plain sentence, no word of it in the answer or a log', no(r, 500, 'failed') && !/cook|Projects/.test(JSON.stringify(r.body)) && !logs.some((x) => /cook/.test(x)), [r.body, logs]);
  undo.preview = { ok: true, what: 'brain', goes: 'trash', why: null, promise: 'P1', apps: ['Codex gets disconnected.'] }; undo.done = { ok: true, what: 'brain', goes: 'stays', why: 'sent', kept: ['x'], brain: 'cook-book', project: 'soup-list', apps: ['Codex stays connected: another project uses it.'] };
  t = await ticket(E, { what: 'undo' }); eq('Undo says first what it expects', [t.body.undo.what, t.body.undo.goes, t.body.undo.why, t.body.undo.apps, 'promise' in t.body.undo], ['brain', 'trash', null, ['Codex gets disconnected.'], false]);
  undo.calls.length = 0; ok('before the press nothing is undone', !undo.calls.length && no(await press(E, t.body.ticket), 409, 'ticket_early')); later();
  r = await press(E, t.body.ticket); const HAPPENED = { what: 'brain', goes: 'stays', why: 'sent', brain: 'cook-book', project: 'soup-list', apps: undo.done.apps };
  eq('★ the press is held to what the card said', undo.calls.at(-1).slice(2), ['P1']);
  eq('★ and after it what HAPPENED: backed up meanwhile, so it stays', [r.body.undone, (await get(E)).run.undone, (await get(E)).state], [HAPPENED, HAPPENED, 'refused']);
  ok('no Undo of an Undo', (await get(E)).run.canUndo === false);
  undo.preview = { ok: false, reason: 'run-over', error: 'This start was undone.' }; ok('a refusal of the Undo is handed on', no(await ticket(E, { what: 'undo' }), 409, 'run-over'));
  const meta = path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.json'); const j = JSON.parse(readFileSync(meta, 'utf8'));
  writeFileSync(meta, JSON.stringify({ ...j, started: { ...j.started, by: 'travel-macbook-0a1b2c3d', version: 3 } }));
  let e = (await ask('GET', '/')).body.elsewhere;
  ok('a start of another computer: a row', e.length === 1 && e[0].brain === 'yoga-studio' && e[0].project === 'yoga-booking' && e[0].version === 3 && !!e[0].computer && !!e[0].at, e);
  ok('seen, only what is there', (await ask('POST', '/seen', { brain: 'not', project: 'there', version: 1 })).status === 200 && !existsSync(path.join(w.UD, '.start', 'seen.json')) && no(await ask('POST', '/seen', { brain: '../x', project: 'b', version: 1 }), 400, 'unexpected_fields') && no(await ask('POST', '/seen', { brain: 'a', project: 'b', version: 0 }), 400, 'unexpected_fields'));
  await ask('POST', '/seen', { brain: 'yoga-studio', project: 'yoga-booking', version: 3 });
  ok('opened: the row is gone', !(await ask('GET', '/')).body.elsewhere.length);
  writeFileSync(meta, JSON.stringify({ ...j, started: { ...j.started, by: 'travel-macbook-0a1b2c3d', version: 4 } }));
  ok('and back with a newer version', (await ask('GET', '/')).body.elsewhere.length === 1);
  writeFileSync(meta, JSON.stringify({ ...j, started: { ...j.started, run: '20261228T100000Z-0a0a0a', version: 5 } })); e = (await ask('GET', '/')).body.elsewhere;
  ok('★ one in this computer’s name without a run here: he sees it too', e.length === 1 && e[0].version === 5 && e[0].computer === computer, e);
  {
    const run = m.RUNS.loadRun(j.started.run); await m.RUNS.saveRun({ ...run, state: 'undone' }); writeFileSync(meta, JSON.stringify(j));
    await m.RUNS.undoneStaysOff(); const now = JSON.parse(readFileSync(meta, 'utf8'));
    eq('★ an undone start that comes back is off: the route hands in who writes it', [now.started.state, now.orchestration.on], ['off', false]);
  }
  writeFileSync(meta, 'not json'); ok('a project.json that cannot be read stops nothing', (await ask('GET', '/')).status === 200);
  const runs = path.join(w.UD, '.start', 'runs'); mkdirSync(runs, { recursive: true }); writeFileSync(path.join(runs, '20261201T100000Z-abcdef--p--tea-list--yoga-studio.json'), '{');
  const dam = (await ask('GET', '/')).body.halfway; p = await get(dam[0].id);
  ok('a run whose note is damaged still has a page, and no Finish', dam.length === 1 && dam[0].project === 'tea-list' && p.run.state === 'halfway' && p.run.canUndo && !p.run.canFinish && !p.makes && no(await ticket(dam[0].id, { what: 'finish' }), 409, 'run-unreadable'), [dam, p]);
  writeFileSync(path.join(w.UD, '.curator-config.json'), '{ damaged'); ok('damaged settings: the folder is not kept over them', (await ask('PUT', '/parent', { path: w.PARENT })).status >= 400 && readFileSync(path.join(w.UD, '.curator-config.json'), 'utf8') === '{ damaged');
  ok('★ no list text, name or path in a log', !logs.some((x) => /yoga|garden|cook|soup|Projects|classes/i.test(x)), logs);
} catch (err) { ok('no error', false, String(err && err.stack || err)); } finally { srv.close(); srv.closeAllConnections(); }
done('test-start-routes');
