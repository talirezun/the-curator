/**
 * shared/answer-price.js — what ONE chat answer's usage costs on one catalogue
 * entry, priced the way views/chat.js `messageCostUsd` prices it once it has
 * resolved the entry (v4.6.0, P5-D10).
 *
 * WHY THIS EXISTS. Settings › AI model & keys says Chat's typical range
 * ("about $0.001–$0.009 an answer") with the SAME figure Chat's quiet line
 * says: views/chat/model.js `typicalAnswerRange(entry, price)` with a pricer
 * for one answer. Chat passes `messageCostUsd`, which lives inside
 * views/chat.js and is not exported; Settings may not import a view's
 * private function, and a second hand-written formula is the drift CLAUDE.md
 * forbids for money. So the formula AFTER the entry is resolved — the part
 * that is pure — lives here, and scripts/test-settings-page.js cross-checks it
 * against the REAL `messageCostUsd` lifted out of views/chat.js over a grid of
 * entries (flat, tiered over and under its threshold, Anthropic's cache rates,
 * a per-model cache-read multiplier, free, unpriced) — the two can never
 * disagree without a red suite. (Requested of the v4.5.1 owner of chat.js:
 * have messageCostUsd call this, so there is one copy.)
 *
 * TIERED PRICE (claude-haiku-5-5): one answer is one call, priced at the tier
 * its own prompt (input + cached-read + cache-write) falls in — strictly over
 * `priceTierThresholdTokens` pays `priceAbove`. Mirrors llm.js priceUsageUsd.
 * A flat `getModelPrice` read is never used.
 *
 *   answerCostUsd(entry, provider, usage) → USD | null
 *     entry     the catalogue entry ({ id, input, output, free?, cacheReadMultiplier?,
 *               priceTierThresholdTokens?, priceAbove? })
 *     provider  'gemini' | 'anthropic' | 'openrouter' (the cache multipliers)
 *     usage     { inputTokens, outputTokens, cachedReadTokens?, cacheWriteTokens? }
 *   null = not priced (free, no published price, or a usage that is not one).
 */

/**
 * Hidden reasoning tokens (billed as output) to allow for ONE call of a model that
 * thinks by default, at the high end of an estimate built on visible text. 0 for a
 * model the catalogue measured as not thinking.
 *   3,500  gemini-3.7-flash, 80 real Ask answers (2026-12-22): median 885, 95 % under
 *          3,300, the largest 8,152. Used for every Gemini and Anthropic model that
 *          thinks: theirs is not measured per answer.
 *   7,000  OpenRouter (an id with a "/"): one thinking model measured, z-ai/glm-5.3-flash,
 *          7,384 output tokens for one Balanced answer, visible text included.
 * An allowance, not a limit: a rare answer thinks longer. What it really cost is
 * stated on the answer.
 */
export const THINKING_TOKENS = 3500;
export const THINKING_TOKENS_OPENROUTER = 7000;
export function thinkingAllowance(entry) {
  if (!entry || entry.thinks !== true) return 0;
  return typeof entry.id === 'string' && entry.id.includes('/') ? THINKING_TOKENS_OPENROUTER : THINKING_TOKENS;
}

function cacheMultipliers(provider) {
  if (provider === 'anthropic') return { read: 0.1, write: 1.25 };
  return { read: 1, write: 1.25 };
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/**
 * A page that stays open over the end of a promotion (Gemini Flash 3.7 and 3.6 double on
 * 1 January 2027) must not go on showing the price it loaded: every entry of a GET
 * /api/config/api-keys answer that carries a dated standard price reads its own price at
 * the moment it is shown, as the server's entries do (llm.js resolveModelPrice; UTC).
 * Changes the answer in place and returns it.
 */
export function withDatedPrices(data) {
  const lists = data && typeof data === 'object' && data.offerable && typeof data.offerable === 'object' ? Object.values(data.offerable) : [];
  for (const e of lists.flat()) {
    const from = e && typeof e.standardPriceFromIso === 'string' ? Date.parse(e.standardPriceFromIso + 'T00:00:00Z') : NaN;
    if (!Number.isFinite(from) || num(e.standardInput) === null || num(e.standardOutput) === null) continue;
    for (const [key, standard] of [['input', e.standardInput], ['output', e.standardOutput]]) {
      const loaded = e[key];
      Object.defineProperty(e, key, { enumerable: true, configurable: true, get: () => (Date.now() >= from ? standard : loaded) });
    }
  }
  return data;
}

export function answerCostUsd(entry, provider, usage) {
  if (!entry || typeof entry !== 'object') return null;
  if (entry.free === true) return null;
  const input = num(entry.input);
  const output = num(entry.output);
  if (input === null || output === null) return null;
  const u = usage && typeof usage === 'object' ? usage : null;
  if (!u) return null;
  const inT = num(u.inputTokens || 0);
  const outT = num(u.outputTokens || 0);
  const crT = num(u.cachedReadTokens || 0);
  const cwT = num(u.cacheWriteTokens || 0);
  if (inT === null || outT === null || crT === null || cwT === null) return null;
  const mult = cacheMultipliers(provider);
  const cr = entry.cacheReadMultiplier;
  const readMult = (typeof cr === 'number' && Number.isFinite(cr) && cr >= 0) ? cr : mult.read;
  const tierAt = entry.priceTierThresholdTokens;
  const above = entry.priceAbove;
  const prompt = inT + crT + cwT;
  const overTier = typeof tierAt === 'number' && Number.isFinite(tierAt) && prompt > tierAt
    && above && typeof above.input === 'number' && typeof above.output === 'number';
  const rIn = overTier ? above.input : input;
  const rOut = overTier ? above.output : output;
  const total = inT / 1e6 * rIn + outT / 1e6 * rOut
    + (crT ? crT / 1e6 * rIn * readMult : 0)
    + (cwT ? cwT / 1e6 * rIn * mult.write : 0);
  return Number.isFinite(total) ? total : null;
}
