/**
 * Path resolution — the single source of truth for WHERE user data lives.
 *
 * ── Why this module exists ───────────────────────────────────────────────────
 *
 * Today The Curator runs from a git checkout, and every piece of user data
 * (.curator-config.json, .sync-config.json, .sharedbrain-config.json,
 * .knowledge-git/, domains/) lives inside that checkout. That works because a
 * checkout is writable.
 *
 * An installed macOS `.app` bundle is NOT writable. Writing anything inside a
 * signed bundle invalidates its code signature and macOS then refuses to launch
 * it. So before The Curator can ever be packaged as an app, user data has to
 * live outside the code.
 *
 * This module draws that line ONCE:
 *
 *   APP_ROOT          — where the CODE is. Read-only in a bundle. Used for
 *                       package.json, src/server.js, mcp/server.js, src/public,
 *                       and the git checkout the auto-updater operates on.
 *   getUserDataDir()  — where USER DATA goes. Always writable.
 *
 *   repo install   (anything that is not a recognised bundle — today, everyone):
 *       getUserDataDir() === APP_ROOT      ← byte-identical to pre-existing
 *                                            behaviour. Nothing moves. Ever.
 *   bundle install (a packaged .app, positively identified):
 *       getUserDataDir() === ~/Library/Application Support/The Curator/
 *
 * ── Why detection asks "is this a BUNDLE?", never "is this a repo?" ──────────
 *
 * This is the load-bearing design decision in the module. Read before changing.
 *
 * The two mistakes are not symmetric:
 *
 *   Wrongly deciding "bundle" for a real checkout   → CATASTROPHIC. Every path
 *     moves at once (config, domains, sync, Shared Brain). The user's data is
 *     still safe in the old folder, but nothing in the app points at it, so
 *     they get the onboarding wizard, no API key and no domains. It presents as
 *     "the update deleted my second brain".
 *   Wrongly deciding "repo" for a real bundle       → loud and immediate. The
 *     first write fails on the read-only bundle with a clear error, and no data
 *     is lost or orphaned.
 *
 * So the DEFAULT must be "repo", and only a positive, unambiguous signal may
 * move data. A packaged app KNOWS it is packaged (we build it); a checkout can
 * never prove it isn't one. Hence:
 *
 *     isBundleInstall()  → explicit signal, and nothing else
 *     isRepoInstall()    → !isBundleInstall()      // unknown ⇒ data stays put
 *
 * Two earlier designs were tried and rejected, both for real reasons:
 *
 *   1. `existsSync(APP_ROOT/.git)` alone. A checkout that loses `.git` (GitHub
 *      "Download ZIP", a user deleting it to save space, a copy that dropped
 *      dotfiles, an interrupted clone) silently flips to bundle mode and
 *      relocates a LIVE install. That is the catastrophic direction.
 *   2. Adding data markers (`.curator-config.json`, `domains`) as additional
 *      repo evidence. This fixed (1) but broke the forward half: `domains/`
 *      contains a TRACKED `.gitkeep` (see .gitignore: `domains/*` +
 *      `!domains/.gitkeep`), so `git archive HEAD` — i.e. any bundle built by
 *      shipping the source tree — CONTAINS a `domains/` directory. Bundle mode
 *      became unreachable by construction, and the app would have written
 *      inside the read-only bundle. Verified, not theorised.
 *
 * Inverting the question kills both. It also removes the dependency on which
 * files happen to be tracked, and does not require a build script and a runtime
 * constant to stay in sync with each other.
 *
 * The two accepted bundle signals:
 *
 *   a) BUNDLE_MARKER_FILE — a file the PACKAGER writes into the shipped tree.
 *      Nothing else in this repo ever creates it. Explicit and unambiguous.
 *   b) macOS bundle layout — APP_ROOT contains a `<Something>.app` path
 *      component immediately followed by `Contents`. A checkout would have to
 *      be cloned inside an app bundle to trip this.
 *
 * NOTE for whoever does the packaging work: `scripts/build-app.sh` today builds
 * an AppleScript wrapper that RUNS THE CHECKOUT — the code stays in the repo, so
 * that .app is a repo install and must keep resolving to APP_ROOT. Do NOT make
 * build-app.sh write the marker as things stand; that would flip every existing
 * user into bundle mode. The marker belongs to a future build that actually
 * copies the code inside the bundle.
 *
 * WINDOWS (owner's decision D1, 2026-11-20 — read before changing). On win32
 * ONLY signal (a) counts: the marker, never a path shape. And the asymmetry
 * above does NOT hold there: a per-user NSIS install
 * (%LOCALAPPDATA%\Programs\The Curator\resources\app) is WRITABLE by its
 * user, so a real Windows bundle wrongly read as "repo" does not fail loudly —
 * its first write SUCCEEDS inside the program folder, and the next update or
 * uninstall deletes the program folder with the user's wiki, keys and sync
 * repo in it. That is why the Windows packager MUST write the marker
 * (desktop/lib/after-pack.mjs, win32 branch) and CI must assert it is in the
 * installer payload. Nothing in the repo, install.ps1 or scripts/windows/
 * ever creates it (scripts/test-paths-win32.js pins that).
 *
 * A win32 bundle keeps its user data in getBundleUserDataDir() =
 * %LOCALAPPDATA%\TheCurator\App, a SUBFOLDER of getAppSupportDir(). The root
 * %LOCALAPPDATA%\TheCurator is shared with the one-line browser install
 * (install.ps1 keeps runtime\ and logs\ there); instances\, logs\ and
 * updates\ stay at that shared root so the two installs still see each other,
 * while the app's domains\, keys and .knowledge-git never sit beside the
 * browser install's runtime. macOS and repo mode are unchanged by this.
 *
 * Taking the bundle branch is announced once on stderr — a transition that
 * relocates all user data must never be silent.
 *
 * ── Why ~/Library/Application Support and NOT ~/Documents ────────────────────
 *
 * DO NOT "helpfully" move this to ~/Documents, ~/Desktop or ~/Downloads.
 * Those three directories are TCC-protected (macOS Transparency, Consent and
 * Control): the first access triggers a system permission prompt, and the
 * prompt is attributed to the process that made the access.
 *
 * The My Curator MCP server is spawned by *Claude Desktop* as a headless stdio
 * child process. If it touched a TCC-protected directory, macOS would attribute
 * the prompt to Claude Desktop — and for a headless child with no UI session
 * the prompt may never render at all. The MCP would simply fail to read the
 * wiki, with no user-visible explanation.
 *
 * ~/Library/Application Support is not TCC-protected, is the Apple-documented
 * location for exactly this kind of data, and is already where Claude Desktop
 * keeps its own config — so the MCP child can reach it without any prompt.
 *
 * ── Test seams ───────────────────────────────────────────────────────────────
 *
 *   __setUserDataDirOverride(dir)   in-process, highest precedence
 *   CURATOR_TEST_USER_DATA_DIR      env; survives into SPAWNED CHILD PROCESSES
 *
 * Both are checked BEFORE install-form detection, mirroring how
 * CURATOR_TEST_DOMAINS_DIR already outranks config in getDomainsDir().
 *
 * The env seam matters because `CURATOR_TEST_DOMAINS_DIR` only isolates
 * `domains/` — a test that spawns a real server still reads and writes the
 * maintainer's REAL `.curator-config.json`, `.sync-config.json` (which holds
 * their GitHub PAT) and `.sharedbrain-config.json`.
 *
 * EXACTLY what CURATOR_TEST_USER_DATA_DIR isolates:
 *   - unconditionally: .curator-config.json, .sync-config.json,
 *     .sharedbrain-config.json, .knowledge-git/  (all four resolve only here)
 *   - domains/ ONLY IF nothing higher in getDomainsDir()'s chain overrides it.
 *     A `domainsPath` in the redirected config is fine (it is read from the
 *     isolated file), but a `DOMAINS_PATH` env var still wins over the default
 *     and would point a "isolated" run at a real wiki. The MCP's
 *     `--domains-path` CLI arg behaves the same way. Tests that need domains
 *     isolated too should also set CURATOR_TEST_DOMAINS_DIR, or ensure
 *     DOMAINS_PATH is unset.
 *
 * IMPORTANT for consumers: resolve these paths PER CALL. A module-level
 * `const CONFIG_FILE = getCuratorConfigFile()` snapshots the value at import
 * time, which silently defeats both seams for anything imported before the
 * override is set.
 *
 * ── Invariants ───────────────────────────────────────────────────────────────
 *
 *  1. In repo mode this module performs NO filesystem writes and creates no
 *     directories — it is a pure resolver. In BUNDLE mode it lazily mkdir's the
 *     data dir (0700), because unlike a checkout it may not exist yet. That
 *     mkdir is a genuine import-time-reachable side effect, including in the
 *     MCP child; it is best-effort and any failure is recorded (see
 *     getUserDataDirState) rather than thrown.
 *  2. Every path here is absolute.
 *  3. This module never writes to STDOUT. It is imported by the MCP child
 *     process, where stdout is reserved for JSON-RPC frames (see the MCP stdout
 *     discipline note in CLAUDE.md). The one diagnostic it emits — the bundle
 *     -mode notice — goes to console.error (stderr), once per process.
 *  4. `mcp/storage/local.js` MUST resolve through this module too. It used to
 *     re-derive the config path independently; if the two ever disagreed, the
 *     MCP server would read a different domains folder than the UI and the
 *     user's Claude Desktop would silently see a stale or empty wiki.
 *
 * ── Migration (deliberately NOT implemented here) ────────────────────────────
 *
 * The bundle branch is currently unexercised in production — there is no
 * bundle yet. It ships one full release ahead of any packaging work precisely
 * so it can be proven in the mode where nothing should change, and so this seam
 * is settled while it is still free to change.
 *
 * When a bundle does exist, a first-launch migration will be needed: a fresh
 * bundle install finds an EMPTY ~/Library/Application Support/The Curator while
 * the user's real wiki still sits in their old checkout. A bundle cannot infer
 * the old checkout's location, so the seam is `getUserDataDirState()`:
 *
 *   'ready'   — the data dir holds a config and/or a domains folder. Proceed.
 *   'empty'   — the dir exists but holds neither. THIS is the migration
 *               trigger: offer a one-time import before onboarding, rather
 *               than letting the user think their wiki is gone.
 *   'missing' — the dir does not exist and could not be created.
 *   'blocked' — the path exists but is unusable: not a directory, an
 *               unreadable directory, a broken symlink, or mkdir failed. Every
 *               later write would fail; surface this, don't proceed.
 *
 * A boolean "does it exist" is NOT sufficient for that decision, which is why
 * this returns a state rather than a flag. The import itself should copy the
 * credential files + .knowledge-git and then set `domainsPath` in config,
 * rather than moving a possibly-huge domains/ tree. Nothing here should start
 * silently copying data.
 */

import path from 'path';
import os from 'os';
import { existsSync, mkdirSync, statSync, lstatSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Root of the CODE. In a repo install this is the checkout; in a bundle it is
 * the (read-only) resources directory. Never write here.
 *
 * NOTE: this is the same `path.resolve(<module dir>, '../..')` every
 * src/brain/* module computed for itself before this module existed, so it is
 * unchanged by construction.
 */
export const APP_ROOT = path.resolve(__dirname, '../..');

/** Directory name used under ~/Library/Application Support in bundle mode. */
export const APP_SUPPORT_DIR_NAME = 'The Curator';

/**
 * Directory name used under ~/Library/Logs. Deliberately the SAME string as
 * APP_SUPPORT_DIR_NAME — one app, one name, wherever macOS convention puts it.
 */
export const APP_LOGS_DIR_NAME = APP_SUPPORT_DIR_NAME;

/**
 * Written by the PACKAGER into a shipped bundle. Nothing in this repo creates
 * it — see the "NOTE for whoever does the packaging work" in the docblock.
 * Its presence is a positive declaration: "the code around me is read-only".
 */
export const BUNDLE_MARKER_FILE = '.curator-bundle';

/**
 * The subfolder of %LOCALAPPDATA%\TheCurator that holds a WINDOWS bundle's user
 * data (owner's decision D1). Never used on macOS or in repo mode.
 */
export const WINDOWS_BUNDLE_DATA_SUBDIR = 'App';

// Test-only override. Production NEVER sets this, so it stays null and the
// real install-form detection runs untouched.
let _userDataDirOverride = null;
let _cachedUserDataDir = null;
let _mkdirErrorFor = null;      // { dir, err } — keyed by dir, never sticky
let _bundleNoticeShown = false;

// Test-only simulated host: { platform, appRoot, env, homedir, exists, mkdir }.
// Production NEVER sets this. It exists because a Windows bundle cannot be
// stood up on the Mac or Linux runner: APP_ROOT is fixed at module load and a
// win32 path cannot be created there. While it is set, every resolver below
// reads the simulated platform/root/env/home, probes the marker with `exists`,
// and NEVER touches the real filesystem for the data dir (`mkdir` defaults to
// a no-op), so a simulated C:\ path can never be created in the cwd. It does
// not reach getUserDataDirState(), which always stats the real filesystem.
let _hostOverride = null;

/**
 * Test seam — simulate another host (see _hostOverride). Pass null to clear.
 * Clears the memoised data dir and the once-per-process notice either way.
 */
export function __setHostForTest(h) {
  _hostOverride = h ? { ...h } : null;
  _cachedUserDataDir = null;
  _mkdirErrorFor = null;
  _bundleNoticeShown = false;
}

/** The platform this process resolves paths for (process.platform in production). */
export function getPlatform() {
  return (_hostOverride && _hostOverride.platform) || process.platform;
}
function hostEnv() { return (_hostOverride && _hostOverride.env) || process.env; }
/** The environment paths are resolved from (process.env in production; a simulated host's in a suite). */
export function getHostEnv() { return hostEnv(); }
function hostHomedir() { return (_hostOverride && _hostOverride.homedir) || os.homedir(); }
function hostAppRoot() { return (_hostOverride && _hostOverride.appRoot) || APP_ROOT; }
function hostExists(p) { return _hostOverride ? !!(_hostOverride.exists && _hostOverride.exists(p)) : existsSync(p); }
function hostMkdir(dir, opts) {
  if (_hostOverride) { if (_hostOverride.mkdir) _hostOverride.mkdir(dir, opts); return; }
  mkdirSync(dir, opts);
}
/**
 * The path flavour for the resolved platform. In production this IS `path`
 * (on Windows `path === path.win32`, elsewhere `path === path.posix`), so every
 * join below is byte-identical to the plain `path.join` it replaced; only a
 * simulated host gets a different flavour.
 */
function hostPath() {
  if (!_hostOverride) return path;
  return getPlatform() === 'win32' ? path.win32 : path.posix;
}

/**
 * Test seam — force the user-data dir (e.g. at a tempdir) without touching the
 * user's real files. Pass null to clear. Also clears the memoised value.
 */
export function __setUserDataDirOverride(p) {
  _userDataDirOverride = p ? path.resolve(p) : null;
  _cachedUserDataDir = null;
}

/**
 * True when `dir` sits inside a macOS application bundle — i.e. some path
 * component ends in `.app` and is immediately followed by `Contents`.
 * Deliberately strict: a stray directory merely named "foo.app" is not enough.
 */
function looksLikeMacOSBundle(dir) {
  const parts = dir.split(hostPath().sep);
  for (let i = 0; i < parts.length - 1; i++) {
    if (parts[i].toLowerCase().endsWith('.app') && parts[i + 1] === 'Contents') return true;
  }
  return false;
}

/**
 * True ONLY on a positively-identified packaged app. Everything else — including
 * any layout we don't recognise — is treated as a repo install, because that is
 * the direction whose failure mode is safe. See the docblock.
 */
export function isBundleInstall() {
  const root = hostAppRoot();
  if (hostExists(hostPath().join(root, BUNDLE_MARKER_FILE))) return true;
  // Windows: the marker is the ONLY signal (see "WINDOWS" in the docblock).
  // A path shape is never inferred there — it is used only to REFUSE: the
  // packaged app (Electron, or its exe started as Node for the MCP bridge) in
  // an NSIS-shaped folder without the marker stops here, rather than quietly
  // keeping user data inside the program folder (win32AppFilesIncomplete).
  if (getPlatform() === 'win32') {
    if (win32AppFilesIncomplete()) throw win32AppFilesIncompleteError();
    return false;
  }
  if (looksLikeMacOSBundle(root)) return true;
  return false;
}

/**
 * WINDOWS ONLY (audit M1, 2026-11-20). True when THIS process is the packaged
 * Windows app — Electron, including its exe started as Node with
 * ELECTRON_RUN_AS_NODE for the MCP bridge (`process.versions.electron` is set
 * in both) — running from `…\resources\app` WITHOUT the packager's marker.
 *
 * That is a damaged or hand-assembled install. Read as "repo" it would put the
 * wiki, the keys and the sync repo INSIDE the program folder, which the next
 * update or an uninstall deletes, and nothing would say so (the per-user
 * program folder is writable). So the shape is used here ONLY to refuse; it
 * never chooses bundle mode. A plain Node process (the browser install, any
 * checkout, any test) is never refused, whatever its path, and off Windows
 * this is always false. Test seam: __setHostForTest({ electron: true, … }).
 */
export function win32AppFilesIncomplete() {
  if (getPlatform() !== 'win32') return false;
  const electron = _hostOverride
    ? !!_hostOverride.electron
    : !!(process.versions && process.versions.electron);
  if (!electron) return false;
  const root = String(hostAppRoot() || '').replace(/\//g, '\\').replace(/\\+$/, '');
  if (!/\\resources\\app$/i.test(root)) return false;
  return !hostExists(path.win32.join(root, BUNDLE_MARKER_FILE));
}

/** The code on the refusal below (desktop/main.js shows the same words in its dialog). */
export const WIN32_APP_FILES_INCOMPLETE_CODE = 'app-files-incomplete';

/** The plain sentence for win32AppFilesIncomplete(). */
export const WIN32_APP_FILES_INCOMPLETE_MESSAGE =
  'The Curator did not start because its program files are incomplete: a file its installer always writes is ' +
  'missing. Starting anyway could put your knowledge folder inside the program folder, which an update or an uninstall ' +
  'deletes, so nothing was read or changed. Download The Curator again and run its installer; your knowledge folder and ' +
  'settings are safe, and the new copy finds them.';

function win32AppFilesIncompleteError() {
  return Object.assign(new Error(WIN32_APP_FILES_INCOMPLETE_MESSAGE), { code: WIN32_APP_FILES_INCOMPLETE_CODE });
}

/**
 * True when the app should keep its data next to the code — a checkout, and any
 * unrecognised layout. Never inferred from which files happen to be present.
 */
export function isRepoInstall() {
  return !isBundleInstall();
}

/**
 * The macOS Application Support location used in bundle mode. Exported for
 * tests and for error messages; callers should use getUserDataDir().
 */
export function getAppSupportDir({
  platform = getPlatform(),
  env = hostEnv(),
  homedir = hostHomedir(),
} = {}) {
  // v3.87.0: Windows has no ~/Library. Reachable there in REPO mode (the
  // instance registry writes <this>/instances at boot; mcp-usage reads a
  // candidate here), so it resolves to the one-line install's own per-user
  // folder, %LOCALAPPDATA%\TheCurator — beside runtime\ and logs\. Off Windows
  // this is byte-identical to every earlier version.
  if (platform === 'win32') return path.win32.join(windowsLocalAppData(env, homedir), WINDOWS_APP_DIR_NAME);
  return path.join(homedir, 'Library', 'Application Support', APP_SUPPORT_DIR_NAME);
}

/** The per-user folder name under %LOCALAPPDATA% on Windows (v3.87.0). */
export const WINDOWS_APP_DIR_NAME = 'TheCurator';

/**
 * Where a BUNDLE keeps its user data, whether or not this process is one.
 *
 *   macOS (and anything not win32) → getAppSupportDir(), unchanged
 *   win32                          → %LOCALAPPDATA%\TheCurator\App  (D1)
 *
 * Exported so a module that must recognise "the bundle's own data dir"
 * (instance-probe's isolation test, mcp-usage's second log candidate) can
 * compare against THIS rather than getAppSupportDir(), which on Windows is the
 * shared root and not the data dir.
 */
export function getBundleUserDataDir({
  platform = getPlatform(),
  env = hostEnv(),
  homedir = hostHomedir(),
} = {}) {
  const root = getAppSupportDir({ platform, env, homedir });
  if (platform === 'win32') return path.win32.join(root, WINDOWS_BUNDLE_DATA_SUBDIR);
  return root;
}

/**
 * %LOCALAPPDATA%, or <home>\AppData\Local when it is unset or not an absolute
 * path (a relative value would resolve against whatever the cwd happens to be).
 */
function windowsLocalAppData(env, homedir) {
  const v = env && env.LOCALAPPDATA;
  if (typeof v === 'string' && /^(?:[A-Za-z]:\\|\\\\)/.test(v)) return v;
  return path.win32.join(homedir, 'AppData', 'Local');
}

// Test-only override for the log directory. Separate from
// _userDataDirOverride on purpose — a suite exercising the logger needs to
// isolate ONLY where log lines land, independent of whatever domains/config
// dir a surrounding fixture already redirected, and a real run must never be
// able to write a log into the maintainer's actual ~/Library/Logs.
let _logDirOverride = null;

/** Test seam — force the log directory (e.g. a tempdir). Pass null to clear. */
export function __setLogDirOverride(p) {
  _logDirOverride = p ? path.resolve(p) : null;
}

/**
 * Absolute path to the directory the app's own log file lives in.
 *
 * Unlike getUserDataDir(), this does NOT fork on install mode. A repo
 * checkout is still a live git working tree — writing a growing log file
 * inside it would show up in every `git status`, and it's exactly the kind
 * of machine-local operational file (`.DS_Store` in v3.0.16, `.write-lock`
 * in v3.0.15) this project has already shipped inside a synced/tracked tree
 * by mistake more than once. The log is diagnostic exhaust, not user data —
 * ~/Library/Logs is the OS-conventional home for it in EITHER install mode,
 * exactly like Application Support is for user data.
 *
 * Not TCC-protected (same reasoning as getAppSupportDir() above), so an MCP
 * child spawned headlessly by Claude Desktop can also write here without
 * risking a permission prompt with nowhere to render.
 *
 *   __setLogDirOverride            → that (test seam)
 *   CURATOR_TEST_LOG_DIR           → that (test seam, crosses process boundaries)
 *   an isolated USER-DATA dir      → <that>/logs      (v3.43.0)
 *   otherwise                      → ~/Library/Logs/The Curator
 *
 * The third rung is the v3.43.0 addition and it closes a real leak. Every
 * suite that spawns a server isolates with CURATOR_TEST_USER_DATA_DIR, whose
 * documented job is "all four credential locations, and domains/ too" — but
 * the log was not on that list, so two throwaway Shared Brain instances driven
 * end to end wrote their whole run into the MAINTAINER'S OWN
 * ~/Library/Logs/The Curator/curator.log, interleaved with his real app's. A
 * test seam that isolates almost everything is worse than one that isolates
 * nothing, because nobody checks the difference. Log lines are diagnostic
 * exhaust rather than credentials, so the harm is contaminated diagnostics and
 * a rotated-away real log, not a leak — which is exactly why it went unnoticed
 * for four releases.
 *
 * Note the ordering: the two LOG-SPECIFIC seams still win, so a suite
 * exercising the logger inside a fixture that already redirected user data can
 * still point the log somewhere else. This rung only fills in what nothing
 * else asked for.
 *
 * Pure resolver — never creates the directory. The logger module owns that,
 * lazily and best-effort, at write time (see its own docblock for why: a
 * failed mkdir here must never be allowed to throw through a caller that
 * only wanted to log an error).
 */
export function getLogsDir({
  platform = getPlatform(),
  env = hostEnv(),
  homedir = hostHomedir(),
} = {}) {
  if (_logDirOverride) return _logDirOverride;
  if (process.env.CURATOR_TEST_LOG_DIR) {
    return path.resolve(process.env.CURATOR_TEST_LOG_DIR);
  }
  // Read the user-data SEAMS directly rather than calling getUserDataDir():
  // in a real install that getter returns APP_ROOT (repo) or Application
  // Support (bundle), and this function deliberately does NOT fork on install
  // mode. Only an explicitly ISOLATED user-data dir may pull the log with it.
  if (_userDataDirOverride) return path.join(_userDataDirOverride, 'logs');
  if (process.env.CURATOR_TEST_USER_DATA_DIR) {
    return path.join(path.resolve(process.env.CURATOR_TEST_USER_DATA_DIR), 'logs');
  }
  // v4.17.1 (F1): the test runner's own folder for a suite that named none —
  // only where the real OS folder would otherwise be used, so no test run ever
  // writes the person's real app log (scripts/run-tests.js sets it).
  if (process.env.CURATOR_TEST_LOG_FALLBACK_DIR) return path.resolve(process.env.CURATOR_TEST_LOG_FALLBACK_DIR);
  // v3.87.0: on Windows, %LOCALAPPDATA%\TheCurator\logs — the contract's log
  // folder, beside the one-line install's server.log. Never ~\Library there.
  if (platform === 'win32') return path.win32.join(getAppSupportDir({ platform, env, homedir }), 'logs');
  return path.join(homedir, 'Library', 'Logs', APP_LOGS_DIR_NAME);
}

// Test-only override for the MCP launcher directory. Separate from the other
// two overrides for the same reason __setLogDirOverride is separate from
// __setUserDataDirOverride: a suite exercising shim generation must isolate
// ONLY where the shim lands, and a real run must never be able to drop an
// executable into the maintainer's actual Application Support tree.
let _mcpLauncherDirOverride = null;

/** Test seam — force the MCP launcher dir (e.g. a tempdir). Pass null to clear. */
export function __setMcpLauncherDirOverride(p) {
  _mcpLauncherDirOverride = p ? path.resolve(p) : null;
}

/**
 * Absolute path to the directory holding the MCP launcher shim — the small
 * shell script Claude Desktop is pointed at in bundle mode, instead of at
 * `process.execPath` and a file inside an asar archive.
 *
 * Like getLogsDir(), this does NOT fork on install mode, and the reason is the
 * same one that has bitten this project twice. In repo mode getUserDataDir()
 * IS the checkout, so anchoring the shim on userDataPath() would drop a
 * generated executable into a live git working tree — the `.DS_Store`
 * (v3.0.16) and `.write-lock` (v3.0.15) class, both of which shipped. Worse,
 * a user whose `domainsPath` points at the user-data dir would have it land
 * inside Personal Sync's git WORK-TREE and be committed and pushed. The shim
 * is machine-local operational exhaust that names an absolute path on THIS
 * Mac; it is meaningless on any other machine and must never travel.
 *
 * ~/Library/Application Support/The Curator/bin is therefore unconditional.
 * It is not TCC-protected (same reasoning as getAppSupportDir() above), which
 * matters here more than anywhere else in this module: the file at this path
 * is EXECUTED by Claude Desktop, headless, with no UI session in which a
 * permission prompt could render.
 *
 *   __setMcpLauncherDirOverride     → that (test seam)
 *   CURATOR_TEST_MCP_LAUNCHER_DIR   → that (test seam, crosses process bounds)
 *   otherwise                       → ~/Library/Application Support/The Curator/bin
 *
 * Pure resolver — never creates the directory and never writes. Generation is
 * owned by src/brain/mcp-launcher.js, which also enforces at write time that
 * the resolved directory is not inside getDomainsDir() (a check this resolver
 * cannot make without importing config.js and creating a cycle).
 */
export function getMcpLauncherDir() {
  if (_mcpLauncherDirOverride) return _mcpLauncherDirOverride;
  if (process.env.CURATOR_TEST_MCP_LAUNCHER_DIR) {
    return path.resolve(process.env.CURATOR_TEST_MCP_LAUNCHER_DIR);
  }
  return hostPath().join(getAppSupportDir(), 'bin');
}

/**
 * Absolute path to the writable user-data directory.
 *
 *   __setUserDataDirOverride   → that (test seam)
 *   CURATOR_TEST_USER_DATA_DIR → that (test seam, crosses process boundaries)
 *   repo mode                  → APP_ROOT (unchanged from every prior version)
 *   bundle mode                → getBundleUserDataDir():
 *                                  macOS  ~/Library/Application Support/The Curator
 *                                  win32  %LOCALAPPDATA%\TheCurator\App
 *
 * The detected value is memoised — install form cannot change within a process,
 * and this is on the hot path (getDomainsDir runs on nearly every request). The
 * two seams are re-read on every call so they are never defeated by import
 * order.
 */
export function getUserDataDir() {
  if (_userDataDirOverride) return _userDataDirOverride;
  if (process.env.CURATOR_TEST_USER_DATA_DIR) {
    return path.resolve(process.env.CURATOR_TEST_USER_DATA_DIR);
  }
  if (_cachedUserDataDir) return _cachedUserDataDir;

  if (!isBundleInstall()) {
    // Repo mode: identical to the historical PROJECT_ROOT. No mkdir, no writes.
    _cachedUserDataDir = hostAppRoot();
    return _cachedUserDataDir;
  }

  const dir = getBundleUserDataDir();

  // Relocating every user-data path is never allowed to be silent. stderr only
  // — stdout belongs to the MCP's JSON-RPC framing.
  if (!_bundleNoticeShown) {
    _bundleNoticeShown = true;
    console.error(
      `[The Curator] Running as a packaged app (${hostAppRoot()}) — using ${dir} for user data. ` +
      `If you expected an existing wiki, it is still in your original install folder; ` +
      `do not re-run onboarding.`
    );
  }

  // Bundle mode only: unlike a checkout, this may not exist yet. Best-effort —
  // a failure here must not crash startup, but it IS recorded so callers can
  // distinguish "empty, offer migration" from "broken, every write will fail".
  // 0700 because this tree holds API keys and a GitHub PAT.
  try {
    hostMkdir(dir, { recursive: true, mode: 0o700 });
    _mkdirErrorFor = null;
  } catch (err) {
    _mkdirErrorFor = { dir, err };
  }
  _cachedUserDataDir = dir;
  return _cachedUserDataDir;
}

/**
 * Join segments onto the user-data dir. With a test seam's user-data dir
 * (a REAL folder on this host) the host's own `path` joins it, even while a
 * simulated host is set, so a suite simulating Windows on macOS reads and
 * writes its isolated settings file rather than a backslash-named file in the
 * cwd. Production sets no seam: there `hostPath()` is `path`, as before.
 */
export function userDataPath(...segments) {
  const seamed = !!(_userDataDirOverride || process.env.CURATOR_TEST_USER_DATA_DIR);
  return (seamed ? path : hostPath()).join(getUserDataDir(), ...segments);
}

/** Join segments onto the app (code) root. Never write to the result. */
export function appPath(...segments) {
  return hostPath().join(hostAppRoot(), ...segments);
}

/**
 * True only when the user-data dir exists AND is a real directory. A regular
 * file at that path is NOT "exists" — every subsequent write would fail
 * ENOTDIR, so reporting true there would defeat the migration check.
 */
export function userDataDirExists() {
  try { return statSync(getUserDataDir()).isDirectory(); }
  catch { return false; }
}

/**
 * Migration seam — 'ready' | 'empty' | 'missing' | 'blocked'.
 * See the Migration section of this module's docblock for what each means and
 * why a boolean is not enough.
 */
export function getUserDataDirState() {
  const dir = getUserDataDir();
  // The mkdir failure is keyed to the directory it happened for, so a transient
  // failure can never make an unrelated (or later, healthy) dir read 'blocked'.
  if (_mkdirErrorFor && _mkdirErrorFor.dir === dir) return 'blocked';

  let st;
  try {
    st = statSync(dir);
  } catch (err) {
    // ENOENT from statSync can still mean "a broken symlink lives here", which
    // is a broken install, not an absent one — lstat sees the link itself.
    if (err && err.code === 'ENOENT') {
      try { lstatSync(dir); return 'blocked'; } catch { return 'missing'; }
    }
    // EACCES / ELOOP / anything else: the path is there but unusable.
    return 'blocked';
  }
  if (!st.isDirectory()) return 'blocked';

  // "Holds a Curator install?" — a config or a domains folder.
  const hasData = existsSync(path.join(dir, '.curator-config.json'))
               || existsSync(path.join(dir, 'domains'));
  if (hasData) return 'ready';

  // A dir we cannot enumerate is unusable, not empty.
  try { readdirSync(dir); } catch { return 'blocked'; }
  return 'empty';
}

// ── Named user-data locations ────────────────────────────────────────────────
// Each of these was previously `path.join(PROJECT_ROOT, <name>)` in one or more
// modules. In repo mode they resolve to exactly the same absolute strings.
//
// Call these PER USE. Snapshotting one into a module-level const defeats both
// test seams for any module imported before the override is set.

/** `.curator-config.json` — API keys, domainsPath, activeProvider. 0600. */
export function getCuratorConfigFile() {
  return userDataPath('.curator-config.json');
}

/** `.sync-config.json` — GitHub Personal Sync credentials. 0600. */
export function getSyncConfigFile() {
  return userDataPath('.sync-config.json');
}

/** `.knowledge-git` — the bare git dir backing Personal Sync. */
export function getSyncGitDir() {
  return userDataPath('.knowledge-git');
}

/** `.sharedbrain-config.json` — Shared Brain PATs + admin/fellow tokens. 0600. */
export function getSharedBrainConfigFile() {
  return userDataPath('.sharedbrain-config.json');
}

/** Default domains folder, used only when config/env don't override it. */
export function getDefaultDomainsDir() {
  return userDataPath('domains');
}

/**
 * Batch-ingest queue directory (Track 3). Deliberately NOT inside
 * getDomainsDir() — that directory is Personal Sync's git work-tree
 * (`sync.js` passes `--work-tree=getDomainsDir()`), so a queue living there
 * would commit and push staged source files (PDFs etc., possibly mid-batch,
 * possibly large) to the user's GitHub repo. This project has shipped that
 * exact class of bug twice already (`.DS_Store` in v3.0.16, `.write-lock` in
 * v3.0.15) — machine-local operational state landing in the domains tree.
 *
 * A user CAN point `domainsPath` at the app root (or anywhere), which would
 * make getDomainsDir() and getUserDataDir() coincide — belt-and-braces
 * defenses against that pathological case live in src/brain/sync.js
 * (DOMAINS_GITIGNORE_RULES) and .gitignore, not here.
 */
export function getIngestQueueDir() {
  return userDataPath('.ingest-queue');
}

/**
 * The MCP tool-usage log (v3.60.0) — one JSONL line per MCP tool call, holding
 * only the tool name, the domain slug, the outcome and the duration. Never an
 * argument, never a result, never a path, never an error string. Written by
 * `src/brain/mcp-usage.js` from the MCP child process; read by the app for the
 * Settings → MCP bridge tool map.
 *
 * WHY IT IS NOT UNDER `domains/`, and why that is not a style preference:
 * `getDomainsDir()` is Personal Sync's git WORK-TREE. A per-machine record of
 * which tools an agent ran on THIS Mac is machine-local operational exhaust; in
 * the domains tree it would be committed and pushed to the user's GitHub repo
 * along with their wiki. That is the exact class this repo has shipped seven
 * times — `.write-lock` (v3.0.15), `.DS_Store` (v3.0.16), the ingest queue
 * (v3.3.0), the OpenRouter sidecars (v3.16.1), `.curator-install-id` (v3.17.0),
 * `.curator-machine-id` (v3.23.x), the desktop build output (v3.31.0) — each
 * time because a new runtime file appeared beside data that travels.
 *
 * It deliberately does NOT live beside the per-domain `.mcp-write-log.jsonl`
 * either: that one records WRITES to one domain and is scoped to it. This log
 * spans every domain and every READ, so it has no domain to belong to.
 *
 * Rotation writes a sibling `<this>.1` (see MAX_LOG_BYTES in mcp-usage.js), so
 * anything excluding this path must exclude that one too.
 *
 * Pure resolver — never creates the file or its directory.
 */
export function getMcpUsageLogPath() {
  return userDataPath('.mcp-usage.jsonl');
}

/**
 * The HOOK ACTIVITY LOG (v3.77.0) — one content-free line per `my-curator hook`
 * invocation: when, which harness, which event, a HASH of the harness's
 * conversation id, the payload's KEY NAMES (never a value), and what the hook
 * decided and why. It exists because a hook otherwise leaves no trace: on
 * 2026-09-26 an Antigravity Stop hook produced no reminder and nothing on the
 * machine could say whether it had fired at all.
 *
 * Beside the usage log and for the same reasons: machine-local, never under
 * `domains/` (so it never syncs), rotated to one `<this>.1` generation by
 * `src/brain/hook-log.js`, gitignored for the repo-mode case.
 *
 * Pure resolver — never creates the file or its directory.
 */
/**
 * The MCP INSTALL MANIFEST (v3.85.0) — one row per write the app made to ANOTHER
 * tool's MCP config ("My Curator in your tools"): `{at, harness, file, action,
 * shaBefore, shaAfter, backup}`, newest 200 kept. It is what lets Restore put a
 * tool's original file back, and only while that file is still exactly what
 * the app left (`shaAfter`).
 *
 * Machine-local and OUTSIDE `domains/` for the usage log's reasons: it names
 * absolute paths on THIS Mac, so it must never sync or be committed (repo mode
 * puts user data in the checkout — `.gitignore` lists it). Honours
 * CURATOR_TEST_USER_DATA_DIR through userDataPath().
 *
 * Pure resolver — never creates the file.
 */
export function getMcpInstallManifestPath() {
  return userDataPath('.mcp-installs.json');
}

export function getHookLogPath() {
  return userDataPath('.hook-activity.jsonl');
}

/**
 * The last Wiki health scan summary per domain (v3.77) — `{count, scannedAt,
 * logMark}` per slug, written by `src/brain/health-summary.js` after every
 * scan the app runs, read by GET /api/domains/stats so a domain's sidebar
 * mark survives a restart instead of reverting to "not checked yet".
 *
 * OUTSIDE `domains/` for the reason the usage log above gives: it is a
 * per-machine cache of a derived fact, and `getDomainsDir()` is Personal
 * Sync's git work-tree. Synced, it would be a merge conflict between two
 * machines' opinions of the same wiki. Rebuilt by the next scan if lost.
 *
 * Pure resolver — never creates the file.
 */
export function getHealthSummaryPath() {
  return userDataPath('.health-summary.json');
}

/**
 * v4.13.0 (N-8, CONTRACT §1.8): the needs this computer's person said "Not now"
 * to (`src/routes/needs.js`, rule `shared/needs-snooze-rule.js`).
 *
 * OUTSIDE `domains/` and NEVER synced, on purpose: a snooze is one person's
 * choice on one computer — synced, a "Not now" pressed on the laptop would hide
 * a need on the desktop. Lost, every snoozed need simply shows again.
 *
 * Pure resolver — never creates the file.
 */
export function getNeedsSnoozePath() {
  return userDataPath('needs-snooze.json');
}
/** What this person has seen of Claude & ChatGPT's saves on this computer (cloud-home.js). Never synced; lost, it shows once more. */
export function getCloudSeenPath() { return userDataPath('cloud-seen.json'); }
/** The last backup that failed: a kind, a code, a time (last-failure.js). Never synced; no text, address or token. */
export function getLastBackupFailurePath() { return userDataPath('last-backup-failed.json'); }

/**
 * v4.17.1: the team projects this computer's person settled with "Leave it as
 * it is" (`src/brain/team-choices.js`, its only writer). OUTSIDE `domains/` and
 * never synced, for the snooze's reason: a choice made on this computer. Lost,
 * Setup asks once more. Pure resolver — never creates the file.
 */
export function getTeamChoicesPath() {
  return userDataPath('setup-team-choices.json');
}

/**
 * v4.20.0 (F58): what GitHub last said about the pull requests of tasks in
 * review (`src/brain/pull-seen.js`). OUTSIDE `domains/` and never synced: it is
 * what THIS computer saw. Lost, the project page asks once more. Pure resolver.
 */
export function getPullRequestsPath() {
  return userDataPath('pull-requests-seen.json');
}

/**
 * v4.26.1: which merge pull requests this person opened on this computer
 * (`src/brain/pull-opened.js`). OUTSIDE `domains/` and never synced. Pure resolver.
 */
export function getOpenedPullsPath() {
  return userDataPath('pull-requests-opened.json');
}

/**
 * v4.20.0 (F66): what GitHub last said about each saved token (`src/brain/github-access-seen.js`):
 * what it opens, until when, whose it is. No token in it. OUTSIDE `domains/`, never synced.
 */
export function getGithubAccessSeenPath() {
  return userDataPath('github-access-seen.json');
}

/**
 * v4.26.0: the bare copies in which Setup looks what a project's own remote holds (src/brain/remote-instructions.js).
 * They name files and commits of private projects: never inside a repository's index (.gitignore), never synced.
 */
export function getRemoteCheckDir() {
  return userDataPath('remote-check');
}

/**
 * What "Find duplicate pages" remembers, one JSON file per domain, written by
 * `src/brain/duplicate-checks.js`.
 *
 * OUTSIDE `domains/` for the same reason as the health summary above: it is a
 * per-machine cache, and `getDomainsDir()` is Personal Sync's git work-tree. It
 * also keeps a scan from writing inside the wiki. Lost, it costs a re-check.
 *
 * Pure resolver — never creates the directory.
 */
export function getDuplicateChecksDir() {
  return userDataPath('.duplicate-checks');
}

/**
 * Wiki health's undo copies (owner's decision, 2026-11-07): before a Health
 * action changes a page, `src/brain/health-undo.js` saves the page's bytes here,
 * so "Recent changes" can put them back.
 *
 * OUTSIDE `domains/`, and never synced, on purpose: `getDomainsDir()` is
 * Personal Sync's git work-tree, and a copy of a page there would be a second
 * page. A copy is a fact about THIS computer's files, so undo works only on
 * the computer that made the change. Expires after 30 days.
 *
 * Pure resolver — never creates the directory.
 */
export function getHealthUndoDir() {
  return userDataPath('.health-undo');
}

/**
 * Projects' LAST-KNOWN setup readings (P7-12 / S3, Projects round 3): one
 * JSON file per project, written by `src/brain/setup-readings.js` after each
 * setup check, so a relaunch draws the last reading at once ("checking…")
 * instead of a blank page while the check runs. OUTSIDE `domains/` like the
 * caches above: it is a fact about THIS computer's set-up, never synced. Lost,
 * the page waits for the check, as it did before.
 *
 * Pure resolver — never creates the directory.
 */
export function getSetupReadingsDir() {
  return userDataPath('.setup-readings');
}

/**
 * Setup's installer (src/brain/setup-install/, the Setup release): every
 * write it makes into ANOTHER application's files, or into a repository's
 * CLAUDE.md / AGENTS.md / .curator-project, is copied here first, one folder
 * per run (`<runId>/`), and the run log lists what each run changed so Undo
 * can put it back for 30 days. OUTSIDE `domains/` and never synced: a copy is
 * a fact about THIS computer's files (and an MCP settings file can hold other
 * servers' API keys in their env blocks), so the folder is 0700 and every
 * copy 0600. Never beside a repository file: a copy there would show up in
 * `git status` and could be committed.
 *
 * All three live under ONE folder, `.setup-install/`, so a repo-mode install
 * (user data = the app checkout) needs one ignore line, not three.
 *
 * Pure resolvers — never create anything.
 */
export function getSetupInstallDir() {
  return userDataPath('.setup-install');
}
export function getSetupBackupsDir() {
  return userDataPath('.setup-install', 'backups');
}
export function getSetupRunsPath() {
  return userDataPath('.setup-install', 'runs.jsonl');
}
/** One apply in flight across processes (the app's route AND `my-curator setup`). */
export function getSetupLockPath() {
  return userDataPath('.setup-install', 'setup-install.lock');
}

/**
 * Which pages recent ingests created, one JSON file per domain, written by
 * `src/brain/recent-new-pages.js`. OUTSIDE `domains/` like the two around it: it
 * only orders this machine's duplicate scan. Lost, the scan uses its old order.
 *
 * Pure resolver — never creates the directory.
 */
export function getRecentNewPagesDir() {
  return userDataPath('.recent-new-pages');
}

/**
 * v4.18.0 (the fast lane): this computer's lane folder — its send record (per
 * repository), the lock, its own deletion records, and the READ-ONLY cache of
 * other computers' handoffs (`cache/`). OUTSIDE the knowledge folder AND
 * outside the sync git folder (whose config holds the GitHub token), so the MCP
 * server can read the cache without ever opening a credential file.
 * lane.js refuses it when its real path falls inside either.
 *
 * Pure resolver — never creates the directory.
 */
export function getStateLaneDir() {
  return userDataPath('.state-lane');
}
/** The fast lane's READ-ONLY cache of other computers' state (inside getStateLaneDir). Pure resolver. */
export function getStateCacheDir() {
  return userDataPath('.state-lane', 'cache');
}

/**
 * v4.19.0 (Team projects): what the transport keeps on this computer, written
 * only by `src/brain/sharedbrain-team.js` and read by working-state.js: the index
 * of the team's branches, the READ-ONLY copies of what others sent (`cache/`), one
 * send record per repository, and the lock. OUTSIDE `domains/`, so a copy is
 * never backed up, never indexed and never mistaken for one's own state. No token
 * is ever in it.
 *
 * Pure resolver — never creates the directory.
 */
export function getTeamDir() {
  return userDataPath('.team');
}

/**
 * v4.26.0 (Just talk): the start-list store (`src/brain/start-list.js`) —
 * proposed lists (`lists/`), runs (`runs/`), records already seen from other
 * computers (`seen.json`) and the short lock (`lock`). OUTSIDE `domains/`:
 * never sent by Backup, never indexed.
 *
 * Pure resolver — never creates the directory.
 */
export function getStartDir() {
  return userDataPath('.start');
}

/**
 * The "Compare all remaining" job's record, one JSON file per domain, written by
 * `src/brain/duplicate-job.js`. OUTSIDE `domains/` like the answers above: it is
 * this machine's run of a paid job, and a wiki scan must not write inside the wiki.
 *
 * Pure resolver — never creates the directory.
 */
export function getDuplicateJobsDir() {
  return userDataPath('.duplicate-jobs');
}

/**
 * The map beside Ask (Constellation, 2026-12-05): one layout file per domain,
 * `<this>/<domain>.json`, written by `src/brain/constellation-cache.js` from the
 * background job (constellation-jobs.js). OUTSIDE `domains/` like the caches
 * above: positions are a derived fact THIS computer worked out, and
 * `getDomainsDir()` is Personal Sync's work-tree. Never synced; a fixed seed
 * makes two computers draw the same picture from the same pages. Lost, the map
 * says "Arranging your map…" until the job runs again. Dot-named and in the
 * app's .gitignore like its siblings, because in REPO mode it lands beside
 * tracked source and it names the owner's pages.
 *
 * Pure resolver — never creates the directory.
 */
export function getConstellationDir() {
  return userDataPath('.constellation');
}

/**
 * The Curator's trash (v3.73.0) — where a deleted DOMAIN or a deleted PROJECT
 * goes instead of being `rm -rf`'d. Two subfolders, created on first use:
 *
 *   <this>/domains/<slug>--<UTC stamp>/              a whole domain folder
 *   <this>/projects/<domain>--<project>--<UTC stamp>/ one project's state folder
 *
 * WHY IT EXISTS: on 2026-09-25 one click through the Delete-domain confirm
 * removed the maintainer's largest domain — hundreds of wiki pages, several
 * projects' working state, every conversation and every raw source. A GitHub
 * Sync backup brought back what Sync carries; `raw/` is gitignored and was
 * gone. A delete now MOVES the folder here, and the success message says where.
 *
 * WHY IT IS NOT UNDER THE DOMAINS FOLDER — the same reason as the ingest queue
 * and the usage log above: `getDomainsDir()` is Personal Sync's git
 * WORK-TREE, and `listDomains()` reads it. A trash inside it would be pushed to
 * GitHub on the next Sync (the whole deleted domain, raw sources aside), and a
 * folder in it could be mistaken for a live domain. `.curator-trash/` is also
 * in DOMAINS_GITIGNORE_RULES and the app's .gitignore, for the pathological
 * install whose domainsPath IS the user-data dir.
 *
 * (v3.75.0 added `scopes/<domain>--<project>--<scope>--<UTC stamp>/`, one
 * handoff; v3.76.0 an `<entry>.origin.json` beside each new entry.)
 *
 * Nothing empties it automatically. Settings › Trash (v3.76.0, trash-items.js)
 * lists it, restores an entry, or deletes ONE entry forever on a typed
 * confirmation; emptying all of it is the user's call, in Finder.
 *
 * Pure resolver — never creates the directory.
 */
export function getTrashDir() {
  return userDataPath('.curator-trash');
}

/**
 * Files that must be owner-only (0600), as {rel, abs} pairs.
 *
 * Single source of truth for BOTH the startup chmod sweep in server.js and the
 * System Check credential-permission check in diagnostics.js — those two lists
 * previously had to be kept in sync by hand.
 *
 * `.env` is a developer-only fallback that lives with the SOURCE (dotenv reads
 * it relative to cwd, which for a repo install is APP_ROOT), so it is anchored
 * to APP_ROOT rather than the data dir. In repo mode the two are the same path,
 * so this list is byte-identical to the pre-existing one.
 */
// ── v4.21.0: Phone & web (src/brain/cloud-config.js) ────────────────────────

/**
 * The admin secret of this person's Cloudflare server (Phone & web): the one
 * credential the app keeps for it. 0600, atomic, in the startup sweep
 * (getCredentialFiles). OUTSIDE `domains/`, never synced: pairing codes are
 * issued only by the computer that holds it. Pure resolver.
 */
export function getCloudAdminSecretPath() {
  return userDataPath('.cloud-admin.json');
}

/**
 * v4.24.0: the Cloudflare token of that server, when the person lets this
 * computer keep it (an update is then one press). 0600, atomic, in the startup
 * sweep. OUTSIDE `domains/`, never synced. Pure resolver.
 */
export function getCloudTokenPath() {
  return userDataPath('.cloud-token.json');
}

/**
 * What this computer last published to the `curator-cloud` branch (the time of
 * the backup the index was built from). No secret. OUTSIDE `domains/`, this
 * computer only. Pure resolver.
 */
export function getCloudPublishedPath() {
  return userDataPath('cloud-published.json');
}

/**
 * v4.21.0 (AUDIT421 I2): what a Remove of Phone & web left to do on this
 * computer (the index branch on GitHub). No secret, this computer only. Pure resolver.
 */
export function getCloudRemoveLeftPath() {
  return userDataPath('cloud-remove-left.json');
}

/**
 * `<domains>/.curator/cloud`, the Phone & web settings: one small non-secret
 * file per computer (`<install-id>.json`), synced with Backup, newest wins
 * (one writer per FILE). Null without a domains folder.
 */
export function cloudSettingsDir(domainsDir) {
  if (typeof domainsDir !== 'string' || !domainsDir) return null;
  return path.join(domainsDir, '.curator', 'cloud');
}

// ── The cloud records (v4.25.0): saves made through the person's own server ────
//
// One place for the names, used by several files that never call each other. A brain's part of a name is its id
// (8 hex) or the domain's name; `b-` stands before it, so no file is ever called like a Windows device (con.…).
const CLOUD_BRAIN_KEY_RE = /^[a-z0-9][a-z0-9_-]{0,199}$/i;

/** What this computer took from the server and GitHub does not hold yet: whole texts. 0600, OUTSIDE `domains/`, never synced. */
export function getCloudUnsentDir() {
  return userDataPath('cloud-unsent');
}

/** `<domains>/.curator/cloud-saves`, synced with Backup: which saves became what. Null without a domains folder. */
export function cloudSavesDir(domainsDir) {
  if (typeof domainsDir !== 'string' || !domainsDir) return null;
  return path.join(domainsDir, '.curator', 'cloud-saves');
}

/** This computer's own ledger, `<install-id>.jsonl` (one writer per FILE), or null when the id is not an install id. */
export function cloudLedgerPath(domainsDir, installId) {
  const dir = cloudSavesDir(domainsDir);
  if (!dir || typeof installId !== 'string' || !COMPUTER_ID_RE.test(installId)) return null;
  return path.join(dir, installId + '.jsonl');
}

/**
 * The lines the app left out of one brain on one computer: `kept/b-<brain>.<install-id>.jsonl`, or null.
 * The gate (cloud/worker/gate.js) calls a brain from home `home:<name>`: without taking that off there is no file, and
 * the left-out lines stand nowhere. Exactly one, from the front, and the check comes AFTER it: the rest becomes part
 * of a path, and `home:../x` or `home:home:a` must fail as they would without it.
 */
export function cloudKeptPath(domainsDir, brain, installId) {
  const dir = cloudSavesDir(domainsDir);
  if (!dir || typeof brain !== 'string') return null;
  const key = brain.startsWith('home:') ? brain.slice('home:'.length) : brain;
  if (!CLOUD_BRAIN_KEY_RE.test(key)) return null;
  if (typeof installId !== 'string' || !COMPUTER_ID_RE.test(installId)) return null;
  return path.join(dir, 'kept', `b-${key}.${installId}.jsonl`);
}

export function getCredentialFiles() {
  return [
    { rel: '.curator-config.json',     abs: getCuratorConfigFile() },
    { rel: '.sync-config.json',        abs: getSyncConfigFile() },
    { rel: '.sharedbrain-config.json', abs: getSharedBrainConfigFile() },
    { rel: '.env',                     abs: appPath('.env') },
    { rel: '.knowledge-git/config',    abs: hostPath().join(getSyncGitDir(), 'config') },
    // v4.21.0 (Phone & web): the admin secret of this person's Cloudflare server.
    { rel: '.cloud-admin.json',        abs: getCloudAdminSecretPath() },
    // v4.24.0: the Cloudflare token it keeps for the updates of that server.
    { rel: '.cloud-token.json',        abs: getCloudTokenPath() },
    // The kept copies of a damaged settings file (v4.1.2, candidate audit N5):
    // `<file>.unreadable-<sha:12>` (config.js / sharedbrain-config.js
    // keepDamagedCopy) is a BYTE copy, so it holds the same keys and tokens.
    // Only copies that exist are listed, after the fixed entries, so the list
    // is unchanged on an install that has none.
    ...keptDamagedCopies(getCuratorConfigFile()),
    ...keptDamagedCopies(getSharedBrainConfigFile()),
  ];
}

/** `<file>.unreadable-*` beside `abs`, as {rel, abs}. Never throws; writes nothing. */
function keptDamagedCopies(abs) {
  const P = hostPath();
  const dir = P.dirname(abs);
  const prefix = `${P.basename(abs)}.unreadable-`;
  let names;
  try { names = readdirSync(dir); } catch { return []; }
  return names.filter((n) => n.startsWith(prefix) && n.length > prefix.length).sort()
    .map((n) => ({ rel: n, abs: P.join(dir, n) }));
}

// ── v4.12.0 (C-1): the computer files ───────────────────────────────────────
// `<domains>/.curator/computers/<install-id>.json` — one small app-owned file
// per install, synced with Back up now. A dot folder: never a domain
// (listDomains, createDomain, sync-deletions.isDomainTop all skip it).
const COMPUTER_ID_RE = /^[0-9a-f]{4,16}$/;   // = working-state INSTALL_ID_RE

/** `<domains>/.curator/computers`, or null without a domains folder. */
export function computersDir(domainsDir) {
  if (typeof domainsDir !== 'string' || !domainsDir) return null;
  return path.join(domainsDir, '.curator', 'computers');
}

/** The file for one install id, or null when the id is not an install id. */
export function computerFilePath(domainsDir, installId) {
  const dir = computersDir(domainsDir);
  if (!dir || typeof installId !== 'string' || !COMPUTER_ID_RE.test(installId)) return null;
  return path.join(dir, installId + '.json');
}
