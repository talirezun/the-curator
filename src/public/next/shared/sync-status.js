// shared/sync-status.js — THE ONE BACKUP STATUS READING (v4.12.1, owner F1).
//
// Every place that says how many changes wait for the backup — the rail's
// Backup count, Home's backup chip and its "Your backup" line, the Backup
// page — draws from THIS store, over ONE request: GET /api/sync/status. No
// view fetches that route itself (test-sync-status-store.js counts the fetch
// sites), so the three can never show two numbers for one fact (the owner's
// screenshots: Home "44 changes waiting", Backup "20", taken a minute apart
// from two separately-timed reads).
//
// WHO READS. The shell's 60 s poll (app.js refreshSyncBadge, the ONE poll),
// after every write settles and after every Back up now (app.js), and a view
// that needs a fresh reading on open (Home, Backup) through `readSyncStatus`.
// Whoever asks, the reading lands HERE and every subscriber repaints from it.
//
// NEWEST WINS. Reads may overlap (a poll and a view's open); a reading that
// lands after a NEWER one already landed is dropped, and its caller is handed
// the newer one — a slow old answer never paints over a fresh one.
//
// A reading: { ok, status, data, parseError, networkError, origin, seq, at }
//   ok           the HTTP answer was 2xx
//   status       the HTTP status (0 when the request itself failed)
//   data         the parsed JSON body, or null
//   parseError   the body could not be parsed (an HTML page, a cut body)
//   networkError the request did not complete
//   origin       who asked ('rail' | 'home' | 'backup' | …), for subscribers
//                that already handle their own read
// DOM-free; never throws.

let seq = 0;
let landedSeq = 0;
let current = null;
const subs = new Set();

/** The newest reading that landed, or null before the first. */
export function lastSyncStatus() { return current; }

/** Subscribe to every reading that lands; returns the un-subscriber. */
export function onSyncStatus(fn) {
  if (typeof fn !== 'function') return () => {};
  subs.add(fn);
  return () => { subs.delete(fn); };
}

function land(r) {
  if (r.seq < landedSeq) return current;
  landedSeq = r.seq;
  current = r;
  for (const fn of [...subs]) { try { fn(r); } catch (err) { try { console.error('[sync-status] a subscriber failed', err); } catch { /* no console */ } } }
  return r;
}

/**
 * Read GET /api/sync/status ONCE, land it in the store, tell every
 * subscriber, and resolve to the newest reading (never rejects).
 */
export async function readSyncStatus({ origin = 'shell' } = {}) {
  const mine = ++seq;
  const r = { ok: false, status: 0, data: null, parseError: null, networkError: null, origin, seq: mine, at: Date.now() };
  try {
    const res = await fetch('/api/sync/status');
    r.ok = !!res.ok;
    r.status = res.status;
    try { r.data = await res.json(); } catch (e) { r.parseError = e; r.data = null; }
  } catch (e) {
    r.networkError = e;
  }
  return land(r);
}

/** The count of changes not on GitHub in a reading (0 when unknown or not connected). PURE. */
export function pendingOf(reading) {
  const s = reading && reading.data;
  if (!s || s.configured !== true) return 0;
  const n = s.changesCount;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** TEST-ONLY: forget every reading and subscriber. */
export function __resetSyncStatus() { seq = 0; landedSeq = 0; current = null; subs.clear(); }
