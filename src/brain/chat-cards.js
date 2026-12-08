/**
 * src/brain/chat-cards.js — the CARDS of Ask's "plan, then read" (2026-12-08):
 * one short line per page of a domain, from which the planner call (step 1,
 * chat-plan.js) chooses the pages the answer call (step 2) reads.
 * Never writes stdout (no module of mcp/ imports it; it stays silent anyway).
 *
 * WHY. Retrieval by keyword overlap cannot answer a question about TIME or a
 * question whose words are not the pages' words: on a real 3,503-page domain
 * "my latest five articles" read 1 of the 5 newest. The MCP's model gets it
 * right by reading an index first and opening what it needs. Ask now does the
 * same in two calls: the model reads a card of every page (as many as fit
 * PLAN_CARDS_BUDGET_CHARS), chooses, then reads the chosen pages and answers.
 *
 *   loadCards(domain, { pages? })  → { pages, cards: Map<path, Card>, byId: Map<id, path>, total }
 *       `pages` given (the turn already read them): cards from those, each page's
 *       facts memoised by content. Absent: the domain's three page folders and
 *       log.md are read through a per-domain stat cache (only a changed file is
 *       re-read; a removed file drops out). Never written to disk.
 *   buildCards(pages, { today })   → the same, pure.
 *   cardBlocks(cardsResult, queryContext, { budget, readLastTime, score })
 *       → { stable, dynamic, shownIds: Map<id, path>, shown: { sources, other }, total }
 *   domainNeedsPlanning(domain)    → the Ask button's `planned` (GET /api/domains/stats).
 *
 * Card = { id, path, kind: 'S'|'chat'|'E'|'C', title, stated: { date, how }|null,
 *          own: { date, from, line }|null, dateKind: 'stated'|'text'|'added'|null,
 *          sortKey: string, dateLine: string|null, added: string|null,
 *          series: string|null, authors: string[]|null, supplements: string[],
 *          aliases: string[], linkedFrom: string[], first: string,
 *          sources: number, full: string, short: string }
 * (own, dateKind, sortKey, series, authors, aliases, linkedFrom: fix round R,
 * 2026-12-08 — see "THE CARD'S OWN DATE" in buildCards and
 * docs/dev/decisions-knowledge.md.)
 *
 * THE FIELDS (DESIGN §1.1). Ids are path-order numbers over entities/,
 * concepts/, summaries/ (code units). A SOURCE card (`S`; `chat` for a saved
 * chat answer): title (the page's own `title:`/`# H1`, else the slug without
 * the MCP's `-YYYY-MM-DD-xxxx` suffix), `stated D` — the source's OWN date, by
 * published-date.js's deterministic rules (`published:` → a labelled line in
 * the summary → a labelled line / byline near the top), inherited from its Key
 * Facts supplement as `stated D (key facts)` — else `date line: "…"` (the first
 * line of the head that holds a date, lines about the wiki itself skipped; the
 * MODEL judges it), `added D` (the first ingest/compile log entry, else
 * `created:`; never a publication date), `+N key facts` (supplements are folded
 * into their article: no card of their own), and the first body line. An
 * ENTITY/CONCEPT card is short: kind, title, how many summaries link it.
 */
import { readdir, readFile, stat } from 'fs/promises';
import path from 'path';
import { deriveTitle, parseFrontmatter } from './wiki-read.js';
import { readLogFirstDates, datedSummaries } from './chat-recency.js';
import { statedDateInSummary, statedDateInSource, PUBLISHED_VALUE_RE, readDateAt, validStatedDate } from './published-date.js';
import { localDateStamp } from './local-date.js';
import { wikiPath } from './files.js';

export const PLAN_CARDS_BUDGET_CHARS = 40_000;
/** Of the card budget: source cards in full up to this share (the stable block)… */
export const STABLE_FULL_SHARE = 0.6;
/** …then in short form up to this share. */
export const STABLE_SHORT_SHARE = 0.75;
/** The answer's budgets (chat.js CONTENT_BUDGET_CHARS / MAX_PAGES_LOADED; one copy each, pinned equal by test-chat-cards.js). */
export const SMALL_WIKI_CONTENT_CHARS = 60_000;
export const SMALL_WIKI_MAX_PAGES = 50;

const CARD_PATH_RE = /^(entities|concepts|summaries)\/[^/]+\.md$/;
const TITLE_MAX = 90;
const FIRST_MAX = 140;
const DATE_LINE_MAX = 110;
const DATE_LINE_SCAN = 3000;
const byCodeUnits = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const slash = (p) => String(p).split('\\').join('/');

// ── Text helpers ─────────────────────────────────────────────────────────
function clean(s) {
  return String(s || '')
    .replace(/\[\[([^\]|#\n]+)(?:[|#]([^\]]*))?\]\]/g, (m, a, alias) => (alias && alias.trim() ? alias.trim() : a.split('/').pop().replace(/-/g, ' ')))
    .replace(/\[([^\]\n]+)\]\([^)\n]*\)/g, '$1')
    .replace(/[*_`>]/g, '')
    .replace(/"/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** The first non-heading, non-empty body line, links as their words, markdown stripped. */
export function firstLineOf(body) {
  for (const l of String(body || '').split('\n')) {
    const s = l.trim();
    if (!s || /^#/.test(s) || /^(?:---|\*\*\*|___)\s*$/.test(s) || /^\|?\s*:?-{3,}/.test(s)) continue;
    const t = clean(s.replace(/^(?:[-*+]|\d{1,3}[.)])\s+/, ''));
    if (t) return clip(t, FIRST_MAX);
  }
  return '';
}

// A date expression: ISO day or month, "15 November 2026", "Nov 15, 2026", "November 2026".
const DATEISH_SOURCE = '\\b(?:\\d{4}-\\d{2}(?:-\\d{2})?|(?:\\d{1,2}(?:st|nd|rd|th)?\\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?\\s+(?:\\d{1,2}(?:st|nd|rd|th)?,?\\s+)?\\d{4})\\b';
const DATEISH = new RegExp(DATEISH_SOURCE, 'i');
// Lines about the WIKI itself, never the source's date (measured: without this
// two old articles showed "… before 4 December 2026" and ranked first).
export const WIKI_NOTE_RE = /\b(?:compiled|ingested|added to|saved|created|domain|wiki|no summary)\b/i;

/** The first line in the head (≤ 3,000 chars) that holds a date expression, ≤ 110 chars around it; null when none. */
export function dateLineOf(body) {
  for (const l of String(body || '').slice(0, DATE_LINE_SCAN).split('\n')) {
    if (/^\s*#/.test(l)) continue;
    if (WIKI_NOTE_RE.test(l)) continue;
    if (!DATEISH.test(l)) continue;
    const s = clean(l.replace(/^\s*(?:[-*+]|\d{1,3}[.)])\s+/, ''));
    const i = s.search(DATEISH);
    if (i < 0) continue;
    const a = Math.max(0, i - 50);
    return (a > 0 ? '…' : '') + s.slice(a, a + DATE_LINE_MAX) + (s.length > a + DATE_LINE_MAX ? '…' : '');
  }
  return null;
}

/** The page's OWN stated date: `published:` → a labelled line in the summary → the source rules. */
export function statedOf(frontmatter, body, today) {
  const pub = typeof frontmatter.published === 'string' ? frontmatter.published.trim() : '';
  if (PUBLISHED_VALUE_RE.test(pub)) return { date: pub, how: 'published' };
  const s = statedDateInSummary(body, { today });
  if (s && s.date) return { date: s.date, how: 'label' };
  const t = statedDateInSource(body, { today });
  if (t && t.date) return { date: t.date, how: t.how || 'source' };
  return null;
}

/** The title a card shows: the page's own, else the slug without the MCP's date-hash suffix. */
export function cardTitleOf(pagePath, frontmatter, body) {
  const own = deriveTitle(frontmatter, body, '');
  if (own) return clip(own.replace(/\s+/g, ' '), TITLE_MAX);
  return clip(slugTitleOf(pagePath), TITLE_MAX);
}

/** The MCP's `-YYYY-MM-DD-xxxx` slug suffix (a date and a 4-hex hash). */
export const SLUG_DATE_HASH_RE = /-\d{4}-\d{2}-\d{2}-[0-9a-f]{4}$/;
/**
 * A page with no title of its own, titled from its slug: the MCP's date-hash
 * suffix dropped and each word's first letter upper case, as deriveTitle titles a slug
 * (fix round R: "Knowledge Accumulates State Supersedes Research Paper", never
 * "… 2026 12 04 99e9"). chat.js titles Sources and "Also read" the same way.
 */
export function slugTitleOf(pagePath) {
  const slug = String(pagePath).split('/').pop().replace(/\.md$/, '').replace(SLUG_DATE_HASH_RE, '');
  return slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// ── The page's OWN date from its text (fix round R, 2026-12-08) ──────────
// MEASURED on a real domain: the card showed the first line with ANY date (a
// line of an article's history: "…the format arrived in November 2022."), and
// a planner that cannot judge it took it at face value. A date counts as the
// page's OWN only when the words just before it, in the same sentence, say what
// the text is or when it was written: "Research article, October 2026",
// "article by … (August 2025)", "PDF dated October 2025", "current as of July
// 2026", "written 1 December 2026". A date the text talks about ("arrived in
// November 2022", "started November 2024") has no such word and is not taken.
const OWN_DATE_CUE_RE = /\b(?:article|paper|report|essay|post|piece|newsletter|dissertation|thesis|whitepaper|white\s+paper|book|talk|keynote|lecture|interview|podcast|episode|issue|edition|published|publication|written|posted|dated|as\s+of)\b/i;
const OWN_DATE_WINDOW = 90;
const DATEISH_G = new RegExp(DATEISH_SOURCE, 'gi');

// "the November 2026 article", "an August 2025 paper": the kind of text right AFTER the date.
const OWN_DATE_AFTER_RE = /^\s*(?:article|paper|essay|piece|post|report|issue|edition|newsletter)\b/i;
/** How many of a page's first body lines may state its own date (its "top lines"). */
export const OWN_DATE_TOP_LINES = 6;
// The one line of a Key Facts supplement that speaks about its article ("Fact supplement to [[…]]: … stated in the November 2026 article").
const SUPPLEMENT_LINE_RE = /\b(?:supplement\s+(?:to|covering|for|of|on)|companion\s+(?:page\s+)?to)\b/i;

/**
 * The date the text gives as its OWN → { date, line } | null (see above). Only
 * the TOP lines are read (the first OWN_DATE_TOP_LINES non-empty body lines,
 * headings and lines about the wiki itself skipped) — measured: a Key Facts
 * list deeper down says "a national strategy was published in July 2025", a date
 * of something else. `supplement: true` reads only the supplement's own line
 * about its article.
 */
export function ownDateOf(body, today, { supplement = false } = {}) {
  const text = String(body || '');
  const lines = [];
  let seen = 0;
  for (const l of text.slice(0, DATE_LINE_SCAN).split('\n')) {
    if (!l.trim() || /^\s*#/.test(l) || /^\s*(?:---|\*\*\*|___)\s*$/.test(l)) continue;
    if (supplement) { if (SUPPLEMENT_LINE_RE.test(l)) lines.push(l); continue; }
    if (++seen > OWN_DATE_TOP_LINES) break;
    lines.push(l);
  }
  // …and the first line of `## Key Facts`: where a page states what it is
  // ("Research article, October 2026; Glass Notes Series, …").
  const kf = /^##[ \t]+Key Facts[ \t]*$/m.exec(text);
  if (kf) {
    const first = text.slice(kf.index + kf[0].length).split('\n').find((l) => l.trim());
    if (first && !/^\s*#/.test(first)) lines.push(first);
  }
  for (const l of lines) {
    if (WIKI_NOTE_RE.test(l)) continue;
    const s = clean(l.replace(/^\s*(?:[-*+]|\d{1,3}[.)])\s+/, ''));
    DATEISH_G.lastIndex = 0;
    let m;
    while ((m = DATEISH_G.exec(s)) !== null) {
      // the words before the date, back to the start of its sentence
      let before = s.slice(Math.max(0, m.index - OWN_DATE_WINDOW), m.index);
      const cut = Math.max(before.lastIndexOf('. '), before.lastIndexOf('; '), before.lastIndexOf('! '), before.lastIndexOf('? '));
      if (cut >= 0) before = before.slice(cut + 2);
      if (!OWN_DATE_CUE_RE.test(before) && !OWN_DATE_AFTER_RE.test(s.slice(m.index + m[0].length))) continue;
      // the matched words alone ("14 and 15 November 2026" → "15 November 2026")
      const r = readDateAt(m[0]);
      if (!r || r.ambiguous || !validStatedDate(r.date, today)) continue;
      const a = Math.max(0, m.index - 50);
      const line = (a > 0 ? '…' : '') + s.slice(a, a + DATE_LINE_MAX) + (s.length > a + DATE_LINE_MAX ? '…' : '');
      return { date: r.date, line };
    }
  }
  return null;
}

/**
 * Where a card sorts, newest first: its own date (stated, else from its text),
 * else the day it was added; '' (last) when neither. A MONTH-only own date sorts
 * inside its month: on the added day when the page was added that same month
 * (a page is added on or after it is written), else before every day of it.
 */
export function cardSortKey(own, added) {
  if (typeof own === 'string' && own) {
    if (own.length === 10) return own;
    if (typeof added === 'string' && added.slice(0, 7) === own) return added;
    return `${own}-00`;
  }
  return typeof added === 'string' ? added : '';
}

// ── Series, co-authors (fix round R) ─────────────────────────────────────
// "Article 13 of the Kiln Diaries series", "Glass Notes Series, Kiln Diaries:
// Article 12", "Glass Research Series, Article 1" — the word "series" is always
// part of the match, so "Article 5 of the GDPR" never counts.
const NAME = "([A-ZÀ-ÖØ-Þ][^,.;:()\\[\\]\\n]{1,40}?)";
const SERIES_RES = [
  [new RegExp(`\\bArticle\\s+(\\d{1,3})\\s+of\\s+${NAME}\\s+series\\b`, 'i'), (m) => ({ n: m[1], name: m[2] })],
  [new RegExp(`\\b[Ss]eries,\\s+${NAME}\\s*:\\s*Article\\s+(\\d{1,3})\\b`), (m) => ({ n: m[2], name: m[1] })],
  [new RegExp(`${NAME}\\s+Series,\\s*Article\\s+(\\d{1,3})\\b`), (m) => ({ n: m[2], name: m[1] })],
];
/** "Kiln Diaries, Article 13" from a page's text, or null. */
export function seriesOf(text) {
  const t = String(text || '').slice(0, 6000);
  for (const [re, pick] of SERIES_RES) {
    const m = re.exec(t);
    if (!m) continue;
    const v = pick(m);
    const name = v.name.replace(/^the\s+(?=\S)/, '').replace(/\s+research$/i, '').trim();
    if (!name || /^the$/i.test(name)) continue;
    return `${name}, Article ${Number(v.n)}`;
  }
  return null;
}
const AUTHORS_RE = /\bby\s+\[\[([^\]|#\n]+?)(?:\|[^\]]*)?\]\]\s+and\s+\[\[([^\]|#\n]+?)(?:\|[^\]]*)?\]\]/i;
/** The two linked authors of "by [[a]] and [[b]]", or null. */
function authorsOf(text) {
  const m = AUTHORS_RE.exec(String(text || '').slice(0, 6000));
  return m ? [m[1].trim(), m[2].trim()] : null;
}

// Per-page facts, memoised by content (and the day: "after today" refusals move).
const FACTS = new Map();   // path → { content, today, facts }
const FACTS_MAX = 50_000;
function factsOf(p, today) {
  const hit = FACTS.get(p.path);
  if (hit && hit.content === p.content && hit.today === today) return hit.facts;
  const { frontmatter, body } = parseFrontmatter(p.content);
  const isSummary = p.path.startsWith('summaries/');
  const facts = {
    title: cardTitleOf(p.path, frontmatter, body),
    created: typeof frontmatter.created === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(frontmatter.created.trim()) ? frontmatter.created.trim() : null,
    stated: isSummary ? statedOf(frontmatter, body, today) : null,
    dateLine: isSummary ? dateLineOf(body) : null,
    own: isSummary ? ownDateOf(body, today) : null,
    ownAsSupplement: isSummary ? ownDateOf(body, today, { supplement: true }) : null,
    series: isSummary ? seriesOf(body) : null,
    authors: isSummary ? authorsOf(body) : null,
    first: isSummary ? firstLineOf(body) : '',
    links: linksOf(p.content),
  };
  if (FACTS.size >= FACTS_MAX) FACTS.clear();
  FACTS.set(p.path, { content: p.content, today, facts });
  return facts;
}

const LINK_RE = /\[\[([^\]|#\n]+?)(?:[|#][^\]]*)?\]\]/g;
/** The page paths a page links (the reader's rule: bare → entity or concept, folder/slug → that folder). */
function linksOf(content) {
  const out = new Set();
  LINK_RE.lastIndex = 0;
  let m;
  while ((m = LINK_RE.exec(content)) !== null) {
    const raw = m[1].trim();
    if (!raw) continue;
    if (raw.includes('/')) out.add(raw.split('/').slice(0, 2).join('/') + '.md');
    else { out.add(`entities/${raw}.md`); out.add(`concepts/${raw}.md`); }
  }
  return out;
}

// ── Cards ────────────────────────────────────────────────────────────────
/**
 * Every card of a domain, from its pages (`{ path, content }`, `log.md`
 * included when present). Pure over its inputs; deterministic.
 */
export function buildCards(pages, { today = localDateStamp() } = {}) {
  const norm = [];
  for (const p of Array.isArray(pages) ? pages : []) {
    if (!p || typeof p.path !== 'string' || typeof p.content !== 'string') continue;
    norm.push({ path: slash(p.path), content: p.content });
  }
  const logPage = norm.find((p) => p.path === 'log.md');
  const log = readLogFirstDates(logPage ? logPage.content : '');
  const scope = norm.filter((p) => CARD_PATH_RE.test(p.path)).sort((a, b) => byCodeUnits(a.path, b.path));
  const byPath = new Map(scope.map((p) => [p.path, p]));

  // Roles (article / supplement / saved chat) and the supplement fold: chat-recency.js's rule.
  const rows = datedSummaries([...(logPage ? [logPage] : []), ...scope.filter((p) => p.path.startsWith('summaries/'))]);
  const roleOf = new Map(rows.map((r) => [r.path, r]));
  const supsOf = new Map();
  const folded = new Set();
  // A supplement of a supplement ("Second fact supplement to [[…-key-facts]]")
  // folds into the ARTICLE at the root of the chain; a chain that never reaches
  // an article (or loops) leaves the supplement its own card.
  const parentOf = new Map(rows.filter((r) => r.role === 'supplement' && r.parent && byPath.has(r.parent)).map((r) => [r.path, r.parent]));
  const rootOf = (p) => {
    let cur = parentOf.get(p);
    for (let hops = 0; cur && hops < 8; hops++) {
      if (!parentOf.has(cur)) return roleOf.get(cur) && roleOf.get(cur).role !== 'supplement' ? cur : null;
      cur = parentOf.get(cur);
    }
    return null;
  };
  for (const r of rows) {
    if (r.role !== 'supplement') continue;
    const root = rootOf(r.path);
    if (!root) continue;
    if (!supsOf.has(root)) supsOf.set(root, []);
    supsOf.get(root).push(r.path);
    folded.add(r.path);
  }
  for (const list of supsOf.values()) list.sort(byCodeUnits);

  // Which summaries link each entity / concept page (a folded supplement's link counts for its article).
  const rootOfPath = new Map();
  for (const [root, list] of supsOf) for (const sp of list) rootOfPath.set(sp, root);
  const linkedFrom = new Map();
  for (const p of scope) {
    if (!p.path.startsWith('summaries/')) continue;
    for (const t of factsOf(p, today).links) {
      if (t === p.path || !byPath.has(t) || t.startsWith('summaries/')) continue;
      if (!linkedFrom.has(t)) linkedFrom.set(t, new Set());
      linkedFrom.get(t).add(rootOfPath.get(p.path) || p.path);
    }
  }

  // DUPLICATE ENTITIES AND CONCEPTS (fix round R): pages whose titles are the
  // same name once case, accents, spaces and punctuation are set aside
  // (one person's name on three pages, measured on a real domain) show ONE card — the page most
  // sources link, ties by path — and the others follow it when it is opened
  // (`aliases`, like a source's key facts). Measured: three such pages took
  // three of a planner's three picks.
  const nameKey = (t) => String(t).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const groups = new Map();
  for (const p of scope) {
    if (p.path.startsWith('summaries/')) continue;
    const k = nameKey(factsOf(p, today).title);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p.path);
  }
  const aliasesOf = new Map();
  const aliased = new Set();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const ranked = list.slice().sort((a, b) => ((linkedFrom.get(b) || new Set()).size - (linkedFrom.get(a) || new Set()).size) || byCodeUnits(a, b));
    aliasesOf.set(ranked[0], ranked.slice(1).sort(byCodeUnits));
    for (const x of ranked.slice(1)) aliased.add(x);
  }

  const cards = new Map();
  const byId = new Map();
  let id = 0;
  const entityTitle = (slug) => {
    for (const f of ['entities', 'concepts']) { const q = `${f}/${slug}.md`; if (byPath.has(q)) return factsOf(byPath.get(q), today).title; }
    return slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };
  for (const p of scope) {
    id++;
    byId.set(id, p.path);
    if (folded.has(p.path) || aliased.has(p.path)) continue;   // read with its article / its namesake; no card of its own
    const f = factsOf(p, today);
    const folder = p.path.split('/')[0];
    const added = (log.get(p.path) && log.get(p.path).date) || f.created || null;
    // A day a source was INGESTED is near the day it was written (a person adds
    // what they just wrote or read); a page an agent or a saved chat wrote
    // (`compile`, `mcp:compile_to_wiki`, or only `created:`) says nothing about
    // when its source was written — measured: five old papers the MCP wrote on
    // 2026-12-04 sat above the true newest articles. So only an ingest day
    // orders a card that has no date of its own; every other such card sorts last.
    const ingested = !!(log.get(p.path) && log.get(p.path).kind === 'ingest');
    if (folder === 'summaries') {
      const r = roleOf.get(p.path);
      const kind = r && r.role === 'saved-chat' ? 'chat' : 'S';
      const supplements = supsOf.get(p.path) || [];
      const supFacts = supplements.map((x) => factsOf(byPath.get(x), today));
      // THE CARD'S OWN DATE (fix round R): stated (the page, else its key
      // facts) → a date its text gives as its own (the page, else its key
      // facts) → none. `added` is shown beside it and orders a card that has
      // no date of its own; it is never called the source's date.
      let stated = f.stated;
      for (const sf of supFacts) { if (stated) break; if (sf.stated) stated = { date: sf.stated.date, how: `${sf.stated.how} (key facts)` }; }
      let own = null;
      if (!stated) {
        if (f.own) own = { date: f.own.date, line: f.own.line, from: 'text' };
        for (const sf of supFacts) { if (own) break; if (sf.ownAsSupplement) own = { date: sf.ownAsSupplement.date, line: sf.ownAsSupplement.line, from: 'key facts' }; }
      }
      const dateLine = stated || own ? null : f.dateLine;
      const ownDate = stated ? stated.date : own ? own.date : null;
      // A page added with its companions takes the EARLIEST day any of them entered the wiki.
      let addedAll = added;
      for (const x of supplements) {
        const ax = (log.get(x) && log.get(x).date) || factsOf(byPath.get(x), today).created || null;
        if (ax && (!addedAll || ax < addedAll)) addedAll = ax;
      }
      const series = f.series || supFacts.map((sf) => sf.series).find(Boolean) || null;
      const authorSlugs = f.authors || supFacts.map((sf) => sf.authors).find(Boolean) || null;
      const authors = authorSlugs ? authorSlugs.map(entityTitle) : null;
      const head = `[${id}] ${kind} · ${f.title}`;
      const statedText = stated ? `stated ${stated.date}${/\(key facts\)$/.test(stated.how) ? ' (key facts)' : ''}` : null;
      const ownText = own ? `dated ${own.date} (${own.from === 'text' ? 'its text' : 'its key facts'}: "${own.line}")` : null;
      const parts = [head];
      if (statedText) parts.push(statedText);
      else if (ownText) parts.push(ownText);
      else parts.push('no date of its own');
      parts.push(`added ${addedAll || '?'}`);
      if (series) parts.push(`series: ${series}`);
      if (authors) parts.push(`by ${authors.join(' and ')}`);
      if (supplements.length) parts.push(`+${supplements.length} key facts`);
      if (f.first) parts.push(f.first);
      const full = parts.join(' · ');
      const dateShort = statedText || (own ? `dated ${own.date}` : 'no date of its own');
      const short = `${head} · ${dateShort} · added ${addedAll || '?'}${series ? ` · series: ${series}` : ''}`;
      cards.set(p.path, { id, path: p.path, kind, title: f.title, stated: stated || null, own: own ? { date: own.date, from: own.from, line: own.line } : null,
        dateLine: dateLine || null, dateKind: stated ? 'stated' : own ? 'text' : addedAll ? 'added' : null,
        sortKey: cardSortKey(ownDate, ownDate || ingested ? addedAll : null), added: addedAll, series, authors,
        supplements: supplements.slice(), aliases: [], first: f.first, sources: 0, linkedFrom: [], full, short });
    } else {
      const kind = folder === 'entities' ? 'E' : 'C';
      const aliases = aliasesOf.get(p.path) || [];
      const from = new Set(linkedFrom.get(p.path) || []);
      for (const a of aliases) for (const x of linkedFrom.get(a) || []) from.add(x);
      const n = from.size;
      // …and the sources the page itself names ("## Sources: [[summaries/x]]"), for the plan's expansion.
      for (const q of [p.path, ...aliases]) {
        for (const t of factsOf(byPath.get(q), today).links) {
          if (t.startsWith('summaries/') && byPath.has(t)) from.add(rootOfPath.get(t) || t);
        }
      }
      const short = `[${id}] ${kind} · ${f.title}${n ? ` · ${n}` : ''}`;
      cards.set(p.path, { id, path: p.path, kind, title: f.title, stated: null, own: null, dateLine: null, dateKind: null, sortKey: '',
        added, series: null, authors: null, supplements: [], aliases: aliases.slice(), first: '', sources: n,
        linkedFrom: [...from].sort(byCodeUnits), full: short, short });
    }
  }
  const foldedInto = new Map();
  for (const [sp, root] of rootOfPath) foldedInto.set(sp, root);
  for (const [rep, list] of aliasesOf) for (const a of list) foldedInto.set(a, rep);
  // foldedInto: a folded supplement → its article, a namesake → its card's page.
  return { pages: norm, cards, byId, total: cards.size, foldedInto };
}

// ── The per-domain stat cache (loadCards without pages) ──────────────────
const DOMAIN_FILES = new Map();   // domain → Map(relPath → { mtimeMs, size, content })
let fileReads = 0;
/** Test seam: how many page files loadCards has read from disk. */
export function __cardFileReads() { return fileReads; }
export function __clearCardCache() { DOMAIN_FILES.clear(); FACTS.clear(); fileReads = 0; }

async function statFolder(base, rel) {
  let entries = [];
  try { entries = await readdir(path.join(base, rel), { withFileTypes: true }); } catch { return []; }
  return entries.filter((e) => !e.isDirectory() && e.name.endsWith('.md')).map((e) => `${rel}/${e.name}`);
}

/** The domain's card-scope pages + log.md, re-reading only what changed since the last call. */
async function readCardPages(domain) {
  const base = wikiPath(domain);
  const rels = ['log.md'];
  for (const f of ['entities', 'concepts', 'summaries']) rels.push(...await statFolder(base, f));
  const prev = DOMAIN_FILES.get(domain) || new Map();
  const next = new Map();
  await Promise.all(rels.map(async (rel) => {
    let st;
    try { st = await stat(path.join(base, rel)); } catch { return; }
    if (!st.isFile()) return;
    const had = prev.get(rel);
    if (had && had.mtimeMs === st.mtimeMs && had.size === st.size) { next.set(rel, had); return; }
    let content;
    try { content = await readFile(path.join(base, rel), 'utf8'); } catch { return; }
    fileReads++;
    next.set(rel, { mtimeMs: st.mtimeMs, size: st.size, content });
  }));
  DOMAIN_FILES.set(domain, next);
  return [...next].map(([p, v]) => ({ path: p, content: v.content })).sort((a, b) => byCodeUnits(a.path, b.path));
}

/** The cards of `domain` (see the header). Never throws for an unreadable wiki: no cards. */
export async function loadCards(domain, opts = {}) {
  const today = typeof opts.today === 'string' ? opts.today : localDateStamp();
  const pages = Array.isArray(opts.pages) ? opts.pages : await readCardPages(domain);
  return buildCards(pages, { today });
}

// ── Does this domain plan? ───────────────────────────────────────────────
/**
 * Does an unpinned ask on `domain` plan first (two priced calls)? The answer
 * the browser's Ask button prices by — `planned` on GET /api/domains/stats.
 * The same rule as chat-plan.js needsPlanning over the pages a send reads
 * (every `.md` under wiki/ but index.md and log.md): more than 50 pages, or
 * more than 60,000 characters with 30 per page and its path. A byte is never
 * fewer than a character, so sizes decide without a read when they fit; only
 * a wiki of ≤ 50 pages over 60,000 bytes is read to count characters. Never
 * throws (an unreadable wiki answers true: the costlier price is shown).
 */
export async function domainNeedsPlanning(domain) {
  try {
    const base = wikiPath(domain);
    const files = [];
    const walk = async (dir) => {
      const entries = await readdir(dir, { withFileTypes: true });
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) await walk(full);
        else if (e.name.endsWith('.md')) {
          const rel = path.relative(base, full);
          if (rel === 'index.md' || rel === 'log.md') continue;
          files.push({ full, rel });
          if (files.length > SMALL_WIKI_MAX_PAGES) return;
        }
      }
    };
    await walk(base);
    if (files.length > SMALL_WIKI_MAX_PAGES) return true;
    let bytes = 0;
    for (const f of files) bytes += (await stat(f.full)).size + f.rel.length + 30;
    if (bytes <= SMALL_WIKI_CONTENT_CHARS) return false;
    let chars = 0;
    for (const f of files) chars += (await readFile(f.full, 'utf8')).length + f.rel.length + 30;
    return chars > SMALL_WIKI_CONTENT_CHARS;
  } catch {
    return true;
  }
}

// ── What the planner is shown ────────────────────────────────────────────
/**
 * Newest first by each card's OWN date (cardSortKey: stated, else a date its
 * text gives as its own, else the day it was added; none last), ties by path.
 * Fix round R: this was the stated date else `added`, so five old research
 * pages added on 2026-12-04 sat above the true newest articles and the planner
 * took them as "the latest five" on 3 of 3 runs.
 */
export const newestFirst = (a, b) => {
  const da = typeof a.sortKey === 'string' ? a.sortKey : '', db = typeof b.sortKey === 'string' ? b.sortKey : '';
  if (da !== db) { if (!da) return 1; if (!db) return -1; return da < db ? 1 : -1; }
  return byCodeUnits(a.path, b.path);
};
export const MORE_SOURCES_LINE = (n) => `(… ${n} more source${n === 1 ? '' : 's'} not shown)`;
export const MORE_OTHERS_LINE = (n) => `(… ${n} more entity and concept page${n === 1 ? '' : 's'} not shown; the source pages link them)`;
export const READ_LAST_TIME_LINE = (ids) => `Read last time (the pages the previous answer read): ${ids.map((i) => `[${i}]`).join(' ')}`;

/**
 * The two blocks of the planner prompt (DESIGN §1.3), within `budget` chars:
 *   STABLE — question-independent, the prompt-cache prefix: every source card
 *     in full, newest first (stated, else added; ties by path), while they fit
 *     STABLE_FULL_SHARE of the budget; past that, short form until
 *     STABLE_SHORT_SHARE; then "(… N more sources not shown)".
 *   DYNAMIC — after the cache boundary: "Read last time" (the previous answer's
 *     pages, their short cards when not shown above); source cards not in the
 *     stable block that the question's words match; entity/concept cards by
 *     the question's words (score desc, then linked-by desc, then path); then
 *     the most-linked to fill; then "(… N more … not shown …)".
 * `score(page)` is chat.js's keyword scorer over the query context (0 when absent).
 * Every id in either block is in `shownIds`; no other id is valid in a reply.
 */
export function cardBlocks(cardsResult, queryContext, { budget = PLAN_CARDS_BUDGET_CHARS, readLastTime = new Set(), score = null } = {}) {
  const cards = cardsResult && cardsResult.cards instanceof Map ? cardsResult.cards : new Map();
  const pageOf = new Map((cardsResult && Array.isArray(cardsResult.pages) ? cardsResult.pages : []).map((p) => [p.path, p]));
  const scoreOf = typeof score === 'function' ? (c) => { const p = pageOf.get(c.path); return p ? (score(p) || 0) : 0; } : () => 0;
  const shownIds = new Map();
  const shown = { sources: 0, other: 0 };
  const cost = (s) => s.length + 1;
  const isSource = (c) => c.kind === 'S' || c.kind === 'chat';

  // STABLE
  // Saved chat answers come AFTER every source (fix round R): they are earlier
  // answers, not sources, and as the best keyword match for "across my
  // articles" they were the whole plan of two measured questions. They stay
  // on the cards (a question about a past chat, or one whose reference is a
  // saved analysis, can still open them).
  const sources = [...[...cards.values()].filter((c) => c.kind === 'S').sort(newestFirst),
    ...[...cards.values()].filter((c) => c.kind === 'chat').sort(newestFirst)];
  const fullTotal = sources.reduce((a, c) => a + cost(c.full), 0);
  const stableLines = [];
  let used = 0;
  const inStable = new Set();
  if (fullTotal <= budget * STABLE_FULL_SHARE) {
    for (const c of sources) { stableLines.push(c.full); inStable.add(c.path); }
    used = fullTotal;
  } else {
    let i = 0;
    for (; i < sources.length; i++) {
      const c = sources[i];
      if (used + cost(c.full) > budget * STABLE_FULL_SHARE) break;
      stableLines.push(c.full); inStable.add(c.path); used += cost(c.full);
    }
    for (; i < sources.length; i++) {
      const c = sources[i];
      const tail = cost(MORE_SOURCES_LINE(sources.length - i - 1));
      if (used + cost(c.short) + tail > budget * STABLE_SHORT_SHARE) break;
      stableLines.push(c.short); inStable.add(c.path); used += cost(c.short);
    }
    if (inStable.size < sources.length) { const l = MORE_SOURCES_LINE(sources.length - inStable.size); stableLines.push(l); used += cost(l); }
  }
  for (const c of sources) if (inStable.has(c.path)) { shownIds.set(c.id, c.path); shown.sources++; }
  const stable = stableLines.join('\n');

  // DYNAMIC
  let room = budget - cost(stable);
  const dyn = [];
  const take = (c) => {
    if (shownIds.has(c.id)) return true;
    if (cost(c.short) > room) return false;
    dyn.push(c.short); room -= cost(c.short); shownIds.set(c.id, c.path);
    if (isSource(c)) shown.sources++; else shown.other++;
    return true;
  };
  const last = [...(readLastTime instanceof Set ? readLastTime : new Set(readLastTime || []))]
    .map((p) => cards.get(slash(p))).filter(Boolean).sort((a, b) => a.id - b.id);
  if (last.length) {
    const l = READ_LAST_TIME_LINE(last.map((c) => c.id));
    if (cost(l) <= room) {
      dyn.push(l); room -= cost(l);
      for (const c of last) take(c);
    }
  }
  const others = [...cards.values()].filter((c) => !isSource(c));
  const tailRoom = cost(MORE_OTHERS_LINE(others.length));
  room -= tailRoom;   // the closing line always fits
  for (const c of sources.filter((x) => !inStable.has(x.path)).map((c) => ({ c, s: scoreOf(c) })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || byCodeUnits(a.c.path, b.c.path))) take(c.c);
  const scored = others.map((c) => ({ c, s: scoreOf(c) })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.c.sources - a.c.sources || byCodeUnits(a.c.path, b.c.path));
  for (const x of scored) if (!take(x.c)) break;
  const hubs = others.filter((c) => !shownIds.has(c.id)).sort((a, b) => b.sources - a.sources || byCodeUnits(a.path, b.path));
  for (const c of hubs) if (!take(c)) break;
  room += tailRoom;
  const notShown = others.filter((c) => !shownIds.has(c.id)).length;
  if (notShown > 0) dyn.push(MORE_OTHERS_LINE(notShown));
  return { stable, dynamic: dyn.join('\n'), shownIds, shown, total: cards.size };
}
