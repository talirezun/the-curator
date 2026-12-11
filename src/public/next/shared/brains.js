/**
 * shared/brains.js — THE THREE BRAINS, the app's spine (kit v2, phase 6
 * release 6.0; owner decisions P6-V1 and the rail decision of 2026-12-01).
 *
 * Your brain · Team's brain · Agents' brain — ONE short label per brain
 * everywhere: the rail, breadcrumbs, drawer kickers and Home cards (B-26,
 * owner 2026-12-02; the long forms "Your team's brain" / "Your agents'
 * brain" retired). Each brain has a glyph
 * (shared/icons.js), a name and an ACCENT (tokens/color.css --brain-*), used on
 * CHROME ONLY: the rail item's icon and active bar, the page kicker tile, the
 * active tab's underline, the glance band's top rule, a brain container in a
 * flow diagram, the newest bar of an activity strip, the relay line. Never a
 * dot, never row text, never a state, never a button. A page declares its
 * brain once with `data-brain="you|team|agents"` (shared/bands.css maps it to
 * --brain).
 *
 * THE RAIL (owner, 2026-12-01, replacing P6-V2; B-19/B-25 2026-12-02): Home ·
 * Your brain · Team's brain · Agents' brain, then Backup · Pro · Settings in
 * the footer (app.js draws it from these records). Your brain = Ask
 * (chat) + your domains; Team's brain = your Shared Brains + "Start or join";
 * Agents' brain = your projects + "New project". Things inside keep their
 * names; on-disk, API and view ids are unchanged.
 *
 * THE LABELS ARE DATA. The place names may still change (an owner decision is
 * pending), so every word below lives in BRAINS / RAIL_HOME / RAIL_FOOTER and
 * every renderer takes an optional `labels` override — no renderer spells a
 * name of its own. The app's LOGO is NOT drawn here: the existing brain mark
 * stays wherever the app shows it (owner, 2026-12-01); the design hand-off's
 * "three linked nodes" logo is not used.
 *
 * 6.0 builds the parts; no page or the real rail is rebuilt yet (6.1–6.5).
 *
 * DOM-free: returns strings.
 */

import { icon } from './icons.js';
import { PRO_VIEW_TIP } from './words.js';

/** The three brains. `places` are what each brain holds, in rail order. */
export const BRAINS = Object.freeze({
  you: Object.freeze({ id: 'you', name: 'Your brain', rail: 'Your brain', glyph: 'you',
    places: Object.freeze(['Ask', 'Domains']), holds: 'Ask and your domains' }),
  team: Object.freeze({ id: 'team', name: 'Team’s brain', rail: 'Team’s brain', glyph: 'team',
    places: Object.freeze(['Shared Brains', 'Start or join']), holds: 'your Shared Brains' }),
  agents: Object.freeze({ id: 'agents', name: 'Agents’ brain', rail: 'Agents’ brain', glyph: 'agents',
    places: Object.freeze(['Projects', 'New project']), holds: 'your projects' }),
});
export const BRAIN_IDS = Object.freeze(Object.keys(BRAINS));
/** The rail's first place and its footer — not brains, so no accent. */
export const RAIL_HOME = Object.freeze({ id: 'home', rail: 'Home', glyph: 'home' });
export const RAIL_FOOTER = Object.freeze([
  // The Setup release (owner §C/§D, 2026-12-11): Setup is one press away on
  // every page — the first item of the footer, drawn by app.js as the panel's
  // ring (it is a toggle, not a place: the id is not a view).
  Object.freeze({ id: 'setup', rail: 'Setup', glyph: 'spark' }),
  // B-25 (owner, 2026-12-02): the rail's Sync reads "Backup" — your own copy
  // on GitHub and your other computers. The view id, routes and API stay sync.
  Object.freeze({ id: 'sync', rail: 'Backup', glyph: 'sync' }),
  Object.freeze({ id: 'settings', rail: 'Settings', glyph: 'gear' }),
]);

/** The footer's two controls (owner §D, C2-final): their words, one source.
 *  Pro: a switch whose markup says "Pro" (CSS upper-cases it). Theme: a
 *  sun | moon pair, one press each. */
export const RAIL_CONTROLS = Object.freeze({
  // v4.15.1 (cold gate): the tip says it is a free VIEW (shared/words.js).
  pro: Object.freeze({ word: 'Pro', tip: PRO_VIEW_TIP }),
  theme: Object.freeze({ group: 'Theme', light: 'Light', dark: 'Dark', lightTip: 'Light theme', darkTip: 'Dark theme' }),
});
/** One footer record by id (THROWS on an unknown id: the list is closed). */
export function railFooter(id) {
  const it = RAIL_FOOTER.find((x) => x.id === id);
  if (!it) throw new Error('brains: unknown rail footer item "' + id + '"');
  return it;
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** The brain record, or THROWS (the list is closed). */
export function brainOf(id) {
  if (!Object.prototype.hasOwnProperty.call(BRAINS, id)) {
    throw new Error('brain: unknown brain "' + id + '" (' + BRAIN_IDS.join(', ') + ')');
  }
  return BRAINS[id];
}

/** The brain's glyph in its accent tile. `size`: 'md' (22 px) | 'lg' (40 px). */
export function brainTile(id, o) {
  const b = brainOf(id);
  const lg = o && o.size === 'lg';
  return '<span class="kit-brain-tile' + (lg ? ' kit-brain-tile-lg' : '') + '" data-brain="' + b.id + '" aria-hidden="true">' +
    icon(b.glyph, { size: lg ? 24 : 15 }) + '</span>';
}

/** The page kicker: `[glyph] Agents' brain / Projects`. `labels` may
 *  override the brain's name ({ name }). */
export function brainKicker(id, place, o) {
  const b = brainOf(id);
  const labels = (o && o.labels) || {};
  const name = typeof labels.name === 'string' && labels.name.trim() ? labels.name.trim() : b.name;
  const p = typeof place === 'string' && place.trim() ? place.trim() : '';
  return '<p class="kit-band-kicker" data-brain="' + b.id + '">' + brainTile(b.id) +
    '<span class="kit-band-brain">' + escapeHtml(name) + '</span>' +
    (p ? '<span class="kit-band-sep" aria-hidden="true">/</span><span>' + escapeHtml(p) + '</span>' : '') + '</p>';
}

/**
 * The rail, as data → markup (shown on the dev kit page in 6.0; the real
 * rail in app.js is rebuilt in a later release).
 *   brainRail({ active?, labels?, counts? })
 *   active  'home' | a brain id | 'sync' | 'settings'
 *   labels  { [id]: 'Rail word' } — overrides, because the names are data
 *   counts  { [id]: html } — TRUSTED HTML: a count (shared/labels.js
 *           count()) on an item, composed by the view, never typed text
 */
export function brainRail(o) {
  const opts = o || {};
  const labels = opts.labels || {};
  const counts = opts.counts || {};
  const word = (item) => (typeof labels[item.id] === 'string' && labels[item.id].trim() ? labels[item.id].trim() : item.rail);
  const item = (it, brain) => {
    const on = opts.active === it.id;
    return '<a class="kit-rail-item' + (on ? ' is-on' : '') + '"' + (brain ? ' data-brain="' + it.id + '"' : '') +
      ' href="#' + it.id + '"' + (on ? ' aria-current="page"' : '') + '>' +
      '<span class="kit-rail-ic">' + icon(it.glyph, { size: 20 }) + '</span>' +
      '<span class="kit-rail-word">' + escapeHtml(word(it)) + '</span>' +
      (counts[it.id] ? '<span class="kit-rail-count">' + counts[it.id] + '</span>' : '') + '</a>';
  };
  return '<nav class="kit-rail" aria-label="Places">' +
    '<div class="kit-rail-grp">' + item(RAIL_HOME, false) + '</div>' +
    BRAIN_IDS.map((id) => '<div class="kit-rail-grp">' + item(BRAINS[id], true) + '</div>').join('') +
    '<div class="kit-rail-grow"></div>' +
    '<div class="kit-rail-grp kit-rail-foot">' + RAIL_FOOTER.map((it) => item(it, false)).join('') + '</div>' +
  '</nav>';
}
