/**
 * shared/labels.js — TAG · COUNT · FILTER CHIP (kit v2, phase 6 release 6.0).
 *
 * Four small labels, ONE job each (owner decision P6-V7, 2026-12-01). The
 * fourth, the MARKER (a state), is shared/status.js marker().
 *
 *   part     is                 looks                                   where / when
 *   marker   a STATE            shape + colour + word, no box           right end of a row (status.js)
 *   tag      a KIND/attribute   neutral outlined rectangle              beside a title or in the meta line
 *   count    HOW MANY           mono pill; grey = how many exist,       tabs, rail, sidebar rows
 *                               amber ◆ = how many NEED YOU
 *   chip     a FILTER you press round pill, inverted when on            only above a list or table
 *
 *   tag({ label, type?, mono? })       type: 'entity' | 'concept' | 'summary'
 *                                      — the page-type triad's DATA dot, the
 *                                      only colour a tag may carry. Anything
 *                                      else THROWS: a tag is never a state.
 *   count(n, { need?, label? })        n a whole number ≥ 0 (else THROWS).
 *                                      `need: true` is the ONLY way a count
 *                                      turns amber — it says that many need a
 *                                      person to act. `label` is the hidden
 *                                      words a screen reader hears after the
 *                                      figure ("need you", "pages").
 *   filterChip({ id, label, on?, count? })
 *                                      a <button aria-pressed>, data-kit-filter
 *                                      = id. Never a status, never navigation.
 *
 * DOM-free: returns strings.
 */

import { fmtCount } from './format.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

/** The only colours a tag may carry: the page-type triad (a data marker). */
export const TAG_TYPES = Object.freeze(['entity', 'concept', 'summary']);

export function tag(o) {
  const opts = o || {};
  const label = str(opts.label);
  if (!label) throw new Error('tag: a label is required');
  let dot = '';
  if (opts.type !== undefined) {
    if (TAG_TYPES.indexOf(opts.type) === -1) {
      throw new Error('tag: "' + opts.type + '" is not a page type (' + TAG_TYPES.join(', ') + ') — a tag says a kind, never a state');
    }
    dot = '<span class="kit-tag-dot kit-tag-dot-' + opts.type + '" aria-hidden="true"></span>';
  }
  return '<span class="kit-tag' + (opts.mono ? ' kit-tag-mono' : '') + '">' + dot + escapeHtml(label) + '</span>';
}

export function count(n, o) {
  if (!Number.isInteger(n) || n < 0) throw new Error('count: a whole number ≥ 0 is required (got ' + n + ')');
  const opts = o || {};
  const need = opts.need === true;
  const label = str(opts.label) || (need ? (n === 1 ? 'needs you' : 'need you') : '');
  return '<span class="kit-count' + (need ? ' kit-count-need' : '') + '"' + (need ? ' data-state="needs-you"' : '') + '>' +
    (need ? '<span class="kit-count-mark" aria-hidden="true"></span>' : '') +
    fmtCount(n) +
    (label ? '<span class="visually-hidden"> ' + escapeHtml(label) + '</span>' : '') +
  '</span>';
}

export function filterChip(o) {
  const opts = o || {};
  const id = str(opts.id);
  const label = str(opts.label);
  if (!id || !label) throw new Error('filterChip: an id and a label are required');
  const on = opts.on === true;
  const n = opts.count !== undefined && opts.count !== null ? count(opts.count) : '';
  return '<button type="button" class="kit-filter' + (on ? ' is-on' : '') + '" data-kit-filter="' + escapeHtml(id) + '" aria-pressed="' + on + '">' +
    escapeHtml(label) + (n ? ' ' + n : '') + '</button>';
}
