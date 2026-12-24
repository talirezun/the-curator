#!/usr/bin/env node
/**
 * test-planner-gone.js — OFFLINE. Kimi K2 0905 left OpenRouter (2026-12-23: not in
 * GET /api/v1/models, its endpoints page answers 404), and it was the model that chose
 * the pages of a large wiki. The REAL chat route, config route and OpenRouter adapter;
 * only the network is a fake that answers like OpenRouter. No spend.
 *   §1 nobody is asked to run on it or told to pick it; no unmeasured successor
 *   §2 a pick of it moves on, once, with the price
 *   §3 a page-choosing model the provider does not know: the Ask model chooses, the
 *      answer comes, the record and the drawer say so, nobody else's model is billed
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { startHarness } from './test-helpers/pinned-harness.mjs';
import { loadAnswerModules } from './test-helpers/answer-modules.js';

// The fake OpenRouter. `gone` = id → how it refuses.
const net = { calls: [], gone: {} };
const REFUSALS = {
  invalid: (id) => [400, `${id} is not a valid model ID`],
  retired: (id) => [404, `No endpoints found for ${id}.`],
  unknown: () => [404, 'Not Found'],
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith('https://openrouter.ai/')) return realFetch(url, init);
  const body = JSON.parse(init.body);
  const system = body.messages.filter((m) => m.role === 'system').map((m) => (typeof m.content === 'string' ? m.content : m.content.map((x) => x.text).join(''))).join('');
  const plan = system === P.PLANNER_SYSTEM;
  net.calls.push({ model: body.model, plan });
  const json = (status, o) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
  if (net.gone[body.model]) {
    const [code, message] = REFUSALS[net.gone[body.model]](body.model);
    return json(code, { error: { message, code } });
  }
  return json(200, { id: 'x', model: body.model, choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: plan ? '{"open":[{"id":1,"why":"x"}],"by":"relevance"}' : 'Answer [source: concepts/c-1.md].' } }], usage: { prompt_tokens: 1000, completion_tokens: 100, total_tokens: 1100 } });
};

const H = await startHarness();
const P = await import('../src/brain/chat-plan.js');
const llm = await import('../src/brain/llm.js');
const config = await import('../src/brain/config.js');
const { AM } = await loadAnswerModules();
let pass = 0, fail = 0;
const ok = (c, name, detail) => { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : ''}`); };
const J = (x) => JSON.stringify(x);
const KIMI = 'moonshotai/kimi-k2-0905', SOLAR = 'upstage/solar-pro4', GLM = 'z-ai/glm-5.3-flash';
const cfgFile = path.join(H.UD, '.curator-config.json');
const setCfg = (o) => writeFileSync(cfgFile, J({ openrouterApiKey: 'fixture-openrouter-key-placeholder', activeProvider: 'openrouter', ...o }));
const cfg = () => JSON.parse(readFileSync(cfgFile, 'utf8'));

const D = 'big';
{
  const W = path.join(H.DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
  mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: Big\n');
  writeFileSync(path.join(W, 'index.md'), '# Big\n');
  for (let i = 0; i < 70; i++) writeFileSync(path.join(W, 'concepts', `c-${i}.md`), `# Concept ${i}\n\n${'filler words about glass and kilns. '.repeat(120)}\n`);
}
const ask = async () => { net.calls.length = 0; const r = await H.post(`/chat/${D}`, { message: 'What do my notes say about kilns?' }); return { r, plan: r.json && r.json.read && r.json.read.plan, calls: net.calls.map((c) => (c.plan ? 'plan ' : 'answer ') + c.model) }; };

console.log('§1 the vanished model is nowhere');
setCfg({});
ok(!llm.isOfferableModel('openrouter', KIMI) && llm.getModelPrice(KIMI) === null, 'Kimi K2 0905 is not offered and carries no price');
ok(!Object.values(llm.PLANNING_DEFAULTS).includes(KIMI), '★ it chooses no pages');
ok(llm.planningModelFor('openrouter') === null, '★ no model was measured choosing pages on OpenRouter: none by default, the Ask model chooses');
const keys = await H.get('/config/api-keys');
ok(!keys.json.offerable.openrouter.some((m) => m.id === KIMI), 'GET api-keys says the same');
ok(keys.json.planning.openrouter && keys.json.planning.openrouter.model === null && keys.json.planning.openrouter.source === 'answer', '★ GET api-keys: the Ask model chooses (Settings keeps its row)', J(keys.json.planning));
{
  net.gone = { [KIMI]: 'retired' };
  const a = await ask();
  ok(a.r.status === 200 && J(a.calls) === J(['plan ' + SOLAR, 'answer ' + SOLAR]), '★ a large wiki on OpenRouter: the Ask model chooses the pages, then answers', J(a));
  ok(a.plan && a.plan.how === 'planner' && a.plan.planner === 'answer' && Math.abs(a.plan.priced.costUsd - 0.00021) < 1e-12, 'step 1 is booked at the Ask model\'s own price (1,000 in + 100 out at $0.15/$0.60)', J(a.plan && a.plan.priced));
  ok(/^Pages chosen by Solar, the answer’s model\.$/.test(AM.chooserSentence(AM.planOf({ role: 'assistant', content: 'x', read: a.r.json.read }), () => 'Solar')), 'the drawer names it');
}

console.log('§2 a pick of it moves on, once');
setCfg({ selectedModels: { openrouter: KIMI }, planningModels: { openrouter: KIMI } });
ok(llm.getProviderInfo().model === SOLAR, 'a build pick resolves to Solar Pro 4 before anything is rewritten');
ok(llm.planningModelFor('openrouter') === null, '★ a page-choosing pick does not move to an unmeasured model: the Ask model chooses');
const notes = llm.migrateRetiredModelSelections(new Date('2026-12-23T12:00:00Z'));
ok(notes.length === 2 && cfg().selectedModels.openrouter === SOLAR && !cfg().planningModels, '★ both picks are rewritten', J([notes, cfg()]));
const b = notes.find((n) => n.lane === 'build'), pl = notes.find((n) => n.lane === 'planning');
ok(b && b.to === SOLAR && b.text.includes('$0.15 in and $0.60 out') && /no longer serves/.test(b.text), 'the build note says why and the new price', b && b.text);
ok(pl && /Ask model/.test(pl.text) && /price on the Ask button/.test(pl.text) && /chooses by itself/.test(pl.text), '★ the page-choosing note says who chooses now and where the new price is', pl && pl.text);
const served = await H.get('/config/model-retirement');
ok(served.json.notes.length === 2 && served.json.retired[KIMI].successor === SOLAR && served.json.retired[KIMI].chatNote.includes('$0.15 in and $0.60 out'), 'the app is given both notes, and the Ask pick\'s note with the price');
ok(llm.migrateRetiredModelSelections().length === 0, 'told once');
setCfg({ planningModels: { anthropic: 'claude-sonnet-4-6', openrouter: GLM } });
ok(llm.migrateRetiredModelSelections().length === 2 && !cfg().planningModels && llm.planningModelFor('openrouter') === null && llm.planningModelFor('anthropic').model === 'claude-haiku-5-5', '★ v4.24.0: the app chooses alone; every old pick is taken away, once, and said');

console.log('§3 a page-choosing model the provider does not know');
for (const how of ['gone', 'down']) {
  setCfg({ anthropicApiKey: 'fixture-anthropic-key', openrouterApiKey: undefined, activeProvider: 'anthropic', selectedModels: { anthropic: 'claude-sonnet-5-5' } });
  H.calls.length = 0;
  H.answer = (c) => (c.system === P.PLANNER_SYSTEM ? '{"open":[{"id":1,"why":"x"}],"by":"relevance"}' : 'Answer [source: concepts/c-1.md].');
  H.fail = (c) => (c.body.model !== 'claude-haiku-5-5' ? null : how === 'gone' ? Object.assign(new Error('404 not_found_error: model: claude-haiku-5-5'), { status: 404 }) : Object.assign(new Error('400 invalid'), { status: 400 }));
  const r = await H.post(`/chat/${D}`, { message: 'What do my notes say about kilns?' });
  const plan = r.json && r.json.read && r.json.read.plan;
  ok(r.status === 200 && J(H.calls.map((c) => c.body.model)) === J(['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-sonnet-5-5']), `★ ${how}: the Ask model chooses and the answer comes`, J([r.json, H.calls.map((c) => c.body.model)]));
  ok(plan && plan.planner === 'answer' && plan.firstTry && plan.firstTry.asked === 'claude-haiku-5-5' && plan.firstTry.failed === (how === 'gone' ? 'gone' : 'provider') && !plan.firstTry.priced, `${how}: the record says which model was asked first and why it was not used`, J(plan));
  const s = AM.chooserSentence(AM.planOf({ role: 'assistant', content: 'x', read: r.json.read }), (id) => id);
  ok(s.includes('claude-haiku-5-5') && (how === 'down' ? /the AI call failed/ : /its provider no longer offers it/).test(s), `★ ${how}: the drawer says so`, s);
  ok(llm.getFallbackStatus() === null, 'and no fallback model is left behind', J(llm.getFallbackStatus()));
}
llm.recordLiveModelListing('gemini', ['gemini-3.5-flash-lite'], { source: 'network' });
ok((llm.planningModelFor('gemini') || {}).model === llm.PLANNING_DEFAULTS.gemini, 'CONTROL: Google answers a delisted id with its successor, so its list decides nothing here');
await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
