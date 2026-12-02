/**
 * shared/diff.js — THE INSTRUCTION DIFFERENCE, COLOURLESS (kit v2 addition,
 * Projects round 3, P7-8 / P7-14, owner-approved 2026-12-02; mockups e1, e2).
 *
 * It draws the word-level difference the setup check computes for an
 * instruction block (src/brain/setup-check.js compareBlock):
 *   diff = { added: [{text, after, negation?}], missing: [{text, after}],
 *            changed: [{from, to}], addedRuns, addedWords, missingRuns,
 *            missingWords, changedWords, omittedRuns, omittedWords,
 *            truncated, domainMissing }
 * NO COLOUR says good or bad: a GUTTER WORD says whose line it is —
 *   yours    words in the file that are not in The Curator's current text
 *            (the owner's own edits: kept, never "old"). A run that says
 *            not / never / skip… (`negation`) is drawn FIRST and says so:
 *            it may turn an instruction around;
 *   changed  a word of The Curator's text written differently (emphasis or
 *            punctuation set aside): “from” → “to”;
 *   current  words of The Curator's current text the file lacks (what an
 *            update brings in).
 * Each line says where it sits ("after “…the last words”"). At most `max`
 * lines (default 8), every kind keeping a place; the rest — including what
 * the server itself left out (`omittedRuns`) and the runs beyond the ones it
 * lists (`addedRuns`, `missingRuns`, `changedWords`) — are COUNTED in a last
 * line, never dropped silently.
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
const whole = (n) => (Number.isInteger(n) && n >= 0 ? n : null);

export const DIFF_WORDS = Object.freeze({ yours: 'yours', changed: 'changed', current: 'current', file: 'in your file', oldCurator: 'old Curator words' });

/**
 * Audit M3: on a block that is NOT current, the file-side words are not
 * necessarily the owner's — an old block carries The Curator's own retired
 * words (get_working_state, scope "main"…). Those are labelled "old Curator\n * words" (they go with the update); the rest "in your file". "yours" is said
 * only of a CURRENT block's additions.
 */
export const OLD_CURATOR_RE = /\b(get_working_state|get_project_context|save_working_state|list_projects|get_index|search_wiki|compile_to_wiki|scope\s*[:=]?\s*["'\u201c]|working state|handoff|The Curator)\b/i;
export const DIFF_MAX_LINES = 8;
/** The words a negation line carries (it may turn an instruction around). */
export const NEGATION_NOTE = 'says not / never — check it still means what you want';

/** Whether a changed run differs only in punctuation (`"decision,"` →
 *  `"decision"`): the same letters and digits in the same order. Such a run
 *  is noise on the list; it still counts in "…and N more" (integration fix,
 *  orchestrator screen comparison 2026-12-02). Emphasis markers (* _ `) are
 *  NOT punctuation here: "save_working_state" → "**save_working_state**" is
 *  a word written differently and stays on the list. */
export function punctuationOnly(from, to) {
  const core = (s) => String(s == null ? '' : s).replace(/[^\p{L}\p{N}*_`]+/gu, '');
  return String(from) !== String(to) && core(from) === core(to);
}

/** The lines a diff draws, by kind, in order (negations first among yours). */
export function diffLines(diff, show) {
  const d = diff && typeof diff === 'object' ? diff : {};
  const want = show === 'yours' || show === 'current' ? show : 'both';
  const old = !!(d && d.__old);
  const yours = want === 'current' ? [] : (Array.isArray(d.added) ? d.added : []).filter((x) => x && str(x.text))
    .map((x) => ({ who: old ? (OLD_CURATOR_RE.test(x.text) ? 'oldCurator' : 'file') : 'yours', text: x.text, after: str(x.after), negation: x.negation === true }))
    .sort((a, b) => (b.negation ? 1 : 0) - (a.negation ? 1 : 0));
  const changed = want === 'yours' ? [] : changedRuns(d).filter((x) => !punctuationOnly(x.from, x.to));
  const current = want === 'yours' ? [] : (Array.isArray(d.missing) ? d.missing : []).filter((x) => x && str(x.text))
    .map((x) => ({ who: 'current', text: x.text, after: str(x.after) }));
  return { yours, changed, current };
}

/** Every changed run the check listed, punctuation-only ones included. */
function changedRuns(d) {
  return (Array.isArray(d.changed) ? d.changed : []).filter((x) => x && (str(x.from) || str(x.to)))
    .map((x) => ({ who: 'changed', from: str(x.from), to: str(x.to) }));
}

/** How many runs of each kind the check found in all (listed or not). */
export function diffTotals(diff, show) {
  const d = diff && typeof diff === 'object' ? diff : {};
  const l = diffLines(d, show);
  const want = show === 'yours' || show === 'current' ? show : 'both';
  const addedAll = want === 'current' ? 0 : Math.max(l.yours.length, whole(d.addedRuns) ?? (l.yours.length + (whole(d.omittedRuns) || 0)));
  const listed = changedRuns(d).length;
  const changedAll = want === 'yours' ? 0 : Math.max(listed, whole(d.changedWords) ?? listed);
  const currentAll = want === 'yours' ? 0 : Math.max(l.current.length, (whole(d.missingRuns) ?? l.current.length) + (d.domainMissing ? 1 : 0));
  return { yours: addedAll, changed: changedAll, current: currentAll };
}

export function wordDiff(o) {
  const opts = o || {};
  const l = diffLines(opts.old ? { ...(opts.diff || {}), __old: true } : opts.diff, opts.show);
  const max = Number.isInteger(opts.max) && opts.max > 0 ? opts.max : DIFF_MAX_LINES;
  // Every kind keeps a place: negations always first; then each kind gets its
  // share of what is left, in the order yours · changed · current.
  const pick = { yours: [], changed: [], current: [] };
  const kinds = ['yours', 'changed', 'current'].filter((k) => l[k].length);
  let left = max;
  for (const x of l.yours.filter((y) => y.negation)) if (left > 0) { pick.yours.push(x); left--; }
  const share = kinds.length ? Math.max(1, Math.floor(left / kinds.length)) : 0;
  for (const k of kinds) {
    const pool = l[k].filter((x) => !pick[k].includes(x));
    for (const x of pool.slice(0, share)) if (left > 0) { pick[k].push(x); left--; }
  }
  for (const k of kinds) for (const x of l[k]) if (left > 0 && !pick[k].includes(x)) { pick[k].push(x); left--; }
  const shown = pick.yours.concat(pick.changed, pick.current);
  const totals = diffTotals(opts.diff, opts.show);
  const hidden = (totals.yours - pick.yours.length) + (totals.changed - pick.changed.length) + (totals.current - pick.current.length);
  if (!shown.length && !(hidden > 0)) return '';
  // Fix round B (gate #3): markdown's code ticks are not shown (“`get_working_state`” → “get_working_state”).
  const tick = (s) => escapeHtml(String(s == null ? '' : s).replace(/\\?`/g, ''));
  const line = (x) => '<div class="kit-diff-l is-' + x.who + (x.negation ? ' is-negation' : '') + '"><span class="kit-diff-who">' + DIFF_WORDS[x.who] + '</span>'
    + '<span class="kit-diff-text">' + (x.who === 'changed'
      ? '“' + tick(x.from) + '” → “' + tick(x.to) + '”'
      : '“' + tick(x.text) + '”'
        + (x.negation ? '<span class="kit-diff-after">' + escapeHtml(NEGATION_NOTE) + '</span>' : '')
        + (x.after ? '<span class="kit-diff-after">after “…' + escapeHtml(x.after) + '”</span>' : ''))
    + '</span></div>';
  return '<div class="kit-diff" data-part="diff"' + (str(opts.label) ? ' aria-label="' + escapeHtml(opts.label) + '"' : '') + '>'
    + shown.map(line).join('')
    + (hidden > 0
      ? '<div class="kit-diff-l is-gap"><span class="kit-diff-who"></span><span class="kit-diff-text">…and ' + hidden + ' more not shown</span></div>'
      : '')
    + '</div>';
}
