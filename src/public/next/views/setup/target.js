/**
 * views/setup/target.js — v4.17.0 FROZEN INTERFACE (Phase 0 stub; package F
 * replaces the body). Contract §3.8. PURE: no DOM, no fetch.
 *
 * `setupTarget(raw)` normalises where a door wants Setup to open — from a
 * page's `openSetupAt({...})`, the tray's deep link or the
 * `curator:open-setup` event — into ONE shape, validated against the
 * allow-lists. The frontend never builds a path from it.
 *
 * Flow ids (allow-list): goals · connect {harness?, role?, domain?, project?} · harness {harness} · custom ·
 * extension · skills {harness} · folder {domain, project} · instructions {domain, project} · add-computer ·
 * backup-connect · first-source {domain} · chat-app, and Tier 2: api-key · knowledge-folder · new-domain ·
 * new-project {domain?} · sb-join · sb-start · sb-invite {id} · sb-token {id} · sb-rotate {id} · sb-leave {id} ·
 * backup-token · backup-disconnect · read-token {domain, project}.
 * Unknown flow → the section (`fallback: 'section'`); an item that is gone → the section and "That project
 * is no longer listed" (`fallback: 'gone'`).
 *
 * @typedef {Object} SetupTarget
 * @property {string} section             'get-started'|'your-brain'|'team'|'connect'|'agents-brain'|'backup'|'messaging'|'orchestrate'
 * @property {(string|null)} item         an item id (grammar in contract §3.1)
 * @property {(string|null)} flow
 * @property {number} step                1..3
 * @property {Object} args
 * @property {boolean} valid
 * @property {('section'|'gone')} [fallback]
 *
 * @param {*} raw  anything a caller passed; never throws on bad input
 * @returns {SetupTarget}
 */
export function setupTarget(raw) { // eslint-disable-line no-unused-vars
  throw new Error('not built (v4.17.0 package F)');
}
