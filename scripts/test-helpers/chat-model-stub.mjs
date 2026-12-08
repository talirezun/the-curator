// Preloaded into the server by scripts/e2e-chat.mjs (`node --import`). Answers
// the Gemini route LOCALLY with a canned chat answer — streamed (SSE) or not —
// and refuses every other non-local host, so a browser suite can ask, stream,
// and press every paid button with no provider call and no spend.
//
// The question picks the scenario (the user's message is the prompt's last
// "[New message from user]" block):
//   · contains "TRUNCATE" → the answer ends with finishReason MAX_TOKENS, so
//     llm.js appends its cut-off note (graceful truncation).
//   · contains "FALLBACK" → the requested (default) model answers 404 "not
//     found", so the fallback chain serves the turn on its next rung.
//   · contains "FAIL" → every model answers 500, so the turn fails (a provider
//     error the view must show in full).
//   · a question matching an entry of the JSON file CHAT_STUB_ANSWERS names
//     (`[{ "match": "<regex, case-insensitive>", "answer": "<text>" }]`) →
//     that answer, streamed in ~90-character pieces (the Map's acceptance
//     screens ask the scaled demo workspace their own question).
//   · anything else → a short answer citing three demo pages.
//   · the page-choosing call of "plan, then read" (PLANNER_SYSTEM) → a JSON pick of source cards, kind "plan" (see the branch below).
//   · a Save to wiki (compile) prompt → a canned two-page JSON reply, logged as
//     kind "compile" (see the branch below).
//   · a research-page compile (CN-26: "as ONE research page") → one summary
//     page that links every page the prompt lists after "Pages quoted:".
// PROMPT CAPTURE (Select and ask, CN-24): with CHAT_STUB_PROMPTS set to a file
// path, every provider request's system prompt and user prompt are appended to
// it as one JSON line `{ kind, model, system, prompt }`, so a browser suite can
// check that the ask read exactly the selection (FILE blocks, catalogue).
// Usage is reported the way Gemini reports it: promptTokenCount 2,000, which
// INCLUDES cachedContentTokenCount 600, and 120 out. llm.js normalises that to
// 1,400 in / 600 cached / 120 out, so every answer has a cost to show. (It is a
// stub's canned figure, never a measurement of what an answer sends.)
import { appendFileSync, readFileSync } from 'node:fs';

const realFetch = globalThis.fetch;
const LOG = process.env.CHAT_STUB_LOG;
const log = (o) => { if (LOG) appendFileSync(LOG, JSON.stringify(o) + '\n'); };
const PROMPTS = process.env.CHAT_STUB_PROMPTS;
function capture(kind, model, body) {
  if (!PROMPTS) return;
  const text = (c) => (Array.isArray(c && c.parts) ? c.parts.map((p) => (p && typeof p.text === 'string' ? p.text : '')).join('') : '');
  const system = text(body.systemInstruction || body.system_instruction);
  const prompt = (Array.isArray(body.contents) ? body.contents : []).map(text).join('\n');
  appendFileSync(PROMPTS, JSON.stringify({ kind, model, system, prompt }) + '\n');
}

const ANSWER = 'Two machines stand out. The **Analytical Engine** was designed to read its program from ' +
  'punched cards [source: entities/analytical-engine.md] [source: concepts/punched-card.md], and ' +
  '**ENIAC** computed with decimal counters at electronic speed [source: entities/eniac.md].';
const USAGE = { promptTokenCount: 2000, candidatesTokenCount: 120, cachedContentTokenCount: 600, totalTokenCount: 2120 };

function userAsk(body) {
  const text = JSON.stringify(body.contents || '');
  const i = text.lastIndexOf('[New message from user]');
  return i === -1 ? text : text.slice(i, i + 600);
}

function frame(text, finishReason, withUsage) {
  return 'data: ' + JSON.stringify({
    candidates: [{ content: { role: 'model', parts: [{ text }] }, ...(finishReason ? { finishReason } : {}), index: 0 }],
    ...(withUsage ? { usageMetadata: USAGE } : {}),
  }) + '\r\n\r\n';
}

globalThis.fetch = async (url, opts) => {
  const u = String(url && url.url ? url.url : url);
  let host = '';
  try { host = new URL(u).hostname; } catch { /* a relative URL */ }
  if (host === 'localhost' || host === '127.0.0.1' || host === '') return realFetch(url, opts);
  if (!u.includes('generativelanguage.googleapis.com')) { log({ blocked: u }); return new Response('{}', { status: 503 }); }
  if (!/:(stream)?[gG]enerateContent/.test(u)) {
    return new Response('{"models":[]}', { status: 200, headers: { 'content-type': 'application/json' } });
  }
  const body = JSON.parse(opts && opts.body ? opts.body : '{}');
  const ask = userAsk(body);
  const model = (u.match(/models\/([^:]+):/) || [])[1] || '';
  const streaming = u.includes(':streamGenerateContent');
  // SAVE TO WIKI (compile): a canned two-page JSON reply after a slower wait
  // (CHAT_STUB_COMPILE_MS, default 2,500 ms), so a browser suite can watch the
  // run's progress card and then the outcome replace it. The summary's path is
  // rewritten to the canonical one by compile.js itself.
  if (/You are compiling a conversation into a persistent knowledge wiki as ONE research/.test(JSON.stringify(body))) {
    log({ kind: 'compile-research', model, streaming });
    capture('compile-research', model, body);
    await new Promise((r) => setTimeout(r, Number(process.env.CHAT_STUB_COMPILE_MS || 2500)));
    const whole = (Array.isArray(body.contents) ? body.contents : []).map((c) => (c.parts || []).map((p) => p.text || '').join('')).join('\n');
    const path = (whole.match(/REQUIRED summary page path: "([^"]+)"/) || [])[1] || 'summaries/e2e-research.md';
    const quoted = [...new Set([...whole.matchAll(/Pages quoted: ([^\n]+)/g)].flatMap((m) => m[1].match(/\[\[[^\]]+\]\]/g) || []))];
    const json = JSON.stringify({
      title: 'Research: what the selected pages say',
      pages: [{ path, summary: 'A research page (synthetic).',
        content: '# Research: what the selected pages say\n\nTags: e2e, research\n\n## Key Takeaways\n- The selected pages were read together (synthetic).\n'
          + (quoted.length ? '\n## Sources\n' + quoted.map((l) => '- ' + l).join('\n') + '\n' : '') }],
    });
    if (!streaming) {
      return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: json }] }, finishReason: 'STOP', index: 0 }], usageMetadata: USAGE }),
        { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(frame(json, 'STOP', true), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }
  if (/You are compiling a conversation into a persistent knowledge wiki/.test(JSON.stringify(body))) {
    log({ kind: 'compile', model, streaming });
    capture('compile', model, body);
    await new Promise((r) => setTimeout(r, Number(process.env.CHAT_STUB_COMPILE_MS || 2500)));
    const json = JSON.stringify({
      title: 'How the Analytical Engine read its program',
      pages: [
        { path: 'summaries/e2e-compiled-conversation.md', summary: 'A compiled conversation (synthetic).',
          content: '# How the Analytical Engine read its program\n\nTags: e2e\n\n## Key Takeaways\n- It read its program from punched cards [[analytical-engine]].\n' },
        { path: 'concepts/program-cards.md', summary: 'Cards that carried a program (synthetic).',
          content: '# Program cards\n\nTags: e2e\n\n## Key Facts\n- A program could be carried on punched cards.\n' },
      ],
    });
    if (!streaming) {
      return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: json }] }, finishReason: 'STOP', index: 0 }], usageMetadata: USAGE }),
        { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(frame(json, 'STOP', true), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }
  // "PLAN, THEN READ" step 1 (the page-choosing call): recognised by its fixed
  // system prompt. The stub reads the cards off the prompt ("[id] S · Title …")
  // and chooses the first CHAT_STUB_PLAN_PICKS (default 3) source cards, in
  // order, each with a short reason. The question picks the scenario:
  //   · "PLANBAD"   → a reply that is not JSON (the planner's reply cannot be read)
  //   · "PLANEMPTY" → {"open":[]} (it chose no page)
  //   · "PLANDOWN"  → every planner call answers 500 (the AI call failed)
  //   · "PLANSLOW"  → the planner answers after CHAT_STUB_PLAN_MS (default 2,500 ms)
  // Logged as kind "plan"; its usage is the same canned figure.
  if (/You choose which pages of a person's wiki to open/.test(JSON.stringify(body.systemInstruction || body.system_instruction || ''))) {
    const whole = (Array.isArray(body.contents) ? body.contents : []).map((c) => (c.parts || []).map((p) => p.text || '').join('')).join('\n');
    const q = (whole.split('[Question]\n').pop() || '').slice(0, 300);
    log({ kind: 'plan', model, streaming, ask: q.slice(0, 80) });
    capture('plan', model, body);
    await new Promise((r) => setTimeout(r, Number(/PLANSLOW/.test(q) ? (process.env.CHAT_STUB_PLAN_MS || 2500) : 150)));
    if (/PLANDOWN/.test(q)) {
      return new Response(JSON.stringify({ error: { code: 500, message: 'The stub provider is down (synthetic).', status: 'INTERNAL' } }),
        { status: 500, headers: { 'content-type': 'application/json' } });
    }
    let text;
    if (/PLANBAD/.test(q)) text = 'I would open the pages about computers, I think.';
    else if (/PLANEMPTY/.test(q)) text = JSON.stringify({ open: [], by: 'relevance' });
    else {
      const picks = [...whole.matchAll(/^\[(\d+)\] S\b[^\n]*/gm)].slice(0, Number(process.env.CHAT_STUB_PLAN_PICKS || 3));
      text = JSON.stringify({ open: picks.map((m, k) => ({ id: Number(m[1]), why: 'stub reason ' + (k + 1) })), by: 'relevance' });
    }
    if (!streaming) {
      return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP', index: 0 }], usageMetadata: USAGE }),
        { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(frame(text, 'STOP', true), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }
  log({ kind: 'chat', model, streaming, ask: ask.slice(0, 80) });
  capture('chat', model, body);
  await new Promise((r) => setTimeout(r, Number(process.env.CHAT_STUB_LATENCY_MS || 400)));
  if (/FAIL/.test(ask)) {
    return new Response(JSON.stringify({ error: { code: 500, message: 'The stub provider is down (synthetic).', status: 'INTERNAL' } }),
      { status: 500, headers: { 'content-type': 'application/json' } });
  }
  if (/FALLBACK/.test(ask) && model === (process.env.CHAT_STUB_DEFAULT_MODEL || 'gemini-3.5-flash-lite')) {
    return new Response(JSON.stringify({ error: { code: 404, message: 'models/' + model + ' is not found (synthetic).', status: 'NOT_FOUND' } }),
      { status: 404, headers: { 'content-type': 'application/json' } });
  }
  let answer = ANSWER;
  if (process.env.CHAT_STUB_ANSWERS) {
    let table = [];
    try { table = JSON.parse(readFileSync(process.env.CHAT_STUB_ANSWERS, 'utf8')); } catch { table = []; }
    const hit = Array.isArray(table) ? table.find((e) => e && typeof e.match === 'string' && new RegExp(e.match, 'i').test(ask)) : null;
    if (hit && typeof hit.answer === 'string') answer = hit.answer;
  }
  const truncate = /TRUNCATE/.test(ask);
  const finish = truncate ? 'MAX_TOKENS' : 'STOP';
  if (!streaming) {
    return new Response(JSON.stringify({
      candidates: [{ content: { role: 'model', parts: [{ text: answer }] }, finishReason: finish, index: 0 }],
      usageMetadata: USAGE,
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  const parts = answer === ANSWER ? [ANSWER.slice(0, 60), ANSWER.slice(60, 160), ANSWER.slice(160)]
    : answer.match(/[\s\S]{1,90}/g);
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      for (let i = 0; i < parts.length; i++) {
        const last = i === parts.length - 1;
        controller.enqueue(enc.encode(frame(parts[i], last ? finish : null, last)));
        await new Promise((r) => setTimeout(r, Number(process.env.CHAT_STUB_CHUNK_MS || 250)));
      }
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
};
