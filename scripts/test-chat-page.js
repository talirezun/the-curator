#!/usr/bin/env node
/**
 * test-chat-page.js — OFFLINE. Ask on the kit, ONE version for everyone since
 * v4.23.0, driven through the REAL code: views/chat/{model,page}.js imported,
 * and views/chat.js's own paint functions lifted by brace-matching (this repo's
 * house technique) and executed against injected collaborators.
 *
 *   §0  the "What was read" record: computed by the ONE retrieval, the prompt
 *       byte-identical with or without it, stored on the answer LAST
 *   §1  the page's words (model.js): what Options says when it is not at its
 *       default, the line under the composer, the typical price
 *   §2  the REAL thread paint (renderThreadOnly): a fallback (picked and
 *       unpicked), a cut-off answer, a provider error, a Save to wiki outcome
 *       and refusal, a page left out, the cost — all in sight; the internals not
 *   §3  the head · §4 the composer and Options · §5 the list · §6 the empty state
 *   §7  the reasoning stays shut until it is asked for
 *   §8  nothing in Ask asks which mode is on; every task has its control
 *   §9  the page's own classes are layout only
 *   §10 a repaint keeps the draft and never leaves focus on <body>
 *   §11 the gone-list throws (scripts/test-helpers/chat-gone.js)
 *
 * Every guard here is proven by mutation (CONTRACT-chat-v4's build report).
 */
import './test-helpers/ask-model-globals.js';
import { loadAnswerModules } from './test-helpers/answer-modules.js';
import './test-helpers/net-globals.js';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';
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
  const base = { modelLabel: 'Flash Lite 3.5', modelPicked: false, style: 'balanced', project: null };
  ok(M.optionsWords(base).join() === 'Flash Lite 3.5', '★ v4.24.0: Options always says which model answers');
  ok(M.optionsWords({ ...base, modelPicked: true }).join() === 'Flash Lite 3.5', '★ a picked model is said on Options');
  ok(M.optionsWords({ ...base, style: 'comprehensive' }).join() === 'Flash Lite 3.5,Long' && M.optionsWords({ ...base, style: 'concise' }).join() === 'Flash Lite 3.5,Short', '★ a length other than Balanced is said');
  ok(M.optionsWords({ ...base, project: 'my-app' }).join() === 'Flash Lite 3.5,project my-app', '★ a project is said');
  ok(M.optionsWords({ modelLabel: 'Flash 3.7', modelPicked: true, style: 'concise', project: 'my-app' }).join(' · ') === 'Flash 3.7 · Short · project my-app', 'all three together, in Options\' order');
  ok(M.askLineText({ modelLabel: 'Flash Lite 3.5' }) === '', 'nothing in the way: no line under the composer');
  ok(M.askLineText({ noModel: true }) === 'Add an API key to ask', 'with no key, the line says what to do');
  ok(M.askLineText({ missing: 'Flash Lite 3.5', modelLabel: 'Flash 3.7' }) === 'Flash Lite 3.5 is not available · Flash 3.7 answers', '★ the AI model is not served: both names');
  ok(M.typicalAnswerRange({ free: true }, () => 1) === 'free' && M.typicalAnswerRange(null, () => 1) === null && M.typicalAnswerRange({ input: 1, output: 1 }, () => null) === null,
    'free, no entry and an unpriceable model are told apart');
  const s = M.nextQuestionLine({ modelLabel: 'Flash Lite 3.5', questions: 2, conversationId: 'a41f9e', startedAge: 'started 5 min ago', tokensText: '≈2.1k' });
  ok(s === 'Runs on Flash Lite 3.5 · 2 questions · started 5 min ago · about 2.1k tokens of this conversation go with your next question', 'the line at the foot of Options', s);
  ok(M.nextQuestionLine({ modelLabel: 'Flash Lite 3.5' }) === 'Runs on Flash Lite 3.5', 'a new conversation: the model alone');
}

// ═════════════════════════════════════════════════════════════════════════
// THE REAL THREAD PAINT, in a sandbox: renderThreadOnly and what it calls,
// lifted from views/chat.js; the kit and the answer renderer imported real.
// ═════════════════════════════════════════════════════════════════════════
const DEPS = await chatThreadDeps();
const OFFERABLE = { gemini: [
  { id: 'gemini-3.5-flash-lite', label: 'Flash Lite 3.5', input: 0.3, output: 2.5 },
  { id: 'gemini-3.7-flash', label: 'Flash 3.7', input: 0.75, output: 3.75 },
] };
function paintThread(thread, over = {}) {
  const el = { innerHTML: '', querySelectorAll: () => [], querySelector: () => null };
  const doc = { getElementById: (id) => (id === 'chat-thread' ? el : null), querySelector: () => null };
  const state = Object.assign({
    thread, sending: false, cancelNotice: null, activeDomain: 'articles', activeConversationId: 'conv-1',
    domains: [{ slug: 'articles', displayName: 'Articles', pageCount: 23 }],
    offerable: OFFERABLE, availableProviders: ['gemini'], providerOnlyProviders: [], modelProvider: null,
    activeProvider: 'gemini', chatModel: null, models: { gemini: 'gemini-3.5-flash-lite' },
  }, over);
  const D = DEPS;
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
  { role: 'compile', html: '<div class="chat-compile-refusal" role="status">This conversation cannot be compiled: the domain is a read-only copy.</div>' },
];

section('§2 the REAL thread paint: what is in sight under an answer, and what is not');
{
  const html = paintThread(FIXTURE);
  const w = words(html);
  ok(/Cost \$0\.0021/.test(w), '★ each answer\'s cost in $');
  ok(/This answer was cut off because it reached the response length limit/.test(w), '★ the cut-off (MAX_TOKENS) note');
  ok(/Requested Flash Lite 3\.5 — answered by Flash 3\.7\. You are billed for the model that answered\./.test(w), '★ a PICKED model\'s fallback');
  ok(/Flash Lite 3\.5 was not available — answered by Flash 3\.7\./.test(w), '★ a fallback with NOTHING picked');
  ok(/Gemini is having problems on its side right now/.test(w) && /The stub provider is down/.test(w), '★ a provider error, in full, with its detail');
  ok(/One page was renamed to match an existing one\./.test(w) && /Spent \$0\.0040/.test(w), '★ Save to wiki\'s outcome, its warning and its spend');
  ok(/cannot be compiled/.test(w), '★ Save to wiki\'s refusal');
  ok(/data-left-out data-never-pro>A page that matched was left out for space</.test(html), '★ a page left out for space is said under the answer');
  ok((html.match(/data-ans-copy="\d+"/g) || []).length === 4, 'Copy on every answer');
  ok((html.match(/data-ans-reask="\d+"/g) || []).length === 5, 'Ask again… on every answer and on the failure');
  ok((html.match(/<button[^>]*id="ans-read-\d+"[^>]*data-ans-read="\d+"/g) || []).length === 4, '★ "What it read ›" on every answer, never on the failure');
  ok((html.match(/<button type="button" class="btn btn-secondary[^>]* data-src-row="\d"/g) || []).length === 4 && /class="answer-src-title"[^>]*>Analytical Engine</.test(html), 'the cited pages are chips, by title');
  { const m = /in 14,280|3\.8 s|>concepts\/punched-card\.md<|kit-table|of the \d+ pages read/.exec(html);
    ok(!m, '★ no tokens, no time, no path, no table and no count of pages read on the face (the drawer has them)', m && html.slice(Math.max(0, m.index - 200), m.index + 60)); }
  const other = words(paintThread([FIXTURE[0], Object.assign({}, FIXTURE[1], { model: 'gemini-3.7-flash' })], { quietModelId: 'gemini-3.5-flash-lite' }));
  ok(/Cost \$0\.0021 · answered by Flash 3\.7/.test(other), '★ an answer by another model than Ask is set to names it', other.slice(-200));
  ok(!/answered by/.test(words(paintThread(FIXTURE.slice(0, 2), { quietModelId: 'gemini-3.5-flash-lite' }))), '…and by the model Ask is set to: nothing to say');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 the head (the REAL renderMain)');
// ═════════════════════════════════════════════════════════════════════════
function paintMain(over = {}) {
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
      'chatHeadTitle', 'questionLineFor', 'chatHeadModel', 'renderMain'].map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn renderMain;';
  new Function('document', 'state', 'isCurrentMount', 'setMain', 'escapeHtml', 'icon', 'renderViewHeader', 'gatedLoader', 'bootGate',
    'emptyCard', 'navigate', 'renderComposerHtml', 'wireComposer', 'renderThreadOnly', 'tickAgesNow', 'startCompile',
    'reportAsyncActionFailure', 'onThreadCitationClick', 'identitySlotClass', 'ageWordsFor', 'explainerHtml',
    'chatHeadHtml', 'infoTip', 'saveTriggerHtml', 'saveMenu', 'split', 'measureAskParts', src)(
    { getElementById: () => null }, state, () => true, (h) => { html = h; }, esc, icon, renderViewHeader, () => '', null,
    () => '', () => {}, () => '<div class="composer-stub"></div>', () => {}, () => {}, () => 0, () => {}, () => {}, () => {},
    identitySlotClass, ageWordsFor, explainerHtml, P.chatHeadHtml, BTN.infoTip, SAVE.saveTriggerHtml, null, null, () => {})(1);
  return html;
}
{
  const NOKEY = { compileKeyAttrs: ' disabled aria-disabled="true" aria-describedby="chat-compile-runline"',
    compileKeyLineHtml: '<p class="ai-run" role="note" id="chat-compile-runline">Save to wiki needs an API key · Add a key</p>' };
  for (const fx of [{}, NOKEY]) {
    const s = paintMain(fx);
    // Amendment 6 (ASK-2): Save ▾ is a kit secondary that opens the menu; no key
    // is said INSIDE the menu (scripts/test-ask-save-menu.js).
    ok(/id="chat-compile-btn"[^>]*data-save-trigger/.test(s) && /data-kit-btn="secondary"[^>]*id="chat-compile-btn"|id="chat-compile-btn"[^>]*data-kit-btn="secondary"/.test(s) && !/btn-ai/.test(s),
      'Save ▾, a kit secondary button (no .btn-ai pill)');
  }
  const s = paintMain({});
  ok(/class="kit-op-title"[^>]*>How do retries usually fail\?</.test(s) && !/kit-op-kicker|kit-op-status/.test(s), '★ the head is the title: no domain line (the composer names it), no line of figures (Options has it)');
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
  const D = DEPS;
  return new Function('escapeHtml', 'icon', 'state', 'quietLineHtml', 'askLineText', 'optionsWords', 'typicalAnswerRange', 'messageCostUsd', 'resolveChatModel',
    'modelDisplayLabel', 'providerDisplayLabel', 'button',
    ['composerPrimaryButtonHtml', 'nextAnswerModel', 'nextAnswerPriceRange', 'composerQuietText', 'composerOptionsWords', 'renderComposerHtml'].map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn { renderComposerHtml, composerQuietText, composerOptionsWords, nextAnswerModel };')(
    esc, icon, state, P.quietLineHtml, M.askLineText, M.optionsWords, M.typicalAnswerRange, D.lifted.messageCostUsd, D.lifted.resolveChatModel, D.lifted.modelDisplayLabel, (p) => p, BTN.button);
}
{
  const c = composer();
  const html = c.renderComposerHtml({ slug: 'articles', displayName: 'Articles' });
  ok(/id="chat-input"/.test(html) && /id="chat-send-btn"/.test(html) && /id="chat-composer-pickers"/.test(html), 'the text box, Send and the picker host');
  ok(/<p class="chp-quiet" id="chat-quiet-line" hidden><\/p>/.test(html), '★ nothing stands in the way: the line under the composer is empty and hidden');
  ok(/id="chat-options" role="group" aria-label="Options for your next question" hidden/.test(html), 'Options\' panel is there, shut');
  ok(/data-kit-btn="primary"[^>]*data-kit-cost="≈ \$0\.0010–\$0\.0086"[^>]*id="chat-send-btn"|id="chat-send-btn"[^>]*data-kit-cost="≈ \$0\.0010–\$0\.0086"/.test(html.replace(/ id="chat-send-btn"/, ' id="chat-send-btn"')) || /data-kit-cost="≈ \$0\.0010–\$0\.0086"/.test(html) && /id="chat-send-btn"/.test(html),
    '★ the composer\'s ONE paid primary "Ask | ≈ $0.0010–$0.0086" carries that estimate');
  ok(!/cost varies with response length/.test(html), 'the old hint is gone');
  ok(composer({ chatModel: 'gemini-3.7-flash', modelProvider: 'gemini' }).composerOptionsWords().join() === 'Flash 3.7' &&
    /data-kit-cost="≈ \$0\.0019–\$0\.02"/.test(composer({ chatModel: 'gemini-3.7-flash', modelProvider: 'gemini' }).renderComposerHtml({ slug: 'articles', displayName: 'Articles' })),
    '★ a picked model is said on Options, with ITS price on the Ask button');
  ok(composer({ responseStyle: 'comprehensive', activeProject: 'my-app' }).composerOptionsWords().join(' · ') === 'Flash Lite 3.5 · Long · project my-app',
    '★ a length and a project that are set are said on Options');
  ok(composer().composerOptionsWords().join() === 'Flash Lite 3.5', 'nothing set: Options still names the model that answers (v4.24.0)');
  ok(composer({ buildModelId: 'gemini-3.7-flash', buildFellBackFrom: 'gemini-3.5-flash-lite' }).composerQuietText() === 'Flash Lite 3.5 is not available · Flash 3.7 answers',
    '★ a build model serving as the FALLBACK is said, both names');
  ok(composer({ availableProviders: [] }).composerQuietText() === 'Add an API key to ask', 'no key: the line says what to do');
  const gone = composer({ buildLiveMissing: true }).renderComposerHtml({ slug: 'articles', displayName: 'Articles' });
  ok(/chat-composer-notice/.test(gone), '★ the model-gone notice is drawn above the text box');

  // The pickers: the domain and Options; the model, the length and the project
  // are in Options' panel, drawn only while it is open.
  const pickers = (optionsOpen, words = []) => {
    const hosts = {};
    const called = [];
    const el = (id) => (hosts[id] || (hosts[id] = { innerHTML: '', hidden: false, addEventListener() {} }));
    new Function('document', 'closeAllListboxes', 'pendingListboxes', 'composerShowsModelPicker', 'renderDomainPickerHtml',
      'projectPickerHtml', 'lengthSegmentedHtml', 'renderModelDropdownHtml', 'mountListbox', 'state', 'identitySlotClass',
      'decoratePill', 'wireSegmented', 'patchQuietLine', 'STYLE_ORDER', 'LS_STYLE', 'localStorage', 'domainLbApi', 'projectLbApi',
      'optionsButtonHtml', 'optionsPanelHtml', 'optionsProjectHtml', 'composerOptionsWords', 'nextQuestionText', 'setOptionsOpen',
      extract(CHAT, 'renderComposerPickers') + '\nreturn renderComposerPickers;')(
      { getElementById: el }, () => {}, [], () => true,
      () => { called.push('domain'); return '<b data-p="domain"></b>'; },
      () => { called.push('project'); return '<b data-p="project"></b>'; },
      (x) => { called.push('length:' + x); return P.lengthSegmentedHtml(x); },
      () => { called.push('model'); return '<b data-p="model"></b>'; },
      () => ({}), { domains: [], activeDomain: 'articles', responseStyle: 'balanced', optionsOpen }, identitySlotClass, () => {},
      () => {}, () => { called.push('line'); }, ['concise', 'balanced', 'comprehensive'], 'k', { setItem() {} }, null, null,
      P.optionsButtonHtml, P.optionsPanelHtml, P.optionsProjectHtml, () => words, () => 'Runs on Flash Lite 3.5', () => {})();
    return { called, row: hosts['chat-composer-pickers'].innerHTML, panel: hosts['chat-options'] };
  };
  const shut = pickers(false);
  ok(JSON.stringify(shut.called) === '["domain","line"]' && shut.panel.hidden === true && shut.panel.innerHTML === '', '★ shut: the domain and Options, and an empty panel', JSON.stringify(shut.called));
  ok(/id="chat-options-btn"[^>]*aria-expanded="false"[^>]*aria-controls="chat-options"[^>]*><span>Options</.test(shut.row), 'Options is a kit button that says it is shut');
  ok(/><span>Options · Flash 3\.7 · Long</.test(pickers(false, ['Flash 3.7', 'Long']).row), '★ what is not at its default is on the button while the panel is shut');
  const was = globalThis.modelButtonHtml; globalThis.modelButtonHtml = () => '<b>MODEL-BUTTON</b>';
  const open = pickers(true); globalThis.modelButtonHtml = was;
  ok(/MODEL-BUTTON/.test(open.panel.innerHTML) && ['length:balanced', 'project'].every((x) => open.called.includes(x)) && open.panel.hidden === false && /aria-expanded="true"/.test(open.row), '★ open: the model, the length and the project', JSON.stringify(open.called));
  ok(/role="radiogroup"[^>]*>.*>Short<.*>Balanced<.*>Long</.test(open.panel.innerHTML) && /id="chat-next-line">Runs on Flash Lite 3\.5</.test(open.panel.innerHTML), 'the length is a kit segmented, and the line at the foot says what goes with the question');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 the list');
// ═════════════════════════════════════════════════════════════════════════
{
  const ctx = (extra = {}) => Object.assign({
    domains: [{ slug: 'articles', displayName: 'Articles', identitySlot: 4 }], activeDomain: 'articles', activeConversationId: null,
    conversations: [{ id: 'a', domain: 'articles', title: 'How do retries usually fail?', messageCount: 4, createdAt: '2026-11-28T10:00:00.000Z' }],
    selectMode: false, selectedKeys: new Set(), now: Date.parse('2026-11-28T10:05:00.000Z'), total: 1,
  }, extra);
  for (const n of [{ text: 'Could not delete 1 conversation: it is in use.', tone: 'error' }, { text: 'Deleted 2 conversations.', tone: 'ok' }]) {
    ok(words(LIST.conversationPaneHtml(ctx({ bulkNotice: n }))).includes(n.text), '★ a delete\'s outcome or refusal is said (' + n.text + ')');
  }
  const s = LIST.conversationPaneHtml(ctx());
  ok(/data-conv-delete="a"/.test(s), '★ delete on the row');
  ok(!/chat-select-btn|chat-domain-filter-host|cur-sb-meta|cur-sb-event/.test(s), '★ a row is its title: no age, domain, count or filter drawn');
  ok(/<span class="visually-hidden">Articles · started 5 min ago · 4 messages \(started 2026-11-28 /.test(s), 'a screen reader hears the domain, the age and the count', s);
  const t = LIST.conversationPaneHtml(ctx({ tools: true }));
  ok(/id="chat-list-head"/.test(t) && /chat-select-btn/.test(t) && /chat-domain-filter-host/.test(t) && />1<\/span>/.test(t), '★ the filter by domain, the count and Select stand behind one button');
  const shown = (st) => new Function('state', extract(CHAT, 'listToolsShown') + '\nreturn listToolsShown();')(st);
  ok(!shown({}) && shown({ listTools: true }) && shown({ domainFilter: 'articles' }) && shown({ selectMode: true }), '★ a filter or a selection in use is always in sight');
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 the empty state');
// ═════════════════════════════════════════════════════════════════════════
{
  const html = paintThread([]);
  ok(/<p class="chp-empty-lede" id="chat-empty-lede">Ask your Articles pages anything \(23 pages\)\. Each answer numbers the pages it cites: press a number to open that page\.<\/p>/.test(html),
    '★ ONE sentence, with the domain and its live page count', html);
  ok(/data-chat-example="What are the main ideas in my Articles pages\?"/.test(html), '★ an example question that fills the composer');
  const stopped = paintThread([], { cancelNotice: { text: 'Stopped. Nothing was charged.' } });
  ok(/Stopped\. Nothing was charged\./.test(stopped), 'a stopped first question is still said on the empty thread');
}

// ═════════════════════════════════════════════════════════════════════════
section('§7 the reasoning stays shut until it is asked for');
// ═════════════════════════════════════════════════════════════════════════
{
  const slot = (rec) => new Function('escapeHtml', 'formatDurationMs', 'progressRingHtml',
    'let sendStream = ' + JSON.stringify(rec) + ';\n' +
    [extractConst(CHAT, 'STREAM_TAIL_LINES'), extractConst(CHAT, 'STREAM_TAIL_CHARS')].join('\n') + '\n' +
    ['reasoningTailText', 'streamSlotHtml', 'streamShapeKey'].map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn streamSlotHtml(4000);')(esc, (ms) => Math.round(ms / 1000) + 's', () => '<ring>');
  const rec = { sse: true, seen: true, reasoning: 'First I look at the retry pages…', content: '', reasoningView: 'hidden' };
  ok(/reasoningView: isPro\(\) \? 'tail' : 'hidden',/.test(stripJs(extract(CHAT, 'sendCurrentMessage'))), 'SOURCE: a turn starts with the reasoning shut; in Pro it runs in sight (v4.24.0, owner)');
  const shut = slot(rec);
  ok(!/First I look/.test(shut) && /Thinking…/.test(shut) && /chat-think-elapsed/.test(shut) && /data-stream-view="tail"[^>]*aria-expanded="false"[^>]*>Show reasoning</.test(shut), '★ shut: the title, the clock and "Show reasoning"');
  ok(/First I look/.test(slot({ ...rec, reasoningView: 'tail' })) && />Show all</.test(slot({ ...rec, reasoningView: 'tail' })), 'one press: the last lines, and "Show all"');
  ok(/data-stream-view="hidden"[^>]*>Hide reasoning</.test(slot({ ...rec, reasoningView: 'full' })), '…and "Hide reasoning" from the whole of it');
  const answering = slot({ ...rec, content: 'Two computers' });
  ok(!/First I look/.test(answering) && /Thought for/.test(answering) && /Two computers/.test(answering) && />Show reasoning</.test(answering), 'while the answer streams it stays shut, one press away');
}

// ═════════════════════════════════════════════════════════════════════════
section('§8 one version: nothing in Ask asks which mode is on; every task has its control');
// ═════════════════════════════════════════════════════════════════════════
{
  const dir = join(ROOT, 'src/public/next/views');
  const mine = ['chat.js', 'chat-list.js', 'chat.css', 'chat-list.css', ...readdirSync(join(dir, 'chat')).map((f) => 'chat/' + f)];
  const asks = mine.filter((f) => /\bisPro\b|onProChange|shared\/pro\.js|data-pro\b|data-detail|uiDetail/.test(readFileSync(join(dir, f), 'utf8')));
  // v4.24.0 (owner): Pro shows model, length and project in the box, model and time under an answer, and the running thoughts.
  ok(asks.every((f) => ['chat.js', 'chat/answer-parts.js'].includes(f)), '★ only these two files of Ask read the switch (' + mine.length + ' files)', asks.join(', '));
  const sidebar = extract(CHAT, 'renderSidebar');
  ok(/id="chat-new-btn"/.test(sidebar) && /id="chat-search-input"/.test(sidebar), 'New conversation and search');
  ok(/data-src-row=/.test(A.sourcesHtml([{ n: 1, path: 'a.md', type: 'entity', title: 'A' }], [])), 'a cited page opens its page (data-src-row)');
  const del = extract(CHAT, 'deleteConversationRow');
  ok(/openDeleteCard\(/.test(del), 'delete asks its delete card');
  const start = extract(CHAT, 'startCompile');
  ok(/confirmThen\(/.test(start) && /\/api\/compile\/estimate/.test(start), 'Save to wiki estimates and confirms its cost first');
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
  const stray = [...new Set(literal.filter((c) => !/^chp-/.test(c) && !/^btn(-|$)/.test(c) && c !== 'cur-sb-dot' && c !== 'chat-project-host'))]; // the host views/chat.js fills with the project control
  ok(stray.length === 0, 'page.js writes no class outside its layout set and the buttons (kit parts come from the kit\'s calls)', stray.join(', '));
  const css = readFileSync(join(dir, 'chat-page.css'), 'utf8');
  ok(!/(^|[\s,}])\.(?:kit|cur|chat)-/m.test(css), 'chat-page.css restyles no kit-, cur- or chat- class');
  const model = readFileSync(join(dir, 'model.js'), 'utf8');
  ok(!/document|window|class="/.test(model), 'model.js is DOM-free and draws no markup');
  const rendered = paintThread(FIXTURE) + paintMain({}) + paintThread([])
    + P.lengthSegmentedHtml('balanced') + P.quietLineHtml('x');
  const pageOnly = rendered.replace(/<div class="composer-stub"><\/div>/g, '');
  const KNOWN = /^(kit-|chp-|btn|visually-hidden$|is-|lb|cur-sb-dot|page-chip|answer-|chat-|tx-|ai-run|xp)/;
  const classes = [...new Set([...pageOnly.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))];
  const odd = classes.filter((c) => !KNOWN.test(c));
  ok(odd.length === 0, 'the rendered page uses only kit, chp- layout, button, answer and the view\'s own message classes (' + classes.length + ' checked)', odd.join(', '));
  ok(/from '\.\.\/\.\.\/shared\/(object-page|notice|tabs|button)\.js'/.test(page), 'page.js composes the kit\'s parts (page anatomy, notice, segmented, button)');
  const usdOk = !/toFixed\(/.test(page + model);
  ok(usdOk && /formatUsdTypical/.test(model) && /from '\.\.\/\.\.\/shared\/format-usd\.js'/.test(model) && /fmtCount/.test(page),
    'every figure goes through shared/format.js / format-usd.js');
}

// ═════════════════════════════════════════════════════════════════════════
section('§10 a repaint of the page keeps the draft and never leaves focus on <body>');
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
    new Function('document', 'isCurrentMount', 'renderShell', 'autosize',
      extract(CHAT, 'renderShellKeepingComposer') + '\nreturn renderShellKeepingComposer;')(
      doc, () => true, () => {
        painted++;
        // A repaint replaces the text box and drops focus to <body>.
        ta = Object.assign({}, ta, { value: '', selectionStart: 0, selectionEnd: 0, focus() { doc.activeElement = this; } });
        doc.activeElement = body;
        doc.removed = focusedId === 'gone-control';
      }, () => {})(1);
    return { doc, ta: doc.getElementById('chat-input'), painted };
  };
  const a = run('chat-input');
  ok(a.painted === 1 && a.ta.value === 'half a question' && a.ta.selectionStart === 4, '★ the draft and caret survive');
  ok(a.doc.activeElement && a.doc.activeElement.id === 'chat-input', '…and focus is back in the composer, not on <body>');
  const b = run('chat-save');
  ok(b.doc.activeElement.id === 'chat-save', 'a control that still exists gets focus back');
  const c = run('gone-control');
  ok(c.doc.activeElement.id === 'chat-input', '★ a control the repaint does not draw hands focus to the composer — never <body>');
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
    ['deleteConversationRow', /focusAfter:\s*\(\)\s*=>\s*focusOffBody\('\.chat-conv-pane \[data-conv-select\]', '#chat-new-btn'\)/],
    ['deleteSelectedConversations', /focusAfter:\s*\(\)\s*=>\s*focusOffBody\('#chat-bulk-delete', '#chat-select-btn'/],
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
  const price = (entry, provider) => (u) => DEPS.lifted.messageCostUsd({ model: entry.id, usage: u },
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
  const pa = (u) => DEPS.lifted.messageCostUsd({ model: HAIKU.id, usage: u }, { offerable: { gemini: [], anthropic: [Object.assign({ provider: 'anthropic' }, HAIKU)], openrouter: [] }, availableProviders: ['anthropic'] });
  const aHi = M.twoStepAnswerRange(HAIKU, pa, { planned: true, provider: 'anthropic' });
  const aHiPlain = M.twoStepAnswerRange(HAIKU, pa, { planned: true, provider: 'gemini' });
  ok(aHi.high > aHiPlain.high - 1 && Math.abs(aHi.high - (pa(full(M.TYPICAL_PLAN_RANGE.highCached)) + pa(full(M.TYPICAL_ANSWER_RANGE.high)))) < 1e-12 && aHi.low === aHiPlain.low,
    'Anthropic: the high end prices the stable card block at the cache-write rate (10,200 in + 6,800 written); the low end is unchanged', JSON.stringify({ aHi, aHiPlain }));
  // each call priced SEPARATELY by the tier-aware pricer: a tiered model under 100k per call is NOT priced as one 100k+ call
  const TIERED = { id: 'claude-haiku-5-5', label: 'Haiku 5.5', input: 0.1, output: 0.5, priceTierThresholdTokens: 100000, priceAbove: { input: 0.5, output: 2.5 } };
  const pt = (u) => DEPS.lifted.messageCostUsd({ model: TIERED.id, usage: u }, { offerable: { gemini: [], anthropic: [Object.assign({ provider: 'anthropic' }, TIERED)], openrouter: [] }, availableProviders: ['anthropic'] });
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
  // the thread: total + two parts; fallback sentence; a failure after step 1 was billed
  const PL = { how: 'planner', by: 'date', chosen: [{ path: 'concepts/punched-card.md', why: 'named in the question' }], cardsShown: { sources: 40, other: 60 }, cardsTotal: 3457, failed: null,
    model: 'gemini-3.5-flash-lite', usage: { inputTokens: 9000, outputTokens: 300, cachedReadTokens: 0, cacheWriteTokens: 0 }, priced: { free: false, inPerM: 0.3, outPerM: 2.5, costUsd: 0.0036, at: '2026-12-08T10:00:00.000Z' } };
  const T1 = [{ role: 'user', content: 'q' }, Object.assign({}, FIXTURE[1], { read: Object.assign({}, READ, { plan: PL }) })];
  const FB = [{ role: 'user', content: 'q' }, Object.assign({}, FIXTURE[1], { read: Object.assign({}, READ, { plan: { how: 'fallback', chosen: [], failed: 'bad-reply', priced: PL.priced, usage: PL.usage } }) })];
  const BAD = [{ role: 'user', content: 'q' }, { role: 'assistant', content: '', error: 'Gemini is having problems on its side right now.', errorSpentPlan: PL.priced }];
  {
    const t = textOf(parseHtml(paintThread(T1)), { skipPro: true }).replace(/\s+/g, ' ');
    ok(/\$0\.0057/.test(t) && /choosing pages \$0\.0036 · answer \$0\.0021/.test(t), '★ the cost line is the TOTAL ($0.0036 + $0.0021 = $0.0057) and its two parts', t.slice(-260));
    const fb = textOf(parseHtml(paintThread(FB)), { skipPro: true }).replace(/\s+/g, ' ');
    ok(fb.includes('Pages were chosen by matching words — choosing pages from the wiki’s cards failed (the reply could not be read).') && /choosing pages \$0\.0036/.test(fb), '★ the fallback sentence and the billed step 1 are on the face');
    const bad = textOf(parseHtml(paintThread(BAD)), { skipPro: true }).replace(/\s+/g, ' ');
    ok(/Choosing the pages to read was already billed: \$0\.0036\./.test(bad), '★ a failure after step 1 was billed says what step 1 cost');
  }
  const plain = textOf(parseHtml(paintThread([FIXTURE[0], FIXTURE[1]])), { skipPro: true }).replace(/\s+/g, ' ');
  ok(!/choosing pages|already billed/.test(plain), 'CONTROL: an ordinary one-call answer says nothing of choosing pages');
  // v4.24.0: in Pro the model and the time stand under every answer; Default keeps them in "What it read"
  globalThis.isPro = () => true;
  const inPro = textOf(parseHtml(paintThread([FIXTURE[0], Object.assign({}, FIXTURE[1], { elapsedMs: 2700 })])), { skipPro: true }).replace(/\s+/g, ' ');
  globalThis.isPro = () => false;
  ok(/Cost \$\S+ · \S[^·]* · 3 s/.test(inPro) && !/ · 3 s/.test(plain), '★ Pro: which model answered and how long it took, in sight', inPro.slice(-200));
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-chat-page: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
