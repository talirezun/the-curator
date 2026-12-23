#!/usr/bin/env node
/**
 * test-project-pictures.js — OFFLINE (v4.24.0, owner 2026-12-23): PRO'S PROJECT PAGE HAS ITS PICTURES (views/projects/pictures/,
 * v4.22.0's, with the parts of test-panel.js that went with them), over the pictures' own invented world (fixtures/panel-v420).
 *
 *   §1 Who builds what in its full form: the strip, the boxes, the line's states, all done, the start, several people
 *   §2 handoffs over time: one line per REAL agent and computer (30 old save names are one), every dot a press, a merge
 *   §3 the last handoff and who can continue from it (a project without a plan)
 *   §4 how it travels
 *   §5 one press for one thing, and names are text
 */
import { miniDocument } from './test-helpers/mini-dom.js';
import { NOW, soloAnswer, teamAnswer, savesAnswer } from './fixtures/panel-v420/world.mjs';
import { screenFaults } from './test-helpers/screen-controls.js';

const V = '../src/public/next/views/projects/';
const [T, PN, B, OT, C, TR] = await Promise.all([import(V + 'tasks.js'), import(V + 'panel.js'), import(V + 'pictures/builds.js'), import(V + 'pictures/over-time.js'), import(V + 'pictures/continue.js'), import(V + 'pictures/travels.js')]);
let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1200)); } };
const section = (t) => console.log('\n' + t);
const doc = miniDocument();
const dom = (html) => { const el = doc.createElement('div'); el.innerHTML = html; return el; };
const words = (x) => (typeof x === 'string' ? dom(x) : x).textContent.replace(/\s+/g, ' ').trim();
const model = (r) => T.tasksModel(r, { now: NOW, domain: 'work', project: 'ticket-search' });
const panelOf = (r, o = {}) => PN.panelModel(r, model(r), { now: NOW, ...o });
const isHere = (x) => /macbook/.test(x);
const side = { width: 980, now: NOW, isHere, hereName: 'MacBook Pro', machineName: (m) => (/mini|^m$/.test(m) ? 'Mac mini' : m) };

section('§1 Who builds what, in full');
{
  const d = dom(B.whoBuildsHtml(panelOf(soloAnswer('day'))));
  ok(/1 of 6 merged/.test(words(d)) && d.querySelectorAll('.lv-strip [data-task][data-kit-row-open]').length === 6, '★ the strip: one press per task, and how many are merged', words(d).slice(0, 200));
  const boxes = [...d.querySelectorAll('.lv-b')].map(words);
  ok(boxes.length === 2 && /^AGAntigravity/.test(boxes[0]) && /^CXCodex/.test(boxes[1]), 'a box per agent that builds, by name; the planner has none', boxes);
  ok(/In progress.*T-004Clean print.*then T-006/.test(boxes[0]) && /Blocked.*T-003.*Waits for your answer\..*then T-005/.test(boxes[1]), '★ each box: its task, one sentence, what comes after', boxes);
  ok([...d.querySelectorAll('.lv-b')].map((x) => x.dataset.k).join() === 'live,need' && [...d.querySelectorAll('.lv-b')].every((x) => x.dataset.pnOpen), 'the line of a working agent, and of one that waits for you; a press on a box is its task');
  ok(/Claude Code plans · this computer/.test(words(d)) && !!d.querySelector('#prj-goal'), 'who plans, where, and the goal that opens the plan', words(d).slice(0, 500));
  const f = dom(B.whoBuildsHtml(panelOf(soloAnswer('done')), { lead: true }));
  ok(/All 6 tasks merged/.test(words(f)) && /Who built it/.test(words(f)) && /3 merged/.test(words(f)) && !/\b0 merged/.test(words(f)), 'everything merged: who built what, never "0 merged"', words(f).slice(0, 500));
  const idle = soloAnswer('done'); idle.orchestration.agents.push({ agent: 'opencode/m', name: 'OpenCode · Mac mini', harness: 'opencode', role: 'worker', here: false, computer: 'Mac mini', lastSaved: new Date(NOW).toISOString(), presence: null });
  const ib = [...dom(B.whoBuildsHtml(panelOf(idle))).querySelectorAll('.lv-b')].map((x) => [x.dataset.k, words(x)]).find((x) => /OpenCode/.test(x[1]));
  ok(ib && ib[0] === 'off' && /No task/.test(ib[1]), '★ an agent that built nothing has no green tick', ib);
  const old = soloAnswer('day'); const a = old.orchestration.agents.find((x) => x.harness === 'codex'); a.names = [a.agent, 'old-name/m']; for (const t of old.tasks) if (t.byAgent === a.agent) t.byAgent = 'old-name/m';
  ok([...dom(B.whoBuildsHtml(panelOf(old))).querySelectorAll('.lv-b')].some((x) => /Codex.*T-003/.test(words(x))), 'a task given to an old save name stands with its agent');
  const s = dom(B.whoBuildsHtml(panelOf(soloAnswer('start')), { lead: true }));
  ok(/Start here/.test(words(s)) && /Tell Claude Code what you want to reach/.test(words(s)) && /Copy the text/.test(words(s.querySelector('.btn-primary'))) && !s.querySelector('#prj-earlier'), 'just turned on: the next step with its copy button');
  const team = panelOf(teamAnswer());
  ok(B.whoBuildsHtml(team) === PN.panelHtml(team), 'several people keep the board, as in Default');
}

section('§2 handoffs over time');
{
  const t = OT.overTimeModel(panelOf(teamAnswer()), { ...side, saves: savesAnswer('team') });
  ok(t.label === 'Handoffs · today' && t.lanes.length === 6 && t.lanes[0].name === 'Ana Kos' && t.lanes[1].sub === 'latest save per task', 'a Team project: a line per person; what is known of the others is said', t.lanes);
  ok(t.saves.filter((s) => s.lane === 'p200' && !s.done).map((s) => s.key).join() === 't:T-015,t:T-024,t:T-017' && new Set(t.saves.map((s) => s.key)).size === t.saves.length, 'another person: one save per task, and its press is the task');
  const g = OT.overTimeModel(panelOf(soloAnswer('merged')), { ...side, saves: savesAnswer('merge') });
  ok(g.saves.at(-1).done === true && g.saves.at(-1).caption === 'T-002' && g.lanes.find((l) => l.id === g.saves.at(-1).lane).sub === 'Antigravity', '★ a merge GitHub reports stands on the line of the one who built it', g.lanes);
  ok(g.lanes.filter((l) => / · plans$/.test(l.sub)).length === 1 && / · plans$/.test(g.lanes[0].sub), 'who plans stands first', g.lanes);
  // A real project: 30 old save names of one agent on one computer, a Claude that does not say which, another computer.
  const at = (min) => new Date(NOW - min * 60e3).toISOString();
  const sv = (min, label, stream, machine, o) => ({ at: at(min), label, harnessId: label.toLowerCase().replace(/ .*/, ''), machine, stream, headline: 'h' + min, ...o });
  const saves = Array.from({ length: 30 }, (x, i) => sv(5 + i * 9, 'Claude app', 'session-' + i, 'macbook')).concat([sv(300, 'Claude', 'main', 'macbook'), sv(40, 'Codex', 'codex', 'm'), sv(70, 'Codex', 'old-codex', 'm')]);
  const one = OT.overTimeModel(null, { ...side, saves: { ok: true, saves } });
  ok(one.lanes.length === 2 && one.lanes.map((l) => l.name + ' ' + l.sub).join('|') === 'MacBook Pro Claude app|Mac mini Codex', '★ without a plan, 33 saves under 33 names: two lines, one per real agent and computer', one.lanes);
  const h = OT.overTimeHtml({ model: one, width: 980, wayHtml: TR.travelPress({}) });
  const dots = dom(h).querySelectorAll('[data-save-key]');
  ok(dots.length > 1 && [...dots].every((x) => x.tagName === 'BUTTON' && x.getAttribute('aria-label')) && [...one.byKey.keys()].length === one.saves.length, '★ every circle is a press that says what it is (' + dots.length + ')');
  ok(/33 saves in the chain/.test(words(h)), 'and all 33 are counted in words', words(h).slice(0, 300));
  ok(/Reading the saves…/.test(words(OT.overTimeHtml({ reading: true }))) && /could not be read/.test(words(OT.overTimeHtml({ error: 'x' }))) && /No save yet/.test(words(OT.overTimeHtml({}))), 'still reading, not read and no save are three things');
  ok(OT.overTimeModel(null, { ...side, saves: null }) === null && OT.overTimeModel(null, { ...side, saves: { ok: true, saves: [] } }) === null, 'no line without a save');
  ok(['Today', '7 days', '30 days', 'All'].every((w) => words(h).includes(w)), 'the ranges');
}

section('§3 the last handoff and who can continue');
{
  const last = { by: 'Codex · this Mac · 11:51', text: '## Where things stand\n\nThe offline queue is merged.\n\n## Next steps\n\n- the field app\n- the print view\n', headline: 'Offline queue merged', targetId: 'prj-note-open' };
  const picks = [{ id: 'codex', mono: 'CX', name: 'Codex', kind: 'ready', word: 'Can continue', live: true, openId: 'harness:codex', targetId: 'prj-pick-codex' },
    { id: 'antigravity', mono: 'AG', name: 'Antigravity', sub: 'used 1 week ago', kind: 'needs-you', word: 'No skills', door: { section: 'connect', item: 'harness:antigravity', flow: 'skills', label: 'Add skills' }, openId: 'harness:antigravity', targetId: 'prj-pick-antigravity' }];
  const h = C.whoCanContinueHtml({ last, picks }); const d = dom(h);
  ok(/The offline queue is merged\..*Next: the field app and 1 more.*Read it all/.test(words(d)) && !!d.querySelector('#prj-history-open'), '★ the handoff’s own words, what is next, Read it all and Every save', words(d).slice(0, 400));
  ok(d.querySelectorAll('.kit-ho-pick').length === 2 && d.querySelectorAll('.kit-ho-line').length === 2 && /is-done/.test(h) && /is-need/.test(h), '★ a line to each agent, in the colour of its state');
  ok(d.querySelectorAll('[data-kit-row-open="agents"]').length === 2 && /data-setup-door="[^"]*antigravity/.test(h), 'an agent opens the panel of all agents; a missing step leads into Setup', h.slice(-900));
  ok(!/Copy/.test(words(d)), 'the page’s Copy “continue” is not drawn a second time');
  ok(!/Can continue/.test(words(C.whoCanContinueHtml({ last, picks, checking: true })).replace(/Who can continue/g, '')), 'while this computer is still checked, nobody is said to be able');
  ok(C.whoCanContinueHtml({ last: null, picks }) === '' && /is-alone/.test(C.whoCanContinueHtml({ last, picks: [] })), 'no handoff: no card; no agent: the handoff alone');
}

section('§4 how it travels');
{
  const m = { here: { name: 'Studio Mac', live: true }, others: [{ name: 'Travel MacBook', asOf: new Date(NOW - 9e5).toISOString(), via: 'backup' }], lanes: [{ id: 'backup', route: 'curator', state: 'ok', through: 'your GitHub', carries: ['handoffs'], moved: { what: 'A handoff arrived', at: new Date(NOW).toISOString() } }, { route: 'here', state: 'ok', carries: ['originals'] }] };
  const h = TR.howItTravelsHtml(m);
  ok(/Studio Mac/.test(h) && /Travel MacBook/.test(h) && (h.match(/data-travel-moved="1"/g) || []).length === 1, 'the computers, the ways, and one thing that moved', words(h));
  ok(!/data-travel-moved=/.test(TR.howItTravelsHtml({ ...m, lanes: m.lanes.map(({ moved, ...l }) => l) })) && TR.howItTravelsHtml(null) === '' && TR.travelPress(null) === '', 'nothing moved: nothing moves; not read: nothing drawn');
}

section('§5 together, and hostile');
{
  const p = panelOf(soloAnswer('day'));
  const saves = savesAnswer('day');
  const page = B.whoBuildsHtml(p) + OT.overTimeHtml({ model: OT.overTimeModel(p, { ...side, saves }), width: 980, wayHtml: TR.travelPress({}) });
  ok(!screenFaults(page).length, 'with a plan: no two presses for one thing', screenFaults(page));
  const evil = soloAnswer('day'); evil.tasks[0].title = '<img src=x onerror=1>'; evil.orchestration.agents[1].name = '<script>x</script> · y';
  const es = savesAnswer('day'); es.saves[0].headline = '"><img src=x>'; es.saves[0].label = '<b>evil';
  const h = B.whoBuildsHtml(panelOf(evil)) + OT.overTimeHtml({ model: OT.overTimeModel(null, { ...side, machineName: () => '<i>pc', saves: es }), width: 980 });
  ok(!/<img|<script|<b>evil|<i>pc/.test(h), '★ titles, headlines, names of agents and computers are text');
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
