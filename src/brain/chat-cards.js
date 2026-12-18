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
 *   textMatches(cardsResult, question) / gapLines(cardsResult) — fix round R2: the pages whose
 *       TEXT names the question's rare words, and each source's forward-looking line; shown by
 *       cardBlocks (with `question`) after the cache boundary.
 *
 * Card = { id, path, kind: 'S'|'chat'|'E'|'C', title, stated: { date, how }|null,
 *          own: { date, from, line }|null, dateKind: 'stated'|'text'|'added'|null,
 *          addedHow: 'ingest'|'created'|'other'|null,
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
 * `created:`, else `date:`; never a publication date), `+N key facts` (supplements are folded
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
import { relPathOf } from './page-path.js';
import { registerIdleCache } from './idle-caches.js';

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
// FINAL AUDIT A1 (2026-12-08): a cue word ANYWHERE before the date dated a page
// from a sentence about something else — "The original paper (June 2017)
// introduced attention", "The EU AI Act was published in July 2024", "As of
// January 2023 the tool had…", "A second edition dated 1 March 1999 exists"
// each became the page's own date, and the code then selected, ordered and
// labelled by it. A page's body line now gives its OWN date only when the
// sentence is about THIS text (aboutThisText); when unsure, none — the card
// falls back to the added day, said as such. A Key Facts supplement's one line
// about its article (supplement mode) keeps the cue rule: that line is always about the page.
// FIX R6 (R1, rebuilt structurally after AUDIT5): a date is the page's OWN only
// when (1) it is on the page's OPENING (the first two body lines, the first Key
// Facts line) or on a LABELLED line ("Date: …", "**Published:** …"); (2) the
// sentence's SUBJECT is this text: the sentence opens with the kind word
// ("Research article, October 2026", "Memo: …") with at most ONE title-case
// modifier, or with "This|Our|My ‹kind›", or with a dating verb ("Written 4 May
// 2026"); no determiner, possessive or lower-case word before the kind;
// (3) the date sits directly after it (only punctuation, "by ‹Name›", "was",
// a dating verb and "in/on" after that verb in between); (4) the sentence ENDS
// after the date, or continues only with "by …" / "for …" to its end — never a
// comma and a new clause. A missed own date falls back to the day the page was
// added, which is said as such: when unsure, none.
const ciWord = (w) => w.replace(/[a-z]/gi, (c) => `[${c.toLowerCase()}${c.toUpperCase()}]`).replace(/ /g, '\\s+');
const ciAlt = (list) => list.map(ciWord).join('|');
const OWN_STRONG = ciAlt(['article', 'essay', 'newsletter', 'dissertation', 'thesis', 'whitepaper', 'white paper', 'keynote', 'lecture', 'pdf', 'column', 'blog post']);
const OWN_WEAK = ciAlt(['paper', 'report', 'post', 'piece', 'talk', 'study', 'document', 'memo', 'note', 'notes']);
const OWN_KIND = `(?:${OWN_STRONG}|${OWN_WEAK})`;
const OWN_VERBS = `(?:${ciAlt(['dated', 'written', 'published', 'posted', 'released', 'updated', 'current as of', 'accurate as of', 'up to date as of', 'correct as of'])})`;
const OWN_DATING = `(?:${ciAlt(['dated', 'written', 'published', 'posted', 'released'])})`;
const IN_ON = `(?:\\s+(?:${ciAlt(['in', 'on'])}))?`;
// the author slot after "by": title-case name words (≤ 4), "the|a|an ‹one or two words›", or up to three lower-case words —
// never a stop word, a dating verb or a participle in -ing ("Article by Jane Doe arguing March 2020", "by Jane Doe revisiting 9 November 1989")
const OWN_LOW = `(?!(?:${ciAlt(['on', 'in', 'about', 'how', 'that', 'of', 'after', 'before', 'when', 'who', 'which', 'for', 'at', 'from', 'with', 'and', 'was', 'is', 'dated', 'written', 'published', 'posted', 'released', 'updated', 'current', 'as'])})\\b)(?![a-z]*[iI][nN][gG]\\b)[a-z][\\w'’-]*`;
const OWN_BY = `(?:\\s+${ciWord('by')}\\s+(?:(?:[A-Z][^\\s,;:.!?()]*\\s*){1,4}|(?:${ciAlt(['the', 'a', 'an'])})\\s+${OWN_LOW}(?:\\s+${OWN_LOW})?|${OWN_LOW}(?:\\s+${OWN_LOW}){0,2}))?`;
const OWN_TAIL = `[\\s,:(–—-]*(?:(?:${ciAlt(['was', 'is'])})\\s+)?(?:${OWN_VERBS}${IN_ON}\\s*)?$`;
const CAPW = `(?!(?:${ciAlt(['the', 'a', 'an', 'this', 'that', 'these', 'those', 'its', 'our', 'my', 'in', 'on', 'of', 'from', 'about', 'after', 'before', 'since', 'with', 'and'])})\\b)[A-Z][\\w-]*`;
// one title-case modifier ("Research article", "Substack article"), or a title-like series phrase ("From Glass to Light article")
const OWN_MOD = `(?:(?:${ciWord('from')}\\s+)?${CAPW}(?:\\s+${CAPW})?\\s+(?:${ciAlt(['to', 'of', 'and', '&'])})\\s+${CAPW}(?:\\s+${CAPW})?\\s+|${CAPW}\\s+){0,1}`;
// "Research article, …", "Substack article by Jane Doe (…", "Memo: …"
const OWN_LEAD_RE = new RegExp(`^\\s*${OWN_MOD}(?:(?:${OWN_STRONG})(?![\\w-])|(?:${OWN_WEAK})(?=\\s*[,:(]|\\s+${ciWord('by')}\\s))${OWN_BY}${OWN_TAIL}`);
// "An article by the studio, December 2026"
const OWN_LEAD_BY_RE = new RegExp(`^\\s*${ciWord('an?')}\\s+${OWN_MOD}${OWN_KIND}(?=\\s+${ciWord('by')}\\s)${OWN_BY}${OWN_TAIL}`);
// "This essay was published in …", "Our report, …"
const OWN_THIS_RE = new RegExp(`^\\s*(?:${ciAlt(['this', 'our', 'my'])})\\s+(?:[A-Za-z-]+\\s+)?${OWN_KIND}(?![\\w-])${OWN_TAIL}`);
// "(PDF dated October 2025)", "Report dated …" at the sentence start
const OWN_KIND_DATED_RE = new RegExp(`(?:^\\s*${OWN_MOD}|\\(\\s*)${OWN_KIND}\\s+(?:(?:${ciAlt(['was', 'is'])})\\s+)?${OWN_DATING}\\s*(?:${ciAlt(['in', 'on'])})?\\s*$`);
// a sentence that opens with the writing itself: "Written 1 December 2026", "Draft v1 written …", "Published October 2026"
const OWN_VERB_LEAD_RE = new RegExp(`^\\s*(?:(?:${ciWord('first')}\\s+)?${ciWord('draft')}(?:\\s+v\\d+(?:\\.\\d+)*)?\\s+)?(?:${OWN_DATING}|(?:${ciAlt(['current', 'accurate', 'up to date', 'correct'])})\\s+${ciWord('as of')})${IN_ON}${OWN_BY}${IN_ON}[\\s,:(–—-]*$`);
// a labelled line: "Date: 2024-03-12", "**Published:** …"
const OWN_LABEL_RE = new RegExp(`^\\s*[*_]{0,2}(?:${ciAlt(['date', 'published', 'written', 'posted'])})[*_]{0,2}\\s*:\\s*[*_]{0,2}\\s*$`);
// after the date: the sentence ends, or "by …" / "for …" to its end — never a comma and a new clause
const OWN_AFTER_OK_RE = new RegExp(`^\\s*[)\\]]?\\s*(?:$|[.;!?…:]|,?\\s*(?:${ciAlt(['by', 'for'])})\\s+[^,;:.!?()]{1,60}\\s*(?:$|[.;!?…:]))`);
// a date inside the kind's own parenthesis ("Research paper by Jane Doe (May 2025, example.com), on kilns"): the parenthesis closes, what follows describes the text
const OWN_PAREN_CLOSE_RE = /^\s*(?:,\s*[^()]{1,40})?\)\s*(?:$|[.;:,!?…]|(?:on|about|by|for)\b)/i;
// …but "(PDF dated October 2025)" names its dating verb: what follows the parenthesis may be anything
const OWN_PAREN_LOOSE_RE = /^\s*(?:,\s*[^()]{1,40})?\)/;
/** Is the sentence before a date (`before`, from its true start) about THIS text? `after` = the words after the date. */
export function aboutThisText(before, after = '') {
  const b = String(before || '');
  const a = String(after || '');
  if (!OWN_AFTER_OK_RE.test(a) && !((b.split('(').length > b.split(')').length) && (OWN_KIND_DATED_RE.test(b) ? OWN_PAREN_LOOSE_RE : OWN_PAREN_CLOSE_RE).test(a))) return false;
  if (OWN_LABEL_RE.test(b)) return true;
  return OWN_THIS_RE.test(b) || OWN_LEAD_RE.test(b) || OWN_LEAD_BY_RE.test(b) || OWN_KIND_DATED_RE.test(b) || OWN_VERB_LEAD_RE.test(b);
}
// where a sentence starts: after ". ", "! ", "? ", "; " — but not after an abbreviation ("et al.", "U.S.", "e.g.", "Dr.", a single capital letter)
const ABBREV_RE = /(?:^|\s)(?:[A-Za-z]|al|etc|vs|inc|ltd|no|mr|mrs|ms|dr|prof|st|e\.g|i\.e|[A-Za-z]\.[A-Za-z.]*)$/i;
function sentenceStart(s, end) {
  let start = 0;
  const re = /[.!?;]\s+/g;
  const upto = s.slice(0, end);
  let m;
  while ((m = re.exec(upto)) !== null) {
    const ch = m[0][0];
    if (ch !== ';' && ABBREV_RE.test(upto.slice(0, m.index))) continue;
    start = m.index + m[0].length;
  }
  return start;
}
/** How many of a page's first body lines may state its own date (its "top lines"). */
export const OWN_DATE_TOP_LINES = 6;
/** AUDIT5: a prose sentence gives the own date only in the page's opening: the first lines and characters of its body. */
const OWN_OPENING_LINES = 2;
const OWN_OPENING_CHARS = 400;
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
  const lines = [];   // { l, opening }: a line of the page's opening reads as prose; any other line only as a labelled one
  let seen = 0;
  let offset = 0;
  for (const l of text.slice(0, DATE_LINE_SCAN).split('\n')) {
    const at = offset; offset += l.length + 1;
    if (!l.trim() || /^\s*#/.test(l) || /^\s*(?:---|\*\*\*|___)\s*$/.test(l)) continue;
    if (supplement) { if (SUPPLEMENT_LINE_RE.test(l)) lines.push({ l, opening: true }); continue; }
    seen++;
    lines.push({ l, opening: seen <= OWN_OPENING_LINES && at <= OWN_OPENING_CHARS });
  }
  // …and the first line of `## Key Facts`: where a page states what it is
  // ("Research article, October 2026; Glass Notes Series, …").
  const kf = /^##[ \t]+Key Facts[ \t]*$/m.exec(text);
  if (kf) {
    const first = text.slice(kf.index + kf[0].length).split('\n').find((l) => l.trim());
    if (first && !/^\s*#/.test(first)) lines.push({ l: first, opening: true });
  }
  for (const { l, opening } of lines) {
    if (!opening || WIKI_NOTE_RE.test(l)) continue;
    const s = clean(l.replace(/^\s*(?:[-*+]|\d{1,3}[.)])\s+/, ''));
    DATEISH_G.lastIndex = 0;
    let m;
    while ((m = DATEISH_G.exec(s)) !== null) {
      // the words before the date, back to the TRUE start of its sentence
      const before = s.slice(sentenceStart(s, m.index), m.index);
      const afterText = s.slice(m.index + m[0].length);
      if (supplement ? (!OWN_DATE_CUE_RE.test(before.slice(-OWN_DATE_WINDOW)) && !OWN_DATE_AFTER_RE.test(afterText)) : !aboutThisText(before, afterText)) continue;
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

// ── THE DAY A MONTH-ONLY SOURCE'S OWN TEXT GIVES (fix round R4) ─────────
// MEASURED (run 4, T1): "December 2026 (month only) — added 1 December 2026"
// — correct and unreadable; the page's own text says "Draft v1 written 1
// December 2026". When a source's own date is a month, its text is searched
// (the first DATE_LINE_SCAN characters) for a writing verb and a day of THAT
// month: { date: 'YYYY-MM-DD', phrase: 'draft written' } | null.
const MONTH_WORDS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAY_VERB = '((?:(?:first\\s+)?draft(?:\\s+v\\d+(?:\\.\\d+)*)?\\s+)?(?:written|drafted|published|posted|dated|released|finished|sent))';
const DAY_MONTH = '(january|february|march|april|may|june|july|august|september|october|november|december)';
const DAY_RES = [
  [new RegExp(`\\b${DAY_VERB}\\s+(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+${DAY_MONTH},?\\s+(\\d{4})\\b`, 'i'), (m) => ({ verb: m[1], d: m[2], mo: m[3], y: m[4] })],
  [new RegExp(`\\b${DAY_VERB}\\s+(?:on\\s+)?${DAY_MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'i'), (m) => ({ verb: m[1], mo: m[2], d: m[3], y: m[4] })],
];
export function dayInTextOf(body, month) {
  if (typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month)) return null;
  const text = String(body || '').slice(0, DATE_LINE_SCAN).replace(/\[\[([^\]|#\n]+?)(?:\|([^\]]*))?\]\]/g, (m0, a, b) => b || a);
  for (const [re, pick] of DAY_RES) {
    const m = re.exec(text);
    if (!m) continue;
    const x = pick(m);
    const mo = MONTH_WORDS.indexOf(x.mo.toLowerCase()) + 1;
    const d = Number(x.d);
    const date = `${x.y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (mo < 1 || d < 1 || d > 31 || date.slice(0, 7) !== month) continue;
    const phrase = x.verb.toLowerCase().replace(/\s+v\d+(?:\.\d+)*/, '').replace(/\s+/g, ' ').trim();
    return { date, phrase };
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

/**
 * The day a page entered its wiki, from its own frontmatter: `created:`, else
 * `date:` (a brain built ELSEWHERE — Obsidian templates, another tool — often
 * has only `date:`), a day with an optional time after it ("2024-03-05",
 * "2024-03-05T10:23", "2024-03-05 10:23"). Never a publication date: a card
 * calls it "added", the answer "added to the person's notes".
 */
export function wikiDayOf(frontmatter) {
  for (const k of ['created', 'date']) {
    const v = frontmatter && typeof frontmatter[k] === 'string' ? frontmatter[k].trim() : '';
    const m = /^(\d{4}-\d{2}-\d{2})(?:$|[T ]\d{1,2}:\d{2})/.exec(v);
    if (m) return m[1];
  }
  return null;
}

// Per-page facts, memoised by content (and the day: "after today" refusals move).
const FACTS = new Map();   // path → { content, today, facts }
const FACTS_MAX = 50_000;
function factsOf(p, today) {
  touchCardCaches();
  const hit = FACTS.get(p.path);
  if (hit && hit.content === p.content && hit.today === today) return hit.facts;
  const { frontmatter, body } = parseFrontmatter(p.content);
  const isSummary = p.path.startsWith('summaries/');
  const facts = {
    title: cardTitleOf(p.path, frontmatter, body),
    created: wikiDayOf(frontmatter),
    stated: isSummary ? statedOf(frontmatter, body, today) : null,
    dateLine: isSummary ? dateLineOf(body) : null,
    own: isSummary ? ownDateOf(body, today) : null,
    ownAsSupplement: isSummary ? ownDateOf(body, today, { supplement: true }) : null,
    series: isSummary ? seriesOf(body) : null,
    authors: isSummary ? authorsOf(body) : null,
    first: isSummary ? firstLineOf(body) : '',
    links: linksOf(p.content),
    body: isSummary ? body.slice(0, DATE_LINE_SCAN) : '',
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
    // A BRAIN BUILT ELSEWHERE (2026-12-08): a page with NO log entry at all (its
    // log.md never named it — another tool or the person wrote it) is ordered by
    // its frontmatter's `created:` / `date:` when it has no date of its own,
    // AFTER every card with an own date or an ingest day (newestFirst's second
    // tier), so "my latest N" still answers there; still "added", never its date.
    // A page the log names (an agent's `compile`) keeps the rule above: last.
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
      const unlogged = !log.get(p.path) && supplements.every((x) => !log.get(x));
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
        // fix round R2: how the page entered the wiki — an INGEST day is near when its source was written; an agent's or a saved chat's day is not
        // 'created': no log entry at all, ordered by its frontmatter day (a brain built elsewhere)
        addedHow: addedAll ? (ingested ? 'ingest' : !ownDate && unlogged ? 'created' : 'other') : null,
        sortKey: cardSortKey(ownDate, ownDate || ingested || unlogged ? addedAll : null), added: addedAll, series, authors,
        supplements: supplements.slice(), aliases: [], first: f.first, sources: 0, linkedFrom: [], full, short,
        // R4: a month-only own date, and the day the source's own text gives in that month (never on the planner's card)
        ...(ownDate && ownDate.length === 7 ? { dayInText: dayInTextOf(f.body, ownDate) || supFacts.map((sf) => dayInTextOf(sf.body, ownDate)).find(Boolean) || null } : {}) });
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
      cards.set(p.path, { id, path: p.path, kind, title: f.title, stated: null, own: null, dateLine: null, dateKind: null, addedHow: null, sortKey: '',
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
// v4.20.0 (F67): the three page-copy caches (FACTS, LOWER, DOMAIN_FILES) hold the
// wiki's text more than once; released together after 15 minutes without a chat
// (src/brain/idle-caches.js). Each is keyed by content or stat, so a clear only
// makes the next chat read the pages again.
const touchCardCaches = registerIdleCache('chat-cards', {
  size: () => FACTS.size + LOWER.size + [...DOMAIN_FILES.values()].reduce((n, m) => n + m.size, 0),
  clear: () => { DOMAIN_FILES.clear(); FACTS.clear(); LOWER.clear(); },
});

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
  touchCardCaches();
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
          const rel = relPathOf(base, full);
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

// ── Findability: the question's own words in the pages' TEXT (fix round R2) ──
// MEASURED (live evaluation, run 2): "what are the latest Claude models I
// mention?" opened 19 pages and never the two whose Key Facts name the 5.5
// generation and Fable 5.2 — no card carries a model name from deep in a page.
// And "what did I say was coming next?" opened 4 pages for a question whose
// answers sit in the "what's next" lines of half a dozen articles. Two small,
// deterministic blocks after the cache boundary give the planner what a card
// cannot: the pages whose TEXT names the question's rare words (with the
// highest versions of a named family for a "latest / newest" question), and,
// for a gap question, each source's forward-looking line.
export const TEXT_MATCH_MAX = 8;
export const GAP_LINES_MAX = 12;
export const TEXT_MATCH_HEADER = "[Pages whose text names the question's rare words — the card may not show them]";
export const GAP_HEADER = '[Pages that say what is planned, coming next, not yet done or not yet written — one line each]';
const MATCH_NOTE_MAX = 90;
const RARE_DF_SHARE = 0.03;
const RARE_DF_MIN = 12;
const LATEST_RE = /\b(?:latest|newest|most recent|recent|current|last)\b/i;
const GAP_ASK_RE = /\b(?:haven'?t|have not|never|not yet|yet to|undeveloped|develop|coming next|come next|what'?s next|next|planned|plans?|promised?|future|gaps?|missing|point to|unexplored|undiscovered|hasn'?t happened)\b/i;
/** A question about what is missing, planned, coming or not yet written. */
export function isGapAsk(text) { return GAP_ASK_RE.test(String(text || '')); }
// a line that speaks about what comes next (not a date, not a done fact)
const GAP_CUE_RE = /\b(?:planned|plans? to|next steps?|roadmap|coming|upcoming|future (?:work|research|step|steps|version|release)|as future|not yet|yet to be|will (?:be|add|ship|come|follow|launch|move|support)|open questions?|research stage|after an? (?:external )?audit|to be (?:built|done|released|tested)|in the works|later step|no date promised|undiscovered|unexplored|research (?:angles?|directions?)|not (?:been )?(?:built|shipped|tested)|possible later)\b/i;

const foldText = (t) => String(t || '').normalize('NFKD').replace(/[̀-ͯ]/g, '');
const LOWER = new Map();   // path → { content, lower }
function lowerOf(p) {
  touchCardCaches();
  const hit = LOWER.get(p.path);
  if (hit && hit.content === p.content) return hit.lower;
  const lower = foldText(p.content).toLowerCase();
  if (LOWER.size >= FACTS_MAX) LOWER.clear();
  LOWER.set(p.path, { content: p.content, lower });
  return lower;
}
const escRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const QUESTION_STOP = new Set(('i me my mine you your we our the a an and or of in on at to for from by with about what which who whom '
  + 'when where why how is are was were be been do does did have has had can could would should will may might '
  + 'that this these those it its as than then so not no yes all any some every each latest newest recent current last first '
  + 'article articles note notes page pages wiki writing written write wrote mention mentioned say said tell list').split(' '));

/** The question's rare-word candidates: tokens with a digit, proper names (not the first word), ALLCAPS, quoted phrases. */
export function rareTermsOf(question) {
  const q = foldText(question);
  const out = [];
  for (const m of q.matchAll(/["“']([^"”']{3,60})["”']/g)) out.push({ term: m[1].toLowerCase().trim(), phrase: true });
  const words = q.split(/[^A-Za-z0-9.+-]+/).filter(Boolean);
  words.forEach((w, i) => {
    const t = w.replace(/^[.+-]+|[.+-]+$/g, '');
    const low = t.toLowerCase();
    if (!t || low.length < 2 || QUESTION_STOP.has(low)) return;
    if (/\d/.test(t) || /^[A-Z0-9]{2,}$/.test(t) || (i > 0 && /^[A-Z]/.test(t))) out.push({ term: low, phrase: false });
  });
  // a proper name followed by a version in the question ("Claude 5.5") is also a phrase
  for (let i = 0; i + 1 < words.length; i++) if (/^[A-Z][a-z]+$/.test(words[i]) && /^\d+(?:\.\d+)*$/.test(words[i + 1])) out.push({ term: `${words[i].toLowerCase()} ${words[i + 1]}`, phrase: true });
  const seen = new Set();
  return out.filter((x) => (seen.has(x.term) ? false : (seen.add(x.term), true)));
}

const cmpVersion = (a, b) => {
  const x = a.split('.').map(Number); const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
};

/**
 * The cards whose page TEXT names the question's rare words (see above):
 * [{ card, note }] best first, at most `max`. Rare = in at most 3% of the
 * domain's pages (≥ 12). For a "latest / newest" question that names a family
 * ("Claude"), the pages naming that family's HIGHEST versions ("Claude Opus
 * 5.5", and "Fable 5.2" when the wiki writes "Claude Fable …" elsewhere) rank
 * first. A folded key-facts page or a namesake shows its card. Pure;
 * deterministic; each page's folded lower-case text is memoised by content.
 */
export function textMatches(cardsResult, question, { max = TEXT_MATCH_MAX } = {}) {
  const cards = cardsResult && cardsResult.cards instanceof Map ? cardsResult.cards : new Map();
  const folded = cardsResult && cardsResult.foldedInto instanceof Map ? cardsResult.foldedInto : new Map();
  const pages = (cardsResult && Array.isArray(cardsResult.pages) ? cardsResult.pages : []).filter((p) => CARD_PATH_RE.test(p.path));
  const terms = rareTermsOf(question);
  if (!terms.length || !pages.length) return [];
  const cardOf = (path) => cards.get(path) || cards.get(folded.get(path));
  const score = new Map();   // card path → { s, notes: [] }
  const add = (path, s, note) => {
    const c = cardOf(path);
    if (!c) return;
    const e = score.get(c.path) || { s: 0, notes: [], card: c };
    e.s += s;
    if (note && !e.notes.includes(note)) e.notes.push(note);
    score.set(c.path, e);
  };
  const lowers = pages.map((p) => ({ path: p.path, lower: lowerOf(p) }));
  const rareMax = Math.max(RARE_DF_MIN, Math.floor(pages.length * RARE_DF_SHARE));
  for (const { term, phrase } of terms) {
    const re = new RegExp(`(?<![a-z0-9])${escRe(term)}(?![a-z0-9])`, 'i');
    const hits = lowers.filter((x) => re.test(x.lower));
    if (!hits.length || (!phrase && hits.length > rareMax)) continue;
    const w = Math.log(1 + pages.length / hits.length) * (phrase ? 2 : 1);
    for (const h of hits) add(h.path, w, `"${term}"`);
  }
  // "latest / newest <Family>": the family's highest versions first
  if (LATEST_RE.test(question)) {
    const names = foldText(question).split(/[^A-Za-z0-9]+/).filter((w, i) => i > 0 && /^[A-Z][a-z]{2,}$/.test(w)).map((w) => w.toLowerCase());
    for (const fam of names) {
      if (QUESTION_STOP.has(fam)) continue;
      // the family's members: "claude opus 4.6" → opus (written after the family name somewhere in the wiki)
      const members = new Set([fam]);
      const memberRe = new RegExp(`(?<![a-z0-9])${escRe(fam)}\\s+([a-z]{3,})\\s+\\d+(?:\\.\\d+)?(?![a-z0-9])`, 'g');
      for (const x of lowers) for (const m of x.lower.matchAll(memberRe)) members.add(m[1]);
      if (members.size < 2) continue;
      const verRe = new RegExp(`(?<![a-z0-9-])(${[...members].map(escRe).join('|')})\\s+(\\d+(?:\\.\\d+)?)(?![0-9])(?!\\.\\d)`, 'g');
      const best = [];
      for (const x of lowers) {
        let top = null;
        for (const m of x.lower.matchAll(verRe)) { if (!top || cmpVersion(m[2], top.v) > 0) top = { v: m[2], name: m[1] }; }
        if (top) best.push({ path: x.path, ...top });
      }
      if (!best.length) continue;
      const versions = [...new Set(best.map((b) => b.v))].sort((a, b) => cmpVersion(b, a));
      const topTwo = new Set(versions.slice(0, 2));
      for (const b of best) if (topTwo.has(b.v)) add(b.path, 100 + (b.v === versions[0] ? 10 : 0), `"${b.name} ${b.v}"`);
    }
  }
  return [...score.values()].filter((e) => e.card.kind === 'S' || e.card.kind === 'chat' || e.card.kind === 'E' || e.card.kind === 'C')
    .sort((a, b) => b.s - a.s || newestFirst(a.card, b.card))
    .slice(0, Math.max(0, max))
    .map((e) => ({ card: e.card, note: clip(`names ${e.notes.slice(0, 3).join(', ')}`, MATCH_NOTE_MAX) }));
}

// ── "THE LATEST <FAMILY>" FOR THE ANSWER (fix round R4) ─────────────────
// MEASURED (run 4, N2): "what are the latest Claude models I mention?" read
// BOTH pages that name the 5.5 generation and Fable 5.2 among 30 pages, and a
// light answer model named Sonnet 5 / Opus 4.8 as the latest — two lines in
// ~57 KB. The planner's rare-word block already ranks the family's highest
// versions; the ANSWER now gets the same finding, built by the code: each
// member's highest version named anywhere in the notes, the line that names
// it and the pages (familyVersions). Pure; deterministic; reads the memoised
// folded text.
export const FAMILY_ROWS_MAX = 6;
export const FAMILY_PATHS_MAX = 2;
export const FAMILY_LINE_MAX = 200;
/**
 * For a "latest / newest <Family>" question (LATEST_RE and a name with a capital letter
 * after the first word, with at least two members written "<Family> <member>
 * <version>" somewhere): [{ family, rows: [{ name, v, paths, line }] }] — per
 * member its HIGHEST version, highest first (ties by name), at most
 * FAMILY_ROWS_MAX rows; `paths` the pages naming that member and version
 * (sources and their key facts first, then entity/concept pages; ≤
 * FAMILY_PATHS_MAX), `line` the first line of the first of them that names it
 * (≤ FAMILY_LINE_MAX). [] otherwise.
 */
export function familyVersions(cardsResult, question) {
  const q = String(question || '');
  if (!LATEST_RE.test(q)) return [];
  const pages = (cardsResult && Array.isArray(cardsResult.pages) ? cardsResult.pages : []).filter((p) => CARD_PATH_RE.test(p.path))
    .slice().sort((a, b) => (a.path.startsWith('summaries/') === b.path.startsWith('summaries/') ? (a.path < b.path ? -1 : a.path > b.path ? 1 : 0) : a.path.startsWith('summaries/') ? -1 : 1));
  if (!pages.length) return [];
  const lowers = pages.map((p) => ({ path: p.path, content: p.content, lower: lowerOf(p) }));
  const names = foldText(q).split(/[^A-Za-z0-9]+/).filter((w, i) => i > 0 && /^[A-Z][a-z]{2,}$/.test(w)).map((w) => w.toLowerCase());
  const out = [];
  for (const fam of [...new Set(names)]) {
    if (QUESTION_STOP.has(fam)) continue;
    const members = new Set();
    const memberRe = new RegExp(`(?<![a-z0-9])${escRe(fam)}\\s+([a-z]{3,})\\s+\\d+(?:\\.\\d+)?(?![a-z0-9])`, 'g');
    for (const x of lowers) for (const m of x.lower.matchAll(memberRe)) members.add(m[1]);
    if (members.size < 2) continue;
    const verRe = new RegExp(`(?<![a-z0-9-])(${[...members].map(escRe).join('|')})\\s+(\\d+(?:\\.\\d+)?)(?![0-9])(?!\\.\\d)`, 'g');
    const top = new Map();   // member → { v, paths: [] }
    for (const x of lowers) {
      for (const m of x.lower.matchAll(verRe)) {
        const t = top.get(m[1]);
        const d = t ? cmpVersion(m[2], t.v) : 1;
        if (d > 0) top.set(m[1], { v: m[2], paths: [x.path] });
        else if (d === 0 && !t.paths.includes(x.path)) t.paths.push(x.path);
      }
    }
    const rows = [...top.entries()].map(([name, t]) => {
      const lineRe = new RegExp(`(?<![a-z0-9-])${escRe(name)}\\s+${escRe(t.v)}(?![0-9])(?!\\.\\d)`, 'i');
      // the line that names it: one with a date first (when it was added or named), else the first
      const lines = [];
      for (const p of t.paths) { const x = lowers.find((y) => y.path === p); if (x) for (const l of foldText(x.content).split('\n')) if (!/^\s*#/.test(l) && lineRe.test(l)) lines.push(l); }
      const raw = lines.find((l) => DATEISH.test(l) && !WIKI_NOTE_RE.test(l)) || lines[0] || '';
      const text = clean(raw.replace(/^\s*(?:[-*+]|\d{1,3}[.)])\s+/, '').replace(/\[\[([^\]|#\n]+?)(?:\|([^\]]*))?\]\]/g, (m0, a, b) => b || a));
      const at = Math.max(0, text.search(lineRe) - 80);
      const line = (at > 0 ? '…' : '') + clip(text.slice(at), FAMILY_LINE_MAX);
      const label = name.charAt(0).toUpperCase() + name.slice(1);
      return { name: label, v: t.v, paths: t.paths.slice(0, FAMILY_PATHS_MAX), line };
    }).sort((a, b) => cmpVersion(b.v, a.v) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).slice(0, FAMILY_ROWS_MAX);
    if (rows.length) out.push({ family: fam.charAt(0).toUpperCase() + fam.slice(1), rows });
  }
  return out;
}

/**
 * For a gap question: each source (or saved chat) with a line that speaks about
 * what is planned, coming next or not yet done — [{ card, line }], the pages
 * with the most such lines first, then newest. A key-facts page's line counts
 * for its article. Pure; deterministic.
 */
export function gapLines(cardsResult, { max = GAP_LINES_MAX } = {}) {
  const cards = cardsResult && cardsResult.cards instanceof Map ? cardsResult.cards : new Map();
  const folded = cardsResult && cardsResult.foldedInto instanceof Map ? cardsResult.foldedInto : new Map();
  const pages = (cardsResult && Array.isArray(cardsResult.pages) ? cardsResult.pages : []).filter((p) => p.path.startsWith('summaries/'));
  const per = new Map();
  for (const p of pages) {
    const c = cards.get(p.path) || cards.get(folded.get(p.path));
    if (!c || (c.kind !== 'S' && c.kind !== 'chat')) continue;
    const { body } = parseFrontmatter(p.content);
    for (const l of body.split('\n')) {
      if (/^\s*#/.test(l) || !GAP_CUE_RE.test(l)) continue;
      const t = clean(l.replace(/^\s*(?:[-*+]|\d{1,3}[.)])\s+/, ''));
      if (t.length < 20) continue;
      const e = per.get(c.path) || { card: c, n: 0, line: null };
      e.n++;
      if (!e.line) { const i = t.search(GAP_CUE_RE); const a = Math.max(0, i - 50); e.line = (a > 0 ? '…' : '') + t.slice(a, a + FIRST_MAX) + (t.length > a + FIRST_MAX ? '…' : ''); }
      per.set(c.path, e);
    }
  }
  return [...per.values()].sort((a, b) => b.n - a.n || newestFirst(a.card, b.card)).slice(0, Math.max(0, max))
    .map((e) => ({ card: e.card, line: e.line }));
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
  // the own-date-first order: a card placed only by its frontmatter day (addedHow 'created') after every card with an own date or an ingest day
  if (da && db) { const ta = a.addedHow === 'created' ? 1 : 0, tb = b.addedHow === 'created' ? 1 : 0; if (ta !== tb) return ta - tb; }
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
export function cardBlocks(cardsResult, queryContext, { budget = PLAN_CARDS_BUDGET_CHARS, readLastTime = new Set(), score = null, question = null } = {}) {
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
  // fix round R2: the question's rare words in the pages' TEXT; a gap question's forward-looking lines
  const annotated = (header, rows) => {
    if (!rows.length || cost(header) > room) return;
    dyn.push(header); room -= cost(header);
    for (const r of rows) {
      const line = `[${r.card.id}] ${r.card.kind} · ${r.card.title} · ${r.note}`;
      if (cost(line) > room) break;
      dyn.push(line); room -= cost(line);
      if (!shownIds.has(r.card.id)) { shownIds.set(r.card.id, r.card.path); if (isSource(r.card)) shown.sources++; else shown.other++; }
    }
  };
  if (typeof question === 'string' && question.trim()) {
    annotated(TEXT_MATCH_HEADER, textMatches(cardsResult, question));
    if (isGapAsk(question)) annotated(GAP_HEADER, gapLines(cardsResult).map((g) => ({ card: g.card, note: `"${g.line.replace(/"/g, "'")}"` })));
  }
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
