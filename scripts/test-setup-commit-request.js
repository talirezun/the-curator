#!/usr/bin/env node
/**
 * test-setup-commit-request.js — v4.21.1 (owner findings P1, P5, P6). The
 * request Setup copies for "Not committed yet" and "Not pushed yet", FOLLOWED
 * LITERALLY on real git: a bare remote and two computers' clones. OFFLINE.
 *
 * The follower below runs the commands the request itself prints, in its order,
 * and nothing else: every git command it runs is looked up in the request's own
 * text (`cmd()` throws when the wording no longer says it), so the words and what
 * is proven here cannot drift apart. "Stop" must leave every byte, every commit
 * and the index as they were.
 *
 *   §1 which files wait, read from real git (setup-commit.js pendingCommitOf)
 *   §2 the commit request, case by case
 *   §3 the push request, case by case
 *   §4 the words: one folder, several, both kinds; what still waits
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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
const write = (d, f, t) => writeFileSync(path.join(d, f), t);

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
const state = (d) => JSON.stringify({ files: readdirSync(d).filter((f) => f !== '.git').sort().map((f) => [f, read(d, f)]), index: g(d, 'ls-files', '-s'),
  heads: g(d, 'for-each-ref', 'refs/heads', 'refs/stash'), head: g(d, 'rev-parse', '--symbolic-full-name', 'HEAD') });

/** An agent that does what the request says, with the request's own commands and no other. → 'stop: why' | 'done' */
function follow(prompt, dir, files) {
  const said = [...prompt.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((c) => c.startsWith('git '));
  const cmd = (template, file) => {
    if (!said.includes(template)) throw new Error('the request no longer says: ' + template);
    const args = [...template.slice(4).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
    return run(dir, args.flatMap((x) => (x === '<files>' ? files : x === '<file>' ? [file] : [x])));
  };
  const has = (re) => { if (!re.test(prompt)) throw new Error('the request no longer says: ' + re); return true; };
  const lines = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean);
  const hash = (t) => createHash('sha256').update(t).digest('hex');
  has(/change nothing more in that folder/);
  if (/only push\./.test(prompt)) {
    if (!cmd('git fetch').ok) return 'stop: fetch';
    const names = lines(cmd('git log --name-only @{u}..HEAD').out);
    const touched = names.filter((x) => existsSync(path.join(dir, x)) || /^[\w.-]+\.\w+$/.test(x));
    if (has(/lists a commit that changes a file not named above/) && touched.some((x) => !files.includes(x))) return 'stop: other work';
    for (const f of files) {
      cmd('git diff @{u}...HEAD -- <file>', f);
      const base = run(dir, ['merge-base', '@{u}', 'HEAD']).out.trim();
      if (outside(run(dir, ['show', base + ':' + f]).out) !== outside(run(dir, ['show', 'HEAD:' + f]).out)) return 'stop: a change outside the section';
    }
    if (lines(cmd('git log HEAD..@{u}').out).length) return 'stop: GitHub has more';
    return cmd('git push').ok ? 'done' : 'stop: push refused';
  }
  if (!lines(cmd('git branch --show-current').out).length) return 'stop: no branch';
  const up = cmd('git rev-parse @{u}').ok;
  has(/`git rev-parse @\{u\}` fails[^]*do not fetch or push\. Otherwise run `git fetch`/);
  if (up && !cmd('git fetch').ok) return 'stop: fetch';
  const same = (f) => up && cmd('git diff --quiet @{u} -- <file>', f).ok;
  has(/Leave every other change in the folder alone, staged or not, and tell me it is there/);
  for (const f of files) if (cmd('git diff HEAD -- <file>', f).out && f !== '.curator-project' && !same(f) && outside(run(dir, ['show', 'HEAD:' + f]).out) !== outside(read(dir, f))) return 'stop: a change outside the section';
  if (up) {
    if (lines(cmd('git log --name-only @{u}..HEAD').out).some((x) => existsSync(path.join(dir, x)) && !files.includes(x))) return 'stop: other work';
    if (cmd('git log @{u}..HEAD').out && cmd('git log HEAD..@{u}').out) return 'stop: two ways';
    for (const f of files) if (!cmd('git diff --quiet HEAD...@{u} -- <file>', f).ok && !same(f)) return 'stop: GitHub changed it otherwise';
    for (const f of files) if (same(f)) { const was = hash(read(dir, f)); const there = hash(run(dir, ['show', '@{u}:' + f]).out); if (was !== there) throw new Error('would drop text GitHub does not have'); cmd('git checkout HEAD -- <file>', f); }
    if (!cmd('git merge --ff-only @{u}').ok) return 'stop: cannot fast-forward';
  }
  if (run(dir, ['status', '--porcelain', '--', ...files]).out && !cmd('git commit -m "Update The Curator section" -- <files>').ok) return 'stop: commit refused';
  if (up && cmd('git log @{u}..HEAD').out && !cmd('git push').ok) return 'stop: push refused';
  return 'done';
}
const BOTH = ['CLAUDE.md', 'AGENTS.md'];
const ask = (files, push) => L.commitPrompt([{ folder: 'conduit', files, push }]);
const stops = (name, w, dir, files, want, push) => {
  const before = state(dir); const remote = g(w.remote, 'for-each-ref');
  const got = follow(ask(files, push), dir, files);
  ok(got === want, name + ': it stops', got);
  ok(state(dir) === before && g(w.remote, 'for-each-ref') === remote, '…and nothing of the person’s work, here or on GitHub, is touched');
};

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
    g(w.b, 'remote', 'remove', 'origin');
    ok(await ask1(w.b) === null, 'a repository with no remote is finished once committed');
  }

  section('§2 the commit request, followed on real git');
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
    ok(follow(ask(BOTH, ['CLAUDE.md']), w.b, BOTH) === 'done' && onGithub(w, 'CLAUDE.md') === NEW && onGithub(w, 'AGENTS.md') === NEW, 'one file committed here already, the other not: one request finishes both');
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
    { // The incoming commit changes the file the person is working on: git refuses the fast-forward, after step 3.
      const w = world(); write(w.a, 'AGENTS.md', NEW); write(w.a, 'app.js', 'theirs\n'); commitAll(w.a, 'section and work'); g(w.a, 'push', '-q'); mine(w); write(w.b, 'AGENTS.md', NEW);
      const head = g(w.b, 'rev-parse', 'HEAD'); const remote = g(w.remote, 'for-each-ref');
      const got = follow(ask(['AGENTS.md']), w.b, ['AGENTS.md']);
      ok(got === 'stop: cannot fast-forward' && g(w.b, 'rev-parse', 'HEAD') === head && g(w.remote, 'for-each-ref') === remote && read(w.b, 'app.js') === (staged ? 'mine, and more since\n' : 'mine, unfinished\n') && (!staged || g(w.b, 'show', ':app.js') === 'mine, unfinished\n') && read(w.b, 'new.js') === 'mine, new\n' && g(w.b, 'status', '--porcelain') === want, '★ ' + name + ' that the incoming commit changes too: git refuses, the person’s work is untouched', [got, g(w.b, 'status', '--porcelain')]);
      ok(read(w.b, 'AGENTS.md') === OLD && g(w.b, 'show', '@{u}:AGENTS.md') === NEW && /which ones step 3 dropped/.test(ask(['AGENTS.md'])), '…the section step 3 dropped is whole on GitHub, and the request has the agent say so');
    }
  }
  { const w = world(); write(w.b, 'AGENTS.md', NEW + '\nMy own new rule.\n'); stops('the person’s own words in the same file', w, w.b, ['AGENTS.md'], 'stop: a change outside the section'); }
  { const w = world(); write(w.b, 'app.js', 'mine\n'); commitAll(w.b, 'unfinished'); write(w.b, 'AGENTS.md', NEW); stops('an unpushed commit of other work', w, w.b, ['AGENTS.md'], 'stop: other work'); }
  {
    const w = world(); write(w.a, 'app.js', 'theirs\n'); commitAll(w.a, 'theirs'); g(w.a, 'push', '-q');
    write(w.b, 'CLAUDE.md', NEW); commitAll(w.b, 'Update The Curator section'); write(w.b, 'AGENTS.md', NEW);
    stops('a diverged branch', w, w.b, BOTH, 'stop: two ways');
  }
  { const w = world(); write(w.a, 'AGENTS.md', OLD + '\nAnother rule.\n'); commitAll(w.a, 'theirs'); g(w.a, 'push', '-q'); write(w.b, 'AGENTS.md', NEW); stops('GitHub changed the same file in another way', w, w.b, ['AGENTS.md'], 'stop: GitHub changed it otherwise'); }
  { const w = world(); write(w.b, 'AGENTS.md', NEW); g(w.b, 'checkout', '-q', '--detach'); stops('no branch checked out', w, w.b, ['AGENTS.md'], 'stop: no branch'); }
  { const w = world(); write(w.b, 'AGENTS.md', NEW); g(w.b, 'remote', 'set-url', 'origin', path.join(BASE, 'nowhere.git')); stops('GitHub cannot be reached', w, w.b, ['AGENTS.md'], 'stop: fetch'); }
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

  section('§3 the push request, followed on real git');
  {
    const w = world(); write(w.b, 'AGENTS.md', NEW); commitAll(w.b, 'Update The Curator section'); write(w.b, 'app.js', 'not committed\n');
    const head = g(w.b, 'rev-parse', 'HEAD');
    ok(follow(ask(['AGENTS.md'], ['AGENTS.md']), w.b, ['AGENTS.md']) === 'done' && onGithub(w, 'AGENTS.md') === NEW && g(w.b, 'rev-parse', 'HEAD') === head, '★ P6: it only pushes; no new commit');
    ok(read(w.b, 'app.js') === 'not committed\n' && onGithub(w, 'app.js') === 'one\n', '…work that is not committed stays here');
  }
  { const w = world(); write(w.b, 'app.js', 'unfinished\n'); commitAll(w.b, 'wip'); write(w.b, 'AGENTS.md', NEW); commitAll(w.b, 'Update The Curator section'); stops('someone’s unfinished commit beside it', w, w.b, ['AGENTS.md'], 'stop: other work', ['AGENTS.md']); }
  { const w = world(); write(w.b, 'AGENTS.md', NEW + '\nA draft rule.\n'); commitAll(w.b, 'draft rule'); stops('a commit with the person’s own words in that file', w, w.b, ['AGENTS.md'], 'stop: a change outside the section', ['AGENTS.md']); }
  { const w = world(); write(w.a, 'AGENTS.md', NEW); commitAll(w.a, 'same'); g(w.a, 'push', '-q'); write(w.b, 'AGENTS.md', NEW); commitAll(w.b, 'same, again'); stops('GitHub has commits that are not here', w, w.b, ['AGENTS.md'], 'stop: GitHub has more', ['AGENTS.md']); }

  section('§4 the words');
  {
    const c = { folder: 'conduit', files: ['AGENTS.md'], push: ['AGENTS.md'] }; const m = { folder: 'mv', files: ['CLAUDE.md', '.curator-project'], push: [] };
    const both = L.commitPrompt([c, m]); const one = L.commitPrompt([c]);
    ok(!/git commit/.test(one) && /only push/.test(one), 'a folder that waits for a push: a request that never commits');
    ok(both.indexOf('- mv: CLAUDE.md and .curator-project\n') < both.indexOf('only push') && both.indexOf('only push') < both.indexOf('- conduit: AGENTS.md\n'), 'both kinds: each folder stands under its own steps', both);
    ok(!/mv/.test(one), 'one project’s request names no other folder');
    ok(!/git (pull|reset|stash|rebase|clean|add)\b|--force|git push -/.test(both), 'no command that can lose or publish something else');
    ok(L.commitWaits([{ title: 'conduit', files: ['AGENTS.md', 'CLAUDE.md'], push: ['AGENTS.md'] }, { title: 'mv', files: ['CLAUDE.md'], push: [] }]) === 'conduit: CLAUDE.md is not committed yet; AGENTS.md is committed, not pushed yet · mv: CLAUDE.md is not committed yet', 'what still waits, by project and file');
  }
} catch (err) { failed++; console.error(err); } finally { rmSync(BASE, { recursive: true, force: true }); }
console.log(`\n${failed ? '✗' : '✓'} test-setup-commit-request: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
