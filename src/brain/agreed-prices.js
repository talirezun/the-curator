// agreed-prices.js — the OpenRouter prices a person agreed to (v4.24.0, money audit F1).
//
// OpenRouter's list moves by itself: a daily reading, or one after a refused call. The price in
// the list is what the app SHOWS; it is not yet what the person said yes to. So the price of a
// model's first use is kept, and a call at a higher one is not sent until a press that shows the
// new price agrees to it (llm.js openRouterPriceHold). One small file beside the model list, so
// the app, its queue and the MCP server all stop at the same price.
//
// A file that cannot be read says nothing about what was agreed: the next use starts a new one.

import { readFileSync } from 'node:fs';
import { userDataPath } from './paths.js';
import { writeFileAtomicSync } from './atomic-write.js';

const FILENAME = '.openrouter-agreed-prices.json';
const file = () => userDataPath(FILENAME); // per call, never kept: a test's override counts
const amount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

function read() {
  try {
    const t = JSON.parse(readFileSync(file(), 'utf8'));
    return t && t.prices && typeof t.prices === 'object' && !Array.isArray(t.prices) ? t.prices : {};
  } catch (err) {
    if (err && err.code !== 'ENOENT') console.error('[llm] the agreed OpenRouter prices could not be read; the next use starts them again');
    return {};
  }
}
/** { input, output } per million tokens, or null: this model was never used here. */
export function agreedPrice(modelId) {
  const t = read();
  const p = typeof modelId === 'string' && Object.hasOwn(t, modelId) ? t[modelId] : null;
  return p && amount(p.input) && amount(p.output) ? { input: p.input, output: p.output } : null;
}
export function keepAgreedPrice(modelId, price) {
  if (typeof modelId !== 'string' || !price || !amount(price.input) || !amount(price.output)) return false;
  try {
    const prices = { ...read(), [modelId]: { input: price.input, output: price.output, at: new Date().toISOString() } };
    writeFileAtomicSync(file(), JSON.stringify({ version: 1, prices }), 'utf8');
    return true;
  } catch (err) {
    console.error(`[llm] an agreed OpenRouter price could not be kept: ${err && err.code}`);
    return false;
  }
}
