#!/usr/bin/env node
/**
 * test-sync-token-and-errors.js — OFFLINE. Sync errors in plain words, and
 * Replace token (2026-11-19).
 *
 * THE INCIDENT. A user's Sync page showed, as the whole message:
 *   Command failed: git --git-dir="/Users/x/the-curator/.knowledge-git"
 *   --work-tree="/Users/x/the-curator/domains" pull --no-rebase -X theirs
 *   origin main fatal: could not read Password for 'https://***@github.com':
 *   Device not configured
 * GitHub had refused his expired token (401), git fell back to asking for a
 * password, and there was no terminal. friendlyError() had no branch for it
 * and returned git's text. The only way to change the token was Disconnect,
 * which deletes the sync history folder.
 *
 * WHAT IS PROVED HERE, against REAL git:
 *   §1  the reproduced texts map to the token sentence and code; an unknown
 *       failure is a plain sentence with the git text as `detail`, never the
 *       message; detail carries no credential and no home folder.
 *   §2  every git call runs with GIT_TERMINAL_PROMPT=0 — measured through the
 *       module against a fake GitHub that answers 401 (git then says
 *       "terminal prompts disabled", not "Device not configured").
 *   §3  a FAKE GITHUB over HTTPS (git http-backend behind a Basic-auth check,
 *       self-signed, GIT_SSL_NO_VERIFY in this process only): connect with a
 *       token, revoke it, a push fails with code sync-token-rejected.
 *   §4  Replace token refuses (bad shape, rejected, no access, unreachable,
 *       not a repository) and changes NOTHING: .sync-config.json, the git
 *       config and the remote address are sha256-identical after each.
 *   §5  Replace token succeeds: both places carry the new token and agree,
 *       every other byte of the config is unchanged, 0600, and a push works.
 *   §6  an ADOPTED git dir: the adopted repository's address is the one
 *       rewritten, `gitDir` is kept, the install's default dir is not created.
 *   §4b (v3.99.2 audit) a github.com repository is checked through the GitHub
 *       API (a local stub, __setGithubApiBaseForTest): the token must be able
 *       to WRITE; every answer (401, 404, 403, rate limit, 500, read-only,
 *       unreachable) refuses with its own code and changes nothing.
 *   §7  a config write that fails puts the git address back; with no origin
 *       before, the added one is removed; an undo that fails says so.
 *   §1b (v3.99.2 audit) a 401/403 counts only where git or HTTP prints a
 *       status; the detail scrub covers names with spaces and bare tokens;
 *       the generic sentence claims nothing it cannot know.
 *   §8  the routes (in-process router): {error, detail, code}, the token
 *       never in any response, the job records detail and code, remote-status
 *       carries a code and no detail; the REAL server's cross-origin guard
 *       refuses a foreign Origin on POST /api/sync/token.
 *   §9  the view: the runner keeps detail and code, a token code opens the
 *       panel beside the error, the detail line renders with its prefix,
 *       escaped, and the token input has no value attribute.
 *
 * Tokens are assembled from parts (the pre-commit secret guard).
 * Run: node scripts/test-sync-token-and-errors.js
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import https from 'https';
import http from 'http';
import net from 'net';
import { execSync, spawn } from 'child_process';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

let passed = 0, failed = 0;
const failures = [];
function ok(cond, label, extra) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; failures.push(label); console.log(`  ✗ ${label}${extra !== undefined ? `\n        ${typeof extra === 'string' ? extra : JSON.stringify(extra)}` : ''}`); }
}
function section(t) { console.log(`\n${t}`); }
setTimeout(() => { console.log('  ✗ watchdog: the suite did not finish in 110 s'); process.exit(1); }, 110_000).unref();

// ── Isolation, BEFORE any app module is imported ──────────────────────────
const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'curator-synctoken-')));
const TMP_USER = path.join(TMP, 'userdata');
const TMP_DOMAINS = path.join(TMP, 'domains');
fs.mkdirSync(TMP_USER, { recursive: true });
fs.mkdirSync(path.join(TMP_DOMAINS, 'demo', 'wiki', 'entities'), { recursive: true });
fs.writeFileSync(path.join(TMP_DOMAINS, 'demo', 'CLAUDE.md'), 'schema\n');
fs.writeFileSync(path.join(TMP_DOMAINS, 'demo', 'wiki', 'index.md'), '# Index\n');
process.env.CURATOR_TEST_USER_DATA_DIR = TMP_USER;
process.env.CURATOR_TEST_DOMAINS_DIR = TMP_DOMAINS;
process.env.CURATOR_NO_OPEN = '1';
delete process.env.DOMAINS_PATH;
// No user or system git config (a credential helper on this computer must not
// answer for the fake), and the fake's self-signed certificate is accepted —
// in THIS process and its children only.
const GITCFG = path.join(TMP, 'gitconfig');
fs.writeFileSync(GITCFG, '[user]\n\tname = t\n\temail = t@example.invalid\n[init]\n\tdefaultBranch = main\n');
process.env.GIT_CONFIG_GLOBAL = GITCFG;
process.env.GIT_CONFIG_NOSYSTEM = '1';
process.env.GIT_SSL_NO_VERIFY = '1';
delete process.env.GIT_ASKPASS;
delete process.env.SSH_ASKPASS;
delete process.env.GIT_TERMINAL_PROMPT;

const REAL_FILES = ['.curator-config.json', '.sync-config.json', '.sharedbrain-config.json'].map((f) => path.join(ROOT, f));
const fingerprintReal = () => REAL_FILES.map((f) => (fs.existsSync(f)
  ? `${path.basename(f)}:${createHash('sha256').update(fs.readFileSync(f)).digest('hex')}` : `${path.basename(f)}:absent`)).join('|');
const realBefore = fingerprintReal();

const sh = (cmd, opts = {}) => execSync(cmd, { stdio: 'pipe', ...opts }).toString();
const sha = (f) => (fs.existsSync(f) ? createHash('sha256').update(fs.readFileSync(f)).digest('hex') : 'absent');

// Synthetic tokens, assembled from parts.
const P = 'gh' + 'p_';
const OLD_TOKEN = P + 'old' + 'A'.repeat(33);
const NEW_TOKEN = P + 'new' + 'B'.repeat(33);
const BAD_TOKEN = P + 'bad' + 'C'.repeat(33);
const NOACCESS_TOKEN = P + 'nac' + 'D'.repeat(33);
const ALL_TOKENS = [OLD_TOKEN, NEW_TOKEN, BAD_TOKEN, NOACCESS_TOKEN];
const HOME = os.homedir();
const leaks = (text) => {
  const s = String(text);
  const found = ALL_TOKENS.filter((t) => s.includes(t));
  if (HOME && HOME.length > 1 && s.includes(HOME)) found.push('home folder');
  if (/\/Users\/[A-Za-z0-9._-]+/.test(s) || /\/home\/[A-Za-z0-9._-]+/.test(s)) found.push('/Users/ or /home/ path');
  return found;
};

// ── The fake GitHub: git http-backend behind a Basic-auth check, over TLS ──
// curl, given `https://<token>@host`, retries a 401 with Basic "<token>:"
// (measured: the first request carries no Authorization, the second carries
// exactly that), so the check is the token as the user name.
const CERT_DIR = path.join(TMP, 'tls');
fs.mkdirSync(CERT_DIR);
sh(`openssl req -x509 -newkey rsa:2048 -nodes -keyout "${path.join(CERT_DIR, 'k.pem')}" -out "${path.join(CERT_DIR, 'c.pem')}" -days 1 -subj "/CN=127.0.0.1"`);
const PROJECT_ROOT = path.join(TMP, 'github');
fs.mkdirSync(path.join(PROJECT_ROOT, 'owner'), { recursive: true });
sh(`git init --bare -q "${path.join(PROJECT_ROOT, 'owner', 'wiki.git')}"`);
sh(`git --git-dir="${path.join(PROJECT_ROOT, 'owner', 'wiki.git')}" config http.receivepack true`);
const fake = { accepted: new Set([OLD_TOKEN]), noAccess: new Set([NOACCESS_TOKEN]), requests: 0 };

function basicUser(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return null;
  const dec = Buffer.from(h.slice(6), 'base64').toString('utf8');
  return dec.split(':')[0];
}
const ghServer = https.createServer({
  key: fs.readFileSync(path.join(CERT_DIR, 'k.pem')),
  cert: fs.readFileSync(path.join(CERT_DIR, 'c.pem')),
}, (req, res) => {
  fake.requests++;
  const user = basicUser(req);
  if (!user || (!fake.accepted.has(user) && !fake.noAccess.has(user))) {
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="GitHub"' });
    res.end('Invalid username or token.');
    return;
  }
  if (fake.noAccess.has(user)) { res.writeHead(404); res.end('Repository not found.'); return; }
  const [pathInfo, qs = ''] = req.url.split('?');
  const child = spawn('git', ['http-backend'], {
    env: {
      ...process.env,
      GIT_PROJECT_ROOT: PROJECT_ROOT, GIT_HTTP_EXPORT_ALL: '1', PATH_INFO: pathInfo, QUERY_STRING: qs,
      REQUEST_METHOD: req.method, CONTENT_TYPE: req.headers['content-type'] || '',
      HTTP_CONTENT_ENCODING: req.headers['content-encoding'] || '', REMOTE_USER: 'owner', REMOTE_ADDR: '127.0.0.1',
    },
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  req.pipe(child.stdin);
  const chunks = [];
  child.stdout.on('data', (d) => chunks.push(d));
  child.on('close', () => {
    const buf = Buffer.concat(chunks);
    const sep = buf.indexOf('\r\n\r\n');
    const head = buf.slice(0, sep).toString('utf8').split('\r\n');
    const body = buf.slice(sep + 4);
    let status = 200;
    const headers = {};
    for (const line of head) {
      const i = line.indexOf(':');
      if (i < 0) continue;
      const k = line.slice(0, i).trim(); const v = line.slice(i + 1).trim();
      if (k.toLowerCase() === 'status') status = parseInt(v, 10) || 200; else headers[k] = v;
    }
    res.writeHead(status, headers);
    res.end(body);
  });
});
await new Promise((r) => ghServer.listen(0, '127.0.0.1', r));
const GH_PORT = ghServer.address().port;
const REPO_URL = `https://127.0.0.1:${GH_PORT}/owner/wiki`;

async function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

function extractFunction(src, name, where) {
  const m = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`).exec(src);
  if (!m) throw new Error(`extractFunction: "${name}" not found in ${where}`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let i = src.indexOf('(', start);
  let pd = 0;
  for (; i < src.length; i++) { if (src[i] === '(') pd++; else if (src[i] === ')') { pd--; if (pd === 0) { i++; break; } } }
  i = src.indexOf('{', i);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const out = src.slice(start, i);
  if (!/\n\}$/.test(out)) throw new Error(`extractFunction: "${name}" desynced in ${where}`);
  return out.replace(/^export\s+/, '');
}

const sync = await import('../src/brain/sync.js');
const { getDomainsDir } = await import('../src/brain/config.js');
const { getSyncConfigFile, getSyncGitDir } = await import('../src/brain/paths.js');
const express = (await import('express')).default;
const syncRouter = (await import('../src/routes/sync.js')).default;
const { __resetSyncJobForTest } = await import('../src/brain/sync-job.js');
const { describeSyncError, friendlyError, replaceToken } = sync;

const CONFIG = getSyncConfigFile();
const GITDIR = getSyncGitDir();
const remoteUrlOf = (gitDir) => { try { return sh(`git --git-dir="${gitDir}" config --get remote.origin.url`).trim(); } catch { return null; } };
const snapshot = (gitDir = GITDIR, cfg = CONFIG) => ({ cfg: sha(cfg), gitcfg: sha(path.join(gitDir, 'config')), url: remoteUrlOf(gitDir) });
const sameSnap = (a, b) => a.cfg === b.cfg && a.gitcfg === b.gitcfg && a.url === b.url;

let routeServer = null;
let realServer = null;
try {
// ═══════════════════════════════════════════════════════════════════════════
section('§0  Isolation');
// ═══════════════════════════════════════════════════════════════════════════
ok(getDomainsDir() === TMP_DOMAINS, 'the domains dir is the tempdir');
ok(CONFIG.startsWith(TMP_USER) && GITDIR.startsWith(TMP_USER), 'the sync config and git dir are in the tempdir');

// ═══════════════════════════════════════════════════════════════════════════
section('§1  The reproduced texts, in plain words');
// ═══════════════════════════════════════════════════════════════════════════
const INCIDENT = 'Command failed: git --git-dir="/Users/x/the-curator/.knowledge-git" --work-tree="/Users/x/the-curator/domains" ' +
  "pull --no-rebase -X theirs origin main fatal: could not read Password for 'https://***@github.com': Device not configured";
const MEASURED = {
  'incident (Device not configured)': INCIDENT,
  'password, prompts disabled': "fatal: could not read Password for 'https://***@github.com': terminal prompts disabled",
  'username, no tty': "fatal: could not read Username for 'https://github.com': Device not configured",
  'username, prompts disabled': "fatal: could not read Username for 'https://github.com': terminal prompts disabled",
  'Linux no-tty wording': "fatal: could not read Password for 'https://***@github.com': No such device or address",
  'credential helper answered': 'remote: Invalid username or token. Password authentication is not supported for Git operations.\nfatal: Authentication failed for \'https://github.com/o/r.git/\'',
};
for (const [label, text] of Object.entries(MEASURED)) {
  const d = describeSyncError(new Error(text));
  ok(d.code === 'sync-token-rejected', `${label}: code sync-token-rejected`, d);
  ok(/did not accept the GitHub token saved for Backup/.test(d.error) && /Nothing was lost/.test(d.error) && /Replace it in Setup › GitHub access/.test(d.error),
    `${label}: the sentence says what happened, that nothing was lost, and names the place that replaces it`, d.error);
  ok(friendlyError(new Error(text)) === d.error, `${label}: friendlyError() returns the same sentence`);
}
{
  const d = describeSyncError(new Error(INCIDENT));
  ok(!/git --git-dir|Command failed|--work-tree/.test(d.error), 'the incident: no git command in the message');
  ok(typeof d.detail === 'string' && d.detail.includes('could not read Password') && d.detail.includes('~/the-curator'),
    'the incident: the git text is the detail, with the home folder as ~', d.detail);
  ok(!d.detail.includes('/Users/x'), 'the incident: no /Users/<name> in the detail');
  const c = describeSyncError(new Error(INCIDENT), { context: 'connect' });
  ok(c.code === 'sync-token-rejected' && /press Connect again/.test(c.error) && !/Replace token/.test(c.error),
    'on the connect screen the same failure names Connect, which is on that screen, not Replace token', c.error);
}
{
  const d403 = describeSyncError(new Error("fatal: unable to access 'https://github.com/o/r.git/': The requested URL returned error: 403"));
  ok(d403.code === 'sync-token-no-access' && /Contents: Read and write/.test(d403.error), 'measured 403: the scope sentence, code sync-token-no-access', d403);
  const d404 = describeSyncError(new Error("fatal: repository 'https://github.com/o/r.git/' not found"));
  ok(d404.code === 'sync-repo-not-found' && /Repository not found/.test(d404.error), 'measured 404: unchanged sentence', d404);
  const off = describeSyncError(new Error("fatal: unable to access 'https://github.com/o/r.git/': Could not resolve host: github.com"));
  ok(off.code === 'sync-offline' && /Cannot reach GitHub/.test(off.error), 'offline: unchanged sentence', off);
  const conflict = describeSyncError(new Error('Automatic merge failed; fix conflicts and then commit the result. a401b 403c'));
  ok(conflict.code === 'sync-merge-conflict', 'ORDER: a conflict carrying 401/403-like text is still a conflict, not a token', conflict.code);
  ok(friendlyError(new Error('nothing to commit, working tree clean')) === null, 'nothing to commit is still not an error (friendlyError null)');
}
{
  const UNKNOWN = `Command failed: git --git-dir="${HOME}/the-curator/.knowledge-git" --work-tree="${HOME}/the-curator/domains" ` +
    `push origin main\nerror: something odd happened at https://${OLD_TOKEN}@github.com/o/r.git and /Users/someone/x`;
  const d = describeSyncError(new Error(UNKNOWN));
  ok(d.code === 'sync-failed', 'an unrecognised failure: code sync-failed', d.code);
  // v3.99.2 audit: the generic sentence no longer says "Nothing was lost": it
  // is the answer after a pull had already applied changes, too.
  ok(/^Backup couldn’t finish\./.test(d.error) && /technical detail below/.test(d.error) && !/Nothing was lost|nothing was/i.test(d.error),
    'an unrecognised failure: a plain sentence and what to do, with no claim about what was lost', d.error);
  ok(!/git --git-dir|Command failed|--work-tree/.test(d.error) && leaks(d.error).length === 0,
    'the fallback message carries no git command, token or home folder', d.error);
  ok(d.detail && d.detail.includes('something odd happened'), 'the raw text survives as detail, for support');
  ok(leaks(d.detail).length === 0, 'the detail carries no token and no home folder', { leaks: leaks(d.detail), detail: d.detail });
  ok(friendlyError(new Error(UNKNOWN)) === d.error, 'friendlyError(): the same plain sentence, never git text');
  ok(sync.remoteErrorMessage(new Error(UNKNOWN)) === 'Could not reach GitHub to check for incoming changes.',
    'the background check keeps its own sentence for an unrecognised failure');
  ok(sync.remoteErrorCode(new Error(INCIDENT)) === 'sync-token-rejected', 'the background check reports the token code');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1c  Git missing: the words of the platform (2026-11-20, the Windows app)');
// ═══════════════════════════════════════════════════════════════════════════
{
  // The macOS sentence, TRANSCRIBED from v3.99.3 (never read out of sync.js).
  const MAC = 'Git is not available to The Curator, so Backup cannot run. ' +
    'On macOS, open Terminal and run `xcode-select --install`, then try again. ' +
    'If git is installed somewhere unusual, launching The Curator from a terminal ' +
    '(`npm start`) will pick up your shell PATH.';
  // What each platform prints when git cannot be started.
  const MISSING = {
    'posix shell': '/bin/sh: git: command not found',
    'dash': '/bin/sh: 1: git: not found',
    'spawn (no shell)': 'spawn git ENOENT',
    'cmd.exe': "Command failed: git --git-dir=\"C:\\Users\\x\\AppData\\Local\\TheCurator\\App\\.knowledge-git\" status\n'git' is not recognized as an internal or external command,\noperable program or batch file.",
  };
  const run = (ctx, text) => { sync.__setGitMissingContextForTest(ctx); try { return describeSyncError(new Error(text)); } finally { sync.__setGitMissingContextForTest(null); } };
  for (const [label, text] of Object.entries(MISSING)) {
    const live = describeSyncError(new Error(text));
    ok(live.code === 'sync-git-missing' && live.error === MAC, `${label}: on this ${process.platform} computer, the macOS sentence byte for byte`, live);
    for (const isBundle of [false, true]) {
      const d = run({ platform: 'darwin', isBundle }, text);
      ok(d.error === MAC, `${label}: darwin (${isBundle ? 'app' : 'repo'}) keeps the macOS sentence`, d.error);
      const l = run({ platform: 'linux', isBundle }, text);
      ok(l.error === MAC, `${label}: linux (${isBundle ? 'bundle' : 'repo'}) is unchanged`, l.error);
      const w = run({ platform: 'win32', isBundle }, text);
      ok(w.code === 'sync-git-missing', `${label}: win32 ${isBundle ? 'app' : 'browser/repo'} still code sync-git-missing`, w.code);
      ok(!/xcode-select|macOS|Terminal|npm start/.test(w.error), `${label}: win32 ${isBundle ? 'app' : 'browser/repo'} never says xcode-select, macOS, Terminal or npm start`, w.error);
      ok(friendlyError(new Error(text)) === MAC, `${label}: friendlyError() with no seam is the live (this computer) sentence`);
    }
    const app = run({ platform: 'win32', isBundle: true }, text);
    ok(/copy of git that comes with The Curator is missing or damaged/.test(app.error) &&
       app.error.includes('https://github.com/talirezun/the-curator/releases') && /keeps your knowledge folder and settings/.test(app.error) &&
       !/Git for Windows/.test(app.error),
      `${label}: the Windows APP says its own git is missing or damaged, names the installer download, and does not send the user to Git for Windows`, app.error);
    const web = run({ platform: 'win32', isBundle: false }, text);
    ok(/Install Git for Windows from https:\/\/git-scm\.com\/downloads\/win/.test(web.error) && /restart The Curator/.test(web.error),
      `${label}: a Windows browser install or checkout is sent to Git for Windows' real download page`, web.error);
  }
  ok(sync.gitMissingMessage({ platform: 'darwin' }) === MAC && sync.gitMissingMessage() === MAC || process.platform === 'win32',
    'gitMissingMessage(): darwin and the default are the macOS sentence');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1b  A status number counts only where git prints one; the detail scrub');
// ═══════════════════════════════════════════════════════════════════════════
{
  const FP = {
    'sideband object count 401': 'Command failed: git --git-dir="/x/.knowledge-git" --work-tree="/x/domains" pull --no-rebase -X theirs origin main\n' +
      'remote: Enumerating objects: 401, done.\nremote: Total 401 (delta 12), reused 0\nfatal: refusing to merge unrelated histories',
    'resolving deltas 403/403': 'Command failed: git push origin main\nremote: Resolving deltas: 100% (403/403), done.\n' +
      'error: RPC failed; HTTP 500 curl 22 The requested URL returned error: 500',
    'a repository named notes-401': "Command failed: git push origin main\nerror: failed to push some refs to 'https://***@github.com/u/notes-401.git'",
    'a folder named "Course 401"': 'Command failed: git --git-dir="/Users/x/Course 401/.knowledge-git" --work-tree="/Users/x/Course 401/domains" ' +
      'pull --no-rebase -X theirs origin main\nerror: unable to write file x: No space left',
    'a folder named "HTTP-403 notes"': 'Command failed: git --git-dir="/srv/HTTP-403 notes/.knowledge-git" status\nfatal: bad object HEAD',
  };
  for (const [label, text] of Object.entries(FP)) {
    const d = describeSyncError(new Error(text));
    ok(d.code !== 'sync-token-rejected' && d.code !== 'sync-token-no-access', `${label}: not a token failure`, d.code);
  }
  const TP = {
    'curl 401': ["fatal: unable to access 'https://github.com/o/r.git/': The requested URL returned error: 401", 'sync-token-rejected'],
    'HTTP 401': ['error: RPC failed; HTTP 401 curl 22', 'sync-token-rejected'],
    'HTTP/2 401': ['< HTTP/2 401', 'sync-token-rejected'],
    '401 Unauthorized': ['fatal: remote said 401 Unauthorized', 'sync-token-rejected'],
    'curl 403': ["fatal: unable to access 'https://github.com/o/r.git/': The requested URL returned error: 403", 'sync-token-no-access'],
    '403 Forbidden': ['error: 403 Forbidden while accessing https://github.com/o/r.git', 'sync-token-no-access'],
    'push denied': ['remote: Permission to u/r.git denied to alice.', 'sync-token-no-access'],
  };
  for (const [label, [text, code]] of Object.entries(TP)) {
    ok(describeSyncError(new Error(text)).code === code, `CONTROL ${label}: still ${code}`, describeSyncError(new Error(text)).code);
  }

  const hex40 = '0123456789abcdef'.repeat(2) + '01234567';
  const ghp = P + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
  const SCRUB = {
    'no scheme': [`fatal: could not read Password for '${hex40}@github.com': terminal prompts disabled`, [hex40]],
    'bare ghp_': [`remote: token ${ghp} is bad`, [ghp]],
    'Bearer': ['Authorization: Bearer abcdefghijklmnopqrstuvwxyz0123456789ABCD', ['abcdefghijklmnopqrstuvwxyz0123456789ABCD']],
    'Basic': ['> Authorization: Basic eC1hY2Nlc3MtdG9rZW46Z2hwX0ExYjJDM2Q0RTVmNkc3aDhJOWow', ['eC1hY2Nlc3MtdG9rZW46Z2hwX0ExYjJDM2Q0RTVmNkc3aDhJOWow']],
    '%40': [`https://${hex40}%40github.com/u/r`, [hex40]],
    'ssh://': [`ssh://${hex40}@github.com/u/r`, [hex40]],
    'mac name with a space': ['git --git-dir="/Users/alice smith/Library/My Brain/.knowledge-git" pull', ['alice', 'smith']],
    'linux name with a space': ["fatal: cannot open '/home/bob jones/brain/.git/FETCH_HEAD'", ['bob', 'jones']],
    'windows name with a space': ["fatal: cannot open 'C:\\Users\\Alice Smith\\brain\\x'", ['Alice', 'Smith']],
    'windows forward slashes': ["fatal: cannot open 'C:/Users/Alice Smith/brain/x'", ['Alice', 'Smith']],
    'another disk': ["fatal: '/Volumes/Alice Backup/brain/x' gone", ['Alice', 'Backup']],
  };
  for (const [label, [text, secrets]] of Object.entries(SCRUB)) {
    const out = sync.sanitizeErrorDetail(text);
    const left = secrets.filter((x) => out.includes(x));
    ok(left.length === 0 && out.length > 0, `detail scrub, ${label}: nothing personal or secret is left`, { out, left });
  }
  ok(sync.sanitizeErrorDetail('git --git-dir="/Users/x/the-curator/.knowledge-git"').includes('~/the-curator/.knowledge-git'),
    'CONTROL: the part of a path below the home folder stays readable for support');
  const long = 'x'.repeat(1990) + ` https://${hex40}@github.com/u/r and /Users/alice smith/brain/y`;
  const capped = sync.sanitizeErrorDetail(long);
  ok(!capped.includes(hex40.slice(0, 12)) && !capped.includes('alice') && capped.length <= 2001, 'the 2,000 cap comes AFTER the scrub: no half-token at the cut', capped.slice(1980));

  // One failure, one answer: an fs failure sync.js does not know is named by
  // the app-wide translator, and the generic git-other is not taken.
  const fsErr = Object.assign(new Error("EACCES: permission denied, open '/Users/x/brain/domains/.gitignore.tmp'"),
    { code: 'EACCES', syscall: 'open', path: '/Users/x/brain/domains/.gitignore.tmp' });
  const fd = describeSyncError(fsErr);
  ok(fd.code === 'files-not-allowed' && !/Command failed|EACCES/.test(fd.error), 'an fs refusal: files-not-allowed, in words', fd);
  ok(describeSyncError(new Error('Command failed: git frobnicate')).code === 'sync-failed', 'an unknown git failure stays sync-failed (git-other is not taken)');
  ok(sync.remoteErrorCode(fsErr) === null, 'the background poll does not take the upgrade (its own fixed sentence)');

  // Off the Sync page the token sentence names where Replace token is.
  const el = describeSyncError(new Error(INCIDENT), { context: 'elsewhere' });
  ok(el.code === 'sync-token-rejected' && /replace it in Setup › GitHub access/i.test(el.error) && !/on this page/.test(el.error),
    'context elsewhere: the same place, never "on this page"', el.error);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2  GIT_TERMINAL_PROMPT=0 on every git call');
// ═══════════════════════════════════════════════════════════════════════════
ok(sync.__subprocessEnvForTest().GIT_TERMINAL_PROMPT === '0', 'the env sync.js runs git with sets GIT_TERMINAL_PROMPT=0');

// ═══════════════════════════════════════════════════════════════════════════
section('§3  Connect through the fake GitHub, then the token is revoked');
// ═══════════════════════════════════════════════════════════════════════════
const r0 = await sync.setup(REPO_URL, OLD_TOKEN, 'push');
ok(r0 && sync.isConfigured(), 'CONTROL: connect with a token the fake accepts works over HTTPS', r0);
ok(remoteUrlOf(GITDIR).includes(OLD_TOKEN), 'CONTROL: the token lives in the origin address of the git dir');
ok(JSON.parse(fs.readFileSync(CONFIG, 'utf8')).token === OLD_TOKEN, 'CONTROL: …and in .sync-config.json');
fs.writeFileSync(path.join(TMP_DOMAINS, 'demo', 'wiki', 'entities', 'a.md'), '# A\n');
const p1 = await sync.push();
ok(p1 && p1.pushed !== false, 'CONTROL: a push with the accepted token reaches the fake', p1);

fake.accepted.delete(OLD_TOKEN); // GitHub revokes it
fs.writeFileSync(path.join(TMP_DOMAINS, 'demo', 'wiki', 'entities', 'b.md'), '# B\n');
let pushErr = null;
try { await sync.push(); } catch (e) { pushErr = e; }
ok(pushErr !== null, 'a push with a revoked token fails');
const pd = describeSyncError(pushErr);
ok(pd.code === 'sync-token-rejected', 'REAL git, real chain: the failure is code sync-token-rejected', pd);
ok(/terminal prompts disabled/.test(pushErr.message),
  'git said "terminal prompts disabled": it was never allowed to ask for a password', pushErr.message.slice(-160));
ok(leaks(pushErr.message).length === 0 && leaks(JSON.stringify(pd)).length === 0, 'neither the error nor its description carries a token or home folder', leaks(JSON.stringify(pd)));

// ═══════════════════════════════════════════════════════════════════════════
section('§4  Replace token refuses, and nothing changes');
// ═══════════════════════════════════════════════════════════════════════════
async function refusedCase(label, tok, wantCode, gitDir = GITDIR, cfg = CONFIG) {
  const before = snapshot(gitDir, cfg);
  let err = null;
  try { await replaceToken(tok); } catch (e) { err = e; }
  const ref = sync.syncRefusalOf(err);
  ok(ref && ref.code === wantCode, `${label}: refused with ${wantCode}`, ref || (err && err.message));
  ok(sameSnap(before, snapshot(gitDir, cfg)), `${label}: .sync-config.json, the git config and the address are sha256-identical`, { before, after: snapshot(gitDir, cfg) });
  const said = JSON.stringify(ref || {}) + (err ? err.message : '');
  ok(leaks(said).length === 0, `${label}: no token or home folder in what is said`, leaks(said));
  ok(ref && /nothing was changed|Nothing was changed|still has the token/i.test(ref.message), `${label}: the sentence says nothing was changed`, ref && ref.message);
  return ref;
}
await refusedCase('bad shape', 'not a token at all', 'sync-token-invalid');
await refusedCase('shell metacharacters', P + 'x"; rm -rf ~; echo "' + 'A'.repeat(20), 'sync-token-invalid');
await refusedCase('a token GitHub refuses', BAD_TOKEN, 'sync-new-token-rejected');
await refusedCase('a token without access to this repository', NOACCESS_TOKEN, 'sync-new-token-no-access');
{
  // Unreachable and not-a-repository: rigs of their own, configured by hand.
  for (const [label, repoUrl, code] of [
    ['GitHub unreachable', `https://127.0.0.1:${await freePort()}/owner/wiki`, 'sync-token-check-offline'],
    ['not a repository', `file://${path.join(TMP, 'nothing-here.git')}`, 'sync-token-check-failed'],
  ]) {
    const rig = path.join(TMP, 'rig-' + label.replace(/\W+/g, '-'));
    const gd = path.join(rig, 'git'); const cf = path.join(rig, 'sync.json');
    fs.mkdirSync(rig, { recursive: true });
    sh(`git init -q --bare "${gd}"`);
    sh(`git --git-dir="${gd}" remote add origin "${repoUrl.startsWith('file:') ? repoUrl : repoUrl.replace('https://', `https://${OLD_TOKEN}@`)}.git"`);
    fs.writeFileSync(cf, JSON.stringify({ repoUrl, token: OLD_TOKEN }, null, 2), { mode: 0o600 });
    sync.__setSyncTestOverrides({ gitDir: gd, configFile: cf });
    try {
      const ref = await refusedCase(label, NEW_TOKEN, code, gd, cf);
      if (code === 'sync-token-check-failed') ok(ref && typeof ref.detail === 'string' && ref.detail.length > 0, `${label}: the git text is kept as detail`, ref);
    } finally { sync.__setSyncTestOverrides({}); }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4b  A github.com repository: the GitHub API decides, and the token must WRITE');
// ═══════════════════════════════════════════════════════════════════════════
{
  // The audit's repro, measured: `git ls-remote https://<made-up>@github.com/
  // octocat/Hello-World.git` exits 0, because GitHub never checks a credential
  // for a public repository. A stub of api.github.com answers here instead.
  const api = { answers: new Map(), seen: [], door: [], doorAnswers: new Map() };
  const apiServer = http.createServer((req, res) => {
    const auth = req.headers.authorization || '';
    // L2: git's push door (github-write-check.js), on the same stand-in, the token as the password.
    if (/^\/[^/]+\/[^/]+\.git\/info\/refs\?service=git-receive-pack$/.test(req.url)) {
      const pass = auth.startsWith('Basic ') ? Buffer.from(auth.slice(6), 'base64').toString('utf8').split(':').slice(1).join(':') : '';
      api.door.push({ url: req.url, pass });
      const d = api.doorAnswers.get(pass) || 200;
      res.writeHead(d, { 'Content-Type': d === 200 ? 'application/x-git-receive-pack-advertisement' : 'text/plain' });
      res.end(d === 200 ? '0000' : d === 403 ? 'Write access to repository not granted.' : 'no');
      return;
    }
    api.seen.push({ url: req.url, auth, accept: req.headers.accept || '' });
    const tok = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    let a = api.answers.get(tok) || { status: 401, body: { message: 'Bad credentials' } };
    // A renamed repository: the first answer is a redirect, the address it
    // points to (on this same stub) answers `after`.
    if (a.after && req.url !== '/repos/owner/wiki') a = a.after;
    const headers = { 'Content-Type': 'application/json', ...(a.headers || {}) };
    if (a.location) headers.Location = typeof a.location === 'function' ? a.location(req) : a.location;
    res.writeHead(a.status, headers);
    res.end(JSON.stringify(a.body || {}));
  });
  await new Promise((r) => apiServer.listen(0, '127.0.0.1', r));
  const apiBase = `http://127.0.0.1:${apiServer.address().port}`;
  sync.__setGithubApiBaseForTest(apiBase);
  // Another host, to prove the token never leaves GitHub's API on a redirect.
  const away = { seen: [] };
  const awayServer = http.createServer((req, res) => {
    away.seen.push({ url: req.url, auth: req.headers.authorization || '' });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ permissions: { push: true } }));
  });
  await new Promise((r) => awayServer.listen(0, '127.0.0.1', r));
  const awayBase = `http://localhost:${awayServer.address().port}`;
  const T = (tag) => P + tag + 'E'.repeat(36 - tag.length);
  const WRITER = T('writer'), READER = T('reader'), NOPERM = T('noperm'), HIDDEN = T('hidden'), SSO = T('sso'),
    LIMITED = T('limited'), TOOMANY = T('toomany'), BROKEN = T('broken'), MADEUP = T('madeup'),
    APPROVAL = T('approval'), RENAMED = T('renamed'), RELATIVE = T('relative'), RENAMEDRO = T('renamedro'),
    AWAY = T('away'), LOOP = T('loop'), NOWHERE = T('nowhere');
  api.answers.set(WRITER, { status: 200, body: { full_name: 'owner/wiki', permissions: { admin: false, push: true, pull: true } } });
  // L2 (owner, 2026-12-18): a fine-grained token with Contents: Read-only reads the PERSON's push: true.
  const READONLYFG = T('readonlyfg'), DOORGONE = T('doorgone'), DOORODD = T('doorodd');
  for (const t of [READONLYFG, DOORGONE, DOORODD]) api.answers.set(t, { status: 200, body: { full_name: 'owner/wiki', permissions: { admin: false, push: true, pull: true } } });
  api.doorAnswers.set(READONLYFG, 403); api.doorAnswers.set(DOORGONE, 502); api.doorAnswers.set(DOORODD, 401);
  api.answers.set(READER, { status: 200, body: { full_name: 'owner/wiki', permissions: { admin: false, push: false, pull: true } } });
  api.answers.set(NOPERM, { status: 200, body: { full_name: 'owner/wiki' } });
  api.answers.set(HIDDEN, { status: 404, body: { message: 'Not Found' } });
  api.answers.set(SSO, { status: 403, body: { message: 'Resource protected by organization SAML enforcement.' } });
  api.answers.set(LIMITED, { status: 403, headers: { 'x-ratelimit-remaining': '0' }, body: { message: 'API rate limit exceeded' } });
  api.answers.set(TOOMANY, { status: 429, body: { message: 'Too many requests' } });
  api.answers.set(BROKEN, { status: 502, body: { message: 'Server Error' } });
  api.answers.set(APPROVAL, { status: 403, body: { message: 'The \'owner\' organization forbids access via a fine-grained personal access tokens if the token\'s lifetime is greater than 366 days.' } });
  // GitHub's real answer for a renamed repository (measured on api.github.com,
  // 2026-11-19): 301, Location https://api.github.com/repositories/<id>.
  const moved = { status: 301, body: { message: 'Moved Permanently', url: 'x' } };
  api.answers.set(RENAMED, { ...moved, location: `${apiBase}/repositories/42`,
    after: { status: 200, body: { full_name: 'owner/wiki-renamed', permissions: { push: true } } } });
  api.answers.set(RELATIVE, { ...moved, location: '/repositories/43',
    after: { status: 200, body: { permissions: { push: true } } } });
  api.answers.set(RENAMEDRO, { ...moved, location: `${apiBase}/repositories/44`,
    after: { status: 200, body: { permissions: { push: false, pull: true } } } });
  api.answers.set(AWAY, { ...moved, location: `${awayBase}/repos/owner/wiki` });
  api.answers.set(LOOP, { status: 302, body: {}, location: (req) => `${apiBase}/repositories/${req.url.length}` ,
    after: { status: 307, body: {}, location: (req) => `${apiBase}${req.url}x` } });
  api.answers.set(NOWHERE, { status: 301, body: {} });
  const API_TOKENS = [WRITER, READER, NOPERM, HIDDEN, SSO, LIMITED, TOOMANY, BROKEN, MADEUP,
    APPROVAL, RENAMED, RELATIVE, RENAMEDRO, AWAY, LOOP, NOWHERE, READONLYFG, DOORGONE, DOORODD];
  const apiLeaks = (t) => API_TOKENS.filter((x) => String(t).includes(x)).concat(leaks(t));

  const rig = path.join(TMP, 'rig-github-com');
  const gd = path.join(rig, 'git'); const cf = path.join(rig, 'sync.json');
  fs.mkdirSync(rig, { recursive: true });
  sh(`git init -q --bare "${gd}"`);
  sh(`git --git-dir="${gd}" remote add origin "https://${OLD_TOKEN}@github.com/owner/wiki.git"`);
  fs.writeFileSync(cf, JSON.stringify({ repoUrl: 'https://github.com/owner/wiki', token: OLD_TOKEN }, null, 2), { mode: 0o600 });
  sync.__setSyncTestOverrides({ gitDir: gd, configFile: cf });
  try {
    for (const [label, tok, code] of [
      ['a made-up token (the public-repository repro)', MADEUP, 'sync-new-token-rejected'],
      ['a token that can only READ', READER, 'sync-new-token-read-only'],
      ['an answer with no permissions at all', NOPERM, 'sync-new-token-read-only'],
      ['a private repository the token cannot see (404)', HIDDEN, 'sync-new-token-no-access'],
      ['SAML single sign-on not authorised (403)', SSO, 'sync-new-token-org-blocked'],
      ['an organisation policy on fine-grained tokens (403)', APPROVAL, 'sync-new-token-org-blocked'],
      ['a rate limit (403, remaining 0)', LIMITED, 'sync-token-check-rate-limited'],
      ['a rate limit (429)', TOOMANY, 'sync-token-check-rate-limited'],
      ['GitHub failing (502)', BROKEN, 'sync-token-check-failed'],
      ['L2: push true, but git\'s push door refuses the token (403)', READONLYFG, 'sync-new-token-read-only'],
      ['L2: push true, git\'s push door fails (502): could not check', DOORGONE, 'sync-token-check-failed'],
      ['L2: push true, git\'s push door answers 401: could not check', DOORODD, 'sync-token-check-failed'],
    ]) {
      const before = snapshot(gd, cf);
      const n = api.seen.length;
      let err = null;
      try { await replaceToken(tok); } catch (e) { err = e; }
      const ref = sync.syncRefusalOf(err);
      ok(ref && ref.code === code, `${label}: ${code}`, ref || (err && err.message));
      ok(sameSnap(before, snapshot(gd, cf)), `${label}: both places sha256-identical`);
      ok(api.seen.length === n + 1 && api.seen[n].url === '/repos/owner/wiki' && api.seen[n].auth === `Bearer ${tok}`,
        `${label}: asked the API once, for /repos/owner/wiki, with the token as a Bearer header`, api.seen.slice(n));
      const said = JSON.stringify(ref || {}) + (err ? err.message : '');
      ok(apiLeaks(said).length === 0, `${label}: no token in what is said`, apiLeaks(said));
      ok(ref && /Nothing was changed|nothing was changed|still has the token/.test(ref.message), `${label}: says nothing was changed`, ref && ref.message);
      ok(ref && typeof ref.detail === 'string' && (/HTTP \d{3}/.test(ref.detail) || /push check/.test(ref.detail)), `${label}: the API status (or the push check) is the detail, for support`, ref && ref.detail);
    }
    {
      // L2: the door is asked only after push: true, once, with the token as the password; a writer passes it.
      const d = api.door.length;
      await replaceToken(READONLYFG).catch(() => {});
      ok(api.door.length === d + 1 && api.door[d].pass === READONLYFG && api.door[d].url === '/owner/wiki.git/info/refs?service=git-receive-pack',
        'L2: git\'s push door asked once, for owner/wiki, the token as the password', api.door.slice(d).map((x) => x.url));
      const e = api.door.length;
      await replaceToken(READER).catch(() => {});
      ok(api.door.length === e, 'L2: push false is "cannot write" already: the door is not asked');
    }
    {
      const sso = sync.syncRefusalOf(await replaceToken(SSO).catch((e) => e));
      ok(/single sign-on/.test(sso.message) && /Configure SSO/.test(sso.message) && !/repo scope/.test(sso.message),
        'SSO 403: says to authorise the token for single sign-on, and no scope advice', sso.message);
    }
    // Redirects (v3.99.2 second audit): a renamed or transferred repository
    // answers 301 on the same API. Followed by hand, on GitHub's API only.
    for (const [label, tok, code, hops] of [
      ['a renamed repository (301, absolute address on the API)', RENAMED, null, 2],
      ['a renamed repository (301, relative address)', RELATIVE, null, 2],
      ['a renamed repository the token can only read', RENAMEDRO, 'sync-new-token-read-only', 2],
      ['a redirect to another host', AWAY, 'sync-token-check-redirected', 1],
      ['redirect after redirect', LOOP, 'sync-token-check-redirected', 4],
      ['a redirect with no address', NOWHERE, 'sync-token-check-redirected', 1],
    ]) {
      fs.writeFileSync(cf, JSON.stringify({ repoUrl: 'https://github.com/owner/wiki', token: OLD_TOKEN }, null, 2), { mode: 0o600 });
      sh(`git --git-dir="${gd}" remote set-url origin "https://${OLD_TOKEN}@github.com/owner/wiki.git"`);
      const before = snapshot(gd, cf);
      const n = api.seen.length; const m = away.seen.length;
      let out = null; let err = null;
      try { out = await replaceToken(tok); } catch (e) { err = e; }
      const ref = sync.syncRefusalOf(err);
      if (code === null) {
        ok(out && out.replaced === true, `${label}: followed, and the token is saved`, ref || (err && err.message));
        ok(remoteUrlOf(gd) === `https://${tok}@github.com/owner/wiki.git`, `${label}: the origin carries the new token`);
      } else {
        ok(ref && ref.code === code, `${label}: ${code}`, ref || (err && err.message));
        ok(sameSnap(before, snapshot(gd, cf)), `${label}: both places sha256-identical`);
        ok(ref && /Nothing was changed/.test(ref.message) && !/internet/.test(ref.message), `${label}: says nothing was changed, never "internet"`, ref && ref.message);
        ok(apiLeaks(JSON.stringify(ref || {})).length === 0, `${label}: no token in what is said`);
      }
      ok(api.seen.length === n + hops && api.seen.slice(n).every((x) => x.auth === `Bearer ${tok}`),
        `${label}: ${hops} request(s) to GitHub's API, each with the token`, api.seen.slice(n));
      ok(away.seen.length === m, `${label}: nothing was ever sent to another host`, away.seen.slice(m));
    }
    {
      const awayRef = sync.syncRefusalOf(await replaceToken(AWAY).catch((e) => e));
      ok(/another host \(localhost:\d+\)/.test(awayRef.detail) && !/repos\/owner/.test(awayRef.detail), 'redirect elsewhere: the detail names the host only', awayRef.detail);
    }
    fs.writeFileSync(cf, JSON.stringify({ repoUrl: 'https://github.com/owner/wiki', token: OLD_TOKEN }, null, 2), { mode: 0o600 });
    sh(`git --git-dir="${gd}" remote set-url origin "https://${OLD_TOKEN}@github.com/owner/wiki.git"`);
    // A fetch that fails for a reason other than the network (here: the API's
    // certificate is not trusted) is a failed CHECK, not "check your internet".
    {
      sync.__setGithubApiBaseForTest(`https://127.0.0.1:${GH_PORT}`);
      const before = snapshot(gd, cf);
      const ref = sync.syncRefusalOf(await replaceToken(WRITER).catch((e) => e));
      ok(ref && ref.code === 'sync-token-check-failed' && !/internet/.test(ref.message), 'an untrusted certificate: sync-token-check-failed, not "internet"', ref);
      ok(ref && /GitHub API request failed/.test(ref.detail || ''), 'untrusted certificate: the fetch error is the detail', ref && ref.detail);
      ok(sameSnap(before, snapshot(gd, cf)), 'untrusted certificate: both places sha256-identical');
      sync.__setGithubApiBaseForTest(apiBase);
    }
    {
      const ro = sync.syncRefusalOf(await replaceToken(READER).catch((e) => e));
      ok(/can only read this repository/.test(ro.message) && /Contents: Read and write/.test(ro.message), 'read-only: its own sentence names the permission to give', ro.message);
    }
    // Unreachable: the API port closed.
    {
      const deadPort = await freePort();
      sync.__setGithubApiBaseForTest(`http://127.0.0.1:${deadPort}`);
      const before = snapshot(gd, cf);
      let err = null;
      try { await replaceToken(WRITER); } catch (e) { err = e; }
      const ref = sync.syncRefusalOf(err);
      ok(ref && ref.code === 'sync-token-check-offline', 'GitHub API unreachable: sync-token-check-offline', ref || (err && err.message));
      ok(sameSnap(before, snapshot(gd, cf)), 'unreachable: both places sha256-identical');
      ok(apiLeaks(JSON.stringify(ref || {})).length === 0, 'unreachable: no token in what is said');
      sync.__setGithubApiBaseForTest(apiBase);
    }
    // Other spellings of a github.com address take the same path.
    for (const repoUrl of ['git@github.com:owner/wiki.git', 'github.com/owner/wiki', 'https://www.github.com/owner/wiki.git']) {
      fs.writeFileSync(cf, JSON.stringify({ repoUrl, token: OLD_TOKEN }, null, 2), { mode: 0o600 });
      const n = api.seen.length;
      const ref = sync.syncRefusalOf(await replaceToken(MADEUP).catch((e) => e));
      ok(ref && ref.code === 'sync-new-token-rejected' && api.seen.length === n + 1 && api.seen[n].url === '/repos/owner/wiki',
        `"${repoUrl}": checked through the API`, { ref, seen: api.seen.slice(n) });
    }
    fs.writeFileSync(cf, JSON.stringify({ repoUrl: 'https://github.com/owner/wiki', token: OLD_TOKEN }, null, 2), { mode: 0o600 });
    // The writer succeeds: both places, agreeing.
    const beforeText = fs.readFileSync(cf, 'utf8');
    const res = await replaceToken(WRITER);
    ok(res && res.replaced === true, 'a token that can write: replaced', res);
    ok(fs.readFileSync(cf, 'utf8') === beforeText.split(OLD_TOKEN).join(WRITER), 'github.com: only the token changed in the config');
    ok(remoteUrlOf(gd) === `https://${WRITER}@github.com/owner/wiki.git`, 'github.com: the origin address carries the new token, the two places agree', remoteUrlOf(gd));
    ok(api.seen.every((x) => /application\/vnd\.github\+json/.test(x.accept) && !x.url.includes(P)), 'every API request asks for GitHub JSON and has no token in its URL');
  } finally {
    sync.__setSyncTestOverrides({});
    sync.__setGithubApiBaseForTest(null);
    await new Promise((r) => apiServer.close(r));
    await new Promise((r) => awayServer.close(r));
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5  Replace token succeeds: both places, agreeing, and a push works');
// ═══════════════════════════════════════════════════════════════════════════
{
  fake.accepted.add(NEW_TOKEN);
  const beforeText = fs.readFileSync(CONFIG, 'utf8');
  const res = await replaceToken('  ' + NEW_TOKEN + '\n');
  ok(res && res.replaced === true, 'replaced', res);
  ok(leaks(JSON.stringify(res)).length === 0, 'the result carries no token', res);
  const after = fs.readFileSync(CONFIG, 'utf8');
  ok(after === beforeText.split(OLD_TOKEN).join(NEW_TOKEN), '.sync-config.json: every other byte unchanged, only the token');
  ok((fs.statSync(CONFIG).mode & 0o777) === 0o600, '.sync-config.json stays 0600', (fs.statSync(CONFIG).mode & 0o777).toString(8));
  const url = remoteUrlOf(GITDIR);
  ok(url.includes(NEW_TOKEN) && !url.includes(OLD_TOKEN), 'the origin address carries the new token');
  ok(url === `https://${JSON.parse(after).token}@127.0.0.1:${GH_PORT}/owner/wiki.git`, 'the two places agree');
  ok((fs.statSync(path.join(GITDIR, 'config')).mode & 0o777) === 0o600, 'the git config holding the address is 0600');
  const p2 = await sync.push();
  ok(p2 && p2.pushed === true, 'the push that failed with the revoked token now goes through', p2);
  const st = await sync.getStatus();
  ok(st.configured && leaks(JSON.stringify(st)).length === 0, 'status carries no token');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5b  The Windows -c settings reach EVERY git call, and stop a credential helper and askpass');
// ═══════════════════════════════════════════════════════════════════════════
// The live plan on this machine adds nothing (CONTROL). The Windows plan's
// `-c credential.helper= -c core.askPass=` is driven through the SAME sync.js
// chokepoints (exec'd git() and spawned gitArgv()) with real git: a helper and
// an askpass program configured for the repository (standing in for Git
// Credential Manager, which would open a sign-in window) are never started.
{
  const se = await import('../src/brain/subprocess-env.js');
  const winArgs = se.gitConfigArgs({ platform: 'win32' });
  ok(JSON.stringify(sync.__gitConfigArgsForTest()) === (process.platform === 'win32' ? JSON.stringify(sync.__gitConfigArgsForTest()) : '[]'),
    'CONTROL: off Windows sync.js adds no argument before a git subcommand', sync.__gitConfigArgsForTest());
  const rig = path.join(TMP, 'helper-rig');
  fs.mkdirSync(rig, { recursive: true });
  const helperMark = path.join(rig, 'helper-ran');
  const askMark = path.join(rig, 'askpass-ran');
  const askScript = path.join(rig, 'askpass.sh');
  fs.writeFileSync(askScript, `#!/bin/sh\ntouch "${askMark}"\necho nothing\n`, { mode: 0o755 });
  sh(`git --git-dir="${GITDIR}" config credential.helper '!f() { touch "${helperMark}"; }; f'`);
  sh(`git --git-dir="${GITDIR}" config core.askPass "${askScript}"`);
  const live = { env: sync.__subprocessEnvForTest(), configArgs: sync.__gitConfigArgsForTest() };
  const attempt = async (plan, label) => {
    for (const m of [helperMark, askMark]) fs.rmSync(m, { force: true });
    const trace = path.join(rig, `${label}.trace`);
    fs.rmSync(trace, { force: true });
    sync.__setGitPlanForTest({ env: { ...plan.env, GIT_TRACE2: trace }, configArgs: plan.configArgs });
    fs.writeFileSync(path.join(TMP_DOMAINS, 'demo', 'wiki', 'entities', `${label}.md`), `# ${label}\n`);
    let err = null;
    try { await sync.push(); } catch (e) { err = e; } finally { sync.__setGitPlanForTest(null); }
    const t = fs.existsSync(trace) ? fs.readFileSync(trace, 'utf8') : '';
    const starts = t.split('\n').filter((l) => /\bstart\b/.test(l) && /--git-dir/.test(l));
    return { err, starts, helper: fs.existsSync(helperMark), ask: fs.existsSync(askMark) };
  };
  fake.accepted.delete(NEW_TOKEN);
  const control = await attempt(live, 'live');
  ok(control.err && describeSyncError(control.err).code === 'sync-token-rejected', 'CONTROL: with a refused token the push fails as a token refusal', control.err && control.err.message.slice(-160));
  ok(control.helper || control.ask, 'CONTROL: without the Windows settings git DOES start the configured helper or askpass (the window the settings prevent)', control);
  const win = await attempt({ env: live.env, configArgs: winArgs }, 'win');
  ok(win.err && describeSyncError(win.err).code === 'sync-token-rejected', 'Windows settings: the push still fails as a token refusal (Replace token is offered)', win.err && win.err.message.slice(-200));
  ok(!win.helper, 'Windows settings: the credential helper is never started');
  ok(!win.ask, 'Windows settings: the askpass program is never started');
  const marked = (re) => win.starts.filter((l) => l.includes('-c credential.helper= -c core.askPass=') && re.test(l));
  ok(win.starts.length > 0 && win.starts.every((l) => l.includes('-c credential.helper= -c core.askPass=')),
    `Windows settings: every git process Sync started carries them (${win.starts.length} starts)`, win.starts.filter((l) => !l.includes('credential.helper=')).slice(0, 3));
  ok(marked(/ ls-files -s -z/).length > 0, 'Windows settings: the spawned, shell-free gitArgv() path carries them (ls-files -s -z)', win.starts.slice(0, 4));
  ok(marked(/ push -u origin main/).length > 0, 'Windows settings: the exec\'d git() path carries them (push -u origin main)', win.starts.slice(-4));
  ok(control.starts.length > 0 && control.starts.every((l) => !l.includes('credential.helper=')), 'CONTROL: the live plan\'s git processes carry no such setting');
  sh(`git --git-dir="${GITDIR}" config --unset credential.helper`);
  sh(`git --git-dir="${GITDIR}" config --unset core.askPass`);
  fake.accepted.add(NEW_TOKEN);
  const again = await sync.push();
  ok(again && again.pushed === true, 'with the token accepted again and the rig removed, a push goes through', again);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6  An adopted git dir');
// ═══════════════════════════════════════════════════════════════════════════
{
  const rig = path.join(TMP, 'adopt');
  const other = path.join(rig, 'other-install', '.knowledge-git');
  const ownDefault = path.join(rig, 'this-install', '.knowledge-git');
  const cf = path.join(rig, 'this-install', '.sync-config.json');
  fs.mkdirSync(path.dirname(cf), { recursive: true });
  sh(`git init -q --bare "${other}"`);
  sh(`git --git-dir="${other}" remote add origin "https://${OLD_TOKEN}@127.0.0.1:${GH_PORT}/owner/wiki.git"`);
  fs.writeFileSync(cf, JSON.stringify({ repoUrl: REPO_URL, token: OLD_TOKEN, gitDir: other }, null, 2), { mode: 0o600 });
  sync.__setSyncTestOverrides({ gitDir: ownDefault, configFile: cf });
  try {
    ok(sync.__testing.currentGitDir() === other, 'CONTROL: this install resolves to the adopted git dir');
    const before = fs.readFileSync(cf, 'utf8');
    await replaceToken(NEW_TOKEN);
    const cfg = JSON.parse(fs.readFileSync(cf, 'utf8'));
    ok(cfg.gitDir === other, 'gitDir is kept: the install stays adopted');
    ok(fs.readFileSync(cf, 'utf8') === before.split(OLD_TOKEN).join(NEW_TOKEN), 'only the token changed in the config');
    ok(remoteUrlOf(other).includes(NEW_TOKEN), 'the adopted repository’s address carries the new token');
    ok(!fs.existsSync(ownDefault), 'the install’s own default git dir was not created');
  } finally { sync.__setSyncTestOverrides({}); }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7  A config write that fails puts the git address back');
// ═══════════════════════════════════════════════════════════════════════════
if (process.getuid && process.getuid() === 0) {
  ok(true, 'SKIPPED as root: a read-only folder does not stop root');
} else {
  const rig = path.join(TMP, 'rollback');
  const gd = path.join(rig, 'git'); const cfDir = path.join(rig, 'cfg'); const cf = path.join(cfDir, 'sync.json');
  fs.mkdirSync(cfDir, { recursive: true });
  sh(`git init -q --bare "${gd}"`);
  sh(`git --git-dir="${gd}" remote add origin "https://${OLD_TOKEN}@127.0.0.1:${GH_PORT}/owner/wiki.git"`);
  fs.writeFileSync(cf, JSON.stringify({ repoUrl: REPO_URL, token: OLD_TOKEN }, null, 2), { mode: 0o600 });
  sync.__setSyncTestOverrides({ gitDir: gd, configFile: cf });
  const urlBefore = remoteUrlOf(gd);
  const cfgBefore = sha(cf);
  fs.chmodSync(cfDir, 0o500); // the atomic write's temp file cannot be created
  let err = null;
  try { await replaceToken(NEW_TOKEN); } catch (e) { err = e; }
  fs.chmodSync(cfDir, 0o700);
  sync.__setSyncTestOverrides({});
  const ref = sync.syncRefusalOf(err);
  ok(ref && ref.code === 'sync-token-save-failed', 'refused with sync-token-save-failed', ref || (err && err.message));
  ok(remoteUrlOf(gd) === urlBefore, 'the git address is the old one again: the two places still agree');
  ok(sha(cf) === cfgBefore, 'the config is unchanged');
  ok(leaks(JSON.stringify(ref || {})).length === 0, 'no token or home folder in the refusal');
}

if (!(process.getuid && process.getuid() === 0)) {
  // §7b: no origin before. The added one must go again.
  const rig = path.join(TMP, 'rollback-no-origin');
  const gd = path.join(rig, 'git'); const cfDir = path.join(rig, 'cfg'); const cf = path.join(cfDir, 'sync.json');
  fs.mkdirSync(cfDir, { recursive: true });
  sh(`git init -q --bare "${gd}"`);
  fs.writeFileSync(cf, JSON.stringify({ repoUrl: REPO_URL, token: OLD_TOKEN }, null, 2), { mode: 0o600 });
  ok(remoteUrlOf(gd) === null, 'CONTROL: this rig has no origin');
  sync.__setSyncTestOverrides({ gitDir: gd, configFile: cf });
  fs.chmodSync(cfDir, 0o500);
  let err = null;
  try { await replaceToken(NEW_TOKEN); } catch (e) { err = e; }
  fs.chmodSync(cfDir, 0o700);
  sync.__setSyncTestOverrides({});
  const ref = sync.syncRefusalOf(err);
  ok(ref && ref.code === 'sync-token-save-failed', 'no origin before: refused with sync-token-save-failed', ref || (err && err.message));
  ok(remoteUrlOf(gd) === null, 'no origin before: the origin it added is removed again', remoteUrlOf(gd));
  ok(!sh(`git --git-dir="${gd}" config --list`).includes(NEW_TOKEN), 'no origin before: the new token is nowhere in the git config');

  // §7c: the write AND its undo fail. The message must not say nothing changed.
  const rig2 = path.join(TMP, 'rollback-fails');
  const gd2 = path.join(rig2, 'git'); const cfDir2 = path.join(rig2, 'cfg'); const cf2 = path.join(cfDir2, 'sync.json');
  fs.mkdirSync(cfDir2, { recursive: true });
  sh(`git init -q --bare "${gd2}"`);
  sh(`git --git-dir="${gd2}" remote add origin "https://${OLD_TOKEN}@127.0.0.1:${GH_PORT}/owner/wiki.git"`);
  fs.writeFileSync(cf2, JSON.stringify({ repoUrl: REPO_URL, token: OLD_TOKEN }, null, 2), { mode: 0o600 });
  sync.__setSyncTestOverrides({ gitDir: gd2, configFile: cf2 });
  sync.__setReplaceTokenHookForTest(() => { fs.chmodSync(cfDir2, 0o500); fs.chmodSync(gd2, 0o500); });
  let err2 = null;
  try { await replaceToken(NEW_TOKEN); } catch (e) { err2 = e; }
  sync.__setReplaceTokenHookForTest(null);
  fs.chmodSync(cfDir2, 0o700); fs.chmodSync(gd2, 0o700);
  sync.__setSyncTestOverrides({});
  const ref2 = sync.syncRefusalOf(err2);
  ok(ref2 && ref2.code === 'sync-token-save-partial', 'the undo failed too: sync-token-save-partial', ref2 || (err2 && err2.message));
  ok(ref2 && !/nothing was changed/i.test(ref2.message) && /only one of the two places/.test(ref2.message) && /Open Setup › GitHub access and save it again/.test(ref2.message),
    'its sentence does not claim nothing changed, says the two places may disagree, and what to do', ref2 && ref2.message);
  ok(remoteUrlOf(gd2).includes(NEW_TOKEN) && JSON.parse(fs.readFileSync(cf2, 'utf8')).token === OLD_TOKEN,
    'CONTROL: the rig really is in the disagreeing state the sentence describes');
  ok(ref2 && /Undo failed/.test(ref2.detail || '') && leaks(JSON.stringify(ref2)).length === 0, 'the detail names the failed undo, with no token', ref2 && ref2.detail);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8  The routes');
// ═══════════════════════════════════════════════════════════════════════════
{
  __resetSyncJobForTest();
  const app = express();
  app.use(express.json());
  app.use('/api/sync', syncRouter);
  routeServer = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${routeServer.address().port}/api/sync`;
  const post = async (p, body) => {
    const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    let json = {}; try { json = JSON.parse(text); } catch { json = {}; }
    return { status: r.status, text, json };
  };

  const missing = await post('/token', {});
  ok(missing.status === 400 && missing.json.code === 'sync-token-missing', 'no token: 400, sync-token-missing', missing.json);
  const bad = await post('/token', { token: BAD_TOKEN });
  ok(bad.status === 400 && bad.json.code === 'sync-new-token-rejected' && typeof bad.json.error === 'string', 'a refused token: 400 {error, code}', bad.json);
  ok(leaks(bad.text).length === 0, 'the refused token is not echoed, nor any other', leaks(bad.text));

  fake.accepted.add(OLD_TOKEN);
  const good = await post('/token', { token: OLD_TOKEN });
  ok(good.status === 200 && good.json.success === true && good.json.configured === true, 'an accepted token: 200, success, the status', good.json);
  ok(leaks(good.text).length === 0, 'the success answer carries no token', leaks(good.text));
  ok(remoteUrlOf(GITDIR).includes(OLD_TOKEN), 'the route really replaced it');

  // Revoke it and push: the shape every failing route now has.
  fake.accepted.delete(OLD_TOKEN);
  fs.writeFileSync(path.join(TMP_DOMAINS, 'demo', 'wiki', 'entities', 'c.md'), '# C\n');
  const pushed = await post('/push');
  ok(pushed.status === 500 && pushed.json.code === 'sync-token-rejected', 'a push with a revoked token: 500 {code: sync-token-rejected}', pushed.json);
  ok(/Setup › GitHub access/.test(pushed.json.error || '') && !/git --git-dir|Command failed/.test(pushed.json.error || ''), 'its error is the plain sentence', pushed.json.error);
  ok(typeof pushed.json.detail === 'string' && /terminal prompts disabled/.test(pushed.json.detail), 'its detail is git’s text', pushed.json.detail);
  ok(leaks(pushed.text).length === 0, 'no token or home folder anywhere in it', leaks(pushed.text));
  const job = await (await fetch(base + '/job')).json();
  ok(job.last && job.last.state === 'failed' && job.last.code === 'sync-token-rejected' && typeof job.last.detail === 'string',
    'the job record carries the code and the detail, for a page that only follows the run', job.last);
  ok(leaks(JSON.stringify(job)).length === 0, 'the job record carries no token');
  const rs = await (await fetch(base + '/remote-status')).json();
  ok(rs.remoteChecked === false && rs.remoteErrorCode === 'sync-token-rejected' && !('detail' in rs), 'remote-status: the code, and no detail on the background poll', rs);
  ok(leaks(JSON.stringify(rs)).length === 0, 'remote-status carries no token');

  // One failure, one code, on the route and on the job (v3.99.2 audit). The
  // domains folder made read-only with its .gitignore gone: push's first
  // step (writing .gitignore) fails with an fs EACCES.
  if (!(process.getuid && process.getuid() === 0)) {
    const gi = path.join(TMP_DOMAINS, '.gitignore');
    const giSaved = fs.existsSync(gi) ? fs.readFileSync(gi) : null;
    if (giSaved) fs.rmSync(gi);
    fs.chmodSync(TMP_DOMAINS, 0o500);
    let fsPush;
    try { fsPush = await post('/push'); } finally { fs.chmodSync(TMP_DOMAINS, 0o700); if (giSaved) fs.writeFileSync(gi, giSaved); }
    const job2 = await (await fetch(base + '/job')).json();
    ok(fsPush.status === 500 && fsPush.json.code === 'files-not-allowed', 'an fs refusal on push: the route answers files-not-allowed', fsPush.json);
    ok(job2.last && job2.last.code === fsPush.json.code && job2.last.error === fsPush.json.error,
      'the job record has the SAME code and sentence as the route', { route: fsPush.json, job: job2.last });
  }
}
{
  // The REAL server: the cross-origin guard covers POST /api/sync/token.
  const port = await freePort();
  realServer = spawn(process.execPath, [path.join(ROOT, 'src/server.js')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: TMP_USER,
      CURATOR_TEST_DOMAINS_DIR: TMP_DOMAINS, CURATOR_TEST_LOG_DIR: path.join(TMP_USER, 'logs'),
      CURATOR_TEST_MCP_LAUNCHER_DIR: path.join(TMP_USER, 'bin') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  realServer.stdout.on('data', (c) => { out += c; });
  realServer.stderr.on('data', (c) => { out += c; });
  const reqRaw = (headers, body) => new Promise((resolve) => {
    const r = http.request({ host: '127.0.0.1', port, path: '/api/sync/token', method: 'POST', headers: { 'Content-Type': 'application/json', ...headers } }, (res) => {
      let t = ''; res.on('data', (d) => { t += d; }); res.on('end', () => resolve({ status: res.statusCode, text: t }));
    });
    r.on('error', () => resolve({ status: 0, text: '' }));
    r.end(body);
  });
  let up = false;
  for (let i = 0; i < 300 && !up; i++) {
    const r = await new Promise((resolve) => {
      http.get({ host: '127.0.0.1', port, path: '/api/sync/job' }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', () => resolve(0));
    });
    if (r === 200) up = true; else await new Promise((r2) => setTimeout(r2, 100));
  }
  ok(up, 'CONTROL: the real server started', out.slice(0, 400));
  const foreign = await reqRaw({ Origin: 'https://evil.example' }, JSON.stringify({ token: BAD_TOKEN }));
  ok(foreign.status === 403 && !foreign.text.includes(BAD_TOKEN), 'a foreign Origin is refused 403 before the route runs', foreign);
  const noOrigin = await reqRaw({}, JSON.stringify({ token: BAD_TOKEN }));
  ok(noOrigin.status === 400 && /sync-new-token-rejected/.test(noOrigin.text) && !noOrigin.text.includes(BAD_TOKEN),
    'CONTROL: the same request from the app’s side reaches the route', noOrigin);
  ok(!out.includes(BAD_TOKEN), 'the server printed no token');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9  The view and the runner');
// ═══════════════════════════════════════════════════════════════════════════
{
  const { createSyncRunner } = await import('../src/public/next/shared/sync-run.js');
  const runner = createSyncRunner({
    fetch: async () => ({ ok: false, status: 500, json: async () => ({ error: 'GitHub rejected the GitHub token saved for Backup.', detail: 'fatal: x', code: 'sync-token-rejected' }) }),
    setTimeout: () => 0, clearTimeout: () => {},
  });
  const o = await runner.startSyncRun('push');
  ok(o && o.ok === false && o.detail === 'fatal: x' && o.code === 'sync-token-rejected', 'the runner keeps the route’s detail and code', o);

  const viewSrc = fs.readFileSync(path.join(ROOT, 'src/public/next/views/sync.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/public/next/app.js'), 'utf8');
  const { isCatalogueCode } = await import('../src/public/next/shared/user-errors.js');
  const SP = await import('../src/public/next/views/sync/page.js');
  const box = new Function('isCatalogueCode', 'SP',
    `const SYNC_RUN_KINDS = ['sync', 'push', 'pull'];\n` +
    extractFunction(appSrc, 'escapeHtml', 'app.js') + '\n' +
    ['freshState', 'seedFromSyncRun', 'errorHtml']
      .map((n) => extractFunction(viewSrc, n, 'views/sync.js')).join('\n') + '\n' +
    'let state = freshState();\n' +
    'return { freshState, seedFromSyncRun, errorHtml, setState: (s) => { state = s; } };')(isCatalogueCode, SP);
  const st = box.seedFromSyncRun(box.freshState(), null, o);
  ok(st.actionErrorCode === 'sync-token-rejected' && st.actionErrorDetail === 'fatal: x', 'a mount seeds the code and the detail');
  // v4.20.0 (F66): the token is replaced in Setup › GitHub access; this page holds no field for it.
  ok(!/sync-token-input|btn-token-save|\/api\/sync\/token'/.test(viewSrc), 'the Backup page has no token field and sends none');
  const N = await import('../src/public/next/views/sync/model.js');
  const need = N.needItems({ needs: [{ id: 'token-refused' }], pending: 0, incoming: 0, incomingFrom: [], others: [] })[0];
  ok(need.fix.label === 'Fix in Setup' && need.fix.door.flow === 'github-token' && need.fix.door.args.row === 'backup', 'a refused token leads to its one place', need.fix);
  const eh = box.errorHtml('Sentence.', '<b>git</b> said & "this"');
  ok(eh.includes('Technical detail (for support):') && eh.includes('&lt;b&gt;git&lt;/b&gt;') && !eh.includes('<b>git'), 'the detail line: prefixed, escaped', eh);
  ok(!box.errorHtml('Sentence.', null).includes('Technical detail'), 'no detail, no detail line');
  // v3.99.2 (agent F): the sync catalogue code goes on the support line, the
  // way net.js writes it everywhere else; a code outside the catalogue does not.
  const withCode = box.errorHtml('Sentence.', 'fatal: x', 'sync-offline');
  ok(/Technical detail \(for support\): <code>fatal: x \(code: sync-offline\)<\/code><\/p>/.test(withCode), 'detail + sync code on one support line', withCode);
  const codeOnly = box.errorHtml('Sentence.', null, 'sync-token-rejected');   // the page's own notice (the form's error box left with the form, v4.20.0)
  ok(/Technical detail \(for support\): (<code>)?code: sync-token-rejected/.test(codeOnly), 'a code with no detail still reaches support', codeOnly);
  ok(!/code:/.test(box.errorHtml('Sentence.', 'fatal: x', 'pull-would-overwrite')), 'a view-branching code that is not in the catalogue is not shown');
  // item 7: loadStatus's catch reads the error through net.js, so a JSON
  // parse failure on an HTML page is never the sentence.
  const { userMessageFrom } = await import('../src/public/next/shared/net.js');
  // v4.12.1 (F1): loadStatus reads through the ONE store (shared/sync-status.js)
  // and hands the reading to applyStatusReading — both REAL, the store over
  // a stubbed global fetch.
  const store = await import('../src/public/next/shared/sync-status.js');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 502, json: async () => { throw new SyntaxError('Unexpected token \'<\', "<!DOCTYPE "... is not valid JSON'); } });
  const ls = new Function('userMessageFrom', 'readSyncStatus', 'isCurrentMount',
    'let state = {}; let ownStatusSeq = 0;\n' + extractFunction(viewSrc, 'loadStatus', 'views/sync.js') + '\n' + extractFunction(viewSrc, 'applyStatusReading', 'views/sync.js') + '\nreturn { loadStatus, get: () => state };')(
    userMessageFrom, store.readSyncStatus, () => true);
  try { await ls.loadStatus(1); } finally { globalThis.fetch = realFetch; }
  const sst = ls.get();
  // Sync fix round (audit M1): a failed read is its OWN state, statusReadFailed —
  // never `status: {configured: false}` (that drew the connect form on a
  // connected install).
  const rf = sst.statusReadFailed;
  ok(rf && typeof rf.error === 'string' && sst.status === undefined, 'loadStatus: CONTROL a failed read is a read-failed state, never "not connected"', sst);
  ok(rf && !/Unexpected token|DOCTYPE|JSON/.test(rf.error), 'loadStatus: an HTML reply is a sentence, never the parser\'s words', rf && rf.error);
  ok(rf && rf.code === 'server-outdated', 'loadStatus: …with its catalogue code kept for the support line', rf && rf.code);
  // The toast off the Sync page: its token sentence is sync.js's 'elsewhere'
  // one, word for word, and never "on this page".
  const offPage = /const SYNC_ERRORS_OFF_PAGE = \{[\s\S]*?\n\};/.exec(appSrc);
  ok(!!offPage, 'CONTROL: app.js holds the off-page sentences');
  const toast = new Function(offPage[0] + '\n' + extractFunction(appSrc, 'syncToastErrorLine', 'app.js') + '\nreturn syncToastErrorLine;')();
  const elsewhere = describeSyncError(new Error(INCIDENT), { context: 'elsewhere' }).error;
  const onPage = describeSyncError(new Error(INCIDENT)).error;
  ok(toast({ ok: false, code: 'sync-token-rejected', error: onPage }) === elsewhere, 'the toast for a refused token says the elsewhere sentence', toast({ code: 'sync-token-rejected', error: onPage }));
  ok(!/on this page/.test(toast({ code: 'sync-token-rejected', error: onPage })), 'the toast never says "on this page"');
  ok(toast({ code: 'sync-offline', error: 'Cannot reach GitHub.' }) === 'Cannot reach GitHub.' && toast({}) === 'Open Backup for details.', 'CONTROL: other codes keep the route’s sentence');
  // The rail's tooltip reads remote-status's remoteErrorCode.
  const VIEW_META = { sync: { title: 'Sync' } };
  const badgeTitle = new Function('VIEW_META', extractFunction(appSrc, 'syncBadgeTitle', 'app.js') + '\nreturn syncBadgeTitle;')(VIEW_META);
  ok(/replace it in Setup › GitHub access/.test(badgeTitle(0, null, 'sync-token-rejected')) && !/"/.test(badgeTitle(0, null, 'sync-token-rejected')), 'the rail tooltip: a refused token says to open Backup (the rail word since 2026-12-02, B-25) and use Replace GitHub token', badgeTitle(0, null, 'sync-token-rejected'));
  ok(badgeTitle(0, null, null) === 'Sync — could not check GitHub for incoming changes' && badgeTitle(0, null) === badgeTitle(0, null, 'sync-offline'), 'CONTROL: any other failed check keeps the old tooltip');

}

} finally {
  if (routeServer) await new Promise((r) => routeServer.close(r));
  if (realServer) { try { realServer.kill('SIGKILL'); } catch { /* gone */ } }
  await new Promise((r) => ghServer.close(r));
  ghServer.closeAllConnections?.();
}

section('§10  The real credential files were never touched');
ok(fingerprintReal() === realBefore, 'the repository’s own .curator-config.json / .sync-config.json / .sharedbrain-config.json are unchanged');
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* best-effort */ }

console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) {
  console.log('❌ FAILURES');
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}
console.log('✅ Sync errors are plain words, and a token can be replaced without Disconnect');
process.exit(0);
