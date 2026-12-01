// Preloaded into the server by scripts/e2e-shared-brain.mjs (`node --import`).
// No provider call and no GitHub call can leave the machine:
//
//   · Gemini generateContent (the build model, JSON mode) answers LOCALLY:
//       a Shared Brain push delta prompt ("PAGE PATH:")  → a small delta JSON;
//       a synthesis conflict prompt ("Two contributors") → {"resolution":"both"};
//       anything else                                   → "{}".
//     Usage is a canned figure (300 in / 120 out), never a measurement.
//   · api.github.com answers 401 "Bad credentials" — so a GitHub-backed
//     connection's token check reads REJECTED and its members cannot be read
//     (the failing-token fixture). Nothing reaches GitHub.
//   · every other non-local host is refused (503) and logged to SB_STUB_LOG,
//     which the e2e asserts holds no refusal.
import { appendFileSync } from 'node:fs';

const realFetch = globalThis.fetch;
const LOG = process.env.SB_STUB_LOG;
const log = (o) => { if (LOG) appendFileSync(LOG, JSON.stringify(o) + '\n'); };

function delta(prompt) {
  const path = (/PAGE PATH: ([^\n]+)/.exec(prompt) || [])[1] || 'entities/x.md';
  const title = (/^# (.+)$/m.exec(prompt) || [])[1] || path;
  return JSON.stringify({ title, new_facts: ['A synthetic fact about ' + title + '.'], stable_facts: [], new_links: [], removed_links: [], key_entities: [] });
}

globalThis.fetch = async (url, opts) => {
  const u = String(url && url.url ? url.url : url);
  let host = '';
  try { host = new URL(u).hostname; } catch { /* a relative URL */ }
  if (host === 'localhost' || host === '127.0.0.1' || host === '') return realFetch(url, opts);
  if (host === 'api.github.com') {
    log({ kind: 'github', path: new URL(u).pathname });
    return new Response(JSON.stringify({ message: 'Bad credentials', documentation_url: 'https://docs.github.com/rest' }),
      { status: 401, headers: { 'content-type': 'application/json' } });
  }
  if (!u.includes('generativelanguage.googleapis.com')) { log({ blocked: u }); return new Response('{}', { status: 503 }); }
  if (!/:(stream)?[gG]enerateContent/.test(u)) {
    return new Response('{"models":[]}', { status: 200, headers: { 'content-type': 'application/json' } });
  }
  const body = JSON.parse(opts && opts.body ? opts.body : '{}');
  const text = JSON.stringify(body.contents || '') + JSON.stringify(body.systemInstruction || '');
  const prompt = (body.contents || []).map((c) => (c.parts || []).map((p) => p.text || '').join('')).join('\n');
  const answer = /PAGE PATH:/.test(prompt) ? delta(prompt)
    : /Two contributors report/.test(text) ? '{"resolution":"both","result":[]}' : '{}';
  log({ kind: 'model', what: /PAGE PATH:/.test(prompt) ? 'delta' : 'other' });
  await new Promise((r) => setTimeout(r, Number(process.env.SB_STUB_LATENCY_MS || 60)));
  return new Response(JSON.stringify({
    candidates: [{ content: { role: 'model', parts: [{ text: answer }] }, finishReason: 'STOP', index: 0 }],
    usageMetadata: { promptTokenCount: 300, candidatesTokenCount: 120, totalTokenCount: 420 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
};
