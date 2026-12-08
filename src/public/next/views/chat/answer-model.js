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
import { cleanPageTitle, slugTitle, readUnits } from '../../shared/cited-path.js';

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
  // plan, then read: a page the AI CHOSE that was not sent at all ('planned-not-sent') —
  // said as that, never as "a page that matched"
  if (read.budgetNotableReason === 'planned-not-sent') {
    const list = Array.isArray(read.leftOut) ? read.leftOut.filter((x) => x && typeof x.path === 'string' && x.path) : [];
    const c = isCount(read.leftOutCount) && read.leftOutCount > 0 ? read.leftOutCount : (list.length || null);
    return { count: c, planned: true };
  }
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
  let notQuoted = 0; const out0 = {};
  if (total !== null) {
    if (Array.isArray(quoted) && list && (!quoted.length || quoted.some((x) => x && typeof x === 'object'))) {
      // round V (item 4): the SAME unit as the Sources — a source with its Key
      // Facts companions is one; the read pages fold into them
      const ru = readUnits(list, quoted);
      out0.units = ru.units.length;
      notQuoted = ru.units.filter((u) => !ru.quoted.has(u)).length;
    } else if (Array.isArray(quoted) && list) {
      const q = new Set(quoted.filter((x) => typeof x === 'string'));
      notQuoted = list.filter((p) => !q.has(p)).length;
    } else {
      const qn = Array.isArray(quoted) ? quoted.length : (isCount(quoted) ? quoted : 0);
      notQuoted = Math.max(0, total - qn);
    }
  }
  const pin = pinnedOf(message);
  const out = { total: out0.units != null ? out0.units : total, notQuoted, leftOut: pin ? null : leftOutOf(read) };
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
  if (lo.planned) {
    return isCount(lo.count) && lo.count > 0 ? plural(lo.count, 'chosen page was', 'chosen pages were') + ' not sent, no room' : 'A chosen page was not sent, no room';
  }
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
  if (rt && Object.hasOwn(rt, path) && typeof rt[path] === 'string' && rt[path].trim()) return cleanPageTitle(rt[path]);
  const ct = message && message.citationTitles && typeof message.citationTitles === 'object' ? message.citationTitles : null;
  if (ct && Object.hasOwn(ct, path) && typeof ct[path] === 'string' && ct[path].trim()) return cleanPageTitle(ct[path]);
  if (typeof titleOf === 'function') {
    let t = '';
    try { t = titleOf(path); } catch { t = ''; }
    if (typeof t === 'string' && t.trim()) return cleanPageTitle(t);
  }
  return slugTitle(path);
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

// ── HOW THE PAGES WERE CHOSEN (2026-12-08, "plan, then read", DESIGN §3.3) ───
// `read.plan` is the record of step 1 (the AI choosing pages from a short card
// each); the words below are the same in Simple and Pro and never behind a
// control: a fallback's reason and a chosen page that was not sent are
// outcomes (data-never-pro).
const PLAN_HOWS = ['planner', 'fallback', 'small-wiki', 'date'];
const PLAN_FAILED_WORDS = Object.freeze({
  provider: 'the AI call failed',
  'max-tokens': 'the reply was cut off',
  'bad-reply': 'the reply could not be read',
  empty: 'it chose no page',
});
/** "Pages were chosen by matching words — choosing pages from the wiki's cards failed (the reply could not be read)." */
export function fallbackSentence(failed) {
  const why = Object.hasOwn(PLAN_FAILED_WORDS, failed) ? PLAN_FAILED_WORDS[failed] : null;
  return 'Pages were chosen by matching words — choosing pages from the wiki\u2019s cards failed' + (why ? ' (' + why + ')' : '') + '.';
}

/** The answer's validated `read.plan`, or null (selection asks, small wikis before this release, older answers). */
export function planOf(message) {
  const read = readOf(message);
  const p = read && read.plan && typeof read.plan === 'object' && !Array.isArray(read.plan) ? read.plan : null;
  if (!p || !PLAN_HOWS.includes(p.how)) return null;
  const chosen = (Array.isArray(p.chosen) ? p.chosen : [])
    .filter((c) => c && typeof c.path === 'string' && c.path)
    .map((c) => ({ path: c.path, why: typeof c.why === 'string' ? c.why.trim() : '' }));
  const cs = p.cardsShown && typeof p.cardsShown === 'object' && isCount(p.cardsShown.sources) && isCount(p.cardsShown.other) ? p.cardsShown : null;
  return {
    how: p.how, by: p.by === 'date' || p.by === 'relevance' ? p.by : null, chosen,
    cardsShown: cs, cardsTotal: isCount(p.cardsTotal) ? p.cardsTotal : null,
    failed: Object.hasOwn(PLAN_FAILED_WORDS, p.failed) ? p.failed : null,
    priced: p.priced && typeof p.priced === 'object' ? p.priced : null,
    usage: p.usage && typeof p.usage === 'object' ? p.usage : null,
    // fix round R3: which model chose, its failed first try, the code's date selection
    model: typeof p.model === 'string' && p.model ? p.model : null,
    planner: p.planner === 'planning' || p.planner === 'answer' ? p.planner : null,
    firstTry: p.firstTry && typeof p.firstTry === 'object' && !Array.isArray(p.firstTry)
      ? { asked: typeof p.firstTry.asked === 'string' ? p.firstTry.asked : null, failed: Object.hasOwn(PLAN_FAILED_WORDS, p.firstTry.failed) ? p.firstTry.failed : null,
        usage: p.firstTry.usage && typeof p.firstTry.usage === 'object' ? p.firstTry.usage : null } : null,
    dateSelected: p.dateSelected && typeof p.dateSelected === 'object' && Array.isArray(p.dateSelected.paths)
      ? { kind: p.dateSelected.kind, n: p.dateSelected.n, month: p.dateSelected.month, year: p.dateSelected.year, paths: p.dateSelected.paths.filter((x) => typeof x === 'string'),
        ...(typeof p.dateSelected.topic === 'string' && p.dateSelected.topic ? { topic: p.dateSelected.topic } : {}) } : null,
  };
}

/**
 * Which model chose the pages, in words (fix round R3): "Pages chosen by
 * Flash 3.7." — and, when the planning model failed and the answer's model
 * chose instead, that too (an outcome: never behind a control). `labelOf`
 * names a model id (the view's catalogue label); the id itself otherwise.
 */
export function chooserSentence(plan, labelOf) {
  if (!plan) return '';
  const name = (id) => (typeof labelOf === 'function' && id ? (labelOf(id) || id) : id);
  const parts = [];
  if (plan.model) parts.push('Pages chosen by ' + name(plan.model) + (plan.planner === 'answer' ? ', the answer\u2019s model' : '') + '.');
  if (plan.firstTry && plan.firstTry.asked) {
    const why = plan.firstTry.failed && Object.hasOwn(PLAN_FAILED_WORDS, plan.firstTry.failed) ? PLAN_FAILED_WORDS[plan.firstTry.failed] : 'it failed';
    parts.push(name(plan.firstTry.asked) + ', the planning model, was asked first (' + why + ').');
  }
  return parts.join(' ');
}

/** The code's date selection, in words (fix round R3). */
export function dateSelectedSentence(plan) {
  const d = plan && plan.dateSelected;
  if (!d) return '';
  const n = d.paths.length;
  // final audit A3: a topic in a period — the sources of that period that name it
  if (d.topic && (d.kind === 'month' || d.kind === 'year')) {
    const when = d.kind === 'month' ? monthWords(d.month) : d.year;
    return n ? 'The app chose the ' + (n === 1 ? 'source' : n + ' sources') + ' dated ' + when + ' whose text names \u201c' + d.topic + '\u201d; any other page was read for context.'
      : 'The app found no source dated ' + when + ' whose text names \u201c' + d.topic + '\u201d.';
  }
  const what = d.kind === 'month' && typeof d.month === 'string' ? 'every source dated ' + monthWords(d.month)
    : d.kind === 'year' && typeof d.year === 'string' ? (n === 1 ? 'the source' : 'the ' + n + ' sources') + ' dated ' + d.year
    : (n === 1 ? 'the newest source' : 'the ' + n + ' newest sources');
  // a "latest N" ask with nothing dated has no period to name (it said "dated undefined")
  if (!n) return d.kind === 'month' || d.kind === 'year' ? 'The app found no source dated ' + (d.kind === 'month' ? monthWords(d.month) : d.year) + '.' : 'The app found no source with a date.';
  return 'The app chose ' + what + ' by their own dates' + (n > 0 && d.kind === 'month' ? ' (' + n + ')' : '') + '; any other page was read for context.';
}
const MONTH_WORDS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function monthWords(m) {
  const x = /^(\d{4})-(\d{2})$/.exec(String(m || ''));
  return x && Number(x[2]) >= 1 && Number(x[2]) <= 12 ? MONTH_WORDS[Number(x[2]) - 1] + ' ' + x[1] : String(m || '');
}

/**
 * The drawer's "How the pages were chosen" section as data, or null for an
 * answer that has nothing to say (an older answer with no record).
 *   { how: 'planner'|'fallback'|'small-wiki'|'selection', title, headline,
 *     sentence, rows: [{ path, title, why, notSent }], cards }
 * `headline` says the counts; every count here is the record's own, and the
 * pages read are the Sources' / row's / map's (`read.pages`, `read.digests`).
 */
export function howChosenModel(o) {
  const x = o || {};
  const m = x.message || null;
  const read = readOf(m);
  const pin = pinnedOf(m);
  const plan = planOf(m);
  if (!plan) {
    if (!pin) return null;
    const n = isCount(pin.count) && pin.count > 0 ? pin.count : null;
    return {
      how: 'selection', title: 'You chose the pages',
      headline: n !== null ? plural(n, 'page', 'pages') + ' selected on the map — none had to be chosen for you.' : 'The pages were selected on the map — none had to be chosen for you.',
      sentence: '', rows: [], cards: '',
    };
  }
  const pages = read && isCount(read.pages) ? read.pages : null;
  const part = read && isCount(read.digests) ? Math.min(read.digests, pages === null ? read.digests : pages) : 0;
  const readLine = pages === null ? '' : 'read ' + fmtCount(Math.max(0, pages - part)) + ' whole' + (part ? ', ' + fmtCount(part) + ' in part' : '');
  const notSentPaths = new Set(read && Array.isArray(read.leftOut) ? read.leftOut.filter((e) => e && typeof e.path === 'string').map((e) => e.path) : []);
  if (plan.how === 'small-wiki') {
    return {
      how: 'small-wiki', title: 'Every page fit',
      headline: 'This wiki is small enough to read whole, so no pages had to be chosen' + (readLine ? ' · ' + readLine : '') + '.',
      sentence: '', rows: [], cards: '',
    };
  }
  if (plan.how === 'fallback') {
    return {
      how: 'fallback', title: 'Chosen by matching words',
      headline: readLine ? readLine.charAt(0).toUpperCase() + readLine.slice(1) + '.' : '',
      sentence: fallbackSentence(plan.failed), rows: [], cards: '',
    };
  }
  const chooser = chooserSentence(plan, x.modelLabelOf);
  const dated = dateSelectedSentence(plan);
  const n = plan.chosen.length;
  const cards = plan.cardsTotal !== null
    ? 'from the cards of ' + fmtCount(plan.cardsTotal) + (plan.cardsShown ? ' (' + fmtCount(plan.cardsShown.sources) + ' sources, ' + fmtCount(plan.cardsShown.other) + ' others shown)' : '')
    : '';
  const notSent = plan.chosen.filter((c) => notSentPaths.has(c.path)).length;
  const headline = ['Chose ' + plural(n, 'page', 'pages') + (cards ? ' ' + cards : ''), readLine, notSent ? plural(notSent, 'chosen page was', 'chosen pages were') + ' not sent, no room' : '']
    .filter(Boolean).join(' · ');
  if (plan.how === 'date') {
    // the planner failed; the code's date selection was read alone (an outcome, said in both modes)
    return {
      how: 'date', title: 'Chosen by date',
      headline, sentence: [dated, fallbackSentence(plan.failed).replace('Pages were chosen by matching words — ', 'Adding context pages failed: ')].filter(Boolean).join(' '),
      rows: plan.chosen.map((c) => ({ path: c.path, title: titleFor(c.path, m, x.titleOf), why: c.why, notSent: notSentPaths.has(c.path) })),
      cards,
    };
  }
  return {
    how: 'planner', title: plan.by === 'date' ? 'Chosen by date' : (plan.by === 'relevance' ? 'Chosen by relevance' : 'Chosen by the AI'),
    headline, sentence: [dated, chooser].filter(Boolean).join(' '),
    rows: plan.chosen.map((c) => ({ path: c.path, title: titleFor(c.path, m, x.titleOf), why: c.why, notSent: notSentPaths.has(c.path) })),
    cards,
  };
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
  const row = readRowModel(m, list.length ? list : null, list.length ? sources : quotedPaths);
  const ru = list.length ? readUnits(list, sources) : null;
  let leftOut = null;
  if (row && row.leftOut) {
    const recorded = read && Array.isArray(read.leftOut) ? read.leftOut.filter((e) => e && typeof e.path === 'string' && e.path) : [];
    const rows = recorded.map((e) => pageRow(e.path, m, x.titleOf));
    const count = row.leftOut.count;
    leftOut = {
      count,
      rows,
      more: isCount(count) && count > rows.length ? count - rows.length : 0,
      note: row.leftOut.planned
        ? (count === 1 ? 'It was chosen as one to read, but no room was left to send it.' : 'They were chosen to be read, but no room was left to send them.')
        : isCount(read && read.pages) && read.pages > 0
        ? (count === 1 || (!isCount(count) && rows.length <= 1) ? 'It matched the question, but ' : 'They matched the question, but ') + plural(read.pages, 'page', 'pages') + ' had already been read.'
        : 'It matched the question, but no room was left to read it.',
    };
  }
  const notQuoted = (ru ? ru.units.filter((u) => !ru.quoted.has(u)) : list.filter((p) => !quoted.has(p))).map((p) => pageRow(p, m, x.titleOf));
  return {
    howChosen: howChosenModel(x),
    bars: barsOf(read),
    leftOut,
    pinnedLine: row && row.pinned ? leftOutLine(row) : '',
    readCount: ru ? ru.units.length : (list.length || (read && isCount(read.pages) ? read.pages : 0)),
    listKept: list.length > 0,
    // D4 (fix round 1): ONE count for one thing — the drawer's "quoted" is the
    // Sources' count (a page quoted from its title only is quoted: it is in
    // the Sources, not in the read list). `titleOnlyQuoted` says how many of
    // them were not among the pages read.
    quotedCount: sources.length,
    titleOnlyQuoted: ru ? ru.titleOnly : 0,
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
    const tot = recordedTotalUsd(m);
    if (pr.free === true && tot === null) figure = 'free';
    else if (tot !== null) figure = tot === 0 ? 'free' : (formatUsdHonest(tot) || '');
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
  // THE TWO PARTS (plan, then read): when step 1 (choosing the pages) was
  // billed, the cost says it apart — "choosing pages $0.005 · answer $0.008" —
  // in both modes (never Pro-only); Pro adds each step's tokens. The figure
  // above is then the TOTAL (the caller sums the two recorded prices).
  let parts = ''; let planTokens = ''; let answerTokens = '';
  const plan = planOf(m);
  const pp = plan && plan.priced ? plan.priced : null;
  const money = (r) => (r && r.free === true ? 'free' : (r && typeof r.costUsd === 'number' && Number.isFinite(r.costUsd) ? formatUsdHonest(r.costUsd) : ''));
  if (pp && pr) {
    const a = money(pp); const b = money(pr);
    if (a && b) parts = PLAN_PART_LABEL + ' ' + a + ' · ' + ANSWER_PART_LABEL + ' ' + b;
  }
  if (x.pro && pp && plan.usage) {
    // final audit B2: the tokens of BOTH tries when the planning model's first try was billed (the cost beside it is their sum)
    const f = plan.firstTry && plan.firstTry.usage && isCount(plan.firstTry.usage.inputTokens) && isCount(plan.firstTry.usage.outputTokens) ? plan.firstTry.usage : null;
    const u = f ? { inputTokens: plan.usage.inputTokens + f.inputTokens, outputTokens: plan.usage.outputTokens + f.outputTokens } : plan.usage;
    if (isCount(u.inputTokens) && isCount(u.outputTokens) && (u.inputTokens || u.outputTokens)) {
      planTokens = PLAN_PART_LABEL + ': ' + fmtCount(u.inputTokens) + ' tokens in · ' + fmtCount(u.outputTokens) + ' out';
      if (tokens) answerTokens = ANSWER_PART_LABEL + ': ' + tokens;
    }
  }
  return { figure, line, tokens, rates, parts, planTokens, answerTokens };
}
const PLAN_PART_LABEL = 'choosing pages';
const ANSWER_PART_LABEL = 'answer';

/**
 * The recorded TOTAL of an answer that made two calls, in USD: the answer's
 * price plus step 1's, each as recorded when answered. null when either is not
 * a recorded price (the caller then says only what it can). A free pair is 0.
 */
export function recordedTotalUsd(message) {
  const plan = planOf(message);
  const pp = plan && plan.priced ? plan.priced : null;
  const pr = message && message.priced && typeof message.priced === 'object' ? message.priced : null;
  if (!pp || !pr) return null;
  const n = (r) => (r.free === true ? 0 : (typeof r.costUsd === 'number' && Number.isFinite(r.costUsd) && r.costUsd >= 0 ? r.costUsd : null));
  const a = n(pp); const b = n(pr);
  return a === null || b === null ? null : a + b;
}
