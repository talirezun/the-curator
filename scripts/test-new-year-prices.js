#!/usr/bin/env node
/**
 * test-new-year-prices.js — OFFLINE. Gemini Flash 3.7 and 3.6 double in price on
 * 1 January 2027 (ai.google.dev pricing page, read 2026-12-23: "$0.75 through
 * December 31, 2026. $1.50 starting January 1, 2027."; output 3.75 → 7.50). With a SET
 * CLOCK, one second before and at the turn, in ONE running app: every estimate, every
 * price on a button and every booked cost doubles by itself, the page-choosing step
 * included, and a page left open over midnight too. A cost booked before stays.
 * The real routes and the real Gemini SDK; only the network is a fake. No spend.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { startHarness } from './test-helpers/pinned-harness.mjs';

const RealDate = Date;
let set = null;
globalThis.Date = class extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(set === null ? RealDate.now() : set); }
  static now() { return set === null ? RealDate.now() : set; }
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const m = /^https:\/\/generativelanguage\.googleapis\.com\/.*\/models\/([^:]+):generateContent/.exec(String(url));
  if (!m) { if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, init); throw new Error('no network in this suite: ' + url); }
  const plan = String(init.body).includes(PLANNER_SYSTEM.slice(0, 60));
  return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: plan ? '{"open":[{"id":1,"why":"x"}],"by":"relevance"}' : 'Answer [source: concepts/c-1.md].' }] } }],
    usageMetadata: { promptTokenCount: 10000, candidatesTokenCount: 1000, totalTokenCount: 11000 } }), { status: 200, headers: { 'content-type': 'application/json' } });
};

const H = await startHarness();
const { PLANNER_SYSTEM } = await import('../src/brain/chat-plan.js');
const queue = await import('../src/brain/ingest-queue.js');
const { spentFromUsage } = await import('../src/brain/ai-run.js');
const { estimateSharedBrain } = await import('../src/brain/sharedbrain-estimate.js');
const { answerCostUsd, withDatedPrices } = await import('../src/public/next/shared/answer-price.js');
const { typicalAnswerRange } = await import('../src/public/next/views/chat/model.js');
const { askButton } = await import('../src/public/next/views/home/ask-box.js');
let pass = 0, fail = 0;
const ok = (c, name, detail) => { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : ''}`); };
const J = (x) => JSON.stringify(x);
const twice = (a, b) => typeof a === 'number' && a > 0 && Math.abs(b / a - 2) < 1e-3;
const OLD = RealDate.parse('2026-12-31T23:59:59.999Z'), NEW = RealDate.parse('2027-01-01T00:00:00.000Z');

const D = 'big';
{
  const W = path.join(H.DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
  mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: Big\n');
  writeFileSync(path.join(W, 'index.md'), '# Big\n');
  for (let i = 0; i < 70; i++) writeFileSync(path.join(W, 'concepts', `c-${i}.md`), `# Concept ${i}\n\n${'filler words about glass and kilns. '.repeat(120)}\n`);
}
const use = (model) => writeFileSync(path.join(H.UD, '.curator-config.json'), J({ geminiApiKey: 'zz-fake-gemini-key-for-tests', activeProvider: 'gemini', selectedModels: { gemini: model } }));

for (const model of ['gemini-3.7-flash', 'gemini-3.6-flash']) // (Flash 3.8 does not build yet; its Ask price is below) {
  use(model);
  const at = async (ms) => {
    set = ms;
    const keys = (await H.get('/config/api-keys')).json;
    const entry = keys.offerable.gemini.find((m) => m.id === model);
    const add = await queue.estimateIngestQueueCost(D, [{ name: 'a.md', size: 20000 }]);
    const push = estimateSharedBrain({ pages: 10 }).push;
    const usage = { inputTokens: 10000, outputTokens: 1000, cachedReadTokens: 0, cacheWriteTokens: 0, calls: 1, model, provider: 'gemini' };
    return { keys, entry, addLow: add.estimate.usdLow, addHigh: add.estimate.usdHigh, push: push && push.usdHigh, spent: spentFromUsage(usage).usd,
      queue: queue.__testing.chargeForItem({ provider: 'gemini', model }, { tokenUsage: usage }), add };
  };
  const a = await at(OLD), b = await at(NEW);
  ok(a.entry.input === 0.75 && a.entry.output === 3.75 && b.entry.input === 1.5 && b.entry.output === 7.5, `★ ${model}: the price list`, J([a.entry.input, b.entry.input]));
  ok(twice(a.addLow, b.addLow) && twice(a.addHigh, b.addHigh), `★ ${model}: the price on Add`, J([a.addLow, b.addLow, a.addHigh, b.addHigh, a.add]));
  ok(twice(a.push, b.push), `${model}: the price on sharing pages`, J([a.push, b.push]));
  ok(twice(a.spent, b.spent), `★ ${model}: what a finished run is booked at`, J([a.spent, b.spent]));
  ok(twice(a.queue, b.queue), `${model}: what the queue charges`, J([a.queue, b.queue]));
}

// The page-choosing step: Flash Lite answers (its price does not move), Flash 3.8 chooses.
use('gemini-3.5-flash-lite');
{
  const ask = async (ms) => { set = ms; const r = await H.post(`/chat/${D}`, { message: 'What do my notes say about kilns?' }); return { r, plan: r.json.read && r.json.read.plan, msg: r.json }; };
  const a = await ask(OLD), b = await ask(NEW);
  ok(a.plan && a.plan.model === 'gemini-3.8-flash' && a.plan.planner === 'planning', 'PRECONDITION: Flash 3.8 chose the pages', J(a.plan || a.r.text.slice(0, 300)));
  ok(a.plan && Math.abs(a.plan.priced.costUsd - 0.01125) < 1e-9 && Math.abs(b.plan.priced.costUsd - 0.0225) < 1e-9, '★ choosing the pages is booked at the new price', J([a.plan && a.plan.priced, b.plan && b.plan.priced]));
  set = NEW;
  const id = a.msg.conversationId || a.msg.id;
  const kept = (await H.get(`/chat/${D}/${id}`)).json;
  const first = (kept.messages || []).find((m) => m.role === 'assistant');
  ok(first && Math.abs(first.read.plan.priced.costUsd - 0.01125) < 1e-9, 'an answer of last year keeps the cost it had', J([Object.keys(a.msg), kept]).slice(0, 400));

  // The Ask buttons (chat's composer and Home), from a list loaded in the last second of the year and left open.
  set = OLD;
  const open = withDatedPrices((await H.get('/config/api-keys')).json);
  const row = (m) => open.offerable.gemini.find((x) => x.id === m);
  const price = (m) => (u) => answerCostUsd(row(m), 'gemini', u);
  const step1 = () => { const plan = { planned: true, provider: 'gemini', planEntry: row('gemini-3.8-flash'), planPrice: price('gemini-3.8-flash') };
    const both = typicalAnswerRange(row('gemini-3.5-flash-lite'), price('gemini-3.5-flash-lite'), plan), one = typicalAnswerRange(row('gemini-3.5-flash-lite'), price('gemini-3.5-flash-lite'));
    return { choose: both.high - one.high, answer: one.high }; };
  const home = () => askButton(open, {}, { planned: true }).paid.high;
  const s0 = step1(), h0 = home();
  set = NEW;
  const s1 = step1(), h1 = home();
  ok(twice(s0.choose, s1.choose) && s0.answer === s1.answer, '★ a page left open over midnight: the Ask price takes the new page-choosing price', J([s0, s1]));
  ok(Math.abs((h1 - h0) - s0.choose) < 1e-9, '★ and so does Home\'s Ask button', J([h0, h1]));
  ok(row('gemini-3.7-flash').input === 1.5 && J(row('gemini-3.5-flash-lite').input) === '0.3' && JSON.parse(J(row('gemini-3.6-flash'))).output === 7.5, 'the list on that page too; a model with no dated price is untouched');
}
set = null;
await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
