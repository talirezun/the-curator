import { execFile, execFileSync, spawn } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import { mkdir, mkdtemp, readFile, readdir, unlink, rm, chmod, rename, copyFile, lstat, readlink, symlink } from 'fs/promises';
import { existsSync, createReadStream, readFileSync, readdirSync as readdirSyncFs, realpathSync, lstatSync, statSync, rmSync, watch as fsWatch, constants as fsConstants } from 'fs';
import { tmpdir, homedir } from 'os';
import { getDomainsDir } from './config.js';
import { writeFileAtomic } from './atomic-write.js';
import { recordKind, mergeRecordFile, mergeProjectSince, mergeHandoffFile, WRITE_LOG, joinWrites, holdsWrites } from './sync-records.js';
import { dayFileOf, splitDay } from './handoff-format.js';
import { rewriteDay, holdDays, releaseDays } from './handoff-files.js';
import { clearStaleLock, isFileLocked } from './write-registry.js';
import { runSyncJob, SyncBusyError, getSyncJob, noteStep } from './sync-job.js';
import { APP_ROOT, getStartDir, getSyncGitDir, getSyncConfigFile, isBundleInstall } from './paths.js';
import { noteBackupLeft, undoneStaysOff, unfinishedStartPaths, unfinishedStarts } from './start-runs.js';
import { lastFailure } from './last-failure.js';
import { planGit } from './subprocess-env.js';
import { runLimited, subcommandOf, callSite, memo, noteWrite, noteFolderChange } from './git-limit.js';
import { scrubSecrets } from './logger.js';
import { scrubPaths } from './scrub-paths.js';
import { clearLaneCache } from './lane-read.js';
import { createHash } from 'crypto';
import { toUserError } from './user-errors.js';
import { WORKERS_FILENAME, validateWorkersFile, parseIsoMs } from './workers.js';
import { installId as thisInstallId, INSTALL_ID_RE, machineId } from './working-state.js';
import { publishComputerFile, computerFactsEqual } from './computers.js';
import { getComputerName } from './config.js';
import { tokenWrites } from './github-write-check.js';
import { parseGitHubRemote } from './github-read-client.js';
import {
  summarizeDeletions, confirmedTokens, deletionGuardMessage, deletionHeadline, deletionWhat, deletionDomains, DELETION_CODES, isDeletionCode, isSourceTextPath, isSourceText, maybeReplaced,
} from './sync-deletions.js';
import {
  CREDENTIAL_GITIGNORE_RULES, isCredentialPath, scanWorkTree, anchoredIgnoreLine,
  writeExcludeBlock, classifyLeftOut, isPluginSettingsPath, pluginSettingsHoldSecret,
  KEPT_HERE_MARK, MACHINE_LOCAL_EXCLUDES, isKeptHere, isMachineLocal,
} from './sync-safety.js';

// v3.1.0+: the git dir and the stored PAT are USER DATA — they resolve through
// paths.js so they can live outside a read-only .app bundle. In a repo install
// getUserDataDir() === APP_ROOT, so both are byte-identical to the previous
// `path.join(ROOT, …)`. ROOT stays the CODE root: it is only used as an exec
// cwd (a directory guaranteed to exist), never written to.
//
// Resolved PER CALL below (currentGitDir/currentConfigFile) rather than
// snapshotted into consts — a module-load snapshot would defeat paths.js's test
// seams for anything imported before they're set, and this file's config holds
// the user's GitHub PAT.
const ROOT       = APP_ROOT;

const execFileAsync = promisify(execFile);

// Test-only overrides — same pattern as config.js's __setDomainsDirOverride.
// Production code NEVER calls this; both stay null, so currentGitDir() /
// currentConfigFile() resolve to the real project's .knowledge-git and
// .sync-config.json exactly as before. Without this seam there is NO way to
// exercise git()/setup()/push()/pull() etc. in a test without operating on
// the user's REAL sync repo and REAL stored PAT — GIT_DIR/CONFIG_FILE are
// computed once from this file's own location, not from anything injectable
// via env or config. Battle tests point these at a disposable tempdir repo.
let _gitDirOverride = null;
let _configFileOverride = null;

/** Test seam — see the note above. Pass {} (or omit) to clear. */
export function __setSyncTestOverrides({ gitDir, configFile } = {}) {
  _gitDirOverride = gitDir || null;
  _configFileOverride = configFile || null;
}
function currentConfigFile() { return _configFileOverride || getSyncConfigFile(); }

/**
 * The git dir THIS install's Personal Sync operates through.
 *
 *   test override           → that
 *   .sync-config.json gitDir → that   ← v3.32.0: ADOPTION (see setup())
 *   otherwise                → getSyncGitDir()   (unchanged for every
 *                              install that has never adopted)
 *
 * WHY A STORED PATH RATHER THAN A RECOMPUTED HEURISTIC. Adoption is decided
 * ONCE, at connect time, by detectForeignSyncRepo() — a filesystem probe. If
 * this resolver re-ran that probe on every call, the answer would change
 * under the app whenever the user moved their domains folder, and this
 * project has already shipped exactly that shape once (v3.25.0's
 * getUserDataDir() caching a failed mkdir, and the machine-id resolver that
 * returned two folder names in one session). A value written to
 * .sync-config.json is a FACT about this install, not a re-derivation.
 *
 * NOT MEMOISED, deliberately. It reads a <300-byte 0600 JSON file; every
 * caller of it is about to spawn a `git` subprocess costing ~1000x more. A
 * cache here would reintroduce the time-dependence the paragraph above
 * exists to avoid — most concretely, disconnect() writes this field away and
 * the very next isConfigured() must see that.
 *
 * FAILS BACK, NEVER FAILS OVER. A gitDir that is absent, relative, or no
 * longer a git dir on disk (the other install was deleted) resolves to the
 * default rather than throwing. The worst case is that this install starts
 * a fresh repo of its own — which is exactly the pre-v3.32.0 behaviour, and
 * is recoverable; refusing to sync at all is not.
 */
function configuredGitDir() {
  const f = currentConfigFile();
  if (!existsSync(f)) return null;
  let cfg;
  try { cfg = JSON.parse(readFileSync(f, 'utf8')); } catch { return null; }
  const d = cfg && cfg.gitDir;
  if (typeof d !== 'string' || !d || !path.isAbsolute(d)) return null;
  return looksLikeGitDir(d) ? d : null;
}

/**
 * Where this install would put a sync repo if it had not adopted one. The
 * test seam overrides THIS, not currentGitDir(), so adoption can be
 * exercised end to end: a suite points the install default at a tempdir and
 * the adopted path still wins, exactly as it does in production.
 */
function installDefaultGitDir() { return _gitDirOverride || getSyncGitDir(); }

function currentGitDir() { return configuredGitDir() || installDefaultGitDir(); }

/**
 * Is `dir` a git directory? Checked by SHAPE on disk rather than by spawning
 * `git rev-parse`, because configuredGitDir() above is synchronous and on
 * every git() call. Both entries are created by `git init` and neither is
 * created by anything else we write.
 */
function looksLikeGitDir(dir) {
  try {
    return existsSync(path.join(dir, 'HEAD')) && existsSync(path.join(dir, 'objects'));
  } catch { return false; }
}

// AppleScript's `do shell script` launches us with a minimal PATH. Prepend the
// usual locations for git/node/npm so subprocesses resolve them reliably.
// Built per platform by src/brain/subprocess-env.js (v3.87.0): byte-identical
// off Windows; on Windows ';'-joined, no POSIX folders, one `Path` key.
//
// GIT_TERMINAL_PROMPT=0 (2026-11-19). A token GitHub no longer accepts makes
// git fall back to asking for a password. The server has no terminal, so git
// either fails with "could not read Password for 'https://<token>@github.com':
// Device not configured" or, where a terminal IS attached (`npm start` from a
// shell), sits waiting for an answer nobody can see until the call times out.
// With the variable set, git never asks: it fails at once with "… terminal
// prompts disabled" (measured with git 2.48.1, against a local server answering
// 401 and against github.com with an obviously fake token). friendlyError()
// maps both texts. Only git started from this module gets it.
//
// THE WINDOWS APP'S OWN GIT (2026-11-20). planGit() (subprocess-env.js) puts
// the bundled MinGit (`<resources>\git\cmd`) first on PATH on a Windows
// bundle, and adds the `-c` settings that keep any credential helper or
// askpass window from appearing (GIT_CONFIG_ARGS, placed before every git
// subcommand below). Off Windows GIT_ENV is exactly the expression it replaced,
// `{ ...buildSubprocessEnv(), GIT_TERMINAL_PROMPT: '0' }`, and GIT_CONFIG_ARGS
// is empty, so every git command line is byte-identical.
const LIVE_GIT_PLAN = planGit({ appRoot: APP_ROOT, isBundle: isBundleInstall(), exists: existsSync });
let GIT_ENV = LIVE_GIT_PLAN.env;
let GIT_CONFIG_ARGS = LIVE_GIT_PLAN.configArgs;

/** TEST-ONLY: the env every git() call here runs with (scripts/test-subprocess-env.js §1). */
export function __subprocessEnvForTest() { return GIT_ENV; }
/** TEST-ONLY: the arguments placed before every git subcommand here (empty off Windows). */
export function __gitConfigArgsForTest() { return GIT_CONFIG_ARGS.slice(); }
/**
 * TEST-ONLY: run git with another plan ({ env, configArgs }), e.g. the Windows
 * one, so a suite can prove both git() and gitArgv() carry it. null restores
 * the live plan.
 */
export function __setGitPlanForTest(plan) {
  const p = plan || LIVE_GIT_PLAN;
  GIT_ENV = p.env;
  GIT_CONFIG_ARGS = p.configArgs.slice();
}

// ── Internal helpers ──────────────────────────────────────────────────────────

// ── The single fetch chokepoint ───────────────────────────────────────────────
//
// EVERY `git fetch` this module issues goes through gitFetch(), and the
// source guard in test-sync-hygiene.js asserts there is exactly ONE raw
// fetch invocation in this file — the one inside gitFetch's own body. That
// is deliberately a CLASS invariant rather than a per-call-site one: this
// project's named recurring defect is a guard applied to the instance in
// front of its author while a sibling doing identical work stays
// unprotected (v3.6.0 shipped four of those in one release). A future
// fourth fetch site written as a bare invocation of the git() helper goes
// RED instead of silently re-arming what follows.
//
// WHY A GATE AT ALL — reproduced against real git, 11 of 12 runs:
// getRemoteStatus()'s background fetch and pull()'s reporting fetch both
// write `refs/remotes/origin/main`. Two concurrent fetches are a
// compare-and-swap race on that ref, and the LOSER dies with
//
//   error: cannot lock ref 'refs/remotes/origin/main': is at <a> but
//   expected <b>  ! <b>..<a>  main -> origin/main (unable to update local ref)
//
// Before this gate, that landed on the USER'S PULL (see pull()) and the
// sync silently did not happen. Serialising in-process removes the
// collision at its source rather than teaching each caller to survive it.
//
// NOT A REPLACEMENT for pull()'s own tolerance of a failed reporting fetch.
// This gate is per-PROCESS, and the MCP server Claude Desktop spawns is a
// separate process against the same git dir, as is a second app instance.
// Two layers, and pull()'s comment says which one it is not allowed to
// lean on.
let _fetchGate = Promise.resolve();

// Real `git fetch` subprocesses issued by this module. The invariant these
// fixes exist to hold is "how many actually ran", so it is asserted where
// it means it — on the call itself — rather than inferred from a timestamp
// or a duration. Same instrument, and the same reasoning, as v3.3.0's
// independent in-flight counter around the one ingestFileImpl call.
let _fetchCount = 0;

function gitFetch(args, opts) {
  // ONE raw fetch invocation in this whole file — see the class invariant
  // above. Both arms of the .then() below share it, so a rejected
  // predecessor does not become a second literal call site the guard would
  // have to learn about.
  const runOne = () => { _fetchCount++; return git(['fetch', ...args], opts); };
  // TWO LAYERS, and NEITHER IS INDIVIDUALLY LOAD-BEARING — stated that way
  // because it was measured, not assumed. The gate must survive a
  // rejection: one failed fetch must not wedge every later one for the
  // process lifetime (a permanently dead badge and a permanently
  // mis-counted pull). Both the rejection arm of the .then() below and the
  // SETTLED chain after it achieve that independently, so mutating either
  // one alone leaves the suite fully green; removing BOTH turns it red in
  // 14 places. Recorded here rather than presented as one guard doing the
  // work, which is what the v3.4.0 pairing rule exists to prevent.
  const run = _fetchGate.then(runOne, runOne);
  _fetchGate = run.then(() => {}, () => {});
  return run;
}

function sanitize(str) {
  return String(str)
    .replace(/https?:\/\/[^:@\s]+:[^@\s]*@/g, 'https://***@')
    .replace(/https?:\/\/[^@\s]+@/g,           'https://***@');
}

async function git(args, opts = {}) {
  // opts.gitDir — operate on a git dir OTHER than this install's own. Used by
  // two callers and only two: setup(), which must run against the dir it is
  // about to adopt BEFORE that choice is written to config, and
  // preflightSetup(), which runs entirely inside a throwaway tempdir repo.
  // Defaulting to currentGitDir() keeps every existing call site byte-
  // identical in behaviour.
  //
  // opts.env — extra environment for ONE call. Only GIT_INDEX_FILE uses it,
  // so that assessPullOverwrite() can load a tree into a SCRATCH index and
  // never touch the real one.
  //
  // ARGV ONLY, NO SHELL (v4.1.2, audit S2/S3/W6). `args` is an ARRAY handed to
  // execFile, so nothing in it is ever read by /bin/sh or cmd.exe. Until v4.1.2
  // this built one shell string with the git dir, the knowledge folder and the
  // remote URL inside double quotes, so a folder named `Cash$flow notes` made
  // git operate on `Cash notes`, `My "Brain"` broke the command, a folder or a
  // repository URL containing `$(…)` or a backtick RAN it, and on Windows a `%`
  // or a UNC share root did the same through cmd.exe. A string is refused
  // outright, so a future call site cannot quietly bring the shell back.
  // Every other option is the old one: the timeout, `cwd: ROOT`, the env, and
  // planGit()'s `-c` arguments before the subcommand (GIT_CONFIG_ARGS; MinGit
  // on the Windows app is found on the plan's PATH, exactly as gitArgv() below
  // has always started it). windowsHide (audit W3): no console window flashes
  // on Windows for a git child; ignored on every other platform.
  if (!Array.isArray(args)) throw new TypeError('git() takes an argument array, never a command string');
  // opts.noOptionalLocks — a READ (sync fix round, audit 4): `git diff HEAD`
  // refreshes the index's stat cache and writes it back under index.lock when
  // it can, so a page's read raced the user's own Back up now into
  // `sync-index-locked` (24 of 25 runs under load). `--no-optional-locks`
  // tells git to skip that opportunistic write: a read never takes index.lock.
  const argv = [
    ...GIT_CONFIG_ARGS,
    ...(opts.noOptionalLocks ? ['--no-optional-locks'] : []),
    `--git-dir=${opts.gitDir || currentGitDir()}`,
    `--work-tree=${getDomainsDir()}`,
    ...args.map(String),
  ];
  // v4.17.1 (E6/E10): every child through the ONE limiter (≤ 3 at once, the
  // slow-machine brake, the spawn counter by call site). A write subcommand
  // bumps the write epoch, so no kept status reading outlives it.
  const sub = subcommandOf(args);
  const site = callSite();
  // v4.25.0: nothing of the folder is committed or sent while saves of Claude and ChatGPT stand half made in it. Asked HERE, so no
  // way can go round it; test-cloud-half-paths.js knows every other place that commits or pushes, and why it can carry nothing.
  if (sub === 'commit' || (sub === 'merge' && !args.includes('--abort')) || (sub === 'push' && args.includes('main'))) await refuseHalfMade();
  // v4.19.0: a fetch that moved no ref changed nothing a kept reading says, so
  // it is not a write. Every page load asks GitHub once (and an open window
  // every 10 minutes, the fast lane every 90 s): each used to drop every kept
  // reading, and the Sync status was read twice per load. A fetch that FAILED,
  // or moved a ref, still counts as a write.
  const refsBefore = sub === 'fetch' ? refsFingerprint(opts.gitDir || currentGitDir()) : null;
  const changed = (ok) => isWriteSubcommand(args) && !(ok && refsBefore !== null && refsFingerprint(opts.gitDir || currentGitDir()) === refsBefore);
  try {
    const { stdout, stderr } = await runLimited(() => execFileAsync('git', argv, {
      timeout: opts.timeout || 30000,
      cwd: ROOT,              // Explicit cwd prevents "getcwd: Operation not permitted" on macOS
      env: opts.env ? { ...GIT_ENV, ...opts.env } : GIT_ENV,
      windowsHide: true,
    }), { site, sub }).then((v) => { if (changed(true)) noteWrite(); return v; }, (e) => { if (changed(false)) noteWrite(); throw e; });
    return { stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (err) {
    // exec's err.message includes stderr but NOT stdout. Git writes benign
    // status like "nothing to commit, working tree clean" to stdout, and the
    // callers below detect that via err.message.includes('nothing to commit').
    // Append stdout so those checks (setup commit, pull auto-save, friendlyError)
    // see it — otherwise a no-op commit crashes setup on an already-clean repo.
    const detail = err.stdout ? `${err.message}\n${err.stdout}` : err.message;
    throw new Error(sanitize(detail));
  }
}

/**
 * A git READ: never takes an optional lock (index.lock) — see git()'s opts.noOptionalLocks.
 * (Final round, O8.) The reads that go through here alone (ls-files, rev-parse,
 * rev-list, merge-base, diff between commits) do not write the index in any case;
 * the one read that does — the porcelain work-tree diff — is kept off the real
 * index by gitReadWorktreeDiff's TEMPORARY index copy, which is what prevents
 * the write. The flag is belt-and-braces, so no suite pins it.
 */
function gitRead(args, opts = {}) {
  return git(args, { ...opts, noOptionalLocks: true });
}

/**
 * A WORK-TREE diff (`git diff … HEAD`) as a read that cannot touch the index.
 * MEASURED (git 2.48.1, sync fix round): porcelain `git diff` refreshes the
 * stat cache of a stat-dirty file (same content, new mtime) and WRITES the
 * index under index.lock at the end — `--no-optional-locks` and
 * GIT_OPTIONAL_LOCKS=0 do NOT stop it (builtin/diff.c refresh_index_quietly);
 * plumbing `diff-index` does not refresh, so it lists every stat-dirty file
 * as changed. So the diff runs against a COPY of the index in a temp folder
 * (GIT_INDEX_FILE), the same seam assessPullOverwrite() uses: the answer is
 * byte-for-byte plain `git diff`'s, any refresh lands in the copy, and the
 * real index is never locked or written. If the copy cannot be made, the
 * plain read runs (the old behaviour: correct, only racier).
 *
 * v4.18.1 (idle disk writes): the copy is KEPT, not made per reading. The
 * owner's Mac reported 8.6 GB written in 8 h by an idle app (macOS "disk
 * writes", 293 KB/s against a 99 KB/s limit, every sample a libuv write):
 * each reading copied the whole index (897 KB on the owner's knowledge
 * folder) into a fresh temp folder and threw it away, many times a minute in
 * v4.17.0 (once per project per needs run, twice per Setup overview), and
 * still on every status refresh after it. Now ONE copy per real index, in one
 * folder per process, made again only when the real index is a different
 * file (inode, size or mtime: a commit, an add, a pull — git replaces the
 * index by rename, so every change is a new inode). It is made as an APFS
 * clone where the file system can (COPYFILE_FICLONE: no data written), into a
 * temp name renamed over the old one, so a diff already reading it is never
 * cut short. git's refresh lands in the kept copy once, and the next reading
 * finds the stat data clean and writes nothing. Guarded by
 * scripts/test-idle-writes.js (bytes per idle hour).
 */
const _readIndex = { dir: null, copies: new Map() };   // real index path → { key, copy }
let _readIndexCopiesMade = 0;
function indexKey(p) {
  try { const st = statSync(p, { bigint: true }); return `${st.dev}:${st.ino}:${st.size}:${st.mtimeNs}`; } catch { return null; }
}
const READ_INDEX_PREFIX = 'curator-read-index-';
const READ_INDEX_STALE_MS = 24 * 60 * 60 * 1000;
/**
 * v4.18.2: the kept folder is removed only on a clean 'exit', so a process that was
 * killed left one (about 900 KB) behind; 32 were found. Once, when this process makes
 * its own, remove the ones with exactly this prefix older than 24 hours. Best effort,
 * never throws.
 * v4.22.0: the name carries its owner's process id, and a folder whose owner still runs is
 * never removed, however long it has been idle. A name without one (an older version's) goes
 * by age alone; a live process whose folder was swept notices (existsSync) and makes a new one.
 */
function ownerRuns(name) {
  const pid = Number(/^(\d+)-/.exec(name.slice(READ_INDEX_PREFIX.length))?.[1] || 0);
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; }
}
export function __sweepStaleReadIndexDirs(base = tmpdir(), maxAgeMs = READ_INDEX_STALE_MS, now = Date.now()) {
  const removed = [];
  try {
    for (const name of readdirSyncFs(base)) {
      if (!name.startsWith(READ_INDEX_PREFIX) || ownerRuns(name)) continue;
      try {
        const dir = path.join(base, name);
        const st = statSync(dir);
        if (!st.isDirectory() || now - st.mtimeMs <= maxAgeMs) continue;
        rmSync(dir, { recursive: true, force: true });
        removed.push(name);
      } catch { /* best effort */ }
    }
  } catch { /* best effort */ }
  return removed;
}
async function keptIndexCopy(real) {
  const key = indexKey(real);
  if (!key) return null;
  if (_readIndex.dir && !existsSync(_readIndex.dir)) { _readIndex.dir = null; _readIndex.copies.clear(); }
  const have = _readIndex.copies.get(real);
  if (have && have.key === key && existsSync(have.copy)) return have.copy;
  if (!_readIndex.dir) {
    __sweepStaleReadIndexDirs();
    _readIndex.dir = await mkdtemp(path.join(tmpdir(), `${READ_INDEX_PREFIX}${process.pid}-`));
    process.once('exit', () => { try { rmSync(_readIndex.dir, { recursive: true, force: true }); } catch { /* best effort */ } });
  }
  const name = createHash('sha256').update(real).digest('hex').slice(0, 16);
  const copy = path.join(_readIndex.dir, name);
  const part = `${copy}.${process.pid}.${Date.now().toString(36)}.part`;
  try {
    await copyFile(real, part, fsConstants.COPYFILE_FICLONE);
    await rename(part, copy);
  } catch (err) {
    await rm(part, { force: true }).catch(() => {});
    throw err;
  }
  _readIndexCopiesMade++;
  // The real index moved while it was copied: keep the copy for this reading, re-copy next time.
  _readIndex.copies.set(real, { key: indexKey(real) === key ? key : null, copy });
  return copy;
}
/** TEST-ONLY: how many index copies this process has made, and where they live. */
export function __readIndexCopyStats() { return { made: _readIndexCopiesMade, dir: _readIndex.dir }; }

async function gitReadWorktreeDiff(args) {
  const real = path.join(currentGitDir(), 'index');
  if (!existsSync(real)) return gitRead(args);
  let copy = null;
  try { copy = await keptIndexCopy(real); } catch { copy = null; }
  if (!copy) return gitRead(args);
  return gitRead(args, { env: { GIT_INDEX_FILE: copy } });
}

// ── v4.17.1 (E1 · E4, package CPU): one Sync status reading, shared ─────────
//
// THE COST THIS REMOVES (CPU-INVESTIGATION.md W1–W3, measured on the owner's
// real knowledge folder): getStatus() was asked once per PROJECT by the
// needs run (154 of 281 git children), twice per Setup overview, and by every
// page-load reader at once, and inside it the same five questions were asked
// twice (countNotOnGitHub, then getPendingChanges via oldestPendingAt).
//
// NOW: `readUp()` asks each question ONCE (one work-tree diff, one index
// copy) and both counts derive from it; getStatus() is kept by `memo()`
// (single flight: concurrent callers share one reading) and is NEVER served
// stale for anything that changed:
//   · the fingerprint — stat-only (no child): the sync git dir's HEAD, index,
//     refs, packed-refs, config (where lastSyncAt lives), MERGE_HEAD, the
//     settings file and the folder — a commit, a fetch that brought something,
//     a merge, a recorded sync, a connect or disconnect is a new key at once;
//   · the write epoch — every mutating /api request (server.js), every git
//     WRITE subcommand run here (isWriteSubcommand), and every change the
//     knowledge-folder watcher sees (an agent's save over the MCP, an
//     Obsidian edit) drop it at once;
//   · a lifetime: STATUS_TTL_WATCHED_MS (growing to STATUS_TTL_WATCHED_MAX_MS
//     while nothing changes) while the folder is watched (macOS,
//     Windows), STATUS_TTL_MS where it cannot be — so a change nothing
//     signalled is still seen within one 20 s poll. × 4 while the computer is
//     slow (git-limit.js), when the kept answer is also served at once.
export const STATUS_TTL_MS = 15 * 1000;
// (R2, v4.17.1) Watched, the folder's own changes, the git dir's fingerprint and
// the write epoch already drop a kept reading at once; the lifetime only bounds
// what none of them sees. It was 120 s — one reading (7 children) every two
// minutes on an idle Home, 2.3 a minute. Now 5 min, doubling while a refresh
// finds nothing changed, to at most 20 min (memo growTo); any change → 5 min.
export const STATUS_TTL_WATCHED_MS = 5 * 60 * 1000;
export const STATUS_TTL_WATCHED_MAX_MS = 20 * 60 * 1000;

const READ_SUBCOMMANDS = new Set(['rev-parse', 'rev-list', 'ls-files', 'diff', 'log', 'status', 'show', 'cat-file',
  'merge-base', 'symbolic-ref', 'check-ignore', 'ls-tree', 'for-each-ref', 'diff-tree', 'diff-index', 'name-rev',
  'describe', 'grep', 'count-objects', 'version', 'var', 'show-ref', 'ls-remote', 'check-ref-format']);
const CONFIG_READ_FLAGS = new Set(['--get', '--get-all', '--get-regexp', '--list', '-l', '--get-urlmatch']);
/** Can this git command change what a status reading says? (Anything not a known read.) Pure. */
export function isWriteSubcommand(args) {
  const sub = subcommandOf(args);
  if (!sub) return false;
  if (sub === 'config') return !(Array.isArray(args) && args.some((a) => CONFIG_READ_FLAGS.has(String(a))));
  return !READ_SUBCOMMANDS.has(sub);
}

function statKey(p) {
  try { const st = statSync(p); return `${st.mtimeMs}:${st.size}:${st.ino}`; } catch { return '-'; }
}
/** Stat-only: everything in a git dir a Sync status reading is made from. FETCH_HEAD is NOT (v4.19.0):
 *  every fetch rewrites it, also one that brought nothing; what a fetch brings is a moved ref. */
function refsFingerprint(gitDir) {
  const g = gitDir || '';
  const parts = [g];
  for (const f of ['HEAD', 'index', 'packed-refs', 'config', 'MERGE_HEAD', 'ORIG_HEAD', 'shallow', 'info/grafts', 'refs/replace', 'reftable/tables.list',
    'refs/heads', 'refs/heads/main', 'refs/remotes/origin', 'refs/remotes/origin/main']) parts.push(statKey(path.join(g, f)));
  return parts.join('|');
}
/** Stat-only fingerprint of a sync git dir (no child process). */
export function syncGitFingerprint(gitDir = currentGitDir()) {
  return refsFingerprint(gitDir) + '|' + statKey(path.join(gitDir || '', 'FETCH_HEAD'));
}
function statusFingerprint() {
  let dir = '';
  try { dir = getDomainsDir(); } catch { dir = ''; }
  return [refsFingerprint(currentGitDir()), statKey(currentConfigFile()), dir, statKey(dir), statKey(path.join(getStartDir(), 'runs'))].join('#');
}

// The knowledge-folder watcher: any change in the folder bumps the epoch.
let _watch = { dir: null, watcher: null, ok: false };
function ensureFolderWatch() {
  let dir = '';
  try { dir = getDomainsDir(); } catch { return false; }
  if (_watch.dir === dir) return _watch.ok;
  try { if (_watch.watcher) _watch.watcher.close(); } catch { /* gone */ }
  _watch = { dir, watcher: null, ok: false };
  if (process.env.CURATOR_NO_FOLDER_WATCH === '1') return false;
  // Recursive watching is native (FSEvents, ReadDirectoryChangesW) on macOS
  // and Windows only; elsewhere the short lifetime does the job.
  if (process.platform !== 'darwin' && process.platform !== 'win32') return false;
  try {
    const w = fsWatch(dir, { recursive: true, persistent: false }, (event, file) => { noteFolderChange(file); });
    w.on('error', () => { try { w.close(); } catch { /* */ } if (_watch.watcher === w) _watch.ok = false; noteWrite(); });
    if (typeof w.unref === 'function') w.unref();
    _watch = { dir, watcher: w, ok: true };
  } catch { _watch.ok = false; }
  return _watch.ok;
}
/** Watch the knowledge folder (the one watcher; a no-op when it is on). True when it is watched. */
export function watchKnowledgeFolder() { return ensureFolderWatch(); }
/** Is the knowledge folder watched (so the long lifetime applies)? */
export function folderWatched() { return _watch.ok === true; }

const statusMemo = memo({
  ttlMs: STATUS_TTL_MS,
  compute: () => computeStatus(),
  // A reading that failed (git did not answer) is never kept.
  keep: (v) => !!v && !v.error && !v.code,
});
const statusMemoWatched = memo({
  ttlMs: STATUS_TTL_WATCHED_MS,
  growTo: STATUS_TTL_WATCHED_MAX_MS,
  compute: () => computeStatus(),
  keep: (v) => !!v && !v.error && !v.code,
});
// The kept reading is turned on by the app's server (server.js, at start):
// the only process whose writes all pass the epoch (mutating requests) and
// that runs the watcher. A library caller (a suite, the CLI, the MCP) reads
// fresh every time unless it turns it on itself.
let _statusCacheOn = process.env.CURATOR_STATUS_CACHE === '1';
/** Keep status readings (see above). `false` turns it off and forgets them. */
export function enableStatusCache(on = true) {
  _statusCacheOn = on === true;
  if (!_statusCacheOn) { statusMemo.clear(); statusMemoWatched.clear(); _byRefs.clear(); }
}

// v4.19.0: what a status reading asks of git falls in two. The work-tree diff and the untracked
// files can change without any file of the git dir changing: asked every time. Everything else (is
// there a HEAD, an origin/main, which commits GitHub lacks, the recorded folder and last backup) is
// made ONLY of files refsFingerprint() covers, so with the same fingerprint it has the same answer.
// A reading that expired, or that a save dropped, therefore asks 2 questions, not 7. Kept only when
// git really answered (a failure throws, or `whole` says so: never kept as "none") and nothing moved meanwhile. Only
// in the app's server (_statusCacheOn); the sync operations' own checks never come through here.
const _byRefs = new Map();   // question → { fp, value }
async function keptByRefs(question, read, whole = () => true) {
  if (!_statusCacheOn) return read();
  const gitDir = currentGitDir();
  const fp = refsFingerprint(gitDir);
  const kept = _byRefs.get(question);
  if (kept && kept.fp === fp) return kept.value;
  const value = await read();
  if (whole(value) && refsFingerprint(gitDir) === fp) _byRefs.set(question, { fp, value });
  else _byRefs.delete(question);
  return value;
}

/** TEST-ONLY: forget every kept status reading and the watcher. */
export function __resetStatusCache() {
  _byRefs.clear();
  statusMemo.clear(); statusMemoWatched.clear();
  _trailerFp = { key: null, value: null }; _incomingFp = { key: null, value: null }; _originFp = { key: null, value: null };
  try { if (_watch.watcher) _watch.watcher.close(); } catch { /* */ }
  _watch = { dir: null, watcher: null, ok: false };
}

// What Connect accepts, checked before anything is written (v4.1.2, audit
// S6, and a second wall behind the argv-only git() for S3). The refusals name
// the field. An `https://` address, `git@github.com:owner/repo`, or `file://`
// (a local repository, used by the offline suites); a token of the shapes
// GitHub issues. A trailing slash and a pasted GitHub page address
// (`…/owner/repo/tree/main`) are reduced to the repository.
const CONNECT_URL_MESSAGE =
  'That repository address is not one Backup can use. Paste the address of the repository itself, ' +
  'such as https://github.com/your-name/your-wiki, with no spaces.';
const CONNECT_TOKEN_MESSAGE =
  'That GitHub token is not in a shape GitHub issues. Copy the whole token again (it starts with ghp_ or ' +
  'github_pat_), with no spaces, and paste it here.';

/** `{repoUrl, token}` cleaned, or a refusal naming the field. Writes nothing. */
function checkConnectInput(repoUrl, token) {
  if (typeof repoUrl !== 'string' || !repoUrl.trim() || /[\s\x00-\x1f\x7f]/.test(repoUrl.trim())) {
    throw refusal('invalid-repo-url', CONNECT_URL_MESSAGE, { field: 'repoUrl' });
  }
  let url = repoUrl.trim();
  const isFile = /^file:\/\//i.test(url);
  if (!isFile) {
    if (!/^https?:\/\/[^/@\s]+\/[^/@\s]+\/[^@\s]+$/i.test(url.replace(/\/+$/, '')) &&
        !/^git@github\.com:[^/@\s]+\/[^@\s]+$/i.test(url)) {
      throw refusal('invalid-repo-url', CONNECT_URL_MESSAGE, { field: 'repoUrl' });
    }
    if (typeof token !== 'string' || !TOKEN_SHAPE.test(token.trim())) {
      throw refusal('invalid-token', CONNECT_TOKEN_MESSAGE, { field: 'token' });
    }
    token = token.trim();
    url = url.replace(/\/+$/, '');
    // github.com: the repository is exactly the first two path segments.
    const gh = /^https?:\/\/(www\.)?github\.com\/([^/]+)\/([^/]+)(\/.*)?$/i.exec(url);
    if (gh) url = `https://github.com/${gh[2]}/${gh[3]}`;
  }
  return { repoUrl: url, token };
}

function buildRemoteUrl(repoUrl, token) {
  let url = repoUrl.trim();
  // A `file://` remote is passed through UNCHANGED, with no token appended.
  //
  // Two reasons, and the second is why it is here rather than in a test
  // helper. (1) Correctness: git supports the file transport, and the code
  // below — which strips the scheme and re-prefixes `https://<token>@` —
  // turns `file:///srv/wiki.git` into `https:///srv/wiki.git`, a URL with no
  // host, so a user who typed one got "URL rejected: No host part in the
  // URL" instead of either working or being told the format is unsupported.
  // (2) setup() had ZERO test coverage before v3.32.0, and the reason is
  // visible in scripts/test-sync-hygiene.js: every fixture in it hand-builds
  // a repo with `git remote add` because setup() could not be pointed at a
  // local bare repo. The function that destroyed a user's working state was
  // untestable offline. It is not any more.
  //
  // No token is appended and none can leak: the file transport has no
  // credential to carry.
  if (/^file:\/\//i.test(url)) return url;
  // SSH → HTTPS
  if (url.startsWith('git@')) {
    url = url.replace(/^git@github\.com:/, 'https://github.com/');
  }
  url = url.replace(/\.git$/, '');
  const host = url.replace(/^https?:\/\//, '');
  return `https://${token}@${host}.git`;
}

function displayUrl(repoUrl) {
  return repoUrl
    .replace(/\.git$/, '')
    .replace(/^https?:\/\//, '');
}

// ── Errors in plain words (2026-11-19) ────────────────────────────────────────
//
// THE INCIDENT. A user saw, as the whole message on the Sync page:
//   Command failed: git --git-dir="/Users/x/the-curator/.knowledge-git" … pull
//   --no-rebase -X theirs origin main fatal: could not read Password for
//   'https://***@github.com': Device not configured
// GitHub had refused his expired token. friendlyError() had no branch for that
// text, and its last line returned the raw git message. Now:
//   · describeSyncError(err) is THE shape every route returns:
//       { error, detail?, code? }  — `error` a plain sentence (what happened,
//       whether anything was lost, the one next step), `detail` the git text
//       for support (credentials stripped, home folder shown as ~), `code` a
//       stable id a view can attach a control to ('sync-token-rejected').
//   · an unrecognised failure gets a plain sentence too, never git's text as
//     the main message.
//   · friendlyError(err) keeps its old contract — a sentence, or null for
//     "nothing to commit" — and is now the `error` of describeSyncError().

const NOT_AN_ERROR = Symbol('not-an-error');

// v3.99.2 audit: this sentence used to say "Nothing was lost: your files are
// still on this computer." It is the answer to ANY unrecognised failure,
// including one after a pull had already applied changes, or a connect after
// a confirmed overwrite, so the claim was not something the code knew. It now
// says only what is known. A branch that can prove nothing changed says so in
// its own sentence (sync-busy-retry, sync-held-back-collision).
const SYNC_FAILED_MESSAGE =
  'Backup couldn\u2019t finish. ' +
  'Try again in a minute; if it keeps happening, copy the technical detail below and send it to support.';

// GIT IS MISSING, in the words of the platform (2026-11-20). The macOS
// sentence is unchanged, and stays the answer everywhere except Windows. On
// Windows `xcode-select` means nothing: the Windows APP carries its own git
// (planGit() in subprocess-env.js), so a missing one means its install is
// damaged and the fix is to reinstall the app; a browser install or a checkout
// needs Git for Windows (the browser installer provides it).
const GIT_MISSING_MESSAGE_MAC =
  'Git is not available to The Curator, so Backup cannot run. ' +
  'On macOS, open Terminal and run `xcode-select --install`, then try again. ' +
  'If git is installed somewhere unusual, launching The Curator from a terminal ' +
  '(`npm start`) will pick up your shell PATH.';
const GIT_MISSING_MESSAGE_WIN_APP =
  'The copy of git that comes with The Curator is missing or damaged, so Backup cannot run. ' +
  'Download the latest Windows installer from https://github.com/talirezun/the-curator/releases ' +
  'and run it to repair the app, then try again. Reinstalling keeps your knowledge folder and settings.';
const GIT_MISSING_MESSAGE_WIN =
  'Git is not available to The Curator, so Backup cannot run. ' +
  'Install Git for Windows from https://git-scm.com/downloads/win (or run The Curator’s ' +
  'one-line installer again, which includes git), then restart The Curator and try again.';

/** The git-missing sentence for a platform and install form. Exported for tests. */
export function gitMissingMessage({ platform = process.platform, isBundle = false } = {}) {
  if (platform !== 'win32') return GIT_MISSING_MESSAGE_MAC;
  return isBundle ? GIT_MISSING_MESSAGE_WIN_APP : GIT_MISSING_MESSAGE_WIN;
}

// TEST-ONLY: drive the git-missing words as another platform / install form.
let _gitMissingContext = null;
export function __setGitMissingContextForTest(ctx) { _gitMissingContext = ctx || null; }

function errorText(err) {
  if (err && typeof err.message === 'string') return err.message;
  return String(err == null ? '' : err);
}

const DETAIL_MAX_CHARS = 2000;

/**
 * The technical text for support. The same chain as user-errors.js
 * sanitizeDetail() (URL credentials, scrubSecrets, scrubPaths), with two
 * differences kept on purpose: the home folder becomes `~` FIRST, so the
 * part of a path below it stays readable for support ("~/the-curator/
 * .knowledge-git") while scrubPaths reduces every other absolute path to its
 * last segment; and the cap is 2,000 characters, applied AFTER scrubbing.
 *
 * v3.99.2 audit: the first version stopped a `/Users/<name>` match at a space
 * ("/Users/alice smith/…" became "~ smith/…") and ran no scrubSecrets (a bare
 * `ghp_…` or `Bearer …` passed). A name now runs to the next separator, and a
 * credential is removed with or without a URL scheme around it.
 */
export function sanitizeErrorDetail(str) {
  let out = sanitize(String(str == null ? '' : str))
    // any scheme (ssh://, git+https://), and a token with no scheme at all
    .replace(/\b([a-z][a-z0-9+.-]*):\/\/[^\s/@'"`]+@/gi, '$1://***@')
    .replace(/(^|[^A-Za-z0-9_.%+-])[A-Za-z0-9_-]{20,}(@|%40)/g, '$1***$2')
    .replace(/\bBasic\s+[A-Za-z0-9+/=]{8,}/g, 'Basic [redacted]');
  out = scrubSecrets(out);
  let home = '';
  try { home = homedir(); } catch { home = ''; }
  if (home && home.length > 1) out = out.split(home).join('~');
  out = out
    .replace(/[A-Za-z]:[\\/]Users[\\/][^\\/\n"'`:]{1,64}(?=[\\/])/g, '~')
    .replace(/[A-Za-z]:[\\/]Users[\\/][^\\/\s"'`:]+/g, '~')
    .replace(/\/(?:Users|home)\/[^/\n"'`:]{1,64}(?=\/)/g, '~')
    .replace(/\/(?:Users|home)\/[^/\s"'`:]+/g, '~');
  // scrubPaths would read "~/the-curator/…" as an absolute path after the
  // tilde and cut it to its last segment; below the home folder nothing names
  // the person, so it is held aside (a sentinel with no slash) and put back.
  out = out.replace(/[\u0001\u0002]/g, '').replace(/~\//g, '\u0001').replace(/~\\/g, '\u0002');
  out = scrubPaths(out).replace(/\u0001/g, '~/').replace(/\u0002/g, '~\\');
  if (out.length > DETAIL_MAX_CHARS) out = out.slice(0, DETAIL_MAX_CHARS) + '…';
  return out.trim();
}

// The connect screen has no Replace token control: a token refused THERE is
// the one the user just typed, and the next step is on that form.
const CONNECT_TOKEN_REJECTED_MESSAGE =
  'GitHub rejected this token. Check that you copied all of it and that it has not expired, ' +
  'then press Connect again. Nothing was changed on this computer.';

// The same sentence on and off the Backup page (the rail's notice after a run that settled while the
// person was elsewhere): since v4.20.0 a token is replaced in one place, Setup › GitHub access.
// app.js holds this sentence for its toast; test-sync-token-and-errors.js
// proves the two are the same text.
const TOKEN_REJECTED_ELSEWHERE_MESSAGE =
  'GitHub did not accept the GitHub token saved for Backup. It has most likely expired or been deleted. ' +
  'Nothing was lost: your changes are still on this computer. Replace it in ' +
  'Setup › GitHub access.';

const DISCONNECT_FAILED_MESSAGE =
  'The Curator couldn\u2019t disconnect this repository. Your knowledge files are untouched. Try again; ' +
  'if it keeps happening, copy the technical detail below and send it to support.';

/**
 * `{error, detail?, code?}` for any failure this module raises. Never null.
 * `opts.context`: 'connect' words the token case for the connect form,
 * 'disconnect' the generic case for Disconnect, 'elsewhere' the token case
 * for a notice shown off the Sync page.
 *
 * ONE ANSWER FOR ONE FAILURE (v3.99.2 audit). A failure sync.js does not
 * recognise is offered to the app-wide translator (user-errors.js toUserError,
 * area 'sync'): a full disk or a folder this computer will not let The Curator
 * write is named as such. Its generic `git-other` is NOT taken (this module's
 * own sentence is the sync one). The routes' answers and the job record both
 * come from here, so the page that started a run and the page that only
 * follows it show the same code. `opts.background: true` (the remote-status
 * poll) skips that step: the poll keeps its own fixed sentence.
 */
export function describeSyncError(err, opts = {}) {
  // A refusal is already a written sentence with its own code.
  if (err && err.curatorSyncCode) {
    const r = { error: err.message, code: err.curatorSyncCode };
    if (err.curatorSyncDetail) r.detail = sanitizeErrorDetail(err.curatorSyncDetail);
    // The deletion guard's question carries what the confirm card needs
    // (v4.2.1); the sync job records it, so a page that did not start the
    // run can still ask it.
    if (isDeletionCode(err.curatorSyncCode)) r.details = err.curatorSyncDetails || {};
    return r;
  }
  const raw = errorText(err);
  const mapped = classifySyncError(err);
  let out = mapped && mapped !== NOT_AN_ERROR
    ? { error: mapped.error, code: mapped.code }
    : { error: SYNC_FAILED_MESSAGE, code: 'sync-failed' };
  if (out.code === 'sync-failed' && !opts.background && err) {
    let u = null;
    try { u = toUserError(err, { area: 'sync' }); } catch { u = null; }
    if (u && u.code && u.code !== 'git-other' && typeof u.error === 'string' && u.error) {
      out = { error: u.error, code: u.code };
    }
  }
  if (opts.context === 'connect' && out.code === 'sync-push-refused') out.error = out.error.replace('press Try again', 'connect again');
  if (opts.context === 'connect' && out.code === 'sync-token-rejected') out.error = CONNECT_TOKEN_REJECTED_MESSAGE;
  if (opts.context === 'elsewhere' && out.code === 'sync-token-rejected') out.error = TOKEN_REJECTED_ELSEWHERE_MESSAGE;
  if (opts.context === 'disconnect' && out.code === 'sync-failed') out.error = DISCONNECT_FAILED_MESSAGE;
  const detail = raw ? sanitizeErrorDetail(raw) : '';
  if (detail) out.detail = detail;
  return out;
}

/** Why GitHub refused a push, from what it printed (lower case), and what helps. The page shows Try again beside it. */
function pushRefusedMessage(msg) {
  const say = (why, next) => `GitHub refused to take this backup. ${why} ${next}`;
  const there = 'Change that on GitHub, then press Try again.';
  if (/push protection|cannot contain secrets/.test(msg)) return say('It found something that looks like a key or password in it.', 'The technical detail says where; Backup sends nothing until that is settled on GitHub.');
  if (/gh001|file size limit|large files detected/.test(msg)) return say('A file in it is larger than GitHub takes.', 'The technical detail names it.');
  if (/workflow` scope|workflow scope/.test(msg)) return say('This GitHub token may not change the repository’s workflow files.', 'Give it that right on GitHub, then press Try again.');
  if (/gh006|gh013|protected branch|rule violations/.test(msg)) return say('A rule of this repository does not allow it.', there);
  if (/hook declined/.test(msg)) return say('A check in this repository does not allow it.', there);
  return say('The technical detail says what it answered.', 'You can press Try again.');
}

/** The plain sentence for a failure; null for "nothing to commit" (not an error). */
function friendlyError(err) {
  if (err && err.curatorSyncCode) return err.message;
  if (classifySyncError(err) === NOT_AN_ERROR) return null;
  return describeSyncError(err).error;
}

// The HTTP status an auth refusal was printed with, or null. Lower-case input.
const AUTH_STATUS_RE = /(?:returned error: |\bhttp(?:\/[0-9.]+)? )(401|403)\b|\b(401) unauthorized\b|\b(403) forbidden\b/;
function authStatus(msg) {
  const m = AUTH_STATUS_RE.exec(msg);
  if (!m) return null;
  return Number(m[1] || m[2] || m[3]);
}

function classifySyncError(err) {
  const msg = errorText(err).toLowerCase();
  // A LOCK FILE GIT LEFT BEHIND (v4.1.2, audit S8). `index.lock` exists while
  // a git command is changing the index; a git that was stopped part-way (a
  // kill, a crash, a laptop that slept) leaves it, and every later sync then
  // fails at once. "Try again in a minute" was wrong: it never clears by
  // itself. Not removed automatically: another process (the MCP server, a
  // second app window) may genuinely be holding it. Long and specific, and
  // above everything so a SHA or a path in the text cannot route it elsewhere.
  if (msg.includes('index.lock') && (msg.includes('file exists') || msg.includes('unable to create'))) {
    return { error: 'Backup could not start because git left a lock file behind in this computer’s ' +
           'backup history (a backup stopped part-way). Nothing was changed. If no other backup is running, delete ' +
           'the file index.lock inside the .knowledge-git folder, then back up again.', code: 'sync-index-locked' };
  }
  // These two only reach the user if recoverHygieneMergeConflict() (in
  // pull()) declined to auto-resolve — meaning at least one conflicting
  // path did NOT look like one of our own hygiene junk files (.write-lock /
  // .DS_Store), so it may be real wiki content. Never silently discard that;
  // give the user a clear, actionable message instead of raw git text.
  //
  // ORDER IS LOAD-BEARING (v3.0.16): these MUST stay above the auth branch.
  // A merge-conflict message embeds abbreviated commit SHAs and absolute
  // temp/repo paths; a bare `403`/`401` substring match against that whole
  // string fires at random (~0.7%/run — measured), telling a user with a real
  // content conflict to go regenerate their token while the merge sits
  // unresolved. Both phrases below are long and specific, so they cannot
  // shadow anything in the other direction.
  if (msg.includes('untracked working tree files would be overwritten')) {
    return { error: 'Backing up found local files that would be overwritten by incoming changes, and at least one ' +
           'doesn\'t look like a routine backup file. Back up your knowledge folder, then ask for help ' +
           'before backing up again — this needs a manual look.', code: 'sync-merge-conflict' };
  }
  if (msg.includes('automatic merge failed') || msg.includes('fix conflicts and then commit')) {
    return { error: 'Backing up hit a real content conflict that couldn\'t be resolved automatically. Back up your ' +
           'knowledge folder, then ask for help before backing up again — this needs a manual look.', code: 'sync-merge-conflict' };
  }
  // A losing ref compare-and-swap between two concurrent fetches. gitFetch()
  // serialises this process's own fetches and pull() no longer dies on it,
  // so a user should never see this — but a SEPARATE process against the
  // same git dir (the MCP server Claude Desktop spawns; a second app
  // instance) is outside that gate, and the raw git text carries three
  // absolute filesystem paths. Mapped, and kept ABOVE the auth branch for
  // the v3.0.16 reason the two branches above it are: this message embeds
  // full 40-char SHAs, so a bare `401`/`403` substring test against it fires
  // at random. The phrase below is long and specific and cannot shadow in
  // the other direction.
  if (msg.includes('cannot lock ref') || msg.includes('unable to update local ref')) {
    return { error: 'Another backup check was running at the same time, so this one stopped early. ' +
           'Nothing was changed — wait a moment and try again.', code: 'sync-busy-retry' };
  }
  // A credential-shaped file is held back on this computer (stageAll) and an
  // older install pushed a change to the same file. Long and specific, so it
  // cannot shadow anything, and above the auth branch for the same SHA reason.
  if (msg.includes('local changes to the following files would be overwritten')) {
    return { error: 'Backing up stopped because a file you changed here was also changed on GitHub, and that file ' +
           'is not one Backup sends. Nothing was replaced. Open the Backup page to see which files are ' +
           'held back, and move the file out of your knowledge folder before backing up again.', code: 'sync-held-back-collision' };
  }
  // refreshSyncSafety() excludes a nested repository before `git add`, so these
  // only appear if one arrived between that walk and the add.
  if (msg.includes('does not have a commit checked out') ||
      msg.includes('modified content') || msg.includes('untracked content')) {
    return { error: 'A folder inside your knowledge folder has its own git history, so Backup cannot back it up. ' +
           'Back up again: The Curator will leave that folder out and name it on the Backup page.', code: 'sync-nested-repo' };
  }
  // GIT ITSELF IS MISSING. This MUST stay above the repository-not-found
  // branch below, which tests the bare substring `not found` — so
  // "/bin/sh: git: command not found" currently resolves to "Repository not
  // found. Check the URL — it must be a private repo you own." That is not a
  // vague message, it is a CONFIDENTLY WRONG diagnosis: it sends a user whose
  // URL is perfectly fine to go and check their URL, and nothing in the flow
  // ever mentions git.
  //
  // Position relative to the auth branch is arbitrary (a git-missing message
  // carries no 401/403 and an auth message carries no "command not found"), so
  // it sits here purely to be unambiguously above the branch it fixes.
  //
  // The Windows form is included because `install.sh` is macOS-only but the
  // repo is cloneable anywhere and Personal Sync has already been debugged on
  // Windows once (v3.0.1-beta.19).
  if (msg.includes('command not found') ||
      msg.includes('git: not found') ||
      msg.includes('spawn git enoent') ||
      msg.includes('is not recognized as an internal or external command')) {
    return { error: gitMissingMessage(_gitMissingContext || { platform: process.platform, isBundle: isBundleInstall() }),
             code: 'sync-git-missing' };
  }
  // GITHUB ITSELF REFUSED THE PUSH ("[remote rejected]": a rule of the repository, a check, a file it does not take). It
  // is not behind: bringing changes in would not help. Above the branches below, because the lines a rule or a check
  // prints with it are free text ("not found", "rejected") and would be read as one of them.
  if (msg.includes('[remote rejected]')) return { error: pushRefusedMessage(msg), code: 'sync-push-refused' };
  // THE ACCESS TOKEN WAS REFUSED (2026-11-19). A token GitHub no longer
  // accepts (expired, revoked, deleted) is answered 401, and git then asks for
  // a password. Measured with git 2.48.1, against a local server answering 401
  // and against github.com with an obviously fake token:
  //   without GIT_TERMINAL_PROMPT: fatal: could not read Password for
  //     'https://<token>@github.com': Device not configured
  //   with GIT_TERMINAL_PROMPT=0 (every git call in this module, see GIT_ENV):
  //     fatal: could not read Password for 'https://<token>@github.com':
  //     terminal prompts disabled
  // and "could not read Username" when the address carries no token at all.
  // A credential helper that answers instead gives "Authentication failed" or
  // GitHub's "Invalid username or token". Every phrase is long and specific,
  // so none can shadow the branches above.
  //
  // A STATUS NUMBER IS READ ONLY WHERE GIT OR HTTP PRINTS ONE (v3.99.2 audit).
  // The v3.0.16 rule above made the bare 401/403 a word match (\b), but a word
  // match still fires on git's own counts and on names: "remote: Enumerating
  // objects: 401, done.", "Resolving deltas: 100% (403/403)", a repository
  // called notes-401, a folder called "Course 401" in the --git-dir path. Each
  // of those turned an unrelated failure into "replace your token", and that
  // sentence opens the Replace token panel. Measured with git 2.48.1: curl's
  // refusal is "The requested URL returned error: 401" (or 403); HTTP/2 and
  // proxies print "HTTP 401" / "401 Unauthorized" / "403 Forbidden". Only
  // those shapes count (AUTH_STATUS below), and the ordering note above still
  // holds: every phrase is long enough that a SHA or a path cannot form it.
  if (msg.includes('could not read password') || msg.includes('could not read username') ||
      msg.includes('terminal prompts disabled') || msg.includes('authentication failed') ||
      msg.includes('invalid username or token') || authStatus(msg) === 401) {
    return {
      error: 'GitHub did not accept the GitHub token saved for Backup. It has most likely expired or been deleted. ' +
             'Nothing was lost: your changes are still on this computer. Replace it in ' +
             'Setup › GitHub access.',
      code: 'sync-token-rejected',
    };
  }
  // A 403 is a token GitHub knows but that may not write here: the scope
  // advice is the useful part, so the sentence is the one this branch always had.
  if (authStatus(msg) === 403 || msg.includes('permission to ') && msg.includes(' denied to ')) {
    return {
      error: 'GitHub did not accept the GitHub token. For a fine-grained token, make sure it has ' +
             '"Contents: Read and write" on the repo; for a classic token, make sure ' +
             'it has the "repo" scope. Also check the token hasn\'t expired.',
      code: 'sync-token-no-access',
    };
  }
  if (msg.includes('repository not found') || msg.includes('does not exist') ||
      msg.includes('not found')) {
    return { error: 'Repository not found. Check the URL — it must be a private repo you own.', code: 'sync-repo-not-found' };
  }
  if (msg.includes('could not resolve host') || msg.includes('connection refused') ||
      msg.includes('unable to access')) {
    return { error: 'Cannot reach GitHub. Check your internet connection and try again.', code: 'sync-offline' };
  }
  if (msg.includes('non-fast-forward') || msg.includes('rejected')) {
    // NAMES AN ACTION, NOT A PLACE. The previous wording was 'Click "Pull
    // only" first (under Advanced), then sync again' and that was its own
    // defect, found by a user who followed it into a data loss. "(under
    // Advanced)" described the pre-redesign shell's layout (that shell,
    // reachable at /old, was deleted in v3.41.0 — /old now just redirects
    // to /) — /next puts Push only / Pull only at the top level of the Sync
    // view — and on the CONNECT screen neither control exists at all, so a
    // user reading it there reached for the only other thing on the screen,
    // which overwrote their files. setup() now raises its own
    // connect-specific refusal ('remote-not-empty') before this branch can
    // be reached from that screen; this wording is for the configured
    // screen, where "pull first" is genuinely the next step.
    return { error: 'GitHub has changes you don\'t have locally. Press Back up now to bring them in, then try again.', code: 'sync-remote-ahead' };
  }
  if (msg.includes('nothing to commit')) {
    return NOT_AN_ERROR;
  }
  return null;
}

// ── Config ────────────────────────────────────────────────────────────────────

async function saveConfig(repoUrl, token, gitDir = null) {
  // v3.0.1-beta.20: atomic + 0600 — .sync-config.json holds the GitHub PAT, so
  // it must not be world-readable, and a kill mid-write must not lose the token.
  //
  // v3.32.0: `gitDir` is written ONLY when this install adopted another
  // install's sync repo (see setup()). It is OMITTED — not written as null —
  // in the ordinary case, so a config file produced by this version against a
  // normal install is byte-identical to one produced by every version before
  // it, and configuredGitDir() reads absent and null identically anyway.
  const payload = gitDir ? { repoUrl, token, gitDir } : { repoUrl, token };
  await writeFileAtomic(currentConfigFile(), JSON.stringify(payload, null, 2), { mode: 0o600 });
}

async function loadConfig() {
  if (!existsSync(currentConfigFile())) return null;
  try { return JSON.parse(await readFile(currentConfigFile(), 'utf8')); } catch { return null; }
}

// ── Record files keep both computers' records (2026-11-14) ───────────────────
//
// `-X theirs` silently dropped this computer's line whenever both computers had
// appended to the same record file (`.raw-manifest.jsonl`, Health dismissals,
// log.md, working-state journals). sync-records.js holds the reasons, the merge
// and why git's `merge=union` was rejected. This runs AFTER git's merge: for each
// record file BOTH parents changed since the merge base, it recomputes the file
// from the three committed versions and commits the result as a new commit on
// top (nothing is amended, nothing pushed is rewritten). A fast-forward has
// nothing to reconcile. Wiki pages and index.md are never touched here.

/** A committed file's exact bytes, or null when that revision has no such file. */
async function showBlob(rev, p, opts) {
  try {
    const { stdout } = await gitArgv(['show', `${rev}:${p}`], { ...opts, raw: true });
    return stdout;
  } catch { return null; }
}

/**
 * What `rev` holds that `base` did not: Map<path, blob id or null (deleted)>,
 * one git process (I4: never a process per file). No base: every file of rev.
 */
async function blobChanges(base, rev, opts) {
  const out = new Map();
  if (!base) {
    const { stdout } = await gitArgv(['ls-tree', '-r', '-z', rev], opts);
    for (const e of stdout.split('\0').filter(Boolean)) { const m = /^\d+ blob ([0-9a-f]+)\t(.*)$/s.exec(e); if (m) out.set(m[2], m[1]); }
    return out;
  }
  const { stdout } = await gitArgv(['diff', '--raw', '-z', '--no-renames', '--no-abbrev', base, rev], opts);
  const f = stdout.split('\0');
  for (let i = 0; i + 1 < f.length; i += 2) {
    const m = /^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) \w/.exec(f[i]);
    if (!m) break;
    out.set(f[i + 1], /^0+$/.test(m[1]) ? null : m[1]);
  }
  return out;
}
/** The bytes of many blobs in ONE git process: Map<id, Buffer>. */
async function readBlobs(ids, opts) {
  const want = [...new Set(ids.filter(Boolean))];
  const out = new Map();
  if (!want.length) return out;
  const { stdout } = await gitArgv(['cat-file', '--batch'], { ...opts, raw: true, input: want.join('\n') + '\n' });
  let at = 0;
  while (at < stdout.length) {
    const nl = stdout.indexOf(10, at);
    if (nl < 0) break;
    const head = stdout.toString('utf8', at, nl).split(' ');
    if (head[1] !== 'blob') { at = nl + 1; continue; }
    const size = parseInt(head[2], 10);
    out.set(head[0], stdout.subarray(nl + 1, nl + 1 + size));
    at = nl + 1 + size + 1;
  }
  return out;
}
/**
 * Paths whose working-tree file is NOT what HEAD holds, as git sees it (I3:
 * line-ending filters applied, so a CRLF folder over LF blobs is not
 * "changed"). One git process.
 */
async function dirtyPaths(opts) {
  const { stdout } = await gitArgv(['status', '--porcelain', '-z', '--untracked-files=no', '--no-renames'], opts);
  const out = new Set();
  for (const e of stdout.split('\0').filter(Boolean)) out.add(e.slice(3));
  return out;
}

async function changedSince(base, rev, opts) {
  const args = base
    ? ['diff', '--name-only', '-z', '--no-renames', base, rev]
    : ['ls-tree', '-r', '-z', '--name-only', rev];
  const { stdout } = await gitArgv(args, opts);
  return new Set(stdout.split('\0').filter(Boolean));
}

/**
 * THE SETTLE STEP after every merge (v4.20.0, the Backup repair). One step, run
 * on the merge commit at HEAD, before anything is committed on top of it:
 *
 *  · RECORD files (sync-records.js) both parents changed are re-merged as sets
 *    of records, so neither computer's line is dropped. `project.json` is
 *    merged key by key (and its `team` by team-merge.js).
 *  · A PAIR file (`state/[<project>/]<scope>/<machine>/current.md`, a task's
 *    short handoff beside it) has one writer, so the LATER SAVE stands, by the
 *    time saved in the file: git's side preference must never put an older
 *    handoff over a newer one (a rename on both computers, a work stream put
 *    back from the Trash, a copied install). Equal or unreadable: this
 *    computer's own pair keeps ours, another computer's keeps theirs.
 *  · ANY OTHER FILE both computers changed in the same place (a brief, a
 *    foundation document, a wiki page, index.md): git's answer stands, and
 *    the text it replaced is kept beside it, `<file>.kept-<machine>-<time>`
 *    (not `.md`, so never a page in the wiki or its graph), and the backup
 *    says so in one sentence.
 *  · A commit on the other side signed with THIS install's id means two
 *    computers back up under one identity (a copied install): said, once.
 *
 * Returns { records, pairs, kept, sharedIdentity }. `preMergeHead` as before:
 * the HEAD this sync's merge started from (a merge whose first parent is
 * anything else is left alone); `null` settles whatever merge HEAD is (the
 * self-heal at the start of pull(), and a stopped merge a press finishes).
 * `opts.favor` is the side git preferred ('theirs' for pull, 'ours' for the
 * first connect), so the kept copy is the side that lost.
 *
 * A file is written only when it still holds exactly what the merge committed:
 * work that is not in git yet is never overwritten.
 */
const PAIR_FILE_RE = /^(?:current\.md|task-[^/]+\.md|workers\.json)$/;
/** The pair a synced path belongs to, or null. */
export function pairFileOf(p) {
  const s = typeof p === 'string' ? p.split('/') : [];
  if ((s.length !== 5 && s.length !== 6) || s[1] !== 'state' || !PAIR_FILE_RE.test(s[s.length - 1])) return null;
  const scope = s[s.length - 3]; const machine = s[s.length - 2];
  if (scope === 'foundations' || machine === 'foundations' || s.some((x) => !x || x === '.' || x === '..')) return null;
  return { scope, machine, ...(s[s.length - 1] === WORKERS_FILENAME ? { workers: true } : {}) };
}
/**
 * The time a pair file says it was saved, in ms, or null: from the handoff's
 * provenance line (`_Machine: … · Saved: <time> …_`) or a task handoff's
 * front matter (`saved: <time>`), never from free text such as the headline.
 */
export function savedTimeOf(buf) {
  const t0 = Buffer.isBuffer(buf) ? buf.toString('utf8', 0, 8192) : String(buf || '');
  const m = /^_Machine: [^\n]*?· Saved: (\d{4}-\d\d-\d\dT[0-9:.]+Z)/m.exec(t0)
    || /^---\n(?:[^\n]*\n){0,8}?saved: (\d{4}-\d\d-\d\dT[0-9:.]+Z)\n/.exec(t0);
  const t = m ? Date.parse(m[1]) : NaN;
  return Number.isFinite(t) ? t : null;
}
/** Of two versions of one pair file, the later save. `ownPair`: a tie keeps ours. */
export function laterSave(ours, theirs, ownPair) {
  const a = savedTimeOf(ours); const b = savedTimeOf(theirs);
  if (a !== null && b !== null && a !== b) return a > b ? ours : theirs;
  return ownPair ? ours : theirs;
}
function inspectWorkersBuffer(buf) {
  const text = Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf ?? '');
  const res = validateWorkersFile(text);
  if (res.ok) return { readable: true, v: res.file.v, savedMs: parseIsoMs(res.file.saved) };
  if (res.newer) {
    let savedMs = null;
    try {
      const obj = JSON.parse(text);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) savedMs = parseIsoMs(obj.saved);
    } catch { /* ignore */ }
    return { readable: true, v: res.v, savedMs };
  }
  return { readable: false, v: null, savedMs: null };
}
/**
 * Of two versions of one `workers.json`, the winner kept WHOLE (never spliced,
 * never a `.kept-*` copy): readable over damaged, newer format `v` over older,
 * later `saved` over earlier; tie keeps ours for ownPair else theirs.
 */
export function laterWorkers(ours, theirs, ownPair) {
  const a = inspectWorkersBuffer(ours);
  const b = inspectWorkersBuffer(theirs);
  if (a.readable !== b.readable) return a.readable ? ours : theirs;
  if (!a.readable && !b.readable) return ownPair ? ours : theirs;
  if (a.v !== b.v) return a.v > b.v ? ours : theirs;
  if (a.savedMs !== null && b.savedMs !== null && a.savedMs !== b.savedMs) {
    return a.savedMs > b.savedMs ? ours : theirs;
  }
  if (a.savedMs !== null && b.savedMs === null) return ours;
  if (a.savedMs === null && b.savedMs !== null) return theirs;
  return ownPair ? ours : theirs;
}
/** Files the settle step never keeps a copy of: one writer, or app bookkeeping. */
function keptCopyApplies(p) {
  return !/^\.curator\//.test(p) && !isHygieneJunkPath(p) && !/\.kept-[^/]*$/.test(p) && p !== '.gitignore' && !pairFileOf(p)?.workers;
}
/** One computer's Claude & ChatGPT settings (cloud-config.js). */
const CLOUD_SETTINGS_RE = /^\.curator\/cloud\/[0-9a-f]{4,16}\.json$/;
/**
 * Of two versions of one computer's Claude & ChatGPT settings, the later (`at`; its
 * writer never goes back in time). They reach GitHub by themselves
 * (sendCloudSettings), so a computer meets its own earlier file there, and git's
 * preference would send a domain again that the person has unticked. Equal: ours.
 */
export function laterSettings(ours, theirs) {
  const at = (b) => { try { return Date.parse(JSON.parse(b.toString('utf8')).at); } catch { return NaN; } };
  const a = at(ours); const b = at(theirs);
  return Number.isNaN(a) ? theirs : b > a ? theirs : ours;
}
/** Did both sides change the same lines (git merge-file reports a conflict)? */
async function bothChangedSameLines(base, ours, theirs, opts) {
  const dir = await mkdtemp(path.join(tmpdir(), 'curator-settle-'));
  try {
    const [b, o, t] = ['base', 'ours', 'theirs'].map((n) => path.join(dir, n));
    await writeFileAtomic(b, base || Buffer.alloc(0)); await writeFileAtomic(o, ours); await writeFileAtomic(t, theirs);
    const r = await gitArgv(['merge-file', '-p', '-q', o, b, t], { ...opts, okCodes: Array.from({ length: 255 }, (_, i) => i + 1) });
    return r.code !== 0;
  } catch { return true; } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
/**
 * N6: git paired a file one side deleted with an identical file it added
 * elsewhere (a "rename") and carried the other side's change of the old file
 * into the new one: a decision of a deleted project landed in a new project
 * that only shares the skeleton text. Unless it is the app's own project
 * rename (the new project names the old one in `formerNames`), it is put back
 * as if git had guessed nothing: the new file as the renaming side made it,
 * the old file as the side that changed it (a change is never dropped).
 * `renamer`: the side that moved; `changer`: the other; `changed`: what the
 * changer changed since `base`. Returns the old paths put back.
 */
async function undoRenameGuesses(renames, renamer, changer, changed, written, dirty, opts, baseFiles = new Map(), renamerChanges = new Map(), dayGuesses = []) {
  const undone = [];
  // Round three R4: a project renamed by a computer that writes no
  // `formerNames` (v4.19.0): EVERY file of the old project that the renamer
  // removed went to the new project under the same name. A delete and a new
  // project leaves the old project's own files behind as deletions.
  const moved = new Map();
  const wholeMove = (d, x, y) => {
    const k = `${d}/${x}>${y}`;
    if (!moved.has(k)) {
      const pre = `${d}/state/${x}/`;
      let all = false; let pairMoved = false;
      for (const f of baseFiles.keys()) {
        if (!f.startsWith(pre) || renamerChanges.get(f) !== null || dayFileOf(f)) continue;   // day files read alike: git may pair two of them wrongly
        if (renames.get(f) !== `${d}/state/${y}/${f.slice(pre.length)}`) { all = false; break; }
        all = true;
        if (pairFileOf(f) || /\/journal\.jsonl$/.test(f)) pairMoved = true;
      }
      // Third audit T1: at least one handoff moved too. A fresh project is
      // only skeleton text, so a delete-and-create of one that has no handoff
      // would otherwise read as a rename; a project somebody worked in has one.
      moved.set(k, all && pairMoved);
    }
    return moved.get(k);
  };
  for (const [from, to] of renames) {
    if (!changed.get(from)) continue;
    // ONLY the N6 case (AUDIT420-2 B1): two different projects of ONE
    // domain's state/. A domain renamed, a page moved, anything else git
    // calls a rename is the other computer's real move: git's carry stands.
    const a = /^([^/]+)\/state\/([^/]+)\//.exec(from); const b = /^([^/]+)\/state\/([^/]+)\//.exec(to);
    if (!(a && b && a[1] === b[1] && a[2] !== b[2])) continue;
    // The domain's own day files: no project was ever renamed to or from it, so a move there is git's guess (settleHandoffs).
    if (a[2] === 'handoffs' || b[2] === 'handoffs') { if (dayFileOf(from)) dayGuesses.push(from); continue; }
    if (wholeMove(a[1], a[2], b[2])) continue;
    try {
      const meta = JSON.parse((await showBlob(renamer, `${b[1]}/state/${b[2]}/project.json`, opts)).toString('utf8'));
      if (Array.isArray(meta.formerNames) && meta.formerNames.includes(a[2])) continue;   // the app's rename: git's carry is right
    } catch { /* no claim: a guess */ }
    if (dayFileOf(from)) { dayGuesses.push(from); continue; }   // settleHandoffs puts it right
    const newText = await showBlob(renamer, to, opts);
    const oldText = await showBlob(changer, from, opts);
    const committed = await showBlob('HEAD', to, opts);
    if (newText === null || oldText === null || committed === null || committed.equals(newText)) continue;
    if (dirty.has(to) || !existsSync(path.join(getDomainsDir(), to)) || existsSync(path.join(getDomainsDir(), from))) continue;
    await writeFileAtomic(path.join(getDomainsDir(), to), newText);
    await mkdir(path.dirname(path.join(getDomainsDir(), from)), { recursive: true });
    await writeFileAtomic(path.join(getDomainsDir(), from), oldText);
    written.push(to, from);
    undone.push(from);
  }
  return undone;
}

/** Files git counts as renamed from `base` to `rev` (its own detection): Map<from, to>. One git process. */
async function renamesSince(base, rev, opts) {
  const out = new Map();
  try {
    const f = (await gitArgv(['diff', '-M', '--name-status', '-z', '--diff-filter=R', base, rev], opts)).stdout.split('\0');
    for (let i = 0; i + 2 < f.length; i += 3) { if (!/^R/.test(f[i])) break; out.set(f[i + 1], f[i + 2]); }
  } catch { /* none */ }
  return out;
}
/** The names of the kept copies beside `abs`. */
async function keptCopiesOf(abs) {
  const pre = path.basename(abs) + '.kept-';
  try { return (await readdir(path.dirname(abs))).filter((n) => n.startsWith(pre)); } catch { return []; }
}
/** Is `lost` already kept beside `abs` (any `<name>.kept-…` with the same bytes)? */
async function keptAlready(abs, lost) {
  const dir = path.dirname(abs); const pre = path.basename(abs) + '.kept-';
  let names = [];
  try { names = (await readdir(dir)).filter((n) => n.startsWith(pre)); } catch { return false; }
  for (const n of names) { try { if ((await readFile(path.join(dir, n))).equals(lost)) return true; } catch { /* unreadable: not it */ } }
  return false;
}
const keptStamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
/**
 * A free name for a kept copy of `p`. `here`: one that Backup never sends
 * (KEPT_HERE_MARK). A file name holds 255 bytes, and an original's own name can
 * be nearly that long: then the copy's is cut, the mark and the time never.
 */
async function freeKeptName(p, { here, me }) {
  const dir = p.slice(0, p.lastIndexOf('/') + 1);
  const end = `${here ? KEPT_HERE_MARK : '.kept-'}${(me || 'this-computer').slice(0, 40)}-${keptStamp()}`;
  const own = [...p.slice(dir.length)];
  while (Buffer.byteLength(own.join('') + end) > 250) own.pop();
  for (let n = 1; ; n++) {
    const copy = `${dir}${own.join('')}${end}${n === 1 ? '' : `-${n}`}`;
    try { await lstat(path.join(getDomainsDir(), copy)); } catch (err) {
      if (err && err.code === 'ENOENT') return copy;
      throw err;
    }
  }
}

// ── Files Backup leaves out, met by the same name on GitHub (v4.22.0) ───────
//
// `raw/`, key-shaped files and the person's own ignore rules are ignored by
// git, and git replaces an ignored file during a merge without a word (it
// refuses for any other untracked file; `--no-overwrite-ignore` holds for a
// fast-forward only, measured on 2.48.1). The Curator never sends such files,
// but a brain built elsewhere may track them, and the ones here exist nowhere
// else. So before each merge this computer's file is copied beside itself.
//
// NOT "never check out GitHub's raw/": a brain built elsewhere keeps its
// originals there, and its second computer would silently lack them (or, with
// the paths left out of the index, delete them from GitHub at the next push).
//
// COST: the lists are the ones the deletion guard has just read, the bytes are
// hashed in this process, so there is no git process here, and nothing at all
// when nothing is coming in. (Two rare exceptions, each one process: a folder
// was renamed here; a folder stands where GitHub has a path.)

/** What stands at `abs`, as git would name its bytes. A link is its target text. Streams: originals can be large. */
async function fileIdentity(abs, idLength = 40) {
  const st = await lstat(abs);
  const hash = createHash(idLength === 64 ? 'sha256' : 'sha1');
  if (st.isSymbolicLink()) {
    const target = Buffer.from(await readlink(abs));
    return { id: hash.update(`blob ${target.length}\0`).update(target).digest('hex'), link: true };
  }
  hash.update(`blob ${st.size}\0`);
  for await (const chunk of createReadStream(abs)) hash.update(chunk);
  return { id: hash.digest('hex'), link: false };
}
const sameIdentity = (a, b) => a.id === b.id && a.link === b.link;

/** Copy a file, or a link as a link. A clone where the disk can do one, so it takes no space; a failed copy leaves nothing. */
async function copyFileOrLink(from, to) {
  await unlink(to).catch(() => {});
  try {
    if ((await lstat(from)).isSymbolicLink()) await symlink(await readlink(from), to);
    else await copyFile(from, to, fsConstants.COPYFILE_FICLONE);
  } catch (err) {
    await unlink(to).catch(() => {});
    throw err;
  }
}

/** Does this folder hold a file git does not track? Our own housekeeping files do not count. */
async function holdsUntracked(rel, index) {
  for (const e of await readdir(path.join(getDomainsDir(), rel), { withFileTypes: true })) {
    const child = `${rel}/${e.name}`;
    if (e.isDirectory()) { if (await holdsUntracked(child, index)) return true; }
    else if (!index.has(child) && !isDisposable(child)) return true;
  }
  return false;
}
/** Bookkeeping nobody wrote. Not isHygieneJunkPath: an `Untitled.md` or a `.base` can hold a person's text. */
const isDisposable = (p) => /(^|\/)(\.DS_Store|\.write-lock|\.obsidian\/workspace\.json)$/.test(p);

/**
 * Where a file GitHub added under a folder that was RENAMED HERE will land:
 * git follows the rename, so `dom/plan.key` arrives as `new-dom/plan.key`.
 * Map<path on GitHub, [paths it may land at]>. Asked only when a folder that
 * held files is gone from this side.
 */
async function landingsAfterRename(incoming, trees, gitDir) {
  const out = new Map();
  const dirsOf = (p) => { const s = p.split('/'); return s.slice(1).map((_, i) => s.slice(0, i + 1).join('/')); };
  const had = new Set(); const have = new Set();
  for (const p of trees.base.keys()) for (const d of dirsOf(p)) had.add(d);
  for (const p of trees.index.keys()) for (const d of dirsOf(p)) have.add(d);
  const gone = incoming.filter((p) => dirsOf(p).some((d) => had.has(d) && !have.has(d)));
  if (!gone.length) return out;
  const moves = new Set();
  for (const [from, to] of await renamesSince(trees.baseCommit, 'HEAD', { gitDir })) {
    // Every folder pair this one move is evidence for: strip the common ending.
    const a = from.split('/'); const b = to.split('/');
    a.pop(); b.pop();
    for (;;) {
      moves.add(`${a.join('/')}\0${b.join('/')}`);
      if (!a.length || !b.length || a[a.length - 1] !== b[b.length - 1]) break;
      a.pop(); b.pop();
    }
  }
  for (const p of gone) {
    const at = [];
    for (const m of moves) {
      const [from, to] = m.split('\0');
      if (from && p.startsWith(`${from}/`)) at.push(to ? `${to}${p.slice(from.length)}` : p.slice(from.length + 1));
    }
    if (at.length) out.set(p, at);
  }
  return out;
}

/** The sentence when a copy cannot be made. Data, like mergeRefusedMessage. */
export function keepFailedMessage(p) {
  return `This backup stopped before changing anything: GitHub also holds “${p}”, with other content, and this computer’s copy could not be kept beside it (the disk may be full, or another app may have the file open). Make room or close that app, then press Back up now.`;
}

/**
 * Run `merge` (which brings `remote` in) without losing a file here that git
 * does not track. `trees` = { base, remote, index, baseCommit }: path → blob id,
 * `base` empty for unrelated histories. Before: every incoming path that stands
 * here, is not tracked here and differs in bytes is copied to
 * `<file>.kept-here-…`. After: a copy GitHub's file turned out to equal is
 * removed (git may write other line endings than it stores, so only what it
 * WROTE tells). A merge that fails is put back by git without these files, so
 * they are put back from their copies.
 * Returns { value: what `merge` returned, kept: [{ path, copy, earlier, here }] }.
 */
async function mergeKeepingUntracked(trees, remote, merge, { gitDir } = {}) {
  if (!trees || trees.baseCommit === remote) return { value: await merge(), kept: [] };
  const git_ = merge; merge = () => holdingDays(trees, gitDir || currentGitDir(), git_);
  const root = getDomainsDir();
  const abs = (rel) => path.join(root, rel);
  const { base, remote: theirs, index } = trees;
  const incoming = [];
  for (const [p, id] of theirs) if (!index.has(p) && base.get(p) !== id && !isDisposable(p)) incoming.push(p);
  if (!incoming.length) return { value: await merge(), kept: [] };

  const landings = await landingsAfterRename(incoming, trees, gitDir);
  let me = null;
  try { me = machineId(); } catch { /* the copy says "this-computer" */ }
  let spelled = null;   // tracked paths by their case- and accent-folded name
  const fold = (p) => p.normalize('NFC').toLowerCase();
  const listing = new Map();   // folder → names, read once however many files it holds
  const copiesBeside = async (rel) => {
    const dir = path.posix.dirname(rel);
    if (!listing.has(dir)) listing.set(dir, (await readdir(abs(dir)).catch(() => [])).filter((n) => n.includes('.kept-')));
    const pre = `${path.posix.basename(rel)}.kept-`;
    return listing.get(dir).filter((n) => n.startsWith(pre)).map((n) => (dir === '.' ? n : `${dir}/${n}`));
  };

  const entries = [];   // { path, copy, made, earlier, putBack }
  // A run that was stopped after its copies: GitHub's file is already in place,
  // or was taken away again. This run finishes it, so this run says it.
  const fromStoppedRun = async (rel, putBack) => {
    const before = (await copiesBeside(rel)).filter(isKeptHere).sort();
    if (before.length) entries.push({ path: rel, copy: before[before.length - 1], made: false, earlier: before.length - 1, putBack });
  };
  const undoCopies = async () => { for (const e of entries) if (e.made) await unlink(abs(e.copy)).catch(() => {}); };
  const seen = new Set();
  let at = '';
  try {
    for (const p of incoming) {
      const id = theirs.get(p);
      for (const rel of [p, ...(landings.get(p) || [])]) {
        if (seen.has(rel) || (rel !== p && index.has(rel))) continue;
        seen.add(rel);
        at = rel;
        const local = localPathState(root, rel);
        if (local.state === 'absent') { if (rel === p) await fromStoppedRun(rel, true); continue; }
        if (local.state === 'unknown') throw new Error('unreadable');
        if (local.state === 'blocked') {
          // A file or link here where GitHub has a folder. Tracked: git's own
          // conflict. Untracked: git would remove it to make room.
          if (index.has(local.at)) continue;
          throw mergeRefusal([local.at]);
        }
        if (local.st.isDirectory()) {
          if (!(await holdsUntracked(rel, index))) continue;
          const { stdout } = await gitArgv(['--literal-pathspecs', 'ls-tree', remote, '--', p], { gitDir });
          if (/^160000 /.test(stdout)) continue;   // a repository of its own: git leaves the folder alone
          throw mergeRefusal([rel]);
        }
        const now = await fileIdentity(abs(rel), id.length);
        if (now.id === id) { await fromStoppedRun(rel, false); continue; }   // GitHub's bytes already
        if (now.id === base.get(p)) continue;                              // the text both had: nothing of this computer's
        // `Paper.md` here, `paper.md` there, one file on this disk: tracked after all.
        if (!spelled) { spelled = new Map(); for (const q of index.keys()) spelled.set(fold(q), q); }
        const twin = spelled.get(fold(rel));
        if (twin && isSameFile(abs(twin), abs(rel))) continue;

        const beside = await copiesBeside(rel);
        let copy = null;
        for (const c of beside) {
          const k = await fileIdentity(abs(c), id.length).catch(() => null);
          if (k && sameIdentity(k, now)) { copy = c; break; }
        }
        const made = !copy;
        if (made) {
          copy = await freeKeptName(rel, { here: true, me });
          await copyFileOrLink(abs(rel), abs(copy));
          listing.get(path.posix.dirname(rel)).push(path.posix.basename(copy));
        }
        entries.push({ path: rel, copy, made, earlier: beside.length - (made ? 0 : 1), putBack: true });
      }
    }
  } catch (err) {
    await undoCopies();
    if (err && err.curatorSyncCode) throw err;
    throw refusal('sync-merge-refused', keepFailedMessage(at), { paths: [at], cause: scrubPaths(String((err && err.message) || err)).slice(0, 300) });
  }

  const sameNow = async (e) => {
    try { return sameIdentity(await fileIdentity(abs(e.path)), await fileIdentity(abs(e.copy))); } catch { return false; }
  };
  let value;
  try { value = await merge(); } catch (err) {
    // Still stopped (git could not put it back): the copies stay, nothing more is touched.
    if (!mergeInProgress()) {
      for (const e of entries) {
        try {
          if (e.putBack && !(await sameNow(e))) { await mkdir(path.dirname(abs(e.path)), { recursive: true }); await copyFileOrLink(abs(e.copy), abs(e.path)); }
          if (e.made) await unlink(abs(e.copy));
        } catch { /* the copy stays beside it */ }
      }
    }
    throw err;
  }
  const kept = [];
  for (const e of entries) {
    if (await sameNow(e)) { if (e.made) await unlink(abs(e.copy)).catch(() => {}); continue; }
    kept.push({ path: e.path, copy: e.copy, earlier: e.earlier, here: true });
  }
  return { value, kept };
}
/**
 * Run `merge` while this computer's own day files that it may exchange are held (handoff-files.js): a save an agent makes
 * while git writes is added to the file git put there. Nothing is held when no such file is coming in.
 */
async function holdingDays({ base, remote, index }, gitDir, merge) {
  let me = null;
  try { me = machineId(); } catch { return merge(); }
  const mine = (p) => { if (!p.includes('/handoffs/')) return null; const d = dayFileOf(p); return d && d.machine === me ? p.slice(p.lastIndexOf('/') + 1) : null; };
  // By name: the project or the domain may be renamed on either side.
  const names = new Set(); const added = [];
  for (const [p, id] of remote) { const n = mine(p); if (n && base.get(p) !== id && index.get(p) !== id) { names.add(n); if (!base.has(p) && !index.has(p)) added.push([n, p]); } }
  for (const p of base.keys()) { const n = mine(p); if (n && !remote.has(p)) names.add(n); }
  if (!names.size) return merge();
  const files = [...index.keys()].map((p) => [mine(p), p]).filter(([n]) => n && names.has(n));
  const one = (l, n) => { const m = l.filter(([x]) => x === n); return m.length === 1 ? m[0][1] : null; };
  const leaving = files.filter(([, p]) => !remote.has(p));
  const held = await holdDays(gitDir, getDomainsDir(), files.map(([n, p]) => ({ file: p, to: one(leaving, n) === p ? one(added, n) : null })));
  try { return await merge(); } finally { await releaseDays(gitDir, getDomainsDir(), held); }
}
function isSameFile(a, b) {
  try {
    const x = lstatSync(a, { bigint: true }); const y = lstatSync(b, { bigint: true });
    return x.ino === y.ino && x.dev === y.dev;
  } catch { return false; }
}

/**
 * THE DAY FILES of a merge (v4.24.1, handoff-format.js). For them the answer never depends on what git made of two
 * versions: each file gets what its own three sides say (mergeHandoffFile), also when one side deleted it (git keeps the
 * changed side whole, and a deleted text would come back) and when git took one day for another that reads like it.
 *
 *   · A file git moved keeps its pair only with its own name (a project or a domain that was renamed); `undone`: the
 *     moves the rename step has just found to be guesses.
 *   · A save made after a stopped merge, or while this runs, is in the file and in none of the sides: it stays.
 *   · After a stopped merge the person's own work since counts too: `stood` is the tree git left at the stop, and what
 *     was deleted, cut or blacked out between it and the commit is taken out of the answer as well.
 *   · A file of such a name without a save on any side is a person's own notes: put into `notes`, for the general rule.
 * → the paths written (or removed). Costs nothing while no day file was changed on both sides or renamed.
 */
async function settleHandoffs({ base, ours, mine, other, renT, renO, undone, baseAll, finished, stood, taken, notes, opts }) {
  const day = (p) => dayFileOf(p) !== null;
  const nameOf = (p) => p.slice(p.lastIndexOf('/') + 1);
  const moves = [...renT].map(([from, to]) => ({ from, to, changer: mine, mover: other, too: renO.get(from) })).concat([...renO].map(([from, to]) => ({ from, to, changer: other, mover: mine, too: renT.get(from) }))).filter((m) => day(m.from) || day(m.to));
  const paths = [...new Set([...mine.keys(), ...other.keys()].filter(day))];
  if (!moves.length && !paths.some((p) => mine.has(p) && other.has(p) && mine.get(p) !== other.get(p))) return [];
  const baseIds = await baseAll();
  const head = await blobChanges(ours, 'HEAD', opts);
  const oursAll = await blobChanges('', ours, opts);
  const headId = (p) => (head.has(p) ? head.get(p) : oursAll.get(p) || null);
  const todo = []; const done = new Set();
  for (const m of moves) {
    if (!day(m.from) || !day(m.to) || nameOf(m.from) !== nameOf(m.to) || undone.includes(m.from) || !m.changer.has(m.from)) continue;
    if (done.has(m.to)) continue;                    // both sides moved it there: once is enough
    done.add(m.from); done.add(m.to);
    // Gone under the old name on the other side as well: deleted there, or moved too. Two new names: both files stay.
    if (m.too && m.too !== m.to) { done.add(m.too); continue; }
    todo.push({ p: m.to, b: baseIds.get(m.from) || null, x: m.too ? m.changer.get(m.to) || null : m.changer.get(m.from), y: m.mover.get(m.to) || null, merge: true });
  }
  for (const p of paths) {
    if (done.has(p)) continue;
    const b = baseIds.get(p) || null;
    const x = mine.has(p) ? mine.get(p) : b; const y = other.has(p) ? other.get(p) : b;
    if (x === y) continue;
    const merge = x !== b && y !== b;
    const want = x === b ? y : x;
    // One side alone changed it. Only a guess of git's can have made something else of it; a file that is not under its
    // name went with its folder (a project renamed on the other side).
    if (!merge && (headId(p) === want || headId(p) === null)) continue;
    todo.push({ p, b, x, y, want, merge });
  }
  if (!todo.length) return [];
  let stoodIds = null;
  if (finished && stood) { try { stoodIds = await blobChanges('', stood, opts); } catch { /* git no longer has it */ } }
  const blobs = await readBlobs(todo.flatMap((t) => [t.b, t.x, t.y, headId(t.p), stoodIds && stoodIds.get(t.p)]), opts);
  const of = (id) => (id ? blobs.get(id) || null : null);
  const out = [];
  for (const t of todo) {
    const sides = [of(t.b), of(t.x), of(t.y)];
    if (t.merge && !sides.some((s) => s && splitDay(s.toString('latin1')).blocks.length)) { notes.add(t.p); continue; }
    let want = t.merge ? mergeHandoffFile(...sides) : of(t.want);
    const committed = of(headId(t.p));
    const was = (stoodIds && stoodIds.get(t.p)) || null;
    if (stoodIds && (!was || of(was))) {
      if (was !== headId(t.p) && !taken.has(t.p)) want = mergeHandoffFile(of(was), want, committed);
    } else if (finished && committed) {
      // An older git left no such tree. Saved after the stop: of a time no side knows. (What git joined out of two texts of one save is nobody's.)
      const known = new Set(sides.flatMap((s) => (s ? splitDay(s.toString('latin1')).blocks.map((b) => b.at) : [])));
      const d = splitDay(committed.toString('latin1'));
      const later = d.blocks.filter((b) => !known.has(b.at)).map((b) => b.raw).join('\n');
      if (later) want = mergeHandoffFile(null, want, Buffer.from(`${want ? '' : d.pre}\n${later}`, 'latin1'));
    }
    const abs = path.join(getDomainsDir(), t.p);
    // `now` is what stands there: the commit's text, and what was saved or deleted since.
    const changed = await rewriteDay(abs, (now) => ((now === null ? committed === null : committed !== null && now.equals(committed)) ? want : mergeHandoffFile(committed, want, now)));
    if (changed || (want === null) !== (committed === null) || (want && !want.equals(committed))) out.push(t.p);
  }
  return out;
}

/**
 * First connect, "Merge, keep both" (v4.25.0): GitHub's lines about saves of Claude and ChatGPT come along, and by such a line the
 * person's server lets the save go. But `-X ours` can take its text out of a page both sides hold. So the pages these lines
 * name are looked at too: GitHub's text is kept beside a page that no longer has all of it. → their paths
 */
async function namedByNewLines(mine, other, opts) {
  const files = [...other.keys()].filter((p) => /^\.curator\/cloud-saves\/[^/]+\.jsonl$/i.test(p) && other.get(p) !== mine.get(p));
  if (!files.length) return new Set();
  const { readLedger } = await import('./cloud-ledger.js');
  const texts = await readBlobs(files.flatMap((p) => [mine.get(p), other.get(p)]), opts);
  const linesOf = (side) => files.flatMap((p) => readLedger(texts.get(side.get(p))?.toString('utf8')).lines);
  const known = new Set(linesOf(mine).map((l) => l.mark));
  return new Set(linesOf(other).filter((l) => !known.has(l.mark)).flatMap((l) => l.files));
}
/** The order of writing: what a save became, its kept lines, and last the line that says so (cloud-ledger.js, rule 5). */
const savesRank = (p) => (!p.startsWith('.curator/cloud-saves/') ? 0 : p.startsWith('.curator/cloud-saves/kept/') ? 1 : 2);
const holdsLines = (text, of) => { const has = new Set(rawLinesOf(text)); return rawLinesOf(of).every((l) => has.has(l)); };
const rawLinesOf = (b) => b.toString('utf8').split('\n').map((l) => l.trim()).filter(Boolean);

/**
 * project.json with the record of a start (v4.26.0), when HEAD is a stopped merge that a press finished: git's own text at the
 * stop, so that what was set since is known from what git joined. Asked of the merge itself, not only of this press: the
 * same merge is settled again by a later press, or by the other computer, and must not take an Undo back there.
 * → null (an ordinary merge), or (path) => Buffer|null
 */
async function textAtStop(ours, theirs, opts) {
  if (opts.finished !== true) {
    const { stdout } = await gitArgv(['log', '-1', '--format=%s', 'HEAD'], opts);
    if (!stdout.startsWith(FINISHED_SUBJECT)) return null;
  }
  let tree = opts.finished === true ? _settleNotes.stood : null;
  try {
    // An older git does not know this: then null, and mergeProjectSince() goes by the values.
    if (!tree) tree = /^[0-9a-f]{40,64}/.exec((await gitArgv(['merge-tree', '--write-tree', '--no-messages', '-X', 'theirs', ours, theirs], { ...opts, okCodes: [1] })).stdout)?.[0];
    const ids = tree ? await blobChanges('', tree, opts) : new Map();
    return async (p) => (ids.get(p) ? (await readBlobs([ids.get(p)], opts)).get(ids.get(p)) || null : null);
  } catch { return async () => null; }
}
const FINISHED_SUBJECT = 'Auto-save before sync';

async function settleMerge(preMergeHead, opts = {}) {
  const out = { records: [], pairs: [], settings: [], kept: [], renamesUndone: [], replaced: [], sharedIdentity: false };
  let ours; let theirs;
  try {
    ours = (await gitArgv(['rev-parse', '--verify', '-q', 'HEAD^1'], opts)).stdout.trim();
    theirs = (await gitArgv(['rev-parse', '--verify', '-q', 'HEAD^2'], opts)).stdout.trim();
  } catch { return out; }
  if (!ours || !theirs) return out;
  if (preMergeHead !== null && ours !== preMergeHead) return out;
  let base = '';
  try { base = (await gitArgv(['merge-base', ours, theirs], opts)).stdout.trim(); } catch { /* unrelated histories */ }

  const favorTheirs = opts.favor !== 'ours';
  let me = null;
  try { me = machineId(); } catch { /* no own pair: ties keep theirs */ }
  const mine = await blobChanges(base, ours, opts);
  const other = await blobChanges(base, theirs, opts);
  const dirty = await dirtyPaths(opts);
  const written = [];
  let baseKept = null;
  const baseAll = async () => {
    if (!baseKept) { try { baseKept = base ? await blobChanges('', base, opts) : new Map(); } catch { baseKept = new Map(); } }
    return baseKept;
  };
  const renT = base ? await renamesSince(base, theirs, opts) : new Map();
  const renO = base ? await renamesSince(base, ours, opts) : new Map();
  const dayGuesses = [];
  if (base && !opts.recordsOnly) {
    out.renamesUndone = [
      ...await undoRenameGuesses(renT, theirs, ours, mine, written, dirty, opts, await baseAll(), other, dayGuesses),
      ...await undoRenameGuesses(renO, ours, theirs, other, written, dirty, opts, await baseAll(), mine, dayGuesses),
    ];
  }
  // v4.24.1: the day files of kept handoffs have a rule of their own; the rest of this step does not see them.
  const notes = new Set();
  const days = await settleHandoffs({ base, ours, mine, other, renT, renO, undone: dayGuesses, baseAll, finished: opts.finished === true, stood: _settleNotes.stood, taken: _settleNotes.taken || new Set(), notes, opts });
  const kindOf = (p) => (notes.has(p) ? null : recordKind(p));
  written.push(...days);
  out.records.push(...days);
  // Both sides changed it, to two different texts (identical: nothing to
  // settle, nothing read). `p` is where the merge put it; a file one side
  // moved (a renamed domain or folder) and the other changed is the same
  // file under two names (AUDIT420-2 B1): { p, op, tp, bp } = its path in
  // the commit, in ours, in theirs, in the base.
  const both = [];
  for (const [p, id] of mine) if (id && other.get(p) && id !== other.get(p)) both.push({ p, op: p, tp: p, bp: p });
  if (base) {
    for (const [from, to] of renT) if (mine.get(from) && other.get(to) && mine.get(from) !== other.get(to)) both.push({ p: to, op: from, tp: to, bp: from });
    for (const [from, to] of renO) if (other.get(from) && mine.get(to) && other.get(from) !== mine.get(to)) both.push({ p: to, op: to, tp: from, bp: from });
  }
  const named = opts.recordsOnly ? await namedByNewLines(mine, other, opts) : null;
  const todo = both.filter((x) => (!dayFileOf(x.p) || notes.has(x.p)) && (!dirty.has(x.p) || kindOf(x.p) === 'writes') && !written.includes(x.p) && (kindOf(x.p) || CLOUD_SETTINGS_RE.test(x.p) || pairFileOf(x.p)?.workers || !named || named.has(x.p))).sort((a, b) => savesRank(a.p) - savesRank(b.p) || (a.p < b.p ? -1 : 1));
  // A ledger git itself brought waits aside as well: a stop before the copies must not leave its lines here as known ones.
  const brought = new Map();
  if (named?.size && !base) for (const p of other.keys()) if (savesRank(p) === 2 && !mine.get(p)) {
    const abs = path.join(getDomainsDir(), p);
    try { brought.set(abs, await readFile(abs)); await unlink(abs); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
  if (todo.length) {
    const headIds = await blobChanges(ours, 'HEAD', opts);
    const oursIds = todo.some((x) => !mine.has(x.p)) ? await blobChanges('', ours, opts) : mine;
    const committedId = (p) => (headIds.has(p) ? headIds.get(p) : oursIds.get(p) || null);
    const baseIds = await baseAll();
    const blobs = await readBlobs(todo.flatMap((x) => [mine.get(x.op), other.get(x.tp), committedId(x.p), baseIds.get(x.bp)]), opts);
    let atStop;
    for (const x of todo) {
      const p = x.p;
      const oid = mine.get(x.op); const tid = other.get(x.tp);
      const o = blobs.get(oid); const t = blobs.get(tid);
      const cid = committedId(p);
      const committed = cid ? blobs.get(cid) : null;
      if (!o || !t || !committed || !existsSync(path.join(getDomainsDir(), p))) continue;
      const b0 = baseIds.has(x.bp) ? blobs.get(baseIds.get(x.bp)) || null : null;
      // I1: the commit holds a THIRD text (saved after a stop, finished by
      // this press): newer than both parents, never thrown away.
      // Only after a press FINISHED a stopped merge (round three R1): in an
      // ordinary merge git's joined text is always neither side's.
      const third = opts.finished === true && cid !== oid && cid !== tid;
      const abs = path.join(getDomainsDir(), p);
      const kind = kindOf(p);
      const pair = kind ? null : pairFileOf(p);
      const settings = CLOUD_SETTINGS_RE.test(p);
      if (kind || pair || settings) {
        let want;
        if (kind) {
          want = mergeRecordFile(kind, b0, o, t, committed);
          // Lines saved after the stop: what the commit adds to the side git preferred.
          if (third && kind !== 'project') want = mergeRecordFile(kind, t, want, committed, committed);
          // A start, and what was set since the stop. Not where the recovery itself put theirs in place of git's marks.
          if (kind === 'project' && [o, t, committed].some((x) => x.includes('"started"')) && !(opts.finished === true ? _settleNotes.taken?.has(p) : cid === tid)) {
            if (atStop === undefined) atStop = await textAtStop(ours, theirs, opts);
            if (atStop) want = mergeProjectSince(b0, o, t, await atStop(p), committed);
          }
        } else if (settings) {
          want = laterSettings(o, t);
          if (third) want = laterSettings(want, committed);
        } else if (pair.workers) {
          want = laterWorkers(o, t, pair.machine === me);
          if (third) want = laterWorkers(want, committed, true);
        } else {
          want = laterSave(o, t, pair.machine === me);
          if (third) want = laterSave(want, committed, true);   // the commit's text only when strictly later
        }
        if (kind === 'writes') {
          // The MCP is a process of its own and adds a line at any moment: what stands there now is a side too.
          await _writeLogHook('settle', abs);
          let still = false; let now;
          try {
            now = await rewriteDay(abs, (is) => { const next = is === null ? null : is.equals(committed) ? want : mergeRecordFile(kind, committed, want, is, is); still = is === null || next.equals(is); return next; });
          } catch (err) {
            // A link is not followed and not replaced: it stays as git left it and holds up no other file. Anything else (a full
            // disk) still stops the press: the next one settles this merge again, with every line.
            if (err.code !== 'ELOOP' && err.code !== 'EMLINK') throw err;
            console.error('[sync] a write log is a link, left as it is:', p);
            continue;
          }
          if (!now && !still) console.error('[sync] a write log did not stand still, this computer’s lines were not joined in:', p);
          if (!now && want.equals(committed)) continue;
        } else {
          if (want.equals(committed)) continue;
          await writeFileAtomic(abs, want);
        }
        written.push(p);
        (kind ? out.records : pair ? out.pairs : out.settings).push(p);
        continue;
      }
      if (third || !keptCopyApplies(p)) continue;
      const lost = favorTheirs ? o : t;
      if (committed.equals(lost)) continue;
      if (named ? holdsLines(committed, lost) : !(await bothChangedSameLines(b0, o, t, opts))) continue;
      if (await keptAlready(abs, lost)) continue;   // this merge was settled before
      // A kept text the person has not seen is never removed (round three
      // R3): an earlier copy with other text stays, and the result says so.
      const earlier = (await keptCopiesOf(abs)).length;
      // v4.22.0: an original or a key that GitHub's repository tracks. Its copy
      // stays here (`git add` refuses a path under raw/, and a key's copy has no
      // key's name).
      const here = ['raw', 'credential'].includes(classifyLeftOut(p));
      const copy = await freeKeptName(p, { here, me: named ? 'github' : me });
      await writeFileAtomic(path.join(getDomainsDir(), copy), lost);
      if (!here) written.push(copy);
      out.kept.push({ path: p, copy, earlier, ...(named ? { phone: true } : {}) });
    }
  }
  for (const [abs, bytes] of brought) await writeFileAtomic(abs, bytes);
  // Two computers each replaced a source's kept text: the one kept last stays (source-text.js).
  const texts = [...new Set([...mine.keys(), ...other.keys()].filter(isSourceTextPath).map((p) => p.split('/')[0]))];
  if (texts.length) {
    const { dropReplacedTexts } = await import('./source-text.js');
    for (const d of texts) out.replaced.push(...(await dropReplacedTexts(d)).map((name) => `${d}/sources/${name}`));
    written.push(...out.replaced);
  }
  // Two computers under one identity: the other side carries a commit signed with this install's id. Only over a shared
  // history: a computer connected again starts a new one, and what it finds signed by itself on GitHub is its own past.
  const own = syncInstallId();
  if (own && base && favorTheirs && !opts.recordsOnly) {
    try {
      const { stdout } = await gitArgv(['log', '--format=%B%x00', `${ours}..${theirs}`, '-n', '200'], opts);
      out.sharedIdentity = stdout.split('\0').some((b) => trailerComputerOf(b.trim()) === own);
    } catch { /* not said */ }
  }
  if (written.length) {
    for (const p of written) await gitArgv(['--literal-pathspecs', 'add', '-A', '--', p], opts);
    const parts = [];
    if (out.records.length) parts.push(`kept both computers' records in ${out.records.length} file${out.records.length === 1 ? '' : 's'}`);
    if (out.pairs.length) parts.push(`kept the later handoff in ${out.pairs.length} file${out.pairs.length === 1 ? '' : 's'}`);
    if (out.settings.length) parts.push('kept the later Claude & ChatGPT settings');
    if (out.renamesUndone.length) parts.push(`put back ${out.renamesUndone.length} file${out.renamesUndone.length === 1 ? '' : 's'} git took for a rename`);
    if (out.kept.length) parts.push(`kept this computer's text beside ${out.kept.length} file${out.kept.length === 1 ? '' : 's'} both computers changed`);
    if (out.replaced.length) parts.push(`removed ${out.replaced.length} source text${out.replaced.length === 1 ? '' : 's'} a newer one replaced`);
    // "Backup", the feature's one name (docs/glossary.md); only tests read this subject.
    await guardedCommit(`Backup: ${parts.join('; ')}`, opts);
  }
  return out;
}

/**
 * v4.26.0: before, two computers whose backup carries the write log left this computer's whole file beside it at every
 * meeting, and an older version on the other computer still does. The lines of such a copy go into the file, and the copy
 * goes only after every line of it was read back from the file, and it is still the copy that was read. Anything else, and
 * anything that fails, leaves it for the next press. Only where the backup carries the file: elsewhere it stays on its
 * computer. Not a `.kept-here-` copy: Backup promised not to send that one.
 * Two a press at most: an older version on the other computer asks from three deleted files on (sync-deletions.js).
 */
let _writeLogHook = async () => {};
const WRITE_LOG_COPY_RE = /^([^/.][^/]*)\/\.mcp-write-log\.jsonl\.kept-(?!here-)[^/]+$/;
async function foldWriteLogCopies() {
  const root = getDomainsDir(); const gone = [];
  // One domain that cannot be read or joined into never holds up another.
  const waits = (err) => console.error('[sync] a kept copy of the write log waits for the next backup:', scrubPaths(String((err && err.message) || err)).slice(0, 200));
  try {
    const found = [];
    for (const d of (await readdir(root, { withFileTypes: true })).filter((e) => e.isDirectory() && !e.name.startsWith('.'))) {
      let files = [];
      try { files = await readdir(path.join(root, d.name), { withFileTypes: true }); } catch (err) { waits(err); }
      for (const f of files.filter((e) => e.isFile())) if (WRITE_LOG_COPY_RE.test(`${d.name}/${f.name}`)) found.push([d.name, f.name]);
    }
    if (!found.length) return gone;
    const carried = new Set((await gitArgv(['--literal-pathspecs', 'ls-files', '-z', '--', ...new Set(found.map(([d]) => `${d}/${WRITE_LOG}`))])).stdout.split('\0').filter(Boolean));
    for (const [d, name] of found.sort()) {
      if (gone.length === 2) break;
      const file = path.join(root, d, WRITE_LOG); const copy = path.join(root, d, name);
      if (!carried.has(`${d}/${WRITE_LOG}`)) continue;
      try {
        const lines = await readFile(copy);
        await rewriteDay(file, (now) => (now === null ? null : joinWrites(now, lines)));
        await _writeLogHook('joined', file, copy);
        if (!holdsWrites(await readFile(file), lines) || !(await readFile(copy)).equals(lines)) continue;
        await unlink(copy);
        gone.push(`${d}/${name}`);
      } catch (err) { waits(err); }
    }
  } catch (err) { waits(err); }
  return gone;
}

/**
 * The record half of the settle step alone: the first connect's merge of two
 * unrelated histories (setup(), `-X ours`), where every file both sides hold
 * differs from an empty base and a kept copy beside each would be noise.
 */
async function reconcileRecordFiles(preMergeHead, opts = {}) {
  return settleMerge(preMergeHead, { ...opts, recordsOnly: true, favor: 'ours' });
}

/**
 * The one sentence a settled merge adds to the backup's result, or null.
 * `briefs`: briefs kept under a renamed project's name (recovery).
 */
export function settledSentence(s) {
  if (!s) return null;
  const said = [];
  // v4.22.0: files Backup leaves out (originals, keys) that GitHub holds too.
  const here = (s.kept || []).filter((k) => k.here);
  if (here.length) {
    const first = here[0].copy.split('/').pop();
    said.push(here.length === 1
      ? `“${here[0].path}” is on GitHub too, with other content: GitHub’s is in place, and this computer’s is kept beside it as “${first}”. The kept copy stays on this computer only.`
      : `${here.length} files that Backup leaves out are on GitHub too, with other content: GitHub’s are in place, and this computer’s are kept beside them (“${first}” and ${here.length - 1} more). The kept copies stay on this computer only.`);
  }
  const phone = (s.kept || []).filter((k) => k.phone);
  if (phone.length) said.push(`Claude or ChatGPT had written into ${phone.length === 1 ? `“${phone[0].path.split('/').pop()}”` : `${phone.length} files`} on GitHub: this computer’s text is in place, and GitHub’s is kept beside it as “${phone[0].copy.split('/').pop()}”${phone.length > 1 ? ` and ${phone.length - 1} more` : ''}.`);
  const kept = (s.kept || []).filter((k) => !k.here && !k.phone);
  if (kept.length) {
    const first = kept[0].copy.split('/').pop();
    said.push(kept.length === 1
      ? `“${kept[0].path.split('/').pop()}” was changed on both computers: the other computer’s text is in place, and this computer’s is kept beside it as “${first}”.`
      : `${kept.length} files were changed on both computers: the other computer’s text is in place, and this computer’s is kept beside each one (“${first}” and ${kept.length - 1} more).`);
  }
  const replaced = s.replaced || [];
  if (replaced.length) {
    const first = replaced[0].split('/').pop().replace(/\.[0-9a-f]{8}\.txt$/, '');
    said.push(replaced.length === 1
      ? `Both computers added a new version of the source “${first}”: the full text of the one added last is kept. The other stays in your backup’s history on GitHub.`
      : `Both computers added new versions of ${replaced.length} sources (“${first}” and ${replaced.length - 1} more): the full text of the one added last is kept for each. The others stay in your backup’s history on GitHub.`);
  }
  const undone = s.renamesUndone || [];
  if (undone.length) said.push(`${undone.length === 1 ? 'One file' : `${undone.length} files`} of a deleted project stayed where ${undone.length === 1 ? 'it was' : 'they were'}: git had taken ${undone.length === 1 ? 'it' : 'them'} for a move into another project (“${undone[0].split('/').slice(-1)[0]}”).`);
  if (s.finishedAsItStood && s.finishedAsItStood.length) said.push(`A backup an earlier version left stopped part-way was finished with this computer’s folder as it stood; look at “${s.finishedAsItStood[0]}”${s.finishedAsItStood.length > 1 ? ` and ${s.finishedAsItStood.length - 1} more` : ''}.`);
  const twice = s.renamedTwice || [];
  if (twice.length) said.push(`“${twice[0].split('/').pop()}”${twice.length > 1 ? ` and ${twice.length - 1} more` : ''} ${twice.length > 1 ? 'were' : 'was'} renamed on both computers, to different names: both new files are here, each with its own text. Keep the one you want.`);
  const earlier = (s.kept || []).reduce((n, k) => n + (k.earlier || 0), 0);
  if (earlier) said.push(`${earlier === 1 ? 'An earlier kept copy is' : `${earlier} earlier kept copies are`} still there beside ${(s.kept || []).length === 1 ? 'it' : 'them'}: compare and delete what you no longer need.`);
  for (const b of s.briefs || []) said.push(`The brief changed here under the old name “${b.from}” is kept in “${b.to}” as “${b.file}”.`);
  if (s.sharedIdentity) said.push('Another computer backs up under this computer’s name (it was copied from this one), so the two share one place for their handoffs: the later handoff is kept each time.');
  return said.length ? said.join(' ') : null;
}

// ── Domains .gitignore ────────────────────────────────────────────────────────

// What we want excluded from sync, per-domain:
//   */raw/                       — uploaded source files (large, local-only)
//   */.mcp-write-log.jsonl       — MCP audit log (v2.5.2+, machine-private)
const DOMAINS_GITIGNORE_RULES = [
  '*/raw/',
  '*/.mcp-write-log.jsonl',
  // Cross-process write lock (src/brain/write-registry.js) is machine-local
  // state, not wiki content. If it's synced and a crash leaves it stale, a
  // machine that pulls it can refuse writes for up to 30 minutes because
  // isPidAlive() sees a foreign PID number.
  '*/.write-lock',
  // Finder's per-directory metadata cache. No `*/` prefix needed — a bare
  // ".DS_Store" pattern (no slash anywhere in it) matches at ANY depth per
  // git's own gitignore rules, so this covers domains/.DS_Store,
  // domains/<d>/.DS_Store, domains/<d>/wiki/.DS_Store, etc. in one line.
  // Every Finder touch on a synced folder produces a meaningless pending
  // change and inflates the navbar sync badge for no reason.
  '.DS_Store',
  // Batch-ingest queue (Track 3, src/brain/ingest-queue.js). Purely defensive:
  // getIngestQueueDir() (src/brain/paths.js) resolves OUTSIDE getDomainsDir()
  // by construction, so this rule should never need to match anything on a
  // normal install. It exists only for the pathological case of a user
  // pointing domainsPath at the same directory as their user-data dir (e.g.
  // the app root in repo mode) — in which case the queue's staged source
  // files (which can be large, and are mid-batch operational state, not wiki
  // content) must not get swept into a sync commit.
  '.ingest-queue/',
  // v3.73.0: The Curator's trash (paths.js getTrashDir). Same reasoning as
  // the queue above, word for word: outside getDomainsDir() by construction,
  // and this rule exists only for an install whose domainsPath IS the
  // user-data dir — where a deleted domain moved to the trash would otherwise
  // be committed right back to GitHub on the next Sync.
  '.curator-trash/',
  '.duplicate-checks/',
  '.duplicate-jobs/',
  '.recent-new-pages/',
  // v4.26.0: lists an agent sent and starts of this computer (paths.js getStartDir). The same reasoning.
  '.start/',
  // The Map beside Ask's layout cache (Constellation, paths.js
  // getConstellationDir: <user data>/.constellation/<domain>.json). Same
  // reasoning as the trash and the queue above: outside getDomainsDir() by
  // construction, listed only for an install whose domainsPath IS the
  // user-data dir — positions this computer worked out are never backed up.
  '.constellation/',
  // v3.5.1: Obsidian's workspace state — rewritten on essentially every pane
  // move/resize/tab switch, so tracking it produces a pending change on
  // almost every Obsidian interaction (same class of noise as .DS_Store).
  // Scope is DELIBERATELY narrow to this ONE file: whether
  // appearance/graph/plugin settings (the rest of .obsidian/) sync across
  // machines is a user preference, not ours to impose — confirmed decision,
  // do not widen this to '.obsidian/' wholesale.
  //
  // MUST keep the leading '**/': per gitignore(5), a pattern containing a
  // slash ANYWHERE other than a single trailing one is anchored to the
  // directory holding the .gitignore file (unlike the slash-free '.DS_Store'
  // rule above, which matches at any depth for free). Without '**/' this
  // rule would only ever match domains/.obsidian/workspace.json — never the
  // documented vault roots one or two levels down
  // (domains/<domain>/.obsidian/… or domains/<domain>/wiki/.obsidian/…),
  // which is where a real Obsidian vault actually puts it. Caught live: the
  // untrack ran fine (git ls-files pathspec matching is unaffected — it
  // isn't gitignore-based), but the very next `git add -A` inside the same
  // push()/pull() cycle silently RE-STAGED the file because gitignore never
  // actually excluded that nested path, undoing the untrack in the same
  // commit. `**/foo` is exactly what gitignore(5) documents for "match in
  // all directories".
  '**/.obsidian/workspace.json',
  // Obsidian leftover files — created when the vault root is pointed at the
  // wrong folder, or a wikilink resolves to nothing and Obsidian auto-
  // creates an empty stub note. These three entries MIRROR the app repo's
  // own .gitignore "Obsidian leftover files" block (see the root .gitignore)
  // — not new patterns, the same ones already proven necessary there,
  // applied to the knowledge repo too.
  '*.base',
  'Untitled.md',
  'Untitled 1.md',
  // Credential-shaped files never leave this computer (sync-safety.js holds the
  // table and the reasons). These rules keep them out of `git add -A` and off the
  // pending count; stageAll() is the guard behind them, because a rule cannot
  // stop a `!.env` in a nested .gitignore and does nothing for a tracked file.
  ...CREDENTIAL_GITIGNORE_RULES,
];

async function ensureDomainsGitignore() {
  const p = path.join(getDomainsDir(), '.gitignore');
  let existing = '';
  if (existsSync(p)) {
    try { existing = await readFile(p, 'utf8'); } catch {}
  }
  // A CRLF-saved .gitignore (e.g. edited on Windows, or normalised by some
  // text editor — Windows is a supported manual-install target) has a
  // trailing \r on every line. git's own gitignore parser does NOT strip
  // that \r, so a pattern written as "*/.write-lock\r" matches nothing —
  // silently. Our own existence check below runs .trim() (which DOES strip
  // \r) to decide whether a rule is "already present", so without this
  // guard we'd conclude the file is already correct and never rewrite it,
  // leaving the ineffective \r-suffixed pattern in place forever. Force a
  // rewrite (which always emits clean LF-only lines) whenever any \r is
  // found anywhere in the existing file, regardless of the trimmed match.
  const hasCarriageReturn = existing.includes('\r');
  const lines = existing.split('\n').map(l => l.trim()).filter(Boolean);
  let changed = hasCarriageReturn;
  for (const rule of DOMAINS_GITIGNORE_RULES) {
    if (!lines.includes(rule)) {
      lines.push(rule);
      changed = true;
    }
  }
  if (!existing || changed) {
    // v3.0.1-beta.20: atomic — a truncated .gitignore could let raw/ source
    // files get committed to GitHub on the next push.
    await writeFileAtomic(p, lines.join('\n') + '\n', 'utf8');
  }
}

// A gitignore rule does NOT untrack a file that's already committed — it only
// keeps NEW/untracked files out. If a `.write-lock` (or a Finder `.DS_Store`)
// was committed before its rule existed (write-lock: realistically reachable
// because the MCP server is a SEPARATE child process from the web server, so
// it can hold the *file* lock — see src/brain/write-registry.js — while the
// web server's in-memory write registry is empty; a Sync click in that
// window runs `git add -A` and commits the lock file), it would keep
// propagating to every machine forever. The functions below walk the ACTUAL
// tracked paths (via `git ls-files`, never a raw shell glob) and untrack
// only the ones matching the exact expected shape.

/**
 * List tracked paths matching `pathspec`, NUL-delimited. `-z` output is
 * never C-quoted — git's DEFAULT (newline-terminated) mode octal-escapes any
 * non-ASCII byte in a path (e.g. a "café" domain's tracked file renders as
 * `"caf\303\251/.write-lock"`), which used to defeat the ASCII-only
 * character-class check below and silently skip the untrack for non-ASCII
 * domain names. Domain slugs are NOT restricted to ASCII — createDomain() in
 * files.js only rejects '..', '/', '\\', and a leading '.' — so this is the
 * real fix (not a documented limitation): `-z` sidesteps quoting entirely
 * and gives back raw UTF-8 bytes, and NUL-splitting is the correct way to
 * consume it (also more robust than newline-splitting in general).
 */
async function listTrackedGlob(pathspec) {
  let stdout;
  try {
    ({ stdout } = await git(['ls-files', '-z', '--', pathspec]));
  } catch {
    return []; // no repo / nothing tracked yet — safe no-op
  }
  return stdout.split('\0').filter(Boolean);
}

/**
 * Is `seg` safe to interpolate into the double-quoted shell argument the
 * `git rm --cached` call below builds (exec() runs everything through
 * `/bin/sh -c "..."`)? Rejects control characters, path separators,
 * quoting/shell metacharacters, the `.`/`..` traversal segments, AND git
 * PATHSPEC-MAGIC characters (`:` `!` `*` `?` `[` `]`). Everything else —
 * including non-ASCII letters — is allowed.
 *
 * The pathspec-magic rejection closes a HIGH-severity finding from an
 * adversarial audit: `createDomain()` in files.js only rejects '..', '/',
 * '\\', and a leading '.' — so a domain literally named `:!x` is a LEGAL
 * filesystem name and would have passed the character-shape checks that
 * predate this fix. But git's DEFAULT (non-literal) pathspec parser reads a
 * leading `:` as introducing MAGIC (`:!`/`:^` = an EXCLUDE pathspec, `:(...)`
 * = named magic) and treats `*`/`?`/`[` as glob wildcards even without
 * explicit `:(glob)` magic — so `git rm --cached -- ":!x/.DS_Store"` is not
 * parsed as "delete this literal path" at all; it's parsed as an EXCLUDE
 * pathspec with no positive match to exclude FROM. The audit's own
 * escalation attempt was blocked by an unrelated git safety guard (`fatal:
 * not removing '.' recursively without -r`), so this was not a data-loss
 * vector as found — but the malformed command throws, gets swallowed by the
 * surrounding best-effort catch, and the untrack silently no-ops FOREVER for
 * that domain, which is the exact bug class this whole module exists to
 * fix. Belt-and-suspenders: the actual `git rm --cached` / `git add`
 * invocations that use an already-validated path ALSO pass
 * `--literal-pathspecs`, which disables ALL pathspec-magic interpretation
 * for that one command regardless of this character check.
 */
function isSafePathSegment(seg) {
  if (!seg || seg === '.' || seg === '..') return false;
  return !/[\x00-\x1f\x7f/\\'"`$;|&<>\n\r:!*?[\]]/.test(seg);
}

/**
 * Validate that a path reported by `git ls-files` has the EXACT shape we
 * expect before it's used to build a `git rm --cached` command: it must end
 * with the literal `finalName`, and — when `exactDepth` is a number rather
 * than `null` — have precisely that many directory segments in front of it
 * (e.g. exactly 1, a bare domain slug, for `<domain>/.write-lock`).
 * `.DS_Store` can legitimately sit at ANY depth (Finder drops it wherever it
 * likes), so its caller passes `exactDepth: null` to allow zero or more
 * segments. Every segment is checked with isSafePathSegment — no `..`, no
 * shell metacharacters, no control characters — so nothing about this path
 * can escape the quoting used when it's later passed to git.
 */
function isSafeTrackedPath(p, finalName, exactDepth) {
  if (typeof p !== 'string' || !p) return false;
  const parts = p.split('/');
  if (parts[parts.length - 1] !== finalName) return false;
  const dirParts = parts.slice(0, -1);
  if (exactDepth !== null && dirParts.length !== exactDepth) return false;
  return dirParts.every(isSafePathSegment);
}

/**
 * Same contract as isSafeTrackedPath, but the final segment only needs to
 * END WITH `suffix` rather than equal a fixed constant — for `*.base`,
 * where the basename varies (Untitled.base, "Untitled 1.base", …). Because
 * the final segment is therefore NOT a known-safe constant the way
 * '.write-lock'/'.DS_Store' are in isSafeTrackedPath, it is ALSO run
 * through isSafePathSegment here (isSafeTrackedPath deliberately skips that
 * for its own final segment, since callers there always pass a fixed name).
 */
function isSafeTrackedPathSuffix(p, suffix, exactDepth) {
  if (typeof p !== 'string' || !p) return false;
  const parts = p.split('/');
  const last = parts[parts.length - 1];
  if (!last.endsWith(suffix)) return false;
  const dirParts = parts.slice(0, -1);
  if (exactDepth !== null && dirParts.length !== exactDepth) return false;
  return parts.every(isSafePathSegment);
}

/**
 * Same contract again, for a fixed multi-segment TAIL rather than a single
 * final segment — `.obsidian/workspace.json`. The vault root is user-
 * configurable (domains/, domains/<domain>/, or domains/<domain>/wiki/ —
 * see CLAUDE.md's Obsidian Graph Setup section), so this file can
 * legitimately appear at any depth; every leading segment (including both
 * tail segments) is validated with isSafePathSegment.
 */
function isSafeTrackedTailPath(p, tailSegments) {
  if (typeof p !== 'string' || !p) return false;
  const parts = p.split('/');
  if (parts.length < tailSegments.length) return false;
  const tail = parts.slice(-tailSegments.length);
  for (let i = 0; i < tailSegments.length; i++) {
    if (tail[i] !== tailSegments[i]) return false;
  }
  return parts.every(isSafePathSegment);
}

async function untrackStaleWriteLocks() {
  const candidates = await listTrackedGlob('*/.write-lock');
  const untracked = [];
  for (const p of candidates) {
    if (!isSafeTrackedPath(p, '.write-lock', 1)) continue;
    try {
      await git(['--literal-pathspecs', 'rm', '--cached', '--ignore-unmatch', '--', p]);
      untracked.push(p);
    } catch { /* best-effort — a failed untrack here must never block sync */ }
  }
  return untracked;
}

/**
 * Same pattern as untrackStaleWriteLocks(), for `.DS_Store` — Finder drops
 * these into any folder it browses, and once one is accidentally committed
 * (e.g. from an early sync before this rule existed) it re-syncs to every
 * machine on every push/pull and inflates the pending-changes badge for a
 * file with zero wiki content.
 */
async function untrackStaleDSStore() {
  const candidates = await listTrackedGlob('*.DS_Store');
  const untracked = [];
  for (const p of candidates) {
    if (!isSafeTrackedPath(p, '.DS_Store', null)) continue;
    try {
      await git(['--literal-pathspecs', 'rm', '--cached', '--ignore-unmatch', '--', p]);
      untracked.push(p);
    } catch { /* best-effort */ }
  }
  return untracked;
}

/**
 * Same pattern again, for `.obsidian/workspace.json` — rewritten on
 * essentially every pane move/resize/tab switch, so once one is committed
 * (e.g. from before this rule existed) it produces a pending change on
 * almost every Obsidian interaction. Deliberately narrow: only this ONE
 * file under .obsidian/, never the directory wholesale — see the
 * DOMAINS_GITIGNORE_RULES comment for why.
 */
async function untrackStaleObsidianWorkspace() {
  const candidates = await listTrackedGlob('*.obsidian/workspace.json');
  const untracked = [];
  for (const p of candidates) {
    if (!isSafeTrackedTailPath(p, ['.obsidian', 'workspace.json'])) continue;
    try {
      await git(['--literal-pathspecs', 'rm', '--cached', '--ignore-unmatch', '--', p]);
      untracked.push(p);
    } catch { /* best-effort */ }
  }
  return untracked;
}

/**
 * Same pattern again, for the Obsidian leftover files mirrored from the app
 * repo's own .gitignore (see DOMAINS_GITIGNORE_RULES) — `*.base` files
 * (Untitled.base, "Untitled 1.base", …) and the fixed stub names
 * Untitled.md / "Untitled 1.md". Three glob passes, one per pattern, same
 * granularity as untrackStaleWriteLocks/untrackStaleDSStore above rather
 * than one pass trying to do all three at once.
 */
async function untrackStaleObsidianLeftovers() {
  const untracked = [];
  const baseCandidates = await listTrackedGlob('*.base');
  for (const p of baseCandidates) {
    if (!isSafeTrackedPathSuffix(p, '.base', null)) continue;
    try {
      await git(['--literal-pathspecs', 'rm', '--cached', '--ignore-unmatch', '--', p]);
      untracked.push(p);
    } catch { /* best-effort */ }
  }
  for (const finalName of ['Untitled.md', 'Untitled 1.md']) {
    const candidates = await listTrackedGlob(`*${finalName}`);
    for (const p of candidates) {
      if (!isSafeTrackedPath(p, finalName, null)) continue;
      try {
        await git(['--literal-pathspecs', 'rm', '--cached', '--ignore-unmatch', '--', p]);
        untracked.push(p);
      } catch { /* best-effort */ }
    }
  }
  return untracked;
}

/**
 * Best-effort local hygiene: delete any `.write-lock` FILE left on disk that
 * the EXISTING staleness rule in write-registry.js (clearStaleLock — age >
 * LOCK_STALE_MS, or the owning PID is no longer alive) already considers
 * dead. `untrackStaleWriteLocks()` above only removes a committed lock from
 * git's INDEX — `git rm --cached` never touches the working tree — so a
 * genuinely dead lock could be left sitting on disk indefinitely (v3.0.15
 * shipped that gap; see CLAUDE.md's "Deferred to v3.0.16" note). This does
 * NOT invent a second, looser definition of staleness: it defers entirely to
 * write-registry.js's own rule, so a lock a live process (this one or the
 * separate MCP child process) still legitimately holds is never touched.
 */
async function cleanupStaleLocalLocks() {
  const base = getDomainsDir();
  let entries;
  try {
    entries = await readdir(base, { withFileTypes: true });
  } catch {
    return [];
  }
  const cleared = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const domainDir = path.join(base, entry.name);
    try {
      if (await clearStaleLock(domainDir)) cleared.push(entry.name);
    } catch { /* best-effort — never block sync */ }
  }
  return cleared;
}

// ── Connect-time safety: one sync repo per folder, and no silent overwrite ───
//
// THE INCIDENT THIS SECTION EXISTS FOR (v3.32.0). A user installed the Mac
// app, pointed it at the domains folder his existing browser install was
// already syncing, and connected GitHub sync. Four working-state handoffs
// written that morning were destroyed, and `journal.jsonl` — an APPEND-ONLY
// file — came back one line long. Two independent defects combined:
//
//  (1) TWO GIT REPOSITORIES OVER ONE WORK TREE. getSyncGitDir() resolves
//      through getUserDataDir(), which forks on install mode; the work tree
//      does NOT fork — it is getDomainsDir(), which both installs were
//      pointed at. So the app created `<appSupport>/.knowledge-git` beside
//      the checkout's existing `<checkout>/.knowledge-git`, two histories
//      over one set of files, sharing a common remote commit and diverging
//      after it.
//
//  (2) THE REFUSAL LEFT ONLY THE DESTRUCTIVE DOOR OPEN. Connecting in
//      "Push my wiki" mode was correctly refused (non-fast-forward: the
//      remote had commits this brand-new repo did not). The only other
//      control was "Pull an existing wiki", and setup()'s pull arm ended in
//      an unconditional `git reset --hard origin/main`.
//
// `git reset --hard` is the one tree-writing command with NO untracked-file
// safety check. Reproduced against real git: `checkout -b main origin/main`
// REFUSED, naming all three colliding files; `checkout main` REFUSED;
// `reset --hard origin/main` then replaced every one of them with the older
// remote revision and exited 0. Git said no twice and the fallback ladder
// said yes anyway.
//
// The three functions below are the fix's measurement half. setup() is its
// decision half.

/**
 * Normalise a repository URL to a comparable identity — `host/owner/repo`,
 * lowercased, credentials and `.git` stripped, both the HTTPS and the
 * `git@host:owner/repo` forms accepted.
 *
 * Used ONLY to decide whether a sync repo already sitting beside the user's
 * domains folder points at the same GitHub repository they are connecting
 * to. Deliberately lossy and deliberately NOT used for anything that talks
 * to the network: a false match here adopts a repo, and a false mismatch
 * refuses a connect, so both directions are visible to the user rather than
 * silent. Returns null for anything unparseable, and null never matches
 * null (see the call site) — "we could not tell" is not "they are the same".
 */
function repoIdentity(url) {
  if (typeof url !== 'string' || !url.trim()) return null;
  let u = url.trim();
  u = u.replace(/^git@([^:]+):/, 'https://$1/');
  u = u.replace(/^ssh:\/\//, 'https://');
  u = u.replace(/^https?:\/\//, '');
  u = u.replace(/^[^@/]*@/, '');           // strip user:token@
  u = u.replace(/\.git$/, '').replace(/\/+$/, '');
  return u.toLowerCase() || null;
}

/**
 * The directory a DIFFERENT Curator install would have put its sync repo in
 * for this same domains folder.
 *
 * ONE candidate, and it is not a guess in the loose sense: in repo mode
 * getUserDataDir() IS the checkout, and the default domains folder is
 * `<checkout>/domains`, so a repo-mode install's `.knowledge-git` is
 * necessarily the SIBLING of the domains folder. That is the shape of every
 * install that existed before the Mac app, which is precisely the population
 * that can hit the split. A user who relocated `domainsPath` away from its
 * default is not covered — stated as a limit rather than papered over with
 * a directory walk, which would be both slow and far more likely to adopt
 * something unrelated.
 */
function foreignSyncGitDirCandidate() {
  const parent = path.dirname(getDomainsDir());
  if (!parent || parent === getDomainsDir()) return null;   // domains at filesystem root
  // The directory NAME comes from paths.js's own getter rather than being
  // written out here. Two reasons, and only one of them is the guard in
  // test-paths.js §(b) that fails on a hardcoded user-data filename outside
  // paths.js: the other is that if that directory is ever renamed, a literal
  // here would silently stop detecting anything — a detector that quietly
  // finds nothing is worse than no detector, because the split it exists to
  // catch is itself silent.
  return path.join(parent, path.basename(getSyncGitDir()));
}

/**
 * The cheap half of detectForeignSyncRepo: is a foreign sync repo PRESENT?
 * Two stat calls, no subprocess — see getStatus()'s call site for why that
 * matters. Says nothing about which remote it points at.
 */
function foreignSyncRepoPresent() {
  const candidate = foreignSyncGitDirCandidate();
  if (!candidate) return false;
  if (candidate === installDefaultGitDir() || candidate === currentGitDir()) return false;
  return looksLikeGitDir(candidate);
}

/**
 * Detect a sync repo that already governs this domains folder but is not
 * ours. Returns `{path, originUrl, matchesRequestedRepo}` or null.
 *
 * Reads the candidate's `origin` URL through git itself rather than by
 * parsing its config file by hand — the ini format has include directives,
 * conditional includes and continuation lines, and a hand-rolled parser
 * getting this wrong decides whether we ADOPT a repository.
 *
 * `originUrl` is sanitize()d before it leaves this function: the config of a
 * configured install embeds the PAT in the remote URL, and this value is
 * surfaced to the UI.
 */
async function detectForeignSyncRepo(requestedRepoUrl) {
  const candidate = foreignSyncGitDirCandidate();
  if (!candidate) return null;
  // Ours (default OR already adopted) is by definition not foreign.
  if (candidate === installDefaultGitDir() || candidate === currentGitDir()) return null;
  if (!looksLikeGitDir(candidate)) return null;

  let originUrl = null;
  try {
    const { stdout } = await git(['config', '--get', 'remote.origin.url'], { gitDir: candidate });
    originUrl = stdout.trim() || null;
  } catch { /* no origin configured — still a real repo governing this tree */ }

  const a = repoIdentity(originUrl);
  const b = repoIdentity(requestedRepoUrl);
  return {
    path: candidate,
    // Amendment 1 (sync fix round): the card names WHERE the other connection
    // lives (`~`-relative, display only) and offers its repository as an
    // address the connect form can use — no credential in it, ever.
    folder: tildeShown(candidate),
    repoUrl: connectableRepoUrl(originUrl),
    originUrl: originUrl ? sanitize(originUrl) : null,
    // null never matches null: an unreadable origin is "we could not tell",
    // and adopting on that basis would be adopting on no evidence.
    matchesRequestedRepo: !!(a && b && a === b),
  };
}

/**
 * The other connection's address as the connect form takes it: the
 * credential (`user:token@`) removed, `.git` dropped, an SSH address said
 * as https. `file://` (the offline suites' remotes) passes through. null when
 * there is no origin or what is left is not an address the form accepts.
 */
function connectableRepoUrl(originUrl) {
  if (typeof originUrl !== 'string' || !originUrl.trim()) return null;
  let u = originUrl.trim();
  if (/^file:\/\//i.test(u)) return /[\s\x00-\x1f\x7f]/.test(u) ? null : u;
  u = u.replace(/^git@github\.com:/i, 'https://github.com/');
  u = u.replace(/^(https?:\/\/)[^@/\s]*@/i, '$1');
  u = u.replace(/\.git$/i, '').replace(/\/+$/, '');
  if (/[@\s\x00-\x1f\x7f]/.test(u)) return null;
  return /^https?:\/\/[^/]+\/[^/]+\/[^/]+$/i.test(u) ? u : null;
}

// ── Set the other connection aside (Amendment 1) ─────────────────────────────
//
// THE DEAD END THIS ENDS. "Another install already syncs this folder" told a
// person on a friend's computer to "disconnect sync in the other install" —
// a copy of The Curator they could not name. The other connection is a
// `.knowledge-git` folder beside the knowledge folder (foreignSyncGitDirCandidate).
// This RENAMES that folder to `.knowledge-git-set-aside-<date>` in the same
// place, so the connect can go on. It never deletes: renaming it back undoes
// it, and the outcome says so.
//
// REQUIRED: `expectFolder`, the folder the confirm named (as it was shown, or
// absolute). Without it nothing moves (`set-aside-folder-missing`; the route
// answers 400): a rename is only ever the answer to a question that named
// the folder.
//
// REFUSED (nothing moves) when: this install is connected (the split notice
// and Disconnect handle that case); a sync run is going in this app — the
// set-aside runs INSIDE the sync job's one-at-a-time gate (sync-job.js), so
// a sync, a connect or a second set-aside cannot start while it moves the
// folder (`sync_running`); git is writing in that folder right now, or left
// a lock behind — ANY `*.lock` anywhere under it (index.lock, a ref's
// `refs/heads/<b>.lock`, `objects/maintenance.lock`, …) or `gc.pid`
// (`set-aside-busy`); a page write holds a domain's write lock with a live PID
// (the other copy of The Curator may be writing); the folder is a link or
// not a directory; the folder the person confirmed is not the one found now;
// the new name is taken by a link, even one that points nowhere
// (`set-aside-target-link`: never renamed onto). A second press, or a folder
// that vanished between the check and the rename (ENOENT), answers
// `already: true` with the newest set-aside name.
//
// CONTAINMENT: the source is exactly foreignSyncGitDirCandidate() — the
// sibling of the knowledge folder with this install's git-dir name — and
// never this install's own git dir; the target is a bare name in that same
// parent. Git is only read (`config --get`), argv-only.
export const SET_ASIDE_MARK = '-set-aside-';
// How many entries the lock walk reads before it stops and says it cannot
// tell (a sync folder is small outside objects/, which is skipped).
const LOCK_WALK_MAX = 20000;

function localDateStamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

async function setAsideSiblings(parent, baseName) {
  let names = [];
  try { names = await readdir(parent); } catch { return []; }
  const prefix = baseName + SET_ASIDE_MARK;
  return names.filter((n) => n.startsWith(prefix) && !/[\\/]/.test(n)).sort();
}

/**
 * Every git lock under `gitDir`, relative: any `*.lock`, and `gc.pid`. The
 * loose-object fan-out folders (`objects/ab/`) hold no locks and are skipped;
 * links are not followed. `{ locks, complete, unreadable }` — complete is
 * false when the walk stopped at `max` (LOCK_WALK_MAX) or a folder could not
 * be read (final round, N2: a readdir error means "cannot tell", never "no
 * lock"; `unreadable` names the first such folder, '' for gitDir itself).
 * Either way the caller refuses: it cannot tell git is not writing there.
 */
export async function findGitLocks(gitDir, { max = LOCK_WALK_MAX } = {}) {
  const locks = [];
  let seen = 0;
  let unreadable = null;
  const walk = async (rel) => {
    let entries = [];
    try { entries = await readdir(path.join(gitDir, rel), { withFileTypes: true }); } catch {
      unreadable = rel;
      return false;
    }
    for (const e of entries) {
      if (++seen > max) return false;
      const r = rel ? path.join(rel, e.name) : e.name;
      if (e.isDirectory()) {
        if (rel === 'objects' && /^[0-9a-f]{2}$/i.test(e.name)) continue;
        if (!(await walk(r))) return false;
      } else if (/\.lock$/i.test(e.name) || (rel === '' && e.name === 'gc.pid')) {
        locks.push(r);
      }
    }
    return true;
  };
  const complete = await walk('');
  return { locks: locks.sort(), complete, unreadable };
}

const lstatOrNull = (p) => { try { return lstatSync(p); } catch { return null; } };

// Test seams (never set in production): run just before and just after the
// rename, so a suite can make the folder vanish first (ENOENT → `already`) or
// put something back at the old name (the after-check must refuse).
let _setAsideHooks = {};
export function __setSetAsideHooksForTest(h) { _setAsideHooks = h && typeof h === 'object' ? h : {}; }

export async function setAsideForeignSyncRepo({ expectFolder, now = new Date() } = {}) {
  if (typeof expectFolder !== 'string' || !expectFolder.trim()) {
    throw refusal('set-aside-folder-missing',
      'Say which folder to set aside: the request named none, so nothing was moved.');
  }
  try {
    return await runSyncJob('set-aside', () => setAsideForeignSyncRepoNow({ expectFolder, now }), { record: false });
  } catch (err) {
    if (err instanceof SyncBusyError) {
      throw refusal('sync_running',
        'A backup is running in this app, or the other connection is being set aside already. ' +
        'Wait for it to finish, then try again. Nothing was moved.', { running: err.running });
    }
    throw err;
  }
}

async function setAsideForeignSyncRepoNow({ expectFolder, now }) {
  if (isConfigured()) {
    throw refusal('set-aside-connected',
      'Backup is connected on this computer, so the other connection is not set aside here. ' +
      'To end two backup histories over one folder, choose Disconnect, then connect again.');
  }
  const candidate = foreignSyncGitDirCandidate();
  if (!candidate) throw refusal('set-aside-nothing', 'There is no other connection beside this knowledge folder.');
  const parent = path.dirname(candidate);
  const baseName = path.basename(candidate);
  // Containment, said twice on purpose: the candidate is the knowledge
  // folder's sibling with OUR git-dir name, and it is not ours.
  if (parent !== path.dirname(getDomainsDir()) || baseName !== path.basename(getSyncGitDir()) ||
      candidate === installDefaultGitDir() || candidate === currentGitDir() ||
      path.resolve(candidate) === path.resolve(getDomainsDir())) {
    throw refusal('set-aside-not-contained', 'That folder is not the other connection beside this knowledge folder, so it was not moved.');
  }
  const shown = tildeShown(candidate);
  if (expectFolder !== shown && expectFolder !== candidate) {
    throw refusal('set-aside-changed',
      `The other connection is no longer where it was when you were asked (${expectFolder}). Nothing was moved. Press Connect to check again.`,
      { folder: shown });
  }
  const already = async () => {
    // A second press, or it went by other means: nothing to move. Say where
    // the newest set-aside copy is, if there is one.
    const prior = await setAsideSiblings(parent, baseName);
    const last = prior.length ? prior[prior.length - 1] : null;
    return {
      ok: true, already: true, from: shown,
      to: last ? tildeShown(path.join(parent, last)) : null, toName: last,
      undo: last ? `To undo, rename ${last} back to ${baseName} (in ${tildeShown(parent)}).` : null,
    };
  };
  const st = lstatOrNull(candidate);
  if (!st) return already();
  if (st.isSymbolicLink() || !st.isDirectory()) {
    throw refusal('set-aside-not-a-folder', `${shown} is not a plain folder, so The Curator did not move it.`, { folder: shown });
  }
  if (!looksLikeGitDir(candidate)) {
    throw refusal('set-aside-not-a-connection', `${shown} is not a Backup connection, so The Curator did not move it.`, { folder: shown });
  }
  // _setAsideHooks.lockWalkMax: a test seam only (a small cap, so a suite reaches the cut-short refusal).
  const { locks: held, complete, unreadable } = await findGitLocks(candidate, _setAsideHooks.lockWalkMax ? { max: _setAsideHooks.lockWalkMax } : {});
  if (held.length) {
    throw refusal('set-aside-busy',
      `The other connection is in use: git is writing in ${shown} right now (${held[0]}). ` +
      'If the other copy of The Curator is open, wait for its backup to finish or quit it, then try again. ' +
      `If no other copy is running, git left that lock behind: delete ${held[0]} inside ${shown}, then try again.`,
      { folder: shown, locks: held });
  }
  if (!complete && unreadable !== null) {
    throw refusal('set-aside-busy',
      `The Curator could not read ${unreadable ? unreadable + ' inside ' : ''}${shown}, so it cannot tell that git is not writing in it, and it was not moved. ` +
      'Check that folder\'s permissions, then try again.',
      { folder: shown, unreadable });
  }
  if (!complete) {
    throw refusal('set-aside-busy',
      `${shown} holds too many files for The Curator to check that git is not writing in it, so it was not moved.`,
      { folder: shown });
  }
  let entries = [];
  try { entries = await readdir(getDomainsDir(), { withFileTypes: true }); } catch { entries = []; }
  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith('.')) continue;
    if (await isFileLocked(path.join(getDomainsDir(), e.name))) {
      throw refusal('set-aside-busy',
        `A page write into ${e.name} is going on right now, perhaps by the other copy of The Curator. ` +
        'Wait for it to finish, then try again.', { folder: shown, domain: e.name });
    }
  }
  const originUrl = await originUrlOf(candidate);
  const stem = baseName + SET_ASIDE_MARK + localDateStamp(now);
  let toName = stem;
  for (let n = 2; ; n++) {
    const t = lstatOrNull(path.join(parent, toName));
    if (!t) break;
    // A link at the new name — even one that points nowhere, which
    // existsSync() reports as absent — is never renamed onto.
    if (t.isSymbolicLink()) {
      throw refusal('set-aside-target-link',
        `${toName} in ${tildeShown(parent)} is a link, so The Curator did not rename the other connection onto it. ` +
        `Nothing was moved. Remove or rename that link, then try again.`, { folder: shown, to: tildeShown(path.join(parent, toName)) });
    }
    if (n > 99) throw refusal('set-aside-no-name', `There are too many set-aside copies in ${tildeShown(parent)} already.`);
    toName = `${stem}-${n}`;
  }
  const target = path.join(parent, toName);
  if (path.dirname(target) !== parent || path.basename(target) !== toName) {
    throw refusal('set-aside-not-contained', 'That name would leave the folder, so nothing was moved.');
  }
  try {
    if (_setAsideHooks.beforeRename) await _setAsideHooks.beforeRename({ candidate, target });
    await rename(candidate, target);
    if (_setAsideHooks.afterRename) await _setAsideHooks.afterRename({ candidate, target });
  } catch (err) {
    if (err && err.code === 'ENOENT') return already();
    throw refusal('set-aside-failed',
      `The folder ${shown} could not be renamed to ${toName} (${err && err.code ? err.code : 'error'}). Nothing was moved.`,
      { folder: shown, to: tildeShown(target), errno: err && err.code ? err.code : null });
  }
  // Re-check: the folder is gone from where the detector looks, the copy is
  // whole at its new name, and nothing foreign is detected any more.
  const gone = !existsSync(candidate);
  const whole = looksLikeGitDir(target);
  const still = await detectForeignSyncRepo(null);
  if (!gone || !whole || still) {
    throw refusal('set-aside-unverified',
      `The folder was renamed to ${toName}, but the check afterwards did not agree. ` +
      `Look in ${tildeShown(parent)} before you connect.`, { folder: shown, to: tildeShown(target) });
  }
  return {
    ok: true, already: false, from: shown, to: tildeShown(target), toName,
    originUrl: originUrl ? sanitize(originUrl) : null,
    undo: `To undo, rename ${toName} back to ${baseName} (in ${tildeShown(parent)}), with this computer's Backup disconnected.`,
  };
}

/**
 * Which files under the domains folder would a checkout of `origin/main`
 * OVERWRITE, and which would it merely create?
 *
 * READS THE WORK TREE, WRITES NOTHING TO IT. Every step is either a git-dir
 * write or a scratch-index write:
 *
 *   read-tree origin/main    → loads the remote tree into GIT_INDEX_FILE
 *   update-index --refresh   → hashes work-tree files whose stat data does
 *                              not match, and updates the SCRATCH index
 *   diff-files --name-status → compares that index to the work tree
 *
 * THE REFRESH IS LOAD-BEARING AND WAS MEASURED. A freshly `read-tree`d index
 * carries zeroed stat data, so without it `diff-files` reports every file as
 * modified on stat grounds alone — in the probe that built this function, an
 * identical `same.md` came back `M`. Quoting a user an overwrite count that
 * includes every unchanged file would make this guard fire on every connect,
 * and a guard that always fires is one people learn to click through.
 * `update-index --refresh` exits NON-ZERO when anything genuinely differs,
 * which is the normal case here, so its throw is expected and swallowed.
 *
 *   'M' → the path exists on disk with DIFFERENT content. A checkout
 *         replaces it. This is the destructive set.
 *   'D' → the path is in the remote tree and absent on disk. A checkout
 *         creates it. Harmless, counted separately — but only when it is
 *         proven absent (localPathState): a local file, link or folder in
 *         its way is an overwrite, listed by its local path.
 *
 * A scratch index file is used rather than the repo's own, so this is safe
 * to run against a LIVE configured repo (setup() does exactly that) without
 * disturbing a staged state the user may be in the middle of.
 */
async function assessPullOverwrite(gitDir) {
  const scratch = await mkdtemp(path.join(tmpdir(), 'curator-sync-idx-'));
  const env = { GIT_INDEX_FILE: path.join(scratch, 'index') };
  try {
    await git(['read-tree', 'origin/main'], { gitDir, env });
    try {
      await git(['update-index', '--refresh'], { gitDir, env });
    } catch { /* non-zero whenever anything differs — that IS the answer */ }
    const { stdout } = await git(['diff-files', '--name-status', '-z'], { gitDir, env });
    // `status\0path\0status\0path\0…` — `-z` is never C-quoted, so a
    // non-ASCII domain name survives intact (the v3.0.16 lesson, applied
    // here from the start rather than after it bit someone).
    const parts = stdout.split('\0').filter((x) => x !== '');
    const overwrite = new Set();
    let createCount = 0;
    const base = getDomainsDir();
    for (let i = 0; i + 1 < parts.length; i += 2) {
      const status = parts[i];
      const file = parts[i + 1];
      if (status !== 'D') { overwrite.add(file); continue; }
      // 'D' is git's word for "not there as a tracked file", which is also
      // what it says when a local FILE or LINK sits where the repository has a
      // FOLDER (a file `alpha` where the repo has `alpha/…`), or a folder sits
      // where it has a file. A checkout removes that local thing, so it is an
      // overwrite, named by the local path (v4.1.2, audit N1). Only a path
      // proven absent is a create.
      const local = localPathState(base, file);
      if (local.state === 'absent') createCount++;
      else overwrite.add(local.at || file);
    }
    const list = [...overwrite].sort();
    return { overwrite: list, overwriteCount: list.length, createCount };
  } finally {
    await rm(scratch, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * What a checkout would meet at `rel` (a repository path, `/`-separated)
 * under `base`, walked one name at a time with lstat, so a link is never
 * followed (v4.1.2, audit N1):
 *   {state:'absent'}           lstat answered ENOENT on the path or on a
 *                              parent, and every parent before it is a real
 *                              folder: the checkout only CREATES here.
 *   {state:'present', st, at}  the path itself exists under real folders.
 *   {state:'blocked', at}      a parent is a file, a link or anything but a
 *                              real folder: the checkout would REMOVE `at`.
 *   {state:'unknown', at}      any other error (EACCES, ELOOP, …): nothing
 *                              is proven, so a caller treats it as in the way.
 */
function localPathState(base, rel) {
  const parts = String(rel).split('/');
  let cur = base;
  for (let i = 0; i < parts.length; i++) {
    cur = path.join(cur, parts[i]);
    const at = parts.slice(0, i + 1).join('/');
    let st;
    try { st = lstatSync(cur); } catch (err) {
      return err && err.code === 'ENOENT' ? { state: 'absent' } : { state: 'unknown', at };
    }
    if (i === parts.length - 1) return { state: 'present', st, at };
    if (!st.isDirectory()) return { state: 'blocked', at };
  }
  return { state: 'unknown', at: rel };
}

/**
 * A refusal the UI can render as something other than a wall of git text.
 * `code` is the contract; `message` is the sentence; `details` carries the
 * numbers the user needs to decide.
 */
function refusal(code, message, details = {}) {
  const err = new Error(message);
  err.curatorSyncCode = code;
  err.curatorSyncDetails = details;
  return err;
}

/**
 * WHY THESE MESSAGES NAME AN ACTION AND A SCREEN, NEVER A BUTTON LABEL.
 *
 * The wording that caused the incident was `Click "Pull only" first (under
 * Advanced)` — a sentence describing controls that were not in front of the
 * user. `/next` renders these refusals as its own decision panel with its own
 * button copy, so the strings here are only ever seen by anything driving the
 * API directly — the pre-redesign shell that used to be the other consumer
 * (`/old`, `src/public/app.js`) was deleted in v3.41.0 and `/old` now just
 * redirects to `/`. Historically that shell's connect form was frozen and had
 * only Push and Pull; telling a user on that screen to click "Merge — keep
 * both" would have reproduced the exact defect one screen over. So they say
 * what to do and where the option lives, and leave the label to whichever
 * surface is actually rendering a button.
 */
export function syncRefusalOf(err) {
  if (!err || !err.curatorSyncCode) return null;
  const r = { code: err.curatorSyncCode, message: err.message, details: err.curatorSyncDetails || {} };
  if (err.curatorSyncDetail) r.detail = sanitizeErrorDetail(err.curatorSyncDetail);
  return r;
}

/**
 * `git init` + identity + remote + one fetch, against an explicitly-named
 * git dir.
 *
 * THE FILE'S ONLY SETUP-SIDE FETCH LIVES HERE, and that is structural rather
 * than tidy: test-sync-hygiene.js asserts a CLASS invariant — exactly one
 * raw git fetch invocation in this module, and a fixed number of gitFetch()
 * callers. preflightSetup() and setup() both need a fetch and both reach it
 * through this one function, so the connect path cannot grow a second
 * ungated fetch site without going red. See gitFetch()'s own docblock for
 * why an ungated fetch is not merely untidy: two concurrent fetches are a
 * compare-and-swap race on refs/remotes/origin/main, and the loser used to
 * be the user's pull.
 *
 * Returns true if `origin/main` now exists locally, false if the remote has
 * no `main` yet (an empty repo — the ordinary first-connect case, and NOT an
 * error). Anything else throws.
 */
async function prepareRemote(gitDir, remoteUrl, timeout) {
  // Decided BEFORE `git init`, which would make any directory look like one.
  const fresh = !looksLikeGitDir(gitDir);
  await mkdir(gitDir, { recursive: true });
  // Idempotent on an existing repo — `git init` re-initialises without
  // touching refs, objects or the work tree, which is what makes it safe on
  // the ADOPT path where gitDir is another install's live repository.
  await git(['init'], { gitDir });
  await git(['config', 'user.email', 'thecurator@local'], { gitDir });
  await git(['config', 'user.name', 'The Curator'], { gitDir });
  await git(['config', 'push.autoSetupRemote', 'true'], { gitDir });
  // LINE ENDINGS ARE NEVER TOUCHED (v4.1.2, audit W4). Git for Windows sets
  // `core.autocrlf=true` system-wide by default, so a page pushed from a Mac
  // would land on a Windows computer with CRLF line endings: different bytes,
  // so a different sha256 for a foundations document and a "changed" on a
  // file nobody edited. Pinned in THIS repository's own config, which wins
  // over the system and global ones. ONLY on a repository created here and
  // now, before anything is checked out or staged: on an existing repository
  // whose files were already written with CRLF, turning conversion off would
  // make git see every such file as modified and the next Sync would push
  // CRLF bytes to every other computer. Off Windows autocrlf is already false
  // by default, so the setting changes nothing there.
  if (fresh) await git(['config', 'core.autocrlf', 'false'], { gitDir });
  // argv, so a URL is one argument whatever it contains (audit S3).
  try {
    await git(['remote', 'add', 'origin', remoteUrl], { gitDir });
  } catch {
    await git(['remote', 'set-url', 'origin', remoteUrl], { gitDir });
  }
  // The address now carries the token: owner-only at once, not only after a
  // connect that succeeds (audit S4). Best-effort: chmod means nothing on
  // Windows, and a failed chmod must not fail the connect.
  await chmod(path.join(gitDir, 'config'), 0o600).catch(() => {});
  try {
    await gitFetch(['origin', 'main'], { gitDir, timeout });
    return true;
  } catch (err) {
    // An empty repository, or one with no `main`. `couldn't find remote ref`
    // is git's wording for both. Everything else — auth, network, missing
    // repo — must surface.
    if (/couldn't find remote ref|could not find remote ref/i.test(err.message)) return false;
    throw err;
  }
}

/**
 * NON-DESTRUCTIVE ASSESSMENT of what connecting would do. Writes nothing
 * outside a tempdir; touches the user's domains folder READ-ONLY.
 *
 * This exists because of the second half of the incident at the top of this
 * section: the guard fired, and the user still lost data, because a refusal
 * that leaves only a destructive door open is not a guard. A number has to
 * reach the user BEFORE the click, and the only way to produce that number
 * honestly is to fetch the remote and compare it to what is on disk.
 *
 * WHY A THROWAWAY GIT DIR. Running this against getSyncGitDir() would
 * CREATE that directory, which is what isConfigured() tests — so a user who
 * previewed a connect and then cancelled would be left looking at a
 * half-configured install. A tempdir has no such side effect, and it is
 * removed in a finally.
 *
 * The one cost, stated: the fetch is a real network round trip and downloads
 * the remote's objects into the tempdir, then discards them, so a large wiki
 * costs its download twice on a connect that proceeds. That is paid once per
 * install, against a class of loss that is unrecoverable.
 */
export async function preflightSetup(repoUrl, token) {
  ({ repoUrl, token } = checkConnectInput(repoUrl, token));
  const remoteUrl = buildRemoteUrl(repoUrl, token);
  const foreign = await detectForeignSyncRepo(repoUrl);
  const tmpRoot = await mkdtemp(path.join(tmpdir(), 'curator-sync-preflight-'));
  const tmpGitDir = path.join(tmpRoot, 'probe.git');
  try {
    const remoteHasMain = await prepareRemote(tmpGitDir, remoteUrl, 120000);
    let overwriteCount = 0;
    let overwriteSample = [];
    let createCount = 0;
    if (remoteHasMain) {
      const a = await assessPullOverwrite(tmpGitDir);
      overwriteCount = a.overwriteCount;
      overwriteSample = a.overwrite.slice(0, 10);
      createCount = a.createCount;
    }
    // What a connect would and would not send. The throwaway repo stands in for
    // the folder's .gitignore, which a preview must not write. A failure here
    // never blocks the preview.
    let backup = null;
    try {
      await writeExcludeBlock(tmpGitDir, DOMAINS_GITIGNORE_RULES);
      backup = await buildBackupReport(await scanForSafety({ gitDir: tmpGitDir }), { gitDir: tmpGitDir });
    } catch { /* the connect has its own guards */ }
    return {
      ok: true,
      backup,
      remoteHasMain,
      localHasContent: await domainsFolderHasContent(),
      overwriteCount,
      overwriteSample,
      createCount,
      foreignSyncRepo: foreign
        ? { originUrl: foreign.originUrl, repoUrl: foreign.repoUrl, folder: foreign.folder, matchesRequestedRepo: foreign.matchesRequestedRepo }
        : null,
      // What the UI should preselect. Never 'pull' when pulling would
      // destroy something: the whole point is that the destructive option
      // stops being the default AND stops being the only one.
      recommendedMode:
        foreign ? 'adopt'
        : !remoteHasMain ? 'push'
        : overwriteCount > 0 ? 'merge'
        : 'pull',
    };
  } finally {
    await rm(tmpRoot, { recursive: true, force: true }).catch(() => {});
  }
}

// ── What Sync must not send, and what it did not send ─────────────────────────
//
// ONE staging chokepoint. Every `git add -A` in this file is stageAll(), so a new
// commit path cannot grow a way round it. The rules in .gitignore are the first
// layer; this is the second, and each does something the other cannot:
//
//   .gitignore / info/exclude  keeps a file off the pending count, and keeps a
//                              repository with no commits away from `git add`,
//                              which otherwise fails outright on it.
//   dropUnsafeFromIndex()      catches what no ignore rule can: a tracked file
//                              that changed, a `!.env` in a nested .gitignore,
//                              and a gitlink an earlier version already committed.
//
// NON-DOMAIN FOLDERS STAY BACKED UP, and are named. Leaving them out by default
// was weighed and rejected, on evidence: the knowledge folder is a documented
// Obsidian vault root, whose pasted images live in an attachments folder there
// (pruneGhostDomainDirs records the deleted-Attachments incident); a domain being
// written by hand has no CLAUDE.md yet; and `git rm --cached` on a tracked folder
// DELETES it from every other computer on its next pull. Silently losing a
// backup is the worse failure, so the choice is put to the user at connect
// instead (`leaveOut`) and the Sync page keeps naming them.

/** Git without a shell, for anything carrying a name from the user's folder. */
function gitArgv(args, opts = {}) {
  const sub = subcommandOf(args);
  return runLimited(() => gitArgvRun(args, opts), { site: callSite(), sub })
    .finally(() => { if (isWriteSubcommand(args)) noteWrite(); });
}
function gitArgvRun(args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn('git', [
      ...GIT_CONFIG_ARGS, `--git-dir=${opts.gitDir || currentGitDir()}`, `--work-tree=${getDomainsDir()}`, ...args,
    ], { cwd: ROOT, env: opts.env ? { ...GIT_ENV, ...opts.env } : GIT_ENV, timeout: opts.timeout || 60000, windowsHide: true });
    const out = [];
    const errOut = [];
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => errOut.push(d));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0 || (opts.okCodes || []).includes(code)) {
        const buf = Buffer.concat(out);
        // `stderr` (v4.18.0, the fast lane's push reads its porcelain refusal):
        // sanitized like every error text here, so no token-bearing URL leaves.
        resolve({ stdout: opts.raw ? buf : buf.toString('utf8'), code, stderr: sanitize(Buffer.concat(errOut).toString('utf8')) });
      } else {
        reject(new Error(sanitize(`git ${args[0]} failed: ${Buffer.concat(errOut).toString('utf8')}`)));
      }
    });
    child.stdin.on('error', () => {});
    child.stdin.end(opts.input || '');
  });
}

const zSplit = (s) => String(s || '').split('\0').filter(Boolean);

async function headExists(opts) {
  try { await git(['rev-parse', '--verify', '-q', 'HEAD'], opts); return true; } catch { return false; }
}

/**
 * The walk, minus repositories the user's own rules already ignore (a repo
 * inside `raw/` is not news). check-ignore -v names the rule's source, so this
 * block's own lines in info/exclude from the last sync do not count.
 */
async function scanForSafety(opts = {}) {
  const scan = await scanWorkTree(getDomainsDir());
  if (!scan.nestedRepos.length) return scan;
  try {
    const { stdout } = await gitArgv(['check-ignore', '--no-index', '-v', '-z', '--stdin'], {
      ...opts, okCodes: [1], input: scan.nestedRepos.map((p) => `${p}/`).join('\0') + '\0',
    });
    const f = stdout.split('\0');
    const ignored = new Set();
    for (let i = 0; i + 3 < f.length; i += 4) {
      if (!f[i].endsWith(path.join('info', 'exclude'))) ignored.add(f[i + 3].replace(/\/$/, ''));
    }
    scan.nestedRepos = scan.nestedRepos.filter((p) => !ignored.has(p));
  } catch { /* cannot tell: report it. Saying "not backed up" of an ignored folder is still true */ }
  return scan;
}

const excludeLines = (scan) => [
  ...MACHINE_LOCAL_EXCLUDES,
  ...scan.nestedRepos.map((p) => anchoredIgnoreLine(p, { dir: true })),
  ...scan.secretPluginFiles.map((p) => anchoredIgnoreLine(p)),
];

/** Start of every push, pull and connect: walk, then refresh the machine-local excludes. */
async function refreshSyncSafety(opts = {}) {
  const scan = await scanForSafety(opts);
  await writeExcludeBlock(opts.gitDir || currentGitDir(), excludeLines(scan));
  return { ...scan, repaired: [], heldBack: [], opts };
}

/**
 * Take out of the index what must not be committed. Never touches a file on
 * disk and never rewrites history.
 *
 *   gitlink (mode 160000)       removed. It holds no content, so nothing on the
 *                               remote is lost, and it is what made every later
 *                               Sync fail. This is the repair of the bad state.
 *   new credential file         removed from the index.
 *   changed tracked credential  back to the committed version, so a rotated key
 *                               is not pushed on top of the old one. A DELETION
 *                               is let through: that is how a user gets a
 *                               tracked secret out of the latest version.
 */
async function dropUnsafeFromIndex(safety) {
  const { opts } = safety;
  const { stdout: stage } = await gitArgv(['ls-files', '-s', '-z'], opts);
  for (const rec of zSplit(stage)) {
    if (!rec.startsWith('160000 ')) continue;
    const p = rec.slice(rec.indexOf('\t') + 1);
    await gitArgv(['--literal-pathspecs', 'rm', '-q', '--cached', '--', p], opts);
    if (!safety.repaired.includes(p)) safety.repaired.push(p);
  }
  const isHeld = (p) => isCredentialPath(p) || isMachineLocal(p) || safety.secretPluginFiles.includes(p);
  if (await headExists(opts)) {
    const { stdout } = await gitArgv(['diff', '--cached', '--name-status', '--no-renames', '-z', 'HEAD'], opts);
    const f = zSplit(stdout);
    for (let i = 0; i + 1 < f.length; i += 2) {
      const [status, p] = [f[i], f[i + 1]];
      if (status === 'D' || !isHeld(p)) continue;
      if (status === 'A') await gitArgv(['--literal-pathspecs', 'rm', '-q', '--cached', '--', p], opts);
      else await gitArgv(['--literal-pathspecs', 'reset', '-q', 'HEAD', '--', p], opts);
      if (!safety.heldBack.includes(p)) safety.heldBack.push(p);
    }
  } else {
    const { stdout } = await gitArgv(['ls-files', '-z'], opts);
    for (const p of zSplit(stdout)) {
      if (!isHeld(p)) continue;
      await gitArgv(['--literal-pathspecs', 'rm', '-q', '--cached', '--', p], opts);
      if (!safety.heldBack.includes(p)) safety.heldBack.push(p);
    }
  }
}

// ── v4.26.0: a start that is half made waits ─────────────────────────────────
//
// What "Yes, start" (or its Undo) has not finished is in no backup: the whole new brain, or only the one project in a
// brain he had (start-runs.js). WHAT GIT HOLDS ALREADY GOES ALONG AS ALWAYS: it was sent once, an Undo's "off" must reach
// the other computers, and a changed file left out would stop every later merge that touches it. So only what is new there
// waits. The rest of the knowledge, also of that brain, is backed up. Home says "Stopped halfway"; Finish or Undo ends it.
export const START_NOTES_UNREADABLE = 'The Curator cannot read its notes about what it was starting (the folder .start in its own folder), so nothing was sent. Nothing was changed. Backup goes on by itself when they can be read again.';
/** The half-made paths, `/` on every system. The notes cannot be listed: refused, never a guess. */
function heldStarts() {
  try { return unfinishedStartPaths(); } catch { throw refusal('sync-start-unreadable', START_NOTES_UNREADABLE); }
}
const isUnder = (p, dirs) => dirs.some((d) => p === d || p.startsWith(d + '/'));
const allBut = (held) => ['--', ':(top)', ...held.map((p) => `:(top,exclude,literal)${p}`)];
const onlyThese = (held) => ['--', ...held.map((p) => `:(top,literal)${p}`)];

async function stageAll(safety) {
  const held = heldStarts();
  if (!held.length) await git(['add', '-A'], safety.opts);
  else {
    await gitArgv(['add', '-A', ...allBut(held)], safety.opts);
    const { stdout } = await gitArgv(['ls-files', '-z', ...onlyThese(held)], safety.opts);
    if (stdout) await gitArgv(['add', '-u', ...onlyThese(held)], safety.opts);
  }
  await dropUnsafeFromIndex(safety);
}

/**
 * A merge while a start stands half made. git refuses to write over a new file that is not ignored, so a brain of the same
 * name from another computer would stop every backup until Finish or Undo. For the merge alone the half-made paths count as
 * left out, like an original: mergeKeepingUntracked copies such a file beside itself, then GitHub's takes its place. Cut off
 * in between, the next press writes the block anew.
 */
async function mergeBesideStarts(safety, merge) {
  const held = heldStarts();
  if (!held.length) return merge();
  const gitDir = safety.opts.gitDir || currentGitDir();
  await writeExcludeBlock(gitDir, [...excludeLines(safety), ...held.map((p) => anchoredIgnoreLine(p, { dir: true }))]);
  try { return await merge(); } finally { await writeExcludeBlock(gitDir, excludeLines(safety)); }
}

/** `git status --porcelain`, as lines, without what waits: an automatic backup that counted it would commit its own status every time. */
async function workLines() {
  const held = heldStarts();
  if (!held.length) return (await git(['status', '--porcelain'])).stdout.split('\n').filter(Boolean);
  const lines = async (args) => (await gitArgv(['status', '--porcelain', ...args])).stdout.split('\n').filter(Boolean);
  return [...await lines(allBut(held)), ...await lines(['--untracked-files=no', ...onlyThese(held)])];
}

/** What waits, for the result of a backup and the Backup page: [{brain, project|null, undo?}], only what is there. `undo`: an Undo that stopped. */
function startsWaiting() {
  let held;
  try { held = [...unfinishedStarts()]; } catch { return []; }
  return held.filter(([p]) => existsSync(path.join(getDomainsDir(), p))).map(([p, end]) => { const [brain, , project = null] = p.split('/'); return { brain, project, ...(end === 'undo' ? { undo: true } : {}) }; });
}
function startsWaitingWarning(list) {
  if (!list.length) return null;
  const say = (l, why) => (l.length ? [`Not backed up yet: ${nameJoin(l.map((x) => x.project || x.brain))}. ${why}`] : []);
  return [...say(list.filter((x) => !x.undo), 'The start stopped halfway. Finish or undo it on this computer.'), ...say(list.filter((x) => x.undo), 'Undo stopped before it was through. Press Undo again.')].join(' ');
}

const foldPath = (p) => String(p).normalize('NFC').toLowerCase();
/**
 * Does Backup hold `relPath` (`<brain>` or `<brain>/state/<project>`) now: in HEAD, or in GitHub's main as last fetched?
 * Names without case. Not connected → 'no'; no answer → 'unknown'. Reads only, never fetches.
 */
export async function heldByBackup(relPath) {
  if (!isConfigured()) return 'no';
  try {
    const want = String(relPath).split('/');
    for (const rev of ['HEAD', 'refs/remotes/origin/main']) {
      if ((await gitArgv(['rev-parse', '--verify', '-q', rev], { okCodes: [1] })).code !== 0) continue;
      let dirs = [''];
      for (const [i, name] of want.entries()) {   // level by level: two spellings of a folder can stand side by side there
        const next = [];
        for (const d of dirs) {
          for (const line of zSplit((await gitArgv(['ls-tree', '-z', d ? `${rev}:${d}` : rev])).stdout)) {
            const n = line.slice(line.indexOf('\t') + 1);
            if (foldPath(n) === foldPath(name) && (i === want.length - 1 || / tree /.test(line.slice(0, 13)))) next.push(d ? `${d}/${n}` : n);
          }
        }
        dirs = next;
      }
      if (dirs.length) return 'yes';
    }
    return 'no';
  } catch { return 'unknown'; }
}

/** Was `relPath` ever in a commit this computer knows: also one not pushed yet, one deleted since, the fast lane's? */
export async function sentBefore(relPath) {
  const now = await heldByBackup(relPath);
  if (now !== 'no' || !isConfigured()) return now;
  try {
    const { stdout } = await gitArgv(['log', '-1', '--all', '--format=%H', '--', `:(top,icase,literal)${relPath}`]);
    return stdout.trim() ? 'yes' : 'no';
  } catch { return 'unknown'; }
}

/**
 * A clean index has three wordings, and only the first was ever guarded:
 * "nothing to commit", "nothing added to commit" (untracked files remain), "no
 * changes added to commit" (unstaged changes remain: a dirty gitlink, or a
 * held-back credential). The third is what made every Sync after a gitlink fail.
 */
function isCleanIndexError(err) {
  return /nothing to commit|nothing added to commit|no changes added to commit/.test(err.message);
}

// ── v4.12.0 (C-8): which computer made a backup commit ──────────────────────
// ONE builder for every commit message this file writes: the subject, a blank
// line, then exactly one trailer line `Curator-Computer: <install-id>`. No id
// (degraded identity) ⇒ no trailer. No commit site passes a literal to git.
export const COMPUTER_TRAILER_KEY = 'Curator-Computer';
const TRAILER_LINE_RE = /^Curator-Computer: ([0-9a-f]{4,16})$/;

let _installIdFn = null;
/** TEST-ONLY: this install's id as Sync sees it (trailer + computer file), or null to restore. */
export function __setSyncInstallIdForTest(fn) { _installIdFn = typeof fn === 'function' ? fn : null; }
function syncInstallId() {
  try { return _installIdFn ? _installIdFn() : thisInstallId(); } catch { return null; }
}

export function commitMessage(subject) {
  const id = syncInstallId();
  if (typeof id !== 'string' || !INSTALL_ID_RE.test(id)) return subject;
  return `${subject}\n\n${COMPUTER_TRAILER_KEY}: ${id}`;
}

/**
 * The computer a commit body names: its LAST line, when that whole line is a
 * valid trailer. A trailer-shaped line elsewhere in the body names nothing.
 */
export function trailerComputerOf(body) {
  if (typeof body !== 'string') return null;
  const lines = body.replace(/\s+$/, '').split('\n');
  const m = lines[lines.length - 1].match(TRAILER_LINE_RE);
  return m && INSTALL_ID_RE.test(m[1]) ? m[1] : null;
}

const MERGE_SUBJECT = "Merge branch 'main' of GitHub (The Curator sync)";

const TRAILER_LOG_LIMIT = 500;
let _trailerCache = { key: null, value: null };

/**
 * Which computer made each recent backup commit, from `git log` of origin/main
 * (argv-only, read-only, no fetch). Cached by origin/main's sha; the remote
 * check (which fetches) moves it. `lastBackupAt[id]` is the newest committer
 * date (the OTHER computer's clock: shown "as of", never compared for a need).
 * Pre-v4.12 commits carry no trailer: an id never named reads unknown, not never.
 *
 * @returns {Promise<{ sha: string|null, lastBackupAt: Object<string,string>, commits: number }>}
 */
export async function readBackupTrailers({ range = 'origin/main', gitDir } = {}) {
  // v4.17.1 (E1): the answer depends only on the refs — kept by the git dir's
  // stat fingerprint, so a repeat read with nothing changed starts no child.
  // (R2) Single flight: the page's readers ask at once, and share ONE reading.
  const fpKey = `${syncGitFingerprint(gitDir || currentGitDir())}|${range}`;
  if (_trailerFp.key === fpKey) return _trailerFp.value;
  const value = readBackupTrailersUncached({ range, gitDir });
  _trailerFp = { key: fpKey, value };
  value.catch(() => { if (_trailerFp.value === value) _trailerFp = { key: null, value: null }; });
  return value;
}
let _trailerFp = { key: null, value: null };
async function readBackupTrailersUncached({ range = 'origin/main', gitDir } = {}) {
  const sha = await originMainSha(gitDir);
  if (!sha) return { sha: null, lastBackupAt: {}, lastBackupSha: {}, commits: 0 };
  let head = '';
  if (range !== 'origin/main') {
    try { head = (await gitArgv(['rev-parse', '--verify', '--quiet', 'HEAD'], { gitDir, okCodes: [1] })).stdout.trim(); } catch { head = ''; }
  }
  const key = `${gitDir || ''}|${range}|${sha}|${head}`;
  if (_trailerCache.key === key) return _trailerCache.value;
  const lastBackupAt = {};
  // v4.12.0 fix round 2 (H2): the commit of each computer's newest backup, so
  // "N sent since ‹it›'s last backup" can be counted from GitHub's side.
  const lastBackupSha = {};
  let commits = 0;
  try {
    // `-z`: records end in NUL, which a commit message can never hold. The
    // hash and the date never hold \x1f, so the body is everything after the
    // SECOND \x1f — a message carrying \x1e or \x1f cannot forge a record
    // or its date (audit L1).
    const { stdout } = await gitArgv(['log', '-z', range, '-n', String(TRAILER_LOG_LIMIT), '--format=%H%x1f%cI%x1f%B'], { gitDir });
    for (const rec of stdout.split('\0')) {
      const t = rec.replace(/^\n+/, '');
      if (!t) continue;
      const i1 = t.indexOf('\x1f');
      const i2 = i1 === -1 ? -1 : t.indexOf('\x1f', i1 + 1);
      if (i2 === -1) continue;
      const h = t.slice(0, i1);
      const at = t.slice(i1 + 1, i2);
      const body = t.slice(i2 + 1);
      if (!/^[0-9a-f]{40,64}$/.test(h) || !at) continue;
      commits++;
      const id = trailerComputerOf(body || '');
      if (!id) continue;
      const ms = Date.parse(at);
      if (!Number.isFinite(ms)) continue;
      if (!lastBackupAt[id] || Date.parse(lastBackupAt[id]) < ms) { lastBackupAt[id] = new Date(ms).toISOString(); lastBackupSha[id] = h; }
    }
  } catch { /* no history readable: nothing known */ }
  const value = { sha, lastBackupAt, lastBackupSha, commits };
  _trailerCache = { key, value };
  return value;
}

let _waitingForCache = new Map();
/**
 * v4.12.0 fix round 2 (H2) — how many changes were sent to GitHub since
 * another computer's newest backup commit (fix round 3: NOT "not received" —
 * a backup that only receives makes no commit, so it may already have them):
 * the files that differ between ITS newest backup commit and
 * origin/main (local refs only, no fetch, argv-only). 0 when GitHub holds
 * nothing newer than that computer's backup; null when it cannot be read.
 * Each changed file is one change — the unit Backup counts in (H6).
 */
export async function changesWaitingFor(sha, { gitDir } = {}) {
  if (typeof sha !== 'string' || !/^[0-9a-f]{40,64}$/.test(sha)) return null;
  // (R2) origin/main's id, kept by the git dir's stat fingerprint (one child per change of refs, shared).
  const origin = await originMainSha(gitDir);
  if (!origin) return null;
  if (origin === sha) return 0;
  const key = `${gitDir || ''}|${sha}|${origin}`;
  if (_waitingForCache.has(key)) return _waitingForCache.get(key);
  let value = null;
  try {
    const { stdout } = await gitArgv(['diff', '--name-only', '-z', '--no-renames', sha, origin], { gitDir });
    // Not Claude & ChatGPT's settings: that computer may have sent them itself, outside a backup (sendCloudSettings).
    // Nor the computers' own cards (name, last backup): "Sent 3" does not count them either.
    value = stdout.split('\0').filter((p) => p && !CLOUD_SETTINGS_RE.test(p) && !p.startsWith('.curator/computers/')).length;
  } catch { value = null; }
  if (_waitingForCache.size > 64) _waitingForCache = new Map();
  _waitingForCache.set(key, value);
  return value;
}

let _originFp = { key: null, value: null };
/** origin/main's id or null — kept by syncGitFingerprint (a fetch or push is a new key), single flight. */
function originMainSha(gitDir) {
  const fpKey = syncGitFingerprint(gitDir || currentGitDir());
  if (_originFp.key === fpKey) return _originFp.value;
  const value = gitArgv(['rev-parse', '--verify', '--quiet', 'origin/main'], { gitDir, okCodes: [1] })
    .then((r) => r.stdout.trim() || null, () => null);
  _originFp = { key: fpKey, value };
  return value;
}

let _incomingSavesCache = { key: null, value: null };
/**
 * v4.12.0 fix round 2 (H1) — the working-state files on GitHub that are not
 * here yet (HEAD...origin/main: what Back up now would bring in), as the
 * path segments a caller matches against a computer's machine ids. Local
 * refs only; no fetch. [] when nothing waits or nothing can be read.
 * Each entry: { domain, segs } where segs are the path segments after
 * `<domain>/state/`.
 */
export async function incomingStatePaths({ gitDir } = {}) {
  // v4.17.1 (E1): refs only — kept by the git dir's stat fingerprint.
  // (R2) Single flight, as readBackupTrailers.
  const fpKey = syncGitFingerprint(gitDir || currentGitDir());
  if (_incomingFp.key === fpKey) return _incomingFp.value;
  const value = incomingStatePathsUncached({ gitDir });
  _incomingFp = { key: fpKey, value };
  value.catch(() => { if (_incomingFp.value === value) _incomingFp = { key: null, value: null }; });
  return value;
}
let _incomingFp = { key: null, value: null };
async function incomingStatePathsUncached({ gitDir } = {}) {
  let origin = null;
  let head = null;
  try {
    origin = await originMainSha(gitDir);
    head = origin ? (await gitArgv(['rev-parse', '--verify', '--quiet', 'HEAD'], { gitDir, okCodes: [1] })).stdout.trim() || null : null;
  } catch { origin = null; }
  if (!origin || !head || origin === head) return [];
  const key = `${gitDir || ''}|${head}|${origin}`;
  if (_incomingSavesCache.key === key) return _incomingSavesCache.value;
  let value = [];
  try {
    const { stdout } = await gitArgv(['diff', '--name-only', '-z', '--no-renames', head + '...' + origin], { gitDir });
    value = stdout.split('\0').filter(Boolean).map((p) => p.split('/')).filter((s) => s.length >= 5 && s[1] === 'state')
      .map((s) => ({ domain: s[0], segs: s.slice(2) }));
  } catch { value = []; }
  _incomingSavesCache = { key, value };
  return value;
}

/**
 * F44: what GitHub's copy (origin/main as last fetched) holds at these paths, in ONE git child, for
 * lane-arrived.js. Map path → Buffer; a path it does not hold is absent. No fetch. Throws when git cannot answer.
 */
export async function readOriginFiles(paths, { gitDir } = {}) {
  const out = new Map();
  const origin = await originMainSha(gitDir);
  if (!origin) throw new Error('origin/main is not readable');
  const list = paths.filter((p) => typeof p === 'string' && !/[\r\n]/.test(p));
  if (!list.length) return out;
  const buf = (await gitArgv(['cat-file', '--batch'], { gitDir, raw: true, input: list.map((p) => `${origin}:${p}`).join('\n') + '\n' })).stdout;
  let off = 0;
  for (const p of list) {                             // answers come in the order asked
    const nl = buf.indexOf(10, off);
    if (nl < 0) throw new Error('git cat-file: a short answer');
    const head = buf.subarray(off, nl).toString('utf8');
    off = nl + 1;
    const m = /^[0-9a-f]{40,64} (\w+) (\d+)$/.exec(head);
    if (!m) continue;                                 // "… missing"
    const size = Number(m[2]);
    if (off + size > buf.length) throw new Error('git cat-file: a short answer');
    if (m[1] === 'blob') out.set(p, buf.subarray(off, off + size));
    off += size + 1;
  }
  return out;
}

/**
 * The saves (one per project · scope) a computer has on GitHub that are not
 * here yet. `isTheirs(machineSegment)` says whether a machine folder is that
 * computer's. A state path is `<project>/<scope>/<machine>/…` for a named
 * project, `<scope>/<machine>/…` for the domain's own. PURE.
 */
export function savesWaitingFrom(paths, isTheirs) {
  const out = new Map();
  for (const p of Array.isArray(paths) ? paths : []) {
    if (!p || !Array.isArray(p.segs) || p.segs[0] === 'foundations') continue;
    // v4.26.0 (W4): workers.json* (including .unreadable, .kept-*) is not a handoff save and never creates a waiting-save need.
    const leaf = p.segs[p.segs.length - 1];
    if (typeof leaf === 'string' && leaf.startsWith(WORKERS_FILENAME)) continue;
    let hit = null;
    if (p.segs.length >= 4 && isTheirs(p.segs[2])) hit = { project: p.segs[0], scope: p.segs[1], machine: p.segs[2] };
    else if (p.segs.length >= 3 && isTheirs(p.segs[1])) hit = { project: p.domain, scope: p.segs[0], machine: p.segs[1] };
    if (!hit || hit.scope === 'foundations') continue;
    const k = p.domain + '/' + hit.project + '/' + hit.scope;
    if (!out.has(k)) out.set(k, { domain: p.domain, ...hit });
  }
  return [...out.values()];
}

async function guardedCommit(subject, opts = {}) {
  try {
    await git(['commit', '-m', commitMessage(subject)], opts);
    return true;
  } catch (err) {
    if (!isCleanIndexError(err)) throw err;
    return false;
  }
}

const REPORT_SAMPLE = 25;
const bucket = () => ({ count: 0, files: [] });
const addTo = (b, p) => { b.count++; if (b.files.length < REPORT_SAMPLE) b.files.push(p); };

/**
 * What is and is not in the backup, from git's own lists. Local, no network,
 * writes nothing; never on the rail badge's hot path, because it walks the folder.
 */
async function buildBackupReport(scan, opts = {}) {
  const base = getDomainsDir();
  const nested = scan.nestedRepos;
  const inNested = (p) => nested.some((n) => p === n || p.startsWith(`${n}/`));
  const isHeld = (p) => isCredentialPath(p) || scan.secretPluginFiles.includes(p);

  const [{ stdout: stage }, { stdout: ignored }, { stdout: others }] = await Promise.all([
    gitArgv(['ls-files', '-s', '-z'], opts),
    gitArgv(['ls-files', '--others', '--ignored', '--exclude-standard', '-z'], opts),
    gitArgv(['ls-files', '--others', '--exclude-standard', '-z'], opts),
  ]);

  const report = {
    nestedRepos: nested,
    brokenLinks: [],
    credentialsLeftOut: bucket(),
    credentialsInRepo: bucket(),
    rawSources: bucket(),
    obsidianFiles: bucket(),
    ownRules: bucket(),
    housekeepingCount: 0,
    nonDomain: [],
    backedUpFiles: 0,
  };

  const tops = new Map();
  const noteBackedUp = (p) => {
    if (p === '.gitignore') return;
    report.backedUpFiles++;
    const parts = p.split('/');
    const top = parts.length === 1 ? null : parts[0];
    if (top && (top === '.obsidian' || top === '.curator' || existsSync(path.join(base, top, 'CLAUDE.md')))) return;
    if (!top && p === '.gitkeep') return;
    tops.set(top, (tops.get(top) || 0) + 1);
  };

  for (const rec of zSplit(stage)) {
    const p = rec.slice(rec.indexOf('\t') + 1);
    if (rec.startsWith('160000 ')) { report.brokenLinks.push(p); continue; }
    if (isHeld(p)) { addTo(report.credentialsInRepo, p); continue; }
    if (!inNested(p)) noteBackedUp(p);
  }
  for (const p of zSplit(others)) {
    if (inNested(p)) continue;
    if (isHeld(p)) addTo(report.credentialsLeftOut, p);
    else noteBackedUp(p);
  }
  for (const p of zSplit(ignored)) {
    if (inNested(p)) continue;
    if (isHeld(p)) { addTo(report.credentialsLeftOut, p); continue; }
    const kind = classifyLeftOut(p);
    if (kind === 'raw') addTo(report.rawSources, p);
    else if (kind === 'obsidian') addTo(report.obsidianFiles, p);
    else if (kind === 'housekeeping') report.housekeepingCount++;
    else addTo(report.ownRules, p);
  }
  report.nonDomain = [...tops.entries()]
    .map(([name, files]) => ({ name, files, isFolder: name !== null }))
    .sort((a, b) => (a.isFolder === b.isFolder ? String(a.name).localeCompare(String(b.name)) : a.isFolder ? -1 : 1));
  return report;
}

const nameJoin = (names) => {
  const shown = names.slice(0, 5);
  return shown.join(', ') + (names.length > shown.length ? `, and ${names.length - shown.length} more` : '');
};

/** The sentence that goes beside any result where something was not backed up. */
function notBackedUpWarning(report) {
  if (!report || !report.nestedRepos.length) return null;
  const n = report.nestedRepos.length;
  return `${n === 1 ? 'A folder was' : `${n} folders were`} not backed up: ${nameJoin(report.nestedRepos)} ` +
    `${n === 1 ? 'has its' : 'have their'} own git history, so nothing in ${n === 1 ? 'it' : 'them'} is on GitHub.`;
}

/** Report on a finished operation. A report that fails never fails the sync that succeeded. */
async function finishWithBackup(result, safety) {
  await undoneStaysOff();   // v4.26.0: what came in may hold a start that was undone here (start-runs.js)
  let backup = null;
  try { backup = await buildBackupReport(safety, safety.opts); } catch { /* unknown, so say nothing */ }
  if (backup) keepReport(backup);
  const waits = startsWaiting();
  return {
    ...result,
    ...(waits.length ? { startsWaiting: waits } : {}),
    backup,
    partial: !!(backup && backup.nestedRepos.length),
    warning: [notBackedUpWarning(backup), startsWaitingWarning(waits)].filter(Boolean).join(' ') || null,
    repairedLinks: safety.repaired,
    heldBack: safety.heldBack,
  };
}

/** GET /api/sync/backup-report: writes nothing, not even info/exclude. */
export async function getBackupReport() {
  if (!isConfigured()) return { configured: false };
  const scan = await scanForSafety();
  const report = await buildBackupReport(scan);
  keepReport(report);
  return { configured: true, ...report };
}

// v4.12.0 (C-10): the last backup report built in this process, so the cheap
// /status poll can say "a secret is in the repository" without walking the
// folder. null until a report is built (then nothing is claimed).
let _lastReport = null;
function keepReport(report) {
  if (!report || typeof report !== 'object') return;
  _lastReport = {
    secretsInRepo: report.credentialsInRepo && Number.isInteger(report.credentialsInRepo.count) ? report.credentialsInRepo.count : 0,
    nestedRepos: Array.isArray(report.nestedRepos) ? report.nestedRepos.slice() : [],
    housekeeping: Number.isInteger(report.housekeepingCount) ? report.housekeepingCount : null,
    nonDomain: Array.isArray(report.nonDomain) ? report.nonDomain.slice(0, 50) : [],
    reportAt: new Date().toISOString(),
  };
}
export function lastBackupReportSummary() { return _lastReport ? { ..._lastReport } : null; }
/** TEST-ONLY */
export function __setLastReportForTest(r) { _lastReport = r ? { ...r } : null; }

/**
 * The user's answer at connect: "leave these folders out". Only a top-level
 * folder that is not a domain qualifies, checked here and not by the client.
 * Written to the folder's .gitignore, so it holds on every computer.
 */
async function applyLeaveOut(names) {
  if (!Array.isArray(names) || !names.length) return;
  const base = getDomainsDir();
  const lines = [];
  for (const name of names) {
    const sound = typeof name === 'string' && name && name !== '.' && name !== '..' && !/[/\\\r\n]/.test(name) &&
      existsSync(path.join(base, name)) && !existsSync(path.join(base, name, 'CLAUDE.md'));
    if (!sound) {
      throw refusal('invalid-leave-out', 'Only a folder at the top of your knowledge folder that is not a domain can be left out.');
    }
    lines.push(anchoredIgnoreLine(name, { dir: true }));
  }
  const p = path.join(base, '.gitignore');
  let existing = '';
  try { existing = await readFile(p, 'utf8'); } catch { /* ensureDomainsGitignore writes it first */ }
  const have = new Set(existing.split('\n').map((l) => l.trim()));
  const add = lines.filter((l) => !have.has(l));
  if (add.length) {
    await writeFileAtomic(p, (existing && !existing.endsWith('\n') ? existing + '\n' : existing) + add.join('\n') + '\n', 'utf8');
  }
}

/** Does the domains folder hold at least one domain directory? */
async function domainsFolderHasContent() {
  try {
    const entries = await readdir(getDomainsDir(), { withFileTypes: true });
    return entries.some((e) => e.isDirectory() && !e.name.startsWith('.'));
  } catch { return false; }
}

// ── Public API ────────────────────────────────────────────────────────────────

export function isConfigured() {
  return existsSync(currentGitDir()) && existsSync(currentConfigFile());
}

/**
 * The Backup repository's address as getStatus() says it (`github.com/owner/repo`),
 * read from the settings file alone — no git child, no status reading (v4.17.1,
 * review M4: Setup's one-press update needs only the owner, and must never wait
 * on a full status reading after its own write). null when not connected.
 */
export async function backupRepoUrl() {
  if (!isConfigured()) return null;
  const config = await loadConfig();
  return config && typeof config.repoUrl === 'string' && config.repoUrl ? displayUrl(config.repoUrl) : null;
}

/**
 * Backup's repository on github.com as `{owner, repo}`, or null (not connected, or not on github.com).
 * Read from the RAW address in the settings file, the one push and pull use (buildRemoteUrl), never from
 * the display form above or getStatus().repoUrl (`github.com/owner/repo`), which parseGitHubRemote
 * rightly refuses: it has no scheme, so its host is not known (v4.21.0, Phone & web said "your Backup is
 * not on GitHub" after every real backup because it parsed the display form). No git child.
 */
export async function backupGitHubRepo() {
  if (!isConfigured()) return null;
  const config = await loadConfig();
  return config && typeof config.repoUrl === 'string' ? parseGitHubRemote(config.repoUrl) : null;
}

// ── "Last synced": a recorded fact, not a commit date (v3.72.1) ─────────────
//
// Stored in the sync repo's OWN git config (`curator.lastSyncAt`), not in
// .sync-config.json: that file holds the PAT and is rewritten only on
// connect, and rewriting a credential file on every sync to carry a
// timestamp would be a new write path for no gain. The git config is
// machine-local (never pushed), already belongs to exactly this repo, and an
// install that ADOPTED another's repo shares its sync history and therefore,
// correctly, its last-sync time. `git config` writes through a lock file and
// keeps the file's mode; the chmod below is a belt for that file, which also
// carries the tokenised remote URL.
const LAST_SYNC_KEY = 'curator.lastSyncAt';

// ── The folder Sync backs up is a recorded fact (v4.1.2, audit O1) ───────────
//
// THE INCIDENT THIS PREVENTS. git() binds `--work-tree` to getDomainsDir() at
// call time, and staging is `git add -A`. So after the knowledge folder was
// changed (Settings › Knowledge base, Domains › Use existing folder, a
// `--domains-path`, an edited config file) the next Sync committed the NEW
// folder as the whole wiki and pushed the deletion of every domain the old
// one held. Measured: a remote holding history/ and physics/ held only
// cooking/ after one sync. The old folder and git history kept the files, but
// every other computer would have removed them on its next pull.
//
// Two layers. The routes that change the folder refuse while Sync is
// connected (src/routes/config.js). This one is the floor under every other
// way: the folder each successful connect or sync ran over is written to the
// sync repo's own git config (machine-local, never pushed, beside
// curator.lastSyncAt), and push() and pull() refuse before touching anything
// when the current folder is another one. A repo with no record yet (every
// install before v4.1.2, until its first sync) is checked by what it tracks:
// if NOT ONE of the top-level names in its index exists in the current
// folder, that folder is not the one it backed up. That check can only
// refuse, never send, and the record is written by the first sync it lets
// through, so it stops applying after one sync.
const WORK_TREE_KEY = 'curator.workTree';

// THE REAL FOLDER, recorded too (v4.2.1; v4.1.2 final audit F1). The record
// above holds the folder as the setting spells it, and comparableFolder()
// resolves BOTH sides at compare time, so a setting that names a link stayed
// "unchanged" after the link was pointed at another vault: both sides resolved
// to the new target and Sync replaced the remote with it. So the folder's
// realpath is written beside it on every good sync, and compared as recorded
// (never resolved again: the stored path is the fact; re-resolving it would
// follow the same moved link). When present it is the one authority: the
// knowledge folder is the synced one exactly when it resolves to that path.
// An install with no real record (every one before v4.2.1) keeps the checks it
// had and is recorded on its next good sync, so nobody is locked out. A
// current folder whose realpath cannot be taken falls back to those checks too
// (the deletion guard below still counts what a sync would remove).
// Legitimate spellings still pass: a symlinked home, /tmp vs /private/tmp,
// another letter case on APFS (realpath answers the name as stored) and a
// trailing slash all resolve to the recorded real path.
const WORK_TREE_REAL_KEY = 'curator.workTreeReal';

// Two sentences, and each names only a way out that works (v4.1.2, candidate
// audit N2/N3). With a record, the folder routes accept the recorded folder
// while Sync is connected (src/routes/config.js), so "set it back in
// Settings" is a real remedy, and the sentence names the folder, which after
// a "Start fresh" on a damaged settings file nobody may remember. Without a
// record (the legacy check) there is no folder to go back to, so the only way
// out named is Disconnect.
const folderChangedMessage = (recorded) =>
  'Your knowledge folder is not the one Backup uses on this computer, so Backup stopped before ' +
  'sending or receiving anything. Backing up now would remove the other folder\u2019s pages from ' +
  `GitHub. Nothing was changed. To keep backing up the folder you had, set the knowledge folder back ` +
  `to it in Settings: ${recorded}. To back up this folder instead, open Backup, choose Disconnect, then ` +
  'connect again: connecting shows what it would change before it changes anything.';
// The setting still names the same path, but it now leads to another folder
// on disk (a link pointed elsewhere, another drive under the same name).
const folderMovedMessage = (recordedReal) =>
  'Your knowledge folder now leads to a different folder on disk than the one Backup uses on this ' +
  'computer, so Backup stopped before sending or receiving anything. Backing up now would remove the other ' +
  'folder\u2019s pages from GitHub. Nothing was changed. To keep backing up the folder you had, point the ' +
  `knowledge folder back to it, or set it to that folder in Settings: ${recordedReal}. To back up this folder ` +
  'instead, open Backup, choose Disconnect, then connect again: connecting shows what it would change before ' +
  'it changes anything.';
// The recorded real path is no longer a folder of its own: it is gone, or a
// link stands at it (a cloud provider that moved its folder, a home moved to
// another disk; v4.2.1 audit m1). "Set it to that folder" cannot be followed
// then (the path leads to the current folder), and the current folder may be
// the same knowledge, so the sentence says neither.
const folderGoneMessage = (recordedReal) =>
  'Your knowledge folder now leads to a different folder on disk than the one Backup uses on this ' +
  `computer (${recordedReal}), and that folder is no longer there: it was moved or removed, or a link now ` +
  'stands in its place. So Backup stopped before sending or receiving anything. Nothing was changed. If the ' +
  'folder is on a drive or in a cloud folder that is not available right now, make it available and back up ' +
  'again. If you moved it yourself, open Backup, choose Disconnect, then connect again: connecting shows what ' +
  'it would change before it changes anything.';
const FOLDER_CHANGED_LEGACY_MESSAGE =
  'Your knowledge folder holds none of the domains Backup covers on this computer, so Backup stopped ' +
  'before sending or receiving anything. Backing up now would remove those domains from GitHub. ' +
  'Nothing was changed. To go back to the folder you had, set the knowledge folder back to it in ' +
  'Settings (it must still hold every file Backup covers). To back up this folder instead, open Backup, ' +
  'choose Disconnect, then connect again: connecting shows what it would change before it changes anything.';

/**
 * A folder path in one comparable spelling. Only what the OS itself treats as
 * the same folder is folded (candidate audit N4: the record used to be
 * trimmed, so a folder whose name ends in a space never matched):
 *   · path.resolve — `.`, `..` and doubled separators name the same folder;
 *   · realpath     — a link to the folder IS the folder, and on macOS it
 *                    answers the name as stored, so another letter case or
 *                    Unicode form of the same folder compares equal;
 *   · one trailing separator — `/x/` and `/x` are one folder;
 *   · lower case on Windows only — NTFS names compare case-insensitively.
 * Spaces, dots and every other character are kept exactly.
 */
function comparableFolder(p) {
  let r = path.resolve(String(p));
  try { r = realpathSync.native(r); } catch { /* keep the resolved path */ }
  r = r.replace(/[\\/]+$/, '') || r;
  return process.platform === 'win32' ? r.toLowerCase() : r;
}

/**
 * The folder's real path in the same comparable spelling, or null when it
 * cannot be taken (the folder is missing or unreadable). Resolved once, here.
 */
function realFolderOf(p) {
  let r;
  try { r = realpathSync.native(path.resolve(String(p))); } catch { return null; }
  r = r.replace(/[\\/]+$/, '') || r;
  return process.platform === 'win32' ? r.toLowerCase() : r;
}

/** A RECORDED real path in comparable spelling: never resolved again (see WORK_TREE_REAL_KEY). */
function comparableRecordedReal(p) {
  const r = String(p).replace(/[\\/]+$/, '') || String(p);
  return process.platform === 'win32' ? r.toLowerCase() : r;
}

/**
 * The folder recorded in this repo's OWN config, exactly as written (no
 * trim: a name may end in a space), or null when none is recorded (git's exit
 * 1). `--local`, so a global or system setting is never read as the record.
 * Any other git failure throws: it is not "no record". `key` is
 * curator.workTree (the default) or curator.workTreeReal.
 */
async function readRecordedFolder(opts = {}, key = WORK_TREE_KEY) {
  const r = await gitArgv(['config', '--local', '--null', '--get', key], { ...opts, okCodes: [1] });
  if (r.code === 1) return null;
  const v = r.stdout.endsWith('\0') ? r.stdout.slice(0, -1) : r.stdout;
  return v === '' ? null : v;
}

/**
 * The same read for the folder routes, which are synchronous. Null when there
 * is no record OR it cannot be read: the routes then refuse, which is the
 * safe answer.
 */
function readRecordedFolderSync(key = WORK_TREE_KEY) {
  try {
    const out = execFileSync('git', [
      ...GIT_CONFIG_ARGS, `--git-dir=${currentGitDir()}`, 'config', '--local', '--null', '--get', key,
    ], { cwd: ROOT, env: GIT_ENV, timeout: 10000, windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const v = out.endsWith('\0') ? out.slice(0, -1) : out;
    return v === '' ? null : v;
  } catch { return null; }
}

/**
 * For src/routes/config.js (candidate audit N2): is `p` the folder this
 * connected install's Sync recorded? Setting the knowledge folder back to it
 * is the way back to safety, so the routes allow exactly that while Sync is
 * connected. False when nothing is recorded.
 */
export function isRecordedSyncFolder(p) {
  if (!isConfigured() || typeof p !== 'string' || !p) return false;
  const rec = readRecordedFolderSync();
  if (rec === null) return false;
  const real = readRecordedFolderSync(WORK_TREE_REAL_KEY);
  const pReal = real !== null ? realFolderOf(p) : null;
  if (pReal !== null) return pReal === comparableRecordedReal(real);
  return comparableFolder(rec) === comparableFolder(p);
}

/**
 * True when Sync is connected, has a record, and the current folder is not
 * it: the 'folder-changed' state. The picker route then opens its dialog
 * (the only folder it will accept is the recorded one).
 */
export function syncFolderIsElsewhere() {
  if (!isConfigured()) return false;
  const rec = readRecordedFolderSync();
  if (rec === null) {
    // Legacy (audit M2): elsewhere when the current folder lacks a file Sync
    // backs up, so the picker opens and a folder holding them all is accepted.
    const files = legacyTrackedFilesSync();
    return !!files && !holdsEvery(getDomainsDir(), files);
  }
  const real = readRecordedFolderSync(WORK_TREE_REAL_KEY);
  const curReal = real !== null ? realFolderOf(getDomainsDir()) : null;
  if (curReal !== null) return curReal !== comparableRecordedReal(real);
  return comparableFolder(rec) !== comparableFolder(getDomainsDir());
}

/**
 * The legacy case (no record: an install that has not synced since v4.1.2),
 * for the folder routes (v4.2.1 audit M2). Every tracked file, read from the
 * index, or null when there is no record to defer to, nothing tracked, or
 * the list cannot be read. Hygiene files and the folder's own .gitignore are
 * left out: the app rewrites and removes those itself.
 */
function legacyTrackedFilesSync() {
  if (!isConfigured() || readRecordedFolderSync() !== null) return null;
  try {
    const out = execFileSync('git', [
      ...GIT_CONFIG_ARGS, `--git-dir=${currentGitDir()}`, 'ls-files', '-z',
    ], { cwd: ROOT, env: GIT_ENV, timeout: 20000, windowsHide: true, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
    const files = zSplit(out).filter((f) => f !== '.gitignore' && !isHygieneJunkPath(f));
    return files.length ? files : null;
  } catch { return null; }
}
const holdsEvery = (dir, files) => files.every((f) => existsSync(path.join(dir, f)));

/**
 * For src/routes/config.js: may the knowledge folder be set to `p` while Sync
 * is connected? Yes for the recorded folder; with no record (legacy), yes for
 * a folder that holds every file Sync backs up, so the way back after a
 * legacy refusal is open (audit M2). The deletion guard still checks the next
 * sync.
 */
export function isTrackedSyncFolder(p) {
  if (isRecordedSyncFolder(p)) return true;
  if (typeof p !== 'string' || !p) return false;
  const files = legacyTrackedFilesSync();
  return !!files && holdsEvery(p, files);
}

/**
 * For src/routes/config.js: true when Sync is connected with NO record (the
 * legacy case). The route then says so in its own sentence, because neither
 * "connected to your current folder" nor "the folder you had before" is
 * known to be true.
 */
export function syncFolderUnrecorded() {
  return isConfigured() && readRecordedFolderSync() === null && legacyTrackedFilesSync() !== null;
}

/** Throws the 'folder-changed' refusal when the folder is not the synced one. */
async function assertSyncedFolderUnchanged(opts = {}) {
  const current = getDomainsDir();
  const recorded = await readRecordedFolder(opts);
  if (recorded !== null) {
    // The real path, when recorded beside the path (v4.2.1), is the authority.
    const recordedReal = await readRecordedFolder(opts, WORK_TREE_REAL_KEY);
    const currentReal = recordedReal !== null ? realFolderOf(current) : null;
    if (currentReal !== null && currentReal === comparableRecordedReal(recordedReal)) return;
    const samePath = comparableFolder(recorded) === comparableFolder(current);
    if (currentReal === null && samePath) return;
    // The setting names another folder: say which one to set back. The same
    // setting now leading somewhere else: say that the folder moved.
    if (!samePath) throw refusal('folder-changed', folderChangedMessage(recorded), { field: 'domainsPath', syncedFolder: recorded });
    // Is the recorded real path still a folder of its own (its real path is
    // itself)? Only then can the person be told to set the folder to it.
    const stillThere = realFolderOf(recordedReal) === comparableRecordedReal(recordedReal);
    throw refusal('folder-changed', stillThere ? folderMovedMessage(recordedReal) : folderGoneMessage(recordedReal),
      { field: 'domainsPath', syncedFolder: recordedReal, realPathChanged: true, ...(stillThere ? {} : { syncedFolderGone: true }) });
  }
  // A failure to list is a failure, never "nothing tracked" (it would let
  // the sync through and record whatever folder is current).
  const tracked = zSplit((await git(['ls-files', '-z'], opts)).stdout);
  const tops = new Set(tracked.map((p) => p.split('/')[0]).filter((n) => n && n !== '.gitignore'));
  if (!tops.size) return;
  if ([...tops].some((t) => existsSync(path.join(current, t)))) {
    // Plausibly the folder it tracks. NOT recorded here (v4.2.1 audit M2):
    // the deletion guard may still refuse this run, and a refusal changes
    // nothing, the record included. recordSyncSuccess() records it once a
    // sync has gone through; until then this legacy check stands.
    return;
  }
  throw refusal('folder-changed', FOLDER_CHANGED_LEGACY_MESSAGE, { field: 'domainsPath' });
}

// The folder this sync went through with: the path and, beside it, the real
// path. Written only once a sync got past the folder check AND the deletion
// guard (audit M2: never by the check itself).
async function recordSyncFolder(gitDir) {
  try {
    await git(['config', WORK_TREE_KEY, getDomainsDir()], gitDir ? { gitDir } : {});
  } catch { /* the legacy check above still stands for a repo with no record */ }
  // The real path beside it (v4.2.1), as realpath answers it. Not written
  // when it cannot be taken: the checks above stand for that repo.
  try {
    const real = realpathSync.native(path.resolve(getDomainsDir()));
    await git(['config', WORK_TREE_REAL_KEY, real], gitDir ? { gitDir } : {});
  } catch { /* the path record still stands */ }
  // git rewrites the config file (it holds the remote's credential): 0600.
  await chmod(path.join(gitDir || currentGitDir(), 'config'), 0o600).catch(() => {});
}

async function recordSyncSuccess(gitDir) {
  const at = new Date().toISOString();
  await recordSyncFolder(gitDir);
  try {
    await git(['config', LAST_SYNC_KEY, String(at)], gitDir ? { gitDir } : {});
    await chmod(path.join(gitDir || currentGitDir(), 'config'), 0o600).catch(() => {});
  } catch { /* a stamp that cannot be written must never fail a sync that succeeded */ }
  // v4.17.0 gate (bug 5): what this backup brought in is no longer "waiting";
  // the ONE needs-summary re-checks every project at its next read.
  try { (await import('./needs-summary.js')).noteBackupSucceeded(at); } catch { /* never fails a sync */ }
  return at;
}

async function readLastSyncStamp() {
  try { return await askLastSyncStamp(); } catch { return null; }
}
/** The same, but a git that did not answer throws: null is only "never recorded" (exit 1). */
async function askLastSyncStamp() {
  const { stdout } = await gitArgv(['config', '--get', LAST_SYNC_KEY], { okCodes: [1] });
  const v = stdout.trim();
  return v && Number.isFinite(Date.parse(v)) ? v : null;
}

const zList = (out) => String(out || '').split('\0').map((s) => s.trim()).filter(Boolean);

/**
 * The staging guard's test (dropUnsafeFromIndex), as ONE function for every
 * count of what Sync sends: a credential-shaped name, or an Obsidian plugin
 * settings file on disk that holds a key (read inside the folder, never
 * returned). Such a file is never sent, so it is not "waiting": the sentence,
 * the Up row, Pro's Up and By domain all leave it out, and say how many as
 * `heldBack` (sync fix round, audit 5).
 */
function makeHeldUp(base) {
  const memo = new Map();
  return (p) => {
    if (isCredentialPath(p)) return true;
    if (!isPluginSettingsPath(p)) return false;
    if (!memo.has(p)) {
      let v = false;
      try { v = pluginSettingsHoldSecret(readFileSync(path.join(base, p), 'utf8')); } catch { v = false; }
      memo.set(p, v);
    }
    return memo.get(p);
  };
}

/**
 * What has not reached GitHub, in FILES — the SAME unit push() reports. The
 * union of: files changed against HEAD (staged or not), untracked files one
 * by one (`ls-files --others`, never a collapsed folder), and the files of
 * commits origin/main does not have (merge-base diff, push()'s own formula).
 * Local only: reads the remote-tracking ref as last fetched, never fetches.
 *
 * Every git call is a READ that never takes index.lock (gitRead, audit 4),
 * and a file Sync never sends is not counted but said (`heldBack`) — the one
 * rule getPendingChanges() keeps too, so its `up.total` is this `files`.
 */
async function readUp() {
  // v4.17.1 (E4): the five questions countNotOnGitHub() and getPendingChanges()
  // both asked, asked ONCE — one work-tree diff (one index copy) whose
  // --name-status answers both the count and the list.
  const { head, haveOrigin, unpushedCommits, committed } = await keptByRefs('up', readUpCommitted, (v) => v.whole);
  const work = new Map();        // uncommitted: path → change
  if (head) {
    const { stdout } = await gitReadWorktreeDiff(['diff', '--name-status', '-z', 'HEAD']);
    for (const [p, change] of parseNameStatusZ(stdout)) work.set(p, change);
  } else {
    const { stdout } = await gitRead(['ls-files', '-z']);
    for (const p of zList(stdout)) work.set(p, 'new');
  }
  const { stdout: untracked } = await gitRead(['ls-files', '-z', '--others', '--exclude-standard']);
  // A start that stopped halfway waits: it is not pending, startsWaiting() says it.
  let halfMade = [];
  try { halfMade = unfinishedStartPaths(); } catch { /* the press refuses */ }
  for (const p of zList(untracked)) if (!isUnder(p, halfMade)) work.set(p, 'new');
  return { head, haveOrigin, unpushedCommits, work, committed: new Map(committed) };
}
/** The half of readUp() that only the git dir's own files decide (keptByRefs). `whole`: every question was answered, none by its failure. */
async function readUpCommitted() {
  let head = true;
  try { await gitRead(['rev-parse', '--verify', '-q', 'HEAD']); } catch { head = false; }
  const committed = new Map();   // in commits GitHub does not have: path → change
  let haveOrigin = false;
  let unpushedCommits = null;
  let whole = head;
  if (head) {
    try { await gitRead(['rev-parse', '--verify', '-q', 'refs/remotes/origin/main']); haveOrigin = true; } catch { haveOrigin = false; whole = false; }
    if (haveOrigin) {
      const { stdout: ahead } = await gitRead(['rev-list', '--count', 'origin/main..HEAD']);
      unpushedCommits = parseInt(ahead.trim(), 10) || 0;
      if (unpushedCommits > 0) {
        const { stdout: baseOut } = await gitRead(['merge-base', 'HEAD', 'origin/main']).catch(() => { whole = false; return { stdout: '' }; });
        const base = baseOut.trim();
        const { stdout: names } = await gitRead(['diff', '--name-status', '-z', base ? `${base}..HEAD` : 'origin/main..HEAD']);
        for (const [p, change] of parseNameStatusZ(names)) committed.set(p, change);
      }
    } else {
      // Never pushed: push() would send every tracked file — count them.
      const { stdout: tracked } = await gitRead(['ls-files', '-z']);
      for (const p of zList(tracked)) committed.set(p, 'new');
    }
  }
  return { head, haveOrigin, unpushedCommits, committed, whole };
}

async function countNotOnGitHub(up = null) {
  const u = up || await readUp();
  const held = makeHeldUp(getDomainsDir());
  const uncommitted = new Set(u.work.keys());
  const all = new Set(uncommitted);
  for (const p of u.committed.keys()) all.add(p);
  let heldBack = 0;
  for (const p of all) if (held(p)) heldBack++;
  let heldUncommitted = 0;
  for (const p of uncommitted) if (held(p)) heldUncommitted++;
  return { files: all.size - heldBack, uncommitted: uncommitted.size - heldUncommitted, unpushedCommits: u.unpushedCommits, heldBack };
}

export async function getStatus() {
  if (!isConfigured()) return { configured: false };
  if (!_statusCacheOn) return computeStatus();
  const watched = ensureFolderWatch();
  // A copy per caller: a caller that adds a field never changes the kept reading.
  return (watched ? statusMemoWatched : statusMemo).get('', statusFingerprint()).then((v) => structuredClone(v));
}

async function computeStatus() {
  if (!isConfigured()) return { configured: false };
  const config = await loadConfig();
  try {
    const up = await readUp();
    const pending = await countNotOnGitHub(up);
    const lastSync = await keptByRefs('last-sync', askLastSyncStamp).catch(() => null);
    // The folder this backup is bound to (the Sync page's Connection tab,
    // phase 5): the recorded curator.workTree, as recorded, plus a `~/...`
    // spelling for the screen. Null when nothing is recorded yet (an install
    // before v4.1.2 until its first sync) or the record cannot be read.
    let workTree = null;
    try { workTree = await keptByRefs('folder', readRecordedFolder); } catch { workTree = null; }

    return {
      configured: true,
      // v3.72.1: the number of FILES whose current version has not reached
      // GitHub — uncommitted files UNION the files of commits origin/main
      // does not have. It used to be `git status --porcelain`'s line count
      // alone, which (1) never saw a commit that was made but not pushed —
      // "Pull only" auto-commits and never pushes, and a push whose `git
      // push` failed leaves its commit behind — so the rail badge vanished
      // over work GitHub did not have; and (2) printed a new folder as ONE
      // line however many files it held, while the push afterwards reported
      // the real file count. One formula now, the push's own — see
      // countNotOnGitHub().
      changesCount: pending.files,
      uncommittedCount: pending.uncommitted,
      // Commits here that origin/main (as last fetched — no network on this
      // path) does not have. Null when there is no origin/main yet.
      unpushedCommits: pending.unpushedCommits,
      // v3.72.1: the time of the last SUCCESSFUL exchange with GitHub — a
      // push that reached it, a pull, or a connect that completed — recorded
      // by this module at that moment (recordSyncSuccess()). It used to be
      // `git log -1 %ci`, the newest commit's date: after a fast-forward pull
      // that is when the OTHER machine committed, and after a failed push it
      // is a local commit that never reached GitHub. Null when no sync has
      // been recorded yet (an install connected before v3.72.1 records its
      // first on its next sync) — never back-filled from a commit date.
      lastSync,
      repoUrl: config ? displayUrl(config.repoUrl) : null,
      // v3.32.0: is this install ALREADY in the split state — a second sync
      // repo governing a folder another install's repo also governs?
      //
      // setup()'s adoption closes the split for a connect made from now on.
      // It does NOTHING for an install that is already split, because setup()
      // does not run again. Those installs exist — the incident that produced
      // this work left one on the reporter's machine — so the app has to be
      // able to SAY so. It is not self-healed silently: switching a working
      // install onto a different git dir behind the user's back would orphan
      // whatever commits its own repo already holds, and doing that without
      // being asked is the same class of decision as the one that lost the
      // data. The Sync view renders the remedy (Disconnect, then Connect
      // again — the reconnect adopts) and the user chooses when.
      //
      // TWO existsSync calls and NO subprocess, deliberately: getStatus() is
      // on the rail badge's 60s hot path and every consumer depends on it
      // being instant. That is also why this reports only "a foreign repo is
      // present", not "and it points at the same remote" — the latter needs
      // `git config --get`, which is a process spawn. The stronger check runs
      // at connect time, where one extra process is free.
      splitSyncRepo: foreignSyncRepoPresent(),
      adoptedSyncRepo: !!configuredGitDir(),
      // Additive (phase 5): appended LAST so every earlier field is unchanged.
      workTree,
      workTreeShown: workTree === null ? null : tildeShown(workTree),
      // Sync fix round (audit 5), appended LAST: the files changed here that
      // Sync never sends (a credential-shaped name, a plugin settings file
      // holding a key). NOT in changesCount — the one rule the sentence, the
      // Up row, Pro's Up and By domain all keep — but said, never hidden.
      heldBack: pending.heldBack,
      // v4.26.0: starts that stopped halfway, not backed up yet; absent when there is none.
      ...((w) => (w.length ? { startsWaiting: w } : {}))(startsWaiting()),
      // v4.12.0 (C-10), additive: the needs (◆), computed WITHOUT walking the
      // folder (the report rules read the last report built in this process).
      ...(await statusNeeds({ pending: pending.files, lastSync, up })),
    };
  } catch (err) {
    // The same shape as every route: a sentence, the detail for support, a code.
    return { configured: true, ...describeSyncError(err) };
  }
}

/** `~/...` for a path under this user's home: a DISPLAY string only. */
function tildeShown(p) {
  let home = '';
  try { home = homedir(); } catch { home = ''; }
  if (typeof p !== 'string' || !home) return p;
  const h = home.replace(/[\\/]+$/, '');
  if (p === h) return '~';
  return p.startsWith(h + '/') || p.startsWith(h + '\\') ? '~' + p.slice(h.length) : p;
}

// ── What is pending, by domain and by file (phase 5, P5-D5) ─────────────────
//
// GET /api/sync/pending: the files the next sync sends (UP) and the files it
// brings in (DOWN), grouped by domain, with a capped list. LOCAL ONLY, like
// getStatus(): UP is countNotOnGitHub()'s own three sets (the same commands,
// with --name-status instead of --name-only, so its total is changesCount
// whenever nothing is held back), DOWN is HEAD..origin/main AS LAST FETCHED
// (the remote-tracking ref the rail's remote check updates; this never
// fetches). Writes nothing: every git call here is a read (diff, ls-files,
// rev-parse, rev-list, merge-base), argv-only through gitRead(), which passes
// `--no-optional-locks` so not even git's opportunistic index refresh is
// written (sync fix round, audit 4: `git diff HEAD` used to take index.lock
// and a Back up now pressed at that moment was refused sync-index-locked). The
// one file read is a plugin settings file, to decide whether Sync holds it back.
//
// THE HYGIENE FILTER, THE STAGING GUARD'S (dropUnsafeFromIndex), ONE RULE
// with /status (makeHeldUp): UP — a credential-shaped name (isCredentialPath)
// and an Obsidian plugin settings file that holds a key are never listed and
// never counted, because Sync does not send them; their NUMBER is returned
// (`heldBack`, also on /status), never a name. DOWN — a credential-shaped
// name on GitHub arrives with the next pull, so it is COUNTED (total,
// byDomain, as /remote-status counts it) and only its name is withheld
// (`down.unnamed`).
//
// CONTAINMENT: every path is work-tree-relative as git prints it with -z (no
// quoting). One that is absolute, has an empty, `.` or `..` segment, or
// resolves outside the knowledge folder is dropped.
export const PENDING_LIST_CAP = 200;

const CHANGE_OF_STATUS = { A: 'new', C: 'new', M: 'changed', T: 'changed', U: 'changed', D: 'deleted', R: 'renamed' };

/** Is `p` a work-tree-relative path that stays inside `base`? PURE. */
export function isContainedPendingPath(p, base) {
  if (typeof p !== 'string' || !p || p.includes('\0')) return false;
  if (p.startsWith('/') || /^[A-Za-z]:[\\/]/.test(p)) return false;
  if (!p.split('/').every((seg) => seg && seg !== '.' && seg !== '..')) return false;
  if (!base) return true;
  const root = path.resolve(base);
  return path.resolve(root, p).startsWith(root + path.sep);
}

/** The domain a path belongs to: its top folder; '' for a file at the top. PURE. */
export function pendingDomainOf(p) {
  const i = p.indexOf('/');
  return i === -1 ? '' : p.slice(0, i);
}

/** `diff --name-status -z` → [[path, change]]; a rename or copy names its new path, as --name-only does. PURE. */
export function parseNameStatusZ(out) {
  const f = String(out || '').split('\0');
  const rows = [];
  for (let i = 0; i < f.length;) {
    const status = f[i];
    if (!status) { i++; continue; }
    const kind = status[0];
    if (kind === 'R' || kind === 'C') {
      if (f[i + 2]) rows.push([f[i + 2], CHANGE_OF_STATUS[kind]]);
      i += 3;
    } else {
      if (f[i + 1]) rows.push([f[i + 1], CHANGE_OF_STATUS[kind] || 'changed']);
      i += 2;
    }
  }
  return rows;
}

/**
 * Contain, filter, count by domain, cap.
 *   held(p)   — a file Sync never SENDS (Up): not counted, only `heldBack`.
 *   unnamed(p) — a file that ARRIVES but whose name is never listed (Down: a
 *                credential-shaped name another computer sent): counted in
 *                `total` and `byDomain` like any file — it does come in — and
 *                said as `unnamed`, never named.
 * `truncated` is about the CAP only: the listed files plus the unnamed ones
 * account for `total` whenever it is false.
 */
function pendingGroup(entries, { base, cap, held = () => false, unnamed = () => false }) {
  // R6 (fix round 2): no prototype — a folder named "__proto__" or
  // "constructor" is counted like any other.
  const byDomain = Object.create(null);
  const files = [];
  let total = 0;
  let heldBack = 0;
  let hidden = 0;
  let cut = false;
  for (const e of entries) {
    if (!isContainedPendingPath(e.path, base)) continue;
    if (held(e.path)) { heldBack++; continue; }
    total++;
    const d = pendingDomainOf(e.path);
    byDomain[d] = (byDomain[d] || 0) + 1;
    if (unnamed(e.path)) { hidden++; continue; }
    if (files.length < cap) files.push({ ...e, domain: d });
    else cut = true;
  }
  return { total, byDomain, files, truncated: cut, heldBack, unnamed: hidden };
}

const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

export async function getPendingChanges({ cap = PENDING_LIST_CAP, up: upRead = null, upOnly = false } = {}) {
  if (!isConfigured()) return { configured: false };
  const lim = Number.isInteger(cap) && cap >= 0 ? Math.min(cap, PENDING_LIST_CAP) : PENDING_LIST_CAP;
  const base = getDomainsDir();

  // UP — countNotOnGitHub()'s sets (readUp, v4.17.1: one reading for both),
  // each file with its kind of change.
  const u = upRead || await readUp();
  const up = new Map();
  for (const [p, change] of u.work) up.set(p, { path: p, change, committed: false });
  for (const [p, change] of u.committed) if (!up.has(p)) up.set(p, { path: p, change, committed: true });
  const head = u.head;
  const haveOrigin = u.haveOrigin;

  // DOWN — HEAD..origin/main as last fetched. No fetch here. (`upOnly`:
  // oldestPendingAt reads only UP, so it asks nothing about DOWN.)
  const down = [];
  let downCommits = null;
  if (head && haveOrigin && !upOnly) {
    const { stdout: cnt } = await gitRead(['rev-list', '--count', 'HEAD..origin/main']);
    downCommits = parseInt(cnt.trim(), 10) || 0;
    if (downCommits > 0) {
      const { stdout: baseOut } = await gitRead(['merge-base', 'HEAD', 'origin/main']).catch(() => ({ stdout: '' }));
      const mb = baseOut.trim();
      if (mb) {
        const { stdout: names } = await gitRead(['diff', '--name-status', '-z', `${mb}..origin/main`]);
        const rows = parseNameStatusZ(names);
        // v4.13.0 (§6-7): the same rule as countIncoming — one total.
        const hbOnly = await heartbeatOnlyPaths(mb, 'origin/main', rows.map(([p]) => p));
        for (const [p, change] of rows) if (!hbOnly.has(p)) down.push({ path: p, change });
      }
    }
  }

  // ONE RULE FOR EVERY COUNT (sync fix round, audit 5). Up: the staging
  // guard's test (makeHeldUp — the same function countNotOnGitHub() uses, so
  // `up.total` is /status's `changesCount`); a held file is not counted,
  // only said (`heldBack`). Down: a credential-shaped name on GitHub DOES
  // arrive with the next pull, so it is counted in `total` and `byDomain`
  // exactly as /remote-status's `behindFiles` and `byDomain` count it, and
  // only its NAME is withheld (`unnamed`).
  const upG = pendingGroup([...up.values()].sort(byPath), { base, cap: lim, held: makeHeldUp(base) });
  const downG = pendingGroup(down.sort(byPath), { base, cap: lim, unnamed: (p) => isCredentialPath(p) });
  return {
    configured: true,
    cap: lim,
    up: { total: upG.total, byDomain: upG.byDomain, files: upG.files, truncated: upG.truncated, heldBack: upG.heldBack },
    down: {
      // null, never 0, when there is no origin/main to compare with yet.
      total: head && haveOrigin ? downG.total : null,
      commits: downCommits,
      byDomain: downG.byDomain,
      files: downG.files,
      truncated: downG.truncated,
      unnamed: downG.unnamed,
    },
    // The files changed here that Sync never sends (= up.heldBack; the field
    // /status's `heldBack` also carries).
    heldBack: upG.heldBack,
  };
}

// ── Remote status: "how much is waiting on GitHub" ───────────────────────────
//
// getStatus() above answers "what have I changed locally" from `git status
// --porcelain` — no network, and it must STAY that way: it is on the rail
// badge's hot path (a 60s timer plus every view change), and every other
// consumer in both frontends already depends on it being instant.
//
// Knowing what is waiting to be PULLED is a different question and it cannot
// be answered locally: it REQUIRES a `git fetch`. That is a real cost —
// latency, GitHub rate limit, battery — so it lives here behind its own
// endpoint, on its own deliberately slow cadence, and is never folded into
// getStatus().
//
// THREE independent bounds on that cost, because one is not enough:
//   1. The caller's cadence (see refreshSyncRemoteBadge in next/app.js).
//   2. This TTL cache — but read the correction below before trusting it.
//   3. An in-flight memo (_remoteInFlight), which is what actually bounds
//      CONCURRENT callers.
//
// CORRECTION, because this comment used to claim a guarantee the code did
// not have and that is exactly what stops the next reviewer looking. It
// read "the network call happens at most once per REMOTE_CHECK_TTL_MS per
// process", offered as protection against "a second browser tab". It was
// true only of STRICTLY SEQUENTIAL callers. The cache is read before the
// await and written after it, so every caller that arrives while a check is
// running misses: measured, a burst of 40 concurrent calls produced 40 real
// `git fetch` subprocesses and ZERO cache hits — and at N=2, two browser
// tabs booting, one of the two checks failed outright on the ref race
// described at gitFetch(). The memo at (3) is what makes the sentence true;
// the TTL bounds REPEATED checks over time, which is a different claim.
//
// This is the same reasoning as the ingest budget cap: bound the spend in
// the module that does the spending, not only at the call site. It matters
// more than a rate limit here, because server.js's cross-origin guard
// covers mutating methods only — this is a GET, so a page in another tab
// can drive it. It cannot read the response, but it could otherwise have
// spawned unbounded authenticated fetches on the user's PAT. (2) and (3)
// bound that to one in-flight check per TTL.
//
// HONESTY RULE, and it is the whole point of the null. A failed check
// resolves to `behindFiles: null`, NEVER 0. "We could not ask" and "there is
// nothing waiting" are different facts, and rendering the first as the
// second is exactly the failure v3.9.0's ring rule names — never show a
// reassuring number you have not measured. Callers must branch on null.
//
// A FETCH MUST NEVER TOUCH THE WORKING TREE. `git fetch` writes
// remote-tracking refs and FETCH_HEAD inside the git dir; it does not merge,
// check out, or modify a single file under the domains folder. That is what
// makes this safe to run on a timer while the user is working, and the
// offline suite asserts it by checksumming the tree across a call.
//
// Deliberately NOT wrapped in guardConcurrent at the route: a fetch does not
// take index.lock and cannot race a write the way pull()'s merge can.
//
// CORRECTION — this paragraph used to end "If it does collide with a
// concurrent pull over a ref lock, git fails, and the honesty rule above
// turns that into 'unknown' rather than a wrong number." That described the
// wrong victim, and reassuringly. Measured, the collision landed on the
// USER'S PULL, not on this check: pull()'s fetch was the one with no catch,
// so a background badge refresh ABORTED the user's sync 11 times in 12
// before the merge. The honesty rule below is real and still applies to
// THIS function's own failures; it never protected the other side of the
// race. Fixed in two places rather than by rewording: gitFetch() serialises
// every fetch in this process, and pull() now treats its own reporting
// fetch as non-fatal.
const REMOTE_CHECK_TTL_MS = 5 * 60 * 1000;

// A FAILED check is cached far more briefly than a successful one, and the
// asymmetry is deliberate. Both still bound the network cost, but they are
// answering different questions. A success is a fact that stays true until
// someone pushes; caching it for minutes is free. A failure usually means a
// closed laptop lid, a dropped VPN, a captive portal — conditions that clear
// in seconds — and caching THAT for five minutes would leave the badge
// stuck on "could not check GitHub" long after the network came back, which
// reads as a broken feature. Found while testing the recovery path live.
const REMOTE_CHECK_FAILURE_TTL_MS = 60 * 1000;

let _remoteCache = null; // { at: epochMs, payload }

// PURE. How long a given cached answer stays good. Extracted so the
// success/failure asymmetry can be asserted directly: proving it through
// getRemoteStatus() would need real elapsed time (a minute of it), and a
// timing-based assertion is precisely the kind this project deleted in
// v3.9.0 for flaking under CI load.
//
// The caller's own maxAgeMs always wins when it is SHORTER — a caller asking
// for fresher data than the default must never be handed staler data.
function remoteCacheTtl(payload, maxAgeMs) {
  if (payload && payload.remoteChecked) return maxAgeMs;
  return Math.min(maxAgeMs, REMOTE_CHECK_FAILURE_TTL_MS);
}

// A safe, bounded explanation for a failed remote check — see the call site.
// Only a WRITTEN sentence is returned here, never git's text, and never the
// generic "Sync couldn't finish" (this is a background check, not a sync).
export function remoteErrorMessage(err) {
  const d = describeSyncError(err, { background: true });
  if (d.code && d.code !== 'sync-failed' && !(err && err.curatorSyncCode)) return d.error;
  return 'Could not reach GitHub to check for incoming changes.';
}

/** The code behind remoteErrorMessage(): the rail's Sync tooltip (app.js syncBadgeTitle) names Replace token for a token code. */
export function remoteErrorCode(err) {
  const d = describeSyncError(err, { background: true });
  return d.code && d.code !== 'sync-failed' && !(err && err.curatorSyncCode) ? d.code : null;
}

// Any operation that moves HEAD or origin/main makes a cached answer stale.
// Called by push() and pull() so the badge reflects reality immediately after
// a sync instead of showing a number up to a TTL old.
function invalidateRemoteCache() {
  _remoteCache = null;
}

// Coalescing memo for a check that is already running. See the docblock
// above REMOTE_CHECK_TTL_MS for why the TTL cache alone was never the
// concurrency bound its own comment claimed.
let _remoteInFlight = null;

export async function getRemoteStatus({ maxAgeMs = REMOTE_CHECK_TTL_MS } = {}) {
  if (!isConfigured()) return { configured: false };

  // THE CACHE IS KEYED ON THE REPOSITORY, not merely on time, and that is
  // load-bearing rather than tidiness. invalidateRemoteCache() is called by
  // push() and pull() — NOT by setup() or disconnect() — so on the ordinary
  // "wrong repo, let me redo it" flow a freshly-repointed connection kept
  // answering with the OLD repo's number for up to a full TTL: measured,
  // priming against a repo 3 behind and then repointing config at a repo
  // with nothing waiting still returned {behindFiles:3, cached:true}, and
  // the rail showed "↓3" for a repo with nothing to pull. Keying makes that
  // unrepresentable instead of relying on every future mutating path
  // REMEMBERING to invalidate — which is precisely the guard-on-an-instance
  // shape that produced the bug. Deliberately no invalidate() calls added
  // to setup()/disconnect(): with the key they would be redundant, and a
  // redundant guard reads to the next reviewer as the one doing the work.
  const config = await loadConfig();
  const repoKey = (config && config.repoUrl) || null;

  const now = Date.now();
  if (_remoteCache && _remoteCache.repoKey === repoKey &&
      (now - _remoteCache.at) < remoteCacheTtl(_remoteCache.payload, maxAgeMs)) {
    return { ..._remoteCache.payload, cached: true };
  }

  // Concurrent callers share the one in-flight check. `cached` stays false
  // for all of them and that is accurate: a coalesced caller receives the
  // result of a real check that had not finished when it asked, which is
  // not the same fact as a TTL hit on a completed one.
  if (_remoteInFlight && _remoteInFlight.repoKey === repoKey) {
    return { ...(await _remoteInFlight.promise), cached: false };
  }

  const promise = runRemoteCheck(now, repoKey);
  _remoteInFlight = { repoKey, promise };
  try {
    return { ...(await promise), cached: false };
  } finally {
    // Only clear OUR entry: a later caller that already installed its own
    // must not have it wiped out from under it.
    if (_remoteInFlight && _remoteInFlight.promise === promise) _remoteInFlight = null;
  }
}

async function runRemoteCheck(now, repoKey) {
  let payload;
  try {
    // Timeout is deliberately shorter than pull()'s 120s: this runs
    // unattended on a timer, so a hanging network must degrade to "unknown"
    // quickly rather than pin an open request for two minutes.
    await gitFetch(['origin', 'main'], { timeout: 30000 });
    // Nothing waiting, and no ref moved since that was counted: still nothing waiting.
    const incoming = await keptByRefs('incoming', countIncoming, (v) => v.commits === 0);
    payload = {
      configured: true,
      remoteChecked: true,
      behindFiles: incoming.files,
      behindCommits: incoming.commits,
      files: incoming.preview,
      checkedAt: new Date(now).toISOString(),
      remoteError: null,
      remoteErrorCode: null,
      // Additive (phase 5): the incoming files per domain, from the full list.
      byDomain: incoming.byDomain || {},
    };
  } catch (err) {
    // null, not 0 — see the honesty rule above.
    payload = {
      configured: true,
      remoteChecked: false,
      behindFiles: null,
      behindCommits: null,
      files: [],
      checkedAt: new Date(now).toISOString(),
      // NEVER the raw error. sanitize() strips credentials out of a remote
      // URL, but not the absolute filesystem paths git puts in its own
      // messages — `git --git-dir="/Users/<name>/..." fetch origin main` —
      // and this endpoint is POLLED IN THE BACKGROUND, so anything here is
      // on the wire continuously rather than in response to a click. That is
      // the v3.3.0 path-leak shape (an error field carrying absolute paths
      // straight to the frontend), and there is nothing to trade for it:
      // friendlyError() already maps every failure a user can act on
      // (auth, network, no-repo) to a fixed sentence, and the rest are not
      // actionable anyway. Confirmed necessary by a live run against an
      // unreachable remote, which leaked two absolute paths.
      //
      // remoteErrorMessage() returns a mapped sentence only; an unrecognised
      // failure (describeSyncError's 'sync-failed') gets this check's own
      // sentence, because "Sync couldn't finish" is wrong for a background
      // check. (Until 2026-11-19 friendlyError's fallback was the raw git
      // text and this compared against it; the sibling routes now carry that
      // text as `detail` instead of as the message.) `remoteErrorCode` lets
      // the page offer Replace token when the code says the token was refused.
      remoteError: remoteErrorMessage(err),
      remoteErrorCode: remoteErrorCode(err),
    };
  }

  _remoteCache = { at: now, repoKey, payload };
  return payload;
}

export const SETUP_MODES = ['push', 'pull', 'merge'];

/**
 * Connect Personal Sync.
 *
 * READ THE INCIDENT WRITEUP at "Connect-time safety" above before changing
 * anything here. This function destroyed a user's working state, and the
 * shape of the fix is: nothing in it may overwrite a file under the domains
 * folder unless the caller has been told how many files and said yes.
 *
 * MODES
 *   'push'  — this folder is the truth. Commit it and push. Never writes the
 *             work tree. Unchanged from every prior version.
 *   'pull'  — the repo is the truth. Checks out over the folder. DESTRUCTIVE,
 *             and now refused when it would overwrite anything unless
 *             opts.confirmOverwrite is explicitly true.
 *   'merge' — NEW. Neither side is the truth. Commit the folder as this
 *             repo's first commit, then merge the remote into it. Nothing is
 *             overwritten irrecoverably, because the local side is committed
 *             BEFORE the merge and stays reachable from the merge's first
 *             parent.
 *
 * ADOPTION. If another Curator install's sync repo already governs this
 * domains folder and points at the same GitHub repository, this install uses
 * THAT repo instead of creating a second one. `mode` is then irrelevant —
 * the adopted repo already contains this folder's history, so there is
 * nothing to push up or pull down and, critically, NOTHING IS WRITTEN TO THE
 * WORK TREE AT ALL. That is the whole point: the split is closed without a
 * single file being replaced.
 *
 * If a foreign repo is found pointing at a DIFFERENT remote, this refuses.
 * Two sync repos over one folder pushing to two different GitHub
 * repositories is not a configuration anyone means, and silently creating it
 * is how the incident happened. The refusal names the other remote and the
 * escape hatch (disconnect the other install, or move/rename its
 * `.knowledge-git`).
 */
async function refuseIfOnlyNestedRepos(safety, gitDir, preexisting, adoptedDir) {
  if (!safety.nestedRepos.length) return;
  const report = await buildBackupReport(safety, { gitDir });
  if (report.backedUpFiles > 0) return;
  // Same rollback rule as the pull refusals below: a repo this call created must
  // not leave isConfigured() true with no config saved.
  if (!preexisting && !adoptedDir) await rm(gitDir, { recursive: true, force: true }).catch(() => {});
  throw refusal(
    'only-nested-repos',
    `Nothing here could be backed up: ${nameJoin(safety.nestedRepos)} ` +
    `${safety.nestedRepos.length === 1 ? 'has its' : 'have their'} own git history, and Backup cannot copy ` +
    'a folder like that. Choose that folder itself as your knowledge folder, and connect again.',
    { nestedRepos: safety.nestedRepos },
  );
}

export async function setup(repoUrl, token, mode, opts = {}) {
  if (!SETUP_MODES.includes(mode)) {
    throw refusal('invalid-mode', `mode must be one of ${SETUP_MODES.join(', ')}`);
  }
  // Checked before anything is written (audit S6/S9): a URL or token this
  // refuses leaves the knowledge folder and the git dir untouched.
  ({ repoUrl, token } = checkConnectInput(repoUrl, token));
  const remoteUrl = buildRemoteUrl(repoUrl, token);
  // v4.18.0: the fast lane's read-only cache belongs to ONE connection; a
  // connect (to this repository or another) starts from an empty one.
  await clearLaneCache().catch(() => {});
  // A connect that does not finish takes its .gitignore back out of the
  // folder (audit S9): left behind, it was an untracked copy of the remote's
  // own, and refused the Pull that followed a refused Push with "would
  // overwrite 0 files" (S1). See restoreFolderGitignore().
  const gitignore = await snapshotFolderGitignore(), press = {};
  try {
    return await connect(repoUrl, token, mode, { ...opts, [CLOUD_PRESS]: press }, remoteUrl, gitignore);
  } catch (err) {
    await restoreFolderGitignore(gitignore);
    throw err;
  } finally { await remakeSaves(press); }
}

async function snapshotFolderGitignore() {
  const p = path.join(getDomainsDir(), '.gitignore');
  let before = null;
  let unknown = false;
  // Only ENOENT is "there was none". Any other failure leaves the file's
  // earlier state unknown, and an unknown state is never "restored" (an
  // unlink of a file that could not be read is not a rollback).
  try { before = await readFile(p, 'utf8'); } catch (err) { before = null; unknown = !(err && err.code === 'ENOENT'); }
  return { path: p, before, after: undefined, unknown };
}

/**
 * Only when nothing can be relying on the file: no sync repository is left
 * for this install, and the file is byte-for-byte what this connect wrote (a
 * change made meanwhile by anything else is kept). A file that was there
 * before gets its old content back; one this connect created is removed.
 */
async function restoreFolderGitignore(snap) {
  if (!snap || snap.unknown || snap.after === undefined || snap.after === snap.before) return;
  if (isConfigured() || looksLikeGitDir(currentGitDir())) return;
  let now = null;
  try { now = await readFile(snap.path, 'utf8'); } catch { return; }
  if (now !== snap.after) return;
  try {
    if (snap.before === null) await unlink(snap.path);
    else await writeFileAtomic(snap.path, snap.before, 'utf8');
  } catch { /* best-effort: the connect's own error is the one to show */ }
}

async function connect(repoUrl, token, mode, opts, remoteUrl, gitignore) {
  // Not before a pull: the file would be an untracked collision with the remote's own,
  // which refused every second computer with "would overwrite 0 files".
  if (mode !== 'pull') await ensureDomainsGitignore();
  await applyLeaveOut(opts.leaveOut);
  try { gitignore.after = await readFile(gitignore.path, 'utf8'); } catch { gitignore.after = null; }

  const foreign = await detectForeignSyncRepo(repoUrl);

  if (foreign && !foreign.matchesRequestedRepo) {
    throw refusal(
      'foreign-sync-repo',
      'Another copy of The Curator already backs up this knowledge folder' +
      (foreign.folder ? `, through the folder ${foreign.folder},` : '') + ' and it is connected to a ' +
      'different repository. Connecting a second one would put two independent backup histories ' +
      'over the same files. Use that repository instead, or set that connection aside ' +
      '(Set aside renames that folder; nothing is deleted).',
      { otherOriginUrl: foreign.originUrl, otherRepoUrl: foreign.repoUrl, otherFolder: foreign.folder },
    );
  }

  if (foreign) {
    // ── ADOPT ────────────────────────────────────────────────────────────
    // Point this install at the existing repo. prepareRemote() re-inits it
    // (a documented no-op on an existing repo), refreshes the origin URL
    // with THIS install's token, and fetches. It does not check anything
    // out, does not reset, does not merge — the work tree is not touched by
    // this branch at all, which is the property that makes adoption safe to
    // do automatically.
    // The other install's address is put back if this does not finish (the
    // rollback note below): its repository must not be left on our token.
    const otherUrl = await originUrlOf(foreign.path);
    try {
      await prepareRemote(foreign.path, remoteUrl, 120000);
      await saveConfig(repoUrl, token, foreign.path);
    } catch (err) {
      await undoFailedConnect(foreign.path, { createdHere: false, keepAddress: true, previousUrl: otherUrl });
      throw err;
    }
    // The adopted repo's config now carries our PAT in the remote URL.
    // getCredentialFiles()'s 0600 startup sweep is anchored on
    // getSyncGitDir(), not on the adopted path, so harden it here rather
    // than leave a token at whatever umask `git init` produced. Best-effort:
    // a failed chmod must not fail a connect that otherwise succeeded.
    await chmod(path.join(foreign.path, 'config'), 0o600).catch(() => {});
    // Writes the work tree nothing; the next Sync does the staging.
    return finishWithBackup({ adopted: true, gitDir: foreign.path },
      await refreshSyncSafety({ gitDir: foreign.path }));
  }

  // currentGitDir(), NOT getSyncGitDir(). Two things depend on it: the
  // __setSyncTestOverrides seam (without which none of this is testable —
  // and setup() shipped untested for its whole life, which is how the
  // incident happened), and a RE-connect on an install that already adopted
  // another install's repo, which must keep using that repo rather than
  // quietly starting a second one beside it.
  const gitDir = currentGitDir();
  // Non-null only when this install has adopted. Carried through every
  // saveConfig() below, because saveConfig writes the whole file: dropping
  // the field would silently un-adopt on the next connect and re-open the
  // split.
  const adoptedDir = configuredGitDir();
  // Did this directory exist before we touched it? Decides whether a refusal
  // below is allowed to clean up after itself — see the rollback note.
  const preexisting = looksLikeGitDir(gitDir);
  // ROLLBACK OF A FAILED CONNECT (v4.1.2, audit S1/S4). Whatever went wrong —
  // a refused push, a rejected token, an unreachable host, a refusal below —
  // a connect that did not finish must leave the install as it found it:
  //   · a git dir THIS call created is removed. Before v4.1.2 a refused push
  //     left one behind holding a commit and a `main` branch, so the next
  //     Merge failed for good ("a branch named 'main' already exists") and
  //     Pull reported "would overwrite 0 files" (S1); and every failed
  //     connect left the token in its config, at the umask's mode, on an
  //     install that read "not connected" (S4).
  //   · a git dir that was already there keeps everything, and only its
  //     address is put back: the previous one if the install was connected
  //     (or the dir belongs to another install), none at all if it was not,
  //     so no token stays behind for a connection that does not exist.
  // `createdHere` is "the directory did not exist", not "was not a git dir":
  // a directory someone else put at that path is never deleted.
  const createdHere = !existsSync(gitDir);
  const wasConfigured = existsSync(currentConfigFile());
  const previousUrl = preexisting ? await originUrlOf(gitDir) : null;
  try {
    return await connectOwnRepo({ repoUrl, token, mode, opts, remoteUrl, gitDir, adoptedDir, preexisting, wasConfigured });
  } catch (err) {
    await undoFailedConnect(gitDir, { createdHere, keepAddress: wasConfigured || !!adoptedDir, previousUrl });
    throw err;
  }
}

/** The raw `origin` address of a git dir, or null. Never leaves this module. */
async function originUrlOf(gitDir) {
  try {
    const { stdout } = await git(['config', '--get', 'remote.origin.url'], { gitDir });
    return stdout.trim() || null;
  } catch { return null; }
}

/** See setup()'s rollback note. Best-effort: the connect's own error is the one the user needs. */
async function undoFailedConnect(gitDir, { createdHere, keepAddress, previousUrl }) {
  if (createdHere) {
    await rm(gitDir, { recursive: true, force: true }).catch(() => {});
    return;
  }
  if (!looksLikeGitDir(gitDir)) return;
  try {
    if (keepAddress && previousUrl) await git(['remote', 'set-url', 'origin', previousUrl], { gitDir });
    else if ((await originUrlOf(gitDir)) !== null) await git(['remote', 'remove', 'origin'], { gitDir });
  } catch { /* nothing more can be done here without risking the repository */ }
  await chmod(path.join(gitDir, 'config'), 0o600).catch(() => {});
}

/**
 * A git dir left by a connect that never finished (an earlier version did not
 * roll back, audit S1) can hold a commit on `main`. A pull checks out over the
 * folder as if the repository were new, so that commit would make `checkout
 * -b main` fail, and switching from it would DELETE every file it tracks that
 * the remote lacks. So the commit is set aside on its own branch (kept, never
 * deleted), HEAD is made unborn again and the index emptied. The work tree is
 * not touched: every file in it is then exactly as it is in a new repository,
 * untracked, and the measured overwrite check and git's own refusal see it so.
 * Only for an install that is not connected and has not adopted another
 * install's repository; returns the branch name, or null if nothing was done.
 */
async function setAsideUnfinishedConnect(gitDir) {
  if (!(await headExists({ gitDir }))) return null;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
  const aside = `curator-before-connect-${stamp}`;
  await git(['branch', '-f', aside, 'HEAD'], { gitDir });
  await git(['update-ref', '-d', 'refs/heads/main'], { gitDir }).catch(() => {});
  await git(['symbolic-ref', 'HEAD', 'refs/heads/main'], { gitDir });
  await git(['read-tree', '--empty'], { gitDir });
  return aside;
}

/** Does GitHub's `main`, as just fetched, hold no file at all? Anything unread answers false (keeps the refusal). */
async function remoteMainHasNoFiles(gitDir) {
  try {
    const { stdout } = await gitArgv(['ls-tree', '-z', 'refs/remotes/origin/main'], { gitDir });
    return stdout.length === 0;
  } catch { return false; }
}

/**
 * Is every path of origin/main that exists in the folder a regular file with
 * exactly the remote's bytes? One `ls-tree` and one `hash-object
 * --no-filters` (raw bytes, no line-ending conversion), never a checkout.
 * Anything it cannot vouch for (a directory or link in the way, a name with a
 * newline, a submodule) answers false, which keeps git's refusal.
 */
async function collisionsAreIdentical(gitDir) {
  try {
    const { stdout } = await gitArgv(['ls-tree', '-r', '-z', 'origin/main'], { gitDir });
    const base = getDomainsDir();
    const want = new Map();
    for (const rec of zSplit(stdout)) {
      const tab = rec.indexOf('\t');
      if (tab < 0) return false;
      const [mode, type, oid] = rec.slice(0, tab).split(' ');
      const p = rec.slice(tab + 1);
      // Only a path PROVEN absent is skipped (v4.1.2, audit N1): every lstat
      // error used to count as absent, so a local file where the repository
      // has a folder (ENOTDIR below it) was skipped and `checkout -f` removed
      // it. A file, link or anything else in place of a folder, and any error
      // but ENOENT, answers false and keeps git's refusal.
      const local = localPathState(base, p);
      if (local.state === 'absent') continue;           // created, not overwritten
      if (local.state !== 'present') return false;
      const st = local.st;
      if (type !== 'blob' || !/^100(644|755)$/.test(mode) || !st.isFile() || p.includes('\n')) return false;
      want.set(p, oid);
    }
    if (!want.size) return true;
    const paths = [...want.keys()];
    const { stdout: got } = await gitArgv(['hash-object', '--no-filters', '--stdin-paths'], {
      gitDir, input: paths.map((p) => path.join(base, p)).join('\n') + '\n',
    });
    const oids = got.split('\n').filter(Boolean);
    return oids.length === paths.length && paths.every((p, i) => oids[i] === want.get(p));
  } catch { return false; }
}

/**
 * v4.12.0 (C-1): publish this install's computer file. Never throws; returns
 * what publishComputerFile said (or {written:false, reason:'error'}).
 */
/**
 * v4.13.0: the path of one porcelain status line, whether or not the caller's
 * runner trimmed the line's leading space (" M a" and "M a" both give a).
 * A quoted path (the escaping of unusual names) is returned as written.
 */
export function porcelainPath(line) {
  return String(line || '').replace(/^\s*[ MADRCU?!]{1,2}\s+/, '');
}


/**
 * v4.13.0 (CONTRACT §1.6): `heartbeat: true` also records, in the same file,
 * WHEN this push happened (`seenAt`) and which agent harnesses were open here
 * at that moment (`open`, from openBridges — read-only, argv-only `ps`). push()
 * asks for it only when the push sends something else: the heartbeat rides a
 * backup push and never makes a push of its own (FINDINGS R3: a commit per beat
 * was the rejected option). `autoBackup` is this install's setting, always.
 */
export async function publishThisComputer({ syncConfigured, reason = null, heartbeat = false } = {}) {
  // TEST-ONLY switch for suites that count exact files per push (they predate
  // the computer file); never set in production.
  if (process.env.CURATOR_TEST_NO_COMPUTER_FILE === '1') return { written: false, reason: 'test-off' };
  try {
    // CONTRACT A13, for EVERY caller (push and PUT /api/computers/this, audit
    // L4): never into a folder that holds no domain — a brain built elsewhere
    // or an empty folder gets no `.curator` from a rename.
    const { listDomains } = await import('./files.js');
    if ((await listDomains()).length === 0) return { written: false, reason: 'no-domains' };
    // v4.12.1 (N-2): the ONE discovery, so a source checkout whose `domains/`
    // is the knowledge folder is published as this computer's sibling.
    const { localInstallsHere } = await import('./installs.js');
    const own = syncInstallId();
    let siblings = [];
    try { siblings = (await localInstallsHere()).map((x) => x.installId).filter((x) => x && x !== own); } catch { siblings = []; }
    let setting = null;
    try { setting = getComputerName(); } catch { setting = null; }
    let autoBackup;
    try { const { getAutoBackup } = await import('./config.js'); autoBackup = getAutoBackup(); } catch { autoBackup = undefined; }
    let hb = null;
    if (heartbeat) {
      let open = [];
      try {
        const { openBridges } = await import('./mcp-bridge-status.js');
        const r = await openBridges();
        if (r && r.checked) open = [...new Set(r.bridges.map((b) => b.harnessId).filter(Boolean))].sort().slice(0, 16);
      } catch { open = []; }
      hb = { open };
    }
    return await publishComputerFile({
      domainsDir: getDomainsDir(), installId: own, syncConfigured, setting, siblings, reason,
      heartbeat: hb, autoBackup,
    });
  } catch (err) {
    console.error('[sync] computer file not published:', scrubPaths(String(err && err.message)));
    return { written: false, reason: 'error' };
  }
}

/**
 * v4.21.0 (audit N-I1/N-I2): what a connect's push would delete from GitHub,
 * by push()'s own rules (sync-deletions.js), comparing HEAD as it will be
 * sent. Null when nothing needs asking: no remote, or no shared history (every
 * remote path is then kept), or under the limits.
 */
async function connectHeldDeletions(remote, gitDir) {
  if (!remote) return null;
  const { out } = await assessDeletions(remote, { gitDir, fromHead: true });
  return out && out.significant ? out : null;
}
function heldDeletionsWarning(s) {
  return `Connected, but nothing was sent to GitHub yet. ${deletionHeadline(s)} ` +
    `If you didn\u2019t delete ${s.count === 1 ? 'it' : 'these'} on purpose, do not confirm. ` +
    'Open Backup and press Back up now to see the list and decide.';
}

async function connectOwnRepo({ repoUrl, token, mode, opts, remoteUrl, gitDir, adoptedDir, preexisting, wasConfigured }) {
  // v4.12.0 (C-1): before the first commit of a push or merge connect.
  // v4.12.0 (C-1): NOT published at connect (CONTRACT amendment A13). A file
  // written here becomes part of what connect assesses: it turned "nothing
  // but a nested repository" into something to back up, changed the overwrite
  // count a merge/pull connect shows, and would block a merge that meets this
  // install's own file. The first Back up now publishes it.

  if (mode === 'push') {
    const remoteHasMain = await prepareRemote(gitDir, remoteUrl, 120000);
    await makeRoomToConnect(gitDir, remoteHasMain ? 'refs/remotes/origin/main' : null, opts[CLOUD_PRESS]);
    const safety = await refreshSyncSafety({ gitDir });
    await refuseIfOnlyNestedRepos(safety, gitDir, preexisting, adoptedDir);
    await stageAll(safety);
    try {
      await git(['commit', '-m', commitMessage('Initial The Curator sync')], { gitDir });
    } catch (err) {
      // `isCleanIndexError` is the wider form of `includes('nothing to commit')`.
      if (!isCleanIndexError(err)) throw err;
    }
    await git(['branch', '-M', 'main'], { gitDir });
    // v4.21.0 (WP8 W1): a repository whose `main` has commits but NO FILES
    // (emptied by hand, or a test's teardown) was refused with "already has a
    // wiki in it", a false reason. Its history is kept: this folder is joined
    // on top of it (an unrelated-history merge with an empty tree cannot
    // conflict and cannot remove anything), so the push below is a plain
    // fast-forward and nothing on GitHub is lost. A repository that holds any
    // file keeps the refusal; one that gains a file between the fetch and the
    // push is refused by GitHub itself (non-fast-forward), as before.
    //
    // v4.21.0 (audit N-I1): ONLY when the two histories are unrelated. A git
    // folder that already shares history with GitHub (its settings file lost,
    // or the app quit during an earlier connect) would take the commit that
    // emptied GitHub's `main` as a deletion of every file here and report
    // success. With a merge base there is no join: the push meets GitHub's own
    // non-fast-forward refusal below (`remote-not-empty`), as before W1.
    if (remoteHasMain && (await headExists({ gitDir })) && (await remoteMainHasNoFiles(gitDir)) &&
        !(await mergeBaseOrNull('HEAD', 'refs/remotes/origin/main', gitDir))) {
      await git(['merge', '--allow-unrelated-histories', '--no-edit', '-m', commitMessage('Initial The Curator sync'), 'refs/remotes/origin/main'],
                { gitDir, timeout: 120000 });
    }
    // v4.21.0 (audit N-I2): the deletion guard push() applies, for a folder
    // whose history GitHub shares. Too many deletions: connected, nothing
    // sent, no last-backup stamp; Back up now asks with the list.
    const held = remoteHasMain ? await connectHeldDeletions(await commitOrNull('refs/remotes/origin/main', gitDir), gitDir) : null;
    if (held) {
      await saveConfig(repoUrl, token, adoptedDir);
      invalidateRemoteCache();
      await recordSyncFolder(gitDir);
      const done = await finishWithBackup({ adopted: !!adoptedDir, mode: 'push', sent: false, heldDeletions: held.count }, safety);
      done.warning = heldDeletionsWarning(held) + (done.warning ? ' ' + done.warning : '');
      return done;
    }
    try {
      await git(['push', '-u', 'origin', 'main'], { gitDir, timeout: 120000 });
    } catch (err) {
      // THE REFUSAL THE USER ACTUALLY HIT, and the reason its old wording
      // was its own defect. friendlyError() maps non-fast-forward to
      // 'Click "Pull only" first (under Advanced), then sync again' — a
      // sentence written for the CONFIGURED screen, where those controls
      // exist. On the connect screen there is no "Pull only" and no
      // "Advanced"; there is a Push/Pull toggle. Naming a control that is
      // not on the screen is what left the user reaching for the only other
      // thing that was.
      if (!/\[remote rejected\]/i.test(err.message) && /non-fast-forward|\brejected\b|fetch first/i.test(err.message)) {
        throw refusal(
          'remote-not-empty',
          'That repository already has a wiki in it, so sending this folder on top of it was ' +
          'refused. To combine the two, connect using the merge option on the Backup page. ' +
          'To start from the repository instead, choose Start from GitHub\u2019s copy \u2014 it will ' +
          'tell you first if that would replace anything here.',
          {},
        );
      }
      throw err;
    }
    await saveConfig(repoUrl, token, adoptedDir);
    await recordSyncSuccess(gitDir);
    return finishWithBackup({ adopted: !!adoptedDir, mode: 'push' }, safety);
  }

  // Both remaining modes need the remote's history.
  const remoteHasMain = await prepareRemote(gitDir, remoteUrl, 120000);

  if (!remoteHasMain) {
    // Nothing to pull or merge FROM. Falling through to a checkout here
    // would throw raw git text at a user whose only mistake was picking the
    // wrong radio button against an empty repo.
    throw refusal(
      'remote-empty',
      'That repository is empty, so there is nothing to get or merge. Choose “Send this computer\u2019s folder” to ' +
      'send this folder up as the first version.',
    );
  }

  if (mode === 'merge') {
    // ── MERGE — the non-destructive route ────────────────────────────────
    // Commit the folder FIRST. That single ordering is what makes this
    // recoverable: whatever the merge decides, the pre-merge state of every
    // local file is reachable from the merge commit's first parent, so the
    // worst case is a `git checkout <sha> -- path`, not a loss.
    //
    // v4.21.0 (audit N-I1, same state): a git folder left by an earlier
    // connect (settings file lost, or the app quit mid-connect) SHARES history
    // with GitHub, and a merge would then take every deletion on GitHub's side
    // since that history as a deletion here (measured: GitHub's `main` emptied
    // by a commit, Merge — keep both, 8 pages here -> 0, reported OK). Its
    // commit is set aside on a branch first, as Pull does (audit S1), so this
    // merge is the unrelated one the comments below describe: keep both.
    await makeRoomToConnect(gitDir, 'refs/remotes/origin/main', opts[CLOUD_PRESS]);
    const setAside = (preexisting && !adoptedDir && !wasConfigured) ? await setAsideUnfinishedConnect(gitDir) : null;
    const safety = await refreshSyncSafety({ gitDir });
    await refuseIfOnlyNestedRepos(safety, gitDir, preexisting, adoptedDir);
    await stageAll(safety);
    let haveLocalCommit = true;
    // After a set-aside, a subject of its own: the same tree committed in the
    // same second under the first connect's subject would BE that commit
    // (same id), and so share history with GitHub again.
    try {
      await git(['commit', '-m', commitMessage(setAside ? 'Local wiki, before connecting sync again' : 'Local wiki, before connecting sync')], { gitDir });
    } catch (err) {
      if (!isCleanIndexError(err)) throw err;
      // Nothing new to commit. With a HEAD already there (a git dir an
      // earlier, unfinished connect left behind, audit S1) that HEAD is this
      // folder, just staged and found identical, so it is what gets merged;
      // `checkout -b main` below would fail on its `main` every time.
      haveLocalCommit = await headExists({ gitDir });
    }
    if (!haveLocalCommit) {
      // Empty folder: there is nothing to merge WITH, and a merge from an
      // unborn HEAD fails. Degrade to the pull path, which is safe here
      // precisely because there is nothing to overwrite.
      await git(['checkout', '-b', 'main', 'origin/main'], { gitDir });
      await saveConfig(repoUrl, token, adoptedDir);
      await recordSyncSuccess(gitDir);
      return finishWithBackup({ adopted: !!adoptedDir, mode: 'merge', degradedToPull: true }, safety);
    }
    await git(['branch', '-M', 'main'], { gitDir });
    // `--allow-unrelated-histories` is required and is not a warning sign
    // here: this repo was created seconds ago by `git init`, so it shares no
    // commit with the remote by construction.
    //
    // `-X ours` PREFERS THE LOCAL SIDE, and that is a DIFFERENT decision
    // from pull()'s `-X theirs`, argued rather than inherited. pull()'s
    // `-X theirs` is the STEADY-STATE rule: origin is the shared truth, and
    // a machine reaching a pull is expected to have pushed its own work
    // already, so preferring origin on a contested hunk prefers the version
    // both machines have seen. On a FIRST CONNECT none of that holds — the
    // local side has, by construction, never been pushed anywhere, so there
    // is no sense in which origin has "seen" it. Preferring origin here
    // means preferring a revision that provably does not contain the user's
    // most recent work over one that does. That is the exact substitution
    // the incident made. pull() is untouched.
    //
    // Neither side is lost either way: both are committed parents of the
    // merge. The preference only decides which one is sitting in the folder
    // afterwards.
    //
    // KNOWN AND DISCLOSED: with no merge base, every remote path is an ADD,
    // so a file the user DELETED locally since the last push comes back.
    // Measured. That is the fail-safe direction for a one-time adoption
    // merge — a page reappearing is visible and fixable, a page vanishing is
    // the thing this whole section exists to prevent — and docs/sync.md says
    // so where the user can read it.
    const { stdout: localHead } = await git(['rev-parse', 'HEAD'], { gitDir });
    // The commit merged, read before the merge (audit N-I2: the push below is
    // assessed against it).
    const mergedRemote = await commitOrNull('FETCH_HEAD', gitDir);
    // The backstop for a merge over a SHARED history (a re-connect over its
    // own settings, an adopted folder): the merge would delete here what
    // GitHub's side deleted since. Over push()'s limits it stops first, with
    // nothing merged; under them the merge goes on, as a Back up now would.
    const assessed = await assessDeletions(mergedRemote, { gitDir, fromHead: true });
    const inbound = assessed.in;
    if (inbound && inbound.significant) {
      throw refusal('merge-would-delete',
        `Merging would delete ${deletionWhat(inbound)} on this computer that are no longer on GitHub ` +
        `(${deletionDomains(inbound)}). The connect was stopped and nothing here was changed.`,
        { count: inbound.count, sample: (inbound.sample || []).slice(0, 10) });
    }
    // v4.22.0: no shared history, so the guard above read no lists; read them.
    const trees = assessed.trees || (mergedRemote
      ? { base: new Map(), remote: await treeEntries(mergedRemote, gitDir), index: await indexEntries(gitDir), baseCommit: null } : null);
    const { kept: keptHere } = await mergeBesideStarts(safety, () => mergeKeepingUntracked(trees, mergedRemote, () =>
      git(['merge', '--allow-unrelated-histories', '--no-edit', '-X', 'ours', '-m', commitMessage(MERGE_SUBJECT), 'FETCH_HEAD'],
        { gitDir, timeout: 120000 }).catch(async (err) => {
        // Stopped part-way (a file here, a folder of that name there): put back,
        // so a connect that failed leaves the folder as it found it.
        await git(['merge', '--abort'], { gitDir }).catch(() => {});
        throw err;
      }), { gitDir }));
    // `-X ours` drops the remote side's records the same way; keep both.
    keptHere.push(...(await reconcileRecordFiles(localHead.trim(), { gitDir })).kept);
    await saveConfig(repoUrl, token, adoptedDir);
    invalidateRemoteCache();
    // v4.21.0 (WP8 W2): "Merge — keep both" SENDS the merge, as "Send this
    // computer's folder" does. Before, connect only merged and still stamped
    // the last backup, so Setup, Home and the rail read "Backed up" while
    // GitHub held none of this folder (live: 2 commits and 6,576 files
    // waiting). The merge commit descends from GitHub's `main`, so this is a
    // fast-forward: nothing on GitHub is replaced. The stamp is written ONLY
    // when GitHub took it; a push that fails leaves Backup connected and
    // "Not backed up yet" (Back up now sends it), never a connect undone
    // after the folder was merged.
    //
    // v4.21.0 (audit N-I2): a folder that already shares history with GitHub
    // can carry deletions since its last backup; the merge keeps them, so this
    // push passes the same deletion guard as push(). Over the limits nothing
    // is sent: connected, no stamp, and Back up now asks with the list.
    const held = await connectHeldDeletions(mergedRemote, gitDir);
    let sent = !held;
    if (!held) {
      try {
        await git(['push', '-u', 'origin', 'main'], { gitDir, timeout: 120000 });
      } catch (err) {
        sent = false;
        console.error('[sync] connect merged, first backup not sent:', scrubPaths(String(err && err.message)));
      }
    }
    invalidateRemoteCache();
    if (sent) await recordSyncSuccess(gitDir);
    else await recordSyncFolder(gitDir);
    const done = await finishWithBackup({ adopted: !!adoptedDir, mode: 'merge', sent, ...(held ? { heldDeletions: held.count } : {}) }, safety);
    if (held) {
      done.warning = heldDeletionsWarning(held) + (done.warning ? ' ' + done.warning : '');
    } else if (!sent) {
      done.warning = 'Connected, but the first backup did not reach GitHub. Open Backup and press Back up now.' +
        (done.warning ? ' ' + done.warning : '');
    }
    done.settled = settledSentence({ kept: keptHere });
    done.keptCopies = keptHere.map((k) => k.copy);
    if (done.settled) done.warning = done.settled + (done.warning ? ' ' + done.warning : '');
    return done;
  }

  // ── PULL — the destructive route, now gated ───────────────────────────
  // A commit an unfinished connect left here is set aside first (audit S1),
  // so the pull below starts from exactly the state of a new repository.
  // Half-made saves first of all: left in place, the next Back up now would put their old texts over what comes from GitHub.
  await makeRoomToConnect(gitDir, 'refs/remotes/origin/main', opts[CLOUD_PRESS]);
  if (preexisting && !adoptedDir && !wasConfigured) await setAsideUnfinishedConnect(gitDir);
  const assessment = await assessPullOverwrite(gitDir);
  if (assessment.overwriteCount > 0 && opts.confirmOverwrite !== true) {
    // ROLLBACK. A refusal must not leave a half-configured install behind:
    // isConfigured() tests for the git dir, so a directory left here would
    // make the app claim sync is set up when no config was ever saved. Only
    // remove what THIS call created — never a repo that was already there.
    // `!adoptedDir` as well as `!preexisting`: an adopted dir belongs to
      // another install and a rollback must never delete it (same rule as
      // disconnect()). Both conditions are already true on the only path that
      // creates a repo here, so this is belt and braces, not a live branch.
      if (!preexisting && !adoptedDir) await rm(gitDir, { recursive: true, force: true }).catch(() => {});
    throw refusal(
      'pull-would-overwrite',
      `Starting from GitHub\u2019s copy would replace ${assessment.overwriteCount} file` +
      `${assessment.overwriteCount === 1 ? '' : 's'} in your knowledge folder with the version in ` +
      'the repository. Those local versions are not recoverable afterwards. To combine the two ' +
      'instead, connect using the merge option on the Backup page.',
      {
        // WHICH LAYER REFUSED. There are two, and a mutation proved they are
        // redundant on the ordinary fixture: deleting this one entirely left
        // the suite green, because `git checkout -b` below refuses on the
        // same collision and the catch turns that into the same refusal.
        // Recorded rather than presented as one guard doing the work — the
        // v3.4.0 pairing rule. They are NOT interchangeable: only this layer
        // produces a COUNT and a FILE LIST before anything is attempted, and
        // it is the only one preflightSetup() can use at all, because a
        // preview has no checkout to be refused. The other is the backstop
        // for the case where this measurement is wrong.
        source: 'measured',
        overwriteCount: assessment.overwriteCount,
        overwriteSample: assessment.overwrite.slice(0, 10),
        createCount: assessment.createCount,
      },
    );
  }

  // Safe, or explicitly confirmed. `checkout -b` is preferred over the old
  // `reset --hard` ladder because it carries git's OWN untracked-overwrite
  // refusal — a second, independent guard behind the measurement above. The
  // reset is reached only when the caller confirmed, and its comment says
  // what it does.
  try {
    await git(['checkout', '-b', 'main', 'origin/main'], { gitDir });
  } catch (err) {
    // IDENTICAL COPIES ARE NOT AN OVERWRITE (v4.1.2, audit S1). git refuses
    // to check out over ANY untracked file the remote also has, even one with
    // the same bytes: a .gitignore an earlier connect left, a page copied by
    // hand. The measurement above already found no file that differs; this
    // checks it again independently, path by path, against the bytes, and
    // only when every collision is a regular file identical to the remote's
    // does the checkout go ahead (it then rewrites the same bytes).
    if (opts.confirmOverwrite !== true && assessment.overwriteCount === 0 &&
        await collisionsAreIdentical(gitDir)) {
      await git(['checkout', '-f', '-B', 'main', 'origin/main'], { gitDir });
      await saveConfig(repoUrl, token, adoptedDir);
      invalidateRemoteCache();
      await recordSyncSuccess(gitDir);
      return finishWithBackup({ adopted: !!adoptedDir, mode: 'pull', overwrote: 0 },
        await refreshSyncSafety({ gitDir }));
    }
    if (opts.confirmOverwrite !== true) {
      // NO SILENT ESCALATION. This is where the old code fell through to
      // `reset --hard` and destroyed the user's files. If git refused and
      // nobody confirmed an overwrite, the answer is the refusal, not a
      // bigger hammer.
      // `!adoptedDir` as well as `!preexisting`: an adopted dir belongs to
      // another install and a rollback must never delete it (same rule as
      // disconnect()). Both conditions are already true on the only path that
      // creates a repo here, so this is belt and braces, not a live branch.
      if (!preexisting && !adoptedDir) await rm(gitDir, { recursive: true, force: true }).catch(() => {});
      throw refusal(
        'pull-would-overwrite',
        'Starting from GitHub\u2019s copy would overwrite files in your knowledge folder that are not in the repository. ' +
        'To combine the two instead, connect using the merge option on the Backup page.',
        {
          source: 'checkout-refused',
          overwriteCount: assessment.overwriteCount,
          overwriteSample: assessment.overwrite.slice(0, 10),
        },
      );
    }
    // Confirmed overwrite. `reset --hard` is the only command that will do
    // this, and it will do it to any file: the caller has been shown the
    // count and said yes.
    // On a new repo HEAD is the default branch, often `master`: `reset --hard` left no
    // `main`, and every later push failed. `-B` makes the branch, `-f` is the overwrite.
    const { stdout: sent } = await git(['ls-tree', '-r', '-z', '--name-only', '--full-tree', 'origin/main', '--', '.curator/cloud-saves'], { gitDir });
    const laySaves = await (await import('./cloud-backup.js')).keepSaves(assessment.overwrite, new Set(sent.split('\0')));
    await git(['checkout', '-f', '-B', 'main', 'origin/main'], { gitDir });
    await laySaves();   // the next Back up now sends them
  }

  await saveConfig(repoUrl, token, adoptedDir);
  invalidateRemoteCache();
  await recordSyncSuccess(gitDir);
  return finishWithBackup({ adopted: !!adoptedDir, mode: 'pull', overwrote: assessment.overwriteCount },
    await refreshSyncSafety({ gitDir }));
}

// ── The deletion guard (v4.2.1) ─────────────────────────────────────────────
//
// The GitHub backup can never be silently emptied. After staging and before
// any commit, merge or push, this counts what the sync would DELETE: from
// GitHub (paths the remote still has and this computer's tree no longer has),
// and on this computer (paths the remote removed that this computer still
// has). The rules and the token are in sync-deletions.js. A set over the
// threshold is refused with its count, its domains, a sample and a token,
// and the index goes back to HEAD: nothing staged, committed, merged or
// pushed, the work tree untouched. Only a request carrying that token passes.
//
// NO CALLER IS EXEMPT. push(), pull() and sync() take the token as an
// argument and default to none, so every path that runs them without a person
// at the screen (the Context page's Sync button, an API client, anything
// added later) is refused and the refusal is recorded on the sync job, where
// the Sync page shows it as the confirm card.
//
// Read from git's own lists, with object ids, so the token is bound to the
// content that would be lost. A failure to READ throws: it is never "nothing
// would be deleted".

/** A commit id, or null when `ref` does not exist (exit 1). Any other failure throws. */
async function commitOrNull(ref, gitDir) {
  const r = await gitArgv(['rev-parse', '--verify', '-q', `${ref}^{commit}`], { okCodes: [1], gitDir });
  return r.code === 1 ? null : (r.stdout.trim() || null);
}

// THE REMOTE'S `main`, AS THE GUARD ASSESSES IT (v4.2.1 audit M1). Read from
// FETCH_HEAD, which every explicit `git fetch origin main` writes, and NEVER
// from `refs/remotes/origin/main`: git maintains that ref only when `origin`
// has a fetch refspec mapping `main`. A git folder made or edited by hand (or
// brought from another tool) may have none, and then the ref is missing (Push
// only assessed against nothing and deleted with no question) or stale (Pull
// merged the old commit, said it worked, and every Sync failed after). The
// first fetch still updates the ref where a refspec maps it (the badge and
// the counts read it); the second (`--refmap=`) writes FETCH_HEAD only, so a
// ref race with another process cannot stop it. Every fetch in this module is
// `origin main`, so FETCH_HEAD always names the remote's `main`.
// Returns the commit id; throws the fetch's own error when neither worked.
async function fetchRemoteMainCommit(timeout) {
  let fetchErr = null;
  for (const args of [['origin', 'main'], ['--refmap=', 'origin', 'main']]) {
    try {
      await gitFetch(args, { timeout });
      const c = await commitOrNull('FETCH_HEAD');
      if (c) return c;
    } catch (err) { fetchErr = err; }
  }
  throw fetchErr || new Error("git fetch failed: fatal: couldn't find remote ref main");
}

// The commit pull() assessed and merged, handed to the push half of the same
// sync() so it assesses the SAME remote (audit m5). A symbol: never in JSON.
const ASSESSED_REMOTE = Symbol('assessedRemote');
// The fetch answered that the remote has no `main` (an emptied repository).
const NO_REMOTE_MAIN = Symbol('noRemoteMain');

/**
 * The remote commit Push only assesses: fetched, so neither a missing nor a
 * stale `refs/remotes/origin/main` decides it. A remote with no `main` (a
 * first push) is null: nothing on it can be deleted. When the fetch fails for
 * another reason (offline), the last-fetched ref stands in if there is one
 * (the push fails on the same network anyway); with no ref and a history
 * here, the fetch's error is thrown rather than assessing against nothing.
 */
async function remoteCommitForPush() {
  try {
    const c = await fetchRemoteMainCommit(120000);
    // The fetch may have moved `origin/main`: a cached badge answer is stale.
    invalidateRemoteCache();
    return c;
  } catch (err) {
    if (/couldn't find remote ref/i.test(String(err && (err.stderr || err.message)))) return NO_REMOTE_MAIN;
    const ref = await commitOrNull('refs/remotes/origin/main');
    if (ref) return ref;
    if (!(await commitOrNull('HEAD'))) return null;
    throw err;
  }
}

async function mergeBaseOrNull(a, b, gitDir) {
  const r = await gitArgv(['merge-base', a, b], { okCodes: [1], gitDir });
  return r.code === 1 ? null : (r.stdout.trim() || null);
}

/** path → object id for every file in a commit's tree. */
async function treeEntries(commit, gitDir) {
  const { stdout } = await gitArgv(['ls-tree', '-r', '-z', '--full-tree', commit], { gitDir });
  const m = new Map();
  for (const rec of zSplit(stdout)) {
    const tab = rec.indexOf('\t');
    if (tab < 0) continue;
    const oid = rec.slice(0, tab).split(' ')[2];
    m.set(rec.slice(tab + 1), oid);
  }
  return m;
}

/** path → object id for every entry in the index (what the next commit holds). */
async function indexEntries(gitDir) {
  const { stdout } = await gitArgv(['ls-files', '-s', '-z'], { gitDir });
  const m = new Map();
  for (const rec of zSplit(stdout)) {
    const tab = rec.indexOf('\t');
    if (tab < 0) continue;
    m.set(rec.slice(tab + 1), rec.slice(0, tab).split(' ')[1]);
  }
  return m;
}

/**
 * What syncing the index with `remote` (a commit) would delete, both ways,
 * against their merge base: `out` = in the base and on the remote, gone from
 * the index (git would delete them on GitHub); `in` = in the base and in the
 * index, gone from the remote (the merge would delete them here). Null halves
 * when there is no remote, no HEAD or no common history: nothing tracked can
 * be deleted then (a first push, or a push git will refuse as unrelated).
 */
// `gitDir`: a connect's own git folder (not yet the configured one). `fromHead`:
// compare HEAD's tree instead of the index, for a connect whose push sends
// HEAD as it stands (v4.21.0, audit N-I2).
async function assessDeletions(remote, { gitDir, fromHead = false } = {}) {
  if (!remote) return { out: null, in: null };
  const head = await commitOrNull('HEAD', gitDir);
  if (!head) return { out: null, in: null };
  const base = await mergeBaseOrNull(head, remote, gitDir);
  if (!base) return { out: null, in: null };
  const [baseTree, remoteTree, index] = await Promise.all([
    treeEntries(base, gitDir), base === remote ? null : treeEntries(remote, gitDir),
    fromHead ? treeEntries(head, gitDir) : indexEntries(gitDir),
  ]);
  const onRemote = remoteTree || baseTree;
  let out = [];
  let inc = [];
  for (const p of baseTree.keys()) {
    const r = onRemote.has(p);
    const l = index.has(p);
    if (r && !l) out.push([p, onRemote.get(p)]);
    else if (!r && l) inc.push([p, index.get(p)]);
  }
  // v4.20.0 (F62): a project was renamed. Its files are gone from the old folder
  // and stand, byte for byte, in a new one of the same domain: moved, not lost,
  // so nobody is asked whether to delete them.
  out = await notJoined(await notReplaced(notMoved(out, index, baseTree), index, { gitDir }), index, { gitDir });
  inc = await notJoined(await notReplaced(notMoved(inc, onRemote, baseTree), onRemote, { gitDir }), onRemote, { gitDir });
  return {
    // What the guard read, for the merge that follows it (mergeKeepingUntracked).
    trees: { base: baseTree, remote: onRemote, index, baseCommit: base },
    out: summarizeDeletions('out', out, onRemote, index, isHygieneJunkPath),
    in: summarizeDeletions('in', inc, index, onRemote, isHygieneJunkPath),
  };
}

/**
 * The entries without the kept texts of a source that was added again: the app put a
 * newer text of the same summary in their place, so nothing the person has is lost and
 * nobody is asked (v4.22.0). Both texts are read: a file that is only NAMED like one is
 * the person's. One git process, and only when a source's text goes; unreadable: asked.
 */
async function notReplaced(entries, after, opts) {
  const found = maybeReplaced(entries, after);
  if (!found.length) return entries;
  let blobs;
  try { blobs = await readBlobs(found.flatMap((x) => [x.oid, ...x.by.map(([, oid]) => oid)]), opts); } catch { return entries; }
  const replaced = new Set(found.filter((x) => isSourceText(x.path, blobs.get(x.oid)) && x.by.some(([p, oid]) => isSourceText(p, blobs.get(oid)))).map((x) => x.path));
  return entries.filter(([p]) => !replaced.has(p));
}

/** The entries without the write log's kept copies whose every line stands in the log on the side that keeps going (foldWriteLogCopies). */
async function notJoined(entries, after, opts) {
  const found = entries.map(([p, oid]) => ({ p, oid, of: WRITE_LOG_COPY_RE.exec(p) })).filter((x) => x.of)
    .map((x) => ({ ...x, log: after.get(`${x.of[1]}/${WRITE_LOG}`) })).filter((x) => x.log);
  if (!found.length) return entries;
  let blobs;
  try { blobs = await readBlobs(found.flatMap((x) => [x.oid, x.log]), opts); } catch { return entries; }
  const joined = new Set(found.filter((x) => blobs.get(x.oid) && blobs.get(x.log) && holdsWrites(blobs.get(x.log), blobs.get(x.oid))).map((x) => x.p));
  return entries.filter(([p]) => !joined.has(p));
}

/** The entries whose exact content is NOT at a new path under the same domain's `state/`. `after`: path → id on the side that keeps going. Pure.
 *  v4.24.1: a day file of kept handoffs also when saves were added here since: what both sides had stands at the new path, and the merge joins the rest. */
export function notMoved(entries, after, base) {
  const stateOf = (p) => { const s = p.split('/'); return s.length > 3 && s[1] === 'state' ? s[0] : null; };
  if (!entries.some(([p]) => stateOf(p))) return entries;
  const fresh = new Set();
  for (const [p, oid] of after) { const d = base.has(p) ? null : stateOf(p); if (d) fresh.add(d + ' ' + oid); }
  const moved = (p, oid) => fresh.has(stateOf(p) + ' ' + oid);
  return entries.filter(([p, oid]) => !(stateOf(p) && (moved(p, oid) || (dayFileOf(p) && moved(p, base.get(p))))));
}

function deletionRefusal(summary, confirmed) {
  const prefix = summary.confirmToken.slice(0, 4);
  const { significant, total, ...shown } = summary;
  return refusal(DELETION_CODES[summary.direction], deletionGuardMessage(summary), {
    ...shown,
    // A token for this direction was sent and did not match: the set changed
    // since the person was asked, so they are asked again.
    stale: confirmed.some((t) => t.startsWith(prefix)),
  });
}

/** Index back to HEAD (nothing staged); the work tree is never touched. */
async function unstageAll() {
  if (await commitOrNull('HEAD')) await gitArgv(['reset', '-q'], { okCodes: [1] });
  else await gitArgv(['read-tree', '--empty']);
}

// The folder's .gitignore before this run's self-heal (ensureDomainsGitignore)
// wrote it: `undefined` when it could not be read. A refusal puts it back, so
// the folder is exactly as it was (the self-heal runs again next time).
async function readGitignoreOrUnknown() {
  try { return await readFile(path.join(getDomainsDir(), '.gitignore'), 'utf8'); }
  catch (err) { return err && err.code === 'ENOENT' ? null : undefined; }
}
async function putGitignoreBack(before) {
  if (before === undefined) return;
  const p = path.join(getDomainsDir(), '.gitignore');
  const now = await readGitignoreOrUnknown();
  if (now === undefined || now === before) return;
  try {
    if (before === null) await unlink(p);
    else await writeFileAtomic(p, before, 'utf8');
  } catch { /* best-effort: the refusal is what the person needs to see */ }
}

/**
 * Throws the refusal for the first significant, unconfirmed half, after
 * putting the index (and the folder's .gitignore) back. `halves` names which
 * halves this caller guards.
 */
async function guardDeletions(remote, confirmed, halves, gitignoreBefore) {
  const assessed = await assessDeletions(remote);
  for (const h of halves) {
    const s = assessed[h];
    if (s && s.significant && !confirmed.includes(s.confirmToken)) {
      await unstageAll();
      await putGitignoreBack(gitignoreBefore);
      throw deletionRefusal(s, confirmed);
    }
  }
  return assessed;
}

/** The subject ending of push()'s heartbeat-only commit (F7: at most one waits). */
const STATUS_COMMIT_SUFFIX = 'this computer’s status';

/**
 * A person's Back up now (and Pull only) heals the pre-v3.96.1 branch name
 * first (audit A1), then runs the normal flow with every guard; the result
 * says what was healed. A refusal AFTER a heal still says the rename (re-audit
 * F6): its details carry `healedBranch`, its sentence the HEALED_LINE, and a
 * "Nothing was changed" becomes "Nothing else was changed".
 */
export const HEALED_LINE = 'Your backup’s branch was renamed to main so it can send again.';
function withRunNotes(r, healedBranch) {
  if (!r || typeof r !== 'object') return r;
  // Added IN PLACE: a copy would drop pull()'s non-enumerable ASSESSED_REMOTE,
  // and the push half of sync() would fetch again (test-sync-guard-audit-fixes).
  if (healedBranch) r.healedBranch = healedBranch;
  return r;
}
export function healedRefusal(err, healedBranch) {
  if (!healedBranch || !err || typeof err !== 'object') return err;
  try {
    err.curatorSyncDetails = { ...(err.curatorSyncDetails || {}), healedBranch };
    if (typeof err.message === 'string' && !err.message.includes(HEALED_LINE)) {
      err.message = err.message.replace(/Nothing was changed/g, 'Nothing else was changed') + ' ' + HEALED_LINE;
    }
  } catch { /* the refusal stands as it was */ }
  return err;
}
async function runHealed(opts, core) {
  await assertSyncedFolderUnchanged();
  // A Backup that was cut off while git exchanged files: what was saved meanwhile, before anything is staged.
  await releaseDays(currentGitDir(), getDomainsDir());
  const heal = await healLegacyBranch(opts);
  if (heal && heal.refusal) throw heal.refusal;
  const healedBranch = heal && heal.healed ? heal.healed : null;
  try { return withRunNotes(await core(opts), healedBranch); } catch (err) { throw healedRefusal(err, healedBranch); }
}
export async function push(opts = {}) {
  return runHealed(opts, pushCore);
}
async function pushCore(opts = {}) {
  noteStep('look');
  const confirmed = confirmedTokens(opts.confirmDeletions);
  // Before anything is written, the work tree included (audit O1).
  await assertSyncedFolderUnchanged();
  await assertNoHandStartedGitOperation();
  // git() asks before it commits. Here too, before anything is written; in Back up now the pull half has put it right.
  if (opts[ASSESSED_REMOTE] === undefined) await refuseHalfMade();
  await assertNoConflictMarkers();
  // The remote commit the deletion guard assesses (audit M1), fetched before
  // anything here is touched: a fetch that fails (offline, no remembered
  // copy) then leaves the index and the folder exactly as they were.
  if (opts[ASSESSED_REMOTE] === undefined) noteStep('ask');
  const fetched = opts[ASSESSED_REMOTE] !== undefined ? opts[ASSESSED_REMOTE] : await remoteCommitForPush();
  noteStep('look');
  const remoteHasNoMain = fetched === NO_REMOTE_MAIN;
  const remote = remoteHasNoMain ? null : fetched;
  // Self-heal: existing installs configured before a DOMAINS_GITIGNORE_RULES
  // addition (e.g. the */.write-lock rule) never re-run ensureDomainsGitignore()
  // otherwise — it was previously only called from setup(). Idempotent no-op
  // when the file is already current.
  const gitignoreBefore = await readGitignoreOrUnknown();
  await ensureDomainsGitignore();
  const safety = await refreshSyncSafety();
  // A gitlink an earlier version committed stays broken with a clean status, so
  // this is not left to the staging below (which only runs on a dirty one).
  await dropUnsafeFromIndex(safety);

  // Self-heal part 2: the gitignore rule only keeps FUTURE .write-lock /
  // .DS_Store files from being tracked — it does nothing for ones already
  // committed. Untrack any that are, BEFORE the status/commit below, so the
  // removal rides along with this push's commit instead of needing a second
  // sync round-trip.
  //
  // NOTE on ordering (audit finding, HIGH severity — see pull() below for
  // the full writeup and the fix): running the untrack BEFORE a MERGE is
  // what's unsafe, because `git rm --cached` leaves the file on disk as
  // untracked, and a merge that still wants to write a TRACKED version to
  // that same path refuses to clobber it. push() never merges anything —
  // it only stages/commits/pushes, and a rejected (non-fast-forward) push
  // doesn't touch the local working tree or index AT ALL (git refuses
  // server-side, before anything local changes). So there is no merge
  // step inside push() for the untrack to race against, and this ordering
  // is safe to leave as-is. The actual exposure a rejected push creates is
  // indirect: friendlyError() tells the user to "Pull only" first, and
  // it's THAT pull() call that used to hit the bug — fixed at the source
  // in pull() rather than by reordering here.
  await untrackStaleWriteLocks();
  await untrackStaleDSStore();
  await untrackStaleObsidianWorkspace();
  await untrackStaleObsidianLeftovers();

  // Self-heal part 3: local-only hygiene, no git involved — clear any
  // `.write-lock` FILE on disk that write-registry.js's own staleness rule
  // already considers dead (untrack above only removes it from git's index).
  await cleanupStaleLocalLocks();

  // v4.12.0 (C-1): this computer's file rides the same commit (one writer: this
  // install; written only when its bytes change). Best-effort: a failure here
  // never fails a backup.
  // Only beside a real domain: a folder with nothing to back up stays so
  // (the "nothing but a nested repository" refusal must still fire).
  //
  // v4.13.0 (CONTRACT §1.6, §6-7): first the file's FACTS, exactly as
  // v4.12 (name, siblings, the automatic-backup setting); its `seenAt`/`open`
  // heartbeat is written further down, only AFTER the deletion guard has let
  // this push through (a refused push changes nothing — test-sync-deletion-
  // guard) and only when this push sends something else, so it never makes a
  // push of its own. A heartbeat-only rewrite is app bookkeeping, left out of
  // the "sent N changes" count and the commit message's count.
  let ownComputerRel = null;
  let ownDirty = false;
  let sendsOther = false;
  try {
    const { listDomains } = await import('./files.js');
    if ((await listDomains()).length > 0) {
      await publishThisComputer({ syncConfigured: true, reason: 'push' });
      const own = syncInstallId();
      ownComputerRel = own ? `.curator/computers/${own}.json` : null;
      const isOwnLine = (l) => { const p = porcelainPath(l); return !!ownComputerRel && (p === ownComputerRel || p === '.curator/' || p === '.curator/computers/'); };
      const beforeLines = await workLines();
      ownDirty = beforeLines.some(isOwnLine);
      sendsOther = beforeLines.some((l) => !isOwnLine(l));
      // …or commits GitHub lacks: Back up now's pull half auto-saves the
      // changes into a commit first, so its push sees nothing uncommitted.
      if (!sendsOther) {
        if (remoteHasNoMain) sendsOther = true;
        else if (remote) {
          try { const { stdout: a } = await git(['rev-list', '--count', `${remote}..HEAD`]); sendsOther = (parseInt(a.trim(), 10) || 0) > 0; } catch { sendsOther = false; }
        }
      }
    }
  } catch { /* never fails a backup */ }

  // Stage and commit any uncommitted changes
  const uncommittedCount = (await workLines()).length;

  if (uncommittedCount > 0) await stageAll(safety);
  // THE DELETION GUARD, after staging and before the commit (see above): what
  // this push would delete from GitHub, staged or in commits not yet pushed
  // (Pull only's auto-save). Against the remote commit fetched above (or the
  // one the pull half of this Sync merged); a push over a remote that moved
  // since is refused by GitHub anyway.
  await guardDeletions(remote, confirmed, ['out'], gitignoreBefore);

  // v4.13.0: the heartbeat, now that the push will go ahead. Staged by its
  // own path; counted only when the file also carries a fact change.
  let hideOwnComputer = false;
  // Audit F7: a push that keeps failing after its fetch (offline at the push
  // step) must not add a new status commit per attempt. With nothing
  // uncommitted and HEAD already an unsent status commit, that commit's
  // heartbeat stands: none is written now.
  let statusAlreadyWaiting = false;
  if (sendsOther && ownComputerRel && uncommittedCount === 0) {
    try {
      const { stdout: subj } = await gitRead(['log', '-1', '--format=%s', 'HEAD']);
      statusAlreadyWaiting = subj.trim().endsWith(STATUS_COMMIT_SUFFIX);
    } catch { statusAlreadyWaiting = false; }
  }
  if (sendsOther && ownComputerRel && !statusAlreadyWaiting) {
    try {
      const pub = await publishThisComputer({ syncConfigured: true, reason: 'push', heartbeat: true });
      if (pub && pub.written) {
        await git(['add', '--', ownComputerRel], safety.opts);
        hideOwnComputer = !ownDirty;
        // Only earlier commits to send (the pull half's auto-save): the
        // heartbeat gets its own small commit, riding the same push.
        if (uncommittedCount === 0) {
          const d = new Date();
          await guardedCommit(`The Curator sync — ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} — ${STATUS_COMMIT_SUFFIX}`);
        }
      }
    } catch { /* never fails a backup */ }
  }
  const isHiddenPath = (p) => hideOwnComputer && p === ownComputerRel;
  // uncommittedCount was taken before the heartbeat, so it never counts it.
  const changesWord = uncommittedCount;

  if (uncommittedCount > 0) {
    const now  = new Date();
    const date = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const time = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    // `add -A` can legitimately cancel out everything `status --porcelain`
    // counted above — most concretely, untrackStaleWriteLocks() staging a
    // "D  <domain>/.write-lock" deletion (counted as 1+ of uncommittedCount)
    // followed by this add -A RE-ADDING that same still-on-disk file if the
    // domains .gitignore doesn't yet effectively exclude it (e.g. a stale
    // CRLF-suffixed pattern on a pre-fix install) — the add cancels the
    // delete back to a clean index, and an unguarded commit then throws
    // "nothing to commit" and takes push() down with it. setup() and pull()
    // already guard their own commits this way; push() must match.
    await guardedCommit(`The Curator sync — ${date} ${time} — ${changesWord} change${changesWord !== 1 ? "s" : ""}`);
  }

  // Determine what will be pushed BEFORE pushing. We want the union of files
  // changed across ALL unpushed commits — including commits made earlier in
  // this sync by pull()'s auto-save. The previous implementation only counted
  // the most recent commit's diff, so a big ingest that got split into
  // multiple commits by pull() → push() would show a wildly-wrong count like
  // "6 files" for a 200-file change.
  // Count files we're actually sending TO remote. Naive `diff origin/main..HEAD`
  // is symmetric: when local merged a remote commit (`-X theirs`), files that
  // origin had — but local didn't touch — still show up as "differing", which
  // inflates the count. Use `merge-base` so the count reflects only what local
  // is genuinely adding on top of the common ancestor (v3.0.1-beta.6).
  let aheadCount = 0;
  let filesToPush = 0;
  let filePreview = [];
  // Counted against the commit the guard assessed (audit M1: a stale or
  // missing `origin/main` miscounted); `origin/main` only when none is known.
  const countBase = remote || 'origin/main';
  try {
    // The remote has no `main`: everything goes, as on a first push (a
    // leftover `origin/main` used to make this "already up to date").
    if (remoteHasNoMain) throw new Error('no remote main');
    const { stdout: ahead } = await git(['rev-list', '--count', `${countBase}..HEAD`]);
    aheadCount = parseInt(ahead.trim(), 10) || 0;
    if (aheadCount > 0) {
      const { stdout: baseOut } = await git(['merge-base', 'HEAD', countBase]);
      const base = baseOut.trim();
      const diffRange = base ? `${base}..HEAD` : `${countBase}..HEAD`;
      const { stdout: names } = await git(['diff', '--name-only', diffRange]);
      const list = names.split("\n").filter(Boolean).filter((p) => !isHiddenPath(p));
      filesToPush = list.length;
      filePreview = list.slice(0, 20);
    }
  } catch {
    // First push ever: origin/main doesn't exist yet. Count tracked files.
    try {
      const { stdout: names } = await git(['ls-files']);
      const list = names.split("\n").filter(Boolean).filter((p) => !isHiddenPath(p));
      filesToPush = list.length;
      filePreview = list.slice(0, 20);
      aheadCount = 1;
    } catch { filesToPush = uncommittedCount; aheadCount = 1; }
  }

  if (aheadCount === 0) {
    // Nothing to send, but this push got past both checks: the folder is the
    // synced one from here on (the legacy check used to record it itself).
    await recordSyncFolder();
    // ── v4.21.0 Phone & web (WP5), MARKED: nothing new to back up, but a PRESS still sends the index
    // when it is behind this backup or holds other domains than the ticked ones. Automatic Backup never does.
    const phoneStarted = opts.automatic ? false : await startPhoneCopy();

    const done = await finishWithBackup({ pushed: false, filesChanged: 0, commitsAhead: 0, ...(phoneStarted ? { phoneStarted } : {}) }, safety);
    return {
      ...done,
      message: done.partial
        ? 'Everything else is already up to date.'
        : 'Everything is already up to date — nothing new to back up.',
    };
  }

  noteStep('send', { n: filesToPush });
  await git(['push', '-u', 'origin', 'main'], { timeout: 120000 });

  // origin/main just moved — a cached "waiting to pull" answer is now stale.
  invalidateRemoteCache();
  // Only here, AFTER `git push` returned: a push that fails above never
  // records a sync, although its commit (made further up) stays behind.
  await recordSyncSuccess();

  // ── v4.21.0 Phone & web (WP2), MARKED: the cloud index follows the push.
  // Only when Phone & web is set up on this computer; off, it starts no git
  // child and writes nothing (test-cloud-publish §1). A job of its own, beside
  // the backup (sync-job.js `phone`): the backup is finished here and says so.
  const phoneStarted = await startPhoneCopy();

  return finishWithBackup({
    ...(phoneStarted ? { phoneStarted } : {}),
    pushed: true,
    filesChanged: filesToPush,
    commitsAhead: aheadCount,
    files: filePreview,
    // Back-compat: `changesCount` was the field the UI used before v2.3.7
    changesCount: filesToPush,
  }, safety);
}

/** Claude & ChatGPT: start the phone's copy after this backup, not awaited. → started? Never throws. */
async function startPhoneCopy() {
  try { return await (await import('./cloud-publish.js')).startAfterBackup(); } catch { return false; }
}

/**
 * How much origin has that we do not — the SINGLE derivation of "incoming",
 * shared by pull() and getRemoteStatus().
 *
 * ONE COPY, DELIBERATELY. The rail badge's "waiting to pull" number and the
 * number pull() reports afterwards are the same fact stated at two moments;
 * two hand-maintained copies of this arithmetic is precisely the shape that
 * produced the v3.2.0 CRITICAL (a guard duplicated, then drifted). Because
 * both callers run this identical code against `origin/main`, the badge can
 * never promise a count that the pull then contradicts.
 *
 * CALLER MUST HAVE FETCHED FIRST. This reads remote-tracking refs only; it
 * issues no network call of its own, so a caller that skips the fetch gets a
 * stale answer rather than a wrong one.
 *
 * Naive `diff HEAD..origin/main` is symmetric — it counts files differing in
 * EITHER direction, including files we changed locally, which is what
 * produced the "pulled 206 / pushed 206" report for one set of 206 files
 * (v3.0.1-beta.6). `merge-base` restricts the count to what origin actually
 * advanced beyond the common ancestor.
 *
 * Throws if there is no origin/main yet (first sync) — both callers treat
 * that as "nothing known to be incoming", never as an error to surface.
 */
/**
 * v4.13.0 (CONTRACT §6-7): the computer files (`.curator/computers/<id>.json`)
 * whose change between two commits is ONLY the heartbeat (`seenAt`, `open`)
 * — every fact (name, platform, siblings, automatic-backup setting) the same.
 * Such a rewrite rides another computer's backup commit; it is left out of
 * the user-facing counts ("brought in N", "N waiting"), like this computer's
 * own in push(). A new file, a fact change or anything unreadable counts.
 * Reads only. Never throws.
 */
async function heartbeatOnlyPaths(base, rev, paths) {
  const out = new Set();
  for (const p of paths || []) {
    if (!/^\.curator\/computers\/[0-9a-f]{4,16}\.json$/.test(p)) continue;
    try {
      const { stdout: a } = await gitRead(['show', `${base}:${p}`]);
      const { stdout: b } = await gitRead(['show', `${rev}:${p}`]);
      if (computerFactsEqual(JSON.parse(a), JSON.parse(b))) out.add(p);
    } catch { /* counted */ }
  }
  return out;
}

async function countIncoming(rev = 'origin/main') {
  // Reads only (gitRead: never index.lock, audit 4).
  const { stdout: cnt } = await gitRead(['rev-list', '--count', `HEAD..${rev}`]);
  const commits = parseInt(cnt.trim(), 10) || 0;
  if (commits <= 0) return { commits: 0, files: 0, preview: [], byDomain: {} };

  const { stdout: baseOut } = await gitRead(['merge-base', 'HEAD', rev]);
  const base = baseOut.trim();
  if (!base) return { commits, files: 0, preview: [], byDomain: {} };

  const { stdout: names } = await gitRead(['diff', '--name-only', `${base}..${rev}`]);
  // v4.13.0 (§6-7): another computer's heartbeat-only rewrite of its file is
  // app bookkeeping, never "a change coming in" (it still arrives).
  const hbOnly = await heartbeatOnlyPaths(base, rev, names.split('\n').filter(Boolean));
  const list = names.split('\n').filter(Boolean).filter((p) => !hbOnly.has(p));
  // byDomain (phase 5, additive): per top folder, from the FULL list (the
  // preview is the first 20). Read with -z so a name git would quote (a
  // non-ASCII folder) is counted under its own folder. EVERY incoming file
  // is counted, a credential-shaped name included — it arrives with the
  // pull — so the domains add up to `files` (sync fix round, audit 5: the
  // breakdown left it out while `files` counted it). Only the Sync page's
  // LIST withholds such a name (GET /api/sync/pending's `down.unnamed`).
  // R6 (fix round 2): no prototype — a folder named "__proto__" or
  // "constructor" is counted like any other.
  const byDomain = Object.create(null);
  try {
    const { stdout: raw } = await gitRead(['diff', '--name-only', '-z', `${base}..${rev}`]);
    for (const p of zList(raw)) {
      if (hbOnly.has(p)) continue;
      const d = pendingDomainOf(p);
      byDomain[d] = (byDomain[d] || 0) + 1;
    }
  } catch { /* the counts above stand; the breakdown is left empty */ }
  return { commits, files: list.length, preview: list.slice(0, 20), byDomain };
}

// Back up now takes the saves of Claude and ChatGPT; Pull only and the automatic backup never ask the server for any.
const TAKE_SAVES = Symbol('takeSaves');
/** One press: what cloud-backup.js holds from before the merge to after it, its lock above all. */
const CLOUD_PRESS = Symbol('cloudPress');
export async function pull(opts = {}) {
  const press = {};
  try { return await pullWith({ ...opts, [CLOUD_PRESS]: press }); } catch (err) {
    await remakeSaves(press);
    throw err;
  } finally {
    // Also when something between the two halves threw.
    if (press.free) await (await import('./cloud-backup.js')).endPress(press);
  }
}
/** The merge or the connect failed (or a connect is done) after the saves had made room: they are made again, or their pages would be missing until a press goes through. */
async function remakeSaves(press) {
  if (!press.free) return;
  const cloud = await import('./cloud-backup.js');
  if (press.changed && !mergeInProgress()) await cloud.afterMerge({ git: laneGit, before: press, isMerged: false }); else await cloud.endPress(press);
}
async function pullWith(opts) {
  const r = await runHealed(opts, pullCore);
  // v4.20.0 (F62): handoffs another computer saved under a project's former name join the project; the push half then sends it.
  try { await (await import('./project-names.js')).settleFormerNames(); } catch (err) { console.error('[sync] former names:', err && err.message); }
  // Last: what makes a page must find the folder as the merge left it. The push half then sends it.
  const cloud = await (await import('./cloud-backup.js')).afterMerge({ git: laneGit, target: r[ASSESSED_REMOTE], before: opts[CLOUD_PRESS], take: opts[TAKE_SAVES] === true, force: opts.takeByForce === true });
  if (cloud) r.cloud = cloud;
  const beside = opts[CLOUD_PRESS].beside || [];   // his texts that gave way to a save made again after a power cut
  if (beside.length) {
    r.keptCopies = [...(r.keptCopies || []), ...beside.map((k) => k.copy)];
    r.settled = [r.settled, settledSentence({ kept: beside })].filter(Boolean).join(' ');
  }
  return r;
}
async function pullCore(opts = {}) {
  noteStep('look');
  const confirmed = confirmedTokens(opts.confirmDeletions);
  // Before anything is written, the work tree included (audit O1).
  await assertSyncedFolderUnchanged();
  await assertNoHandStartedGitOperation();
  // Its auto-save commits too, and Back up now runs this half first (audit L3).
  await assertNoConflictMarkers();
  // Self-heal: see push() — keeps .gitignore current on installs configured
  // before a DOMAINS_GITIGNORE_RULES addition. Safe to run before the merge:
  // it only writes a config FILE, never touches a path the incoming merge
  // might also want to write.
  const gitignoreBefore = await readGitignoreOrUnknown();
  await ensureDomainsGitignore();
  const safety = await refreshSyncSafety();

  // Self-heal: a sync killed between its merge and the settle step below left
  // HEAD on an unsettled merge. Before the auto-save, which would bury it.
  const settledBefore = await settleMerge(null);
  // A merge an earlier press (or an earlier version) left stopped: settled
  // here, or put back and merged again below (v4.20.0).
  _settleNotes = { briefs: [], finishedAsItStood: [] };
  const finishing = await settleStoppedMerge();

  // ── THIS FETCH IS FOR REPORTING ONLY, AND ITS FAILURE MUST NOT ABORT THE
  // SYNC (RELEASE-BLOCKER fix) ────────────────────────────────────────────
  // It used to sit OUTSIDE this try, one bare `await` with nothing to catch
  // it, and that was a silent-no-sync bug the moment v3.9.1 added a SECOND
  // fetch site (getRemoteStatus's background badge check). Both write
  // `refs/remotes/origin/main`; concurrently they are a compare-and-swap
  // race, and the loser dies with "cannot lock ref … is at <a> but expected
  // <b>". Reproduced against real git with a bare local remote: the user's
  // pull failed 11 of 12 times, before the merge, showing a raw git
  // transcript containing three absolute filesystem paths. The v3.9.1 UI
  // made it self-inflicted — the Sync view re-enabled its buttons and THEN
  // fired the badge check, so the user's own next click landed inside the
  // window.
  //
  // WHY TOLERATING IT IS NOT "WIDENING A CATCH UNTIL THE ERROR GOES AWAY",
  // which is the failure mode this could easily have been. Verified against
  // real git, both directions: `git pull --no-rebase -X theirs origin main`
  // three lines below RUNS ITS OWN FETCH and merges FETCH_HEAD. It does not
  // read `refs/remotes/origin/main` and does not care whether that ref
  // moved. Driven from a deliberately stale origin/main it fetched, merged,
  // produced the correct file content, and left origin/main correct — exit
  // 0. So this fetch is a prerequisite for countIncoming()'s NUMBER, never
  // for the sync itself, and a failure here is exactly the same class of
  // event as a countIncoming() failure, which this catch has always
  // degraded rather than raised.
  //
  // THE PULL STILL FAILS LOUDLY WHEN IT SHOULD. Nothing is being swallowed:
  // a real cause (bad token, no network, repo gone) fails the merge below
  // too, and THAT error is unguarded except by recoverHygieneMergeConflict,
  // which re-throws anything not provably one of our own hygiene junk
  // files. Moving the error surface onto the merge means one authority for
  // "did the sync happen", and it is the operation that actually decides.
  // Honest cost, stated rather than hidden: a fetch that HANGS to its
  // timeout now costs its 120s before the merge spends its own, where it
  // previously aborted at 120s. That path is a hang, not the common
  // failure (a dead network or a rejected token fails in seconds).
  //
  // Count files actually coming FROM remote. Naive `diff HEAD..origin/main`
  // is symmetric — it counts files differing in EITHER direction, including
  // files we modified locally in the auto-save commit above. That produces
  // confusing reports like "pulled 206 / pushed 206" for the same 206 files.
  // Using `merge-base` lets us count only files origin advanced beyond the
  // common ancestor (v3.0.1-beta.6).
  //
  // v4.2.1, THE DELETION GUARD: the fetch now comes BEFORE the auto-save, and
  // the merge below merges the exact commit that was assessed (`target`),
  // never "whatever `git pull` fetches next", so what the person confirmed is
  // what is merged. If the reporting fetch lost a ref race to another process
  // (the cross-process case above), a second fetch that writes NO ref
  // (`--refmap=`: FETCH_HEAD only, so it cannot lose that race) names the
  // commit. Only when both fail does the pull stop, with the fetch's own
  // error, which is the same text `git pull`'s internal fetch printed.
  let filesPulled = 0;
  let commitsPulled = 0;
  let incomingCounted = false;
  let filePreview = [];
  // From FETCH_HEAD, never `refs/remotes/origin/main` (audit M1): see
  // fetchRemoteMainCommit().
  noteStep('ask');
  const target = await fetchRemoteMainCommit(120000);
  noteStep('look');
  try {
    const incoming = await countIncoming(target);
    commitsPulled = incoming.commits;
    filesPulled   = incoming.files;
    filePreview   = incoming.preview;
    incomingCounted = true;
  } catch { /* a count that cannot be made is reported as 0, as before */ }

  // Stage local changes, then THE DELETION GUARD, before the auto-save
  // commit: what this sync would delete from GitHub (local deletions the
  // auto-save would commit and the next push would send) and on this
  // computer (what the remote removed). Over the threshold and unconfirmed:
  // the index goes back to HEAD and nothing is committed or merged.
  let dirty = (await workLines()).length > 0 || finishing;
  if (dirty) await stageAll(safety);
  const { trees } = await guardDeletions(target, confirmed, ['out', 'in'], gitignoreBefore);

  // Saves of Claude and ChatGPT that GitHub has not got make room (cloud-backup.js). Never throws. Only now: the question
  // above is about HIS deletions, and when it stops this press nothing here may be missing.
  const press = await (await import('./cloud-backup.js')).beforeMerge({ git: laneGit, target, incoming: commitsPulled > 0 || !incomingCounted, press: opts[CLOUD_PRESS] });
  if (press.isHalf) {   // half-made saves are in the folder: committed now, the push half would send them
    await unstageAll(); await putGitignoreBack(gitignoreBefore);
    throw await halfMadeRefusal(press.failed);
  }
  if (press.changed) {
    dirty = (await workLines()).length > 0 || finishing;
    if (dirty) await stageAll(safety);
    if (trees) trees.index = await indexEntries();   // the merge asks it what is tracked here
  }

  // Auto-commit local changes so the pull merge succeeds — unchanged,
  // pre-existing behaviour (real content, unrelated to hygiene). With a
  // stopped merge this commit IS that merge, so it is settled like any other
  // (v4.20.0: before, its records were never re-merged and a line was lost).
  if (dirty) {
    const date = new Date().toLocaleString();
    await guardedCommit(`${FINISHED_SUBJECT} — ${date}`);
  }
  const settledStopped = finishing ? await settleMerge(null, { finished: true }) : null;

  // The prune's baseline — see pruneGhostDomainDirs(). Captured HERE, after
  // the auto-save commit and before the merge, so the deletion diff below
  // contains only what the REMOTE removed. Capturing it earlier would put
  // the user's own local deletions into that diff and hand the prune a
  // nomination it has no business acting on.
  //
  // An unborn HEAD (a repo with no commits) throws; that is not an error
  // condition here, it means nothing can have been deleted yet.
  let preMergeHead = null;
  try {
    const { stdout: headSha } = await git(['rev-parse', 'HEAD']);
    preMergeHead = headSha.trim() || null;
  } catch { /* no commits yet — prune nothing */ }

  // The same project renamed differently on two computers: stop before the
  // merge, which would make two projects that both claim the old name.
  // Nothing coming in (the common press): no merge, nothing to compare.
  const clash = preMergeHead && (commitsPulled > 0 || !incomingCounted) ? await renameClash(preMergeHead, target) : null;
  if (clash) {
    throw refusal('sync-rename-clash', renameClashMessage(clash), clash);
  }

  // ── ORDERING IS LOAD-BEARING (HIGH-severity adversarial-audit finding,
  // fixed here) ──────────────────────────────────────────────────────────
  // untrackStaleWriteLocks()/untrackStaleDSStore()/cleanupStaleLocalLocks()
  // used to run HERE, before the merge below. That is unsafe: `git rm
  // --cached` removes a path from the INDEX but leaves it on disk — an
  // UNTRACKED file. If origin/main's incoming tree still (or again — Finder
  // rewrites .DS_Store on essentially every folder browse) carries that same
  // path as TRACKED, git's merge preflight check refuses to clobber the
  // untracked local file:
  //
  //   error: The following untracked working tree files would be
  //   overwritten by merge:
  //           .DS_Store
  //   Please move or remove them before you merge.
  //   Aborting
  //
  // — a hard, non-retryable failure (exit 2, no merge state created) that
  // used to have no friendlyError() mapping, so the user saw raw git text
  // and Sync was simply broken. Reproduced against real git with two
  // machines sharing a bare remote (see test-sync-hygiene.js's "pull()
  // merge-safety ordering" section) — this is not theoretical: the real
  // knowledge repo carries exactly these three paths today, at three
  // different depths.
  //
  // Fix: run the untrack/cleanup AFTER a successful merge, never before.
  // While `.write-lock`/`.DS_Store` are still tracked locally at merge
  // time, the merge treats them as normal file updates instead of an
  // untracked-file collision.
  // The commit that was assessed, and no other (v4.2.1). `-X theirs` as
  // `git pull --no-rebase -X theirs origin main` used, which this replaces.
  // git's own rename detection stands (AUDIT420-2 B1: turning it down
  // stranded a renamed domain's incoming work in the old folder). The one
  // guess that is wrong for this app, a deleted project's file paired with a
  // new project's file (N6), is put back by the settle step.
  const comesIn = commitsPulled > 0 || !incomingCounted;
  if (comesIn) noteStep('in', incomingCounted ? { n: filesPulled } : {});
  const mergeArgs = ['merge', '--no-edit', '-X', 'theirs', '-m', commitMessage(MERGE_SUBJECT), target];
  const { value: pullOut, kept: keptHere } = await mergeBesideStarts(safety, () => mergeKeepingUntracked(trees, target, async () => { try {
    return (await git(mergeArgs, { timeout: 120000 })).stdout;
  } catch (err) {
    // Even with the reordering above, the SAME preflight check (or a
    // genuine modify/delete conflict — see recoverHygieneMergeConflict) can
    // still occur during the fleet-wide transition window: any OTHER
    // machine not yet updated to this fix can still push a tracked,
    // Finder-touched .DS_Store, and THIS machine may have already untracked
    // its own copy on an earlier pull/push cycle, leaving it untracked-on-
    // disk again by the time this merge runs. Recover automatically, but
    // ONLY when every implicated path is unambiguously one of our own
    // hygiene junk files — never for anything that could be real wiki
    // content.
    return recoverHygieneMergeConflict(err, mergeArgs);
  } }));

  // The settle step: records of both computers, the later handoff, this
  // computer's text kept beside a file both changed. Before any later commit,
  // while HEAD is the merge.
  if (comesIn) noteStep('join');
  const settled = await settleMerge(preMergeHead);
  const recordsMerged = settled.records;
  const settledAll = [settledBefore, settledStopped, settled].filter(Boolean);
  settled.kept.push(...keptHere);
  const settledSaid = settledSentence({
    kept: settledAll.flatMap((x) => x.kept),
    sharedIdentity: settledAll.some((x) => x.sharedIdentity),
    briefs: _settleNotes.briefs,
    replaced: settledAll.flatMap((x) => x.replaced || []),
    renamesUndone: settledAll.flatMap((x) => x.renamesUndone || []),
    finishedAsItStood: _settleNotes.finishedAsItStood || [],
    renamedTwice: _settleNotes.renamedTwice || [],
  });

  // NOW it's safe: whatever origin had for these paths has already been
  // merged in (or the recovery above resolved the one conflict shape our
  // own hygiene files can cause), so `git rm --cached` here can no longer
  // collide with a still-pending merge write. v3.5.1's two additions
  // (.obsidian/workspace.json + the *.base/Untitled leftovers) follow the
  // EXACT same after-merge placement, for the exact same reason — see the
  // ordering writeup above this try/catch.
  await untrackStaleWriteLocks();
  await untrackStaleDSStore();
  await untrackStaleObsidianWorkspace();
  await untrackStaleObsidianLeftovers();
  await cleanupStaleLocalLocks();
  // The merge can have brought a gitlink another computer pushed.
  await dropUnsafeFromIndex(safety);
  const folded = await foldWriteLogCopies();

  // If the post-merge untrack staged anything, commit it now so pull() still
  // fully self-heals in one call — matches push()'s existing behaviour of
  // bundling the untrack into a real commit, instead of leaving the user
  // with dangling uncommitted changes after a "Pull only" click.
  if ((await workLines()).length) {
    await stageAll(safety);
    await guardedCommit(folded.length ? `Backup: joined ${folded.length} kept cop${folded.length === 1 ? 'y' : 'ies'} of the write log into it` : `Sync hygiene cleanup — ${new Date().toLocaleString()}`);
  }

  // Prune ghost domain directories. When another machine deletes a domain, the
  // pull removes every tracked file, but empty dirs are left behind because git
  // doesn't track them. Scoped to what THIS merge deleted — read that
  // function's header before widening anything here.
  const { pruned, keptLocalContent } = await pruneGhostDomainDirs(preMergeHead);

  // We just merged everything origin had — anything cached about "waiting to
  // pull" describes a state that no longer exists.
  invalidateRemoteCache();
  // v4.12.1 fix round 1 (audit F2): the last remote OBSERVATION too (the
  // incoming file list the setup check reads, tray-summary.js) — after this
  // merge it described files that are here now, and Home kept asking for
  // Back up now after a backup that had succeeded. "Nobody checked since"
  // is the honest state until the next remote check.
  try { (await import('./tray-summary.js')).noteRemoteStatus(null); } catch { /* nothing kept */ }
  // Fix round 2 (re-audit R2): and Home's 60 s presence answer — it said
  // "1 newer save waiting on GitHub · Back up now brings it in" right after
  // the backup that brought it in. The next read recomputes from disk.
  try { (await import('../routes/computers.js')).invalidatePresence(); } catch { /* not loaded */ }
  await recordSyncSuccess();

  const pulledResult = await finishWithBackup({
    pulled: true,
    filesChanged: filesPulled,
    commitsPulled,
    files: filePreview,
    pruned,
    // Folders this pull's merge emptied of tracked files but which still
    // hold something the user has not pushed. Reported rather than removed
    // — see pruneGhostDomainDirs() rule 4. Additive on the wire: the
    // pre-redesign shell (deleted in v3.41.0; /old now redirects to /) used
    // to read `pruned` only, so this field never affected it while it lived.
    prunedKept: keptLocalContent,
    // Record files whose records from both computers were kept (sync-records.js).
    recordsMerged,
    // v4.20.0: what the settle step kept, in one sentence (null when nothing).
    settled: settledSaid,
    keptCopies: settledAll.flatMap((x) => x.kept.map((k) => k.copy)),
    details: pullOut,
  }, safety);
  Object.defineProperty(pulledResult, ASSESSED_REMOTE, { value: target, enumerable: false });
  return pulledResult;
}

/**
 * Recovery for the two merge-failure shapes our own hygiene files
 * (.write-lock / .DS_Store) can cause, both verified against real git:
 *
 *  (A) PREFLIGHT ABORT — "The following untracked working tree files would
 *      be overwritten by merge". Fires BEFORE the merge algorithm starts, so
 *      nothing was merged and no conflict state exists. Cause: an earlier
 *      untrack (this module's own untrackStaleWriteLocks/DSStore, from a
 *      previous sync cycle) left the file on disk as untracked; origin
 *      still (or again) has it tracked at that exact path.
 *
 *  (B) MODIFY/DELETE CONFLICT — "CONFLICT (modify/delete): <path> deleted
 *      in HEAD and modified in <sha>". Fires mid-merge when the physical
 *      file was ALSO absent locally (e.g. cleanupStaleLocalLocks() just
 *      deleted a stale .write-lock, or the untracked copy was manually
 *      removed) so the preflight check in (A) doesn't trip, but the commit
 *      graph itself genuinely diverges (we deleted-from-index, they
 *      modified). With `-X theirs`, git already resolves the CONTENT (keeps
 *      theirs' version) but leaves the merge uncommitted — `git status
 *      --porcelain` reports the path with a "U" in one of its two status
 *      columns (DU/UD/AU/UA/UU/AA).
 *
 * Shape A is recovered ONLY when every implicated path matches our own junk
 * patterns (isHygieneJunkPath); otherwise the ORIGINAL error is re-thrown.
 *
 * Shape B (v4.20.0, the Backup repair) settles what it knows (knownUnmerged):
 * junk files; a file deleted on one computer and changed on the other, where
 * the CHANGED side stays (dropping it would discard work); a pair or record
 * file both computers added, which the settle step decides. Anything else is
 * PUT BACK (`git merge --abort`: the folder is HEAD again, which holds every
 * local change, committed just before) and refused in one sentence. Before,
 * such a merge was left stopped and the next press committed the folder as it
 * stood, losing this computer's records and newer handoffs (AUDIT420-1 #1, N1).
 */
async function recoverHygieneMergeConflict(err, mergeArgs) {
  const untrackedPaths = extractUntrackedOverwritePaths(err.message);
  if (untrackedPaths.length > 0) {
    if (!untrackedPaths.every(isHygieneJunkPath)) throw err;
    for (const p of untrackedPaths) {
      try { await unlink(path.join(getDomainsDir(), p)); } catch { /* best-effort */ }
    }
    // Nothing was merged yet — the preflight check aborts before any merge
    // state is created — so a plain retry is the correct next step. If this
    // retry ALSO throws (e.g. a genuinely different problem), it propagates
    // unchanged to the caller; we deliberately do not loop/recurse here.
    const { stdout } = await git(mergeArgs, { timeout: 120000 });
    return stdout;
  }

  // Shape B: an in-progress conflicted merge. `git status --porcelain` (with
  // quoting disabled so a non-ASCII path isn't C-quoted and mismatched
  // against isHygieneJunkPath) is the source of truth for exactly which
  // paths are unresolved — more reliable than re-parsing the error text,
  // which is not guaranteed to enumerate every conflicting path.
  const lines = await unmergedLines();
  if (lines.length === 0) throw err;
  // v4.20.0: a stop the recovery does not know is put back (the folder is
  // HEAD again, nothing lost: everything was committed just before) and
  // refused in one sentence; it is never left for the next press to commit
  // as it stands.
  if (!lines.every(knownUnmerged)) {
    await abortMerge();
    throw mergeRefusal(lines.filter((l) => !knownUnmerged(l)).map((l) => l.slice(3)));
  }
  await settleUnmerged(lines);
  // v4.12.0 (C-8): not --no-edit (MERGE_MSG's text): the one builder, so this
  // merge carries the trailer too.
  try {
    await git(['commit', '-m', commitMessage(MERGE_SUBJECT)]);
  } catch (commitErr) {
    if (!commitErr.message.includes('nothing to commit')) throw commitErr;
  }
  return lines.every((l) => isHygieneJunkPath(l.slice(3)))
    ? '(merge completed — auto-resolved a conflict on hygiene-only files: .write-lock/.DS_Store)'
    : '(merge completed — a file deleted on one computer and changed on the other was kept with its change)';
}

/** Unmerged paths of a stopped merge, as porcelain lines (`XY path`). */
async function unmergedLines() {
  // -z: without it git puts a name with a space in quotes, and the line would not be recognised.
  const { stdout } = await gitArgv(['status', '--porcelain', '-z']);
  return stdout.split('\0').filter((line) => /^(?:DD|DU|UD|AU|UA|UU|AA) /.test(line));
}

/**
 * What the recovery settles (v4.20.0): our own hygiene files; a file deleted
 * on one computer and changed on the other (the changed side stays, never
 * dropped); and a pair or record file both added or changed (its one writer's
 * later save, or both computers' records, decided by the settle step).
 */
function knownUnmerged(line) {
  const code = line.slice(0, 2); const p = line.slice(3);
  if (isHygieneJunkPath(p)) return true;
  // DD: one file renamed to two names, one on each computer; both new files stay.
  if (code === 'DU' || code === 'UD' || code === 'DD') return true;
  // A file one side added (or renamed) where the other side moved its folder
  // (a renamed domain: "file location"), or renamed while the other deleted
  // it: git put it where it belongs; it stays. Not a copy git moved aside
  // under `<name>~<commit>` (a file here, a folder there): that one is unknown.
  if ((code === 'AU' || code === 'UA') && !/~[^/]+$/.test(p)) return true;
  return (code === 'AA' || code === 'UU') && (!!pairFileOf(p) || !!recordKind(p));
}

/** Resolves every (known) unmerged line in the index; the commit is the caller's. */
async function settleUnmerged(lines, { keepLaterWork = false } = {}) {
  const twice = lines.filter((l) => l.startsWith('DD')).map((l) => l.slice(3));
  // Two computers that each replaced a kept text look like one; the settle step says that.
  _settleNotes.renamedTwice = [];
  for (const p of twice) if (!(isSourceTextPath(p) && isSourceText(p, await showBlob('', `1:${p}`)))) _settleNotes.renamedTwice.push(p);
  for (const line of lines) {
    const code = line.slice(0, 2); const p = line.slice(3);
    if (twice.length && (code === 'AU' || code === 'UA') && !(keepLaterWork && await savedSinceStop(p))) {
      // git wrote ONE joined text, theirs preferred, under both new names: each
      // file gets its own computer's text back. (Not there under that name: another case.)
      try { await git(['--literal-pathspecs', 'checkout', code === 'AU' ? 'HEAD' : 'MERGE_HEAD', '--', p]); (_settleNotes.taken ||= new Set()).add(p); continue; } catch { /* as git put it */ }
    }
    if ((code === 'AA' || code === 'UU') && keepLaterWork && await savedSinceStop(p)) {
      // AUDIT420-2 I1: a merge an earlier version left stopped, and a save
      // into this file since: that text was never committed anywhere. It is
      // kept as it is; the settle step weighs it as a third side.
    } else if (code === 'AA' || code === 'UU') {
      // Theirs as git's preference had it; the settle step then keeps the
      // later save (pair) or both computers' records (record file).
      (_settleNotes.taken ||= new Set()).add(p);
      try { await git(['--literal-pathspecs', 'checkout', '--theirs', '--', p]); } catch { await git(['--literal-pathspecs', 'checkout', '--ours', '--', p]); }
    } else if ((code === 'DU' || code === 'UD') && await keepBriefInRenamedProject(p, code === 'DU' ? 'HEAD' : 'MERGE_HEAD')) {
      continue;
    }
    // --literal-pathspecs: defense in depth alongside isHygieneJunkPath's
    // own pathspec-magic character rejection.
    await git(['--literal-pathspecs', 'add', '-A', '--', p]);
  }
}

/**
 * AUDIT420-1 #4: a brief changed here while the other computer renamed the
 * project (or the other way round) is not a new project under the old name:
 * it is kept in the renamed project as `project-from-<old>.md`, and the old
 * folder is left to settleFormerNames, which joins its handoffs.
 * `deletedIn`: the side that removed the old brief. → true when moved.
 */
async function keepBriefInRenamedProject(p, deletedIn) {
  const m = /^([^/]+)\/state\/([^/]+)\/project\.md$/.exec(p);
  if (!m) return false;
  const [, domain, from] = m;
  let to = null;
  try {
    const { stdout } = await gitArgv(['grep', '-l', '-F', '-e', JSON.stringify(from), deletedIn, '--', `${domain}/state/*/project.json`], { okCodes: [1] });
    for (const hit of stdout.split('\n').filter(Boolean)) {
      const rel = hit.slice(deletedIn.length + 1);
      const mm = /^[^/]+\/state\/([^/]+)\/project\.json$/.exec(rel);
      if (!mm || mm[1] === from) continue;
      const meta = JSON.parse((await showBlob(deletedIn, rel, {})).toString('utf8'));
      if (Array.isArray(meta.formerNames) && meta.formerNames.includes(from)) { to = mm[1]; break; }
    }
  } catch { return false; }
  if (!to) return false;
  const src = path.join(getDomainsDir(), p);
  let text;
  try { text = await readFile(src); } catch { return false; }
  let name = `project-from-${from}.md`;
  for (let n = 2; n < 100; n++) {
    const at = path.join(getDomainsDir(), domain, 'state', to, name);
    let have = null;
    try { have = await readFile(at); } catch { /* free */ }
    if (have === null || have.equals(text)) break;
    name = `project-from-${from}-${n}.md`;
  }
  const rel = `${domain}/state/${to}/${name}`;
  await mkdir(path.join(getDomainsDir(), domain, 'state', to), { recursive: true });
  await writeFileAtomic(path.join(getDomainsDir(), rel), text);
  await git(['--literal-pathspecs', 'rm', '-q', '-f', '--', p]);
  await git(['--literal-pathspecs', 'add', '--', rel]);
  _settleNotes.briefs.push({ from, to, file: name });
  return true;
}

/** Notes of this press's recovery for the result sentence (reset at each pull). */
let _settleNotes = { briefs: [] };

/** Was this unmerged file written after the stop (its text is neither side's, as git hashes it)? */
async function savedSinceStop(p) {
  try {
    const { stdout: st } = await gitArgv(['ls-files', '-u', '-z', '--', `:(literal)${p}`]);
    const sides = new Set(st.split('\0').filter(Boolean).map((e) => e.split(' ')[1]));
    const { stdout: h } = await gitArgv(['hash-object', `--path=${p}`, '--', path.join(getDomainsDir(), p)]);
    return !sides.has(h.trim());
  } catch { return false; }
}

async function abortMerge() {
  try { await git(['merge', '--abort']); } catch (e) {
    throw refusal('sync-merge-refused', MERGE_NOT_PUT_BACK,
      { cause: String((e && e.message) || e).slice(0, 300) });
  }
}

// The sentences of the two refusals of the settle step, as data: the published
// error catalogue (scripts/build-error-catalogue.mjs) calls these same functions.
/** sync-rename-clash: one project renamed differently on two computers. */
export function renameClashMessage(clash) {
  return `This backup stopped before changing anything: the project “${clash.from}” was renamed to “${clash.there}” on another computer and to “${clash.here}” on this one. Rename “${clash.here}” to “${clash.there}” here, then press Back up now.`;
}
/** sync-merge-refused: what git stopped on that the settle step cannot settle. `paths` as git names them. */
export function mergeRefusedMessage(paths) {
  // git's `~<branch or commit>` ending names a copy the put-back removed: name the path the person sees.
  const first = (paths[0] || '').replace(/~[^/]*$/, '');
  return `This backup stopped before changing anything: “${first}”${paths.length > 1 ? ` and ${paths.length - 1} more` : ''} changed on both computers in a way The Curator cannot settle on its own (for example a file here and a folder of the same name there). Rename or move it on this computer, then press Back up now.`;
}
/** sync-merge-refused, the rarer case: git would not put the stopped merge back. */
export const MERGE_NOT_PUT_BACK = 'A backup stopped part-way and could not be put back. Nothing was sent. Ask for help before backing up again.';

export const STOPPED_PART_WAY = 'A backup stopped part-way. Press Back up now to finish it.';
const STOPPED_PART_WAY_UNCONNECTED = 'A backup stopped part-way. Connect Backup in Setup, then press Back up now to finish it.';
/** What passes by itself, or with a disk that has room again: the next press is fine, and nobody has to help. */
const PASSES = new Set(['half', 'EACCES', 'EPERM', 'EBUSY', 'EROFS', 'ENOSPC', 'EDQUOT', 'EMFILE', 'ENFILE']);
/** Half-made saves of Claude and ChatGPT are in the folder, so nothing is sent. `cause`: from cloud-backup.js. */
async function halfMadeRefusal(cause) {
  const said = cause === 'locked' ? (await import('./cloud-look.js')).BACKUP_RUNS.error : PASSES.has(cause) ? (isConfigured() ? STOPPED_PART_WAY : STOPPED_PART_WAY_UNCONNECTED) : MERGE_NOT_PUT_BACK;
  return refusal('sync-merge-refused', said, { cause });
}

export async function refuseHalfMade() {
  const half = await (await import('./cloud-backup.js')).halfMade();
  if (half) throw await halfMadeRefusal(half);
}
/**
 * Connected anew with saves half made: there is no Back up now yet that could finish them, so they are put back here, and made
 * again when the connect is done or has failed (setup()). `remoteMain`: GitHub's, or null when it has none.
 */
async function makeRoomToConnect(gitDir, remoteMain, press) {
  const cloud = await import('./cloud-backup.js');
  if (!(await cloud.halfMade())) return;
  await cloud.beforeMerge({ git: (args, o) => gitArgv(args, { ...o, gitDir }), target: remoteMain, incoming: true, press });
  if (press.failed) throw await halfMadeRefusal(press.failed);
}

function mergeRefusal(paths) {
  return refusal('sync-merge-refused', mergeRefusedMessage(paths), { paths: paths.slice(0, 20) });
}

/**
 * A press that finds a merge an earlier press (or version) left stopped:
 * known unmerged paths are settled and the caller's auto-save commits the
 * merge (then settled like any other); an unknown one puts the merge back,
 * and this press merges again. → true when a merge is being finished.
 */
async function settleStoppedMerge() {
  if (!mergeInProgress()) return false;
  // What git had put into the folder when it stopped (git 2.32 and newer): what differs from it is the person's or an agent's since.
  try { _settleNotes.stood = (await git(['rev-parse', '--verify', '-q', 'AUTO_MERGE'])).stdout.trim() || null; } catch { _settleNotes.stood = null; }
  const lines = await unmergedLines();
  if (lines.length && !lines.every(knownUnmerged)) {
    // Round three R2: a file of the stop written since (a handoff, a page) is
    // never put back over: put back only when nothing unmerged was saved into.
    let since = false;
    for (const l of lines) if (await savedSinceStop(l.slice(3))) { since = true; break; }
    if (!since) { try { await git(['merge', '--abort']); return false; } catch { /* work since the stop is in the way: finish below */ } }
    // AUDIT420-2 I2: never a refusal for ever. Finished as an earlier version
    // did (the folder as it stands, nothing of it dropped), then settled like
    // any merge, and said.
    for (const l of lines) await git(['--literal-pathspecs', 'add', '-A', '--', l.slice(3)]);
    _settleNotes.finishedAsItStood = lines.map((l) => l.slice(3));
    return true;
  }
  await settleUnmerged(lines, { keepLaterWork: true });
  return true;
}

/**
 * AUDIT420-1 #2: the same project renamed to two different names, one on
 * each side since the merge base. → { domain, from, here, there } or null.
 */
async function renameClash(ours, theirs) {
  let base = '';
  try { base = (await gitRead(['merge-base', ours, theirs])).stdout.trim(); } catch { return null; }
  if (!base) return null;
  const claimsAdded = async (rev) => {
    const out = new Map();
    let names = [];
    try { names = zList((await gitRead(['diff', '--name-only', '-z', '--no-renames', '--diff-filter=A', base, rev, '--', '*/state/*/project.json'])).stdout); } catch { return out; }
    for (const rel of names) {
      const m = /^([^/]+)\/state\/([^/]+)\/project\.json$/.exec(rel);
      if (!m) continue;
      try {
        const meta = JSON.parse((await showBlob(rev, rel, {})).toString('utf8'));
        const former = Array.isArray(meta.formerNames) ? meta.formerNames.filter((n) => typeof n === 'string') : [];
        for (const n of former) out.set(`${m[1]}/${n}`, { project: m[2], former });
      } catch { /* not a claim */ }
    }
    return out;
  };
  const here = await claimsAdded(ours);
  if (!here.size) return null;
  const there = await claimsAdded(theirs);
  for (const [key, h] of here) {
    const t = there.get(key);
    if (!t || t.project === h.project || t.former.includes(h.project) || h.former.includes(t.project)) continue;
    const [domain, from] = [key.slice(0, key.indexOf('/')), key.slice(key.indexOf('/') + 1)];
    return { domain, from, here: h.project, there: t.project };
  }
  return null;
}

// v3.5.1: extended to the two new hygiene-junk classes, PRECISELY — each
// new disjunct reuses the same validator its own untrack function uses, so
// this gate can never recognise a path its own untrack pass wouldn't have
// untracked. A widened version of this gate would let recoverHygieneMergeConflict
// silently auto-resolve a conflict on something that ISN'T disposable junk —
// see this function's callers' docblock for why that must never happen.
function isHygieneJunkPath(p) {
  return isSafeTrackedPath(p, '.write-lock', 1)
    || isSafeTrackedPath(p, '.DS_Store', null)
    || isSafeTrackedTailPath(p, ['.obsidian', 'workspace.json'])
    || isSafeTrackedPathSuffix(p, '.base', null)
    || isSafeTrackedPath(p, 'Untitled.md', null)
    || isSafeTrackedPath(p, 'Untitled 1.md', null);
}

/**
 * Parse the exact path list out of git's "untracked working tree files
 * would be overwritten by merge" preflight-abort message — each blocked
 * path is tab-indented on its own line between the marker line and the
 * "Please move or remove them" line. Verified against real git output for
 * single- and multi-path ASCII cases.
 *
 * KNOWN GAP (v3.0.16, non-ASCII domain names): git C-quotes non-ASCII bytes
 * in THIS message as octal escapes (`caf\303\251/.DS_Store`), and unlike
 * `status --porcelain` — which Shape B fixes with `-c core.quotePath=false`
 * — that option does NOT affect the merge-preflight text. So the extracted
 * string keeps its backslashes, `isSafePathSegment` rejects it, the
 * `every(isHygieneJunkPath)` gate is false, and the original error is
 * rethrown. Net effect: for a domain named e.g. `cafe\u0301` or a CJK name, a
 * .DS_Store collision does NOT self-heal — the user gets the "needs a
 * manual look" message for a zero-content junk file. FAIL-SAFE (nothing is
 * deleted or auto-committed), but the self-heal silently never fires.
 * To close it, decode git's C-quoting here (expand \NNN octal triplets to
 * bytes, decode UTF-8, unescape \\ \" \t \n) BEFORE validating.
 */
function extractUntrackedOverwritePaths(message) {
  const marker = 'The following untracked working tree files would be overwritten by merge:';
  const idx = message.indexOf(marker);
  if (idx === -1) return [];
  const lines = message.slice(idx + marker.length).split('\n');
  const paths = [];
  for (const line of lines) {
    if (line.startsWith('\t')) {
      paths.push(line.slice(1).trim());
    } else if (paths.length > 0) {
      break;
    }
  }
  return paths;
}

/**
 * Split NUL-separated git path output into the set of TOP-LEVEL segments.
 *
 * `-z` is what makes this safe to do by hand: without it git C-quotes any
 * path containing a non-ASCII byte, a space-edge case or a quote
 * (`"caf\303\251/x.md"`), and the quoting is NOT disabled by
 * `core.quotePath=false` on every command — see the KNOWN GAP on
 * extractUntrackedOverwritePaths above, which is exactly that bug. With
 * `-z` the bytes are literal and a `split('/')` means what it says.
 *
 * Rename records in `status --porcelain -z` emit a SECOND, bare path chunk
 * with no status prefix. Callers below only match a specific prefix, so a
 * bare chunk is ignored; a file perversely named `?? x` could make one look
 * like an untracked entry, which biases toward KEEPING a directory. That is
 * the safe direction and is why it is left alone rather than parsed harder.
 */
function topLevelSegments(nulSeparated, prefix = '') {
  const out = new Set();
  for (const chunk of String(nulSeparated).split('\0')) {
    if (!chunk) continue;
    let p = chunk;
    if (prefix) {
      if (!p.startsWith(prefix)) continue;
      p = p.slice(prefix.length);
    }
    const seg = p.split('/')[0];
    if (seg) out.add(seg);
  }
  return out;
}

/**
 * Remove the EMPTY SHELL a remote domain-delete leaves behind.
 *
 * ── WHY THIS EXISTS (v2.3.4, and the property that must survive) ─────────
 * Computer 2 deletes a domain and pushes. Computer 1 pulls: every TRACKED
 * file under `domains/test/` is removed, but the directory survives,
 * because git does not track directories and will not remove one that still
 * holds untracked content — and a domain's `raw/` and `conversations/`
 * folders are gitignored, so a real domain always does. The result was a
 * ghost: no `CLAUDE.md`, so `listDomains()` hid it from the app and MCP, while
 * Obsidian and Finder still showed the folder. The delete had not finished
 * propagating. That is the property this function exists to hold, and it
 * still holds it.
 *
 * ── WHY IT CHANGED (v3.33.0+) ────────────────────────────────────────────
 * The original test for "is this a ghost" was `no CLAUDE.md`, applied to
 * every non-dot directory at the top of the domains folder, on every pull,
 * unconditionally. Measured (research pass for docs/roadmap-automatic-sync.md,
 * nothing incoming from the remote):
 *
 *     before pull: [ Attachments, demo, newdomain ]
 *     after  pull: [ demo ]      pruned: ["Attachments","newdomain"]
 *
 * THE DOMAINS FOLDER IS A DOCUMENTED OBSIDIAN VAULT ROOT — docs/sync.md and
 * the user guide both tell people to point Obsidian at it, and Obsidian's
 * own default location for a pasted image is an attachments folder at the
 * vault root. So a folder created by the normal use of the tool we
 * recommend was recursively deleted by the next pull, with no confirmation
 * and no undo. So was a domain still being written by hand, before its
 * schema existed. "No CLAUDE.md" is evidence of a great many things; being
 * a deleted domain is only one of them.
 *
 * Worse, and not in the original report: `push()` runs `git add -A`, so a
 * stray folder that survived long enough to be pushed was TRACKED. Deleting
 * it here staged a deletion that the next push propagated to the remote and
 * from there to every other machine. The blast radius was not local.
 *
 * ── THE RULE NOW: PROOF, NOT INFERENCE ───────────────────────────────────
 * A directory is removed only when all four hold:
 *
 *   1. THIS pull's merge deleted tracked files under it (`preMergeHead..HEAD`,
 *      diff-filter=D). This is the whole fix. A folder git has never heard
 *      of cannot appear in a deletion diff, so it is now unreachable by this
 *      code no matter what it is named or what it contains. It also means a
 *      pull with nothing incoming prunes nothing, which is what the
 *      measurement above should always have shown.
 *   2. It has no `CLAUDE.md` (the v2.3.4 test, kept — necessary, never
 *      sufficient).
 *   3. Git tracks NOTHING under it any more. A partially-deleted domain is
 *      not a deleted domain. This also guarantees the removal can never
 *      stage anything, so it can never propagate on the next push.
 *   4. Nothing under it is untracked-and-not-ignored — i.e. nothing git
 *      would offer to commit. Ignored content (`raw/`, `conversations/`, `.DS_Store`) does not block, because that is the v2.3.4 case
 *      itself; a file the user made and has not pushed does.
 *
 * ── WHAT THIS NO LONGER HANDLES, STATED PLAINLY ──────────────────────────
 * (a) A domain whose `CLAUDE.md` the user deleted BY HAND locally is no
 *     longer swept away by a pull. It lingers, hidden from the app by the
 *     `listDomains()` schema filter, until the user deletes it themselves.
 * (b) A shell this function declines under rule 4 stays declined: the
 *     deletion diff that nominated it belongs to one pull and does not
 *     recur. The user is told (`prunedKept`) and can delete it, or push the
 *     local file and let the folder become a normal tracked thing again.
 * (c) A stray folder a user ALREADY has — the case that motivated this — is
 *     now permanently safe, not merely safer: it can only be nominated by a
 *     pull that deletes tracked files under that exact path, which requires
 *     that they pushed it and then deleted it somewhere else on purpose.
 *
 * FAILURE MODE, NAMED: every branch here fails toward KEEPING the
 * directory. A git call that throws, an unborn HEAD, a diff we cannot read
 * — all return without deleting anything. A lingering folder is a tidiness
 * bug the user can fix in one drag; a deleted one is gone, and for
 * `raw/`-only content it was never on GitHub to recover from.
 *
 * STILL DESTRUCTIVE, DELIBERATELY: a shell that passes all four rules is
 * removed WITH its ignored, machine-local content (`raw/` sources,
 * `conversations/`). Those files were never on the remote and cannot be
 * recovered. That is the v2.3.4 contract — deleting a domain on one machine
 * deletes it everywhere — and narrowing it further would leave the reported
 * case unhandled, so it is preserved rather than quietly dropped.
 *
 * @param {string|null} preMergeHead  commit HEAD pointed at BEFORE this
 *   pull's merge, captured by pull() after its auto-save commit. Null (no
 *   commits yet, or unreadable) prunes nothing.
 * @returns {{pruned: string[], keptLocalContent: string[]}}
 */
async function pruneGhostDomainDirs(preMergeHead) {
  const pruned = [];
  const keptLocalContent = [];

  // Rule 1's baseline. It must be a commit id and nothing else, even though
  // today's only caller derives it from rev-parse: git() no longer goes
  // through a shell (v4.1.2), but a value starting with `-` would still be
  // read by git as an option.
  if (!preMergeHead || !/^[0-9a-f]{7,64}$/.test(preMergeHead)) return { pruned, keptLocalContent };

  const base = getDomainsDir();

  let nominated, trackedTops, unpushedTops, protectedTops;
  try {
    // 1. What did this merge actually delete? Empty ⇒ nothing to do, which
    //    is the common case (most pulls delete nothing).
    const { stdout: deleted } =
      await git(['diff', '--diff-filter=D', '--name-only', '-z', preMergeHead, 'HEAD']);
    nominated = topLevelSegments(deleted);
    // An OPTIMISATION, not a guard: `nominated.has(name)` below is already
    // false for every name when the set is empty, and mutation M2 (removing
    // this line) is correctly GREEN. It exists so the ordinary pull — which
    // deletes nothing — costs two fewer git subprocesses.
    if (nominated.size === 0) return { pruned, keptLocalContent };

    // 3. What does git still track, and 4. what is untracked-not-ignored?
    //    Both are one bulk call each — no per-directory pathspec, so no
    //    quoting of a user-chosen folder name ever reaches a shell.
    const { stdout: tracked } = await git(['ls-files', '-z']);
    trackedTops = topLevelSegments(tracked);

    const { stdout: status } = await git(['status', '--porcelain', '-z']);
    unpushedTops = topLevelSegments(status, '?? ');

    // 5. Holds something that exists nowhere else and that git was told not to
    //    offer: a repository with its own history, or a credential file. Both
    //    are ignored, so rule 4 cannot see them, and repairing a gitlink nominates
    //    the very folder that holds the repository. Added because that rm would
    //    have deleted the nested repo on the OTHER computer.
    const { nestedRepos } = await scanWorkTree(base);
    const { stdout: ignored } = await git(['ls-files', '--others', '--ignored', '--exclude-standard', '-z']);
    protectedTops = new Set([
      ...nestedRepos.map((p) => p.split('/')[0]),
      ...zSplit(ignored).filter((p) => isCredentialPath(p) || isKeptHere(p)).map((p) => p.split('/')[0]),
    ]);
  } catch {
    // Cannot prove anything ⇒ delete nothing.
    return { pruned, keptLocalContent };
  }

  let entries;
  try {
    const { readdir } = await import('fs/promises');
    entries = await readdir(base, { withFileTypes: true });
  } catch { return { pruned, keptLocalContent }; }

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    if (!nominated.has(entry.name)) continue;          // 1. not deleted by this pull
    const dirPath = path.join(base, entry.name);
    // 2. live domain. SUBSUMED, and kept anyway: a live domain's CLAUDE.md
    //    is tracked (rule 3 keeps it) or locally-made and untracked (rule 4
    //    keeps it), so mutation M5 removing this line is GREEN and no test
    //    can see it. It stays because it is the v2.3.4 test, it is the only
    //    rule here that needs no git, and it is the last line of defence if
    //    a future edit weakens one of the other three.
    if (existsSync(path.join(dirPath, 'CLAUDE.md'))) continue;
    if (trackedTops.has(entry.name)) continue;         // 3. partial delete
    // 4. holds local work. ITS LIVE WINDOW IS NARROW AND THAT IS MEASURED:
    //    pull() commits the tree twice, and the second commit (`git add -A`,
    //    "Sync hygiene cleanup") runs immediately before this function — so
    //    anything the user left lying around is TRACKED by now and rule 3
    //    catches it. What is left for rule 4 is a write landing between that
    //    commit and this call: the MCP server or an ingest in ANOTHER
    //    process, which this app genuinely has. See section 5 / 5b of
    //    test-sync-prune-safety.js, which drives both halves.
    if (unpushedTops.has(entry.name) || protectedTops.has(entry.name)) {
      keptLocalContent.push(entry.name);
      continue;
    }
    try {
      await rm(dirPath, { recursive: true, force: true });
      pruned.push(entry.name);
    } catch { /* best-effort; fall through */ }
  }
  return { pruned, keptLocalContent };
}

// ── v4.18.0: the fast lane's git, through THIS module's chokepoints ──────────
//
// The fast lane (lane.js) never builds a git command line of its own:
// every call is `laneGit()` (gitArgv: argv only, planGit's `-c` arguments, the
// one limiter, sanitize() on every error text) or `laneFetch()` (the ONE fetch
// gate, gitFetch). The lane's fetch never writes FETCH_HEAD
// (`--no-write-fetch-head`, git ≥ 2.29, gated by the lane with no fallback),
// never maps onto a remote-tracking ref (`--refmap=`), never fetches tags and
// never starts gc. Backup reads GitHub's `main` from FETCH_HEAD
// (fetchRemoteMainCommit), so a lane fetch that wrote it would hijack Backup.
export async function laneGit(args, opts = {}) {
  if (!Array.isArray(args)) throw new TypeError('laneGit() takes an argument array');
  return gitArgv(args.map(String), {
    okCodes: opts.okCodes, input: opts.input, env: opts.env, raw: opts.raw, timeout: opts.timeout,
  });
}
export function laneFetch(refspecs, { timeout = 60000 } = {}) {
  if (!Array.isArray(refspecs) || !refspecs.length) throw new TypeError('laneFetch() takes refspecs');
  return gitFetch(['--no-tags', '--no-write-fetch-head', '--refmap=', '--no-auto-gc', 'origin', ...refspecs.map(String)], { timeout });
}
/** Text the lane may keep or show: sanitize() (no token-bearing URL) and scrubPaths (no absolute path). */
export function laneCleanText(text) {
  return scrubPaths(sanitize(String(text == null ? '' : text)));
}
/**
 * What the lane needs to know about this connection, read in this process:
 * connected?, the git dir, a key for the REPOSITORY (sha-256 of its identity,
 * never the URL or the token), another sync repository governing this folder
 * (the split), and whether a Backup run holds the gate now.
 */
export async function laneContext() {
  const configured = isConfigured();
  let repoKey = null;
  if (configured) {
    const cfg = await loadConfig();
    const id = cfg && repoIdentity(cfg.repoUrl);
    if (id) repoKey = createHash('sha256').update(id).digest('hex').slice(0, 16);
  }
  return {
    configured, gitDir: currentGitDir(), repoKey,
    splitRepo: foreignSyncRepoPresent(), syncRunning: !!getSyncJob().running,
  };
}
/** Backup's own folder check (the folder this repository was synced with); throws its refusal. */
export async function laneFolderCheck() {
  await assertSyncedFolderUnchanged();
}

export async function sync(opts = {}) {
  // Bidirectional sync: pull remote changes first, then push local changes.
  // This is the safest order — always get the latest before pushing. The
  // same confirmations reach both halves: the deletion tokens are bound to
  // the deletion set, not to HEAD, so the pull's auto-save does not make the
  // push ask again.
  const pullResult = await pull({ ...opts, [TAKE_SAVES]: true });
  // The push half assesses the commit the pull merged (audit m5), never a ref
  // the pull may not have moved.
  const assessed = pullResult && pullResult[ASSESSED_REMOTE];
  const pushResult = await push(assessed ? { ...opts, [ASSESSED_REMOTE]: assessed } : opts);
  return { pullResult, pushResult };
}

export async function disconnect() {
  // AN ADOPTED GIT DIR BELONGS TO ANOTHER INSTALL AND MUST NEVER BE DELETED
  // HERE. Without this branch, adoption (see setup()) would have created a
  // brand-new destructive path: the Mac app's Disconnect button would
  // `rm -rf` the browser install's `.knowledge-git`, taking that install's
  // entire sync history and its stored remote with it — a strictly worse
  // outcome than the split adoption exists to close. Disconnecting an
  // adopted install removes only THIS install's own credential file, which
  // is the whole of what this install owns.
  //
  // The check reads the config rather than comparing against
  // getSyncGitDir(), because a test seam or a future relocation could make
  // those two agree for reasons that have nothing to do with adoption.
  const adopted = configuredGitDir();
  const dir = currentGitDir();
  // v4.26.0: git's memory of what was sent goes with its folder, and the Undo of a start asks for it. Not written: Undo may
  // take a project that was sent, and undoneStaysOff() still keeps it off when it comes back.
  if (isConfigured()) await noteBackupLeft().catch((err) => console.error(`[sync] disconnect could not be noted: ${(err && err.code) || 'failed'}`));
  if (!adopted && existsSync(dir)) await rm(dir, { recursive: true, force: true });
  if (existsSync(currentConfigFile())) await unlink(currentConfigFile());
  // Audit F7: Disconnect turns automatic backup OFF (and forgets its pause), so
  // a later connection — even to another repository — never resumes sending
  // unasked. Best-effort: a damaged settings file is never overwritten.
  try {
    const { getAutoBackup, setAutoBackup } = await import('./config.js');
    if (getAutoBackup()) setAutoBackup(false);
    const { noteAutoBackupChanged } = await import('./auto-backup.js');
    await noteAutoBackupChanged(false);
  } catch { /* config_unreadable: the switch stays as the file says */ }
  // v4.18.0: Disconnect turns the fast lane OFF on this computer and clears
  // its cache, so a later connection never resumes sending unasked and no
  // other computer's lane copy outlives the connection that brought it.
  try {
    const { getFastLane, setFastLane } = await import('./config.js');
    if (getFastLane()) setFastLane(false);
  } catch { /* config_unreadable: the switch stays as the file says */ }
  await clearLaneCache().catch(() => {});
}

// ── Replace token (2026-11-19) ────────────────────────────────────────────────
//
// Before this, the only way to change the GitHub token Sync uses was
// Disconnect (which deletes this install's sync history folder) and connect
// again. The token lives in TWO places and both are rewritten here, together:
//   · the `origin` address inside the sync git dir's own config
//     (`https://<token>@github.com/…`), which is what push and pull use;
//   · `.sync-config.json`'s `token`, which the GitHub read client and the next
//     connect read.
// THE NEW TOKEN IS CHECKED FIRST, and only when the check passes is anything
// written. A refusal at any point before the writes leaves both places
// byte-identical.
//   · github.com (v3.99.2 audit): an authenticated GitHub API call,
//     GET /repos/{owner}/{repo} with `Authorization: Bearer <token>`, and the
//     answer must say `permissions.push === true`. `git ls-remote` is NOT
//     enough there: GitHub never checks the credential for a PUBLIC
//     repository (measured: a made-up token against octocat/Hello-World exits
//     0), so a mistyped token replaced a working one and the page said
//     "Token replaced". The API also tells read from write, so a token that
//     can only read is refused with its own sentence instead of being caught
//     by the next push.
//   · any other host, and file:// (the offline suites' fake GitHub): `git
//     ls-remote` with the new address (GIT_TERMINAL_PROMPT=0, a timeout). That
//     proves READ only; a token that cannot write is caught by the next push,
//     whose 403 message names the missing permission.
//
// AN ADOPTED GIT DIR (setup()'s adoption) is the other install's repository:
// its origin address is rewritten exactly as setup()'s adopt branch rewrites
// it, and `gitDir` stays in this install's config, because the file is
// rewritten with every key it had and only `token` changed.
//
// The token never leaves this function: not in a return value, not in an
// error, not in a log. Every error text is scrubbed of it as well as through
// sanitize(), in case git ever prints it without its `https://` prefix.

// Classic (`ghp_…`), fine-grained (`github_pat_…`) and the old 40-hex form are
// all letters, digits and underscores. Anything else is refused before it can
// reach a git argument.
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{20,255}$/;
const TOKEN_CHECK_TIMEOUT_MS = 30000;

// Test seam: runs between the git config write and the settings-file write,
// so the suite can make BOTH the write and its undo fail. Never set in
// production (only __setReplaceTokenHookForTest sets it).
let _afterRemoteWriteForTest = null;
export function __setReplaceTokenHookForTest(fn) { _afterRemoteWriteForTest = typeof fn === 'function' ? fn : null; }

function scrubToken(text, token) {
  const s = String(text == null ? '' : text);
  return token ? s.split(token).join('***') : s;
}

// The Replace-token refusals' sentences, as DATA: the code below uses these
// exact strings, and scripts/build-error-catalogue.mjs reads them to write the
// published error catalogue (docs/errors.md, llm-docs/curator-errors.md), so
// the page can never drift from what a person sees. Pure data; no behaviour.
export const REPLACE_TOKEN_MESSAGES = Object.freeze({
  'sync-token-missing': 'Paste the new GitHub token first. Nothing was changed.',
  'sync-not-configured':
    'Backup is not connected on this computer, so there is no GitHub token to replace. Connect a repository first.',
  'sync-token-invalid':
    'That doesn’t look like a GitHub token. Copy the whole token from GitHub (it starts with ' +
    'ghp_ or github_pat_) and paste it again. Nothing was changed.',
  'sync-config-unreadable':
    'The Curator couldn’t read which repository Backup uses, so the GitHub token was not changed. ' +
    'Choose Disconnect in “···” on the Backup page, then connect again with the new GitHub token.',
  'sync-new-token-rejected':
    'GitHub didn’t accept the new token. Check that you copied all of it and that it has not ' +
    'expired, then try again. Nothing was changed: Backup still has the GitHub token it had.',
  'sync-new-token-no-access': (repoLabel) =>
    'GitHub accepted the token, but it cannot open the repository Backup uses' +
    (repoLabel ? ' (' + repoLabel + ')' : '') + '. For a fine-grained token, give it that repository ' +
    'with Contents: Read and write; for a classic token, tick the repo scope. Nothing was changed.',
  // GitHub's 403 on GET /repos/:owner/:repo: the token is valid, and an
  // organisation's rule (single sign-on, fine-grained token approval, an IP
  // allow list) keeps it out. Scope advice would be wrong here.
  'sync-new-token-org-blocked': (repoLabel) =>
    'GitHub accepted the token, but the organisation that owns the repository Backup uses' +
    (repoLabel ? ' (' + repoLabel + ')' : '') + ' doesn’t let it in yet. If your organisation ' +
    'uses single sign-on, authorise the token for it on GitHub (Configure SSO, next to the token in ' +
    'your GitHub token settings). If it is a fine-grained token, an owner of the organisation may ' +
    'need to approve it first. Nothing was changed.',
  // GitHub answered with a redirect The Curator will not follow: to another
  // address than GitHub's own API, or one redirect after another.
  'sync-token-check-redirected':
    'GitHub didn’t answer the check of the new token itself: it pointed The Curator to another ' +
    'address, which The Curator doesn’t follow. Nothing was changed. Check that the repository Backup uses ' +
    'still exists on GitHub, then try again; if it keeps happening, copy the technical detail ' +
    'below and send it to support.',
  'sync-token-check-offline':
    'The Curator couldn’t reach GitHub to check the new token, so nothing was changed. ' +
    'Check your internet connection and try again.',
  'sync-token-check-failed':
    'The new token couldn’t be checked, so nothing was changed. Try again in a minute; if it ' +
    'keeps happening, copy the technical detail below and send it to support.',
  'sync-new-token-read-only':
    'GitHub accepted this token, but it can only read this repository, so Backup couldn’t send ' +
    'changes with it. Nothing was changed. Create a token with Contents: Read and write on this ' +
    'repository (or, for a classic token, the repo scope), then try again.',
  'sync-token-check-rate-limited':
    'GitHub is limiting requests right now, so the new token couldn’t be checked. Nothing was ' +
    'changed. Wait a few minutes, then try again.',
  'sync-token-save-failed':
    'The new token works, but The Curator couldn’t save it, so nothing was changed. ' +
    'Try again; if it keeps happening, copy the technical detail below and send it to support.',
  // The one refusal that cannot say "nothing was changed": the address in the
  // sync history folder was rewritten, the settings file could not be, and
  // putting the old address back failed too.
  'sync-token-save-partial':
    'The new token works, but The Curator could save it in only one of the two places Backup keeps ' +
    'it, and couldn’t undo that. Backup may now fail until both match. Open Setup › GitHub access and save it again with ' +
    'the same new token; if that fails too, copy the technical detail below and send it to support.',
});
const RTM = REPLACE_TOKEN_MESSAGES;

// ── The github.com check ──
// The API base is fixed in production. The offline suite points it at a local
// stub through __setGithubApiBaseForTest(); nothing else can change it (no
// environment variable, no config key), so a production check can only ever
// go to api.github.com.
const GITHUB_API_BASE = 'https://api.github.com';
let _githubApiBaseForTest = null;
export function __setGithubApiBaseForTest(base) { _githubApiBaseForTest = base || null; }

/** {owner, repo} when `repoUrl` is a github.com repository, else null. */
function githubRepoOf(repoUrl) {
  let u = String(repoUrl || '').trim();
  if (/^git@github\.com:/i.test(u)) u = 'https://github.com/' + u.slice('git@github.com:'.length);
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  let parsed;
  try { parsed = new URL(u); } catch { return null; }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') return null;
  const parts = parsed.pathname.replace(/\.git$/i, '').split('/').filter(Boolean);
  if (parts.length !== 2) return null;
  const ok = (x) => /^[A-Za-z0-9_.-]{1,100}$/.test(x) && x !== '.' && x !== '..';
  if (!ok(parts[0]) || !ok(parts[1])) return null;
  return { owner: parts[0], repo: parts[1] };
}

// Redirects GitHub's API may send the check on: a renamed or transferred
// repository answers 301 to /repositories/<id> on the same API. At most this
// many hops, and only while the address stays on that API's origin; fetch's
// own redirect handling is off, so the token header is re-sent only there and
// can never be carried to another host.
const TOKEN_CHECK_MAX_REDIRECTS = 3;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
// The cause codes of a fetch that got no answer because the network, DNS or
// the connection failed: only these (and a timeout) are "check your internet".
// A certificate failure, a malformed request or anything else is a failure of
// the CHECK, not of the connection.
const NETWORK_CAUSE_CODES = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ECONNABORTED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT',
  'ENETUNREACH', 'ENETDOWN', 'EHOSTUNREACH', 'EHOSTDOWN', 'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_CLOSED',
]);
function isNetworkFailure(err) {
  if (!err) return false;
  if (err.name === 'TimeoutError') return true;
  const cause = err.cause;
  if (cause && NETWORK_CAUSE_CODES.has(cause.code)) return true;
  // Every address of a host failed: an AggregateError whose errors carry the codes.
  if (cause && Array.isArray(cause.errors)) return cause.errors.some((e) => e && NETWORK_CAUSE_CODES.has(e.code));
  return false;
}

/**
 * Ask GitHub what the token may do on the repository. Throws a refusal; returns
 * nothing when the token can write. The token goes in one header and nowhere
 * else: never the URL, never an error text, never a log, never another host.
 */
async function checkTokenWithGithubApi({ owner, repo }, token, repoLabel) {
  const base = _githubApiBaseForTest || GITHUB_API_BASE;
  const apiOrigin = new URL(base).origin;
  let url = `${base}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const signal = AbortSignal.timeout(TOKEN_CHECK_TIMEOUT_MS);
  const redirected = (why) => {
    const out = refusal('sync-token-check-redirected', RTM['sync-token-check-redirected']);
    out.curatorSyncDetail = scrubToken(why, token);
    return out;
  };
  let res;
  for (let hop = 0; ; hop++) {
    try {
      res = await fetch(url, {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'the-curator-sync',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        redirect: 'manual',
        signal,
      });
    } catch (err) {
      const cause = err && err.cause && err.cause.code ? ` (${err.cause.code})` : '';
      const code = isNetworkFailure(err) ? 'sync-token-check-offline' : 'sync-token-check-failed';
      const out = refusal(code, RTM[code]);
      out.curatorSyncDetail = scrubToken(`GitHub API request failed: ${err && err.name === 'TimeoutError' ? 'timed out' : errorText(err)}${cause}`, token);
      throw out;
    }
    if (!REDIRECT_STATUSES.has(res.status)) break;
    const location = res.headers.get('location');
    let next = null;
    try { next = location ? new URL(location, url) : null; } catch { next = null; }
    if (!next) throw redirected(`GitHub API answered HTTP ${res.status} with no usable address to go on to`);
    // Name the host only: the rest of the address could carry anything.
    if (next.origin !== apiOrigin) throw redirected(`GitHub API answered HTTP ${res.status}, pointing to another host (${next.host}); not followed`);
    if (hop >= TOKEN_CHECK_MAX_REDIRECTS) throw redirected(`GitHub API redirected more than ${TOKEN_CHECK_MAX_REDIRECTS} times; stopped`);
    url = next.href;
  }
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  const ghMessage = body && typeof body.message === 'string' ? body.message.slice(0, 200) : '';
  const detail = scrubToken(`GitHub API answered HTTP ${res.status}${ghMessage ? `: ${ghMessage}` : ''}`, token);
  const fail = (code, message) => { const out = refusal(code, message); out.curatorSyncDetail = detail; return out; };
  if (res.status === 200) {
    if (!(body && body.permissions && body.permissions.push === true)) throw fail('sync-new-token-read-only', RTM['sync-new-token-read-only']);
    // L2 (2026-12-18): `permissions.push` is the PERSON's role; a fine-grained
    // token with Contents: Read-only reads true there. git's own push door
    // decides for the token (github-write-check.js); a check that gets no
    // clear answer saves nothing.
    const w = await tokenWrites({ owner, repo, token, base: _githubApiBaseForTest ? apiOrigin : null });
    if (w === 'yes') return;
    const said = scrubToken(`GitHub push check (git-receive-pack) → ${w === 'no' ? 'refused' : 'no clear answer'}`, token);
    const out = refusal(w === 'no' ? 'sync-new-token-read-only' : 'sync-token-check-failed', RTM[w === 'no' ? 'sync-new-token-read-only' : 'sync-token-check-failed']);
    out.curatorSyncDetail = said;
    throw out;
  }
  const rateLimited = res.status === 429 ||
    (res.status === 403 && (res.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(ghMessage)));
  if (rateLimited) throw fail('sync-token-check-rate-limited', RTM['sync-token-check-rate-limited']);
  if (res.status === 401) throw fail('sync-new-token-rejected', RTM['sync-new-token-rejected']);
  // 404 is what GitHub answers a token that cannot see a private repository.
  if (res.status === 404) throw fail('sync-new-token-no-access', RTM['sync-new-token-no-access'](repoLabel));
  // 403 (not a rate limit) on this endpoint is an organisation's rule keeping
  // a valid token out: SAML single sign-on, fine-grained token approval, an IP
  // allow list. A token merely lacking scope gets 404 (private) or 200 with
  // push false (public), never 403, so scope advice would be wrong here.
  if (res.status === 403) throw fail('sync-new-token-org-blocked', RTM['sync-new-token-org-blocked'](repoLabel));
  throw fail('sync-token-check-failed', RTM['sync-token-check-failed']);
}

function tokenCheckRefusal(err, token, repoLabel) {
  const scrubbed = new Error(scrubToken(errorText(err), token));
  const d = describeSyncError(scrubbed);
  let out;
  if (d.code === 'sync-token-rejected') {
    out = refusal('sync-new-token-rejected', RTM['sync-new-token-rejected']);
  } else if (d.code === 'sync-token-no-access' || d.code === 'sync-repo-not-found') {
    out = refusal('sync-new-token-no-access', RTM['sync-new-token-no-access'](repoLabel));
  } else if (d.code === 'sync-offline') {
    out = refusal('sync-token-check-offline', RTM['sync-token-check-offline']);
  } else {
    out = refusal('sync-token-check-failed', RTM['sync-token-check-failed']);
  }
  if (d.detail) out.curatorSyncDetail = scrubToken(d.detail, token);
  return out;
}

export async function replaceToken(newToken) {
  if (!isConfigured()) {
    throw refusal('sync-not-configured', RTM['sync-not-configured']);
  }
  const token = typeof newToken === 'string' ? newToken.trim() : '';
  if (!TOKEN_SHAPE.test(token)) {
    throw refusal('sync-token-invalid', RTM['sync-token-invalid']);
  }
  const configFile = currentConfigFile();
  let raw;
  let config;
  try {
    raw = await readFile(configFile, 'utf8');
    config = JSON.parse(raw);
  } catch { config = null; }
  if (!config || typeof config !== 'object' || typeof config.repoUrl !== 'string' || !config.repoUrl.trim()) {
    throw refusal('sync-config-unreadable', RTM['sync-config-unreadable']);
  }
  const repoLabel = displayUrl(config.repoUrl);
  const remoteUrl = buildRemoteUrl(config.repoUrl, token);
  const gitDir = currentGitDir();

  // 1. Check, writing nothing. The only network call in this function.
  const gh = githubRepoOf(config.repoUrl);
  if (gh) {
    await checkTokenWithGithubApi(gh, token, repoLabel);
  } else {
    try {
      await gitArgv(['ls-remote', '--heads', remoteUrl], { gitDir, timeout: TOKEN_CHECK_TIMEOUT_MS });
    } catch (err) {
      throw tokenCheckRefusal(err, token, repoLabel);
    }
  }

  // 2. The git config, remembering what was there so a failed config write
  //    below can put it back (the two places must never disagree).
  let previousUrl = null;
  try {
    previousUrl = (await gitArgv(['config', '--get', 'remote.origin.url'], { gitDir })).stdout.trim() || null;
  } catch { previousUrl = null; }
  try {
    await gitArgv(previousUrl ? ['remote', 'set-url', 'origin', remoteUrl] : ['remote', 'add', 'origin', remoteUrl], { gitDir });
  } catch (err) {
    const out = refusal('sync-token-save-failed', RTM['sync-token-save-failed']);
    out.curatorSyncDetail = scrubToken(sanitizeErrorDetail(errorText(err)), token);
    throw out;
  }
  await chmod(path.join(gitDir, 'config'), 0o600).catch(() => {});

  // 3. The sync config file: every key it had, only `token` changed, atomic, 0600.
  if (_afterRemoteWriteForTest) await _afterRemoteWriteForTest();
  try {
    await writeFileAtomic(configFile, JSON.stringify({ ...config, token }, null, 2), { mode: 0o600 });
  } catch (err) {
    // Put the git config back the way it was: the old address, or no origin
    // at all if there was none (v3.99.2 audit: an added origin used to stay).
    // Only a rollback that worked may say "nothing was changed".
    let rollbackErr = null;
    try {
      await gitArgv(previousUrl ? ['remote', 'set-url', 'origin', previousUrl] : ['remote', 'remove', 'origin'], { gitDir });
    } catch (e) { rollbackErr = e; }
    const code = rollbackErr ? 'sync-token-save-partial' : 'sync-token-save-failed';
    const out = refusal(code, RTM[code]);
    out.curatorSyncDetail = scrubToken(sanitizeErrorDetail(errorText(err) +
      (rollbackErr ? `\nUndo failed: ${errorText(rollbackErr)}` : '')), token);
    throw out;
  }
  // The badge may be holding a "token rejected" answer for up to a minute.
  invalidateRemoteCache();
  return { replaced: true, repoUrl: repoLabel };
}

export { friendlyError };

// Test-only surface for internal helpers that have no other public entry
// point. Production code never imports this. Mirrors the __testing pattern
// already used by atomic-write.js and write-registry.js.
export const __testing = {
  setWriteLogHook(f) { _writeLogHook = f || (async () => {}); },
  git,
  checkConnectInput,
  assertSyncedFolderUnchanged,
  readRecordedFolder,
  WORK_TREE_KEY,
  WORK_TREE_REAL_KEY,
  assessDeletions,
  guardDeletions,
  setAsideUnfinishedConnect,
  repoIdentity,
  foreignSyncGitDirCandidate,
  detectForeignSyncRepo,
  foreignSyncRepoPresent,
  connectableRepoUrl,
  localDateStamp,
  findGitLocks,
  pendingGroup,
  makeHeldUp,
  assessPullOverwrite,
  collisionsAreIdentical,
  localPathState,
  prepareRemote,
  looksLikeGitDir,
  configuredGitDir,
  currentGitDir,
  installDefaultGitDir,
  // Real `git fetch` subprocesses this module has issued. Read by the
  // concurrency assertions — see _fetchCount's declaration for why the
  // invariant is measured here and not inferred from a duration.
  fetchCount: () => _fetchCount,
  resetFetchCount: () => { _fetchCount = 0; },
  gitFetch,
  isSafePathSegment,
  isSafeTrackedPath,
  isSafeTrackedPathSuffix,
  isSafeTrackedTailPath,
  listTrackedGlob,
  untrackStaleWriteLocks,
  untrackStaleDSStore,
  untrackStaleObsidianWorkspace,
  untrackStaleObsidianLeftovers,
  cleanupStaleLocalLocks,
  ensureDomainsGitignore,
  DOMAINS_GITIGNORE_RULES,
  reconcileRecordFiles,
  settleMerge,
  isCleanIndexError,
  buildBackupReport,
  recoverHygieneMergeConflict,
  lastRunOf,
  isHygieneJunkPath,
  extractUntrackedOverwritePaths,
  pruneGhostDomainDirs,
  topLevelSegments,
  countIncoming,
  countNotOnGitHub,
  readLastSyncStamp,
  LAST_SYNC_KEY,
  invalidateRemoteCache,
  REMOTE_CHECK_TTL_MS,
  REMOTE_CHECK_FAILURE_TTL_MS,
  remoteCacheTtl,
};

// ─────────────────────────────────────────────────────────────────────────
// v4.12.0 (C-9 · C-10 · C-11): the Backup page's reads. All local: no fetch.
// ─────────────────────────────────────────────────────────────────────────

/** A merge stopped part-way: MERGE_HEAD in the sync git dir (a stat, no git). */
export function mergeInProgress() {
  try { return existsSync(path.join(currentGitDir(), 'MERGE_HEAD')); } catch { return false; }
}

/**
 * v4.13.0 fix round 2 (re-audit R1): the sync repository is in a state only a
 * PERSON should settle — a merge, cherry-pick, revert, rebase or bisect that
 * stopped part-way, or a HEAD that is not the `main` branch. An automatic
 * backup never commits or pushes over one (it pauses); an unreadable git
 * folder counts as one (fail safe). Each state is a file git itself writes.
 */
const STATES_NEEDING_A_PERSON = Object.freeze([
  ['MERGE_HEAD', 'a merge'], ['CHERRY_PICK_HEAD', 'a cherry-pick'], ['REVERT_HEAD', 'a revert'],
  ['rebase-merge', 'a rebase'], ['rebase-apply', 'a rebase'], ['BISECT_LOG', 'a bisect'],
]);
export function gitStateNeedsPerson() {
  try {
    const d = currentGitDir();
    for (const [f] of STATES_NEEDING_A_PERSON) if (existsSync(path.join(d, f))) return true;
    return readFileSync(path.join(d, 'HEAD'), 'utf8').trim() !== 'ref: refs/heads/main';
  } catch { return true; }
}

/**
 * The local branches of the sync repository and where HEAD points (one
 * `for-each-ref`, argv only). `branch` is HEAD's branch name, or null when
 * HEAD is detached; `hasMain` whether `refs/heads/main` exists; `others` the
 * other local branch names. null when git cannot say.
 */
async function branchFacts() {
  let d;
  try { d = currentGitDir(); } catch { return null; }
  let head = '';
  try { head = readFileSync(path.join(d, 'HEAD'), 'utf8').trim(); } catch { return null; }
  const m = /^ref: refs\/heads\/(.+)$/.exec(head);
  let names = [];
  // Short audit A3: the FULL ref name, stripped — `refname:short` is ambiguous with a tag of the same name.
  try { names = String((await gitArgv(['for-each-ref', '--format=%(refname)', 'refs/heads/'])).stdout).split('\n').map((x) => x.trim()).filter((x) => x.startsWith('refs/heads/')).map((x) => x.slice('refs/heads/'.length)); } catch { return null; }
  const branch = m ? m[1] : null;
  return { head, branch, hasMain: names.includes('main'), others: names.filter((x) => x !== branch && x !== 'main') };
}

/**
 * Back up now itself (re-audit R1, decided): a cherry-pick, revert, rebase or
 * bisect started BY HAND in the sync repository, a detached HEAD, or a HEAD on
 * a hand-made branch while `main` also exists (audit L1), is refused with a
 * plain sentence — committing over one would send its conflict markers, or
 * commit where no push ever sends. A stopped MERGE is not refused here: it is
 * the C-10 need "A backup stopped part-way", which a person's Back up now
 * finishes (by design, kept). A HEAD on another branch with NO `main` is the
 * pre-v3.96.1 install (audit A1): a person's press renames it first
 * (healLegacyBranch); what reaches here with no `main` is the automatic tick,
 * or a heal that could not run — each with its OWN sentence, never "switched
 * by hand … check out main" (re-audit F4/F5: that advice strands the old
 * branch's commits).
 */
const LEGACY_PRESS = 'The backup’s git folder still has the branch name an older version gave it (not main). Press Back up now: it renames it to main, then backs up.';
async function handStartedGitRefusal() {
  let d;
  try { d = currentGitDir(); } catch { return null; }
  for (const [f, what] of STATES_NEEDING_A_PERSON) {
    if (f === 'MERGE_HEAD') continue;
    if (existsSync(path.join(d, f))) return refusal('git-state-needs-person', 'Nothing was backed up: ' + what + ' was started by hand in the backup’s git folder and is not finished. Finish it or abort it in a terminal, then press Back up now.', { state: f });
  }
  let head = '';
  try { head = readFileSync(path.join(d, 'HEAD'), 'utf8').trim(); } catch { return null; }
  if (head && !head.startsWith('ref: ')) return refusal('git-state-needs-person', 'Nothing was backed up: the backup’s git folder is not on a branch (a detached HEAD, set by hand). Check out main in a terminal, then press Back up now.', { state: 'detached-HEAD' });
  if (!head || head === 'ref: refs/heads/main') return null;
  const branch = head.slice(5).replace(/^refs\/heads\//, '');
  const facts = await branchFacts();
  // v4.13.0 (audit L1): a branch other than `main`, made by hand while `main`
  // exists. Every connect path ends on `main` and push() sends only `main`,
  // so a commit made on another branch never reaches GitHub while push()
  // answered `pushed: true`. The branch name stays in the details.
  if (!facts || facts.hasMain) return refusal('git-state-needs-person', 'Nothing was backed up: the backup’s git folder is on another branch, not main (switched by hand). Check out main in a terminal, then press Back up now.', { state: 'other-branch', branch });
  if (facts.others.length) return legacyManyRefusal(branch, facts.others);
  return refusal('git-state-needs-person', 'Nothing was backed up: ' + LEGACY_PRESS.charAt(0).toLowerCase() + LEGACY_PRESS.slice(1), { state: 'legacy-branch', branch });
}
function legacyManyRefusal(branch, others) {
  return refusal('git-state-needs-person', 'Nothing was backed up: the backup’s git folder has no branch called main and more than one other branch, so The Curator can’t tell which one holds your backups. In a terminal, rename the one that holds them to main (git branch -m ‹its name› main), then press Back up now.', { state: 'legacy-branches', branch, others: others.slice(0, 10) });
}
async function assertNoHandStartedGitOperation() {
  const r = await handStartedGitRefusal();
  if (r) throw r;
}

/**
 * v4.13.0 (audit A1, owner decided: HEAL). An install connected by a
 * confirmed-overwrite Pull before v3.96.1 (fixed in 1d271e63, no heal) ran
 * `reset --hard origin/main` on a new repository whose HEAD was git's default
 * branch — often `master` — and never made `main`: it could pull, and every
 * push failed (`src refspec main does not match any`). When a PERSON presses
 * Back up now (push() or pull(), never the automatic tick: `automatic`) and
 * HEAD is `ref: refs/heads/<x>` (x ≠ main), there is NO `refs/heads/main`
 * and no OTHER local branch, the CURRENT branch is renamed once with
 * `git branch -M main` (argv only), logged to stderr, and said in the run's
 * result (`healedBranch`). Every guard after it still applies (folder,
 * deletion, merge, markers). Never healed over: a hand-started operation
 * (its refusal comes first), a branch beside main (refused), more than one
 * branch and no main (its own refusal: which one holds the backups is the
 * person's call), a rename git refuses (its own refusal, re-audit F4/F5).
 * Returns { healed } | { refusal } | null.
 */
async function healLegacyBranch(opts = {}) {
  if (opts.automatic === true) return null;
  let d;
  try { d = currentGitDir(); } catch { return null; }
  for (const [f] of STATES_NEEDING_A_PERSON) if (f !== 'MERGE_HEAD' && existsSync(path.join(d, f))) return null;
  const facts = await branchFacts();
  if (!facts || !facts.branch || facts.branch === 'main' || facts.hasMain) return null; // a branch beside main: refused, never renamed
  if (facts.others.length) return { refusal: legacyManyRefusal(facts.branch, facts.others) };
  try { await git(['branch', '-M', 'main']); } catch (err) {
    return { refusal: refusal('git-state-needs-person', 'Nothing was backed up: the backup’s branch (named by an older version) could not be renamed to main. Close any other program using the backup’s git folder, then press Back up now.', { state: 'legacy-rename-failed', branch: facts.branch, detail: scrubPaths(String(err && err.message || '')).slice(0, 300) }) };
  }
  console.error('[sync] the backup’s git branch was renamed to main (it was “' + facts.branch + '” with no main, from a connect before v3.96.1)');
  return { healed: facts.branch };
}

/**
 * v4.13.0 (audit L3, owner decision 2026-12-06): conflict markers left by a
 * merge. A file that still holds a whole marker block — a line starting
 * `<<<<<<< `, later a line that is exactly `=======`, later a line starting
 * `>>>>>>> ` — would be committed and sent as it is. A lone `=======` line is
 * a Markdown heading underline and never counts; neither does an opening
 * line with no separator and close after it.
 *
 * WHICH FILES: only TRACKED paths that differ from what GitHub holds —
 * unmerged paths (`ls-files -u`), paths changed against HEAD (`diff HEAD`)
 * and paths changed in commits not yet sent (`diff origin/main HEAD`). A
 * marker can only be NEW in one of those; a file unchanged since the last
 * backup is already on GitHub as it is, and refusing over it would block
 * every backup with no change of the user's own to fix. EVERY candidate path
 * is read (re-audit F3: no path cap — a cap failed open), each only if a
 * regular file (never through a link) of at most CONFLICT_SCAN_MAX_BYTES with
 * no NUL in its first 8,000 bytes (a binary file is not text), asynchronously,
 * yielding to the event loop between files (audit A4: 100 × 3.9 MB stalled
 * the server ~0.5 s in one block). A list git cannot give returns null: the
 * caller decides (Back up now goes on — its own git calls fail on a broken
 * repository anyway; the automatic tick pauses).
 */
const CONFLICT_SCAN_MAX_BYTES = 4 * 1024 * 1024;
// Orchestrator review (L3 false positive): in a Markdown file, marker lines
// inside a fenced code block are the page's own text (an article about git,
// a code example) and never count. CommonMark fences: 0-3 spaces, then 3 or
// more of ` or ~; closed by a fence of the SAME char at least as long with
// nothing after it; an unclosed fence runs to the end of the file. Any other
// text file keeps the strict rule (`markdown` false). So does a MERGE's own
// work (audit A2, narrowed by re-audit F1): an unmerged path (a merge or a
// stash pop that stopped), and — while MERGE_HEAD exists — a path whose
// content equals NEITHER side (HEAD:path nor MERGE_HEAD:path), i.e. text the
// merge or a person made during it. A page that only arrived from one side
// keeps the fence rule, so a clean stopped merge is never a dead end.
export function isMarkdownPath(p) { return /\.(md|markdown)$/i.test(String(p || '')); }
/**
 * Every whole marker block of `text`, each with `fenced` — true when the
 * block opens AND closes inside a Markdown fenced code block (only when
 * `markdown`). A block's `text` is its lines from `<<<<<<< ` to `>>>>>>> `,
 * joined with "\n".
 */
export function markerBlocks(text, { markdown = false } = {}) {
  const blocks = [];
  let stage = 0; // 0 outside, 1 after <<<<<<<, 2 after =======
  let cur = [];
  let openedFenced = false;
  let fence = null; // { ch, len } while inside a fenced code block
  for (const line of String(text).split(/\r?\n/)) {
    if (markdown) {
      if (fence) {
        const c = /^ {0,3}(`+|~+)[ \t]*$/.exec(line);
        if (c && c[1][0] === fence.ch && c[1].length >= fence.len) { fence = null; if (stage) cur.push(line); continue; }
      } else {
        const o = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
        if (o && !(o[1][0] === '`' && o[2].includes('`'))) { fence = { ch: o[1][0], len: o[1].length }; if (stage) cur.push(line); continue; }
      }
    }
    if (/^<{7} /.test(line)) { stage = 1; cur = [line]; openedFenced = !!fence; continue; }
    if (!stage) continue;
    cur.push(line);
    if (stage === 1 && /^={7}[ \t]*$/.test(line)) stage = 2;
    else if (stage === 2 && /^>{7} /.test(line)) { blocks.push({ text: cur.join('\n'), fenced: openedFenced && !!fence }); stage = 0; cur = []; }
  }
  return blocks;
}
/**
 * Does `text` hold a marker block that counts? Not Markdown: any block.
 * Markdown, the fence rule: a block outside a fence. Markdown, STRICT
 * (`sideFenced`, a Set — a merge's own text): a block outside a fence, or a
 * fenced block whose text does NOT also sit in a fence on either side of the
 * merge (short audit A1: a documented conflict example that both sides
 * already had is the page's own text; marks git writes are never inside a
 * fence on either side).
 */
export function hasConflictMarkerBlock(text, { markdown = false, sideFenced = null } = {}) {
  for (const b of markerBlocks(text, { markdown })) {
    if (!markdown || !b.fenced) return true;
    if (sideFenced instanceof Set && !sideFenced.has(b.text)) return true;
  }
  return false;
}
/** The fenced marker blocks of `path` as it is in `rev` (HEAD, MERGE_HEAD): a Set of block texts. */
async function fencedBlocksAt(rev, rel) {
  const out = new Set();
  try {
    const { stdout } = await gitArgv(['show', rev + ':' + rel], { okCodes: [128] });
    for (const b of markerBlocks(stdout, { markdown: true })) if (b.fenced) out.add(b.text);
  } catch { /* not on that side */ }
  return out;
}
const yieldToLoop = () => new Promise((r) => setImmediate(r));
let conflictScanOverride = null;
/** TEST-ONLY: replace the scan (e.g. `async () => null`, a list git could not give); null restores it. */
export function __setConflictScanForTest(fn) { conflictScanOverride = typeof fn === 'function' ? fn : null; }
export async function conflictMarkerFiles() {
  if (conflictScanOverride) return conflictScanOverride();
  const unmerged = new Set();
  const others = new Set();
  const changedVsHead = new Set();
  const changedVsMerge = new Set();
  const merging = mergeInProgress();
  try {
    const { stdout } = await gitArgv(['--no-optional-locks', 'ls-files', '-u', '-z']);
    for (const rec of zSplit(stdout)) { const t = rec.indexOf('\t'); if (t >= 0) unmerged.add(rec.slice(t + 1)); }
    const head = (await gitArgv(['rev-parse', '--verify', '--quiet', 'HEAD'], { okCodes: [1] })).stdout.trim();
    if (head) {
      for (const p of zSplit((await gitArgv(['--no-optional-locks', 'diff', '--name-only', '-z', '--no-renames', 'HEAD'])).stdout)) { changedVsHead.add(p); if (!unmerged.has(p)) others.add(p); }
      const origin = (await gitArgv(['rev-parse', '--verify', '--quiet', 'origin/main'], { okCodes: [1] })).stdout.trim();
      if (origin) for (const p of zSplit((await gitArgv(['diff', '--name-only', '-z', '--no-renames', origin, head])).stdout)) if (!unmerged.has(p)) others.add(p);
      if (merging) for (const p of zSplit((await gitArgv(['--no-optional-locks', 'diff', '--name-only', '-z', '--no-renames', 'MERGE_HEAD'])).stdout)) changedVsMerge.add(p);
    }
  } catch { return null; }
  const base = getDomainsDir();
  const found = [];
  const list = [...[...unmerged].map((p) => [p, true]), ...[...others].map((p) => [p, false])];
  for (const [rel, isUnmerged] of list) {
    if (typeof rel !== 'string' || !rel || rel.startsWith('/') || rel.split('/').includes('..')) continue;
    const abs = path.join(base, rel);
    try {
      const st = lstatSync(abs);
      if (!st.isFile() || st.size > CONFLICT_SCAN_MAX_BYTES) continue;
      const buf = await readFile(abs);
      if (buf.subarray(0, 8000).includes(0)) continue;
      // F1: strict for a merge's own text only (see above); A1: in a Markdown
      // page a fenced block both sides already had stays the page's own text.
      const strict = isUnmerged || (merging && changedVsHead.has(rel) && changedVsMerge.has(rel));
      const md = isMarkdownPath(rel);
      let sideFenced = null;
      if (strict && md) {
        sideFenced = await fencedBlocksAt('HEAD', rel);
        if (merging) for (const t of await fencedBlocksAt('MERGE_HEAD', rel)) sideFenced.add(t);
      }
      if (hasConflictMarkerBlock(buf.toString('utf8'), { markdown: md, sideFenced })) found.push(rel);
    } catch { /* gone or unreadable: nothing to send from it */ }
    await yieldToLoop();
  }
  return found;
}

/** The refusal for marker blocks, or null (also the automatic tick's reason). */
export async function conflictMarkerRefusal(known) {
  const files = known !== undefined ? known : await conflictMarkerFiles();
  if (!files || files.length === 0) return null;
  const named = files.slice(0, 3).join(', ') + (files.length > 3 ? ' and ' + (files.length - 3) + ' more' : '');
  // Review: with a merge stopped part-way (MERGE_HEAD) the marks are that
  // merge's — whoever started it — so the sentence never says "by hand".
  // Order: this check runs before anything finishes the merge, so a stopped
  // merge WITH marks is never committed; one without marks is still C-10's,
  // finished by this same Back up now.
  const merging = mergeInProgress();
  const who = merging ? 'a merge that stopped part-way leaves' : 'a merge done by hand leaves';
  // A5: a Markdown page that means to SHOW the marks can keep them in a code block.
  const codeBlock = !merging && files.some(isMarkdownPath) ? ' — or, to keep them as text in a Markdown page, put them in a code block —' : '';
  return refusal('git-state-needs-person',
    'Nothing was backed up: ' + (files.length === 1 ? '1 file still holds' : files.length + ' files still hold') +
    ' the clash marks ' + who + ' (lines starting <<<<<<<, ======= and >>>>>>>): ' + named +
    '. Open ' + (files.length === 1 ? 'it' : 'them') + ', keep the right text, remove those marker lines' + codeBlock + (codeBlock ? ' then' : ', then') + ' press Back up now'
    // Short audit A1: during a merge, its real exit too, in plain words.
    + (merging ? ' — or, to give up this merge, run git merge --abort in a terminal.' : '.'),
    { state: 'conflict-markers', files: files.slice(0, 20), count: files.length });
}
/** Back up now (push, and pull's auto-save): refuse to commit marker blocks. */
async function assertNoConflictMarkers() {
  const r = await conflictMarkerRefusal();
  if (r) throw r;
}

/**
 * A5 (never-hide): why the AUTOMATIC backup would pause now, in the words
 * Back up now would use — a hand-started operation, a branch that is not
 * main, the pre-v3.96.1 name Back up now heals (and what is left after that
 * heal: re-audit F6 — both steps, truthfully), a merge stopped part-way, or
 * marker blocks. null when nothing needs a person. Reads only.
 */
const dropLead = (m) => String(m || '').replace(/^Nothing was backed up: /, '').replace(/^./, (c) => c.toUpperCase());
/** Short audit A4: a cheap key of the repository's state (HEAD, the index's mtime, MERGE_HEAD) — the pause's re-check memo. */
export function repoStateKey() {
  try {
    const d = currentGitDir();
    let head = ''; try { head = readFileSync(path.join(d, 'HEAD'), 'utf8').trim(); } catch { /* none */ }
    let idx = 0; try { idx = lstatSync(path.join(d, 'index')).mtimeMs; } catch { /* none */ }
    return head + '|' + idx + '|' + (existsSync(path.join(d, 'MERGE_HEAD')) ? 'M' : '');
  } catch { return ''; }
}
export async function personNeededSentence() {
  const hand = await handStartedGitRefusal();
  let lead = '';
  if (hand) {
    if (!(hand.curatorSyncDetails && hand.curatorSyncDetails.state === 'legacy-branch')) return hand.message;
    lead = LEGACY_PRESS;
  }
  const files = await conflictMarkerFiles().catch(() => null);
  let rest = null;
  if (files === null) rest = 'The Curator could not check the changes for clash marks (git did not answer). Press Back up now to see why.';
  else {
    const markers = await conflictMarkerRefusal(files);
    if (markers) rest = dropLead(markers.message);
    else if (mergeInProgress()) rest = STOPPED_PART_WAY;
  }
  if (lead) return rest ? lead.replace(', then backs up.', '.') + ' Then: ' + rest : lead;
  if (rest) return rest;
  try { heldStarts(); } catch (err) { return err.message; }
  if (gitStateNeedsPerson()) return 'The backup’s git folder could not be read. Press Back up now to see why.';
  return null;
}

/**
 * When the oldest change not on GitHub was made: the oldest committer date on
 * origin/main..HEAD and the oldest mtime of an uncommitted path that exists
 * (≤ 200). Deletions alone ⇒ the last backup. Unknown ⇒ null (no stale need).
 */
export async function oldestPendingAt({ lastSync = null, up = null } = {}) {
  let oldest = Infinity;
  let deletionsOnly = false;
  // v4.17.1 (E4): with the status's own reading, no commit GitHub lacks → no log to read.
  if (!up || (up.haveOrigin && up.unpushedCommits > 0)) {
    try {
      const { stdout } = await keptByRefs('ahead-dates', () => gitArgv(['log', '--format=%cI', 'origin/main..HEAD'], { okCodes: [128] }), (r) => r.code === 0);
      for (const line of stdout.split('\n')) { const t = Date.parse(line.trim()); if (Number.isFinite(t) && t < oldest) oldest = t; }
    } catch { /* none */ }
  }
  try {
    const pend = await getPendingChanges({ cap: 200, up, upOnly: true });
    const files = (pend && pend.up && Array.isArray(pend.up.files)) ? pend.up.files : [];
    const base = getDomainsDir();
    let existing = 0;
    for (const f of files) {
      if (!f || typeof f.path !== 'string' || f.committed === true) continue;
      const st = localPathState(base, f.path);
      if (st.state !== 'present') continue;
      existing++;
      // The LATER of mtime and ctime (audit F4): a file copied or unpacked
      // with its old mtime kept (a 2019 PDF) arrived when its ctime says, so
      // it never makes a fresh change read as days old.
      const m = st.st ? Math.max(Number(st.st.mtimeMs) || 0, Number(st.st.ctimeMs) || 0) : NaN;
      if (Number.isFinite(m) && m > 0 && m < oldest) oldest = m;
    }
    deletionsOnly = files.length > 0 && existing === 0;
  } catch { /* unknown */ }
  if (Number.isFinite(oldest)) return new Date(oldest).toISOString();
  if (deletionsOnly && typeof lastSync === 'string' && Number.isFinite(Date.parse(lastSync))) return lastSync;
  return null;
}

function lastRunOf() {
  try {
    // v4.26.0: a failed backup stands until one worked, also over a restart (last-failure.js) and over a run that sent nothing.
    const failed = lastFailure();
    if (failed) return { kind: failed.kind, ok: false, code: failed.code, at: failed.at };
    const { last } = getSyncJob();
    if (!last) return null;
    return { kind: last.kind || null, ok: last.state !== 'failed', code: typeof last.code === 'string' ? last.code : null, at: last.finishedAt || null };
  } catch { return null; }
}

const TOKEN_REFUSED_CODES = new Set(['sync-token-rejected', 'sync-token-no-access']);
function tokenStateOf(lastRun, inc, seen = null) {
  if (lastRun && lastRun.ok === false && TOKEN_REFUSED_CODES.has(lastRun.code)) return { state: 'refused', checkedAt: lastRun.at };
  // v4.20.0: what GitHub said when Setup › GitHub access asked, or the end date it named, once nothing worked since.
  if (seen && seen.stoppedAt) {
    const since = Math.max(0, ...[lastRun && lastRun.ok ? lastRun.at : null, inc && inc.ok ? inc.checkedAt : null].map((v) => Date.parse(v || '')).filter(Number.isFinite));
    if (Date.parse(seen.stoppedAt) > since) return { state: 'refused', checkedAt: seen.stoppedAt };
  }
  if (inc && inc.ok) return { state: 'works', checkedAt: inc.checkedAt || null };
  return { state: 'unknown', checkedAt: null };
}
/** The remote check's last observation (tray-summary keeps it; no fetch). */
async function readRemoteIncomingCached() {
  try { const { readRemoteIncoming } = await import('./tray-summary.js'); return readRemoteIncoming(); } catch { return null; }
}

async function backupTokenSeenSafe() {
  try { const { backupTokenSeen } = await import('./github-access.js'); return backupTokenSeen(); } catch { return null; }
}

async function needsState({ pending, lastSync, up = null }) {
  const lastRun = lastRunOf();
  const seen = await backupTokenSeenSafe();
  const token = tokenStateOf(lastRun, await readRemoteIncomingCached(), seen);
  const oldest = pending > 0 ? await oldestPendingAt({ lastSync, up }) : null;
  return {
    configured: true, lastBackupAt: lastSync || null, lastRun, token: token.state, tokenCheckedAt: token.checkedAt, tokenEndsAt: seen ? seen.endsAt : null,
    mergeInProgress: mergeInProgress(), pending, oldestPendingAt: oldest, now: Date.now(), report: lastBackupReportSummary(),
  };
}

async function statusNeeds({ pending, lastSync, up = null }) {
  try {
    const { backupNeeds } = await import('./backup-needs.js');
    const st = await needsState({ pending, lastSync, up });
    const needs = backupNeeds(st);
    return { needs, needsCount: needs.length };
  // R6 (fix round 2): FAIL CLOSED — a read error is "can't check now"
  // (needsCount null, needsUnknown), never "no needs".
  } catch { return { needs: [], needsCount: null, needsUnknown: true }; }
}

/**
 * `byDomain` ({top folder: count}) as the Backup page's rows (audit F3; it
 * is an OBJECT, so the old `.map` threw and every row was lost). Each row
 * carries the domain's display NAME (never the slug on screen, D4). The
 * app's own `.curator` folder is never a row (its files are still counted
 * in `pending`); '' — files at the top of the knowledge folder — gets plain
 * words. Largest first, then by name.
 */
export async function pendingDomainRows(byDomain) {
  const { domainDisplayName, listDomains } = await import('./files.js');
  // R6 (fix round 2): a folder without CLAUDE.md is not a domain — it is a
  // row ("a folder"), never counted in "in N domains".
  let domains = null;
  try { domains = new Set(await listDomains()); } catch { domains = null; }
  const rows = [];
  for (const [domain, count] of Object.entries(byDomain || {})) {
    if (domain === '.curator' || !Number.isInteger(count) || count <= 0) continue;
    const isDomain = domain !== '' && (!domains || domains.has(domain));
    const name = domain === '' ? 'files at the top of the folder' : isDomain ? await domainDisplayName(domain) : domain;
    rows.push({ domain, name, count, ...(domain !== '' && !isDomain ? { isDomain: false } : {}) });
  }
  return rows.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** The Backup page's ONE read (C-11). Local; the remote check's cached result only. */
export async function getSyncOverview() {
  if (!isConfigured()) return { configured: false };
  const { backupNeeds, backupPrimary } = await import('./backup-needs.js');
  const st = await getStatus();
  const pendingCount = Number.isInteger(st.changesCount) ? st.changesCount : 0;
  // Fix round 3 (R6): FAIL CLOSED, like statusNeeds — a needs read error is
  // "can't check now" (needsUnknown), never "no needs" and never "backed up".
  let ns;
  let needs;
  let needsUnknown = false;
  try {
    ns = await needsState({ pending: pendingCount, lastSync: st.lastSync || null });
    needs = backupNeeds(ns);
  } catch {
    needsUnknown = true;
    needs = [];
    ns = ns || { lastRun: null, token: 'unknown', tokenCheckedAt: null, oldestPendingAt: null, report: null };
  }
  let pendingDomains = [];
  try {
    const pend = await getPendingChanges({ cap: 0 });
    pendingDomains = await pendingDomainRows((pend && pend.up && pend.up.byDomain) || {});
  } catch { pendingDomains = []; }
  const originals = await getOriginals({ listCap: 0 }).catch(() => null);
  // GitHub's side, from origin/main (no fetch): files and domains, cached by sha.
  let remote = { repo: null, branch: 'main', domains: null, files: null, private: null, incoming: null, incomingCheckedAt: null, incomingFrom: [] };
  try {
    const cfg = await loadConfig();
    remote.repo = cfg ? displayUrl(cfg.repoUrl) : null;
    const tree = await remoteTreeCounts();
    if (tree) { remote.domains = tree.domains; remote.files = tree.files; }
    const inc = await readRemoteIncomingCached();
    if (inc && inc.ok) { remote.incoming = Number.isInteger(inc.behindFiles) ? inc.behindFiles : (inc.files || []).length; remote.incomingCheckedAt = inc.checkedAt || null; }
    const tr = await readBackupTrailers({ range: 'HEAD..origin/main' });
    remote.incomingFrom = Object.keys(tr.lastBackupAt).map((id) => 'install:' + id);
  } catch { /* partial */ }
  return {
    configured: true,
    // "Backed up" only when nothing waits, nothing needs you and nothing is
    // held back (a credential-shaped file Sync never sends) — audit F2.
    headline: { wikiBackedUp: pendingCount === 0 && needs.length === 0 && !needsUnknown && !(Number.isInteger(st.heldBack) && st.heldBack > 0) && !st.startsWaiting, originals: originals ? { count: originals.count, bytes: originals.bytes } : null },
    thisComputer: { lastBackupAt: st.lastSync || null, pending: pendingCount, pendingDomains, oldestPendingAt: ns.oldestPendingAt },
    remote,
    token: { state: ns.token, checkedAt: ns.tokenCheckedAt, endsAt: ns.tokenEndsAt || null },
    lastRun: ns.lastRun,
    report: ns.report,
    needs,
    ...(needsUnknown ? { needsUnknown: true } : {}),
    primary: backupPrimary({ pending: pendingCount, needs }),
  };
}

let _treeCache = { sha: null, value: null };
async function remoteTreeCounts() {
  let sha = null;
  try { sha = (await gitArgv(['rev-parse', '--verify', '--quiet', 'origin/main'], { okCodes: [1] })).stdout.trim() || null; } catch { sha = null; }
  if (!sha) return null;
  if (_treeCache.sha === sha) return _treeCache.value;
  const { stdout } = await gitArgv(['ls-tree', '-r', '-z', '--name-only', 'origin/main']);
  const paths = stdout.split('\0').filter(Boolean);
  const tops = new Set();
  for (const p of paths) { const i = p.indexOf('/'); if (i > 0 && !p.startsWith('.') && p.slice(i + 1) === 'CLAUDE.md') tops.add(p.slice(0, i)); }
  const value = { files: paths.length, domains: tops.size };
  _treeCache = { sha, value };
  return value;
}

export const ORIGINALS_LIST_CAP = 2000;

/**
 * The original files that stay on this computer (each domain's raw/, git-ignored
 * by design): count, bytes, per domain, a list for Copy the list. lstat only —
 * no content is read; a link is never followed or counted. Works connected or not.
 */
export async function getOriginals({ listCap = ORIGINALS_LIST_CAP } = {}) {
  const { listDomains, isDomainReadonly } = await import('./files.js');
  const { lstat: lst, readdir: rd, realpath: rp } = await import('fs/promises');
  const base = getDomainsDir();
  let count = 0;
  let bytes = 0;
  const domains = [];
  const lines = [];
  let truncated = false;
  for (const d of await listDomains()) {
    const rawDir = path.join(base, d, 'raw');
    let st;
    try { st = await lst(rawDir); } catch { continue; }
    if (!st.isDirectory() || st.isSymbolicLink()) continue;
    let names = [];
    try { names = await rd(rawDir); } catch { continue; }
    let c = 0;
    let b = 0;
    for (const n of names.sort()) {
      if (n.startsWith('.')) continue;
      try {
        const f = await lst(path.join(rawDir, n));
        if (!f.isFile()) continue;
        c++; b += f.size;
        if (lines.length < listCap) lines.push(`${d}/raw/${n}`); else if (listCap > 0) truncated = true;
      } catch { /* gone */ }
    }
    if (!c) continue;
    let revealable = false;
    try {
      const [rr, rdm] = await Promise.all([rp(rawDir), rp(path.join(base, d))]);
      revealable = (process.platform === 'darwin' || process.platform === 'win32') && rr === path.join(rdm, 'raw');
    } catch { revealable = false; }
    let readonly = false;
    try { readonly = await isDomainReadonly(d); } catch { readonly = false; }
    const { domainDisplayName } = await import('./files.js');
    domains.push({ domain: d, name: await domainDisplayName(d), count: c, bytes: b, revealable, ...(readonly ? { readonly: true } : {}) });
    count += c; bytes += b;
  }
  return { count, bytes, domains, list: lines.join('\n'), listTruncated: truncated };
}
