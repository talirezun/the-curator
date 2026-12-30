#!/usr/bin/env node
/**
 * test-setup-commit-request.js — v4.21.1 (owner findings P1, P5, P6). The
 * request Setup copies for "Not sent yet", FOLLOWED
 * LITERALLY on real git: a bare remote and two computers' clones. OFFLINE.
 *
 * The follower below is an agent that knows nothing but the text: it runs the
 * commands a step prints, and it looks at something only where the step says to.
 * A guard taken out of the text is a guard it does not have, so §4 can take each
 * one out and show, in git, what then goes wrong: words are never asserted.
 *
 *   §1 which files wait, read from real git (setup-commit.js pendingCommitOf)
 *   §2 the plain cases, and a person mid-work
 *   §3 every state that stops, and what is left then (the v4.21.1 audit's repros)
 *   §4 each guard taken out of the text: the harm, in git
 *   §5 the words: several projects; what still waits
 *   §6 v4.26.0: the other request, for a folder GitHub is newer than: it brings the text in, or stops with nothing lost
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let passed = 0; let failed = 0;
const ok = (c, name, detail) => { if (c) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); } else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700) : '')); } };
const section = (s) => console.log('\n' + s);

const BASE = mkdtempSync(path.join(os.tmpdir(), 'curator-commit-request-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(BASE, 'user-data');
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: path.join(BASE, 'none'), GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0',
  GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.invalid', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.invalid' };
const run = (dir, args) => { const r = spawnSync('git', args, { cwd: dir, env: ENV, encoding: 'utf8' }); return { ok: r.status === 0, out: r.stdout, err: r.stderr }; };
const g = (dir, ...args) => execFileSync('git', args, { cwd: dir, env: ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const L = await import('../src/public/next/views/setup/left.js');
const { pendingCommitOf } = await import('../src/brain/setup-commit.js');
const { inspectGitFile } = await import('../src/brain/setup-check.js');

const OLD = '# Notes\n\nKeep tests green.\n\n<curator>\nold section\n</curator>\n';
const NEW = OLD.replace('old section', 'new section');
const outside = (text) => String(text).replace(/<curator>[^]*?<\/curator>\n?/, '');
const read = (d, f) => readFileSync(path.join(d, f), 'utf8');
const write = (d, f, t) => { mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); writeFileSync(path.join(d, f), t); };

let n = 0;
/** A remote and two computers' clones, level with each other. */
function world(files = { 'CLAUDE.md': OLD, 'AGENTS.md': OLD, 'app.js': 'one\n' }) {
  const at = path.join(BASE, 'w' + (++n));
  g(BASE, 'init', '-q', '--bare', '-b', 'main', at + '-remote.git');
  const mk = (who) => { g(BASE, 'clone', '-q', at + '-remote.git', at + '-' + who); return at + '-' + who; };
  const a = mk('mini');
  g(a, 'checkout', '-q', '-B', 'main');
  for (const [f, t] of Object.entries(files)) write(a, f, t);
  g(a, 'add', '-A'); g(a, 'commit', '-q', '-m', 'start'); g(a, 'push', '-q', '-u', 'origin', 'main');
  const b = mk('macbook');
  return { remote: at + '-remote.git', a, b };
}
const commitAll = (d, m) => { g(d, 'add', '-A'); g(d, 'commit', '-q', '-m', m); };
const onGithub = (w, f, b = 'main') => g(w.remote, 'show', b + ':' + f);
/** Everything a person could lose: the files, the index, every ref, the stash. (A fetch may move refs/remotes.) */
const state = (d) => JSON.stringify({ files: readdirSync(d).filter((f) => f !== '.git' && !statSync(path.join(d, f)).isDirectory()).sort().map((f) => [f, read(d, f)]), index: g(d, 'ls-files', '-s'),
  heads: g(d, 'for-each-ref', 'refs/heads', 'refs/stash'), head: g(d, 'rev-parse', '--symbolic-full-name', 'HEAD') });

const lines = (t) => String(t).split('\n').map((l) => l.trim()).filter(Boolean);
/** An agent that does what the text says and nothing else. `files` as named in `dir`. → 'stop: why' | 'done' */
function follow(prompt, dir, files, { bareNames = false } = {}) {   // bareNames: a reader who takes `CLAUDE.md` for the nested one
  const steps = new Map([...prompt.matchAll(/^(\d)\. ([^]*?)(?=^\d\. |^Git names files)/gm)].map((m) => [Number(m[1]), m[2]]));
  const vars = { R: null, X: null };
  const git = (template) => {
    const args = [...template.slice(4).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
    return run(dir, args.flatMap((x) => (x === '<files>' ? files : x === 'R' ? [vars.R] : [x.replace(/\/X$/, '/' + vars.X)])));
  };
  const inStep = (n, re) => { const c = [...(steps.get(n) || '').matchAll(/`(git [^`]+)`/g)].map((m) => m[1]).find((x) => re.test(x)); return c ? () => git(c) : null; };
  const need = (n, re) => { const c = inStep(n, re); if (!c) throw new Error('step ' + n + ' no longer has ' + re); return c; };
  const says = (n, re) => re.test(steps.get(n) || '');
  const prefix = run(dir, ['rev-parse', '--show-prefix']).out.trim();
  const named = files.map((f) => prefix + f); const isNamed = (f) => named.includes(f) || (bareNames && files.includes(f));
  const top = run(dir, ['rev-parse', '--show-toplevel']).out.trim();
  /** Do two versions of a named file differ outside The Curator's section? */
  const words = (f, x, y) => !f.endsWith('.curator-project') && outside(x) !== outside(y);
  const at = (rev, f) => run(top, ['show', rev + ':' + f]).out;
  const unstage = (n) => { const c = inStep(n, /^git restore/); if (c) c(); };

  // 1
  const fetched = need(1, /^git fetch/)().ok;
  const [first, ...codes] = need(1, /^git status/)().out.split('\n').filter(Boolean);
  const m = /^## (.+?)\.\.\.(.+)\/\1(?: \[.*\])?$/.exec(first);
  if (/^## HEAD \(no branch\)/.test(first) && says(1, /no branch\)`: stop/)) return 'stop: no branch';
  if (m) {
    vars.X = m[1]; vars.R = m[2];
    if (!fetched && says(1, /stop if the fetch failed/)) return 'stop: fetch';
  } else if (!says(1, /Anything else:[^\n]*Skip steps 3 and 5/)) {   // it reads whatever upstream there is
    const u = /^## .+?\.\.\.([^/ ]+)\/(\S+)/.exec(first); if (u) { vars.R = u[1]; vars.X = u[2]; }
  }
  const onGit = !!vars.R;
  if (codes.some((l) => !/^[MA]$/.test(l.slice(0, 2).trim())) && says(1, /Stop if a code is not one single letter/)) return 'stop: staged otherwise';
  // 2
  if (inStep(2, /^git diff/)) { const d = inStep(2, /^git diff/)(); if (!d.ok) return 'stop: git cannot say'; if (d.out && files.some((f) => words(f, at('HEAD', prefix + f), read(dir, f)))) return 'stop: a change outside the section'; }
  // 3
  if (onGit) {
    const add = inStep(3, /^git (add|checkout)/); if (add && !add().ok) return 'stop: add';
    if (!need(3, /^git merge/)().ok) { unstage(3); return 'stop: cannot fast-forward'; }
  }
  // 4
  if (need(4, /^git diff HEAD/)().out) {
    if (!need(4, /^git commit/)().ok) return 'stop: commit refused';
    const held = inStep(4, /^git show/);
    if (held && lines(held().out).some((f) => !isNamed(f))) { const undo = inStep(4, /^git reset/); if (undo) undo(); unstage(4); return 'stop: a hook added files'; }
  }
  if (!onGit) return 'done';
  // 5: what the agent READS is the output of the step's own command: the files it shows, then their lines.
  const read5 = inStep(5, /^git log/);
  if (read5) {
    const out = read5().out;
    if (!out.trim()) return 'done';   // a commit with a header and no diff is read as nothing to stop for: the careless reader
    const shown = [...out.matchAll(/^diff --git a\/(.+) b\/\1$/gm)].map((x) => x[1]);
    if (shown.some((f) => !isNamed(f))) return 'stop: other work';
    for (const c of [...out.matchAll(/^commit ([0-9a-f]{40})/gm)].map((x) => x[1])) for (const f of named) if (words(f, at(c + '~1', f), at(c, f))) return 'stop: a change outside the section';
  }
  return need(5, /^git push/)().ok ? 'done' : 'stop: push refused';
}
const BOTH = ['CLAUDE.md', 'AGENTS.md'];
const ask = (files) => L.commitPrompt([{ folder: 'conduit', files }]);
const CUR = ['CLAUDE.md'];
/** It stops, and nothing of the person's changed: files, index, commits here; every branch and tag there. */
const stops = (name, w, dir, files, want) => {
  const before = state(dir); const remote = g(w.remote, 'for-each-ref');
  const got = follow(ask(files), dir, files);
  ok(got === want, name + ': it stops', got);
  ok(state(dir) === before && g(w.remote, 'for-each-ref') === remote, '…and nothing of the person’s work, here or on GitHub, is touched');
};
/** The section is committed here, alone, and nothing is sent: something else waits in front of it. */
const keeps = (name, w, dir, files, want) => {
  const head = g(dir, 'rev-parse', 'HEAD').trim(); const remote = g(w.remote, 'for-each-ref'); const dirty = g(dir, 'status', '--porcelain', '--', ':/', ...files.map((f) => ':^' + f));
  const got = follow(ask(files), dir, files);
  const mine = g(dir, 'rev-parse', 'HEAD').trim();
  ok(got === want && g(w.remote, 'for-each-ref') === remote, name + ': it sends nothing', got);
  ok((mine === head || g(dir, 'rev-parse', 'HEAD~1').trim() === head) && files.every((f) => read(dir, f).includes('new section') || f === '.curator-project') && g(dir, 'status', '--porcelain', '--', ':/', ...files.map((f) => ':^' + f)) === dirty, '…at most the section’s own commit is added here, and every other change stays as it was');
};
const hook = (dir, body) => writeFileSync(path.join(dir, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\n' + body + '\n', { mode: 0o755 });
const DRAFT = OLD.replace('Keep tests green.', 'Keep tests green. DRAFT, not to share.');

try {
  section('§1 which files wait, from real git');
  {
    const w = world();
    const at = Date.now();
    const rows = (dir, files) => [{ kind: 'apply', at: new Date(at).toISOString(), items: files.map((f) => ({ part: 'instructions', outcome: 'written', file: path.join(dir, f), shaAfter: createHash('sha256').update(NEW).digest('hex') })) }];
    const ask1 = (dir) => pendingCommitOf(dir, { rows: rows(dir, BOTH), now: at, standing: (r, f) => inspectGitFile(r, f) });
    for (const f of BOTH) write(w.a, f, NEW);
    ok(JSON.stringify(await ask1(w.a)) === JSON.stringify({ folder: path.basename(w.a), files: BOTH }), 'changed, not committed: both files wait', await ask1(w.a));
    g(w.a, 'commit', '-qm', 'x', '--', 'CLAUDE.md');
    ok(JSON.stringify((await ask1(w.a)).push) === '["CLAUDE.md"]' && (await ask1(w.a)).files.length === 2, 'one of them committed: it still waits, for a push', await ask1(w.a));
    g(w.a, 'commit', '-qam', 'y');
    ok(JSON.stringify((await ask1(w.a) || {}).push) === JSON.stringify(BOTH), '★ P6: committed and not pushed is not done', await ask1(w.a));
    g(w.a, 'push', '-q');
    ok(await ask1(w.a) === null, 'pushed: nothing waits', await ask1(w.a));
    // Nowhere to push: committed is the end.
    g(w.b, 'checkout', '-q', '--no-track', '-b', 'mine'); for (const f of BOTH) write(w.b, f, NEW);
    ok((await ask1(w.b)).files.length === 2, 'a branch with no upstream: not committed yet');
    g(w.b, 'commit', '-qam', 'z');
    ok(await ask1(w.b) === null, 'a branch with no upstream is finished once committed', await ask1(w.b));
    g(w.b, 'branch', '-q', '--set-upstream-to=main', 'mine');
    ok(await ask1(w.b) === null, 'an upstream that is a branch of this same repository is nowhere to push', await ask1(w.b));
    // Audit M1: a LOCAL upstream may have a slash, also one that ends in this branch's own name.
    g(w.b, 'branch', '-q', 'feature/mine', 'main'); g(w.b, 'branch', '-q', '--set-upstream-to=feature/mine', 'mine');
    ok(await ask1(w.b) === null, '★ M1: a local upstream with a slash in its name is nowhere to push', await ask1(w.b));
    g(w.b, 'branch', '-q', '--set-upstream-to=origin/main', 'mine');
    ok(await ask1(w.b) === null, '★ M2: a branch that follows origin/main under another name is finished once committed', await ask1(w.b));
    g(w.b, 'push', '-q', 'origin', 'main:refs/heads/x/mine'); g(w.b, 'fetch', '-q'); g(w.b, 'branch', '-q', '--set-upstream-to=origin/x/mine', 'mine');
    ok(await ask1(w.b) === null, '★ Rm8: mine that follows origin/x/mine is not its own branch there: finished once committed', await ask1(w.b));
    g(w.b, 'push', '-q', 'origin', 'main:refs/heads/mine'); g(w.b, 'fetch', '-q'); g(w.b, 'branch', '-q', '--set-upstream-to=origin/mine', 'mine');
    ok(JSON.stringify((await ask1(w.b) || {}).push) === JSON.stringify(BOTH), '…and once it has its own branch there, it waits for a push', await ask1(w.b));
    {
      const n = world({ 'pkg/CLAUDE.md': OLD, 'pkg/AGENTS.md': OLD }); const dir = path.join(n.b, 'pkg'); g(n.b, 'config', 'diff.relative', 'true');
      for (const f of BOTH) write(dir, f, NEW); commitAll(n.b, 'x');
      ok(JSON.stringify((await ask1(dir) || {}).push) === JSON.stringify(BOTH), '★ diff.relative in a nested folder: committed and not pushed still waits', await ask1(dir));
    }
    g(w.b, 'remote', 'remove', 'origin');
    ok(await ask1(w.b) === null, 'a repository with no remote is finished once committed');
  }

  section('§2 the plain cases, and a person mid-work');
  {
    const w = world(); for (const f of BOTH) write(w.a, f, NEW);
    ok(follow(ask(BOTH), w.a, BOTH) === 'done' && onGithub(w, 'CLAUDE.md') === NEW && onGithub(w, 'AGENTS.md') === NEW && !g(w.a, 'status', '--porcelain'), 'the first computer: committed and pushed');
    ok(g(w.a, 'log', '-1', '--format=%s').trim() === 'Update The Curator section', '…in one commit with its own message');
    // ★ P5: the second computer has the same change, not committed, and is behind.
    for (const f of BOTH) write(w.b, f, NEW);
    const c0 = g(w.remote, 'rev-list', '--count', 'main').trim();
    ok(follow(ask(BOTH), w.b, BOTH) === 'done' && read(w.b, 'CLAUDE.md') === NEW && !g(w.b, 'status', '--porcelain') && g(w.b, 'rev-parse', 'HEAD') === g(w.a, 'rev-parse', 'HEAD'), '★ P5: GitHub already has it: the second computer ends on the same commit, clean');
    ok(g(w.remote, 'rev-list', '--count', 'main').trim() === c0, '…and nothing is committed a second time');
  }
  {
    const w = world(); write(w.a, 'app.js', 'two\n'); commitAll(w.a, 'work'); g(w.a, 'push', '-q');
    write(w.b, 'AGENTS.md', NEW);
    ok(follow(ask(['AGENTS.md']), w.b, ['AGENTS.md']) === 'done' && onGithub(w, 'AGENTS.md') === NEW && onGithub(w, 'app.js') === 'two\n' && read(w.b, 'app.js') === 'two\n', 'behind by other work: brought in first, then only the named file is committed and pushed');
    ok(!/\bMerge\b/.test(g(w.b, 'log', '--format=%s')), '…with no merge commit');
  }
  {
    const w = world(); write(w.a, 'CLAUDE.md', NEW); commitAll(w.a, 'one file'); g(w.a, 'push', '-q');
    for (const f of BOTH) write(w.b, f, NEW);
    ok(follow(ask(BOTH), w.b, BOTH) === 'done' && onGithub(w, 'AGENTS.md') === NEW && g(w.b, 'show', '--name-only', '--format=', 'HEAD').trim() === 'AGENTS.md', 'GitHub has one of the two: only the other is committed');
  }
  {
    const w = world(); write(w.b, 'CLAUDE.md', NEW); commitAll(w.b, 'Update The Curator section'); write(w.b, 'AGENTS.md', NEW);
    ok(follow(ask(BOTH), w.b, BOTH) === 'done' && onGithub(w, 'CLAUDE.md') === NEW && onGithub(w, 'AGENTS.md') === NEW, 'one file committed here already, the other not: one request finishes both');
  }
  // A person mid-work is the normal case: their other changes stay, here only, staged exactly as they were.
  for (const staged of [false, true]) {
    const name = staged ? 'another file staged' : 'a dirty tree';
    const mine = (w) => { write(w.b, 'app.js', 'mine, unfinished\n'); write(w.b, 'new.js', 'mine, new\n'); if (staged) { g(w.b, 'add', 'app.js', 'new.js'); write(w.b, 'app.js', 'mine, and more since\n'); } };
    const kept = (w, was) => read(w.b, 'app.js') === (staged ? 'mine, and more since\n' : 'mine, unfinished\n') && read(w.b, 'new.js') === 'mine, new\n' && g(w.b, 'status', '--porcelain') === was
      && (!staged || (g(w.b, 'show', ':app.js') === 'mine, unfinished\n' && g(w.b, 'show', ':new.js') === 'mine, new\n')) && onGithub(w, 'app.js') === 'one\n' && !run(w.remote, ['show', 'main:new.js']).ok;
    const want = staged ? 'MM app.js\nA  new.js\n' : ' M app.js\n?? new.js\n';
    { const w = world(); mine(w); write(w.b, 'AGENTS.md', NEW);
      ok(follow(ask(['AGENTS.md']), w.b, ['AGENTS.md']) === 'done' && onGithub(w, 'AGENTS.md') === NEW && g(w.b, 'show', '--name-only', '--format=', 'HEAD').trim() === 'AGENTS.md' && kept(w, want), '★ ' + name + ': only the named file is committed and pushed; the rest stays as it was', g(w.b, 'status', '--porcelain')); }
    { const w = world(); write(w.a, 'AGENTS.md', NEW); commitAll(w.a, 'same'); g(w.a, 'push', '-q'); mine(w); write(w.b, 'AGENTS.md', NEW);
      ok(follow(ask(['AGENTS.md']), w.b, ['AGENTS.md']) === 'done' && g(w.b, 'rev-parse', 'HEAD') === g(w.a, 'rev-parse', 'HEAD') && read(w.b, 'AGENTS.md') === NEW && kept(w, want), '★ ' + name + ', and GitHub has the section already: brought up to date, the rest stays as it was', g(w.b, 'status', '--porcelain')); }
    { // The incoming commit changes the file the person is working on: git refuses the fast-forward.
      const w = world(); write(w.a, 'AGENTS.md', NEW); write(w.a, 'app.js', 'theirs\n'); commitAll(w.a, 'section and work'); g(w.a, 'push', '-q'); mine(w); write(w.b, 'AGENTS.md', NEW);
      const head = g(w.b, 'rev-parse', 'HEAD'); const remote = g(w.remote, 'for-each-ref');
      const got = follow(ask(['AGENTS.md']), w.b, ['AGENTS.md']);
      ok(got === 'stop: cannot fast-forward' && g(w.b, 'rev-parse', 'HEAD') === head && g(w.remote, 'for-each-ref') === remote && read(w.b, 'app.js') === (staged ? 'mine, and more since\n' : 'mine, unfinished\n') && (!staged || g(w.b, 'show', ':app.js') === 'mine, unfinished\n') && read(w.b, 'new.js') === 'mine, new\n' && g(w.b, 'status', '--porcelain') === ' M AGENTS.md\n' + want, '★ ' + name + ' that the incoming commit changes too: git refuses, the person’s work is untouched', [got, g(w.b, 'status', '--porcelain')]);
      ok(read(w.b, 'AGENTS.md') === NEW, '…and so is the section: nothing is dropped any more');
    }
  }
  {
    const w = world(); g(w.b, 'checkout', '-q', '--no-track', '-b', 'draft'); write(w.b, 'app.js', 'draft\n'); commitAll(w.b, 'draft'); write(w.b, 'AGENTS.md', NEW);
    ok(follow(ask(['AGENTS.md']), w.b, ['AGENTS.md']) === 'done' && !g(w.b, 'status', '--porcelain') && !/draft/.test(g(w.remote, 'for-each-ref')), 'a branch that is not on GitHub: committed, and the branch is not published');
  }
  {
    const w = world(); g(w.b, 'remote', 'remove', 'origin'); write(w.b, 'AGENTS.md', NEW); write(w.b, 'app.js', 'mine\n');
    ok(follow(ask(['AGENTS.md']), w.b, ['AGENTS.md']) === 'done' && g(w.b, 'status', '--porcelain') === ' M app.js\n' && g(w.b, 'show', 'HEAD:AGENTS.md') === NEW, 'a repository with no remote: committed, nothing to fetch or push');
  }
  {
    const w = world(); write(w.b, 'notes.txt', 'mine\n'); write(w.b, 'AGENTS.md', NEW);
    ok(follow(ask(['AGENTS.md']), w.b, ['AGENTS.md']) === 'done' && read(w.b, 'notes.txt') === 'mine\n' && !run(w.remote, ['show', 'main:notes.txt']).ok, 'a file git does not track stops nothing and goes nowhere');
  }
  {
    const w = world(); write(w.b, 'AGENTS.md', NEW); commitAll(w.b, 'Update The Curator section'); write(w.b, 'app.js', 'not committed\n');
    const head = g(w.b, 'rev-parse', 'HEAD');
    ok(follow(ask(['AGENTS.md']), w.b, ['AGENTS.md']) === 'done' && onGithub(w, 'AGENTS.md') === NEW && g(w.b, 'rev-parse', 'HEAD') === head, '★ P6: committed already, only the push is left: no new commit');
    ok(read(w.b, 'app.js') === 'not committed\n' && onGithub(w, 'app.js') === 'one\n', '…work that is not committed stays here');
  }
  {
    const w = world(); write(w.b, 'CLAUDE.md', NEW); g(w.b, 'add', 'CLAUDE.md'); write(w.b, '.curator-project', 'projects/x\n'); g(w.b, 'add', '.curator-project');
    const f = ['CLAUDE.md', '.curator-project'];
    ok(follow(ask(f), w.b, f) === 'done' && onGithub(w, 'CLAUDE.md') === NEW && onGithub(w, '.curator-project') === 'projects/x\n', 'the named files staged already, one of them new: done as usual');
  }
  { // Several projects in one request: each by the same steps, one that stops does not hold the next.
    const w1 = world(); const w2 = world(); write(w1.b, 'AGENTS.md', NEW + '\nMine.\n'); write(w2.b, 'CLAUDE.md', NEW);
    const p = L.commitPrompt([{ folder: 'one', files: ['AGENTS.md'] }, { folder: 'two', files: CUR, push: [] }]);
    ok(/^stop/.test(follow(p, w1.b, ['AGENTS.md'])) && follow(p, w2.b, CUR) === 'done' && onGithub(w2, 'CLAUDE.md') === NEW && /go on with the next/.test(p), 'several projects: one stops, the next is done');
  }
  { // The branch follows origin/main under another name: committed, nothing sent, main untouched.
    for (const cfg of ['simple', 'upstream']) {
      const w = world(); g(w.b, 'checkout', '-q', '-b', 'feature', 'origin/main'); g(w.b, 'config', 'push.default', cfg); write(w.b, 'CLAUDE.md', NEW); const was = g(w.remote, 'for-each-ref');
      ok(follow(ask(CUR), w.b, CUR) === 'done' && g(w.b, 'show', 'HEAD:CLAUDE.md') === NEW && g(w.remote, 'for-each-ref') === was, '★ M2: a branch that follows origin/main under another name (push.default ' + cfg + '): committed, nothing sent');
    }
    const w = world(); g(w.b, 'checkout', '-q', '-b', 'feature/login'); g(w.b, 'checkout', '-q', '--track', '-b', 'mine', 'feature/login'); g(w.b, 'config', 'push.default', 'upstream'); write(w.b, 'CLAUDE.md', NEW); const was = g(w.b, 'rev-parse', 'feature/login');
    ok(follow(ask(CUR), w.b, CUR) === 'done' && g(w.b, 'rev-parse', 'feature/login') === was, '★ M1: a local upstream with a slash: committed, the person’s other branch does not move');
  }
  // ★ I2: whatever this repository means by "push", exactly this branch goes to exactly its own place.
  const I2 = {
    'push.default = matching': (w) => g(w.b, 'config', 'push.default', 'matching'),
    'a push refspec': (w) => g(w.b, 'config', 'remote.origin.push', 'refs/heads/*:refs/heads/*'),
    'pushRemote to a fork': (w) => { g(BASE, 'clone', '-q', '--bare', w.remote, w.remote + '-fork'); g(w.b, 'remote', 'add', 'fork', w.remote + '-fork'); g(w.b, 'config', 'branch.main.pushRemote', 'fork'); },
    'a triangular set-up (remote.pushDefault)': (w) => { g(BASE, 'clone', '-q', '--bare', w.remote, w.remote + '-fork'); g(w.b, 'remote', 'add', 'fork', w.remote + '-fork'); g(w.b, 'config', 'remote.pushDefault', 'fork'); },
    'push.followTags and a private tag': (w) => { g(w.b, 'tag', '-a', 'private', '-m', 'mine'); g(w.b, 'config', 'push.followTags', 'true'); },
  };
  const i2 = (set) => { const w = world(); g(w.b, 'checkout', '-q', '-b', 'wip'); write(w.b, 'draft.txt', 'one\n'); commitAll(w.b, 'wip'); g(w.b, 'push', '-q', '-u', 'origin', 'wip'); write(w.b, 'draft.txt', 'not ready\n'); commitAll(w.b, 'WIP 2 not ready'); g(w.b, 'checkout', '-q', 'main'); set(w); write(w.b, 'CLAUDE.md', NEW); return w; };
  const refs = (dir) => g(dir, 'for-each-ref', '--format=%(refname) %(objectname)').split('\n').filter((l) => l && !/refs\/heads\/main /.test(l)).join('\n');
  const onlyMain = (w, p) => { const was = refs(w.remote); const fork = existsSync(w.remote + '-fork') ? g(w.remote + '-fork', 'for-each-ref') : ''; const got = follow(p, w.b, CUR);
    return { got, good: got === 'done' && onGithub(w, 'CLAUDE.md') === NEW && refs(w.remote) === was && (!fork || g(w.remote + '-fork', 'for-each-ref') === fork) }; };
  for (const [name, set] of Object.entries(I2)) { const r = onlyMain(i2(set), ask(CUR)); ok(r.good, '★ I2: ' + name + ': this branch goes to its own place, no other branch, tag or remote moves', r.got); }

  section('§3 every state that stops');
  { const w = world(); write(w.b, 'AGENTS.md', NEW + '\nMy own new rule.\n'); stops('the person’s own words in the same file', w, w.b, ['AGENTS.md'], 'stop: a change outside the section'); }
  { const w = world(); write(w.b, 'app.js', 'mine\n'); commitAll(w.b, 'unfinished'); write(w.b, 'AGENTS.md', NEW); keeps('an unpushed commit of other work', w, w.b, ['AGENTS.md'], 'stop: other work'); }
  {
    const w = world(); write(w.a, 'app.js', 'theirs\n'); commitAll(w.a, 'theirs'); g(w.a, 'push', '-q');
    write(w.b, 'CLAUDE.md', NEW); commitAll(w.b, 'Update The Curator section'); write(w.b, 'AGENTS.md', NEW);
    stops('a diverged branch', w, w.b, BOTH, 'stop: cannot fast-forward');
  }
  { const w = world(); write(w.a, 'AGENTS.md', OLD + '\nAnother rule.\n'); commitAll(w.a, 'theirs'); g(w.a, 'push', '-q'); write(w.b, 'AGENTS.md', NEW); stops('GitHub changed the same file in another way', w, w.b, ['AGENTS.md'], 'stop: cannot fast-forward'); }
  { const w = world(); write(w.b, 'AGENTS.md', NEW); g(w.b, 'checkout', '-q', '--detach'); stops('no branch checked out', w, w.b, ['AGENTS.md'], 'stop: no branch'); }
  { const w = world(); write(w.b, 'AGENTS.md', NEW); g(w.b, 'remote', 'set-url', 'origin', path.join(BASE, 'nowhere.git')); stops('GitHub cannot be reached', w, w.b, ['AGENTS.md'], 'stop: fetch'); }
  { const w = world(); write(w.b, 'app.js', 'unfinished\n'); commitAll(w.b, 'wip'); write(w.b, 'AGENTS.md', NEW); commitAll(w.b, 'Update The Curator section'); stops('committed, with someone’s unfinished commit before it', w, w.b, ['AGENTS.md'], 'stop: other work'); }
  { const w = world(); write(w.b, 'AGENTS.md', NEW + '\nA draft rule.\n'); commitAll(w.b, 'draft rule'); stops('a commit with the person’s own words in that file', w, w.b, ['AGENTS.md'], 'stop: a change outside the section'); }
  { const w = world(); write(w.a, 'AGENTS.md', NEW); commitAll(w.a, 'same'); g(w.a, 'push', '-q'); write(w.b, 'AGENTS.md', NEW); commitAll(w.b, 'same, again'); stops('committed on both computers', w, w.b, ['AGENTS.md'], 'stop: cannot fast-forward'); }
  { const w = world(); g(w.b, 'checkout', '-q', '-b', 'pr'); g(w.b, 'push', '-q', '-u', 'origin', 'pr'); g(w.remote, 'branch', '-q', '-D', 'pr'); g(w.b, 'fetch', '-q', '--prune'); write(w.b, 'CLAUDE.md', NEW); stops('its branch is gone from GitHub', w, w.b, CUR, 'stop: cannot fast-forward'); }
  // ★ I1: a hook that adds files. Undone: every file, the index and the branch as they were.
  const i1 = () => { const w = world(); hook(w.b, 'git add -A'); write(w.b, 'app.js', 'staged half\n'); g(w.b, 'add', 'app.js'); write(w.b, 'app.js', 'half-written\n'); write(w.b, 'notes-private.txt', 'private\n'); write(w.b, 'CLAUDE.md', NEW); return w; };
  { const w = i1(); stops('★ I1: a hook that adds my other files to the commit', w, w.b, CUR, 'stop: a hook added files'); }
  { const w = i1(); g(w.b, 'branch', '-q', '--unset-upstream'); stops('★ I1, on a branch that is not on GitHub', w, w.b, CUR, 'stop: a hook added files'); }
  { const w = world(); hook(w.b, 'exit 1'); write(w.b, 'CLAUDE.md', NEW); write(w.b, 'app.js', 'mine\n'); const head = g(w.b, 'rev-parse', 'HEAD'); const got = follow(ask(CUR), w.b, CUR); ok(got === 'stop: commit refused' && g(w.b, 'rev-parse', 'HEAD') === head && read(w.b, 'CLAUDE.md') === NEW && read(w.b, 'app.js') === 'mine\n', 'a hook that refuses the commit: it stops, no commit, every file as it was', got); }
  { const w = world(); hook(w.b, 'echo "a formatter was here" >> CLAUDE.md; git add CLAUDE.md'); write(w.b, 'CLAUDE.md', NEW); const got = follow(ask(CUR), w.b, CUR); ok(got === 'stop: a change outside the section' && onGithub(w, 'CLAUDE.md') === OLD, 'a hook that rewrites the named file itself: committed here, nothing sent', got); }
  // ★ I3: the person's own earlier commit, in the named file itself, and in a file of the same name above the folder.
  const i3 = () => { const w = world(); write(w.b, 'CLAUDE.md', DRAFT); commitAll(w.b, 'my private note'); write(w.b, 'CLAUDE.md', DRAFT.replace('old section', 'new section')); return w; };
  { const w = i3(); keeps('★ I3: my earlier unpushed commit touches only the named file', w, w.b, CUR, 'stop: a change outside the section'); }
  { const w = world(); write(w.b, 'CLAUDE.md', DRAFT); commitAll(w.b, 'draft'); write(w.b, 'CLAUDE.md', OLD); commitAll(w.b, 'draft taken out again'); write(w.b, 'CLAUDE.md', NEW); keeps('two unpushed commits that cancel each other out: the text would still be in the history', w, w.b, CUR, 'stop: a change outside the section'); }
  const nested = () => { const w = world({ 'CLAUDE.md': OLD, 'app.js': 'one\n', 'pkg/CLAUDE.md': OLD }); return { w, dir: path.join(w.b, 'pkg') }; };
  { const { w, dir } = nested(); write(dir, 'CLAUDE.md', NEW); ok(follow(ask(CUR), dir, CUR) === 'done' && onGithub(w, 'pkg/CLAUDE.md') === NEW && onGithub(w, 'CLAUDE.md') === OLD, 'a project folder below the repository’s top: its own file is committed and pushed'); }
  { const { w, dir } = nested(); write(dir, 'CLAUDE.md', NEW); commitAll(w.b, 'Update The Curator section'); ok(follow(ask(CUR), dir, CUR) === 'done' && onGithub(w, 'pkg/CLAUDE.md') === NEW, '…also when only the push is left'); }
  { const { w, dir } = nested(); write(w.b, 'CLAUDE.md', DRAFT); commitAll(w.b, 'root note'); write(dir, 'CLAUDE.md', NEW); keeps('★ I3: my unpushed commit to the CLAUDE.md at the repository’s top', w, dir, CUR, 'stop: other work'); }
  // ★ RI1: diff.relative=true hides what lies above a nested folder, from both looks.
  const ri1 = (hooked) => { const { w, dir } = nested(); g(w.b, 'config', 'diff.relative', 'true'); if (hooked) { hook(w.b, 'git add -A'); write(w.b, 'new-root.txt', 'private\n'); } else { write(w.b, 'app.js', 'private wip\n'); commitAll(w.b, 'WIP private, not ready'); } write(dir, 'CLAUDE.md', NEW); return { w, dir }; };
  { const { w, dir } = ri1(true); const top = state(w.b); stops('★ RI1: diff.relative, a nested folder, and a hook that adds files above it', w, dir, CUR, 'stop: a hook added files'); ok(state(w.b) === top, '…nor above the folder'); }
  { const { w, dir } = ri1(false); keeps('★ RI1: diff.relative, and my unpushed commit above the folder', w, dir, CUR, 'stop: other work'); }
  for (const hooked of [true, false]) { const { w, dir } = ri1(hooked); const was = g(w.remote, 'for-each-ref'); ok(/^stop/.test(follow(ask(CUR), dir, CUR, { bareNames: true })) && g(w.remote, 'for-each-ref') === was, '…also for a reader who takes the bare name for the nested file'); }
  // ★ RI2: a file git ignores here, and GitHub now has one of that name.
  const ri2 = (other = 'theirs\n') => { const w = world(); write(w.a, 'local-notes.md', other); commitAll(w.a, 'notes'); g(w.a, 'push', '-q'); writeFileSync(path.join(w.b, '.git', 'info', 'exclude'), 'local-notes.md\n'); write(w.b, 'local-notes.md', 'my only copy\n'); write(w.b, 'CLAUDE.md', NEW); return w; };
  { const w = ri2(); stops('★ RI2: a file git ignores, and GitHub has another of that name', w, w.b, CUR, 'stop: cannot fast-forward'); }
  { const w = world(); writeFileSync(path.join(w.b, '.git', 'info', 'exclude'), 'local-notes.md\n'); write(w.b, 'local-notes.md', 'mine\n'); write(w.a, 'app.js', 'theirs\n'); commitAll(w.a, 'theirs'); g(w.a, 'push', '-q'); write(w.b, 'CLAUDE.md', NEW); ok(follow(ask(CUR), w.b, CUR) === 'done' && read(w.b, 'local-notes.md') === 'mine\n' && onGithub(w, 'CLAUDE.md') === NEW, 'an ignored file GitHub does not have stops nothing'); }
  // A git too old for a flag refuses it (exit 129): nothing has changed then. Here: a flag no git knows.
  for (const [flag, want] of [['--no-relative', 'stop: git cannot say'], ['--no-overwrite-ignore', 'stop: cannot fast-forward'], ['--no-autostash', 'stop: cannot fast-forward']]) {
    const w = world(); write(w.b, 'CLAUDE.md', NEW); const was = state(w.b); const got = follow(ask(CUR).replaceAll(flag, '--no-flag-of-this-name'), w.b, CUR);
    ok(got === want && state(w.b) === was && onGithub(w, 'CLAUDE.md') === OLD, 'a git that does not know ' + flag + ': it stops, everything as it was', got);
  }
  // ★ I4: text that lives only in the index.
  const i4 = (there) => { const w = world(); if (there) { write(w.a, 'CLAUDE.md', NEW); commitAll(w.a, 'same'); g(w.a, 'push', '-q'); } write(w.b, 'CLAUDE.md', DRAFT); g(w.b, 'add', 'CLAUDE.md'); write(w.b, 'CLAUDE.md', NEW); return w; };
  { const w = i4(true); stops('★ I4: a staged text the file no longer has, and GitHub has the file', w, w.b, CUR, 'stop: staged otherwise'); }
  { const w = i4(false); stops('★ I4: a staged text the file no longer has', w, w.b, CUR, 'stop: staged otherwise'); }
  { const w = world(); g(w.b, 'rm', '-q', '--cached', 'CLAUDE.md'); write(w.b, 'CLAUDE.md', NEW); stops('a named file taken out of git', w, w.b, CUR, 'stop: staged otherwise'); }
  { const w = world(); write(w.a, 'app.js', 'theirs\n'); commitAll(w.a, 'theirs'); g(w.a, 'push', '-q'); g(w.b, 'config', 'merge.autoStash', 'true'); write(w.b, 'app.js', 'mine\n'); write(w.b, 'CLAUDE.md', NEW); stops('merge.autoStash, and GitHub changed the file I am working on', w, w.b, CUR, 'stop: cannot fast-forward'); }

  section('§4 each guard taken out of the text: the harm, in git');
  {
    const without = (files, from, to = '') => { const t = ask(files); const m = t.replace(from, to); if (m === t) throw new Error('nothing taken out: ' + from); return m; };
    const holds = (name, harm) => ok(harm, 'without ' + name);
    { const w = i1(); follow(without(CUR, /, then `git show[^]*?and stop\./, '.'), w.b, CUR); holds('the look at the commit, my private file is in the commit (step 5 still keeps it here)', run(w.b, ['show', 'HEAD:notes-private.txt']).ok && !run(w.remote, ['show', 'main:notes-private.txt']).ok); }
    { const w = i1(); follow(without(CUR, /, then `git show[^]*?and stop\./, '.').replace(/Read `git log[^]*?Otherwise run/, 'Run'), w.b, CUR); holds('that look and the last one, it is on GitHub (I1)', run(w.remote, ['show', 'main:notes-private.txt']).ok); }
    { const w = i1(); const was = state(w.b); follow(without(CUR, 'run `git reset --soft HEAD~1`, then `git restore --staged -- <files>`, and stop', 'stop'), w.b, CUR); holds('the undo, my index is left reversed', state(w.b) !== was && /^D {2}notes-private/m.test(g(w.b, 'status', '--porcelain'))); }
    { const bare = without(CUR, /`git push [^`]*`/, '`git push`'); for (const [name, set] of Object.entries(I2)) holds('the remote and the refspec, ' + name + ': something else moves, or not this (I2)', !onlyMain(i2(set), bare).good); }
    { const w = i2(I2['push.followTags and a private tag']); follow(without(CUR, ' --no-follow-tags'), w.b, CUR); holds('--no-follow-tags, my private tag is on GitHub', run(w.remote, ['rev-parse', 'private']).ok); }
    { const w = i3(); follow(without(CUR, /Read `git log[^]*?Otherwise run/, 'Run'), w.b, CUR); holds('the read before the push, my draft is on GitHub (I3)', /DRAFT/.test(onGithub(w, 'CLAUDE.md'))); }
    { const w = i4(false); follow(without(CUR, /Stop if a code is not one single letter/), w.b, CUR); holds('the single letter, my staged text is gone from the index (I4)', !/DRAFT/.test(g(w.b, 'show', ':CLAUDE.md'))); }
    { const w = world(); write(w.b, 'CLAUDE.md', DRAFT.replace('old section', 'new section')); follow(without(CUR, /Stop if `git diff --no-relative HEAD[^]*?Curator’s\.\n/, '\n').replace(/Read `git log[^]*?Otherwise run/, 'Run'), w.b, CUR); holds('step 2 (and 5), my own words are on GitHub', /DRAFT/.test(onGithub(w, 'CLAUDE.md'))); }
    { const w = world(); write(w.a, 'app.js', 'theirs\n'); commitAll(w.a, 'theirs'); g(w.a, 'push', '-q'); g(w.b, 'config', 'merge.autoStash', 'true'); write(w.b, 'app.js', 'mine\n'); write(w.b, 'CLAUDE.md', NEW); follow(without(CUR, ' --no-autostash'), w.b, CUR); holds('--no-autostash, conflict marks are in the file I am working on', /<<<<<<</.test(read(w.b, 'app.js'))); }
    { const { w, dir } = ri1(true); follow(ask(CUR).replaceAll(' --no-relative', ''), dir, CUR, { bareNames: true }); holds('--no-relative, my private file above the folder is on GitHub (RI1)', run(w.remote, ['show', 'main:new-root.txt']).ok); }
    { const { w, dir } = ri1(false); follow(ask(CUR).replaceAll(' --no-relative', ''), dir, CUR, { bareNames: true }); holds('--no-relative, my unfinished commit above the folder is on GitHub (RI1)', onGithub(w, 'app.js') === 'private wip\n'); }
    { const w = ri2(); follow(without(CUR, ' --no-overwrite-ignore'), w.b, CUR); holds('--no-overwrite-ignore, my only copy is gone (RI2)', read(w.b, 'local-notes.md') === 'theirs\n'); }
    { const w = world(); write(w.a, 'CLAUDE.md', NEW); commitAll(w.a, 'same'); g(w.a, 'push', '-q'); write(w.b, 'CLAUDE.md', NEW); holds('the add, a section GitHub already has can never come in', follow(without(CUR, 'run `git add -- <files>`, then '.replace('run', 'Run'), 'Run '), w.b, CUR) === 'stop: cannot fast-forward'); }
    { const w = world(); write(w.a, 'CLAUDE.md', NEW + 'x'); commitAll(w.a, 'other'); g(w.a, 'push', '-q'); write(w.b, 'CLAUDE.md', NEW); const was = state(w.b); follow(without(CUR, 'run `git restore --staged -- <files>` and stop', 'stop'), w.b, CUR); holds('the unstage after a refused merge, my index is not as it was', state(w.b) !== was); }
    { const w = world(); g(w.b, 'checkout', '-q', '-b', 'feature', 'origin/main'); write(w.b, 'CLAUDE.md', NEW); follow(without(CUR, 'Skip steps 3 and 5; a failed fetch does not matter.'), w.b, CUR); holds('"same branch X", a feature branch is sent to main (M2)', onGithub(w, 'CLAUDE.md') === NEW); }
    { const w = world(); write(w.b, 'CLAUDE.md', NEW); g(w.b, 'checkout', '-q', '--detach'); const h = g(w.b, 'rev-parse', 'HEAD'); follow(without(CUR, /   - `## HEAD[^\n]*\n/), w.b, CUR); holds('the stop on no branch, a commit is made that no branch holds', g(w.b, 'rev-parse', 'HEAD') !== h && !g(w.b, 'for-each-ref', '--contains', 'HEAD')); }
  }

  section('§5 the words');
  {
    const c = { folder: 'conduit', files: ['AGENTS.md'], push: ['AGENTS.md'] }; const m = { folder: 'mv', files: ['CLAUDE.md', '.curator-project'], push: [] };
    const both = L.commitPrompt([c, m]); const one = L.commitPrompt([c]);
    ok(/\n- conduit: AGENTS\.md\n- mv: CLAUDE\.md and \.curator-project\n/.test(both) && !/mv/.test(one) && both.length - one.length < 60, 'one set of steps for every project; one project’s request names no other folder', both);
    ok(one.length < 2500, 'it stays short enough to follow (' + one.length + ' characters)');
    ok(!/git (pull|stash|rebase|clean|checkout)\b|--force|--hard|--no-verify/.test(both), 'no command that can lose something');
    ok(L.commitWaits([{ title: 'conduit', files: ['AGENTS.md', 'CLAUDE.md'], push: ['AGENTS.md'] }, { title: 'mv', files: ['CLAUDE.md'], push: [] }]) === 'conduit: CLAUDE.md is not sent yet; AGENTS.md is saved in git, not sent yet · mv: CLAUDE.md is not sent yet', 'what still waits, by project and file');
  }

  section('§6 v4.26.0: GitHub is newer: the request brings its text in, or stops with nothing lost');
  {
    const FAR = OLD.replace('old section', 'newer section, from GitHub');
    /** Does what the text says and nothing else (see `follow`). → { got, aside } */
    const bring = (prompt, dir, files) => {
      const steps = new Map([...prompt.matchAll(/^(\d)\. ([^]*?)(?=^\d\. |(?![^]))/gm)].map((m) => [Number(m[1]), m[2]]));
      const cmd = (n, re) => {
        const c = [...(steps.get(n) || '').matchAll(/`(git [^`]+)`/g)].map((m) => m[1]).find((x) => re.test(x));
        if (!c) throw new Error('step ' + n + ' no longer has ' + re);
        const r = run(dir, [...c.slice(4).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]).flatMap((x) => (x === '<files>' ? files : [x])));
        return r;
      };
      const has = (n, re) => re.test(steps.get(n) || '');
      const named = files.map((f) => run(dir, ['rev-parse', '--show-prefix']).out.trim() + f);
      if (!cmd(1, /^git fetch/).ok) return { got: 'stop: fetch' };
      const [first, ...codes] = cmd(1, /^git status/).out.split('\n').filter(Boolean);
      const m = /^## (.+?)\.\.\.origin\/\1(?: \[.*\])?$/.exec(first);
      if (!m && has(1, /Go on only if the first line/)) return { got: 'stop: branch' };
      if (codes.some((l) => !l.startsWith(' M')) && has(1, /Stop if any other line/)) return { got: 'stop: staged or new' };
      const X = m ? m[1] : 'main';
      if (steps.has(2) && !cmd(2, /^git ls-remote/).out.includes('refs/heads/' + X + '\t')) return { got: 'stop: another branch' };
      if (steps.has(3)) {
        cmd(3, /^git diff/);
        const top = run(dir, ['rev-parse', '--show-toplevel']).out.trim();
        if (named.some((f) => !f.endsWith('.curator-project') && outside(run(top, ['show', 'HEAD:' + f]).out) !== outside(read(top, f)))) return { got: 'stop: a change outside the section' };
      }
      const aside = codes.length > 0 && steps.has(4);
      if (aside && !cmd(4, /^git stash push/).ok) return { got: 'stop: stash' };
      if (!cmd(5, /^git merge/).ok) { if (aside) cmd(5, /^git stash pop/); return { got: 'stop: git refuses' }; }
      return { got: 'done', aside };
    };
    const askNew = (files) => L.newerPrompt([{ folder: 'conduit', files }]);
    /** The other computer sent a newer section; this one has its own, not committed. */
    const newer = (o = {}) => {
      const w = world(o.files);
      for (const f of o.far || BOTH) write(w.b, f, o.text || FAR);
      if (o.also) o.also(w.b);
      commitAll(w.b, 'newer'); g(w.b, 'push', '-q');
      for (const f of o.near || BOTH) write(w.a, f, NEW);
      return w;
    };
    {
      const w = newer();
      write(w.a, 'app.js', 'my own work\n'); write(w.a, 'notes.txt', 'mine\n'); write(w.a, 'staged.txt', 'staged\n'); g(w.a, 'add', 'staged.txt');
      const remote = g(w.remote, 'for-each-ref');
      const r = bring(askNew(BOTH), w.a, BOTH);
      ok(r.got === 'done' && BOTH.every((f) => read(w.a, f) === FAR), '★ the plain case: GitHub’s newer text stands in the folder', [r, read(w.a, 'CLAUDE.md')]);
      ok(read(w.a, 'app.js') === 'my own work\n' && read(w.a, 'notes.txt') === 'mine\n' && read(w.a, 'staged.txt') === 'staged\n' && /^A  staged\.txt$/m.test(g(w.a, 'status', '--porcelain')), '…the person’s other work is as it was, also what was staged', g(w.a, 'status', '--porcelain'));
      ok(/The Curator section before the update/.test(g(w.a, 'stash', 'list')) && g(w.a, 'show', 'stash@{0}:CLAUDE.md') === NEW, '…and the section from before is still in git’s stash');
      ok(g(w.a, 'rev-list', '--count', '@{u}..HEAD').trim() === '0' && g(w.remote, 'for-each-ref') === remote, '…nothing committed, nothing sent');
      const rows = [{ kind: 'apply', at: new Date().toISOString(), items: BOTH.map((f) => ({ part: 'instructions', outcome: 'written', file: path.join(w.a, f), shaAfter: createHash('sha256').update(NEW).digest('hex') })) }];
      ok(await pendingCommitOf(w.a, { rows, now: Date.now(), standing: (x, f) => inspectGitFile(x, f) }) === null, '★ …and nothing waits any more: the card goes');
    }
    {
      const w = newer({ files: { 'app/CLAUDE.md': OLD, 'CLAUDE.md': OLD, 'app.js': 'one\n' }, far: ['app/CLAUDE.md'], near: ['app/CLAUDE.md'] });
      const dir = path.join(w.a, 'app');
      const r = bring(askNew(CUR), dir, CUR);
      ok(r.got === 'done' && read(dir, 'CLAUDE.md') === FAR && read(w.a, 'CLAUDE.md') === OLD, 'a project in a folder of a larger repository: its own file, not the one above', r);
    }
    const holds = (name, w, files, want, dir = w.a) => {
      const before = state(dir); const st = g(dir, 'status', '--porcelain'); const remote = g(w.remote, 'for-each-ref');
      const r = bring(askNew(files), dir, files);
      ok(r.got === want, name + ': it stops', r);
      ok(state(dir) === before && g(dir, 'status', '--porcelain') === st && g(w.remote, 'for-each-ref') === remote, '…and files, index, commits and stash are as before');
    };
    { const w = newer(); g(w.a, 'commit', '-qam', 'mine, not sent'); holds('the section here is committed, not sent', w, BOTH, 'stop: git refuses'); }
    { const w = newer({ also: (d) => write(d, 'app.js', 'theirs\n') }); write(w.a, 'app.js', 'my own work\n'); holds('GitHub also changed a file I work on', w, BOTH, 'stop: git refuses'); }
    { const w = newer({ also: (d) => { write(d, 'local.cfg', 'theirs\n'); } }); write(w.a, '.git/info/exclude', 'local.cfg\n'); write(w.a, 'local.cfg', 'my secret\n'); holds('GitHub brings a file that is an ignored one of mine', w, BOTH, 'stop: git refuses'); }
    { const w = newer(); write(w.a, 'CLAUDE.md', DRAFT.replace('old section', 'new section')); holds('own words outside the section', w, BOTH, 'stop: a change outside the section'); }
    { const w = newer(); g(w.a, 'add', 'CLAUDE.md'); holds('the file is staged', w, BOTH, 'stop: staged or new'); }
    { const w = newer(); g(w.a, 'checkout', '-q', '-b', 'feature'); holds('a branch with no place on GitHub', w, BOTH, 'stop: branch'); }
    { const w = newer(); g(w.a, 'checkout', '-q', '-b', 'feature'); g(w.a, 'push', '-q', '-u', 'origin', 'feature'); holds('a branch of its own on GitHub: the newer text is on the main one', w, BOTH, 'stop: another branch'); }
    {
      const w = newer(); g(w.a, 'remote', 'set-url', 'origin', path.join(BASE, 'gone.git')); holds('no network', w, BOTH, 'stop: fetch');
    }
    // Each guard out of the text: the harm.
    const without = (name, from, to, w, files, harm) => {
      const p = askNew(files); const cut = p.replace(from, to);
      if (cut === p) { ok(false, name + ': the text no longer has this guard'); return; }
      const r = bring(cut, w.a, files); ok(harm(w, r), '★ without ' + name, r);
    };
    { const w = newer(); without('step 4 nothing is ever brought in (the words of before)', /^4\. [^\n]*\n/m, '', w, BOTH, (x, r) => r.got === 'stop: git refuses' && read(x.a, 'CLAUDE.md') === NEW); }
    { const w = newer(); write(w.a, 'CLAUDE.md', DRAFT.replace('old section', 'new section')); without('step 3 the person’s own words leave the file', /^3\. [^\n]*\n/m, '', w, BOTH, (x) => !/DRAFT/.test(read(x.a, 'CLAUDE.md'))); }
    { const w = newer({ also: (d) => write(d, 'local.cfg', 'theirs\n') }); write(w.a, '.git/info/exclude', 'local.cfg\n'); write(w.a, 'local.cfg', 'my secret\n'); without('--no-overwrite-ignore an ignored file of the person’s is lost', ' --no-overwrite-ignore', '', w, BOTH, (x) => read(x.a, 'local.cfg') === 'theirs\n'); }
    ok(!/git (push|commit|reset|checkout|restore|clean|rebase|pull)\b/.test(askNew(BOTH)), 'no command that sends, commits or throws away', askNew(BOTH));
  }
} catch (err) { failed++; console.error(err); } finally { rmSync(BASE, { recursive: true, force: true }); }
console.log(`\n${failed ? '✗' : '✓'} test-setup-commit-request: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
