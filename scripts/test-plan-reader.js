#!/usr/bin/env node
/**
 * OFFLINE — v4.21.1 (owner findings P9, P10): THE WHOLE PLAN, TO READ, and its
 * part of what agents read at the start. By execution, on the real store, the
 * real routes and the real get_project_context handler:
 *
 *   §1 GET …/plan: the whole file without its front matter, every section in
 *      order; off without orchestration; the two names of the address are all it
 *      uses; nothing is written
 *   §2 a missing, damaged, newer or oversized SPEC.md: never an error page
 *   §3 the start: the plan is a named part, the parts add up to the real reply,
 *      what one agent gets on top is measured; without orchestration no field more
 *   §4 a Team project: the planner's computer has the whole file, the other
 *      person's only what already reached it, said as theirs; no private section
 *   §5 the reader: escaped, read only, one reader for both pages
 */
import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter, ROOT } from './test-helpers/orchestration-world.mjs';
import { anaAndBen, fingerprint } from './test-helpers/team-world.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('plan-reader');
const { WS, DOMAINS } = W;
const router = (await import(W.mod('src/routes/memory.js'))).default;
async function get(p, params, query = {}) {
  const r = router.stack.find((l) => l.route && l.route.path === p && l.route.methods.get);
  let status = 200; let body;
  const res = { status(c) { status = c; return res; }, json(b) { body = b; return res; } };
  await r.route.stack[r.route.stack.length - 1].handle({ params, query, body: {} }, res, (e) => { throw e || new Error('next'); });
  return { status, body };
}
const plan = (project, domain = 'work', q) => get('/:domain/:project/plan', { domain, project }, q);
const start = async (project, domain = 'work') => (await get('/:domain/:project/session-start', { domain, project })).body;
W.makeDomain('work');
const M = WS.machineId();
for (const p of ['app', 'plain']) {
  await WS.createProject('work', p, {});
  for (const sc of ['claude-code', 'codex']) await WS.saveWorkingState('work', { project: p, scope: sc, headline: `start ${sc}`, nowState: 'Ready.', harness: sc, ...(p === 'app' && sc === 'claude-code' ? { tasks: [{ id: 'T-001', state: 'in-progress' }] } : {}) });
}
await WS.setOrchestration('work', 'app', { on: true, orchestrator: `claude-code/${M}`, excluded: [], expect: 0 });

section('§1 the whole file');
{
  const none = await plan('app');
  ok(none.status === 200 && none.body.on === true && none.body.present === false && /^Claude/.test(none.body.by), 'on, nothing written yet: who will write it', none.body);
  const BODY = `# Spec: Search\n\n## Goal\n\nShip **search**.\n\n## Decisions\n\n- Keep the old names.\n\n## Tasks\n\n- [ ] T-001 Index | status: in-progress | by: codex/${M}\n\n## Review of T-001\n\nREVIEWWORDS\n\n## Brief for T-001\n\nBRIEFWORDS\n\n## Changelog\n\n- CHANGEWORDS\n`;
  const s = await WS.saveSpec('work', 'app', { scope: 'claude-code', baseVersion: 0, text: BODY });
  ok(s.ok, 'the agent that plans saves it', s);
  const before = fingerprint(DOMAINS);
  const r = await plan('app');
  ok(r.status === 200 && r.body.whole === true && r.body.text === BODY.trim(), 'every section, in order, word for word', r.body.text);
  ok(!/curator-spec|^---/.test(r.body.text) && r.body.version === 1 && r.body.saved === s.saved && r.body.from === null && r.body.here === true, 'no front matter in the text; version and time are fields', r.body);
  ok(JSON.stringify((await plan('app', 'work', { path: '/etc/passwd', agent: `codex/${M}`, file: 'project.json' })).body) === JSON.stringify(r.body), 'nothing else in the address changes what is read');
  const bad = await plan('../app'); const nod = await plan('app', 'nowhere');
  ok(bad.status === 400 && bad.body.ok === false && nod.status === 404, 'the same guards as GET …/tasks', [bad.status, nod.status]);
  ok(JSON.stringify((await plan('plain')).body) === '{"ok":true,"on":false}', 'no agent plans: { on: false }');
  ok(fingerprint(DOMAINS) === before, 'reading writes nothing');
}

section('§3 the start');
{
  const { getProjectContextHandler } = await import(W.mod('mcp/tools/working-state.js'));
  const size = (o) => Buffer.byteLength(JSON.stringify(o), 'utf8');
  await WS.saveSpec('work', 'app', { scope: 'claude-code', baseVersion: 1, text: readSpec().replace(/^---[\s\S]*?\n---\n/, '') });
  const real = await getProjectContextHandler({ domain: 'work', project: 'app' }, null);
  const r = await start('app');
  const part = r.layers.find((l) => l.key === 'plan');
  ok(r.layers.map((l) => l.key).join() === 'framing,brief,plan,handoff,journal,index,readFirst' && r.meter.layers[2].key === 'plan', 'the plan is a part of its own, after the brief', r.layers);
  ok(part.bytes === size(real.orchestration) && part.bytes > Buffer.byteLength(real.orchestration.spec.text), 'it is what the real reply carries about the plan', [part.bytes, size(real.orchestration)]);
  ok(r.layers.reduce((n, l) => n + l.bytes, 0) === r.bytes.mcp && r.bytes.mcp === Buffer.byteLength(JSON.stringify(real, null, 2)), 'the parts add up to the real reply');
  const as = async (scope) => (await getProjectContextHandler({ domain: 'work', project: 'app', scope }, null)).orchestration;
  const worker = await as('codex'); const planner = await as('claude-code');
  const own = r.tiers.plan.ownPart;
  ok(worker.your_tasks.length === 1 && worker.your_tasks[0].handoff && own.builder.bytes === size(worker) - part.bytes && own.builder.bytes > 200, 'a builder’s own tasks and their handoffs come on top, measured', own);
  ok(planner.agents.length === 2 && own.planner.bytes === size(planner) - part.bytes, 'the planner’s list of agents too', own);
  const p = await start('plain');
  ok(!('plan' in p.tiers) && p.layers.length === 6 && p.meter.layers.length === 6 && !/"plan"/.test(JSON.stringify(p)), 'no agent plans: no field more than before', p.layers.map((l) => l.key));
}
function specFile() { return path.join(DOMAINS, 'work', 'state', 'app', 'claude-code', M, 'SPEC.md'); }
function readSpec() { return readFileSync(specFile(), 'utf8'); }

const PV = await import(W.mod('src/public/next/views/projects/plan-view.js'));
section('§2 a file that is not as it should be');
{
  const keep = readSpec();
  const cases = [
    ['no front matter', '## Goal\n\nHalf a file', (b) => b.error === 'unreadable' && b.text.includes('Half a file'), /cannot read this file as a plan/],
    ['a newer format', keep.replace('curator-spec: 1', 'curator-spec: 9'), (b) => b.error === 'newer' && b.text.includes('REVIEWWORDS'), /newer version of The Curator/],
    ['far too long', keep + 'x'.repeat(200 * 1024), (b) => b.cut === true && b.text.length < 70 * 1024 && b.bytes > 200 * 1024, /too long to show in full/],
    ['not text', Buffer.from([0, 255, 254, 10, 45, 45, 45]), (b) => typeof b.text === 'string', /The plan/],
    ['empty', '', (b) => b.text === '', /The file is empty/],
  ];
  for (const [name, bytes, check, says] of cases) {
    writeFileSync(specFile(), bytes);
    const r = await plan('app'); const t = await get('/:domain/:project/tasks', { domain: 'work', project: 'app' }); const s = await start('app');
    const d = PV.planReader(r.body, { md: (x) => x });
    ok(r.status === 200 && r.body.present === true && check(r.body) && t.status === 200 && s.ok === true && says.test(d.title + d.body), name + ': read, said, and both pages stand', { ...r.body, text: String(r.body.text).slice(0, 80) });
  }
  rmSync(specFile()); mkdirSync(specFile());
  ok((await plan('app')).body.present === false, 'a folder of that name: nothing written yet');
  rmSync(specFile(), { recursive: true });
  ok((await plan('app')).body.present === false, 'missing: nothing written yet');
  writeFileSync(specFile(), keep);
}

section('§5 the reader');
{
  const base = { ok: true, on: true, present: true, whole: true, version: 3, saved: '2026-12-21T08:00:00Z', by: 'Claude Code · MacBook Pro', from: null, text: 'TEXT' };
  const now = Date.parse('2026-12-21T10:00:00Z');
  const simple = PV.planReader(base, { now, md: (x) => x }); const pro = PV.planReader(base, { now, pro: true, md: (x) => x });
  ok(simple.title === 'The plan · version 3' && simple.line === 'Written by Claude Code, saved 2 hr ago. Only the agent that plans changes it.' && simple.kicker === 'plan' && pro.kicker === 'SPEC.md' && pro.body === simple.body, 'version, writer and time are in the head; one text for Simple and Pro', simple);
  ok(!/<button|<input|<textarea|contenteditable/.test(simple.body) && !simple.footer, 'nothing to edit');
  const evil = '<img src=x onerror=alert(1)>';
  const e = PV.planReader({ ...base, by: evil, from: { name: evil, agent: evil, asOf: null }, whole: false, text: evil }, { now });
  ok(!/<img/.test(e.body), 'text and names are escaped', e.body);
  ok(/aria-busy/.test(PV.planReader(null).body) && /could not be read/.test(PV.planReader({ ok: false }).body) && /No agent plans/.test(PV.planReader({ ok: true, on: false }).body), 'reading, failed and off each say so');
  const wire = readFileSync(path.join(ROOT, 'src/public/next/views/projects/read-wire.js'), 'utf8'); const mem = readFileSync(path.join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  ok([wire, mem].every((s) => /planReader\([^\n]*md: renderMarkdown/.test(s)), 'both pages open the one reader, through shared/markdown.js');
}

section('§4 a Team project');
{
  const T = await anaAndBen('plan-reader-team');
  const { ana, ben, A, B } = T;
  const sp = await T.spec(`# Spec: Search\n\n## Goal\nTEAMGOAL fast\n\n## Decisions\n- TEAMDECISION\n\n## Tasks\n- [ ] T-001 Index | status: todo | by: ${A.codex}\n- [ ] T-009 TEAMTITLE | status: todo | by: @ben-demo | note: TEAMNOTE\n\n## Changelog\nPRIVATECHANGES by claude-code/${ana.machine}\n\n## Brief for T-009\nPRIVATEBRIEF\n`);
  ok(sp.ok, 'Ana’s agent plans', sp);
  await T.W.round();
  const mine = await T.W.on(ana, () => plan(A.p, A.d));
  ok(mine.body.whole === true && mine.body.from === null && /PRIVATECHANGES[\s\S]*PRIVATEBRIEF/.test(mine.body.text), 'Ana, who plans: her whole file', mine.body);
  const before = [JSON.stringify(T.W.hub), fingerprint(ben.dom), fingerprint(ben.ud)].join();
  const theirs = await T.W.on(ben, () => plan(B.p, B.d));
  const b = theirs.body;
  ok(b.whole === false && b.from && b.from.name === 'Ana Kos' && /TEAMGOAL[\s\S]*TEAMDECISION[\s\S]*T-001 Index \(Ana Kos\)[\s\S]*T-009 TEAMTITLE \(Ben Ito\): TEAMNOTE/.test(b.text), 'Ben: the goal, the decisions and the tasks, as Ana’s', b);
  ok(!/PRIVATE|u100|@[0-9a-f]{8}/.test(JSON.stringify(b)) && !JSON.stringify(b).includes(ana.machine), 'no private section, no computer or account number', b);
  ok([JSON.stringify(T.W.hub), fingerprint(ben.dom), fingerprint(ben.ud)].join() === before, 'looking sends and writes nothing');
  const board = await T.W.on(ben, () => get('/:domain/:project/tasks', { domain: B.d, project: B.p }));
  ok(b.text.includes(board.body.spec.goal) && b.text.includes(board.body.spec.decisions) && board.body.tasks.every((t) => b.text.includes(t.title)), 'nothing the Tasks page does not already show');
  const d = PV.planReader(b, { md: (x) => x });
  ok(/Ana Kos plans this project\. These are their words\./.test(d.body) && /stays on their computer/.test(d.body) && /^Written by Ana Kos’s Claude, as of their last update/.test(d.line), 'the reader says whose words they are and what is not here', d);
  const s = await T.W.on(ben, () => start(B.p, B.d));
  ok(s.layers.some((l) => l.key === 'plan' && l.bytes > 0) && s.layers.reduce((n, l) => n + l.bytes, 0) === s.bytes.mcp, 'Ben’s start counts it too');
}
done('plan reader');
