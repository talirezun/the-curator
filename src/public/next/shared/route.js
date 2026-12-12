/**
 * shared/route.js — v4.17.0 FROZEN INTERFACE (Phase 0 stub; package B
 * replaces the body). Contract §3.6. PURE.
 *
 * `routeOf(thing, facts)` turns a RouteFact (how a thing reaches another
 * computer: through The Curator, through git, or not at all) into the words
 * and icon a row shows. B serves the facts inside `Item.route` /
 * `DetailRow.route`; the words come from here, never from a server string.
 *
 * @typedef {{simple: string, pro: string}} Words
 * @typedef {Object} RouteFact
 * @property {'curator'|'git'|'here'} route
 * @property {('backup'|'lane'|'local'|null)} via   curator only; git and here: null
 * @property {(string|null)} at                     WHEN, ISO UTC, or null
 * @property {(string|null)} from                   another computer's name, or null
 * @property {('ok'|'uncommitted'|'unpushed'|'behind'|'untracked'|'unknown')} state  git only
 * @property {{branch?: string, commit?: string, fetchedAt?: string, file?: string}} detail
 *
 * Words (never "pulled … ago"; another computer's facts always "as of …"):
 *   curator/backup "via Backup · 4 days ago" · curator/local "saved on this computer · 2 h ago" ·
 *   curator/lane "kept in step · 1 min ago" (Pro "fast lane: sent 1 min ago") ·
 *   git ok "from the project's repository · changed today" · uncommitted "not committed yet · your other
 *   computers won't get it" · behind "older here · pull the project's repository" · here "this computer only".
 *
 * @param {*} thing  the item or row the fact belongs to (kept for the caller's context)
 * @param {RouteFact|null} facts
 * @returns {{route: ('curator'|'git'|'here'), icon: ('curator'|'git'|'computer'), words: Words, at: (string|null)}}
 */
export function routeOf(thing, facts) { // eslint-disable-line no-unused-vars
  throw new Error('not built (v4.17.0 package B)');
}
