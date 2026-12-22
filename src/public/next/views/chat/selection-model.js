// views/chat/selection-model.js — what an ask about pages SELECTED ON THE MAP
// says and costs (CN-24 Select and ask; contract amendment 5, package F).
//
// PURE: no DOM, no fetch, no state. views/chat/map.js (the controller) and
// views/chat/page.js (the markup) ask this module for every word the
// composer's chip says, the one truth line, the button's label and its price;
// scripts/test-map-selection-model.js runs the same functions in plain Node.
//
// ── THE PLAN IS THE SEND (CN-24.5) ──────────────────────────────────────────
// The truth line is said ONLY from the plan route's reply (POST
// /api/chat/:domain/plan), which the server computes with the SAME prompt
// builder the send uses — `truthLine(plan)` never guesses what fits. The
// answer's own record (`pinned` on the assistant message) uses the SAME
// counts, so the line before and the head after say the same thing.
//
// ── THE PRICE IS THE PLAN'S (CN-24.8) ───────────────────────────────────────
// `priceFromPlan` prices the plan's real prompt (`inputTokens`) plus the
// typical answer's output range with the app's OWN pricer (views/chat.js
// messageCostUsd, the client mirror of llm.js priceUsageUsd: a tiered model is
// priced at the tier its prompt falls in). Never the composer's typical input.

import { TYPICAL_ANSWER_RANGE } from './model.js';
import { thinkingAllowance } from '../../shared/answer-price.js';
import * as W from '../../shared/constellation/model.js';

/** At most this many pages may be asked about at once (the server's own cap). */
export const MAX_PINNED = 200;

/** A page an ask may read: one wiki page of the chat's domain (the server's rule). */
export const PINNED_PAGE_RE = /^(entities|concepts|summaries)\/[^/\\]+\.md$/;

/** The composer's words around a selection. */
export const SEL_WORDS = Object.freeze({
  edit: 'Edit',
  remove: 'Remove the selection',
  listLabel: 'The pages in your selection',
  removeOne: 'Remove from the selection',
  checking: 'Checking what fits…',
  composerLine: W.SELECTION_LINE,
  followUp: 'Ask a follow-up about these pages…',
  planFailed: 'Could not check what fits — try again in a moment',
  inFull: 'read in full',
  inPart: 'in part',
  byTitle: 'by title only',
  notSent: 'not sent',
  missing: 'no longer in the wiki',
  suggestLabel: 'Suggested instructions',
  projectNotes: '+ your project’s pages',
});

const countOk = (v) => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const cnt = (v) => (countOk(v) ? v : Array.isArray(v) ? v.length : 0);

/** "18 pages from the map" (the chip's words). */
export function chipText(count) {
  const n = countOk(count) ? count : 0;
  return plural(n, 'page', 'pages') + ' from the map';
}

/** The ONE priced button's label: "Ask about 18 pages". */
export function buttonLabel(count) {
  const n = countOk(count) ? count : 0;
  return 'Ask about ' + plural(n, 'page', 'pages');
}

/** Over the cap: the button is disabled and THIS sentence says why (never hidden). */
export const OVER_TITLE = 'Too many pages for one ask';
export function overLimitText(count) {
  return 'Up to ' + MAX_PINNED + ' pages can be asked about at once — ' + count + ' are selected. Remove some with Edit ›';
}

/**
 * The selection split for ONE ask (CN-24.6): the pages of the chat's domain
 * that are wiki pages (`pages`, in selection order, unique), and every other
 * domain's count (`outside`, the chip names them with "Ask in ‹domain› ›").
 *   refs   [{ domain, path, title? }]
 *   → { pages: [path], outside: [{ domain, count }], count }
 */
export function pinnedFromRefs(refs, domain) {
  const pages = [];
  const seen = new Set();
  const other = new Map();
  for (const r of Array.isArray(refs) ? refs : []) {
    if (!r || typeof r.path !== 'string' || typeof r.domain !== 'string') continue;
    if (r.domain !== domain) { other.set(r.domain, (other.get(r.domain) || 0) + 1); continue; }
    if (!PINNED_PAGE_RE.test(r.path) || seen.has(r.path)) continue;
    seen.add(r.path);
    pages.push(r.path);
  }
  const outside = [...other.entries()].map(([d, c]) => ({ domain: d, count: c }))
    .sort((a, b) => (a.domain < b.domain ? -1 : a.domain > b.domain ? 1 : 0));
  return { pages, outside, count: pages.length };
}

/** "4 in Ocean Science are not read" (a selection outside the chat's domain). */
export function outsideText(count, label) {
  return count + ' in ' + label + (count === 1 ? ' is' : ' are') + ' not read';
}

/** "Ask in Ocean Science ›" — opens Ask there with those pages selected. */
export function askInText(label) {
  return 'Ask in ' + label;
}

/**
 * The read counts of a plan or of an answer's record, said as one phrase:
 *   all fit          → "All 18 read in full" ("Read in full" for one page)
 *   some did not     → "31 read in full · 2 in part · 87 by title only · +12 not sent"
 * `sep` joins the parts (" · " in the chip, ", " inside a head).
 */
export function readCountsText(rec, sep) {
  const x = rec && typeof rec === 'object' ? rec : {};
  const full = cnt(x.full);
  const part = cnt(x.part);
  const title = cnt(x.titleOnly);
  const notSent = cnt(x.notSent);
  const missing = cnt(x.missing);
  const j = typeof sep === 'string' ? sep : ' · ';
  if (!part && !title && !notSent && !missing) {
    if (full === 0) return '';
    return full === 1 ? 'Read in full' : 'All ' + full + ' ' + SEL_WORDS.inFull;
  }
  const out = [];
  if (full) out.push(full + ' ' + SEL_WORDS.inFull);
  if (part) out.push(part + ' ' + SEL_WORDS.inPart);
  if (title) out.push(title + ' ' + SEL_WORDS.byTitle);
  if (notSent) out.push('+' + notSent + ' ' + SEL_WORDS.notSent);
  if (missing) out.push(missing + ' ' + SEL_WORDS.missing);
  return out.join(j);
}

/**
 * THE TRUTH LINE (CN-24.5): exactly what the ask will read, from the plan.
 *   plan  the plan route's reply ({ full, part, titleOnly, notSent, missing, … }), or null
 *   o     { outside: [{ label, count }], project: bool }
 *         — the selection outside this domain is said ("4 in Ocean Science are
 *         not read"); a pinned project's context block is said ("+ your
 *         project's notes"), never dropped silently (contract §6 Q2).
 * '' with no plan (the caller says "Checking what fits…").
 */
export function truthLine(plan, o) {
  if (!plan || typeof plan !== 'object') return '';
  const x = o || {};
  const parts = [];
  const counts = readCountsText(plan, ' · ');
  if (counts) parts.push(counts);
  if (x.project) parts.push(SEL_WORDS.projectNotes);
  for (const r of Array.isArray(x.outside) ? x.outside : []) {
    if (r && countOk(r.count) && r.count > 0) parts.push(outsideText(r.count, String(r.label || r.domain || '')));
  }
  return parts.join(' · ');
}

/**
 * The instruction the chip pre-fills, and the one-press alternatives (CN-24.7):
 * each REPLACES the text and sends nothing.
 *   o.hasQuestion  the chat already has a question → "How does this part relate to my question?"
 *   o.hasAnswer    the chat has an answer → also "What is in these that the answer missed?"
 */
export const SUGGESTIONS = Object.freeze({
  relate: 'How does this part relate to my question?',
  connects: 'What connects these pages?',
  connectsShort: 'What connects these?',
  summarise: 'Summarise this part',
  missed: 'What is in these that the answer missed?',
});
export function suggestions(o) {
  const x = o || {};
  const prefill = x.hasQuestion ? SUGGESTIONS.relate : SUGGESTIONS.connects;
  const alternatives = [SUGGESTIONS.connectsShort, SUGGESTIONS.summarise];
  if (x.hasAnswer) alternatives.push(SUGGESTIONS.missed);
  return { prefill, alternatives: alternatives.filter((s) => s !== prefill) };
}
/** Is `text` one the chip wrote (so a new selection may replace it)? */
export function isSuggested(text) {
  const t = typeof text === 'string' ? text.trim() : '';
  return t === '' || Object.values(SUGGESTIONS).indexOf(t) !== -1;
}

/**
 * The ONE priced button's price (CN-24.8): the plan's real prompt size plus
 * the typical answer's output range, priced by the app's own pricer.
 *   plan   the plan route's reply ({ inputTokens })
 *   entry  the next answer's model's catalogue entry ({ free?, … })
 *   price  (usage) → USD | null — views/chat.js messageCostUsd for that model
 *   → { low, high } | 'free' | null (no readable price: the caller says so, never "$0")
 */
export function priceFromPlan(plan, entry, price) {
  if (!entry || typeof entry !== 'object') return null;
  if (entry.free === true) return 'free';
  if (!plan || typeof plan !== 'object' || typeof price !== 'function') return null;
  const input = plan.inputTokens;
  if (typeof input !== 'number' || !Number.isFinite(input) || input < 0) return null;
  const one = (out) => {
    const v = price({ inputTokens: Math.round(input), outputTokens: out, cachedReadTokens: 0, cacheWriteTokens: 0 });
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
  };
  const low = one(TYPICAL_ANSWER_RANGE.low.outputTokens);
  const high = one(TYPICAL_ANSWER_RANGE.high.outputTokens + thinkingAllowance(entry));
  if (low === null || high === null) return null;
  return { low: Math.min(low, high), high: Math.max(low, high) };
}

/**
 * The button's state, decided in ONE place:
 *   'over'      more than MAX_PINNED pages: disabled, the reason shown
 *   'empty'     no page of this domain is selected: disabled
 *   'checking'  the plan for THIS selection and instruction has not arrived: disabled, "Checking what fits…"
 *   'failed'    the plan could not be had: disabled, said
 *   'ready'     priced from the plan
 */
export function buttonState(o) {
  const x = o || {};
  const n = countOk(x.count) ? x.count : 0;
  if (n > MAX_PINNED) return 'over';
  if (n === 0) return 'empty';
  if (x.failed) return 'failed';
  if (!x.plan || x.planKey !== x.wantKey) return 'checking';
  return 'ready';
}

/**
 * The key a plan answers: everything that shapes the PROMPT the send will
 * build — its pages, its instruction, the conversation and how long it is
 * (`history`: an answer that landed since is in the next prompt, so a plan
 * from before it is stale — fix round A, F2), the answer length, the project
 * and its scope. NOT the model or the provider: the prompt does not depend on
 * them (prepareTurn), and the price is computed in the browser for the model
 * the next answer runs on at the moment it is drawn (priceFromPlan), so a
 * model pick — Ask again's included — never waits for a plan (fix round A, F1).
 */
export function planKey(o) {
  const x = o || {};
  const h = Number.isInteger(x.history) && x.history >= 0 ? x.history : 0;
  return JSON.stringify([x.domain || '', Array.isArray(x.pages) ? x.pages : [], String(x.message || ''), x.conversationId || null,
    h, x.style || null, x.project || null, x.scope || null]);
}

/**
 * CN-24.11: a source of a pinned answer that is NOT in its selection says so,
 * on its row, in Simple AND Pro — "from the earlier answer, not in your
 * selection" when an earlier answer in this chat quoted it, else "not in your
 * selection". Words come from shared/constellation/model.js (the caller passes
 * them), so this module keeps no copy.
 *   rec    the assistant message's `pinned` record ({ outside: [{ path, earlier }] })
 *   words  { earlier, outside }
 *   → Map path → words
 */
export function outsideNotes(rec, words) {
  const out = new Map();
  const w = words || {};
  const list = rec && typeof rec === 'object' && Array.isArray(rec.outside) ? rec.outside : [];
  for (const o of list) {
    if (!o || typeof o.path !== 'string' || !o.path) continue;
    const t = o.earlier === true ? w.earlier : w.outside;
    if (typeof t === 'string' && t) out.set(o.path, t);
  }
  return out;
}

/**
 * An answer from a selection, in words (s3): the map's head "18 selected · all
 * 18 read · 8 quoted" and Sources' head "Sources · 8 quoted · 18 selected, all
 * 18 read". From the answer's own record, the same counts the plan said.
 */
export function selectedWords(rec) {
  const x = rec && typeof rec === 'object' ? rec : null;
  if (!x || !countOk(x.count)) return '';
  const counts = readCountsText(x, ', ');
  const lower = counts ? counts.charAt(0).toLowerCase() + counts.slice(1) : '';
  return x.count + ' selected' + (lower ? ', ' + lower : '');
}
export function selectedHeadline(rec, quoted) {
  const s = selectedWords(rec);
  if (!s) return '';
  return s.replace(', ', ' · ') + ' · ' + (countOk(quoted) ? quoted : 0) + ' quoted';
}
export function selectedSourcesHead(rec, quoted) {
  const s = selectedWords(rec);
  if (!s) return '';
  return 'Cited pages · ' + (countOk(quoted) ? quoted : 0) + ' quoted' + quotedOutsideNote(rec) + ' · ' + s;
}
/**
 * Fix round C: the quoted count includes pages that were NOT in the selection
 * (rec.outside), so beside "19 selected, all 19 read in full" a bare "5 quoted"
 * does not add up. Say where the extras came from, in the "(N from …)" pattern:
 * " (2 from the earlier answer)", " (1 outside your selection)", or both.
 */
export function quotedOutsideNote(rec) {
  const list = rec && typeof rec === 'object' && Array.isArray(rec.outside) ? rec.outside : [];
  let earlier = 0; let other = 0;
  for (const o of list) {
    if (!o || typeof o.path !== 'string' || !o.path) continue;
    if (o.earlier === true) earlier++; else other++;
  }
  const parts = [];
  if (earlier) parts.push(earlier + ' from the earlier answer');
  if (other) parts.push(other + ' outside your selection');
  return parts.length ? ' (' + parts.join(', ') + ')' : '';
}

/** The pages an earlier user message was asked about (its `pinned.paths`), or null. */
export function pinnedOfQuestion(m) {
  const p = m && m.role === 'user' && m.pinned && typeof m.pinned === 'object' ? m.pinned : null;
  return p && Array.isArray(p.paths) ? p.paths.filter((x) => typeof x === 'string') : null;
}
