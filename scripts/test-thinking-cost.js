#!/usr/bin/env node
/**
 * test-thinking-cost.js — a model's hidden reasoning is in every figure of money (v4.22.0).
 *
 * WHY. Google reports hidden reasoning (`thoughtsTokenCount`) BESIDE the reply
 * (`candidatesTokenCount`), and bills both as output. The app counted the reply alone:
 * on 70 real questions it showed $1.32 for $1.64 billed, and the same function feeds
 * the spending caps. The usage blocks below are recorded replies (counts only).
 *
 * Zero network: Google's reply is a stand-in for fetch.
 */
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'LLM_MODEL', 'DOMAINS_PATH']) delete process.env[k];
const TMP = mkdtempSync(path.join(os.tmpdir(), 'curator-thinking-cost-'));
process.env.CURATOR_TEST_USER_DATA_DIR = TMP;
const config = (model) => writeFileSync(path.join(TMP, '.curator-config.json'), JSON.stringify({ geminiApiKey: 'zz-fake-gemini-key-for-tests', activeProvider: 'gemini', ...(model ? { selectedModels: { gemini: model } } : {}) }));
config();

const llm = await import('../src/brain/llm.js');
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
const { makeUsageAccumulator } = await import('../src/brain/ingest.js');
const { __testing: queue } = await import('../src/brain/ingest-queue.js');
const { spentFromUsage } = await import('../src/brain/ai-run.js');
const chat = await import('../src/public/next/views/chat/model.js');
const picked = await import('../src/public/next/views/chat/selection-model.js');
const health = await import('../src/brain/health-ai.js');
const { answerCostUsd } = await import('../src/public/next/shared/answer-price.js');
const { estimateSharedBrain } = await import('../src/brain/sharedbrain-estimate.js');

let passed = 0, failed = 0;
const ok = (c, label, detail) => { if (c) { passed++; console.log('  ✓ ' + label); } else { failed++; console.log('  ✗ ' + label + (detail === undefined ? '' : ' — ' + JSON.stringify(detail))); } };
const near = (a, b) => Math.abs(a - b) < 1e-12;
const FLASH = 'gemini-3.7-flash';
const LITE = 'gemini-3.5-flash-lite';
const entryOf = (p, id) => llm.OFFERABLE_MODELS[p].find((e) => e.id === id);
const DOMAINS = path.join(TMP, 'domains');
mkdirSync(DOMAINS, { recursive: true });
__setDomainsDirOverride(DOMAINS);

// Recorded 2026-12-22, gemini-3.7-flash.
const REPLIES = [
  { promptTokenCount: 5109, candidatesTokenCount: 252, thoughtsTokenCount: 905, totalTokenCount: 6266 },
  { promptTokenCount: 2694, candidatesTokenCount: 191, thoughtsTokenCount: 275, totalTokenCount: 3160 },
  { promptTokenCount: 15031, candidatesTokenCount: 179, thoughtsTokenCount: 385, totalTokenCount: 15595 },
];
const PLANNED = { promptTokenCount: 14346, candidatesTokenCount: 124, totalTokenCount: 14470, cachedContentTokenCount: 12305 };

try {
  console.log('\n§1 one reply');
  for (const r of REPLIES) {
    const u = llm.normalizeGeminiUsage(r);
    ok(u.inputTokens + u.cachedReadTokens + u.outputTokens === r.totalTokenCount, `★ in + out is the provider's own total (${r.totalTokenCount})`, u);
    ok(u.reasoningTokens === r.thoughtsTokenCount && u.reasoningTokens < u.outputTokens, 'the reasoning is a part of the output, as on OpenRouter');
  }
  const p = llm.normalizeGeminiUsage(PLANNED);
  ok(p.outputTokens === 124 && p.reasoningTokens === 0 && p.inputTokens === 2041 && p.cachedReadTokens === 12305, 'a reply without thoughts is counted as before', p);
  const or = llm.normalizeOpenRouterUsage({ prompt_tokens: 10, completion_tokens: 2048, completion_tokens_details: { reasoning_tokens: 1873 } });
  ok(or.outputTokens === 2048, 'OpenRouter: its total already holds the reasoning, and nothing is added', or);
  ok(llm.normalizeAnthropicUsage({ input_tokens: 64, output_tokens: 505, output_tokens_details: { thinking_tokens: 163 } }).outputTokens === 505, 'Anthropic: the same');

  console.log('\n§2 a real call, to the total and the cap');
  const realFetch = globalThis.fetch;
  const acc = makeUsageAccumulator();
  const seen = [];
  let n = 0;
  globalThis.fetch = async (url) => {
    if (!String(url).includes('generativelanguage.googleapis.com')) throw new Error('unexpected network');
    const body = { candidates: [{ content: { parts: [{ text: 'ok' }] }, finishReason: 'STOP' }], usageMetadata: REPLIES[n++] };
    return /stream/i.test(String(url))
      ? new Response(`data: ${JSON.stringify(body)}\r\n\r\n`, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
      : new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const onUsage = (u) => { seen.push(u); acc.onUsage(u); };
    await llm.generateText('S', 'U', 100, 'text', null, { provider: 'gemini', model: FLASH, onUsage });
    await llm.generateText('S', 'U', 100, 'json', null, { provider: 'gemini', model: FLASH, onUsage });
    await llm.generateText('S', 'U', 100, 'text', null, { provider: 'gemini', model: FLASH, onUsage, onDelta: () => {} });
  } finally { globalThis.fetch = realFetch; }
  const rate = llm.getModelPrice(FLASH);
  const billed = REPLIES.reduce((s, r) => s + (r.promptTokenCount * rate.input + (r.candidatesTokenCount + r.thoughtsTokenCount) * rate.output) / 1e6, 0);
  const visible = REPLIES.reduce((s, r) => s + (r.promptTokenCount * rate.input + r.candidatesTokenCount * rate.output) / 1e6, 0);
  ok(seen.length === 3 && acc.totals.calls === 3, 'three calls, the third one streamed', seen.length);
  const job = { items: [{ status: 'running' }], estimate: { usdHigh: 1 } };
  const charged = queue.chargeForItem(job, { tokenUsage: acc.totals });
  ok(near(charged, billed) && !job.spendIsEstimated, '★ the batch is charged what the provider bills', { charged, billed });
  ok(near(spentFromUsage(acc.totals).usd, billed), '★ and the run says the same', spentFromUsage(acc.totals));
  const cap = (visible + billed) / 2;
  ok(visible < cap && charged >= cap, '★ a cap between the visible and the billed cost is reached', { visible, cap, charged });

  console.log('\n§3 an Ask is not quoted below what it costs');
  const flash = entryOf('gemini', FLASH);
  const lite = entryOf('gemini', LITE);
  const priceOn = (e, provider = 'gemini') => (u) => answerCostUsd(e, provider, u);
  // 95 of 100 real answers of this model: 3,234 hidden, up to 671 visible, on the range's own prompt
  const dear = priceOn(flash)({ inputTokens: chat.TYPICAL_ANSWER_RANGE.high.inputTokens, outputTokens: 3234 + 671 });
  const range = chat.typicalAnswerRange(flash, priceOn(flash));
  ok(range.high >= dear, '★ the high end holds the reasoning of 95 of 100 real answers', { range, dear });
  ok(near(chat.typicalAnswerRange(lite, priceOn(lite)).high, priceOn(lite)(chat.TYPICAL_ANSWER_RANGE.high)), 'a model that does not think is quoted as before');
  const own = picked.priceFromPlan({ inputTokens: 9000 }, flash, priceOn(flash));
  ok(own.high >= priceOn(flash)({ inputTokens: 9000, outputTokens: 3234 + 671 }), '★ the same for an Ask on chosen pages', own);
  const limited = chat.typicalAnswerRange(lite, priceOn(lite), { planned: true, provider: 'gemini', planEntry: flash, planPrice: priceOn(flash) });
  ok(near(limited.high, priceOn(lite)(chat.TYPICAL_ANSWER_RANGE.high) + priceOn(flash)(chat.TYPICAL_PLAN_RANGE.high)), 'a planner with limited thinking keeps its measured range (real calls: none, 156, 385)', limited);
  const free = chat.typicalAnswerRange(lite, priceOn(lite), { planned: true, provider: 'gemini' });
  ok(near(free.high, priceOn(lite)(chat.TYPICAL_ANSWER_RANGE.high) + priceOn(lite)(chat.TYPICAL_PLAN_RANGE.high)), 'no planning model, an answer model that does not think: as before');
  const unlimited = chat.typicalAnswerRange(flash, priceOn(flash), { planned: true, provider: 'gemini' });
  ok(unlimited.high >= range.high + priceOn(flash)({ inputTokens: 17000, outputTokens: 4500 }), '★ the answer\'s own model plans, unlimited: the 4,500 measured are in the range', unlimited);
  const or1 = { id: 'zz/thinks', thinks: true, input: 1, output: 1 };
  const orRange = chat.typicalAnswerRange(lite, priceOn(lite), { planned: true, provider: 'openrouter', planEntry: or1, planPrice: priceOn(or1, 'openrouter') });
  ok(orRange.high - priceOn(lite)(chat.TYPICAL_ANSWER_RANGE.high) >= priceOn(or1, 'openrouter')({ inputTokens: 17000, outputTokens: 9500 }), '★ an OpenRouter planner that thinks gets no limit, so its range holds the reasoning', orRange);
  const stuck = { ...flash, thinkingOff: false };
  ok(chat.typicalAnswerRange(lite, priceOn(lite), { planned: true, provider: 'anthropic', planEntry: stuck, planPrice: priceOn(stuck, 'anthropic') }).high
    > chat.typicalAnswerRange(lite, priceOn(lite), { planned: true, provider: 'anthropic', planEntry: { ...stuck, thinkingOff: null }, planPrice: priceOn(stuck, 'anthropic') }).high,
  '★ the same for a planner whose thinking cannot be turned off');

  console.log('\n§4 the other estimates');
  const today = '2026-12-22';
  const file = (model, size) => queue.estimateOneFile({ f: { name: 'a.md', size }, promptFiles: { entities: [], concepts: [] }, index: '', today, price: llm.getModelPrice(model), model });
  for (const size of [5000, 40000]) {
    const thinks = file(FLASH, size); const not = file(LITE, size);
    ok(thinks.outputTokens - not.outputTokens === thinks.totalCalls * 2100, `★ adding a source of ${size} characters: 2,100 for each of ${thinks.totalCalls} calls (at most 2,067 measured)`, [thinks.outputTokens, not.outputTokens]);
    ok(not.outputTokens === not.totalCalls * 1667, 'and nothing for a model that does not think', not);
  }
  ok(file('claude-haiku-5-5', 5000).outputTokens === 5900, 'Claude\'s figure was read off the bill: nothing is added to it');
  const priced = (model) => estimateSharedBrain({ pages: 1 }, { describe: () => ({ model, modelLabel: model }) }).push.perPageHigh;
  const flat = (model, out) => { const r = llm.getModelPrice(model); return (5000 * r.input + out * r.output) / 1e6; };
  ok(priced(FLASH) >= flat(FLASH, 2600 + 3234), '★ a page sent to a Shared Brain', priced(FLASH));
  ok(Math.abs(priced(LITE) - flat(LITE, 2600)) < 1e-6, 'and nothing is added for a model that does not think');
  // The instruction asks for every row: the reply that does so, for the 8 KB page the high end assumes (audit F2: 1.56 times the price shown for 6.4 KB).
  const { generateDeltaSummary } = await import('../src/brain/sharedbrain-delta.js');
  const rows = []; for (let i = 0; rows.join('\n').length < 7900; i++) rows.push(`| Harbour office ${i} | ${1000 + i * 37} EUR | ${(i * 1.7).toFixed(1)}% | 2026-03 |`);
  const table = `# Costs\n\n${rows.join('\n')}\n`;
  let sent = 0; let back = 0;
  await generateDeltaSummary({ pagePath: 'concepts/costs.md', currentContent: table, priorContent: table, fellowId: 'f0000000-0000-4000-8000-000000000000', fellowDisplayName: 'F', domainPagePaths: [], options: { llmFn: async (system, user) => { sent = (system.length + user.length) / 3.53;
    const reply = JSON.stringify({ title: 'Costs', delta_type: 'updated', new_facts: rows, stable_facts: [], key_entities: [], new_links: [] }); back = reply.length / 3.53; return reply; } } });
  for (const model of [LITE, FLASH]) { const r = llm.getModelPrice(model); const bill = (sent * r.input + (back + (model === FLASH ? 3234 : 0)) * r.output) / 1e6;
    ok(back > 0 && bill <= priced(model), `★ an 8 KB table page sent whole to a Shared Brain, on ${model}: $${bill.toFixed(4)}, inside the $${priced(model).toFixed(4)} shown`, [sent, back]); }
  const all = health.__testing.compareAllCost;
  if (all) {
    ok(all('gemini', FLASH, 5).estimatedTokens >= 5 * (290 + 45) + 2067, '★ comparing 5 pairs holds one call\'s reasoning', all('gemini', FLASH, 5));
    ok(all('gemini', LITE, 5).estimatedTokens === 5 * 450, 'and as before for a model that does not think');
  } else ok(false, 'compareAllCost is reachable');

  // A brain with one page nobody links to and one link that leads nowhere, on the thinking model.
  mkdirSync(path.join(DOMAINS, 'zz', 'wiki', 'entities'), { recursive: true });
  mkdirSync(path.join(DOMAINS, 'zz', 'wiki', 'concepts'), { recursive: true });
  writeFileSync(path.join(DOMAINS, 'zz', 'CLAUDE.md'), '# Domain: zz\n');
  writeFileSync(path.join(DOMAINS, 'zz', 'wiki', 'entities', 'lonely.md'), '# Lonely\n\nSee [[qqq-nowhere-at-all]].\n');
  const estimates = async () => ({ links: await health.estimateBrokenLinkFix('zz'), orphans: await health.estimateOrphanRescue('zz') });
  process.env.LLM_MODEL = LITE; const e0 = await estimates();
  process.env.LLM_MODEL = FLASH; const e1 = await estimates();
  for (const k of ['links', 'orphans']) {
    ok(e1[k].model === FLASH && e0[k].model === LITE, `${k}: priced on the model asked for`, [e0[k].model, e1[k].model]);
    ok(e1[k].estimatedUsd >= 2067 * llm.getModelPrice(FLASH).output / 1e6 && !(e0[k].thinkingTokens > 0), `★ ${k}: one call's reasoning is in the price, and only where the model thinks`, [e0[k].estimatedUsd, e1[k].estimatedUsd]);
    const run = await health.describeHealthRun(k === 'links' ? 'brokenLinks' : 'orphans', e1[k].estimatedTokens, e1[k].thinkingTokens);
    ok(Math.abs(run.usdHigh - e1[k].estimatedUsd) < 2e-5, `${k}: the run line says the same price`, [run.usdHigh, e1[k].estimatedUsd]);
  }
  delete process.env.LLM_MODEL;
} finally {
  __setDomainsDirOverride(null);
  rmSync(TMP, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
