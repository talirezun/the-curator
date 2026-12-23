// views/setup/parts.js — THE PARTS OF A PAGE IN SETUP (v4.22.0; from wide.js):
// marks in one frame, each with its name, quiet words and at most one small
// action. The branches (wide.js) and the layers' pages (layers.js) draw with it.
//
// PURE and DOM-free: strings only.

import { button } from '../../shared/button.js';
import { renderFoldRow } from '../../shared/section.js';
import { markerShape } from '../../shared/status.js';
import { ROW_CHEVRON } from '../../shared/row.js';
import { optionButton, targetAttr } from './page.js';
import { esc } from './level.js';

/** Precise words (paths, versions, commands) under what a person reads: one closed fold. `inner` is trusted HTML. */
export const techHtml = (inner, label) => (inner ? renderFoldRow({ label: label || 'Technical details', bodyHtml: inner, hostClass: 'su-tech' }) : '');
export const techText = (t, label) => techHtml(t ? '<p class="su-pro-detail">' + esc(t) + '</p>' : '', label);

export const idOf = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '-');

/** A small button whose spoken name also says what it is about: two "Connect…" on one screen are two things. */
export function namedButton(o, about) {
  return button(o).replace(/<\/span><\/button>$/, '<span class="visually-hidden"> ' + esc(about) + '</span></span></button>');
}
/** A part's action that opens a place in Setup. */
export const actOf = (id, label, target, kind) => ({ id, label, kind: kind || 'secondary', attrs: { 'data-su-act': 'target', 'data-su-target': targetAttr(target) } });

const MARK_SAYS = Object.freeze({ ready: 'Ready', off: 'Not yet', 'needs-you': 'Needs you', error: 'Failed', update: 'Update available', waiting: 'Waiting', unknown: 'Not checked here' });
/**
 * One part: mark · name · quiet words · at most one small action.
 * `sign`: where an agent lives (shared/agent-place.js), after its name.
 * `kind` null draws no mark (a thing with no state); `subHtml` and `html` are trusted HTML; `all`: a line of its own.
 */
export function partHtml(p) {
  const never = p.kind === 'needs-you' || p.kind === 'error' ? ' data-never-pro' : '';
  const sub = p.subHtml || (p.sub ? esc(p.sub) : '');
  // The mark in words, for a screen reader: the caller's, or the kind's own where no quiet words say it.
  const word = p.word || (sub ? '' : MARK_SAYS[p.kind] || '');
  return '<div class="su-part' + (p.all ? ' is-all' : '') + '"' + never + '>' + (p.kind === null ? '' : markerShape(p.kind || 'info', 16)) +
    '<span class="su-li-text">' + (p.sign ? '<span class="su-li-line"><span class="su-li-t">' + esc(p.title) + '</span>' + p.sign + '</span>' : '<span class="su-li-t">' + esc(p.title) + '</span>') + (word ? '<span class="visually-hidden">, ' + esc(word) + '</span>' : '') + (sub ? '<span class="su-li-s">' + sub + '</span>' : '') + '</span>' +
    (p.html || (p.act ? namedButton({ kind: p.act.kind, size: 'sm', label: p.act.label, id: p.act.id, asks: p.act.asks === true, attrs: p.act.attrs }, p.title) : '')) + '</div>';
}
export const partsHtml = (parts) => (parts.length ? '<div class="su-parts">' + parts.map(partHtml).join('') + '</div>' : '');
/** Parts one under another, each over the whole width. */
export const linesOf = (parts) => partsHtml(parts.map((p) => Object.assign({ all: true }, p)));

/** A part that opens something of its own (Orchestrate this project, Work with other people). */
export function openPartHtml(l) {
  return optionButton({ cls: 'su-part', id: 'su-li-' + idOf(l.key), act: 'open-line', value: l.key,
    inner: markerShape(l.markKind || 'off', 16) + '<span class="su-li-text"><span class="su-li-t">' + esc(l.title) + '</span>' + (l.sub ? '<span class="su-li-s">' + esc(l.sub) + '</span>' : '') + '</span>' +
      '<span class="su-li-word">' + esc(l.word || '') + '</span>' + ROW_CHEVRON });
}
/** A heading between the parts of a page. `id`: a place a link can land on. */
export const headHtml = (text, id) => '<h4 class="su-h"' + (id ? ' id="' + id + '" tabindex="-1"' : '') + '>' + esc(text) + '</h4>';
