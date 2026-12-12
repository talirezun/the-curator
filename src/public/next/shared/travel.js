/**
 * shared/travel.js — v4.17.0 FROZEN INTERFACE (Phase 0 stub; package K
 * replaces the body, with travel.css). A kit part: the "how this travels"
 * view — this computer, the other computers (each "as of …"), and the three
 * lanes (The Curator through GitHub · git · this computer only), drawn from
 * `GET /api/setup/connect/travel` (contract §3.6). Motion only from a real
 * event (`lane.moved` non-null); a missing event draws a still view. The
 * view never polls: it re-reads on `curator:setup-changed`, when a Backup
 * run finishes and when the page re-renders.
 *
 * The export names below are the Phase 0 choice (the contract fixes the
 * part's file, not its functions); K may rename them with the orchestrator
 * before F or P1 import them.
 *
 * @typedef {{simple: string, pro: string}} Words
 * @typedef {Object} TravelModel  the route's answer, verbatim
 * @property {boolean} ok
 * @property {{name: string, live: boolean}} here
 * @property {Array<{name: string, asOf: string, via: string}>} others
 * @property {Array<{route: string, through?: string, carries: string[], state: string, moved: ({at: string, what: Words}|null), fix?: *}>} lanes
 * @property {Words} header
 * @property {Words} appClosedNote
 * @property {(null|*)} lane   RESERVED for the fast lane; always null in v4.17.0
 *
 * @param {TravelModel} model
 * @param {{pro?: boolean}} [o]
 * @returns {string} HTML
 */
export function travelHtml(model, o = {}) { // eslint-disable-line no-unused-vars
  throw new Error('not built (v4.17.0 package K)');
}

/** Wire the view's controls (a lane's Fix in Setup door). @param {ParentNode} root @param {(target: *) => void} onFix */
export function wireTravel(root, onFix) { // eslint-disable-line no-unused-vars
  throw new Error('not built (v4.17.0 package K)');
}
