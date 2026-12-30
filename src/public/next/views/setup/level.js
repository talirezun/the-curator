// views/setup/level.js — THE SETUP PANEL's cards and its narrow form (v4.17.1,
// owner approval A31, pictures 02–09; v4.22.0: in layers, setup-design/06–08).
//
// DOM-FREE: strings only, so scripts/test-setup-left.js renders them in Node.
//
// NARROW, FIRST LEVEL: the head ("Setup · N left", its sentence, the × pinned
// right), this visit's outcome lines (each with Undo), the ONE next card, one
// line for the rest ("1 more · 1 update"), then the same blocks the wide form
// draws (tree.js), and Recent changes last.
// SECOND LEVEL: a real Back button and a title, then that row's page, the same
// one the wide form draws (wide.js, layers.js). Never deeper than 2 (D1).
//
// The card hosts a flow (views/setup/flows/*) inside `.su-flow`, so a press
// inside it goes to the flow; its first press is "Connect…" / "Update…" (the
// kit's `asks`) and the press that writes is "Connect" / "Update".

import { button } from '../../shared/button.js';
import { notSentHtml, onlyHereNetHtml, behindNetHtml } from './net.js';
import { proofSlot } from './proof/model.js';
import { marker, markerShape } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { ROW_CHEVRON } from '../../shared/row.js';
import { allButton, found, searchField, shortOf } from '../../shared/short-list.js';
import { copyLabelHtml, copiedNow } from '../../shared/copy.js';
import { setupHeldWords, TEAM_SETUP, SKILLS_OLDER } from '../../shared/words.js';
import { itemName, leftTitle, leftSentence, namesOf, filesSentence, labelOfHarness, LEVEL_WORDS } from './left.js';
import { liveLine, optionButton, headTools } from './page.js';

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const idOf = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '-');

export const LEVEL_TEXT = Object.freeze({
  close: 'Close Setup',
  back: 'Back',
  fixAll: 'Fix everything on this computer',
  aside: 'You see every change before anything is written.',
  projects: 'Projects',
  agents: 'Agents',
  recent: 'Recent changes',
  checking: 'Checking…',
  commitCopy: 'Copy the request for my agent',
  commitCopied: 'Copied. Now paste it in your agent',
  commitAgain: 'Check again',
  // v4.18.0 (P8b): Remove from this computer (the destructive outline; its confirm is the flow).
  remove: 'Remove from this computer',
});

/** v4.18.0 (P8b): the harnesses Setup can take The Curator out of by itself. */
export const REMOVABLE = Object.freeze(['claude-desktop', 'claude-code', 'antigravity', 'codex', 'opencode']);
const shortName = (t) => String(t || '').replace(/\s*\([^)]*\)\s*$/, '');
/** v4.18.0 (P8b): the Remove card's question, its calm words afterwards, and the custom harness's one line. */
export const REMOVE_TEXT = Object.freeze({
  title: (n) => 'Remove The Curator from ' + n + ' on this computer?',
  after: (n) => 'Nothing on this computer asks about it again. A ' + shortName(n) + ' session that is open now keeps it until you start a new one. Your other computers are not changed.',
  custom: (n) => 'To remove The Curator from ' + n + ', delete the my-curator entry in ' + n + '’s own MCP settings.',
});

/** v4.18.0 (P8b): the ONE Remove control of an agent's item (level 2 only), or ''. */
export function removeButtonHtml(line) {
  if (!line || line.kind !== 'agent' || line.removable !== true || line.removed === true || REMOVABLE.indexOf(line.harness) === -1) return '';
  return button({ kind: 'destructive', size: 'sm', label: LEVEL_TEXT.remove, asks: true, id: 'su-card-2-remove', attrs: { 'data-su-act': 'card-open', 'data-su-value': 'remove:' + line.harness } });
}

/** F35: an agent harness the person does not use here, and the way back. */
export const HIDE_TEXT = Object.freeze({
  act: 'I don’t use this one', title: 'Hidden on this computer', show: 'Show again', none: 'No agent harness is hidden on this computer.',
  note: 'It shows again by itself when you connect it or use it here.', noteMany: 'Each one shows again by itself when you connect it or use it here.',
});
/** The last thing on an agent's page, only where the server allows it (`canHide`: not connected, not used, no task). */
export function hideButtonHtml(line) {
  return line && line.canHide === true ? '<p class="su-hide">' + button({ kind: 'quiet', size: 'sm', label: HIDE_TEXT.act, id: 'su-hide', attrs: { 'data-su-act': 'agent-hide', 'data-su-value': line.harness } }) + '</p>' : '';
}
/** The hidden ones, each with its way back. Both forms. */
export function hiddenHtml(m) {
  const list = m.hiddenAgents || [];
  if (!list.length) return liveLine('su-card-s', HIDE_TEXT.none, 'status');
  return '<ul class="su-list su-list-flat">' + list.map((h) => '<li class="su-fact">' + markerShape('off', 16) + '<span class="su-li-text"><span class="su-li-t">' + esc(h.title) + '</span></span>' +
    button({ kind: 'secondary', size: 'sm', label: HIDE_TEXT.show, id: 'su-show-' + idOf(h.harness), attrs: { 'data-su-act': 'agent-show', 'data-su-value': h.harness, 'aria-label': HIDE_TEXT.show + ': ' + h.title } }) + '</li>').join('') +
    '</ul><p class="su-card-s">' + esc(list.length > 1 ? HIDE_TEXT.noteMany : HIDE_TEXT.note) + '</p>';
}

/** A copy button that answers on itself (D10): both labels in one cell. */
export function copyButton(o) {
  const id = o.id;
  const st = copiedNow(id);
  const b = button({ kind: o.kind || 'secondary', size: o.size || 'md', label: 'X', id, attrs: o.attrs || {} });
  // The pressed tone (kit-copied) is painted by shared/copy.js after each patch (repaintCopied).
  return b.replace('<span>X</span>', copyLabelHtml(o.label, { state: st, icon: icon('copy', { size: 15 }), done: o.done }));
}

/** The head (no ring): title, the sentence + "Checking…" at its end, [Wide panel] [×] pinned right (A33). */
export function levelHead(m, o) {
  const opts = o || {};
  const sentence = leftSentence(m);
  return '<header class="su-head su-head-left">' +
    // B12: "Checking…" sits beside the title, reserved when quiet: an invisible mark at the end of the sentence wrapped onto a line of its own.
    '<div class="su-head-text"><div class="su-title-line"><h2 class="su-title" id="su-title" tabindex="-1">' + esc(opts.wide ? 'Setup' : leftTitle(m)) + '</h2>' +
      '<span class="su-checking' + (opts.checking ? '' : ' is-off') + '" aria-hidden="' + (opts.checking ? 'false' : 'true') + '">' + marker('working', { word: LEVEL_TEXT.checking }) + '</span></div>' +
    '<p class="su-next su-next-line" data-never-pro><span>' + esc(sentence) + '</span></p></div>' +
    headTools({ wide: opts.wide, closeLabel: LEVEL_TEXT.close }) +
  '</header>';
}

/** This visit's outcomes, newest first, each with its Undo (kept until Setup closes). */
export function doneLinesHtml(done) {
  const list = Array.isArray(done) ? done : [];
  return list.map((d) => liveLine('su-done-line',
    markerShape(d.kind === 'error' ? 'error' : d.kind === 'undone' ? 'off' : 'ready', 14) + '<span>' + esc(d.text) + '</span>' +
    (d.runIds && d.runIds.length && d.kind !== 'undone'
      ? button({ kind: 'secondary', size: 'sm', label: 'Undo', icon: 'undo', id: 'su-undo-' + idOf(d.id), attrs: { 'data-su-act': 'undo-done', 'data-su-value': d.id } }) : ''),
    'status', ' data-su-done="' + esc(d.id) + '" data-never-pro') + (d.proof ? proofSlot(d.proof) : '')).join('');
}

/** v4.19.0 (F18): why a press on another project's status left the panel where it is. The wire moves focus onto it, so a screen reader reads it at once. */
export function heldHtml(title) {
  return title ? liveLine('su-line su-held', esc(setupHeldWords(title === 'Setup' ? '' : title)), 'status', ' id="su-held" tabindex="-1" data-never-pro') : '';
}

/** The two presses of the request: copy it (the one main button of a card), and Check again (git is asked, nothing else). `it.about` = one project's key; none: all of them. */
export function commitButtonsHtml(it, size) {
  const about = it.about || '';
  return copyButton({ id: 'su-commit-copy', size, kind: size === 'md' ? 'primary' : 'secondary', label: LEVEL_TEXT.commitCopy, done: LEVEL_TEXT.commitCopied, attrs: { 'data-su-act': 'copy-commit', 'data-su-value': about } }) +
    button({ kind: 'quiet', size, label: LEVEL_TEXT.commitAgain, id: 'su-commit-done', attrs: { 'data-su-act': 'commit-done', 'data-su-value': about } });
}
/**
 * v4.21.1 (P1): a project's own changes to commit or push, as its own card: the request names this folder only.
 *   c = commitOf(m, line.key); `id` 'su-card-2' when nothing else is left for the project, else a card of its own under that.
 */
export function commitCardHtml(c, line, id, here) {
  const it = Object.assign({}, c, { about: line.key });
  return cardHtml({ key: line.key, items: [it], first: it, title: c.title, level: c.level, word: c.word, markKind: c.markKind, verb: c.verb }, { id, here });
}

/**
 * Grey "When you have time" card from GET /api/setup/connect/sent (only-here or newer).
 * No amber, no "Check again", no file name in its visible words.
 */
export function sentCardHtml(it, o) {
  if (!it) return '';
  const opts = o || {};
  const about = opts.about || it.key || '';
  const pic = it.verdict === 'newer' ? behindNetHtml() : onlyHereNetHtml();
  const id = opts.id || ('su-' + idOf(it.key || 'sent'));
  return '<section class="su-nextcard is-later" id="' + esc(id) + '" data-su-card="' + esc(it.key) + '" aria-label="' + esc(it.title) + '">' +
    '<p class="su-card-k">' + marker('update', { word: LEVEL_WORDS.grey }) + '</p>' +
    '<p class="su-card-t">' + esc(it.title) + '</p>' +
    '<p class="su-card-s">' + esc(it.says) + '</p>' +
    pic +
    '<div class="su-card-acts">' + copyButton({ id: id + '-copy', size: 'md', kind: 'secondary', label: LEVEL_TEXT.commitCopy, done: LEVEL_TEXT.commitCopied, attrs: { 'data-su-act': 'copy-sent', 'data-su-value': about } }) + '</div>' +
  '</section>';
}

/** Quiet sentence when /sent answered 'unknown' for one or more projects (no card, no button, no amber). */
export function sentUnknownHtml(sentence) {
  return sentence ? '<p class="su-card-s" data-never-pro>' + esc(sentence) + '</p>' : '';
}

/** What a card says under its title. */
export function cardText(it) {
  if (!it) return '';
  // A section Setup counts (a first run's API key or first domain): its own summary, never
  // another kind's sentence (the e2e-setup gate found "Its agents still work…" on Get started).
  if (it.kind === 'section') return it.detail.replace(/[”.]?$/, (c) => (c === '”' ? '”.' : '.'));
  if (it.kind === 'commit') return it.says;
  if (it.kind === 'agent') {
    if (it.unconfirmed) return unconfirmedText(it);
    if (it.level === 'red' && it.how === 'entry') return 'Its entry in ' + it.title + '’s settings is incomplete, so ' + it.title + ' can’t use your brain.';
    if (it.level === 'red') return 'The last connect did not finish, so ' + it.title + ' can’t use your brain.';
    if (it.group === 'skills' && it.word === 'Update available') return SKILLS_OLDER(it.older);
    if (it.group === 'skills') return it.detail;
    return it.title + ' is on this computer but can’t use your brain yet.';
  }
  if (it.group === 'team-token' || it.kind === 'github') return it.detail;
  if (it.group === 'copy') return it.detail + '. An agent opened in the other folder reads that copy’s instructions. ' + it.sub + '.';
  // v4.19.0 (F19): an old section that can stop an agent: what is wrong, never "its agents still work".
  if (it.stops) return (it.detail || 'An old Curator section can stop an agent from working here').replace(/[.]?$/, '.');
  if (it.team) return 'This project is shared with your team. Choose whether its agent instructions change; leaving it as it is settles it.';
  if (it.adds) {
    // v4.22.0 (C1 F5): the instruction files are fine; what is missing is the line that says which project the folder is.
    if (!it.need && Array.isArray(it.files) && it.files.length && it.files.every((f) => f && f.state === 'current')) return 'This folder isn’t marked as this project yet, so an agent opened in it can’t tell which project it is.';
    // v4.18.0 (P3): the real need first — the file that would change and why.
    if (typeof it.need === 'string' && it.need) { const rest = filesSentence((it.files || []).slice(1).filter((f) => f && f.state !== 'current')); return ((it.plain || it.need + '.') + (rest ? ' ' + rest + '.' : '')).trim(); }
    // True per file (v4.17.1): only the files that lack a section are said to lack one.
    const per = filesSentence(it.files);
    const all = Array.isArray(it.files) && it.files.length && it.files.every((f) => f && f.state === 'no-section');
    if (!per) return 'Its agents don’t know to read The Curator yet: its instruction file has no Curator section.';
    return (all ? 'Its agents don’t know to read The Curator yet: ' : '') + per + '.';
  }
  return 'Its agents still work. The new section is short and never goes out of date: the full instructions come from The Curator at every session.';
}

/** Picture 08: what was tried, what was seen, what is left behind (said truly: `undone`). */
export function unconfirmedText(it) {
  const n = it.title;
  return 'We added The Curator to ' + n + '’s settings, then asked ' + n + ' to show the settings it reads. The Curator wasn’t in them, ' +
    (it.undone ? 'so we took our change back out. Nothing was left behind.' : 'so ' + n + ' can’t use your brain. Our change is still there: Undo in Recent changes takes it back out.');
}
export const REPORT_WORDS = Object.freeze({
  rare: 'This is rare. What happened is written down: copy it and send it to us, so we can find out why.',
  copy: 'Copy what happened',
});

/** Picture 09: an agent Setup cannot connect by itself here — why, the numbered steps, Copy the entry. */
export function manualCardHtml(line, o) {
  const x = o || {};
  const n = line.title;
  const os = x.os || 'this computer';
  const steps = ['Press <b>Copy the entry</b>', 'In ' + esc(n) + ', open its <b>MCP servers</b> settings, paste it in, save',
    'Use it once in a project. This card turns ✓ by itself when ' + esc(n) + ' first asks The Curator something.'];
  return '<section class="su-nextcard" id="su-card-2" data-su-card="' + esc(line.key) + '" aria-label="' + esc(n) + '">' +
    '<p class="su-card-k">' + marker('off', { word: 'Not connected' }) + '</p>' +
    '<p class="su-card-t">' + esc(n + ' can’t be connected automatically yet') + '</p>' +
    '<p class="su-card-s">' + esc(n + ' is on this computer, but on ' + os + ' it has no command we can ask “do you see The Curator?”. We won’t say it is connected until it can be checked.') + '</p>' +
    '<ol class="su-num">' + steps.map((t) => '<li>' + t + '</li>').join('') + '</ol>' +
    '<div class="su-card-acts">' + copyButton({ id: 'su-entry-copy', label: 'Copy the entry', attrs: { 'data-su-act': 'copy-entry', 'data-su-value': line.harness || '' } }) + '</div>' +
  '</section>';
}

/**
 * THE CARD. `card` = nextCard(m) (level 1) or {items:[it], title, …} (level 2).
 *   o.open      the flow on screen belongs to this card: `o.flowHtml` is drawn inside it
 *   o.id        the card's DOM id
 *   o.here      this computer's name (the picture of what is not sent yet)
 *   o.bare      the wide form's card under a branch's parts (wide.js): the parts say the state, so no state
 *               line here, and the sentence only with o.says (a reason or a choice the parts cannot say)
 */
export function cardHtml(card, o) {
  const opts = o || {};
  if (!card) return '';
  const it = card.first || card.items[0];
  const tone = card.level === 'red' ? ' is-broken' : card.level === 'done' ? ' is-done' : '';
  const k = opts.bare ? '' : '<p class="su-card-k">' + marker(card.markKind || 'update', { word: card.word }) + '</p>';
  const own = card.items.filter((i) => !i.team).map((i) => i.title);
  const team = card.items.filter((i) => i.team).map((i) => i.title);
  const text = card.items.length > 1
    ? (card.seen ? 'The same update as ' + card.seen + ', for ' + (own.length === 2 ? 'both' : own.length > 2 ? 'all ' + own.length : 'it') + ' at once. ' : 'The same short section for each of them, in one press. ') +
      (team.length ? namesOf(team) + (team.length === 1 ? ' is' : ' are') + ' shared with your team: the same card asks you about ' + (team.length === 1 ? 'it.' : 'them.') : '')
    : cardText(it);
  let acts;
  if (opts.open && opts.flowHtml !== undefined) {
    acts = '<div class="su-flow su-card-flow" data-su-flow="' + esc(opts.flow || '') + '">' + opts.flowHtml + '</div>';
  } else if (it.unconfirmed) {
    acts = '<p class="su-card-s">' + esc(REPORT_WORDS.rare) + '</p><div class="su-card-acts">' +
      copyButton({ id: (opts.id || 'su-card') + '-report', label: REPORT_WORDS.copy, attrs: { 'data-su-act': 'copy-report', 'data-su-value': it.key } }) + '</div>';
  } else if (it.kind === 'commit') {
    acts = (it.local ? '' : notSentHtml(opts.here)) + '<div class="su-card-acts">' + commitButtonsHtml(it, 'md') + '</div>';
  } else {
    acts = '<div class="su-card-acts">' + button({ kind: 'primary', label: card.verb || 'Update', asks: !it.opens, id: opts.id ? opts.id + '-go' : 'su-card-go',
      attrs: { 'data-su-act': 'card-open', 'data-su-value': card.key } }) + (it.agentsOnly ? button({ kind: 'secondary', size: 'sm', label: 'I only use agents', id: 'su-agents-only', attrs: { 'data-su-act': 'agents-only', 'aria-pressed': 'false' } }) : '') +
      // Nothing on this computer is changed by a GitHub token but the app's own list of connections.
      (it.group === 'team-token' || it.kind === 'github' || it.kind === 'section' ? '' : '<span class="su-card-aside">' + esc(LEVEL_TEXT.aside) + '</span>') + '</div>';
  }
  return '<section class="su-nextcard' + tone + '" id="' + esc(opts.id || 'su-card') + '" data-su-card="' + esc(card.key) + '" aria-label="' + esc(card.title) + '">' + k +
    '<p class="su-card-t">' + esc(it.kind === 'commit' ? it.head : card.title) + '</p>' +
    // Open, a card keeps its sentence only for one project's instructions (03a); an agent's card shows what changes instead.
    ((opts.bare ? !opts.says : opts.open && it.kind !== 'commit' && !(it.kind === 'project' && card.items.length === 1)) ? '' : '<p class="su-card-s">' + esc(text) + '</p>') +
    acts + '</section>';
}

/** "Fix everything on this computer…" — only when one press covers 2 or more. */
export function fixAllLineHtml(m) {
  const n = m && Array.isArray(m.fixAll) ? m.fixAll.length : 0;
  if (n < 2) return '';
  return '<p class="su-fixall">' + button({ kind: 'secondary', size: 'sm', label: LEVEL_TEXT.fixAll, asks: true, id: 'su-fixall', attrs: { 'data-su-act': 'fixall' } }) +
    '<span>' + n + ' of ' + m.items.length + ' · one Undo</span></p>';
}

/** One line that only opens a page: "1 more · 1 update", "Recent changes". */
export const doorLineHtml = (key, title) => optionButton({ cls: 'su-tn su-door', id: 'su-li-' + idOf(key), act: 'open-line', value: key, inner: '<b>' + esc(title) + '</b>' + ROW_CHEVRON });

/** The narrow first level. `x` = { done, card (its HTML; '' when nothing is left: the head above says it), rest (restWords), sentUnknown?, tree (treeHtml), recent }. */
export function levelOneHtml(x) {
  return doneLinesHtml(x.done) + x.card + (x.rest ? doorLineHtml('left', x.rest) : '') + (x.sentUnknown || '') + x.tree + (x.recent ? doorLineHtml('recent', LEVEL_TEXT.recent) : '');
}

/** Level 2's crumb: a real Back button and the page's title. */
export function crumbHtml(title, sign) {
  return '<div class="su-crumb">' + button({ kind: 'secondary', size: 'sm', label: LEVEL_TEXT.back, icon: 'chev', id: 'su-level-back', attrs: { 'data-su-act': 'level-back' } }) +
    '<p class="su-crumb-t">' + (sign || '') + esc(title) + '</p></div>';
}

/**
 * THE NEED A DOOR WAS PRESSED FOR (v4.20.0, F63): first on its branch, in the
 * words it had where it was pressed, with its one fix inside; once that is
 * done, the same card says so plainly. Both forms.
 *   n = { key, title, line, word, markKind, text?, act: {value, verb}, done: {text, runId?, id}|null, settled }
 *   x = { flowHtml?, flow } — the fix's own step while it is open
 */
export function needCardHtml(n, x) {
  const over = !!n.done || n.settled === true;
  const open = !n.done && x && x.flowHtml !== undefined;
  const line = n.line || n.text || '';
  return '<section class="su-nextcard' + (over ? ' is-done' : '') + '" id="su-card-2" data-su-card="' + esc(n.key) + '" data-su-need="' + (over ? 'done' : 'open') + '" aria-labelledby="su-need" data-never-pro>' +
    '<p class="su-card-k">' + (over ? marker('ready', { word: 'Done' }) : marker(n.markKind, { word: n.word })) + '</p>' +
    '<p class="su-card-t" id="su-need" tabindex="-1">' + esc(over && n.ended ? n.ended : n.title) + '</p>' +
    (n.done ? liveLine('su-card-ok', markerShape('ready', 14) + '<span>' + esc(n.done.text) + '</span>', 'status') +
        (n.done.undo ? '<div class="su-card-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Undo', icon: 'undo', id: 'su-undo-' + idOf(n.done.id), attrs: { 'data-su-act': 'undo-done', 'data-su-value': n.done.id } }) + '</div>' : '') + (n.done.proof ? proofSlot(n.done.proof) : '')
      : (over || !line ? '' : '<p class="su-card-s">' + esc(line) + '</p>') +
        (open ? '<div class="su-flow su-card-flow" data-su-flow="' + esc(x.flow || '') + '">' + x.flowHtml + '</div>'
          : '<div class="su-card-acts">' + button({ kind: 'primary', label: n.act.verb, asks: true, id: 'su-card-2-go', attrs: { 'data-su-act': 'need-open', 'data-su-value': n.key } }) + '</div>')) +
    '</section>';
}

/** One item as a card (cardHtml). */
export function cardOf(item, title) {
  return { key: item.key, items: [item], first: item, title: title || itemName(item),
    level: item.level, word: item.word, markKind: item.markKind, verb: item.verb };
}

/** The project of a Team project press ("ticket-search · project.json" until the server names it). Pure. */
export function teamProjectOf(r) {
  const d = r && r.items && r.items[0] ? String(r.items[0].display || '') : '';
  const m = /^([a-z0-9][a-z0-9._-]{0,99}) · project\.json$/i.exec(d);
  return r && typeof r.project === 'string' && r.project ? r.project : m ? m[1] : '';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** When a change was made: "Today, 13:40" · "Yesterday, 09:12" · "19 Dec". '' when not known. Pure. */
export function whenOf(iso, now = Date.now()) {
  const t = new Date(typeof iso === 'string' ? iso : NaN);
  if (Number.isNaN(t.getTime())) return '';
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const ago = Math.round((day(new Date(now)) - day(t)) / 86400000);
  const at = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
  return ago === 0 ? 'Today, ' + at : ago === 1 ? 'Yesterday, ' + at : t.getDate() + ' ' + MONTHS[t.getMonth()];
}
/** One run of Setup, in words: { id, title, sub, when, undone }. Pure. */
function runWords(r, all) {
  // v4.19.0: a press in a Team project is undone by its own route; its Undo is a run of its own that names it.
  const undone = r.undone === true || (r.kind === 'team' && all.some((u) => u && u.kind === 'undo' && u.undoes === r.runId && u.complete === true));
  const what = (r.items || []).filter((i) => i && ['written', 'created', 'removed'].includes(i.outcome)).map((i) => (i.words && i.words.simple) || i.display || 'A change');
  // v4.18.0 (P8b): a Remove is ONE change to the person ("Removed The Curator from Claude Code’s settings").
  const rm = r.kind === 'remove' && Array.isArray(r.harnesses) && r.harnesses[0] ? 'Removed The Curator from ' + labelOfHarness(r.harnesses[0]).replace(/\s*\([^)]*\)\s*$/, '') + '’s settings' : '';
  const where = r.kind === 'team' ? teamProjectOf(r) : '';
  return { id: r.runId, undone, when: whenOf(r.at), title: rm || what[0] || 'Setup changed something here',
    sub: (where ? TEAM_SETUP.recentWhere(where) + ' · ' : '') + (!rm && what.length > 1 ? 'and ' + (what.length - 1) + ' more · ' : '') + (undone ? 'put back' : whenOf(r.at) || 'Undo works for 30 days') };
}
/**
 * What Setup changed lately. `skip`: runs this visit's outcome lines already say, with their own Undo.
 * Short (`all` false, v4.24.0): the newest few, equal ones as one line with their number, and "All n ›"; whole: every
 * run with its own Undo, under a search field once there are many (`find` = what stands in it).
 */
export function recentRowsHtml(runs, skip, o) {
  const x = o || {};
  const every = Array.isArray(runs) ? runs : [];
  const list = every.filter((r) => r && r.kind !== 'undo' && !(skip && skip.has(r.runId))).map((r) => runWords(r, every));
  if (!list.length) return '<p class="su-card-s">Nothing Setup changed on this computer in the last 30 days.</p>';
  const rowHtml = (r, n) => '<li class="su-fact">' + markerShape(r.undone ? 'off' : 'ready', 16) + '<span class="su-li-text"><span class="su-li-t">' + esc(r.title) + '</span><span class="su-li-s">' + esc(n > 1 ? n + ' times' + (r.when ? ' · last ' + r.when.charAt(0).toLowerCase() + r.when.slice(1) : '') : r.sub) + '</span></span>' +
    (n > 1 ? '' : r.undone ? '<span class="su-li-word">Undone</span>' : button({ kind: 'secondary', size: 'sm', label: 'Undo', id: 'su-recent-' + idOf(r.id), attrs: { 'data-su-act': 'undo-run', 'data-su-value': r.id } })) + '</li>';
  const ul = (inner, more) => '<div class="su-list su-list-flat"><ul class="su-list-in">' + inner + '</ul>' + (more || '') + '</div>';
  if (x.all === true) {
    const shown = list.filter((r) => found(r.title + ' ' + r.sub, x.find));
    return (list.length > 8 ? searchField({ id: 'su-find-recent', label: 'Find a change', value: x.find || '', attrs: { 'data-su-filter': 'recent' } }) : '') +
      (shown.length ? ul(shown.map((r) => rowHtml(r, 1)).join('')) : liveLine('su-card-s', 'No change has these words.', 'status'));
  }
  const short = shortOf(list, { keyOf: (r) => (r.undone ? 'undone ' : '') + r.title });
  return ul(short.rows.map((g) => rowHtml(g.item, g.n)).join(''), short.more ? allButton(short.total, { id: 'su-recent-all', what: 'recent changes', attrs: { 'data-su-act': 'open-line', 'data-su-value': 'recent' } }) : '');
}
