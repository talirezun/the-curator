#!/usr/bin/env node
/**
 * test-project-rename.js — OFFLINE (v4.20.0, owner finding F62).
 *
 * RENAME AND DELETE A PROJECT: nothing is lost and no second project with the
 * old name comes back. Two computers, real git, the app's own push()/pull(),
 * the real store, invented data.
 *
 *  §1  rename: the folder, the old name kept in the project, this computer's
 *      own settings, an agent that still says the old name
 *  §2  rename, and the other computer saved before it heard of it
 *  §3  a rename asks no "would delete" question; a delete still does
 *  §4  two histories that went apart are both kept
 *  §5  the name is taken again on purpose: two projects, never joined
 *  §6  the code folder: changed only through the installer's plan, the
 *      person's own words kept, another project's marker still refused
 *  §7  delete, and the other computer saved after it: the backup goes through
 *      and only what was saved later comes back
 */
import { execFileSync } from 'child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'fs/promises';
import { existsSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const ROOT = await mkdtemp(path.join(tmpdir(), 'prj-rename-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT, 'floor-ud');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(ROOT, 'floor-domains');
process.env.CURATOR_NO_OPEN = '1';
await mkdir(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });
await mkdir(process.env.CURATOR_TEST_DOMAINS_DIR, { recursive: true });

const { __setUserDataDirOverride } = await import('../src/brain/paths.js');
const config = await import('../src/brain/config.js');
const sync = await import('../src/brain/sync.js');
const WS = await import('../src/brain/working-state.js');
const PN = await import('../src/brain/project-names.js');
const SW = await import('../src/brain/setup-install/section-write.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');
const AI = await import('../src/public/next/shared/agent-instructions.js');

let passed = 0; let failed = 0;
const ok = (label, cond, detail) => { if (cond) { passed++; console.log('  ✓ ' + label); } else { failed++; console.log('  ✗ ' + label + (detail !== undefined ? '\n    └─ ' + detail : '')); } };
const eq = (label, a, b) => ok(label, JSON.stringify(a) === JSON.stringify(b), 'expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
const section = (t) => console.log('\n' + t + '\n');

const git = (m, ...args) => execFileSync('git', ['--git-dir=' + m.gitDir, '--work-tree=' + m.domains, ...args], { stdio: 'pipe' }).toString();
let seq = 0;
async function computer(remote, id, clone) {
  const base = path.join(ROOT, 'w' + (++seq) + '-' + id);
  const m = { gitDir: path.join(base, 'git'), domains: path.join(base, 'domains'), ud: path.join(base, 'ud'), cfg: path.join(base, 'sync.json') };
  for (const d of [m.gitDir, m.domains, m.ud]) await mkdir(d, { recursive: true });
  await writeFile(m.cfg, JSON.stringify({ repoUrl: remote, token: '' }));
  await writeFile(path.join(m.ud, '.curator-install-id'), id + '\n');
  git(m, 'init', '-q', '-b', 'main');
  for (const [k, v] of [['user.email', 'x@example.invalid'], ['user.name', 'x'], ['commit.gpgsign', 'false'], ['core.autocrlf', 'false']]) git(m, 'config', k, v);
  git(m, 'remote', 'add', 'origin', remote);
  if (clone) { git(m, 'fetch', '-q', 'origin'); git(m, 'checkout', '-q', '-B', 'main', 'origin/main'); }
  return m;
}
function at(m) {
  __setUserDataDirOverride(m.ud); config.__setDomainsDirOverride(m.domains);
  sync.__setSyncTestOverrides({ gitDir: m.gitDir, configFile: m.cfg }); WS.__resetInstallIdCache();
}
let asked = 0;
/** Back up and answer "yes" to every "would delete" question, counting them. */
async function yes(fn) {
  const t = [];
  for (let i = 0; ; i++) {
    try { return await fn({ confirmDeletions: t }); } catch (e) {
      const tok = e.curatorSyncDetails && e.curatorSyncDetails.confirmToken;
      if (!tok || i > 2) throw e;
      asked++; t.push(tok);
    }
  }
}
const save = (project, who, scope = 'main') => WS.saveWorkingState('dom', { project, scope, headline: who, nowState: (who + ' was here. ').repeat(90) });
const names = async () => (await WS.listProjects('dom')).projects.map((p) => p.project).sort();
const state = (m, rel) => path.join(m.domains, 'dom', 'state', ...rel.split('/'));
const text = (m, rel) => readFile(state(m, rel), 'utf8').catch(() => null);
/** The headlines in a project, straight from the files: every scope and computer. */
async function heads(m, project) {
  const out = [];
  const list = execFileSync('find', [state(m, project), '-name', 'current.md'], { stdio: 'pipe' }).toString().split('\n').filter(Boolean);
  for (const f of list) { const h = /^# .*\n+([\s\S]*?)\n/.exec(await readFile(f, 'utf8')); out.push(((await readFile(f, 'utf8')).match(/\b([AB] (?:one|two|three|fresh|again|later))\b/) || [h && h[1]])[1] || '?'); }
  return out.sort();
}
/** Computer A has `lumina` with saves of A and B; both computers hold it. */
async function world() {
  const remote = path.join(ROOT, 'remote' + (++seq));
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  const A = await computer(remote, 'a1a1a1', false);
  await mkdir(path.join(A.domains, 'dom', 'wiki'), { recursive: true });
  await writeFile(path.join(A.domains, 'dom', 'CLAUDE.md'), '# schema\n');
  at(A);
  await WS.createProject('dom', 'lumina', { brief: '# lumina\n\n' + 'What this project is for. '.repeat(20) });
  await WS.createProject('dom', 'atlas', {});
  await save('lumina', 'A one', 'one'); await save('lumina', 'A two', 'two'); await save('lumina', 'A three', 'three');
  await sync.push();
  const B = await computer(remote, 'b2b2b2', true);
  at(B);
  await save('lumina', 'B one', 'one'); await yes(sync.sync);
  at(A); await yes(sync.pull);
  asked = 0;
  return { A, B };
}

try {
  section('§1 rename on one computer');
  const { A, B } = await world();
  at(A);
  const folder = path.join(ROOT, 'code'); await mkdir(folder, { recursive: true });
  config.setProjectRepo('dom', 'lumina', folder);
  const r = await WS.renameProject('dom', 'lumina', 'aurora');
  ok('renamed', r.ok === true, JSON.stringify(r));
  eq('one project under the new name, none under the old', await names(), ['atlas', 'aurora']);
  eq('the old name is kept in the project', JSON.parse(await text(A, 'aurora/project.json')).formerNames, ['lumina']);
  eq('the folder setting moves along, in the rename itself', [r.folder, config.getProjectRepo('dom', 'aurora'), config.getProjectRepo('dom', 'lumina')], ['moved', folder, null]);
  eq('… to the new name', [config.getProjectRepo('dom', 'aurora'), config.getProjectRepo('dom', 'lumina')], [folder, null]);
  const said = await WS.resolveProject({ domain: 'dom', project: 'lumina' });
  eq('an agent that says the old name opens the renamed project', [said.ok, said.project, said.resolvedBy, said.renamedFrom], [true, 'aurora', 'renamed', 'lumina']);
  eq('… also without the domain', (await WS.resolveProject({ project: 'lumina' })).project, 'aurora');
  ok('a name nobody had is still refused', (await WS.resolveProject({ domain: 'dom', project: 'lumin' })).ok === false);
  eq('the domain’s own project cannot be renamed', (await WS.renameProject('dom', 'dom', 'x')).reason, 'default-project');

  section('§2 the other computer saved before it heard of it');
  await yes(sync.push);
  eq('§3 a rename asks nothing at the backup', asked, 0);
  at(B);
  config.setProjectRepo('dom', 'lumina', folder);
  await save('lumina', 'B again', 'one'); await save('lumina', 'B fresh', 'fresh');
  await yes(sync.sync);
  eq('§3 … nor on the computer that receives it', asked, 0);
  eq('no second project with the old name', await names(), ['atlas', 'aurora']);
  eq('every handoff is in the renamed project', await heads(B, 'aurora'), ['A one', 'A three', 'A two', 'B again', 'B fresh']);
  eq('its own folder setting followed', [config.getProjectRepo('dom', 'aurora'), config.getProjectRepo('dom', 'lumina')], [folder, null]);
  ok('nothing is left in the old folder', !existsSync(state(B, 'lumina')));
  at(A); await yes(sync.pull);
  eq('the first computer has the same', [await names(), await heads(A, 'aurora')], [['atlas', 'aurora'], ['A one', 'A three', 'A two', 'B again', 'B fresh']]);

  section('§4 histories that went apart');
  const mk = async (rel, t) => { await mkdir(path.dirname(state(A, rel)), { recursive: true }); await writeFile(state(A, rel), t); };
  const line = (h, t) => JSON.stringify({ at: t, headline: h, scope: 'split', machine: 'm1' }) + '\n';
  const first = line('start', '2026-01-01T00:00:00.000Z');
  await mk('aurora/split/m1/journal.jsonl', first + line('here', '2026-01-02T00:00:00.000Z')); await mk('aurora/split/m1/current.md', 'here');
  await mk('lumina/split/m1/journal.jsonl', first + line('there', '2026-01-03T00:00:00.000Z')); await mk('lumina/split/m1/current.md', 'there');
  await mk('aurora/goes-on/m1/journal.jsonl', first); await mk('aurora/goes-on/m1/current.md', 'older');
  await mk('lumina/goes-on/m1/journal.jsonl', first + line('next', '2026-01-03T00:00:00.000Z')); await mk('lumina/goes-on/m1/current.md', 'newer');
  await PN.settleFormerNames();
  eq('both are kept', [await text(A, 'aurora/split/m1/current.md'), await text(A, 'aurora/split-from-lumina/m1/current.md')], ['here', 'there']);
  eq('one that goes on replaces the older one', await text(A, 'aurora/goes-on/m1/current.md'), 'newer');

  section('§6 the code folder');
  const AGENTS = path.join(folder, 'AGENTS.md'); const MARK = path.join(folder, '.curator-project');
  const sec = (project) => AI.composeProjectSection({ domain: 'dom', project, domainNeeded: false });
  await writeFile(AGENTS, '# My rules\n\nKeep it short.\n\n' + sec('lumina').trimEnd() + '\n\n## After\n\nMine too.\n');
  await writeFile(MARK, 'dom/lumina\n');
  const common = { domain: 'dom', project: 'aurora', domainNeeded: false, io: defaultIO(), platform: process.platform };
  const s = SW.planSection({ ...common, file: AGENTS });
  eq('the section is offered as an update, not refused', [s.action, s.reason || null], ['update', null]);
  const next = s._next ? s._next.toString('utf8') : '';
  eq('it is this project’s section, and the person’s own text stays', next, '# My rules\n\nKeep it short.\n\n' + sec('aurora').trimEnd() + '\n\n## After\n\nMine too.\n');
  const mkp = SW.planMarker({ ...common, file: MARK });
  eq('the project line too', [mkp.action, mkp._next && mkp._next.toString()], ['update', 'dom/aurora\n']);
  ok('nothing was written by planning', (await readFile(MARK, 'utf8')) === 'dom/lumina\n' && (await readFile(AGENTS, 'utf8')).includes(sec('lumina').trimEnd()));
  await writeFile(MARK, 'dom/atlas\n');
  eq('another project’s line is still refused', SW.planMarker({ ...common, file: MARK }).reason, 'marker_wrong_project');
  await writeFile(AGENTS, sec('atlas'));
  eq('and another project’s section', SW.planSection({ ...common, file: AGENTS }).reason, 'block_wrong_project');

  section('§5 the old name is used again on purpose');
  ok('made', (await WS.createProject('dom', 'lumina', {})).ok === true);
  await save('lumina', 'A again');
  await PN.settleFormerNames();
  eq('two projects', await names(), ['atlas', 'aurora', 'lumina']);
  eq('the old name means the new project', (await WS.resolveProject({ domain: 'dom', project: 'lumina' })).resolvedBy, 'explicit');
  eq('the renamed one no longer answers for it', PN.wasNamed('dom', 'aurora', 'lumina'), false);
  // Two computers: one made the name again while the other's copy of the renamed project still claims it.
  const claim = JSON.parse(await text(A, 'aurora/project.json') || '{}');
  await writeFile(state(A, 'aurora/project.json'), JSON.stringify({ ...claim, version: 1, formerNames: ['lumina'] }));
  await PN.settleFormerNames();
  eq('a claim never swallows a project somebody made', [await names(), await heads(A, 'lumina')], [['atlas', 'aurora', 'lumina'], ['A again']]);
  await writeFile(state(A, 'aurora/project.json'), JSON.stringify(claim));
  ok('renamed there and back', (await WS.renameProject('dom', 'aurora', 'b')).ok && (await WS.renameProject('dom', 'b', 'aurora')).ok);
  eq('never its own former name', JSON.parse(await text(A, 'aurora/project.json')).formerNames, ['b']);

  section('§7 delete, and the other computer saved after it');
  const w = await world();
  at(w.A);
  ok('deleted', (await WS.deleteProject('dom', 'lumina', { confirm: 'lumina' })).ok === true);
  await yes(sync.push);
  eq('§3 a delete still asks at the backup', asked, 1);
  at(w.B);
  await save('lumina', 'B later', 'one');
  let err = null;
  try { await yes(sync.sync); } catch (e) { err = e; }
  ok('the backup goes through', err === null, err && err.message.slice(0, 200));
  eq('only the later handoff is back', await heads(w.B, 'lumina'), ['B later']);
  at(w.A); await yes(sync.pull);
  eq('the same on the computer that deleted it', [await names(), await heads(w.A, 'lumina')], [['atlas', 'lumina'], ['B later']]);
} finally {
  __setUserDataDirOverride(null); config.__setDomainsDirOverride(null); sync.__setSyncTestOverrides({});
  await rm(ROOT, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
