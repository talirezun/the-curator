#!/usr/bin/env node
/**
 * test-model-chooser.js — OFFLINE (v4.24.0). The one list of models as it is drawn, and "Try once".
 *   §1 a price stands on every line that can be chosen; an untested model has no way to build
 *   §2 "More models": a short list first, a search, what is not offered only by its name, with the reason
 *   §3 the test on one's own wiki: nothing starts without the press that carries the price
 *   §4 "Try once" through the REAL chat route: the same place in the conversation, nothing saved
 *   §5 Settings' two lines: gone, no longer fits, a rise, the suggestion, a test that runs
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { startHarness } from './test-helpers/pinned-harness.mjs';
import * as C from '../src/public/next/shared/model-chooser.js';
import * as T from '../src/public/next/shared/model-test.js';
import * as M from '../src/public/next/views/settings/models-card.js';
import * as O from '../src/public/next/views/chat/try-once.js';
import * as K from '../src/public/next/shared/ask-model.js';

let pass = 0, fail = 0;
const ok = (c, name, detail) => { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 800) : ''}`); };
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const r = (id, o = {}) => ({ provider: id.includes('/') ? 'openrouter' : 'gemini', id, label: id.toUpperCase(), by: 'Maker', maker: 'Maker', state: 'tested', usd: 0.03, price: 'up to 3 ¢', note: '', word: '', rise: null, ...o });
const picks = [r('one', { word: 'Most complete', rise: { text: 'Google doubles its price on 1 January: up to 6 ¢' } }), r('two')];
const more = Array.from({ length: 30 }, (_, i) => r('x/m' + String(i).padStart(2, '0'), { state: 'not-tested', usd: 0.01 + i / 1000, price: 'up to ' + (2 + i) + ' ¢' }));
const hidden = [{ provider: 'openrouter', id: 'x/bad', label: 'Badger', by: 'Maker, through OpenRouter', why: 'wrote broken pages in 9 of 9 tests' }];
const data = (job, o = {}) => ({ [job]: { line: { ...picks[0] }, picks, more, hidden, count: 32, testable: job === 'build' ? 30 : 0, round: null, ...o } });
const s = (job, o = {}) => ({ job, q: '', sort: 'price', tested: false, all: false, canTry: job === 'ask', ...o });
const rowsOf = (h) => h.split('<li class="mdl-item').slice(1);

console.log('§1 a price on every line');
{
  const h = C.firstSightHtml(data('ask'), s('ask'));
  ok(rowsOf(h).length === 2 && rowsOf(h).every((x) => !/data-mdl-use/.test(x) || /up to \d+ ¢/.test(x)), '★ every line one can press carries its price');
  ok((h.match(/aria-checked="true"/g) || []).length === 1 && /data-mdl-use="gemini\|one"/.test(h), 'one is chosen, and it is the one in use');
  ok(/doubles its price on 1 January/.test(h) && !/<details/.test(h), 'the rise stands open');
  ok((h.match(/data-mdl-try/g) || []).length === 1, '"Try once" on the others, never on the one in use');
  const b = C.modelRowHtml(r('x/new', { state: 'not-tested', testPrice: 'about 3 ¢' }), { job: 'build', more: true });
  ok(!/data-mdl-use/.test(b) && /data-mdl-test="openrouter\|x\/new"/.test(b) && /Test · about 3 ¢/.test(b), '★ an untested model: no way to choose it for building, only its test, with the price on it');
  ok(/data-mdl-use/.test(C.modelRowHtml(r('x/new', { state: 'not-tested' }), { job: 'ask', more: true })), 'for Ask it may be chosen, and says "Not tested"');
  const away = C.firstSightHtml(data('ask', { line: r('three', { note: 'answers not compared yet' }) }), s('ask'));
  ok(rowsOf(away).length === 3 && /THREE/.test(rowsOf(away)[0]), 'the one in use always stands in the list');
  ok(!/<img/.test(C.modelRowHtml(r('x', { label: '<img src=x>', by: '<b>', note: '"><script>' }), { job: 'ask' })), 'names from OpenRouter\'s list are text');
}

console.log('§1b a choice that did not count is said');
{
  const real = globalThis.fetch; let sent = null; let answer = null;
  globalThis.fetch = async (u, i) => { sent = [String(u), JSON.parse(i.body)]; return { ok: answer.status < 400, status: answer.status, json: async () => answer.body }; };
  const tryIt = async (a, auto) => { answer = a; try { await C.saveBuildModel({ provider: 'gemini', id: 'one' }, auto); return ''; } catch (e) { return e.message; } };
  ok(await tryIt({ status: 200, body: { ok: true, inert: false } }) === '' && sent[0] === '/api/config/api-keys/build-model' && sent[1].provider === 'gemini' && sent[1].model === 'one', 'provider and model go together');
  ok(/^Saved, but it does not build yet/.test(await tryIt({ status: 200, body: { ok: true, inert: true, effectiveModel: 'other' } })), '★ saved and not in force: never "builds your wiki"');
  ok(await tryIt({ status: 409, body: { error: 'A source is being added.' } }) === 'A source is being added.' && await tryIt({ status: 400, body: { error: 'no' } }) === 'no', '★ a refusal is said in the server\'s words');
  ok(/Nothing was changed/.test(await tryIt({ status: 500, body: null })), 'an answer that cannot be read is no success');
  ok(await tryIt({ status: 200, body: { ok: true } }, true) === '' && sent[0] === '/api/config/api-keys/model' && sent[1].model === null, 'back to the app\'s choice clears the pick');
  globalThis.fetch = real;
  const d = data('ask', { auto: { label: 'Lite', price: 'up to 3 ¢' } });
  ok(/Use the model that builds your wiki: Lite, up to 3 ¢ an answer/.test(text(C.firstSightHtml(d, s('ask')))) && !/Use the model that builds/.test(text(C.firstSightHtml(d, s('ask', { again: true })))), 'its press carries the price; not in "Ask again"');
  ok(/The same model does Save to wiki, Wiki health/.test(text(C.firstSightHtml(data('build'), s('build')))), 'the list for building says what else runs on it');
  ok(/It cost at least \$/.test(T.spentWords({ record: { spendUsd: 0.031, spendIsLowerBound: true, spendComplete: true } })) && T.spentWords({ record: { spendUsd: null } }) === '' && T.spentWords({}) === '', 'a test says what it cost, or nothing');
  ok(/none of its models has passed a test/.test(M.modelLineHtml('build', null, ['openrouter'])) && /Add a key below/.test(M.modelLineHtml('build', null, [])), 'a key without a model that may build is not "add a key"');
}

console.log('§2 more models');
{
  const h = C.moreHtml(data('ask'), s('ask'));
  ok(rowsOf(h).length === C.FIRST_ROWS && /All 32/.test(h), '★ a short list, and "All 32"');
  ok(!/Badger/.test(h), 'what is not offered is not in it');
  const q = C.moreHtml(data('ask'), s('ask', { q: 'badg' }));
  ok(/Badger/.test(q) && /Not offered/.test(q) && /broken pages in 9 of 9/.test(q) && !/data-mdl-(use|try|test)/.test(q), '★ its name finds it, with the reason and nothing to press', text(q));
  ok(rowsOf(C.moreHtml(data('ask'), s('ask', { q: 'm07' }))).length === 1 && /No model with this name/.test(C.moreHtml(data('ask'), s('ask', { q: 'zzzz' }))), 'a search finds one, or says there is none');
  ok(rowsOf(C.moreHtml(data('ask'), s('ask', { tested: true }))).length === 2, '"Tested by us"');
  const first = (h2) => /<span class="mdl-name">([^<]+?) </.exec(h2)[1];
  ok(first(h) === 'X/M00' && first(C.moreHtml(data('ask'), s('ask', { sort: 'name' }))) === 'ONE', 'cheapest first, or by name');
  ok(/Free models are not in this list/.test(h), 'free models: why they are missing');
}

console.log('§3 the test on one\'s own wiki');
{
  const row = r('x/new', { state: 'not-tested', label: 'New' });
  const ask = T.testPanelHtml({ row, phase: 'ask', of: 9, runs: [], price: 'about 3 ¢' });
  ok(/data-mt-go/.test(ask) && /Test · about 3 ¢/.test(ask) && /Nothing is written to your wiki/.test(ask), '★ the press that spends carries the price', text(ask));
  const good = { outcome: 'COMPLETED', usable: true }, bad = { outcome: 'COMPLETED', usable: false };
  ok(/Use New for building/.test(T.testPanelHtml({ row, phase: 'passed', of: 9, runs: Array(9).fill(good) })), 'passed: may be used');
  const f = T.testPanelHtml({ row, phase: 'failed', of: 9, runs: [good, bad, ...Array(7).fill(good)], record: {} });
  ok(/1 of 9 replies could not be used/.test(f) && !/data-mt-use/.test(f), '★ not passed: the reason, and no way to use it', text(f));
  const calls = []; const real = globalThis.fetch;
  globalThis.fetch = async (u, i) => { calls.push([String(u), (i && i.method) || 'GET']); if (/estimate/.test(u)) return new Response(JSON.stringify({ ok: true, runs: 9, domain: 'd', priceWords: 'about 3 ¢', time: {} })); return new Response('event: run\ndata: {"type":"run","run":1,"of":9,"outcome":"COMPLETED","usable":true}\n\nevent: stored\ndata: {"type":"stored","record":{},"qualifies":false}\n\n'); };
  await T.prepareModelTest(row);
  ok(calls.length === 1 && calls[0][1] === 'GET' && T.modelTest().phase === 'ask', '★ opening it reads the price and starts nothing', JSON.stringify(calls));
  await T.startModelTest();
  ok(calls.length === 2 && calls[1][1] === 'POST' && T.modelTest().phase === 'failed' && T.modelTest().runs.length === 1, 'the press starts it; the server decides whether it passed');
  await T.startModelTest();
  ok(calls.length === 2, 'a second press on a finished test starts nothing');
  globalThis.fetch = real; T.clearModelTest();
}

console.log('§4 Try once');
{
  const H = await startHarness();
  const D = 'big'; const W = path.join(H.DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
  mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: Big\n'); writeFileSync(path.join(W, 'index.md'), '# Big\n');
  writeFileSync(path.join(W, 'concepts', 'kiln.md'), '# Kiln\n\nA kiln fires clay.\n');
  H.answer = 'Kilns fire clay [source: concepts/kiln.md].';
  await H.post(`/chat/${D}`, { message: 'Is clay old?' }).then((x) => { H.conv = x.json.conversationId; });
  await H.post(`/chat/${D}`, { message: 'What does a kiln do?', conversationId: H.conv });
  const file = path.join(H.DOM, D, 'conversations', H.conv + '.json');
  const before = readFileSync(file, 'utf8');
  H.calls.length = 0; H.answer = 'It fires clay.';
  const t = await H.post(`/chat/${D}`, { message: 'What does a kiln do?', conversationId: H.conv, tryOnce: true, provider: 'anthropic', model: 'claude-haiku-5-5' });
  ok(t.status === 200 && t.json.answer === 'It fires clay.' && t.json.model === 'claude-haiku-5-5' && t.json.triedOnce === true && t.json.persisted === false, 'the other model answers', JSON.stringify(t.json).slice(0, 300));
  ok(readFileSync(file, 'utf8') === before, '★ the conversation on disk is byte for byte what it was');
  const p = H.calls[0].prompt;
  ok(p.includes('Is clay old?') && !p.includes('Kilns fire clay [source: concepts/kiln.md].\n\nUser: What does a kiln do?') && (p.match(/What does a kiln do\?/g) || []).length === 1, '★ it sees the conversation before the question, not the first model\'s answer to it', p.slice(-700));
  const thread = [{ role: 'user', content: 'Q1' }, { role: 'assistant', content: 'A1', priced: { costUsd: 0.021 }, elapsedMs: 9000 }];
  ok(O.lastAnswered(thread).question === 'Q1' && O.lastAnswered([{ role: 'user', content: 'Q' }, { role: 'assistant', content: '', error: 'x' }]) === null && O.lastAnswered([]) === null, 'which question is asked again');
  const trial = { question: 'Q1', mine: { label: 'Flash', message: thread[1] }, row: { label: 'Haiku' }, phase: 'done', reply: { content: 'B', priced: { costUsd: 0.004 }, elapsedMs: 6000 } };
  const h = O.trialHtml(trial, (m) => '<p>' + m.content + '</p>');
  ok(/2\.1 ¢ · 9 s/.test(h) && /0\.4 ¢ · 6 s/.test(h) && /Your setting is still Flash/.test(h) && /Keep Flash/.test(h) && /Use Haiku for Ask/.test(h), '★ side by side: what each cost and took, and the setting has not changed', text(h));
  { const o = text(O.trialHtml({ ...trial, setting: 'Other' }, () => '')); ok(/answered before/.test(o) && !/ your setting /.test(o) && /Your setting is still Other/.test(o) && /Keep Other/.test(o), 'an answer of an earlier setting is not called "your setting"', o); }
  ok(!/data-try-use/.test(O.trialHtml({ ...trial, phase: 'waiting', reply: null }, () => '')) && /Stop/.test(O.trialHtml({ ...trial, phase: 'waiting' }, () => '')), 'while it answers: Stop, and nothing to take over');
  ok(/for up to 3 ¢ more/.test(O.tryNextHtml({ label: 'Haiku', usd: 0.03 }, 'Flash')), 'no question yet: the price of the second answer is said before');
  H.close();
}

console.log('§5 the two lines in Settings');
{
  const line = (o) => ({ ...r('one', { word: 'Keeps the most facts' }), ...o });
  const card = (o) => text(M.modelsCardHtml({ data: { build: { line: line(o.build || {}), suggestion: o.suggestion || null }, ask: { line: line(o.ask || {}) } } }));
  ok(/Building your wiki ONE · Maker · keeps the most facts up to 3 ¢ an article Change Answering in Ask/.test(card({})), 'which model, its word, one price, Change', card({}));
  ok(/ONE is gone\. x \W*Answering/.test(card({ build: { gone: true, price: '–', notice: { kind: 'gone', title: 'ONE is gone.', text: ' x' } } })) || /ONE is gone/.test(card({ build: { gone: true, price: '–', notice: { kind: 'gone', title: 'ONE is gone.', text: ' x' } } })), 'gone: said on the line');
  ok(/up to 6 ¢, it was 3 ¢/.test(card({ ask: { rise: { text: 'Since 1 January Google charges double: up to 6 ¢, it was 3 ¢' } } })), 'a rise');
  ok(/Use Haiku/.test(card({ suggestion: { provider: 'a', id: 'b', label: 'Haiku', text: 'Better.' } })), 'a suggestion has its press; nothing is moved');
  T.__testing.set({ row: { label: 'New' }, phase: 'running', of: 9, runs: [{ outcome: 'COMPLETED', usable: true }] });
  ok(/Testing New · 1 of 9/.test(card({})), 'a test that runs is seen after the list is closed');
  T.__testing.set(null);
}
{
  const store = new Map(); const st = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  ok(K.readAskModel(st) === null, 'no pick: null');
  store.set(K.LS_ASK_MODEL, 'claude-haiku-5-5'); store.set(K.LS_ASK_PROVIDER, 'openrouter');
  ok(K.readAskModel(st).provider === 'anthropic', 'a provider left over from another pick is not believed');
  K.writeAskModel({ provider: 'openrouter', id: 'a/b' }, st);
  ok(JSON.stringify(K.readAskModel(st)) === '{"provider":"openrouter","id":"a/b"}', 'written and read by one place');
}
console.log(`\ntest-model-chooser: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
