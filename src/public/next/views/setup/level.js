// views/setup/level.js — THE SETUP PANEL's two levels (v4.17.1, package UI;
// owner approval A31, pictures 02–09).
//
// DOM-FREE: strings only, so scripts/test-setup-left.js renders them in Node.
//
// LEVEL 1: the head ("Setup · N left", its sentence with "Checking…" at the
// END of it, the × pinned right), this visit's outcome lines (each with
// Undo), the ONE next card (the only control that does anything), "Fix
// everything on this computer…" (only when it covers 2 or more), then the
// Projects lines and the Agents lines — each line only OPENS its card
// (chevron, no button) — and the quieter lines (More, Recent changes).
// LEVEL 2: a real Back button and a title, then that line's own card (the
// same card, the same verb), the Fix-everything preview, Recent changes, or
// one of the other sections. Never deeper than 2 (D1).
//
// The card hosts a flow (views/setup/flows/*) inside `.su-flow`, so a press
// inside it goes to the flow; its first press is "Connect…" / "Update…" (the
// kit's `asks`) and the press that writes is "Connect" / "Update".

import { button } from '../../shared/button.js';
import { marker, markerShape } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { ROW_CHEVRON } from '../../shared/row.js';
import { copyLabelHtml, copiedNow } from '../../shared/copy.js';
import { setupHeldWords, TEAM_SETUP, SKILLS_OLDER } from '../../shared/words.js';
import { LEVEL_WORDS, faceOf, hiddenLine, pageNeedWords, leftTitle, leftSentence, nextCard, namesOf, filesSentence, labelOfHarness } from './left.js';
import { liveLine, optionButton, headTools, targetAttr } from './page.js';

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
  more: 'More, when you need it',
  recent: 'Recent changes',
  recentSub: 'Undo anything Setup changed here, for 30 days',
  checking: 'Checking…',
  commitCopy: 'Copy the request for my agent',
  commitWhere: 'Paste it into Claude Code, or any agent that can use git. This clears by itself once git says it is done.',
  commitDone: 'They’re committed',
  pushDone: 'They’re pushed',
  optional: 'Optional',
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
  return b.replace('<span>X</span>', copyLabelHtml(o.label, { state: st, icon: icon('copy', { size: 15 }) }));
}

/** The head (no ring): title, the sentence + "Checking…" at its end, [Wide panel] [×] pinned right (A33). */
export function levelHead(m, o) {
  const opts = o || {};
  const sentence = opts.sentence || leftSentence(m, { count: !opts.wide });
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
    'status', ' data-su-done="' + esc(d.id) + '" data-never-pro')).join('');
}

/** v4.19.0 (F18): why a press on another project's status left the panel where it is. The wire moves focus onto it, so a screen reader reads it at once. */
export function heldHtml(title) {
  return title ? liveLine('su-line su-held', esc(setupHeldWords(title === 'Setup' ? '' : title)), 'status', ' id="su-held" tabindex="-1" data-never-pro') : '';
}

/** The two presses of a request to commit or push: copy it, and "They’re committed" (git is asked again). `it.about` = one project's key; none: all of them. */
export function commitButtonsHtml(it, size) {
  const about = it.about || '';
  return copyButton({ id: 'su-commit-copy', size, label: LEVEL_TEXT.commitCopy, attrs: { 'data-su-act': 'copy-commit', 'data-su-value': about } }) +
    optionButton({ cls: 'kit-link', id: 'su-commit-done', act: 'commit-done', value: about, extra: ' data-kit-link', inner: esc(it.push ? LEVEL_TEXT.pushDone : LEVEL_TEXT.commitDone) });
}
/**
 * v4.21.1 (P1): a project's own changes to commit or push, as its own card: the request names this folder only.
 *   c = commitOf(m, line.key); `id` 'su-card-2' when nothing else is left for the project, else a card of its own under that.
 */
export function commitCardHtml(c, line, id) {
  const it = Object.assign({}, c, { about: line.key });
  return cardHtml({ key: line.key, items: [it], first: it, title: c.title, level: c.level, word: c.word, markKind: c.markKind, verb: c.verb }, { id });
}

/** What a card says under its title. */
export function cardText(it) {
  if (!it) return '';
  // A section Setup counts (a first run's API key or first domain): its own summary, never
  // another kind's sentence (the e2e-setup gate found "Its agents still work…" on Get started).
  if (it.kind === 'section') return (it.detail || 'Not set up yet').replace(/[.]?$/, '.');
  if (it.kind === 'commit') return it.push ? 'It is committed on this computer but not pushed, so your other computers can’t get it. We copy one request for your agent: it only pushes, and stops to tell you if other work of yours would go along.'
    : 'The Curator never commits. We copy one request for your agent: it looks on GitHub first, because another computer may have sent the same change, then commits and pushes only the files named. Your other changes stay as they are; if it can’t finish safely, it stops and tells you.';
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
    if (typeof it.need === 'string' && it.need) { const rest = filesSentence((it.files || []).slice(1).filter((f) => f && f.state !== 'current')); return (it.need + '.' + (rest ? ' ' + rest + '.' : '')).trim(); }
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
 *   o.counter   "1 of N" (level 1 only)
 *   o.id        the card's DOM id
 *   o.bare      the wide form's card under a branch's parts (wide.js): the parts say the state, so no state
 *               line here, and the sentence only with o.says (a reason or a choice the parts cannot say)
 */
export function cardHtml(card, o) {
  const opts = o || {};
  if (!card) return '';
  const it = card.first || card.items[0];
  const tone = card.level === 'red' ? ' is-broken' : card.level === 'done' ? ' is-done' : '';
  const k = opts.bare ? '' : '<p class="su-card-k">' + marker(card.markKind || 'update', { word: card.word }) +
    (opts.counter ? '<span class="su-card-k-end">' + esc(opts.counter) + '</span>' : '') + '</p>';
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
    acts = '<p class="su-card-ok">' + markerShape('info', 14) + '<span>' + esc(LEVEL_TEXT.commitWhere) + '</span></p>' +
      '<div class="su-card-acts">' + commitButtonsHtml(it, 'md') + '</div>';
  } else {
    acts = '<div class="su-card-acts">' + button({ kind: 'primary', label: card.verb || 'Update', asks: true, id: opts.id ? opts.id + '-go' : 'su-card-go',
      attrs: { 'data-su-act': 'card-open', 'data-su-value': card.key } }) + (opts.remove || '') +
      // Nothing on this computer is changed by a GitHub token but the app's own list of connections.
      (it.group === 'team-token' || it.kind === 'github' ? '' : '<span class="su-card-aside">' + esc(LEVEL_TEXT.aside) + '</span>') + '</div>';
  }
  return '<section class="su-nextcard' + tone + '" id="' + esc(opts.id || 'su-card') + '" data-su-card="' + esc(card.key) + '" aria-label="' + esc(card.title) + '">' + k +
    '<p class="su-card-t">' + esc(card.title) + '</p>' +
    // Open, a card keeps its sentence only for one project's instructions (03a); an agent's card shows what changes instead.
    ((opts.bare ? !opts.says : opts.open && it.kind !== 'commit' && !(it.kind === 'project' && card.items.length === 1)) ? '' : '<p class="su-card-s">' + esc(text) + '</p>') +
    acts + '</section>';
}

/** "Fix everything on this computer…" — only when one press covers 2 or more. */
export function fixAllLineHtml(m) {
  const n = m && Array.isArray(m.fixAll) ? m.fixAll.length : 0;
  if (n < 2) return '';
  return '<p class="su-fixall">' + button({ kind: 'secondary', size: 'sm', label: LEVEL_TEXT.fixAll, asks: true, id: 'su-fixall', attrs: { 'data-su-act': 'fixall' } }) +
    '<span>' + n + ' of ' + m.count + ' · one Undo</span></p>';
}

/** One line: mark · title · quiet sub · one word · chevron; it only OPENS its card. */
export function lineHtml(l) {
  return '<li>' + optionButton({ cls: 'su-li' + (l.dim ? ' is-dim' : ''), id: 'su-li-' + idOf(l.key), act: 'open-line', value: l.key,
    inner: markerShape(faceOf(l).markKind, 16) +
      '<span class="su-li-text"><span class="su-li-t">' + esc(l.title) + '</span>' + (l.sub ? '<span class="su-li-s">' + esc(l.sub) + '</span>' : '') + '</span>' +
      '<span class="su-li-word">' + esc(faceOf(l).word) + '</span>' + ROW_CHEVRON }) + '</li>';
}
export function linesHtml(label, lines) {
  if (!lines || !lines.length) return '';
  return '<section class="su-lines" aria-label="' + esc(label) + '"><h3 class="su-eyebrow">' + esc(label) + '</h3><ul class="su-list">' + lines.map(lineHtml).join('') + '</ul></section>';
}

/** Level 1, whole. `extra` = { done, open (the card key whose flow shows), flowHtml, flow, checking, sections (the other sections' lines) } */
export function levelOneHtml(m, x) {
  const e = x || {};
  const card = nextCard(m, { seen: e.seen });
  const cardOpen = card && e.open === card.key;
  const body = doneLinesHtml(e.done) +
    (card ? cardHtml(card, { id: 'su-card', counter: card.index + ' of ' + card.of, open: cardOpen, flowHtml: cardOpen ? e.flowHtml : undefined, flow: e.flow }) : '') +
    fixAllLineHtml(m) +
    linesHtml(LEVEL_TEXT.projects, m.projects) + linesHtml(LEVEL_TEXT.agents, m.agents.concat(hiddenLine(m) || [])) +
    linesHtml(LEVEL_TEXT.more, (e.sections || []).concat(e.recent ? [{ key: 'recent', title: LEVEL_TEXT.recent, sub: LEVEL_TEXT.recentSub, word: '', markKind: 'off', dim: true }] : []));
  return body;
}

/** Level 2's crumb: a real Back button and the page's title. */
export function crumbHtml(title) {
  return '<div class="su-crumb">' + button({ kind: 'secondary', size: 'sm', label: LEVEL_TEXT.back, icon: 'chev', id: 'su-level-back', attrs: { 'data-su-act': 'level-back' } }) +
    '<p class="su-crumb-t">' + esc(title) + '</p></div>';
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
        (n.done.undo ? '<div class="su-card-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Undo', icon: 'undo', id: 'su-undo-' + idOf(n.done.id), attrs: { 'data-su-act': 'undo-done', 'data-su-value': n.done.id } }) + '</div>' : '')
      : (over || !line ? '' : '<p class="su-card-s">' + esc(line) + '</p>') +
        (open ? '<div class="su-flow su-card-flow" data-su-flow="' + esc(x.flow || '') + '">' + x.flowHtml + '</div>'
          : '<div class="su-card-acts">' + button({ kind: 'primary', label: n.act.verb, asks: true, id: 'su-card-2-go', attrs: { 'data-su-act': 'need-open', 'data-su-value': n.key } }) + '</div>')) +
    '</section>';
}

/** One item as a card (cardHtml). */
export function cardOf(item, title) {
  return { key: item.key, items: [item], first: item, title: title || (item.group === 'team-token' ? item.title + ' · Team project' : item.group === 'copy' ? item.title + ' · project folder' : item.kind === 'project' ? item.title + ' · agent instructions' : item.group === 'skills' ? item.title + ' · Curator skills' : item.unconfirmed ? item.title + ' didn’t confirm the connection' : item.title),
    level: item.level, word: item.word, markKind: item.markKind, verb: item.verb };
}

/** Level 2 for one line: its own card (an item when something is left, else a calm card), then plain facts. */
export function itemPageHtml(line, item, e) {
  const x = e || {};
  const card = item ? cardOf(item) : { key: line.key, items: [{ kind: line.kind, title: line.title }], title: line.title, level: 'done', word: line.word, markKind: line.markKind, verb: line.kind === 'agent' ? 'Connect' : 'Update' };
  const open = x.open === card.key;
  // v4.18.0 (P8b): Remove from this computer — once, on the agent's own item; its preview opens in the same card.
  const rmBtn = removeButtonHtml(line);
  const rmOpen = line.kind === 'agent' && x.open === 'remove:' + line.harness && x.flowHtml !== undefined;
  if (rmOpen) {
    return crumbHtml(line.title) + doneLinesHtml(x.done) +
      '<section class="su-nextcard" id="su-card-2" data-su-card="' + esc(line.key) + '" aria-label="' + esc(line.title) + '">' +
      '<p class="su-card-k">' + marker(line.markKind || 'ready', { word: line.word }) + '</p><p class="su-card-t">' + esc(REMOVE_TEXT.title(line.title)) + '</p>' +
      '<div class="su-flow su-card-flow" data-su-flow="remove">' + x.flowHtml + '</div></section>';
  }
  // A need the person came for stands first. Until it is done, nothing else here asks for a press or says that nothing is left.
  const need = x.need ? needCardHtml(x.need, { flowHtml: open || x.open === x.need.key ? x.flowHtml : undefined, flow: x.flow }) : '';
  // Its changes to commit or push stand under a need, and wait while a pressed one is open (F63).
  const commit = x.commit && !(x.need && !x.need.done) ? x.commit : null;
  const untried = line.kind === 'agent' && !item && line.markKind === 'ready' && !!(x.agent && x.agent.tryIt);
  // Another settings file of this agent's with an old entry of ours (Antigravity has three): said, and what to do.
  const strays = line.kind === 'agent' && x.agent && Array.isArray(x.agent.strays) && x.agent.strays.length ? x.agent.strays.map((t) => '<p class="su-card-s" data-never-pro>' + esc(t) + '</p>').join('') +
    '<div class="su-card-acts">' + copyButton({ id: 'su-entry-copy', label: 'Copy the entry', attrs: { 'data-su-act': 'copy-entry', 'data-su-value': line.harness || '' } }) + '</div>' : '';
  let calm = '';
  if (!item) {
    if (line.word === 'Folder not set') calm = '<p class="su-card-s">' + esc('This project has no folder on this computer, so nothing here needs it. Set its folder if you work on it here.') + '</p>';
    else if (line.removed) calm = '<p class="su-card-s">' + esc(REMOVE_TEXT.after(line.title)) + '</p>';
    // An open step is something to do, whatever the overview says: "Nothing is left" never stands beside it.
    else if (open && x.flowHtml !== undefined) calm = '';
    // v4.22.0 (C1 F4): connected, and it has not asked The Curator anything since: the one thing left is the person's.
    else if (untried) calm = '<p class="su-card-s">' + esc(x.agent.tryIt.text + ' This turns ✓ by itself when it first asks.') + '</p>';
    else calm = '<p class="su-card-s">' + esc(line.page ? pageNeedWords(line.page) + '. Its page has the way forward; nothing is left to set up here.' : 'Nothing is left to set up for ' + line.title + ' on this computer.') + '</p>' +
      (line.kind === 'agent' && !rmBtn && line.markKind === 'ready' && REMOVABLE.indexOf(line.harness) === -1 ? '<p class="su-card-s">' + esc(REMOVE_TEXT.custom(line.title)) + '</p>' : '');
  }
  const calmCard = !item && line.manual && !(open && x.flowHtml !== undefined) ? manualCardHtml(line, { os: x.os }) : !item ? '<section class="su-nextcard is-done" id="su-card-2" data-su-card="' + esc(line.key) + '" aria-label="' + esc(line.title) + '">' +
    '<p class="su-card-k">' + (untried ? marker('waiting', { word: 'Waiting' }) : marker(faceOf(line).markKind, { word: faceOf(line).word })) + '</p><p class="su-card-t">' + esc(line.title) + '</p>' + calm + strays +
    (open && x.flowHtml !== undefined ? '<div class="su-flow su-card-flow" data-su-flow="' + esc(x.flow || '') + '">' + x.flowHtml + '</div>'
      : line.word === 'Folder not set' ? '<div class="su-card-acts">' + button({ kind: 'secondary', label: 'Set the folder', asks: true, id: 'su-card-2-go', attrs: { 'data-su-act': 'card-open', 'data-su-value': line.key } }) + '</div>'
        : rmBtn ? '<div class="su-card-acts">' + rmBtn + '<span class="su-card-aside">' + esc(LEVEL_TEXT.aside) + '</span></div>' : '') +
    '</section>' : cardHtml(card, { id: 'su-card-2', open, flowHtml: open ? x.flowHtml : undefined, flow: x.flow, remove: open ? '' : rmBtn }) + strays;
  const facts = Array.isArray(x.facts) && x.facts.length ? '<h3 class="su-eyebrow">' + esc(line.title + ' on this computer') + '</h3><ul class="su-list su-list-flat">' + x.facts.map((f) =>
    '<li class="su-fact">' + markerShape(f.kind || 'ready', 16) + '<span class="su-li-text"><span class="su-li-t">' + esc(f.title) + '</span>' + (f.sub ? '<span class="su-li-s">' + esc(f.sub) + '</span>' : '') + '</span><span class="su-li-word">' + esc(f.word || '') + '</span></li>').join('') + '</ul>' : '';
  // v4.18.0 (picture 02a): the project's optional lines ("Orchestrate this project · Off ›"), each only OPENS its flow.
  const optional = Array.isArray(x.optional) && x.optional.length ? linesHtml(LEVEL_TEXT.optional, x.optional) : '';
  const alone = commit && !need && !item && !line.page && !(open && x.flowHtml !== undefined);
  const card2 = (need ? need + (x.need.done && item && !x.settling ? cardHtml(card, { id: 'su-card', open: false }) : '') : alone ? '' : calmCard) +
    (commit ? commitCardHtml(commit, line, alone ? 'su-card-2' : 'su-card-commit') : '');
  return crumbHtml(line.title) + doneLinesHtml(x.done) + card2 + facts + optional + hideButtonHtml(line);
}

/** The project of a Team project press ("ticket-search · project.json" until the server names it). Pure. */
export function teamProjectOf(r) {
  const d = r && r.items && r.items[0] ? String(r.items[0].display || '') : '';
  const m = /^([a-z0-9][a-z0-9._-]{0,99}) · project\.json$/i.exec(d);
  return r && typeof r.project === 'string' && r.project ? r.project : m ? m[1] : '';
}

/** Level 2: Recent changes (this computer's Setup runs, 30 days), each with Undo. */
export function recentPageHtml(runs, done) {
  return crumbHtml(LEVEL_TEXT.recent) + doneLinesHtml(done) + recentRowsHtml(runs);
}
/** The runs as rows. `skip`: runs this visit's outcome lines already say, with their own Undo (the wide form shows both together). */
export function recentRowsHtml(runs, skip) {
  const all = Array.isArray(runs) ? runs : [];
  // v4.19.0: a press in a Team project is undone by its own route; its Undo is a run of its own that names it.
  const putBack = (r) => r.undone === true || (r.kind === 'team' && all.some((u) => u && u.kind === 'undo' && u.undoes === r.runId && u.complete === true));
  const list = all.filter((r) => r && r.kind !== 'undo' && !(skip && skip.has(r.runId)));
  return list.length ? '<ul class="su-list su-list-flat">' + list.map((r) => {
    const what = (r.items || []).filter((i) => i && ['written', 'created', 'removed'].includes(i.outcome)).map((i) => (i.words && i.words.simple) || i.display || 'A change');
    // v4.18.0 (P8b): a Remove is ONE change to the person ("Removed The Curator from Claude Code’s settings").
    const rm = r.kind === 'remove' && Array.isArray(r.harnesses) && r.harnesses[0] ? 'Removed The Curator from ' + labelOfHarness(r.harnesses[0]).replace(/\s*\([^)]*\)\s*$/, '') + '’s settings' : '';
    const title = rm || what[0] || 'Setup changed something here';
    const undone = putBack(r);
    const where = r.kind === 'team' ? teamProjectOf(r) : '';
    const sub = (where ? TEAM_SETUP.recentWhere(where) + ' · ' : '') + (!rm && what.length > 1 ? 'and ' + (what.length - 1) + ' more · ' : '') + (undone ? 'put back' : 'Undo works for 30 days');
    return '<li class="su-fact">' + markerShape(undone ? 'off' : 'ready', 16) + '<span class="su-li-text"><span class="su-li-t">' + esc(title) + '</span><span class="su-li-s">' + esc(sub) + '</span></span>' +
      (undone ? '<span class="su-li-word">Undone</span>' : button({ kind: 'secondary', size: 'sm', label: 'Undo', icon: 'undo', id: 'su-recent-' + idOf(r.runId), attrs: { 'data-su-act': 'undo-run', 'data-su-value': r.runId } })) + '</li>';
  }).join('') + '</ul>' : '<p class="su-card-s">Nothing Setup changed on this computer in the last 30 days.</p>';
}

export { LEVEL_WORDS };
