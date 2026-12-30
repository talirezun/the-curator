#!/usr/bin/env node
/**
 * OFFLINE — v4.26.0 (P3): the agents a started list names, before their first save (must 13), and who saved the plan.
 *
 *   §1 named in the list: the planner may save the plan, a task may be for the builder; both stand in the lists of agents.
 *   §2 nobody else: a bare name, a free word, another computer, a phone's place; and nobody at all after Undo, in a
 *      conflict, with a wrong hash, or in a Team project.
 *   §3 GET …/tasks: `planSaved` and `named`.
 *   §4 project.json with a record is never replaced because it cannot be read.
 *   §5 without the key nothing is added, and an agent's saves leave the record's bytes alone.
 *
 * MUTATIONS proven red (28 December 2026): the named agents not added · added also with a `team` key · added without asking whether the
 * record is in force · the conflict not asked in readOrchestration · the guard in writeProjectMetaField taken out ·
 * planSaved from any plan line instead of this version's. 29 December: writeProjectMetaField as it was (UTF-16, the busy file) ·
 * the small letters of a computer's name not asked · a failed or part read taken for an empty file · no second look at a broken
 * one · the conflict not asked in setOrchestration, in saveSpec, in the overview.
 */
import { chmodSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { makeWorld, counter, STORAGE } from './test-helpers/orchestration-world.mjs';
import { makeList, onRecord, offRecord, orch } from './test-helpers/start-record.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('start-named');
const { WS, DOMAINS } = W;
const view = await import(W.mod('src/brain/orchestration-view.js'));
const MCP = await import(W.mod('mcp/tools/working-state.js'));
const D = 'yoga-studio'; const P = 'yoga-booking';
W.makeDomain(D);
await WS.createProject(D, P, {});
const M = WS.machineId();
const META = path.join(DOMAINS, D, 'state', P, 'project.json');
const put = (o) => writeFileSync(META, `${JSON.stringify({ version: 1, ...o }, null, 2)}\n`);
const started = (r = onRecord(M), o = orch(M), more = {}) => put({ ...more, orchestration: o, started: r });
const plan = (by, review = '-') => `## Goal\nA page.\n\n## Tasks\n- [ ] T-001 Show the classes | status: todo | by: ${by} | review: ${review}\n`;
const save = (scope, base, text, harness = scope) => WS.saveSpec(D, P, { scope, harness, baseVersion: base, text });
const agents = async () => (await WS.listProjectAgents(D, P)).map((a) => a.agent);

section('§5 without the key');
{
  put({ orchestration: orch(M) });
  ok((await agents()).length === 0, 'an ordinary orchestrated project: nobody is added');
  const s = await save('claude-code', 0, plan(`codex/${M}`));
  ok(!s.ok && s.reason === 'invalid-assignee', '…and a builder without a save is refused, as before', s);
  const o = await WS.setOrchestration(D, P, { on: true, orchestrator: `codex/${M}`, expect: 1 });
  ok(!o.ok && o.reason === 'unknown-agent', '…as planner too', o);
}

section('§6 who only checks (one sentence, made by the page and by Setup)');
{
  const { tasksSentence } = await import(W.mod('src/public/next/views/projects/tasks.js')); const { rolesSentence } = await import(W.mod('src/public/next/views/setup/flows/orchestrate.js'));
  const say = async () => { const r = await view.tasksPayload(D, P); const o = r.orchestration; return [tasksSentence(r), rolesSentence(o.agents.find((a) => a.role === 'orchestrator'), o.agents.filter((a) => a.role === 'worker'))]; };
  const old = ['Orchestrated: one agent plans, 2 build.', /plans; .+ and .+ build\.$/]; const now = ['Orchestrated: one agent plans, one builds, one checks.', /plans; Codex builds; Antigravity checks\.$/];
  const is = (g, w) => g[0] === w[0] && w[1].test(g[1]);
  const r0 = onRecord(M);
  started(r0); let g = await say(); ok(is(g, now), 'before their first save', g);
  const at = async (scope, harness) => (await import('../src/brain/working-state.js')).saveWorkingState(D, { project: P, scope, harness, headline: 'x', nowState: 'x' });
  await at('antigravity', 'Antigravity'); await at('codex', 'Codex');
  g = await say(); ok(is(g, now), '…and after it', g);
  put({ orchestration: orch(M) }); g = await say(); ok(is(g, old), 'an old orchestrated project without a task: unchanged', g);
  const s = await save('claude-code', 0, plan(`codex/${M}`, `antigravity/${M}`)); g = await say(); ok(s.ok && is(g, now), 'an old one whose plan has it review and gives it no task: it checks', [s.reason, g]);
  started(r0); const s2 = await save('claude-code', 1, plan(`antigravity/${M}`)); g = await say(); ok(s2.ok && is(g, old), 'the plan gives the checker a task: it builds', [s2.reason, g]);
  for (const f of ['codex', 'antigravity', 'claude-code']) (await import('node:fs')).rmSync(path.join(path.dirname(META), f), { recursive: true, force: true });
}

section('§2 nobody else');
{
  started();
  for (const by of ['codex', 'anything/' + M, 'codex/another-pc-d4d4d4', 'codex/cloud-abc123-web', `opencode/${M}`]) {
    const s = await save('claude-code', 0, plan(by));
    // A name without a computer is no agent at all: the line is not read as a task, so it is given to nobody.
    ok(by === 'codex' ? !s.ok || (s.warnings.length === 1 && Object.values(s.counts).every((n) => n === 0)) : !s.ok && s.reason === 'invalid-assignee', `${by}: refused as builder`, s);
    if (s.ok) { for (const f of ['SPEC.md', 'journal.jsonl']) (await import('node:fs')).rmSync(path.join(path.dirname(META), 'claude-code', M, f)); }
    const o = await WS.setOrchestration(D, P, { on: true, orchestrator: by, expect: 1 });
    ok(!o.ok && o.reason === 'unknown-agent', `${by}: refused as planner`, o);
  }
  const refused = async (what) => {
    ok((await agents()).length === 0, `${what}: names nobody`, await agents());
    const s = await save('claude-code', 0, plan(`codex/${M}`));
    ok(!s.ok, `${what}: no plan for an agent without a save`, s);
    const o = await WS.setOrchestration(D, P, { on: true, orchestrator: `codex/${M}`, expect: 1 });
    ok(!o.ok, `${what}: not as planner either`, o);
  };
  started(offRecord(onRecord(M))); await refused('after Undo');
  started({ ...onRecord(M), hash: 'a'.repeat(64) }); await refused('a wrong hash');
  started({ ...onRecord(M), list: makeList({ builds: ['opencode'], tasks: [{ title: 'x', by: 'opencode' }] }) }); await refused('another list under the hash');
  started(onRecord('cloud-abc123-web')); await refused("a phone's place");
  started(onRecord('Cloud-abc123-web')); await refused("a phone's place written with a capital");
  started({ ...onRecord(M), v: 2 }); await refused('a later format');
  started(onRecord(M), orch(M), { team: { v: 1 } }); await refused('a Team project');
  const e = { by: M, at: '2026-12-28T20:00:00.000Z', state: 'on' };
  started({ v: 1, version: 1, state: 'conflict', of: [{ hash: 'a'.repeat(64), ...e }, { hash: 'b'.repeat(64), ...e }] }); await refused('a conflict');
  const r = await WS.readOrchestration(D, P);
  ok(r.on === false && r.error === 'start-conflict' && /^This project was started on two computers/.test(r.notice) && r.spec === null, 'a conflict reads off, and says why', r);
  const t = await view.tasksPayload(D, P);
  ok(t.on === false && t.error === 'start-conflict' && t.notice === r.notice, '…on the project page too', t);
  const was = readFileSync(META);
  for (const expect of [0, 1]) for (const on of [true, false]) {
    const o = await WS.setOrchestration(D, P, { on, orchestrator: `codex/${M}`, expect });
    ok(!o.ok && o.reason === 'start-conflict' && o.message === r.notice && readFileSync(META).equals(was), `★ Setup's press (on: ${on}, version ${expect}) says why, and changes nothing`, o);
  }
  const s = await MCP.saveSpecHandler({ domain: D, project: P, scope: 'claude-code', harness: 'Claude Code', base_version: 0, text: plan(`codex/${M}`) }, STORAGE);
  ok(!s.ok && s.reason === 'start-conflict' && s.error === r.notice, '★ save_spec says why', s);
  const all = await view.orchestrationOverview({ withBoards: false });
  ok(all.some((x) => x.project === P && !x.on && x.orch.error === 'start-conflict'), '★ the overview has the project, though nobody has saved in it', all);
  const items = await (await import('../src/routes/setup-overview.js')).orchestrateItems(all);
  ok(items.some((x) => x.id === `orchestrate:${D}/${P}` && x.state === 'off' && x.summary.simple === r.notice), '★ Setup’s own list has it too, with the sentence', items);
  const c = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'claude-code' }, null);
  ok(c.ok && !c.orchestration, '…and no agent is told that it plans');
}

section('§1 named in the list, before a save');
{
  started();
  const rows = await WS.listProjectAgents(D, P);
  ok(JSON.stringify(rows.find((a) => a.scope === 'codex')) === JSON.stringify({ agent: `codex/${M}`, scope: 'codex', machine: M, harness: 'codex', model: null, lastSaved: null, headline: null, named: true, inList: 'builds' }) && rows.length === 3, 'three named agents, field by field', rows);
  const record = JSON.stringify(JSON.parse(readFileSync(META, 'utf8')).started);
  const s = await MCP.saveSpecHandler({ domain: D, project: P, scope: 'claude-code', harness: 'Claude Code', base_version: 0, text: plan(`codex/${M}`, `antigravity/${M}`) }, STORAGE);
  ok(s.ok, '★ save_spec by the named planner, a task for the named builder and a review by the named checker', s);
  const c = await MCP.getProjectContextHandler({ domain: D, project: P, scope: 'codex' }, null);
  ok(c.orchestration.role === 'worker' && c.orchestration.your_tasks.length === 1, 'the builder finds its task at its first call', c.orchestration);
  const h = await MCP.saveWorkingStateHandler({ domain: D, project: P, scope: 'codex', harness: 'codex', headline: 'Classes shown', now_state: 'x', tasks: [{ id: 'T-001', state: 'in-progress' }] }, STORAGE);
  ok(h.ok, 'and saves', h);
  const after = await WS.listProjectAgents(D, P);
  ok(after.filter((a) => a.agent === `codex/${M}`).length === 1 && !after.find((a) => a.agent === `codex/${M}`).named, 'after its save it is an ordinary agent, once', after);
  ok(JSON.stringify(JSON.parse(readFileSync(META, 'utf8')).started) === record, "the agents' saves left the record as it was");
  const o = await WS.setOrchestration(D, P, { on: true, orchestrator: `antigravity/${M}`, excluded: [`claude-code/${M}`], expect: 1 });
  ok(o.ok && JSON.stringify(JSON.parse(readFileSync(META, 'utf8')).started) === record, 'Setup may choose a named agent to plan, and keeps the record', o);
  await WS.setOrchestration(D, P, { on: true, orchestrator: `claude-code/${M}`, excluded: [], expect: 2 });
}

section('§3 GET …/tasks');
{
  const t = await view.tasksPayload(D, P);
  const row = (h) => t.orchestration.agents.find((a) => a.harness === h);
  ok(row('antigravity').named === true && row('antigravity').lastSaved === null && !('named' in row('codex')), '`named` on who has not saved yet, and only there', t.orchestration.agents);
  const p = t.planSaved;
  ok(p && Object.keys(p).join() === 'at,harness,scope,computer,changed' && p.at === t.spec.saved && p.harness === 'claude-code' && p.scope === 'claude-code' && p.computer === row('codex').computer && p.changed.join() === 'T-001', '★ planSaved: when, who, where, which tasks', p);
  const two = `${plan(`codex/${M}`, `antigravity/${M}`)}- [ ] T-002 Take a booking | status: todo | by: codex/${M}\n`;
  const s = await save('claude-code', 1, two, 'Codex');
  const q = (await view.tasksPayload(D, P)).planSaved;
  ok(s.ok && q.changed.join() === 'T-002' && q.harness === 'codex' && q.scope === 'claude-code', '★ a task added by another harness under the planner\'s name is seen at once, with who', q);
  const spec = path.join(path.dirname(META), 'claude-code', M, 'SPEC.md');
  const good = readFileSync(spec, 'utf8');
  writeFileSync(spec, good.replace(/^version: 2$/m, 'version: 7'));
  ok(!('planSaved' in await view.tasksPayload(D, P)), 'the line of this version is missing: nothing is said, never an older save');
  writeFileSync(spec, good);
  const journal = path.join(path.dirname(spec), 'journal.jsonl');
  appendFileSync(journal, `${JSON.stringify({ at: new Date().toISOString(), headline: 'x'.repeat(200 * 1024) })}\n`);
  ok((await view.tasksPayload(D, P)).planSaved?.changed.join() === 'T-002', 'also when much was saved after it');
}

section('§4 a file that cannot be read');
{
  const good = readFileSync(META, 'utf8');
  const refuse = async (what) => {
    const was = readFileSync(META);
    for (const [k, f] of [['a reading budget', () => WS.setReadingBudget(D, P, 16384)], ['the knowledge brains', () => WS.setKnowledgeDomains(D, P, [D])]]) {
      const r = await f();
      ok(!r.ok && r.reason === 'config_unreadable' && r.status === 409 && readFileSync(META).equals(was), `★ ${what}: ${k} is refused, not a byte changed`, r);
    }
  };
  writeFileSync(META, good.slice(0, -4)); await refuse('no JSON');
  put({ filler: 'x'.repeat(70 * 1024), started: onRecord(M) }); await refuse('over 64 KB, the record behind what is read');
  writeFileSync(META, '{ broken');
  ok((await WS.setReadingBudget(D, P, 16384)).ok, 'a broken file without a record is replaced, as before');
  if (process.platform !== 'win32' && process.getuid() !== 0) {
    writeFileSync(META, good); chmodSync(META, 0o000);
    const r = await WS.setReadingBudget(D, P, 8192);
    chmodSync(META, 0o600);
    ok(!r.ok && readFileSync(META, 'utf8') === good, 'a file that does not open is not replaced', r);
  }
  for (const [name, bytes] of [['UTF-16', Buffer.from('\uFEFF' + good, 'utf16le')], ['UTF-16, the other way round', Buffer.from('\uFEFF' + good, 'utf16le').swap16()],
    ['UTF-16 without a record', Buffer.from('\uFEFF{"readingBudgetBytes":8192}', 'utf16le')], ['UTF-16 with a team', Buffer.from('\uFEFF{"team":{"v":1}}', 'utf16le')]]) { writeFileSync(META, bytes); await refuse(name); }
  writeFileSync(META, good.slice(0, good.indexOf('"started"'))); ok(!readFileSync(META, 'utf8').includes('started'), '(cut off before the record)'); await refuse('cut off before the record');
  put({ filler: 'x'.repeat(70 * 1024) }); await refuse('over 64 KB, without a record');
  {
    // The first look at the file fails, or gives only a part of it; the next one would work.
    const real = { stat: fsp.stat, readFile: fsp.readFile };
    const plain = `${JSON.stringify({ version: 1, knowledgeDomains: [D], formerNames: ['yoga-old'] }, null, 2)}\n`;
    const busy = () => Promise.reject(Object.assign(new Error('busy'), { code: 'EBUSY' }));
    for (const [what, text] of [['with a record', good], ['without one', plain]]) for (const [how, call, first] of [
      ['stat fails', 'stat', busy], ['the read fails', 'readFile', busy],
      ['a part is read', 'readFile', async () => Buffer.from(text).subarray(0, 20)], ['nothing is read', 'readFile', async () => Buffer.alloc(0)],
    ]) {
      writeFileSync(META, text); let n = 0;
      fsp[call] = (f, ...a) => (String(f) === META && !n++ ? first() : real[call](f, ...a)); syncBuiltinESMExports();
      let r; try { r = await WS.setReadingBudget(D, P, 8192); } finally { fsp[call] = real[call]; syncBuiltinESMExports(); }
      ok(n > 0 && !r.ok && r.reason === 'config_unreadable' && readFileSync(META, 'utf8') === text, `★ ${how} once, ${what}: refused, not a byte changed`, r);
    }
    // Another program is just writing it: a part stands there, and a moment later the whole.
    writeFileSync(META, '{ "version": 1,'); setTimeout(() => writeFileSync(META, good), 40);
    const r = await WS.setReadingBudget(D, P, 8192); const now = JSON.parse(readFileSync(META, 'utf8'));
    ok(r.ok && now.started?.state === 'on' && !!now.orchestration && now.readingBudgetBytes === 8192, '★ caught while it is being written: the whole file is taken', [r, Object.keys(now)]);
  }
  writeFileSync(META, Buffer.alloc(64));
  ok((await WS.setReadingBudget(D, P, 16384)).ok, 'only zeros, as a power cut leaves it: nothing to keep, replaced');
  {
    // Another program holds the file for one moment: the first try to open it, then the first to read it, fails.
    for (const call of ['open', 'readFile']) {
      writeFileSync(META, good); const real = fsp[call]; let failed = 0;
      fsp[call] = (f, ...a) => (String(f) === META && !failed++ ? Promise.reject(Object.assign(new Error('busy'), { code: 'EBUSY' })) : real(f, ...a)); syncBuiltinESMExports();
      let r; try { r = await WS.setReadingBudget(D, P, 8192); } finally { fsp[call] = real; syncBuiltinESMExports(); }
      const now = JSON.parse(readFileSync(META, 'utf8'));
      ok(now.started && now.started.state === 'on' && !!now.orchestration && (r.ok || r.reason === 'config_unreadable'), `★ ${call} fails for a moment: the record and the rest stay`, [r, Object.keys(now), failed]);
    }
  }
  writeFileSync(META, good);
  const r = await WS.setReadingBudget(D, P, 8192);
  ok(r.ok && JSON.parse(readFileSync(META, 'utf8')).started.state === 'on', 'readable again: the write goes through and keeps the record', r);
}
done('test-start-named-agents');
