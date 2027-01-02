// views/projects/tasks.js — THE TASKS TAB (v4.18.0, contract §6/§7, pictures
// 03b the task drawer; v4.20.0: the panel, pictures 14-live-view-*; owner answers
// 2026-12-14: Q1 In progress / Canceled, Q3 the first tab reads "Tasks" while
// orchestration is on, Q5 Blocked shows ◆ at once).
//
// DOM-FREE: the model and the markup are plain functions of the route's JSON
// (`GET /api/memory/:domain/:project/tasks`, contract §6, verbatim), so
// scripts/test-projects-page.js draws the page from ONE model in Node.
//
// ── ONE MODEL ──────────────────────────────────────────────────────────────
//   tasksModel(resp)            the words, the order, the needs, the counts
//   taskNeedSpecs(model)        its rows of the page's one Needs you list (page.js)
//   tasksPanel(model, o)        the Spec's warnings, a team's line, and the panel (panel.js: who builds what)
//   taskDrawerParts(model, id)  one task: its facts, its latest handoff, and for a
//                               finished one its way from the plan to the merge
// A warning (a line the Spec could not read, a role disagreement), a need, a
// refusal is drawn on the page, never behind a press.
//
// AMBER is only for what waits for this person. A domain's colour is reserved for
// the domain's identity and never paints a task.
//
// Only `prj-` LAYOUT classes are written here; every row, marker, fold, tag,
// button, needs list and drawer part is the kit's own call.

import { notice } from '../../shared/notice.js';
import { notNow } from '../../shared/put-away.js';
import { button, linkButton } from '../../shared/button.js';
import { markerShape } from '../../shared/status.js';
import { drawerCard, drawerNote, drawerWay } from '../../shared/drawer.js';
import { handoffBody } from './handoff-view.js';
import { fmtAge, fmtAgeSkew, fmtCount } from '../../shared/format.js';
import { ORCHESTRATOR, WAITS_FOR, whereWords } from '../../shared/words.js';
import { tag } from '../../shared/labels.js';
import { monogram } from './model.js';
import { atWords } from './moments.js';
import { namesOf, rowOfAgent } from '../../shared/agent-rows.js';
import { teamModel, whoLine, reviewLine, teamExtras, teamLineHtml, teamNoticesHtml, teamTaskExtras } from './team.js';
import { panelModel, panelHtml, bandHtml, reviewFacts } from './panel.js';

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
  // v4.22.0: its agent finished it and nothing is left (no merge, no review).
  'done': Object.freeze({ kind: 'ready', word: 'Done' }),
});
export const STATE_ORDER = Object.freeze(['todo', 'in-progress', 'in-review', 'merged', 'done', 'blocked', 'canceled']);
/** Nothing is left to do on it: merged, or finished with nothing to merge. */
export const isFinished = (t) => !!t && (t.state === 'merged' || t.state === 'done');
/** A finished task that still waits (in review): what for. '' when it is not one. */
export function finishedWaits(t, reviewer = '') {
  if (!t || t.done !== true || t.state !== 'in-review') return '';
  if (t.pr && str(t.pr.label)) return 'Finished · waits for its merge';
  return reviewer ? 'Finished · waits for the review by ' + reviewer : 'Finished · waits for its merge';
}
const stateOf = (s) => (Object.prototype.hasOwnProperty.call(TASK_STATES, s) ? s : 'todo');

/** A task's marker: Blocked is ◆ at once (Q5); In review that YOU merge is ◆ Needs you. */
export function taskMark(t) {
  const s = stateOf(t && t.state);
  if (s === 'in-review' && t && t.needsYou === 'merge') return { kind: 'needs-you', word: 'Needs you' };
  // v4.19.0: somebody asks THIS person to take it, or to review it.
  if (t && t.needsYou === 'accept') return { kind: 'needs-you', word: 'Needs you' };
  return TASK_STATES[s];
}

// ═══════════════════════════════════════════════════════════════════════════
// THE MODEL
// ═══════════════════════════════════════════════════════════════════════════

/** "Claude Code · MacBook Pro" → "Claude Code" (the harness half of an agent's name). */
export function harnessHalf(name) {
  const s = str(name);
  const i = s.indexOf(' · ');
  return i === -1 ? s : s.slice(0, i);
}

/** The header's ONE sentence while orchestration is on: "Orchestrated: one agent plans, 2 build, one checks." Who they are stands in the picture and in the table of Agent harnesses. */
export function tasksSentence(resp) {
  const tm = teamModel(resp);   // several people
  if (tm) return tm.sentence;
  const o = resp && resp.orchestration ? resp.orchestration : null;
  if (!o || !o.orchestrator) return '';
  // One row per agent and computer: the row that plans also builds when another of its save names has a task.
  const plans = (a) => a.role === 'orchestrator' || a.agent === o.orchestrator.agent;
  const builds = (a) => (plans(a) ? arr(resp.tasks).some((t) => t && t.byAgent !== o.orchestrator.agent && namesOf(a).includes(t.byAgent)) : a.role !== 'excluded' && a.checks !== true);
  const many = (n, verb) => (n ? ', ' + (n === 1 ? 'one ' + verb + 's' : fmtCount(n) + ' ' + verb) : '');
  const count = (does) => arr(o.agents).filter((a) => a && does(a)).length;
  return 'Orchestrated: one agent plans' + many(count(builds), 'build') + many(count((a) => a.checks === true), 'check') + '.';
}

/** An agent of the route's roster by any of its `<scope>/<machine>` (a row stands for all its save names). */
function agentOf(resp, id) {
  const o = resp && resp.orchestration;
  return rowOfAgent(arr(o && o.agents), id);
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
  if (g.state === 'merged') {
    const at = str(g.mergedAt);
    const ms = at ? Date.parse(at) : NaN;
    const valid = Number.isFinite(ms) && ms > 0 && (!Number.isFinite(now) || ms <= now + 5 * 60 * 1000);
    return 'Merged on GitHub' + (valid ? ' ' + atWords(at, now) : '');
  }
  if (stateOf(t && t.state) !== 'in-review') return '';
  if (g.state === 'closed') return 'closed on GitHub without a merge';
  return '';
}
/** The answers that say nothing about the pull request, because the app may not see it: what is missing, and the one press that gives it. */
const PULL_UNSEEN = Object.freeze({
  'no-token': { line: 'The Curator has no GitHub token for this project’s repository.', fix: 'Add it in Setup' },
  'no-access': { line: 'GitHub does not show this repository to the saved GitHub token.', fix: 'Fix in Setup' },
  'no-repo': { line: 'The Curator does not know this project’s GitHub repository: the project’s folder is not set on this computer.' },
});
/** Is this a merge for the person that the app cannot see? → the reason's words, or null. */
export const unseenPull = (t) => (t && t.needsYou === 'merge' && t.github && PULL_UNSEEN[t.github.state]) || null;
/** v4.20.0 (F66): Setup › GitHub access at the row of the repository's owner (known from the pull request's own address), else the page. Pure. */
export function codeDoor(t) {
  // With the repository too: its owner has a row there even when no project folder on this computer names it.
  const m = /^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100})\/pull\//.exec(str(t && t.pr && t.pr.url));
  return { section: 'github', ...(m ? { flow: 'github-token', args: { row: 'code:' + m[1].toLowerCase(), repo: m[1] + '/' + m[2] } } : {}) };
}

/** The text for the planning agent after a merge the app could not see. The person pastes it when it is true. */
export function mergedPrompt(t, o = {}) {
  return 'I have merged ' + (t.pr && str(t.pr.label) ? 'pull request ' + t.pr.label + ' (' + str(t.id) + ' ' + str(t.title) + ')' : str(t.id) + ' ' + str(t.title)) + ' on GitHub.\n'
    + 'Load the project context for "' + str(o.project) + '" in the "' + str(o.domain) + '" domain from The Curator (get_project_context), note the merge in the plan, and give out what comes next.';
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
  // The server's answer (brain/task-asker.js), one for every page; without it (an older server) the rule as it was.
  if (x.asked) return { text: str(x.asked.text), by: x.asked.by === 'planner' ? 'planner' : 'agent' };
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
  // Exactly the server's `needsYou`, as Home, the sidebar and the widget count it: a blocked task that waits for
  // somebody else is not this person's. An answer comes first (it stops an agent), then the merges. A task
  // somebody asks this person to take is the team's need (team.js), not one of these.
  const ids = order.filter((id) => byId.has(id)).concat(tasks.filter((t) => t && t.needsYou && order.indexOf(t.id) === -1).map((t) => t.id))
    .filter((id) => byId.get(id).needsYou !== 'accept').sort((a, b) => Number(stateOf(byId.get(b).state) === 'blocked') - Number(stateOf(byId.get(a).state) === 'blocked'));
  // In a Team project a note may be another person's words: they stand in quotation marks.
  const said = (t, text) => (tm && ((t.person && !t.person.here) || tm.planner === null || !tm.planner.here) ? '“' + text + '”' : text);
  return ids.map((id) => {
    const t = byId.get(id);
    const s = stateOf(t.state);
    if (s === 'blocked') {
      const q = questionOf(t);
      const halves = tm && t.person && !t.person.here ? whoLine(tm, t).who.split(' · ') : null;
      const who = q.by === 'planner' && q.text ? orchHarness : halves ? halves[0] + (halves[1] ? '’s ' + halves[1] : '') : harnessHalf(t.by) || 'Its agent';
      const asker = who === orchHarness && q.by === 'planner' ? orchHarness + ' asks you.' : who + ' is blocked and waits for your answer.';
      return { id: t.id, kind: 'blocked', icon: 'choice',
        // Its question in its own words, as the page and Home show it: always in quotation marks, whoever said it.
        ...(q.text ? { ask: { text: '“' + q.text.replace(/^[“"]|[”"]$/g, '') + '”', line: asker, mono: q.by === 'planner' ? monogram((agentOf(resp, orch && orch.agent) || {}).harness, orchHarness) : monoOf(resp, t) } } : {}),
        say: q.text ? said(t, q.text) : 'It is blocked and waits for your answer.', sub: 'Copy the reply, add your answer and paste it into ' + orchHarness + '. It puts the answer in the plan.',
        reason: t.id + ' ' + str(t.title),
        detail: who + (q.text ? ' asks: ' + said(t, q.text) : ' is blocked and waits for your answer.'),
        fix: { label: 'Copy a reply for ' + orchHarness, act: 'task-copy-reply', copy: replyPrompt(t, { domain: o.domain, project: o.project, orchestrator: orchHarness }) } };
    }
    const pr = t.pr && str(t.pr.label) ? t.pr : null;
    // F57, F59: asked is not reviewed. Only a review that covers what is there now is said first; else the merge is second.
    const rv = tm && t.reviewAnswer && t.reviewAnswer !== 'accepted' ? null : reviewFacts(t, tm, o.now);
    const ok = !!rv && rv.kind === 'approved';
    const said1 = !rv ? '' : ok ? rv.text + (rv.age ? ' ' + rv.age : '') + '.' : rv.kind === 'changes' ? rv.text + (rv.note ? ': “' + rv.note.replace(/[.]$/, '') + '”.' : '.') : rv.kind === 'old' ? rv.text + ': look there first.' : rv.text + ' it: look there first.';
    const own = !tm || (tm.planner && tm.planner.here);
    const note = str(t.note).replace(/[.]$/, '');
    const newsPre = t.openedNews === true ? 'New changes since you opened it. ' : '';
    // F58: GitHub says it was closed, not merged: there is nothing to merge any more.
    if (pullWords(t) && t.github.state === 'closed') {
      const say = 'It was closed on GitHub without a merge.';
      const sub = 'Tell ' + orchHarness + ' what should happen next.';
      return { id: t.id, kind: 'merge', icon: 'merge', closed: true, say, sub, reason: t.id + ' ' + str(t.title), detail: newsPre + say + ' ' + sub,
        fix: pr && /^https?:\/\//i.test(str(pr.url)) ? { label: 'Open ' + pr.label, act: 'task-open-pr', url: pr.url, icon: 'ext' } : { label: 'Open ' + t.id, act: 'task-open', icon: undefined } };
    }
    const line = ok ? (!note ? 'You merge it on GitHub.' : own ? 'It ' + note + ', so you merge it on GitHub.' : 'You merge it on GitHub: “' + note + '”.')
      : !note ? 'You merge this one.' : own ? 'You merge this one: it ' + note + '.' : 'You merge this one: “' + note + '”.';
    const url = pr && /^https?:\/\//i.test(str(pr.url)) ? pr.url : '';
    const unseen = unseenPull(t);
    if (unseen) {   // picture f-3: no claim, and one text to copy
      const tell = ' The Curator cannot see this repository, so tell ' + orchHarness + ' when you have merged.';
      return { id: t.id, kind: 'merge', icon: 'merge', ok, say: 'Merge it on GitHub, then tell ' + orchHarness + '.', sub: unseen.line, reason: t.id + ' ' + str(t.title) + (pr && !url ? ' · pull request ' + pr.label : ''),
        detail: newsPre + (said1 ? said1 + ' ' : '') + 'You merge it on GitHub.' + tell, link: url ? { before: newsPre + (said1 ? said1 + ' ' : '') + 'You merge it on GitHub: ', label: 'open ' + pr.label, url, after: '.' + tell } : null,
        fix: { label: 'Copy the text for ' + orchHarness, act: 'task-copy-merged' }, ...(unseen.fix ? { unseenFix: unseen.fix } : {}) };
    }
    const clash = !!(t.github && t.github.clash === true);
    const openedAt = t.opened && typeof t.opened.at === 'string' ? t.opened.at : '';
    if (openedAt && !clash) {
      const calmLine = 'Opened ' + (fmtAge(openedAt, o.now) || 'earlier') + ', waiting for your merge.';
      return { id: t.id, kind: 'merge', icon: 'merge', ok: false, calm: true,
        // The message turns calm; the task's own drawer says what it said (note, review).
        say: !note ? 'Look at the pull request, then merge it on GitHub.' : own ? 'It ' + note + '.' : '“' + t.note + '”', sub: said1,
        reason: t.id + ' ' + str(t.title), detail: calmLine,
        fix: url ? { label: 'Open ' + pr.label, act: 'task-open-pr', url, icon: 'ext' } : { label: 'Open ' + t.id, act: 'task-open', icon: undefined } };
    }
    const quiet = t.github && t.github.state === 'unreachable' ? ' GitHub did not answer just now: The Curator asks again when you come back to this window.' : '';
    return { id: t.id, kind: 'merge', icon: 'merge', ok,
      say: !note ? 'Look at the pull request, then merge it on GitHub.' : own ? 'It ' + note + '.' : '“' + t.note + '”', sub: said1,
      reason: t.id + ' ' + str(t.title),
      detail: newsPre + (ok ? said1 + ' ' + line : [line, said1].filter(Boolean).join(' ')) + quiet,
      fix: url ? { label: 'Open ' + pr.label, act: 'task-open-pr', url, icon: 'ext' } : { label: 'Open ' + t.id, act: 'task-open', icon: undefined } };
  });
}

/**
 * The prompt "Copy a reply for Claude Code" puts on the clipboard: the
 * question, said as the worker said it (another agent's words, quoted), and
 * the place for the owner's answer. The orchestrator decides next.
 */
export function replyPrompt(t, o = {}) {
  const where = str(o.project) ? ' on the project "' + o.project + '"' + (str(o.domain) ? ' in the "' + o.domain + '" domain' : '') : '';
  const q = questionOf(t);
  const who = (q.by === 'planner' && str(o.orchestrator)) || str(t.by) || 'Its agent';
  return 'My answer for ' + str(t.id) + ' ' + str(t.title) + where + ' (it is Blocked).'
    + (q.text ? ' ' + who + ' asked: “' + q.text + '”' : '') + '\n'
    + 'Load the project context from The Curator (get_project_context), update the Spec with my answer, and unblock the task.\n\nMy answer: ';
}

/**
 * THE MODEL of the tab. `resp` is the route's JSON (§6) verbatim.
 *   o = { now, domain, project }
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
  const passRows = o.pass && Array.isArray(o.pass.rows) ? o.pass.rows.map((row) => {
    if (row && row.kind === 'asks') {
      const url = typeof row.url === 'string' && row.url.startsWith('https://github.com/') ? row.url : '';
      return {
        id: row.id,
        kind: 'asks',
        dom: 'asks-' + row.id,
        icon: 'cloud',
        reason: row.reason,
        detail: row.detail,
        q: typeof row.q === 'string' ? row.q : '',
        ...(row.calm === true ? { calm: true } : {}),
        ...(url
          ? { fix: { label: row.label || (row.pr ? 'Open #' + row.pr : 'Open on GitHub'), act: 'ask-open', url, icon: 'ext' } }
          : { bare: true }),
      };
    }
    return {
      id: row.id,
      kind: 'pass',
      passKind: row.kind,
      dom: 'pass-' + row.kind + '-' + row.id,
      icon: 'cloud',
      bare: true,
      reason: row.reason,
      detail: row.detail,
    };
  }) : [];
  const askIds = new Set(passRows.filter((row) => row.kind === 'asks' || row.passKind === 'order').map((row) => row.id));
  const tNeeds = taskNeeds(r, { ...o, now, team: tm }).filter((n) => !(n && n.kind === 'blocked' && askIds.has(n.id)));
  const needs = passRows.concat(tNeeds, tm ? tm.needs : []);
  const initials = (t) => {
    if (!tm) return monoOf(r, t);
    const w = whoLine(tm, t);
    return w.agentId ? monogram(w.agentId, w.initials) : w.initials ? monogram(null, w.initials) : monoOf(r, t);
  };
  const live = (t) => { const a = agentOf(r, t.byAgent); return !!(a && a.presence === 'in-use-now' && stateOf(t.state) === 'in-progress'); };
  const view = (t) => ({ ...t, state: stateOf(t.state), mark: taskMark(t), mono: initials(t), live: live(t),
    ...(tm ? { who: whoLine(tm, t).who, reviewWords: reviewLine(t), extras: teamExtras(tm, t) } : {}),
    pullWords: pullWords(t, now), age: str(t.since) ? fmtAgeSkew(t.since, now) : '' });
  const orch = r.orchestration && r.orchestration.orchestrator ? r.orchestration.orchestrator : null;
  return {
    on: true,
    resp: r,
    sentence: tasksSentence(r),
    orchestrator: orch ? { agent: orch.agent, name: str(orch.name), harness: harnessHalf(orch.name), here: orch.here === true } : null,
    spec: { present: spec.present === true, version: Number.isInteger(spec.version) ? spec.version : null, by: str(spec.by), saved: str(spec.saved) },
    goal: str(spec.goal),
    warnings: arr(spec.warnings).filter((w) => w && (str(w.text) || Number.isInteger(w.line))),
    disagreement: str(r.orchestration && r.orchestration.disagreement) || '',
    counts,
    total: tasks.length,
    needs,
    decisions: str(spec.decisions),
    all: tasks.map(view),
    ...(tm ? { team: tm } : {}),
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// THE MARKUP
// ═══════════════════════════════════════════════════════════════════════════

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
/** The warnings the Spec carries, in words (rule 4); the lines themselves stand in the whole plan. */
export function warningsHtml(m) {
  const out = [];
  if (m.disagreement) out.push(notice({ tone: 'attention', title: 'Two computers name a different orchestrator.', line: m.disagreement }));
  if (m.warnings.length) {
    out.push(notice({ tone: 'attention', title: m.warnings.length === 1 ? 'One line of the Spec could not be read.' : fmtCount(m.warnings.length) + ' lines of the Spec could not be read.',
      line: m.warnings.slice(0, 5).map((w) => warningWords(w)).join(' · ')
        + (m.warnings.length > 5 ? ' · and ' + fmtCount(m.warnings.length - 5) + ' more' : '') }));
  }
  if (m.team) out.push(teamNoticesHtml(m.team), teamLineHtml(m.team));
  return out.join('');
}

/** The fix button of one need (`primary` for the view's first). */
export function needFixHtml(n, primary) {
  const attrs = { ...(n.fix.act ? { 'data-prj-act': n.fix.act } : {}), 'data-task': n.id, ...(n.fix.attrs || {}) };
  if (n.fix.url) attrs['data-href'] = n.fix.url;
  const copy = /^task-copy-/.test(n.fix.act || '');
  return button({ kind: primary ? 'primary' : 'secondary', size: 'sm', label: n.fix.label, attrs, id: 'prj-task-fix-' + idOf(n.dom || n.id), icon: copy ? 'copy' : n.fix.icon });
}

/**
 * The rows the tasks bring to the page's one Needs you list (page.js puts the project's own after them).
 * An agent's question stands in its own words, its task over it. `primary`: the first fix is the page's one next thing.
 */
export function taskNeedSpecs(m, primary = true) {
  // No ›: the task's own press in the picture below is the one door to its panel (G1). A change by the
  // wrong person or a stopped exchange is never the page's one violet next thing.
  const team = new Set(m.team ? m.team.needs : []);
  const okMark = '<span class="kit-home-need-ok">' + markerShape('ready', 12) + '</span>';
  const firstNotCalm = m.needs.findIndex((n) => !n.calm && !n.bare);
  return m.needs.map((n, i) => ({ key: (team.has(n) ? 'team:' : 'task:') + (n.dom || n.id), icon: n.icon, ...(n.calm ? { calm: true } : {}), ...(n.bare === true ? { bare: true } : {}), fix: n.bare === true ? '' : needFixHtml(n, primary && i === firstNotCalm && (!team.has(n) || n.lead === true)), quiet: n.putItem ? notNow(n.putItem) : '',
    ...(n.ask ? { over: n.reason, reason: n.ask.text, detail: n.ask.line, mono: n.ask.mono, asks: true } : { reason: n.reason, detail: n.detail }),
    ...(n.link ? { detailHtml: (n.ok ? okMark : '') + esc(n.link.before) + linkButton({ label: n.link.label, external: true, attrs: { 'data-prj-act': 'task-open-pr', 'data-task': n.id, 'data-href': n.link.url } }) + esc(n.link.after) } : n.ok ? { detailHtml: okMark + esc(n.detail) } : {}) }));
}

/**
 * Who builds what, on the page.
 *   o = { now, resp, error, held, since, keptFrom, past: pastModel()|null, band: bandHtml()'s input|null, cantWork: Set of harness ids, lead }
 * At an earlier moment the band says so, and the page shows nothing else (page.js).
 */
export function tasksPanel(m, o = {}) {
  const p = panelModel(o.resp, m, { now: o.now, held: o.held, past: o.past, since: o.since, keptFrom: o.keptFrom, cantWork: o.cantWork, pass: o.pass });
  const out = [];
  if (o.band) out.push(bandHtml(o.band, p.now));
  if (o.error) out.push(notice({ tone: 'error', title: 'Could not read this project’s Tasks.', line: o.error }));
  if (!o.band) out.push(warningsHtml(m));
  // v4.22.0 (B2 F25): "Earlier" only where there is an earlier plan to go to.
  // `draw`: Pro's fuller picture of the same panel (pictures/builds.js).
  out.push((o.draw || panelHtml)(p, { earlier: Number.isInteger(m.spec && m.spec.version) && m.spec.version > 1, lead: o.lead }));
  return '<div class="prj-tasks" data-prj-tasks="' + p.layout + '"' + (o.past ? ' data-prj-past="1"' : '') + '>' + out.join('') + '</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// THE TASK DRAWER (picture 03b)
// ═══════════════════════════════════════════════════════════════════════════

const reviewSub = (t, tm, now) => { const r = reviewFacts(t, tm, now); return !r ? '' : r.kind === 'asked' ? r.text + ' it' : r.text + (r.age ? ' ' + r.age : ''); };

/** A task at an earlier moment: what the plan said then, and its way until then. Nothing to answer, accept or merge. */
function pastDrawerParts(m, id, o) {
  const t = o.past.tasks.find((x) => x.id === id);
  if (!t) return null;
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const [who, place] = twoHalves(t.who);
  const facts = [];
  if (t.review) facts.push({ icon: 'search', title: reviewSub(t, m.team || null, now) || 'review: ' + t.review });
  if (t.pr) facts.push({ icon: 'git', title: 'Pull request ' + t.pr.label });
  const way = o.way && o.way.steps.length ? drawerCard({ title: 'Its way until then', icon: 'clock', bodyHtml: drawerWay(o.way.steps, o.way.note) }) : '';
  return { kicker: 'task', title: t.id + ' ' + t.title, marker: { kind: t.mark.kind, word: t.mark.word }, line: 'As it stood ' + atWords(o.past.at, now) + '.', orchestrator: '', footer: { end: [] },
    body: way + (who ? drawerCard({ brain: 'agents', mono: t.mono || monogram(null, who), title: who, rest: whereWords(place, true), rows: facts }) : facts.length ? drawerCard({ title: 'What the plan said', icon: 'page', rows: facts }) : '') + drawerNote('To read its handoff, answer or merge, go back to now.') };
}

/** THE PLAN in a drawer (a press on the goal): the goal and the decisions as they were written, word for word through the caller's Markdown. */
export function planDrawerBody(m, o = {}) {
  const planner = m.team && m.team.planner && !m.team.planner.here ? m.team.planner.name + '’s ' + (str(m.team.planner.agent) || 'agent') : m.orchestrator ? m.orchestrator.harness : 'The agent that plans';
  const md = typeof o.md === 'function' ? o.md : (t) => '<p>' + esc(t) + '</p>';
  const card = (title, icon, text) => (str(text) ? drawerCard({ title, icon, bodyHtml: '<div class="kit-drawer-prose">' + md(text) + '</div>' }) : '');
  return { title: 'The plan' + (m.spec.version !== null ? ' · version ' + m.spec.version : ''), line: 'Written by ' + planner + (m.spec.saved ? ', saved ' + (fmtAgeSkew(m.spec.saved, o.now) || 'earlier') : '') + '. Only the agent that plans changes it.',
    body: card('Goal', 'project', m.goal || 'Not written yet.') + card('Decided', 'lock', m.decisions) };
}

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
 *   o = { resp, now, md, whole,
 *         handoff: { headline, when, who, agent, text?, waiting?, error? },
 *         trail: [{key, mono, title, when}], startedAt,
 *         way: { steps, note, took }  a finished task (timeline.js taskWay) · past: pastModel() an earlier moment }
 *   → drawerContent's input (+ orchestrator), or null when the task is gone
 */
export function taskDrawerParts(m, id, o = {}) {
  if (o.past) return pastDrawerParts(m, id, o);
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
  else if (finishedWaits(t, reviewer)) line = finishedWaits(t, reviewer) + '.';
  else if (o.way && o.way.took) line = o.way.took;
  else if (t.source === 'github') line = (m.orchestrator ? m.orchestrator.harness : 'The agent that plans') + ' updates the plan at its next check-in.';

  // The agent's card: who wrote the latest handoff; without one, who has the task.
  const h = o.handoff || (t.handoff ? { headline: t.handoff.headline, when: t.handoff.saved, who: t.handoff.name, agent: t.handoff.agent } : null);
  const writer = h && str(h.who) ? h.who : by;
  const other = !!(h && str(h.who) && str(t.by) && h.agent && t.byAgent && h.agent !== t.byAgent && !(agentOf(o.resp, t.byAgent) && agentOf(o.resp, t.byAgent) === agentOf(o.resp, h.agent)));
  const wa = agentOf(o.resp, h && h.agent ? h.agent : t.byAgent);
  const [who, place] = twoHalves(writer);
  const where = wa && wa.here ? 'this computer' : whereWords(place, true);
  const at = h && h.when ? h.when : t.source === 'report' ? t.since : null;
  const report = t.state === 'blocked' ? '' : str(t.reportNote);
  const theirs = !!(tm && t.person && !t.person.here);
  const say = report ? (theirs ? '“' + report + '”' : report) : need && need.kind === 'blocked' ? '' : h ? str(h.headline) : '';
  const facts = [];
  if (other) facts.push({ icon: 'harness', title: (t.state === 'todo' ? 'Now assigned to ' : 'Now built by ') + by });
  if (str(o.startedAt)) facts.push({ icon: 'clock', title: 'Started ' + (fmtAgeSkew(o.startedAt, now) || 'earlier') });
  if (t.pr && str(t.pr.label)) facts.push({ icon: 'git', title: 'Pull request ' + t.pr.label, sub: t.pullWords ? t.pullWords : t.state === 'merged' ? 'merged' : reviewer ? (t.state === 'in-review' ? reviewSub(t, tm, now) : 'review: ' + reviewer) : t.needsYou === 'merge' ? 'you merge it' : '' });
  else if (t.state === 'in-progress' || t.state === 'blocked') facts.push({ icon: 'git', title: 'No pull request yet', sub: reviewer ? reviewer + ' reviews it when it is open' : '' });
  if (t.state !== 'todo' && arr(t.needs).length) facts.push({ icon: 'project', title: 'Came after ' + t.needs.join(', ') });

  const extra = tm ? teamTaskExtras(tm, t, o.md) : { body: '', end: [] };
  const hasCard = !!who && !(notTaken && t.state === 'todo' && !h);
  const unseen = unseenPull(t);
  const way = o.way && o.way.steps.length ? drawerCard({ title: 'Its way', icon: 'clock', bodyHtml: drawerWay(o.way.steps, o.way.note) }) : '';
  const body = way + handoffBody({
    md: o.md, whole: o.whole === true,
    need: need ? { title: need.kind === 'blocked' ? 'Your answer is needed' : need.closed ? 'This one was not merged' : 'You merge this one', icon: need.icon, say: need.say, sub: need.sub } : null,
    who: hasCard ? who : '', mono: wa ? monogram(wa.harness, wa.name) : t.mono, where, when: at ? fmtAgeSkew(at, now) : '', say, facts,
    extraHtml: (unseen && unseen.fix ? drawerNote('Then the app sees the merge by itself:', linkButton({ label: unseen.fix, attrs: { 'data-setup-door': JSON.stringify(codeDoor(t)) } })) : '') + extra.body, text: h ? h.text : '', waiting: !!(h && h.waiting),
    forAgents: t.source ? 'Its state comes from ' + (t.source === 'report' ? 'the agent’s own report' : t.source === 'github' ? 'GitHub; the plan still says In review' : 'the plan') + '.' + (m.spec.version !== null ? ' Plan version ' + m.spec.version + ' (SPEC.md).' : '') : '',
    trail: way ? [] : o.trail,
    note: h && str(h.error) ? h.error : h || (tm && (t.teamHandoff || t.teamReport)) ? '' : isFinished(t) || t.state === 'canceled' ? 'No handoff of ' + t.id + ' is kept here.' : 'No handoff names ' + t.id + ' yet. The first save that reports it starts its handoff.',
  });
  const end = extra.end.slice();
  // F56: a press that would open this same drawer never stands in it.
  if (need && need.fix.act !== 'task-open') end.push({ kind: 'primary', label: need.fix.label, attrs: Object.assign({ 'data-prj-act': need.fix.act, 'data-task': t.id }, need.fix.url ? { 'data-href': need.fix.url } : {}) });
  else if (t.pr && /^https?:\/\//i.test(str(t.pr.url))) end.push({ kind: 'secondary', label: 'Open ' + t.pr.label, attrs: { 'data-prj-act': 'task-open-pr', 'data-task': t.id, 'data-href': t.pr.url } });
  return { kicker: 'task', title: t.id + ' ' + t.title, marker: { kind: t.mark.kind, word: t.mark.word }, line, body, footer: { end }, orchestrator: m.orchestrator ? m.orchestrator.name : '' };
}
