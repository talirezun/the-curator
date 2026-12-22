// views/domain/health-page.js — how Your brain › Health is DRAWN (the "Your
// brain" redesign, B-4 … B-8, pictures y2 / y3 / y7 / p1, 2026-12-02).
//
// DOM-FREE: strings in, strings out. views/domains.js decides every control
// (its state, its busy face, its press-rule attributes) and hands the finished
// button markup in; this module draws the ring card, the ONE list and the
// quiet rows around them from the shared kit. scripts/test-your-brain-health.js
// renders it in Node.
//
// THE ONE ROW SHAPE (B-5): icon · title + reason line (its own units) · marker ·
// ONE button · ›. Free repairs first, then Your choices (the approved needs
// surface, amber), then Not checked yet, then the two quiet rows. In Pro the
// same rows carry two more cells, Affects and Last repair here (y7), and a
// check with nothing open affects "nothing open" with a ✓ Clear marker. Never-hide: every warning, cost, confirm and
// outcome the rows carry is the same in both modes — Pro only ADDS cells.
//
// Row nodes keep the attributes the Health press rule and morph key on:
// `data-group-key` (a press inside it anchors its question there) and
// `data-row-key` (the morph/row-motion identity).

import { healthRing } from '../../shared/viz.js';
import { icon } from '../../shared/icons.js';
import { marker, markerShape } from '../../shared/status.js';
import { count } from '../../shared/labels.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const KEY_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;
const n = (v) => Number(v || 0).toLocaleString('en-US');

/** A check with nothing open, in Pro's Affects cell (y7): the ready shape + "Clear". */
const CLEAR = '<span class="kit-mk kit-mk-ready" data-state="ready">' + markerShape('ready') + '<span class="kit-mk-word">Clear</span></span>';
/** Pro's Last repair here with no record on this computer (gate final #2). */
export const NONE_HERE = '<span class="yh-none">none here</span>';
const CHEV = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

/** The › that opens a row's drawer: a button carrying data-health-open. */
export function openButton(key, label) {
  if (!KEY_RE.test(String(key))) throw new Error('health-page: a drawer key is a plain id (got ' + key + ')');
  return '<button type="button" class="yh-open" id="yh-open-' + key + '" data-health-open="' + key + '" aria-label="' + escapeHtml(label || 'Open the list') + '">' + CHEV + '</button>';
}

/**
 * THE RING CARD (B-4): the ring, its legend, and on the right when it was
 * looked at and Check again.
 *   o = { tally, legend: [{seg, value, text}], checkedHtml (TRUSTED), proLine?,
 *         rescanHtml (TRUSTED button), revalidating? }
 */
export function ringCard(o) {
  const t = o.tally;
  const ring = healthRing({ healthy: t.fine, free: t.free, choice: t.choices, label: 'Pages in this wiki' });
  const legend = '<ul class="yh-legend">' + o.legend.map((l) =>
    '<li class="yh-legend-row" data-seg="' + escapeHtml(l.seg) + '"><span class="yh-swatch yh-swatch-' + escapeHtml(l.seg) + '" aria-hidden="true"></span>' +
      '<span class="yh-legend-n">' + n(l.value) + '</span><span class="yh-legend-t">' + escapeHtml(l.text) + '</span></li>').join('') + '</ul>';
  return '<div class="yh-ring-card" data-row-key="ring"' + (o.revalidating ? ' aria-busy="true"' : '') + '>' +
    '<div class="yh-ring-fig">' + ring + '</div>' + legend +
    '<div class="yh-ring-side"><span class="yh-checked">' + (o.checkedHtml || '') +
      (o.proLine ? '<span class="yh-pro-line"> · ' + escapeHtml(o.proLine) + '</span>' : '') + '</span>' +
      (o.rescanHtml || '') + '</div>' +
  '</div>';
}

/**
 * ONE ROW.
 *   o = { key, icon, title, reason?, deletes?, markerHtml?, buttonHtml?, open?: {key,label},
 *         afterHtml?, need?: bool, pro?: { affects, lastHtml } , clear?: bool }
 */
export function healthRow(o) {
  if (!KEY_RE.test(String(o.key))) throw new Error('health-page: a row key is a plain id (got ' + o.key + ')');
  // Simple draws a choice on the approved needs surface (amber); Pro draws every
  // row as a row of one table (y7), the lane's head carrying the ◆.
  const need = o.need === true && !o.pro;
  const cls = need ? 'kit-home-need yh-row yh-row-need' : 'yh-row';
  const ic = need ? 'kit-home-need-ic yh-ic' : 'yh-ic';
  const reason = (o.reason ? escapeHtml(o.reason) : '') +
    (o.deletes ? '<span class="yh-delete-note">' + (o.reason ? ' · ' : '') + escapeHtml(o.deletes) + '</span>' : '');
  // Gate final #2 (y7): Affects says what a check affects — a check with
  // nothing open affects "nothing open", and its ✓ Clear is the row's MARKER
  // (the state's own place), never a status in the Affects column. Last
  // repair here with no record says "none here", never a bare dash.
  const pro = o.pro
    ? '<span class="yh-cell yh-affects">' + (o.clear ? 'nothing open' : escapeHtml(o.pro.affects || '')) + '</span>' +
      '<span class="yh-cell yh-last">' + (o.pro.lastHtml || NONE_HERE) + '</span>'
    : '';
  if (o.clear && !o.markerHtml) o = { ...o, markerHtml: CLEAR };
  return '<li class="' + cls + (o.pro ? ' yh-row-pro' : '') + '" data-group-key="' + o.key + '" data-row-key="group:' + o.key + '"' + (need ? ' data-state="needs-you"' : '') + '>' +
    '<span class="' + ic + '">' + icon(o.icon || 'page', { size: 16 }) + '</span>' +
    '<span class="yh-text"><span class="yh-title">' + escapeHtml(o.title) + '</span>' +
      (reason ? '<span class="yh-reason">' + reason + '</span>' : '') + '</span>' +
    pro +
    '<span class="yh-end">' + (o.markerHtml || '') + (o.buttonHtml || '') + '</span>' +
    (o.open ? openButton(o.open.key, o.open.label) : '<span class="yh-open-gap" aria-hidden="true"></span>') +
    // The slot under the row is ALWAYS drawn (empty, it takes no room: .yh-after:empty).
    // A question, plan or line that leaves it is held there by shared/row-motion.js,
    // which puts a leaving card back into the same parent in the next paint; with no
    // slot in that paint the card vanished in one frame and the rows under it jumped.
    '<div class="yh-after">' + (o.afterHtml || '') + '</div>' +
  '</li>';
}

/** Pro's column heads (y7), drawn once above the lanes. */
export function proHead() {
  return '<div class="yh-pro-head" aria-hidden="true"><span>Check</span><span>Affects</span><span>Last repair here</span></div>';
}

/** Pro's ONE table (y7): the column heads, then every lane as sub-head + rows. */
export function proTable(lanesHtml) {
  return '<div class="yh-table" role="group" aria-label="Checks">' + proHead() + lanesHtml + '</div>';
}

/**
 * A LANE. kind 'free' | 'choices' | 'unchecked'.
 *   o = { kind, rowsHtml, count, note?, actionHtml?, hereHtml?, endHtml?, asideHtml? }
 * The choices lane is the approved needs surface: amber, its head "Your
 * choices ◆K" (a count that needs you), no sentence (B-5).
 */
export function lane(o) {
  const kind = o.kind;
  if (o.pro) {
    // Pro (y7): a lane is a sub-head row of the one table, then its rows.
    const waits = kind === 'choices' && o.count > 0;
    const head = kind === 'choices' ? (waits ? marker('needs-you', { solo: true }) + '<span class="yh-lane-title">Your choices</span>' + count(o.count, { need: true, label: o.count === 1 ? 'choice' : 'choices' }) : '<span class="yh-lane-title">Your choices</span>')
      : kind === 'free' ? '<span class="yh-lane-title">Free repairs</span>' + count(o.count, { label: o.count === 1 ? 'repair' : 'repairs' })
      : marker('off', { solo: true, word: 'Not yet' }) + '<span class="yh-lane-title">Not checked yet</span>';
    return '<section class="yh-lane yh-lane-pro yh-lane-' + kind + '-pro" data-row-key="lane:' + (kind === 'free' ? 'free' : kind === 'choices' ? 'decision' : 'ai') + '"' +
      (waits ? ' data-state="needs-you"' : '') + ' aria-label="' + (kind === 'free' ? 'Free repairs' : kind === 'choices' ? 'Your choices' : 'Not checked yet') + '">' +
      '<h3 class="yh-lane-head">' + head + '<span class="yh-lane-end">' + (o.note ? '<span class="yh-lane-note">' + escapeHtml(o.note) + '</span>' : '') + (o.asideHtml || '') + (o.actionHtml || '') + '</span></h3>' +
      (o.hereHtml || '') + '<ul class="yh-rows">' + o.rowsHtml + '</ul>' + (o.endHtml || '') + '</section>';
  }
  if (kind === 'choices') {
    return '<section class="kit-home-needs yh-lane yh-lane-choices" data-state="needs-you" data-row-key="lane:decision" aria-label="Your choices">' +
      '<h3 class="kit-home-needs-head yh-lane-head">Your choices ' + count(o.count, { need: true, label: o.count === 1 ? 'choice' : 'choices' }) +
        (o.asideHtml ? '<span class="yh-lane-aside">' + o.asideHtml + '</span>' : '') + '</h3>' +
      (o.hereHtml || '') +
      '<ul class="kit-home-needs-list yh-rows">' + o.rowsHtml + '</ul>' + (o.endHtml || '') + '</section>';
  }
  const title = kind === 'free' ? 'Free repairs' : 'Not checked yet';
  // Fix round A: the free lane's ✓ says "Ready" to a screen reader — its
  // repairs are ready to run — never "Done" while they wait.
  const mk = kind === 'free' ? marker('ready', { solo: true, word: o.count > 0 ? 'Ready' : 'Done' }) : marker('off', { solo: true, word: 'Not yet' });
  return '<section class="yh-lane yh-lane-' + kind + '" data-row-key="lane:' + (kind === 'free' ? 'free' : 'ai') + '" aria-label="' + title + '">' +
    '<h3 class="yh-lane-head">' + mk + '<span class="yh-lane-title">' + title + '</span>' +
      (kind === 'free' ? count(o.count, { label: o.count === 1 ? 'repair' : 'repairs' }) : '') +
      '<span class="yh-lane-end">' + (o.note ? '<span class="yh-lane-note">' + escapeHtml(o.note) + '</span>' : '') + (o.actionHtml || '') + '</span></h3>' +
    (o.hereHtml || '') +
    '<ul class="yh-rows">' + o.rowsHtml + '</ul>' + (o.endHtml || '') + '</section>';
}

/** y3: nothing to look at — a head row, "N checks · no AI", and no button.
 *  It holds NO row (fix round A, gate #7): an unchecked AI offer is its own
 *  card under it ("Not checked yet"), never inside a card that says nothing
 *  is left to look at. A row handed in THROWS. */
export function nothingCard(o) {
  if (o && o.rowsHtml) throw new Error('health-page: "Nothing to look at" holds no row (the AI offer is its own card)');
  return '<section class="yh-lane yh-lane-clear" data-row-key="lane:clear" aria-label="Nothing to look at">' +
    '<h3 class="yh-lane-head">' + marker('ready', { solo: true, word: 'Done' }) + '<span class="yh-lane-title yh-clear-title">Nothing to look at</span>' +
      '<span class="yh-lane-note">' + escapeHtml(n(o.checks) + ' checks · no AI') + '</span></h3></section>';
}

/** B-7: the two quiet rows at the end, each opening the drawer. */
export function quietRows(o) {
  const row = (key, ic, label, num, note) =>
    '<li class="yh-quiet-row" data-row-key="quiet:' + key + '">' +
      '<button type="button" class="yh-quiet-btn" id="yh-open-' + key + '" data-health-open="' + key + '">' + icon(ic, { size: 15 }) +
        '<span class="yh-quiet-label">' + escapeHtml(label) + '</span>' + count(num, { label: num === 1 ? 'item' : 'items' }) +
        '<span class="yh-quiet-note">' + escapeHtml(note || '') + '</span>' + CHEV + '</button>' +
      '<div class="yh-after">' + (o.after && o.after[key] ? o.after[key] : '') + '</div>' +
    '</li>';
  return '<ul class="yh-quiet" aria-label="Record">' +
    (o.changes === null ? '' : row('changes', 'undo', 'Recent changes', o.changes, 'undo for 30 days')) +
    row('left', 'clock', 'Left as is', o.left, '') + garbledRow(o.garbled) + publishedRow(o.published, o.publishedOutcome) + sourceTextsRow(o.sourceTexts, o.sourceTextsOutcome) + '</ul>';
}

/**
 * C-12 / OQ-5 (v4.12.0): ONE quiet row under the list when original-file
 * names are garbled — "9 original file names are garbled · Repair… · free". Not
 * a page: never in the ring, the choices or the free count. It opens the same
 * previewed fix as Backup's original-files drawer (views/sync/garbled.js
 * openGarbledDrawer). `n` is GET /api/health/:domain `garbledSourceNames`;
 * null, 0 or absent draws nothing.
 * WIRING (views/domains.js, not this package's file): pass
 * `garbled: report.garbledSourceNames` to quietRows, and route a press on
 * `[data-yh-garbled]` to openGarbledDrawer({ token, domain, count, returnFocusTo:
 * 'yh-open-garbled', openReader, isCurrentReader, onDone: re-read Health }).
 */
export function garbledRow(n) {
  if (!Number.isInteger(n) || n <= 0) return '';
  return '<li class="yh-quiet-row" data-row-key="quiet:garbled">' +
    '<button type="button" class="yh-quiet-btn" id="yh-open-garbled" data-yh-garbled="' + n + '">' + icon('source', { size: 15 }) +
      '<span class="yh-quiet-label">' + escapeHtml(n + (n === 1 ? ' original file name is garbled' : ' original file names are garbled')) + '</span>' +
      '<span class="yh-quiet-note">Repair… · free</span>' + CHEV + '</button>' +
    '<div class="yh-after"></div>' +
  '</li>';
}

/**
 * F4 B (2026-12-08): ONE quiet row under the list when summaries state when
 * their source was published and `published:` does not record it yet —
 * "12 summaries state when they were published · Add… · free". The shape of
 * garbledRow exactly (C-12 / OQ-5): not a page, never in the ring, the
 * choices or the free count; a press opens the drawer
 * (views/domain/published-dates.js openPublishedDrawer: the preview, one
 * primary "Add N dates"). `n` is GET /api/health/:domain
 * `statedPublicationDates`; null, 0 or absent draws nothing — unless
 * `outcome` ({ added }) says a fill just ran here: then the row keeps the
 * OUTCOME ("Added 12 publication dates · undo in Recent changes",
 * data-never-pro), and its press opens Recent changes, where the undo is.
 * A read-only domain passes null for both (views/domains.js).
 */
export function publishedRow(n, outcome) {
  if (Number.isInteger(n) && n > 0) {
    return '<li class="yh-quiet-row" data-row-key="quiet:published">' +
      '<button type="button" class="yh-quiet-btn" id="yh-open-published" data-yh-published="' + n + '">' + icon('clock', { size: 15 }) +
        '<span class="yh-quiet-label">' + escapeHtml(n + (n === 1 ? ' summary states when it was published' : ' summaries state when they were published')) + '</span>' +
        '<span class="yh-quiet-note">Add… · free</span>' + CHEV + '</button>' +
      '<div class="yh-after"></div>' +
    '</li>';
  }
  const added = outcome && Number.isInteger(outcome.added) ? outcome.added : 0;
  if (added <= 0) return '';
  return '<li class="yh-quiet-row" data-row-key="quiet:published" data-never-pro>' +
    '<button type="button" class="yh-quiet-btn" id="yh-open-published" data-health-open="changes">' + icon('clock', { size: 15 }) +
      '<span class="yh-quiet-label" role="status">' + escapeHtml('Added ' + added + (added === 1 ? ' publication date' : ' publication dates')) + '</span>' +
      '<span class="yh-quiet-note">undo in Recent changes</span>' + CHEV + '</button>' +
    '<div class="yh-after"></div>' +
  '</li>';
}

/**
 * v4.22.0: ONE quiet row when sources were added before their full text was kept —
 * "134 sources have no full text kept · Keep… · free" — or when a kept text's summary
 * is gone. The shape of publishedRow; a press opens views/domain/source-texts.js (the
 * list, the size, where it goes, one primary). `x` is GET /api/health/:domain
 * `sourceTexts` ({ keep, remove }); null on a read-only domain. After a press the row
 * keeps the outcome, and its press opens Recent changes, where the undo is.
 */
export function sourceTextsRow(x, outcome) {
  const keep = x && Number.isInteger(x.keep) ? x.keep : 0;
  const remove = x && Number.isInteger(x.remove) ? x.remove : 0;
  const done = outcome && (outcome.kept > 0 || outcome.removed > 0);
  if (keep <= 0 && remove <= 0 && !done) return '';
  const offer = keep > 0 || remove > 0;
  const label = keep > 0 ? keep + (keep === 1 ? ' source has no full text kept' : ' sources have no full text kept')
    : remove > 0 ? remove + (remove === 1 ? ' kept text has no summary any more' : ' kept texts have no summary any more')
      : outcome.kept > 0 ? 'Kept the full text of ' + outcome.kept + (outcome.kept === 1 ? ' source' : ' sources')
        : 'Removed ' + outcome.removed + (outcome.removed === 1 ? ' kept text' : ' kept texts');
  return '<li class="yh-quiet-row" data-row-key="quiet:source-texts"' + (offer ? '' : ' data-never-pro') + '>' +
    '<button type="button" class="yh-quiet-btn" id="yh-open-source-texts" ' + (offer ? 'data-yh-source-texts="' + (keep || remove) + '"' : 'data-health-open="changes"') + '>' + icon('source', { size: 15 }) +
      '<span class="yh-quiet-label"' + (offer ? '' : ' role="status"') + '>' + escapeHtml(label) + '</span>' +
      '<span class="yh-quiet-note">' + (keep > 0 ? 'Keep… · free' : remove > 0 ? 'Remove… · free' : 'undo in Recent changes') + '</span>' + CHEV + '</button>' +
    '<div class="yh-after"></div>' +
  '</li>';
}
