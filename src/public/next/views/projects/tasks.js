// views/projects/tasks.js — THE TASKS TAB (v4.18.0, contract §6/§7, pictures
// 03 Tasks Simple, 03b the task drawer, 04 the Pro Board; owner answers
// 2026-12-14: Q1 In progress / Canceled, Q3 the first tab reads "Tasks" while
// orchestration is on, Q5 Blocked shows ◆ at once).
//
// DOM-FREE: the model and the markup are plain functions of the route's JSON
// (`GET /api/memory/:domain/:project/tasks`, contract §6, verbatim), so
// scripts/test-projects-page.js draws Simple and Pro from ONE model in Node.
//
// ── ONE MODEL, TWO LAYOUTS ─────────────────────────────────────────────────
//   tasksModel(resp)            the words, the order, the needs, the counts
//   tasksPanel(model, {pro})    Simple: Goal · the state bar · Needs you · one
//                               list (merged and canceled folded) · Handoffs
//                               Pro: the same Goal and Needs you, the Spec line
//                               (`SPEC.md · version 14`), and the Board
//                               (To do · In progress · In review · Merged)
//   taskDrawerParts(model, id)  one task: its facts, its latest handoff
// A warning (a line the Spec could not read, a role disagreement), a need, a
// refusal is drawn in BOTH layouts (never Pro-only). Pro adds density only.
//
// ── THE COLOURS (the owner's orchestrator, 2026-12-14) ─────────────────────
// The state bar uses STATUS colours only: green for Merged, amber for Blocked
// and a merge that waits on you, greys for the rest. A domain's colour is
// reserved for the domain's identity and never paints a task.
//
// Only `prj-` LAYOUT classes are written here; every row, marker, fold, tag,
// button, needs list and drawer part is the kit's own call.

import { row } from '../../shared/row.js';
import { notice } from '../../shared/notice.js';
import { marker, markerShape, inUseNowMark } from '../../shared/status.js';
import { button, infoTip } from '../../shared/button.js';
import { needsHome } from '../../shared/bands.js';
import { stackBar } from '../../shared/viz.js';
import { renderFoldRows, renderFoldRow } from '../../shared/section.js';
import { drawerGroup, drawerSection, drawerNote } from '../../shared/drawer.js';
import { routeOf } from '../../shared/route.js';
import { routeMarkHtml } from '../../shared/route-mark.js';
import { fmtAgeSkew, fmtCount } from '../../shared/format.js';
import { TASKS, BOARD, ORCHESTRATOR } from '../../shared/words.js';
import { tag } from '../../shared/labels.js';
import { monogram } from './model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const idOf = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '-');

// ═══════════════════════════════════════════════════════════════════════════
// THE SIX STATES (contract §1.1) → the closed marker vocabulary
// ═══════════════════════════════════════════════════════════════════════════

/** wire value → { kind, word } (shared/status.js MARKER_WORDS). No new kind, no new colour. */
export const TASK_STATES = Object.freeze({
  'todo': Object.freeze({ kind: 'off', word: 'To do' }),
  'in-progress': Object.freeze({ kind: 'working', word: 'In progress' }),
  'in-review': Object.freeze({ kind: 'waiting', word: 'In review' }),
  'merged': Object.freeze({ kind: 'ready', word: 'Merged' }),
  'blocked': Object.freeze({ kind: 'needs-you', word: 'Blocked' }),
  'canceled': Object.freeze({ kind: 'off', word: 'Canceled' }),
});
export const STATE_ORDER = Object.freeze(['todo', 'in-progress', 'in-review', 'merged', 'blocked', 'canceled']);
const stateOf = (s) => (Object.prototype.hasOwnProperty.call(TASK_STATES, s) ? s : 'todo');

/** A task's marker: Blocked is ◆ at once (Q5); In review that YOU merge is ◆ Needs you. */
export function taskMark(t) {
  const s = stateOf(t && t.state);
  if (s === 'in-review' && t && t.needsYou === 'merge') return { kind: 'needs-you', word: 'Needs you' };
  return TASK_STATES[s];
}

/** The Board's four columns (Pro). Blocked stays in In progress (it is on someone's desk). */
export const BOARD_COLUMNS = Object.freeze([
  Object.freeze({ id: 'todo', label: 'To do', states: ['todo'] }),
  Object.freeze({ id: 'in-progress', label: 'In progress', states: ['in-progress', 'blocked'] }),
  Object.freeze({ id: 'in-review', label: 'In review', states: ['in-review'] }),
  Object.freeze({ id: 'merged', label: 'Merged', states: ['merged'] }),
]);

/**
 * The state bar's parts — STATUS colours only (stackBar tones): Merged `done`
 * (green), In review `neutral`, In progress `off` (greys), Blocked and a merge
 * that waits on you `need` (the only amber). To do is the bar's own track
 * (nothing started); Canceled is not on the bar (said in the legend).
 */
export const BAR_TONES = Object.freeze({ merged: 'done', 'in-review': 'neutral', 'in-progress': 'off', needs: 'need' });

// ═══════════════════════════════════════════════════════════════════════════
// THE MODEL
// ═══════════════════════════════════════════════════════════════════════════

/** "Claude Code · MacBook Pro" → "Claude Code" (the harness half of an agent's name). */
export function harnessHalf(name) {
  const s = str(name);
  const i = s.indexOf(' · ');
  return i === -1 ? s : s.slice(0, i);
}
function andList(list) {
  const l = list.filter(Boolean);
  if (l.length <= 1) return l.join('');
  return l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
}

/**
 * The header's ONE sentence while orchestration is on (pictures 02d, 03):
 * "Claude Code plans on MacBook Pro · Codex, Antigravity and OpenCode build."
 */
export function tasksSentence(resp) {
  const o = resp && resp.orchestration ? resp.orchestration : null;
  if (!o || !o.orchestrator) return '';
  const orchName = str(o.orchestrator.name) || str(o.orchestrator.agent);
  const on = orchName.indexOf(' · ');
  const lead = on === -1 ? orchName + ' plans' : orchName.slice(0, on) + ' plans on ' + orchName.slice(on + 3);
  const seen = new Set();
  const workers = arr(o.agents).filter((a) => a && a.role !== 'orchestrator' && a.agent !== o.orchestrator.agent && a.role !== 'excluded')
    .map((a) => harnessHalf(a.name) || str(a.harness)).filter((n) => n && !seen.has(n) && seen.add(n));
  return workers.length ? lead + ' · ' + andList(workers) + ' build.' : lead + '.';
}

/** An agent of the route's roster by its `<scope>/<machine>`. */
function agentOf(resp, id) {
  const o = resp && resp.orchestration;
  return arr(o && o.agents).find((a) => a && a.agent === id) || null;
}

/** A task's assignee monogram (from its harness when the roster names it). */
function monoOf(resp, t) {
  const a = agentOf(resp, t.byAgent);
  return monogram(a && a.harness, a ? a.name : t.by);
}

/** The line under a task's title: who · review · PR · after. */
export function taskMetaParts(t) {
  const parts = [];
  if (str(t.by)) parts.push({ text: t.by });
  if (stateOf(t.state) === 'in-review' && str(t.review)) parts.push({ text: 'review: ' + t.review });
  if (t.pr && str(t.pr.label) && stateOf(t.state) !== 'todo') parts.push({ text: t.pr.label, mono: true });
  const after = arr(t.after).length ? arr(t.after) : stateOf(t.state) === 'todo' ? arr(t.needs) : [];
  if (after.length) parts.push({ text: 'after ' + after.join(', ') });
  return parts;
}

/**
 * The needs-you items (contract §6 `needsYou`, in its order): a merge that
 * waits for YOU, a Blocked task's question. ONE fix each; the first fix is
 * the view's primary (picture 03: "Open #418").
 */
export function taskNeeds(resp, o = {}) {
  const tasks = arr(resp && resp.tasks);
  const order = arr(resp && resp.needsYou);
  const orch = resp && resp.orchestration && resp.orchestration.orchestrator ? resp.orchestration.orchestrator : null;
  const orchHarness = harnessHalf(orch && orch.name) || 'the orchestrator';
  const byId = new Map(tasks.map((t) => [t && t.id, t]));
  // The route's order first; a ◆ task the list forgot is never left out.
  const ids = order.filter((id) => byId.has(id)).concat(tasks.filter((t) => t && taskMark(t).kind === 'needs-you' && order.indexOf(t.id) === -1).map((t) => t.id));
  return ids.map((id) => {
    const t = byId.get(id);
    const s = stateOf(t.state);
    if (s === 'blocked') {
      const q = str(t.note);
      return { id: t.id, kind: 'blocked', icon: 'choice',
        reason: t.id + ' ' + str(t.title) + ' · Blocked',
        detail: (str(t.by) || 'Its agent') + (q ? ' asks: ' + q : ' is blocked and waits for your answer.'),
        fix: { label: 'Copy a reply for ' + orchHarness, act: 'task-copy-reply', copy: replyPrompt(t, { domain: o.domain, project: o.project, orchestrator: orchHarness }) } };
    }
    const pr = t.pr && str(t.pr.label) ? t.pr : null;
    const why = str(t.note) ? 'You merge this one: it ' + t.note.replace(/[.]$/, '') + '.' : 'You merge this one.';
    return { id: t.id, kind: 'merge', icon: 'merge',
      reason: t.id + ' ' + str(t.title) + (pr ? ' · pull request ' + pr.label : ''),
      detail: why + (str(t.review) ? ' ' + t.review + ' reviewed it.' : ''),
      fix: pr && /^https?:\/\//i.test(str(pr.url))
        ? { label: 'Open ' + pr.label, act: 'task-open-pr', url: pr.url, icon: 'ext' }
        : { label: 'Open ' + t.id, act: 'task-open', icon: undefined } };
  });
}

/**
 * The prompt "Copy a reply for Claude Code" puts on the clipboard: the
 * question, said as the worker said it (another agent's words, quoted), and
 * the place for the owner's answer. The orchestrator decides next.
 */
export function replyPrompt(t, o = {}) {
  const where = str(o.project) ? ' on the project "' + o.project + '"' + (str(o.domain) ? ' in the "' + o.domain + '" domain' : '') : '';
  return 'My answer for ' + str(t.id) + ' ' + str(t.title) + where + ' (it is Blocked). '
    + (str(t.by) || 'Its agent') + ' asked: “' + (str(t.note) || 'what should happen next?') + '”\n'
    + 'Load the project context from The Curator (get_project_context), update the Spec with my answer, and unblock the task.\n\nMy answer: ';
}

/**
 * THE MODEL of the tab. `resp` is the route's JSON (§6) verbatim.
 *   o = { pro, now, domain, project }
 */
export function tasksModel(resp, o = {}) {
  const r = resp && typeof resp === 'object' ? resp : {};
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  if (r.on !== true) return { on: false, eligible: r.eligible === true, agents: arr(r.agents) };
  const tasks = arr(r.tasks).filter((t) => t && str(t.id) && str(t.title));
  const spec = r.spec && typeof r.spec === 'object' ? r.spec : { present: false };
  const counts = {};
  for (const s of STATE_ORDER) counts[s] = 0;
  for (const t of tasks) counts[stateOf(t.state)]++;
  // The route's counts win when it sends them (it counted every line).
  if (r.counts && typeof r.counts === 'object') for (const s of STATE_ORDER) if (Number.isInteger(r.counts[s]) && r.counts[s] >= 0) counts[s] = r.counts[s];
  const needs = taskNeeds(r, o);
  const needIds = new Set(needs.map((n) => n.id));
  const mergeWaits = tasks.filter((t) => t.needsYou === 'merge' && stateOf(t.state) === 'in-review').length;
  // The list (Simple): what needs you is said ONCE, above; the list holds the
  // rest of the open tasks, newest work first: In progress, In review, To do.
  const rank = { 'in-progress': 0, 'blocked': 1, 'in-review': 2, 'todo': 3 };
  const open = tasks.filter((t) => !needIds.has(t.id) && ['merged', 'canceled'].indexOf(stateOf(t.state)) === -1)
    .sort((a, b) => (rank[stateOf(a.state)] - rank[stateOf(b.state)]) || String(a.id).localeCompare(String(b.id)));
  const merged = tasks.filter((t) => stateOf(t.state) === 'merged').sort((a, b) => String(b.id).localeCompare(String(a.id)));
  const canceled = tasks.filter((t) => stateOf(t.state) === 'canceled');
  const route = spec.route && typeof spec.route === 'object' ? routeOf(null, spec.route, { now }) : null;
  const live = (t) => { const a = agentOf(r, t.byAgent); return !!(a && a.presence === 'in-use-now' && stateOf(t.state) === 'in-progress'); };
  const view = (t) => ({ ...t, state: stateOf(t.state), mark: taskMark(t), mono: monoOf(r, t), live: live(t),
    meta: taskMetaParts(t), age: str(t.since) ? fmtAgeSkew(t.since, now) : '' });
  const orch = r.orchestration && r.orchestration.orchestrator ? r.orchestration.orchestrator : null;
  return {
    on: true,
    sentence: tasksSentence(r),
    orchestrator: orch ? { agent: orch.agent, name: str(orch.name), harness: harnessHalf(orch.name), here: orch.here === true } : null,
    spec: { present: spec.present === true, version: Number.isInteger(spec.version) ? spec.version : null, by: str(spec.by), saved: str(spec.saved) },
    goal: str(spec.goal),
    warnings: arr(spec.warnings).filter((w) => w && (str(w.text) || Number.isInteger(w.line))),
    disagreement: str(r.orchestration && r.orchestration.disagreement) || '',
    route,
    counts,
    total: tasks.length,
    mergeWaits,
    needs,
    open: open.map(view),
    merged: merged.map(view),
    canceled: canceled.map(view),
    all: tasks.map(view),
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// THE MARKUP
// ═══════════════════════════════════════════════════════════════════════════

/** The legend under the bar: one shape and one number per state, said once. */
export function legendHtml(m) {
  const c = m.counts;
  const parts = [];
  const item = (k, n, w) => '<span class="prj-tasks-key" data-k="' + k + '">' + markerShape(k, 12) + esc(fmtCount(n) + ' ' + w) + '</span>';
  if (c.merged) parts.push(item('ready', c.merged, 'merged'));
  if (c['in-review']) parts.push(item('waiting', c['in-review'], 'in review'));
  if (c['in-progress']) parts.push(item('working', c['in-progress'], 'in progress'));
  if (c.blocked) parts.push(item('needs-you', c.blocked, 'blocked'));
  if (c.todo) parts.push(item('off', c.todo, 'to do'));
  if (c.canceled) parts.push('<span class="prj-tasks-key" data-k="none">' + esc(fmtCount(c.canceled) + ' canceled') + '</span>');
  return '<p class="prj-tasks-legend">' + parts.join('') + '</p>';
}

/** The state bar: stackBar with STATUS tones only (BAR_TONES); To do is the track. */
export function stateBarHtml(m) {
  const c = m.counts;
  const total = c.merged + c['in-review'] + c['in-progress'] + c.blocked + c.todo;
  if (!total) return '';
  const parts = [
    { label: 'Merged', value: c.merged, tone: BAR_TONES.merged },
    { label: 'In review', value: c['in-review'], tone: BAR_TONES['in-review'] },
    { label: 'In progress', value: c['in-progress'], tone: BAR_TONES['in-progress'] },
    { label: 'Blocked', value: c.blocked, tone: BAR_TONES.needs },
  ];
  return '<div class="prj-tasks-bar">' + stackBar({ label: TASKS, parts, total, width: 560, height: 8, fluid: true }) + '</div>';
}

/** Goal · the bar · its legend · where the Spec came from (Pro: `SPEC.md · version N`). */
export function goalHtml(m, pro) {
  const goal = '<p class="prj-tasks-goal"><span>Goal</span>' + esc(m.goal || 'Not written yet.') + '</p>';
  const route = m.route ? routeMarkHtml(m.route, { pro: !!pro }) : '';
  const spec = pro && m.spec.present && m.spec.version !== null
    ? '<span class="prj-tasks-spec"><code>SPEC.md</code> · version ' + esc(String(m.spec.version)) + (m.spec.by ? ' · ' + esc(m.spec.by) : '') + '</span>' : '';
  const meta = route || spec ? '<p class="prj-tasks-meta">' + route + spec + '</p>' : '';
  return '<div class="prj-tasks-head">' + goal + (m.total ? stateBarHtml(m) + legendHtml(m) : '') + meta + '</div>';
}

/** The warnings the Spec carries: said verbatim, in BOTH layouts (rule 4). */
export function warningsHtml(m) {
  const out = [];
  if (m.disagreement) out.push(notice({ tone: 'attention', title: 'Two computers name a different orchestrator.', line: m.disagreement }));
  if (m.warnings.length) {
    out.push(notice({ tone: 'attention', title: m.warnings.length === 1 ? 'One line of the Spec could not be read.' : fmtCount(m.warnings.length) + ' lines of the Spec could not be read.',
      line: m.warnings.slice(0, 5).map((w) => (Number.isInteger(w.line) ? 'Line ' + w.line + ': ' : '') + str(w.text)).join(' · ')
        + (m.warnings.length > 5 ? ' · and ' + fmtCount(m.warnings.length - 5) + ' more' : '') }));
  }
  return out.join('');
}

/** The fix button of one need (`primary` for the view's first). */
export function needFixHtml(n, primary) {
  const attrs = { 'data-prj-act': n.fix.act, 'data-task': n.id };
  if (n.fix.url) attrs['data-href'] = n.fix.url;
  const copy = n.fix.act === 'task-copy-reply';
  return button({ kind: primary ? 'primary' : 'secondary', size: 'sm', label: n.fix.label, attrs, id: 'prj-task-fix-' + idOf(n.id), icon: copy ? 'copy' : n.fix.icon });
}

/**
 * Needs you (picture 03): the tasks' needs first, then the project's own
 * (never hidden while orchestration is on). `extra` = page.js needs specs
 * ({key, reason, detail, icon, fix (HTML), opens}). The first fix is the
 * view's ONE primary.
 */
export function tasksNeedsHtml(m, extra, o = {}) {
  // The › opens the task's drawer — only where the task is not drawn again
  // below (Pro's Board shows every task: its card is then the one door, G1).
  const own = m.needs.map((n, i) => ({ key: 'task:' + n.id, reason: n.reason, detail: n.detail, icon: n.icon, fix: needFixHtml(n, i === 0),
    opens: o.opens === false ? undefined : { id: 'task:' + n.id, label: 'Open ' + n.id, elId: 'prj-task-need-' + idOf(n.id) } }));
  const items = own.concat(arr(extra));
  if (!items.length) return '';
  return needsHome({ label: 'Needs you', items });
}

/** The line under a task's title (kit row's trusted meta: the monogram + plain words). */
function metaHtml(t) {
  return '<span class="prj-task-mono" aria-hidden="true">' + esc(t.mono) + '</span>'
    + t.meta.map((p, i) => (i ? '<span aria-hidden="true">·</span>' : '') + '<span' + (p.mono ? ' class="prj-task-pr"' : '') + '>' + esc(p.text) + '</span>').join('');
}

/** One task in the list (Simple): its id · the kit row (title, who, marker, ›). */
export function taskRowHtml(t) {
  const status = '<span class="prj-task-marks">' + (t.live ? inUseNowMark() : '') + marker(t.mark.kind, { word: t.mark.word }) + '</span>';
  return '<div class="prj-task" data-task="' + esc(t.id) + '" data-task-state="' + esc(t.state) + '">'
    + '<span class="prj-task-id">' + esc(t.id) + '</span>'
    + row({ id: 'task:' + t.id, title: t.title, metaHtml: metaHtml(t), status, opens: true, targetId: 'prj-task-' + idOf(t.id) })
    + '</div>';
}

/** Merged and canceled, folded (cur-fold): "4 merged · 1 canceled". */
export function doneFoldHtml(m, open) {
  const n = m.merged.length;
  const k = m.canceled.length;
  if (!n && !k) return '';
  const label = [n ? fmtCount(n) + ' merged' : '', k ? fmtCount(k) + ' canceled' : ''].filter(Boolean).join(' · ');
  const meta = [m.merged.map((t) => t.id).join(', '), m.canceled.map((t) => t.id + ' ' + t.title).join(', ')].filter(Boolean).join(' · ');
  return renderFoldRows(renderFoldRow({ key: 'prj-tasks-done', label, meta, open: !!open,
    bodyHtml: '<div class="prj-tasklist">' + m.merged.concat(m.canceled).map(taskRowHtml).join('') + '</div>' }));
}

/** Simple's ONE list. */
export function taskListHtml(m, o = {}) {
  const rows = m.open.map(taskRowHtml).join('');
  return '<section class="prj-tasks-sec" aria-label="' + esc(TASKS) + '"><h2 class="prj-eyebrow">' + esc(TASKS) + '</h2>'
    + (rows ? '<div class="prj-card"><div class="prj-tasklist">' + rows + '</div></div>' : '')
    + doneFoldHtml(m, o.doneOpen) + '</section>';
}

/** One card on the Board (Pro). Its title is the kit row's open target. */
export function boardCardHtml(t, col) {
  const need = t.mark.kind === 'needs-you';
  const meta = [];
  if (t.pr && str(t.pr.label) && t.state !== 'todo') meta.push('<span class="prj-task-pr">' + esc(t.pr.label) + '</span>');
  if (t.age && t.state !== 'merged') meta.push('<span>' + esc(t.age) + '</span>');
  if (t.state === 'in-review' && str(t.review)) meta.push('<span>' + esc('review: ' + harnessHalf(t.review)) + '</span>');
  if (t.needsYou === 'merge') meta.push('<span>you merge</span>');
  const after = arr(t.after).length ? arr(t.after) : t.state === 'todo' ? arr(t.needs) : [];
  if (after.length) meta.push('<span>' + esc('after ' + after.join(', ')) + '</span>');
  return '<div class="prj-tcard' + (need ? ' is-need' : '') + (t.state === 'merged' ? ' is-merged' : '') + '" data-task="' + esc(t.id) + '" data-col="' + esc(col) + '">'
    + '<p class="prj-tcard-top"><span class="prj-task-id">' + esc(t.id) + '</span>' + (t.live ? inUseNowMark() : '') + marker(t.mark.kind, { word: t.mark.word }) + '</p>'
    + row({ id: 'task:' + t.id, title: t.title, metaHtml: '<span class="prj-task-mono" aria-hidden="true">' + esc(t.mono) + '</span><span>' + esc(t.by || '—') + '</span>', opens: true, targetId: 'prj-tcard-' + idOf(t.id) })
    + (meta.length ? '<p class="prj-tcard-meta">' + meta.join('') + '</p>' : '')
    + '</div>';
}

/** Pro: the Board — four lanes, a head with a rule, then the cards. */
export function boardHtml(m) {
  const cols = BOARD_COLUMNS.map((c) => {
    const list = m.all.filter((t) => c.states.indexOf(t.state) !== -1)
      .sort((a, b) => (c.id === 'merged' ? String(b.id).localeCompare(String(a.id)) : String(a.id).localeCompare(String(b.id))));
    const more = c.id === 'merged' && m.canceled.length
      ? '<p class="prj-board-more">' + esc(fmtCount(m.canceled.length) + ' canceled · ' + m.canceled.map((t) => t.id + ' ' + t.title).join(', ')) + '</p>' : '';
    return '<section class="prj-board-col" data-col="' + c.id + '" aria-label="' + esc(c.label) + '">'
      + '<h3 class="prj-board-h"><span>' + esc(c.label) + '</span><span>' + esc(fmtCount(list.length)) + '</span></h3>'
      + list.map((t) => boardCardHtml(t, c.id)).join('') + more + '</section>';
  }).join('');
  return '<div class="prj-board" data-prj-board aria-label="' + esc(BOARD) + '">' + cols + '</div>';
}

/** Before the orchestrator's first Spec (picture 02d): the Goal and one calm row. */
export function noTasksHtml(m) {
  const orch = m.orchestrator;
  const who = orch ? orch.harness + (orch.here ? ' writes them on this computer' : ' writes them on ' + (orch.name.split(' · ')[1] || 'its computer')) : 'The orchestrator writes them';
  return '<div class="prj-card">' + row({ id: 'tasks:none', title: 'No tasks yet', meta: who + ' the next time you say “continue” in it.', status: marker('off', { word: 'Not yet' }) }) + '</div>';
}

/**
 * The tab's panel while orchestration is on.
 *   o = { pro, doneOpen, extraNeeds (page.js specs), handoffsHtml, error, loading }
 */
export function tasksPanel(m, o = {}) {
  const pro = !!o.pro;
  const out = [];
  if (o.error) out.push(notice({ tone: 'error', title: 'Could not read this project’s Tasks.', line: o.error }));
  out.push(goalHtml(m, pro));
  out.push(warningsHtml(m));
  out.push(tasksNeedsHtml(m, o.extraNeeds, { opens: !(pro && m.total) }));
  if (!m.total) out.push(noTasksHtml(m));
  else if (pro) out.push('<section class="prj-tasks-sec" aria-label="' + esc(BOARD) + '"><h2 class="prj-eyebrow">' + esc(BOARD) + infoTip({ id: 'prj-tasks-info', key: 'projects.tasks' }) + '</h2>' + boardHtml(m) + '</section>');
  else out.push(taskListHtml(m, o));
  if (o.handoffsHtml) out.push('<section class="prj-tasks-sec" aria-label="Handoffs"><h2 class="prj-eyebrow">Handoffs</h2>' + o.handoffsHtml + '</section>');
  return '<div class="prj-stack prj-tasks" data-prj-section="now" data-prj-tasks="' + (pro ? 'board' : 'list') + '">' + out.join('') + '</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// THE TASK DRAWER (picture 03b)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * One task's drawer parts (drawerContent's input). `handoff` = the latest
 * handoff tagged with this task: { textHtml?, headline, who, when, route }.
 *   → { title, marker, line, body, footer }
 */
export function taskDrawerParts(m, id, o = {}) {
  const t = (m && m.all ? m.all : []).find((x) => x.id === id);
  if (!t) return null;
  const pro = !!o.pro;
  const orchName = m.orchestrator ? m.orchestrator.name : '';
  let line = '';
  if (t.state === 'in-review') line = (str(t.review) ? t.review + ' reviews ' : 'Waiting for a review of ') + (t.pr && str(t.pr.label) ? 'pull request ' + t.pr.label : 'the work') + '.';
  else if (t.state === 'blocked') line = (str(t.by) || 'Its agent') + (str(t.note) ? ' asks: ' + t.note : ' is blocked.');
  else if (t.state === 'in-progress') line = (str(t.by) || 'An agent') + ' is on it.';
  else if (t.state === 'todo') line = arr(t.after).length || arr(t.needs).length ? 'Starts after ' + (arr(t.after).length ? t.after : t.needs).join(', ') + '.' : 'Not started yet.';
  else if (t.state === 'merged') line = 'Done.';
  else line = 'Stopped on purpose.';
  if (t.needsYou === 'merge') line = 'You merge this one' + (str(t.note) ? ': it ' + t.note.replace(/[.]$/, '') : '') + '.';
  const facts = [];
  const reported = t.source === 'report' && t.age ? 'reported ' + TASK_STATES[t.state].word + ' ' + t.age : t.age ? 'since ' + t.age : '';
  const a = agentOf(o.resp, t.byAgent);
  facts.push({ icon: 'harness', title: (t.state === 'todo' ? 'Assigned to ' : 'Built by ') + (str(t.by) || '—'), sub: [a && a.lab ? a.lab : '', reported].filter(Boolean).join(' · ') });
  if (t.pr && str(t.pr.label)) facts.push({ icon: 'git', title: 'Pull request ' + t.pr.label, sub: str(t.review) ? 'review by ' + t.review : t.needsYou === 'merge' ? 'you merge it' : '' });
  if (arr(t.needs).length) facts.push({ icon: 'clock', title: 'After ' + t.needs.join(', '), sub: 'It starts when those are merged' });
  const h = o.handoff || (t.handoff ? { headline: t.handoff.headline, when: t.handoff.saved } : null);
  if (h && h.route) facts.push({ icon: 'curator', title: 'Its handoff', sub: h.route.words ? (pro ? h.route.words.pro : h.route.words.simple) : '' });
  const body = [drawerGroup({ label: 'This task', rows: facts.map((f) => ({ icon: f.icon, title: f.title, sub: f.sub })) })];
  if (pro && t.source) body.push(drawerNote('Its state comes from ' + (t.source === 'report' ? 'the assignee’s own report' : 'the Spec') + (m.spec.version !== null ? ' (SPEC.md · version ' + m.spec.version + ')' : '') + '.'));
  if (h && (str(h.headline) || h.textHtml)) {
    body.push(drawerSection({ label: 'Latest handoff', body: '<div class="prj-card prj-task-handoff">'
      + (str(h.headline) ? '<p class="prj-h">' + esc(h.headline) + '</p>' : '')
      + (h.textHtml ? '<div class="prj-save-text">' + h.textHtml + '</div>' : h.waiting ? '<p class="prj-wait" aria-busy="true">Reading the handoff…</p>' : '')
      + '<p class="prj-sub">' + esc([h.who, h.when ? fmtAgeSkew(h.when, Number.isFinite(o.now) ? o.now : Date.now()) : ''].filter(Boolean).join(' · ')) + '</p></div>' }));
    body.push(drawerNote('If the orchestrator gives ' + t.id + ' to another agent, that agent starts from this handoff.'));
  } else {
    body.push(drawerNote('No handoff names ' + t.id + ' yet. The first save that reports it starts its handoff.'));
  }
  const end = [];
  const need = m.needs.find((n) => n.id === t.id);
  if (need) end.push({ kind: 'primary', label: need.fix.label, attrs: Object.assign({ 'data-prj-act': need.fix.act, 'data-task': t.id }, need.fix.url ? { 'data-href': need.fix.url } : {}) });
  else if (t.pr && /^https?:\/\//i.test(str(t.pr.url))) end.push({ kind: 'secondary', label: 'Open ' + t.pr.label, attrs: { 'data-prj-act': 'task-open-pr', 'data-task': t.id, 'data-href': t.pr.url } });
  return {
    kicker: 'task', title: t.id + ' ' + t.title,
    marker: { kind: t.mark.kind, word: t.mark.word }, line,
    body: body.join(''),
    footer: { end },
    orchestrator: orchName,
  };
}

/** The Orchestrator tag (one neutral tag, only where agents are drawn). */
export function orchestratorTag() { return tag({ label: ORCHESTRATOR }); }
