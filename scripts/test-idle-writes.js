#!/usr/bin/env node
/**
 * test-idle-writes.js — OFFLINE. An idle app must not wear out the disk.
 *
 * THE FINDING (2026-12-14, the owner's MacBook): macOS's "disk writes" report
 * for The Curator — 8,589.95 MB dirtied over 29,280 s while the app sat idle
 * and not in front (293 KB/s against the 99 KB/s limit), every sample a Node
 * write on the libuv threadpool. Measured on a COPY of that computer
 * (write-counter preload, v4.17.0): every Sync status reading copied the
 * whole knowledge git index (897 KB there) into a fresh temp folder and threw
 * it away — sync.js gitReadWorktreeDiff — 10 copies (9 MB) before the first
 * page had loaded. v4.18.1 keeps ONE copy per real index and makes it again
 * only when the real index is a different file.
 *
 * WHAT IS PROVEN, against REAL git in temporary folders, in this process with
 * the write counter (scripts/fixtures/write-counter.mjs) wrapped around fs:
 *   §1 one warm-up reading (the one legitimate copy), then 60 readings each
 *      forced to read again (the write epoch dropped, as an agent's save over
 *      the MCP or any change the folder watcher sees does): the bytes this
 *      process wrote, extrapolated to an idle hour at one reading per 20 s
 *      poll (180 an hour), stay under the BUDGET of 5 MB an hour. Why 5 MB:
 *      macOS's limit is 99 KB/s ≈ 348 MB an hour; an idle app has no reason
 *      to write anything at all, and 5 MB an hour still leaves room for the
 *      small kept readings and log lines the app legitimately makes, while
 *      the old per-reading copy of even this small fixture index costs over
 *      ten times that (and 160 MB an hour on the owner's index).
 *   §2 git's own refresh lands in the kept copy once: after the second
 *      reading the copy's bytes and mtime never change again (git, a child
 *      process, is not counted by the preload; this pins it).
 *   §3 the answer is still right (a dumb cross-check): a commit makes a new
 *      copy and the reading follows it; the reading equals plain
 *      `git diff --name-status HEAD` against a throwaway copy; the real
 *      index is byte-identical before and after every reading.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 800) : '')); }
}
const section = (t) => console.log('\n' + t);
const cleanup = [];
const tmp = (prefix) => { const d = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), prefix))); cleanup.push(d); return d; };

export const BUDGET_BYTES_PER_IDLE_HOUR = 5 * 1024 * 1024;
const READINGS_PER_HOUR = 180;   // one status refresh per 20 s poll, every one forced
const TICKS = 60;
const FILES = 2500;

// Isolation, and the counter, before any app module is imported.
const UD = tmp('idlew-ud-');
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.CURATOR_TEST_LOG_DIR = path.join(UD, 'logs');
process.env.CURATOR_TEST_INSTALL_HOME = tmp('idlew-home-');
process.env.CURATOR_NO_OPEN = '1';
process.env.CURATOR_NO_FOLDER_WATCH = '1';
process.env.CURATOR_WRITE_COUNTER_OUT = path.join(UD, 'writes.json');
process.env.CURATOR_WRITE_COUNTER_MS = '3600000';
await import('./fixtures/write-counter.mjs');
const C = globalThis.__curatorWriteCounter;
const L = await import('../src/brain/git-limit.js');
const sync = await import('../src/brain/sync.js');
const { __setDomainsDirOverride } = await import('../src/brain/config.js');

const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0' };
delete GIT_ENV.GIT_INDEX_FILE;
const shg = (gitDir, wt, args, env = {}) => execFileSync('git', [`--git-dir=${gitDir}`, `--work-tree=${wt}`, ...args], { cwd: wt, stdio: 'pipe', env: { ...GIT_ENV, ...env } }).toString('utf8');
const sha = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex');

try {
  const remote = tmp('idlew-remote-');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main'], { cwd: remote, env: GIT_ENV });
  const gitDir = tmp('idlew-git-');
  const domains = tmp('idlew-dom-');
  const cfgFile = path.join(tmp('idlew-cfg-'), 'sync-config.json');
  shg(gitDir, domains, ['init', '-q', '-b', 'main']);
  for (const [k, v] of [['user.email', 't@t'], ['user.name', 't'], ['commit.gpgsign', 'false']]) shg(gitDir, domains, ['config', k, v]);
  shg(gitDir, domains, ['remote', 'add', 'origin', remote]);
  fs.writeFileSync(cfgFile, JSON.stringify({ repoUrl: remote, token: '' }));
  sync.__setSyncTestOverrides({ gitDir, configFile: cfgFile });
  __setDomainsDirOverride(domains);
  const dir = path.join(domains, 'alpha', 'wiki', 'concepts');
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < FILES; i++) fs.writeFileSync(path.join(dir, `page-${String(i).padStart(5, '0')}-of-a-knowledge-folder.md`), `# page ${i}\n`);
  shg(gitDir, domains, ['add', '-A']); shg(gitDir, domains, ['commit', '-q', '-m', 'one']);
  shg(gitDir, domains, ['push', '-q', 'origin', 'main']); shg(gitDir, domains, ['fetch', '-q', 'origin']);
  // Stat-dirty files (same bytes, a new mtime: an editor's save, a sync) — the
  // case where git's refresh WRITES the index it reads — and one real change.
  const later = new Date(Date.now() + 5000);
  for (let i = 0; i < 50; i++) fs.utimesSync(path.join(dir, `page-${String(i).padStart(5, '0')}-of-a-knowledge-folder.md`), later, later);
  fs.writeFileSync(path.join(dir, 'page-00100-of-a-knowledge-folder.md'), '# page 100, edited\n');
  const realIndex = path.join(gitDir, 'index');
  const indexBytes = fs.statSync(realIndex).size;
  const realSha = sha(realIndex);
  console.log(`  fixture: ${FILES} files, a real index of ${(indexBytes / 1024).toFixed(0)} KB, 50 stat-dirty files, 1 edit`);

  sync.__resetStatusCache();
  sync.enableStatusCache(true);
  L.__resetGitLimit();

  section('§1 bytes written per idle hour stay under the budget');
  const warm = await sync.getStatus();
  ok(warm.configured === true && warm.changesCount === 1, 'the warm-up reading: 1 file not on GitHub (the edit; the stat-dirty files are not changes)', warm);
  const afterWarm = C.total();
  let last = warm;
  for (let i = 0; i < TICKS; i++) { L.noteWrite(); last = await sync.getStatus(); }
  const idleBytes = C.total() - afterWarm;
  const perHour = (idleBytes / TICKS) * READINGS_PER_HOUR;
  const bySite = {};
  for (const r of C.rows()) bySite[r.site] = (bySite[r.site] || 0) + r.bytes;
  ok(perHour < BUDGET_BYTES_PER_IDLE_HOUR,
    `${TICKS} forced readings wrote ${idleBytes} bytes → ${(perHour / 1048576).toFixed(2)} MB per idle hour (budget ${BUDGET_BYTES_PER_IDLE_HOUR / 1048576} MB; one index copy per reading would be ${((indexBytes * READINGS_PER_HOUR) / 1048576).toFixed(1)} MB)`,
    bySite);
  ok(last.changesCount === 1, 'every forced reading still answers 1', last);
  const stats = sync.__readIndexCopyStats();
  ok(stats.made === 1, `one index copy for ${TICKS + 1} readings of an unchanged index (${stats.made})`, stats);

  section('§2 git refreshes the kept copy once, then writes nothing');
  const keptDir = stats.dir;
  const kept = keptDir ? fs.readdirSync(keptDir).filter((n) => !n.endsWith('.part')).map((n) => path.join(keptDir, n)) : [];
  ok(kept.length === 1, 'one kept copy in the process\'s own temp folder', kept);
  if (kept.length === 1) {
    const st0 = fs.statSync(kept[0], { bigint: true }); const h0 = sha(kept[0]);
    for (let i = 0; i < 5; i++) { L.noteWrite(); await sync.getStatus(); }
    const st1 = fs.statSync(kept[0], { bigint: true });
    ok(st1.mtimeNs === st0.mtimeNs && st1.ino === st0.ino && sha(kept[0]) === h0, 'five more readings: the kept copy\'s bytes, inode and mtime unchanged (git found its stat data clean)');
  }

  section('§3 the answer is still right');
  ok(sha(realIndex) === realSha, 'the real index is byte-identical after every reading (a read never writes it)');
  // Cross-check against plain git diff on a throwaway copy of the real index.
  const scratch = tmp('idlew-x-');
  fs.copyFileSync(realIndex, path.join(scratch, 'index'));
  const plain = shg(gitDir, domains, ['diff', '--name-status', 'HEAD'], { GIT_INDEX_FILE: path.join(scratch, 'index') }).trim().split('\n').filter(Boolean);
  ok(plain.length === last.uncommittedCount, 'the reading equals plain `git diff --name-status HEAD` (dumb cross-check)', { plain, uncommitted: last.uncommittedCount });
  // A commit replaces the real index: a new copy, and the reading follows.
  shg(gitDir, domains, ['add', '-A']); shg(gitDir, domains, ['commit', '-q', '-m', 'two']);
  const afterCommit = await sync.getStatus();
  ok(afterCommit.uncommittedCount === 0 && afterCommit.unpushedCommits === 1, 'after a commit: 0 uncommitted, 1 commit ahead (the new index was read)', afterCommit);
  ok(sync.__readIndexCopyStats().made === 2, 'the commit made exactly one new copy', sync.__readIndexCopyStats());
  ok(path.basename(sync.__readIndexCopyStats().dir).startsWith(`curator-read-index-${process.pid}-`), 'the kept folder is named for its process', sync.__readIndexCopyStats().dir);
  fs.writeFileSync(path.join(dir, 'page-00200-of-a-knowledge-folder.md'), '# page 200, edited\n');
  L.noteWrite();
  const afterEdit = await sync.getStatus();
  ok(afterEdit.uncommittedCount === 1, 'an edit after the commit is seen through the kept copy', afterEdit);

  // v4.18.2: a killed process leaves its kept-index folder; the next one sweeps the stale ones.
  section('stale kept-index folders are swept');
  const base = tmp('idlew-sweep-');
  const mk = (name, ageH, file = true) => {
    const d = path.join(base, name); fs.mkdirSync(d);
    if (file) fs.writeFileSync(path.join(d, 'abc'), 'x');
    const t = new Date(Date.now() - ageH * 3600 * 1000); fs.utimesSync(d, t, t); return d;
  };
  const oldDir = mk('curator-read-index-OLD123', 30);
  const freshDir = mk('curator-read-index-NEW123', 1);
  const otherOld = mk('curator-other-OLD123', 30);
  const nearPrefix = mk('xcurator-read-index-OLD', 30);
  // v4.22.0: the name carries the owner's process id. One whose owner runs is never removed.
  const runs = mk(`curator-read-index-${process.pid}-Ab12Cd`, 30);
  const { spawnSync } = await import('node:child_process');
  const gone = spawnSync(process.execPath, ['-e', '']).pid;
  const dead = mk(`curator-read-index-${gone}-Ab12Cd`, 30);
  const deadFresh = mk(`curator-read-index-${gone}-Ef34Gh`, 1);
  const removed = sync.__sweepStaleReadIndexDirs(base);
  ok(!fs.existsSync(oldDir) && !fs.existsSync(dead) && removed.length === 2, 'a curator-read-index-* folder older than 24 hours is removed (an old name, and one whose process is gone)', removed);
  ok(fs.existsSync(runs), 'a folder whose process still runs is kept, however old');
  ok(fs.existsSync(deadFresh), 'a fresh folder is kept even when its process is gone');
  ok(fs.existsSync(freshDir), 'a folder from the last 24 hours is kept (a live process may own it)');
  ok(fs.existsSync(otherOld) && fs.existsSync(nearPrefix), 'a folder without exactly that prefix is never touched');
  ok(Array.isArray(sync.__sweepStaleReadIndexDirs(path.join(base, 'does-not-exist'))), 'a missing base folder does not throw');
} finally {
  for (const d of cleanup) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* */ } }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
