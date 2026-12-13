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
import { statSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { gitReadInvocation, filterNeutralizerArgs } from './subprocess-env.js';
import { runLimited, callSite, memo } from './git-limit.js';

/** The only subcommands this module may run (all read-only, all local). */
export const READ_ONLY_SUBCOMMANDS = Object.freeze(['rev-parse', 'symbolic-ref', 'rev-list', 'ls-files', 'status', 'log', 'diff', 'merge-base']);
const TIMEOUT_MS = 5000;

let _exec = null;
/** TEST-ONLY: observe or replace the runner `(file, args, opts) → Promise<{code, stdout}>`. null → the real one. */
export function __setGitRunnerForTest(fn) { _exec = typeof fn === 'function' ? fn : null; factsMemo.clear(); filesMemo.clear(); }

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
  return spawnRead(cwd, args, extra, timeoutMs, site);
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
//   · Both it and gitFacts() are KEPT, keyed by repoFingerprint(): a stat-only
//     key (no child) over the git dir's HEAD, the ref HEAD names, index,
//     packed-refs, config, FETCH_HEAD, info/exclude, the remote-tracking ref
//     folders, the top folder and .gitignore, and each named file. A commit,
//     a checkout, an add, a fetch, a push, an edit, a new or deleted file is a
//     new key at once — never a stale answer for what it covers. A lifetime
//     (FACTS_TTL_MS, × 4 while the computer is slow) bounds anything it does
//     not cover; while slow, the kept answer is served at once (git-limit.js).
export const FACTS_TTL_MS = 60 * 1000;
const DEFAULT_FILE_NAMES = Object.freeze(['.curator-project', 'CLAUDE.md', 'AGENTS.md', 'GEMINI.md']);

function statKey(p) {
  try { const st = statSync(p); return `${st.mtimeMs}:${st.size}:${st.ino}`; } catch { return '-'; }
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
/** A stat-only key for what a reading of `repo` (and `names`) depends on. Never throws. */
export function repoFingerprint(repo, names = []) {
  try {
    const parts = [repo, statKey(repo)];
    for (const n of names) parts.push(n + '=' + statKey(path.join(repo, n)));
    const g = findGitDirs(repo);
    if (!g) return parts.join('|') + '|nogit';
    let head = '';
    try { head = readFileSync(path.join(g.gitdir, 'HEAD'), 'utf8').slice(0, 512).trim(); } catch { head = ''; }
    parts.push(head, statKey(path.join(g.gitdir, 'HEAD')), statKey(path.join(g.gitdir, 'index')));
    const ref = /^ref:\s*(\S+)/.exec(head);
    if (ref) parts.push(statKey(path.join(g.common, ref[1])), statKey(path.join(g.gitdir, ref[1])));
    for (const f of ['packed-refs', 'config', 'FETCH_HEAD', 'info/exclude']) parts.push(statKey(path.join(g.common, f)));
    if (g.gitdir !== g.common) parts.push(statKey(path.join(g.gitdir, 'FETCH_HEAD')), statKey(path.join(g.gitdir, 'config.worktree')));
    dirTreeKeys(path.join(g.common, 'refs', 'remotes'), 3, parts);
    parts.push(statKey(g.top), statKey(path.join(g.top, '.gitignore')));
    return parts.join('|');
  } catch { return null; }
}

const literal = (n) => ':(literal)' + n;
/** `status --porcelain=v1 -z` → Map path → XY. Pure. */
export function parsePorcelainZ(out) {
  const f = String(out || '').split('\0');
  const m = new Map();
  for (let i = 0; i < f.length; i++) {
    const rec = f[i];
    if (!rec || rec.length < 4) continue;
    const xy = rec.slice(0, 2);
    m.set(rec.slice(3), xy);
    if (xy[0] === 'R' || xy[0] === 'C') i++;   // the source path follows
  }
  return m;
}

async function repoFileFactsUncached(repo, names) {
  const inside = await gitRead(repo, ['rev-parse', '--is-inside-work-tree', '--show-prefix']);
  if (inside.code === -1) return { ok: false, reason: 'git_missing' };
  const lines = inside.code === 0 ? inside.stdout.split('\n') : [];
  if ((lines[0] || '').trim() !== 'true') return { ok: true, repo: false };
  const prefix = (lines[1] || '').trim();
  const out = { ok: true, repo: true, upstream: null, files: {} };
  const up = await gitRead(repo, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  if (up.code === -1) return { ok: false, reason: 'timeout' };
  if (up.code === 0 && up.stdout.trim()) out.upstream = up.stdout.trim().slice(0, 200);
  const specs = names.map(literal);
  const ls = await gitRead(repo, ['ls-files', '-z', '--', ...specs]);
  const st = await gitRead(repo, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--', ...specs]);
  if (ls.code === -1 || st.code === -1) return { ok: false, reason: 'timeout' };
  const tracked = new Set(ls.code === 0 ? ls.stdout.split('\0').filter(Boolean) : []);
  const status = st.code === 0 ? parsePorcelainZ(st.stdout) : null;
  let unpushed = null;
  if (out.upstream) {
    const lg = await gitRead(repo, ['log', '--format=', '--name-only', '-z', '@{u}..HEAD', '--', ...specs]);
    if (lg.code === -1) return { ok: false, reason: 'timeout' };
    unpushed = lg.code === 0 ? new Set(lg.stdout.split('\0').map((x) => x.trim()).filter(Boolean)) : null;
  }
  for (const n of names) {
    out.files[n] = {
      tracked: ls.code === 0 ? tracked.has(n) : false,
      status: status ? (status.get(prefix + n) || '') : null,
      unpushed: unpushed ? unpushed.has(prefix + n) : (out.upstream ? null : false),
    };
  }
  return out;
}

const filesMemo = memo({
  ttlMs: FACTS_TTL_MS,
  compute: (key) => { const [repo, ...names] = key.split('\0'); return repoFileFactsUncached(repo, names); },
  keep: (v) => !!v && v.ok === true,
  maxKeys: 256,
});

/**
 * Every named file's git standing in ONE reading of `repo` (v4.17.1), kept.
 * → {ok: true, repo: false} | {ok: true, repo: true, upstream, files: {name:
 * {tracked, status ('' clean, 'XY', null unknown), unpushed (null unknown)}}}
 * | {ok: false, reason}. Never throws. Names are paths relative to `repo`.
 */
export async function repoFileFacts(repo, names = []) {
  try {
    if (typeof repo !== 'string' || !path.isAbsolute(repo)) return { ok: false, reason: 'not_a_folder' };
    const list = [...new Set([...DEFAULT_FILE_NAMES, ...(Array.isArray(names) ? names : [])]
      .filter((n) => typeof n === 'string' && n && !n.includes('\0') && !path.isAbsolute(n) && !n.split(/[\\/]/).includes('..')))].sort();
    const fp = repoFingerprint(repo, list);
    return await filesMemo.get([repo, ...list].join('\0'), fp);
  } catch { return { ok: false, reason: 'not_a_git_repo' }; }
}

const factsMemo = memo({
  ttlMs: FACTS_TTL_MS,
  compute: (key) => { const [repo, ...names] = key.split('\0'); return gitFactsUncached(repo, names); },
  keep: (v) => !!v && (v.ok === true || v.reason === 'not_a_git_repo' || v.reason === 'not_a_folder'),
  maxKeys: 128,
});

/**
 * The repository's facts and, for each named file (a bare name in the
 * folder's top, e.g. "AGENTS.md"), its own. → {ok: true, branch, commit,
 * upstream, ahead, behind, fetchedAt, files: {name: FileFacts}} or
 * {ok: false, reason: 'not_a_git_repo'|'git_missing'|'not_a_folder'}.
 *
 * FileFacts = { present, tracked, uncommitted, untracked, ignored, unpushed, behind, lastCommitAt }
 */
export async function gitFacts(repo, files = []) {
  // v4.17.1 (E3): kept by the repository's fingerprint (see above).
  if (typeof repo !== 'string' || !path.isAbsolute(repo)) return { ok: false, reason: 'not_a_folder' };
  const names = (Array.isArray(files) ? files : []).filter((n) => typeof n === 'string' && !n.includes('\0'));
  const v = await factsMemo.get([repo, ...names].join('\0'), repoFingerprint(repo, names));
  return structuredClone(v);
}

async function gitFactsUncached(repo, files = []) {
  try {
    if (typeof repo !== 'string' || !path.isAbsolute(repo)) return { ok: false, reason: 'not_a_folder' };
    try { if (!statSync(repo).isDirectory()) return { ok: false, reason: 'not_a_folder' }; } catch { return { ok: false, reason: 'not_a_folder' }; }
    const inside = await gitRead(repo, ['rev-parse', '--is-inside-work-tree']);
    if (inside.code === -1) return { ok: false, reason: 'git_missing' };
    if (line(inside) !== 'true') return { ok: false, reason: 'not_a_git_repo' };
    const branch = line(await gitRead(repo, ['symbolic-ref', '--short', '-q', 'HEAD'])) || null;
    const commit = line(await gitRead(repo, ['rev-parse', '--short', 'HEAD'])) || null;
    const upstream = line(await gitRead(repo, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])) || null;
    let ahead = null;
    let behind = null;
    let base = null;
    if (upstream && commit) {
      const lr = line(await gitRead(repo, ['rev-list', '--left-right', '--count', 'HEAD...@{u}']));
      const m = /^(\d+)\s+(\d+)$/.exec(lr);
      if (m) { ahead = Number(m[1]); behind = Number(m[2]); }
      base = line(await gitRead(repo, ['merge-base', 'HEAD', '@{u}'])) || null;
    }
    // When this clone last fetched: FETCH_HEAD's time (never a "pull" time).
    let fetchedAt = null;
    const fh = line(await gitRead(repo, ['rev-parse', '--git-path', 'FETCH_HEAD']));
    if (fh) { try { fetchedAt = iso(statSync(path.resolve(repo, fh)).mtimeMs); } catch { fetchedAt = null; } }
    const out = {};
    for (const name of Array.isArray(files) ? files : []) {
      if (typeof name !== 'string' || !name || name.includes('/') || name.includes('\\') || name === '.' || name === '..') continue;
      let present = false;
      try { present = statSync(path.join(repo, name)).isFile(); } catch { present = false; }
      const tracked = (await gitRead(repo, ['ls-files', '--error-unmatch', '--', name])).code === 0;
      // v4.17.1 (B3): `--ignored=matching` in the SAME call (no extra spawn):
      // "!! name" is a file the repository's own rules keep off git — kept on
      // this computer by the person's choice, never "not in the repository yet".
      const st = line(await gitRead(repo, ['status', '--porcelain=v1', '--untracked-files=all', '--ignored=matching', '--', name]));
      const ignored = /^!!/.test(st);
      const untracked = /^\?\?/.test(st);
      const uncommitted = !!st && !untracked && !ignored;
      const lastCommitAt = tracked ? iso(line(await gitRead(repo, ['log', '-1', '--format=%cI', '--', name]))) : null;
      let unpushed = false;
      let fileBehind = false;
      if (base && tracked) {
        if (ahead > 0) unpushed = (await gitRead(repo, ['diff', '--quiet', base, 'HEAD', '--', name])).code === 1;
        if (behind > 0) fileBehind = (await gitRead(repo, ['diff', '--quiet', base, '@{u}', '--', name])).code === 1;
      }
      out[name] = { present, tracked, uncommitted, untracked, ignored, unpushed, behind: fileBehind, lastCommitAt };
    }
    return { ok: true, branch, commit, upstream, ahead, behind, fetchedAt, files: out };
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
