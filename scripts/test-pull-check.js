#!/usr/bin/env node
/**
 * OFFLINE — v4.20.0 (F58): the app learns from GitHub that a task's pull request
 * was merged. The real store, routes, board, needs and page store; GitHub is a
 * stand-in (no request leaves this process).
 *
 *   §1 which pull request is asked about: a checked number of the project's own repository
 *   §2 every answer is its own state; a 404 is never merged and never "not merged"
 *   §3 one request at a time, a pause, GitHub's own wish for silence, merged is final
 *   §4 the page's count, Home's row and the board agree; the plan's bytes stay
 *   §5 the token is in the header and nowhere else; the MCP reads the kept answer and asks nothing
 *   §6 the screen: each answer in words, never "live"
 *   §7 the page asks when it opens and when the window comes back: never hidden, never without a waiting task, never by the tick
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter, STORAGE } from './test-helpers/orchestration-world.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('pull-check');
const { WS, DOMAINS, TMP, USER_DATA } = W;
globalThis.fetch = () => { throw new Error('a real request'); };
const C = await import(W.mod('src/brain/pull-check.js'));
const S = await import(W.mod('src/brain/pull-seen.js'));
const OV = await import(W.mod('src/brain/orchestration-view.js'));
const NS = await import(W.mod('src/brain/needs-summary.js'));
const { setProjectRepo } = await import(W.mod('src/brain/config.js'));
const MCP = await import(W.mod('mcp/tools/working-state.js'));
const T = await import(W.mod('src/public/next/views/projects/tasks.js'));
const { createTasksStore } = await import(W.mod('src/public/next/views/projects/tasks-wire.js'));
const router = (await import(W.mod('src/routes/memory.js'))).default;

const TOKEN = 'github_pat_' + 'A1b2C3d4E5'.repeat(4);
const said = [];   // everything this process prints
for (const k of ['log', 'warn', 'error', 'info']) { const was = console[k]; console[k] = (...a) => { said.push(a.map(String).join(' ')); was(...a); }; }

const D = 'work'; W.makeDomain(D);
const M = WS.machineId(); const O = `claude-code/${M}`; const A = `codex/${M}`;
const FOLDER = path.join(TMP, 'folder');
mkdirSync(path.join(FOLDER, '.git'), { recursive: true });
const origin = (url) => writeFileSync(path.join(FOLDER, '.git', 'config'), `[remote "origin"]\n\turl = ${url}\n`);
origin('git@github.com:ana-org/site.git');

async function project(name, lines, { folder = true } = {}) {
  await WS.createProject(D, name, {});
  for (const sc of ['claude-code', 'codex']) await WS.saveWorkingState(D, { project: name, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  await WS.setOrchestration(D, name, { on: true, orchestrator: O, excluded: [], expect: 0 });
  const s = await WS.saveSpec(D, name, { scope: 'claude-code', baseVersion: 0, text: `## Goal\nShip.\n\n## Tasks\n${lines.join('\n')}\n` });
  if (!s.ok) throw new Error(JSON.stringify(s));
  if (folder) setProjectRepo(D, name, FOLDER);
  return name;
}
const line = (id, pr, more = 'merge: you', state = 'in-review') => `- [ ] ${id} Title ${id} | status: ${state} | by: ${A}${pr ? ` | pr: ${pr}` : ''}${more ? ` | ${more}` : ''}`;

const asked = [];
let clock = Date.parse('2026-12-16T12:00:00Z');
let answers = {};
const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const pull = (n, o = {}) => reply(200, { number: n, state: 'open', merged: false, merged_at: null, closed_at: null, title: 'WORDS-OF-GITHUB', ...o });
const mergedPull = (n, at) => () => pull(n, { state: 'closed', merged: true, merged_at: at, closed_at: at });
const gh = (o = {}) => C.__setPullCheckForTest({
  now: () => clock, readToken: () => (o.noToken ? { ok: false, reason: 'no-token' } : { ok: true, token: TOKEN }),
  fetchImpl: async (url, init) => {
    asked.push({ url: String(url), method: init.method, auth: init.headers.Authorization, signal: !!init.signal });
    const n = Number(/pulls\/(\d+)$/.exec(String(url))[1]); const a = answers[n];
    if (a instanceof Error) throw a;
    return typeof a === 'function' ? a() : pull(n);
  },
});
const later = () => { clock += C.PAUSE_MS + 1; };
const fact = async (p, id) => ((await OV.tasksPayload(D, p)).tasks.find((t) => t.id === id) || {}).github || null;
const KEPT = path.join(USER_DATA, 'pull-requests-seen.json');

section('§1 which pull request is asked about');
{
  for (const [v, want] of [['#2', 2], ['2', 2], ['https://github.com/Ana-Org/Site/pull/2', 2], ['https://github.com/other/site/pull/2', null], ['https://github.com.evil.test/ana-org/site/pull/2', null],
    ['#2 merged', null], ['2; rm', null], ['#2/../3', null], ['#0', null], ['#02', null], ['-2', null], ['https://github.com/ana-org/site/pull/2?x=1', null], ['', null], [null, null], [2, null]]) {
    ok(S.pullNumberOf(v, 'ana-org/site') === want, `${JSON.stringify(v)} → ${want}`, S.pullNumberOf(v, 'ana-org/site'));
  }
  const P = await project('which', [line('T-001', '#1'), line('T-002', 'https://github.com/other/place/pull/7'), line('T-003', '#3 and more'), line('T-004', '#4', '', 'in-progress'), line('T-005', '#5', '', 'todo'), line('T-006', '')]);
  gh();
  const r = await C.checkPulls(D, P);
  ok(r.ok && r.asked === 1 && asked.length === 1 && asked[0].url === 'https://api.github.com/repos/ana-org/site/pulls/1', 'only the task in review with a number of the own repository is asked about', asked);
  ok(asked.length && asked[0].method === 'GET' && asked[0].signal, 'a GET, with an end to the wait');
  for (const [url, want] of [['https://github.com/ana-org/site.git', 'ana-org/site'], ['ssh://git@github.com/ana-org/site', 'ana-org/site'], ['https://evil-github.com/ana-org/site', null], ['https://gitlab.com/ana-org/site', null]]) {
    origin(url);
    ok((await OV.projectGitHub(D, P)).repo === want, `the folder's origin ${url} → ${want}`);
  }
  origin('git@github.com:ana-org/site.git');
  const none = await project('idle', [line('T-001', '#1', '', 'in-progress'), line('T-002', 'https://github.com/other/place/pull/7')]);
  asked.length = 0;
  ok((await C.checkPulls(D, none)).asked === 0 && !asked.length && !('github' in (await OV.tasksPayload(D, none))), 'nothing waits for a merge: nothing is asked, and the page is not told to');
}

section('§2 every answer is its own state');
{
  const P = await project('states', [1, 2, 3, 4, 5, 6, 7, 8].map((n) => line('T-00' + n, '#' + n)));
  gh(); asked.length = 0;
  answers = {
    1: mergedPull(1, '2026-12-16T11:16:00Z'),
    3: () => pull(3, { state: 'closed', closed_at: '2026-12-16T10:00:00Z' }),
    4: () => reply(404, { message: 'Not Found' }), 5: () => reply(403, { message: 'Resource not accessible ' + TOKEN }), 6: () => reply(401, { message: 'Bad credentials' }),
    7: () => pull(99, { merged: true, state: 'closed' }), 8: () => pull(8, { merged: true, state: 'closed' }),
  };
  await C.checkPulls(D, P);
  const f = {};
  for (let n = 1; n <= 8; n++) f[n] = (await fact(P, 'T-00' + n)) || {};
  ok(f[1].state === 'merged' && f[1].mergedAt === '2026-12-16T11:16:00.000Z', 'merged, with GitHub\'s time', f[1]);
  ok(f[2].state === 'open', 'still open', f[2]);
  ok(f[3].state === 'closed' && f[3].closedAt, 'closed without a merge', f[3]);
  ok([4, 5, 6].every((n) => f[n].state === 'no-access'), '404, 403 and 401: no access, neither merged nor not merged', [f[4], f[5], f[6]]);
  ok(f[7].state === 'unreachable', 'an answer about another number is no answer, though it says merged', f[7]);
  ok(f[8].state === 'unreachable' && !asked.some((a) => a.url.endsWith('/8')), 'after no usable answer the rest is not asked', f[8]);
  const p = await OV.tasksPayload(D, P);
  ok(p.tasks.filter((t) => t.state === 'merged').map((t) => t.id).join() === 'T-001' && p.counts.merged === 1 && p.counts['in-review'] === 7, 'only the explicit "merged" moves a task', p.counts);
  ok(!JSON.stringify(p).includes('WORDS-OF-GITHUB') && !readFileSync(KEPT, 'utf8').includes('WORDS-OF-GITHUB'), 'no word of GitHub\'s is kept or shown');
  later(); answers = { 2: () => reply(200, { number: 2, state: 'closed' }) };
  await C.checkPulls(D, P);
  ok((await fact(P, 'T-002')).state === 'unreachable', 'an answer without `merged` is not read as "not merged"');
  ok((await fact(P, 'T-003')).state === 'closed', 'what was not asked this time keeps its last answer');
  // v4.26.0: a clash is said only when GitHub says `mergeable: false`, naming the target branch when valid; an empty answer says nothing.
  // A clash is said for a day, so this part runs at today's time, with numbers of its own.
  const then = clock; clock = Date.now() - 60000;
  const cl = await project('clash', [line('T-001', '#91'), line('T-002', '#92'), line('T-003', '#93'), line('T-004', '#94')]);
  later(); answers = { 91: () => pull(91, { mergeable: false, base: { ref: 'develop' } }), 92: () => pull(92, { mergeable: null, base: { ref: 'main' } }), 93: () => pull(93, { mergeable: true, base: { ref: 'main' } }) };
  await C.checkPulls(D, cl);
  const clash = async () => Promise.all(['T-001', 'T-002', 'T-003', 'T-004'].map(async (id) => ((await fact(cl, id)) || {}).clash === true));
  ok((await clash()).join() === 'true,false,false,false', '★ a clash is what GitHub says, never an empty answer', await clash());
  const f91 = await fact(cl, 'T-001');
  const f93 = await fact(cl, 'T-003');
  ok(f91 && f91.base === 'develop' && !('base' in (f93 || {})), '★ clash keeps target branch "develop", non-clash keeps no base', { f91, f93 });
  const clashRow = (await NS.readNeedsRows()).find((r) => r.kind === 'tasks' && r.project === cl);
  ok(clashRow && clashRow.tasks[0].base === 'develop', 'needs-summary carries base beside clash', clashRow && clashRow.tasks[0]);
  later(); answers = { 91: () => pull(91, { mergeable: false, base: { ref: 'release/2.0' } }) };
  const baseChanged = await C.checkPulls(D, cl);
  ok(baseChanged.changed === true && (await fact(cl, 'T-001')).base === 'release/2.0', '★ a base changed on GitHub is written anew', { baseChanged, f: await fact(cl, 'T-001') });
  for (const bad of ['bad branch', 'bad<ref', 'a'.repeat(101)]) {
    later(); answers = { 91: () => pull(91, { mergeable: false, base: { ref: bad } }) };
    await C.checkPulls(D, cl);
    ok(!('base' in ((await fact(cl, 'T-001')) || {})), '★ bad base name is dropped: ' + bad.slice(0, 20), await fact(cl, 'T-001'));
  }
  later(); answers = { 91: () => pull(91, { mergeable: null }) };
  await C.checkPulls(D, cl);
  ok((await clash()).join() === 'false,false,false,false' && !('base' in ((await fact(cl, 'T-001')) || {})), 'and an empty answer later takes it back');
  clock = then;
  const off = await project('off', [line('T-001', '#1'), line('T-002', '#2')]);
  later(); answers = { 1: new TypeError('fetch failed') }; asked.length = 0;
  await C.checkPulls(D, off);
  ok((await fact(off, 'T-001')).state === 'unreachable' && asked.length === 1, 'offline: not reachable, asked once, the rest left alone', asked.length);
  later(); gh({ noToken: true }); asked.length = 0;
  await C.checkPulls(D, off);
  ok((await fact(off, 'T-001')).state === 'no-token' && !asked.length, 'no token: its own state, and no request');
  const bare = await project('bare', [line('T-001', '#1')], { folder: false });
  gh(); asked.length = 0;
  await C.checkPulls(D, bare);
  ok((await fact(bare, 'T-001')).state === 'no-repo' && !asked.length, 'no repository known here: said, not guessed, no request');
}

section('§2b an approval names its commit; a later push is not covered');
{
  const P0 = await import(W.mod('src/brain/pull-seen.js'));
  const head = 'a1b2c3d' + '4'.repeat(33); const key = 'head/head';
  const board = (reviewed) => ({ board: { tasks: [{ id: 'T-001', state: 'in-review', pr: '#1', needsYou: 'merge', reviewed }], counts: { 'in-review': 1, merged: 0 }, needsYou: ['T-001'] } });
  const seen = (h) => new Map([[key, { repo: 'ana-org/site', pulls: new Map([[1, { state: 'open', seenAt: '2026-12-16T11:00:00Z', ...(h ? { head: h } : {}) }]]) }]]);
  const of = (reviewed, h) => P0.withPulls(board(reviewed), 'head', 'head', seen(h)).board.tasks[0];
  const ap = { result: 'approved', agent: 'x/y', at: 1, outdated: false, commit: 'a1b2c3d' };
  ok(of(ap, head).reviewed.outdated === false, 'the approved commit is the newest one: it stands');
  ok(of(ap, 'b'.repeat(40)).reviewed.outdated === true && ap.outdated === false, '★ another commit was pushed after it: the approval is outdated, though nobody reported');
  ok(of({ ...ap, commit: undefined }, 'b'.repeat(40)).reviewed.outdated === false && of(ap, null).reviewed.outdated === false, 'without a commit, or without GitHub\'s answer, nothing is claimed');
  ok(!('head' in of(ap, head).github), 'the commit is for this comparison alone: no screen gets it');
  const hp = await project('headkept', [line('T-001', '#1')]); later();
  answers = { 1: () => pull(1, { head: { sha: head } }) }; const a = await C.checkPulls(D, hp); later();
  answers = { 1: () => pull(1, { head: { sha: 'c'.repeat(40) } }) }; const b = await C.checkPulls(D, hp); later();
  const c = await C.checkPulls(D, hp); later();
  ok(a.changed && b.changed && !c.changed && P0.readPulls().get(D + '/' + hp).pulls.get(1).head === 'c'.repeat(40), 'the newest commit is asked with the same one request and kept; the same answer changes nothing', [a, b, c]);
  answers = { 1: () => pull(1, { head: { sha: 'not a commit' } }) }; await C.checkPulls(D, hp);
  ok(!('head' in P0.readPulls().get(D + '/' + hp).pulls.get(1)), 'a value that is no commit is dropped'); later();
}

section('§3 one at a time, a pause, silence when GitHub asks for it');
{
  const P = await project('pace', [line('T-001', '#1')]);
  gh(); asked.length = 0;
  let free; const gate = new Promise((r) => { free = r; });
  answers = { 1: async () => { await gate; return pull(1); } };
  const all = [C.checkPulls(D, P), C.checkPulls(D, P)];
  await new Promise((r) => setTimeout(r, 60));
  clock += C.PAUSE_MS * 3; all.push(C.checkPulls(D, P));
  await new Promise((r) => setTimeout(r, 60));
  free(); await Promise.all(all);
  ok(asked.length === 1, 'three looks while one request is out: one request', asked.length);
  gh(); asked.length = 0; answers = {};
  await C.checkPulls(D, P); await C.checkPulls(D, P);
  ok(asked.length === 1, 'a second look inside the pause asks nothing', asked.length);
  later(); await C.checkPulls(D, P);
  ok(asked.length === 2, 'after it, it asks again', asked.length);
  for (const [name, res, ms] of [
    ['retry-after', () => reply(403, {}, { 'retry-after': '120' }), 120000],
    ['an exhausted limit', () => reply(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 300) }), 295000],
    ['a bare 429', () => reply(429, {}), 60000]]) {
    gh(); asked.length = 0; answers = { 1: res };
    await C.checkPulls(D, P);
    ok(asked.length === 1 && (await fact(P, 'T-001')).state === 'unreachable', name + ': not reachable, asked once (no retry), never "no access"', [asked.length, await fact(P, 'T-001')]);
    answers = {}; clock += ms - 5000; await C.checkPulls(D, P);
    ok(asked.length === 1, name + ': silence until GitHub\'s time', asked.length);
    clock += 20000; await C.checkPulls(D, P);
    ok(asked.length === 2, name + ': then it asks again', asked.length);
  }
  const before = readFileSync(KEPT, 'utf8'); later();
  const same = await C.checkPulls(D, P);
  ok(same.asked === 1 && same.changed === false && readFileSync(KEPT, 'utf8') === before, 'the same answer writes nothing', same);
  later(); answers = { 1: mergedPull(1, '2026-12-16T11:16:00Z') };
  ok((await C.checkPulls(D, P)).changed === true, 'a new answer is kept');
  later(); asked.length = 0; await C.checkPulls(D, P);
  ok(!asked.length, 'merged is final: never asked again');
}

section('§4 one count everywhere, and the plan stays as it is');
{
  const P = await project('count', [line('T-001', '#21'), line('T-002', '#22'), line('T-003', '', 'needs: T-001', 'todo')]);
  const spec = path.join(DOMAINS, D, 'state', P, 'claude-code', M, 'SPEC.md'); const bytes = readFileSync(spec);
  const count = async () => {
    const p = await OV.tasksPayload(D, P);
    const row = (await NS.readNeedsRows()).find((r) => r.kind === 'tasks' && r.project === P);
    const o = (await OV.orchestrationOverview({ onlyOn: true })).find((x) => x.project === P);
    return { page: T.tasksModel(p, {}).needs.map((n) => n.id).join(), route: p.needsYou.join(), home: row ? row.ids.join() : '', board: o.board.needsYou.join(), merged: [p.counts.merged, o.board.counts.merged].join() };
  };
  const a = await count();
  ok(a.page === 'T-001,T-002' && a.route === a.page && a.home === a.page && a.board === a.page, 'before: two wait, everywhere', a);
  gh(); later(); answers = { 21: mergedPull(21, '2026-12-16T11:16:00Z') }; asked.length = 0;
  await C.checkPulls(D, P);
  const n = asked.length; const b = await count();
  ok(b.page === 'T-002' && b.route === 'T-002' && b.home === 'T-002' && b.board === 'T-002' && b.merged === '1,1', 'after: one waits, on the page, on Home and for the widget', b);
  ok(asked.length === n, 'Home, the widget\'s rows and the page\'s reading asked GitHub nothing');
  ok(!(await OV.tasksPayload(D, P)).tasks.find((t) => t.id === 'T-003').after.includes('T-001'), 'a task that waited for it waits no more');
  later(); answers[22] = mergedPull(22, '2026-12-16T11:17:00Z');
  await C.checkPulls(D, P);
  ok((await count()).home === '', 'both merged: Home has no row for the project');
  ok(readFileSync(spec).equals(bytes), 'SPEC.md keeps its bytes: the app never writes the plan');
  ok(!KEPT.startsWith(DOMAINS) && JSON.parse(readFileSync(KEPT, 'utf8')).projects[`${D}/${P}`].repo === 'ana-org/site', 'the kept answer is outside domains/');
  ok(!(await OV.presenceOrchestration()).events.some((e) => e.project === P && e.state === 'merged'), 'no agent is shown moving the task to Merged');
  await new Promise((r) => setTimeout(r, 15));
  await WS.saveWorkingState(D, { project: P, scope: 'codex', headline: 'again', nowState: 'x', harness: 'codex', tasks: [{ id: 'T-001', state: 'in-progress' }] });
  ok((await OV.tasksPayload(D, P)).tasks.find((t) => t.id === 'T-001').state === 'in-progress', 'the agent works on it again: its report wins');
}

section('§5 the token, and what an agent gets');
{
  const route = router.stack.find((l) => l.route && l.route.path === '/:domain/:project/tasks/github');
  ok(route && route.route.methods.post && !route.route.methods.get, 'the route is a POST: the cross-origin guard covers it');
  const call = async (params) => { let status = 200; let out; const res = { status(c) { status = c; return res; }, json(b) { out = b; return res; } }; await route.route.stack.at(-1).handle({ params, query: {}, body: {} }, res, (e) => { throw e; }); return { status, body: out }; };
  const P = await project('token', [line('T-001', '#31')]);
  gh(); later(); asked.length = 0; answers = { 31: () => reply(500, { message: 'echo ' + TOKEN }) };
  const r = await call({ domain: D, project: P });
  ok(r.status === 200 && JSON.stringify(Object.keys(r.body)) === '["ok","asked","changed","pass"]' && r.body.pass.state === 'none' && asked[0].auth === 'Bearer ' + TOKEN && !asked[0].url.includes(TOKEN), 'the token goes into the header, not into the address; the answer is plain fields (`pass`: nothing was sent, v4.27.0)', r.body);
  ok((await call({ domain: D, project: '../x' })).status === 400 && (await call({ domain: 'nope', project: P })).status >= 400, 'a wrong name is refused');
  later(); answers = { 31: mergedPull(31, '2026-12-16T11:16:00Z') };
  await call({ domain: D, project: P });
  const all = JSON.stringify(await OV.tasksPayload(D, P)) + readFileSync(KEPT, 'utf8') + said.join('\n');
  ok(!all.includes(TOKEN) && !all.includes('Bearer'), 'no answer, file or printed line holds the token');
  asked.length = 0;
  const ctx = async (scope, p = P) => (await MCP.getProjectContextHandler({ domain: D, project: p, scope }, STORAGE)).orchestration;
  const g = (await ctx('claude-code')).merged_on_github;
  ok(g && g.tasks[0].id === 'T-001' && g.tasks[0].pr === '#31' && g.tasks[0].merged_at && g.tasks[0].seen_at && /Seen on GitHub by The Curator’s app at/.test(g.note), 'the agent that plans learns of it, labelled as seen by the app', g);
  ok((await ctx('codex')).your_tasks[0].state === 'in-review', 'the plan\'s own state stays In review for an agent');
  ok(!('merged_on_github' in await ctx('claude-code', 'idle')), 'nothing merged: the field is not there');
  ok(!asked.length, 'get_project_context asks GitHub nothing');
}

section('§6 the screen');
{
  const now = Date.parse('2026-12-16T11:20:00Z');
  const words = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  // v4.23.0: Needs you is drawn by the page, over the board.
  const PG = await import('../src/public/next/views/projects/page.js');
  const draw = async (p) => words(PG.projectPage({ title: p, domain: D, project: p, sentence: 's', menuHtml: '', red: [], needs: [], last: null, foot: {}, panel: {}, tasks: T.tasksModel(await OV.tasksPayload(D, p), { now, domain: D, project: p }) }));
  {
    const who = 'the page';
    const w = await draw('token');
    ok(/(Copy “continue” prompt for Claude: it notes the merge in the plan and gives out what comes next|for Claude: it closes this plan and asks what comes next)/.test(w) && /(Merged on GitHub|last merge) \S.* at \d\d:\d\d/.test(w) && !/You merge|you merge/.test(w), who + ': merged, with its clock time, and the one calm line', w);
    const s = await draw('states');
    ok(/It was closed on GitHub without a merge\. Tell Claude what should happen next\./.test(s), who + ': closed without a merge is said plainly', s);
    ok(/The Curator cannot see this repository, so tell Claude when you have merged\. Copy the text for Claude/.test(s), who + ': no access is said, with one text to copy', s);
    ok(![w, s].some((x) => /\blive\b|published/i.test(x)), who + ': never "live" or "published"');
  }
  const need = T.tasksModel(await OV.tasksPayload(D, 'states'), { now }).needs.find((n) => n.id === 'T-004');
  ok(need && need.fix.act === 'task-copy-merged' && need.link.url === 'https://github.com/ana-org/site/pull/4', 'no access: the pull request stays one press away, in the sentence', need && need.fix);
  const d = T.taskDrawerParts(T.tasksModel(await OV.tasksPayload(D, 'token'), { now }), 'T-001', {});
  ok(d.marker.kind === 'ready' && d.marker.word === 'Merged' && /updates the plan at its next check-in/.test(d.line) && !/You merge this one/.test(d.body), 'the drawer has the green mark and no merge to do', d.line);
  const nt = T.taskDrawerParts(T.tasksModel(await OV.tasksPayload(D, 'states'), { now }), 'T-004', {});
  const dm = /data-setup-door="([^"]*)"[^>]*>\s*(?:<[^>]*>\s*)*([^<]*)</.exec(nt.body);
  const door = dm ? JSON.parse(dm[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')) : {};
  ok(door.section === 'github' && door.flow === 'github-token' && door.args && door.args.row === 'code:ana-org', 'the task’s pop-up has the press that lets the app see it: Setup › GitHub access, at the row of the pull request’s owner (v4.20.0)', dm && dm[1]);
  ok(door.args && door.args.repo === 'ana-org/site', 'and with the repository, so the owner has a row even when no project folder here names it (owner, 2026-12-18)', door.args);
  ok(/Fix in Setup/.test(nt.body) && !/data-prj-act="github-token"/.test(nt.body), 'one door, in Setup’s words, never Settings', nt.body.slice(0, 400));
  const bare = T.codeDoor({ id: 'T-1', needsYou: 'merge', github: { state: 'no-token' } });
  ok(bare.section === 'github' && !bare.flow, 'no pull request address: Setup › GitHub access itself', bare);
  ok(!/openGithubTokenSettings/.test(readFileSync(new URL('../src/public/next/views/memory.js', import.meta.url), 'utf8')), 'no way from Projects to Settings for a token');
}

section('§7 when the page asks');
{
  const on = {}; let vis = 'visible';
  const bus = { addEventListener: (k, f) => { (on[k] = on[k] || []).push(f); }, removeEventListener() {} };
  globalThis.document = { ...bus, get visibilityState() { return vis; } };
  Object.defineProperty(globalThis.document, 'visibilityState', { get: () => vis });
  globalThis.window = bus;
  const fire = (k) => { for (const f of on[k] || []) f(); };
  const tick = () => new Promise((r) => setTimeout(r, 15));
  let data = { ok: true, on: true, tasks: [], github: { ask: true } }; let changed = false; const log = []; let t = 0;
  const st = createTasksStore({ poll: false, now: () => t, wanted: () => ({ domain: 'd', project: 'p' }),
    fetchImpl: async (url, init = {}) => { log.push((init.method || 'GET') + ' ' + url); return { status: 200, json: async () => (init.method === 'POST' ? { ok: true, changed } : data) }; } });
  const posts = () => log.filter((x) => x.startsWith('POST')).length;
  st.ensure('d', 'p', { visit: 1 });
  ok(log.length === 1 && log[0].startsWith('GET'), 'the page is read and drawn first');
  await tick();
  ok(posts() === 1 && log[1] === 'POST /api/memory/d/p/tasks/github', 'then it asks once', log);
  for (let i = 0; i < 5; i++) st.ensure('d', 'p', { visit: 1 });
  t += 31000; st.ensure('d', 'p', { visit: 1 }); await tick();
  ok(posts() === 1, 'a repaint and the 30 s reading ask nothing', log);
  vis = 'hidden'; fire('focus'); fire('visibilitychange'); await tick();
  ok(posts() === 1, 'hidden: nothing');
  t += 3000; vis = 'visible'; changed = true; const from = log.length; fire('focus'); await tick(); await tick();
  ok(posts() === 2 && log.slice(from).filter((x) => x.startsWith('GET')).length === 2, 'back in the window: read, asked, and read again because the answer changed', log.slice(from));
  changed = false; data = { ok: true, on: true, tasks: [] }; t += 3000; fire('focus'); await tick();
  ok(posts() === 2, 'no task waits for a merge: nothing is asked');
  data = { ok: true, on: true, tasks: [], github: { ask: true } }; t += 31000; st.ensure('d', 'p', { visit: 1 }); await tick();
  ok(posts() === 2, 'one that comes later, by the tick, waits for the next look');
  st.ensure('d', 'p', { visit: 2 }); await tick();
  ok(posts() === 3, 'the page opened again: it asks');
  // v4.27.0: an agent reports work sent to the cloud while the page stands open: that news is looked at once.
  const rep = (sentAt) => ({ items: [{ id: 'w1', task: 'T-001', place: 'cloud', sentAt, takenAt: null, open: true }] });
  data = { ...data, passReport: rep('a') }; t += 31000; st.ensure('d', 'p', { visit: 2 }); await tick();
  const once = posts(); t += 31000; st.ensure('d', 'p', { visit: 2 }); await tick();
  ok(once === 4 && posts() === 4, 'a new report of work in the cloud asks once, the same report never again', [once, posts()]);
  data = { ok: true, on: true, tasks: [], github: { ask: true } };
  vis = 'hidden'; st.ensure('d', 'p', { visit: 3 }); await tick();
  ok(posts() === 4, 'opened while hidden: not before somebody looks');
  st.stop();
}

section('no server: the page asks once, then every 30 s');
{
  let asked = 0; let t = 1e6; let gone = false;
  const page = () => { if (!gone) st.ensure('d', 'p', { visit: 1 }); };   // every repaint of the page does this (memory.js wireProjects)
  const st = createTasksStore({ poll: false, now: () => t, wanted: () => null, onChange: page,
    fetchImpl: () => new Promise((_, no) => { asked++; setTimeout(() => no(new TypeError('Failed to fetch')), 0); }) });
  page(); await new Promise((r) => setTimeout(r, 100));
  ok(asked === 1, 'the repaint after a failed reading asks nothing', asked);
  t += 31000; page(); await new Promise((r) => setTimeout(r, 100));
  ok(asked === 2, '30 s later it asks again, so a server that is back is found', asked);
  gone = true; st.stop();
}

done('pull check');
process.exit(0);
