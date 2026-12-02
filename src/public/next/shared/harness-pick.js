/**
 * shared/harness-pick.js — "WHICH DO YOU USE?" (v4.11, harness setup first
 * release; owner decisions D1 · D2 · D10, 2026-12-02; mockups m1, m4, m5).
 *
 * The pick step BOTH doors open on:
 *   Agents' brain › Connect an agent harness   (door 'project')
 *   Your brain   › Connect a chat app          (door 'knowledge')
 *
 * ONE ENTRY PER AGENT HARNESS. A harness is one setup on a computer; the
 * places it runs (its terminal command, its desktop app, its editor
 * extension) are said in ONE plain line under its name — "Runs in Terminal ·
 * ChatGPT app · IDE extension" — never pills (design principle §4: "Plain
 * 'Runs in …' text, not pills"). Simple says only the surfaces the vendor
 * confirms share the setup; Pro also says the unconfirmed ones, marked so,
 * and marks the ones FOUND on this computer (D10).
 *
 * THE SEARCH is pure and synchronous: it folds case and punctuation and
 * needs every word of the query somewhere in the harness's name, its
 * surfaces or its aliases ("ChatGPT app" finds Codex, "VS Code" finds every
 * harness with a VS Code surface, "agy" finds Antigravity). Fifteen entries,
 * a few strings each — a keystroke answers in well under a millisecond, so
 * the list is redrawn on every input without a debounce.
 *
 * The data is the install status's `catalogue` (src/routes/mcp-install.js
 * statusCatalogue): `{id, label, useCases, surfaces: [{id, label, verified,
 * detected}], pickAliases, outOfReach, oneSetup, found, connected, adapter,
 * ownSetup?, sameAs?, transition?}`.
 *
 * DOM-free: every function returns data or a string. Everything printed is
 * escaped here.
 */

import { row } from './row.js';
import { marker } from './status.js';
import { count } from './labels.js';
import { renderFoldRow } from './section.js';
import { skeletonRows } from './skeleton.js';
import { infoTip } from './button.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

/** The question, the field's hint, and how many "others" show before a fold. */
export const PICK_QUESTION = 'Which do you use?';
export const PICK_HINT = 'An app, an editor or a command: “VS Code”, “ChatGPT”, “claude”…';
export const PICK_FOLD_AFTER = 3;
/** The two doors' names (one name per thing). */
export const AGENT_DOOR = 'Connect an agent harness';
export const CHAT_DOOR = 'Connect a chat app';

/**
 * THE REAL TWO-SETUP CASES a search can bring up side by side (D1). When the
 * query matches both entries of a pair, ONE sentence says why there are two.
 */
export const TWO_SETUPS = Object.freeze([
  Object.freeze({
    ids: Object.freeze(['claude-code', 'claude-desktop']),
    text: 'The Claude app holds two different things. Its Chat is a chat app: it uses the app’s own settings and skills on your Claude account, and reads your brain. Its Code tab is Claude Code, which shares its setup with the Terminal and VS Code and works on projects. A server added for the Chat also appears in the Code tab, never the other way.',
  }),
  Object.freeze({
    ids: Object.freeze(['gemini-cli', 'gemini-jetbrains']),
    text: 'Two setups: Gemini CLI and Gemini Code Assist in VS Code share ~/.gemini/settings.json, while Gemini Code Assist in JetBrains keeps its own mcp.json in the IDE’s configuration folder.',
  }),
]);

/** Fold a string for matching: lower case, letters and digits, single spaces. */
export function normPick(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Everything a query may match on one entry, folded. */
export function pickHaystack(e) {
  const parts = [e && e.label, e && e.id];
  // Only the places the vendor confirms: a search never finds a harness by a
  // place its Simple row would not name.
  for (const s of (e && Array.isArray(e.surfaces) ? e.surfaces : [])) if (s && s.verified === true) parts.push(s.label);
  for (const a of (e && Array.isArray(e.pickAliases) ? e.pickAliases : [])) parts.push(a);
  return ' ' + parts.filter((x) => typeof x === 'string').map(normPick).join(' | ') + ' ';
}

/** Does this entry answer the query? Every word must appear (a prefix of a word counts). */
export function matchesPick(e, query) {
  const q = normPick(query);
  if (!q) return true;
  const hay = pickHaystack(e);
  return q.split(' ').every((w) => hay.indexOf(' ' + w) !== -1);
}

/**
 * The plain "Runs in …" line (D10).
 *   Simple: the confirmed surfaces only. Pro: every surface, an unconfirmed
 *   one marked "not confirmed", and one FOUND on this computer marked
 *   "found here" (`detected === true`; false and null say nothing).
 * '' when nothing is left to say.
 */
export function runsInWords(surfaces, o = {}) {
  const pro = o.pro === true;
  const list = (Array.isArray(surfaces) ? surfaces : []).filter((s) => s && str(s.label));
  // Simple admits a place only when a vendor document, source or repo states
  // it — never one merely `observed` on a machine (audit minor 7, D10).
  const shown = pro ? list : list.filter((s) => s.verified === true && s.source !== 'observed');
  if (!shown.length) return '';
  return 'Runs in ' + shown.map((s) => {
    if (!pro) return s.label;
    const marks = [s.verified === true ? '' : 'not confirmed', s.detected === true ? 'found here' : ''].filter(Boolean);
    return s.label + (marks.length ? ' (' + marks.join(', ') + ')' : '');
  }).join(' · ');
}

/** An entry's state in a door's list: a marker kind and word, or null (no state to show). */
export function pickState(e, door, onProject) {
  if (door === 'project') {
    if (onProject && onProject.has(e.id)) return { kind: 'ready', word: 'On this project' };
    if (e.adapter === false) return null;
    if (e.connected) return { kind: 'off', word: 'Not on this project' };
    return { kind: 'off', word: 'Not set up' };
  }
  if (e.adapter === false) return null;
  return e.connected ? { kind: 'ready', word: 'Ready' } : { kind: 'off', word: 'Not set up' };
}

const useCasesOf = (e) => (Array.isArray(e && e.useCases) ? e.useCases : []);

/**
 * The pick list as a model.
 *   o = { door: 'project'|'knowledge', query, onProject: Set<id>, pro, machineWord }
 * → { door, query, found: [entry], others: [entry], cross: [entry],
 *     twoSetups: string|null, total, empty }
 *   project door:   found = on this project, or found on this computer;
 *                   others = the rest that work on projects; cross = chat
 *                   apps, listed ONLY when the query names them (m4), and
 *                   opening one sends you to Your brain's door.
 *   knowledge door: found = chat apps; others = agent harnesses already
 *                   connected here (they read your brain too); cross = agent
 *                   harnesses not connected, listed only when the query names
 *                   them, and opening one sends you to Agents' brain's door.
 */
export function pickModel(catalogue, o = {}) {
  const door = o.door === 'knowledge' ? 'knowledge' : 'project';
  const onProject = o.onProject instanceof Set ? o.onProject : new Set();
  const q = str(o.query);
  const all = (Array.isArray(catalogue) ? catalogue : []).filter((e) => e && str(e.id) && str(e.label) && useCasesOf(e).length);
  const hits = all.filter((e) => matchesPick(e, q));
  let found = []; let others = []; let cross = [];
  if (door === 'project') {
    const own = hits.filter((e) => useCasesOf(e).includes('project'));
    found = own.filter((e) => onProject.has(e.id) || e.found === true)
      .sort((a, b) => Number(onProject.has(b.id)) - Number(onProject.has(a.id)));
    others = own.filter((e) => !found.includes(e));
    cross = q ? hits.filter((e) => !useCasesOf(e).includes('project')) : [];
  } else {
    found = hits.filter((e) => useCasesOf(e).length === 1 && useCasesOf(e)[0] === 'knowledge');
    const coders = hits.filter((e) => !found.includes(e) && useCasesOf(e).includes('knowledge') && e.adapter !== false);
    others = coders.filter((e) => e.connected === true);
    cross = q ? coders.filter((e) => e.connected !== true) : [];
  }
  const shownIds = new Set([...found, ...others, ...cross].map((e) => e.id));
  const pair = q ? TWO_SETUPS.find((p) => p.ids.every((id) => shownIds.has(id))) : null;
  const total = found.length + others.length + cross.length;
  return { door, query: q, found, others, cross, twoSetups: pair ? pair.text : null, total, empty: total === 0 };
}

/** One entry as a kit row (it opens the entry's next step). */
function pickRow(e, m, o) {
  const door = m.door;
  const pro = o.pro === true;
  const crossing = m.cross.includes(e);
  const st = crossing ? null : pickState(e, door, o.onProject);
  const runs = runsInWords(e.surfaces, { pro });
  const meta = crossing
    ? (door === 'project' ? 'A chat app: set up in Your brain, no project steps' : 'An agent harness: set up in Agents’ brain')
    : e.adapter === false && str(e.ownSetup) ? [runs, 'its own setup'].filter(Boolean).join(' · ')
      : runs;
  // A connected harness in the chat door's second group is a fact, not a step.
  const opens = !(door === 'knowledge' && m.others.includes(e));
  return row({
    id: 'pick:' + e.id,
    icon: useCasesOf(e).length === 1 && useCasesOf(e)[0] === 'knowledge' ? 'chat' : 'harness',
    title: e.label,
    meta,
    wrap: true,
    status: st ? marker(st.kind, { word: st.word }) : '',
    opens,
  });
}

/** A labelled group of rows, with its count. */
function group(label, rowsHtml, n, id) {
  return '<section class="kit-drawer-sec kit-pick-grp" aria-label="' + esc(label) + '"' + (id ? ' id="' + esc(id) + '"' : '') + '>'
    + '<h3 class="kit-drawer-eyebrow">' + esc(label) + ' ' + count(n) + '</h3>'
    + '<div class="kit-pick-list">' + rowsHtml + '</div></section>';
}

/**
 * The list under the search field, as markup.
 *   o = { pro, onProject: Set, machineWord, othersOpen, otherRowHtml (TRUSTED) }
 */
export function pickListHtml(m, o = {}) {
  const word = str(o.machineWord) || 'computer';
  const out = [];
  const rowOf = (e) => pickRow(e, m, o);
  if (m.empty) {
    out.push('<p class="kit-pick-empty" role="status">' + esc('Nothing The Curator knows matches “' + m.query + '”.')
      + (m.door === 'project' ? ' ' + esc('Pick “Another agent…” below to name it yourself.') : '') + '</p>');
  }
  if (m.door === 'project') {
    if (m.found.length) out.push(group('Found on this ' + word, m.found.map(rowOf).join(''), m.found.length, 'kit-pick-found'));
    if (m.others.length) {
      const head = m.others.slice(0, PICK_FOLD_AFTER);
      const rest = m.others.slice(PICK_FOLD_AFTER);
      // A search shows every match open; with no query the rest fold after three.
      const folded = !m.query && rest.length
        ? renderFoldRow({ key: 'pick-others', label: rest.map((e) => e.label).join(' · '), open: o.othersOpen === true,
          bodyHtml: rest.map(rowOf).join(''), hostClass: 'kit-pick-more' })
        : rest.map(rowOf).join('');
      out.push(group(m.found.length ? 'Others The Curator knows' : 'Agent harnesses The Curator knows', head.map(rowOf).join('') + folded, m.others.length, 'kit-pick-others'));
    }
    if (m.cross.length) out.push(group('Chat apps', m.cross.map(rowOf).join(''), m.cross.length, 'kit-pick-cross'));
  } else {
    if (m.found.length) out.push(group('Chat apps', m.found.map(rowOf).join(''), m.found.length, 'kit-pick-found'));
    if (m.others.length) out.push(group('Agent harnesses connected on this ' + word, m.others.map(rowOf).join(''), m.others.length, 'kit-pick-others'));
    if (m.cross.length) out.push(group('Agent harnesses', m.cross.map(rowOf).join(''), m.cross.length, 'kit-pick-cross'));
  }
  if (m.twoSetups) out.push('<p class="kit-drawer-note kit-pick-two" data-part="two-setups">' + esc(m.twoSetups) + '</p>');
  if (typeof o.otherRowHtml === 'string' && o.otherRowHtml) out.push('<div class="kit-pick-list kit-pick-other">' + o.otherRowHtml + '</div>');
  return out.join('');
}

/** How many rows a search left, said to a screen reader. */
export function pickCountWords(m) {
  if (!m.query) return '';
  return m.total === 0 ? 'No match' : m.total === 1 ? '1 match' : m.total + ' matches';
}

/**
 * The whole pick step: the question, the search field and the list.
 *   o.listHtml lets a caller pass a skeleton while the catalogue loads.
 */
export function pickStepHtml(o = {}) {
  const id = str(o.inputId) || 'kit-pick-q';
  return '<div class="kit-pick" data-part="harness-pick">'
    + '<h3 class="kit-pick-q" id="' + esc(id) + '-label">' + esc(PICK_QUESTION) + '</h3>'
    + '<div class="kit-pick-search">'
    + '<svg class="kit-pick-glass" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>'
    + '<input type="search" class="kit-pick-input" id="' + esc(id) + '" aria-labelledby="' + esc(id) + '-label" aria-describedby="' + esc(id) + '-hint" aria-controls="' + esc(id) + '-list"'
    + ' placeholder="' + esc(PICK_HINT) + '" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(str(o.query)) + '">'
    + '<span class="visually-hidden" id="' + esc(id) + '-hint">' + esc(PICK_HINT) + '</span>'
    + '</div>'
    + '<p class="visually-hidden" id="' + esc(id) + '-count" role="status" aria-live="polite">' + esc(o.countWords || '') + '</p>'
    + '<div class="kit-pick-results" id="' + esc(id) + '-list">' + (typeof o.listHtml === 'string' ? o.listHtml : skeletonRows(4)) + '</div>'
    + (typeof o.footHtml === 'string' ? o.footHtml : '')
    + '</div>';
}

const COUNT_WORDS = ['', 'one', 'both', 'all three', 'all four', 'all five'];

/** "One setup covers all three." — only when the vendor confirms two or more places. */
export function oneSetupLead(surfaces) {
  const n = (Array.isArray(surfaces) ? surfaces : []).filter((s) => s && s.verified === true).length;
  if (n < 2) return '';
  return 'One setup covers ' + (COUNT_WORDS[n] || 'all ' + n) + '.';
}

/**
 * The picked harness's head (mockup m2): where it runs, then "One setup
 * covers all three." with the sentence that names the file, and its ⓘ (the
 * `connect.one-setup` explainer; `o.info === false` leaves it out). A dated
 * vendor note (D9) follows, quietly.
 */
export function chosenHeadHtml(e, o = {}) {
  if (!e || typeof e !== 'object') return '';
  const runs = runsInWords(e.surfaces, { pro: o.pro === true });
  const lead = oneSetupLead(e.surfaces);
  const parts = [];
  if (runs) parts.push('<p class="kit-pick-runs" data-part="runs-in">' + esc(runs) + '</p>');
  if (str(e.oneSetup)) {
    parts.push('<p class="kit-pick-runs" data-part="one-setup">' + (lead ? '<strong>' + esc(lead) + '</strong> ' : '') + esc(e.oneSetup)
      + (o.info === false ? '' : ' ' + infoTip({ id: 'kit-pick-onesetup-info', key: 'connect.one-setup' })) + '</p>');
  }
  if (e.transition && str(e.transition.text)) {
    parts.push('<p class="kit-drawer-note" data-part="vendor-note">' + esc('Note (' + (str(e.transition.date) || 'dated') + '): ' + e.transition.text) + '</p>');
  }
  return parts.length ? '<div class="kit-pick-copy">' + parts.join('') + '</div>' : '';
}

/** What this setup does not cover, and an entry's own separate setup — quiet notes, never steps. */
export function chosenNoteHtml(e) {
  if (!e || typeof e !== 'object') return '';
  const lines = [];
  if (str(e.ownSetup)) lines.push(e.ownSetup);
  for (const l of (Array.isArray(e.outOfReach) ? e.outOfReach : [])) if (str(l)) lines.push('Not covered by this setup: ' + l);
  return lines.map((l) => '<p class="kit-drawer-note" data-part="not-covered">' + esc(l) + '</p>').join('');
}

/** The skeleton the list shows while the catalogue is read (no blank wait). */
export function pickSkeletonHtml() {
  return '<div class="kit-pick-sk" aria-busy="true"><span class="visually-hidden">Looking for agent harnesses on this computer…</span>' + skeletonRows(5) + '</div>';
}
