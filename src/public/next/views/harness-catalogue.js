// views/harness-catalogue.js — the two Connect drawers' pick list, read ONCE
// (v4.11, harness setup first release; owner decisions D1 · D2 · D10).
//
// The list is the install status's `catalogue` (GET /api/mcp/install/status,
// read-only): one entry per agent harness, where it runs, and which of those
// places were found on this computer. The status asks the login shell once,
// so it can take a moment on a cold start; the drawers therefore open at
// once on a skeleton, and this module keeps the answer for the session:
//   • prefetchCatalogue() — on hover or focus of a door, so the press finds
//     the answer already there (fluency, design principle 10);
//   • cachedCatalogue()   — synchronous: the last answer, or null;
//   • loadCatalogue({fresh}) — the one in-flight read, shared by every caller;
//     `fresh: true` re-reads (after a write, or Check again).
// The last full status rides along (`cachedStatus()`), because the chat
// door's "Connect" step reuses the installer's own plan and copy helpers.

import { fetchInstallStatus } from './mcp-install.js';

let cache = null;      // { at, status, catalogue }
let inflight = null;   // Promise<{ok, catalogue?, status?, message?}>
// v4.11.2 fix round (audit L7): every new answer is told to who asked to
// hear it (the sidebar foot's line), so a connect or a disconnect in the chat
// drawer — which re-reads with `fresh` — repaints it without a navigation.
const listeners = new Set();
/** Hear every new catalogue. Returns the unsubscribe. */
export function onCatalogue(fn) { if (typeof fn === 'function') listeners.add(fn); return () => listeners.delete(fn); }

/** The last answer's catalogue, or null. */
export function cachedCatalogue() { return cache ? cache.catalogue : null; }
/** The last full install status, or null. */
export function cachedStatus() { return cache ? cache.status : null; }

/** Read the status (once at a time). Never rejects. */
export function loadCatalogue(o = {}) {
  if (inflight) return inflight;
  if (cache && o.fresh !== true) return Promise.resolve({ ok: true, catalogue: cache.catalogue, status: cache.status });
  inflight = fetchInstallStatus().then((r) => {
    if (!r || !r.ok) return { ok: false, message: (r && r.message) || 'The agent harnesses on this computer could not be read.' };
    const catalogue = Array.isArray(r.data.catalogue) ? r.data.catalogue : [];
    cache = { at: Date.now(), status: r.data, catalogue };
    for (const f of [...listeners]) { try { f(catalogue); } catch { /* a listener never breaks the read */ } }
    return { ok: true, catalogue, status: r.data };
  }).catch((e) => ({ ok: false, message: (e && e.message) || 'The request failed.' }))
    .finally(() => { inflight = null; });
  return inflight;
}

/** Start the read early (hover / focus of a door). Fire-and-forget. */
export function prefetchCatalogue() {
  if (!cache && !inflight) loadCatalogue().catch(() => {});
}

/** TEST-ONLY: forget the cache. */
export function __resetCatalogue() { cache = null; inflight = null; listeners.clear(); }
