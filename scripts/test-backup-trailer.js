#!/usr/bin/env node
/**
 * v4.12.0 (C-8): every backup commit names the computer that made it —
 * `Curator-Computer: <install-id>` as the LAST line of the message, built by ONE
 * function (sync.js commitMessage) and read back by readBackupTrailers.
 *
 *   §1 commitMessage / trailerComputerOf: one trailer; none without an id; the
 *      LAST line only; a trailer-shaped line mid-body or a bad id names nothing.
 *   §2 Every commit site, driven for real against file:// remotes, and every
 *      commit The Curator made carries exactly one valid trailer naming the
 *      computer that made it: connect push ('Initial'), connect merge (the local
 *      commit and the FETCH_HEAD merge), a Back up now commit, a pull's auto-save,
 *      the pull's merge (-m), the record reconcile commit, and the hygiene
 *      recovery path (the modify/delete commit after a conflict, then the
 *      hygiene cleanup commit).
 *   §3 readBackupTrailers: names each computer and its newest committer date;
 *      ignores commits made by other git clients; `%s` (the subject) unchanged.
 *
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR / CURATOR_TEST_DOMAINS_DIR / HOME,
 * CURATOR_NO_OPEN=1, file:// remotes only.
 */
import { execSync, execFileSync } from 'child_process';
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const ROOT_TMP = mkdtempSync(path.join(tmpdir(), 'curator-trailer-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT_TMP, 'user-data');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(ROOT_TMP, 'unused-domains');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(ROOT_TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_DOMAINS_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });

const sync = await import('../src/brain/sync.js');
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
const { __setSyncTestOverrides, __setSyncInstallIdForTest, setup, pull, commitMessage, trailerComputerOf } = sync;

const sh = (cmd, cwd = ROOT_TMP) =>
  execSync(cmd, { cwd, stdio: 'pipe', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' } }).toString();

let passed = 0, failed = 0;
function ok(cond, msg, detail) {
  if (cond) { passed++; return; }
  failed++;
  console.log(`  ✗ ${msg}${detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : ''}`);
}
const section = (t) => console.log(`\n${t}`);

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 the builder and the reader');
__setSyncInstallIdForTest(() => '7b2c90');
ok(commitMessage('Subject') === 'Subject\n\nCurator-Computer: 7b2c90', 'subject, blank line, one trailer');
ok((commitMessage('S').match(/Curator-Computer:/g) || []).length === 1, 'exactly one trailer');
__setSyncInstallIdForTest(() => null);
ok(commitMessage('Subject') === 'Subject', 'no id: no trailer');
__setSyncInstallIdForTest(() => 'NOT-AN-ID');
ok(commitMessage('Subject') === 'Subject', 'a bad id: no trailer');
ok(trailerComputerOf('S\n\nCurator-Computer: abcd12\n') === 'abcd12', 'last line read');
ok(trailerComputerOf('S\n\nCurator-Computer: abcd12\nSomething after') === null, 'a trailer-shaped line mid-body names nothing');
ok(trailerComputerOf('S\n\nCurator-Computer: aaaa01\nCurator-Computer: bbbb02') === 'bbbb02', 'two trailer lines: the LAST names the computer');
ok(trailerComputerOf('S\n\nCurator-Computer: ZZZZ') === null, 'a bad id names nothing');
ok(trailerComputerOf('S\n\nCurator-Computer: abcd12 extra') === null, 'extra text on the line names nothing');
ok(trailerComputerOf('S\n\nX-Curator-Computer: abcd12') === null, 'a prefixed key names nothing');
ok(trailerComputerOf(null) === null, 'null body');

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 every commit site');
let n = 0;
function computer(remote, name, id) {
  const dir = path.join(ROOT_TMP, `${name}-${++n}`);
  mkdirSync(dir);
  const c = {
    name, id,
    domains: path.join(dir, 'folder'),
    gitDir: path.join(dir, 'gitdir'),
    configFile: path.join(dir, 'config.json'),
    url: `file://${remote}`,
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
const write = (base, rel, text) => { const p = path.join(base, rel); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, text); };
const append = (base, rel, text) => { const p = path.join(base, rel); mkdirSync(path.dirname(p), { recursive: true }); appendFileSync(p, text); };
const gitOf = (c) => `git --git-dir="${c.gitDir}" --work-tree="${c.domains}"`;
/** Every commit reachable from HEAD in a computer's repo: [{h, s, body}] */
function commits(c) {
  return sh(`${gitOf(c)} log HEAD --format=%H%x1f%s%x1f%B%x1e`).split('\x1e')
    .map((r) => r.replace(/^\n+/, '')).filter(Boolean)
    .map((r) => { const [h, s, body] = r.split('\x1f'); return { h, s, body: body || '' }; });
}
const seen = new Map();   // subject (normalised) → set of trailer ids
function audit(c, external = new Set()) {
  for (const k of commits(c)) {
    if (external.has(k.s)) continue;
    const count = (k.body.match(/^Curator-Computer: /gm) || []).length;
    const id = trailerComputerOf(k.body);
    const key = k.s.replace(/\d.*$/, '').trim();
    if (!seen.has(key)) seen.set(key, new Set());
    seen.get(key).add(id);
    ok(count === 1 && id !== null, `commit "${k.s}" carries exactly one valid trailer`, k.body);
  }
}

const remote = path.join(ROOT_TMP, 'remote.git');
sh(`git init -q --bare -b main "${remote}"`);
const A = computer(remote, 'a', 'aaaa01');
write(A.domains, 'd/CLAUDE.md', 'schema\n');
write(A.domains, 'd/wiki/index.md', '# Index\n');
write(A.domains, 'd/wiki/.health-dismissed.jsonl', '{"type":"orphans","slug":"x1","dismissedAt":"2026-11-01"}\n');
await setup(A.url, 't', 'push');                                        // 'Initial The Curator sync'
const B = computer(remote, 'b', 'bbbb02');
write(B.domains, 'e/CLAUDE.md', 'schema e\n');
write(B.domains, 'e/wiki/index.md', '# E\n');
await setup(B.url, 't', 'merge');                                       // local commit + FETCH_HEAD merge
B.use(); await sync.sync();
A.use(); await pull(); write(A.domains, 'd/wiki/entities/p.md', '# P\n'); await sync.push();   // a Back up now commit
// Divergence: B saves locally (pull auto-save) while A has pushed; pull merges with -m.
A.use(); write(A.domains, 'd/wiki/entities/q.md', '# Q\n'); await sync.sync();
B.use(); write(B.domains, 'e/wiki/entities/r.md', '# R\n'); await pull();
// Record reconcile: both computers add a dismissal line, A pulls B's.
A.use(); append(A.domains, 'd/wiki/.health-dismissed.jsonl', '{"type":"orphans","slug":"a2","dismissedAt":"2026-11-02"}\n'); await sync.sync();
B.use(); await pull(); append(B.domains, 'd/wiki/.health-dismissed.jsonl', '{"type":"orphans","slug":"b2","dismissedAt":"2026-11-02"}\n');
A.use(); append(A.domains, 'd/wiki/.health-dismissed.jsonl', '{"type":"orphans","slug":"a3","dismissedAt":"2026-11-03"}\n'); await sync.sync();
B.use(); await sync.sync();
// v4.12.1 fix round 1 (audit F2 b): a successful pull forgets the last remote
// OBSERVATION (the incoming file list the setup check reads): after the merge
// those files are here, and Home must stop asking for Back up now.
const TS = await import('../src/brain/tray-summary.js');
TS.noteRemoteStatus({ configured: true, remoteChecked: true, behindFiles: 1, files: ['d/state/p/claude-code/bbbb02/current.md'], checkedAt: new Date().toISOString() });
ok(TS.readRemoteIncoming() && TS.readRemoteIncoming().files.length === 1, 'F2 control: a remote observation is kept before the pull');
const CP = await import('../src/routes/computers.js');
CP.__setPresenceCacheForTest({ ok: true, others: [{ key: 'install:bbbb02', savesWaiting: 1 }] });
ok(CP.__presenceCacheHeld(), 'R2 control: a presence answer is cached before the pull');
A.use(); await pull();
ok(!CP.__presenceCacheHeld(), 'R2: a successful pull forgets Home’s cached presence (no stale "1 newer save waiting")');
ok(TS.readRemoteIncoming() === null, 'F2: a successful pull forgets the remote observation (no stale "saved newer notes")', JSON.stringify(TS.readRemoteIncoming()));
const subjectsA = commits(A).map((k) => k.s);
const subjectsB = commits(B).map((k) => k.s);
const all = [...new Set([...subjectsA, ...subjectsB])];
ok(all.some((s) => /^Initial The Curator sync/.test(s)), 'site: connect push', all.join(' | '));
ok(all.some((s) => /^Local wiki, before connecting sync/.test(s)), 'site: connect merge (local commit)');
const mergeHashes = new Set([...commits(A), ...commits(B)].filter((k) => /^Merge branch 'main' of GitHub/.test(k.s)).map((k) => k.h));
ok(mergeHashes.size >= 2, 'sites: connect merge + pull merge', mergeHashes.size);
ok(all.some((s) => /^The Curator sync — /.test(s)), 'site: Back up now commit');
ok(all.some((s) => /^Auto-save before sync — /.test(s)), 'site: pull auto-save');
ok(all.some((s) => /^Backup: kept both computers' records/.test(s)), 'site: record reconcile', all.join(' | '));
audit(A);
audit(B);
const bySubjectIds = [...seen.entries()].map(([k, v]) => `${k}:${[...v].join('/')}`).join(' ; ');
ok([...seen.get('Initial The Curator sync') || []].join() === 'aaaa01', 'the connect-push commit names A', bySubjectIds);
ok([...seen.get('Local wiki, before connecting sync') || []].join() === 'bbbb02', 'the connect-merge commit names B', bySubjectIds);

// The hygiene recovery path (sync.js recoverHygieneMergeConflict + the cleanup
// commit), driven the way test-sync-hygiene §14 drives it: a raw-git client
// modifies a tracked .write-lock that this computer already untracked and removed.
const remote2 = path.join(ROOT_TMP, 'remote2.git');
sh(`git init -q --bare -b main "${remote2}"`);
const RAW = path.join(ROOT_TMP, 'raw-client');
mkdirSync(RAW);
const raw = (cmd) => sh(`git ${cmd}`, RAW);
raw('init -q -b main');
raw(`remote add origin "${remote2}"`);
write(RAW, 'f.txt', 'x');
write(RAW, 'articles/.write-lock', 'base-lock');
raw('add -A');
raw('-c user.email=a@a -c user.name=a commit -q -m base');
raw('push -q -u origin main');
const H = computer(remote2, 'h', 'cccc03');
mkdirSync(H.gitDir, { recursive: true });
sh(`git --git-dir="${H.gitDir}" --work-tree="${H.domains}" init -q -b main`);
sh(`${gitOf(H)} config user.email h@h`);
sh(`${gitOf(H)} config user.name h`);
sh(`${gitOf(H)} remote add origin "${remote2}"`);
sh(`${gitOf(H)} fetch -q origin`);
sh(`${gitOf(H)} checkout -q -b main origin/main`);
writeFileSync(H.configFile, JSON.stringify({ repoUrl: remote2, token: 't' }));
sh(`${gitOf(H)} rm --cached -q --ignore-unmatch -- articles/.write-lock`);
sh(`${gitOf(H)} -c user.email=h@h -c user.name=h commit -q -m "H: earlier untrack"`);
rmSync(path.join(H.domains, 'articles', '.write-lock'), { force: true });
write(RAW, 'articles/.write-lock', 'modified-by-raw');
raw('add -A');
raw('-c user.email=a@a -c user.name=a commit -q -m "raw modifies write-lock"');
raw('push -q origin main');
H.use();
let hErr = null;
let hRes = null;
try { hRes = await pull(); } catch (e) { hErr = e; }
ok(!hErr && hRes && /auto-resolved/.test(hRes.details || ''), 'the hygiene recovery path ran', hErr ? hErr.message : JSON.stringify(hRes).slice(0, 300));
const hSubjects = commits(H).map((k) => k.s);
ok(hSubjects.some((s) => /^Sync hygiene cleanup/.test(s)), 'site: hygiene cleanup commit', hSubjects.join(' | '));
ok(hSubjects.filter((s) => /^Merge branch 'main' of GitHub/.test(s)).length === 1, 'site: the commit after a hygiene conflict (not --no-edit)', hSubjects.join(' | '));
audit(H, new Set(['base', 'raw modifies write-lock', 'H: earlier untrack']));

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 readBackupTrailers');
A.use();
await pull();
const tr = await sync.readBackupTrailers();
ok(tr.sha && tr.lastBackupAt.aaaa01 && tr.lastBackupAt.bbbb02, 'both computers named', JSON.stringify(tr));
const newestB = sh(`git --git-dir="${remote}" log main --format=%cI%x1f%B%x1e`).split('\x1e').map((r) => r.replace(/^\n+/, '')).filter(Boolean)
  .map((r) => r.split('\x1f')).filter(([, b]) => trailerComputerOf(b) === 'bbbb02').map(([at]) => Date.parse(at)).sort((x, y) => y - x)[0];
ok(Date.parse(tr.lastBackupAt.bbbb02) === newestB, 'lastBackupAt is the newest committer date for that computer');
ok(Object.keys(tr.lastBackupAt).every((k) => /^[0-9a-f]{4,16}$/.test(k)), 'only install ids as keys');
H.use();
const trH = await sync.readBackupTrailers({ range: 'HEAD' });
ok(trH.lastBackupAt.cccc03 && Object.keys(trH.lastBackupAt).length === 1, 'commits from other git clients name nothing', JSON.stringify(trH));
const subj = sh(`git --git-dir="${remote}" log main -n 1 --format=%s`).trim();
ok(!/Curator-Computer/.test(subj), '%s (the subject) carries no trailer', subj);

// ── §4 (fix round 1, audit L1) ──────────────────────────────────────────
section('§4 a message carrying \\x1e / \\x1f cannot forge a record or its date');
{
  const forged = 'Backup\n\nbody\x1e' + 'f'.repeat(40) + '\x1f2099-01-01T00:00:00+00:00\x1fforged\n\nCurator-Computer: 9999ff\x1e\nCurator-Computer: dddd44';
  write(RAW, 'g.txt', 'forged');
  raw('add -A');
  execFileSync('git', ['-c', 'user.email=a@a', '-c', 'user.name=a', 'commit', '-q', '-F', '-'], { cwd: RAW, input: forged, env: { ...process.env, GIT_COMMITTER_DATE: '2030-01-01T00:00:00Z' } });
  raw('push -q origin main');
  H.use();
  await pull();
  const trF = await sync.readBackupTrailers({ range: 'origin/main' });
  ok(!('9999ff' in trF.lastBackupAt), 'the forged mid-message record names nothing', JSON.stringify(trF.lastBackupAt));
  ok(Object.values(trF.lastBackupAt).every((v) => !/^2099/.test(v)), 'no date from inside a message', JSON.stringify(trF.lastBackupAt));
  ok(!trF.lastBackupAt.dddd44 || /^2030-01-01/.test(trF.lastBackupAt.dddd44), 'a real commit’s own trailer reads its OWN committer date', JSON.stringify(trF.lastBackupAt));
}

__setSyncInstallIdForTest(null);
rmSync(ROOT_TMP, { recursive: true, force: true });
console.log(`\ntest-backup-trailer: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
