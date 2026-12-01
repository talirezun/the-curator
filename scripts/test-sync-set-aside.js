#!/usr/bin/env node
/**
 * test-sync-set-aside.js — OFFLINE. Amendment 1 of the Sync fix round:
 * "Another install already syncs this folder" is no longer a dead end.
 *
 * Against REAL git, local bare repositories only (no network, no GitHub):
 *
 *   §1 the facts the card needs: the preflight and setup()'s refusal name the
 *      folder that holds the other connection (~-relative) and its repository
 *      as a connectable address with no credential in it.
 *   §2 set aside: the folder is RENAMED beside the knowledge folder to
 *      `.knowledge-git-set-aside-<date>` — every byte kept, nothing deleted,
 *      the knowledge folder untouched — the re-check finds no other
 *      connection, and the connect then goes on with the repository typed.
 *   §3 a second press: `already: true`, nothing moved, the newest name said.
 *   §4 refusals, each moving nothing: connected; a sync running (the sync
 *      job); git's lock file in that folder; a live page-write lock; a link
 *      instead of a folder; not a git folder; the folder confirmed is not the
 *      one found; a name already taken gets -2.
 *   §5 the route: POST /api/sync/set-aside-foreign — 200 with the outcome,
 *      409 with the refusal's code, 409 while a page write is in flight.
 *   §6 "Use that repository instead": a connect to the other connection's
 *      own address ADOPTS it and changes no file.
 *   §7 hardening (sync fix round, audit 1–3): the folder is REQUIRED (400 at
 *      the route); ANY `*.lock` under the git dir and `gc.pid` refuse; the
 *      rename runs inside the sync job's gate (two presses at once: one
 *      moves, the other is refused, never a 500); a folder that vanishes
 *      before the rename (ENOENT) is `already`; a link at the new name, even
 *      a dangling one, is a clear refusal; the after-rename check refuses.
 *   §8 final round (sync-v8): a folder git keeps that cannot be read refuses
 *      (N2: "cannot tell", never "no lock"); a walk cut short at its cap
 *      refuses (O9); a set-aside never replaces the last sync RUN (O1).
 */
import { execSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm, readFile, readdir, symlink, chmod } from 'node:fs/promises';
import { existsSync, lstatSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';

import {
  __setSyncTestOverrides, preflightSetup, setup, syncRefusalOf, disconnect, setAsideForeignSyncRepo,
  __setSetAsideHooksForTest, findGitLocks, __testing as T,
} from '../src/brain/sync.js';
import { __setDomainsDirOverride } from '../src/brain/config.js';
import { runSyncJob, __resetSyncJobForTest, getSyncJob } from '../src/brain/sync-job.js';
import { registerWrite } from '../src/brain/write-registry.js';
import syncRouter from '../src/routes/sync.js';

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 800) : '')); }
}
const section = (t) => console.log('\n' + t);
const cleanup = [];
async function tmp(prefix) { const d = await mkdtemp(path.join(tmpdir(), prefix)); cleanup.push(d); return d; }
const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'pipe', env: GIT_ENV }).toString();
const inRepo = (gitDir, wt, cmd) => sh(`git --git-dir="${gitDir}" --work-tree="${wt}" ${cmd}`);

async function treeHash(dir) {
  const h = createHash('sha256');
  async function walk(d, rel) {
    let es = [];
    try { es = await readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of es.sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) await walk(p, r);
      else { h.update(r + '\0'); h.update(await readFile(p)); }
    }
  }
  await walk(dir, '');
  return h.digest('hex');
}

/**
 * A world: a knowledge folder `<base>/domains`, the OTHER copy's connection
 * `<base>/.knowledge-git` pointing at remote A (with a token in its address,
 * as a configured install has), this install's own git dir elsewhere.
 */
async function world(label) {
  const base = await tmp('sa-' + label + '-');
  const domains = path.join(base, 'domains');
  await mkdir(path.join(domains, 'proj', 'wiki'), { recursive: true });
  await writeFile(path.join(domains, 'proj', 'CLAUDE.md'), 'schema\n');
  await writeFile(path.join(domains, 'proj', 'wiki', 'a.md'), '# a\n');
  __setDomainsDirOverride(domains);
  const remoteA = path.join(base, 'a.git');
  const remoteB = path.join(base, 'b.git');
  sh(`git init --bare -q -b main "${remoteA}"`);
  sh(`git init --bare -q -b main "${remoteB}"`);
  const other = path.join(base, '.knowledge-git');
  await mkdir(other, { recursive: true });
  inRepo(other, domains, 'init -q -b main');
  inRepo(other, domains, 'config user.email t@t');
  inRepo(other, domains, 'config user.name t');
  inRepo(other, domains, 'config commit.gpgsign false');
  inRepo(other, domains, `remote add origin "file://${remoteA}"`);
  inRepo(other, domains, 'add -A');
  inRepo(other, domains, 'commit -qm first');
  inRepo(other, domains, 'push -q -u origin main');
  const app = path.join(base, 'appdata');
  await mkdir(app, { recursive: true });
  const gitDir = path.join(app, '.knowledge-git');
  const configFile = path.join(app, '.sync-config.json');
  __setSyncTestOverrides({ gitDir, configFile });
  return { base, domains, other, remoteA, remoteB, gitDir, configFile };
}
async function refusalOf(fn) {
  try { await fn(); return null; } catch (err) { return syncRefusalOf(err) || { code: 'THREW', message: err.message }; }
}
const today = T.localDateStamp();

try {
  // ═══════════════════════════════════════════════════════════════════════
  section('§1 the facts the card needs');
  // ═══════════════════════════════════════════════════════════════════════
  {
    const w = await world('facts');
    // A configured install embeds its token in the address: the card must never show it, and the
    // connectable address must never carry it.
    // A token in GitHub's shape, built at run time (no credential-shaped literal in the repository).
    const fakeTok = ['ghp', 'SYNTHETIC'.padEnd(36, '0')].join('_');
    inRepo(w.other, w.domains, `remote set-url origin "https://x-access-token:${fakeTok}@github.com/friend/my-mini-brain.git"`);
    const d = await T.detectForeignSyncRepo('https://github.com/me/mine');
    ok(d && typeof d.folder === 'string' && d.folder.endsWith(path.basename(w.base) + '/.knowledge-git'), 'the folder that holds the other connection is named', d && d.folder);
    ok(d && d.repoUrl === 'https://github.com/friend/my-mini-brain', 'its repository as an address the connect form takes, no credential', d && d.repoUrl);
    ok(d && !/ghp_/.test(JSON.stringify(d)), 'no token anywhere in what goes to the page');
    ok(T.connectableRepoUrl('git@github.com:o/r.git') === 'https://github.com/o/r', 'an SSH address is said as https');
    ok(T.connectableRepoUrl(null) === null && T.connectableRepoUrl('https://x y@github.com/o/r') === null, 'no address, or a malformed one: null (the card then offers only Set aside)');
    inRepo(w.other, w.domains, `remote set-url origin "file://${w.remoteA}"`);
    const pre = await preflightSetup('file://' + w.remoteB, 'tok');
    ok(pre.foreignSyncRepo && pre.foreignSyncRepo.matchesRequestedRepo === false && pre.foreignSyncRepo.repoUrl === 'file://' + w.remoteA && /\.knowledge-git$/.test(pre.foreignSyncRepo.folder),
      'the preflight carries the folder and the address', JSON.stringify(pre.foreignSyncRepo));
    const r = await refusalOf(() => setup('file://' + w.remoteB, 'tok', 'push'));
    ok(r && r.code === 'foreign-sync-repo' && r.details.otherRepoUrl === 'file://' + w.remoteA && /\.knowledge-git$/.test(r.details.otherFolder) && /through the folder .*\.knowledge-git/.test(r.message),
      'setup()\'s refusal names the folder and carries the address', r && JSON.stringify(r));
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§2 set aside: a rename beside the knowledge folder, then the connect goes on');
  // ═══════════════════════════════════════════════════════════════════════
  {
    const w = await world('go');
    const before = await treeHash(w.other);
    const folderBefore = await treeHash(w.domains);
    const shown = (await T.detectForeignSyncRepo(null)).folder;
    const out = await setAsideForeignSyncRepo({ expectFolder: shown });
    const target = path.join(w.base, '.knowledge-git-set-aside-' + today);
    ok(out.ok === true && out.already === false && out.toName === '.knowledge-git-set-aside-' + today, 'renamed to .knowledge-git-set-aside-<date>', JSON.stringify(out));
    ok(!existsSync(w.other) && existsSync(target), 'the old name is gone; the new one is beside it, in the same folder');
    ok((await treeHash(target)) === before, 'EVERY byte of the other connection is kept (a rename, never a delete)');
    ok((await treeHash(w.domains)) === folderBefore, 'the knowledge folder is untouched');
    ok(/To undo, rename \.knowledge-git-set-aside-\d{4}-\d\d-\d\d back to \.knowledge-git/.test(out.undo), 'the outcome says how to undo', out.undo);
    ok((await T.detectForeignSyncRepo(null)) === null, 'the re-check: no other connection is detected now');
    let r = null;
    let err = null;
    try { r = await setup('file://' + w.remoteB, 'tok', 'push'); } catch (e) { err = e; }
    ok(!err && r && !r.adopted, 'the connect then goes on, with the repository that was typed', err && err.message);
    ok(existsSync(path.join(target, 'HEAD')) && inRepo(target, w.domains, 'config --get remote.origin.url').trim() === 'file://' + w.remoteA, 'and the set-aside connection still points where it did');
    await disconnect();

    // §3 a second press
    section('§3 a second press');
    const again = await setAsideForeignSyncRepo({ expectFolder: shown });
    ok(again.ok === true && again.already === true && again.toName === '.knowledge-git-set-aside-' + today, 'already: true, and it names where the folder went', JSON.stringify(again));
    ok(existsSync(target) && (await treeHash(target)) === before, 'nothing moved');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§4 refusals move nothing');
  // ═══════════════════════════════════════════════════════════════════════
  {
    const w = await world('refuse');
    const F = (await T.detectForeignSyncRepo(null)).folder;
    const before = await treeHash(w.other);
    const still = async () => existsSync(path.join(w.other, 'HEAD')) && (await treeHash(w.other)) === before && !(await readdir(w.base)).some((n) => n.includes('set-aside'));

    // a sync running (the sync job — the app's one-sync-at-a-time lock)
    let release;
    const gate = new Promise((res) => { release = res; });
    const job = runSyncJob('sync', () => gate).catch(() => {});
    let r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    ok(r && r.code === 'sync_running' && await still(), 'a sync running: refused, nothing moved', JSON.stringify(r));
    release({});
    await job;
    __resetSyncJobForTest();

    // git's lock file: the other copy is writing in it (or left a lock behind)
    await writeFile(path.join(w.other, 'index.lock'), '');
    r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    await rm(path.join(w.other, 'index.lock'));
    ok(r && r.code === 'set-aside-busy' && /index\.lock/.test(r.message) && /delete index\.lock/.test(r.message) && await still(), 'git\'s index.lock in that folder: refused, and the message says what to do', r && r.message);
    await writeFile(path.join(w.other, 'refs', 'heads', 'main.lock'), '');
    r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    await rm(path.join(w.other, 'refs', 'heads', 'main.lock'));
    ok(r && r.code === 'set-aside-busy' && await still(), 'a ref lock: refused');

    // a live page-write lock (PID alive: this process)
    await writeFile(path.join(w.domains, 'proj', '.write-lock'), JSON.stringify({ pid: process.pid, startedAt: Date.now(), op: 'ingest' }));
    r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    ok(r && r.code === 'set-aside-busy' && /proj/.test(r.message) && await still(), 'a live write lock on a domain: refused', r && r.message);
    // a dead PID's lock does not block
    await writeFile(path.join(w.domains, 'proj', '.write-lock'), JSON.stringify({ pid: 2147483000, startedAt: Date.now(), op: 'ingest' }));
    ok((await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: '~/somewhere/else/.knowledge-git' })) || {}).code === 'set-aside-changed' && await still(),
      'the folder confirmed is not the one found now: refused (and a dead PID\'s lock did not block first)');
    await rm(path.join(w.domains, 'proj', '.write-lock'));

    // connected: this install has its own connection
    await writeFile(w.configFile, JSON.stringify({ repoUrl: 'file://' + w.remoteB, token: '' }));
    await mkdir(w.gitDir, { recursive: true });
    sh(`git init -q "${w.gitDir}"`);
    r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    ok(r && r.code === 'set-aside-connected' && await still(), 'connected here: refused (Disconnect, then connect, is that case\'s way)', JSON.stringify(r));
    await rm(w.configFile);
    await rm(w.gitDir, { recursive: true, force: true });

    // a name already taken gets -2, never overwrites
    await mkdir(path.join(w.base, '.knowledge-git-set-aside-' + today));
    await writeFile(path.join(w.base, '.knowledge-git-set-aside-' + today, 'keep.txt'), 'earlier\n');
    const out = await setAsideForeignSyncRepo({ expectFolder: F });
    ok(out.toName === '.knowledge-git-set-aside-' + today + '-2' && (await readFile(path.join(w.base, '.knowledge-git-set-aside-' + today, 'keep.txt'), 'utf8')) === 'earlier\n',
      'a name already taken: -2, the earlier copy untouched', JSON.stringify(out));
    ok((await treeHash(path.join(w.base, out.toName))) === before, 'and the copy is whole');
  }
  {
    // a link instead of a folder; a folder that is not a connection
    const w = await world('shape');
    const F = (await T.detectForeignSyncRepo(null)).folder;
    const real = path.join(w.base, 'elsewhere.git');
    execSync(`mv "${w.other}" "${real}"`);
    await symlink(real, w.other);
    let r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    ok(r && r.code === 'set-aside-not-a-folder' && lstatSync(w.other).isSymbolicLink() && existsSync(path.join(real, 'HEAD')), 'a link: refused, the link and its target untouched', JSON.stringify(r));
    await rm(w.other);
    await mkdir(w.other);
    await writeFile(path.join(w.other, 'notes.txt'), 'x\n');
    r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    ok(r && (r.code === 'set-aside-not-a-connection') && existsSync(path.join(w.other, 'notes.txt')), 'a folder that is not a connection: refused', JSON.stringify(r));
  }
  {
    // never this install's OWN default git dir, even when it sits at the candidate's place
    const w = await world('own');
    const F = (await T.detectForeignSyncRepo(null)).folder;
    __setSyncTestOverrides({ gitDir: w.other, configFile: w.configFile });
    const r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    ok(r && r.code === 'set-aside-not-contained' && existsSync(path.join(w.other, 'HEAD')), 'this install\'s own git dir is never moved', JSON.stringify(r));
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§5 the route');
  // ═══════════════════════════════════════════════════════════════════════
  {
    const app = express();
    app.use(express.json());
    app.use('/api/sync', syncRouter);
    const server = await new Promise((res) => { const s = app.listen(0, '127.0.0.1', () => res(s)); });
    const url = `http://127.0.0.1:${server.address().port}/api/sync/set-aside-foreign`;
    const post = async (body) => { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
    try {
      const w = await world('route');
      const shown = (await T.detectForeignSyncRepo(null)).folder;
      for (const [label, body] of [['no body', undefined], ['no folder', {}], ['an empty folder', { folder: '  ' }], ['a non-string folder', { folder: ['x'] }]]) {
        const r0 = await post(body);
        ok(r0.status === 400 && r0.body.code === 'set-aside-folder-missing' && existsSync(w.other), label + ': 400 set-aside-folder-missing, nothing moved', JSON.stringify(r0));
      }
      const release = registerWrite('proj', 'ingest');
      let r = await post({ folder: shown });
      ok(r.status === 409 && existsSync(w.other), 'a page write in flight: 409, nothing moved', JSON.stringify(r));
      release();
      r = await post({ folder: '~/not/it/.knowledge-git' });
      ok(r.status === 409 && r.body.code === 'set-aside-changed' && existsSync(w.other), 'a folder that is not the one found: 409 set-aside-changed', JSON.stringify(r));
      r = await post({ folder: shown });
      ok(r.status === 200 && r.body.ok && r.body.toName === '.knowledge-git-set-aside-' + today && !existsSync(w.other), '200: the outcome, the folder renamed', JSON.stringify(r));
      r = await post({ folder: shown });
      ok(r.status === 200 && r.body.already === true, 'a second press: 200, already', JSON.stringify(r));
    } finally { server.close(); }
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§6 "Use that repository instead" adopts it, and no file changes');
  // ═══════════════════════════════════════════════════════════════════════
  {
    const w = await world('use');
    const folderBefore = await treeHash(w.domains);
    const d = await T.detectForeignSyncRepo('file://' + w.remoteB);
    const pre = await preflightSetup(d.repoUrl, 'tok');
    ok(pre.foreignSyncRepo && pre.foreignSyncRepo.matchesRequestedRepo === true && pre.recommendedMode === 'adopt', 'the preflight with that address: the same repository, adopt');
    let r = null;
    try { r = await setup(d.repoUrl, 'tok', 'pull'); } catch (e) { r = { err: e.message }; }
    ok(r && r.adopted === true, 'the connect adopts it', JSON.stringify(r));
    ok((await treeHash(w.domains)) === folderBefore, 'not one file in the knowledge folder changed ("your files stay as they are")');
    ok(existsSync(path.join(w.other, 'HEAD')), 'the other connection stays where it is (adopted, not moved)');
    await disconnect();
    ok(existsSync(path.join(w.other, 'HEAD')), 'and Disconnect never deletes an adopted connection');
  }
  // ═══════════════════════════════════════════════════════════════════════
  section('§7 hardening: folder required, every lock, the job gate, ENOENT, links, the after-check');
  // ═══════════════════════════════════════════════════════════════════════
  {
    const w = await world('hard');
    const F = (await T.detectForeignSyncRepo(null)).folder;
    const before = await treeHash(w.other);
    const still = async () => existsSync(path.join(w.other, 'HEAD')) && (await treeHash(w.other)) === before && !(await readdir(w.base)).some((n) => n.includes('set-aside'));
    for (const v of [undefined, null, '', '   ', 7]) {
      const r = await refusalOf(() => setAsideForeignSyncRepo(v === undefined ? {} : { expectFolder: v }));
      ok(r && r.code === 'set-aside-folder-missing' && await still(), 'no folder named (' + JSON.stringify(v) + '): refused, nothing moved', JSON.stringify(r));
    }
    ok((await refusalOf(() => setAsideForeignSyncRepo())).code === 'set-aside-folder-missing', 'called with nothing at all: refused');
    // Every lock git can leave, anywhere under the folder.
    for (const rel of [['refs', 'heads', 'master.lock'], ['refs', 'remotes', 'origin', 'HEAD.lock'], ['objects', 'maintenance.lock'], ['gc.pid'], ['logs', 'HEAD.lock'], ['refs', 'tags', 'deep', 'v1.lock']]) {
      const f = path.join(w.other, ...rel);
      await mkdir(path.dirname(f), { recursive: true });
      await writeFile(f, '');
      const found = await findGitLocks(w.other);
      const r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
      await rm(f);
      ok(found.locks.includes(path.join(...rel)) && r && r.code === 'set-aside-busy' && r.message.includes(path.join(...rel)) && await still(),
        path.join(...rel) + ': found, refused, named, nothing moved', JSON.stringify([found, r]));
    }
    ok((await findGitLocks(w.other)).locks.length === 0, 'with no lock left: none found');
    // Two presses at once: one moves the folder, the other is refused by the job gate — never a 500.
    const [a, b] = await Promise.all([
      refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F })),
      refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F })),
    ]);
    ok(a === null && b && b.code === 'sync_running', 'two presses at once: the first moves it, the second is refused sync_running', JSON.stringify([a, b]));
    const moved = path.join(w.base, '.knowledge-git-set-aside-' + today);
    ok(existsSync(moved) && (await treeHash(moved)) === before && !existsSync(w.other), 'and the folder moved exactly once, whole');
    // Put it back for the next cases.
    execSync(`mv "${moved}" "${w.other}"`);
    // A dangling link at the new name: a clear refusal, never a rename onto it, never a 500.
    await symlink(path.join(w.base, 'nowhere-at-all'), moved);
    let r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    ok(r && r.code === 'set-aside-target-link' && /is a link/.test(r.message) && lstatSync(moved).isSymbolicLink() && await treeHash(w.other) === before,
      'a dangling link at the new name: refused set-aside-target-link, the link and the folder untouched', JSON.stringify(r));
    await rm(moved);
    // The folder vanishes between the checks and the rename (another press, by hand): `already`.
    __setSetAsideHooksForTest({ beforeRename: async ({ candidate }) => { execSync(`mv "${candidate}" "${path.join(w.base, 'moved-by-hand')}"`); } });
    let out = null;
    try { out = await setAsideForeignSyncRepo({ expectFolder: F }); } catch (e) { out = { threw: e.message }; }
    __setSetAsideHooksForTest({});
    ok(out && out.ok === true && out.already === true, 'ENOENT at the rename: already, never an error', JSON.stringify(out));
    execSync(`mv "${path.join(w.base, 'moved-by-hand')}" "${w.other}"`);
    // The after-check: something is back at the old name right after the rename → refused, said.
    __setSetAsideHooksForTest({ afterRename: async ({ candidate }) => { await mkdir(candidate); } });
    r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    __setSetAsideHooksForTest({});
    ok(r && r.code === 'set-aside-unverified' && /did not agree/.test(r.message), 'the after-rename check: refused set-aside-unverified when the old name is back', JSON.stringify(r));
  }
  // ═══════════════════════════════════════════════════════════════════════
  section('§8 final round: an unreadable folder, a walk cut short, the last run kept');
  // ═══════════════════════════════════════════════════════════════════════
  {
    const w = await world('final');
    const F = (await T.detectForeignSyncRepo(null)).folder;
    const before = await treeHash(w.other);
    const still = async () => existsSync(path.join(w.other, 'HEAD')) && (await treeHash(w.other)) === before && !(await readdir(w.base)).some((n) => n.includes('set-aside'));
    // N2: a folder inside the git dir that cannot be read may hold a lock — "cannot tell".
    const locked = path.join(w.other, 'refs', 'sealed');
    await mkdir(locked, { recursive: true });
    await writeFile(path.join(locked, 'main.lock'), '');
    await chmod(locked, 0o000);
    let found = null; let r = null;
    try {
      found = await findGitLocks(w.other);
      r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    } finally { await chmod(locked, 0o755); }
    ok(found && found.complete === false && found.unreadable === path.join('refs', 'sealed'), 'N2: an unreadable folder makes the walk incomplete and is named', JSON.stringify(found));
    ok(r && r.code === 'set-aside-busy' && /could not read/.test(r.message) && r.message.includes(path.join('refs', 'sealed')), 'N2: set aside refuses set-aside-busy and says it could not read that folder', JSON.stringify(r));
    await rm(locked, { recursive: true, force: true });
    ok(await still(), 'and nothing moved');
    // O9: a walk cut short at its cap refuses (it cannot tell either).
    const capped = await findGitLocks(w.other, { max: 3 });
    ok(capped.complete === false && capped.unreadable === null, 'O9: a walk past its cap is incomplete (not unreadable)', JSON.stringify(capped));
    ok((await findGitLocks(w.other)).complete === true, 'O9 control: the full walk of the same folder completes');
    __setSetAsideHooksForTest({ lockWalkMax: 3 });
    r = await refusalOf(() => setAsideForeignSyncRepo({ expectFolder: F }));
    __setSetAsideHooksForTest({});
    ok(r && r.code === 'set-aside-busy' && /too many files/.test(r.message) && await still(), 'O9: set aside refuses when the walk is cut short, nothing moved', JSON.stringify(r));
    // O1: a set-aside runs inside the job's gate but never replaces the LAST RUN.
    __resetSyncJobForTest();
    await runSyncJob('push', async () => ({ pushed: 2 }));
    const lastBefore = JSON.stringify(getSyncJob().last);
    const out = await setAsideForeignSyncRepo({ expectFolder: F });
    ok(out && out.ok === true && !existsSync(w.other), 'the set-aside itself went ahead', JSON.stringify(out));
    ok(JSON.stringify(getSyncJob().last) === lastBefore && /"kind":"push"/.test(lastBefore), 'O1: the last sync run is still the push (record: false)', JSON.stringify([lastBefore, getSyncJob().last]));
  }
} finally {
  __setSetAsideHooksForTest({});
  __setSyncTestOverrides({});
  __setDomainsDirOverride(null);
  for (const d of cleanup) await rm(d, { recursive: true, force: true }).catch(() => {});
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
