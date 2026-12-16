#!/usr/bin/env node
/**
 * test-skills-status.js — OFFLINE. v4.17.0 package I (owner A9, contract
 * §3.5.2, §9.6): the skills STATUS in the contract's shape, gentle.
 *
 *   §1 skillsStatus over installed records: current · older · newer-or-changed
 *      · missing, with version / appVersion; older is READY with the quiet
 *      chip "update" (never needs-you, never ◆); only missing needs you; the
 *      role's needed names only
 *   §2 the version stamp: `<!-- curator-skill X.Y.Z -->` read (newer vs
 *      changed); skills/build.mjs --stamp writes exactly one line, idempotent
 *   §3 the installer: a copy matching nothing known → `skills_newer_or_changed`,
 *      byte-identical; Replace (replaceEdited) over a copy stamped LATER says
 *      "This puts back an older copy"; an older known copy updates normally
 */
import { makeWorld, counter, snapshotReal, realHomeProblems } from './test-helpers/setup-install-world.js';
import { mkdirSync, writeFileSync, readFileSync, rmSync, cpSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const W = makeWorld('skillstatus');
const REAL = snapshotReal();
const { ok, eq, section, done } = counter();
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const S = await import('../src/brain/setup-check.js');
const SV = await import('../src/brain/skill-versions.js');
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { makeLocations } = await import('./test-helpers/setup-locations-stub.js');

section('§1 skillsStatus');
{
  const rec = (skill, status, extra = {}) => ({ skill, status, ...extra });
  const st = (list, o = {}) => S.skillsStatus(list, { appVersion: '4.17.0', ...o });
  const cur = st([rec('my-curator', 'current'), rec('curator-continuity', 'current')]);
  eq('both current → current, ready, version = the app\'s', [cur.status, cur.state, cur.version, cur.appVersion, cur.chip], ['current', 'ready', '4.17.0', '4.17.0', undefined]);
  const old = st([rec('my-curator', 'older', { knownFrom: 'v4.15.0', knownTo: 'v4.16.2' }), rec('curator-continuity', 'current')]);
  eq('an earlier shipped copy → older, READY, the quiet chip "update", the version it shipped in', [old.status, old.state, old.chip, old.version], ['older', 'ready', 'update', '4.16.2']);
  ok('…its words: "Update available · still works" (never "old", never a need)', old.words.simple === S.SKILLS_UPDATE_WORD && !/needs|old\b/i.test(old.words.simple));
  ok('…Pro names the versions ("4.16.2 → 4.17.0")', /4\.16\.2 → 4\.17\.0/.test(old.words.pro), old.words.pro);
  const part = st([rec('my-curator', 'partial'), rec('curator-continuity', 'current')]);
  eq('a partial earlier copy is older too (still loads)', [part.status, part.state], ['older', 'ready']);
  const nw = st([rec('my-curator', 'unknown', { stamp: '4.18.0' }), rec('curator-continuity', 'older', { knownTo: 'v4.16.0' })]);
  eq('matches nothing known → newer-or-changed, READY (beats an older sibling), the stamp as its version', [nw.status, nw.state, nw.version], ['newer-or-changed', 'ready', '4.18.0']);
  const miss = st([rec('my-curator', 'current')]);
  eq('★ F24: one of the two absent → missing, needs-you, "1 of 2 skills", never "No skills"', [miss.status, miss.state, miss.words.simple, miss.missing], ['missing', 'needs-you', '1 of 2 skills', ['curator-continuity']]);
  eq('both absent → "No skills"', st([]).words.simple, 'No skills');
  const inc = st([rec('my-curator', 'current'), rec('curator-continuity', 'incomplete')]);
  eq('a copy that cannot load counts as absent', inc.status, 'missing');
  eq('only the role\'s needed names count (knowledge: my-curator)', st([rec('my-curator', 'current')], { need: ['my-curator'] }).status, 'current');
  ok('older is never needs-you, whatever else is current', ['older', 'partial'].every((k) => st([rec('my-curator', k), rec('curator-continuity', k)]).state === 'ready'));
}

{
  // The classifier underneath (by KNOWN VERSIONS, never "equal or not").
  const app = { 'SKILL.md': 'a2' };
  const versions = [{ from: 'v4.15.0', to: 'v4.15.3', files: { 'SKILL.md': 'a1' } }, { from: 'v4.16.0', to: 'v4.16.2', files: { 'SKILL.md': 'a2' } }];
  eq('an earlier known version → older (not "differs")', SV.classifySkillFiles({ 'SKILL.md': 'a1' }, app, versions).status, 'older');
  eq('a version listed after this app\'s copy → unknown (newer, never older)', SV.classifySkillFiles({ 'SKILL.md': 'a3' }, app, [...versions, { from: 'v4.18.0', to: 'v4.18.0', files: { 'SKILL.md': 'a3' } }]).status, 'unknown');
  eq('…and the whole chain: older → skillsStatus older, ready', S.skillsStatus([{ skill: 'my-curator', ...SV.classifySkillFiles({ 'SKILL.md': 'a1' }, app, versions) }], { need: ['my-curator'] }).state, 'ready');
}

section('§2 the version stamp');
{
  eq('read', [SV.readSkillStamp('x\n<!-- curator-skill 4.17.0 -->\n'), SV.readSkillStamp('x'), SV.readSkillStamp('<!--curator-skill 10.2.3-->')], ['4.17.0', null, '10.2.3']);
  eq('compareSemver', [SV.compareSemver('4.17.0', '4.16.9'), SV.compareSemver('4.9.0', '4.10.0'), SV.compareSemver('1.0.0', '1.0.0'), SV.compareSemver(null, '1.0.0')], [1, -1, 0, -1]);
  const copy = path.join(W.TMP, 'skills-copy');
  cpSync(path.join(ROOT, 'skills'), copy, { recursive: true });
  const before = readFileSync(path.join(copy, 'my-curator', 'SKILL.md'), 'utf8');
  execFileSync(process.execPath, [path.join(copy, 'build.mjs'), '--stamp', '4.17.0'], { stdio: 'pipe' });
  const once = readFileSync(path.join(copy, 'my-curator', 'SKILL.md'), 'utf8');
  execFileSync(process.execPath, [path.join(copy, 'build.mjs'), '--stamp', '4.17.0'], { stdio: 'pipe' });
  eq('--stamp is idempotent', readFileSync(path.join(copy, 'my-curator', 'SKILL.md'), 'utf8'), once);
  // The repo's own SKILL.md already carries the current release's stamp (any
  // version): the body is what comes before it, so this never pins a version.
  const body = before.replace(/\n?<!--\s*curator-skill\s+\d+\.\d+\.\d+\s*-->\s*$/, '').replace(/\s*$/, '');
  ok('--stamp adds exactly one line at the end; the body before it is unchanged', once.startsWith(body) && once.endsWith('\n\n<!-- curator-skill 4.17.0 -->\n') && once.match(/curator-skill/g).length === 1);
  execFileSync(process.execPath, [path.join(copy, 'build.mjs'), '--stamp', '4.18.1'], { stdio: 'pipe' });
  const again = readFileSync(path.join(copy, 'my-curator', 'SKILL.md'), 'utf8');
  ok('a new version replaces the stamp (never two)', again.match(/curator-skill/g).length === 1 && SV.readSkillStamp(again) === '4.18.1');
  let code = 0;
  try { execFileSync(process.execPath, [path.join(copy, 'build.mjs'), '--stamp-check', '4.17.0'], { stdio: 'pipe' }); } catch (e) { code = e.status; }
  eq('--stamp-check exits 1 on another version', code, 1);
}

section('§3 the installer never downgrades, and says so');
{
  const SRC = path.join(W.TMP, 'src-skills');
  const appSkill = '---\nname: my-curator\n---\nbody\n\n<!-- curator-skill 4.17.0 -->\n';
  mkdirSync(path.join(SRC, 'my-curator'), { recursive: true });
  writeFileSync(path.join(SRC, 'my-curator', 'SKILL.md'), appSkill);
  const ROOTS = path.join(W.HOME, '.agents', 'skills', 'my-curator');
  const put = (text) => { rmSync(ROOTS, { recursive: true, force: true }); mkdirSync(ROOTS, { recursive: true }); writeFileSync(path.join(ROOTS, 'SKILL.md'), text); };
  const sig = () => createHash('sha256').update(readdirSync(ROOTS).map((n) => n + readFileSync(path.join(ROOTS, n), 'utf8')).join('|')).digest('hex');
  const input = (o = {}) => ({ harnesses: ['codex'], role: 'knowledge', parts: ['skills'], platform: 'darwin', home: W.HOME, env: {}, launch: { command: '/app/node', args: [] }, locations: makeLocations(), skillsSource: SRC, knownSkills: { 'my-curator': [{ from: 'v4.16.0', to: 'v4.16.2', files: { 'SKILL.md': createHash('sha256').update('---\nname: my-curator\n---\nold body\n').digest('hex') } }] }, ...o });
  put('---\nname: my-curator\n---\nbody from 4.18\n\n<!-- curator-skill 4.18.0 -->\n');
  const s0 = sig();
  const p = planSetup(input());
  eq('a newer stamped copy → refused skills_newer_or_changed (no silent downgrade)', [p.items[0].action, p.items[0].reason, p.items[0].installedVersion], ['refuse', 'skills_newer_or_changed', '4.18.0']);
  const { applySetup } = await import('../src/brain/setup-install/execute.js');
  await applySetup(input(), {}, { expectBasis: p.basis });
  eq('…applying writes nothing', sig(), s0);
  const r = planSetup(input({ replaceEdited: { 'my-curator': true } }));
  ok('Replace (the second confirm) over a LATER stamp says "This puts back an older copy", both layouts', r.items[0].action === 'update' && /This puts back an older copy/.test(r.items[0].words.simple) && /This puts back an older copy/.test(r.items[0].words.pro), r.items[0].words);
  put('---\nname: my-curator\n---\nmy own edit\n');
  const e = planSetup(input({ replaceEdited: { 'my-curator': true } }));
  ok('Replace over an unstamped edited copy says "if yours is newer … older copy" (never a plain update)', /If yours is newer than this app's, this puts back an older copy/.test(e.items[0].words.simple), e.items[0].words.simple);
  put('---\nname: my-curator\n---\nold body\n');
  const o = planSetup(input());
  eq('an older KNOWN copy → a normal update (backup first, Undo)', [o.items[0].action, o.items[0].replacingEdited], ['update', false]);
}

section('§4 the real home');
eq('untouched', realHomeProblems(REAL), []);
done('test-skills-status');
