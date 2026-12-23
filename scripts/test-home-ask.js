#!/usr/bin/env node
/**
 * test-home-ask.js — OFFLINE (v4.23.0): Home's ask box is Ask's own.
 *
 * The box shows a price before a press that spends money, so its price must be
 * the one Ask's button would show. This suite does not trust that: it cuts the
 * REAL functions out of views/chat.js (what applyApiKeys restores, which model
 * answers next, what a typical answer costs, one call or two) and compares
 * them with views/home/ask-box.js over a grid of keys, saved choices, AI
 * models and domains.
 *
 *   §1 the same model and the same price, over the grid
 *   §2 the domain the box asks, and the button's words where there is no price
 *   §3 the handover: a question or a conversation is recorded once (app.js) and
 *      Ask's boot acts on it (views/chat.js bootListOptions)
 */
import { readFileSync } from 'node:fs';
import { functionSource } from './test-helpers/source-scan.js';

const N = new URL('../src/public/next/', import.meta.url);
const read = (f) => readFileSync(new URL(f, N), 'utf8');
const A = await import(new URL('views/home/ask-box.js', N));
const CM = await import(new URL('views/chat/model.js', N));
const { migrateChatModelId } = await import(new URL('shared/model-retirement.js', N));
const { costText } = await import(new URL('shared/button.js', N));
const CHAT = read('views/chat.js');

let pass = 0; let fail = 0;
function ok(c, name, detail) { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 900) : '')); } }
const section = (t) => console.log('\n' + t);

// ── The real Ask, without its page ─────────────────────────────────────────
const constOf = (name) => { const m = new RegExp('^const ' + name + ' = [^;]*;', 'm').exec(CHAT); if (!m) throw new Error('chat.js has no const ' + name); return m[0]; };
const FN = ['providersWithDefaultModel', 'applyApiKeys', 'normalizeOfferable', 'offerableEntries', 'resolveChatModel', 'providerDisplayLabel', 'messageUsageTokens', 'cacheMultipliers', 'messageCostUsd', 'parseIdList', 'nextAnswerModel', 'planPricingFor', 'nextAnswerPriceRange'];
const realAsk = new Function('typicalAnswerRange', 'migrateStoredChatModel', 'localStorage', 'state',
  [...['LS_DOMAIN', 'LS_STYLE', 'LS_PROVIDER', 'LS_MODEL', 'LS_MODEL_RECENTS', 'LS_MODEL_STARRED', 'STYLE_ORDER', 'MAX_RECENTS', 'MAX_STARRED', 'MODEL_PICKER_ENABLED', 'PROVIDER_KEY_FLAGS'].map(constOf), ...FN.map((n) => functionSource(CHAT, n))].join('\n')
  + '\nreturn { applyApiKeys, nextAnswerModel, nextAnswerPriceRange, keys: { domain: LS_DOMAIN, provider: LS_PROVIDER, model: LS_MODEL } };');
function askSays(keys, saved, domain) {
  const store = new Map([['curator-chat-model-provider', saved.provider], ['curator-next-chat-model', saved.model]].filter(([, v]) => v));
  const state = { domains: domain ? [domain] : [], activeDomain: domain ? domain.slug : null };
  const api = realAsk(CM.typicalAnswerRange, (id, retired) => migrateChatModelId(id, retired).id, { getItem: (k) => (store.has(k) ? store.get(k) : null) }, state);
  api.applyApiKeys(keys);
  return { id: api.nextAnswerModel().id || null, range: api.nextAnswerPriceRange(), keys: api.keys };
}

section('§1 the same model and the same price as Ask, over a grid');
{
  const G = [
    { id: 'g-flat', provider: 'gemini', input: 0.3, output: 2.5 },
    { id: 'g-thinks', provider: 'gemini', input: 0.5, output: 3, thinks: true },
    { id: 'g-free', provider: 'gemini', free: true, input: 0, output: 0 },
  ];
  const C = [
    { id: 'c-tiered', provider: 'anthropic', input: 1, output: 5, priceTierThresholdTokens: 10000, priceAbove: { input: 2, output: 10 }, cacheReadMultiplier: 0.05 },
    { id: 'c-flat', provider: 'anthropic', input: 3, output: 15, thinks: true },
  ];
  const O = [{ id: 'z/glm', provider: 'openrouter', input: 0.1, output: 0.4, thinks: true }, { id: 'z/unpriced', provider: 'openrouter' }, { id: 'z/free', provider: 'openrouter', free: true }];
  const flags = [{}, { hasGeminiKey: true }, { hasAnthropicKey: true }, { hasOpenrouterKey: true }, { hasGeminiKey: true, hasAnthropicKey: true, hasOpenrouterKey: true }];
  const builds = [undefined, { model: 'g-flat', provider: 'gemini' }, { model: 'c-tiered', provider: 'anthropic' }, { model: 'z/unpriced', provider: 'openrouter' }, { model: 'gone', provider: 'gemini' }];
  const models = [null, 'g-thinks', 'g-free', 'c-flat', 'z/glm', 'z/free', 'not-there', 'old-model'];
  const plannings = [undefined, { gemini: { model: 'g-thinks' }, anthropic: { model: 'c-tiered' } }];
  const domains = [{ slug: 'small' }, { slug: 'big', planned: true }];
  let n = 0; let priced = 0; let two = 0; const bad = [];
  for (const f of flags) for (const build of builds) for (const model of models) for (const provider of [null, 'gemini', 'anthropic', 'openrouter', '__proto__']) for (const planning of plannings) for (const domain of domains) {
    const keys = { ...f, ...(n % 2 ? { build } : { buildModel: build }), models: { gemini: 'g-flat', anthropic: 'c-flat', openrouter: null }, planning,
      offerable: { gemini: G, anthropic: C, openrouter: O }, retiredModels: { 'old-model': { successor: 'c-flat' } } };
    const real = askSays(keys, { provider, model }, domain);
    const mine = A.nextModel(keys, { provider, model });
    const b = A.askButton(keys, { provider, model }, domain);
    const want = real.range === 'free' ? { usd: 0 } : real.range ? { low: real.range.low, high: real.range.high, exact: true } : undefined;
    if (mine.id !== real.id || JSON.stringify(b.paid) !== JSON.stringify(want) || (b.title || '') !== ((real.range && real.range.note) || '')) bad.push({ f, build, model, provider, domain: domain.slug, real, b });
    n++; if (want) priced++; if (b.title) two++;
  }
  ok(bad.length === 0, '★ ' + n + ' settings: the same model, the same price, the same word about two calls', bad.slice(0, 2));
  ok(priced > n / 3 && priced < n && two > 100, 'control: many are priced, some are not, and some are two calls', { n, priced, two });
  const k = askSays({}, {}, null).keys;
  ok(k.domain === A.ASK_KEYS.domain && k.provider === A.ASK_KEYS.provider && k.model === A.ASK_KEYS.model, 'the choices are read where Ask keeps them', k);
}

section('§2 the domain, and a price that is not known');
{
  const D = [{ slug: 'new' }, { slug: 'mid' }, { slug: 'old' }];
  ok(A.askDomain(D, 'old', 'mid').slug === 'old' && A.askDomain(D, '', 'mid').slug === 'mid' && A.askDomain(D, 'gone', 'gone').slug === 'new' && A.askDomain([], 'x', 'y') === null, 'the one picked here, else Ask’s last one, else the newest; never one that is gone');
  const keys = { hasOpenrouterKey: true, offerable: { openrouter: [{ id: 'a/b' }] }, build: { model: 'a/b', provider: 'openrouter' } };
  ok(A.askButton(keys, {}, null).label === 'Ask · price not published' && A.askButton({}, {}, null).label === 'Ask', '★ no published price: the button says so, never a plain "Ask"');
  ok(costText(A.askButton({ hasGeminiKey: true, offerable: { gemini: [{ id: 'g', free: true }] }, build: { model: 'g', provider: 'gemini' } }, {}, null).paid) === 'free', 'a free model reads "free"');
  ok(A.keyedProviders({ hasGeminiKey: true, hasOpenrouterKey: false }).join() === 'gemini' && A.keyedProviders(null).length === 0, 'which providers have a key; without one Home draws no box');
}

section('§3 the handover to Ask');
{
  const app = read('app.js');
  const H = new Function('let _pendingChatScopeRequest = null;\n' + functionSource(app, 'requestChatScope') + '\n' + functionSource(app, 'consumeChatScopeRequest') + '\nreturn { requestChatScope, consumeChatScopeRequest };')();
  H.requestChatScope('d', { ask: '  Who wrote it? ' });
  const q = H.consumeChatScopeRequest();
  ok(q.slug === 'd' && q.ask === 'Who wrote it?' && !('conversation' in q) && !H.consumeChatScopeRequest().ask, '★ a question goes along once, and is gone after it is taken', q);
  H.requestChatScope('d', { ask: 'q', price: { low: 1, high: 2 } });
  ok(H.consumeChatScopeRequest().price.high === 2 && !('price' in q), '★ the price on Home’s button goes with it (Ask sends only at that price)');
  H.requestChatScope('d', { conversation: 'id-1' });
  ok(H.consumeChatScopeRequest().conversation === 'id-1', 'so does the one conversation to open');
  H.requestChatScope('d', { ask: '   ' }); const empty = H.consumeChatScopeRequest();
  H.requestChatScope('', { ask: 'q' }); const nowhere = H.consumeChatScopeRequest();
  ok(!('ask' in empty) && !('ask' in nowhere), 'nothing typed, or no domain: no question');
  const boot = new Function(functionSource(CHAT, 'bootListOptions') + '\nreturn bootListOptions;')();
  const here = { appliedScopeSlug: true };
  const a = boot(here, { slug: 'd', ask: 'q' }); const c = boot(here, { slug: 'd', conversation: 'id-1' }); const gone = boot({ appliedScopeSlug: false }, { slug: 'x', conversation: 'id-1' });
  ok(a.autoSelectMostRecent === false && c.openId === 'id-1' && c.autoSelectMostRecent === true && !gone.openId, '★ Ask’s boot: a question starts a new conversation, a conversation is the one opened', { a, c, gone });
  ok(/placeHandedAsk\(scopeReq, decision, token\)/.test(functionSource(CHAT, 'boot')) && /sendCurrentMessage\(\)/.test(functionSource(CHAT, 'placeHandedAsk')), '…and the question goes through the ordinary send');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
