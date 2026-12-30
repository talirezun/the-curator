#!/usr/bin/env node
/**
 * test-not-used.js — OFFLINE. v4.24.1 (owner, 2026-12-24): "Not used in this project".
 *   §1 the rule: which row is which harness, who is never put away, saved again
 *   §2 the record: one field of project.json that every writer keeps; bad data hides nobody
 *   §3 two computers: Backup's merge keeps both presses, whichever computer merges
 *   §4 one press over a real store: gone from every place of the app, and what stays
 *   §5 who plans or has an open task cannot leave; a later task brings one back in sight by itself
 *   §6 an agent is never refused, and reads the same bytes when nothing is set
 *   §7 the page: menu, line, refusal, all put away
 * Isolated: temp folders, a fake HOME, no network.
 */
import './test-helpers/format-globals.js';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { register } from 'node:module';
import express from 'express';
import * as WW from './test-helpers/work-world.mjs';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'not-used-'));
const DOM = path.join(TMP, 'domains'); const UD = path.join(TMP, 'ud'); const HOME = path.join(TMP, 'home');
for (const d of [DOM, UD, HOME]) mkdirSync(d);
Object.assign(process.env, { HOME, CURATOR_TEST_USER_DATA_DIR: UD, CURATOR_TEST_DOMAINS_DIR: DOM, CURATOR_TEST_SETUP_HOME: HOME, CURATOR_NO_OPEN: '1', DOTENV_CONFIG_PATH: path.join(TMP, 'none') });
writeFileSync(path.join(UD, '.curator-config.json'), JSON.stringify({ computerName: 'Studio Mac' }), { mode: 0o600 });
{
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 900))); } };
const section = (t) => console.log('\n' + t);
const words = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
let server;

try {
  const R = await import('../src/public/next/shared/not-used.js');
  const WS = await import('../src/brain/working-state.js');
  const NU = await import('../src/brain/not-used.js');
  const OV = await import('../src/brain/orchestration-view.js');
  const AP = await import('../src/brain/all-projects.js');
  const CA = await import('../src/brain/continue-agent.js');
  const SR = await import('../src/brain/sync-records.js');
  const now = Date.now(); const H = WW.HOUR; const D = 'projects'; const ME = WS.machineId();
  const meta = (p) => path.join(DOM, D, 'state', p, 'project.json');
  const json = (p) => JSON.parse(readFileSync(meta(p), 'utf8'));

  section('§1 the rule');
  {
    const ids = (r) => R.idsOfRow(r).join();
    ok(ids({ harness: 'claude-code', harnessLabel: 'Claude app' }) === 'claude-desktop' && ids({ harness: 'claude-code', name: 'Claude Code (terminal) · Studio Mac' }) === 'claude-code' && ids({ harness: 'codex', name: 'Codex · x' }) === 'codex', 'the name on the row says which harness it is');
    ok(R.isNotUsed(['claude-code'], { harness: 'claude-code', name: 'Claude' }) === false && R.isNotUsed(['claude-code', 'claude-desktop'], { harness: 'claude-code', name: 'Claude' }), '★ a save that only says “Claude” leaves only when both Claude rows are put away');
    ok(!R.isNotUsed(['codex'], null) && !R.isNotUsed(['codex'], { name: 'Somebody' }) && !R.isNotUsed([], { harness: 'codex' }), 'what names no harness is never put away');
    const rowOf = (a) => ({ harness: a });
    const need = (tasks) => R.neededNow({ orch: { on: true, orchestrator: 'antigravity' }, tasks, rowOf });
    for (const state of ['todo', 'in-progress', 'in-review', 'blocked']) ok(need([{ id: 'T-1', state, by: 'codex', review: null }]).has('codex'), 'needed: a task ' + state);
    ok(need([{ id: 'T-1', state: 'in-review', by: 'x', review: 'codex' }]).get('codex').tasks.join() === 'T-1', 'needed: it is asked to check one');
    ok(!need([{ id: 'T-1', state: 'merged', by: 'codex', review: 'codex' }, { id: 'T-2', state: 'canceled', by: 'codex' }, { id: 'T-3', state: 'done', by: 'codex' }]).has('codex') && need([]).get('antigravity').plans, 'a task that is over needs nobody; who plans is needed');
    const since = '2026-12-25T10:00:00.000Z';
    const sv = (t) => R.savedSince('codex', since, [{ harness: 'codex', name: 'Codex', lastSaved: t }]);
    ok(sv('2026-12-25T11:00:00.000Z') === '2026-12-25T11:00:00.000Z' && sv('2026-12-25T09:00:00.000Z') === null && sv('2026-12-25T10:03:00.000Z') === null, '★ saved again: after the press, by more than two clocks may differ; an older save that arrives late is no news');
  }

  // The world: garden (no plan), shed (a plan): Claude here, Codex here and there, OpenCode here.
  WW.writeDomain(DOM, D, ['garden', 'shed']);
  WW.writeComputer(DOM, 'cc22dd', 'Travel MacBook');
  const S = (h, headline, harness) => ({ at: now - h * H, headline, harness });
  for (const p of ['garden', 'shed']) {
    WW.writePair(DOM, { domain: D, project: p, scope: 'antigravity', machine: ME, saves: [S(60, 'first', 'Antigravity'), S(4, 'fourth', 'Antigravity')] });
    WW.writePair(DOM, { domain: D, project: p, scope: 'codex', machine: ME, saves: [S(30, 'second', 'Codex')] });
    WW.writePair(DOM, { domain: D, project: p, scope: 'opencode', machine: ME, saves: [S(20, 'third', 'OpenCode')] });
  }
  const AG = 'antigravity/' + ME; const CX = 'codex/' + ME; const OC = 'opencode/' + ME;
  const setup = express(); setup.use(express.json());
  setup.use('/api/setup', (await import('../src/routes/setup.js')).default);
  setup.use('/api/memory', (await import('../src/routes/memory.js')).default);
  server = http.createServer(setup); await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const call = async (m, p, body) => { const r = await fetch('http://127.0.0.1:' + server.address().port + p, { method: m, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json() }; };
  const press = (p, harness, notUsed) => call('POST', `/api/memory/${D}/${p}/not-used`, { harness, notUsed });

  section('§2 the record');
  {
    ok(!existsSync(meta('garden')), 'control: no project.json yet');
    ok((await press('garden', 'opencode', true)).status === 200 && json('garden').notUsedHarnesses.opencode.since && json('garden').version === 1, 'one press writes one field', existsSync(meta('garden')) && json('garden'));
    const at = json('garden').notUsedHarnesses.opencode.since;
    await press('garden', 'opencode', true);
    ok(json('garden').notUsedHarnesses.opencode.since === at, 'pressed twice: the first time stands');
    await WS.setReadingBudget(D, 'garden', 16384); await WS.setKnowledgeDomains(D, 'garden', [D]); await WS.setFormerNames(D, 'garden', () => ['yard']);
    const o = await WS.setOrchestration(D, 'garden', { on: true, orchestrator: AG, excluded: [], expect: 0 });
    const off = await WS.setOrchestration(D, 'garden', { on: false, expect: 1 });
    ok(o.ok && off.ok && json('garden').notUsedHarnesses.opencode.since === at && json('garden').readingBudgetBytes === 16384, '★ the budget, the domains, the names and Orchestrate all keep it', json('garden'));
    await press('garden', 'opencode', false);
    ok(json('garden').notUsedHarnesses === undefined && json('garden').readingBudgetBytes === 16384, 'brought back: the field is gone, the rest stays');
    for (const bad of [['x'], 'x', { '../x': { since: at } }, { codex: {} }, { codex: { since: 'soon' } }, null]) ok(Object.keys(R.cleanNotUsed(bad)).length === 0, 'bad data puts nobody away: ' + JSON.stringify(bad).slice(0, 40));
    ok(Object.keys(R.cleanNotUsed(Object.fromEntries(Array.from({ length: 1000 }, (_, i) => ['h' + i, { since: at }])))).length === R.NOT_USED_MAX, 'and it is bounded');
    ok((await press('garden', '../x', true)).status === 400 && (await call('POST', `/api/memory/${D}/garden/not-used`, { harness: 'codex', notUsed: true, more: 1 })).status === 400 && (await call('POST', `/api/memory/${D}/nobody/not-used`, { harness: 'codex', notUsed: true })).status >= 400, 'the route takes two fields, a harness id and a project that is there');
  }

  section('§3 two computers');
  {
    const B = (x) => Buffer.from(JSON.stringify({ version: 1, ...x }, null, 2) + '\n');
    const t = (n) => ({ since: `2026-12-2${n}T10:00:00.000Z` });
    const merge = (b, o, th) => { const one = (x, y) => JSON.parse(SR.mergeRecordFile('project', b, x, y, y).toString()).notUsedHarnesses; const a = one(o, th); const z = one(th, o); return JSON.stringify(a) === JSON.stringify(z) ? a : { DIFFERENT: [a, z] }; };
    const keys = (x) => Object.keys(x || {}).sort().join();
    ok(keys(merge(B({}), B({ notUsedHarnesses: { codex: t(1) } }), B({ notUsedHarnesses: { opencode: t(2) } }))) === 'codex,opencode', '★ two computers put away two agents: both stay');
    ok(keys(merge(B({ notUsedHarnesses: { codex: t(1) } }), B({ notUsedHarnesses: { codex: t(1), opencode: t(2) } }), B({}))) === 'opencode', 'one put away here, another brought back there: both presses count');
    ok(merge(B({ notUsedHarnesses: { codex: t(1) } }), B({ notUsedHarnesses: { codex: t(3) } }), B({})) === undefined, '★ of one agent: used wins, nobody is put away against a press');
    ok(merge(B({}), B({ notUsedHarnesses: { codex: t(1) } }), B({ notUsedHarnesses: { codex: t(3) } })).codex.since === t(3).since, 'both put it away: the later time');
    const m = JSON.parse(SR.mergeRecordFile('project', B({ formerNames: ['a'] }), B({ formerNames: ['a', 'b'], readingBudgetBytes: 1 }), B({ formerNames: ['a', 'c'], notUsedHarnesses: { codex: t(1) } }), B({ formerNames: ['a', 'c'], notUsedHarnesses: { codex: t(1) } })).toString());
    ok(m.formerNames.sort().join() === 'a,b,c' && m.readingBudgetBytes === 1 && keys(m.notUsedHarnesses) === 'codex', 'the other fields merge as before', m);
  }

  section('§4 one press, every place');
  const comp = { thisComputer: { machineIds: [ME], installIds: [] }, others: [], syncConfigured: false };
  const presence = { here: [{ id: 'opencode', label: 'OpenCode', state: 'used', inUseNow: true, project: { domain: D, project: 'garden' } }, { id: 'antigravity', label: 'Antigravity', state: 'used' }] };
  const places = async (p) => {
    const chk = (await call('GET', `/api/setup/projects/${D}/${p}`)).body;
    const tasks = await OV.tasksPayload(D, p);
    const all = await AP.allProjects({}, now + 1000);
    const row = all.rows.find((r) => r.project === p);
    const cont = await CA.continueFacts(D, p, { presence, computers: comp });
    const CM = await import('../src/public/next/views/projects/continue/model.js');
    return { chk, tasks, cont, seen: {
      check: chk.tools.some((t) => t.id === 'opencode'), needs: chk.toFix.some((f) => f.tool === 'opencode'),
      agents: (tasks.on ? tasks.orchestration.agents : tasks.agents).some((a) => a.harness === 'opencode'),
      hands: row ? row.hands.some((h) => h.id === 'opencode') : null, offered: CM.whoRows(cont, 'go').some((a) => a.id === 'opencode'),
    } };
  };
  {
    const before = await places('garden');
    ok(before.seen.check && before.seen.agents && before.seen.hands && before.seen.offered, 'control: OpenCode stands in the check, the agents, the hands and Continue', before.seen);
    const saves0 = (await call('GET', `/api/memory/${D}/garden/saves`)).body;
    await press('garden', 'opencode', true);
    const p = await places('garden');
    for (const [k, say] of [['check', 'the page, its needs, Home and Setup (the check)'], ['needs', 'what is to fix'], ['agents', 'Orchestrate and Who builds what'], ['hands', 'All projects, as an earlier hand'], ['offered', 'Continue…']]) ok(p.seen[k] === false, '★ gone from ' + say, p.seen);
    ok(p.chk.notUsed.length === 1 && p.chk.notUsed[0].id === 'opencode' && p.chk.notUsed[0].name === 'OpenCode' && p.chk.notUsed[0].savedAt === null, 'the check names it for the quiet line', p.chk.notUsed);
    ok(p.tasks.notUsed.join() === OC && p.tasks.eligible === true, 'its save names go along, so Orchestrate keeps them out', p.tasks.notUsed);
    const { busyNow } = await import('../src/public/next/views/projects/continue/model.js');
    ok(busyNow(p.cont) && busyNow(p.cont).id === 'opencode', '★ at work here now is still said: a warning is never put away');
    const saves1 = (await call('GET', `/api/memory/${D}/garden/saves`)).body;
    ok(JSON.stringify((saves1.saves || []).map((s) => s.headline)) === JSON.stringify((saves0.saves || []).map((s) => s.headline)) && (saves1.saves || []).length === 4, 'Every save is as it was', [(saves0.saves || []).length, (saves1.saves || []).length]);
    const OT = await import('../src/public/next/views/projects/pictures/over-time.js');
    const time = (notUsed) => OT.overTimeModel(null, { now, saves: saves1, days: 7, machineName: () => 'Studio Mac', isHere: () => true, hereName: 'Studio Mac', notUsed });
    ok(time([]).lanes.length === 3 && time(['opencode']).lanes.length === 2 && time(['opencode']).total === 3, '★ handoffs over time: no line of its own, and the number counts the lines shown', [time([]).total, time(['opencode']).total]);
    ok(time(['antigravity']).lanes.every((l) => l.cells.every((c) => !c || !c.latest)) && time([]).lanes.some((l) => l.cells.some((c) => c && c.latest)), 'the newest save is not drawn on another agent’s line');
    await press('garden', 'antigravity', true);
    const last = (await AP.allProjects({}, now + 1000)).rows.find((r) => r.project === 'garden');
    ok(last.hands.at(-1).id === 'antigravity', '★ who had the project last stays named, also when it is put away', last.hands);
    await press('garden', 'antigravity', false);
    WW.writePair(DOM, { domain: D, project: 'garden', scope: 'opencode', machine: ME, saves: [S(20, 'third', 'OpenCode'), { at: Date.now() + 6 * 60 * 1000, headline: 'back', harness: 'OpenCode' }] });
    const again = await places('garden');
    ok(again.chk.notUsed[0].savedAt && again.seen.check === false && again.seen.agents === false, '★ it saved again: the line says so, and it is not brought back unasked', again.chk.notUsed);
    await press('garden', 'opencode', false);
    const back = await places('garden');
    ok(back.seen.check && back.seen.agents && back.seen.offered && !back.chk.notUsed, 'one press brings it back everywhere', back.seen);
  }

  section('§5 who cannot leave');
  {
    const plan = async (tasks) => { const cur = await WS.readOrchestration(D, 'shed'); const r = await WS.saveSpec(D, 'shed', { scope: 'antigravity', harness: 'antigravity', baseVersion: cur.spec ? cur.spec.version : 0, text: `# Spec: shed\n\n## Goal\n\nIt stands.\n\n## Tasks\n\n${tasks.join('\n')}\n` }); if (!r.ok) throw new Error(JSON.stringify(r)); };
    await WS.setOrchestration(D, 'shed', { on: true, orchestrator: AG, excluded: [], expect: 0 });
    await plan([`- [ ] T-001 Roof | status: blocked | by: ${CX} | note: Which wood?`, `- [ ] T-002 Door | status: in-review | by: ${CX} | review: ${OC}`]);
    const a = await press('shed', 'antigravity', true); const b = await press('shed', 'codex', true); const c = await press('shed', 'opencode', true);
    ok(a.status === 409 && a.body.reason === 'plans', '★ who plans: refused', a.body);
    ok(b.status === 409 && b.body.reason === 'has-task' && b.body.tasks.join() === 'T-001,T-002', '★ a question and an open task: refused, with their numbers', b.body);
    ok(c.status === 409 && c.body.tasks.join() === 'T-002', '★ asked to check one: refused', c.body);
    ok(json('shed').notUsedHarnesses === undefined, 'and nothing was written');
    await plan([`- [ ] T-001 Roof | status: blocked | by: ${CX} | note: Which wood?`, `- [x] T-002 Door | status: merged | by: ${CX} | review: ${OC}`]);
    ok((await press('shed', 'opencode', true)).status === 200 && (await places('shed')).seen.check === false, 'its tasks are over: it may leave');
    const MCP = await import('../mcp/tools/working-state.js');
    const { default: STORAGE } = await import('./test-helpers/orchestration-world.mjs').then((m) => ({ default: m.STORAGE }));
    const ask = async (scope) => MCP.getProjectContextHandler({ domain: D, project: 'shed', scope, include: 'index' }, STORAGE);
    const roles = (r) => Object.fromEntries(((r.orchestration && r.orchestration.agents) || []).map((x) => [x.agent.split('/')[0], x.role]));
    ok(roles(await ask('antigravity')).opencode === 'excluded' && roles(await ask('antigravity')).codex === 'worker', '★ the one who plans gets it as left out, not as one to give work to', roles(await ask('antigravity')));
    await plan([`- [ ] T-003 Paint | status: todo | by: ${OC}`, `- [ ] T-001 Roof | status: blocked | by: ${CX} | note: Which wood?`, `- [x] T-002 Door | status: merged | by: ${CX} | review: ${OC}`]);
    const seen = await places('shed');
    ok(seen.seen.check && seen.seen.agents && !seen.chk.notUsed && seen.chk.tools.find((t) => t.id === 'opencode').notUsedKept === true, '★ a plan that names it is saved, and it stands in sight again by itself', seen.seen);
    ok(roles(await ask('antigravity')).opencode === 'worker', '…for the one who plans too');

    section('§6 an agent is never refused');
    const save = await MCP.saveWorkingStateHandler({ domain: D, project: 'shed', scope: 'opencode', headline: 'painted', now_state: 'dry', tasks: [{ id: 'T-003', state: 'in-review' }] }, STORAGE);
    await press('garden', 'codex', true);
    const other = await MCP.saveWorkingStateHandler({ domain: D, project: 'garden', scope: 'codex', headline: 'dug', now_state: 'deep' }, STORAGE);
    ok(save.ok && other.ok && json('garden').notUsedHarnesses.codex, '★ a report and a save of a harness that is put away are taken, and change nothing about it', [save.ok, other.ok]);
    const ctx = JSON.stringify(await MCP.getProjectContextHandler({ domain: D, project: 'garden', scope: 'codex' }, STORAGE));
    ok(!/notUsed|not-used|Not used in/i.test(ctx), 'and nothing of it is told to an agent');
    for (const f of ['mcp/tools/working-state.js', 'mcp/tools/index.js', 'src/cli/save.js']) ok(!/setNotUsed|setAgentNotUsed/.test(readFileSync(new URL('../' + f, import.meta.url), 'utf8')), 'no agent can set it: ' + f);
    await press('garden', 'codex', false);
  }

  section('§7 the page');
  {
    const PG = await import('../src/public/next/views/projects/page.js');
    const AT = await import('../src/public/next/views/projects/pictures/agents-tab.js');
    const AU = await import('../src/public/next/views/projects/agent-use.js');
    const OF = await import('../src/public/next/views/setup/flows/orchestrate.js');
    const cell = { kind: 'ready', text: 'Can continue', connected: true };
    const row = (id, name, more = {}) => ({ id, name, mono: 'X', sub: '', later: false, cells: { here: cell }, ...more });
    const m = (o = {}) => ({ state: 'ok', grid: { computers: [{ id: 'here', name: 'Studio Mac', here: true, sub: 'this computer' }], rows: [row('codex', 'Codex'), row('antigravity', 'Antigravity')], honesty: '' }, files: [], skills: [], notices: [], notUsed: [], use: { domain: D, project: 'garden' }, ...o });
    for (const [say, draw] of [['Simple', PG.agentsPanel], ['Pro', AT.agentsTabHtml]]) {
      const h = draw(m());
      ok((h.match(/data-agent-use="/g) || []).length === 2 && /aria-label="More for Codex"/.test(h) && /data-kit-row-open="harness:codex"/.test(h), `★ ${say}: each agent has its ··· menu, and its name still opens its panel`);
      ok(!/data-prj-notused/.test(h), say + ': no line while everybody is used');
      const h2 = draw(m({ notUsed: [{ id: 'opencode', name: 'OpenCode', savedAt: null }, { id: 'cursor', name: 'Cursor', savedAt: new Date(Date.now() - 5 * 60000).toISOString() }] }));
      ok(/Not used in this project: OpenCode Use it again Cursor saved in this project 5 min ago Use it again/.test(words(h2)) && /aria-label="Use it again: OpenCode"/.test(h2), `★ ${say}: the quiet line, each with its press back; saved again is said`, words(h2).slice(-300));
      ok(!/data-agent-use=/.test(draw(m({ use: null }))), say + ': a read-only copy has no menu');
      const none = words(draw(m({ grid: null, notUsed: [{ id: 'codex', name: 'Codex', savedAt: null }] })));
      ok(/each is set to/.test(none) && /Use it again/.test(none) && !/No agent harness on this project yet/.test(none), say + ': all put away: said, with the way back', none);
    }
    const r1 = AU.refusalOf({ reason: 'plans' }, 'Codex', D, 'garden'); const r2 = AU.refusalOf({ reason: 'has-task', tasks: ['T-004'] }, 'Codex', D, 'garden');
    ok(/Codex plans the tasks/.test(r1.title) && r1.door.flow === 'orchestrate' && r2.title === 'Codex has an open task: T-004.' && r2.door.args.project === 'garden', 'the refusals say why, and lead to Orchestrate', [r1, r2]);
    const { setupTarget } = await import('../src/public/next/views/setup/target.js');
    ok(setupTarget(r2.door).valid === true && setupTarget(r2.door).flow === 'orchestrate', 'a door Setup knows');
    // Orchestrate saved while one is put away: it stays left out.
    const sent = []; const st = OF.flow.init({ args: { domain: D, project: 'garden' } });
    const ag = (id, name) => ({ agent: id + '/m', name: name + ' · Studio Mac', harness: id, computer: 'Studio Mac', here: true, lastSaved: new Date().toISOString(), names: [id + '/m'] });
    const api = { get: async (u) => (/tasks$/.test(u) ? { ok: true, on: false, version: 0, agents: [ag('codex', 'Codex'), ag('antigravity', 'Antigravity')], notUsed: ['opencode/m'] } : null), post: async (u, b) => { if (/\/ticket$/.test(u)) { sent.push(b); return { ok: true, ticket: 't' }; } return { ok: b.ticket === 't', version: 1 }; }, render() {}, focus: () => true, changed() {}, isCurrent: () => true };
    await OF.flow.load(st, api); await OF.flow.press('go', null, st, api);
    ok(sent.length === 1 && sent[0].excluded.includes('opencode/m') && !/OpenCode/.test(OF.flow.html(st, {})), '★ Orchestrate does not show it and saves it as left out, so bringing it back makes it no builder unasked', sent[0]);
  }
} catch (err) { failed++; console.log('  ✗ threw: ' + (err && err.stack || err)); } finally {
  if (server) server.close();
  rmSync(TMP, { recursive: true, force: true });
}
console.log(`\n${failed ? '✗' : '✓'} test-not-used: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
