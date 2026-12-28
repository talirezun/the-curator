/**
 * src/brain/chat-plan.js — step 1 of Ask's "plan, then read" (2026-12-08): the
 * planner call's prompt, the strict reading of its reply, and step 2's fair-share
 * fit of the pages it chose. Pure (no file, no network); never writes stdout.
 * chat.js makes the call (generateText, the answer's own provider and model).
 *
 *   PLANNER_SYSTEM, PLAN_MAX_PICKS = 20, PLAN_MAX_TOKENS = 12288 (fix round R2; was 4096)
 *   buildPlannerPrompt(blocks, history, userMessage, today) → { prompt, cachePrefixChars }
 *   parsePlan(raw, shownIds, cards)
 *       → { ok: true, paths, chosen: [{ path, why }], by, dropped, capped }
 *       | { ok: false, failed: 'bad-reply' | 'empty', dropped, capped }
 *   completePlan(parsed, cards, { score, question }) → the same + { added, extraPaths }
 *       (fix round R2: a fact question reads ≤ 8 pages, a bridge ≤ 10 — focusOf)
 *   plannedPart(content, queryText, cap) / partNeed(content) — a page read in part (fix round R2)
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
 * plannedPart (title and opening, Key Facts, lines with figures or the question's
 * words, Key Takeaways; repeated lines and link lists left out — fix round R2), cut at a
 * line boundary when the digest is still over its share. Budgets unchanged:
 * 60,000 characters (path + 30 per page counted, as the greedy loop counts
 * them) and 50 pages.
 */
import { jsonrepair } from 'jsonrepair';
import { ANTHROPIC_CACHE_MIN_PREFIX_CHARS } from './llm.js';
import { SMALL_WIKI_CONTENT_CHARS, SMALL_WIKI_MAX_PAGES, newestFirst, gapLines, isGapAsk } from './chat-cards.js';
import { tokenize } from './chat-tokens.js';

export const PLAN_MAX_PICKS = 20;
/**
 * The planner call's output ceiling. Fix round R2: 4,096 → 12,288, measured —
 * a thinking model (gemini-3.7-flash) spent 3,932 hidden reasoning tokens of
 * the 4,096 and the plan fell back as "max-tokens". The reply itself is small
 * (≤ 20 ids with a short why, ≈ 500 tokens); the ceiling only stops a runaway
 * and is never what a call costs (output is billed as produced). 12,288 is the
 * answer's own smallest ceiling (concise), so a model that can answer can plan.
 */
export const PLAN_MAX_TOKENS = 12288;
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
export const PLAN_FAILURES = Object.freeze(['provider', 'gone', 'max-tokens', 'bad-reply', 'empty']);
// 'date' (fix round R3): the planner failed, and the code's date selection was read alone.
export const PLAN_HOWS = Object.freeze(['planner', 'fallback', 'small-wiki', 'date']);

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
- "Pages whose text names the question's rare words" lists pages whose TEXT holds the question's
  exact words (a version, a name, a number) even when their card does not show them: open them when
  the question is about those words (for "the latest …", the highest versions listed come first).
- What is missing, planned, coming next or not yet written: open the pages listed under "Pages that
  say what is planned …" that bear on the question (a saved chat that analysed the writing counts
  here), with the sources they name.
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
export function buildPlannerPrompt(blocks, history, userMessage, today, brainLabel = '') {
  // Before the first card and inside the stable prefix: without it a card title/fact from a marked or shared brain could steer page selection, and placing it outside stable would shift or break Anthropic's cache boundary.
  const stable = `${brainLabel}${PLAN_SOURCES_HEADER}\n${blocks && typeof blocks.stable === 'string' ? blocks.stable : ''}\n---\n`;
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
export function completePlan(parsed, cardsResult, { score = null, question = null } = {}) {
  if (!parsed || !parsed.ok) return parsed;
  const cardMap = cardsResult instanceof Map ? cardsResult : (cardsResult && cardsResult.cards instanceof Map ? cardsResult.cards : new Map());
  const scoreOf = typeof score === 'function' ? (p) => { try { return Number(score(p)) || 0; } catch { return 0; } } : () => 0;
  // A FOCUSED question (a fact, or how two things connect) reads at most
  // PLAN_FACT_MAX_PICKS / PLAN_BRIDGE_MAX_PICKS pages — the planner's first, then the app's additions (fix round R2).
  const focus = focusOf(question);
  const maxPicks = focus === 'fact' ? PLAN_FACT_MAX_PICKS : focus === 'bridge' ? PLAN_BRIDGE_MAX_PICKS : PLAN_MAX_PICKS;
  const base = parsed.chosen.slice(0, maxPicks);
  const chosen = base.map((c) => ({ path: c.path, why: c.why }));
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
  // A source that links MORE THAN ONE opened E/C page (how two things connect) ranks first (fix round R2).
  const openedLinks = chosen.map((c) => cardMap.get(c.path)).filter((c) => c && (c.kind === 'E' || c.kind === 'C'))
    .map((c) => new Set(Array.isArray(c.linkedFrom) ? c.linkedFrom : []));
  const linksMany = (p) => openedLinks.filter((set) => set.has(p)).length > 1;
  const rank = (paths, title = null) => paths.map((p) => cardMap.get(p)).filter((c) => isSourceCard(c) && !have.has(c.path))
    .map((c) => ({ c, s: scoreOf(c.path) + (title && names(c, title) ? PLAN_NAMES_BONUS : 0) + (linksMany(c.path) ? PLAN_NAMES_BONUS * 2 : 0) }))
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
  while (chosen.length < maxPicks && added < PLAN_MAX_ADDED && queues.some((q) => q.list.length)) {
    for (const q of queues) {
      if (chosen.length >= maxPicks || added >= PLAN_MAX_ADDED) break;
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
        if (chosen.length >= maxPicks || added >= PLAN_MAX_ADDED) break;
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
  const addedSet = new Set(chosen.slice(base.length).map((c) => c.path));
  const extraPaths = pathsOf(chosen.slice(base.length), cardMap).filter((p) => addedSet.has(p) || !pathsOf(base, cardMap).includes(p));
  return { ...parsed, chosen: ordered, paths: pathsOf(ordered, cardMap), added, extraPaths,
    ...(base.length < parsed.chosen.length ? { capped: (parsed.capped || 0) + parsed.chosen.length - base.length } : {}) };
}

// ── THE FLOOR (fix round R3, owner decision 2026-12-08) ──────────────────
// MEASURED (run 3): "across my articles" questions planned ONE page — the saved
// chat that once analysed the writing — and answered in two sentences (S2,
// G2); a theme question planned 5 pages for 7 must-haves (S1). A plan for a
// synthesis, theme or gap question is never one page or saved chats only: the
// code adds the strongest sources by the cards' ranking (a gap question's
// forward-looking sources first, then the question's keyword score, then the
// newest own date) up to PLAN_FLOOR_SOURCES sources. Added as the plan's own
// pages (they are its substance), each with its why.
export const PLAN_FLOOR_SOURCES = 6;
const FLOOR_WIDE_RE = /\b(?:across|themes?|threads?|timeline|history|over the (?:year|years)|agree\w*|disagree\w*|differ\w*|consisten\w*|contradict\w*|conflict\w*|compare\w*|versus)\b/i;
export const FLOOR_WHY = 'added: one of the strongest sources for this question';
const FLOOR_ASK_RE = /\b(?:thinking|position|positions|views?|ideas?|chang\w*|evolv\w*|shift\w*|themes?|threads?|patterns?|overall|summar\w*|across|over\s+time|over\s+the\s+year|what\s+do\s+i\s+(?:think|believe|argue))\b/i;
/** A synthesis, theme or gap question (never a fact or a bridge question). */
export function isFloorAsk(question) {
  const q = typeof question === 'string' ? question : '';
  if (!q || focusOf(q) !== null) return false;
  // not FOCUS_WIDE_RE whole: "latest", "every", "list" ask for a set the planner or the code's date selection
  // chooses (measured: "the latest <family> models I mention" is a fact question answered by one page)
  return FLOOR_WIDE_RE.test(q) || isGapAsk(q) || FLOOR_ASK_RE.test(q);
}
/** completePlan's result with the floor applied (see above); `floor` = how many sources it added. */
export function floorPlan(parsed, cardsResult, { score = null, question = null } = {}) {
  if (!parsed || !parsed.ok || !isFloorAsk(question)) return parsed;
  const cardMap = cardsResult instanceof Map ? cardsResult : (cardsResult && cardsResult.cards instanceof Map ? cardsResult.cards : new Map());
  const picked = parsed.chosen.map((c) => cardMap.get(c.path)).filter(Boolean);
  const sources = picked.filter((c) => c.kind === 'S').length;
  if (parsed.chosen.length > 1 && sources > 0) return parsed;
  const scoreOf = typeof score === 'function' ? (p) => { try { return Number(score(p)) || 0; } catch { return 0; } } : () => 0;
  const have = new Set(parsed.chosen.map((c) => c.path));
  const gapFirst = isGapAsk(question) ? gapLines(cardsResult).map((g) => g.card).filter((c) => c.kind === 'S') : [];
  const ranked = [...cardMap.values()].filter((c) => c.kind === 'S' && !/\bdraft\b|\bnot\s+posted\b/i.test(c.title || ''))
    .map((c) => ({ c, s: scoreOf(c.path) })).sort((a, b) => b.s - a.s || newestFirst(a.c, b.c)).map((x) => x.c);
  const chosen = parsed.chosen.slice();
  let n = sources;
  let added = 0;
  for (const c of [...gapFirst, ...ranked]) {
    if (n >= PLAN_FLOOR_SOURCES || chosen.length >= PLAN_MAX_PICKS) break;
    if (have.has(c.path)) continue;
    chosen.push({ path: c.path, why: FLOOR_WHY }); have.add(c.path); n++; added++;
  }
  if (!added) return parsed;
  return { ...parsed, chosen, paths: pathsOf(chosen, cardMap), floor: added };
}

// ── THE CODE'S DATE SELECTION IN THE PLAN (fix round R3) ─────────────────
/** The why of a source the code selected by date. */
export const DATE_WHY = (ask) => (ask && ask.kind === 'month' ? `chosen by the app: dated ${ask.month}`
  : ask && ask.kind === 'year' ? `chosen by the app: dated ${ask.year}` : 'chosen by the app: among the newest by its own date').slice(0, PLAN_WHY_MAX_CHARS);
/**
 * The plan with the code's date selection (chat-date-select.js selectByDate)
 * FIRST and in the code's order — always sent, never removable — then the
 * planner's pages (completed) as context, at most PLAN_MAX_PICKS in all. With
 * no usable planner reply (`parsed` null), the selection alone. `by` is 'date';
 * `dateSelected` records what the code chose. The app's additions stay extras
 * unless the code selected them.
 */
export function withDateSelection(parsed, cardsResult, sel, ask) {
  const cardMap = cardsResult instanceof Map ? cardsResult : (cardsResult && cardsResult.cards instanceof Map ? cardsResult.cards : new Map());
  const paths = sel && Array.isArray(sel.paths) ? sel.paths.filter((p) => cardMap.has(p)) : [];
  const base = parsed && parsed.ok ? parsed : null;
  if (!paths.length && !base) return parsed;
  const sset = new Set(paths);
  const selected = paths.map((p) => ({ path: p, why: DATE_WHY(ask) }));
  const context = (base ? base.chosen : []).filter((c) => !sset.has(c.path)).slice(0, Math.max(0, PLAN_MAX_PICKS - selected.length));
  const chosen = [...selected, ...context];
  const selPaths = new Set(pathsOf(selected, cardMap));
  const dateSelected = {
    kind: ask.kind, order: ask.order === 'oldest' ? 'oldest' : 'newest',
    ...(ask.kind === 'latest' ? { n: ask.n } : ask.kind === 'month' ? { month: ask.month } : { year: ask.year }),
    paths: paths.slice(), total: sel.total, capped: sel.capped,
    ...(typeof ask.topic === 'string' && ask.topic ? { topic: ask.topic } : {}),
    ...(sel && sel.topicMissed ? { topicMissed: true } : {}),
  };
  return {
    ...(base || { dropped: 0, capped: 0, added: 0 }),
    ok: true, chosen, paths: pathsOf(chosen, cardMap), by: 'date',
    extraPaths: (base && Array.isArray(base.extraPaths) ? base.extraPaths : []).filter((p) => !selPaths.has(p)),
    dateSelected,
  };
}

// ── "THE LATEST <FAMILY>": THE PAGES THAT NAME THE HIGHEST VERSIONS (fix round R4) ──
// MEASURED (run 4, N2): the two pages naming the 5.5 generation and Fable 5.2
// were read as app additions among 30 pages. For a "latest <family>" question
// the code (chat-cards.js familyVersions) knows which pages name each member's
// highest version: they become the plan's FIRST pages (its own, never an
// addition read second), at most PLAN_FAMILY_PAGES_MAX, the plan held at
// PLAN_MAX_PICKS (the app's own additions leave first, then the last picks).
export const PLAN_FAMILY_PAGES_MAX = 3;
export const FAMILY_WHY = (family, row) => `added: names ${family} ${row.name} ${row.v}, the highest ${row.name} version in the notes`.slice(0, PLAN_WHY_MAX_CHARS);
export function withFamilyPages(parsed, cardsResult, families) {
  if (!parsed || !parsed.ok || !Array.isArray(families) || !families.length) return parsed;
  const cardMap = cardsResult && cardsResult.cards instanceof Map ? cardsResult.cards : new Map();
  const folded = cardsResult && cardsResult.foldedInto instanceof Map ? cardsResult.foldedInto : new Map();
  const want = [];
  for (const f of families) for (const row of f.rows || []) for (const p of row.paths || []) {
    const cp = cardMap.has(p) ? p : folded.get(p);
    if (cp && cardMap.has(cp) && !want.some((w) => w.path === cp)) want.push({ path: cp, why: FAMILY_WHY(f.family, row) });
  }
  const mine = want.slice(0, PLAN_FAMILY_PAGES_MAX);
  if (!mine.length) return parsed;
  const minePaths = new Set(mine.map((w) => w.path));
  let chosen = [...mine, ...parsed.chosen.filter((c) => !minePaths.has(c.path))];
  while (chosen.length > PLAN_MAX_PICKS) {
    let k = -1;
    for (let j = chosen.length - 1; j >= mine.length; j--) if (/^added: a source /.test(chosen[j].why || '')) { k = j; break; }
    chosen.splice(k < 0 ? chosen.length - 1 : k, 1);
  }
  const paths = pathsOf(chosen, cardMap);
  const own = new Set(pathsOf(mine, cardMap));
  const extraPaths = (Array.isArray(parsed.extraPaths) ? parsed.extraPaths : []).filter((p) => !own.has(p) && paths.includes(p));
  return { ...parsed, chosen, paths, extraPaths, family: mine.length };
}

/** At most this many pages for a fact question, and for how two things connect — fix round R2 (measured on run 2's real picks: 8 cut a bridge's one example page, 10 kept it). */
export const PLAN_FACT_MAX_PICKS = 8;
export const PLAN_BRIDGE_MAX_PICKS = 10;
const FOCUS_FACT_RE = /\b(?:how (?:many|much|long|fast|big|often|large)|statistics?|stats|figures?|costs?|prices?|numbers?)\b/i;
const FOCUS_BRIDGE_RE = /\b(?:connects?|connected|connection|links?|linked|relates?|related|relation(?:ship)?|between)\b/i;
const FOCUS_WIDE_RE = /\b(?:every|everything|all|list|series|each|latest|newest|oldest|across|themes?|threads?|timeline|whole|history|over the (?:year|years)|agree\w*|disagree\w*|differ\w*|consisten\w*|contradict\w*|conflict\w*|compare\w*|versus)\b/i;
/**
 * 'fact' | 'bridge' | null. MEASURED (run 2): 20–34 pages shared 60 KB at
 * ~2 KB each and a question that needed 4–6 pages lost its specifics ("which
 * concepts link A to B" read 22 pages and answered with a bare list). A
 * question that asks for every / all / a list / a series / across / the
 * latest — or whether sources agree (it needs every page that states the figure) — is never focused.
 */
export function focusOf(question) {
  const q = typeof question === 'string' ? question : '';
  if (!q || FOCUS_WIDE_RE.test(q)) return null;
  if (FOCUS_FACT_RE.test(q)) return 'fact';
  if (FOCUS_BRIDGE_RE.test(q)) return 'bridge';
  return null;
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

// ── A PAGE READ IN PART (fix round R2) ────────────────────────────────────
// MEASURED (run 2, S3): a 18.6 KB case study read at ~2 KB was its title, seven
// near-identical takeaways ("Documentation served as the control plane" is on
// that page ten times) and its 400-character "Entities Mentioned" link list —
// and none of its figures. A planned page read in part now keeps, in this
// order: its title and opening (≤ PLAN_PART_LEAD_CHARS), its `## Key Facts`,
// the lines with figures or the question's words, its Key Takeaways, then the
// rest; a line that repeats one already kept (most of its words the same) is
// left out, and a list of links (Entities Mentioned, Concepts …, Related,
// Sources) is never read in part — the cards already name them. Rendered in
// page order with "…" at each gap. Only a planned part: the keyword path's
// digestPage is unchanged.
export const PLAN_PART_LEAD_CHARS = 600;
/** A page's NEED: its title, opening and Key Facts, at most this — what its share is never cut below while the budget allows. */
export const PLAN_PART_NEED_MAX = 4000;
const PART_DUP_JACCARD = 0.6;
/** A line whose words are mostly in lines already kept is a paraphrase: left out below this share of new words. */
const PART_MIN_NOVELTY = 0.5;
const PART_LINK_SECTION_RE = /^#{2,6}\s+(?:Entities Mentioned|Concepts(?: Introduced| Referenced| Mentioned)?(?: or Referenced)?|Related(?: Pages| Concepts| Entities)?|Sources|See Also|Backlinks|Links|Tags)\b/i;
const PART_HEADING_RE = /^#{1,6}\s/;
const PART_FENCE_RE = /^\s*(?:```|~~~)/;
const PART_ITEM_RE = /^\s*(?:[-*+]|\d{1,3}[.)])\s+/;
const LINK_ONLY_RE = /^\s*(?:[-*+]\s*)?(?:\[\[[^\]]+\]\]|[a-z0-9][a-z0-9._-]*)\s*(?:—.*)?$/;

function partUnits(lines) {
  const units = [];
  let cur = null; let fence = false;
  const flush = () => { if (cur) units.push(cur.join('\n')); cur = null; };
  for (const line of lines) {
    if (fence) { cur.push(line); if (PART_FENCE_RE.test(line)) { fence = false; flush(); } continue; }
    if (PART_FENCE_RE.test(line)) { flush(); cur = [line]; fence = true; continue; }
    if (!line.trim()) { flush(); continue; }
    if (!cur || PART_ITEM_RE.test(line) || (PART_ITEM_RE.test(cur[0]) && !/^\s+\S/.test(line))) { flush(); cur = [line]; } else cur.push(line);
  }
  flush();
  return units;
}

/** The planned part of a long page within `cap` chars ({ content, omittedSections }), or null when the page fits. */
export function plannedPart(content, queryText, cap) {
  if (typeof content !== 'string' || content.length <= cap) return null;
  let body = content;
  const fm = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(body);
  if (fm) body = body.slice(fm[0].length);
  const sections = [{ heading: null, lines: [] }];
  let fence = false;
  for (const line of body.split('\n')) {
    if (PART_FENCE_RE.test(line)) fence = !fence;
    if (!fence && /^#{2,6}\s/.test(line)) sections.push({ heading: line, lines: [] });
    else sections[sections.length - 1].lines.push(line);
  }
  const q = new Set(tokenize(String(queryText || '')));
  const all = [];
  sections.forEach((sec, si) => {
    const units = partUnits(sec.lines);
    sec.links = (sec.heading && PART_LINK_SECTION_RE.test(sec.heading)) || (units.length > 0 && units.filter((u) => LINK_ONLY_RE.test(u)).length >= units.length * 0.6);
    sec.kind = !sec.heading ? 'lead' : /^#{2,6}\s+Key Facts\b/i.test(sec.heading) ? 'facts' : /^#{2,6}\s+Key Takeaways\b/i.test(sec.heading) ? 'takeaways' : 'body';
    sec.units = units.map((text, k) => ({ text, si, k, id: all.length + k, tok: new Set(tokenize(text)) }));
    all.push(...sec.units);
  });
  // the opening: the first lines before any section, up to PLAN_PART_LEAD_CHARS (the title aside)
  const leadIds = new Set();
  let leadChars = 0;
  for (const u of sections[0].units) {
    if (PART_HEADING_RE.test(u.text)) continue;
    if (leadChars > 0 && leadChars + u.text.length > PLAN_PART_LEAD_CHARS) break;
    leadIds.add(u.id); leadChars += u.text.length;
  }
  const rankOf = (u) => {
    const sec = sections[u.si];
    if (sec.links) return -1;
    if (sec.kind === 'lead' && PART_HEADING_RE.test(u.text)) return 5e6;     // the title
    let m = 0; for (const t of u.tok) if (q.has(t)) m++;
    const fig = /\d/.test(u.text) ? 1 : 0;
    if (sec.kind === 'facts') return 4e6 - u.id;
    if (leadIds.has(u.id)) return 3e6 - u.id;
    if (fig || m) return 2e6 + m * 10 + fig * 5 - u.id / 1e6;
    if (sec.kind === 'takeaways') return 1e6 - u.id;
    return -u.id / 1e6;
  };
  const order = all.filter((u) => rankOf(u) >= -0.5 && !(sections[u.si].links)).sort((a, b) => rankOf(b) - rankOf(a) || a.id - b.id);
  const kept = [];
  let used = 0;
  // a paraphrase of what is already kept ("over 400 agents in eight weeks" said four ways) adds little:
  // the share of its words not yet in any kept line
  const seenTok = new Set();
  const novelty = (u) => { let n = 0; for (const t of u.tok) if (!seenTok.has(t)) n++; return n / u.tok.size; };
  const similar = (a, b) => { let i = 0; for (const t of a.tok) if (b.tok.has(t)) i++; const u = a.tok.size + b.tok.size - i; return u > 0 && i / u >= PART_DUP_JACCARD; };
  let firstSkipped = null;
  for (const u of order) {
    const sec = sections[u.si];
    // Key Facts are never thinned (a list of figures in one template is not a repeat); elsewhere a
    // repeat or a paraphrase is left out — unless it carries a number not yet kept
    const newNumber = [...u.tok].some((t) => /\d/.test(t) && !seenTok.has(t));
    if (sec.kind !== 'facts' && !newNumber && u.tok.size >= 4 && (kept.some((k) => k.tok.size >= 4 && similar(u, k)) || novelty(u) < PART_MIN_NOVELTY)) continue;
    const costU = u.text.length + 3 + (sec.heading && !kept.some((k) => k.si === u.si) ? sec.heading.length + 2 : 0);
    if (used + costU > cap) { if (!firstSkipped && !/^\s*(?:```|~~~)/.test(u.text)) firstSkipped = u; continue; }
    kept.push(u); used += costU;
    for (const t of u.tok) seenTok.add(t);
  }
  // the room left goes to the best unit that did not fit whole, cut at a word ("…")
  if (firstSkipped) {
    const sec = sections[firstSkipped.si];
    const room = cap - used - 3 - 2 - (sec.heading && !kept.some((k) => k.si === firstSkipped.si) ? sec.heading.length + 2 : 0) - 8;
    if (room >= PLAN_MIN_PART_CHARS) {
      const cut = firstSkipped.text.slice(0, room).replace(/\s+\S*$/, '');
      if (cut.length >= PLAN_MIN_PART_CHARS / 2) { kept.push({ ...firstSkipped, text: cut + ' …' }); used += cut.length + 5; }
    }
  }
  const keep = new Map(kept.map((u) => [u.id, u.text]));
  const out = [];
  const omitted = [];
  let gap = false;
  for (const sec of sections) {
    const ks = sec.units.filter((u) => keep.has(u.id));
    if (!ks.length) { if (sec.heading) omitted.push(sec.heading.replace(/^#+\s+/, '').trim().slice(0, 80)); if (sec.units.length || sec.heading) gap = true; continue; }
    if (gap && out.length) out.push('…');
    gap = false;
    if (sec.heading) out.push('', sec.heading);
    let prev = -1;
    for (const u of ks) { if (u.k !== prev + 1 && prev !== -1) out.push('…'); else if (u.k !== 0 && prev === -1 && sec.heading) out.push('…'); out.push(keep.get(u.id)); prev = u.k; }
    if (prev < sec.units.length - 1) gap = true;
  }
  if (gap) out.push('…');
  while (out.length && out[0] === '') out.shift();
  let text = out.join('\n');
  if (text.length > cap) text = trimToLines(text, cap);
  return { content: text, omittedSections: omitted };
}

/** What a page needs of its share: title + opening + Key Facts (≤ PLAN_PART_NEED_MAX), or the whole page when shorter. */
export function partNeed(content) {
  if (typeof content !== 'string') return 0;
  if (content.length <= PLAN_PART_NEED_MAX) return content.length;
  const body = content.replace(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '');
  const kf = /^##[ \t]+Key Facts[ \t]*$/m.exec(body);
  let need = Math.min(PLAN_PART_LEAD_CHARS, body.length);
  if (kf) { const rest = body.slice(kf.index); const end = rest.slice(3).search(/\n##\s/); need += end < 0 ? rest.length : end + 3; }
  return Math.min(PLAN_PART_NEED_MAX, Math.max(need, 0));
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
  // Water-filling, the planner's pages first. Fix round R2: in two rounds —
  // first every page up to its NEED (title, opening, Key Facts: partNeed) but
  // never past an equal share, then what is left up to each page's length — so
  // a long page never takes the room a key-facts page needs for its figures
  // (measured: 28 pages at ~2 KB each lost the figures).
  const waterFill = (list, room, alloc, sizeOf = (i) => i.content.length) => {
    let left = room;
    let open = list.filter((i) => sizeOf(i) > 0);
    while (open.length) {
      const share = Math.floor(left / open.length);
      const small = open.filter((i) => sizeOf(i) <= share);
      if (!small.length) { for (const i of open) alloc.set(i.path, (alloc.get(i.path) || 0) + share); left -= share * open.length; break; }
      for (const i of small) { const sz = sizeOf(i); alloc.set(i.path, (alloc.get(i.path) || 0) + sz); left -= sz; }
      open = open.filter((i) => sizeOf(i) > share);
    }
    return room - left;
  };
  const twoRounds = (list, room, alloc) => {
    const fair = list.length ? Math.floor(room / list.length) : 0;
    const first = waterFill(list, room, alloc, (i) => partNeed(i.content));
    const second = waterFill(list, room - first, alloc, (i) => i.content.length - (alloc.get(i.path) || 0));
    return first + second;
  };
  const left = contentBudget - items.reduce((a, i) => a + i.oh, 0);
  const primaries = items.filter((i) => !i.extra);
  const extras = items.filter((i) => i.extra);
  const reserve = extras.length ? Math.min(Math.floor(left * PLAN_EXTRA_SHARE_MAX), extras.reduce((a, i) => a + i.content.length, 0)) : 0;
  const alloc = new Map();
  const usedByPrimaries = twoRounds(primaries, left - reserve, alloc);
  if (extras.length) twoRounds(extras, left - usedByPrimaries, alloc);
  const selected = [];
  const sentNot = [];
  for (const i of items) {
    const a = alloc.get(i.path);
    if (a >= i.content.length) { selected.push({ page: { path: i.path, content: i.content }, score: 0, priority: false }); continue; }
    if (a < PLAN_MIN_PART_CHARS) { (i.extra ? extraNotSent : sentNot).push(i.path); continue; }
    const d = plannedPart(i.content, queryText, a);
    let text = d && typeof d.content === 'string' ? d.content : i.content;
    if (text.length > a) text = trimToLines(text, a);
    if (!text) { (i.extra ? extraNotSent : sentNot).push(i.path); continue; }
    selected.push({ page: { path: i.path, content: text }, score: 0, priority: false,
      digest: { fullChars: i.content.length, omittedSections: d && Array.isArray(d.omittedSections) ? d.omittedSections : [] } });
  }
  // A part shorter than its share (repeated lines left out) leaves room: one more pass gives it to the
  // pages read in part, each at most an equal piece of it — the budget is never exceeded (fix round R2).
  const slack = contentBudget - selected.reduce((a, e) => a + e.page.content.length + e.page.path.length + 30, 0);
  // only a part that its room limited (it used most of its share) can use more
  const parted = selected.filter((e) => e.digest && e.page.content.length >= 0.8 * (alloc.get(e.page.path) || 0));
  if (parted.length && slack >= parted.length * PLAN_MIN_PART_CHARS) {
    const more = Math.floor(slack / parted.length);
    for (const e of parted) {
      const full = byPath.get(e.page.path);
      const cap = e.page.content.length + more;
      const d = plannedPart(full, queryText, cap);
      let text = d && typeof d.content === 'string' ? d.content : full;
      if (text.length > cap) text = trimToLines(text, cap);
      if (text.length > e.page.content.length) {
        e.page = { path: e.page.path, content: text };
        e.digest = { fullChars: full.length, omittedSections: d && Array.isArray(d.omittedSections) ? d.omittedSections : [] };
        if (text === full) delete e.digest;
      }
    }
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
