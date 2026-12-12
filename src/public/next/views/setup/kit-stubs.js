/**
 * views/setup/kit-stubs.js — THIN LOCAL STUBS FOR PACKAGE K's PARTS
 * (v4.17.0, package F). ★ REPLACE AT MERGE ★
 *
 * Package K adds, in parallel, the status words of contract §3.7, the
 * `curator` glyph, the route-mark part (shared/route-mark.js) and the travel
 * part (shared/travel.js). F builds against the contract's NAMES; each stub
 * below calls K's real part FIRST and falls back only while that part is
 * still the Phase 0 stub (it throws "not built") or the word is not on the
 * closed list yet. So once K lands, the real part draws with no edit here;
 * the orchestrator then deletes this file and points the three imports in
 * views/setup/ at shared/status.js, shared/route-mark.js and shared/travel.js.
 *
 *   STUB 1  setupMark(kind, word, o)   → shared/status.js marker() once §3.7's words are there
 *   STUB 2  routeMark(r, o)            → shared/route-mark.js routeMarkHtml()
 *   STUB 3  travelView(model, o)       → shared/travel.js travelHtml()
 *   STUB 4  glyph('curator')           → shared/icons.js 'curator' (K's new glyph); 'sync' meanwhile
 */
import { marker, markerShape, MARKER_WORDS } from '../../shared/status.js';
import { icon, isIcon } from '../../shared/icons.js';
import { routeMarkHtml } from '../../shared/route-mark.js';
import { travelHtml } from '../../shared/travel.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const notBuilt = (e) => !!(e && /not built/.test(String(e.message || '')));

/** Is `word` already one of `kind`'s closed words (so marker() draws it)? */
export function isMarkerWord(kind, word) {
  return Object.prototype.hasOwnProperty.call(MARKER_WORDS, kind) && MARKER_WORDS[kind].indexOf(word) !== -1;
}

/**
 * STUB 1 — a marker in a §3.7 word ("Update available", "Waiting for its
 * first handoff", "Connected · settings entry", "Not checked here", …).
 * The kit's marker() when the word is on its list; until K adds it, the SAME
 * markup with the word (data-k-stub marks it for the merge review).
 */
export function setupMark(kind, word, o) {
  const opts = Object.assign({}, o || {});
  if (!word || isMarkerWord(kind, word)) return marker(kind, word ? Object.assign(opts, { word }) : opts);
  if (!Object.prototype.hasOwnProperty.call(MARKER_WORDS, kind)) return marker(kind, opts); // the kit's own fault path
  const solo = opts.solo === true;
  return '<span class="kit-mk kit-mk-' + kind + (solo ? ' kit-mk-solo' : '') + '" data-state="' + kind + '" data-k-stub="status-word">' + markerShape(kind) +
    '<span class="' + (solo ? 'visually-hidden' : 'kit-mk-word') + '">' + esc(word) + '</span></span>';
}

/** STUB 4 — the `curator` glyph (K) or, until it lands, the closed set's `sync`. */
export function glyph(name, size) {
  const n = isIcon(name) ? name : name === 'curator' ? 'sync' : 'page';
  return icon(n, { size: size || 14 });
}

/**
 * STUB 2 — the route mark: how a thing reaches another computer (routeOf()'s
 * answer). K's part when built; else the glyph and the words in a quiet span.
 * `r` null → ''.
 */
export function routeMark(r, o) {
  if (!r) return '';
  try { return routeMarkHtml(r, o); } catch (e) { if (!notBuilt(e)) throw e; }
  const pro = !!(o && o.pro);
  const w = r.words || {};
  return '<span class="su-route" data-route="' + esc(r.route) + '" data-k-stub="route-mark">' + glyph(r.icon || 'computer', 13) +
    '<span>' + esc((pro ? w.pro : w.simple) || w.simple || '') + '</span></span>';
}

/**
 * STUB 3 — "How it travels" (GET /api/setup/connect/travel). K's part when
 * built; else a still, text-only view: this computer, the others "as of …",
 * one line per lane, the app-closed note (always). Never animated.
 */
export function travelView(model, o) {
  if (!model || model.ok === false) return '';
  try { return travelHtml(model, o); } catch (e) { if (!notBuilt(e)) throw e; }
  const pro = !!(o && o.pro);
  const w = (x) => (x ? esc((pro ? x.pro : x.simple) || x.simple || '') : '');
  const here = model.here && model.here.name ? esc(model.here.name) + ' · this computer' + (model.here.live ? ' · live' : '') : '';
  const others = (Array.isArray(model.others) ? model.others : []).map((c) => esc(c.name) + ' · as of its backup').join(' · ');
  const LANE = { curator: 'The Curator', git: 'The project’s repository', here: 'This computer only' };
  const lanes = (Array.isArray(model.lanes) ? model.lanes : []).map((l) =>
    '<li data-lane="' + esc(l.route) + '">' + glyph(l.route === 'curator' ? 'curator' : l.route === 'git' ? 'git' : 'computer', 13) +
      '<b>' + esc(LANE[l.route] || l.route) + '</b>' +
      (l.moved && l.moved.what ? '<span> · ' + w(l.moved.what) + '</span>' : l.route === 'here' ? '<span> · never travels</span>' : '') +
      (l.words ? '<span> · ' + w(l.words) + '</span>' : '') + '</li>').join('');
  return '<section class="kit-drawer-grp su-travel" aria-label="How it travels" data-k-stub="travel">' +
    '<h3 class="kit-drawer-grp-h">How it travels' + (model.header ? '<span class="kit-drawer-grp-route"> · ' + w(model.header) + '</span>' : '') + '</h3>' +
    '<p class="kit-drawer-note">' + here + (others ? ' · ' + others : '') + '</p>' +
    '<ul class="su-travel-lanes">' + lanes + '</ul>' +
    '<p class="kit-drawer-note" data-never-pro>' + w(model.appClosedNote) + '</p></section>';
}
