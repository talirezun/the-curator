#!/usr/bin/env node
/**
 * test-ask-save-menu.js — OFFLINE. The Ask column's money and kit rules
 * (CONTRACT Amendment 6 §3, package G), over the REAL modules:
 *
 *   §1 Save ▾ (views/chat/save-menu.js): the default shape (owner Q1: a
 *      research page when the chat asked about map-selected pages, else the
 *      whole conversation); each shape's price ON its face == the kit's words
 *      for priceOfEstimate(est); a refusal, an unknown cost ("…", asks first),
 *      no key (disabled, the key line), the run line — said in BOTH modes;
 *      Save this view only with the map open; nothing in the menu is Pro-only.
 *   §2 the controller in a small DOM: one estimate per shape, a priced press
 *      saves that shape with NO confirm, the unknown press asks first, Esc
 *      closes with focus back on Save.
 *   §3 the composer's ONE paid primary (views/chat.js composerPrimaryButtonHtml):
 *      its data-kit-cost == costText(nextAnswerPriceRange()); the quiet line has
 *      no "$"; Stop is the kit's, same id.
 *   §4 Ask again is priced BEFORE it spends: in re-ask mode every dialog row
 *      carries that model's per-answer range (typicalAnswerRange +
 *      messageCostUsd), equal to what the Ask button would say on that model.
 *   §5 no control outside the kit (test-helpers/kit-controls.js) over the head,
 *      the composer, the Save menu, the map band and the full-screen panel, both
 *      modes; CONTROL: .btn-ai back on Save is reported.
 *
 *   node scripts/test-ask-save-menu.js
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageParityFaults } from './test-helpers/pro-guard.js';
import { kitControlFaults } from './test-helpers/kit-controls.js';
import { chatThreadDeps } from './test-helpers/chat-thread-deps.js';
import { loadAnswerModules } from './test-helpers/answer-modules.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHAT = readFileSync(join(ROOT, 'src/public/next/views/chat.js'), 'utf8');
const SM = await import('../src/public/next/views/chat/save-menu.js');
const KM = await import('../src/public/next/views/chat/keep-model.js');
const P = await import('../src/public/next/views/chat/page.js');
const M = await import('../src/public/next/views/chat/model.js');
const BTN = await import('../src/public/next/shared/button.js');
const { A } = await loadAnswerModules();

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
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
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const EST = (low, high, extra) => Object.assign({ compilable: true, estimate: { priceKnown: true, usdLow: low, usdHigh: high } }, extra || {});
const PRICED = { full: EST(0.01, 0.02), 'research-page': EST(0.004, 0.004) };
const base = (over) => Object.assign({
  domainName: 'Early Computing', quoted: 8, def: 'full',
  shapes: [{ shape: 'full', est: PRICED.full }, { shape: 'research-page', est: PRICED['research-page'] }],
}, over || {});

// ═════════════════════════════════════════════════════════════════════════
section('§1 SAVE ▾ — the default shape, each price on its face, every outcome in both modes');
// ═════════════════════════════════════════════════════════════════════════
{
  ok(SM.defaultShape([{ role: 'user', content: 'q' }, { role: 'assistant', content: 'a' }]) === 'full', '★ owner Q1: no question about selected pages → the whole conversation');
  ok(SM.defaultShape([{ role: 'user', content: 'q', pinned: { paths: ['entities/a.md'] } }]) === 'research-page', '★ owner Q1: a question about map-selected pages → a research page');
  ok(SM.defaultShape([{ role: 'user', content: 'q', pinned: { paths: [] } }]) === 'full', 'an empty selection is not a selection question');

  for (const def of ['full', 'research-page']) {
    const html = SM.saveMenuHtml(base({ def }));
    const first = /data-save-shape="([^"]+)"/.exec(html)[1];
    ok(first === def, '★ the default (' + def + ') is the FIRST item, the other one choice away');
    for (const shape of KM.SHAPES) {
      const btn = new RegExp('<button[^>]*data-save-shape="' + shape + '"[^>]*>').exec(html)[0];
      // fix round A (M18): the face is checked against the kit's words for the estimate's OWN
      // numbers (a dumb cross-check), never against priceFaceOf/priceOfEstimate — the code under test
      const e = PRICED[shape].estimate;
      const want = BTN.costText(e.usdLow === e.usdHigh ? { usd: e.usdHigh } : { low: e.usdLow, high: e.usdHigh });
      ok(new RegExp('data-kit-cost="' + want.replace(/[$.*+?()[\]{}|^]/g, '\\$&') + '"').test(btn), '★ ' + def + ': "' + shape + '" carries ITS estimate on its face (' + want + ')', btn);
      ok(SM.priceFaceOf(PRICED[shape]) === want, def + ': priceFaceOf says the same words', SM.priceFaceOf(PRICED[shape]) + ' vs ' + want);
    }
    ok(/<button[^>]*data-kit-btn="primary"[^>]*data-save-shape="/.test(html.slice(0, html.indexOf('data-save-shape') + 40)) || /data-kit-btn="primary"/.test(html.slice(0, html.indexOf('</button>'))),
      def + ': the default is the menu\'s one primary');
    ok(/>Save to Early Computing</.test(html), def + ': the default reads "Save to ‹domain›"');
  }
  ok(!/confirm|Are you sure/i.test(SM.saveMenuHtml(base())), '★ no confirm in the menu — the price is on the button (owner Q1)');
  ok(/\$0\.01/.test(words(SM.saveMenuHtml(base()))) && /\$0\.02/.test(words(SM.saveMenuHtml(base()))), 'M18 CROSS-CHECK: the whole conversation\'s range shows BOTH ends ($0.01 and $0.02)', words(SM.saveMenuHtml(base())));

  // fix round A (F3): the fallback rung the estimate names is said on the priced item, before the press
  {
    const FB = { provider: 'gemini', model: 'gemini-3.7-flash', free: false, priceKnown: true, inPerM: 0.75, outPerM: 3.75, rungs: 2 };
    const withFb = (est) => ({ ...est, provider: 'gemini', model: 'gemini-3.5-flash-lite', estimate: { ...est.estimate, fallback: FB } });
    const h = SM.saveMenuHtml(base({ shapes: [{ shape: 'full', est: withFb(PRICED.full) }, { shape: 'research-page', est: withFb(PRICED['research-page']) }] }));
    const said = 'If Gemini "gemini-3.5-flash-lite" is unavailable, The Curator may fall back to Gemini "gemini-3.7-flash", priced $0.75 / $3.75 per 1M input / output tokens.';
    const items = h.split('<div class="chp-save-item">').slice(1, 3);
    ok(items.length === 2 && items.every((it) => words(it).replace(/&quot;/g, '"').includes(said)),
      '★ F3: each priced Save item says the model a fallback walk would bill and its price (v4.13.0\'s words)', items.map((it) => words(it)).join(' || '));
    ok(items.every((it) => /<p class="chp-save-says" data-save-fallback data-never-pro>/.test(it)), '★ F3: the fallback line is never Pro-only (data-never-pro; the menu takes no `pro`)');
    ok(!/fall back/.test(words(SM.saveMenuHtml(base()))), 'F3 CONTROL: an estimate with no fallback rung says nothing of one');
    const freeFb = withFb(PRICED.full); freeFb.estimate.fallback = { ...FB, free: true };
    ok(/may fall back to Gemini &quot;gemini-3\.7-flash&quot;, which is free\./.test(SM.saveMenuHtml(base({ shapes: [{ shape: 'full', est: freeFb }] }))), 'F3: a free rung is said free');
    const noPrice = withFb(PRICED.full); noPrice.estimate.fallback = { ...FB, priceKnown: false, inPerM: null, outPerM: null };
    ok(/which has no published price/.test(SM.saveMenuHtml(base({ shapes: [{ shape: 'full', est: noPrice }] }))), 'F3: an unpriced rung is said unpriced, never "$0"');
    const fp = pageParityFaults({ simpleTabs: { m: h }, proTabs: { m: h } });
    ok(fp.length === 0, 'F3: nothing about the fallback is Pro-only', fp.join('\n'));
  }

  // the outcomes, both modes: the menu takes no `pro` — the SAME markup in Simple and Pro
  const states = {
    refusal: base({ shapes: [{ shape: 'full', est: { compilable: false, refusal: 'This domain is a read-only Shared Brain read-only copy.' } }, { shape: 'research-page', est: PRICED['research-page'] }] }),
    unknown: base({ shapes: [{ shape: 'full', est: { compilable: true, estimate: { priceKnown: false } } }, { shape: 'research-page', est: null }] }),
    noKey: base({ noKey: true, keyLineHtml: '<p class="ai-run" role="note" id="chat-compile-runline"><span class="ai-run-main">Needs an API key · <button type="button" class="ai-run-door" data-ai-run-door="keys">Add one in AI model &amp; keys</button></span></p>' }),
    runLine: base({ runLineHtml: '<p class="ai-run" role="note"><span class="ai-run-main">Runs on Flash Lite 3.5</span></p>' }),
    loading: base({ shapes: [{ shape: 'full', est: 'loading' }, { shape: 'research-page', est: 'loading' }] }),
  };
  const r = (k) => SM.saveMenuHtml(states[k]);
  ok(/read-only Shared Brain read-only copy/.test(words(r('refusal'))) && /<button[^>]*data-save-shape="full"[^>]*disabled|<button[^>]*disabled[^>]*data-save-shape="full"/.test(r('refusal')),
    '★ a refusal (compilable:false) is said in the menu and its button is disabled');
  ok(/<button[^>]*data-save-unknown[^>]*>/.test(r('unknown')) && /Save to Early Computing…/.test(words(r('unknown'))) && !/data-save-shape="full"[^>]*data-kit-cost/.test(r('unknown')) &&
    /could not be estimated: you are asked before anything is spent/.test(words(r('unknown'))),
    '★ ASK-3: no estimate → "Save to ‹domain›…" with NO price, and the menu says it will ask first');
  ok(/Needs an API key/.test(words(r('noKey'))) && (r('noKey').match(/data-save-shape="[^"]+"[^>]*disabled|disabled[^>]*data-save-shape/g) || []).length === 2,
    '★ no key: both priced items disabled, the key line and its door said in the menu');
  ok(/Runs on Flash Lite 3\.5/.test(words(r('runLine'))), '★ the run line is said in the menu');
  ok(/Checking the cost…/.test(words(r('loading'))) && !/data-kit-cost/.test(r('loading')), 'while the estimate is read: "Checking the cost…", never a guessed price');
  for (const k of Object.keys(states)) {
    const h = r(k);
    const f = pageParityFaults({ simpleTabs: { m: h }, proTabs: { m: h } });
    ok(f.length === 0 && /data-never-pro/.test(h), k + ': nothing in the menu is Pro-only (one markup; the outcomes carry data-never-pro)', f.join('\n'));
  }
  ok(!/Save this view/.test(SM.saveMenuHtml(base({ mapOpen: false }))) && /Save this view/.test(SM.saveMenuHtml(base({ mapOpen: true, canView: true }))),
    'Save this view only with the map open; Copy as Markdown always');
  ok(/Copy as Markdown/.test(SM.saveMenuHtml(base())) && /free/.test(words(SM.saveMenuHtml(base()))), 'Copy as Markdown is said free');
  ok(/<button[^>]*id="chat-compile-btn"[^>]*>/.test(SM.saveTriggerHtml({})) && /data-kit-btn="secondary"/.test(SM.saveTriggerHtml({})) && /Saving… 42%/.test(SM.saveTriggerHtml({ busy: true, pct: 42 })) && / disabled/.test(SM.saveTriggerHtml({ busy: true, pct: 42 })),
    'the trigger: a kit secondary "Save" with its id; "Saving… 42%" and disabled while a save runs');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 the controller — one estimate per shape, a priced press saves with no confirm, Esc');
// ═════════════════════════════════════════════════════════════════════════
{
  const { makeDocument } = await import('./test-helpers/map-dom.js');
  const doc = makeDocument('<div id="view-root"><div id="chat-head">' + SM.saveTriggerHtml({}) + '</div></div>');
  globalThis.document = doc;
  const asked = [];
  const did = [];
  const state = { activeDomain: 'early', activeConversationId: 'c1', thread: [{ role: 'user', content: 'q' }], compileBusy: false, compileOwner: null, compileKeyAttrs: '' };
  let ests = PRICED;
  const menu = SM.createSaveMenu({
    state, domainName: () => 'Early Computing', quoted: () => 8, mapOpen: () => false,
    fetchEstimate: (dom, conv, shape) => { asked.push(dom + '/' + conv + '/' + shape); return Promise.resolve(ests[shape]); },
    keepCompile: (shape) => { did.push('save:' + shape); return Promise.resolve(); },
    askFirst: (shape) => { did.push('ask:' + shape); },
    copyText: () => '# x', writeClipboard: () => Promise.resolve(),
  });
  doc.getElementById('view-root').addEventListener('click', (e) => menu.onClick(e));
  const flush = () => new Promise((r) => setTimeout(r, 0));
  doc.getElementById('chat-compile-btn').click();
  await flush(); await flush();
  ok(asked.sort().join() === 'early/c1/full,early/c1/research-page', '★ opening asks the estimate once per shape', asked.join());
  ok(doc.getElementById('chat-compile-btn').getAttribute('aria-expanded') === 'true' && !!doc.getElementById('chat-save-menu'), 'the trigger says it is expanded; the menu is in the head');
  // F5: the priced item holds focus when it is pressed (a keyboard user's Enter)
  doc.getElementById('chat-save-menu').querySelector('[data-save-shape="full"]').focus();
  doc.getElementById('chat-save-menu').querySelector('[data-save-shape="full"]').click();
  await flush();
  ok(did.join() === 'save:full' && !doc.getElementById('chat-save-menu'), '★ a priced press saves THAT shape at once — no confirm dialog (owner Q1)');
  ok(doc.activeElement === doc.getElementById('chat-compile-btn'), '★ F5: the pressed item is gone — focus goes back to Save, never <body>', doc.activeElement && (doc.activeElement.id || doc.activeElement.tagName));
  ests = { full: { compilable: true, estimate: { priceKnown: false } }, 'research-page': PRICED['research-page'] };
  menu.toggle(true); await flush(); await flush();
  doc.getElementById('chat-save-menu').querySelector('[data-save-shape="full"]').click();
  ok(did.join() === 'save:full,ask:full', '★ ASK-3: the cost-unknown press ASKS first (the existing confirm), it never saves blind');
  menu.toggle(true); await flush();
  ok(menu.onKey({ key: 'Escape', preventDefault() {}, stopPropagation() {} }) === true && !doc.getElementById('chat-save-menu') && doc.activeElement === doc.getElementById('chat-compile-btn'),
    'Esc closes the menu first, focus back on Save');
  delete globalThis.document;
}
{
  // F5 while the save runs: Save is disabled ("Saving… N%", views/chat.js updateCompileButtonBusy runs
  // synchronously inside keepCompile), so focus goes where the run is — focusWhileSaving — never <body>
  const { makeDocument } = await import('./test-helpers/map-dom.js');
  const doc = makeDocument('<div id="view-root"><div id="chat-head">' + SM.saveTriggerHtml({}) + '</div><div id="chat-thread"></div><textarea id="chat-input"></textarea></div>');
  globalThis.document = doc;
  const state = { activeDomain: 'early', activeConversationId: 'c1', thread: [{ role: 'user', content: 'q' }], compileBusy: false, compileOwner: null, compileKeyAttrs: '' };
  let landed = 0;
  let ests = PRICED;
  const asked = [];
  const menu = SM.createSaveMenu({
    state, domainName: () => 'Early Computing', quoted: () => 8, mapOpen: () => false,
    fetchEstimate: (dom, conv, shape) => { asked.push(shape); return Promise.resolve(ests[shape]); },
    keepCompile: () => { doc.getElementById('chat-compile-btn').disabled = true; return new Promise(() => {}); },
    focusWhileSaving: () => { landed++; doc.getElementById('chat-input').focus(); },
  });
  doc.getElementById('view-root').addEventListener('click', (e) => menu.onClick(e));
  const flush = () => new Promise((r) => setTimeout(r, 0));
  menu.toggle(true); await flush(); await flush();
  const item = doc.getElementById('chat-save-menu').querySelector('[data-save-shape="full"]');
  item.focus(); item.click();
  ok(landed === 1 && doc.activeElement === doc.getElementById('chat-input'), '★ F5: Save is disabled while the run lasts — focus goes to what the run shows (focusWhileSaving), never <body>',
    doc.activeElement && (doc.activeElement.id || doc.activeElement.tagName));
  doc.getElementById('chat-compile-btn').disabled = false;
  // L4: an answer lands while the menu is open — its prices are read again
  menu.toggle(true); await flush(); await flush();
  const n0 = asked.length;
  const faceOf = () => (doc.getElementById('chat-save-menu').querySelector('[data-save-shape="full"]') || { getAttribute: () => null }).getAttribute('data-kit-cost');
  const before = faceOf();
  ests = { full: EST(0.03, 0.05), 'research-page': EST(0.004, 0.004) };
  menu.refresh();
  ok(/Checking the cost…/.test(words(doc.getElementById('chat-save-menu').outerHTML)), '★ L4: while the new estimate is read the old price is not pressable ("Checking the cost…")');
  await flush(); await flush();
  ok(asked.length === n0 + 2 && faceOf() === BTN.costText({ low: 0.03, high: 0.05 }) && faceOf() !== before && !!doc.getElementById('chat-save-menu'),
    '★ L4: refresh() re-reads both prices and the open menu shows the new one (it stays open)', before + ' → ' + faceOf());
  menu.toggle(false);
  const n1 = asked.length;
  menu.refresh(); await flush();
  ok(asked.length === n1, 'L4 CONTROL: a closed menu asks nothing (the next open estimates)');
  delete globalThis.document;
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 the composer\'s ONE paid primary — its price IS the estimate; the quiet line has none');
// ═════════════════════════════════════════════════════════════════════════
const D = await chatThreadDeps({ pro: false });
const OFFERABLE = { gemini: [
  { id: 'gemini-3.5-flash-lite', label: 'Flash Lite 3.5', input: 0.3, output: 2.5 },
  { id: 'gemini-3.7-flash', label: 'Flash 3.7', input: 0.75, output: 3.75 },
  { id: 'free-x', label: 'Free X', input: 0, output: 0, free: true },
] };
function composer(over = {}) {
  const state = Object.assign({
    sending: false, chatModel: null, modelProvider: null, buildModelId: 'gemini-3.5-flash-lite', buildProvider: 'gemini',
    buildLiveMissing: null, buildFellBackFrom: null, responseStyle: 'balanced', activeProject: null, activeConversationId: null,
    domains: [{ slug: 'articles', displayName: 'Articles' }], activeDomain: 'articles',
    offerable: OFFERABLE, availableProviders: ['gemini'], models: { gemini: 'gemini-3.5-flash-lite' },
  }, over);
  return new Function('escapeHtml', 'icon', 'state', 'quietLineHtml', 'quietLineText', 'typicalAnswerRange', 'messageCostUsd', 'resolveChatModel',
    'modelDisplayLabel', 'providerDisplayLabel', 'button', 'costText', 'offerableEntries',
    ['composerPrimaryButtonHtml', 'nextAnswerModel', 'nextAnswerPriceRange', 'composerQuietText', 'renderComposerHtml', 'reaskRowPriceText'].map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn { renderComposerHtml, composerQuietText, nextAnswerPriceRange, composerPrimaryButtonHtml, reaskRowPriceText, state };')(
    esc, () => '<svg></svg>', state, P.quietLineHtml, M.quietLineText, M.typicalAnswerRange, D.lifted.messageCostUsd, D.lifted.resolveChatModel,
    D.lifted.modelDisplayLabel, (p) => p, BTN.button, BTN.costText, D.lifted.offerableEntries);
}
{
  for (const over of [{}, { chatModel: 'gemini-3.7-flash', modelProvider: 'gemini' }, { chatModel: 'free-x', modelProvider: 'gemini' }]) {
    const c = composer(over);
    const html = c.renderComposerHtml({ slug: 'articles', displayName: 'Articles' });
    const btn = /<button[^>]*id="chat-send-btn"[^>]*>/.exec(html)[0];
    const range = c.nextAnswerPriceRange();
    const want = BTN.costText(range === "free" ? { usd: 0 } : Object.assign({}, range, { exact: true }));
    ok(/data-kit-btn="primary"/.test(btn) && btn.includes('data-kit-cost="' + want + '"'), '★ Ask\'s price == costText(nextAnswerPriceRange()) on ' + (over.chatModel || 'the default') + ' (' + want + ')', btn);
    ok(!/\$/.test(c.composerQuietText()), '★ …and the quiet line carries no "$"', c.composerQuietText());
  }
  const stop = composer({ sending: true }).composerPrimaryButtonHtml(true);
  ok(/id="chat-send-btn"/.test(stop) && /data-send-stop/.test(stop) && /data-kit-btn="secondary"/.test(stop) && /Stop/.test(stop), 'busy: Stop, a kit button with the same id (one element, one listener)');
  const none = composer({ availableProviders: [], offerable: {} }).composerPrimaryButtonHtml(false);
  ok(/>Ask</.test(none) && !/data-kit-cost/.test(none), 'no key: a plain "Ask", never a guessed price');
  // the selection's button stays the ONE button while a selection exists
  const css = readFileSync(join(ROOT, 'src/public/next/views/chat/chat-page.css'), 'utf8');
  ok(/#chat-composer\[data-selection\] #chat-send-btn:not\(\[data-send-stop\]\) \{ display: none; \}/.test(css), '#chat-sel-ask is the one paid button while a selection exists (Ask hides; Stop never)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 ASK AGAIN is priced before it spends — per answer, on every row');
// ═════════════════════════════════════════════════════════════════════════
{
  const c = composer();
  for (const entry of OFFERABLE.gemini) {
    const text = c.reaskRowPriceText('gemini', entry);
    const c2 = composer({ chatModel: entry.id, modelProvider: 'gemini' });
    const r = c2.nextAnswerPriceRange();
    const want = r === 'free' ? 'free' : BTN.costText(Object.assign({}, r, { exact: true })) + " an answer";
    ok(text === want, '★ ' + entry.label + ': the dialog row says "' + text + '" — what ONE answer costs, the Ask button\'s own estimate', want);
  }
  ok(!/\/\s*1M|per million/i.test(c.reaskRowPriceText('gemini', OFFERABLE.gemini[0])), '★ never a $/1M rate alone');
  ok(c.reaskRowPriceText('gemini', { id: 'mystery', label: 'Mystery' }) === 'price not published', 'an unpriced model says so in words, never "$0"');
  // the dialog's REAL list builder draws it on every row in re-ask mode only
  const list = new Function('escapeHtml', 'icon', 'modelRowBodyHtml', 'formatModelSummary', 'providerWord', 'isChatDefaultRow', 'isRecommendedAskRow',
    ['renderModelRowBodyHtml', 'renderModelOptionHtml', 'renderModelMenuHtml'].map((n) => extract(CHAT, n)).join('\n') + '\nreturn renderModelMenuHtml;')(
    esc, () => '<svg></svg>', () => '<span class="mr-body"></span>', () => '', (p) => p, () => false, () => false);
  const rows = OFFERABLE.gemini.map((entry) => ({ provider: 'gemini', entry }));
  const reask = list(rows, null, { starred: [], perAnswer: c.reaskRowPriceText });
  const pick = list(rows, null, { starred: [] });
  ok((reask.match(/data-reask-price/g) || []).length === 3 && (pick.match(/data-reask-price/g) || []).length === 0, '★ re-ask mode: every row carries its per-answer price; the pick mode is unchanged');
  ok(/data-reask-price[^>]*>[^<]*an answer</.test(reask) && /data-never-pro/.test(reask), 'the price sits INSIDE the row\'s press target (read before the press), never Pro-only');
  const src = extract(CHAT, 'renderBrowseBodyHtml');
  ok(/perAnswer: browseUi\.mode === 'reask' \? reaskRowPriceText : null/.test(src), 'the dialog body asks for it in re-ask mode (source line: the mode is the dialog\'s own)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 NO CONTROL OUTSIDE THE KIT — head, composer, Save menu, map band, full-screen panel');
// ═════════════════════════════════════════════════════════════════════════
{
  const info = BTN.infoTip({ id: 'chat-page-info', key: 'chat.page', more: { label: 'More about Ask', attrs: { 'data-ask-more': '' } } });
  const surfaces = (pro) => ({
    head: P.chatHeadHtml({ pro, title: 'A chat', domainName: 'Early', infoHtml: info, sentence: '2 questions',
      mapHtml: P.mapButtonHtml({ open: false, isNew: true }), actionHtml: SM.saveTriggerHtml({}), qline: { n: 2, index: 2, text: 'which mattered most?' } }),
    off: P.mapButtonHtml({ off: true }),
    composer: composer().renderComposerHtml({ slug: 'articles', displayName: 'Articles' }) + composer().composerPrimaryButtonHtml(true),
    menu: SM.saveMenuHtml(base({ mapOpen: true, canView: true, views: [{ id: 'v1', name: 'View 1' }], status: 'Copied' })),
    band: P.mapHeadHtml({ hasAnswer: true, read: 50, quoted: 8, domainName: 'Early', full: false }) + P.mapHeadHtml({ hasAnswer: true, read: 50, quoted: 8, domainName: 'Early', full: true }),
    panel: P.mapPanelHtml({ sourcesHtml: A.sourcesHtml([{ n: 1, path: 'a.md', type: 'entity', title: 'A' }], [], { map: { panel: true, headEnd: P.hideListButtonHtml(), foot: P.panelFootHtml('Cost $0.0048') } }), count: 1 }) +
      P.mapPanelHtml({ sourcesHtml: 'x', count: 8, hidden: true }),
  });
  for (const pro of [false, true]) {
    const s = surfaces(pro);
    for (const [k, h] of Object.entries(s)) {
      // the ⓘ's ✕ is drawn on open by shared/text.js (data-tx-close), not in this markup
      const f = kitControlFaults(h);
      ok(f.length === 0, (pro ? 'Pro' : 'Simple') + ': ' + k + ' has only kit controls', f.join('\n'));
    }
  }
  const s = surfaces(false);
  ok(/data-kit-btn="secondary"[^>]*id="chat-map-btn"|id="chat-map-btn"[^>]*data-kit-btn="secondary"/.test(s.head) && /aria-pressed="false"/.test(s.head) && />Show the map</.test(s.head),
    '★ ASK-18: "Show the map", a kit secondary with aria-pressed');
  ok(/>Hide the map</.test(P.mapButtonHtml({ open: true })) && /aria-pressed="true"/.test(P.mapButtonHtml({ open: true })) && />Map ⤢</.test(P.mapButtonHtml({ phone: true })),
    '★ pressed: "Hide the map"; a phone: "Map ⤢"');
  ok(/<kbd class="chp-kbd"[^>]*>Esc<\/kbd><\/button>/.test(s.band) && !/chat-map-keep-btn|Keep/.test(s.band), 'the band: "Leave full screen" carries Esc as a key hint; Keep left it');
  ok(/data-never-pro[^>]*>Cost \$0\.0048/.test(s.panel) && />Hide list</.test(s.panel) && />Cited pages · 8</.test(s.panel), '★ ASK-13: the panel\'s cost foot (never Pro-only), Hide list and its tab');
  // CONTROL: the rule fires on a retired face back on Save
  const bad = s.head.replace('data-save-trigger=""', 'data-save-trigger="" class="btn-ai"').replace(/<button type="button" class="btn btn-secondary kit-btn" id="chat-compile-btn"/, '<button type="button" class="btn btn-ai btn-xs chat-compile-pill" id="chat-compile-btn"');
  ok(bad !== s.head && kitControlFaults(bad).some((f) => /btn-ai|chat-compile-pill/.test(f)), 'CONTROL: .btn-ai back on Save IS reported');
  ok(kitControlFaults('<button type="button" class="chp-qline-btn">↑ Q2</button>').length === 1, 'CONTROL: a bare text button IS reported');
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-ask-save-menu: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
