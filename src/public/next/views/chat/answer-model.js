// views/chat/answer-model.js — the answer body's WORDS and COUNTS (Ask answer
// redesign, CONTRACT Amendment 6, package H; PROPOSAL rev 3 ASK-4…ASK-8,
// ASK-16). PURE: no DOM, no fetch, no state — text and records in, plain
// objects out. views/chat/answer-parts.js draws what this module decides;
// views/chat/read-drawer.js opens the "What this answer read" drawer from it.
//
// ── THE INTERFACE (frozen in H's first commit; G calls it) ───────────────────
//   readRowModel(message, readList, quoted)
//       → { total, notQuoted, leftOut: { count: n|null } | null,
//           pinned?: { titleOnly, notSent } } | null
//     message   the assistant message (its `read` record, `pinned` record)
//     readList  the pages it read (the `read` frame's list or `readPaths`),
//               or null for an answer that kept none
//     quoted    the quoted pages: an array of paths (exact) or a number
//     null when there is nothing to say (no read record and no read list).
//     `leftOut` is keyed on `read.budgetNotable` (NEVER `budgetLimited`: that
//     is nearly every answer — v4.5.0 audit M2) and is only for an UNPINNED
//     answer; its count comes from I's `read.leftOutCount` / `read.leftOut`
//     when recorded, else null (the uncounted words).
//   readRowTitle(model)   "42 of the 50 pages read, not quoted"
//   leftOutLine(model)    the calm second line, or '' when nothing was left
//                         out: "1 page that matched was left out for space",
//                         "A page that matched was left out for space"
//   readDrawerModel({ message, readList, sources, titleOf, pro })
//       → the drawer's sections as data (bars, left out, read-not-quoted,
//         cost); see the function.
//   costWords({ message, costText, modelLabel, elapsedMs, pro }) → strings

import { fmtCount } from '../../shared/format.js';
import { formatUsdHonest } from '../../shared/format-usd.js';
import { pageTypeOf } from '../../shared/answer.js';

export const LEFT_OUT_UNCOUNTED = 'A page that matched was left out for space';
/** The kind column's words (Pro), and the drawer's rows. */
export const KIND_WORD = Object.freeze({ entity: 'entity', concept: 'concept', summary: 'summary', other: 'page' });
/** How many read-not-quoted rows the drawer shows before "Show all N". */
export const DRAWER_FIRST = 6;

const isCount = (v) => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const plural = (n, one, many) => fmtCount(n) + ' ' + (n === 1 ? one : many);
const strList = (a) => (Array.isArray(a) ? [...new Set(a.filter((x) => typeof x === 'string' && x))] : null);

/** The answer's `read` record, or null. */
function readOf(m) {
  return m && m.read && typeof m.read === 'object' && !Array.isArray(m.read) ? m.read : null;
}
/** A selection ask's record (CN-24), or null. */
function pinnedOf(m) {
  return m && m.pinned && typeof m.pinned === 'object' && !Array.isArray(m.pinned) ? m.pinned : null;
}

/**
 * The left-out fact of an UNPINNED answer: null when nothing notable was left
 * out; `{ count }` (a number when I's record carries it, else null) when
 * `budgetNotable` says a page that matched did not fit.
 */
function leftOutOf(read) {
  if (!read || read.budgetNotable !== true) return null;
  if (isCount(read.leftOutCount) && read.leftOutCount > 0) return { count: read.leftOutCount };
  // I's record says null when the notice is due but no page can be counted
  // (budgetNotableReason 'other'): the uncounted words, never a count guessed
  // from the named list (integration fix)
  if (Object.prototype.hasOwnProperty.call(read, 'leftOutCount') && read.leftOutCount === null) return { count: null };
  const list = Array.isArray(read.leftOut) ? read.leftOut.filter((x) => x && typeof x.path === 'string' && x.path) : null;
  return { count: list && list.length ? list.length : null };
}

export function readRowModel(message, readList, quoted) {
  const read = readOf(message);
  const list = strList(readList);
  if (!read && !list) return null;
  const total = list ? list.length : (isCount(read.pages) ? read.pages : null);
  let notQuoted = 0;
  if (total !== null) {
    if (Array.isArray(quoted) && list) {
      const q = new Set(quoted.filter((x) => typeof x === 'string'));
      notQuoted = list.filter((p) => !q.has(p)).length;
    } else {
      const qn = Array.isArray(quoted) ? quoted.length : (isCount(quoted) ? quoted : 0);
      notQuoted = Math.max(0, total - qn);
    }
  }
  const pin = pinnedOf(message);
  const out = { total, notQuoted, leftOut: pin ? null : leftOutOf(read) };
  if (pin) {
    const titleOnly = isCount(pin.titleOnly) ? pin.titleOnly : 0;
    const notSent = isCount(pin.notSent) ? pin.notSent : 0;
    out.pinned = { titleOnly, notSent };
  }
  return out;
}

/** The row's title: "43 of the 50 pages read, not quoted", or, when every page
 *  read was quoted, the drawer's own name. Fix round B (B2): it names the read
 *  total — "43 more pages read" beside "8 quoted" added up to 51 when one quoted
 *  page was seen by its title only (7 of the 8 were read; 7 + 43 = 50). */
export function readRowTitle(model) {
  if (!model) return '';
  if (model.notQuoted > 0 && isCount(model.total) && model.total >= model.notQuoted) return fmtCount(model.notQuoted) + ' of the ' + plural(model.total, 'page', 'pages') + ' read, not quoted';
  if (model.notQuoted > 0) return plural(model.notQuoted, 'more page', 'more pages') + ' read, not quoted';
  return 'What this answer read';
}

/** The calm second line: only when something that matched was left out. */
export function leftOutLine(model) {
  if (!model) return '';
  if (model.pinned) {
    const parts = [];
    if (model.pinned.titleOnly > 0) parts.push(plural(model.pinned.titleOnly, 'selected page', 'selected pages') + ' went by title only');
    if (model.pinned.notSent > 0) parts.push(plural(model.pinned.notSent, 'selected page was', 'selected pages were') + ' not sent, no room');
    return parts.join(' · ');
  }
  const lo = model.leftOut;
  if (!lo) return '';
  if (isCount(lo.count) && lo.count > 0) return plural(lo.count, 'page that matched was', 'pages that matched were') + ' left out for space';
  return LEFT_OUT_UNCOUNTED;
}

/** "3.8 s", "42 s", "6m 22s". */
export function secondsWords(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '';
  const s = ms / 1000;
  if (s < 10) return (Math.round(s * 10) / 10).toFixed(1) + ' s';
  if (s < 60) return Math.round(s) + ' s';
  const m = Math.floor(s / 60);
  return m + 'm ' + Math.round(s - m * 60) + 's';
}

/** A page's title: the answer's own record first (I's `readTitles`), then
 *  the caller's (the map's layout), then the humanised file name. */
function titleFor(path, message, titleOf) {
  const rt = message && message.readTitles && typeof message.readTitles === 'object' ? message.readTitles : null;
  if (rt && Object.hasOwn(rt, path) && typeof rt[path] === 'string' && rt[path].trim()) return rt[path].trim();
  const ct = message && message.citationTitles && typeof message.citationTitles === 'object' ? message.citationTitles : null;
  if (ct && Object.hasOwn(ct, path) && typeof ct[path] === 'string' && ct[path].trim()) return ct[path].trim();
  if (typeof titleOf === 'function') {
    let t = '';
    try { t = titleOf(path); } catch { t = ''; }
    if (typeof t === 'string' && t.trim()) return t.trim();
  }
  const slug = String(path).split('/').pop().replace(/\.md$/i, '');
  return slug ? slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : String(path);
}

/** One page as a drawer row. */
function pageRow(path, message, titleOf) {
  return { path, title: titleFor(path, message, titleOf), kind: KIND_WORD[pageTypeOf(path).type] };
}

/**
 * The three bars, each saying what it counts and the limit it hit:
 *   pages      "50 of 50 pages · the limit" (the page cap was hit), or
 *              "31 pages · its text space is full" (the characters ran out
 *              first), or "12 of 50 pages"
 *   titles     "169 titles · its space is full" / "40 titles"
 *   history    "2 earlier messages of the 20 it keeps" (I's `historyMax`)
 * Each: { id, label, figure, value, total, unit, full, note }.
 */
function barsOf(read) {
  if (!read) return [];
  const bars = [];
  if (isCount(read.pages)) {
    const max = isCount(read.maxPages) && read.maxPages > 0 ? read.maxPages : null;
    const capHit = max !== null && read.pages >= max;
    const textHit = !capHit && read.budgetLimited === true && isCount(read.pageChars) && isCount(read.pageBudget) && read.pageBudget > 0;
    const chars = isCount(read.pageChars) ? ' (' + fmtCount(read.pageChars) + ' characters)' : '';
    let figure; let note = ''; let value = read.pages; let total = max;
    if (capHit) {
      figure = fmtCount(read.pages) + ' of ' + plural(max, 'page', 'pages') + ' · the limit';
      note = 'An answer reads at most ' + fmtCount(max) + ' pages; this one used all ' + fmtCount(read.pages) + chars + '.';
    } else if (textHit) {
      figure = plural(read.pages, 'page', 'pages') + ' · its text space is full';
      value = Math.min(read.pageChars, read.pageBudget); total = read.pageBudget;
      note = 'An answer reads at most ' + fmtCount(read.pageBudget) + ' characters of page text; these pages used ' + fmtCount(read.pageChars) + '.';
    } else {
      figure = max !== null ? fmtCount(read.pages) + ' of ' + plural(max, 'page', 'pages') : plural(read.pages, 'page', 'pages');
    }
    // the recent intent's openings, counted apart from the pages read whole (2026-12-08, audit N4)
    if (isCount(read.skimmed) && read.skimmed > 0) figure += ' · and ' + plural(read.skimmed, 'opening', 'openings');
    bars.push({ id: 'pages', label: 'Pages read', figure, value, total: total !== null ? Math.max(total, value) : null, unit: textHit ? 'count' : 'pages', full: capHit || textHit, note });
  }
  if (isCount(read.cataloguePages)) {
    const full = read.catalogueCut === true;
    const hasBudget = isCount(read.catalogueChars) && isCount(read.catalogueBudget) && read.catalogueBudget > 0;
    bars.push({
      id: 'titles', label: 'Titles listed, so it knows what else exists',
      figure: plural(read.cataloguePages, 'title', 'titles') + (full ? ' · its space is full' : ''),
      value: hasBudget ? Math.min(read.catalogueChars, read.catalogueBudget) : read.cataloguePages,
      total: hasBudget ? read.catalogueBudget : null, unit: 'count', full, note: '',
    });
  }
  if (isCount(read.historyMessages)) {
    const max = isCount(read.historyMax) && read.historyMax > 0 ? read.historyMax : null;
    const n = read.historyMessages;
    bars.push({
      id: 'history', label: 'Conversation so far',
      figure: plural(n, 'earlier message', 'earlier messages') + (max !== null ? ' of the ' + fmtCount(max) + ' it keeps' : ''),
      value: max !== null ? Math.min(n, max) : n, total: max, unit: 'count', full: max !== null && n >= max, note: '',
    });
  }
  return bars;
}

/**
 * The drawer as data:
 *   { bars, leftOut: { count, rows, more, note } | null,
 *     pinnedLine, quotedCount, titleOnlyQuoted, readCount, listKept, notQuoted: [rows], cost }
 * rows are { path, title, kind }. `leftOut.rows` is [] when the record names
 * no page (an answer from before I's record): `note` then says the fact.
 */
export function readDrawerModel(o) {
  const x = o || {};
  const m = x.message || null;
  const read = readOf(m);
  const list = strList(Array.isArray(x.readList) ? x.readList : (m && m.readPaths)) || [];
  const sources = Array.isArray(x.sources) ? x.sources.filter((s) => s && typeof s.path === 'string') : [];
  // a source's companions (a Key Facts supplement numbered as its article) are quoted too
  const quotedPaths = [];
  for (const s of sources) { quotedPaths.push(s.path); for (const c of Array.isArray(s.companions) ? s.companions : []) if (typeof c === 'string') quotedPaths.push(c); }
  const quoted = new Set(quotedPaths);
  const row = readRowModel(m, list.length ? list : null, quotedPaths);
  let leftOut = null;
  if (row && row.leftOut) {
    const recorded = read && Array.isArray(read.leftOut) ? read.leftOut.filter((e) => e && typeof e.path === 'string' && e.path) : [];
    const rows = recorded.map((e) => pageRow(e.path, m, x.titleOf));
    const count = row.leftOut.count;
    leftOut = {
      count,
      rows,
      more: isCount(count) && count > rows.length ? count - rows.length : 0,
      note: isCount(read && read.pages) && read.pages > 0
        ? (count === 1 || (!isCount(count) && rows.length <= 1) ? 'It matched the question, but ' : 'They matched the question, but ') + plural(read.pages, 'page', 'pages') + ' had already been read.'
        : 'It matched the question, but no room was left to read it.',
    };
  }
  const notQuoted = list.filter((p) => !quoted.has(p)).map((p) => pageRow(p, m, x.titleOf));
  return {
    bars: barsOf(read),
    leftOut,
    pinnedLine: row && row.pinned ? leftOutLine(row) : '',
    readCount: list.length || (read && isCount(read.pages) ? read.pages : 0),
    listKept: list.length > 0,
    // D4 (fix round 1): ONE count for one thing — the drawer's "quoted" is the
    // Sources' count (a page quoted from its title only is quoted: it is in
    // the Sources, not in the read list). `titleOnlyQuoted` says how many of
    // them were not among the pages read.
    quotedCount: sources.length,
    titleOnlyQuoted: list.length ? sources.filter((s) => !list.includes(s.path)
      && !(Array.isArray(s.companions) && s.companions.some((c) => list.includes(c)))).length : 0,
    notQuoted,
    cost: costWords(x),
  };
}

/**
 * The cost's words: `figure` "$0.0048" (G's costText first, else the price
 * recorded when answered), `line` "$0.0048 · Flash Lite 3.5 · 1.9 s", and in
 * Pro `tokens` "12,343 tokens in · 426 out" and `rates` "priced when
 * answered: $0.10 in / $0.40 out per 1M".
 */
export function costWords(o) {
  const x = o || {};
  const m = x.message || null;
  const pr = m && m.priced && typeof m.priced === 'object' ? m.priced : null;
  let figure = typeof x.costText === 'string' && x.costText.trim() ? x.costText.trim() : '';
  if (!figure && pr) {
    if (pr.free === true) figure = 'free';
    else if (typeof pr.costUsd === 'number') figure = formatUsdHonest(pr.costUsd) || '';
  }
  const model = typeof x.modelLabel === 'string' ? x.modelLabel.trim() : '';
  const secs = secondsWords(typeof x.elapsedMs === 'number' ? x.elapsedMs : (m && m.elapsedMs));
  const line = [figure || 'not recorded for this answer', model, secs].filter(Boolean).join(' · ');
  let tokens = ''; let rates = '';
  if (x.pro) {
    const u = m && m.usage && typeof m.usage === 'object' ? m.usage : null;
    if (u && isCount(u.inputTokens) && isCount(u.outputTokens) && (u.inputTokens || u.outputTokens)) {
      tokens = fmtCount(u.inputTokens) + ' tokens in · ' + fmtCount(u.outputTokens) + ' out' +
        (isCount(u.cachedReadTokens) && u.cachedReadTokens ? ' · ' + fmtCount(u.cachedReadTokens) + ' cached' : '');
    }
    if (pr && pr.free !== true && typeof pr.inPerM === 'number' && typeof pr.outPerM === 'number') {
      const r = (n) => '$' + (Math.round(n * 10000) / 10000).toFixed(Math.max(2, (String(Math.round(n * 10000) / 10000).split('.')[1] || '').length));
      rates = 'priced when answered: ' + r(pr.inPerM) + ' in / ' + r(pr.outPerM) + ' out per 1M';
    }
  }
  return { figure, line, tokens, rates };
}
