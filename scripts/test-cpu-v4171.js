#!/usr/bin/env node
/**
 * test-cpu-v4171.js — OFFLINE. v4.17.1 package CPU (owner rule R2: The Curator
 * must never overload the computer), against REAL git in temporary folders.
 *
 *   §1 the git limiter (git-limit.js): never more than the limit at once,
 *      first in first out, the slow-machine brake (a local read > 1 s; never a
 *      network command), the content-free counter by call site, memo()'s
 *      single flight / lifetime / fingerprint / write epoch / slow serving.
 *   §2 one Sync status reading (sync.js): the de-duplicated reading costs ≤ 9
 *      children (was 14+), its counts agree with getPendingChanges(), a kept
 *      reading costs 0, concurrent callers share one, and a change is seen
 *      within ONE poll — a commit and a fetch at once (fingerprint), a write
 *      the app makes at once (epoch), a file written behind its back within
 *      the 15 s lifetime (fake clock; the 20 s poll is longer), and a caller
 *      that changes its copy never changes the kept one.
 *   §3 git facts per repository (git-facts.js, setup-check.js): one reading
 *      for every file (≤ 6 children cold, 0 warm), every change seen at once,
 *      and the kept answer EQUAL to the old per-command one (a dumb cross-
 *      check over six repository states).
 *   §3b gitFacts' one reading equals the old per-command gitFacts (eight states).
 *   §4 under a slow git (every child 1.1 s): never more than the limit at
 *      once, the brake trips, and a kept answer is served at once.
 *   §5 the needs run: reads the Sync status once per run and hands it to every
 *      project; the first run waits out the page-load burst.
 *   §6 the polls: the overview poll's timing and its skip rule; the checklist
 *      poll ends after 10 minutes with Check again, which starts it again.
 *   §7 F1: a suite run by the runner never writes the real app log.
 *   §8 F4: only this app's own old settings backups are removed.
 *   §9 E10: GET /api/diagnostics/spawns is content-free.
 */
import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 800) : '')); }
}
const section = (t) => console.log('\n' + t);
const cleanup = [];
async function tmp(prefix) { const d = fs.realpathSync(await mkdtemp(path.join(tmpdir(), prefix))); cleanup.push(d); return d; }
const REAL_SET_TIMEOUT = globalThis.setTimeout;
const delay = (ms) => new Promise((r) => REAL_SET_TIMEOUT(r, ms));

// Isolation before any app module is imported.
const UD = await tmp('cpu-ud-');
const FAKE_HOME = await tmp('cpu-home-');
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.CURATOR_TEST_LOG_DIR = path.join(UD, 'logs');
process.env.CURATOR_TEST_INSTALL_HOME = FAKE_HOME;
process.env.CURATOR_TEST_INSTALL_PLATFORM = 'darwin';
process.env.CURATOR_NO_OPEN = '1';

const L = await import('../src/brain/git-limit.js');
const sync = await import('../src/brain/sync.js');
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
const GF = await import('../src/brain/git-facts.js');
const SC = await import('../src/brain/setup-check.js');
const NS = await import('../src/brain/needs-summary.js');
const M = await import('../src/public/next/views/setup/model.js');

const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
const sh = (cwd, args) => execSync(['git', ...args].map((a) => JSON.stringify(a)).join(' '), { cwd, stdio: 'pipe', env: GIT_ENV }).toString('utf8');
const shg = (gitDir, wt, args) => sh(wt, [`--git-dir=${gitDir}`, `--work-tree=${wt}`, ...args]);
const spawned = () => L.spawnStats().total;

try {
  // ═══════════════════════════════════════════════════════════════════════
  section('§1 the git limiter');
  // ═══════════════════════════════════════════════════════════════════════
  {
    L.__resetGitLimit({ limit: 3 });
    let live = 0, maxLive = 0;
    const order = [];
    const job = (i, ms) => () => new Promise((r) => { live++; maxLive = Math.max(maxLive, live); order.push(i); setTimeout(() => { live--; r(i); }, ms); });
    const out = await Promise.all(Array.from({ length: 10 }, (_, i) => L.runLimited(job(i, 15), { site: 'test:x', sub: 'status' })));
    ok(maxLive === 3, 'ten children asked at once: never more than 3 run together', maxLive);
    ok(out.join(',') === '0,1,2,3,4,5,6,7,8,9' && order.join(',') === '0,1,2,3,4,5,6,7,8,9', 'first in, first out; every one answers', order);
    ok(L.spawnStats().maxActive === 3 && L.spawnStats().active === 0 && L.spawnStats().queued === 0, 'the counter saw 3 at most and nothing left running', L.spawnStats());
    // A rejected child frees its slot.
    L.__resetGitLimit({ limit: 1 });
    const r1 = await L.runLimited(() => Promise.reject(new Error('boom')), { site: 's', sub: 'status' }).catch((e) => e.message);
    const r2 = await L.runLimited(() => Promise.resolve('next'), { site: 's', sub: 'status' });
    ok(r1 === 'boom' && r2 === 'next', 'a child that fails frees its slot (no wedge)');
    // A synchronous throw in start() also frees it.
    const r3 = await L.runLimited(() => { throw new Error('sync'); }, { site: 's', sub: 'status' }).catch((e) => e.message);
    const r4 = await L.runLimited(() => 'after', { site: 's', sub: 'status' });
    ok(r3 === 'sync' && r4 === 'after', 'a start that throws frees its slot');

    // The brake, with a fake clock.
    let now = 1_000_000;
    L.__resetGitLimit({ limit: 3, now: () => now });
    await L.runLimited(() => { now += 400; return 'fast'; }, { site: 's', sub: 'rev-parse' });
    ok(!L.isSlow() && L.ttlFactor() === 1, 'a 400 ms read: not slow');
    await L.runLimited(() => { now += 2500; return 'net'; }, { site: 's', sub: 'fetch' });
    ok(!L.isSlow(), 'a 2.5 s FETCH never trips the brake (the network is slow by nature)');
    await L.runLimited(() => { now += 1001; return 'slow'; }, { site: 's', sub: 'status' });
    ok(L.isSlow() && L.ttlFactor() === L.SLOW_TTL_FACTOR && L.spawnStats().lastSlowMs === 1001, 'a 1001 ms local read trips it: lifetimes × 4');
    now += L.SLOW_HOLD_MS + 1;
    ok(!L.isSlow(), 'a minute later, with no slow read since, the brake is off');

    // callSite and subcommandOf.
    const stack = 'Error\n    at callSite (file:///x/src/brain/git-limit.js:1:1)\n    at git (file:///x/src/brain/sync.js:2:2)\n    at gitRead (file:///x/src/brain/sync.js:3:3)\n    at async countNotOnGitHub (file:///x/src/brain/sync.js:4:4)';
    ok(L.callSite(stack) === 'sync.js:countNotOnGitHub', 'the call site skips the chokepoints: sync.js:countNotOnGitHub', L.callSite(stack));
    ok(L.subcommandOf(['-c', 'core.x=1', '--no-optional-locks', '--git-dir=/a', 'status', '-z']) === 'status', 'the subcommand after -c values and options');
    const stats = JSON.stringify(L.spawnStats());
    ok(!/\/x\/|\/Users\/|\\\\/.test(stats) && L.spawnStats().bySite.every((r) => Object.keys(r).join() === 'site,n'), 'the counter is content-free: a site and a number, no path', stats);

    // memo()
    L.__resetGitLimit({ now: () => now });
    let calls = 0;
    const m = L.memo({ ttlMs: 1000, compute: async (k) => { calls++; await delay(5); return { k, n: calls }; } });
    const [a, b] = await Promise.all([m.get('k', 'fp1'), m.get('k', 'fp1')]);
    ok(calls === 1 && a === b, 'single flight: two callers at once share ONE computation');
    await m.get('k', 'fp1');
    ok(calls === 1, 'within its lifetime, same fingerprint: kept (no computation)');
    await m.get('k', 'fp2');
    ok(calls === 2, 'a different fingerprint is a miss at once');
    L.noteWrite();
    await m.get('k', 'fp2');
    ok(calls === 3, 'a write (the epoch) is a miss at once');
    now += 1001;
    await m.get('k', 'fp2');
    ok(calls === 4, 'past its lifetime: computed again');
    // Slow: a kept answer merely past its lifetime is served at once, refreshed once behind.
    L.__markSlowForTest(1500);
    now += 1000 * L.SLOW_TTL_FACTOR + 1;
    const before = calls;
    const v = await m.get('k', 'fp2');
    ok(v.n === 4, 'while slow, a kept answer only past its lifetime (same fingerprint, no write since) is served at once');
    await delay(20);
    ok(calls === before + 1, '…and refreshed ONCE in the background');
    // v4.17.1 review M4: never across a write or a changed fingerprint, slow or not.
    L.__markSlowForTest(1500);
    L.noteWrite();
    const afterWrite = await m.get('k', 'fp2');
    ok(L.isSlow() && afterWrite.n === calls && afterWrite.n === before + 2, 'M4: while slow, after the app\'s own write the reading taken BEFORE it is never served (the caller waits for a new one)', [afterWrite.n, calls]);
    const otherFp = await m.get('k', 'fp3');
    ok(otherFp.n === calls && otherFp.n === before + 3, 'M4: while slow, a changed fingerprint waits for a new reading too', [otherFp.n, calls]);
    // m1: a reading in flight that began before a write is not handed to a caller asking after it.
    L.__markSlowForTest(1500);
    let gate = null;
    const slowM = L.memo({ ttlMs: 1000, compute: async () => { calls++; const n = calls; await new Promise((r) => { gate = r; }); return { n }; } });
    const early = slowM.get('x', 'f');
    await delay(1);
    const g1 = gate;
    L.noteWrite();
    const late = slowM.get('x', 'f');
    await delay(1);
    g1(); gate();
    const [e1, l1] = await Promise.all([early, late]);
    ok(e1.n !== l1.n && l1.n > e1.n, 'm1: a caller asking after a write never joins the reading already in flight from before it', [e1.n, l1.n]);
    const again2 = await slowM.get('x', 'f');
    ok(again2.n === l1.n, '…and the newer reading is the one kept (the older flight never replaces it)', [again2.n, l1.n]);
    const keepNo = L.memo({ ttlMs: 1000, compute: async () => { calls++; return { error: true }; }, keep: (x) => !x.error });
    const c0 = calls; await keepNo.get(); await keepNo.get();
    ok(calls === c0 + 2, 'an answer keep() refuses (a failure) is never kept');
    // (R2) growTo: an idle reading that finds nothing changed lives longer, up to growTo;
    // a different answer, a new fingerprint or a write still count at once.
    L.__resetGitLimit({ now: () => now });
    let val = 'same'; let gc = 0;
    const g = L.memo({ ttlMs: 1000, growTo: 4000, compute: async () => { gc++; return { v: val }; } });
    await g.get('', 'f');
    ok(g.lifetime('') === 1000, 'growTo: the first reading lives ttlMs');
    now += 1001; await g.get('', 'f');
    ok(gc === 2 && g.lifetime('') === 2000, 'growTo: a refresh that found the same answer doubles the lifetime', g.lifetime(''));
    now += 1500; await g.get('', 'f');
    ok(gc === 2, 'growTo: the longer lifetime is served (no computation at 1.5 s)');
    now += 501; await g.get('', 'f'); now += 2001; await g.get('', 'f'); now += 4001; await g.get('', 'f');
    ok(g.lifetime('') === 4000, 'growTo: never past growTo', g.lifetime(''));
    await g.get('', 'f2');
    ok(gc === 5, 'growTo: a new fingerprint is still a miss at once', gc);
    L.noteWrite(); await g.get('', 'f2');
    ok(gc === 6, 'growTo: a write (the epoch) is still a miss at once', gc);
    val = 'changed'; now += 4001; await g.get('', 'f2');
    ok(g.lifetime('') === 1000, 'growTo: a refresh that found a different answer goes back to ttlMs', g.lifetime(''));
    ok(sync.STATUS_TTL_WATCHED_MS >= 4 * 60 * 1000 && sync.STATUS_TTL_WATCHED_MAX_MS > sync.STATUS_TTL_WATCHED_MS,
      'the watched Sync status reading lives ≥ 4 min, growing while nothing changes (an idle Home: ≤ 1 git child a minute)');
    L.__resetGitLimit();
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§2 one Sync status reading, shared (real git, a bare remote)');
  // ═══════════════════════════════════════════════════════════════════════
  const remote = await tmp('cpu-remote-');
  sh(remote, ['init', '-q', '--bare', '-b', 'main']);
  const gitDir = await tmp('cpu-git-');
  const domains = await tmp('cpu-dom-');
  const cfgFile = path.join(await tmp('cpu-cfg-'), 'sync-config.json');
  shg(gitDir, domains, ['init', '-q', '-b', 'main']);
  for (const [k, v] of [['user.email', 't@t'], ['user.name', 't'], ['commit.gpgsign', 'false']]) shg(gitDir, domains, ['config', k, v]);
  shg(gitDir, domains, ['remote', 'add', 'origin', remote]);
  await writeFile(cfgFile, JSON.stringify({ repoUrl: remote, token: '' }));
  sync.__setSyncTestOverrides({ gitDir, configFile: cfgFile });
  __setDomainsDirOverride(domains);
  await mkdir(path.join(domains, 'alpha', 'wiki', 'concepts'), { recursive: true });
  for (let i = 0; i < 3; i++) await writeFile(path.join(domains, 'alpha', 'wiki', 'concepts', `c${i}.md`), `# c${i}\n`);
  shg(gitDir, domains, ['add', '-A']); shg(gitDir, domains, ['commit', '-q', '-m', 'one']);
  shg(gitDir, domains, ['push', '-q', 'origin', 'main']);
  shg(gitDir, domains, ['fetch', '-q', 'origin']);
  // Work: one changed, one new, one committed-not-pushed.
  await writeFile(path.join(domains, 'alpha', 'wiki', 'concepts', 'c0.md'), '# c0 changed\n');
  await writeFile(path.join(domains, 'alpha', 'wiki', 'concepts', 'c9.md'), '# new\n');
  await writeFile(path.join(domains, 'alpha', 'wiki', 'concepts', 'c1.md'), '# c1 committed\n');
  shg(gitDir, domains, ['add', 'alpha/wiki/concepts/c1.md']); shg(gitDir, domains, ['commit', '-q', '-m', 'two']);
  {
    process.env.CURATOR_NO_FOLDER_WATCH = '1';   // §2 proves the lifetime path; the watcher is a bonus
    sync.__resetStatusCache();
    sync.enableStatusCache(true);
    L.__resetGitLimit();
    const s0 = spawned();
    const st = await sync.getStatus();
    const cold = spawned() - s0;
    ok(st.configured === true && st.changesCount === 3 && st.unpushedCommits === 1, 'the reading: 3 files not on GitHub (changed, new, committed-not-pushed), 1 commit ahead', st);
    ok(cold <= 10, `one status reading, one commit ahead: ${cold} git children (≤ 10; v4.17.0 asked the same questions twice: 17)`, L.spawnStats().bySite);
    const pend = await sync.getPendingChanges();
    ok(pend.up.total === st.changesCount, 'its count equals getPendingChanges().up.total (one rule, one reading)', { pend: pend.up.total, st: st.changesCount });
    const s1 = spawned();
    const again = await sync.getStatus();
    ok(spawned() === s1 && again.changesCount === 3, 'a second reading with nothing changed: 0 children, the same answer');
    again.changesCount = 999; again.needs = 'mutated';
    const third = await sync.getStatus();
    ok(third.changesCount === 3 && Array.isArray(third.needs), 'a caller that changes its copy never changes the kept reading');
    sync.__resetStatusCache(); sync.enableStatusCache(true);
    const s2 = spawned();
    const all = await Promise.all([1, 2, 3, 4, 5].map(() => sync.getStatus()));
    ok(spawned() - s2 === cold && all.every((x) => x.changesCount === 3), `five callers at once share ONE reading (${spawned() - s2} children)`);

    // A commit is seen at once (fingerprint), with no epoch and no time.
    shg(gitDir, domains, ['add', '-A']); shg(gitDir, domains, ['commit', '-q', '-m', 'three']);
    const afterCommit = await sync.getStatus();
    ok(afterCommit.uncommittedCount === 0 && afterCommit.unpushedCommits === 2, 'a commit is seen at once (the git dir fingerprint)', afterCommit);
    // A push + fetch is seen at once.
    shg(gitDir, domains, ['push', '-q', 'origin', 'main']); shg(gitDir, domains, ['fetch', '-q', 'origin']);
    const sp = spawned();
    const afterPush = await sync.getStatus();
    ok(afterPush.changesCount === 0 && afterPush.unpushedCommits === 0, 'a push and fetch are seen at once', afterPush);
    ok(spawned() - sp <= 7, `the everyday reading (nothing ahead): ${spawned() - sp} git children (≤ 7; v4.17.0: 14)`, spawned() - sp);
    // A file written behind the app's back (an agent's save over the MCP, an
    // Obsidian edit) with no watcher: seen within the 15 s lifetime < one 20 s poll.
    let now = Date.now();
    L.__resetGitLimit({ now: () => now });
    sync.__resetStatusCache(); sync.enableStatusCache(true);
    await sync.getStatus();
    await writeFile(path.join(domains, 'alpha', 'wiki', 'concepts', 'c2.md'), '# c2 edited behind the app\n');
    const stale = await sync.getStatus();
    ok(stale.changesCount === 0, 'CONTROL: right after an unsignalled edit the kept reading is served (so the next line proves the lifetime)');
    now += sync.STATUS_TTL_MS + 1;
    const fresh = await sync.getStatus();
    ok(fresh.changesCount === 1 && sync.STATUS_TTL_MS < 20000, `seen after ${sync.STATUS_TTL_MS / 1000} s — inside one 20 s poll`, fresh);
    // A write the app makes (a mutating request, server.js → noteWrite): at once.
    await writeFile(path.join(domains, 'alpha', 'wiki', 'concepts', 'c3.md'), '# c3\n');
    L.noteWrite();
    const signalled = await sync.getStatus();
    ok(signalled.changesCount === 2, 'a write the app signals (the epoch) is seen at once', signalled);
    // v4.19.0: a reading that a save dropped (or that expired) asks only what can have changed without
    // a ref moving: the work-tree diff and the untracked files. Equal to a reading that kept nothing.
    {
      const said = ({ needs, needsCount, ...x }) => JSON.stringify(x);   // the needs carry times of now
      const whole = async () => { sync.__resetStatusCache(); return sync.getStatus(); };
      const again = async () => { L.noteWrite(); const n = spawned(); const v = await sync.getStatus(); return { v, n: spawned() - n }; };
      await whole();
      await writeFile(path.join(domains, 'alpha', 'wiki', 'concepts', 'c5.md'), '# c5\n');
      const a = await again();
      ok(a.n === 2 && a.v.changesCount === 3, `after a save: ${a.n} git children, and the save is counted (no backup recorded yet: that answer is kept too)`, [a.n, a.v.changesCount]);
      ok(said(a.v) === said(await whole()), 'and it says what a reading that kept nothing says');
      shg(gitDir, domains, ['add', 'alpha/wiki/concepts/c5.md']); shg(gitDir, domains, ['commit', '-q', '-m', 'five']);
      const b = await again();
      ok(b.v.unpushedCommits === 1 && b.n > 2, `CONTROL: a commit moves a ref: everything is asked again (${b.n})`, b.v);
      const c = await again();
      ok(c.n === 2 && c.v.unpushedCommits === 1 && c.v.changesCount === 3 && said(c.v) === said(await whole()), `a commit not on GitHub, asked again: ${c.n} children, the same answer`, c);
      shg(gitDir, domains, ['push', '-q', 'origin', 'main']);
      const d = await again();
      ok(d.v.unpushedCommits === 0 && d.v.changesCount === 2, 'CONTROL: the push is seen at once', d.v);
      shg(gitDir, domains, ['config', 'curator.lastSyncAt', '2026-12-15T09:00:00.000Z']);
      ok((await again()).v.lastSync === '2026-12-15T09:00:00.000Z', 'CONTROL: a newer last backup is seen at once');
      // git does not answer for a moment (no HEAD): said now, never kept.
      const headFile = path.join(gitDir, 'HEAD'); const head = fs.readFileSync(headFile);
      const st = fs.statSync(headFile);
      fs.writeFileSync(headFile, 'x'.repeat(head.length)); fs.utimesSync(headFile, st.atime, st.mtime);
      sync.__resetStatusCache(); await sync.getStatus();
      fs.writeFileSync(headFile, head); fs.utimesSync(headFile, st.atime, st.mtime);
      const e = await again();
      ok(e.v.unpushedCommits === 0 && e.v.changesCount === 2, 'a git that did not answer is never kept as "none"', e.v);
      fs.rmSync(path.join(domains, 'alpha', 'wiki', 'concepts', 'c5.md'));
      shg(gitDir, domains, ['add', 'alpha/wiki/concepts/c5.md']); shg(gitDir, domains, ['commit', '-q', '-m', 'five again']); shg(gitDir, domains, ['push', '-q', 'origin', 'main']);
    }
    L.__resetGitLimit();
    // v4.19.0: asking GitHub is not a write when GitHub had nothing new. Each page load asks once,
    // and an open window every 10 minutes; each used to drop the reading and cost it again.
    {
      await sync.getStatus();
      const r0 = await sync.getRemoteStatus({ maxAgeMs: 0 });
      const n0 = spawned(); const ep0 = L.writeEpoch();
      await sync.getStatus();
      ok(r0.remoteChecked === true && spawned() === n0, `a check of GitHub that brought nothing keeps the status reading (${spawned() - n0} children after it)`, r0);
      // CONTROL: another computer pushes; the next check moves origin/main and the reading is made again.
      const other = await tmp('cpu-other-');
      sh(other, ['clone', '-q', remote, 'c']);
      const oc = path.join(other, 'c');
      fs.writeFileSync(path.join(oc, 'from-another-computer.md'), '# x\n');
      sh(oc, ['add', '-A']); sh(oc, ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'other']); sh(oc, ['push', '-q', 'origin', 'main']);
      const r1 = await sync.getRemoteStatus({ maxAgeMs: 0 });
      const n1 = spawned();
      await sync.getStatus();
      ok(r1.behindFiles === 1 && L.writeEpoch() > ep0 && spawned() - n1 >= 5, `CONTROL: a check that brought a commit drops it at once (${spawned() - n1} children, epoch +${L.writeEpoch() - ep0})`, r1);
      // CONTROL: a check that failed counts as a write, as before.
      const ep1 = L.writeEpoch();
      fs.renameSync(remote, remote + '-gone');
      const r2 = await sync.getRemoteStatus({ maxAgeMs: 0 });
      fs.renameSync(remote + '-gone', remote);
      ok(r2.remoteChecked === false && L.writeEpoch() > ep1, 'CONTROL: a check that failed still drops it', r2);
    }
    L.__resetGitLimit();
    delete process.env.CURATOR_NO_FOLDER_WATCH;

    // The watcher (macOS / Windows): an unsignalled edit is seen within ONE poll.
    if (process.platform === 'darwin' || process.platform === 'win32') {
      sync.__resetStatusCache(); sync.enableStatusCache(true);
      await sync.getStatus();
      ok(sync.folderWatched(), 'the knowledge folder is watched here');
      await writeFile(path.join(domains, 'alpha', 'wiki', 'concepts', 'c4.md'), '# c4 behind the app\n');
      let seen = null;
      const t0 = Date.now();
      while (Date.now() - t0 < 20000) { const x = await sync.getStatus(); if (x.changesCount === 3) { seen = Date.now() - t0; break; } await delay(100); }
      ok(seen !== null, `an unsignalled edit is seen by the watcher within one poll (${seen} ms)`);
    }
    // Off (a library caller): every reading is fresh.
    sync.enableStatusCache(false);
    const s3 = spawned();
    await sync.getStatus(); await sync.getStatus();
    ok(spawned() - s3 >= 2 * 5, 'with the cache off (the CLI, the MCP, a suite) every reading asks git');
    // isWriteSubcommand
    ok(sync.isWriteSubcommand(['commit', '-m', 'x']) && sync.isWriteSubcommand(['config', 'curator.lastSyncAt', 'x']) && sync.isWriteSubcommand(['fetch'])
      && !sync.isWriteSubcommand(['config', '--get', 'x']) && !sync.isWriteSubcommand(['diff', '--name-only']) && !sync.isWriteSubcommand(['rev-parse', 'HEAD']),
    'a git write (commit, config set, fetch) drops kept readings; a read never does');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§3 git facts per repository: one reading, kept, never stale, equal to the old');
  // ═══════════════════════════════════════════════════════════════════════
  const projRemote = await tmp('cpu-proj-remote-');
  sh(projRemote, ['init', '-q', '--bare', '-b', 'main']);
  const proj = await tmp('cpu-proj-');
  sh(proj, ['init', '-q', '-b', 'main']);
  for (const [k, v] of [['user.email', 't@t'], ['user.name', 't'], ['commit.gpgsign', 'false']]) sh(proj, ['config', k, v]);
  await writeFile(path.join(proj, '.curator-project'), 'projects/demo\n');
  await writeFile(path.join(proj, 'CLAUDE.md'), '# claude\n');
  sh(proj, ['add', '-A']); sh(proj, ['commit', '-q', '-m', 'init']);
  sh(proj, ['remote', 'add', 'origin', projRemote]); sh(proj, ['push', '-q', '-u', 'origin', 'main']);
  {
    const NAMES = ['.curator-project', 'CLAUDE.md', 'AGENTS.md', 'GEMINI.md'];
    // The OLD path: the per-command inspection (an injected git that is not the default).
    const oldGit = (cwd, args, o) => SC.gitRead(cwd, args, o);
    const compare = async (label) => {
      const diffs = [];
      for (const n of NAMES) {
        const present = fs.existsSync(path.join(proj, n));
        const a = await SC.inspectGitFile(proj, n, { present });
        const b = await SC.inspectGitFile(proj, n, { present, git: oldGit });
        if (JSON.stringify(a) !== JSON.stringify(b)) diffs.push({ n, kept: a, old: b });
      }
      const ma = await SC.inspectMarker(proj, { domain: 'projects', project: 'demo' });
      const mb = await SC.inspectMarker(proj, { domain: 'projects', project: 'demo', git: oldGit });
      if (JSON.stringify(ma) !== JSON.stringify(mb)) diffs.push({ marker: true, kept: ma, old: mb });
      ok(diffs.length === 0, `${label}: the kept reading equals the old per-command one for every file and the marker`, diffs);
    };
    L.__resetGitLimit();
    const c0 = spawned();
    const f1 = await GF.repoFileFacts(proj, ['CLAUDE.md']);
    const cold = spawned() - c0;
    ok(f1.ok && f1.repo && f1.upstream === 'origin/main' && f1.files['CLAUDE.md'].tracked && f1.files['CLAUDE.md'].status === '', 'one reading: inside, upstream, tracked, clean', f1);
    ok(cold <= 6, `every named file in ONE reading: ${cold} children cold (≤ 6; v4.17.0: 6 per FILE)`, L.spawnStats().bySite);
    const c1 = spawned();
    for (const n of NAMES) await SC.inspectGitFile(proj, n);
    await SC.inspectMarker(proj, { domain: 'projects', project: 'demo' });
    ok(spawned() === c1, 'warm: inspecting four files and the marker again costs 0 children');
    await compare('clean, pushed');
    await writeFile(path.join(proj, 'CLAUDE.md'), '# claude edited\n');
    const e = await GF.repoFileFacts(proj, ['CLAUDE.md']);
    ok(e.files['CLAUDE.md'].status.trim() === 'M', 'an edit is seen at once (the file is in the fingerprint)', e.files['CLAUDE.md']);
    await compare('edited, not committed');
    await writeFile(path.join(proj, 'AGENTS.md'), '# agents\n');
    await compare('a new untracked file');
    sh(proj, ['add', '-A']); sh(proj, ['commit', '-q', '-m', 'two']);
    const cm = await GF.repoFileFacts(proj, ['CLAUDE.md']);
    ok(cm.files['CLAUDE.md'].status === '' && cm.files['CLAUDE.md'].unpushed === true, 'a commit is seen at once: clean, not pushed', cm.files['CLAUDE.md']);
    await compare('committed, not pushed');
    sh(proj, ['push', '-q']);
    const pu = await GF.repoFileFacts(proj, ['CLAUDE.md']);
    ok(pu.files['CLAUDE.md'].unpushed === false, 'a push is seen at once', pu.files['CLAUDE.md']);
    await compare('pushed');
    await writeFile(path.join(proj, '.git', 'info', 'exclude'), 'GEMINI.md\n');
    await writeFile(path.join(proj, 'GEMINI.md'), '# g\n');
    await compare('a git-ignored file');
    sh(proj, ['rm', '-q', '--cached', 'AGENTS.md']);
    await compare('removed from the index (staged delete, file kept)');
    // Not a repository.
    const plain = await tmp('cpu-plain-');
    const np = await SC.inspectGitFile(plain, 'CLAUDE.md');
    ok(np.repo === false, 'a folder that is not a repository: {repo:false}');
    // gitFacts kept and correct.
    // (R2) gitFacts and repoFileFacts share ONE reading of the repository: asked
    // right after the reading above, gitFacts costs nothing; cold, at most 6.
    const g0 = spawned();
    const logsAt = () => (L.spawnStats().bySite.find((x) => x.site === 'git-facts.js:lastCommitDate log') || { n: 0 }).n;
    const d0 = logsAt();
    const ga = await GF.gitFacts(proj, ['CLAUDE.md', 'AGENTS.md']);
    const trackedAsked = ['CLAUDE.md', 'AGENTS.md'].filter((n) => ga.files[n].tracked).length;
    ok(spawned() - g0 === trackedAsked && logsAt() - d0 === trackedAsked, `gitFacts right after repoFileFacts of the same repository: only each tracked file's date (${spawned() - g0} children, ${trackedAsked} tracked; the reading is shared)`, L.spawnStats().bySite);
    GF.__setGitRunnerForTest(null);   // forgets the kept readings
    const gx0 = spawned();
    const gx = await GF.gitFacts(proj, ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']);
    const gcold = spawned() - gx0;
    ok(gx.ok && gcold > 0 && gcold <= 6, `gitFacts cold: ${gcold} children for the repository and three files (≤ 6; was ~20)`, L.spawnStats().bySite);
    const g1 = spawned();
    const gb = await GF.gitFacts(proj, ['CLAUDE.md', 'AGENTS.md']);
    ok(spawned() === g1 && JSON.stringify(ga) === JSON.stringify(gb), 'gitFacts: kept (0 children warm)');
    await writeFile(path.join(proj, 'CLAUDE.md'), '# claude edited again\n');
    const gc = await GF.gitFacts(proj, ['CLAUDE.md', 'AGENTS.md']);
    ok(gc.files['CLAUDE.md'].uncommitted === true && ga.files['CLAUDE.md'].uncommitted === false, 'gitFacts: an edit is seen at once', gc.files['CLAUDE.md']);
    gc.files['CLAUDE.md'].uncommitted = 'mutated';
    const gd = await GF.gitFacts(proj, ['CLAUDE.md', 'AGENTS.md']);
    ok(gd.files['CLAUDE.md'].uncommitted === true, 'gitFacts: a caller that changes its copy never changes the kept one');
    // v4.19.0: a file's date belongs to its COMMIT. A reading dropped by a write epoch (any save, any
    // mutating request) asks the repository again but never the dates again; a new commit asks them.
    {
      const ga = await GF.gitFacts(proj, ['CLAUDE.md', 'AGENTS.md']);
      const e0 = logsAt(); const r0 = spawned();
      L.noteWrite();
      const again = await GF.gitFacts(proj, ['CLAUDE.md', 'AGENTS.md']);
      ok(spawned() - r0 === 2 && logsAt() === e0 && JSON.stringify(again) === JSON.stringify(ga), `after a write that changed no file here, git status is asked again and nothing else (${spawned() - r0} children, ${logsAt() - e0} dates)`, L.spawnStats().bySite);
      // v4.27.0: a change the watcher saw in the KNOWLEDGE folder (a page, a handoff, the app's own identity file on a
      // first launch) is no news about a project's repository: nothing is asked again. It was 2 processes per project
      // folder, 14 of a page load's 58 against a limit of 46 (scripts/resource-gate.mjs).
      const w0 = spawned(); const ep = L.writeEpoch();
      L.noteFolderChange('articles/.curator-identity.json'); L.noteFolderChange('projects/state/shop/claude-code/this-mac/current.md');
      const watched = await GF.gitFacts(proj, ['CLAUDE.md', 'AGENTS.md']);
      const facts = await GF.repoFileFacts(proj, ['CLAUDE.md', 'AGENTS.md']);
      ok(L.writeEpoch() === ep + 2 && spawned() - w0 === 0 && JSON.stringify(watched) === JSON.stringify(ga) && facts.ok === true, `a change seen in the knowledge folder asks a project's repository nothing (${spawned() - w0} children)`, L.spawnStats().bySite);
      const w1 = spawned(); L.noteWrite(); await GF.gitFacts(proj, ['CLAUDE.md', 'AGENTS.md']);
      ok(spawned() - w1 === 2, `CONTROL: a write the app made itself still asks git status again (${spawned() - w1} children)`);
      // CONTROL: what the fingerprint does not cover is the reason it is asked: an ignore rule from outside the repository.
      const outside = path.join(await tmp('cpu-excl-'), 'ignore');
      fs.writeFileSync(path.join(proj, 'LATER.md'), '# untracked\n');
      const u0 = (await GF.gitFacts(proj, ['LATER.md'])).files['LATER.md'];
      fs.writeFileSync(outside, 'LATER.md\n');
      const cfgBefore = process.env.XDG_CONFIG_HOME;
      process.env.XDG_CONFIG_HOME = path.dirname(outside);
      fs.mkdirSync(path.join(path.dirname(outside), 'git')); fs.copyFileSync(outside, path.join(path.dirname(outside), 'git', 'ignore'));
      L.noteWrite();
      const u1 = (await GF.gitFacts(proj, ['LATER.md'])).files['LATER.md'];
      if (cfgBefore === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = cfgBefore;
      ok(u0.untracked === true && u1.ignored === true, 'CONTROL: a rule in the person\'s own ignore file is seen by the next reading', [u0, u1]);
      fs.rmSync(path.join(proj, 'LATER.md'));
      const name = ['CLAUDE.md', 'AGENTS.md'].find((n) => ga.files[n].tracked);
      fs.writeFileSync(path.join(proj, name), '# dated again\n');
      spawnSync('git', ['add', '-f', name], { cwd: proj });
      spawnSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'dated'], { cwd: proj, env: { ...process.env, GIT_AUTHOR_DATE: '2031-02-03T04:05:06Z', GIT_COMMITTER_DATE: '2031-02-03T04:05:06Z' } });
      const moved = await GF.gitFacts(proj, [name]);
      ok(moved.files[name].lastCommitAt === '2031-02-03T04:05:06Z' && logsAt() === e0 + 1, 'CONTROL: a new commit is another key: its date is asked and is the new one', { at: moved.files[name].lastCommitAt, logs: logsAt() - e0 });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§3b gitFacts from one reading == the old per-command gitFacts (dumb cross-check)');
  // ═══════════════════════════════════════════════════════════════════════
  {
    // THE OLD READING, verbatim in shape: one git command per question, per file
    // (git-facts.js before v4.17.1 R2), run here with plain git.
    const run = (cwd, args) => spawnSync('git', args, { cwd, env: GIT_ENV, encoding: 'utf8' });
    const ln = (r) => (r.status === 0 ? String(r.stdout).trim() : '');
    const isoOf = (v) => { const t = typeof v === 'number' ? v : Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z') : null; };
    const oldFacts = (repo, files) => {
      const inside = run(repo, ['rev-parse', '--is-inside-work-tree']);
      if (ln(inside) !== 'true') return { ok: false, reason: 'not_a_git_repo' };
      const branch = ln(run(repo, ['symbolic-ref', '--short', '-q', 'HEAD'])) || null;
      const commit = ln(run(repo, ['rev-parse', '--short', 'HEAD'])) || null;
      const upstream = ln(run(repo, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])) || null;
      let ahead = null; let behind = null; let base = null;
      if (upstream && commit) {
        const m = /^(\d+)\s+(\d+)$/.exec(ln(run(repo, ['rev-list', '--left-right', '--count', 'HEAD...@{u}'])));
        if (m) { ahead = Number(m[1]); behind = Number(m[2]); }
        base = ln(run(repo, ['merge-base', 'HEAD', '@{u}'])) || null;
      }
      let fetchedAt = null;
      const fh = ln(run(repo, ['rev-parse', '--git-path', 'FETCH_HEAD']));
      if (fh) { try { fetchedAt = isoOf(fs.statSync(path.resolve(repo, fh)).mtimeMs); } catch { fetchedAt = null; } }
      const out = {};
      for (const name of files) {
        let present = false;
        try { present = fs.statSync(path.join(repo, name)).isFile(); } catch { present = false; }
        const tracked = run(repo, ['ls-files', '--error-unmatch', '--', name]).status === 0;
        const st = ln(run(repo, ['status', '--porcelain=v1', '--untracked-files=all', '--ignored=matching', '--', name]));
        const ignored = /^!!/.test(st); const untracked = /^\?\?/.test(st);
        const uncommitted = !!st && !untracked && !ignored;
        const lastCommitAt = tracked ? isoOf(ln(run(repo, ['log', '-1', '--format=%cI', '--', name]))) : null;
        let unpushed = false; let fb = false;
        if (base && tracked) {
          if (ahead > 0) unpushed = run(repo, ['diff', '--quiet', base, 'HEAD', '--', name]).status === 1;
          if (behind > 0) fb = run(repo, ['diff', '--quiet', base, '@{u}', '--', name]).status === 1;
        }
        out[name] = { present, tracked, uncommitted, untracked, ignored, unpushed, behind: fb, lastCommitAt };
      }
      return { ok: true, branch, commit, upstream, ahead, behind, fetchedAt, files: out };
    };
    const FILES = ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md'];
    const same = async (repo, label, files = FILES) => {
      GF.__setGitRunnerForTest(null);
      const a = await GF.gitFacts(repo, files);
      const b = oldFacts(repo, files);
      ok(JSON.stringify(a) === JSON.stringify(b), `${label}: the one reading equals the old per-command reading`, Object.keys(a.files || {}).flatMap((n) => Object.keys(a.files[n]).filter((k) => JSON.stringify(a.files[n][k]) !== JSON.stringify(b.files && b.files[n] && b.files[n][k])).map((k) => n + "." + k + " now=" + JSON.stringify(a.files[n][k]) + " old=" + JSON.stringify(b.files && b.files[n] && b.files[n][k]))).concat(Object.keys(a).filter((k) => k !== "files" && JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => k + " now=" + JSON.stringify(a[k]) + " old=" + JSON.stringify(b[k]))));
      return a;
    };
    const remote = await tmp('cpu-xr-remote-');
    sh(remote, ['init', '-q', '--bare', '-b', 'main']);
    const r = await tmp('cpu-xr-');
    sh(r, ['init', '-q', '-b', 'main']);
    for (const [k, v] of [['user.email', 't@t'], ['user.name', 't'], ['commit.gpgsign', 'false']]) sh(r, ['config', k, v]);
    // 1. unborn: no commit yet, one untracked file
    await writeFile(path.join(r, 'CLAUDE.md'), '# c\n');
    await same(r, 'no commit yet, an untracked file');
    // 2. clean and pushed; GEMINI.md git-ignored
    await writeFile(path.join(r, '.gitignore'), 'GEMINI.md\n');
    await writeFile(path.join(r, 'AGENTS.md'), '# a\n');
    sh(r, ['add', '-A']); sh(r, ['commit', '-q', '-m', 'one', '--date', '2026-01-02T03:04:05Z']);
    sh(r, ['remote', 'add', 'origin', remote]); sh(r, ['push', '-q', '-u', 'origin', 'main']);
    await writeFile(path.join(r, 'GEMINI.md'), '# g\n');
    const p2 = await same(r, 'clean, pushed, one file git-ignored');
    ok(p2.files['GEMINI.md'].ignored === true && p2.files['GEMINI.md'].tracked === false, 'CONTROL: the ignored file reads ignored, not untracked', p2.files['GEMINI.md']);
    // 3. edited, and committed-not-pushed
    await writeFile(path.join(r, 'CLAUDE.md'), '# c2\n');
    await same(r, 'edited, not committed');
    sh(r, ['commit', '-q', '-am', 'two']);
    const p3 = await same(r, 'committed, not pushed (ahead 1)');
    ok(p3.ahead === 1 && p3.files['CLAUDE.md'].unpushed === true && p3.files['AGENTS.md'].unpushed === false, 'CONTROL: ahead 1, only CLAUDE.md is not pushed', p3);
    // 4. behind: another clone pushes AGENTS.md; this one fetches
    const other = await tmp('cpu-xr-other-');
    sh(other, ['clone', '-q', remote, '.']);
    for (const [k, v] of [['user.email', 'o@o'], ['user.name', 'o'], ['commit.gpgsign', 'false']]) sh(other, ['config', k, v]);
    await writeFile(path.join(other, 'AGENTS.md'), '# a from the team\n');
    sh(other, ['commit', '-q', '-am', 'team']); sh(other, ['push', '-q']);
    sh(r, ['fetch', '-q']);
    const p4 = await same(r, 'ahead 1 and behind 1 after a fetch');
    ok(p4.behind === 1 && p4.files['AGENTS.md'].behind === true && p4.files['CLAUDE.md'].behind === false, 'CONTROL: behind 1, only AGENTS.md is older here', p4);
    // 4b. a change made and taken back in two commits not pushed: touched, but no different (unpushed false)
    await writeFile(path.join(r, 'GEMINI.md'), '# g\n');
    await writeFile(path.join(r, 'AGENTS.md'), '# a temp\n');
    sh(r, ['commit', '-q', '-am', 'temp']);
    await writeFile(path.join(r, 'AGENTS.md'), '# a\n');
    sh(r, ['commit', '-q', '-am', 'back']);
    const p4b = await same(r, 'a change made and taken back, not pushed');
    ok(p4b.files['AGENTS.md'].unpushed === false, 'CONTROL: a file changed and changed back is not "not pushed" (no difference from the merge base)', p4b.files['AGENTS.md']);
    // 5. a merge, then a staged delete of a tracked file kept on disk
    sh(r, ['merge', '-q', '--no-edit', '@{u}']);
    await same(r, 'after a merge commit');
    sh(r, ['rm', '-q', '--cached', 'AGENTS.md']);
    await same(r, 'removed from the index (file kept)');
    // 6. a folder inside the repository (a prefix), and the upstream gone
    const sub = path.join(r, 'pkg');
    await mkdir(sub);
    await writeFile(path.join(sub, 'CLAUDE.md'), '# sub\n');
    sh(r, ['add', 'pkg/CLAUDE.md']); sh(r, ['commit', '-q', '-m', 'sub']);
    await same(sub, 'a project folder inside the repository');
    sh(r, ['update-ref', '-d', 'refs/remotes/origin/main']);
    await same(r, 'the upstream ref is gone (configured, not fetched)');
    // not a repository
    const plain = await tmp('cpu-xr-plain-');
    await same(plain, 'not a repository');
    GF.__setGitRunnerForTest(null);
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§4 under a slow git (every child 1.1 s): the limit holds, the brake trips, kept answers are served');
  // ═══════════════════════════════════════════════════════════════════════
  {
    L.__resetGitLimit({ limit: 3 });
    let live = 0, maxLive = 0;
    GF.__setGitRunnerForTest((file, args, opts) => new Promise((resolve) => {
      live++; maxLive = Math.max(maxLive, live);
      setTimeout(() => {
        live--;
        try { resolve({ code: 0, stdout: execSync([file, ...args].map((a) => JSON.stringify(a)).join(' '), { cwd: opts.cwd, env: opts.env, stdio: 'pipe' }).toString('utf8') }); } catch (e) { resolve({ code: e.status || 1, stdout: String(e.stdout || '') }); }
      }, 1100);
    }));
    const repos = [];
    for (let i = 0; i < 4; i++) { const d = await tmp('cpu-slow-'); sh(d, ['init', '-q', '-b', 'main']); repos.push(d); }
    const t0 = Date.now();
    await Promise.all(repos.map((d) => GF.repoFileFacts(d, ['CLAUDE.md'])));
    ok(maxLive <= 3 && maxLive >= 2, `four repositories read at once under a 1.1 s git: at most ${maxLive} children ran together (limit 3)`);
    ok(L.isSlow(), 'the brake tripped (a local read took > 1 s)');
    // Unchanged: the kept answer is served at once.
    const t2 = Date.now();
    const same1 = await GF.repoFileFacts(repos[1], ['CLAUDE.md']);
    ok(Date.now() - t2 < 300 && same1.ok, `while slow, an unchanged repository's kept answer is served at once (${Date.now() - t2} ms)`);
    // v4.17.1 review M4: a changed file (a new fingerprint) is never answered from before the change, slow or not.
    const prior = await GF.repoFileFacts(repos[0], ['CLAUDE.md']);
    await writeFile(path.join(repos[0], 'CLAUDE.md'), 'x\n');
    const t1 = Date.now();
    const fresh = await GF.repoFileFacts(repos[0], ['CLAUDE.md']);
    ok(Date.now() - t1 >= 1000 && fresh.ok && JSON.stringify(fresh.files) !== JSON.stringify(prior.files), `while slow, a changed file waits for a new reading (${Date.now() - t1} ms) and gets the new truth`, [prior.files, fresh.files]);
    ok(Date.now() - t0 > 1000, 'CONTROL: the runner really was slow');
    GF.__setGitRunnerForTest(null);
    await delay(50);
    L.__resetGitLimit();
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§5 the needs run: the status read once per run; the first run waits out the page load');
  // ═══════════════════════════════════════════════════════════════════════
  {
    let prepared = 0;
    const seen = [];
    const ns = NS.createNeedsSummary({
      listProjects: async () => [{ domain: 'd', project: 'a' }, { domain: 'd', project: 'b' }, { domain: 'd', project: 'c' }],
      compute: async (d, p, ctx) => { seen.push(ctx && ctx.syncStatus); return []; },
      prepare: async () => { prepared++; return { syncStatus: { configured: true, tag: prepared } }; },
    });
    ns.read(); await ns.whenIdle();
    ok(prepared === 1 && seen.length === 3 && seen.every((s) => s && s.tag === 1), 'ONE status reading per run, handed to all three projects', { prepared, seen });
    let computed = 0;
    const delayed = NS.createNeedsSummary({ listProjects: async () => [{ domain: 'd', project: 'a' }], compute: async () => { computed++; return []; }, firstDelayMs: 150 });
    const r = delayed.read();
    ok(r.computing === true && computed === 0, 'the first read says "computing" and starts no check yet');
    await delay(60);
    ok(computed === 0, 'still nothing at 60 ms (the page-load burst)');
    // The first-run timer is unref'd (it never holds the app open): hold this suite open while it fires.
    const hold = setTimeout(() => {}, 5000);
    await delayed.whenIdle();
    clearTimeout(hold);
    ok(computed === 1 && delayed.read().projects.length === 1, 'then the run happens once, and the answer is kept');
    ok(NS.FIRST_RUN_DELAY_MS >= 5000 && NS.FIRST_RUN_DELAY_MS <= 15000, `the app's first run waits ${NS.FIRST_RUN_DELAY_MS / 1000} s`);
    // Real projectPayload honours a handed-in status (no second getStatus).
    const S = await import('../src/routes/setup.js');
    sync.enableStatusCache(false);
    L.__resetGitLimit();
    const before = L.spawnStats().bySite.filter((x) => /countNotOnGitHub|readUp|computeStatus/.test(x.site)).reduce((a, x) => a + x.n, 0);
    await S.projectNeedsFor('projects', 'nothing-here', { syncStatus: { configured: true, lastSync: null, changesCount: 0 } });
    const after = L.spawnStats().bySite.filter((x) => /countNotOnGitHub|readUp|computeStatus/.test(x.site)).reduce((a, x) => a + x.n, 0);
    ok(after === before, 'projectNeedsFor with a handed-in status asks the knowledge folder nothing', L.spawnStats().bySite);
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§6 the polls');
  // ═══════════════════════════════════════════════════════════════════════
  {
    ok(M.overviewPollDelay(0) === 20000 && M.overviewPollDelay(1) === 20000 && M.overviewPollDelay(2) === 60000 && M.overviewPollDelay(9) === 60000,
      'the overview poll: 20 s, 60 s after two readings in a row that changed nothing');
    const base = { open: true, flow: null, hidden: false, focused: true, busy: false };
    ok(M.overviewTickAllowed(base), 'a tick reads when the panel is open, no flow, shown, focused, idle');
    ok(!M.overviewTickAllowed({ ...base, hidden: true }) && !M.overviewTickAllowed({ ...base, focused: false })
      && !M.overviewTickAllowed({ ...base, busy: true }) && !M.overviewTickAllowed({ ...base, flow: {} }) && !M.overviewTickAllowed({ ...base, open: false }),
    'no tick while hidden, unfocused, a read is in flight, a flow is open, or the panel is closed');
    ok(!M.pollEnded(0, M.CHECKLIST_POLL_END_MS - 1) && M.pollEnded(0, M.CHECKLIST_POLL_END_MS), 'the checklist poll ends at exactly 10 minutes');
    // The connect flow, step 3, a checklist that never turns ready.
    const { FLOWS } = await import('../src/public/next/views/setup/flows/index.js');
    const C = FLOWS.connect;
    const waiting = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/fixtures/setup-api/checklist-waiting.json'), 'utf8'));
    let gets = 0;
    let renders = 0;
    const realSetTimeout = globalThis.setTimeout;
    let scheduled = 0;
    globalThis.setTimeout = (fn, ms, ...a) => { scheduled++; return realSetTimeout(() => {}, 0); };
    const st = { step: 3, harness: 'opencode', label: 'OpenCode', role: 'knowledge', copyTexts: {}, sinceMs: Date.now() - M.CHECKLIST_POLL_END_MS - 1000, since: null };
    const api = { get: async () => { gets++; return waiting; }, isCurrent: () => true, hidden: () => false, render: () => { renders++; }, changed() {} };
    C.pollChecklist ? C.pollChecklist(st, api, true) : (await import('../src/public/next/views/setup/flows/connect.js')).pollChecklist(st, api, true);
    await delay(20);
    globalThis.setTimeout = realSetTimeout;
    ok(gets === 1 && st.pollEnded === true && scheduled === 0, 'after 10 minutes the poll asks once more, then STOPS (no next timer)', { gets, pollEnded: st.pollEnded, scheduled });
    const html = C.html(st, { pro: false, overview: null });
    ok(/data-su-act="poll-again"/.test(html) && /Check again/.test(html) && /Stopped checking after 10 minutes/.test(html), 'step 3 says it stopped and offers Check again');
    globalThis.setTimeout = (fn, ms, ...a) => { scheduled++; return realSetTimeout(() => {}, 0); };
    await C.press('poll-again', { getAttribute: () => null }, st, { ...api, open() {}, focus() {}, copy: async () => true });
    await delay(20);
    globalThis.setTimeout = realSetTimeout;
    ok(gets === 2 && st.pollEnded === false && scheduled === 1, 'Check again asks at once and polls again for another 10 minutes', { gets, pollEnded: st.pollEnded, scheduled });
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§7 F1: a suite run by the runner never writes the real app log');
  // ═══════════════════════════════════════════════════════════════════════
  {
    const home = await tmp('cpu-f1-home-');
    const fxDir = await tmp('cpu-f1-suite-');
    const fixture = path.join(fxDir, 'fixture-logs.js');
    await writeFile(fixture, `import { logWarn, getLogFilePath } from ${JSON.stringify(path.join(ROOT, 'src/brain/logger.js'))};
logWarn('api-error', 'POST .../work → ai-too-long: a synthetic line from a suite');
console.log('LOGPATH=' + getLogFilePath());
console.log('1 passed, 0 failed');
`);
    const rel = path.relative(path.join(ROOT, 'scripts'), fixture);
    const env = { ...process.env, HOME: home, RUN_TESTS_LIVE_ONLY: rel };
    for (const k of ['CURATOR_TEST_LOG_DIR', 'CURATOR_TEST_LOG_FALLBACK_DIR', 'CURATOR_TEST_USER_DATA_DIR', 'CURATOR_TEST_INSTALL_HOME']) delete env[k];
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/run-tests.js')], { cwd: ROOT, env, encoding: 'utf8', timeout: 120000 });
    const realLog = path.join(home, 'Library', 'Logs', 'The Curator', 'curator.log');
    const winLog = path.join(home, 'AppData', 'Local', 'TheCurator', 'logs', 'curator.log');
    ok(/1 passed/.test(r.stdout + r.stderr) || r.status === 0, 'CONTROL: the runner ran the fixture suite', (r.stdout + r.stderr).slice(-600));
    ok(!fs.existsSync(realLog) && !fs.existsSync(winLog), 'the suite\'s log line did NOT land in the home\'s real app log folder', realLog);
    // CONTROL: the same fixture run directly (no runner) DOES write the home's log — the runner is what protects it.
    const r2 = spawnSync(process.execPath, [fixture], { cwd: ROOT, env: { ...env, RUN_TESTS_LIVE_ONLY: '' }, encoding: 'utf8' });
    ok(r2.status === 0 && (fs.existsSync(realLog) || process.platform === 'win32'), 'CONTROL: run without the runner, the same line lands in the real folder (so the line above proves the runner)', r2.stdout);
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§8 F4: only this app\'s own settings backups older than 30 days are removed');
  // ═══════════════════════════════════════════════════════════════════════
  {
    const P = await import('../src/brain/config-backup-prune.js');
    const { getMcpInstallManifestPath } = await import('../src/brain/paths.js');
    const dir = path.join(FAKE_HOME, 'Library', 'Application Support', 'Claude');
    await mkdir(dir, { recursive: true });
    const base = 'claude_desktop_config.json';
    await writeFile(path.join(dir, base), '{}');
    const now = Date.parse('2026-12-13T12:00:00Z');
    const old = now - 40 * 86400000;
    const mk = async (name, mtimeMs) => { const f = path.join(dir, name); await writeFile(f, 'x'); fs.utimesSync(f, mtimeMs / 1000, mtimeMs / 1000); return f; };
    await mk(base + '.curator-backup-20261101T085526Z', old);            // old: removed
    await mk(base + '.curator-backup-20261101T150432Z', old);            // old but the manifest's way back: kept
    await mk(base + '.curator-backup-20261201T000000Z', now - 12 * 86400000);   // recent: kept
    await mk(base + '.curator-backup-20261101T000000Z', now - 2 * 86400000);    // old stamp, recent mtime: kept
    await mk(base + '.curator-backup-junk', old);                         // not the exact naming: kept
    await mk('.agentlink-backup-1794675307', old);                        // another app's: kept
    await mk('other.json.curator-backup-20261101T085526Z', old);          // not a target's name: kept
    fs.symlinkSync(path.join(dir, base), path.join(dir, base + '.curator-backup-20261002T000000Z'));   // a link: kept
    fs.lutimesSync && fs.lutimesSync(path.join(dir, base + '.curator-backup-20261002T000000Z'), old / 1000, old / 1000);
    await mkdir(path.dirname(getMcpInstallManifestPath()), { recursive: true });
    await writeFile(getMcpInstallManifestPath(), JSON.stringify({ rows: [{ harness: 'claude-desktop', file: path.join(dir, base), action: 'update', backup: path.join(dir, base + '.curator-backup-20261101T150432Z') }] }));
    const res = P.pruneOldConfigBackups({ now });
    const left = fs.readdirSync(dir).sort();
    ok(JSON.stringify(res.removed) === JSON.stringify([base + '.curator-backup-20261101T085526Z']), 'exactly one removed: the old copy that is not the way back', res);
    ok(left.length === 8 && left.includes(base) && left.includes('.agentlink-backup-1794675307'), 'everything else stays (the settings file, other apps\' copies, recent ones, the manifest\'s, odd names, a link)', left);
    ok(P.backupStampOf(base + '.curator-backup-20261101T085526Z', base) === Date.UTC(2026, 10, 1, 8, 55, 26) && P.backupStampOf(base + '.curator-backup-2026', base) === null, 'the stamp is read only from the exact naming');
    // A manifest that cannot be read: remove nothing.
    await mk(base + '.curator-backup-20261001T000000Z', old);
    await writeFile(getMcpInstallManifestPath(), '{not json');
    const res2 = P.pruneOldConfigBackups({ now });
    ok(res2.removed.length === 0 && fs.existsSync(path.join(dir, base + '.curator-backup-20261001T000000Z')), 'a manifest that cannot be read: nothing removed');
    // No home (an isolated process with no fake home) → nothing.
    ok(P.pruneOldConfigBackups({ now, home: null }).removed.length === 0, 'no home: nothing');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§9 E10: the spawn counter over GET /api/diagnostics/spawns');
  // ═══════════════════════════════════════════════════════════════════════
  {
    const express = (await import('express')).default;
    const router = (await import('../src/routes/diagnostics.js')).default;
    const app = express(); app.use('/api/diagnostics', router);
    const srv = app.listen(0, '127.0.0.1');
    await new Promise((r) => srv.once('listening', r));
    L.__resetGitLimit();
    await GF.repoFileFacts(proj, ['CLAUDE.md']).catch(() => null);
    await sync.getPendingChanges();
    const j = await fetch(`http://127.0.0.1:${srv.address().port}/api/diagnostics/spawns`).then((r) => r.json());
    srv.close();
    ok(j.ok && j.total > 0 && j.limit === 3 && Array.isArray(j.bySite) && j.bySite.some((x) => /^sync\.js:\w+ \S+$/.test(x.site)), 'the answer: total, limit, and children by call site', j);
    const text = JSON.stringify(j);
    ok(!text.includes(proj) && !text.includes(domains) && !text.includes(tmpdir()) && !/\.md\b/.test(text), 'no path, no file name, no argument in it');
  }
} catch (e) {
  fail++;
  console.log('  ✗ the suite threw: ' + (e && e.stack || e));
} finally {
  sync.__resetStatusCache();
  for (const d of cleanup) await rm(d, { recursive: true, force: true }).catch(() => {});
}

console.log(`\ntest-cpu-v4171: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
