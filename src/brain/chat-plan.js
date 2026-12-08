/**
 * src/brain/chat-plan.js — step 1 of Ask's "plan, then read" (2026-12-08): the
 * planner call's prompt, the strict reading of its reply, and step 2's fair-share
 * fit of the pages it chose. Never writes stdout.
 *
 *   PLANNER_SYSTEM, PLAN_MAX_PICKS = 20, PLAN_MAX_TOKENS = 4096
 *   buildPlannerPrompt(blocks, history, userMessage, today) → { prompt, cachePrefixChars }
 *   parsePlan(raw, shownIds, cards)
 *       → { ok: true, paths, chosen: [{ path, why }], by, dropped, capped }
 *       | { ok: false, failed: 'bad-reply' | 'empty', dropped }
 *   fitPlanned(pages, paths, queryText, { contentBudget, maxPages })
 *       → fitCandidates' result shape + digests + notSentPaths
 *   needsPlanning(pages) → false when every page fits the answer's budget whole
 *   PLAN_FAILURES = ['provider', 'max-tokens', 'bad-reply', 'empty']
 */

export const PLAN_MAX_PICKS = 20;
export const PLAN_MAX_TOKENS = 4096;
export const PLAN_FAILURES = Object.freeze(['provider', 'max-tokens', 'bad-reply', 'empty']);
export const PLAN_HOWS = Object.freeze(['planner', 'fallback', 'small-wiki']);
export const PLANNER_SYSTEM = '';

export function buildPlannerPrompt(blocks, history, userMessage, today) {
  throw new Error('chat-plan.buildPlannerPrompt: not built yet');
}

export function parsePlan(raw, shownIds, cards) {
  throw new Error('chat-plan.parsePlan: not built yet');
}

export function fitPlanned(pages, paths, queryText, opts = {}) {
  throw new Error('chat-plan.fitPlanned: not built yet');
}

export function needsPlanning(pages) {
  throw new Error('chat-plan.needsPlanning: not built yet');
}
