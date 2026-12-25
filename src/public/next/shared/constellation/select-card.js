/**
 * shared/constellation/select-card.js — THE SELECTION CARD (CN-24.1, s2; v4.24.1:
 * rows with their count at the right, under the tool bar, on a solid ground).
 * "18 selected · in ● Fermentation" ↶ Clear · Esc, then the helpers, all free,
 * all local, each a row that ADDS its pages:
 *   + The answer's pages          10   (quoted + via)
 *   + Read, not quoted             5   (the answer's own read list)
 *   + Pages they link to         156   (one link away, the reader's link rule)
 *   + This path                    4   (on a Connect path)
 *   ⌕ Add pages…                       (the kit listbox over every page on the map:
 *                                       the keyboard twin of the lasso)
 * A row's full sentence ("Select the 5 read but not quoted") is its hover text
 * and its description. On a narrow map (`fold`) the card is its head alone and
 * a press unfolds the rows.
 * HTML from plain data; the stage owns the element and the presses
 * (data-cst-act). The listbox is the kit's (shared/listbox.js), rendered and
 * mounted by the stage with ONE cfg (passed here as its trigger's HTML: the
 * kit listbox imports the app shell, so the stage loads it only inside the app).
 */
import { button, iconButton } from '../button.js';
import { icon } from '../icons.js';
import { fmtCount } from '../format.js';
import * as W from './model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** One helper: the kit's quiet button over the card's width, its count at the end. */
function line(label, count, act, full) {
  return button({ kind: 'quiet', size: 'sm', icon: 'plus', label, title: String(full).replace(/^\+ /, ''), attrs: { 'data-cst-act': act, 'data-cst-line': '' } })
    .replace(/<\/button>$/, '<span class="cst-sc-n">' + esc(fmtCount(count)) + '</span></button>');
}

/** o = { count, byDomain: [{ label, count, hex }], helpers: { answer, readNotQuoted, links, path }, canUndo, addHtml (the listbox trigger),
 *        empty (Select is on and nothing is selected), fold: null | { open } (a narrow map) } */
export function selectCardHtml(o) {
  const x = o || {};
  const hp = x.helpers || {};
  const bd = (x.byDomain || []).filter((d) => d.count > 0);
  const where = W.selectionWhere(bd);
  const dot = bd.length === 1 ? '<i class="cst-dot" style="--cst-c:' + esc(bd[0].hex || '#A8A8BC') + '"></i>' : '';
  const R = W.HELPER_ROWS;
  let rows = '';
  if (hp.answer > 0) rows += line(R.answer, hp.answer, 'sel-answer', W.helperAnswerPages(hp.answer));
  if (hp.readNotQuoted > 0) rows += line(R.read, hp.readNotQuoted, 'sel-read', W.helperReadNotQuoted(hp.readNotQuoted));
  if (hp.links > 0) rows += line(R.links, hp.links, 'sel-links', W.helperLinks(hp.links));
  if (hp.path > 0) rows += line(R.path, hp.path, 'sel-path', W.SELECTION.path);
  if (x.addHtml) rows += '<div class="cst-sc-add">' + icon('search', { size: 15 }) + x.addHtml + '</div>';
  const fold = x.fold || null;
  const body = fold && !fold.open ? '' : (x.empty ? '<p class="cst-sc-empty">' + esc(W.SELECTION.empty) + '</p>' : '') + (rows ? '<div class="cst-sc-rows">' + rows + '</div>' : '');
  return '<div class="cst-sc-head"><span class="cst-sc-count">' + esc(W.selectionHead(x.count)) + '</span>' +
      (where ? '<span class="cst-sc-where">' + dot + esc(where) + '</span>' : '') +
      '<span class="cst-sc-acts">' +
        iconButton({ icon: 'undo', size: 'sm', label: W.SELECTION.undo, disabled: !x.canUndo, attrs: { 'data-cst-act': 'sel-undo', 'aria-keyshortcuts': 'Meta+Z Control+Z' } }) +
        (x.count > 0 ? button({ kind: 'quiet', size: 'sm', label: W.SELECTION.clear, attrs: { 'data-cst-act': 'sel-clear', 'aria-keyshortcuts': 'Escape' } }) : '') +
        (fold ? iconButton({ icon: 'down', size: 'sm', label: fold.open ? W.SELECTION.fold : W.SELECTION.unfold, attrs: { 'data-cst-act': 'sel-fold', 'aria-expanded': String(!!fold.open) } }) : '') +
      '</span></div>' + body;
}
