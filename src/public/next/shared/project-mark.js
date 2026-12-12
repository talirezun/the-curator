/**
 * shared/project-mark.js — v4.17.0 FROZEN INTERFACE (Phase 0 stub; package B
 * replaces the body). Contract §3.3. PURE: no DOM, no fetch, no I/O.
 *
 * ONE answer to "where does this project stand on this computer" for four
 * callers — Home's Needs-you/Agents' brain card (`home/model.js`), the
 * sidebar ◆ (`projects/model.js`), the project header and Setup — so they
 * can never disagree (test-project-mark.js, test-in-use-count.js).
 *
 * @typedef {{simple: string, pro: string}} Words
 * @typedef {{needId: string, words: Words, flow: ('folder'|'instructions'|'skills'|'connect'|null)}} FirstNeed
 * @typedef {Object} ProjectMark
 * @property {'needs'|'ready'|'waiting'|'unknown'|'open-to-check'} kind
 * @property {number} count      unsnoozed needs; 0 unless kind === 'needs'
 * @property {number} snoozed
 * @property {Words} word        "N need a step" · "Can continue" · "Waiting for its first handoff" · "Not checked here" · "Open to check"
 * @property {Words} setupWord   what Setup's marker says for the same kind ("To do" for needs)
 * @property {FirstNeed|null} first  the first need that HAS a Setup flow; a need without one → flow: null
 *
 * Skills older than the app are NEVER a need (A9): this function never counts "Skills old".
 *
 * @param {{domain: string, project: string, needs?: any, needRows?: Array<{needId: string, reason: string}>,
 *          checkedAt: (string|null), inUse: boolean, savedAnywhere: boolean, knowledgeOnly: boolean}} p
 *        a needs-summary entry merged with the project row
 * @param {{snoozed?: (Set<string>|string[]), now?: number}} [o]  `snoozed` = the snooze set (needs-snooze-rule.js)
 * @returns {ProjectMark}
 */
export function projectMark(p, { snoozed = new Set(), now = Date.now() } = {}) { // eslint-disable-line no-unused-vars
  throw new Error('not built (v4.17.0 package B)');
}
