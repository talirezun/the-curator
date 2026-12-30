#!/usr/bin/env node
/**
 * test-start-two-computers.js — OFFLINE (v4.26.0, P5; musts 9 and 11). Real git, two computers, a bare local repository,
 * invented data. NOTHING COMES BACK IN FORCE THROUGH BACKUP, and nobody's text is lost.
 *
 *   §1 a start travels; Undo here, a setting there; both backed up in either order
 *   §2 never sent: Undo takes it to the Trash and nothing of it is on GitHub; deleted there: Undo here ends it
 *   §3 the same project started on both with two lists: a conflict; Undo on one, and on both
 *   §4 Undo here, renamed there (and the other way round)
 *   §5 a merge that stopped, then Undo, then Back up now
 *   §5b Backup disconnected, Undo, connected again; the project deleted on both, restored from the Trash; a half-made start and
 *       "Start from GitHub's copy"
 *   §6 the other computer once on v4.25.0 (needs that commit in the repository)
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { backUp, computer, deps, lw, onGitHub, start, undo, use } from './test-helpers/start-git.mjs';
import { counter } from './test-helpers/setup-install-world.js';
import { LIST, ROOT, child } from './test-helpers/start-world.mjs';

const { ok, eq, section, done } = counter();
const put = (f, t) => { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, t); };
const INTO = { ...LIST, brain: 'work', newBrain: false };
const meta = (c, p = 'yoga-booking') => { try { return JSON.parse(readFileSync(path.join(c.domainsDir, 'work', 'state', p, 'project.json'), 'utf8')); } catch { return null; } };
const recOf = (c, p) => { const m = meta(c, p); return m ? [m.started && m.started.state, m.started && m.started.version, !!(m.orchestration && m.orchestration.on)] : null; };
const inForce = async (c, p = 'yoga-booking') => { await use(c); return (await c.m.WS.readOrchestration('work', p)).on; };

async function two() {
  const remote = lw.makeRemote();
  const a = await computer(remote, null);
  await a.m.F.createDomain('work', 'Work', '', 'generic');
  await lw.connect(a, 'push');
  await use(a); await a.m.WS.createProject('work', 'garden', { brief: '# garden\n\nMine.\n' }); await backUp(a);
  const b = await computer(remote, 'pull');
  return { remote, a, b };
}
const all = async (...cs) => { for (const c of cs) { const r = await backUp(c); if (!r.ok) throw new Error(`backup: ${r.code} ${r.message}`); } };

section('§1 a start travels, and so does its Undo');
for (const first of ['here', 'there']) {
  const { a, b } = await two();
  const run = await start(a, INTO); await all(a, b);
  eq('in force on both', [await inForce(a), await inForce(b)], [true, true]);
  const u = await undo(a, run);
  eq('it was sent, so it stays', [u.goes, u.why], ['stays', 'sent']);
  await use(b); await b.m.WS.setReadingBudget('work', 'yoga-booking', 9000);
  await lw.save(b, 'work', 'codex', 'b', 1, { project: 'yoga-booking' });
  await (first === 'here' ? all(a, b, a) : all(b, a, b));
  eq(`backed up ${first} first: off on both, the same bytes, his setting and the handoff kept`, [recOf(a), await inForce(a), await inForce(b), JSON.stringify(meta(a)) === JSON.stringify(meta(b)), JSON.stringify(meta(a)).includes('9000'), onGitHub(a.remote).some((f) => f.includes('yoga-booking/codex/'))], [['off', 2, false], false, false, true, true, true]);
}

section('§2 never sent, and deleted there');
{
  const { remote, a, b } = await two();
  const run = await start(a, INTO); const u = await undo(a, run); await all(a, b);
  eq('never sent: in the Trash, nothing of it on GitHub or there', [u.goes, onGitHub(remote).filter((f) => f.includes('yoga')), existsSync(path.join(b.domainsDir, 'work/state/yoga-booking'))], ['trash', [], false]);
  const run2 = await start(a, { ...INTO, project: 'choir-site', folder: 'choir-site' }); await all(a, b);
  await use(b); await b.m.WS.deleteProject('work', 'choir-site', { confirm: 'choir-site' }); await all(b, a);
  const u2 = await undo(a, run2);
  eq('deleted on the other computer: Undo says so and ends', [u2.ok, u2.why, a.m.RUNS.halfwayRuns().length], [true, 'gone', 0]);
}

section('§3 two lists for one project');
{
  const { a, b } = await two();
  const ra = await start(a, INTO); const rb = await start(b, { ...INTO, goal: 'Another goal.' });
  await all(a, b, a);
  eq('neither is in force', [recOf(a)[0], recOf(b)[0], await inForce(a), await inForce(b)], ['conflict', 'conflict', false, false]);
  const u = await undo(a, ra); await all(a, b);
  eq('Undo on one ends it on both', [u.ok, u.goes, recOf(a), recOf(b)], [true, 'stays', ['off', 2, false], ['off', 2, false]]);
  const u2 = await undo(b, rb);
  eq('Undo on the other too: it ends, nothing is written over', [u2.ok, u2.goes, recOf(b)], [true, 'stays', ['off', 2, false]]);
}
{
  const { a, b } = await two();
  const ra = await start(a, INTO); const rb = await start(b, { ...INTO, goal: 'Another goal.' });
  await all(a, b, a); await undo(a, ra); await undo(b, rb); await all(a, b, a);
  eq('Undo on both before a backup: off, not a conflict for ever', [recOf(a), recOf(b)], [['off', 2, false], ['off', 2, false]]);
}

section('§4 Undo here, renamed there');
for (const [name, order] of [['Undo is backed up first', 'ab'], ['the rename is backed up first', 'ba']]) {
  const { a, b } = await two();
  const run = await start(a, INTO); await all(a, b);
  await undo(a, run);
  await use(b); await b.m.WS.renameProject('work', 'yoga-booking', 'studio-site');
  await (order === 'ab' ? all(a, b, a, b) : all(b, a, b, a));
  eq(`${name}: off under the new name on both`, [recOf(a, 'studio-site'), recOf(b, 'studio-site'), await inForce(a, 'studio-site'), await inForce(b, 'studio-site')], [['off', 2, false], ['off', 2, false], false, false]);
}

{
  // git did not see the rename: the Undo lies under the old name, the start under the new one, and Backup joins the two.
  const { a } = await two();
  const run = await start(a, INTO); const on = meta(a);
  await undo(a, run, { sentBefore: async () => 'yes' }); const off = meta(a);
  await a.m.WS.renameProject('work', 'yoga-booking', 'studio-site');
  const at = (p) => path.join(a.domainsDir, 'work', 'state', p, 'project.json');
  put(at('studio-site'), JSON.stringify({ ...on, formerNames: ['yoga-booking'], readingBudget: 9000 })); put(at('yoga-booking'), JSON.stringify(off));
  await (await import('../src/brain/project-names.js')).settleFormerNames();
  eq('an Undo that came in under the old name holds under the new one, his setting stays', [recOf(a, 'studio-site'), await inForce(a, 'studio-site'), meta(a, 'studio-site').readingBudget, existsSync(at('yoga-booking'))], [['off', 2, false], false, 9000, false]);
}

section('§5 a merge that stopped, then Undo');
for (const kind of ['the same record, another setting', 'two lists']) {
  const { a, b } = await two();
  let run; let other = null;
  if (kind === 'two lists') { run = await start(a, INTO); other = await start(b, { ...INTO, goal: 'Another goal.' }); } else {
    run = await start(a, INTO); await all(a, b);
    await use(b); await b.m.WS.setReadingBudget('work', 'yoga-booking', 9000);
    await use(a); await a.m.WS.setReadingBudget('work', 'yoga-booking', 20000);
  }
  await all(b);
  // Back up now on A, cut off right after git's merge stopped: made here by git itself, without committing it.
  const g = (...x) => lw.git(x, { gitDir: a.gitDir, workTree: a.domainsDir, ok: [0, 1] });
  g('add', '-A'); g('commit', '-qm', 'Auto-save before sync'); g('fetch', '-q', 'origin'); g('merge', '--no-commit', '-X', 'theirs', 'origin/main');
  ok(`${kind}: the merge stands stopped`, existsSync(path.join(a.gitDir, 'MERGE_HEAD')));
  const u = await undo(a, run); ok('  Undo works', u.ok);
  await all(a, b);
  // Two lists: the folder held the other computer's record when Undo was pressed, and that one is not this run's to end.
  const end = kind === 'two lists' ? ['conflict', 1] : ['off', 2];
  eq('  not in force after Back up now, on either', [recOf(a).slice(0, 2), recOf(b).slice(0, 2), await inForce(a), await inForce(b)], [end, end, false, false]);
  if (other) { ok('  the other one\'s Undo ends it', (await undo(b, other)).ok); await all(b, a); eq('  on both', [recOf(a), recOf(b)], [['off', 2, false], ['off', 2, false]]); }
}

section('§5b disconnected in between, and from the Trash');
const LOC = { new: { ...LIST }, his: INTO };
const at = (c, list) => path.join(c.domainsDir, list.brain, 'state', 'yoga-booking');
const stand = (c, list) => { try { const j = JSON.parse(readFileSync(path.join(at(c, list), 'project.json'), 'utf8')); return [j.started.state, j.orchestration.on]; } catch { return null; } };
const left = async (c) => { await use(c); await lw.sync.disconnect(); };
for (const [name, list] of Object.entries(LOC)) for (const mode of ['merge', 'pull']) {
  const { a, b } = await two(); const run = await start(a, list); await all(a, b);
  eq(`${name} brain, ${mode}: in force on both`, [stand(a, list), stand(b, list)], [['on', true], ['on', true]]);
  await left(a); const u = await undo(a, run);
  eq('  it may have been sent: it stays, off', [u.goes, u.why, stand(a, list)], ['stays', 'sent', ['off', false]]);
  await use(a); await lw.sync.setup(`file://${a.remote}`, 't', mode, { confirmOverwrite: true });
  eq('  ★ connected again: still off here', stand(a, list), ['off', false]);
  await all(a, b); eq('  ★ and after a backup there', [stand(a, list), stand(b, list)], [['off', false], ['off', false]]);
}
{
  // The second lock alone: nothing noted that Backup was left, so Undo takes it to the Trash, and GitHub gives it back.
  const { a, b } = await two(); const run = await start(a, INTO); await all(a, b); await left(a); unlinkSync(path.join(a.userData, '.start', 'backup-left.json'));
  eq('without the note it goes to the Trash', (await undo(a, run)).goes, 'trash');
  await use(a); await lw.sync.setup(`file://${a.remote}`, 't', 'merge');
  eq('★ and what GitHub brings back is off at once', stand(a, INTO), ['off', false]);
  await all(a, b); eq('★ and there', stand(b, INTO), ['off', false]);
}
for (const who of ['here', 'there']) {
  const { a, b } = await two(); const run = await start(a, INTO); await all(a, b);
  const x = who === 'here' ? a : b; await use(x); await x.m.WS.deleteProject('work', 'yoga-booking', { confirm: 'yoga-booking' }); await all(x, x === a ? b : a);
  eq(`deleted ${who}, then Undo: it is not here`, (await undo(a, run)).why, 'gone');
  await use(x); const TI = await import('../src/brain/trash-items.js'); const [e] = readdirSync(path.join(x.userData, '.curator-trash', 'projects')).filter((n) => !n.endsWith('.json'));
  const r = await TI.restoreFromTrash('projects', e); if (!r.ok) throw new Error(r.message);
  await all(x, a, b, a);
  eq(`★ restored ${who} and backed up: in force on neither`, [stand(a, INTO), stand(b, INTO)], [['off', false], ['off', false]]);
}
{
  // Half made here; the same project comes with GitHub's copy.
  const { a, b, remote } = await two();
  await use(b); await b.m.WS.createProject('work', 'yoga-booking', { brief: '# yoga-booking\n\nTheirs.\n' }); await all(b);
  await left(a); const s = await a.m.send(INTO); child(a.w, { act: 'start', snapshot: s.snapshot, at: 'project' }); await use(a);
  const { runId } = a.m.RUNS.halfwayRuns()[0];
  let no = null; try { await lw.sync.setup(`file://${remote}`, 't', 'pull'); } catch (e) { no = e.curatorSyncCode; }
  eq('“Start from GitHub’s copy” asks first', no, 'pull-would-overwrite');
  await lw.sync.setup(`file://${remote}`, 't', 'pull', { confirmOverwrite: true });
  const theirs = () => readFileSync(path.join(at(a, INTO), 'project.md'), 'utf8').includes('Theirs.');
  eq('the run is still known, theirs is here', [a.m.RUNS.halfwayRuns().length, theirs()], [1, true]);
  const f = await a.m.RUN.finishRun(runId, deps(a)); await a.m.RUN.startSettled(runId);
  eq('★ Finish does not go on in the other one’s project', [f.reason, stand(a, INTO)], ['project-name-taken', null]);
  const u = await undo(a, runId); eq('Undo ends it and leaves theirs', [u.ok, u.goes, theirs()], [true, 'stays', true]);
}

section('§6 the other computer on v4.25.0');
{
  const OLD = '1fcef08a';
  let tar = null;
  try { tar = execFileSync('git', ['-C', ROOT, 'archive', OLD, 'src', 'package.json'], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* a shallow clone */ }
  if (!tar) console.log(`  – not run: this repository does not hold ${OLD}`);
  else {
    const { a, b } = await two();
    const old = path.join(b.base, 'v4250'); mkdirSync(old); execFileSync('tar', ['-x', '-C', old], { input: tar });
    symlinkSync(path.join(ROOT, 'node_modules'), path.join(old, 'node_modules'), 'junction');
    const oldBackUp = (more = '') => {
      const code = `const u=(p)=>new URL('file://${old}/src/brain/'+p).href;const [P,C,S,W]=[await import(u('paths.js')),await import(u('config.js')),await import(u('sync.js')),await import(u('working-state.js'))];`
        + `P.__setUserDataDirOverride(${JSON.stringify(b.userData)});C.__setDomainsDirOverride(${JSON.stringify(b.domainsDir)});S.__setSyncTestOverrides({gitDir:${JSON.stringify(b.gitDir)},configFile:${JSON.stringify(b.configFile)}});W.__resetInstallIdCache();${more}`
        + 'const y=[];for(let i=0;i<4;i++){try{await S.sync({confirmDeletions:y});break}catch(e){const t=e.curatorSyncDetails&&e.curatorSyncDetails.confirmToken;if(!t)throw e;y.push(t)}}process.exit(0)';
      const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: process.env, timeout: 90_000 });
      if (r.status !== 0) throw new Error(`v4.25.0: ${r.stderr.slice(-400)}`);
    };
    const run = await start(a, INTO); await all(a); oldBackUp();
    eq('it keeps the record', recOf(b), ['on', 1, true]);
    await undo(a, run);
    oldBackUp("await W.setReadingBudget('work','yoga-booking',9000);"); await all(a); oldBackUp(); await all(a);
    eq('Undo here, a setting there: off on both, the setting kept', [recOf(a), recOf(b), JSON.stringify(meta(a)).includes('9000')], [['off', 2, false], ['off', 2, false], true]);
    const run2 = await start(a, { ...INTO, project: 'choir-site', folder: 'choir-site' });
    await undo(a, run2); await all(a); oldBackUp(); await all(a);
    eq('never sent, undone: v4.25.0 never sees it', [recOf(b, 'choir-site'), recOf(a, 'choir-site')], [null, null]);
    const run3 = await start(a, { ...INTO, project: 'shop', folder: 'shop' }); await all(a); oldBackUp();
    await undo(a, run3); await all(a);
    oldBackUp("await W.renameProject('work','shop','new-shop');"); await all(a); oldBackUp(); await all(a);
    eq('Undo here, a rename there: not in force', [await inForce(a, 'new-shop'), recOf(a, 'new-shop')], [false, ['off', 2, false]]);
  }
}
done('test-start-two-computers');
