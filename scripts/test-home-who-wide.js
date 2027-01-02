#!/usr/bin/env node
/**
 * test-home-who-wide.js — OFFLINE (v4.27.0): Pro's Home "Who is working where" with one computer and the cloud.
 *
 *   §1 where "In the cloud" stands: on the right while nobody else stands there, else under this computer as before
 *   §2 a task in the cloud stands once; the agent's card keeps its project, its last save, its door and its turn
 *   §3 what stands on a card belongs together: the task's own project, with that project's own last save
 *   §4 the line from The Curator to the cloud without a backup, and the way a sign takes on it
 *   §5 the sentence over "+2 more, used earlier" is true
 *   §6 GET /api/presence: `taskOn` only when the task is of another project than the one the row names
 */
import http from 'node:http';
import { mkdirSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { makeWorld, counter, mod } from './test-helpers/orchestration-world.mjs';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s);} export function openReader(){} export function currentMountToken(){return 1;}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
const { ok, section, done } = counter();
const P = '../src/public/next/views/home/pictures/';
const WM = await import(P + 'who-model.js');
const WH = await import(P + 'who.js');
const WF = await import(P + 'who-flow.js');
const HM = await import('../src/public/next/views/home/model.js');

const NOW = new Date(2027, 0, 1, 12, 0, 0).getTime();
const ago = (min) => new Date(NOW - min * 60e3).toISOString();
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const count = (h, re) => (String(h).match(re) || []).length;
const task = (id, title, project = 'shop-site', state = 'in-progress') => ({ id, title, state, project, as: 'build' });
const chip = (id, label, o = {}) => ({ id, label, kind: 'harness', state: 'used', lastUsedAt: ago(12), lastSavedAt: ago(14), project: { domain: 'work', project: 'shop-site' }, agent: id + '/m1', role: null, task: null, ...o });
const worker = (id, t, title, o = {}) => ({ id, harness: 'claude-code', harnessLabel: 'Claude Code', where: 'cloud', place: 'cloud', domain: 'work', project: 'shop-site', task: t, taskTitle: title, state: 'started', pass: true, sent: ago(3), started: ago(2), taken: ago(2), heard: ago(2), at: ago(2), movement: 'once', out: true, lead: { scope: 'claude-code', machine: 'm1', here: true }, ...o });
const CC = chip('claude-code', 'Claude Code (terminal)', { state: 'in-use-now', inUseNow: true, lastUsedAt: ago(1), role: 'orchestrator', task: task('T-003', 'Basket') });
const AG = chip('antigravity', 'Antigravity', { task: task('T-004', 'Price list') });
const CLOUD = [worker('w3', 'T-003', 'Basket'), worker('w4', 'T-004', 'Price list', { harness: 'antigravity', harnessLabel: 'Antigravity' })];
const PC = { key: 'pc-a', name: 'Travel MacBook', backupAt: ago(30), sentAt: ago(30), saves: [{ harnessId: 'codex', label: 'Codex', at: ago(50), domain: 'work', project: 'shop-site', agent: 'codex/m2', task: null }] };
const BEN = { person: 200, name: 'Ben Ito', asOf: ago(14), confirmation: 'confirmed', saves: [{ harnessId: 'codex', label: 'Codex', at: ago(20), domain: 'work', project: 'shop-site', computer: 'ThinkPad', task: null }] };
const TEAMS = [{ domain: 'work', project: 'shop-site', brain: { id: 'b1', label: 'Shop' }, repo: 'a/b', checkedAt: ago(2) }];
const world = (o = {}) => ({ ok: true, now: ago(0), thisComputer: { name: 'Studio Mac' }, here: [CC, AG], hereIdle: [], others: [], people: [], events: [], lane: { on: false, backupConnected: false }, workers: { items: CLOUD }, ...o });
const draw = (o) => { const m = WM.whoModel(world(o), { now: NOW }); return { m, h: WH.whoHtml(m, {}) }; };
const withBackup = { lane: { on: false, backupConnected: true } };
/** In which column the cloud stands. */
const side = (h) => { const left = h.slice(h.indexOf('class="hw-left"'), h.includes('class="hw-routes"') ? h.indexOf('class="hw-routes"') : h.indexOf('class="hw-foot"')); return !/hw-cloud/.test(h) ? 'none' : /hw-cloud/.test(left) ? 'left' : 'right'; };
const mapClass = (h) => /class="(hm-pc-map hw-map[^"]*)"/.exec(h)[1];

section('§1 where the cloud stands');
{
  const cases = [
    ['one computer, no backup', {}, 'right', 'is-cloud-right is-pair'],
    ['one computer, a backup', withBackup, 'right', 'is-cloud-right'],
    ['another computer', { ...withBackup, others: [PC] }, 'left', ''],
    ['three others', { ...withBackup, others: [PC, { ...PC, key: 'b', name: 'B' }, { ...PC, key: 'c', name: 'C' }] }, 'left', ''],
    ['a colleague', { people: [BEN], teams: TEAMS }, 'left', ''],
    ['a colleague and a backup', { ...withBackup, people: [BEN], teams: TEAMS }, 'left', ''],
    ['no cloud', { workers: { items: [] } }, 'none', 'is-alone'],
    ['only what the phone saved', { ...withBackup, workers: { items: [] }, others: [{ ...PC, key: 'cloud', name: 'Claude & ChatGPT', cloud: true }] }, 'right', 'is-cloud-right'],
  ];
  for (const [name, o, want, cls] of cases) {
    const { h } = draw(o); const c = mapClass(h);
    ok(side(h) === want && ['is-cloud-right', 'is-pair', 'is-alone'].filter((x) => c.includes(x)).join(' ') === cls && count(h, /data-hw="pc:cloud"/g) === (want === 'none' ? 0 : 1), `${name}: ${want}`, [side(h), c]);
  }
}

section('§2 a task in the cloud stands once');
{
  const { m, h } = draw({});
  ok(['T-003', 'T-004'].every((id) => count(h, new RegExp('data-task="' + id + '"', 'g')) === 1), 'each task is drawn once, in the cloud box', words(h));
  ok(!/hm-pc-task-w">in the cloud/.test(h), 'and "in the cloud" is not said again on a card', words(h));
  ok(m.chips.every((c) => c.task && c.task.word === 'in the cloud' && c.taskInBox) && /^Two agents are working/.test(HM.aliveSentence(m) || ''), 'the model keeps it: the sentence and whose turn count as before', HM.aliveSentence(m));
  const cards = h.match(/<li class="hm-pc-agent[^"]*" data-hw="a:[\s\S]*?<\/li>/g);
  ok(cards.length === 2 && /data-hm-project="shop-site" data-hm-task="T-003"/.test(cards[0]) && /data-hm-task="T-004"/.test(cards[1]), 'the press on a card still opens its task');
  ok(words(cards[0]).includes('shop-site · last save 14 min ago') && /in use now/.test(words(cards[0])), 'in use now: project, last save, state', words(cards[0]));
  ok(words(cards[1]).includes('shop-site') && /used 12 min ago/.test(words(cards[1])) && !/last save/.test(words(cards[1])), 'used earlier: one time, not two', words(cards[1]));

  const asks = draw({ workers: { items: [worker('w3', 'T-003', 'Basket', { asks: true }), CLOUD[1]] } });
  ok(count(words(asks.h), /waits for your answer/g) === 1 && asks.m.chips[0].task.untaken === true, 'a question stands once, in the cloud box', words(asks.h));
  const old = draw({ workers: { items: [worker('w3', 'T-003', 'Basket', { state: 'sent', sent: ago(200), started: ago(200), heard: ago(200), at: ago(200), taken: null })] } });
  ok(/no news for 3 hr/.test(words(old.h)) && count(old.h, /data-task="T-003"/g) === 1 && count(old.h, /data-task="T-004"/g) === 1, 'one nobody took: its state stands in the box; the other agent keeps its own task', words(old.h));

  const six = [...[1, 2, 3, 4, 5].map((i) => worker('x' + i, 'T-01' + i, 'Other ' + i, { started: ago(1), heard: ago(1), at: ago(1) })), worker('w3', 'T-003', 'Basket', { started: ago(40), heard: ago(40), at: ago(40), sent: ago(41), taken: ago(40) })];
  const more = draw({ workers: { items: six } });
  ok(/\+1 more/.test(words(more.h)) && count(more.h, /data-task="T-003"/g) === 1 && /T-003 ?Basket/.test(words(more.h)) && /in the cloud/.test(words(more.h)), 'behind "+1 more" a task keeps its line on the card', words(more.h));
  const same = draw({ workers: { items: [{ ...six[0], task: 'T-003', project: 'other' }, ...six.slice(1)] } });
  ok(!same.m.chips[0].taskInBox && /T-003 ?Basket/.test(words(same.h)), 'a T-003 of another project in the box does not stand for it', words(same.h));
  const ended = draw({ workers: { items: [worker('w3', 'T-003', 'Basket', { state: 'finished', ended: { at: ago(1) } })] } });
  ok(ended.m.chips.every((c) => !c.taskInBox), 'finished there: the task stands on its card again');
  const twin = draw({ workers: { items: [worker('w3', 'T-003', 'Basket', { project: 'other' })] } });
  ok(!twin.m.chips[0].taskInBox && /data-task-state/.test(twin.h), 'T-003 of another project in the box hides nothing');

  const there = (o) => draw({ ...withBackup, here: [], others: [{ ...PC, saves: [{ ...PC.saves[0], task: task('T-003', 'Basket'), ...o }] }] });
  const t1 = there({});
  ok(count(t1.h, /data-task="T-003"/g) === 1 && /Codex ?shop-site ?last save 50 min ago/.test(words(t1.h)), 'on another computer too: project and last save, the task once', words(t1.h));
  const t2 = there({ at: ago(30) });
  ok(count(words(t2.h), /30 min ago/g) === 1, 'never the time the head already says', words(t2.h));
}

section('§3 what stands on a card belongs together');
{
  const np = { ...CC, project: { domain: 'work', project: 'no-plan' }, lastSavedAt: ago(5), taskOn: { domain: 'shop', project: 'shop-site', lastSavedAt: ago(14) } };
  const away = draw({ here: [np] });
  ok(/shop-site · last save 14 min ago/.test(words(away.h)) && !/no-plan/.test(away.h), 'in the cloud: the task’s project with that project’s last save', words(away.h));
  ok(/data-hm-domain="shop" data-hm-project="shop-site" data-hm-task="T-003"/.test(away.h), 'and the press opens that task in its own project, not in no-plan');
  const here = draw({ here: [np], workers: { items: [] } });
  ok(/shop-site ?in use now ?T-003 ?Basket/.test(words(here.h)) && !/no-plan/.test(here.h), 'on this computer the same', words(here.h));
  const never = draw({ here: [{ ...np, taskOn: { domain: 'shop', project: 'shop-site' } }] });
  ok(!/last save/.test(words(never.h)), 'never saved there: no time is said, least of all of the other project', words(never.h));
  const noTask = draw({ here: [{ ...np, task: null }], workers: { items: [] } });
  ok(/no-plan · last save 5 min ago/.test(words(noTask.h)), 'without a task: the project it used last, as before', words(noTask.h));
  const other = draw({ ...withBackup, here: [], workers: { items: [] }, others: [{ ...PC, saves: [{ ...PC.saves[0], project: 'no-plan', task: task('T-003', 'Basket'), taskOn: { domain: 'shop', project: 'shop-site', lastSavedAt: ago(70) } }] }] });
  ok(/Codex ?shop-site/.test(words(other.h)) && !/no-plan/.test(other.h) && /data-hm-domain="shop" data-hm-project="shop-site"/.test(other.h), 'on another computer the same', words(other.h));
}

section('§4 the new line and the way of a sign');
{
  const ids = (o) => WM.whoLines(WM.whoModel(world(o), { now: NOW }), {}).map((l) => l.id + ':' + l.from + '>' + l.to);
  ok(ids({}).includes('pc:cloud:cur>pc:cloud') && !ids({}).some((x) => /backup/.test(x)), 'no backup: The Curator to the cloud', ids({}));
  ok(ids(withBackup).includes('pc:cloud:backup>pc:cloud') && !ids(withBackup).includes('pc:cloud:cur>pc:cloud'), 'a backup: through it, as before', ids(withBackup));
  ok(!ids({ others: [PC] }).some((x) => /pc:cloud/.test(x)) && !ids({ people: [BEN], teams: TEAMS }).some((x) => /pc:cloud/.test(x)), 'under this computer without a backup: no line, as before');
  const plan = (o, w) => { const m = WM.whoModel(world(o), { now: NOW }); return WF.planWho([{ id: 'worker:w3', is: 'x', kind: 'worker', workerId: 'w3', movement: 'once', fresh: true, lead: { scope: 'claude-code', machine: 'm1', here: true }, label: 'T-003', time: ago(0), ...w }], [], m, {})[0]; };
  const way = (s) => s.steps.map((x) => (x.back ? '<' : '>') + x.line).join(' ');
  ok(way(plan({}, {})) === '>a:claude-code >pc:cloud' && plan({}, {}).glow === 'w:w3', 'taken: agent, The Curator, cloud', way(plan({}, {})));
  ok(way(plan({}, { ended: true })) === '<pc:cloud <a:claude-code', 'back: the same way home', way(plan({}, { ended: true })));
  ok(way(plan({}, { lead: null })) === '>pc:cloud', 'no known leader: only the new line');
  ok(way(plan(withBackup, {})) === '>a:claude-code >out >pc:cloud', 'with a backup: through it, as before');
  ok(plan({ others: [PC] }, {}).steps.length === 0 && plan({}, { fresh: false }).steps.length === 0 && plan({}, { movement: 'per-sign' }).steps.length === 0, 'no line, old news or a mere sign of life: nothing travels');
}

section('§5 the sentence over "+2 more, used earlier"');
{
  const old = (id, label) => chip(id, label, { lastUsedAt: ago(60 * 30), lastSavedAt: ago(20) });
  const a = draw({ here: [old('codex', 'Codex'), old('cursor', 'Cursor')], workers: { items: [] } });
  ok(/No agent harness is in use here now\. ?\+2 more, used earlier/.test(words(a.h)) && !/14 days/.test(a.h), 'two used it earlier: it says "not now"', words(a.h));
  const b = draw({ here: [], workers: { items: [] } });
  ok(/No agent harness has used The Curator here in the last 14 days\./.test(words(b.h)) && !/more/.test(words(b.h)), 'nobody did: the sentence of always', words(b.h));
}

section('§6 GET /api/presence');
{
  const W = await makeWorld('who-wide');
  const HOME = path.join(W.TMP, 'home'); mkdirSync(HOME, { recursive: true });
  Object.assign(process.env, { CURATOR_TEST_SETUP_HOME: HOME, CURATOR_TEST_INSTALL_HOME: HOME, CURATOR_TEST_LOG_FALLBACK_DIR: W.USER_DATA, CURATOR_NO_FOLDER_WATCH: '1' });
  globalThis.fetch = async () => { throw new Error('no network'); };
  const C = await import(mod('src/routes/computers.js'));
  const SUP = await import(mod('src/routes/setup.js')); SUP.__setSetupHomeOverride(HOME);
  const D = 'code'; W.makeDomain(D);
  const M = W.WS.machineId(); const cx = `codex/${M}`;
  const save = (project, scope, more = {}) => W.WS.saveWorkingState(D, { project, scope, harness: scope === 'codex' ? 'Codex' : 'Claude Code', headline: project, nowState: 'x', ...more });
  for (const p of ['shop-site', 'no-plan']) await W.WS.createProject(D, p, {});
  await save('shop-site', 'claude-code'); await save('shop-site', 'codex');
  await W.WS.setOrchestration(D, 'shop-site', { on: true, orchestrator: `claude-code/${M}`, excluded: [], expect: 0 });
  await W.WS.saveSpec(D, 'shop-site', { scope: 'claude-code', baseVersion: 0, text: `# Spec: Demo\n\n## Goal\nShip it.\n\n## Tasks\n- [ ] T-001 First | status: in-progress | by: ${cx}\n` });
  await save('shop-site', 'codex', { tasks: [{ id: 'T-001', state: 'in-progress' }] });
  const get = () => { C.invalidatePresence(); return new Promise((res, rej) => { const srv = http.createServer(app).listen(0, '127.0.0.1', () => { const req = http.get({ port: srv.address().port, path: '/api/presence', agent: false }, (r) => { let b = ''; r.on('data', (d) => { b += d; }); r.on('end', () => { srv.close(); res(JSON.parse(b)); }); }); req.on('error', rej); }); }); };
  const express = (await import('express')).default; const app = express(); app.use('/api/presence', C.presenceRouter);
  const row = async () => { const p = await get(); return p.here.find((h) => h.id === 'codex') || p; };
  const same = await row();
  ok(same && same.task && same.task.id === 'T-001' && same.project.project === 'shop-site' && !('taskOn' in same), 'one project: nothing is added to the answer', same);
  await new Promise((r) => setTimeout(r, 1100));
  await save('no-plan', 'codex');
  const two = await row();
  ok(two.project && two.project.project === 'no-plan' && two.task.project === 'shop-site' && two.taskOn && two.taskOn.domain === D && two.taskOn.project === 'shop-site' && Date.parse(two.taskOn.lastSavedAt) < Date.parse(two.lastSavedAt), 'another project: where the task is, and when it was last saved there', two);
}

done('test-home-who-wide');
