#!/usr/bin/env node
/**
 * test-cloud-late-notes.js: a handoff from the phone that arrives after a later one, and a brief that was changed in the meantime.
 *
 *   §1  every list goes by the time of a line that came from the server, and by the order of all others
 *   §2  the day of its day file is fixed once and can be handed in again
 *   §3  a brief is written only over the one that was seen
 *   §4  the public description of the format names the new field
 *   §5  ONE answer to "which is the newest": also from the short end of a long history, in the fast lane and for the writer
 *
 * The app's real store in a temporary folder. Offline, invented data.
 */
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import fsp from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { createRequire, syncBuiltinESMExports } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 300)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-late-notes-'))); const D = path.join(T, 'domains');
mkdirSync(D); mkdirSync(path.join(T, 'user')); process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1';
if (process.platform !== 'win32') process.env.TZ = 'Europe/Ljubljana';
console.error = console.warn = () => {};
(await import('../src/brain/config.js')).__setDomainsDirOverride(D);
const { createDomain } = await import('../src/brain/files.js');
const { withCloudMark } = await import('../src/brain/cloud-brain.js');
const { acquireFileLock } = await import('../src/brain/write-registry.js');
const W = await import('../src/brain/working-state.js');
const LR = await import('../src/brain/lane-read.js');
const PLACE = 'cloud-abc123-web', SERVER = 'curator-abc123';
const from = (n, savedAt, more = {}) => ({ server: SERVER, n, savedAt, ...more });
let k = 0;
/** A brain started on the phone: there every save from it is a handoff. In his own brains one without a task is an idea (test-cloud-ideas.js). */
async function fresh() {
  const d = `acme${++k}`; await createDomain(d, d, 'd', 'generic'); const own = path.join(D, d, 'CLAUDE.md'); writeFileSync(own, withCloudMark(readFileSync(own, 'utf8'), 'a1b2c3d4')); await W.saveProjectBriefText(d, d, '# plan\n');
  const pair = path.join(D, d, 'state', 'claude', PLACE); const days = path.join(D, d, 'state', 'handoffs');
  return {
    d, pair, days: () => (existsSync(days) ? readdirSync(days).sort() : []), dayText: (n) => readFileSync(path.join(days, n), 'utf8'),
    save: (headline, origin, more = {}) => W.saveWorkingState(d, { project: d, scope: 'claude', machine: PLACE, harness: 'Claude', headline, nowState: `text of ${headline}`, replace: true, ...more }, origin),
    top: async () => { const l = await W.listWorkingScopes(d, { project: d }); const s = l.scopes.find((x) => x.scope === 'claude'); return [s.headline, s.writtenAt]; },
    history: async () => (((await W.readWorkingState(d, { project: d, scope: 'claude', machine: PLACE, journalLimit: 9 })).journal || {}).entries || []).map((e) => e.headline).join(),
  };
}
const journal = (dir, lines) => { mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, 'journal.jsonl'), lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n'); if (!existsSync(path.join(dir, 'current.md'))) writeFileSync(path.join(dir, 'current.md'), '# x\n'); };
const line = (headline, at, more = {}) => ({ at, scope: 'claude', machine: PLACE, harness: 'Claude', model: null, headline, bytes: 10, rejections: [], ...more });

section('§1 which is the newest');
{
  const s = await fresh();
  await s.save('later', from(8, '2026-11-04T10:00:00.000Z')); const a = await s.save('earlier', from(7, '2026-11-03T10:00:00.000Z'));
  ok(a.ok && JSON.stringify(await s.top()) === '["later","2026-11-04T10:00:00.000Z"]', 'an earlier note arrives after a later one: the later one stays on top, with its time', await s.top());
  ok(await s.history() === 'later,earlier', 'the save history too, newest first', await s.history());
  await s.save('first', from(3, '2026-11-01T10:00:00.000Z')); await s.save('newest', from(9, '2026-11-05T10:00:00.000Z'));
  ok((await s.top())[0] === 'newest', 'and the next later one is the newest again');
}
{
  const s = await fresh();
  const same = '2026-11-04T10:00:00.000Z'; const c = (n) => ({ cloud: { server: SERVER, n } });
  journal(s.pair, [line('n9', same, c(9)), line('n8', same, c(8))]);
  ok((await s.top())[0] === 'n9', 'two of one moment: the higher number is the later');
  journal(s.pair, [line('clock ahead', '2026-11-09T10:00:00.000Z'), line('clock put right', '2026-11-04T10:00:00.000Z')]);
  ok((await s.top())[0] === 'clock put right', 'AN ORDINARY SAVE KEEPS ITS PLACE: on a computer whose clock was put back the last line is the newest', await s.top());
  journal(s.pair, [line('clock ahead', '2026-11-09T10:00:00.000Z'), line('clock put right', '2026-11-04T10:00:00.000Z'), line('from the phone', '2026-11-03T10:00:00.000Z', c(2))]);
  ok((await s.top())[0] === 'clock put right', 'also when a note from the server stands in the same journal', await s.top());
  journal(s.pair, [line('a', '2026-11-01T10:00:00.000Z'), line('b', '2026-11-05T10:00:00.000Z'), line('late', '2026-11-03T10:00:00.000Z', c(4)), line('later still', '2026-11-02T10:00:00.000Z', c(3))]);
  ok(await s.history() === 'b,late,later still,a', 'mixed: each note from the server where its time belongs', await s.history());
  journal(s.pair, [line('no time', 'yesterday', c(6)), '{ cut', line('good', '2026-11-05T10:00:00.000Z', c(5)), line('odd', '2026-11-04T10:00:00.000Z', { cloud: 'yes' }), 'null']);
  ok((await s.top())[0] === 'odd', 'damaged lines throw nothing; what is no real `cloud` is an ordinary line', await s.top());
  journal(s.pair, Array.from({ length: 4000 }, (_, i) => line(`m${i}`, new Date(Date.parse(same) - i * 1000).toISOString(), c(5000 - i))));
  const at = Date.now(); await s.save('one more', from(6000, '2026-11-06T10:00:00.000Z')); const top = await s.top();
  ok(Date.now() - at < 1500 && top[0] === 'one more', '4,000 lines in the wrong order cost no time', Date.now() - at);
}
{
  const s = await fresh(); const me = `claude-code/${W.machineId()}`;
  await W.saveWorkingState(s.d, { project: s.d, scope: 'claude-code', harness: 'claude-code', headline: 'plans' }); await s.save('hello', from(1, '2026-11-01T10:00:00.000Z'));
  await W.setOrchestration(s.d, s.d, { on: true, orchestrator: me, excluded: [], expect: 0 });
  const sp = await W.saveSpec(s.d, s.d, { scope: 'claude-code', harness: 'claude-code', baseVersion: 0, text: `# Spec: x\n\n## Goal\n\ng\n\n## Tasks\n\n- [ ] T-001 a | status: todo | by: claude/${PLACE}\n` });
  const t0 = Date.now(); const at = (m) => new Date(t0 + m * 60000).toISOString();
  await s.save('is stuck', from(8, at(2)), { tasks: [{ id: 'T-001', state: 'blocked', note: 'Which logo?' }] });
  await s.save('began', from(7, at(1)), { tasks: [{ id: 'T-001', state: 'in-progress' }] });
  const r = await W.collectTaskReports(s.d, s.d);
  ok(sp.ok && r.length === 2 && r[0].headline === 'is stuck' && r[0].current === true && r[1].current === false, 'the reports of tasks: `current` is the later one, not the one that came last', [sp.reason, sp.message, r.map((x) => [x.headline, x.current])]);
  const b = await W.readTaskBoard(s.d, s.d);
  ok(b.board && b.board.tasks[0].state === 'blocked', 'and the board says that it is stuck', b.board && b.board.tasks[0].state);
}

section('§2 the day');
if (process.platform === 'win32') log('  - skipped: the time zone cannot be changed while a program runs here');
else {
  const night = '2026-11-03T23:30:00.000Z';   // the 4th in Ljubljana, the 3rd in New York
  const s = await fresh(); await s.save('night', from(7, night, { day: '2026-11-04' })); writeFileSync(path.join(s.pair, 'journal.jsonl'), '');
  process.env.TZ = 'America/New_York'; const r = await s.save('night', from(7, night, { day: '2026-11-04' }));
  const u = await fresh(); await u.save('x', from(1, night, { day: '2026-11-04' })); process.env.TZ = 'Europe/Ljubljana';
  ok(r.ok && s.days().length === 1 && s.days()[0].startsWith('2026-11-04_') && s.dayText(s.days()[0]).split('text of night').length === 2, 'stopped before the journal line and tried again in another time zone, with the day of the first try: once, in one file', [r.reason, s.days()]);
  ok(u.days()[0].startsWith('2026-11-04_') && u.dayText(u.days()[0]).startsWith('# Handoffs of 4 November 2026 '), 'the title of the file is the day in its name, whatever the zone', u.dayText(u.days()[0]).split('\n')[0]);
  const p = await fresh(); await p.save('plain', from(1, night));
  ok(p.days()[0].startsWith('2026-11-04_') && p.dayText(p.days()[0]).startsWith('# Handoffs of 4 November 2026 '), 'without it: this computer’s day, as before');
  const bad = await fresh(); const wrong = [];
  for (const day of ['2026-11-06', '2026-11-01', '04.11.2026', '2026-11-4', '', null, 7, '../2026-11-04', '2026-11-04_x', '2026-02-30']) { const q = await bad.save('x', from(1, night, { day })); if (q.ok || q.reason !== 'invalid-origin') wrong.push([day, q.reason || 'ok']); }
  ok(wrong.length === 0 && bad.days().length === 0 && !existsSync(bad.pair), 'a day that cannot be the day of that time anywhere on earth, or is none: refused, nothing written', wrong);
}

section('§3 a brief over the one that was seen');
{
  const s = await fresh(); const file = path.join(D, s.d, 'state', 'project.md'); const sha = () => createHash('sha256').update(readFileSync(file)).digest('hex');
  const put = (text, more = {}) => W.saveProjectBriefText(s.d, s.d, text, { replace: true, ...more });
  const seen = sha(); const a = await put('# from the phone\n', { expect: seen });
  ok(a.ok && readFileSync(file, 'utf8') === '# from the phone', 'the one that was seen: written', a.reason);
  await put('# the owner’s own words\n'); const before = [readFileSync(file, 'utf8'), statSync(file).mtimeMs];
  const b = await put('# from the phone, two\n', { expect: seen });
  ok(b.ok === false && b.reason === 'brief-moved' && readFileSync(file, 'utf8') === before[0] && statSync(file).mtimeMs === before[1], 'he changed it since: HIS TEXT STAYS, nothing is written', b.reason);
  writeFileSync(file, `${before[0]} `); const c = await put('# x\n', { expect: createHash('sha256').update(before[0]).digest('hex') });
  ok(c.reason === 'brief-moved', 'one blank more is another text');
  const n = await put('# x\n', { expect: null }); const e = await fresh(); const ef = path.join(D, e.d, 'state', 'project.md'); writeFileSync(ef, ''); const m = await W.saveProjectBriefText(e.d, e.d, '# x\n', { replace: true, expect: null });
  ok(n.reason === 'brief-moved' && m.reason === 'brief-moved', '`null` means "there was none": one that is there, or an empty one, is not overwritten', [n.reason, m.reason]);
  const d2 = 'plain'; await createDomain(d2, d2, 'd', 'generic'); const f = await W.saveProjectBriefText(d2, d2, '# first\n', { expect: null });
  ok(f.ok && (await W.saveProjectBriefText(d2, d2, '# first\n', { expect: '0'.repeat(64) })).reason === 'brief-moved', 'none was there and none is: written', f.reason);
  const now = readFileSync(file, 'utf8'); const odd = []; for (const expect of [undefined, '', 'abc', 7, {}, false, sha().toUpperCase().replace(/^./, 'A')]) { const q = await put('# x\n', { expect }); if (q.reason !== 'invalid-expect') odd.push([expect, q.reason || 'ok']); }
  ok(odd.length === 0 && readFileSync(file, 'utf8') === now, 'an `expect` that is no hash is never taken for "without"', odd);
  const release = await acquireFileLock(path.join(D, s.d), { op: 'ingest' }); const l = await put('# x\n', { expect: sha() }); await release();
  ok(l.reason === 'locked', 'while something else writes: `locked`, as before');
  // He saves in the app in the very moment the lock is taken. Looked at before it, his words would be lost.
  const link = fsp.link; const seenNow = sha(); let hits = 0;
  fsp.link = async (...a) => { const q = await link(...a); if (!hits++) writeFileSync(file, '# his, at the last moment\n'); return q; }; syncBuiltinESMExports();
  const late = await put('# x\n', { expect: seenNow }); fsp.link = link; syncBuiltinESMExports();
  ok(hits > 0 && late.reason === 'brief-moved' && readFileSync(file, 'utf8') === '# his, at the last moment\n', 'the look stands INSIDE the lock: an edit that slips in right before it is seen', [hits, late.reason]);
  const none = await W.saveProjectBriefText(s.d, 'newone', '# x\n', { allowCreate: true, expect: '0'.repeat(64) });
  ok(none.reason === 'brief-moved' && !existsSync(path.join(D, s.d, 'state', 'newone')), '"nothing was written" leaves no empty folder either', none.reason);
  const x = await put('# plain\n'); const y = await put('# plain\n'); const bare = ({ savedAt, ...r }) => JSON.stringify(r);
  ok(x.ok && y.ok && bare(x) === bare(y) && !/expect/.test(JSON.stringify(x)), 'without it the answer is as before, and says nothing of it', x);
}

section('§4 the public description');
{
  const spec = readFileSync(new URL('../docs/spec/working-state-v1.md', import.meta.url), 'utf8');
  const row = spec.slice(spec.indexOf('## 6. '), spec.indexOf('## 7. ')).split('\n').find((l) => l.startsWith('| `cloud` |')) || '';
  ok(/optional/.test(row) && /v4\.25\.0/.test(row) && /server/.test(row) && /\bn\b/.test(row) && /time/i.test(row) && /later/i.test(row), '`cloud` has its row in the table of the journal: since when, what it holds, and that such a line may stand after a later one', row);
}

section('§5 one answer');
{
  const c = (n, server = SERVER) => ({ cloud: { server, n } }); const T0 = Date.parse('2026-11-30T10:00:00.000Z'); const day = (d) => new Date(T0 - d * 864e5).toISOString();
  const s = await fresh(); const other = path.join(D, s.d, 'state', 'other', PLACE);
  const list = async () => (await W.listWorkingScopes(s.d, { project: s.d })).scopes; const top = async () => { const x = (await list()).find((y) => y.scope === 'claude'); return `${x.headline} ${x.writtenAt}`; };
  await s.save('newest', from(900, day(0))); const own = readFileSync(path.join(s.pair, 'journal.jsonl'), 'utf8').trim();
  journal(other, [line('of the other', day(10), { scope: 'other' })]); writeFileSync(path.join(other, 'current.md'), `# x\n\n_Machine: ${PLACE} · Saved: ${day(10)}_\n`);
  // Late notes of a month before: more than each short end holds (16 KB for the lists, 64 KB in the lane, 128 KB for reports, 1 MB for a history).
  const wrong = [];
  for (const kb of [20, 150, 1100]) {
    const lates = []; for (let i = 0, size = 0; size < kb * 1024; i++) { lates.push(line(`late ${i}`, day(60 - i / 1e4), { ...c(1 + i), rejections: ['x'.repeat(900)] })); size += 1100; }
    journal(s.pair, [own, ...lates]);
    const h = (await W.readWorkingState(s.d, { project: s.d, scope: 'claude', machine: PLACE, journalLimit: 1 })).journal; const l = await W.readWorkingState(s.d, { project: s.d, scope: 'latest' });
    const got = [await top(), h.entries[0].headline, l.scope]; if (JSON.stringify(got) !== JSON.stringify([`newest ${day(0)}`, 'newest', 'claude'])) wrong.push([kb, got]);
  }
  ok(wrong.length === 0, 'many late notes after the newest: every list still names the newest, and `latest` opens it, not another scope', wrong);
  journal(s.pair, [line('long ago', day(90), { harness: 'Codex' }), own, ...Array.from({ length: 40 }, (_, i) => line(`late ${i}`, day(60 - i / 1e4), { ...c(1 + i), rejections: ['x'.repeat(900)] }))]);
  const row = (await list()).find((y) => y.scope === 'claude');
  ok(row.headline === 'newest' && !row.harnesses.includes('Codex'), 'and the list counts over as much of the history as ever, not over all of it', row.harnesses);
  const lates = Array.from({ length: 300 }, (_, i) => line(`late ${i}`, day(40 - i / 1000), { ...c(1 + i), rejections: ['x'.repeat(900)] }));
  const task = (state) => ({ tasks: [{ id: 'T-001', state }] });
  journal(s.pair, [line('is done', day(0), { ...c(900), ...task('done') }), ...lates, line('began', day(39), { ...c(400), ...task('in-progress') })]);
  const rep = await W.collectTaskReports(s.d, s.d);
  ok(rep.length === 2 && rep[0].headline === 'is done' && rep[0].current && !rep[1].current, 'the reports of tasks: the newest is found before the end that is read first', rep.map((x) => [x.headline, x.current]));
  // Spec lines behind the late notes: they fill the shortest end, and none of them is a handoff.
  const many = Array.from({ length: 600 }, (_, i) => line(`late ${i}`, day(60 - i / 1e4), { ...c(1 + i), rejections: ['x'.repeat(900)] }));
  const spec = (n) => Array.from({ length: n }, (_, i) => line(`Spec v${i + 1}`, day(5 - i / 100), { kind: 'spec', version: i + 1, changed: [], plan: { x: 'x'.repeat(900) } }));
  const between = line('between', day(3), c(899));
  journal(s.pair, [line('long ago', day(90), { harness: 'Codex' }), own, ...many, ...spec(22)]); const r2 = (await list()).find((y) => y.scope === 'claude');
  ok(r2.headline === 'newest' && r2.writtenAt === day(0) && !r2.harnesses.includes('Codex'), 'Spec lines at the very end, late notes before them: the list still names the newest, over as much of the history as ever', [r2.headline, r2.writtenAt, r2.harnesses]);
  journal(s.pair, [...spec(700)]); ok((await list()).find((y) => y.scope === 'claude').headline !== 'newest', 'nothing but Spec lines as far as is read: no newest is made up');
  const saw = [];
  for (const behind of [[], spec(1), spec(22)]) {
    journal(s.pair, [between, own, ...many, ...behind]); const all = await W.listProjectSaves(s.d, { project: s.d });
    const l = all.saves.filter((x) => x.scope === 'claude' && x.kind !== 'spec'); const plans = all.saves.filter((x) => x.kind === 'spec').length;
    const one = await W.readHandoffAt(s.d, { project: s.d, scope: 'claude', machine: PLACE, at: day(3) });
    saw.push([l[0].headline, l[1].headline, l.length < 602 && all.partial, plans === behind.length, one.headline, one.replacedBy && one.replacedBy.headline]);
  }
  ok(saw.every((x) => JSON.stringify(x) === '["newest","between",true,true,"between","newest"]'), 'THE SAVE HISTORY begins with the newest, also where a Spec line stands last; what stands in it can be opened, and it says that there are more', saw);
  const plain = Array.from({ length: 700 }, (_, i) => line(`o${i}`, day(60 - i / 1e4), { rejections: ['x'.repeat(900)] })); journal(s.pair, [between, own, ...plain]);
  const asEver = (await W.listProjectSaves(s.d, { project: s.d })).saves.filter((x) => x.scope === 'claude');
  ok(asEver[0].headline === 'o699' && asEver.length < 600 && (await W.readHandoffAt(s.d, { project: s.d, scope: 'claude', machine: PLACE, at: day(3) })).ok === false, 'ordinary saves alone: only the end is read, as ever', asEver.length);
  journal(s.pair, [line('n10', day(20), c(10)), line('ordinary', day(28)), line('n5', day(25), c(5))]);
  ok(await s.history() === 'ordinary,n10,n5', 'before EVERY later save from the server, also where an ordinary line with a wrong clock stands between', await s.history());

  // The fast lane: a deleted work stream that was used again stays in sight.
  const cur = path.join(s.pair, 'current.md');
  const view = (pairs = []) => ({ pairs: new Map(pairs), cacheRoot: path.join(T, 'lane'), deletions: [{ domain: s.d, prefix: '', scope: 'claude', op: 'delete', at: day(20) }] });
  const hidden = async (lines) => { journal(s.pair, lines); return (await LR.laneResolveRead(s.d, `claude/${PLACE}/current.md`, cur, 'me', { view: view() })).hidden === true; };
  const used = line('used again', day(10), c(800));
  const h = [await hidden([used]), await hidden([used, line('late', day(25), c(3))]), await hidden([used, ...lates]), await hidden([line('old', day(30), c(2)), line('late', day(35), c(1))])];
  ok(JSON.stringify(h) === '[false,false,false,true]', 'deleted and used again: one late note, or many, does not hide it; with old notes alone it stays hidden', h);
  // The function of the sender (lane.js), taken out of its file: it is not exported.
  const src = readFileSync(new URL('../src/brain/lane.js', import.meta.url), 'utf8'); const a = src.indexOf('function lastAtOf('); const lastAtOf = new Function('newestAt', `${src.slice(a, src.indexOf('\n}\n', a) + 2)}; return lastAtOf;`)(LR.newestAt);
  const sent = [[used, ...lates], [line('a', day(1)), '{ cut', line('b', day(5))], ['{']].map((l) => lastAtOf(Buffer.from(l.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n'))));
  ok(JSON.stringify(sent) === JSON.stringify([day(10), day(5), null]), 'what the lane is told of another computer’s history: the same answer, ordinary lines in their order', sent);

  // The writer asks the same question: what the lists name is what current.md holds.
  const w = await fresh(); journal(w.pair, [line('clock ahead', day(1)), line('clock put right', day(6))]);
  writeFileSync(path.join(w.pair, 'current.md'), `# x\n\n_Machine: ${PLACE} · Saved: ${day(6)}_\n`); await w.save('phone', from(5, day(5)));
  ok((await w.top())[0] === 'phone' && /text of phone/.test(readFileSync(path.join(w.pair, 'current.md'), 'utf8')), 'a clock that ran ahead: the list and current.md name the same save', await w.top());

  const t0 = Date.now(); const bad = [];
  for (const [name, f] of [['backwards', (i) => line('x', new Date(T0 - i * 1000).toISOString(), c(50000 - i))], ['one moment', (i) => line('x', day(0), c(1, `s${i}`))], ['any order', (i) => line('x', new Date(T0 - ((i * 7919) % 40009) * 1000).toISOString(), c(i + 1))]]) { const l = Array.from({ length: 40000 }, (_, i) => f(i)); if (LR.placeLate(l).length !== 40000) bad.push(name); }
  ok(bad.length === 0 && Date.now() - t0 < 4000, '40,000 lines in the wrong order cost no seconds', [bad, Date.now() - t0]);
}
done();
