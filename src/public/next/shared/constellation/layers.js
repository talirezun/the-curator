/**
 * shared/constellation/layers.js — LAYERS ON THE MAP (CN-25, phase 1). PURE:
 * plain data in, plain data out; no DOM, no three.js. Words come from
 * model.js (one words file).
 *
 *   · LAYER_KEYS, RESEARCH, EVERYTHING, normalizeLayers, viewOf — the switches,
 *     the two views (Research is the default), "Custom" when a switch differs;
 *   · BIT, ALWAYS, maskOf — ONE per-page flag attribute on the single Points
 *     draw (a bit field), ONE mask uniform: a toggle changes the uniform only
 *     (0 buffer uploads). The ALWAYS bits — quoted pages, the selection, pages
 *     sent by their title only, the page just saved — are in EVERY mask: no
 *     layer and no view can hide them (never-hide, T10);
 *   · mostLinkedSet — the most-linked rule (from linksIn, never neighbours);
 *   · recentOf / daysBetween — Added recently from the page's `created:` date
 *     (the facts route; never a file's time);
 *   · legendEntries / legendFaults — every DRAWN mark has its legend line (T11);
 *   · zoomLevelOf, titleBudgetFor — what each zoom shows by default (§5.3).
 *
 * Phase 2 (Health) and phase 3 (Who wrote it) are NOT here: no layer draws
 * what the app cannot yet back.
 */

import { LAYER_LEGEND } from './model.js';

/** The switches, in the panel's order. */
export const LAYER_KEYS = Object.freeze(['titles', 'links', 'read', 'earlier', 'domains', 'types', 'mostLinked', 'orphans', 'recent']);

/** Research view (the default): the answer, its links, titles by zoom, read pages, the selection. */
export const RESEARCH = Object.freeze({ titles: true, links: 'answer', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off' });
/** Everything view: every layer of phase 1 on (Added recently: this week, as the acceptance pictures l2/l3 draw it). */
export const EVERYTHING = Object.freeze({ titles: true, links: 'all', read: true, earlier: true, domains: true, types: true, mostLinked: true, orphans: true, recent: 'week' });

const BOOL_KEYS = ['titles', 'read', 'earlier', 'domains', 'types', 'mostLinked', 'orphans'];
/** A LayersState's `on` from anything (the remembered setting, a saved view):
 *  unknown keys dropped, a missing or wrong value takes Research's. */
export function normalizeLayers(x) {
  const src = x && typeof x === 'object' ? (x.on && typeof x.on === 'object' ? x.on : x) : {};
  const on = {};
  for (const k of BOOL_KEYS) on[k] = typeof src[k] === 'boolean' ? src[k] : RESEARCH[k];
  on.links = src.links === 'all' || src.links === 'answer' ? src.links : RESEARCH.links;
  on.recent = ['off', 'week', 'month'].includes(src.recent) ? src.recent : RESEARCH.recent;
  return on;
}
/** The state as the contract stores it: { on: { … } }. */
export function layersState(on) { return { on: normalizeLayers(on) }; }

/** 'research' | 'everything' | 'custom' — derived, never stored. */
export function viewOf(on) {
  const x = normalizeLayers(on);
  const same = (v) => LAYER_KEYS.every((k) => x[k] === v[k]);
  if (same(RESEARCH)) return 'research';
  if (same(EVERYTHING)) return 'everything';
  return 'custom';
}
/** How many switches differ from the Research view ("Layers · 1 on"). */
export function layersOnCount(on) {
  const x = normalizeLayers(on);
  return LAYER_KEYS.filter((k) => x[k] !== RESEARCH[k]).length;
}

// ── the flag attribute ───────────────────────────────────────────────────
/** One bit per mark. A float attribute holds them exactly (< 2^24); the
 *  shader tests a bit with floor/mod (no integer ops needed). */
export const BIT = Object.freeze({
  quoted: 0, selected: 1, read: 2, earlier: 3, mostLinked: 4, orphan: 5, recentWeek: 6, recentMonth: 7, titleOnly: 8, newPage: 9, muchLinked: 10,
  /** mask-only: draw the pages by shape (the kind is its own static attribute) */
  types: 11,
});
export const bit = (name) => 2 ** BIT[name];
/** What no layer, view or mode can hide (never-hide): in every mask. */
export const ALWAYS = Object.freeze(['quoted', 'selected', 'titleOnly', 'newPage', 'muchLinked']);
const ALWAYS_MASK = ALWAYS.reduce((m, k) => m + bit(k), 0);
/** The mask uniform for a layers state: ALWAYS plus each layer that is on. */
export function maskOf(on) {
  const x = normalizeLayers(on);
  let m = ALWAYS_MASK;
  if (x.read) m += bit('read');
  if (x.earlier) m += bit('earlier');
  if (x.mostLinked) m += bit('mostLinked');
  if (x.orphans) m += bit('orphan');
  if (x.recent === 'week') m += bit('recentWeek');
  if (x.recent === 'month') m += bit('recentMonth');
  if (x.types) m += bit('types');
  return m;
}
/** Is bit `name` set in the number v? */
export function hasBit(v, name) { return Math.floor(v / bit(name)) % 2 === 1; }
/** The bits a toggle of `key` may change in the mask (T10: only its own). */
export const LAYER_BITS = Object.freeze({ titles: [], links: [], domains: [], read: ['read'], earlier: ['earlier'], mostLinked: ['mostLinked'], orphans: ['orphan'], recent: ['recentWeek', 'recentMonth'], types: ['types'] });

/** The kind attribute (static): the page's folder decides its shape. */
export function kindCode(kind) { return kind === 'entity' ? 0 : kind === 'concept' ? 1 : kind === 'summary' ? 2 : 3; }

// ── the most-linked rule ─────────────────────────────────────────────────
/** A page is "most linked" when at least MIN pages link TO it (its linksIn,
 *  the reader's backlinks count — never its neighbours) and it is among the
 *  top SHARE of its own domain by linksIn (at least 1, at most CAP per domain). */
export const MOST_LINKED = Object.freeze({ min: 3, share: 0.01, cap: 25 });
export function mostLinkedSet(linksIn, dom, N) {
  const byDom = new Map();
  for (let g = 0; g < N; g++) { const k = dom[g]; if (!byDom.has(k)) byDom.set(k, []); byDom.get(k).push(g); }
  const out = new Set();
  for (const list of byDom.values()) {
    const quota = Math.min(MOST_LINKED.cap, Math.max(1, Math.ceil(list.length * MOST_LINKED.share)));
    const ranked = list.filter((g) => linksIn[g] >= MOST_LINKED.min).sort((a, b) => (linksIn[b] - linksIn[a]) || (a - b));
    for (const g of ranked.slice(0, quota)) out.add(g);
  }
  return out;
}

// ── Added recently ───────────────────────────────────────────────────────
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Whole days from a to b ('YYYY-MM-DD', UTC calendar days); null when either is not a real date. */
export function daysBetween(a, b) {
  const pa = DAY.exec(String(a || '')); const pb = DAY.exec(String(b || ''));
  if (!pa || !pb) return null;
  const ta = Date.UTC(+pa[1], +pa[2] - 1, +pa[3]); const tb = Date.UTC(+pb[1], +pb[2] - 1, +pb[3]);
  if (new Date(ta).getUTCDate() !== +pa[3] || new Date(tb).getUTCDate() !== +pb[3]) return null; // 2026-02-31
  return Math.round((tb - ta) / 86400000);
}
/** This week = created within the last 7 calendar days (today included);
 *  this month = within the last 30. A date ahead of today is not marked. */
export const RECENT_DAYS = Object.freeze({ week: 7, month: 30 });
export function recentOf(created, today) {
  const d = daysBetween(created, today);
  if (d == null || d < 0) return null;
  if (d < RECENT_DAYS.week) return 'week';
  if (d < RECENT_DAYS.month) return 'month';
  return null;
}
/** Today as 'YYYY-MM-DD' in the computer's own calendar. */
export function todayOf(date) {
  const t = date instanceof Date ? date : new Date();
  return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
}

// ── the legend ───────────────────────────────────────────────────────────
/** The legend keys a layer can draw, in order. */
export const LEGEND_KEYS = Object.freeze(['selected', 'titleOnly', 'newPage', 'earlier', 'allLinks', 'types', 'mostLinked', 'orphans', 'recentWeek', 'recentMonth', 'counts']);
/** drawn = { selected: bool, … } (what IS drawn now) → [{ key, text }]. */
export function legendEntries(drawn) {
  const d = drawn || {};
  return LEGEND_KEYS.filter((k) => d[k]).map((k) => ({ key: k, text: LAYER_LEGEND[k] }));
}
/** The drawn marks with no legend line (T11: must be []). */
export function legendFaults(drawn, entries) {
  const have = new Set((entries || []).map((e) => e.key));
  return LEGEND_KEYS.filter((k) => drawn && drawn[k] && !have.has(k));
}

// ── zoom ─────────────────────────────────────────────────────────────────
/** The four zooms of §5.3: 'brain' | 'domain' | 'neighbourhood' | 'page'.
 *  where = navigate.js whereAmI's level; allowance = semantic zoom's share
 *  of titles at the middle of the view (1 = every page may carry one). */
export function zoomLevelOf(where, allowance) {
  if (where === 'page') return 'page';
  if (where === 'domain') return allowance >= 1 ? 'neighbourhood' : 'domain';
  return 'brain';
}
/** Everything view puts more titles on a screen (§5.3); Titles off: only the
 *  selection's and the focus's. */
export function titleBudgetFor(base, on) {
  const x = normalizeLayers(on);
  if (!x.titles) return 0;
  return viewOf(x) === 'everything' ? Math.round(base * 1.4) : base;
}
/** Domain names carry a count line at the wide view, or when Added recently is on. */
export function countsShown(on, level) {
  const x = normalizeLayers(on);
  return x.domains && (level === 'brain' || x.recent !== 'off');
}
