// views/projects/panel.js — THE CONTROL PANEL of an orchestrated project (v4.20.0, F55; pictures
// 14-live-view-a to -f, rules in docs/dev/decisions-app.md): who builds what, how far each task is,
// what is finished, and the same picture at an earlier time.
//
// ONE PERSON, at most FIND_FROM tasks (picture 3 of 2026-12-22): the goal on the left with one press per
// task as its progress, one box per agent that builds on the right. SEVERAL PEOPLE, or more tasks than that: one row per person (one
// person: per agent), one column per state. The columns' heads are the progress AND the filter.
//
// RULES
//   · Amber means "this person": exactly the tasks of Needs you (tasksModel `needs`), nothing else.
//   · Rows never change places by themselves: you, then by name; "Nobody yet" last.
//   · One press on a task opens its pop-up, at every size. Nothing is highlighted or held.
//   · At an earlier moment nothing can be answered, and what is not known is said, never drawn.
//   · A state, a need, a review is on the card. A pull request, "after …" and the agent's last sentence
//     are on the card of a person's OPEN row, and in the task's panel.
//
// DOM-FREE. Every word of an agent or of another person is escaped here or by the kit.

import { button, linkButton } from '../../shared/button.js';
import { icon } from '../../shared/icons.js';
import { marker, markerShape } from '../../shared/status.js';
import { monoTile, codeWords } from '../../shared/handoff.js';
import { fmtAge, fmtAgeSkew, fmtCount, plainGoal } from '../../shared/format.js';
import { optionButton } from '../setup/page.js';
import { atWords, clockOf, dayHead, dayOf, dayStartOf, shortAt } from './moments.js';
import { monogram } from './model.js';
import { harnessHalf, pullWords, isFinished, finishedWaits, questionOf } from './tasks.js';

import { namesOf, rowOfAgent } from '../../shared/agent-rows.js';
import { whereWords } from '../../shared/words.js';
import { placeWordsOf } from '../../shared/pass-view.js';

export { plainGoal };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const idOf = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '-');
const CHEV = icon('chev', { size: 14 });

/** More tasks than this: Find appears, To do shows one and "more", and one person gets rows too, one per agent. */
export const FIND_FROM = 12;
/** The columns. Blocked stays in In progress: it is on someone's desk. */
export const COLUMNS = Object.freeze([
  Object.freeze({ id: 'todo', label: 'To do', kind: 'off', states: ['todo'] }),
  Object.freeze({ id: 'in-progress', label: 'In progress', kind: 'working', states: ['in-progress', 'blocked'] }),
  Object.freeze({ id: 'in-review', label: 'In review', kind: 'waiting', states: ['in-review'] }),
  Object.freeze({ id: 'merged', label: 'Merged', kind: 'ready', states: ['merged', 'done'] }),
]);
/** What can be held besides a column: the blocked ones alone. */
const HELD_STATES = { blocked: { label: 'Blocked', states: ['blocked'] } };
/** The finished column's word: "Done" once a task was finished without a merge. */
const finishedWord = (p) => (p.counts.done ? 'Done' : 'Merged');
const colLabel = (p, c) => (c.id === 'merged' ? finishedWord(p) : c.label);
const shapeOf = (kind, size) => markerShape(kind, size, kind === 'working' ? 'state' : undefined);

// ═══ THE WORDS OF A REVIEW AND A MERGE ═════════════════════════════════════

/** Who is asked to review, as this page names them: a person, "your Codex", an agent. */
function reviewerOf(t, tm) {
  const p = t.reviewPerson;
  if (tm && p && !p.here) return p.name;
  const a = harnessHalf(t.review);
  return tm && p && p.here && a ? 'your ' + a : a;
}
/**
 * THE ONE PLACE THAT SAYS A REVIEW'S RESULT (page, Needs you, pop-up, a task's way). `covers` = the result is about
 * what is there now; anything else than exactly true never reads as an approval.
 *   → { kind: 'approved'|'changes'|'old', text }
 */
export function reviewWords(who, result, covers) {
  if (covers !== true) return { kind: 'old', text: who + ' reviewed an earlier state' };
  return result === 'approved' ? { kind: 'approved', text: who + ' approved it' } : { kind: 'changes', text: who + ' asks for changes' };
}
/**
 * WHAT THE APP KNOWS ABOUT A REVIEW (F57, F59): asked is not reviewed, and an approval that does not
 * cover what is there now is not one.
 *   → { kind: 'approved'|'changes'|'old'|'asked', who, text, at, note } or null
 */
export function reviewFacts(t, tm = null, now = Date.now()) {
  const who = reviewerOf(t || {}, tm);
  if (!t || !who) return null;
  const Who = who.charAt(0).toUpperCase() + who.slice(1);
  const r = t.reviewed;
  if (r) { const w = reviewWords(Who, r.result, r.outdated === false); return { ...w, who: Who, at: r.at || null, age: r.at ? fmtAgeSkew(r.at, now) || '' : '', note: w.kind === 'old' ? '' : str(r.note) }; }
  return { kind: 'asked', who: Who, text: Who + ' is asked to review', at: null, age: '', note: '' };
}

/** The one line under a card's title: what it waits for, or what its review says. `tone`: amber (this person) · ok · need · ''. */
export function cardLine(t, p, o = {}) {
  const need = p.needIds.has(t.id);
  if (t.calm && !p.past) return { text: t.calmLine || 'Waits for your merge', tone: '' };
  if (t.state === 'blocked') return need ? { text: 'Waits for your answer', tone: 'amber' } : { text: 'Waits for ' + (str(t.waitsFor) || 'an answer'), tone: 'need' };
  if (need && t.needsYou === 'merge') return t.pullWords ? { text: 'Closed on GitHub without a merge', tone: 'amber' } : { text: 'You merge this one', tone: 'amber' };
  if (need) return { text: 'Waits for your yes', tone: 'amber' };
  if (t.offeredTo) return { text: 'Asked, not accepted yet', tone: '' };
  if (t.state === 'todo' && (t.declinedBy || str(t.givenBackBy))) { const w = str(t.who) || harnessHalf(t.givenBackBy) + ' gave it back'; return { text: w.charAt(0).toUpperCase() + w.slice(1), tone: '' }; }
  if ((t.state === 'todo' || t.state === 'in-progress') && o.place !== false) {
    const pw = placeWordsOf(p.pass, t.id);
    if (pw) return { text: pw.charAt(0).toUpperCase() + pw.slice(1), tone: '' };
  }
  const waits = finishedWaits(t, reviewerOf(t, p.tm));
  if (waits && !(t.reviewed && !t.reviewed.outdated)) return { text: waits, tone: '' };
  if (t.state === 'in-review') {
    if (t.pullWords) return { text: 'Closed on GitHub without a merge', tone: '' };
    const r = reviewFacts(t, p.tm, p.now);
    if (r) return { text: r.text, tone: r.kind === 'approved' ? 'ok' : '' };
  }
  return arr(t.extras).length ? { text: t.extras[0].charAt(0).toUpperCase() + t.extras[0].slice(1), tone: '' } : { text: '', tone: '' };
}

const MERGE_SKEW_MS = 5 * 60 * 1000;
function validAt(v, now = Date.now()) {
  const s = str(v);
  if (!s || s.length > 40) return '';
  const ms = Date.parse(s);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  if (Number.isFinite(now) && ms > now + MERGE_SKEW_MS) return '';
  return s;
}

/** When a finished task was merged, as far as anybody knows: GitHub's time, else when the plan first said it. → { at, from } */
export function mergedWhen(t, since, now = Date.now()) {
  const gh = t && t.github ? validAt(t.github.mergedAt, now) : '';
  if (gh) return { at: gh, from: 'github' };
  if (t && t.state === 'done') {
    const d = validAt(t.since, now);
    if (d) return { at: d, from: 'report' };
  }
  if (t && t.state === 'merged') {
    const m = validAt(t.since, now);
    if (m) return { at: m, from: t.source === 'github' ? 'github' : 'plan' };
  }
  const s = since && typeof since.get === 'function' ? validAt(since.get(t && t.id), now) : '';
  return s ? { at: s, from: 'plan' } : { at: null, from: '' };
}

// ═══ THE MODEL ═════════════════════════════════════════════════════════════

/** "T-017", "17", "t17" → a number; anything else → words. */
export function findOf(text) {
  const q = str(text);
  if (!q) return null;
  const n = /^t?-?0*(\d{1,9})$/i.exec(q);
  if (n) { const want = Number(n[1]); return (t) => Number(String(t.id).replace(/\D/g, '')) === want; }
  const words = q.toLowerCase().split(/\s+/);
  return (t) => { const s = (t.id + ' ' + t.title).toLowerCase(); return words.every((w) => s.includes(w)); };
}

/** The rows: you, the others by name, "Nobody yet". One person: their agents, the planner first. */
function peopleOf(resp, tm, now, past) {
  const agents = arr(resp.orchestration && resp.orchestration.agents).filter((a) => a && a.role !== 'excluded');
  if (tm) {
    const inIt = tm.people.filter((x) => x.here || x.state !== 'left' && x.state !== 'removed' && x.confirmation !== 'never');
    const list = inIt.map((x) => {
      const mine = x.here === true;
      const own = mine ? agents : arr(x.agents);
      const days = x.asOf ? Math.floor((now - Date.parse(x.asOf)) / 86400e3) : 0;
      const asOf = past ? (mine ? 'from your saves' : 'as plan ' + past.version + ' said')
        : mine ? (agents.length === 1 ? 'your agent' : 'your ' + fmtCount(agents.length) + ' agents')
          : !x.asOf ? 'nothing yet' : days >= 1 ? 'nothing new for ' + (days === 1 ? 'a day' : days + ' days') : (fmtAge(x.asOf, now) || 'earlier').replace(/^(?!just now)/, 'as of ');
      const names = mine ? agents.map((a) => harnessHalf(a.name)) : own.map((a) => str(a.label));
      const uniq = [...new Set(names.filter(Boolean))];
      const one = !mine && own.length === 1 ? [str(own[0].label), whereWords(str(own[0].computer), true)].filter(Boolean).join(' · ') : uniq.join(', ');
      return { id: 'p' + x.person, name: mine ? (str(tm.you) || x.name) : x.name, you: mine, face: monogram(null, x.name), asOf, agents: past ? '' : one, waiting: x.confirmation === 'waiting' };
    });
    return list.sort((a, b) => Number(b.you) - Number(a.you) || a.name.localeCompare(b.name));
  }
  return agents.slice().sort((a, b) => Number(b.role === 'orchestrator') - Number(a.role === 'orchestrator') || String(a.name).localeCompare(String(b.name)))
    .map((a) => ({ id: 'a' + idOf(a.agent), agent: a.agent, names: namesOf(a), name: harnessHalf(a.name) || a.agent, you: false, face: monogram(a.harness, a.name), mono: true, plans: a.role === 'orchestrator',
      asOf: [a.here ? 'this computer' : whereWords(str(a.computer), true), past ? 'as plan ' + past.version + ' said' : str(a.lastSaved) ? 'saved ' + (fmtAgeSkew(a.lastSaved, now) || 'earlier') : 'no save yet'].filter(Boolean).join(' · '), agents: '' }));
}

/** Whose row a task stands in. */
function rowOf(t, tm, rows) {
  if (!tm) { const r = rowOfAgent(rows, t.byAgent); return r ? r.id : 'none'; }
  const p = t.declinedBy && !t.offeredTo ? null : t.offeredTo || t.person;
  const id = p ? 'p' + p.person : '';
  return rows.some((x) => x.id === id) ? id : 'none';
}

/**
 * THE PANEL. `m` = tasksModel(resp) and `resp` = the route's answer.
 *   o = { now, held: { person, col, find }, past: pastModel()|null, since: Map id → ISO (the plan's history), keptFrom,
 *         cantWork: Set of harness ids that cannot connect on this computer }
 */
export function panelModel(resp0, m, o = {}) {
  const resp = resp0 || m.resp || {};
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const past = o.past || null;
  const tm = m.team || null;
  const tasks = past ? past.tasks : m.all;
  const people = peopleOf(resp, tm, now, past);
  const solo = !tm || people.length < 2;
  const many = tasks.length > FIND_FROM;
  const rows = solo && tm ? peopleOf(resp, null, now, past) : people;
  for (const t of tasks) t.row = rowOf(t, solo ? null : tm, rows);
  const held = o.held || {};
  const layout = solo && !many ? 'one' : 'rows';
  const hold = { person: layout === 'rows' && (held.person === 'none' || rows.some((r) => r.id === held.person)) ? held.person : '',
    col: layout === 'rows' && (COLUMNS.some((c) => c.id === held.col) || HELD_STATES[held.col]) ? held.col : '', find: many ? str(held.find) : '' };
  const counts = { todo: 0, 'in-progress': 0, 'in-review': 0, merged: 0, blocked: 0, canceled: 0, done: 0 };
  for (const t of tasks) counts[t.state] = (counts[t.state] || 0) + 1;
  return { resp, m, tm: solo ? null : tm, team: tm, now, cantWork: o.cantWork instanceof Set ? o.cantWork : new Set(), past, pass: past ? null : (o.pass || null), tasks, rows, solo, many, layout, held: hold, hit: findOf(hold.find), counts: past ? counts : m.counts, needIds: new Set(past ? [] : m.needs.filter((n) => !n.calm && n.kind !== 'pass').map((n) => n.id)),
    since: o.since || null, keptFrom: o.keptFrom || null };
}

/** The tasks of the current filter, in the order they are drawn: what ‹ and › go through. */
export function filtered(p) {
  const { person, col } = p.held;
  const states = col ? (COLUMNS.find((c) => c.id === col) || HELD_STATES[col]).states : null;
  const list = p.tasks.filter((t) => (!person || t.row === person) && (!states || states.includes(t.state)) && (!p.hit || p.hit(t)));
  const rank = { todo: 0, 'in-progress': 1, blocked: 1, 'in-review': 2, merged: 3, done: 3, canceled: 4 };
  if (col === 'merged') return byMerge(p, list);
  if (p.layout === 'one') return list;
  const at = new Map(p.rows.map((r, i) => [r.id, i]));
  const order = (id) => (at.has(id) ? at.get(id) : 999);
  return list.slice().sort((a, b) => order(a.row) - order(b.row) || rank[a.state] - rank[b.state] || firstly(p)(a, b));
}
/** What the filter is called, for "3 of 14 merged". */
export function filterWord(p) {
  const { person, col, find } = p.held;
  const r = person && p.rows.find((x) => x.id === person);
  return [col ? colLabel(p, COLUMNS.find((c) => c.id === col) || HELD_STATES[col]).toLowerCase() : '', person ? 'of ' + (r ? r.name : 'nobody yet') : '', find ? 'found' : ''].filter(Boolean).join(' ') || 'tasks';
}

const firstly = (p) => (a, b) => Number(p.needIds.has(b.id)) - Number(p.needIds.has(a.id)) || Number(b.state === 'blocked') - Number(a.state === 'blocked') || Number(!!b.offeredTo) - Number(!!a.offeredTo);
const byMerge = (p, list) => list.map((t, i) => ({ t, i, at: Date.parse(mergedWhen(t, p.since, p.now).at || '') || 0 })).sort((a, b) => b.at - a.at || b.i - a.i).map((x) => x.t);

// ═══ THE MARKUP ════════════════════════════════════════════════════════════

const press = (o) => optionButton({ cls: o.cls, id: o.id, inner: o.inner, extra: (o.rove ? ' tabindex="-1"' : '') + ' ' + o.attrs });
const opens = (t) => 'data-kit-row-open="task:' + esc(t.id) + '" data-task-state="' + esc(t.state) + '"';
const faceHtml = (r) => (r.mono ? monoTile(r.face) : '<span class="pn-face" aria-hidden="true">' + esc(r.face) + '</span>');
const stateWord = (t, p) => (p.needIds.has(t.id) ? 'needs you' : t.mark.word.toLowerCase());
const ageOf = (t, p) => (t.source !== 'spec' && str(t.since) ? (fmtAgeSkew(t.since, p.now) || '').replace(/ ago$/, '') : '');
const lastWord = (t) => str(t.reportNote) || (t.state === 'todo' ? '' : str(t.handoff && t.handoff.headline));
const quoted = (t, text) => (text && t.person && !t.person.here ? '“' + text + '”' : text);


/** One task on a person's row; `full` (that row is open) adds its pull request, what it comes after and its agent's last sentence. */
export function cardHtml(t, p, i = 0, full = false) {
  const l = cardLine(t, p);
  const amber = l.tone === 'amber';
  const lead = l.tone === 'amber' || l.tone === 'need' ? markerShape('needs-you', 11) : l.tone === 'ok' ? markerShape('ready', 11) : '';
  const col = COLUMNS.find((c) => c.states.includes(t.state)) || COLUMNS[0];
  const say = full && !p.past && t.state !== 'blocked' ? quoted(t, lastWord(t)) : '';
  const after = full && t.state === 'todo' ? (arr(t.after).length ? t.after : arr(t.needs)) : [];
  const age = p.past ? '' : isFinished(t) ? '' : ageOf(t, p);
  return press({ cls: 'pn-c' + (amber ? ' is-need' : '') + (t.live && !p.past ? ' is-live' : '') + (t.offeredTo ? ' is-asked' : ''), id: 'prj-tcard-' + idOf(t.id), rove: i > 0,
    attrs: opens(t) + ' data-task="' + esc(t.id) + '" data-col="' + col.id + '"',
    inner: '<span class="pn-c-h">' + (t.state === 'blocked' ? '' : '<span class="pn-c-s">' + shapeOf(col.kind, 12) + '</span>') + '<b>' + esc(t.id) + '</b>'
      + (t.mono && t.byAgent && t.row !== 'none' ? '<i aria-hidden="true">' + esc(t.mono) + '</i>' : '') + (full && t.pr && str(t.pr.label) ? '<span>' + esc(t.pr.label) + '</span>' : '') + (age ? '<time>' + esc(age) + '</time>' : '')
      + '<span class="visually-hidden">, ' + esc(stateWord(t, p)) + '</span></span>'
      + '<span class="pn-c-t">' + esc(t.title) + '</span>'
      + (l.text ? '<span class="pn-c-w' + (amber ? ' is-amber' : l.tone === 'ok' ? ' is-ok' : '') + '">' + lead + '<span>' + esc(l.text) + '</span></span>' : '')
      + (say ? '<span class="pn-c-say">' + codeWords(say) + '</span>' : '')
      + (after.length ? '<span class="pn-c-say">after ' + esc(after.join(', ')) + '</span>' : '') });
}

/** One finished task as a line: number, title, who (or its pull request), when. */
function lineHtml(t, p, o = {}) {
  const r = p.rows.find((x) => x.id === t.row);
  const w = mergedWhen(t, p.since, p.now);
  const merged = isFinished(t);
  const when = !merged ? ageOf(t, p) : !w.at ? (o.day ? '' : 'time not kept') : o.day ? clockOf(w.at) : shortAt(w.at, p.now);
  const who = o.person === false ? (t.pr && str(t.pr.label) ? '<span class="pn-f-pr">' + esc(t.pr.label) + '</span>' : '') : r ? faceHtml(r) + '<span>' + esc(r.name) + '</span>' : '<span>Nobody yet</span>';
  return press({ cls: 'pn-f' + (o.person === false ? ' is-own' : '') + (merged ? ' is-done' : ''), id: 'prj-tcard-' + idOf(t.id), rove: o.i > 0, attrs: opens(t) + ' data-task="' + esc(t.id) + '" data-col="' + esc(t.state) + '"',
    inner: (t.state === 'canceled' ? markerShape('off', 14) : p.needIds.has(t.id) || t.state === 'blocked' ? markerShape('needs-you', 14) : shapeOf(t.mark.kind, 14)) + '<b>' + esc(t.id) + '</b><span class="pn-f-t">' + esc(t.title) + '</span><span class="pn-f-w">' + who + '</span><time>' + esc(when) + '</time>' + CHEV
      + '<span class="visually-hidden">, ' + esc(stateWord(t, p)) + '</span>' });
}

/** The planner's two letters, as its saves and cards have them. */
const plannerMono = (p, name) => { const a = arr(p.resp.orchestration && p.resp.orchestration.agents).find((x) => x && x.role === 'orchestrator'); return monogram(a && a.harness, name); };

/** An earlier plan whose goal the history does not hold. */
const NO_GOAL = 'The goal as it was written then is not kept.';

/** The planner's card over the whole width: whose plan, which, when, and the goal in at most two lines. */
function goalBar(p) {
  const { m, past } = p;
  const o = m.orchestrator;
  const planner = p.team && p.team.planner && !p.team.planner.here ? p.team.planner : null;
  const name = planner ? planner.name + '’s ' + (str(planner.agent) || 'agent') : o ? o.harness : 'The agent that plans';
  const mono = planner ? monogram(null, str(planner.agent) || name) : plannerMono(p, name);
  if (past) {
    return '<div class="pn-goal is-still">' + monoTile(mono) + '<span><small>' + esc((past.goal !== null ? 'Goal · ' : '') + (past.planner || name) + '’s plan ' + past.version + ', saved ' + atWords(past.savedAt, p.now)) + '</small>'
      + (past.goal !== null ? '<strong>' + codeWords(past.goal) + '</strong>' : '<span class="pn-goal-no">' + NO_GOAL + '</span>') + '</span></div>';
  }
  const place = !o || planner ? '' : o.here ? 'this computer' : str(o.name.split(' · ')[1]); const where = place ? ' ' + whereWords(place) : '';
  const line = 'Goal · ' + name + ' plans' + where + (m.spec.version !== null ? ' · plan ' + m.spec.version : '') + (m.spec.saved ? ', saved ' + (fmtAgeSkew(m.spec.saved, p.now) || 'earlier') : '');
  return press({ cls: 'pn-goal', id: 'prj-goal', attrs: 'data-kit-row-open="goal"', inner: monoTile(mono) + '<span><small>' + esc(line) + '</small><strong>' + codeWords(plainGoal(m.goal) || 'Not written yet.') + '</strong></span>' + CHEV });
}

const showAll = () => button({ kind: 'quiet', size: 'sm', label: 'Show all', id: 'prj-show-all', attrs: { 'data-pn-all': '1' } });
/** "2 more": the rest of that person's To do opens their row, the rest of their finished tasks that list. */
const more = (n, r, col) => button({ kind: 'quiet', size: 'sm', label: fmtCount(n) + ' more', attrs: { 'data-pn-person': r.id, 'data-pn-more': col, 'aria-label': fmtCount(n) + ' more of ' + r.name } });

/** The four large numbers: the progress, and each the filter of its state. */
function headsHtml(p) {
  const any = p.held.person || p.held.col || p.held.find;
  const n = p.rows.length;
  const people = p.tm ? fmtCount(n) + ' people' : fmtCount(n) + (n === 1 ? ' agent' : ' agents');
  return '<div class="pn-heads' + (p.held.col ? ' is-held' : '') + '" role="group" aria-label="Tasks by state"><span class="pn-who">' + (any ? showAll() : esc(people)) + '</span>' + COLUMNS.map((c) => {
    const k = c.states.reduce((a, s) => a + (p.counts[s] || 0), 0);
    const on = p.held.col === c.id;
    return '<div class="pn-hd" data-c="' + c.id + '">' + press({ cls: 'pn-h', id: 'prj-col-' + c.id, attrs: 'data-pn-col="' + c.id + '" aria-pressed="' + on + '"', inner: shapeOf(c.kind, 14) + '<b>' + fmtCount(k) + '</b><span>' + colLabel(p, c) + '</span>' })
      + (c.id === 'in-progress' && p.counts.blocked ? press({ cls: 'pn-bl', id: 'prj-col-blocked', attrs: 'data-pn-col="blocked" aria-pressed="' + (p.held.col === 'blocked') + '"', inner: markerShape('needs-you', 11) + '<span>' + fmtCount(p.counts.blocked) + ' blocked</span>' }) : '') + '</div>';
  }).join('') + '</div>';
}

/** One person's row. Open: everything of theirs; small: one line of counts; else what moves, the next To do, the two latest merges. */
function rowHtml(r, p) {
  const mine = p.tasks.filter((t) => t.row === r.id);
  const hits = p.hit ? mine.filter(p.hit) : mine;
  const open = p.held.person === r.id || (!!p.hit && hits.length > 0 && !p.held.person);
  const small = !open && (!!p.held.person || !!p.hit);
  const list = open ? hits : mine;
  const of = (c) => list.filter((t) => c.states.includes(t.state)).sort(firstly(p));
  let i = 0;                                             // one tab stop: the row's first task press
  const cell = (c) => {
    const l = of(c); const n = l.length;
    let h = '';
    if (small || (open && c.id === 'merged')) {
      const bl = c.id === 'in-progress' ? l.filter((t) => t.state === 'blocked').length : 0;
      h = (n ? '<span class="pn-n">' + shapeOf(c.kind, 12) + fmtCount(n) + '<span class="visually-hidden"> ' + colLabel(p, c).toLowerCase() + '</span></span>' : '') + (bl ? '<span class="pn-n">' + markerShape('needs-you', 11) + fmtCount(bl) + ' blocked</span>' : '');
    } else if (c.id === 'merged') {
      const last = byMerge(p, l);
      h = last.slice(0, 2).map((t) => press({ cls: 'pn-m', id: 'prj-tcard-' + idOf(t.id), rove: i++ > 0, attrs: opens(t) + ' data-task="' + esc(t.id) + '" data-col="merged" title="' + esc(t.title) + '" aria-label="' + esc(t.id + ' ' + t.title + ', ' + stateWord(t, p)) + '"', inner: markerShape('ready', 12) + esc(t.id) })).join('') + (n > 2 ? more(n - 2, r, 'merged') : '');
    } else if (c.id === 'todo' && !open && p.many) {
      const first = l.filter((t, k) => k === 0 || t.offeredTo || p.needIds.has(t.id));
      h = first.map((t) => cardHtml(t, p, i++)).join('') + (n > first.length ? more(n - first.length, r, 'todo') : '');
    } else h = l.map((t) => cardHtml(t, p, i++, open)).join('');
    return '<div class="pn-cell" data-c="' + c.id + '" role="group" aria-label="' + colLabel(p, c) + '">' + h + '</div>';
  };
  const cells = COLUMNS.map(cell).join('');
  const done = open ? byMerge(p, of(COLUMNS[3])).concat(list.filter((t) => t.state === 'canceled')) : [];
  const c0 = of(COLUMNS[0]).length; const c3 = of(COLUMNS[3]).length;
  const nar = (n, kind, w) => (n ? '<span class="pn-n" data-s="' + kind + '">' + markerShape(kind, 12) + fmtCount(n) + ' ' + w + '</span>' : '');
  const sub = small ? '' : '<small>' + esc(r.asOf) + '</small>' + (open && r.agents ? '<small>' + esc(r.agents) + '</small>' : '');
  return '<section class="pn-r' + (small ? ' is-small' : '') + (open ? ' is-open' : '') + (r.id === 'none' ? ' is-none' : '') + '" data-pn-who="' + esc(r.id) + '" aria-label="' + esc(r.name) + '">'
    + press({ cls: 'pn-p', id: 'prj-person-' + r.id, attrs: 'data-pn-person="' + esc(r.id) + '" aria-pressed="' + (p.held.person === r.id) + '"',
      inner: (r.id === 'none' ? '<span class="pn-face is-none" aria-hidden="true"></span>' : faceHtml(r)) + '<span><strong>' + esc(r.name) + (r.you ? ' <em>you</em>' : r.plans ? ' <em>plans</em>' : '') + '</strong>' + sub + '</span>' })
    + '<span class="pn-nar" aria-hidden="true">' + nar(c0, 'off', 'to do') + nar(c3, 'ready', finishedWord(p).toLowerCase()) + '</span>' + cells
    + (done.length ? '<div class="pn-openf">' + done.map((t) => lineHtml(t, p, { person: false, i: i++ })).join('') + '</div>' : '') + '</section>';
}
const NOBODY = { id: 'none', name: 'Nobody yet', asOf: 'given out in the next plan', agents: '' };

/** A number was pressed: that state's tasks as lines, the finished by day, the others by person. */
function stateList(p) {
  const list = filtered(p);
  const col = p.held.col;
  const groups = [];
  const into = (key, head, sub, t) => { let g = groups.find((x) => x.key === key); if (!g) groups.push(g = { key, head, sub, list: [] }); g.list.push(t); };
  for (const t of list) {
    if (col !== 'merged') { const r = p.rows.find((x) => x.id === t.row) || NOBODY; into(r.id, r.name, '', t); continue; }
    const at = mergedWhen(t, p.since, p.now).at;
    if (at) into(String(dayStartOf(at)), dayHead(at, p.now), '', t);
    else into('before', p.keptFrom ? 'Before ' + dayOf(p.keptFrom, p.now) : 'Time not known', p.keptFrom ? 'the time of a merge is kept since then' : 'the app has kept it since v4.20.0', t);
  }
  const gone = col === 'merged' ? p.tasks.filter((t) => t.state === 'canceled' && (!p.held.person || t.row === p.held.person) && (!p.hit || p.hit(t))) : [];
  if (gone.length) groups.push({ key: 'canceled', head: 'Canceled', sub: 'stopped on purpose', list: gone });
  let i = 0;
  return groups.length ? groups.map((g) => '<section class="pn-day"><h3>' + esc(g.head) + (g.sub ? ' <span>' + esc(g.sub) + '</span>' : '') + '</h3>' + g.list.map((t) => lineHtml(t, p, { day: col === 'merged', i: i++ })).join('') + '</section>').join('')
    : '<p class="pn-empty">' + (p.held.find ? 'No task here has “' + esc(p.held.find) + '”.' : 'No task here.') + '</p>';
}

function rowsHtml(p) {
  if (p.hit && !p.tasks.some((t) => p.hit(t))) return '<p class="pn-empty">No task has “' + esc(p.held.find) + '” in its number or title.</p>';
  const none = p.tasks.some((t) => t.row === 'none') ? [NOBODY] : [];
  return p.rows.concat(none).map((r) => rowHtml(r, p)).join('');
}

// ── one person, few tasks ──

/** Where a task stands in the goal's progress: finished, waiting for this person, on somebody's desk, not begun. */
const SEG = (t, p) => (isFinished(t) ? 'done' : t.state === 'canceled' ? 'canceled' : p.needIds.has(t.id) ? 'need' : t.state === 'todo' ? 'todo' : 'on');
const SEG_ORDER = ['done', 'need', 'on', 'todo', 'canceled'];
/** The goal's progress: one press per task, its colour its state, finished first. */
function progressHtml(p) {
  const list = p.tasks.map((t) => ({ t, k: SEG(t, p) })).sort((a, b) => SEG_ORDER.indexOf(a.k) - SEG_ORDER.indexOf(b.k));
  return '<span class="lv-prog" role="group" aria-label="Tasks" data-pn-rove>' + list.map(({ t, k }, i) => press({ cls: 'lv-seg', id: 'prj-task-' + idOf(t.id), rove: i > 0,
    attrs: opens(t) + ' data-task="' + esc(t.id) + '" data-seg="' + k + '" title="' + esc(t.id + ' ' + t.title) + '" aria-label="' + esc(t.id + ' ' + t.title + ', ' + stateWord(t, p)) + '"', inner: '<i aria-hidden="true"></i>' })).join('') + '</span>';
}

/** What an agent is on: blocked, in progress, in review (your merge first), then a merge the plan does not know yet. */
const DESK = (p) => (t) => (t.state === 'blocked' ? 0 : t.state === 'in-progress' ? 1 : t.state === 'in-review' ? (p.needIds.has(t.id) ? 2 : 3) : t.source === 'github' ? 4 : t.state === 'done' ? 5 : 9);

function buildersOf(p) {
  const agents = arr(p.resp.orchestration && p.resp.orchestration.agents).filter((a) => a && a.role !== 'excluded');
  const rank = DESK(p);
  return agents.map((a) => {
    const mine = p.tasks.filter((t) => namesOf(a).includes(t.byAgent));
    const desk = mine.filter((t) => rank(t) < 9).sort((x, y) => rank(x) - rank(y));
    return { a, name: harnessHalf(a.name) || a.agent, mono: monogram(a.harness, a.name), task: desk[0] || null, also: desk.slice(1).filter((t) => !isFinished(t) && !p.needIds.has(t.id)), next: mine.find((t) => t.state === 'todo') || null, won: mine.filter(isFinished) };
  }).filter((b) => b.a.role !== 'orchestrator' || b.task || b.next || (b.won.length && p.tasks.every((t) => isFinished(t) || t.state === 'canceled')))
    .sort((x, y) => x.name.localeCompare(y.name) || String(x.a.agent).localeCompare(String(y.a.agent)));
}

/** The one line a builder's box needs beside its state: a review, a merge, the result of a finished task. What else the agent said is in the task's panel. */
function deskLine(t, p) {
  if (t.calm && !p.past) return (t.calmLine || 'Waits for your merge') + '.';
  if (t.state === 'merged') return pullWords(t, p.now);
  if (t.state === 'done') return str(t.reportNote);
  if (t.state !== 'in-review') return '';
  const waits = finishedWaits(t, reviewerOf(t, null));
  if (waits && !(t.reviewed && !t.reviewed.outdated)) return waits + '.';
  if (t.pullWords) return 'It was closed on GitHub without a merge.';
  const r = reviewFacts(t, null, p.now);
  if (p.needIds.has(t.id)) return r && r.kind === 'asked' ? r.text + ' it. You merge it after that.' : r && r.kind === 'changes' ? r.text + ' first.' : 'Waits for your merge.';
  return r ? r.text + (r.kind === 'asked' ? ' it. Nothing for you yet.' : '.') : 'Waits for its merge.';
}

/** One box of "Who builds what", here and on a start list (views/start/page.js): who, a grey word, a mark, what it does. `tile`, `mark` and `inner` are trusted markup. */
export function boxHtml(o) {
  return '<li class="lv-b" data-k="' + esc(o.k) + '"' + (o.open ? ' data-pn-open="' + esc(o.open) + '"' : '') + '>' + o.tile
    + '<span class="lv-b-n"><strong>' + esc(o.name) + '</strong>' + esc(o.sub) + '</span>' + (o.mark || '') + (o.inner || '') + '</li>';
}
/** The goal, the lines (tasks-wire.js drawFlow) and the boxes: the one picture of who builds what. Trusted markup. */
export function flowHtml(card, who) {
  return '<div class="kit-ho-main">' + card + '<span class="lv-flow" aria-hidden="true"><svg data-pn-flow data-morph-owned focusable="false"></svg></span><div class="lv-who">' + who + '</div></div>';
}

/** One builder's box. A press anywhere on it is the press on its task in the goal's progress (`data-pn-open`, tasks-wire.js), so a task stays ONE control. */
function builderHtml(b, p, finished) {
  const { a } = b;
  const t = b.task;
  const ago = str(a.lastSaved) ? fmtAgeSkew(a.lastSaved, p.now) || 'earlier' : '';
  const inUse = a.presence === 'in-use-now' && !p.past;
  const shown = t || b.next;
  const passPlace = !p.past && !finished && shown ? placeWordsOf(p.pass, shown.id) : '';
  const where = passPlace || [a.here ? 'this computer' : whereWords(str(a.computer), true), p.past || finished ? '' : inUse ? 'in use now' : ago || 'no save yet'].filter(Boolean).join(' · ');
  const need = !!t && p.needIds.has(t.id);
  const cant = !p.past && a.here === true && p.cantWork.has(a.harness);
  // v4.24.0: on a finished plan an agent that had no task built nothing: no green, no tick, no "0 merged".
  const idle = finished && !b.won.length;
  const k = idle ? 'off' : finished || (t && isFinished(t)) ? 'done' : cant ? 'cant' : need ? 'need' : t && t.state === 'in-progress' && inUse ? 'live' : t ? 'on' : 'off';
  const asks = need && t.state === 'blocked' && questionOf(t).by === 'agent' && !!questionOf(t).text;
  const mk = idle ? marker('off', { word: 'No task' }) : finished ? marker('ready', { word: finishedWord(p).toLowerCase(), count: b.won.length, countFirst: true }) : cant ? marker('error', { word: 'Can’t work' })
    : asks ? marker('needs-you', { word: 'Asks you' }) : t ? marker(t.mark.kind, { word: t.mark.word }) : marker('off', { word: p.tasks.length ? 'No task' : 'Ready to start' });
  const line = t && !finished ? deskLine(t, p) : '';
  return boxHtml({ k, open: t && !finished ? t.id : '', tile: monoTile(b.mono), name: b.name, sub: where, mark: mk, inner: (t && !finished ? '<p class="lv-t">' + esc(t.title) + '</p>' + (line ? '<p class="lv-then">' + codeWords(line) + '</p>' : '') : '')
    + (finished ? '' : b.also.map((x) => '<p class="lv-then">also ' + esc(x.title) + '</p>').join('') + (b.next ? '<p class="lv-then">' + (t ? 'then ' : 'next ') + esc(b.next.title) + '</p>' : '')) });
}

/** The text that starts a plan, or the next one: the person finishes its last sentence. */
export function goalPrompt(o = {}) {
  const where = '"' + str(o.project) + '" in the "' + str(o.domain) + '" domain';
  return o.next === true
    ? 'Load the project context for ' + where + ' from The Curator (get_project_context). Every task of the plan is ' + (o.done === true ? 'finished: note that in the plan (a finished task is written as merged)' : 'merged: note that in the plan') + ' and close it. Then plan what comes next with me, and give each new task to an agent that builds.\n\nWhat I want to reach next: '
    : 'Load the project context for ' + where + ' from The Curator (get_project_context). You plan the tasks of this project: write the goal and the first tasks as its plan (save_spec), and give each task to an agent that builds.\n\nWhat I want to reach: ';
}

/**
 * The panel's foot, only where the page's Copy "continue" (its header) is not the whole answer: the text that starts a
 * plan, the text for the next goal, and why to continue now. null: nothing to add.
 */
export function footFacts(p) {
  const planner = p.m.orchestrator ? p.m.orchestrator.harness : 'the agent that plans';
  const mine = !p.team || !p.team.planner || p.team.planner.here;
  if (!mine) return null;
  const live = p.tasks.filter((t) => t.state !== 'canceled');
  const here = p.m.orchestrator && p.m.orchestrator.here;
  const at = p.m.orchestrator && !here ? str(p.m.orchestrator.name.split(' · ')[1]) : '';
  if (!p.tasks.length) return { label: 'Copy the text', act: 'copy-goal', sub: 'for ' + planner + (here ? ' on this computer' : at ? ' ' + whereWords(at) : '') };
  if (live.length && live.every(isFinished)) return { label: 'Copy the text for the next goal', act: 'copy-goal-next', sub: 'for ' + planner + ': it closes this plan and asks what comes next' };
  const why = live.some((t) => t.state === 'done') ? 'finished task' : live.some((t) => t.source === 'github') ? 'merge' : '';
  return why ? { sub: 'The plan does not say the ' + why + ' yet: continue in ' + planner + ', and it notes it and gives out what comes next.' } : null;
}

function oneHtml(p) {
  const { m, past } = p;
  const o = m.orchestrator;
  const planner = past && past.planner ? past.planner : o ? o.harness : 'The agent that plans';
  const live = p.tasks.filter((t) => t.state !== 'canceled');
  const done = live.filter(isFinished).length;
  const finished = live.length > 0 && done === live.length;
  const last = finished ? live.map((t) => Date.parse(mergedWhen(t, p.since, p.now).at || '') || 0).sort((a, b) => b - a)[0] : 0;
  const start = !past && !p.tasks.length && !str(m.goal);
  const goal = past ? past.goal : plainGoal(m.goal) || 'Not written yet.';
  const by = start ? planner + ' plans' : [past ? planner + '’s plan ' + past.version + ', saved ' + atWords(past.savedAt, p.now) : planner + ' plans',
    live.length ? (finished ? (done === 1 ? 'the task is done' : 'all ' + fmtCount(done) + ' tasks done') : fmtCount(done) + ' of ' + fmtCount(live.length) + ' done') : '',
    last ? 'last ' + (p.counts.done ? 'finished ' : 'merge ') + atWords(last, p.now) : ''].filter(Boolean).join(' · ');
  const card = '<div class="lv-goal"><small>' + esc(by) + '</small>'
    + (start ? '<strong class="lv-goal-t">' + esc('Tell ' + planner + ' what you want to reach') + '</strong><p class="lv-then">' + esc('Copy the text, paste it into ' + planner + ' and finish its last sentence: “What I want to reach: …” It writes the goal and the first tasks, and they appear here.') + '</p>'
      : past ? (goal === null ? '<span class="lv-then">' + NO_GOAL + '</span>' : '<strong class="lv-goal-t">' + codeWords(goal) + '</strong>')
        : press({ cls: 'lv-goal-t', id: 'prj-goal', attrs: 'data-kit-row-open="goal" aria-haspopup="dialog"', inner: '<span class="visually-hidden">Open the plan: </span>' + codeWords(goal) }))
    + (p.tasks.length ? progressHtml(p) : '') + '</div>';
  const bs = buildersOf(p);
  return flowHtml(card, bs.length ? '<ul class="lv-bs" aria-label="' + (finished ? 'Who built it' : 'Who builds') + '">' + bs.map((b) => builderHtml(b, p, finished)).join('') + '</ul>' : '<p class="prj-sub">No other agent has saved here yet.</p>');
}

/** The search field of a large board. */
const findHtml = (p) => '<label class="pn-find">' + icon('search', { size: 14 }) + '<input type="text" id="prj-find" data-pn-find autocomplete="off" spellcheck="false" placeholder="Find a task: number or word" aria-label="Find a task: number or word" value="' + esc(p.held.find) + '"></label>';

/**
 * WHO BUILDS WHAT: the heading with Find and Earlier, and the picture.
 *   o = { earlier: false hides the press, lead: the panel's own text may be the page's one primary }
 */
export function panelHtml(p, o = {}) {
  const live = p.tasks.filter((t) => t.state !== 'canceled');
  const finished = !p.past && live.length > 0 && live.every(isFinished);
  const start = !p.tasks.length && !p.past;
  const head = '<div class="prj-eyebrow-bar"><h2 class="prj-eyebrow">' + (start ? 'Start here' : finished ? 'Who built what' : 'Who builds what') + '</h2>'
    + '<span class="pn-tools">' + (p.many ? findHtml(p) : '') + (p.past || start || o.earlier === false ? '' : linkButton({ label: 'Earlier', attrs: { id: 'prj-earlier', 'data-pn-earlier': '1', 'aria-label': 'Earlier: the plan before this one' } })) + '</span></div>';
  const f = p.past ? null : footFacts(p);
  const miss = p.past && p.past.missing ? '<p class="pn-empty" data-never-pro>' + (p.past.missing === 1 ? 'One more task was in this plan.' : fmtCount(p.past.missing) + ' more tasks were in this plan.') + ' What they were then is not kept' + (p.past.unknown.length ? ': ' + esc(p.past.unknown.join(', ')) : '') + '.</p>' : '';
  const body = p.layout === 'one' ? oneHtml(p) : goalBar(p) + headsHtml(p) + (p.held.col ? stateList(p) : rowsHtml(p));
  return '<section class="lv-sec" aria-label="Who builds what">' + head + '<div class="kit-ho is-plan lv' + (p.layout === 'rows' ? ' pn' : '') + (p.past ? ' is-past' : '') + '" data-prj-board data-pn="' + p.layout + '">' + body + miss
    + (f ? '<div class="kit-ho-foot">' + (f.label ? button({ kind: o.lead === true && !p.m.needs.length ? 'primary' : 'secondary', size: 'sm', label: f.label, icon: 'copy', id: 'prj-panel-copy', attrs: { 'data-prj-act': f.act } }) : '') + '<span class="prj-sub">' + esc(f.sub) + '</span></div>' : '') + '</div></section>';
}

/**
 * F40: WHO PLANS AND WHO BUILDS, for the table of Agent harnesses: "Plans on this computer",
 * "Builds on Mac mini". `id` = a row of that table; `ids` = all its rows. '' when the project is not orchestrated.
 */
export function roleWords(resp, id, ids = []) {
  if (!resp || resp.on !== true) return '';
  const rowId = (a) => (a.harness === 'claude-code' && /^Claude app/.test(str(a.name)) && ids.includes('claude-desktop') ? 'claude-desktop' : a.harness);
  const mine = arr(resp.orchestration && resp.orchestration.agents).filter((a) => a && rowId(a) === id);
  const say = (role, verb) => {
    const on = [...new Set(mine.filter((a) => a.role === role).map((a) => (a.here ? 'this computer' : str(a.computer) || 'another computer')))].sort((a, b) => Number(b === 'this computer') - Number(a === 'this computer'));
    const pcs = on.filter((x) => whereWords(x) !== 'in the cloud');
    const at = [pcs.length ? 'on ' + pcs.join(' and ') : '', on.length > pcs.length ? 'in the cloud' : ''].filter(Boolean).join(' and ');
    return at ? verb + ' ' + at : '';
  };
  return [say('orchestrator', 'Plans'), say('worker', 'Builds'), say('excluded', 'Gets no tasks')].filter(Boolean).join(' · ');
}

// ═══ AN EARLIER MOMENT ═════════════════════════════════════════════════════

/** A login or an agent of the history → who it is now, as the board names them. */
function whoThen(ref, resp, m) {
  const s = str(ref);
  if (!s) return null;
  const team = resp.team;
  if (team && (s[0] === '@' || /^u\d/.test(s))) {
    const p = arr(team.people).find((x) => (s.startsWith('@#') ? String(x.person) === s.slice(2) : s[0] === '@' ? str(x.login).toLowerCase() === s.slice(1).toLowerCase() : String(x.person) === /^u(\d+)/.exec(s)[1]));
    return p ? { person: { person: p.person, name: p.name, here: p.here === true }, name: p.name, mono: '' } : { person: null, name: s, mono: '' };
  }
  const a = rowOfAgent(arr(resp.orchestration && resp.orchestration.agents), s);
  const me = team ? arr(team.people).find((x) => x.here) : null;
  const known = a || m.all.find((t) => t.byAgent === s);
  const name = a ? a.name : known ? known.by : s.split('/')[0];
  return { person: me ? { person: me.person, name: me.name, here: true } : null, name, mono: monogram(a ? a.harness : s.split('/')[0], name) };
}

/** An agent or a person of the plan's history, as a sentence names them: "Ben Ito", "you", "Codex", and "Codex on Mac mini" where a second Codex is here. */
export function refName(ref, resp, m) {
  const w = whoThen(ref, resp, m);
  if (!w) return '';
  if (/^(@|u\d)/.test(str(ref))) return w.person && w.person.here ? 'you' : w.name;
  const half = harnessHalf(w.name);
  const twins = arr(resp.orchestration && resp.orchestration.agents).filter((a) => a && harnessHalf(a.name) === half);
  const place = str(w.name.split(' · ')[1]);
  return half + (twins.length > 1 && place ? ' ' + whereWords(place) : '');
}

/** GET …/plan-at → the tasks as they stood, shaped like the board's own. Null when the app does not know that moment. */
export function pastModel(at, resp, m) {
  if (!at || at.ok !== true || at.known !== true) return null;
  const word = { todo: ['off', 'To do'], 'in-progress': ['working', 'In progress'], 'in-review': ['waiting', 'In review'], merged: ['ready', 'Merged'], blocked: ['needs-you', 'Blocked'], canceled: ['off', 'Canceled'], done: ['ready', 'Done'] };
  const orch = whoThen(at.orchestrator, resp, m);
  return {
    at: at.at, version: at.version, savedAt: at.savedAt,
    goal: typeof at.goal === 'string' ? (plainGoal(at.goal) || 'Not written yet.') + (at.goalCut === true ? ' …' : '') : null,   // null: not kept, and said so
    missing: at.missing || 0, unknown: arr(at.unknown), complete: at.complete === true, planner: orch ? harnessHalf(orch.name) : '',
    tasks: arr(at.tasks).map((t) => {
      const by = whoThen(t.by, resp, m); const rv = whoThen(t.review, resp, m);
      const [kind, w] = word[t.state] || word.todo;
      return { id: t.id, title: t.title, state: t.state, byAgent: t.by || null, by: by ? by.name : null, who: by ? by.name : '', person: by ? by.person : null, mono: by ? by.mono : '', review: rv ? rv.name : null, reviewPerson: rv ? rv.person : null,
        reviewed: t.reviewed || null, pr: t.pr ? { label: /^#?\d+$/.test(String(t.pr)) ? '#' + String(t.pr).replace('#', '') : 'pull request', url: null } : null, since: t.since || null, source: t.source, needsYou: null, after: [], needs: [], extras: [], live: false,
        mark: { kind, word: w }, pullWords: '' };
    }),
  };
}

/** Why an earlier board cannot be drawn, in words. `at` = the route's answer (or null: it could not be read). */
export function noPastWords(at) {
  if (!at || at.ok !== true) return 'The earlier board could not be read just now.';
  if (at.reason === 'other-person') return 'Another person plans this project, and the app keeps earlier boards only where the plan is written.';
  if (at.reason === 'spec-unreadable') return 'The plan of this project cannot be read right now.';
  if (at.reason === 'no-plan' || at.reason === 'no-plan-yet') return 'There was no plan yet.';
  if (at.from) return 'The board is kept since ' + atWords(at.from) + '.';
  return 'The app keeps earlier boards from the next saved plan on.';
}

/**
 * The band over an earlier moment. `b` = { at, version, prev: {version, at}|null, next: {version, at}|null, waiting, none: words|'' }
 */
export function bandHtml(b, now = Date.now()) {
  const step = (s, dir) => (s ? button({ kind: 'secondary', size: 'sm', label: dir < 0 ? '‹ Plan ' + s.version : 'Plan ' + s.version + ' ›', id: 'prj-step-' + (dir < 0 ? 'back' : 'on'), attrs: { 'data-pn-at': s.at } }) : '');
  const title = b.waiting ? 'Reading the board of ' + atWords(b.at, now) + '…' : b.none ? 'No earlier board to show' : 'You are looking at ' + dayOf(b.at, now) + ', ' + clockOf(b.at);
  const line = b.waiting ? '' : b.none || 'The whole page shows that moment. To answer or merge, go back to now.';
  return '<section class="pn-band" aria-live="polite" data-never-pro>' + icon('clock', { size: 18 }) + '<div><strong id="prj-band" tabindex="-1">' + esc(title) + '</strong>' + (line ? '<span>' + esc(line) + '</span>' : '') + '</div><span class="pn-step">'
    + step(b.prev, -1) + step(b.next, 1) + button({ kind: b.none ? 'secondary' : 'primary', size: 'sm', label: b.none ? 'Close' : 'Back to now', id: 'prj-now', attrs: { 'data-pn-now': '1' } }) + '</span></section>';
}
