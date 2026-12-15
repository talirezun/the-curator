// scripts/fixtures/resource-budget.mjs — what The Curator may cost (owner rule, 2026-12-15: it runs all
// day, also on slow computers). One place, read by scripts/resource-gate.mjs (release gate, real time)
// and scripts/test-resource-budget.js (npm test, short). Every figure is the one measured when it was
// written plus a margin; LOWER one when the app gets lighter. Raising one is a decision that belongs in
// the release row, with its reason.
const MB = 1024 * 1024;

/** One page load that lands on Home, on the 7-repository test computer (measured: 52; v4.18.1: 59). */
export const PAGE_LOAD = Object.freeze({ git: 56, bytes: 1 * MB });

/** Per idle hour, by what is open. `cpuS`: CPU seconds of the server process; `git`: git processes;
 *  `bytes`: written by the app's own code; `rss`: resident memory at the end (not per hour);
 *  `growthMB`: what the app's data folder grew by. */
export const PER_IDLE_HOUR = Object.freeze({
  none: Object.freeze({ cpuS: 10, git: 12, bytes: 1 * MB, rss: 200 * MB, growthMB: 1 }),
  home: Object.freeze({ cpuS: 30, git: 60, bytes: 2 * MB, rss: 260 * MB, growthMB: 1 }),
  setup: Object.freeze({ cpuS: 60, git: 2200, bytes: 3 * MB, rss: 260 * MB, growthMB: 1 }),
});

/** A computer slowed down (resource-gate.mjs --slow) may take this many times the CPU seconds. Nothing
 *  else may grow: a slow computer is asked for the same work or less (git-limit.js, the brake). */
export const SLOW_CPU_FACTOR = 4;

/** Memory of a process just started, before any work (measured: MCP 55 MB, server 74 MB). */
export const AT_START = Object.freeze({ mcpRss: 90 * MB, serverRss: 120 * MB });
