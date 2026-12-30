#!/usr/bin/env node
/**
 * test-all-projects.js — v4.24.0: ALL PROJECTS, the first page of Agents' brain in Pro (src/brain/all-projects.js,
 * GET /api/all-projects, views/projects/all/).
 *
 *   §1 the reading, over a world of the real shape (30 old save names of one agent, three computers): plans, hands, next steps
 *   §2 what it costs: no git, nothing written, a handoff is read once per save
 *   §3 a task's line: every state stands at its stop, waits for the right one, and amber is exactly the server's needsYou
 *   §4 since you last looked · §5 last sign of life · §6 the page: every press is a control with a place to go
 *   §7 the route's refusals
 * Isolated: temp folders, a fake HOME, no network.
 */
import './test-helpers/format-globals.js';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { register } from 'node:module';
import * as WW from './test-helpers/work-world.mjs';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'all-projects-'));
const DOM = path.join(TMP, 'domains'); const UD = path.join(TMP, 'ud'); const HOME = path.join(TMP, 'home');
for (const d of [DOM, UD, HOME]) mkdirSync(d);
Object.assign(process.env, { HOME, CURATOR_TEST_USER_DATA_DIR: UD, CURATOR_TEST_DOMAINS_DIR: DOM, CURATOR_TEST_SETUP_HOME: HOME, CURATOR_NO_OPEN: '1' });
writeFileSync(path.join(UD, '.curator-config.json'), JSON.stringify({ computerName: 'Studio Mac' }), { mode: 0o600 });
{
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + ' + JSON.stringify(encodeURIComponent(STUB)) + ', shortCircuit: true }; return n(s,c); }'), import.meta.url);
}
let pass = 0; let fail = 0;
const ok = (c, m, d) => { if (c) { pass++; return; } fail++; console.log('  ✗ ' + m + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 900))); };
const words = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const sum = (dir) => { const h = createHash('sha256'); const walk = (p) => { for (const n of readdirSync(p).sort()) { const f = path.join(p, n); if (statSync(f).isDirectory()) walk(f); else h.update(f).update(readFileSync(f)); } }; walk(dir); return h.digest('hex'); };

try {
  const WS = await import('../src/brain/working-state.js');
  const A = await import('../src/brain/all-projects.js');
  const M = await import('../src/public/next/views/projects/all/model.js');
  const P = await import('../src/public/next/views/projects/all/page.js');
  const { spawnStats } = await import('../src/brain/git-limit.js');
  const ME = WS.machineId(); const now = Date.now(); const H = WW.HOUR; const D = 'projects';
  const names = ['exhibit-site', 'engine-sim', 'star-atlas', 'reading-room', 'ticket-desk', 'spring-fair', 'old-plan', 'empty'];
  WW.writeDomain(DOM, D, names);
  WW.writeComputer(DOM, 'cc22dd', 'Travel MacBook');
  const S = (h, headline, more = {}) => ({ at: now - h * H, headline, ...more });
  const next = (s) => `Things stand well.\n\n## Next steps\n\n${s}\n`;
  // exhibit-site: a plan; Claude under thirty old save names here, Antigravity on the other computer.
  for (let i = 0; i < 30; i++) WW.writePair(DOM, { domain: D, project: 'exhibit-site', scope: 'session-2026-10-' + String(i + 1).padStart(2, '0') + '-captions', machine: ME, saves: [S(24 * (60 - i), 'old ' + i, { harness: 'claude-code' })] });
  WW.writePair(DOM, { domain: D, project: 'exhibit-site', scope: 'claude-code', machine: ME, saves: [S(30, 'planned', { harness: 'claude-code' })] });
  WW.writePair(DOM, { domain: D, project: 'exhibit-site', scope: 'antigravity', machine: WW.THERE, saves: [S(28, 'began')] });
  WW.writePair(DOM, { domain: D, project: 'engine-sim', scope: 'claude-code', machine: ME, saves: [S(50, 'first'), S(5, 'back here', { body: next('1. **Compare** the two `pressure` curves with [[the-1911-drawing|the 1911 drawing]]\n2. Then print') })] });
  WW.writePair(DOM, { domain: D, project: 'engine-sim', scope: 'codex', machine: WW.THERE, saves: [S(20, 'on the road')] });
  WW.writePair(DOM, { domain: D, project: 'star-atlas', scope: 'claude-code', machine: ME, saves: [S(70, 'atlas', { body: next('- ' + 'Names of the southern constellations and their stars, '.repeat(12)) })] });
  for (const [p, h] of [['reading-room', 90], ['ticket-desk', 24 * 45], ['spring-fair', 24 * 80]]) WW.writePair(DOM, { domain: D, project: p, scope: 'claude-code', machine: ME, saves: [S(h, p)] });
  WW.writePair(DOM, { domain: D, project: 'old-plan', scope: 'claude-code', machine: ME, saves: [S(24 * 40, 'done', { harness: 'claude-code' })] });
  const plan = async (project, tasks, by = 'claude-code/' + ME) => {
    const cur = await WS.readOrchestration(D, project);
    const o = await WS.setOrchestration(D, project, { on: true, orchestrator: by, excluded: [], expect: cur.version || 0 });
    const s = await WS.saveSpec(D, project, { scope: 'claude-code', harness: 'claude-code', baseVersion: cur.spec ? cur.spec.version : 0, text: `# Spec: ${project}\n\n## Goal\n\nIt opens.\n\n## Tasks\n\n${tasks.join('\n')}\n` });
    if (!o.ok || !s.ok) throw new Error('world: ' + JSON.stringify([o, s]).slice(0, 400));
  };
  const AG = 'antigravity/' + WW.THERE; const CA = 'claude-code/' + ME;
  await plan('exhibit-site', [
    `- [ ] T-001 Offline test | status: blocked | by: ${AG} | note: May I test on Thursday?`,
    `- [ ] T-002 Captions | status: in-progress | by: session-2026-10-03-captions/${ME} | review: ${AG}`,
    `- [ ] T-003 Large type | status: todo | by: ${AG} | needs: T-001`,
    `- [ ] T-004 Opening hours | status: in-review | by: ${AG} | review: ${CA} | pr: #41`,
    `- [x] T-005 Licences | status: merged | by: ${AG} | merge: you`,
    `- [ ] T-006 Print sheet | status: in-review | by: ${AG} | merge: you | pr: #42`,
    `- [ ] T-007 Dropped | status: canceled | by: ${AG}`,
    `- [ ] T-008 Wall panel | status: todo | by: ${AG}`]);

  console.log('§1 the reading');
  const gits = spawnStats().total; const before = sum(DOM);
  let d = await A.allProjects({}, now + 1000);
  ok(d.ok && d.missing.length === 0, 'everything could be read', d.missing);
  ok(d.plans.length === 1 && d.plans[0].project === 'exhibit-site' && d.plans[0].tasks.length === 8, 'the project with a plan, all its tasks', d.plans.map((p) => p.project));
  ok(d.rows.map((r) => r.project).join() === 'engine-sim,star-atlas,reading-room,old-plan,ticket-desk,spring-fair', 'the others, the newest save first; a project nobody saved is not among them', d.rows.map((r) => r.project));
  const eng = d.rows[0];
  ok(eng.hands.map((h) => h.id + '@' + h.computer).join() === 'claude-code@Studio Mac,codex@Travel MacBook,claude-code@Studio Mac', 'whose hands it went through, the newest last', eng.hands);
  ok(eng.next === 'Compare the two pressure curves with the 1911 drawing', 'the first next step, as a plain line', eng.next);
  const long = d.rows[1].next;
  ok(long.length <= 221 && /…$/.test(long) && !/[\s,]…$/.test(long), 'a long step ends at a word', long);
  ok(d.rows.find((r) => r.project === 'spring-fair').hands.length === 1, 'a project older than the history still names who had it', d.rows.find((r) => r.project === 'spring-fair'));
  ok(A.handsOf([{ agent: { id: null, name: '' }, computer: { key: 'a', name: 'A' } }, { agent: { id: 'codex', name: 'Codex' }, computer: { key: 'a', name: 'A' } }]).length === 1, 'a save that names nobody is no change of hands');
  ok(A.handsOf([{ agent: { id: 'codex', name: 'Codex' }, computer: { key: 'a', name: 'A' } }, { agent: { id: 'codex', name: 'Codex' }, computer: { key: 'b', name: 'B' } }]).length === 2, 'the same agent on another computer is another hand');
  ok(A.namedClaude([{ saves: [{ at: 2, agent: { id: 'claude-code', name: 'Claude app' }, computer: { name: 'A' } }] }])([{ id: 'claude-code', name: 'Claude', computer: 'A' }, { id: 'claude-code', name: 'Claude', computer: 'B' }, { id: 'codex', name: 'Codex', computer: 'A' }]).map((h) => h.name).join() === 'Claude app,Claude,Codex', 'an old save that says only “Claude” is the Claude known on that computer, and no other');
  ok((await A.allProjects({ since: now - 10 * H }, now + 1000)).rows.find((r) => r.project === 'engine-sim').saves === 1, 'new saves are counted from the last look');
  ok(d.presence.here.some((x) => x.id === 'claude-code' && x.at), 'an agent that only saved here (no log of its calls) is heard of by its save', d.presence.here);
  ok(!JSON.stringify(d).includes('It opens.') && !JSON.stringify(d).includes('Things stand well'), 'no goal and no handoff text travels with it');

  console.log('§2 what it costs');
  ok(spawnStats().total === gits, 'no git process', spawnStats());
  ok(sum(DOM) === before, 'nothing written');
  const cur = path.join(DOM, D, 'state', 'star-atlas', 'claude-code', ME, 'current.md');
  const text = readFileSync(cur, 'utf8');
  writeFileSync(cur, text.replace('Names of', 'NEVER READ'));
  ok(!JSON.stringify(await A.allProjects({}, now + 2000)).includes('NEVER READ'), 'the next step of a save is read once');
  writeFileSync(cur, text);

  console.log('§3 a line');
  const model = (x, seen) => M.pageModel(x, seen);
  let m = model(d); const L = Object.fromEntries(m.plans[0].all.map((l) => [l.id, l]));
  const at = (id) => L[id] && L[id].pos + L[id].tok;
  ok(['T-001', 'T-002', 'T-003', 'T-004', 'T-005', 'T-006', 'T-008'].map(at).join() === '1need,1go,0todo,2wait,3done,3need,0todo', 'every state at its stop', Object.values(L).map((l) => l.id + ' ' + l.pos + l.tok));
  ok(!L['T-007'] && m.plans[0].total === 7, 'a canceled task has no line and is not counted');
  const amber = m.plans[0].all.filter((l) => l.tok === 'need').map((l) => l.id).join();
  ok(amber === d.plans[0].tasks.filter((t) => t.needsYou).map((t) => t.id).join() && m.needs.n === 2, 'amber is exactly what the server says needs you', amber);
  ok(/^Claude( app| Code)? asks: “May I test on Thursday\?”$/.test(L['T-001'].say) && L['T-003'].say === 'After T-001.', 'the question in the agent’s words; what a task comes after', [L['T-001'].say, L['T-003'].say]);
  ok(L['T-008'].copy && L['T-008'].say === 'Antigravity can take it now.' && L['T-004'].copy && /^#41 waits for Claude.* to check it\.$/.test(L['T-004'].say), 'who waits for whom, and what to do about it', [L['T-008'].say, L['T-004'].say]);
  ok(/^Claude/.test(L['T-002'].stops[1].name) && L['T-002'].stops[1].place === 'Studio Mac', 'a task under an old save name stands with its real agent', L['T-002'].stops[1]);
  ok(/^no news for /.test(L['T-002'].stops[1].since || '') && /^The Curator has not heard from it since /.test(L['T-002'].say), 'and is quiet by that agent’s newest save, in Home’s words', [L['T-002'].stops[1].since, L['T-002'].say]);
  const fresh = JSON.parse(JSON.stringify(d)); fresh.who = null; for (const a of fresh.plans[0].agents) a.lastSaved = new Date(now).toISOString(); fresh.plans[0].tasks[7].state = 'in-progress';
  const F = Object.fromEntries(model(fresh).plans[0].all.map((l) => [l.id, l]));
  ok(F['T-002'].live && F['T-002'].stops[1].since === 'in use now' && !/in use now/.test(F['T-002'].say) && !F['T-008'].live && /^Last heard of Antigravity/.test(F['T-008'].say), 'in use now is said of this computer only, as on Home', [F['T-002'].stops[1], F['T-002'].say, F['T-008'].say]);
  ok(L['T-006'].stops[3].you === true && L['T-008'].stops[2] === null, 'you merge; no check asked is said as such');
  ok(m.plans[0].lines.length === M.OPEN_SHOWN && m.plans[0].left === 0 && ['T-001', 'T-006'].every((id) => m.plans[0].lines.some((l) => l.id === id)), 'six lines for a running plan; what needs you is never among those left out', m.plans[0].lines.map((l) => l.id));
  ok(m.plans[0].lines.map((l) => l.id).join() === [...m.plans[0].lines].map((l) => l.id).sort().join(), 'the lines keep the plan’s order');
  ok(m.sentence === 'One task is being built, one task is being checked.', 'the sentence', m.sentence);
  const T = (x) => { const c = JSON.parse(JSON.stringify(d)); c.plans[0].tasks = [{ ...c.plans[0].tasks[3], ...x }]; return model(c).plans[0].all[0]; };
  ok(T({ reviewed: { result: 'approved', outdated: false } }).pos === 3 && T({ reviewed: { result: 'approved', outdated: true } }).pos === 2, 'approved moves on; an approval of an earlier state does not');
  ok(T({ reviewed: { result: 'changes-requested', outdated: false } }).pos === 1, 'asked for changes: back to who built it');
  ok(T({ state: 'done' }).pos === 3 && T({ state: 'done' }).tok === 'done', 'done is done');
  ok(T({ needsYou: 'merge', merge: 'you', github: { state: 'closed' } }).say === 'Closed on GitHub without a merge.', 'closed without a merge is not “you merge this one”');

  console.log('§4 since you last looked');
  const look = M.lookOf(m);
  ok(model(d, look).moved.length === 0 && model(d, look).since === '', 'the same reading: nothing moved, nothing said');
  ok(model(d, null).moved.length === 0, 'the first visit does not pretend that things moved');
  const old = JSON.parse(JSON.stringify(look)); const k = 'projects/exhibit-site/';
  old.pos[k + 'T-006'] = '2wait'; delete old.pos[k + 'T-002']; old.pos[k + 'T-005'] = '1go';
  m = model(d, old);
  ok(m.moved.some((x) => x.key === k + 'T-006' && x.from === 2) && m.moved.some((x) => x.key === k + 'T-002' && x.from === 0), 'each sign knows where it stood; a new task comes from the first stop', m.moved);
  ok(m.plans[0].lines.every((l) => l.id !== 'T-005') || m.plans[0].lines.find((l) => l.id === 'T-005').tok === 'done', 'a task merged meanwhile may show its last step');
  ok(/^\d steps since you last looked, /.test(m.since), 'said in one line', m.since);

  console.log('§5 last sign of life');
  const life = M.lifeModel({ name: 'Studio Mac', here: [{ id: 'claude-desktop', label: 'Claude app', state: 'in-use-now', at: new Date(now).toISOString() }, { id: 'codex', label: 'Codex', state: 'used', at: new Date(now - 20 * 24 * H).toISOString() }, { id: 'opencode', label: 'OpenCode', state: 'set-up-later', at: null }],
    others: [{ name: 'Travel MacBook', backupAt: new Date(now - 30 * H).toISOString(), open: [{ id: 'antigravity', label: 'Antigravity' }], saves: [{ id: 'antigravity', label: 'Antigravity', at: new Date(now - 90 * H).toISOString() }] }, { name: 'Lab PC', backupAt: new Date(now - 50 * H).toISOString(), open: [], saves: [] }], people: [] }, now);
  const cols = life.cols.map((c) => c.agents.map((a) => a.name + '@' + a.place).join('+'));
  ok(cols.join('|') === 'Claude app@Studio Mac||Antigravity@Travel MacBook|Codex@Studio Mac', 'each agent once per computer, by its newest sign; one never heard of is not listed', cols);
  ok(/^open at its backup/.test(life.cols[2].agents[0].say) && /^Lab PC: no agent was seen there yet, its last backup was /.test(life.silent[0]), 'another computer is told as of its backup, never as live', [life.cols[2].agents[0].say, life.silent]);

  console.log('§6 the page');
  m = model(d, old); const html = P.allProjectsHtml(m, {});
  const btns = [...html.matchAll(/<button[^>]*>/g)].map((x) => x[0]);
  ok(btns.length > 15 && btns.every((b) => /data-ap-act="(task|project|pr|find|replay|all|team|orchestrate|fold)"|data-setup-door=|data-continue="[^"/]+\/[^"/]+"/.test(b)), 'every press has a place to go', btns.filter((b) => !/data-ap-act|data-setup-door/.test(b)));
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((x) => x[1]);
  ok(new Set(ids).size === ids.length, 'no id twice', ids.filter((x, i) => ids.indexOf(x) !== i));
  ok(words(html).includes('All 6') && !words(html).includes('spring-fair') && words(P.allProjectsHtml(m, { all: true })).includes('spring-fair'), 'the newest four, then all');
  ok((html.match(/kit-mk-need-act"/g) || []).length === 3, 'amber presses: the two tasks and the one in the head');
  ok(!/style=/.test(html), 'no inline style');
  const x = JSON.parse(JSON.stringify(d)); x.plans[0].tasks[0].title = '<img src=x onerror=1>'; x.rows[0].next = '<script>1</script>'; x.plans[0].tasks[0].note = '"><b>x';
  ok(!/<img|<script|<b>x/.test(P.allProjectsHtml(model(x), {})), 'words of an agent stay words');
  ok(/could not be read just now/.test(P.allProjectsHtml(null, { error: 'x' })) && /Missing: agents/.test(P.allProjectsHtml(model({ ...d, presence: null, missing: ['agents'] }), {})), 'a reading that failed, or a part of it, is said');
  ok(!/Last sign of life/.test(P.allProjectsHtml(model({ ...d, presence: null }), {})), 'without the agents no empty picture of them');
  ok(/Your projects/.test(P.allProjectsHtml(model({ ...d, plans: [] }), {})) && /No task is open/.test(P.allProjectsHtml(model({ ...d, plans: [] }), {})), 'without a plan the projects come first');

  console.log('§1b a finished plan');
  await plan('old-plan', [`- [x] T-001 Ready | status: merged | by: ${CA}`]);
  const fin = await A.allProjects({}, now + 60000);
  ok(fin.plans.some((p) => p.project === 'old-plan') && M.pageModel(fin).plans.at(-1).over === true, 'finished just now: it keeps its line, after the open ones', fin.plans.map((p) => p.project));
  const late = await A.allProjects({}, now + 15 * 24 * H);
  ok(!late.plans.some((p) => p.project === 'old-plan') && late.rows.some((r) => r.project === 'old-plan'), 'after 14 days it is a row like the others');

  {
    // Following the guide, 24 December: the press opened Setup's first page, and no project was offered.
    const TG = await import('../src/public/next/views/setup/target.js');
    ok(/id="ap-orchestrate"[^>]*data-ap-act="orchestrate"|data-ap-act="orchestrate"[^>]*id="ap-orchestrate"/.test(html), 'Orchestrate a project… asks which one');
    const doors = [...P.orchestrateBody(m).matchAll(/data-setup-door="([^"]+)"/g)].map((x) => JSON.parse(x[1].replace(/&quot;/g, '"')));
    ok(doors.length === 6 && new Set(doors.map((x) => x.args.project)).size === 6 && !doors.some((x) => x.args.project === 'exhibit-site'), '★ every project without a plan is offered, also those behind All', doors);
    ok(doors.every((x) => { const t = TG.setupTarget(x); return t && t.flow === 'orchestrate' && t.args.domain === D && t.args.project === x.args.project; }), '★ and each leads to its own Orchestrate', doors[0]);
    ok(/has a plan already/.test(P.orchestrateBody({ ...m, rows: [] })) && /No project has a save yet/.test(P.orchestrateBody({ ...m, rows: [], plans: [] })), 'nothing to choose: said');
  }
  {
    // The same walk: an agent the plan names and that never saved here stood as "antigravity/travel-macbook-cc22dd".
    const OV = await import('../src/brain/orchestration-view.js');
    const { SPEC_FILENAME } = await import('../src/brain/spec.js');
    // Written by a plan on another computer, whose agents have not saved here yet: so the file is changed by hand.
    await plan('reading-room', [`- [ ] T-001 One | status: todo | by: ${CA}`, `- [ ] T-002 Two | status: todo | by: ${CA}`, `- [ ] T-003 Three | status: todo | by: ${CA}`]);
    const f = path.join(DOM, D, 'state', 'reading-room', 'claude-code', ME, SPEC_FILENAME); let text = readFileSync(f, 'utf8');
    text = text.replace(`T-001 One | status: todo | by: ${CA}`, `T-001 One | status: todo | by: opencode/${WW.THERE}`).replace(`T-002 Two | status: todo | by: ${CA}`, 'T-002 Two | status: todo | by: codex/some-machine-99aa88').replace(`T-003 Three | status: todo | by: ${CA}`, `T-003 Three | status: todo | by: ${CA} | review: antigravity/${WW.THERE}`);
    writeFileSync(f, text);
    const t = (await OV.tasksPayload(D, 'reading-room')).tasks;
    ok(t[0].by === 'OpenCode · Travel MacBook' && t[2].review === 'Antigravity · Travel MacBook', '★ an agent that never saved: its name and its computer’s name', t.map((x) => [x.by, x.review]));
    ok(t[1].by === 'Codex · not seen yet', '★ and where the computer is not known either: not seen yet, never the id', t[1].by);
  }
  console.log('§7 the route');
  const express = (await import('express')).default; const app = express();
  app.use('/api/all-projects', (await import('../src/routes/all-projects.js')).default);
  const srv = http.createServer(app); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const get = async (q, h = {}) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/all-projects${q}`, { headers: h }); return { s: r.status, j: await r.json().catch(() => null) }; };
  ok((await get('')).j.ok === true && (await get('?since=2026-12-01T10:00:00.000Z')).s === 200, 'answers');
  ok((await get('?since=yesterday')).s === 400 && (await get('?domain=x')).s === 400 && (await get('?since=1&since=2')).s === 400, 'refuses what it does not know');
  ok((await get('', { 'Sec-Fetch-Site': 'cross-site' })).s === 403, 'refuses another website', await get('', { 'Sec-Fetch-Site': 'cross-site' }));
  await new Promise((r) => srv.close(r));
} catch (e) { fail++; console.log('  ✗ ' + (e && e.stack)); }
rmSync(TMP, { recursive: true, force: true });
console.log('\n' + (fail ? '✗' : '✓') + ` test-all-projects: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
