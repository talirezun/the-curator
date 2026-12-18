#!/usr/bin/env node
/**
 * test-chat-fix-v450.js — OFFLINE. The v4.5.0 candidate audit's majors and
 * minors (AUDIT-v4.5.0-candidate.md), each pinned by BEHAVIOUR through the
 * real code (views/chat/{model,page}.js imported; views/chat.js functions
 * lifted by brace-matching and run against injected collaborators; the
 * retrieval in src/brain/chat.js imported). Every check here was proven to go
 * red with its fix removed (the fix round's mutation runner); B1, the
 * blocker, is scripts/test-chat-hit-target.js and e2e-chat.mjs.
 *
 *   §M1 the quiet line's typical price is a RANGE, priced by the app's own
 *       tier-aware formula, and rounded so it never reads a quarter low
 *   §M2 the budget notice only when a left-out page strictly outranked a
 *       page that was read, was the best match, or is a pivot (a tie is the
 *       budget's edge: counting it kept the notice on 39 of 40 answers at
 *       1,000 pages); Pro's table keeps the raw fact
 *   §M3 the waiting full repaint keeps the draft, the caret and focus
 *   §M4 Simple names an answer's model when it is not the quiet line's
 *   §M5 the audit's unpinned guards: the Pro source path escaped, the turn's
 *       end never stealing focus, the quiet line after a project pick, the
 *       stored `read` always normalised
 *   §m  minors 1–9
 */
import { loadAnswerModules } from './test-helpers/answer-modules.js';
import './test-helpers/net-globals.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';
import { chatThreadDeps } from './test-helpers/chat-thread-deps.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHAT = readFileSync(join(ROOT, 'src/public/next/views/chat.js'), 'utf8');
const M = await import('../src/public/next/views/chat/model.js');
const P = await import('../src/public/next/views/chat/page.js');
const { formatUsdTypical } = await import('../src/public/next/shared/format-usd.js');
const BRAIN_MOD = await import('../src/brain/chat.js');
const BRAIN = BRAIN_MOD.__testing;
// Amendment 6: shared/answer.js imports the kit table — the real modules
// load through H's resolve hook (test-helpers/answer-modules.js).
const { A } = await loadAnswerModules();

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (n) => '<svg data-icon="' + n + '"></svg>';
const stripJs = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');

function extract(source, name) {
  const marker = new RegExp(`(?:^|\\n)(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(source);
  if (!m) throw new Error(`extract: "${name}" not found`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = source.indexOf('(', start); let pd = 0;
  for (; p < source.length; p++) { if (source[p] === '(') pd++; else if (source[p] === ')') { pd--; if (pd === 0) { p++; break; } } }
  let i = source.indexOf('{', p); let d = 0;
  for (; i < source.length; i++) { if (source[i] === '{') d++; else if (source[i] === '}') { d--; if (d === 0) { i++; break; } } }
  return source.slice(start, i);
}
function extractConst(source, name) {
  const m = new RegExp(`(?:^|\\n)const ${name} = [^\\n]*;`).exec(source);
  if (!m) throw new Error(`extractConst: "${name}" not found`);
  return m[0].trim();
}

const DEPS = { simple: await chatThreadDeps({ pro: false }), pro: await chatThreadDeps({ pro: true }) };
const OFFERABLE = { gemini: [
  { id: 'gemini-3.5-flash-lite', label: 'Flash Lite 3.5', input: 0.3, output: 2.5 },
  { id: 'gemini-3.7-flash', label: 'Flash 3.7', input: 0.75, output: 3.75 },
  // A TIERED entry (synthetic rates; the shape llm.js publishes for claude-haiku-5-5).
  { id: 'tiered-x', label: 'Tiered X', input: 1, output: 2, priceTierThresholdTokens: 10000, priceAbove: { input: 10, output: 20 } },
] };
const CTX = { offerable: OFFERABLE, availableProviders: ['gemini'] };
const priceOn = (id) => (usage) => DEPS.simple.lifted.messageCostUsd({ model: id, usage }, CTX);

// ═════════════════════════════════════════════════════════════════════════
section('§M1 the quiet line\'s typical price is an honest RANGE');
// ═════════════════════════════════════════════════════════════════════════
{
  const lite = OFFERABLE.gemini[0];
  const r = M.typicalAnswerRange(lite, priceOn(lite.id));
  const lo = (1000 * 0.3 + 300 * 2.5) / 1e6;
  const hi = (22000 * 0.3 + 800 * 2.5) / 1e6;
  ok(r && Math.abs(r.low - lo) < 1e-12 && Math.abs(r.high - hi) < 1e-12,
    '★ ~1k in / 300 out up to ~22k in / 800 out, at the catalogue rates (Flash Lite 3.5: $0.00105–$0.0086)', JSON.stringify(r));
  ok(M.typicalRangeText(r) === 'about $0.001–$0.009 an answer', '★ said as a range: "about $0.001–$0.009 an answer"', M.typicalRangeText(r));
  // The audit's single figure ($0.0060 on 15k/600) sat 6x above a small wiki's
  // real answer and below a full one's: it is inside neither end.
  const single = (15000 * 0.3 + 600 * 2.5) / 1e6;
  ok(single > r.low * 5 && !M.typicalRangeText(r).includes('0.006'), 'the old single figure ($0.0060) is not what the line says');
  const tiered = OFFERABLE.gemini[2];
  const tr = M.typicalAnswerRange(tiered, priceOn(tiered.id));
  ok(tr && Math.abs(tr.low - (1000 * 1 + 300 * 2) / 1e6) < 1e-12 && Math.abs(tr.high - (22000 * 10 + 800 * 20) / 1e6) < 1e-12,
    '★ a TIERED model: the high end (22k in, over its 10k threshold) is priced at the UPPER tier — never a flat rate', JSON.stringify(tr));
  const flatHigh = (22000 * tiered.input + 800 * tiered.output) / 1e6;
  ok(tr && tr.high > flatHigh * 4, '…which a flat getModelPrice-style rate would understate', flatHigh);
  ok(M.typicalAnswerRange(lite, null) === null && M.typicalAnswerRange({ free: true }, null) === 'free', 'no pricer: no figure; a free model: "free"');
  ok(formatUsdTypical(0.0135) === '$0.013' && formatUsdTypical(0.00048) === '$0.0005' && formatUsdTypical(0.0096) === '$0.0096'
    && formatUsdTypical(0.25) === '$0.25' && formatUsdTypical(1.234) === '$1.23' && formatUsdTypical(0) === '$0.00' && formatUsdTypical(0.00004) === '< $0.0001',
    '★ the rounding: $0.0135 → "$0.013" (was "$0.01", a quarter low), one figure under a cent, never "$0.00" for a non-zero',
    [0.0135, 0.00048, 0.0096, 0.25, 1.234, 0, 0.00004].map(formatUsdTypical).join(' '));
  const model = readFileSync(join(ROOT, 'src/public/next/views/chat/model.js'), 'utf8');
  ok(!/middle of the measured range|TYPICAL_ANSWER_TOKENS/.test(model) && /stated assumptions, not a measurement/.test(model),
    'SOURCE: the comment no longer calls the assumption "measured"');
  // The composer's line, from the REAL composerQuietText + messageCostUsd.
  const state = { sending: false, chatModel: null, modelProvider: null, buildModelId: 'tiered-x', buildProvider: 'gemini', buildLiveMissing: null,
    buildFellBackFrom: null, responseStyle: 'balanced', activeProject: null, activeConversationId: null,
    domains: [{ slug: 'articles', displayName: 'Articles' }], activeDomain: 'articles', offerable: OFFERABLE, availableProviders: ['gemini'], models: { gemini: 'tiered-x' } };
  const c = new Function('state', 'quietLineText', 'typicalAnswerRange', 'messageCostUsd', 'resolveChatModel', 'modelDisplayLabel', 'providerDisplayLabel',
    ['nextAnswerModel', 'nextAnswerPriceRange', 'composerQuietText'].map((n) => extract(CHAT, n)).join('\n') + '\nreturn { composerQuietText, nextAnswerPriceRange };')(
    state, M.quietLineText, M.typicalAnswerRange, DEPS.simple.lifted.messageCostUsd, DEPS.simple.lifted.resolveChatModel, DEPS.simple.lifted.modelDisplayLabel, (p) => p);
  // Amendment 6 (ASK-9): re-pointed — the price is ON the Ask button now (the
  // same estimate, said by the kit's costText); the quiet line has none.
  const BTN = await import('../src/public/next/shared/button.js');
  ok(c.composerQuietText() === 'Answers from your Articles pages · runs on Tiered X' && BTN.costText(c.nextAnswerPriceRange()) === '≈ $0.002–$0.24',
    '★ the REAL Ask price prices the tiered model through messageCostUsd (its tier)', c.composerQuietText() + ' | ' + JSON.stringify(c.nextAnswerPriceRange()));
}

// ═════════════════════════════════════════════════════════════════════════
section('§M2 the budget notice only when the budget cost this answer a page');
// ═════════════════════════════════════════════════════════════════════════
{
  const pad = (n) => ' filler'.repeat(Math.ceil(n / 7)).slice(0, n);
  const NO_DIGEST = { digestThreshold: Infinity };
  // A: three strong pages fit; two weak huge ones do not. Only the tail is out.
  const tail = [
    { path: 'concepts/retry-storm.md', content: '# Retry storm\n\nretry storm retry storm retry storm' + pad(4000) },
    { path: 'concepts/retry-budget.md', content: '# Retry budget\n\nretry storm retry storm' + pad(4000) },
    { path: 'concepts/backoff.md', content: '# Backoff\n\nretry storm retry' + pad(4000) },
    { path: 'concepts/history-a.md', content: '# A\n\nstorm' + pad(58000) },
    { path: 'concepts/history-b.md', content: '# B\n\nstorm' + pad(58000) },
  ];
  const a = BRAIN_MOD.selectRelevantPages(tail, 'what is a retry storm', NO_DIGEST);
  ok(a.budgetLimited === true && a.budgetNotable === false && a.selected.length === 3,
    '★ only lower-ranked pages left out: budgetLimited (the raw fact) but NOT notable', JSON.stringify({ l: a.budgetLimited, n: a.budgetNotable, s: a.selected.map((e) => e.page.path) }));
  // B: the best match is too big; three lower ones fit — it outranks them.
  const big = [
    { path: 'concepts/retry-storm.md', content: '# Retry storm\n\nretry storm retry storm retry storm retry storm' + pad(70000) },
    { path: 'concepts/retry-budget.md', content: '# Retry budget\n\nretry storm' + pad(3000) },
    { path: 'concepts/backoff.md', content: '# Backoff\n\nretry' + pad(3000) },
  ];
  const b = BRAIN_MOD.selectRelevantPages(big, 'what is a retry storm', NO_DIGEST);
  ok(b.budgetLimited === true && b.budgetNotable === true, '★ a left-out page that OUTRANKS a loaded one is notable', JSON.stringify({ l: b.budgetLimited, n: b.budgetNotable }));
  // L: a smaller, WEAKER page got in where a stronger one did not (the loop
  // fills the leftover room after it first turns a page away).
  const leap = [
    { path: 'concepts/a-best.md', content: '# Best\n\nretry storm retry storm retry storm retry storm' + pad(30000) },
    { path: 'concepts/b-strong-big.md', content: '# Strong\n\nretry storm retry storm retry' + pad(40000) },
    { path: 'concepts/c-weak-small.md', content: '# Weak\n\nstorm' + pad(2000) },
  ];
  const l = BRAIN_MOD.selectRelevantPages(leap, 'retry storm', NO_DIGEST);
  // 2026-12-07 (owner F5): RETIRED "★ a left-out page that OUTRANKS a smaller
  // one read after it is notable". The weak small page is a FILLER — read after
  // the budget first turned a page away — and fillers no longer count: the card
  // showed on 12 of 17 measured questions on a real domain for this reason
  // alone. 'outranked' now compares only pages read in rank order BEFORE the
  // first skip (test-chat-recency.js §F pins both directions).
  ok(l.selected.map((e) => e.page.path).join() === 'concepts/a-best.md,concepts/c-weak-small.md' && l.budgetNotable === false && l.budgetLimited === true,
    '★ a left-out page that outranks only a FILLER read after it is not notable (the raw fact stays budgetLimited)', JSON.stringify({ s: l.selected.map((e) => e.page.path), n: l.budgetNotable }));
  // T: a TIE at the budget's edge is the tail (scores are keyword-hit counts;
  // the pages at the edge are nearly always tied) — not notable.
  const tie = [
    { path: 'concepts/a-small.md', content: '# Small\n\nretry storm' + pad(2000) },
    { path: 'concepts/b-big.md', content: '# Big\n\nretry storm' + pad(70000) },
    { path: 'concepts/c-best.md', content: '# Best\n\nretry storm retry storm retry storm' + pad(2000) },
  ];
  const t = BRAIN_MOD.selectRelevantPages(tie, 'retry storm', NO_DIGEST);
  const sc = (p) => (t.selected.concat([]).find((e) => e.page.path === p) || {}).score;
  ok(t.budgetLimited === true && t.budgetNotable === false, '★ a left-out page that only TIES one read is the budget\'s edge, not notable', JSON.stringify({ n: t.budgetNotable, s: sc('concepts/a-small.md') }));
  // The audit's own repro (limited.mjs, the same seeded generator): a wiki of
  // 1,000 pages of ~1.8 KB, 40 questions of 6 words — budgetLimited on 39.
  {
    let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const syl = ['ka', 'lo', 'mi', 'ren', 'tu', 'sa', 'vel', 'dor', 'pin', 'gra', 'hul', 'bex', 'tor', 'nim', 'zar', 'que', 'fy', 'lum', 'ost', 'dre'];
    const vocab = Array.from({ length: 4000 }, (_, i) => syl[i % 20] + syl[Math.floor(i / 20) % 20] + syl[Math.floor(i / 400) % 20] + (i % 7));
    const pickW = () => vocab[Math.floor(Math.pow(rnd(), 2.2) * vocab.length)];
    const out = {};
    for (const N of [40, 100, 300, 1000]) {
      const pages = [];
      for (let i = 0; i < N; i++) { const kind = ['entities', 'concepts', 'summaries'][i % 3]; const body = Array.from({ length: 180 }, pickW).join(' ');
        pages.push({ path: kind + '/subject-' + i + '.md', content: '---\ntitle: "Subject ' + i + '"\ntype: ' + kind.slice(0, -1) + '\n---\n# Subject ' + i + '\n\n## Summary\n' + body + '\n' }); }
      let limited = 0; let notable = 0;
      for (let q = 0; q < 40; q++) {
        const w = [vocab[3000 + Math.floor(rnd() * 900)], vocab[2000 + Math.floor(rnd() * 900)], pickW(), pickW(), pickW(), pickW()];
        const r = BRAIN_MOD.selectRelevantPages(pages, w.join(' '));
        if (r.budgetLimited) limited++; if (r.budgetNotable) notable++;
      }
      out[N] = limited + '/' + notable;
    }
    const [lim, not] = out[1000].split('/').map(Number);
    ok(lim >= 30 && not <= 4, '★ the audit\'s repro: at 1,000 pages budgetLimited stays ' + lim + '/40 (the raw fact) and the notice falls to ' + not + '/40', JSON.stringify(out));
  }
  // P: the pivot (the entity the question names) did not fit.
  const piv = [
    { path: 'entities/babbage.md', content: '# Babbage\n\nCharles Babbage' + pad(70000) },
    { path: 'concepts/engine.md', content: '# Engine\n\nbabbage engine' + pad(2000) },
  ];
  const pv = BRAIN_MOD.selectRelevantPages(piv, 'who was babbage', NO_DIGEST);
  ok(pv.pivotCount >= 1 && pv.budgetNotable === true, '★ a PIVOT page left out is notable, whatever its score', JSON.stringify({ p: pv.pivotCount, n: pv.budgetNotable }));
  // Every page read is itself a pivot: there is no "lowest loaded score" to
  // outrank, and a second pivot left out must still be said.
  const twoPiv = [
    { path: 'entities/babbage.md', content: '# Babbage\n\nCharles Babbage' + pad(2000) },
    { path: 'entities/lovelace.md', content: '# Lovelace\n\nAda Lovelace' + pad(70000) },
  ];
  const tp = BRAIN_MOD.selectRelevantPages(twoPiv, 'babbage and lovelace', NO_DIGEST);
  ok(tp.pivotCount === 2 && tp.selected.length === 1 && tp.selected[0].priority === true && tp.budgetNotable === true,
    '★ …also when every page read is a pivot (nothing to outrank: the pivot rule alone says it)', JSON.stringify({ p: tp.pivotCount, s: tp.selected.map((e) => e.page.path), n: tp.budgetNotable }));
  const alone = BRAIN_MOD.selectRelevantPages([{ path: 'concepts/only.md', content: '# Only\n\nretry storm' + pad(70000) }], 'retry storm', NO_DIGEST);
  ok(alone.selected.length === 0 && alone.budgetNotable === true, '★ the best (here the only) match turned away, nothing read: notable');
  const fits = BRAIN_MOD.selectRelevantPages(tail.slice(0, 3), 'what is a retry storm', NO_DIGEST);
  ok(fits.budgetLimited === false && fits.budgetNotable === false, 'everything fit: neither');

  // The record and what each mode says — through buildPrompt's DEFAULT
  // retrieval (digests on): pages under the digest threshold, a strictly
  // ranked tail, of which the lower half does not fit.
  const ranked = [
    { path: 'concepts/retry-storm.md', content: '# Retry storm\n\nretry storm retry storm retry storm' + pad(4000) },
    { path: 'concepts/retry-budget.md', content: '# Retry budget\n\nretry storm retry storm' + pad(4000) },
    { path: 'concepts/backoff.md', content: '# Backoff\n\nretry storm retry storm retry storm retry' + pad(4000) },
  ];
  for (let i = 0; i < 10; i++) ranked.push({ path: 'concepts/weak-' + String(i).padStart(2, '0') + '.md', content: '# Weak ' + i + '\n\n' + 'storm '.repeat(10 - i) + pad(11000) });
  const recA = {};
  BRAIN.buildPrompt('d', ranked, [], 'what is a retry storm', 'balanced', null, recA);
  ok(recA.budgetLimited === true && recA.budgetNotable === false, 'the stored record carries both facts (from the ONE retrieval)', JSON.stringify(recA));
  ok(P.readNoticeHtml(recA) === '', '★ Simple and Pro: no notice for a tail-only cut (it sat on 39 of 40 answers at 1,000 pages)');
  ok(/some matches did not fit/.test(words(P.readTableHtml(recA, 0, true))), '★ Pro\'s table keeps the raw fact ("some matches did not fit")');
  const recB = {};
  BRAIN.buildPrompt('d', big, [], 'what is a retry storm', 'balanced', null, recB);
  ok(/A matching page did not fit this answer/.test(words(P.readNoticeHtml(recB))) && recB.budgetNotableReason === 'best' && /The page that best matched this question did not fit/.test(words(P.readNoticeHtml(recB))),
    '★ a notable cut says so, truthfully (no "a narrower question reads the rest")', words(P.readNoticeHtml(recB)));
  ok(!/narrower question reads the rest/i.test(readFileSync(join(ROOT, 'src/public/next/views/chat/model.js'), 'utf8')), 'SOURCE: the untrue sentence is gone');

  // History and a project, in the record (audit minor 2) — the prompt unchanged.
  const hist = [{ role: 'user', content: 'What is a retry?' }, { role: 'assistant', content: 'A second attempt [source: concepts/backoff.md].' }];
  const block = '[Project context — my-app]\nThe app retries three times.';
  const rec = {};
  const withRec = BRAIN.buildPrompt('d', tail, hist, 'and a retry storm?', 'balanced', block, rec);
  const without = BRAIN.buildPrompt('d', tail, hist, 'and a retry storm?', 'balanced', block);
  ok(withRec === without, 'the prompt is byte-identical with or without the record (history and project too)');
  const histText = '[Conversation so far]\n' + hist.map((m) => (m.role === 'user' ? 'User' : 'Assistant') + ': ' + m.content).join('\n\n') + '\n\n';
  ok(rec.historyMessages === 2 && rec.historyChars === histText.length && rec.projectChars === block.length,
    '★ the record counts the conversation so far and the project context, in characters as sent', JSON.stringify({ h: rec.historyMessages, hc: rec.historyChars, want: histText.length, pc: rec.projectChars }));
  ok(withRec.includes(histText) && withRec.includes(block), 'CONTROL: those exact texts are in the prompt');
  const rows = M.readRows(rec);
  ok(rows.some((r) => r.what === 'Project context' && r.chars === block.length) && rows.some((r) => r.what === 'Conversation so far · 2 earlier messages' && r.chars === histText.length),
    '★ "What was read" names them (Pro)', JSON.stringify(rows.map((r) => r.what)));
  ok(M.budgetPercent(12043, 12000) === 101 && M.budgetPercent(11990, 12000) === 99 && M.budgetPercent(12000, 12000) === 100 && M.budgetPercent(6, 60000) === 1,
    '★ a figure over its budget never reads "100%" (audit: "12,043 … 100% of 12,000")');
}

// ═════════════════════════════════════════════════════════════════════════
section('§M3 the waiting full repaint keeps the draft, the caret and focus');
// ═════════════════════════════════════════════════════════════════════════
{
  const run = (focusedId) => {
    let ta = { id: 'chat-input', value: 'my follow-up draft', selectionStart: 18, selectionEnd: 18, disabled: false,
      focus() { doc.activeElement = this; }, setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; } };
    const body = { id: '' };
    const doc = { body, activeElement: focusedId === 'chat-input' ? ta : body,
      getElementById: (id) => (id === 'chat-input' ? ta : id === 'view-root' ? { contains: () => true } : null) };
    let painted = 0;
    new Function('document', 'isCurrentMount', 'renderShell', 'autosize',
      extract(CHAT, 'renderShellKeepingComposer') + '\nreturn renderShellKeepingComposer;')(
      doc, () => true, () => {
        painted++;
        ta = { ...ta, value: '', selectionStart: 0, selectionEnd: 0, focus() { doc.activeElement = this; } };
        doc.activeElement = body;
      }, () => {})(1);
    return { doc, ta: doc.getElementById('chat-input'), painted };
  };
  const r = run('chat-input');
  ok(r.painted === 1 && r.ta.value === 'my follow-up draft' && r.ta.selectionStart === 18, '★ the repaint runs, and the draft and caret survive it');
  ok(r.doc.activeElement && r.doc.activeElement.id === 'chat-input', '★ …and focus is back in the composer, never <body>');
  const send = stripJs(extract(CHAT, 'sendCurrentMessage'));
  ok(/paintWhenNoMenu\(shellToken, 'shell', \(\) => renderShellKeepingComposer\(shellToken\)\)/.test(send),
    'SOURCE: the new conversation\'s waiting repaint is that function (e2e-chat drives it in a browser)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§M4 Simple names an answer\'s model when it is not the quiet line\'s');
// ═════════════════════════════════════════════════════════════════════════
function paintThread(thread, pro, over = {}) {
  const el = { innerHTML: '', querySelectorAll: () => [], querySelector: () => null };
  const doc = { getElementById: (id) => (id === 'chat-thread' ? el : null), querySelector: () => null };
  const state = Object.assign({
    thread, sending: false, cancelNotice: null, activeDomain: 'articles', activeConversationId: 'conv-1',
    domains: [{ slug: 'articles', displayName: 'Articles', pageCount: 23 }],
    offerable: OFFERABLE, availableProviders: ['gemini'], providerOnlyProviders: [], modelProvider: null,
    activeProvider: 'gemini', chatModel: null, models: { gemini: 'gemini-3.5-flash-lite' },
  }, over);
  const D = pro ? DEPS.pro : DEPS.simple;
  const src =
    'let myMountToken = 1;\nlet sendAbort = null, sendStream = null, lastRenderedConvId;\n' +
    extractConst(CHAT, 'THREAD_FOLLOW_SLACK_PX') + '\n' + extractConst(CHAT, 'MODEL_PICKER_ENABLED') + '\n' +
    'const answerSources = new Map();\n' +
    ['sendIsOnScreen', 'threadScrollHost', 'isThreadAtBottom', 'stickThreadToBottom', 'wireStreamToggle',
      'offerableEntries', 'slowTurnNoticeText', 'failedModelNoteHtml', 'questionForAnswerIndex',
      'composerShowsModelPicker', 'reaskButtonHtml', 'copyControlHtml', 'cancelNoticeHtml', 'renderThreadOnly']
      .map((n) => extract(CHAT, n)).join('\n') + '\nreturn () => renderThreadOnly(1);';
  new Function('document', 'state', 'isCurrentMount', 'escapeHtml', 'icon', 'thinkingBodyHtml', 'refreshCompileCaption',
    'openBrowseDialog', 'copyMessageText', 'renderAnswer', 'withCiteClass', 'sourcesHtml', 'resolveChatModel', 'formatDurationMs',
    ...D.names, src)(
    doc, state, () => true, esc, icon, () => '<thinking>', () => {}, () => {}, () => {},
    A.renderAnswer, A.withCiteClass, A.sourcesHtml, D.lifted.resolveChatModel, (ms) => Math.round(ms / 1000) + 's', ...D.values)();
  return el.innerHTML;
}
{
  const USAGE = { inputTokens: 1400, outputTokens: 120, cachedReadTokens: 600, cacheWriteTokens: 0 };
  const reopened = [
    { role: 'user', content: 'q' },
    // A fallback, reopened: the answer's own `model` is all that is stored.
    { role: 'assistant', content: 'Fine.', model: 'gemini-3.7-flash', usage: USAGE, citations: [] },
  ];
  const same = [{ role: 'user', content: 'q' }, { role: 'assistant', content: 'Fine.', model: 'gemini-3.5-flash-lite', usage: USAGE, citations: [] }];
  const s1 = words(paintThread(reopened, false, { quietModelId: 'gemini-3.5-flash-lite' }));
  ok(/Cost \$[\d.]+[^·]*· answered by Flash 3\.7/.test(s1), '★ Simple: a reopened answer by another model says which ("answered by Flash 3.7")', s1);
  ok(!/answered by/.test(words(paintThread(same, false, { quietModelId: 'gemini-3.5-flash-lite' }))), 'the quiet line\'s own model: nothing extra');
  ok(!/answered by/.test(words(paintThread(reopened, true, { quietModelId: 'gemini-3.5-flash-lite' }))) && /Flash 3\.7/.test(words(paintThread(reopened, true, { quietModelId: 'gemini-3.5-flash-lite' }))),
    'Pro names the model on every answer already (no second mention)');
  const live = [{ role: 'user', content: 'q' }, { role: 'assistant', content: 'Fine.', model: 'gemini-3.7-flash', requestedModel: 'gemini-3.5-flash-lite', usage: USAGE, citations: [] }];
  const lw = words(paintThread(live, false, { quietModelId: 'gemini-3.5-flash-lite' }));
  ok(/Requested Flash Lite 3\.5 — answered by Flash 3\.7/.test(lw) && (lw.match(/answered by/g) || []).length === 1, 'a live fallback\'s notice already names both: said once, not twice', lw);
  // The quiet line records the model it names.
  const st = { sending: false, chatModel: null, modelProvider: null, buildModelId: 'gemini-3.5-flash-lite', buildProvider: 'gemini', buildFellBackFrom: null,
    responseStyle: 'balanced', activeProject: null, domains: [{ slug: 'articles', displayName: 'Articles' }], activeDomain: 'articles',
    offerable: OFFERABLE, availableProviders: ['gemini'], models: { gemini: 'gemini-3.5-flash-lite' } };
  new Function('state', 'quietLineText', 'typicalAnswerRange', 'messageCostUsd', 'resolveChatModel', 'modelDisplayLabel', 'providerDisplayLabel',
    ['nextAnswerModel', 'nextAnswerPriceRange', 'composerQuietText'].map((n) => extract(CHAT, n)).join('\n') + '\nreturn composerQuietText;')(
    st, M.quietLineText, M.typicalAnswerRange, DEPS.simple.lifted.messageCostUsd, DEPS.simple.lifted.resolveChatModel, DEPS.simple.lifted.modelDisplayLabel, (p) => p)();
  ok(st.quietModelId === 'gemini-3.5-flash-lite', '★ the quiet line records the model it names, for the thread paint to compare');
}

// ═════════════════════════════════════════════════════════════════════════
section('§M5 the audit\'s unpinned guards');
// ═════════════════════════════════════════════════════════════════════════
{
  // (a) the Pro source path is escaped.
  // Amendment 6 (ASK-4): no path on the face in either mode — re-pointed at
  // the title, the one page-derived text a row shows (retired by name: "★ Pro:
  // a source's visible path is escaped").
  const evil = A.sourcesHtml([{ n: 1, type: 'entity', title: '<img src=x onerror=alert(1)>', path: 'entities/<img src=x onerror=alert(1)>.md' }], [], { detail: true });
  ok(!/<img/.test(evil) && /&lt;img src=x onerror=alert\(1\)&gt;/.test(evil), '★ Pro: a source\'s visible title is escaped, and no path is drawn (shared/answer.js)', evil.slice(0, 400));

  // (b) the turn's end never steals focus.
  const mk = (at, open = false) => {
    const ta = { id: 'chat-input', focus() { doc.activeElement = this; } };
    const composer = { contains: (n) => n === ta || n === stop };
    const stop = { id: 'chat-send-btn' };
    const search = { id: 'chat-search-input' };
    const body = { id: 'body' };
    const doc = { body, activeElement: { ta, stop, search, body, none: null }[at], getElementById: (id) => ({ 'chat-input': ta, 'chat-composer': composer }[id] || null) };
    new Function('document', 'isListboxOpen', extract(CHAT, 'focusComposer') + '\n' + extract(CHAT, 'returnFocusAtTurnEnd') + '\nreturn returnFocusAtTurnEnd;')(doc, () => open)();
    return doc.activeElement && doc.activeElement.id;
  };
  ok(mk('search') === 'chat-search-input', '★ focus in the search field at the turn\'s end STAYS there');
  ok(mk('body') === 'chat-input' && mk('stop') === 'chat-input' && mk('ta') === 'chat-input', '…from <body>, Stop or the composer it returns to the composer');
  ok(mk('body', true) === 'body', '…and never while a menu is open');

  // (c) the quiet line is re-stated after a project pick.
  // innerHTML is read back as its text, as a browser does (the line is now written as HTML, v4.19.1).
  const quiet = { textContent: 'Answers from your Articles pages · runs on Flash Lite 3.5',
    set innerHTML(h) { this.textContent = String(h).replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'); } };
  const st = { activeProject: null, activeProjectFrom: null, activeProjectScope: null, projectLastUsed: null, projectKnowledge: null, activeDomain: 'articles',
    sending: false, chatModel: null, modelProvider: null, buildModelId: 'gemini-3.5-flash-lite', buildProvider: 'gemini', buildFellBackFrom: null,
    responseStyle: 'balanced', domains: [{ slug: 'articles', displayName: 'Articles' }], offerable: OFFERABLE, availableProviders: ['gemini'], models: { gemini: 'gemini-3.5-flash-lite' } };
  const pick = new Function('document', 'state', 'writePinnedProject', 'patchProjectPicker', 'ensureProjectKnowledge', 'myMountToken',
    'quietLineText', 'typicalAnswerRange', 'messageCostUsd', 'resolveChatModel', 'modelDisplayLabel', 'providerDisplayLabel', 'patchSendPrice', 'quietLineInner',
    ['nextAnswerModel', 'nextAnswerPriceRange', 'composerQuietText', 'patchQuietLine', 'selectChatProject'].map((n) => extract(CHAT, n)).join('\n') + '\nreturn selectChatProject;')(
    { getElementById: (id) => (id === 'chat-quiet-line' ? quiet : null) }, st, () => {}, () => {}, async () => {}, 1,
    M.quietLineText, M.typicalAnswerRange, DEPS.simple.lifted.messageCostUsd, DEPS.simple.lifted.resolveChatModel, DEPS.simple.lifted.modelDisplayLabel, (p) => p, () => {},
    // v4.19.1 (a36ed9c1): the line is drawn by chat/page.js quietLineInner (its "add a key" words are a door to Setup).
    P.quietLineInner);
  pick('my-app');
  ok(/ · scoped to project my-app$/.test(quiet.textContent), '★ picking a project re-states the quiet line at once (D1)', quiet.textContent);
  pick(null);
  ok(!/scoped/.test(quiet.textContent), '…and "No project" takes it back out');

  // (d) the stored `read` is always normalised.
  const dirty = { intent: 'synthesis', pages: 3, pageChars: 900, pageBudget: 60000, maxPages: 50, digests: 0, budgetLimited: false,
    cataloguePages: 3, catalogueChars: 90, catalogueBudget: 12000, catalogueCut: false, extra: '<script>', __proto_note: 1 };
  const msg = BRAIN.buildAssistantMessage('a', [], 'gemini', 'm', null, null, { project: null, priced: null, citedPages: [], read: dirty });
  ok(msg.read && !('extra' in msg.read) && !('__proto_note' in msg.read) && msg.read !== dirty, '★ the server stores a FRESH allow-listed `read`, never the object it was handed');
  const bad = BRAIN.buildAssistantMessage('a', [], 'gemini', 'm', null, null, { project: null, priced: null, citedPages: [], read: { ...dirty, pages: '3' } });
  ok(!('read' in bad), '★ …and a record that fails the allow-list is not stored at all');
}

// ═════════════════════════════════════════════════════════════════════════
section('§m the minors');
// ═════════════════════════════════════════════════════════════════════════
{
  // 1. a dialog closing falls back to the composer (Simple has no Model picker).
  const close = (present) => {
    const els = {};
    const doc = { body: { id: 'body' }, activeElement: null, getElementById: (id) => els[id] || null };
    for (const id of present) els[id] = { id, disabled: false, focus() { doc.activeElement = this; } };
    const root = { parentNode: { removeChild() {} } };
    const fn = new Function('document', 'clearTimeout', 'browseState',
      'let browseUi = browseState; let browseRefreshTimer = null;\n' + extract(CHAT, 'closeBrowseDialog') + '\nreturn closeBrowseDialog;')(doc, () => {}, { root, restoreFocusTo: 'chat-model-lb' });
    fn();
    return doc.activeElement && doc.activeElement.id;
  };
  ok(close(['chat-input']) === 'chat-input', '★ 1. Ask again → Esc in Simple (no Model picker): focus lands on the composer, never <body>');
  ok(close(['chat-model-lb', 'chat-input']) === 'chat-model-lb', '1. …and on the Model picker in Pro');
  // 1. the busy paint never drops a focused composer to <body>.
  const busy = (at, on) => {
    const doc = { activeElement: null, body: { id: 'body' } };
    let btn = { id: 'chat-send-btn', outerHTML: '', disabled: false, focus() { doc.activeElement = this; } };
    const ta = { id: 'chat-input', disabled: false, focus() { doc.activeElement = this; } };
    doc.getElementById = (id) => (id === 'chat-send-btn' ? btn : id === 'chat-input' ? ta : null);
    doc.activeElement = at === 'ta' ? ta : at === 'btn' ? btn : doc.body;
    Object.defineProperty(btn, 'outerHTML', { set() { btn = { id: 'chat-send-btn', disabled: false, focus() { doc.activeElement = this; } }; doc.activeElement = doc.body; }, get() { return ''; } });
    new Function('document', 'isCurrentMount', 'composerPrimaryButtonHtml', 'wireComposerPrimaryButton',
      extract(CHAT, 'renderComposerBusy') + '\nreturn renderComposerBusy;')(doc, () => true, () => '<button>', () => {})(on, 1);
    return doc.activeElement && doc.activeElement.id;
  };
  ok(busy('ta', true) === 'chat-send-btn', '★ 1. Send: the disabled composer hands focus to Stop, never <body>');
  ok(busy('btn', false) === 'chat-input', '1. the turn settles: from Stop back to the composer');
  ok(busy('none', true) === 'body', '1. CONTROL: focus elsewhere (here <body> already) is not moved by the busy paint');
  // 1. opening a conversation row puts focus on that row (or the composer).
  const enter = stripJs(CHAT.slice(CHAT.indexOf("registerView('chat'")));
  ok(/onOpen: \(id, domain\) => selectConversation\(id, myMountToken, \{ domain \}\)\s*\.then\(\(\) => focusOffBody\(convRowSelector\(id\), '#chat-input', '#chat-new-btn'\)\)/.test(enter),
    'SOURCE 1. opening a row ends in focusOffBody (the row, else the composer)');
  const sel = new Function('CSS', extract(CHAT, 'convRowSelector') + '\nreturn convRowSelector;')({ escape: (v) => v.replace(/"/g, '\\"') });
  ok(sel('3f2a-1') === '.chat-conv-pane [data-conv-select="3f2a-1"]', '1. the row selector names that conversation');

  // 2. wording.
  ok(/numbers the pages it cites/.test(P.emptyLedeText({ domainName: 'X', pages: 3 })) && !/pages it read/.test(P.emptyLedeText({ domainName: 'X' })),
    '★ 2. the empty state says the pages an answer CITES (it numbers citations, not reads)');
  const plain = stripJs(CHAT);
  ok(!/Ask again with another model/.test(plain), '★ 2. the Ask again dialog has ONE name ("Ask again")');
  ok(!/this compile will|cannot be compiled|'The compile (could not start|did not finish|finished with no result)\.'|nothing to compile with|bill this compile/.test(plain),
    '★ 2. no "compile" beside Save to wiki in Chat\'s own words', (plain.match(/this compile will|cannot be compiled|The compile [a-z ]+\./g) || []).join(' | '));
  const ue = readFileSync(join(ROOT, 'src/public/next/shared/user-errors.js'), 'utf8');
  ok(/too long to save to the wiki with this model/.test(ue) && !/too long to compile/.test(ue), '2. the "too long" error speaks of saving to the wiki');

  // 3. an intent that names an Object.prototype member is not a record.
  const base = { pages: 1, pageChars: 1, pageBudget: 60000, cataloguePages: 1, catalogueChars: 1, catalogueBudget: 12000 };
  ok(M.readRows({ ...base, intent: 'constructor' }) === null && M.readRows({ ...base, intent: 'toString' }) === null && Array.isArray(M.readRows({ ...base, intent: 'decision' })),
    '★ 3. readRows reads ASKED_AS with Object.hasOwn ("constructor" is no intent)');

  // 4. Ask again asks ONCE: the composer's model is put back.
  const ls = new Map([['curator-next-chat-model', 'gemini-3.5-flash-lite']]);
  const localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) };
  const st = { chatModel: 'gemini-3.5-flash-lite', modelProvider: 'gemini', modelRecents: ['gemini-3.5-flash-lite'], offerable: OFFERABLE, availableProviders: ['gemini'] };
  let repaints = 0;
  const api = new Function('state', 'localStorage', 'resolveChatModel', 'pushRecent', 'renderComposerPickers',
    ['LS_PROVIDER', 'LS_MODEL', 'LS_MODEL_RECENTS', 'MAX_RECENTS'].map((n) => extractConst(CHAT, n)).join('\n') + '\n' +
    ['selectChatModel', 'snapshotChatModel', 'restoreChatModel'].map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn { selectChatModel, snapshotChatModel, restoreChatModel };')(
    st, localStorage, DEPS.simple.lifted.resolveChatModel, (list, id) => [id, ...list.filter((x) => x !== id)], () => { repaints++; });
  const snap = api.snapshotChatModel();
  api.selectChatModel('gemini-3.7-flash', 'gemini');
  const during = st.chatModel;
  api.restoreChatModel(snap);
  ok(during === 'gemini-3.7-flash' && st.chatModel === 'gemini-3.5-flash-lite' && ls.get('curator-next-chat-model') === 'gemini-3.5-flash-lite'
    && JSON.stringify(st.modelRecents) === '["gemini-3.5-flash-lite"]' && !ls.has('curator-chat-model-provider'),
    '★ 4. the re-ask runs on the picked model, then the pick, its memory and the recents are as they were', JSON.stringify({ during, now: st.chatModel, ls: [...ls] }));
  const pickFn = stripJs(CHAT);
  // fix round A (F1): the re-ask may wait for a selection's plan before it sends, so the restore is
  // handed to reaskMessage as its `after` (run once the send has read the pick). Retired by name:
  // the adjacency form "reaskMessage(messageIndex, question); if (once) restoreChatModel(once);".
  ok(/const once = mode === 'reask' \? snapshotChatModel\(\) : null;[\s\S]{0,400}if \(mode === 'reask'\) reaskMessage\(messageIndex, question, once \? \(\) => restoreChatModel\(once\) : null\);/.test(pickFn)
    && /function reaskMessage\(index, question, after\)[\s\S]{0,2400}sendCurrentMessage\(\);\s*return done\(\);/.test(CHAT),
    'SOURCE 4. the dialog\'s pick restores after the re-ask has sent — reaskMessage runs `after` once the send read it (one rule in both modes: no mode branch in task code)');

  // 5. Ask's ⓘ on the normal page, in both modes. Amendment 6 (ASK-15):
  // retired by name — "★ 5. the head draws the page ⓘ" (an explainerMark
  // beside the buttons); re-pointed: the kit infoTip right AFTER the title,
  // the same in both modes (chatHeadHtml draws what chat.js composes).
  const BTN5 = await import('../src/public/next/shared/button.js');
  for (const pro of [false, true]) {
    const h = P.chatHeadHtml({ pro, title: 'A chat', domainName: 'Articles', infoHtml: BTN5.infoTip({ id: 'chat-page-info', key: 'chat.page', more: { label: 'More about Ask', attrs: { 'data-ask-more': '' } } }) });
    ok(/<h1 class="kit-op-title"[^>]*>A chat<\/h1><span class="kit-tip"><button[^>]*id="chat-page-info-btn"/.test(h) && /class="tx-vh-panel" id="chat-page-info"/.test(h),
      '★ 5. Ask\'s ⓘ sits right after the title (' + (pro ? 'Pro' : 'Simple') + ')');
  }

  // 6. Pro's head in sentences — test-chat-page.js §1 pins the exact words.
  const s6 = M.proHeadSentence({ questions: 1, answers: 1, conversationId: 'abcd-1', startedAge: 'started 1 min ago', tokensText: '≈200', lastRead: { pages: 4 } });
  ok(!/ · /.test(s6) && /\.$/.test(s6) && /^1 question and 1 answer, started 1 min ago; the last answer read 4 pages\./.test(s6), '★ 6. Pro\'s head is sentences, no "·" fragments', s6);

  // 7. the Pro path has no ch cap.
  const chip = readFileSync(join(ROOT, 'src/public/next/shared/page-chip.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const meta = (/\.page-chip-meta\s*\{([^}]*)\}/.exec(chip) || [])[1] || '';
  ok(meta && !/max-width:\s*[\d.]+ch/.test(meta) && /text-overflow:\s*ellipsis/.test(meta), '★ 7. a Pro source path is not cut at 36ch with room to spare (it ellipsizes only at the line)', meta);

  // 8. deleting the open conversation clears a stale "Stopped." notice.
  const st8 = { activeConversationId: 'c1', activeDomain: 'd', thread: [{ role: 'user', content: 'q' }], cancelNotice: { text: 'Stopped.' },
    selectedConvKeys: new Set(), searchQuery: '', domains: [] };
  let loaded = 0;
  const del = new Function('state', 'confirmThen', 'fetch', 'isCurrentMount', 'convKey', 'loadConversationList', 'focusOffBody', 'domainLabel',
    extract(CHAT, 'deleteConversationRow') + '\nreturn deleteConversationRow;')(
    st8, async (o) => { await o.onConfirm(); }, async () => ({ ok: true }), () => true, (d, i) => d + '/' + i,
    async () => { loaded++; }, () => {}, (s) => s);
  await del('c1', 'A chat', 'd', 1);
  ok(st8.cancelNotice === null && st8.activeConversationId === null && loaded === 1, '★ 8. deleting the open conversation drops its "Stopped." notice (no stale notice in the new empty chat)');
  const bulk = stripJs(extract(CHAT, 'deleteSelectedConversations'));
  ok(/state\.thread = \[\];\s*state\.cancelNotice = null;[^\n]*\s*closedActiveThread = true;/.test(bulk), 'SOURCE 8. …and so does a bulk delete that closes it');

  // 9. the stub's comment states the figures its code reports.
  const stub = readFileSync(join(ROOT, 'scripts/test-helpers/chat-model-stub.mjs'), 'utf8');
  const u = /const USAGE = \{ promptTokenCount: (\d+), candidatesTokenCount: (\d+), cachedContentTokenCount: (\d+)/.exec(stub);
  const fmt = (n) => Number(n).toLocaleString('en-US');
  ok(!!u && stub.includes('promptTokenCount ' + fmt(u[1])) && stub.includes('cachedContentTokenCount ' + fmt(u[3]))
    && stub.includes(fmt(u[1] - u[3]) + ' in / ' + fmt(u[3]) + ' cached / ' + fmt(u[2]) + ' out'),
    '★ 9. the stub\'s comment says what its code reports (2,000 incl. 600 cached → 1,400 in)');
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-chat-fix-v450: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
