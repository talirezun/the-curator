/**
 * shared/constellation/select-card.js — THE SELECTION CARD (CN-24.1, s2).
 * "18 selected · in ● Fermentation" and the helpers, all free, all local,
 * worded as actions with their count:
 *   + Select the answer's pages · N   (quoted + via)
 *   + Select the N read but not quoted (the answer's own read list)
 *   + Select their links · N          (one link away, the reader's link rule)
 *   Select this path                  (on a Connect path)
 *   Add pages…                        (the kit listbox over every page on the map:
 *                                      the keyboard twin of the lasso)
 *   ↶ Undo · Clear · Esc
 * HTML from plain data; the stage owns the element and the presses
 * (data-cst-act). The listbox is the kit's (shared/listbox.js), rendered and
 * mounted by the stage with ONE cfg (passed here as its trigger's HTML: the
 * kit listbox imports the app shell, so the stage loads it only inside the app).
 */
import { button } from '../button.js';
import * as W from './model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** o = { count, byDomain: [{ label, count, hex }], helpers: { answer, readNotQuoted, links, path }, canUndo, addHtml (the listbox trigger) } */
export function selectCardHtml(o) {
  const x = o || {};
  const hp = x.helpers || {};
  const bd = (x.byDomain || []).filter((d) => d.count > 0);
  const where = W.selectionWhere(bd);
  const dot = bd.length === 1 ? '<i class="cst-dot" style="--cst-c:' + esc(bd[0].hex || '#A8A8BC') + '"></i>' : '';
  const sec = (label, act, extra) => button({ kind: 'secondary', size: 'sm', label, attrs: Object.assign({ 'data-cst-act': act }, extra || {}) });
  let acts = '';
  if (hp.answer > 0) acts += sec(W.helperAnswerPages(hp.answer), 'sel-answer');
  if (hp.readNotQuoted > 0) acts += sec(W.helperReadNotQuoted(hp.readNotQuoted), 'sel-read');
  if (hp.links > 0) acts += sec(W.helperLinks(hp.links), 'sel-links');
  if (hp.path > 0) acts += sec(W.SELECTION.path, 'sel-path');
  let foot = (x.addHtml ? '<span class="cst-sc-add">' + x.addHtml + '</span>' : '') +
    button({ kind: 'secondary', size: 'sm', icon: 'undo', label: W.SELECTION.undo, disabled: !x.canUndo, attrs: { 'data-cst-act': 'sel-undo', 'aria-keyshortcuts': 'Meta+Z Control+Z' } });
  if (x.count > 0) foot += sec(W.SELECTION.clear, 'sel-clear', { 'aria-keyshortcuts': 'Escape' });
  return '<p class="cst-sc-head"><span class="cst-sc-count">' + esc(W.selectionHead(x.count)) + '</span>' +
      (where ? '<span class="cst-sc-where">' + dot + esc(where) + '</span>' : '') + '</p>' +
    (acts ? '<div class="cst-sc-acts">' + acts + '</div>' : '') +
    '<div class="cst-sc-acts">' + foot + '</div>';
}
