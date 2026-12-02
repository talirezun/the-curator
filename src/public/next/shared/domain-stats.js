// shared/domain-stats.js — ONE read of GET /api/domains/stats for a mount
// (fix round A, audit minor 6).
//
// Opening Your brain mounts the domain page AND its hosted Add panel; each
// read the domain list on its own, so every arrival asked the server twice
// for the same answer (measured: two GET /api/domains/stats per Home → Your
// brain). Both now ask here: a read that starts within SHARE_MS of the last
// one shares its answer. Each caller gets its OWN copy (a structured clone),
// so neither can change what the other reads.
//
// A failed read is never shared: the next caller asks again.
//
// DOM-free; `loader` is the caller's own fetch (the view's fetchJSON, or a
// plain fetch().json()), so a suite that stubs it is unaffected.

export const SHARE_MS = 1500;

let inflight = null;
let startedAt = 0;

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/**
 * @param {() => Promise<any>} loader  reads /api/domains/stats, resolves to the parsed body
 * @param {number} [now]
 * @returns {Promise<any>} a private copy of the body
 */
export function readDomainStats(loader, now = Date.now()) {
  if (!inflight || now - startedAt >= SHARE_MS) {
    startedAt = now;
    const p = Promise.resolve().then(loader);
    inflight = p;
    p.catch(() => { if (inflight === p) inflight = null; });
  }
  return inflight.then(clone);
}

/** Test seam: forget the shared read. */
export function __resetDomainStats() { inflight = null; startedAt = 0; }
