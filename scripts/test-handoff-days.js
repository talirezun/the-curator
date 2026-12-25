#!/usr/bin/env node
/**
 * test-handoff-days.js — v4.24.1: OLDER HANDOFFS CAN BE READ (src/brain/handoff-days.js and its three routes).
 *
 *   §1 where each text comes from: latest, previous, Backup's history, what the fast lane keeps, else the headline
 *   §2 never another's: another computer at the same millisecond, another project, a project beside the domain's own
 *   §3 the days, the search and its words around the hit
 *   §4 Backup off or its history unreadable is said; no git before a person asks, none when nothing changed
 *   §5 the routes' refusals
 *   §6 an agent, the phone and a team never reach it (the import graph of mcp/, the CLI, the phone's index, the team)
 *   §7 the page: escaped, every source said in words, the marks of a search
 *
 * Isolated: temp folders, a fake HOME, a git folder of its own; no network.
 */
process.env.TZ = 'Europe/Berlin';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writePair, writeDomain, writeComputer, HERE, THERE } from './test-helpers/work-world.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = mkdtempSync(path.join(os.tmpdir(), 'handoff-days-'));
const UD = path.join(TMP, 'ud');
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: UD, CURATOR_NO_OPEN: '1', HOME: path.join(TMP, 'home'), CURATOR_TEST_SETUP_HOME: path.join(TMP, 'home') });
for (const d of [UD, process.env.HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
mkdirSync(DOM);
const GIT = path.join(TMP, 'knowledge-git');
const git = (args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '--git-dir=' + GIT, '--work-tree=' + DOM, ...args], { cwd: DOM, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const commit = (m) => { git(['add', '-A']); git(['commit', '-q', '--allow-empty', '-m', m]); };
const connect = (on) => { const f = path.join(UD, '.sync-config.json'); if (on) writeFileSync(f, JSON.stringify({ repoUrl: 'https://github.com/example/brain.git', token: '', gitDir: GIT })); else rmSync(f, { force: true }); };

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const { __setOsNameForTest } = await import('../src/brain/computers.js');
__setOsNameForTest(() => 'Studio Mac');
const H = await import('../src/brain/handoff-days.js');
const { spawnStats } = await import('../src/brain/git-limit.js');

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700) : ''}`); }
const section = (s) => console.log(`\n${s}`);
const gits = () => spawnStats().total ?? JSON.stringify(spawnStats());

// ── The world: thirty saves over ten days, a backup after some of them ────
const at = (day, h, m = 0) => new Date(2026, 9, day, h, m).getTime();
writeDomain(DOM, 'projects', ['exhibit-site', 'engine-sim']);
writeComputer(DOM, 'cc22dd', 'Travel MacBook');
execFileSync('git', ['init', '-q', '-b', 'main', '--bare', GIT]);
execFileSync('git', ['--git-dir=' + GIT, 'config', 'core.bare', 'false']);
const mine = [];
const put = (list, o) => writePair(DOM, { domain: 'projects', project: 'exhibit-site', scope: 'claude-code', machine: HERE, saves: list, ...o });
for (let i = 0; i < 30; i++) {
  mine.push({ at: at(1 + Math.floor(i / 3), 9 + (i % 3), 7), headline: `save ${i}`, model: 'Opus 5.6', body: `The kiosk text of save ${i}. Word${i === 4 ? ' lighthouse' : ''} here.\n\n## Next steps\n- step after ${i}` });
  put(mine);
  if (i === 4 || i === 9 || i === 20 || i === 29) commit('backup ' + i);   // 3+4, 8+9, 19+20, 28+29 are in it (current and previous)
}
// Another computer saved in the same millisecond as save 4, and another project too: both only in the history.
const twinAt = mine[4].at;
const there = [{ at: twinAt, headline: 'from the road', body: 'ROAD TEXT' }, { at: at(5, 20), headline: 'road two', body: 'road two' }, { at: at(6, 20), headline: 'road three', body: 'road three' }];
put(there.slice(0, 1), { machine: THERE });
writePair(DOM, { domain: 'projects', project: 'engine-sim', scope: 'claude-code', machine: HERE, saves: [{ at: mine[10].at, headline: 'engine', body: 'ENGINE TEXT' }] });
// Another agent of this computer in the same millisecond as save 10, whose own text nobody kept.
put([{ at: mine[10].at, headline: 'codex then', body: 'CODEX TEXT' }], { scope: 'codex' });
commit('the road');
rmSync(path.join(DOM, 'projects/state/exhibit-site/codex'), { recursive: true });
put(there, { machine: THERE });
writePair(DOM, { domain: 'projects', project: 'engine-sim', scope: 'claude-code', machine: HERE, saves: [{ at: mine[10].at, headline: 'engine', body: 'ENGINE TEXT' }, { at: at(12, 9), headline: 'e2' }, { at: at(12, 10), headline: 'e3' }] });
// The domain's own project beside them, with a save at the time of one of engine-sim's.
writePair(DOM, { domain: 'projects', project: 'projects', scope: 'claude-code', machine: HERE, saves: [{ at: mine[10].at, headline: 'own project', body: 'OWN' }, { at: at(12, 11), headline: 'own two' }, { at: at(12, 12), headline: 'own three' }] });
// What the fast lane sent and Backup never saw: save 12.
{
  const blobText = readFileSync(path.join(DOM, 'projects/state/exhibit-site/claude-code', HERE, 'current.md'), 'utf8').replace(/save 29/g, 'save 12').replace(new Date(mine[29].at).toISOString(), new Date(mine[12].at).toISOString());
  const idx = { ...process.env, GIT_INDEX_FILE: path.join(TMP, 'lane-index') };
  const g = (a, input) => execFileSync('git', ['--git-dir=' + GIT, ...a], { env: idx, input, encoding: 'utf8' }).trim();
  const blob = g(['hash-object', '-w', '--stdin'], blobText);
  g(['update-index', '--add', '--cacheinfo', `100644,${blob},projects/state/exhibit-site/claude-code/${HERE}/current.md`]);
  const tree = g(['write-tree']);
  const c = execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '--git-dir=' + GIT, 'commit-tree', tree, '-m', 'lane'], { encoding: 'utf8' }).trim();
  g(['update-ref', 'refs/curator-lane-sent/' + HERE, c]);
}
connect(true);
const D = 'projects', P = 'exhibit-site';
const iso = (ms) => new Date(ms).toISOString();
const text = async (i, o = {}) => H.handoffText(D, P, { stream: 'claude-code', computer: HERE, at: iso(mine[i].at), ...o });

section('§1 where each text comes from');
const before = JSON.stringify(spawnStats());
{
  const all = [];
  for (let d = 1; d <= 10; d++) all.push(...(await H.handoffDays(D, P, { day: `2026-10-${String(d).padStart(2, '0')}` })).rows.filter((r) => r.machine === HERE));
  const from = Object.fromEntries(all.map((r) => [r.headline, r.from]));
  ok(all.length === 30, 'every save is in one of the days', all.length);
  ok(from['save 29'] === 'latest' && from['save 28'] === 'previous', '★ the last two are the store’s own copies, not the backup’s', [from['save 29'], from['save 28']]);
  ok([3, 4, 8, 9, 19, 20].every((i) => from['save ' + i] === 'backup'), '★ what a backup held is found', from);
  ok(from['save 12'] === 'backup', '★ and what only the fast lane sent');
  ok([0, 1, 2, 5, 6, 7, 10, 11, 13, 21, 27].every((i) => from['save ' + i] === 'headline'), '★ of the others only the headline, never a guess', from);
  const four = await text(4);
  ok(four.ok && /^## Where things stand/.test(four.text) && /The kiosk text of save 4\./.test(four.text), '★ the text of save 4, without its first lines', four.text);
  ok(four.row.model === 'Opus 5.6' && four.row.agent && four.row.computer === 'Studio Mac' || four.row.model === 'Opus 5.6', 'with the model the agent named', four.row);
  ok((await text(29)).text.includes('save 29') && (await text(29)).row.latest === true && (await text(28)).row.latest === undefined, 'the latest says that it is');
  const none = await text(0);
  ok(none.ok && none.text === null && none.next.headline === 'save 1', '★ no text: the save that replaced it is named', none);
  const day = await H.handoffDays(D, P, {});
  ok(day.day === '2026-10-10' && day.rows[0].headline === 'save 29' && day.total === 33 && day.backup === 'ok', 'without a day: the newest', day);
}

section('§2 never another’s text');
{
  const road = await H.handoffText(D, P, { stream: 'claude-code', computer: THERE, at: iso(twinAt) });
  const ten = await text(10); ok(ten.ok && ten.text === null && ten.row.from === 'headline', '★ two agents of one computer in the same millisecond: never the other one’s text', [ten.row, ten.text]);
  ok(road.ok && /ROAD TEXT/.test(road.text) && !/ROAD TEXT/.test((await text(4)).text), '★ two computers in the same millisecond: each its own', road.text);
  ok((await text(10)).text === null, '★ another project saved at that very time: its text is never shown here');
  const own = await H.handoffDays(D, D, { day: '2026-10-04' });
  const o = own.rows.find((r) => r.headline === 'own project');
  ok(o && o.from === 'headline' && own.rows.length === 1, '★ the domain’s own project never shows a text of a project beside it', own.rows);
  ok(!(await H.handoffText(D, P, { stream: 'codex', computer: HERE, at: iso(mine[4].at) })).ok, 'a stream that did not save then: no such handoff');
  ok(H.pairComputerOf('projects/state/exhibit-site/handoffs/2026-10-01_claude-code_x.md', ['projects/state/exhibit-site']) === null, '★ a kept day file is never taken from the history');
}

section('§3 days and search');
{
  const v = await H.handoffDays(D, P, { day: '2026-10-02' });
  const d2 = v.days.find((d) => d.date === '2026-10-02');
  ok(d2 && d2.n === 4 && d2.text === 3 && v.rows.length === 4, '★ a day counts its handoffs and those with a text', [d2, v.rows.length]);
  ok(v.days.every((d, i, a) => !i || a[i - 1].date < d.date), 'oldest day first');
  const s = await H.searchHandoffs(D, P, 'LIGHTHOUSE');
  ok(s.total === 1 && s.rows[0].headline === 'save 4' && s.rows[0].snippet.hit === 'lighthouse' && / Word $/.test(s.rows[0].snippet.before), '★ found in a text of the backup, with the words around it', s.rows);
  const many = await H.searchHandoffs(D, P, 'save');
  ok(many.total === 30 && many.rows.length === 30 && many.days === 10 && !many.rows[0].snippet, 'found in the headline: no words around it', [many.total, many.days]);
  ok((await H.searchHandoffs(D, P, 'ENGINE TEXT')).total === 0, '★ the search never leaves the project');
  ok(H.snippetOf('a'.repeat(100) + ' needle ' + 'b'.repeat(100), 'needle').before.startsWith('…'), 'cut words are marked');
}

section('§4 what it costs, and what is said');
{
  const a = JSON.stringify(spawnStats());
  ok(a !== before, '(git was asked)');
  await H.handoffDays(D, P, { day: '2026-10-03' }); await H.searchHandoffs(D, P, 'kiosk'); await text(3);
  ok(JSON.stringify(spawnStats()) === a, '★ nothing changed: no git again for a day, a search or a text');
  appendFileSync(path.join(DOM, 'projects/state/exhibit-site/claude-code', HERE, 'journal.jsonl'), JSON.stringify({ at: iso(at(11, 9)), scope: 'claude-code', machine: HERE, harness: 'claude-code', headline: 'save 30' }) + '\n');
  ok((await H.handoffDays(D, P, {})).rows[0].headline === 'save 30', '★ a new save is seen at once');
  const W = await import('../src/brain/work-history.js'); const ws = await import('../src/brain/working-state.js');
  const b = JSON.stringify(spawnStats());
  H.__resetHandoffDays();
  await W.workHistory({ range: 'month' }, at(11, 12)); await ws.listProjectSaves(D, { project: P });
  ok(JSON.stringify(spawnStats()) === b, '★ Home’s reading and the list of saves ask no git');
  const main = readFileSync(path.join(GIT, 'refs/heads/main'), 'utf8'); writeFileSync(path.join(GIT, 'refs/heads/main'), 'f'.repeat(40) + '\n');
  const bad = await H.handoffDays(D, P, { day: '2026-10-02' });
  ok(bad.ok && bad.backup === 'failed' && bad.rows.length === 4 && bad.rows.every((r) => r.from === 'headline'), '★ a history that cannot be read is said, and the headlines stand', bad);
  writeFileSync(path.join(GIT, 'refs/heads/main'), main);
  ok((await H.handoffDays(D, P, { day: '2026-10-02' })).backup === 'ok', 'and is asked again the next time');
  connect(false); H.__resetHandoffDays();
  const c = JSON.stringify(spawnStats());
  const off = await H.handoffDays(D, P, { day: '2026-10-02' });
  ok(off.backup === 'off' && JSON.stringify(spawnStats()) === c, '★ without Backup: no git at all');
  connect(true); H.__resetHandoffDays();
  // A project renamed: what lies in the history under the old name is its own.
  const R = await ws.renameProject(D, 'engine-sim', 'engine-two');
  const ren = await H.handoffText(D, 'engine-two', { stream: 'claude-code', computer: HERE, at: iso(mine[10].at) });
  ok(R.ok && ren.ok && /ENGINE TEXT/.test(ren.text || ''), '★ a renamed project keeps its older texts', ren);
}

section('§5 the routes');
{
  const express = (await import('express')).default;
  const app = express(); app.use('/api/memory', (await import('../src/routes/memory.js')).default);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const get = async (p, headers) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/api/memory/projects/${p}`, { headers }); return { status: r.status, body: await r.json() }; };
  const good = await get('exhibit-site/handoff-days?day=2026-10-02');
  ok(good.status === 200 && good.body.rows.length === 4, 'the days', good.status);
  ok((await get('exhibit-site/handoff-text?stream=claude-code&computer=' + HERE + '&at=' + iso(mine[4].at))).body.text.includes('save 4'), 'a text');
  for (const [q, reason] of [['handoff-days?day=today', 'invalid_day'], ['handoff-days?x=1', 'unexpected_fields'], ['handoff-days?day=2026-10-02&day=2026-10-03', 'unexpected_fields'], ['handoff-text?stream=../x&computer=a&at=2026-10-02T10:00:00.000Z', 'invalid_stream'], ['handoff-text?stream=a&computer=..&at=2026-10-02T10:00:00.000Z', 'invalid_computer'], ['handoff-text?stream=a&computer=b&at=soon', 'invalid_at'], ['handoff-search?q=a', 'invalid_search'], ['handoff-search?q=' + 'a'.repeat(101), 'invalid_search'], ['handoff-search', 'invalid_search']]) {
    const r = await get('exhibit-site/' + q);
    ok(r.status === 400 && r.body.reason === reason, `★ ${q.slice(0, 50)} → ${reason}`, r);
  }
  ok((await get('exhibit-site/handoff-text?stream=codex&computer=b&at=2026-10-02T10:00:00.000Z')).status === 404, 'an unknown save: 404');
  ok((await get('nobody/handoff-days')).status === 404, 'an unknown project: 404');
  ok((await get('exhibit-site/handoff-days', { 'Sec-Fetch-Site': 'cross-site' })).status === 403, '★ another web page is refused');
  await new Promise((r) => server.close(r));
}

section('§6 no agent, phone or team reaches it');
{
  const reach = (entries) => {
    const seen = new Set(); const todo = entries.map((e) => path.join(ROOT, e));
    while (todo.length) {
      const f = todo.pop(); if (seen.has(f) || !existsSync(f)) continue; seen.add(f);
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) todo.push(path.resolve(path.dirname(f), m[1]));
    }
    return seen;
  };
  const target = path.join(ROOT, 'src/brain/handoff-days.js');
  for (const e of [['mcp/server.js'], ['bin/curator.js', 'src/cli/index.js', 'src/cli/save.js', 'src/cli/context.js', 'src/cli/hook.js'], ['src/brain/cloud-index.js', 'src/brain/cloud-publish.js'], ['src/brain/sharedbrain-team.js', 'src/brain/team-record.js']]) {
    const r = reach(e);
    ok(r.size > 5 && !r.has(target), `★ not reachable from ${e[0]} (${r.size} files looked at)`);
  }
  ok(reach(['src/routes/memory.js']).has(target), '(the look finds it from the route)');
}

section('§7 the page');
{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s);} export function openReader(){} export function currentMountToken(){return 1;}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
  const PG = await import('../src/public/next/views/projects/day/page.js'); const M = await import('../src/public/next/views/projects/day/model.js');
  const now = at(12, 12);
  const data = await H.handoffDays(D, P, { day: '2026-10-02' });
  const row = (h) => data.rows.find((r) => r.headline === h);
  const html = (o) => PG.dayViewHtml({ domain: D, project: P, data, sel: M.keyOf(row('save 4')), text: null, q: '', found: null, page: null, now, ...o });
  const t4 = await text(4);
  const h = html({ text: t4 });
  ok(/Friday 2 October/.test(h) && /exhibit-site · 4 handoffs/.test(h), 'the day and what it holds are its head', h.slice(0, 900));
  ok((h.match(/role="option"/g) || []).length === 4 && (h.match(/aria-selected="true"/g) || []).length === 1, '★ one row for each handoff, one of them chosen');
  ok(/from your backup/.test(h) && /only the headline was kept/.test(h), '★ where a text is from stands at its row');
  ok(/What comes next/.test(h) && /step after 4/.test(h) && /WHOLE|word for word/i.test(h), 'the text in its parts, and the way to the whole');
  const strip = M.stripOf(data, 28, now);
  ok(strip.length === 28 && strip[27].date === data.today || strip.some((x) => x.on && x.date === '2026-10-02'), 'the chosen day is in the strip, also an old one', strip.map((x) => x.date).join());
  ok(strip.find((x) => x.date === '2026-10-02').part === 75 && strip.filter((x) => !x.any).every((x) => x.height === 0), '★ the pink part is the share with a text');
  const all = M.stripOf(data, 'all', now); const week = M.stripOf({ ...data, day: data.days[data.days.length - 1].date }, 7, now);
  ok(all.length === data.days.length && all.every((x) => x.any) && week.length === 7, '★ All: every day with a save and no other; 7 days: seven', [all.length, week.length]);
  const sum = M.sumWords(all, 'all', data.today); const m = /^(\d+) handoffs in all = (\d+) in full \+ (\d+) headline only$/.exec(sum);
  ok(m && Number(m[1]) === data.total && Number(m[2]) + Number(m[3]) === data.total && Number(m[2]) === data.days.reduce((n, x) => n + x.text, 0), '★ the sum at the foot adds up', sum);
  ok(/in these 7 days/.test(M.sumWords(week.map((x) => ({ ...x, date: '2020-01-01' })), '7', data.today)) && /in the last 7 days/.test(M.sumWords([...week.slice(1), { ...week[6], date: data.today }], '7', data.today)), 'and says which days');
  const app = { agent: 'Claude app', computer: 'Studio Mac', here: true, model: 'Opus 5.6', at: iso(mine[4].at), bytes: 2150 };
  ok(M.whoLine(app, now, true) === 'Claude app · Code tab · Studio Mac · this computer · Opus 5.6 · 2 Oct, 10:07 · 2.1 KB' && !/KB/.test(M.whoLine(app, now, false)) && !/this computer|Code tab/.test(M.whoLine({ ...app, agent: 'Codex', here: false }, now, true)), '★ where it ran, on which computer, and (Pro) how large', M.whoLine(app, now, true));
  ok(t4.row.bytes > 0, 'the size comes from the save history', t4.row.bytes);
  ok(/<kbd>←<\/kbd>/.test(h) && !/<kbd>←<\/kbd>/.test(html({ text: t4, q: 'kiosk', found: { total: 0, days: 0, rows: [] } })), 'the foot shows ← → only where they work: not in a search');
  ok(['7 days', '30 days', 'All'].every((w) => h.includes('>' + w + '</button>')), '★ the three choices stand beside the days');
  const none = await H.handoffText(D, P, { stream: 'claude-code', computer: HERE, at: iso(mine[0].at) });
  const day1 = await H.handoffDays(D, P, { day: '2026-10-01' });
  const bare = PG.dayViewHtml({ domain: D, project: P, data: day1, sel: M.keyOf(none.row), text: none, q: '', found: null, page: null, now });
  ok(/Only the headline was kept\./.test(bare) && /at 10:07, replaced it, and your backup on this computer has no copy/.test(bare) && !/kit-drawer-card/.test(bare), '★ no text: said, with the way to the next', bare.slice(-1500));
  const evil = '<img src=x onerror=1> "q" lighthouse';
  const bad = PG.dayViewHtml({ domain: D, project: evil, data: { ...data, project: evil, rows: [{ ...row('save 4'), headline: evil, agent: evil, computer: evil, model: evil, stream: evil }] }, sel: '', text: null, q: 'lighthouse', found: { total: 1, days: 1, rows: [{ ...row('save 4'), headline: evil, snippet: { before: evil, hit: evil, after: evil } }] }, page: null, now });
  ok(!/<img/.test(bad) && /<mark>lighthouse<\/mark>/.test(bad), '★ every word is escaped, also around a found word', bad.match(/<img.{0,80}/));
  ok(/could not be read just now/.test(html({ data: { ...data, backup: 'failed' } })) && !/could not be read/.test(html({})), '★ a history that could not be read is said over the list');
  ok(!/Continue…/.test(h) && /Open the latest handoff/.test(h) && /Open the project/.test(h) && !/See the tasks|Delete/.test(h), 'over another page: only what works there');
  const own = html({ text: { ...t4, row: { ...t4.row, from: 'previous' } }, page: { domain: D, project: P, tasksAt() {}, remove() {}, removeLabel: 'Delete this handoff and its Save history…', older: 3, openOlder() {} } });
  ok(/See the tasks at that time/.test(own) && /id="hd-delete"/.test(own) && /Earlier work \(3\)/.test(own) && !/Open the project/.test(own), '★ on the project’s page every press of the old list is still here');
  const del = (o) => (html({ text: { ...t4, row: { ...t4.row, from: 'previous', ...o } }, page: { domain: D, project: P, remove() {}, removeLabel: 'Delete this handoff and its Save history…' } }).match(/<button[^>]*id="hd-delete"[^>]*>.*?<\/button>/) || [''])[0];
  ok(/>Delete all handoffs saved under “claude-code”…</.test(del({})) && /aria-label="Delete all handoffs saved under “claude-code” in this project"/.test(del({})) && !/this handoff/.test(del({})), '★ under an older handoff the press says that every handoff of that name goes', del({}));
  ok(/>Delete this handoff and its Save history…</.test(del({ from: 'latest', latest: true })) && !/Delete all/.test(del({ from: 'latest', latest: true })), 'under the latest one its words stay', del({ from: 'latest', latest: true }));
  const long = 'exhibit-site-orchestrator-of-the-autumn-round';
  ok(/title="Delete all handoffs saved under “exhibit-site-orchestrator-of-the-autumn-round” in this project"/.test(del({ stream: long })) && !del({ stream: long }).includes('>Delete all handoffs saved under “' + long), 'a long name is shortened, whole in the hover text', del({ stream: long }));
  {
    const PF = await import('../src/public/next/shared/platform.js'); const kept = { ...data, folder: true, rows: data.rows.map((r) => ({ ...r, from: 'kept' })) };
    const foot = (p) => { PF.setPlatform(p); try { return PG.footHtml({ domain: D, project: P, data: kept, q: '', page: null, range: '30', now }); } finally { PF.setPlatform(null); } };
    ok(/id="hd-reveal"/.test(foot('darwin')) && /Delete there what you no longer need\. The headlines stay\./.test(foot('darwin')) && /Delete there/.test(foot('win32')), 'beside the button: “there” is the button', foot('darwin'));
    ok(['linux', ''].every((p) => !/id="hd-reveal"/.test(foot(p)) && !/Delete there/.test(foot(p)) && /Delete in the project’s folder “handoffs” what you no longer need\. The headlines stay\./.test(foot(p))), '★ without the button (Linux) the sentence names the folder', foot('linux'));
  }
  ok(/id="hd-continue"[^>]*data-continue="projects\/exhibit-site"|data-continue="projects\/exhibit-site"/.test(html({ text: { ...t4, row: { ...t4.row, latest: true } } })), 'the latest one goes on with Continue…');
  ok(M.cutAt('İstanbul test', 'test').map((x) => x.text).join('') === 'İstanbul test', 'a letter that grows in lower case never cuts a word wrongly');
}

section('§8 at the edges (a second reader)');
{
  const M = await import('../src/public/next/views/projects/day/model.js'); const PG = await import('../src/public/next/views/projects/day/page.js');
  const days = [{ date: '2026-10-10', n: 2, text: 1, plans: 0 }, { date: '2026-10-14', n: 1, text: 1, plans: 0 }];
  for (const n of [7, 30]) { const l = M.stripOf({ today: '2026-10-12', day: '2026-10-14', days }, n, at(12, 12)); ok(l.length === n && l.some((x) => x.on && x.date === '2026-10-14'), `★ a clock that was ahead: the chosen day stands among the ${n}`, l.map((x) => x.date).join()); }
  const r = (d, h) => ({ at: iso(at(d, h)), stream: 'a', machine: 'm', agentId: 'codex', agent: 'Codex', computer: 'Mac', plan: null, headline: 'x', from: 'headline' });
  const s = (now) => PG.textHtml({ domain: D, project: P, data: { backup: 'off' }, sel: 'x', q: '', page: null, now, text: { ok: true, row: r(11, 9), text: null, next: r(12, 9) } });
  ok(/The next handoff, today, 09:00, replaced it/.test(s(at(12, 12))) && /The next handoff, yesterday, 09:00, replaced it/.test(s(at(13, 12))) && /The next handoff, on 12 Oct, 09:00, replaced it/.test(s(at(20, 12))), '★ the next one’s day is said as one says it', s(at(12, 12)).match(/The next handoff[^.]*/));
  ok(H.snippetOf('İİİ needle here', 'needle').hit === 'needle' && H.snippetOf('a (b.c) d', '(B.C)').hit === '(b.c)' && H.snippetOf('abc', 'b.') === null, '★ letters that grow in lower case do not shift the found word');
  const lost = path.join(DOM, 'projects/state/exhibit-site/claude-code', THERE, 'journal.jsonl'); const kept = readFileSync(lost, 'utf8');
  const get = async (day) => (await H.handoffDays(D, P, { day })).rows.filter((x) => x.machine === THERE);
  const before8 = await get('2026-10-06'); writeFileSync(lost, '{broken\n'); const alone = await get('2026-10-06');
  const read8 = await H.handoffText(D, P, { stream: 'claude-code', computer: THERE, at: iso(there[2].at) });
  ok(before8.length === 1 && alone.length === 1 && alone[0].headline === 'road three' && alone[0].from === 'latest' && /road three/.test(read8.text || ''), '★ a journal that is lost or damaged never hides the handoff that is there', [before8, alone]);
  writeFileSync(lost, kept); ok((await get('2026-10-06')).length === 1, '(and with its journal it stands once)');
  const E = path.join(TMP, 'never-backed-up'); execFileSync('git', ['init', '-q', '-b', 'main', '--bare', E]);
  writeFileSync(path.join(UD, '.sync-config.json'), JSON.stringify({ repoUrl: 'https://github.com/example/brain.git', token: '', gitDir: E })); H.__resetHandoffDays();
  const d = await H.handoffDays(D, P, {});
  ok(d.ok && d.backup === 'ok' && d.rows.length > 0, '★ Backup connected and not run yet is no history that could not be read', d.backup);
}

rmSync(TMP, { recursive: true, force: true });
console.log(`\n${fail ? '✗' : '✓'} test-handoff-days: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
