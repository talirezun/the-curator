// views/home/page.js — HOME's markup from the kit (v4.23.0; pictures 1 and 2 of the owner's yes).
//
// DOM-FREE: returns strings, so the suites render it in Node. Default Home, in this order: what
// needs you (the groups, order, count and words are views/home/model.js's; only the drawing is
// here), the box to ask, three ways to carry on, what can wait, one quiet line. Pro draws its own
// page (views/home/work/page.js) and gets the needs from needsHtml() below: one drawing of them.
// Nothing is folded; a warning, a cost or an outcome is on both.

import { button } from '../../shared/button.js';
import { mapDoorHtml } from '../../shared/map-door.js';
import { markerShape } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { brainTile } from '../../shared/brains.js';
import { objectPage } from '../../shared/object-page.js';
import { quietLine } from '../../shared/bands.js';
import { identitySlotClass } from '../../shared/sidebar.js';
import { skeletonRows } from '../../shared/skeleton.js';
import { fmtCount } from '../../shared/format.js';
import { CHECK_AGAIN } from '../../shared/verbs.js';
import { setupDoor, needSaid } from '../projects/doors.js';
import { whereWords } from '../../shared/words.js';
import { BRAIN_NAMES, needsCount, homeClearLine, NOT_NOW, LEVEL_TITLES, askerOf, unreadLine } from './model.js';
import { CITES_MAX } from './carry.js';
import { firstHost, needsBeside } from './first/page.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const attrText = (a) => Object.entries(a).map(([k, v]) => ' ' + k + '="' + esc(v) + '"').join('');

// ── What needs you ─────────────────────────────────────────────────────────
/** One needs-you row's button: its kind decides the press; the first is primary. */
function fixButton(it) {
  const f = it.fix;
  // v4.17.0 (A8, s05b): a door into Setup — secondary sm, one per need.
  if (f.kind === 'door') return setupDoor(f.door, { label: f.label, id: 'hm-fix-' + String(it.key).replace(/[^A-Za-z0-9_-]/g, '-'), attrs: needSaid(it.title) });
  // v4.19.0: a Team project's row (`page`) opens the project's Tasks tab like a tasks row: at the task, the role offer or the change it names.
  const attrs = { 'data-hm-act': f.kind === 'page' ? 'tasks' : f.kind, 'data-hm-key': it.key };
  if (f.kind === 'models' && f.once) attrs['data-hm-once'] = f.once;
  if (f.kind === 'send' || f.kind === 'review') attrs['data-hm-target'] = String(f.target);
  if (f.kind === 'open' || f.kind === 'fix-next' || f.kind === 'tasks' || f.kind === 'page' || f.kind === 'last' || f.kind === 'plan') { attrs['data-hm-domain'] = f.target.domain; attrs['data-hm-project'] = f.target.project; }
  if (f.kind === 'last' && f.target.stream && f.target.machine) { attrs['data-hm-stream'] = f.target.stream; attrs['data-hm-machine'] = f.target.machine; if (f.target.at) attrs['data-hm-at'] = f.target.at; }
  if (f.kind === 'plan') attrs['data-hm-target'] = f.target.sha;
  // v4.18.0: Review… opens the project's Tasks tab at the task that waits.
  if ((f.kind === 'tasks' || f.kind === 'page') && f.target.task) attrs['data-hm-task'] = f.target.task;
  if (f.kind === 'page' && f.target.plan) attrs['data-hm-plan'] = '1';
  if (f.kind === 'page' && f.target.held) attrs['data-hm-held'] = f.target.held;
  return button({ kind: it.primary ? 'primary' : 'secondary', size: 'sm', label: f.label, paid: f.kind === 'send' && f.paid ? f.paid : undefined,
    id: 'hm-fix-' + String(it.key).replace(/[^A-Za-z0-9_-]/g, '-'), attrs });
}

/** v4.13.0 (N-8): "Not now · back in 3 days" — a quiet press on a SNOOZABLE
 *  row only (the model decides; a Backup need, a send, a failure never). */
function notNowButton(it) {
  if (!it.snoozable) return '';
  return button({ kind: 'quiet', size: 'sm', label: NOT_NOW, icon: 'clock',
    id: 'hm-snooze-' + String(it.key).replace(/[^A-Za-z0-9_-]/g, '-'), attrs: { 'data-hm-act': 'snooze', 'data-hm-key': it.key } });
}

/** The snoozed line under the list: "2 snoozed · back Tue 8 Dec  ‹what›  Show".
 *  Snoozed needs leave the ◆ counts but stay visible (N-8), in both modes. */
export function snoozedLineHtml(line) {
  if (!line) return '';
  return '<p class="hm-snoozed" data-hm-snoozed="' + line.count + '" data-never-pro>' + icon('clock', { size: 14 })
    + '<span class="hm-snoozed-count">' + esc(line.words) + '</span>'
    + (line.what ? '<span class="hm-snoozed-what">' + esc(line.what) + '</span>' : '')
    + '<button type="button" class="kit-link hm-snoozed-show" id="hm-snoozed-show" data-hm-act="snoozed-show">Show</button></p>';
}


/** What a row is about, as its icon. */
function needIcon(it) {
  const key = String(it.key || '');
  if (it.brain === 'cloud') return 'phone';
  if (it.brain === 'backup' || (it.fix && it.fix.kind === 'back-up-now')) return key === 'backup:token-refused' ? 'key' : 'sync';
  if (it.brain === 'models') return 'spark';
  if (it.brain === 'team') return 'team';
  if (it.brain === 'you') return 'you';
  if (/^left:github:/.test(key)) return 'key';
  if (it.brain === 'setup') return 'key';
  if (/^left:harness:/.test(key) || (it.snoozeWord && !/^left:/.test(key))) return 'harness';
  return 'project';
}

/** An agent's question stands large, in its own words; who asks and about which task beside it, as far as known. */
function questionHtml(it, asker) {
  return '<span class="hm-need-over"><span class="hm-need-title">' + esc(it.title) + '</span>' + (asker && asker.title ? ' · ' + esc(asker.title) : '') + '</span>' +
    '<span class="hm-need-q">“' + esc(it.ask.q) + '”</span>' +
    '<span class="hm-need-detail">' + esc([(asker ? asker.label + (asker.where ? ' ' + whereWords(asker.where) : '') : it.ask.id) + ' asks you', it.ask.also].filter(Boolean).join(' · ')) + '</span>';
}

/**
 * v4.17.1 (A31; C1–C6): the needs in THREE levels — red "An agent can't
 * work", amber "Needs you", grey "When you have time". One row per project or
 * agent, one press per row. Each level's count is said once, in its head.
 */
const LEVEL_STATE = Object.freeze({ red: 'error', amber: 'needs-you', grey: 'update' });
function levelRowHtml(it, lv, o) {
  const asker = it.ask ? askerOf(it, o.presence) : null;
  const tile = asker ? '<span class="hm-mono" aria-hidden="true">' + esc(asker.mono) + '</span>' : '<span class="hm-need-ic" aria-hidden="true">' + icon(needIcon(it), { size: 16 }) + '</span>';
  return '<li class="hm-need' + (it.ask ? ' is-question' : '') + '" data-state="' + (it.quiet ? 'off' : LEVEL_STATE[lv]) + '" data-level="' + lv + '" data-brain="' + esc(it.brain) + '" data-need="' + esc(it.key) + '"' +
    (it.setup ? ' data-opens-setup="1"' : '') + (it.snoozable ? ' data-snoozable="1"' : '') + '>' + tile +
    '<span class="hm-need-text">' + (it.ask ? questionHtml(it, asker) : '<span class="hm-need-title">' + esc(it.title) + '</span>' +
      (it.detail ? '<span class="hm-need-detail">' + esc(it.detail) + '</span>' : '')) + '</span>' +
    '<span class="hm-need-fix">' + fixButton({ ...it, primary: o.first === it }) + notNowButton(it) + '</span></li>';
}
/** The groups of `only` that have rows. `o.presence` names who asks (presenceModel). */
export function levelsHtml(levels, only = ['red', 'amber', 'grey'], o = {}) {
  const lv = levels || {};
  const rowsOf = (k) => (Array.isArray(lv[k]) ? lv[k] : []);
  // The page's first need has the filled button. A door into Setup never has: one face everywhere (DESIGN.md).
  const first = rowsOf('red')[0] || rowsOf('amber')[0] || null;
  return only.map((k) => {
    const rows = rowsOf(k);
    if (!rows.length) return '';
    // M8: a quiet row ("Not yet") is said, never counted.
    const n = k === 'grey' ? rows.length : needsCount(rows);
    const cnt = n ? '<span class="hm-lvl-count" data-level="' + k + '">' + markerShape(LEVEL_STATE[k], 10) + fmtCount(n) + '</span>' : '';
    return '<section class="hm-needs hm-lvl hm-lvl-' + k + '" data-level="' + k + '" data-state="' + LEVEL_STATE[k] + '" aria-label="' + esc(LEVEL_TITLES[k]) + '">' +
      '<h2 class="hm-sec-head">' + esc(LEVEL_TITLES[k]) + ' ' + cnt + '</h2>' +
      '<ul class="hm-needs-list">' + rows.map((it) => levelRowHtml(it, k, { ...o, first })).join('') + '</ul></section>';
  }).join('');
}

/** The snoozed drawer's body (Show): each snoozed need, its day, Show again. */
export function snoozedDrawerBody(list, fmtDay) {
  const rows = (Array.isArray(list) ? list : []).map((it) => '<li class="hm-need hm-need-snoozed" data-state="off" data-brain="' + esc(it.brain) + '" data-need="' + esc(it.key) + '">' + brainTile(it.brain) +
    '<span class="hm-need-text"><span class="hm-need-title">' + esc(it.title) + '</span>' +
      '<span class="hm-need-detail">' + esc(BRAIN_NAMES[it.brain]) + ' · back ' + esc(fmtDay(it.until) || 'later') + '</span></span>' +
    '<span class="hm-need-fix">' + button({ kind: 'secondary', size: 'sm', label: 'Show again', id: 'hm-unsnooze-' + String(it.key).replace(/[^A-Za-z0-9_-]/g, '-'),
      attrs: { 'data-hm-unsnooze': it.snoozeKey } }) + '</span></li>').join('');
  return '<p class="kit-drawer-lede">Out of the ◆ count on this computer until the day shown — sooner if they change.</p>'
    + '<ul class="hm-needs-list hm-snoozed-list">' + rows + '</ul>';
}

/** Red and amber, or the clear line, or the place they take while they are read; then what could not be read. */
function nowHtml(m) {
  if (m.loading) return '<section class="hm-needs" aria-busy="true"><h2 class="hm-sec-head">Needs you</h2><div class="hm-sk">' + skeletonRows(1) + '<span class="visually-hidden">Reading what needs you…</span></div></section>';
  const lv = m.levels || {};
  const any = ['red', 'amber', 'grey'].some((k) => Array.isArray(lv[k]) && lv[k].length);
  // Reaudit N1: never a ✓ over sources the app has not read.
  const cl = any ? null : homeClearLine(m.unchecked, m.missing);
  const kind = cl && (cl.kind === 'none' ? 'off' : cl.kind);
  return (cl ? '<p class="hm-clear" data-hm-clear="' + cl.kind + '"><span class="kit-mk kit-mk-' + kind + '" data-state="' + kind + '">' + markerShape(kind) + '<span class="kit-mk-word">' + esc(cl.word) + '</span></span></p>'
    : levelsHtml(lv, ['red', 'amber'], { presence: m.presence }))
    + (Array.isArray(m.missing) && m.missing.length
      ? '<p class="hm-quiet" data-hm-unread data-never-pro>' + esc(unreadLine(m.missing, m.known)) + ' <button type="button" class="kit-link" data-hm-act="retry">' + esc(CHECK_AGAIN) + '</button></p>'
      : '')
    + ((lv.grey || []).length ? '' : snoozedLineHtml(m.snoozed));
}
function laterHtml(m) {
  const html = m.loading ? '' : levelsHtml(m.levels, ['grey']);
  return html ? html + snoozedLineHtml(m.snoozed) : '';
}
/** Everything that needs you, in one string (the same rows, the same presses on both Homes). */
export function needsHtml(m) { return nowHtml(m) + laterHtml(m); }
/** The last line: where the brain lies and, when there is one, footNote()'s word about the backup. */
function footHtml(m) {
  const note = m.note ? '<span data-hm-note="' + m.note.kind + '" data-never-pro>' + esc(m.note.words) + '</span> <button type="button" class="kit-link" id="hm-note" data-hm-act="backup">' + esc(m.note.press) + '</button>' : '';
  return quietLine({ path: (m.folder || 'your knowledge folder') + ' · plain markdown, yours', kind: 'markdown', noteHtml: note });
}
/** What Pro's Home shows at its side: the needs, and the last line when it says something about the backup. */
export function sideHtml(m) { return needsHtml(m) + (m.note ? footHtml(m) : ''); }

// ── Ask, Carry on, the first steps ─────────────────────────────────────────

/** The box's lower line: which domain, Add a source, Ask with its price. `picker` is the kit's listbox (trusted); without it the one domain is a word. */
export function askBarHtml(a) {
  const dot = identitySlotClass(a.slot);
  return '<span class="hm-ask-in">' + (dot ? '<span class="cur-sb-dot ' + dot + '" aria-hidden="true"></span>' : '') + (a.picker || '<span class="hm-ask-name">' + esc(a.name) + '</span>') + '</span>' +
    '<span class="hm-ask-acts">' + button({ kind: 'secondary', label: 'Add a source', icon: 'plus', id: 'hm-add', attrs: { 'data-hm-act': 'add' } }) +
      mapDoorHtml({ domain: a.slug, view: 'home', id: 'hm-map', not: a.pages === 0 ? 'add a source first' : '' }) +
      button({ kind: 'primary', id: 'hm-ask', attrs: { 'data-hm-act': 'ask', 'data-never-pro': '', 'aria-keyshortcuts': 'Meta+Enter Control+Enter' }, ...a.button }) + '</span>';
}
/** The box is Home's own to keep (`data-morph-owned`): a repaint never touches the words being typed. */
function askHtml(a) {
  if (!a) return '';
  return '<section class="hm-ask" id="hm-askbox" data-morph-owned aria-label="Ask your brain">' +
    '<textarea class="hm-ask-text" id="hm-ask-text" rows="2" placeholder="Ask your brain anything…" aria-label="Ask your brain">' + esc(a.draft) + '</textarea>' +
    '<div class="hm-ask-bar" id="hm-ask-bar">' + askBarHtml(a) + '</div></section>';
}

const CARRY = Object.freeze({ conversation: ['chat', 'Conversation'], project: ['project', 'Project'], added: ['source', 'Added'] });
/** Parts of a whole as one bar: [[name, how many]]. */
function barHtml(parts, cls) {
  const total = parts.reduce((t, [, k]) => t + k, 0);
  const gap = 1;
  let x = 0;
  const w = (100 - gap * (parts.length - 1)) / total;
  return '<svg class="hm-bar ' + cls + '" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + parts.map(([name, k]) => {
    const r = '<rect data-part="' + esc(name) + '" x="' + x.toFixed(2) + '" y="0" width="' + (k * w).toFixed(2) + '" height="6"/>';
    x += k * w + gap;
    return r;
  }).join('') + '</svg>';
}
function carryArt(c) {
  if (c.kind === 'conversation' && c.cites > 0) {
    const dot = identitySlotClass(c.slot);
    return '<span class="hm-cites" aria-hidden="true">' + Array.from({ length: Math.min(c.cites, CITES_MAX) }, (x, i) => '<span class="' + (dot || 'is-plain') + '">' + (i + 1) + '</span>').join('')
      + (c.cites > CITES_MAX ? '<em>+' + fmtCount(c.cites - CITES_MAX) + '</em>' : '') + '</span><span class="visually-hidden">' + fmtCount(c.cites) + (c.cites === 1 ? ' page' : ' pages') + ' quoted, </span>';
  }
  if (c.kind === 'project' && c.plan) {
    // Up to twelve tasks: one part each, so the bar can be counted; more: one part per state.
    const each = c.plan.total <= 12 ? c.plan.parts.flatMap(([k, n]) => Array.from({ length: n }, () => [k, 1])) : c.plan.parts;
    return barHtml(each, 'is-plan');
  }
  if (c.kind === 'added' && c.kinds.length) return barHtml(c.kinds, 'is-kinds');
  return '';
}
function carryHtml(cards) {
  if (!Array.isArray(cards) || !cards.length) return '';
  return '<section class="hm-carry" aria-labelledby="hm-carry-h"><h2 class="hm-sec-head" id="hm-carry-h">Carry on</h2><div class="hm-carry-list">' + cards.map((c, i) => {
    const g = c.go;
    const attrs = { 'data-hm-act': g.act, ...(g.target ? { 'data-hm-target': g.target } : {}), ...(g.id ? { 'data-hm-id': g.id } : {}), ...(g.domain ? { 'data-hm-domain': g.domain, 'data-hm-project': g.project } : {}) };
    return '<button type="button" class="hm-go" id="hm-carry-' + i + '" data-carry="' + c.kind + '"' + attrText(attrs) + '>' +
      '<span class="hm-go-kind">' + icon(CARRY[c.kind][0], { size: 14 }) + CARRY[c.kind][1] + '</span>' +
      '<span class="hm-go-title">' + esc(c.title) + '</span>' + carryArt(c) + '<span class="hm-go-foot">' + esc(c.foot) + '</span></button>';
  }).join('') + '</div></section>';
}

/** Before the first page: what The Curator does, in three steps. */
function helloHtml() {
  const step = (ic, words) => '<li><span class="hm-hello-ic" aria-hidden="true">' + icon(ic, { size: 28 }) + '</span>' + words + '</li>';
  return '<ol class="hm-hello">' + step('source', 'Drop in what you read') + step('you', 'It becomes linked pages') + step('chat', 'Ask, with the source beside it') + '</ol>';
}

/**
 * Default Home. m: { loading, levels, unchecked, snoozed, missing, known, presence, sentence, ask, carry, hello, folder, note }
 *   ask    { draft, slot, name, picker?, button } or null (no key or no domain: Setup's rows say so)
 *   note   footNote(): the foot's word about the backup, or null
 */
export function homePageHtml(m) {
  return '<div class="hm-page">' + objectPage({
    title: 'Home', statusSentence: m.sentence || '',
    body: '<div class="hm-body">' + (m.first ? firstHost() + needsBeside(m, nowHtml) : nowHtml(m)) + askHtml(m.ask) + carryHtml(m.carry) + (m.hello && !m.first ? helloHtml() : '') + laterHtml(m) + '</div>',
    after: footHtml(m),
  }) + '</div>';
}

/** Pro's Home is drawn by views/home/work/page.js into this place, which a repaint leaves alone. */
export function workHostHtml() { return '<div class="hm-work" id="hm-work" data-morph-owned></div>'; }
