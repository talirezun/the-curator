/**
 * src/brain/chat-cards.js — the CARDS of Ask's "plan, then read" (2026-12-08):
 * one short line per page of a domain, from which the planner call (step 1,
 * chat-plan.js) chooses the pages the answer call (step 2) reads.
 * Never writes stdout (no module of mcp/ imports it; it stays silent anyway).
 *
 *   loadCards(domain, { pages? })  → { pages, cards: Map<path, Card>, byId: Map<id, path>, total }
 *   buildCards(pages, { today })   → the same, pure (no file read)
 *   cardBlocks(cardsResult, queryContext, { budget, readLastTime, score })
 *                                  → { stable, dynamic, shownIds: Map<id, path>,
 *                                      shown: { sources, other }, total }
 *
 * Card = { id, path, kind: 'S'|'chat'|'E'|'C', title, stated: { date, how }|null,
 *          dateLine: string|null, added: string|null, supplements: string[],
 *          first: string, sources: number, full: string, short: string }
 */

export const PLAN_CARDS_BUDGET_CHARS = 40_000;

export async function loadCards(domain, opts = {}) {
  throw new Error('chat-cards.loadCards: not built yet');
}

export function buildCards(pages, opts = {}) {
  throw new Error('chat-cards.buildCards: not built yet');
}

/**
 * Does an unpinned ask on `domain` plan first (two priced calls)? The answer
 * the browser's Ask button prices by — `planned` on GET /api/domains/stats.
 * Same rule as chat-plan.js needsPlanning over the pages a send reads; never
 * throws (an unreadable wiki answers true: the costlier price is shown).
 */
export async function domainNeedsPlanning(domain) {
  return true;
}

export function cardBlocks(cardsResult, queryContext, opts = {}) {
  throw new Error('chat-cards.cardBlocks: not built yet');
}
