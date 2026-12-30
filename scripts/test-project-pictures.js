#!/usr/bin/env node
/**
 * test-project-pictures.js — OFFLINE (v4.24.0, owner 2026-12-23): PRO'S PROJECT PAGE HAS ITS PICTURES (views/projects/pictures/,
 * v4.22.0's, with the parts of test-panel.js that went with them), over the pictures' own invented world (fixtures/panel-v420).
 *
 *   §1 Who builds what in its full form: the strip, the boxes, the line's states, all done, the start, several people
 *   §2 handoffs over time: one line per REAL agent and computer (30 old save names are one), every dot a press, a merge
 *   §3 the last handoff and who can continue from it (a project without a plan)
 *   §4 how it travels
 *   §5 the three tabs: what stands in each, their states, needs never out of sight, Default's one page
 *   §6 names are text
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
  const cells = (t) => t.lanes.flatMap((l) => l.cells.filter(Boolean).map((c) => ({ lane: l.id, ...c })));
  const t = OT.overTimeModel(panelOf(teamAnswer()), { ...side, saves: savesAnswer('team') });
  ok(t.columns.length === 7 && t.columns[6].label === 'today' && t.lanes.length === 6 && t.lanes[0].name === 'Ana Kos' && t.lanes[1].sub === 'latest save per task', 'seven days; a Team project: a line per person, and what is known of the others is said', t.lanes.map((l) => [l.name, l.sub]));
  const p200 = cells(t).filter((c) => c.lane === 'p200');
  ok(p200.length > 0 && p200.every((c) => c.key.split('+').every((k) => /^t:T-\d+$/.test(k))), 'another person: the press on a sign is the task', p200);
  const g = OT.overTimeModel(panelOf(soloAnswer('merged')), { ...side, saves: savesAnswer('merge') });
  const ag = g.lanes.find((l) => l.sub === 'Antigravity');
  ok(ag && /Merged on GitHub: T-002/.test(ag.cells[6].title) && ag.cells[6].numbers.includes('T-002'), '★ a merge GitHub reports stands on the line of the one who built it', g.lanes);
  ok(g.lanes.filter((l) => / · plans$/.test(l.sub)).length === 1 && / · plans$/.test(g.lanes[0].sub) && g.lanes[0].cells.some((c) => c && c.numbers.some((n) => /^Plan/.test(n))), 'who plans stands first, its plans by their number', g.lanes);
  // A real project: 30 old save names of one agent on one computer, a Claude that does not say which, another computer.
  const at = (min) => new Date(NOW - min * 60e3).toISOString();
  const sv = (min, label, stream, machine, o) => ({ at: at(min), label, harnessId: label.toLowerCase().replace(/ .*/, ''), machine, stream, headline: 'h' + min, ...o });
  const saves = Array.from({ length: 30 }, (x, i) => sv(5 + i * 90, 'Claude app', 'session-' + i, 'macbook')).concat([sv(300, 'Claude', 'main', 'macbook'), sv(40, 'Codex', 'codex', 'm'), sv(70, 'Codex', 'old-codex', 'm')]);
  const one = OT.overTimeModel(null, { ...side, saves: { ok: true, saves } });
  ok(one.lanes.length === 2 && one.lanes.map((l) => l.name + ' ' + l.sub).join('|') === 'MacBook Pro Claude app|Mac mini Codex', '★ without a plan, 33 saves under 33 names: two lines, one per real agent and computer', one.lanes.map((l) => [l.name, l.sub]));
  ok(one.total === 33 && cells(one).reduce((n, c) => n + c.count, 0) === 33 && cells(one).filter((c) => c.latest).length === 1 && [...one.byKey.values()].reduce((n, b) => n + b.saves.length, 0) === 33, '★ all 33 are counted, one sign is the latest, and each sign opens its saves');
  const h = OT.overTimeHtml({ model: one, days: 7, footHtml: '<b>F</b>' });
  const dots = [...dom(h).querySelectorAll('[data-save-key]')];
  ok(dots.length === cells(one).length && dots.every((x) => x.tagName === 'BUTTON' && /handoffs?, the newest/.test(x.getAttribute('aria-label')) && x.getAttribute('title')), 'every sign is a press that says what it is (' + dots.length + ')');
  ok(JSON.stringify(cells(OT.overTimeModel(null, { ...side, saves: { ok: true, saves } })).map((c) => c.key)) === JSON.stringify(cells(one).map((c) => c.key)), 'its name stays the same from paint to paint');
  const wide = OT.overTimeModel(null, { ...side, days: 30, asked: 7, saves: { ok: true, saves: [sv(60 * 24 * 9, 'Codex', 'codex', 'm')] } });
  ok(wide.note === 'No handoff in the last 7 days, so this shows 30.' && wide.lanes.length === 1 && wide.columns.length === 7, '★ nothing in 7 days: 30, and the picture says so (never "No handoff yet" while there is one)', wide);
  const all = OT.columnsOf('all', NOW - 90 * 86400e3, NOW); const m30 = OT.columnsOf(30, NOW, NOW);
  ok([all, m30].every((l) => l.length === 7 && l.every((c, i) => c.to > c.from && (!i || c.from === l[i - 1].to)) && l[6].to > NOW && l[0].from <= NOW - 29 * 86400e3), 'the stretches follow each other without a gap, up to today', all.map((c) => c.label));
  ok(/Reading the handoffs…/.test(words(OT.overTimeHtml({ reading: true }))) && /could not be read/.test(words(OT.overTimeHtml({ error: 'x' }))) && /No handoff yet/.test(words(OT.overTimeHtml({}))), 'still reading, not read and no save are three things');
  ok(OT.overTimeModel(null, { ...side, saves: null }) === null && OT.overTimeModel(null, { ...side, saves: { ok: true, saves: [] } }) === null, 'no line without a save');
}

const last = { by: 'Codex · Mac mini', text: '## Where things stand\n\nThe offline queue is **merged**.\n\n## Next steps\n\n- the field app\n- the print view\n\n## Open questions\n\n- which kiosk?\n\n## Traps\n\n- none\n', headline: 'Offline queue merged', targetId: 'mem-ws-active' };
const picks = [{ id: 'codex', mono: 'CX', name: 'Codex', kind: 'ready', word: 'Can continue', live: true, openId: 'harness:codex', targetId: 'prj-pick-codex' },
  { id: 'antigravity', mono: 'AG', name: 'Antigravity', sub: 'used 1 week ago', kind: 'needs-you', word: 'No skills', door: { section: 'connect', item: 'harness:antigravity', flow: 'skills', label: 'Add skills' }, openId: 'harness:antigravity', targetId: 'prj-pick-antigravity' }];
section('§3 the last handoff and who can continue');
{
  const h = C.whoCanContinueHtml({ last, mono: 'CX', picks }); const d = dom(h);
  ok(/Offline queue merged\s*The offline queue is merged\.\s*Next: the field app\s*2 next steps\s*1 open question\s*1 more part/.test(words(d)), '★ its headline, where it stands, what comes next, and how much more there is', words(d).slice(0, 400));
  ok(d.querySelectorAll('.kit-ho-pick').length === 2 && d.querySelectorAll('.kit-ho-line').length === 2 && /is-done/.test(h) && /is-need/.test(h), '★ a line to each agent, in the colour of its state');
  ok(/data-kit-row-open="note:latest"/.test(h) && (h.match(/data-kit-row-open="harness:/g) || []).length === 2 && /data-setup-door="[^"]*antigravity/.test(h), 'the handoff opens whole; an agent opens itself; a missing step leads into Setup');
  ok(!/Copy/.test(words(d)), 'the page’s Copy “continue” is not drawn a second time');
  ok(!/Can continue/.test(words(C.whoCanContinueHtml({ last, picks, checking: true })).replace(/Who can continue/g, '')), 'while this computer is still checked, nobody is said to be able');
  ok(C.whoCanContinueHtml({ last: null, picks }) === '' && /is-alone/.test(C.whoCanContinueHtml({ last, picks: [] })) && /Offline queue merged/.test(C.whoCanContinueHtml({ last: { ...last, text: null }, picks })), 'no handoff: no card; no agent: the handoff alone; its text not read yet: its headline stands');
}

section('§4 how it travels');
const way = { here: { name: 'Studio Mac', live: true }, others: [{ name: 'Travel MacBook', asOf: new Date(NOW - 9e5).toISOString(), via: 'backup' }], appClosedNote: 'The Curator carries changes while it is open.',
  lanes: [{ id: 'backup', route: 'curator', state: 'ok', through: 'GitHub', carries: ['brief', 'pages'], words: 'last backup 1 hr ago', moved: { what: 'A handoff arrived', at: new Date(NOW - 5e3).toISOString() } }, { route: 'git', state: 'ok', carries: ['CLAUDE.md'], through: 'git pull' }, { route: 'here', state: 'ok', carries: ['originals'] }] };
{
  const o = { domain: 'work', project: 'p', now: NOW };
  const h = TR.howItTravelsHtml(way, o); const d = dom(h);
  ok(/Studio Mac/.test(h) && /Travel MacBook/.test(h) && d.querySelectorAll('.pp-way').length === 3 && [...d.querySelectorAll('.pp-way button')].every((b) => b.getAttribute('data-setup-door') || b.getAttribute('data-pp-act') === 'agents') && /id="prj-way-git" data-pp-act="agents"/.test(h), '★ the computers, and each way a press to the place that looks after it (the repository’s files: the tab Agents)', words(h));
  ok((h.match(/kl-run is-there/g) || []).length === 1 && !/kl-run/.test(TR.howItTravelsHtml(way, { ...o, now: NOW + 10 * 60e3 })), 'what just arrived makes its one journey; ten minutes later nothing moves');
  const live = TR.howItTravelsHtml(way, { ...o, live: { words: 'Sending 3 changes to GitHub…', run: { icon: 'page', label: '3', how: 'going' } } });
  ok(/kl-run is-going/.test(live) && /Sending 3 changes to GitHub…/.test(live), '★ a backup that goes: the Backup page’s runner and its words, on the way of the backup');
  ok(TR.howItTravelsHtml(null, o) === '' && /data-state="broken"/.test(TR.howItTravelsHtml({ ...way, lanes: [{ id: 'lane', route: 'curator', state: 'broken', words: 'GitHub refused the token · Fix in Setup', fix: { section: 'github' } }] }, o)), 'not read: nothing drawn; a broken way says so and leads to its fix');
}

section('§5 the three tabs');
const PG = await import(V + 'page.js'); const M = await import(V + 'model.js'); const RM = await import(V + 'read-model.js'); const PJ = await import(V + 'pictures/project.js');
const { readFileSync } = await import('node:fs');
const data = JSON.parse(readFileSync(new URL('./fixtures/agents-setup/saved-both.json', import.meta.url), 'utf8'));
const ss = { meter: { layers: [{ key: 'framing', tokens: 4500 }, { key: 'brief', tokens: 7600 }, { key: 'handoff', tokens: 830 }, { key: 'index', tokens: 3000 }] }, window: { tokens: 1000000 }, harness: { tokens: 50000 } };
const input = (o = {}) => ({ tab: 'now', now: NOW, mono: 'CX', lastAt: new Date(NOW - 180e3).toISOString(), lastLive: true, picks, checking: false,
  agents: { machineWord: 'Mac', hereName: 'Mac mini', state: 'ok', grid: M.harnessGrid(data, { machineWord: 'Mac', pro: true }), files: M.instructionFiles(data).map((f) => ({ name: f.name, kind: f.kind, word: f.word, readers: f.readers })), skills: M.skillsFolders(data), checkedWords: 'checked just now' },
  reading: { ss, picture: RM.pictureModel({ ss, now: NOW }), read: { domain: 'work', brief: { present: true, text: 'one two three' }, foundations: { documents: [{ slug: 'a', title: 'Architecture', bytes: 40000 }] } }, stats: {} },
  time: { model: OT.overTimeModel(null, { ...side, saves: savesAnswer('day') }), days: 7 }, older: 49, travel: way, live: null, ...o });
const pageOf = (m, x) => PG.projectPage({ title: 'p', domain: 'work', project: 'p', sentence: 's', menuHtml: '', red: [], needs: [], last, foot: {}, ...m, pro: (mm) => PJ.body(mm, x) });
{
  const c = { thisComputer: { name: 'Studio <Mac>' }, others: [{ name: 'Mac mini' }, { name: '' }, { name: 'PC' }] };
  const h = PJ.computerLineHtml(c);
  ok(/This computer: <strong>Studio &lt;Mac&gt;<\/strong>/.test(h) && /data-pp-act="rename"/.test(h) && />3 computers</.test(h) && /data-pp-act="computers"/.test(h), '★ under the title: this computer, Rename, and how many there are, a press to Backup');
  ok(!/\d computers/.test(PJ.computerLineHtml({ thisComputer: c.thisComputer, others: [] })) && PJ.computerLineHtml(null) === '', 'one computer: no number; not read: nothing');
}
{
  for (const [tab, must] of [['now', ['The last handoff', 'Who can continue on this computer', 'Handoffs, last 7 days', 'How it travels', 'Earlier work (49)', 'All handoffs']], ['agents', ['Which agent can continue here', 'On this project, here', 'What they follow', 'Instruction files', 'Skills']], ['read', ['What an agent gets at its start', 'Brief', 'your standing instructions, 3 words', '≈ 7.6k', 'Only when needed', 'left for the work', 'Change window or budget…', 'Edit the brief']]]) {
    const h = pageOf({}, input({ tab })); const w = words(h);
    ok(must.every((x) => w.includes(x)) && !screenFaults(h).length && (h.match(/role="tab"/g) || []).length === 3 && new RegExp('id="prj-panel-' + tab + '"').test(h), '★ ' + tab + ': what stands there, and no two presses for one thing', { missing: must.filter((x) => !w.includes(x)), f: screenFaults(h) });
  }
  const st = words(pageOf({}, input()));
  ok(/HandoffsCX\s*Last one 3 min ago/.test(st) && /\d of \d can continue/.test(st) && /1\.6% of their memory/.test(st), '★ each tab says its state while one is on another', st.slice(0, 260));
  const r = soloAnswer('day'); const tasks = model(r); const p = panelOf(r);
  const plan = pageOf({ tasks, panel: { resp: r, now: NOW } }, input({ time: { model: OT.overTimeModel(p, { ...side, saves: savesAnswer('day') }), days: 7 } }));
  const order = ['Who builds what', 'Handoffs, last 7 days', 'How it travels', '>The last handoff<'].map((x) => plan.indexOf(x));
  ok(/Tasks and handoffs/.test(plan) && /1 of 6 merged/.test(words(plan)) && order.every((y, i) => y > 0 && (!i || y > order[i - 1])) && !/Who can continue on this computer/.test(plan) && !screenFaults(plan).length, '★ with a plan: who builds what, handoffs, how it travels, the last handoff, in this order', { order, f: screenFaults(plan) });
  const need = { id: 'x', tool: 'antigravity', icon: 'harness', reason: 'Antigravity has no skills', fix: { label: 'Fix in Setup', attrs: { 'data-setup-door': '{"a":1}' } } };
  const over = { id: 'kit:over', icon: 'clock', reason: 'The start does not fit', fix: { label: 'Change window or budget', attrs: { 'data-prj-act': 'budget-open' } } };
  ok(/Antigravity has no skills/.test(pageOf({ needs: [need] }, input({ agents: { state: 'loading' } }))), '★ an agent’s need is said in words until the table that shows it is there');
  { const g = structuredClone(input().agents); const r0 = g.grid.rows[0]; r0.cells.here = { ...r0.cells.here, kind: 'needs-you', text: 'No skills', fact: null }; const mine = { ...need, tool: r0.id };
    const h = pageOf({ tasks, panel: { resp: r, now: NOW }, needs: [mine] }, input({ agents: g })); const tabNeeds = PJ.tabItems({ tasks, needs: [mine], red: [] }, input({ agents: g })).map((t) => t.need);
    ok(/Antigravity has no skills/.test(h) && tabNeeds[1] >= 1 && tabNeeds[0] === tasks.needs.length, '★ with a plan: an agent’s need stands on the first tab in words and is counted once, on the tab Agents', tabNeeds); }
  ok(/work\/state\/p\/ · plain markdown/.test(pageOf({}, input({ tab: 'read' }))) && /<code>work\/state\/ · plain/.test(pageOf({ project: 'work' }, input())), '★ at the foot of each tab: the folder of the files');
  const red = { id: 'red', reason: 'Codex can’t work', fix: { label: 'Fix in Setup', attrs: { 'data-setup-door': '{"b":1}' } } };
  ok(['now', 'agents', 'read'].every((tab) => /Codex can’t work/.test(pageOf({ red: [red] }, input({ tab })))), '★ an agent that can’t work is said over the tabs, on each of them');
  ok(/The start does not fit/.test(pageOf({ needs: [over] }, input({ tab: 'read' }))) && /kit-count-need|◆|is-need|kit-tab-need/.test(pageOf({ needs: [over] }, input())), 'a need of another tab: its number stands on that tab');
  ok(/Three steps/.test(pageOf({ last: null, rail: { steps: [], actions: [] } }, input({ time: null }))), 'before the first save: the three steps');
  const def = PG.projectPage({ title: 'p', domain: 'work', project: 'p', sentence: 's', menuHtml: '', red: [], needs: [], last, foot: { canContinue: 'c', howMuch: 'h' } });
  ok(!/role="tab"|pp-/.test(def) && /prj-last-title">Offline queue merged</.test(def), '★ Default keeps its one page, now with the handoff’s headline');
}

section('§5b an agent that is connected and only has to start');
{
  // Seen on the real data: Codex, connected and used on another project, stood as "Not connected", "say continue in it" and "Set up later" in one row.
  const AT = await import(V + 'pictures/agents-tab.js');
  const idle = structuredClone(data); const t = idle.tools.find((x) => M.harnessState(x, idle, {}).kind === 'ready'); t.use = { ...t.use, inUse: false, inUseNow: false };
  const draw = (x, change) => { const g = M.harnessGrid(x, { machineWord: 'Mac', pro: true }); const r = g.rows.find((y) => y.id === t.id); if (change) change(r.cells.here); const h = AT.agentsTabHtml({ grid: g, files: [], skills: [] }); const at = h.indexOf('data-harness="' + t.id); return { r, row: h.slice(at, h.indexOf('</tr>', at)), can: AT.agentsState({ grid: g }).can.some((y) => y.id === t.id) }; };
  const a = draw(idle);
  ok(/>Connected</.test(a.row) && /Can continue/.test(a.row) && !/Set up later|Not connected/.test(a.row) && a.can, '★ connected and proven here, not in use on this project: it can continue, and is counted', words(a.row));
  const b = draw(idle, (h) => { h.fact = { kind: 'off', text: 'Ready to start' }; });
  ok(/Ready to start/.test(b.row) && !b.can, 'one that only has to start says so, and is not counted', words(b.row));
  const c = draw(idle, (h) => { h.connected = false; h.fact = null; });
  ok(/>Not connected</.test(c.row) && /Set up later/.test(c.row), 'one that is not connected still says so', words(c.row));
}

section('§6 hostile');
{
  const evil = soloAnswer('day'); evil.tasks[0].title = '<img src=x onerror=1>'; evil.orchestration.agents[1].name = '<script>x</script> · y';
  const es = savesAnswer('day'); es.saves[0].headline = '"><img src=x>'; es.saves[0].label = '<b>evil';
  const h = B.whoBuildsHtml(panelOf(evil)) + OT.overTimeHtml({ model: OT.overTimeModel(null, { ...side, machineName: () => '<i>pc', saves: es }) }) + TR.howItTravelsHtml({ ...way, here: { name: '<img src=y>' } }, { domain: 'd', project: 'p' }) + C.whoCanContinueHtml({ last: { ...last, headline: '<img src=z>' }, picks });
  ok(!/<img|<script|<b>evil|<i>pc/.test(h), '★ titles, headlines, names of agents and computers are text');
}
{
  // Every row the three tabs open is known to the page's one handler ("Earlier work" was a dead press until it was pressed on real data).
  const handler = /\n  wireRows\(page, [\s\S]*?\n  \}\);/.exec(readFileSync(new URL('../src/public/next/views/memory.js', import.meta.url), 'utf8'))[0];
  const opens = new Set(['now', 'agents', 'read'].flatMap((tab) => [...pageOf({}, input({ tab })).matchAll(/data-kit-row-open="([^"]+)"/g)].map((m) => m[1].replace(/^(harness|task|instructions):.*/, '$1:'))));
  const deaf = [...opens].filter((o) => !handler.includes("'" + o + "'"));
  ok(opens.size >= 5 && opens.has('older') && !deaf.length, '★ every press that opens a panel has one that answers', { opens: [...opens], deaf });
  const one = pageOf({}, input({})).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  ok(/\b1 agent needs you/.test(one) && !/\b1 \w+s need you/.test(one), 'one need is said in the singular', one.slice(0, 400));
  const { count } = await import('../src/public/next/shared/labels.js');
  ok(/ needs you</.test(count(1, { need: true })) && / need you</.test(count(2, { need: true })), 'so does the number beside a heading');
}

section('§6 what is new comes in softly, once');
{
  const { createNews } = await import(V + 'pictures/news.js');
  const box = (text) => ({ textContent: text });
  const page = (o) => ({ querySelectorAll: (sel) => (sel === '.pp-dot' ? (o.dots || []).map(([id, t]) => ({ id, parentElement: box(t) })) : /kit-ho-title/.test(sel) ? [box(o.title)]
    : /data-task\]/.test(sel) ? (o.tasks || []).map(([t, st]) => ({ dataset: { task: t, taskState: st } })) : /kit-tab-state/.test(sel) ? [{ textContent: o.tab, closest: () => ({ dataset: { kitTab: 'now' } }) }]
    : sel === '.pp-sign.is-live' ? (o.live || []).map((t) => ({ textContent: t, closest: () => null })) : []) });
  const seen = []; let alive = 0; const nw = createNews({ show: (el) => seen.push(el.textContent || el.dataset.task), alive: () => { alive++; } });
  const base = { dots: [['prj-save-a', 'CA11']], title: 'One', tasks: [['T-001', 'in-progress']], tab: 'Last one 3 min ago' };
  ok(nw.after(page(base), 'k') === 0 && nw.after(page({ ...base, tab: 'Last one 4 min ago' }), 'k') === 0, 'the first paint, and a minute that passed, are no news');
  ok(nw.after(page({ ...base, dots: [['prj-save-a', 'CA12'], ['prj-save-b', 'CX1']], title: 'Two', tasks: [['T-001', 'merged']], live: ['CX'] }), 'k') === 4 && seen.join() === 'CA12,CX1,Two,T-001' && alive === 1, '★ a save, its number, the headline and a task’s state come in; an agent in use breathes', [seen, alive]);
  ok(nw.after(page({ ...base, title: 'Else' }), 'other') === 0, 'another project, tab or range is no news');
  nw.reset(); nw.after(page({ ...base, tab: '2 of 4 checking…' }), 'k'); ok(nw.after(page({ ...base, tab: '2 of 4 can continue' }), 'k') === 0, 'a check that ended is no news');
}
{
  const css = readFileSync(new URL(V + 'pictures/pictures.css', import.meta.url), 'utf8');
  const narrow = css.slice(css.indexOf('@container (max-width: 640px)'));
  ok(/\.pp-cell\s+small\s+b\s*\{[^}]*white-space:\s*normal/.test(narrow) && /\.pp-cell\s+small\s*\{[^}]*max-width:\s*calc\(100% - /.test(narrow),
    'narrow container lets .pp-cell small b wrap so plan labels do not overlap');
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
