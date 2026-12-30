/**
 * src/brain/remote-instructions.js — ask the project's remote default branch
 * before Setup says an instruction file is "only here".
 *
 *   · Never touches the person's repository (read-only local queries only).
 *   · Fetches into the app's own bare repository under
 *     `userDataPath('remote-check', sha16(url))`, with `--filter=blob:none`,
 *     `--depth=100`, `--no-write-fetch-head`, and the URL passed ONLY via
 *     GIT_CONFIG_* environment variables (never argv, never written to disk).
 *   · No program named by a repository runs: the person's folder is read with
 *     every transport refused (subprocess-env.js gitReadEnv), and a remote that
 *     is a local folder serves with every transport refused too.
 *   · IT OPENS NO WINDOW. Opening Setup is no press, so git, the credential
 *     helpers and ssh are told not to ask (networkEnv), and a sign-in that
 *     cannot be told so (an unknown credential helper, an ssh agent known to
 *     ask each time) is not used at all: no answer, no card. Not in our hands:
 *     a macOS keychain that is locked, or that does not know this git's helper,
 *     and an ssh agent that asks and is not recognised.
 *   · A copy that failed to fetch is removed (a left lock, half a pack), one
 *     copy and all of them have a cap, and one not used for 30 days goes.
 *   · Asking stops when nobody waits for the answer (`stop`).
 *   · All git calls run argv-only through git-limit.js `runLimited` and
 *     subprocess-env.js `gitReadInvocation`.
 *   · Nothing is logged; nothing is written to stdout; no URL, path or git
 *     text ever appears in the returned verdict.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, statSync, utimesSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { getProjectRepo } from './config.js';
import { gitRead, repoFingerprint } from './git-facts.js';
import { runLimited, callSite } from './git-limit.js';
import { getRemoteCheckDir } from './paths.js';
import { classifySection, inspectGitFile } from './setup-check.js';
import { pendingCommitOf, setupWritesIn } from './setup-commit.js';
import { readRuns } from './setup-install/runs.js';
import { knownCompositions } from './setup-install/section-write.js';
import { gitReadInvocation } from './subprocess-env.js';
import { ambiguousProjectNames, readTeam } from './working-state.js';

export const FETCH_TIMEOUT_MS = 15_000;
export const CACHE_TTL_MS = 10 * 60 * 1000;
export const MAX_BLOB_BYTES = 4 * 1024 * 1024;
/** No answer (offline, refused) is kept only this long: back online, the next opening of Setup asks again. */
export const UNKNOWN_TTL_MS = 60 * 1000;
/** One copy's cap, also while it is being fetched, and the cap of all of them together. */
export const MAX_BARE_BYTES = 64 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 256 * 1024 * 1024;
const UNUSED_MS = 30 * 24 * 60 * 60 * 1000;
const WATCH_MS = 250;
const NETWORK_CONFIG_ARGS = Object.freeze(['-c', 'core.askPass=', '-c', 'credential.interactive=false']);
// BatchMode: ssh asks nothing. The rest: a silent server is left after about 10 s, also when git was stopped before.
const SSH_COMMAND = 'ssh -o BatchMode=yes -o ConnectTimeout=10 -o ServerAliveInterval=5 -o ServerAliveCountMax=2 -o ControlMaster=no -o AddKeysToAgent=no';
const CACHE_MAX = 128;

const _cache = new Map();     // cacheKey -> { at, verdict, since }
const _flying = new Map();    // cacheKey -> { p: Promise<{ verdict, since }>, stops: [fn], dead }
const _bareLocks = new Map(); // bareDir -> Promise<void>

let _timeoutOverride = null;
let _onFetch = null;
let _maxBare = MAX_BARE_BYTES;
let _maxTotal = MAX_TOTAL_BYTES;

/** TEST-ONLY: override fetch timeout (ms) and the caps, and/or observe real fetch starts. */
export function __setRemoteCheckForTest({ timeoutMs = null, onFetch = null, maxBareBytes = MAX_BARE_BYTES, maxTotalBytes = MAX_TOTAL_BYTES } = {}) {
  _maxBare = maxBareBytes;
  _maxTotal = maxTotalBytes;
  _timeoutOverride = Number.isInteger(timeoutMs) && timeoutMs > 0 ? timeoutMs : null;
  _onFetch = typeof onFetch === 'function' ? onFetch : null;
}

/** TEST-ONLY: clear cache, flights, locks and test hooks. */
export function __resetRemoteInstructionsForTest() {
  _cache.clear();
  _flying.clear();
  _bareLocks.clear();
  __setRemoteCheckForTest();
}

const sha16 = (s) => createHash('sha256').update(String(s), 'utf8').digest('hex').slice(0, 16);
const wsCollapse = (t) => String(t).replace(/\s+/g, ' ').trim();

/** Git blob SHA-1 of a Buffer without invoking `git hash-object`. */
export function gitBlobSha1(buf) {
  return createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
}

/** Strip CRLF -> LF on raw bytes without mangling UTF-8. */
function stripCrLf(buf) {
  if (!buf.includes(0x0d)) return buf;
  const out = Buffer.allocUnsafe(buf.length);
  let j = 0;
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 0x0d && i + 1 < buf.length && buf[i + 1] === 0x0a) continue;
    out[j++] = buf[i];
  }
  return out.subarray(0, j);
}

/**
 * Allow only https://, ssh://, user@host:path, file://, or an absolute path.
 * Refuse ext::, leading '-', control chars, and all other schemes. Refuse
 * \\server\share and file://server too: Windows would sign in to that server.
 */
export function isAllowedRemoteUrl(raw) {
  if (typeof raw !== 'string') return false;
  const url = raw.trim();
  if (!url || url.length > 2048 || /[\x00-\x1f\x7f]/.test(url)) return false;
  if (url.startsWith('-')) return false;
  if (/^[A-Za-z0-9+.-]*::/.test(url)) return false;
  if (/^[\\/]{2}/.test(url)) return false;
  if (/^https:\/\/(?!-)[^\s]+$/i.test(url)) return true;
  if (/^ssh:\/\/(?:[^@\s/]+@)?[A-Za-z0-9\[][^\s/]*(?:\/[^\s]*)?$/i.test(url)) return true;
  if (/^file:\/\/\/(?![\\/])[^\x00-\x1f\x7f]+$/i.test(url)) return true;
  if (/^[A-Za-z0-9][A-Za-z0-9._-]*@[A-Za-z0-9][A-Za-z0-9._-]*:[^\x00-\x1f\x7f]+$/.test(url)) return true;
  if (path.isAbsolute(url)) return true;
  return false;
}

const isHttps = (url) => /^https:/i.test(url);
const isLocal = (url) => /^file:/i.test(url) || path.isAbsolute(url);

function networkEnv(url) {
  const config = [
    ['remote.curatorcheck.url', url],
    ['remote.curatorcheck.promisor', 'true'],
    ['remote.curatorcheck.partialclonefilter', 'blob:none'],
  ];
  // A local folder is served by a git that reads THAT folder's config: it may fetch nothing for us.
  if (isLocal(url)) config.push(['remote.curatorcheck.uploadpack', 'GIT_ALLOW_PROTOCOL= GIT_NO_LAZY_FETCH=1 git-upload-pack']);
  const env = {
    GIT_ALLOW_PROTOCOL: isHttps(url) ? 'https' : isLocal(url) ? 'file' : 'ssh',
    // Nothing asks: git (with GIT_TERMINAL_PROMPT=0), Git Credential Manager, gh, ssh.
    GIT_ASKPASS: '',
    SSH_ASKPASS: '',
    SSH_ASKPASS_REQUIRE: 'never',
    GCM_INTERACTIVE: 'never',
    GCM_GUI_PROMPT: '0',
    GH_PROMPT_DISABLED: '1',
    GIT_SSH_COMMAND: SSH_COMMAND,
    GIT_CONFIG_COUNT: String(config.length),
  };
  config.forEach(([k, v], i) => { env[`GIT_CONFIG_KEY_${i}`] = k; env[`GIT_CONFIG_VALUE_${i}`] = v; });
  if (typeof process.env.SSH_AUTH_SOCK === 'string' && process.env.SSH_AUTH_SOCK) {
    env.SSH_AUTH_SOCK = process.env.SSH_AUTH_SOCK;
  }
  if (process.env.GIT_CONFIG_NOSYSTEM === '1') env.GIT_CONFIG_NOSYSTEM = '1';
  return env;
}

// The credential helpers that ask nothing when told so, or never do. Any other (one that opens a browser, a script
// around a password manager) cannot be told, so it is not started without a press.
const QUIET_HELPERS = new Set(['osxkeychain', 'cache', 'store', 'manager', 'manager-core', 'wincred', 'libsecret', 'gnome-keyring']);
function isQuietHelper(value) {
  if (/[;|&$`()<>\n]/.test(value)) return false;   // a script of its own
  const v = value.replace(/^!\s*/, '');
  const m = /^(["'])(.*?)\1(.*)$/.exec(v) || /^()((?:\\ |\S)+)(.*)$/.exec(v);
  if (!m) return false;
  const name = m[2].split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, '').replace(/^git-credential-/, '');
  return QUIET_HELPERS.has(name) || (name === 'gh' && m[3].trim() === 'auth git-credential');
}

/** Would one of these credential helpers (`git config -z --get-regexp` output) run for `url` and maybe ask? Pure. */
export function helperMayAsk(configZ, url) {
  let host = '';
  try { host = new URL(url).host.toLowerCase(); } catch { return true; }
  let list = [];
  for (const rec of String(configZ || '').split('\0')) {
    if (!rec) continue;
    const nl = rec.indexOf('\n');
    const key = nl === -1 ? rec : rec.slice(0, nl);
    const value = nl === -1 ? '' : rec.slice(nl + 1).trim();
    const scope = /^credential\.(.+)\.helper$/is.exec(key);
    if (scope) {
      let at = null;
      try { at = new URL(scope[1]).host.toLowerCase(); } catch { at = null; }
      if (at && !at.includes('*') && at !== host) continue;   // another host's helper
    }
    if (value) list.push(value); else list = [];   // an empty one forgets those before it
  }
  return list.some((v) => !isQuietHelper(v));
}

const ASKING_AGENT = /1password|secretive|bitwarden|keepassxc|strongbox/i;
/** Does ssh here use an agent that is known to ask for a press each time? Read from the files, no child. */
export function sshAgentAsks(env = process.env) {
  const sock = env.SSH_AUTH_SOCK || '';
  if (ASKING_AGENT.test(sock)) return true;
  try { if (sock && ASKING_AGENT.test(readlinkSync(sock))) return true; } catch { /* no link */ }
  try {
    const f = path.join(env.HOME || env.USERPROFILE || '', '.ssh', 'config');
    if (statSync(f).size > 256 * 1024) return false;
    return readFileSync(f, 'utf8').split(/\r?\n/).some((l) => /^\s*IdentityAgent\b/i.test(l) && ASKING_AGENT.test(l));
  } catch { return false; }
}

/** May this remote be asked with no window opening, as far as anybody can tell from here? */
async function canAskQuietly(cwd, url, timeoutMs) {
  if (isLocal(url)) return true;
  if (!isHttps(url)) return !sshAgentAsks();
  const r = await runGit(cwd, ['config', '-z', '--get-regexp', '^credential\\.(.*\\.)?helper$'], { timeoutMs });
  if (r.code === 1) return true;   // none
  return r.code === 0 && !helperMayAsk(r.stdout, url);
}

/**
 * One git child. `watch`: asked while it runs; true stops it. Stopped, out of time, too much output → code -1.
 * It stands in a process group of its own: its helpers (git-remote-https, ssh) end with it, never wait on a silent
 * server for minutes, and have no terminal in which to ask.
 */
function runGit(cwd, args, { configArgs = [], extraEnv = null, timeoutMs = FETCH_TIMEOUT_MS, maxBuffer = 1024 * 1024, binary = false, site = null, watch = null } = {}) {
  const sub = args[0] || '';
  // The person's own global hooks belong to the person's repositories, not to this look.
  const inv = gitReadInvocation(args, { configArgs: ['-c', 'core.hooksPath=/dev/null', ...configArgs], extraEnv });
  const none = { code: -1, stdout: binary ? Buffer.alloc(0) : '', stderr: '' };
  return runLimited(() => new Promise((resolve) => {
    if (watch && watch()) return resolve(none);
    const group = process.platform !== 'win32';
    const child = spawn(inv.file, inv.args, { cwd, env: inv.env, windowsHide: true, detached: group, stdio: ['ignore', 'pipe', 'pipe'] });
    const got = { out: [], err: [], bytes: 0 };
    let stopped = false;
    let timers = [];
    const end = (answer) => { for (const t of timers) clearInterval(t); timers = []; resolve(answer); };
    const stop = () => {
      if (stopped) return;
      stopped = true;
      try { if (group) process.kill(-child.pid, 'SIGTERM'); else child.kill(); } catch { child.kill(); }
    };
    const take = (list) => (chunk) => { got.bytes += chunk.length; if (got.bytes > maxBuffer) stop(); else list.push(chunk); };
    child.stdout.on('data', take(got.out));
    child.stderr.on('data', take(got.err));
    child.on('error', () => end(none));
    // A helper that outlives a stopped git may hold the pipes open: they are not waited for.
    child.on('exit', () => { if (stopped) { child.stdout.destroy(); child.stderr.destroy(); end(none); } });
    child.on('close', (code) => {
      const out = Buffer.concat(got.out);
      end(stopped ? none : { code: Number.isInteger(code) ? code : 1, stdout: binary ? out : out.toString('utf8'), stderr: Buffer.concat(got.err).toString('utf8') });
    });
    timers.push(setTimeout(stop, timeoutMs));
    if (watch) timers.push(setInterval(() => { if (watch()) stop(); }, WATCH_MS));
  }), { site: site || callSite(), sub });
}

// ── The copies on disk ──────────────────────────────────────────────────────
const LOCKS = ['refs/check/head.lock', 'shallow.lock', 'packed-refs.lock', 'config.lock', 'HEAD.lock'];

const removeBare = (dir) => rm(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});

function dirBytes(dir) {
  let sum = 0;
  let ents = [];
  try { ents = readdirSync(dir, { withFileTypes: true }); } catch { return 0; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sum += dirBytes(p);
    else { try { sum += lstatSync(p).size; } catch { /* gone meanwhile */ } }
  }
  return sum;
}

/** A lock older than any fetch of ours can run was left by one that was killed (a power cut). */
function hasLeftLock(bareDir, timeoutMs) {
  return LOCKS.some((n) => { try { return Date.now() - statSync(path.join(bareDir, n)).mtimeMs > timeoutMs + 5000; } catch { return false; } });
}

/** All copies together stay under the cap, the longest unused go first; one not used for 30 days goes. */
async function capCopies() {
  const root = getRemoteCheckDir();
  let names = [];
  try { names = readdirSync(root).filter((n) => /^[0-9a-f]{16}$/.test(n)); } catch { return; }
  const copies = [];
  for (const n of names) {
    const dir = path.join(root, n);
    try { copies.push({ dir, at: statSync(dir).mtimeMs, bytes: dirBytes(dir) }); } catch { /* gone */ }
  }
  let total = copies.reduce((s, c) => s + c.bytes, 0);
  for (const c of copies.sort((a, b) => a.at - b.at)) {
    if (_bareLocks.has(c.dir) || (total <= _maxTotal && Date.now() - c.at < UNUSED_MS)) continue;
    await withBareLock(c.dir, () => removeBare(c.dir));
    total -= c.bytes;
  }
}

function withBareLock(bareDir, fn) {
  const prev = _bareLocks.get(bareDir) || Promise.resolve();
  const next = prev.then(fn, fn);
  const tail = next.then(() => {}, () => {});
  _bareLocks.set(bareDir, tail);
  tail.then(() => { if (_bareLocks.get(bareDir) === tail) _bareLocks.delete(bareDir); });
  return next;
}

const FETCH = ['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', '--no-auto-gc', '--no-recurse-submodules', '--filter=blob:none'];

/** One question to the remote; it stops when nobody waits for it, or when the copy grows over its cap. */
function askRemote(bareDir, url, args, { timeoutMs, gone, config = [] }) {
  const pack = path.join(bareDir, 'objects', 'pack');
  return runGit(bareDir, [...FETCH, ...args], {
    configArgs: [...NETWORK_CONFIG_ARGS, ...config], extraEnv: networkEnv(url), timeoutMs, watch: () => gone() || dirBytes(pack) > _maxBare,
  });
}

async function ensureAndFetch(bareDir, url, { timeoutMs, gone }) {
  if (hasLeftLock(bareDir, timeoutMs)) await removeBare(bareDir);
  if (!existsSync(path.join(bareDir, 'HEAD'))) {
    mkdirSync(bareDir, { recursive: true, mode: 0o700 });
    const steps = [
      ['init', '--bare', '--quiet', '--template='],
      ['config', 'core.repositoryformatversion', '1'],
      ['config', 'extensions.partialclone', 'curatorcheck'],
    ];
    for (const s of steps) if ((await runGit(bareDir, s, { timeoutMs })).code !== 0) { await removeBare(bareDir); return false; }
  }
  if (!(await canAskQuietly(bareDir, url, timeoutMs))) return false;
  if (gone()) return false;
  if (_onFetch) _onFetch(bareDir);
  const f = await askRemote(bareDir, url, ['--depth=100', 'curatorcheck', '+HEAD:refs/check/head'], { timeoutMs, gone });
  // A fetch that was stopped leaves half a pack or a lock, and nothing would ever clear it: the copy begins anew next time.
  if (f.code !== 0) { await removeBare(bareDir); return false; }
  try { const t = new Date(); utimesSync(bareDir, t, t); } catch { /* only the order of leaving */ }
  return true;
}

/** One file's text at the remote. The copy holds no texts: a missing one is asked for by its id. */
async function remoteBlob(bareDir, url, id, { timeoutMs, gone }) {
  const read = () => runGit(bareDir, ['cat-file', 'blob', id], { timeoutMs, maxBuffer: MAX_BLOB_BYTES, binary: true });
  const have = await read();
  if (have.code === 0) return have.stdout;
  // noop: say nothing of what is here. GitHub leaves out what our newest commit holds, and that text is in it (tried).
  const f = await askRemote(bareDir, url, ['curatorcheck', id], { timeoutMs, gone, config: ['-c', 'fetch.negotiationAlgorithm=noop'] });
  if (f.code !== 0) { await removeBare(bareDir); return null; }
  const got = await read();
  return got.code === 0 ? got.stdout : null;
}

function parseRawLogBlobs(out) {
  const ids = new Set();
  for (const part of String(out || '').split('\0')) {
    const m = /(?:^|\n):(\d{6}) (\d{6}) ([0-9a-f]{40,64}) ([0-9a-f]{40,64}) /.exec(part);
    if (!m) continue;
    if (!/^0+$/.test(m[3])) ids.add(m[3]);
    if (!/^0+$/.test(m[4])) ids.add(m[4]);
  }
  return ids;
}

function firstNonEmptyLine(buf) {
  const text = buf.toString('utf8').replace(/^\uFEFF/, '');
  return (text.split(/\r?\n/).map((s) => s.trim()).find(Boolean) || '');
}

function compareRemoteContent({ name, localBytes, remoteBytes, domain, project, domainNeeded }) {
  if (name === '.curator-project') {
    const localLine = firstNonEmptyLine(localBytes);
    const remoteLine = firstNonEmptyLine(remoteBytes);
    if (remoteLine === localLine) return 'same';
    if (!remoteLine) return 'only-here';
    return 'newer';
  }
  const localNorm = localBytes.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const remoteNorm = remoteBytes.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const opts = { domain, project, domainNeeded };
  const localK = classifySection(localNorm, opts);
  const remoteK = classifySection(remoteNorm, opts);
  if (localK.state === 'current' && remoteK.state === 'current') return 'same';
  if (
    localK.state !== 'none' && remoteK.state !== 'none'
    && Number.isInteger(localK.start) && Number.isInteger(localK.end)
    && Number.isInteger(remoteK.start) && Number.isInteger(remoteK.end)
    && wsCollapse(localNorm.slice(localK.start, localK.end)) === wsCollapse(remoteNorm.slice(remoteK.start, remoteK.end))
  ) {
    return 'same';
  }
  if (remoteK.state === 'none') return 'only-here';
  if (remoteK.state === 'known') {
    const body = remoteNorm.slice(remoteK.start, remoteK.end).replace(/^##[ \t]+Working state\s*/i, '');
    const knownOld = knownCompositions(opts).filter((c) => !c.current);
    if (knownOld.some((c) => wsCollapse(c.text) === wsCollapse(body)) || !(remoteK.additions && remoteK.additions.length)) {
      return 'only-here';
    }
  }
  return 'newer';
}

async function remoteFileDate(bareDir, repoPath, timeoutMs) {
  const r = await runGit(bareDir, ['log', '-1', '--format=%H%n%cI', 'refs/check/head', '--', ':(literal)' + repoPath], { timeoutMs });
  if (r.code !== 0) return null;
  const [hash, dateStr] = r.stdout.trim().split('\n');
  if (!hash || !dateStr) return null;
  try {
    const shallowPath = path.join(bareDir, 'shallow');
    if (existsSync(shallowPath)) {
      const boundaries = new Set(readFileSync(shallowPath, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean));
      if (boundaries.has(hash.trim())) return null;
    }
  } catch { /* unreadable shallow file: keep date */ }
  const t = Date.parse(dateStr.trim());
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function readLocalFile(folder, name) {
  try {
    const abs = path.join(folder, name);
    const st = lstatSync(abs);
    if (!st.isFile() || st.size > MAX_BLOB_BYTES) return null;
    const bytes = readFileSync(abs);
    return { name, bytes, rawSha: gitBlobSha1(bytes), lfSha: gitBlobSha1(stripCrLf(bytes)) };
  } catch { return null; }
}

async function evaluateOne({ domain, project, folder, fileInfos, localSince, timeoutMs, gone }) {
  try {
    const team = await readTeam(domain, project);
    if (team && team.on === true) return { verdict: 'as-before', since: localSince };
  } catch { /* not a team project */ }

  const originRes = await runGit(folder, ['remote', 'get-url', '--', 'origin'], { timeoutMs });
  if (originRes.code === -1) return { verdict: 'unknown', since: null };
  if (originRes.code !== 0) {
    if (originRes.code === 2 || /no such remote/i.test(originRes.stderr)) return { verdict: 'as-before', since: localSince };
    return { verdict: 'unknown', since: null };
  }
  const url = originRes.stdout.trim();
  if (!isAllowedRemoteUrl(url)) return { verdict: 'unknown', since: null };

  const prefRes = await gitRead(folder, ['rev-parse', '--show-prefix']);
  if (prefRes.code === -1) return { verdict: 'unknown', since: null };
  const prefix = prefRes.code === 0 ? prefRes.stdout.trim() : '';

  let domainNeeded = false;
  try { domainNeeded = ((await ambiguousProjectNames()).get(project) || []).length > 1; } catch { domainNeeded = false; }

  const bareDir = path.join(getRemoteCheckDir(), sha16(url));
  return withBareLock(bareDir, async () => {
    if (gone()) return { verdict: 'unknown', since: null };
    const fetched = await ensureAndFetch(bareDir, url, { timeoutMs, gone });
    if (!fetched) return { verdict: 'unknown', since: null };

    const verdicts = [];
    const newerDates = [];

    for (const f of fileInfos) {
      if (gone()) { verdicts.push('unknown'); break; }
      const repoPath = prefix + f.name;
      const ls = await runGit(bareDir, ['ls-tree', 'refs/check/head', '--', repoPath], { timeoutMs });
      if (ls.code !== 0) { verdicts.push('unknown'); continue; }
      const out = ls.stdout.trim();
      if (!out) { verdicts.push('only-here'); continue; }
      const m = /^(\d+)\s+blob\s+([0-9a-f]{40,64})\t/.exec(out);
      if (!m || m[1] === '120000') { verdicts.push('unknown'); continue; }
      const R = m[2];
      if (R === f.rawSha || R === f.lfSha) { verdicts.push('same'); continue; }

      // -m: a text that came out of a merge stands in no other commit. --no-renames: names and ids only, no text
      // (a partial clone may not hold it). A history that cannot be read whole is no answer, never "not in it".
      const hist = await gitRead(folder, ['log', '-m', '--no-renames', '--format=', '--raw', '--no-abbrev', '-z', 'HEAD', '--', ':(literal)' + f.name]);
      if (hist.code !== 0) { verdicts.push('unknown'); continue; }
      if (parseRawLogBlobs(hist.stdout).has(R)) { verdicts.push('only-here'); continue; }

      const remoteBytes = await remoteBlob(bareDir, url, R, { timeoutMs, gone });
      if (!remoteBytes) { verdicts.push('unknown'); continue; }

      const v = compareRemoteContent({ name: f.name, localBytes: f.bytes, remoteBytes, domain, project, domainNeeded });
      verdicts.push(v);
      if (v === 'newer') {
        const d = await remoteFileDate(bareDir, repoPath, timeoutMs);
        if (d) newerDates.push(d);
      }
    }

    if (gone()) return { verdict: 'unknown', since: null };
    if (dirBytes(bareDir) > _maxBare) await removeBare(bareDir);
    if (verdicts.includes('newer')) {
      const since = newerDates.length ? newerDates.sort().at(-1) : null;
      return { verdict: 'newer', since };
    }
    if (verdicts.includes('only-here')) return { verdict: 'only-here', since: localSince };
    if (verdicts.includes('unknown')) return { verdict: 'unknown', since: null };
    return { verdict: 'same', since: null };
  });
}

/**
 * Check one project's pending Curator files against its remote default branch.
 * Single-flight per check (folder + content); verdict cached for 10 min (no answer: 1 min)
 * keyed by folder + repoFingerprint + local file blob ids. `stop()` true: this caller no
 * longer waits; the check ends when none of its callers does, and is then not kept.
 */
export async function checkProjectRemote({ domain, project, folder, files, localSince = null, now = Date.now(), stop = null }) {
  if (!folder || !Array.isArray(files) || !files.length) return { verdict: 'unknown', since: null };
  const fileInfos = files.map((n) => readLocalFile(folder, n));
  if (fileInfos.some((f) => !f)) return { verdict: 'unknown', since: null };

  const folderKey = path.resolve(folder);
  const fp = repoFingerprint(folder, files);
  const cacheKey = [folderKey, domain, project, fp ?? '', ...fileInfos.map((f) => `${f.name}:${f.rawSha}:${f.lfSha}`)].join('\0');
  const hit = _cache.get(cacheKey);
  if (hit && now - hit.at < (hit.verdict === 'unknown' ? UNKNOWN_TTL_MS : CACHE_TTL_MS)) return { verdict: hit.verdict, since: hit.since };

  const mine = typeof stop === 'function' ? stop : () => false;
  const other = _flying.get(cacheKey);
  if (other && !other.dead) { other.stops.push(mine); return other.p; }

  const flight = { p: null, stops: [mine], dead: false };
  const gone = () => { if (!flight.dead && flight.stops.every((s) => s())) flight.dead = true; return flight.dead; };
  const timeoutMs = _timeoutOverride || FETCH_TIMEOUT_MS;
  flight.p = evaluateOne({ domain, project, folder, fileInfos, localSince, timeoutMs, gone })
    .catch(() => ({ verdict: 'unknown', since: null }))
    .then((res) => {
      if (flight.dead) return res;
      _cache.set(cacheKey, { at: now, verdict: res.verdict, since: res.since });
      if (_cache.size > CACHE_MAX) _cache.delete(_cache.keys().next().value);
      return res;
    })
    .finally(() => { if (_flying.get(cacheKey) === flight) _flying.delete(cacheKey); });
  _flying.set(cacheKey, flight);
  return flight.p;
}

/**
 * Check candidate projects one at a time: re-read pending files with
 * `pendingCommitOf`, derive `since` from `setupWritesIn`, and query each
 * project's remote default branch. `stop()` true ends it: nobody looks any more.
 */
export async function checkSentProjects(candidates, { now = Date.now(), stop = null } = {}) {
  const list = Array.isArray(candidates) ? candidates : [];
  if (!list.length) return [];
  let rows = [];
  try { rows = readRuns().rows; } catch { rows = []; }
  const out = [];
  for (const c of list) {
    if (stop && stop()) break;
    const domain = c && typeof c.domain === 'string' ? c.domain : '';
    const project = c && typeof c.project === 'string' ? c.project : '';
    if (!domain || !project) continue;
    const folder = getProjectRepo(domain, project);
    if (!folder) continue;
    let pending = null;
    try { pending = await pendingCommitOf(folder, { rows, now, standing: (r, f) => inspectGitFile(r, f) }); } catch { pending = null; }
    if (!pending || !Array.isArray(pending.files) || !pending.files.length) continue;
    const writes = setupWritesIn(folder, rows, now);
    const atMs = writes.filter((w) => pending.files.includes(w.name)).reduce((m, w) => Math.max(m, w.at), 0);
    const localSince = atMs > 0 ? new Date(atMs).toISOString() : null;
    const res = await checkProjectRemote({ domain, project, folder, files: pending.files, localSince, now, stop });
    out.push({ domain, project, verdict: res.verdict, since: res.since });
  }
  await capCopies();
  return out;
}
