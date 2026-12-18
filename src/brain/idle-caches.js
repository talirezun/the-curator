/**
 * The app's wiki-sized caches, released when unused (v4.20.0, F67).
 *
 * The app runs all day. A few caches hold a copy of a whole wiki's worth of
 * data (the Health scan, the reader's link index, the chat cards' page copies)
 * and before v4.20.0 they were kept for the life of the process: measured on a
 * 3 x 1,500-page wiki, the heap after a forced GC went 31 → 63 MB after one
 * look at each domain, and stayed there.
 *
 * Each such cache registers here with a name, a size reader and a clear. Every
 * use calls the returned `touch()`. The first touch arms ONE unref'd one-shot
 * timer; when it fires and the cache was not used for IDLE_RELEASE_MS, the
 * cache is cleared and no timer is left. So an idle app keeps no timer and no
 * copy, a used one pays one timer per cache, and nothing here keeps the
 * process alive.
 *
 * WHY CORRECTNESS CANNOT CHANGE: every registered cache is keyed by a
 * signature of what it read (mtime, size, content), so a clear only makes the
 * next read rebuild. It can never make a reading stale.
 *
 * Read-only for the diagnostics route: `idleCacheSizes()` returns names and
 * entry counts only, never content or a path. Never writes to stdout (this
 * module is reachable from mcp/ through health.js).
 */

export const IDLE_RELEASE_MS = 15 * 60_000;
let idleMs = IDLE_RELEASE_MS;

const registry = new Map(); // name → { size, clear, lastUsed, timer, released }

function arm(entry, ms) {
  entry.timer = setTimeout(() => {
    entry.timer = null;
    const idle = Date.now() - entry.lastUsed;
    if (idle >= idleMs) {
      entry.clear();
      entry.released += 1;
    } else {
      arm(entry, idleMs - idle);
    }
  }, ms);
  if (typeof entry.timer.unref === 'function') entry.timer.unref();
}

/**
 * Register a cache. Returns `touch()`, to be called on every read or write of
 * the cache. `size()` returns its entry count; `clear()` empties it.
 */
export function registerIdleCache(name, { size, clear }) {
  const entry = { size, clear, lastUsed: 0, timer: null, released: 0 };
  registry.set(name, entry);
  return function touch() {
    entry.lastUsed = Date.now();
    if (!entry.timer) arm(entry, idleMs);
  };
}

/** Names, entry counts and how often each was released. No content, no path. */
export function idleCacheSizes() {
  const now = Date.now();
  return [...registry].map(([name, e]) => {
    let entries = null;
    try { entries = e.size(); } catch { entries = null; }
    return {
      name,
      entries,
      unusedForMs: e.lastUsed ? now - e.lastUsed : null,
      released: e.released,
    };
  }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** Test-only: shorten the idle time (ms); returns the previous one. */
export function __setIdleReleaseMsForTest(ms) {
  const prev = idleMs;
  idleMs = ms;
  return prev;
}
