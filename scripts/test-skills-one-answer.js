#!/usr/bin/env node
/**
 * test-skills-one-answer.js — OFFLINE. v4.19.0 (F24): "what Curator skills does this agent have here" has ONE answer.
 *
 * The finding: an agent with my-curator only read "Up to date" on one page, "No skills" on another, and Setup offered
 * nothing. Here one scratch home per case is read by the real check (collectMachineSetup), and every screen's own words
 * are taken from its real output: the Agent harnesses page, Setup's list, card and item page, Home, the Connect
 * checklist, the project page's payload, `my-curator doctor`.
 *
 *   §1 every case, every screen: one word
 *   §2 amber only for an agent in use on a project; else the quiet update mark
 *   §3 Setup installs both, whatever the role; one press adds the missing one, with a copy kept and Undo; a newer or
 *      changed copy stays byte for byte
 *
 * Mutations (file copy, shasum): a second rule in setup-overview.js, agents-here.js or doctor.js → §1; amber without a
 * project → §2; one skill for a role, or a changed copy replaced → §3.
 */
import './test-helpers/format-globals.js';
import { makeWorld, counter, snapshotReal, realHomeProblems } from './test-helpers/setup-install-world.js';
import { makeLocations } from './test-helpers/setup-locations-stub.js';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REAL = snapshotReal();
const W = makeWorld('oneanswer');
const { ok, eq, section, done } = counter();
{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s);}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'skills');
const S = await import('../src/brain/setup-check.js');
const CN = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const L = await import('../src/public/next/views/setup/left.js');
const V = await import('../src/public/next/views/setup/level.js');
const IT = await import('../src/public/next/views/setup/items.js');
const AH = await import('../src/public/next/views/projects/agents-here.js');
const HM = await import('../src/public/next/views/home/model.js');
const PM = await import('../src/public/next/views/projects/model.js');
const SS = await import('../src/public/next/views/setup-step.js');
const { setStrictVocab } = await import('../src/public/next/shared/status.js');
const { planSetup, skillsForRole } = await import('../src/brain/setup-install/plan.js');
const { applySetup, planUndo, executeUndo } = await import('../src/brain/setup-install/execute.js');
setStrictVocab(true);
S.__setSetupPlatform('darwin');
S.__setLaunchExists((p) => /mcp[\\/]server\.js$/.test(p) || existsSync(p));
const DOM = path.join(W.TMP, 'domains'); mkdirSync(DOM, { recursive: true });
const AT = path.join(W.HOME, '.gemini', 'config', 'skills');
mkdirSync(path.dirname(AT), { recursive: true });
writeFileSync(path.join(W.HOME, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: { 'my-curator': { command: '/bin/sh', args: ['/x/mcp/server.js', '--domains-path', DOM] } } }));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const sig = (d) => (existsSync(d) ? readdirSync(d).sort().map((n) => n + sha(readFileSync(path.join(d, n)))).join() : 'absent');
const BOTH = ['my-curator', 'curator-continuity'];
const put = (o) => { rmSync(AT, { recursive: true, force: true }); for (const [n, how] of Object.entries(o)) { const d = path.join(AT, n); cpSync(path.join(SRC, n), d, { recursive: true }); if (how === 'changed') writeFileSync(path.join(d, 'SKILL.md'), readFileSync(path.join(d, 'SKILL.md'), 'utf8') + '\nmine\n'); } };
const CASES = [
  ['both', { 'my-curator': 1, 'curator-continuity': 1 }, 'Up to date', 'current'], ['only my-curator (measured on Windows)', { 'my-curator': 1 }, '1 of 2 skills', 'part'],
  ['only curator-continuity', { 'curator-continuity': 1 }, '1 of 2 skills', 'part'], ['none', {}, 'No skills', 'missing'],
  ['one changed by the person', { 'my-curator': 'changed', 'curator-continuity': 1 }, 'Works', 'newer'],
];
const NOW = Date.now(); const ago = (m) => new Date(NOW - m * 60000).toISOString();

/** Every screen's own word for Antigravity's skills, from its real output. */
async function wordsEverywhere(onProject) {
  const rows = S.collectMachineSetup({ home: W.HOME, repo: '', skillsDir: SRC, domainsDir: DOM }).filter((r) => r.id === 'antigravity');
  const deps = { usage: { used: { antigravity: ago(60) }, started: {} }, sessions: [], now: NOW, machineRows: rows, computer: { name: 'Desk', named: true, platform: 'darwin' }, removed: new Set(),
    backup: { configured: false }, needs: { ok: true, computing: false, projects: [] }, snoozes: [], sharedBrains: [], syncJob: null, laneStatus: { on: false, state: 'off' }, projectUse: {} };
  CN.__setSetupDeps(deps);
  const ov = await OV.buildOverview({});
  const it = ov.sections.find((s) => s.id === 'connect').items.find((i) => i.id === 'harness:antigravity');
  // The one fact this world does not have: that agent has saved a project here. The rule is the server's own function.
  if (onProject) it.skillsNeeded = S.skillsNeedNow(OV.skillsAnswerOf(rows[0]), true);
  const left = L.leftModel(ov, {});
  const line = left.agents.find((a) => a.harness === 'antigravity'); const item = left.items.find((i) => i.key === 'harness:antigravity') || null;
  const table = AH.agentTableHtml(AH.agentsHereModel(left));
  const cell = (/kit-mk-([a-z-]+)[^>]*data-state="([a-z-]+)"[^>]*>(?:(?!<\/td>)[^])*?kit-mk-word">([^<]+)</g);
  const marks = [...table.matchAll(cell)].map((m) => [m[2], m[3]]);
  const page = IT.drillModel(await OV.harnessItem({ harnessId: 'antigravity' }, NOW), { pro: false }).rows.find((r) => r.id === 'skills');
  const tool = S.collectProjectSetup({ domain: 'code', project: 'ticket-search', pairs: [], machine: { ids: ['desk-a1b2c3'] }, machineRows: rows, repo: null, template: '', usedHere: ['antigravity'], home: W.HOME, now: NOW });
  const t = tool.tools.find((x) => x.id === 'antigravity');
  const home = HM.homeLevels([], left);
  const doctor = execFileSync(process.execPath, [path.join(ROOT, 'bin/curator.js'), 'doctor'], { cwd: W.TMP, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: W.HOME, USERPROFILE: W.HOME, TMPDIR: process.env.TMPDIR || '', CURATOR_TEST_USER_DATA_DIR: path.join(W.TMP, 'ud-doctor'), CURATOR_TEST_DOMAINS_DIR: DOM, CURATOR_NO_OPEN: '1' } });
  const at = doctor.indexOf('Antigravity');
  CN.__setSetupDeps(null);
  return { answer: rows[0].skills.answer, item, line, page, table: marks[1], project: t.skills.answer.word, fix: (tool.toFix || []).find((f) => f.tool === 'antigravity' && f.kind === 'skills') || null, home,
    doctor: (/Curator skills: ([^(\n]+)/.exec(doctor.slice(at)) || [])[1] };
}

section('§1 one answer, one word, every screen');
for (const [name, files, word, status] of CASES) {
  put(files);
  const w = await wordsEverywhere(false);
  const said = { 'the check': w.answer.word, 'Agent harnesses page': w.table && w.table[1], 'Setup’s item page': w.page.sub.split(' · ')[0], 'the project page’s facts': w.project, doctor: (w.doctor || '').trim(), ...(w.item ? { 'Setup’s list': w.line.word, 'Home': (w.home.grey.concat(w.home.amber).find((r) => r.title === 'Antigravity') || {}).word || w.item.word } : {}) };
  ok('★ ' + name + ': “' + word + '” on ' + Object.keys(said).length + ' screens', w.answer.status === status && Object.values(said).every((x) => x === word), said);
  ok('…and Setup ' + (status === 'part' || status === 'missing' ? 'offers the one press' : 'has nothing to offer'), status === 'part' || status === 'missing' ? !!w.item && w.item.verb === 'Add' && w.item.target.flow === 'skills' && w.page.act.target.flow === 'skills' : !w.item && !w.page.act, [w.item, w.page.act]);
  if (w.fix) ok('…the project’s need says the same word, never “No skills” for one of two', w.fix.word === word, w.fix);
}

section('§2 amber only for an agent in use on a project');
put({ 'my-curator': 1 });
{
  const quiet = await wordsEverywhere(false); const need = await wordsEverywhere(true);
  eq('on no project: the quiet update mark, grey on Home', [quiet.item.level, quiet.line.markKind, quiet.table[0], quiet.home.amber.some((x) => x.title === 'Antigravity')], ['grey', 'update', 'update', false]);
  eq('in use on a project: amber everywhere, the same word beside it', [need.item.level, need.line.markKind, need.table[0], need.table[1], need.line.sub], ['amber', 'needs-you', 'needs-you', '1 of 2 skills', '1 of 2 skills']);
  ok('the card says what is missing and what it is for', /Antigravity has 1 of the 2 Curator skills\. The other one teaches it how to continue from a handoff\./.test(V.cardText(need.item)), V.cardText(need.item));
  const src = readFileSync(path.join(ROOT, 'src/routes/setup-overview.js'), 'utf8');
  ok('the server asks for a save or a read of a project here, never a mere connection', /onProject: proof\.savedAt !== null \|\| readBy\.has\(r\.id\)/.test(src));
}

section('§3 Setup installs both; a newer or changed copy is left alone');
{
  eq('every role, with and without a project: both', ['knowledge', 'build', 'team'].flatMap((r) => [skillsForRole(r), skillsForRole(r, 'p')]).map((x) => x.join()), Array(6).fill(BOTH.join()));
  const input = (o = {}) => ({ harnesses: ['antigravity'], role: 'knowledge', parts: ['skills'], platform: 'darwin', home: W.HOME, env: {}, launch: { command: '/app/node', args: ['/app/mcp/server.js'] }, locations: makeLocations(), skillsSource: SRC, ...o });
  const first = planSetup(input()); const root = path.dirname(first.items[0].file);
  const set = (o) => { rmSync(root, { recursive: true, force: true }); for (const [n, t] of Object.entries(o)) { cpSync(path.join(SRC, n), path.join(root, n), { recursive: true }); if (t !== 1) writeFileSync(path.join(root, n, 'SKILL.md'), t); } };
  set({ 'my-curator': 1 });
  const kept = sig(path.join(root, 'my-curator'));
  const p = planSetup(input());
  eq('★ connected earlier with one skill: one press adds the other and touches nothing else', p.items.map((i) => [i.skillName, i.action]), [['my-curator', 'none'], ['curator-continuity', 'add']]);
  const r = await applySetup(input(), {}, { expectBasis: p.basis });
  ok('…done', sig(path.join(root, 'curator-continuity')) === sig(path.join(SRC, 'curator-continuity')) && sig(path.join(root, 'my-curator')) === kept && !!r.runId, r.results);
  const u = planUndo(r.runId, input()); const un = u.ok ? await executeUndo(r.runId, input(), { expectBasis: u.basis }) : u;
  ok('…and Undo takes exactly that one out again', u.ok && !existsSync(path.join(root, 'curator-continuity')) && sig(path.join(root, 'my-curator')) === kept, [u.reason, un && un.reason]);
  for (const [what, text] of [['changed by the person', readFileSync(path.join(SRC, 'my-curator', 'SKILL.md'), 'utf8') + '\nmine\n'], ['newer than this app', '---\nname: my-curator\n---\nfrom a later release\n\n<!-- curator-skill 99.0.0 -->\n']]) {
    set({ 'my-curator': text });
    const before = sig(path.join(root, 'my-curator')); const q = planSetup(input());
    const a = await applySetup(input(), {}, { expectBasis: q.basis });
    ok('★ a copy ' + what + ' stays byte for byte while the missing one is added', sig(path.join(root, 'my-curator')) === before && existsSync(path.join(root, 'curator-continuity', 'SKILL.md')) && a.results.find((x) => x.reason === 'skills_newer_or_changed'), a.results.map((x) => [x.display, x.outcome, x.reason]));
  }
  // …and the screen does not call that kept copy “not done”.
  const SK = await import('../src/public/next/views/setup/flows/skills.js');
  const st = { ...SK.flow.init({ args: { harness: 'antigravity', card: true } }), label: 'Antigravity', loading: false, plan: { ok: true, token: 't', items: [{ part: 'skills', action: 'refuse', reason: 'skills_newer_or_changed', words: { simple: 'Skills — yours is newer' } }, { part: 'skills', action: 'add', words: { simple: 'Skills — add curator-continuity' } }] } };
  ok('the card’s one button says Add', /su-card-do[^]*?<span>Add<\/span>/.test(SK.flow.html(st, { pro: false })));
  await SK.flow.press('apply', null, st, { post: async () => ({ ok: true, runId: '20261215T100000Z-abcdef', results: [{ outcome: 'refused', reason: 'skills_newer_or_changed' }, { outcome: 'created' }] }), render() {}, changed() {}, focus() {}, finish() {} });
  ok('★ the copy that was left alone is not “1 part was not done”', st.outcome.kind === 'ready' && st.added === true, st.outcome);
}

section('§3b the project page takes the one answer (v4.19.0, K request 1)');
{
  put({ 'my-curator': 1 });
  const rows = S.collectMachineSetup({ home: W.HOME, repo: '', skillsDir: SRC, domainsDir: DOM }).filter((r) => r.id === 'antigravity');
  const data = S.collectProjectSetup({ domain: 'code', project: 'ticket-search', pairs: [], machine: { ids: ['desk-a1b2c3'] }, machineRows: rows, repo: null, template: '', usedHere: ['antigravity'], home: W.HOME, now: NOW });
  const fix = data.toFix.find((f) => f.tool === 'antigravity' && f.kind === 'skills');
  const folder = PM.skillsFolders(data).find((r) => /antigravity|gemini/i.test(r.folder + (r.meta || '')));
  eq('★ the project page says “1 of 2 skills”: its reason word, its skills folder row', [PM.reasonWordOfItem(fix), folder && folder.word], ['1 of 2 skills', '1 of 2 skills']);
  // F24, second review 1: one state, ONE phrasing: title, line and Pro row all say "1 of 2", never "has no skills".
  const said = [PM.needTitle('skills', 'Claude Code', fix), PM.shortReason(fix), PM.needShortLine ? PM.needShortLine(fix, { label: 'Claude Code' }) : ''].join(' | ');
  ok('★ second review 1: the project page says one of two skills in its title and its Pro row', /Claude Code has 1 of the 2 Curator skills/.test(said) && /One of its two skills is missing/.test(said) && !/no Curator skills|not installed/.test(said), said);
  ok('…and with none, the old words stay', /has no Curator skills/.test(PM.needTitle('skills', 'Claude Code', { kind: 'skills', reason: 'missing', word: 'No skills' })) && /not installed/.test(PM.shortReason({ kind: 'skills', reason: 'missing', word: 'No skills' })));
  eq('…and with none of the two, “No skills” as before', PM.reasonWordOfItem({ kind: 'skills' }), 'No skills');
  const btn = String(SS.fixButtons(fix, null));
  ok('…its step offers the one press in Setup, not two downloads', /data-su-open="skills-update" data-su-harness="antigravity"/.test(btn) && !/\.zip/.test(btn), btn);
  const tl = data.tools.find((x) => x.id === 'antigravity');
  const stp = (SS.toolGuideSteps(tl, data).steps || []).find((x) => x.key === 'skills');
  ok('★ K: the checklist step says “has 1 of the 2 Curator skills” and offers the one press in Setup, not the server’s line', !!stp && /has 1 of the 2 Curator skills\. The other one teaches it how to continue from a handoff\./.test(stp.html) && /data-su-open="skills-update"/.test(stp.doors) && !/\.zip/.test(stp.doors), stp && [stp.html, stp.doors]);
}

{
  const win = SS.fixButtons({ kind: 'skills', tool: 'antigravity', fixes: [{ kind: 'reveal', path: 'C:\\Users\\Ana\\.gemini\\config\\skills' }] }, null);
  ok('a Windows folder is named by its last part, not the whole path (WINCITE)', /Reveal skills</.test(String(win)), String(win));
}

section('§4 the real home');
eq('untouched', realHomeProblems(REAL), []);
done('test-skills-one-answer');
