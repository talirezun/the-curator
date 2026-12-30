#!/usr/bin/env node
/**
 * test-start-undo.js — OFFLINE (v4.26.0, P5; musts 3b and 11). Undo of a start (src/brain/start-undo.js): real folders, the
 * real Setup installer over a fake home, invented data.
 *
 *   §1 untouched, a new brain: it is in the Trash, the folder stays, Setup's writes are taken back; Restore: not in force
 *   §2 what stays, one reason each, and that not a byte of it is lost
 *   §3 into a brain he had: only the project goes; the brain is byte for byte as before; deleteDomain is out of reach
 *   §4 the start was cut off (SIGKILL) at every place: Undo ends it, also a brain cut in the middle of being filled
 *   §5 Undo cut off at every place and pressed again: the same end, nothing lost
 *   §6 where the project is now: renamed, a copy, gone, a run file that cannot be read
 *   §7 refusals: too old, busy, no look at Backup
 *   §8 what is undone stays undone: it lay in the Trash already; Undo pressed again; Backup was disconnected in between
 *   §9 the agent apps: one that another project uses stays; every app is named; the press is held to what was said before it
 *   §10 Finish, then Undo: what he changed or made in between is his
 */
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { counter } from './test-helpers/setup-install-world.js';
import { LIST, age, child, load, makeDirs, tree } from './test-helpers/start-world.mjs';

const { ok, eq, section, done } = counter();
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const put = (f, t) => { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, t); };
const INTO = { ...LIST, brain: 'My_Work', newBrain: false };
let n = 0;
async function world(tag = 'undo') { const w = makeDirs(`${tag}${n++}`); return { w, m: await load(w) }; }
async function ownBrain({ w, m }) {
  await m.F.createDomain('My_Work', 'My work', 'All I do.', 'generic');
  put(path.join(w.DOM, 'My_Work', 'wiki', 'entities', 'mira.md'), '# Mira\n\nTeaches yoga.\n');
  await m.WS.createProject('My_Work', 'garden', { brief: '# garden\n\nMine.\n' });
  put(path.join(w.DOM, 'My_Work', 'state', 'garden', 'codex', 'box-aaaaaa', 'current.md'), '# Handoff\n\nWater the beans.\n');
  age(w.DOM);
}
async function started(list = LIST, o = {}) {
  const W = await world(); const { m } = W;
  if (!list.newBrain && !o.bare) await ownBrain(W);
  if (o.bare) { await m.F.createDomain('My_Work', 'My work', '', 'generic'); age(W.w.DOM); }
  W.before = tree(W.w.DOM, { times: true });
  const s = await m.send(list);
  const r = await m.RUN.startRun(s.snapshot, m.deps());
  if (!r.ok) throw new Error(r.reason);
  await m.RUN.startSettled(r.runId);
  return { ...W, id: s.id, runId: r.runId, brain: path.join(W.w.DOM, list.brain), state: path.join(W.w.DOM, list.brain, 'state', list.project) };
}
const short = (r) => [r.ok, r.what, r.goes, r.why];
const rec = (dir) => { const p = json(path.join(dir, 'project.json')); return [p.started.state, p.started.version, p.orchestration.on, p.orchestration.version]; };
const trash = (w, kind) => { try { return readdirSync(path.join(w.UD, '.curator-trash', kind)).filter((x) => !x.endsWith('.json')); } catch { return []; } };
const trashDir = (w, kind) => path.join(w.UD, '.curator-trash', kind, trash(w, kind)[0] || 'none');
const settled = async (W) => {
  const { m, runId, id } = W;
  eq('  the run is over, nothing waits', [m.RUNS.loadRun(runId).state, m.RUNS.unfinishedStartPaths(), m.RUNS.halfwayRuns().length, m.REG.hasActiveWrites()], ['undone', [], 0, false]);
  if (id) eq('  and so is the list', (await m.SL.loadList(id)).app.end.state, 'undone');
};

// ─────────────────────────────────────────────────────────────────────────
section('§1 untouched, a new brain');
{
  const W = await started(); const { w, m, runId } = W;
  const all = tree(w.TMP);
  eq('the look before the press', short(await m.UNDO.previewUndo(runId, m.deps())), [true, 'brain', 'trash', null]);
  eq('writes nothing', tree(w.TMP), all);
  const order = [];
  const r = await m.UNDO.undoRun(runId, m.deps({ afterStep: async (s) => { order.push(s); if (s === 'undo:record') eq('off before anything is taken', rec(W.state), ['off', 2, false, 2]); if (s === 'undo:setup') ok('Backup waits', m.REG.isDomainActive('yoga-studio')); } }));
  eq('the answer', [short(r), r.kept, r.words], [[true, 'brain', 'trash', null], [], 'Undone. yoga-studio is in the Trash; the folder stays.']);
  eq('the order', order.filter((x, i) => order.indexOf(x) === i), ['undo:run', 'undo:record', 'undo:setup', 'undo:folder-record', 'undo:look', 'undo:trash', 'undo:list']);
  ok('the brain is gone from here', !existsSync(W.brain));
  eq('the folder stays, without what Setup put there', readdirSync(path.join(w.PARENT, 'yoga-booking')), []);
  eq('it is nobody\'s folder', m.cfg.getProjectRepo('yoga-studio', 'yoga-booking'), null);
  ok('Codex is not connected any more', !/my-curator/.test(existsSync(path.join(w.HOME, '.codex/config.toml')) ? readFileSync(path.join(w.HOME, '.codex/config.toml'), 'utf8') : ''));
  await settled(W);
  eq('pressed again: the same answer, nothing more', [await m.UNDO.undoRun(runId, m.deps()), trash(w, 'domains').length], [r, 1]);
  eq('Finish is over', (await m.RUN.finishRun(runId, m.deps())).reason, 'run-over');
  cpSync(trashDir(w, 'domains'), W.brain, { recursive: true });
  const o = await m.WS.readOrchestration('yoga-studio', 'yoga-booking');
  eq('put back from the Trash: whole, and not in force', [o.on, rec(W.state), readFileSync(path.join(W.state, 'project.md'), 'utf8').includes(LIST.goal)], [false, ['off', 2, false, 2], true]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§2 what stays');
for (const [name, touch, why, deps] of [
  ['a backup had it', () => {}, 'sent', { sentBefore: async () => 'yes' }],
  ['Backup gives no answer', () => {}, 'sent', { sentBefore: async () => 'unknown' }],
  ['Backup throws', () => {}, 'sent', { sentBefore: async () => { throw new Error('x'); } }],
  ['it is ticked for the phone', () => {}, 'sent', { ticked: async () => true }],
  ['an agent saved a handoff', (W) => put(path.join(W.state, 'codex', 'box-aaaaaa', 'current.md'), '# Handoff\n\nTwo classes are shown.\n'), 'more-in-it'],
  ['he added a page', (W) => put(path.join(W.brain, 'wiki', 'entities', 'mira.md'), '# Mira\n'), 'more-in-it'],
  ['he changed the brief', (W) => appendFileSync(path.join(W.state, 'project.md'), '\nAnd a waiting list.\n'), 'more-in-it'],
  ['he changed the rules of the brain', (W) => appendFileSync(path.join(W.brain, 'CLAUDE.md'), '\nMy rule.\n'), 'more-in-it'],
  ['a setting of the project', (W) => { const f = path.join(W.state, 'project.json'); const v = json(f); put(f, JSON.stringify({ ...v, readingBudget: 9000 })); }, 'more-in-it'],
  ['another planner chosen since', (W) => { const f = path.join(W.state, 'project.json'); const v = json(f); v.orchestration.version = 2; v.orchestration.excluded = ['codex/box-aaaaaa']; put(f, JSON.stringify(v)); }, 'more-in-it'],
  ['a link', (W) => { const to = path.join(W.brain, 'raw', 'home.txt'); put(path.join(W.w.HOME, 'his.txt'), 'his'); if (process.platform === 'win32') put(to, 'x'); else symlinkSync(path.join(W.w.HOME, 'his.txt'), to); }, 'more-in-it'],
]) {
  const W = await started(); const { w, m } = W;
  await touch(W);
  const before = tree(W.brain, { skip: (r) => r.endsWith('project.json') });
  eq(`${name}: said before the press`, short(await m.UNDO.previewUndo(W.runId, m.deps(deps))), [true, 'brain', 'stays', why]);
  const r = await m.UNDO.undoRun(W.runId, m.deps(deps));
  eq(`${name}: it stays, and is said`, [short(r), r.words], [[true, 'brain', 'stays', why], 'Stopped. The brain yoga-studio stays; delete it with Delete if you want.']);
  eq('  every other file has its bytes', tree(W.brain, { skip: (x) => x.endsWith('project.json') }), before);
  const pj = json(path.join(W.state, 'project.json'));
  ok('  nothing in force', pj.started.state === 'off' && pj.orchestration.on === false && trash(w, 'domains').length === 0);
  if (name.startsWith('a setting')) eq('  his setting is there', pj.readingBudget, 9000);
}
{
  const W = await started(); const { w, m } = W;
  appendFileSync(path.join(w.PARENT, 'yoga-booking', 'AGENTS.md'), '\nOurs: tests first.\n');
  const r = await m.UNDO.undoRun(W.runId, m.deps());
  ok('a changed AGENTS.md stays and is named', short(r)[2] === 'trash' && r.kept.length >= 1 && r.kept.some((k) => /AGENTS\.md/.test(k.display || '') && k.words) && readFileSync(path.join(w.PARENT, 'yoga-booking', 'AGENTS.md'), 'utf8').includes('Ours: tests first.'));
  ok('and does not keep Codex connected', !/my-curator/.test(existsSync(path.join(w.HOME, '.codex/config.toml')) ? readFileSync(path.join(w.HOME, '.codex/config.toml'), 'utf8') : ''));
}
{
  const W = await started(); const { w, m } = W;
  const f = path.join(W.state, 'codex', 'box-aaaaaa', 'current.md');
  const r = await m.UNDO.undoRun(W.runId, m.deps({ afterStep: async (s) => { if (s === 'undo:look') put(f, '# Handoff\n\nSaved in that very moment.\n'); } }));
  eq('a handoff saved between the look and the Trash: all of it stays', [short(r), existsSync(f), trash(w, 'domains').length], [[true, 'brain', 'stays', 'more-in-it'], true, 0]);
}
{
  const W = await started(); const { m } = W;
  m.cfg.setProjectRepo('yoga-studio', 'yoga-booking', path.join(W.w.HOME, 'elsewhere'));
  await m.UNDO.undoRun(W.runId, m.deps());
  eq('another folder he chose stays the project\'s', m.cfg.getProjectRepo('yoga-studio', 'yoga-booking'), path.join(W.w.HOME, 'elsewhere'));
}

// ─────────────────────────────────────────────────────────────────────────
section('§3 into a brain he had');
{
  const W = await started(INTO); const { w, m } = W;
  const r = await m.UNDO.undoRun(W.runId, m.deps());
  eq('only the project goes', [short(r), r.words], [[true, 'project', 'trash', null], 'Undone. The project yoga-booking is in the Trash; the brain My_Work and the folder stay.']);
  eq('the brain is byte for byte, time for time, what it was', tree(w.DOM, { times: true }), W.before);
  eq('one project in the Trash, no brain', [trash(w, 'projects').length, trash(w, 'domains').length], [1, 0]);
  eq('what is there is off', rec(trashDir(w, 'projects')), ['off', 2, false, 2]);
  await settled(W);
}
{
  const W = await started(INTO, { bare: true }); const { w, m } = W;
  await m.UNDO.undoRun(W.runId, m.deps());
  eq('a brain without projects: the empty state/ the run made goes too', tree(w.DOM, { times: true }), W.before);
}
for (const [name, touch, why, deps] of [
  ['a backup had it', () => {}, 'sent', { sentBefore: async (p) => (p === 'My_Work/state/yoga-booking' ? 'yes' : 'no') }],
  ['ticked, and a phone copy was made since', () => {}, 'sent', { ticked: async () => true, phoneCopyAt: async () => new Date(Date.now() + 1000).toISOString() }],
  ['ticked, and the time of the copy is not known', () => {}, 'sent', { ticked: async () => true, phoneCopyAt: async () => 'unknown' }],
  ['an agent saved', (W) => put(path.join(W.state, 'codex', 'box-aaaaaa', 'current.md'), '# Handoff\n'), 'more-in-it'],
]) {
  const W = await started(INTO); const { w, m } = W; await touch(W);
  const r = await m.UNDO.undoRun(W.runId, m.deps(deps));
  eq(`${name}: it stays`, [short(r), r.words, rec(W.state), trash(w, 'projects').length], [[true, 'project', 'stays', why], 'Stopped. The project yoga-booking stays in My_Work; delete it with Delete if you want.', ['off', 2, false, 2], 0]);
  eq('  the rest of the brain is what it was', tree(w.DOM, { times: true, skip: (x) => x.startsWith('My_Work/state/yoga-booking') }), W.before);
}
{
  const W = await started(INTO); const { m } = W;
  eq('ticked, and no copy since: it may go', short(await m.UNDO.previewUndo(W.runId, m.deps({ ticked: async () => true, phoneCopyAt: async () => '2026-01-01T00:00:00.000Z' }))), [true, 'project', 'trash', null]);
  // A run file changed by hand to say the brain is new: the second lock.
  const f = path.join(W.w.UD, '.start', 'runs', readdirSync(path.join(W.w.UD, '.start', 'runs'))[0]);
  const v = json(f); v.snapshot.list.newBrain = true; v.steps.find((s) => s.name === 'brain').facts.made = true; v.runId = v.runId.replace(/.$/, (c) => (c === '0' ? '1' : '0'));
  unlinkSync(f); put(path.join(path.dirname(f), `${v.runId}--n--My_Work.json`), JSON.stringify(v));
  const pj = path.join(W.state, 'project.json'); put(pj, readFileSync(pj, 'utf8').replaceAll(W.runId, v.runId));
  const r = await m.UNDO.undoRun(v.runId, m.deps());
  eq('a run file that lies about his brain: it still stays', [short(r), existsSync(path.join(W.brain, 'wiki', 'entities', 'mira.md'))], [[true, 'brain', 'stays', 'more-in-it'], true]);
}

for (const [mine, stays] of [['CLAUDE.md', ['CLAUDE.md']], ['AGENTS.md', ['.curator-project', 'AGENTS.md']]]) {
  const { w, m, runId } = await started(); const f = path.join(w.PARENT, 'yoga-booking', mine);
  writeFileSync(f, readFileSync(f, 'utf8') + '\nShort sentences, please.\n');
  const r = await m.UNDO.undoRun(runId, m.deps());
  eq(`he wrote in ${mine}: it stays and is named, the other file goes`, [r.ok, readdirSync(path.join(w.PARENT, 'yoga-booking')), r.kept.some((k) => String(k.display).endsWith(mine))], [true, stays, true]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§4 the start was cut off');
const PLACES = ['run', 'folder:made', 'folder', 'brain:made', 'brain:filled', 'brain', 'project:made', 'project', 'folder-record', 'connect:made', 'connect', 'instructions:made', 'instructions', 'record:made', 'record', 'end:made'];
for (const list of [LIST, INTO]) {
  for (const at of PLACES) {
    if (!list.newBrain && /^brain:/.test(at)) continue;
    const W = await world('cut'); const { w, m } = W;
    if (!list.newBrain) await ownBrain(W);
    const before = tree(w.DOM, { times: true });
    const s = await m.send(list);
    const c = child(w, { act: 'start', snapshot: s.snapshot, at });
    if (c.signal !== 'SIGKILL') { ok(`cut at ${at}`, false); continue; }
    const run = m.RUNS.halfwayRuns()[0];
    const r = await m.UNDO.undoRun(run.runId, m.deps());
    eq(`cut at ${at} (${list.newBrain ? 'new brain' : 'his brain'}): undone, the brain folder as before`, [r.ok, r.goes === 'trash' || r.why === 'nothing-made', tree(w.DOM, { times: true })], [true, true, before]);
    const early = { run: 'Undone. Nothing had been made yet.', 'folder:made': 'Undone. Only the folder had been made. It stays.', folder: 'Undone. Only the folder had been made. It stays.' }[at];
    if (early) eq('  and it says how little there was', r.words, early);
    eq('  nothing left in other apps, nothing half made', [r.kept, m.RUNS.halfwayRuns().length, m.RUNS.unfinishedStartPaths(), existsSync(path.join(w.HOME, '.codex/config.toml')) && /my-curator/.test(readFileSync(path.join(w.HOME, '.codex/config.toml'), 'utf8'))], [[], 0, [], false]);
  }
}
{
  // The gap: cut while the brain is being filled. What the run had made by then goes; one word of his in it, and it stays.
  const forms = {
    'only folders': [], 'the index': ['wiki/index.md'], 'index and log': ['wiki/index.md', 'wiki/log.md'], 'and CLAUDE.md, and half a file': ['wiki/index.md', 'wiki/log.md', 'CLAUDE.md', 'tmp'],
  };
  {
    // A folder of the brain's name that somebody else made in that second: the run stopped at it, and Undo leaves it.
    const W = await world('foreign'); const { w, m } = W; const s = await m.send(); const dir = path.join(w.DOM, 'yoga-studio');
    const r = await m.RUN.startRun(s.snapshot, m.deps({ afterStep: async (at) => { if (at === 'folder') mkdirSync(dir); } })); await m.RUN.startSettled(r.runId);
    const u = await m.UNDO.undoRun(r.runId, m.deps());
    eq('an empty folder somebody else made stays', [m.RUNS.loadRun(r.runId).steps.at(-1).facts.foreign, u.ok, u.goes, existsSync(dir)], [true, true, 'stays', true]);
  }
  for (const [name, files] of Object.entries(forms)) for (const his of [false, true]) {
    const W = await world('fill'); const { w, m } = W;
    const s = await m.send();
    child(w, { act: 'start', snapshot: s.snapshot, at: 'brain:filled' });
    const run = m.RUNS.halfwayRuns()[0]; const dir = path.join(w.DOM, 'yoga-studio');
    for (const [rel, v] of Object.entries(tree(dir))) if (v !== 'dir' && !files.includes(rel)) unlinkSync(path.join(dir, rel));
    if (files.includes('tmp')) put(path.join(dir, `.tmp-${run.pid}-1-abc`), '{"sl');
    if (his) { if (files.length) appendFileSync(path.join(dir, files[0]), 'mine'); else put(path.join(dir, 'raw', 'mine.pdf'), 'x'); }
    const r = await m.UNDO.undoRun(run.runId, m.deps());
    eq(`half filled (${name})${his ? ', with something of his' : ''}`, [short(r), existsSync(dir)], his ? [[true, 'brain', 'stays', 'more-in-it'], true] : [[true, 'brain', 'trash', null], false]);
  }
}

// ─────────────────────────────────────────────────────────────────────────
{
  // Cut after Setup's write; then he connects something himself. Undo takes back the run's own, never his press.
  const W = await world('his'); const { w, m } = W; const s = await m.send();
  child(w, { act: 'start', snapshot: s.snapshot, at: 'connect:made' });
  const run = m.RUNS.halfwayRuns()[0]; const { installer } = m;
  const input = await installer.buildSetupInput({ harnesses: ['opencode'], role: 'build', domain: null, project: null, parts: ['mcp', 'skills'] });
  const his = await installer.applySetup(input, installer.installerCtx(), { expectBasis: installer.planSetup(input).basis });
  await m.UNDO.undoRun(run.runId, m.deps());
  eq('his own Setup press after the stop is not undone', [his.ok, m.SI.readRuns().rows.filter((x) => x.kind === 'undo' && x.undoes === his.runId).length], [true, 0]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§5 Undo cut off, and pressed again');
for (const list of [LIST, INTO]) {
  for (const at of ['undo:run', 'undo:record', 'undo:setup', 'undo:folder-record', 'undo:look', 'undo:trash', 'undo:list']) {
    const W = await started(list); const { w, m } = W;
    const c = child(w, { act: 'undo', runId: W.runId, at });
    eq(`cut at ${at}: it waits as halfway`, [c.signal, m.RUNS.halfwayRuns().map((r) => r.state)], ['SIGKILL', ['undoing']]);
    if (at !== 'undo:run' && existsSync(path.join(W.state, 'project.json'))) eq('  already not in force', rec(W.state), ['off', 2, false, 2]);
    const r = await m.UNDO.undoRun(W.runId, m.deps());
    eq('  pressed again: the same end', [short(r), r.kept, tree(w.DOM, { times: true }), trash(w, list.newBrain ? 'domains' : 'projects').length], [[true, list.newBrain ? 'brain' : 'project', 'trash', null], [], W.before, 1]);
    await settled(W);
  }
}
{
  const W = await started(); const { w, m } = W;
  const inst = { ...m.installer, executeUndo: async () => ({ ok: false, reason: 'busy' }) };
  const { setTimeout: slow } = globalThis; globalThis.setTimeout = (f, _ms, ...a) => slow(f, 0, ...a);
  const r = await m.UNDO.undoRun(W.runId, m.deps({ installer: inst }));
  eq('Setup is busy for good: it stops, is said, and stays halfway', [r.ok, r.reason, m.RUNS.halfwayRuns().length, existsSync(W.brain)], [false, 'busy', 1, true]);
  eq('what waits', m.RUNS.unfinishedStartPaths(), ['yoga-studio']);
  const r2 = await m.UNDO.undoRun(W.runId, m.deps());
  globalThis.setTimeout = slow;
  eq('and the next press ends it', [short(r2), trash(w, 'domains').length], [[true, 'brain', 'trash', null], 1]);
  const W2 = await started();
  await W2.m.UNDO.undoRun(W2.runId, W2.m.deps({ sentBefore: async () => 'yes', installer: { ...W2.m.installer, planUndo: () => { throw new Error('x'); } } }));
  eq('an Undo that leaves the brain there holds nothing back while it is stuck', [W2.m.RUNS.halfwayRuns().length, W2.m.RUNS.unfinishedStartPaths()], [1, []]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§6 where it is now');
{
  const W = await started(INTO); const { w, m } = W;
  await m.WS.renameProject('My_Work', 'yoga-booking', 'studio-site');
  renameSync(path.join(w.DOM, 'My_Work'), path.join(w.DOM, 'Work'));
  const r = await m.UNDO.undoRun(W.runId, m.deps());
  eq('renamed twice: found, off, and it stays', [short(r), r.words, rec(path.join(w.DOM, 'Work', 'state', 'studio-site'))], [[true, 'project', 'stays', 'more-in-it'], 'Stopped. The project studio-site stays in Work; delete it with Delete if you want.', ['off', 2, false, 2]]);
}
{
  const W = await started(INTO); const { w, m } = W;
  cpSync(W.state, path.join(w.DOM, 'My_Work', 'state', 'zz-copy'), { recursive: true });
  const r = await m.UNDO.undoRun(W.runId, m.deps());
  eq('there twice: both off, both stay', [short(r), rec(W.state), rec(path.join(w.DOM, 'My_Work', 'state', 'zz-copy'))], [[true, 'project', 'stays', 'more-in-it'], ['off', 2, false, 2], ['off', 2, false, 2]]);
}
{
  const W = await started(INTO); const { m } = W;
  await m.WS.deleteProject('My_Work', 'yoga-booking', { confirm: 'yoga-booking' });
  await m.WS.createProject('My_Work', 'yoga-booking', { brief: '# yoga-booking\n\nMine, a new one.\n' });
  const before = tree(W.state);
  const r = await m.UNDO.undoRun(W.runId, m.deps());
  eq('he deleted it and made his own of that name: his stays untouched', [r.ok, r.goes, tree(W.state)], [true, 'stays', before]);
}
{
  const W = await started(INTO); const { m } = W;
  await m.WS.deleteProject('My_Work', 'yoga-booking', { confirm: 'yoga-booking' });
  const r = await m.UNDO.undoRun(W.runId, m.deps());
  eq('gone', [short(r), r.words], [[true, 'project', 'stays', 'gone'], 'Undone. The project yoga-booking was not here any more.']);
}
{
  const W = await started(); const { w, m } = W;
  rmSync(W.brain, { recursive: true }); await m.F.createDomain('yoga-studio', 'yoga-studio', '', 'generic');
  const before = tree(W.brain, { times: true });
  const r = await m.UNDO.undoRun(W.runId, m.deps());
  eq('another brain of the same name is not this one', [short(r), tree(W.brain, { times: true }), trash(w, 'domains').length], [[true, 'brain', 'stays', 'gone'], before, 0]);
}
{
  const W = await started(); const { w, m } = W;
  cpSync(W.brain, `${W.brain}-x`, { recursive: true, preserveTimestamps: true }); rmSync(W.brain, { recursive: true }); renameSync(`${W.brain}-x`, W.brain);
  const r = await m.UNDO.undoRun(W.runId, m.deps());
  eq('his own copy of the brain put in its place: off, and it stays', [short(r), rec(W.state), trash(w, 'domains').length], [[true, 'brain', 'stays', 'more-in-it'], ['off', 2, false, 2], 0]);
}
for (const list of [LIST, INTO]) {
  const W = await started(list); const { w, m } = W;
  const f = path.join(w.UD, '.start', 'runs', readdirSync(path.join(w.UD, '.start', 'runs'))[0]);
  writeFileSync(f, readFileSync(f, 'utf8').slice(0, 300));
  eq('a run file cut in half holds back what it names', m.RUNS.unfinishedStartPaths(), [list.newBrain ? 'yoga-studio' : 'My_Work/state/yoga-booking']);
  const r = await m.UNDO.undoRun(W.runId, m.deps());
  eq('  Undo ends it: off, everything stays', [short(r), rec(W.state)], [[true, list.newBrain ? 'brain' : 'project', 'stays', 'more-in-it'], ['off', 2, false, 2]]);
  eq('  and nothing waits any more; the old text is kept', [m.RUNS.unfinishedStartPaths(), m.RUNS.halfwayRuns().length, json(f).was.length], [[], 0, 300]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§7 refusals');
{
  const W = await started(); const { w, m } = W;
  const all = () => tree(w.TMP, { skip: (r) => r.includes('run.lock') });
  const before = all(); const later = (d) => ({ now: () => Date.now() + d * 86_400_000 });
  const no = async (what, deps, reason) => eq(what, [(await m.UNDO.undoRun(W.runId, deps)).reason, all()], [reason, before]);
  await no('after 31 days', m.deps(later(31)), 'undo-expired');
  await no('without a look at Backup', { ...m.deps(), sentBefore: undefined }, 'busy');
  const end = m.REG.registerWrite('yoga-studio', 'ingest'); await no('while something is written', m.deps(), 'busy'); end();
  eq('an unknown run', (await m.UNDO.undoRun('20260101T000000Z-aaaaaa', m.deps())).reason, 'run-unknown');
  renameSync(w.DOM, `${w.DOM}-away`); const away = await m.UNDO.undoRun(W.runId, m.deps()); renameSync(`${w.DOM}-away`, w.DOM);
  eq('the knowledge folder is not there: never "gone"', [away.reason, all()], ['busy', before]);
  if (process.platform !== 'win32') {
    chmodSync(path.join(W.state, 'project.json'), 0); const r = await m.UNDO.undoRun(W.runId, m.deps());
    chmodSync(path.join(W.state, 'project.json'), 0o644);
    eq('its record cannot be read: refused, the start stands whole', [r.reason, all()], ['project-changed', before]);
  }
  eq('two presses at once: one works', (await Promise.all([m.UNDO.undoRun(W.runId, m.deps()), m.UNDO.undoRun(W.runId, m.deps())])).map((r) => r.ok).sort(), [false, true]);
}
// ─────────────────────────────────────────────────────────────────────────
section('§8 what is undone stays undone');
const TI = await import('../src/brain/trash-items.js');
const back = async (w, kind) => { const r = await TI.restoreFromTrash(kind, trash(w, kind)[0]); if (!r.ok) throw new Error(r.message); };
for (const list of [LIST, INTO]) {
  const kind = list.newBrain ? 'domains' : 'projects'; const name = list.newBrain ? 'a new brain' : 'his brain';
  const gone = async () => { const W = await started(list); const { m } = W; if (list.newBrain) await m.F.deleteDomain('yoga-studio', { confirm: 'yoga-studio' }); else await m.WS.deleteProject('My_Work', 'yoga-booking', { confirm: 'yoga-booking' }); return W; };
  {
    const W = await gone(); const { w, m } = W;
    eq(`${name}: in the Trash already, Undo finds nothing here`, (await m.UNDO.undoRun(W.runId, m.deps())).why, 'gone');
    await back(w, kind);
    eq('★ put back: not in force', [rec(W.state), (await m.WS.readOrchestration(list.brain, 'yoga-booking')).on], [['off', 2, false, 2], false]);
    const r = await m.UNDO.undoRun(W.runId, m.deps());
    eq('and Undo, pressed again, does the rest', [short(r), existsSync(W.state)], [[true, list.newBrain ? 'brain' : 'project', 'trash', null], false]);
    await settled(W);
  }
  {
    const W = await gone(); const { w, m } = W;
    await m.UNDO.undoRun(W.runId, m.deps());
    m.RUNS.onUndoneBack(null); await back(w, kind);
    eq('control: nobody looked at what came back', rec(W.state), ['on', 1, true, 1]);
    const PG = await import('../src/brain/start-page.js');
    const p = (await PG.startPage(W.id, { parent: w.PARENT, deps: m.deps() })).page;
    eq('the page offers Undo again, not Finish, and Home has its row', [p.run.state, p.run.canUndo, p.run.canFinish, (await PG.startOverview()).halfway.length], ['halfway', true, false, 1]);
    eq('★ Undo can be pressed again', [(await m.UNDO.previewUndo(W.runId, m.deps())).ok, short(await m.UNDO.undoRun(W.runId, m.deps({ sentBefore: async () => 'yes' }))), rec(W.state)], [true, [true, list.newBrain ? 'brain' : 'project', 'stays', 'sent'], ['off', 2, false, 2]]);
    eq('and then it is over', (await m.UNDO.previewUndo(W.runId, m.deps())).reason, 'run-over');
  }
}
{
  const W = await started(INTO); const { m } = W;
  await m.RUNS.noteBackupLeft();
  eq('★ Backup was disconnected since the start: it may have been sent, so it stays, off', [short(await m.UNDO.undoRun(W.runId, m.deps())), rec(W.state)], [[true, 'project', 'stays', 'sent'], ['off', 2, false, 2]]);
  const V = await started(INTO); await V.m.RUNS.noteBackupLeft(Date.now() - 60_000);
  eq('disconnected before the start: nothing was sent', short(await V.m.UNDO.previewUndo(V.runId, V.m.deps())), [true, 'project', 'trash', null]);
  put(path.join(V.w.UD, '.start', 'backup-left.json'), '{');
  eq('the note cannot be read: it stays', (await V.m.UNDO.previewUndo(V.runId, V.m.deps())).why, 'sent');
}
{
  const W = await started(INTO); const { w, m } = W; const at = path.join(w.PARENT, 'yoga-booking');
  await m.WS.deleteProject('My_Work', 'yoga-booking', { confirm: 'yoga-booking' });
  await m.WS.createProject('My_Work', 'yoga-booking', { brief: '# yoga-booking\n\nMine, a new one.\n' }); m.cfg.setProjectRepo('My_Work', 'yoga-booking', at);
  await m.UNDO.undoRun(W.runId, m.deps());
  eq('★ a later project of the same name keeps its folder', m.cfg.getProjectRepo('My_Work', 'yoga-booking'), at);
}

// ─────────────────────────────────────────────────────────────────────────
section('§9 the agent apps');
const conf = (w) => { const f = path.join(w.HOME, '.codex/config.toml'); return existsSync(f) && /my-curator/.test(readFileSync(f, 'utf8')); };
{
  const W = await started(INTO); const { w, m } = W;
  const PG = await import('../src/brain/start-page.js');
  const asRoute = m.deps({ usedElsewhere: PG.usedElsewhere });
  const connected = m.RUNS.loadRun(W.runId).snapshot.connect;
  const p = await m.UNDO.previewUndo(W.runId, asRoute);
  ok('nobody else uses them: said before the press, by name', /^.*Codex.* disconnected\.$/.test(p.apps.join(' ')) && p.apps.length === 1 && connected.includes('codex'), p.apps);
  await m.WS.saveWorkingState('My_Work', { project: 'yoga-booking', scope: 'codex', harness: 'Codex', headline: 'Here', nowState: 'x' });
  eq('its own project is no other one', await PG.usedElsewhere('codex', '2026-01-01T00:00:00Z', [{ brain: 'My_Work', project: 'yoga-booking' }]), false);
  await m.WS.saveWorkingState('My_Work', { project: 'garden', scope: 'codex', harness: 'Codex', headline: 'Beans', nowState: 'x' });
  eq('a save in another project is a use, before the start it is none', [await PG.usedElsewhere('codex', '2026-01-01T00:00:00Z', []), await PG.usedElsewhere('codex', new Date(Date.now() + 60_000).toISOString(), []), await PG.usedElsewhere('opencode', '2026-01-01T00:00:00Z', [])], [true, false, false]);
  const r = await m.UNDO.undoRun(W.runId, asRoute);
  ok('★ Codex works in another project: it stays connected, and is named', conf(w) && r.kept.some((k) => k.harness === 'codex' && k.reason === 'used-since') && r.apps.includes('Codex stays connected: another project uses it.') && r.disconnected.length === 0, r);
  ok('  so are the others of the same press', r.kept.some((k) => k.harness === 'antigravity' && k.reason === 'same-press' && /^Antigravity stays connected too/.test(k.words)), r.kept);
  ok('  the instructions are taken back all the same, both files', ['AGENTS.md', 'CLAUDE.md'].every((f) => !existsSync(path.join(w.PARENT, 'yoga-booking', f))));
  await settled(W);
}
{
  const W = await started(); const { w, m } = W;
  const r = await m.UNDO.undoRun(W.runId, m.deps());
  ok('★ every app it does disconnect is named', !conf(w) && r.disconnected.includes('codex') && /Codex.* not connected any more\.$/.test(r.apps.join(' ')), r);
  const V = await started();
  child(V.w, { act: 'undo', runId: V.runId, at: 'undo:trash' });
  ok('  also after a cut', (await V.m.UNDO.undoRun(V.runId, V.m.deps())).disconnected.includes('codex'));
  const X = await started();
  ok('no answer: it stays', (await X.m.UNDO.undoRun(X.runId, X.m.deps({ usedElsewhere: async () => { throw new Error('x'); } }))).kept.some((k) => k.harness === 'codex') && conf(X.w));
}
{
  const W = await started(); const { w, m } = W; const all = () => tree(w.TMP, { skip: (r) => r.includes('run.lock') });
  const said = await m.UNDO.previewUndo(W.runId, m.deps({ sentBefore: async () => 'unknown' }));
  const before = all();
  const no = await m.UNDO.undoRun(W.runId, m.deps(), { expect: said.promise });
  eq('★ said “stays”, and now it would go: refused, nothing is done', [said.goes, no.ok, no.reason, all()], ['stays', false, 'undo-changed', before]);
  const now = await m.UNDO.previewUndo(W.runId, m.deps());
  eq('  the other way round too, and when another app would go', [(await m.UNDO.undoRun(W.runId, m.deps({ sentBefore: async () => 'yes' }), { expect: now.promise })).reason, (await m.UNDO.undoRun(W.runId, m.deps({ usedElsewhere: async () => true }), { expect: now.promise })).reason, all()], ['undo-changed', 'undo-changed', before]);
  eq('  as it was said: done', short(await m.UNDO.undoRun(W.runId, m.deps(), { expect: now.promise })), [true, 'brain', 'trash', null]);
}

// ─────────────────────────────────────────────────────────────────────────
section('§10 Finish, then Undo');
{
  const W = await world('fin'); const { w, m } = W; const s = await m.send();
  child(w, { act: 'start', snapshot: s.snapshot, at: 'brain:filled' }); const { runId } = m.RUNS.halfwayRuns()[0];
  const rules = path.join(w.DOM, 'yoga-studio', 'CLAUDE.md'); appendFileSync(rules, '\nMy rule.\n');
  await m.RUN.finishRun(runId, m.deps()); await m.RUN.startSettled(runId);
  const r = await m.UNDO.undoRun(runId, m.deps());
  eq('★ rules he wrote before Finish: the brain stays, and is said', [short(r), readFileSync(rules, 'utf8').includes('My rule.')], [[true, 'brain', 'stays', 'more-in-it'], true]);
}
{
  const W = await world('taken'); const { w, m } = W; await ownBrain(W); const s = await m.send(INTO); const dir = path.join(w.DOM, 'My_Work', 'state', 'yoga-booking');
  const r = await m.RUN.startRun(s.snapshot, m.deps({ afterStep: async (at) => { if (at === 'brain') mkdirSync(dir); } })); await m.RUN.startSettled(r.runId);
  const fin = async () => { const f = await m.RUN.finishRun(r.runId, m.deps()); await m.RUN.startSettled(r.runId); return [f.ok, f.reason || null, (m.RUNS.loadRun(r.runId).stopped || {}).reason || null]; };
  eq('★ an empty folder of that name somebody else made: Finish does not take it', [(await fin())[2], existsSync(dir), readdirSync(dir)], ['project-name-taken', true, []]);
  const u = await m.UNDO.previewUndo(r.runId, m.deps()); eq('  nor would Undo', [u.ok, u.why], [true, 'nothing-made']);
  rmSync(dir, { recursive: true });
  await m.WS.createProject('My_Work', 'other', { brief: '# other\n' }); await m.F.createDomain('Second', 'Second', '', 'generic'); await m.WS.createProject('Second', 'yoga-booking', { brief: '# yoga-booking\n\nMine.\n' });
  eq('★ he made a project of that name in another brain: no second one', [(await fin()).slice(0, 2), existsSync(dir)], [[false, 'project-exists'], false]);
  await m.UNDO.undoRun(r.runId, m.deps());
  eq('  Undo leaves his', existsSync(path.join(w.DOM, 'Second', 'state', 'yoga-booking', 'project.md')), true);
}
done('test-start-undo');
