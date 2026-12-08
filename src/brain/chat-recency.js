/**
 * src/brain/chat-recency.js — the DATES of a domain's summaries (2026-12-07),
 * now card data for Ask's "plan, then read" (chat-cards.js, 2026-12-08).
 * PURE — no file, no network, no model, never writes stdout.
 *
 * RETIRED 2026-12-08 (plan, then read; owner decision D7): the hand-written
 * RECENT intent — isRecentAsk, recentCount, recentTopic, the recent catalogue
 * (buildRecentCatalogue, RECENT_CATALOGUE_HEADER) and the skim (buildSkim,
 * openingOf, SKIM_*). The planner call reads every source's dates on its card
 * and chooses; nothing here decides what a question is about any more.
 *
 *   readLogFirstDates(log)  → Map(path → { date, kind }) — the FIRST ingest or
 *                             compile entry naming each page in log.md.
 *   pageDate(page, ctx)     → { date, kind: 'published' | 'added' } or null —
 *                             THE one date rule (below).
 *   supplementParents(content, summaryPaths) → the summaries a Key Facts
 *                             supplement belongs to.
 *   datedSummaries(pages)   → every summary with its date, its role (article,
 *                             supplement, saved chat), newest first.
 *   newestArticles(rows, n) → the newest N articles (kept for
 *                             scripts/e2e-constellation.mjs, which imports it).
 *
 * ── THE ONE DATE RULE (pageDate) ──────────────────────────────────────────
 *   1. `published: YYYY-MM-DD` (or `YYYY-MM` when the source stated only a
 *      month; F4, published-date.js) in the page's frontmatter → kind
 *      'published'. No other text is read as a publication date here (a card
 *      shows a stated date or a date line beside it: chat-cards.js).
 *   2. else the FIRST `ingest`, `compile` or `mcp:compile_to_wiki` entry in
 *      log.md that names the page → kind 'added' (when it entered this wiki).
 *   3. else `created: YYYY-MM-DD` in the frontmatter → kind 'added'.
 *   4. else null.
 * A SUPPLEMENT ("Fact supplement to [[summaries/x]]", the MCP's Key Facts
 * pages) takes its parent's date (the newest parent when it names several) and
 * is not an article. A summary first written by a `compile` entry is a SAVED
 * CHAT answer, not an article. Deterministic: the same pages give the same
 * dates and the same order (ties by path, code units).
 */
import { parseFrontmatter } from './wiki-read.js';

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
// Widened again (fix round R, 2026-12-08): "Companion to [[summaries/x]]" — a
// second summary of the SAME article (measured: one article on a real domain had two
// cards, one titled, one a 2026-12-04 page that says "Companion to
// [[summaries/…]], which covers the same release set"). Only with the folder
// prefix, so "a companion to [[some-person]]" (an entity) never counts.
const SUPPLEMENT_RE = /\b(?:supplement\s+to|(?:key[\s-]+)?facts?\s+supplement\s+(?:covering|for|of|on)|companion\s+(?:page\s+)?to(?=\s+\[\[summaries\/))\b([^\n]*)/i;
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
