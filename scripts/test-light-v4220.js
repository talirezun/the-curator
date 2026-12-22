#!/usr/bin/env node
/**
 * test-light-v4220.js — OFFLINE (v4.22.0, audit B3). What the app no longer does while nobody needs it,
 * and that a longer kept answer never hides a change made outside the app.
 *
 *   §1 the process list (a PowerShell start on Windows), counted through a stand-in runner
 *   §2 a repository's git facts: 10 minutes, and every outside change seen at the next look
 *   §3 the fast lane's two git config questions, kept while git's config file is unchanged
 *   §4 the app's window refuses camera, microphone and location
 *
 * UNPROVEN here: a real Windows computer (the runner is a stand-in), Electron itself.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const TMP = path.join(os.tmpdir(), `cur-light-${process.pid}-${Date.now()}`);
const HOME = path.join(TMP, 'home');
mkdirSync(path.join(TMP, 'userdata'), { recursive: true });
mkdirSync(HOME, { recursive: true });
const realHome = process.env.HOME;
// git-facts reads the person's own git files from the environment a read git gets: a home of its own.
process.env.HOME = HOME; process.env.USERPROFILE = HOME; delete process.env.XDG_CONFIG_HOME; delete process.env.GIT_CONFIG_GLOBAL;
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'userdata');

let pass = 0; let fail = 0;
const ok = (c, name, d) => { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 1200))); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MIN = 60 * 1000;

try {
  // ── §1 the process list ──────────────────────────────────────────────
  console.log('\n§1 Windows: the process list is not read while nothing changed');
  const bs = await import('../src/brain/mcp-bridge-status.js');
  const SERVER = 'C:\\App\\mcp\\server.js';
  const T0 = Date.parse('2026-01-01T10:00:00Z');
  const row = (pid) => `P|${pid}|1|${new Date(T0).toISOString()}|C:\\x\\node.exe|node.exe "${SERVER}"`;
  let starts = 0; let listed = [101, 102]; let broken = false;
  const runner = (file, args, opts, cb) => { starts++; if (broken) return cb(new Error('timed out'), ''); cb(null, listed.map(row).join('\n')); };
  const line = (pid, at = T0 + 1000) => ({ ev: 'session', pid, at, app: 'cursor', client: 'cursor' });
  let sessions = [line(101), line(102)];
  const dead = new Set();
  const ask = (now) => bs.openBridges({ useCache: true, platform: 'win32', execFile: runner, serverPath: SERVER, sessions, now, isAlive: (p) => !dead.has(p) });
  bs.__clearOpenBridgesCache();
  let last;
  for (let i = 0; i < 60; i++) last = await ask(T0 + i * MIN);
  ok(last.checked && last.bridges.length === 2, 'CONTROL: the stand-in listing is read and both bridges are found', last);
  ok(starts === 6, `an hour of one presence poll a minute: ${starts} starts (60 before, one per poll)`, starts);
  const t1 = T0 + 70 * MIN;
  await ask(t1); const before = starts;
  listed = [101, 102, 103]; sessions = [...sessions, line(103)];
  let r = await ask(t1 + 1000);
  ok(starts === before + 1 && r.bridges.some((b) => b.pid === 103), 'a NEW bridge (a new connection line) is read at the next look', [starts - before, r.bridges]);
  dead.add(102);
  r = await ask(t1 + 2000);
  ok(starts === before + 1 && !r.bridges.some((b) => b.pid === 102) && r.bridges.length === 2, 'a bridge that ENDED is gone at the next look, with no start', [starts - before, r.bridges]);
  broken = true; dead.clear(); bs.__clearOpenBridgesCache();
  const s0 = starts;
  for (let i = 0; i < 10; i++) r = await ask(t1 + i * MIN);
  ok(r.checked === false && starts - s0 === 2, `a listing that fails is not retried at every poll (${starts - s0} starts in 10 minutes)`, starts - s0);
  broken = false;
  sessions = [...sessions, line(101, T0 + 5000)];
  r = await ask(t1 + 10 * MIN);
  ok(r.checked === true, 'and a new connection line asks again at once', r);
  bs.__clearOpenBridgesCache();
  const s1 = starts;
  await Promise.all([ask(t1), ask(t1), ask(t1)]);
  ok(starts - s1 === 1, 'three callers at once share one start', starts - s1);
  ok(globalThis.__curatorProcessListings === starts, 'CONTROL: every start is counted for the resource gate', [globalThis.__curatorProcessListings, starts]);

  // ── §2 git facts ─────────────────────────────────────────────────────
  console.log('\n§2 a repository\'s facts: kept 10 minutes, never stale for what changed outside');
  const gf = await import('../src/brain/git-facts.js');
  const L = await import('../src/brain/git-limit.js');
  let clock = T0;
  L.__resetGitLimit({ now: () => clock });
  const g = (cwd, ...a) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' } });
  const remote = path.join(TMP, 'remote.git');
  const repo = path.join(TMP, 'repo');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  execFileSync('git', ['clone', '-q', remote, repo], { stdio: 'ignore' });
  g(repo, 'config', 'user.email', 'a@b'); g(repo, 'config', 'user.name', 'a'); g(repo, 'config', 'commit.gpgsign', 'false');
  writeFileSync(path.join(repo, 'CLAUDE.md'), 'one\n');
  g(repo, 'add', '-A'); g(repo, 'commit', '-qm', 'one'); g(repo, 'push', '-q', 'origin', 'HEAD:main'); g(repo, 'branch', '-q', '-u', 'origin/main');
  mkdirSync(path.join(repo, 'sub'));
  writeFileSync(path.join(repo, 'sub', 'NOTES.md'), 'n\n');
  writeFileSync(path.join(repo, 'AGENTS.md'), 'agents\n');
  let calls = 0;
  gf.__setGitRunnerForTest((file, args, opts) => new Promise((resolve) => {
    calls++;
    try { resolve({ code: 0, stdout: execFileSync(file, args, { ...opts, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) }); } catch (e) { resolve({ code: e.status || 1, stdout: String(e.stdout || '') }); }
  }));
  const names = ['CLAUDE.md', 'AGENTS.md', 'sub/NOTES.md'];
  const read = () => gf.repoFileFacts(repo, names);
  const st = async (n) => (await read()).files[n].status;
  await read();
  const cold = calls;
  for (let i = 1; i <= 9; i++) { clock = T0 + i * MIN; await read(); }
  ok(cold > 0 && calls === cold, `nine minutes of one look a minute: no new git process (${cold} for the first reading)`, [cold, calls]);
  clock = T0 + 10 * MIN + 1000; await read();
  ok(calls > cold && calls - cold <= 2, `after 10 minutes one reading again, status only (${calls - cold} processes)`, calls - cold);

  // Each change is made by "somebody else", one second after the kept reading, and must show at once.
  const next = () => { clock += 1000; };
  ok(await st('AGENTS.md') === '??', 'CONTROL: an untracked file reads untracked', await st('AGENTS.md'));
  next(); writeFileSync(path.join(HOME, '.gitconfig'), '[core]\n\tautocrlf = false\n');
  mkdirSync(path.join(HOME, '.config', 'git'), { recursive: true });
  writeFileSync(path.join(HOME, '.config', 'git', 'ignore'), 'AGENTS.md\n');
  ok(await st('AGENTS.md') === '', "the person's own ignore file, new: seen", await st('AGENTS.md'));
  next(); writeFileSync(path.join(HOME, '.config', 'git', 'ignore'), '\n');
  ok(await st('AGENTS.md') === '??', '… and edited: seen', await st('AGENTS.md'));
  const mine = path.join(TMP, 'my-ignore');
  writeFileSync(mine, '\n');
  next(); writeFileSync(path.join(HOME, '.gitconfig'), `[core]\n\texcludesFile = ${mine.split(path.sep).join('/')}\n`);
  await read();
  next(); writeFileSync(mine, 'AGENTS.md\n');
  ok(await st('AGENTS.md') === '', 'an ignore file the config names, edited: seen', await st('AGENTS.md'));
  next(); writeFileSync(path.join(HOME, '.gitconfig'), '');
  ok(await st('AGENTS.md') === '??', 'the config itself, edited: seen', await st('AGENTS.md'));
  writeFileSync(path.join(repo, 'sub', '.gitignore'), '# none\n');
  await read();
  ok(await st('sub/NOTES.md') === '??', 'CONTROL: the nested file is untracked', await st('sub/NOTES.md'));
  next(); appendFileSync(path.join(repo, 'sub', '.gitignore'), 'NOTES.md\n');   // in place: no folder changes
  ok(await st('sub/NOTES.md') === '', 'a .gitignore in a sub-folder, edited in place: seen', await st('sub/NOTES.md'));
  next(); writeFileSync(path.join(repo, 'CLAUDE.md'), 'two, longer\n');
  ok(await st('CLAUDE.md') === ' M', 'an edited file: seen', await st('CLAUDE.md'));
  next(); g(repo, 'commit', '-qam', 'two');
  let f = await read();
  ok(f.files['CLAUDE.md'].status === '' && f.files['CLAUDE.md'].unpushed === true, 'a commit in a terminal: clean, not pushed', f.files['CLAUDE.md']);
  next(); g(repo, 'push', '-q', 'origin', 'HEAD:main');
  f = await read();
  ok(f.files['CLAUDE.md'].unpushed === false, 'a push: seen', f.files['CLAUDE.md']);

  // THE CASE THAT WAITS: a file a config pulls in with `include` is not part of the key.
  const inc = path.join(TMP, 'included.cfg');
  writeFileSync(inc, '\n');
  next(); writeFileSync(path.join(HOME, '.gitconfig'), `[include]\n\tpath = ${inc.split(path.sep).join('/')}\n`);
  await read();
  next(); writeFileSync(inc, `[core]\n\texcludesFile = ${mine.split(path.sep).join('/')}\n`);
  const early = await st('AGENTS.md');
  clock += 10 * MIN;
  ok(early === '??' && await st('AGENTS.md') === '', 'an included config file: waits, and is seen within 10 minutes', [early]);
  gf.__setGitRunnerForTest(null);

  // ── §4 the window ────────────────────────────────────────────────────
  console.log('\n§4 the app window: camera, microphone and location refused');
  const wp = await import('../desktop/lib/window-permissions.js');
  const handlers = {};
  wp.refuseDevicePermissions({ setPermissionRequestHandler: (f2) => { handlers.ask = f2; }, setPermissionCheckHandler: (f2) => { handlers.check = f2; } });
  const answer = (p) => { let v; handlers.ask(null, p, (x) => { v = x; }); return [v, handlers.check(null, p)]; };
  ok(['media', 'geolocation'].every((p) => answer(p).every((x) => x === false)), 'media (camera, microphone) and geolocation are refused, asked or checked');
  ok(answer('clipboard-sanitized-write').every((x) => x === true), 'the copy buttons keep the clipboard');
  const main = readFileSync(new URL('../desktop/main.js', import.meta.url), 'utf8');
  ok(/^\s*refuseDevicePermissions\(mainWindow\.webContents\.session\);/m.test(main), 'the main window installs it (read from main.js: Electron does not run here)');

  // ── §3 the fast lane, in the app's real server ───────────────────────
  console.log('\n§3 the fast lane: git\'s two config answers are kept while the config file is unchanged');
  process.env.HOME = realHome;
  delete process.env.CURATOR_TEST_USER_DATA_DIR;
  const I = await import('./test-helpers/idle-server.mjs');
  const base = I.RW.tempBase('light-lane');
  let s = null;
  try {
    const world = await I.buildIdleWorld(base, { pages: 3 });
    I.setLane(world, true);
    s = await I.startMeasured(world, { extraEnv: { CURATOR_LANE_TIMER: '1', CURATOR_TEST_LANE_MS: '1000' } });
    const lane = async () => s.get('/api/sync/lane');
    for (let i = 0; i < 40 && !((await lane()) || {}).lastSent; i++) await wait(500);
    await wait(2500);
    const a = await s.sample();
    await wait(5000);
    const d = I.delta(a, await s.sample());
    const n = (k) => (d.children.find(([x]) => x === k) || [k, 0])[1];
    ok(n('git ls-remote') >= 3, `CONTROL: the lane ticked (${n('git ls-remote')} times in 5 s)`, d.children);
    ok(n('git config') === 0, `and asked no git config question (${n('git config')}; two a tick before)`, d.where);
    const gitDir = path.join(base, 'knowledge-git');
    execFileSync('git', ['--git-dir', gitDir, 'config', 'curator.workTree', path.join(base, 'somewhere-else')]);
    let j = null;
    for (let i = 0; i < 12; i++) { await wait(500); j = await lane(); if (j && j.detail && j.detail.reason === 'lane-folder-changed') break; }
    ok(j && j.detail && j.detail.reason === 'lane-folder-changed', 'the recorded folder changed outside the app: the lane stops at its next tick', j && j.detail);
    execFileSync('git', ['--git-dir', gitDir, 'config', 'curator.workTree', world.domains]);
    for (let i = 0; i < 12; i++) { await wait(500); j = await lane(); if (j && j.detail && !j.detail.reason) break; }
    ok(j && j.detail && !j.detail.reason, 'and set back: it carries on', j && j.detail);
  } finally {
    if (s) await s.stop();
    I.RW.removeBase(base);
  }
} catch (err) {
  fail++; console.log('  ✗ the suite could not finish: ' + (err && err.stack));
} finally {
  rmSync(TMP, { recursive: true, force: true });
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
