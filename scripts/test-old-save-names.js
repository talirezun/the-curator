#!/usr/bin/env node
// v4.24.0 GUARD: a project of some months (30 old save names of one agent, scripts/test-helpers/work-world.mjs
// writeLongProject) through the store, the Tasks answer, Setup's Orchestrate, Setup's list and Who builds what: one row
// per real agent and computer; what was planned, assigned or left out under an old name keeps working; reading writes nothing.
import './test-helpers/format-globals.js';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import * as WW from './test-helpers/work-world.mjs';

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-old-names-'));
const domains = path.join(base, 'domains'); const ud = path.join(base, 'ud'); const home = path.join(base, 'home');
for (const d of [domains, ud, home]) mkdirSync(d);
Object.assign(process.env, { HOME: home, CURATOR_TEST_USER_DATA_DIR: ud, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_SETUP_HOME: home, CURATOR_NO_OPEN: '1' });
writeFileSync(path.join(ud, '.curator-config.json'), JSON.stringify({ computerName: 'Studio Mac' }), { mode: 0o600 });
let pass = 0; let fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 900))); } };
{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
try {
  const WS = await import('../src/brain/working-state.js');
  const OV = await import('../src/brain/orchestration-view.js');
  const { orchestrateItems } = await import('../src/routes/setup-overview.js');
  const O = await import('../src/public/next/views/setup/flows/orchestrate.js');
  const T = await import('../src/public/next/views/projects/tasks.js');
  const D = 'projects'; const P = WW.LONG_PROJECT; const HERE = WS.machineId(); const now = Date.now();
  WW.writeDomain(domains, D, [P, 'one-agent']);
  const made = WW.writeLongProject(domains, now, { here: HERE });
  WW.oldNames(5).forEach((n, i) => WW.writePair(domains, { domain: D, project: 'one-agent', scope: n, machine: HERE, saves: [{ at: now - i * WW.HOUR, harness: 'Claude Code', headline: 'x' }] }));
  const sum = (dir) => { const h = createHash('sha256'); const walk = (p) => { for (const n of readdirSync(p).sort()) { const f = path.join(p, n); if (statSync(f).isDirectory()) walk(f); else h.update(f).update(readFileSync(f)); } }; walk(dir); return h.digest('hex'); };
  const words = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const rowsOf = (h, act) => [...String(h).matchAll(new RegExp('<(?:button|label)[^>]*su-opt[\\s\\S]*?</(?:button|label)>', 'g'))].map((x) => x[0]).filter((x) => x.includes('data-su-act="' + act + '"'));
  const flowApi = (posts) => ({ get: async (u) => (/\/tasks$/.test(u) ? OV.tasksPayload(D, P) : null), render() {}, focus: () => true, changed() {}, copy() {},
    // The server's two steps (v4.26.0): a ticket for the choice, then the press with it.
    post: async (u, b) => { if (/\/ticket$/.test(u)) { posts.held = b; return { ok: true, ticket: 't' }; } posts.push(posts.held); const r = await WS.setOrchestration(D, P, posts.held); return { ...r }; } });
  const open = async (posts = []) => { const st = O.flow.init({ args: { domain: D, project: P } }); const api = flowApi(posts); await O.flow.load(st, api); return { st, api, posts, html: () => O.flow.html(st, { wide: true }) }; };
  const el = (v, checked) => ({ checked, getAttribute: () => v });

  console.log('\n1. the first time');
  const before = sum(domains);
  const t0 = await OV.tasksPayload(D, P);
  ok(t0.agents.length === made.rows && t0.agents.flatMap((a) => a.names).length === made.names, 'the Tasks answer: 4 agents, and all 34 save names in them', t0.agents.map((a) => a.name));
  const s = await open(); let h = s.html();
  ok(rowsOf(h, 'plan').length === 4 && rowsOf(h, 'build').length === 3, 'Setup: 4 to pick who plans, 3 to build', words(h).slice(0, 600));
  ok(/checked/.test(rowsOf(h, 'build').find((x) => /Antigravity · Studio/.test(x))) && !/ checked/.test(rowsOf(h, 'build').find((x) => /OpenCode/.test(x))), 'ticked: who saved in the last 14 days; not the one of 70 days ago', rowsOf(h, 'build').map(words));
  ok(words(h).includes(O.FIRST_RULE), 'the rule is said where the ticks stand');
  ok(sum(domains) === before, 'opening the page wrote nothing');
  const it = await orchestrateItems();
  ok(/^4 agents use this project, on 2 computers/.test(it.find((x) => x.id.endsWith('/' + P)).summary.simple), 'Setup’s line counts agents, not save names', it.map((x) => x.summary));
  ok(!it.some((x) => x.id.endsWith('/one-agent')) && (await OV.tasksPayload(D, 'one-agent')).eligible === false, 'five save names of one agent are nothing to orchestrate');
  const keepOnly = O.firstOut([{ agent: 'a/m', lastSaved: null }, { agent: 'b/m', lastSaved: new Date(now - 90 * 86400e3).toISOString() }, { agent: 'c/m', lastSaved: new Date(now - 80 * 86400e3).toISOString() }], 'a/m', now);
  ok(!keepOnly.has('c/m') && keepOnly.has('b/m'), 'when all are old, the one that saved last stays ticked');

  console.log('\n2. a tick, written and read again');
  await O.flow.press('build', el(t0.agents.find((a) => /OpenCode/.test(a.name)).agent, true), s.st, s.api);
  await O.flow.press('build', el(t0.agents.find((a) => a.name === 'Antigravity · Studio Mac').agent, false), s.st, s.api);
  await O.flow.press('go', el(''), s.st, s.api);
  ok(s.posts.length === 1 && s.posts[0].orchestrator === 'claude-code/' + HERE && s.posts[0].excluded.join() === 'antigravity/' + HERE, 'written: the agent’s newest name plans; only the unticked one is left out', s.posts);
  let t = await OV.tasksPayload(D, P);
  ok(t.on && t.orchestration.agents.length === 4 && t.orchestration.agents.find((a) => a.role === 'excluded').name === 'Antigravity · Studio Mac', 'read again the same');

  console.log('\n3. set up by an older version, under old names');
  const NAMES = WW.oldNames().map((n) => n + '/' + HERE);
  const w = await WS.setOrchestration(D, P, { on: true, orchestrator: NAMES[7], excluded: [NAMES[1], NAMES[2], 'opencode/' + WW.THERE], expect: 1 });
  ok(w.ok === true, 'the store takes an old name', w);
  const spec = await WS.saveSpec(D, P, { scope: NAMES[7].split('/')[0], harness: 'Claude Code', baseVersion: 0, text: `# Spec: Exhibit\n\n## Goal\n\nThe site runs without the internet.\n\n## Tasks\n\n- [ ] T-001 Captions | status: todo | by: ${NAMES[3]}\n- [ ] T-002 Offline test | status: merged | by: antigravity/${WW.THERE}\n` });
  ok(spec.ok === true, 'a plan of that time', spec);
  t = await OV.tasksPayload(D, P);
  const claude = t.orchestration.agents.filter((a) => /Claude/.test(a.name));
  ok(claude.length === 1 && claude[0].role === 'orchestrator' && claude[0].agent === NAMES[7], 'the agent that plans is one row and keeps its stored name', claude.map((a) => [a.name, a.role, a.agent]));
  const html = () => words(T.tasksPanel(T.tasksModel(t, {}), { resp: t }));
  ok(/Claude app .*?To do Captions/.test(html().split('Copy')[0]) || /Claude app.*Captions/.test(html()), 'a task given to an old name stands in its agent’s box', html());
  ok(T.tasksModel(t, {}).sentence === 'Orchestrated: one agent plans, 3 build.', 'the sentence counts the boxes', T.tasksModel(t, {}).sentence);
  const kept = readFileSync(path.join(domains, D, 'state', P, 'project.json'), 'utf8');
  const s2 = await open();
  ok(readFileSync(path.join(domains, D, 'state', P, 'project.json'), 'utf8') === kept, 'opening it changes nothing');
  await O.flow.press('change', el(''), s2.st, s2.api); await O.flow.press('go', el(''), s2.st, s2.api);
  ok(s2.posts[0].orchestrator === NAMES[7] && s2.posts[0].excluded.slice().sort().join() === [NAMES[1], NAMES[2], 'opencode/' + WW.THERE].sort().join(), 'saved again without a change: the same planner, the same names left out', s2.posts);

  console.log('\n3b. what the agent that plans gets over the MCP');
  const MCP = await import('../mcp/tools/working-state.js');
  const STORAGE = { domainsDir: domains };
  const ask = (scope, more = {}) => MCP.getProjectContextHandler({ domain: D, project: P, scope, ...more }, STORAGE);
  const before3 = sum(domains);
  const r = await ask(NAMES[7].split('/')[0]); const got = (r.orchestration || {}).agents || [];
  ok(got.length === 4 && got.filter((a) => /^Claude/.test(a.name)).length === 1, '4 lines, one per agent and computer, not 34', got.map((a) => [a.agent, a.name]));
  const mine = got.find((a) => a.role === 'orchestrator');
  ok(mine && mine.agent === NAMES[7] && mine.tasks.some((x) => x.id === 'T-001' && x.by === NAMES[3]) && mine.other_names.join() === 'claude-code/' + HERE, 'the one who plans under its stored name; a task under another name says which; the name in use now is there', mine);
  ok(got.every((a) => { const [sc, ma] = a.agent.split('/'); return statSync(path.join(domains, D, 'state', P, sc, ma)).isDirectory(); }) && got.find((a) => a.name === 'Antigravity · Studio Mac').headline, 'every name is a real one, with its newest headline');
  ok(got.find((a) => /OpenCode/.test(a.name)).role === 'excluded', 'who is left out reads so');
  const cheap = await ask(NAMES[7].split('/')[0], { include: 'index', seen_hashes: { 'SPEC.md': r.orchestration.spec.sha256 } });
  ok(cheap.orchestration.agents.length === 4 && !('headline' in cheap.orchestration.agents[0]), 'the cheap check-in the same', cheap.orchestration.agents);
  ok(sum(domains) === before3, 'reading wrote nothing');
  const upd = (by) => `# Spec: Exhibit\n\n## Goal\n\nThe site runs without the internet.\n\n## Tasks\n\n- [ ] T-001 Captions | status: todo | by: ${by}\n- [ ] T-002 Offline test | status: merged | by: antigravity/${WW.THERE}\n`;
  const sv = (v, by) => MCP.saveSpecHandler({ domain: D, project: P, scope: NAMES[7].split('/')[0], base_version: v, text: upd(by) }, STORAGE);
  const s1 = await sv(1, got.find((a) => a.name === 'Antigravity · Studio Mac').agent); const s9 = await sv(2, NAMES[9]);
  ok(s1.ok === true && s9.ok === true, 'save_spec takes the name of a line, and still every old one', [s1, s9]);

  console.log('\n4. a finished plan: who had no task is not green');
  t = JSON.parse(JSON.stringify(await OV.tasksPayload(D, P)));
  t.tasks = t.tasks.filter((x) => x.id === 'T-002'); t.counts = { ...t.counts, todo: 0, merged: 1 }; t.needsYou = [];
  const boxes = [...T.tasksPanel(T.tasksModel(t, {}), { resp: t }).matchAll(/<li class="lv-b"[\s\S]*?<\/li>/g)].map((x) => x[0]);
  const idle = boxes.find((x) => /Antigravity<\/strong>this computer/.test(x)); const won = boxes.find((x) => /Antigravity<\/strong>Travel/.test(x));
  ok(idle && /No task/.test(idle) && /data-k="off"/.test(idle) && !/data-state="ready"|merged/.test(idle), 'no work: “No task”, no green, no tick', words(idle || ''));
  ok(won && /1 merged/.test(words(won)) && /data-k="done"/.test(won), 'its work: “1 merged”', words(won || ''));

  console.log('\n5. many left out');
  const many = Array.from({ length: 90 }, (_, i) => ({ scope: 'old-' + i, machine: HERE }));
  ok(WS.normaliseOrchestration({ on: true, orchestrator: { scope: 'a', machine: HERE }, excluded: many }).excluded.length === 90, 'more than 64 save names left out are kept');
} catch (e) { fail++; console.log('  ✗ ' + (e && e.stack)); }
rmSync(base, { recursive: true, force: true });
console.log('\n' + (fail ? '✗' : '✓') + ` test-old-save-names: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
