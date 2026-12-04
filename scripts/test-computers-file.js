#!/usr/bin/env node
/**
 * v4.12.0 (C-1 · C-2): the computer file — src/brain/computers.js and its Sync
 * integration (sync.js publishThisComputer in push()/connect()).
 *
 *   §1 cleanComputerName: accepted and refused names (path, `~`, `/`, `\`, `:`,
 *      a ghp_ token, a bidi control, 41 chars, a C1 control, a leading dot), on
 *      write (setComputerName) AND on read (a hand-edited file is skipped).
 *   §2 defaultComputerName: possessive stripped; otherwise a platform word (the
 *      raw OS name is never published).
 *   §3 publishComputerFile: exact bytes; idempotent (two publishes = one write,
 *      updatedAt unchanged); updatedAt moves only on a fact change; never written
 *      when Sync is off or the id is null; never through a symlinked file or folder;
 *      only its own id's file.
 *   §4 readComputerFiles: filename/id mismatch, oversize, symlink, bad JSON,
 *      another version, a bad sibling — all skipped, never thrown.
 *   §5 Sync's treatment: not git-ignored, not a record file, not left out, not a
 *      non-domain loose file in the backup report.
 *   §7 (fix round 2, H1/H2) a newer save waiting on GitHub, by computer, and
 *      the changes waiting for another computer's next backup.
 *   §6 Two computers, one bare remote: both publish, push and pull; both files on
 *      both sides, no conflict, the deletion guard silent, the backup report's
 *      non-domain list empty, each commit carries its own computer's trailer.
 *
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR / CURATOR_TEST_DOMAINS_DIR / HOME,
 * CURATOR_NO_OPEN=1, file:// remotes only.
 */
import { execSync } from 'child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync, statSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const ROOT_TMP = mkdtempSync(path.join(tmpdir(), 'curator-computers-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT_TMP, 'user-data');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(ROOT_TMP, 'unused-domains');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(ROOT_TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_DOMAINS_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });

const comp = await import('../src/brain/computers.js');
const sync = await import('../src/brain/sync.js');
const records = await import('../src/brain/sync-records.js');
const safetyMod = await import('../src/brain/sync-safety.js');
const config = await import('../src/brain/config.js');
const { computerFilePath, computersDir } = await import('../src/brain/paths.js');
const { __setDomainsDirOverride, setComputerName, getComputerName } = config;
const { __setSyncTestOverrides, __setSyncInstallIdForTest, setup, pull } = sync;

const sh = (cmd, cwd = ROOT_TMP) =>
  execSync(cmd, { cwd, stdio: 'pipe', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' } }).toString();

let passed = 0, failed = 0;
function ok(cond, msg, detail) {
  if (cond) { passed++; return; }
  failed++;
  console.log(`  ✗ ${msg}${detail !== undefined ? '\n      ' + String(detail).slice(0, 500) : ''}`);
}
const section = (t) => console.log(`\n${t}`);

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 cleanComputerName');
const C = comp.cleanComputerName;
ok(C('Mac mini') === 'Mac mini', 'plain name');
ok(C('  Mac   \u00a0 mini ') === 'Mac mini', 'trim + collapse');
ok(C('Mac\tmini') === null, 'a tab (C0) refused');
ok(C('Cafe\u0301') === 'Caf\u00e9', 'NFC');
ok(C('MacBook Pro · 2') === 'MacBook Pro · 2', 'a middle dot is fine');
ok(C('ab '.repeat(13) + 'a') === 'ab '.repeat(13) + 'a', '40 code points accepted');
ok(C('😀'.repeat(40)) !== null, '40 astral code points accepted (code points, not UTF-16 units)');
const refused = {
  'a path': '/Users/sam/Desktop',
  'a tilde': '~/notes',
  'a slash': 'Mac/mini',
  'a backslash': 'C:\\Users',
  'a colon': 'Mac: mini',
  'a ghp_ token': 'ghp_' + 'A'.repeat(36),
  'a github_pat_': 'github_pat_11AAAA',
  'an sk- key': 'sk-abc',
  'a slack token': 'xoxb-1234',
  'a long token run': 'A1b2C3d4E5f6G7h8I9j0K1l2M3',
  'a bidi control': 'Mac\u202emini',
  'an isolate': 'Mac\u2066mini',
  '41 chars': 'x'.repeat(41),
  'a C1 control': 'Mac\u0085mini',
  'a C0 control': 'Mac\u0007mini',
  'a leading dot': '.hidden',
  'empty': '   ',
  'angle brackets': '<img src=x>',
  'a quote': 'a"b',
  'a backtick': 'a`b',
};
for (const [label, v] of Object.entries(refused)) ok(C(v) === null, `refused: ${label}`, JSON.stringify(C(v)));
ok(C(null) === null && C(42) === null, 'non-strings refused');
let threw = null;
try { setComputerName('Mac/mini'); } catch (e) { threw = e; }
ok(threw && threw.code === 'invalid-name' && threw.status === 400, 'setComputerName refuses an invalid name (400 invalid-name)');
ok(getComputerName() === null, '… nothing stored');
ok(setComputerName('  Studio  ') === 'Studio', 'setComputerName stores the clean name');
ok(setComputerName(null) === null, 'null clears it');
// A hand-edited invalid value reads as absent.
const cfgFile = path.join(process.env.CURATOR_TEST_USER_DATA_DIR, '.curator-config.json');
const cfgNow = existsSync(cfgFile) ? JSON.parse(readFileSync(cfgFile, 'utf8')) : {};
writeFileSync(cfgFile, JSON.stringify({ ...cfgNow, computerName: 'ghp_' + 'B'.repeat(36) }));
ok(getComputerName() === null, 'a stored token-shaped name reads as absent');
writeFileSync(cfgFile, JSON.stringify(cfgNow));

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 defaultComputerName');
ok(comp.defaultComputerName({ platform: 'darwin', osName: 'Sam\u2019s Mac mini' }) === 'Mac mini', 'curly possessive stripped');
ok(comp.defaultComputerName({ platform: 'darwin', osName: "Ana's MacBook Pro" }) === 'MacBook Pro', 'straight possessive stripped');
ok(comp.defaultComputerName({ platform: 'darwin', osName: 'Sams-MacBook' }) === 'Mac', 'no possessive: platform word (never the OS name)');
ok(comp.defaultComputerName({ platform: 'win32', osName: 'DESKTOP-J4K2' }) === 'Windows PC', 'Windows: platform word');
ok(comp.defaultComputerName({ platform: 'linux', osName: 'box' }) === 'Linux computer', 'Linux: platform word');
ok(comp.defaultComputerName({ platform: 'darwin', osName: "Sam's ghp_" + 'C'.repeat(30) }) === 'Mac', 'a possessive tail that fails validation: platform word');

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 publishComputerFile');
const D = path.join(ROOT_TMP, 'pubfolder');
mkdirSync(D);
let clock = Date.parse('2026-12-04T09:12:03.000Z');
const now = () => new Date(clock);
const base = { domainsDir: D, installId: 'f8d40a', syncConfigured: true, setting: 'Mac mini', siblings: ['17d23c', 'f8d40a', 'zz'], platform: 'darwin', osName: 'x', now };
let r = await comp.publishComputerFile(base);
const file = computerFilePath(D, 'f8d40a');
const EXACT = '{\n  "v": 1,\n  "name": "Mac mini",\n  "nameSource": "user",\n  "platform": "darwin",\n  "siblings": [\n    "17d23c"\n  ],\n  "updatedAt": "2026-12-04T09:12:03.000Z"\n}\n';
ok(r.written === true && readFileSync(file, 'utf8') === EXACT, 'exact bytes (own id and a bad id left out of siblings)', readFileSync(file, 'utf8'));
const mtime1 = statSync(file).mtimeMs;
clock += 60000;
r = await comp.publishComputerFile(base);
ok(r.written === false && r.reason === 'current', 'second publish: no write');
ok(readFileSync(file, 'utf8') === EXACT && statSync(file).mtimeMs === mtime1, '… bytes and mtime unchanged (updatedAt kept)');
r = await comp.publishComputerFile({ ...base, siblings: ['17d23c', 'aaaa'] });
ok(r.written && JSON.parse(readFileSync(file, 'utf8')).updatedAt === new Date(clock).toISOString(), 'a sibling change moves updatedAt');
ok(JSON.stringify(JSON.parse(readFileSync(file, 'utf8')).siblings) === '["17d23c","aaaa"]', 'siblings sorted');
r = await comp.publishComputerFile({ ...base, setting: null, osName: 'Sam\u2019s Mac mini', siblings: ['17d23c', 'aaaa'] });
const j = JSON.parse(readFileSync(file, 'utf8'));
ok(j.name === 'Mac mini' && j.nameSource === 'default', 'no setting: the default name, nameSource default');
ok(Object.keys(j).join(',') === 'v,name,nameSource,platform,siblings,updatedAt', 'no other key ever');
const D2 = path.join(ROOT_TMP, 'pub-off');
mkdirSync(D2);
r = await comp.publishComputerFile({ ...base, domainsDir: D2, syncConfigured: false });
ok(r.written === false && r.reason === 'sync-off' && !existsSync(path.join(D2, '.curator')), 'Sync off: nothing written, no folder');
r = await comp.publishComputerFile({ ...base, domainsDir: D2, installId: null });
ok(r.written === false && r.reason === 'no-install-id' && !existsSync(path.join(D2, '.curator')), 'no install id: nothing written');
r = await comp.publishComputerFile({ ...base, domainsDir: D2, installId: '../x' });
ok(r.written === false && !existsSync(path.join(D2, '.curator')), 'a path-shaped id: nothing written');
ok(computerFilePath(D2, 'ABC') === null && computerFilePath(D2, '../a') === null, 'computerFilePath refuses a non-id');
// Symlinked file and folder.
const D3 = path.join(ROOT_TMP, 'pub-link');
mkdirSync(path.join(D3, '.curator', 'computers'), { recursive: true });
const outside = path.join(ROOT_TMP, 'outside.json');
writeFileSync(outside, 'ORIGINAL');
symlinkSync(outside, computerFilePath(D3, 'f8d40a'));
let linkErr = null;
try { r = await comp.publishComputerFile({ ...base, domainsDir: D3 }); } catch (e) { linkErr = e; }
ok(readFileSync(outside, 'utf8') === 'ORIGINAL', 'a symlinked file is never written through', linkErr && linkErr.message);
const D4 = path.join(ROOT_TMP, 'pub-linkdir');
mkdirSync(path.join(D4, '.curator'), { recursive: true });
const outDir = path.join(ROOT_TMP, 'outdir');
mkdirSync(outDir);
symlinkSync(outDir, path.join(D4, '.curator', 'computers'));
try { r = await comp.publishComputerFile({ ...base, domainsDir: D4 }); } catch { r = { written: false }; }
ok(r.written === false && readdirSync(outDir).length === 0, 'a symlinked computers folder is never written into');
// Audit L3: a LINKED `.curator` — nothing is made inside its target.
const D5 = path.join(ROOT_TMP, 'pub-linkcurator');
mkdirSync(D5, { recursive: true });
const outCur = path.join(ROOT_TMP, 'outcurator');
mkdirSync(outCur);
symlinkSync(outCur, path.join(D5, '.curator'));
try { r = await comp.publishComputerFile({ ...base, domainsDir: D5 }); } catch { r = { written: false }; }
ok(r.written === false && r.reason === 'not-a-folder' && readdirSync(outCur).length === 0, 'a linked .curator: refused, and no computers folder made in its target', JSON.stringify({ r, made: readdirSync(outCur) }));
// Only its own file: other files untouched.
writeFileSync(computerFilePath(D, 'acb035'), '{"other":true}');
await comp.publishComputerFile({ ...base, setting: 'Renamed' });
ok(readFileSync(computerFilePath(D, 'acb035'), 'utf8') === '{"other":true}', 'another id\u2019s file is never written');

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 readComputerFiles');
const R = path.join(ROOT_TMP, 'readfolder');
const RD = computersDir(R);
mkdirSync(RD, { recursive: true });
const good = (name, extra = {}) => JSON.stringify({ v: 1, name, nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: '2026-12-04T09:00:00.000Z', ...extra });
writeFileSync(path.join(RD, 'acb035.json'), good('MacBook Pro', { siblings: ['17d23c'] }));
writeFileSync(path.join(RD, 'ABCDEF.json'), good('Upper'));                 // not an id
writeFileSync(path.join(RD, 'acb036.txt'), good('Txt'));
writeFileSync(path.join(RD, 'acb037.json'), good('/etc/passwd'));
writeFileSync(path.join(RD, 'acb038.json'), good('Bidi\u202e'));
writeFileSync(path.join(RD, 'acb039.json'), good('x'.repeat(41)));
writeFileSync(path.join(RD, 'acb03a.json'), good('ghp_' + 'D'.repeat(36)));
writeFileSync(path.join(RD, 'acb03b.json'), '{not json');
writeFileSync(path.join(RD, 'acb03c.json'), good('V2', { v: 2 }));
writeFileSync(path.join(RD, 'acb03d.json'), good('BadSib', { siblings: ['../x'] }));
writeFileSync(path.join(RD, 'acb03e.json'), good('Big', { pad: 'x'.repeat(5000) }));
writeFileSync(path.join(RD, 'acb03f.json'), good('Plat', { platform: 'beos' }));
writeFileSync(path.join(RD, 'acb040.json'), good('Mac\u0085mini'));
symlinkSync(path.join(RD, 'acb035.json'), path.join(RD, 'acb041.json'));
const files = await comp.readComputerFiles(R);
ok(files.length === 1 && files[0].id === 'acb035' && files[0].name === 'MacBook Pro' && files[0].siblings[0] === '17d23c', 'only the valid file is read', JSON.stringify(files));
ok(JSON.stringify(await comp.readComputerFiles(path.join(ROOT_TMP, 'nope'))) === '[]', 'absent folder: []');

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 Sync treatment');
ok(records.recordKind('.curator/computers/abc123.json') === null, 'not a record file (recordKind null)');
ok(safetyMod.classifyLeftOut('.curator/computers/abc123.json') === 'own', 'never classed housekeeping/credential/raw (were it ever left out)', safetyMod.classifyLeftOut('.curator/computers/abc123.json'));
ok(!sync.__testing.DOMAINS_GITIGNORE_RULES.some((r) => /curator/.test(r) && !/curator-trash|\.curator-/.test(r)), 'no ignore rule names .curator', JSON.stringify(sync.__testing.DOMAINS_GITIGNORE_RULES));
ok(!safetyMod.isCredentialPath('.curator/computers/abc123.json'), 'not a credential path');

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 two computers, one bare remote');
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
const remote = path.join(ROOT_TMP, 'remote.git');
sh(`git init -q --bare -b main "${remote}"`);
const A = computer(remote, 'a', 'aaaa01');
mkdirSync(path.join(A.domains, 'd', 'wiki'), { recursive: true });
writeFileSync(path.join(A.domains, 'd', 'CLAUDE.md'), 'schema\n');
writeFileSync(path.join(A.domains, 'd', 'wiki', 'index.md'), '# Index\n');
setComputerName('Studio A');
await setup(A.url, 't', 'push');
ok(!existsSync(computerFilePath(A.domains, 'aaaa01')), 'connect does not publish (amendment A13: it would change what connect assesses)');
await sync.push();
ok(existsSync(computerFilePath(A.domains, 'aaaa01')), 'the first Back up now publishes A\u2019s file');
const B = computer(remote, 'b', 'bbbb02');
setComputerName('Laptop B');
await setup(B.url, 't', 'pull');
B.use();
const rB = await sync.sync();
ok(rB && rB.ok !== false, 'B sync ok', JSON.stringify(rB).slice(0, 300));
A.use();
setComputerName('Studio A');
const pA = await pull();
const remoteFiles = sh(`git --git-dir="${remote}" ls-tree -r --name-only main`).split('\n').filter(Boolean);
ok(remoteFiles.includes('.curator/computers/aaaa01.json') && remoteFiles.includes('.curator/computers/bbbb02.json'), 'both files on GitHub', remoteFiles.join(','));
ok(existsSync(computerFilePath(A.domains, 'bbbb02')) && existsSync(computerFilePath(A.domains, 'aaaa01')), 'both files on A');
B.use();
await pull();
ok(existsSync(computerFilePath(B.domains, 'aaaa01')) && existsSync(computerFilePath(B.domains, 'bbbb02')), 'both files on B');
const onA = await comp.readComputerFiles(A.domains);
ok(onA.map((f) => f.name).sort().join('|') === 'Laptop B|Studio A', 'names read back on A', JSON.stringify(onA));
ok(!existsSync(path.join(A.domains, '.curator', 'computers', 'aaaa01.json.orig')) && !sh(`git --git-dir="${A.gitDir}" --work-tree="${A.domains}" status --porcelain`).includes('UU'), 'no conflict');
// A renames and backs up; B pulls and sees it; the deletion guard stays silent.
A.use();
setComputerName('Studio A2');
const sA = await sync.sync();
ok(sA && sA.ok !== false && !sA.needsConfirm, 'A rename + sync: no deletion confirm', JSON.stringify(sA).slice(0, 300));
B.use();
const plB = await pull();
ok(!plB || !plB.needsConfirm, 'B pull: no deletion confirm');
ok(JSON.parse(readFileSync(computerFilePath(B.domains, 'aaaa01'), 'utf8')).name === 'Studio A2', 'B sees the new name');
// Trailers: each commit names its own computer.
const log = sh(`git --git-dir="${remote}" log main --format=%B%x1e`).split('\x1e').map((x) => x.trim()).filter(Boolean);
ok(log.every((b) => /\nCurator-Computer: (aaaa01|bbbb02)$/.test(b)), 'every commit on GitHub carries a trailer', log.map((b) => b.slice(-40)).join(' || '));
const tr = await sync.readBackupTrailers();
ok(tr.lastBackupAt.aaaa01 && tr.lastBackupAt.bbbb02, 'readBackupTrailers names both computers', JSON.stringify(tr));
// Backup report: the computer files are not loose non-domain files.
A.use();
const rep = sA && sA.pushResult && sA.pushResult.backup;
ok(rep && typeof rep === 'object' && !JSON.stringify(rep).includes('.curator'), 'the backup report never lists .curator', JSON.stringify(rep).slice(0, 400));

// ── §7 ───────────────────────────────────────────────────────────────────
// v4.12.0 fix round 2 (H1, H2): what waits on GitHub, per computer, from
// local refs only — A's newer save that B has not brought in, and the
// changes A sent that B's last backup does not hold.
section('§7 a newer save waiting, and changes waiting for the other computer');
A.use();
const trBefore = await sync.readBackupTrailers();
ok(trBefore.lastBackupSha && /^[0-9a-f]{40}$/.test(trBefore.lastBackupSha.bbbb02 || ''), 'readBackupTrailers keeps each computer’s newest backup commit', JSON.stringify(trBefore.lastBackupSha));
mkdirSync(path.join(A.domains, 'd', 'state', 'proj', 'claude-code', 'sams-studio-aaaa01'), { recursive: true });
writeFileSync(path.join(A.domains, 'd', 'state', 'proj', 'claude-code', 'sams-studio-aaaa01', 'current.md'), '# A note\n');
writeFileSync(path.join(A.domains, 'd', 'state', 'proj', 'claude-code', 'sams-studio-aaaa01', 'journal.jsonl'), '{}\n');
const sA7 = await sync.sync();
ok(sA7 && sA7.ok !== false, 'A backs up its save', JSON.stringify(sA7).slice(0, 200));
B.use();
sh(`git --git-dir="${B.gitDir}" fetch -q origin`);
const inc = await sync.incomingStatePaths();
const waitingFromA = sync.savesWaitingFrom(inc, (seg) => /-aaaa01$/.test(seg));
ok(waitingFromA.length === 1 && waitingFromA[0].project === 'proj' && waitingFromA[0].scope === 'claude-code', 'H1: on B, A’s newer save (two files, one save) waits on GitHub: 1 save', JSON.stringify(waitingFromA));
ok(sync.savesWaitingFrom(inc, (seg) => /-bbbb02$/.test(seg)).length === 0, 'H1: none from B itself');
ok(sync.savesWaitingFrom([{ domain: 'd', segs: ['claude-code', 'sams-studio-aaaa01', 'current.md'] }], (seg) => /-aaaa01$/.test(seg))[0].project === 'd', 'H1: a domain’s own project (<scope>/<machine>/…) counts too');
const trB = await sync.readBackupTrailers();
const forB = await sync.changesWaitingFor(trB.lastBackupSha.bbbb02);
const forBNames = sh(`git --git-dir="${B.gitDir}" diff --name-only ${trB.lastBackupSha.bbbb02} origin/main`).split('\n').filter(Boolean);
ok(forB === forBNames.length && forB >= 2 && forBNames.includes('d/state/proj/claude-code/sams-studio-aaaa01/current.md'), 'H2: the changes GitHub holds that B’s last backup does not (A’s two files, and whatever else A sent), counted file by file', forB + ' ' + forBNames.join(','));
ok(await sync.changesWaitingFor(trB.lastBackupSha.aaaa01) === 0, 'H2: nothing waits for A (its backup is GitHub’s newest)');
ok(await sync.changesWaitingFor('not-a-sha') === null, 'H2: an unreadable commit is null (not known), never 0');
await sync.sync();
ok((await sync.incomingStatePaths()).length === 0, 'H1: after B’s Back up now nothing waits for it to bring in');

// ── §8 ───────────────────────────────────────────────────────────────────
// R6 (fix round 2): the pending changes by domain have no prototype (a
// folder named "constructor" counts as 1), and a folder without CLAUDE.md is
// not a domain in "in N domains".
section('§8 R6 pending changes by folder');
B.use();
mkdirSync(path.join(B.domains, 'constructor', 'wiki'), { recursive: true });
writeFileSync(path.join(B.domains, 'constructor', 'CLAUDE.md'), 'schema\n');
mkdirSync(path.join(B.domains, 'attachments'), { recursive: true });
writeFileSync(path.join(B.domains, 'attachments', 'a.png'), 'png');
const pend8 = await sync.getPendingChanges({ cap: 0 });
const bd8 = (pend8 && pend8.up && pend8.up.byDomain) || {};
ok(bd8.constructor === 1, 'R6: a folder named "constructor" counts 1 (no prototype)', JSON.stringify(bd8) + ' ' + typeof bd8.constructor);
const rows8 = await sync.pendingDomainRows(bd8);
const att = rows8.find((r) => r.domain === 'attachments');
const con = rows8.find((r) => r.domain === 'constructor');
ok(att && att.isDomain === false && con && con.isDomain !== false, 'R6: a folder without CLAUDE.md is a row marked not-a-domain; a domain is not', JSON.stringify(rows8));
const SM8 = await import('../src/public/next/views/sync/model.js');
ok(/^in 1 domain and 1 other folder · /.test(SM8.domainCountsWords(rows8)), 'R6: "in 1 domain and 1 other folder" — the folder is not counted as a domain', SM8.domainCountsWords(rows8));

__setSyncInstallIdForTest(null);
rmSync(ROOT_TMP, { recursive: true, force: true });
console.log(`\ntest-computers-file: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
