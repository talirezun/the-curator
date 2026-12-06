/**
 * test-next-chat-copy.js — OFFLINE suite for two things a user asked for in
 * the Chat view:
 *
 *   §1–§5  THE ANSWER'S COPY. Since the Ask answer redesign (CONTRACT
 *          Amendment 6, package H) it is the kit's secondary "Copy" button on
 *          the answer's action row (views/chat/answer-parts.js
 *          answerActionsHtml), and the clipboard mechanics live in
 *          views/chat/answer-actions.js (copyText, markCopyOutcome,
 *          wireAnswerBody's `data-ans-copy`), moved out of views/chat.js. It
 *          still puts that message's own MARKDOWN on the clipboard.
 *   §6–§7  THE COST BREAKDOWN'S MISSING HALF. A user compared two answers to
 *          the same question — Sonnet 5 "$0.10" against Flash Lite 2.5
 *          "$0.0024", 41.7x — where the price table implies about 21x. The
 *          rest is adaptive thinking billed inside `output_tokens`, and the
 *          breakdown behind the figure ("19250 in / 6150 out tokens") could
 *          not say so because `normalizeReportedUsage` dropped the one field
 *          that knows: `reasoningTokens`.
 *
 * RETIRED BY NAME (package H, Amendment 6 §5): §1's `chat-copy-btn` markup
 * pins ("a real <button … class=\"chat-copy-btn", the icon-only QUESTION
 * control, "Copy question", data-copy-msg, data-px="13"), §2's
 * copyControlHtml(i, kind, m) table (whether an answer HAS a copy is now the
 * caller's `copy` flag, pinned in §2 below), §5's renderThreadOnly pins (both
 * roles carry a copy, never the streaming bubble — the question's glyph is
 * gone by the owner's decision, and the thread is views/chat.js's, held by
 * test-chat-page) and §5b's `.chat-copy-btn` CSS pins (resting visibility,
 * press scale, the ::before --hit-min extender): the control is a kit button,
 * whose face and 28 px target are shared/button.css's.
 *
 * TECHNIQUE. Everything here EXECUTES the shipped functions — the real
 * modules (test-helpers/answer-modules.js), a fake button and a fake
 * clipboard, an injected clock. The cost half lifts views/chat.js functions by
 * brace matching; a desync THROWS rather than degrading into a green suite.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './test-helpers/net-globals.js'; // v3.99.2: the real net.js helpers, visible to lifted view functions
import { loadAnswerModules } from './test-helpers/answer-modules.js';
const { AP, AA } = await loadAnswerModules();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHAT_JS = path.join(ROOT, 'src/public/next/views/chat.js');
const BRAIN_CHAT = path.join(ROOT, 'src/brain/chat.js');
const chatSrc = readFileSync(CHAT_JS, 'utf8');
const brainSrc = readFileSync(BRAIN_CHAT, 'utf8');

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
}
function eq(a, b, label) { ok(a === b, `${label} (got ${JSON.stringify(a)}, expected ${JSON.stringify(b)})`); }
// v3.72.0 (truth audit F2): a message with no recorded `priced` is priced at
// TODAY's catalogue, and the token breakdown says so in its last sentence.
const TODAY = '. At today\u2019s price: this answer was written before prices were recorded with each answer.';
function section(t) { console.log(`\n${t}`); }

// ── Extraction (brace-matched; a desync fails LOUDLY) ─────────────────────
function extractFunction(src, name, where) {
  const marker = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(src);
  if (!m) throw new Error(`extractFunction: "${name}" not found in ${where}`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start), depth = 0;
  for (; p < src.length; p++) {
    if (src[p] === '(') depth++;
    else if (src[p] === ')') { depth--; if (depth === 0) { p++; break; } }
  }
  let i = src.indexOf('{', p);
  if (i === -1) throw new Error(`extractFunction: "${name}" has no body`);
  depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const out = src.slice(start, i).replace(/^export\s+/, '');
  if (!/\n\}$/.test(out)) throw new Error(`extractFunction: "${name}" extraction desynced`);
  return out;
}
/**
 * Strip comments from JavaScript. Deliberately crude — it can also blank a
 * `//` inside a string literal — and that is safe in ONE direction only: it
 * can make an assertion demand MORE than it needs, never less. Every use of it
 * below is paired with a CONTROL.
 */
function stripJsComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
const iconStub = (n, px) => `<svg data-icon="${n}" data-px="${px}"></svg>`;

// ═══════════════════════════════════════════════════════════════════════════
section('§0  Harness self-check — this suite can fail');
// ═══════════════════════════════════════════════════════════════════════════
{
  ok(true === true, 'control: ok() passes a true condition');
  let sawThrow = false;
  try { extractFunction(chatSrc, 'noSuchFunctionAnywhere', 'chat.js'); } catch { sawThrow = true; }
  ok(sawThrow, 'control: a missing extraction THROWS rather than yielding an empty, always-green subject');
  ok(typeof AA.copyText === 'function' && typeof AA.markCopyOutcome === 'function' && typeof AA.wireAnswerBody === 'function',
    'control: the real answer-actions module loaded');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1  The control is the kit\'s "Copy" button, with its live region beside it');
// ═══════════════════════════════════════════════════════════════════════════
{
  const a = AP.answerActionsHtml({ index: 3, copy: true, reask: true, map: 'off', costHtml: '$0.002' });
  const btn = (a.match(/<button[^>]*data-ans-copy="3"[^>]*>[\s\S]*?<\/button>/) || [''])[0];
  ok(!!btn, 'the answer\'s Copy is a real <button> carrying its message INDEX (data-ans-copy), the handle the press resolves text through');
  ok(/data-kit-btn="secondary"/.test(btn) && /data-kit-size="sm"/.test(btn), '…drawn by the kit: a secondary button at 28 px');
  ok(!/\bdisabled\b/.test(btn), '…and never disabled');
  ok(/data-icon="copy"/.test(btn) && />Copy<\/span>/.test(btn), '…with the shared `copy` glyph and the one word "Copy"');
  ok(!/title=/.test(btn), 'NO title= — a tooltip is the hover-only carrier this repo has been removing since v3.20.0');
  ok(!/chat-copy-btn|chat-copy-word|chat-copy-glyph/.test(a), 'no retired chat-copy-* class anywhere on the row');
  ok(a.indexOf('data-copy-status') > a.indexOf(btn) + btn.length - 1, 'the aria-live region is a SIBLING after the button, never inside it');
  ok(/<span class="visually-hidden" role="status" aria-live="polite" data-copy-status><\/span>/.test(a),
    '…polite, and EMPTY until something is copied');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2  It is offered only where there is something to copy');
// ═══════════════════════════════════════════════════════════════════════════
{
  ok(!/data-ans-copy/.test(AP.answerActionsHtml({ index: 0, copy: false, reask: true, costHtml: '$0.002' })), 'copy: false → no Copy button');
  ok(!/data-ans-copy/.test(AP.answerActionsHtml({ index: 0, copy: true, reask: true, failed: true })), 'a FAILED turn has no Copy (Ask again only)');
  ok(/data-ans-copy="0"/.test(AP.answerActionsHtml({ index: 0, copy: true })), 'CONTROL: index 0 IS valid — the first answer in a thread is copyable');
  for (const [label, bad] of [['negative', -1], ['fractional', 1.5], ['NaN', NaN], ['a string', '2']]) {
    ok(/data-ans-copy="0"/.test(AP.answerActionsHtml({ index: bad, copy: true })), `a ${label} index never reaches the markup (it is read as 0, never interpolated)`);
  }
}

// ─────────────────────────────────────────────────────────────────────────
// The behaviour sandbox: the REAL press path (wireAnswerBody → copyText →
// markCopyOutcome) against a fake button, a fake clipboard, an injected clock.
// ─────────────────────────────────────────────────────────────────────────
const timers = [];
globalThis.setTimeout = ((orig) => (fn, ms) => { if (ms === AA.COPY_FEEDBACK_MS) { timers.push({ fn, ms }); return timers.length; } return orig(fn, ms); })(globalThis.setTimeout);
globalThis.clearTimeout = ((orig) => (id) => { if (typeof id === 'number' && timers[id - 1]) timers[id - 1].cancelled = true; else orig(id); })(globalThis.clearTimeout);
const runTimers = () => timers.filter((t) => !t.cancelled && !t.ran).forEach((t) => { t.ran = true; t.fn(); });

function makeButton(i = 0) {
  const svg = { _html: '<svg data-icon="copy"></svg>', get outerHTML() { return this._html; }, set outerHTML(v) { this._html = v; } };
  const status = { textContent: '' };
  const classes = new Set();
  const attrs = { 'data-ans-copy': String(i) };
  const btn = {
    svg, status, disabled: false,
    attrs,
    hasAttribute: (n) => n in attrs,
    getAttribute: (n) => attrs[n],
    querySelector: (s) => (s === 'svg' ? svg : null),
    closest: (s) => (/\[data-ans-copy\]/.test(s) ? btn : null),
    classList: { add: (...c) => c.forEach((x) => classes.add(x)), remove: (...c) => c.forEach((x) => classes.delete(x)), has: (c) => classes.has(c) },
  };
  btn.parentNode = { querySelector: (s) => (s === '[data-copy-status]' ? status : null) };
  return btn;
}
function makeThread(thread) {
  const handlers = [];
  const el = { addEventListener: (t, fn) => handlers.push(fn), removeEventListener: () => {}, contains: () => true };
  AA.wireAnswerBody(el, { thread: () => thread });
  return { press: (btn) => handlers.forEach((h) => h({ target: btn })) };
}
const written = [];
function setClipboard(mode) {
  const nav = mode === 'none' ? {} : { clipboard: { writeText: (t) => { written.push(t); return mode === 'reject' ? Promise.reject(new Error('nope')) : Promise.resolve(); } } };
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true, writable: true });
}
const settle = () => new Promise((r) => setImmediate(r));

// ═══════════════════════════════════════════════════════════════════════════
section('§3  Pressing it writes the message MARKDOWN, then confirms, then resets');
// ═══════════════════════════════════════════════════════════════════════════
{
  setClipboard('ok');
  const MD = '1. **Attention is scarce**\n[source: summaries/x.md]\n\n2. Second';
  const t = makeThread([{ role: 'assistant', content: MD }]);
  const btn = makeButton(0);
  written.length = 0; timers.length = 0;
  t.press(btn);
  await settle();
  eq(written.length, 1, 'exactly one clipboard write');
  eq(written[0], MD, 'and it is the RAW MARKDOWN the model wrote — citations as written, not the rendered HTML');
  ok(/data-copy-glyph="ok"/.test(btn.svg.outerHTML), 'the glyph flips to a check, in place (same 15 px box: nothing on the row moves)');
  ok(btn.classList.has('is-copied') && !btn.classList.has('is-failed'), '…and the copied class is on');
  eq(btn.status.textContent, 'Copied', 'the live region says "Copied" for a reader who cannot see the glyph');
  eq(timers.length, 1, 'one reset timer was scheduled');
  ok(AA.COPY_FEEDBACK_MS >= 1000 && AA.COPY_FEEDBACK_MS <= 3000, `…at COPY_FEEDBACK_MS (${AA.COPY_FEEDBACK_MS} ms), inside the ~1.5 s band`);
  runTimers();
  eq(btn.svg.outerHTML, '<svg data-icon="copy"></svg>', 'after the timer the glyph is the copy icon again');
  ok(!btn.classList.has('is-copied'), '…the class is off');
  eq(btn.status.textContent, '', '…and the live region is CLEARED — a region still saying "Copied" is a stale claim');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4  A refusal is SHOWN, not swallowed');
// ═══════════════════════════════════════════════════════════════════════════
{
  setClipboard('reject');
  const b1 = makeButton(0);
  makeThread([{ role: 'assistant', content: 'x' }]).press(b1);
  await settle();
  ok(/data-copy-glyph="fail"/.test(b1.svg.outerHTML), 'a rejected write shows the alert glyph');
  ok(b1.classList.has('is-failed') && !b1.classList.has('is-copied'), '…and the failed class, never the copied one');
  eq(b1.status.textContent, 'Could not copy', '…and says so in the live region');

  setClipboard('none');
  const b2 = makeButton(0);
  let threw = false;
  written.length = 0;
  try { makeThread([{ role: 'assistant', content: 'x' }]).press(b2); } catch { threw = true; }
  await settle();
  ok(!threw, 'a host with no Clipboard API does not throw out of a press');
  ok(b2.classList.has('is-failed'), '…it reports the failure');
  eq(written.length, 0, '…and nothing was written');
  ok(await AA.copyText('x') === false, 'copyText resolves false (never rejects) with no Clipboard API');

  setClipboard('ok');
  const b3 = makeButton(5);
  written.length = 0;
  makeThread([]).press(b3);
  await settle();
  eq(written.length, 0, 'an index that no longer resolves writes nothing');
  ok(b3.classList.has('is-failed'), '…and says so rather than silently doing nothing');

  const b4 = makeButton(0);
  timers.length = 0;
  const t4 = makeThread([{ role: 'assistant', content: 'x' }]);
  t4.press(b4); await settle();
  t4.press(b4); await settle();
  eq(timers.filter((t) => !t.cancelled).length, 1, 'a second press cancels the first reset timer rather than stacking one on top of it');
  runTimers();
  eq(b4.svg.outerHTML, '<svg data-icon="copy"></svg>', '…and the glyph that comes back is the ORIGINAL, not the check it replaced');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5  The caller\'s own copy wins, and a disabled press does nothing');
// ═══════════════════════════════════════════════════════════════════════════
{
  setClipboard('ok');
  const calls = [];
  const handlers = [];
  const el = { addEventListener: (t, fn) => handlers.push(fn), removeEventListener: () => {}, contains: () => true };
  AA.wireAnswerBody(el, { thread: () => [{ content: 'x' }], copy: (i, b) => calls.push([i, b]) });
  const b = makeButton(0);
  written.length = 0;
  handlers.forEach((h) => h({ target: b }));
  await settle();
  ok(calls.length === 1 && calls[0][0] === 0 && calls[0][1] === b && written.length === 0, 'deps.copy(i, btn) is called instead of the default write');
  AA.wireAnswerBody(el, { thread: () => [{ content: 'x' }] });
  ok(handlers.length === 1, 'a second wireAnswerBody on the same element REPLACES the deps, it never binds a second listener');
  b.disabled = true; written.length = 0;
  handlers.forEach((h) => h({ target: b })); await settle();
  eq(written.length, 0, 'a disabled control does nothing');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6  The store KEEPS reasoningTokens — optionally, and never as a zero');
// ═══════════════════════════════════════════════════════════════════════════
/* src/brain/chat.js's `normalizeReportedUsage` is an explicit allow-list. It
   kept four fields and dropped the fifth, so the breakdown under a dollar
   figure could not account for reasoning the provider had billed inside
   `output_tokens`. It must stay OPTIONAL: Anthropic reports no such count and
   Gemini's normalizer does not surface one, so requiring it would return null
   for those providers and delete every cost figure in the app. */
{
  const store = new Function(
    extractFunction(brainSrc, 'normalizeReportedUsage', 'src/brain/chat.js') + '\n' +
    'return { normalizeReportedUsage };')();
  const { normalizeReportedUsage } = store;
  const FOUR = { inputTokens: 19250, outputTokens: 6150, cachedReadTokens: 0, cacheWriteTokens: 0 };

  const kept = normalizeReportedUsage({ ...FOUR, reasoningTokens: 4900 });
  eq(kept.reasoningTokens, 4900, 'a reported reasoning count is KEPT (it was dropped before this change)');
  eq(Object.keys(kept).join(','), 'inputTokens,outputTokens,cachedReadTokens,cacheWriteTokens,reasoningTokens',
    '…as a fifth field appended to the four, in a fixed order');

  const anthropic = normalizeReportedUsage(FOUR);
  ok(anthropic !== null, 'a payload with NO reasoning field still normalises — Anthropic and Gemini emit none');
  ok(!('reasoningTokens' in anthropic),
    '…and the field is OMITTED rather than written as 0, so "not reported" stays distinct from "none"');

  for (const bad of [null, undefined, NaN, Infinity, -1, '4900', {}]) {
    const r = normalizeReportedUsage({ ...FOUR, reasoningTokens: bad });
    ok(r !== null, `a malformed reasoningTokens (${JSON.stringify(bad)}) does NOT destroy the usage record`);
    ok(!('reasoningTokens' in r), '…it is simply omitted');
  }
  eq(normalizeReportedUsage({ ...FOUR, reasoningTokens: 0 }).reasoningTokens, 0,
    'a reported ZERO is a report and is kept — the renderer decides what to print');

  // The four required fields keep their all-or-nothing rule.
  ok(normalizeReportedUsage({ inputTokens: 1, outputTokens: 1, cachedReadTokens: 0, reasoningTokens: 5 }) === null,
    'CONTROL: a MISSING required field still refuses the whole record — reasoning did not loosen that');
  ok(normalizeReportedUsage({ inputTokens: 0, outputTokens: 0, cachedReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 7 }) === null,
    'CONTROL: the {0,0,0,0} "provider told us nothing" sentinel is still refused');

  // The stale comment this change also corrected: the caps had tripled and the
  // comment beside them still quoted the old three.
  ok(!/concise 4096 \/ balanced 8192 \/ comprehensive 12288/.test(brainSrc),
    'the stale "concise 4096 / balanced 8192 / comprehensive 12288" comment is gone');
  for (const n of ['12288', '16384', '20480']) {
    ok(new RegExp('maxTokens: ' + n).test(brainSrc), `CONTROL: RESPONSE_STYLES really does carry ${n}`);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7  The breakdown names the hidden reasoning, and the scope');
// ═══════════════════════════════════════════════════════════════════════════
{
  const view = new Function('escapeHtml', 'formatUsdHonest', 'icon', 'resolveChatModel',
    extractFunction(chatSrc, 'messageUsageTokens', 'chat.js') + '\n' +
    extractFunction(chatSrc, 'cacheMultipliers', 'chat.js') + '\n' +
    extractFunction(chatSrc, 'messageCostUsd', 'chat.js') + '\n' +
    extractFunction(chatSrc, 'costMarkHtml', 'chat.js') + '\n' +
    extractFunction(chatSrc, 'assistantCostHtml', 'chat.js') + '\n' +
    'return { messageUsageTokens, assistantCostHtml };')(
    (s) => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
    (n) => '$' + n.toFixed(2),
    iconStub,
    // One priced model, resolved the way the real catalogue would.
    (id) => (id === 'anthropic/claude-sonnet-5' ? { entry: { id, label: 'Sonnet 5', input: 2, output: 10 } } : null),
  );
  const { messageUsageTokens, assistantCostHtml } = view;
  const MSG = (usage) => ({ role: 'assistant', content: 'a', model: 'anthropic/claude-sonnet-5', usage });
  const panelText = (h) => {
    const i = h.indexOf('class="chat-cost-panel"');
    return h.slice(h.indexOf('>', i) + 1, h.indexOf('</div>', i));
  };

  // The gate first: the view must carry the field through, or nothing below
  // can be rendered.
  eq(messageUsageTokens(MSG({ inputTokens: 1, outputTokens: 1, cachedReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 9 })).reasoningTokens,
    9, 'messageUsageTokens carries reasoningTokens through to the renderer');
  ok(!('reasoningTokens' in messageUsageTokens(MSG({ inputTokens: 1, outputTokens: 1, cachedReadTokens: 0, cacheWriteTokens: 0 }))),
    '…and omits it when the provider reported none');

  // THE REPORTED NUMBERS.
  const withReasoning = assistantCostHtml(
    MSG({ inputTokens: 19250, outputTokens: 6150, cachedReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 4900 }), {}, 0);
  const text = panelText(withReasoning);
  // v3.72.0 (truth audit F2): a message with no recorded `priced` is priced
  // at TODAY's catalogue, and the breakdown says so in its last sentence.
  eq(text, 'This answer: 19,250 in / 6,150 out tokens, of which 4,900 reasoning the model did not show' + TODAY,
    'the breakdown states the hidden reasoning that doubles the bill');
  ok(text.startsWith('This answer:'),
    '…and names the SCOPE, because a later turn costs more only by re-sending the earlier ones');
  ok(withReasoning.includes('title="This answer: 19,250 in / 6,150 out tokens, of which 4,900 reasoning the model did not show' + TODAY + '"'),
    'the tooltip on the focusable control is the SAME string — one variable, so they cannot disagree');

  const noReasoning = panelText(assistantCostHtml(
    MSG({ inputTokens: 998, outputTokens: 247, cachedReadTokens: 0, cacheWriteTokens: 0 }), {}, 0));
  eq(noReasoning, 'This answer: 998 in / 247 out tokens' + TODAY,
    'a provider that reports no reasoning gets no reasoning clause');
  ok(!/reasoning/.test(noReasoning),
    '…and is never told "0 reasoning", which would be a claim the app cannot make');
  eq(panelText(assistantCostHtml(
    MSG({ inputTokens: 998, outputTokens: 247, cachedReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0 }), {}, 0)),
    'This answer: 998 in / 247 out tokens' + TODAY,
    'a reported ZERO prints nothing either — there is nothing hidden to disclose');

  // The cache clauses are unchanged and still conditional.
  eq(panelText(assistantCostHtml(
    MSG({ inputTokens: 1000, outputTokens: 200, cachedReadTokens: 512, cacheWriteTokens: 64, reasoningTokens: 100 }), {}, 0)),
    'This answer: 1,000 in / 200 out / 512 cached / 64 cache write tokens, of which 100 reasoning the model did not show' + TODAY,
    'cached and cache-write clauses still appear, before the reasoning clause');

  // The figure itself is untouched by any of this.
  ok(/>\$0\.06</.test(withReasoning) || /\$\d/.test(withReasoning),
    'CONTROL: the dollar figure is still rendered — the breakdown was widened, not the price');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8  Gemini reports a count; Anthropic does not, and says so');
// ═══════════════════════════════════════════════════════════════════════════
/* The disclosure has to cover the case that prompted it, and that case is
   Sonnet 5 on Anthropic — where there is no count to show. Two halves:
   §8a  Gemini's `thoughtsTokenCount` is surfaced ADDITIVELY, proven by
        executing the real normalizer over one payload with and without it and
        requiring the four BILLED fields, and the price computed from them, to
        be byte-identical — and by running the REAL ingest accumulator over
        both and requiring its totals not to move.
   §8b  On Anthropic the clause is stated WITHOUT a number, gated on llm.js's
        MEASURED per-model `thinks` flag rather than a hand-written list. */
{
  const llmSrc = readFileSync(path.join(ROOT, 'src/brain/llm.js'), 'utf8');
  const ingestSrc = readFileSync(path.join(ROOT, 'src/brain/ingest.js'), 'utf8');
  const norm = new Function(
    extractFunction(llmSrc, 'normalizeGeminiUsage', 'llm.js') + '\n' +
    extractFunction(llmSrc, 'normalizeAnthropicUsage', 'llm.js') + '\n' +
    'return { normalizeGeminiUsage, normalizeAnthropicUsage };')();

  const BASE = { promptTokenCount: 19250, candidatesTokenCount: 6150, cachedContentTokenCount: 512 };
  const without = norm.normalizeGeminiUsage(BASE);
  const with_ = norm.normalizeGeminiUsage({ ...BASE, thoughtsTokenCount: 4900 });

  eq(with_.reasoningTokens, 4900, '§8a Gemini\'s thoughtsTokenCount is surfaced as reasoningTokens');
  eq(without.reasoningTokens, 0, '§8a …and is 0 when the call did no thinking (Gemini genuinely reports none)');

  // ADDITIVE — the four BILLED fields, byte-identical either way.
  const billed = (x) => JSON.stringify([x.inputTokens, x.outputTokens, x.cachedReadTokens, x.cacheWriteTokens]);
  eq(billed(with_), billed(without),
    '§8a the four billed counts are byte-identical with and without thoughtsTokenCount');
  eq(billed(with_), JSON.stringify([18738, 6150, 512, 0]),
    '§8a CONTROL: …and they are the values the pre-existing arithmetic produced (input still has cached subtracted)');
  // The priced cost, from those four, cannot move either.
  const price = (x) => (x.inputTokens / 1e6) * 0.10 + (x.outputTokens / 1e6) * 0.40 +
    (x.cachedReadTokens / 1e6) * 0.01 + (x.cacheWriteTokens / 1e6) * 0.125;
  eq(price(with_), price(without), '§8a the cost computed from them is unchanged to the last digit');

  // THE REAL INGEST ACCUMULATOR. `accumulateUsage` in src/brain/ingest.js is
  // where a per-call usage payload becomes a running spend total; if a fifth
  // key could move that, this change would be a money change.
  const accSrc = /totals\.calls\+\+;[\s\S]{0,400}?cacheWriteTokens\s*\+=[^\n]*\n/.exec(ingestSrc);
  ok(!!accSrc, '§8a CONTROL: the real accumulator body was found in src/brain/ingest.js');
  const runTotals = (usage) => {
    const totals = { calls: 0, inputTokens: 0, outputTokens: 0, cachedReadTokens: 0, cacheWriteTokens: 0 };
    const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    new Function('totals', 'r', 'num', accSrc[0])(totals, usage, num);
    return JSON.stringify(totals);
  };
  eq(runTotals(with_), runTotals(without),
    '§8a the REAL ingest accumulator produces identical totals from both payloads');
  ok(!/reasoningTokens/.test(accSrc[0]),
    '§8a …because it sums four NAMED fields and never spreads the object');

  // ANTHROPIC emits no such field at all.
  const anth = norm.normalizeAnthropicUsage({ input_tokens: 19250, output_tokens: 6150 });
  ok(!('reasoningTokens' in anth),
    '§8b the Anthropic normalizer emits NO reasoning field — the API reports none');
  // COMMENT-STRIPPED, because the function's OWN prose explains why it does not
  // emit `reasoningTokens: 0` — and a raw scan is satisfied by that explanation,
  // the exact shape v3.54.0 records (`test-next-sharedbrain-admin.js` asserted
  // over raw text and was satisfied by a comment recording a deletion).
  ok(!/reasoningTokens:\s*0/.test(stripJsComments(extractFunction(llmSrc, 'normalizeAnthropicUsage', 'llm.js'))),
    '§8b …and specifically does not fake one as 0, which would print "0 reasoning" over an answer that reasoned');
  ok(/reasoningTokens: 0/.test(extractFunction(llmSrc, 'normalizeAnthropicUsage', 'llm.js')),
    '§8b CONTROL: the stripper is doing work — that string IS present, in the comment that explains the decision');

  // ── §8b — THE WORDED CLAUSE, gated on the MEASURED flag ────────────────
  const view = new Function('escapeHtml', 'formatUsdHonest', 'icon', 'resolveChatModel',
    extractFunction(chatSrc, 'messageUsageTokens', 'chat.js') + '\n' +
    extractFunction(chatSrc, 'cacheMultipliers', 'chat.js') + '\n' +
    extractFunction(chatSrc, 'messageCostUsd', 'chat.js') + '\n' +
    extractFunction(chatSrc, 'costMarkHtml', 'chat.js') + '\n' +
    extractFunction(chatSrc, 'assistantCostHtml', 'chat.js') + '\n' +
    'return { assistantCostHtml };')(
    (s) => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
    (n) => '$' + n.toFixed(2), iconStub,
    // The measured table, in miniature: one model that thinks and one that does
    // not, exactly as llm.js records them — sonnet-5 thinks 7/7, opus-5 thinks
    // 0/3, one release apart. A hand-written "Sonnet 5 / Opus 5" list would be
    // wrong about the second, which is why the gate reads the flag.
    (id) => ({
      'claude-sonnet-5': { entry: { id, label: 'Sonnet 5', input: 2, output: 10, thinks: true } },
      'claude-opus-5': { entry: { id, label: 'Opus 5', input: 5, output: 25, thinks: false } },
      'claude-haiku-4-5': { entry: { id, label: 'Haiku 4.5', input: 1, output: 5, thinks: false } },
    }[id] || null),
  );
  // The panel body is HTML SOURCE — `costMarkHtml` escapes the title, so an
  // apostrophe is `&#39;` on the way in and an apostrophe on the screen. These
  // assertions are about what a reader SEES, so the entities are decoded back.
  const panelText = (h) => {
    const i = h.indexOf('class="chat-cost-panel"');
    return h.slice(h.indexOf('>', i) + 1, h.indexOf('</div>', i))
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  };
  const ANTH = { inputTokens: 19250, outputTokens: 6150, cachedReadTokens: 0, cacheWriteTokens: 0 };
  const say = (model, usage) => panelText(view.assistantCostHtml(
    { role: 'assistant', content: 'a', model, usage }, {}, 0));

  const NOTE = '. "Out" includes the model\'s hidden reasoning; this provider does not report how much';
  eq(say('claude-sonnet-5', ANTH), 'This answer: 19,250 in / 6,150 out tokens' + NOTE + TODAY,
    '§8b a THINKING model with no reported count states the fact without a number');
  eq(say('claude-opus-5', ANTH), 'This answer: 19,250 in / 6,150 out tokens' + TODAY,
    '§8b a model measured NOT to reason by default gets nothing extra — and opus-5 is exactly that model, released AFTER sonnet-5');
  eq(say('claude-haiku-4-5', ANTH), 'This answer: 19,250 in / 6,150 out tokens' + TODAY,
    '§8b …nor does the cheap default');
  ok(!/\b0\b.*reasoning/.test(say('claude-sonnet-5', ANTH)),
    '§8b the note carries NO number — inventing one would be worse than the silence it replaces');

  // A REPORTED count wins: the day a provider starts reporting one, the number
  // replaces the apology with no second edit.
  eq(say('claude-sonnet-5', { ...ANTH, reasoningTokens: 4900 }),
    'This answer: 19,250 in / 6,150 out tokens, of which 4,900 reasoning the model did not show' + TODAY,
    '§8b a reported count REPLACES the worded note rather than joining it');
  ok(!say('claude-sonnet-5', { ...ANTH, reasoningTokens: 4900 }).includes('does not report'),
    '§8b …so the app never says "we do not know" beside a figure it does know');
  /* WHAT ENFORCES THAT, stated rather than assumed: the TERNARY, not the
     `!u.reasoningTokens` term in `unreportedReasoning`. Deleting that term
     leaves this section green (measured); flattening the ternary into a
     concatenation reds the assertion above. The term is defence in depth and
     is recorded as such beside the code. */

  // An unknown model resolves to no entry, so there is no measured flag to read
  // — and, as it happens, no price either, so the whole cost fragment is
  // withheld (pre-existing behaviour, asserted here so the gate cannot be
  // blamed for it later). Either way NO claim about reasoning is made: absence
  // of a flag is not a measurement.
  eq(view.assistantCostHtml({ role: 'assistant', content: 'a', model: 'zz-not-in-the-catalogue', usage: ANTH }, {}, 0), '',
    '§8b an unresolvable model renders no cost fragment at all, so it makes no claim about reasoning either');

  // ONE SOURCE. The gate must read the flag, never a list of model ids.
  const costSrc = extractFunction(chatSrc, 'assistantCostHtml', 'chat.js');
  ok(/thinks === true/.test(costSrc),
    '§8b the gate reads the measured `thinks` flag');
  ok(!/sonnet-5|opus-5|claude-[a-z0-9-]+/.test(stripJsComments(costSrc)),
    '§8b …and its CODE names no model id at all, so it cannot drift from llm.js');
  ok(/claude-opus-5/.test(costSrc),
    '§8b CONTROL: the stripper is doing work here too — the comment DOES name the model whose flag would make a hand-written list wrong');
  ok(/thinks: spec\.thinks/.test(llmSrc) && /thinks: entry && typeof entry\.thinks === 'boolean'/
      .test(readFileSync(path.join(ROOT, 'src/routes/config.js'), 'utf8')),
    '§8b CONTROL: that flag really does travel from llm.js\'s model table to the browser');
}

console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ All chat copy-control and cost-breakdown assertions green');
process.exit(0);
