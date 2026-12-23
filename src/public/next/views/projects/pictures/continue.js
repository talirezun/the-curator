// views/projects/pictures/continue.js — PRO'S PROJECT PAGE without a plan: THE LAST HANDOFF, AND WHO CAN CONTINUE FROM IT
// (v4.22.0's first picture, back in v4.24.0 by the owner's yes). Left the last handoff in the agent's own words, as
// Default's card shows it; a line to each agent that can go on from it on this computer, with its state. A missing step
// is its amber press into Setup; the agent's row opens "Which agent can continue here".
// It stands INSTEAD of the card "The last handoff", so nothing is said twice. DOM-FREE.

import { linkButton } from '../../../shared/button.js';
import { fmtCount } from '../../../shared/format.js';
import { picksHtml } from '../../../shared/handoff.js';
import { EVERY_SAVE } from '../../../shared/words.js';
import { skeletonRows } from '../../../shared/skeleton.js';
import { LAST_HANDOFF, READ_IT_ALL, lastWords } from '../page.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v) => (typeof v === 'string' ? v.trim() : '');

/** The handoff's own words, as page.js lastHandoffHtml writes them. */
function wordsHtml(m) {
  const waiting = m.text === null || m.text === undefined;
  const w = waiting ? null : lastWords(m.text);
  const md = typeof m.md === 'function' ? m.md : (t) => '<p>' + esc(t) + '</p>';
  const body = w && (w.stands || w.next)
    ? (w.stands ? '<div class="prj-last-text">' + md(w.stands) + '</div>' : '')
      + (w.next ? '<div class="prj-last-text prj-last-next"><b>Next:</b> ' + md(w.next).replace(/^<p>/, '<span>').replace(/<\/p>\s*$/, '</span>') + (w.more ? ' <span class="prj-sub">and ' + fmtCount(w.more) + ' more</span>' : '') + '</div>' : '')
    : (str(m.headline) ? '<p class="prj-last-text">' + esc(m.headline) + '</p>' : waiting ? '' : '<p class="prj-sub">This handoff is empty.</p>') + (waiting ? skeletonRows(1) : '');
  return '<div class="pp-last"' + (waiting ? ' aria-busy="true"' : '') + '><p class="prj-last-by">' + esc(m.by || '') + '</p>' + body
    + '<p class="prj-last-all">' + (w && w.cut ? '<span class="prj-sub">Only the beginning is shown.</span> ' : '') + linkButton({ label: READ_IT_ALL, attrs: { 'data-kit-row-open': 'note:latest', id: m.targetId || 'mem-ws-active', 'aria-haspopup': 'dialog', 'aria-label': READ_IT_ALL + ': the whole of the last handoff' } }) + '</p></div>';
}

/**
 * m = { last: page.js lastHandoffHtml's own input, picks: model.js harnessPicks(), checking } → '' without a handoff.
 * Every row opens the panel of all agents; its state keeps its own door into Setup.
 */
export function whoCanContinueHtml(m) {
  if (!m || !m.last) return '';
  const picks = (Array.isArray(m.picks) ? m.picks : []).map((p) => ({ ...p, openId: 'agents', ...(m.checking && p.kind === 'ready' ? { kind: 'working', word: 'Checking…', door: null } : {}) }));
  return '<section class="pp-continue" aria-label="' + esc(LAST_HANDOFF) + ' and who can continue"><div class="prj-eyebrow-bar"><h2 class="prj-eyebrow" id="prj-now-h" tabindex="-1">' + esc(LAST_HANDOFF) + '</h2><span class="prj-eyebrow-aside">'
    + linkButton({ label: EVERY_SAVE, attrs: { 'data-kit-row-open': 'history', id: 'prj-history-open', 'aria-haspopup': 'dialog' } }) + '</span></div>'
    + '<div class="kit-ho' + (picks.length ? '' : ' is-alone') + '"><div class="kit-ho-main">' + wordsHtml(m.last) + picksHtml(picks, 'Who can continue on this computer') + '</div></div></section>';
}
