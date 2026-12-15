#!/usr/bin/env node
/**
 * scripts/test-skills-versions.js — v4.17.0, owner rule A9: an installed
 * skill is judged by KNOWN VERSIONS (known-skills.json + this app's own copy),
 * never by "equal or not".
 *
 *   §1 the classifier (src/brain/skill-versions.js classifySkillFiles):
 *      current · older known · newer (listed AFTER this app's copy) · unknown ·
 *      empty · partial · incomplete; OS files ignored
 *   §2 the Setup check over a scratch home (collectMachineSetup): an older
 *      known copy is OPTIONAL "Update available · still works", a copy that
 *      matches nothing known is OK "newer than this app, or changed by you",
 *      only an absent skill is a fix; the door (`canUpdate`) follows the
 *      verified location table
 *   §3 no ◆ for an older skill: the project page (needsItems, harnessState,
 *      stepsRow), the sidebar and Home (keptReadingNeeds, homeNeeds) count
 *      EXACTLY what they count for a current copy — a missing skill is the
 *      control (+1); Setup's Connect section reads the skill as found
 *   §4 the door: "Update the skills" (one press through Setup's installer)
 *      where the folder is writable, the download elsewhere — Simple and Pro;
 *      Setup's skills mode plans the skills part only; a kept copy is ✓
 *   §5 the installer never downgrades: a copy newer than this app (unknown,
 *      or a known version listed AFTER this app's copy) is refused
 *      `skills_changed` and left byte-identical; an older known copy is
 *      replaced
 *   §6 known-skills.json lists this app's curator-continuity (v4.16.0's
 *      words) so a v4.16.0-era copy reads current, never unknown
 *
 * Offline; a scratch home only (the real home is checked untouched).
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeWorld, snapshotReal, realHomeProblems, counter } from './test-helpers/setup-install-world.js';
import { makeLocations } from './test-helpers/setup-locations-stub.js';

const REAL = snapshotReal();
const W = makeWorld('skillver');
const { ok, eq, section, done } = counter();
const V = await import('../src/brain/skill-versions.js');
const S = await import('../src/brain/setup-check.js');
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { applySetup } = await import('../src/brain/setup-install/execute.js');
const M = await import('../src/public/next/views/projects/model.js');
const HM = await import('../src/public/next/views/home/model.js');
const SM = await import('../src/public/next/views/setup/model.js');
const STATUS = await import('../src/public/next/shared/status.js');
const { TEMPLATE } = await import('../src/public/next/shared/agent-instructions.js');

S.__setSetupPlatform('darwin');
S.__setLaunchExists((p) => /(^|[\\/])mcp[\\/]server\.js$/i.test(p) || existsSync(p));

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(REPO, 'skills');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const hashes = (dir) => Object.fromEntries(readdirSync(dir).sort().map((f) => [f, sha(readFileSync(path.join(dir, f)))]));
function sig(dir) {
  const out = [];
  const walk = (d, rel) => { for (const n of readdirSync(d).sort()) { const a = path.join(d, n); const st = statSync(a); if (st.isDirectory()) walk(a, `${rel}${n}/`); else out.push(`${rel}${n}:${sha(readFileSync(a))}`); } };
  walk(dir, '');
  return out.join('\n');
}

// ─────────────────────────────────────────────────────────────────────────
section('§1 the classifier');
// ─────────────────────────────────────────────────────────────────────────
{
  const cur = { 'SKILL.md': 'c1', 'examples.md': 'c2' };
  const v1 = { 'SKILL.md': 'a1', 'examples.md': 'a2' };
  const v2 = { 'SKILL.md': 'b1', 'examples.md': 'b2', 'old.md': 'b3' };
  const v4 = { 'SKILL.md': 'n1', 'examples.md': 'n2' }; // shipped AFTER this app's copy
  const known = [{ from: 'v1.0.0', to: 'v1.1.0', files: v1 }, { from: 'v2.0.0', to: 'v2.0.0', files: v2 }, { from: 'v3.0.0', to: 'v3.0.0', files: cur }, { from: 'v4.0.0', to: 'v4.0.0', files: v4 }];
  const C = (files, k = known) => V.classifySkillFiles(files, cur, k);
  eq('equal to this app\'s copy → current', C({ ...cur }).status, 'current');
  eq('…with a .DS_Store and Thumbs.db beside it → still current (the OS\'s files)', C({ ...cur, '.DS_Store': 'x', 'Thumbs.db': 'y' }).status, 'current');
  const o = C({ ...v1 });
  eq('equal to an EARLIER shipped version → older, with its release range', [o.status, o.from, o.to], ['older', 'v1.0.0', 'v1.1.0']);
  eq('equal to another earlier version (3 files) → older', C({ ...v2 }).status, 'older');
  eq('equal to a version listed AFTER this app\'s copy → unknown (newer than this app, never "older")', C({ ...v4 }).status, 'unknown');
  eq('matches nothing known → unknown', C({ 'SKILL.md': 'zz', 'examples.md': 'c2' }).status, 'unknown');
  eq('this app\'s files plus one of the person\'s → unknown', C({ ...cur, 'mine.md': 'm' }).status, 'unknown');
  eq('no files → empty', C({}).status, 'empty');
  eq('only OS files → empty', C({ '.DS_Store': 'x' }).status, 'empty');
  eq('SKILL.md of this app\'s copy, examples.md missing → partial (loads; update available)', C({ 'SKILL.md': 'c1' }).status, 'partial');
  eq('SKILL.md of an earlier version, a file missing → partial', C({ 'SKILL.md': 'b1', 'old.md': 'b3' }).status, 'partial');
  eq('no SKILL.md, the rest known → incomplete (cannot load)', C({ 'examples.md': 'c2' }).status, 'incomplete');
  eq('no SKILL.md, nothing known → incomplete', C({ 'notes.md': 'q' }).status, 'incomplete');
  eq('a subset of a version AFTER this app\'s copy is not "partial" → unknown', C({ 'SKILL.md': 'n1' }).status, 'unknown');
  // This app's copy not listed (an unreleased change): every listed version is older.
  const notListed = known.slice(0, 2);
  eq('this app\'s copy not listed → every listed version is older', V.classifySkillFiles({ ...v2 }, cur, notListed).status, 'older');
  eq('no known list at all → anything but this app\'s copy is unknown', V.classifySkillFiles({ ...v1 }, cur, []).status, 'unknown');
  eq('{sha} records read like strings', V.classifySkillFiles({ 'SKILL.md': { sha: 'c1' }, 'examples.md': { sha: 'c2' } }, cur, known).status, 'current');
  ok('USABLE_SKILL_STATUSES = current, older, partial, unknown', V.USABLE_SKILL_STATUSES.join() === 'current,older,partial,unknown');
}

// ─────────────────────────────────────────────────────────────────────────
section('§2 the Setup check over a scratch home');
// ─────────────────────────────────────────────────────────────────────────
const HOME = W.HOME;
const DOMAINS = path.join(W.TMP, 'domains');
mkdirSync(DOMAINS, { recursive: true });
const AG_ROOT = path.join(HOME, '.gemini', 'config', 'skills');
const ours = { command: '/bin/sh', args: ['/x/mcp/server.js', '--domains-path', DOMAINS] };
mkdirSync(path.join(HOME, '.gemini', 'config'), { recursive: true });
writeFileSync(path.join(HOME, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: { 'my-curator': ours } }));
const OLD_SKILL = path.join(W.TMP, 'old-my-curator');
cpSync(path.join(SRC, 'my-curator'), OLD_SKILL, { recursive: true });
writeFileSync(path.join(OLD_SKILL, 'SKILL.md'), `${readFileSync(path.join(OLD_SKILL, 'SKILL.md'), 'utf8')}\nan older rule\n`);
const KNOWN = { 'my-curator': [{ from: 'v1.0.0', to: 'v1.2.0', files: hashes(OLD_SKILL) }, { from: 'v2.0.0', to: 'v2.0.0', files: hashes(path.join(SRC, 'my-curator')) }], 'curator-continuity': [] };

/** Put Antigravity's two skill folders in a state: 'current' | 'older' | 'unknown' | 'missing' | 'partial' | 'incomplete'. */
function setMyCurator(state) {
  rmSync(AG_ROOT, { recursive: true, force: true });
  mkdirSync(AG_ROOT, { recursive: true });
  if (state === 'none') return;     // neither skill is there
  cpSync(path.join(SRC, 'curator-continuity'), path.join(AG_ROOT, 'curator-continuity'), { recursive: true });
  const at = path.join(AG_ROOT, 'my-curator');
  if (state === 'missing') return;
  if (state === 'older') { cpSync(OLD_SKILL, at, { recursive: true }); return; }
  cpSync(path.join(SRC, 'my-curator'), at, { recursive: true });
  if (state === 'unknown') writeFileSync(path.join(at, 'SKILL.md'), `${readFileSync(path.join(at, 'SKILL.md'), 'utf8')}\na rule from a newer release\n`);
  if (state === 'partial') rmSync(path.join(at, 'examples.md'));
  if (state === 'incomplete') rmSync(path.join(at, 'SKILL.md'));
}
const agRow = () => S.collectMachineSetup({ home: HOME, repo: '', skillsDir: SRC, domainsDir: DOMAINS, knownSkills: KNOWN }).find((r) => r.id === 'antigravity');
const cell = {};
for (const st of ['current', 'older', 'unknown', 'missing', 'partial', 'incomplete']) { setMyCurator(st); cell[st] = agRow().skills; }
eq('current → ok, "2 of 2 current"', [cell.current.state, cell.current.word], ['ok', '2 of 2 current']);
eq('older known → OPTIONAL "Update available · still works", naming the skill', [cell.older.state, cell.older.word, (cell.older.older || []).join()], ['optional', 'Update available · still works', 'my-curator']);
eq('…its copy is "older" with the release it shipped in', [cell.older.installed.find((x) => x.skill === 'my-curator').status, cell.older.installed.find((x) => x.skill === 'my-curator').knownFrom], ['older', 'v1.0.0']);
eq('matches nothing known → ok, "newer than this app, or changed by you"', [cell.unknown.state, cell.unknown.word, (cell.unknown.newer || []).join()], ['ok', '2 of 2 working · newer than this app, or changed by you', 'my-curator']);
eq('missing → fix, "my-curator missing" (the only need)', [cell.missing.state, cell.missing.word], ['fix', 'my-curator missing']);
eq('partial (examples.md gone, SKILL.md current) → optional update', [cell.partial.state, cell.partial.word], ['optional', 'Update available · still works']);
eq('incomplete (no SKILL.md) → fix, counted as missing', [cell.incomplete.state, cell.incomplete.word], ['fix', 'my-curator missing']);
eq('the door: Antigravity\'s skills folder on macOS is verified → canUpdate', cell.older.canUpdate, true);
eq('the Claude app (an upload) never has the door', S.skillsWritable('claude-desktop', HOME, 'darwin'), false);
eq('Antigravity on Windows (verified v4.17.1 from the owner\'s Windows report) has the door', S.skillsWritable('antigravity', 'C:\\Users\\x', 'win32', { USERPROFILE: 'C:\\Users\\x' }), true);
eq('an agent harness with no skills folder of its own (the Claude app, an upload) still has no door on Windows', S.skillsWritable('claude-desktop', 'C:\\Users\\x', 'win32', { USERPROFILE: 'C:\\Users\\x' }), false);
eq('Claude Code on Windows (verified 2026) has the door', S.skillsWritable('claude-code', 'C:\\Users\\x', 'win32', { USERPROFILE: 'C:\\Users\\x' }), true);
eq('skillCopyWords: older → "an earlier version (shipped v1.0.0–v1.2.0) · update available, still works…"',
  /^an earlier version \(shipped v1\.0\.0–v1\.2\.0\) · update available, still works/.test(S.skillCopyWords(cell.older.installed.find((x) => x.skill === 'my-curator'))), true);
eq('skillCopyWords never says "outdated" or "stale" for any status', ['current', 'older', 'partial', 'unknown', 'incomplete', 'empty', 'not-compared']
  .map((status) => S.skillCopyWords({ status, differs: ['SKILL.md'], missing: [] })).filter((w) => /outdated|stale/i.test(w)), []);
// One skill older, the other ABSENT: the to-fix names only the absent one (the older one is never asked for).
{
  setMyCurator('older');
  rmSync(path.join(AG_ROOT, 'curator-continuity'), { recursive: true, force: true });
  const r = agRow();
  const v = S.machineRowVerdicts(r, HOME);
  eq('older + missing: the cell is a fix for the MISSING skill only', [r.skills.state, r.skills.word], ['fix', 'curator-continuity missing']);
  eq('…its to-fix names and downloads only curator-continuity, never the older my-curator', [v.skill && v.skill.skills, v.skill && v.skill.fixes.filter((f) => f.kind === 'download-skill').map((f) => f.skill)], [['curator-continuity'], ['curator-continuity']]);
}
// The real known-skills.json (no seam): the shipped copy is current.
setMyCurator('current');
eq('without the seam: this app\'s own copy reads current against known-skills.json', S.collectMachineSetup({ home: HOME, repo: '', skillsDir: SRC, domainsDir: DOMAINS }).find((r) => r.id === 'antigravity').skills.state, 'ok');

// ─────────────────────────────────────────────────────────────────────────
section('§3 no ◆ for an older skill — project page, sidebar, Home, Setup');
// ─────────────────────────────────────────────────────────────────────────
const NOW = Date.parse('2026-12-12T10:00:00.000Z');
const IN_USE = { inUse: true, why: 'used', inUseNow: false, lastUsedAt: '2026-12-11T09:00:00.000Z', lastSavedAt: null };
function payload(state) {
  setMyCurator(state);
  const machineRows = S.collectMachineSetup({ home: HOME, repo: '', skillsDir: SRC, domainsDir: DOMAINS, knownSkills: KNOWN });
  const d = S.collectProjectSetup({ domain: 'projects', project: 'ott', template: TEMPLATE, home: HOME, machineRows, repo: null, addedTools: ['antigravity'],
    pairs: [{ scope: 'antigravity', machine: 'this-mac-aaaaaa', harness: 'Antigravity', writtenAt: '2026-12-11T08:00:00Z' }], machine: { ids: ['this-mac-aaaaaa'] } });
  const j = JSON.parse(JSON.stringify(d));
  for (const t of j.tools || []) t.use = IN_USE;
  return j;
}
const counts = (d) => {
  const needs = M.needsItems(d, { pro: false, machineWord: 'computer' });
  const kept = M.keptReadingNeeds(d, new Date(NOW - 60000).toISOString(), NOW);
  const home = HM.homeNeeds({ now: NOW, projects: [{ domain: 'projects', project: 'ott', needs: kept.reasons, needRows: kept.rows, keptAt: new Date(NOW - 60000).toISOString(), lastWriteAt: null }] });
  return { needs: needs.length, kept: kept.count, home: HM.needsCount ? HM.needsCount(home) : home.length, needItems: needs, keptReasons: kept.reasons };
};
const P = { current: payload('current'), older: payload('older'), partial: payload('partial'), unknown: payload('unknown'), missing: payload('missing'), none: payload('none') };
const N = Object.fromEntries(Object.entries(P).map(([k, d]) => [k, counts(d)]));
for (const k of ['older', 'partial', 'unknown']) {
  eq(`${k}: the project page's needs = current's (${N.current.needs})`, N[k].needs, N.current.needs);
  eq(`${k}: the sidebar's count (kept reading) = current's`, N[k].kept, N.current.kept);
  eq(`${k}: Home's ◆ count = current's`, N[k].home, N.current.home);
  const ag = P[k].tools.find((t) => t.id === 'antigravity');
  ok(`${k}: no to-fix line about skills`, !P[k].toFix.some((f) => f.kind === 'skills'), P[k].toFix.map((f) => f.kind));
  ok(`${k}: no need names skills ("Skills old" / "No skills")`, !JSON.stringify(N[k].needItems).match(/Skills old|No skills|skills are old|older than the copy|skill but not/) && !JSON.stringify(N[k].keptReasons).match(/Skills old|No skills|skills are old|older than the copy|skill but not/), N[k].keptReasons);
  eq(`${k}: the harness's own marker is not "needs-you" for its skills`, M.stepsRow(ag, P[k], { machineWord: 'computer' }).cells.curator.kind, ['older', 'partial'].includes(k) ? 'update' : 'ready');
  eq(`${k}: the harness state equals current's`, M.harnessState(ag, P[k], { machineWord: 'computer' }).kind, M.harnessState(P.current.tools.find((t) => t.id === 'antigravity'), P.current, { machineWord: 'computer' }).kind);
}
// The control: a MISSING skill is one more need everywhere (dumb cross-check).
eq('CONTROL missing: the project page has one more need', N.missing.needs, N.current.needs + 1);
eq('CONTROL missing: the sidebar has one more', N.missing.kept, N.current.kept + 1);
eq('CONTROL missing: Home has one more ◆', N.missing.home, N.current.home + 1);
ok('CONTROL missing: the need says which skill is missing', JSON.stringify(N.missing.keptReasons).includes('but not my-curator'), JSON.stringify(N.missing.keptReasons));
const wordOf = (k) => M.harnessState(P[k].tools.find((t) => t.id === 'antigravity'), P[k], { machineWord: 'computer' }).word;
// F24: one of the two skills is "1 of 2 skills"; "No skills" only when neither is there.
eq('CONTROL missing: my-curator gone, curator-continuity there → "1 of 2 skills"', wordOf('missing'), '1 of 2 skills');
eq('CONTROL none: neither skill there → "No skills"', wordOf('none'), 'No skills');
// Setup's Connect section reads `skills.installed` names (setup-connect.js): an older copy is found.
{
  setMyCurator('older');
  const row = S.collectMachineSetup({ home: HOME, repo: '', skillsDir: SRC, domainsDir: DOMAINS, knownSkills: KNOWN }).find((r) => r.id === 'antigravity');
  const names = new Set(row.skills.installed.map((s) => s.skill));
  ok('Setup: an older copy is an installed record named my-curator (the Connect section reads it as found)', names.has('my-curator') && names.has('curator-continuity'), [...names]);
}
ok('"Skills old" is no longer a needs-you word (status.js)', !STATUS.NEEDS_REASONS.includes('Skills old') && !STATUS.MARKER_WORDS['needs-you'].includes('Skills old'));
eq('the reason word of any skills item is "No skills"', [M.reasonWordOfItem({ kind: 'skills', reason: 'missing' }), M.reasonWordOfItem({ kind: 'skills', reason: 'outdated' })], ['No skills', 'No skills']);
{
  const sf = M.skillsFolders(P.older);
  const r = sf.find((x) => /\.gemini/.test(x.folder));
  eq('Pro "Skills on this computer": an older copy is the quiet ↑ Update available (v4.19.0: one marker, one wording, never "Works")', r && [r.kind, r.word, /still works/.test(r.meta)], ['update', 'Update available', false]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§4 the door');
// ─────────────────────────────────────────────────────────────────────────
for (const simple of [true, false]) {
  const lay = simple ? 'Simple' : 'Pro';
  const ag = P.older.tools.find((t) => t.id === 'antigravity');
  const it = M.agentChecklist(ag, P.older, { machineWord: 'computer', simple }).items.find((x) => x.key === 'skills');
  eq(`${lay}: the skills line is done (never a need)`, it.state, 'done');
  ok(`${lay}: it says the update is available and nothing is wrong`, /work\. An update to the skills is available; nothing is wrong without it\./.test(it.reason), it.reason);
  eq(`${lay}: ONE press, "Update the skills", through Setup (never a .zip)`, [it.action && it.action.label, it.action && it.action.attrs['data-su-open'], it.action && it.action.attrs['data-su-harness']], ['Update the skills', 'skills-update', 'antigravity']);
  // Where the installer cannot write: the download path, with correct words.
  const noDoor = JSON.parse(JSON.stringify(P.older));
  const t2 = noDoor.tools.find((t) => t.id === 'antigravity');
  t2.skills.canUpdate = false;
  const it2 = M.agentChecklist(t2, noDoor, { machineWord: 'computer', simple }).items.find((x) => x.key === 'skills');
  eq(`${lay}: no writable folder → "Get the skills" (the guide step's download), still done`, [it2.state, it2.action && it2.action.label], ['done', 'Get the skills']);
}
eq('Setup skills mode: the plan asks for the skills part only, both skills', SM.planBody({ mode: 'skills', harness: 'antigravity' }), { harnesses: ['antigravity'], role: 'build', parts: ['skills'] });
eq('Setup skills mode: needs only the harness', [SM.connectFault({ mode: 'skills', harness: 'antigravity' }), SM.connectFault({ mode: 'skills' })], [null, 'Choose an agent harness first.']);
{
  const kept = SM.planRow({ id: 'skills:my-curator:x', part: 'skills', action: 'refuse', reason: 'skills_changed', words: { simple: 'Your copy is newer', pro: 'p' } }, false);
  eq('a copy the installer leaves (newer, or yours) is ✓ "already", never ◆ To do', [kept.kind, kept.already, kept.word], ['ready', true, undefined]);
  const pm = SM.planModel({ items: [{ id: 'a', part: 'skills', action: 'refuse', reason: 'skills_changed', words: { simple: 'x' } }] }, 'Antigravity', false);
  eq('…and it is not counted as a refusal (no "the setup prompt does it")', pm.refused, 0);
}

// ─────────────────────────────────────────────────────────────────────────
section('§5 the installer never downgrades');
// ─────────────────────────────────────────────────────────────────────────
const LOC = makeLocations();
const AGENTS = path.join(HOME, '.agents', 'skills');
const LAUNCH = { command: '/app/node', args: ['/app/mcp/server.js'] };
const input = (o = {}) => ({ harnesses: ['codex'], role: 'knowledge', parts: ['skills'], platform: 'darwin', home: HOME, env: {}, launch: LAUNCH, locations: LOC, skillsSource: SRC, ...o });
const put = (files) => {
  const f = path.join(AGENTS, 'my-curator');
  rmSync(f, { recursive: true, force: true });
  mkdirSync(f, { recursive: true });
  for (const [n, b] of Object.entries(files)) writeFileSync(path.join(f, n), b);
  return f;
};
const shipped = Object.fromEntries(readdirSync(path.join(SRC, 'my-curator')).map((n) => [n, readFileSync(path.join(SRC, 'my-curator', n))]));
{
  // (a) a copy newer than this app: matches nothing known.
  const f = put({ ...shipped, 'SKILL.md': Buffer.concat([shipped['SKILL.md'], Buffer.from('\na rule from v9\n')]) });
  const before = sig(f);
  const preview = planSetup(input());
  eq('a copy matching nothing known → refused skills_newer_or_changed (never replaced)', [preview.items[0].action, preview.items[0].reason], ['refuse', 'skills_newer_or_changed']);
  const res = await applySetup(input(), {}, { expectBasis: preview.basis });
  eq('…applying writes nothing there', sig(f), before);
  ok('…its words say it is newer or yours, and that replacing would put back THIS app\'s older copy', /newer than this app, or has your own changes/.test(preview.items[0].words.simple) && /put back this app’s older copy/.test(preview.items[0].words.simple), preview.items[0].words);
  ok('…and nothing is written over it; the OTHER skill, absent here, is added (v4.19.0, F24: Setup installs both)', !(res.results || []).some((r) => /my-curator$/.test(String(r.display)) && (r.outcome === 'written' || r.outcome === 'created')) && (res.results || []).some((r) => /curator-continuity$/.test(String(r.display)) && r.outcome === 'created'), res.results.map((r) => [r.display, r.outcome, r.reason]));
}
{
  // (b) a copy equal to a known version listed AFTER this app's copy (a newer release).
  const newer = { ...shipped, 'SKILL.md': Buffer.from('# my-curator from a later release\n') };
  const f = put(newer);
  const before = sig(f);
  const known = { 'my-curator': [{ from: 'v1.0.0', to: 'v1.0.0', files: hashes(path.join(SRC, 'my-curator')) }, { from: 'v9.0.0', to: 'v9.0.0', files: hashes(f) }] };
  const preview = planSetup(input({ knownSkills: known }));
  eq('a copy equal to a release AFTER this app\'s → refused skills_newer_or_changed (a downgrade)', [preview.items[0].action, preview.items[0].reason], ['refuse', 'skills_newer_or_changed']);
  await applySetup(input({ knownSkills: known }), {}, { expectBasis: preview.basis });
  eq('…left byte-identical', sig(f), before);
  // CONTROL: the same folder listed BEFORE this app's copy is an older version → replaced.
  const knownOld = { 'my-curator': [{ from: 'v0.9.0', to: 'v0.9.0', files: hashes(f) }, { from: 'v1.0.0', to: 'v1.0.0', files: hashes(path.join(SRC, 'my-curator')) }] };
  const p2 = planSetup(input({ knownSkills: knownOld }));
  eq('CONTROL: the same folder listed BEFORE this app\'s copy → update', p2.items[0].action, 'update');
  const r2 = await applySetup(input({ knownSkills: knownOld }), {}, { expectBasis: p2.basis });
  eq('…written, now this app\'s copy', [r2.results[0].outcome, sig(f)], ['written', sig(path.join(SRC, 'my-curator'))]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§6 known-skills.json carries this app\'s skills');
// ─────────────────────────────────────────────────────────────────────────
{
  const K = JSON.parse(readFileSync(path.join(REPO, 'src', 'brain', 'setup-install', 'known-skills.json'), 'utf8')).skills;
  for (const name of ['my-curator', 'curator-continuity']) {
    const cur = hashes(path.join(SRC, name));
    const listed = (K[name] || []).some((v) => JSON.stringify(Object.keys(v.files).sort().map((k) => [k, v.files[k]])) === JSON.stringify(Object.keys(cur).sort().map((k) => [k, cur[k]])));
    ok(`${name}: this app's copy is a listed version (a copy from the release that shipped it reads current, never unknown)`, listed);
  }
  const stamps = ['my-curator', 'curator-continuity'].map((n) => (/<!-- curator-skill (\d+\.\d+\.\d+) -->\n$/.exec(readFileSync(path.join(SRC, n, 'SKILL.md'), 'utf8')) || [])[1]);
  const last = ['my-curator', 'curator-continuity'].map((n) => K[n][K[n].length - 1].to);
  ok('both SKILL.md carry one stamp, the version of the newest listed copy', stamps[0] && stamps[0] === stamps[1] && last.every((v) => v === `v${stamps[0]}`), { stamps, last });
  const cc = (K['curator-continuity'] || []).map((v) => v.from);
  ok('curator-continuity lists the v4.16.0 version (d56c07b changed SKILL.md and examples.md)', cc.includes('v4.16.0'), cc);
}

const probs = realHomeProblems(REAL);
ok('the real home was not touched', probs.length === 0, probs);
rmSync(W.TMP, { recursive: true, force: true });
done('test-skills-versions');
