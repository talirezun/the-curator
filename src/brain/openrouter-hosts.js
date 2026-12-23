// openrouter-hosts.js — which hosts of an OpenRouter model do not keep the text (v4.24.0).
//
// OpenRouter publishes the endpoints on its no-storage list (GET /endpoints/zdr,
// no key, free). A model is offered only when a host on that list can also do the
// job: enough room, structured answers, running. The PRICE shown is the higher of
// the listed price and the cheapest such host, because the call is then limited to
// exactly that price (`provider.max_price`) and to that list (`provider.zdr`): the
// call may fail, it can never cost more or go elsewhere.
//
// "No-storage" is OpenRouter's word: a host may still keep text against abuse
// unless the account says otherwise. So the app says "not used for training", never
// "nobody ever stores it".
//
// Pure but for the one fetch.

import { usdPerMtokFromPerTokenString, OPENROUTER_BASE_URL } from './openrouter-adapter.js';
import { APP_OUTPUT_FLOOR_TOKENS, APP_CONTEXT_FLOOR_BUILD_TOKENS, APP_CONTEXT_FLOOR_CHAT_TOKENS } from './openrouter-eligibility.js';

/** The endpoints on the no-storage list. Throws when they cannot be read: "could not check" is never "none". */
export async function fetchNoStorageHosts({ fetchImpl = null, baseUrl = OPENROUTER_BASE_URL, signal = null, timeoutMs = 30_000 } = {}) {
  const doFetch = fetchImpl || globalThis.fetch;
  const ac = new AbortController();
  const stop = () => ac.abort();
  const timer = setTimeout(stop, timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();
  if (signal) { if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true }); }
  try {
    const res = await doFetch(`${baseUrl.replace(/\/+$/, '')}/endpoints/zdr`, { headers: { Accept: 'application/json' }, signal: ac.signal });
    if (!res.ok) throw new Error(`the no-storage list answered HTTP ${res.status}`);
    const body = await res.json();
    const list = Array.isArray(body && body.data) ? body.data : [];
    if (!list.some((e) => e && typeof e.model_id === 'string')) throw new Error('the no-storage list came back empty or in another shape');
    return list;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', stop);
  }
}

const num = (v) => (Number.isFinite(v) && v > 0 ? v : null);
const hasOverrides = (p) => { const o = p && p.overrides; return Array.isArray(o) ? o.length > 0 : !!(o && typeof o === 'object' && Object.keys(o).length); };

/** One endpoint as { input, output, context, tiered }, or null when it cannot do the app's work. */
export function usableHost(e) {
  if (!e || typeof e !== 'object' || typeof e.model_id !== 'string') return null;
  if (e.service_tier != null || /\/(flex|priority|ultrafast)\b/.test(String(e.tag || ''))) return null; // another price class, never routed to unasked
  if (Number.isFinite(e.status) && e.status < 0) return null;
  const params = Array.isArray(e.supported_parameters) ? e.supported_parameters : [];
  if (!params.includes('response_format') || !params.includes('max_tokens')) return null;
  const context = num(e.context_length); const out = num(e.max_completion_tokens);
  if (context === null || context < APP_CONTEXT_FLOOR_CHAT_TOKENS || (out !== null && out < APP_OUTPUT_FLOOR_TOKENS) || out === null) return null;
  const input = usdPerMtokFromPerTokenString(e.pricing && e.pricing.prompt);
  const output = usdPerMtokFromPerTokenString(e.pricing && e.pricing.completion);
  if (!(input > 0) || !(output > 0)) return null;
  return { input, output, context, tiered: hasOverrides(e.pricing) };
}

/** model id → { price:{input,output}, context, tiered } of its cheapest usable no-storage host. */
export function noStorageHosts(endpoints) {
  const by = new Map();
  for (const e of Array.isArray(endpoints) ? endpoints : []) {
    const h = usableHost(e);
    if (!h) continue;
    if (!by.has(e.model_id)) by.set(e.model_id, []);
    by.get(e.model_id).push(h);
  }
  const weight = (h) => h.input * 3 + h.output; // an app call sends far more than it gets back
  const out = new Map();
  for (const [id, list] of by) {
    const big = list.filter((h) => h.context >= APP_CONTEXT_FLOOR_BUILD_TOKENS); // the size a whole wiki index needs, when a host has it
    const best = (big.length ? big : list).reduce((a, b) => (weight(b) < weight(a) ? b : a));
    out.set(id, { price: { input: best.input, output: best.output }, context: best.context, tiered: best.tiered });
  }
  return out;
}

/** The price to show AND to send as the ceiling: never below the list, never below the host that will answer. */
export function ceilingPrice(listed, host) {
  if (!host) return listed || null;
  if (!listed) return { ...host.price };
  return { input: Math.max(listed.input, host.price.input), output: Math.max(listed.output, host.price.output) };
}
