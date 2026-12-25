/**
 * shared/button.js — BUTTONS AND THE ⓘ TOGGLETIP (kit v2, phase 6 release 6.0).
 *
 * Owner decision P6-V8 (2026-12-01): five kinds, two sizes, one rule each.
 * The faces are the shell's existing tiers (shell.css `.btn-primary`,
 * `.btn-secondary`, `.btn-ghost`, `.btn-danger`, `.btn-danger-solid`, sizes
 * `--control-md` 32 px and `.btn-xs` = `--control-sm` 28 px), so a v2 button
 * and a v1 button are the same object; this module only makes the RULES
 * impossible to break.
 *
 *   button({ kind, label, size?, icon?, paid?, asks?, inConfirm?, solid?,
 *            attrs?, disabled?, id? }) → HTML
 *
 *   kind       'primary'     the ONE next thing (one per view — enforced on a
 *                            whole page by shared/bands.js pageBands)
 *              'secondary'   every other action
 *              'destructive' an OUTLINE that opens a confirm. The SOLID red
 *                            face (`solid: true`) exists only inside that
 *                            confirm, so it THROWS without `inConfirm: true`.
 *              'quiet'       Cancel / Close / dismiss only; and the controls of the
 *                            Map's band and bar, which float over a moving picture
 *                            (v4.24.1, the drawing the owner approved)
 *              anything else THROWS.
 *   size       'md' (32 px: headers, drawer footers; the default) | 'sm'
 *              (28 px: rows and sections).
 *   icon       a name from shared/icons.js (the set is closed).
 *   paid       AI-PAID, a MODIFIER on primary or secondary only: the button
 *              that spends money carries its price ON it, as a spark and a
 *              mono cost segment — `[✦ Suggest links | ≈ $0.003]`.
 *              `paid: { usd: 0.003 }` or `paid: { low: 0.02, high: 0.11 }`.
 *              `exact: true` (fix round B, B9 — ADDITIVE, opt-in): the
 *              figures in the SHARED formatter's digits (shared/format.js
 *              fmtUsd: "$0.0009", "$0.0090"), the ones the bill it becomes
 *              is said in — Ask's "≈ $0.001–$0.009" beside an answer that
 *              cost "$0.0009" read as two money styles. Default: the
 *              typical figure, one significant figure under a cent.
 *              A paid button with no readable price THROWS: a cost is never
 *              behind a chevron and never missing (never-hide). Cost has no
 *              colour of its own.
 *   title      (2026-12-08, ADDITIVE) one plain sentence for hover and focus,
 *              written as the `title` AND the `aria-description`: what the
 *              price on a paid button includes (Ask: "The price includes
 *              choosing the pages to read (one AI call) and then the answer").
 *              Never a place for a cost or a warning on its own.
 *   asks       true: the button asks before it acts — its label ends in "…".
 *   attrs      data-* / aria-* attributes only (others are dropped).
 *   disabled   true: the REAL `disabled` attribute (a press cannot fire, the
 *              browser keeps it out of the tab order) plus aria-disabled for
 *              the face. A view that needs a focusable-but-inert control
 *              (v4.7.0's aria-disabled Send…) builds that itself and guards
 *              the press; the kit never draws a "disabled" that still acts.
 *
 *   A button or a link is never an information affordance: a label that
 *   reads like one ("How this works", "Learn more", "What is this?", "About
 *   this", "Why?") THROWS — information is the ⓘ (infoTip) only.
 *
 *   iconButton({ icon, label, size?, attrs?, disabled? })   a quiet square button; the
 *              label is its accessible name (required — an icon alone names
 *              nothing to a screen reader).
 *   linkButton({ label, href?, external?, attrs? }) a LINK: it only navigates
 *              ("Open Sync ›", "GitHub ↗"). With `href` an <a>; without, a
 *              button carrying data-kit-link for the view to route. An href is
 *              http(s), root-relative ("/x", never "//host" or "/\host"),
 *              relative ("./x", "../x") or a fragment; anything else THROWS.
 *   infoTip({ id, key, more? })   THE ONE INFORMATION AFFORDANCE: an ⓘ icon
 *              button after a title, an eyebrow or a drawer title that opens a
 *              TOGGLETIP, with an optional "More ›" into the drawer. Never a
 *              word, never a panel that pushes the page down. Its words are
 *              NOT free prose: `key` names an entry of shared/explainers.js —
 *              the same deck every other ⓘ reads — and the toggletip says that
 *              entry's lead (its name is the entry's label). An unknown key
 *              THROWS; `text` is refused (THROWS), so no view can put a cost or
 *              a warning behind an ⓘ (scripts/test-explainer-adoption.js holds
 *              every infoTip call to a literal key). It is shared/text.js
 *              renderInfoMark — the app's one ⓘ mechanism, wired once in that
 *              module (light dismiss, Escape returns focus, the panel kept
 *              inside the window) — inside a `kit-tip` anchor that floats the
 *              panel.
 *
 * DOM-free: returns strings.
 */

import { icon } from './icons.js';
import { formatUsdTypical, formatUsdHonest } from './format-usd.js';
import { renderInfoMark } from './text.js';
import { EXPLAINERS } from './explainers.js';
import { inline } from './explainer.js';

export const BUTTON_KINDS = Object.freeze(['primary', 'secondary', 'destructive', 'quiet']);
export const BUTTON_SIZES = Object.freeze(['md', 'sm']);
/** The faces, as the shell's tier classes. */
const FACE = { primary: 'btn-primary', secondary: 'btn-secondary', destructive: 'btn-danger', quiet: 'btn-ghost' };

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
function attrsHtml(attrs) {
  if (!attrs || typeof attrs !== 'object') return '';
  let out = '';
  for (const k of Object.keys(attrs)) {
    if (!/^(data|aria)-[a-z0-9-]+$/.test(k)) continue;
    out += ' ' + k + '="' + escapeHtml(attrs[k]) + '"';
  }
  return out;
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
/** Words that make a control an information affordance — the ⓘ's job only. */
const INFO_WORDS = /^(how (this|it) works|learn more|what is this\??|what's this\??|about this|why\?)$/i;
export function isInfoWording(label) {
  return INFO_WORDS.test(String(label || '').replace(/[…›↗\s]+$/u, '').trim());
}
function refuseInfoWording(part, label) {
  if (isInfoWording(label)) throw new Error(part + ': "' + label + '" is an information affordance — information is the ⓘ (infoTip) only');
}
const isPrice = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
// v4.11.2 fix round (audit L6): costReadout's rule on the kit's paid face —
// a free model's exact zero reads "free" (never "≈ $0.00"), and a bound
// ("< $0.0001") is already honest, so it never gains the ≈.
function priceWords(n, exact) {
  if (n === 0) return { text: 'free', bound: true };
  const v = exact ? formatUsdHonest(n) : formatUsdTypical(n);
  if (v === '$0.00' || v.charAt(0) === '<') return { text: v === '$0.00' ? '< $0.0001' : v, bound: true };
  return { text: v, bound: false };
}

/** The words on a paid button's cost segment, or THROWS. */
export function costText(paid) {
  if (!paid || typeof paid !== 'object') throw new Error('button: an AI-paid button needs its price (paid: {usd} or {low, high})');
  if (paid.usd !== undefined) {
    if (!isPrice(paid.usd)) throw new Error('button: an AI-paid price must be a number ≥ 0 (got ' + paid.usd + ')');
    // ADDITIVE (Team's brain, B-27): a UNIT price — "≈ $0.0005 per
    // difference" — for a run whose count is only known while it runs. Only
    // a single `usd` takes a unit; a range is always a total.
    const per = typeof paid.per === 'string' && /^[a-z][a-z ]{0,23}$/.test(paid.per) ? ' per ' + paid.per : '';
    if (paid.per !== undefined && !per) throw new Error('button: `per` is a short lower-case unit ("difference")');
    const w = priceWords(paid.usd, paid.exact === true);
    if (w.text === 'free') return 'free';
    return (w.bound ? '' : '≈ ') + w.text + per;
  }
  if (!isPrice(paid.low) || !isPrice(paid.high) || paid.high < paid.low) {
    throw new Error('button: an AI-paid range needs low ≤ high, both numbers ≥ 0');
  }
  if (paid.low === paid.high || paid.high === 0) return costText({ usd: paid.high, exact: paid.exact });
  // v4.12.0 (re-audit low C-1): L6 holds at EACH END of a range. A low end
  // that is free or rounds below a hundredth of a cent is no end at all —
  // "≈ $0.00–$0.50" and "≈ < $0.0001–$0.004" become "up to ≈ $0.50" and
  // "up to ≈ $0.004"; a high end that is itself a bound is said as the bound.
  const lo = priceWords(paid.low, paid.exact === true);
  const hi = priceWords(paid.high, paid.exact === true);
  if (hi.bound) return hi.text;
  if (lo.bound) return 'up to ≈ ' + hi.text;
  // Both ends print the same ("≈ $0.01–$0.01"): one price, said once.
  if (lo.text === hi.text) return '≈ ' + hi.text;
  return '≈ ' + lo.text + '–' + hi.text;
}

export function button(o) {
  const opts = o || {};
  const kind = opts.kind;
  if (BUTTON_KINDS.indexOf(kind) === -1) throw new Error('button: unknown kind "' + kind + '" (' + BUTTON_KINDS.join(', ') + ')');
  const size = opts.size === undefined ? 'md' : opts.size;
  if (BUTTON_SIZES.indexOf(size) === -1) throw new Error('button: unknown size "' + size + '" (md 32 px, sm 28 px)');
  let label = str(opts.label);
  if (!label) throw new Error('button: a label is required');
  refuseInfoWording('button', label);
  if (opts.asks === true && !/…$/.test(label)) label += '…';
  const paid = opts.paid !== undefined && opts.paid !== null;
  if (paid && kind !== 'primary' && kind !== 'secondary') throw new Error('button: AI-paid is a modifier on primary or secondary only');
  const cost = paid ? costText(opts.paid) : '';
  let face = FACE[kind];
  if (opts.solid === true) {
    if (kind !== 'destructive') throw new Error('button: only a destructive button has a solid face');
    if (opts.inConfirm !== true) throw new Error('button: the solid red face exists only inside the confirm a destructive outline opens');
    face = 'btn-danger-solid';
  }
  const lead = paid ? icon('spark', { size: 15 }) : opts.icon ? icon(opts.icon, { size: 15 }) : '';
  const id = typeof opts.id === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(opts.id) ? ' id="' + opts.id + '"' : '';
  const cls = face + (size === 'sm' ? ' btn-xs' : '') + ' kit-btn' + (paid ? ' kit-btn-paid' : '');
  return '<button type="button" class="btn ' + cls + '"' + id + ' data-kit-btn="' + kind + '" data-kit-size="' + size + '"' +
    (paid ? ' data-kit-cost="' + escapeHtml(cost) + '"' : '') +
    (opts.disabled === true ? ' disabled aria-disabled="true"' : '') +
    // 2026-12-08: a hover/focus description for a paid button that prices more
    // than one call (Ask: "includes choosing the pages"). The same words go in
    // `aria-description` so a keyboard or screen-reader user has them too.
    (str(opts.title) ? ' title="' + escapeHtml(str(opts.title)) + '" aria-description="' + escapeHtml(str(opts.title)) + '"' : '') +
    attrsHtml(opts.attrs) + '>' +
    (paid
      ? '<span class="kit-btn-label">' + lead + '<span>' + escapeHtml(label) + '</span></span><span class="kit-btn-cost">' + escapeHtml(cost) + '</span>'
      : lead + '<span>' + escapeHtml(label) + '</span>') +
  '</button>';
}

export function iconButton(o) {
  const opts = o || {};
  const label = str(opts.label);
  if (!label) throw new Error('iconButton: a label (its accessible name) is required');
  const size = opts.size === 'sm' ? 'sm' : 'md';
  // An id, as button() takes one (A33: a toggle that repaints keeps its focus by id).
  const id = typeof opts.id === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(opts.id) ? ' id="' + opts.id + '"' : '';
  return '<button type="button" class="btn btn-ghost kit-btn kit-btn-icon' + (size === 'sm' ? ' btn-xs' : '') + '"' + id + ' data-kit-btn="icon" data-kit-size="' + size + '"' + (opts.disabled === true ? ' disabled aria-disabled="true"' : '') +
    ' aria-label="' + escapeHtml(label) + '" title="' + escapeHtml(label) + '"' + attrsHtml(opts.attrs) + '>' +
    icon(opts.icon, { size: 16 }) + '</button>';
}

/** A safe href: http(s), root-relative ("/x" — never protocol-relative
 *  "//host" nor "/\\host", which browsers treat the same), relative ("./x",
 *  "../x") or a fragment. */
export function safeHref(h) {
  const t = str(h);
  if (/^(https?:\/\/|\/(?![\/\\])|#|\.{1,2}\/)/i.test(t)) return t;
  return null;
}

export function linkButton(o) {
  const opts = { ...(o || {}) };
  // v4.20.0: an `id` (attrsHtml drops one it finds among `attrs`, and a drawer could not hand focus back to it).
  const own = opts.id || (opts.attrs && opts.attrs.id);
  const id = typeof own === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(own) ? ' id="' + own + '"' : '';
  const label = str(opts.label);
  if (!label) throw new Error('linkButton: a label is required');
  refuseInfoWording('linkButton', label);
  const ext = opts.external === true;
  const tail = ext ? icon('ext', { size: 13 }) : '<span aria-hidden="true">›</span>';
  if (opts.href !== undefined) {
    const href = safeHref(opts.href);
    if (href === null) throw new Error('linkButton: unsafe href');
    return '<a class="kit-link"' + id + ' href="' + escapeHtml(href) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') +
      attrsHtml(opts.attrs) + '>' + escapeHtml(label) + tail + '</a>';
  }
  return '<button type="button" class="kit-link"' + id + ' data-kit-link' + attrsHtml(opts.attrs) + '>' + escapeHtml(label) + tail + '</button>';
}

/** Sentences in a toggletip, as a reader counts them. */
export function sentenceCount(text) {
  return (String(text || '').trim().match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) || []).filter((s) => s.trim()).length;
}
export const TIP_MAX_SENTENCES = 3;

/** A toggletip's words as HTML (escape-first, the explainer's micro-markup),
 *  or THROWS over TIP_MAX_SENTENCES. */
export function tipText(text) {
  const t = str(text);
  if (!t) throw new Error('infoTip: the entry has no lead to say');
  const n = sentenceCount(t.replace(/\*\*|`/g, ''));
  if (n > TIP_MAX_SENTENCES) throw new Error('infoTip: a toggletip says 1–3 sentences (got ' + n + '); the rest goes in the drawer behind "More ›"');
  return inline(t);
}

export function infoTip(o) {
  const opts = o || {};
  const id = typeof opts.id === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(opts.id) ? opts.id : '';
  if (!id) throw new Error('infoTip: a DOM id is required');
  if (opts.text !== undefined || opts.label !== undefined) throw new Error('infoTip: the words come from shared/explainers.js by `key`, never as free text');
  if (typeof opts.key !== 'string' || !Object.prototype.hasOwnProperty.call(EXPLAINERS, opts.key)) {
    throw new Error('infoTip: unknown explainer key "' + opts.key + '" (shared/explainers.js)');
  }
  const e = EXPLAINERS[opts.key];
  const body = tipText(e.lead);
  const more = opts.more && typeof opts.more === 'object'
    ? '<button type="button" class="kit-link kit-tip-more" data-kit-tip-more' + attrsHtml(opts.more.attrs) + '>' + escapeHtml(str(opts.more.label) || 'More') + '<span aria-hidden="true">›</span></button>'
    : '';
  // v4.12.1 (N-7): `detail` — ONE row's own fact said after the explainer's
  // lead (a harness's reason, "held by your Claude account"): plain text,
  // escaped, at most two sentences; the explainer still owns the ⓘ's words.
  let detail = '';
  if (opts.detail !== undefined) {
    const d = str(opts.detail);
    if (d && sentenceCount(d) > 2) throw new Error('infoTip: a detail is one or two sentences');
    // A space before the block too, so the text (a screen reader, a copy)
    // reads as two sentences even without the stylesheet (audit F5).
    if (d) detail = ' <span class="kit-tip-detail">' + escapeHtml(d) + '</span>';
  }
  // v4.21.0 (Phone & web): `figure` — a drawing the CALLER made (an SVG of a page to fill in), shown under the
  // explainer's words. Markup only, never words in place of the explainer's; never a second ⓘ.
  let figure = '';
  if (opts.figure !== undefined) {
    const f = String(opts.figure || '');
    if (/data-tx-info|<script|\son[a-z]+=/i.test(f)) throw new Error('infoTip: a figure is a drawing, never a mark, a script or a handler');
    if (f) figure = '<span class="kit-tip-figure">' + f + '</span>';
  }
  const mark = renderInfoMark(id, e.label, '<span class="kit-tip-lead" data-explainer="' + escapeHtml(opts.key) + '">' + body + '</span>' + detail + figure + more, { html: true });
  return '<span class="kit-tip">' + mark.btn + mark.panel + '</span>';
}
