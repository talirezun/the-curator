// views/chat/model.js — what the Chat page SAYS, decided from plain data
// (phase 4, 2026-11-28; ONE version for everyone since v4.23.0).
//
// DOM-FREE and import-light: scripts/test-chat-page.js runs every function
// here in plain Node. views/chat.js gathers its state into these calls and
// views/chat/page.js draws the answers from the shared kit.
//
// ── THE COMPOSER ────────────────────────────────────────────────────────────
// The text box, the domain, Options and Ask with its price. Options holds the
// model, the answer length and the project; whichever is not at its default is
// SAID on the Options button (optionsWords), so nobody asks on a setting they
// cannot see.

import { formatUsdTypical } from '../../shared/format-usd.js';
import { thinkingAllowance } from '../../shared/answer-price.js';

/** The answer lengths, in the Length picker's order, and their words. The
 *  stored values are the server's `responseStyle` names (unchanged). */
export const STYLE_ORDER = Object.freeze(['concise', 'balanced', 'comprehensive']);
export const STYLE_WORDS = Object.freeze({ concise: 'Short', balanced: 'Balanced', comprehensive: 'Long' });
export const DEFAULT_STYLE = 'balanced';

/**
 * A TYPICAL ANSWER, for the Ask button's "about $x–$y an answer" — never a bill.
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
  /** the quiet line under an answer on a LIGHT model (fix round R3) */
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
 * The options of the next question that are NOT at their default, in the words
 * the Options button carries: ["Gemini 3.7 Flash", "Long", "project my-app"].
 *   o.modelLabel   the model the next answer runs on
 *   o.modelPicked  true when that model was picked (not the default)
 *   o.style        the answer length ('balanced' by default)
 *   o.project      the project the next answer is scoped to, or null
 */
export function optionsWords(o) {
  const x = o || {};
  const out = [];
  if (x.modelLabel) out.push(x.modelLabel); // v4.24.0: the button always says which model answers
  if (STYLE_ORDER.includes(x.style) && x.style !== DEFAULT_STYLE) out.push(STYLE_WORDS[x.style]);
  if (typeof x.project === 'string' && x.project) out.push('project ' + x.project);
  return out;
}

/** No key yet: the words that are the door to Setup. */
export const ADD_KEY_WORDS = 'Add an API key to ask';

/**
 * The line under the composer: only when something stands in the way.
 *   o.noModel      no provider can answer (no key)
 *   o.missing      the chosen AI model, when it is not served …
 *   o.modelLabel   … and the one that answers instead
 */
export function askLineText(o) {
  const x = o || {};
  if (x.noModel) return ADD_KEY_WORDS;
  if (x.missing) return x.missing + ' is not available' + (x.modelLabel ? ' · ' + x.modelLabel + ' answers' : '');
  return '';
}

/** One key per price, to compare the one a person saw with the one that runs:
 *  'free' or { usd: 0 } → 'free'; { low, high } → its two figures; else 'none' (no price is known). */
export function priceKey(p) {
  if (p === 'free' || (p && p.usd === 0)) return 'free';
  return p && Number.isFinite(p.low) && Number.isFinite(p.high) ? p.low + '-' + p.high : 'none';
}

const NOT_SENT = 'Your question from Home was not sent · press Ask to send it';
/** Why a question from Home stands in the box and was not sent; '' when it goes. */
export function handedAskLine(o) {
  const x = o || {};
  if (x.noKey) return ADD_KEY_WORDS;
  if (x.late) return NOT_SENT;
  if (x.gone) return 'The domain you asked is not here any more · your question was not sent';
  if (x.busy) return 'Another answer is still coming · press Ask when it is done';
  if (x.priceMoved) return 'The price has changed since Home · press Ask to send at this price';
  if (x.typed) return NOT_SENT;
  return '';
}

/**
 * The line at the foot of Options: what goes with the next question.
 * "Runs on Flash Lite 3.5 · 2 questions · started 6 h ago · about 940 tokens
 * of this conversation go with your next question".
 */
export function nextQuestionLine(o) {
  const x = o || {};
  const parts = [];
  if (x.modelLabel) parts.push('Runs on ' + x.modelLabel);
  if (x.conversationId) {
    const q = x.questions || 0;
    parts.push(q + ' question' + (q === 1 ? '' : 's'));
    if (x.startedAge) parts.push(String(x.startedAge));
  }
  if (x.tokensText) parts.push('about ' + String(x.tokensText).replace(/^≈\s*/, '') + ' tokens of this conversation go with your next question');
  return parts.join(' · ');
}

/** The empty state's example question, by domain kind — one line, a real ask. */
export function exampleQuestion(domainName) {
  return 'What are the main ideas in my ' + (domainName || 'domain') + ' pages?';
}
