#!/usr/bin/env node
/**
 * test-nothing-silent.js — v4.22.0. Offline, isolated, scripted model.
 *
 * ONE RULE, on every path that writes pages (ingest in one pass and in batches, the
 * app's compile, the MCP's compile_to_wiki): a fact the AI wrote is on disk, or a
 * warning names what was lost. On v4.21.1 each case below lost facts with no word
 * (audit A1, 2026-12-22, items 2, 7, 8, 10 and 11; audit B1, item 3).
 *
 *   §1 a planned page no batch returned is asked for by itself, else a visible stub
 *   §2 the same page twice in one reply keeps both texts; so do two summaries
 *   §3 points that open with the same link are all kept; link lists do not repeat
 *   §4 index.md, log.md and CLAUDE.md are never a page; the index is still kept up
 *   §5 a Word file, a photo or a PDF with another name costs nothing and hurts nothing
 *   §6 a chat with hard data gets the Key Facts rule, any other the prompt it had
 *   §7 file types: one list for server and screen, and a way forward for the rest
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');

let passed = 0, failed = 0;
const ok = (c, label, detail) => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${detail === undefined ? '' : `\n      ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`); } };
const eq = (a, b, label) => ok(a === b, label, `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
const section = (t) => console.log(`\n${t}`);

const ROOT = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-silent-')));
const DOMAINS = path.join(ROOT, 'domains');
mkdirSync(path.join(ROOT, 'ud'), { recursive: true });
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: path.join(ROOT, 'ud'), CURATOR_TEST_DOMAINS_DIR: DOMAINS, CURATOR_TEST_INSTANCE_DIR: path.join(ROOT, 'inst'), CURATOR_NO_OPEN: '1', GEMINI_API_KEY: 'placeholder-not-a-real-key' });
for (const k of ['LLM_MODEL', 'LLM_PROVIDER', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY']) delete process.env[k];

const { __setDomainsDirOverride } = await import('../src/brain/config.js'); __setDomainsDirOverride(DOMAINS);
const { ingestFile, LEFT_OUT_MAX_CALLS } = await import('../src/brain/ingest.js');
const files = await import('../src/brain/files.js');
const compile = await import('../src/brain/compile.js');
const { ensurePagesInIndex } = await import('../src/brain/wiki-index.js');
const { compileToWikiHandler } = await import('../mcp/tools/compile.js');

let seq = 0;
function world() {
  const name = `d${++seq}`; const wiki = path.join(DOMAINS, name, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(wiki, f), { recursive: true });
  mkdirSync(path.join(DOMAINS, name, 'raw'), { recursive: true }); mkdirSync(path.join(DOMAINS, name, 'conversations'), { recursive: true });
  writeFileSync(path.join(DOMAINS, name, 'CLAUDE.md'), '# Schema\n');
  writeFileSync(path.join(wiki, 'index.md'), '# Index\n\n| Page | Type | Summary |\n|---|---|---|\n'); writeFileSync(path.join(wiki, 'log.md'), '# Log\n\nOLD LOG LINE\n');
  const read = (rel) => { try { return readFileSync(path.join(wiki, rel), 'utf8'); } catch { return ''; } };
  return { name, wiki, read, raw: (f) => path.join(DOMAINS, name, 'raw', f) };
}
const quiet = async (fn) => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; try { return await fn(); } finally { console.error = e; console.warn = w; } };
const src = (name, bytes) => { const d = path.join(ROOT, 'src', String(++seq)); mkdirSync(d, { recursive: true }); const p = path.join(d, name); writeFileSync(p, bytes); return p; };
const usage = (o) => o?.onUsage?.({ inputTokens: 1, outputTokens: 1, provider: 'gemini', model: 'fake-1' });
const ASK_RE = /Write the full markdown content for EXACTLY these wiki pages[\s\S]*?\n\]/;
const asked = (prompt) => ((prompt.match(ASK_RE) || [''])[0].match(/"path": "([^"]+)"/g) || []).map((x) => x.slice(9, -1));
const facts = (p, n = 5) => Array.from({ length: n }, (_, i) => `FACT-${path.basename(p, '.md')}-${i + 1}`);
const body = (p, list = facts(p)) => (p.startsWith('summaries/')
  ? `# S\n\nSource: x.md\n\n## Key Takeaways\n${list.map((f) => `- ${f} holds`).join('\n')}\n` : `# ${p}\n\nTags: t\n\n## Key Facts\n${list.map((f) => `- ${f} holds`).join('\n')}\n`);
const lost = (w, pages) => pages.flatMap((p) => facts(p).filter((f) => !w.read(p).includes(f)));
const LONG = 'The harbour office wrote a long report about boats and people. '.repeat(330);
const SHORT = 'The harbour office wrote a short report about boats and people. '.repeat(12);

section('§1  A planned page that no batch returned');
{
  const plan = ['summaries/x.md', 'entities/a1.md', 'entities/a2.md', 'concepts/b1.md', 'concepts/b2.md', 'concepts/b3.md'];
  async function run({ omit, alone }) {
    const w = world(); const calls = [];
    const llm = async (schema, prompt, max, fmt, onWait, opts) => {
      usage(opts); const a = asked(prompt); calls.push(a);
      if (!a.length) return JSON.stringify({ title: 'X', pages: plan.map((p) => ({ path: p, summary: `about ${p}` })) });
      if (a.length === 1) return alone(a[0]);
      return JSON.stringify({ pages: a.filter((p) => !omit.includes(p)).map((p) => ({ path: p, content: body(p) })) });
    };
    const said = [];
    const res = await quiet(() => ingestFile(w.name, src('x.md', LONG), 'x.md', false, (e) => said.push(JSON.stringify(e)), { llm }));
    return { w, res, calls, said };
  }
  const good = (p) => JSON.stringify({ pages: [{ path: p, content: body(p) }] });
  const all = await run({ omit: [], alone: good });
  eq(all.calls.length, 3, 'CONTROL: a full reply makes no extra call (1 plan, 2 batches)');
  for (const p of ['entities/a2.md', 'summaries/x.md']) {
    const r = await run({ omit: [p], alone: good });
    eq(lost(r.w, plan).length, 0, `${p} left out of its batch: all 30 facts are on disk`);
    eq(r.calls.filter((c) => c.length === 1).length, 1, '  one extra call, for that page only');
    ok(r.said.some((s) => s.includes('left out') && s.includes(p)), '  and the person sees it happen');
  }
  const none = await run({ omit: ['concepts/b2.md'], alone: () => 'not json' });
  ok(/Stub page/.test(none.w.read('concepts/b2.md')) && none.res.warnings.some((x) => /Stub page created for "concepts\/b2\.md"/.test(x)), 'when that fails too: a visible stub and a warning');
  const other = await run({ omit: ['concepts/b2.md'], alone: () => good('concepts/b1.md') });
  ok(/Stub page/.test(other.w.read('concepts/b2.md')) && lost(other.w, ['concepts/b1.md']).length === 0, 'an answer about another page does not pass for it');
  const spelt = await quiet(async () => {
    const w = world(); let n = 0;
    await ingestFile(w.name, src('x.md', LONG), 'x.md', false, null, { llm: async (s, prompt, m, f, o, opts) => { usage(opts); n++; const a = asked(prompt);
      return JSON.stringify(a.length ? { pages: a.map((p) => ({ path: p.replace('entities/air-flow', 'entities/airflow'), content: body(p) })) } : { title: 'X', pages: ['summaries/x.md', 'entities/air-flow.md'].map((path) => ({ path, summary: 's' })) }); } });
    return n;
  });
  eq(spelt, 2, 'a page that came back in another spelling is not paid for twice');

  // A model that writes one page of each batch: 74 calls for 41 pages before the cap.
  const big = ['entities/p0.md', ...Array.from({ length: 39 }, (_, i) => `entities/p${i + 1}.md`), 'summaries/x.md'];
  const w = world(); const calls = [];
  const res = await quiet(() => ingestFile(w.name, src('x.md', LONG), 'x.md', false, null, { llm: async (schema, prompt, max, fmt, onWait, opts) => { usage(opts); const a = asked(prompt); calls.push(a);
    if (!a.length) return JSON.stringify({ title: 'X', pages: big.map((path) => ({ path, summary: 's' })) });
    if (a.length === 1 && calls.length > 12) return 'not json';
    return JSON.stringify({ pages: a.slice(0, 1).filter((p) => !p.startsWith('summaries/')).map((p) => ({ path: p, content: body(p) })) }); } }));
  const batches = Math.ceil(big.length / 4); const alone = calls.slice(1 + batches);
  ok(alone.length <= LEFT_OUT_MAX_CALLS + 2, `41 pages, one written per batch: ${calls.length} calls in all, ${alone.length} for pages left out`, calls.map((c) => c.length));
  ok(alone[0] && alone[0][0] === 'summaries/x.md', 'the summary is asked for first', alone);
  const stubs = big.filter((p) => /Stub page/.test(w.read(p)));
  ok(big.every((p) => w.read(p)) && stubs.length > 20, `every planned page is there, ${stubs.length} of them as a visible stub`);
  ok(res.warnings.some((x) => new RegExp(`^The AI planned 41 pages, .* at most 5 extra calls for a source, and wrote a stub for the other ${stubs.length - 4}\\.`).test(x)) && !res.warnings.some((x) => /within the price/.test(x)), 'and one sentence says how many and why, and promises nothing about the price (the summary, alone in its batch, took two of the five calls)', res.warnings);
  // A batch whose reply cannot be used is asked for page by page out of the same five calls
  // (audit F2: 94 calls for these 41 pages before, two for each page).
  for (const [what, single] of [['nothing usable at all', () => 'not json'], ['single pages that work', good]]) {
    const w3 = world(); const c3 = [];
    const r3 = await quiet(() => ingestFile(w3.name, src('x.md', LONG), 'x.md', false, null, { llm: async (schema, prompt, max, fmt, onWait, opts) => { usage(opts); const a = asked(prompt); c3.push(a);
      return a.length ? (a.length === 1 ? single(a[0]) : 'not json') : JSON.stringify({ title: 'X', pages: big.map((path) => ({ path, summary: 's' })) }); } }));
    const n3 = big.filter((p) => /Stub page/.test(w3.read(p))).length;
    eq(c3.length, 1 + batches + LEFT_OUT_MAX_CALLS, `batch replies that cannot be used, ${what}: 1 plan, ${batches} batches, ${LEFT_OUT_MAX_CALLS} calls for single pages`);
    ok(big.every((p) => w3.read(p)) && n3 >= (single === good ? 35 : 41), `  every page is there, ${n3} as a visible stub`);
    ok(r3.warnings.some((x) => /at most 5 extra calls for a source, and wrote a stub for the other \d+\./.test(x)), '  and it is said', r3.warnings);
  }
  const few = world(); let n4 = 0;
  await quiet(() => ingestFile(few.name, src('x.md', LONG), 'x.md', false, null, { llm: async (schema, prompt, max, fmt, onWait, opts) => { usage(opts); n4++; const a = asked(prompt);
    if (!a.length) return JSON.stringify({ title: 'X', pages: plan.map((path) => ({ path, summary: 's' })) });
    return a.length === 4 ? 'not json' : JSON.stringify({ pages: a.map((p) => ({ path: p, content: body(p) })) }); } }));
  ok(n4 === 7 && lost(few, plan).length === 0, 'CONTROL: one batch that fails is still written whole, page by page', n4);

  // The upper figure holds a real bill with five pages left out: real prompts, replies of the
  // size the estimate plans with. And it is no wider than that needs (audit F2: it was 2.0).
  const { estimateIngestQueueCost } = await import('../src/brain/ingest-queue.js');
  const { getModelPrice } = await import('../src/brain/llm.js');
  const e = await estimateIngestQueueCost(w.name, [{ name: 'a.md', size: 60000, hardData: false }], {});
  const p = getModelPrice(e.model);
  const { __testing: queue } = await import('../src/brain/ingest-queue.js');
  const PAGE = 'A fact of the harbour. '.repeat(61);   // with its JSON, a quarter of 1,667 tokens
  for (const [model, hidden, most] of [['gemini-3.5-flash-lite', 0, 1.5], ['gemini-3.7-flash', 2067, 1.8]]) for (const size of [15001, 80000]) {
    const price = getModelPrice(model);
    const x = queue.estimateOneFile({ f: { name: 'x.md', size }, promptFiles: { entities: [], concepts: [] }, index: '', today: '2026-12-22', price, model });
    const pages = ['summaries/x.md', ...Array.from({ length: (x.totalCalls - 1) * 4 - 1 }, (_, i) => `entities/q${i}.md`)];
    const out = pages.filter((q, i) => i % 4 === 1).slice(0, 5);
    if (out.length < 5) out.push(...pages.filter((q, i) => i % 4 === 2).slice(0, 5 - out.length));
    const w5 = world(); let usd = 0; let n5 = 0;
    await quiet(() => ingestFile(w5.name, src('x.md', 'The harbour office wrote about boats. '.repeat(3000).slice(0, size)), 'x.md', false, null, { llm: async (schema, prompt, max, fmt, onWait, opts) => { usage(opts); n5++; const a = asked(prompt);
      const reply = JSON.stringify(a.length ? { pages: (a.length === 1 ? a : a.filter((q) => !out.includes(q))).map((q) => ({ path: q, content: `# ${q}\n\n${PAGE}` })) } : { title: 'X', pages: pages.map((path) => ({ path, summary: 'About it' })) });
      usd += ((schema.length + prompt.length) / 3.53 * price.input + (reply.length / 3.53 + hidden) * price.output) / 1e6; return reply; } }));
    const planned = (x.inputTokens * price.input + x.outputTokens * price.output) / 1e6;
    ok(n5 === x.totalCalls + 5 && usd <= x.usdHigh, `${model}, ${size} characters, ${n5} calls: the bill $${usd.toFixed(4)} is inside the upper figure $${x.usdHigh.toFixed(4)}`, n5);
    ok(x.usdHigh / planned > 1 && x.usdHigh / planned <= most, `  which is ${(x.usdHigh / planned).toFixed(2)} times the planned calls`);
  }
  const one = (await estimateIngestQueueCost(w.name, [{ name: 'a.md', size: 3000, hardData: false }], {})).estimate;
  ok(Math.abs(one.usdHigh - (one.inputTokensHigh * p.input + one.outputTokensHigh * p.output) / 1e6) < 1e-6, 'and a source read in one call, which cannot leave a page out this way, costs what it did');
}

section('§2  Two copies in one reply');
{
  const two = [{ path: 'summaries/x.md', content: body('summaries/x.md') }, { path: 'entities/a1.md', content: body('entities/a1.md') }, { path: 'entities/a1.md', content: body('entities/a1.md', ['OTHER-1', 'OTHER-2']) }];
  const both = (w, where) => ok(lost(w, ['entities/a1.md']).length === 0 && /OTHER-1/.test(w.read('entities/a1.md')) && /OTHER-2/.test(w.read('entities/a1.md')), `${where}: both texts are on the page`, w.read('entities/a1.md'));
  const w1 = world(); await quiet(() => ingestFile(w1.name, src('x.md', SHORT), 'x.md', false, null, { llm: async (s, p, m, f, o, opts) => { usage(opts); return JSON.stringify({ title: 'X', pages: two }); } }));
  both(w1, 'ingest in one pass');
  const w2 = world(); const r2 = await quiet(() => ingestFile(w2.name, src('x.md', LONG), 'x.md', false, null, { llm: async (s, prompt, m, f, o, opts) => { usage(opts);
    return JSON.stringify(asked(prompt).length ? { pages: two } : { title: 'X', pages: [{ path: 'summaries/x.md' }, { path: 'entities/a1.md' }] }); } }));
  both(w2, 'ingest in batches'); ok(r2.warnings.some((x) => /more than once/.test(x)), '  and it is said');

  const TABLE = '| Tier | Fee |\n|---|---|\n| Lite | €2,490 |\n| Fleet | €13,800 |';
  const sums = [{ path: 'summaries/x.md', content: `# One\n\nSource: x.md\nTags: a\n\n## Key Takeaways\n- first point\n\n## Overview\nThe first overview says 41 boats.\n` },
    { path: 'summaries/other.md', content: `# Two\n\nSource: x.md\nTags: a\n\n## Key Takeaways\n- second point\n\n## Overview\nThe second overview says 52 boats.\n\n${TABLE}\n` }];
  const all = (t) => ['first point', 'second point', '41 boats', '52 boats', TABLE].filter((x) => !t.includes(x));
  const w3 = world(); await quiet(() => ingestFile(w3.name, src('x.md', SHORT), 'x.md', false, null, { llm: async (s, p, m, f, o, opts) => { usage(opts); return JSON.stringify({ title: 'X', pages: sums }); } }));
  eq(JSON.stringify(all(w3.read('summaries/x.md'))), '[]', 'two summaries with prose and a table: every line of both');
  eq((w3.read('summaries/x.md').match(/^source:/gmi) || []).length, 1, '  with one source field');

  const chat = async (pages) => {
    const w = world(); const id = `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;
    await files.writeConversation(w.name, { id, title: 'Boats', createdAt: '2026-06-29T00:00:00.000Z', domain: w.name, messages: [{ role: 'user', content: 'Tell me about boats' }, { role: 'assistant', content: 'Boats float.' }] });
    const res = await quiet(() => compile.compileConversation(w.name, id, () => {}, { generateText: async (s, p, m, f, o, opts) => { usage(opts); return JSON.stringify({ title: 'Boats', pages }); } }));
    return { w, res, sum: res.ok ? w.read(res.pagesWritten.find((p) => p.startsWith('summaries/'))) : '' };
  };
  const c1 = await chat(two); both(c1.w, 'the app’s compile'); ok(c1.res.warnings.some((x) => /more than once/.test(x)), '  and it is said');
  const near = await chat([two[0], { path: 'concepts/rule.md', content: '# Rule\n\n## Key Points\n- the harbour rule never holds for small boats\n' }, { path: 'concepts/rule.md', content: '# Rule\n\n## Key Points\n- the harbour rule holds for small boats\n' }]);
  ok(/never holds for small boats/.test(near.w.read('concepts/rule.md')) && /rule holds for small boats/.test(near.w.read('concepts/rule.md')), 'compile: two copies that differ in one word are both kept', near.w.read('concepts/rule.md'));
  eq(JSON.stringify(all((await chat(sums)).sum)), '[]', 'compile: two summaries become one with every line');
  const c3 = await chat([{ path: 'summaries/placeholder.md', content: body('summaries/x.md') }]);
  eq(c3.res.warnings.length, 0, 'CONTROL: one summary under another name is only renamed, nothing to say');
  eq((await chat([{ path: 'entities/a1.md', content: 'x' }])).res.error, 'AI did not produce a summary page', 'CONTROL: no summary is still refused');
}

section('§3  Points that open with the same link');
{
  const six = Array.from({ length: 6 }, (_, i) => `- [[corvane]] fact ${i + 1} is ${100 + i}`);
  const page = (h) => `# P\n\nTags: t\n\n## ${h}\n${six.join('\n')}\n`;
  for (const h of ['Key Takeaways', 'Key Points', 'Related', 'Examples']) {
    const w = world(); await quiet(() => files.writePage(w.name, 'concepts/p.md', page(h)));
    eq(six.filter((l) => !w.read('concepts/p.md').includes(l)).length, 0, `a new page, ${h}: 6 of 6 kept`);
  }
  const w = world();
  const r = await quiet(() => compileToWikiHandler({ domain: w.name, title: 'Tiers', summary_content: page('Key Takeaways') }, { getDomainsDir: () => DOMAINS, appendToWriteAudit: async () => {}, listDomains: async () => [w.name] }));
  const rel = r.summary_path || (r.changes || []).map((c) => c.path || c.canonPath).find((p) => /summaries/.test(p)) || '';
  eq(six.filter((l) => !w.read(rel).includes(l)).length, 0, 'compile_to_wiki: 6 of 6 kept');
  const l = world(); await quiet(() => files.writePage(l.name, 'concepts/p.md', '# P\n\n## Related\n- [[a]]\n- [[b]] — says b\n- [[a]] — says a\n- [[b]]\n- [[c]]\n- [[c]]\n'));
  eq(l.read('concepts/p.md').split('## Related\n')[1].trim(), '- [[b]] — says b\n- [[a]] — says a\n- [[c]]', 'a link list on a new page names each page once, with its words');
  const before = l.read('concepts/p.md').replace('- [[b]] — says b', '- [[a]]\n- [[b]] — says b'); writeFileSync(path.join(l.wiki, 'concepts/p.md'), before);
  await quiet(() => files.writePage(l.name, 'concepts/p.md', '# P\n\n## Related\n- [[a]]\n'));
  eq(l.read('concepts/p.md'), before, 'an existing page is not tidied by a write that adds nothing');
}

section('§4  index.md, log.md and CLAUDE.md are not pages');
{
  const w = world(); const said = [];
  for (const p of ['index.md', 'log.md', 'CLAUDE.md', 'Index.md', './log.md', 'wiki/index.md', ' log.md']) {
    eq(await quiet(() => files.writePage(w.name, p, '# Gone\n', { onWarn: (x) => said.push(x) })), null, `${JSON.stringify(p)} is refused`);
  }
  ok(said.length === 7 && said.every((x) => /keeps that file itself/.test(x)), 'each time with a plain reason');
  ok(w.read('log.md').includes('OLD LOG LINE') && w.read('index.md').includes('| Page |') && !existsSync(path.join(w.wiki, 'entities/index.md')), 'and both files stand');
  ok((await quiet(() => files.writePage(w.name, 'claude.md', '# Claude\n\nA model.\n')))?.canonPath === 'concepts/claude.md', 'CONTROL: a page about Claude is a page');
  const r = await quiet(() => ingestFile(w.name, src('x.md', SHORT), 'x.md', false, null, { llm: async (s, p, m, f, o, opts) => { usage(opts);
    return JSON.stringify({ title: 'X', pages: [{ path: 'summaries/x.md', content: body('summaries/x.md') }, { path: 'log.md', content: '# Wiped\n' }, { path: 'index.md', content: '# Wiped\n' }] }); } }));
  ok(w.read('log.md').includes('OLD LOG LINE') && !w.read('log.md').includes('Wiped') && !w.read('index.md').includes('Wiped'), 'a reply that names them wipes nothing');
  ok(r.warnings.some((x) => /"log\.md" as a page/.test(x)), 'and it is said');
  ok(w.read('index.md').includes('summaries/x'), 'the index still gets its new row');
  await quiet(() => files.writePage(w.name, 'entities/zed.md', '# Zed\n\nA boat.\n')); await quiet(() => ensurePagesInIndex(w.name, [{ canonPath: 'entities/zed.md', description: 'A boat' }]));
  ok(w.read('index.md').includes('zed'), 'ensurePagesInIndex, the one internal writer, is allowed');
}

section('§5  Files that are not text');
{
  const zip = Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.from(Array.from({ length: 6000 }, (_, i) => (i * 7919) % 256))]);
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from('JFIF\0'), zip]);
  const w = world(); const keep = 'The good original. '.repeat(30); writeFileSync(w.raw('report.txt'), keep);
  for (const [label, name, bytes, want] of [['a Word file named .txt', 'report.txt', zip, /save it as PDF or text/], ['a photo named .md', 'photo.md', jpg, /copy the text out/],
    ['rich text named .txt', 'rich.txt', Buffer.from(`{\\rtf1\\ansi ${'words '.repeat(200)}}`), /rich text file/], ['a PDF named .txt', 'p.txt', Buffer.from(`%PDF-1.4 ${'obj '.repeat(200)}`), /ending \.pdf/]]) {
    let calls = 0; let err = null;
    try { await quiet(() => ingestFile(w.name, src(name, bytes), name, true, null, { llm: async () => { calls++; return '{}'; } })); } catch (e) { err = e; }
    ok(err && want.test(err.message) && /nothing was charged/.test(err.message) && calls === 0, `${label}: refused before any call, with what to do`, err && err.message);
  }
  eq(readFileSync(w.raw('report.txt'), 'utf8'), keep, 'the good original of the same name is still there');
  ok(!existsSync(w.raw('photo.md')), 'and nothing of the refused files was kept');
  // Saved in an old Windows encoding: read as far as it can be, and said while Cancel still saves the call.
  const said = []; const old = Buffer.from(`Poro\xe8ilo o \xe8ebelah. ${LONG}`, 'latin1');
  await quiet(() => ingestFile(w.name, src('old.txt', old), 'old.txt', false, (e) => said.push(e.message), { llm: async (sc, prompt, m, f, o, opts) => { usage(opts); said.push('CALL'); const a = asked(prompt);
    return JSON.stringify(a.length ? { pages: a.map((p) => ({ path: p, content: body(p) })) } : { title: 'X', pages: [{ path: 'summaries/old.md', summary: 's' }] }); } }));
  const first = said.indexOf('CALL');
  ok(/"old\.txt" is not saved as UTF-8/.test(said[first - 1]), 'an old encoding: the line on the screen when the first paid call starts says it', said.slice(0, first + 1));
  ok(!said.slice(first + 2).some((x) => /not saved as UTF-8/.test(x) && !/Phase 1/.test(x)), '  and it does not stay on every later line');
}

section('§6  The Key Facts rule in the app’s compile');
{
  const base = { today: '2026-12-22', existingFiles: { entities: [], concepts: [] }, summaryPath: 'summaries/s.md' };
  const talk = (c) => ({ title: 'T', messages: [{ role: 'user', content: 'q' }, { role: 'assistant', content: c }] });
  const hard = talk('Basic €10, Pro €20, Fleet €13,800 a month from 2026-03-01, 12% off, port 9310, limit 4,096. '.repeat(4)); const soft = talk('Orchards are calm places where people talk about rivers. '.repeat(8));
  for (const mode of ['full', 'concise', 'summary-only', 'research-page']) {
    ok(/HARD DATA/.test(compile.buildCompilePrompt({ ...base, conversation: hard, mode })), `${mode}: a chat with hard data gets the rule`);
    ok(!/HARD DATA/.test(compile.buildCompilePrompt({ ...base, conversation: soft, mode })), `${mode}: any other chat does not`);
  }
}

section('§7  File types');
{
  const types = await import('../src/public/next/shared/source-types.js');
  ok(types.isSourceFile('Prices.CSV') && types.isSourceFile('a.b.pdf') && !types.isSourceFile('a.docx') && !types.isSourceFile('csv'), 'CSV is in, Word is not');
  for (const [n, want] of [['a.docx', /Save it as PDF/], ['a.xlsx', /CSV or PDF/], ['a.HEIC', /Copy the text/], ['a.html', /Print the page to PDF/], ['a.zip', /PDF, Markdown/], ['a', /PDF, Markdown/]]) ok(want.test(types.refusedSourceAdvice(n)), `${n}: says what to do`);
  const own = ['src/routes/ingest.js', 'src/routes/ingest-queue.js', 'src/brain/ingest-queue.js', 'src/public/next/views/ingest.js'].filter((f) => /\[\s*'\.(txt|md|pdf)'/.test(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')));
  eq(own.join(), '', 'no file keeps a list of its own');
  const w = world(); let seen = '';
  await quiet(() => ingestFile(w.name, src('prices.csv', `Tier,Fee\n${'Fleet,"13,800"\n'.repeat(30)}`), 'prices.csv', false, null, { llm: async (s, p, m, f, o, opts) => { usage(opts); seen = p; return JSON.stringify({ title: 'P', pages: [{ path: 'summaries/prices.md', content: body('summaries/x.md') }] }); } }));
  ok(seen.includes('Fleet,"13,800"') && existsSync(w.raw('prices.csv')) && w.read('summaries/prices.md'), 'a CSV is read as it is and kept as it is');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
