/**
 * test-subprocess-env.js — OFFLINE. v3.87.0: the subprocesses a Windows
 * one-line install starts (git, npm, the browser, the restart replacement),
 * and the macOS behaviour proven UNCHANGED.
 *
 *   §1  macOS / Linux PATH is BYTE-IDENTICAL to the pre-v3.87.0 expression,
 *       transcribed here as a literal (never read back out of the file under
 *       test), on synthetic inputs AND on this machine's live process.
 *   §2  Windows PATH: ';'-joined, node folder first, no POSIX folders, the
 *       existing key's spelling kept, never a Path/PATH pair in the child env.
 *   §3  Browser open per platform, argv only; CURATOR_NO_OPEN always wins.
 *   §4  The real /api/restart handler (extracted, compiled against fakes):
 *       spawn options identical off Windows, windowsHide on Windows.
 *   §5  The updater (the REAL updateHandler through its deps seam — nothing
 *       runs): build-app.sh off Windows only, and its exec env IS the helper's.
 *   §6  The folder pickers use Windows' own dialog, never osascript (v3.87.1).
 *   §7  The two reveal routes are macOS-only.
 *
 * Isolation: CURATOR_TEST_USER_DATA_DIR, CURATOR_TEST_DOMAINS_DIR and
 * CURATOR_TEST_LOG_DIR point at fresh tempdirs before any app module loads.
 * No real exec, spawn, dialog or Finder window happens anywhere in this file.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'curator-subproc-env-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(tmp, 'user');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(tmp, 'domains');
process.env.CURATOR_TEST_LOG_DIR = path.join(tmp, 'logs');
for (const d of ['user', 'domains', 'logs']) fs.mkdirSync(path.join(tmp, d), { recursive: true });

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
}
function eq(a, b, label) {
  const same = JSON.stringify(a) === JSON.stringify(b);
  ok(same, same ? label : `${label}\n      expected ${JSON.stringify(b)}\n      actual   ${JSON.stringify(a)}`);
}
function section(t) { console.log(`\n${t}`); }

const se = await import(pathToFileURL(path.join(ROOT, 'src/brain/subprocess-env.js')).href);

// ── The pre-v3.87.0 expression, TRANSCRIBED (sync.js:107-112 and
//    config.js:258-268 at v3.86.0 built exactly this, with `path` = posix). ──
function legacyPath(execPath, envPATH) {
  return [
    path.posix.dirname(execPath), '/usr/local/bin', '/opt/homebrew/bin',
    '/usr/bin', '/bin', '/usr/sbin', '/sbin',
    envPATH || '',
  ].filter(Boolean).join(':');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1  macOS and Linux: the PATH string is byte-identical to v3.86.0');
// ═══════════════════════════════════════════════════════════════════════════
const POSIX_CASES = [
  { execPath: '/usr/local/bin/node', PATH: '/usr/bin:/bin:/usr/sbin:/sbin' },
  { execPath: '/opt/homebrew/Cellar/node/22.1.0/bin/node', PATH: '' },
  { execPath: '/Users/a b/.nvm/versions/node/v22/bin/node', PATH: undefined },
  { execPath: '/x/node', PATH: '/x:/y:C:odd' },
];
for (const platform of ['darwin', 'linux']) {
  for (const c of POSIX_CASES) {
    const env = c.PATH === undefined ? { HOME: '/h' } : { HOME: '/h', PATH: c.PATH };
    const got = se.buildSubprocessPath({ platform, env, execPath: c.execPath });
    eq(got, legacyPath(c.execPath, c.PATH), `${platform}: PATH for ${c.execPath} / ${JSON.stringify(c.PATH)}`);
    eq(se.buildSubprocessEnv({ platform, env, execPath: c.execPath }), { ...env, PATH: legacyPath(c.execPath, c.PATH) },
      `${platform}: the env is { ...env, PATH } exactly`);
  }
}
// The live process — what sync.js and config.js actually build on this Mac.
if (process.platform !== 'win32') {
  eq(se.buildSubprocessPath(), legacyPath(process.execPath, process.env.PATH),
    'LIVE: on this machine the default PATH is byte-identical to the v3.86.0 expression');
  const liveEnv = se.buildSubprocessEnv();
  eq(Object.keys(liveEnv).sort(), Object.keys({ ...process.env, PATH: '' }).sort(),
    'LIVE: the env carries exactly the inherited keys (plus PATH)');
  const syncMod = await import(pathToFileURL(path.join(ROOT, 'src/brain/sync.js')).href);
  const syncEnv = syncMod.__subprocessEnvForTest();
  eq(syncEnv.PATH, legacyPath(process.execPath, process.env.PATH),
    'LIVE: sync.js runs git with the v3.86.0 PATH on this machine');
  // 2026-11-19: plus GIT_TERMINAL_PROMPT=0, so git never waits for a password nobody can type.
  eq(syncEnv, { ...liveEnv, GIT_TERMINAL_PROMPT: '0' }, 'LIVE: ...and its whole env is the helper\'s (sync.js uses buildSubprocessEnv) plus GIT_TERMINAL_PROMPT=0');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2  Windows: delimiter, no POSIX folders, one PATH key with its own spelling');
// ═══════════════════════════════════════════════════════════════════════════
const WIN_NODE = 'C:\\Users\\Ana Žagar\\AppData\\Local\\TheCurator\\runtime\\node\\node.exe';
const WIN_NODE_DIR = 'C:\\Users\\Ana Žagar\\AppData\\Local\\TheCurator\\runtime\\node';
{
  const env = { Path: 'C:\\Windows\\system32;C:\\Windows', SystemRoot: 'C:\\Windows', Foo: 'bar' };
  const p = se.buildSubprocessPath({ platform: 'win32', env, execPath: WIN_NODE });
  eq(p, `${WIN_NODE_DIR};C:\\Windows\\system32;C:\\Windows`, 'win32: node folder first, then the inherited Path, joined with ";"');
  ok(!/\/usr|\/bin|\/sbin|homebrew/.test(p), 'win32: no POSIX folder is added');
  eq(p.split(';').length, 3, 'win32: splitting on ";" gives the three real entries (":" would have split C:\\ apart)');
  const e = se.buildSubprocessEnv({ platform: 'win32', env, execPath: WIN_NODE });
  const pathKeys = Object.keys(e).filter((k) => k.toUpperCase() === 'PATH');
  eq(pathKeys, ['Path'], 'win32: the child env has ONE path key, spelled "Path" as inherited');
  eq(e.Path, p, 'win32: and it carries the built value');
  eq([e.Foo, e.SystemRoot], ['bar', 'C:\\Windows'], 'win32: every other variable is kept');
  eq(env.Path, 'C:\\Windows\\system32;C:\\Windows', 'win32: the caller\'s env object is not mutated');
}
{
  // A plain object (not Windows' case-insensitive process.env) can hold both.
  const env = { Path: 'C:\\a', PATH: 'C:\\b', X: '1' };
  const e = se.buildSubprocessEnv({ platform: 'win32', env, execPath: WIN_NODE });
  eq(Object.keys(e).filter((k) => k.toUpperCase() === 'PATH'), ['Path'], 'win32: a Path/PATH pair collapses to the first spelling');
  eq(e.Path, `${WIN_NODE_DIR};C:\\a`, 'win32: ...whose value is the one extended');
}
{
  const e = se.buildSubprocessEnv({ platform: 'win32', env: { PATH: 'C:\\only' }, execPath: WIN_NODE });
  eq(Object.keys(e), ['PATH'], 'win32: an env spelled "PATH" keeps "PATH" (no second "Path")');
  const none = se.buildSubprocessEnv({ platform: 'win32', env: { X: '1' }, execPath: WIN_NODE });
  eq(none, { X: '1', Path: WIN_NODE_DIR }, 'win32: no PATH at all → one "Path" with the node folder');
}
eq(se.pathKeyOf({ Path: 'x' }, 'darwin'), 'PATH', 'off Windows the key is always "PATH"');

// ═══════════════════════════════════════════════════════════════════════════
section('§3  Browser open: per platform, argv only, CURATOR_NO_OPEN wins');
// ═══════════════════════════════════════════════════════════════════════════
const URL_ = 'http://localhost:3333';
eq(se.planBrowserOpen({ url: URL_, platform: 'darwin', env: {} }), { file: 'open', args: [URL_] }, 'darwin: open <url>');
eq(se.planBrowserOpen({ url: URL_, platform: 'linux', env: {} }), { file: 'xdg-open', args: [URL_] }, 'linux: xdg-open <url>');
{
  const w = se.planBrowserOpen({ url: URL_, platform: 'win32', env: { SystemRoot: 'D:\\Win' } });
  eq(w && w.file, 'D:\\Win\\System32\\rundll32.exe', 'win32: rundll32 by ABSOLUTE path under %SystemRoot% (no cmd.exe)');
  eq(w && w.args, ['url.dll,FileProtocolHandler', URL_], 'win32: the URL is one argv element');
  eq(w && w.options && w.options.windowsHide, true, 'win32: hidden');
  const fallback = se.planBrowserOpen({ url: URL_, platform: 'win32', env: {} });
  eq(fallback && fallback.file, 'C:\\Windows\\System32\\rundll32.exe', 'win32: no SystemRoot → C:\\Windows');
}
for (const platform of ['darwin', 'win32', 'linux']) {
  eq(se.planBrowserOpen({ url: URL_, platform, env: { CURATOR_NO_OPEN: '1' } }), null, `${platform}: CURATOR_NO_OPEN wins`);
  eq(se.planBrowserOpen({ url: 'http://localhost:3333&calc', platform, env: {} }), null, `${platform}: a URL that is not localhost:<digits> is not opened`);
}
eq(se.planBrowserOpen({ url: URL_, platform: 'aix', env: {} }), null, 'an unknown platform opens nothing');

// ═══════════════════════════════════════════════════════════════════════════
section('§4  Restart spawn options');
// ═══════════════════════════════════════════════════════════════════════════
// The REAL `/api/restart` handler, brace-extracted from src/server.js (the
// method test-install-mode.js §5c uses) and compiled against fakes, so the
// platform can be driven. Nothing is spawned and nothing exits.
function braceSlice(src, fromIdx) {
  let i = src.indexOf('{', fromIdx), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(fromIdx, i + 1); }
  }
  return null;
}
const serverSrc = fs.readFileSync(path.join(ROOT, 'src/server.js'), 'utf8');
const restartAt = serverSrc.indexOf("app.post('/api/restart'");
const restartBody = restartAt === -1 ? null : braceSlice(serverSrc, serverSrc.indexOf('(_req, res) => {', restartAt));
ok(!!restartBody, 'extracted the /api/restart handler from src/server.js');
// The REAL windowsRestartStdio from server.js, compiled against the real fs
// and path, with getLogsDir pointed wherever the case needs.
const stdioAt = serverSrc.indexOf('function windowsRestartStdio()');
const stdioSrc = stdioAt === -1 ? null : braceSlice(serverSrc, stdioAt);
ok(!!stdioSrc, 'extracted windowsRestartStdio from src/server.js');
function makeStdio(logsDir) {
  // eslint-disable-next-line no-new-func
  return new Function('getLogsDir', 'mkdirSync', 'openSync', 'path', `${stdioSrc}; return windowsRestartStdio;`)(
    () => logsDir, fs.mkdirSync, fs.openSync, path);
}
const restartLogs = path.join(tmp, 'restart-logs', 'TheCurator', 'logs');
const openedFds = [];
function runRestart(platform, env, logsDir = restartLogs) {
  const spawns = [];
  const realStdio = makeStdio(logsDir);
  const stdioSpy = () => { const s = realStdio(); if (Array.isArray(s)) openedFds.push(s[1]); return s; };
  // eslint-disable-next-line no-new-func
  const make = new Function(
    'hasActiveWrites', 'conflictResponse', 'logInfo', 'logWarn', 'logError',
    'spawn', 'path', 'PROJECT_ROOT', 'process', 'server', 'setTimeout', 'planRestart', 'windowsRestartStdio',
    `return function restartRoute(_req, res) ${restartBody.slice(restartBody.indexOf('{'))};`,
  );
  const fn = make(
    () => false, () => ({}), () => {}, () => {}, () => {},
    (bin, args, opts) => { spawns.push({ bin, args, opts }); return { unref() {} }; },
    { join: (...p) => p.join('/') }, '/APP',
    { execPath: '/opt/node', env, platform, exit: () => {} },
    { closeAllConnections() {}, close() {} },
    (cb) => { cb(); return 0; },
    () => ({ ok: true, style: 'respawn-node', body: { ok: true, restarting: true } }),
    stdioSpy,
  );
  fn({}, fakeRes());
  return spawns;
}
{
  const env = { PATH: '/usr/bin', A: '1' };
  // The literal src/server.js passed at v3.86.0, transcribed.
  const legacy = { cwd: '/APP', detached: true, stdio: 'ignore', env: { ...env, CURATOR_NO_OPEN: '1' } };
  for (const platform of ['darwin', 'linux']) {
    const s = runRestart(platform, env);
    eq(s.length, 1, `${platform}: one replacement spawned`);
    eq(s[0] && s[0].opts, legacy, `${platform}: spawn options identical to the v3.86.0 literal`);
    ok(s[0] && !('windowsHide' in s[0].opts), `${platform}: no windowsHide key`);
  }
  const wenv = { Path: 'C:\\rt\\node;C:\\rt\\git\\cmd;C:\\Windows', LOCALAPPDATA: 'C:\\L' };
  const w = runRestart('win32', wenv)[0];
  eq(w && [w.bin, w.args[0]], ['/opt/node', '/APP/src/server.js'], 'win32: process.execPath with the server entry');
  eq(w && [w.opts.windowsHide, w.opts.detached], [true, true], 'win32: hidden, detached');
  eq(w && w.opts.env, { ...wenv, CURATOR_NO_OPEN: '1' }, 'win32: the env (with the private runtime PATH) is kept, plus CURATOR_NO_OPEN');
  // stdio: stdin ignored, stdout + stderr the SAME descriptor, appending to server.log.
  const st = w && w.opts.stdio;
  ok(Array.isArray(st) && st[0] === 'ignore' && Number.isInteger(st[1]) && st[1] === st[2],
    'win32: stdio is [\'ignore\', fd, fd]');
  const logFile = path.join(restartLogs, 'server.log');
  ok(fs.existsSync(logFile), 'win32: the open created <logs>\\server.log (and its folder)');
  const before = 'first server output\n';
  fs.writeFileSync(logFile, before);
  if (Array.isArray(st)) fs.writeSync(st[1], 'restarted server output\n');
  eq(fs.readFileSync(logFile, 'utf8'), before + 'restarted server output\n',
    'win32: the restarted server\'s output is APPENDED to <logs>\\server.log (the start script\'s log), not truncating it');
  // An unopenable log folder (its parent is a regular file) → 'ignore', and the restart still happens.
  const blocker = path.join(tmp, 'not-a-dir');
  fs.writeFileSync(blocker, 'x');
  const wf = runRestart('win32', wenv, path.join(blocker, 'logs'));
  eq([wf.length, wf[0] && wf[0].opts.stdio], [1, 'ignore'], 'win32: if the log cannot be opened, stdio falls back to \'ignore\' and the restart still spawns');
  for (const fd of openedFds) { try { fs.closeSync(fd); } catch { /* already closed */ } }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5  The updater: build-app.sh off Windows only; exec env is the helper\'s');
// ═══════════════════════════════════════════════════════════════════════════
const configRoute = await import(pathToFileURL(path.join(ROOT, 'src/routes/config.js')).href);
function fakeRes() {
  const r = { statusCode: 200, body: null };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
}
async function runUpdate(platform) {
  const calls = [];
  const execAsync = async (cmd, opts) => {
    calls.push({ cmd, env: opts && opts.env });
    if (/rev-parse/.test(cmd)) return { stdout: 'abc1234def\n', stderr: '' };
    return { stdout: '', stderr: '' };
  };
  const res = fakeRes();
  const deps = {
    caps: { canSelfUpdateViaGit: true, canRunNpmInstall: true, updateStyle: 'git-pull' },
    execAsync, releaseRef: { channel: 'stable', branch: 'main' },
  };
  if (platform) deps.platform = platform;
  await configRoute.updateHandler({}, res, deps);
  return { calls, res };
}
const EXPECTED_COMMON = [
  'git --version', 'git fetch origin main', 'git rev-parse HEAD',
  'git reset --hard origin/main', 'git rev-parse HEAD',
  'npm install --silent --no-audit --no-fund',
];
{
  const mac = await runUpdate('darwin');
  eq(mac.calls.map((c) => c.cmd), [...EXPECTED_COMMON, 'bash scripts/build-app.sh'], 'darwin: the seven commands, build-app.sh last');
  eq(mac.res.body && mac.res.body.ok, true, 'darwin: ok');
  const win = await runUpdate('win32');
  eq(win.calls.map((c) => c.cmd), EXPECTED_COMMON, 'win32: the same six, and NO build-app.sh');
  eq([win.res.statusCode, win.res.body && win.res.body.ok, win.res.body && win.res.body.restarting], [200, true, true],
    'win32: the update still succeeds and asks for the restart');
  const dflt = await runUpdate(null);
  if (process.platform !== 'win32') {
    eq(dflt.calls.length, 7, 'no platform injected: this Mac runs build-app.sh as before');
  }
  // On a Windows host the env keeps ONE path key in Windows' own spelling ("Path"), so read it case-insensitively.
  const pathOf = (e) => { const k = e && Object.keys(e).find((x) => x.toUpperCase() === 'PATH'); return k ? e[k] : undefined; };
  ok(mac.calls.every((c) => c.env && pathOf(c.env) === se.buildSubprocessPath()),
    'every updater command runs with the PATH subprocess-env.js builds (config.js uses the helper)');
}
{
  // cmd.exe's wording when npm is not on PATH, as exec() reports it.
  const WIN_NPM = "Command failed: npm install --silent --no-audit --no-fund\r\n'npm' is not recognized as an internal or external command,\r\noperable program or batch file.\r\n";
  eq(configRoute.classifyNpmError(WIN_NPM).kind, 'path', 'classifyNpmError: the Windows "not recognized" text is the PATH kind');
  eq(configRoute.classifyNpmError('sh: npm: command not found').kind, 'path', 'classifyNpmError CONTROL: the POSIX text still is');
  eq(configRoute.classifyNpmError("'git' is not recognized as an internal or external command").kind === 'path', false,
    'classifyNpmError: a different missing program is not read as npm');
  async function runNpmFail(message) {
    const res = fakeRes();
    await configRoute.updateHandler({}, res, {
      caps: { canSelfUpdateViaGit: true, canRunNpmInstall: true, updateStyle: 'git-pull' },
      releaseRef: { channel: 'stable', branch: 'main' }, platform: 'win32',
      execAsync: async (cmd) => {
        if (cmd.startsWith('npm install')) throw new Error(message);
        return { stdout: /rev-parse/.test(cmd) ? 'abc1234\n' : '', stderr: '' };
      },
    });
    return res;
  }
  const r = await runNpmFail(WIN_NPM);
  eq([r.statusCode, r.body.ok, r.body.partial, r.body.restarting], [200, true, true, true],
    'updater win32: npm "not recognized" → the same partial success as "npm: command not found"');
  const p = await runNpmFail('/bin/sh: npm: command not found');
  eq([p.statusCode, p.body.partial], [200, true], 'updater CONTROL: the POSIX text still gives partial success');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5b  App folders on Windows: %LOCALAPPDATA%\\TheCurator, never ~\\Library');
// ═══════════════════════════════════════════════════════════════════════════
{
  const paths = await import(pathToFileURL(path.join(ROOT, 'src/brain/paths.js')).href);
  // The seams this suite set would win; clear them for the resolver arm and restore.
  const saved = { L: process.env.CURATOR_TEST_LOG_DIR, U: process.env.CURATOR_TEST_USER_DATA_DIR, F: process.env.CURATOR_TEST_LOG_FALLBACK_DIR };
  delete process.env.CURATOR_TEST_LOG_DIR; delete process.env.CURATOR_TEST_USER_DATA_DIR; delete process.env.CURATOR_TEST_LOG_FALLBACK_DIR;
  try {
    const home = 'C:\\Users\\Ana Žagar';
    const env = { LOCALAPPDATA: 'C:\\Users\\Ana Žagar\\AppData\\Local' };
    eq(paths.getAppSupportDir({ platform: 'win32', env, homedir: home }), 'C:\\Users\\Ana Žagar\\AppData\\Local\\TheCurator',
      'win32: app folder is %LOCALAPPDATA%\\TheCurator');
    eq(paths.getLogsDir({ platform: 'win32', env, homedir: home }), 'C:\\Users\\Ana Žagar\\AppData\\Local\\TheCurator\\logs',
      'win32: logs are %LOCALAPPDATA%\\TheCurator\\logs (the contract\'s folder)');
    eq(paths.getLogsDir({ platform: 'win32', env: {}, homedir: home }), 'C:\\Users\\Ana Žagar\\AppData\\Local\\TheCurator\\logs',
      'win32: LOCALAPPDATA unset → <home>\\AppData\\Local');
    eq(paths.getLogsDir({ platform: 'win32', env: { LOCALAPPDATA: 'relative\\x' }, homedir: home }),
      'C:\\Users\\Ana Žagar\\AppData\\Local\\TheCurator\\logs', 'win32: a non-absolute LOCALAPPDATA is not trusted');
    ok(!/Library/.test(paths.getLogsDir({ platform: 'win32', env, homedir: home })), 'win32: no Library folder anywhere');
    // macOS / Linux: byte-identical to the v3.86.0 expressions, transcribed.
    // The product joins a simulated darwin/linux path with the HOST's `path`, so on a
    // Windows host the real result has backslashes (a simulated path cannot be POSIX
    // there). Off Windows the expectation stays the exact POSIX literal; on Windows
    // it is the host join of the same segments.
    const posixOrHost = (lit, ...segs) => (process.platform === 'win32' ? path.join(...segs) : lit);
    if (process.platform === 'win32') console.log('  (win32 host: simulated darwin/linux folders are expected with the host path module)');
    for (const platform of ['darwin', 'linux']) {
      eq(paths.getAppSupportDir({ platform, env, homedir: '/Users/a' }),
        posixOrHost('/Users/a/Library/Application Support/The Curator', '/Users/a', 'Library', 'Application Support', 'The Curator'),
        `${platform}: app folder unchanged`);
      eq(paths.getLogsDir({ platform, env, homedir: '/Users/a' }),
        posixOrHost('/Users/a/Library/Logs/The Curator', '/Users/a', 'Library', 'Logs', 'The Curator'), `${platform}: logs unchanged`);
    }
    if (process.platform !== 'win32') {
      eq(paths.getLogsDir(), path.join(os.homedir(), 'Library', 'Logs', 'The Curator'), 'LIVE: this Mac\'s logs folder unchanged');
      eq(paths.getAppSupportDir(), path.join(os.homedir(), 'Library', 'Application Support', 'The Curator'),
        'LIVE: this Mac\'s app folder unchanged');
    }
  } finally {
    process.env.CURATOR_TEST_LOG_DIR = saved.L; process.env.CURATOR_TEST_USER_DATA_DIR = saved.U;
    if (saved.F !== undefined) process.env.CURATOR_TEST_LOG_FALLBACK_DIR = saved.F;
  }
  eq(paths.getLogsDir({ platform: 'win32', env: {}, homedir: 'C:\\h' }), path.resolve(saved.L),
    'win32: the test seam still wins over the Windows folder');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6  Folder pickers on Windows: Windows\' own dialog, never osascript (v3.87.1)');
// ═══════════════════════════════════════════════════════════════════════════
// v3.87.0 refused here with 501; v3.87.1 shows the native dialog through
// src/brain/win-folder-dialog.js. The dialog itself is FAKED (deps.pickFolderWin32);
// scripts/test-win-folder-picker.js pins its argv, timeout and decoding.
async function runPick(handler, platform, body = {}, win = { kind: 'picked', path: 'C:\\Users\\Žiga\\Znanje' }) {
  let execs = 0, set = 0, winCalls = 0;
  const res = fakeRes();
  const deps = {
    caps: { folderPickerStyle: 'osascript' },
    execAsync: async () => { execs++; return { stdout: '/Users/x/kb\n', stderr: '' }; },
    existsSync: () => true,
    hasActiveWrites: () => false,
    setDomainsDir: () => { set++; },
    pickFolderHook: null,
    pickFolderWin32: async () => { winCalls++; return win; },
    // The Windows app (2026-11-20): on win32 a picked folder also goes through
    // the typed path's Windows validation; these fakes stand in for its fs.
    validate: { appRoot: 'C:\\Program Files\\nowhere', bundle: false, statSync: () => ({ isDirectory: () => true }), readdirSync: () => [],
      realpathSync: (p) => p, realpathNative: (p) => p, writeFileSync: () => {}, unlinkSync: () => {}, env: {} },
  };
  if (platform) deps.platform = platform;
  await handler({ body }, res, deps);
  return { res, execs, set, winCalls };
}
{
  const w = await runPick(configRoute.pickFolderHandler, 'win32');
  eq([w.res.statusCode, w.res.body && w.res.body.path, w.set, w.winCalls, w.execs], [200, 'C:\\Users\\Žiga\\Znanje', 1, 1, 0],
    'pick-folder win32: the Windows dialog runs once, its folder is applied, osascript is never run');
  const u = await runPick(configRoute.pickFolderHandler, 'win32', {}, { kind: 'unavailable', message: 'no PowerShell.' });
  eq([u.res.statusCode, u.res.body.reason, u.set, u.execs], [501, 'no-dialog', 0, 0],
    'pick-folder win32, PowerShell missing: 501 no-dialog, nothing applied, no osascript');
  ok(!('cancelled' in (u.res.body || {})), 'pick-folder win32: a refusal has no `cancelled` field (the frontend reads that first)');
  ok(!/cannot open a folder picker on Windows yet/.test(JSON.stringify(u.res.body)),
    'pick-folder win32: the v3.87.0 "cannot open a folder picker on Windows yet" text is gone');
  const m = await runPick(configRoute.pickFolderHandler, 'darwin');
  eq([m.res.statusCode, m.execs, m.set, m.winCalls, m.res.body && m.res.body.path], [200, 1, 1, 0, '/Users/x/kb'],
    'pick-folder darwin CONTROL: osascript runs once and the folder is applied, as before; no Windows dialog');
  const pw = await runPick(configRoute.pickPathHandler, 'win32', { prompt: 'foundations' });
  eq([pw.res.statusCode, pw.res.body.ok, pw.res.body.path, pw.execs, pw.set], [200, true, 'C:\\Users\\Žiga\\Znanje', 0, 0],
    'pick-path win32: the Windows dialog\'s folder is returned, nothing run through osascript, nothing applied');
  const pm = await runPick(configRoute.pickPathHandler, 'darwin', { prompt: 'foundations' });
  eq([pm.res.statusCode, pm.res.body.ok, pm.execs, pm.winCalls], [200, true, 1, 0], 'pick-path darwin CONTROL: unchanged');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7  Reveal routes are macOS-only');
// ═══════════════════════════════════════════════════════════════════════════
const mcpRoute = await import(pathToFileURL(path.join(ROOT, 'src/routes/mcp.js')).href);
const diagRoute = await import(pathToFileURL(path.join(ROOT, 'src/routes/diagnostics.js')).href);
async function runReveal(handler, platform) {
  const spawned = [];
  const res = fakeRes();
  const fakeExecFile = (file, args, cb) => { spawned.push([file, ...args]); cb(null); };
  await new Promise((resolve) => {
    const orig = res.json;
    res.json = (b) => { orig(b); resolve(); return res; };
    handler({}, res, { platform, execFile: fakeExecFile });
  });
  return { res, spawned };
}
for (const [name, handler] of [['reveal-config', mcpRoute.revealConfigHandler], ['reveal-log', diagRoute.revealLogHandler]]) {
  ok(typeof handler === 'function', `${name}: handler exported`);
  for (const platform of ['win32', 'linux']) {
    const r = await runReveal(handler, platform);
    eq([r.res.statusCode, r.spawned.length, r.res.body.ok], [501, 0, false], `${name} ${platform}: 501 and nothing spawned`);
    ok(/only supported on macOS/.test(r.res.body.error || ''), `${name} ${platform}: says so in words`);
  }
  const d = await runReveal(handler, 'darwin');
  eq([d.res.statusCode, d.spawned.length, d.spawned[0] && d.spawned[0][0]], [200, 1, 'open'], `${name} darwin CONTROL: open runs once`);
}
{
  const r = await runReveal(diagRoute.revealLogHandler, 'win32');
  ok(typeof r.res.body.path === 'string' && r.res.body.error.includes(r.res.body.path),
    'reveal-log win32: the refusal names the log file so it can be opened by hand');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8  Git: the Windows app\'s bundled git first; nothing changes off Windows (2026-11-20)');
// ═══════════════════════════════════════════════════════════════════════════
{
  // Off Windows: exactly the v3.86.0 PATH, plus GIT_TERMINAL_PROMPT=0 (the
  // 2026-11-19 line in sync.js), and no extra argument, whatever the inputs.
  for (const platform of ['darwin', 'linux']) {
    for (const c of POSIX_CASES) {
      const env = c.PATH === undefined ? { HOME: '/h', GIT_ASKPASS: '/a' } : { HOME: '/h', PATH: c.PATH, GIT_ASKPASS: '/a' };
      for (const isBundle of [false, true]) {
        let asked = 0;
        const plan = se.planGit({ platform, env, execPath: c.execPath, appRoot: '/Applications/The Curator.app/Contents/Resources/app', isBundle, exists: () => { asked++; return true; } });
        eq(plan, { env: { ...env, PATH: legacyPath(c.execPath, c.PATH), GIT_TERMINAL_PROMPT: '0' }, configArgs: [], bundledExe: null, bundledPresent: false },
          `${platform} ${isBundle ? 'bundle' : 'repo'} ${c.execPath}: the env is the v3.86.0 one plus GIT_TERMINAL_PROMPT=0, no argument added`);
        eq(asked, 0, `${platform} ${isBundle ? 'bundle' : 'repo'}: no file is looked for`);
      }
    }
    eq(se.gitConfigArgs({ platform, bundled: true }), [], `${platform}: gitConfigArgs is empty`);
  }
  if (process.platform !== 'win32') {
    const syncMod = await import(pathToFileURL(path.join(ROOT, 'src/brain/sync.js')).href);
    eq(syncMod.__gitConfigArgsForTest(), [], 'LIVE: sync.js puts no argument before a git subcommand on this machine');
    const canon = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
    ok(canon(syncMod.__subprocessEnvForTest()) === canon(se.planGit({ appRoot: ROOT, isBundle: false, exists: () => true }).env),
      'LIVE: sync.js runs git with planGit()\'s env (same keys and values)');
  }

  // Windows: where the build puts MinGit, relative to APP_ROOT.
  const APP = 'C:\\Users\\Ana Žagar\\AppData\\Local\\Programs\\The Curator\\resources\\app';
  const EXE = 'C:\\Users\\Ana Žagar\\AppData\\Local\\Programs\\The Curator\\resources\\git\\cmd\\git.exe';
  const BIN = 'C:\\Users\\Ana Žagar\\AppData\\Local\\Programs\\The Curator\\resources\\git\\cmd';
  const APP_EXE = 'C:\\Users\\Ana Žagar\\AppData\\Local\\Programs\\The Curator\\The Curator.exe';
  const APP_DIR = 'C:\\Users\\Ana Žagar\\AppData\\Local\\Programs\\The Curator';
  eq(se.bundledGitLocation(APP), { root: 'C:\\Users\\Ana Žagar\\AppData\\Local\\Programs\\The Curator\\resources\\git', binDir: BIN, exe: EXE },
    'win32: the bundled git is <resources>\\git\\cmd\\git.exe, beside APP_ROOT (<resources>\\app)');
  eq(se.bundledGitLocation(APP + '\\'), se.bundledGitLocation(APP), 'win32: a trailing separator on APP_ROOT changes nothing');

  const winEnv = { Path: 'C:\\Program Files\\Git\\cmd;C:\\Windows\\system32', SystemRoot: 'C:\\Windows', Git_AskPass: 'C:\\gcm\\askpass.exe', SSH_ASKPASS: 'C:\\x.exe', gcm_interactive: 'always', GIT_TERMINAL_PROMPT: '1', Foo: 'bar' };
  const seen = [];
  const app = se.planGit({ platform: 'win32', env: winEnv, execPath: APP_EXE, appRoot: APP, isBundle: true, exists: (p) => { seen.push(p); return p === EXE; } });
  eq(seen, [EXE], 'win32 app: exactly one file is looked for, the bundled git.exe');
  eq(app.bundledPresent, true, 'win32 app: the bundled git is found');
  eq(app.env.Path, `${BIN};${APP_DIR};C:\\Program Files\\Git\\cmd;C:\\Windows\\system32`,
    'win32 app: the bundled git\'s folder is FIRST on PATH, ahead of a Git for Windows on the user\'s PATH');
  eq(Object.keys(app.env).filter((k) => k.toUpperCase() === 'PATH'), ['Path'], 'win32 app: still one path key, with its own spelling');
  eq(Object.keys(app.env).filter((k) => /ASKPASS/i.test(k)), [], 'win32 app: GIT_ASKPASS and SSH_ASKPASS are removed, whatever their spelling');
  eq([app.env.GCM_INTERACTIVE, app.env.GIT_TERMINAL_PROMPT], ['never', '0'], 'win32 app: Git Credential Manager may never show a window; git may never prompt');
  eq(Object.keys(app.env).filter((k) => /^(GCM_INTERACTIVE|GIT_TERMINAL_PROMPT)$/i.test(k)).length, 2, 'win32 app: and those are not doubled by another spelling');
  eq([app.env.Foo, app.env.SystemRoot], ['bar', 'C:\\Windows'], 'win32 app: every other variable is kept');
  eq(app.configArgs, ['-c', 'credential.helper=', '-c', 'core.askPass=', '-c', 'http.sslBackend=schannel', '-c', 'core.longpaths=true'],
    'win32 app: no credential helper, no askpass, Windows\' certificate store, paths past 260 characters (audit minor 10)');
  eq(app.bundledExe, EXE, 'win32 app: the plan names the bundled git');
  eq(winEnv.Path, 'C:\\Program Files\\Git\\cmd;C:\\Windows\\system32', 'win32: the caller\'s env is not mutated');

  const gone = se.planGit({ platform: 'win32', env: winEnv, execPath: APP_EXE, appRoot: APP, isBundle: true, exists: () => false });
  eq([gone.bundledPresent, gone.env.Path], [false, `${APP_DIR};C:\\Program Files\\Git\\cmd;C:\\Windows\\system32`],
    'win32 app, bundled git missing: falls back to the PATH (nothing invented)');
  eq(gone.configArgs, ['-c', 'credential.helper=', '-c', 'core.askPass='], 'win32 app, bundled git missing: still no helper or askpass; the user\'s own TLS setting is left alone');
  const throws = se.planGit({ platform: 'win32', env: winEnv, execPath: APP_EXE, appRoot: APP, isBundle: true, exists: () => { throw new Error('EPERM'); } });
  eq(throws.bundledPresent, false, 'win32 app: a file test that throws counts as missing');

  let asked = 0;
  const NODE = 'C:\\Users\\Ana Žagar\\AppData\\Local\\TheCurator\\runtime\\node\\node.exe';
  const web = se.planGit({ platform: 'win32', env: winEnv, execPath: NODE, appRoot: 'C:\\Users\\Ana Žagar\\the-curator', isBundle: false, exists: () => { asked++; return true; } });
  eq(asked, 0, 'win32 browser install / checkout: no bundled git is looked for');
  eq([web.bundledExe, web.bundledPresent], [null, false], 'win32 browser install: no bundled git');
  eq(web.env.Path, `${WIN_NODE_DIR};C:\\Program Files\\Git\\cmd;C:\\Windows\\system32`, 'win32 browser install: the v3.87.0 PATH (its own MinGit arrives on the inherited PATH)');
  eq(web.configArgs, ['-c', 'credential.helper=', '-c', 'core.askPass='], 'win32 browser install: no helper, no askpass window either');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9  Every other git (audit M4): the SAME git Sync runs in the Windows app; unchanged elsewhere');
// ═══════════════════════════════════════════════════════════════════════════
{
  const { execFileSync } = await import('child_process');
  // ── the helper itself, on this (non-Windows) host: byte-for-byte the old invocation ──
  const a = ['-C', '/x', 'rev-parse', 'HEAD'];
  const plain = se.gitInvocation(a);
  eq([plain.file, plain.args, plain.env], ['git', a, undefined],
    `${process.platform}: bare \`git\`, the arguments as given, and NO env (the child inherits, exactly as before)`);
  ok(plain.args !== a, '…a copy of the arguments, never the caller\'s array');
  const extra = se.gitInvocation(a, { extraEnv: { GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' } });
  eq(extra.env, { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    `${process.platform}: with extraEnv, exactly the { ...process.env, ...extra } object the setup check built itself`);
  eq(Object.keys(extra.env), Object.keys({ ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' }), '…in the same key order');

  // ── the Windows browser install / a checkout: unchanged as well ──
  se.__setGitInvocationForTest({ isBundle: false, plan: null });
  eq(se.gitInvocation(a), { file: 'git', args: a, env: undefined }, 'win32 browser install: unchanged (its MinGit is on the inherited PATH)');

  // ── the Windows app: the plan's arguments first, the plan's env + extraEnv ──
  const plan = { env: { Path: 'C:\\P\\resources\\git\\cmd;C:\\W', GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    configArgs: ['-c', 'credential.helper=', '-c', 'core.askPass=', '-c', 'http.sslBackend=schannel', '-c', 'core.longpaths=true'] };
  se.__setGitInvocationForTest({ isBundle: true, plan });
  const w = se.gitInvocation(a, { extraEnv: { GIT_OPTIONAL_LOCKS: '0' } });
  eq(w.args, [...plan.configArgs, ...a], 'win32 app: planGit\'s -c settings go BEFORE the subcommand, as in Sync');
  eq(w.env, { ...plan.env, GIT_OPTIONAL_LOCKS: '0' }, 'win32 app: the plan\'s environment (bundled git first on PATH), plus the caller\'s additions');
  eq(w.file, 'git', '…started as `git` and found on the plan\'s PATH, exactly as Sync starts it');
  se.__setGitInvocationForTest(null);

  // ── BEHAVIOUR at the call sites: a process PATH with NO git, and a plan that
  //    knows where git is. Before the fix each of these silently answered
  //    "nothing" (the audit's p3 repro for Shared Brain). ──
  let realGit = null;
  // Windows has no /bin/sh: ask `where` (the runner's git is on PATH there).
  try {
    realGit = process.platform === 'win32'
      ? execFileSync('where', ['git'], { encoding: 'utf8' }).split(/\r?\n/).map((l) => l.trim()).find(Boolean) || null
      : execFileSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  } catch { realGit = null; }
  if (!realGit) {
    ok(false, 'this machine has git (the call-site checks below need a real one)');
  } else {
    const gitBinDir = path.join(tmp, 'only-git');
    fs.mkdirSync(gitBinDir, { recursive: true });
    // POSIX: a folder holding only a symlink to git. Windows: a symlink needs a privilege
    // and git.exe finds its siblings relative to itself, so use git's own folder.
    const onlyGitDir = process.platform === 'win32' ? path.dirname(realGit) : gitBinDir;
    if (process.platform !== 'win32') fs.symlinkSync(realGit, path.join(gitBinDir, 'git'));
    const savedPath = process.env.PATH;
    const userDir = process.env.CURATOR_TEST_USER_DATA_DIR;
    const domains = process.env.CURATOR_TEST_DOMAINS_DIR;
    const gitDir = path.join(userDir, '.knowledge-git');
    fs.mkdirSync(path.join(domains, 'd', 'wiki', 'concepts'), { recursive: true });
    fs.writeFileSync(path.join(domains, 'd', 'wiki', 'concepts', 'p.md'), 'PRIOR TEXT\n');
    const G = (...args) => execFileSync(realGit, [`--git-dir=${gitDir}`, `--work-tree=${domains}`, ...args],
      { env: { ...process.env, GIT_AUTHOR_DATE: '2020-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2020-01-01T00:00:00Z' }, stdio: 'ignore' });
    execFileSync(realGit, ['init', '-q', '--bare', gitDir], { stdio: 'ignore' });
    G('-c', 'user.name=a', '-c', 'user.email=a@b', 'add', '-A');
    G('-c', 'user.name=a', '-c', 'user.email=a@b', 'commit', '-q', '-m', 'x');
    const repo = path.join(tmp, 'checkout');
    fs.mkdirSync(repo, { recursive: true });
    execFileSync(realGit, ['init', '-q', repo], { stdio: 'ignore' });

    const sb = await import(pathToFileURL(path.join(ROOT, 'src/brain/sharedbrain.js')).href);
    const sc = await import(pathToFileURL(path.join(ROOT, 'src/brain/setup-check.js')).href);
    const ih = await import(pathToFileURL(path.join(ROOT, 'src/cli/install-hooks.js')).href);
    const since = new Date('2024-01-01T00:00:00Z');
    // One path key only (a Windows process.env copy is a plain object: Path and PATH would be two keys).
    const planEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PATH'));
    planEnv[process.platform === 'win32' ? 'Path' : 'PATH'] = onlyGitDir;
    const appPlan = { env: planEnv, configArgs: ['-c', 'credential.helper=', '-c', 'core.askPass='] };
    try {
      eq(await sb.loadPriorContent(domains, 'd', 'concepts/p.md', since), 'PRIOR TEXT\n', 'CONTROL: git on the process PATH → Shared Brain reads the prior version');
      process.env.PATH = '/nonexistent-curator-test';
      se.__setGitInvocationForTest({ isBundle: false, plan: null });
      eq(await sb.loadPriorContent(domains, 'd', 'concepts/p.md', since), null,
        'CONTROL: no git on the process PATH and no app plan → nothing (the bug the Windows app had)');
      eq((await sc.gitRead(repo, ['rev-parse', '--git-dir'])).ok, false, 'CONTROL: the setup check\'s gitRead finds no git either');
      se.__setGitInvocationForTest({ isBundle: true, plan: appPlan });
      eq(await sb.loadPriorContent(domains, 'd', 'concepts/p.md', since), 'PRIOR TEXT\n',
        'Windows app shape: Shared Brain\'s prior-version read runs the PLAN\'s git (found with no git on the process PATH)');
      const gr = await sc.gitRead(repo, ['rev-parse', '--git-dir']);
      eq([gr.ok, gr.out.trim()], [true, '.git'], 'Windows app shape: the setup check\'s read-only git runs the plan\'s git');
      const ex = ih.addToGitExclude(repo, '.claude/hooks/x.json');
      eq(ex.ok, true, `Windows app shape: the CLI's info/exclude lookup runs the plan's git (${ex.reason || 'ok'})`);
    } finally {
      process.env.PATH = savedPath;
      se.__setGitInvocationForTest(null);
    }
  }
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
