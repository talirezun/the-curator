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
 *      the changes sent since another computer's last backup.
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
const base = { domainsDir: D, installId: '7b2c90', syncConfigured: true, setting: 'Mac mini', siblings: ['d4e5f6', '7b2c90', 'zz'], platform: 'darwin', osName: 'x', now };
let r = await comp.publishComputerFile(base);
const file = computerFilePath(D, '7b2c90');
const EXACT = '{\n  "v": 1,\n  "name": "Mac mini",\n  "nameSource": "user",\n  "platform": "darwin",\n  "siblings": [\n    "d4e5f6"\n  ],\n  "updatedAt": "2026-12-04T09:12:03.000Z"\n}\n';
ok(r.written === true && readFileSync(file, 'utf8') === EXACT, 'exact bytes (own id and a bad id left out of siblings)', readFileSync(file, 'utf8'));
const mtime1 = statSync(file).mtimeMs;
clock += 60000;
r = await comp.publishComputerFile(base);
ok(r.written === false && r.reason === 'current', 'second publish: no write');
ok(readFileSync(file, 'utf8') === EXACT && statSync(file).mtimeMs === mtime1, '… bytes and mtime unchanged (updatedAt kept)');
r = await comp.publishComputerFile({ ...base, siblings: ['d4e5f6', 'aaaa'] });
ok(r.written && JSON.parse(readFileSync(file, 'utf8')).updatedAt === new Date(clock).toISOString(), 'a sibling change moves updatedAt');
ok(JSON.stringify(JSON.parse(readFileSync(file, 'utf8')).siblings) === '["aaaa","d4e5f6"]', 'siblings sorted');
r = await comp.publishComputerFile({ ...base, setting: null, osName: 'Sam\u2019s Mac mini', siblings: ['d4e5f6', 'aaaa'] });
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
symlinkSync(outside, computerFilePath(D3, '7b2c90'));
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
writeFileSync(computerFilePath(D, 'a1b2c3'), '{"other":true}');
await comp.publishComputerFile({ ...base, setting: 'Renamed' });
ok(readFileSync(computerFilePath(D, 'a1b2c3'), 'utf8') === '{"other":true}', 'another id\u2019s file is never written');

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 readComputerFiles');
const R = path.join(ROOT_TMP, 'readfolder');
const RD = computersDir(R);
mkdirSync(RD, { recursive: true });
const good = (name, extra = {}) => JSON.stringify({ v: 1, name, nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: '2026-12-04T09:00:00.000Z', ...extra });
writeFileSync(path.join(RD, 'a1b2c3.json'), good('MacBook Pro', { siblings: ['d4e5f6'] }));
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
symlinkSync(path.join(RD, 'a1b2c3.json'), path.join(RD, 'acb041.json'));
const files = await comp.readComputerFiles(R);
ok(files.length === 1 && files[0].id === 'a1b2c3' && files[0].name === 'MacBook Pro' && files[0].siblings[0] === 'd4e5f6', 'only the valid file is read', JSON.stringify(files));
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

// ── §9 ───────────────────────────────────────────────────────────────────
// v4.13.0 (CONTRACT §1.6, §6-5, §6-7): the optional keys seenAt · open ·
// autoBackup. `v` stays 1; a v4.12.1 reader still accepts the file; each bad
// optional key is dropped alone; the heartbeat rides a backup that commits
// something else and is left out of "sent N".
section('§9 v4.13.0 optional keys (seenAt, open, autoBackup), v stays 1');
{
  // v4.12.1's validator, VERBATIM (src/brain/computers.js at 109df519) — the
  // reader every computer still on v4.12.x runs over this computer's file.
  const V4121 = (() => {
    const COMPUTER_FILE_VERSION = 1; const SIBLINGS_MAX = 8; const PLATFORMS = ['darwin', 'win32', 'linux'];
    const INSTALL_ID_RE = /^[0-9a-f]{4,16}$/;
    const cleanComputerName = comp.cleanComputerName;
    function computerObject({ name, nameSource, platform, siblings, installId, updatedAt }) {
      const clean = cleanComputerName(name);
      if (!clean) return null;
      if (nameSource !== 'user' && nameSource !== 'default') return null;
      if (!PLATFORMS.includes(platform)) return null;
      const sib = [...new Set((Array.isArray(siblings) ? siblings : [])
        .filter((x) => typeof x === 'string' && INSTALL_ID_RE.test(x) && x !== installId))].sort().slice(0, SIBLINGS_MAX);
      return { v: COMPUTER_FILE_VERSION, name: clean, nameSource, platform, siblings: sib, updatedAt };
    }
    return function validateComputerFile(data, id) {
      if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
      if (data.v !== COMPUTER_FILE_VERSION) return null;
      if (typeof id !== 'string' || !INSTALL_ID_RE.test(id)) return null;
      if (typeof data.updatedAt !== 'string' || !Number.isFinite(Date.parse(data.updatedAt))) return null;
      if (!Array.isArray(data.siblings) || data.siblings.length > SIBLINGS_MAX) return null;
      if (!data.siblings.every((x) => typeof x === 'string' && INSTALL_ID_RE.test(x))) return null;
      const obj = computerObject({ ...data, installId: id });
      if (!obj || obj.name !== data.name) return null;
      return { id, ...obj };
    };
  })();
  const now = Date.now();
  const full = comp.computerObject({ name: 'Mac mini', nameSource: 'default', platform: 'darwin', siblings: [], installId: 'dddd04',
    updatedAt: '2026-12-01T10:00:00.000Z', seenAt: new Date(now - 60000).toISOString(), open: ['cursor', 'antigravity'], autoBackup: true });
  ok(full.v === 1, '★ v stays 1 with the new keys');
  ok(Object.keys(full).join(',') === 'v,name,nameSource,platform,siblings,updatedAt,seenAt,open,autoBackup', 'key order: the new keys after updatedAt', Object.keys(full).join(','));
  ok(JSON.stringify(full.open) === '["antigravity","cursor"]', 'open is sorted');
  const bytes = comp.serializeComputer(full);
  ok(V4121(JSON.parse(bytes), 'dddd04') !== null, '★ a v4.12.1 reader ACCEPTS a v4.13.0 file (extra keys ignored)');
  ok(V4121({ ...JSON.parse(bytes), v: 2 }, 'dddd04') === null, 'CONTROL: the v4.12.1 reader refuses v: 2 — the reason v is never bumped');
  const back = comp.validateComputerFile(JSON.parse(bytes), 'dddd04');
  ok(back && back.seenAt === full.seenAt && JSON.stringify(back.open) === JSON.stringify(full.open) && back.autoBackup === true, 'the new reader keeps all three');
  // A bad optional key drops that key only.
  const raw = JSON.parse(bytes);
  const foreignOpen = comp.validateComputerFile({ ...raw, open: ['antigravity', '/bin/evil'] }, 'dddd04');
  ok(foreignOpen && !('open' in foreignOpen) && foreignOpen.name === 'Mac mini' && foreignOpen.seenAt, '★ a foreign bad `open` is dropped — the file and its other keys are kept', JSON.stringify(foreignOpen));
  ok(!('open' in (comp.validateComputerFile({ ...raw, open: Array(17).fill('cursor') }, 'dddd04') || {})), 'open longer than 16 → dropped');
  ok(!('open' in (comp.validateComputerFile({ ...raw, open: 'cursor' }, 'dddd04') || {})), 'open not a list → dropped');
  const ahead = comp.validateComputerFile({ ...raw, seenAt: new Date(now + 2 * 86400000).toISOString() }, 'dddd04');
  ok(ahead && !('seenAt' in ahead), '★ a seenAt more than a day ahead is dropped');
  ok('seenAt' in (comp.validateComputerFile({ ...raw, seenAt: new Date(now + 3600000).toISOString() }, 'dddd04') || {}), '…an hour ahead (clock skew) is kept');
  ok(!('seenAt' in (comp.validateComputerFile({ ...raw, seenAt: 'yesterday' }, 'dddd04') || {})), 'an unparseable seenAt → dropped');
  ok(!('autoBackup' in (comp.validateComputerFile({ ...raw, autoBackup: 'yes' }, 'dddd04') || {})), 'autoBackup not a boolean → dropped');
  ok(comp.validateComputerFile({ ...raw, v: 2 }, 'dddd04') === null, 'and this reader still refuses another v');
  ok(Buffer.byteLength(comp.serializeComputer(comp.computerObject({ name: 'x'.repeat(40), nameSource: 'user', platform: 'darwin', siblings: ['aaaa01', 'bbbb02', 'cccc03', 'eeee05', 'ffff06', 'abab07', 'cdcd08', 'efef09'], installId: 'dddd04', updatedAt: new Date(now).toISOString(), seenAt: new Date(now).toISOString(), open: (await import('../src/brain/harness-adapters.js')).listHarnesses().slice(0, 16), autoBackup: false }))) < comp.COMPUTER_FILE_MAX_BYTES, 'the widest file stays under the 4 KB read cap');

  // Through push(): one remote, computer C.
  const remote9 = path.join(ROOT_TMP, 'remote9.git');
  sh(`git init -q --bare -b main "${remote9}"`);
  const C = computer(remote9, 'c', 'cccc03');
  mkdirSync(path.join(C.domains, 'd', 'wiki'), { recursive: true });
  writeFileSync(path.join(C.domains, 'd', 'CLAUDE.md'), 'schema\n');
  writeFileSync(path.join(C.domains, 'd', 'wiki', 'index.md'), '# Index\n');
  setComputerName('Studio C');
  await setup(C.url, 't', 'push');
  await sync.push();
  const f0 = JSON.parse(readFileSync(computerFilePath(C.domains, 'cccc03'), 'utf8'));
  ok(f0.v === 1 && !('autoBackup' in f0 && f0.autoBackup === true), 'C’s file: v 1, automatic backup not on', JSON.stringify(f0));
  // A stub listing + a session line: Antigravity is OPEN here at the next push.
  const { appPath, getMcpUsageLogPath } = await import('../src/brain/paths.js');
  const bs = await import('../src/brain/mcp-bridge-status.js');
  const PS9 = path.join(ROOT_TMP, 'ps9.txt');
  const L9 = 'Sat Dec  5 09:27:00 2026';
  writeFileSync(PS9, [
    `600 1 ${L9} /Applications/Antigravity.app/Contents/MacOS/Electron`,
    `610 600 ${L9} /Applications/Antigravity.app/Contents/Resources/bin/language_server`,
    `903 610 ${L9} node ${appPath('mcp', 'server.js')}`,
  ].join('\n') + '\n');
  writeFileSync(getMcpUsageLogPath(), JSON.stringify({ ts: new Date(Date.parse(L9) + 2000).toISOString(), ev: 'session', sid: 'cafe00000903', client: 'other', pid: 903, app: 'antigravity' }) + '\n');
  process.env.CURATOR_TEST_BRIDGE_PS = PS9;
  bs.__clearOpenBridgesCache();
  const headBefore = sh(`git --git-dir="${remote9}" rev-parse main`).trim();
  writeFileSync(path.join(C.domains, 'd', 'wiki', 'page.md'), '# A page\n');
  const p1 = await sync.push();
  const f1 = JSON.parse(readFileSync(computerFilePath(C.domains, 'cccc03'), 'utf8'));
  ok(typeof f1.seenAt === 'string' && Date.now() - Date.parse(f1.seenAt) < 60000, '★ a push that sends a change records seenAt (the push time)', JSON.stringify(f1));
  ok(JSON.stringify(f1.open) === '["antigravity"]', '★ …and the harnesses open here at that moment', JSON.stringify(f1.open));
  ok(f1.updatedAt === f0.updatedAt, 'updatedAt stays (no fact changed)');
  ok(p1 && p1.pushed === true && p1.filesChanged === 1, '★ §6-7: "sent N" counts the page only, never the heartbeat rewrite', JSON.stringify(p1).slice(0, 300));
  const msg1 = sh(`git --git-dir="${remote9}" log -1 main --format=%s`).trim();
  ok(/— 1 change$/.test(msg1), '★ …and so does the commit message', msg1);
  const files1 = sh(`git --git-dir="${remote9}" diff --name-only ${headBefore} main`).split('\n').filter(Boolean);
  ok(files1.includes('.curator/computers/cccc03.json') && files1.includes('d/wiki/page.md'), 'the heartbeat RODE the same commit to GitHub', files1.join(','));
  // A push with nothing else to send never writes the heartbeat (no commit of its own).
  const head1 = sh(`git --git-dir="${remote9}" rev-parse main`).trim();
  await new Promise((r) => setTimeout(r, 1100));
  const p2 = await sync.push();
  const f2 = JSON.parse(readFileSync(computerFilePath(C.domains, 'cccc03'), 'utf8'));
  ok(f2.seenAt === f1.seenAt, '★ a push with nothing else to send leaves seenAt as it was');
  ok(sh(`git --git-dir="${remote9}" rev-parse main`).trim() === head1 && p2 && p2.pushed === false, '★ …and makes no commit (never a heartbeat of its own)', JSON.stringify(p2).slice(0, 200));
  // The automatic-backup setting is a fact: published and counted.
  config.setAutoBackup(true);
  const p3 = await sync.push();
  const f3 = JSON.parse(readFileSync(computerFilePath(C.domains, 'cccc03'), 'utf8'));
  ok(f3.autoBackup === true, '★ the automatic-backup setting is published in the file');
  ok(p3 && p3.pushed === true && p3.filesChanged === 1, 'a fact change of the file is counted like any change', JSON.stringify(p3).slice(0, 200));
  config.setAutoBackup(false);
  delete process.env.CURATOR_TEST_BRIDGE_PS;
  bs.__clearOpenBridgesCache();

  // Read back through readComputerFiles (what other computers run).
  const onC = (await comp.readComputerFiles(C.domains)).find((f) => f.id === 'cccc03');
  ok(onC && onC.autoBackup === true && Array.isArray(onC.open), 'readComputerFiles serves the new keys', JSON.stringify(onC));
  // §6-7, the other direction: another computer's heartbeat-only rewrite is
  // never counted as a change coming in (it still arrives).
  {
    const D = computer(remote9, 'd', 'dddd04');
    setComputerName('Laptop D');
    await setup(D.url, 't', 'pull');
    D.use();
    writeFileSync(path.join(D.domains, 'd', 'wiki', 'from-d.md'), '# From D\n');
    await sync.sync();
    C.use();
    await sync.sync();
    ok(existsSync(computerFilePath(C.domains, 'dddd04')), 'C has D’s file');
    D.use();
    writeFileSync(path.join(D.domains, 'd', 'wiki', 'from-d2.md'), '# From D 2\n');
    await sync.sync();
    const dFile = JSON.parse(readFileSync(computerFilePath(D.domains, 'dddd04'), 'utf8'));
    ok(typeof dFile.seenAt === 'string', '★ Back up now (its pull auto-saves first, then the push) still writes the heartbeat');
    C.use();
    const rs = await sync.getRemoteStatus({ maxAgeMs: 0 });
    ok(rs && rs.behindFiles === 1, '★ C: 1 change waiting on GitHub (D’s page), not 2 — D’s heartbeat is not a change', JSON.stringify(rs).slice(0, 300));
    const pend = await sync.getPendingChanges();
    ok(pend && pend.down && pend.down.total === 1, '★ …and the Pro list says the same total', JSON.stringify(pend && pend.down).slice(0, 300));
    const pl = await sync.pull();
    ok(pl && pl.filesChanged === 1, '★ …and the pull reports brought in 1', JSON.stringify(pl).slice(0, 200));
    ok(JSON.parse(readFileSync(computerFilePath(C.domains, 'dddd04'), 'utf8')).seenAt === dFile.seenAt, 'the heartbeat still ARRIVED (only the count leaves it out)');
    ok(comp.computerFactsEqual({ v: 1, name: 'a', seenAt: 'x', open: [] }, { v: 1, name: 'a', seenAt: 'y' }) && !comp.computerFactsEqual({ v: 1, name: 'a' }, { v: 1, name: 'b' }), 'computerFactsEqual ignores only seenAt and open');
  }
}

// ── §8 ──────────────────────────────────────────────────────────────────
section('§8 v4.19.0 (F7) a computer is named from the copy of the backup already fetched here, else it has no name');
{
  const file = (id, name) => `${JSON.stringify({ v: 1, name, nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: '2026-12-01T08:00:00.000Z' }, null, 2)}\n`;
  const world = path.join(ROOT_TMP, 'f7'); const dom = path.join(world, 'domains'); const gitDir = path.join(world, 'git'); const bare = path.join(world, 'remote.git');
  mkdirSync(path.join(dom, '.curator', 'computers'), { recursive: true }); mkdirSync(gitDir, { recursive: true });
  const g = (a) => sh(`git --git-dir='${gitDir}' --work-tree='${dom}' ${a}`, dom);
  sh(`git init -q --bare -b main '${bare}'`); g('init -q -b main'); g('config user.email a@b.invalid'); g('config user.name x'); g(`remote add origin '${bare}'`);
  writeFileSync(path.join(dom, '.curator', 'computers', 'aa11aa11.json'), file('aa11aa11', 'Reading room'));
  writeFileSync(path.join(dom, '.curator', 'computers', 'bb22bb22.json'), file('bb22bb22', 'Mac mini'));
  writeFileSync(path.join(dom, '.curator', 'computers', 'cc33cc33.json'), '{"v":1,"name":"../x"}\n');
  g('add -A'); g('commit -q -m one'); g('push -q origin main'); g('fetch -q origin');
  // Here the files are not yet merged: only this computer's own one is in the folder.
  rmSync(path.join(dom, '.curator', 'computers', 'bb22bb22.json')); rmSync(path.join(dom, '.curator', 'computers', 'cc33cc33.json'));
  const cfg = path.join(world, 'sync.json'); writeFileSync(cfg, JSON.stringify({ repoUrl: 'file://' + bare, token: '', gitDir }));
  __setDomainsDirOverride(dom); __setSyncTestOverrides({ gitDir, configFile: cfg });
  const L = await import('../src/brain/git-limit.js');
  const spawns = () => L.spawnStats().bySite.filter((x) => /readFetchedComputerFiles/.test(x.site)).reduce((n, x) => n + x.n, 0);
  const n0 = spawns();
  ok((await comp.knownComputerFiles(dom, ['aa11aa11'])).length === 1 && spawns() === n0, 'every computer named here: nothing more is read');
  const two = await comp.knownComputerFiles(dom, ['aa11aa11', 'bb22bb22', 'cc33cc33']);
  ok(two.map((f) => f.name).join() === 'Reading room,Mac mini', '★ the missing name comes from the fetched copy; a file that is not valid there gives none', two);
  await comp.knownComputerFiles(dom, ['bb22bb22']); await comp.knownComputerFiles(dom, ['dd44dd44']);
  ok(spawns() === n0 + 1, 'one local git read, kept until a ref moves', spawns() - n0);
  // The project page's own reading (routes/setup.js): it asks for the computers of the saves it shows.
  const { computerNamingFacts } = await import('../src/routes/setup.js');
  const none = await computerNamingFacts(); const some = await computerNamingFacts(['travel-box-bb22bb22', 'no-id', null]);
  ok(none.computerFiles.map((f) => f.name).join() === 'Reading room' && some.computerFiles.map((f) => f.name).join() === 'Reading room,Mac mini', '★ the project page names the computer of a save whose name file is still on GitHub', [none, some]);
  const names = comp.namedComputers([{ key: 'a', files: [], machineIds: ['old-box'], here: false }, { key: 'b', files: [], machineIds: ['x-9z'], here: false }, { key: 'c', files: [{ name: 'Mac mini', nameSource: 'user', updatedAt: '2026-12-01T08:00:00Z' }], machineIds: [], here: false }]);
  ok([...names.values()].map((x) => `${x.name}/${x.named}`).join() === 'Unnamed computer/false,Unnamed computer · 2/false,Mac mini/true', '★ no name anywhere: “Unnamed computer”, never “Another computer”, never a hostname', [...names.values()]);
  __setSyncTestOverrides({});
}

__setSyncInstallIdForTest(null);
rmSync(ROOT_TMP, { recursive: true, force: true });
console.log(`\ntest-computers-file: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
