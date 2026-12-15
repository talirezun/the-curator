#!/usr/bin/env node
/**
 * test-setup-install-skills.js — OFFLINE. The SKILLS writer
 * (src/brain/setup-install/skills-copy.js) on a real disk inside a scratch
 * fake home, copying this install's own skills/ folder.
 *
 * What it proves:
 *   §1 create at user level (files 0644, folders 0755), byte-equal to the shipped skill;
 *      ONE ~/.agents/skills copy for Codex + Cursor + OpenCode (de-duplicated); none when equal
 *   §2 a folder that is a known shipped version is replaced, the old folder copied into the
 *      run's backup first; the OS's own files (.DS_Store) never make a folder "edited"
 *   §3 an edited folder is refused `skills_changed` and left byte-identical (M7); only the
 *      second confirm ("Replace my copy") replaces it, the person's copy kept in the backup
 *   §4 links refused: the skill folder, the root, a file inside; outside home refused
 *   §5 Undo: a created folder is removed; a replaced one comes back; refused after a change
 *   §6 the Claude app's skills are an upload (`upload_only`); Windows cells unverified
 *   §7 known-skills.json: every release's versions, the current shipped folder counted known
 *   §5b L1: a failed replace removes only the files it was writing; a file that appeared in
 *      the folder meanwhile is kept, the old folder put back
 *   and the real home is untouched.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeWorld, snapshotReal, realHomeProblems, counter } from './test-helpers/setup-install-world.js';
import { makeLocations } from './test-helpers/setup-locations-stub.js';

const REAL = snapshotReal();
const W = makeWorld('skills');
const { ok, eq, section, done } = counter();
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { applySetup, planUndo, executeUndo } = await import('../src/brain/setup-install/execute.js');
const SC = await import('../src/brain/setup-install/skills-copy.js');

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(REPO, 'skills');
const LOC = makeLocations();
const HOME = W.HOME;
const AGENTS = path.join(HOME, '.agents', 'skills');
const LAUNCH = { command: '/app/node', args: ['/app/mcp/server.js'] };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const input = (o = {}) => ({ harnesses: ['codex'], role: 'build', parts: ['skills'], platform: 'darwin', home: HOME, env: {}, launch: LAUNCH, locations: LOC, skillsSource: SRC, ...o });
async function apply(inp) {
  const preview = planSetup(inp);
  return { preview, res: await applySetup(inp, {}, { expectBasis: preview.basis }) };
}
function sig(dir) {
  const out = [];
  const walk = (d, rel) => { for (const n of readdirSync(d).sort()) { const a = path.join(d, n); const st = statSync(a); if (st.isDirectory()) walk(a, `${rel}${n}/`); else out.push(`${rel}${n}:${sha(readFileSync(a))}`); } };
  walk(dir, '');
  return out.join('\n');
}
const mode = (p) => statSync(p).mode & 0o777;

section('§1 create, de-duplicated, none when equal');
{
  const { preview, res } = await apply(input({ harnesses: ['codex', 'cursor', 'opencode'] }));
  const sk = preview.items.filter((i) => i.part === 'skills');
  eq('two items (one per skill), not six', sk.length, 2);
  eq('each serves all three harnesses', sk[0].harnesses, ['codex', 'cursor', 'opencode']);
  eq('both created', res.results.map((r) => r.outcome), ['created', 'created']);
  for (const n of ['my-curator', 'curator-continuity']) {
    eq(`${n}: byte-equal to the shipped folder`, sig(path.join(AGENTS, n)), sig(path.join(SRC, n)));
  }
  eq('files 0644', mode(path.join(AGENTS, 'my-curator', 'SKILL.md')), 0o644);
  eq('folders 0755', mode(path.join(AGENTS, 'my-curator')), 0o755);
  const k = await apply(input({ role: 'knowledge' }));
  eq('knowledge role: both as for every role (v4.19.0, F24), already there → none', k.preview.items.map((i) => [i.skillName, i.action]), [['my-curator', 'none'], ['curator-continuity', 'none']]);
  ok('only our two folders exist in the root', readdirSync(AGENTS).sort().join(',') === 'curator-continuity,my-curator');
}

section('§2 a known shipped version is replaced; the old folder backed up first');
{
  const f = path.join(AGENTS, 'my-curator');
  rmSync(f, { recursive: true });
  mkdirSync(f, { recursive: true });
  writeFileSync(path.join(f, 'SKILL.md'), readFileSync(path.join(SRC, 'my-curator', 'SKILL.md')));
  writeFileSync(path.join(f, '.DS_Store'), 'finder');
  const before = sig(f);
  const { preview, res } = await apply(input({ role: 'knowledge' }));
  eq('a subset of a shipped version (+ .DS_Store) → update', preview.items[0].action, 'update');
  eq('written', res.results[0].outcome, 'written');
  eq('now the shipped folder', sig(f), sig(path.join(SRC, 'my-curator')));
  eq('the old folder is in the backup, byte for byte', sig(res.results[0].backup), before);
  ok('the backup is in user data', res.results[0].backup.startsWith(W.UD));
}

section('§3 an edited folder is refused (M7); Replace my copy after a second confirm');
{
  const f = path.join(AGENTS, 'my-curator');
  writeFileSync(path.join(f, 'SKILL.md'), `${readFileSync(path.join(SRC, 'my-curator', 'SKILL.md'), 'utf8')}\nMy own rule.\n`);
  const before = sig(f);
  const { preview, res } = await apply(input({ role: 'knowledge' }));
  eq('M7: edited → skills_newer_or_changed', [preview.items[0].action, preview.items[0].reason], ['refuse', 'skills_newer_or_changed']);
  eq('M7: nothing executed', res.results[0].outcome, 'refused');
  eq('M7: byte-identical', sig(f), before);
  writeFileSync(path.join(f, 'extra-notes.md'), 'mine');
  const before2 = sig(f);
  eq('an extra file of the person\'s → skills_newer_or_changed', planSetup(input({ role: 'knowledge' })).items[0].reason, 'skills_newer_or_changed');
  const r = await apply(input({ role: 'knowledge', replaceEdited: { 'my-curator': true } }));
  eq('second confirm → update, replacingEdited', [r.preview.items[0].action, r.preview.items[0].replacingEdited], ['update', true]);
  eq('replaced', sig(f), sig(path.join(SRC, 'my-curator')));
  eq('the person\'s copy is in the backup', sig(r.res.results[0].backup), before2);
  ok('matchesKnownVersion: an unknown file is never known', !SC.matchesKnownVersion({ 'a.md': { sha: 'x' } }, [{ 'a.md': 'y' }]));
}

section('§4 links and outside home');
{
  const elsewhere = path.join(W.TMP, 'elsewhere-skill');
  mkdirSync(elsewhere, { recursive: true });
  writeFileSync(path.join(elsewhere, 'SKILL.md'), 'x');
  const cc = path.join(AGENTS, 'curator-continuity');
  rmSync(cc, { recursive: true });
  symlinkSync(elsewhere, cc);
  eq('a linked skill folder → symlink', planSetup(input()).items.find((i) => i.skillName === 'curator-continuity').reason, 'symlink');
  rmSync(cc);
  mkdirSync(cc);
  symlinkSync(path.join(W.TMP, 'elsewhere-skill', 'SKILL.md'), path.join(cc, 'SKILL.md'));
  eq('a link inside the folder → symlink', planSetup(input()).items.find((i) => i.skillName === 'curator-continuity').reason, 'symlink');
  rmSync(cc, { recursive: true });
  const H2 = path.join(W.TMP, 'home2');
  mkdirSync(H2);
  symlinkSync(elsewhere, path.join(H2, '.agents'));
  const p2 = planSetup(input({ home: H2 }));
  ok('a linked root (~/.agents) → symlink for every skill', p2.items.every((i) => i.reason === 'symlink'));
  const badLoc = { ...LOC, resolveLocation: (h, part, o) => (part === 'skills' ? { ok: true, abs: path.join(W.TMP, 'outside'), display: 'x', verified: true, write: true } : LOC.resolveLocation(h, part, o)) };
  ok('outside home → outside_home', planSetup(input({ locations: badLoc })).items.every((i) => i.reason === 'outside_home'));
  ok('nothing was written through the links', readdirSync(elsewhere).join(',') === 'SKILL.md' && readFileSync(path.join(elsewhere, 'SKILL.md'), 'utf8') === 'x');
}

section('§5 Undo');
{
  rmSync(AGENTS, { recursive: true, force: true });
  const { res } = await apply(input({ role: 'knowledge' }));
  const u = planUndo(res.runId, { home: HOME, platform: 'darwin' });
  eq('undo of a created folder: remove', [u.ok, u.items[0].action], [true, 'remove']);
  const r = await executeUndo(res.runId, { home: HOME, platform: 'darwin' }, { expectBasis: u.basis });
  eq('removed', [r.ok, existsSync(path.join(AGENTS, 'my-curator'))], [true, false]);
  // Replace a known version, then undo → the earlier folder returns.
  const f = path.join(AGENTS, 'my-curator');
  mkdirSync(f, { recursive: true });
  writeFileSync(path.join(f, 'SKILL.md'), readFileSync(path.join(SRC, 'my-curator', 'SKILL.md')));
  const before = sig(f);
  const { res: res2 } = await apply(input({ role: 'knowledge' }));
  const r2 = await executeUndo(res2.runId, { home: HOME, platform: 'darwin' });
  eq('undo of a replace: the earlier folder is back, byte for byte', [r2.ok, sig(f)], [true, before]);
  const { res: res3 } = await apply(input({ role: 'knowledge' }));
  writeFileSync(path.join(f, 'SKILL.md'), 'changed after');
  const u3 = planUndo(res3.runId, { home: HOME, platform: 'darwin' });
  eq('changed since → refused, nothing offered', [u3.ok, u3.refusals[0].reason], [false, 'changed_since']);
}

section('§5b L1: a failed replace puts the old folder back and keeps a file that appeared meanwhile');
{
  const { defaultIO } = await import('../src/brain/setup-install/common.js');
  const folder = path.join(HOME, 'l1-skill');
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, 'SKILL.md'), 'old skill\n');
  writeFileSync(path.join(folder, 'notes.md'), 'old notes\n');
  const cur = SC.listTree(folder, defaultIO());
  const files = { 'SKILL.md': { bytes: Buffer.from('new skill\n') }, 'extra/ref.md': { bytes: Buffer.from('new ref\n') }, 'z.md': { bytes: Buffer.from('new z\n') } };
  let n = 0;
  const base = defaultIO();
  const io = { ...base, writeExclusive: (p, b, m) => {
    if (p.startsWith(folder + path.sep)) {
      n++;
      if (n === 3) { writeFileSync(path.join(folder, 'mine.md'), 'the person wrote this just now\n'); throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); }
    }
    return base.writeExclusive(p, b, m);
  } };
  const r = SC.replaceTree({ file: folder, basis: SC.treeHash(cur) }, files, { io, platform: 'darwin', home: HOME, runDir: path.join(W.UD, 'l1-run'), slot: 1 });
  eq('the replace failed and said so; the old folder was put back', [r.outcome, r.reason, r.restored], ['refused', 'write_failed', true]);
  eq('the old files are back, byte for byte', [readFileSync(path.join(folder, 'SKILL.md'), 'utf8'), readFileSync(path.join(folder, 'notes.md'), 'utf8')], ['old skill\n', 'old notes\n']);
  ok('the file that appeared meanwhile is KEPT', existsSync(path.join(folder, 'mine.md')) && readFileSync(path.join(folder, 'mine.md'), 'utf8').startsWith('the person'));
  ok('none of the half-written new files is left', !existsSync(path.join(folder, 'extra', 'ref.md')) && !existsSync(path.join(folder, 'z.md')));
  rmSync(folder, { recursive: true, force: true });
}

section('§6 the Claude app, Windows');
{
  const p = planSetup(input({ harnesses: ['claude-desktop'], role: 'knowledge' }));
  eq('Claude app skills → upload_only (manual)', [p.items[0].method, p.items[0].reason], ['manual', 'upload_only']);
  eq('…and ONE line for both skills, whatever the role: it is one step, said once (v4.19.0)', ['knowledge', 'build'].map((role) => planSetup(input({ harnesses: ['claude-desktop'], role })).items.filter((i) => i.reason === 'upload_only').length), [1, 1]);
  const w = planSetup(input({ platform: 'win32' }));
  ok('Windows skills folders are not verified → location_unverified', w.items.every((i) => i.reason === 'location_unverified'));
}

section('§7 known-skills.json');
{
  const k = SC.knownSkillVersions();
  ok('both skills have several shipped versions', (k['my-curator'] || []).length > 3 && (k['curator-continuity'] || []).length > 3);
  ok('v4.15.0 is listed', (k['my-curator'] || []).some((v) => v.to === 'v4.15.0' || v.from === 'v4.15.0'));
  ok('every version names files with sha256 hashes', Object.values(k).flat().every((v) => Object.values(v.files).every((h) => /^[0-9a-f]{64}$/.test(h))));
}

// The generator compares ONLY shipped release tags (never the working tree), so a
// skill edit does not turn this red; a new release tag without regenerating does.
// A checkout without tags (a shallow CI clone) cannot be checked and skips.
{
  const { execFileSync, spawnSync } = await import('node:child_process');
  let tags = '';
  try { tags = execFileSync('git', ['tag', '--list', 'v[0-9]*'], { cwd: REPO, encoding: 'utf8' }).trim(); } catch { /* not a git checkout */ }
  if (!tags) console.log('  - known-skills.json vs release tags: skipped (no release tags in this checkout)');
  else {
    const r = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'gen-known-skills.mjs'), '--check'], { cwd: REPO, encoding: 'utf8' });
    ok('known-skills.json equals what scripts/gen-known-skills.mjs makes from the release tags', r.status === 0, (r.stderr || r.stdout || '').trim());
  }
}

// The check's rule, in a throwaway git repo: a tag equal to the working tree never
// reddens it (a release tag cut before regeneration); a tag with content neither
// listed nor current does.
{
  const { execFileSync } = await import('node:child_process');
  const GEN = await import('./gen-known-skills.mjs');
  const R = path.join(W.TMP, 'gen-repo');
  mkdirSync(path.join(R, 'skills', 'my-curator'), { recursive: true });
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: R, encoding: 'utf8' });
  const skill = (t) => writeFileSync(path.join(R, 'skills', 'my-curator', 'SKILL.md'), t);
  g('init', '-q'); skill('one\n'); g('add', '-A'); g('commit', '-qm', 'one'); g('tag', 'v1.0.0');
  const FILE = path.join(R, 'known.json');
  writeFileSync(FILE, GEN.generate(R));
  eq('freshly generated: nothing missing', GEN.checkKnown(R, FILE), []);
  skill('two\n'); g('add', '-A'); g('commit', '-qm', 'two'); g('tag', 'v1.1.0');
  eq('a new tag equal to the working tree (file not regenerated) stays green', GEN.checkKnown(R, FILE), []);
  skill('three\n'); g('add', '-A'); g('commit', '-qm', 'three'); g('tag', 'v1.2.0');
  skill('four, not yet committed\n');
  const bad = GEN.checkKnown(R, FILE);
  ok('a tag holding content neither listed nor current is red, and names it', bad.length === 2 && bad[0].includes('v1.1.0') && bad[1].includes('v1.2.0'), bad.join('; '));
  writeFileSync(FILE, GEN.generate(R));
  eq('regenerating clears it', GEN.checkKnown(R, FILE), []);
}

const problems = realHomeProblems(REAL);
ok('the real home is untouched', problems.length === 0, problems.join('; '));
done('test-setup-install-skills');
