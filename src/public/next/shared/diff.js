/**
 * shared/diff.js — THE INSTRUCTION DIFFERENCE, COLOURLESS (kit v2 addition,
 * Projects round 3, P7-8 / P7-14, owner-approved 2026-12-02; mockups e1, e2).
 *
 * It draws the bounded word-level difference the setup check already
 * computes for an instruction block (src/brain/setup-check.js compareBlock:
 * `diff = { added: [{text, after}], missing: [{text, after}], addedWords,
 * missingWords, truncated, domainMissing }`). NO COLOUR says good or bad: a
 * GUTTER WORD says whose line it is —
 *   yours    words in the file that are not in The Curator's current text
 *            (the owner's own edits: kept, never "old");
 *   current  words of The Curator's current text the file lacks (what an
 *            update brings in).
 * Each line says where it sits ("after “…the last words”") on a quiet second
 * line. At most `max` lines (default 8); the rest are counted, never dropped
 * silently.
 *
 *   wordDiff({ diff, show?: 'yours'|'current'|'both', max?, label? })
 *
 * The text is the user's own file content: every byte is escaped. DOM-free.
 */

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

export const DIFF_WORDS = Object.freeze({ yours: 'yours', current: 'current' });
export const DIFF_MAX_LINES = 8;

/** The lines a diff draws, in order: the owner's edits, then what is missing. */
export function diffLines(diff, show) {
  const d = diff && typeof diff === 'object' ? diff : {};
  const want = show === 'yours' || show === 'current' ? show : 'both';
  const out = [];
  if (want !== 'current') for (const x of Array.isArray(d.added) ? d.added : []) if (x && str(x.text)) out.push({ who: 'yours', text: x.text, after: str(x.after) });
  if (want !== 'yours') for (const x of Array.isArray(d.missing) ? d.missing : []) if (x && str(x.text)) out.push({ who: 'current', text: x.text, after: str(x.after) });
  return out;
}

export function wordDiff(o) {
  const opts = o || {};
  const all = diffLines(opts.diff, opts.show);
  const max = Number.isInteger(opts.max) && opts.max > 0 ? opts.max : DIFF_MAX_LINES;
  // Both kinds keep a place when both exist: ten additions never hide the
  // one line of The Curator's text that is missing.
  const yours = all.filter((l) => l.who === 'yours');
  const cur = all.filter((l) => l.who === 'current');
  const curTake = yours.length && cur.length ? Math.min(cur.length, Math.max(Math.ceil(max / 2), max - yours.length)) : Math.min(cur.length, max);
  const shown = yours.slice(0, max - curTake).concat(cur.slice(0, curTake));
  // A server that lists only some runs says how many it left out (a count
  // field, whatever its name ends in): those are counted too, never dropped.
  const d0 = opts.diff && typeof opts.diff === 'object' ? opts.diff : {};
  const leftOut = Object.keys(d0).filter((k) => /(?:LeftOut|Omitted|More)$/.test(k) && Number.isInteger(d0[k]) && d0[k] > 0)
    .filter((k) => opts.show === 'yours' ? /^added/.test(k) : opts.show === 'current' ? /^missing/.test(k) : true)
    .reduce((n, k) => n + d0[k], 0);
  const hidden = all.length - shown.length + leftOut;
  const truncated = !!(opts.diff && opts.diff.truncated === true);
  if (!shown.length) return '';
  return '<div class="kit-diff" data-part="diff"' + (str(opts.label) ? ' aria-label="' + escapeHtml(opts.label) + '"' : '') + '>'
    + shown.map((l) => '<div class="kit-diff-l is-' + l.who + '"><span class="kit-diff-who">' + DIFF_WORDS[l.who] + '</span>'
      + '<span class="kit-diff-text">“' + escapeHtml(l.text) + '”'
      + (l.after ? '<span class="kit-diff-after">after “…' + escapeHtml(l.after) + '”</span>' : '') + '</span></div>').join('')
    + (hidden > 0 || truncated
      ? '<div class="kit-diff-l is-gap"><span class="kit-diff-who"></span><span class="kit-diff-text">'
        + escapeHtml(hidden > 0 ? hidden + ' more not shown' + (truncated ? ', and more not compared' : '') : 'more not compared') + '</span></div>'
      : '')
    + '</div>';
}
