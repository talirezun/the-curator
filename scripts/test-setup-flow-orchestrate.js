#!/usr/bin/env node
/**
 * test-setup-flow-orchestrate.js — OFFLINE. v4.18.0 (contract §6/§7/§9,
 * pictures 02a–02d): Setup's "Orchestrate this project" flow, driven in plain
 * Node with fixtures shaped exactly like contract §6, through a fake `api`.
 *
 *   §1 the door: target.js accepts `orchestrate {domain, project}` and the
 *      `orchestrate:<d>/<p>` item; the flow is registered; model.js's line
 *   §2 step 1 Who plans: one radio per agent (harness · computer, lab, in use
 *      now), the merge rule said ONCE, Continue the one primary
 *   §3 step 2 Who builds: every other agent ticked, the other computer's note
 *      (kept in step vs Back up now), "Orchestrate ‹project›"
 *   §4 the write: a ticket for {on, orchestrator, excluded, expect}, then ONE POST …/orchestration {ticket}
 *      and nothing else; a refusal ("moved") is said and the answer re-read
 *   §5 done: the outcome, Undo, Copy "continue" prompt (the one primary),
 *      where to turn it off; setup-changed said once
 *   §6 already on: Turn it off sends {on:false, expect}
 *   §7 G1/G7 on every screen, Simple and Pro; never Pro-only; the add-computer
 *      lane card (Q6): ONE press turns the fast lane on, Not now leaves it off
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { screenFaults } from './test-helpers/screen-controls.js';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}
const O = await import('../src/public/next/views/setup/flows/orchestrate.js');
const AC = await import('../src/public/next/views/setup/flows/add-computer.js');
const { FLOWS } = await import('../src/public/next/views/setup/flows/index.js');
const TG = await import('../src/public/next/views/setup/target.js');
const SM = await import('../src/public/next/views/setup/model.js');

let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')); } };
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const FX = (n) => JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/tasks-v4180', n), 'utf8'));
const primaries = (h) => (String(h).match(/class="[^"]*\bbtn-primary\b[^"]*"/g) || []).filter((c) => !/\bbtn-xs\b/.test(c)).length;

/** A fake flow api: records every request; answers from `routes`. */
function fakeApi(routes) {
  const calls = [];
  const said = [];
  const api = {
    calls, said,
    get: async (u) => { calls.push(['GET', u]); const r = routes['GET ' + u]; return typeof r === 'function' ? r() : r === undefined ? null : JSON.parse(JSON.stringify(r)); },
    post: async (u, b) => { calls.push(['POST', u, b]); const r = routes['POST ' + u]; return typeof r === 'function' ? r(b) : r; },
    render: () => {}, focus: () => true, changed: (d) => said.push(d), copy: async (t) => { calls.push(['COPY', t]); return true; },
    overview: () => null, finish: () => {}, open: () => {}, page: () => {},
  };
  return api;
}
const TASKS = '/api/memory/work/ticket-search/tasks';
const ORCH = '/api/memory/work/ticket-search/orchestration';
const TICKET = ORCH + '/ticket';
/** The server's ticket route: t1, t2, … one per question. */
const tickets = () => { let n = 0; return () => ({ ok: true, ticket: 't' + (++n) }); };
const settled = () => new Promise((r) => setTimeout(r, 5));
const screen = (st, pro) => '<div class="su-panel">' + O.flow.html(st, { pro }) + '</div>';

section('§1 the door');
{
  const t = TG.setupTarget({ section: 'orchestrate', item: 'orchestrate:work/ticket-search', flow: 'orchestrate', args: { domain: 'work', project: 'ticket-search' } });
  ok(t.valid && t.flow === 'orchestrate' && t.section === 'orchestrate' && t.args.project === 'ticket-search', 'target.js: orchestrate {domain, project} is a valid door', t);
  ok(TG.sectionOfItem('orchestrate:work/ticket-search') === 'orchestrate' && TG.sectionOfItem('orchestrate:../x') === null, 'the item grammar orchestrate:<domain>/<project> (and nothing else)');
  ok(!TG.setupTarget({ flow: 'orchestrate', args: { domain: 'work' } }).valid, 'CONTROL: a missing project falls back to the section');
  ok(FLOWS.orchestrate === (await import('../src/public/next/views/setup/flows/orchestrate-start.js')).flow && O.flow.title === 'Orchestrate this project', 'the flow is registered under its id, titled by the glossary word');
  const off = SM.orchestrateLine('work', 'ticket-search', { tasks: FX('tasks-off.json') });
  ok(off && off.title === 'Orchestrate this project' && off.word === 'Off' && /4 agents use it/.test(off.sub), 'the project page line: "Orchestrate this project · Off" (picture 02a)', off);
  ok(SM.orchestrateLine('work', 'ticket-search', { tasks: FX('tasks-on.json') }).word === 'On', 'on: the same line says On');
  ok(SM.orchestrateLine('work', 'solo', { tasks: { ok: true, on: false, eligible: false, agents: [{}] } }) === null, 'one agent: no line (nothing to orchestrate)');
  ok(SM.sectionMarker({ id: 'orchestrate', state: 'off' }).word !== 'Coming next' && SM.sectionMarker({ id: 'orchestrate', state: 'coming' }).word === 'Coming next', 'Orchestrate is no longer "Coming next" (only an older server says so)');
}

section('§2–§5 off → step 1 → step 2 → the write → done');
{
  const api = fakeApi({ ['GET ' + TASKS]: FX('tasks-off.json'), 'GET /api/sync/lane': { ok: true, on: true, state: 'ok' },
    ['POST ' + TICKET]: tickets(), ['POST ' + ORCH]: (b) => ({ ok: true, version: 4, runId: 'su-20261214-abc' }) });
  const st = O.flow.init({ args: { domain: 'work', project: 'ticket-search' } });
  await O.flow.load(st, api);
  st.now = Date.parse('2026-12-14T09:40:00Z');   // the fixture's clock
  for (const pro of [false, true]) {
    const h = screen(st, pro);
    const w = words(h);
    ok(/Who plans · pick one/.test(w) && (h.match(/role="radio"/g) || []).length === 4, (pro ? 'Pro' : 'Simple') + ' step 1: one radio per agent', (h.match(/role="radio"/g) || []).length);
    ok(/Claude Code · MacBook Pro Anthropic · in use now/.test(w) && /Antigravity · Mac mini Google · 14 min ago/.test(w), 'each agent: harness · computer, its lab, in use now / its last save');
    ok(w.split(O.MERGE_RULE).length === 2, 'the merge rule is said ONCE, here (§9)');
    ok(primaries(h) === 1 && /Continue/.test(h), 'Continue is the one primary (G7)');
    ok(screenFaults(h, { pro }).length === 0, 'one control per action (G1)', screenFaults(h, { pro }));
  }
  ok(st.planner === 'claude-code/macbook-pro-862f5b', 'the first choice: the agent here in use now');
  await O.flow.press('plan', { getAttribute: () => 'codex/macbook-pro-862f5b' }, st, api);
  await O.flow.press('plan', { getAttribute: () => 'claude-code/macbook-pro-862f5b' }, st, api);
  await settled(); ok(!api.calls.some((c) => c[0] === 'POST'), 'nothing is asked for while the last button is not on screen');
  await O.flow.press('next', null, st, api);
  const h2 = screen(st, false);
  screen(st, true); await settled();
  ok(api.calls.filter((c) => c[1] === TICKET).length === 1, 'the last button is drawn: one ticket, also when it is drawn twice', api.calls);
  const w2 = words(h2);
  ok(st.step === 2 && (h2.match(/type="checkbox"/g) || []).length === 3 && (h2.match(/ checked/g) || []).length === 3, 'step 2: every other agent, already ticked');
  ok(/These agents take tasks from Claude Code/.test(w2) && /Antigravity and OpenCode work on the Mac mini\. Tasks reach them kept in step, within about 2 minutes/.test(w2), 'the other computer\'s note: kept in step (lane on)', w2);
  ok(/Orchestrate ticket-search/.test(h2) && primaries(h2) === 1 && screenFaults(h2, { pro: false }).length === 0, '"Orchestrate ticket-search" is the one primary; G1 clean');
  ok(/Back up now on both computers/.test(O.computersNote([{ agent: 'opencode/mac-mini-862f5b', name: 'OpenCode · Mac mini', here: false, computer: 'Mac mini' }], false)), 'lane off: the note says Back up now on both computers');
  await O.flow.press('build', { getAttribute: () => 'antigravity/mac-mini-4b1e', checked: false }, st, api);
  screen(st, false); await settled();
  await O.flow.press('go', null, st, api);
  const asked = api.calls.filter((c) => c[1] === TICKET); const posts = api.calls.filter((c) => c[1] === ORCH);
  ok(asked.length === 2 && JSON.stringify(asked[1][2]) === JSON.stringify({ on: true, orchestrator: 'claude-code/macbook-pro-862f5b', excluded: ['antigravity/mac-mini-4b1e'], expect: 3 }),
    '★ a tick was taken out: a second ticket, for exactly {on, orchestrator, excluded, expect} on screen', asked);
  ok(posts.length === 1 && JSON.stringify(posts[0][2]) === '{"ticket":"t2"}', '★ ONE write: POST …/orchestration with that ticket, nothing else', posts);
  ok(api.said.length === 1 && api.said[0].item === 'orchestrate:work/ticket-search', 'setup-changed is said once');
  for (const pro of [false, true]) {
    const h = screen(st, pro);
    const w = words(h);
    ok(/ticket-search is orchestrated\. Claude Code plans; Codex and OpenCode build\./.test(w), (pro ? 'Pro' : 'Simple') + ' done: the outcome names who plans and who builds (picture 02d)', w);
    ok(/Undo/.test(w) && /Next: say “continue” to Claude Code on this computer\. It writes the first tasks\./.test(w) && /To turn it off later, open this same Orchestrate line/.test(w), 'Undo, the one next thing, and where to turn it off');
    ok(/Your Mac mini learns this at the next Back up now on both computers\./.test(w) && !/kept in step/.test(w), 'the fast lane is on, and still: another computer learns who plans from Backup only', w);
    ok(primaries(h) === 1 && /Copy “continue” prompt/.test(w) && screenFaults(h, { pro }).length === 0, 'Copy "continue" prompt is the one primary; G1 clean');
    ok(/data-never-pro/.test(h), 'the outcome is said in both layouts (never Pro-only)');
  }
  await O.flow.press('copy-continue', null, st, api);
  ok(api.calls.some((c) => c[0] === 'COPY' && /ticket-search/.test(c[1]) && /get_project_context/.test(c[1])), 'Copy "continue" prompt copies the project\'s continue prompt');
}

section('§4b a refusal is said and the answer re-read');
{
  let reads = 0;
  const api = fakeApi({ ['GET ' + TASKS]: () => { reads++; return FX('tasks-off.json'); }, 'GET /api/sync/lane': null, ['POST ' + TICKET]: { ok: false, reason: 'moved', current: { version: 5 } } });
  const st = O.flow.init({ args: { domain: 'work', project: 'ticket-search' } });
  await O.flow.load(st, api);
  st.step = 2;
  await O.flow.press('go', null, st, api);
  ok(!st.done && /changed on another window or computer/.test(words(screen(st, false))) && reads === 2, '"moved": nothing is done, the refusal is said, the answer is read again');
  ok(/role="alert"/.test(screen(st, false)), 'the refusal is an alert in Simple');
  ok(!api.calls.some((c) => c[1] === ORCH), 'and nothing was sent to be saved');
}

section('§4c a ticket the server no longer takes');
{
  const old = 'This page has been open for more than 10 minutes. Look again.';
  let presses = 0;
  const api = fakeApi({ ['GET ' + TASKS]: FX('tasks-off.json'), 'GET /api/sync/lane': null, ['POST ' + TICKET]: tickets(), ['POST ' + ORCH]: () => (++presses === 1 ? { ok: false, reason: 'ticket_old', error: old } : { ok: true, version: 4, runId: 'su-y' }) });
  const st = O.flow.init({ args: { domain: 'work', project: 'ticket-search' } });
  await O.flow.load(st, api); st.step = 2; screen(st, false); await settled();
  await O.flow.press('go', null, st, api);
  ok(!st.done && !st.busy && words(screen(st, false)).includes(old), '★ its own sentence is said, nothing is done'); await settled();
  ok(api.calls.filter((c) => c[1] === TICKET).length === 2, 'and a new ticket is there');
  await O.flow.press('go', null, st, api);
  ok(st.done === 'on' && api.calls.filter((c) => c[1] === ORCH).map((c) => c[2].ticket).join() === 't1,t2', '★ the next press goes through with it', api.calls);
}
{
  // Two ticks in quick succession: the answers never cross, the last choice has the last ticket.
  const api = fakeApi({ ['GET ' + TASKS]: FX('tasks-off.json'), 'GET /api/sync/lane': null, ['POST ' + TICKET]: tickets(), ['POST ' + ORCH]: { ok: true, version: 4, runId: 'su-z' } });
  const slow = api.post; api.post = async (u, b) => { if (u === TICKET) await new Promise((r) => setTimeout(r, api.calls.length % 2 ? 1 : 20)); return slow(u, b); };
  const st = O.flow.init({ args: { domain: 'work', project: 'ticket-search' } });
  await O.flow.load(st, api); st.step = 2; screen(st, false);
  for (const a of ['antigravity/mac-mini-4b1e', 'codex/macbook-pro-862f5b']) { await O.flow.press('build', { getAttribute: () => a, checked: false }, st, api); screen(st, false); }
  await O.flow.press('go', null, st, api);
  const asked = api.calls.filter((c) => c[1] === TICKET); const sent = api.calls.find((c) => c[1] === ORCH);
  ok(['antigravity/mac-mini-4b1e', 'codex/macbook-pro-862f5b'].every((a) => asked[asked.length - 1][2].excluded.includes(a)) && sent[2].ticket === 't' + asked.length, '★ quick ticks: the press carries the ticket of what is on screen', api.calls);
}

section('§6 already on → Turn it off');
{
  const api = fakeApi({ ['GET ' + TASKS]: FX('tasks-on.json'), 'GET /api/sync/lane': { ok: true, on: false }, ['POST ' + TICKET]: tickets(), ['POST ' + ORCH]: { ok: true, version: 4, runId: 'su-x' } });
  const st = O.flow.init({ args: { domain: 'work', project: 'ticket-search' } });
  await O.flow.load(st, api);
  const h = screen(st, false);
  ok(/ticket-search is orchestrated\. Claude Code plans; Codex, Antigravity and OpenCode build\./.test(words(h)) && /Turn it off/.test(h) && /Change who plans/.test(h), 'on: who plans and builds, Change who plans, Turn it off');
  ok(screenFaults(h, { pro: false }).length === 0 && primaries(h) === 0, 'G1 clean, no primary (nothing to do)');
  await O.flow.press('off', null, st, api);
  const p = api.calls.find((c) => c[1] === TICKET);
  ok(p && JSON.stringify(api.calls.find((c) => c[1] === ORCH)[2]) === '{"ticket":"t1"}' && JSON.stringify(p[2]) === JSON.stringify({ on: false, expect: 3 }), 'Turn it off: {on:false, expect} (files stay)', p && p[2]);
  ok(/no longer orchestrated\. The Spec and every handoff stay\./.test(words(screen(st, false))), 'the outcome says the files stay');
}

section('§7 Add this computer: the fast lane\'s ONE consent (Q6, pictures 05a/05b)');
{
  const OV = { sections: [{ id: 'backup', items: [{ id: 'backup', state: 'ready' }] }] };
  const api = fakeApi({ 'GET /api/setup/connect/travel': { ok: true, lanes: [], others: [] }, 'GET /api/sync/lane': { ok: true, on: false, state: 'off' }, 'POST /api/sync/lane': (b) => ({ ok: true, on: b.on, state: b.on ? 'ok' : 'off' }) });
  api.overview = () => OV;
  const st = AC.flow.init({ step: 1 });
  await AC.flow.load(st, api);
  const h = '<div class="su-panel">' + AC.flow.html(st, { pro: false, overview: OV }) + '</div>';
  ok(/Keep your computers in step automatically\?/.test(words(h)) && /Handoffs and Tasks reach your other computers within about 2 minutes/.test(words(h)), 'step 1 asks the approved r3 question');
  ok(primaries(h) === 1 && /Keep them in step/.test(h) && !/su-continue/.test(h) && screenFaults(h, { pro: false }).length === 0, 'Keep them in step is the one primary while asked; G1 clean');
  ok(!api.calls.some((c) => c[0] === 'POST'), 'nothing is switched on by opening the step');
  await AC.flow.press('lane-on', { getAttribute: () => '' }, st, api);
  const posts = api.calls.filter((c) => c[0] === 'POST');
  ok(posts.length === 1 && posts[0][1] === '/api/sync/lane' && posts[0][2].on === true, 'ONE press → POST /api/sync/lane {on:true}');
  const h2 = '<div class="su-panel">' + AC.flow.html(st, { pro: false, overview: OV }) + '</div>';
  ok(/Your computers are kept in step/.test(words(h2)) && /Undo/.test(words(h2)) && /su-continue/.test(h2) && primaries(h2) === 1, 'after the press: the outcome, Undo, then Continue');
  const st2 = AC.flow.init({ step: 1 });
  const api2 = fakeApi({ 'GET /api/setup/connect/travel': { ok: true }, 'GET /api/sync/lane': { ok: true, on: false } });
  api2.overview = () => OV;
  await AC.flow.load(st2, api2);
  await AC.flow.press('lane-no', { getAttribute: () => '' }, st2, api2);
  ok(!api2.calls.some((c) => c[0] === 'POST') && /su-continue/.test(AC.flow.html(st2, { pro: false, overview: OV })), 'Not now: nothing written, Continue');
  const st3 = AC.flow.init({ step: 1 });
  const api3 = fakeApi({ 'GET /api/setup/connect/travel': { ok: true } });
  api3.overview = () => OV;
  await AC.flow.load(st3, api3);
  ok(!/su-lane-card/.test(AC.flow.html(st3, { pro: false, overview: OV })), 'a server without the lane route: the card is never asked');
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-setup-flow-orchestrate: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
