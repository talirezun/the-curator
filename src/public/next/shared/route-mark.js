/**
 * shared/route-mark.js — v4.17.0 (package K). A KIT PART: the small mark that
 * says HOW a thing reaches another computer — the `curator` glyph (through
 * The Curator), the `git` glyph (through git) or the `computer` glyph (this
 * computer only) — with the words `routeOf()` (shared/route.js) composed.
 *
 *   routeMarkHtml(routeOf(...), { pro?, compact? }) → HTML
 *
 * ONLY the three routes. A route of any other name is a vocabulary fault (it
 * THROWS in strict mode and draws nothing in the running app, like the status
 * vocabulary). The mark has ONE look: a neutral glyph and quiet words. It is
 * never coloured by route — a route is a fact about the path, not a state, so
 * it never borrows a status tone (no amber, no teal) — and never colour alone:
 * the glyph differs per route AND the words are always there.
 *
 *   pro      picks the Pro words; the Simple words are always the visible
 *            ones otherwise, and the Pro words are the hover title (both
 *            layouts carry both — a warning like "not committed yet · your
 *            other computers won't get it" is in the Simple words already).
 *   compact  the glyph alone, for a tight cell: the words become the
 *            accessible name and the title (never dropped).
 *
 * DOM-free: returns a string. Escape-first (every string passes the escaper).
 */

import { icon } from './icons.js';
import { vocabFault } from './status.js';
import { ROUTES, ICON_OF_ROUTE } from './route.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' ? v : '');

/** The three routes, in the order the legend says them. */
export const ROUTE_MARK_ROUTES = ROUTES;

/**
 * @param {{route: string, icon?: string, words: {simple: string, pro: string}, at?: (string|null)}|null} r  routeOf()'s answer (null → '')
 * @param {{pro?: boolean, compact?: boolean}} [o]
 * @returns {string} HTML
 */
export function routeMarkHtml(r, o = {}) {
  if (!r || typeof r !== 'object') return '';
  const route = r.route;
  if (ROUTES.indexOf(route) === -1) {
    vocabFault('routeMark: unknown route "' + route + '" (' + ROUTES.join(', ') + ')');
    return '';
  }
  const words = r.words && typeof r.words === 'object' ? r.words : {};
  const simple = str(words.simple);
  const pro = str(words.pro) || simple;
  if (!simple && !pro) { vocabFault('routeMark: a route mark needs its words'); return ''; }
  const said = o.pro === true ? pro : simple || pro;
  const glyph = icon(ICON_OF_ROUTE[route], { size: 14 });
  // v4.18.0 (P6, D4): no tooltip over text, and never the Pro words (an ISO
  // time) in Simple — a compact mark's tooltip says what the layout says.
  if (o.compact === true) {
    return '<span class="kit-route kit-route-compact" data-route="' + route + '" role="img" aria-label="' + escapeHtml(said) + '" title="' + escapeHtml(said) + '">' + glyph + '</span>';
  }
  return '<span class="kit-route" data-route="' + route + '">' +
    glyph + '<span class="kit-route-words">' + escapeHtml(said) + '</span></span>';
}

/** The legend line — "Where it comes from ⟡ The Curator ⑂ the project's repository ▭ this computer only" — one glyph per route, always the same three. */
export const ROUTE_LEGEND = Object.freeze([
  Object.freeze({ route: 'curator', words: 'The Curator' }),
  Object.freeze({ route: 'git', words: 'the project’s repository' }),
  Object.freeze({ route: 'here', words: 'this computer only' }),
]);
export function routeLegendHtml(label = 'Where it comes from') {
  return '<p class="kit-route-legend"><span>' + escapeHtml(label) + '</span>' +
    ROUTE_LEGEND.map((x) => '<span class="kit-route" data-route="' + x.route + '">' + icon(ICON_OF_ROUTE[x.route], { size: 14 }) +
      '<span class="kit-route-words">' + escapeHtml(x.words) + '</span></span>').join('') + '</p>';
}
