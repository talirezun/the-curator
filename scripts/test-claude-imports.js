#!/usr/bin/env node
/**
 * test-claude-imports.js — OFFLINE. v4.26.0: CLAUDE.md `@path/to/file.md` imports.
 *
 *   §1 parser (claudeMdImports): valid relative .md, ./ prefix, subfolder, trailing
 *      punctuation; ignores inline code spans, fenced blocks (``` and ~~~), HTML comments,
 *      non-whitespace prefix, .., absolute, ~, backslash, colon, quotes, escaping symlink,
 *      oversized file (> 4 MiB), > 8 imports; one level only.
 *   §2 inspectInstructionFile: followImports off vs on, own section wins, non-CLAUDE.md
 *      never follows, prefers current for this project when several imports have blocks.
 *   §3 collectProjectSetup: Claude Code & Claude app rows (own instructions in AGENTS.md,
 *      current Curator section in AGENTS.md, neither, older section) and git facts;
 *      non-Claude harness never follows imports.
 *   §4 scanInstructions & a13Of: importedFrom + writable: false, never recommends writing
 *      CLAUDE.md, CLAUDE.md's own git state / block never triggers not-committed or
 *      update-available.
 */
import { makeWorld, counter } from './test-helpers/setup-install-world.js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const W = makeWorld('claude-imports');
process.env.CURATOR_TEST_SETUP_HOME = W.HOME;
const { ok, eq, section, done } = counter();

const S = await import('../src/brain/setup-check.js');
const AI = await import('../src/public/next/shared/agent-instructions.js');
const SC = await import('../src/brain/setup-install/instructions-scan.js');
const SW = await import('../src/brain/setup-install/section-write.js');
const { defaultIO, MAX_FILE_BYTES } = await import('../src/brain/setup-install/common.js');

const io = defaultIO();
const D = 'proj';
const PJ = 'alpha';
const CURRENT = AI.composeProjectSection({ domain: D, project: PJ });
const OTHER_PROJ = AI.composeProjectSection({ domain: D, project: 'other' });
const OLDER = SW.knownCompositions({ domain: D, project: PJ }).find((c) => !c.current).text;
const OWN = '## Notes\n\nAlways call get_project_context first and save_working_state before stopping.\n';
const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t',
};
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

let seq = 0;
function makeDir(files = {}) {
  const dir = path.join(W.TMP, `d${++seq}`);
  mkdirSync(dir, { recursive: true });
  for (const [rel, text] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, text);
  }
  return dir;
}

function makeRepo(committed = {}, local = {}) {
  const base = path.join(W.TMP, `r${++seq}`);
  const bare = `${base}.git`;
  mkdirSync(base, { recursive: true });
  git(W.TMP, 'init', '-q', '--bare', '-b', 'main', bare);
  git(base, 'init', '-q', '-b', 'main');
  git(base, 'remote', 'add', 'origin', bare);
  for (const [f, t] of Object.entries(committed)) {
    const abs = path.join(base, f);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, t);
  }
  git(base, 'add', '-A');
  git(base, 'commit', '-q', '--allow-empty', '-m', 'init');
  git(base, 'push', '-q', '-u', 'origin', 'main');
  for (const [f, t] of Object.entries(local)) {
    const abs = path.join(base, f);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, t);
  }
  return base;
}

section('§1 parser (claudeMdImports) and one-level limit');
{
  const outside = path.join(W.TMP, 'outside.md');
  writeFileSync(outside, CURRENT);
  const dir = makeDir({
    'AGENTS.md': CURRENT,
    'docs/rules.md': '# rules\n',
    'code.md': CURRENT,
    'code2.md': CURRENT,
    'fence1.md': CURRENT,
    'fence2.md': CURRENT,
    'comment.md': CURRENT,
    'comment2.md': CURRENT,
    'email.md': CURRENT,
    'big.md': 'x'.repeat(MAX_FILE_BYTES + 1),
  });
  symlinkSync(outside, path.join(dir, 'escape.md'));

  const text = [
    '@AGENTS.md.',
    'See @./docs/rules.md, please.',
    'Inline `@code.md` and ``@code2.md`` are ignored.',
    '```md',
    '@fence1.md',
    '```',
    '~~~',
    '@fence2.md',
    '~~~',
    '<!-- @comment.md -->',
    '<!--',
    '@comment2.md',
    '-->',
    'Contact user@email.md for help.',
    '@../outside.md @/etc/passwd.md @~/AGENTS.md @docs\\rules.md @C:/AGENTS.md @"AGENTS.md"',
    '@escape.md @big.md',
  ].join('\n');

  const imps = S.claudeMdImports(dir, text);
  eq('only valid in-folder regular .md imports outside code/fences/comments are returned', imps.map((x) => x.name), ['AGENTS.md', 'docs/rules.md']);
  eq('missing folder or bad input never throws', [S.claudeMdImports(path.join(W.TMP, 'nope'), '@AGENTS.md'), S.claudeMdImports(null, null)], [[], []]);

  // A run of backticks with no closing run is plain text, as a whole, and is looked for only once.
  eq('an unclosed run of backticks hides nothing behind it', S.claudeMdImports(dir, 'Say `` once.\n@AGENTS.md\nand ` too\n').map((x) => x.name), ['AGENTS.md']);
  const t0 = process.cpuUsage().user;
  S.claudeMdImports(dir, 'x ' + '`'.repeat(8000) + 'w'.repeat(200000) + '\n@AGENTS.md\n');
  const ms = (process.cpuUsage().user - t0) / 1000;
  ok('many unclosed backticks in a large file do not hold the server (' + Math.round(ms) + ' ms)', ms < 1000);

  // Cap of 8 imports
  const manyFiles = {};
  const lines = [];
  for (let i = 1; i <= 10; i++) { manyFiles[`f${i}.md`] = `# f${i}\n`; lines.push(`@f${i}.md`); }
  const dirMany = makeDir(manyFiles);
  eq('at most 8 imports are looked at', S.claudeMdImports(dirMany, lines.join('\n')).length, 8);

  // Second level is NOT followed
  const dirTwo = makeDir({
    'CLAUDE.md': '@level1.md\n',
    'level1.md': '@level2.md\n',
    'level2.md': CURRENT,
  });
  eq('second-level import is not followed', S.findImportedInstructions(dirTwo, '@level1.md\n', { domain: D, project: PJ }), null);
}

section('§2 inspectInstructionFile with followImports');
{
  const dir = makeDir({
    'CLAUDE.md': '@AGENTS.md\n',
    'AGENTS.md': CURRENT,
  });
  const off = S.inspectInstructionFile(path.join(dir, 'CLAUDE.md'), { domain: D, project: PJ, template: AI.TEMPLATE });
  eq('without followImports, CLAUDE.md has no block', [off.hasBlock, off.importedName], [false, undefined]);

  const on = S.inspectInstructionFile(path.join(dir, 'CLAUDE.md'), { domain: D, project: PJ, template: AI.TEMPLATE, followImports: true });
  eq('with followImports, returns imported file inspection + importedName + importedBy', [on.hasBlock, on.current, on.importedName, on.importedBy, on.file], [true, true, 'AGENTS.md', 'CLAUDE.md', path.join(dir, 'AGENTS.md')]);

  // Own section in CLAUDE.md wins (never follows imports)
  const dirOwn = makeDir({ 'CLAUDE.md': `${CURRENT}\n@AGENTS.md\n`, 'AGENTS.md': OLDER });
  const ownRes = S.inspectInstructionFile(path.join(dirOwn, 'CLAUDE.md'), { domain: D, project: PJ, template: AI.TEMPLATE, followImports: true });
  eq('when CLAUDE.md has its own section, imports are not followed', [ownRes.current, ownRes.importedName, ownRes.file], [true, undefined, path.join(dirOwn, 'CLAUDE.md')]);

  // Non-CLAUDE.md file never follows imports
  const dirNonClaude = makeDir({ 'AGENTS.md': '@docs/rules.md\n', 'docs/rules.md': CURRENT });
  const nc = S.inspectInstructionFile(path.join(dirNonClaude, 'AGENTS.md'), { domain: D, project: PJ, template: AI.TEMPLATE, followImports: true });
  eq('non-CLAUDE.md never follows imports', [nc.hasBlock, nc.importedName], [false, undefined]);

  // Several imports: prefer current and naming this project
  const dirMulti = makeDir({
    'CLAUDE.md': '@wrong.md\n@old.md\n@good.md\n',
    'wrong.md': OTHER_PROJ,
    'old.md': OLDER,
    'good.md': CURRENT,
  });
  const multi = S.inspectInstructionFile(path.join(dirMulti, 'CLAUDE.md'), { domain: D, project: PJ, template: AI.TEMPLATE, followImports: true });
  eq('with several imports, prefers current for this project', [multi.importedName, multi.current, multi.wrongProject], ['good.md', true, false]);

  // No imported file has a block -> unchanged result
  const dirNone = makeDir({ 'CLAUDE.md': '@notes.md\n', 'notes.md': '# plain notes\n' });
  const none = S.inspectInstructionFile(path.join(dirNone, 'CLAUDE.md'), { domain: D, project: PJ, template: AI.TEMPLATE, followImports: true });
  eq('when no import has a section, returns CLAUDE.md as today', [none.hasBlock, none.importedName, none.file], [false, undefined, path.join(dirNone, 'CLAUDE.md')]);
}

section('§3 collectProjectSetup for Claude Code, Claude app and non-Claude');
{
  const runCollect = (repoPath, instructionGit = {}) => S.collectProjectSetup({
    domain: D, project: PJ, pairs: [],
    machine: { ids: ['mac-1'], installIds: ['1'], installs: [] },
    machineRows: [], home: W.HOME,
    repo: { path: repoPath, source: 'set', exists: true },
    marker: { present: true, line: `${D}/${PJ}`, namesThis: true, git: { repo: true, tracked: true, uncommitted: false, unpushed: false, committed: true, pushed: true } },
    template: AI.TEMPLATE,
    addedTools: ['claude-code', 'claude-desktop', 'codex'],
    instructionGit,
  });
  const tool = (res, id) => res.tools.find((t) => t.id === id);

  // 1) Own working-state instructions in AGENTS.md
  const rOwn = makeDir({ 'CLAUDE.md': '@AGENTS.md\n', 'AGENTS.md': OWN });
  const resOwn = runCollect(rOwn, { 'AGENTS.md': { repo: true, committed: true, pushed: true } });
  eq('own instructions in AGENTS.md → Claude Code OK, no block-missing', [tool(resOwn, 'claude-code').block.state, tool(resOwn, 'claude-code').block.files[0].name, resOwn.toFix.some((f) => f.tool === 'claude-code' && f.kind === 'block-missing')], [S.STATES.OK, 'AGENTS.md', false]);

  // 2) Current Curator section in AGENTS.md (Claude Code AND Claude app)
  const rCur = makeDir({ 'CLAUDE.md': '@AGENTS.md\n', 'AGENTS.md': CURRENT });
  const resCur = runCollect(rCur, { 'AGENTS.md': { repo: true, committed: true, pushed: false } });
  eq('current section in AGENTS.md → Claude Code OK with AGENTS.md git facts', [tool(resCur, 'claude-code').block.state, tool(resCur, 'claude-code').block.files[0].name, tool(resCur, 'claude-code').block.files[0].git.pushed], [S.STATES.OK, 'AGENTS.md', false]);
  eq('current section in AGENTS.md → Claude app OK too', [tool(resCur, 'claude-desktop').block.state, tool(resCur, 'claude-desktop').block.files[0].name], [S.STATES.OK, 'AGENTS.md']);

  // 3) Neither has instructions
  const rNeither = makeDir({ 'CLAUDE.md': '@AGENTS.md\n', 'AGENTS.md': '# plain\n' });
  const resNeither = runCollect(rNeither);
  eq('neither has instructions → Claude Code FIX (block-missing)', [tool(resNeither, 'claude-code').block.state, resNeither.toFix.some((f) => f.tool === 'claude-code' && f.kind === 'block-missing')], [S.STATES.FIX, true]);

  // 4) Older Curator section in AGENTS.md
  const rOld = makeDir({ 'CLAUDE.md': '@AGENTS.md\n', 'AGENTS.md': OLDER });
  const resOld = runCollect(rOld);
  eq('older section in AGENTS.md → Claude Code OPTIONAL, update names AGENTS.md', [tool(resOld, 'claude-code').block.state, resOld.updates.some((u) => u.tool === 'claude-code' && u.file === 'AGENTS.md'), resOld.toFix.some((f) => f.tool === 'claude-code' && f.kind === 'block-missing')], [S.STATES.OPTIONAL, true, false]);

  // 5) Non-Claude harness (Codex) never follows imports
  const rCodex = makeDir({ 'AGENTS.md': '@docs/rules.md\n', 'docs/rules.md': CURRENT });
  const resCodex = runCollect(rCodex);
  eq('Codex never follows imports', tool(resCodex, 'codex').block.state, S.STATES.FIX);
}

section('§4 scanInstructions and a13Of');
{
  const scan = (r, here) => SC.scanInstructions({ repo: r, domain: D, project: PJ, harnessesHere: here, io, platform: 'darwin' });
  const byName = (s, n) => s.files.find((f) => f.name === n);

  // AGENTS.md committed & pushed with current section; CLAUDE.md untracked importing @AGENTS.md
  const r1 = makeRepo({ 'AGENTS.md': CURRENT }, { 'CLAUDE.md': '@AGENTS.md\n' });
  const s1 = await scan(r1, ['claude-code', 'codex']);
  const c1 = byName(s1, 'CLAUDE.md');
  eq('CLAUDE.md covered by import: block current, importedFrom AGENTS.md, writable false', [c1.block, c1.ready, c1.writable, c1.importedFrom], ['current', true, false, 'AGENTS.md']);
  eq('Setup never offers to write CLAUDE.md; untracked CLAUDE.md does not make not-committed', [s1.recommendation.write, s1.a13], [[], SC.A13.DONE]);

  // AGENTS.md committed & pushed with older section; CLAUDE.md imports @AGENTS.md
  const r2 = makeRepo({ 'AGENTS.md': `# Team\n\n${OLDER}`, 'CLAUDE.md': '@AGENTS.md\n' });
  const s2 = await scan(r2, ['claude-code', 'codex']);
  eq('older section in AGENTS.md: only AGENTS.md in write, a13 is update-available', [byName(s2, 'CLAUDE.md').writable, byName(s2, 'CLAUDE.md').importedFrom, s2.recommendation.write, s2.a13], [false, 'AGENTS.md', ['AGENTS.md'], SC.A13.UPDATE]);

  // Own instructions in AGENTS.md
  const r3 = makeRepo({ 'AGENTS.md': OWN, 'CLAUDE.md': '@AGENTS.md\n' });
  const s3 = await scan(r3, ['claude-code']);
  eq('own instructions in AGENTS.md: CLAUDE.md reports custom, writable false, a13 done', [byName(s3, 'CLAUDE.md').block, byName(s3, 'CLAUDE.md').writable, byName(s3, 'CLAUDE.md').importedFrom, s3.a13], ['custom', false, 'AGENTS.md', SC.A13.DONE]);

  // Direct a13Of check: CLAUDE.md with importedFrom never triggers not-committed or update-available on its own
  const a13Direct = SC.a13Of({
    files: [
      { name: 'CLAUDE.md', present: true, block: 'older', ready: false, importedFrom: 'AGENTS.md', git: { untracked: true, tracked: false } },
      { name: 'AGENTS.md', present: true, block: 'current', ready: true, git: { tracked: true, uncommitted: false, unpushed: false } },
    ],
    present: new Set(['CLAUDE.md', 'AGENTS.md']),
    here: ['claude-code', 'codex'],
  });
  eq('a13Of ignores importedFrom CLAUDE.md for not-committed and update-available', a13Direct, SC.A13.DONE);
}

ok('isolated test home set', process.env.CURATOR_TEST_SETUP_HOME === W.HOME);
done('test-claude-imports');
