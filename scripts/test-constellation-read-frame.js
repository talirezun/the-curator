#!/usr/bin/env node
/**
 * test-constellation-read-frame.js — the map beside Ask (Constellation, CN-7,
 * 2026-12-05): chat's additive SSE `read` frame (T3).
 *
 *   §1 ON THE SSE PATH: exactly ONE `read` frame, `{type, domain, pages}` and
 *      nothing else, before the first content frame; its pages are EXACTLY the
 *      pages in the prompt the model received (the `--- FILE: … ---` blocks, in
 *      order) — the same selectRelevantPages result, no second retrieval.
 *   §2 MONEY: one provider call per answer, map open (stream) or closed (JSON);
 *      the request the model receives is byte-identical on both paths.
 *   §3 THE JSON PATH is unchanged: no read frame, no `read`/`pages` field, the
 *      same result keys as the `done` frame.
 *   §4 ORDER, at the brain: sendMessage calls onRead BEFORE the provider is
 *      called; a throwing onRead does not break the turn; no callback, no change.
 *
 * The REAL sendMessage, router, llm.js; only the provider SDK is faked (llm.js's
 * __setAnthropicClientFactory seam, as test-chat-streaming.js). No network.
 */
import express from 'express';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'cst-read-')));
const UD = path.join(TMP, 'ud');
const DOM = path.join(TMP, 'domains');
for (const d of [UD, DOM, path.join(TMP, 'home')]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.HOME = path.join(TMP, 'home');
process.env.CURATOR_NO_OPEN = '1';
delete process.env.LLM_MODEL; delete process.env.GEMINI_API_KEY; delete process.env.ANTHROPIC_API_KEY; delete process.env.OPENROUTER_API_KEY;
writeFileSync(path.join(UD, '.curator-config.json'), JSON.stringify({ anthropicApiKey: 'zz-fake-anthropic-key-for-tests', activeProvider: 'anthropic' }) + '\n');

const { __setAnthropicClientFactory } = await import('../src/brain/llm.js');
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOM);
const { default: chatRouter } = await import('../src/routes/chat.js');
const { sendMessage, __testing: chatTesting } = await import('../src/brain/chat.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 500) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const tick = () => new Promise((r) => setTimeout(r, 1));
const safeJson = (t) => { try { return JSON.parse(t); } catch { return null; } };

// ── the domain: enough pages that retrieval CHOOSES ──────────────────────
const DOMAIN = 'zzmap';
const W = path.join(DOM, DOMAIN, 'wiki');
for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
mkdirSync(path.join(DOM, DOMAIN, 'conversations'), { recursive: true });
writeFileSync(path.join(DOM, DOMAIN, 'CLAUDE.md'), '# zzmap schema\n');
writeFileSync(path.join(W, 'index.md'), '# Index\n');
writeFileSync(path.join(W, 'log.md'), '# Log\n');
writeFileSync(path.join(W, 'entities', 'koji.md'), '---\ntype: entity\n---\n# Koji\n\n## Key Facts\n- Koji is a mould used for miso.\n\n## Related\n- [[summaries/wild-miso]]\n');
writeFileSync(path.join(W, 'concepts', 'fermentation.md'), '---\ntype: concept\n---\n# Fermentation\n\nKoji and miso are fermented.\n');
writeFileSync(path.join(W, 'summaries', 'wild-miso.md'), '---\ntype: summary\n---\n# Notes on wild miso\n\nMiso made with koji.\n\n## Entities Mentioned\n- [[koji]]\n');
for (let i = 0; i < 12; i++) writeFileSync(path.join(W, 'entities', `plankton-${i}.md`), `---\ntype: entity\n---\n# Plankton ${i}\n\nDrifting in the ocean.\n`);

// ── the fake SDK ─────────────────────────────────────────────────────────
let sdkCalls = [];
const events = [];
__setAnthropicClientFactory(() => ({
  messages: {
    stream: (body) => {
      events.push('provider-call');
      const listeners = { text: [] };
      const call = { body };
      sdkCalls.push(call);
      return {
        on(evt, cb) { (listeners[evt] = listeners[evt] || []).push(cb); return this; },
        finalMessage: async () => {
          for (const p of ['Koji makes miso ', '[source: entities/koji.md].']) { (listeners.text || []).forEach((cb) => cb(p)); await tick(); }
          return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Koji makes miso [source: entities/koji.md].' }], usage: { input_tokens: 11, output_tokens: 7 } };
        },
      };
    },
  },
}));

/** The pages in the prompt the model received, in order. */
function promptPages(body) {
  const text = JSON.stringify(body);
  return [...text.matchAll(/--- FILE: ([^ ]+?) ---/g)].map((m) => m[1]);
}
function parseFrames(raw) {
  const frames = [];
  for (const block of raw.split('\n\n')) {
    const line = block.split('\n').find((l) => l.startsWith('data: '));
    if (line) frames.push(safeJson(line.slice(6)) || { type: '__unparseable__' });
  }
  return frames;
}

const app = express();
app.use(express.json({ limit: '50mb' }));
app.use('/api/chat', chatRouter);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const URL_ = `http://127.0.0.1:${server.address().port}/api/chat/${DOMAIN}`;
async function post(body) {
  const r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, ctype: r.headers.get('content-type') || '', text: await r.text() };
}
const Q = 'What do my notes say about koji and miso?';

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 the read frame on the SSE path');
let streamedBody = null, doneKeys = null;
{
  sdkCalls = [];
  const retr0 = chatTesting.retrievals();
  const r = await post({ message: Q, stream: true });
  const retrievals = chatTesting.retrievals() - retr0;
  const frames = parseFrames(r.text);
  const reads = frames.filter((f) => f.type === 'read');
  ok(r.status === 200 && r.ctype.includes('text/event-stream'), 'PRECONDITION: an SSE answer');
  ok(reads.length === 1, 'exactly ONE read frame', reads.length);
  const rf = reads[0] || {};
  ok(JSON.stringify(Object.keys(rf).sort()) === '["domain","pages","type"]', 'an ordinary (unselected) ask: the frame is {type, domain, pages} and nothing else (a selection ask adds pinned + titleOnly: test-chat-pinned.js §4)', JSON.stringify(rf));
  ok(rf.domain === DOMAIN, 'domain is the asked domain');
  ok(Array.isArray(rf.pages) && rf.pages.length >= 2 && rf.pages.every((p) => typeof p === 'string' && /^(entities|concepts|summaries)\/[^/]+\.md$/.test(p)), 'pages are domain-relative paths', JSON.stringify(rf.pages));
  const firstContent = frames.findIndex((f) => f.type === 'content');
  ok(firstContent > -1 && frames.indexOf(rf) < firstContent, 'it arrives before the first content frame');
  ok(frames[frames.length - 1].type === 'done', 'the done frame still ends the stream');
  ok(sdkCalls.length === 1, 'one provider call', sdkCalls.length);
  ok(retrievals === 1, '★ ONE retrieval for the answer and its read frame (no second selectRelevantPages)', retrievals);
  const inPrompt = promptPages(sdkCalls[0].body);
  ok(inPrompt.length > 0, 'CONTROL: the prompt carries FILE blocks', inPrompt.length);
  ok(JSON.stringify(rf.pages) === JSON.stringify(inPrompt), 'the read pages are EXACTLY the prompt\'s pages, in order (no second retrieval)', `${JSON.stringify(rf.pages)} vs ${JSON.stringify(inPrompt)}`);
  ok(rf.pages.length < 15, 'CONTROL: retrieval chose (not every page of the domain)', rf.pages.length);
  streamedBody = JSON.stringify(sdkCalls[0].body);
  const done = frames.find((f) => f.type === 'done');
  doneKeys = Object.keys(done).filter((k) => k !== 'type').sort();
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 money: one call either way, the same request');
{
  sdkCalls = [];
  const r = await post({ message: Q });
  ok(sdkCalls.length === 1, 'map closed (JSON): one provider call');
  ok(JSON.stringify(sdkCalls[0].body) === streamedBody, 'the request the model receives is byte-identical with and without the stream');
  sdkCalls = [];
  for (let i = 0; i < 3; i++) await post({ message: Q, stream: true });
  ok(sdkCalls.length === 3, 'three streamed answers: three calls, never more');
  // §3 rides on r:
  section('§3 the JSON path is unchanged');
  ok(r.ctype.includes('application/json') && !r.text.includes('"type":"read"'), 'no read frame on the JSON path');
  const body = safeJson(r.text);
  ok(body && !('pages' in body) && !('readPages' in body) && !('type' in body), 'no new field on the JSON result');
  ok(JSON.stringify(Object.keys(body).sort()) === JSON.stringify(doneKeys), 'the JSON result has exactly the keys the done frame carries', `${Object.keys(body).sort()} vs ${doneKeys}`);
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 at the brain: before the call, never breaking it');
{
  events.length = 0;
  let got = null;
  const r = await sendMessage(DOMAIN, null, Q, { onRead: (p) => { events.push('read'); got = p; } });
  ok(events.join(',') === 'read,provider-call', 'onRead runs BEFORE the provider is called', events.join(','));
  ok(Array.isArray(got) && got.length > 0, 'with the pages');
  events.length = 0;
  const r2 = await sendMessage(DOMAIN, null, Q, { onRead: () => { throw new Error('boom'); } });
  ok(r2 && typeof r2.answer === 'string' && events.join(',') === 'provider-call', 'a throwing onRead does not break the turn');
  events.length = 0;
  const r3 = await sendMessage(DOMAIN, null, Q, {});
  ok(r3 && r3.answer === r.answer && events.join(',') === 'provider-call', 'no callback: the same answer, no read');
  sdkCalls = [];
  await sendMessage(DOMAIN, null, Q, { onRead: () => {} });
  const withCb = JSON.stringify(sdkCalls[0].body);
  sdkCalls = [];
  await sendMessage(DOMAIN, null, Q, {});
  ok(JSON.stringify(sdkCalls[0].body) === withCb, 'the prompt is byte-identical with or without onRead');
}

section('the answer\'s record keeps every read path, a long one too (fix round 4, F9)');
{
  const long = 'entities/' + 'a'.repeat(600) + '.md';
  const paths = ['entities/koji.md', long, 'concepts/fermentation.md'];
  const msg = chatTesting.buildAssistantMessage('x', [], 'anthropic', 'm', null, null, { readPaths: paths });
  ok(Array.isArray(msg.readPaths) && msg.readPaths.length === 3 && msg.readPaths[1] === long, '★ a 600-character path is kept, so "N pages read" after a reload is the live count', msg.readPaths && msg.readPaths.length);
  const junk = chatTesting.buildAssistantMessage('x', [], 'anthropic', 'm', null, null, { readPaths: ['a.md', '', 7, null, 'x'.repeat(5000)] });
  ok(JSON.stringify(junk.readPaths) === '["a.md"]', 'CONTROL: empty, non-string and impossible (> 4096) entries are refused', JSON.stringify(junk.readPaths));
}

await new Promise((r) => server.close(r));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
