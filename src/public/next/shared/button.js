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
 *              'quiet'       Cancel / Close / dismiss only
 *              anything else THROWS.
 *   size       'md' (32 px: headers, drawer footers; the default) | 'sm'
 *              (28 px: rows and sections).
 *   icon       a name from shared/icons.js (the set is closed).
 *   paid       AI-PAID, a MODIFIER on primary or secondary only: the button
 *              that spends money carries its price ON it, as a spark and a
 *              mono cost segment — `[✦ Suggest links | ≈ $0.003]`.
 *              `paid: { usd: 0.003 }` or `paid: { low: 0.02, high: 0.11 }`.
 *              A paid button with no readable price THROWS: a cost is never
 *              behind a chevron and never missing (never-hide). Cost has no
 *              colour of its own.
 *   asks       true: the button asks before it acts — its label ends in "…".
 *   attrs      data-* / aria-* attributes only (others are dropped).
 *
 *   iconButton({ icon, label, size?, attrs? })   a quiet square button; the
 *              label is its accessible name (required — an icon alone names
 *              nothing to a screen reader).
 *   linkButton({ label, href?, external?, attrs? }) a LINK: it only navigates
 *              ("Open Sync ›", "GitHub ↗"). With `href` an <a>; without, a
 *              button carrying data-kit-link for the view to route.
 *   infoTip({ id, label, text, more? })   THE ONE INFORMATION AFFORDANCE: an
 *              ⓘ icon button after a title, an eyebrow or a drawer title that
 *              opens a TOGGLETIP of 1–3 sentences (more THROWS), with an
 *              optional "More ›" into the drawer. Never a word, never a panel
 *              that pushes the page down. It is shared/text.js renderInfoMark
 *              — the app's one ⓘ mechanism, wired once in that module (light
 *              dismiss, Escape returns focus) — inside a `kit-tip` anchor that
 *              floats the panel.
 *
 * DOM-free: returns strings.
 */

import { icon } from './icons.js';
import { formatUsdTypical } from './format-usd.js';
import { renderInfoMark } from './text.js';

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
const isPrice = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;

/** The words on a paid button's cost segment, or THROWS. */
export function costText(paid) {
  if (!paid || typeof paid !== 'object') throw new Error('button: an AI-paid button needs its price (paid: {usd} or {low, high})');
  if (paid.usd !== undefined) {
    if (!isPrice(paid.usd)) throw new Error('button: an AI-paid price must be a number ≥ 0 (got ' + paid.usd + ')');
    return '≈ ' + formatUsdTypical(paid.usd);
  }
  if (!isPrice(paid.low) || !isPrice(paid.high) || paid.high < paid.low) {
    throw new Error('button: an AI-paid range needs low ≤ high, both numbers ≥ 0');
  }
  if (paid.low === paid.high) return '≈ ' + formatUsdTypical(paid.low);
  return '≈ ' + formatUsdTypical(paid.low) + '–' + formatUsdTypical(paid.high);
}

export function button(o) {
  const opts = o || {};
  const kind = opts.kind;
  if (BUTTON_KINDS.indexOf(kind) === -1) throw new Error('button: unknown kind "' + kind + '" (' + BUTTON_KINDS.join(', ') + ')');
  const size = opts.size === undefined ? 'md' : opts.size;
  if (BUTTON_SIZES.indexOf(size) === -1) throw new Error('button: unknown size "' + size + '" (md 32 px, sm 28 px)');
  let label = str(opts.label);
  if (!label) throw new Error('button: a label is required');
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
  const cls = 'btn ' + face + (size === 'sm' ? ' btn-xs' : '') + ' kit-btn' + (paid ? ' kit-btn-paid' : '');
  return '<button type="button" class="' + cls + '"' + id + ' data-kit-btn="' + kind + '" data-kit-size="' + size + '"' +
    (paid ? ' data-kit-cost="' + escapeHtml(cost) + '"' : '') +
    (opts.disabled === true ? ' aria-disabled="true"' : '') + attrsHtml(opts.attrs) + '>' +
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
  return '<button type="button" class="btn btn-ghost kit-btn kit-btn-icon' + (size === 'sm' ? ' btn-xs' : '') + '" data-kit-btn="icon" data-kit-size="' + size + '"' +
    ' aria-label="' + escapeHtml(label) + '" title="' + escapeHtml(label) + '"' + attrsHtml(opts.attrs) + '>' +
    icon(opts.icon, { size: 16 }) + '</button>';
}

/** A safe href: relative, root-relative, a fragment, or http(s). */
function safeHref(h) {
  const t = str(h);
  if (/^(https?:\/\/|\/(?!\/)|#|\.{0,2}\/)/i.test(t)) return t;
  return null;
}

export function linkButton(o) {
  const opts = o || {};
  const label = str(opts.label);
  if (!label) throw new Error('linkButton: a label is required');
  const ext = opts.external === true;
  const tail = ext ? icon('ext', { size: 13 }) : '<span aria-hidden="true">›</span>';
  if (opts.href !== undefined) {
    const href = safeHref(opts.href);
    if (href === null) throw new Error('linkButton: unsafe href');
    return '<a class="kit-link" href="' + escapeHtml(href) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') +
      attrsHtml(opts.attrs) + '>' + escapeHtml(label) + tail + '</a>';
  }
  return '<button type="button" class="kit-link" data-kit-link' + attrsHtml(opts.attrs) + '>' + escapeHtml(label) + tail + '</button>';
}

/** Sentences in a toggletip, as a reader counts them. */
export function sentenceCount(text) {
  return (String(text || '').trim().match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) || []).filter((s) => s.trim()).length;
}
export const TIP_MAX_SENTENCES = 3;

export function infoTip(o) {
  const opts = o || {};
  const id = typeof opts.id === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(opts.id) ? opts.id : '';
  if (!id) throw new Error('infoTip: a DOM id is required');
  const text = str(opts.text);
  if (!text) throw new Error('infoTip: text is required');
  const n = sentenceCount(text);
  if (n > TIP_MAX_SENTENCES) throw new Error('infoTip: a toggletip says 1–3 sentences (got ' + n + '); the rest goes in the drawer behind "More ›"');
  const more = opts.more && typeof opts.more === 'object'
    ? '<button type="button" class="kit-link kit-tip-more" data-kit-tip-more' + attrsHtml(opts.more.attrs) + '>' + escapeHtml(str(opts.more.label) || 'More') + '<span aria-hidden="true">›</span></button>'
    : '';
  const mark = renderInfoMark(id, str(opts.label) || 'About this', escapeHtml(text) + more, { html: true });
  return '<span class="kit-tip">' + mark.btn + mark.panel + '</span>';
}
