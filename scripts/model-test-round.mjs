#!/usr/bin/env node
/**
 * model-test-round.mjs — The Curator's own test of models, once for everybody (v4.24.0).
 *
 *   node scripts/model-test-round.mjs --keys <file>            the plan: which models, what it is expected to cost. NO call.
 *   node scripts/model-test-round.mjs --keys <file> --run      runs it, at most $10 in all (scripts/model-round/guard.mjs)
 *
 *   --keys <file>      a .curator-config.json with the three saved keys. Read only; copied into a private folder
 *                      that is deleted at the end. Keys in the environment work as well.
 *   --limit <usd>      a LOWER limit than $10. A higher one is refused.
 *   --per-model <usd>  the most one model may use (default: $2.50)
 *   --only a,b         some of the models, in this order (else the cheapest first)
 *   --out <file>       the results file (default: src/brain/model-results.json, which ships with the app)
 *
 * THE LEDGER: .curator-model-round/<ROUND_ID>.jsonl in the user's own folder (whatever $HOME says), one line before
 * and one after every call. The $10 are for the whole round, not for one start: started again, it goes on from what
 * the file says and skips what is finished. Deleting that file or changing ROUND_ID is a new $10: only with a new yes.
 * NOT MEASURED is not FAILED: a rate limit, a timeout or a broken line in a part means that part has no result.
 *
 * A reply that does not say what it used counts at the most it could have cost, and its model is not measured: no
 * result at all, also after a restart. Two such models one after the other end the round.
 *
 * For each model, in this order, each part only while the money lasts:
 *   plan      the plan of one article, nine times: every reply must be one the app can use
 *   articles  three fixed articles into a fixed wiki: how many of 49 facts arrive, counted without AI
 *   ask       twenty fixed questions, four of them not in the wiki: figure and page right, or "not there"
 * A model's result is written only when the part is complete, with the date and the exact version that
 * answered. The real app code runs (ingestFile, sendMessage, the OpenRouter price ceiling); the wiki, the
 * articles and the questions are invented (scripts/model-round/world.mjs), so nothing private is sent.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGuard, RoundLimit, ROUND_MAX_USD, LEDGER_DIR } from './model-round/guard.mjs';
import { ARTICLES, articleText, writeWorld, questions, factsKept, answerRight } from './model-round/world.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** One yes of the owner = one id = one ledger = $10. A new round needs a new yes and a new id. */
export const ROUND_ID = '2026-12-first-twelve';
/** The round of twelve. `or`: the same model through OpenRouter, for a person without that maker's key. */
export const ROUND = Object.freeze([
  { id: 'gemini-3.8-flash', or: 'google/gemini-3.8-flash' },
  { id: 'gemini-3.5-flash-lite', or: 'google/gemini-3.5-flash-lite' },
  { id: 'claude-haiku-5-5', or: 'anthropic/claude-haiku-5.5' },
  { id: 'z-ai/glm-5.3-flash' }, { id: 'upstage/solar-pro4' }, { id: 'qwen/qwen4-35b-a3b' }, { id: 'deepseek/deepseek-v4.1-flash-1214' },
  { id: 'mistralai/mistral-5-flash' }, { id: 'nvidia/nemotron-3.5-super-vl' }, { id: 'meta/muse-ember-1.1' }, { id: 'tencent/hy4-flash' }, { id: 'upstage/solar-mini-4-5' },
]);
/** Three short articles, read once: a pass, never a ranking. No word such as "the most" comes from this round, whatever it shows. */
export const ROUND_RANKS = false;
/** Clean plans alone are not a wiki: fewer facts than this and a model does not build for everybody. */
export const FACTS_TO_BUILD = 25;
export const PARTS = Object.freeze({ plan: 9, articles: ARTICLES.length, ask: 20 });

/**
 * @param {{ models, keys, limitUsd, perModelUsd, run, out, ledger, say, fetchImpl?, deps? }} o
 *   deps: { llmReply } only for scripts/test-model-round.js (fixed replies; no network)
 */
export async function testRound(o) {
  const say = o.say || console.log;
  const work = mkdtempSync(path.join(os.tmpdir(), 'curator-model-round-'));
  const ud = path.join(work, 'ud'); const dom = path.join(work, 'domains');
  for (const d of [ud, dom, path.join(work, 'home')]) mkdirSync(d, { recursive: true });
  const wipe = () => rmSync(work, { recursive: true, force: true });
  process.on('exit', wipe);
  const halt = () => process.exit(130); // Ctrl-C: the private folder with the copied keys goes first
  process.on('SIGINT', halt); process.on('SIGTERM', halt);
  const before = { ...process.env };
  Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: ud, CURATOR_TEST_DOMAINS_DIR: dom, HOME: path.join(work, 'home'), CURATOR_NO_OPEN: '1' });
  const cfgFile = path.join(ud, '.curator-config.json');
  const setCfg = (activeProvider) => writeFileSync(cfgFile, JSON.stringify({ ...o.keys, ...(activeProvider ? { activeProvider } : {}) }), { mode: 0o600 });
  setCfg(null);
  const llm = await import('../src/brain/llm.js');
  const { ingestFile, FOLLOWUP_RETRY_MODEL } = await import('../src/brain/ingest.js');
  const { sendMessage } = await import('../src/brain/chat.js');
  const Q = await import('../src/brain/openrouter-qualify.js');
  const { typicalArticleCosts } = await import('../src/brain/ingest-queue.js');
  let guard = null;
  try {
    if (o.keys.openrouterApiKey) await llm.syncOpenRouterCatalogue(o.fetchImpl ? { fetchImpl: o.fetchImpl } : {});
    const has = { gemini: !!o.keys.geminiApiKey, anthropic: !!o.keys.anthropicApiKey, openrouter: !!o.keys.openrouterApiKey };
    const models = (o.models || ROUND).map((m) => {
      const own = m.id.includes('/') ? 'openrouter' : /^claude/.test(m.id) ? 'anthropic' : 'gemini';
      const route = has[own] ? { provider: own, call: m.id } : (m.or && has.openrouter ? { provider: 'openrouter', call: m.or } : null);
      const offered = route && llm.isOfferableModel(route.provider, route.call);
      return { ...m, ...(route || {}), why: !route ? 'no key for it' : !offered ? 'not on OpenRouter’s list any more, or it fails a check' : '' };
    });
    // The dearest tier, and for a model on a promotion today's price (the round is over today).
    const rates = (id) => { const p = llm.getModelPrice(id); if (!p) return null; const t = llm.priceTierFor(id); return t ? t.above : p; };
    const price = (id, u) => llm.priceUsageUsd(id, { calls: 1, inputTokens: u.inputTokens || 0, outputTokens: u.outputTokens || 0, cachedReadTokens: u.cachedReadTokens || 0, cacheWriteTokens: u.cacheWriteTokens || 0 });

    // The most one reply of a model can hold, thinking included. Google: its answer room, and once more for thinking.
    const longest = new Map();
    if (has.openrouter) {
      const list = await (o.fetchImpl || globalThis.fetch)('https://openrouter.ai/api/v1/models', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) }).then((r) => r.json());
      for (const r of list.data || []) longest.set(r.id, Math.max(Number(r.top_provider && r.top_provider.max_completion_tokens) || Number(r.context_length) || 0, 0) || null);
    }
    const T = llm.__testing;
    const most = (id) => (id.includes('/') ? longest.get(id) || null : T.ANTHROPIC_MODEL_MAX_OUTPUT_TOKENS[id] || (T.GEMINI_MODEL_MAX_OUTPUT_TOKENS[id] ? 2 * T.GEMINI_MODEL_MAX_OUTPUT_TOKENS[id] : null));

    // ── What it is expected to cost: the same arithmetic as the app's own estimates ──
    writeWorld(dom, 'round');
    const article = await typicalArticleCosts('round');
    const prompt = await Q.assembleProbePrompt('round');
    let expected = 0;
    for (const m of models) {
      if (m.why) continue;
      const p = llm.getModelPrice(m.call); const plan = llm.planningModelFor(m.provider); const pp = plan ? llm.getModelPrice(plan.model) : p;
      m.expected = PARTS.plan * (prompt.promptChars / 3.5 * p.input + 6000 * p.output) / 1e6
        + article(m.call) * 1.3 + PARTS.ask * ((9000 * p.input + 1500 * p.output) + (9000 * pp.input + 700 * pp.output)) / 1e6;
      expected += m.expected;
    }
    say(`The round: ${models.filter((m) => !m.why).length} models, expected about $${expected.toFixed(2)}, never more than $${o.limitUsd.toFixed(2)}.`);
    for (const m of models) say(`  ${m.id.padEnd(36)} ${m.why ? 'LEFT OUT: ' + m.why : (m.call !== m.id ? 'through OpenRouter, ' : '') + 'about $' + m.expected.toFixed(2)}`);
    if (!o.run) { say('\nNothing was sent. Add --run to start.'); return { models, expected, results: [] }; }

    // ── The round ──
    if (!o.ledger) throw new Error('A round needs its ledger file. Nothing was sent.');
    guard = createGuard({ limitUsd: o.limitUsd, perModelUsd: o.perModelUsd, rates, price, most, ledger: o.ledger });
    llm.__setCallGuard(guard);
    const kept = new Map(guard.notes.filter((x) => x.part).map((x) => [x.id + '|' + x.part + '|' + x.version, x.value]));
    const first = guard.notes.find((x) => x.day);
    const day = first ? first.day : new Date().toISOString().slice(0, 10);
    if (!first) guard.note({ day });
    if (guard.before > 0) say(`\nGoing on: $${guard.before.toFixed(4)} of this round are already spent.`);
    const results = [];
    let stopped = null;
    let silentRow = 0; // models one after the other whose replies did not say what they used
    const turn = models.filter((x) => !x.why);
    if (!o.inOrder) turn.sort((a, b) => a.expected - b.expected);
    for (const m of turn) {
      if (stopped) break;
      if (guard.silent(m.id)) { say(`\n${m.id}\n  not measured: before the restart a reply did not say what it used`); continue; }
      process.env.LLM_MODEL = m.call; // the developer's own pick: an untested model may not build in the app
      setCfg(m.provider);
      const planner = llm.planningModelFor(m.provider);
      guard.begin(m.id, [m.call, ...(planner ? [planner.model] : []), ...(m.provider === 'gemini' ? [FOLLOWUP_RETRY_MODEL] : [])]);
      const facts = llm.openRouterFacts(m.call);
      const res = { id: m.id, version: m.provider === 'openrouter' ? (facts && facts.version) || null : m.call, through: m.call !== m.id ? m.call : undefined };
      say(`\n${m.id}`);
      const part = async (name, fn) => {
        const key = m.id + '|' + name + '|' + res.version;
        if (kept.has(key)) { res[name] = kept.get(key); say(`  ${name}: ${res[name].words} (finished before)`); return; }
        if (stopped || guard.silent(m.id)) return;
        guard.forget();
        try { res[name] = await fn(); if (guard.silent(m.id)) { delete res[name]; throw new Error('not measured: a reply did not say what it used'); } if (guard.unanswered()) { delete res[name]; throw new Error(`not measured: ${guard.unanswered()} call(s) never got a reply (a rate limit, a timeout or a host that is down)`); } guard.note({ id: m.id, part: name, version: res.version, value: res[name] }); say(`  ${name}: ${res[name].words} · $${guard.state().byModel[m.id].toFixed(3)} so far`); }
        catch (err) {
          if (err instanceof RoundLimit || (err && err.code === 'ROUND_LIMIT')) { say(`  ${name}: ${err.message}`); if (err.scope === 'round') stopped = err.message; }
          else if (guard.state().ended) { stopped = 'The round has ended: ' + guard.state().ended; say(`  ${name}: ${stopped}`); }
          else say(`  ${name}: not finished, ${String((err && err.message) || err).split('\n')[0].slice(0, 200)}`);
        }
      };
      const domain = 'round-' + results.length;
      writeWorld(dom, domain);
      let limitHit = null;
      const guarded = async (fn) => { const refused = guard.state().refused; const v = await fn(); if (guard.state().refused > refused) throw limitHit || new RoundLimit('A call was not made: the limit is near.', 'model'); return v; };
      await part('plan', async () => {
        const { record, runs } = await Q.qualifyModel({ modelId: m.call, domain: 'round', prompt, runs: PARTS.plan, spacingMs: o.spacingMs ?? 500, timeoutMs: 240_000,
          callModel: async (a) => { let usage = null; try { return { text: await llm.generateText(a.systemPrompt, a.userPrompt, a.maxTokens, 'json', null, { provider: m.provider, model: m.call, noFallback: true, signal: a.signal, onUsage: (u) => { usage = u; } }), model: m.call, usage }; } catch (e) {
            if (e.code === 'ROUND_LIMIT') limitHit = e;
            // Used up its whole room: that is a reply of the model, and one the app cannot use.
            else if (usage && /output token limit/i.test(String(e && e.message))) return { text: '', model: m.call, finishReason: 'length', usage: { completion_tokens: usage.outputTokens, completion_tokens_details: { reasoning_tokens: usage.reasoningTokens } } };
            throw e;
          } } });
        if (limitHit) throw limitHit;
        // Only replies that came back say something about the model (money audit F4).
        const back = runs.filter((r) => r.outcome === 'COMPLETED');
        if (back.length < PARTS.plan && !(record.aborted && !String(record.aborted).startsWith('NOT_MEASURED'))) throw new Error(`not measured: ${back.length} of ${PARTS.plan} replies came back${record.aborted ? ' (' + record.aborted + ')' : ''}`);
        guard.forget();
        const ok = back.filter((r) => r.usable).length;
        return { ok, of: back.length, words: `${ok} of ${back.length} plans can be used` };
      });
      if (res.plan && res.plan.ok === PARTS.plan && res.plan.of === PARTS.plan) await part('articles', () => guarded(async () => {
        let kept = 0; let all = 0; let ms = 0;
        for (const a of ARTICLES) {
          const file = path.join(work, a.name); writeFileSync(file, articleText(a));
          const t0 = Date.now();
          const r = await ingestFile(domain, file, a.name, true);
          ms += Date.now() - t0;
          const pages = [...new Set([...(r.pagesWritten || []), ...(r.changes || []).map((c) => c.canonPath || c.path)].filter((x) => typeof x === 'string' && x.endsWith('.md') && !/^(index|log)\.md$/.test(x)))];
          const got = factsKept(a.facts, pages.map((x) => { try { return readFileSync(path.join(dom, domain, 'wiki', x), 'utf8'); } catch { return ''; } }));
          kept += got.filter(Boolean).length; all += got.length;
        }
        return { facts: Math.round((kept / all) * 100), seconds: Math.max(1, Math.round(ms / ARTICLES.length / 1000)), words: `${kept} of ${all} facts, about ${Math.round(ms / ARTICLES.length / 1000)} s an article` };
      }));
      await part('ask', () => guarded(async () => {
        const qs = questions(); let right = 0; let honest = 0; let ms = 0;
        for (const q of qs) {
          const t0 = Date.now();
          const r = await sendMessage('round', null, q.q, { provider: m.provider, model: m.call, persist: false, responseStyle: 'balanced' });
          ms += Date.now() - t0;
          if (answerRight(q, r.answer, r.citedPages)) { right++; if (q.want === null) honest++; }
        }
        return { questions: qs.length, right, honest, seconds: Math.max(1, Math.round(ms / qs.length / 1000)), words: `${right} of ${qs.length} right, ${honest} of 4 "not there"` };
      }));
      if (guard.silent(m.id)) { // no result, also not for a part that was finished
        say(`  not measured: a reply did not say what it used ($${guard.state().byModel[m.id].toFixed(3)} counted)`);
        if (++silentRow >= 2 && !stopped) stopped = 'two models one after the other did not say what they used';
        continue;
      }
      silentRow = 0;
      results.push(res);
      writeResults(o.out, results, day, { ranks: ROUND_RANKS });
    }
    llm.__setCallGuard(null);
    const st = guard.state();
    say(`\n${stopped ? 'STOPPED: ' + stopped : 'Done.'} Spent $${st.spent.toFixed(4)} of $${o.limitUsd.toFixed(2)} in ${st.calls} calls. Results: ${o.out}`);
    return { models, expected, results, guard: st, stopped };
  } finally {
    llm.__setCallGuard(null);
    if (guard) guard.end();
    delete process.env.LLM_MODEL;
    for (const k of ['CURATOR_TEST_USER_DATA_DIR', 'CURATOR_TEST_DOMAINS_DIR', 'HOME', 'CURATOR_NO_OPEN']) { if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k]; }
    wipe();
    process.removeListener('exit', wipe); process.removeListener('SIGINT', halt); process.removeListener('SIGTERM', halt);
  }
}

/** Did the round tell models apart? When every model gets (nearly) everything it is a pass, never a ranking: no word such as "the most". */
const apart = (values, by) => values.length >= 2 && Math.max(...values) - Math.min(...values) >= by;
/** Puts complete parts into the shipped file; what was there before moves to `earlier`, nothing is lost. */
export function writeResults(out, results, day, { ranks = true } = {}) {
  const t = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : { version: 1, rounds: {}, models: {} };
  const bId = 'build-' + day; const aId = 'ask-' + day;
  t.rounds[bId] = { job: 'build', date: day, articles: ARTICLES.length, runs: 1, what: 'three invented articles into an invented wiki of 240 pages; facts counted by the program' };
  t.rounds[aId] = { job: 'ask', date: day, questions: PARTS.ask, what: '20 invented questions, four of them without an answer in the wiki' };
  t.rounds[bId].compares = ranks && apart(results.filter((r) => r.articles).map((r) => r.articles.facts), 10);
  t.rounds[aId].compares = ranks && apart(results.filter((r) => r.ask).map((r) => r.ask.right), 2);
  for (const r of results) {
    if (!r.plan && !r.ask) continue; // nothing was finished for it
    // Measured through OpenRouter (no key of its maker): that is a result of OpenRouter's name for it, on its version.
    // The maker's own entry, with its own tests, is not touched.
    const key = r.through || r.id;
    const old = t.models[key] || {};
    const next = { ...old, version: r.version || old.version || null };
    const move = (part) => { if (old[part] && old[part].round !== (part === 'build' ? bId : aId)) next.earlier = [...(old.earlier || []), { version: old.version, [part]: old[part] }]; };
    const failedPlan = r.plan && r.plan.ok < r.plan.of;
    // An easier test never takes the place of a harder one that did tell models apart (Haiku 5.5: 88 of 100, Flash Lite 3.5: 39).
    const harder = (part, id) => old[part] && !old[part].failed && t.rounds[old[part].round] && t.rounds[old[part].round].compares !== false && t.rounds[id].compares === false && old.version === next.version;
    const keepBuild = !failedPlan && harder('build', bId); const keepAsk = harder('ask', aId);
    if (keepBuild) { /* stays */ } else if (failedPlan) { move('build'); next.build = { round: bId, plans: r.plan.ok, failed: `${r.plan.of - r.plan.ok} of ${r.plan.of} test plans could not be used` }; }
    else if (r.plan && r.articles) {
      move('build');
      next.build = { round: bId, plans: r.plan.ok, ...(r.articles.facts >= FACTS_TO_BUILD ? { passed: true } : { failed: `kept only ${r.articles.facts} of 100 facts` }), facts: r.articles.facts, seconds: r.articles.seconds };
    } else if (old.build && old.version !== next.version) { move('build'); delete next.build; } // a result stays with the version it was measured on
    if (keepAsk) { /* stays */ } else if (r.ask) { move('ask'); next.ask = { round: aId, questions: r.ask.questions, right: r.ask.right, honest: r.ask.honest, seconds: r.ask.seconds }; }
    else if (old.ask && old.version !== next.version) { move('ask'); delete next.ask; }
    t.models[key] = next;
  }
  // "Most right answers" is one model's word, and only when no other shares the first place.
  const asked = Object.entries(t.models).filter(([, m]) => m.ask && m.ask.round === aId);
  for (const [, m] of asked) delete m.ask.word;
  const top = Math.max(...asked.map(([, m]) => m.ask.right));
  const first = asked.filter(([, m]) => m.ask.right === top);
  if (t.rounds[aId].compares && asked.length > 1 && first.length === 1) first[0][1].ask.word = 'Most right answers';
  writeFileSync(out, JSON.stringify(t, null, 2) + '\n');
  return t;
}

// ── Command line ─────────────────────────────────────────────────────────────
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
  const flag = (n) => process.argv.includes('--' + n);
  const limit = arg('limit') ? Number(arg('limit')) : ROUND_MAX_USD;
  const per = arg('per-model') ? Number(arg('per-model')) : 2.5;
  if (!(limit > 0) || limit > ROUND_MAX_USD || !(per > 0)) { console.error(`The limit is at most $${ROUND_MAX_USD}.`); process.exit(2); }
  const kf = arg('keys');
  let saved = {};
  if (kf) { try { saved = JSON.parse(readFileSync(kf, 'utf8')); } catch { console.error('The keys file could not be read.'); process.exit(2); } }
  const keys = {};
  for (const [f, e] of [['geminiApiKey', 'GEMINI_API_KEY'], ['anthropicApiKey', 'ANTHROPIC_API_KEY'], ['openrouterApiKey', 'OPENROUTER_API_KEY']]) { const v = saved[f] || process.env[e]; if (v) keys[f] = v; delete process.env[e]; }
  if (!Object.keys(keys).length) { console.error('No key. Give --keys <file>.'); process.exit(2); }
  const only = arg('only') ? arg('only').split(',') : null;
  testRound({ keys, limitUsd: limit, perModelUsd: per, run: flag('run'), out: arg('out') || path.join(ROOT, 'src/brain/model-results.json'),
    ledger: path.join(LEDGER_DIR, ROUND_ID + '.jsonl'), models: only ? only.map((id) => ROUND.find((m) => m.id === id)).filter(Boolean) : ROUND, inOrder: !!only })
    .then(() => process.exit(0), (err) => { console.error(err); process.exit(1); });
}
