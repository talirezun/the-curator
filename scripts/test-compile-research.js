#!/usr/bin/env node
/**
 * test-compile-research.js — Keep your research (CN-26.1, 2026-12-06): Save to
 * your wiki with `shape: 'research-page' | 'full'`.
 *
 *   §1 FULL IS BYTE-IDENTICAL: the compile prompt of a conversation with no
 *      selection, in all three ladder modes, has the sha it had on 1ccaea77; the
 *      estimate's full prompt is the full prompt.
 *   §2 THE TRANSCRIPT (T15): a question asked about selected pages says so with
 *      [[links]] (both shapes); under research-page each answer lists "Pages
 *      quoted:" from its VALIDATED citedPages still on disk — never a raw
 *      citation string, never a page that is gone.
 *   §3 THE ESTIMATE (T16): research-page prices the research prompt (system +
 *      prompt, as sent) and a one-page output; full is unchanged.
 *   §4 ONE WRITE PATH (T14): the research page goes through writePage (front
 *      matter, a change record) → ensurePagesInIndex (a row in index.md) → log;
 *      only the summary is written (an extra page or index.md from the model is
 *      dropped and said); the run is ONE call and never escalates.
 *   §5 LINKS GROUNDED (T15): every [[link]] the saved page writes reaches a page
 *      or is in `notLinked`; every quoted page on disk is linked (added under
 *      "Pages quoted" when the model did not); a page that is gone is
 *      'not-on-disk'. The outcome event carries `research`.
 *   §6 THE ROUTES: `shape` other than full / research-page → 400 on both.
 */
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { startHarness } from './test-helpers/pinned-harness.mjs';

const H = await startHarness();
const compile = await import('../src/brain/compile.js');
const est = await import('../src/brain/compile-estimate.js');
const { compileOutcomeEvent } = await import('../src/routes/compile.js');
const { default: compileRouter } = await import('../src/routes/compile.js');
const { readSchema } = await import('../src/brain/files.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const sha = (s) => createHash('sha256').update(s).digest('hex');

section('§1 full is byte-identical');
{
  const conv = { title: 'Koji questions', messages: [
    { role: 'user', content: 'What is koji?' },
    { role: 'assistant', content: 'A mould [source: entities/koji.md].', citations: ['entities/koji.md'], citedPages: ['entities/koji.md'] },
    { role: 'user', content: 'And miso?' },
    { role: 'assistant', content: 'Made with koji [source: summaries/wild-miso.md].', citations: ['summaries/wild-miso.md'], citedPages: ['summaries/wild-miso.md'] }] };
  const ex = { entities: ['koji.md', 'cellar.md'], concepts: ['fermentation.md'] };
  // computed on 1ccaea77 — do not regenerate to make this green
  const PIN = { full: '7ad52c54add4ee91c31332582b998f07198f0f9a3ca17376f7667217bdc4eea8', concise: '57a27370572b17fda11577bc5dedf0be9fdbf248e92a088917b180bf3dd2e045', 'summary-only': '462f4cc78066b4cc9457672861e02d237b5febfa63e42c69d67726ae1a35736b' };
  for (const mode of Object.keys(PIN)) {
    ok(sha(compile.buildCompilePrompt({ today: '2026-12-06', existingFiles: ex, conversation: conv, summaryPath: 'summaries/koji-questions-2026-12-06-abcd.md', mode })) === PIN[mode],
      `★ the ${mode} compile prompt is byte-identical`);
  }
}

// ── a conversation with a selection, quoted pages, a raw citation and a page that will be gone ──
const D = 'fermentation';
const W = path.join(H.DOM, D, 'wiki');
writeFileSync(path.join(W, 'entities', 'zz-gone.md'), '---\ntype: entity\n---\n# Gone soon\n\nA page that will be deleted.\n');
const listing = (await import('node:fs')).readdirSync(path.join(W, 'entities')).filter((n) => n !== 'zz-gone.md').sort();
const A = `entities/${listing[3]}`, B = `entities/${listing[5]}`, C = 'entities/zz-gone.md';
const S = (await import('node:fs')).readdirSync(path.join(W, 'summaries')).sort()[2];
const SUMM = `summaries/${S}`;
H.answer = `First [source: ${A}] and [source: ${C}] and a note [source: foundations/x.md].`;
const t1 = await H.post(`/chat/${D}`, { message: 'What is in the cellar pages?' });
const ID = t1.json.conversationId;
H.answer = `The selection says [source: ${B}] and [source: ${SUMM}].`;
await H.post(`/chat/${D}`, { message: 'How do these relate?', conversationId: ID, pinned: { pages: [B, SUMM], origin: 'map-lasso' } });
unlinkSync(path.join(W, 'entities', 'zz-gone.md'));
const conv = JSON.parse(readFileSync(path.join(H.DOM, D, 'conversations', `${ID}.json`), 'utf8'));
const pre = await compile.precheckCompile(D, ID);
const ex = { entities: (await import('node:fs')).readdirSync(path.join(W, 'entities')).filter((x) => x.endsWith('.md')),
  concepts: (await import('node:fs')).readdirSync(path.join(W, 'concepts')).filter((x) => x.endsWith('.md')) };
const quoted = compile.quotedPages(D, conv.messages);

section('§2 the transcript');
{
  ok(conv.messages[0].role === 'user' && conv.messages[1].citedPages.includes(C) && conv.messages[1].citations.includes('foundations/x.md'), 'PRECONDITION: the first answer quoted A, the soon-gone C and a non-page');
  ok(JSON.stringify(quoted.gone) === JSON.stringify([C]) && quoted.onDisk.includes(A) && quoted.onDisk.includes(B) && quoted.onDisk.includes(SUMM), 'quotedPages: on disk vs gone', JSON.stringify(quoted));
  const full = compile.buildCompilePrompt({ today: pre.today, existingFiles: ex, conversation: conv, summaryPath: pre.summaryPath, mode: 'full' });
  const research = compile.buildCompilePrompt({ today: pre.today, existingFiles: ex, conversation: conv, summaryPath: pre.summaryPath, mode: 'research-page', quotedOnDisk: new Set(quoted.onDisk) });
  const link = compile.wikiLinkOf;
  const asked = `User (asked about 2 pages selected on the map: ${link(B)}, ${link(SUMM)}): How do these relate?`;
  ok(full.includes(asked) && research.includes(asked), '★ a question about selected pages says so, with [[links]], in both shapes');
  ok(link(SUMM) === `[[summaries/${S.replace(/\.md$/, '')}]]` && link(A) === `[[${listing[3].replace(/\.md$/, '')}]]`, 'a summary keeps its folder in the link, an entity is bare');
  ok(!full.includes('Pages quoted:'), 'full lists no quoted pages');
  ok(research.includes(`Pages quoted: ${link(A)}\n`) || research.includes(`Pages quoted: ${link(A)}`), 'research-page: the first answer lists A');
  ok(research.includes(`Pages quoted: ${link(B)}, ${link(SUMM)}`), 'research-page: the second answer lists its two quoted pages');
  ok(!/Pages quoted:[^\n]*foundations/.test(research) && !research.includes('[[x]]'), '★ a raw citation string (not a validated page) is never listed', research.match(/Pages quoted:[^\n]*/g));
  ok(!research.includes(link(C).slice(0, -2) + ']]') || !/Pages quoted:[^\n]*zz-gone/.test(research), '★ a quoted page that is gone is not listed');
  ok(research.includes('as ONE research') && !research.includes('a previous\nattempt produced too much output'), 'research-page: one page, and no false "previous attempt" claim');
}

section('§3 the estimate');
{
  const schema = await readSchema(D);
  const f = await est.estimateCompileCost(D, ID);
  const f2 = await est.estimateCompileCost(D, ID, { shape: 'full' });
  const r = await est.estimateCompileCost(D, ID, { shape: 'research-page' });
  const fullPrompt = compile.buildCompilePrompt({ today: pre.today, existingFiles: ex, conversation: conv, summaryPath: pre.summaryPath, mode: 'full' });
  const resPrompt = compile.buildCompilePrompt({ today: pre.today, existingFiles: ex, conversation: conv, summaryPath: pre.summaryPath, mode: 'research-page', quotedOnDisk: new Set(quoted.onDisk) });
  ok(f.domainContext.promptChars === schema.length + fullPrompt.length, 'full: the estimate prices the full prompt');
  ok(JSON.stringify(f) === JSON.stringify(f2), 'shape full = no shape, byte for byte');
  ok(r.domainContext.promptChars === schema.length + resPrompt.length, '★ research-page: the estimate prices the research prompt as sent', `${r.domainContext.promptChars} vs ${schema.length + resPrompt.length}`);
  const out = est.researchOutputTokens(r.conversation.transcriptChars);
  ok(r.estimate.outputTokensLow === out.low && r.estimate.outputTokensHigh === out.high && out.high < est.estimateOutputTokens(r.conversation.transcriptChars).high,
    '★ research-page: a one-page output, below the full compile\'s high end', JSON.stringify(out));
  ok(r.estimate.usdHigh !== null && f.estimate.usdHigh !== null && r.estimate.usdHigh < f.estimate.usdHigh, 'research-page costs less than full (priced model)', `${r.estimate.usdHigh} vs ${f.estimate.usdHigh}`);
  ok(!/retries with a shorter extraction/.test(r.estimate.basis) && /never retries/.test(r.estimate.basis), 'its basis does not promise the ladder');
  ok(JSON.stringify(Object.keys(r).sort()) === JSON.stringify(Object.keys(f).sort()), 'the same body keys for both shapes');
}

section('§4 one write path · §5 links grounded');
{
  const calls = [];
  const reply = (pages) => async (system, prompt) => { calls.push(prompt); return JSON.stringify({ title: 'Research: cellars', pages }); };
  const indexBefore = readFileSync(path.join(W, 'index.md'), 'utf8');
  const res = await compile.compileConversation(D, ID, () => {}, {
    shape: 'research-page',
    generateText: reply([
      { path: pre.summaryPath, summary: 'Research on cellars.', content: `# Research: cellars\n\nTags: research\n\n## Key Takeaways\n- See ${compile.wikiLinkOf(A)} and [[no-such-page-here]].\n` },
      { path: 'entities/brand-new-thing.md', summary: 'x', content: '# New\n' },
      { path: 'index.md', summary: 'x', content: '# hijacked index\n' },
    ]),
  });
  ok(res.ok === true, 'the research page is saved', JSON.stringify(res).slice(0, 300));
  ok(calls.length === 1 && calls[0].includes('as ONE research'), '★ ONE call, the research prompt');
  ok(JSON.stringify(res.pagesWritten) === JSON.stringify([pre.summaryPath]), '★ only the research page is written', JSON.stringify(res.pagesWritten));
  ok(!existsSync(path.join(W, 'entities', 'brand-new-thing.md')), 'the model\'s extra page is not written');
  ok(res.warnings.some((w) => /other page/.test(w)), 'and that is said', JSON.stringify(res.warnings));
  const idx = readFileSync(path.join(W, 'index.md'), 'utf8');
  ok(!idx.includes('hijacked') && idx.startsWith(indexBefore.split('\n')[0]), '★ index.md never comes from the model');
  ok(idx.includes(pre.summaryPath.replace(/^summaries\//, '').replace(/\.md$/, '')), '★ ensurePagesInIndex gave the research page its index row');
  const written = readFileSync(path.join(W, pre.summaryPath), 'utf8');
  ok(written.startsWith('---\n') && /\ntype: summary/.test(written.split('\n---')[0]), '★ written through writePage (its front matter)', written.slice(0, 120));
  ok(res.changes.some((c) => c && c.canonPath === pre.summaryPath), 'writePage\'s change record is in the outcome');
  ok(/compile \| Research: cellars/.test(readFileSync(path.join(W, 'log.md'), 'utf8')), 'the log has the compile');
  const R = res.research;
  ok(R && R.path === pre.summaryPath && R.title === 'Research: cellars', 'the outcome names the research page', JSON.stringify(R));
  for (const p of quoted.onDisk) ok(R && R.linksTo.includes(p), `★ the quoted page ${p} is linked`);
  ok(/## Pages quoted/.test(written) && written.includes(compile.wikiLinkOf(B)), 'the quoted pages the model did not link were added under "Pages quoted"');
  ok(R && R.notLinked.some((n) => n.path === C && n.reason === 'not-on-disk'), '★ the quoted page that is gone: not-on-disk');
  ok(R && R.notLinked.some((n) => n.path === 'no-such-page-here' && n.reason === 'not-on-disk'), '★ a link the model wrote that reaches no page: listed');
  const links = [...written.matchAll(/\[\[([^\]|#\n]+?)(\|[^\]]+)?\]\]/g)].map((m) => m[1].trim());
  const grounded = links.every((raw) => {
    const cands = raw.includes('/') ? [raw + '.md'] : [`entities/${raw}.md`, `concepts/${raw}.md`];
    return cands.some((c) => existsSync(path.join(W, c))) || R.notLinked.some((n) => n.path === raw);
  });
  ok(grounded, '★ every [[link]] the page writes resolves, or is in notLinked', JSON.stringify(links));
  const ev = compileOutcomeEvent(res);
  ok(ev.type === 'done' && JSON.stringify(ev.research) === JSON.stringify(R), 'the outcome event carries `research`');
  ok(!('research' in compileOutcomeEvent({ ok: true, title: 't', pagesWritten: [], changes: [], warnings: [] })), 'a full compile\'s event has no `research`');

  // never escalates
  const t3 = await H.post(`/chat/${D}`, { message: 'One more question about cellars?', conversationId: ID });
  ok(t3.status === 200, 'PRECONDITION: the conversation grew (a fresh compile path)');
  let n = 0;
  const big = await compile.compileConversation(D, ID, () => {}, { shape: 'research-page', generateText: async () => { n++; throw new Error('Response hit the output token limit'); } });
  ok(n === 1 && big.ok === false && /one research page/.test(big.error), '★ research-page: an output-limit failure is ONE call, never a larger mode', `${n} ${JSON.stringify(big)}`);
  let m = 0;
  await compile.compileConversation(D, ID, () => {}, { generateText: async () => { m++; throw new Error('Response hit the output token limit'); } });
  ok(m === 3, 'CONTROL: full still walks its ladder (3 rungs)', m);
}

section('§6 the routes');
{
  const express = (await import('express')).default;
  const app = express();
  app.use(express.json());
  app.use('/api/compile', compileRouter);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}/api/compile`;
  const e1 = await fetch(`${base}/estimate?domain=${D}&conversationId=${ID}&shape=poster`);
  ok(e1.status === 400, 'GET estimate: an unknown shape → 400');
  const e2 = await fetch(`${base}/estimate?domain=${D}&conversationId=${ID}&shape=research-page`);
  const b2 = await e2.json();
  ok(e2.status === 200 && b2.estimate && b2.estimate.outputTokensHigh === est.researchOutputTokens(b2.conversation.transcriptChars).high, 'GET estimate: shape research-page is priced as one page');
  const e3 = await fetch(`${base}/estimate?domain=${D}&conversationId=${ID}`);
  const b3 = await e3.json();
  const direct = await est.estimateCompileCost(D, ID);
  ok(e3.status === 200 && b3.estimate.basis === direct.estimate.basis && b3.estimate.usdHigh === direct.estimate.usdHigh, 'GET estimate: no shape = full');
  const p1 = await fetch(`${base}/conversation`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domain: D, conversationId: ID, shape: 'poster' }) });
  ok(p1.status === 400, 'POST conversation: an unknown shape → 400 (before anything is streamed)');
  await new Promise((r) => server.close(r));
}

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
