/**
 * scripts/test-panel.js — THE CONTROL PANEL of an orchestrated project (v4.20.0, F55).
 *
 * The rules of the approved pictures 14-live-view-e-* and -f-*, on the pictures' own
 * invented world (scripts/fixtures/panel-v420/world.mjs), through the real model and markup:
 *   §1 one person: the strip, the boxes, the states of a review and a merge (F57 to F59)
 *   §2 several people: rows, columns, numbers, and amber is only what waits for this person
 *   §3 the filter: a person, a number, Find; what ‹ and › go through
 *   §4 finished tasks by day; a time nobody kept is said, never made up
 *   §5 an earlier moment: the band, nothing to answer, what is not known
 *   §6 one person with more than 12 tasks: rows per agent
 *   §7 Simple and Pro are one picture; another person's text is escaped; the goal as text
 *   §8 the time line and the way of a finished task
 *   §9 keyboard: one tab stop per row; the arrows; a press is real
 *   §10 the cost of 41 tasks: an unchanged reading changes nothing in the page
 *
 * Offline, no server, no browser. Exit 0/1.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { miniDocument } from './test-helpers/mini-dom.js';
import { NOW, soloAnswer, teamAnswer, savesAnswer, planAtAnswer } from './fixtures/panel-v420/world.mjs';
import { screenFaults } from './test-helpers/screen-controls.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = '../src/public/next/views/projects/';
const HV = await import(V + 'handoff-view.js');
const [T, PN, TL, W, P, MO, MORPH] = await Promise.all([import(V + 'tasks.js'), import(V + 'panel.js'), import(V + 'timeline.js'), import(V + 'tasks-wire.js'), import(V + 'page.js'), import(V + 'moments.js'), import('../src/public/next/shared/morph.js')]);

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1200)); } };
const section = (t) => console.log('\n' + t);
const doc = miniDocument();
const dom = (html) => { const el = doc.createElement('div'); el.innerHTML = html; return el; };
const nodes = (n) => n.children.flatMap((c) => [c, ...nodes(c)]);
const words = (x) => (typeof x === 'string' ? dom(x) : x).textContent.replace(/\s+/g, ' ').trim();
const O = { now: NOW, domain: 'work', project: 'ticket-search' };
const model = (r) => T.tasksModel(r, O);
const isHere = (x) => /macbook/.test(x);
const side = { width: 980, isHere, hereName: 'MacBook Pro', machineName: () => 'Mac mini' };
/** The tab's panel as the page draws it. */
const draw = (r, o = {}) => T.tasksPanel(model(r), { resp: r, now: NOW, ...o, timelineHtml: (p) => P.panelTimelineHtml(p, { pro: !!o.pro, panelSaves: { ...side, saves: o.saves || savesAnswer(r.team ? 'team' : 'day'), keptFrom: o.keptFrom } }) });
const panelOf = (r, o = {}) => PN.panelModel(r, model(r), { now: NOW, ...o });
const six = teamAnswer();

section('§1 one person: the strip, the boxes, a review and a merge');
{
  const d = dom(draw(soloAnswer('day')));
  ok(/1 of 6 merged/.test(words(d)) && d.querySelectorAll('.lv-strip [data-task][data-kit-row-open]').length === 6, 'one press per task, and how many are merged');
  const boxes = [...d.querySelectorAll('.lv-b')].map(words);
  ok(boxes.length === 2 && /^AGAntigravity/.test(boxes[0]) && /^CXCodex/.test(boxes[1]), 'a box per agent that builds, by name; the planner has none', boxes);
  ok(/In progress.*T-004Clean print.*then T-006/.test(boxes[0]) && /Blocked.*T-003.*Waits for your answer\..*then T-005/.test(boxes[1]), 'each box: its task, one sentence, what comes after', boxes);
  ok([...d.querySelectorAll('.lv-b')].map((x) => x.dataset.k).join() === 'live,need', 'the line of a working agent, and of one that waits for you');
  const a = dom(draw(soloAnswer('approved')));
  ok(/Claude Code approved it 12 min ago\. It touches security, so you merge it on GitHub\./.test(words(a.querySelector('.kit-home-needs'))), '★ F59: an approval is said with its time, then the merge', words(a.querySelector('.kit-home-needs')));
  ok(/Claude Code is asked to review it\. Nothing for you yet\./.test(words(a)) && !a.querySelector('#prj-task-T-003.is-need'), '★ F57: asked is not reviewed, and not amber');
  const old = soloAnswer('approved'); old.tasks[1].reviewed.outdated = true;
  ok(!/approved it/.test(words(draw(old))) && /reviewed an earlier state: look there first/.test(words(draw(old))), '★ an approval of an earlier state never reads as approved');
  const ch = soloAnswer('approved'); ch.tasks[1].reviewed.result = 'changes-requested'; ch.tasks[1].reviewed.note = 'One test is missing';
  ok(/Claude Code asks for changes: “One test is missing”/.test(words(draw(ch))), 'changes asked for are said, with the sentence');
  const m = dom(draw(soloAnswer('merged')));
  ok(!m.querySelector('.kit-home-needs') && /2 of 6 merged/.test(words(m)) && m.querySelector('.lv-b.is-done') && /Merged on GitHub today at 14:08/.test(words(m)), '★ F58: merged: gone from Needs you, green, with the clock time');
  ok(/for Claude Code: it notes the merge in the plan and gives out what comes next/.test(words(m.querySelector('.kit-ho-foot'))), 'one quiet line says what the planner does next');
  ok(!/\b(live|published)\b/i.test(words(m)), 'merged never says live or published');
  const u = dom(draw(soloAnswer('unseen'))); const n = u.querySelector('.kit-home-needs');
  ok(/You merge it on GitHub: open #52/.test(words(n)) && /The Curator cannot see this repository, so tell Claude Code when you have merged\./.test(words(n)) && n.querySelectorAll('.kit-home-need-fix button').length === 1 && /Copy the text for Claude Code/.test(words(n)), '★ a repository it cannot see: no claim, one text to copy', words(n));
  { const b = T.taskDrawerParts(model(soloAnswer('unseen')), 'T-002', { resp: soloAnswer('unseen'), now: NOW }).body; ok(/Add it in Setup|Fix in Setup/.test(words(b)) && /data-setup-door=/.test(b), '… and the way to let it see stands in the task: a door to Setup › GitHub access (v4.20.0)'); }
  ok(/^I have merged pull request #52 \(T-002/.test(T.mergedPrompt(soloAnswer('unseen').tasks[1], O)) && /note the merge in the plan/.test(T.mergedPrompt(soloAnswer('unseen').tasks[1], O)), 'the text itself');
  const f = dom(draw(soloAnswer('done')));
  ok(/All 6 tasks merged/.test(words(f)) && /Who built it/.test(words(f)) && /3 merged/.test(words(f)) && /last merge today at 14:08/.test(words(f)) && /Copy the text for the next goal/.test(words(f.querySelector('.btn-primary'))), 'everything merged: who built what, and the next goal is the one violet press');
  const s = dom(draw(soloAnswer('start')));
  ok(/Start here/.test(words(s)) && /Tell Claude Code what you want to reach/.test(words(s)) && /Copy the text/.test(words(s.querySelector('.btn-primary'))) && !s.querySelector('#prj-earlier'), '★ F41: just turned on: the next step with its copy button', words(s).slice(0, 300));
  ok(/What I want to reach: $/.test(PN.goalPrompt(O)) && /"ticket-search" in the "work" domain/.test(PN.goalPrompt(O)), 'the text ends where the person goes on');
  ok(T.tasksSentence(soloAnswer('day')) === 'Orchestrated: one agent plans, 2 build.', 'F40: the header says that it is on');
  const one = soloAnswer('day'); one.orchestration.agents.pop();
  ok(T.tasksSentence(one) === 'Orchestrated: one agent plans, one builds.', 'F40: the verb fits one');
}

{
  const r1 = soloAnswer('day'); r1.spec.version = 1;
  ok(!dom(draw(r1)).querySelector('#prj-earlier'), '★ v4.22.0 (B2 F25): the first plan has no Earlier: there is no earlier board to show');
  const r2 = soloAnswer('day'); r2.spec.version = 2;
  ok(!!dom(draw(r2)).querySelector('#prj-earlier'), '…a second plan has it');
}

section('§1b v4.22.0: a task its agent finished is Done, never To do (C1 F3)');
{
  const solo = () => { const r = soloAnswer('day'); const t = r.tasks.find((x) => x.id === 'T-003'); Object.assign(t, { state: 'done', done: true, needsYou: null, pr: null, review: null, reviewAgent: null, reportNote: 'Three findings, none serious.' }); r.counts.blocked -= 1; r.needsYou = r.needsYou.filter((x) => x !== 'T-003'); r.counts.done = 1; return r; };
  const d = dom(draw(solo()));
  const strip = d.querySelector('#prj-task-T-003');
  ok(strip && /T-003 .*, done$/.test(strip.getAttribute('aria-label')) && /is-done/.test(strip.getAttribute('class')), '★ its press on the strip says done', strip && strip.getAttribute('aria-label'));
  ok(/2 of 6 done/.test(words(d)), 'merged and finished are counted together, as done', words(d.querySelector('.lv-strip')));
  const box = [...d.querySelectorAll('.lv-b')].map(words).find((x) => /T-003/.test(x));
  ok(box && /Done/.test(box) && /Three findings, none serious\./.test(box) && !/No task|To do/.test(box), '★ the agent’s box: Done, with the result it reported', box);
  ok(/it notes the finished task in the plan/.test(words(d.querySelector('.kit-ho-foot'))), 'the foot says what the planner does next', words(d.querySelector('.kit-ho-foot')));
  const dr = T.taskDrawerParts(model(solo()), 'T-003', { resp: solo(), now: NOW });
  ok(dr && /Done/.test(JSON.stringify(dr)) && !/Not started/.test(JSON.stringify(dr)), 'its drawer: Done', dr && dr.line);
  const all = solo(); for (const t of all.tasks) if (t.state !== 'canceled') Object.assign(t, { state: 'done', done: true, needsYou: null }); all.needsYou = []; all.counts = { todo: 0, 'in-progress': 0, 'in-review': 0, merged: 0, blocked: 0, canceled: 0, done: 6 };
  const f = dom(draw(all));
  ok(/All 6 tasks done/.test(words(f)) && /Who built it/.test(words(f)) && /Copy the text for the next goal/.test(words(f.querySelector('.kit-ho-foot'))), '★ everything finished: the next goal is asked for, and nothing says merged', words(f).slice(0, 400));
  const rv = solo(); Object.assign(rv.tasks.find((x) => x.id === 'T-003'), { state: 'in-review', review: 'Claude Code · MacBook Pro', reviewAgent: 'claude-code/x' }); rv.counts.done = 0; rv.counts['in-review'] = (rv.counts['in-review'] || 0) + 1;
  ok(/Finished · waits for the review by Claude Code/.test(words(draw(rv) && dom(draw(rv)))), 'finished with a review asked: says both', words(dom(draw(rv))).slice(0, 500));
  const pr = solo(); Object.assign(pr.tasks.find((x) => x.id === 'T-003'), { state: 'in-review', pr: { label: '#9', url: null } });
  ok(/Finished · waits for its merge/.test(words(dom(draw(pr)))), 'finished with a pull request: says both');
  // Several people.
  const tm = teamAnswer(); const x = tm.tasks.find((t) => t.state === 'todo'); Object.assign(x, { state: 'done', done: true }); tm.counts.todo -= 1; tm.counts.done = 1;
  const td = dom(draw(tm));
  ok(td.querySelector('.pn-hd[data-c="merged"] b').textContent === String(Number(tm.counts.merged) + 1) && /Done/.test(words(td.querySelector('.pn-hd[data-c="merged"]'))), '★ a Team board counts it with the merged ones, under Done', words(td.querySelector('.pn-heads')));
  const held = dom(draw(tm, { held: { col: 'merged' } }));
  const line = held.querySelector('[data-task="' + x.id + '"]');
  ok(line && /is-done/.test(line.getAttribute('class')) && !/not kept/.test(words(held.querySelector('.pn-day'))), 'and lists it by the day it was finished', words(held).slice(0, 300));
}

section('§2 several people');
{
  const d = dom(draw(six));
  ok([...d.querySelectorAll('.pn-p strong')].map((x) => x.textContent).join('|') === 'Ana Kos you|Ben Ito|Cara Lund|Dev Rao|Eva Blom|Finn Moe|Nobody yet', 'a row per person: you, then by name, Nobody yet last');
  const shuffled = JSON.parse(JSON.stringify(six)); shuffled.team.people.reverse(); shuffled.tasks.reverse();
  ok([...dom(draw(shuffled)).querySelectorAll('.pn-p strong')].map((x) => x.textContent).join('|') === [...d.querySelectorAll('.pn-p strong')].map((x) => x.textContent).join('|'), 'the rows do not depend on the order of the answer');
  ok([...d.querySelectorAll('.pn-h b')].map((x) => x.textContent).join() === '12,9,6,14' && /2 blocked/.test(words(d.querySelector('.pn-heads'))), 'the four large numbers, and the blocked ones');
  const amber = [...d.querySelectorAll('.pn-c.is-need')].map((x) => x.dataset.task).sort();
  const needs = model(six).needs.map((n) => n.id).sort();
  ok(amber.join() === needs.join() && amber.join() === six.needsYou.slice().sort().join(), '★ amber cards are exactly the tasks of Needs you, and exactly the server’s needsYou', [amber, needs]);
  const eva = d.querySelector('#prj-tcard-T-028');
  ok(!eva.classList.contains('is-need') && /Waits for T-027, Dev Rao/.test(words(eva)), '★ another person’s blocked task is not amber, and says what it waits for');
  ok(/Asked, not accepted yet/.test(words(d.querySelector('.pn-c.is-asked'))) && d.querySelector('.pn-c.is-asked').dataset.task === 'T-038', 'asked, not accepted: a card, never only a number');
  const panelCss = readFileSync(path.join(ROOT, V.slice(3), 'panel.css'), 'utf8');
  ok(/\.pn-cell\[data-c="todo"\]:has\(\.is-asked, \.is-need\) \{ display: grid; \}/.test(panelCss), '… also where To do is a count (beside Setup)');
  ok(/as of 14 min ago/.test(words(d.querySelector('[data-pn-who="p200"]'))) && /nothing new for 3 days/.test(words(d.querySelector('[data-pn-who="p600"]'))), 'others are never live: “as of”, “nothing new for”');
  ok(!/@media/.test(panelCss) && /@container/.test(panelCss), 'its widths follow the place, never the window');
  ok(!/animation|transition|@keyframes/.test(panelCss), 'nothing moves');
  const r = teamAnswer(); const t = r.tasks.find((x) => x.id === 'T-035'); t.needsYou = 'accept'; t.offeredTo = { person: 100, name: 'Ana Kos', here: true }; r.needsYou.push('T-035');
  ok(PN.panelModel(r, model(r), { now: NOW }).tasks.find((x) => x.id === 'T-035').row === 'p100', 'a task somebody asks you to take stands in your row');
  ok(model(six).sentence === 'Orchestrated: your Claude Code plans, 5 people work with you.', 'the header’s sentence', model(six).sentence);
  ok(!dom(draw(teamAnswer({ who: ['ana', 'ben', 'cara'], only: [1, 3, 4, 13, 18, 20, 17, 25, 30, 32, 34] }))).querySelector('#prj-find'), 'up to 12 tasks: no Find');
}

section('§3 the filter');
{
  const ben = dom(draw(six, { pro: true, held: { person: 'p200' } }));
  ok(ben.querySelector('#prj-person-p200').getAttribute('aria-pressed') === 'true' && ben.querySelectorAll('.pn-r.is-small').length === 6 && ben.querySelectorAll('.pn-r.is-open [data-task][data-kit-row-open]').length === 8, 'a person pressed: everything of theirs is open, the others are one line', ben.querySelectorAll('.pn-r.is-open [data-task][data-kit-row-open]').length);
  ok(/Show all/.test(words(ben.querySelector('.pn-heads'))) && /· Ben Ito$/.test(words([...ben.querySelectorAll('.lv-h h2')][1])) && ben.querySelectorAll('.kit-relay-lane').length === 1, '… “Show all” lets go, and the time line is theirs');
  const f = dom(draw(six, { held: { find: '17' } }));
  ok([...f.querySelectorAll('.pn-r.is-open .pn-c')].map((x) => x.dataset.task).join() === 'T-017' && f.querySelectorAll('.pn-r.is-small').length === 6, 'Find 17: that task; the rows without a hit fold');
  ok(['T-017', 't17', '017'].every((q) => PN.findOf(q)({ id: 'T-017', title: '' })) && !PN.findOf('1')({ id: 'T-017', title: '' }) && PN.findOf('chips SMALL')({ id: 'T-032', title: 'Chips on small screens' }), 'a number in any spelling, or words of the title');
  ok(/No task has “zebra”/.test(words(draw(six, { held: { find: 'zebra' } }))), 'nothing found is said');
  const p = panelOf(six, { held: { person: 'p200', col: 'in-progress' } });
  ok(PN.filtered(p).map((t) => t.id).join() === 'T-017,T-024' && PN.filterWord(p) === 'in progress of Ben Ito', 'a person and a state combine; ‹ › go through exactly those', [PN.filtered(p).map((t) => t.id), PN.filterWord(p)]);
  const bl = dom(draw(six, { held: { col: 'blocked' } }));
  ok([...bl.querySelectorAll('.pn-f')].map((x) => x.dataset.task).join() === 'T-017,T-028', 'the blocked ones alone');
  ok(PN.panelModel(six, model(six), { now: NOW, held: { person: 'p999', col: 'nope' } }).held.person === '', 'a person who left lets go of the filter');
}

section('§4 finished tasks by day');
{
  const l = dom(draw(six, { held: { col: 'merged' }, keptFrom: planAtAnswer(new Date(NOW).toISOString()).from }));
  const days = [...l.querySelectorAll('.pn-day')].map((g) => g.querySelector('h3').textContent + '=' + [...g.querySelectorAll('.pn-f')].map((x) => x.dataset.task.slice(2)).join('.'));
  ok(days.join('|') === 'Today=016.014|Yesterday=012.011.009.008|Tuesday 12 January=007.006.005|Monday 11 January=010.004|Before Monday 11 January the time of a merge is kept since then=003.002.001'
    || days.join('|').replace(/\d{3}\.\d{3}\.\d{3}$/, '') === 'Today=016.014|Yesterday=012.011.009.008|Tuesday 12 January=007.006.005|Monday 11 January=010.004|Before Monday 11 January the time of a merge is kept since then=', 'by day, newest first, and what nobody timed last', days);
  ok([...l.querySelectorAll('.pn-day')].at(-1).querySelector('time').textContent === '', '★ a task without a known time shows none');
  const since = new Map([['T-001', new Date(2027, 0, 11, 10, 0).toISOString()]]);
  ok(/Monday 11 January/.test(words(draw(six, { held: { col: 'merged' }, since }))) && /10:00/.test(words(draw(six, { held: { col: 'merged' }, since }))), 'the plan’s own time is used where GitHub’s is not known');
  const c = teamAnswer(); c.tasks.find((t) => t.id === 'T-041').state = 'canceled'; c.counts.todo--; c.counts.canceled = 1;
  ok(/Canceled stopped on purpose.*T-041/.test(words(draw(c, { held: { col: 'merged' } }))), 'canceled tasks are found there too');
}

section('§5 an earlier moment');
{
  const iso = new Date(2027, 0, 13, 14, 0).toISOString();
  const m = model(six); const past = PN.pastModel(planAtAnswer(iso), six, m);
  const html = draw(six, { past, band: { at: iso, prev: { version: 8, at: iso }, next: { version: 10, at: iso } }, keptFrom: planAtAnswer(iso).from, saves: savesAnswer('team-all') });
  const d = dom(html);
  ok(/You are looking at Wednesday 13 January, 14:00/.test(words(d.querySelector('.pn-band'))) && /‹ Plan 8/.test(words(d)) && /Plan 10 ›/.test(words(d)) && /Back to now/.test(words(d.querySelector('.btn-primary'))), 'the band: which moment, the steps from plan to plan, the way back');
  ok([...d.querySelectorAll('.pn-h b')].map((x) => x.textContent).join() === '16,7,1,11', 'the numbers of that moment', [...d.querySelectorAll('.pn-h b')].map((x) => x.textContent).join());
  ok(!d.querySelector('.kit-home-needs') && !d.querySelector('.is-need') && !d.querySelector('[data-prj-act]') && !d.querySelector('.kit-ho-foot'), '★ nothing can be answered, accepted, merged or copied there', [...d.querySelectorAll('[data-prj-act]')].map((x) => x.outerHTML.slice(0, 120)));
  // v4.21.1 (P9): the file on disk is the plan of now, so it is never offered beside an earlier board.
  ok(/data-kit-row-open="spec"/.test(draw(six, { pro: true })) && !/data-kit-row-open="spec"|SPEC\.md/.test(draw(six, { pro: true, past, band: { at: iso } })), '★ Pro: "SPEC.md · version N" opens the plan now, and is not there at an earlier moment');
  const t17 = T.taskDrawerParts(m, 'T-017', { past, now: NOW });
  ok(t17 && t17.footer.end.length === 0 && !/data-prj-act/.test(t17.body) && t17.marker.word === 'To do' && /As it stood yesterday at 14:00\./.test(t17.line), '★ its pop-up tells the same moment and offers no press', t17 && [t17.line, t17.marker]);
  ok(d.querySelector('[data-pn-who="p200"]') && /as plan 9 said/.test(words(d.querySelector('[data-pn-who="p200"]'))) && /from your saves/.test(words(d.querySelector('[data-pn-who="p100"]'))), 'whose word it is');
  ok(/^CCGoal · Claude Code’s plan 9, saved yesterday at 11:40 ?Search 40,000 tickets in under 200 ms with the filters/.test(words(d.querySelector('.pn-goal'))) && !d.querySelector('#prj-goal'), 'the goal of that plan, whose and when; no press', words(d.querySelector('.pn-goal')));
  for (const [n, r, saves] of [['several people', six, 'team-all'], ['one person', soloAnswer('day'), 'day']]) {
    const mm = model(r); const show = (a) => words(draw(r, { past: PN.pastModel({ ...planAtAnswer(iso), ...a, tasks: r.team ? planAtAnswer(iso).tasks : [] }, r, mm), band: { at: iso }, saves: savesAnswer(saves) }));
    const none = show({ goal: null });
    ok(/The goal as it was written then is not kept\./.test(none) && !/40,000/.test(none), n + ': ★ a goal the history does not hold is said, not filled in from today', none.slice(0, 300));
    ok(/Print \/t\/<id> …/.test(show({ goal: '**Print** `/t/<id>`', goalCut: true })) && /Not written yet\./.test(show({ goal: '' })), n + ': the beginning of a long goal is marked; no goal yet is said');
  }
  ok(d.querySelector('.kit-relay-moment') && d.querySelector('.kit-relay-none') && d.querySelectorAll('.kit-relay .is-after').length > 0 && /no board yet: kept since Mon 09:30/.test(words(d)), 'the time line: the moment, what came after steps back, the hatched part before the history');
  ok(!/kit-relay-moment|kit-relay-none|is-after/.test(draw(six)), 'CONTROL: today’s time line has none of it');
  const half = PN.pastModel({ ...planAtAnswer(iso), complete: false, missing: 2, unknown: ['T-044'] }, six, m);
  ok(/2 more tasks were in this plan\. What they were then is not kept: T-044\./.test(words(draw(six, { past: half, band: { at: iso } }))), '★ an incomplete board says so');
  ok(PN.pastModel(planAtAnswer('2027-01-04T08:00:00Z'), six, m) === null && /kept since/.test(PN.noPastWords(planAtAnswer('2027-01-04T08:00:00Z'))), '★ before the history: no board, words');
  ok(/Another person plans/.test(PN.noPastWords({ ok: true, known: false, reason: 'other-person' })) && /from the next saved plan on/.test(PN.noPastWords({ ok: true, known: false, reason: 'before-history', from: null })) && /could not be read/.test(PN.noPastWords({ ok: false })), 'each reason in words');
  ok(!dom(draw(six, { band: { none: 'x', at: null } })).querySelector('.pn-band .btn-primary'), 'without an earlier board the page stays today’s, and its press is no violet one');
  const st = W.planStops(savesAnswer('team-all'), planAtAnswer(iso).from);
  ok(st.map((s) => s.version).join() === '3,6,9,10,11,12' && W.stepsAround(st, st[2].at).prev.version === 6 && W.stepsAround(st, st[2].at).next.version === 10 && W.stepsAround(st, st[0].at).prev === null, 'the steps: every kept plan, and none before the first', st);
}

{
  let asked = 0; let paints = 0; let H = null;
  const look = () => { paints++; return H.at('d', 'p', '2027-01-13T00:00:00Z'); };
  H = W.createPlanHistory({ fetchImpl: () => { asked++; return Promise.reject(new TypeError('offline')); }, onChange: () => { if (paints < 20) look(); } });
  look(); await new Promise((r) => setTimeout(r, 30));
  ok(asked === 1 && look().ok === false, '★ a failed reading is not asked again by the paint it causes', [asked, paints]);
}

section('§6 one person, more than 12 tasks');
{
  const r = soloAnswer('many'); const d = dom(draw(r));
  ok([...d.querySelectorAll('.pn-p strong')].map((x) => x.textContent).join('|') === 'Claude Code plans|Antigravity|Codex', 'a row per agent, the planner first', [...d.querySelectorAll('.pn-p strong')].map((x) => x.textContent).join('|'));
  ok(d.querySelector('#prj-find') && /3 agents/.test(words(d.querySelector('.pn-heads'))) && d.querySelectorAll('.pn-c.is-need').length === model(r).needs.length, 'Find, the numbers, the same amber');
  ok(PN.panelModel(soloAnswer('day'), model(soloAnswer('day')), { now: NOW }).layout === 'one' && PN.FIND_FROM === 12, 'up to 12: the approved page for one person');
}

section('§7 one picture, text as text');
{
  for (const [n, r] of [['one', soloAnswer('day')], ['six', six], ['many', soloAnswer('many')]]) {
    const s = dom(draw(r)); const p = dom(draw(r, { pro: true }));
    const at = (d) => [...d.querySelectorAll('[data-prj-board] [data-kit-row-open], [data-prj-board] [data-pn-person], [data-prj-board] [data-pn-col], .kit-home-need')].map((x) => x.id || words(x).slice(0, 40)).join('|');
    ok(at(s) === at(p), n + ': Simple and Pro have the same cards, needs and presses');
    for (const [w, h] of [['Simple', s], ['Pro', p]]) { const f = screenFaults(h.innerHTML, { pro: w === 'Pro' }); ok(f.length === 0, n + ', ' + w + ': one control per action', f.map((x) => x.key + ' :: ' + x.detail).join('\n      ')); }
    ok(s.querySelectorAll('.btn-primary').length <= 1, n + ': at most one violet press');
  }
  const evil = teamAnswer(); const x = '<img src=x onerror=alert(1)>';
  for (const t of evil.tasks) { t.title = x + t.title; t.reportNote = x; if (t.person) t.person = { ...t.person, name: x }; } evil.team.people.forEach((q) => { if (!q.here) q.name = x + q.name; }); evil.spec.goal = x + '**a**';
  ok(['', 'merged', 'blocked'].every((col) => !dom(draw(evil, { pro: true, held: { col } })).querySelector('img')), '★ another person’s text is never markup');
  ok(/“Works in titles, long texts next”/.test(words(draw(six, { pro: true }))), 'another person’s sentence stands in quotation marks');
  const g = PN.plainGoal('## Goal\n**40,000** tickets, `/t/<id>` and *fast* [docs](http://x) with __care__ and one ` left');
  ok(!/[*#`]|__|\]\(/.test(g) && /40,000 tickets/.test(g) && /docs with care/.test(g), '★ F42: no raw Markdown marks in the goal', g);
  const goal = words(dom(draw(soloAnswer('day'))).querySelector('#prj-goal'));
  ok(!/\*\*|`/.test(goal) && dom(draw(soloAnswer('day'))).querySelector('#prj-goal code').textContent === '/tickets/<id>', 'code is drawn as code');
  ok(/\.is-plan \.kit-ho-title \{ -webkit-line-clamp: 3/.test(readFileSync(path.join(ROOT, 'src/public/next/shared/handoff.css'), 'utf8')) && /40,000/.test(T.planDrawerBody(model(soloAnswer('day')), { md: (t) => t, now: NOW }).body), 'at most three lines; the whole goal is one press away');
}

section('§7b F39, F40: the table of Agent harnesses');
{
  const r = soloAnswer('day');
  ok(PN.roleWords(r, 'claude-code') === 'Plans on this computer' && PN.roleWords(r, 'antigravity') === 'Builds on Mac mini' && PN.roleWords(r, 'cursor') === '' && PN.roleWords({ on: false }, 'codex') === '', 'who plans, who builds, and on which computer');
  const app = soloAnswer('day'); app.orchestration.agents[0].name = 'Claude app · MacBook Pro';
  ok(PN.roleWords(app, 'claude-desktop', ['claude-desktop', 'claude-code']) === 'Plans on this computer' && PN.roleWords(app, 'claude-code', ['claude-desktop', 'claude-code']) === '', 'the Claude app’s role stands on its own row');
  const css = readFileSync(path.join(ROOT, 'src/public/next/shared/steps-table.css'), 'utf8');
  // v4.21.0 (owner H4): two checks in the table, so the card begins at 760 px — still by the width of its place, never the window's.
  ok(/container: kitst \/ inline-size/.test(css) && /@container kitst \(max-width: 760px\)/.test(css) && !/@media \(max-width: (1000|760)px\)/.test(css), 'the table becomes cards by the width of its place');
}

section('§8 the time line and the way');
{
  const t = TL.panelTimeline(panelOf(six), { ...side, saves: savesAnswer('team') });
  ok(t.label === 'Handoffs · today' && t.lanes.length === 6 && t.lanes[0].name === 'Ana Kos' && t.lanes[1].sub === 'latest save per task' && /^last save Monday$/.test(t.lanes[5].sub), 'a line per person; what is known of the others is said', t.lanes);
  ok(t.saves.filter((s) => s.lane === 'p200' && !s.done).map((s) => s.key).join() === 't:T-015,t:T-024,t:T-017' && t.saves.find((s) => s.key === 't:T-014').done === true && new Set(t.saves.map((s) => s.key)).size === t.saves.length, 'another person: one save per task, and its press is the task', t.saves.filter((s) => s.lane === 'p200').map((s) => s.key));
  ok(t.saves.some((s) => s.caption === 'Plan 12') && t.saves.some((s) => s.caption === 'T-020'), 'every save carries its number');
  const g = TL.panelTimeline(panelOf(soloAnswer('merged')), { ...side, saves: savesAnswer('merge') });
  ok(g.saves.at(-1).done === true && g.saves.at(-1).caption === 'T-002' && g.lanes.find((l) => l.id === g.saves.at(-1).lane).sub === 'Antigravity', 'a merge GitHub reports stands on the line of the one who built it');
  ok(/T-002 merged on GitHub/.test(words(draw(soloAnswer('merged'), { saves: savesAnswer('merge') }))), '… and is a merge, not a save, for a screen reader');
  ok(/last 7 days/.test(TL.panelTimeline(panelOf(soloAnswer('start')), { ...side, saves: savesAnswer('start') }).label), 'a day with one save only: the week');
  const at = (min) => new Date(NOW - min * 60e3).toISOString();
  const sv = (min, label, o) => ({ at: at(min), label, harnessId: label.toLowerCase(), machine: 'm', stream: label, ...o });
  const saves = [sv(4000, 'Claude Code', { kind: 'spec', version: 3, tasks: [{ id: 'T-012' }] }), sv(3900, 'Codex', { headline: 'Cannot repeat it', tasks: [{ id: 'T-012', state: 'released' }] }), sv(3000, 'Claude Code', { kind: 'spec', version: 6, tasks: [{ id: 'T-012' }] }),
    sv(2500, 'Antigravity', { headline: 'Branch made', tasks: [{ id: 'T-012', state: 'in-progress' }] }), sv(2400, 'Antigravity', { headline: 'One test left', tasks: [{ id: 'T-012', state: 'in-progress' }] }), sv(1500, 'Antigravity', { tasks: [{ id: 'T-012', state: 'in-review' }] }), sv(1450, 'Claude Code', { headline: 'All green', tasks: [{ id: 'T-012', review: 'approved' }] }), sv(10, 'Codex', { tasks: [{ id: 'T-099', state: 'in-progress' }] })];
  const w = TL.taskWay({ id: 'T-012', state: 'merged', pr: { label: '#66' } }, { saves, now: NOW, mergedAt: { at: at(1400), from: 'github' } });
  ok(w.steps.map((s) => s.title).join('|') === 'Merged on GitHub|Claude Code approved it|In review|Antigravity saved|Antigravity started|Changed in the plan|Codex gave it back|Planned', '★ the way of a finished task, newest first, from the plan to the merge', w.steps.map((s) => s.title));
  // ★ The pop-up of the picture, from the world's own saves.
  const named = { nameOf: (ref) => PN.refName(ref, six, model(six)) };
  const t12 = six.tasks.find((x) => x.id === 'T-012');
  const full = TL.taskWay({ ...t12, state: 'merged' }, { saves: savesAnswer('team-all').saves, now: NOW, mergedAt: PN.mergedWhen(t12), ...named });
  ok(full.steps.map((s) => s.title + ': ' + s.sub).join('|') === 'Merged on GitHub: |Claude Code approved it: All checks green, one name made clearer|In review: The index is kept on disk and read again in 2 seconds|Antigravity saved: Restart keeps the index, one test left|Antigravity started: Branch made, the fault can be repeated|Given to Antigravity: Plan 6|Codex gave it back: Cannot repeat the fault on this computer|Planned, given to Codex: Plan 3', '★ every step has its own save’s sentence, and the approval stands between review and merge', full.steps);
  const pw = (c) => { const x = HV.planWords(c, named.nameOf); return x && [x.title, ...x.also].join(' / '); };
  ok(pw({ by: 'antigravity/mac-mini-4b1e00', state: 'todo', review: '@ben-demo' }) === 'Given to Antigravity / Ben Ito is asked to review it / Set back to to do in the plan' && pw({ state: 'merged', by: '@ben-demo' }) === 'Set to merged in the plan / Given to Ben Ito' && pw({ review: '@#200' }) === 'Ben Ito is asked to review it' && pw({ review: '@ana-demo', pr: '#66' }) === 'You are asked to review it / Pull request #66 noted in the plan' && pw({ by: null }) === 'Given to nobody for now' && pw({ title: true }) === 'New title in the plan', 'a change of the plan in plain words, the most important first', pw({ by: 'antigravity/mac-mini-4b1e00', state: 'todo', review: '@ben-demo' }));
  ok(pw(undefined) === null && pw({}) === null && pw({ new: true, state: 'todo' }) === 'Planned', '★ what the history does not know is not said');
  const twice = JSON.parse(JSON.stringify(six)); twice.orchestration.agents.push({ ...twice.orchestration.agents[1], agent: 'codex/mac-mini-4b1e00', name: 'Codex · Mac mini' });
  ok(PN.refName('codex/mac-mini-4b1e00', twice, model(twice)) === 'Codex on Mac mini' && PN.refName('claude-code/macbook-pro-862f5b', twice, model(twice)) === 'Claude Code', 'a second Codex is named with its computer');
  const rep = TL.taskWay({ id: 'T-012', state: 'in-progress' }, { saves: [sv(90, 'Codex', { headline: 'Same words', tasks: [{ id: 'T-012', state: 'in-progress' }] }), sv(80, 'Codex', { headline: 'Same words', tasks: [{ id: 'T-012', state: 'in-progress' }] }), sv(70, 'Codex', { headline: 'Other words', tasks: [{ id: 'T-012', state: 'in-progress' }] }), sv(60, 'Codex', { headline: 'Same words', tasks: [{ id: 'T-012', state: 'in-progress' }] })], now: NOW });
  ok(rep.steps.map((s) => s.title + ' ' + s.sub).join('|') === 'Codex saved Same words|Codex saved Other words|Codex started Same words', '★ two steps in a row that say the same are one, at the time it began', rep.steps);
  const both = TL.taskWay({ id: 'T-012', state: 'in-review', reviewed: { result: 'approved', by: 'Ben Ito', at: at(50), outdated: false, note: 'Fine' } }, { saves: [sv(80, 'Codex', { headline: 'Done and checked', tasks: [{ id: 'T-012', state: 'in-review' }, { id: 'T-012', review: 'changes-requested' }] })], now: NOW });
  ok(both.steps.map((s) => s.title).sort().join('|') === 'Ben Ito approved it|Codex asks for changes|In review', '★ no result of a review is left out: not the second entry of one save, not a later one of somebody else', both.steps);
  ok(!w.steps.some((s) => /T-099/.test(s.sub)) && TL.tookWords({ id: 'T-012' }, { saves, mergedAt: { at: at(1400) } }) === '1 day after it was planned', 'only its own saves; how long it took', TL.tookWords({ id: 'T-012' }, { saves, mergedAt: { at: at(1400) } }));
  // ★ One function says it; an approval that does not cover what is there now reads as one nowhere.
  ok(PN.reviewWords('Ben', 'approved', true).kind === 'approved' && [false, undefined, null].every((c) => !/approved/.test(PN.reviewWords('Ben', 'approved', c).text)), '★ only a review that covers what is there now is an approval');
  const gone = saves.concat([sv(1410, 'Antigravity', { headline: 'One more change', tasks: [{ id: 'T-012', state: 'in-review' }] })]);
  ok(!/approved it/.test(JSON.stringify(TL.taskWay({ id: 'T-012', state: 'merged' }, { saves: gone, now: NOW, mergedAt: { at: at(1400), from: 'github' } }))), '★ the way: a report after the review, so it was about an earlier state');
  const stale = soloAnswer('approved'); stale.tasks[1].reviewed.outdated = true; const sm = model(stale); const sd = T.taskDrawerParts(sm, 'T-002', { resp: stale, now: NOW, way: TL.taskWay(sm.all[1], { saves, now: NOW }) });
  const every = [draw(stale), draw(stale, { pro: true }), sd.body, sd.line, JSON.stringify(sm.needs), JSON.stringify(TL.taskWay(sm.all[1], { saves: [], now: NOW })), JSON.stringify(TL.taskWay({ ...sm.all[1], id: 'T-012' }, { saves, now: NOW }))];
  ok(every.every((h) => !/approved/i.test(h)) && every.slice(0, 3).every((h) => /reviewed an earlier state/.test(words(h))), '★ outdated: not on the page, in Needs you, the pop-up, the way or the time line', every.map((h) => /approved/i.test(h)));
  const bits = JSON.parse(JSON.stringify(six)); const own = bits.tasks.find((x) => x.id === 'T-021'); own.reviewed = { result: 'approved', agent: 'u300', by: 'Cara Lund', at: at(5), outdated: false, note: 'Reads well' };
  ok(/Cara Lund approved it/.test(words(dom(draw(bits)).querySelector('#prj-tcard-T-021'))), 'another person’s result, from the team’s data, names the person');
  const no = TL.taskWay({ id: 'T-001', state: 'merged' }, { saves: [], now: NOW, mergedAt: { at: null } });
  ok(no.steps.length === 1 && no.steps[0].when === '' && /time was not kept/.test(no.steps[0].sub), '★ no known time: said, never guessed', no);
  const cara = TL.taskWay(six.tasks.find((t2) => t2.id === 'T-009'), { saves: [], now: NOW, mergedAt: { at: at(1600), from: 'github' } });
  ok(/Other saves of this task stay on Cara Lund’s computer\./.test(cara.note), 'another person’s task says why its way is short');
  ok(MO.atWords(NOW - 2 * 60e3, NOW) === 'today at 14:08' && MO.atWords(new Date(2027, 0, 13, 9, 5), NOW) === '' && MO.atWords(new Date(2027, 0, 13, 9, 5).getTime(), NOW) === 'yesterday at 09:05' && MO.atWords(new Date(2027, 0, 12, 9, 5).getTime(), NOW) === 'Tuesday at 09:05' && MO.atWords(new Date(2026, 11, 1, 9, 5).getTime(), NOW) === '1 December 2026 at 09:05', 'a time as a person says it');
}

section('§9 keyboard and presses, on the real markup');
{
  const D = miniDocument(); const page = D.createElement('div'); page.className = 'prj-page'; D.body.appendChild(page);
  Object.getPrototypeOf(page).getClientRects = () => [{}];
  const st = { held: {}, log: [] };
  const paint = () => { page.innerHTML = draw(six, { held: st.held }); };
  paint();
  W.wirePanel(page, { held: () => st.held, hold: (h, f) => { st.held = h; st.log.push(f); paint(); if (f && D.getElementById(f)) D.getElementById(f).focus(); }, earlier: () => st.log.push('earlier'), at: (x) => st.log.push(x), now: () => st.log.push('now'), resized: () => {} });
  const rows = [...page.querySelectorAll('.pn-r')].map((r) => r.querySelectorAll('[data-task]:not([tabindex="-1"])').length);
  ok(rows.every((n) => n <= 1) && rows.filter((n) => n === 1).length === 7, '★ one tab stop for the tasks of a row', rows);
  const key = (el, k) => { const e = { key: k, target: el, preventDefault() {}, stopPropagation() {} }; for (let n = el; n; n = n.parentNode) for (const fn of (n._on && n._on.keydown) || []) fn(e); };
  const first = page.querySelector('#prj-tcard-T-032'); first.focus(); key(first, 'ArrowRight');
  ok(D.activeElement.id === 'prj-tcard-T-017', 'an arrow goes to the next task of the row', D.activeElement.id);
  key(D.activeElement, 'End'); const last = D.activeElement.dataset.task; key(D.activeElement, 'ArrowRight');
  ok(last === 'T-006' && D.activeElement.dataset.task === 'T-006', 'End, and it stays inside the row', last);
  page.querySelector('#prj-person-p200').click();
  ok(st.held.person === 'p200' && D.activeElement.id === 'prj-person-p200', 'a person: their row opens, focus stays on the press');
  D.activeElement.click(); ok(st.held.person === '', 'the second press lets go');
  page.querySelector('#prj-col-merged').click(); ok(st.held.col === 'merged' && page.querySelectorAll('.pn-f').length === 14, 'a number opens its tasks');
  page.querySelector('#prj-show-all').click(); ok(!st.held.col && !st.held.person, 'Show all');
  const f = page.querySelector('#prj-find'); f.value = '17'; f.fire('input'); ok(st.held.find === '17', 'typing filters');
  const f2 = page.querySelector('#prj-find'); key(f2, 'Escape'); ok(st.held.find === '', 'Esc clears it');
  page.querySelector('[data-pn-more]').click(); ok(/^p/.test(st.held.person), '“n more” does what a press on the person does');
  st.held = {}; paint(); page.querySelector('#prj-earlier').click(); ok(st.log.at(-1) === 'earlier', 'Earlier');
}

section('§10 41 tasks, read again');
{
  const r = teamAnswer(); let t0 = performance.now(); let html = '';
  for (let i = 0; i < 100; i++) html = draw(r, { pro: true });
  const build = (performance.now() - t0) / 100;
  const live = dom(html); const all = nodes(live); const before = live.innerHTML;
  t0 = performance.now();
  for (let i = 0; i < 10; i++) MORPH.patchInPlace(live, dom(draw(r, { pro: true })));
  const patch = (performance.now() - t0) / 10;
  const after = nodes(live);
  ok(live.innerHTML === before && after.length === all.length && after.every((n, i) => n === all[i]), '★ an unchanged reading keeps every node of the page as it is');
  ok(r.tasks.length === 41 && build < 60, '41 tasks: ' + build.toFixed(1) + ' ms to build the whole tab, ' + patch.toFixed(1) + ' ms to build and compare it (a document in Node)', build);
  const src = readFileSync(path.join(ROOT, V.slice(3), 'tasks-wire.js'), 'utf8');
  ok((src.match(/setInterval\(/g) || []).length === 1 && !/setInterval|setTimeout|requestAnimationFrame/.test(['panel.js', 'timeline.js', 'moments.js'].map((f) => readFileSync(path.join(ROOT, V.slice(3), f), 'utf8')).join('')), 'no new timer: the one 30-second reading stays the only one');
}

console.log('\n' + (failed ? '✗' : '✓') + ' test-panel: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
