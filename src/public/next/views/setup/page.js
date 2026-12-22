// views/setup/page.js — THE SETUP PANEL's small shared markup (v4.17.0, package
// F; v4.22.0: the sections' own pages are layers.js, a branch's is wide.js).
//
// DOM-FREE: returns strings.
//
// NEVER PRO-ONLY: a refusal, a fallback notice, every outcome and every line a
// flow says carry `data-never-pro` and are drawn in BOTH layouts; Pro adds
// facts (paths, ids, the full summary words), never a control Simple lacks.

import { button, iconButton } from '../../shared/button.js';
import { marker } from '../../shared/status.js';
import { SETUP_WORDS } from './model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ── The panel's own live lines and pressable options (ONE place; every flow draws through these) ──
/** A live line: `tone` 'status' (polite: a copy, a waiting step) or 'alert' (a refusal). Always both layouts. */
export function liveLine(cls, text, tone, attrs) {
  const role = tone === 'alert' ? 'alert' : 'status';
  return '<p class="' + esc(cls) + '" role="' + role + '"' + (attrs || '') + '>' + text + '</p>';
}
/** A pressable option of the panel (a choice card, a picker row, a back link): one <button>. */
export function optionButton(o) {
  const radio = o.radio === true;
  return '<button type="button" class="' + esc(o.cls) + (o.on ? ' is-on' : '') + '"' + (radio ? ' role="radio" aria-checked="' + (o.on ? 'true' : 'false') + '"' : '') +
    (o.id ? ' id="' + esc(o.id) + '"' : '') + (o.act ? ' data-su-act="' + esc(o.act) + '"' : '') + (o.value !== undefined ? ' data-su-value="' + esc(o.value) + '"' : '') +
    (o.extra || '') + '>' + (o.inner || '') + '</button>';
}

/** A SetupTarget carried by a control (the wire parses it and opens it through setupTarget). */
export const targetAttr = (t) => (t && typeof t === 'object' ? JSON.stringify({ section: t.section, item: t.item || null, flow: t.flow || null, step: t.step || 1, args: t.args || {}, ...(t.need ? { need: t.need } : {}) }) : '');

// A33 (v4.17.1, owner decision 2026-12-14): ONE width toggle beside the ×, the
// kit's iconButton twice, pinned top right as one group. The name never changes
// ("Wide panel"); aria-pressed says the state and the icon shows it. The same
// in Simple and Pro, at every level. Below 1132 px shell.css does not draw it.
export const WIDE_WORDS = Object.freeze({ label: 'Wide panel' });
/** The head's two controls: [Wide panel] [×]. `wide` = the panel is wide now. */
export function headTools(o) {
  const x = o || {};
  const wide = x.wide === true;
  return '<div class="su-head-tools">' +
    iconButton({ icon: wide ? 'narrow' : 'widen', label: WIDE_WORDS.label, id: 'su-wide', attrs: { 'data-su-act': 'wide', 'data-su-wide-toggle': '1', 'aria-pressed': wide ? 'true' : 'false' } }) +
    iconButton({ icon: 'x', label: x.closeLabel || 'Close Setup', attrs: { 'data-su-act': 'dismiss', 'data-su-close': '1' } }) + '</div>';
}

export function choiceCard(o) {
  return optionButton({ cls: 'su-card', radio: true, on: o.on, id: o.id, act: o.act, value: o.value,
    inner: '<span class="su-radio" aria-hidden="true"></span><span class="su-card-text"><b>' + esc(o.title) + '</b><span>' + esc(o.line) + '</span></span>' });
}

/** What was said about a layer's page: a notice (a step that is not here), an outcome. */
export function saidHtml(v) {
  const n = v && v.notice ? liveLine('su-line', esc(v.notice), 'status', ' data-never-pro data-su-notice') : '';
  const o = v && v.outcome;
  if (!o) return n;
  const k = o.kind === 'needs-you' || o.kind === 'waiting' ? o.kind : 'ready';
  return n + '<p class="su-outcome" role="status" data-never-pro data-su-outcome="' + k + '">' + marker(k, { word: k === 'needs-you' ? 'Needs you' : k === 'waiting' ? 'Waiting' : 'Done', solo: true }) + '<span>' + esc(o.text) + '</span></p>';
}

/** Before the first reading, or when it failed: one line (and Check again). Both forms. */
export function unreadHtml(loading) {
  return loading ? '<p class="su-lead" aria-busy="true">Reading what is set up…</p>'
    : '<p class="su-refusal" role="alert" data-never-pro>' + esc(SETUP_WORDS.unread) + '</p>' +
      '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: SETUP_WORDS.checkAgain, id: 'su-retry', attrs: { 'data-su-act': 'retry' } }) + '</p>';
}

/**
 * A small segmented ring (one arc per counted section, filled when ready) for
 * the rail's Setup entry and the door head — the panel head's ring in miniature.
 * Decorative (aria-hidden): the caller says the figure in words.
 */
export function miniRingHtml(o) {
  const n = Math.max(1, Number(o && o.counted) || 1);
  const ready = Math.max(0, Math.min(n, Number(o && o.ready) || 0));
  const size = Number(o && o.size) || 24;
  const r = size / 2 - 2.5;
  const c = size / 2;
  const gap = n > 1 ? 0.35 : 0;
  const seg = (2 * Math.PI) / n;
  const arc = (i) => {
    const a0 = -Math.PI / 2 + i * seg + gap / 2;
    const a1 = -Math.PI / 2 + (i + 1) * seg - gap / 2;
    const p = (a) => (c + r * Math.cos(a)).toFixed(2) + ' ' + (c + r * Math.sin(a)).toFixed(2);
    if (n === 1) return '<circle cx="' + c + '" cy="' + c + '" r="' + r.toFixed(2) + '"/>';
    return '<path d="M' + p(a0) + ' A' + r.toFixed(2) + ' ' + r.toFixed(2) + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + p(a1) + '"/>';
  };
  let segs = '';
  for (let i = 0; i < n; i++) segs += '<g class="mini-ring-seg' + (i < ready ? ' is-done' : '') + '">' + arc(i) + '</g>';
  const cls = o && typeof o.className === 'string' && /^[\w -]*$/.test(o.className) ? ' ' + o.className : '';
  return '<svg class="mini-ring' + cls + '" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" fill="none" stroke-width="3" stroke-linecap="butt" aria-hidden="true" focusable="false">' + segs + '</svg>';
}

/** A layer's page, or a step of it, narrow: its one frame (`view`: 'list' | 'flow'). `section` keeps the name links use. */
export const sectionPageHtml = (section, view, html) => '<section class="su-sec is-open is-page" data-su-sec="' + esc(section) + '" data-su-view="' + view + '"><div class="su-sec-b" id="su-sec-' + String(section).replace(/[^A-Za-z0-9_-]/g, '-') + '-b">' + html + '</div></section>';
/** An open step. */
export const stepFrame = (flow, html) => '<div class="su-flow" data-su-flow="' + esc(flow) + '">' + html + '</div>';
