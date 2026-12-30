#!/usr/bin/env node
/**
 * test-work-history.js — v4.23.0: PRO'S HOME, "what happened across all my projects, and where did another agent or
 * computer step in?" (src/brain/work-history.js, GET /api/work, views/home/work/).
 *
 *   §1 the reading: every project of every domain, names from the records (a computer's own name file, a save's own
 *      line over its folder, "Unnamed computer" when nobody named it), the full text only where the store still has it
 *   §2 what it costs: no git, unchanged files are not opened again, one change opens one project, an old project none
 *   §3 the count: local days in a zone with a clock change, boxes = rows = sentence = headlines, the filters
 *   §4 what is not known is said: a cut journal, a project that cannot be read, a save dated after today
 *   §5 the route's refusals
 *   §6 the page: "Read it" only with a text, the dark mark, limits in sight, no list cut in silence
 *
 * Mutations it was proven with are in the package's report. Isolated: temp folders, a fake HOME; no network.
 */
process.env.TZ = 'Europe/Berlin';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, appendFileSync, utimesSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writePair, writeDomain, writeComputer, HERE, THERE, NAMELESS, HOUR } from './test-helpers/work-world.mjs';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'work-history-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
mkdirSync(DOM);
{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function currentMountToken(){return 1;}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const { __setOsNameForTest } = await import('../src/brain/computers.js');
__setOsNameForTest(() => 'Studio Mac');
const W = await import('../src/brain/work-history.js');
const ws = await import('../src/brain/working-state.js');
const { spawnStats } = await import('../src/brain/git-limit.js');
const WM = await import('../src/public/next/views/home/work/model.js');
const WP = await import('../src/public/next/views/home/work/page.js');
const DL = await import('../src/public/next/views/home/work/day-line.js');
const { screenFaults, controlsOf } = await import('./test-helpers/screen-controls.js');

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700) : ''}`); }
const section = (s) => console.log(`\n${s}`);

// The computer this suite runs as is whatever the store says; the world's own computer is that one.
const ME = ws.machineId();
const NOW = new Date(2026, 9, 28, 15, 0).getTime();   // Wed 28 October 2026; the clock went back on Sunday the 25th
const at = (day, h, m = 0) => new Date(2026, 9, day, h, m).getTime();
writeDomain(DOM, 'projects', ['exhibit-site', 'engine-sim', 'long-gone', 'notes']);
writeDomain(DOM, 'articles', ['notes']);
writeComputer(DOM, 'cc22dd', 'Travel MacBook');
const S = (t, headline, more = {}) => ({ at: t, headline, ...more });
writePair(DOM, { domain: 'projects', project: 'exhibit-site', scope: 'claude-code', machine: ME, saves: [S(at(25, 1, 30), 'before the clock went back'), S(at(25, 23, 30), 'late on Sunday'), S(at(28, 0, 5), 'just after midnight'), S(at(28, 9), 'nine'), S(at(28, 9, 10), 'ten past nine'), S(at(28, 14), 'two')] });
writePair(DOM, { domain: 'projects', project: 'exhibit-site', scope: 'codex', machine: ME, saves: [S(at(28, 9, 5), 'codex steps in')] });
writePair(DOM, { domain: 'projects', project: 'engine-sim', scope: 'claude-code', machine: THERE, saves: [S(at(26, 10), 'from the road'), S(at(26, 11), 'from the road again', { harness: 'Claude Code (terminal)' })] });
writePair(DOM, { domain: 'projects', project: 'engine-sim', scope: 'opencode', machine: NAMELESS, saves: [S(at(27, 10), 'from the lab')] });
// Two saves whose own line names another computer than the folder they lie in (a folder copied by hand).
writePair(DOM, { domain: 'projects', project: 'notes', scope: 'moved', machine: 'old-folder-99aa', saves: [S(at(27, 12), 'the line says where', { machine: THERE, harness: 'codex' }), S(at(27, 13), 'no agent named', { machine: THERE, harness: null })] });
writePair(DOM, { domain: 'articles', project: 'notes', scope: 'claude-code', machine: ME, saves: [S(at(27, 9), 'another project of this name'), S(at(27, 9, 30), 'Spec v7: T-001 changed', { kind: 'spec', version: 7, changed: ['T-001'] })] });
// A domain's own project (its scopes lie directly under state/).
writePair(DOM, { domain: 'articles', project: 'articles', scope: 'claude-code', machine: ME, saves: [S(at(20, 9), 'the domain itself')] });
const gone = writePair(DOM, { domain: 'projects', project: 'long-gone', scope: 'claude-code', machine: ME, saves: [S(NOW - 200 * 24 * HOUR, 'spring')] });
for (const f of ['journal.jsonl', 'current.md']) utimesSync(path.join(gone, f), new Date(NOW - 200 * 24 * HOUR), new Date(NOW - 200 * 24 * HOUR));

const see = (o) => W.workHistory(o, NOW);
const rowOf = (d, k) => d.rows.find((r) => r.domain + '/' + r.project === k);

section('§1 the reading');
const week = await see({ range: 'week' });
ok(week.rows.map((r) => r.project + r.saves).join() === 'exhibit-site7,engine-sim3,notes2,notes1', '★ every project of every domain with its handoffs of the week, most first (a save of the plan is none)', week.rows.map((r) => r.project + r.saves));
ok(week.computers.find((c) => !c.here && c.name === 'Travel MacBook') && week.computers.some((c) => c.name === 'Unnamed computer'), '★ a computer has the name of its own file, or none: never its folder', week.computers);
// `machine` in a bar is the address of its handoff, never shown.
ok(!JSON.stringify([week.computers, week.others, week.rows], (k, v) => (k === 'machine' ? undefined : v)).includes('lab-box') && !JSON.stringify([week.computers, week.others]).includes('old-folder'), 'no folder name stands for a computer', week.computers);
const d27 = await see({ range: 'week', day: '2026-10-27' });
const moved = d27.list.saves.find((s) => s.headline === 'the line says where');
ok(moved && moved.computer === 'Travel MacBook' && moved.machine === 'old-folder-99aa', '★ the save’s own line names the computer; the folder is only where its text lies', moved);
const nobody = d27.list.saves.find((s) => s.headline === 'no agent named');
ok(nobody && nobody.agentId === null && nobody.agent === 'An agent harness', 'a save that names no agent gets no name from its folder ("moved")', nobody);
const plan = d27.list.saves.find((s) => s.plan === 7);
ok(plan && plan.full === false, 'a save of the plan is a save, and its text is not a handoff', plan);
ok(week.list.saves.map((s) => s.headline + ':' + s.full).join() === 'two:true,ten past nine:true,codex steps in:true,nine:false,just after midnight:false', '★ the full text only where the store still has it: the newest two of each agent', week.list.saves.map((s) => s.headline + ':' + s.full));
for (const s of week.list.saves) {
  const r = await ws.readHandoffAt(s.domain, { project: s.project, scope: s.stream, machine: s.machine, at: s.at });
  ok(r.ok && (r.kept === 'full') === s.full && (!s.full || r.text.includes('TEXT OF ' + s.headline)), 'the store agrees: ' + s.headline, r.kept);
}
{ const r = await ws.readHandoffAt(moved.domain, { project: moved.project, scope: moved.stream, machine: moved.machine, at: moved.at }); ok(r.ok, 'a save found under its folder opens from there', r); }

section('§2 what it costs');
ok(spawnStats().total === 0, '★ no git at all', spawnStats());
await see({ range: 'month' });
ok(W.lastRead.opened === 0 && W.lastRead.looked === 6, '★ unchanged files are looked at, not opened, whatever is asked', W.lastRead);
ok(W.lastRead.quiet === 1, 'a project last written before these days is not opened at all', W.lastRead);
appendFileSync(path.join(DOM, 'projects/state/exhibit-site/codex', ME, 'journal.jsonl'), JSON.stringify({ at: new Date(at(28, 14, 30)).toISOString(), scope: 'codex', machine: ME, harness: 'codex', headline: 'one more', bytes: 9 }) + '\n');
const more = await see({ range: 'week' });
ok(W.lastRead.opened === 1 && rowOf(more, 'projects/exhibit-site').saves === 8, '★ one new save opens one project, and is there', [W.lastRead, more.rows[0].saves]);
{ const [a, b] = await Promise.all([W.workFacts(NOW), W.workFacts(NOW)]); ok(a === b, 'two questions at one time are one reading'); }

section('§3 the count');
const box = (d, k, day) => rowOf(d, k).boxes[d.days.indexOf(day)];
ok(more.days.length === 7 && more.days[0] === '2026-10-22' && more.day === '2026-10-28', 'seven local days, the newest with a save chosen', [more.days, more.day]);
ok(box(more, 'projects/exhibit-site', '2026-10-25').n === 2 && box(more, 'projects/exhibit-site', '2026-10-28').n === 6, '★ local days, also on the day of 25 hours: 23:30 is Sunday, 00:05 is Wednesday', rowOf(more, 'projects/exhibit-site').boxes.map((b) => b.n));
ok(box(more, 'projects/exhibit-site', '2026-10-25').parts[11].n === 1 && box(more, 'projects/exhibit-site', '2026-10-28').parts[0].n === 1, 'the two hours of the clock on the wall');
const nine = box(more, 'projects/exhibit-site', '2026-10-28').parts[4];
ok(nine.n === 3 && nine.o === 1, '★ another agent in the same two hours is marked, and counted apart', nine);
ok(rowOf(more, 'projects/exhibit-site').changes === 3, 'changed hands: Claude, Codex, Claude, Codex', rowOf(more, 'projects/exhibit-site').changes);
ok(rowOf(more, 'projects/engine-sim').by.computer === 'Travel MacBook' && rowOf(more, 'projects/engine-sim').changes === 1, 'who saves a project most is told with the computer', rowOf(more, 'projects/engine-sim').by);
ok(rowOf(more, 'projects/notes').changes === 0, 'a save that names no agent is no change of hand on the same computer');
for (const range of ['day', 'week', 'month']) {
  const d = await see({ range });
  const rows = d.rows.reduce((n, r) => n + r.saves, 0);
  const boxes = d.rows.reduce((n, r) => n + r.boxes.reduce((m, b) => m + b.n, 0), 0);
  const parts = d.rows.every((r) => r.boxes.every((b) => !b.parts || b.parts.reduce((m, x) => m + x.n, 0) === b.n));
  // v4.24.1: saves of the plan are counted apart; this world has none here.
  ok(rows === d.totals.saves && boxes === rows && parts, `${range}: the sentence, the lines and the boxes have one number`, [d.totals, rows, boxes]);
  const col = range === 'day' ? boxes : d.rows.reduce((n, r) => n + r.boxes[d.days.indexOf(d.day)].n, 0);
  ok(col === d.list.total && d.list.saves.length === d.list.total, `${range}: the headlines of the day are the saves of its boxes`, [col, d.list.total]);
}
{
  const d = await see({ range: 'week', agent: 'codex' });
  ok(d.agent === 'codex' && d.rows.length === 2 && d.totals.saves === 3 && d.rows.every((r) => r.changes === null), 'one agent: its saves only, and no word about changes of hand', [d.totals, d.rows.map((r) => r.project)]);
  ok(rowOf(d, 'projects/exhibit-site').boxes[6].o === 2, '★ a filter does not change who is "another agent"', rowOf(d, 'projects/exhibit-site').boxes[6]);
  const n = await see({ range: 'week', agent: 'not-there', computer: 'x' });
  ok(n.agent === null && n.computer === null && n.totals.saves === more.totals.saves, 'a filter that names nothing here is off, and the answer says so');
  const c = await see({ range: 'week', computer: more.computers.find((x) => x.name === 'Travel MacBook').id });
  ok(c.totals.saves === 4, 'one computer, by what the saves’ own lines say', c.totals);
}
ok((await see({ range: 'week', day: '2020-01-01' })).day === '2026-10-28', 'a day outside is not made up');
ok((await see({ range: 'month' })).rows.some((r) => r.project === 'articles' && r.domain === 'articles'), 'a domain’s own project is a project');

section('§3b who works now');
{
  const facts = await W.workFacts(NOW);
  const use = (working) => W.workView({ ...facts, working }, { range: 'week' });
  const codex = [{ id: 'codex', name: 'Codex', at: new Date(NOW - 60e3).toISOString() }];
  ok(use([{ domain: null, project: 'notes', agents: codex }]).rows.every((r) => !r.now.length), '★ a call that names a project two domains have is nobody’s');
  ok(rowOf(use([{ domain: 'articles', project: 'notes', agents: codex }]), 'articles/notes').now.length === 1, 'with its domain it is that one');
  const g = use([{ domain: 'projects', project: 'long-gone', agents: codex }]).rows.find((r) => r.project === 'long-gone');
  ok(g && g.saves === 0 && g.now.length === 1, 'a project in use without a save in these days is on the page');
  const row = WM.projectRow(g, use([]), NOW + 11 * 60e3);
  ok(row.using.length === 0 && WM.projectRow(g, use([]), NOW).using.length === 1, '★ "in use now" ends ten minutes after the last call, without a new reading');
}

section('§4 what is not known is said');
{
  const many = Array.from({ length: 1500 }, (x, i) => S(NOW - (1500 - i) * 25 * 60000, 'line ' + i, { rejections: ['x'.repeat(2000)] }));
  writeDomain(DOM, 'busy', ['kiosk']);
  writePair(DOM, { domain: 'busy', project: 'kiosk', scope: 'claude-code', machine: ME, saves: many });
  const m = await see({ range: 'month' });
  ok(m.cut.length === 1 && m.cut[0].project === 'kiosk', '★ a journal longer than the store reads is said', m.cut);
  const said = WM.limits(m).map((x) => x.line).join();
  ok(/Project kiosk has so many saves/.test(said), 'in words', said);
  ok(WM.limits({ ...m, range: 'day', day: '2026-10-28' }).length === 0, 'and only over days it touches');
  ok(m.list.saves.length <= W.LIST_MAX, 'one day never sends more than its limit');
}
{
  const facts = await W.workFacts(NOW);
  const p = facts.projects.find((x) => x.project === 'exhibit-site');
  const ahead = W.workView({ ...facts, projects: [{ ...p, saves: [...p.saves, { ...p.saves[0], at: NOW + 40 * HOUR }] }, { domain: 'projects', project: 'locked', unread: true, cutFrom: null, saves: [] }] }, { range: 'week' });
  ok(ahead.ahead === 1 && ahead.unread.length === 1 && ahead.totals.saves === 8, 'a save dated later than now is counted apart, a project that cannot be read is named', [ahead.ahead, ahead.unread]);
  // F5 no. 10: 40 minutes ahead is an hour that has not come; a minute is two clocks that differ a little.
  const soon = (ms) => W.workView({ ...facts, projects: [{ ...p, saves: [...p.saves, { ...p.saves[0], at: NOW + ms }] }] }, { range: 'day' });
  ok(soon(40 * 60e3).ahead === 1 && soon(60e3).ahead === 0 && soon(60e3).totals.saves === soon(40 * 60e3).totals.saves + 1, '★ a save dated later today is not drawn in an hour that has not come', [soon(40 * 60e3).ahead, soon(60e3).ahead]);
  // F5 no. 9: more agents' folders than the store lists.
  const short = W.workView({ ...facts, projects: [{ ...p, partial: true }] }, { range: 'week' });
  ok(short.partial.length === 1 && WM.limits(short).some((x) => /Not every save is counted/.test(x.title) && /exhibit-site/.test(x.line)) && !WM.limits(W.workView({ ...facts, projects: [p] }, {})).length, '★ a count that is short says so');
  const html = WP.workPageHtml({ data: ahead, range: 'week', needsHtml: '' });
  ok(/dated later than now/.test(html) && /could not be read/.test(html) && !/<details/.test(html), '★ both stand on the page, behind nothing');
}
{
  const empty = W.workView({ now: NOW, working: [], projects: [] }, { range: 'week' });
  const html = WP.workPageHtml({ data: empty, range: 'week', needsHtml: '<p>needs</p>' });
  ok(/None in the last 7 days/.test(html) && /Each project gets a line here/.test(html) && html.includes('<p>needs</p>'), 'a computer without a save: said, and the needs stand', html.slice(0, 300));
}

section('§5 the route');
{
  const express = (await import('express')).default;
  const app = express();
  app.use('/api/work', (await import('../src/routes/work.js')).default);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const get = async (q, headers) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/api/work${q}`, { headers }); return { status: r.status, body: await r.json() }; };
  ok((await get('?range=week')).body.ok === true, 'answers');
  for (const [q, reason] of [['?range=year', 'invalid_range'], ['?range=constructor', 'invalid_range'], ['?day=../x', 'invalid_day'], ['?path=/etc', 'unexpected_fields'], ['?since=yesterday', 'invalid_since'], ['?agent=a&agent=b', 'unexpected_fields']]) {
    const r = await get(q); ok(r.status === 400 && r.body.reason === reason, `400 ${reason} for ${q}`, r);
  }
  ok((await get('', { 'sec-fetch-site': 'cross-site' })).status >= 400, 'another site is refused');
  ok(!JSON.stringify((await get('?range=month')).body).includes(TMP), 'no path of this computer in the answer');
  await new Promise((r) => server.close(r));
}

section('§5b the week says more (v4.24.1)');
{
  const A = (id, name) => ({ id, name }); const C = (key, name) => ({ key, name, here: key === 'here' });
  const CC = A('claude-code', 'Claude app'); const AG = A('antigravity', 'Antigravity'); const MAC = C('here', 'Studio Mac'); const TB = C('t', 'Travel MacBook');
  const v = (o) => ({ at: 0, scope: 's', machine: 'm', headline: '', plan: null, marks: [], model: null, agent: CC, computer: MAC, ...o });
  const facts = (saves, more = {}) => ({ now: NOW, working: [], projects: [{ domain: 'd', project: 'p', saves: saves.map(v).sort((a, b) => a.at - b.at), next: 'the first step', ...more }, { domain: 'd', project: 'still', saves: [] }] });
  const T = (id, s) => ({ id, ...s });
  // The record alone says what happened to a task.
  ok(JSON.stringify(W.marksOf({ kind: 'spec', tasks: [T('T-1', { change: { state: 'merged' } }), T('T-2', { change: { title: true } }), T('T-3', {}), T('T-4', { change: { new: true, state: 'merged' } })] })) === JSON.stringify([{ kind: 'merged', ids: ['T-1'] }]), '★ a tick only where a plan save says “merged”: not for another change, not for a task that came merged');
  ok(JSON.stringify(W.marksOf({ tasks: [T('T-1', { state: 'done' }), T('T-2', { state: 'blocked' }), T('T-3', { state: 'in-review' })] })) === JSON.stringify([{ kind: 'done', ids: ['T-1'] }, { kind: 'blocked', ids: ['T-2'] }]) && !W.marksOf({ headline: 'blocked, merged and done' }).length, '★ done and blocked from a report, never from words in a headline');
  const day = (l, o = {}) => W.workView(facts(l), { range: 'week', ...o });
  const letters = (d) => WM.projectRow(d.rows[0], d).boxes.flatMap((b) => b.bars).filter(Boolean).map((b) => b.letters).join('|');
  ok(letters(day([{ at: at(26, 9) }, { at: at(26, 11) }, { at: at(26, 13), agent: AG }, { at: at(26, 15), agent: AG, computer: TB }, { at: at(26, 17), agent: A(null, 'An agent harness'), computer: TB }, { at: at(26, 19), agent: AG, computer: TB }])) === 'CA||AG|AG||', '★ letters where the work begins, changes the agent, or changes the computer; a save that names nobody changes nothing', letters(day([{ at: at(26, 9) }, { at: at(26, 11) }, { at: at(26, 13), agent: AG }, { at: at(26, 15), agent: AG, computer: TB }])));
  const LT = (l) => WM.lettersOf(l.map((x) => (x ? { letters: x } : null))).join('|');
  ok(LT(['CA', '', '', 'AG', '']) === 'CA|||AG|' && LT(['CA', 'AG', '', 'CX', '', '', 'CA']) === 'CA→CX||||||CA' && LT(['AG']) === 'AG', 'letters too near each other stand as one: who began → who has it', LT(['CA', 'AG', '', 'CX', '', '', 'CA']));
  const p = day([{ at: at(28, 9), headline: 'h1' }, { at: at(28, 9, 5), headline: 'plan', plan: 3, marks: [{ kind: 'merged', ids: ['T-004'] }] }, { at: at(28, 13), plan: 4 }]);
  const row = WM.projectRow(p.rows[0], p); const bars = row.boxes[6].bars.filter(Boolean);
  ok(p.totals.saves === 1 && p.totals.plans === 2 && row.line === '1 handoff and 2 plans' && WM.sentence(p) === '1 and 2 plans on 1 project in the last 7 days', '★ saves of the plan are counted apart, everywhere', [p.totals, row.line, WM.sentence(p)]);
  ok(bars.length === 2 && bars[0].shade === 1 && bars[0].mark === 'ready' && bars[1].shade === 0 && bars[0].last.at === new Date(at(28, 9)).toISOString() && /T-004 merged/.test(bars[0].spoken), 'a bar opens its newest handoff, not the plan; a plan alone has only its edge', bars.map((b) => [b.shade, b.mark, b.last]));
  ok(JSON.stringify(p.quiet) === '["still"]' && WM.quietLine(p).label === '1 project without a handoff this week' && !day([{ at: at(28, 9) }], { agent: 'claude-code' }).quiet.length, 'projects without a handoff in one line, not while a filter is on', p.quiet);
  ok(p.rows[0].next === 'the first step' && more.rows.find((r) => r.project === 'exhibit-site').next !== undefined, 'and what comes next');
  // The telling headlines.
  const L = (h, m, o = {}) => ({ at: new Date(at(28, h, m)).toISOString(), headline: h + ':' + m, plan: null, ...o });
  const dayOf = [L(16, 0), L(12, 40), L(12, 20), L(12, 0), L(8, 10), L(8, 0)];   // newest first: a stretch of 2, one of 3, one of 1
  ok(WM.telling(dayOf, 3).map((s) => s.headline).join() === '16:0,12:40,8:10', '★ the day’s last, then the last before each pause', WM.telling(dayOf, 3).map((s) => s.headline));
  const early = [L(16, 0), L(12, 0), L(8, 20), L(8, 10), L(8, 0)];
  ok(WM.telling(dayOf, 2).map((s) => s.headline).join() === '16:0,12:40' && WM.telling(early, 2).map((s) => s.headline).join() === '16:0,8:20', '★ …the longest stretch of work first, not the latest', WM.telling(early, 2).map((s) => s.headline));
  ok(WM.telling(dayOf.map((s) => (s.headline === '8:0' ? { ...s, marks: [{ kind: 'blocked', ids: ['T-1'] }] } : s)), 2).map((s) => s.headline).join() === '16:0,8:0', '★ …and before those, where something happened to a task');
  const three = { range: 'week', days: more.days, day: more.day, rows: ['a', 'b', 'c', 'd'].map((x) => ({ domain: 'd', project: x, saves: 5, plans: 0, boxes: more.days.map((q) => ({ n: q === more.day ? 5 : 0, p: 0 })) })), list: { saves: ['a', 'b', 'c', 'd'].flatMap((x) => dayOf.map((s) => ({ ...s, domain: 'd', project: x, agent: 'Codex', computer: 'x' }))) } };
  ok(WM.dayStory(three).length === 4 && WM.dayStory(three).every((x) => x.rows.length === 1), 'several projects: each at least one');
  const BR = await import('../src/public/next/views/home/work/bars.js');
  const at2 = (l) => l.map((left) => ({ left, right: left + 5 }));
  ok(BR.nearest(at2([10, 40]), 22) === 0 && BR.nearest(at2([10, 40]), 24) === 0 && BR.nearest(at2([10, 40]), 25) === -1 && BR.nearest(at2([10, 40]), 33) === 1, '★ the nearest bar answers within 9 px, beyond that the day does');
  ok(!/<img/.test(BR.popHtml({ ...bars[0], title: '<img>', who: [{ mono: 'CA', words: '<img>' }], models: '<img>', top: [{ time: '09:00', title: '<img>' }] })) && /T-004 merged/.test(BR.popHtml(bars[0])) && /Press to read/.test(BR.popHtml(bars[0])), 'what a bar says is text');
  // Ten busy projects for a month.
  const busy = { now: NOW, working: [], projects: Array.from({ length: 10 }, (x, i) => ({ domain: 'd', project: 'p' + i, next: 'n'.repeat(500), saves: Array.from({ length: 30 * 25 }, (y, k) => v({ at: NOW - k * 57 * 60e3, headline: 'A headline of the usual length, as agents write them, about what was done and what waits '.repeat(2) })).reverse() })) };
  const size = JSON.stringify(W.workView(busy, { range: 'month' })).length;
  ok(size < 400 * 1024, 'ten busy projects for a month stay a small answer', size);
  ok(JSON.stringify(W.workView(busy, { range: 'week' })).length < 700 * 1024, 'and a week of two-hour bars', JSON.stringify(W.workView(busy, { range: 'week' })).length);
  const all = WP.workPageHtml({ data: more, range: 'week', needsHtml: '<section id="n">N</section>', now: NOW, map: { slug: 'x', pages: 3 } });
  for (const [what, re] of [['Day / Week / Month', /data-kit-segmented="wk-range"/], ['agents', /data-wk-pick="agent"/], ['computers', /data-wk-pick="computer"/], ['the days', /data-kit-tabs="wk-day"/], ['the day before', /data-wk-by="-1"/], ['the day after', /data-wk-by="1"/], ['the chosen day', /wk-box is-on/], ['the shades', /1 to 8 or more in 2 hours/], ['changed hands', /changed\u00a0hands\u00a03×/], ['the domain of equal names', /domain articles/], ['other computers', /Other computers’ handoffs arrive with their backups/], ['Ask', /id="wk-ask"/], ['Map', /id="wk-map"/], ['Add a source', /id="wk-add"/], ['Continue…', /data-continue="projects\/exhibit-site"/], ['Open', /id="wk-open-0"/], ['whose work', /All your projects, on all your computers\./]]) ok(re.test(all), '★ still on the page: ' + what);
}

{
  const l = (...x) => WM.lettersOf(x.map((letters) => ({ letters }))).filter(Boolean).join();
  ok(l('CC', 'AG') === 'CC→AG' && l('CC', 'AG', 'CX') === 'CC→CX', 'hands that change close together stand as one');
  ok(l('CC', 'AG', 'CC') === 'CC→AG' && l('CC', 'CC') === 'CC' && l('CC', 'AG', 'CX', 'CC') === 'CC→CX', '★ never the same letters on both sides', [l('CC', 'AG', 'CC'), l('CC', 'CC')]);
}

section('§6 the page');
{
  const d = await see({ range: 'week' });
  d.rows = d.rows.filter((r) => r.project !== 'kiosk');
  const html = WP.workPageHtml({ data: d, range: 'week', needsHtml: '<section id="n">N</section>', now: NOW });
  // v4.24.1 (owner, WEEK.png): the chosen day tells its story: project by project, its telling headlines, and the way to all.
  const story = WM.dayStory(d); const list = DL.dayLineHtml(d, { open: 'all' });
  const byProject = new Map(); for (const x of d.list.saves) if (d.rows.some((r) => r.domain === x.domain && r.project === x.project)) { const k = x.domain + '/' + x.project; byProject.set(k, (byProject.get(k) || []).concat(x)); }
  ok(story.length === byProject.size && story.length > 0 && story.some((x) => x.n > 1) && story.every((x) => { const l = byProject.get(x.domain + '/' + x.project); return x.n + x.p === l.length && x.rows.some((s) => s.at === l[0].at); }), '★ every project that saved on the day: its last handoff among the headlines, and all of them counted', story);
  ok((list.match(/data-wk-act="read"/g) || []).length === story.reduce((n, x) => n + x.rows.length, 0) && (list.match(/data-wk-act="saves"/g) || []).length === story.length, '★ each headline opens its handoff, each project all of its day');
  ok(html.indexOf('id="wk-day-panel"') > html.indexOf('</section>', html.indexOf('wk-grid')) && html.indexOf('id="wk-day-panel"') < html.indexOf('<aside class="wk-side"'), 'the day card stands under the handoffs card in the left column');
  ok(WM.dayStory({ ...d, list: { ...d.list, saves: [] } }).length === story.length, 'a day with more headlines than the answer carries still names every project');
  const of = async (range) => WM.dayStory(await see({ range, day: d.day })).map((x) => x.domain + x.project + x.n + x.rows.map((s) => s.at)).join();
  // Since you last looked (v4.26.0): marks on projects instead of a separate list, up to SINCE_MAX (50).
  const newest = (await see({ range: 'week', since: 1 })).since.rows[0];
  const t0 = Date.parse(newest.at) - 1;
  const sv = (await see({ range: 'week', since: t0 }));
  const svHtml = WP.workPageHtml({ data: sv, range: 'week', needsHtml: '', now: NOW });
  ok(sv.since.rows.length === 1 && sv.since.rows[0].project === newest.project && sv.since.rows[0].n === 1 && WM.movedSince(sv, NOW).size === 1 && /class="wk-new"/.test(svHtml) && !/Since you last looked/.test(svHtml) && !/data-wk-act="since"/.test(svHtml), '★ since you last looked: the one save that came after marks its project, no list', sv.since);
  ok(WM.movedSince(await see({ range: 'week', since: NOW }), NOW).size === 0 && WM.movedSince(d, NOW).size === 0 && d.since === undefined && WP.sinceHtml === undefined, 'nothing happened, or never looked before: no mark, and sinceHtml is gone');
  { const many = await see({ range: 'month', since: 0 }); ok(W.SINCE_MAX === 50 && many.since.rows.length === Math.min(W.SINCE_MAX, many.since.rows.length + many.since.more) && new Set(many.since.rows.map((r) => r.domain + '/' + r.project)).size === many.since.rows.length, 'at most fifty projects, one per project, the rest counted', many.since); }
  ok(await of('day') === await of('week') && await of('month') === await of('week'), 'day, week and month: the same day has the same lines');
  ok(!/is-part|is-all/.test(html) && !/another agent or computer/.test(html) && /<b>CA<\/b>|<b>CC<\/b>/.test(html) && /<b>CX<\/b>/.test(html), '★ who begins stands over the bar in letters; no mark without colour any more');
  ok(/domain articles/.test(html) && /domain projects/.test(html), 'two projects of one name say their domain');
  ok((html.match(/<h1/g) || []).length === 1 && html.indexOf('id="n"') > 0, 'one heading, and Home’s needs as given');
  ok(!/btn-primary/.test(html), 'no primary of its own: the first need has it');
  ok(/data-wk-bar="[^"]*"[^>]*aria-label="Wednesday 28 October, 8–10 h: 3 handoffs, [^"]*, then [^"]*Newest: ten past nine\. Read them"/.test(html), '★ a bar in words: when, how many, who and then who, the newest', (html.match(/aria-label="Wednesday 28 October, 8[^"]*"/) || [])[0]);
  for (const range of ['day', 'week', 'month']) {
    const h = WP.workPageHtml({ data: await see({ range }), range, needsHtml: '', now: NOW });
    ok(controlsOf(h).length > 6 && !screenFaults(h).length, `${range}: one control for one action`, screenFaults(h));
  }
  const hostile = JSON.parse(JSON.stringify(d));
  hostile.rows[0].project = '<img src=x onerror=1>'; hostile.list.saves[0].headline = '<script>x</script>'; hostile.computers[1].name = '"><b>x'; hostile.others[0].name = '<i>';
  const h2 = WP.workPageHtml({ data: hostile, range: 'week', needsHtml: '' });
  ok(!/<img|<script|"><b>x|<i>,/.test(h2), '★ names and headlines are text');
  const lots = { ...d, rows: Array.from({ length: 30 }, (x, i) => ({ ...d.rows[0], project: 'p' + i })) };
  {
    const own = (v) => Object.fromEntries([...WP.gridHtml(v).matchAll(/data-wk-project="([^"]+)"([\s\S]*?)(?=data-wk-project=|$)/g)].map((m) => [m[1], [...m[2].matchAll(/id="(wk-b-[^"]+)"/g)].map((x) => x[1]).join()]));
    const a = own(lots); const b = own({ ...lots, rows: lots.rows.slice(0, 5).reverse() }); const all = Object.values(a).join().split(',').filter(Boolean);
    ok(Object.keys(b).length === 5 && Object.keys(b).every((k) => a[k] && a[k] === b[k]) && new Set(all).size === all.length, '★ a bar keeps its name when the lines change places, and no two share one', [Object.entries(a)[0], Object.entries(b)[0]]);
  }
  ok(/Show all 30 projects/.test(WP.gridHtml(lots)) && (WP.gridHtml(lots, { allRows: true }).match(/class="wk-project"/g) || []).length === 30, 'thirty projects: twelve, and the press to all');
  ok(!/Pro\b/.test(html.replace(/<[^>]+>/g, ' ')), 'the page does not speak of itself as a mode');
}
{
  // The page never asks by itself.
  const src = ['page.js', 'model.js', 'day-line.js'].map((f) => readFileSync(new URL('../src/public/next/views/home/work/' + f, import.meta.url), 'utf8')).join('\n').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
  ok(!/setInterval|requestAnimationFrame|EventSource|WebSocket/.test(src), 'no repeating timer on the page');
}

rmSync(TMP, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
