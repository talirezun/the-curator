// test-helpers/ask-column-surfaces.js — the Ask column's G-owned surfaces,
// rendered by the REAL renderers in Node (CONTRACT Amendment 6 §3): the head
// (the map's door while no answer has one · Save ▾ · the ⓘ), the composer's ONE paid Ask (and its Stop),
// the Save ▾ menu, the map band and the full-screen panel, plus the Ask again
// dialog's rows in re-ask mode. Shared by test-ask-save-menu.js (money and
// words) and test-ask-kit-controls.js (no control outside the kit), so the two
// suites read the same markup. `composer(over)` lifts views/chat.js's composer
// functions by their literal text (chat.js needs a browser to import).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chatThreadDeps } from './chat-thread-deps.js';
import { loadAnswerModules } from './answer-modules.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CHAT = readFileSync(join(ROOT, 'src/public/next/views/chat.js'), 'utf8');
const SM = await import('../../src/public/next/views/chat/save-menu.js');
const P = await import('../../src/public/next/views/chat/page.js');
const M = await import('../../src/public/next/views/chat/model.js');
const BTN = await import('../../src/public/next/shared/button.js');
const { A } = await loadAnswerModules();
const D = await chatThreadDeps();

export function extract(source, name) {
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
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const EST = (low, high) => ({ compilable: true, estimate: { priceKnown: true, usdLow: low, usdHigh: high } });
export const PRICED = { full: EST(0.01, 0.02), 'research-page': EST(0.004, 0.004) };
export const saveBase = (over) => Object.assign({
  domainName: 'Early Computing', quoted: 8, def: 'full',
  shapes: [{ shape: 'full', est: PRICED.full }, { shape: 'research-page', est: PRICED['research-page'] }],
}, over || {});

export const OFFERABLE = { gemini: [
  { id: 'gemini-3.5-flash-lite', label: 'Flash Lite 3.5', input: 0.3, output: 2.5 },
  { id: 'gemini-3.7-flash', label: 'Flash 3.7', input: 0.75, output: 3.75 },
  { id: 'free-x', label: 'Free X', input: 0, output: 0, free: true },
] };

export function composer(over = {}) {
  const state = Object.assign({
    sending: false, chatModel: null, modelProvider: null, buildModelId: 'gemini-3.5-flash-lite', buildProvider: 'gemini',
    buildLiveMissing: null, buildFellBackFrom: null, responseStyle: 'balanced', activeProject: null, activeConversationId: null,
    domains: [{ slug: 'articles', displayName: 'Articles' }], activeDomain: 'articles',
    offerable: OFFERABLE, availableProviders: ['gemini'], models: { gemini: 'gemini-3.5-flash-lite' },
  }, over);
  return new Function('escapeHtml', 'icon', 'state', 'quietLineHtml', 'askLineText', 'typicalAnswerRange', 'messageCostUsd', 'resolveChatModel',
    'modelDisplayLabel', 'providerDisplayLabel', 'button', 'costText', 'offerableEntries',
    ['composerPrimaryButtonHtml', 'nextAnswerModel', 'nextAnswerPriceRange', 'composerQuietText', 'renderComposerHtml', 'reaskRowPriceText'].map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn { renderComposerHtml, composerQuietText, nextAnswerPriceRange, composerPrimaryButtonHtml, reaskRowPriceText, state };')(
    esc, () => '<svg></svg>', state, P.quietLineHtml, M.askLineText, M.typicalAnswerRange, D.lifted.messageCostUsd, D.lifted.resolveChatModel,
    D.lifted.modelDisplayLabel, (p) => p, BTN.button, BTN.costText, D.lifted.offerableEntries);
}

/** The Ask again dialog's list builder (views/chat.js renderModelMenuHtml) with a stand-in row body. */
export function modelMenuHtml(rows, opts) {
  const list = new Function('escapeHtml', 'icon', 'modelRowBodyHtml', 'formatModelSummary', 'providerWord', 'isChatDefaultRow', 'isRecommendedAskRow',
    ['renderModelRowBodyHtml', 'renderModelOptionHtml', 'renderModelMenuHtml'].map((n) => extract(CHAT, n)).join('\n') + '\nreturn renderModelMenuHtml;')(
    esc, () => '<svg></svg>', () => '<span class="mr-body"></span>', () => '', (p) => p, () => false, () => false);
  return list(rows, null, opts);
}

/** Every G surface, keyed by name. */
export function askColumnSurfaces() {
  const info = BTN.infoTip({ id: 'chat-page-info', key: 'chat.page', more: { label: 'More about Ask', attrs: { 'data-ask-more': '' } } });
  return {
    head: P.chatHeadHtml({ title: 'A chat', infoHtml: info,
      mapHtml: P.mapButtonHtml({ open: false, isNew: true }), actionHtml: SM.saveTriggerHtml({}), qline: { n: 2, index: 2, text: 'which mattered most?' } }),
    off: P.mapButtonHtml({ off: true }),
    composer: composer().renderComposerHtml({ slug: 'articles', displayName: 'Articles' }) + composer().composerPrimaryButtonHtml(true) +
      P.optionsButtonHtml({ open: true, words: ['Long'] }) + P.optionsPanelHtml({ lengthHtml: P.lengthSegmentedHtml('comprehensive'), projectHtml: P.optionsProjectHtml('<b></b>'), line: 'Runs on Flash Lite 3.5' }),
    menu: SM.saveMenuHtml(saveBase({ mapOpen: true, canView: true, views: [{ id: 'v1', name: 'View 1' }], status: 'Copied' })),
    band: P.mapHeadHtml({ hasAnswer: true, read: 50, quoted: 8, domainName: 'Early', full: false }) + P.mapHeadHtml({ hasAnswer: true, read: 50, quoted: 8, domainName: 'Early', full: true }),
    panel: P.mapPanelHtml({ sourcesHtml: A.sourcesHtml([{ n: 1, path: 'a.md', type: 'entity', title: 'A' }], [], { map: { panel: true, headEnd: P.hideListButtonHtml(), foot: P.panelFootHtml('Cost $0.0048') } }), count: 1 }) +
      P.mapPanelHtml({ sourcesHtml: 'x', count: 8, hidden: true }),
  };
}

/** The Ask again dialog's rows in re-ask mode (each priced per answer). */
export function reaskDialogRows() {
  const c = composer();
  return modelMenuHtml(OFFERABLE.gemini.map((entry) => ({ provider: 'gemini', entry })), { starred: [], perAnswer: c.reaskRowPriceText });
}
