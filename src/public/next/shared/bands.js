/**
 * shared/bands.js — THE FIVE-BAND PAGE (kit v2, phase 6 release 6.0; layout
 * grammar, owner-approved 2026-12-01).
 *
 * Every page has five bands, in this order:
 *   1 HEADER     brain kicker · title + ⓘ · ONE sentence (state + the one next
 *                thing) · actions right ("···" for rare verbs)
 *   2 GLANCE     ONE visual component (shared/viz.js) + ≤ 3 figures, the
 *                brain's rule on top. Both modes.
 *   3 NEEDS YOU  an amber band, one row per item: the reason first + ONE fix.
 *                Only when there is anything. Page-level, above the tabs.
 *   4 CONTENT    tabs → sections → one card of rows
 *   5 RECORD     history, folded (the one fold, shared/section.js cur-fold),
 *                dashed, always last. Then the QUIET LINE: the plain-markdown
 *                path with the markdown (or git) glyph, and "More in Pro".
 *
 *   glanceBand({ visual, figures? })     visual: ONE shared/viz.js output
 *                                        (none or two THROWS); ≤ 3 figures
 *                                        [{ label, value, sub? }] (a fourth THROWS).
 *   needsBand({ items: [{ icon?, reason, detail?, fix }] })
 *                                        each item EXACTLY ONE fix (a button
 *                                        or link from shared/button.js); none,
 *                                        or two, THROWS. No items → '' (the
 *                                        band is not drawn).
 *   recordBand({ label, count?, bodyHtml }) folded, closed, cur-fold.
 *   quietLine({ path, kind?, proHint? })  kind 'markdown' (default) | 'git'.
 *                                        `proHint` is TRUSTED HTML (the view's
 *                                        "More in Pro ›" link, composed from
 *                                        kit parts — never typed text).
 *   pageBands({ brain?, place, title, info?, sentence, actions?, more?,
 *               glance?, needs?, tabs?, content?, record?, quiet? })
 *                                        the whole page, on shared/object-page.js.
 *                                        `brain` is optional: Home, Sync and
 *                                        Settings belong to no brain, so they
 *                                        draw the plain kicker (the place) and
 *                                        no data-brain.
 *
 * PAGE RULES pageBands() enforces (a broken page THROWS in development):
 *   · ONE primary button per view.
 *   · THE NEEDS-YOU FIX WINS THE PRIMARY: with a needs-you item on the page,
 *     no primary may sit anywhere OUTSIDE the needs-you band — not in the
 *     header's actions, not in the content (they step down to secondary).
 *   · The glance holds exactly ONE visual and ≤ 3 figures, however it was
 *     composed (a raw string is counted like glanceBand's output).
 *   · The bands come in the order above (object-page.js draws them so).
 *
 * DOM-free: returns strings.
 */

import { objectPage } from './object-page.js';
import { brainKicker, brainOf } from './brains.js';
import { renderFoldRows, renderFoldRow } from './section.js';
import { icon } from './icons.js';
import { count } from './labels.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

export const GLANCE_MAX_FIGURES = 3;

/** How many kit v2 visuals a piece of markup holds. */
export function vizCount(html) {
  return (String(html || '').match(/data-viz="/g) || []).length;
}
/** How many controls (buttons and links) a piece of markup holds. */
export function controlCount(html) {
  return (String(html || '').match(/<button\b|<a\b/g) || []).length;
}
/** How many primary buttons (the shell's `.btn-primary` face), whichever
 *  quotes the class attribute uses. */
export function primaryCount(html) {
  return (String(html || '').match(/\bclass\s*=\s*(?:"[^"]*\bbtn-primary\b|'[^']*\bbtn-primary\b)/g) || []).length;
}
/** How many glance figures a piece of markup holds. */
export function figureCount(html) {
  return (String(html || '').match(/class="kit-band-cell kit-band-fig"/g) || []).length;
}

export function glanceBand(o) {
  const opts = o || {};
  const visual = typeof opts.visual === 'string' ? opts.visual : '';
  const v = vizCount(visual);
  if (v !== 1) throw new Error('glanceBand: exactly ONE visual component (got ' + v + ')');
  const figs = Array.isArray(opts.figures) ? opts.figures : [];
  if (figs.length > GLANCE_MAX_FIGURES) throw new Error('glanceBand: at most ' + GLANCE_MAX_FIGURES + ' figures (got ' + figs.length + ')');
  const cells = figs.map((f) => {
    if (!f || !str(f.label) || (typeof f.value !== 'string' && typeof f.value !== 'number')) throw new Error('glanceBand: a figure needs a label and a value');
    return '<div class="kit-band-cell kit-band-fig"><p class="kit-band-fig-label">' + escapeHtml(f.label) + '</p>' +
      '<p class="kit-band-fig-value">' + escapeHtml(f.value) + '</p>' +
      (str(f.sub) ? '<p class="kit-band-fig-sub">' + escapeHtml(f.sub) + '</p>' : '') + '</div>';
  }).join('');
  return '<section class="kit-band-glance" aria-label="At a glance"><div class="kit-band-cell kit-band-visual">' + visual + '</div>' + cells + '</section>';
}

export function needsBand(o) {
  const items = o && Array.isArray(o.items) ? o.items : [];
  if (!items.length) return '';
  const rows = items.map((it) => {
    const reason = it && str(it.reason);
    if (!reason) throw new Error('needsBand: every item says its reason');
    const fix = it && typeof it.fix === 'string' ? it.fix : '';
    const n = controlCount(fix);
    if (n !== 1) throw new Error('needsBand: every item has exactly ONE fix (got ' + n + ')');
    return '<li class="kit-band-need" data-state="needs-you">' +
      '<span class="kit-band-need-ic">' + icon(it.icon || 'choice', { size: 16 }) + '</span>' +
      '<span class="kit-band-need-text"><span class="kit-band-need-reason">' + escapeHtml(reason) + '</span>' +
        (str(it.detail) ? '<span class="kit-band-need-detail">' + escapeHtml(it.detail) + '</span>' : '') + '</span>' +
      '<span class="kit-band-need-fix">' + fix + '</span></li>';
  }).join('');
  return '<section class="kit-band-needs" data-state="needs-you" aria-label="Needs you">' +
    '<p class="kit-band-needs-head">Needs you ' + count(items.length, { need: true, label: items.length === 1 ? 'item' : 'items' }) + '</p>' +
    '<ul class="kit-band-needs-list">' + rows + '</ul></section>';
}

export function recordBand(o) {
  const opts = o || {};
  const label = str(opts.label) || 'History';
  return '<section class="kit-band-record" aria-label="' + escapeHtml(label) + '">' +
    renderFoldRows(renderFoldRow({ key: str(opts.key) || 'kit-record', label, pill: Number.isInteger(opts.count) ? opts.count : undefined,
      open: false, bodyHtml: typeof opts.bodyHtml === 'string' ? opts.bodyHtml : '' })) + '</section>';
}

export function quietLine(o) {
  const opts = o || {};
  const path = str(opts.path);
  if (!path) throw new Error('quietLine: the plain-markdown path is required');
  const kind = opts.kind === undefined ? 'markdown' : opts.kind;
  if (kind !== 'markdown' && kind !== 'git') throw new Error('quietLine: kind is markdown or git');
  return '<p class="kit-band-quiet"><span class="kit-band-md">' + icon(kind, { size: 15 }) +
    '<span class="visually-hidden">' + (kind === 'git' ? 'Git repository: ' : 'Plain markdown: ') + '</span>' +
    '<code>' + escapeHtml(path) + '</code></span>' +
    (typeof opts.proHint === 'string' && opts.proHint ? '<span class="kit-band-pro">' + opts.proHint + '</span>' : '') + '</p>';
}

export function pageBands(o) {
  const opts = o || {};
  const hasBrain = opts.brain !== undefined && opts.brain !== null;
  if (hasBrain) brainOf(opts.brain);
  const actions = typeof opts.actions === 'string' ? opts.actions : '';
  const needs = typeof opts.needs === 'string' ? opts.needs : '';
  const glance = typeof opts.glance === 'string' ? opts.glance : '';
  if (glance) {
    const v = vizCount(glance);
    if (v !== 1) throw new Error('pageBands: the glance holds exactly ONE visual component (got ' + v + ')');
    const f = figureCount(glance);
    if (f > GLANCE_MAX_FIGURES) throw new Error('pageBands: the glance holds at most ' + GLANCE_MAX_FIGURES + ' figures (got ' + f + ')');
  }
  const html = objectPage({
    brain: hasBrain ? opts.brain : undefined,
    kicker: hasBrain ? undefined : opts.place,
    kickerHtml: hasBrain ? brainKicker(opts.brain, opts.place, { labels: opts.labels }) : '',
    title: opts.title,
    titleInfo: typeof opts.info === 'string' ? opts.info : '',
    statusSentence: opts.sentence,
    primaryAction: actions,
    moreMenu: typeof opts.more === 'string' ? opts.more : '',
    strip: glance,
    needs,
    tabs: opts.tabs,
    body: opts.content,
    after: (typeof opts.record === 'string' ? opts.record : '') + (typeof opts.quiet === 'string' ? opts.quiet : ''),
  });
  if (needs && primaryCount(actions) > 0) {
    throw new Error('pageBands: the needs-you fix wins the primary — the header action steps down to secondary');
  }
  if (needs && primaryCount(html) - primaryCount(needs) > 0) {
    throw new Error('pageBands: the needs-you fix wins the primary — a primary in the content steps down to secondary');
  }
  const p = primaryCount(html);
  if (p > 1) throw new Error('pageBands: one primary per view (got ' + p + ')');
  return html;
}
