/**
 * src/brain/chat-date-select.js — THE CODE PICKS THE DATES (fix round R3,
 * owner decision 2026-12-08: "code picks dates + smart planner").
 * PURE — no file, no network, no model; never writes stdout.
 *
 * WHY. Live run 3 (31 questions on the owner's 3,500-page domain): the card
 * order of "my latest five articles" was RIGHT — the five newest by their own
 * dates were the first five source cards, unchanged from run 2 — and the
 * Lite planner still left the fifth out on 3 of 3 runs and took an October
 * paper instead (its card "dated 2026-10" read as firmer than the fifth's
 * "no date of its own · added 30 Oct"). The order was the code's; the CHOICE
 * was the model's. Now, for a question about the person's own newest writing
 * or their writing in a month or a year, the code also CHOOSES: the top N
 * source cards by their own best date (cardSortKey: stated → dated from its
 * own text → the day it was ingested), their Key Facts companions with them.
 * Those pages are always sent; the planner may add context pages, never
 * remove one; the answer is told the code's order and dates.
 *
 *   dateAskOf(question) → null | { kind: 'latest', n, order, chats, drafts }
 *                              | { kind: 'month', month: 'YYYY-MM', order, chats, drafts }
 *                              | { kind: 'year', year: 'YYYY', order, chats, drafts }
 *       `today` (YYYY-MM-DD) places "in October" in the latest October on or
 *       before it. CAREFUL DETECTION: the question must ask for the person's
 *       OWN writing ("my articles", "I wrote", "did I publish") — the near
 *       misses of the retired recent intent (DATE_ASK_NEGATIVES in
 *       scripts/test-plan-r3.js, the audit's list included) never match.
 *   looseDateAskOf(question, today) → the same shape, for a question the
 *       PLANNER marked "by":"date" that the careful rules did not read: a time
 *       word (latest / newest / most recent / last N / a month / this year)
 *       is enough there, because the planner already judged it a date
 *       question. Null without one.
 *   selectByDate(cardsResult, ask) → { paths: [card paths, the code's order],
 *       total: how many sources matched, capped: matched − kept }
 *       Saved chats are left out unless the question names a chat or a
 *       conversation; a DRAFT / NOT POSTED source unless it names a draft.
 *       A card with no date at all (an agent wrote it and it states none)
 *       never enters a date selection.
 */
import { newestFirst } from './chat-cards.js';

export const DATE_SELECT_DEFAULT_N = 5;
export const DATE_SELECT_MAX = 20;

const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, few: 3, couple: 2 };
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_RE_SRC = '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)';

const TIME = '(?:latest|newest|most\\s+recent(?:ly\\s+(?:added|ingested|written|published))?|recent(?:ly\\s+(?:added|ingested|written|published))?|last|newly\\s+added)';
// The person's writing. A STRONG noun names a piece of writing and nothing else;
// a WEAK one (notes, papers, pages) doubles as an ordinary noun and counts only after "my / our".
const STRONG = '(?:articles?|essays?|posts?|pieces?(?:\\s+of\\s+writing)?|writing|writings|blog\\s+posts?|newsletters?|columns?|papers?\\s+i\\s+wrote)';
const NOUN = '(?:articles?|essays?|posts?|pieces?(?:\\s+of\\s+writing)?|writing|writings|blog\\s+posts?|newsletters?|columns?|notes?|papers?|summar(?:y|ies)|sources?|ingests?|uploads?)';
const COUNT = '(?:\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)';
const NOT_OF = '\\b(?!\\s+of\\b)';
const VERB = '(?:write|wrote|written|publish|published|post|posted|add|added|ingest|ingested|upload|uploaded|put\\s+out|release|released)';

// "my latest five articles", "my 3 most recent notes", "our newest posts"
const RE_OWN = new RegExp(`\\b(?:my|our)\\s+(?:${COUNT}\\s+)?${TIME}\\s+(?:${COUNT}\\s+)?${NOUN}${NOT_OF}`);
// "the last article I wrote", "the newest posts we published"
const RE_I_VERB = new RegExp(`\\b${TIME}\\s+(?:${COUNT}\\s+)?${NOUN}\\s+(?:(?:that|which)\\s+)?(?:i|we)\\s+(?:have\\s+|'ve\\s+|had\\s+)?${VERB}\\b`);
// "last 5 articles", "the 3 most recent essays" — a count with a STRONG noun
const RE_COUNT = new RegExp(`\\b${COUNT}\\s+${TIME}\\s+(?:(?:my|our)\\s+)?${STRONG}${NOT_OF}|\\b${TIME}\\s+${COUNT}\\s+${STRONG}${NOT_OF}`);
// "list / show / give me the latest articles" (a STRONG noun; the ask opens with the command)
const RE_COMMAND = new RegExp(`^(?:(?:can|could|would|will)\\s+you\\s+)?(?:please\\s+)?(?:list|show|give|get|fetch|find|check|which\\s+are|what\\s+are)\\b(?:\\s+[\\w']+){0,5}?\\s+${TIME}\\s+(?:${COUNT}\\s+)?${STRONG}${NOT_OF}`);
// "what did I write in October", "what have I published this year", "what did I post in November 2026"
const RE_DID_I_WHEN = new RegExp(`\\bwhat\\s+(?:did|have|had)\\s+(?:i|we)\\s+(?:been\\s+)?${VERB}\\b`);
// "my articles from October", "my writing in November", "articles I wrote in October", "October's articles"
// (a STRONG noun only: "what did my notes say in October" is a question about a topic, not a list)
const RE_OWN_NOUN = new RegExp(`\\b(?:my|our)\\s+(?:${COUNT}\\s+)?${STRONG}\\b|\\b${NOUN}\\s+(?:(?:that|which)\\s+)?(?:i|we)\\s+(?:have\\s+|'ve\\s+)?${VERB}\\b`);

const norm = (q) => String(q || '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();

/** N from the ask: the count beside the time word or the noun; a singular noun without one → 1; else 5. */
export function dateCountOf(q) {
  const lc = norm(q);
  const m = lc.match(new RegExp(`\\b${TIME}\\s+(${COUNT}|few|couple)\\b`))
    || lc.match(new RegExp(`\\b(${COUNT}|few|couple)\\s+(?:${TIME}\\s+)?(?:(?:my|the|our)\\s+)?${NOUN}\\b`));
  if (m) {
    const raw = m[1];
    const n = /^\d+$/.test(raw) ? Number(raw) : NUM_WORDS[raw];
    if (n >= 1) return Math.min(n, DATE_SELECT_MAX);
  }
  const noun = lc.match(new RegExp(`\\b${TIME}\\s+(${NOUN})\\b`));
  if (noun && !/s$|writings$|writing$/.test(noun[1]) && !/^(?:notes|papers)$/.test(noun[1])) return 1;
  return DATE_SELECT_DEFAULT_N;
}

/** 'YYYY-MM' for a month named in the ask (with a year, else the latest such month on or before today), or null. */
function monthOf(lc, today) {
  const re = new RegExp(`\\b(?:in|from|during|of|for|since)\\s+(?:the\\s+month\\s+of\\s+)?${MONTH_RE_SRC}\\b(?:\\s+(\\d{4}))?|\\b${MONTH_RE_SRC}(?:\\s+(\\d{4}))?'s\\b`);
  const m = lc.match(re);
  if (!m) return null;
  const name = m[1] || m[3];
  const yearText = m[2] || m[4];
  const idx = MONTHS.findIndex((x) => x.startsWith(name.slice(0, 3)));
  if (idx < 0) return null;
  const t = /^(\d{4})-(\d{2})/.exec(String(today || ''));
  let year = yearText ? Number(yearText) : (t ? Number(t[1]) : null);
  if (!year) return null;
  if (!yearText && t && idx + 1 > Number(t[2])) year -= 1;   // "in October" asked in March → last year's
  return `${year}-${String(idx + 1).padStart(2, '0')}`;
}
function yearOf(lc, today) {
  const t = /^(\d{4})/.exec(String(today || ''));
  if (/\bthis\s+year\b/.test(lc)) return t ? t[1] : null;
  if (/\blast\s+year\b/.test(lc)) return t ? String(Number(t[1]) - 1) : null;
  const m = lc.match(/\b(?:in|during|from|for|of)\s+(20\d{2}|19\d{2})\b/);
  return m ? m[1] : null;
}
const orderOf = (lc) => (/\b(?:oldest|earliest)\s+(?:first|to\s+(?:the\s+)?newest)\b|\bin\s+(?:the\s+)?order\s+(?:i|we)\s+(?:wrote|published)\b|\bchronological(?:ly)?\b/.test(lc) ? 'oldest' : 'newest');
const flagsOf = (lc) => ({ chats: /\b(?:chats?|conversations?|saved\s+answers?)\b/.test(lc), drafts: /\bdrafts?\b|\bunpublished\b|\bnot\s+posted\b/.test(lc) });

// FINAL AUDIT A3 (2026-12-08): a question with a TOPIC and a period ("What have I
// written about koji in October?", "Which of my essays mention zinc in 2024?")
// was read as the period's whole LIST — every October source, "never drop one".
// The topic is the words after about / mention / regarding / concerning / say
// about, up to the period; its selection is the period's sources whose text
// names every topic word, and the answer is told to answer from them.
const TOPIC_RE = /\b(?:about|regarding|concerning|mentions?|mentioned|mentioning|say\s+about|said\s+about|wrote\s+about|written\s+about)\s+(.+?)(?=\s+(?:in|during|from|for|this|last|since|over)\s+(?:the\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|this|last|\d{4})\b|\s+(?:this|last)\s+(?:year|month|week)\b|\s*[?.!,;]|$)/;
const TOPIC_STOP = new Set(['the', 'a', 'an', 'my', 'our', 'it', 'them', 'this', 'that', 'these', 'those', 'what', 'anything', 'something', 'things', 'stuff', 'articles', 'article', 'essays', 'essay', 'posts', 'post', 'notes', 'note', 'writing', 'pieces', 'piece', 'papers', 'paper', 'and', 'or', 'of', 'in', 'on', 'for', 'with', 'to', 'i', 'we', 'me', 'you']);
/** The topic words of a period ask (lower case, ≥ 3 letters), or null. */
export function topicOf(question) {
  const m = TOPIC_RE.exec(norm(question));
  if (!m) return null;
  // R3: a two-letter word the person wrote in capitals (AI, EU, UX) is a topic word — kept upper-case, matched case-sensitively as a whole word
  const caps = new Set((String(question || '').match(/(?<![A-Za-z0-9])[A-Z]{2}(?![A-Za-z0-9])/g) || []).map((w) => w.toLowerCase()));
  const words = m[1].split(/[^a-z0-9.+#-]+/).map((w) => w.replace(/^[.-]+|[.-]+$/g, '')).filter((w) => (w.length >= 3 || (w.length === 2 && caps.has(w))) && !TOPIC_STOP.has(w) && !/^\d{4}$/.test(w))
    .map((w) => (w.length === 2 ? w.toUpperCase() : w));
  return words.length ? words.slice(0, 4).join(' ') : null;
}

/** The careful reading (see the header). */
export function dateAskOf(question, today) {
  const lc = norm(question);
  if (!lc) return null;
  const own = RE_OWN.test(lc) || RE_I_VERB.test(lc) || RE_COUNT.test(lc) || RE_COMMAND.test(lc);
  const ownWriting = RE_DID_I_WHEN.test(lc) || RE_OWN_NOUN.test(lc);
  const month = monthOf(lc, today);
  const topic = topicOf(question);
  const withTopic = (o) => (topic ? { ...o, topic } : o);
  if (month && ownWriting) return withTopic({ kind: 'month', month, order: orderOf(lc), ...flagsOf(lc) });
  const year = yearOf(lc, today);
  if (year && ownWriting && !own) return withTopic({ kind: 'year', year, order: orderOf(lc), ...flagsOf(lc) });
  if (own) return { kind: 'latest', n: dateCountOf(lc), order: orderOf(lc), ...flagsOf(lc) };
  return null;
}

/** The loose reading, for a plan the PLANNER marked by date (see the header). */
export function looseDateAskOf(question, today) {
  const strict = dateAskOf(question, today);
  if (strict) return strict;
  const lc = norm(question);
  const month = monthOf(lc, today);
  const topic = topicOf(question);
  const withTopic = (o) => (topic ? { ...o, topic } : o);
  if (month) return withTopic({ kind: 'month', month, order: orderOf(lc), ...flagsOf(lc) });
  const year = yearOf(lc, today);
  if (year) return withTopic({ kind: 'year', year, order: orderOf(lc), ...flagsOf(lc) });
  if (new RegExp(`\\b${TIME}\\b`).test(lc)) return { kind: 'latest', n: dateCountOf(lc), order: orderOf(lc), ...flagsOf(lc) };
  return null;
}

// ── "THE LATEST <THING>" IS A TOPIC, NOT A DATE (fix round R4) ──────────
// MEASURED (run 4, N2): "What are the latest Claude models I mention in my
// notes?" — the planner said "by":"date", the loose reading took the bare
// "latest", and the code sent the five newest ARTICLES as "the list the person
// asked for"; a light answer then named Sonnet 5 / Opus 4.8. The newest MODELS,
// the newest VERSION of a tool, the latest RESEARCH on a subject are answered
// by topic (the rubric: "answered by topic, not by the latest articles"). A
// time word counts as a date ask only when it qualifies the person's WRITING:
// a writing noun right after it (at most two words between: "latest five
// articles", "newest AgentLink posts"), or "I / we" + a writing verb. chat.js
// asks it of the ask AND the whole message (an ask "List them from the newest"
// follows "my latest five articles"), and then neither date-selects nor keeps
// the planner's "by":"date"; looseDateAskOf itself is unchanged.
const WRITING_AFTER_TIME = new RegExp(`\\b${TIME}\\s+(?:${COUNT}\\s+)?(?:[\\w'-]+\\s+){0,2}?${NOUN}\\b`);
const I_WROTE = new RegExp(`\\b(?:i|we)\\s+(?:have\\s+|'ve\\s+|had\\s+)?${VERB}\\b`);
/** A question whose time word qualifies something other than the person's writing ("the latest Claude models", "the newest version of X"). */
export function isTopicLatestAsk(question) {
  const lc = norm(question);
  if (!lc || !new RegExp(`\\b${TIME}\\b`).test(lc)) return false;
  if (dateAskOf(lc, null)) return false;
  return !WRITING_AFTER_TIME.test(lc) && !I_WROTE.test(lc);
}

const DRAFT_RE = /\bdraft\b|\bnot\s+posted\b|\bunpublished\b/i;
/** The date a card is SELECTED by: its own date (stated, else from its text), else the day it was ingested,
 *  else — a page no log entry names (a brain built elsewhere) — its frontmatter's created/date day (chat-cards.js). */
export function selectDateOf(card) {
  if (!card) return null;
  const own = card.stated && card.stated.date ? card.stated.date : card.own && card.own.date ? card.own.date : null;
  if (own) return own;
  return card.added && (card.addedHow === 'ingest' || card.addedHow === 'created') ? card.added : null;
}

/** The code's selection (see the header). Pure; deterministic (ties by path, code units). */
export function selectByDate(cardsResult, ask) {
  const cards = cardsResult && cardsResult.cards instanceof Map ? cardsResult.cards : new Map();
  if (!ask) return { paths: [], total: 0, capped: 0 };
  let pool = [...cards.values()].filter((c) => (c.kind === 'S' || (ask.chats && c.kind === 'chat'))
    && (ask.drafts || !DRAFT_RE.test(c.title || ''))
    && typeof c.sortKey === 'string' && c.sortKey && selectDateOf(c));
  pool.sort(newestFirst);
  let hits;
  let topicMissed = false;
  // A3: a topic in a period — only the sources whose text (the page or its key facts) names every topic word
  if (ask.topic && ask.kind !== 'latest') {
    const words = String(ask.topic).split(' ').filter(Boolean).map((w) => {
      const e = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // an upper-case acronym: that exact case, a whole word; a word of up to 3 letters (after a final "s" is stripped): a whole word ("s" allowed); longer: a word start ("pricing" stays "pricing", "prices" → "price")
      if (/^[A-Z]{2}$/.test(w)) return new RegExp(`(?<![A-Za-z0-9])${e}s?(?![A-Za-z0-9])`);
      const stem = w.replace(/s$/, '');
      const es = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // a short stem: that whole word; when the person wrote a plural ("news", "arts") the plural itself, never the bare stem ("New")
      return stem.length <= 3 ? new RegExp(`(?<![a-z0-9])${es}${stem === w ? 's?' : 's'}(?![a-z0-9])`, 'i') : new RegExp(`(?<![a-z0-9])${es}`, 'i');
    });
    const textOf = new Map((cardsResult && Array.isArray(cardsResult.pages) ? cardsResult.pages : []).map((p) => [p.path, String(p.content || '')]));
    const names = (c) => { const t = [c.path, ...(c.supplements || [])].map((x) => textOf.get(x) || '').join('\n') + '\n' + (c.title || ''); return words.every((re) => re.test(t)); };
    const named = pool.filter(names);
    // R2: a topic that names nothing of a period that HAS sources is not "no source": the period's sources are the answer's material (said so)
    const inPeriod = (c) => (ask.kind === 'month' ? selectDateOf(c).slice(0, 7) === ask.month : selectDateOf(c).slice(0, 4) === ask.year);
    if (!named.some(inPeriod) && pool.some(inPeriod)) topicMissed = true; else pool = named;
  }
  if (ask.kind === 'month') hits = pool.filter((c) => selectDateOf(c).slice(0, 7) === ask.month);
  else if (ask.kind === 'year') hits = pool.filter((c) => selectDateOf(c).slice(0, 4) === ask.year);
  else hits = pool.slice(0, Math.max(1, Math.min(ask.n || DATE_SELECT_DEFAULT_N, DATE_SELECT_MAX)));
  const kept = hits.slice(0, DATE_SELECT_MAX);
  return { paths: kept.map((c) => c.path), total: hits.length, capped: hits.length - kept.length, ...(topicMissed ? { topicMissed: true } : {}) };
}
