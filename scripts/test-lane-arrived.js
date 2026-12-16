#!/usr/bin/env node
/**
 * v4.20.0 GUARD (F44): "Back up now before you start the agent" is said for a
 * handoff that has NOT arrived, and only for that (src/brain/lane-arrived.js).
 * THE DANGEROUS DIRECTION is a missing handoff being hidden: most cases here
 * check that the need STAYS. Real git, simulated computers (lane-world.mjs).
 *   §1 the comparison of two journals (pure)
 *   §2 arrived: the setup check (Home, the project page, Setup, the widget) and
 *      GET /api/computers say one thing; an unfinished one waits in both
 *   §3 the lane off, stopped, half arrived, changed; two projects; a third computer
 *   §4 Home's kept rows are checked again when the lane brings something
 */
import * as W from './test-helpers/lane-world.mjs';
import { readdirSync } from 'fs';

const { arrivedByLane, journalContinues, __resetLaneArrived } = await import('../src/brain/lane-arrived.js');
const { noteRemoteStatus } = await import('../src/brain/tray-summary.js');
const { projectNeedsFor, __setSetupHomeOverride } = await import('../src/routes/setup.js');
const { readComputers, invalidatePresence } = await import('../src/routes/computers.js');
const { createNeedsSummary } = await import('../src/brain/needs-summary.js');
const { __resetInstallsHereCache } = await import('../src/brain/installs.js');
const { ws, sync } = W;
/** One process plays three computers: what it found installed as one of them is forgotten at each change. */
const be = (c) => { W.activate(c); __resetInstallsHereCache(); };
__setSetupHomeOverride(process.env.HOME);

let passed = 0, failed = 0;
function ok(cond, msg, detail) {
  if (cond) { passed++; return; }
  failed++;
  console.log(`  ✗ ${msg}${detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 700) : ''}`);
}
const section = (t) => console.log(`\n${t}`);

section('§1 one journal continues the other');
const L = (n) => JSON.stringify({ at: `2026-01-0${n}T00:00:00.000Z`, headline: 'n' + n }) + '\n';
ok(journalContinues(L(1), L(1)) === 'same' && journalContinues(L(1), L(1) + L(2)) === 'more', 'the same, and one that goes on');
ok(journalContinues(L(1) + L(2), L(1)) === null, 'GitHub holds a later save: not here');
ok(journalContinues(L(1) + L(3), L(1) + L(2) + L(3)) === null, 'another history: not here');
ok(journalContinues('', L(1)) === null && journalContinues('\n', L(1)) === null, 'an empty journal proves nothing');
ok(journalContinues(L(1).trimEnd().slice(0, -2), L(1)) === null, 'a cut line is not a beginning');

const D = 'curator';
const save = (c, project, i) => W.save(c, D, 'claude-code', c.tag, i, { project });
/** What computer `c` says waits, by project and computer, from both readings, after a check of GitHub. */
async function waits(c, projects = ['one']) {
  be(c); invalidatePresence();
  W.git(['fetch', '-q', 'origin', '+refs/heads/main:refs/remotes/origin/main'], { gitDir: c.gitDir });
  const files = (await sync.incomingStatePaths()).map((x) => [x.domain, 'state', ...x.segs].join('/'));
  noteRemoteStatus({ configured: true, remoteChecked: true, behindFiles: files.length, files, checkedAt: new Date().toISOString() });
  const check = [];
  for (const p of projects) for (const r of await projectNeedsFor(D, p)) if (r.kind === 'sync-incoming') check.push(`${p}:${r.computerName}`);
  const list = (await readComputers()).others.flatMap((o) => o.savesWaiting.map((s) => `${s.project}:${o.name}`));
  return { files, check: check.sort().join(' '), list: list.sort().join(' ') };
}
const says = (w, want, msg) => ok(w.check === want && w.list === want, msg, { want, ...w });
async function reads(c, project) {
  be(c);
  const r = await ws.readWorkingState(D, { scope: 'claude-code', project });
  return (/handoff from \S+ #\d+/.exec((r.current && r.current.text) || '') || [])[0] || null;
}
async function push(c) { be(c); const r = await sync.push(); if (r && r.ok === false) throw new Error(JSON.stringify(r).slice(0, 300)); }

try {
  const remote = W.makeRemote();
  const A = W.makeComputer('a', remote, { id: 'aaaa01' });
  const B = W.makeComputer('b', remote, { id: 'bbbb01' });
  const C = W.makeComputer('c', remote, { id: 'cccc01' });
  be(A); W.seedDomain(A, D);
  for (const p of ['one', 'two']) { const r = await ws.createProject(D, p, {}); if (!r.ok) throw new Error(JSON.stringify(r)); }
  for (const [c, name] of [[A, 'Mac A'], [B, 'Mac B'], [C, 'Mac C']]) { be(c); W.config.setComputerName(name); }
  be(A); await W.connect(A, 'push'); await push(A);
  be(B); await W.connect(B, 'pull'); await sync.sync();
  be(C); await W.connect(C, 'pull'); await sync.sync();
  be(A); await sync.sync(); be(B); await sync.sync();

  section('§2 both lanes on: the handoff came by the lane AND waits in the backup');
  await save(A, 'one', 1); await push(A);
  says(await waits(B), 'one:Mac A', 'no lane on this computer: it waits');
  await W.enable(A); await W.enable(B);
  says(await waits(B), 'one:Mac A', 'the lane on, nothing brought yet: it waits');
  await W.tick(A); await W.tick(B);
  ok(await reads(B, 'one') === 'handoff from a #1', 'the agent on B reads it', await reads(B, 'one'));
  let w = await waits(B);
  ok(w.files.length >= 2, 'GitHub still counts its files', w);
  says(w, '', 'it is here: nobody is asked to back up');
  await save(A, 'one', 2); await W.tick(A); await W.tick(B);
  says(await waits(B), '', 'the lane is ahead of the backup: nothing waits');

  section('§3 what has not arrived is never hidden');
  await W.enable(A); be(A); await W.lane.setFastLaneEnabled(false);    // A's lane stops
  await save(A, 'one', 3); await push(A); await W.tick(B);
  ok(await reads(B, 'one') === 'handoff from a #2', 'B still reads the older one', await reads(B, 'one'));
  says(await waits(B), 'one:Mac A', 'A’s lane stopped and Backup holds a newer handoff: it waits');
  await W.enable(A); await W.tick(A); await W.tick(B);
  says(await waits(B), '', 'A’s lane goes on: it arrived');

  await save(A, 'two', 1); await push(A);
  be(B);
  says(await waits(B, ['one', 'two']), 'two:Mac A', 'two projects: only the one that has not arrived');
  await W.tick(A); await W.tick(B);
  says(await waits(B, ['one', 'two']), '', 'both here');
  be(C); await sync.sync(); await save(C, 'one', 1); await push(C);
  says(await waits(B, ['one', 'two']), 'one:Mac C', 'a third computer without the lane: it waits, the first does not');

  // Half arrived: the lane's copy on B, damaged in each way a copy can be.
  be(B);
  const cache = W.path.join(W.paths.getStateCacheDir(), A.machine, D, 'state', 'one', 'claude-code', A.machine);
  ok(readdirSync(cache).includes('current.md'), 'the copy is where the test looks');
  const cur = W.path.join(cache, 'current.md'); const jr = W.path.join(cache, 'journal.jsonl');
  const curText = W.readFileSync(cur, 'utf8'); const jrText = W.readFileSync(jr, 'utf8');
  const damaged = async (msg, act) => {
    act(); __resetLaneArrived(); W.laneRead.__resetLaneViewForTest();
    const x = await waits(B);
    ok(x.check.includes('one:Mac A') && x.list.includes('one:Mac A'), msg, x);
    W.writeFileSync(cur, curText); W.writeFileSync(jr, jrText); __resetLaneArrived();
  };
  await damaged('the journal came, the handoff did not: it waits', () => W.rmSync(cur));
  await damaged('the journal came, the handoff is the older text: it waits', () => W.writeFileSync(cur, curText.replace(/#3/g, '#2')));
  await damaged('the handoff came, its journal line did not: it waits', () => W.writeFileSync(jr, jrText.trimEnd().split('\n').slice(0, -1).join('\n') + '\n'));
  await damaged('the journal tells another history: it waits', () => W.writeFileSync(jr, jrText.replace('#1', '#9')));
  await damaged('no journal: it waits', () => W.rmSync(jr));
  const idx = W.path.join(W.paths.getStateCacheDir(), '.index.json'); const idxText = W.readFileSync(idx, 'utf8');
  await damaged('an index that cannot be read: it waits', () => W.writeFileSync(idx, '{'));
  W.writeFileSync(idx, idxText); W.laneRead.__resetLaneViewForTest();
  W.writeFileSync(cur, curText.replace(/\n/g, '\r\n')); W.writeFileSync(jr, jrText.replace(/\n/g, '\r\n')); __resetLaneArrived();
  ok(!(await waits(B)).check.includes('Mac A'), 'other line endings change nothing');
  W.writeFileSync(cur, curText); W.writeFileSync(jr, jrText); __resetLaneArrived();
  ok((await arrivedByLane(['wiki/x.md', null, `${D}/wiki/index.md`, `${D}/state/one/foundations/a/b.md`, '../x/state/a/b/c'])).size === 0, 'other paths are never called here');

  be(B); await W.lane.setFastLaneEnabled(false);
  ok((await waits(B)).check === 'one:Mac A one:Mac C', 'B turns the lane off: its copies are gone, the handoffs wait again', await waits(B));

  const keys = [];
  for (const p of ['one', 'two']) for (const r of await projectNeedsFor(D, p)) if (r.kind === 'sync-incoming' && r.computerName === 'Mac A') keys.push(r.computer);
  ok(keys.length === 2 && keys[0] === keys[1] && keys[0] === 'install:aaaa01', 'F45: one computer has one key in both projects', keys);

  section('§4 Home’s kept rows');
  let here = false; let checks = 0;
  const sum = createNeedsSummary({ listProjects: async () => [{ domain: D, project: 'one' }, { domain: D, project: 'two' }],
    compute: async (d, p) => { checks++; return p === 'one' && !here ? [{ kind: 'sync-incoming' }] : []; } });
  sum.read(); await sum.whenIdle();
  ok(sum.entryOf(D, 'one').needs.length === 1 && checks === 2, 'kept: one waits');
  here = true; await sum.noteLane();
  ok(sum.entryOf(D, 'one').needs.length === 0 && checks === 3, 'the lane brought it: only that project is checked again, at once', { checks });
  await sum.noteLane(); sum.read(); await sum.whenIdle();
  ok(checks === 3, 'nothing waits: an arrival costs no check', { checks });
  here = false; await sum.noteLane({ lost: true }); sum.read(); await sum.whenIdle();
  ok(sum.entryOf(D, 'one').needs.length === 1, 'the lane’s copies are gone: every project is checked at the next read');
} finally { W.cleanup(); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
