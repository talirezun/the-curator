/**
 * shared/handoff.js — THE HANDOFF PICTURE (kit v2 addition, Projects round 3,
 * P7-1 / P7-10, owner-approved 2026-12-02; mockups a, b, h).
 *
 * It answers ONE question: "will my next session resume, and from what?"
 *
 *   [ the latest note, as a compact card ] ──▶ [ who picks it up on this Mac ]
 *
 *   handoff({ label?, note, picks, picksLabel?, foot? })
 *     note   { by, mono?, title, line?, counts?: [string], openId?, targetId?, size? }
 *            by       "Codex · this Mac · 12 min ago" (text)
 *            mono     the harness monogram ("CX", ≤ 3 letters)
 *            title    the note's headline (clamped to two lines by CSS; the
 *                     full text is in the drawer the card opens)
 *            line     ONE line of the note (clamped to one line)
 *            counts   tags: "3 next steps", "1 open question", "2 more parts"
 *            openId   the row id the card opens (`data-kit-row-open`)
 *            targetId an element id on the card (focus comes back to it)
 *     picks  [{ id, mono, name, sub?, kind, word?, action?, openId }]
 *            one line per agent harness on THIS computer: its state marker
 *            (shared/status.js) with its word — ✓ Resumes · ◆ a reason word ·
 *            ○ Not connected here — an optional quiet action ("Connect…") and
 *            a › that opens its drawer.
 *     foot   TRUSTED HTML (kit buttons): Copy "continue" prompt.
 *
 * THE LINES ARE THE STATES: a solid teal line into a harness that resumes, a
 * dashed amber line into one that needs you, a dashed grey line into one
 * that is off or unknown. The picture (an <svg aria-hidden>) never carries a
 * fact alone: every line's state is the marker WORD on its pick.
 *
 * Phone width (CSS): the card, then a ↓, then the picks.
 *
 * DOM-free: returns a string. Bad data THROWS.
 */

import { marker, stateDoor, inUseNowMark, STATUS_KINDS, safeKind } from './status.js';
import { button, infoTip } from './button.js';
import { tag } from './labels.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const ID_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;
const CHEV = '<svg class="kit-ho-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

/** A monogram tile ("CX"): ≤ 3 letters or digits, else THROWS. */
export function monoTile(mono) {
  const m = str(mono);
  if (m && !/^[A-Za-z0-9]{1,3}$/.test(m)) throw new Error('handoff: a monogram is 1–3 letters (got "' + m + '")');
  return '<span class="kit-ho-mono" aria-hidden="true">' + escapeHtml(m) + '</span>';
}

/** The line tone a pick's state draws (the only amber is needs-you). */
export function lineTone(kind) {
  if (kind === 'ready') return 'done';
  if (kind === 'needs-you') return 'need';
  return 'off';
}

const ROW_H = 46;
const ROW_GAP = 8;

/** The flow lines, from the card's middle to each pick's middle. */
function linesSvg(picks) {
  const n = picks.length;
  const h = n * ROW_H + (n - 1) * ROW_GAP;
  const y0 = h / 2;
  const w = 80;
  let g = '<circle class="kit-ho-origin" cx="2.5" cy="' + y0 + '" r="3.5"/>';
  picks.forEach((p, i) => {
    const y = i * (ROW_H + ROW_GAP) + ROW_H / 2;
    const tone = lineTone(p.kind);
    g += '<path class="kit-ho-line is-' + tone + (tone === 'need' ? ' kit-viz-need' : '') + '" d="M4 ' + y0 + ' C40 ' + y0 + ' 40 ' + y + ' ' + (w - 2) + ' ' + y + '"'
      + (tone === 'done' ? '' : ' stroke-dasharray="3 4"') + ' fill="none" stroke-width="1.8" vector-effect="non-scaling-stroke"/>';
  });
  return '<span class="kit-ho-flow" aria-hidden="true"><svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + g + '</svg>'
    + '<span class="kit-ho-down">↓</span></span>';
}

/** Text with `code marks` drawn as code: escaped first, so nothing else in it is markup. */
export function codeWords(text) {
  return escapeHtml(text).replace(/`([^`\n]{1,200})`/g, '<code>$1</code>');
}

/**
 * THE CARD on the left of the picture: who and when, its headline, its one line.
 *   n = { by, mono, over?, title, line?, next?, counts?, size?, openId?, targetId? }   (`next`: what comes next, on its own line)
 *   `over`    a short word above the title ("Goal", "T-004 · its latest handoff")
 *   no openId → the card opens nothing and is not a control (v4.19.1).
 */
export function noteCard(n, hidden = 'Open the latest handoff: ') {
  const title = str(n.title);
  const openId = str(n.openId);
  const tid = str(n.targetId) && ID_RE.test(n.targetId) ? ' id="' + n.targetId + '"' : '';
  const counts = (Array.isArray(n.counts) ? n.counts : []).filter(str);
  const still = n.still === true;
  return (still ? '<div class="kit-ho-note is-still"' + tid + '>' : '<button type="button" class="kit-ho-note"' + tid + (openId ? ' data-kit-row-open="' + escapeHtml(openId) + '"' : '') + '>' + '<span class="visually-hidden">' + escapeHtml(hidden) + '</span>')
    + '<span class="kit-ho-by">' + (str(n.mono) ? monoTile(n.mono) : '') + '<span>' + escapeHtml(str(n.by)) + '</span>'
      + (str(n.size) ? '<span class="kit-ho-size"> · ' + escapeHtml(n.size) + '</span>' : '') + '</span>'
    + (str(n.over) ? '<span class="kit-ho-over">' + escapeHtml(n.over) + '</span>' : '')
    + '<span class="kit-ho-title">' + codeWords(title) + '</span>'
    + (str(n.line) ? '<span class="kit-ho-line1">' + codeWords(n.line) + '</span>' : '')
    + (str(n.next) ? '<span class="kit-ho-line1"><b>Next:</b> ' + codeWords(n.next) + '</span>' : '')
    + (counts.length ? '<span class="kit-ho-counts">' + counts.map((c) => tag({ label: c })).join('') + '</span>' : '')
    + (still ? '</div>' : CHEV + '</button>');
}

/** WHO GOES ON FROM IT: the lines to them, and one row each. `picks` as handoff() takes them. '' without one. */
export function picksHtml(list, label) {
  const picks = (Array.isArray(list) ? list : []).map((p) => (p && typeof p === 'object' ? { ...p } : p));
  for (const p of picks) {
    if (!p || !str(p.name)) throw new Error('handoff: every pick needs a name');
    p.kind = safeKind('handoff pick', p.kind, STATUS_KINDS);
  }
  return !picks.length ? '' : linesSvg(picks) + '<div class="kit-ho-picks">' + (str(label) ? '<p class="kit-ho-picks-h">' + escapeHtml(label) + '</p>' : '')
      + '<ul class="kit-ho-pick-list">' + picks.map((p) => {
        const a = p.action && typeof p.action === 'object' && str(p.action.label)
          ? button({ kind: 'quiet', size: 'sm', label: p.action.label, attrs: p.action.attrs }) : '';
        const oid = str(p.openId);
        // v4.12.1 (owner F6): the whole row — its › included — is ONE press,
        // the name's button stretched over the row (handoff.css); a quiet
        // action ("Connect…") sits above it and stays its own press.
        // Review (T1 layout): a row with an action OR a state ⓘ puts its state
        // words on their own line under the name, so the row, its › included,
        // always fits its card (one rule, set here, never a :has guess).
        const tipped = p.tip === 'projects.entry-not-found' && str(p.targetId) && ID_RE.test(p.targetId);
        return '<li class="kit-ho-pick' + (p.kind === 'needs-you' ? ' is-need' : '') + (oid ? ' is-open' : '') + (a || tipped ? ' is-two' : '') + '" data-state="' + p.kind + '">'
          + monoTile(p.mono)
          + (oid ? '<button type="button" class="kit-ho-pick-open" data-kit-row-open="' + escapeHtml(oid) + '"' + (str(p.targetId) && ID_RE.test(p.targetId) ? ' id="' + p.targetId + '"' : '') + '>' + escapeHtml(p.name) + '</button>'
            : '<span class="kit-ho-pick-name">' + escapeHtml(p.name) + '</span>')
          + (str(p.sub) ? '<span class="kit-ho-pick-sub" title="' + escapeHtml(p.sub) + '">' + escapeHtml(p.sub) + '</span>' : '<span></span>')
          + '<span class="kit-ho-pick-act">' + a + '</span>'
          + '<span class="kit-ho-pick-state">' + stateDoor(marker(p.kind, p.word !== undefined ? { word: p.word } : undefined), p.door || null, { word: p.word, about: p.name, id: str(p.targetId) ? p.targetId + '-door' : '' })
          // v4.13.0 (owner T1): a state with its own explainer ("Connected · entry not found") carries its ⓘ.
          + (tipped ? '<span class="kit-ho-pick-tip" data-tip-fixed>' + infoTip({ id: p.targetId + '-tip', key: 'projects.entry-not-found' }) + '</span>' : '')
          + (p.live === true ? inUseNowMark() : '') + '</span>'
          + (oid ? CHEV : '<span></span>')
          + '</li>';
      }).join('') + '</ul></div>';
}

export function handoff(o) {
  const opts = o || {};
  const n = opts.note;
  if (!n || typeof n !== 'object') throw new Error('handoff: a handoff is required');
  const title = str(n.title);
  if (!title) throw new Error('handoff: the handoff needs its headline');
  const picks = picksHtml(opts.picks, opts.picksLabel);
  const card = noteCard(n);
  return '<section class="kit-ho' + (picks ? '' : ' is-alone') + '" data-part="handoff" aria-label="' + escapeHtml(str(opts.label) || 'The latest handoff and who can continue from it') + '">'
    + '<div class="kit-ho-main">' + card + picks + '</div>'
    + (typeof opts.foot === 'string' && opts.foot ? '<div class="kit-ho-foot">' + opts.foot + '</div>' : '')
    + '</section>';
}
