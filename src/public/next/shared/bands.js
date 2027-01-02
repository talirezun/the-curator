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
 *                path with the markdown (or git) glyph, and at most one note.
 *
 *   glanceBand({ visual, figures?, eyebrow?, aside? })     visual: ONE shared/viz.js output
 *               eyebrow  { label, info? } — the visual's small caps name and
 *                        its ⓘ (TRUSTED: a shared/button.js infoTip).
 *               aside    { label, items: [{ name, kind, word? }] } — a short
 *                        list beside the visual (release 6.1: "Who resumes
 *                        from it"), each line a name and its marker; it is
 *                        not a figure and holds no control.
 *                                        (none or two THROWS); ≤ 3 figures
 *                                        [{ label, value, sub? }] (a fourth THROWS).
 *   needsBand({ items: [{ icon?, reason, detail?, fix }] })
 *                                        each item EXACTLY ONE fix (a button
 *                                        or link from shared/button.js); none,
 *                                        or two, THROWS. No items → '' (the
 *                                        band is not drawn). `quiet` (v4.26.0): ONE quiet
 *                                        button beside it, Not now; anything else there THROWS.
 *                                        `put` = { n, line }: the small line of what was put
 *                                        off, and how many of those the number still counts.
 *   recordBand({ label, count?, bodyHtml }) folded, closed, cur-fold.
 *   quietLine({ path, kind?, noteHtml? }) kind 'markdown' (default) | 'git'.
 *                                        `noteHtml` is TRUSTED HTML, composed
 *                                        from kit parts — never typed text.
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
import { marker, markerShape } from './status.js';
import { monoTile } from './handoff.js';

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
  const eb = opts.eyebrow && typeof opts.eyebrow === 'object' && str(opts.eyebrow.label)
    ? '<p class="kit-band-eyebrow"><span>' + escapeHtml(opts.eyebrow.label) + '</span>' + (typeof opts.eyebrow.info === 'string' ? opts.eyebrow.info : '') + '</p>' : '';
  let aside = '';
  if (opts.aside && typeof opts.aside === 'object') {
    const items = Array.isArray(opts.aside.items) ? opts.aside.items : [];
    aside = '<div class="kit-band-cell kit-band-aside">' + (str(opts.aside.label) ? '<p class="kit-band-eyebrow"><span>' + escapeHtml(opts.aside.label) + '</span></p>' : '') +
      '<ul class="kit-band-aside-list">' + items.map((it) => {
        if (!it || !str(it.name)) throw new Error('glanceBand: an aside line needs a name');
        return '<li class="kit-band-aside-item"><span class="kit-band-aside-name">' + icon('harness', { size: 15 }) + '<span>' + escapeHtml(it.name) + '</span></span>' +
          marker(it.kind, it.word !== undefined ? { word: it.word } : undefined) + '</li>';
      }).join('') + '</ul>' + (str(opts.aside.empty) && !items.length ? '<p class="kit-band-fig-sub">' + escapeHtml(opts.aside.empty) + '</p>' : '') + '</div>';
  }
  // With an aside AND figures, the figures take their own row (F2, audit
  // 2026-12-01): three figure cells beside a picture and its aside left the
  // picture a third of the band, its newest end out of sight.
  const split = !!aside && !!cells;
  return '<section class="kit-band-glance' + (aside ? ' kit-band-glance-aside' : '') + (split ? ' kit-band-glance-split' : '') + '" aria-label="At a glance"><div class="kit-band-cell kit-band-visual">' + eb + visual + '</div>' + aside
    + (split ? '<div class="kit-band-figrow">' + cells + '</div>' : cells) + '</section>';
}

/** A need's quiet button: its own place, after the fix and never instead of it. '' or one `data-put-away` button. */
function quietOf(who, it) {
  const q = it && typeof it.quiet === 'string' ? it.quiet : '';
  if (q && (controlCount(q) !== 1 || !/ data-kit-btn="secondary"/.test(q) || !/ data-put-away="/.test(q))) throw new Error(who + ': the quiet place holds Not now and nothing else');
  return q;
}
const putOf = (o) => (o && o.put && typeof o.put.line === 'string' && o.put.line ? { n: Number.isInteger(o.put.n) ? o.put.n : 0, line: o.put.line } : { n: 0, line: '' });

export function needsBand(o) {
  const items = o && Array.isArray(o.items) ? o.items : [];
  const put = putOf(o);
  if (!items.length) return put.line;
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
      '<span class="kit-band-need-fix">' + fix + quietOf('needsBand', it) + '</span></li>';
  }).join('');
  return '<section class="kit-band-needs" data-state="needs-you" aria-label="Needs you">' +
    '<p class="kit-band-needs-head">Needs you ' + count(items.length + put.n, { need: true, label: items.length + put.n === 1 ? 'item' : 'items' }) + '</p>' +
    '<ul class="kit-band-needs-list">' + rows + '</ul></section>' + put.line;
}

export function recordBand(o) {
  const opts = o || {};
  const label = str(opts.label) || 'History';
  return '<section class="kit-band-record" aria-label="' + escapeHtml(label) + '">' +
    renderFoldRows(renderFoldRow({ key: str(opts.key) || 'kit-record', label, pill: Number.isInteger(opts.count) ? opts.count : undefined,
      meta: str(opts.meta) || undefined,
      // Closed by default, always. `userOpened` (release 6.1) is the user's
      // OWN press carried across a repaint — a view passes it only after the
      // user opened the fold, so a background paint does not shut it.
      open: opts.userOpened === true, bodyHtml: typeof opts.bodyHtml === 'string' ? opts.bodyHtml : '' })) + '</section>';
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
    (typeof opts.noteHtml === 'string' && opts.noteHtml ? '<span class="kit-band-note">' + opts.noteHtml + '</span>' : '') + '</p>';
}

/**
 * THE NEEDS-YOU HOME (P7-3, owner 2026-12-02): the needs-you items live ONCE, at
 * the top of a project's page (v4.23.0) or of a tab.
 *   needsHome({ label, items: [{ icon?, reason, detail?, fix, opens? }], tone? })
 *     tone     'error' → red: an agent can't work (v4.23.0); else amber
 *     over     a quiet line above the title (the task a question belongs to)
 *     mono     two letters in place of the icon: who asks
 *     asks     true → the reason is somebody's own words, set larger
 *     reason   the row's title (the effect, in plain words)
 *     detail   the cause and where (one line)
 *     fix      EXACTLY ONE control (a shared/button.js button); none or two THROWS
 *     bare     true → NO fix (0 controls) and MUST have `quiet` (v4.27.0); anything else THROWS
 *     quiet    Not now, beside the fix (v4.26.0): shared/put-away.js notNow(); anything else THROWS
 *     opens    { id, label } — the row's › that opens its drawer (the steps
 *              behind the fix); a button with `data-kit-row-open`.
 * `put` = { n, line } (v4.26.0): what was put off, as the small line under the list; `n` of them stay in the number.
 * The FIRST fix is the view's one primary (the caller passes it so). No items
 * → '' (the card is not drawn). Amber: this is the needs-you surface.
 */
/* v4.20.0: an item's `detailHtml` is TRUSTED kit markup in place of `detail` (a mark before the words, one quiet link in them). */
export function needsHome(o) {
  const opts = o || {};
  const items = Array.isArray(opts.items) ? opts.items : [];
  const put = putOf(opts);
  const label = str(opts.label) || 'Needs you';
  const state = opts.tone === 'error' ? 'error' : 'needs-you';
  const liveCount = items.filter((it) => !(it && it.calm === true)).length;
  const total = liveCount + put.n;
  const listState = items.length > 0 && liveCount === 0 ? 'off' : state;
  const head = '<h2 class="kit-home-needs-head">' + escapeHtml(label) + (total ? ' ' + (state === 'error' ? '<span class="kit-home-needs-n">' + markerShape('error', 10) + total + '</span>' : count(total, { need: true })) : '') + '</h2>';
  if (!items.length) return put.line ? '<section class="kit-home-needs" data-state="' + state + '" aria-label="' + escapeHtml(label) + '">' + head + put.line + '</section>' : '';
  const rows = items.map((it) => {
    const reason = it && str(it.reason);
    if (!reason) throw new Error('needsHome: every item says its reason');
    const fix = it && typeof it.fix === 'string' ? it.fix : '';
    const n = controlCount(fix);
    const quiet = quietOf('needsHome', it);
    if (it.bare === true) {
      if (n !== 0) throw new Error('needsHome: a bare item has no fix (got ' + n + ')');
      if (!quiet) throw new Error('needsHome: a bare item must have quiet');
    } else if (n !== 1) {
      throw new Error('needsHome: every item has exactly ONE fix (got ' + n + ')');
    }
    const op = it.opens && typeof it.opens === 'object' && str(it.opens.id) ? it.opens : null;
    const rowState = it.calm === true ? 'off' : state;
    return '<li class="kit-home-need' + (it.asks === true ? ' is-ask' : '') + '" data-state="' + rowState + '"' + (str(it.key) ? ' data-need="' + escapeHtml(it.key) + '"' : '') + '>' +
      (str(it.mono) ? monoTile(it.mono) : '<span class="kit-home-need-ic">' + icon(it.icon || 'choice', { size: 16 }) + '</span>') +
      '<span class="kit-home-need-text">' + (str(it.over) ? '<span class="kit-home-need-over">' + escapeHtml(it.over) + '</span>' : '') + '<span class="kit-home-need-reason">' + escapeHtml(reason) + '</span>' +
        (str(it.detailHtml) ? '<span class="kit-home-need-detail">' + it.detailHtml + '</span>' : str(it.detail) ? '<span class="kit-home-need-detail">' + escapeHtml(it.detail) + '</span>' : '') + '</span>' +
      '<span class="kit-home-need-fix">' + fix + quiet + '</span>' +
      (op ? '<button type="button" class="kit-home-need-open"' + (str(op.elId) && /^[A-Za-z][A-Za-z0-9_-]*$/.test(op.elId) ? ' id="' + op.elId + '"' : '') + ' data-kit-row-open="' + escapeHtml(op.id) + '" aria-label="' + escapeHtml(str(op.label) || 'Open its steps') + '">' +
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>' : '') +
    '</li>';
  }).join('');
  return '<section class="kit-home-needs" data-state="' + listState + '" aria-label="' + escapeHtml(label) + '">' +
    head + '<ul class="kit-home-needs-list">' + rows + '</ul>' + put.line + '</section>';
}

/**
 * THE TABBED PAGE (P7-5, owner 2026-12-02): header → tabs → [the tab's
 * picture → its rows] → quiet line. Content a tab controls sits BELOW that
 * tab: there is no page-level glance band and no page-level needs band (the
 * needs-you items live in the default tab, needsHome).
 *   tabbedPage({ brain?, place, title, identityDot?, info?, sentence, statusMark?,
 *                actions?, more?, tabs, content, quiet? })
 *     identityDot  a domain's identity CLASS (shared/sidebar.js
 *                  identitySlotClass): the dot before the title.
 * PAGE RULES (a broken page THROWS in development):
 *   · ONE primary button per view (the page AND its open tab).
 *   · The header's actions hold no primary (P7-10: Connect is always
 *     secondary; the primary is chosen by state INSIDE the tab).
 *   · No glance (`data-viz` above the tabs) and no page-level needs band.
 */
export function tabbedPage(o) {
  const opts = o || {};
  const hasBrain = opts.brain !== undefined && opts.brain !== null;
  if (hasBrain) brainOf(opts.brain);
  if (opts.glance || opts.needs) throw new Error('tabbedPage: no page-level glance or needs band on a tabbed page (P7-5)');
  const actions = typeof opts.actions === 'string' ? opts.actions : '';
  if (primaryCount(actions) > 0) throw new Error('tabbedPage: the header’s actions are secondary; the primary is chosen inside the tab (P7-10)');
  const html = objectPage({
    brain: hasBrain ? opts.brain : undefined,
    kicker: hasBrain ? undefined : opts.place,
    kickerHtml: hasBrain ? brainKicker(opts.brain, opts.place, { labels: opts.labels }) : '',
    // "Your brain" (2026-12-02): a domain's identity dot before its name.
    identityDot: typeof opts.identityDot === 'string' ? opts.identityDot : '',
    title: opts.title,
    titleInfo: typeof opts.info === 'string' ? opts.info : '',
    statusSentence: opts.sentence,
    statusMark: typeof opts.statusMark === 'string' ? opts.statusMark : '',
    subline: typeof opts.subline === 'string' ? opts.subline : '',
    primaryAction: actions,
    moreMenu: typeof opts.more === 'string' ? opts.more : '',
    tabs: opts.tabs,
    body: opts.content,
    after: typeof opts.quiet === 'string' ? opts.quiet : '',
  });
  const p = primaryCount(html);
  if (p > 1) throw new Error('tabbedPage: one primary per view (got ' + p + ')');
  return html;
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
