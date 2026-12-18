/**
 * shared/travel.js — v4.17.0 (package K). A KIT PART: the "how this travels"
 * view — this computer, the other computers (each "as of …"), and the three
 * lanes (The Curator through GitHub · git · this computer only), drawn from
 * `GET /api/setup/connect/travel` (contract §3.6).
 *
 *   travelHtml(model, { pro?, now? }) → HTML
 *   wireTravel(root, onFix)           → the broken lane's "Fix in Setup" door
 *
 * RULES (each one has a measured guard in scripts/test-travel-view.js):
 *  · MOTION ONLY FROM A REAL EVENT. A lane draws its moving dot only when its
 *    `moved` is non-null (the server fills it from the sync history's last
 *    pull / backup, or a git file newer here after the person's own fetch).
 *    No event → a still lane; there is no idle animation and no pulse element
 *    at all. The dot runs once, never loops, and is still under
 *    prefers-reduced-motion. The view never polls (the page re-reads it on
 *    `curator:setup-changed`, when a Backup run finishes, and on a re-render).
 *  · v4.19.0 (F12, picture 12): EACH WAY SAYS ITS OWN TIME ONCE. With the fast
 *    lane on there are two ways through GitHub, each with its own `title` and
 *    words: "Kept in step" says its last check, "Backup" the last backup. A
 *    computer that is kept in step (`via: 'lane'`) says its newest change
 *    ("last change 4 min ago": `changeAt`, else `laneAt`), never a check.
 *    The head carries no second sentence about any of them.
 *  · The app-closed note is ALWAYS drawn ("The Curator carries changes while
 *    it is open."): the page never lets a person believe a closed app keeps
 *    computers in step. If the model carries none, the default is drawn.
 *  · A lane is NEVER coloured by its route. Neutral for all three; the only
 *    tone any lane can wear is a broken one's ◆ line, which comes with its
 *    words and a "Fix in Setup" door (a warning is never colour alone).
 *  · Another computer's facts are always "as of …" (its clock, its backup).
 *  · Both layouts carry the same facts: Pro swaps in the Pro words of the
 *    header and of a moved event; nothing else is Pro-only.
 *
 * DOM-free (returns a string); wireTravel needs a DOM node. Escape-first.
 */

import { icon } from './icons.js';
import { fmtAgeSkew } from './format.js';
import { linkButton } from './button.js';
import { ROUTES, ICON_OF_ROUTE } from './route.js';
import { vocabFault } from './status.js';
import { LAST_CHANGE, KEPT_IN_STEP, KEEP_COMPUTERS_IN_STEP } from './words.js';

export const APP_CLOSED_DEFAULT = 'The Curator carries changes while it is open.';
/** What a lane is called, by route (the page says the same three names everywhere). */
export const LANE_TITLES = Object.freeze({ curator: 'The Curator', git: 'The project’s repository', here: 'This computer only' });
const FIX_SUFFIX = / · Fix in Setup$/;

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' ? v : '');
const words = (w, pro) => {
  if (typeof w === 'string') return w;
  if (!w || typeof w !== 'object') return '';
  return pro === true ? str(w.pro) || str(w.simple) : str(w.simple) || str(w.pro);
};

function computerHtml(c, other, now, laneOn) {
  const name = str(c && c.name) || 'A computer';
  const glyph = icon('computer', { size: 14 });
  if (!other) {
    return '<div class="kit-travel-pc" data-travel-computer="here"><b>' + glyph + '<span>' + escapeHtml(name) + '</span></b>' +
      '<span>this computer' + (c && c.live === false ? '' : ' · live') + '</span></div>';
  }
  // Kept in step by the fast lane: when its newest change was made, never "as of a backup".
  if (laneOn && c && (c.via === 'lane' || c.route === 'lane')) {
    const at = c.changeAt || c.laneAt || c.asOf;
    const lage = at ? fmtAgeSkew(at, now) : null;
    return '<div class="kit-travel-pc is-other" data-travel-computer="other" data-travel-lane="1"><b><span>' + escapeHtml(name) + '</span>' + glyph + '</b>' +
      '<span>' + escapeHtml(LAST_CHANGE(lage)) + '</span></div>';
  }
  const age = c && c.asOf ? fmtAgeSkew(c.asOf, now) : null;
  const via = c && c.via === 'backup' ? ' · via Backup' : '';
  return '<div class="kit-travel-pc is-other" data-travel-computer="other"><b><span>' + escapeHtml(name) + '</span>' + glyph + '</b>' +
    '<span>' + escapeHtml(age ? 'as of ' + age : 'as of a time not known') + via + '</span></div>';
}

/** A way's name: its own (`title`), else its route's. Nothing is "kept in step" before something arrived (F4). */
function laneTitle(l, pro) {
  const t = l.title ? words(l.title, pro) : '';
  if (l.id === 'lane' && l.connection && l.connection !== 'ok' && l.connection !== 'quiet') return KEEP_COMPUTERS_IN_STEP;
  return t || LANE_TITLES[l.route];
}

function laneHtml(l, pro, now, i) {
  if (!l || typeof l !== 'object' || ROUTES.indexOf(l.route) === -1) {
    vocabFault('travel: unknown lane route "' + (l && l.route) + '" (' + ROUTES.join(', ') + ')');
    return '';
  }
  const route = l.route;
  const broken = l.state === 'broken';
  const off = l.state === 'off';
  const carries = Array.isArray(l.carries) ? l.carries.map(str).filter(Boolean) : [];
  const m = l.moved && typeof l.moved === 'object' ? l.moved : null;
  const through = str(l.through);
  // The track: two ends, the way between them. "here" never leaves the computer.
  let track = '<span class="kit-lane-end is-l"></span><span class="kit-lane-end is-r"></span>';
  if (route === 'here') track += '<span class="kit-lane-stay">stays here</span>';
  else if (through) track += '<span class="kit-lane-hub">' + escapeHtml(through) + '</span>';
  // A dot moves ONLY from a real event, once, and rests at the far end.
  if (m && !broken) track += '<span class="kit-lane-pulse" data-travel-moved="1"></span>';
  const title = laneTitle(l, pro);
  const said = l.words ? words(l.words, pro) : '';
  // "Kept in step" heads the line, so the line below does not say it again.
  const status = title.toLowerCase() === KEPT_IN_STEP && said.indexOf(KEPT_IN_STEP + ' · ') === 0 ? said.slice(KEPT_IN_STEP.length + 3) : said;
  let problem = '';
  if (status) {
    const fixable = broken && l.fix && typeof l.fix === 'object';
    const text = fixable ? status.replace(FIX_SUFFIX, '') : status;
    problem = '<p class="kit-lane-problem' + (broken ? ' is-broken' : '') + '" data-travel-problem="' + (broken ? 'broken' : off ? 'off' : 'note') + '"' + (broken ? ' role="status"' : '') + '>' +
      (broken ? '<span class="kit-lane-need" aria-hidden="true"></span>' : '') + '<span>' + escapeHtml(text) + '</span>' +
      (fixable ? ' · ' + linkButton({ label: 'Fix in Setup', attrs: { 'data-travel-fix': JSON.stringify(l.fix), 'data-travel-lane': String(i) } }) : '') + '</p>';
  }
  const movedLine = m && !broken && (words(m.what, pro))
    ? '<p class="kit-lane-moved" data-travel-moved-words="1"><span>' + escapeHtml(words(m.what, pro)) + '</span>' +
      (m.at ? '<span>' + escapeHtml(fmtAgeSkew(m.at, now) || '') + '</span>' : '') + '</p>'
    : '';
  return '<div class="kit-lane' + (route === 'here' ? ' is-local' : '') + (broken ? ' is-broken' : '') + (off ? ' is-off' : '') + '" data-lane="' + route + '" data-lane-state="' + escapeHtml(str(l.state) || 'ok') + '">' +
    '<div class="kit-lane-h"><span class="kit-route" data-route="' + route + '">' + icon(ICON_OF_ROUTE[route], { size: 14 }) + '<b>' + escapeHtml(title) + '</b></span>' +
    '<span class="kit-lane-what">' + escapeHtml(carries.join(' · ')) + '</span></div>' +
    '<div class="kit-lane-track" aria-hidden="true">' + track + '</div>' + movedLine + problem + '</div>';
}

/**
 * @param {*} model  the travel route's answer, verbatim
 * @param {{pro?: boolean, now?: number}} [o]
 * @returns {string} HTML
 */
export function travelHtml(model, o = {}) {
  const m = model && typeof model === 'object' ? model : {};
  const pro = o.pro === true;
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const others = Array.isArray(m.others) ? m.others : [];
  const lanes = Array.isArray(m.lanes) ? m.lanes : [];
  const note = words(m.appClosedNote, pro) || APP_CLOSED_DEFAULT;
  // The grid is "this computer" and one tile per other computer (none → none).
  // The fast lane is read only when it is on.
  const laneOn = !!(m.lane && typeof m.lane === 'object' && m.lane.on === true);
  const pcs = computerHtml(m.here, false, now, false) + others.map((c) => computerHtml(c, true, now, laneOn)).join('');
  return '<section class="kit-travel" data-travel aria-label="How this travels">' +
    '<div class="kit-travel-h"><span>How it travels</span></div>' +
    '<div class="kit-travel-pcs' + (others.length ? '' : ' is-alone') + '">' + pcs + '</div>' +
    lanes.map((l, i) => laneHtml(l, pro, now, i)).join('') +
    '<p class="kit-travel-note" data-travel-closed-note="1">' + escapeHtml(note) + '</p>' +
  '</section>';
}

/** THE SAME ANSWER IN ONE LINE (v4.20.0): the first way's own words, and whether any way is broken (then the picture is drawn, never this line). */
export function travelLine(model, o = {}) {
  const lanes = (model && Array.isArray(model.lanes) ? model.lanes : []).filter((l) => l && typeof l === 'object');
  const first = lanes.find((l) => l.route !== 'here' && l.state !== 'off') || null;
  const said = first && first.words ? words(first.words, o.pro === true) : '';
  const title = first ? laneTitle(first, o.pro === true) : '';
  return { broken: lanes.some((l) => l.state === 'broken'), words: said ? (said.toLowerCase().indexOf(title.toLowerCase()) === 0 ? said : title + ' · ' + said) : 'How it travels' };
}

/** Wire the view's one control: a broken lane's "Fix in Setup" door. @param {ParentNode} root @param {(target: *) => void} onFix */
export function wireTravel(root, onFix) {
  if (!root || typeof root.addEventListener !== 'function') return;
  root.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-travel-fix]') : null;
    if (!b) return;
    let target = null;
    try { target = JSON.parse(b.getAttribute('data-travel-fix')); } catch (_) { target = null; }
    if (target && typeof onFix === 'function') onFix(target);
  });
}
