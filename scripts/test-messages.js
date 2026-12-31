#!/usr/bin/env node
/**
 * OFFLINE — v4.26.1: the two "Needs you" messages. The real store, board, needs, Home model, project model and the
 * widget's rule, on an invented world (test-helpers/messages-world.mjs). No request leaves this process.
 *   §1 "Open #n": calm for 24 h, not counted, no dot, on the project page and on Home (Pro and Simple); the three agent setups
 *   §2 back to amber: new commits, a clash, a review report, closed; merged is gone
 *   §3 Not now: ONE key on every page; Simple's one row for two tasks
 *   §4 "exists twice": the words, the row goes when the second folder goes (running and after a restart), kept when not mounted
 *   §5 Not now is a real button
 */
import { rmSync, renameSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { buildWorld, worldEnv } from './test-helpers/messages-world.mjs';
import { counter } from './test-helpers/orchestration-world.mjs';

const { ok, section, done } = counter();
const base = path.join(os.tmpdir(), 'curator-messages-' + process.pid);
process.on('exit', () => rmSync(base, { recursive: true, force: true }));
globalThis.fetch = () => { throw new Error('a real request'); };

const HM = await import('../src/public/next/views/home/model.js');
const RULE = await import('../src/public/next/shared/needs-snooze-rule.js');
const P = await import('../src/public/next/shared/put-away.js');
const { waitsForYou } = await import('../src/public/next/shared/waits-for-you.js');
const T = await import('../src/public/next/views/projects/tasks.js');
const { needsHome } = await import('../src/public/next/shared/bands.js');

/** A world in this process. */
async function world(opts) {
  const w = buildWorld(base, opts);
  Object.assign(process.env, worldEnv(base));
  (await import('../src/brain/paths.js')).__setUserDataDirOverride(w.user);
  (await import('../src/brain/config.js')).__setDomainsDirOverride(w.domains);
  return w;
}
const O = await import('../src/brain/pull-opened.js').catch(() => null);
const S = await import('../src/brain/pull-seen.js');
const OV = await import('../src/brain/orchestration-view.js');
const NS = await import('../src/brain/needs-summary.js');
const WS = await import('../src/brain/working-state.js');
const G = await import('../src/brain/glance.js');

const H = 'a'.repeat(40), H2 = 'b'.repeat(40);
const gh = (facts, at = Date.now()) => S.keepPulls('work/curator', 'ana-org/curator-site', new Map(Object.entries(facts).map(([n, f]) => [Number(n), f])), new Set([15, 16]), at);
const open = (o = {}) => ({ state: 'open', head: H, ...o });
const page = async () => T.tasksModel(await OV.tasksPayload('work', 'curator'), { domain: 'work', project: 'curator', now: Date.now() });
const home = async (split, snoozes = []) => HM.homeLevels(HM.homeNeeds({ now: Date.now(), taskNeeds: await NS.readNeedsRows(), split }), null, { rule: RULE, items: snoozes, now: Date.now() });
const press = async (id = 'T-014', now = Date.now()) => {
  if (!O) return;   // without the repair nothing records a press
  const tb = S.withPulls(await WS.readTaskBoard('work', 'curator'), 'work', 'curator');
  const t = tb.board.tasks.find((x) => x.id === id);
  await O.noteOpened('work', 'curator', id, O.signOf(t, (S.readPulls().get('work/curator') || { pulls: new Map() }).pulls.get(Number(t.pr.replace(/\D/g, '')))?.head || null), now);
};
const putOff = (items) => items.map((it) => ({ key: it.key, until: new Date(Date.now() + 2 * 864e5).toISOString(), fingerprint: RULE.fingerprintOf(it), snoozedAt: new Date().toISOString() }));
const dots = (lv) => [...lv.red, ...lv.amber].filter((r) => waitsForYou(r)).length;

section('§1 Open #n turns the message calm');
for (const agents of ['both', 'claude', 'antigravity']) {
  await world({ agents });
  await gh({ 15: open() });
  let m = await page(); let pro = await home(true); let simple = await home(false);
  ok(m.needs.length === 1 && !m.needs[0].calm && pro.badge === 1 && simple.badge === 1 && dots(pro) === 1 && dots(simple) === 1, `control (${agents}): it waits for you, amber, counted, with the dot`, [m.needs, pro.badge]);
  if (!O) { ok(false, `${agents}: there is a record of what was opened`); continue; }
  await press();
  m = await page(); pro = await home(true); simple = await home(false);
  ok(m.needs[0].calm === true && /^Opened (just now|\d+ min ago), waiting for your merge\.$/.test(m.needs[0].detail), `★ ${agents}: the project page says it calmly`, m.needs[0].detail);
  ok(pro.badge === 0 && pro.amber.length === 1 && pro.amber[0].calm === true && /curator · Opened .*, waiting for your merge/.test(pro.amber[0].detail) && dots(pro) === 0 && pro.tone === null, `★ ${agents}: Home in Pro: listed, not counted, no dot`, [pro.badge, pro.amber]);
  ok(simple.badge === 0 && simple.amber[0].calm === true && /^Opened .*, waiting for your merge$/.test(simple.amber[0].detail) && dots(simple) === 0, `★ ${agents}: Home in Simple the same`, [simple.badge, simple.amber]);
}
{
  const w = await G.glance();
  const n = w.needs.find((x) => /^tasks:/.test(x.key));
  ok(w.badge === w.needs.length - 1 && n && n.calm === true && n.waits === false && w.needs.at(-1) === n, '★ the widget and the menu bar: the same number, no dot', [w.badge, w.needs]);
  const spec = T.taskNeedSpecs(await page());
  const html = needsHome({ items: spec });
  ok(/data-state="off"/.test(html) && !/kit-count|data-kit-count/.test(html.split('<ul')[0]) && !/btn-primary/.test(html), 'the project page: a grey row, no number, no violet button', html.slice(0, 700));
  await press('T-014', Date.now() - 24 * 3600e3 - 60000);
  ok(!(await page()).needs[0].calm && (await home(true)).badge === 1, '★ 24 hours later it asks again, in its own words', (await page()).needs[0].detail);
}

section('§2 something new');
{
  for (const [name, change] of [['new commits', () => gh({ 15: open({ head: H2 }) })], ['a clash', () => gh({ 15: open({ clash: true, base: 'main' }) })], ['closed without a merge', () => gh({ 15: { state: 'closed', closedAt: new Date().toISOString(), head: H } })]]) {
    await world(); await gh({ 15: open() }); await press();
    ok((await page()).needs[0].calm === true, `control: calm before ${name}`);
    await change();
    const m = await page(); const pro = await home(true); const simple = await home(false);
    ok(!m.needs[0].calm && /^New changes since you opened it\. /.test(m.needs[0].detail) && pro.badge === 1 && dots(pro) === 1 && /New changes since you opened it/.test(pro.amber[0].detail) && simple.badge === 1 && /^New changes since you opened it · /.test(simple.amber[0].detail), `★ ${name}: amber again, counted, with the dot`, [m.needs[0].detail, pro.amber[0].detail, simple.amber[0].detail]);
  }
  await world(); await gh({ 15: open() }); await press();
  // In a process of its own, as an agent saves (this one has the first world's computer name kept).
  execFileSync(process.execPath, ['--input-type=module', '-e', `const WS = await import(${JSON.stringify(new URL('../src/brain/working-state.js', import.meta.url).href)});
    const r = await WS.saveWorkingState('work', { project: 'curator', scope: 'claude-code', harness: 'claude-code', headline: 'Looked', nowState: 'x', tasks: [{ id: 'T-014', review: 'changes-requested', note: 'one thing' }] });
    if (!r.ok) throw new Error(JSON.stringify(r));`], { env: process.env });
  const rv = (await page()).needs[0];
  ok(!rv.calm && /^New changes since you opened it\. .*asks for changes/.test(rv.detail), '★ a review report: amber again', rv.detail);
  ok((await home(true)).badge === 1 && dots(await home(true)) === 1, 'and counted on Home, with the dot');
  // The newest commit was not known at the press: the first known one counts as new, through the real check too.
  await world(); await press();
  ok((await page()).needs[0].calm === true, 'control: opened before GitHub was ever asked: calm');
  await gh({ 15: open({ head: H2 }) });
  ok(!(await page()).needs[0].calm && dots(await home(true)) === 1, '★ no commit known at the press: the first known one is news', (await page()).needs[0].detail);
  const check = await (await import('node:fs/promises')).readFile(new URL('../src/brain/pull-check.js', import.meta.url), 'utf8');
  ok(!/fillOpenedHeads/.test(check), '★ and no later check writes that commit down as the one that was seen');
  await world(); await gh({ 15: open() }); await press();
  await gh({ 15: { state: 'merged', mergedAt: new Date().toISOString() } });
  ok((await page()).needs.length === 0 && (await home(true)).amber.length === 0 && (await home(false)).amber.length === 0 && !(await G.glance(Date.now() + 1)).needs.some((x) => /^tasks:/.test(x.key)), '★ merged: gone everywhere');
}

section('§3 Not now: one key on every page');
{
  await world(); await gh({ 15: open() });
  P.__setPutAway({ items: [], oks: [] });
  const tr = await OV.tasksPayload('work', 'curator');
  const t = tr.tasks[0];
  const onPage = !RULE.mergeItem ? { key: 'prj:work/curator:task:T-014:merge', word: t.id } : RULE.mergeItem('work', 'curator', { id: t.id, title: t.title, clash: false, closed: false, check: RULE.checkStateOf(t) });
  const src = await (await import('node:fs/promises')).readFile(new URL('../src/public/next/views/memory.js', import.meta.url), 'utf8');
  ok(/n\.kind === 'merge'\) \{[\s\S]{0,400}SNOOZE_RULE\.mergeItem\(/.test(src), 'the project page keys a merge with mergeItem (its real press: e2e-messages)');
  const pro = await home(true, putOff([onPage]));
  ok(pro.amber.length === 0 && pro.put.length === 1 && pro.badge === 0, '★ put off on the project page: put off on Home in Pro, with the same words', [pro.amber.map((r) => r.putItem), onPage]);
  const simple = await home(false, putOff([onPage]));
  ok(simple.amber.length === 0 && simple.put.length === 1 && simple.badge === 0, '★ and in Simple', simple.amber);

  await world({ second: true }); await gh({ 15: open(), 16: open() });
  let s = await home(false);
  ok(s.amber.length === 1 && s.amber[0].parts?.length === 2 && s.badge === 1, 'control: one row for two waiting tasks in Simple', s.amber);
  const parts = s.amber[0].parts || [onPage, onPage];
  s = await home(false, putOff([parts[0]]));
  ok(s.amber.length === 1 && !s.amber[0]?.calm && s.badge === 1 && dots(s) === 1, '★ one of the two put off: still amber', s.amber);
  await press('T-014');
  s = await home(false);
  ok(!s.amber[0]?.calm && s.badge === 1 && dots(s) === 1, '★ one of the two opened: still amber', s.amber);
  s = await home(false, putOff([((await home(false)).amber[0]?.parts || parts)[1]]));
  ok(s.amber.length === 1 && s.amber[0]?.calm === true && s.badge === 0 && dots(s) === 0, '★ one opened, one put off: calm', s.amber);
  s = await home(false, putOff((await home(false)).amber[0]?.parts || parts));
  ok(s.amber.length === 0 && s.put.length === 1 && s.badge === 0, '★ both put off: the row is put off', [s.amber, s.put]);
  ok(HM.overKeys(await home(false, []), putOff((await home(false)).amber[0]?.parts || parts), true, await home(true, [])).length === 0, 'and no reading forgets either of them');
}

section('§4 the code folder exists twice');
{
  const { folderGone } = await import('../src/brain/copy-folders.js').catch(() => ({ folderGone: null }));
  const M = await import('../src/public/next/views/projects/model.js');
  const R = await import('../src/brain/setup-readings.js');
  const w = await world();
  const data = { ok: true, domain: 'work', project: 'curator', repo: { path: w.repo, display: '~/Projects/curator', exists: true }, otherCopies: [{ path: w.copy, display: '~/old/curator' }], tools: [], toFix: [] };
  const rows = M.keptReadingNeeds(data, new Date().toISOString()).rows.filter((r) => /^copy:/.test(r.needId || ''));
  ok(rows.length === 1 && rows[0].title === 'The code folder of project curator exists twice.', '★ the new words', rows);
  ok(rows[0] && rows[0].folders && rows[0].folders.copy.path === w.copy && rows[0].folders.repo.path === w.repo, 'the row knows both folders', rows[0]);
  const needs = NS.createNeedsSummary({ listProjects: async () => [{ domain: 'work', project: 'curator' }], compute: async () => rows.map((r) => ({ ...r })) });
  await needs.refresh('work', 'curator');
  await R.keepSetupReading('work', 'curator', data);
  const count = () => needs.peek().projects[0].needs.length;
  ok(count() === 1 && (await R.lastSetupReading('work', 'curator')).reading.otherCopies.length === 1, 'control: both folders there, the row stays');
  renameSync(w.copy, w.copy + '-away');
  ok(count() === 0, '★ the second folder is deleted while the app runs: the row is gone at the next read, no check, no git');
  ok((await R.lastSetupReading('work', 'curator')).reading.otherCopies.length === 0, '★ and after a restart (the kept reading says no copy)');
  renameSync(w.copy + '-away', w.copy);
  ok(count() === 1, 'it is back when the folder is');
  renameSync(w.repo, w.repo + '-away');
  ok(count() === 0 && (await R.lastSetupReading('work', 'curator')).reading.otherCopies.length === 0, 'the first folder gone: nothing is twice');
  renameSync(w.repo + '-away', w.repo);
  ok(folderGone && folderGone('/Volumes/curator-test-not-mounted-' + process.pid + '/code') === false, '★ a disk that is not mounted keeps the row');
  const away = ['/run/media/ana/curator-test-' + process.pid + '/code', '/net/curator-test-' + process.pid + '/code', '\\\\curator-test-' + process.pid + '\\share\\code'];
  ok(folderGone && away.every((p) => folderGone(p) === false), '★ nor a disk under /run/media, a server under /net, a Windows share that does not answer', away.map((p) => folderGone && folderGone(p)));
  ok(folderGone && folderGone(path.join(w.home, 'nothing')) === true, 'a folder that is not there on a mounted disk is gone');
  const old = NS.createNeedsSummary({ listProjects: async () => [{ domain: 'work', project: 'curator' }], compute: async () => [{ needId: 'copy:0', title: 'Another copy of curator is on this computer.' }] });
  await old.refresh('work', 'curator');
  ok(old.peek().projects[0].needs.length === 0, 'a row nobody can check is not kept');
  const hm = HM.homeNeeds({ now: Date.now(), split: true, projects: [HM.mergeNeedsSummary({ domain: 'work', project: 'curator', needs: null }, { domain: 'work', slug: 'curator', needs: rows, checkedAt: new Date().toISOString(), inUse: true })] });
  ok(hm.length === 1 && hm[0].title === 'The code folder of project curator exists twice' && hm[0].copy && hm[0].copy.folders.join() === '~/Projects/curator,~/old/curator', "Home's own row names both folders", hm);
}

section('§5 Not now is a real button');
{
  P.__setPutAway({ items: [], oks: [] });
  const h = P.notNow({ key: 'tasks:work/curator:T-014' });
  ok(/data-kit-btn="secondary"/.test(h) && />\s*Not now\s*</.test(h) && /class="kit-put-back">back in 3 days</.test(h), '★ a secondary button, the clock, "back in 3 days" beside it', h);
  ok(/kit-put-back">back tomorrow</.test(P.notNow({ key: 'asks:work/curator:T-014' })), 'the serious ones: back tomorrow');
  ok(/aria-label="Not now · back in 3 days"/.test(P.notNow({ key: 'tasks:work/curator:T-014' }, '', { bare: true })), 'the bare clock says the same as before');
}

section('§6 one reading: All projects, and one key for "exists twice"');
{
  const { allProjects } = await import('../src/brain/all-projects.js');
  const A = await import('../src/public/next/views/projects/all/model.js');
  await world(); await gh({ 15: open() });
  const lineOf = (m) => m.plans[0].lines.find((l) => l.id === 'T-014');
  let m = A.pageModel(await allProjects(), null, {});
  ok(m.needs.n === 1 && lineOf(m).tok === 'need', 'control: All projects says it waits for you', m.needs);
  const item = (await allProjects()).plans[0].tasks[0].item;
  m = A.pageModel(await allProjects(), null, { putOff: (it) => !!item && it.key === item.key });
  ok(m.needs.n === 0 && lineOf(m).calm === true && lineOf(m).mark.kind !== 'needs-you' && lineOf(m).say === 'Waits for your merge.' && lineOf(m).act, '★ put off: calm in All projects, the way to GitHub stays', lineOf(m));
  await press();
  m = A.pageModel(await allProjects(), null, {});
  ok(m.needs.n === 0 && /^Opened .*, waiting for your merge\.$/.test(lineOf(m).say) && lineOf(m).mark.word !== 'Needs you', '★ opened: calm in All projects', lineOf(m));

  const need = { needId: 'copy:0', title: 'The code folder of project curator exists twice.', folders: { repo: { path: '/a', show: '~/a' }, copy: { path: '/b', show: '~/b' } } };
  const rows = HM.homeNeeds({ now: Date.now(), projects: [HM.mergeNeedsSummary({ domain: 'work', project: 'curator', needs: null }, { domain: 'work', slug: 'curator', needs: [need], checkedAt: new Date().toISOString(), inUse: true })] });
  const key = RULE.copyItem ? RULE.copyItem('work', 'curator') : { key: 'prj:copy', word: '' };
  const lv = HM.homeLevels(rows, null, { rule: RULE, items: putOff([key]), now: Date.now() });
  ok(lv.put.length === 1 && lv.amber.length === 0, '★ "exists twice" put off under the project page\'s key is put off on Home', lv.amber.map((r) => r.putItem));
  const src = await (await import('node:fs/promises')).readFile(new URL('../src/public/next/views/memory.js', import.meta.url), 'utf8');
  ok(/SNOOZE_RULE\.copyItem\(state\.activeDomain/.test(src), 'the project page uses that key (its real press: e2e-messages)');
}

done('test-messages');
