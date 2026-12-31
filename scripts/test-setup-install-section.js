#!/usr/bin/env node
/**
 * test-setup-install-section.js — OFFLINE. The Curator's SECTION of a
 * repository's CLAUDE.md / AGENTS.md and `.curator-project`
 * (src/brain/setup-install/section-write.js), on a real disk.
 *
 * What it proves:
 *   §1 create (the file holds exactly composeProjectSection's text, v4.17.1) and the marker line;
 *      CLAUDE.md for Claude Code, AGENTS.md for the others, both when both are picked (O12)
 *   §2 append after one blank line — whatever the file's ending — with the person's bytes an
 *      exact prefix; CRLF and a BOM kept; the current section → none
 *   §3 every KNOWN earlier composition (with or without its heading, CRLF too) is replaced by
 *      the current one in the same form, the person's text before AND after byte-identical
 *   §4 refusals, file byte-identical: block_custom (a word changed; v4.17.1 — words ADDED to the current section are current, with your edits),
 *      block_twice, block_wrong_project, block_cap (Codex 32 KiB, Antigravity 24,000 — the
 *      smaller wins for a shared AGENTS.md), marker_wrong_project (instructions refused too),
 *      repo_not_set, repo_missing, symlink
 *   §4b F1: the knowledge folder (itself, a domain, around it, another case, through a link), home,
 *      and a harness's own settings folder (or inside one) are refused as a project's folder
 *   §4c L6: execMarker never rewrites an existing marker, even with a matching basis
 *   §5 M9: a plan whose bytes change anything outside the section is refused, never written
 *   §6 Undo: a created file is removed, an appended one restored byte for byte
 *   and the real home is untouched.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeWorld, snapshotReal, realHomeProblems, counter } from './test-helpers/setup-install-world.js';
import { makeLocations } from './test-helpers/setup-locations-stub.js';

const REAL = snapshotReal();
const W = makeWorld('section');
const { ok, eq, section, done } = counter();
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { applySetup, executeSetup, planUndo, executeUndo } = await import('../src/brain/setup-install/execute.js');
const AI = await import('../src/public/next/shared/agent-instructions.js');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HISTORY = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'agent-instructions', 'history.json'), 'utf8')).versions;
const LOC = makeLocations();
const HOME = W.HOME;
const REPO = path.join(W.TMP, 'exhibit-site');
mkdirSync(REPO, { recursive: true });
const D = 'early-computing';
const PJ = 'exhibit-site';
// v4.17.1 (R4/A30): the section the installer writes is the short, stable one.
const CUR = AI.composeProjectSection({ domain: D, project: PJ });
const HEAD = `${AI.HEADING}\n\n`;
const AG = path.join(REPO, 'AGENTS.md');
const CL = path.join(REPO, 'CLAUDE.md');
const MK = path.join(REPO, '.curator-project');
const LAUNCH = { command: '/app/node', args: [] };

// Known earlier compositions: the real KNOWN_BLOCKS when this tree has them,
// plus every paragraph-1 version in the history fixture with today's other paragraphs.
// v4.17.1: ONLY texts the app shipped (KNOWN_BLOCKS — every composition in git
// history); a paragraph 1 from history.json beside TODAY's other paragraphs never
// shipped, and the one classifier now reads it as the person's own text.
const KNOWN = [...AI.KNOWN_BLOCKS];
const render = (e) => AI.renderTemplate(`${HEAD}${e.paragraphs.join('\n')}`, { domain: D, project: PJ });
const OLD = KNOWN.map(render).filter((t) => t !== CUR);

const input = (o = {}) => ({ harnesses: ['codex'], role: 'build', parts: ['instructions'], domain: D, project: PJ, repo: REPO, platform: 'darwin', home: HOME, env: {}, launch: LAUNCH, locations: LOC, knownBlocks: KNOWN, ...o });
async function apply(inp) {
  const preview = planSetup(inp);
  return { preview, res: await applySetup(inp, {}, { expectBasis: preview.basis }) };
}
const read = (p) => readFileSync(p, 'utf8');
const sha = (p) => (existsSync(p) ? createHash('sha256').update(readFileSync(p)).digest('hex') : 'absent');
const reset = () => { for (const f of [AG, CL, MK]) rmSync(f, { force: true }); };
const item = (p, id) => p.items.find((i) => i.id === id);

section('§1 create; the marker; CLAUDE.md vs AGENTS.md');
{
  reset();
  const { preview, res } = await apply(input({ harnesses: ['claude-code', 'codex', 'cursor'] }));
  eq('marker + CLAUDE.md + AGENTS.md (one AGENTS.md for Codex and Cursor)', preview.items.map((i) => i.id), ['marker', 'instructions:CLAUDE.md', 'instructions:AGENTS.md']);
  eq('AGENTS.md serves codex and cursor', item(preview, 'instructions:AGENTS.md').harnesses, ['codex', 'cursor']);
  eq('all created', res.results.map((r) => r.outcome), ['created', 'created', 'created']);
  eq('AGENTS.md = exactly the composition', read(AG), CUR);
  eq('CLAUDE.md = @AGENTS.md lead when AGENTS.md is also created', read(CL), '@AGENTS.md\n');
  eq('the marker line', read(MK), `${D}/${PJ}\n`);
  ok('the repository words are said', /does not commit it/.test(preview.repoWords));
  const again = await apply(input({ harnesses: ['claude-code', 'codex'] }));
  ok('second run: all none', again.preview.items.every((i) => i.action === 'none'));
  const claudeApp = planSetup(input({ harnesses: ['claude-desktop'] }));
  eq('the Claude app plans marker + CLAUDE.md (already pointing to AGENTS.md → none)', claudeApp.items.map((i) => [i.id, i.action]), [['marker', 'none'], ['instructions:CLAUDE.md', 'none']]);
}

section('§2 append after one blank line; CRLF, BOM');
{
  const cases = [
    ['no final newline', '# My project\nNotes', '# My project\nNotes\n\n'],
    ['one final newline', '# My project\n', '# My project\n\n'],
    ['a blank line already', '# My project\n\n', '# My project\n\n'],
  ];
  for (const [name, mine, lead] of cases) {
    reset();
    writeFileSync(AG, mine);
    writeFileSync(MK, `${D}/${PJ}\n`);
    const { res } = await apply(input());
    eq(`${name}: written`, res.results.find((r) => r.id === 'instructions:AGENTS.md').outcome, 'written');
    eq(`${name}: the person's bytes, one blank line, the section`, read(AG), lead + CUR);
  }
  reset();
  writeFileSync(AG, '﻿# Mine\r\nLine two\r\n');
  await apply(input());
  const t = read(AG);
  ok('BOM kept', t.startsWith('﻿'));
  eq('CRLF: the section in CRLF after a CRLF blank line', t, `﻿# Mine\r\nLine two\r\n\r\n${CUR.replace(/\n/g, '\r\n')}`);
  const n = planSetup(input());
  eq('the current section (CRLF) → none', item(n, 'instructions:AGENTS.md').action, 'none');
}

section('§3 every known earlier composition is replaced, in the same form');
{
  ok('there are earlier compositions to test', OLD.length >= 3, String(OLD.length));
  const before = '# Exhibit site\n\nOur own rules.\n\n';
  const after = '\n## Testing\n\nRun npm test.\n';
  let all = true;
  for (const old of OLD) {
    for (const [form, txt, want] of [['full', old, CUR], ['body only', old.slice(HEAD.length), CUR.slice(HEAD.length)]]) {
      reset();
      writeFileSync(MK, `${D}/${PJ}\n`);
      writeFileSync(AG, before + txt + after);
      const { preview, res } = await apply(input());
      const it = item(preview, 'instructions:AGENTS.md');
      const good = it.action === 'update' && res.results.find((r) => r.id === it.id).outcome === 'written' && read(AG) === before + want + after;
      if (!good) { all = false; ok(`known (${form}) replaced`, false, `${it.action} ${it.reason} ${JSON.stringify(read(AG).slice(0, 400))}`); }
    }
  }
  ok(`all ${OLD.length} known compositions × 2 forms: replaced, the text before and after byte-identical`, all);
  reset();
  writeFileSync(MK, `${D}/${PJ}\n`);
  const crlfOld = OLD[0].replace(/\n/g, '\r\n');
  writeFileSync(AG, `x\r\n\r\n${crlfOld}y\r\n`);
  await apply(input());
  eq('a CRLF known composition → the current one in CRLF', read(AG), `x\r\n\r\n${CUR.replace(/\n/g, '\r\n')}y\r\n`);
}

section('§4 refusals leave the file byte-identical');
{
  const cases = [
    // v4.17.1: a word of the section changed is the person's own text (block_custom).
    ['a word changed', CUR.replace('first action', 'second action'), 'block_custom'],
    ['the section twice', CUR + '\n' + CUR, 'block_twice'],
    ['another project', AI.composeAgentInstructionsFull({ domain: D, project: 'other-site' }), 'block_wrong_project'],
  ];
  for (const [name, text, code] of cases) {
    reset();
    writeFileSync(MK, `${D}/${PJ}\n`);
    writeFileSync(AG, `# Mine\n\n${text}`);
    const before = sha(AG);
    const { preview } = await apply(input());
    const it = item(preview, 'instructions:AGENTS.md');
    // v4.17.1 FIX1 (B1, A30): the person's own text is not a need — nothing to do, never a refusal.
    eq(`${name} → ${code}`, [it.action, it.reason], [code === 'block_custom' ? 'none' : 'refuse', code]);
    eq(`${name}: byte-identical`, sha(AG), before);
  }
  reset();
  writeFileSync(MK, `${D}/${PJ}\n`);
  writeFileSync(AG, `# Mine\n\n${CUR.replace('first action', 'second action')}`);
  const e = item(planSetup(input()), 'instructions:AGENTS.md');
  eq('block_custom: Copy the new text', e.copyText, CUR);
  // The current section with the person's words ADDED (a negation included) is current, with their edits: nothing to do.
  writeFileSync(AG, `# Mine\n\n${CUR.replace('before you read code', 'before you read code (never on Fridays)')}`);
  const ed0 = sha(AG);
  eq('the current section with words added → none (current, with your edits)', item(planSetup(input()), 'instructions:AGENTS.md').action, 'none');
  await apply(input());
  eq('…byte-identical', sha(AG), ed0);
  // A known composition that is only the START of a longer, edited block.
  reset();
  writeFileSync(MK, `${D}/${PJ}\n`);
  const shortOld = render({ paragraphs: [HISTORY[0].template] });
  writeFileSync(AG, `# Mine\n\n${shortOld}\nAnd call save_working_state on Fridays too.\n\n## Mine again\n`);
  const b0 = sha(AG);
  eq('a known composition followed by more block text (the person\'s edit) → block_custom', item(planSetup(input({ knownBlocks: [{ id: 'short', paragraphs: [HISTORY[0].template] }] })), 'instructions:AGENTS.md').reason, 'block_custom');
  await apply(input({ knownBlocks: [{ id: 'short', paragraphs: [HISTORY[0].template] }] }));
  eq('…byte-identical', sha(AG), b0);
  writeFileSync(AG, `# Mine\n\n${shortOld}\n## Mine again\nWe use save_working_state in CI notes.\n`);
  eq('block words under the NEXT heading are the person\'s own section: replaced', item(planSetup(input({ knownBlocks: [{ id: 'short', paragraphs: [HISTORY[0].template] }] })), 'instructions:AGENTS.md').action, 'update');
  // Caps.
  reset();
  writeFileSync(MK, `${D}/${PJ}\n`);
  writeFileSync(AG, 'x'.repeat(32 * 1024 - 100) + '\n');
  const before = sha(AG);
  eq('Codex 32 KiB: the section would end past the cap → block_cap', item(planSetup(input()), 'instructions:AGENTS.md').reason, 'block_cap');
  eq('block_cap: byte-identical after apply', (await apply(input()), sha(AG)), before);
  writeFileSync(AG, 'x'.repeat(23700) + '\n');
  eq('Codex alone: 23,700 bytes + the section fit 32 KiB', item(planSetup(input()), 'instructions:AGENTS.md').action, 'add');
  eq('Codex + Antigravity share AGENTS.md: the smaller cap (24,000) → block_cap', item(planSetup(input({ harnesses: ['codex', 'antigravity'] })), 'instructions:AGENTS.md').reason, 'block_cap');
  // Marker.
  reset();
  writeFileSync(MK, 'other-domain/other\n');
  const m = planSetup(input());
  eq('a marker naming another project → marker_wrong_project', [item(m, 'marker').reason, item(m, 'instructions:AGENTS.md').reason], ['marker_wrong_project', 'marker_wrong_project']);
  writeFileSync(MK, `${PJ}\n`);
  eq('a marker naming this project (short form) → none', item(planSetup(input()), 'marker').action, 'none');
  // Folder.
  // v4.17.1 (A11): no folder on this computer is not a failure — the part WAITS for it (the flow asks).
  const wait = (o) => { const it = planSetup(input(o)).items[0]; return [it.action, it.reason, it.was, it.needsFolder]; };
  eq('no folder → waits for the folder (was repo_not_set)', wait({ repo: undefined }), ['wait', 'folder_needed', 'repo_not_set', true]);
  eq('a relative folder → waits for the folder (was repo_not_set)', wait({ repo: 'exhibit-site' }), ['wait', 'folder_needed', 'repo_not_set', true]);
  eq('a folder that is gone → waits for the folder (was repo_missing)', wait({ repo: path.join(W.TMP, 'gone') }), ['wait', 'folder_needed', 'repo_missing', true]);
  ok('…the plan says so, and nothing is refused for it', planSetup(input({ repo: undefined })).needsFolder === true && planSetup(input({ repo: undefined })).refusals.length === 0);
  eq('no project → project_not_set', planSetup(input({ project: undefined })).items.map((i) => i.reason), ['project_not_set']);
  reset();
  const target = path.join(W.TMP, 'shared-agents.md');
  writeFileSync(target, '# shared\n');
  symlinkSync(target, AG);
  writeFileSync(MK, `${D}/${PJ}\n`);
  eq('a linked AGENTS.md → symlink', item(planSetup(input()), 'instructions:AGENTS.md').reason, 'symlink');
  await apply(input());
  eq('the link target untouched', read(target), '# shared\n');
  rmSync(AG);
}

section('§4b F1: the knowledge folder, home and a harness\'s own folder are never a project\'s folder');
{
  const DOMS = process.env.CURATOR_TEST_DOMAINS_DIR;
  const SCHEMA = '# Domain schema\n\nEntities are people.\n';
  const dom = path.join(DOMS, 'shared-team');
  mkdirSync(dom, { recursive: true });
  writeFileSync(path.join(dom, 'CLAUDE.md'), SCHEMA);
  const around = path.dirname(DOMS);
  for (const seg of [['.claude'], ['.codex'], ['.gemini'], ['.cursor'], ['.agents'], ['.config', 'opencode'], ['.claude', 'projects']]) mkdirSync(path.join(HOME, ...seg), { recursive: true });
  const cases = [
    ['the knowledge folder itself (default getDomainsDir)', DOMS, 'repo_knowledge_folder', {}],
    ['a domain folder (a schema CLAUDE.md)', dom, 'repo_knowledge_folder', {}],
    // Only where the disk ignores case (macOS, Windows): on Linux an upper-cased path is a different, missing folder.
    ...(existsSync(DOMS.toUpperCase()) ? [['the knowledge folder, named in another case (case-insensitive disk)', DOMS.toUpperCase(), 'repo_knowledge_folder', {}]] : []),
    ['an explicit domainsDir', REPO, 'repo_knowledge_folder', { domainsDir: path.dirname(REPO) }],
    ['no knowledge folder known → refused (fail closed)', REPO, 'repo_knowledge_folder', { domainsDir: null }],
    ['home', HOME, 'repo_is_home', { domainsDir: path.join(W.TMP, 'elsewhere') }],
    ['~/.claude (Claude Code\'s global memory)', path.join(HOME, '.claude'), 'repo_harness_folder', {}],
    ['inside ~/.claude', path.join(HOME, '.claude', 'projects'), 'repo_harness_folder', {}],
    ['~/.codex', path.join(HOME, '.codex'), 'repo_harness_folder', {}],
    ['~/.gemini', path.join(HOME, '.gemini'), 'repo_harness_folder', {}],
    ['~/.cursor', path.join(HOME, '.cursor'), 'repo_harness_folder', {}],
    ['~/.agents', path.join(HOME, '.agents'), 'repo_harness_folder', {}],
    ['~/.config/opencode', path.join(HOME, '.config', 'opencode'), 'repo_harness_folder', {}],
  ];
  for (const [name, repo, code, o] of cases) {
    const p = planSetup(input({ repo, harnesses: ['claude-code', 'codex'], ...o }));
    eq(`${name} → ${code}`, p.items.map((i) => [i.id, i.action, i.reason]), [['instructions', 'refuse', code]]);
    ok(`${name}: said in Simple and Pro`, !!p.items[0].words.simple && !/Not done/.test(p.items[0].words.simple) && p.items[0].words.pro.includes(code));
  }
  // A link to the knowledge folder is caught on its REAL path.
  const link = path.join(W.TMP, 'looks-like-a-repo');
  symlinkSync(dom, link);
  eq('a link to a domain folder → repo_knowledge_folder (real path)', planSetup(input({ repo: link })).items[0].reason, 'repo_knowledge_folder');
  // Applied: nothing in the domain folder changes, no marker appears.
  const before = sha(path.join(dom, 'CLAUDE.md'));
  const pl = planSetup(input({ repo: dom, harnesses: ['claude-code'] }));
  const r = await applySetup(input({ repo: dom, harnesses: ['claude-code'] }), {}, { expectBasis: pl.basis });
  eq('apply into a domain folder: refused, nothing written', [r.runId, sha(path.join(dom, 'CLAUDE.md')), existsSync(path.join(dom, '.curator-project'))], [null, before, false]);
  // N1: a folder that merely HOLDS the knowledge folder (a repository whose own domains/ is it) is fine.
  eq('a folder that holds the knowledge folder → planned (N1)', (() => { const hold = path.join(HOME, 'code', 'holder'); mkdirSync(path.join(hold, 'domains'), { recursive: true }); return planSetup(input({ repo: hold, domainsDir: path.join(hold, 'domains') })).items.map((i) => i.action); })(), ['add', 'add']);
  // N2: identity, not spelling — the macOS firmlink spelling of a refused folder (real disk, skipped when absent).
  if (process.platform === 'darwin' && existsSync('/System/Volumes/Data' + dom)) {
    const fl = '/System/Volumes/Data' + dom;
    eq('N2: a domain folder via /System/Volumes/Data → repo_knowledge_folder', planSetup(input({ repo: fl })).items[0].reason, 'repo_knowledge_folder');
    const hf = path.join(HOME, '.claude');
    if (existsSync('/System/Volumes/Data' + hf)) eq('N2: ~/.claude via /System/Volumes/Data → repo_harness_folder', planSetup(input({ repo: '/System/Volumes/Data' + hf })).items[0].reason, 'repo_harness_folder');
    else console.log('  skip  N2 harness firmlink: this temp home is not under the firmlinked volume');
  } else console.log('  skip  N2 firmlink: not macOS or no /System/Volumes/Data here');
  // N2, Windows forms on a fake disk (not run on Windows).
  {
    const { repoPlaceRefusal } = await import('../src/brain/setup-install/section-write.js');
    const dirs = new Set(['C:\\', 'C:\\Users', 'C:\\Users\\tali', 'C:\\Users\\tali\\.claude', 'C:\\Users\\tali\\code', 'C:\\Users\\tali\\code\\proj', 'C:\\Users\\tali\\Curator', 'C:\\Users\\tali\\Curator\\domains']);
    const alias = { 'c:\\users\\tali~1': 'C:\\Users\\tali' };
    const ids = new Map([...dirs].map((d, i) => [d.toLowerCase(), 100 + i]));
    const canon = (p) => { let k = p.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase(); for (const [a, b] of Object.entries(alias)) if (k.startsWith(a)) k = b.toLowerCase() + k.slice(a.length); return k; };
    const io = {
      lstat: (p) => { const k = canon(p); if (!ids.has(k)) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); return { ino: ids.get(k), dev: 7, isSymbolicLink: () => false, isDirectory: () => true }; },
      realpath: (p) => { const k = canon(p); if (!ids.has(k)) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); return p; },
    };
    const w = (repo, o = {}) => repoPlaceRefusal(repo, { home: 'C:\\Users\\tali', domainsDir: 'C:\\Users\\tali\\Curator\\domains', platform: 'win32', io, ...o });
    eq('N2 win: an ordinary project folder is allowed', w('C:\\Users\\tali\\code\\proj'), null);
    eq('N2 win: a folder that holds the knowledge folder is allowed', w('C:\\Users\\tali\\Curator'), null);
    eq('N2 win: the knowledge folder is refused', w('C:\\Users\\tali\\Curator\\domains'), 'repo_knowledge_folder');
    eq('N2 win: an 8.3 name for .claude is refused (same folder)', w('C:\\Users\\tali~1\\.claude'), 'repo_harness_folder');
    eq('N2 win: \\\\?\\ prefix is refused', w('\\\\?\\C:\\Users\\tali\\.claude'), 'repo_odd_path');
    eq('N2 win: \\\\.\\ prefix is refused', w('\\\\.\\C:\\Users\\tali\\.claude'), 'repo_odd_path');
    eq('N2 win: a trailing dot is refused', w('C:\\Users\\tali\\.claude.'), 'repo_odd_path');
    eq('N2 win: a trailing space is refused', w('C:\\Users\\tali\\code\\proj '), 'repo_odd_path');
  }
  // A folder inside home that is none of these is still fine.
  const fine = path.join(HOME, 'code', 'site');
  mkdirSync(fine, { recursive: true });
  eq('a project folder inside home → planned', planSetup(input({ repo: fine })).items.map((i) => i.action), ['add', 'add']);
  eq('F5: Pro words show the folder\'s ~ path', planSetup(input({ repo: fine })).items.map((i) => i.words.pro.split(' — ')[0]), ['~/code/site/.curator-project', '~/code/site/AGENTS.md']);
  eq('a folder whose name only starts like the knowledge folder → planned', planSetup(input({ repo: (mkdirSync(DOMS + '-site', { recursive: true }), DOMS + '-site') })).items.map((i) => i.action), ['add', 'add']);
}

section('§4c L6: the marker is never rewritten by its executor');
{
  const { execMarker } = await import('../src/brain/setup-install/section-write.js');
  reset();
  writeFileSync(MK, 'other-domain/other\n');
  const cur = createHash('sha256').update(readFileSync(MK)).digest('hex');
  // An item whose basis IS the existing marker's bytes: the compare-and-swap passes,
  // so only the executor's own "create only" check stands between it and a rewrite.
  const r = execMarker({ file: MK, basis: cur, _next: Buffer.from(`${D}/${PJ}\n`) }, { io: (await import('../src/brain/setup-install/common.js')).defaultIO(), platform: 'darwin', runDir: path.join(W.UD, 'l6-run'), slot: 1 });
  eq('an existing marker → refused config_changed', [r.outcome, r.reason], ['refused', 'config_changed']);
  eq('…its line unchanged', read(MK), 'other-domain/other\n');
  rmSync(MK);
}

section('§5 M9: the person\'s bytes outside the section');
{
  reset();
  writeFileSync(MK, `${D}/${PJ}\n`);
  writeFileSync(AG, `# Mine\n\n${OLD[0]}\n## After\n`);
  const plan = planSetup(input());
  plan.items = plan.items.map((it) => (it.id === 'instructions:AGENTS.md'
    ? { ...it, _next: Buffer.from(it._next.toString('utf8').replace('# Mine', '# MINE')) } : it));
  const before = sha(AG);
  const r = await executeSetup(plan);
  eq('M9: a plan that changes the person\'s text is refused', r.results.find((x) => x.id === 'instructions:AGENTS.md').reason, 'structure_changed');
  eq('M9: byte-identical', sha(AG), before);
}

section('§6 Undo');
{
  reset();
  const { res } = await apply(input());
  const u = planUndo(res.runId, { home: HOME, platform: 'darwin' });
  eq('undo: remove the two created files', u.items.map((i) => i.action), ['remove', 'remove']);
  const r = await executeUndo(res.runId, { home: HOME, platform: 'darwin' }, { expectBasis: u.basis });
  eq('both gone', [r.ok, existsSync(AG), existsSync(MK)], [true, false, false]);
  writeFileSync(AG, '# Mine\n');
  writeFileSync(MK, `${D}/${PJ}\n`);
  const { res: res2 } = await apply(input());
  const r2 = await executeUndo(res2.runId, { home: HOME, platform: 'darwin' });
  eq('undo of an append: the exact old bytes', [r2.ok, read(AG)], [true, '# Mine\n']);
}

const problems = realHomeProblems(REAL);
ok('the real home is untouched', problems.length === 0, problems.join('; '));
done('test-setup-install-section');
