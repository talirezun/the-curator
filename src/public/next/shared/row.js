/**
 * shared/row.js — THE ROW (kit v1).
 *
 * One row per thing: identity dot · title · one meta line · one status chip ·
 * at most one action · a chevron when it opens. The 2026-11-27 inventory
 * counted 67 `-row` class stems; new views draw this one.
 *
 *   row({ id?, dot?, title, meta?, status?, action?, opens?, href?, label? }) → HTML
 *
 *   dot      an identity CLASS from shared/sidebar.js (identitySlotClass /
 *            domainIdentityClass) — the domain's recorded slot, never a list
 *            position (design rule 5). '' draws no dot.
 *   title    plain text (escaped).
 *   meta     plain text, ONE line (escaped; ellipsised, full text in title=).
 *   status   a chip from shared/status.js (trusted HTML, the kit's own).
 *   action   ONE button: {label, attrs?} (attrs: data- and aria- attributes only). It is
 *            above the row's open target, so pressing it never opens the row.
 *   wrap     true: the title wraps instead of being ellipsised (v4.7.0: a
 *            row whose title IS the answer, e.g. "What leaves this computer",
 *            must not be cut off at 375 px). Default: one ellipsised line.
 *   wrapMeta true: the meta line wraps in full (v4.13.0: a sentence a person
 *            needs, e.g. a paused automatic backup's reason, is never cut).
 *   opens    true when the whole row opens something. With `href` the target
 *            is a link; otherwise a button carrying `data-kit-row-open="id"`,
 *            handled by wireRows().
 *
 * ── THE WHOLE ROW IS THE TARGET, WITHOUT A BUTTON INSIDE A BUTTON ──────────
 * The open target is the TITLE's own <button>/<a>, stretched over the row by a
 * ::after (shared/row.css). So a pointer anywhere on the row opens it, the
 * keyboard reaches ONE control per row (Enter and Space are a button's own;
 * wireRows() adds Space to the link form), a screen reader hears the title as
 * the control's name, and the one action sits above the stretch, separately
 * focusable — no nested interactive content.
 *
 *   metaHtml (kit v2, "Your brain" Pages 2026-12-02) TRUSTED markup for the
 *            meta line, composed ONLY from kit parts (shared/labels.js tag()):
 *            a page's kind tag and a Source's original-file tag. Used instead
 *            of `meta` when given; without it the markup is byte-identical.
 *   icon     (kit v2) a name from shared/icons.js: the row's icon TILE, which
 *            names the KIND of thing (the marker in `status` names its state).
 *            An unknown name THROWS. Without it the markup is byte-identical
 *            to v1.
 *   quiet    (Ask fix round 1, D6) true: a QUIET row — the icon a small plain
 *            glyph (no tile), smaller text, and ONE row at every width (the
 *            narrow window's wrap of icon / text / chevron onto three lines
 *            does not apply). Without it the markup is byte-identical.
 *   metaEnd  (Ask fix round 1, D4) true: the meta sits at the row's RIGHT on
 *            the title's line (a drawer's page and its kind), never under it.
 *            Without it the markup is byte-identical.
 *   info     (v4.21.0, Settings) TRUSTED markup of ONE ⓘ button (shared/explainer.js
 *            explainerMark's `btn`) drawn right after the title; its panel is the
 *            caller's to place. Without it the markup is byte-identical.
 *   openAttrs (v4.21.1, Your brain's foot) data- and aria- attributes on the open target itself: a row that
 *            is a door names where it leads (`data-setup-door`). Without it the markup is byte-identical.
 *   control  (v4.21.0, Settings) TRUSTED markup of the row's ONE control, built
 *            only from kit parts (segmented, switch, listbox, a kit button), drawn
 *            where `action` would be. A row has `action` OR `control`, never both
 *            (THROWS). Without it the markup is byte-identical.
 *
 * DOM-free at import; wireRows() touches only the root it is given.
 */

import { icon as iconSvg } from './icons.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
function classList(s) {
  if (typeof s !== 'string') return '';
  return s.split(/\s+/).filter((t) => /^[A-Za-z0-9_-]+$/.test(t)).join(' ');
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
/** A safe href: relative, root-relative, a fragment, or http(s). */
function safeHref(h) {
  if (typeof h !== 'string') return null;
  const t = h.trim();
  if (/^(https?:\/\/|\/(?!\/)|#|\.{0,2}\/)/i.test(t) || /^[A-Za-z0-9_-][^:]*$/.test(t)) return t;
  return null;
}

export const ROW_CHEVRON =
  '<svg class="kit-row-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
  'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

export function row(o) {
  const opts = o || {};
  const title = typeof opts.title === 'string' ? opts.title : '';
  if (!title.trim()) throw new Error('row: a title is required');
  const id = typeof opts.id === 'string' ? opts.id : '';
  const dot = classList(opts.dot || '');
  const meta = typeof opts.meta === 'string' && opts.meta.trim() ? opts.meta.trim() : '';
  const href = opts.opens ? safeHref(opts.href) : null;
  if (opts.opens && opts.href !== undefined && href === null) throw new Error('row: unsafe href');
  const opens = !!opts.opens;
  const tile = opts.icon !== undefined ? '<span class="kit-row-ic" aria-hidden="true">' + iconSvg(opts.icon, { size: 16 }) + '</span>' : '';
  const titleHtml = escapeHtml(title);
  // `targetId` (phase 2): a DOM id on the open target, so a reader the row
  // opened can hand focus back to it on close (focus never lands on body).
  const tid = typeof opts.targetId === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(opts.targetId)
    ? ' id="' + opts.targetId + '"' : '';
  const openAttrs = attrsHtml(opts.openAttrs);
  const target = !opens
    ? '<span class="kit-row-title">' + titleHtml + '</span>'
    : href !== null
      ? '<a class="kit-row-title kit-row-open"' + tid + ' href="' + escapeHtml(href) + '" data-kit-row-open="' + escapeHtml(id) + '"' + openAttrs + '>' + titleHtml + '</a>'
      : '<button type="button" class="kit-row-title kit-row-open"' + tid + ' data-kit-row-open="' + escapeHtml(id) + '"' + openAttrs + '>' + titleHtml + '</button>';
  const a = opts.action;
  const control = typeof opts.control === 'string' && opts.control ? opts.control : '';
  if (control && a && typeof a === 'object' && a.label) throw new Error('row: an action OR a control, never both');
  const actionHtml = a && typeof a === 'object' && a.label
    ? '<button type="button" class="btn btn-xs btn-secondary kit-row-act"' + attrsHtml(a.attrs) + '>' + escapeHtml(a.label) + '</button>'
    : control ? '<span class="kit-row-ctl">' + control + '</span>' : '';
  const info = typeof opts.info === 'string' && opts.info ? opts.info : '';
  return '<div class="kit-row' + (opens ? ' kit-row-opens' : '') + (opts.wrap ? ' kit-row-wrap' : '') + (opts.wrapMeta ? ' kit-row-wrap-meta' : '') + (opts.quiet === true ? ' kit-row-quiet' : '') + (opts.metaEnd === true ? ' kit-row-meta-end' : '') + (opts.under === true ? ' kit-row-under' : '') + '"' + (id ? ' data-kit-row="' + escapeHtml(id) + '"' : '') + '>' +
      (dot ? '<span class="kit-row-dot cur-sb-dot ' + dot + '" aria-hidden="true"></span>' : '') + tile +
      '<span class="kit-row-text">' + (info ? '<span class="kit-row-title-line">' + target + info + '</span>' : target) +
        (typeof opts.metaHtml === 'string' && opts.metaHtml
          ? '<span class="kit-row-meta kit-row-meta-tags">' + opts.metaHtml + '</span>'
          : meta ? '<span class="kit-row-meta" title="' + escapeHtml(meta) + '">' + escapeHtml(meta) + '</span>' : '') +
      '</span>' +
      (opts.status ? '<span class="kit-row-status">' + opts.status + '</span>' : '') +
      actionHtml +
      (opens ? ROW_CHEVRON : '') +
    '</div>';
}

/**
 * Delegated open handling for every kit row under `root`. `onOpen(id, el, event)`
 * is called for a press on a row's open target. Returns a function that
 * removes the listeners.
 *
 * For the link form, onOpen is told and the browser then follows the href; a
 * view that handles the navigation itself calls event.preventDefault().
 */
export function wireRows(root, onOpen) {
  if (!root || typeof root.addEventListener !== 'function') return () => {};
  const targetOf = (e) => (e && e.target && typeof e.target.closest === 'function')
    ? e.target.closest('[data-kit-row-open]') : null;
  const click = (e) => {
    const t = targetOf(e);
    if (!t) return;
    if (typeof onOpen === 'function') onOpen(t.getAttribute('data-kit-row-open'), t, e);
  };
  // A <button> already turns Enter and Space into a click. A link turns only
  // Enter into one, so Space is added for the link form (and its page scroll
  // suppressed), which makes every kit row answer the same two keys.
  const key = (e) => {
    const t = targetOf(e);
    if (!t || String(t.tagName).toUpperCase() !== 'A') return;
    if (e.key === ' ' || e.key === 'Spacebar') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof t.click === 'function') t.click();
    }
  };
  root.addEventListener('click', click);
  root.addEventListener('keydown', key);
  return () => { root.removeEventListener('click', click); root.removeEventListener('keydown', key); };
}
