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
 *   · zoomLevelOf, titleBudgetFor — what each zoom shows by default (§5.3);
 *   · MAP-1…16 (Amendment 7): TYPE_KEYS (optional `on` keys, absent = on),
 *     onlyType, typesOn/typesOff, stateWords (THE ONE source of the state's
 *     words), the kindOff0..3 mask bits and the focused / answerLit flag
 *     bits, PINNED / pinnedMask (NOT ALWAYS: never-faint), isFaint (the
 *     shader's rule), scopeCounts / scopePages (MAP-6, the breadcrumb's scope),
 *     LEGEND_LINE2 (the legend's second line).
 *
 * THE PANEL'S CONTRACT (Amendment 7 §2.3; layers-panel.js draws it, the stage
 * owns the state and the presses):
 *   layersPanelHtml({ on, counts, facts, pro, scopeLabel, hasOthers }) → HTML
 *     on         normalizeLayers(…) — all thirteen keys
 *     counts     scopeCounts(…): { read, earlier, mostLinked, orphans,
 *                recentWeek, recentMonth, types: { summary, entity, concept,
 *                other } } over the breadcrumb's scope; null = not known yet.
 *                A SELECTING count (the first six) counts only pages that are
 *                not faint, and its chip selects exactly those; type counts
 *                include faint pages.
 *     facts      { state: 'idle'|'loading'|'ready'|'failed', undated }
 *     pro        Pro adds ONLY the per-row ⓘ (the source sentence)
 *     scopeLabel the domain's label, or null for the whole brain (the foot)
 *     hasOthers  the loaded layouts hold any kind 'other' page: draw the
 *                "Other pages" row (never depends on scope: no row appears or
 *                disappears while panning)
 *   Hooks the stage wires (frozen):
 *     data-cst-layer="<key>"            a switch (role="switch"), any ALL_KEYS
 *                                       boolean key, or "recent" (off ↔ week)
 *     data-cst-seg / the kit segmented  ids cstview (research|everything|custom),
 *                                       cstlinks (answer|all)
 *     data-cst-only="<kind>"            "Only" on a type row (summary|entity|
 *                                       concept|other)
 *     data-cst-act="layer-select" + data-cst-layer-sel="<read|earlier|
 *       mostLinked|orphans|recent>"     a count's chip ("Select the 42 pages")
 *     data-cst-recent                   the Week ▾ listbox's root (the kit
 *                                       listbox; the stage reads the value
 *                                       'week' | 'month' from its change)
 *     the kit's infoTip, opened inside the panel with data-tip-bound
 *   Rows' order and their data-cst-row names are frozen: views, always,
 *   read, earlier, links, summaries, entities, concepts, others, types,
 *   titles, domains, mostLinked, orphans, recent.
 *   Classes the stage emits and the panel's CSS styles: cst-lg-row (each
 *   legend line; NOT cst-lg-line, which is the All-links glyph) with
 *   cst-lg-line2 on the second, cst-lg-faint (the faint entry's glyph),
 *   cst-tool-pressed, cst-ly-*, cst-dlabel-filter.
 *
 * Phase 2 (Health) and phase 3 (Who wrote it) are NOT here: no layer draws
 * what the app cannot yet back.
 */

import { LAYER_LEGEND, LAYER_LEGEND_SHORT, LAYER_STATE } from './model.js';

/** The switches, in the panel's order. `types` is the on-disk key of the
 *  SHAPES row (● ▲ ■ on each dot; never renamed on disk: saved views sync with
 *  conversations, and an older build REQUIRES the nine keys). */
export const LAYER_KEYS = Object.freeze(['titles', 'links', 'read', 'earlier', 'domains', 'types', 'mostLinked', 'orphans', 'recent']);
/** MAP-1 (Amendment 7): the page-type switches — OPTIONAL keys of `on`
 *  (absent = true; an older validator drops them, no migration). Off = the
 *  type's pages are FAINT (about 15 %), never hidden, and pinned pages stay. */
export const TYPE_KEYS = Object.freeze(['summaries', 'entities', 'concepts', 'others']);
/** type key → the page kind (the layout's node.kind) and back. */
export const KIND_OF_TYPE = Object.freeze({ summaries: 'summary', entities: 'entity', concepts: 'concept', others: 'other' });
export const TYPE_OF_KIND = Object.freeze({ summary: 'summaries', entity: 'entities', concept: 'concepts', other: 'others' });
/** Every key of `on`: the nine, then the four types. */
export const ALL_KEYS = Object.freeze([...LAYER_KEYS, ...TYPE_KEYS]);
const ALL_TYPES_ON = Object.freeze({ summaries: true, entities: true, concepts: true, others: true });

/** Research view (the default): the answer, its links, titles by zoom, read pages, the selection; every type bright. */
export const RESEARCH = Object.freeze({ titles: true, links: 'answer', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off', ...ALL_TYPES_ON });
/** Everything view: every layer of phase 1 on (Added recently: this week, as the acceptance pictures l2/l3 draw it); every type bright. */
export const EVERYTHING = Object.freeze({ titles: true, links: 'all', read: true, earlier: true, domains: true, types: true, mostLinked: true, orphans: true, recent: 'week', ...ALL_TYPES_ON });

const BOOL_KEYS = ['titles', 'read', 'earlier', 'domains', 'types', 'mostLinked', 'orphans'];
/** A LayersState's `on` from anything (the remembered setting, a saved view):
 *  unknown keys dropped, a missing or wrong value takes Research's (a missing
 *  type key reads as on: an older build's view shows every type). */
export function normalizeLayers(x) {
  const src = x && typeof x === 'object' ? (x.on && typeof x.on === 'object' ? x.on : x) : {};
  const on = {};
  for (const k of BOOL_KEYS) on[k] = typeof src[k] === 'boolean' ? src[k] : RESEARCH[k];
  on.links = src.links === 'all' || src.links === 'answer' ? src.links : RESEARCH.links;
  on.recent = ['off', 'week', 'month'].includes(src.recent) ? src.recent : RESEARCH.recent;
  for (const k of TYPE_KEYS) on[k] = typeof src[k] === 'boolean' ? src[k] : true;
  return on;
}
/** The state as the contract stores it: { on: { … } } (all thirteen keys). */
export function layersState(on) { return { on: normalizeLayers(on) }; }

/** 'research' | 'everything' | 'custom' — derived, never stored. Any type
 *  switched off is 'custom' (Research and Everything have every type on). */
export function viewOf(on) {
  const x = normalizeLayers(on);
  const same = (v) => ALL_KEYS.every((k) => x[k] === v[k]);
  if (same(RESEARCH)) return 'research';
  if (same(EVERYTHING)) return 'everything';
  return 'custom';
}

/** MAP-16 "Only": that type on, the other types (`others` included) off,
 *  every other layer unchanged. kind: 'concept' | 'concepts' | … */
export function onlyType(on, kind) {
  const t = TYPE_KEYS.includes(kind) ? kind : TYPE_OF_KIND[kind];
  const x = normalizeLayers(on);
  if (!t) return x;
  for (const k of TYPE_KEYS) x[k] = k === t;
  return x;
}
/** The type keys that are on, in TYPE_KEYS order; `others` counts only when
 *  the brain has such pages (hasOthers). */
export function typesOn(on, o) {
  const x = normalizeLayers(on);
  const hasOthers = !!(o && o.hasOthers);
  return TYPE_KEYS.filter((k) => (k !== 'others' || hasOthers) && x[k]);
}
/** The type keys that are off (faint), as typesOn. */
export function typesOff(on, o) {
  const x = normalizeLayers(on);
  const hasOthers = !!(o && o.hasOthers);
  return TYPE_KEYS.filter((k) => (k !== 'others' || hasOthers) && !x[k]);
}

/**
 * THE ONE SOURCE of the state's words (MAP-5, MAP-14): the Layers button, the
 * head line's part, the Custom tab's line and the legend's filter entry all
 * read THIS, so they cannot disagree.
 *   stateWords(on, { hasOthers }) → {
 *     key:     'research' | 'everything' | 'only' | 'custom'
 *     kind:    the one bright kind ('concept' …) when key = 'only', else null
 *     label:   'Research' | 'Everything' | 'Concepts only' | 'Custom'
 *     button:  'Layers · Research' …  (the tool bar's Layers button)
 *     head:    '' at Research, else the label ("· Concepts only" in the head line)
 *     tabLine: the line under the three tabs (the active tab's)
 *     legend:  the legend's filter entry, or null when no type is faint
 *     allFaint: every type is off (only pinned pages are bright)
 *   }
 * research / everything when viewOf says so; "‹Type› only" when exactly one
 * type is on (whatever the other layers); otherwise custom. `others` takes
 * part only when the brain has other pages (hasOthers).
 */
export function stateWords(on, o) {
  const x = normalizeLayers(on);
  const hasOthers = !!(o && o.hasOthers);
  const view = viewOf(x);
  const onT = typesOn(x, { hasOthers }); const offT = typesOff(x, { hasOthers });
  let key = view; let kind = null;
  if (view === 'custom' && onT.length === 1 && offT.length > 0) { key = 'only'; kind = KIND_OF_TYPE[onT[0]]; }
  // a brain with no other pages: `others` off alone changes nothing on screen
  else if (view === 'custom' && offT.length === 0 && !hasOthers) {
    const y = { ...x, others: true };
    const v2 = viewOf(y); if (v2 !== 'custom') key = v2;
  }
  const allFaint = onT.length === 0;
  const label = key === 'only' ? LAYER_STATE.only(kind) : LAYER_STATE[key];
  return {
    key, kind, label,
    button: LAYER_STATE.button(label),
    head: key === 'research' ? '' : label,
    tabLine: LAYER_STATE.tabLine(key, { kind, faint: offT.map((k) => KIND_OF_TYPE[k]), allFaint }),
    legend: offT.length ? LAYER_STATE.legend({ kind: key === 'only' ? kind : null, faint: offT.map((k) => KIND_OF_TYPE[k]), allFaint }) : null,
    allFaint,
  };
}

// ── the flag attribute ───────────────────────────────────────────────────
/** One bit per mark. A float attribute holds them exactly (< 2^24); the
 *  shader tests a bit with floor/mod (no integer ops needed). */
export const BIT = Object.freeze({
  quoted: 0, selected: 1, read: 2, earlier: 3, mostLinked: 4, orphan: 5, recentWeek: 6, recentMonth: 7, titleOnly: 8, newPage: 9, muchLinked: 10,
  /** mask-only: draw the pages by shape (the kind is its own static attribute) */
  types: 11,
  /** mask-only (MAP-1): the type of kind code k (kindCode) is switched off →
   *  its pages are FAINT unless pinned. One bit per kind, so a type toggle or
   *  "Only" still changes the ONE mask uniform (0 buffer uploads). */
  kindOff0: 12, kindOff1: 13, kindOff2: 14, kindOff3: 15,
  /** flag (dynamic): the page whose card is open (the stage's focus, nav.sel).
   *  Changes at most once per press: ≤ 1 flags upload per focus change. */
  focused: 16,
  /** flag (dynamic): the answer's own lit shape — quoted, via pages, Connect's
   *  numbered steps (the stage's baseLit > 0, NOT the hover's or the focus's
   *  neighbours' light). The shader's copy of isFaint's `lit > 0`. */
  answerLit: 17,
});
export const bit = (name) => 2 ** BIT[name];
/** What every mask holds (the stage's "always drawn" marks). NOT the set that
 *  decides "never faint": ALWAYS holds muchLinked, which computeFlags sets on
 *  every much-linked page — keyed on it, every hub would stay bright. */
export const ALWAYS = Object.freeze(['quoted', 'selected', 'titleOnly', 'newPage', 'muchLinked']);
const ALWAYS_MASK = ALWAYS.reduce((m, k) => m + bit(k), 0);
/** MAP-1/2 never-hide: the pages a type filter never fades — quoted (and
 *  numbered), selected, sent by title only, just saved, focused. The answer's
 *  lit shape (via pages, Connect's numbered steps, the flight) is the other
 *  half of the rule: isFaint's `lit > 0` (the shader reads it as the
 *  answerLit flag bit). */
export const PINNED = Object.freeze(['quoted', 'selected', 'titleOnly', 'newPage', 'focused']);
export const pinnedMask = PINNED.reduce((m, k) => m + bit(k), 0);
/** The kindOff bit's name for a kind code (0 entity, 1 concept, 2 summary, 3 other). */
export const kindOffBit = (code) => 'kindOff' + (Math.max(0, Math.min(3, code | 0)));
/** The mask uniform for a layers state: ALWAYS plus each layer that is on,
 *  plus kindOff<k> for each page type that is off. */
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
  for (const t of TYPE_KEYS) if (!x[t]) m += bit(kindOffBit(kindCode(KIND_OF_TYPE[t])));
  return m;
}
/** Is bit `name` set in the number v? */
export function hasBit(v, name) { return Math.floor(v / bit(name)) % 2 === 1; }
/** The bits a toggle of `key` may change in the mask (T10: only its own). */
export const LAYER_BITS = Object.freeze({ titles: [], links: [], domains: [], read: ['read'], earlier: ['earlier'], mostLinked: ['mostLinked'], orphans: ['orphan'], recent: ['recentWeek', 'recentMonth'], types: ['types'],
  summaries: ['kindOff2'], entities: ['kindOff0'], concepts: ['kindOff1'], others: ['kindOff3'] });

/** The kind attribute (static): the page's folder decides its shape. */
export function kindCode(kind) { return kind === 'entity' ? 0 : kind === 'concept' ? 1 : kind === 'summary' ? 2 : 3; }

/**
 * THE FAINT RULE (MAP-1/2), the same as the shader's: a page is faint when its
 * type is off in the mask AND it is not pinned (no PINNED flag) AND the
 * answer does not light it (lit > 0: its lit shape). kind: a kind code or a
 * kind name. A faint page is drawn at about 15 % with no glow and no title,
 * and it is INERT: no hover, no click, no lasso, no arrow key, no select count.
 */
export function isFaint(flags, kind, lit, mask) {
  const code = typeof kind === 'number' ? kind : kindCode(kind);
  if (!hasBit(+mask || 0, kindOffBit(code))) return false;
  if (((+flags || 0) & pinnedMask) !== 0) return false;
  return !(lit > 0);
}
/** The opacity a faint page is drawn at (the shader's constant). */
export const FAINT_ALPHA = 0.15;

/**
 * MAP-6 SCOPE COUNTS (the panel's counts, over the breadcrumb's scope): the
 * whole brain, or ONE domain at the domain, neighbourhood and page levels.
 *   scopeCounts({ N, dom, kindCode, scope, faint, sets }) → {
 *     read, earlier, mostLinked, orphans, recentWeek, recentMonth,
 *     types: { summary, entity, concept, other } }
 *   N, dom (per page domain index), kindCode (per page code, layers.kindCode),
 *   scope: a domain index or null (the whole brain), faint(g) → bool,
 *   sets: { read, earlier, mostLinked, orphans, recentWeek, recentMonth }:
 *     iterables of page indices, or null where not known yet (→ null count).
 * A count that SELECTS counts only pages in scope that are not faint (the
 * chip selects exactly those: scopePages); type counts include faint pages.
 * O(N) for the type counts plus O(|set|) for each set: run per breadcrumb
 * change and per panel draw, never per frame.
 */
export function scopeCounts(o) {
  const x = o || {};
  const N = x.N | 0; const dom = x.dom; const kc = x.kindCode; const scope = x.scope == null ? null : x.scope;
  const faint = typeof x.faint === 'function' ? x.faint : () => false;
  const inScope = (g) => g != null && g >= 0 && g < N && (scope == null || dom[g] === scope);
  const sets = x.sets || {};
  const cnt = (gs) => { if (gs == null) return null; let k = 0; for (const g of gs) if (inScope(g) && !faint(g)) k++; return k; };
  const types = { summary: 0, entity: 0, concept: 0, other: 0 };
  const name = ['entity', 'concept', 'summary', 'other'];
  for (let g = 0; g < N; g++) if (scope == null || dom[g] === scope) types[name[kc ? kc[g] : 3] || 'other']++;
  return { read: cnt(sets.read), earlier: cnt(sets.earlier), mostLinked: cnt(sets.mostLinked), orphans: cnt(sets.orphans), recentWeek: cnt(sets.recentWeek), recentMonth: cnt(sets.recentMonth), types };
}
/** The pages a count's chip selects: exactly the ones scopeCounts counted. */
export function scopePages(gs, o) {
  const x = o || {};
  const N = x.N | 0; const dom = x.dom; const scope = x.scope == null ? null : x.scope;
  const faint = typeof x.faint === 'function' ? x.faint : () => false;
  const out = [];
  for (const g of gs || []) if (g != null && g >= 0 && g < N && (scope == null || dom[g] === scope) && !faint(g)) out.push(g);
  return out;
}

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
export const LEGEND_KEYS = Object.freeze(['selected', 'titleOnly', 'newPage', 'earlier', 'allLinks', 'faint', 'types', 'mostLinked', 'orphans', 'recentWeek', 'recentMonth', 'counts']);
/** The legend's SECOND line (Amendment 7 §0.4): the marks the "Page types"
 *  and "On the map" layers add. Line 1 is the answer's line (with "quoted —
 *  always shown") and the answer's own layers; line 2 is drawn only when one
 *  of these is drawn. Each line is one line (nowrap). */
export const LEGEND_LINE2 = Object.freeze(['faint', 'types', 'mostLinked', 'orphans', 'recentWeek', 'recentMonth', 'counts']);
/** drawn = { selected: bool, …, faint: stateWords(…).legend | null } (what IS drawn now) → [{ key, text }]. */
export function legendEntries(drawn) {
  const d = drawn || {};
  // `short`: the same mark in fewer words (LAYER_LEGEND_SHORT), said only while the line would not fit
  return LEGEND_KEYS.filter((k) => d[k]).map((k) => {
    const text = k === 'faint' && typeof d.faint === 'string' ? d.faint : LAYER_LEGEND[k];
    const short = k === 'faint' && typeof d.faint === 'string' ? null : LAYER_LEGEND_SHORT[k];
    return short && short !== text ? { key: k, text, short } : { key: k, text };
  });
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
/** Domain names carry a count line at the wide view, or when Added recently
 *  is on, or (MAP-5) when a page type is faint ("61 concepts of 240 pages"). */
export function countsShown(on, level, o) {
  const x = normalizeLayers(on);
  return x.domains && (level === 'brain' || x.recent !== 'off' || typesOff(x, o).length > 0);
}
