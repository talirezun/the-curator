/**
 * src/brain/save-place.js — v4.20.0: WHICH CLAUDE MADE A SAVE, as the save itself says it.
 *
 * The Claude app's Code tab and Claude Code in a terminal both save as `claude-code`, and
 * only the computer that saved could tell them apart (its own usage log). So a save
 * line keeps one optional word, `place` (docs/spec/working-state-v1.md §6):
 *
 *   "app"       the MCP bridge was started by the Claude app
 *   "terminal"  it was started by the `claude` command
 *   (absent)    neither was found, or the save is older: the name stays "Claude"
 *
 * WHERE IT COMES FROM: the bridge's own PARENT PROCESS (mcp-bridge-status.js detectOwnApp,
 * read once at start), a fact this computer observes. NEVER the client's own name
 * (`clientInfo`), which the MCP specification says a server should not act on. It is a
 * label for a screen: nothing is refused, allowed or done differently because of it.
 *
 * The store notes every `place` it reads (parseJournalLines), by computer and time, and the
 * namer (save-names.js) asks here: the dozen lists that name a save need not each carry it.
 * PURE but for that bounded memory; nothing on stdout (reachable from mcp/).
 */
import { normaliseHarness } from './harness-names.js';

export const PLACE_APP = 'app';
export const PLACE_TERMINAL = 'terminal';
const KEEP = 20000;
const seen = new Map();   // `<machine>|<ms>` → place

const valid = (p) => (p === PLACE_APP || p === PLACE_TERMINAL ? p : null);

/** What a save by `harness` through a bridge started by `app` (an adapter id) may say; null when not known. */
export function placeFor(harness, app) {
  const n = normaliseHarness(harness);
  if (!n || n.id !== 'claude-code') return null;
  return app === 'claude-desktop' ? PLACE_APP : app === 'claude-code' ? PLACE_TERMINAL : null;
}

/** `{ place }` for a journal line, or `{}`: only the two words are ever written. */
export function placeField(place) { return valid(place) ? { place } : {}; }

/** A journal record was read (untrusted: another computer's file). */
export function notePlace(rec) {
  const place = rec ? valid(rec.place) : null;
  const at = place && typeof rec.machine === 'string' ? Date.parse(rec.at) : NaN;
  if (!Number.isFinite(at)) return;
  const k = `${rec.machine}|${at}`;
  if (!seen.has(k) && seen.size >= KEEP) seen.delete(seen.keys().next().value);
  seen.set(k, place);
}

/** The place of a save `{machine, at}`, or null. */
export function placeOfSave(save) {
  const at = save ? (typeof save.at === 'number' ? save.at : Date.parse(save.at)) : NaN;
  return Number.isFinite(at) ? seen.get(`${save.machine}|${at}`) || null : null;
}

/** TEST-ONLY */
export function __forgetPlaces() { seen.clear(); }
