#!/usr/bin/env node
/**
 * test-chat-page.js — OFFLINE. Chat on the kit (phase 4 of the Simple/Pro
 * redesign, CONTRACT-chat-v4, owner decision D6), driven through the REAL
 * code: views/chat/{model,page}.js imported, and views/chat.js's own paint
 * functions lifted by brace-matching (this repo's house technique) and
 * executed in BOTH modes against injected collaborators.
 *
 *   §0  the "What was read" record: computed by the ONE retrieval, the prompt
 *       byte-identical with or without it, stored on the answer LAST
 *   §1  the page's words (model.js): the quiet line and every non-default
 *       Pro setting stated in it, the typical price, the read rows, the
 *       budget sentence, Pro's head sentence
 *   §2  NEVER-HIDE over the REAL thread paint (renderThreadOnly), Simple and
 *       Pro, with fixtures for a fallback (picked and unpicked), a cut-off
 *       answer (MAX_TOKENS), a provider error, a Save to wiki outcome and
 *       refusal, a budget-limited retrieval — pageParityFaults finds nothing,
 *       and a planted Pro-only notice IS found (the guard can fire)
 *   §3  the head in both modes (the REAL renderMain): Save to wiki, its
 *       no-key line, never Pro-only; Pro's sentence
 *   §4  the composer: Simple draws the domain only (the REAL
 *       renderComposerPickers), the quiet line states Pro's settings, the
 *       model-gone notice in both modes
 *   §5  the list in both modes: delete and its outcome always; Pro's count,
 *       filter and Select
 *   §6  the empty state: one sentence and an example question
 *   §7  the reasoning stream is Pro detail; the clock and the answer are not
 *   §8  EVERY TASK FINISHES IN SIMPLE, and the task code never asks the mode
 *   §9  THE KIT GUARD: the page's own classes are layout only
 *   §10 the Pro switch keeps the draft and never leaves focus on <body>
 *   §11 the gone-list throws (scripts/test-helpers/chat-gone.js)
 *
 * Every guard here is proven by mutation (CONTRACT-chat-v4's build report).
 */
import { loadAnswerModules } from './test-helpers/answer-modules.js';
import './test-helpers/net-globals.js';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';
import { chatThreadDeps } from './test-helpers/chat-thread-deps.js';
import { CHAT_GONE, goneStub } from './test-helpers/chat-gone.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHAT = readFileSync(join(ROOT, 'src/public/next/views/chat.js'), 'utf8');
const M = await import('../src/public/next/views/chat/model.js');
const P = await import('../src/public/next/views/chat/page.js');
const BTN = await import('../src/public/next/shared/button.js');
const SAVE = await import('../src/public/next/views/chat/save-menu.js');
const LIST = await import('../src/public/next/views/chat-list.js');
// THE REAL ANSWER RENDERER (shared/answer.js over shared/markdown.js), loaded
// from source: markdown.js imports app.js for one icon, stubbed — the loader
// scripts/test-next-answer.js and test-next-chat-streaming.js use.
// Amendment 6: shared/answer.js imports the kit table — the real modules
// load through H's resolve hook (test-helpers/answer-modules.js).
const { A } = await loadAnswerModules();
const { formatUsdHonest } = await import('../src/public/next/shared/format-usd.js');
const { fmtTokens } = await import('../src/public/next/shared/format.js');
const { identitySlotClass } = await import('../src/public/next/shared/sidebar.js');
const { ageWordsFor } = await import('../src/public/next/shared/age-ticker.js');
const { renderViewHeader } = await import('../src/public/next/shared/text.js');
const { explainerHtml } = await import('../src/public/next/shared/explainer.js');
const { __testing: BRAIN, normalizeReadRecord } = await import('../src/brain/chat.js');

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

function extract(source, name) {
  if (Object.prototype.hasOwnProperty.call(CHAT_GONE, name)) throw new Error('extract: "' + name + '" is on the gone-list');
  const marker = new RegExp(`(?:^|\\n)(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(source);
  if (!m) throw new Error(`extract: "${name}" not found`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = source.indexOf('(', start); let pd = 0;
  for (; p < source.length; p++) { if (source[p] === '(') pd++; else if (source[p] === ')') { pd--; if (pd === 0) { p++; break; } } }
  let i = source.indexOf('{', p); let d = 0;
  for (; i < source.length; i++) { if (source[i] === '{') d++; else if (source[i] === '}') { d--; if (d === 0) { i++; break; } } }
  const out = source.slice(start, i);
  if (out.includes('\n') && !/\n\}$/.test(out)) throw new Error(`extract: "${name}" desynced`);
  return out;
}
function extractConst(source, name) {
  const m = new RegExp(`(?:^|\\n)const ${name} = [^\\n]*;`).exec(source);
  if (!m) throw new Error(`extractConst: "${name}" not found`);
  return m[0].trim();
}
const stripJs = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');

// ═════════════════════════════════════════════════════════════════════════
section('§0 the "What was read" record');
// ═════════════════════════════════════════════════════════════════════════
{
  const pages = [];
  for (let i = 0; i < 80; i++) pages.push({ path: `concepts/retry-${i}.md`, content: `# Retry ${i}\n\nretry storm idempotency ` + 'x'.repeat(3000) });
  const read = {};
  const withRec = BRAIN.buildPrompt('d', pages, [], 'what is a retry storm', 'balanced', null, read);
  const without = BRAIN.buildPrompt('d', pages, [], 'what is a retry storm', 'balanced', null);
  ok(withRec === without, '★ the prompt is byte-identical with or without the record (nothing the model reads changes)');
  ok(read.intent === 'synthesis' && read.pages > 0 && read.pageChars > 0 && read.pageBudget === 60000 && read.catalogueBudget === 12000 && read.maxPages === 50,
    'the record carries the intent, pages, characters and the FIXED budgets (60,000 / 12,000 characters, 50 pages)', JSON.stringify(read));
  ok(read.budgetLimited === true && read.pageChars <= 60000, '★ a question matching more than fits is BUDGET-LIMITED, and says so', JSON.stringify(read));
  const sel = (await import('../src/brain/chat.js')).selectRelevantPages(pages, 'what is a retry storm');
  ok(read.pages === sel.selected.length && read.pageChars === sel.contentBytes,
    '★ the figures are the retrieval\'s OWN (selectRelevantPages), never a second count');
  const few = {};
  BRAIN.buildPrompt('d', pages.slice(0, 3), [], 'List every retry storm', 'balanced', null, few);
  ok(few.intent === 'enumerate' && few.budgetLimited === false && few.cataloguePages === 3, 'a list question on a small domain: intent enumerate, nothing left out', JSON.stringify(few));
  ok(normalizeReadRecord({ intent: 'nope', pages: 1, pageChars: 1, pageBudget: 1, cataloguePages: 1, catalogueChars: 1, catalogueBudget: 1 }) === null,
    'an unknown intent is refused (allow-list)');
  ok(normalizeReadRecord({ ...read, pages: -1 }) === null && normalizeReadRecord('x') === null, 'a negative count or a non-object is refused');
  ok(!('extra' in (normalizeReadRecord({ ...read, extra: '<script>' }) || {})), 'unknown fields never reach disk or the wire');
  const msg = BRAIN.buildAssistantMessage('a', [], 'gemini', 'm', null, null, { project: null, priced: null, citedPages: [], read, elapsedMs: 1234.4 });
  const keys = Object.keys(msg);
  ok(keys.slice(-2).join() === 'read,elapsedMs' && msg.elapsedMs === 1234, '★ `read` and `elapsedMs` are appended LAST (the stored format only grows at its end)');
  const old = BRAIN.buildAssistantMessage('a', [], 'gemini', 'm', null, null, { project: null, priced: null, citedPages: [] });
  ok(!('read' in old) && !('elapsedMs' in old), 'a call without them serialises as before (an older answer has neither)');
  // SOURCE PIN, labelled as one: the live answer keeps the record the server
  // sent, so a live and a reopened answer draw the same table (e2e-chat.mjs
  // drives the reopened half in a browser).
  const send = stripJs(extract(CHAT, 'sendCurrentMessage'));
  ok(/\.\.\.\(data\.read && typeof data\.read === 'object' \? \{ read: data\.read \} : \{\}\)/.test(send) && /elapsedMs: data\.elapsedMs/.test(send),
    'SOURCE: the live answer keeps the server\'s `read` and `elapsedMs`');
}

// ═════════════════════════════════════════════════════════════════════════
section('§1 the page\'s words (views/chat/model.js)');
// ═════════════════════════════════════════════════════════════════════════
{
  const base = { domainName: 'Articles', modelLabel: 'Flash Lite 3.5', price: { low: 0.00105, high: 0.0086 }, style: 'balanced', project: null };
  ok(M.quietLineText(base) === 'Answers from your Articles pages · runs on Flash Lite 3.5 · about $0.001–$0.009 an answer',
    '★ the mockup\'s quiet line, from real inputs — a RANGE (v4.5.0 fix round, audit M1)', M.quietLineText(base));
  ok(!/token/i.test(M.quietLineText(base)), 'no tokens in Simple\'s line');
  ok(M.quietLineText({ ...base, modelPicked: true }).includes('runs on Flash Lite 3.5, your pick'), '★ a model picked in Pro is STATED (D1)');
  ok(M.quietLineText({ ...base, style: 'comprehensive' }).endsWith(' · answers Long'), '★ a non-default length is stated ("answers Long")');
  ok(M.quietLineText({ ...base, style: 'concise' }).endsWith(' · answers Short'), '…and "answers Short"');
  ok(M.quietLineText({ ...base, project: 'my-app' }).endsWith(' · scoped to project my-app'), '★ a project scope is stated ("scoped to project my-app")');
  ok(!/answers Balanced|scoped/.test(M.quietLineText(base)), 'the defaults are not stated (nothing to say)');
  ok(M.quietLineText({ ...base, price: 'free' }).includes(' · free'), 'a free model says "free"');
  ok(!/about|\$/.test(M.quietLineText({ ...base, price: null })), 'an unpublished price says no figure — never "$0"');
  ok(M.quietLineText({ ...base, noModel: true }) === 'Answers from your Articles pages · add an API key in Settings to ask', 'with no key, the line says what to do');
  // The typical-price RANGE is scripts/test-chat-fix-v450.js §M1's subject
  // (the pricer, the tier, the rounding); here only its shape in the line.
  ok(M.quietLineText({ ...base, price: { low: 0.002, high: 0.002 } }).endsWith(' · about $0.002 an answer'), 'both ends alike: one figure');
  ok(M.typicalAnswerRange({ free: true }, () => 1) === 'free' && M.typicalAnswerRange(null, () => 1) === null && M.typicalAnswerRange({ input: 1, output: 1 }, () => null) === null,
    'free, no entry and an unpriceable model are told apart');
  const rows = M.readRows({ intent: 'decision', pages: 23, pageChars: 41203, pageBudget: 60000, digests: 2, cataloguePages: 312, catalogueChars: 9000, catalogueBudget: 12000, catalogueCut: true });
  ok(rows[0].what === 'Page text · asked as a decision · 2 long pages in part' && rows[0].ofBudget === '69% of 60,000', 'page text: intent in words, digests, % of the 60,000 budget', JSON.stringify(rows[0]));
  ok(rows[1].what === 'Catalogue of titles · cut at its budget' && rows[1].ofBudget === '75% of 12,000', 'catalogue: % of the 12,000 budget, and a cut said', JSON.stringify(rows[1]));
  ok(M.readRows(null) === null && M.readRows({ intent: 'x' }) === null, 'an answer with no record has no rows (nothing invented)');
  ok(M.budgetPercent(1, 60000) === 1 && M.budgetPercent(0, 60000) === 0, 'a non-zero part is never "0%"');
  ok(/^Read 19 pages\. A page that matched this question better than one of those did not fit the reading budget, so this answer was written without it\.$/.test(M.readLimitedSentence({ budgetLimited: true, budgetNotable: true, budgetNotableReason: 'outranked', pages: 19 })),
    'the budget sentence names the pages read and says what the budget cost (audit M2)', M.readLimitedSentence({ budgetLimited: true, budgetNotable: true, budgetNotableReason: 'outranked', pages: 19 }));
  ok(M.readLimitedSentence({ budgetLimited: false, pages: 3 }) === '', '…and is silent when everything fit');
  ok(M.readLimitedSentence({ budgetLimited: true, budgetNotable: false, pages: 19 }) === '', '★ …and when only lower-ranked pages were left out (audit M2: no notice on nearly every answer)');
  const s = M.proHeadSentence({ questions: 2, answers: 2, lastRead: { pages: 23 }, conversationId: 'a41f9e', project: 'my-app', startedAge: 'started 5 min ago', tokensText: '≈2.1k' });
  ok(s === '2 questions and 2 answers, started 5 min ago; the last answer read 23 pages for project my-app. About 2.1k tokens of conversation go with the next question (id a41f…).',
    'Pro\'s head, in sentences (v4.5.0 fix round, audit minor 6)', s);
  ok(M.turnCountsText(1, 0) === '1 question · no answers yet', '"no answers yet"');
}

// ═════════════════════════════════════════════════════════════════════════
// THE REAL THREAD PAINT, in a sandbox: renderThreadOnly and what it calls,
// lifted from views/chat.js; the kit and the answer renderer imported real.
// ═════════════════════════════════════════════════════════════════════════
const DEPS = { simple: await chatThreadDeps({ pro: false }), pro: await chatThreadDeps({ pro: true }) };
const OFFERABLE = { gemini: [
  { id: 'gemini-3.5-flash-lite', label: 'Flash Lite 3.5', input: 0.3, output: 2.5 },
  { id: 'gemini-3.7-flash', label: 'Flash 3.7', input: 0.75, output: 3.75 },
] };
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
    'openBrowseDialog', 'copyMessageText', 'renderAnswer', 'withCiteClass', 'sourcesHtml', 'resolveChatModel', 'formatDurationMs', 'formatUsdHonest',
    ...D.names, src)(
    doc, state, () => true, esc, icon, () => '<thinking>', () => {}, () => {}, () => {},
    A.renderAnswer, A.withCiteClass, A.sourcesHtml, D.lifted.resolveChatModel, (ms) => Math.round(ms / 1000) + 's', formatUsdHonest, ...D.values)();
  return el.innerHTML;
}
const COMPILE_OUT = new Function('escapeHtml', 'formatUsdHonest', 'renderSpent', 'icon',
  extract(CHAT, 'formatBytesChat') + '\n' + extract(CHAT, 'buildCompileOutcomeHtml') + '\nreturn buildCompileOutcomeHtml;')(esc, formatUsdHonest, () => '', icon);
const TRUNC_NOTE = '\n\n_[⚠ This answer was cut off because it reached the response length limit (16384 tokens). Ask a more specific or narrower question to see the rest.]_';
const USAGE = { inputTokens: 14280, outputTokens: 310, cachedReadTokens: 9900, cacheWriteTokens: 0 };
const PRICED = { free: false, inPerM: 0.3, outPerM: 2.5, costUsd: 0.0021, at: '2026-11-28T10:00:00.000Z' };
const READ = { intent: 'synthesis', pages: 19, pageChars: 58628, pageBudget: 60000, maxPages: 50, digests: 0, budgetLimited: true, budgetNotable: true, budgetNotableReason: 'outranked', cataloguePages: 80, catalogueChars: 2539, catalogueBudget: 12000, catalogueCut: false };
const ANSWER = 'Two computers [source: entities/analytical-engine.md] and [source: concepts/punched-card.md].';
const FIXTURE = [
  { role: 'user', content: 'How did it read its program?' },
  { role: 'assistant', content: ANSWER, model: 'gemini-3.5-flash-lite', usage: USAGE, priced: PRICED, read: READ, elapsedMs: 3800,
    citations: [], citedPages: ['entities/analytical-engine.md', 'concepts/punched-card.md'],
    citationTitles: { 'entities/analytical-engine.md': 'Analytical Engine', 'concepts/punched-card.md': 'Punched Card' } },
  { role: 'user', content: 'List them all' },
  { role: 'assistant', content: ANSWER + TRUNC_NOTE, model: 'gemini-3.5-flash-lite', usage: USAGE, priced: PRICED, citations: [] },
  { role: 'user', content: 'Again on Flash please' },
  { role: 'assistant', content: 'Fine.', model: 'gemini-3.7-flash', requestedModel: 'gemini-3.5-flash-lite', usage: USAGE, priced: PRICED, citations: [] },
  { role: 'user', content: 'And with nothing picked' },
  { role: 'assistant', content: 'Also fine.', model: 'gemini-3.7-flash', expectedModel: 'gemini-3.5-flash-lite', usage: USAGE, priced: PRICED, citations: [] },
  { role: 'user', content: 'This one fails' },
  { role: 'assistant', content: '', error: 'Gemini is having problems on its side right now. Wait a few minutes, then try again.', errorDetail: '[500] The stub provider is down (synthetic).' },
  { role: 'compile', html: COMPILE_OUT('How did it read its program?', [{ status: 'created', path: 'concepts/retry-storm.md', title: 'Retry Storm' }], ['One page was renamed to match an existing one.'], '<p class="ai-run ai-run-spent">Spent $0.0040</p>') },
  { role: 'compile', html: '<div class="chat-compile-refusal" role="status">This conversation cannot be compiled: the domain is a read-only read-only copy.</div>' },
];

section('§2 NEVER-HIDE over the REAL thread paint, both modes');
{
  const simple = paintThread(FIXTURE, false);
  const pro = paintThread(FIXTURE, true);
  const faults = pageParityFaults({ simpleTabs: { thread: simple }, proTabs: { thread: pro } });
  ok(faults.length === 0, '★ every warning, cost, refusal and outcome Pro shows is visible in Simple (pageParityFaults)', faults.join('\n'));
  const sw = words(simple);
  ok(/Cost \$0\.0021/.test(sw), '★ Simple: each answer\'s cost in $');
  ok(/This answer was cut off because it reached the response length limit/.test(sw), '★ Simple: the cut-off (MAX_TOKENS) note');
  ok(/Requested Flash Lite 3\.5 — answered by Flash 3\.7\. You are billed for the model that answered\./.test(sw), '★ Simple: a PICKED model\'s fallback');
  ok(/Flash Lite 3\.5 was not available — answered by Flash 3\.7\./.test(sw), '★ Simple: a fallback with NOTHING picked (the quiet line named Flash Lite 3.5)');
  ok(/Gemini is having problems on its side right now/.test(sw) && /The stub provider is down/.test(sw), '★ Simple: a provider error, in full, with its detail');
  ok(/One page was renamed to match an existing one\./.test(sw) && /Spent \$0\.0040/.test(sw), '★ Simple: Save to wiki\'s outcome, its warning and its spend');
  ok(/cannot be compiled/.test(sw), '★ Simple: Save to wiki\'s refusal');
  // Amendment 6 (ASK-16): the left-out line is ON the face (the read row's
  // second line) in both modes, the uncounted words when the record has no count.
  ok(/17 of the \d+ pages read, not quoted/.test(sw) && /A page that matched was left out for space/.test(sw), '★ Simple: a budget that cost this answer a page is said on the read row');
  ok((simple.match(/data-ans-copy="\d+"/g) || []).length === 4, 'Simple: Copy on every answer (the action row)');
  ok((simple.match(/data-ans-reask="\d+"/g) || []).length === 5, 'Simple: Ask again… on every answer and on the failure');
  ok((simple.match(/data-src-row="\d"/g) || []).length === 4 && /class="answer-src-title"[^>]*>Analytical Engine</.test(simple), 'Simple: Sources as one-line rows, by title');
  { const m = /in 14,280|What was read for this answer|3\.8 s|>concepts\/punched-card\.md<|answer-src-kind/.exec(simple);
    ok(!m, '★ Simple has NO tokens, NO time, NO paths, NO kind column, NO read table', m && simple.slice(Math.max(0, m.index - 200), m.index + 60)); }
  // Retired by name (Amendment 6 §5): "Simple: sources as page-title chips",
  // "★ Pro: model · in / out / cached tokens · time, per answer" (tokens are
  // the drawer's), "★ Pro: each source's page type and path" (no path on the
  // face), "★ Pro: the "What was read" table, against the 60,000 and 12,000
  // budgets" and "the table is drawn only for the answer that has a record"
  // (the read table left the thread for the drawer).
  const pw = words(pro);
  ok(/Flash Lite 3\.5 · 3\.8 s · \$0\.0021/.test(pw), '★ Pro: the action row says model · time · cost (tokens are the drawer\'s)', pw.slice(0, 600));
  ok(/class="answer-src-kind"><span class="kit-tag"><span class="kit-tag-dot kit-tag-dot-entity" aria-hidden="true"><\/span>entity</.test(pro) && !/>concepts\/punched-card\.md</.test(pro), '★ Pro: each source\'s kind as a column, and no path on the face');
  ok(!/data-kit-table="chat-read-/.test(pro) && !/data-kit-table="chat-read-/.test(simple), '★ the read table is in neither mode\'s thread (the drawer holds it)');

  // THE GUARD CAN FIRE: a notice planted in Pro only is found.
  const planted = pro.replace('</div></div>', '</div><div class="kit-notice kit-notice-attention" role="status"><p class="kit-notice-title">Planted only in Pro</p></div></div>');
  ok(planted !== pro && pageParityFaults({ simpleTabs: { thread: simple }, proTabs: { thread: planted } }).some((f) => /Planted only in Pro/.test(f)),
    'CONTROL: a protected notice only Pro draws IS reported (the parity guard is not blind)');
  const dropCost = simple.replace(/<span class="answer-cost-fig" data-never-pro>[\s\S]*?<\/span>/g, '');
  ok(pageParityFaults({ simpleTabs: { thread: dropCost }, proTabs: { thread: pro } }).length > 0,
    'CONTROL: a Simple render that drops a cost IS reported');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 the head, both modes (the REAL renderMain)');
// ═════════════════════════════════════════════════════════════════════════
function paintMain(over = {}, pro = false) {
  const state = Object.assign({
    booted: true, loadError: null,
    domains: [{ slug: 'articles', displayName: 'Articles', pageCount: 23, identitySlot: 4 }],
    activeDomain: 'articles', activeConversationId: 'conv-1',
    conversations: [{ id: 'conv-1', domain: 'articles', title: 'How do retries usually fail?', createdAt: '2026-11-28T10:00:00.000Z' }],
    thread: FIXTURE.slice(0, 2), compileBusy: false, compilePct: 0, compileKeyAttrs: '', compileKeyLineHtml: '',
  }, over);
  let html = '';
  const src = 'let myMountToken = 1;\n' +
    ['COMPILE_MIN_USER_MESSAGES', 'CHAT_INFO', 'PROMPT_HISTORY_MESSAGES'].map((n) => extractConst(CHAT, n)).join('\n') + '\n' +
    ['renderCompileButtonHtml', 'compileTurnCounts', 'compileCaptionText', 'compileControlHtml', 'activeConversationRow',
      'chatHeadTitle', 'lastAnswerProject', 'chatHeadSentence', 'questionLineFor', 'chatHeadModel', 'renderMain'].map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn renderMain;';
  new Function('document', 'state', 'isCurrentMount', 'setMain', 'escapeHtml', 'icon', 'renderViewHeader', 'gatedLoader', 'bootGate',
    'emptyCard', 'navigate', 'renderComposerHtml', 'wireComposer', 'renderThreadOnly', 'tickAgesNow', 'startCompile',
    'reportAsyncActionFailure', 'onThreadCitationClick', 'identitySlotClass', 'ageWordsFor', 'explainerHtml',
    'isPro', 'chatHeadHtml', 'proHeadSentence', 'fmtTokens', 'proHeadLine', 'infoTip', 'saveTriggerHtml', 'saveMenu', 'split', 'measureAskParts', src)(
    { getElementById: () => null }, state, () => true, (h) => { html = h; }, esc, icon, renderViewHeader, () => '', null,
    () => '', () => {}, () => '<div class="composer-stub"></div>', () => {}, () => {}, () => 0, () => {}, () => {}, () => {},
    identitySlotClass, ageWordsFor, explainerHtml, () => pro, P.chatHeadHtml, M.proHeadSentence, fmtTokens, M.proHeadLine, BTN.infoTip, SAVE.saveTriggerHtml, null, null, () => {})(1);
  return html;
}
{
  const NOKEY = { compileKeyAttrs: ' disabled aria-disabled="true" aria-describedby="chat-compile-runline"',
    compileKeyLineHtml: '<p class="ai-run" role="note" id="chat-compile-runline">Save to wiki needs an API key · Add a key</p>' };
  for (const fx of [{}, NOKEY]) {
    const s = paintMain(fx, false);
    const p = paintMain(fx, true);
    const f = pageParityFaults({ simpleTabs: { head: s }, proTabs: { head: p } });
    ok(f.length === 0, '★ head parity' + (fx.compileKeyLineHtml ? ' (no key: the run line is never Pro-only)' : ''), f.join('\n'));
    // Amendment 6 (ASK-2): retired by name — "Simple: Save to wiki, a paid
    // action's button" (the .btn-ai pill). Save ▾ is a kit secondary that opens
    // the menu; no key is said INSIDE the menu (scripts/test-ask-save-menu.js).
    ok(/id="chat-compile-btn"[^>]*data-save-trigger/.test(s) && /data-kit-btn="secondary"[^>]*id="chat-compile-btn"|id="chat-compile-btn"[^>]*data-kit-btn="secondary"/.test(s) && !/btn-ai/.test(s),
      'Simple: Save ▾, a kit secondary button (no .btn-ai pill)');
  }
  const s = paintMain({}, false);
  const p = paintMain({}, true);
  ok(/class="kit-op-title"[^>]*>How do retries usually fail\?</.test(s) && /<span>Articles<\/span>/.test(s), 'Simple: the title and the domain');
  // ASK-14: retired by name — "★ Pro adds its status in SENTENCES (counts,
  // about, token estimate; audit minor 6)". Pro's ONE meta line in plain words.
  ok(!/kit-op-status/.test(s) && /class="kit-op-status">1 question · [^<]*· about [^<]+ tokens of this conversation go with your next question</.test(p) &&
    !/last answer read|\(id /.test((/class="kit-op-status">[^<]*/.exec(p) || [''])[0]),
    '★ Pro adds ONE meta line: questions · started · tokens (no "last answer read", no id)', (/class="kit-op-status">[^<]*/.exec(p) || [''])[0]);
  ok(/data-explainer="chat\.page"/.test(s) && /data-kit-tip-more[^>]*data-ask-more|data-ask-more[^>]*data-kit-tip-more/.test(s) && /data-tip-bound/.test(s),
    '★ Ask\'s ⓘ after the title: the kit toggletip with "More about Ask ›", kept in the column (data-tip-bound)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 the composer');
// ═════════════════════════════════════════════════════════════════════════
function composer(over = {}) {
  const state = Object.assign({
    sending: false, chatModel: null, modelProvider: null, buildModelId: 'gemini-3.5-flash-lite', buildProvider: 'gemini',
    buildLiveMissing: null, buildFellBackFrom: null, responseStyle: 'balanced', activeProject: null, activeConversationId: null,
    domains: [{ slug: 'articles', displayName: 'Articles' }], activeDomain: 'articles',
    offerable: OFFERABLE, availableProviders: ['gemini'], models: { gemini: 'gemini-3.5-flash-lite' },
  }, over);
  const D = DEPS.simple;
  return new Function('escapeHtml', 'icon', 'state', 'quietLineHtml', 'quietLineText', 'typicalAnswerRange', 'messageCostUsd', 'resolveChatModel',
    'modelDisplayLabel', 'providerDisplayLabel', 'button',
    ['composerPrimaryButtonHtml', 'nextAnswerModel', 'nextAnswerPriceRange', 'composerQuietText', 'renderComposerHtml'].map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn { renderComposerHtml, composerQuietText, nextAnswerModel };')(
    esc, icon, state, P.quietLineHtml, M.quietLineText, M.typicalAnswerRange, D.lifted.messageCostUsd, D.lifted.resolveChatModel, D.lifted.modelDisplayLabel, (p) => p, BTN.button);
}
{
  const c = composer();
  const html = c.renderComposerHtml({ slug: 'articles', displayName: 'Articles' });
  ok(/id="chat-input"/.test(html) && /id="chat-send-btn"/.test(html) && /id="chat-composer-pickers"/.test(html), 'the text box, Send and the picker host');
  // Amendment 6 (ASK-9): re-pointed — the price left the quiet line for the
  // ONE paid Ask button, the same estimate (retired by name: "★ the quiet
  // line under the composer, from the REAL model resolution" with its price).
  ok(/<p class="chp-quiet" id="chat-quiet-line">Answers from your Articles pages · runs on Flash Lite 3\.5<\/p>/.test(html) &&
    !/\$/.test((/<p class="chp-quiet"[^>]*>[^<]*/.exec(html) || [''])[0]),
    '★ the quiet line under the composer, from the REAL model resolution, with no price', html.slice(html.indexOf('chp-quiet') - 10));
  ok(/data-kit-btn="primary"[^>]*data-kit-cost="≈ \$0\.0010–\$0\.0086"[^>]*id="chat-send-btn"|id="chat-send-btn"[^>]*data-kit-cost="≈ \$0\.0010–\$0\.0086"/.test(html.replace(/ id="chat-send-btn"/, ' id="chat-send-btn"')) || /data-kit-cost="≈ \$0\.0010–\$0\.0086"/.test(html) && /id="chat-send-btn"/.test(html),
    '★ the composer\'s ONE paid primary "Ask | ≈ $0.0010–$0.0086" carries that estimate');
  ok(!/cost varies with response length/.test(html), 'the old hint is gone');
  ok(composer({ chatModel: 'gemini-3.7-flash', modelProvider: 'gemini' }).composerQuietText() === 'Answers from your Articles pages · runs on Flash 3.7, your pick' &&
    /data-kit-cost="≈ \$0\.0019–\$0\.02"/.test(composer({ chatModel: 'gemini-3.7-flash', modelProvider: 'gemini' }).renderComposerHtml({ slug: 'articles', displayName: 'Articles' })),
    '★ a model picked in Pro is said in Simple, with ITS price on the Ask button');
  ok(composer({ responseStyle: 'comprehensive', activeProject: 'my-app' }).composerQuietText().endsWith('· answers Long · scoped to project my-app'),
    '★ length and project scope set in Pro are said in Simple');
  ok(composer({ buildModelId: 'gemini-3.7-flash', buildFellBackFrom: 'gemini-3.5-flash-lite' }).composerQuietText().includes('runs on Flash 3.7 (Flash Lite 3.5 is not available)'),
    '★ a build model serving as the FALLBACK is said, both names');
  ok(composer({ availableProviders: [] }).composerQuietText().includes('add an API key in Settings to ask'), 'no key: the line says what to do');
  const gone = composer({ buildLiveMissing: true }).renderComposerHtml({ slug: 'articles', displayName: 'Articles' });
  ok(/chat-composer-notice/.test(gone) && !/isPro/.test(extract(CHAT, 'renderComposerHtml')), '★ the model-gone notice is drawn by code that never asks the mode');

  // The pickers: Simple draws the DOMAIN only; Pro adds project, length, model.
  const pickers = (pro) => {
    const host = { innerHTML: '' };
    const called = [];
    new Function('document', 'closeAllListboxes', 'pendingListboxes', 'composerShowsModelPicker', 'renderDomainPickerHtml',
      'projectPickerHtml', 'lengthSegmentedHtml', 'renderModelDropdownHtml', 'mountListbox', 'state', 'identitySlotClass',
      'decoratePill', 'isPro', 'wireSegmented', 'patchQuietLine', 'STYLE_ORDER', 'LS_STYLE', 'localStorage', 'domainLbApi', 'projectLbApi',
      extract(CHAT, 'renderComposerPickers') + '\nreturn renderComposerPickers;')(
      { getElementById: () => host }, () => {}, [], () => true,
      () => { called.push('domain'); return '<b data-p="domain"></b>'; },
      () => { called.push('project'); return '<b data-p="project"></b>'; },
      (s) => { called.push('length:' + s); return P.lengthSegmentedHtml(s); },
      () => { called.push('model'); return '<b data-p="model"></b>'; },
      () => ({}), { domains: [], activeDomain: 'articles', responseStyle: 'balanced' }, identitySlotClass, () => {},
      () => pro, () => {}, () => { called.push('quiet'); }, ['concise', 'balanced', 'comprehensive'], 'k', { setItem() {} }, null, null)();
    return { called, html: host.innerHTML };
  };
  const sp = pickers(false);
  ok(JSON.stringify(sp.called) === '["domain","quiet"]', '★ Simple\'s composer: ONE picker, the domain (and the quiet line restated)', JSON.stringify(sp.called));
  const pp = pickers(true);
  ok(JSON.stringify(pp.called) === '["domain","project","length:balanced","model","quiet"]', '★ Pro adds the project scope, the length and the model', JSON.stringify(pp.called));
  ok(/role="radiogroup"[^>]*>.*>Short<.*>Balanced<.*>Long</.test(pp.html), 'Pro\'s length is a kit segmented: Short · Balanced · Long');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 the list, both modes');
// ═════════════════════════════════════════════════════════════════════════
{
  const ctx = (pro, extra = {}) => Object.assign({
    domains: [{ slug: 'articles', displayName: 'Articles', identitySlot: 4 }], activeDomain: 'articles', activeConversationId: null,
    conversations: [{ id: 'a', domain: 'articles', title: 'How do retries usually fail?', messageCount: 4, createdAt: '2026-11-28T10:00:00.000Z' }],
    selectMode: false, selectedKeys: new Set(), now: Date.parse('2026-11-28T10:05:00.000Z'), pro, total: 1,
  }, extra);
  for (const notice of [null, { text: 'Could not delete 1 conversation: it is in use.', tone: 'error' }, { text: 'Deleted 2 conversations.', tone: 'ok' }]) {
    const s = LIST.conversationPaneHtml(ctx(false, { bulkNotice: notice }));
    const p = LIST.conversationPaneHtml(ctx(true, { bulkNotice: notice }));
    const f = pageParityFaults({ simpleTabs: { list: s }, proTabs: { list: p } });
    ok(f.length === 0, '★ list parity' + (notice ? ' (' + notice.text + ')' : ''), f.join('\n'));
    if (notice) ok(words(s).includes(notice.text), '…and Simple shows the delete\'s outcome or refusal');
  }
  const s = LIST.conversationPaneHtml(ctx(false));
  const p = LIST.conversationPaneHtml(ctx(true));
  ok(/data-conv-delete="a"/.test(s), '★ Simple: delete on the row');
  ok(!/4 messages|chat-select-btn|chat-domain-filter-host/.test(s) && /4 messages/.test(p) && /chat-select-btn/.test(p) && /chat-domain-filter-host/.test(p),
    '★ Pro adds the count, the "From" filter and Select');
  ok(/5 min ago/.test(s) && /<span class="cur-sb-event">Articles<\/span>/.test(s), 'Simple: the age and the domain\'s name');
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 the empty state');
// ═════════════════════════════════════════════════════════════════════════
{
  const html = paintThread([], false);
  ok(/<p class="chp-empty-lede" id="chat-empty-lede">Ask your Articles pages anything \(23 pages\)\. Each answer numbers the pages it cites: press a number to open that page\.<\/p>/.test(html),
    '★ ONE sentence, with the domain and its live page count', html);
  ok(/data-chat-example="What are the main ideas in my Articles pages\?"/.test(html), '★ an example question that fills the composer');
  ok(html === paintThread([], true), 'the same in both modes');
  const stopped = paintThread([], false, { cancelNotice: { text: 'Stopped. Nothing was charged.' } });
  ok(/Stopped\. Nothing was charged\./.test(stopped), 'a stopped first question is still said on the empty thread');
}

// ═════════════════════════════════════════════════════════════════════════
section('§7 the reasoning stream is Pro detail');
// ═════════════════════════════════════════════════════════════════════════
{
  const slot = (pro, rec) => new Function('escapeHtml', 'formatDurationMs', 'isPro', 'progressRingHtml',
    'let sendStream = ' + JSON.stringify(rec) + ';\n' +
    [extractConst(CHAT, 'STREAM_TAIL_LINES'), extractConst(CHAT, 'STREAM_TAIL_CHARS')].join('\n') + '\n' +
    ['reasoningTailText', 'streamSlotHtml', 'streamShapeKey'].map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn { html: streamSlotHtml(4000), key: streamShapeKey() };')(esc, (ms) => Math.round(ms / 1000) + 's', () => pro, () => '<ring>');
  const rec = { sse: true, seen: true, reasoning: 'First I look at the retry pages…', content: 'Two computers', reasoningView: 'tail' };
  const s = slot(false, rec);
  const p = slot(true, rec);
  ok(!/First I look/.test(s.html) && !/chat-stream-toggle/.test(s.html), '★ Simple draws no reasoning and no reasoning toggle');
  ok(/Thought for/.test(s.html) && /chat-think-elapsed/.test(s.html) && /Two computers/.test(s.html), '…but keeps the title, the clock and the streamed answer');
  ok(/First I look/.test(p.html) && /chat-stream-toggle/.test(p.html), '★ Pro draws the reasoning stream where it exists');
  ok(s.key !== p.key, 'the stream\'s shape key follows the mode, so a Pro toggle mid-stream repaints the slot');
}

// ═════════════════════════════════════════════════════════════════════════
section('§8 every task finishes in Simple; the task code never asks the mode');
// ═════════════════════════════════════════════════════════════════════════
{
  const blind = ['sendCurrentMessage', 'cancelCurrentSend', 'startCompile', 'runCompile', 'buildCompileConfirmCopy',
    'deleteConversationRow', 'deleteSelectedConversations', 'selectConversation', 'switchDomain', 'startNewChat',
    'openWikiReader', 'copyMessageText', 'reaskMessage', 'scheduleConversationSearch', 'renderComposerHtml', 'cancelNoticeHtml',
    'buildCompileOutcomeHtml', 'renderSidebar'];
  const asks = blind.filter((n) => /\bisPro\(/.test(stripJs(extract(CHAT, n))));
  ok(asks.length === 0, '★ ask, follow up, stop, change domain, read a source, copy, ask again, save to wiki, delete, search: none asks which mode is on', asks.join(', '));
  const sidebar = extract(CHAT, 'renderSidebar');
  ok(/id="chat-new-btn"/.test(sidebar) && /id="chat-search-input"/.test(sidebar), 'New conversation and search are drawn by code with no mode branch');
  ok(/data-src-row=/.test(A.sourcesHtml([{ n: 1, path: 'a.md', type: 'entity', title: 'A' }], [])), 'a Sources row opens its page in both modes (data-src-row)');
  const del = extract(CHAT, 'deleteConversationRow');
  ok(/confirmThen\(/.test(del), 'delete asks its confirm (the same in both modes)');
  const start = extract(CHAT, 'startCompile');
  ok(/confirmThen\(/.test(start) && /\/api\/compile\/estimate/.test(start), 'Save to wiki estimates and confirms its cost first (both modes)');
  const lifted = /\bisPro\(\)/g;
  const where = [...CHAT.matchAll(/\n(?:async\s+)?function ([A-Za-z0-9_]+)\s*\(/g)].map((m) => m[1])
    .filter((n) => { try { return lifted.test(stripJs(extract(CHAT, n))); } finally { lifted.lastIndex = 0; } });
  // Amendment 6: two paint helpers join the list — answerCostLineHtml (the
  // full-screen panel's cost foot) and answerBodyDeps (the drawer's Pro rows).
  ok(JSON.stringify(where.sort()) === JSON.stringify(['answerBodyDeps', 'answerCostLineHtml', 'chatHeadModel', 'conversationPaneBody', 'listCtx', 'renderComposerPickers', 'renderMain', 'renderThreadOnly', 'streamShapeKey', 'streamSlotHtml'].sort()),
    '★ the mode is asked ONLY by the paint functions (the list of them is pinned)', where.join(', '));
}

// ═════════════════════════════════════════════════════════════════════════
section('§9 THE KIT GUARD — the page\'s own classes are layout only');
// ═════════════════════════════════════════════════════════════════════════
{
  const dir = join(ROOT, 'src/public/next/views/chat');
  const files = readdirSync(dir).filter((f) => /\.(js|css)$/.test(f));
  ok(['page.js', 'model.js', 'chat-page.css'].every((f) => files.includes(f)), 'the three modules exist', files);
  const FORBIDDEN = /^chp-[a-z0-9-]*(row|chip|pill|badge|tag|note|notice|warn|alert|table|cell|th|td|fold|summary|details|status|dot|tab)(-|$)/;
  const own = new Set();
  for (const f of files) for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/\bchp-[a-z0-9-]+/g)) own.add(m[0]);
  const bad = [...own].filter((c) => FORBIDDEN.test(c));
  ok(bad.length === 0, 'no chp- class names a row, chip, notice, table, fold, tab or status (' + own.size + ' checked)', bad.join(', '));
  const page = readFileSync(join(dir, 'page.js'), 'utf8');
  const literal = [...page.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split("'")[0].split(/\s+/)).filter((c) => /^[a-z][a-z0-9-]*$/.test(c));
  // `cur-sb-dot` (Constellation, the map's head line "· in ● Fermentation"):
  // the ONE identity dot every view draws for a domain (continuity by
  // identity), the same class objectPage writes — not a page-private part.
  const stray = [...new Set(literal.filter((c) => !/^chp-/.test(c) && !/^btn(-|$)/.test(c) && c !== 'cur-sb-dot'))];
  ok(stray.length === 0, 'page.js writes no class outside its layout set and the buttons (kit parts come from the kit\'s calls)', stray.join(', '));
  const css = readFileSync(join(dir, 'chat-page.css'), 'utf8');
  ok(!/(^|[\s,}])\.(?:kit|cur|chat)-/m.test(css), 'chat-page.css restyles no kit-, cur- or chat- class');
  const model = readFileSync(join(dir, 'model.js'), 'utf8');
  ok(!/document|window|class="/.test(model), 'model.js is DOM-free and draws no markup');
  const rendered = paintThread(FIXTURE, true) + paintThread(FIXTURE, false) + paintMain({}, true) + paintThread([], false)
    + P.lengthSegmentedHtml('balanced') + P.quietLineHtml('x');
  const pageOnly = rendered.replace(/<div class="composer-stub"><\/div>/g, '');
  const KNOWN = /^(kit-|chp-|btn|visually-hidden$|is-|lb|cur-sb-dot|page-chip|answer-|chat-|tx-|ai-run|xp)/;
  const classes = [...new Set([...pageOnly.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))];
  const odd = classes.filter((c) => !KNOWN.test(c));
  ok(odd.length === 0, 'the rendered page uses only kit, chp- layout, button, answer and the view\'s own message classes (' + classes.length + ' checked)', odd.join(', '));
  ok(/from '\.\.\/\.\.\/shared\/(object-page|table|notice|tabs)\.js'/.test(page), 'page.js composes the kit\'s parts (page anatomy, table, notice, segmented)');
  const usdOk = !/toFixed\(/.test(page + model) || /secondsText/.test(page);
  ok(usdOk && /formatUsdTypical/.test(model) && /from '\.\.\/\.\.\/shared\/format-usd\.js'/.test(model) && /fmtCount/.test(page),
    'every figure goes through shared/format.js / format-usd.js (the one toFixed is the seconds figure)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§10 the Pro switch keeps the draft and never leaves focus on <body>');
// ═════════════════════════════════════════════════════════════════════════
{
  const run = (focusedId, focusInView = true) => {
    let ta = { id: 'chat-input', value: 'half a question', selectionStart: 4, selectionEnd: 4, disabled: false, focused: false,
      focus() { doc.activeElement = this; }, setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; } };
    const body = { id: '' };
    const other = { id: focusedId, focus() { doc.activeElement = this; } };
    const doc = { body, activeElement: focusedId ? other : body,
      getElementById: (id) => (id === 'chat-input' ? ta : id === 'view-root' ? { contains: () => focusInView } : (id === focusedId && !doc.removed ? other : null)) };
    let painted = 0;
    new Function('document', 'isCurrentMount', 'closeAllListboxes', 'renderShell', 'autosize',
      extract(CHAT, 'onChatProChange') + '\n' + extract(CHAT, 'renderShellKeepingComposer') + '\nreturn onChatProChange;')(
      doc, () => true, () => {}, () => {
        painted++;
        // A repaint replaces the text box and drops focus to <body>.
        ta = Object.assign({}, ta, { value: '', selectionStart: 0, selectionEnd: 0, focus() { doc.activeElement = this; } });
        doc.activeElement = body;
        doc.removed = focusedId === 'gone-control';
      }, () => {})(1);
    return { doc, ta: doc.getElementById('chat-input'), painted };
  };
  const a = run('chat-input');
  ok(a.painted === 1 && a.ta.value === 'half a question' && a.ta.selectionStart === 4, '★ a press repaints at once, and the draft and caret survive');
  ok(a.doc.activeElement && a.doc.activeElement.id === 'chat-input', '…and focus is back in the composer, not on <body>');
  const b = run('chat-save');
  ok(b.doc.activeElement.id === 'chat-save', 'a control that still exists gets focus back');
  const c = run('gone-control');
  ok(c.doc.activeElement.id === 'chat-input', '★ a control the new layout does not draw hands focus to the composer — never <body>');
}

// ═════════════════════════════════════════════════════════════════════════
section('§10b focus is never left on <body> after a press\'s outcome');
// ═════════════════════════════════════════════════════════════════════════
{
  const mk = (active, els) => {
    const body = { tag: 'body' };
    const doc = { body, activeElement: active === 'body' ? body : active, querySelector: (s) => els[s] || null };
    for (const el of Object.values(els)) el.focus = function () { doc.activeElement = this; };
    return doc;
  };
  const run = (doc, ...sel) => new Function('document', extract(CHAT, 'focusOffBody') + '\nreturn focusOffBody;')(doc)(...sel);
  const d1 = mk('body', { '#chat-compile-btn': { id: 'chat-compile-btn', disabled: true }, '#chat-input': { id: 'chat-input' } });
  run(d1, '#chat-compile-btn', '#chat-input');
  ok(d1.activeElement.id === 'chat-input', '★ from <body>, focus goes to the first control that can take it (a disabled one is skipped)');
  const mine = { id: 'mine' };
  const d2 = mk(mine, { '#chat-input': { id: 'chat-input' } });
  run(d2, '#chat-input');
  ok(d2.activeElement === mine, '…and it never moves focus the user put somewhere real');
  for (const [fn, re] of [
    ['startCompile', /await confirmThen\([\s\S]*\}\);\s*\/\/[^\n]*\n[^\n]*\n\s*focusOffBody\('#chat-compile-btn', '#chat-input'\);\s*\}$/],
    ['runCompile', /finally \{[\s\S]*focusOffBody\('#chat-compile-btn', '#chat-input'\);\s*\}\s*\}$/],
    ['deleteConversationRow', /\}\);\s*focusOffBody\('\.chat-conv-pane \[data-conv-select\]', '#chat-new-btn'\);\s*\}$/],
    ['deleteSelectedConversations', /\}\);\s*focusOffBody\('#chat-bulk-delete', '#chat-select-btn'/],
  ]) ok(re.test(extract(CHAT, fn)), `${fn}: focus is put back off <body> after its outcome (save, cancel, delete)`);
}

// ═════════════════════════════════════════════════════════════════════════
section('§10c a background paint never closes an open menu; it waits');
// ═════════════════════════════════════════════════════════════════════════
{
  let open = true;
  const timers = [];
  const pane = { innerHTML: 'OLD' };
  const paints = [];
  const api = new Function('isCurrentMount', 'isListboxOpen', 'setTimeout', 'document', 'conversationPaneBody', 'wirePane', 'renderSidebar',
    'renderShell',
    'const deferredPaints = new Map();\nlet deferredPaintTimer = null;\n' +
    extract(CHAT, 'paintWhenNoMenu') + '\n' + extract(CHAT, 'renderSidebarConversationsOnly') +
    '\nreturn { paintWhenNoMenu, renderSidebarConversationsOnly };')(
    () => true, () => open, (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    { querySelector: () => pane }, () => 'NEW', () => {}, () => {}, () => paints.push('shell'));
  api.renderSidebarConversationsOnly(1);
  ok(pane.innerHTML === 'OLD' && timers.length === 1 && timers[0].ms === 700, '★ a list read landing while a menu is open does NOT repaint the pane (it waits 700 ms)');
  api.paintWhenNoMenu(1, 'shell', () => paints.push('shell'));
  timers.shift().fn();
  ok(pane.innerHTML === 'OLD' && paints.length === 0 && timers.length === 1, '…and keeps waiting while the menu stays open');
  open = false;
  timers.shift().fn();
  ok(pane.innerHTML === 'NEW' && paints.length === 1, '★ once the menu closes, the waiting paints run (the pane and the shell)');
  open = false;
  api.renderSidebarConversationsOnly(1);
  ok(timers.length === 0, 'with no menu open a paint runs at once');
  const proj = stripJs(extract(CHAT, 'patchProjectPicker'));
  ok(/if \(isListboxOpen\(\)\) \{ paintWhenNoMenu\(token, 'project'/.test(proj) && !/closeAllListboxes\(\)/.test(proj),
    '★ the background project refresh waits too; it never closes the menu');
  const send = stripJs(extract(CHAT, 'sendCurrentMessage'));
  ok(/paintWhenNoMenu\(shellToken, 'shell', \(\) => renderShellKeepingComposer\(shellToken\)\)/.test(send) && /loadConversationList\(here\(\), \{ sidebarOnly: true, q: state\.searchQuery \}\)/.test(send),
    '★ a new conversation\'s first answer repaints through the wait (an answer landing is a background paint)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§11 the gone-list throws');
// ═════════════════════════════════════════════════════════════════════════
{
  for (const n of Object.keys(CHAT_GONE)) {
    ok(!new RegExp(`\\nfunction ${n}\\s*\\(`).test(CHAT), `"${n}" is gone from chat.js`);
    let threw = false;
    try { new Function(goneStub(n) + '\nreturn ' + n + ';')()(); } catch (e) { threw = /GONE/.test(e.message); }
    ok(threw, `…and its stand-in THROWS when called (never a '' a pin could pass on)`);
  }
  let refused = false;
  try { goneStub('renderThreadOnly'); } catch { refused = true; }
  ok(refused, 'a name that is not on the list cannot get a stand-in');
}

// ═════════════════════════════════════════════════════════════════════════
section('§12 fix round C — the Ask estimate and the kept answer\'s cost read in ONE money style');
// ═════════════════════════════════════════════════════════════════════════
{
  const MAP = readFileSync(join(ROOT, 'src/public/next/views/chat/map.js'), 'utf8');
  const { costText } = await import('../src/public/next/shared/button.js');
  ok(costText({ low: 0.0013, high: 0.0086 }) !== costText({ low: 0.0013, high: 0.0086, exact: true }) && costText({ low: 0.0013, high: 0.0086, exact: true }) === '≈ $0.0013–$0.0086', 'exact: true gives the shared formatter\'s figures (behaviour)');
  // source pins (said as such: three call sites, behaviour is in e2e-ask-split)
  ok(/composerPrimaryButtonHtml[\s\S]{0,1800}high: range\.high, exact: true/.test(CHAT), 'the composer Ask passes exact: true');
  ok(/id: 'chat-sel-ask'/.test(MAP) && /paid: price === 'free' \? \{ usd: 0 \} : Object\.assign\(\{\}, price, \{ exact: true \}\)/.test(MAP), 'the selection Ask passes exact: true');
  ok(/costText\(\{ usd: v, exact: true \}\)/.test(MAP), 'the kept answer\'s cost passes exact: true');
}

// ═════════════════════════════════════════════════════════════════════════
section('§13 "plan, then read" — the Ask price is BOTH calls, the cost line says both, a fallback is said');
// ═════════════════════════════════════════════════════════════════════════
{
  const LITE = OFFERABLE.gemini[0];
  const price = (entry, provider) => (u) => DEPS.simple.lifted.messageCostUsd({ model: entry.id, usage: u },
    { offerable: { gemini: [entry], anthropic: [], openrouter: [] }, availableProviders: ['gemini'] });
  const full = (u) => Object.assign({ cachedReadTokens: 0, cacheWriteTokens: 0 }, u);
  const p1 = price(LITE);
  const one = M.typicalAnswerRange(LITE, p1);
  const two = M.twoStepAnswerRange(LITE, p1, { planned: true, provider: 'gemini' });
  const lo = p1(full(M.TYPICAL_PLAN_RANGE.low)) + p1(full(M.TYPICAL_ANSWER_RANGE.low));
  const hi = p1(full(M.TYPICAL_PLAN_RANGE.high)) + p1(full(M.TYPICAL_ANSWER_RANGE.high));
  ok(Math.abs(two.low - lo) < 1e-12 && Math.abs(two.high - hi) < 1e-12 && two.high > one.high && two.low > one.low,
    '★ the two-step range = price(choosing, low) + price(answer, low) … high + high', JSON.stringify({ one, two }));
  ok(JSON.stringify(M.TYPICAL_PLAN_RANGE.low) === JSON.stringify({ inputTokens: 1500, outputTokens: 150, cachedReadTokens: 0, cacheWriteTokens: 0 }) &&
    M.TYPICAL_PLAN_RANGE.high.inputTokens === 17000 && M.TYPICAL_PLAN_RANGE.high.outputTokens === 2500, 'the constants are DESIGN §4\'s, as literals (fix round R3: output 2,000 → 2,500, the limited-thinking planner)');
  ok(JSON.stringify(M.typicalAnswerRange(LITE, p1, { planned: false })) === JSON.stringify(one) && JSON.stringify(M.twoStepAnswerRange(LITE, p1, { planned: false })) === JSON.stringify(one) &&
    JSON.stringify(M.twoStepAnswerRange(LITE, p1)) === JSON.stringify(one), 'a small brain (not planned): the one-call range, byte-identical to before');
  ok(JSON.stringify(M.typicalAnswerRange(LITE, p1, { planned: true, provider: 'gemini' })) === JSON.stringify(two), 'typicalAnswerRange(…, { planned }) is the two-step range (the one call site chat.js reads)');
  ok(M.twoStepAnswerRange({ free: true }, p1, { planned: true }) === 'free' && M.twoStepAnswerRange(null, p1, { planned: true }) === null && M.twoStepAnswerRange(LITE, () => null, { planned: true }) === null, 'free → "free"; no entry or no price → null (never "$0")');
  // Anthropic: the stable card block is written to the cache at 1.25x (the HIGH end only)
  const HAIKU = { id: 'claude-haiku-4-5', label: 'Haiku 4.5', input: 1, output: 5 };
  const pa = (u) => DEPS.simple.lifted.messageCostUsd({ model: HAIKU.id, usage: u }, { offerable: { gemini: [], anthropic: [Object.assign({ provider: 'anthropic' }, HAIKU)], openrouter: [] }, availableProviders: ['anthropic'] });
  const aHi = M.twoStepAnswerRange(HAIKU, pa, { planned: true, provider: 'anthropic' });
  const aHiPlain = M.twoStepAnswerRange(HAIKU, pa, { planned: true, provider: 'gemini' });
  ok(aHi.high > aHiPlain.high - 1 && Math.abs(aHi.high - (pa(full(M.TYPICAL_PLAN_RANGE.highCached)) + pa(full(M.TYPICAL_ANSWER_RANGE.high)))) < 1e-12 && aHi.low === aHiPlain.low,
    'Anthropic: the high end prices the stable card block at the cache-write rate (10,200 in + 6,800 written); the low end is unchanged', JSON.stringify({ aHi, aHiPlain }));
  // each call priced SEPARATELY by the tier-aware pricer: a tiered model under 100k per call is NOT priced as one 100k+ call
  const TIERED = { id: 'claude-haiku-5-5', label: 'Haiku 5.5', input: 0.1, output: 0.5, priceTierThresholdTokens: 100000, priceAbove: { input: 0.5, output: 2.5 } };
  const pt = (u) => DEPS.simple.lifted.messageCostUsd({ model: TIERED.id, usage: u }, { offerable: { gemini: [], anthropic: [Object.assign({ provider: 'anthropic' }, TIERED)], openrouter: [] }, availableProviders: ['anthropic'] });
  const tr = M.twoStepAnswerRange(TIERED, pt, { planned: true, provider: 'anthropic' });
  const merged = pt({ inputTokens: 17000 + 22000, outputTokens: 2800, cachedReadTokens: 0, cacheWriteTokens: 0 });
  ok(Math.abs(tr.high - (pt(full(M.TYPICAL_PLAN_RANGE.highCached)) + pt(full(M.TYPICAL_ANSWER_RANGE.high)))) < 1e-12 && tr.high > 0, 'a TIERED model: each call priced on its own prompt (summing tokens first would price one call: ' + merged + ')');
  ok(/Ask first chooses|includes choosing the pages/.test(M.PLAN_WORDS.priceNote) && /one AI call/.test(M.PLAN_WORDS.priceNote), 'the price note says both calls');

  // the REAL composer button, over a planned and an unplanned domain
  const dom = (planned) => ({ domains: [Object.assign({ slug: 'articles', displayName: 'Articles' }, planned === undefined ? {} : { planned })] });
  const btnOf = (over) => {
    const h = composer(over).renderComposerHtml({ slug: 'articles', displayName: 'Articles' });
    return /<button[^>]*id="chat-send-btn"[^>]*>/.exec(h)[0];
  };
  const expectCost = (r) => BTN.costText({ low: r.low, high: r.high, exact: true });
  const bPlanned = btnOf(dom(true));
  const bSmall = btnOf(dom(false));
  const bOld = btnOf(dom());
  ok(bPlanned.includes('data-kit-cost="' + expectCost(two) + '"'), '★ planned domain: the button says the TWO-step range "' + expectCost(two) + '" (exact style)', bPlanned);
  ok(/title="The price includes choosing the pages/.test(bPlanned) && /aria-description="The price includes choosing the pages/.test(bPlanned) && /data-two-step/.test(bPlanned),
    '★ …and its tooltip and accessible description say the price includes choosing the pages');
  ok(bSmall.includes('data-kit-cost="' + expectCost(one) + '"') && !/title=|data-two-step/.test(bSmall), '★ small brain: the one-call price, no note');
  ok(bOld.includes('data-kit-cost="' + expectCost(one) + '"') && !/title=/.test(bOld), 'a server that sends no `planned`: the one-call price (additive)');
  ok(!/title=/.test(btnOf(Object.assign(dom(true), { offerable: { gemini: [{ id: 'free-m', label: 'F', free: true }] }, models: { gemini: 'free-m' }, buildModelId: 'free-m' }))), 'a free model: no two-call note (nothing to price)');

  // the kit button's one addition: a title (and the same words as aria-description)
  ok(/title="T &amp; more" aria-description="T &amp; more"/.test(BTN.button({ kind: 'primary', label: 'Ask', paid: { usd: 0.01 }, title: 'T & more' })) &&
    !/title=|aria-description/.test(BTN.button({ kind: 'primary', label: 'Ask', paid: { usd: 0.01 } })), 'shared/button.js: `title` is escaped and doubled as aria-description; without it the markup is byte-identical');
  // Ask again's per-model rows say the same two-step range
  {
    const D = DEPS.simple;
    const state = { offerable: OFFERABLE, availableProviders: ['gemini'], domains: [{ slug: 'articles', planned: true }], activeDomain: 'articles' };
    const rowText = (st) => new Function('typicalAnswerRange', 'messageCostUsd', 'state', 'costText', extract(CHAT, 'reaskRowPriceText') + '\nreturn reaskRowPriceText;')(
      M.typicalAnswerRange, D.lifted.messageCostUsd, Object.assign({}, state, st), BTN.costText)('gemini', LITE);
    ok(rowText({}) === BTN.costText({ low: two.low, high: two.high, exact: true }) + ' an answer', '★ Ask again, planned domain: the row says the two-step range "' + rowText({}) + '"');
    ok(rowText({ domains: [{ slug: 'articles', planned: false }] }) === BTN.costText({ low: one.low, high: one.high, exact: true }) + ' an answer', 'Ask again, small brain: the one-call range');
  }

  // the thread: total + two parts, in BOTH modes; fallback sentence; a failure after step 1 was billed
  const PL = { how: 'planner', by: 'date', chosen: [{ path: 'concepts/punched-card.md', why: 'named in the question' }], cardsShown: { sources: 40, other: 60 }, cardsTotal: 3457, failed: null,
    model: 'gemini-3.5-flash-lite', usage: { inputTokens: 9000, outputTokens: 300, cachedReadTokens: 0, cacheWriteTokens: 0 }, priced: { free: false, inPerM: 0.3, outPerM: 2.5, costUsd: 0.0036, at: '2026-12-08T10:00:00.000Z' } };
  const T1 = [{ role: 'user', content: 'q' }, Object.assign({}, FIXTURE[1], { read: Object.assign({}, READ, { plan: PL }) })];
  const FB = [{ role: 'user', content: 'q' }, Object.assign({}, FIXTURE[1], { read: Object.assign({}, READ, { plan: { how: 'fallback', chosen: [], failed: 'bad-reply', priced: PL.priced, usage: PL.usage } }) })];
  const BAD = [{ role: 'user', content: 'q' }, { role: 'assistant', content: '', error: 'Gemini is having problems on its side right now.', errorSpentPlan: PL.priced }];
  for (const pro of [false, true]) {
    const mode = pro ? 'Pro' : 'Simple';
    const t = textOf(parseHtml(paintThread(T1, pro)), { skipPro: true }).replace(/\s+/g, ' ');
    ok(/\$0\.0057/.test(t) && /choosing pages \$0\.0036 · answer \$0\.0021/.test(t), '★ ' + mode + ': the cost line is the TOTAL ($0.0036 + $0.0021 = $0.0057) and its two parts', t.slice(-260));
    const fb = textOf(parseHtml(paintThread(FB, pro)), { skipPro: true }).replace(/\s+/g, ' ');
    ok(fb.includes('Pages were chosen by matching words — choosing pages from the wiki’s cards failed (the reply could not be read).') && /choosing pages \$0\.0036/.test(fb), '★ ' + mode + ': the fallback sentence and the billed step 1 are on the face');
    const bad = textOf(parseHtml(paintThread(BAD, pro)), { skipPro: true }).replace(/\s+/g, ' ');
    ok(/Choosing the pages to read was already billed: \$0\.0036\./.test(bad), '★ ' + mode + ': a failure after step 1 was billed says what step 1 cost');
  }
  const plain = textOf(parseHtml(paintThread([FIXTURE[0], FIXTURE[1]], false)), { skipPro: true }).replace(/\s+/g, ' ');
  ok(!/choosing pages|already billed/.test(plain), 'CONTROL: an ordinary one-call answer says nothing of choosing pages');
  const faults = pageParityFaults({ simpleTabs: { thread: paintThread([...T1, ...FB.slice(1), ...BAD.slice(1)], false) }, proTabs: { thread: paintThread([...T1, ...FB.slice(1), ...BAD.slice(1)], true) } });
  ok(faults.length === 0, '★ parity over the planned, fallback and failed threads: nothing Pro shows is missing in Simple', faults.join(' | '));
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-chat-page: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
