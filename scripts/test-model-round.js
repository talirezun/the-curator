#!/usr/bin/env node
/**
 * test-model-round.js — OFFLINE. The test round (scripts/model-test-round.mjs) and its money limit,
 * with fixed replies in place of OpenRouter. The REAL round, ingestFile, sendMessage and adapter.
 *   §1 the ledger: nothing is sent that could pass the limit; a call without usage counts at its dearest
 *   §2 a whole round for two models: what is written, on which version; a model that fails its plans
 *   §3 dear replies: the round stops before the limit, whatever the replies claim to have used
 *   §4 without --run nothing is sent; more than $10 is refused
 *   §5 a crash and a restart: the ledger on the disk goes on, finished parts are not paid twice, a damaged one stops everything
 */
import { appendFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { createGuard, readLedger, ROUND_MAX_USD, RoundLimit } from './model-round/guard.mjs';
import { ARTICLES, articleText, factsKept, answerRight, questions, wikiPages } from './model-round/world.mjs';
import { testRound, writeResults, ROUND_RANKS } from './model-test-round.mjs';

let pass = 0, fail = 0;
const ok = (c, name, detail) => { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : ''}`); };
const J = (x) => JSON.stringify(x);
const TMP = mkdtempSync(path.join(os.tmpdir(), 'cur-round-'));
process.on('exit', () => rmSync(TMP, { recursive: true, force: true }));

console.log('§1 the ledger');
{
  const rates = (m) => (m === 'unpriced' ? null : { input: 1, output: 10 });
  const price = (m, u) => u.usd;
  const g = createGuard({ limitUsd: 1, rates, price });
  g.begin('a', ['a', 'unpriced']);
  const call = { model: 'a', promptBytes: 78_000, maxTokens: 30_000 }; // up to 0.1 + 0.3 = $0.40
  const t1 = g.open(call); const t2 = g.open(call);
  let e = null; try { g.open(call); } catch (x) { e = x; }
  ok(e instanceof RoundLimit && e.scope === 'round' && e.curatorDeterministic === true, '★ two open calls hold $0.80: a third that could pass $1 is not made', e && e.message);
  t1.close({ usd: 0.01 }); t2.close({ usd: 0.01 });
  ok(Math.abs(g.state().spent - 0.02) < 1e-9 && g.state().reserved < 1e-9, 'the real usage replaces the reservation');
  g.open(call).close(null);
  ok(Math.abs(g.state().spent - 0.42) < 1e-9, '★ no usage came back: counted at its dearest, never as free', g.state().spent);
  let z0 = null; try { g.open(call); } catch (x) { z0 = x; } ok(z0 && z0.scope === 'model' && /did not say what it used/.test(z0.message) && g.silent('a') && !g.silent('b'), '★ and a reply without usage ends that model', z0 && z0.message);
  g.begin('b', ['b']); g.open({ ...call, model: 'b' }).close({ usd: 0.01 }); ok(Math.abs(g.state().spent - 0.43) < 1e-9, '★ the next model goes on, on top of what was counted'); g.begin('c', ['c', 'unpriced']);
  { const h = createGuard({ limitUsd: 1, rates, price }); h.begin('a', ['a']); const t = h.open(call); t.close({ usd: 0.1 }); t.close({ usd: 0.1 }); ok(Math.abs(h.state().spent - 0.1) < 1e-9, 'a call is counted once');
    h.open(call).close({ usd: 0.1, reportedUsd: 0.3 }); ok(Math.abs(h.state().spent - 0.4) < 1e-9, '★ the provider says it cost more than our price: the dearer counts');
    h.open(call).close({ usd: 0.1, reportedUsd: 0.01 }); ok(Math.abs(h.state().spent - 0.5) < 1e-9, 'and says less: ours counts');
    h.open(call).close(null, Object.assign(new Error('x'), { status: 429 })); ok(Math.abs(h.state().spent - 0.5) < 1e-9 && h.unanswered() === 1, 'a refusal (429) costs nothing and is remembered as unanswered');
    h.open(call).close({ usd: 0.1 }); ok(h.unanswered() === 0, 'until the same text gets its reply'); }
  {
    // The audit's own case: $0.40 a call at the room we send, one reply of $3 (it writes 290,000 tokens, its published most).
    const most = () => 290_000; const h = createGuard({ limitUsd: 10, rates, price, most }); h.begin('a', ['a']); let dear = false; let n = 0; let stop = null;
    for (;;) { let t; try { t = h.open(call); } catch (x) { stop = x; break; } n++; const s = h.state().spent; if (!dear && s + 0.4 > 6) { dear = true; t.close({ usd: 3 }); } else t.close({ usd: 0.4 }); }
    ok(dear && stop.scope === 'round' && h.state().spent <= 10 && h.state().spent > 8, '★ $8.80 that became $11.80: now the dearest reply there can be still ends inside $10', J(h.state()));
    let worst = 0; for (let at = 0; at < 22; at++) { const k = createGuard({ limitUsd: 10, rates, price, most }); k.begin('a', ['a']); for (let i = 0; ; i++) { let t; try { t = k.open(call); } catch { break; } t.close({ usd: i === at ? 3 : 0.4 }); } worst = Math.max(worst, k.state().spent); }
    ok(worst <= 10, '★ whichever call it is', worst);
    const b = createGuard({ limitUsd: 10, rates, price, most }); b.begin('a', ['a']); b.open(call).close({ usd: 3.9 }); let x = null; try { b.open(call); } catch (y) { x = y; }
    ok(x && x.scope === 'round' && /more than the .* possible/.test(x.message), '★ a reply dearer than possible: our figures are wrong, the round ends', x && x.message);
    const c = createGuard({ limitUsd: 10, rates, price, most: () => null }); c.begin('a', ['a']); let y = null; try { c.open(call); } catch (q) { y = q; } ok(y && y.scope === 'round', 'no longest answer known: no call');
  }
  for (const m of ['b', 'unpriced']) { let x = null; try { g.open({ ...call, model: m }); } catch (y) { x = y; } ok(x && x.code === 'ROUND_LIMIT', `not made: ${m === 'b' ? 'a model that is not part of this step' : 'a model without a price'}`); }
  const p = createGuard({ limitUsd: 5, perModelUsd: 0.5, rates, price }); p.begin('a', ['a']); p.open(call).close({ usd: 0.3 });
  let y = null; try { p.open(call); } catch (z) { y = z; } ok(y && y.scope === 'model', 'one model cannot use up the round');
  for (const bad of [10.01, 0, -1, NaN, Infinity]) { let x = null; try { createGuard({ limitUsd: bad, rates, price }); } catch (z) { x = z; } ok(!!x, `a limit of ${bad} is refused`); }
  ok(ROUND_MAX_USD === 10, 'the owner\'s limit is $10');
}

console.log('judging without AI');
ok(ARTICLES.every((a) => factsKept(a.facts, [articleText(a)]).every(Boolean)), 'every fact stands in its article');
ok(!factsKept([{ figure: '30', keys: ['Helm'] }], ['Helm paid 130 crowns, then 30.5']).some(Boolean) && factsKept([{ figure: '2,400', keys: ['cycle'] }], ['| Cycles | 2400 |'])[0], 'a figure is that figure, not a part of another; 2400 is 2,400');
{ const q = questions(); ok(answerRight(q[0], `It opened in ${q[0].want}.`, [q[0].page]) && !answerRight(q[0], `It opened in ${q[0].want}.`, []) && !answerRight(q[0], 'It opened in 1777.', [q[0].page]) && answerRight(q[16], 'Your notes do not mention it.', []) && !answerRight(q[16], 'It opened in 1900.', []), 'right = the figure and its page; "not there" where it is not'); }

// ── Fixed replies ──
const GOOD = 'upstage/solar-pro4', BAD = 'z-ai/glm-5.3-flash';
const net = { mode: '', paid: [], usage: { prompt_tokens: 9000, completion_tokens: 800 }, drop: false };
const real = globalThis.fetch;
const json = (s, o) => new Response(J(o), { status: s, headers: { 'content-type': 'application/json' } });
const rec = (id, i, o) => ({ id, canonical_slug: id + '-v1', name: id, created: Math.floor(Date.now() / 1000) - 86400, context_length: 500000, architecture: { input_modalities: ['text'], output_modalities: ['text'] }, pricing: { prompt: i, completion: o }, top_provider: { context_length: 500000, max_completion_tokens: 131072 }, supported_parameters: ['max_tokens', 'response_format', 'temperature'] });
const host = (id, i, o) => ({ model_id: id, pricing: { prompt: i, completion: o }, context_length: 500000, max_completion_tokens: 131072, supported_parameters: ['max_tokens', 'response_format'], status: 0, service_tier: null });
const LIST = [[GOOD, '0.00000015', '0.0000006'], [BAD, '0.000000075', '0.00000025']];
const wiki = wikiPages();
function reply(body) {
  const text = body.messages.map((m) => (typeof m.content === 'string' ? m.content : m.content.map((x) => x.text).join(''))).join('\n');
  if (body.model === BAD && body.response_format) return 'I would plan these pages: ...';
  if (!body.response_format) { const q = questions().find((x) => text.includes(x.q)); return q && q.want ? `It is ${q.want} [source: ${q.page}].` : 'Your notes do not say.'; }
  if (/"open"/.test(text) && /"by"/.test(text)) { const q = questions().find((x) => text.includes(x.q)); const p = q && wiki.find((w) => q.page && q.page.endsWith('/' + w.slug + '.md')); const id = p && new RegExp('(\\d+)[^\\n]{0,12}' + p.title).exec(text); return J({ open: id ? [{ id: Number(id[1]), why: 'x' }] : [], by: 'relevance' }); }
  const a = ARTICLES.find((x) => text.includes(x.title)) || ARTICLES[2];
  const page = { path: 'entities/' + a.title.toLowerCase().replace(/ /g, '-') + '.md', content: `# ${a.title}\n\n## Key Facts\n${a.facts.map((f) => `- ${f.keys[0]}: ${f.figure}`).join('\n')}\n` };
  const sum = /summaries\/[\w-]+\.md/.exec(text); const summary = { path: sum ? sum[0] : 'summaries/x.md', content: `# ${a.title}\n\n**Source:** x\n\n## Key Takeaways\n- one\n` };
  return J({ title: a.title, pages: [page, summary].map((p) => ({ ...p, summary: 'x', type: 'entity' })), index: '' });
}
const fetchImpl = async (url, init) => {
  const u = String(url);
  if (!u.startsWith('https://openrouter.ai/')) return real(url, init);
  if (u.endsWith('/models')) return json(200, { data: LIST.map((x) => rec(...x)) });
  if (u.endsWith('/zdr')) return json(200, { data: LIST.map((x) => host(...x)) });
  const body = JSON.parse(init.body);
  net.paid.push(body.model);
  if ((net.mute || []).includes(body.model) && (net.muteFrom || 0) < net.paid.filter((x) => x === body.model).length) return json(200, { id: 'x', model: body.model, choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: reply(body) } }], usage: { prompt_tokens: 0, completion_tokens: 0 } });
  if (net.drop) throw new TypeError('fetch failed');
  if (net.mode === 'limited' && net.paid.length > 3) return json(429, { error: { message: 'slow down', code: 429 } });
  if (net.mode === 'one' && net.paid.length > 9 && !body.response_format) return json(400, { error: { message: 'host down', code: 400 } });
  return json(200, { id: 'x', model: body.model, choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: reply(body) } }], usage: net.usage });
};
globalThis.fetch = fetchImpl;
const said = [];
let ledgers = 0;
const round = (o) => { net.paid = []; said.length = 0; return testRound({ keys: { openrouterApiKey: 'fixture-openrouter-key' }, models: [{ id: GOOD }, { id: BAD }, { id: 'claude-haiku-5-5' }], limitUsd: 10, perModelUsd: 5, run: true, spacingMs: 0, out: path.join(TMP, 'r.json'), ledger: path.join(TMP, 'l' + (++ledgers) + '.jsonl'), say: (x) => said.push(x), ...o }); };
const quiet = console.error; console.error = () => {}; const w = console.warn; console.warn = () => {};

console.log('§4 the plan sends nothing');
{ const r = await round({ run: false }); ok(net.paid.length === 0 && r.expected > 0 && /Nothing was sent/.test(said.join('\n')) && /claude-haiku-5-5 +LEFT OUT/.test(said.join('\n')), '★ without --run: a price and no call; a model without a key is named', said.join('\n')); }

console.log('§2 a whole round');
writeFileSync(path.join(TMP, 'r.json'), J({ version: 1, rounds: { old: { date: '2026-01-01' } }, models: { [GOOD]: { version: 'old', build: { round: 'old', facts: 5 } } } }));
{
  const r = await round({});
  const t = JSON.parse(readFileSync(path.join(TMP, 'r.json'), 'utf8')); const g = t.models[GOOD]; const b = t.models[BAD];
  ok(g.version === GOOD + '-v1' && g.build.passed === true && g.build.plans === 9 && g.build.facts === 100 && t.rounds[g.build.round].date === new Date().toISOString().slice(0, 10), '★ a pass: date, exact version, nine plans, the facts that arrived', J(g));
  ok(g.ask.questions === 20 && g.ask.right >= 18 && g.ask.honest === 4, 'and the twenty questions', J(g.ask));
  ok(t.rounds[g.build.round].compares === false && g.ask.word === undefined, '★ a round that does not tell models apart says so, and gives no word');
  {
    const f = path.join(TMP, 'h.json'); const hard = { version: 'm', build: { round: 'hard', facts: 88 } };
    writeFileSync(f, J({ version: 1, rounds: { hard: { date: '2026-11-07' } }, models: { m: hard } }));
    const R = (id, facts, right, ok2 = 9) => ({ id, version: id, plan: { ok: ok2, of: 9 }, ...(ok2 === 9 ? { articles: { facts, seconds: 9 } } : {}), ask: { questions: 20, right, honest: 4, seconds: 2 } });
    let w2 = writeResults(f, [R('m', 100, 20), R('n', 98, 20), { id: 'none', version: 'none' }], '2026-12-23');
    ok(w2.models.m.build.facts === 88 && w2.models.n.build.passed && !w2.models.none, '★ an easy round never replaces a harder result, and a model without a finished part gets no entry', J(w2.models));
    w2 = writeResults(f, [R('m', 0, 20, 5), R('n', 98, 20)], '2026-12-23');
    ok(w2.models.m.build.failed, 'but a failure counts', J(w2.models.m));
    w2 = writeResults(f, [R('p', 10, 12), R('n', 98, 20)], '2026-12-24');
    ok(w2.rounds['ask-2026-12-24'].compares && w2.models.n.ask.word === 'Most right answers' && w2.models.p.build.failed === 'kept only 10 of 100 facts', 'a round that tells them apart gives the word; hardly any facts is no pass', J(w2.models));
  }
  {
    const f = path.join(TMP, 'norank.json'); writeFileSync(f, J({ version: 1, rounds: { hard: { date: '2026-11-07' } }, models: { m: { version: 'm', build: { round: 'hard', facts: 39 } } } }));
    const R = (id, facts, right) => ({ id, version: id, plan: { ok: 9, of: 9 }, articles: { facts, seconds: 9 }, ask: { questions: 20, right, honest: 4, seconds: 2 } });
    const t3 = writeResults(f, [R('m', 76, 20), R('n', 96, 12)], '2026-12-23', { ranks: ROUND_RANKS });
    ok(ROUND_RANKS === false && Object.keys(t3.rounds).filter((x) => /2026-12-23/.test(x)).every((x) => t3.rounds[x].compares === false) && t3.models.m.build.facts === 39 && t3.models.m.ask.word === undefined, '★ this round ranks nobody, also when its figures differ: no word, and the harder test stays', J(t3));
  }
  {
    const f = path.join(TMP, 'through.json'); const mine = { version: 'claude-x', build: { round: 'hard', facts: 88 } };
    writeFileSync(f, J({ version: 1, rounds: { hard: { date: '2026-11-07' } }, models: { 'claude-x': mine } }));
    const t4 = writeResults(f, [{ id: 'claude-x', through: 'anthropic/claude-x', version: 'anthropic/claude-x-2026', plan: { ok: 9, of: 9 }, articles: { facts: 100, seconds: 9 }, ask: { questions: 20, right: 20, honest: 4, seconds: 2 } }], '2026-12-23');
    ok(J(t4.models['claude-x']) === J(mine) && t4.models['anthropic/claude-x'].build.passed && t4.models['anthropic/claude-x'].version === 'anthropic/claude-x-2026', '★ measured through OpenRouter: a result of that name; the maker\'s own entry stays as it was', J(t4.models));
  }
  ok(g.earlier && g.earlier[0].build.facts === 5 && t.rounds.old, 'what was there before is kept');
  ok(b.build.failed === '9 of 9 test plans could not be used' && b.build.passed === undefined, '★ replies the app cannot use: failed, and no article is paid for', J(b));
  ok(r.guard.spent > 0 && r.guard.spent < 1 && Math.abs(r.guard.reserved) < 1e-9 && r.guard.calls === net.paid.length, 'every call is in the ledger', J([r.guard, net.paid.length]));
  const lines = readFileSync(path.join(TMP, 'l' + ledgers + '.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  const at = (k) => lines.filter((l) => l.k === k);
  ok(at('open').length === net.paid.length && at('close').length === net.paid.length && at('close').every((l) => l.counted === 'real usage'), 'and on the disk: a line before it and one after it, with its real usage');
  ok(!JSON.stringify(lines).includes('fixture-openrouter-key'), 'no key in the ledger');
}
console.log('§3 the hard stop');
{
  net.usage = { prompt_tokens: 9000, completion_tokens: 130_000 }; // a model that thinks at length, up to its published most: about $0.08 a call
  const r = await round({ limitUsd: 1, perModelUsd: 1 });
  ok(r.guard.spent <= 1 && r.stopped && /STOPPED: Stopped before a call that could pass \$1/.test(said.join('\n')), '★ stops before the limit and says so', J([r.guard, said.slice(-2)]));
  net.drop = true;
  const d = await round({ limitUsd: 0.5, perModelUsd: 0.5 });
  ok(d.guard.spent <= 0.5 && d.guard.spent > 0.1, '★ lines that break after sending are counted at their dearest, and still end before it', J(d.guard));
  net.drop = false;
  let e = null; try { await round({ limitUsd: 10.5 }); } catch (x) { e = x; }
  ok(e && /at most \$10/.test(e.message) && net.paid.length === 0, '★ more than $10 is refused, nothing sent', e && e.message);
}
console.log('§3b not measured is not failed');
{
  net.usage = { prompt_tokens: 9000, completion_tokens: 800 };
  const only = [{ id: GOOD }]; const file = path.join(TMP, 'f4.json');
  writeFileSync(file, J({ version: 1, rounds: {}, models: {} }));
  const sleepy = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => sleepy(f, Math.min(ms, 5), ...a);
  net.mode = 'limited'; const r = await round({ models: only, out: file }); net.mode = ''; globalThis.setTimeout = sleepy;
  const t = JSON.parse(readFileSync(file, 'utf8')).models[GOOD] || {};
  ok(!t.build && !t.ask && /plan: not finished, not measured: 3 of 9 replies came back/.test(said.join('\n')), '★ three good plans, then rate limits: no result, never "6 of 9 could not be used"', J([t, said, r.guard]));
  net.mode = 'one'; await round({ models: only, out: file }); net.mode = '';
  const u = JSON.parse(readFileSync(file, 'utf8')).models[GOOD];
  ok(u.build.passed === true && !u.ask && /ask: not finished/.test(said.join('\n')), '★ questions whose replies never came: the building result stays, Ask has none', J([u, said]));
}
console.log('§3c a reply that does not say what it used');
{
  const file = path.join(TMP, 'mute.json'); const fresh = () => writeFileSync(file, J({ version: 1, rounds: {}, models: {} }));
  const read = () => JSON.parse(readFileSync(file, 'utf8')).models; const led = path.join(TMP, 'mute.jsonl');
  const two = [{ id: BAD }, { id: GOOD }];
  fresh(); net.mute = [BAD]; const r = await round({ models: two, inOrder: true, out: file, ledger: led });
  ok(net.paid.filter((x) => x === BAD).length === 1 && !read()[BAD] && read()[GOOD].build.passed && read()[GOOD].ask && !r.stopped, '★ one call, that model has no result, the next one is tested whole', J([net.paid.length, read(), said]));
  const lines = readFileSync(led, 'utf8').split('\n').filter(Boolean).map(JSON.parse); const o1 = lines.find((x) => x.k === 'open'); const c1 = lines.find((x) => x.k === 'close');
  ok(c1.usd === o1.worst && c1.usd > 0.01 && r.guard.spent > c1.usd, '★ counted at its full reservation', J([o1, c1]));
  net.mute = []; const again = await round({ models: two, inOrder: true, out: file, ledger: led });
  ok(net.paid.length === 0 && !read()[BAD] && Math.abs(again.guard.spent - r.guard.spent) < 1e-9, '★ and after a restart it is not asked again', J([net.paid.length, said]));
  fresh(); await round({ models: [{ id: GOOD }], out: file }); const whole = net.paid.length;
  fresh(); net.mute = [GOOD]; net.muteFrom = whole - 1; const last = await round({ models: [{ id: GOOD }], out: file });
  ok(net.paid.length === whole && !read()[GOOD] && last.results.length === 0, '★ also when it is the very last reply: finished parts give no result either', J([net.paid.length, whole, said]));
  fresh(); net.muteFrom = 0; net.mute = [BAD, GOOD]; const s = await round({ models: [...two, { id: 'claude-haiku-5-5', or: GOOD }], inOrder: true, out: file });
  ok(net.paid.length === 2 && /two models one after the other/.test(s.stopped) && Object.keys(read()).length === 0, '★ two such models in a row end the round, a third is not asked', J([net.paid, said]));
  net.mute = []; net.muteFrom = 0;
}
console.log('§5 a crash and a restart');
{
  // A process that dies between sending and the reply: the real thing, killed.
  const file = path.join(TMP, 'crash.jsonl');
  const child = (limit) => spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { createGuard } from ${J(new URL('./model-round/guard.mjs', import.meta.url).href)};
    const g = createGuard({ limitUsd: ${limit}, rates: () => ({ input: 1, output: 10 }), price: (m, u) => u.usd, ledger: ${J(file)} });
    g.begin('a', ['a']);
    try { g.open({ model: 'a', promptBytes: 78000, maxTokens: 30000 }); } catch (e) { console.log(e.message); process.exit(3); }
    console.log('SENT'); process.kill(process.pid, 'SIGKILL');`], { encoding: 'utf8' });
  const a = child(1); const b = child(1); const c = child(1); const d = child(1);
  ok(a.signal === 'SIGKILL' && b.signal === 'SIGKILL' && /SENT/.test(a.stdout + b.stdout), 'two starts died in the middle of a call', J([a.status, a.stderr]));
  ok(c.status === 3 && d.status === 3 && /^Stopped before a call that could pass \$1: \$0\.8000 spent/.test(c.stdout), '★ the third start begins with $0.80, not with zero, and sends nothing', c.stdout + c.stderr);
  ok(Math.abs(readLedger(file).spent - 0.8) < 1e-9, 'a call without its second line counts at its dearest');
  appendFileSync(file, '{"at":"2026-12-23T20:00:00Z","for":"a","k":"open","n":3,"mo');
  const G = (f) => createGuard({ limitUsd: 5, rates: () => ({ input: 1, output: 10 }), price: (m, u) => u.usd, ledger: f });
  let g = G(file); ok(Math.abs(g.before - 0.8) < 1e-9, 'half a last line: that call was not sent yet');
  let e = null; try { G(file); } catch (x) { e = x; } ok(e && /already running/.test(e.message), '★ two rounds at once: the second sends nothing');
  g.begin('a', ['a']); g.open({ model: 'a', promptBytes: 78000, maxTokens: 30000 }).close({ usd: 0.1 }); g.end();
  g = G(file); ok(Math.abs(g.before - 0.9) < 1e-9 && !existsSync(file + '.lock.x'), 'after it the ledger reads on', g.before); g.end();
  ok(!existsSync(file + '.lock'), 'the lock goes with the round');
  const zero = path.join(TMP, 'zero.jsonl'); g = G(zero); g.begin('a', ['a']); g.open({ model: 'a', promptBytes: 78000, maxTokens: 30000 }).close({ usd: 0 }); g.end();
  ok(Math.abs(readLedger(zero).spent - 0.4) < 1e-9, 'a reply that says it used nothing is not believed');
  writeFileSync(file, readFileSync(file, 'utf8').replace('"k":"open"', '"k":"op'));
  e = null; try { G(file); } catch (x) { e = x; } ok(e && /damaged \(line 1 /.test(e.message) && !existsSync(file + '.lock'), '★ a damaged ledger: nobody knows what was spent, nothing is sent', e && e.message);

  // The whole round, stopped by its own limit and started again on the same ledger.
  net.usage = { prompt_tokens: 9000, completion_tokens: 800 };
  const led = path.join(TMP, 'again.jsonl');
  const one = await round({ ledger: led }); const paid1 = net.paid.length;
  const two = await round({ ledger: led });
  ok(paid1 > 20 && net.paid.length === 0 && Math.abs(two.guard.spent - one.guard.spent) < 1e-9 && two.results.length === one.results.length && /finished before/.test(said.join('\n')), '★ started again after the end: nothing is paid twice, the money goes on from the file', J([paid1, net.paid.length, one.guard.spent, two.guard.spent]));
  appendFileSync(led, J({ k: 'open', n: 9999, for: 'x', model: 'x', worst: 9.4 }) + '\n');
  const three = await round({ ledger: led, models: [{ id: BAD.replace('z-ai/glm-5.3-flash', 'upstage/solar-pro4') }, { id: BAD, x: 1 }], fresh: true });
  ok(net.paid.length === 0 && three.guard.spent > 9.4, '★ a ledger that is nearly full: no further call', J(three.guard));
}
{
  // Two starts at the same moment, both see a lock whose process is gone.
  const led = path.join(TMP, 'race.jsonl');
  const dead = spawnSync(process.execPath, ['-e', '']).pid;
  const src = `import { createGuard, LEDGER_DIR } from ${J(new URL('./model-round/guard.mjs', import.meta.url).href)};
    const at = Number(process.argv[1]); while (Date.now() < at);
    try { const g = createGuard({ limitUsd: 10, rates: () => ({ input: 1, output: 10 }), price: (m, u) => u.usd, ledger: ${J(led)} }); console.log('HAS'); setTimeout(() => {}, 400); } catch (e) { console.log('NO ' + e.message); }`;
  let twice = 0; let none = 0;
  for (let i = 0; i < 12; i++) {
    writeFileSync(led + '.lock', String(dead)); rmSync(led + '.lock.take', { force: true });
    const at = Date.now() + 350;
    const outs = await Promise.all([0, 1, 2].map(() => new Promise((res) => { const c = spawn(process.execPath, ['--input-type=module', '-e', src, String(at)]); let o = ''; c.stdout.on('data', (d) => { o += d; }); c.on('close', () => res(o)); })));
    const has = outs.filter((o) => /HAS/.test(o)).length; if (has > 1) twice++; if (has === 0) none++;
  }
  ok(twice === 0 && none === 0, '★ three starts at once over a dead lock, twelve times: exactly one runs', J([twice, none]));
  writeFileSync(led + '.lock', String(dead)); let e = null;
  try { createGuard({ limitUsd: 10, rates: () => ({ input: 1, output: 10 }), price: (m, u) => u.usd, ledger: led, afterLook: () => writeFileSync(led + '.lock', String(process.ppid)) }); } catch (x) { e = x; }
  ok(e && /already running/.test(e.message) && readFileSync(led + '.lock', 'utf8') === String(process.ppid), '★ another start took it between the look and the taking: it keeps it', e && e.message);
  const home = spawnSync(process.execPath, ['--input-type=module', '-e', `import { LEDGER_DIR } from ${J(new URL('./model-round/guard.mjs', import.meta.url).href)}; console.log(LEDGER_DIR);`], { encoding: 'utf8', env: { ...process.env, HOME: '/nowhere' } }).stdout.trim();
  ok(home === path.join(os.userInfo().homedir, '.curator-model-round'), '★ another HOME is not another ledger', home);
}
console.error = quiet; console.warn = w; globalThis.fetch = real;
console.log(`\ntest-model-round: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
