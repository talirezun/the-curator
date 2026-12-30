// views/projects/plan-view.js — THE WHOLE PLAN, TO READ (v4.21.1, P9 and P10).
//
// ONE reader for SPEC.md, opened from the Plan tile of a project's page and from the
// goal's panel (views/memory.js). planReader() takes the answer of
// GET /api/memory/:domain/:project/plan; the shell's right-side reader shows it. Nothing here edits: the agent that
// plans is the file's only writer, and the reader's head says so.
//
// PURE: no DOM, no fetch, and nothing of the shell (the server reads panel.js,
// which reads this). So the caller hands in `md`, shared/markdown.js's
// renderMarkdown, which escapes the whole string before anything else; without
// it the text is shown escaped, as plain text. Another person's plan stays
// labelled as theirs.

import { notice } from '../../shared/notice.js';
import { drawerNote, drawerPart } from '../../shared/drawer.js';
import { fmtAgeSkew } from '../../shared/format.js';
import { READ_WHOLE_PLAN } from '../../shared/words.js';
import { removedSentence } from './team.js';

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const age = (at, now) => (str(at) ? fmtAgeSkew(at, Number.isFinite(now) ? now : Date.now()) || 'earlier' : '');

/** Who wrote it: "Claude Code", or "Ben Ito’s Codex" for another person's. */
export function planWriter(p) {
  const f = p && p.from;
  if (f && str(f.name)) return str(f.name) + '’s ' + (str(f.agent) || 'agent');
  return str(p && p.by).split(' · ')[0] || 'the agent that plans';
}
/** When: "saved 2 hr ago"; another person's as of their last update, never as if it were now. */
export function planSaved(p, now) {
  if (p && p.from) { const a = age(p.from.asOf, now); return a ? 'as of their last update, ' + a : ''; }
  const a = age(p && p.saved, now);
  return a ? 'saved ' + a : '';
}

/** The goal panel's way to the whole plan. */
export const wholePlanBtn = (spec) => (spec && spec.version !== null ? [{ kind: 'secondary', label: READ_WHOLE_PLAN, attrs: { 'data-prj-act': 'plan-read' } }] : []);

/**
 * GET …/plan → drawerContent's parts. `p`: null while it is read.
 *   → { kicker, title, line, body }
 */
export function planReader(p, o = {}) {
  const base = { kicker: 'plan · SPEC.md', title: 'The plan', line: '' };
  if (!p) return { ...base, body: '<div class="rd-skel" aria-busy="true"></div><div class="rd-skel rd-skel-2"></div>' };
  if (p.ok !== true) return { ...base, body: notice({ tone: 'error', title: 'The plan could not be read just now.', line: 'Close this and open it again.' }) };
  if (p.on !== true || p.present !== true) return { ...base, body: drawerNote(p.on !== true ? 'No agent plans this project now.' : 'No plan yet. The agent that plans writes it when you tell it what you want to reach.') };
  const said = planSaved(p, o.now);
  const line = 'Written by ' + planWriter(p) + (said ? ', ' + said : '') + '. Only the agent that plans changes it.';
  const notes = [];
  if (p.error === 'newer') notes.push({ tone: 'attention', title: 'A newer version of The Curator wrote this plan.', line: 'Its text is below. Update The Curator to see its tasks on the page.' });
  else if (p.error) notes.push({ tone: 'attention', title: 'The app cannot read this file as a plan, so its tasks are not on the page.', line: 'Its text is below, as it is stored. No agent can write over it: put a good copy of it back from your backup, or move it out of its folder. Then the agent that plans can save it again.' });
  if (p.cut) notes.push({ tone: 'attention', said: true, title: 'This plan is too long to show in full.', line: 'Its beginning is below. Agents get the same part.' });
  if (p.inherited) notes.push({ tone: 'info', title: 'The agent that planned before wrote it.', line: 'It stays the plan until the one that plans now saves its own.' });
  if (p.whole === false) notes.push({ tone: 'info', title: (p.from && str(p.from.name) ? str(p.from.name) : 'Another person') + ' plans this project. These are their words.', line: 'This computer has the goal, the decisions and the tasks. Anything else in the plan stays on their computer.' });
  const gone = removedSentence(p.removed);
  if (gone) notes.push({ tone: 'info', title: gone });
  const text = str(p.text);
  const md = typeof o.md === 'function' ? o.md : (t) => '<pre>' + esc(t) + '</pre>';
  return {
    ...base, title: 'The plan' + (Number.isInteger(p.version) && p.version > 0 ? ' · version ' + p.version : ''), line,
    body: notes.map((n) => notice(n)).join('') + (text ? drawerPart({ label: '', html: '<div class="rd-doc" data-plan-text>' + md(text) + '</div>' }) : drawerNote('The file is empty.')),
  };
}
