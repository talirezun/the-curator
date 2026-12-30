#!/usr/bin/env node
/**
 * test-start-repairs-v426.js — OFFLINE regression tests for v4.26.0 start repairs:
 *
 *   §1 A2 + C1: propose_start refuses withdraw and overwrite while a run exists (with true words for
 *      running/halfway/undoing runs), a second list is not two-lists, and get_start falls back to the run
 *   §2 C2: get_start does not tell the agent to press "Yes, start" when a halfway run file is damaged
 *   §3 B1: Undo keeps skills installed by a skills-only Setup run when another project uses that harness
 *   §4 B2: After a crash at record:made + project.json edit + Finish, previewUndo agrees with undoRun (stays)
 *   §5 B3: Undo after a newBrain:true start stops at a foreign folder reports nothing-made, not gone
 *   §6 a list sent after a damaged run of the same name is a new one, for the agent and on the page
 *   §7 a finished run noted by a newer version is over, not halfway; a read-only copy under any name has no row
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { counter } from './test-helpers/setup-install-world.js';
import { LIST, child, load, makeDirs, mod } from './test-helpers/start-world.mjs';

const { ok, eq, section, done } = counter();
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));

let n = 0;
async function world(tag = 'rep') {
  const w = makeDirs(`${tag}${n++}`);
  const m = await load(w);
  process.env.CURATOR_TEST_SETUP_HOME = w.HOME;
  return { w, m };
}

const first = await world('a2c1');
const MCP = await import(mod('mcp/tools/start.js'));

// ─────────────────────────────────────────────────────────────────────────
section('§1 A2 + C1: propose_start and get_start with an active or halfway run');
{
  const { w, m } = first;
  const s = await MCP.proposeStartHandler({ sent_as: 'claude-code', ready: true, list: LIST });
  ok('propose_start saved the list', s.ok === true && typeof s.list_id === 'string', s);
  const id = s.list_id;
  const listPath = path.join(w.UD, '.start', 'lists', `${id}.json`);

  const run = m.RUNS.newRun({ id, list: LIST }, { by: 'box-aaaaaa' });
  await m.RUNS.saveRun(run);

  const wRes = await MCP.proposeStartHandler({ list_id: id, sent_as: 'claude-code', withdraw: true });
  eq('withdraw while running/halfway is refused as list-over', [wRes.ok, wRes.reason], [false, 'list-over']);
  ok('withdraw refusal words are true for an unfinished run', !/This list is over|Send a new one/i.test(wRes.error) && /already pressed/i.test(wRes.error) && /get_start/.test(wRes.error), wRes.error);
  ok('list file stays on disk after refused withdraw', existsSync(listPath));

  const uRes = await MCP.proposeStartHandler({ list_id: id, sent_as: 'claude-code', ready: true, list: { ...LIST, goal: 'Revised goal after press.' } });
  eq('overwrite while running/halfway is refused as list-over', [uRes.ok, uRes.reason], [false, 'list-over']);
  ok('overwrite refusal words are true for an unfinished run', !/This list is over|Send a new one/i.test(uRes.error) && /already pressed/i.test(uRes.error) && /get_start/.test(uRes.error), uRes.error);
  eq('list file was not overwritten', json(listPath).list.goal, LIST.goal);

  run.state = 'undoing';
  await m.RUNS.saveRun(run);
  const undRes = await MCP.proposeStartHandler({ list_id: id, sent_as: 'claude-code', withdraw: true });
  eq('withdraw while undoing is refused as list-over', [undRes.ok, undRes.reason], [false, 'list-over']);
  ok('undoing refusal words are true for an unfinished undo', !/This list is over|Send a new one/i.test(undRes.error) && /already pressed/i.test(undRes.error), undRes.error);

  run.state = 'running';
  await m.RUNS.saveRun(run);
  const second = await MCP.proposeStartHandler({ sent_as: 'codex', ready: true, list: LIST });
  eq('a second list for the same project while the first has a run is not two-lists', [second.ok, second.state], [true, 'waiting']);
  eq('loadList also sees the second list as ready, not two-lists', (await m.SL.loadList(second.list_id)).state, 'ready');

  // If the list file is gone (e.g. pruned or removed) while the run remains, get_start falls back to the run.
  unlinkSync(listPath);
  const gRunning = await MCP.getStartHandler({ list_id: id });
  ok('get_start falls back to a running/halfway run when the list file is missing', gRunning.ok === true && gRunning.one && gRunning.one.list_id === id && gRunning.one.state === 'waiting' && /has not finished/.test(gRunning.one.next), gRunning);

  run.state = 'done';
  await m.RUNS.saveRun(run);
  const gDone = await MCP.getStartHandler({ list_id: id, sent_as: 'claude-code' });
  ok('get_start falls back to a finished run when the list file is missing', gDone.ok === true && gDone.one && gDone.one.state === 'started' && gDone.one.name === LIST.project, gDone);
}

// ─────────────────────────────────────────────────────────────────────────
section('§2 C2: get_start with a damaged halfway run file');
{
  const { w, m } = await world('c2');
  const runsDir = path.join(w.UD, '.start', 'runs');

  // newBrain: true
  const s1 = await MCP.proposeStartHandler({ sent_as: 'claude-code', ready: true, list: LIST });
  const r1 = m.RUNS.newRun({ id: s1.list_id, list: LIST }, { by: 'box-aaaaaa' });
  await m.RUNS.saveRun(r1);
  const f1 = readdirSync(runsDir).find((f) => f.startsWith(r1.runId));
  writeFileSync(path.join(runsDir, f1), 'broken');

  const g1 = await MCP.getStartHandler({ list_id: s1.list_id });
  ok('damaged halfway run (newBrain:true) does not tell the agent to press Yes, start', g1.ok === true && g1.one.state === 'waiting' && /has not finished/.test(g1.one.next) && !/press Yes, start/.test(g1.one.next), g1.one);

  const w1 = await MCP.proposeStartHandler({ list_id: s1.list_id, sent_as: 'claude-code', withdraw: true });
  eq('propose_start also refuses withdraw for a damaged halfway run', [w1.ok, w1.reason], [false, 'list-over']);

  // newBrain: false
  const into = { ...LIST, brain: 'my-work', newBrain: false, project: 'yoga-other', folder: 'yoga-other' };
  const s2 = await MCP.proposeStartHandler({ sent_as: 'claude-code', ready: true, list: into });
  const r2 = m.RUNS.newRun({ id: s2.list_id, list: into }, { by: 'box-aaaaaa' });
  await m.RUNS.saveRun(r2);
  const f2 = readdirSync(runsDir).find((f) => f.startsWith(r2.runId));
  writeFileSync(path.join(runsDir, f2), 'broken');

  const g2 = await MCP.getStartHandler({ list_id: s2.list_id });
  ok('damaged halfway run (newBrain:false) does not tell the agent to press Yes, start', g2.ok === true && g2.one.state === 'waiting' && /has not finished/.test(g2.one.next) && !/press Yes, start/.test(g2.one.next), g2.one);
}

// ─────────────────────────────────────────────────────────────────────────
section('§3 B1: Undo keeps skills from a skills-only Setup run when another project uses the harness');
{
  const { w, m } = await world('b1');
  // Pre-connect Codex MCP only (no skills yet), so the start's Setup run only installs skills.
  const preIn = await m.installer.buildSetupInput({ harnesses: ['codex'], role: 'build', domain: null, project: null, parts: ['mcp'] });
  const preOut = await m.installer.applySetup(preIn, m.installer.installerCtx(), { expectBasis: m.installer.planSetup(preIn).basis });
  ok('pre-connected Codex MCP without skills', preOut.ok === true, preOut);

  const codexOnly = {
    ...LIST,
    plans: 'codex',
    builds: ['codex'],
    checks: [],
    limits: { atOnce: 1, plannerMayStart: [] },
    tasks: [{ title: 'Show the classes', by: 'codex' }],
    leftForYou: [],
  };
  const s = await m.send(codexOnly, { sentAs: 'codex' });
  const r = await m.RUN.startRun(s.snapshot, m.deps());
  ok('startRun succeeded', r.ok === true, r);
  await m.RUN.startSettled(r.runId);

  const run = m.RUNS.loadRun(r.runId);
  const rowsBefore = m.SI.readRuns().rows;
  const connectRow = run.setupRuns
    .map((id) => rowsBefore.find((x) => x.runId === id && x.kind === 'apply'))
    .find(Boolean);
  ok('found the connect Setup run', !!connectRow, run.setupRuns);
  const wroteMcp = (connectRow.items || []).filter((it) => it.part === 'mcp' && ['written', 'created'].includes(it.outcome));
  const wroteSkills = (connectRow.items || []).filter((it) => it.part === 'skills' && ['written', 'created'].includes(it.outcome));
  eq('connect Setup run wrote skills only (MCP already configured)', [wroteMcp.length, wroteSkills.length > 0], [0, true]);
  const skillPaths = wroteSkills.map((it) => it.file).filter(Boolean);
  ok('skill files exist after start', skillPaths.length > 0 && skillPaths.every((p) => existsSync(p)), skillPaths);

  const u = await m.UNDO.undoRun(r.runId, m.deps({ usedElsewhere: async (h) => h === 'codex' }));
  ok('Undo succeeded', u.ok === true, u);
  const undosOfConnect = m.SI.readRuns().rows.filter((x) => x.kind === 'undo' && x.undoes === connectRow.runId);
  eq('skills-only Setup run was NOT undone when another project uses Codex', undosOfConnect.length, 0);
  ok('every installed skill file still exists after Undo', skillPaths.every((p) => existsSync(p)), skillPaths);
  ok('instructions in the project folder were still undone', !existsSync(path.join(w.PARENT, 'yoga-booking', 'AGENTS.md')));
}

// ─────────────────────────────────────────────────────────────────────────
section('§4 B2: previewUndo agrees with undoRun after record:made crash + project.json edit + Finish');
{
  const { w, m } = await world('b2');
  const s = await m.send(LIST);
  const c = child(w, { act: 'start', snapshot: s.snapshot, at: 'record:made' });
  eq('start was SIGKILLed at record:made', c.signal, 'SIGKILL');

  const run = m.RUNS.halfwayRuns()[0];
  ok('halfway run exists', !!run);
  const metaPath = path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.json');
  const edited = { ...json(metaPath), readingBudget: 9000 };
  writeFileSync(metaPath, `${JSON.stringify(edited, null, 2)}\n`);

  const fin = await m.RUN.finishRun(run.runId, m.deps());
  ok('Finish succeeded', fin.ok === true, fin);
  await m.RUN.startSettled(run.runId);

  const preview = await m.UNDO.previewUndo(run.runId, m.deps());
  eq('previewUndo says stays / more-in-it (does not promise Trash)', [preview.ok, preview.goes, preview.why], [true, 'stays', 'more-in-it']);

  const u = await m.UNDO.undoRun(run.runId, m.deps(), { expect: preview.promise });
  eq('undoRun matches previewUndo and keeps the edited project.json', [u.ok, u.goes, u.why, json(metaPath).readingBudget], [true, 'stays', 'more-in-it', 9000]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§5 B3: Undo after newBrain:true stops at a foreign folder reports nothing-made');
{
  const { w, m } = await world('b3');
  const s = await m.send(LIST);
  const dir = path.join(w.DOM, 'yoga-studio');
  const r = await m.RUN.startRun(s.snapshot, m.deps({ afterStep: async (at) => { if (at === 'folder') mkdirSync(dir); } }));
  ok('startRun started and stopped at foreign brain folder', r.ok === true, r);
  await m.RUN.startSettled(r.runId);

  const p = await m.UNDO.previewUndo(r.runId, m.deps());
  eq('previewUndo reports nothing-made with folder:true', [p.ok, p.goes, p.why, p.folder], [true, 'stays', 'nothing-made', true]);

  const u = await m.UNDO.undoRun(r.runId, m.deps());
  eq('undoRun reports nothing-made and true words (not "was not here any more")', [u.ok, u.goes, u.why, u.folder, u.words, existsSync(dir)], [true, 'stays', 'nothing-made', true, 'Undone. Only the folder had been made. It stays.', true]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§6 A list sent AFTER a damaged run of that name was never pressed: it is the agent\'s to change, and the page can start it');
{
  const { w, m } = await world('d6');
  const P = await import(mod('src/brain/start-page.js'));
  const s = await m.send(LIST);
  eq('the start was killed at its folder', child(w, { act: 'start', snapshot: s.snapshot, at: 'folder' }).signal, 'SIGKILL');
  const mine = { list_id: s.id, sent_as: 'claude-code' };
  const killed = await MCP.proposeStartHandler({ ...mine, withdraw: true });
  eq('after a restart the pressed list still cannot be withdrawn', [killed.ok, /already pressed/.test(killed.error)], [false, true]);
  const dir = path.join(w.UD, '.start', 'runs');
  writeFileSync(path.join(dir, readdirSync(dir)[0]), 'broken');
  const pressed = await MCP.proposeStartHandler({ ...mine, withdraw: true });
  eq('nor when the note of its run is damaged', [pressed.ok, /already pressed/.test(pressed.error)], [false, true]);
  await new Promise((r) => setTimeout(r, 2100));   // a run's id counts whole seconds
  const later = await MCP.proposeStartHandler({ sent_as: 'codex', ready: false, list: LIST });
  const changed = await MCP.proposeStartHandler({ list_id: later.list_id, sent_as: 'codex', ready: true, list: LIST });
  eq('a list sent later can be changed', [changed.ok, changed.revision], [true, 2]);
  const back = await MCP.proposeStartHandler({ list_id: later.list_id, sent_as: 'codex', withdraw: true });
  eq('and withdrawn', back.ok, true);

  const u = await m.UNDO.undoRun(m.RUNS.loadRuns()[0].runId, m.deps());
  ok('the damaged run was undone', u.ok === true, u);
  const g = await MCP.getStartHandler({ list_id: s.id });
  eq('get_start says of the pressed list that it was undone, not that it goes on', g.one.state, 'undone');
  const fresh = await MCP.proposeStartHandler({ sent_as: 'claude-code', ready: true, list: { ...LIST, folder: 'yoga-second' } });
  const asked = await MCP.getStartHandler({ list_id: fresh.list_id });
  const page = (await P.startPage(fresh.list_id, { parent: w.PARENT, deps: m.deps() })).page;
  eq('a new list for the same name waits for the press, for the agent and on the page', [fresh.ok, asked.one.state, /press Yes, start/.test(asked.one.next), page.state, page.run], [true, 'waiting', true, 'ready', null]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§7 Newer-format finished run file and read-only Shared Brain copy under another name');
{
  const { w, m } = await world('newfmt');
  const P = await import(mod('src/brain/start-page.js'));
  const s = await m.send(LIST);
  const run = m.RUNS.newRun(s.snapshot, { by: 'box-aaaaaa' });
  run.state = 'done';
  await m.RUNS.saveRun(run);

  const runsDir = path.join(w.UD, '.start', 'runs');
  const file = path.join(runsDir, readdirSync(runsDir).find((f) => f.startsWith(run.runId)));
  writeFileSync(file, `${JSON.stringify({ ...json(file), format: 2 }, null, 1)}\n`);
  const bytesBefore = readFileSync(file);

  const loaded = m.RUNS.loadRuns();
  eq('format 2 done run loads as newer done without damaged', [loaded.length, loaded[0].state, loaded[0].newer, 'damaged' in loaded[0]], [1, 'done', true, false]);
  eq('format 2 done run is not halfway', m.RUNS.halfwayRuns(), []);
  eq('format 2 done run does not block Backup', m.RUNS.unfinishedStartPaths(), []);

  const prev = await m.UNDO.previewUndo(run.runId, m.deps());
  eq('previewUndo refuses newer run as run-unreadable', [prev.ok, prev.reason], [false, 'run-unreadable']);
  const und = await m.UNDO.undoRun(run.runId, m.deps());
  eq('undoRun refuses newer run as run-unreadable', [und.ok, und.reason], [false, 'run-unreadable']);
  eq('newer run file bytes stay unchanged after previewUndo and undoRun', readFileSync(file).equals(bytesBefore), true);

  const sp = await P.startPage(s.id, { parent: w.PARENT, deps: m.deps() });
  ok('startPage does not throw for newer run, has canUndo false, damaged false, and no error',
    !!sp && !!sp.page && sp.page.run.canUndo === false && sp.page.run.damaged === false && !!sp.page.run.at && !('error' in sp.page), sp && sp.page);
  const ov = await P.startOverview();
  ok('startOverview does not throw for newer run and halfway is empty', ov.ok === true && ov.halfway.length === 0, ov);

  // Control: format 2 with state 'running' still counts as halfway.
  writeFileSync(file, `${JSON.stringify({ ...json(file), format: 2, state: 'running' }, null, 1)}\n`);
  const ctrl = m.RUNS.loadRuns();
  eq('control: format 2 running stays damaged and running', [ctrl[0].damaged, ctrl[0].state], [true, 'running']);
  eq('control: format 2 running counts as halfway', m.RUNS.halfwayRuns().length, 1);
}
{
  const { w, m } = await world('rocopy');
  const P = await import(mod('src/brain/start-page.js'));
  const s = await m.send(LIST);
  const r = await m.RUN.startRun(s.snapshot, m.deps());
  ok('startRun succeeded for valid started record fixture', r.ok === true, r);
  await m.RUN.startSettled(r.runId);
  const srcMeta = readFileSync(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking', 'project.json'));

  const copyDir = path.join(w.DOM, 'team-copy');
  const copyProj = path.join(copyDir, 'state', 'yoga-booking');
  mkdirSync(copyProj, { recursive: true });
  writeFileSync(path.join(copyDir, 'CLAUDE.md'), '---\nreadonly: true\n---\n# Team Copy\n');
  writeFileSync(path.join(copyProj, 'project.json'), srcMeta);

  const recsRo = await P.startedRecords();
  eq('read-only brain under another name (team-copy) is skipped by startedRecords()', recsRo.some((x) => x.brain === 'team-copy'), false);

  writeFileSync(path.join(copyDir, 'CLAUDE.md'), '# Team Copy\n');
  const recsRw = await P.startedRecords();
  eq('same brain without read-only flag is in startedRecords()', recsRw.some((x) => x.brain === 'team-copy' && x.project === 'yoga-booking' && x.started.state === 'on'), true);
}

done('test-start-repairs-v426');
