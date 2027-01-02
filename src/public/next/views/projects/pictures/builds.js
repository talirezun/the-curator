// views/projects/pictures/builds.js — PRO'S PROJECT PAGE: WHO BUILDS WHAT, in its full form (v4.20.0 to v4.22.0; back in
// v4.24.0, owner 2026-12-23: "as in v4.22.0"): the strip with one press per task, the goal and who plans, a line to each
// agent that builds with its task, what it says and what comes next. For ONE person and at most FIND_FROM tasks; several
// people, or more tasks, keep the board (panel.js), which is the same in Default and Pro.
// The panel's own words (its reviews, its foot) are panel.js's; this file only draws more of them. DOM-FREE.

import { button, linkButton, infoTip } from '../../../shared/button.js';
import { marker, markerShape } from '../../../shared/status.js';
import { monoTile, noteCard, codeWords } from '../../../shared/handoff.js';
import { fmtAgeSkew, fmtCount, plainGoal } from '../../../shared/format.js';
import { whereWords } from '../../../shared/words.js';
import { placeWordsOf } from '../../../shared/pass-view.js';
import { optionButton } from '../../setup/page.js';
import { atWords } from '../moments.js';
import { monogram } from '../model.js';
import { harnessHalf, pullWords, isFinished, finishedWaits } from '../tasks.js';
import { cardLine, footFacts, mergedWhen, panelHtml, reviewFacts } from '../panel.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const idOf = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '-');
const shapeOf = (kind, size) => markerShape(kind, size, kind === 'working' ? 'state' : undefined);
const doneWord = (p) => (p.counts.done ? 'done' : 'merged');
const lastWord = (t) => str(t.reportNote) || (t.state === 'todo' ? '' : str(t.handoff && t.handoff.headline));
/** One task as a press: it opens the task's panel, from the strip and from a finished agent's box alike. */
const taskPress = (t, p, i, cls, inner) => optionButton({ cls, id: 'prj-task-' + idOf(t.id), inner, extra: (i > 0 ? ' tabindex="-1"' : '') + ' data-kit-row-open="task:' + esc(t.id) + '" data-task-state="' + esc(t.state) + '" data-task="' + esc(t.id)
  + '" title="' + esc(t.title) + '" aria-label="' + esc(t.id + ' ' + t.title + ', ' + (p.needIds.has(t.id) ? 'needs you' : t.mark.word.toLowerCase())) + '"' });

/** One press per task; its shape is its state. This is the progress. */
function stripHtml(p, live, finished) {
  const done = live.filter(isFinished).length;
  if (finished) return '<div class="lv-strip"><p class="pn-all">' + markerShape('ready', 18) + '<b>' + (done === 1 ? 'The task is ' : 'All ' + fmtCount(done) + ' tasks ') + doneWord(p) + '</b></p></div>';
  return '<div class="lv-strip" role="group" aria-label="Tasks" data-pn-rove><p><b>' + fmtCount(done) + ' of ' + fmtCount(live.length) + '</b> ' + doneWord(p) + '</p>'
    + p.tasks.map((t, i) => taskPress(t, p, i, 'lv-tk' + (isFinished(t) || t.state === 'canceled' ? ' is-done' : p.needIds.has(t.id) ? ' is-need' : ''),
      (p.needIds.has(t.id) ? markerShape('needs-you', 13) : shapeOf(t.mark.kind, 13)) + esc(t.id) + (t.state === 'canceled' ? ' canceled' : ''))).join('') + '</div>';
}

/** What an agent is on: blocked, in progress, in review (your merge first), then a merge the plan does not know yet. */
const DESK = (p) => (t) => (t.state === 'blocked' ? 0 : t.state === 'in-progress' ? 1 : t.state === 'in-review' ? (p.needIds.has(t.id) ? 2 : 3) : t.source === 'github' ? 4 : t.state === 'done' ? 5 : 9);
/** The agents that build. A row of the answer may stand for several save names (`names`: shared/agent-rows.js). */
function buildersOf(p) {
  const rank = DESK(p);
  return arr(p.resp.orchestration && p.resp.orchestration.agents).filter((a) => a && a.role !== 'excluded').map((a) => {
    const names = arr(a.names).length ? a.names : [a.agent];
    const mine = p.tasks.filter((t) => names.includes(t.byAgent));
    const desk = mine.filter((t) => rank(t) < 9).sort((x, y) => rank(x) - rank(y));
    return { a, name: harnessHalf(a.name) || a.agent, task: desk[0] || null, also: desk.slice(1).filter((t) => !isFinished(t)), next: mine.find((t) => t.state === 'todo') || null, won: mine.filter(isFinished) };
  }).filter((b) => b.a.role !== 'orchestrator' || b.task || b.next || (b.won.length && p.tasks.every((t) => isFinished(t) || t.state === 'canceled')))
    .sort((x, y) => x.name.localeCompare(y.name) || String(x.a.agent).localeCompare(String(y.a.agent)));
}

/** The sentence of a builder's box. */
function deskLine(t, p) {
  if (t.calm && !p.past) return (t.calmLine || 'Waits for your merge') + '.';
  if (t.state === 'merged') return pullWords(t, p.now);
  if (t.state === 'done') return lastWord(t) || 'Finished.';
  if (t.state === 'blocked') return p.needIds.has(t.id) ? 'Waits for your answer.' : 'Waits for an answer.';
  const waits = finishedWaits(t, harnessHalf(t.review));
  if (waits && !(t.reviewed && !t.reviewed.outdated)) return [waits + '.', lastWord(t)].filter(Boolean).join(' ');
  if (t.state === 'in-review') {
    if (t.pullWords) return 'It was closed on GitHub without a merge.';
    const r = reviewFacts(t, null, p.now);
    if (p.needIds.has(t.id)) return r && r.kind === 'asked' ? r.text + ' it. You merge it after that.' : r && r.kind === 'changes' ? r.text + ' first.' : 'Waits for your merge.';
    return r ? r.text + (r.kind === 'asked' ? ' it. Nothing for you yet.' : '.') : 'Waits for its merge.';
  }
  return lastWord(t) || cardLine(t, p, { place: false }).text;
}

/** One builder's box. A press anywhere on it is the press on its task in the strip (`data-pn-open`, tasks-wire.js), so a task stays ONE control. */
function builderHtml(b, p, finished) {
  const { a } = b; const t = b.task;
  const ago = str(a.lastSaved) ? fmtAgeSkew(a.lastSaved, p.now) || 'earlier' : '';
  const inUse = a.presence === 'in-use-now' && !p.past;
  const shown = t || b.next;
  const passPlace = !p.past && !finished && shown ? placeWordsOf(p.pass, shown.id) : '';
  const where = passPlace || [a.here ? 'this computer' : whereWords(str(a.computer), true), p.past || finished ? '' : inUse ? 'in use now' : ago ? 'saved ' + ago : 'no save yet'].filter(Boolean).join(' · ');
  const need = !!t && p.needIds.has(t.id);
  const cant = !p.past && a.here === true && p.cantWork.has(a.harness);
  const won = finished && b.won.length > 0;
  const k = won || (t && isFinished(t)) ? 'done' : cant ? 'cant' : need ? 'need' : t && t.state === 'in-progress' && inUse ? 'live' : t && !finished ? 'on' : 'off';
  // An agent without a task of its own has built nothing: no tick, no "0 merged".
  const mk = won ? marker('ready', { word: doneWord(p), count: b.won.length, countFirst: true }) : cant ? marker('error', { word: 'Can’t work' }) : t && !finished ? marker(t.mark.kind, { word: t.mark.word }) : marker('off', { word: p.tasks.length ? 'No task' : 'Ready to start' });
  const num = (x) => '<b>' + esc(x.id) + '</b> ';
  return '<li class="lv-b" data-k="' + k + '"' + (t && !finished ? ' data-pn-open="' + esc(t.id) + '"' : '') + '>' + monoTile(monogram(a.harness, a.name))
    + '<span class="lv-b-n"><strong>' + esc(b.name) + '</strong>' + esc(where) + '</span>' + mk
    + (won ? '<span class="pn-won" data-pn-rove>' + b.won.map((x, i) => taskPress(x, p, i, 'lv-tk', esc(x.id))).join('') + '</span>'
      : t && !finished ? '<p class="lv-t"><i>' + esc(t.id) + '</i>' + esc(t.title) + '</p>' + (deskLine(t, p) ? '<p class="lv-say">' + codeWords(deskLine(t, p)) + '</p>' : '') : '')
    + (finished ? '' : b.also.map((x) => '<p class="lv-then">also ' + num(x) + esc(x.title) + '</p>').join('') + (b.next ? '<p class="lv-then">' + (t ? 'then ' : 'next ') + num(b.next) + esc(b.next.title) + '</p>' : '')) + '</li>';
}

/** Who plans, and the goal: a press that opens the whole plan. */
function goalHtml(p, live, finished) {
  const { m, past } = p; const o = m.orchestrator;
  const planner = past && past.planner ? past.planner : o ? o.harness : 'The agent that plans';
  const at = o ? (o.here ? 'this computer' : whereWords(str(o.name.split(' · ')[1]), true)) : '';
  const a = arr(p.resp.orchestration && p.resp.orchestration.agents).find((x) => x && x.role === 'orchestrator');
  const mono = monogram(a && a.harness, planner);
  if (past) return noteCard({ still: true, mono, by: planner + '’s plan ' + past.version, ...(past.goal !== null ? { over: 'Goal', title: past.goal, line: 'Saved ' + atWords(past.savedAt, p.now) } : { title: 'Plan ' + past.version, line: 'Saved ' + atWords(past.savedAt, p.now) + '. The goal as it was written then is not kept.' }) });
  if (!p.tasks.length && !str(m.goal)) return noteCard({ still: true, mono, by: [planner + ' plans', at].filter(Boolean).join(' · '), title: 'Tell ' + planner + ' what you want to reach',
    line: 'Copy the text, paste it into ' + planner + ' and finish its last sentence: “What I want to reach: …” It writes the goal and the first tasks, and they appear here.' });
  const last = finished ? live.map((t) => Date.parse(mergedWhen(t, p.since, p.now).at || '') || 0).sort((x, y) => y - x)[0] : 0;
  return noteCard({ mono, by: [planner + ' plans', at, m.spec && m.spec.saved ? fmtAgeSkew(m.spec.saved, p.now) : ''].filter(Boolean).join(' · '), over: 'Goal' + (last ? ' · last ' + (p.counts.done ? 'finished ' : 'merge ') + atWords(last, p.now) : ''),
    title: plainGoal(m.goal) || 'Not written yet.', openId: 'goal', targetId: 'prj-goal' }, 'Open the plan: ');
}

/**
 * THE ONE CALL. `p` = panel.js panelModel(), `o` = what panelHtml takes ({ earlier, lead }).
 */
export function whoBuildsHtml(p, o = {}) {
  if (p.layout !== 'one') return panelHtml(p, o);
  const live = p.tasks.filter((t) => t.state !== 'canceled');
  const finished = live.length > 0 && live.every(isFinished);
  const start = !p.tasks.length && !p.past;
  const bs = buildersOf(p);
  const f = p.past ? null : footFacts(p);
  const n = p.past && p.past.missing;
  return '<section class="lv-sec" aria-label="Who builds what"><div class="prj-eyebrow-bar"><h2 class="prj-eyebrow">' + (start ? 'Start here' : finished && !p.past ? 'Who built what' : 'Who builds what') + '</h2>' + infoTip({ id: 'prj-tasks-info', key: 'projects.tasks' })
    + '<span class="pn-tools">' + (p.past || start || o.earlier === false ? '' : linkButton({ label: 'Earlier', attrs: { id: 'prj-earlier', 'data-pn-earlier': '1', 'aria-label': 'Earlier: the plan before this one' } })) + '</span></div>'
    + '<div class="kit-ho is-plan lv is-full' + (p.past ? ' is-past' : '') + '" data-prj-board data-pn="one">' + (p.tasks.length ? stripHtml(p, live, finished) : '')
    + '<div class="kit-ho-main">' + goalHtml(p, live, finished) + '<span class="lv-flow" aria-hidden="true"><svg data-pn-flow data-morph-owned focusable="false"></svg></span><div class="lv-who"><p class="kit-ho-picks-h">' + (finished ? 'Who built it' : 'Who builds') + '</p>'
    + (bs.length ? '<ul class="lv-bs">' + bs.map((b) => builderHtml(b, p, finished)).join('') + '</ul>' : '<p class="prj-sub">No other agent has saved here yet.</p>') + '</div></div>'
    + (n ? '<p class="pn-empty" data-never-pro>' + (n === 1 ? 'One more task was in this plan.' : fmtCount(n) + ' more tasks were in this plan.') + ' What they were then is not kept.</p>' : '')
    + (f ? '<div class="kit-ho-foot">' + (f.label ? button({ kind: o.lead === true && !p.m.needs.length ? 'primary' : 'secondary', size: 'sm', label: f.label, icon: 'copy', id: 'prj-panel-copy', attrs: { 'data-prj-act': f.act } }) : '') + '<span class="prj-sub">' + esc(f.sub) + '</span></div>' : '') + '</div></section>';
}
