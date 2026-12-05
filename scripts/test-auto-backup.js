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
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync, unlinkSync } from 'fs';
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
