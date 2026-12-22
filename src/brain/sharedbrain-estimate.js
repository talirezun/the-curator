// src/brain/sharedbrain-estimate.js — a TYPICAL price for a Shared Brain Push
// (v4.7.0, owner decision P5-D9).
//
// READ-ONLY and LOCAL: no network, no LLM call, no file write. It resolves the
// model the next push would run on (ai-run.js describeRun, the same resolution
// every run line in the app uses: the configured build model, or the fallback
// rung that answers for it) and prices a stated per-call usage through llm.js
// `priceUsageUsd` — THE app's one tier-aware formula, one call at a time
// (`calls: 1`), so a tiered model is charged at the tier its own prompt falls
// in. No flat rate is ever read here.
//
// Server-side only. Never writes stdout (src/brain modules may be reachable
// from the MCP graph).
//
// ── WHAT ONE PUSHED PAGE COSTS (the assumption, stated) ─────────────────────
// Push sends ONE delta call per pending page (sharedbrain-delta.js
// generateDeltaSummary → buildDeltaPrompt): a fixed instruction block, the
// page's current text, and on an UPDATE the prior version as well.
//
// MEASURED (2026-11-29, offline, no paid call) by running the real
// `buildDeltaPrompt` over every page of the synthetic demo workspace
// (scripts/demo-domain.mjs: 29 pages, 305–866 characters each), converted with
// the app's one tokenizer model (ingest-queue.js CHARS_PER_TOKEN = 3.53):
//
//   prompt for a NEW page       min 423 · median 489 · max 586 tokens
//   prompt for an UPDATED page  min 513 · median 645 · max 835 tokens
//   the instruction block alone 334 tokens
//
// The demo's pages are short. A real wiki's pages are often several KB, so the
// HIGH end is an ASSUMPTION, not a measurement: an UPDATED page of about 8 KB
// (prior + current ≈ 16 KB ≈ 4,600 tokens) plus the instruction block. The
// output is the delta JSON (title, facts, links): assumed 200 tokens for a short page. Since
// v4.22.0 the instruction asks for every figure and every table row, so the high end is
// that 8 KB page copied out as JSON strings, 2,600 tokens (900 before; audit F2: a table
// page of 6.4 KB billed 1.56 times the high end shown). Not measured on a real model. A model that thinks bills its hidden reasoning
// as output, so its high end carries llm.js `thinkingTokensPerCall` more for each page.
//
//   low   ≈ the demo's median new page:   500 in / 200 out
//   high  ≈ an updated 8 KB page:       5,000 in / 2,600 out
//
// ── COMBINE COSTS NOTHING (v4.22.0) ─────────────────────────────────────────
// It asks no model: two facts that disagree are both kept, with who said each.

import { describeRun } from './ai-run.js';
import { priceUsageUsd, isFreeModel, thinkingTokensPerCall } from './llm.js';

export const SB_PUSH_PAGE_RANGE = Object.freeze({
  low: Object.freeze({ inputTokens: 500, outputTokens: 200 }),
  high: Object.freeze({ inputTokens: 5000, outputTokens: 2600 }),
});

/** The largest page count priced (a guard on the query, not a product limit). */
export const SB_ESTIMATE_MAX_PAGES = 100000;

const round6 = (n) => Math.round(n * 1e6) / 1e6;

/** One call's USD on `model`, through the one tier-aware pricer; null when unpriced. */
function oneCall(model, u) {
  const v = priceUsageUsd(model, { inputTokens: u.inputTokens, outputTokens: u.outputTokens, cachedReadTokens: 0, cacheWriteTokens: 0, calls: 1 });
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
}

/**
 * @param {{pages?: number}} a  the pending page count (an integer ≥ 0)
 * @param {{describe?: Function, price?: Function}} [deps] test seams
 * @returns {{
 *   needsKey: boolean, model?: string, modelLabel?: string, free?: boolean,
 *   costNote?: 'free'|'priced'|'price-not-published',
 *   push: null | {pages, usdLow, usdHigh, perPageLow, perPageHigh},
 *   assumption: {pushPage}
 * }}
 */
export function estimateSharedBrain(a, deps) {
  const d = deps || {};
  const describe = typeof d.describe === 'function' ? d.describe : describeRun;
  const free = typeof d.isFree === 'function' ? d.isFree : isFreeModel;
  const pages = Number.isInteger(a && a.pages) && a.pages >= 0 ? Math.min(a.pages, SB_ESTIMATE_MAX_PAGES) : 0;
  const run = describe({ job: 'shared-brain' }) || {};
  const out = {
    needsKey: run.needsKey === true,
    assumption: { pushPage: SB_PUSH_PAGE_RANGE },
    push: null,
  };
  if (out.needsKey) return out;
  out.model = run.model;
  out.modelLabel = run.modelLabel || run.model;
  out.free = run.free === true || (typeof run.model === 'string' && free(run.model));
  out.costNote = out.free ? 'free' : (run.costNote || 'price-not-published');
  if (out.free) {
    out.push = { pages, usdLow: 0, usdHigh: 0, perPageLow: 0, perPageHigh: 0 };
    return out;
  }
  const price = typeof d.price === 'function' ? d.price : oneCall;
  const lo = price(run.model, SB_PUSH_PAGE_RANGE.low);
  const hi = price(run.model, { ...SB_PUSH_PAGE_RANGE.high, outputTokens: SB_PUSH_PAGE_RANGE.high.outputTokens + thinkingTokensPerCall(run.model) });
  if (lo !== null && hi !== null) {
    out.push = {
      pages,
      perPageLow: round6(Math.min(lo, hi)),
      perPageHigh: round6(Math.max(lo, hi)),
      usdLow: round6(pages * Math.min(lo, hi)),
      usdHigh: round6(pages * Math.max(lo, hi)),
    };
    out.costNote = 'priced';
  } else {
    out.costNote = 'price-not-published';
  }
  return out;
}
