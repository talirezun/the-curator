/**
 * src/brain/chat-plan.js — step 1 of Ask's "plan, then read" (2026-12-08): the
 * planner call's prompt, the strict reading of its reply, and step 2's fair-share
 * fit of the pages it chose. Pure (no file, no network); never writes stdout.
 * chat.js makes the call (generateText, the answer's own provider and model).
 *
 *   PLANNER_SYSTEM, PLAN_MAX_PICKS = 20, PLAN_MAX_TOKENS = 4096
 *   buildPlannerPrompt(blocks, history, userMessage, today) → { prompt, cachePrefixChars }
 *   parsePlan(raw, shownIds, cards)
 *       → { ok: true, paths, chosen: [{ path, why }], by, dropped, capped }
 *       | { ok: false, failed: 'bad-reply' | 'empty', dropped, capped }
 *   fitPlanned(pages, paths, queryText, { contentBudget, maxPages })
 *       → fitCandidates' result shape + digests + notSentPaths
 *   needsPlanning(pages) → false when every page fits the answer's budget whole
 *
 * THE PROMPT (DESIGN §2.1). System: fixed text (below). User: the STABLE block
 * of source cards first (question-independent, so it is the cache prefix:
 * `cachePrefixChars` covers exactly it, when it is long enough for Anthropic's
 * cache), then the question's own cards, today's date, the last 6 messages
 * (each answer cut to 600 chars) and the question. Today's date is AFTER the
 * boundary: the cached part never changes by day.
 *
 * THE REPLY (DESIGN §2.2), read strictly after a lenient JSON parse: an object
 * with an array `open`; an item `{ id }` or a bare id; an id must be one SHOWN
 * in this prompt (`shownIds`), anything else is dropped and counted; duplicates
 * removed, the planner's order kept, at most PLAN_MAX_PICKS; `why` cleaned to
 * ≤ 120 chars; `by` 'date' or 'relevance'. A chosen source's Key Facts
 * supplements follow it (they count toward the 50-page cap, never the 20 picks).
 * `open: []` → 'empty'; nothing valid → 'bad-reply'. Either one is a FALLBACK to
 * today's keyword retrieval (chat.js), never a second planner call.
 *
 * THE FIT (DESIGN §3.1). Measured: today's greedy fit in keyword order turned 4
 * of the 6 true pages of the owner's question into titles (the first 28 KB page
 * took half the budget). So step 2 keeps the PLANNER'S order and shares the
 * budget: every chosen page gets min(its length, an equal share of what is
 * left) by water-filling; a longer page is read in part through chat.js's
 * digestPage (lead, Key Facts, Key Takeaways, query-matched sections), cut at a
 * line boundary when the digest is still over its share. Budgets unchanged:
 * 60,000 characters (path + 30 per page counted, as the greedy loop counts
 * them) and 50 pages.
 */
import { jsonrepair } from 'jsonrepair';
import { ANTHROPIC_CACHE_MIN_PREFIX_CHARS } from './llm.js';
import { digestPage } from './chat.js';
import { SMALL_WIKI_CONTENT_CHARS, SMALL_WIKI_MAX_PAGES } from './chat-cards.js';

export const PLAN_MAX_PICKS = 20;
export const PLAN_MAX_TOKENS = 4096;
export const PLAN_HISTORY_MESSAGES = 6;
export const PLAN_HISTORY_ANSWER_CHARS = 600;
export const PLAN_WHY_MAX_CHARS = 120;
/** A page is read in part only when its share is at least this; below it, it is not sent. */
export const PLAN_MIN_PART_CHARS = 200;
export const PLAN_FAILURES = Object.freeze(['provider', 'max-tokens', 'bad-reply', 'empty']);
export const PLAN_HOWS = Object.freeze(['planner', 'fallback', 'small-wiki']);

export const PLANNER_SYSTEM = `You choose which pages of a person's wiki to open so that another step can answer their question.
You do not answer the question.

Each line below is a CARD for one page: [id] kind · title · facts.
  S     a source the person added (an article, paper, note …), summarised
  chat  a saved chat answer, not a source
  E, C  an entity or a concept page; the number is how many sources link it
  stated D      the date the page itself records for when the source was published or written
  date line "…" a line from the page that contains a date — judge whether it is the source's own
                date or a date the text talks about
  added D       the day the page entered this wiki — NOT when the source was written
  +N key facts  extra facts about this source; they are opened with it

Rules
- Open the fewest pages that answer the question well, at most ${PLAN_MAX_PICKS}.
- For questions about time ("latest", "newest", "last N", "this month", "oldest", "before 2025"):
  order the sources by their own date (stated, else a date line that is the source's own date,
  else added) and open the N asked for plus up to N more whose order is uncertain.
- For a question about a person, product or idea: its E or C page and the sources that discuss it.
- A follow-up ("shorter", "the second one", "why?") usually needs the pages listed as read last time.
- If no card fits the question, return an empty list.

Reply with JSON only:
{"open":[{"id":<number>,"why":"<at most 12 words>"}],"by":"date"|"relevance"}
List "open" in the order the answer should use them. "by" is "date" when that order is by date.`;

export const PLAN_SOURCES_HEADER = '[Sources — one card each]';
export const PLAN_OTHERS_HEADER = "[Other pages — those matching the question's words first]";

/**
 * The planner's user prompt. `blocks` = cardBlocks(); `history` = the turn's
 * history; `today` = YYYY-MM-DD. `cachePrefixChars` = the length of the stable
 * part (header + source cards + separator) when it clears Anthropic's cache
 * minimum, else 0.
 */
export function buildPlannerPrompt(blocks, history, userMessage, today) {
  const stable = `${PLAN_SOURCES_HEADER}\n${blocks && typeof blocks.stable === 'string' ? blocks.stable : ''}\n---\n`;
  const recent = (Array.isArray(history) ? history : []).filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-PLAN_HISTORY_MESSAGES);
  const historyText = recent.length
    ? '[Conversation so far]\n' + recent.map((m) => (m.role === 'user'
      ? `User: ${m.content}`
      : `Assistant: ${m.content.length > PLAN_HISTORY_ANSWER_CHARS ? m.content.slice(0, PLAN_HISTORY_ANSWER_CHARS) + '…' : m.content}`)).join('\n\n') + '\n\n'
    : '';
  const prompt = stable
    + `${PLAN_OTHERS_HEADER}\n${blocks && typeof blocks.dynamic === 'string' ? blocks.dynamic : ''}\n---\n`
    + `Today's date: ${today}\n`
    + historyText
    + `[Question]\n${userMessage}`;
  return { prompt, cachePrefixChars: stable.length >= ANTHROPIC_CACHE_MIN_PREFIX_CHARS ? stable.length : 0 };
}

/** Lenient JSON: as-is, a fenced block, the outermost braces, then jsonrepair. null when none parses. Silent. */
function lenientJSON(raw) {
  if (typeof raw !== 'string') return null;
  const tries = [raw];
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) tries.push(fence[1].trim());
  const brace = raw.match(/\{[\s\S]*\}/);
  if (brace) tries.push(brace[0]);
  for (const t of tries) { try { return JSON.parse(t); } catch { /* next */ } }
  try { return JSON.parse(jsonrepair(brace ? brace[0] : raw)); } catch { return null; }
}

// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001F\u007F]/g;
const idOf = (item) => {
  const v = item !== null && typeof item === 'object' ? item.id : item;
  if (Number.isInteger(v)) return v;
  if (typeof v === 'string' && /^\s*\[?\d{1,7}\]?\s*$/.test(v)) return Number(v.replace(/[^\d]/g, ''));
  return null;
};

/** Read the planner's reply strictly (see the header). `cards` = Map<path, Card> or loadCards' result. */
export function parsePlan(raw, shownIds, cards) {
  const cardMap = cards instanceof Map ? cards : (cards && cards.cards instanceof Map ? cards.cards : new Map());
  const shown = shownIds instanceof Map ? shownIds : new Map();
  const value = typeof raw === 'string' ? lenientJSON(raw) : raw;
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.open)) {
    return { ok: false, failed: 'bad-reply', dropped: 0, capped: 0 };
  }
  if (value.open.length === 0) return { ok: false, failed: 'empty', dropped: 0, capped: 0 };
  let dropped = 0;
  let capped = 0;
  const seen = new Set();
  const chosen = [];
  for (const item of value.open) {
    const id = idOf(item);
    const p = id === null ? undefined : shown.get(id);
    if (typeof p !== 'string') { dropped++; continue; }
    if (seen.has(p)) continue;
    seen.add(p);
    if (chosen.length >= PLAN_MAX_PICKS) { capped++; continue; }
    const why = item && typeof item === 'object' && typeof item.why === 'string'
      ? item.why.replace(CONTROL_RE, ' ').replace(/\s+/g, ' ').trim().slice(0, PLAN_WHY_MAX_CHARS) : '';
    chosen.push({ path: p, why });
  }
  if (!chosen.length) return { ok: false, failed: 'bad-reply', dropped, capped };
  const paths = [];
  const inPaths = new Set();
  for (const c of chosen) {
    if (!inPaths.has(c.path)) { paths.push(c.path); inPaths.add(c.path); }
    const card = cardMap.get(c.path);
    for (const s of (card && Array.isArray(card.supplements) ? card.supplements : [])) {
      if (!inPaths.has(s)) { paths.push(s); inPaths.add(s); }
    }
  }
  return { ok: true, paths, chosen, by: value.by === 'date' ? 'date' : 'relevance', dropped, capped };
}

/** Cut `text` to at most `max` chars at a line boundary, the cut marked "…". */
export function trimToLines(text, max) {
  if (text.length <= max) return text;
  const room = max - 2;                       // "\n…"
  if (room <= 0) return '';
  let cut = text.lastIndexOf('\n', room);
  if (cut < room * 0.5) cut = room;
  return text.slice(0, cut).replace(/\s+$/, '') + '\n…';
}

/**
 * Step 2's fit of the planner's pages (see the header). Returns the shape
 * chat.js's buildPrompt reads from fitCandidates — `selected` in the planner's
 * order ({ page, score: 0, priority: false, digest? }), `contentBytes`,
 * `budgetLimited`, `budgetNotable` (a chosen page NOT SENT at all), its reason
 * 'planned-not-sent', `leftOutPaths` (those pages), `digestCount` — plus
 * `notSentPaths`.
 */
export function fitPlanned(pages, paths, queryText, { contentBudget = SMALL_WIKI_CONTENT_CHARS, maxPages = SMALL_WIKI_MAX_PAGES } = {}) {
  const byPath = new Map();
  for (const p of Array.isArray(pages) ? pages : []) {
    if (p && typeof p.path === 'string' && typeof p.content === 'string') byPath.set(p.path.split('\\').join('/'), p.content);
  }
  const notSent = [];
  const items = [];
  const seen = new Set();
  for (const p of Array.isArray(paths) ? paths : []) {
    if (typeof p !== 'string' || seen.has(p)) continue;
    seen.add(p);
    if (!byPath.has(p)) { notSent.push(p); continue; }
    if (items.length >= maxPages) { notSent.push(p); continue; }
    items.push({ path: p, content: byPath.get(p), oh: p.length + 30 });
  }
  // The overhead of every page first; a page whose overhead does not fit is not sent (from the end).
  while (items.length && items.reduce((a, i) => a + i.oh, 0) > contentBudget) notSent.unshift(items.pop().path);
  // Water-filling.
  let left = contentBudget - items.reduce((a, i) => a + i.oh, 0);
  const alloc = new Map();
  let open = items.slice();
  while (open.length) {
    const share = Math.floor(left / open.length);
    const small = open.filter((i) => i.content.length <= share);
    if (!small.length) { for (const i of open) alloc.set(i.path, share); break; }
    for (const i of small) { alloc.set(i.path, i.content.length); left -= i.content.length; }
    open = open.filter((i) => i.content.length > share);
  }
  const selected = [];
  const sentNot = [];
  for (const i of items) {
    const a = alloc.get(i.path);
    if (a >= i.content.length) { selected.push({ page: { path: i.path, content: i.content }, score: 0, priority: false }); continue; }
    if (a < PLAN_MIN_PART_CHARS) { sentNot.push(i.path); continue; }
    const d = digestPage(i.content, queryText, a);
    let text = d && typeof d.content === 'string' ? d.content : i.content;
    if (text.length > a) text = trimToLines(text, a);
    if (!text) { sentNot.push(i.path); continue; }
    selected.push({ page: { path: i.path, content: text }, score: 0, priority: false,
      digest: { fullChars: i.content.length, omittedSections: d && Array.isArray(d.omittedSections) ? d.omittedSections : [] } });
  }
  const notSentPaths = [...sentNot, ...notSent];
  const contentBytes = selected.reduce((a, e) => a + e.page.content.length + e.page.path.length + 30, 0);
  const digestCount = selected.filter((e) => e.digest).length;
  const notable = notSentPaths.length > 0;
  return {
    selected, contentBytes,
    scoredCount: 0, pivotCount: 0, pivotSlugs: [],
    budgetLimited: notable || digestCount > 0,
    budgetNotable: notable,
    budgetNotableReason: notable ? 'planned-not-sent' : null,
    leftOutPaths: notSentPaths.slice(),
    digestCount,
    notSentPaths,
  };
}

/**
 * Does an unpinned ask plan first? False when every page the send could read
 * fits the answer's budget whole — at most 50 pages and at most 60,000
 * characters counted as the greedy loop counts them (content + path + 30) —
 * so step 2 can read them all and step 1 is skipped (one call, as before).
 * `pages` = readWikiPages' list (index.md and log.md are not pages).
 */
export function needsPlanning(pages) {
  const list = (Array.isArray(pages) ? pages : []).filter((p) => p && typeof p.path === 'string' && typeof p.content === 'string'
    && p.path !== 'index.md' && p.path !== 'log.md');
  if (list.length > SMALL_WIKI_MAX_PAGES) return true;
  return list.reduce((a, p) => a + p.content.length + p.path.length + 30, 0) > SMALL_WIKI_CONTENT_CHARS;
}
