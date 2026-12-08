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
 *   completePlan(parsed, cards, { score }) → the same + { added, extraPaths }
 *       (fix round R: the app's deterministic part — sources linked to an
 *       opened E/C page, a chats-only plan's sources, a by-date plan's order)
 *   pathsOf(chosen, cards) → the read list (each pick, its key facts, its namesakes)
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
/** The most of step 2's room the app's ADDED pages may take from the planner's own picks (fix round R). */
export const PLAN_EXTRA_SHARE_MAX = 0.4;
/** At most this many sources the app adds to a plan (fix round R; each is read in part, so more would be titles). */
export const PLAN_MAX_ADDED = 10;
/** An E/C page linked by more sources than the larger of these is a HUB: only the sources the question's words, or the subject's name, pick out are added. */
export const PLAN_HUB_SOURCES = 20;
export const PLAN_HUB_SHARE = 0.4;
/** A source that names the opened page's subject in its card or head ranks as if the question's words matched it this much more. */
export const PLAN_NAMES_BONUS = 5;
export const PLAN_FAILURES = Object.freeze(['provider', 'max-tokens', 'bad-reply', 'empty']);
export const PLAN_HOWS = Object.freeze(['planner', 'fallback', 'small-wiki']);

export const PLANNER_SYSTEM = `You choose which pages of a person's wiki to open so that another step can answer their question.
You do not answer the question.

Each line below is a CARD for one page: [id] kind · title · facts.
  S     a source the person added (an article, paper, note …), summarised
  chat  a saved chat answer: an earlier answer, not a source
  E, C  an entity or a concept page; the number is how many sources link it
  stated D            the date the page records for when the source was published or written
  dated D (…: "…")    a date the source's own text gives for itself, with the words it comes from
  no date of its own  nothing in the page says when the source was written
  added D             the day the page entered this wiki — NOT when the source was written
  series: …           the series and number the source belongs to
  by A and B          the source's authors, when more than one
  +N key facts        extra facts about this source; they are opened with it
A title that says DRAFT or NOT POSTED is not a published piece.

The source cards are listed NEWEST FIRST by their own date (stated, else dated); a card with
no date of its own sits at the day it was ingested, or at the end when an agent wrote it.
Saved chat answers come after every source.

Rules
- Open every page the answer needs, at most ${PLAN_MAX_PICKS}. A single fact: the page that holds it.
- A list, a series, a comparison, "everything about …", a theme across the writing, or whether
  sources agree: open enough sources to cover the whole set, up to ${PLAN_MAX_PICKS}. Each page you open is
  read in fair share, so opening more costs no room. Never answer such a question from one page.
- For questions about time ("latest", "newest", "last N", "this month", "oldest", "before 2025"):
  take the source cards in the order listed (newest first) — the N asked for, plus up to N more
  where the date is uncertain — and say "by":"date". A month: every source dated in that month.
- For a person, product or idea: its E or C page AND the sources that discuss it (the app also
  adds sources that link an E or C page you open, while there is room).
- Saved chat answers: open one only when the question is about an earlier chat, or with the
  sources it rests on — never as the only pages.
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

/**
 * Lenient JSON: as-is, every fenced block, the outermost braces, the outermost
 * brackets, then jsonrepair. null when none parses. Silent. Fix round R: a
 * reply with prose before a fenced block, or an array where an object was
 * asked for, is read rather than thrown away (3 of 31 measured asks fell back
 * as "bad-reply"; the raw reply was not kept, so its shape is not known — the
 * read record now keeps it, see PLAN_REPLY_MAX_CHARS).
 */
function lenientJSON(raw) {
  if (typeof raw !== 'string') return null;
  const tries = [raw.trim()];
  for (const m of raw.matchAll(/```(?:json|JSON)?\s*([\s\S]*?)```/g)) tries.push(m[1].trim());
  const brace = raw.match(/\{[\s\S]*\}/);
  if (brace) tries.push(brace[0]);
  const bracket = raw.match(/\[[\s\S]*\]/);
  if (bracket) tries.push(bracket[0]);
  for (const t of tries) { try { return JSON.parse(t); } catch { /* next */ } }
  try { return JSON.parse(jsonrepair(brace ? brace[0] : raw)); } catch { return null; }
}

/** How much of an unusable planner reply the read record keeps, for diagnosis. */
export const PLAN_REPLY_MAX_CHARS = 2048;

// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001F\u007F]/g;
/** An item's id: `{ id }` (or `page`/`card`/`n`), a bare number, "[12]", "12", "12 S · title". */
const idOf = (item) => {
  let v = item;
  if (item !== null && typeof item === 'object') {
    v = item.id;
    if (v === undefined) v = ['page', 'card', 'n', 'number'].map((k) => item[k]).find((x) => x !== undefined);
  }
  if (Number.isInteger(v)) return v;
  if (typeof v === 'string') {
    const m = /^\s*\[?(\d{1,7})\]?(?:\s|$|\s*·)/.exec(v);
    if (m) return Number(m[1]);
  }
  return null;
};
/** An item's page path, when it names one instead of an id. */
const pathOf = (item) => {
  const v = item !== null && typeof item === 'object' ? item.path : item;
  return typeof v === 'string' && /^(?:entities|concepts|summaries)\/[^/]+\.md$/.test(v.trim()) ? v.trim() : null;
};
/** The `open` list of a reply: `open`, else the one other array of the object, else a bare array. */
function openListOf(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return null;
  if (Array.isArray(value.open)) return value.open;
  const arrays = Object.values(value).filter(Array.isArray);
  return arrays.length === 1 ? arrays[0] : null;
}

/**
 * Read the planner's reply strictly (see the header). `cards` = Map<path, Card>
 * or loadCards' result. Tolerant of its SHAPE (fix round R: prose or a fence
 * around the JSON, a bare array, `{ "pages": [...] }`, an id written "[12]" or
 * under `page`, a shown page's path), never of its CONTENT: only a page that
 * was SHOWN in this prompt is ever opened.
 */
export function parsePlan(raw, shownIds, cards) {
  const cardMap = cards instanceof Map ? cards : (cards && cards.cards instanceof Map ? cards.cards : new Map());
  const shown = shownIds instanceof Map ? shownIds : new Map();
  const shownPaths = new Set(shown.values());
  const value = typeof raw === 'string' ? lenientJSON(raw) : raw;
  const list = openListOf(value);
  if (!list) return { ok: false, failed: 'bad-reply', dropped: 0, capped: 0 };
  if (list.length === 0) return { ok: false, failed: 'empty', dropped: 0, capped: 0 };
  let dropped = 0;
  let capped = 0;
  const seen = new Set();
  const chosen = [];
  for (const item of list) {
    const id = idOf(item);
    let p = id === null ? undefined : shown.get(id);
    if (typeof p !== 'string') { const q = pathOf(item); if (q && shownPaths.has(q)) p = q; }
    if (typeof p !== 'string') { dropped++; continue; }
    if (seen.has(p)) continue;
    seen.add(p);
    if (chosen.length >= PLAN_MAX_PICKS) { capped++; continue; }
    const why = item && typeof item === 'object' && typeof item.why === 'string'
      ? item.why.replace(CONTROL_RE, ' ').replace(/\s+/g, ' ').trim().slice(0, PLAN_WHY_MAX_CHARS) : '';
    chosen.push({ path: p, why });
  }
  if (!chosen.length) return { ok: false, failed: 'bad-reply', dropped, capped };
  const by = value && !Array.isArray(value) && value.by === 'date' ? 'date' : 'relevance';
  return { ok: true, paths: pathsOf(chosen, cardMap), chosen, by, dropped, capped };
}

/** The pages step 2 reads: each chosen page, then its key facts and its namesakes (they never count as picks). */
export function pathsOf(chosen, cardMap) {
  const paths = [];
  const inPaths = new Set();
  for (const c of chosen) {
    if (!inPaths.has(c.path)) { paths.push(c.path); inPaths.add(c.path); }
    const card = cardMap.get(c.path);
    const follow = [...(card && Array.isArray(card.supplements) ? card.supplements : []), ...(card && Array.isArray(card.aliases) ? card.aliases : [])];
    for (const s of follow) {
      if (!inPaths.has(s)) { paths.push(s); inPaths.add(s); }
    }
  }
  return paths;
}

/** The why of a source the app added after an E or C page (≤ PLAN_WHY_MAX_CHARS). */
export const LINKED_WHY = (title) => `added: a source that links ${title}`.slice(0, PLAN_WHY_MAX_CHARS);
/** The why of a source a saved chat names, added when the plan held only saved chats. */
export const CHAT_SOURCE_WHY = (title) => `added: a source the saved chat ${title} rests on`.slice(0, PLAN_WHY_MAX_CHARS);

/**
 * THE APP'S PART OF THE PLAN (fix round R, 2026-12-08). The planner chooses;
 * the code then, deterministically:
 *   1. after every E or C page it opened, adds the SOURCES that link it (its
 *      backlinks and the sources it names, saved chats excluded), best
 *      first: a source that names the subject in its own words, the
 *      question's keyword score, then the newest own date, then path — one
 *      per opened page in turn, at most PLAN_MAX_ADDED in all, while the plan
 *      holds fewer than PLAN_MAX_PICKS; a HUB adds only what the question or
 *      the name picks out. Measured: "where does <an organisation> show up?"
 *      opened its page alone, believing it brings its sources; it does not.
 *   2. a plan of saved chats only gets the sources those chats link.
 *   3. when the plan is by date, ORDERS the chosen pages newest first by their
 *      cards' own dates (cardSortKey) — the planner chooses, the code sorts
 *      (measured: a flash-class planner listed the cards it took, not their
 *      dates' order). E/C pages and undated pages keep their place after them.
 * `score(path)` → the question's keyword score of a page (0 when absent).
 * Returns { chosen, paths, added } (added = how many pages the app added).
 */
export function completePlan(parsed, cardsResult, { score = null } = {}) {
  if (!parsed || !parsed.ok) return parsed;
  const cardMap = cardsResult instanceof Map ? cardsResult : (cardsResult && cardsResult.cards instanceof Map ? cardsResult.cards : new Map());
  const scoreOf = typeof score === 'function' ? (p) => { try { return Number(score(p)) || 0; } catch { return 0; } } : () => 0;
  const chosen = parsed.chosen.map((c) => ({ path: c.path, why: c.why }));
  const have = new Set(chosen.map((c) => c.path));
  const isSourceCard = (c) => c && c.kind === 'S';
  const pageOf = new Map((cardsResult && Array.isArray(cardsResult.pages) ? cardsResult.pages : []).map((p) => [p.path, p.content]));
  const fold = (t) => String(t || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // Does a source NAME the page's subject in its own words (its text with
  // every [[link]] taken out — a card turns links into words, so not the
  // card)? A source that only LINKS a subject is weaker evidence than one that
  // writes about it.
  const plainOf = new Map();
  const names = (c, title) => {
    const t = fold(title).trim();
    if (t.length < 3) return false;
    if (Array.isArray(c.authors) && c.authors.some((a) => fold(a).trim() === t)) return true;   // "by A and B" on its card
    if (!plainOf.has(c.path)) plainOf.set(c.path, fold((pageOf.get(c.path) || '').replace(/\[\[[^\]\n]*\]\]/g, ' ')));
    return plainOf.get(c.path).includes(t);
  };
  const rank = (paths, title = null) => paths.map((p) => cardMap.get(p)).filter((c) => isSourceCard(c) && !have.has(c.path))
    .map((c) => ({ c, s: scoreOf(c.path) + (title && names(c, title) ? PLAN_NAMES_BONUS : 0) }))
    .sort((a, b) => b.s - a.s || (a.c.sortKey !== b.c.sortKey ? (a.c.sortKey < b.c.sortKey ? 1 : -1) : (a.c.path < b.c.path ? -1 : 1)));
  const sourceCount = [...cardMap.values()].filter(isSourceCard).length;
  const hubAt = Math.max(PLAN_HUB_SOURCES, Math.floor(sourceCount * PLAN_HUB_SHARE));
  let added = 0;
  // 1. backlinks of the opened E / C pages, round robin. A HUB (linked by more
  // than hubAt sources — the author's own page linked 75 of 81 measured articles) adds
  // only the sources the question's words or the subject's name pick out.
  const queues = chosen.map((c) => cardMap.get(c.path)).filter((c) => c && (c.kind === 'E' || c.kind === 'C'))
    .map((c) => {
      const from = Array.isArray(c.linkedFrom) ? c.linkedFrom : [];
      const ranked = rank(from, c.title);
      return { title: c.title, list: (from.length > hubAt ? ranked.filter((x) => x.s > 0) : ranked).map((x) => x.c) };
    });
  while (chosen.length < PLAN_MAX_PICKS && added < PLAN_MAX_ADDED && queues.some((q) => q.list.length)) {
    for (const q of queues) {
      if (chosen.length >= PLAN_MAX_PICKS || added >= PLAN_MAX_ADDED) break;
      while (q.list.length && have.has(q.list[0].path)) q.list.shift();
      const c = q.list.shift();
      if (!c) continue;
      chosen.push({ path: c.path, why: LINKED_WHY(q.title) }); have.add(c.path); added++;
    }
  }
  // 2. a plan of saved chats only
  const picked = chosen.map((c) => cardMap.get(c.path)).filter(Boolean);
  if (picked.length && picked.every((c) => c.kind === 'chat')) {
    for (const ch of picked) {
      const page = cardsResult && Array.isArray(cardsResult.pages) ? cardsResult.pages.find((p) => p.path === ch.path) : null;
      const linked = page ? [...page.content.matchAll(/\[\[(summaries\/[^\]|#\n]+?)(?:[|#][^\]]*)?\]\]/g)].map((m) => `${m[1].trim()}.md`) : [];
      for (const { c } of rank(linked)) {
        if (chosen.length >= PLAN_MAX_PICKS || added >= PLAN_MAX_ADDED) break;
        if (have.has(c.path)) continue;
        chosen.push({ path: c.path, why: CHAT_SOURCE_WHY(ch.title) }); have.add(c.path); added++;
      }
    }
  }
  // 3. by date: the code orders
  let ordered = chosen;
  if (parsed.by === 'date') {
    const dated = chosen.filter((c) => { const k = cardMap.get(c.path); return k && (k.kind === 'S' || k.kind === 'chat') && k.sortKey; });
    const rest = chosen.filter((c) => !dated.includes(c));
    const key = (c) => cardMap.get(c.path).sortKey;
    ordered = [...dated.slice().sort((a, b) => (key(a) !== key(b) ? (key(a) < key(b) ? 1 : -1) : (a.path < b.path ? -1 : 1))), ...rest];
  }
  const addedSet = new Set(chosen.slice(parsed.chosen.length).map((c) => c.path));
  const extraPaths = pathsOf(chosen.slice(parsed.chosen.length), cardMap).filter((p) => addedSet.has(p) || !pathsOf(parsed.chosen, cardMap).includes(p));
  return { ...parsed, chosen: ordered, paths: pathsOf(ordered, cardMap), added, extraPaths };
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
export function fitPlanned(pages, paths, queryText, { contentBudget = SMALL_WIKI_CONTENT_CHARS, maxPages = SMALL_WIKI_MAX_PAGES, extra = null } = {}) {
  const byPath = new Map();
  for (const p of Array.isArray(pages) ? pages : []) {
    if (p && typeof p.path === 'string' && typeof p.content === 'string') byPath.set(p.path.split('\\').join('/'), p.content);
  }
  // THE APP'S ADDITIONS READ SECOND (fix round R): `extra` = the pages
  // completePlan added (and their key facts). They never take room from the
  // planner's own picks — measured: an entity's 16 linked articles cut the one
  // page that held a fact question's figures to a third. The planner's pages
  // share the budget less a reserve for the additions (at most
  // PLAN_EXTRA_SHARE_MAX of it, never more than they need); the additions share
  // what the planner's pages leave. An addition with no room is simply not read
  // (never "notable": the planner did not ask for it). No extras → exactly the
  // fit before.
  const isExtra = (p) => extra instanceof Set && extra.has(p);
  const notSent = [];
  const extraNotSent = [];
  const items = [];
  const seen = new Set();
  const wanted = [];
  for (const p of Array.isArray(paths) ? paths : []) {
    if (typeof p !== 'string' || seen.has(p)) continue;
    seen.add(p);
    if (!byPath.has(p)) { (isExtra(p) ? extraNotSent : notSent).push(p); continue; }
    wanted.push(p);
  }
  // the 50-page cap: the planner's pages first
  const primaryWanted = wanted.filter((p) => !isExtra(p));
  const keep = new Set(primaryWanted.slice(0, maxPages));
  for (const p of primaryWanted.slice(maxPages)) notSent.push(p);
  for (const p of wanted.filter(isExtra)) { if (keep.size < maxPages) keep.add(p); else extraNotSent.push(p); }
  for (const p of wanted) if (keep.has(p)) items.push({ path: p, content: byPath.get(p), oh: p.length + 30, extra: isExtra(p) });
  // The overhead of every page first; a page whose overhead does not fit is not sent (an addition first, then from the end).
  while (items.length && items.reduce((a, i) => a + i.oh, 0) > contentBudget) {
    let k = -1;
    for (let j = items.length - 1; j >= 0; j--) if (items[j].extra) { k = j; break; }
    if (k < 0) k = items.length - 1;
    const [gone] = items.splice(k, 1);
    if (gone.extra) extraNotSent.unshift(gone.path); else notSent.unshift(gone.path);
  }
  // Water-filling, the planner's pages first.
  const waterFill = (list, room, alloc) => {
    let left = room;
    let open = list.slice();
    while (open.length) {
      const share = Math.floor(left / open.length);
      const small = open.filter((i) => i.content.length <= share);
      if (!small.length) { for (const i of open) alloc.set(i.path, share); left -= share * open.length; break; }
      for (const i of small) { alloc.set(i.path, i.content.length); left -= i.content.length; }
      open = open.filter((i) => i.content.length > share);
    }
    return room - left;
  };
  const left = contentBudget - items.reduce((a, i) => a + i.oh, 0);
  const primaries = items.filter((i) => !i.extra);
  const extras = items.filter((i) => i.extra);
  const reserve = extras.length ? Math.min(Math.floor(left * PLAN_EXTRA_SHARE_MAX), extras.reduce((a, i) => a + i.content.length, 0)) : 0;
  const alloc = new Map();
  const usedByPrimaries = waterFill(primaries, left - reserve, alloc);
  if (extras.length) waterFill(extras, left - usedByPrimaries, alloc);
  const selected = [];
  const sentNot = [];
  for (const i of items) {
    const a = alloc.get(i.path);
    if (a >= i.content.length) { selected.push({ page: { path: i.path, content: i.content }, score: 0, priority: false }); continue; }
    if (a < PLAN_MIN_PART_CHARS) { (i.extra ? extraNotSent : sentNot).push(i.path); continue; }
    const d = digestPage(i.content, queryText, a);
    let text = d && typeof d.content === 'string' ? d.content : i.content;
    if (text.length > a) text = trimToLines(text, a);
    if (!text) { (i.extra ? extraNotSent : sentNot).push(i.path); continue; }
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
    extraNotSentPaths: extraNotSent,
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
