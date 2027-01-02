#!/usr/bin/env node
/**
 * OFFLINE — v4.18.0: `project.json`'s `orchestration` record (CONTRACT-v4180
 * §2.1, §6), proven by EXECUTION:
 *
 *   §1 ONLY THE APP WRITES IT. Every MCP writer (save_working_state,
 *      save_project_brief, save_foundation, save_spec) runs on an orchestrated
 *      project and project.json keeps its bytes; no module under mcp/ or
 *      src/cli/ exports or imports setOrchestration.
 *   §2 setOrchestration: compare-and-swap on `expect` (`moved` + current),
 *      `unknown-agent`, `config_unreadable` (409; the unreadable file is never
 *      overwritten), off keeps the files, every other field of project.json
 *      survives (knowledgeDomains, readingBudgetBytes), and the reverse.
 *   §3 readOrchestration: an unreadable file reads OFF with a notice (a role is
 *      never guessed); a SPEC.md alone NEVER turns it on (audit M3: only the
 *      owner's record does) and is then shown nowhere; a disagreement is a
 *      warning, never a silent pick.
 *   §4 the routes, through the REAL router: GET …/tasks off and on (the §6
 *      keys), POST …/orchestration (`{ok, version, runId}`, `moved`, 409,
 *      `unknown-agent`, `readonly`), and Setup's Undo puts project.json back
 *      by compare-and-swap.
 *   §5 (audit M3) Undo of Orchestrate on a project that had no record: it
 *      reads off, GET …/tasks is off, the worker's context is not orchestrated,
 *      save_spec is refused `orchestration-off`.
 *   §6 (audit M2) Change who plans: the new orchestrator reads the previous
 *      Spec (inherited), the board keeps its tasks, save_spec builds on its
 *      version, a task id is never dropped or reused, the old Spec stays put.
 */
import { readFileSync, writeFileSync, rmSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { makeWorld, counter, STORAGE, ROOT } from './test-helpers/orchestration-world.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('orch-store');
const { WS, DOMAINS } = W;
const D = 'work'; const P = 'app';
W.makeDomain(D);
W.makeDomain('shared-mirror', true);
await WS.createProject(D, P, {});
const M = WS.machineId();
const O = `claude-code/${M}`; const A = `codex/${M}`;
for (const sc of ['claude-code', 'codex']) await WS.saveWorkingState(D, { project: P, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
const META = path.join(DOMAINS, D, 'state', P, 'project.json');
const sha = (b) => createHash('sha256').update(b).digest('hex');

section('§2 setOrchestration');
{
  await WS.setKnowledgeDomains(D, P, [D]);
  const r = await WS.setOrchestration(D, P, { on: true, orchestrator: O, excluded: [], expect: 0 });
  ok(r.ok && r.version === 1 && r.orchestrator === O, 'on: version 1', r);
  const j = JSON.parse(readFileSync(META, 'utf8'));
  ok(j.orchestration && j.orchestration.v === 1 && j.orchestration.on === true && j.orchestration.orchestrator.scope === 'claude-code'
    && j.orchestration.orchestrator.machine === M && Array.isArray(j.orchestration.excluded) && j.orchestration.by === M && j.orchestration.since, 'the §2.1 record on disk', j.orchestration);
  ok(JSON.stringify(j.knowledgeDomains) === JSON.stringify([D]), 'knowledgeDomains survives the write');
  await WS.setReadingBudget(D, P, 16384);
  ok(JSON.parse(readFileSync(META, 'utf8')).orchestration.on === true, '…and setReadingBudget keeps orchestration');
  const moved = await WS.setOrchestration(D, P, { on: true, orchestrator: O, expect: 0 });
  ok(moved.ok === false && moved.reason === 'moved' && moved.current.version === 1 && moved.current.orchestrator === O, 'a stale expect: moved, with the current', moved);
  const unk = await WS.setOrchestration(D, P, { on: true, orchestrator: `cursor/${M}`, expect: 1 });
  ok(unk.ok === false && unk.reason === 'unknown-agent', 'an orchestrator that never saved here: unknown-agent', unk);
  const ex = await WS.setOrchestration(D, P, { on: true, orchestrator: O, excluded: [O], expect: 1 });
  ok(ex.ok === false && ex.reason === 'unknown-agent', 'the orchestrator cannot be left out of its own project');
  const ex2 = await WS.setOrchestration(D, P, { on: true, orchestrator: O, excluded: [A], expect: 1 });
  ok(ex2.ok && ex2.version === 2 && JSON.stringify(ex2.excluded) === JSON.stringify([A]), 'excluding a worker', ex2);
  const off = await WS.setOrchestration(D, P, { on: false, expect: 2 });
  const jo = JSON.parse(readFileSync(META, 'utf8')).orchestration;
  ok(off.ok && off.version === 3 && jo.on === false && jo.orchestrator.scope === 'claude-code', 'off: version 3, the record stays (files stay)', jo);
  const back = await WS.setOrchestration(D, P, { on: true, orchestrator: O, excluded: [], expect: 3 });
  ok(back.ok && back.version === 4, 'on again: version 4');
  const bytes = readFileSync(META);
  writeFileSync(META, '{ broken');
  const bad = await WS.setOrchestration(D, P, { on: false, expect: 4 });
  ok(bad.ok === false && bad.reason === 'config_unreadable' && bad.status === 409, 'an unreadable project.json: config_unreadable (409)', bad);
  ok(readFileSync(META, 'utf8') === '{ broken', '…and it is never overwritten');
  const rd = await WS.readOrchestration(D, P);
  ok(rd.on === false && rd.error === 'meta-unreadable' && /never guessed/.test(rd.notice), '§3 an unreadable file reads OFF with a notice', rd);
  writeFileSync(META, bytes);
  ok((await WS.readOrchestration(D, P)).on === true, 'restored: on');
}

section('§1 only the app writes it');
{
  const MCP = await import(W.mod('mcp/tools/working-state.js'));
  const before = sha(readFileSync(META));
  const r1 = await MCP.saveWorkingStateHandler({ domain: D, project: P, scope: 'codex', headline: 'h', now_state: 'n', tasks: [{ id: 'T-001', state: 'in-progress' }] }, STORAGE);
  const r2 = await MCP.saveSpecHandler({ domain: D, project: P, scope: 'claude-code', base_version: 0, text: `## Tasks\n- [ ] T-001 a | status: todo | by: ${A}\n` }, STORAGE);
  const r3 = await MCP.saveProjectBriefHandler({ domain: D, project: P, text: '# app\n\nBrief.\n', authored_by_owner: true }, STORAGE);
  const r4 = await MCP.saveFoundationHandler({ domain: D, project: P, slug: 'notes.md', text: '# Notes\n', commissioned_by_owner: true }, STORAGE);
  ok(r1.ok && r2.ok, 'save_working_state and save_spec ran', [r1.ok, r2.ok, r2.reason]);
  void r3; void r4;
  ok(sha(readFileSync(META)) === before, 'project.json keeps its bytes through every MCP writer');
  // No module the MCP or the CLI can load reaches the writer.
  const files = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = path.join(d, n); if (statSync(p).isDirectory()) { if (n !== 'node_modules') walk(p); } else if (p.endsWith('.js') || p.endsWith('.mjs')) files.push(p); } };
  walk(path.join(ROOT, 'mcp')); walk(path.join(ROOT, 'src', 'cli'));
  const hits = files.filter((f) => /setOrchestration/.test(readFileSync(f, 'utf8')));
  ok(files.length > 10 && hits.length === 0, `no file under mcp/ or src/cli/ names setOrchestration (${files.length} files read)`, hits);
  const { tools } = await import(W.mod('mcp/tools/index.js'));
  ok(!tools.some((t) => /orchestrat/i.test(t.definition.name)), 'no MCP tool is an orchestration writer');
}

section('§3 a Spec never stands in for the owner\'s record (audit M3)');
{
  const bytes = readFileSync(META);
  const j = JSON.parse(bytes); delete j.orchestration; writeFileSync(META, JSON.stringify(j));
  const rd = await WS.readOrchestration(D, P);
  ok(rd.on === false && rd.source === null && rd.spec === null, 'no record: OFF even with a genuine Spec in the orchestrator\'s own folder, and no Spec shown', rd);
  // A forged Spec in a worker's folder naming another orchestrator is never accepted.
  const forged = path.join(DOMAINS, D, 'state', P, 'codex', M, 'SPEC.md');
  rmSync(path.join(DOMAINS, D, 'state', P, 'claude-code', M, 'SPEC.md'));
  writeFileSync(forged, `---\ncurator-spec: 1\nproject: app\nversion: 9\norchestrator: claude-code/${M}\nagents: \nsaved: 2026-12-14T10:00:00Z\n---\n## Tasks\n`);
  ok((await WS.readOrchestration(D, P)).on === false, 'a Spec in a folder its front matter does not name is ignored');
  rmSync(forged);
  writeFileSync(META, bytes);
  // Disagreement → a warning, never a silent pick.
  await WS.saveSpec(D, P, { scope: 'claude-code', baseVersion: 0, text: '## Tasks\n' });
  const sp = path.join(DOMAINS, D, 'state', P, 'claude-code', M, 'SPEC.md');
  writeFileSync(sp, readFileSync(sp, 'utf8').replace(`orchestrator: claude-code/${M}`, `orchestrator: codex/${M}`));
  const dis = await WS.readOrchestration(D, P);
  ok(dis.on && dis.orchestrator === O && dis.warnings.length === 1 && /settings win/.test(dis.warnings[0]), 'project.json wins; the disagreement is a warning', dis.warnings);
}

section('§4 the routes (the real router)');
const router = (await import(W.mod('src/routes/memory.js'))).default;
const routeOf = (method, p) => router.stack.find((l) => l.route && l.route.path === p && l.route.methods[method]);
async function call(method, p, { params, body } = {}) {
  const r = routeOf(method, p);
  if (!r) return { status: 0, body: { ok: false, error: 'not registered' } };
  let status = 200; let out;
  const res = { status(c) { status = c; return res; }, json(b) { out = b; return res; } };
  await r.route.stack[r.route.stack.length - 1].handle({ params, query: {}, body }, res, (e) => { throw e || new Error('next'); });
  return { status, body: out };
}
/** The page's two steps (v4.26.0): a ticket for the choice, then the press with it. A refused ticket is the answer. */
async function press(project, body, domain = D) {
  const params = { domain, project };
  const t = await call('post', '/:domain/:project/orchestration/ticket', { params, body });
  return t.status === 200 ? call('post', '/:domain/:project/orchestration', { params, body: { ticket: t.body.ticket } }) : t;
}
{
  const sv = (await WS.readOrchestration(D, P)).spec.version;
  const sp = await WS.saveSpec(D, P, { scope: 'claude-code', baseVersion: sv, text: `## Goal\nShip.\n\n## Tasks\n- [ ] T-001 a | status: in-review | by: ${A} | merge: you | pr: #9\n` });
  ok(sp.ok, 'a Spec with one task', sp);
  const on = await call('get', '/:domain/:project/tasks', { params: { domain: D, project: P } });
  ok(on.status === 200 && on.body.ok && on.body.on === true, 'GET tasks: on', on.body);
  ok(JSON.stringify(Object.keys(on.body)) === JSON.stringify(['ok', 'on', 'orchestration', 'spec', 'tasks', 'planSaved', 'counts', 'needsYou', 'github', 'passReport']), 'the §6 top-level keys, in order (v4.20.0: `github` while a pull request in review can be asked about; v4.26.0: `planSaved`; v4.27.0: `passReport`)', Object.keys(on.body));
  const o = on.body.orchestration;
  ok(o.orchestrator.agent === O && o.orchestrator.name === 'Claude · ' + o.orchestrator.name.split(' · ')[1] && o.orchestrator.here === true && Number.isInteger(o.version), 'orchestrator {agent, name, here}, version', o.orchestrator);
  const a0 = o.agents.find((x) => x.agent === A);
  ok(a0 && ['agent', 'name', 'harness', 'computer', 'here', 'role', 'lab', 'presence', 'lastSaved'].every((k) => k in a0) && a0.role === 'worker' && a0.lab === 'OpenAI' && a0.harness === 'codex', 'each agent carries the §6 fields', a0);
  ok(['present', 'version', 'saved', 'by', 'route', 'goal', 'warnings'].every((k) => k in on.body.spec) && on.body.spec.route.route === 'curator' && on.body.spec.route.via === 'local', 'spec carries the §6 fields; a Spec of this computer routes local', on.body.spec);
  const t = on.body.tasks[0];
  ok(t && ['id', 'title', 'state', 'needsYou', 'by', 'byAgent', 'pr', 'review', 'needs', 'after', 'note', 'since', 'source', 'handoff'].every((k) => k in t), 'each task carries the §6 fields', t);
  ok(JSON.stringify(Object.keys(on.body.counts)) === JSON.stringify(['todo', 'in-progress', 'in-review', 'merged', 'blocked', 'canceled', 'done']), 'counts: the six states, and done');

  const cur = (await WS.readOrchestration(D, P)).version;
  const before = readFileSync(META);
  const post = await press(P, { on: false, expect: cur });
  ok(post.status === 200 && post.body.ok && post.body.version === cur + 1 && /^\d{8}T\d{6}Z-[0-9a-f]{6}$/.test(post.body.runId), 'POST off → {ok, version, runId}', post.body);
  ok(JSON.stringify(Object.keys(post.body)) === '["ok","version","runId"]', 'exactly {ok, version, runId}');
  const offGet = await call('get', '/:domain/:project/tasks', { params: { domain: D, project: P } });
  ok(offGet.body.on === false && offGet.body.eligible === true && Array.isArray(offGet.body.agents) && offGet.body.agents.length === 2, 'GET tasks off: {ok, on:false, eligible, agents}', offGet.body);
  const moved = await press(P, { on: true, orchestrator: O, excluded: [], expect: cur });
  ok(moved.status === 409 && moved.body.reason === 'moved' && moved.body.current.version === cur + 1, 'POST with a stale expect: 409 moved + current', moved.body);
  const unk = await press(P, { on: true, orchestrator: 'nobody/x', excluded: [], expect: cur + 1 });
  ok(unk.status === 400 && unk.body.reason === 'unknown-agent', 'unknown-agent (400)', unk.body);
  const ro = await press('shared-mirror', { on: false, expect: 0 }, 'shared-mirror');
  ok(ro.status === 403 && ro.body.reason === 'readonly', 'a read-only mirror: readonly (403)', ro.body);
  const extra = await press(P, { on: false, expect: cur + 1, force: true });
  ok(extra.status === 400, 'an unexpected field is refused');
  const own = await call('post', '/:domain/:project/orchestration', { params: { domain: D, project: P }, body: { on: true, orchestrator: O, excluded: [], expect: cur + 1 } });
  ok(own.status === 400 && own.body.reason === 'unexpected_fields', 'the press itself takes no choice, only a ticket', own.body);

  // Setup's Undo: project.json back as it was, by compare-and-swap.
  const { executeUndo, listRuns } = await import(W.mod('src/brain/setup-install/index.js'));
  const run = listRuns().find((r) => r.runId === post.body.runId);
  ok(run && run.kind === 'apply' && run.items[0].part === 'orchestration', 'the press is a Setup run, listed for Undo', run);
  const u = await executeUndo(post.body.runId, {});
  ok(u.ok === true && readFileSync(META).equals(before), 'Undo puts project.json back byte for byte', u);
  ok((await WS.readOrchestration(D, P)).on === true, '…orchestration is on again');
}

section('§5 Undo of Orchestrate really turns it off (audit M3)');
{
  const MCP = await import(W.mod('mcp/tools/working-state.js'));
  const { tasksPayload } = await import(W.mod('src/brain/orchestration-view.js'));
  const P5 = 'undo5';
  await WS.createProject(D, P5, {});
  for (const sc of ['claude-code', 'codex']) await WS.saveWorkingState(D, { project: P5, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  const META5 = path.join(DOMAINS, D, 'state', P5, 'project.json');
  let existed = true; let before5 = null;
  try { before5 = readFileSync(META5); } catch { existed = false; }
  const post = await press(P5, { on: true, orchestrator: O, excluded: [], expect: 0 });
  ok(post.status === 200 && post.body.ok && post.body.runId, 'the press turns it on (a Setup run)', post.body);
  const sv = await MCP.saveSpecHandler({ domain: D, project: P5, scope: 'claude-code', base_version: 0, text: `# Spec: X\n\n## Tasks\n- [ ] T-001 One | status: todo | by: ${A}\n` }, STORAGE);
  ok(sv.ok === true, 'the orchestrator saves a Spec');
  const { executeUndo } = await import(W.mod('src/brain/setup-install/index.js'));
  const u = await executeUndo(post.body.runId, {});
  ok(u.ok === true && (existed ? readFileSync(META5).equals(before5) : (() => { try { readFileSync(META5); return false; } catch { return true; } })()), 'Undo puts project.json back as it was', u);
  const rd = await WS.readOrchestration(D, P5);
  ok(rd.on === false && rd.spec === null, 'after Undo: off, and the Spec is shown nowhere', { on: rd.on, source: rd.source });
  const t = await tasksPayload(D, P5);
  ok(t.on === false && !('tasks' in t), 'after Undo: GET …/tasks is off', Object.keys(t));
  const ctx = await MCP.getProjectContextHandler({ domain: D, project: P5, scope: 'codex' }, STORAGE);
  ok(!ctx.orchestration && !/This project is orchestrated/.test(ctx.agent_instructions.text), 'after Undo: the worker\'s context is not orchestrated');
  const s2 = await MCP.saveSpecHandler({ domain: D, project: P5, scope: 'claude-code', base_version: 1, text: `# Spec: X\n\n## Tasks\n- [ ] T-001 One | status: todo | by: ${A}\n` }, STORAGE);
  ok(s2.ok === false && s2.reason === 'orchestration-off' && /not orchestrated/.test(JSON.stringify(s2)), 'after Undo: save_spec is refused, in plain words', s2);
}

section('§6 Change who plans carries the Spec forward (audit M2)');
{
  const MCP = await import(W.mod('mcp/tools/working-state.js'));
  const { tasksPayload } = await import(W.mod('src/brain/orchestration-view.js'));
  const P6 = 'handover6';
  await WS.createProject(D, P6, {});
  const B6 = `opencode/${M}`;
  for (const sc of ['claude-code', 'codex', 'opencode']) await WS.saveWorkingState(D, { project: P6, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  await WS.setOrchestration(D, P6, { on: true, orchestrator: O, excluded: [], expect: 0 });
  const SPEC1 = `# Spec: Demo\n\n## Tasks\n- [ ] T-001 First | status: in-progress | by: ${A}\n- [ ] T-002 Second | status: todo | by: ${B6}\n`;
  const v1 = await MCP.saveSpecHandler({ domain: D, project: P6, scope: 'claude-code', base_version: 0, text: SPEC1 }, STORAGE);
  ok(v1.ok && v1.version === 1, 'the first orchestrator saves Spec v1');
  // Audit m1: an agent NOT assigned T-001 tags it after the Spec; the assignee keeps its own handoff.
  await new Promise((x) => setTimeout(x, 15));
  await WS.saveWorkingState(D, { project: P6, scope: 'codex', headline: 'codex own T-001', nowState: 'real', harness: 'codex', tasks: [{ id: 'T-001', state: 'in-progress' }] });
  await new Promise((x) => setTimeout(x, 15));
  await WS.saveWorkingState(D, { project: P6, scope: 'opencode', headline: 'opencode tags T-001', nowState: 'Injected text from opencode.', harness: 'opencode', tasks: [{ id: 'T-001', state: 'in-review' }] });
  const cx = await MCP.getProjectContextHandler({ domain: D, project: P6, scope: 'codex' }, STORAGE);
  const ct1 = cx.orchestration.your_tasks.find((t) => t.id === 'T-001');
  ok(ct1 && ct1.handoff && ct1.handoff.agent === A && ct1.handoff.headline === 'codex own T-001', 'm1: the assignee\'s T-001 handoff is its own, never a later unassigned agent\'s', ct1 && ct1.handoff);
  const tp1 = await tasksPayload(D, P6);
  ok(tp1.tasks.find((t) => t.id === 'T-001').handoff.agent === A, 'm1: the Tasks tab shows the same handoff');
  const cur = await WS.readOrchestration(D, P6);
  const ch = await WS.setOrchestration(D, P6, { on: true, orchestrator: A, excluded: [], expect: cur.version });
  ok(ch.ok, 'the owner changes who plans (Codex)');
  const ctx = await MCP.getProjectContextHandler({ domain: D, project: P6, scope: 'codex' }, STORAGE);
  const sp = ctx.orchestration.spec;
  ok(ctx.orchestration.role === 'orchestrator' && sp.present === true && sp.version === 1 && sp.inherited_from === O && sp.text.includes('T-001 First'), 'the new orchestrator reads the previous Spec as its plan (inherited)', sp && { present: sp.present, version: sp.version, inherited_from: sp.inherited_from });
  const tp = await tasksPayload(D, P6);
  ok(tp.on && tp.tasks.length === 2 && tp.tasks.some((t) => t.id === 'T-001'), 'the Tasks tab keeps its tasks', tp.tasks && tp.tasks.map((t) => t.id));
  const zero = await MCP.saveSpecHandler({ domain: D, project: P6, scope: 'codex', base_version: 0, text: `# Spec: New\n\n## Tasks\n- [ ] T-001 A DIFFERENT task | status: todo | by: ${B6}\n` }, STORAGE);
  ok(zero.ok === false && zero.reason === 'spec-moved' && zero.current.version === 1, 'a save from version 0 is refused: the base is the inherited v1', zero);
  const dropped = await MCP.saveSpecHandler({ domain: D, project: P6, scope: 'codex', base_version: 1, text: `# Spec: New\n\n## Tasks\n- [ ] T-003 Third | status: todo | by: ${B6}\n` }, STORAGE);
  ok(dropped.ok === false && dropped.reason === 'task-removed' && dropped.ids.includes('T-001') && dropped.ids.includes('T-002'), 'dropping the inherited tasks is refused (ids are never reused)', dropped);
  const v2 = await MCP.saveSpecHandler({ domain: D, project: P6, scope: 'codex', base_version: 1, text: SPEC1 + `- [ ] T-003 Third | status: todo | by: ${B6}\n` }, STORAGE);
  ok(v2.ok && v2.version === 2, 'building on it: the new orchestrator\'s Spec is v2, in its OWN folder', v2);
  ok(readFileSync(path.join(DOMAINS, D, 'state', P6, 'codex', M, 'SPEC.md'), 'utf8').includes(`orchestrator: ${A}`), '…its front matter names the new orchestrator');
  ok(readFileSync(path.join(DOMAINS, D, 'state', P6, 'claude-code', M, 'SPEC.md'), 'utf8').includes('version: 1'), 'the previous Spec stays untouched in its writer\'s folder (one writer per file)');
  const ctx2 = await MCP.getProjectContextHandler({ domain: D, project: P6, scope: 'codex' }, STORAGE);
  ok(ctx2.orchestration.spec.version === 2 && !ctx2.orchestration.spec.inherited_from, 'now the plan is the new orchestrator\'s own v2');
  // And back again: the first orchestrator builds on v2, never on its own stale v1.
  const cur2 = await WS.readOrchestration(D, P6);
  await WS.setOrchestration(D, P6, { on: true, orchestrator: O, excluded: [], expect: cur2.version });
  const back = await WS.readOrchestration(D, P6);
  ok(back.spec && back.spec.version === 2 && back.spec.inherited === true, 'changed back: the plan is the newer v2, not the stale v1', back.spec && back.spec.version);
}

section('§7 the role disagreement reaches the Tasks tab, by name (audit m3)');
{
  const { tasksPayload } = await import(W.mod('src/brain/orchestration-view.js'));
  const T = await import(W.mod('src/public/next/views/projects/tasks.js'));
  const P7 = 'dis7';
  await WS.createProject(D, P7, {});
  for (const sc of ['claude-code', 'codex']) await WS.saveWorkingState(D, { project: P7, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  await WS.setOrchestration(D, P7, { on: true, orchestrator: O, excluded: [], expect: 0 });
  await WS.saveSpec(D, P7, { scope: 'claude-code', baseVersion: 0, text: '## Tasks\n' });
  const sp = path.join(DOMAINS, D, 'state', P7, 'claude-code', M, 'SPEC.md');
  writeFileSync(sp, readFileSync(sp, 'utf8').replace(`orchestrator: ${O}`, `orchestrator: ${A}`));
  const p = await tasksPayload(D, P7);
  ok(typeof p.orchestration.disagreement === 'string' && /settings win/.test(p.orchestration.disagreement) && !p.orchestration.disagreement.includes(M), 'the payload says it, by name (no raw agent id)', p.orchestration.disagreement);
  const m = T.tasksModel(p, {});
  ok(m.disagreement === p.orchestration.disagreement && /Two computers name a different orchestrator/.test(T.warningsHtml(m)), 'the Tasks tab shows the notice', m.disagreement);
}

section('§8 F54: the question of a blocked agent reaches the owner, from its save to the screen');
{
  const { tasksPayload } = await import(W.mod('src/brain/orchestration-view.js'));
  const T = await import(W.mod('src/public/next/views/projects/tasks.js'));
  const P8 = 'ask8'; const Q = 'Keep the old filter names, or rename them for everyone?';
  await WS.createProject(D, P8, {});
  for (const sc of ['claude-code', 'codex']) await WS.saveWorkingState(D, { project: P8, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  await WS.setOrchestration(D, P8, { on: true, orchestrator: O, excluded: [], expect: 0 });
  await WS.saveSpec(D, P8, { scope: 'claude-code', baseVersion: 0, text: `## Tasks\n- [ ] T-001 Filter chips | status: todo | by: ${A} | note: PLANNER-NOTE\n- [ ] T-002 Export | status: blocked | by: ${A} | note: Which format first?\n` });
  await new Promise((x) => setTimeout(x, 15));
  await WS.saveWorkingState(D, { project: P8, scope: 'codex', headline: 'stuck', nowState: 'x', harness: 'codex', tasks: [{ id: 'T-001', state: 'blocked', note: Q }] });
  const p = await tasksPayload(D, P8);
  const m = T.tasksModel(p, { domain: D, project: P8 });
  const need = m.needs.find((n) => n.id === 'T-001');
  ok(need && need.detail.endsWith(' asks: ' + Q) && !/PLANNER-NOTE/.test(need.detail), 'Needs you says the agent\'s own question, never the planner\'s note', need && need.detail);
  ok(need && need.fix.copy.includes('asked: “' + Q + '”') && !/PLANNER-NOTE/.test(need.fix.copy), 'the reply to copy quotes it', need && need.fix.copy);
  const sv = (await WS.listProjectSaves(D, { project: P8 })).saves;
  ok(JSON.stringify((sv.find((s) => s.headline === 'stuck') || {}).tasks) === '[{"id":"T-001","state":"blocked"}]' && JSON.stringify(((sv.find((s) => s.kind === 'spec') || {}).tasks || []).map((t) => [t.id, t.change && t.change.new, t.change && t.change.state])) === '[["T-001",true,"todo"],["T-002",true,"blocked"]]' && !('tasks' in sv.find((s) => s.headline === 'start codex')),
    'Save history says which tasks a save is about: the ones it reports, the ones a plan changed, none otherwise', sv.map((s) => [s.headline, s.tasks]));
  const d = T.taskDrawerParts(m, 'T-001', { resp: p });
  ok(JSON.stringify(d).includes(Q) && !/PLANNER-NOTE/.test(JSON.stringify(d)), 'the task\'s drawer too', d.line);
  const own = m.needs.find((n) => n.id === 'T-002');
  ok(own && /^Claude asks: Which format first\?$/.test(own.detail), 'a task the planner itself blocked asks in the planner\'s name', own && own.detail);
  {
    // v4.24.0 (one fact, one answer): Home said "Antigravity asks you" and the project "Claude asks you" of one task.
    const HM = await import(W.mod('src/public/next/views/home/model.js')); const AM = await import(W.mod('src/public/next/views/projects/all/model.js'));
    const { readNeedsRows } = await import(W.mod('src/brain/needs-summary.js')); const { allProjects } = await import(W.mod('src/brain/all-projects.js'));
    const everywhere = async () => {
      const tp = await tasksPayload(D, P8); const rows = (await readNeedsRows()).filter((r) => r.project === P8);
      const home = (id) => { const one = rows.map((r) => ({ ...r, tasks: r.tasks.filter((t) => t.id === id) })); const row = HM.taskNeedRows(one)[0]; const a = HM.askerOf(row, null); return a && [a.label, row.ask.q]; };
      const page = (id) => { const n = T.tasksModel(tp, { domain: D, project: P8 }).needs.find((x) => x.id === id); return /^(.+?) asks: (.+)$/.exec(n.detail).slice(1); };
      const plan = AM.pageModel(await allProjects({}, Date.now()), null).plans.find((x) => x.project === P8);
      const all = (id) => { const l = plan.all.find((x) => x.id === id); return [/^(.+?) asks: “(.+)”$/.exec(l.say)].map((x) => (x ? [x[1], x[2]] : l.say))[0]; };
      return (id) => [home(id), page(id), all(id)];
    };
    const same = (l, who, q) => l.every((x) => JSON.stringify(x) === JSON.stringify([who, q]));
    let at = await everywhere();
    ok(same(at('T-001'), 'Codex', Q), '★ Home, the project and All projects name the agent whose report blocked the task, with its words', at('T-001'));
    ok(same(at('T-002'), 'Claude', 'Which format first?'), '★ and the planning agent only for a question of its own', at('T-002'));
    const cur = await WS.readOrchestration(D, P8);
    await WS.saveSpec(D, P8, { scope: 'claude-code', baseVersion: cur.spec.version, text: `## Tasks\n- [ ] T-001 Filter chips | status: blocked | by: ${A} | note: ${Q}\n- [ ] T-002 Export | status: blocked | by: ${A} | note: Which format first?\n` });
    at = await everywhere();
    ok(same(at('T-001'), 'Codex', Q) && same(at('T-002'), 'Claude', 'Which format first?'), '★ also after the planning agent wrote the block into the plan', [at('T-001'), at('T-002')]);
    const ov = await (await import(W.mod('src/routes/setup-overview.js'))).buildOverview({ peek: true });
    ok(!/asks you|asks:/.test(JSON.stringify(ov)), 'Setup names nobody: a question is no step of setting up');
    const pr = HM.taskLineOf({ id: 'T-002', title: 'x', state: 'blocked', asks: 'planner' }); ok(pr.word === 'Blocked' && / · asks you$/.test(HM.taskLineOf({ id: 'T-001', title: 'x', state: 'blocked' }).word), 'the map: an agent whose task the planner blocked is not the one that asks', pr);
  }
  await new Promise((x) => setTimeout(x, 15));
  await WS.saveWorkingState(D, { project: P8, scope: 'codex', headline: 'stuck again', nowState: 'x', harness: 'codex', tasks: [{ id: 'T-001', state: 'blocked' }] });
  const bare = T.tasksModel(await tasksPayload(D, P8), {}).needs.find((n) => n.id === 'T-001');
  ok(bare && / is blocked and waits for your answer\.$/.test(bare.detail) && !/PLANNER-NOTE/.test(bare.detail), 'no question given: said plainly, the planner\'s note is not passed off as one', bare && bare.detail);
}

section('§9 v4.22.0: a finished task is Done on the board, and the presence reading still shows it on its agent (C1 F3)');
{
  const { tasksPayload, presenceOrchestration } = await import(W.mod('src/brain/orchestration-view.js'));
  const T = await import(W.mod('src/public/next/views/projects/tasks.js'));
  const HM = await import(W.mod('src/public/next/views/home/model.js'));
  const P9 = 'done9';
  await WS.createProject(D, P9, {});
  for (const sc of ['claude-code', 'codex']) await WS.saveWorkingState(D, { project: P9, scope: sc, headline: `start ${sc}`, nowState: 'x', harness: sc });
  await WS.setOrchestration(D, P9, { on: true, orchestrator: O, excluded: [], expect: 0 });
  await WS.saveSpec(D, P9, { scope: 'claude-code', baseVersion: 0, text: `## Tasks\n- [ ] T-001 Audit the filters | status: todo | by: ${A}\n- [ ] T-002 Export | status: todo | by: ${A}\n` });
  const at = async (state) => {
    await new Promise((x) => setTimeout(x, 15));
    await WS.saveWorkingState(D, { project: P9, scope: 'codex', headline: state, nowState: 'x', harness: 'codex', tasks: [{ id: 'T-001', state }] });
    const m = T.tasksModel(await tasksPayload(D, P9), {});
    const fact = (await presenceOrchestration()).agents.get(A);
    return { word: m.all.find((t) => t.id === 'T-001').mark.word, task: fact && fact.task, line: HM.taskLineOf(fact && fact.task) };
  };
  const going = await at('in-progress');
  ok(going.word === 'In progress' && going.line && going.line.word === 'In progress', 'in progress: the board and Home say so', going);
  const done = await at('done');
  ok(done.word === 'Done', '★ then done: the board says Done, never To do', done);
  ok(done.line && done.line.id === 'T-001' && done.line.word === 'Done' && done.line.kind === 'ready', '★ and Home’s agent line says Done, not its next To do', done);
}

void mkdirSync;
done('orchestration store');
