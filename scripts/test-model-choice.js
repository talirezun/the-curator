#!/usr/bin/env node
/**
 * test-model-choice.js — OFFLINE (v4.24.0, the owner's decisions 5 to 9). The REAL routes, brain
 * and OpenRouter adapter; only the network is a stand-in that answers like OpenRouter. No spend.
 *   §1 the price shown is the ceiling sent, on no-storage hosts; a refusal is never "model is gone"
 *   §2 a dearer successor is never moved to: stopped before the first call, page choice included
 *   §3 the checks: which models are hidden, each with its reason; the one in use stays
 *   §4 one price for one answer / one article, never below the figure; a rise said ahead and after
 *   §5 words only from a test of the version that answers now
 *   §7 the money audit of 2026-12-23: a raised price waits for a press (call, retry, queue, MCP file), a version
 *      nobody tested is said once with a tested one beside it, a name answered by another model builds only when that may
 *   §6 the app chooses the pages' model alone; a new person with only an Anthropic key starts on Haiku 5.5
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { startHarness } from './test-helpers/pinned-harness.mjs';

const net = { usage: null, calls: [], refuse: null, listed: true, zdrDown: false, prices: {} };
const SOLAR = 'upstage/solar-pro4', GLM = 'z-ai/glm-5.3-flash';
const NOW_S = Math.floor(Date.now() / 1000);
const rec = (id, name, o = {}) => ({ id, canonical_slug: o.slug || id + '-20260901', name, created: NOW_S - (o.days || 60) * 86400, context_length: 262144,
  architecture: { input_modalities: ['text'], output_modalities: o.out || ['text'] }, pricing: { prompt: o.in || '0.0000002', completion: o.outPrice || '0.0000008' },
  top_provider: { context_length: o.ctx || 262144, max_completion_tokens: 65536 }, supported_parameters: ['max_tokens', 'response_format', 'structured_outputs', 'temperature'], expiration_date: o.ends || null });
const host = (id, i, o, more = {}) => ({ model_id: id, pricing: { prompt: i.toFixed(12), completion: o.toFixed(12) }, context_length: 262144, max_completion_tokens: 65536, supported_parameters: ['max_tokens', 'response_format'], status: 0, service_tier: null, tag: 'x', ...more });
const RECORDS = () => [
  rec(SOLAR, 'Upstage: Solar Pro 4', { in: (net.prices.solar || ['0.00000015'])[0], outPrice: (net.prices.solar || [0, '0.0000006'])[1], slug: SOLAR + '-20260810' }), rec(GLM, 'Z.ai: GLM 5.3 Flash', { in: '0.000000075', outPrice: '0.00000025', slug: GLM + '-20260826' }),
  rec('a/good', 'Alpha: Good One', { in: net.prices.good || '0.0000001', outPrice: '0.0000004' }), rec('a/keeps', 'Alpha: Keeps Text'), rec('a/small', 'Alpha: Small Host'), rec('a/old', 'Alpha: Old One', { days: 500 }),
  rec('a/paint', 'Alpha: Painter', { out: ['text', 'image'] }), rec('a/copy:nitro', 'Alpha: Copy'), rec('a/ends', 'Alpha: Ending', { ends: new Date(Date.now() + 9 * 86400e3).toISOString().slice(0, 10) }),
  rec('z-ai/glm-4.7', 'Z.ai: GLM 4.7'), rec('google/gemini-3.6-flash', 'Google: Gemini 3.6 Flash'), rec('a/nojson', 'Alpha: No JSON'),
].map((r) => (r.id === 'a/nojson' ? { ...r, supported_parameters: ['max_tokens'] } : r));
const HOSTS = () => [host(SOLAR, 0.00000015, 0.0000006), host(GLM, 0.000000042, 0.000000184), host(GLM, 0.00000001, 0.00000001, { service_tier: 'flex' }), host('a/good', 0.0000003, 0.0000005), host('a/good', 0.0000009, 0.0000009),
  host('a/small', 0.0000002, 0.0000008, { context_length: 65536 }), host('a/old', 0.0000002, 0.0000008), host('a/paint', 0.0000002, 0.0000008), host('a/copy:nitro', 0.0000002, 0.0000008), host('a/ends', 0.0000002, 0.0000008), host('z-ai/glm-4.7', 0.0000002, 0.0000008), host('google/gemini-3.6-flash', 0.00000075, 0.00000375)];
const realFetch = globalThis.fetch;
const J = (x) => JSON.stringify(x);
const json = (status, o) => new Response(J(o), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (!u.startsWith('https://openrouter.ai/')) return realFetch(url, init);
  net.calls.push({ u: u.replace('https://openrouter.ai/api/v1', ''), body: init && init.body ? JSON.parse(init.body) : null });
  if (u.endsWith('/models')) return json(200, { data: RECORDS() });
  if (u.endsWith('/endpoints/zdr')) return net.zdrDown ? json(500, {}) : json(200, { data: HOSTS() });
  if (/\/models\/.+\/endpoints$/.test(u)) return net.listed === null ? json(500, {}) : net.listed ? json(200, { data: { endpoints: [{}] } }) : json(404, { error: { message: 'Not Found' } });
  if (net.refuse) return json(net.refuse[0], { error: { message: net.refuse[1], code: net.refuse[0] } });
  return json(200, { id: 'x', model: JSON.parse(init.body).model, choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'Answer [source: concepts/c-1.md].' } }], usage: { prompt_tokens: 1000, completion_tokens: 100, total_tokens: 1100 } });
};
const paid = () => net.calls.filter((c) => c.u === '/chat/completions');

const H = await startHarness();
const llm = await import('../src/brain/llm.js');
const MC = await import('../src/brain/model-choice.js');
const MR = await import('../src/brain/model-results.js');
// The results as they shipped on 23 December: a later round must not move these cases.
const SHIPPED = JSON.parse(readFileSync(new URL('./test-fixtures/model-results-2026-12-23.json', import.meta.url), 'utf8'));
MR.__setModelResults(SHIPPED);
const { typicalArticleCosts } = await import('../src/brain/ingest-queue.js');
const { default: modelsRouter } = await import('../src/routes/models.js');
const app = express(); app.use('/api/models', modelsRouter);
const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const models = async (q) => (await realFetch(`http://127.0.0.1:${srv.address().port}/api/models${q}`)).json();

let pass = 0, fail = 0;
const ok = (c, name, detail) => { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : ''}`); };
const cfgFile = path.join(H.UD, '.curator-config.json');
const KEYS = { geminiApiKey: 'fixture-gemini-key', anthropicApiKey: 'fixture-anthropic-key', openrouterApiKey: 'fixture-openrouter-key' };
const setCfg = (o) => writeFileSync(cfgFile, J(o));
const cfg = () => JSON.parse(readFileSync(cfgFile, 'utf8'));
const D = 'big';
{
  const W = path.join(H.DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
  mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: Big\n'); writeFileSync(path.join(W, 'index.md'), '# Big\n');
  for (let i = 0; i < 70; i++) writeFileSync(path.join(W, 'concepts', `c-${i}.md`), `# Concept ${i}\n\n${'filler words about glass and kilns. '.repeat(120)}\n`);
}
const ask = (o = {}) => { net.calls.length = 0; return H.post(`/chat/${D}`, { message: 'What do my notes say about kilns?', ...o }); };
const call = async (model) => { net.calls.length = 0; try { return { text: await llm.generateText('s', 'u', 100, 'text', null, { provider: 'openrouter', model }) }; } catch (err) { return { err }; } };

console.log('§1 the price shown is the ceiling');
setCfg({ ...KEYS, activeProvider: 'openrouter' });
await call(SOLAR);
ok(paid()[0].body.provider.max_price.prompt === 0.15 && paid()[0].body.provider.max_price.completion === 0.6 && paid()[0].body.provider.zdr === undefined, 'before the first list is read: the known price is the ceiling, nothing is claimed about hosts', J(paid()[0].body.provider));
await llm.syncOpenRouterCatalogue();
ok(J(llm.getModelPrice('a/good')) === J({ input: 0.3, output: 0.5 }), '★ the price is the higher of the list and the cheapest no-storage host', J(llm.getModelPrice('a/good')));
await call('a/good');
ok(J(paid()[0].body.provider) === J({ allow_fallbacks: false, require_parameters: true, max_price: { prompt: 0.3, completion: 0.5 }, zdr: true, data_collection: 'deny' }), '★ the call carries exactly that price, and no-storage hosts only', J(paid()[0].body.provider));
await call('a/keeps');
ok(paid()[0].body.provider.zdr === undefined && paid()[0].body.provider.max_price.prompt === 0.2, 'a model in use without such a host keeps working, under its price', J(paid()[0].body.provider));
for (const msg of [`No endpoints found for a/good.`, 'No endpoints found matching your price limits.', 'Not Found']) {
  net.refuse = [404, msg]; net.listed = true;
  const r = await call('a/good');
  ok(r.err && r.err.code === 'OPENROUTER_PRICE_CEILING' && /Nothing was spent/.test(r.err.message) && !r.err.curatorModelGone && !llm.isModelUnknownError(r.err), `★ "${msg}" while the model is still listed: the price, never "gone"`, r.err && r.err.message);
  ok(paid().length === 1 && llm.getFallbackStatus() === null, 'and no other model is called for it', J(paid().map((c) => c.body.model)));
}
net.listed = null; const unsure = await call('a/good');
ok(unsure.err.code === 'OPENROUTER_PRICE_CEILING' && /could not say why/.test(unsure.err.message) && !llm.isModelUnknownError(unsure.err), 'no answer about the hosts: "could not say why", never "gone"', unsure.err.message);
net.refuse = [404, 'No endpoints found for a/good.']; net.listed = false; const really = await call('a/good');
ok(!(really.err && really.err.code === 'OPENROUTER_PRICE_CEILING'), 'CONTROL: no hosts at all is the usual reading (gone)', really.err && really.err.message);
net.refuse = null; net.listed = true;

console.log('§2 never a dearer model without asking');
const LITE = 'gemini-2.5-flash-lite';
setCfg({ ...KEYS, activeProvider: 'gemini', selectedModels: { gemini: LITE } });
ok(llm.migrateRetiredModelSelections().every((n) => n.lane !== 'build') && cfg().selectedModels.gemini === LITE, '★ a pick whose successor costs more is not rewritten', J(cfg()));
ok(llm.getProviderInfo().model === LITE && llm.catalogueAbsence('gemini', LITE) === 'missing', 'every reader sees the model that is gone');
let threw = null; try { await llm.generateText('s', 'u', 100); } catch (e) { threw = e; }
ok(threw && threw.curatorModelGone === true, '★ nothing is sent: refused before the call', threw && threw.message);
const w = await models(`?domain=${D}`);
ok(w.build.line.gone && /Flash Lite 2.5 is gone\. Building has stopped, nothing was spent\./.test(w.build.line.notice.title) && /press Change\.$/.test(w.build.line.notice.text) && w.ask.line.gone, '★ both lines say so, and what to do', J(w.build.line));
setCfg({ ...KEYS, activeProvider: 'openrouter', selectedModels: { openrouter: 'ibm-granite/granite-4.0-h-micro' } });
const g = await ask();
ok(g.status >= 400 && g.json.code === 'MODEL_GONE' && paid().length === 0, '★ Ask on a large wiki: refused before the page choice, which would already cost', J([g.json, paid().length]));
setCfg({ ...KEYS, activeProvider: 'openrouter' });
const g2 = await ask({ provider: 'openrouter', model: 'ibm-granite/granite-4.0-h-micro' });
ok(g2.json.code === 'MODEL_GONE' && paid().length === 0, 'an Ask pick that is gone: the same', J(g2.json));
setCfg({ ...KEYS, activeProvider: 'openrouter', selectedModels: { openrouter: 'moonshotai/kimi-k2-0905' } });
ok(llm.getProviderInfo().model === SOLAR, 'CONTROL: a cheaper successor still takes over (Kimi to Solar)');
ok(llm.retiredModelSuccessor('anthropic', 'claude-opus-4-8') === 'claude-opus-5-5', 'CONTROL: Opus 4.8 to 5.5 costs less');
{
  const T = llm.__testing;
  ok(T.fallbackRungsFor('gemini', 'gemini-3.5-flash-lite').length === 0, '★ a model that vanishes unannounced: no dearer rung', J(T.fallbackRungsFor('gemini', 'gemini-3.5-flash-lite')));
  ok(J(T.fallbackRungsFor('anthropic', 'claude-sonnet-5-5')) === J(['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-sonnet-5']) && J(T.fallbackRungsFor('openrouter', SOLAR)) === J([GLM]), 'CONTROL: the same price or less still steps in');
  setCfg({ ...KEYS, activeProvider: 'openrouter', selectedModels: { openrouter: GLM } });
  net.refuse = [404, `No endpoints found for ${GLM}.`]; net.listed = false;
  let e = null; try { await llm.generateText('s', 'u', 100); } catch (x) { e = x; }
  net.refuse = null; net.listed = true;
  ok(e && !llm.getFallbackStatus(), 'the last one of a provider gone: an error, no other model', e && e.message);
}

console.log('§3 which models one gets to see');
setCfg({ ...KEYS, activeProvider: 'gemini' });
const A = (await models(`?job=ask&domain=${D}`)).ask; const B = (await models(`?job=build&domain=${D}`)).build;
const why = (l, id) => { const h = l.hidden.find((x) => x.id === id); return h ? h.why : null; };
const shown = (l, id) => [...l.picks, ...l.more].some((x) => x.id === id);
ok(shown(A, 'a/good') && A.more.find((x) => x.id === 'a/good').state === 'not-tested', 'a fitting model is offered for Ask and says "not tested"');
for (const [id, re] of [['a/keeps', /not to keep your text/], ['a/old', /older than a year/], ['a/paint', /more than text/], ['a/copy:nitro', /second copy/], ['a/ends', /ends it on/], ['z-ai/glm-4.7', /broken pages in 9 of 9/], ['google/gemini-3.6-flash', /directly with your Google key/], ['a/nojson', /no structured answers/]]) {
  ok(!shown(A, id) && re.test(why(A, id) || ''), `★ ${id} is not in the list and its name finds the reason`, why(A, id));
}
ok(shown(A, 'a/small') && !shown(B, 'a/small') && /whole wiki/.test(why(B, 'a/small')), 'too small a host: fine for Ask, not for building', why(B, 'a/small'));
ok(!shown(A, 'gemini-3.7-flash') && /Flash 3\.8/.test(why(A, 'gemini-3.7-flash')) && shown(A, 'gemini-3.8-flash'), 'Google answers Flash 3.7 with 3.8: one line, under its true name', why(A, 'gemini-3.7-flash'));
ok(B.more.find((x) => x.id === 'a/good').state === 'not-tested' && B.more.find((x) => x.id === 'a/good').testUsd > 0 && !llm.isBuildLaneModel('openrouter', 'a/good'), '★ building: untested, with the price of its test, and it may not build');
{
  const r = await H.post('/config/api-keys/build-model', { provider: 'openrouter', model: 'a/good' });
  ok(r.status === 400 && r.json.reason === 'not_build_lane', '★ and the server refuses it as the building model', J(r.json));
}
const used = (await models(`?domain=${D}&ask=${encodeURIComponent('openrouter|a/keeps')}`)).ask.line;
ok(used && !used.gone && used.id === 'a/keeps' && used.notice.kind === 'unfit' && /still answers until you change it/.test(used.notice.text), '★ one in use that no longer fits stays, with the reason', J(used));
net.zdrDown = true; await llm.syncOpenRouterCatalogue(); net.zdrDown = false;
ok(llm.openRouterFacts('a/good').noStorage === true && llm.openRouterFacts('a/keeps').noStorage === false, 'the no-storage list cannot be read: the last answer stands');

console.log('§4 one price');
for (const [usd, cents] of [[0.0301, 4], [0.03, 3], [0.0001, 1], [0.055, 6], [1.661, 167]]) ok(MC.centsUp(usd) === cents, `up to: ${usd} is never said as less`, MC.centsUp(usd));
ok(MC.moneyWords(0.04) === '4 ¢' && MC.moneyWords(1.661) === '$1.67', 'cents, then dollars');
const article = await typicalArticleCosts(D);
const at = (iso, o = {}) => MC.modelChoices({ job: 'ask', list: true, article, planned: true, nowMs: Date.parse(iso + 'T12:00:00Z'), ...o }).ask;
const row = (l, id) => [...l.picks, ...l.more].find((x) => x.id === id);
{
  const before = at('2026-12-23'); const f = row(before, 'gemini-3.8-flash'); const lite = row(before, 'gemini-3.5-flash-lite');
  ok(f.price === 'up to 6 ¢' && f.rise.text === 'Google doubles its price on 1 January: up to 11 ¢', '★ said when choosing', J(f));
  ok(lite.price === 'up to 4 ¢' && lite.rise.text === 'From 1 January up to 6 ¢', '★ Flash Lite rises too: Flash chooses its pages', J(lite));
  const pick = { provider: 'gemini', id: 'gemini-3.8-flash' };
  ok(at('2026-12-10', { ask: pick }).line.rise === null && at('2026-12-19', { ask: pick }).line.rise !== null, '★ on the line in Settings from 14 days before, not earlier');
  const after = at('2027-01-02', { ask: pick }).line;
  ok(after.price === 'up to 11 ¢' && after.rise.text === 'Since 1 January Google charges double: up to 11 ¢, it was 6 ¢', '★ and on the day and after', J(after));
  ok(at('2027-01-20', { ask: pick }).line.rise === null, 'then it is simply the price');
  const small = at('2026-12-23', { planned: false });
  ok(row(small, 'gemini-3.5-flash-lite').rise === null && row(small, 'gemini-3.5-flash-lite').price === 'up to 1 ¢', 'CONTROL: a small wiki has no page choice, so Lite does not rise', J(row(small, 'gemini-3.5-flash-lite')));
}
{
  net.prices.good = '0.0000006'; await llm.syncOpenRouterCatalogue(); delete net.prices.good;
  const c = llm.priceChangeOf('a/good');
  ok(c && c.done && c.before.input === 0.3 && c.after.input === 0.6, '★ OpenRouter raised a price: seen on the next reading', J(c));
}

console.log('§5 words belong to a test');
ok(B.picks.map((p) => [p.label, p.word, p.facts].join('|')).join() === 'Haiku 5.5|Keeps the most facts|88,Flash Lite 3.5|Fastest|39', '★ building: the two that were compared, each with its word', J(B.picks));
ok(A.picks.length <= 3 && A.picks.some((p) => p.word === 'Cheapest') && A.picks.every((p) => p.word !== 'Most complete'), 'Ask: "Most complete" was Flash 3.7\'s and does not stand for 3.8', J(A.picks.map((p) => [p.label, p.word])));
{
  setCfg({ geminiApiKey: 'fixture-gemini-key', activeProvider: 'gemini' });
  const g = (await models(`?job=build&domain=${D}`)).build.picks;
  ok(g.length === 1 && g[0].id === 'gemini-3.5-flash-lite' && g[0].word === 'Fastest', '★ with a Google key alone nothing "keeps the most facts": the word is measured against the whole test', J(g.map((x) => [x.id, x.word, x.facts])));
  setCfg({ ...KEYS, activeProvider: 'gemini' });
}
{
  MR.__setModelResults({ rounds: {}, models: { 'a/good': { version: 'a/good-20260901', build: { round: 'r', passed: true, facts: 70 } } } });
  ok(llm.isBuildLaneModel('openrouter', 'a/good') === true, '★ a full test that ships with the app lets it build');
  MR.__setModelResults({ rounds: {}, models: { 'a/good': { version: 'a/good-20260101', build: { round: 'r', passed: true, facts: 70 } } } });
  ok(llm.isBuildLaneModel('openrouter', 'a/good') === false && MR.currentResult('a/good', 'a/good-20260901').build === null, '★ the maker changed the version: not tested any more');
  // a round decides what stands first: the best, the fastest, the cheapest of those not far behind
  const b = (facts, seconds) => ({ build: { round: 'r', passed: true, facts, seconds } });
  MR.__setModelResults({ rounds: { r: { date: '2027-01-05' }, old: { date: '2026-01-01' } }, models: { 'claude-haiku-5-5': { version: 'claude-haiku-5-5', ...b(80, 90) }, 'gemini-3.5-flash-lite': { version: 'gemini-3.5-flash-lite', ...b(60, 12) }, 'a/good': { version: 'a/good-20260901', ...b(75, 40) }, 'gemini-3.1-flash-lite': { version: 'x', ...b(20, 5) }, [SOLAR]: { version: SOLAR + '-20260810', build: { round: 'old', facts: 99, seconds: 1 } } } });
  const p = MC.modelChoices({ job: 'build', list: true, article, planned: true }).build.picks;
  ok(p[0].id === 'claude-haiku-5-5' && p[0].word === 'Keeps the most facts' && p.some((x) => x.id === 'gemini-3.5-flash-lite' && x.word === 'Fastest') && p.some((x) => x.id === 'a/good') && !p.some((x) => x.id === SOLAR || x.id === 'gemini-3.1-flash-lite'), '★ the newest round decides; another round\'s figure is never set beside it, and far behind is no good choice', J(p.map((x) => [x.id, x.word, x.facts])));
  MR.__setModelResults(SHIPPED);
  const record = { modelId: 'a/good', domain: D, measuredAt: '2026-12-23T00:00:00Z', runsCompleted: 9, outcome: 'NO_DEFECT_FOUND', counts: { unrepairable: 0, unusable: 0, failed: 0 }, version: 'a/good-20260901' };
  llm.recordLocalQualification(record);
  ok(llm.isLocallyQualified('openrouter', 'a/good') === true, 'the person\'s own test counts on its version');
  llm.recordLocalQualification({ ...record, version: 'a/good-20260101' });
  ok(llm.isLocallyQualified('openrouter', 'a/good') === false, '★ and not after the maker changed it');
}

console.log('§5b nothing about the model in use is silent');
{
  // the record above passed on an older version of a/good
  await llm.syncOpenRouterCatalogue(); // its price is back where it was agreed to
  setCfg({ ...KEYS, activeProvider: 'openrouter', selectedModels: { openrouter: 'a/good' } });
  ok(llm.getProviderInfo().model === 'a/good', '★ a model one tested oneself, changed by its maker: the one in use stays, no other model takes over', J(llm.getProviderInfo()));
  const l = (await models(`?domain=${D}`)).build.line;
  ok(l.id === 'a/good' && /the maker changed this model after your test of/i.test(l.notice.text) && /still builds until you change it/.test(l.notice.text), 'and its line says why', J(l.notice));
  ok((await H.post('/config/api-keys/build-model', { provider: 'openrouter', model: 'a/good' })).status === 400, '★ but nobody can choose it so');
  const tested = new Date(Date.now() - 18 * 86400000); tested.setUTCHours(12, 0, 0, 0);
  const testedOn = tested.getUTCDate() + ' ' + tested.toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
  const bad = { modelId: 'a/small', domain: D, measuredAt: tested.toISOString(), runsCompleted: 9, outcome: 'DEFECT_OBSERVED', counts: { raw: 6, repaired: 1, unrepairable: 2, unusable: 0, failed: 0 } };
  llm.recordLocalQualification({ ...bad, modelId: 'a/keeps' }); llm.recordLocalQualification({ ...bad, modelId: 'a/good' });
  const r = row((await models(`?job=build&domain=${D}`)).build, 'a/good');
  ok(r.note === `your test of ${testedOn} on “big”: 2 of 9 replies could not be used` && r.testUsd > 0, '★ a test one paid for that failed is said on the row, before one pays again', J(r));
  const l2 = (await models(`?domain=${D}`)).build.line;
  ok(l2.id === 'a/good' && l2.notice.kind === 'failed' && /2 of 9 replies could not be used/.test(l2.notice.text) && l2.notice.use, '★ a later own test failed: the one in use still stays, and its line says it', J(l2.notice));
  setCfg({ ...KEYS, activeProvider: 'openrouter', selectedModels: { openrouter: 'a/small' } });
  const l3 = (await models(`?domain=${D}`)).build.line;
  ok(l3.id === SOLAR && l3.notice && l3.notice.kind === 'refused' && /Your choice, .+, is not the one that builds/.test(l3.notice.title), '★ a choice the app could not keep is said on the line', J(l3.notice));
  llm.recordLocalQualification({ ...bad, modelId: 'a/keeps' });
}
{
  // still listed, but a check left it out: the person is asked, no other price is paid
  const id = Object.keys(llm.openRouterDropped())[0];
  ok(!!id, 'the fixture list holds a model that a check leaves out', J(llm.openRouterDropped()));
  setCfg({ ...KEYS, activeProvider: 'openrouter', selectedModels: { openrouter: id } });
  net.calls.length = 0; let e = null; try { await llm.generateText('s', 'u', 100); } catch (x) { e = x; }
  ok(e && e.curatorModelGone && paid().length === 0, '★ a pick that a check leaves out now: nothing is sent, and no default takes over', e && e.message);
  const l = (await models(`?domain=${D}`)).build.line;
  ok(l.gone && /cannot be used any more\. Building has stopped, nothing was spent/.test(l.notice.title) && !/no longer has it/.test(l.notice.text), 'its line says the real reason', J(l.notice));
}
{
  setCfg({ ...KEYS, activeProvider: 'gemini', selectedModels: { gemini: 'gemini-3.1-flash-lite' } });
  process.env.LLM_MODEL = 'some-developer-model';
  const l = (await models(`?domain=${D}`)).build.line;
  ok(!l.gone && l.notice.kind === 'fixed' && /LLM_MODEL/.test(l.notice.text), '★ a model set from outside is said, never "gone"', J(l));
  const r = await H.post('/config/api-keys/build-model', { provider: 'gemini', model: 'gemini-3.5-flash-lite' });
  ok(r.json.inert === true, 'and a choice then says that it does not build', J(r.json));
  delete process.env.LLM_MODEL;
  setCfg({ ...KEYS, activeProvider: 'gemini', selectedModels: { gemini: 'gemini-3.1-flash-lite' } });
  const b = (await models(`?job=build&domain=${D}`)).build; const a = (await models(`?job=ask&domain=${D}&ask=${encodeURIComponent('anthropic|claude-sonnet-5-5')}`)).ask;
  ok(b.auto && b.auto.id === 'gemini-3.5-flash-lite' && /^up to /.test(b.auto.price), '★ the way back to the app\'s own choice, with its price', J(b.auto));
  ok(a.auto && a.auto.id === 'gemini-3.1-flash-lite', '★ Ask: back to the model that builds', J(a.auto));
  ok((await models(`?job=ask&domain=${D}`)).ask.auto === null, 'nobody who did not choose sees it');
  setCfg({ ...KEYS, activeProvider: 'anthropic', selectedModels: { anthropic: 'claude-sonnet-5-5' } });
  ok((await models(`?job=build&domain=${D}`)).build.auto === null, 'Anthropic: never back to Haiku 4.5, which the app itself advises against');
}

console.log('§5c the test on one\'s own wiki, page to server');
{
  const T = await import('../src/public/next/shared/model-test.js');
  mkdirSync(path.join(H.DOM, D, 'raw'), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'raw', 'kiln.md'), '# Kilns\n\n' + 'The kiln of 1890 burned 40 tons of coal a year. '.repeat(200));
  writeFileSync(path.join(H.DOM, D, 'wiki', 'index.md'), '# Big\n' + Array.from({ length: 900 }, (_, i) => `- [[concept-number-${i}]] about kilns, glass and coal in the year ${1000 + i}`).join('\n'));
  setCfg({ ...KEYS, activeProvider: 'gemini' });
  const outer = globalThis.fetch;
  globalThis.fetch = (u, i) => (String(u).startsWith('/api/') ? realFetch(H.base + String(u).slice(4), i) : outer(u, i));
  net.calls.length = 0;
  await T.prepareModelTest({ provider: 'openrouter', id: 'a/good', label: 'Good' }, D);
  const a = T.modelTest();
  ok(a.phase === 'ask' && a.domain === D && a.of === 9 && /^up to /.test(a.price || ''), '★ the price of the test comes, for this model and this wiki', J(a));
  ok(paid().length === 0, 'asking for the price sends nothing');
  { const c = /\$/.test(a.price) ? Number(/[\d.]+/.exec(a.price)[0]) * 100 : Number(/[\d.]+/.exec(a.price)[0]); ok(c >= Math.floor(9 * 24576 * llm.getModelPrice('a/good').output / 1e4), '★ with the whole room of all nine answers in it (F7)', a.price); }
  const off = T.onModelTest((x) => { if (x && x.phase === 'running' && x.runs.length >= 1) T.stopModelTest(); });
  await T.startModelTest(); off();
  const b = T.modelTest();
  ok(b.phase === 'stopped' && b.runs.length >= 1 && paid().length >= 1 && paid().every((c) => c.body.model === 'a/good' && c.body.provider.max_price && c.body.provider.zdr === true), '★ the press runs that model, under the shown price and on no-storage hosts; Stop stops it', J([b, paid().length]));
  T.clearModelTest(); globalThis.fetch = outer;
}

console.log('§6 the app chooses, and a new start');
setCfg({ ...KEYS, activeProvider: 'gemini', planningModels: { gemini: 'gemini-3.5-flash' } });
ok(llm.planningModelFor('gemini').model === llm.PLANNING_DEFAULTS.gemini, '★ an old pick for choosing pages no longer counts');
const n = llm.migrateRetiredModelSelections();
ok(n.filter((x) => x.lane === 'planning').length === 1 && /chooses by itself/.test(n[0].text) && /price on the Ask button/.test(n[0].text) && !cfg().planningModels && llm.migrateRetiredModelSelections().length === 0, 'it is taken away once, and said', J(n));
ok((await H.post('/config/api-keys/planning-model', { provider: 'gemini', model: 'x' })).status === 404, 'no route sets one');
setCfg({});
await H.post('/config/api-keys', { anthropicApiKey: 'fixture-anthropic-key-2' });
ok(cfg().selectedModels && cfg().selectedModels.anthropic === 'claude-haiku-5-5' && llm.getProviderInfo().model === 'claude-haiku-5-5', '★ a new person with only an Anthropic key starts on Haiku 5.5', J(cfg()));
setCfg({ anthropicApiKey: 'old-key-of-this-person', activeProvider: 'anthropic' });
await H.post('/config/api-keys', { anthropicApiKey: 'fixture-anthropic-key-3' });
ok(!cfg().selectedModels && llm.getProviderInfo().model === 'claude-haiku-4-5', '★ somebody who already had a key is not moved', J(cfg()));
const s = (await models(`?domain=${D}`)).build.suggestion;
ok(s && s.id === 'claude-haiku-5-5' && /instead of/.test(s.text), 'but is shown the better one, with both prices', J(s));
setCfg({ geminiApiKey: 'fixture-gemini-key', activeProvider: 'gemini' });
await H.post('/config/api-keys', { anthropicApiKey: 'fixture-anthropic-key-4' });
ok(!cfg().selectedModels, 'an Anthropic key beside another one starts nothing new', J(cfg()));

console.log('§7 a raised price waits for a press');
{
  const Q = await import('../src/brain/ingest-queue.js');
  app.use(express.json()); app.use('/m2', modelsRouter); app.use('/q', (await import('../src/routes/ingest-queue.js')).default);
  const agree = async (body) => { const r = await realFetch(`http://127.0.0.1:${srv.address().port}/m2/agree-price`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: J(body) }); return { status: r.status, json: await r.json() }; };
  const wait = async (f) => { for (let i = 0; i < 200 && !(await f()); i++) await new Promise((r) => setTimeout(r, 25)); };
  setCfg({ ...KEYS, activeProvider: 'openrouter', selectedModels: { openrouter: SOLAR } });
  delete net.prices.solar; net.refuse = null; net.listed = true; await llm.syncOpenRouterCatalogue();
  await call(SOLAR);
  const sent = () => paid().map((c) => c.body.provider.max_price.prompt);
  // the audit's own case: a refusal, the list is read again, the next call
  net.refuse = [404, 'No endpoints found.']; net.prices.solar = ['0.0000015', '0.000006'];
  const r1 = await call(SOLAR); await llm.openRouterPriceReading(); net.refuse = null;
  ok(r1.err.code === 'OPENROUTER_PRICE_CEILING' && llm.getModelPrice(SOLAR).input === 1.5, 'refused at 0.15, and the list says 1.5 now', J([r1.err.message, llm.getModelPrice(SOLAR)]));
  const r2 = await call(SOLAR);
  ok(r2.err && r2.err.code === 'OPENROUTER_PRICE_CEILING' && paid().length === 0 && /Nothing was spent/.test(r2.err.message), '★ the next call is not sent at the new price', J([r2.err && r2.err.message, sent()]));
  net.calls.length = 0; let e = null; try { await llm.generateText('s', 'u', 100, 'json'); } catch (x) { e = x; }
  ok(e && paid().length === 0, '★ nor by a job that takes the model that builds (Health, Team\'s brain, the MCP share this door), nor by its retries', e && e.message);
  const l = (await models(`?domain=${D}`)).build.line;
  ok(l.notice.kind === 'price' && l.notice.agree.input === 1.5 && l.notice.text.includes(l.price) && l.notice.agree.label.includes(l.price), '★ the line shows the new price on the press that agrees to it', J(l.notice));
  ok((await agree({ id: SOLAR, input: 0.15, output: 0.6 })).status === 409 && (await call(SOLAR)).err, 'a yes to an older price is no yes');
  ok((await agree({ id: SOLAR, input: 1.5, output: 6 })).status === 200 && !(await call(SOLAR)).err && sent()[0] === 1.5, '★ after the press it goes on, at that price', J(sent()));
  // the list alone rises (the daily reading), no refusal before
  net.prices.solar = ['0.000003', '0.000006']; await llm.syncOpenRouterCatalogue();
  ok((await call(SOLAR)).err && paid().length === 0, '★ the daily reading of the list does not raise the ceiling either');
  await agree({ id: SOLAR, input: 3, output: 6 });
  // a batch of three files
  const files = async () => { const out = []; for (const n of ['a.txt', 'b.txt', 'c.txt']) { const p = path.join(H.UD, n + Math.random()); writeFileSync(p, 'text of ' + n + ' '.repeat(50)); out.push({ originalname: n, name: n, path: p, size: 60 }); } return out; };
  const done = []; const ingest = async (dom, file, name) => { await llm.generateText('s', 'u', 100); done.push(name); return { title: name, pagesWritten: [], changes: [], warnings: [] }; };
  const job = await Q.createJob({ domain: D, uploadedFiles: await files(), overwrite: true });
  const real = globalThis.fetch; let first = true;
  globalThis.fetch = async (u, i) => { const r = await real(u, i); if (first && String(u).endsWith('/chat/completions')) { first = false; net.refuse = [404, 'No endpoints found.']; net.prices.solar = ['0.000005', '0.000009']; } return r; };
  net.calls.length = 0;
  await Q.startOrResumeJob(job.jobId, { ingestFile: ingest });
  await wait(async () => (await Q.getJob(job.jobId)).status !== 'running');
  let j = await Q.getJob(job.jobId); net.refuse = null; globalThis.fetch = real;
  ok(j.status === 'paused' && j.pausedReason === 'price' && done.length === 1 && j.items.filter((i) => i.status === 'pending').length === 2 && sent().every((x) => x === 3), '★ the batch stops at the refusal like at its budget: one file done, none failed, nothing at the new price', J([j.status, j.pausedReason, j.pausedMessage, j.items.map((i) => i.status), sent()]));
  ok(/costs more than when you started this batch: up to .+ an article, it was .+Resume goes on at the new price/.test(j.pausedMessage), 'and says both prices', j.pausedMessage);
  await Q.startOrResumeJob(job.jobId, { ingestFile: ingest }); await wait(async () => (await Q.getJob(job.jobId)).status !== 'running');
  j = await Q.getJob(job.jobId);
  ok(j.status === 'done' && done.length === 3 && sent().slice(-2).every((x) => x === 5), '★ Resume is the press that agrees', J([j.status, j.pausedMessage, sent()]));
  // a price that ends at midnight, Google's side (M8)
  setCfg({ ...KEYS, activeProvider: 'gemini', selectedModels: { gemini: 'gemini-3.6-flash' } });
  const now = Date.now; let ran = 0; const midnight = Date.parse('2027-01-01T00:00:00Z');
  Date.now = () => midnight - 600000;   // confirmed ten minutes before the promotion ends, whatever today is
  const g = await Q.createJob({ domain: D, uploadedFiles: await files(), overwrite: true });
  await Q.startOrResumeJob(g.jobId, { ingestFile: async (d, f, name) => { ran++; Date.now = () => midnight + 600000; return { title: name, pagesWritten: [], changes: [], warnings: [] }; } });
  await wait(async () => (await Q.getJob(g.jobId)).status !== 'running'); Date.now = now;
  ok(ran === 1 && (await Q.getJob(g.jobId)).pausedReason === 'price', '★ a batch confirmed on 31 December does not go on after midnight at the doubled price', J([ran, (await Q.getJob(g.jobId)).pausedMessage]));
  await Q.cancelJob?.(g.jobId);
}

console.log('§7b a test that everybody passes ranks nobody');
{
  setCfg({ ...KEYS, activeProvider: 'gemini' });
  const T = structuredClone(SHIPPED); T.rounds.easy = { date: '2026-12-23', compares: false };
  for (const id of ['a/good', SOLAR]) T.models[id] = { version: id === SOLAR ? SOLAR + '-20260810' : 'a/good-20260901', build: { round: 'easy', plans: 9, passed: true, facts: 100, seconds: 9 }, ask: { round: 'easy', questions: 20, right: 20, honest: 4, seconds: 2 } };
  T.models['a/old2'] = { version: null }; T.models['a/small'] = { version: 'a/small-20260901', build: { round: 'easy', failed: '3 of 9 test plans could not be used' }, ask: { round: 'easy', questions: 20, right: 20, honest: 4 } };
  MR.__setModelResults(T);
  const p = MC.modelChoices({ job: 'build', list: true, article, planned: true }).build;
  const r = row(p, SOLAR);
  ok(p.picks[0].id === 'claude-haiku-5-5' && p.picks[0].word === 'Keeps the most facts' && r.state === 'can-build' && r.facts === undefined && /passed our short test of 23 December/.test(r.note), '★ 100 of 100 in an easy test is not set beside 88 in a hard one', J([p.picks.map((x) => [x.id, x.word]), r]));
  const a = MC.modelChoices({ job: 'ask', list: true, article, planned: true }).ask;
  ok(row(a, 'a/small') && a.picks.every((x) => x.word !== 'Most right answers'), '★ a model that writes broken plans but answers well stays for Ask; no word for a tie', J(a.picks.map((x) => [x.id, x.word])));
  MR.__setModelResults(SHIPPED);
}

console.log('§9 Home says it once');
{
  const HM = await import('../src/public/next/views/home/model.js');
  let priced = 0; const price = async () => { priced++; return { domain: D, planned: true, article }; };
  const at = (day) => Date.parse(day + 'T12:00:00Z');
  const on = (day, ask = null) => MC.modelNeeds({ ask, price, nowMs: at(day) });
  setCfg({ ...KEYS, activeProvider: 'gemini', selectedModels: { gemini: 'gemini-3.5-flash-lite' } });
  ok((await on('2026-12-20', { provider: 'openrouter', id: GLM })).length === 0 && priced === 0, '★ nothing to say: no row, and no price is worked out');
  setCfg({ ...KEYS, activeProvider: 'gemini', selectedModels: { gemini: 'gemini-3.6-flash' } });
  let r = await on('2026-12-20', { provider: 'gemini', id: 'gemini-3.5-flash-lite' });
  ok(r.length === 2 && r[0].job === 'build' && r[1].title === 'An answer with Flash Lite 3.5 will cost more', 'a model whose own price stays, but the one that chooses the pages gets dearer: said of the answer, not of the model', J(r));
  r = await on('2026-12-20');
  ok(r.length === 1 && r[0].both && r[0].kind === 'rise' && /will cost more$/.test(r[0].title) && /doubles its price on 1 January: up to .+ an article, now up to .+¢$/.test(r[0].detail), '★ from 14 days before: one row, also when the model does both jobs', J(r));
  ok((await on('2026-12-10')).length === 0 && /costs more now$/.test((await on('2027-01-02'))[0].title) && (await on('2027-02-20')).length === 0, 'not earlier, on the day in the present, and not for ever', J(await on('2027-01-02')));
  const seen = HM.homeLevels(HM.homeNeeds({ modelNeeds: r }), null);
  ok(seen.grey.length === 1 && !seen.badge && seen.grey[0].fix.once === r[0].key, '★ on Home it stands under “When you have time” and is no ◆', J(seen));
  r = await on('2026-12-20', { provider: 'openrouter', id: 'moonshotai/gone-model' });
  const gone = r.find((x) => x.kind === 'gone');
  ok(gone && gone.job === 'ask' && /^gone-model is gone\. Ask has stopped$/.test(gone.title) && /^Nothing was spent\. OpenRouter no longer has it\./.test(gone.detail) && !/press Change/.test(gone.detail), '★ gone: said for the job that stopped, without a press that is not on Home', J(r));
  const amber = HM.homeLevels(HM.homeNeeds({ modelNeeds: r }), null);
  ok(amber.amber.length === 1 && amber.badge === 1 && amber.amber[0].fix.label === 'Choose a model' && !amber.amber[0].fix.once, '★ and it needs you until it is answered', J(amber));
  ok((await on('2026-12-10', { provider: 'anthropic', id: 'claude-not-listed' })).length === 0, '★ a model of a list nobody has read is not said to be gone');
  net.prices = {}; await llm.syncOpenRouterCatalogue();
  setCfg({ ...KEYS, activeProvider: 'openrouter', selectedModels: { openrouter: SOLAR } });
  await call(SOLAR); net.prices = { solar: ['0.00009', '0.00036'] }; await llm.syncOpenRouterCatalogue(); await call(SOLAR);
  const j = await models('/needs');
  ok(j.ok && j.rows.length === 1 && j.rows[0].kind === 'price' && /Nothing goes on until you agree$/.test(j.rows[0].title) && /it was/.test(j.rows[0].detail) && !/press Change/.test(j.rows[0].detail), '★ the route: a raised price that waits for the yes, one row for both jobs', J(j));
  net.prices = {}; await llm.syncOpenRouterCatalogue();
}

console.log('§8 a version nobody tested is said, and never replaced by itself');
{
  net.prices = {}; await llm.syncOpenRouterCatalogue();
  setCfg({ ...KEYS, activeProvider: 'gemini', selectedModels: { gemini: 'gemini-3.7-flash' } });
  ok(!llm.isBuildLaneModel('gemini', 'gemini-3.7-flash') && llm.getProviderInfo().model === 'gemini-3.7-flash', '★ Flash 3.7 is answered by 3.8, which nobody tested: it can not be chosen, and in use it stays');
  ok((await H.post('/config/api-keys/build-model', { provider: 'gemini', model: 'gemini-3.7-flash' })).status === 400, '★ the server refuses to choose it');
  const l = (await models(`?domain=${D}`)).build.line;
  ok(l.notice.kind === 'untested' && /Google now answers with Flash 3\.8/.test(l.notice.text) && l.notice.use.provider === 'gemini' && llm.isBuildLaneModel('gemini', l.notice.use.id) && /^up to .+ an article$/.test(l.notice.use.price) && l.word === '', '★ its line says so, with a tested one and its price', J(l));
  ok(!llm.__testing.fallbackRungsFor('gemini', 'gemini-3.5-flash').includes('gemini-3.7-flash'), '★ no fallback walks to it', J(llm.__testing.fallbackRungsFor('gemini', 'gemini-3.5-flash')));
  const { renderRunsOn } = await import('../src/public/next/shared/ai-run.js');
  const N = await import('../src/public/next/shared/model-notice.js');
  const est = { json: await (await realFetch(`http://127.0.0.1:${srv.address().port}/q/estimate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: J({ domain: D, files: [{ name: 'x.md', size: 9000 }] }) })).json() };
  const html = est.json && est.json.runsOn ? renderRunsOn(est.json.runsOn) : J(est);
  ok(/it is not tested/.test(html) && /data-mdl-tested="gemini\|/.test(html) && /Keep it/.test(html), '★ Add says it too, with the same press', html);
  const ls = globalThis.localStorage; const box = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) } });
  await N.pressModelNotice({ getAttribute: (k) => (k === 'data-mdl-keep' ? l.notice.key : null) });
  ok(N.modelNoticeHtml(l.notice) === '' && N.modelNoticeHtml({ ...l.notice, key: l.notice.key + 'x' }) !== '', '★ said once: "Keep it" ends it for this version, not for the next');
  if (ls === undefined) delete globalThis.localStorage; else Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: ls });
  const T = structuredClone(SHIPPED);
  T.models['gemini-3.8-flash'] = { version: 'gemini-3.8-flash', build: { round: 'r', passed: true, facts: 80, seconds: 20 } };
  MR.__setModelResults(T);
  ok(llm.isBuildLaneModel('gemini', 'gemini-3.7-flash') && (await models(`?domain=${D}`)).build.line.notice === null, '★ once 3.8 passes, both names are simply tested');
  T.models['gemini-3.8-flash'].build = { round: 'r', failed: '3 of 9 test plans could not be used' }; MR.__setModelResults(T);
  const f = (await models(`?domain=${D}`)).build.line;
  ok(llm.getProviderInfo().model === 'gemini-3.7-flash' && f.notice.kind === 'failed' && /3 of 9 test plans/.test(f.notice.text) && f.notice.use, '★ and when it fails: still not switched, but said', J(f.notice));
  // the audit's case: an own test on v1, then the list says v2, then our own test of v2 failed
  setCfg({ ...KEYS, activeProvider: 'openrouter', selectedModels: { openrouter: 'a/good' } });
  llm.recordLocalQualification({ modelId: 'a/good', domain: D, measuredAt: '2026-12-23T00:00:00Z', runsCompleted: 9, outcome: 'NO_DEFECT_FOUND', counts: { unrepairable: 0, unusable: 0, failed: 0 }, version: 'a/good-v1' });
  MR.__setModelResults({ rounds: {}, models: { 'a/good': { version: 'a/good-20260901', build: { round: 'r', failed: '4 of 9 test plans could not be used' } }, 'claude-haiku-5-5': T.models['claude-haiku-5-5'] } });
  const v = (await models(`?domain=${D}`)).build.line;
  ok(llm.getProviderInfo().model === 'a/good' && v.notice.kind === 'failed' && v.notice.use, '★ the same for a model one tested oneself', J(v.notice));
  MR.__setModelResults(SHIPPED);
  ok(!JSON.stringify(T.models).includes('never came back'), 'a test that never came back is no failure (F4)');
  setCfg({ anthropicApiKey: 'x', activeProvider: 'anthropic' });
  const sug = (await models(`?domain=${D}`)).build.suggestion;
  ok(sug && !/keeps more/.test(sug.text) && /in our test it kept 88 of 100 facts/.test(sug.text), '★ no comparison nobody measured (F6)', sug && sug.text);
}

srv.close(); H.close();
console.log(`\ntest-model-choice: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
