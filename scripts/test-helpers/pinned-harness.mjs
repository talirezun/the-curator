/**
 * scripts/test-helpers/pinned-harness.mjs — one in-process harness for the
 * Select and ask server suites (test-chat-pinned.js, test-chat-plan-route.js,
 * test-chat-views.js): an isolated user-data dir, domains dir and HOME, a fake
 * Anthropic key in an isolated .curator-config.json, the ONE world on disk, the
 * REAL chat router and brain, and llm.js's Anthropic SDK seam faked so every
 * provider request is CAPTURED (system + user prompt) and answered locally.
 * No network, no spend, never the owner's files.
 *
 *   const H = await startHarness({ mirror })
 *   H.calls            the captured requests [{ system, prompt, body }]
 *   H.answer = '…'     the next answers' text (default: cites one page); or (call) → text
 *                      | { stop_reason, text } (e.g. 'max_tokens')
 *   H.usage = (call) → { input_tokens, output_tokens, … }  (default 11 / 7)
 *   H.fail = (call) → Error | null   a provider error for that call
 *   H.hold()           → release(): the NEXT provider call waits until release()
 *   H.post(path, body) / H.put / H.get  → { status, ctype, text, json }
 *   H.sse(domain, body) → { status, frames }
 *   H.close()
 */
import express from 'express';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { buildPinnedWorld } from './pinned-world.mjs';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./own-temp.cjs');

const tick = () => new Promise((r) => setTimeout(r, 1));

export async function startHarness({ mirror = false } = {}) {
  const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'cn24-')));
  // v4.18.2: 44,676 files of cn24-* were left per `npm test`. The world is removed when the
  // process ends (callers end with process.exit, which still fires 'exit') and by H.close().
  const rmTmp = () => { try { rmSync(TMP, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }); } catch { /* best effort */ } };
  process.on('exit', rmTmp);
  const UD = path.join(TMP, 'ud');
  const DOM = path.join(TMP, 'domains');
  for (const d of [UD, DOM, path.join(TMP, 'home')]) mkdirSync(d, { recursive: true });
  process.env.CURATOR_TEST_USER_DATA_DIR = UD;
  process.env.CURATOR_TEST_DOMAINS_DIR = DOM;
  process.env.HOME = path.join(TMP, 'home');
  process.env.CURATOR_NO_OPEN = '1';
  for (const k of ['LLM_MODEL', 'GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY']) delete process.env[k];
  writeFileSync(path.join(UD, '.curator-config.json'), JSON.stringify({ anthropicApiKey: 'zz-fake-anthropic-key-for-tests', activeProvider: 'anthropic' }) + '\n');
  const world = buildPinnedWorld(DOM, { mirror });

  const llm = await import('../../src/brain/llm.js');
  const config = await import('../../src/brain/config.js');
  config.__setDomainsDirOverride(DOM);
  const H = {
    TMP, UD, DOM, world, calls: [],
    answer: 'Koji is used for miso [source: entities/koji.md].',
    _hold: null,
  };
  H.hold = () => { let release; const p = new Promise((r) => { release = r; }); H._hold = p; return release; };
  const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b && typeof b.text === 'string' ? b.text : '')).join('') : '');
  const systemOf = (s) => (typeof s === 'string' ? s : Array.isArray(s) ? s.map((b) => (b && b.text) || '').join('') : '');
  llm.__setAnthropicClientFactory(() => ({
    messages: {
      stream: (body) => {
        const call = { body, system: systemOf(body.system), prompt: (body.messages || []).map((m) => textOf(m.content)).join('\n') };
        H.calls.push(call);
        const hold = H._hold; H._hold = null;
        const listeners = {};
        // A function answers per call (plan-then-read: the planner's call and the
        // answer's are told apart by their system prompt); a string answers all.
        const text = typeof H.answer === 'function' ? H.answer(call) : H.answer;
        const usage = typeof H.usage === 'function' ? H.usage(call) : { input_tokens: 11, output_tokens: 7 };
        const fail = typeof H.fail === 'function' ? H.fail(call) : null;
        return {
          on(evt, cb) { (listeners[evt] = listeners[evt] || []).push(cb); return this; },
          finalMessage: async () => {
            if (hold) await hold;
            if (fail) throw fail;
            if (text && typeof text === 'object' && text.stop_reason) {
              await tick();
              return { stop_reason: text.stop_reason, content: [{ type: 'text', text: text.text || '' }], usage };
            }
            (listeners.text || []).forEach((cb) => cb(text));
            await tick();
            return { stop_reason: 'end_turn', content: [{ type: 'text', text }], usage };
          },
        };
      },
    },
  }));
  const { default: chatRouter } = await import('../../src/routes/chat.js');
  const { default: constellationRouter } = await import('../../src/routes/constellation.js');
  const { default: configRouter } = await import('../../src/routes/config.js');
  const app = express();
  app.use(express.json({ limit: '50mb' }));
  app.use('/api/chat', chatRouter);
  app.use('/api/constellation', constellationRouter);
  app.use('/api/config', configRouter);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  H.base = base;
  const call = async (method, p, body, headers = {}) => {
    const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...headers }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    const text = await r.text();
    let json = null; try { json = JSON.parse(text); } catch { json = null; }
    return { status: r.status, ctype: r.headers.get('content-type') || '', etag: r.headers.get('etag'), text, json };
  };
  H.post = (p, b) => call('POST', p, b);
  H.put = (p, b) => call('PUT', p, b);
  H.get = (p, headers) => call('GET', p, undefined, headers);
  H.sse = async (domain, body) => {
    const r = await call('POST', `/chat/${domain}`, { ...body, stream: true });
    const frames = [];
    for (const block of r.text.split('\n\n')) {
      const line = block.split('\n').find((l) => l.startsWith('data: '));
      if (line) { try { frames.push(JSON.parse(line.slice(6))); } catch { frames.push({ type: '__unparseable__' }); } }
    }
    return { ...r, frames };
  };
  H.close = () => new Promise((r) => server.close(() => { rmTmp(); r(); }));
  return H;
}

/** What a captured prompt carries, parsed back out of its text. */
export function parsePrompt(prompt) {
  const files = [...prompt.matchAll(/^--- FILE: (.+?) ---(?:  \[pivot\])?$/gm)].map((m) => m[1]);
  const catStart = prompt.indexOf('\n', prompt.indexOf('[Selected on the map') >= 0 ? prompt.indexOf('[Selected on the map') : prompt.indexOf('[Domain catalogue'));
  const catEnd = prompt.indexOf('\n\n---\n', catStart);
  const catalogue = prompt.slice(catStart + 1, catEnd).split('\n').filter(Boolean);
  const more = catalogue.length && /^\(… (\d+) more pages not shown in catalogue …\)$/.exec(catalogue[catalogue.length - 1]);
  const catPaths = catalogue.filter((l) => !/^\(… \d+ more/.test(l)).map((l) => l.split(' — ')[0].split(' · ')[0]);
  const part = (/Loaded \d+ pages \((\d+) long pages? in part/.exec(prompt) || [])[1];
  const notSent = (/ (\d+) selected pages? (?:was|were) not sent/.exec(prompt) || [])[1];
  return { files, catPaths, catalogueMore: more ? Number(more[1]) : 0, part: part ? Number(part) : 0, notSent: notSent ? Number(notSent) : 0 };
}
