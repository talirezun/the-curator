/**
 * shared/icons.js — THE ICON SET (kit v2, phase 6 release 6.0).
 *
 * ONE set, one 24-unit grid, 1.6 stroke, round caps and joins — drawn from the
 * owner-approved design hand-off (visual system v2, round 2, 2026-12-01). A
 * row's icon tile names the KIND of thing; the marker beside it names its
 * STATE (shared/status.js marker()). An icon never carries a state or a
 * warning on its own.
 *
 *   icon(name, { size?, label? }) → HTML (an inline <svg>)
 *
 *   name   one of ICON_NAMES — anything else THROWS (a closed set, like the
 *          status vocabulary: a typo is a blank screen in development, never
 *          a stray glyph in production).
 *   size   the rendered px box (default 16). The glyph is drawn on 24 units.
 *   label  when given, the icon is an IMAGE with that accessible name
 *          (role="img"); without it the icon is decorative (aria-hidden), the
 *          normal case, because the word beside it names the thing.
 *
 * Every rendered icon carries `data-icon="<name>"`, so a page contract can
 * prove its glyphs come from this set (scripts/test-page-language.js §6).
 *
 * DOM-free: returns a string. No imports.
 */

/** The glyph bodies, on a 24-unit grid. Stroke = currentColor unless a shape
 *  fills itself. */
const BODIES = {
  // ── the three brains ──
  you: '<circle cx="12" cy="12" r="3.3" fill="currentColor" stroke="none"/><circle cx="4.8" cy="5.6" r="1.9"/><circle cx="19.2" cy="6.4" r="1.9"/><circle cx="6" cy="19" r="1.9"/><circle cx="18.6" cy="18" r="1.9"/><path d="M6.3 7l3.2 2.8M17.6 7.6l-3.1 2.6M7.4 17.6l2.4-3.2M17.2 16.6l-2.6-2.4"/>',
  team: '<circle cx="12" cy="5" r="2.6"/><circle cx="4.8" cy="17.6" r="2.6"/><circle cx="19.2" cy="17.6" r="2.6"/><path d="M10.7 7.3l-4.6 8M13.3 7.3l4.6 8M7.4 17.6h9.2"/><circle cx="12" cy="13.4" r="1.7" fill="currentColor" stroke="none"/>',
  agents: '<circle cx="12" cy="12" r="3.3" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="9.4" ry="4.4" transform="rotate(-30 12 12)"/><circle cx="19.6" cy="6.4" r="2" fill="currentColor" stroke="none"/><circle cx="4.4" cy="17.6" r="1.4"/>',
  // ── kinds of things ──
  page: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  source: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M12 10v7M9 14.2l3 2.8 3-2.8"/>',
  domain: '<path d="M12 3.5l8.5 4.6L12 12.7 3.5 8.1z"/><path d="M3.5 12.2l8.5 4.6 8.5-4.6M3.5 16.2l8.5 4.6 8.5-4.6"/>',
  project: '<path d="M5 21V4"/><path d="M5 4.5h12.5l-2.4 4.2 2.4 4.3H5"/>',
  harness: '<rect x="3" y="4.5" width="18" height="15" rx="2.6"/><path d="M7 9.5l3 2.6-3 2.6M12.5 15h4.5"/>',
  // v4.17.0 (§3.6): the Curator itself — a route's mark for "through The Curator" (Backup, a lane), never a state.
  curator: '<path d="M17.6 7.1A7.6 7.6 0 1 0 17.6 16.9"/><circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none"/>',
  // v4.21.0 (owner H4): a folder — a skills folder on this computer (it replaced the markdown glyph, which named a file).
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  // v4.24.0: an app on this computer (never one of your computers).
  window: '<rect x="3" y="4.5" width="18" height="15" rx="2.6"/><path d="M3 9h18M6 6.8h.01M8.4 6.8h.01"/>',
  computer: '<rect x="4.5" y="5" width="15" height="10.5" rx="1.6"/><path d="M2.5 19h19"/>',
  // v4.21.0: Home's map — a phone (Claude and ChatGPT on your phone and the web) and your cloud.
  phone: '<rect x="7" y="2.8" width="10" height="18.4" rx="2.2"/><path d="M10.6 18h2.8"/>',
  cloud: '<path d="M7 18.5h10.2a4.3 4.3 0 0 0 .6-8.56A6 6 0 0 0 6.3 9.6 4.5 4.5 0 0 0 7 18.5z"/>',
  // v4.22.0: what stands in your cloud, and what travels there (shared/live-steps.js).
  server: '<path d="M12 3.2l8 4.3v9l-8 4.3-8-4.3v-9z"/><path d="M4 7.5l8 4.3 8-4.3M12 11.8v9"/>',
  storage: '<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>',
  ask: '<path d="M9 9.3a3 3 0 1 1 4.3 2.7c-.9.5-1.3 1-1.3 2M12 17.5v.1"/>',
  tick: '<path d="M5.5 12.5l4.3 4.3 8.7-9.5"/>',
  // ── actions and records ──
  handoff: '<circle cx="5.5" cy="12" r="2.6"/><circle cx="18.5" cy="12" r="2.6"/><path d="M8.3 12h7M12.6 9.2l2.8 2.8-2.8 2.8"/>',
  repair: '<path d="M15.2 3.6a5 5 0 0 0-4.7 6.6L3.8 16.9a1.9 1.9 0 0 0 2.7 2.7l6.7-6.7a5 5 0 0 0 6.6-4.7l-3 1.2-2.4-2.4z"/>',
  spark: '<path d="M11 3.2c.6 4.4 2.2 6 6.6 6.6-4.4.6-6 2.2-6.6 6.6-.6-4.4-2.2-6-6.6-6.6 4.4-.6 6-2.2 6.6-6.6z"/><path d="M18.6 14.6c.25 1.8.9 2.45 2.7 2.7-1.8.25-2.45.9-2.7 2.7-.25-1.8-.9-2.45-2.7-2.7 1.8-.25 2.45-.9 2.7-2.7z"/>',
  choice: '<path d="M12 3v6M12 9l-6 6M12 9l6 6"/><circle cx="6" cy="18" r="2.4"/><circle cx="18" cy="18" r="2.4"/>',
  sync: '<path d="M19.5 12a7.5 7.5 0 0 1-13 5.1M4.5 12a7.5 7.5 0 0 1 13-5.1"/><path d="M17.8 3.2v3.9h-3.9M6.2 20.8v-3.9h3.9"/>',
  // ── plain text and git ──
  markdown: '<rect x="2.5" y="6" width="19" height="12" rx="2.2"/><path d="M6 15V9l2.5 3 2.5-3v6M16 9v6M13.8 12.9l2.2 2.2 2.2-2.2"/>',
  git: '<circle cx="6.5" cy="5.5" r="2"/><circle cx="6.5" cy="18.5" r="2"/><circle cx="17.5" cy="8" r="2"/><path d="M6.5 7.5v9M17.5 10c0 4-5 3.2-9.6 7"/>',
  // ── people and access ──
  person: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.9-3.8 3.7-5.6 7-5.6s6.1 1.8 7 5.6"/>',
  invite: '<circle cx="10" cy="8" r="3.6"/><path d="M3.5 20c.9-3.8 3.4-5.6 6.5-5.6 1.6 0 3 .5 4.2 1.3M18.5 13v6M15.5 16h6"/>',
  key: '<circle cx="8" cy="15.5" r="4"/><path d="M11 12.5l8.5-8.5M16.5 7l2.2 2.2M14.3 9.2l1.8 1.8"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  // ── movement ──
  send: '<path d="M12 19V5M6.5 10.5L12 5l5.5 5.5"/>',
  pull: '<path d="M12 5v14M6.5 13.5L12 19l5.5-5.5"/>',
  // ── navigation and misc ──
  chat: '<path d="M4 5.5h16v10.5H9.5L4 20z"/>',
  home: '<path d="M3.5 11L12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 14h9l1-14M10.3 10.5v6M13.7 10.5v6"/>',
  gear: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.6"/><path d="M19 12h2.2M17 17l1.5 1.5M12 19v2.2M7 17l-1.5 1.5M5 12h-2.2M7 7l-1.5-1.5M12 5v-2.2M17 7l1.5-1.5"/>',   // the rail's cog (v4.24.1): its rays once stood free of the ring, and it read as the sun of the light theme
  sliders: '<path d="M4 8h8.9M18.1 8H20M4 16h1.9M11.1 16H20"/><circle cx="15.5" cy="8" r="2.6"/><circle cx="8.5" cy="16" r="2.6"/>',
  merge: '<circle cx="6" cy="5.5" r="2"/><circle cx="6" cy="18.5" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 7.5v9M6 8c0 3 4 4 10 4"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8h.01"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  more: '<circle cx="6" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  search: '<path d="M16 16l4 4"/><circle cx="11" cy="11" r="6.5"/>',
  // Amendment 7 (owner Q2, 2026-12-06): ONE entry — a loop with its rope; used only where a count selects pages and for the map's Select tool
  lasso: '<ellipse cx="12" cy="9.5" rx="8.4" ry="5.4"/><path d="M9.4 14.6c-.9 2.1-.3 4.1 2 5.1 1.5.6 3 .1 3.7-1"/>',
  // A33 (v4.17.1): the Setup panel's ONE width toggle — arrows out (make it wide), arrows in to a bar (make it narrow again)
  widen: '<path d="M3 12h18M8 7l-5 5 5 5M16 7l5 5-5 5"/>',
  narrow: '<path d="M12 4v16M2.5 12h6.5M5 8l4 4-4 4M21.5 12H15M19 8l-4 4 4 4"/>',
  // v4.24.1: the map's own bar
  move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  layers: '<path d="M12 4l9 5-9 5-9-5zM3 14l9 5 9-5"/>',
  minus: '<path d="M5 12h14"/>',
  full: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
};

/** The closed set, in the order the kit page shows it. */
export const ICON_NAMES = Object.freeze(Object.keys(BODIES));

/** What each icon names — the kit page's caption and the docs' table. */
export const ICON_MEANS = Object.freeze({
  you: 'your brain', team: 'team’s brain', agents: 'agents’ brain',
  page: 'page', source: 'source', domain: 'domain', project: 'project', harness: 'agent harness in the terminal', curator: 'the Curator', folder: 'folder', window: 'app on this computer', computer: 'computer', phone: 'phone and web', cloud: 'your cloud',
  server: 'your server', storage: 'storage', globe: 'web address', ask: 'a question', tick: 'an answer',
  handoff: 'save / handoff', repair: 'repair', spark: 'AI suggestion', choice: 'your choice', sync: 'sync',
  markdown: 'markdown', git: 'git', person: 'person', invite: 'invite', key: 'key', lock: 'lock',
  send: 'send', pull: 'pull', chat: 'chat', home: 'home', trash: 'trash', gear: 'settings', sliders: 'preferences', merge: 'merge', undo: 'undo',
  link: 'link', info: 'info', chev: 'opens', down: 'expand', more: 'more', x: 'close', plus: 'add',
  copy: 'copy', ext: 'external', clock: 'time', search: 'search', lasso: 'select pages',
  widen: 'make wider', narrow: 'make narrower',
  move: 'move the map', layers: 'map layers', minus: 'zoom out', full: 'full screen',
});

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** Whether `name` is in the set. */
export function isIcon(name) {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(BODIES, name);
}

/** The bare glyph body (for a part that draws it inside its own <svg>). */
export function iconBody(name) {
  if (!isIcon(name)) throw new Error('icon: unknown icon "' + name + '" (the set is closed: ' + ICON_NAMES.join(', ') + ')');
  return BODIES[name];
}

/**
 * @param {string} name  one of ICON_NAMES
 * @param {{size?: number, label?: string}} [o]
 * @returns {string} HTML
 */
export function icon(name, o) {
  const body = iconBody(name);
  const opts = o || {};
  const size = Number.isFinite(opts.size) && opts.size > 0 ? Math.round(opts.size) : 16;
  const label = typeof opts.label === 'string' && opts.label.trim() ? opts.label.trim() : '';
  return '<svg class="kit-ic" data-icon="' + name + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false"' +
    (label ? ' role="img" aria-label="' + escapeHtml(label) + '"' : ' aria-hidden="true"') + '>' + body + '</svg>';
}
