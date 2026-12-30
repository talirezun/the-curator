#!/usr/bin/env node
/**
 * test-start-backup-waits.js — OFFLINE (v4.26.0, P5; must 10). Real git, a bare local repository, invented data. While a start
 * stands half made:
 *   §1 Back up now sends nothing of it, after a stop at every place, and sends the rest (also of the same brain); it is said
 *   §2 the automatic backup: three ticks, no empty commit, no failure, no pause; the page's figures
 *   §3 the fast lane sends nothing of it, and the rest
 *   §4 the phone's copy: only what is half made waits, the rest of that brain and the other brains go; it is said
 *   §5 what git holds already goes along; a merge with the same name; Finish and Undo end the waiting
 *   §6 a damaged run file holds back its own project only; notes that cannot be listed: nothing is sent, and it is said
 *   §7 heldByBackup and sentBefore
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { backUp, commits, computer, deps, lw, onGitHub, start, undo, use } from './test-helpers/start-git.mjs';
import { counter } from './test-helpers/setup-install-world.js';
import { LIST, child } from './test-helpers/start-world.mjs';

const { ok, eq, section, done } = counter();
const put = (f, t) => { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, t); };
const INTO = { ...LIST, brain: 'work', newBrain: false };
const HELD = { true: 'yoga-studio', false: 'work/state/yoga-booking' };
const sent = (remote, list, ref) => onGitHub(remote, ref).filter((f) => f.startsWith(`${HELD[list.newBrain]}/`));

/** A computer with a brain of his that is backed up, and a start cut off at `at`. */
async function cut(list, at) {
  const remote = lw.makeRemote();
  const c = await computer(remote, null);
  await c.m.F.createDomain('work', 'Work', '', 'generic');
  await lw.connect(c, 'push'); await use(c);
  await c.m.WS.createProject('work', 'garden', { brief: '# garden\n\nMine.\n' });
  await backUp(c);
  const s = await c.m.send(list);
  const k = child(c.w, { act: 'start', snapshot: s.snapshot, at });
  if (k.signal !== 'SIGKILL') throw new Error(`not cut at ${at}: ${k.err}`);
  await use(c);
  return { c, remote, runId: c.m.RUNS.halfwayRuns()[0].runId };
}
const page = (c, name) => put(path.join(c.domainsDir, 'work', 'wiki', 'entities', `${name}.md`), `# ${name}\n`);

section('§1 Back up now');
for (const [list, places] of [[LIST, ['brain:made', 'brain:filled', 'project:made', 'instructions', 'record:made', 'end:made']], [INTO, ['project:made', 'project', 'record:made', 'end:made']]]) {
  for (const at of places) {
    const { c, remote } = await cut(list, at);
    page(c, 'mira');
    put(path.join(c.domainsDir, `${list.newBrain ? 'yoga-studio-2/wiki' : 'work/state/yoga-booking-2/codex/x-aaaaaa'}/near.md`), 'a name beside it\n');
    const r = await backUp(c);
    const files = onGitHub(remote);
    eq(`stopped at ${at} (${list.newBrain ? 'new brain' : 'his brain'}): nothing of it, all of the rest`, [r.ok, sent(remote, list), files.includes('work/wiki/entities/mira.md'), files.some((f) => f.endsWith('near.md'))], [true, [], true, true]);
    if (existsSync(path.join(c.domainsDir, HELD[list.newBrain]))) ok('  and it is said', /^Not backed up yet: yoga-/.test(r.r.warning || '') && r.r.startsWaiting.length === 1);
  }
}

section('§2 the automatic backup, three ticks');
{
  const { c, remote } = await cut(LIST, 'record:made');
  const auto = await import('../src/brain/auto-backup.js');
  auto.__setAutoBackupDepsForTest({ enabled: async () => true, configured: async () => true, busy: async () => false, loadPause: async () => null, savePause: async () => {} });
  const before = commits(remote); const outcomes = [];
  for (let i = 0; i < 3; i++) { await use(c); outcomes.push((await auto.runAutoBackupOnce()).outcome); }
  eq('three times nothing to do: no commit, no failure, no pause', [outcomes, commits(remote) - before, Number(lw.git(['rev-list', '--count', 'origin/main..HEAD'], { gitDir: c.gitDir }).trim()), (await auto.autoBackupStatus()).paused], [['nothing', 'nothing', 'nothing'], 0, 0, null]);
  page(c, 'nina'); await use(c); const last = (await auto.runAutoBackupOnce()).outcome;
  eq('a page is sent at the next tick, the start is not', [last, commits(remote) - before, sent(remote, LIST), onGitHub(remote).includes('work/wiki/entities/nina.md')], ['sent', 1, [], true]);
  auto.__setAutoBackupDepsForTest(null);
  lw.sync.__resetStatusCache();
  const s = await lw.sync.getStatus(); const p = await lw.sync.getPendingChanges(); const o = await lw.sync.getSyncOverview();
  eq('the figures: nothing pending, one start waits, not "all backed up"', [s.changesCount, p.up.total, s.startsWaiting, o.headline.wikiBackedUp], [0, 0, [{ brain: 'yoga-studio', project: null }], false]);
  eq('no question to him from Backup', await lw.sync.personNeededSentence(), null);
}

section('§3 the fast lane');
for (const list of [LIST, INTO]) {
  const { c, remote } = await cut(list, 'record:made');
  const me = c.m.WS.machineId();
  await lw.publish(c); await lw.save(c, 'work', 'codex', 'mine', 1, { project: 'garden' });
  await lw.save(c, list.brain, 'codex', 'half', 1, { project: 'yoga-booking' });
  await lw.enable(c); await lw.tick(c);
  const files = onGitHub(remote, `curator-state/${me}`);
  ok(`${list.newBrain ? 'new brain' : 'his brain'}: the rest is sent, nothing of the start`, files.some((f) => f.startsWith('work/state/garden/codex/')) && !files.some((f) => f.includes('yoga-booking')));
  eq('  what it would send', (await lw.lane.collectOwnState(c.domainsDir, me)).files.filter((f) => f.rel.includes('yoga')).length, 0);
}

section('§4 the phone’s copy');
{
  const { c, remote, runId } = await cut(INTO, 'project:made');
  const P = await import('../src/brain/cloud-publish.js'); P.__setServerProbeForTest(async () => true);
  const go = async (domains) => { await use(c); try { return (await P.publishCloudIndex({ domains })).ok; } catch (e) { return e.code || e.reason || e.message; } };
  const copy = () => lw.git(['grep', '-l', '-i', 'yoga', 'curator-cloud'], { gitDir: remote, ok: [1] }).split('\n').filter(Boolean);
  const list = () => { const m = JSON.parse(lw.git(['show', 'curator-cloud:manifest.json'], { gitDir: remote })); return [m.list_domains.domains, m.projects.map((p) => p.project)]; };
  const say = async (domains) => { P.__setCloudRecordForTest({ domains }); try { return (await P.phoneCopyState()).line; } finally { P.__setCloudRecordForTest(undefined); } };
  eq('★ his brain goes, without the half-made project, which no answer names', [await go(['work']), list(), copy()], [true, [['work'], ['garden']], []]);
  eq('★ and it is said', await say(['work']), 'Not on your phone yet: yoga-booking. The start stopped halfway. Finish or undo it on this computer.');
  await use(c); await c.m.F.createDomain('home', 'Home', '', 'generic'); await backUp(c);
  eq('another brain: goes, nothing to say', [await go(['home']), await say(['home'])], [true, null]);
  await undo(c, runId); await backUp(c);
  eq('after Undo: nothing waits', [await go(['work']), await say(['work'])], [true, null]);
}
{
  const { c, remote, runId } = await cut(LIST, 'project:made');
  const P = await import('../src/brain/cloud-publish.js');
  const pub = async () => { await use(c); await P.publishCloudIndex({ domains: ['work', 'yoga-studio'] }); return JSON.parse(lw.git(['show', 'curator-cloud:manifest.json'], { gitDir: remote })).list_domains.domains; };
  eq('★ a new brain that is half made waits alone, the other one goes', await pub(), ['work']);
  await use(c); await c.m.RUN.finishRun(runId, deps(c)); await c.m.RUN.startSettled(runId); await backUp(c);
  eq('after Finish it goes too', await pub(), ['work', 'yoga-studio']);
}
{
  // Stopped before there was anything of it (somebody's folder stood in the way): nothing waits, nothing is said.
  const { c } = await cut(INTO, 'folder');
  await use(c); const s = await lw.sync.getStatus(); eq('nothing is there yet: no word', s.startsWaiting || null, null);
}
{
  // An Undo that stopped: Finish is over, so it is not named.
  const { c, runId } = await cut(INTO, 'project');
  const k = child(c.w, { act: 'undo', runId, at: 'undo:run' }); const r = await backUp(c);
  eq('an Undo that stopped is said as that', [k.signal, r.r.warning, r.r.startsWaiting], ['SIGKILL', 'Not backed up yet: yoga-booking. Undo stopped before it was through. Press Undo again.', [{ brain: 'work', project: 'yoga-booking', undo: true }]]);
}

section('§5 it ends');
{
  const { c, remote, runId } = await cut(LIST, 'record:made');
  await backUp(c);
  await use(c); const f = await c.m.RUN.finishRun(runId, deps(c)); await c.m.RUN.startSettled(runId);
  const r = await backUp(c);
  ok('after Finish the whole of it is sent', f.ok && r.ok && sent(remote, LIST).includes('yoga-studio/state/yoga-booking/project.json') && !r.r.startsWaiting && !r.r.warning);
}
{
  const { c, remote, runId } = await cut(INTO, 'project');
  await undo(c, runId);
  const r = await backUp(c);
  eq('after Undo there is nothing of it to send', [r.ok, sent(remote, INTO), r.r.warning], [true, [], null]);
}
{
  // Another computer makes a brain of the same name while this one's start is half made.
  const { c, remote, runId } = await cut(LIST, 'project');
  const b = await computer(remote, 'pull');
  await b.m.F.createDomain('yoga-studio', 'Yoga', 'Theirs.', 'generic'); put(path.join(b.domainsDir, 'yoga-studio', 'wiki', 'entities', 'theirs.md'), '# Theirs\n');
  await backUp(b);
  const r = await backUp(c);
  eq('theirs comes in, what is only here waits', [r.ok || `${r.code} ${r.message}`, existsSync(path.join(c.domainsDir, 'yoga-studio', 'wiki', 'entities', 'theirs.md')), onGitHub(remote).filter((f) => f.startsWith('yoga-studio/state/'))], [true, true, []]);
  // …and he changes a page of theirs here: it is git's already, so it goes along, and no later merge is stopped by it.
  put(path.join(c.domainsDir, 'yoga-studio', 'wiki', 'entities', 'theirs.md'), '# Theirs\n\nMine too.\n');
  const r2 = await backUp(c);
  ok('a changed file git holds is sent', r2.ok && lw.git(['show', 'main:yoga-studio/wiki/entities/theirs.md'], { gitDir: remote }).includes('Mine too.'));
  ok('git\'s own ignore list is as before', !readFileSync(path.join(c.gitDir, 'info', 'exclude'), 'utf8').includes('yoga'));
  const u = await undo(c, runId);
  eq('Undo leaves that brain alone', [u.ok, u.goes, existsSync(path.join(c.domainsDir, 'yoga-studio', 'wiki', 'entities', 'theirs.md'))], [true, 'stays', true]);
}

{
  // The same when Backup is connected with Merge while a start stands half made.
  const remote = lw.makeRemote(); const b = await computer(remote, null);
  await b.m.F.createDomain('yoga-studio', 'Yoga', 'Theirs.', 'generic'); await lw.connect(b, 'push');
  const c = await computer(remote, null); await c.m.F.createDomain('home', 'Home', '', 'generic');
  const s = await c.m.send(LIST); child(c.w, { act: 'start', snapshot: s.snapshot, at: 'project' }); await use(c);
  await lw.connect(c, 'merge'); await backUp(c);
  const files = onGitHub(remote);
  eq('connected with Merge: his brain is there, theirs came in, the start waits', [files.includes('home/CLAUDE.md'), readFileSync(path.join(c.domainsDir, 'yoga-studio', 'CLAUDE.md'), 'utf8').includes('Theirs.'), files.filter((f) => f.startsWith('yoga-studio/state/'))], [true, true, []]);
}

section('§6 notes that cannot be read');
{
  const { c, remote } = await cut(INTO, 'record:made');
  const dir = path.join(c.userData, '.start', 'runs'); const f = path.join(dir, readdirSync(dir)[0]);
  writeFileSync(f, readFileSync(f, 'utf8').slice(0, 200)); page(c, 'mira');
  const r = await backUp(c);
  eq('a damaged run file holds back the project only', [r.ok, sent(remote, INTO), onGitHub(remote).includes('work/wiki/entities/mira.md')], [true, [], true]);
  renameSync(dir, `${dir}-away`); writeFileSync(dir, 'no folder'); page(c, 'nina');
  const before = commits(remote);
  const no = await backUp(c);
  eq('they cannot be listed: nothing is sent, and why', [no.ok, no.code, no.message.includes('.start'), commits(remote) - before], [false, 'sync-start-unreadable', true, 0]);
  ok('the automatic backup says the same', (await lw.sync.personNeededSentence() || '').includes('.start'));
  let lane = null; try { await lw.lane.collectOwnState(c.domainsDir, c.m.WS.machineId()); } catch (e) { lane = e.code || e.message; }
  ok('the fast lane sends nothing either', !!lane);
  await (await import('node:fs/promises')).unlink(dir); renameSync(`${dir}-away`, dir);
  eq('readable again: it goes on by itself', [(await backUp(c)).ok, await lw.sync.personNeededSentence(), onGitHub(remote).includes('work/wiki/entities/nina.md')], [true, null, true]);
}

section('§7 what Backup holds, and what it ever saw');
{
  const remote = lw.makeRemote(); const c = await computer(remote, null);
  const both = async (p) => { await use(c); return [await lw.sync.heldByBackup(p), await lw.sync.sentBefore(p)]; };
  eq('not connected', await both('work'), ['no', 'no']);
  await c.m.F.createDomain('Work', 'Work', '', 'generic'); await c.m.WS.createProject('Work', 'garden', { brief: '# g\n' });
  await lw.connect(c, 'push');
  eq('there, in any spelling', [await both('Work'), await both('work'), await both('work/state/Garden')], [['yes', 'yes'], ['yes', 'yes'], ['yes', 'yes']]);
  eq('not there', [await both('wor'), await both('Work/state/gard'), await both('Work/state/*')], [['no', 'no'], ['no', 'no'], ['no', 'no']]);
  await c.m.WS.deleteProject('Work', 'garden', { confirm: 'garden' }); await backUp(c);
  eq('deleted since: free again, and yet seen once', await both('work/state/GARDEN'), ['no', 'yes']);
  const b = await computer(remote, 'pull'); await b.m.F.createDomain('later', 'Later', '', 'generic'); await backUp(b);
  await use(c); lw.git(['fetch', '-q', 'origin'], { gitDir: c.gitDir });
  eq('on GitHub as last fetched, not here', await both('later'), ['yes', 'yes']);
  await use(b); for (const p of ['fast', 'faster']) await b.m.WS.createProject('Work', p, { brief: `# ${p}\n` });
  await b.m.WS.deleteProject('Work', 'fast', { confirm: 'fast' }); await lw.publish(b); await backUp(b); await backUp(c);
  await lw.save(b, 'Work', 'codex', 'b', 2, { project: 'faster' }); await lw.enable(b); await lw.tick(b); await lw.enable(c); await lw.tick(c);
  eq('a handoff only the fast lane brought', await both('Work/state/faster/codex'), ['no', 'yes']);
  renameSync(path.join(c.gitDir, 'objects'), path.join(c.gitDir, 'objects-away'));
  eq('git gives no answer', await both('Work'), ['unknown', 'unknown']);
}
done('test-start-backup-waits');
