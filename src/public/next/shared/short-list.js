// shared/short-list.js — SHORT LISTS EVERYWHERE (v4.24.0, owner's yes): the newest few, equal ones as one
// line with their number, and "All 23 ›" to the whole list with its search field. PURE: strings and arrays.
//
//   shortOf(items, { first, keyOf })   → { rows: [{ item, n, items }], total, more }
//        `items` newest first. `keyOf(item)` = what makes two equal ('' = never); an equal one joins the
//        newest of its kind. `first` rows are kept (4). `more`: something is not on the screen.
//   allButton(total, { id, attrs })    → the one door to the whole list
//   searchField({ id, label, value, attrs })
//   found(text, query)                 → does every word of the query stand in the text?

import { button } from './button.js';
import { fmtCount } from './format.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const attrsOf = (a) => Object.entries(a || {}).map(([k, v]) => ' ' + k + '="' + esc(v) + '"').join('');

export const FIRST = 4;

export function shortOf(items, o) {
  const list = Array.isArray(items) ? items : [];
  const x = o || {};
  const rows = [];
  const by = new Map();
  for (const item of list) {
    const k = typeof x.keyOf === 'function' ? x.keyOf(item) : '';
    const g = k ? by.get(k) : null;
    if (g) { g.items.push(item); g.n++; continue; }
    const r = { item, n: 1, items: [item] };
    if (k) by.set(k, r);
    rows.push(r);
  }
  const first = Number.isInteger(x.first) && x.first > 0 ? x.first : FIRST;
  return { rows: rows.slice(0, first), total: list.length, more: rows.length > first || rows.slice(0, first).some((r) => r.n > 1) };
}

export const allButton = (total, o) => '<div class="kit-all">' + button({ kind: 'quiet', size: 'sm', label: 'All ' + fmtCount(total), id: o.id, attrs: o.attrs || {} })
  .replace('</span></button>', '<span class="visually-hidden"> ' + esc(o.what || '') + '</span> <span aria-hidden="true">›</span></span></button>') + '</div>';

export const searchField = (o) => '<div class="kit-find"><label class="visually-hidden" for="' + esc(o.id) + '">' + esc(o.label) + '</label><input type="search" class="cn-input" id="' + esc(o.id) + '"' + attrsOf(o.attrs) +
  ' placeholder="' + esc(o.label) + '…" autocomplete="off" spellcheck="false" value="' + esc(o.value || '') + '"></div>';

export const found = (text, query) => {
  const t = String(text || '').toLowerCase();
  return String(query || '').toLowerCase().split(/\s+/).filter(Boolean).every((w) => t.includes(w));
};
