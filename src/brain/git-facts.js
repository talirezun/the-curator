/**
 * src/brain/git-facts.js — v4.17.0 (package B, contract §2.2 / §4.5).
 *
 * READ-ONLY facts about a project's repository, for the route marks and
 * "How it travels": per file, is it tracked, changed and not committed, not
 * pushed, older here than the remote-tracking ref; when it was last
 * committed; and when this clone last fetched (FETCH_HEAD's time).
 *
 *   · ARGV ONLY: execFile with an argument array; a string is refused (the
 *     same rule as sync.js git()). No shell ever reads a path.
 *   · NEVER the network: `fetch`, `pull`, `push`, `remote update`, `ls-remote`
 *     are refused by an allow-list of read-only subcommands. "Behind" is as of
 *     the LAST fetch the person made; git keeps no pull time, so none is read.
 *   · NEVER a write: GIT_OPTIONAL_LOCKS=0 keeps `git status` from refreshing
 *     the index; no subcommand that writes is on the list.
 *   · NEVER a program the folder names (audit I F-1/F-2, v4.17.0): git is
 *     started through subprocess-env.js gitReadInvocation — the app's one git
 *     (the Windows app's bundled one, by absolute path), core.fsmonitor and
 *     log.showSignature off, every filter driver's command emptied before a
 *     `status`, `--no-ext-diff --no-textconv` on `diff`, and an allow-listed
 *     environment (never the server's keys or tokens).
 *   · Never throws: a folder that is not a repository, a missing git, a
 *     timeout → `{ok: false, reason}`; an unreadable fact → null.
 */
import { execFile } from 'node:child_process';
import { statSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { gitReadInvocation, filterNeutralizerArgs } from './subprocess-env.js';
import { runLimited, callSite, memo } from './git-limit.js';

/** The only subcommands this module may run (all read-only, all local). */
export const READ_ONLY_SUBCOMMANDS = Object.freeze(['rev-parse', 'symbolic-ref', 'rev-list', 'ls-files', 'status', 'log', 'diff', 'merge-base']);
const TIMEOUT_MS = 5000;

let _exec = null;
/** TEST-ONLY: observe or replace the runner `(file, args, opts) → Promise<{code, stdout}>`. null → the real one. */
export function __setGitRunnerForTest(fn) { _exec = typeof fn === 'function' ? fn : null; repoMemo.clear(); dateKept.clear(); stable.clear(); }

function realRun(file, args, opts) {
  return new Promise((resolve) => {
    execFile(file, args, opts, (err, stdout) => {
      if (err && (err.code === 'ENOENT' || err.killed)) return resolve({ code: -1, stdout: '' });
      resolve({ code: err ? (Number.isInteger(err.code) ? err.code : 1) : 0, stdout: String(stdout || '') });
    });
  });
}

/** Per-subcommand flags that stop a config-named program (diff.external, textconv, submodule config). */
const HARDENING = Object.freeze({
  diff: ['--no-ext-diff', '--no-textconv'],
  log: ['--no-show-signature', '--no-ext-diff', '--no-textconv'],
  status: ['--ignore-submodules=all'],
});

function spawnRead(cwd, args, extra, timeoutMs, site = null) {
  const [sub, ...rest] = args;
  const inv = gitReadInvocation([sub, ...(HARDENING[sub] || []), ...rest], { configArgs: extra });
  const opts = { cwd, timeout: timeoutMs, windowsHide: true, maxBuffer: 1024 * 1024, env: inv.env };
  // v4.17.1 (E6/E10): through the ONE limiter, counted by call site.
  return runLimited(() => (_exec || realRun)(inv.file, inv.args, opts), { site: site || callSite(), sub });
}

/**
 * Run ONE read-only git command in `cwd`. `args` must be an array whose first
 * element is an allow-listed subcommand; anything else throws (a programming
 * error, never a user's input). → {code, stdout}.
 */
export async function gitRead(cwd, args, { timeoutMs = TIMEOUT_MS } = {}) {
  if (!Array.isArray(args) || !args.length || !args.every((a) => typeof a === 'string')) throw new TypeError('git-facts: args must be an array of strings');
  if (!READ_ONLY_SUBCOMMANDS.includes(args[0])) throw new Error('git-facts: ' + args[0] + ' is not a read-only subcommand');
  if (typeof cwd !== 'string' || !path.isAbsolute(cwd)) throw new TypeError('git-facts: cwd must be absolute');
  let extra = [];
  const site = callSite();
  if (args[0] === 'status') {
    // `status` may re-hash a file through a filter driver's clean command:
    // empty every driver git knows of here first (a read of config only).
    const cfg = await spawnRead(cwd, ['config', '-z', '--get-regexp', '^filter\\.'], [], timeoutMs, site);
    if (cfg.code === -1) return cfg;
    extra = filterNeutralizerArgs(cfg.code === 0 ? cfg.stdout : '');
    if (extra === null) return { code: 128, stdout: '' };
  }
  // v4.21.1: with diff.relative=true these two name files from the folder and hide the rest, so a
  // file in a nested project folder read as already pushed. `-c`, because `--no-relative` needs git 2.28.
  if (args[0] === 'log' || args[0] === 'diff') extra = ['-c', 'diff.relative=false'];
  return spawnRead(cwd, args, extra, timeoutMs, site);
}

/**
 * v4.21.1: is the checked-out branch's upstream this SAME branch on its remote, the whole name compared
 * (`login` following origin/feature/login is not)? The upstream's short name cannot say it: `feature/login`
 * may be a local branch. → true | false | null (git did not answer in time).
 */
export async function upstreamIsOwn(repo, { timeoutMs = TIMEOUT_MS } = {}) {
  const r = await gitRead(repo, ['rev-parse', '--symbolic-full-name', 'HEAD', '@{u}'], { timeoutMs });
  if (r.code === -1) return null;
  const [head, up] = r.code === 0 ? r.stdout.trim().split('\n') : [];
  if (!up || !head.startsWith('refs/heads/')) return false;
  const branch = head.slice('refs/heads/'.length);
  const c = await spawnRead(repo, ['config', '--get', `branch.${branch}.remote`], [], timeoutMs);
  if (c.code === -1) return null;
  return c.code === 0 && up === `refs/remotes/${c.stdout.trim()}/${branch}`;
}

/** Does this folder have a configured `origin` remote (local config read only; never the network)? */
export async function hasOriginRemote(repo, { timeoutMs = TIMEOUT_MS } = {}) {
  if (typeof repo !== 'string' || !path.isAbsolute(repo)) return false;
  const r = await spawnRead(repo, ['config', '--get', 'remote.origin.url'], [], timeoutMs);
  return r.code === 0 && r.stdout.trim().length > 0;
}

const line = (r) => (r && r.code === 0 ? r.stdout.trim() : '');

/** An ISO time (UTC, …Z) or null. */
function iso(v) {
  const t = typeof v === 'number' ? v : Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z') : null;
}

// ── v4.17.1 (E3, package CPU): facts kept per repository ────────────────────
//
// THE COST THIS REMOVES (CPU-INVESTIGATION.md: 127 of a needs run's 281 git
// children were the project repositories — 6 per `.curator-project` and 6 per
// instruction file, each repeating "inside a work tree?" and "which upstream?").
//
//   · repoFileFacts(repo, names) asks ONCE per repository for every named file:
//     inside + prefix, upstream, ls-files, status, unpushed (≤ 6 children
//     cold, whatever the number of files) — setup-check's inspectMarker and
//     inspectGitFile answer from it.
//   · Both it and gitFacts() are KEPT, keyed by repoFingerprint(): a key made
//     without a child from the stats of the git dir's HEAD, the ref HEAD names,
//     index, packed-refs, config, FETCH_HEAD, shallow, info/exclude and
//     info/attributes, the reftable, the branch and remote-tracking ref folders,
//     every .gitignore and .gitattributes from a named file up to the top, the
//     person's own git config and ignore files (and the ignore file a config
//     names), the top folder, and each named file. A commit, a checkout, an add,
//     a fetch, a push, an edit, a new or deleted file is a new key at once —
//     never a stale answer for what it covers. A lifetime (FACTS_TTL_MS, × 4
//     while the computer is slow) bounds anything it does not cover: a file a
//     config pulls in with `include`, a `safe.directory` change outside those
//     files, a folder whose owner changed. While slow, the kept answer is served
//     at once (git-limit.js).
//   v4.22.0: 60 s → 10 min (Setup open asked 7 repositories every minute, 524
//   processes an hour), with the key widened to what a minute used to cover.
export const FACTS_TTL_MS = 10 * 60 * 1000;
const DEFAULT_FILE_NAMES = Object.freeze(['.curator-project', 'CLAUDE.md', 'AGENTS.md', 'GEMINI.md']);

function statKey(p) {
  try { const st = statSync(p); return `${st.mtimeMs}:${st.size}:${st.ino}`; } catch { return '-'; }
}
function linkKey(p) {
  try { const st = lstatSync(p); return st.isSymbolicLink() ? `${st.mtimeMs}:${st.ino}` : ''; } catch { return ''; }
}
function commonDirOf(gitdir) {
  try { const c = readFileSync(path.join(gitdir, 'commondir'), 'utf8').slice(0, 4096).trim(); return c ? path.resolve(gitdir, c) : gitdir; } catch { return gitdir; }
}
/** The folder's git dir, its common dir and its top, from the files (no child), or null. */
export function findGitDirs(repo) {
  let d = repo;
  for (let i = 0; i < 64; i++) {
    const g = path.join(d, '.git');
    try {
      const st = statSync(g);
      if (st.isDirectory()) return { gitdir: g, common: commonDirOf(g), top: d };
      if (st.isFile()) {
        const m = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(g, 'utf8').slice(0, 4096));
        if (!m) return null;
        const gd = path.resolve(d, m[1]);
        return { gitdir: gd, common: commonDirOf(gd), top: d };
      }
    } catch { /* not here */ }
    const up = path.dirname(d);
    if (up === d) return null;
    d = up;
  }
  return null;
}
function dirTreeKeys(dir, depth, out) {
  out.push(statKey(dir));
  if (depth <= 0) return;
  let ents = [];
  try { ents = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) if (e.isDirectory()) dirTreeKeys(path.join(dir, e.name), depth - 1, out);
}
/** A config file's text, or '' (a missing file, a huge one). */
function smallText(p) {
  try { return statSync(p).size < 256 * 1024 ? readFileSync(p, 'utf8') : ''; } catch { return ''; }
}

/**
 * The git config files and ignore files OUTSIDE the repository that change what `status` answers, found
 * from the same environment a read git is given (subprocess-env.js): the person's and the system's
 * config, the default ignore and attributes files, and the files `core.excludesFile` /
 * `core.attributesFile` name in any of them or in the repository's own config.
 */
function outsideKeys(repo, repoConfigs, parts) {
  const env = process.env;
  const home = env.HOME || env.USERPROFILE || '';
  const xdg = env.XDG_CONFIG_HOME || (home ? path.join(home, '.config') : '');
  const configs = [
    home && path.join(home, '.gitconfig'),
    xdg && path.join(xdg, 'git', 'config'),
    env.PROGRAMDATA && path.join(env.PROGRAMDATA, 'Git', 'config'),
    '/etc/gitconfig',
  ].filter(Boolean);
  for (const f of configs) parts.push(statKey(f));
  if (xdg) parts.push(statKey(path.join(xdg, 'git', 'ignore')), statKey(path.join(xdg, 'git', 'attributes')));
  for (const f of [...configs, ...repoConfigs]) {
    for (const m of smallText(f).matchAll(/^[ \t]*(?:excludesfile|attributesfile)[ \t]*=[ \t]*(.+?)[ \t]*$/gim)) {
      let v = m[1].replace(/^"(.*)"$/, '$1');
      if (v.startsWith('~/')) v = path.join(home, v.slice(2));
      parts.push(v + '=' + statKey(path.resolve(repo, v)));
    }
  }
}

/** .gitignore and .gitattributes from each named file's folder (and `repo`) up to the top. */
function ruleKeys(repo, top, names, parts) {
  const dirs = new Set([top]);
  for (const n of ['.', ...names]) {
    let d = n === '.' ? repo : path.dirname(path.join(repo, n));
    for (let i = 0; i < 64 && !dirs.has(d); i++) {
      dirs.add(d);
      const up = path.dirname(d);
      if (up === d) break;
      d = up;
    }
  }
  for (const d of dirs) parts.push(statKey(path.join(d, '.gitignore')), statKey(path.join(d, '.gitattributes')));
}

/** A stat-only key for what a reading of `repo` (and `names`) depends on. Never throws. */
export function repoFingerprint(repo, names = []) {
  try {
    const parts = [repo, statKey(repo)];
    for (const n of names) parts.push(n + '=' + statKey(path.join(repo, n)) + ',' + linkKey(path.join(repo, n)));
    const g = findGitDirs(repo);
    if (!g) return parts.join('|') + '|nogit';
    let head = '';
    try { head = readFileSync(path.join(g.gitdir, 'HEAD'), 'utf8').slice(0, 512).trim(); } catch { head = ''; }
    parts.push(head, statKey(path.join(g.gitdir, 'HEAD')), statKey(path.join(g.gitdir, 'index')));
    const ref = /^ref:\s*(\S+)/.exec(head);
    if (ref) parts.push(statKey(path.join(g.common, ref[1])), statKey(path.join(g.gitdir, ref[1])));
    for (const f of ['packed-refs', 'config', 'FETCH_HEAD', 'info/exclude', 'info/attributes', 'shallow', 'reftable', 'reftable/tables.list']) parts.push(statKey(path.join(g.common, f)));
    if (g.gitdir !== g.common) parts.push(statKey(path.join(g.gitdir, 'FETCH_HEAD')), statKey(path.join(g.gitdir, 'config.worktree')));
    dirTreeKeys(path.join(g.common, 'refs', 'remotes'), 8, parts);
    dirTreeKeys(path.join(g.common, 'refs', 'heads'), 8, parts);   // an upstream may be a local branch
    parts.push(statKey(g.top));
    ruleKeys(repo, g.top, names, parts);
    outsideKeys(repo, [path.join(g.common, 'config'), path.join(g.gitdir, 'config.worktree')], parts);
    return parts.join('|');
  } catch { return null; }
}

const literal = (n) => ':(literal)' + n;
// ── v4.17.1 (R2): ONE reading per repository for both answers ──────────────
//
// v4.17.1 T measured 145 of a page load's 197 git children here: gitFacts()
// asked ~20 questions per repository (four or five per FILE) and
// repoFileFacts() six more of the same repository. Both now derive from
// readRepo(): one reading for the union of the default names and the asked
// ones, kept by repoFingerprint() as before —
//   1. rev-parse --is-inside-work-tree --show-prefix --git-path FETCH_HEAD --short HEAD
//      (an unborn HEAD fails only the last answer: the first three still print)
//   2. status --porcelain=v2 --branch -z --untracked-files=all --ignored=matching -- names
//      (+ the filter-driver config read before every status): branch, commit
//      id, upstream, ahead/behind, and each name's XY / untracked / ignored
//   3. ls-files -z -- names                                         tracked
//   (gitFacts only, per tracked file) log -1 --format=%cI -- name: its last
//      commit time, kept by the commit it was asked of (lastCommitDate)
//   only when ahead > 0:  log --name-only @{u}..HEAD   (repoFileFacts: a commit not pushed touched it)
//                         diff --name-only @{u}...HEAD (gitFacts: differs from the merge base)
//   only when behind > 0: diff --name-only HEAD...@{u}
// → 4 children cold (2 when asked again with the same fingerprint, v4.19.0) for a repository level with its upstream, + 1 per tracked file gitFacts
// dates (was ~26 for gitFacts and 6 more for repoFileFacts), 0 warm.
// The old per-command answers are the suite's cross-check (test-cpu-v4171 §3b).

/** `status --porcelain=v2 --branch -z` → {head, oid, upstream, ab, entries: Map path → {kind, xy}}. Pure. */
export function parsePorcelainV2(out) {
  const f = String(out || '').split('\0');
  const r = { head: null, oid: null, upstream: null, ab: null, entries: new Map() };
  // A path can have two records (a staged delete AND the file back as untracked):
  // the FIRST one (git lists changes before untracked and ignored) is its standing,
  // as porcelain v1's first line was.
  const put = (p, v) => { if (!r.entries.has(p)) r.entries.set(p, v); };
  for (let i = 0; i < f.length; i++) {
    const rec = f[i];
    if (!rec) continue;
    if (rec.startsWith('# ')) {
      const [k, ...v] = rec.slice(2).split(' ');
      const val = v.join(' ');
      if (k === 'branch.head') r.head = val;
      else if (k === 'branch.oid') r.oid = val;
      else if (k === 'branch.upstream') r.upstream = val;
      else if (k === 'branch.ab') { const m = /^\+(\d+) -(\d+)$/.exec(val); if (m) r.ab = { ahead: Number(m[1]), behind: Number(m[2]) }; }
      continue;
    }
    const t = rec[0];
    if (t === '?' || t === '!') { put(rec.slice(2), { kind: t, xy: t + t }); continue; }
    if (t === '1') { const p = rec.split(' '); put(p.slice(8).join(' '), { kind: '1', xy: p[1] }); continue; }
    if (t === '2') {
      const p = rec.split(' ');
      const xy = p[1];
      put(p.slice(9).join(' '), { kind: '2', xy });
      const orig = f[i + 1];
      if (orig) { put(orig, { kind: '2src', xy }); i++; }
      continue;
    }
    if (t === 'u') { const p = rec.split(' '); put(p.slice(10).join(' '), { kind: 'u', xy: p[1] }); continue; }
  }
  return r;
}

const zset = (r) => new Set(r && r.code === 0 ? r.stdout.split('\0').map((x) => x.replace(/^\n+/, '').trim()).filter(Boolean) : []);

const stable = new Map();   // repository + names → { fp, rp, ls }
async function readRepoUncached(repo, names) {
  try { if (!statSync(repo).isDirectory()) return { ok: false, reason: 'not_a_folder' }; } catch { return { ok: false, reason: 'not_a_folder' }; }
  // v4.19.0: what `rev-parse` and `ls-files` answer is made only of files the fingerprint covers
  // (HEAD, its ref, the index, config, FETCH_HEAD). The lifetime exists for what it does
  // NOT cover (see FACTS_TTL_MS), and that can only change `status`. So a reading asked
  // again with the same fingerprint asks `status` again and keeps these two: 2 processes, not 4.
  const fp = repoFingerprint(repo, names);
  const key = [repo, ...names].join('\0');
  const old = fp !== null ? stable.get(key) : null;
  const again = old && old.fp === fp ? old : null;
  const rp = again ? again.rp : await gitRead(repo, ['rev-parse', '--is-inside-work-tree', '--show-prefix', '--git-path', 'FETCH_HEAD', '--short', 'HEAD']);
  if (rp.code === -1) return { ok: false, reason: 'git_missing' };
  const lines = String(rp.stdout || '').split('\n');
  if ((lines[0] || '').trim() !== 'true') return { ok: true, repo: false };
  const prefix = (lines[1] || '').trim();
  const fetchHead = (lines[2] || '').trim();
  const commit = rp.code === 0 ? ((lines[3] || '').trim() || null) : null;
  const specs = names.map(literal);
  const st = await gitRead(repo, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all', '--ignored=matching', '--', ...specs]);
  if (st.code === -1) { stable.delete(key); return { ok: false, reason: 'timeout' }; }
  // git no longer answers for this folder (its owner, `safe.directory`): ask everything again.
  if (again && st.code !== 0) { stable.delete(key); return readRepoUncached(repo, names); }
  const s = st.code === 0 ? parsePorcelainV2(st.stdout) : null;
  const ls = again ? again.ls : await gitRead(repo, ['ls-files', '-z', '--', ...specs]);
  if (ls.code === -1) return { ok: false, reason: 'timeout' };
  // Kept only when nothing moved while they were read, and only whole answers.
  if (!again) {
    stable.delete(key);
    if (fp !== null && rp.code === 0 && ls.code === 0 && st.code === 0 && repoFingerprint(repo, names) === fp) {
      stable.set(key, { fp, rp, ls });
      if (stable.size > 256) stable.delete(stable.keys().next().value);
    }
  }
  const tracked = ls.code === 0 ? new Set(ls.stdout.split('\0').filter(Boolean)) : null;
  const branch = s && s.head && s.head !== '(detached)' ? s.head : null;
  const upstream = s && s.ab && s.upstream ? s.upstream.slice(0, 200) : null;
  const ahead = upstream && commit ? s.ab.ahead : null;
  const behind = upstream && commit ? s.ab.behind : null;
  let fetchedAt = null;
  if (fetchHead) { try { fetchedAt = iso(statSync(path.resolve(repo, fetchHead)).mtimeMs); } catch { fetchedAt = null; } }
  let unpushedLog = null; let unpushedDiff = null; let behindDiff = null; let ownRemote = null;
  if (upstream && ahead > 0) {
    const a = await gitRead(repo, ['log', '--format=', '--name-only', '-z', '@{u}..HEAD', '--', ...specs]);
    const b = await gitRead(repo, ['diff', '--name-only', '-z', '@{u}...HEAD', '--', ...specs]);
    if (a.code === -1 || b.code === -1) return { ok: false, reason: 'timeout' };
    unpushedLog = a.code === 0 ? zset(a) : null;
    unpushedDiff = zset(b);
    if (unpushedLog && unpushedLog.size) {   // only where a file waits: setup-commit.js
      ownRemote = await upstreamIsOwn(repo);
      if (ownRemote === null) return { ok: false, reason: 'timeout' };
    }
  }
  if (upstream && behind > 0) {
    const c = await gitRead(repo, ['diff', '--name-only', '-z', 'HEAD...@{u}', '--', ...specs]);
    if (c.code === -1) return { ok: false, reason: 'timeout' };
    behindDiff = zset(c);
  }
  const files = {};
  for (const n of names) {
    const e = s ? s.entries.get(prefix + n) || null : undefined;
    files[n] = {
      tracked: tracked ? tracked.has(n) : null,
      entry: e === undefined ? undefined : e,
      unpushedLog: unpushedLog ? unpushedLog.has(prefix + n) : (upstream && ahead > 0 ? null : false),
      unpushedDiff: unpushedDiff ? unpushedDiff.has(prefix + n) : false,
      behind: behindDiff ? behindDiff.has(prefix + n) : false,
    };
  }
  const oid = s && /^[0-9a-f]{40,64}$/.test(s.oid || '') ? s.oid : null;
  return { ok: true, repo: true, branch, commit, oid, upstream, ownRemote, ahead, behind, fetchedAt, files };
}

// Each file's last commit time, asked ONLY by gitFacts (the route marks' "when"), per file
// (`log -1 -- name`: one walk for several names follows a merge's other parent and can name a
// different commit — test-cpu-v4171 §3b found it).
//
// v4.19.0: kept by the COMMIT it is asked of, with no lifetime. "When did a commit at or before X
// last touch this file?" has one answer for a given X, so nothing can make it stale: a new commit,
// a checkout or a pull is another X and is asked again. The commit id is passed to git, so an
// answer can never be kept under a commit it was not read from. What can change an answer for the
// SAME commit is how much history git shows — a shallow clone deepened, a graft, a replaced
// object — so those files' stat keys are in the key. Until v4.19.0 this had the one-minute
// lifetime of the reading beside it: with Setup open, every file of every project once a minute.
const dateKept = new Map();   // key → Promise<{ok, at}>
const DATES_MAX = 512;
function lastCommitDate(repo, oid, name) {
  const g = findGitDirs(repo);
  const history = g ? ['shallow', 'info/grafts', 'refs/replace'].map((f) => statKey(path.join(g.common, f))).join(':') : '-';
  const key = [repo, oid, history, name].join('\0');
  const hit = dateKept.get(key);
  if (hit) return hit;
  const p = gitRead(repo, ['log', '-1', '--format=%cI', oid, '--', literal(name)])
    .then((r) => (r.code === 0 ? { ok: true, at: iso(line(r)) } : { ok: false }), () => ({ ok: false }));
  dateKept.set(key, p);
  if (dateKept.size > DATES_MAX) dateKept.delete(dateKept.keys().next().value);
  // A git that did not answer is never kept.
  p.then((v) => { if (!v.ok && dateKept.get(key) === p) dateKept.delete(key); });
  return p;
}

const repoMemo = memo({
  ttlMs: FACTS_TTL_MS,
  compute: (key) => { const [repo, ...names] = key.split('\0'); return readRepoUncached(repo, names); },
  keep: (v) => !!v && (v.ok === true || v.reason === 'not_a_folder'),
  maxKeys: 256,
  // v4.27.0: a change the watcher saw in the knowledge folder is no news about this repository (its own files are the key).
  watched: false,
});

const usableName = (n) => typeof n === 'string' && n && !n.includes('\0') && !path.isAbsolute(n) && !n.split(/[\\/]/).includes('..');
/** The one kept reading of `repo` for the default names and `extra`. */
async function readRepo(repo, extra) {
  const list = [...new Set([...DEFAULT_FILE_NAMES, ...(Array.isArray(extra) ? extra : []).filter(usableName)])].sort();
  return { list, r: await repoMemo.get([repo, ...list].join('\0'), repoFingerprint(repo, list)) };
}

/**
 * Every named file's git standing in ONE reading of `repo` (v4.17.1), kept.
 * → {ok: true, repo: false} | {ok: true, repo: true, upstream, ownRemote (true: the
 * upstream is this same branch on a remote; read only when a file is unpushed), files: {name:
 * {tracked, status ('' clean, 'XY', null unknown), unpushed (null unknown)}}}
 * | {ok: false, reason}. Never throws. Names are paths relative to `repo`.
 * The same answer the per-command reading gave: `status` is porcelain v1's XY
 * (an ignored file is clean here: v1 without --ignored never listed it).
 */
export async function repoFileFacts(repo, names = []) {
  try {
    if (typeof repo !== 'string' || !path.isAbsolute(repo)) return { ok: false, reason: 'not_a_folder' };
    const { list, r } = await readRepo(repo, names);
    if (!r || r.ok !== true) return r && r.reason === 'not_a_folder' ? { ok: false, reason: 'not_a_git_repo' } : r;
    if (!r.repo) return { ok: true, repo: false };
    const out = { ok: true, repo: true, upstream: r.upstream, ownRemote: r.ownRemote, files: {} };
    for (const n of list) {
      const f = r.files[n];
      const e = f.entry;
      out.files[n] = {
        tracked: f.tracked === true,
        status: e === undefined ? null : !e || e.kind === '!' ? '' : e.kind === '2src' ? 'D ' : e.xy.replace(/\./g, ' '),
        unpushed: r.upstream ? f.unpushedLog : false,
      };
    }
    return out;
  } catch { return { ok: false, reason: 'not_a_git_repo' }; }
}

/**
 * The repository's facts and, for each named file (a bare name in the
 * folder's top, e.g. "AGENTS.md"), its own. → {ok: true, branch, commit,
 * upstream, ahead, behind, fetchedAt, files: {name: FileFacts}} or
 * {ok: false, reason: 'not_a_git_repo'|'git_missing'|'not_a_folder'}.
 *
 * FileFacts = { present, tracked, uncommitted, untracked, ignored, unpushed, behind, lastCommitAt }
 * A copy per caller: a caller that changes it never changes the kept one.
 * `dates: false` (v4.21.0): a caller that never shows when a file was last committed
 * asks no `git log` per file (lastCommitAt stays null); Setup's update-all plan is one.
 */
export async function gitFacts(repo, files = [], { dates = true } = {}) {
  try {
    if (typeof repo !== 'string' || !path.isAbsolute(repo)) return { ok: false, reason: 'not_a_folder' };
    const names = (Array.isArray(files) ? files : []).filter((n) => typeof n === 'string' && n && !n.includes('/') && !n.includes('\\') && n !== '.' && n !== '..' && !n.includes('\0'));
    const { r } = await readRepo(repo, names);
    if (!r || r.ok !== true) return r && r.reason ? { ok: false, reason: r.reason === 'timeout' ? 'not_a_git_repo' : r.reason } : { ok: false, reason: 'not_a_git_repo' };
    if (!r.repo) return { ok: false, reason: 'not_a_git_repo' };
    const out = {};
    for (const name of names) {
      const f = r.files[name];
      let present = false;
      try { present = statSync(path.join(repo, name)).isFile(); } catch { present = false; }
      const e = f.entry || null;
      const tracked = f.tracked === true;
      let lastCommitAt = null;
      if (dates && tracked && r.commit) {
        const d = r.oid ? await lastCommitDate(repo, r.oid, name) : null;
        lastCommitAt = d && d.ok ? d.at : null;
      }
      const ignored = !!e && e.kind === '!';
      const untracked = !!e && e.kind === '?';
      const uncommitted = !!e && !untracked && !ignored;
      out[name] = {
        present, tracked, uncommitted, untracked, ignored,
        unpushed: tracked && r.ahead > 0 ? f.unpushedDiff : false,
        behind: tracked && r.behind > 0 ? f.behind : false,
        lastCommitAt,
      };
    }
    return { ok: true, branch: r.branch, commit: r.commit, upstream: r.upstream, ahead: r.ahead, behind: r.behind, fetchedAt: r.fetchedAt, files: out };
  } catch {
    return { ok: false, reason: 'not_a_git_repo' };
  }
}

/**
 * One file's RouteFact (contract §3.6) from gitFacts' answer. Pure.
 * Not a repository → `here` (the file does not travel by git).
 */
export function fileRouteFact(g, name) {
  if (!g || g.ok !== true) return { route: 'here', via: null, at: null, from: null, state: 'ok', detail: {} };
  const f = g.files && g.files[name];
  const detail = {};
  if (g.branch) detail.branch = g.branch;
  if (g.commit) detail.commit = g.commit;
  if (g.fetchedAt) detail.fetchedAt = g.fetchedAt;
  let state = 'unknown';
  if (f) {
    if (f.ignored && !f.tracked) state = 'ignored';
    else if (f.untracked || (f.present && !f.tracked)) state = 'untracked';
    else if (f.uncommitted) state = 'uncommitted';
    else if (f.behind) state = 'behind';
    else if (f.unpushed) state = 'unpushed';
    else if (f.tracked) state = 'ok';
  }
  return { route: 'git', via: null, at: f ? f.lastCommitAt || null : null, from: null, state, detail };
}
