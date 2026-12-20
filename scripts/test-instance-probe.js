#!/usr/bin/env node
/**
 * test-instance-probe.js — OFFLINE suite for src/brain/instance-probe.js and
 * the GET /api/config/instances endpoint that renders its answer.
 *
 * ══ WHAT THIS EXISTS TO CATCH ═══════════════════════════════════════════════
 *
 * The maintainer ran the repo checkout and the packaged Mac app at the same
 * time over ONE domains folder. An ingest failed; the next took close to an
 * hour. Neither window said the two were sharing a folder, because nothing in
 * `src/` had ever been able to tell — the protection had been an ACCIDENTAL
 * port collision, removed when `desktop/lib/port.js` started picking an
 * ephemeral port (that file's own docblock calls it "a REDUCTION in
 * protection" and asks for a deliberate replacement).
 *
 * ══ HOW IT IS TESTED, AND WHY THAT SHAPE ════════════════════════════════════
 *
 * §3 spawns TWO REAL CHILD PROCESSES. Everything this module claims is about
 * processes seeing each other, and a single-process test can only assert that
 * a function returns what a fixture put in front of it. Two children register
 * against one temp domains folder and each reports what IT sees; the parent —
 * a third process — then reads the same registry. Nothing here simulates a
 * pid: liveness is `process.kill(pid, 0)` against pids the OS actually issued,
 * a clean quit really exits, and a stale record is produced by a real
 * SIGKILL, which is the one way to leave a marker behind.
 *
 * §3c (v4.21.0, AUDIT421 M13) puts a real server on the recorded port of a
 * record whose pid is alive: a Curator with ANOTHER pid (removed, never
 * reported), a Curator older than v4.21.0 with no /instance route serving this
 * folder (reported, kept) or another folder (removed), a port that never
 * answers and a reset connection (nothing said, kept). Each arm was mutated
 * and went red.
 *
 * §7 asserts the property the design argument turns on — NOTHING is written
 * inside the domains folder — by comparing a recursive listing before and
 * after. It is asserted behaviourally rather than by reading the path
 * constant, because `domains/` is Personal Sync's git work-tree and a file
 * there is committed and pushed by the next `git add -A`.
 *
 * §8 drives the REAL router over a REAL HTTP round trip against a REAL
 * registry, rather than calling a handler with a stub `res` — the wire shape
 * is an allow-list and the only honest way to prove a field does not leak is
 * to read the bytes that came back.
 *
 * ══ ISOLATION ══════════════════════════════════════════════════════════════
 *
 * `CURATOR_TEST_USER_DATA_DIR` (crosses into the spawned children) plus
 * `__setDomainsDirOverride` in-process. §0 and §10 fingerprint the real
 * `.curator-config.json` — sha256 + size + existence, never mtime, per
 * CLAUDE.md's v3.1.1 rule — and §10 asserts it is untouched.
 *
 * ══ NOT ENFORCED, stated plainly ═══════════════════════════════════════════
 *
 *   • Nothing here runs under Electron, so `describeThisInstance()`'s
 *     `process.versions.electron` arm is exercised only through a forced
 *     value, never by a real app.
 *   • The BANNER itself is not rendered — `src/public/next/app.js` executes
 *     DOM code at module scope and there is no DOM here. §9 pins the shared
 *     SENTENCE-BUILDING (describeOthers), which the banner duplicates
 *     client-side; the rendered result is unverified.
 *   • PID REUSE after a hard kill can still produce a false positive. That is
 *     recorded in the module's docblock as accepted, and is not tested
 *     because it cannot be forced.
 */

import path from 'path';
import os from 'os';
import http from 'http';
import net from 'net';
import { spawn } from 'child_process';
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync,
  readdirSync, statSync, rmSync, symlinkSync, copyFileSync,
} from 'fs';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

let passed = 0, failed = 0;
const failures = [];
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; failures.push(label); console.log(`  ✗ ${label}`); }
}
function eq(a, b, label) { ok(a === b, `${label} (got ${JSON.stringify(a)})`); }
function section(t) { console.log(`\n${t}`); }

// ── §0. Isolation FIRST, before a single module is imported ─────────────────
//
// paths.js memoises its resolved user-data dir, and every module that reads a
// user-data path is reachable from the imports below. Setting the env after
// an import would isolate nothing and the suite would silently run against
// the maintainer's real files while reporting green.
const TMP_ROOT = mkdtempSync(path.join(os.tmpdir(), 'curator-instance-probe-'));
const USER_DATA = path.join(TMP_ROOT, 'userdata');
const DOMAINS = path.join(TMP_ROOT, 'domains');
mkdirSync(USER_DATA, { recursive: true });
mkdirSync(DOMAINS, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = USER_DATA;
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;

/** sha256 + size + existence. NEVER mtime — see the docblock. */
function fingerprint(file) {
  if (!existsSync(file)) return { exists: false };
  const buf = readFileSync(file);
  return {
    exists: true,
    size: buf.length,
    sha256: createHash('sha256').update(buf).digest('hex'),
  };
}
const REAL_CONFIG = path.join(REPO_ROOT, '.curator-config.json');
const REAL_CONFIG_BEFORE = fingerprint(REAL_CONFIG);

const probe = await import('../src/brain/instance-probe.js');
const { __setDomainsDirOverride, getDomainsDir } = await import('../src/brain/config.js');
const paths = await import('../src/brain/paths.js');
__setDomainsDirOverride(DOMAINS);

// ── §1. Where the registry resolves, and what it must never be ──────────────
section('1. Registry root resolution — the four rungs, and the shared default');
{
  const root = probe.getInstanceRegistryRoot();
  ok(root === path.join(USER_DATA, 'instances'),
    `an isolated user-data dir pulls the registry with it (got ${root})`);
  ok(!root.startsWith(DOMAINS + path.sep) && root !== DOMAINS,
    'the registry is NOT inside the domains folder — the whole point of the location argument');

  const forced = path.join(TMP_ROOT, 'forced-registry');
  probe.__setInstanceRegistryRootOverride(forced);
  eq(probe.getInstanceRegistryRoot(), forced, 'the in-process override wins over everything');
  probe.__setInstanceRegistryRootOverride(null);
  eq(probe.getInstanceRegistryRoot(), path.join(USER_DATA, 'instances'),
    'clearing the override restores the isolated location');

  const envDir = path.join(TMP_ROOT, 'env-registry');
  process.env.CURATOR_TEST_INSTANCE_DIR = envDir;
  eq(probe.getInstanceRegistryRoot(), envDir, 'the env seam is read PER CALL, so it crosses a process boundary');
  delete process.env.CURATOR_TEST_INSTANCE_DIR;

  // The production default, asserted without writing anything into it. This is
  // the rung that makes two DIFFERENT installs land in one place, so it must
  // not follow getUserDataDir() (which forks on install form).
  const savedUserData = process.env.CURATOR_TEST_USER_DATA_DIR;
  delete process.env.CURATOR_TEST_USER_DATA_DIR;
  const shared = probe.getInstanceRegistryRoot();
  process.env.CURATOR_TEST_USER_DATA_DIR = savedUserData;
  eq(shared, path.join(paths.getAppSupportDir(), 'instances'),
    'with no seam set it is the UNCONDITIONAL Application Support location, not getUserDataDir()');
  ok(shared !== path.join(paths.APP_ROOT, 'instances'),
    'and specifically NOT the repo checkout, which is where a getUserDataDir()-based design would put a checkout\'s registry');
  ok(!existsSync(shared) || statSync(shared).isDirectory(),
    'CONTROL: reading the production default created nothing (this resolver is pure)');
}

// ── §1b. A Windows app and a browser install share ONE registry ────────────
// The win32 bundle keeps its data one level BELOW the shared root
// (%LOCALAPPDATA%\TheCurator\App). Compared against the shared root, that
// data dir read as "isolated" and the app's registry landed in App\instances,
// where the browser install (repo mode, %LOCALAPPDATA%\TheCurator\instances)
// never looks. Driven in a CHILD with paths.js's simulated host, no seam env.
section('1b. Windows: the app and the browser install resolve the SAME registry root');
{
  const { spawnSync } = await import('child_process');
  const WIN_LOCAL = 'C:\\Users\\Ana Müller\\AppData\\Local';
  const probeAs = (h) => {
    const script = `
      import * as p from ${JSON.stringify(path.join(REPO_ROOT, 'src/brain/paths.js'))};
      import * as ip from ${JSON.stringify(path.join(REPO_ROOT, 'src/brain/instance-probe.js'))};
      const H = ${JSON.stringify(h)};
      p.__setHostForTest({ platform: H.platform, appRoot: H.appRoot, env: H.env, homedir: H.homedir,
        exists: (f) => H.marker && f === H.appRoot + (H.platform === 'win32' ? '\\\\' : '/') + '.curator-bundle',
        mkdir: () => {} });
      const out = { userData: p.getUserDataDir(), bundle: p.isBundleInstall(), root: ip.getInstanceRegistryRoot() };
      p.__setHostForTest(null);
      process.stdout.write(JSON.stringify(out));
    `;
    const env = { ...process.env };
    for (const k of Object.keys(env)) if (/^CURATOR_TEST_/.test(k)) delete env[k];
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { env, encoding: 'utf8', cwd: TMP_ROOT });
    if (r.status !== 0) { console.log(r.stderr); return null; }
    return JSON.parse(r.stdout);
  };
  // The registry root is a path.join() of a win32 folder on this POSIX host,
  // so its separators are mixed; normalise to compare it as Windows would.
  const norm = (x) => path.win32.normalize(String(x)).toLowerCase();
  const home = 'C:\\Users\\Ana Müller';
  const app = probeAs({ platform: 'win32', appRoot: WIN_LOCAL + '\\Programs\\The Curator\\resources\\app',
    env: { LOCALAPPDATA: WIN_LOCAL }, homedir: home, marker: true });
  const browser = probeAs({ platform: 'win32', appRoot: home + '\\the-curator',
    env: { LOCALAPPDATA: WIN_LOCAL }, homedir: home, marker: false });
  ok(app && app.bundle === true && norm(app.userData) === norm(WIN_LOCAL + '\\TheCurator\\App'),
    `CONTROL: the simulated Windows app is a bundle with its data in TheCurator\\App (got ${app && app.userData})`);
  ok(browser && browser.bundle === false, 'CONTROL: the simulated browser install is repo mode');
  eq(app && norm(app.root), norm(WIN_LOCAL + '\\TheCurator\\instances'),
    'the Windows APP registers in the shared %LOCALAPPDATA%\\TheCurator\\instances, not in App\\instances');
  eq(browser && norm(browser.root), norm(WIN_LOCAL + '\\TheCurator\\instances'),
    'the browser install on the same PC resolves the same folder, so the two see each other');
  // macOS is unchanged: the bundle's data dir IS the shared root.
  const mac = probeAs({ platform: 'darwin', appRoot: '/Applications/The Curator.app/Contents/Resources/app',
    env: {}, homedir: '/Users/ana', marker: false });
  eq(mac && mac.root, '/Users/ana/Library/Application Support/The Curator/instances',
    'macOS app: the registry is Application Support/The Curator/instances, as before');
}

// ── §2. The hash BUCKETS; the recorded path DECIDES ─────────────────────────
section('2. Bucketing by domains path — symlinks collapse, different folders do not');
{
  const other = path.join(TMP_ROOT, 'other-domains');
  mkdirSync(other, { recursive: true });
  ok(probe.bucketName(DOMAINS) !== probe.bucketName(other),
    'two different folders get different buckets');

  const linkPath = path.join(TMP_ROOT, 'domains-link');
  let symlinked = true;
  try { symlinkSync(DOMAINS, linkPath, 'dir'); } catch { symlinked = false; }
  if (symlinked) {
    eq(probe.bucketName(linkPath), probe.bucketName(DOMAINS),
      'the same folder reached through a symlink lands in the SAME bucket');
    eq(probe.canonicalDomainsPath(linkPath), probe.canonicalDomainsPath(DOMAINS),
      'and canonicalDomainsPath agrees, which is what the record then carries');
  } else {
    ok(true, 'symlink creation unavailable on this filesystem — symlink collapse skipped');
  }

  const missing = path.join(TMP_ROOT, 'does-not-exist-at-all');
  ok(probe.canonicalDomainsPath(missing) === path.resolve(missing),
    'a folder that does not exist yet keeps its resolved form rather than throwing');
  eq(probe.bucketName(DOMAINS).length, probe.__testing.BUCKET_HEX_CHARS,
    'the bucket name is the documented width');
}

// ── §3. TWO REAL CHILD PROCESSES over ONE domains folder ────────────────────
section('3. Two real processes, one knowledge folder — each sees the other');

const CHILD = path.join(TMP_ROOT, 'child.mjs');
writeFileSync(CHILD, `
import http from 'node:http';
import { registerInstance, listInstances, listOtherInstances, instanceIdentity, IDENTITY_PATH } from ${JSON.stringify(path.join(REPO_ROOT, 'src/brain/instance-probe.js'))};
const domains = process.env.CHILD_DOMAINS;
// v4.21.0: a live Curator answers on its port who it is (GET /api/config/instance), as the server does.
const srv = http.createServer((req, res) => { if (req.url === IDENTITY_PATH) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(instanceIdentity())); } else { res.statusCode = 404; res.end(); } });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
await registerInstance({ domainsDir: domains, port, version: 'test' });
process.stdout.write(JSON.stringify({ ready: true, pid: process.pid, port }) + '\\n');
let buf = '';
process.stdin.on('data', async (chunk) => {
  buf += chunk.toString();
  let i;
  while ((i = buf.indexOf('\\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (line === 'LIST') {
      const others = await listOtherInstances(domains);
      const all = await listInstances(domains);
      process.stdout.write(JSON.stringify({ others, allPids: all.map(r => r.pid) }) + '\\n');
    } else if (line === 'QUIT') {
      process.exit(0);   // clean exit -> the 'exit' handler must remove the marker
    }
  }
});
`, 'utf8');

function startChild(port) {
  const child = spawn(process.execPath, [CHILD], {
    env: {
      ...process.env,
      CHILD_DOMAINS: DOMAINS,
      CHILD_PORT: String(port),
      CURATOR_TEST_USER_DATA_DIR: USER_DATA,
      CURATOR_TEST_DOMAINS_DIR: DOMAINS,
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const lines = [];
  const waiters = [];
  let acc = '';
  child.stdout.on('data', (d) => {
    acc += d.toString();
    let i;
    while ((i = acc.indexOf('\n')) >= 0) {
      const line = acc.slice(0, i).trim();
      acc = acc.slice(i + 1);
      if (!line) continue;
      // A line is EITHER handed to a waiting reader OR queued — never both.
      // Doing both leaves a stale copy in the queue, and the next read then
      // returns the PREVIOUS message; that defect was hit while writing this
      // suite and it presented as "child B never answered", which is exactly
      // the failure the suite is meant to detect for real.
      const w = waiters.shift();
      if (w) w(JSON.parse(line));
      else lines.push(line);
    }
  });
  child.stderr.on('data', () => { /* diagnostics only */ });
  child.next = () => new Promise((resolve, reject) => {
    if (lines.length) return resolve(JSON.parse(lines.shift()));
    waiters.push(resolve);
    setTimeout(() => reject(new Error('child produced no line within 10s')), 10000).unref();
  });
  child.send = (s) => child.stdin.write(s + '\n');
  return child;
}

let childRecordA = null;
{
  const a = startChild(3333);
  const readyA = await a.next();
  const b = startChild(51234);
  const readyB = await b.next();
  ok(readyA.pid !== readyB.pid, 'two genuinely different OS processes are running');

  a.send('LIST');
  const seenByA = await a.next();
  b.send('LIST');
  const seenByB = await b.next();

  ok(seenByA.others.some(o => o.pid === readyB.pid),
    'process A sees process B over the same knowledge folder');
  ok(!seenByA.others.some(o => o.pid === readyA.pid),
    'process A does NOT report ITSELF — the banner must never fire for the app the user is looking at');
  ok(seenByA.allPids.includes(readyA.pid) && seenByA.allPids.includes(readyB.pid),
    'CONTROL: listInstances DOES include A itself, so the exclusion above is a filter and not an empty registry');
  ok(seenByB.others.some(o => o.pid === readyA.pid),
    'and process B symmetrically sees process A');

  const bRecord = seenByA.others.find(o => o.pid === readyB.pid);
  eq(bRecord.port, readyB.port, 'the reported port is the one the other process actually bound');
  ok(typeof bRecord.kind === 'string' && bRecord.kind.length > 0,
    `the record names WHAT the other copy is, in plain words (got ${JSON.stringify(bRecord.kind)})`);

  // v4.21.0: the label comes from the platform the record names (a Windows app said "the Mac app").
  const recB = path.join(probe.getBucketDir(DOMAINS), `${readyB.pid}.json`);
  const asRecorded = JSON.parse(readFileSync(recB, 'utf8'));
  for (const [platform, want] of [['win32', 'the Windows app'], ['darwin', 'the Mac app']]) {
    writeFileSync(recB, JSON.stringify({ ...asRecorded, kind: 'the Mac app', app: true, platform }), 'utf8');
    const seen = (await probe.listOtherInstances(DOMAINS)).find((o) => o.pid === readyB.pid);
    ok(seen && seen.kind === want, `★ a real second ${platform}-shaped app answering on its port is reported as "${want}"`);
  }
  writeFileSync(recB, JSON.stringify(asRecorded), 'utf8');

  // Clean quit → the exit handler removes the marker immediately, with no
  // reader having to notice a dead pid first.
  childRecordA = path.join(probe.getBucketDir(DOMAINS), `${readyA.pid}.json`);
  const recordB = path.join(probe.getBucketDir(DOMAINS), `${readyB.pid}.json`);
  ok(existsSync(recordB), 'B\'s marker is on disk while B is alive');
  b.send('QUIT');
  await new Promise(r => b.on('exit', r));
  ok(!existsSync(recordB),
    'a CLEAN quit removes its own marker on the way out — no reader needed');

  // Hard kill → the marker survives the process, and the next read clears it.
  ok(existsSync(childRecordA), 'A\'s marker is still on disk before the kill');
  a.kill('SIGKILL');
  await new Promise(r => a.on('exit', r));
  ok(existsSync(childRecordA),
    'CONTROL: SIGKILL leaves the marker behind — so the stale-clear below is not testing an already-empty directory');

  const afterKill = await probe.listInstances(DOMAINS);
  ok(!afterKill.some(r => r.pid === readyA.pid),
    'a killed process is not reported as live');
  ok(!existsSync(childRecordA),
    'and its marker is REMOVED from disk, so a crash can never block or mislead anyone later');
}

// ── §3b. A stale record whose pid was reused is never a warning (v4.21.0) ──
section('3b. A stale record with a reused pid: no warning, and it is removed');
{
  const bucket = probe.getBucketDir(DOMAINS);
  // A LIVE pid that is not a Curator (this suite's parent), as Windows hands an old pid to another program.
  const reused = process.ppid;
  const closed = await new Promise((r) => { const t = net.createServer(); t.listen(0, '127.0.0.1', () => { const p = t.address().port; t.close(() => r(p)); }); });
  for (const [platform, kind] of [['win32', 'the Mac app'], ['darwin', 'the Mac app']]) {
    const f = path.join(bucket, `${reused}.json`);
    writeFileSync(f, JSON.stringify({ pid: reused, port: closed, kind, app: true, platform, startedAt: Date.now() - 86400000, version: 'old', domainsPath: probe.canonicalDomainsPath(DOMAINS) }), 'utf8');
    const others = await probe.listOtherInstances(DOMAINS);
    ok(!others.some((o) => o.pid === reused), `★ ${platform}: a record from an earlier launch, its pid reused, nothing on its port: no warning`);
    ok(!existsSync(f), `${platform}: and the stale record is removed`);
  }
  // Something else answers on the recorded port (not a Curator with that pid): stale too.
  const other = http.createServer((_q, res) => { res.end('hello'); });
  await new Promise((r) => other.listen(0, '127.0.0.1', r));
  const f2 = path.join(bucket, `${reused}.json`);
  writeFileSync(f2, JSON.stringify({ pid: reused, port: other.address().port, kind: 'the Mac app', app: true, platform: 'win32', startedAt: 1, version: 'old', domainsPath: probe.canonicalDomainsPath(DOMAINS) }), 'utf8');
  ok(!(await probe.listOtherInstances(DOMAINS)).some((o) => o.pid === reused) && !existsSync(f2), 'another program on the recorded port: no warning, record removed');
  await new Promise((r) => other.close(r));
  // A record with no port cannot be verified: said nothing about, and not deleted.
  writeFileSync(f2, JSON.stringify({ pid: reused, port: null, kind: 'a terminal checkout', startedAt: 1, version: 'old', domainsPath: probe.canonicalDomainsPath(DOMAINS) }), 'utf8');
  ok(!(await probe.listOtherInstances(DOMAINS)).some((o) => o.pid === reused) && existsSync(f2), 'a record that cannot be verified: nothing said, nothing deleted');
  rmSync(f2, { force: true });
}

// ── §3c. What answers on the recorded port decides (AUDIT421 M13 and its three guards) ──
section('3c. The recorded port: a Curator with another pid, an older Curator, a timeout, a reset');
{
  const bucket = probe.getBucketDir(DOMAINS);
  const reused = process.ppid;   // a LIVE pid that is not the process answering on the port
  const f = path.join(bucket, `${reused}.json`);
  const put = (port) => writeFileSync(f, JSON.stringify({ pid: reused, port, kind: 'the Mac app', app: true, platform: 'darwin', startedAt: 1, version: '4.20.0', domainsPath: probe.canonicalDomainsPath(DOMAINS) }), 'utf8');
  const reported = async () => (await probe.listOtherInstances(DOMAINS)).some((o) => o.pid === reused);
  const listen = async (srv) => { await new Promise((r) => srv.listen(0, '127.0.0.1', r)); return srv.address().port; };
  const stop = (srv) => new Promise((r) => { if (srv.closeAllConnections) srv.closeAllConnections(); srv.close(() => r()); });

  // A Curator with ANOTHER pid on the recorded port: this app itself took the port of a killed copy.
  const self = http.createServer((q, res) => { if (q.url === probe.IDENTITY_PATH) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(probe.instanceIdentity())); } else { res.statusCode = 404; res.end(); } });
  put(await listen(self));
  ok(!(await reported()), '★ a Curator answering with ANOTHER pid (this app itself) is not reported: the app never warns about itself');
  ok(!existsSync(f), 'and that stale record is removed');
  await stop(self);

  // A Curator older than v4.21.0 (no /instance route: Express's 404), serving THIS folder: the update pair.
  const older = (folder) => http.createServer((q, res) => {
    if (q.url === probe.OLDER_PATH) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, domainsPath: folder, othersTotal: 0, others: [] })); }
    else { res.statusCode = 404; res.setHeader('content-type', 'text/html'); res.end(`<pre>Cannot GET ${q.url}</pre>`); }
  });
  const o1 = older(DOMAINS);
  put(await listen(o1));
  ok(await reported(), '★ M13: a live older Curator (v4.20.0, no /instance) serving this folder on the recorded port is reported');
  ok(existsSync(f), 'M13: and its record is kept');
  await stop(o1);
  const o2 = older(path.join(TMP_ROOT, 'another-folder'));
  put(await listen(o2));
  ok(!(await reported()) && !existsSync(f), 'an older Curator serving ANOTHER folder on that port: not reported, record removed');
  await stop(o2);

  // A port that accepts and never answers: no clear answer in time.
  const held = [];
  const mute = net.createServer((s) => { held.push(s); });
  put(await listen(mute));
  const t0 = Date.now();
  ok(!(await reported()), 'a port that never answers: nothing said');
  ok(existsSync(f), '★ a timeout is not "gone": the record is kept');
  ok(Date.now() - t0 < probe.PROBE_TIMEOUT_MS * 3, `and the read waits about one timeout (${Date.now() - t0} ms)`);
  for (const s of held) s.destroy();
  await new Promise((r) => mute.close(r));

  // A connection reset (accepted, then cut): an error that is not a refusal.
  const cut = net.createServer((s) => { s.resetAndDestroy(); });
  put(await listen(cut));
  ok(!(await reported()), 'a connection reset: nothing said');
  ok(existsSync(f), '★ an error other than a refused connection is not "gone": the record is kept');
  await new Promise((r) => cut.close(r));
  rmSync(f, { force: true });
}

// ── §4. This process: registered, listed, and excluded from "others" ────────
section('4. Own-process handling');
{
  const reg = await probe.registerInstance({ domainsDir: DOMAINS, port: 3333, version: 'suite' });
  ok(reg.ok, 'this process registers');
  const all = await probe.listInstances(DOMAINS);
  ok(all.some(r => r.pid === process.pid), 'listInstances includes this process');
  const others = await probe.listOtherInstances(DOMAINS);
  ok(!others.some(r => r.pid === process.pid), 'listOtherInstances excludes this process');
  eq(others.length, 0, 'with nobody else alive, there are no others');

  // Registering twice must be idempotent, not an error and not a duplicate —
  // a restart-in-place or a second listen callback must not double-count.
  const again = await probe.registerInstance({ domainsDir: DOMAINS, port: 4444, version: 'suite' });
  ok(again.ok, 're-registering the same process succeeds');
  const all2 = await probe.listInstances(DOMAINS);
  eq(all2.filter(r => r.pid === process.pid).length, 1,
    'and leaves exactly one record for this pid');
  eq(all2.find(r => r.pid === process.pid).port, 4444,
    'with the NEW port, so a re-bind is reflected rather than stale');
}

// ── §5. The hash buckets; the recorded PATH decides ────────────────────────
section('5. A record naming a different folder is never reported (and never deleted)');
{
  const bucket = probe.getBucketDir(DOMAINS);
  const foreign = path.join(bucket, '999999.json');
  writeFileSync(foreign, JSON.stringify({
    pid: process.pid,                       // deliberately a LIVE pid
    port: 9999,
    kind: 'a terminal checkout',
    startedAt: Date.now(),
    domainsPath: '/somewhere/else/entirely',
  }), 'utf8');

  const all = await probe.listInstances(DOMAINS);
  ok(!all.some(r => r.port === 9999),
    'a record whose domainsPath is a DIFFERENT folder is not reported, even with a live pid');
  ok(existsSync(foreign),
    'and it is not deleted either — a path mismatch is somebody else\'s business, not junk');
  rmSync(foreign);
}

// ── §6. Junk clears itself ─────────────────────────────────────────────────
section('6. An unparseable record is removed rather than believed');
{
  const bucket = probe.getBucketDir(DOMAINS);
  const junk = path.join(bucket, '999998.json');
  writeFileSync(junk, 'this is not json', 'utf8');
  const all = await probe.listInstances(DOMAINS);
  ok(!all.some(r => r.pid === 999998), 'junk is not reported');
  ok(!existsSync(junk), 'and is removed — link(2) publishes name and content together, so this cannot be a half-written marker');

  const stray = path.join(bucket, 'something.tmp');
  writeFileSync(stray, 'x', 'utf8');
  await probe.listInstances(DOMAINS);
  ok(existsSync(stray), 'a .tmp file mid-publish is skipped, never deleted out from under its writer');
  rmSync(stray);
}

// ── §7. Nothing is EVER written inside the domains folder ──────────────────
section('7. The domains folder is untouched — the property the location argument rests on');
{
  function listTree(dir) {
    const out = [];
    const walk = (d, rel) => {
      for (const name of readdirSync(d)) {
        const p = path.join(d, name);
        const r = rel ? path.join(rel, name) : name;
        out.push(r);
        try { if (statSync(p).isDirectory()) walk(p, r); } catch { /* ignore */ }
      }
    };
    walk(dir, '');
    return out.sort();
  }
  const before = listTree(DOMAINS);
  await probe.registerInstance({ domainsDir: DOMAINS, port: 3333 });
  await probe.listInstances(DOMAINS);
  await probe.listOtherInstances(DOMAINS);
  const after = listTree(DOMAINS);
  eq(JSON.stringify(after), JSON.stringify(before),
    'register + two reads wrote nothing into the domains folder (Personal Sync\'s git work-tree)');

  // Anti-vacuity: the probe DID write somewhere, so the comparison above is
  // not the trivially-true statement that nothing happened at all.
  ok(existsSync(path.join(probe.getBucketDir(DOMAINS), `${process.pid}.json`)),
    'CONTROL: the marker really was written — into the registry, outside domains/');
}

// ── §8. The route, over a real HTTP round trip ─────────────────────────────
section('8. GET /api/config/instances — real router, real socket, allow-listed wire shape');
{
  const express = (await import('express')).default;
  const configRouter = (await import('../src/routes/config.js')).default;
  const app = express();
  app.use(express.json());
  app.use('/api/config', configRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  const port = server.address().port;

  const get = (p) => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: p }, (res) => {
      let body = '';
      res.on('data', (d) => { body += d; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });

  // Nobody else alive → an empty list, and specifically NOT this process.
  const empty = JSON.parse((await get('/api/config/instances')).body);
  ok(empty.ok === true, 'the endpoint answers ok');
  eq(empty.others.length, 0, 'with no second Curator, the list is empty');
  eq(empty.othersTotal, 0, 'and the honest total agrees');

  // Plant a live-looking second instance and read the wire bytes.
  //
  // The pid has to be LIVE (a dead one is cleared on sight) and must not be
  // OURS (the route excludes this process by design), so it is the parent of
  // this process — guaranteed alive for as long as this suite runs.
  const bucket = probe.getBucketDir(getDomainsDir());
  const liveButNotUs = process.ppid;
  const planted = path.join(bucket, `${liveButNotUs}.json`);
  writeFileSync(planted, JSON.stringify({
    pid: liveButNotUs,
    port: 3333,
    kind: 'a terminal checkout',
    startedAt: 1700000000000,
    version: '9.9.9',
    domainsPath: probe.canonicalDomainsPath(getDomainsDir()),
    secretField: 'MUST-NOT-APPEAR-ON-THE-WIRE',
  }), 'utf8');

  // The planted pid is not a server: this section is about the WIRE SHAPE, so the port probe (§3, §3b)
  // is stood in to say "it is that Curator".
  probe.__setProbeForTest(async (r) => (r.pid === liveButNotUs ? 'same' : 'unknown'));
  const res = await get('/api/config/instances');
  probe.__setProbeForTest(null);
  const data = JSON.parse(res.body);
  const who = JSON.parse((await get('/api/config/instance')).body);
  ok(who.curator === true && who.pid === process.pid && Object.keys(who).length === 2, 'GET /api/config/instance says only that it is a Curator and its pid (what another copy checks)');
  eq(res.status, 200, 'the endpoint is a 200 even when it has something to report');
  eq(data.othersTotal, 1, 'the second Curator is reported');
  eq(data.others[0].port, 3333, 'with the port a user needs to find it');
  eq(data.others[0].pid, liveButNotUs, 'and the pid, which is what actually lets them quit it');
  ok(!res.body.includes('MUST-NOT-APPEAR-ON-THE-WIRE'),
    'a field the record happens to carry is NOT spread onto the wire — the toWire() allow-list rule');
  eq(JSON.stringify(Object.keys(data.others[0]).sort()),
    JSON.stringify(['kind', 'pid', 'port', 'startedAt']),
    'the per-instance wire shape is exactly the four allow-listed fields');

  rmSync(planted);
  server.close();
  await new Promise(r => server.once('close', r));
}

// ── §9. The sentence three surfaces share ──────────────────────────────────
section('9. describeOthers — one wording for the log, the banner and the ingest error');
{
  eq(probe.describeOthers([]), null, 'no others -> no sentence at all');
  eq(probe.describeOthers(null), null, 'a missing list is not an error');
  eq(probe.describeOthers([{ kind: 'the Mac app', port: 51234 }]),
    'the Mac app on port 51234', 'one instance names what it is and where');
  eq(probe.describeOthers([{ kind: 'the Mac app', port: null }]),
    'the Mac app', 'a record with no port still produces a usable sentence');
  eq(probe.describeOthers([
      { kind: 'the Mac app', port: 51234 },
      { kind: 'a terminal checkout', port: 3333 },
    ]),
    'the Mac app on port 51234, and a terminal checkout on port 3333',
    'two instances read as one plain sentence');

  const kind = probe.describeThisInstance();
  eq(probe.appLabel('win32'), 'the Windows app', 'the Windows app is named as itself (it said "the Mac app")');
  eq(probe.appLabel('darwin'), 'the Mac app', 'the Mac app');
  ok(['the Mac app', 'the Windows app', 'the Linux app', 'an installed app', 'a terminal checkout'].includes(kind),
    `describeThisInstance returns one of the three plain-word forms (got ${JSON.stringify(kind)})`);
  eq(kind, 'a terminal checkout',
    'and under `node scripts/…` — no Electron, no bundle marker — it is the checkout form');
}

// ── §10. The real credential file was never touched ────────────────────────
section('10. Isolation held');
{
  const after = fingerprint(REAL_CONFIG);
  eq(JSON.stringify(after), JSON.stringify(REAL_CONFIG_BEFORE),
    'the real .curator-config.json is byte-identical (sha256 + size + existence)');
  // The comparison above is only INFORMATIVE when there was a file to
  // compare. In a fresh git worktree there is none, and reporting a green
  // tick for an absent file is precisely the passing-test-that-measures-
  // nothing shape this project keeps writing down. So the state is named.
  console.log(REAL_CONFIG_BEFORE.exists
    ? `  · a real config WAS present (${REAL_CONFIG_BEFORE.size} bytes) — the comparison above is load-bearing`
    : '  · no .curator-config.json in this checkout — the comparison above proves only that none was CREATED');
  ok(process.env.CURATOR_TEST_USER_DATA_DIR === USER_DATA,
    'and the isolation seam was in force for the whole run, which is what kept it that way');
  ok(paths.getCuratorConfigFile().startsWith(USER_DATA + path.sep),
    `every credential path resolved inside the temp dir (got ${paths.getCuratorConfigFile()})`);
}

await probe.unregisterInstance(DOMAINS);
try { rmSync(TMP_ROOT, { recursive: true, force: true }); } catch { /* best-effort */ }

console.log(`\n${'─'.repeat(62)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed) {
  console.log('\nFailures:');
  for (const f of failures) console.log(`  ✗ ${f}`);
  console.log('❌ Instance-probe assertions failed');
  process.exit(1);
}
console.log('✅ All instance-probe assertions green');
