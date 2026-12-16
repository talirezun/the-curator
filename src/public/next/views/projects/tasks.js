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
import { handoffBody } from './handoff-view.js';
import { routeOf } from '../../shared/route.js';
import { routeMarkHtml } from '../../shared/route-mark.js';
import { fmtAgeSkew, fmtCount } from '../../shared/format.js';
import { TASKS, BOARD, ORCHESTRATOR, WAITS_FOR } from '../../shared/words.js';
import { tag } from '../../shared/labels.js';
import { monogram } from './model.js';
import { teamModel, whoLine, reviewLine, teamExtras, teamLineHtml, teamNoticesHtml, teamTaskExtras } from './team.js';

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
  // v4.19.0: somebody asks THIS person to take it, or to review it.
  if (t && t.needsYou === 'accept') return { kind: 'needs-you', word: 'Needs you' };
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
  // v4.19.0: several people → who plans and who works with whom (picture 05).
  const tm = teamModel(resp);
  if (tm) return tm.sentence;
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

/**
 * v4.20.0 (F58): WHAT GITHUB SAID about a task's pull request, in words, or ''.
 * Merged is the code being in, and nothing more is claimed.
 */
export function pullWords(t, now = Date.now()) {
  const g = (t && t.github) || {};
  if (g.state === 'merged') return 'Merged on GitHub' + (str(g.mergedAt) ? ' ' + fmtAgeSkew(g.mergedAt, now) : '');
  if (stateOf(t && t.state) !== 'in-review') return '';
  if (g.state === 'closed') return 'closed on GitHub without a merge';
  return '';
}
/** The answers that say nothing about the pull request: the app could not see it, or could not ask. */
const PULL_UNSEEN = Object.freeze({
  'no-token': { line: 'It has no GitHub token for this project’s repository.', fix: 'Add it in Setup' },
  'no-access': { line: 'GitHub does not show this repository to the saved GitHub token.', fix: 'Fix in Setup' },
  'no-repo': { line: 'It does not know this project’s GitHub repository: the project’s folder is not set on this computer.' },
  unreachable: { line: 'GitHub did not answer just now. The Curator asks again when you come back to this window.' },
});
/** Setup › GitHub access at the row of the repository's owner (known from a pull request's own address), else the page. Pure. */
function codeDoor(tasks) {
  const m = tasks.map((t) => /^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/[^/]+\/pull\//.exec(str(t.pr && t.pr.url))).find(Boolean);
  return { section: 'github', ...(m ? { flow: 'github-token', args: { row: 'code:' + m[1].toLowerCase() } } : {}) };
}
/**
 * The calm lines about GitHub (tasksModel `github`): what is merged and waits
 * only for the plan, and, for a merge that waits for YOU, that the app cannot
 * see it. Never a guess in either direction. Pure.
 *   → [{ key, title, line, actions }] for shared/notice.js
 */
export function pullNotices(tasks, planner) {
  const list = arr(tasks);
  const out = [];
  const merged = list.filter((t) => t.source === 'github').map((t) => t.id);
  const name = (ids) => (ids.length > 3 ? fmtCount(ids.length) + ' tasks' : andList(ids));
  if (merged.length) out.push({ key: 'merged', title: name(merged) + (merged.length === 1 ? ' is' : ' are') + ' merged on GitHub.',
    line: (planner || 'The agent that plans') + ' updates the plan at its next check-in.', actions: [{ label: 'Copy “continue” prompt', attrs: { 'data-prj-act': 'copy-continue' } }] });
  for (const [state, w] of Object.entries(PULL_UNSEEN)) {
    const ids = list.filter((t) => t.needsYou === 'merge' && t.github && t.github.state === state).map((t) => t.id);
    if (ids.length) out.push({ key: state, title: 'The Curator cannot see whether ' + name(ids) + (ids.length === 1 ? ' is' : ' are') + ' merged.', line: w.line,
      actions: w.fix ? [{ label: w.fix, attrs: { 'data-setup-door': JSON.stringify(codeDoor(list)) } }] : [] });
  }
  return out;
}

/** The line under a task's title: who · review · PR · after. `tm` = the team (team.js), or null. */
export function taskMetaParts(t, tm = null, now = Date.now()) {
  const parts = [];
  const who = tm ? whoLine(tm, t).who : str(t.by);
  if (who) parts.push({ text: who });
  if (stateOf(t.state) === 'in-review' && str(t.review)) parts.push({ text: tm ? reviewLine(t) : 'review: ' + t.review });
  if (t.pr && str(t.pr.label) && stateOf(t.state) !== 'todo') parts.push({ text: t.pr.label, mono: true });
  const after = arr(t.after).length ? arr(t.after) : stateOf(t.state) === 'todo' ? arr(t.needs) : [];
  if (after.length) parts.push({ text: 'after ' + after.join(', ') });
  if (tm) for (const x of teamExtras(tm, t)) parts.push({ text: x });
  const gh = pullWords(t, now);
  if (gh) parts.push({ text: gh });
  return parts;
}

/**
 * WHAT A BLOCKED TASK ASKS (v4.19.1, F54), and who asks it. An agent that gets
 * stuck writes its question into its own report (`reportNote`); the planner's
 * `note` on the same task is something else and never stands in for it. Only a
 * task the planner itself set to Blocked asks with the planner's note.
 *   → { text, by: 'agent' | 'planner' }
 */
export function questionOf(t) {
  const x = t || {};
  return x.source === 'report' ? { text: str(x.reportNote), by: 'agent' } : { text: str(x.note), by: 'planner' };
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
  const tm = o.team || null;
  // The route's order first; a ◆ task the list forgot is never left out. A task
  // somebody asks this person to take is the team's need (team.js), not one of these.
  const ids = order.filter((id) => byId.has(id)).concat(tasks.filter((t) => t && taskMark(t).kind === 'needs-you' && order.indexOf(t.id) === -1).map((t) => t.id))
    .filter((id) => byId.get(id).needsYou !== 'accept');
  // In a Team project a note may be another person's words: they stand in quotation marks.
  const said = (t, text) => (tm && ((t.person && !t.person.here) || tm.planner === null || !tm.planner.here) ? '“' + text + '”' : text);
  return ids.map((id) => {
    const t = byId.get(id);
    const s = stateOf(t.state);
    if (s === 'blocked') {
      const q = questionOf(t);
      const who = q.by === 'planner' && q.text ? orchHarness : (tm ? whoLine(tm, t).who : str(t.by)) || 'Its agent';
      return { id: t.id, kind: 'blocked', icon: 'choice',
        say: q.text ? said(t, q.text) : 'It is blocked and waits for your answer.', sub: 'Copy the reply, add your answer and paste it into ' + orchHarness + '. It puts the answer in the plan.',
        reason: t.id + ' ' + str(t.title) + ' · Blocked',
        detail: who + (q.text ? ' asks: ' + said(t, q.text) : ' is blocked and waits for your answer.'),
        fix: { label: 'Copy a reply for ' + orchHarness, act: 'task-copy-reply', copy: replyPrompt(t, { domain: o.domain, project: o.project, orchestrator: orchHarness }) } };
    }
    const pr = t.pr && str(t.pr.label) ? t.pr : null;
    const why = !str(t.note) ? 'You merge this one.' : tm && !(tm.planner && tm.planner.here) ? 'You merge this one: “' + t.note + '”.' : 'You merge this one: it ' + t.note.replace(/[.]$/, '') + '.';
    // F57: the app knows who was ASKED to review, never that a review was done (a review is not reported anywhere).
    const reviewed = str(t.review) && !(tm && t.reviewAnswer && t.reviewAnswer !== 'accepted') ? ' ' + (tm && t.reviewPerson && !t.reviewPerson.here ? t.reviewPerson.name : t.review) + ' is asked to review it: look there first.' : '';
    const own = !tm || (tm.planner && tm.planner.here);
    // F58: GitHub says it was closed, not merged: there is nothing to merge any more.
    if (pullWords(t) && t.github.state === 'closed') {
      const say = 'It was closed on GitHub without a merge.';
      const sub = 'Tell ' + orchHarness + ' what should happen next.';
      return { id: t.id, kind: 'merge', icon: 'merge', closed: true, say, sub, reason: t.id + ' ' + str(t.title) + (pr ? ' · pull request ' + pr.label : ''), detail: say + ' ' + sub,
        fix: pr && /^https?:\/\//i.test(str(pr.url)) ? { label: 'Open ' + pr.label, act: 'task-open-pr', url: pr.url, icon: 'ext' } : { label: 'Open ' + t.id, act: 'task-open', icon: undefined } };
    }
    const n0 = str(t.note).replace(/[.]$/, '');
    return { id: t.id, kind: 'merge', icon: 'merge',
      say: !n0 ? 'Look at the pull request, then merge it on GitHub.' : own ? 'It ' + n0 + '.' : '“' + t.note + '”', sub: reviewed.trim(),
      reason: t.id + ' ' + str(t.title) + (pr ? ' · pull request ' + pr.label : ''),
      detail: why + reviewed,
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
    + ((questionOf(t).by === 'planner' && str(o.orchestrator)) || str(t.by) || 'Its agent') + ' asked: “' + (questionOf(t).text || 'what should happen next?') + '”\n'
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
  const tm = teamModel(r, { ...o, now });
  const needs = taskNeeds(r, { ...o, team: tm }).concat(tm ? tm.needs : []);
  // What somebody asks of this person is said once, above (07a): its row leaves the list.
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
  const initials = (t) => {
    if (!tm) return monoOf(r, t);
    const w = whoLine(tm, t);
    return w.agentId ? monogram(w.agentId, w.initials) : w.initials ? monogram(null, w.initials) : monoOf(r, t);
  };
  const live = (t) => { const a = agentOf(r, t.byAgent); return !!(a && a.presence === 'in-use-now' && stateOf(t.state) === 'in-progress'); };
  const view = (t) => ({ ...t, state: stateOf(t.state), mark: taskMark(t), mono: initials(t), live: live(t),
    ...(tm ? { who: whoLine(tm, t).who, reviewWords: reviewLine(t), extras: teamExtras(tm, t) } : {}),
    meta: taskMetaParts(t, tm, now), pullWords: pullWords(t, now), age: str(t.since) ? fmtAgeSkew(t.since, now) : '' });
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
    github: pullNotices(tasks, harnessHalf(orch && orch.name)),
    needs,
    open: open.map(view),
    merged: merged.map(view),
    canceled: canceled.map(view),
    all: tasks.map(view),
    ...(tm ? { team: tm } : {}),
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
  // v4.19.0: in a Team project the line of people's times below says when the Tasks came.
  const route = m.route && !m.team ? routeMarkHtml(m.route, { pro: !!pro }) : '';
  const spec = pro && m.spec.present && m.spec.version !== null
    ? '<span class="prj-tasks-spec"><code>SPEC.md</code> · version ' + esc(String(m.spec.version)) + (m.spec.by ? ' · ' + esc(m.spec.by) : '') + '</span>' : '';
  const meta = route || spec ? '<p class="prj-tasks-meta">' + route + spec + '</p>' : '';
  return '<div class="prj-tasks-head">' + goal + (m.total ? stateBarHtml(m) + legendHtml(m) : '') + meta + (m.team ? teamLineHtml(m.team) : '') + '</div>';
}

/** One warning in words: the line number, the task if it names one, the reason, who can correct it; never the raw line (second review 3). */
export function warningWords(w) {
  const x = w && typeof w === 'object' ? w : {};
  const raw = str(x.text);
  const task = /\bT-\d{3,9}\b/.exec(raw);
  const where = (Number.isInteger(x.line) ? 'Line ' + x.line : 'A line') + (task ? ', ' + task[0] : '');
  const why = str(x.reason) || 'it could not be read';
  const base = where + ': ' + why.replace(/[.]?$/, '') + '. The agent that plans the tasks can correct it.';
  return base;
}
/** Pro's own detail of one warning: the line itself, with "…" where src/brain/spec.js cut it at 300 characters. */
export function warningLine(w) {
  const raw = str(w && w.text);
  return raw ? raw + (raw.length >= 300 ? '…' : '') : '';
}

/** The warnings the Spec carries, in words, in BOTH layouts (rule 4); Pro adds the lines. */
export function warningsHtml(m, pro) {
  const out = [];
  if (m.disagreement) out.push(notice({ tone: 'attention', title: 'Two computers name a different orchestrator.', line: m.disagreement }));
  if (m.warnings.length) {
    out.push(notice({ tone: 'attention', title: m.warnings.length === 1 ? 'One line of the Spec could not be read.' : fmtCount(m.warnings.length) + ' lines of the Spec could not be read.',
      line: m.warnings.slice(0, 5).map((w) => warningWords(w)).join(' · ')
        + (m.warnings.length > 5 ? ' · and ' + fmtCount(m.warnings.length - 5) + ' more' : '') }));
    // Pro only: the lines themselves (never in the notice, so Simple loses no word of it).
    if (pro) out.push('<div class="prj-sub" data-detail="pro">' + m.warnings.slice(0, 5).map((w) => warningLine(w)).filter(Boolean).map((l) => '<p><code>' + esc(l) + '</code></p>').join('') + '</div>');
  }
  if (m.team) out.push(teamNoticesHtml(m.team));
  return out.join('');
}

/** The fix button of one need (`primary` for the view's first). */
export function needFixHtml(n, primary) {
  const attrs = { ...(n.fix.act ? { 'data-prj-act': n.fix.act } : {}), 'data-task': n.id, ...(n.fix.attrs || {}) };
  if (n.fix.url) attrs['data-href'] = n.fix.url;
  const copy = n.fix.act === 'task-copy-reply';
  return button({ kind: primary ? 'primary' : 'secondary', size: 'sm', label: n.fix.label, attrs, id: 'prj-task-fix-' + idOf(n.dom || n.id), icon: copy ? 'copy' : n.fix.icon });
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
  // A team need's one press IS its drawer, so it has no ›; a change by the wrong
  // person or a stopped exchange is never the view's one violet next thing.
  const team = new Set(m.team ? m.team.needs : []);
  const own = m.needs.map((n, i) => ({ key: (team.has(n) ? 'team:' : 'task:') + (n.dom || n.id), reason: n.reason, detail: n.detail, icon: n.icon, fix: needFixHtml(n, i === 0 && (!team.has(n) || n.lead === true)),
    opens: o.opens === false || team.has(n) ? undefined : { id: 'task:' + n.id, label: 'Open ' + n.id, elId: 'prj-task-need-' + idOf(n.id) } }));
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
  return '<section class="prj-tasks-sec" aria-label="' + esc(TASKS) + '"><h2 class="prj-eyebrow">' + esc(TASKS) + infoTip({ id: 'prj-tasks-info', key: 'projects.task-list' }) + '</h2>'
    + (rows ? '<div class="prj-card"><div class="prj-tasklist">' + rows + '</div></div>' : '')
    + doneFoldHtml(m, o.doneOpen) + '</section>';
}

/** One card on the Board (Pro). Its title is the kit row's open target. */
export function boardCardHtml(t, col) {
  const need = t.mark.kind === 'needs-you';
  const meta = [];
  if (t.pr && str(t.pr.label) && t.state !== 'todo') meta.push('<span class="prj-task-pr">' + esc(t.pr.label) + '</span>');
  if (t.age && t.state !== 'merged') meta.push('<span>' + esc(t.age) + '</span>');
  if (t.state === 'in-review' && str(t.review)) meta.push('<span>' + esc(t.reviewWords || 'review: ' + harnessHalf(t.review)) + '</span>');
  if (t.pullWords) meta.push('<span>' + esc(t.pullWords) + '</span>');
  if (t.needsYou === 'merge' && !t.pullWords) meta.push('<span>you merge</span>');
  const after = arr(t.after).length ? arr(t.after) : t.state === 'todo' ? arr(t.needs) : [];
  if (after.length) meta.push('<span>' + esc('after ' + after.join(', ')) + '</span>');
  for (const x of t.extras || []) meta.push('<span>' + esc(x) + '</span>');
  // Its one door is "Read the task…" in Needs you, so the card opens nothing (G1).
  const asked = t.needsYou === 'accept';
  return '<div class="prj-tcard' + (need ? ' is-need' : '') + (t.state === 'merged' ? ' is-merged' : '') + '" data-task="' + esc(t.id) + '" data-col="' + esc(col) + '">'
    + '<p class="prj-tcard-top"><span class="prj-task-id">' + esc(t.id) + '</span>' + (t.live ? inUseNowMark() : '') + marker(t.mark.kind, { word: t.mark.word }) + '</p>'
    + row({ id: 'task:' + t.id, wrapMeta: true, title: t.title, metaHtml: '<span class="prj-task-mono" aria-hidden="true">' + esc(t.mono) + '</span><span>' + esc(t.who || t.by || '—') + '</span>', opens: !asked, targetId: 'prj-tcard-' + idOf(t.id) })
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
  out.push(warningsHtml(m, pro));
  out.push(tasksNeedsHtml(m, o.extraNeeds, { opens: !(pro && m.total) }));
  out.push(m.github.map((n) => notice({ tone: 'info', ...n })).join(''));
  if (!m.total) out.push(noTasksHtml(m));
  else if (pro) out.push('<section class="prj-tasks-sec" aria-label="' + esc(BOARD) + '"><h2 class="prj-eyebrow">' + esc(BOARD) + infoTip({ id: 'prj-tasks-info', key: 'projects.tasks' }) + '</h2>' + boardHtml(m) + '</section>');
  else out.push(taskListHtml(m, o));
  if (o.handoffsHtml) out.push('<section class="prj-tasks-sec" aria-label="Handoffs"><h2 class="prj-eyebrow">Handoffs</h2>' + o.handoffsHtml + '</section>');
  return '<div class="prj-stack prj-tasks" data-prj-section="now" data-prj-tasks="' + (pro ? 'board' : 'list') + '">' + out.join('') + '</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// THE TASK DRAWER (picture 03b)
// ═══════════════════════════════════════════════════════════════════════════

/** "Antigravity · Mac mini" → ["Antigravity", "Mac mini"]. */
function twoHalves(name) {
  const s = str(name); const i = s.indexOf(' · ');
  return i === -1 ? [s, ''] : [s.slice(0, i), s.slice(i + 3)];
}

/**
 * ONE TASK'S DRAWER (F52), in the order a person asks: what it is and its state
 * (the head) · what YOU must do · who builds it, where, since when, its pull request
 * · the latest report · the parts of its latest handoff · its way so far. Agent,
 * computer and time are said once, in the agent's card (handoff-view.js).
 *   o = { pro, resp, now, md, whole,
 *         handoff: { headline, when, who, agent, text?, waiting?, error? },
 *         trail: [{key, mono, title, when}], startedAt }
 *   → drawerContent's input (+ orchestrator), or null when the task is gone
 */
export function taskDrawerParts(m, id, o = {}) {
  const t = (m && m.all ? m.all : []).find((x) => x.id === id);
  if (!t) return null;
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const tm = m.team || null;
  const by = tm ? t.who : str(t.by);
  const reviewer = tm && t.reviewPerson && !t.reviewPerson.here ? t.reviewPerson.name : str(t.review);
  const notTaken = !!(tm && (t.offeredTo || t.declinedBy || str(t.givenBackBy)));
  const need = m.needs.find((n) => n.id === t.id && (n.kind === 'merge' || n.kind === 'blocked'));
  const after = arr(t.after).length ? arr(t.after) : arr(t.needs);
  // Beside the state, only what nothing below says.
  let line = '';
  if (notTaken && t.state === 'todo') line = by.charAt(0).toUpperCase() + by.slice(1) + '.';
  else if (!need && tm && str(t.waitsFor)) line = 'It ' + WAITS_FOR(t.waitsFor) + '.';
  else if (t.state === 'todo') line = after.length ? 'Starts after ' + after.join(', ') + '.' : 'Not started yet.';
  else if (t.state === 'canceled') line = 'Stopped on purpose.';
  else if (t.source === 'github') line = (m.orchestrator ? m.orchestrator.harness : 'The agent that plans') + ' updates the plan at its next check-in.';

  // The agent's card: who wrote the latest handoff; without one, who has the task.
  const h = o.handoff || (t.handoff ? { headline: t.handoff.headline, when: t.handoff.saved, who: t.handoff.name, agent: t.handoff.agent } : null);
  const writer = h && str(h.who) ? h.who : by;
  const other = !!(h && str(h.who) && str(t.by) && h.agent && t.byAgent && h.agent !== t.byAgent);
  const wa = agentOf(o.resp, h && h.agent ? h.agent : t.byAgent);
  const [who, place] = twoHalves(writer);
  const where = wa && wa.here ? 'this computer' : place;
  const at = h && h.when ? h.when : t.source === 'report' ? t.since : null;
  const report = t.state === 'blocked' ? '' : str(t.reportNote);
  const theirs = !!(tm && t.person && !t.person.here);
  const say = report ? (theirs ? '“' + report + '”' : report) : need && need.kind === 'blocked' ? '' : h ? str(h.headline) : '';
  const facts = [];
  if (other) facts.push({ icon: 'harness', title: (t.state === 'todo' ? 'Now assigned to ' : 'Now built by ') + by });
  if (str(o.startedAt)) facts.push({ icon: 'clock', title: 'Started ' + (fmtAgeSkew(o.startedAt, now) || 'earlier') });
  if (t.pr && str(t.pr.label)) facts.push({ icon: 'git', title: 'Pull request ' + t.pr.label, sub: t.pullWords ? t.pullWords : t.state === 'merged' ? 'merged' : reviewer ? (t.state === 'in-review' ? reviewer + ' is asked to review it' : 'review: ' + reviewer) : t.needsYou === 'merge' ? 'you merge it' : '' });
  else if (t.state === 'in-progress' || t.state === 'blocked') facts.push({ icon: 'git', title: 'No pull request yet', sub: reviewer ? reviewer + ' reviews it when it is open' : '' });
  if (t.state !== 'todo' && arr(t.needs).length) facts.push({ icon: 'project', title: 'Came after ' + t.needs.join(', ') });

  const extra = tm ? teamTaskExtras(tm, t, o.md) : { body: '', end: [] };
  const hasCard = !!who && !(notTaken && t.state === 'todo' && !h);
  const body = handoffBody({
    pro: o.pro === true, md: o.md, whole: o.whole === true,
    need: need ? { title: need.kind === 'blocked' ? 'Your answer is needed' : need.closed ? 'This one was not merged' : 'You merge this one', icon: need.icon, say: need.say, sub: need.sub } : null,
    who: hasCard ? who : '', mono: wa ? monogram(wa.harness, wa.name) : t.mono, where, when: at ? fmtAgeSkew(at, now) : '', say, facts,
    extraHtml: extra.body, text: h ? h.text : '', waiting: !!(h && h.waiting),
    forAgents: t.source ? 'Its state comes from ' + (t.source === 'report' ? 'the agent’s own report' : t.source === 'github' ? 'GitHub; the plan still says In review' : 'the plan') + '.' + (m.spec.version !== null ? ' Plan version ' + m.spec.version + ' (SPEC.md).' : '') : '',
    trail: o.trail,
    note: h && str(h.error) ? h.error : h || (tm && (t.teamHandoff || t.teamReport)) ? '' : 'No handoff names ' + t.id + ' yet. The first save that reports it starts its handoff.',
  });
  const end = extra.end.slice();
  // F56: a press that would open this same drawer never stands in it.
  if (need && need.fix.act !== 'task-open') end.push({ kind: 'primary', label: need.fix.label, attrs: Object.assign({ 'data-prj-act': need.fix.act, 'data-task': t.id }, need.fix.url ? { 'data-href': need.fix.url } : {}) });
  else if (t.pr && /^https?:\/\//i.test(str(t.pr.url))) end.push({ kind: 'secondary', label: 'Open ' + t.pr.label, attrs: { 'data-prj-act': 'task-open-pr', 'data-task': t.id, 'data-href': t.pr.url } });
  return { kicker: 'task', title: t.id + ' ' + t.title, marker: { kind: t.mark.kind, word: t.mark.word }, line, body, footer: { end }, orchestrator: m.orchestrator ? m.orchestrator.name : '' };
}

/** The Orchestrator tag (one neutral tag, only where agents are drawn). */
export function orchestratorTag() { return tag({ label: ORCHESTRATOR }); }
