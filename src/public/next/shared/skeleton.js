/**
 * shared/skeleton.js — SKELETONS SHAPED LIKE THE CONTENT (kit v2 addition,
 * the motion and loading contract, P7-12, owner-approved 2026-12-02;
 * mockup i).
 *
 * A pane that has not got its data yet is drawn in its FINAL SHAPE with grey
 * bars — never blank, never a spinner over a whole pane — so nothing moves
 * when the data lands (no layout shift: each skeleton reserves the height of
 * what replaces it). The bars shimmer at 1.4 s; under prefers-reduced-motion
 * they are still (skeleton.css).
 *
 *   skeletonBar(width)            one grey bar; width a % (1–100) or px
 *   skeletonRows(n)               N rows of a card (icon + two lines)
 *   skeletonTable(cols, rows)     a steps table's shape
 *   skeletonBlock(html, words)    wraps any of these: aria-busy, and the words
 *                                 a screen reader hears ("Reading the notes…")
 *
 * DOM-free: returns strings.
 */

import { marker } from './status.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export function skeletonBar(width, height) {
  const w = typeof width === 'number' && width > 0 ? (width <= 100 ? width + '%' : Math.round(width) + 'px') : '100%';
  const h = typeof height === 'number' && height > 0 ? Math.round(height) : 10;
  return '<span class="kit-sk" style="width:' + w + ';height:' + h + 'px" aria-hidden="true"></span>';
}

export function skeletonBlock(html, words) {
  return '<div class="kit-sk-block" aria-busy="true"><span class="visually-hidden">' + escapeHtml(words || 'Reading…') + '</span>'
    + '<div aria-hidden="true">' + String(html || '') + '</div></div>';
}

export function skeletonRows(n) {
  const k = Number.isInteger(n) && n > 0 ? Math.min(n, 8) : 1;
  let out = '';
  for (let i = 0; i < k; i++) {
    out += '<div class="kit-row kit-sk-line"><span class="kit-row-ic"></span><span class="kit-row-text">' + skeletonBar(56, 11) + skeletonBar(34, 9) + '</span></div>';
  }
  return '<div class="kit-sk-rows">' + out + '</div>';
}

export function skeletonTable(cols, rows) {
  const c = Number.isInteger(cols) && cols > 0 ? Math.min(cols, 8) : 5;
  const r = Number.isInteger(rows) && rows > 0 ? Math.min(rows, 8) : 3;
  let body = '';
  for (let i = 0; i < r; i++) {
    body += '<tr>' + '<th class="kit-st-lead">' + skeletonBar(70, 11) + '</th>';
    for (let j = 0; j < c; j++) body += '<td class="kit-st-cell">' + skeletonBar(40, 11) + '</td>';
    body += '</tr>';
  }
  return '<div class="kit-st-wrap"><table class="kit-st is-sk"><tbody>' + body + '</tbody></table></div>';
}
