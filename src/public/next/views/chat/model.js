// views/chat/model.js — what the Chat page SAYS, decided from plain data
// (phase 4 of the Simple/Pro redesign, CONTRACT-chat-v4, 2026-11-28).
//
// DOM-FREE and import-light: scripts/test-chat-page.js runs every function
// here in plain Node. views/chat.js gathers its state into these calls and
// views/chat/page.js draws the answers from the shared kit.
//
// ── THE PAGE (owner decision D6) ────────────────────────────────────────────
// Simple: the composer is the text box, the domain picker and Send, with ONE
// quiet line under it naming the model and what an answer typically costs.
// Pro adds the Project, Length and Model pickers, the per-answer internals
// and a "What was read" table. A Pro setting that is not at its default is
// STATED in the quiet line (D1), so Simple never runs on a setting it cannot
// see.

import { fmtCount } from '../../shared/format.js';
import { formatUsdTypical } from '../../shared/format-usd.js';
import { thinkingAllowance } from '../../shared/answer-price.js';

/** The answer lengths, in the Length picker's order, and their words. The
 *  stored values are the server's `responseStyle` names (unchanged). */
export const STYLE_ORDER = Object.freeze(['concise', 'balanced', 'comprehensive']);
export const STYLE_WORDS = Object.freeze({ concise: 'Short', balanced: 'Balanced', comprehensive: 'Long' });
export const DEFAULT_STYLE = 'balanced';

/**
 * A TYPICAL ANSWER, for the quiet line's "about $x–$y an answer" — never a bill.
 *
 * A RANGE, because one figure is wrong both ways (v4.5.0 audit M1). What an
 * answer sends grows with the wiki and the conversation. The prompt
 * (buildPrompt + the domain schema) as the v4.5.0 audit counted it:
 *
 *   wiki          first question   after 5 turns   after 10 turns
 *   6 pages       ~0.7k tokens     ~4.4k           ~8.1k
 *   23 pages      ~3.6–4.1k        ~7.3k           ~10.9k
 *   600 pages     ~18–21k          ~22k            ~26k   (budgets full)
 *
 * So the LOW end is a short answer on a small wiki (1,000 in, 300 out) and
 * the HIGH end a Balanced answer with the reading budgets full (22,000 in,
 * 800 out). These are stated assumptions, not a measurement of the user's
 * wiki. A model that thinks by default bills its hidden reasoning as output, so its
 * high end carries `thinkingAllowance(entry)` more (v4.22.0). Every answer then states what it really cost, priced at answer
 * time.
 */
export const TYPICAL_ANSWER_RANGE = Object.freeze({
  low: Object.freeze({ inputTokens: 1000, outputTokens: 300 }),
  high: Object.freeze({ inputTokens: 22000, outputTokens: 800 }),
});

/**
 * What a typical answer costs, as a range: `{ low, high }` in USD, 'free', or
 * null when the price is not published.
 *
 *   entry  the model's catalogue entry ({ free?, input, output, … })
 *   price  THE APP'S OWN PRICER for one answer's usage on that model
 *          (views/chat.js passes messageCostUsd: the client's mirror of
 *          llm.js priceUsageUsd, which prices a TIERED model at the tier its
 *          own prompt falls in). No rate is read off the entry here: a tiered
 *          model priced at a flat rate is the defect CLAUDE.md names.
 */
export function typicalAnswerRange(entry, price, plan) {
  // plan, then read: `plan` = { planned, provider } prices choosing the pages too
  if (plan && plan.planned === true) return twoStepAnswerRange(entry, price, plan);
  return oneStepAnswerRange(entry, price);
}
function oneStepAnswerRange(entry, price) {
  if (!entry || typeof entry !== 'object') return null;
  if (entry.free === true) return 'free';
  if (typeof price !== 'function') return null;
  const one = (u) => {
    const v = price({ inputTokens: u.inputTokens, outputTokens: u.outputTokens, cachedReadTokens: 0, cacheWriteTokens: 0 });
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
  };
  const low = one(TYPICAL_ANSWER_RANGE.low);
  const high = one({ ...TYPICAL_ANSWER_RANGE.high, outputTokens: TYPICAL_ANSWER_RANGE.high.outputTokens + thinkingAllowance(entry) });
  if (low === null || high === null) return null;
  return { low: Math.min(low, high), high: Math.max(low, high) };
}

/**
 * STEP 1 OF "PLAN, THEN READ" (2026-12-08, DESIGN §4): on a wiki too big to
 * read whole, an Ask first makes ONE AI call that chooses the pages to read
 * from a short card for each page, then a second call reads them and answers.
 * The button's price is both calls: each END of each step priced SEPARATELY
 * by the app's per-call tier-aware pricer (never added as tokens first — a
 * tiered model is priced per call), then the two ends summed.
 *
 *   low   a small card list, a short question           1,500 in · 150 out
 *   high  40,000 characters of cards + 6,000 of history 17,000 in · 2,500 out
 *         (on Anthropic the stable card block is WRITTEN to the cache at
 *         the 1.25x rate: 10,200 in + 6,800 cache write — `highCached`)
 * Fix round R3: step 1 runs on the PLANNING model (gemini-3.7-flash on Gemini,
 * claude-haiku-5-5 on Anthropic …, Settings › AI model), with its thinking
 * LIMITED (thinkingLevel low / no extended thinking). Output, high end: R2
 * measured an UNLIMITED thinking planner at ~4,500 output tokens; limited, the
 * reply (≤ 20 ids with a short why, ≈ 500 tokens) plus the Flash family's
 * measured 915–1,066 hidden reasoning tokens on a large JSON prompt is about
 * 1,600 — 2,500 is that with a margin. MEASURED 2026-12-22 on 240 limited planner
 * calls of gemini-3.7-flash: 238 reported no thoughts at all (total = prompt +
 * reply), two 156 and 385; the reply was 28 to 215 tokens. Where the planner is NOT
 * limited (OpenRouter gets no such parameter, `thinkingOff: false`, or no planning
 * model so the answer's model plans) the high end adds `thinkingAllowance`.
 * These are stated assumptions, not a measurement of the user's wiki.
 */
export const TYPICAL_PLAN_RANGE = Object.freeze({
  low: Object.freeze({ inputTokens: 1500, outputTokens: 150, cachedReadTokens: 0, cacheWriteTokens: 0 }),
  high: Object.freeze({ inputTokens: 17000, outputTokens: 2500, cachedReadTokens: 0, cacheWriteTokens: 0 }),
  highCached: Object.freeze({ inputTokens: 10200, outputTokens: 2500, cachedReadTokens: 0, cacheWriteTokens: 6800 }),
});

/**
 * What the NEXT Ask costs as a range. `planned` (the domain's `planned` flag
 * from /api/domains/stats: true = an unpinned ask makes two priced calls) →
 * choosing the pages + the answer; otherwise the one-call range, unchanged.
 * `provider` is the model's provider ('anthropic' prices the stable card
 * block at the cache-write rate).  { low, high } | 'free' | null.
 * Fix round R3: `planPrice` (with `planEntry`) prices step 1 on the PLANNING
 * model — the app's own tier-aware pricer for THAT model; absent (a server
 * without `planning`, or no planning model) step 1 is priced on the answer's
 * model, as before. A free planning model adds nothing.
 */
export function twoStepAnswerRange(entry, price, o) {
  const answer = oneStepAnswerRange(entry, price);
  if (!o || o.planned !== true) return answer;
  if (answer === null) return answer;
  const planPrice = typeof o.planPrice === 'function' ? o.planPrice : price;
  const planFree = typeof o.planPrice === 'function' ? !!(o.planEntry && o.planEntry.free === true) : answer === 'free';
  if (answer === 'free' && planFree) return 'free';
  const one = (u) => {
    if (planFree) return 0;
    const v = planPrice({ inputTokens: u.inputTokens, outputTokens: u.outputTokens, cachedReadTokens: u.cachedReadTokens, cacheWriteTokens: u.cacheWriteTokens });
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
  };
  const planLow = one(TYPICAL_PLAN_RANGE.low);
  const planner = typeof o.planPrice === 'function' ? o.planEntry : entry;
  const limited = typeof o.planPrice === 'function' && o.provider !== 'openrouter' && !(planner && planner.thinkingOff === false);
  const highOf = o.provider === 'anthropic' ? TYPICAL_PLAN_RANGE.highCached : TYPICAL_PLAN_RANGE.high;
  const planHigh = one({ ...highOf, outputTokens: highOf.outputTokens + (limited ? 0 : thinkingAllowance(planner)) });
  if (planLow === null || planHigh === null) return null;
  const aLow = answer === 'free' ? 0 : answer.low;
  const aHigh = answer === 'free' ? 0 : answer.high;
  const low = aLow + Math.min(planLow, planHigh);
  const high = aHigh + Math.max(planLow, planHigh);
  // `note` rides on the range so the button can say it prices two calls
  return { low: Math.min(low, high), high: Math.max(low, high), note: PLAN_WORDS.priceNote };
}

/** The words of "plan, then read" (one place, so the button, the thread and the drawer agree). */
export const PLAN_WORDS = Object.freeze({
  choosing: 'Choosing pages…',
  /** the Ask button's tooltip and accessible description when it prices two calls */
  priceNote: 'The price includes choosing the pages to read (one AI call) and then the answer (a second).',
  planCost: 'choosing pages',
  /** the quiet line under an answer on a LIGHT model (fix round R3; Simple and Pro) */
  lightLine: 'A stronger model answers more accurately — choose one for Ask',
  answerCost: 'answer',
});

/** "about $0.0005–$0.002 an answer" (one figure when both ends read alike). */
export function typicalRangeText(range) {
  if (range === 'free') return 'free';
  if (!range || typeof range !== 'object') return '';
  const lo = formatUsdTypical(range.low);
  const hi = formatUsdTypical(range.high);
  if (!lo || !hi) return '';
  return 'about ' + (lo === hi ? lo : lo + '–' + hi) + ' an answer';
}

/**
 * THE QUIET LINE under the composer, in plain words (body font, no tokens):
 *
 *   "Answers from your Articles pages · runs on Flash Lite 3.5 · about $0.0004–$0.009 an answer"
 *
 * plus every Pro setting that is not at its default, in words:
 *   · a model picked in Pro            → "runs on <model>, your pick"
 *   · an answer length other than Balanced → "answers Short" / "answers Long"
 *   · a project scope                  → "scoped to project <name>"
 *
 *   o.domainName   the domain the next answer reads
 *   o.modelLabel   the model the next answer runs on ('' when unknown)
 *   o.modelPicked  true when that model was picked (not the default)
 *   o.price        typicalAnswerRange(...) for that model: { low, high },
 *                  'free', or null (no published price: no figure is said)
 *   o.style        the answer length ('balanced' by default)
 *   o.project      the project the next answer is scoped to, or null
 *   o.noModel      true when no provider can answer (no key): says so
 */
export function quietLineText(o) {
  const x = o || {};
  const parts = [];
  parts.push('Answers from your ' + (x.domainName || 'domain') + ' pages');
  if (x.noModel) {
    parts.push(ADD_KEY_WORDS);
    return parts.join(' · ');
  }
  if (x.modelLabel) parts.push('runs on ' + x.modelLabel + (x.modelPicked ? ', your pick' : ''));
  const priceText = typicalRangeText(x.price);
  if (priceText) parts.push(priceText);
  const style = STYLE_ORDER.includes(x.style) ? x.style : DEFAULT_STYLE;
  if (style !== DEFAULT_STYLE) parts.push('answers ' + STYLE_WORDS[style]);
  if (typeof x.project === 'string' && x.project) parts.push('scoped to project ' + x.project);
  return parts.join(' · ');
}

/** No key yet: the words (and, on the page, the door to Setup). */
export const ADD_KEY_WORDS = 'add an API key to ask';

/** How the retrieval read the question — `read.intent` in words. */
export const ASKED_AS = Object.freeze({ enumerate: 'a list', decision: 'a decision', synthesis: 'an explanation', recent: 'newest first' });

/**
 * A part of a budget as a whole percent: never 0 for a non-zero part, never
 * "100%" for a part over the budget or under it (audit minor 2: "12,043 …
 * 100% of 12,000"). Only an exact fit reads 100%.
 */
export function budgetPercent(part, budget) {
  if (!(typeof part === 'number' && part >= 0) || !(typeof budget === 'number' && budget > 0)) return null;
  const p = Math.round((part / budget) * 100);
  if (part > 0 && p === 0) return 1;
  if (part > budget && p <= 100) return 101;
  if (part < budget && p >= 100) return 99;
  return p;
}

/**
 * The "What was read for this answer" rows, from the answer's stored `read`
 * record (src/brain/chat.js normalizeReadRecord), or null for an answer
 * written before it was recorded. Sizes are CHARACTERS: the unit both budgets
 * are counted in.
 */
export function readRows(read) {
  if (!read || typeof read !== 'object' || typeof read.intent !== 'string' || !Object.hasOwn(ASKED_AS, read.intent)) return null;
  const num = (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);
  if (num(read.pages) === null || num(read.pageChars) === null || !num(read.pageBudget)
    || num(read.cataloguePages) === null || num(read.catalogueChars) === null || !num(read.catalogueBudget)) return null;
  const digests = num(read.digests) || 0;
  const rows = [
    {
      id: 'pages',
      // The RAW fact stays here in Pro (audit M2): some matching page did not
      // fit, even when it ranked below every page read (no notice for that).
      what: 'Page text · asked as ' + ASKED_AS[read.intent] +
        (digests ? ' · ' + digests + ' long page' + (digests === 1 ? '' : 's') + ' in part' : '') +
        // the recent intent's skim: openings of the newest articles (2026-12-08),
        // counted APART from the pages read whole (audit N4)
        (num(read.skimmed) ? ' · and ' + read.skimmed + ' opening' + (read.skimmed === 1 ? '' : 's') + ' of newer articles' : '') +
        (read.budgetLimited === true ? ' · some matches did not fit' : ''),
      pages: read.pages,
      chars: read.pageChars,
      ofBudget: budgetPercent(read.pageChars, read.pageBudget) + '% of ' + fmtCount(read.pageBudget),
    },
    {
      id: 'catalogue',
      what: 'Catalogue of titles' + (read.catalogueCut ? ' · cut at its budget' : ''),
      pages: read.cataloguePages,
      chars: read.catalogueChars,
      ofBudget: budgetPercent(read.catalogueChars, read.catalogueBudget) + '% of ' + fmtCount(read.catalogueBudget),
    },
  ];
  // What the prompt carried besides the wiki (audit minor 2), when the answer
  // recorded it: a pinned project's context and the conversation so far.
  // Neither has a character budget of its own ("no budget").
  const projectChars = num(read.projectChars);
  if (projectChars) {
    rows.push({ id: 'project', what: 'Project context', pages: '', chars: projectChars, ofBudget: 'no budget' });
  }
  const historyChars = num(read.historyChars);
  const historyMessages = num(read.historyMessages);
  if (historyChars) {
    rows.push({
      id: 'history',
      what: 'Conversation so far' + (historyMessages ? ' · ' + fmtCount(historyMessages) + ' earlier message' + (historyMessages === 1 ? '' : 's') : ''),
      pages: '', chars: historyChars, ofBudget: 'no budget',
    });
  }
  return rows;
}

/**
 * The one sentence a retrieval earns when the BUDGET COST THIS ANSWER
 * something, in both modes (never hidden): a page left out outranked a page
 * that was read, is the best match itself, or is the entity the question
 * names (`budgetNotable`, src/brain/chat.js withBudgetNotable — audit M2). A
 * left-out tail that ranked no higher than every page read says nothing here
 * (Pro's table keeps that raw fact).
 * '' otherwise.
 */
export const READ_LIMITED_TITLE = 'A matching page did not fit this answer';
export function readLimitedSentence(read) {
  if (!read || typeof read !== 'object' || read.budgetNotable !== true) return '';
  const n = typeof read.pages === 'number' && Number.isInteger(read.pages) && read.pages >= 0 ? read.pages : null;
  // Nothing read: never "Read 0 pages … one of those" (v4.5.0 final round).
  if (n === 0) return 'No matching page fit the reading budget, so this answer was written without reading any page.';
  const head = n === null ? '' : 'Read ' + fmtCount(n) + ' page' + (n === 1 ? '' : 's') + '. ';
  // Say WHY, as recorded (src/brain/chat.js withBudgetNotable): a pivot is
  // the subject the question names, never "a page that matched better" (the
  // pivot's summaries share one rank, so none outranked another).
  const why = read.budgetNotableReason;
  if (why === 'pivot') return head + 'A page about the subject you named did not fit the reading budget, so this answer was written without it.';
  // A RECENT ask (src/brain/chat.js, 2026-12-07): one of the newest articles it asked about.
  if (why === 'recent') return head + 'One of the newest articles this question asked about did not fit the reading budget, so this answer was written without it.';
  if (why === 'best') return head + 'The page that best matched this question did not fit the reading budget, so this answer was written without it.';
  if (why === 'outranked') {
    return head + 'A page that matched this question better than ' + (n === 1 ? 'that one' : 'one of those') +
      ' did not fit the reading budget, so this answer was written without it.';
  }
  return head + 'A page that matched this question did not fit the reading budget, so this answer was written without it.';
}

/** "2 questions · 2 answers", "no answers yet" for none. */
export function turnCountsText(questions, answers) {
  return questions + ' question' + (questions === 1 ? '' : 's') + ' · ' +
    (answers === 0 ? 'no answers yet' : answers + ' answer' + (answers === 1 ? '' : 's'));
}

/** A conversation id as the head shows it: the first 4 characters and "…". */
export function shortConversationId(id) {
  const s = typeof id === 'string' ? id.trim() : '';
  return s ? s.slice(0, 4) + '…' : '';
}

/**
 * The Pro head's status, in SENTENCES (audit minor 6: it was "·" fragments,
 * where Domains and Projects say a sentence). Each part a live fact:
 *
 *   "2 questions and 2 answers, started 12 min ago; the last answer read 19
 *    pages for project my-app. About 1.2k tokens of conversation go with the
 *    next question (id 3f2a…)."
 *
 *   o.questions, o.answers   the thread on screen
 *   o.lastRead               the last answer's `read` record, or null
 *   o.startedAge             "started 12 min ago" or ''
 *   o.conversationId         the id, or null for a new chat
 *   o.project                the project the last answer recorded, or null
 *   o.tokensText             the estimated tokens of conversation the next
 *                            question carries, already formatted (fmtTokens)
 */
export function proHeadSentence(o) {
  const x = o || {};
  const first = [];
  if (x.conversationId) {
    const q = x.questions || 0;
    const a = x.answers || 0;
    first.push(q + ' question' + (q === 1 ? '' : 's') + ' and ' +
      (a === 0 ? 'no answers yet' : a + ' answer' + (a === 1 ? '' : 's')) +
      (x.startedAge ? ', ' + x.startedAge : ''));
  }
  if (x.lastRead && typeof x.lastRead.pages === 'number') {
    first.push('the last answer read ' + fmtCount(x.lastRead.pages) + ' page' + (x.lastRead.pages === 1 ? '' : 's') +
      (x.project ? ' for project ' + x.project : ''));
  } else if (x.project) {
    first.push('scoped to project ' + x.project);
  }
  const out = [];
  if (first.length) {
    const t = first.join('; ');
    out.push(t.charAt(0).toUpperCase() + t.slice(1) + '.');
  }
  if (x.tokensText) {
    out.push('About ' + String(x.tokensText).replace(/^≈\s*/, '') + ' tokens of conversation go with the next question' +
      (x.conversationId ? ' (id ' + shortConversationId(x.conversationId) + ')' : '') + '.');
  } else if (x.conversationId) {
    out.push('Its id starts ' + shortConversationId(x.conversationId) + '.');
  }
  return out.join(' ');
}

/**
 * ASK-14 (Amendment 6): Pro's ONE meta line under the head, in plain words —
 * "2 questions · started 6 h ago · about 940 tokens of this chat go with your
 * next question". The "last answer read N pages" phrase (it is the read row's
 * and the map's) and the conversation id (the drawer's) are gone from it.
 */
export function proHeadLine(o) {
  const x = o || {};
  const parts = [];
  if (x.conversationId) {
    const q = x.questions || 0;
    parts.push(q + ' question' + (q === 1 ? '' : 's'));
    if (x.startedAge) parts.push(String(x.startedAge));
  }
  if (x.project) parts.push('project ' + x.project);
  if (x.tokensText) parts.push('about ' + String(x.tokensText).replace(/^≈\s*/, '') + ' tokens of this conversation go with your next question');
  return parts.join(' · ');
}

/** The empty state's example question, by domain kind — one line, a real ask. */
export function exampleQuestion(domainName) {
  return 'What are the main ideas in my ' + (domainName || 'domain') + ' pages?';
}
