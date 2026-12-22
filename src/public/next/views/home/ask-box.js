// views/home/ask-box.js — v4.23.0: what Home's ask box knows before a press.
//
// The box starts an ordinary Ask (app.js requestChatScope with `ask`), so its
// price must be the price Ask itself would show: the model the next answer
// runs on, picked as Ask picks it (this computer's saved choice, else the
// saved provider's own model, else the AI model), priced by the app's
// tier-aware pricer over the typical answer, with the planning call added on a
// domain too big to read whole. scripts/test-home-ask.js holds this file to
// views/chat.js's own functions over a grid of settings.
//
// PURE: no DOM, no fetch.

import { typicalAnswerRange } from '../chat/model.js';
import { answerCostUsd } from '../../shared/answer-price.js';
import { migrateChatModelId } from '../../shared/model-retirement.js';

/** Where Ask remembers its choices on this computer (views/chat.js LS_*). */
export const ASK_KEYS = Object.freeze({ domain: 'curator-next-chat-domain', provider: 'curator-chat-model-provider', model: 'curator-next-chat-model' });
const PROVIDERS = Object.freeze([['gemini', 'hasGeminiKey'], ['anthropic', 'hasAnthropicKey'], ['openrouter', 'hasOpenrouterKey']]);
const obj = (v) => (v && typeof v === 'object' ? v : {});
const word = (v) => (typeof v === 'string' && v ? v : null);
const own = (o, k) => (Object.hasOwn(obj(o), k) ? o[k] : undefined);

/** The providers with a key on this computer (GET /api/config/api-keys). */
export function keyedProviders(keys) {
  return PROVIDERS.filter(([, flag]) => !!obj(keys)[flag]).map(([id]) => id);
}

/** The catalogue row of a model id; a named provider is exclusive. */
function rowOf(keys, id, provider) {
  if (!word(id)) return null;
  for (const p of keyedProviders(keys)) {
    if (provider && p !== provider) continue;
    const list = own(obj(keys).offerable, p);
    const entry = (Array.isArray(list) ? list : []).find((e) => e && e.id === id && (e.provider === p || e.provider === undefined));
    if (entry) return { provider: p, entry };
  }
  return null;
}

/** The model the next answer runs on: { id, row }. `saved` = { provider, model } as Ask keeps them. */
export function nextModel(keys, saved = {}) {
  const k = obj(keys);
  const picked = rowOf(k, migrateChatModelId(saved.model, k.retiredModels).id);
  if (picked) return { id: picked.entry.id, row: picked };
  const build = k.build && typeof k.build === 'object' ? k.build : obj(k.buildModel);
  const p = keyedProviders(k).includes(saved.provider) && word(own(k.models, saved.provider)) ? saved.provider : null;
  if (p && p !== word(build.provider)) return { id: k.models[p], row: rowOf(k, k.models[p], p) };
  return { id: word(build.model), row: rowOf(k, build.model, word(build.provider)) };
}

/**
 * What Home's Ask button says: { label, paid?, title? }. `domain` = its row of
 * GET /api/domains/stats (its `planned` flag means two priced calls).
 */
export function askButton(keys, saved, domain) {
  const next = nextModel(keys, saved);
  const price = (row) => (usage) => answerCostUsd(row.entry, row.provider, usage);
  let range = null;
  if (next.row) {
    const planner = rowOf(keys, obj(own(obj(keys).planning, next.row.provider)).model, next.row.provider);
    range = typicalAnswerRange(next.row.entry, price(next.row), { planned: !!domain && domain.planned === true, provider: next.row.provider,
      ...(planner ? { planEntry: planner.entry, planPrice: price(planner) } : {}) });
  }
  if (range === 'free') return { label: 'Ask', paid: { usd: 0 } };
  if (range && Number.isFinite(range.low) && Number.isFinite(range.high)) return { label: 'Ask', paid: { low: range.low, high: range.high, exact: true }, ...(range.note ? { title: range.note } : {}) };
  return { label: next.id ? 'Ask · price not published' : 'Ask' };
}

/** The domain the box asks: the one picked here, else Ask's last one, else the newest. `domains` = yourDomains(). */
export function askDomain(domains, picked, last) {
  const has = (s) => domains.find((d) => d.slug === s);
  return has(picked) || has(last) || domains[0] || null;
}
