#!/usr/bin/env node
/**
 * test-exclude-write.js — OFFLINE. v4.17.0 package I (owner decision
 * 2026-12-12, contract §4.2): "Keep it on this computer only" appends ONE
 * marked block to the repository's .git/info/exclude — over REAL temp git
 * repositories.
 *
 *   §1 where: git's own `--git-path info/exclude`, inside the common git
 *      folder (a linked worktree writes the shared one, never its private
 *      folder); not a repository → not_a_git_repo; a path git names outside
 *      → exclude_outside_git; git is asked with argument arrays only
 *   §2 what: one block headed "# The Curator (Setup) — kept on this computer
 *      only", the exact anchored names (a subfolder project carries its
 *      prefix), CRLF kept, every byte before it the file's own; a tracked
 *      name → tracked_cannot_hide; already listed → none
 *   §3 the run (planSetup + applySetup, keepLocal): AGENTS.md created AND
 *      excluded (git no longer lists it), a backup of the exclude file first,
 *      compare-and-swap (`exclude_changed`), only names created in THIS run
 *   §4 Undo: exactly the block goes (the file is byte-for-byte as before);
 *      a line added since → refused changed_since, nothing touched
 */
import { makeWorld, counter, snapshotReal, realHomeProblems } from './test-helpers/setup-install-world.js';
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const W = makeWorld('exclude');
const REAL = snapshotReal();
const { ok, eq, section, done } = counter();
const EX = await import('../src/brain/setup-install/exclude-write.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { applySetup, planUndo, executeUndo } = await import('../src/brain/setup-install/execute.js');
const { getSetupBackupsDir } = await import('../src/brain/paths.js');
const { makeLocations } = await import('./test-helpers/setup-locations-stub.js');
const io = defaultIO();
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' } }).trim();
const newRepo = (name) => {
  const d = path.join(W.TMP, name);
  mkdirSync(d, { recursive: true });
  git(d, 'init', '-q', '-b', 'main');
  git(d, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init');
  return d;
};
const exFile = (repo) => path.join(repo, '.git', 'info', 'exclude');
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : null);

section('§1 where');
{
  const R = newRepo('r1');
  const calls = [];
  const spy = async (cwd, args) => { calls.push(args); const { gitRead } = await import('../src/brain/git-facts.js'); return gitRead(cwd, args); };
  const t = await EX.resolveExcludeTarget(R, { names: ['AGENTS.md'], io, platform: 'darwin', git: spy });
  eq('a repository: git\'s own path, the prefix, what is tracked', [t.ok, t.file ? path.relative(R, t.file) : null, t.prefix, t.tracked], [true, '.git/info/exclude', '', { 'AGENTS.md': false }]);
  ok('git is asked with argument arrays only, read-only subcommands', calls.length >= 4 && calls.every((a) => Array.isArray(a) && ['rev-parse', 'ls-files'].includes(a[0])));
  const plain = path.join(W.TMP, 'not-a-repo');
  mkdirSync(plain, { recursive: true });
  eq('a folder that is not a repository → not_a_git_repo', (await EX.resolveExcludeTarget(plain, { names: [], io, platform: 'darwin' })).reason, 'not_a_git_repo');
  const WT = path.join(W.TMP, 'r1-wt');
  git(R, 'worktree', 'add', '-q', WT);
  const tw = await EX.resolveExcludeTarget(WT, { names: [], io, platform: 'darwin' });
  ok('a linked worktree writes the SHARED exclude file (never its private folder)', tw.ok && io.realpath(path.dirname(tw.file)) === io.realpath(path.join(R, '.git', 'info')), tw);
  const lie = (out) => async (cwd, args) => {
    if (args[0] === 'rev-parse' && args[1] === '--git-path') return { code: 0, stdout: `${out}\n` };
    const { gitRead } = await import('../src/brain/git-facts.js');
    return gitRead(cwd, args);
  };
  eq('git naming a path outside the common git folder → exclude_outside_git', (await EX.resolveExcludeTarget(R, { names: [], io, platform: 'darwin', git: lie(path.join(W.TMP, 'elsewhere', 'exclude')) })).reason, 'exclude_outside_git');
  eq('…or a worktree\'s private folder → exclude_outside_git', (await EX.resolveExcludeTarget(R, { names: [], io, platform: 'darwin', git: lie(path.join(R, '.git', 'worktrees', 'r1-wt', 'info', 'exclude')) })).reason, 'exclude_outside_git');
  eq('…or a file not named exclude → exclude_outside_git', (await EX.resolveExcludeTarget(R, { names: [], io, platform: 'darwin', git: lie(path.join(R, '.git', 'config')) })).reason, 'exclude_outside_git');
}

section('§2 what');
{
  const R = newRepo('r2');
  const t = await EX.resolveExcludeTarget(R, { names: ['AGENTS.md', '.curator-project'], io, platform: 'darwin' });
  const before = read(exFile(R));
  const p = EX.planExclude({ target: t, names: ['AGENTS.md', '.curator-project'], io, platform: 'darwin' });
  eq('one marked block with the exact anchored names', p._append.toString('utf8'), `${before.endsWith('\n') || !before ? '' : '\n'}${EX.EXCLUDE_HEAD}\n/AGENTS.md\n/.curator-project\n`);
  ok('every byte before it is the file\'s own', p._next.subarray(0, Buffer.byteLength(before)).toString('utf8') === before);
  const SUB = path.join(R, 'apps', 'web site');
  mkdirSync(SUB, { recursive: true });
  const ts = await EX.resolveExcludeTarget(SUB, { names: ['AGENTS.md'], io, platform: 'darwin' });
  eq('a project in a subfolder: its prefix, anchored, the space escaped only at the end', EX.planExclude({ target: ts, names: ['AGENTS.md'], io, platform: 'darwin' }).patterns, ['/apps/web site/AGENTS.md']);
  eq('glob characters are escaped', EX.patternFor('a*b[c]/', 'AGENTS.md'), '/a\\*b\\[c\\]/AGENTS.md');
  writeFileSync(exFile(R), '# git ls-files --others\r\n*.log\r\n');
  const crlf = EX.planExclude({ target: t, names: ['AGENTS.md'], io, platform: 'darwin' });
  eq('a CRLF file gets CRLF lines', crlf._append.toString('utf8'), `${EX.EXCLUDE_HEAD}\r\n/AGENTS.md\r\n`);
  writeFileSync(path.join(R, 'CLAUDE.md'), 'team\n');
  git(R, 'add', 'CLAUDE.md');
  const tt = await EX.resolveExcludeTarget(R, { names: ['CLAUDE.md'], io, platform: 'darwin' });
  eq('a tracked file can never be hidden → tracked_cannot_hide', EX.planExclude({ target: tt, names: ['CLAUDE.md'], io, platform: 'darwin' }).reason, 'tracked_cannot_hide');
  eq('a name outside the three is refused', EX.planExclude({ target: t, names: ['.env'], io, platform: 'darwin' }).action, 'refuse');
  writeFileSync(exFile(R), `${EX.EXCLUDE_HEAD}\n/AGENTS.md\n`);
  eq('already listed → none', EX.planExclude({ target: t, names: ['AGENTS.md'], io, platform: 'darwin' }).action, 'none');
}

const LAUNCH = { command: '/app/node', args: [] };
const inputFor = (repo, o = {}) => ({ harnesses: ['codex'], role: 'build', domain: 'proj', project: 'site', parts: ['instructions'], repo, platform: 'darwin', home: W.HOME, env: {}, launch: LAUNCH, locations: makeLocations(), domainsDir: path.join(W.TMP, 'domains'), instructionFiles: ['AGENTS.md'], keepLocal: true, ...o });

section('§3 the run');
let R3; let run3; let original3;
{
  R3 = newRepo('r3');
  original3 = read(exFile(R3));
  const exclude = await EX.resolveExcludeTarget(R3, { names: [...EX.EXCLUDE_NAMES], io, platform: 'darwin' });
  const input = inputFor(R3, { exclude });
  const plan = planSetup(input);
  const ex = plan.items.find((i) => i.part === 'exclude');
  eq('the plan: AGENTS.md and .curator-project created, then ONE exclude item for both', [plan.items.map((i) => [i.part, i.action]), ex && ex.names], [[['marker', 'add'], ['instructions', 'add'], ['exclude', 'add']], ['.curator-project', 'AGENTS.md']]);
  ok('its words: on this computer only, never committed (both layouts)', /Keep on this computer only/.test(ex.words.simple) && ex.words.pro.length > 0);
  const res = await applySetup(input, {}, { expectBasis: plan.basis });
  run3 = res.runId;
  eq('applied: both files created, the exclude file written', res.results.map((r) => r.outcome), ['created', 'created', 'written']);
  eq('git no longer offers them: the files stay on this computer', git(R3, 'status', '--porcelain', '--untracked-files=all'), '');
  const bdir = path.join(getSetupBackupsDir(), run3);
  eq('a copy of the exclude file was kept first, with its original bytes', existsSync(bdir) && (() => { const b = readdirSync(bdir).find((n) => n.endsWith('-exclude')); return b ? readFileSync(path.join(bdir, b), 'utf8') : null; })(), original3);

  // Compare-and-swap: the file changes between the preview and the press.
  const R = newRepo('r3b');
  const exB = await EX.resolveExcludeTarget(R, { names: [...EX.EXCLUDE_NAMES], io, platform: 'darwin' });
  const pB = planSetup(inputFor(R, { exclude: exB }));
  writeFileSync(exFile(R), `${read(exFile(R))}*.tmp\n`);
  const after = read(exFile(R));
  const rB = await applySetup(inputFor(R, { exclude: exB }), {}, { expectBasis: pB.basis });
  eq('the exclude file changed after the preview → refused, untouched', [rB.results.find((r) => r.part === 'exclude').outcome, read(exFile(R))], ['refused', after]);

  // Only names created in THIS run: an AGENTS.md already there (untracked) is not ours to hide.
  const R2 = newRepo('r3c');
  writeFileSync(path.join(R2, 'AGENTS.md'), '# the team\n');
  writeFileSync(path.join(R2, '.curator-project'), 'proj/site\n');
  const ex2 = await EX.resolveExcludeTarget(R2, { names: [...EX.EXCLUDE_NAMES], io, platform: 'darwin' });
  const p2 = planSetup(inputFor(R2, { exclude: ex2 }));
  eq('nothing created in this run → no exclude item', p2.items.some((i) => i.part === 'exclude'), false);
  // An executor handed a planned name that this run did not create refuses.
  const forged = { ...p2.items.find((i) => i.part === 'instructions'), id: 'exclude', part: 'exclude', method: 'exclude-append', action: 'add', file: ex2.file, basis: EX.planExclude({ target: ex2, names: ['AGENTS.md'], io, platform: 'darwin' }).basis, ...(() => { const e = EX.planExclude({ target: ex2, names: ['AGENTS.md'], io, platform: 'darwin' }); return { _next: e._next, _append: e._append, _oldLength: e._oldLength }; })(), _names: ['AGENTS.md'], _repo: R2 };
  const r = await EX.execExclude(forged, { io, platform: 'darwin', runDir: path.join(W.TMP, 'rd'), slot: 1, createdInRun: new Set() });
  eq('…a name not created in this run → exclude_changed, nothing written', [r.outcome, r.reason], ['refused', 'exclude_changed']);
}

section('§4 Undo');
{
  const ctx = { platform: 'darwin', home: W.HOME, env: {} };
  const u = planUndo(run3, ctx);
  ok('the undo puts back the exclude file and removes the two created files', u.ok && u.items.map((i) => [i.part, i.action]).join() === [['exclude', 'restore'], ['instructions', 'remove'], ['marker', 'remove']].join(), JSON.stringify(u.items.map((i) => [i.part, i.action, i.reason])));
  const x = await executeUndo(run3, ctx, { expectBasis: u.basis });
  eq('done: the exclude file is byte for byte what it was (exactly the block went)', [x.ok, read(exFile(R3))], [true, original3]);

  const R = newRepo('r4');
  const orig = read(exFile(R));
  const exclude = await EX.resolveExcludeTarget(R, { names: [...EX.EXCLUDE_NAMES], io, platform: 'darwin' });
  const plan = planSetup(inputFor(R, { exclude }));
  const res = await applySetup(inputFor(R, { exclude }), {}, { expectBasis: plan.basis });
  writeFileSync(exFile(R), `${read(exFile(R))}my-own-line\n`);
  const mine = read(exFile(R));
  const u2 = planUndo(res.runId, ctx);
  eq('a line added since → Undo refused changed_since (all or nothing), nothing touched', [u2.ok, u2.reason, read(exFile(R))], [false, 'changed_since', mine]);
  ok('…the person\'s line is still there', read(exFile(R)).includes('my-own-line') && orig !== null);
}

section('§5 the real home');
eq('untouched', realHomeProblems(REAL), []);
done('test-exclude-write');
