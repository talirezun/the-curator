#!/usr/bin/env node
/**
 * v4.13.0 (N-5, CONTRACT §1.7, §6-4, §6-8): the opt-in automatic backup —
 * src/brain/auto-backup.js and GET/PUT /api/sync/auto — over REAL git (a
 * file:// bare remote, two computers).
 *
 *   §1 OFF BY DEFAULT: nothing runs, the setting reads false, the status says so.
 *   §2 PUSH ONLY: a tick sends this computer's change; when GitHub holds a
 *      change this computer lacks, it is refused (`waiting-for-back-up-now`)
 *      and NOTHING is brought in (the other computer's file is not here).
 *      Paused until a person presses Back up now; then it resumes.
 *   §3 NEVER ANSWERS A DELETION QUESTION: a push the guard stops is
 *      `needs-you-deletions`, GitHub keeps every file, and the next tick does
 *      not try again until a press.
 *   §4 NEVER DURING A JOB: a running sync job, a wiki write, an update, an
 *      ingest job, an AI comparison → `skipped-busy`, nothing pushed.
 *   §5 Its runs never become the sync job's `last` (record: false), so the
 *      C-10 rules see only what people ran (§6-8 quiet state).
 *   §6 The routes: PUT {enabled} only (400 invalid-body otherwise), 409
 *      sync-not-configured; GET /api/sync/status carries `auto`.
 *
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR / CURATOR_TEST_DOMAINS_DIR / HOME,
 * CURATOR_NO_OPEN=1, file:// remotes only.
 */
import { execSync } from 'child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, unlinkSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import http from 'node:http';

const ROOT_TMP = mkdtempSync(path.join(tmpdir(), 'curator-auto-backup-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT_TMP, 'user-data');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(ROOT_TMP, 'unused-domains');
process.env.CURATOR_NO_OPEN = '1';
process.env.CURATOR_TEST_NO_COMPUTER_FILE = '1';
process.env.HOME = path.join(ROOT_TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_DOMAINS_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });

const sync = await import('../src/brain/sync.js');
const config = await import('../src/brain/config.js');
const auto = await import('../src/brain/auto-backup.js');
const job = await import('../src/brain/sync-job.js');
const writes = await import('../src/brain/write-registry.js');
const { __setDomainsDirOverride } = config;
const { __setSyncTestOverrides, __setSyncInstallIdForTest, setup } = sync;

const sh = (cmd, cwd = ROOT_TMP) => execSync(cmd, { cwd, stdio: 'pipe', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' } }).toString();
let passed = 0, failed = 0;
function ok(cond, msg, detail) {
  if (cond) { passed++; return; }
  failed++;
  console.log(`  ✗ ${msg}${detail !== undefined ? '\n      ' + String(detail).slice(0, 500) : ''}`);
}
const section = (t) => console.log(`\n${t}`);

let n = 0;
function computer(name, id, remote) {
  const dir = path.join(ROOT_TMP, `${name}-${++n}`);
  mkdirSync(dir);
  const c = {
    name, id, domains: path.join(dir, 'folder'), gitDir: path.join(dir, 'gitdir'), configFile: path.join(dir, 'sync.json'), url: `file://${remote}`,
    use() {
      __setDomainsDirOverride(c.domains);
      __setSyncTestOverrides({ gitDir: c.gitDir, configFile: c.configFile });
      __setSyncInstallIdForTest(() => c.id);
      return c;
    },
  };
  mkdirSync(c.domains);
  return c.use();
}
const remote = path.join(ROOT_TMP, 'remote.git');
sh(`git init -q --bare -b main "${remote}"`);
const remoteFiles = () => sh(`git --git-dir="${remote}" ls-tree -r --name-only main`).split('\n').filter(Boolean);
const remoteHead = () => sh(`git --git-dir="${remote}" rev-parse main`).trim();

// Quiet deps for the busy signals (the real ones read modules this suite does not start).
const QUIET = { busy: async () => false };

section('§1 off by default');
{
  auto.__resetAutoBackupForTest();
  auto.__setAutoBackupDepsForTest(QUIET);
  ok(config.getAutoBackup() === false, '★ the setting reads OFF on a fresh install');
  const st = await auto.autoBackupStatus();
  ok(st.enabled === false && st.intervalMin === 15 && st.last === null && st.nextAt === null, 'status: off, every 15 min, no last, no next', JSON.stringify(st));
  let pushed = 0;
  auto.__setAutoBackupDepsForTest({ ...QUIET, configured: async () => true, push: async () => { pushed++; return { pushed: true }; } });
  ok(await auto.runAutoBackupOnce() === null && pushed === 0, '★ a tick while off runs nothing');
  auto.__setAutoBackupDepsForTest(QUIET);
}

const A = computer('a', 'aaaa01', remote);
mkdirSync(path.join(A.domains, 'd', 'wiki'), { recursive: true });
writeFileSync(path.join(A.domains, 'd', 'CLAUDE.md'), 'schema\n');
for (let i = 1; i <= 8; i++) writeFileSync(path.join(A.domains, 'd', 'wiki', `p${i}.md`), `# P${i}\n`);
await setup(A.url, 't', 'push');
await sync.push();
const B = computer('b', 'bbbb02', remote);
await setup(B.url, 't', 'pull');
B.use();

section('§2 push only');
{
  A.use();
  config.setAutoBackup(true);
  ok(config.getAutoBackup() === true, 'turned on');
  writeFileSync(path.join(A.domains, 'd', 'wiki', 'from-a.md'), '# From A\n');
  const o1 = await auto.runAutoBackupOnce();
  ok(o1 && o1.outcome === 'sent', '★ a tick with a change here → sent', JSON.stringify(o1));
  ok(remoteFiles().includes('d/wiki/from-a.md'), '…and GitHub has it');
  const o2 = await auto.runAutoBackupOnce();
  ok(o2 && o2.outcome === 'nothing', 'a tick with nothing to send → nothing');
  // B sends a change; A changes something too; A's tick must NOT bring B's in.
  B.use();
  writeFileSync(path.join(B.domains, 'd', 'wiki', 'from-b.md'), '# From B\n');
  await sync.sync();
  A.use();
  writeFileSync(path.join(A.domains, 'd', 'wiki', 'from-a2.md'), '# From A 2\n');
  const headB = remoteHead();
  const o3 = await auto.runAutoBackupOnce();
  ok(o3 && o3.outcome === 'waiting-for-back-up-now', '★ GitHub ahead → waiting-for-back-up-now', JSON.stringify(o3));
  ok(!existsSync(path.join(A.domains, 'd', 'wiki', 'from-b.md')), '★ PUSH ONLY: the other computer’s change was NOT brought in');
  ok(remoteHead() === headB, '…and GitHub is unchanged');
  ok((await auto.autoBackupStatus()).paused === 'waiting-for-back-up-now', 'the status says it is paused, and why');
  ok((await auto.autoBackupStatus()).nextAt === null, '…with no next time while paused');
  const o4 = await auto.runAutoBackupOnce();
  ok(o4 === null && remoteHead() === headB, '★ paused: the next tick does not try again');
  // A person presses Back up now (a finished manual sync job) → it resumes.
  await job.runSyncJob('sync', () => sync.sync());
  ok(existsSync(path.join(A.domains, 'd', 'wiki', 'from-b.md')), 'the PERSON’S Back up now brought B’s change in');
  writeFileSync(path.join(A.domains, 'd', 'wiki', 'from-a3.md'), '# From A 3\n');
  const o5 = await auto.runAutoBackupOnce();
  ok(o5 && o5.outcome === 'sent' && remoteFiles().includes('d/wiki/from-a3.md'), '★ after the press it resumes', JSON.stringify(o5));
}

section('§3 never answers a deletion question');
{
  A.use();
  for (let i = 1; i <= 8; i++) unlinkSync(path.join(A.domains, 'd', 'wiki', `p${i}.md`));
  const before = remoteFiles();
  const o = await auto.runAutoBackupOnce();
  ok(o && o.outcome === 'needs-you-deletions', '★ 8 deletions → needs-you-deletions', JSON.stringify(o));
  const after = remoteFiles();
  ok(before.filter((f) => /\/p\d\.md$/.test(f)).length === 8 && after.filter((f) => /\/p\d\.md$/.test(f)).length === 8, '★ GitHub keeps every file: it never confirmed the deletions itself');
  ok((await auto.runAutoBackupOnce()) === null, 'paused: no second try');
  ok(job.getSyncJob().last.kind === 'sync', '§5 the automatic runs never became the sync job’s last (C-10 sees only people’s runs)', JSON.stringify(job.getSyncJob().last).slice(0, 200));
  // Turning it off and on clears the pause (a person decided).
  auto.noteAutoBackupChanged(true);
  ok((await auto.autoBackupStatus()).paused === null, 'off-and-on clears the pause');
  for (let i = 1; i <= 8; i++) writeFileSync(path.join(A.domains, 'd', 'wiki', `p${i}.md`), `# P${i}\n`);
}

section('§4 never during a job');
{
  A.use();
  writeFileSync(path.join(A.domains, 'd', 'wiki', 'busy.md'), '# Busy\n');
  const head = remoteHead();
  auto.__setAutoBackupDepsForTest(null); // the REAL busy signals
  const w = writes.registerWrite('d', 'ingest');
  const o1 = await auto.runAutoBackupOnce();
  ok(o1 && o1.outcome === 'skipped-busy' && remoteHead() === head, '★ a wiki write in flight → skipped-busy, nothing sent', JSON.stringify(o1));
  if (typeof w === 'function') w(); else if (w && typeof w.release === 'function') w.release(); else if (w && typeof w.done === 'function') w.done();
  writes.beginUpdate();
  ok((await auto.runAutoBackupOnce())?.outcome === 'skipped-busy' && remoteHead() === head, '★ an update in progress → skipped-busy');
  writes.endUpdate();
  let release;
  const held = job.runSyncJob('push', () => new Promise((r) => { release = r; }));
  ok((await auto.runAutoBackupOnce())?.outcome === 'skipped-busy' && remoteHead() === head, '★ a sync job running → skipped-busy');
  release({ pushed: false });
  await held;
  auto.__setAutoBackupDepsForTest({ busy: async () => true });
  ok((await auto.runAutoBackupOnce())?.outcome === 'skipped-busy', 'an ingest / AI job (the busy signal) → skipped-busy');
  auto.__setAutoBackupDepsForTest(QUIET);
  ok((await auto.runAutoBackupOnce())?.outcome === 'sent', 'once quiet, the next tick sends');
}

const gitA = (args) => sh(`git --git-dir="${A.gitDir}" --work-tree="${A.domains}" ${args}`);

section('§7 a merge that stopped part-way is a question for a person (audit F1)');
{
  // B sends a change; A brings it in BY HAND with a merge that stops before
  // its commit (MERGE_HEAD in A's sync repository) — the C-10 need "A backup
  // stopped part-way". A push would commit (conclude) that merge and send it.
  B.use();
  await job.runSyncJob('sync', () => sync.sync());
  writeFileSync(path.join(B.domains, 'd', 'wiki', 'from-b-f1.md'), '# From B F1\n');
  await sync.sync();
  A.use();
  auto.__setAutoBackupDepsForTest(QUIET);
  gitA('fetch -q origin');
  gitA('-c user.name=t -c user.email=t@example.invalid merge --no-ff --no-commit origin/main');
  ok(sync.mergeInProgress() === true, 'the hand-made stopped merge is there (MERGE_HEAD)');
  writeFileSync(path.join(A.domains, 'd', 'wiki', 'from-a-f1.md'), '# From A F1\n');
  const headBefore = gitA('rev-parse HEAD').trim();
  const remoteBefore = remoteHead();
  const o = await auto.runAutoBackupOnce();
  ok(o && o.outcome === 'waiting-for-back-up-now', '★ one tick over a stopped merge → paused (waiting-for-back-up-now)', JSON.stringify(o));
  ok((await auto.autoBackupStatus()).paused === 'waiting-for-back-up-now', '★ …the status says paused');
  ok(gitA('rev-parse HEAD').trim() === headBefore, '★ nothing committed: HEAD unchanged (the merge was NOT concluded)');
  ok(remoteHead() === remoteBefore, '★ nothing pushed: GitHub unchanged');
  ok(sync.mergeInProgress() === true, '…and the stopped merge is still there for the person');
  ok((await auto.runAutoBackupOnce()) === null && remoteHead() === remoteBefore, 'paused: the next tick does not try');
}

section('§8 a finished Back up now ends the pause AT ONCE (audit F3)');
{
  A.use();
  if (sync.mergeInProgress()) gitA('merge --abort');
  // The person presses Back up now (a finished manual sync job).
  await job.runSyncJob('sync', () => sync.sync());
  process.env.CURATOR_AUTO_BACKUP_TIMER = '1';
  auto.startAutoBackup();
  const st = await auto.autoBackupStatus();
  ok(st.paused === null, '★ right after the press the status is NOT paused (no tick needed)', JSON.stringify(st));
  ok(typeof st.nextAt === 'string' && Number.isFinite(Date.parse(st.nextAt)), '★ …and says when the next automatic backup is', JSON.stringify(st));
  ok(config.getAutoBackupPause() === null, '…and the kept pause is cleared too');
  auto.stopAutoBackup();
  delete process.env.CURATOR_AUTO_BACKUP_TIMER;
}

section('§9 the pause survives a restart (audit F7)');
{
  A.use();
  await new Promise((r) => setTimeout(r, 5)); // the pause comes strictly after §8's press
  let pushes = 0;
  auto.__setAutoBackupDepsForTest({ ...QUIET, push: async () => { pushes++; throw new Error('guard'); }, describe: async () => ({ deletion: true, code: 'x' }) });
  const o = await auto.runAutoBackupOnce();
  ok(o && o.outcome === 'needs-you-deletions' && pushes === 1, 'a deletion question pauses it', JSON.stringify(o));
  const kept = config.getAutoBackupPause();
  ok(kept && kept.reason === 'needs-you-deletions' && Number.isFinite(kept.at), 'the pause is kept in the settings file', JSON.stringify(kept));
  ok(config.getAutoBackup() === true, '…and the autoBackup boolean still reads true');
  // A restart: this process forgets everything in memory.
  auto.__resetAutoBackupForTest();
  auto.__setAutoBackupDepsForTest({ ...QUIET, push: async () => { pushes++; return { pushed: true }; } });
  { const s9 = await auto.autoBackupStatus(); ok(s9.paused === 'needs-you-deletions', '★ after a restart the status still says paused, and why', JSON.stringify({ s9, kept: config.getAutoBackupPause(), last: job.getSyncJob().last })); }
  ok((await auto.runAutoBackupOnce()) === null && pushes === 1, '★ after a restart the first tick does NOT try again');
  await auto.noteAutoBackupChanged(true);
  ok(config.getAutoBackupPause() === null && (await auto.autoBackupStatus()).paused === null, 'off-and-on clears the kept pause too');
  auto.__setAutoBackupDepsForTest(QUIET);
}

section('§9b saves of Claude and ChatGPT stand half made (a power cut)');
{
  A.use();
  await auto.noteAutoBackupChanged(true);
  let pushes = 0; const WHY = 'A backup stopped part-way. Press Back up now to finish it.';
  const refuse = (cause, message) => async () => { pushes++; throw Object.assign(new Error(message), { curatorSyncCode: 'sync-merge-refused', curatorSyncDetails: { cause } }); };
  auto.__setAutoBackupDepsForTest({ ...QUIET, push: refuse('locked', 'Back up is running.') });
  const busy = await auto.runAutoBackupOnce();
  ok(busy && busy.outcome === 'skipped-busy' && (await auto.autoBackupStatus()).paused === null, 'another program makes them right now: this tick is skipped, nothing is paused', JSON.stringify(busy));
  auto.__setAutoBackupDepsForTest({ ...QUIET, push: refuse('half', WHY) });
  const o = await auto.runAutoBackupOnce(), st = await auto.autoBackupStatus();
  ok(o && o.outcome === 'waiting-for-back-up-now' && st.paused === 'waiting-for-back-up-now' && st.pausedWhy === WHY, 'a stop left them so: paused, with the words that say what to press', JSON.stringify({ o, st }));
  ok((await auto.runAutoBackupOnce()) === null && pushes === 2, 'and it does not try again before that press');
  await auto.noteAutoBackupChanged(true);
  auto.__setAutoBackupDepsForTest(QUIET);
}

section('§10 a push that keeps failing adds at most ONE status commit (audit F7)');
{
  A.use();
  delete process.env.CURATOR_TEST_NO_COMPUTER_FILE; // the heartbeat is the subject here
  // GitHub refuses the push itself; the fetch before it still works.
  const hook = path.join(remote, 'hooks', 'pre-receive');
  writeFileSync(hook, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  writeFileSync(path.join(A.domains, 'd', 'wiki', 'f7.md'), '# F7\n');
  const remoteBefore = remoteHead();
  for (let i = 0; i < 3; i++) {
    try { await sync.push(); } catch { /* refused by the hook, as expected */ }
    await new Promise((r) => setTimeout(r, 5)); // a different heartbeat time each attempt
  }
  ok(remoteHead() === remoteBefore, 'the hook refused every push');
  const subjects = gitA(`log --format=%s ${remoteBefore}..HEAD`).split('\n').filter(Boolean);
  const statusCommits = subjects.filter((x) => x.endsWith('this computer’s status')).length;
  ok(statusCommits <= 1, `★ three failing pushes → at most one status commit (got ${statusCommits})`, subjects.join(' | '));
  ok(subjects.length >= 1 && subjects.length <= 2, '…the change commit plus at most one status commit', subjects.join(' | '));
  unlinkSync(hook);
  await job.runSyncJob('push', () => sync.push());
  ok(remoteFiles().includes('d/wiki/f7.md'), 'once GitHub accepts again, the change is sent');
  process.env.CURATOR_TEST_NO_COMPUTER_FILE = '1';
}

section('§10b every unfinished git state is a question for a person (re-audit R1)');
{
  A.use();
  auto.__setAutoBackupDepsForTest(QUIET);
  const gd = A.gitDir;
  const head = gitA('rev-parse HEAD').trim();
  const file = (n) => [() => writeFileSync(path.join(gd, n), head + '\n'), () => unlinkSync(path.join(gd, n))];
  const dir = (n) => [() => mkdirSync(path.join(gd, n)), () => rmSync(path.join(gd, n), { recursive: true, force: true })];
  const STATES = [
    ['a stopped cherry-pick (CHERRY_PICK_HEAD)', ...file('CHERRY_PICK_HEAD')],
    ['a stopped revert (REVERT_HEAD)', ...file('REVERT_HEAD')],
    ['a stopped rebase (rebase-merge/)', ...dir('rebase-merge')],
    ['a stopped rebase (rebase-apply/)', ...dir('rebase-apply')],
    ['a bisect (BISECT_LOG)', ...file('BISECT_LOG')],
    ['a detached HEAD', () => writeFileSync(path.join(gd, 'HEAD'), head + '\n'), () => writeFileSync(path.join(gd, 'HEAD'), 'ref: refs/heads/main\n')],
    // Audit L1: `git checkout -b by-hand` in the backup's git folder. Before
    // the fix push() committed onto it and answered pushed: true while
    // GitHub's main never moved.
    ['a hand-made branch that is not main', () => gitA('checkout -q -b by-hand'), () => { gitA('checkout -q main'); gitA('branch -q -D by-hand'); }],
  ];
  let i = 0;
  for (const [name, make, undo] of STATES) {
    await auto.noteAutoBackupChanged(true); // a clean start: no pause
    make();
    writeFileSync(path.join(A.domains, 'd', 'wiki', 'r1-' + (i++) + '.md'), '# R1 ' + i + '\n');
    const hb = gitA('rev-parse HEAD').trim();
    const rb = remoteHead();
    const o = await auto.runAutoBackupOnce();
    ok(o && o.outcome === 'waiting-for-back-up-now', '★ ' + name + ': one tick → paused, never "sent"', JSON.stringify(o));
    ok(gitA('rev-parse HEAD').trim() === hb && remoteHead() === rb, '★ ' + name + ': nothing committed, nothing pushed (GitHub unchanged)');
    let err = null;
    try { await sync.push(); } catch (e) { err = e; }
    ok(err && err.curatorSyncCode === 'git-state-needs-person' && /Nothing was backed up/.test(err.message) && remoteHead() === rb,
      '★ ' + name + ': Back up now refuses too, in a plain sentence, and sends nothing', err && err.message);
    ok(gitA('rev-parse HEAD').trim() === hb, '★ ' + name + ': Back up now committed nothing, on any branch');
    // Audit L2: pull() (Pull only) refuses the same states, before it writes.
    let perr = null;
    try { await sync.pull(); } catch (e) { perr = e; }
    ok(perr && perr.curatorSyncCode === 'git-state-needs-person' && gitA('rev-parse HEAD').trim() === hb && remoteHead() === rb,
      '★ ' + name + ': Pull only refuses too, and commits nothing', perr ? perr.message : 'no refusal');
    undo();
  }
  ok(sync.gitStateNeedsPerson() === false, 'back on main with nothing unfinished: not a question');
  await auto.noteAutoBackupChanged(true);
}

section('§10c conflict markers a merge done by hand left are a question for a person (audit L3)');
{
  A.use();
  auto.__setAutoBackupDepsForTest(QUIET);
  const g = (args) => gitA('-c user.name=t -c user.email=t@example.invalid ' + args);
  const page = path.join(A.domains, 'd', 'wiki', 'l3.md');
  writeFileSync(page, '# L3\n\nfirst\n');
  await job.runSyncJob('push', () => sync.push());
  ok(remoteFiles().includes('d/wiki/l3.md'), 'setup: the page is on GitHub');
  const BLOCK = '# L3\n\n<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> other\n';
  const refusedEverywhere = async (label, wantFile) => {
    await auto.noteAutoBackupChanged(true);
    const hb = gitA('rev-parse HEAD').trim();
    const rb = remoteHead();
    const o = await auto.runAutoBackupOnce();
    ok(o && o.outcome === 'waiting-for-back-up-now', '★ ' + label + ': one tick → paused, never "sent"', JSON.stringify(o));
    const ast = await auto.autoBackupStatus();
    ok(typeof ast.pausedWhy === 'string' && (ast.pausedWhy.includes(wantFile) || /stopped part-way/.test(ast.pausedWhy)), '★ ' + label + ': the pause carries its sentence (A5)', ast.pausedWhy);
    let err = null;
    try { await sync.push(); } catch (e) { err = e; }
    ok(err && err.curatorSyncCode === 'git-state-needs-person' && /Nothing was backed up/.test(err.message) &&
       err.message.includes(wantFile) && /remove those marker lines/.test(err.message),
      '★ ' + label + ': Back up now refuses in a plain sentence naming the file', err ? err.message : 'no refusal');
    let perr = null;
    try { await sync.pull(); } catch (e) { perr = e; }
    ok(perr && perr.curatorSyncCode === 'git-state-needs-person', '★ ' + label + ': Pull only (its auto-save) refuses too', perr ? perr.message : 'no refusal');
    ok(gitA('rev-parse HEAD').trim() === hb && remoteHead() === rb, '★ ' + label + ': nothing committed, nothing pushed');
  };

  // (1) markers in a changed, uncommitted tracked file.
  writeFileSync(page, BLOCK);
  await refusedEverywhere('markers in a changed file', 'd/wiki/l3.md');
  writeFileSync(page, '# L3\n\nfirst\n');

  // (2) a real merge done by hand that stopped on a conflict (MERGE_HEAD + unmerged path).
  g('checkout -q -b side');
  writeFileSync(page, '# L3\n\nside\n'); g('commit -q -am side');
  g('checkout -q main');
  writeFileSync(page, '# L3\n\nmain\n'); g('commit -q -am main-side');
  try { g('merge side'); } catch { /* the conflict, expected */ }
  ok(sync.mergeInProgress() && /<<<<<<< /.test(readFileSync(page, 'utf8')), 'setup: a hand merge stopped on a conflict');
  await refusedEverywhere('a hand merge stopped on a conflict', 'd/wiki/l3.md');
  {
    let err = null;
    try { await sync.push(); } catch (e) { err = e; }
    ok(err && /a merge that stopped part-way leaves/.test(err.message) && !/by hand/.test(err.message),
      '★ with a merge stopped part-way, the sentence names that merge, never "by hand" (C-10 order: refused before anything finishes it)', err && err.message);
  }
  g('merge --abort'); g('branch -q -D side');

  // Audit A2: a REAL stopped merge whose conflict sits inside a ```js fence of a Markdown page is refused (strict rule).
  const pmd = path.join(A.domains, 'd', 'wiki', 'p.md');
  const fenced = (v) => '# P\n\n```js\nconst v = ' + v + ';\n```\n';
  writeFileSync(pmd, fenced(0)); g('add -A'); g('commit -q -m p-base');
  g('checkout -q -b side2');
  writeFileSync(pmd, fenced(1)); g('commit -q -am p-side');
  g('checkout -q main');
  writeFileSync(pmd, fenced(2)); g('commit -q -am p-main');
  try { g('merge side2'); } catch { /* the conflict, expected */ }
  ok(sync.mergeInProgress() && /```js\n<<<<<<< /.test(readFileSync(pmd, 'utf8')), 'setup: a real merge stopped on a conflict INSIDE a ```js fence');
  {
    const hb = gitA('rev-parse HEAD').trim(); const rb = remoteHead();
    let err = null;
    try { await sync.push(); } catch (e) { err = e; }
    ok(err && err.curatorSyncCode === 'git-state-needs-person' && /d\/wiki\/p\.md/.test(err.message) && remoteHead() === rb && gitA('rev-parse HEAD').trim() === hb,
      '★ A2: a merge conflict inside a Markdown fence is refused — the fence exemption never applies to a merge; nothing committed, nothing pushed', err ? err.message : 'no refusal');
  }
  g('merge --abort'); g('branch -q -D side2');
  writeFileSync(pmd, fenced(2));

  // Re-audit F1: a CLEAN stopped merge (C-10) whose incoming page DOCUMENTS a conflict in a fence is NOT a dead end.
  {
    const DOCB = '# Git conflicts, explained\n\n```text\n<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> other\n```\n';
    B.use();
    await job.runSyncJob('sync', () => sync.sync());
    writeFileSync(path.join(B.domains, 'd', 'wiki', 'explained.md'), DOCB);
    await job.runSyncJob('sync', () => sync.sync());
    A.use();
    gitA('fetch -q origin');
    g('merge --no-ff --no-commit origin/main');
    ok(sync.mergeInProgress() && readFileSync(path.join(A.domains, 'd', 'wiki', 'explained.md'), 'utf8') === DOCB, 'setup: a clean stopped merge brought in a page that documents a conflict');
    let err = null;
    try { await job.runSyncJob('sync', () => sync.sync()); } catch (e) { err = e; }
    ok(!err && !sync.mergeInProgress() && sh(`git --git-dir="${remote}" show main:d/wiki/explained.md`) === DOCB,
      '★ F1: Back up now finishes that merge and sends — a page that only arrived from one side keeps the fence rule', err && err.message);
    // …but a NEW fenced marker block made during a stopped merge — on neither side — is refused (strict).
    // RETIRED FORM (short audit A1): "a page changed from BOTH sides with marks in a fence is refused
    // (strict)" — a fenced example BOTH sides already had is now the page's own text (pinned below).
    B.use();
    writeFileSync(path.join(B.domains, 'd', 'wiki', 'from-b-f1b.md'), '# B again\n');
    await job.runSyncJob('sync', () => sync.sync());
    A.use();
    gitA('fetch -q origin');
    g('merge --no-ff --no-commit origin/main');
    writeFileSync(path.join(A.domains, 'd', 'wiki', 'explained.md'), DOCB + '\n```js\n<<<<<<< ours\na\n=======\nb\n>>>>>>> theirs\n```\n');
    g('add d/wiki/explained.md');
    const rb = remoteHead();
    err = null;
    try { await sync.push(); } catch (e) { err = e; }
    ok(err && err.curatorSyncCode === 'git-state-needs-person' && /explained\.md/.test(err.message) && remoteHead() === rb,
      '★ F1/A1: during a stopped merge, a NEW fenced marker block on neither side is refused (strict)', err ? err.message : 'no refusal');
    ok(err && /to give up this merge, run git merge --abort in a terminal/.test(err.message), '★ A1: during a merge the sentence names the real exit too (git merge --abort)', err && err.message);
    g('merge --abort');
    // Short audit A1: a page with a fenced conflict EXAMPLE, edited on both sides away from the fence, merges
    // cleanly; the merge stopped for ANOTHER reason (modify/delete). Once that is resolved, Back up now sends.
    {
      const ex = path.join(A.domains, 'd', 'wiki', 'example.md');
      const EXB = (top, bottom) => '# Example\n\n' + top + '\n\n```text\n<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> other\n```\n\nmiddle\n\n' + bottom + '\n';
      writeFileSync(ex, EXB('top', 'bottom')); writeFileSync(path.join(A.domains, 'd', 'wiki', 'gone.md'), '# Gone\n');
      await job.runSyncJob('sync', () => sync.sync());
      B.use(); await job.runSyncJob('sync', () => sync.sync());
      writeFileSync(path.join(B.domains, 'd', 'wiki', 'example.md'), EXB('top from B', 'bottom'));
      unlinkSync(path.join(B.domains, 'd', 'wiki', 'gone.md'));
      await job.runSyncJob('sync', () => sync.sync());
      A.use();
      writeFileSync(ex, EXB('top', 'bottom from A')); writeFileSync(path.join(A.domains, 'd', 'wiki', 'gone.md'), '# Gone, but edited here\n');
      g('commit -q -am a-side');
      gitA('fetch -q origin');
      try { g('merge origin/main'); } catch { /* modify/delete, expected */ }
      const merged = readFileSync(ex, 'utf8');
      ok(sync.mergeInProgress() && merged === EXB('top from B', 'bottom from A'), 'setup: the example page auto-merged (equal to neither side); the merge stopped on a modify/delete', merged);
      g('rm -q d/wiki/gone.md');
      let e2 = null;
      try { await job.runSyncJob('sync', () => sync.sync()); } catch (e) { e2 = e; }
      ok(!e2 && !sync.mergeInProgress() && sh(`git --git-dir="${remote}" show main:d/wiki/example.md`) === EXB('top from B', 'bottom from A'),
        '★ A1: a fenced example both sides already had is the page\'s own text — Back up now finishes the merge and sends it', e2 && e2.message);
    }
    // A stash pop that stopped on a conflict inside a fence: unmerged, no MERGE_HEAD — strict.
    const q = path.join(A.domains, 'd', 'wiki', 'q.md');
    const qf = (v) => '# Q\n\n```js\nconst q = ' + v + ';\n```\n';
    writeFileSync(q, qf(0)); g('add -A'); g('commit -q -m q-base');
    writeFileSync(q, qf(1)); g('stash -q');
    writeFileSync(q, qf(2)); g('commit -q -am q-two');
    try { g('stash pop -q'); } catch { /* the conflict, expected */ }
    ok(!sync.mergeInProgress() && /```js\n<<<<<<< /.test(readFileSync(q, 'utf8')) && /UU|AA/.test(gitA('status --porcelain d/wiki/q.md')), 'setup: a stash pop stopped on a conflict inside a fence (unmerged, no MERGE_HEAD)');
    err = null;
    try { await sync.push(); } catch (e) { err = e; }
    ok(err && err.curatorSyncCode === 'git-state-needs-person' && /q\.md/.test(err.message), '★ F1: that unmerged path is refused (strict)', err ? err.message : 'no refusal');
    g('checkout -q HEAD -- d/wiki/q.md'); g('reset -q'); g('stash drop -q');
    await job.runSyncJob('sync', () => sync.sync()); // A brings B's change in, so the sections below start level
  }

  // (3) markers already committed by hand, not yet sent.
  writeFileSync(page, BLOCK); g('commit -q -am by-hand-with-markers');
  await refusedEverywhere('markers in a commit not yet sent', 'd/wiki/l3.md');
  writeFileSync(page, '# L3\n\nresolved\n');

  // Audit A6: the scan's bounds, pinned (each one survived a mutation before).
  {
    const wiki = path.join(A.domains, 'd', 'wiki');
    const names = ['bin.txt', 'huge.txt', 'cap-a.txt', 'cap-b.txt'];
    for (const n of names) writeFileSync(path.join(wiki, n), 'x\n');
    g('add -A'); g('commit -q -m bounds-base');
    const B5 = '<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> other\n';
    // The NUL comes AFTER the block, so only the binary skip keeps it from counting.
    writeFileSync(path.join(wiki, 'bin.txt'), Buffer.concat([Buffer.from(B5), Buffer.from([0, 1, 2])]));
    writeFileSync(path.join(wiki, 'huge.txt'), 'y'.repeat(4 * 1024 * 1024 + 10) + '\n' + B5);
    let f = await sync.conflictMarkerFiles();
    ok(Array.isArray(f) && !f.includes('d/wiki/bin.txt'), '★ A6: a binary file (a NUL in its first 8,000 bytes) is never read as text', JSON.stringify(f));
    ok(Array.isArray(f) && !f.includes('d/wiki/huge.txt'), '★ A6: a file over 4 MB is not read (the size bound)', JSON.stringify(f));
    writeFileSync(path.join(wiki, 'bin.txt'), 'x\n'); writeFileSync(path.join(wiki, 'huge.txt'), 'x\n');
    // Re-audit F3: NO path cap. 2,100 changed files, the marks in the last one read.
    const many = path.join(A.domains, 'd', 'many');
    mkdirSync(many, { recursive: true });
    const nm = (i) => 'm' + String(i).padStart(4, '0') + '.txt';
    for (let i = 0; i < 2100; i++) writeFileSync(path.join(many, nm(i)), 'x\n');
    g('add -A'); g('commit -q -m many-base');
    for (let i = 0; i < 2100; i++) writeFileSync(path.join(many, nm(i)), i === 2099 ? B5 : 'changed\n');
    const t0 = Date.now();
    f = await sync.conflictMarkerFiles();
    ok(Array.isArray(f) && f.includes('d/many/' + nm(2099)), '★ F3: every changed path is read — no cap (2,100 files, the marks in the last; ' + (Date.now() - t0) + ' ms)', JSON.stringify(f && f.slice(0, 3)));
    rmSync(many, { recursive: true, force: true }); g('add -A'); g('commit -q -m many-gone');
    // A list git cannot give: the tick pauses, with a sentence (fail-safe).
    sync.__setConflictScanForTest(async () => null);
    await auto.noteAutoBackupChanged(true);
    const o = await auto.runAutoBackupOnce();
    const st = await auto.autoBackupStatus();
    ok(o && o.outcome === 'waiting-for-back-up-now' && /could not check the changes/.test(String(st.pausedWhy)), '★ A6: a scan git cannot answer pauses the tick, and says why', JSON.stringify({ o, why: st.pausedWhy }));
    sync.__setConflictScanForTest(null);
    await auto.noteAutoBackupChanged(true);
  }

  // (4) NO false positive: a setext heading's `=======` (and a lone opener) is ordinary Markdown.
  writeFileSync(path.join(A.domains, 'd', 'wiki', 'setext.md'), 'Title\n=======\n\ntext\n\n<<<<<<< not a block on its own\n');
  await auto.noteAutoBackupChanged(true);
  const o = await auto.runAutoBackupOnce();
  ok(o && o.outcome === 'sent', '★ a setext heading underline and a lone opener never pause the tick', JSON.stringify(o));
  ok(remoteFiles().includes('d/wiki/setext.md') && sh(`git --git-dir="${remote}" show main:d/wiki/l3.md`).includes('resolved'),
    '…and the resolved page and the setext page are sent');
  // Review (L3 false positive): a page that DOCUMENTS a conflict inside a fenced code block is sent.
  const DOC = '# Resolving a git conflict\n\n```text\n<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> other\n```\n';
  const doc = path.join(A.domains, 'd', 'wiki', 'git-conflicts.md');
  // Tracked first (the scan reads tracked files changed since the last backup), then changed to the fenced text.
  writeFileSync(doc, '# Resolving a git conflict\n\nfirst draft\n');
  await sync.push();
  writeFileSync(doc, DOC);
  {
    let err = null;
    try { await sync.push(); } catch (e) { err = e; }
    ok(!err && sh(`git --git-dir="${remote}" show main:d/wiki/git-conflicts.md`) === DOC, '★ a changed .md page with a marker block inside a ``` fence is sent normally', err && err.message);
  }
  // The same block OUTSIDE a fence refuses (control).
  writeFileSync(doc, DOC.replace(/```text\n|```\n$/g, ''));
  {
    const rb = remoteHead();
    let err = null;
    try { await sync.push(); } catch (e) { err = e; }
    ok(err && err.curatorSyncCode === 'git-state-needs-person' && /git-conflicts\.md/.test(err.message) && /a merge done by hand/.test(err.message) && remoteHead() === rb,
      '★ CONTROL: the same block outside a fence refuses (and says "by hand": no merge is in progress)', err ? err.message : 'no refusal');
  }
  writeFileSync(doc, DOC);
  const blk = '<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> other\n';
  const md = { markdown: true };
  ok(sync.hasConflictMarkerBlock('~~~\n' + blk + '~~~\n', md) === false, '★ a ~~~ fence hides the block in Markdown');
  ok(sync.hasConflictMarkerBlock('```\n' + blk, md) === false, '★ an unclosed fence runs to the end of the file');
  ok(sync.hasConflictMarkerBlock('````\n```\n' + blk + '````\n', md) === false, '★ a fence closes only with the same char, at least as long (``` inside ```` stays inside)');
  ok(sync.hasConflictMarkerBlock('```\nx\n```\n' + blk, md) === true, '★ CONTROL: after the fence closes, a block counts again');
  // Audit A6: the block comes AFTER the other-char line, so a fence that wrongly closed would let it count.
  ok(sync.hasConflictMarkerBlock('```\nx\n~~~\n' + blk, md) === false && sync.hasConflictMarkerBlock('~~~\nx\n```\n' + blk, md) === false, '★ a fence of the other char never closes it (the block after that line stays inside)');
  ok(sync.hasConflictMarkerBlock('```\n' + blk + '```\n') === true, '★ CONTROL: a non-Markdown text file keeps the strict rule (fences mean nothing there)');
  ok(sync.isMarkdownPath('d/wiki/a.md') && sync.isMarkdownPath('x/B.MARKDOWN') && !sync.isMarkdownPath('x/notes.txt'), 'the Markdown test is by extension');
  ok(sync.hasConflictMarkerBlock('a\n<<<<<<< HEAD\nx\n=======\ny\n>>>>>>> b\n') === true &&
     sync.hasConflictMarkerBlock('Title\n=======\n') === false &&
     sync.hasConflictMarkerBlock('=======\n>>>>>>> b\n') === false &&
     sync.hasConflictMarkerBlock('<<<<<<< a\n>>>>>>> b\n') === false, 'the detector: a whole block only');
  await auto.noteAutoBackupChanged(true);
}

section('§10d a pre-v3.96.1 install on `master` with no `main` is HEALED by Back up now, never by the tick (audit A1)');
{
  const gitB = (args) => sh(`git --git-dir="${B.gitDir}" --work-tree="${B.domains}" -c user.name=t -c user.email=t@example.invalid ${args}`);
  B.use();
  await job.runSyncJob('sync', () => sync.sync());
  // The old confirmed-overwrite pull: HEAD on git's default `master`, no `main`.
  gitB('branch -m main master');
  ok(gitB('symbolic-ref HEAD').trim() === 'refs/heads/master' && !gitB('branch --list main').trim(), 'setup: HEAD is master and there is no main');
  // Local auto-save commits ahead of origin/main (the old pull's own saves).
  writeFileSync(path.join(B.domains, 'd', 'wiki', 'legacy-1.md'), '# Legacy 1\n'); gitB('add -A'); gitB('commit -q -m legacy-auto-save-1');
  writeFileSync(path.join(B.domains, 'd', 'wiki', 'legacy-2.md'), '# Legacy 2\n'); gitB('add -A'); gitB('commit -q -m legacy-auto-save-2');
  const legacyHead = gitB('rev-parse HEAD').trim();
  // Another computer sent a change meanwhile (a merge is needed).
  A.use();
  writeFileSync(path.join(A.domains, 'd', 'wiki', 'from-a-meanwhile.md'), '# From A meanwhile\n');
  await job.runSyncJob('push', () => sync.push());
  const remoteBefore = remoteHead();
  B.use();
  // The tick never renames: it pauses and says why.
  auto.__setAutoBackupDepsForTest(QUIET);
  await auto.noteAutoBackupChanged(true);
  const o = await auto.runAutoBackupOnce();
  const st = await auto.autoBackupStatus();
  ok(o && o.outcome === 'waiting-for-back-up-now' && gitB('symbolic-ref HEAD').trim() === 'refs/heads/master' && remoteHead() === remoteBefore,
    '★ the automatic tick pauses, renames nothing, sends nothing', JSON.stringify(o));
  ok(/older version gave it/.test(String(st.pausedWhy)), '★ …and says Back up now fixes it', st.pausedWhy);
  // The press heals, merges, pushes.
  let r = null;
  try { r = await job.runSyncJob('sync', () => sync.sync()); } catch (e) { r = { error: e.message }; }
  ok(r && !r.error, '★ Back up now goes through (no refusal)', r && r.error);
  ok(gitB('symbolic-ref HEAD').trim() === 'refs/heads/main' && !gitB('branch --list master').trim(), '★ Back up now renamed master to main (once)', gitB('branch --list'));
  ok(r && r.pullResult && r.pullResult.healedBranch === 'master', '★ the run says it (healedBranch: master)', JSON.stringify(r && r.pullResult && { healedBranch: r.pullResult.healedBranch }));
  const rf = remoteFiles();
  ok(rf.includes('d/wiki/legacy-1.md') && rf.includes('d/wiki/legacy-2.md') && rf.includes('d/wiki/from-a-meanwhile.md'), '★ GitHub has both legacy commits and the other computer’s change');
  ok(sh(`git --git-dir="${remote}" merge-base --is-ancestor ${legacyHead} main && echo yes`).trim() === 'yes', '★ nothing lost: the legacy head is in GitHub’s main');
  ok(existsSync(path.join(B.domains, 'd', 'wiki', 'from-a-meanwhile.md')), '…and this computer has the other computer’s change');
  // A hand-made branch beside main is still refused, never renamed.
  gitB('checkout -q -b by-hand-2');
  let err = null;
  try { await sync.push(); } catch (e) { err = e; }
  ok(err && /on another branch, not main/.test(err.message) && gitB('symbolic-ref HEAD').trim() === 'refs/heads/by-hand-2', '★ CONTROL: a hand-made branch while main exists is refused, never renamed', err && err.message);
  gitB('checkout -q main'); gitB('branch -q -D by-hand-2');
  await auto.noteAutoBackupChanged(true);
  A.use();
  await job.runSyncJob('sync', () => sync.sync());
}

section('§10e the heal\'s edges (re-audit F4/F5/F6): own sentences, both steps said, the rename said after a refusal, the tick never renames');
{
  const gitB = (args) => sh(`git --git-dir="${B.gitDir}" --work-tree="${B.domains}" -c user.name=t -c user.email=t@example.invalid ${args}`);
  const head = () => gitB('symbolic-ref HEAD').trim();
  B.use();
  await job.runSyncJob('sync', () => sync.sync());
  gitB('branch -m main master');
  auto.__setAutoBackupDepsForTest(QUIET);
  // The tick never renames — even with its own pre-check gone (personNeeded → null): push({automatic}) refuses.
  auto.__setAutoBackupDepsForTest({ ...QUIET, personNeeded: async () => null });
  await auto.noteAutoBackupChanged(true);
  const o = await auto.runAutoBackupOnce();
  const recorded = auto.__pauseWhyForTest();
  auto.__setAutoBackupDepsForTest(QUIET);
  const st = { pausedWhy: recorded };
  ok(o && o.outcome === 'waiting-for-back-up-now' && head() === 'refs/heads/master', '★ tick with personNeeded stubbed to null: push(automatic) refuses, nothing renamed', JSON.stringify(o));
  ok(/older version gave it/.test(String(st.pausedWhy)) && !/switched by hand/.test(String(st.pausedWhy)), '★ …and its sentence (the push refusal\'s own) is the old-name one, never "switched by hand"', st.pausedWhy);
  await auto.noteAutoBackupChanged(true);
  // F4/F5: a rename git refuses (a lock) — its own sentence, HEAD unchanged.
  writeFileSync(path.join(B.gitDir, 'HEAD.lock'), '');
  let err = null;
  try { await sync.push(); } catch (e) { err = e; }
  ok(err && err.curatorSyncDetails && err.curatorSyncDetails.state === 'legacy-rename-failed' && !/switched by hand|Check out main/.test(err.message) && head() === 'refs/heads/master',
    '★ F4: a rename git refuses → its own sentence ("could not be renamed to main"), never "check out main"', err && err.message);
  unlinkSync(path.join(B.gitDir, 'HEAD.lock'));
  // F5: another branch beside master and no main — the person decides which holds the backups.
  gitB('branch -q other-old master');
  err = null;
  try { await sync.push(); } catch (e) { err = e; }
  ok(err && err.curatorSyncDetails && err.curatorSyncDetails.state === 'legacy-branches' && !/switched by hand|Check out main/.test(err.message) && head() === 'refs/heads/master' && !gitB('branch --list main').trim(),
    '★ F5: more than one branch and no main → its own sentence, nothing renamed', err && err.message);
  gitB('branch -q -D other-old');
  // Short audit A5 (M6): the TICK over many branches never says "Press Back up now: it renames it".
  gitB('branch -q other-old master');
  await auto.noteAutoBackupChanged(true);
  await auto.runAutoBackupOnce();
  const m6 = auto.__pauseWhyForTest();
  ok(/can’t tell which one holds your backups/.test(String(m6)) && !/it renames it/.test(String(m6)), '★ A5/M6: over many branches the tick says the person decides — never "it renames it"', m6);
  gitB('branch -q -D other-old');
  await auto.noteAutoBackupChanged(true);
  // Short audit A3: a TAG named like the branch never confuses the branch facts.
  gitB('tag master');
  let r3 = null;
  try { r3 = await job.runSyncJob('push', () => sync.push()); } catch (e) { r3 = { error: e.message }; }
  ok(r3 && !r3.error && r3.healedBranch === 'master' && head() === 'refs/heads/main', '★ A3: master + a tag named master → healed (the tag is not a second branch)', JSON.stringify(r3));
  gitB('tag -d master');
  gitB('checkout -q -b byhand'); gitB('tag main');
  err = null;
  try { await sync.push(); } catch (e) { err = e; }
  ok(err && /on another branch, not main \(switched by hand\)/.test(err.message) && head() === 'refs/heads/byhand', '★ A3: byhand + main + a tag named main → the hand-made-branch sentence', err && err.message);
  gitB('checkout -q main'); gitB('branch -q -D byhand'); gitB('tag -d main');
  await job.runSyncJob('sync', () => sync.sync());
  gitB('branch -m main master');
  // F6: master + a CONFLICTED stopped merge: the tick says both steps; the press heals, is refused, and says the rename.
  const cpage = path.join(B.domains, 'd', 'wiki', 'clash.md');
  A.use(); await job.runSyncJob('sync', () => sync.sync());
  writeFileSync(path.join(A.domains, 'd', 'wiki', 'clash.md'), '# Clash\n\nbase\n'); await job.runSyncJob('push', () => sync.push());
  B.use(); gitB('fetch -q origin'); gitB('merge -q origin/main');
  writeFileSync(cpage, '# Clash\n\nfrom B\n'); gitB('commit -q -am b-side');
  A.use(); writeFileSync(path.join(A.domains, 'd', 'wiki', 'clash.md'), '# Clash\n\nfrom A\n'); await job.runSyncJob('push', () => sync.push());
  B.use(); gitB('fetch -q origin');
  try { gitB('merge origin/main'); } catch { /* the conflict, expected */ }
  ok(sync.mergeInProgress() && head() === 'refs/heads/master' && /<<<<<<< /.test(readFileSync(cpage, 'utf8')), 'setup: master, no main, a conflicted stopped merge');
  await auto.noteAutoBackupChanged(true);
  await auto.runAutoBackupOnce();
  const s2 = await auto.autoBackupStatus();
  ok(/renames it to main/.test(String(s2.pausedWhy)) && /Then: /.test(String(s2.pausedWhy)) && /clash\.md/.test(String(s2.pausedWhy)) && /stopped part-way/.test(String(s2.pausedWhy)),
    '★ F6: the tick\'s sentence says BOTH steps — the rename, then the clash marks', s2.pausedWhy);
  err = null;
  try { await job.runSyncJob('sync', () => sync.sync()); } catch (e) { err = e; }
  ok(err && head() === 'refs/heads/main' && err.curatorSyncDetails && err.curatorSyncDetails.healedBranch === 'master' && err.message.includes(sync.HEALED_LINE),
    '★ F6: a healing press that is then refused still says the rename (details + its own line)', err && err.message);
  gitB('merge --abort');
  // The cause is gone: the pause is re-derived away without a press.
  const s3 = await auto.autoBackupStatus();
  ok(s3.paused === null && s3.pausedWhy === null, '★ F6: once the cause is gone the pause and its sentence clear (no press needed)', JSON.stringify(s3));
  // healedRefusal: a deletion question after a rename never says "Nothing was changed".
  const hr = sync.healedRefusal(Object.assign(new Error('3 files would be deleted. Sync stopped to ask first. Nothing was changed. Confirm…'), { curatorSyncDetails: { x: 1 } }), 'master');
  ok(/Nothing else was changed/.test(hr.message) && !/Nothing was changed/.test(hr.message) && hr.message.endsWith(sync.HEALED_LINE) && hr.curatorSyncDetails.healedBranch === 'master' && hr.curatorSyncDetails.x === 1,
    '★ F6: after a rename, "Nothing was changed" reads "Nothing else was changed" and the rename is said', hr.message);
  // F6: a long sentence is cut at a word boundary with "…".
  // Short audit A5 (M9): the push-error path records a 'person' pause.
  auto.__setAutoBackupDepsForTest({ ...QUIET, personNeeded: async () => null });
  gitB('branch -m main master');
  await auto.noteAutoBackupChanged(true);
  await auto.runAutoBackupOnce();
  ok(auto.__pauseKindForTest() === 'person' && /older version gave it/.test(String(auto.__pauseWhyForTest())), '★ A5/M9: a git-state refusal from push records a "person" pause', String(auto.__pauseKindForTest()));
  auto.__setAutoBackupDepsForTest(QUIET);
  await job.runSyncJob('sync', () => sync.sync()); // heals back to main
  await new Promise((r) => setTimeout(r, 10)); // a pause recorded after that press, never in its millisecond
  // Short audit A2: a re-check that started on one pause never wipes a NEWER pause.
  {
    let release;
    auto.__setAutoBackupDepsForTest({ ...QUIET, personNeeded: async () => 'x' });
    await auto.noteAutoBackupChanged(true);
    await auto.runAutoBackupOnce();
    ok(auto.__pauseKindForTest() === 'person', 'setup: a person pause');
    auto.__forgetRecheckForTest();
    auto.__setAutoBackupDepsForTest({ ...QUIET, personNeeded: () => new Promise((res) => { release = () => res(null); }) });
    const pending = auto.autoBackupStatus();
    await new Promise((r) => setTimeout(r, 20));
    auto.__setPauseForTest({ at: Date.now() + 5, reason: 'needs-you-deletions', why: null, kind: null });
    release();
    const st4 = await pending;
    ok(st4.paused === 'needs-you-deletions', '★ A2: the newer pause (a deletion question) survives the older re-check', JSON.stringify(st4));
    // Short audit A4: concurrent status reads share ONE re-check.
    let calls = 0;
    auto.__setAutoBackupDepsForTest({ ...QUIET, personNeeded: async () => { calls++; await new Promise((r) => setTimeout(r, 30)); return 'still'; } });
    auto.__setPauseForTest({ at: Date.now(), reason: 'waiting-for-back-up-now', why: 'still', kind: 'person' });
    auto.__forgetRecheckForTest();
    await Promise.all([auto.autoBackupStatus(), auto.autoBackupStatus(), auto.autoBackupStatus()]);
    await auto.autoBackupStatus();
    ok(calls === 1, '★ A4: three concurrent status reads (and one right after) run ONE re-check', String(calls));
    auto.__setAutoBackupDepsForTest(QUIET);
    auto.__forgetRecheckForTest();
    await auto.noteAutoBackupChanged(true);
  }
  const long = Array.from({ length: 200 }, (_, i) => 'word' + i).join(' ');
  const cut = auto.shortWhy(long);
  ok(cut.length <= 600 && cut.endsWith('…') && long.startsWith(cut.slice(0, -1)) && long[cut.length - 1] === ' ', '★ F6: a long sentence ends with "…" at a word boundary', cut.slice(-30));
  await job.runSyncJob('sync', () => sync.sync());
  await auto.noteAutoBackupChanged(true);
  A.use();
  await job.runSyncJob('sync', () => sync.sync());
}

section('§11 Disconnect turns automatic backup OFF (audit F7)');
{
  const D = computer('d', 'dddd04', remote);
  await setup(D.url, 't', 'pull');
  config.setAutoBackup(true);
  ok(config.getAutoBackup() === true, 'on while connected');
  await sync.disconnect();
  ok(config.getAutoBackup() === false, '★ Disconnect turned automatic backup OFF');
  ok(!sync.isConfigured(), '…and it is disconnected');
  await setup(D.url, 't', 'pull');
  ok(config.getAutoBackup() === false, '★ connecting again later does NOT resume sending unasked');
  // Back to A for §6 (one settings file serves every computer in this suite).
  A.use();
  config.setAutoBackup(true);
  writeFileSync(path.join(A.domains, 'd', 'wiki', 'after-d.md'), '# After D\n');
  ok((await auto.runAutoBackupOnce())?.outcome === 'sent', 'A sends again (its last outcome for §6)');
}

section('§12 one timer: a second start never restarts the clock (audit F5)');
{
  auto.stopAutoBackup(); // keeps `last` for §6
  A.use();
  const wasOn = config.getAutoBackup();
  config.setAutoBackup(true);
  let t = 1_000_000;
  auto.__setAutoBackupDepsForTest({ now: () => t });
  process.env.CURATOR_AUTO_BACKUP_TIMER = '1';
  auto.startAutoBackup();
  const first = (await auto.autoBackupStatus()).nextAt;
  t += 60_000;
  auto.startAutoBackup();
  auto.startAutoBackup();
  const again = (await auto.autoBackupStatus()).nextAt;
  ok(typeof first === 'string' && first === again, '★ start ×3 keeps ONE timer: the next run stays where the first start put it', JSON.stringify({ first, again }));
  auto.stopAutoBackup();
  config.setAutoBackup(wasOn);
  auto.__setAutoBackupDepsForTest(null);
  delete process.env.CURATOR_AUTO_BACKUP_TIMER;
}

section('§6 the routes');
{
  const express = (await import('express')).default;
  const syncRouter = (await import('../src/routes/sync.js')).default;
  const app = express();
  app.use(express.json());
  app.use('/api/sync', syncRouter);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/api/sync`;
  const call = async (method, p, body) => {
    const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  A.use();
  const g = await call('GET', '/auto');
  ok(g.status === 200 && g.body.ok === true && g.body.enabled === true && g.body.intervalMin === 15 && g.body.last && g.body.last.outcome === 'sent', 'GET /auto', JSON.stringify(g.body));
  for (const b of [{}, { enabled: 'yes' }, { enabled: true, intervalMin: 5 }, [], { on: true }]) {
    const r = await call('PUT', '/auto', b);
    ok(r.status === 400 && r.body.code === 'invalid-body', `★ PUT ${JSON.stringify(b)} → 400 invalid-body`, JSON.stringify(r.body));
  }
  const off = await call('PUT', '/auto', { enabled: false });
  ok(off.status === 200 && off.body.enabled === false && config.getAutoBackup() === false, 'PUT {enabled:false} turns it off');
  const st = await call('GET', '/status');
  ok(st.status === 200 && st.body.auto && st.body.auto.enabled === false && 'lastAt' in st.body.auto && 'lastOutcome' in st.body.auto, '★ GET /status carries auto (the shell’s one store)', JSON.stringify(st.body.auto));
  // Not connected → 409 sync-not-configured.
  const C = computer('c', 'cccc03', remote);
  C.use();
  const nc = await call('PUT', '/auto', { enabled: true });
  ok(nc.status === 409 && nc.body.code === 'sync-not-configured' && config.getAutoBackup() === false, '★ enable while not connected → 409 sync-not-configured, nothing saved', JSON.stringify(nc.body));
  // A damaged settings file → 409 config_unreadable.
  A.use();
  const cfgFile = path.join(process.env.CURATOR_TEST_USER_DATA_DIR, '.curator-config.json');
  writeFileSync(cfgFile, '{damaged');
  const cu = await call('PUT', '/auto', { enabled: true });
  ok(cu.status === 409 && cu.body.code === 'config_unreadable', 'a damaged settings file → 409 config_unreadable', JSON.stringify(cu.body));
  server.close();
}

auto.__resetAutoBackupForTest();
auto.__setAutoBackupDepsForTest(null);
__setSyncInstallIdForTest(null);
rmSync(ROOT_TMP, { recursive: true, force: true });
console.log(`\ntest-auto-backup: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
