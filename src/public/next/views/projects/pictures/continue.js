// views/projects/pictures/continue.js — PRO'S PROJECT PAGE without a plan: THE LAST HANDOFF, AND WHO CAN CONTINUE FROM IT
// (v4.22.0's first picture, back in v4.24.0 by the owner's yes, as in his picture of 2026-12-23). Left the last handoff:
// its headline, where it stands, what comes next; a line to each agent that can go on from it on this computer, with its
// state. A missing step is its amber press into Setup; the agent's row opens it. It stands INSTEAD of the card "The last
// handoff", so nothing is said twice. DOM-FREE.

import { fmtCount } from '../../../shared/format.js';
import { picksHtml, noteCard } from '../../../shared/handoff.js';
import { handoffSections } from '../handoff-view.js';
import { LAST_HANDOFF, lastWords } from '../page.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v) => (typeof v === 'string' ? v.trim() : '');
/** Markdown as one plain line: the card is a press, the whole text is behind it. */
const plain = (md) => str(md).replace(/^#+\s+/gm, '').replace(/\*\*|__/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '').replace(/\s*\n+\s*/g, ' ');
const items = (body) => str(body).split(/\n(?=\s{0,1}(?:[-*+]|\d+[.)])\s+)/).filter((x) => x.trim()).length;

/** "6 next steps", "2 open questions", "2 more parts" of a handoff's text. */
export function partsWords(text) {
  const parts = handoffSections(text).filter((p) => p.heading && !p.agents && p.body);
  const n = (id) => parts.filter((p) => p.id === id).reduce((t, p) => t + items(p.body), 0);
  const more = parts.filter((p) => !['stands', 'next', 'questions'].includes(p.id)).length;
  const w = (k, one, many) => (k ? fmtCount(k) + ' ' + (k === 1 ? one : many) : '');
  return [w(n('next'), 'next step', 'next steps'), w(n('questions'), 'open question', 'open questions'), w(more, 'more part', 'more parts')].filter(Boolean);
}

/**
 * m = { last: page.js lastHandoffHtml's own input, mono, picks: model.js harnessPicks(), checking } → '' without a handoff.
 */
export function whoCanContinueHtml(m) {
  if (!m || !m.last) return '';
  const l = m.last; const waiting = l.text === null || l.text === undefined;
  const w = waiting ? null : lastWords(l.text);
  const card = noteCard({ mono: m.mono, by: l.by, title: str(l.headline) || (waiting ? 'Reading the handoff…' : 'Saved without a headline'), line: w ? plain(w.stands) : '', next: w ? plain(w.next) : '',
    counts: waiting ? [] : partsWords(l.text), openId: 'note:latest', targetId: l.targetId || 'mem-ws-active' });
  const picks = (Array.isArray(m.picks) ? m.picks : []).map((p) => (m.checking && p.kind === 'ready' ? { ...p, kind: 'working', word: 'Checking…', door: null } : p));
  return '<section class="pp-continue" aria-label="' + esc(LAST_HANDOFF) + ' and who can continue"><div class="prj-eyebrow-bar"><h2 class="prj-eyebrow" id="prj-now-h" tabindex="-1">' + esc(LAST_HANDOFF) + '</h2></div>'
    + '<div class="kit-ho' + (picks.length ? '' : ' is-alone') + '"' + (waiting ? ' aria-busy="true"' : '') + '><div class="kit-ho-main">' + card + picksHtml(picks, 'Who can continue on this computer') + '</div></div></section>';
}
