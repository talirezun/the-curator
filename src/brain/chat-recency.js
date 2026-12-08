/**
 * src/brain/chat-recency.js — the RECENT intent of Ask (2026-12-07): "give me
 * the last 5 articles", "what did I add this week", "my newest sources".
 * PURE — no file, no network, no model, never writes stdout (chat.js is its
 * only caller; nothing here is on the MCP's import graph, and it stays silent
 * anyway). chat.js keeps the one budget loop (`fitCandidates`).
 *
 * WHY. Retrieval is keyword overlap and the catalogue is alphabetical, so a
 * question about TIME found nothing that knows about time: on a real 3,503-page
 * domain "the last 5 articles" read 1 of the 5 newest and named only 1 of them
 * anywhere in the prompt (the other four sorted after the catalogue's cut).
 *
 *   isRecentAsk(ask)        → true only for a time word WITH a source noun
 *                             (or "what did I add/write … recently"); see
 *                             RECENT_NEGATIVES in scripts/test-chat-recency.js
 *                             for the near-misses that must not match.
 *   recentCount(ask)        → N from the ask ("last 5", "ten newest"), default
 *                             RECENT_DEFAULT_N, at most RECENT_MAX_N.
 *   readLogFirstDates(log)  → Map(path → { date, kind }) — the FIRST ingest or
 *                             compile entry naming each page in log.md.
 *   pageDate(page, ctx)     → { date, kind: 'published' | 'added' } or null —
 *                             THE one date rule (below).
 *   datedSummaries(pages)   → every summary with its date, its role (article,
 *                             supplement, saved chat), newest first.
 *   buildRecentCatalogue(rows, budget, titleOf) → the catalogue for this intent.
 *
 * ── THE ONE DATE RULE (pageDate) ──────────────────────────────────────────
 *   1. `published: YYYY-MM-DD` (or `YYYY-MM` when the source stated only a
 *      month; F4, published-date.js) in the page's frontmatter → kind
 *      'published'. No other text is read as a publication date: a date in
 *      the prose is the model's to read, never ours to claim (Health's "Add
 *      publication dates" turns a stated one into `published:`, previewed).
 *      A month sorts before every day of that month (string order).
 *   2. else the FIRST `ingest`, `compile` or `mcp:compile_to_wiki` entry in
 *      log.md that names the page → kind 'added' (when it entered this wiki).
 *   3. else `created: YYYY-MM-DD` in the frontmatter → kind 'added' (the same
 *      fact, written by the same writers, for a page the log never named).
 *   4. else null — the page is listed last, "date not recorded".
 * A SUPPLEMENT ("Fact supplement to [[summaries/x]]", the MCP's Key Facts
 * pages) takes its parent's date (the newest parent when it names several) and
 * is not an article. A summary first written by a `compile` entry is a SAVED
 * CHAT answer, not an article. Deterministic: the same pages give the same
 * dates and the same order (ties by path, code units).
 */
import { parseFrontmatter } from './wiki-read.js';

export const RECENT_DEFAULT_N = 5;
export const RECENT_MAX_N = 10;

// ── Detection ────────────────────────────────────────────────────────────
// THE PERSON'S OWN ITEMS, NEVER A TOPICAL "LATEST" (tightened 2026-12-08,
// audit N1). The first rule (a time word next to any "source noun") fired on
// 19 of 27 ordinary questions — "What did Tesla report last year?", "show the
// last file system design", "what does the latest report say about brine" —
// because report / file / paper / page / notes double as verbs or ordinary
// nouns, and then read the five newest UNRELATED summaries instead of the
// matching pages. An ask is recent only when it asks for the person's OWN
// newest items, in one of six forms:
//   OWN      "my / our [N] latest|newest|most recent|last [N] <noun>"
//   I-VERB   "the last <noun> I wrote / we added" (the noun, then I/we + a verb)
//   COUNT    a count with the time word: "last 5 articles", "the 3 most recent
//            notes", "ten newest papers" ("few" / "couple" only with a strong noun)
//   COMMAND  the ask opens with list / show / give / get / fetch / find /
//            which are / what are and names "<time> <strong noun>": "list the
//            most recent articles", "give me the latest articles about zinc"
//   WHEN     "<noun> I/we <verb> <when>": "articles I ingested recently"
//   DID-I    "what did / have I <verb> [about X] <when>": "what did I add this
//            week", "what have I written about stoicism recently"
// A STRONG noun names an item of a wiki and nothing else (articles, sources,
// summaries, essays, posts, ingests, uploads); a WEAK one is also a verb or a
// common noun (notes, pages, papers, documents, reports, files) and counts only
// in the OWN, I-VERB, COUNT and WHEN forms. "… of" after the noun is a
// position inside something, never recency. The near-misses that must not match
// are RECENT_NEGATIVES in scripts/test-chat-recency.js (the audit's list included).
const TIME = '(?:latest|newest|most\\s+recent(?:ly\\s+(?:added|ingested|written))?|recent(?:ly\\s+(?:added|ingested|written|published))?|last|newly\\s+added)';
const STRONG = '(?:articles?|sources?|summar(?:y|ies)|essays?|posts?|ingests?|uploads?)';
const NOUN = '(?:articles?|sources?|summar(?:y|ies)|notes?|pages?|posts?|papers?|documents?|docs|essays?|reports?|ingests?|uploads?|files?)';
const NUM = '(?:\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|few|couple(?:\\s+of)?)';
const COUNT = '(?:\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)';
const NOT_OF = '\\b(?!\\s+of\\b)';
const VERB = '(?:add|added|ingest|ingested|write|written|wrote|upload|uploaded|save|saved|publish|published|got)';
const WHEN = `(?:recently|lately|this\\s+(?:week|month|year)|last\\s+(?:week|month|year)|(?:in\\s+)?the\\s+(?:last|past)\\s+(?:${NUM}\\s+)?(?:days?|weeks?|months?)|today|yesterday)`;
// OWN: "my latest articles", "my 3 most recent notes", "my latest five articles"
const RE_OWN = new RegExp(`\\b(?:my|our)\\s+(?:${COUNT}\\s+)?${TIME}\\s+(?:${COUNT}\\s+)?${NOUN}${NOT_OF}`);
// I-VERB: "the last article I wrote", "the newest notes we added"
const RE_I_VERB = new RegExp(`\\b${TIME}\\s+(?:${COUNT}\\s+)?${NOUN}\\s+(?:(?:that|which)\\s+)?(?:i|we)\\s+(?:have\\s+|'ve\\s+|had\\s+)?${VERB}\\b`);
// COUNT: "last 5 articles", "5 most recent articles", "the last few articles"
const RE_COUNT = new RegExp(`\\b${COUNT}\\s+${TIME}\\s+(?:(?:my|the|our)\\s+)?${NOUN}${NOT_OF}` + `|\\b${TIME}\\s+${COUNT}\\s+${NOUN}${NOT_OF}`
  + `|\\b${TIME}\\s+(?:few|couple(?:\\s+of)?)\\s+${STRONG}${NOT_OF}` + `|\\b(?:few|couple(?:\\s+of)?)\\s+${TIME}\\s+${STRONG}${NOT_OF}`);
// COMMAND: the ask opens with a list verb and names "<time> <strong noun>"
const RE_COMMAND = new RegExp(`^(?:(?:can|could|would|will)\\s+you\\s+)?(?:please\\s+)?(?:list|show|give|get|fetch|find|which\\s+are|what\\s+are)\\b(?:\\s+[\\w']+){0,5}?\\s+${TIME}\\s+${STRONG}${NOT_OF}`);
// WHEN: "articles I added this week", "articles did I add this week" — I/we and a verb required
const RE_NOUN_WHEN = new RegExp(`\\b${NOUN}\\s+(?:(?:that|which|did|have|had)\\s+)?(?:i|we)\\s+(?:have\\s+|'ve\\s+|had\\s+)?${VERB}\\s+${WHEN}\\b`);
// DID-I: "what did I add recently?", "what have I written about stoicism recently"
const RE_DID_I = new RegExp(`\\bwhat\\s+(?:did|have|had)\\s+(?:i|we)\\s+${VERB}(?:\\s+(?:about|on)(?:\\s+[\\w'-]+){1,4}?|\\s+(?:to|in|into)\\s+(?:my|our|the)\\s+(?:wiki|brain|second\\s+brain|notes|knowledge\\s+base|domain))?\\s+${WHEN}\\b`);

/** True when the ask (already extractAsk'd and lower-cased, or raw) is about the user's newest sources. */
export function isRecentAsk(ask) {
  const lc = String(ask || '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
  if (!lc) return false;
  return RE_OWN.test(lc) || RE_I_VERB.test(lc) || RE_COUNT.test(lc) || RE_COMMAND.test(lc) || RE_NOUN_WHEN.test(lc) || RE_DID_I.test(lc);
}

// THE TOPIC of a recent ask (2026-12-08, audit N1): the words after "about",
// "on", "regarding", "covering", "concerning" or "related to" — "the latest
// articles about zinc kilns" → "zinc kilns". Null when the ask names none.
// chat.js keeps the topic's pages: the newest N and the openings are taken
// among the articles that match it (when any does).
const TOPIC_RE = /\b(?:about|on|regarding|covering|concerning|related\s+to)\s+(.+)$/;
const TOPIC_DROP = new RegExp(`\\b(?:${TIME}|recently|lately|this|week|month|year|today|yesterday|please|my|our|the|a|an|wiki|brain)\\b`, 'g');
export function recentTopic(ask) {
  const lc = String(ask || '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[?.!]+$/, '');
  const m = lc.match(TOPIC_RE);
  if (!m) return null;
  const t = m[1].replace(TOPIC_DROP, ' ').replace(/\s+/g, ' ').trim();
  return t.length >= 2 ? t : null;
}

const WORD_N = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, few: 3, couple: 2, 'couple of': 2 };
/** N from the ask: the number next to the time word or the noun; default RECENT_DEFAULT_N; 1..RECENT_MAX_N. */
export function recentCount(ask) {
  const lc = String(ask || '').toLowerCase().replace(/\s+/g, ' ');
  const m = lc.match(new RegExp(`\\b${TIME}\\s+(${NUM})\\b`))
    || lc.match(new RegExp(`\\b(${NUM})\\s+(?:${TIME}\\s+)?(?:(?:my|the|our)\\s+)?${NOUN}\\b`));
  if (!m) return RECENT_DEFAULT_N;
  const raw = m[1].replace(/\s+/g, ' ');
  const n = /^\d+$/.test(raw) ? Number(raw) : (WORD_N[raw] || RECENT_DEFAULT_N);
  if (!(n >= 1)) return RECENT_DEFAULT_N;
  return Math.min(n, RECENT_MAX_N);
}

// ── Dates ────────────────────────────────────────────────────────────────
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-(?:0[1-9]|1[0-2])$/;
const ADDED_KINDS = new Set(['ingest', 'compile', 'mcp:compile_to_wiki']);
const PAGE_IN_LOG = /(?:^|[\s(\[])((?:summaries|entities|concepts)\/[^\s)\]|]+?\.md)\b/g;

/**
 * log.md → Map(path → { date, kind }): the FIRST entry of an adding kind
 * (ingest, compile, mcp:compile_to_wiki) whose body names the page. "First"
 * is the earliest date; on one date, the earlier line in the file (appendLog
 * only appends). Other kinds (repair, a Shared Brain pull) never date a page.
 */
export function readLogFirstDates(logContent) {
  const out = new Map();
  if (typeof logContent !== 'string' || !logContent) return out;
  let cur = null;
  for (const line of logContent.split('\n')) {
    const h = line.match(/^## \[(\d{4}-\d{2}-\d{2})\][ \t]*([^|\n]*?)[ \t]*(?:\|.*)?$/);
    if (h) {
      const kind = h[2].trim().toLowerCase();
      cur = ADDED_KINDS.has(kind) ? { date: h[1], kind } : null;
      continue;
    }
    if (!cur || /^#/.test(line)) continue;
    PAGE_IN_LOG.lastIndex = 0;
    let m;
    while ((m = PAGE_IN_LOG.exec(line)) !== null) {
      const p = m[1];
      const had = out.get(p);
      if (!had || cur.date < had.date) out.set(p, cur);
    }
  }
  return out;
}

/**
 * THE ONE DATE RULE. `page` = { path, content }; `ctx.log` = readLogFirstDates'
 * map. Returns { date, kind } or null. A supplement's inherited date is
 * datedSummaries' job (it needs the other pages); this is one page's own date.
 */
export function pageDate(page, ctx = {}) {
  if (!page || typeof page.path !== 'string') return null;
  const { frontmatter } = parseFrontmatter(typeof page.content === 'string' ? page.content : '');
  const pub = typeof frontmatter.published === 'string' ? frontmatter.published.trim() : '';
  if (ISO_DAY.test(pub) || ISO_MONTH.test(pub)) return { date: pub, kind: 'published' };
  const logged = ctx.log instanceof Map ? ctx.log.get(page.path) : null;
  if (logged) return { date: logged.date, kind: 'added' };
  const created = typeof frontmatter.created === 'string' ? frontmatter.created.trim() : '';
  if (ISO_DAY.test(created)) return { date: created, kind: 'added' };
  return null;
}

// "Fact supplement to [[summaries/x]]" / "supplement to [[x]] and [[y]]" — the
// sentence's links are the parents. Only the head of the page is read.
// Widened 2026-12-08: the MCP also wrote "Fact supplement covering four
// articles …: [[summaries/a]], [[summaries/b]]" and "Key facts supplement for
// [[summaries/x]]". "supplement to" stays as it was; the other verbs (covering,
// for, of, on) count only after "fact(s)" / "key facts", so "a dietary
// supplement for [[summaries/trial]]" or "the supplement market" never makes a
// page a supplement (the negative list is in scripts/test-chat-recency.js §3).
// Either way a parent must be a summary that exists.
const SUPPLEMENT_RE = /\b(?:supplement\s+to|(?:key[\s-]+)?facts?\s+supplement\s+(?:covering|for|of|on))\b([^\n]*)/i;
const LINK_RE = /\[\[([^\]|#\n]+?)(?:[|#][^\]]*)?\]\]/g;

/** The summary paths a supplement names as its parents ([] when it is not a supplement). */
export function supplementParents(content, summaryPaths) {
  const { body } = parseFrontmatter(typeof content === 'string' ? content : '');
  const m = SUPPLEMENT_RE.exec(body.slice(0, 1200));
  if (!m) return [];
  const out = [];
  LINK_RE.lastIndex = 0;
  let l;
  while ((l = LINK_RE.exec(m[1])) !== null) {
    const t = l[1].trim();
    const p = t.startsWith('summaries/') ? `${t}.md` : `summaries/${t}.md`;
    if (summaryPaths.has(p) && !out.includes(p)) out.push(p);
  }
  return out;
}

const byDateDesc = (a, b) => {
  if (a.date && b.date && a.date !== b.date) return a.date < b.date ? 1 : -1;
  if (a.date && !b.date) return -1;
  if (!a.date && b.date) return 1;
  return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
};

/**
 * Every summary, dated and placed, newest first:
 *   [{ path, page, date, kind, role: 'article'|'supplement'|'saved-chat', parent }]
 * A supplement sorts directly after its parent (and takes its date); a saved
 * chat answer sorts by its own date. Pages without a date sort last.
 */
export function datedSummaries(pages) {
  const list = Array.isArray(pages) ? pages.filter((p) => p && typeof p.path === 'string' && typeof p.content === 'string') : [];
  const logPage = list.find((p) => p.path === 'log.md');
  const log = readLogFirstDates(logPage ? logPage.content : '');
  const sums = list.filter((p) => p.path.startsWith('summaries/') && p.path.endsWith('.md'));
  const paths = new Set(sums.map((p) => p.path));
  const own = new Map();
  for (const p of sums) own.set(p.path, pageDate(p, { log }));
  const rows = [];
  for (const p of sums) {
    const parents = supplementParents(p.content, paths).filter((x) => x !== p.path);
    const logged = log.get(p.path);
    let role = 'article';
    let parent = null;
    let d = own.get(p.path);
    if (parents.length) {
      role = 'supplement';
      // the newest dated parent, ties by path
      const dated = parents.map((x) => ({ path: x, ...(own.get(x) || {}) })).sort(byDateDesc);
      parent = dated[0].path;
      if (dated[0].date) d = { date: dated[0].date, kind: dated[0].kind };
    } else if (logged && logged.kind === 'compile' && !(d && d.kind === 'published')) {
      role = 'saved-chat';
    }
    rows.push({ path: p.path, page: p, date: d ? d.date : null, kind: d ? d.kind : null, role, parent });
  }
  // Articles and saved chats by date; each supplement right after its parent.
  const heads = rows.filter((r) => r.role !== 'supplement').sort(byDateDesc);
  const kids = new Map();
  const orphans = [];
  for (const r of rows.filter((x) => x.role === 'supplement').sort(byDateDesc)) {
    if (r.parent && paths.has(r.parent)) {
      if (!kids.has(r.parent)) kids.set(r.parent, []);
      kids.get(r.parent).push(r);
    } else orphans.push(r);
  }
  const out = [];
  for (const h of heads) {
    out.push(h);
    for (const k of kids.get(h.path) || []) out.push(k);
  }
  // A supplement whose parent is itself a supplement (never written today) is kept, last.
  for (const r of rows) if (r.role === 'supplement' && !out.includes(r)) orphans.push(r);
  for (const r of [...new Set(orphans)]) if (!out.includes(r)) out.push({ ...r, orphan: true });
  return out;
}

/** The newest N ARTICLES (not supplements, not saved chats), newest first. */
export function newestArticles(rows, n) {
  return rows.filter((r) => r.role === 'article').slice(0, Math.max(0, n));
}

// ── The catalogue ────────────────────────────────────────────────────────
export const RECENT_CATALOGUE_HEADER =
  '[Summaries in this domain, NEWEST FIRST — each line: date and which date it is ("published" = the publication date the page records; ' +
  '"added" = the day it was added to this wiki, NOT a publication date) · title · path. FOR YOUR REFERENCE ONLY: ' +
  'do NOT copy this list into your answer or reproduce bare file paths; cite what you use with [source: path].]';

const MORE_RE_LINE = (n) => `(… ${n} more pages not shown in catalogue …)`;

/**
 * The recent intent's catalogue: one line per summary, newest first —
 *   `2026-12-01 added · Title · summaries/x.md`
 *   `2026-12-04 added · summaries/x-2026-12-04-ab12.md`   (no title but the slug)
 *   `  ↳ supplement to the line above · Title · summaries/x-key-facts.md`
 *   `2026-11-08 added · saved chat · Title · summaries/q.md`
 *   `date not recorded · Title · summaries/y.md`
 * Paths go on the newest lines first and are dropped from the oldest lines
 * when the whole list does not fit `budget`; if it still does not fit, the
 * oldest lines are cut and the usual "(… N more pages …)" line says so.
 */
export function buildRecentCatalogue(rows, budget, titleOf) {
  const lines = rows.map((r) => {
    // `titleOf` returns null for a page whose title would only be its slug made
    // readable: the path says the same, so the line is `date · path` and always
    // carries the path (a citation needs it).
    const t = titleOf(r.page);
    const dated = r.date ? `${r.date} ${r.kind}` : 'date not recorded';
    const head = r.role === 'supplement'
      ? (r.orphan ? `${dated} · supplement` : '  ↳ supplement to the line above')
      : dated + (r.role === 'saved-chat' ? ' · saved chat' : '');
    if (t === null || t === undefined || !String(t).trim()) { const only = `${head} · ${r.path}`; return { bare: only, full: only }; }
    const bare = `${head} · ${String(t).trim().slice(0, 80)}`;
    return { bare, full: `${bare} · ${r.path}` };
  });
  const cost = (s) => s.length + 1;
  const total = (k) => lines.reduce((a, l, i) => a + cost(i < k ? l.full : l.bare), 0);
  // the most lines that can carry a path while every line still fits
  let k = lines.length;
  while (k > 0 && total(k) > budget) k--;
  let out = lines.map((l, i) => (i < k ? l.full : l.bare));
  if (k === 0 && total(0) > budget) {
    // even without paths the list is too long: keep the newest, say how many more
    const kept = [];
    let used = 0;
    for (const s of out) {
      const tail = cost(MORE_RE_LINE(out.length - kept.length));
      if (used + cost(s) + tail > budget) break;
      kept.push(s);
      used += cost(s);
    }
    out = [...kept, MORE_RE_LINE(lines.length - kept.length)];
  }
  return out.join('\n');
}

// ── The skim (2026-12-08) ────────────────────────────────────────────────
// WHY. Most summaries carry only the day they were ADDED, and many old
// articles were added recently (on a real 3,503-page domain the five newest by
// that rule were all added on one day; their own text says "August 2025",
// "October 2026", "current as of July 2026"), while the newest articles by
// their stated dates sat 7th to 11th. The MCP's model gets this right by
// opening many candidates before it ranks; Ask has one call. So the recent
// prompt carries the OPENING of each of the newest SKIM_K articles by the date
// rule — where a summary states its source's date — and the model is told to
// rank by the date each text states, saying which date it used. Nothing here
// reads a date out of the prose: the model reads it.
export const SKIM_K = 24;                   // the newest K articles skimmed
export const SKIM_EXCERPT_CHARS = 1500;     // each opening, after the frontmatter
export const SKIM_SUPPLEMENT_CHARS = 400;   // + the opening of its first supplement
export const SKIM_RESERVE_CHARS = 36000;    // of the 60,000 page budget, kept for openings

export const SKIM_HEADER = (n) =>
  `[Openings of the ${n} newest article${n === 1 ? '' : 's'} by the date in the catalogue that are not loaded in full above — ` +
  'the first part of each page (and of its Key Facts supplement, when it has one). Read them to find the date each text itself states.]';

/** The first `max` characters of a page's body (frontmatter dropped), cut at a line end; `{ text, whole }`. */
export function openingOf(content, max) {
  const { body } = parseFrontmatter(typeof content === 'string' ? content : '');
  const b = body.replace(/^\s+/, '').replace(/\s+$/, '');
  if (b.length <= max) return { text: b, whole: true };
  let cut = b.lastIndexOf('\n', max);
  if (cut < max * 0.6) cut = max;
  return { text: b.slice(0, cut).replace(/\s+$/, '') + '\n…', whole: false };
}

/**
 * The skim block for the recent intent. `rows` = datedSummaries; `exclude` =
 * the paths already loaded in full (or in part) as FILE blocks; `budget` = the
 * characters left for it. Takes the newest `k` ARTICLES in the rows' order,
 * skips the excluded ones, and adds openings until the next would not fit
 * (the oldest are the ones cut). Each entry:
 *   --- OPENING: summaries/x.md · Title · 2026-12-04 added ---
 *   <opening>
 *   (Key Facts supplement summaries/x-key-facts.md:)
 *   <its opening>
 * Returns { text, paths, chars } — text '' when nothing is skimmed.
 */
export function buildSkim(rows, { exclude = new Set(), budget = SKIM_RESERVE_CHARS, k = SKIM_K,
  excerpt = SKIM_EXCERPT_CHARS, supplementExcerpt = SKIM_SUPPLEMENT_CHARS, titleOf = () => null } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const firstSupplement = new Map();
  for (const r of list) if (r.role === 'supplement' && r.parent && !firstSupplement.has(r.parent)) firstSupplement.set(r.parent, r);
  const arts = newestArticles(list, k).filter((r) => !exclude.has(r.path));
  const entries = [];
  for (const r of arts) {
    const t = titleOf(r.page);
    const dated = r.date ? `${r.date} ${r.kind}` : 'date not recorded';
    const op = openingOf(r.page.content, excerpt);
    let e = `--- OPENING: ${r.path}${t ? ' · ' + String(t).trim().slice(0, 80) : ''} · ${dated}${op.whole ? ' · whole page' : ''} ---\n${op.text}`;
    const sup = firstSupplement.get(r.path);
    if (sup && supplementExcerpt > 0) {
      const so = openingOf(sup.page.content, supplementExcerpt);
      if (so.text) e += `\n(Key Facts supplement ${sup.path}:)\n${so.text}`;
    }
    entries.push({ path: r.path, text: e });
  }
  if (!entries.length) return { text: '', paths: [], chars: 0 };
  // Fit: the header names the count, so try the longest prefix that fits.
  for (let n = entries.length; n > 0; n--) {
    const text = SKIM_HEADER(n) + '\n' + entries.slice(0, n).map((x) => x.text).join('\n\n');
    if (text.length <= budget) return { text, paths: entries.slice(0, n).map((x) => x.path), chars: text.length };
  }
  return { text: '', paths: [], chars: 0 };
}
