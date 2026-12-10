#!/usr/bin/env node
/**
 * test-map-selection-model.js — CN-24 Select and ask, the PURE half
 * (views/chat/selection-model.js; contract amendment 5, package F). OFFLINE.
 *
 *   §1 T2  the chip's truth line is truthLine(plan) — the plan's own counts, in words
 *   §2 T6  the ONE priced button's price is the plan's real prompt size priced by the
 *          app's pricer, re-priced on change; a tiered model at its tier
 *   §3     one domain per ask: the chat's pages, the rest named; the 200 cap said
 *   §4 T19 CN-24.11: a source outside the selection says so (both words), from the record
 *   §5     the instruction pre-filled; the alternatives replace it, never send
 *   §6     the button's states, decided in one place; the plan key is the send's fields
 *
 *   node scripts/test-map-selection-model.js
 */
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const url = (p) => pathToFileURL(join(ROOT, p)).href;
let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n' + t);

const SM = await import(url('src/public/next/views/chat/selection-model.js'));
const CM = await import(url('src/public/next/views/chat/model.js'));
const W = await import(url('src/public/next/shared/constellation/model.js'));

// ═════════════════════════════════════════════════════════════════════════
section('§1 T2 THE TRUTH LINE — the plan\'s own counts, in words');
// ═════════════════════════════════════════════════════════════════════════
{
  const fits = { full: 18, part: 0, titleOnly: 0, notSent: 0, missing: [], readPaths: [], inputTokens: 9000 };
  ok(SM.truthLine(fits) === 'All 18 read in full', '★ everything fits: "All 18 read in full"', SM.truthLine(fits));
  ok(SM.truthLine({ full: 1, part: 0, titleOnly: 0, notSent: 0 }) === 'Read in full', 'one page: "Read in full"');
  const big = { full: 31, part: 2, titleOnly: 87, notSent: 12 };
  ok(SM.truthLine(big) === '31 read in full · 2 in part · 87 by title only · +12 not sent', '★ 120 selected, not all fit: every part said, none folded away', SM.truthLine(big));
  ok(SM.truthLine({ full: 3, part: 0, titleOnly: 0, notSent: 0, missing: ['entities/gone.md'] }) === '3 read in full · 1 no longer in your wiki', 'a page that left the wiki is said (missing, as an array)');
  ok(SM.truthLine(fits, { project: true }) === 'All 18 read in full · + your project’s pages', '★ §6 Q2: a pinned project is said ("+ your project\'s notes"), never dropped silently');
  ok(SM.truthLine(fits, { outside: [{ label: 'Ocean Science', count: 4 }] }) === 'All 18 read in full · 4 in Ocean Science are not read', '★ CN-24.6: pages selected in another domain are said as not read');
  ok(SM.truthLine(null) === '' && SM.truthLine(undefined, { project: true }) === '', 'no plan: no line (the caller says "Checking what fits…")');
  // the line moves with the plan, exactly: every count from the plan, and only from it
  for (const k of ['full', 'part', 'titleOnly', 'notSent']) {
    const p = Object.assign({}, big, { [k]: big[k] + 5 });
    ok(SM.truthLine(p) !== SM.truthLine(big) && SM.truthLine(p).includes(String(big[k] + 5)), 'the line follows the plan\'s `' + k + '`');
  }
  // CN-24.10: the answer's head from its own record — the same words the plan said
  const rec = { count: 18, full: 18, part: 0, titleOnly: 0, notSent: 0 };
  ok(SM.selectedHeadline(rec, 8) === '18 selected · all 18 read in full · 8 quoted', '★ the map\'s head after the answer: "18 selected · all 18 read in full · 8 quoted"', SM.selectedHeadline(rec, 8));
  ok(SM.selectedSourcesHead(rec, 8) === 'Cited pages · 8 quoted · 18 selected, all 18 read in full', 'Sources\' head: "Cited pages · 8 quoted · 18 selected, all 18 read in full"');
  {
    // fix round C: the numbers add up — parse them back from the words
    const r2 = { count: 19, full: 19, part: 0, titleOnly: 0, notSent: 0, outside: [{ path: 'a.md', earlier: true }, { path: 'b.md', earlier: true }, { path: 'c.md' }] };
    const head = SM.selectedSourcesHead(r2, 5);
    ok(head === 'Cited pages · 5 quoted (2 from the earlier answer, 1 outside your selection) · 19 selected, all 19 read in full', '★ Sources\' head says where the quoted pages outside the selection came from', head);
    const m = /(\d+) quoted \((?:(\d+) from the earlier answer)?(?:, )?(?:(\d+) outside your selection)?\)/.exec(head);
    const extras = m ? (Number(m[2] || 0) + Number(m[3] || 0)) : -1;
    ok(m && extras === r2.outside.length && Number(m[1]) - extras === 2 && Number(m[1]) <= 19 + extras, 'the head adds up: extras parsed back from the words equal the record\'s outside pages');
    ok(SM.selectedSourcesHead(rec, 8) === 'Cited pages · 8 quoted · 18 selected, all 18 read in full', 'no outside pages: no parenthesis');
  }
  ok(SM.selectedHeadline({ count: 120, full: 31, part: 2, titleOnly: 87, notSent: 0 }, 6) === '120 selected · 31 read in full, 2 in part, 87 by title only · 6 quoted', 'a partial read is said in the head too');
  ok(SM.selectedHeadline(null, 3) === '' && SM.selectedSourcesHead({}, 3) === '', 'an answer with no record says nothing invented');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 T6 THE PRICE — the plan\'s prompt, the app\'s pricer, re-priced on change');
// ═════════════════════════════════════════════════════════════════════════
{
  // A pricer with a TIER: above 200,000 input tokens every token costs double
  // (the shape of a tiered model) — the real views/chat.js messageCostUsd is
  // the client mirror of llm.js priceUsageUsd; this one is its shape, exact.
  const calls = [];
  const price = (u) => {
    calls.push(u);
    const tier = u.inputTokens > 200000 ? 2 : 1;
    return (u.inputTokens * 1e-6 + u.outputTokens * 4e-6) * tier;
  };
  const entry = { id: 'm', input: 1, output: 4 };
  const plan = { inputTokens: 9000 };
  const r = SM.priceFromPlan(plan, entry, price);
  const lo = 9000 * 1e-6 + CM.TYPICAL_ANSWER_RANGE.low.outputTokens * 4e-6;
  const hi = 9000 * 1e-6 + CM.TYPICAL_ANSWER_RANGE.high.outputTokens * 4e-6;
  ok(r && Math.abs(r.low - lo) < 1e-12 && Math.abs(r.high - hi) < 1e-12, '★ T6: low/high = the pricer over the PLAN\'s inputTokens + the typical answer\'s output range', JSON.stringify(r));
  ok(calls.every((u) => u.inputTokens === 9000) && calls.some((u) => u.outputTokens === CM.TYPICAL_ANSWER_RANGE.low.outputTokens) && calls.some((u) => u.outputTokens === CM.TYPICAL_ANSWER_RANGE.high.outputTokens),
    '★ T6: never the composer\'s typical input (1,000 / 22,000 tokens) — the plan\'s prompt, at both ends', JSON.stringify(calls));
  // re-priced on change: a bigger plan, a bigger price
  const r2 = SM.priceFromPlan({ inputTokens: 40000 }, entry, price);
  ok(r2.low > r.low && r2.high > r.high, '★ a different plan is a different price (re-priced on change)');
  // a plan whose size differs from the typical answer's: the price differs from the typical range
  const typical = CM.typicalAnswerRange(entry, price);
  ok(Math.abs(typical.high - r.high) > 1e-9, 'CONTROL: the plan\'s price is not the composer\'s typical range (the mutation T6 names would equal it)');
  // a tiered model is priced at the tier its prompt falls in
  const r3 = SM.priceFromPlan({ inputTokens: 250000 }, entry, price);
  ok(Math.abs(r3.low - (250000 * 1e-6 + CM.TYPICAL_ANSWER_RANGE.low.outputTokens * 4e-6) * 2) < 1e-12, '★ a tiered model at the tier its prompt falls in (the pricer sees the plan\'s 250,000 tokens)');
  ok(SM.priceFromPlan(plan, { free: true }, price) === 'free', 'a free model: "free"');
  ok(SM.priceFromPlan(plan, entry, () => null) === null && SM.priceFromPlan({}, entry, price) === null && SM.priceFromPlan(plan, null, price) === null,
    'no readable price (no rate, no plan size, no model): null — the caller says so, never "$0"');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 ONE DOMAIN PER ASK (CN-24.6) — the chat\'s pages, the rest named; the 200 cap said');
// ═════════════════════════════════════════════════════════════════════════
{
  const refs = [
    { domain: 'fermentation', path: 'entities/wild-miso.md' },
    { domain: 'fermentation', path: 'concepts/koji.md' },
    { domain: 'ocean-science', path: 'entities/kelp.md' },
    { domain: 'fermentation', path: 'entities/wild-miso.md' },
    { domain: 'fermentation', path: '../secret.md' },
    { domain: 'fermentation', path: 'index.md' },
    { domain: 'ocean-science', path: 'concepts/tides.md' },
    { domain: 'fermentation', path: 'summaries/cellar-notes.md' },
  ];
  const p = SM.pinnedFromRefs(refs, 'fermentation');
  ok(JSON.stringify(p.pages) === JSON.stringify(['entities/wild-miso.md', 'concepts/koji.md', 'summaries/cellar-notes.md']), '★ only the chat\'s domain, wiki pages only, unique, in selection order (other domains stripped)', JSON.stringify(p.pages));
  ok(p.outside.length === 1 && p.outside[0].domain === 'ocean-science' && p.outside[0].count === 2, 'the other domain is counted, never read');
  ok(SM.outsideText(2, 'Ocean Science') === '2 in Ocean Science are not read' && SM.outsideText(1, 'Ocean Science') === '1 in Ocean Science is not read', 'said: "2 in Ocean Science are not read"');
  ok(SM.askInText('Ocean Science') === 'Ask in Ocean Science', '"Ask in Ocean Science ›"');
  ok(SM.chipText(18) === '18 pages from the map' && SM.chipText(1) === '1 page from the map', 'the chip: "18 pages from the map"');
  ok(SM.buttonLabel(18) === 'Ask about 18 pages' && SM.buttonLabel(1) === 'Ask about 1 page', 'the button: "Ask about 18 pages"');
  ok(SM.MAX_PINNED === 200 && /200 pages/.test(SM.overLimitText(231)) && /231 are selected/.test(SM.overLimitText(231)), '★ over 200 the reason says the cap and the count');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 T19 CN-24.11 — a source outside the selection says so, from the answer\'s record');
// ═════════════════════════════════════════════════════════════════════════
{
  const rec = { count: 3, outside: [{ path: 'entities/haloth.md', earlier: true }, { path: 'concepts/air.md', earlier: false }, { path: 7 }] };
  const words = { earlier: W.OUTSIDE_SELECTION_EARLIER, outside: W.OUTSIDE_SELECTION };
  const n = SM.outsideNotes(rec, words);
  ok(n.get('entities/haloth.md') === 'from the earlier answer, not in your selection', '★ quoted by an earlier answer in this conversation: "from the earlier answer, not in your selection"');
  ok(n.get('concepts/air.md') === 'not in your selection', '★ otherwise: "not in your selection"');
  ok(n.size === 2, 'a malformed record entry is skipped, never invented');
  ok(SM.outsideNotes(null, words).size === 0 && SM.outsideNotes({ count: 2 }, words).size === 0, 'an unpinned answer: no note');
  ok(SM.SEL_WORDS.composerLine === 'Reads only the pages you selected · may refer to earlier answers in this conversation', '★ the composer\'s line under a selection says the earlier answers may be referred to');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 THE INSTRUCTION (CN-24.7) — pre-filled and editable; alternatives replace it');
// ═════════════════════════════════════════════════════════════════════════
{
  const a = SM.suggestions({ hasQuestion: true, hasAnswer: true });
  ok(a.prefill === 'How does this part relate to my question?', '★ a chat with a question: "How does this part relate to my question?"');
  ok(a.alternatives.includes('What connects these?') && a.alternatives.includes('Summarise this part') && a.alternatives.includes('What is in these that the answer missed?'), 'three alternatives with an answer');
  const b = SM.suggestions({});
  ok(b.prefill === 'What connects these pages?' && !b.alternatives.includes('What is in these that the answer missed?'), 'a new conversation: "What connects these pages?"; no "missed" without an answer');
  ok(SM.isSuggested('') && SM.isSuggested(' Summarise this part ') && !SM.isSuggested('my own words'), 'the chip replaces only its own words (or nothing), never what the person wrote');
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 THE BUTTON\'S STATE, AND THE PLAN\'S KEY');
// ═════════════════════════════════════════════════════════════════════════
{
  const k = SM.planKey({ domain: 'f', pages: ['entities/a.md'], message: 'Q', model: 'm' });
  ok(SM.buttonState({ count: 3, plan: { full: 3 }, planKey: k, wantKey: k }) === 'ready', 'the plan for THIS selection and instruction: ready');
  ok(SM.buttonState({ count: 3, plan: { full: 3 }, planKey: k, wantKey: SM.planKey({ domain: 'f', pages: ['entities/a.md'], message: 'Q2', model: 'm' }) }) === 'checking', '★ the instruction changed: checking (an older plan never prices a newer ask)');
  ok(SM.buttonState({ count: 3, plan: null, planKey: null, wantKey: k }) === 'checking', 'no plan yet: checking');
  ok(SM.buttonState({ count: 201, plan: { full: 1 }, planKey: k, wantKey: k }) === 'over', '★ 201 pages: over (disabled, the reason shown)');
  ok(SM.buttonState({ count: 0 }) === 'empty' && SM.buttonState({ count: 2, failed: true }) === 'failed', 'nothing in this domain: empty; a failed plan: failed');
  // fix round A (F1): retired by name — "a different model is a different plan (its price differs)".
  // The prompt does not depend on the model (prepareTurn); the price is computed in the browser for
  // the model at the moment it is drawn, so a model pick (Ask again's included) never waits for a plan.
  ok(SM.planKey({ domain: 'f', pages: ['a'], message: 'Q', model: 'm', provider: 'gemini' }) === SM.planKey({ domain: 'f', pages: ['a'], message: 'Q', model: 'n', provider: 'anthropic' }),
    '★ F1: a different model or provider is the SAME plan (the prompt does not depend on it; the price is re-read for the model)');
  const base = { domain: 'f', pages: ['a'], message: 'Q', conversationId: 'c', style: 'balanced', project: null, scope: null };
  for (const [what, change] of [['the answer length', { style: 'long' }], ['the project', { project: 'p' }], ['the scope', { scope: 's' }], ['the conversation', { conversationId: 'd' }]]) {
    ok(SM.planKey(base) !== SM.planKey(Object.assign({}, base, change)), '★ F1: ' + what + ' shapes the prompt — a different plan');
  }
  ok(SM.planKey(Object.assign({}, base, { history: 2 })) !== SM.planKey(Object.assign({}, base, { history: 4 })),
    '★ F2: an answer that landed since (the thread is longer) is a different plan — a plan from before it never prices the send');
  ok(SM.planKey(Object.assign({}, base, { history: 4 })) === SM.planKey(Object.assign({}, base, { history: 4 })), 'F2 CONTROL: the same thread length is the same plan');
  ok(JSON.stringify(SM.pinnedOfQuestion({ role: 'user', pinned: { paths: ['entities/a.md', 3], origin: 'map-lasso' } })) === '["entities/a.md"]' && SM.pinnedOfQuestion({ role: 'user' }) === null, 'a question\'s pinned pages, from its own record');
}

console.log('\n' + '─'.repeat(60));
console.log(`Passed: ${pass}   Failed: ${fail}`);
if (fail) { console.log('❌ test-map-selection-model: ' + fail + ' failed'); process.exit(1); }
console.log('✅ test-map-selection-model: all green');
