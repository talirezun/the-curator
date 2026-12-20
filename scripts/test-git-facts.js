#!/usr/bin/env node
/**
 * test-git-facts.js — OFFLINE (local git only, no network). v4.17.0 package
 * B: src/brain/git-facts.js over REAL temporary repositories.
 *
 *   §1 facts: tracked / uncommitted / untracked / unpushed / behind, last
 *      commit time, FETCH_HEAD time; no remote; a detached HEAD; not a repo.
 *   §2 route facts: each case → fileRouteFact's state (what routeOf words).
 *   §3 the guards, observed through the runner seam: every call is an ARGV
 *      array of an allow-listed read-only subcommand — never fetch/pull/push,
 *      never a string; no command reads a pull time; the clone is unchanged
 *      by a read (no index refresh, no new ref).
 */
import { mkdtempSync, writeFileSync, rmSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const GF = await import('../src/brain/git-facts.js');
const TMP = mkdtempSync(path.join(os.tmpdir(), 'git-facts-'));
const ENV = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.invalid', GIT_CONFIG_NOSYSTEM: '1', HOME: TMP };
const git = (cwd, ...a) => execFileSync('git', ['-c', 'init.defaultBranch=main', '-c', 'commit.gpgsign=false', ...a], { cwd, env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();

let pass = 0;
let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 500) : ''}`);
}
const section = (s) => console.log(`\n${s}`);

// origin (bare) ← a: the clone we read; b: another clone that pushes.
const ORIGIN = path.join(TMP, 'origin.git');
git(TMP, 'init', '--bare', ORIGIN);
const A = path.join(TMP, 'a');
git(TMP, 'clone', ORIGIN, A);
writeFileSync(path.join(A, 'CLAUDE.md'), '# claude\n');
writeFileSync(path.join(A, 'AGENTS.md'), '# agents\n');
git(A, 'add', '.');
git(A, 'commit', '-m', 'one');
git(A, 'push', 'origin', 'HEAD:main');
git(A, 'branch', '--set-upstream-to=origin/main');
const B = path.join(TMP, 'b');
git(TMP, 'clone', ORIGIN, B);

try {
  section('§1 — facts over real repositories');
  {
    let g = await GF.gitFacts(A, ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']);
    ok(g.ok && g.branch === 'main' && /^[0-9a-f]{7,}$/.test(g.commit) && g.upstream === 'origin/main' && g.ahead === 0 && g.behind === 0, 'a clean clone: main, a commit, its upstream, 0 ahead / 0 behind', g);
    ok(g.files['CLAUDE.md'].tracked && !g.files['CLAUDE.md'].uncommitted && /Z$/.test(g.files['CLAUDE.md'].lastCommitAt), 'a tracked file: its last commit time (UTC …Z)', g.files['CLAUDE.md']);
    ok(g.files['GEMINI.md'].present === false && g.files['GEMINI.md'].tracked === false, 'a missing file is not present');
    // uncommitted + untracked
    writeFileSync(path.join(A, 'AGENTS.md'), '# agents\nchanged\n');
    writeFileSync(path.join(A, 'GEMINI.md'), '# new\n');
    g = await GF.gitFacts(A, ['AGENTS.md', 'GEMINI.md']);
    ok(g.files['AGENTS.md'].uncommitted && !g.files['AGENTS.md'].untracked, '★ a changed tracked file: uncommitted');
    ok(g.files['GEMINI.md'].untracked && !g.files['GEMINI.md'].tracked, '★ a new file: untracked');
    git(A, 'checkout', '--', 'AGENTS.md');
    rmSync(path.join(A, 'GEMINI.md'));
    // unpushed
    writeFileSync(path.join(A, 'AGENTS.md'), '# agents v2\n');
    git(A, 'commit', '-am', 'two');
    g = await GF.gitFacts(A, ['AGENTS.md', 'CLAUDE.md']);
    ok(g.ahead === 1 && g.files['AGENTS.md'].unpushed && !g.files['CLAUDE.md'].unpushed, '★ committed, not pushed: unpushed (only the file that changed)', g.files);
    git(A, 'push', 'origin', 'HEAD:main');
    // behind: B pushes, A fetches (the PERSON's fetch, here by the test) — never the module
    git(B, 'pull', '--ff-only', 'origin', 'main');
    writeFileSync(path.join(B, 'CLAUDE.md'), '# claude from b\n');
    git(B, 'commit', '-am', 'three');
    git(B, 'push', 'origin', 'HEAD:main');
    g = await GF.gitFacts(A, ['CLAUDE.md']);
    ok(g.behind === 0 && !g.files['CLAUDE.md'].behind, '★ before the person fetches, A does not know (no network on a read)', g);
    git(A, 'fetch', 'origin');
    g = await GF.gitFacts(A, ['CLAUDE.md', 'AGENTS.md']);
    ok(g.behind === 1 && g.files['CLAUDE.md'].behind && !g.files['AGENTS.md'].behind, '★ after the person\'s own fetch: CLAUDE.md is older here', g.files);
    ok(typeof g.fetchedAt === 'string' && Math.abs(Date.parse(g.fetchedAt) - statSync(path.join(A, '.git', 'FETCH_HEAD')).mtimeMs) < 1500, 'fetchedAt is FETCH_HEAD\'s time', g.fetchedAt);
    // no remote
    const N = path.join(TMP, 'noremote');
    git(TMP, 'init', N);
    writeFileSync(path.join(N, 'AGENTS.md'), 'x\n');
    git(N, 'add', '.'); git(N, 'commit', '-m', 'n');
    g = await GF.gitFacts(N, ['AGENTS.md']);
    ok(g.ok && g.upstream === null && g.ahead === null && g.behind === null && g.fetchedAt === null && g.files['AGENTS.md'].tracked, 'no remote: no upstream, no ahead/behind, no fetch time', g);
    // detached
    git(N, 'checkout', '--detach');
    g = await GF.gitFacts(N, ['AGENTS.md']);
    ok(g.ok && g.branch === null && /^[0-9a-f]{7,}$/.test(g.commit), 'a detached HEAD: no branch, still a commit', g);
    // not a repo / not a folder / a name with a slash
    ok((await GF.gitFacts(TMP, ['x'])).reason === 'not_a_git_repo', 'a folder that is not a repository → not_a_git_repo');
    ok((await GF.gitFacts(path.join(TMP, 'nope'), [])).reason === 'not_a_folder' && (await GF.gitFacts('relative/path', [])).reason === 'not_a_folder', 'a missing or relative folder → not_a_folder');
    ok(Object.keys((await GF.gitFacts(A, ['../etc/passwd', 'a/b', '..'])).files).length === 0, 'a name that is not a bare file name is skipped');
  }

  section('§2 — route facts');
  {
    const g = { ok: true, branch: 'main', commit: 'abc1234', fetchedAt: '2026-12-12T08:00:00Z', files: {
      ok: { present: true, tracked: true, uncommitted: false, untracked: false, unpushed: false, behind: false, lastCommitAt: '2026-12-12T07:00:00Z' },
      un: { present: true, tracked: true, uncommitted: true, untracked: false, unpushed: false, behind: false, lastCommitAt: null },
      ut: { present: true, tracked: false, uncommitted: false, untracked: true, unpushed: false, behind: false, lastCommitAt: null },
      up: { present: true, tracked: true, uncommitted: false, untracked: false, unpushed: true, behind: false, lastCommitAt: '2026-12-12T07:00:00Z' },
      be: { present: true, tracked: true, uncommitted: false, untracked: false, unpushed: false, behind: true, lastCommitAt: '2026-12-12T07:00:00Z' },
    } };
    const st = ['ok', 'un', 'ut', 'up', 'be'].map((n) => GF.fileRouteFact(g, n).state);
    ok(st.join() === 'ok,uncommitted,untracked,unpushed,behind', 'each case → its git state', st);
    const f = GF.fileRouteFact(g, 'ok');
    ok(f.route === 'git' && f.via === null && f.at === '2026-12-12T07:00:00Z' && f.detail.branch === 'main' && f.detail.fetchedAt && !('pulledAt' in f.detail), 'a RouteFact with WHEN = the last commit, branch, commit, fetch time (no pull time)', f);
    ok(GF.fileRouteFact({ ok: false }, 'AGENTS.md').route === 'here', 'not a repository: the file does not travel by git');
  }

  section('§3 — the guards (argv only, read-only, never the network)');
  {
    const calls = [];
    GF.__setGitRunnerForTest(async (file, args, opts) => { calls.push({ file, args, opts }); const { execFile } = await import('node:child_process'); return new Promise((res) => execFile(file, args, opts, (e, out) => res({ code: e ? (Number.isInteger(e.code) ? e.code : 1) : 0, stdout: String(out || '') }))); });
    const headBefore = readFileSync(path.join(A, '.git', 'FETCH_HEAD'), 'utf8');
    const refsBefore = git(A, 'for-each-ref');
    const idxBefore = statSync(path.join(A, '.git', 'index')).mtimeMs;
    writeFileSync(path.join(A, 'AGENTS.md'), '# agents v3\n');   // a dirty file: status would refresh the index without GIT_OPTIONAL_LOCKS=0
    await GF.gitFacts(A, ['CLAUDE.md', 'AGENTS.md']);
    GF.__setGitRunnerForTest(null);
    ok(calls.length > 5 && calls.every((c) => c.file === 'git' && Array.isArray(c.args) && c.args.every((a) => typeof a === 'string')), '★ every call is execFile("git", [argv…])', calls.length);
    // The subcommand: the first argument that is neither a global `-c k=v` nor an option.
    const subOf = (args) => { for (let i = 0; i < args.length; i++) { if (args[i] === '-c') { i++; continue; } if (!args[i].startsWith('-')) return { sub: args[i], rest: args.slice(i + 1) }; } return { sub: null, rest: [] }; };
    const subs = calls.map((c) => subOf(c.args));
    // v4.17.0 audit I F-2: the one `config` read lists filter drivers (to empty them before a `status`).
    const readOnly = (s) => GF.READ_ONLY_SUBCOMMANDS.includes(s.sub) || (s.sub === 'config' && JSON.stringify(s.rest) === JSON.stringify(['-z', '--get-regexp', '^filter\\.']));
    ok(subs.every(readOnly), '★ only read-only subcommands ran', [...new Set(subs.map((s) => s.sub))]);
    ok(!calls.some((c) => c.args.some((a) => /^(fetch|pull|push|remote|ls-remote|clone|commit|reset|checkout|update-index|gc)$/.test(a))), '★ never fetch / pull / push / a write', calls.map((c) => c.args.join(' ')).filter((x) => /fetch|pull|push/.test(x)));
    ok(!calls.some((c) => c.args.some((a) => /ORIG_HEAD|reflog|pull/i.test(a)) && !/FETCH_HEAD/.test(c.args.join(' '))), 'no command reads a "pull time" (git keeps none)');
    ok(calls.every((c) => c.opts && c.opts.env && c.opts.env.GIT_OPTIONAL_LOCKS === '0' && c.opts.env.GIT_TERMINAL_PROMPT === '0' && c.opts.timeout > 0), 'GIT_OPTIONAL_LOCKS=0, no prompt, a timeout');
    ok(readFileSync(path.join(A, '.git', 'FETCH_HEAD'), 'utf8') === headBefore && git(A, 'for-each-ref') === refsBefore, 'the clone is unchanged by the read (no fetch, no new ref)');
    ok(statSync(path.join(A, '.git', 'index')).mtimeMs === idxBefore, '★ the index was not refreshed by the read (no optional lock taken)');
    let threw = 0;
    try { await GF.gitRead(A, 'status'); } catch { threw++; }
    try { await GF.gitRead(A, ['fetch', 'origin']); } catch { threw++; }
    try { await GF.gitRead(A, ['pull']); } catch { threw++; }
    try { await GF.gitRead('relative', ['status']); } catch { threw++; }
    ok(threw === 4, '★ gitRead refuses a string, fetch, pull, and a relative folder', threw);
  }
  section('§4 — dates only for a caller that shows them (v4.21.0, the resource gate)');
  {
    const logs = [];
    const real = async (file, args, opts) => { if (args.includes('log')) logs.push(args); const { execFile } = await import('node:child_process'); return new Promise((res) => execFile(file, args, opts, (e, out) => res({ code: e ? (Number.isInteger(e.code) ? e.code : 1) : 0, stdout: String(out || '') }))); };
    GF.__setGitRunnerForTest(real);
    const g = await GF.gitFacts(B, ['CLAUDE.md', '.curator-project'], { dates: false });
    ok(g.ok && g.files['CLAUDE.md'].tracked === true && g.files['CLAUDE.md'].lastCommitAt === null && logs.length === 0, '★ dates: false — the same standing, no `git log` asked, no date', { logs: logs.length, f: g.files && g.files['CLAUDE.md'] });
    GF.__setGitRunnerForTest(real);   // a fresh cache: the control asks again from nothing
    const d = await GF.gitFacts(B, ['CLAUDE.md']);
    ok(d.ok && /Z$/.test(d.files['CLAUDE.md'].lastCommitAt || '') && logs.length === 1, 'control: by default the date is read, one `git log` per tracked file', logs.length);
    GF.__setGitRunnerForTest(null);
  }
} finally {
  GF.__setGitRunnerForTest(null);
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${fail ? '✗' : '✓'} test-git-facts: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
