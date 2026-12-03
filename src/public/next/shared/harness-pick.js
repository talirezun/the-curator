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
import { count, tag } from './labels.js';
import { renderFoldRow } from './section.js';
import { skeletonRows } from './skeleton.js';
import { infoTip, linkButton } from './button.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

/** The question, the field's hint, and how many "others" show before a fold. */
export const PICK_QUESTION = 'Which do you use?';
export const PICK_HINT = 'An app, an editor or a command: “VS Code”, “ChatGPT”, “claude”…';
/** v4.11.2 (screen c1): the chat door's hint — it lists apps, not editors or commands. */
export const CHAT_PICK_HINT = 'An app or a name: “Claude”, “ChatGPT”…';
export const PICK_FOLD_AFTER = 3;
/** The two doors' names (one name per thing). */
export const AGENT_DOOR = 'Connect an agent harness';
export const CHAT_DOOR = 'Connect a chat app';
/** Each door's ONE quiet line to the other (v4.11.1, B; pictures c1, c2). */
export const CROSS_TO_AGENT = 'Working on a project with an agent harness?';
export const CROSS_TO_CHAT = 'Only want to ask your notes from the Claude app?';

/**
 * THE REAL TWO-SETUP CASES a search can bring up side by side (D1). When the
 * query matches both entries of a pair, ONE sentence says why there are two.
 * v4.11.1 (B, gate-3 #2): the Claude app / Claude Code pair is no longer a
 * paragraph in the body — it is those two rows' ⓘ (`connect.claude-app`,
 * shared/explainers.js), so the list stays a list.
 */
export const TWO_SETUPS = Object.freeze([
  Object.freeze({
    ids: Object.freeze(['gemini-cli', 'gemini-jetbrains']),
    text: 'Two setups: Gemini CLI and Gemini Code Assist in VS Code share ~/.gemini/settings.json, while Gemini Code Assist in JetBrains keeps its own mcp.json in the IDE’s configuration folder.',
  }),
]);

/**
 * Each door's ONE quiet line to the other door (v4.11.1, B): the question,
 * then a link that goes. `door` is the door the line is IN.
 */
export function crossLineHtml(door) {
  const chat = door === 'knowledge';
  return '<p class="kit-pick-cross-link" data-part="cross-door">' + esc(chat ? CROSS_TO_AGENT : CROSS_TO_CHAT) + ' '
    + linkButton({ label: chat ? AGENT_DOOR : CHAT_DOOR, attrs: chat ? { 'data-cc-act': 'agent-door' } : { 'data-prj-connect': 'chat-door' } }) + '</p>';
}

/**
 * After a pick (v4.11.1, B): step 1 is ✓ with the name, and this ONE quiet
 * "Change" goes back to the list. `door` is the door the line is IN.
 */
export function changeLineHtml(door) {
  const chat = door === 'knowledge';
  return '<p class="kit-pick-change">' + linkButton({ label: 'Change',
    attrs: chat ? { 'data-cc-act': 'change', 'aria-label': 'Change the chat app' } : { 'data-prj-connect': 'back', 'aria-label': 'Change the agent harness' } }) + '</p>';
}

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

/** The rows whose ⓘ tells the Claude app and Claude Code apart (v4.11.1, B). */
export const CLAUDE_PAIR = Object.freeze(['claude-code', 'claude-desktop']);
/** The word for an entry connected only through ANOTHER product's file (owner, 2026-12-03). */
export const APP_ONLY_WORD = 'Connected in the Claude app only';
/** The tag on the first row that needs you (v4.11.1, B): exactly one per list. */
export const START_HERE = 'Start here';

/**
 * An entry's state in a door's list: a marker kind and word, or null (no state to show).
 *   states  Map<id, {kind, word}> — a harness ON this project says its
 *           Projects state (harnessState: "Instructions old", "Resumes", …),
 *           the same words as Next session (v4.11.1, B).
 * NEVER one product's file for another (owner bug, 2026-12-03): `connected`
 * is the entry's OWN file; `appOnly` (Claude Code named only in the Claude
 * app's file) reads "Connected in the Claude app only", a state that is off.
 */
export function pickState(e, door, onProject, states) {
  if (door === 'project') {
    const own = states instanceof Map ? states.get(e.id) : null;
    if (own && own.kind) return { kind: own.kind, word: own.word };
    if (onProject && onProject.has(e.id)) return { kind: 'ready', word: 'On this project' };
    if (e.adapter === false) return null;
    // v4.11.2 (audit A1, A2): its own entry is there but does not work.
    if (e.needsFix) return { kind: 'needs-you', word: 'Needs you' };
    if (e.connected) return { kind: 'off', word: 'Not on this project' };
    if (e.appOnly === true) return { kind: 'off', word: APP_ONLY_WORD };
    return { kind: 'off', word: 'Not set up' };
  }
  if (e.adapter === false) return null;
  if (e.needsFix) return { kind: 'needs-you', word: 'Needs you' };
  if (e.connected) return { kind: 'ready', word: 'Ready' };
  return { kind: 'off', word: e.appOnly === true ? APP_ONLY_WORD : 'Not set up' };
}

const useCasesOf = (e) => (Array.isArray(e && e.useCases) ? e.useCases : []);

/**
 * The pick list as a model.
 *   o = { door: 'project'|'knowledge', query, onProject: Set<id>, pro, machineWord,
 *         states: Map<id,{kind,word}>, needOrder: [id] }
 *   v4.11.1 (B): in the project door the rows that NEED YOU come first, in
 *   Next session's order (`needOrder`: projects/model.js needOrderIds, the
 *   order its needs-you band names them — never a second order), then the
 *   ready ones, then the rest; `startHere` is the first needs-you row's id.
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
  const states = o.states instanceof Map ? o.states : null;
  const order = Array.isArray(o.needOrder) ? o.needOrder : [];
  const kindOf = (e) => { const st = pickState(e, door, onProject, states); return st ? st.kind : null; };
  if (door === 'project') {
    const own = hits.filter((e) => useCasesOf(e).includes('project'));
    // needs you (Next session's order) → on this project → found here.
    const rank = (e) => {
      if (kindOf(e) === 'needs-you') { const i = order.indexOf(e.id); return i === -1 ? order.length : i; }
      return order.length + 1 + (onProject.has(e.id) ? 0 : 1);
    };
    found = own.filter((e) => onProject.has(e.id) || e.found === true)
      .map((e, i) => [e, i]).sort((a, b) => (rank(a[0]) - rank(b[0])) || (a[1] - b[1])).map((x) => x[0]);
    others = own.filter((e) => !found.includes(e));
    cross = q ? hits.filter((e) => !useCasesOf(e).includes('project')) : [];
  } else {
    found = hits.filter((e) => useCasesOf(e).length === 1 && useCasesOf(e)[0] === 'knowledge');
    // v4.11.2 (screen compare E4, picture c1): the chat door lists chat apps
    // only — no agent-harness group. A harness appears only when a search
    // names it, and opening it goes to the agent door.
    const coders = hits.filter((e) => !found.includes(e) && useCasesOf(e).includes('knowledge') && e.adapter !== false);
    others = [];
    cross = q ? coders : [];
  }
  const shownIds = new Set([...found, ...others, ...cross].map((e) => e.id));
  const pair = q ? TWO_SETUPS.find((p) => p.ids.every((id) => shownIds.has(id))) : null;
  const total = found.length + others.length + cross.length;
  const first = found.concat(others).find((e) => kindOf(e) === 'needs-you');
  return { door, query: q, found, others, cross, twoSetups: pair ? pair.text : null, total, empty: total === 0,
    states, startHere: first ? first.id : null };
}

/** One entry as a kit row (it opens the entry's next step). */
function pickRow(e, m, o) {
  const door = m.door;
  const pro = o.pro === true;
  const crossing = m.cross.includes(e);
  const st = crossing ? null : pickState(e, door, o.onProject, m.states);
  const runs = runsInWords(e.surfaces, { pro });
  // v4.11.2 (audit A1, A2): a broken own entry says WHY on its row (Setup's words).
  const fixWhy = !crossing && st && st.kind === 'needs-you' && e.needsFix && str(e.needsFix.word)
    ? str(e.needsFix.word).charAt(0).toUpperCase() + str(e.needsFix.word).slice(1) : '';
  // v4.11.2 fix round (audit M5): a working entry in a file with comments or
  // trailing commas, for an app whose tolerance is unverified — one neutral line.
  const note = !crossing && !fixWhy && e.note && str(e.note.text) ? str(e.note.text) : '';
  const meta = crossing
    ? (door === 'project' ? 'A chat app: set up in Your brain, no project steps' : 'An agent harness: set up in Agents’ brain')
    : fixWhy ? fixWhy
    : note ? note
      : e.adapter === false && str(e.ownSetup) ? [runs, 'its own setup'].filter(Boolean).join(' · ')
        : runs;
  // A connected harness in the chat door's second group is a fact, not a step.
  const opens = !(door === 'knowledge' && m.others.includes(e));
  // "Start here" (v4.11.1, B): the first row that needs you, and only it.
  const start = !crossing && m.startHere === e.id;
  // The Claude app / Claude Code ⓘ (the paragraph that was in the body).
  const tip = CLAUDE_PAIR.includes(e.id)
    ? infoTip({ id: 'kit-pick-tip-' + e.id.replace(/[^A-Za-z0-9_-]/g, '-'), key: 'connect.claude-app' }) : '';
  return row({
    id: 'pick:' + e.id,
    icon: useCasesOf(e).length === 1 && useCasesOf(e)[0] === 'knowledge' ? 'chat' : 'harness',
    title: e.label,
    meta,
    metaHtml: start ? tag({ label: START_HERE }) + (meta ? '<span class="kit-pick-meta">' + esc(meta) + '</span>' : '') : undefined,
    wrap: true,
    status: tip + (st ? marker(st.kind, { word: st.word }) : ''),
    opens,
  });
}

/**
 * The fold row's ONE line (v4.11.2, screen compare E3): "10 more · OpenCode,
 * Gemini CLI, Cline…" — a count, then the first names on one line that cuts
 * with an ellipsis; opened, the fold lists normal rows. Never a bare run-on
 * list of every name.
 */
export const PICK_MORE_NAMES = 5;
export function moreLabelHtml(rest) {
  const names = rest.slice(0, PICK_MORE_NAMES).map((e) => str(e.label)).filter(Boolean);
  const cut = rest.length > PICK_MORE_NAMES;
  return '<span class="kit-pick-more-n">' + esc(rest.length + ' more') + '</span>'
    + (names.length ? '<span class="kit-pick-more-names">' + esc(names.join(', ') + (cut ? '…' : '')) + '</span>' : '');
}

/** The chat door's "Others" row (v4.11.2, E4): an app The Curator does not list. */
export const CHAT_OTHER_ID = 'other-app';
export const CHAT_OTHER_TITLE = 'Another app that can use add-ons (MCP)';
export const CHAT_OTHER_META = 'You paste the setup text into it';

/** A labelled group of rows; its count only when it is more than 1 (v4.11.1, B). */
function group(label, rowsHtml, n, id) {
  return '<section class="kit-drawer-sec kit-pick-grp" aria-label="' + esc(label) + '"' + (id ? ' id="' + esc(id) + '"' : '') + '>'
    + '<h3 class="kit-drawer-eyebrow">' + esc(label) + (n > 1 ? ' ' + count(n) : '') + '</h3>'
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
        ? renderFoldRow({ key: 'pick-others', labelHtml: moreLabelHtml(rest), open: o.othersOpen === true,
          bodyHtml: rest.map(rowOf).join(''), hostClass: 'kit-pick-more cur-fold-row' })
        : rest.map(rowOf).join('');
      out.push(group(m.found.length ? 'Others The Curator knows' : 'Agent harnesses The Curator knows', head.map(rowOf).join('') + folded, m.others.length, 'kit-pick-others'));
    }
    if (m.cross.length) out.push(group('Chat apps', m.cross.map(rowOf).join(''), m.cross.length, 'kit-pick-cross'));
  } else {
    if (m.found.length) out.push(group('Chat apps', m.found.map(rowOf).join(''), m.found.length, 'kit-pick-found'));
    if (m.cross.length) out.push(group('Agent harnesses', m.cross.map(rowOf).join(''), m.cross.length, 'kit-pick-cross'));
    // v4.11.2 (E4, picture c1): any other app that takes an MCP add-on.
    out.push(group('Others', row({ id: 'pick:' + CHAT_OTHER_ID, icon: 'chat', title: CHAT_OTHER_TITLE, meta: CHAT_OTHER_META, wrap: true, opens: true }), 1, 'kit-pick-other-app'));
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
  const hint = o.door === 'knowledge' ? CHAT_PICK_HINT : PICK_HINT;
  return '<div class="kit-pick" data-part="harness-pick">'
    + '<h3 class="kit-pick-q" id="' + esc(id) + '-label">' + esc(PICK_QUESTION) + '</h3>'
    + '<div class="kit-pick-search">'
    + '<svg class="kit-pick-glass" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>'
    + '<input type="search" class="kit-pick-input" id="' + esc(id) + '" aria-labelledby="' + esc(id) + '-label" aria-describedby="' + esc(id) + '-hint" aria-controls="' + esc(id) + '-list"'
    + ' placeholder="' + esc(hint) + '" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(str(o.query)) + '">'
    + '<span class="visually-hidden" id="' + esc(id) + '-hint">' + esc(hint) + '</span>'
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
