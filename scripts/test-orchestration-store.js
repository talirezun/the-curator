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
 *      never guessed); until project.json arrives, a SPEC.md is accepted only
 *      from the folder of the orchestrator its own front matter names; a
 *      disagreement is a warning, never a silent pick.
 *   §4 the routes, through the REAL router: GET …/tasks off and on (the §6
 *      keys), POST …/orchestration (`{ok, version, runId}`, `moved`, 409,
 *      `unknown-agent`, `readonly`), and Setup's Undo puts project.json back
 *      by compare-and-swap.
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

section('§3 a Spec stands in until project.json arrives');
{
  const bytes = readFileSync(META);
  const j = JSON.parse(bytes); delete j.orchestration; writeFileSync(META, JSON.stringify(j));
  const rd = await WS.readOrchestration(D, P);
  ok(rd.on === true && rd.source === 'spec' && rd.orchestrator === O && /Back up now/.test(rd.notice), 'read from the Spec in its own orchestrator\'s folder', rd);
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
{
  const sv = (await WS.readOrchestration(D, P)).spec.version;
  const sp = await WS.saveSpec(D, P, { scope: 'claude-code', baseVersion: sv, text: `## Goal\nShip.\n\n## Tasks\n- [ ] T-001 a | status: in-review | by: ${A} | merge: you | pr: #9\n` });
  ok(sp.ok, 'a Spec with one task', sp);
  const on = await call('get', '/:domain/:project/tasks', { params: { domain: D, project: P } });
  ok(on.status === 200 && on.body.ok && on.body.on === true, 'GET tasks: on', on.body);
  ok(JSON.stringify(Object.keys(on.body)) === JSON.stringify(['ok', 'on', 'orchestration', 'spec', 'tasks', 'counts', 'needsYou']), 'the §6 top-level keys, in order', Object.keys(on.body));
  const o = on.body.orchestration;
  ok(o.orchestrator.agent === O && o.orchestrator.name === 'Claude Code · ' + o.orchestrator.name.split(' · ')[1] && o.orchestrator.here === true && Number.isInteger(o.version), 'orchestrator {agent, name, here}, version', o.orchestrator);
  const a0 = o.agents.find((x) => x.agent === A);
  ok(a0 && ['agent', 'name', 'harness', 'computer', 'here', 'role', 'lab', 'presence', 'lastSaved'].every((k) => k in a0) && a0.role === 'worker' && a0.lab === 'OpenAI' && a0.harness === 'codex', 'each agent carries the §6 fields', a0);
  ok(['present', 'version', 'saved', 'by', 'route', 'goal', 'warnings'].every((k) => k in on.body.spec) && on.body.spec.route.route === 'curator' && on.body.spec.route.via === 'local', 'spec carries the §6 fields; a Spec of this computer routes local', on.body.spec);
  const t = on.body.tasks[0];
  ok(t && ['id', 'title', 'state', 'needsYou', 'by', 'byAgent', 'pr', 'review', 'needs', 'after', 'note', 'since', 'source', 'handoff'].every((k) => k in t), 'each task carries the §6 fields', t);
  ok(JSON.stringify(Object.keys(on.body.counts)) === JSON.stringify(['todo', 'in-progress', 'in-review', 'merged', 'blocked', 'canceled']), 'counts: the six states');

  const cur = (await WS.readOrchestration(D, P)).version;
  const before = readFileSync(META);
  const post = await call('post', '/:domain/:project/orchestration', { params: { domain: D, project: P }, body: { on: false, expect: cur } });
  ok(post.status === 200 && post.body.ok && post.body.version === cur + 1 && /^\d{8}T\d{6}Z-[0-9a-f]{6}$/.test(post.body.runId), 'POST off → {ok, version, runId}', post.body);
  ok(JSON.stringify(Object.keys(post.body)) === '["ok","version","runId"]', 'exactly {ok, version, runId}');
  const offGet = await call('get', '/:domain/:project/tasks', { params: { domain: D, project: P } });
  ok(offGet.body.on === false && offGet.body.eligible === true && Array.isArray(offGet.body.agents) && offGet.body.agents.length === 2, 'GET tasks off: {ok, on:false, eligible, agents}', offGet.body);
  const moved = await call('post', '/:domain/:project/orchestration', { params: { domain: D, project: P }, body: { on: true, orchestrator: O, excluded: [], expect: cur } });
  ok(moved.status === 409 && moved.body.reason === 'moved' && moved.body.current.version === cur + 1, 'POST with a stale expect: 409 moved + current', moved.body);
  const unk = await call('post', '/:domain/:project/orchestration', { params: { domain: D, project: P }, body: { on: true, orchestrator: 'nobody/x', excluded: [], expect: cur + 1 } });
  ok(unk.status === 400 && unk.body.reason === 'unknown-agent', 'unknown-agent (400)', unk.body);
  const ro = await call('post', '/:domain/:project/orchestration', { params: { domain: 'shared-mirror', project: 'shared-mirror' }, body: { on: false, expect: 0 } });
  ok(ro.status === 403 && ro.body.reason === 'readonly', 'a read-only mirror: readonly (403)', ro.body);
  const extra = await call('post', '/:domain/:project/orchestration', { params: { domain: D, project: P }, body: { on: false, expect: cur + 1, force: true } });
  ok(extra.status === 400, 'an unexpected field is refused');

  // Setup's Undo: project.json back as it was, by compare-and-swap.
  const { executeUndo, listRuns } = await import(W.mod('src/brain/setup-install/index.js'));
  const run = listRuns().find((r) => r.runId === post.body.runId);
  ok(run && run.kind === 'apply' && run.items[0].part === 'orchestration', 'the press is a Setup run, listed for Undo', run);
  const u = await executeUndo(post.body.runId, {});
  ok(u.ok === true && readFileSync(META).equals(before), 'Undo puts project.json back byte for byte', u);
  ok((await WS.readOrchestration(D, P)).on === true, '…orchestration is on again');
}

void mkdirSync;
done('orchestration store');
