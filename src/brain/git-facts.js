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
import { statSync } from 'node:fs';
import path from 'node:path';
import { gitReadInvocation, filterNeutralizerArgs } from './subprocess-env.js';

/** The only subcommands this module may run (all read-only, all local). */
export const READ_ONLY_SUBCOMMANDS = Object.freeze(['rev-parse', 'symbolic-ref', 'rev-list', 'ls-files', 'status', 'log', 'diff', 'merge-base']);
const TIMEOUT_MS = 5000;

let _exec = null;
/** TEST-ONLY: observe or replace the runner `(file, args, opts) → Promise<{code, stdout}>`. null → the real one. */
export function __setGitRunnerForTest(fn) { _exec = typeof fn === 'function' ? fn : null; }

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

function spawnRead(cwd, args, extra, timeoutMs) {
  const [sub, ...rest] = args;
  const inv = gitReadInvocation([sub, ...(HARDENING[sub] || []), ...rest], { configArgs: extra });
  const opts = { cwd, timeout: timeoutMs, windowsHide: true, maxBuffer: 1024 * 1024, env: inv.env };
  return (_exec || realRun)(inv.file, inv.args, opts);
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
  if (args[0] === 'status') {
    // `status` may re-hash a file through a filter driver's clean command:
    // empty every driver git knows of here first (a read of config only).
    const cfg = await spawnRead(cwd, ['config', '-z', '--get-regexp', '^filter\\.'], [], timeoutMs);
    if (cfg.code === -1) return cfg;
    extra = filterNeutralizerArgs(cfg.code === 0 ? cfg.stdout : '');
    if (extra === null) return { code: 128, stdout: '' };
  }
  return spawnRead(cwd, args, extra, timeoutMs);
}

const line = (r) => (r && r.code === 0 ? r.stdout.trim() : '');

/** An ISO time (UTC, …Z) or null. */
function iso(v) {
  const t = typeof v === 'number' ? v : Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z') : null;
}

/**
 * The repository's facts and, for each named file (a bare name in the
 * folder's top, e.g. "AGENTS.md"), its own. → {ok: true, branch, commit,
 * upstream, ahead, behind, fetchedAt, files: {name: FileFacts}} or
 * {ok: false, reason: 'not_a_git_repo'|'git_missing'|'not_a_folder'}.
 *
 * FileFacts = { present, tracked, uncommitted, untracked, ignored, unpushed, behind, lastCommitAt }
 */
export async function gitFacts(repo, files = []) {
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
