#!/usr/bin/env node
/**
 * test-plan-unreadable.js: readOrchestration (src/brain/working-state.js) when the file of the plan cannot be read.
 * It says so. It never answers with an older plan as if that were today's: an agent would work on tasks that are given to
 * somebody else now.
 *
 *   §1  the planner's plan cannot be opened, or opens and is no plan
 *   §2  the plan that was carried forward from the planner before
 *   §3  what it is for: an agent's context, saving a plan, the gate for Claude & ChatGPT
 *   §4  an ordinary read is what it was
 *   §4b found in the audit: one planner alone, two files that cannot be read, a record without its time
 *   §5  the save history of a place that holds only saves from the server is read from its end
 *
 * The app's real writer makes every plan. Offline, invented data.
 */
import { existsSync, readFileSync, writeFileSync, rmSync, mkdirSync, chmodSync } from 'node:fs';
import path from 'node:path';
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { makeWorld, counter, STORAGE } from './test-helpers/orchestration-world.mjs';
let lockedOut = null;   // a file that does not open while somebody writes to the domain
let read = 0; const isHistory = (f) => String(f).endsWith('journal.jsonl');   // counted: the bytes that are read of save histories
{ const { open, readFile } = fsp; fsp.open = async (f, ...a) => { const h = await open(f, ...a); if (isHistory(f)) { const r = h.read.bind(h); h.read = async (...x) => { const g = await r(...x); read += g.bytesRead; return g; }; } return h; }; fsp.readFile = async (f, ...a) => { if (lockedOut && String(f) === lockedOut && existsSync(path.join(DOMAINS, 'work', '.write-lock'))) throw Object.assign(new Error('busy'), { code: 'EBUSY' }); const t = await readFile(f, ...a); if (isHistory(f)) read += Buffer.byteLength(t); return t; }; syncBuiltinESMExports(); }
const { ok, section, done } = counter();
const W = await makeWorld('plan-unreadable'); const { WS, DOMAINS } = W; W.makeDomain('work'); const M = WS.machineId();
const SCOPES = ['one', 'two', 'three']; const agent = (s) => `${s}/${M}`; let n = 0;
/** A project whose plan was made by `planners` in turn: each saved one version with a task of its own. The last one plans now. */
async function project(planners, { last = true } = {}) {
  const p = `p${++n}`; await WS.createProject('work', p, {}); const fileOf = (s) => path.join(DOMAINS, 'work', 'state', p, s, M, 'SPEC.md');
  for (const s of SCOPES) await WS.saveWorkingState('work', { project: p, scope: s, headline: 'start', nowState: 'x', harness: 'codex' });
  for (const [i, s] of planners.entries()) {
    const r = await WS.setOrchestration('work', p, { on: true, orchestrator: agent(s), excluded: [], expect: i }); if (!r.ok) throw new Error(JSON.stringify(r));
    if (i === planners.length - 1 && !last) break;
    const now = await WS.readOrchestration('work', p); const before = now.spec ? now.spec.text.split('\n').filter((l) => /^- .*T-/.test(l)) : [];
    const sp = await WS.saveSpec('work', p, { scope: s, harness: 'codex', baseVersion: now.spec ? now.spec.version : 0, text: `# Plan of ${s}\n\n## Tasks\n${[...before, `- [ ] T-00${i + 1} made by ${s} | status: todo | by: ${agent('one')}`].join('\n')}\n` }); if (!sp.ok) throw new Error(JSON.stringify(sp));
  }
  return { p, fileOf, read: () => WS.readOrchestration('work', p) };
}
/** Ways a file cannot be read just now, or is no plan; `folder` stands for a file that cannot be opened, on every system and for every user. */
const BREAK = { folder: (f) => { rmSync(f); mkdirSync(f); }, empty: (f) => writeFileSync(f, ''), 'without its head': (f) => writeFileSync(f, readFileSync(f, 'utf8').replace(/^---[\s\S]*?\n---\n/, '')), 'cut in its head': (f) => writeFileSync(f, readFileSync(f, 'utf8').slice(0, 25)), 'of a newer app': (f) => writeFileSync(f, readFileSync(f, 'utf8').replace(/curator-spec: \d+/, 'curator-spec: 99').replace(/version: \d+/, 'version: x')) };

if (process.platform !== 'win32' && process.getuid() !== 0) BREAK.locked = (f) => chmodSync(f, 0);

section('§1 the planner’s own file');
for (const [how, harm] of Object.entries(BREAK)) {
  const w = await project(['one', 'two']); const good = await w.read(); harm(w.fileOf('two')); const r = await w.read();
  ok(good.error === null && good.spec.version === 2 && r.ok === true && r.on === true && r.spec === null && r.error === 'spec-unreadable' && /two/.test(r.notice) && !/carried forward/.test(r.notice) && r.orchestrator === agent('two'), `${how}: said, with the file; no plan is shown, and it is not “off”`, { error: r.error, spec: r.spec && r.spec.agent, notice: r.notice });
}
{
  const w = await project(['one']); BREAK.folder(w.fileOf('one')); const r = await w.read(); ok(r.spec === null && r.error === 'spec-unreadable', 'the only plan there is cannot be opened: that is not “no plan yet”', r.error);
}

section('§2 the plan carried forward');
{
  const w = await project(['one', 'two', 'three'], { last: false }); const good = await w.read(); ok(good.spec.inherited === true && good.spec.agent === agent('two') && good.error === null, 'the new planner has saved none: the plan of the one before, as today', good.notice);
  BREAK.folder(w.fileOf('two')); const r = await w.read(); ok(r.spec === null && r.error === 'spec-unreadable' && /two/.test(r.notice), 'THAT ONE CANNOT BE READ: the one before it is older still, and is not taken', { spec: r.spec && r.spec.agent });
  const v = await project(['one', 'two', 'three'], { last: false }); BREAK['cut in its head'](v.fileOf('two')); ok((await v.read()).error === 'spec-unreadable', 'nor when it opens and is no plan');
}

section('§3 who asks');
{
  const w = await project(['one', 'two']); BREAK.folder(w.fileOf('two')); const { getProjectContextHandler } = await import('../mcp/tools/working-state.js'); const c = await getProjectContextHandler({ domain: 'work', project: w.p, scope: 'one' }, { ...STORAGE, getBase: () => DOMAINS, listDomains: async () => ['work'] }); const t = JSON.stringify(c);
  ok(c.ok === true && !t.includes('made by one') && /cannot be read now/.test(t), 'an agent’s context: the sentence, and no task of the older plan', t.slice(0, 300));
  const v = await project(['one', 'two']); BREAK.empty(v.fileOf('two')); const s = await WS.saveSpec('work', v.p, { scope: 'two', harness: 'codex', baseVersion: 1, text: '# x\n\n## Tasks\n- T-001 | x | todo | by: a/b\n' });
  ok(s.ok === false && s.reason === 'spec-unreadable' && readFileSync(v.fileOf('two'), 'utf8') === '', 'NOTHING IS WRITTEN OVER IT: the planner would build on the older plan', s);
  for (const [how, planners] of [['folder', ['one', 'two']], ['empty', ['one', 'two']], ['without its head', ['one']]]) {
    const u = await project(planners); BREAK[how](u.fileOf(planners.at(-1))); const h = await WS.saveWorkingState('work', { project: u.p, scope: 'one', headline: 'h', nowState: 'x', harness: 'codex', tasks: [{ id: 'T-001', state: 'in-progress' }] });
    ok(h.ok === true && h.taskReport.length === 1 && /cannot be read right now/.test(h.taskReport[0]) && /handoff is saved/.test(h.taskReport[0]) && !/not in the Spec|not yours/.test(h.taskReport[0]), `${how}, ${planners.length} planner(s): a save with a task report is told that the plan cannot be read and that the save stands, never that its task is not in the plan`, h.taskReport);
  }
  for (const scope of ['one', 'two']) { const x = await getProjectContextHandler({ domain: 'work', project: w.p, scope }, { ...STORAGE, getBase: () => DOMAINS, listDomains: async () => ['work'] }); const o = x.orchestration; const all = JSON.stringify(x);
    ok(o.spec.unreadable === true && !('present' in o.spec) && !('your_tasks' in o) && !(o.agents || []).some((g) => 'tasks' in g) && /CANNOT BE READ/.test(all) && /Saving your handoff works/.test(all) && !/No Spec has been saved|You have 0/.test(all), `the context of ${scope}: no field and no sentence says “no plan” or “no tasks”`, [o, x.report]); }
  { const bare = await project(['one']); writeFileSync(path.join(path.dirname(bare.fileOf('one')), 'journal.jsonl'), ''); BREAK.folder(bare.fileOf('one')); const past = await WS.readPlanAt('work', bare.p, Date.now()); ok(past.known === false && past.reason === 'spec-unreadable', 'the board of an earlier time: “cannot be read”, not `no-plan`', past.reason); }
  { const late = await project(['one', 'two', 'three'], { last: false }); lockedOut = late.fileOf('two'); const z = await WS.saveSpec('work', late.p, { scope: 'three', harness: 'codex', baseVersion: 1, text: `# x\n\n## Tasks\n- [ ] T-001 y | status: todo | by: ${agent('one')}\n` }); lockedOut = null; ok(z.ok === false && z.reason === 'spec-unreadable' && !existsSync(late.fileOf('three')), 'IT STOPS OPENING between the first look and the lock: nothing is built on the older plan', z); }
  let G = null; try { G = await import('../src/brain/cloud-home-gate.js'); } catch { /* not there yet */ }
  if (G) { writeFileSync(path.join(DOMAINS, 'work', 'CLAUDE.md'), '# work\n'); const y = await project(['one', 'two']); BREAK['without its head'](y.fileOf('two')); const l = await G.handoffProjects({ server: 'curator-abc123', ticked: ['work'] }); ok(!l.some((x) => x.project === y.p) && l.unread.some((x) => x.where === `work/${y.p}`), 'no note of Claude & ChatGPT is let in by the older plan, and the list says that it is not whole', l.unread);
    const m = await G.mayMake({ tool: 'save_working_state', brain: 'home:work', project: y.p, scope: 'claude', tasks: [] }, { server: 'curator-abc123', ticked: ['work'], known: async () => false }); ok(m.state === 'stop' && m.why === 'project-unreadable', 'a note for it waits (`stop`): it is no verdict that nobody asks about again', m); }
}

section('§4 what stays');
{
  const keys = ['ok', 'on', 'source', 'orchestrator', 'excluded', 'since', 'by', 'version', 'error', 'notice', 'warnings', 'spec'];
  const none = await project(['one'], { last: false }); const r0 = await none.read(); ok(r0.spec === null && r0.error === null && r0.notice === null && JSON.stringify(Object.keys(r0)) === JSON.stringify(keys), 'no plan yet: no error, the same fields in the same order', Object.keys(r0));
  const own = await project(['one', 'two']); BREAK.folder(own.fileOf('one')); const r1 = await own.read(); ok(r1.error === null && r1.spec.agent === agent('two') && !r1.spec.inherited, 'an OLD plan that cannot be read does not matter while the planner’s own is good', r1.error);
  const alone = await project(['one']); BREAK['without its head'](alone.fileOf('one')); const r2 = await alone.read(); ok(r2.error === null && r2.spec !== null && r2.spec.parsed.ok === false && r2.spec.agent === agent('one'), 'a damaged one with no older plan beside it: shown as damaged, as before', { error: r2.error });
  const off = await project(['one']); BREAK.folder(off.fileOf('one')); await WS.setOrchestration('work', off.p, { on: false, expect: 1 }); const r3 = await off.read(); ok(r3.on === false && r3.error === null, 'switched off: nobody asks for a plan', r3.error);
}
section('§4b found in the audit');
{
  const spec = `# x\n\n## Tasks\n- [ ] T-001 y | status: todo | by: ${agent('one')}\n`; const save = (w, s, baseVersion) => WS.saveSpec('work', w.p, { scope: s, harness: 'codex', baseVersion, text: spec });
  for (const how of ['empty', 'without its head', 'cut in its head']) {
    const w = await project(['one']); BREAK[how](w.fileOf('one')); const was = readFileSync(w.fileOf('one'), 'utf8'); const r = await save(w, 'one', 0);
    ok(r.ok === false && r.reason === 'spec-unreadable' && r.message.includes(`state/${w.p}/one/${M}/SPEC.md`) && readFileSync(w.fileOf('one'), 'utf8') === was, `ONE PLANNER ALONE, ${how}: nothing is written over it, and it is said where it lies`, r);
    rmSync(w.fileOf('one')); const next = await save(w, 'one', 0); ok(next.ok === true, 'moved away: the plan is saved', next);
  }
  { const w = await project(['one']); writeFileSync(w.fileOf('one'), readFileSync(w.fileOf('one'), 'utf8').replace(/^version: .*\n/m, '')); const was = readFileSync(w.fileOf('one'), 'utf8'); const r = await save(w, 'one', 0); ok(r.reason === 'spec-unreadable' && readFileSync(w.fileOf('one'), 'utf8') === was, 'one that lost only its version is not written over either', r); }
  let G = null; try { G = await import('../src/brain/cloud-home-gate.js'); } catch { /* not there yet */ }
  for (const how of ['folder', 'empty', 'without its head']) {
    const w = await project(['two', 'one']); BREAK['without its head'](w.fileOf('one')); BREAK[how](w.fileOf('two')); const r = await w.read(); ok(r.error === 'spec-unreadable' && r.spec === null && /two/.test(r.notice), `the planner’s plan is damaged AND the one before is ${how}: nobody can say which one holds`, [r.error, r.notice]);
    if (G) { const m = await G.mayMake({ tool: 'save_working_state', brain: 'home:work', project: w.p, scope: 'claude', tasks: [{ id: 'T-001' }] }, { server: 'curator-abc123', ticked: ['work'], known: async () => false }); ok(m.state === 'stop' && m.why === 'project-unreadable', '…and a note with a task waits', m); }
  }
  const w = await project(['one', 'two']); const choose = await WS.setOrchestration('work', w.p, { on: true, orchestrator: agent('one'), excluded: [], expect: 2 }); BREAK.folder(w.fileOf('two')); const meta = path.join(DOMAINS, 'work', 'state', w.p, 'project.json'); const o = JSON.parse(readFileSync(meta, 'utf8')); delete o.orchestration.since; writeFileSync(meta, JSON.stringify(o));
  const r = await w.read(); ok(choose.ok && r.error === 'spec-unreadable' && r.spec === null, 'CHOSEN AGAIN, and the record does not say since when: the older plan is not taken for today’s', [choose.reason, r.error, r.spec && r.spec.version]);
}
section('§5 a place that holds only saves from the server');
{
  // Started on the phone: only there are such saves handoffs (elsewhere they are ideas, and no list for an agent has them; test-cloud-ideas.js).
  writeFileSync(path.join(DOMAINS, 'work', 'CLAUDE.md'), '---\ncloud_brain: a1b2c3d4\n---\n# work\n');
  const PLACE = 'cloud-abc123-web', T0 = Date.parse('2026-12-01T10:00:00Z'), iso = (m) => new Date(T0 + m * 60000).toISOString();
  const jOf = (p, m = PLACE) => path.join(DOMAINS, 'work', 'state', p, 'claude', m, 'journal.jsonl');
  const save = async (p, n, min, more = {}) => { const r = await WS.saveWorkingState('work', { project: p, scope: 'claude', machine: PLACE, harness: 'Claude', headline: `note ${n}`, nowState: 'x', replace: true, ...more }, { server: 'curator-abc123', n, savedAt: iso(min) }); if (!r.ok) throw new Error(r.message); };
  /** How many bytes of save histories a call reads. */
  const bytes = async (fn) => { read = 0; const v = await fn(); return [read, v]; };
  const project = async (count, { ordinary = false } = {}) => {
    const p = `h${++n}`; await WS.createProject('work', p, {}); await save(p, 1, 1); await save(p, 2, 2);
    // The app's own second line, again and again: only its time and its number change.
    const [first, line] = readFileSync(jOf(p), 'utf8').trim().split('\n'); const all = [first];
    for (let i = 2; i <= count; i++) { const o = JSON.parse(line); o.at = iso(i); o.headline = `note ${i}`; if (ordinary) { delete o.cloud; o.pad = 'x'.repeat(60); } else o.cloud.n = i; all.push(JSON.stringify(o)); }
    writeFileSync(jOf(p), `${all.join('\n')}\n`); return p;
  };
  const p = await project(3000), o = await project(3000, { ordinary: true }); const lists = async (q) => (await bytes(() => WS.listWorkingScopes('work', { project: q })));
  await save(p, 3001, 4000); const [a, la] = await lists(p), [b] = await lists(o); const text = JSON.stringify(la);
  ok(text.includes('note 3001') && a <= b, `3,000 saves from the server: THE LIST READS THE END ONLY, ${a} bytes, no more than beside a computer’s own saves (${b})`, [a, b]);
  const named = async (q) => { const l = await WS.listWorkingScopes('work', { project: q }); return l.scopes[0].headline; }; const good = readFileSync(jOf(p), 'utf8'), last = good.trimEnd().split('\n').pop(); const seen = [];
  for (const bend of [(x) => { for (const k of Object.keys(x)) if (!(k in JSON.parse(readFileSync(jOf(o), 'utf8').split('\n')[5])) && k !== 'cloud') delete x[k]; }, ...[true, 0, -1, 'x', 1e9].map((v) => (x) => { for (const k of Object.keys(x)) if (Number.isSafeInteger(x[k]) && x[k] > 1e5) x[k] = v; })]) { const x = JSON.parse(last); bend(x); const late = { ...x, at: iso(3), headline: 'late', cloud: { ...x.cloud, n: 9999 } }; writeFileSync(jOf(p), `${good.trimEnd().split('\n').slice(0, -1).join('\n')}\n${JSON.stringify(x)}\n${Array.from({ length: 80 }, (_, i) => JSON.stringify({ ...late, cloud: { ...late.cloud, n: 9000 + i } })).join('\n')}\n`); seen.push(await named(p)); }
  writeFileSync(jOf(p), good); ok(seen.every((x) => x === 'note 3001'), 'A MARK THAT IS MISSING OR WRONG COSTS TIME, never the right answer', seen);
  {
    const { mergeLineRecords } = await import('../src/brain/sync-records.js'); const q = 'merged'; await WS.createProject('work', q, {}); await save(q, 1, 1); const base = readFileSync(jOf(q)); await save(q, 200, 9000); const ours = readFileSync(jOf(q)); writeFileSync(jOf(q), base); rmSync(path.join(path.dirname(jOf(q)), 'current.md')); for (let i = 2; i < 90; i++) await save(q, i, 10 + i); const theirs = readFileSync(jOf(q)); writeFileSync(jOf(q), mergeLineRecords(base, ours, theirs));
    const l = await named(q); ok(l === 'note 200', 'TWO COMPUTERS made saves of one server, and a backup joined the two histories: a line that was the newest there is not the newest here', l);
    const lines = () => readFileSync(jOf('merged', M), 'utf8').trim().split('\n').map((x) => JSON.parse(x)); await WS.saveWorkingState('work', { project: 'merged', scope: 'claude', headline: 'own', nowState: 'x', harness: 'codex' }); const keys = Object.keys(lines()[0]); const first = Object.keys(JSON.parse(theirs.toString('utf8').split('\n')[1])).filter((k) => !keys.includes(k)); ok(first.length === 2 && first[0] === 'cloud', 'an ordinary save writes what it always wrote: only a line with `cloud` has the new word', [keys, first]);
  }
  {
    // A Windows computer whose old backup wrote its line ends, then a Mac: the places move back by one byte a line, and the newer save fills exactly that gap.
    const { mergeLineRecords } = await import('../src/brain/sync-records.js'); const q = await project(400); const lf = (t) => t.replace(/\r\n/g, '\n'); const base = readFileSync(jOf(q), 'utf8'); const cur = path.join(path.dirname(jOf(q)), 'current.md'); const text = readFileSync(cur);
    writeFileSync(jOf(q), base.replace(/\n/g, '\r\n')); for (let i = 0; i < 90; i++) await save(q, 401 + i, 3 + i / 100); await save(q, 495, 7000); const windows = lf(readFileSync(jOf(q), 'utf8'));
    writeFileSync(jOf(q), base); writeFileSync(cur, text); await save(q, 500, 9000); const line = readFileSync(jOf(q), 'utf8').slice(base.length); const mac = base + line.replace('"note 500', `"note 500${'z'.repeat(400 - line.length)}`);
    writeFileSync(jOf(q), mergeLineRecords(Buffer.from(base), Buffer.from(mac), Buffer.from(windows))); const l = await named(q); const h = await WS.listProjectSaves('work', { project: q, tailBytes: 9000 }).catch(() => null);
    ok(mac.length - base.length === 400 && String(l).startsWith('note 500'), 'LINE ENDS CHANGED: the place in the mark fits by chance, and the newest save is still named', [mac.length - base.length, String(l).slice(0, 12), h && h.saves && String(h.saves[0].headline).slice(0, 12)]);
  }
  const wide = { tasks: Array.from({ length: 20 }, (_, i) => ({ id: `T-${String(i + 1).padStart(3, '0')}`, state: 'in-progress', note: 'y'.repeat(150) })) };
  for (let i = 0; i < 6; i++) await save(p, 3002 + i, 10 + i, wide); const [d, ld] = await lists(p); ok(JSON.stringify(ld).includes('note 3001') && !JSON.stringify(ld).includes('note 3007'), 'then six LATE ones, longer than the end that is read: the newest is still found, by reading more', [d]);
  let seed = 5; const rnd = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; }; const wrong = [];
  for (let h = 0; h < 8; h++) { const q = `r${h}`; await WS.createProject('work', q, {}); let top = [-1, 0]; for (let i = 1; i <= 24; i++) { const min = rnd(3) ? i * 100 : rnd(2400); await save(q, i, min, rnd(2) ? wide : {}); if (min > top[0] || (min === top[0] && i > top[1])) top = [min, i]; if (i % 6 === 0) { const l = JSON.stringify(await WS.listWorkingScopes('work', { project: q })); if (!new RegExp(`"note ${top[1]}"`).test(l)) wrong.push([h, i, top]); } } }
  ok(!wrong.length, 'by chance, late ones and long ones mixed: the list names the one that a dumb count names', wrong.slice(0, 3));
}
done('plan unreadable');
