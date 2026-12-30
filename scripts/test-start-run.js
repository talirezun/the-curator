#!/usr/bin/env node
/**
 * test-start-run.js — OFFLINE (v4.26.0, P4). What "Yes, start" makes (src/brain/start-run.js), what it refuses
 * (start-check.js) and Finish after a stop. Real folders, the real Setup installer over a fake home, invented data.
 *
 *   §1 a start: what is there afterwards, in which order, and what is not touched
 *   §2 must 3: an existing brain, project or folder is refused in every spelling, and stays byte for byte
 *   §3 must 3b: into a brain he has: only state/<project>/ is new; every reason to refuse one
 *   §4 must 10: killed (SIGKILL) at every step and between making and noting: "halfway", nothing by itself, Finish gives
 *      the tree of an undisturbed run, once, also pressed twice; what changed after the stop is not written over
 *   §5 the app connects, not the agent: same run, a refused agent app is left for him
 *   §6 the press works from what was shown; the record's writer
 */
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { counter } from './test-helpers/setup-install-world.js';
import { LIST, age, child, load, makeDirs, tree } from './test-helpers/start-world.mjs';

const { ok, eq, section, done } = counter();
const world = async (tag) => { const w = makeDirs(tag); return { w, m: await load(w) }; };
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const put = (f, t) => { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, t); };
const codes = (check) => check.problems.map((p) => p.reason);
const startAndWait = async (m, snapshot, deps = m.deps()) => { const r = await m.RUN.startRun(snapshot, deps); if (r.ok) await m.RUN.startSettled(r.runId); return r; };
const finishAndWait = async (m, runId, deps = m.deps()) => { const r = await m.RUN.finishRun(runId, deps); if (r.ok) await m.RUN.startSettled(r.runId); return r; };
/** What two runs of one list may differ in: times, run ids, this computer's name. */
const strip = (_rel, buf) => buf.toString('utf8').replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'T').replace(/\d{8}T\d{6}Z-[0-9a-f]{6}/g, 'RUN').replace(/"[\w./-]+-[0-9a-f]{6}"/g, '"ME"');
const made = (w) => ({ ...tree(w.DOM, { strip }), ...tree(w.HOME, { strip }) });

/** A brain he has, with three projects, pages, handoffs and a former name. */
async function ownBrain({ w, m }, name = 'My_Work') {
  await m.F.createDomain(name, 'My work', 'All I do.', 'generic');
  put(path.join(w.DOM, name, 'wiki', 'entities', 'mira.md'), '# Mira\n\nTeaches yoga.\n');
  for (const p of ['garden', 'choir', 'old-name']) await m.WS.createProject(name, p, { brief: `# ${p}\n\nMine.\n` });
  await m.WS.renameProject(name, 'old-name', 'new-name');
  put(path.join(w.DOM, name, 'state', 'garden', 'codex', 'box-aaaaaa', 'current.md'), '# Handoff\n\nWater the beans.\n');
  put(path.join(w.DOM, name, 'state', 'main', 'box-aaaaaa', 'current.md'), '# Handoff\n\nThe brain\'s own project.\n');
  age(w.DOM);
  return path.join(w.DOM, name);
}
/** What the project's own page asks (setup-check.js): does Claude Code find this project's section, and does each other agent? */
async function agentsKnow(w, brain) {
  const { inspectInstructionFile } = await import('../src/brain/setup-check.js'); const { TEMPLATE } = await import('../src/public/next/shared/agent-instructions.js');
  const at = (f, o) => inspectInstructionFile(path.join(w.PARENT, 'yoga-booking', f), { domain: brain, project: 'yoga-booking', template: TEMPLATE, ...o });
  const c = at('CLAUDE.md', { followImports: true }); const a = at('AGENTS.md', {});
  eq('every agent of the list knows the project, by the file it reads', [c.hasBlock, c.current, c.wrongProject, a.hasBlock, a.current], [true, true, false, true, true]);
}
const INTO = { ...LIST, brain: 'My_Work', newBrain: false };

// ─────────────────────────────────────────────────────────────────────────
section('§1 a start');
{
  const { w, m } = await world('run1');
  const s = await m.send();
  eq('nothing speaks against it', s.check.problems, []);
  eq('who gets connected', s.check.connect, ['claude-code', 'codex', 'antigravity']);
  eq('the instructions that are shown, with the file that leads Claude Code to them', [s.check.instructions.file, s.check.instructions.marker, s.check.instructions.also], ['AGENTS.md', 'yoga-studio/yoga-booking', [{ file: 'CLAUDE.md', text: '@AGENTS.md\n' }]]);
  const before = tree(w.TMP);
  await m.snapshotOf(s.id);
  eq('looking writes nothing', tree(w.TMP), before);
  const seen = []; let active = 0;
  const { fetch } = globalThis; globalThis.fetch = () => { throw new Error('no network'); };
  const r = await startAndWait(m, s.snapshot, m.deps({
    afterStep: async (n) => {
      seen.push(n);
      if (n === 'check' || n.startsWith('end')) return;
      if (m.REG.isDomainActive('yoga-studio')) active++;
      const pj = path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.json');
      if (!n.startsWith('record')) ok(`no record yet at ${n}`, !existsSync(pj));
    },
  }));
  globalThis.fetch = fetch;
  ok('it answers with the run', r.ok && m.RUNS.loadRun(r.runId) !== null);
  eq('the order', seen.filter((n) => !n.includes(':')), ['check', 'run', 'folder', 'brain', 'project', 'folder-record', 'connect', 'instructions', 'record', 'end']);
  eq('Backup, an update and a restart wait at every step', active, seen.filter((n) => n !== 'check' && !n.startsWith('end')).length);
  const run = m.RUNS.loadRun(r.runId);
  eq('the run is done', [run.state, run.stopped, m.REG.hasActiveWrites(), m.RUNS.halfwayRuns()], ['done', undefined, false, []]);
  const pj = json(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.json'));
  const rec = m.REC.normaliseStarted(pj.started);
  eq('the record is in force', [rec.state, rec.version, rec.run, rec.hash], ['on', 1, r.runId, m.SL.listHash(LIST)]);
  const me = m.WS.machineId();
  eq('he who plans is on this computer', [pj.orchestration.on, m.WS.normaliseOrchestration(pj.orchestration).orchestrator, pj.orchestration.version], [true, `claude-code/${me}`, 1]);
  ok('knowledgeDomains is not written', !('knowledgeDomains' in pj));
  const o = await m.WS.readOrchestration('yoga-studio', 'yoga-booking');
  eq('readOrchestration agrees', [o.on, o.orchestrator, o.error ?? null], [true, `claude-code/${me}`, null]);
  const spec = await m.WS.saveSpec('yoga-studio', 'yoga-booking', { scope: 'claude-code', harness: 'claude-code', expect: 0, base: 0, text: '# Spec\n' });
  ok('and he may save a plan (or is asked for its version, not refused as unknown)', spec.ok || !['not-orchestrator', 'orchestration-off'].includes(spec.reason));
  const brief = readFileSync(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.md'), 'utf8');
  const prov = m.WS.parseBriefProvenance(brief);
  eq('the brief is an agent\'s, on his behalf', [prov.kind, prov.harness, prov.commissionedBy], ['agent', 'claude-code', 'user']);
  ok('and holds the goal', brief.includes(`## Brief\n\n${LIST.goal}\n`));
  ok('the brain\'s description stays empty', !readFileSync(path.join(w.DOM, 'yoga-studio', 'CLAUDE.md'), 'utf8').includes(LIST.goal));
  eq('the folder holds the usual instructions and nothing of the list', [readdirSync(path.join(w.PARENT, 'yoga-booking')), readFileSync(path.join(w.PARENT, 'yoga-booking', 'AGENTS.md'), 'utf8')], [['.curator-project', 'AGENTS.md', 'CLAUDE.md'], s.check.instructions.text]);
  eq('CLAUDE.md only leads there: no second copy', readFileSync(path.join(w.PARENT, 'yoga-booking', 'CLAUDE.md'), 'utf8'), '@AGENTS.md\n');
  await agentsKnow(w, 'yoga-studio');
  eq('it is the project\'s folder here', m.cfg.getProjectRepo('yoga-studio', 'yoga-booking'), path.join(w.PARENT, 'yoga-booking'));
  eq('the list is over', [(await m.SL.loadList(s.id)).state, (await m.SL.loadList(s.id)).app.end.runId], ['started', r.runId]);
  const files = Object.entries(tree(w.DOM)).filter(([, v]) => v !== 'dir');
  eq('every file of the brain is noted with its hash', Object.fromEntries(Object.entries(run.files).sort()), Object.fromEntries(files.sort()));
  eq('three runs of Setup, each with its own Undo', [run.setupRuns.length, m.SI.readRuns().rows.map((x) => x.kind)], [3, ['apply', 'instructions', 'instructions']]);
  eq('no key, no Backup, no other setting', Object.keys(json(path.join(w.UD, '.curator-config.json'))), ['projectRepos']);
  eq('pressed again: refused', (await startAndWait(m, s.snapshot)).reason, 'list_changed');
  eq('Finish on a done run changes nothing', [(await finishAndWait(m, r.runId)).ok, m.RUNS.loadRuns().length], [true, 1]);
  if (process.platform !== 'win32') ok('the run file is his alone', (await import('node:fs')).statSync(path.join(w.UD, '.start', 'runs', readdirSync(path.join(w.UD, '.start', 'runs'))[0])).mode % 0o1000 === 0o600);
}
{
  const { w, m } = await world('run1b');
  const s = await m.send({ ...LIST, builds: ['claude-code'], checks: [], limits: { atOnce: 1, plannerMayStart: [] }, tasks: [{ title: 'All of it', by: 'claude-code' }], leftForYou: [] });
  const r = await startAndWait(m, s.snapshot);
  eq('one agent alone plans and builds', [r.ok, m.RUNS.loadRun(r.runId).state], [true, 'done']);
  ok('its record is in force', m.REC.normaliseStarted(json(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.json')).started).state === 'on');
}

// ─────────────────────────────────────────────────────────────────────────
section('§2 nothing that exists is adopted');
{
  const W = await world('run2'); const { w, m } = W;
  await ownBrain(W);
  await m.WS.createProject('My_Work', 'Curator', { brief: '# Curator\n\nMine.\n' });
  await m.F.createDomain('Caf\u00e9', 'Caf\u00e9', '', 'generic');
  mkdirSync(path.join(w.DOM, 'ghost', 'wiki'), { recursive: true });   // no CLAUDE.md: the app does not list it, and it is there
  for (const d of ['Yoga-Booking', 'taken']) put(path.join(w.PARENT, d, 'keep.txt'), 'mine');
  age(w.TMP);
  const before = { d: tree(w.DOM, { times: true }), h: tree(w.HOME, { times: true }) };
  const look = async (list, deps) => {
    const read = m.SL.readList(list);
    if (!read.ok) return [read.reason];
    const c = await m.CHECK.checkStart({ list: read.list, sentAs: 'codex', parent: w.PARENT }, m.deps(deps));
    ok(`refused: ${list.brain}/${list.project} (${list.folder})`, !c.ok);
    return codes(c);
  };
  const N = { ...LIST, folder: 'free', project: 'free' }; const E = { ...N, brain: 'My_Work', newBrain: false };
  eq('a project he has, new brain', await look({ ...N, project: 'curator' }), ['project-exists']);
  eq('a project he has, in the same brain', await look({ ...E, project: 'curator' }), ['project-name-taken', 'project-exists']);
  eq('its own spelling is no new name', await look({ ...N, project: 'Curator' }), ['bad-name']);
  eq('nor one with a combining accent', await look({ ...N, project: 'cura\u0301tor' }), ['bad-name']);
  eq('a folder of the knowledge folder that is no brain', await look({ ...N, brain: 'ghost' }), ['brain-exists']);
  ok('names are compared after NFC and without case', await m.CHECK.nameIn(w.DOM, 'CAFE\u0301') === true && await m.CHECK.nameIn(w.DOM, 'cafe') === false);
  await m.F.createDomain('Tea-House', 'Tea', '', 'generic'); age(w.TMP);
  before.d = tree(w.DOM, { times: true });
  eq('a brain he has, in small letters', await look({ ...N, brain: 'tea-house' }), ['brain-exists']);
  eq('a project named as a brain he has', await look({ ...N, project: 'tea-house' }), ['project-exists']);
  eq('a new brain named as a project he has', await look({ ...N, brain: 'garden' }), ['project-exists']);
  eq('a folder in another case', await look({ ...N, folder: 'yoga-booking' }), ['folder-exists']);
  eq('a folder', await look({ ...N, folder: 'taken' }), ['folder-exists']);
  for (const [name, why] of [['shared-x', 'reserved-name'], ['.x', 'bad-name'], ['handoffs', 'reserved-name'], ['con', 'reserved-name']]) {
    eq(`brain ${name}`, await look({ ...N, brain: name }), [why]);
    eq(`project ${name}`, await look({ ...N, project: name }), [why]);
  }
  eq('a brain only GitHub has', await look(N, { heldByBackup: async (p) => (p === 'yoga-studio' ? 'yes' : 'no') }), ['brain-exists']);
  eq('Backup cannot say', await look(N, { heldByBackup: async () => 'unknown' }), ['busy']);
  eq('a project only GitHub has', await look(E, { heldByBackup: async (p) => (p === 'My_Work/state/free' ? 'yes' : 'no') }), ['project-name-taken']);
  eq('nothing was touched', { d: tree(w.DOM, { times: true }), h: tree(w.HOME, { times: true }) }, before);

  // The disk decides, not only the look: the name appears after the last check.
  for (const [what, at, dir, reason] of [['folder', 'run', path.join(w.PARENT, 'free'), 'folder-exists'], ['brain', 'folder', path.join(w.DOM, 'yoga-studio'), 'brain-exists']]) {
    const X = await world(`run2-${what}`);
    const s = await X.m.send(N); const abs = dir.replace(w.TMP, X.w.TMP);
    const r = await startAndWait(X.m, s.snapshot, X.m.deps({ afterStep: async (n) => { if (n === at) put(path.join(abs, 'keep.txt'), 'mine'); } }));
    const run = X.m.RUNS.loadRun(r.runId);
    eq(`the ${what} appears after the check: stopped, not adopted`, [run.state, run.stopped.step, run.stopped.reason, tree(abs)['keep.txt'] !== undefined, readdirSync(abs)], ['running', what, reason, true, ['keep.txt']]);
    eq(`…and Finish refuses the ${what} too`, (await finishAndWait(X.m, r.runId)).reason, reason);
  }
}
{
  const { w, m } = await world('run2b');
  const at = async (parent, deps) => codes(await m.CHECK.checkStart({ list: LIST, sentAs: 'codex', parent }, m.deps(deps)));
  eq('no folder chosen', await at(null), ['no-parent']);
  eq('the folder is gone', await at(path.join(w.HOME, 'gone')), ['parent-gone']);
  eq('a relative path', await at('Projects'), ['folder-refused']);
  eq('home itself', await at(w.HOME), ['folder-refused']);
  eq('outside home', await at(w.TMP), ['folder-refused']);
  mkdirSync(path.join(w.TMP, 'disk')); symlinkSync(path.join(w.TMP, 'disk'), path.join(w.HOME, 'disk'));
  eq('another place outside home, also through a link', [await at(path.join(w.TMP, 'disk')), await at(path.join(w.HOME, 'disk'))], [['folder-refused'], ['folder-refused']]);
  mkdirSync(path.join(w.HOME, '.claude', 'x'), { recursive: true });
  eq('an agent app\'s own folder', await at(path.join(w.HOME, '.claude', 'x')), ['folder-refused']);
  symlinkSync(w.DOM, path.join(w.HOME, 'link'));
  eq('the knowledge folder through a link', await at(path.join(w.HOME, 'link')), ['folder-refused']);
  const end = m.REG.registerWrite('x', 'ingest');
  eq('somebody writes', await at(w.PARENT), ['busy']);
  end();
  m.REG.beginUpdate(); eq('an update', await at(w.PARENT), ['busy']); m.REG.endUpdate();
  const c = await m.CHECK.checkStart({ list: LIST, sentAs: 'codex', parent: w.PARENT }, { installer: m.installer });
  eq('a look that is not handed in is a refusal', [c.ok, codes(c), (await m.RUN.startRun({}, {})).reason], [false, ['busy'], 'busy']);
  renameSync(w.DOM, `${w.DOM}-away`);
  eq('the knowledge folder is not there: not made', [await at(w.PARENT), existsSync(w.DOM)], [['busy'], false]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§3 into a brain he has');
{
  const W = await world('run3'); const { w, m } = W;
  const dir = await ownBrain(W);
  const before = tree(dir, { times: true });
  const s = await m.send(INTO, { deps: m.deps({ ticked: async (b) => b === 'My_Work' }) });
  eq('shown: nothing against it, and that it is on the phone', [s.check.problems, s.check.brainFacts.onPhone, /^\d+:\d+$/.test(s.check.brainFacts.id)], [[], true, true]);
  const r = await startAndWait(m, s.snapshot, m.deps({ ticked: async () => true }));
  const run = m.RUNS.loadRun(r.runId);
  eq('done', [run.state, run.steps[1].facts.made, run.steps[1].facts.hadState], ['done', false, true]);
  const after = tree(dir, { times: true });
  eq('every earlier file has its bytes and its time', Object.fromEntries(Object.keys(before).map((k) => [k, after[k]])), before);
  eq('new is only the project', Object.keys(after).filter((k) => !(k in before)), ['state/yoga-booking', 'state/yoga-booking/project.json', 'state/yoga-booking/project.md']);
  eq('only the project\'s files are noted', Object.keys(run.files).sort(), ['My_Work/state/yoga-booking/project.json', 'My_Work/state/yoga-booking/project.md']);
  ok('the file name says which kind it is', readdirSync(path.join(w.UD, '.start', 'runs'))[0].endsWith('--p--yoga-booking--My_Work.json'));
}
{
  const W = await world('run3b'); const { w, m } = W;
  const dir = await ownBrain(W); const schema = path.join(dir, 'CLAUDE.md'); const good = readFileSync(schema);
  const look = async (list = INTO) => codes(await m.CHECK.checkStart({ list, sentAs: 'codex', parent: w.PARENT }, m.deps()));
  eq('control: this brain takes one', await look(), []);
  const wrote = async (t) => { writeFileSync(schema, t); const c = await look(); writeFileSync(schema, good); return c; };
  eq('read-only', await wrote('---\nreadonly: true\n---\n# x\n'), ['brain-read-only']);
  eq('read-only behind a byte order mark and a space', await wrote('\ufeff--- \nreadonly: true\n---\n# x\n'), ['brain-read-only']);
  eq('from the phone', await wrote('---\ncloud_brain: 0123abcd\n---\n# x\n'), ['brain-from-phone']);
  eq('from the phone, a damaged mark', await wrote('---\ncloud_brain: ???\n---\n# x\n'), ['brain-from-phone']);
  eq('empty', await wrote('\n'), ['brain-damaged']);
  eq('a block that is not closed', await wrote('---\nreadonly: true\n# x\n'), ['brain-damaged']);
  eq('no text', await wrote(Buffer.from([0xff, 0xfe, 0x23, 0x00])), ['brain-damaged']);
  if (process.platform !== 'win32' && process.getuid() !== 0) {
    chmodSync(schema, 0); const c = await look(); chmodSync(schema, 0o644);
    eq('locked', c, ['brain-damaged']);
  }
  eq('its name in another case', await look({ ...INTO, brain: 'my_work' }), ['brain-missing']);
  eq('no such brain', await look({ ...INTO, brain: 'Nowhere' }), ['brain-missing']);
  for (const [what, name] of [['a project', 'garden'], ['a save name', 'main'], ['a former name', 'old-name']]) ok(`${what} has the name`, (await look({ ...INTO, project: name }))[0] === 'project-name-taken');
  mkdirSync(path.join(dir, 'state', 'Empty'));
  eq('an empty folder has the name, in another case', await look({ ...INTO, project: 'empty' }), ['project-name-taken']);
  const state = path.join(dir, 'state');
  renameSync(state, `${dir}-state`); symlinkSync(`${dir}-state`, state);
  eq('state is a link', await look(), ['brain-damaged']);
  unlinkSync(state); symlinkSync(path.join(w.TMP, 'nowhere'), state);
  eq('state is a link to nothing', await look(), ['brain-damaged']);
  unlinkSync(state); writeFileSync(state, 'x');
  eq('state is a file', await look(), ['brain-damaged']);
  unlinkSync(state);
  eq('no state at all is fine', await look(), []);
  renameSync(path.join(dir, 'wiki'), `${dir}-wiki`);
  eq('no wiki', await look(), ['brain-damaged']);
  renameSync(`${dir}-wiki`, path.join(dir, 'wiki'));
  renameSync(dir, `${w.TMP}/elsewhere`); symlinkSync(`${w.TMP}/elsewhere`, dir);
  eq('the brain is a link', await look(), ['brain-missing']);
}
for (const [what, change, reason] of [
  ['renamed', (dir) => renameSync(dir, `${dir}2`), 'brain-missing'],
  ['deleted', (dir) => rmSync(dir, { recursive: true }), 'brain-missing'],
  ['replaced by another of the same name', (dir, w) => { renameSync(dir, path.join(w.TMP, 'away')); mkdirSync(path.join(dir, 'wiki'), { recursive: true }); writeFileSync(path.join(dir, 'CLAUDE.md'), '# other\n'); }, 'brain-moved'],
]) for (const when of ['ticket', 'check']) {
  const W = await world('run3c'); const { w, m } = W;
  const dir = await ownBrain(W);
  const s = await m.send(INTO);
  if (when === 'ticket') change(dir, w);
  const before = () => ({ ...tree(w.DOM), ...tree(w.PARENT) });
  let was = before();
  const r = await startAndWait(m, s.snapshot, m.deps({ afterStep: async (n) => { if (n === 'check' && when === 'check') { change(dir, w); was = before(); } } }));
  if (when === 'ticket') eq(`${what} between ticket and press: refused, nothing written, no run`, [r.reason, before(), m.RUNS.loadRuns()], [reason, was, []]);
  else {
    // Between the last look and the first write: the step's own look stops it before the brain is written.
    const run = m.RUNS.loadRuns()[0];
    eq(`${what} right after the check: nothing goes into the brain`, [run.stopped.step, run.stopped.reason, tree(w.DOM)], ['brain', reason, Object.fromEntries(Object.entries(was).filter(([k]) => existsSync(path.join(w.DOM, k))))]);
  }
}

// ─────────────────────────────────────────────────────────────────────────
section('§4 killed at every step, and Finish');
{
  const STEPS = ['folder', 'brain', 'project', 'folder-record', 'connect', 'instructions', 'record'];
  const places = ['run', ...STEPS.flatMap((s) => (s === 'folder-record' ? [s] : [`${s}:made`, ...(s === 'brain' ? ['brain:filled'] : []), s])), 'end:made'];
  for (const [kind, list] of [['new brain', LIST], ['his brain', INTO]]) {
    const prepare = async (tag) => { const W = await world(tag); if (!list.newBrain) await ownBrain(W); return W; };
    const good = await prepare('run4ref');
    const g = await good.m.send(list); await startAndWait(good.m, g.snapshot);
    const want = made(good.w);
    for (const at of places) {
      if (!list.newBrain && at.startsWith('brain:')) continue;   // nothing is made there
      const { w, m } = await prepare('run4');
      const old = list.newBrain ? {} : tree(path.join(w.DOM, 'My_Work'), { times: true });
      const s = await m.send(list);
      const k = child(w, { act: 'start', snapshot: s.snapshot, at });
      await load(w);
      const half = m.RUNS.halfwayRuns();
      const name = `${kind}, killed at ${at}`;
      if (k.signal !== 'SIGKILL' || half.length !== 1) { ok(`${name}: killed and halfway`, false, JSON.stringify(k)); continue; }
      const pj = path.join(w.DOM, list.brain, 'state', 'yoga-booking', 'project.json');
      ok(`${name}: halfway, the record only when it was written`, existsSync(pj) === (at.startsWith('record') || at.startsWith('end')));
      eq(`${name}: no backup may take it`, m.RUNS.unfinishedStartPaths(), [list.newBrain ? 'yoga-studio' : 'My_Work/state/yoga-booking']);
      const other = await m.send({ ...LIST, brain: 'other', project: 'another', folder: 'other' }, { sentAs: 'codex' });
      ok(`${name}: another start waits`, codes(other.check).includes('halfway'));
      await m.SL.withdrawList({ listId: other.id, sentAs: 'codex' });
      // Pressed twice, in a new process: once.
      const f = child(w, { act: 'finish', runId: half[0].runId, twice: true });
      eq(`${name}: Finish pressed twice goes once`, f.out && f.out.map((a) => a.ok || a.reason).sort(), ['busy', true]);
      const run = m.RUNS.loadRun(half[0].runId);
      eq(`${name}: done, with the tree of an undisturbed run`, [run.state, run.stopped ?? null, made(w)], ['done', null, want]);
      eq(`${name}: the list is over, one record`, [(await m.SL.loadList(s.id)).state, json(pj).started.version, json(pj).orchestration.version], ['started', 1, 1]);
      eq(`${name}: every noted file is as noted`, Object.entries(run.files).filter(([f2, h]) => tree(w.DOM)[f2] !== h), []);
      eq(`${name}: Setup's runs are all noted`, m.SI.readRuns().rows.map((x) => x.runId).sort(), [...run.setupRuns].sort());
      if (!list.newBrain) { const now = tree(path.join(w.DOM, 'My_Work'), { times: true }); eq(`${name}: his brain is untouched`, Object.fromEntries(Object.keys(old).map((x) => [x, now[x]])), old); }
      eq(`${name}: a third Finish changes nothing`, [(await finishAndWait(m, half[0].runId)).ok, made(w)], [true, want]);
    }
  }
}
{
  // What happened between the stop and Finish.
  const stopped = async (at, list = LIST) => {
    const W = await world('run4b'); if (!list.newBrain) await ownBrain(W);
    const s = await W.m.send(list); child(W.w, { act: 'start', snapshot: s.snapshot, at }); await load(W.w);
    return { ...W, id: W.m.RUNS.halfwayRuns()[0].runId };
  };
  let { w, m, id } = await stopped('project');
  const brief = path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.md');
  appendFileSync(brief, '\nMy own words.\n');
  const mine = readFileSync(brief, 'utf8');
  await finishAndWait(m, id);
  const run = m.RUNS.loadRun(id);
  eq('he wrote in the brief: his text stands, and the note is still the run\'s own hash', [run.state, readFileSync(brief, 'utf8'), run.files['yoga-studio/state/yoga-booking/project.md'] === tree(w.DOM)['yoga-studio/state/yoga-booking/project.md']], ['done', mine, false]);

  ({ w, m, id } = await stopped('project:made'));
  const b2 = path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.md');
  writeFileSync(b2, '# Another text\n');
  await finishAndWait(m, id);
  eq('another text where the brief was not noted yet: stopped, not written over', [m.RUNS.loadRun(id).stopped.reason, readFileSync(b2, 'utf8')], ['project-changed', '# Another text\n']);

  ({ w, m, id } = await stopped('folder:made'));
  put(path.join(w.PARENT, 'yoga-booking', 'keep.txt'), 'mine');
  eq('somebody filled the folder that was not noted', [(await finishAndWait(m, id)).reason, readdirSync(path.join(w.PARENT, 'yoga-booking'))], ['folder-exists', ['keep.txt']]);

  ({ w, m, id } = await stopped('folder'));
  renameSync(path.join(w.PARENT, 'yoga-booking'), path.join(w.PARENT, 'gone')); mkdirSync(path.join(w.PARENT, 'yoga-booking'));
  eq('another folder of that name', (await finishAndWait(m, id)).reason, 'folder-exists');

  // The same two after Finish has looked and before its step: the step looks for itself.
  for (const [at, change] of [
    ['folder:made', () => put(path.join(w.PARENT, 'yoga-booking', 'keep.txt'), 'mine')],
    ['folder', () => { renameSync(path.join(w.PARENT, 'yoga-booking'), path.join(w.PARENT, 'gone')); mkdirSync(path.join(w.PARENT, 'yoga-booking')); }],
  ]) {
    ({ w, m, id } = await stopped(at));
    await finishAndWait(m, id, m.deps({ afterStep: async (n) => { if (n === 'run') change(); } }));
    eq(`changed under Finish's hands (${at}): stopped, nothing written into it`, [m.RUNS.loadRun(id).stopped?.reason, readdirSync(path.join(w.PARENT, 'yoga-booking')).filter((n) => n !== 'keep.txt'), tree(w.DOM)], ['folder-exists', [], {}]);
  }

  ({ w, m, id } = await stopped('brain:made'));
  put(path.join(w.DOM, 'yoga-studio', 'raw', 'mine.txt'), 'mine');
  const t0 = tree(w.DOM);
  eq('a brain\'s folder that was not noted yet and is not empty: not taken for the run\'s', [(await finishAndWait(m, id)).reason, tree(w.DOM)], ['brain-exists', t0]);

  ({ w, m, id } = await stopped('brain:filled'));
  rmSync(path.join(w.DOM, 'yoga-studio', 'CLAUDE.md'));   // cut in the middle of filling it: CLAUDE.md is the last file
  writeFileSync(path.join(w.DOM, 'yoga-studio', 'wiki', 'log.md'), '# Ingest Log\n\nHis line.\n');
  appendFileSync(path.join(w.DOM, 'yoga-studio', 'wiki', 'index.md'), '\n| mine | entity | his line |\n');
  put(path.join(w.DOM, 'yoga-studio', 'raw', 'mine.txt'), 'mine');
  await finishAndWait(m, id);
  eq('his file in the half-made brain stays and is not noted as the run\'s', [m.RUNS.loadRun(id).state, existsSync(path.join(w.DOM, 'yoga-studio', 'raw', 'mine.txt')), 'yoga-studio/raw/mine.txt' in m.RUNS.loadRun(id).files, 'yoga-studio/wiki/log.md' in m.RUNS.loadRun(id).files, 'yoga-studio/wiki/index.md' in m.RUNS.loadRun(id).files, 'yoga-studio/CLAUDE.md' in m.RUNS.loadRun(id).files], ['done', true, false, false, false, true]);

  ({ w, m, id } = await stopped('project', INTO));
  renameSync(path.join(w.DOM, 'My_Work'), path.join(w.DOM, 'Renamed'));
  const t1 = tree(w.DOM);
  eq('the brain was renamed: refused, nothing written', [(await finishAndWait(m, id)).reason, tree(w.DOM)], ['brain-missing', t1]);
  mkdirSync(path.join(w.DOM, 'My_Work', 'wiki'), { recursive: true }); writeFileSync(path.join(w.DOM, 'My_Work', 'CLAUDE.md'), '# other\n');
  const t2 = tree(w.DOM);
  eq('and another took its name: refused, nothing written', [(await finishAndWait(m, id)).reason, tree(w.DOM)], ['brain-moved', t2]);

  ({ w, m, id } = await stopped('project'));
  rmSync(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking'), { recursive: true });
  eq('he deleted the project: refused, not made again', [(await finishAndWait(m, id)).reason, existsSync(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking'))], ['project-missing', false]);

  ({ w, m, id } = await stopped('project'));
  m.cfg.setProjectRepo('yoga-studio', 'yoga-booking', w.PARENT);
  await finishAndWait(m, id);
  eq('he chose another folder: his choice stands', [m.RUNS.loadRun(id).stopped.step, m.RUNS.loadRun(id).stopped.reason, m.cfg.getProjectRepo('yoga-studio', 'yoga-booking')], ['folder-record', 'project-changed', w.PARENT]);

  ({ w, m, id } = await stopped('instructions'));
  put(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.json'), '{"orchestration": broken');
  await finishAndWait(m, id);
  eq('a project.json that cannot be read is not written over', [m.RUNS.loadRun(id).stopped.step, readFileSync(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.json'), 'utf8')], ['record', '{"orchestration": broken']);

  ({ w, m, id } = await stopped('connect'));
  const shown = m.RUNS.loadRun(id);
  shown.snapshot.instructions.text = shown.snapshot.instructions.text.replace('Working state', 'Older words');
  await m.RUNS.saveRun(shown);
  await finishAndWait(m, id);
  eq('the instructions are others than he was shown (an update since): not written', [m.RUNS.loadRun(id).stopped.reason, readdirSync(path.join(w.PARENT, 'yoga-booking'))], ['instructions-changed', []]);

  ({ w, m, id } = await stopped('brain'));
  const f = path.join(w.UD, '.start', 'runs', readdirSync(path.join(w.UD, '.start', 'runs'))[0]);
  writeFileSync(f, '{ half');
  eq('a damaged run file still holds the brain back, and cannot be finished', [m.RUNS.unfinishedStartPaths(), m.RUNS.halfwayRuns().length, (await finishAndWait(m, id)).reason, (await finishAndWait(m, 'x')).reason], [['yoga-studio'], 1, 'run-unreadable', 'run-unknown']);
}

{
  // Fable's reading of 249: Finish takes nothing the run did not make.
  const stopped = async (at, list = LIST) => {
    const W = await world('run4c');
    const s = await W.m.send(list); child(W.w, { act: 'start', snapshot: s.snapshot, at }); await load(W.w);
    return { ...W, id: W.m.RUNS.halfwayRuns()[0].runId };
  };
  const begin = async (m, id, name) => {
    const run = m.RUNS.loadRun(id);
    run.steps.push({ name, state: 'started', at: new Date().toISOString(), facts: {} });
    await m.RUNS.saveRun(run);
  };

  // A backup's pull filled the run's empty folder with the brain of that name from another computer, or from the phone.
  let { w, m, id } = await stopped('brain');
  const dir = path.join(w.DOM, 'yoga-studio');
  put(path.join(dir, 'CLAUDE.md'), '---\ncloud_brain: 0123abcd\n---\n# Theirs\n');
  put(path.join(dir, 'wiki', 'entities', 'theirs.md'), '# Theirs\n');
  const t0 = tree(w.DOM);
  const held = (a) => m.deps({ heldByBackup: async (p) => (p === 'yoga-studio' ? a : 'no') });
  eq('a brain that Backup brought is never taken', [(await finishAndWait(m, id, held('yes'))).reason, tree(w.DOM)], ['brain-exists', t0]);
  eq('Backup cannot say: nothing is done', [(await finishAndWait(m, id, held('unknown'))).reason, tree(w.DOM)], ['busy', t0]);

  // The same when it arrives after Finish has looked, before the step.
  ({ w, m, id } = await stopped('brain:made'));
  await finishAndWait(m, id, m.deps({ heldByBackup: async () => 'yes' }));
  eq('it arrives under Finish\'s hands: the step asks too', [m.RUNS.loadRun(id).stopped?.reason, m.RUNS.loadRun(id).stopped?.step, tree(w.DOM)], ['brain-exists', 'brain', { 'yoga-studio': 'dir' }]);

  // Cut between the project's folder and its brief: the empty folder is no taken name.
  ({ w, m, id } = await stopped('brain'));
  await begin(m, id, 'project');
  put(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', '.tmp-cut'), 'half');
  await finishAndWait(m, id);
  eq('an empty project folder does not stop Finish for ever', [m.RUNS.loadRun(id).state, m.RUNS.loadRun(id).stopped?.reason, existsSync(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', '.tmp-cut'))], ['done', undefined, false]);

  // He made a project with the new brain's name, in another brain, during the stop.
  ({ w, m, id } = await stopped('folder'));
  await m.F.createDomain('Other', 'Other', '', 'generic');
  await m.WS.createProject('Other', 'yoga-studio', { brief: '# yoga-studio\n\nMine.\n' });
  const t4 = tree(w.DOM);
  eq('the new brain does not take the name of a project', [(await finishAndWait(m, id)).reason, tree(w.DOM)], ['project-exists', t4]);
  // He deleted the instructions after they were written.
  ({ w, m, id } = await stopped('instructions'));
  rmSync(path.join(w.PARENT, 'yoga-booking', 'AGENTS.md'));
  const n = m.SI.readRuns().rows.length;
  await finishAndWait(m, id);
  eq('a done step is not done again', [m.RUNS.loadRun(id).state, existsSync(path.join(w.PARENT, 'yoga-booking', 'AGENTS.md')), m.SI.readRuns().rows.length], ['done', false, n]);

  // Cut between the section and the file that leads to it.
  ({ w, m, id } = await stopped('instructions:made'));
  eq('cut between the two files', readdirSync(path.join(w.PARENT, 'yoga-booking')), ['.curator-project', 'AGENTS.md']);
  await finishAndWait(m, id);
  eq('Finish makes the one that is missing, once, and the section stays one', [m.RUNS.loadRun(id).state, readFileSync(path.join(w.PARENT, 'yoga-booking', 'CLAUDE.md'), 'utf8'), readFileSync(path.join(w.PARENT, 'yoga-booking', 'AGENTS.md'), 'utf8')], ['done', '@AGENTS.md\n', m.RUNS.loadRun(id).snapshot.instructions.text]);
  ({ w, m, id } = await stopped('instructions:made'));
  put(path.join(w.PARENT, 'yoga-booking', 'CLAUDE.md'), '# Mine\n\nShort sentences.\n');
  await finishAndWait(m, id);
  eq('a CLAUDE.md somebody wrote meanwhile keeps every word and gets the line', [m.RUNS.loadRun(id).state, readFileSync(path.join(w.PARENT, 'yoga-booking', 'CLAUDE.md'), 'utf8')], ['done', '# Mine\n\nShort sentences.\n\n@AGENTS.md\n']);
  await agentsKnow(w, 'yoga-studio');

  // Who is on the list decides which files there are.
  for (const [who, l, files] of [
    ['no Claude', { plans: 'codex', builds: ['codex'], checks: [] }, ['.curator-project', 'AGENTS.md']],
    ['Claude alone, with Codex on this computer (Setup’s own rule for it)', { plans: 'claude-code', builds: ['claude-code'], checks: [], tasks: [{ title: 'Show the classes', by: 'claude-code' }] }, ['.curator-project', 'AGENTS.md', 'CLAUDE.md']],
    ['the Claude app checks', { plans: 'codex', builds: ['codex'], checks: ['claude-desktop'] }, ['.curator-project', 'AGENTS.md', 'CLAUDE.md']],
  ]) {
    const X = await world('run4e'); const s = await X.m.send({ ...LIST, limits: { atOnce: 1, plannerMayStart: [] }, leftForYou: [], ...l });
    await startAndWait(X.m, s.snapshot);
    eq(`the files: ${who}`, readdirSync(path.join(X.w.PARENT, 'yoga-booking')), files);
  }

  // Somebody else made the folder, empty, after the last look.
  for (const [what, at, dir, reason] of [['folder', 'run', (x) => path.join(x.PARENT, 'yoga-booking'), 'folder-exists'], ['brain', 'folder', (x) => path.join(x.DOM, 'yoga-studio'), 'brain-exists']]) {
    const X = await world('run4d');
    const s = await X.m.send();
    const r = await startAndWait(X.m, s.snapshot, X.m.deps({ afterStep: async (k) => { if (k === at) mkdirSync(dir(X.w)); } }));
    await finishAndWait(X.m, r.runId);
    eq(`somebody's empty ${what} folder is not adopted by Finish`, [X.m.RUNS.loadRun(r.runId).state, X.m.RUNS.loadRun(r.runId).stopped?.reason, readdirSync(dir(X.w))], ['running', reason, []]);
    rmSync(dir(X.w), { recursive: true });
    await finishAndWait(X.m, r.runId);
    eq(`…and once it is gone, Finish makes its own (${what})`, X.m.RUNS.loadRun(r.runId).state, 'done');
  }

  // An agent made a project of this name seconds after the stop.
  ({ w, m, id } = await stopped('brain'));
  await begin(m, id, 'project');
  await m.WS.createProject('yoga-studio', 'yoga-booking', { brief: '# yoga-booking\n\n## Brief\n\nThe agent\'s own, other plan.\n', authoredBy: { kind: 'agent', harness: 'claude-code', instructedBy: 'user' } });
  const t1 = tree(w.DOM);
  await finishAndWait(m, id);
  eq('a project an agent made meanwhile is never taken', [m.RUNS.loadRun(id).stopped?.reason, tree(w.DOM), Object.keys(m.RUNS.loadRun(id).files).filter((f) => f.includes('/state/'))], ['project-changed', t1, []]);

  // Its own brief is still known when the store keeps the goal in other characters than the list's.
  ({ w, m, id } = await stopped('project:made', { ...LIST, goal: 'Book a mat at https://example.com today.' }));
  ok('(the goal is kept in other characters)', !readFileSync(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.md'), 'utf8').includes('https://'));
  await finishAndWait(m, id);
  eq('its own brief is known again', [m.RUNS.loadRun(id).state, m.RUNS.loadRun(id).stopped?.reason], ['done', undefined]);

  // He connects the same apps in Setup himself during the stop.
  ({ w, m, id } = await stopped('folder-record'));
  await begin(m, id, 'connect');
  const input = await m.installer.buildSetupInput({ harnesses: m.RUNS.loadRun(id).snapshot.connect, role: 'build', domain: null, project: null, parts: ['mcp', 'skills'] });
  const his = await m.installer.applySetup(input, m.installer.installerCtx(), { expectBasis: m.installer.planSetup(input).basis });
  await finishAndWait(m, id);
  const run = m.RUNS.loadRun(id);
  eq('his own Setup press is not the run\'s', [!!his.runId, run.state, run.setupRuns.includes(his.runId), run.setupRuns.length], [true, 'done', false, 2]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§5 the app connects');
{
  const { w, m } = await world('run5');
  put(path.join(w.HOME, '.codex', 'config.toml'), '[mcp_servers.other]\ncommand = "npx"\n');
  const s = await m.send();
  const r = await startAndWait(m, s.snapshot);
  const run = m.RUNS.loadRun(r.runId); const c = run.steps.find((x) => x.name === 'connect');
  eq('what Setup will not do is left for him and does not stop the start', [run.state, c.state, c.facts.left, c.facts.refused[0].reason], ['done', 'partly', ['claude-code'], 'cli_not_found']);
  const toml = readFileSync(path.join(w.HOME, '.codex', 'config.toml'), 'utf8');
  ok('Codex is connected, its other entry is there', toml.includes('my-curator') && toml.startsWith('[mcp_servers.other]\ncommand = "npx"\n'));
  ok('a copy was kept first', m.SI.readRuns().rows[0].items.some((i) => i.harness === 'codex' && i.backup));
  const undo = m.SI.planUndo(run.setupRuns[0], await m.SC.undoCtx());
  ok('and Setup\'s own Undo can put it back', undo.ok, JSON.stringify(undo.refusals));
}
{
  const { w, m } = await world('run5b');
  const s = await m.send();
  m.seams({ detected: { antigravity: true } });
  eq('another plan than the one shown: refused before anything is made', [(await startAndWait(m, s.snapshot)).reason, tree(w.DOM), readdirSync(w.PARENT)], ['list_changed', {}, []]);
  m.seams();
  const r = await startAndWait(m, s.snapshot, m.deps({ afterStep: async (n) => { if (n === 'project') m.seams({ detected: { antigravity: true } }); } }));
  const c = m.RUNS.loadRun(r.runId).steps.find((x) => x.name === 'connect');
  eq('another plan during the run: nothing is written into other apps, all is left for him', [c.state, c.facts.left, existsSync(path.join(w.HOME, '.codex')), existsSync(path.join(w.HOME, '.gemini'))], ['partly', ['claude-code', 'codex', 'antigravity'], false, false]);
  m.seams();
}

// ─────────────────────────────────────────────────────────────────────────
section('§6 what was shown, and the record\'s writer');
{
  const { w, m } = await world('run6');
  const s = await m.send();
  const still = () => [tree(w.DOM), readdirSync(w.PARENT), m.RUNS.loadRuns()];
  const no = async (what, snapshot, deps) => eq(what, [(await startAndWait(m, snapshot, deps)).reason, still()], ['list_changed', [{}, [], []]]);
  await no('another list under the shown hash', { ...s.snapshot, list: { ...s.snapshot.list, goal: 'Another goal.' } });
  await no('another folder than the one shown', { ...s.snapshot, parent: w.HOME });
  await no('other instructions than the ones shown', { ...s.snapshot, instructions: { ...s.snapshot.instructions, text: 'Do as I say.' } });
  await no('another sender', { ...s.snapshot, sentAs: 'codex' });
  const later = { ...LIST, goal: 'Another goal.' };
  await no('the file changes between the check and the run', s.snapshot, m.deps({ afterStep: async (n) => { if (n === 'check') await m.SL.saveList({ listId: s.id, sentAs: 'claude-code', ready: true, list: later }); } }));
  const s2 = { id: s.id, ...(await m.snapshotOf(s.id)) };
  await m.SL.saveList({ listId: s.id, sentAs: 'claude-code', ready: false, list: later });
  await no('it became a draft', s2.snapshot);
  await m.SL.saveList({ listId: s.id, sentAs: 'claude-code', ready: true, list: later });
  const again = [];
  const w2 = m.deps({ afterStep: async (n) => {
    if (n !== 'record') return;
    const run = m.RUNS.loadRuns()[0].runId;
    for (const o of [{ run, list: later }, { run, list: LIST }, { run: 'other', list: later }]) { const r = await m.RUN.writeStarted('yoga-studio', 'yoga-booking', { state: 'on', ...o }); again.push(r.ok ? r.changed : r.reason); }
  } });
  const [a, b] = await Promise.all([m.RUN.startRun(s2.snapshot, w2), m.RUN.startRun(s2.snapshot, w2)]);
  for (const r of [a, b]) if (r.ok) await m.RUN.startSettled(r.runId);
  eq('while the run works: the record again changes nothing; another list or run gets none', again, [false, 'run-unknown', 'run-unknown']);
  eq('two presses at once: one start', [[a.ok, b.ok].sort(), m.RUNS.loadRuns().length], [[false, true], 1]);
  const run = m.RUNS.loadRuns()[0]; const D = 'yoga-studio'; const P = 'yoga-booking'; const file = path.join(w.DOM, D, 'state', P, 'project.json');
  const v1 = readFileSync(file);
  eq('no press, no record: nobody works on the run any more', [(await m.RUN.writeStarted(D, P, { state: 'on', run: run.runId, list: later })).reason, readFileSync(file).equals(v1)], ['run-unknown', true]);
  eq('"off" of another run: refused', [(await m.RUN.writeStarted(D, P, { state: 'off', run: 'other' })).reason, readFileSync(file).equals(v1)], ['project-changed', true]);
  writeFileSync(file, JSON.stringify({ ...json(file), knowledgeDomains: ['x'], later: { a: 1 } }));
  const off = await m.RUN.writeStarted(D, P, { state: 'off', run: run.runId, hash: run.snapshot.hash });
  const now = json(file);
  eq('Undo\'s "off" is a new version of both; every other field stays', [off.version, now.started.state, now.started.version, 'list' in now.started, now.orchestration.on, now.orchestration.version, now.knowledgeDomains, now.later], [2, 'off', 2, false, false, 2, ['x'], { a: 1 }]);
  eq('nothing is in force', [m.REC.namedAgents(now.started), (await m.WS.readOrchestration(D, P)).on], [[], false]);
  eq('"off" again: nothing changes', (await m.RUN.writeStarted(D, P, { state: 'off', run: run.runId })).changed, false);
  const mine = { hash: run.snapshot.hash, by: m.WS.machineId(), at: '2026-12-28T20:00:00.000Z', state: 'on' };
  writeFileSync(file, JSON.stringify({ ...now, started: { v: 1, version: 4, state: 'conflict', of: [mine, { ...mine, hash: 'a'.repeat(64) }] } }));
  eq('over a conflict this start is part of', [(await m.RUN.writeStarted(D, P, { state: 'off', run: run.runId, hash: 'b'.repeat(64) })).reason, (await m.RUN.writeStarted(D, P, { state: 'off', run: run.runId, hash: mine.hash })).version], ['project-changed', 5]);
}
done('test-start-run');
