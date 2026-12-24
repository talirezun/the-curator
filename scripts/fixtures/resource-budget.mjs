// scripts/fixtures/resource-budget.mjs — what The Curator may cost (owner rule, 2026-12-15: it runs all
// day, also on slow computers). One place, read by scripts/resource-gate.mjs (release gate, real time)
// and scripts/test-resource-budget.js (npm test, short). Every figure is the one measured when it was
// written plus a margin; LOWER one when the app gets lighter. Raising one is a decision that belongs in
// the release row, with its reason.
const MB = 1024 * 1024;

/** One page load that lands on Home, on the 7-repository test computer (measured: 52 and 386 KB; v4.18.1: 59).
 *  v4.21.0: 40, three runs (Setup's update-all plan asks no per-file commit date any more): lowered 56 → 46.
 *  v4.22.0 (audit B3): written 768 → 500 KB (386 KB measured). */
export const PAGE_LOAD = Object.freeze({ git: 46, bytes: 500 * 1024 });

/** Memory at the end of a state. v4.22.0: a Mac's figures lowered 160/200/200 → 90/110/110 MB (measured
 *  62 to 86 MB); Linux counts shared memory differently (94 to 114 MB at start) and keeps the old ones. */
const RSS = process.platform === 'darwin' ? { none: 90 * MB, home: 110 * MB, setup: 110 * MB } : { none: 160 * MB, home: 200 * MB, setup: 200 * MB };

/** test-resource-budget.js: memory seconds after a full load, before any idle hour (132 MB measured on a Mac).
 *  Not the idle figure above, which the gate reads after five quiet minutes. */
export const AFTER_LOAD_RSS = 200 * MB;

/** Per idle hour, by what is open. `cpuS`: CPU seconds of the server process; `git`: git processes;
 *  `listings`: readings of the computer's process list (a PowerShell start on Windows);
 *  `bytes`: written by the app's own code; `rss`: resident memory at the end (not per hour);
 *  `growthMB`: what the app's data folder grew by. */
export const PER_IDLE_HOUR = Object.freeze({
  // measured 2026-12-15 (5 minutes each): 4 s · 0 · 83 KB · 69 MB; v4.21.1: 3.7 s · 5.4 KB · 62 MB.
  // v4.22.0: written 256 → 32 KB
  none: Object.freeze({ cpuS: 10, git: 6, listings: 0, bytes: 32 * 1024, rss: RSS.none, growthMB: 0.5 }),
  // v4.22.0, NEW: no window, the fast lane on. A tick every 90 s is one `git ls-remote` (40 an hour); until
  // v4.22.0 it also asked two `git config` questions each time (120 an hour). The margin is for a send.
  lane: Object.freeze({ cpuS: 15, git: 60, listings: 0, bytes: 64 * 1024, rss: RSS.none, growthMB: 0.5 }),
  // 15 s · 30 · 90 KB · 75 MB. The 30 is one Backup status (2) scaled from 5 minutes to an hour, + 6 checks of GitHub. Its lifetime
  // grows 5, 10, 20 minutes, so a real hour has about 14; one process more in the window reads 41 and is red.
  // v4.22.0: CPU 30 → 22 s, written 512 → 150 KB; listings: at most one in a 5 minute window (10 min lifetime)
  home: Object.freeze({ cpuS: 22, git: 30, listings: 12, bytes: 150 * 1024, rss: RSS.home, growthMB: 0.5 }),
  // v4.24.0, NEW, no idle state: Pro's Home, a project and All projects open side by side, an agent asking every 3 s.
  // Measured 2026-12-24, 5 minutes: 60 s · 30 git · 5.4 MB written · 0.9 GB read (from the system's cache) · 86 MB; before
  // the brake of shared/live-marks.js 237 s · 30 · 19 MB · 2.3 GB. Most of what is written is the project's kept setup
  // reading, whose "last used" is another one each time. On a computer six times slower: about 10 % of one core.
  work: Object.freeze({ cpuS: 85, git: 36, listings: 12, bytes: 8 * MB, readMB: 1300, seenS: 7, rss: RSS.home, growthMB: 0.5 }),
  // v4.21.1: 39 s · 524 · 0 · 86 MB: each minute's overview asked 7 repositories for their status, 2 processes each.
  // v4.22.0: a repository's reading lives 10 minutes (git-facts.js), so git 900 → 150 (about 84 + Home's 30).
  setup: Object.freeze({ cpuS: 45, git: 150, listings: 12, bytes: 0.5 * MB, rss: RSS.setup, growthMB: 0.5 }),
});

/** What drawing a page nobody touches may cost: renderer + GPU process, % of one core, 2 s after it stands
 *  still (owner's target, F53). Measured 2026-12-16 in headless Chrome, 60 frames a second, 8 s windows on a
 *  shared computer: 0.1 to 1.2 with no animation; one turning mark about 5, Home's endless marks 17. */
export const IDLE_DRAWING_PCT = 1;

/** A computer slowed down (resource-gate.mjs --slow) may take this many times the CPU seconds. Nothing
 *  else may grow: a slow computer is asked for the same work or less (git-limit.js, the brake). */
export const SLOW_CPU_FACTOR = 6;   // measured on an Apple M-series Mac's efficiency cores: 154 s against 26 s

/** resource-gate.mjs --state long (v4.20.0, F67): a long run with polls at ten times their real pace and a
 *  wiki of 3 x 1,500 pages read once a minute. Heap is measured after a forced garbage collection; RSS is
 *  reported, never judged (±20 MB of noise within a minute, measured). First set from MEMORY420's 6-minute
 *  run (-1.1 MB an hour, handles flat) and the MCP figures with the graph released; LOWER them once a 30-minute run
 *  has been read. `heapSlopeMB`: least-squares slope from minute 3 to the end, per real hour (the polls run 10x,
 *  so a wall hour is ten real ones). `mcpHeapGrowthMB`: the MCP after its searches and an idle past the graph's
 *  10 minutes, against right after it started. */
export const LONG_RUN = Object.freeze({ minMinutes: 30, pace: 10, heapSlopeMB: 2, heapGrowthMB: 10, externalGrowthMB: 10, resourcesGrowth: 4, mcpHeapGrowthMB: 10 });

/** Memory of a process just started, before any work (measured on a Mac: MCP 55 MB, server 74 MB). On Linux
 *  the same modules, none of the model providers', read 94 and 114 MB (two GitHub runs, 2026-12-16). */
export const AT_START = Object.freeze(process.platform === 'linux'
  ? { mcpRss: 125 * MB, serverRss: 150 * MB }
  : { mcpRss: 90 * MB, serverRss: 120 * MB });
