// views/chat/map-model.js — what the Map beside Ask SAYS and DECIDES
// (Constellation, package C; owner decisions CN-1 … CN-18, 2026-12-05).
//
// PURE: no DOM, no fetch, no state. views/chat/map.js (the controller) asks
// this module what to draw and which page carries which number;
// scripts/test-constellation-ask.js runs the same functions in plain Node.
//
// ── ONE NAME ON SCREEN (CN-15) ──────────────────────────────────────────────
// Every word the Ask page shows about the map is in MAP_WORDS. The name on
// screen is "Map"; the project's working name never appears on an app screen,
// and the still drawing is "Light · still drawing" (the code name of that tier
// is not a word a person reads). scripts/test-constellation-ask.js scans this
// module's strings and the markup it feeds for both forbidden words.
//
// ── ONE NUMBERING (CN-8) ────────────────────────────────────────────────────
// A badge's number IS the Sources number. Both come from ONE function, the
// answer renderer (shared/answer.js renderAnswer): while the answer streams it
// runs over the text written so far (cut before any `[source:` that has not
// closed yet, so a half-written marker never names a page), and when the
// answer is done the thread's own paint runs it over the final answer with
// the server's `citedPages`. The final numbering governs (CN-7): `settleList`
// is built from the final Sources and nothing else, so a provisional badge
// whose citation the final answer dropped is gone after `done`.

import * as W from '../../shared/constellation/model.js';
import { rememberedLevel } from '../../shared/constellation/tiers.js';
import { answerShape, degreePercentile, centrePages } from '../../shared/constellation/shape.js';

/** The words — every one of them from shared/constellation/model.js, the ONE
 *  words file the stage reads too (integration, 2026-12-05). */
const EXPLAIN = W.tierExplain({ tier: 'light', reason: 'slow' });
export const MAP_WORDS = Object.freeze({
  button: W.MAP,
  // Amendment 6 (ASK-18, owner words): the head's button opens and closes the
  // whole map; a phone opens it full screen, and the ⤢ says so.
  show: 'Show the map',
  hide: 'Hide the map',
  phone: 'Map ⤢',
  // ASK-13: the full-screen panel's quiet button, and the tab it leaves
  hideList: 'Hide list',
  newTag: W.NEW_TAG,
  showOnMap: W.SHOW_ON_MAP,
  kicker: W.MAP,
  kickerAnswer: 'the answer’s pages',
  kickerWriting: 'writing the answer',
  kickerStill: W.STILL_KICKER,
  kickerBrain: 'your brain',
  clearMap: W.BUTTONS.clearMap,
  fullScreen: W.BUTTONS.fullScreen,
  leaveFull: W.BUTTONS.leaveFullScreen,
  close: W.BUTTONS.close,
  connect: W.BUTTONS.connect,
  // Amendment 7 (MAP-13, K): the head's two text buttons carry their tooltip (title + aria-description)
  connectTip: 'Find the pages that link two pages',
  clearTip: 'Remove this answer from the map',
  tierLine: W.TIER_LINE,
  tierInfo: W.BUTTONS.tierInfo,
  tierLead: EXPLAIN.body[0],
  tierAuto: EXPLAIN.body[1],
  openSettings: W.BUTTONS.openSettings,
  fullMap: W.BUTTONS.fullMap,
  region: W.REGION_LABEL,
  unlinked: W.UNLINKED,
  moreSoon: W.MORE_SOON,
  panelTitle: W.PANEL_TITLE,
  brainHeadline: W.BRAIN_PROMPT,
  loadFailed: W.LOAD_FAILED,
  loadFailedLine: W.LOAD_FAILED_LINE,
});

/** The Map's words for shared/answer.js's Sources slot (`opts.map.words`). */
export const SOURCES_WORDS = Object.freeze({
  show: W.SHOW_ON_MAP, more: W.MORE_SOON, unlinked: W.UNLINKED, linkedFrom: W.linkedFrom, andMore: W.andMore,
});

/** The setting's modes (GET /api/config/constellation `mode`). */
export const MAP_MODES = Object.freeze(['auto', 'full', 'light', 'off']);
/** The drawing levels the stage reports (`stage.tier`). */
export const MAP_TIERS = Object.freeze(['full', 'soft', 'light', 'still']);

/**
 * A setting as the client may trust it: never throws, defaults auto / closed / none. `measured` is what this computer
 * remembers ({ level, at }, the server's `tier`); `tier` the level it holds the map at NOW, or null. A bare word (v4.21
 * and before: one slow moment was enough) is not believed: that computer is measured afresh.
 */
export function normalizeMapSetting(raw, now = Date.now()) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const kept = r.measured && typeof r.measured === 'object' ? r.measured : r.tier && typeof r.tier === 'object' ? r.tier : null;
  return {
    mode: MAP_MODES.indexOf(r.mode) === -1 ? 'auto' : r.mode,
    mapOpen: r.mapOpen === true,
    tier: rememberedLevel(kept, now),
    measured: kept,
  };
}

/** Off draws no Map button, no "Show on the map", and leaves Ask exactly as before. */
export function mapAvailable(setting) {
  return !!setting && setting.mode !== 'off' && MAP_MODES.indexOf(setting.mode) !== -1;
}

/**
 * The grey "Running lighter on this computer" line (CN-1, CN-17): shown
 * whenever the map draws at a level other than the one the setting chose —
 * Auto chooses Full, so any lower level under Auto; under Light, the still
 * drawing. Never on a level the person picked.
 */
export function tierLineShown(mode, tier) {
  if (MAP_TIERS.indexOf(tier) === -1) return false;
  if (mode === 'auto') return tier !== 'full';
  if (mode === 'full' || mode === 'light') return tier !== mode;
  return false;
}

/** The kicker: "Map · the answer’s pages", "Map · writing the answer",
 *  "Map · Light · still drawing" (the still drawing names itself), "Map · your brain",
 *  "Map · Connect two notes", and full screen's "Full screen · Opened from Ask · ‹title›
 *  · All N domains" — the stage's own kicker words (shared/constellation/model.js). */
export function mapKicker(o) {
  const x = o || {};
  if (x.fullScreen) return W.kicker({ fullScreen: x.fullScreen });
  if (x.tier === 'still') return MAP_WORDS.kicker + ' · ' + MAP_WORDS.kickerStill;
  if (x.view === 'connect') return W.kicker({ view: 'connect' });
  if (x.streaming) return MAP_WORDS.kicker + ' · ' + MAP_WORDS.kickerWriting;
  if (x.hasAnswer) return MAP_WORDS.kicker + ' · ' + MAP_WORDS.kickerAnswer;
  return MAP_WORDS.kicker + ' · ' + MAP_WORDS.kickerBrain;
}

const countOk = (v) => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

/**
 * The head line: "50 pages read, 8 quoted" (settled), "50 pages read, 4
 * quoted so far" (streaming), "8 quoted" (an answer whose read count was not
 * recorded), or the whole-brain line. "read" is said in words here and in
 * Sources' head, where it first appears (CN-8).
 */
export function mapHeadline(o) {
  const x = o || {};
  if (!x.hasAnswer && !x.streaming) return x.answers > 0 ? W.CLEARED_PROMPT : MAP_WORDS.brainHeadline;
  const quoted = countOk(x.quoted) ? x.quoted : 0;
  const q = quoted + ' quoted' + (x.streaming ? ' so far' : '');
  // Fix round B (B2): the pages quoted from their title only are an ASIDE to the
  // quoted count ("8 quoted (1 from its title only)"), so 50 read = 7 quoted + 43
  // not quoted reads true beside the read row's "43 of the 50 pages read"
  return (countOk(x.read) ? plural(x.read, 'page', 'pages') + ' read, ' + q : q) + W.titleOnlyAside(x.titleOnly, x.atLeast);
}

/** Sources' head when the map is available: "Sources · 8 quoted · 50 pages read for this answer". */
export function sourcesHeadWords(o) {
  const x = o || {};
  const quoted = countOk(x.quoted) ? x.quoted : 0;
  let s = 'Cited pages · ' + quoted + ' quoted' + (x.streaming ? ' so far' : '') + W.titleOnlyAside(x.titleOnly, x.atLeast);
  // Amendment 6 (ASK-5): a settled answer's read count is the read row's
  // ("+ 42 more pages read, not quoted ›"); the head says "Sources · 8 quoted".
  // While it streams there is no read row yet, so the head still says it.
  if (x.streaming && countOk(x.read)) s += ' · ' + plural(x.read, 'page', 'pages') + ' read for this answer';
  return s;
}

/**
 * The text an answer has written so far, cut before a `[source:` marker that
 * has not closed yet. shared/markdown.js matches `[source:…]` up to the next
 * `]`, so an open marker mid-stream would run on to a LATER bracket and name
 * the wrong page; cutting it out means a provisional badge only ever comes
 * from a marker the model finished writing.
 */
export function closedCitationText(text) {
  const t = typeof text === 'string' ? text : '';
  const open = t.lastIndexOf('[source:');
  if (open === -1) return t;
  const close = t.indexOf(']', open);
  return close === -1 ? t.slice(0, open) : t;
}

/**
 * The provisional Sources while an answer streams: the answer renderer run
 * over the closed text. With the `read` frame's pages known, a citation is a
 * page only when it is one of the pages read (strict); with no frame (an older
 * server) the renderer's own path-shape rule decides. `render` is
 * shared/answer.js renderAnswer, injected so this module stays pure.
 *   → [{ n, path, title, type }]
 */
export function provisionalSources(text, readPages, render) {
  if (typeof render !== 'function') return [];
  const pages = Array.isArray(readPages) ? readPages.filter((p) => typeof p === 'string') : undefined;
  let out = null;
  try { out = render(closedCitationText(text), pages ? { pages } : {}); } catch { out = null; }
  const list = out && Array.isArray(out.sources) ? out.sources : [];
  return list.map((s) => ({ n: s.n, path: s.path, title: s.title, type: s.type }));
}

/**
 * Which quoted pages STAND ALONE (CN-18's dashed ring and Sources' "stands
 * alone"): no line of the answer's drawing reaches them. Read from the map's
 * own layout (`nodes[].path`, `nodes[].hub`, `edges[[i, j]]`), through the
 * SAME rule the map draws its links by (shared/constellation/shape.js
 * answerShape: a direct link to another quoted page, or one "via" page — not
 * quoted, not much-linked — that links two of them). Fix round B (B4): this
 * counted direct links only, so a page joined to the others through a via page
 * (a saved "Research: …" page) was said to stand alone while the map drew its
 * line into the cluster. A page the layout does not hold, or no layout at all,
 * is NOT claimed unlinked: nothing is said that the app cannot back. One
 * quoted page has no "others" and is never unlinked.
 *   → Set of paths that are unlinked
 */
const CENTRES = new WeakMap();
/** The layout's centre pages (shape.js centrePages, by node id), memoised per layout object. */
function centreOfLayout(layout, adj) {
  if (CENTRES.has(layout)) return CENTRES.get(layout);
  const kind = new Map(); const title = new Map(); let count = 0;
  layout.nodes.forEach((nd, i) => {
    if (!nd) return;
    const k = Number.isInteger(nd.id) ? nd.id : i;
    kind.set(k, nd.kind); title.set(k, W.nodeTitle(nd)); count = Math.max(count, k + 1);
  });
  const out = centrePages({ count, kindOf: (g) => kind.get(g), neighbours: (g) => adj.get(g) || [], titleOf: (g) => title.get(g) });
  CENTRES.set(layout, out);
  return out;
}
export function unlinkedPaths(paths, layout) {
  const out = new Set();
  const list = Array.isArray(paths) ? paths.filter((p) => typeof p === 'string') : [];
  if (list.length < 2 || !layout || !Array.isArray(layout.nodes) || !Array.isArray(layout.edges)) return out;
  // the edges number the nodes as the stage reads them (their place in `nodes`; `id` when given)
  const id = new Map(); const hub = new Set();
  layout.nodes.forEach((nd, i) => {
    if (!nd || typeof nd.path !== 'string') return;
    const k = Number.isInteger(nd.id) ? nd.id : i;
    id.set(nd.path, k);
    if (nd.hub === true) hub.add(k);
  });
  const adj = new Map();
  const nbrs = (a) => { let s = adj.get(a); if (!s) { s = []; adj.set(a, s); } return s; };
  for (const e of layout.edges) {
    if (!Array.isArray(e) || e.length < 2 || !Number.isInteger(e[0]) || !Number.isInteger(e[1]) || e[0] === e[1]) continue;
    nbrs(e[0]).push(e[1]); nbrs(e[1]).push(e[0]);
  }
  const ids = list.map((p) => (id.has(p) ? id.get(p) : null));
  const q = [...new Set(ids.filter((v) => v !== null))];
  // fix round R4: the brain's centre (the author's own page) is never a via — the stage's rule (centreOfLayout)
  const centre = centreOfLayout(layout, adj);
  const alone = new Set(q.length === 1 ? q : answerShape({ quoted: q, neighbours: (g) => adj.get(g) || [], isHub: (g) => hub.has(g), viaMaxDegree: degreePercentile(layout.nodes.map((nd, i) => (adj.get(nd && Number.isInteger(nd.id) ? nd.id : i) || []).length)), isCentre: (g) => centre.has(g) }).unlinked);
  list.forEach((p, i) => { if (ids[i] !== null && alone.has(ids[i])) out.add(p); });
  return out;
}

/** How many pages link TO a page, from the layout's `linksIn` (Pro's "linked
 *  from N pages" — the reader's backlinks count, never `degree`, which counts
 *  neighbours in both directions), by path. A layout without it says nothing. */
export function linkCounts(layout) {
  const out = new Map();
  if (!layout || !Array.isArray(layout.nodes)) return out;
  for (const nd of layout.nodes) {
    if (nd && typeof nd.path === 'string' && countOk(nd.linksIn)) out.set(nd.path, { linksIn: nd.linksIn, hub: nd.hub === true });
  }
  return out;
}

/**
 * What `stage.settle` receives: the FINAL Sources, number for number — the
 * final numbering governs (CN-7). `sources` is the list the thread's paint
 * drew under the answer (shared/answer.js renderAnswer over the final answer
 * and `citedPages`), so every badge n has Sources row n with the same title.
 *   → [{ n, ref: { domain, path }, title, linked }]
 */
export function settleList(sources, domain, unlinked) {
  const list = Array.isArray(sources) ? sources : [];
  const loose = unlinked instanceof Set ? unlinked : new Set();
  return list
    .filter((s) => s && Number.isInteger(s.n) && s.n >= 1 && typeof s.path === 'string' && s.path)
    .map((s) => ({ n: s.n, ref: { domain: String(domain || ''), path: s.path }, title: String(s.title || s.path), linked: !loose.has(s.path) }));
}

/**
 * The calls that bring the stage from what it shows to `next` provisional
 * Sources while streaming: a `cite` for every number that is new or now names
 * another page. Numbers only grow while the text grows, but a cut marker can
 * re-number, so a changed path is cited again.
 *   → [{ n, ref }]
 */
export function citeDiff(shown, next, domain) {
  const had = new Map();
  for (const s of Array.isArray(shown) ? shown : []) if (s && Number.isInteger(s.n)) had.set(s.n, s.path);
  const out = [];
  for (const s of Array.isArray(next) ? next : []) {
    if (!s || !Number.isInteger(s.n)) continue;
    if (had.get(s.n) !== s.path) out.push({ n: s.n, ref: { domain: String(domain || ''), path: s.path }, title: String(s.title || s.path) });
  }
  return out;
}

/** The `new` tag on the Map button (CN-3): until the map is first opened, or 30 days. */
export const NEW_TAG_DAYS = 30;
export function showNewTag(seen, now) {
  const s = seen && typeof seen === 'object' ? seen : {};
  if (s.opened === true) return false;
  const first = typeof s.firstSeenAt === 'number' && Number.isFinite(s.firstSeenAt) ? s.firstSeenAt : null;
  if (first === null) return true;
  return (now - first) < NEW_TAG_DAYS * 24 * 3600 * 1000;
}

/** The split needs room: below this window width the map opens full screen inside the app. */
export const SPLIT_MIN_WIDTH = 1000;
export function layoutFor(width, wantFull) {
  if (wantFull) return 'full';
  return typeof width === 'number' && width < SPLIT_MIN_WIDTH ? 'full' : 'split';
}

/** The answer the map shows: the one "Show on the map" picked, else the newest answer. */
export function answerIndexFor(thread, picked) {
  const t = Array.isArray(thread) ? thread : [];
  const ok = (i) => Number.isInteger(i) && i >= 0 && i < t.length && t[i] && t[i].role === 'assistant' && !t[i].error;
  if (ok(picked)) return picked;
  for (let i = t.length - 1; i >= 0; i--) if (ok(i)) return i;
  return null;
}

/** The question an answer at `index` answered (the user message before it), or ''. */
export function questionFor(thread, index) {
  const t = Array.isArray(thread) ? thread : [];
  for (let i = Math.min(index, t.length) - 1; i >= 0; i--) {
    if (t[i] && t[i].role === 'user' && typeof t[i].content === 'string') return t[i].content;
  }
  return '';
}

/** Read pages from the answer's own record: the count the server persisted (`read.pages`), or null. */
export function readCountOf(m) {
  const r = m && m.read && typeof m.read === 'object' ? m.read : null;
  return r && countOk(r.pages) ? r.pages : null;
}
