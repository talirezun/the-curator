/**
 * src/brain/handoff-keeping.js — v4.24.1: WHAT IS KNOWN ABOUT KEEPING, said on a project's page and in the day view.
 * An agent app that was not started again since this version came goes on saving the old way: its line in the save
 * history does not say `kept` at all (handoff-files.js writes true or false). The app says so and never promises "every".
 */
import { statSync } from 'node:fs';

/** Since when this version's files are here (the change time: a copy keeps the others). NaN: not known, and nothing is said. */
let codeSince = () => { try { return statSync(new URL('../../package.json', import.meta.url)).ctimeMs; } catch { return NaN; } };
const real = codeSince;
/** TEST-ONLY */
export function __setCodeSinceForTest(fn) { codeSince = fn || real; }

/**
 * `saves` newest first: [{ at (ms), kept: true|false|null, here, agent, computer }], saves of the plan left out.
 *   keptSince     the first save that was kept, ISO, or null
 *   before        was there a save before it whose text was not kept? In a project that began after it there is no "before"
 *   oldWay        agents of this computer whose newest save an older version made though this one is here
 *   oldComputers  other computers whose newest save an older version made after keeping began
 */
export function keepingFacts(saves) {
  const first = saves.filter((r) => r.kept === true).reduce((m, r) => Math.min(m, r.at), Infinity);
  const since = codeSince();
  const newest = new Map();
  for (const r of saves) { const k = r.here ? `a ${r.agent}` : `c ${r.computer}`; if (!newest.has(k)) newest.set(k, r); }
  const old = [...newest.values()].filter((r) => r.kept === null);
  return {
    keptSince: Number.isFinite(first) ? new Date(first).toISOString() : null,
    before: saves.some((r) => r.kept !== true && r.at < first),
    oldWay: old.filter((r) => r.here && Number.isFinite(since) && r.at > since).map((r) => r.agent),
    oldComputers: old.filter((r) => !r.here && r.at > first).map((r) => r.computer),
  };
}
