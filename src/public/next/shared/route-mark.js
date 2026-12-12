/**
 * shared/route-mark.js — v4.17.0 FROZEN INTERFACE (Phase 0 stub; package K
 * replaces the body, with route-mark.css). A kit part: the small mark that
 * says HOW a thing reaches another computer — the `curator` glyph (through
 * The Curator), the `git` glyph (through git) or the `computer` glyph (this
 * computer only) — with the words from `routeOf()` (shared/route.js).
 *
 * The export names below are the Phase 0 choice (the contract fixes the
 * part's file, not its functions); K may rename them with the orchestrator
 * before F or P1 import them.
 *
 * @typedef {{simple: string, pro: string}} Words
 * @param {{route: ('curator'|'git'|'here'), icon: ('curator'|'git'|'computer'), words: Words, at: (string|null)}} r  routeOf()'s answer
 * @param {{pro?: boolean, compact?: boolean}} [o]  `pro` picks the words; both layouts always carry both
 * @returns {string} HTML (escape-first; every string passes the kit's escaper)
 */
export function routeMarkHtml(r, o = {}) { // eslint-disable-line no-unused-vars
  throw new Error('not built (v4.17.0 package K)');
}
