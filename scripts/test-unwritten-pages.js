#!/usr/bin/env node
/**
 * test-unwritten-pages.js — v4.22.0. Offline: the real route and pipeline, the provider's
 * address answered here with scripted replies.
 *
 * A source whose batch replies cannot be used ends with stubs, because at most five more
 * calls are made for single pages. The person is told how many pages were not written and
 * can have exactly those written, at a price said before the press.
 *
 *   §1 the run: the number of pages not written is in its result and on the source's row
 *   §2 the press: asks for those pages only, fills all of them, touches no other text
 *   §3 a press that fails again: said, still offered, inside its calls and its price
 *   §4 the original is missing, replaced, or nothing is left: no call, a plain sentence
 *   §5 the same file added again: the same work, the same price, said before the press
 *   §6 a page that holds anything but the stub is somebody's text: never a stub, never
 *      counted, asked for or replaced (audit F4, 1 and 2)
 *   §7 a press stops at 120% of the price shown, keeps what it wrote and says why (F4, 3)
 *   §8 pages nobody asked for are left out; a deleted stub stays deleted (F4, 4)
 *
 * After EVERY press here (`press`), each file of the domain except the pages asked for,
 * log.md and the source's record lines is compared byte for byte.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');

let passed = 0, failed = 0;
const ok = (c, label, detail) => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${detail === undefined ? '' : `\n      ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
const section = (t) => console.log(`\n${t}`);

const ROOT = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-unwritten-')));
const DOMAINS = path.join(ROOT, 'domains');
mkdirSync(path.join(ROOT, 'ud'), { recursive: true });
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: path.join(ROOT, 'ud'), CURATOR_TEST_DOMAINS_DIR: DOMAINS, CURATOR_TEST_INSTANCE_DIR: path.join(ROOT, 'inst'), CURATOR_NO_OPEN: '1', GEMINI_API_KEY: 'placeholder-not-a-real-key' });
for (const k of ['LLM_MODEL', 'LLM_PROVIDER', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY']) delete process.env[k];

// ── The provider, scripted ────────────────────────────────────────────────
const ASK_RE = /Write the full markdown content for EXACTLY these wiki pages[\s\S]*?\n\]/;
let calls = [];          // what each call asked for ([] = the page plan)
let usd = 0;             // what those calls would bill, at the price the estimate uses
let price = null;
let script = null;       // (asked) => the reply's text
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  const u = String(url && url.url ? url.url : url);
  if (/^http:\/\/127\.0\.0\.1/.test(u)) return realFetch(url, opts);
  if (!u.includes(':generateContent')) return new Response('{}', { status: 503 });
  const b = JSON.parse(opts.body);
  const prompt = b.contents.map((c) => c.parts.map((p) => p.text).join('')).join('');
  const asked = ((prompt.match(ASK_RE) || [''])[0].match(/"path": "([^"]+)"/g) || []).map((x) => x.slice(9, -1));
  calls.push(asked);
  const most = b.generationConfig.maxOutputTokens;
  let text = script(asked); let runaway = text === null;   // null: a reply that uses all it may
  if (runaway) text = 'x'.repeat(200);
  const inTok = Math.round((prompt.length + JSON.stringify(b.systemInstruction || '').length) / 3.53);
  let outTok = Math.round(text.length / 3.53);
  if (runaway || outTok > most) { runaway = true; outTok = most; }
  if (price) usd += (inTok * price.input + outTok * price.output) / 1e6;
  return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: runaway ? 'MAX_TOKENS' : 'STOP', index: 0 }],
    usageMetadata: { promptTokenCount: inTok, candidatesTokenCount: outTok, totalTokenCount: inTok + outTok } }), { status: 200, headers: { 'content-type': 'application/json' } });
};

const { __setDomainsDirOverride } = await import('../src/brain/config.js'); __setDomainsDirOverride(DOMAINS);
const { default: express } = await import('express');
const { getModelPrice, getProviderInfo } = await import('../src/brain/llm.js');
const { duplicateCopy } = await import('../src/public/next/shared/ingest-queue-logic.js');
const app = express();
app.use('/api/ingest', (await import('../src/routes/ingest.js')).default);
const server = createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const API = `http://127.0.0.1:${server.address().port}/api/ingest`;
price = getModelPrice(getProviderInfo().model);

const quiet = async (fn) => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; try { return await fn(); } finally { console.error = e; console.warn = w; } };
let seq = 0;
function world() {
  const name = `d${++seq}`; const wiki = path.join(DOMAINS, name, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(wiki, f), { recursive: true });
  mkdirSync(path.join(DOMAINS, name, 'raw'), { recursive: true });
  writeFileSync(path.join(DOMAINS, name, 'CLAUDE.md'), '# Schema\n');
  writeFileSync(path.join(wiki, 'index.md'), '# Index\n\n| Page | Type | Summary |\n|---|---|---|\n'); writeFileSync(path.join(wiki, 'log.md'), '# Log\n');
  return { name, wiki, read: (rel) => { try { return readFileSync(path.join(wiki, rel), 'utf8'); } catch { return ''; } }, raw: (f) => path.join(DOMAINS, name, 'raw', f) };
}
async function post(fields, file) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  if (file) form.set('file', new Blob([file.text], { type: 'text/markdown' }), file.name);
  calls = []; usd = 0;
  return quiet(async () => {
    const res = await fetch(API, { method: 'POST', body: form });
    const text = await res.text();
    if (!/event-stream/.test(res.headers.get('content-type') || '')) return { status: res.status, body: JSON.parse(text) };
    const frames = text.split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));
    return { status: res.status, frames, done: frames.find((f) => f.type === 'done'), error: frames.find((f) => f.type === 'error') };
  });
}
const files = (w) => { const out = new Map(); const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else out.set(path.relative(path.dirname(w.wiki), f).split(path.sep).join('/'), readFileSync(f, 'utf8')); } }; walk(path.dirname(w.wiki)); return out; };
/** The press on the source's row, and the general check. */
async function press(w, extra = {}) {
  const was = files(w); const offer = (await recent(w)).find((r) => r.unwritten)?.unwritten;
  const r = await post({ domain: w.name, unwritten: 'summaries/harbour.md', ...(offer ? { shownUsd: String(offer.usdHigh) } : {}), ...extra });
  const now = files(w); const may = new Set([...(offer ? offer.pages.map((p) => `wiki/${p}`) : []), 'wiki/log.md', 'wiki/.raw-manifest.jsonl']);
  const other = [...new Set([...was.keys(), ...now.keys()])].filter((f) => was.get(f) !== now.get(f) && !may.has(f));
  eq(other, [], 'GENERAL: no other file of the domain changed, came or went');
  ok(now.get('wiki/log.md').startsWith(was.get('wiki/log.md').trimEnd()), 'GENERAL: log.md only grew');
  return r;
}
const recent = async (w) => (await (await quiet(() => fetch(`${API}/recent?domain=${w.name}`))).json()).recent;

const TEXT = 'The harbour office wrote a long report about boats and people. '.repeat(330);   // 20,790 characters
const FILE = { name: 'harbour.md', text: TEXT };
const PLAN = ['summaries/harbour.md', ...Array.from({ length: 25 }, (_, i) => `entities/p${i}.md`), ...Array.from({ length: 15 }, (_, i) => `concepts/c${i}.md`)];
const LINE = 'A fact of the harbour. '.repeat(50);
const content = (p) => (p.startsWith('summaries/') ? '# The harbour report\n\nSource: harbour.md\n\n## Key Takeaways\n- Boats matter\n' : `# ${p}\n\nTags: t\n\n## Key Facts\n- FACT ${p} holds\n- ${LINE}\n`);
const pagesOf = (list) => JSON.stringify({ pages: list.map((p) => ({ path: p, content: content(p), summary: `about ${p}` })) });
const planOf = (list) => JSON.stringify({ title: 'The harbour report', pages: list.map((p) => ({ path: p, summary: `The plan's line for ${p}` })) });
const badBatches = (a) => (!a.length ? planOf(PLAN) : a.length === 1 ? pagesOf(a) : 'not json');
const isStub = (w, p) => /Stub page/.test(w.read(p));
const stubsOf = (w) => PLAN.filter((p) => isStub(w, p));

const w = world();
script = badBatches;
const first = await post({ domain: w.name }, FILE);
const STUBS = stubsOf(w);

section('§1  Every batch reply unusable');
{
  eq([calls.length, STUBS.length], [17, 35], 'CONTROL: 17 calls (1 plan, 11 batches, 5 single pages), 35 of 41 pages are stubs');
  eq([...(first.done.unwritten || [])].sort(), [...STUBS].sort(), 'the result names the pages not written');
  const [row] = await recent(w);
  ok(row.unwritten && row.unwritten.count === 35, 'the source\'s row under Added recently says 35', row.unwritten);
  const u = row.unwritten || {};
  ok(u.filename === 'harbour.md' && u.usdLow > 0 && u.usdHigh > u.usdLow && u.runsOn && u.runsOn.modelLabel, 'with the price of writing them, and the model', u);
  ok(!JSON.stringify(u).includes(ROOT), 'and no path of this computer');
}

section('§2  The press');
{
  // On another model than the one that left them out, as the sentence suggests.
  process.env.LLM_MODEL = 'gemini-3.7-flash'; price = getModelPrice('gemini-3.7-flash');
  const { usdHigh } = (await recent(w))[0].unwritten || {};
  const mine = 'entities/p1.md';
  writeFileSync(path.join(w.wiki, mine), `${w.read(mine)}\nMY OWN LINE\n`);
  const before = new Map(PLAN.map((p) => [p, w.read(p)]));
  // A model that would plan other pages this time: the plan must not be asked for again.
  script = (a) => (a.length ? pagesOf(a) : planOf([...PLAN.slice(0, 9), 'entities/new-one.md']));
  const r = await press(w);
  ok(r.done, 'it runs without the file being chosen again', r);
  eq(calls.flat().sort(), [...STUBS].sort(), 'it asks for the 35 pages, once each, and for no plan');
  eq(calls.length, 9, 'in 9 calls');
  ok(usd > 0 && usd <= usdHigh, `the bill $${usd.toFixed(4)} is inside the price shown, up to $${Number(usdHigh).toFixed(4)}`);
  eq(stubsOf(w).length, 0, 'every page is written');
  ok(STUBS.every((p) => w.read(p).includes(`FACT ${p} holds`) && w.read(p).includes('[[summaries/harbour]]')), 'with its own text and the link back to the summary', w.read(STUBS[0]));
  eq(PLAN.filter((p) => !STUBS.includes(p) && w.read(p) !== before.get(p)), [], 'no page that had text changed by one byte, a line of the person\'s own included');
  ok(!readdirSync(path.join(w.wiki, 'entities')).includes('new-one.md'), 'and no other page appeared');
  ok(r.done && !r.done.unwritten && r.done.warnings.some((x) => /only for the 35 pages it had not written: 35 written, 0 still not/.test(x)), 'the result says 35 written', r.done && r.done.warnings);
  ok((await recent(w)).every((x) => !x.unwritten), 'and the row no longer says anything is missing');
  const { createHash } = await import('node:crypto');
  const { planRepeatIngest } = await import('../src/brain/ingest.js');
  const sha = createHash('sha256').update(TEXT).digest('hex');
  const model = first.done.tokenUsage.model;
  eq(r.done?.tokenUsage.model, 'gemini-3.7-flash', 'CONTROL: the press ran on the model picked now');
  eq([(await planRepeatIngest(w.name, sha, model)).kind, (await planRepeatIngest(w.name, sha, 'gemini-3.7-flash')).kind], ['nothing', 'other-model'], 'the press counts as no reading: the first model has nothing left to do, the second may still read the source');
  delete process.env.LLM_MODEL; price = getModelPrice(getProviderInfo().model);
}

section('§3  A press that fails again');
{
  const x = world(); script = badBatches; await post({ domain: x.name }, FILE);
  const { usdHigh } = (await recent(x))[0].unwritten || {};
  const r = await press(x);
  eq(calls.length, 14, 'nine batches and at most five single pages, no more');
  ok(usd <= usdHigh, `the bill $${usd.toFixed(4)} is inside the price shown, up to $${Number(usdHigh).toFixed(4)}`);
  eq((r.done?.unwritten || []).length, 30, 'five more are written, 30 are still not');
  const long = 'A'.repeat(1667 * 3.53);   // a batch reply of the size the price plans with, and useless
  script = () => long.slice(0, calls[calls.length - 1].length === 1 ? long.length / 4 : long.length);
  const at = (await recent(x)).find((q) => q.unwritten);
  eq(at && at.unwritten.count, 30, 'the row still offers them');
  if (!at) { console.log(`\n${passed} passed, ${failed} failed`); process.exit(1); }
  ok(at.unwritten.usdHigh < usdHigh, 'for less, since fewer are left');
  await press(x);
  ok(calls.length === 8 + 5 && usd <= at.unwritten.usdHigh, `nothing usable at all: ${calls.length} calls, $${usd.toFixed(4)} of up to $${at.unwritten.usdHigh.toFixed(4)}`);
  ok((await post({ domain: x.name }, FILE)).body.plan.kind === 'gaps', 'and adding the file again still fills them: a press is no second reading');
  // Many sources later the row is still there.
  const log = path.join(x.wiki, 'log.md');
  writeFileSync(log, `${readFileSync(log, 'utf8')}\n${Array.from({ length: 14 }, (_, i) => `## [2026-12-22] ingest | Later ${i}\nPages created or updated:\n  - summaries/l${i}.md\n`).join('\n')}`);
  const rows = await recent(x);
  eq([rows.length, rows.filter((q) => q.unwritten).length], [11, 1], 'fourteen sources later it is still listed, once');
}

section('§4  Nothing to write, or nothing to read');
{
  script = () => { throw new Error('no call is allowed here'); };
  const none = await post({ domain: w.name, unwritten: 'summaries/harbour.md' });
  ok(none.status === 409 && /Every page of this source is written/.test(none.body.error) && !calls.length, 'nothing left: no call', none);
  const y = world(); script = badBatches; await post({ domain: y.name }, FILE);
  for (const bad of ['../../secret.md', 'summaries/../../x.md', 'entities/p9.md', 'summaries/none.md']) {
    const r = await post({ domain: y.name, unwritten: bad });
    ok(r.status === 409 && !calls.length, `"${bad}" is refused`, r);
  }
  // A stub another source left, which this summary links to, is not this source's.
  writeFileSync(path.join(y.wiki, 'entities/pier.md'), '# pier\n\n> ⚠ **Stub page — AI failed to write this on add.**\n> The planned page summary is below. Add "pier.md" again to fix this,\n\nThe pier\n');
  writeFileSync(path.join(y.wiki, 'summaries/harbour.md'), y.read('summaries/harbour.md').replace('- [[p0]]', '- [[pier]]\n- [[p0]]'));
  ok(y.read('summaries/harbour.md').includes('[[pier]]') && (await recent(y))[0].unwritten?.count === 35, 'a stub of another source is not counted');
  writeFileSync(y.raw('harbour.md'), `${TEXT} A newer edition.`);
  const newer = (await recent(y))[0].unwritten || {};
  ok(newer.count === 35 && newer.filename === null && newer.source === 'harbour.md', 'another edition in raw/ is not read in its place: the row names the file to add', newer);
  rmSync(y.raw('harbour.md'));
  const gone = await post({ domain: y.name, unwritten: 'summaries/harbour.md' });
  ok(gone.status === 409 && /"harbour\.md" is not on this computer\. Add the file again/.test(gone.body.error) && !calls.length, 'the original is not here: said, and no call', gone);

  // Another document under the same name shares the summary: it never fills the first one's pages.
  const o = world(); script = badBatches; await post({ domain: o.name }, FILE);
  script = (a) => (a.length ? pagesOf(a) : planOf(['summaries/harbour.md', 'entities/goat.md']));
  await post({ domain: o.name, overwrite: 'true' }, { name: 'harbour.md', text: 'A wholly different text about mountains and goats. '.repeat(400) });
  const row = (await recent(o)).find((r) => r.unwritten)?.unwritten || {};
  ok(row.count === 35 && row.filename === null && row.otherVersion === true, 'another document has that name now: the 35 are still said, with no press', [row.count, row.filename]);
  const no = await post({ domain: o.name, unwritten: 'summaries/harbour.md' });
  ok(no.status === 409 && !calls.length && stubsOf(o).length === 35, 'and the route refuses, with no call', [no.status, calls.length, stubsOf(o).length]);
  script = (a) => (a.length ? pagesOf(a) : planOf(PLAN));
  await post({ domain: o.name, overwrite: 'true' }, FILE);
  ok(stubsOf(o).length === 0, 'the first document, added again, does fill them', stubsOf(o).length);
}

section('§5  The same file added again');
{
  const z = world(); script = badBatches; await post({ domain: z.name }, FILE);
  const rowPrice = ((await recent(z))[0].unwritten || {}).usdHigh;
  const ask = await post({ domain: z.name }, FILE);
  ok(ask.status === 409 && ask.body.plan.kind === 'gaps' && !calls.length, 'it asks first', ask);
  ok(ask.body.plan.estimate && Math.abs(ask.body.plan.estimate.usdHigh - rowPrice) < 1e-6, 'at the row\'s price', [ask.body.plan.estimate, rowPrice]);
  const copy = duplicateCopy(ask.body.plan);
  ok(/^35 pages of it could not be written before\. Only those pages are asked for: about \$0\.\d+/.test(copy.sentence) && copy.action === 'Write the 35 pages', 'and says the number and the price', copy);
  script = (a) => (a.length ? pagesOf(a) : planOf(PLAN.slice(0, 9)));
  await post({ domain: z.name, overwrite: 'true' }, FILE);
  ok(stubsOf(z).length === 0 && calls.length === 9 && calls.every((c) => c.length), 'then writes exactly those', calls);
  // The same bytes under another name: the pages belong to the summary that names them.
  const n = world(); script = badBatches; await post({ domain: n.name }, FILE);
  script = (a) => (a.length ? pagesOf(a) : planOf(PLAN.slice(0, 9)));
  await post({ domain: n.name, overwrite: 'true' }, { ...FILE, name: 'copy of harbour.md' });
  const other = world(); script = badBatches; await post({ domain: other.name }, FILE);
  const part = await post({ domain: other.name, overwrite: 'true' }, { ...FILE, name: 'copy of harbour.md' });
  eq([(part.done.unwritten || []).length, stubsOf(other).length], [30, 30], 'under another name too, what is still missing is counted from the summary that names it');
  ok(stubsOf(n).length === 0 && readdirSync(path.join(n.wiki, 'summaries')).length === 1, 'the same content under another name does so too, and makes no second summary', [readdirSync(path.join(n.wiki, 'summaries'))]);
}

const REAL = '---\ntype: entity\ntags: [type/entity]\n---\n# p20\n\nREAL PARAGRAPH written long ago by the person.\n\n## Definition\nREAL DEFINITION of p20.\n\n## Key Facts\n- REAL FACT one\n';
const write = (q, rel, text) => writeFileSync(path.join(q.wiki, rel), text);
const good = (a) => (a.length ? pagesOf(a) : planOf(PLAN));

section('§6  A page with text is never a stub');
{
  const a = world(); write(a, 'entities/p20.md', REAL);
  script = badBatches; const r = await post({ domain: a.name }, FILE);
  eq(a.read('entities/p20.md'), REAL, 'a page that was there before the source, and that the source planned, gets no stub: byte-identical');
  ok(r.done.unwritten.length === 34 && !r.done.unwritten.includes('entities/p20.md'), 'it is not counted as not written', r.done.unwritten.length);
  ok(r.done.warnings.some((x) => /^Page "entities\/p20\.md" already has text, and the AI wrote nothing for it from this source/.test(x)) && !r.done.warnings.some((x) => /wrote a stub for the other 35/.test(x)), 'and it is said that it got nothing new', r.done.warnings);
  script = good; await press(a);
  ok(!calls.flat().includes('entities/p20.md') && a.read('entities/p20.md') === REAL && stubsOf(a).length === 0, 'the press does not ask for it');

  // Text under the banner, in every place a person or an agent would put it.
  const b = world(); script = badBatches; await post({ domain: b.name }, FILE);
  const mine = {
    'entities/p10.md': (t) => `${t}\nMY OWN PARAGRAPH\n\n## Definition\nMY OWN DEFINITION\n`,
    'entities/p11.md': (t) => t.replace('## Related\n', '## Related\n- [[my-page]] MY OWN LINK\n'),
    'entities/p12.md': (t) => t.replace(/\n(?=\n## Related)/, '\nMY ONE LINE\n'),
    'entities/p13.md': (t) => t.replace('tags: [stub, type/entity]', 'tags: [stub, my-tag, type/entity]'),
    'entities/p14.md': (t) => t.replace('# p14', '# My better title'),
    'entities/p15.md': (t) => t.replace('---\n', '---\naliases: [mine]\n'),
    'entities/p16.md': (t) => `${REAL}\n${t.slice(t.indexOf('> ⚠'))}`,   // what v4.21.1 left in an existing page
  };
  for (const [p, f] of Object.entries(mine)) { const was = b.read(p); write(b, p, f(was)); if (b.read(p) === was) throw new Error(`fixture: ${p} did not change`); }
  const kept = Object.keys(mine).map((p) => b.read(p));
  const offer = (await recent(b))[0].unwritten;
  eq([offer.count, offer.pages.filter((p) => mine[p])], [28, []], 'seven stubs somebody wrote in are no longer counted (a paragraph, a link, one line, a tag, a title, an alias, an old merged-in banner)');
  // One more is written while the press runs, one is deleted.
  script = (l) => { if (calls.length === 1) { write(b, 'concepts/c13.md', `${b.read('concepts/c13.md')}\nWRITTEN MEANWHILE\n`); rmSync(path.join(b.wiki, 'concepts/c12.md')); } return pagesOf(l); };
  const during = await post({ domain: b.name, unwritten: 'summaries/harbour.md' });
  eq(Object.keys(mine).map((p) => b.read(p)), kept, 'and the press leaves each as it was, byte for byte');
  ok(/WRITTEN MEANWHILE/.test(b.read('concepts/c13.md')) && !/FACT/.test(b.read('concepts/c13.md')) && !b.read('concepts/c12.md'), 'text typed while the press runs is kept, a page deleted meanwhile stays deleted');
  ok(during.done.warnings.some((x) => /26 written, 0 still not/.test(x)) && during.done.warnings.some((x) => /"concepts\/c12\.md" was deleted meanwhile/.test(x)), 'and both are said', during.done.warnings);

  // The stubs of v4.21.1 and before: the plan's line stood as plain text under the banner.
  const c = world(); script = badBatches; await post({ domain: c.name }, FILE);
  const old = (p) => c.read(p).replace(/\n> Planned: (.*)\n/, '\n\n$1\n');
  write(c, 'entities/p10.md', old('entities/p10.md'));
  write(c, 'entities/p11.md', old('entities/p11.md').replace(/The plan's line for .*/, 'MY LINE in place of the plan'));
  ok(/\n\nThe plan's line for entities\/p10\.md\n/.test(c.read('entities/p10.md')) && /MY LINE/.test(c.read('entities/p11.md')), 'CONTROL: two stubs in the old form, one with the person\'s own line');
  script = good; await press(c);
  ok(/FACT entities\/p10\.md/.test(c.read('entities/p10.md')) && /MY LINE/.test(c.read('entities/p11.md')) && isStub(c, 'entities/p11.md'), 'the first is written, the second is left alone');

  // Adding the file again takes the same care.
  const d = world(); script = badBatches; await post({ domain: d.name }, FILE);
  write(d, 'entities/p10.md', `${d.read('entities/p10.md')}\nMY OWN PARAGRAPH\n`); const own = d.read('entities/p10.md');
  script = good; await post({ domain: d.name, overwrite: 'true' }, FILE);
  eq(d.read('entities/p10.md'), own, 'adding the file again leaves it as it was too');

  // A new edition fails whole: the summary that has text keeps it, and still lists what is missing.
  const e = world(); script = good; await post({ domain: e.name }, FILE);
  script = (l) => (l.length ? 'not json' : planOf(['summaries/harbour.md', 'entities/n1.md', 'entities/p3.md']));
  const ed = await post({ domain: e.name, overwrite: 'true' }, { ...FILE, text: `${TEXT} A new edition.` });
  ok(/Boats matter/.test(e.read('summaries/harbour.md')) && !/Stub/.test(e.read('summaries/harbour.md')) && !/Stub/.test(e.read('entities/p3.md')), 'a summary with text gets no banner either', e.read('summaries/harbour.md'));
  eq(ed.done.unwritten, ['entities/n1.md'], 'and the one page that is really missing is offered');
}

section('§7  The price holds');
{
  for (const n of [35, 5, 2, 1]) {
    const a = world(); script = badBatches; await post({ domain: a.name }, FILE);
    for (const p of stubsOf(a).slice(n)) rmSync(path.join(a.wiki, p));
    const { usdHigh } = (await recent(a))[0].unwritten;
    let first = true;
    script = (l) => { if (n === 35 && first) { first = false; return pagesOf(l); } return null; };
    const r = await press(a);
    ok(usd <= usdHigh * 1.2 && usd > usdHigh * 0.5, `${n} pages, every reply as long as it may be: $${usd.toFixed(4)}, ${(usd / usdHigh).toFixed(2)} times the $${usdHigh.toFixed(4)} shown, in ${calls.length} calls`);
    if (n !== 35) continue;
    const said = r.done.warnings.find((x) => /^Stopped at the limit: \$0\.\d+ was spent, and one more call could have passed \$0\.\d+, 120% of the \$0\.\d+ shown\. What was written is kept\.$/.test(x));
    ok(said && Math.abs(Number(said.match(/\$(\S+) was/)[1]) - r.done.spent.usd) < 1e-4, 'it says why it stopped, with what was really spent', r.done.warnings);
    ok(stubsOf(a).length === 31 && r.done.unwritten.length === 31, 'the four pages it got are kept, 31 are left');
    const at = (await recent(a)).find((q) => q.unwritten);
    ok(at.unwritten.count === 31 && at.unwritten.lastTry?.stopped === true, 'and the row still offers them and knows the last try stopped', at.unwritten);
    // A lower price shown counts, not a new estimate.
    script = () => null; await press(a, { shownUsd: '0.02' });
    ok(usd <= 0.024 && calls.length >= 1, `shown $0.02, spent $${usd.toFixed(4)}`);
  }
  const dear = world(); script = badBatches; await post({ domain: dear.name }, FILE);
  const { usdHigh: own } = (await recent(dear))[0].unwritten;
  script = () => null; await press(dear, { shownUsd: '100' });
  ok(usd > 0 && usd <= own * 1.2, `a press that says $100 was shown is held to the app's own $${own.toFixed(4)}: $${usd.toFixed(4)}`);
  const b = world(); script = badBatches; await post({ domain: b.name }, FILE);
  const long = 'A sentence of real text about the harbour. '.repeat(60);
  script = (l) => JSON.stringify({ pages: l.map((p) => ({ path: p, content: `# ${p}\n\n## Definition\n${long}\n\n## Key Facts\n- one\n`, summary: 's' })) });
  const r = await press(b);
  ok(!r.done.unwritten && calls.length === 9, 'CONTROL: good pages a little dearer than planned are all written', [calls.length, usd]);
}

section('§8  Only the pages asked for');
{
  const a = world(); script = badBatches; await post({ domain: a.name }, FILE);
  write(a, 'entities/p11.md', '# p11\n\nThe person rewrote this page.\n');
  rmSync(path.join(a.wiki, 'entities/p12.md'));
  const extra = ['entities/zzz-new.md', 'entities/p11.md', 'entities/p12.md', 'entities/p1.md', 'summaries/harbour.md', 'index.md'];
  script = (l) => JSON.stringify({ pages: [...l.map((p) => ({ path: p.replace('concepts/c5.md', 'entities/C-5'), content: content(p), summary: 's' })), ...extra.map((p) => ({ path: p, content: `# INTRUDER\n\n## Key Facts\n- INTRUDER\n`, summary: 'x' }))] });
  const { count } = (await recent(a))[0].unwritten;
  const r = await press(a);
  eq(count, 33, 'a stub that was deleted, or rewritten, is not counted');
  ok(![...files(a)].some(([f, t]) => /INTRUDER/.test(t) && f !== 'wiki/log.md') && !a.read('entities/zzz-new.md') && !a.read('entities/p12.md'), 'nothing nobody asked for is on disk, and the deleted stub stays deleted');
  ok(r.done.warnings.some((x) => /^The AI also sent 6 pages nobody asked for \(.*which were left out\.$/.test(x)) && r.done.warnings.some((x) => /33 written, 0 still not\. No other page changed/.test(x)), 'the result says so, and counts 33', r.done.warnings);
  ok(/FACT concepts\/c5\.md/.test(a.read('concepts/c5.md')), 'a page that came back under another spelling is the page asked for');
}
{
  // What a person took away stays away: a row of index.md, a link back to the summary. And a
  // page of the same name in the other folder is another page.
  const a = world(); script = (l) => (l.length ? 'not json' : planOf(PLAN)); await post({ domain: a.name }, FILE);
  write(a, 'index.md', a.read('index.md').split('\n').filter((l) => !/\[\[p14[\]|]/.test(l)).join('\n'));
  write(a, 'entities/p5.md', '# p5\n\nRewritten by the person, with no link back.\n');
  write(a, 'concepts/p14.md', '---\ntype: concept\ntags: [type/concept]\n---\n# p14\n\nAnother page of that name.\n');
  ok(!/p14\b/.test(a.read('index.md')), 'CONTROL: the row is gone');
  script = good; const r = await press(a);
  ok(stubsOf(a).length === 0 && /Boats matter/.test(a.read('summaries/harbour.md')) && /FACT entities\/p14\.md/.test(a.read('entities/p14.md')), 'all 40 are written, the summary too', r.done && r.done.warnings);
}

server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
