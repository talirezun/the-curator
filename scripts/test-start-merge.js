#!/usr/bin/env node
/**
 * OFFLINE — v4.26.0 (P3): the record of a start (`started` in project.json, src/brain/start-record.js) and its merge.
 *
 *   §1 what a stored value says: only a whole record with its own hash is in force.
 *   §2 the rule, over every pair of a set of records and in both orders: a missing key deletes nothing, the higher
 *      version wins, two different ones of one version are a conflict, Undo on both sides is over.
 *   §3 project.json: without the key not one byte differs from the steps before; git's text that is no JSON; one side
 *      broken; `orchestration` goes with the record that was taken.
 *   §4 real git, two and three computers, the app's own Backup.
 *   §5 nothing reachable from mcp/ or the CLI writes a record; nothing on stdout.
 *
 * MUTATIONS proven red (28 December 2026): the step taken out of mergeRecordFile · theirs on a tie instead of a conflict · a missing key
 * deletes · the lower version wins · a broken side wins · the hash not compared · orchestration left as theirs · the order of
 * the entries by side · two Undos as a conflict · a damaged Undo called broken. 29 December: what was set since a stop not
 * asked · asked only by the press that finished it · without git's text at the stop · orchestration as theirs in a conflict ·
 * the conflict made one way only.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { counter } from './test-helpers/orchestration-world.mjs';
import { makeTeamWorld, ROOT, mod } from './test-helpers/team-world.mjs';
import { makeList, onRecord, offRecord, orch } from './test-helpers/start-record.mjs';

const { ok, section, done } = counter();
const R = await import(mod('src/brain/start-record.js'));
const { normaliseStarted, namedAgents, mergeStarted, mergeStartedFile } = R;
const { mergeRecordFile, mergeProjectKeys, mergeProjectSince } = await import(mod('src/brain/sync-records.js'));
const { mergeProjectFile } = await import(mod('src/brain/team-merge.js'));
const { canonical, listHash } = await import(mod('src/brain/start-list.js'));
const eq = (a, b) => canonical(a ?? null) === canonical(b ?? null);
const A = 'anabook-a1a1a1'; const B = 'mini-b2b2b2'; const C = 'third-c3c3c3';
const other = makeList({ goal: 'A page where people rent a mat.', plans: 'codex', builds: ['opencode'], checks: [], limits: { atOnce: 1, plannerMayStart: [] }, tasks: [{ title: 'Show the mats', by: 'opencode' }] });
const onA = onRecord(A); const onB = onRecord(B, { run: 'ffffffffffff', at: '2026-12-28T20:05:00.000Z' }, other);
const st = (r) => normaliseStarted(r).state;

section('§1 what a stored value says');
{
  const n = normaliseStarted(onA);
  ok(n.state === 'on' && n.version === 1 && n.by === A && n.run === 'a1b2c3d4e5f6' && n.hash === listHash(makeList()) && n.list.goal === makeList().goal, 'a whole record is in force', n);
  ok(st(undefined) === 'none' && normaliseStarted(undefined).version === 0, 'no key: none');
  const bad = [
    ['null', null], ['a word', 'on'], ['a list', []], ['no v', { ...onA, v: undefined }], ['version 0', { ...onA, version: 0 }], ['version as text', { ...onA, version: '1' }],
    ['an unknown state', { ...onA, state: 'approved' }], ['another hash', { ...onA, hash: 'a'.repeat(64) }], ['one word of the list changed', { ...onA, list: makeList({ goal: 'Another goal.' }) }],
    ['a list this version refuses', onRecord(A, {}, { ...makeList(), extra: 1 })], ['no list', { ...onA, list: undefined }],
    ['no computer', { ...onA, by: undefined }], ['a path as computer', { ...onA, by: '../x' }], ['two halves as computer', { ...onA, by: 'a/b' }], ["a phone's place", { ...onA, by: 'cloud-abc123-web' }],
  ];
  for (const [what, r] of bad) ok(st(r) === 'broken' && namedAgents(r).length === 0, `${what}: broken, names nobody`, normaliseStarted(r));
  ok(st({ v: 2, version: 4, state: 'on' }) === 'newer' && normaliseStarted({ v: 2, version: 4 }).version === 4, 'a later format: newer');
  ok(st(offRecord(onA)) === 'off' && normaliseStarted(offRecord(onA)).list === null, 'after Undo: off, without a list');
  ok(st({ v: 1, version: 2, state: 'off' }) === 'off', 'an Undo with damaged fields is still an Undo');
  const long = normaliseStarted({ v: 1, version: 1, state: 'conflict', of: [onA, onB, onA, onB, onA, { state: 'x' }, 7] });
  ok(long.state === 'conflict' && long.of.length === 4 && !('list' in long.of[0]), 'a conflict: at most 4 entries, by field', long);
  ok(eq(namedAgents(onA), [
    { agent: `claude-code/${A}`, scope: 'claude-code', machine: A, harness: 'claude-code', role: 'plans' },
    { agent: `codex/${A}`, scope: 'codex', machine: A, harness: 'codex', role: 'builds' },
    { agent: `antigravity/${A}`, scope: 'antigravity', machine: A, harness: 'antigravity', role: 'checks' }]), 'who plans, builds and checks, on the computer that started', namedAgents(onA));
  const alone = makeList({ builds: ['claude-code'], checks: [], limits: { atOnce: 1, plannerMayStart: [] }, tasks: [{ title: 'Show the classes', by: 'claude-code' }] });
  ok(namedAgents(onRecord(A, {}, alone)).map((x) => x.role).join() === 'plans', 'one agent that plans and builds: one row');
}

section('§2 the rule');
const both = (o, t) => { const x = mergeStarted(undefined, o, t); const y = mergeStarted(undefined, t, o); return JSON.stringify(x) === JSON.stringify(y) ? x : { differs: [x, y] }; };
{
  ok(both(undefined, undefined) === undefined, 'neither side: nothing');
  ok(eq(both(onA, undefined), onA), 'one side: that one; a missing key never deletes a record');
  ok(eq(mergeStarted(onA, undefined, onA), onA) && eq(mergeStarted(onA, onA, undefined), onA), '…also when both had it before');
  ok(eq(both(onA, onA), onA), 'equal: it');
  const turned = Object.fromEntries(Object.entries(onA).reverse());
  ok(eq(both(onA, turned), onA), 'equal with its keys in another order: the same bytes for both');
  const undone = offRecord(onA);
  ok(eq(both(onA, undone), undone), '★ accept here, Undo there: the Undo');
  ok(eq(both(onB, undone), undone), '★ another list here, Undo there: the higher version');
  const c = both(onA, onB);
  ok(c.state === 'conflict' && c.version === 1 && c.of.length === 2 && c.of.every((e) => eq(Object.keys(e).sort(), ['at', 'by', 'hash', 'state'])) && !JSON.stringify(c).includes('yoga'), '★ accept on both: a conflict, both named, no list', c);
  ok(st(c) === 'conflict' && namedAgents(c).length === 0, '…in force for nobody');
  ok(eq(both(c, onA), c) && eq(both(c, onB), c) && eq(both(c, c), c), 'met again by one of the two: the same conflict');
  const undoneB = offRecord(onB, { at: '2026-12-28T21:30:00.000Z' });
  ok(eq(both(c, undone), undone), 'a higher version later wins over a conflict');
  ok(eq(both(undone, undoneB), undoneB), 'Undo on both computers: over, the later one; no new conflict');
  ok(both(onRecord(C, { version: 2 }), undone).state === 'conflict', 'a start and an Undo of one version: a conflict');
  const bad = { ...onA, version: 9, hash: 'a'.repeat(64) };
  ok(eq(both(bad, onB), onB), 'a broken side loses to a good one, whatever its version');
  ok(eq(both({ v: 1, version: 2, state: 'off' }, onA), { v: 1, version: 2, state: 'off' }), 'a damaged Undo still ends the start');
  const newer = { v: 2, version: 1, state: 'on', more: { x: 1 } };
  ok(eq(both(newer, undone), newer) && eq(both(newer, c), newer) && eq(both(newer, { ...newer, version: 2 }), { ...newer, version: 2 }), 'a later format is kept whole');
  // Every pair and every three of a set: never dependent on the side, stable, and never in force out of nothing.
  const set = [undefined, onA, onB, onRecord(C), undone, undoneB, c, bad, null, 'x', newer, onRecord(C, { version: 2 }), onRecord(B, { version: 3 })];
  let n = 0; const wrong = [];
  for (const x of set) for (const y of set) {
    const m = both(x, y); n++;
    if (m && m.differs) { wrong.push(['order', x, y]); continue; }
    if (!eq(both(m, x), m) || !eq(both(m, y), m)) wrong.push(['not stable', x, y, m]);
    if (st(m) === 'on' && ![x, y].some((s) => eq(s, m))) wrong.push(['made up', x, y, m]);
    if ([x, y].some((s) => s !== undefined) && m === undefined) wrong.push(['deleted', x, y]);
    for (const z of set) { n++; const l = both(m, z); const r = both(x, both(y, z)); if ((st(l) === 'on') !== (st(r) === 'on')) wrong.push(['three', x, y, z]); }
  }
  ok(wrong.length === 0, `${n} pairs and threes: both sides the same, meeting again changes nothing, nothing comes into force by itself`, wrong.slice(0, 2));
}

section('§3 project.json');
const J = (o) => Buffer.from(`${JSON.stringify(o, null, 2)}\n`);
const P = (b) => JSON.parse(b.toString());
const before = (b, o, t, m) => mergeProjectFile(b, o, t, mergeProjectKeys(b, o, t, m));
{
  const base = { version: 1, readingBudgetBytes: 8192, orchestration: orch(A) };
  const sides = [J(base), J({ ...base, readingBudgetBytes: 0 }), J({ ...base, knowledgeDomains: ['x'], formerNames: ['old'] }), J({ ...base, orchestration: orch(B, { version: 2 }) }), Buffer.from('{ broken'), Buffer.from('[]'), J({ version: 1, team: { v: 9 } })];
  let n = 0; let diff = 0; let touched = 0;
  for (const b of [null, ...sides]) for (const o of sides) for (const t of sides) for (const m of [t, o, Buffer.from('<<<')]) {
    n++;
    const want = before(b, o, t, m);
    if (!mergeRecordFile('project', b, o, t, m).equals(want)) diff++;
    if (mergeStartedFile(b, o, t, want) !== want) touched++;
  }
  ok(diff === 0 && touched === 0, `★ without the key: byte for byte what the steps before made (${n} merges)`, [diff, touched]);

  const started = (r, o, more = {}) => ({ version: 1, ...more, orchestration: o, started: r });
  const run = (b, o, t, m = t) => mergeRecordFile('project', b && J(b), J(o), J(t), Buffer.isBuffer(m) ? m : J(m));
  const oA = started(onA, orch(A)); const oB = started(onB, orch(B));
  const x = run(null, oA, oB); const y = run(null, oB, oA);
  ok(eq(P(x).started, P(y).started) && P(x).started.state === 'conflict', 'accept on both, never met before: a conflict on either', P(x).started);
  ok(eq(P(run(oA, started(offRecord(onA), orch(A, { on: false, version: 2 })), { ...oA, readingBudgetBytes: 0 })), { ...started(offRecord(onA), orch(A, { on: false, version: 2 })), readingBudgetBytes: 0 }), 'Undo here, another setting there: both stay');
  // orchestration goes with the record that was taken.
  const undo = started(offRecord(onA), orch(A, { on: false, version: 2 })); const setup = started(onA, orch(B, { version: 2 }));
  for (const [o, t] of [[undo, setup], [setup, undo]]) ok(P(run(oA, o, t)).orchestration.on === false && P(run(oA, o, t)).started.state === 'off', 'a tie of orchestration: the one beside the record that won', P(run(oA, o, t)));
  const later = started(onA, orch(B, { version: 5 }));
  for (const [o, t] of [[undo, later], [later, undo]]) ok(P(run(oA, o, t)).orchestration.version === 5 && P(run(oA, o, t)).started.state === 'off', 'a higher version of orchestration wins on its own');
  const plain = { version: 1, orchestration: orch(B) };
  for (const [o, t] of [[oA, plain], [plain, oA]]) ok(eq(P(run(null, o, t)), oA), 'only one side has a record: its orchestration too');
  const same1 = started(onA, orch(A, { version: 2 })); const same2 = started(onA, orch(B, { version: 2 }));
  ok(eq(P(run(oA, same1, same2)).orchestration, same2.orchestration), 'the same record on both: orchestration as always (theirs)');
  ok(eq(P(run(oA, same1, oA, oA)).orchestration, same1.orchestration), '…and what only one side changed is that side\'s');
  // A conflict: whole files, whatever each side set beside it and in whatever order its keys stand.
  {
    const turn = (o) => Object.fromEntries(Object.entries(o).reverse());
    const vs = [[{}, {}], [{ readingBudgetBytes: 1 }, { readingBudgetBytes: 2 }], [{ formerNames: ['a', 'b'] }, { formerNames: ['c'] }], [{ knowledgeDomains: ['x'] }, { notUsedHarnesses: { codex: { since: '2026-12-01' } } }]];
    const wrong = []; let n = 0;
    for (const [mx, my] of vs) for (const [vx, vy] of [[1, 1], [3, 2], [2, 3]]) for (const f of [(o) => o, turn]) for (const b of [null, { version: 1, readingBudgetBytes: 9, formerNames: ['a'] }]) {
      const o = started(onA, orch(A, { version: vx }), mx); const t = f(started(onB, orch(B, { version: vy }), my));
      const p = run(b, o, t); const q = run(b, t, o); n++;
      if (!p.equals(q) || P(p).started.state !== 'conflict' || P(p).orchestration.version !== Math.max(vx, vy) || !run(b, P(p), t, p).equals(run(b, t, P(p), t))) wrong.push([mx, my, vx, vy, p.toString(), q.toString()]);
    }
    ok(wrong.length === 0, `★ a conflict: the whole file is the same on both computers, with the higher orchestration (${n} pairs)`, wrong[0]);
  }
  // A merge that stood stopped: G is git's text at the stop, C what is there when it is finished.
  {
    const since = (o, t, g, c, b = oA) => P(mergeProjectSince(J(b), J(o), J(t), g && J(g), J(c)));
    const two = { ...oA, readingBudgetBytes: 1 }; const three = { ...oA, knowledgeDomains: ['x'] }; const git = { ...oA, readingBudgetBytes: 1, knowledgeDomains: ['x'] };
    for (const g of [git, null]) {
      const w = g ? 'git\'s text at the stop known' : 'not known';
      ok(eq(since(two, three, g, { ...git, ...undo }), { ...git, ...undo }), `★ Undo while it stood stopped: it stays, with both settings (${w})`, since(two, three, g, { ...git, ...undo }));
      ok(eq(since(two, three, g, { ...git, readingBudgetBytes: 7, formerNames: ['old'] }), { ...git, readingBudgetBytes: 7, formerNames: ['old'] }), `…and other settings made since (${w})`);
      const c = since(oA, oB, g && oB, { ...oB, ...started(offRecord(onB), orch(B, { on: false, version: 2 })) }, { version: 1 });
      ok(c.started.state === 'off' && c.orchestration.on === false && c.orchestration.version === 2, `★ two lists, and Undo of the one git had put there: off (${w})`, c);
      ok(since(oA, oB, g && oB, oB, { version: 1 }).started.state === 'conflict', `two lists and nothing since: a conflict (${w})`);
    }
    ok(since(two, three, git, { ...git, readingBudgetBytes: undefined }).readingBudgetBytes === undefined, 'a setting taken away since stays away');
  }
  // git's text is no JSON; an old version's text without the key; one side broken.
  const junk = Buffer.from('{ "version": 1,\n<<<<<<< x\n');
  ok(P(run(oA, undo, setup, junk)).started.state === 'off' && P(run(oA, setup, undo, junk)).started.state === 'off', '★ git\'s text is no JSON: the record is merged all the same');
  ok(eq(P(run(oA, { version: 1, readingBudgetBytes: 1 }, { ...oA, readingBudgetBytes: 2 })).started, onA) && eq(P(run(oA, { ...oA, readingBudgetBytes: 2 }, { version: 1, readingBudgetBytes: 1 })).started, onA), '★ a side that lost the key does not delete it');
  const br = Buffer.from('{ "started"');
  ok(eq(P(mergeRecordFile('project', J(oA), br, J(undo), J(oA))).started, undo.started) && eq(P(mergeRecordFile('project', J(oA), J(undo), br, br)).started, undo.started), 'one side cannot be read: the side that can');
  ok(mergeRecordFile('project', J(oA), br, br, br).equals(br), 'neither can: left as it is, nothing guessed');
  ok(mergeStartedFile(J(oA), J(oA), J(oA), J(oA)).equals(J(oA)), 'already right: not one byte written');
}

section('§4 real git');
{
  const W = await makeTeamWorld('start-merge');
  const sync = await import(mod('src/brain/sync.js'));
  const D = 'yoga-studio'; const Q = 'yoga-booking';
  const file = (c) => path.join(c.dom, D, 'state', Q, 'project.json');
  const on = (c, fn) => W.on(c, () => { sync.__setSyncTestOverrides({ gitDir: c.git, configFile: c.cfg }); return fn(); });
  const back = (c) => on(c, () => sync.sync());
  const say = (c) => on(c, () => W.WS.readOrchestration(D, Q));
  const put = (c, r, o) => { const j = JSON.parse(readFileSync(file(c), 'utf8')); writeFileSync(file(c), J({ ...j, orchestration: o, started: r })); };
  const get = (c) => JSON.parse(readFileSync(file(c), 'utf8'));
  let n = 0;
  async function fleet(count) {
    n++;
    const remote = path.join(W.TMP, `remote-${n}.git`);
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
    const cs = [];
    for (let i = 0; i < count; i++) {
      const c = await W.computer({ id: 1 }, `pc-${n}-${i}`, `${n}${i}`.padEnd(8, 'd'));
      c.git = path.join(W.TMP, `git-${n}-${i}`); c.cfg = path.join(W.TMP, `cfg-${n}-${i}.json`);
      if (i === 0) { await W.project(c, D, Q); mkdirSync(path.dirname(file(c)), { recursive: true }); writeFileSync(file(c), J({ version: 1, readingBudgetBytes: 8192 })); }
      await on(c, () => sync.setup(`file://${remote}`, 't', i === 0 ? 'push' : 'pull'));
      cs.push(c);
    }
    return cs;
  }
  for (const first of [0, 1]) {
    const cs = await fleet(2); const [x, y] = cs;
    const rx = onRecord(x.machine); const ry = onRecord(y.machine, { run: 'ffffffffffff' }, other);
    put(x, rx, orch(x.machine)); put(y, ry, orch(y.machine));
    await back(cs[first]); await back(cs[1 - first]); await back(cs[first]);
    ok(get(x).started.state === 'conflict' && readFileSync(file(x)).equals(readFileSync(file(y))), `★ accept on both (computer ${first + 1} first): a conflict, the same bytes on both`, get(x));
    const s = [await say(x), await say(y)];
    ok(s.every((r) => r.on === false && r.error === 'start-conflict' && r.notice === 'This project was started on two computers with two different lists, so neither is in force. Press Undo on one of them, then choose who plans in Setup.'), '…off on both, with the sentence', s);
    put(x, offRecord(rx), orch(x.machine, { on: false, version: 2 }));
    await back(x); await back(y);
    ok(get(y).started.state === 'off' && (await say(y)).error === null && (await say(y)).on === false && (await say(y)).version === 2, '…Undo on one ends it on both; Setup reads the version to go on from', get(y));
  }
  {
    const [x, y] = await fleet(2);
    const rx = onRecord(x.machine);
    put(x, rx, orch(x.machine)); await back(x); await back(y);
    ok(eq(get(y).started, rx) && (await say(y)).on === true, 'a start travels by Backup and is in force there');
    put(x, offRecord(rx), orch(x.machine, { on: false, version: 2 }));
    await on(y, () => W.WS.setReadingBudget(D, Q, 16384));
    await back(y); await back(x); await back(y);
    ok(get(x).started.state === 'off' && get(x).readingBudgetBytes === 16384 && get(x).orchestration.on === false && readFileSync(file(x)).equals(readFileSync(file(y))), '★ Undo here, a setting there: both stay, the same on both', get(x));
    const h = readFileSync(file(x)); await back(x); await back(y);
    ok(readFileSync(file(y)).equals(h), '…and more backups change nothing');
  }
  {
    const cs = await fleet(3);
    const lists = [makeList(), other, makeList({ goal: 'Three.' })];
    cs.forEach((c, i) => put(c, onRecord(c.machine, {}, lists[i]), orch(c.machine)));
    for (const c of [...cs, ...cs, ...cs]) await back(c);
    ok(cs.every((c) => get(c).started.state === 'conflict' && get(c).started.of.length === 3) && new Set(cs.map((c) => readFileSync(file(c), 'utf8'))).size === 1, '★ three computers, three lists: one conflict with all three, the same on all', get(cs[0]).started);
  }
  // A merge that git left stopped (a page deleted there, changed here), and what the person sets before the press that finishes it.
  const git = (c, ...a) => execFileSync('git', [`--git-dir=${c.git}`, `--work-tree=${c.dom}`, ...a], { stdio: 'pipe' }).toString();
  async function stopped({ mine, theirs, since }) {
    const [x, y] = await fleet(2);
    const page = (c) => path.join(c.dom, D, 'wiki', 'concepts', 'mats.md');
    mkdirSync(path.dirname(page(x)), { recursive: true }); writeFileSync(page(x), '# Mats\n\nOne.\n');
    await back(x); await back(y);
    rmSync(page(x)); theirs(x, y); await back(x);
    writeFileSync(page(y), '# Mats\n\nOne.\n\nTwo.\n'); mine(y, x);
    git(y, 'add', '-A'); git(y, 'commit', '-q', '-m', 'Auto-save before sync'); git(y, 'fetch', '-q', 'origin');
    let stop = false; try { git(y, 'merge', '--no-edit', '-X', 'theirs', 'origin/main'); } catch { stop = true; }
    ok(stop && existsSync(path.join(y.git, 'MERGE_HEAD')), '(git stops)');
    await since(y, x);
    await back(y);
    ok(!existsSync(path.join(y.git, 'MERGE_HEAD')), '(the press finishes it)');
    const first = readFileSync(file(y), 'utf8');
    // The app was stopped, or had no network, right after it had made the commit that finishes the merge: the next press settles that merge again.
    git(y, 'reset', '-q', '--hard', git(y, 'log', '--merges', '-1', '--format=%H').trim());
    await back(y);
    ok(readFileSync(file(y), 'utf8') === first, '★ …stopped right after the merge was made: the next press comes to the same', readFileSync(file(y), 'utf8'));
    await back(y); await back(x); await back(y); await back(x);
    ok(readFileSync(file(y), 'utf8') === first && readFileSync(file(x), 'utf8') === first, '★ …and more backups on both computers change nothing: the same bytes', [first, readFileSync(file(y), 'utf8'), readFileSync(file(x), 'utf8')]);
    return JSON.parse(first);
  }
  const undoOf = (c, r) => put(c, offRecord(r), { ...get(c).orchestration, on: false, version: get(c).orchestration.version + 1 });
  {
    const j = await stopped({
      theirs: (x) => put(x, onRecord(x.machine), orch(x.machine)), mine: (y) => put(y, onRecord(y.machine, {}, other), orch(y.machine)),
      since: (y) => undoOf(y, get(y).started),
    });
    ok(j.started.state === 'off' && j.started.version === 2 && j.orchestration.on === false && j.orchestration.version === 2, '★ two lists, a stopped merge, Undo, Back up now: the Undo stays', j);
  }
  {
    let rec;
    const j = await stopped({
      theirs: (x, y) => { rec = onRecord(x.machine); put(x, rec, orch(x.machine)); writeFileSync(file(x), J({ ...get(x), knowledgeDomains: [D] })); },
      mine: (y) => { put(y, rec, get(y).orchestration || orch(rec.by)); writeFileSync(file(y), J({ ...get(y), formerNames: ['yoga-old'] })); },
      since: async (y) => { undoOf(y, rec); await on(y, () => W.WS.setReadingBudget(D, Q, 16384)); },
    });
    ok(j.started.state === 'off' && j.orchestration.on === false && j.readingBudgetBytes === 16384 && eq(j.formerNames, ['yoga-old']) && eq(j.knowledgeDomains, [D]), '★ one list, each a setting, a stopped merge, Undo and a third setting: all are there', j);
  }
  {
    const j = await stopped({
      theirs: (x) => put(x, onRecord(x.machine), orch(x.machine)), mine: (y) => put(y, onRecord(y.machine, {}, other), orch(y.machine)),
      since: async () => {},
    });
    ok(j.started.state === 'conflict', 'two lists, a stopped merge, no Undo: the conflict', j);
  }
  sync.__setSyncTestOverrides({});
}

section('§5 nothing reachable from an agent writes it');
{
  ok(Object.keys(R).sort().join() === 'mergeStarted,mergeStartedFile,namedAgents,normaliseStarted', 'start-record.js: four functions that read, and nothing else');
  const src = readFileSync(path.join(ROOT, 'src/brain/start-record.js'), 'utf8');
  ok(!/from '(node:)?fs|atomic-write|working-state|console\.|process\./.test(src), '…with no file access and no output of its own');
  // The files an agent's process can load: static, dynamic and re-exported imports.
  const graph = (entry) => {
    const seen = new Set(); const todo = [path.join(ROOT, entry)];
    while (todo.length) {
      const f = todo.pop(); if (seen.has(f)) continue;
      let t; try { t = readFileSync(f, 'utf8'); } catch { continue; }
      seen.add(f);
      for (const m of t.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) todo.push(path.resolve(path.dirname(f), m[1]));
    }
    return seen;
  };
  // `started` is also the word of other things (a run, a server), so only a file that knows project.json is asked;
  // start-record.js itself builds the merged text and has no file access (above).
  const writes = (t) => /project\.json|PROJECT_META_FILENAME|projectMetaPath|__teamStore/.test(t) && /\bstarted\s*:\s*(?!undefined)[\w{[(]|\.started\s*=[^=]|\[['"]started['"]\]\s*=[^=]|\bwriteStarted\b/.test(t.replace(/^\s*(\*|\/\/|\/\*).*$/gm, ''));
  ok(writes('// project.json\nconst next = { ...raw, started: record };') && writes('projectMetaPath(d, p); next.started = r;') && !writes('const run = { started: now };'), 'control: the look finds a writer');
  for (const entry of ['mcp/server.js', 'bin/curator.js']) {
    const g = graph(entry);
    ok(g.has(path.join(ROOT, 'src/brain/start-record.js')), `${entry}: the walk sees the record's reader (${g.size} files)`);
    const bad = [...g].filter((f) => f !== path.join(ROOT, 'src/brain/start-record.js') && writes(readFileSync(f, 'utf8'))).map((f) => path.relative(ROOT, f));
    ok(bad.length === 0, `${entry}: none of them sets a \`started\` key`, bad);
  }
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(mod('src/brain/start-record.js'))}); m.mergeStarted(null, null, 1); m.normaliseStarted({}); m.mergeStartedFile(null, Buffer.from('{"started":1}'), Buffer.from('x'), Buffer.from('{}'));`], { encoding: 'utf8' });
  ok(r.status === 0 && r.stdout === '' && r.stderr === '', 'no word on stdout or stderr', [r.stdout, r.stderr]);
}
done('test-start-merge');
