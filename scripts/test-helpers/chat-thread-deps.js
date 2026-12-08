// scripts/test-helpers/chat-thread-deps.js — the collaborators Chat's thread
// paint gained in v4.5.0 (CONTRACT-chat-v4), for the suites that lift the REAL
// `renderThreadOnly` / `renderComposerHtml` / `streamShapeKey` out of
// views/chat.js into a sandbox.
//
// Every value here is REAL code: the kit markup is imported from
// views/chat/{page,model}.js and shared/*, and the chat.js helpers are lifted
// from the shipped file by brace-matching — so a suite that adds these to its
// sandbox runs the answer's real foot line, cost and "What was read" table,
// never a stand-in. A suite passes `{ pro }` to choose the mode it renders in;
// the default is Simple (the default every user starts in).
//
//   const D = await chatThreadDeps({ pro: false });
//   new Function(...theirNames, ...D.names, src)(...theirValues, ...D.values)

import { readFileSync } from 'node:fs';
import { loadAnswerModules } from './answer-modules.js';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHAT = readFileSync(join(ROOT, 'src/public/next/views/chat.js'), 'utf8');

function extract(source, name) {
  const marker = new RegExp(`(?:^|\\n)(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(source);
  if (!m) throw new Error(`chat-thread-deps: "${name}" not found in chat.js`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = source.indexOf('(', start); let pd = 0;
  for (; p < source.length; p++) { if (source[p] === '(') pd++; else if (source[p] === ')') { pd--; if (pd === 0) { p++; break; } } }
  let i = source.indexOf('{', p); let d = 0;
  for (; i < source.length; i++) { if (source[i] === '{') d++; else if (source[i] === '}') { d--; if (d === 0) { i++; break; } } }
  return source.slice(start, i);
}
function extractConst(source, name) {
  const m = new RegExp(`(?:^|\\n)const ${name} = [\\s\\S]*?\\n\\}\\);|(?:^|\\n)const ${name} = [^\\n]*;`).exec(source);
  if (!m) throw new Error(`chat-thread-deps: const "${name}" not found in chat.js`);
  return m[0].trim();
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The chat.js helpers the answer's foot needs, lifted real. */
export const LIFTED = Object.freeze([
  'offerableEntries', 'resolveChatModel', 'modelDisplayLabel', 'neutralProviderLabel', 'describeAnswerModel',
  'messageUsageTokens', 'cacheMultipliers', 'messageCostUsd', 'costMarkHtml', 'assistantCostHtml', 'emptyStateModel',
  'answerMetaHtml',
]);

export async function chatThreadDeps({ pro = false } = {}) {
  const P = await import('../../src/public/next/views/chat/page.js');
  const M = await import('../../src/public/next/views/chat/model.js');
  const { formatUsdHonest } = await import('../../src/public/next/shared/format-usd.js');
  // the REAL answer modules (costWords is answerMetaHtml's callee)
  const { AM, AP } = await loadAnswerModules();
  const lifted = new Function('escapeHtml', 'formatUsdHonest', 'exampleQuestion', 'answerFootHtml', 'costWords',
    extractConst(CHAT, 'PROVIDER_LABELS') + '\n' +
    LIFTED.map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn { ' + LIFTED.join(', ') + ' };')(esc, formatUsdHonest, M.exampleQuestion, P.answerFootHtml, AM.costWords);
  // 2026-12-01: renderThreadOnly paints a running Save to wiki's progress card
  // (compileLiveHtml). Lifted REAL, over a state with no run in flight — the
  // state a thread paint suite renders — so it draws nothing here; its
  // drawing is scripts/test-chat-compile-inplace.js's subject.
  const { progressRingHtml } = await import('../../src/public/next/shared/progress-ring.js');
  const compileLiveHtml = new Function('state', 'progressRingHtml', 'escapeHtml', 'formatDurationMs',
    ['compileStillTargetsActive', 'compileLivePhase', 'compileLiveHtml'].map((n) => extract(CHAT, n)).join('\n') +
    '\nreturn compileLiveHtml;')({ compileLive: null }, progressRingHtml, esc, (ms) => Math.round(ms / 1000) + 's');
  // Amendment 6: the answer body is package H's — the REAL modules (loaded
  // through H's resolve hook), and the REAL kit ⓘ for Sources' head.
  const { infoTip } = await import('../../src/public/next/shared/button.js');
  const values = {
    isPro: () => pro,
    readRowModel: AM.readRowModel,
    costWords: AM.costWords,
    planNoticeHtml: AP.planNoticeHtml,
    readRowHtml: AP.readRowHtml,
    answerActionsHtml: AP.answerActionsHtml,
    infoTip,
    // the presses are wired in a browser (scripts/test-ask-answer.js drives them)
    wireAnswerBody: () => () => {},
    answerBodyDeps: () => ({}),
    compileLiveHtml,
    answerFootHtml: P.answerFootHtml,
    readTableHtml: P.readTableHtml,
    readNoticeHtml: P.readNoticeHtml,
    emptyStateHtml: P.emptyStateHtml,
    emptyLedeText: P.emptyLedeText,
    quietLineHtml: P.quietLineHtml,
    exampleQuestion: M.exampleQuestion,
    describeAnswerModel: lifted.describeAnswerModel,
    modelDisplayLabel: lifted.modelDisplayLabel,
    messageUsageTokens: lifted.messageUsageTokens,
    assistantCostHtml: lifted.assistantCostHtml,
    emptyStateModel: lifted.emptyStateModel,
    answerMetaHtml: lifted.answerMetaHtml,
  };
  return { names: Object.keys(values), values: Object.values(values), byName: values, lifted };
}
