#!/usr/bin/env node
/**
 * test-exact-doors.js — v4.22.0's ACCEPTANCE (owner, 2026-12-22): two doors in, two doors out.
 *
 *   IN   (a) the app reads a file (ingestFile, the model's reply fixed)
 *        (b) an agent writes through the MCP (compile_to_wiki)
 *   OUT  (c) Ask, up to the prompt, the read frame and the quoted pages the Map lights
 *        (d) an agent through the MCP (search_wiki, then get_node)
 * The same set of exact details goes in through each door, into a small brain and into
 * one of 3,500 pages, and is asked for in OTHER written forms and words. A planner that
 * opens the wrong pages is the worst case, and the one played here. A detail comes back
 * exactly as it was written, or nothing pretends to have it.
 *
 * No network, no spend, synthetic data.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { startHarness } from './test-helpers/pinned-harness.mjs';

const H = await startHarness();
const chat = await import('../src/brain/chat.js');
const { ingestFile } = await import('../src/brain/ingest.js');
const { PLANNER_SYSTEM } = await import('../src/brain/chat-plan.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js');
const { invalidateGraph } = await import('../mcp/graph.js');
const { searchWikiHandler } = await import('../mcp/tools/search.js');
const { getNodeHandler } = await import('../mcp/tools/nodes.js');
const { compileToWikiHandler } = await import('../mcp/tools/compile.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : ''}`);
}
const J = JSON.stringify;
const quiet = async (fn) => {
  const was = ['error', 'warn', 'log'].map((n) => [n, console[n]]);
  for (const [n] of was) console[n] = () => {};
  try { return await fn(); } finally { for (const [n, f] of was) console[n] = f; }
};

// ── the details: as written in the source, and asked for another way ─────
const detailsOf = (who, no = who.startsWith('Odrin') ? 'AB-1047' : 'AB-2093') => [
  { line: `${who} pays 1.250 EUR a year for its furnace licence.`, exact: '1.250 EUR a year', q: `How much is the furnace licence of ${who}?`, kw: `${who} furnace licence 1250` },
  { line: `${who} moved to Brno on 8 March 2024.`, exact: '8 March 2024', q: `What did ${who} do on 2024-03-08?`, kw: `${who} 2024-03-08` },
  { line: `Breakage at ${who} fell 12.5% in the 2025 season.`, exact: '12.5% in the 2025 season', q: `When did breakage at ${who} fall 12.5 percent?`, kw: `${who} breakage 12.5 percent` },
  { line: `${who} runs kiln firmware v3.98.2.`, exact: 'v3.98.2', q: `Which firmware version does the kiln of ${who} run?`, kw: `${who} firmware 3.98.2` },
  { line: `The founder of ${who} is Žiga Čop, member no. ${no}.`, exact: `Žiga Čop, member no. ${no}`, q: `What is the member number of Ziga Cop, founder of ${who}?`, kw: `Ziga Cop ${no}` },
];
const absentOf = (who) => [[`How much did ${who} pay for insurance in Zanzibar?`, 'Zanzibar'], ['Which place recorded 7,777 visitors?', '7,777'], ['What happened on 1 January 1999?', '1 January 1999']];
const slugOf = (who) => who.toLowerCase().replace(/ /g, '-');

function newDomain(name, filler) {
  const dd = path.join(H.DOM, name);
  for (const d of ['wiki/entities', 'wiki/concepts', 'wiki/summaries', 'raw', 'conversations']) mkdirSync(path.join(dd, d), { recursive: true });
  writeFileSync(path.join(dd, 'CLAUDE.md'), `# Domain: ${name}\n`);
  writeFileSync(path.join(dd, 'wiki', 'index.md'), '# Index\n\n| Page | Type | Summary |\n|---|---|---|\n');
  writeFileSync(path.join(dd, 'wiki', 'log.md'), '# Log\n\n');
  const topics = ['glass', 'timber', 'grain', 'paper', 'copper', 'wool', 'salt', 'clay'];
  for (let i = 0; i < filler; i++) {
    const t = topics[i % 8]; const u = topics[(i * 3 + 1) % 8];
    writeFileSync(path.join(dd, 'wiki', ['entities', 'concepts', 'summaries'][i % 3], `${t}-${u}-${i}.md`),
      `# ${t[0].toUpperCase()}${t.slice(1)} and ${u} ${i}\n\nThe ${t} trade paid ${100 + i} EUR a year for its licence and ${u} fell ${(i % 40) + 0.5}% in the ${2010 + (i % 16)} season.\n\n- A kiln, a furnace and a founder are named here in passing.\n- The ${t} firmware question stays open.\n`);
  }
}

const isPlan = (c) => c.system === PLANNER_SYSTEM;
const st = createStorageAdapter({ domainsPath: H.DOM });
const entityOf = (who, details) => `# ${who}\n\nA workshop.\n\n${details.slice(2).map((d) => `- ${d.line}`).join('\n')}\n`;
const summaryOf = (who, details) => `## Key Takeaways\n- A workshop and its year.\n\n## Key Facts\n${details.slice(0, 2).map((d) => `- ${d.line}`).join('\n')}\n\n## Entities Mentioned\n- [[${slugOf(who)}]]\n`;

/** The source both doors get: one detail stands in it and on no page (the 417 cracks). */
const sourceOf = (who, details) => `# Report on ${who}\n\n${details.map((d) => d.line).join('\n\n')}\n\nThe night shift of ${who} counted 417 cracks.\n`;

async function app(domain, who, details) {
  const slug = slugOf(who);
  const src = path.join(H.TMP, `${slug}-report.md`);
  writeFileSync(src, sourceOf(who, details));
  const llm = async () => J({ title: `Report on ${who}`, pages: [
    { path: `summaries/${slug}-report.md`, content: `# Report on ${who}\n\nSource: ${slug}-report.md\n\n${summaryOf(who, details)}` },
    { path: `entities/${slug}.md`, content: entityOf(who, details) },
  ], index: '' });
  await quiet(() => ingestFile(domain, src, `${slug}-report.md`, false, null, { llm }));
}
async function agent(domain, who, details) {
  const r = await quiet(() => compileToWikiHandler({ domain, title: `Notes on ${who}`, summary_content: summaryOf(who, details), source_text: sourceOf(who, details),
    additional_pages: [{ path: `entities/${slugOf(who)}.md`, content: entityOf(who, details) }] }, st));
  ok(r && r.ok !== false, `${domain}: compile_to_wiki took the pages`, J(r));
  ok(r.source_check && J(r.source_check.missing_lines.flatMap((l) => l.details)) === '["417"]', `★ ${domain}: the agent is told the one detail it left on no page`, J(r.source_check));
}

for (const [size, filler] of [['small', 0], ['3,500 pages', 3500]]) {
  const domain = filler ? 'bigbrain' : 'smallbrain';
  newDomain(domain, filler);
  for (const [door, send, who] of [['the app', app, 'Odrin Works'], ['an agent', agent, 'Pellin Mill']]) {
    const details = detailsOf(who);
    await send(domain, who, details);
    const at = `${size}, in by ${door}`;
    let slowest = 0;
    for (const d of details) {
      // (c) Ask: the planner opens three wrong pages; the answer quotes the page the line names
      let cited = null;
      H.calls.length = 0;
      H.answer = (c) => {
        if (isPlan(c)) return J({ open: [...c.prompt.matchAll(/^\[(\d+)\] S · (?!Report|Notes)/gm)].slice(0, 3).map((m) => ({ id: Number(m[1]), why: 'wrong on purpose' })), by: 'relevance' });
        const from = c.prompt.indexOf(chat.DETAIL_HEADER);
        const row = from < 0 ? null : c.prompt.slice(from).split('\n').find((l) => l.includes(d.exact));
        cited = row ? (/\[source: ([^\]]+)\]/.exec(row) || [])[1] : null;
        return cited ? `It is ${d.exact} [source: ${cited}].` : 'It is not in your notes.';
      };
      const t0 = performance.now();
      const s = await H.sse(domain, { message: d.q });
      slowest = Math.max(slowest, performance.now() - t0);
      const done = s.frames.find((f) => f.type === 'done') || {};
      const read = s.frames.find((f) => f.type === 'read') || {};
      ok(cited && done.read.pageChars <= 60000, `★ ${at} → Ask: "${d.q}" hands the answer "${d.exact}", exactly`, J([cited, H.calls.length]));
      ok(cited && (read.pages || []).includes(cited) && (done.citedPages || []).length === 1 && (done.readPaths || []).includes(cited), `★ ${at} → the Map: the quoted page is read, quoted and lit ("${d.exact}")`, J([cited, done.citedPages]));
      // (d) an agent: the line, then its page
      invalidateGraph();
      const r = await searchWikiHandler({ query: d.kw, domain }, st);
      const line = (r.exact_lines || []).find((l) => l.line.includes(d.exact));
      ok(line, `★ ${at} → the MCP: search_wiki "${d.kw}" gives "${d.exact}", exactly`, J([r.exact_lines, (r.results || []).slice(0, 2)]));
      const node = line ? await getNodeHandler({ slug: line.path.split('/').pop().replace(/\.md$/, ''), domain }, st) : null;
      ok(node && node.body && node.body.includes(d.line), `${at} → the MCP: get_node on that page holds the whole line`, J([line, node && (node.body || node)]));
    }
    for (const [q, term] of absentOf(who)) {
      H.calls.length = 0;
      H.answer = (c) => (isPlan(c) ? J({ open: [{ id: 1, why: 'x' }], by: 'relevance' }) : 'It is not in your notes.');
      await H.sse(domain, { message: q });
      const p = H.calls[H.calls.length - 1].prompt;
      ok(p.includes(chat.ABSENT_RULE([term])), `★ ${at}: not in the brain → the answer is told so: "${term}"`, p.slice(-1500));
      const from = p.indexOf(chat.DETAIL_HEADER);
      ok(from < 0 || !p.slice(from, p.indexOf('[New message', from)).includes(term), `${at}: and no line shows it`);
      invalidateGraph();
      const r = await searchWikiHandler({ query: q, domain }, st);
      ok(J(r.on_no_page) === J([term]), `★ ${at} → the MCP says it stands on no page: "${term}"`, J([r.on_no_page, r.exact_lines]));
    }
    // the detail on no page: both doors kept the source's text, so both ways out give it, as the original's
    H.calls.length = 0;
    const left = `How many cracks did the night shift of ${who} count?`;
    await H.sse(domain, { message: left });
    const p = H.calls[H.calls.length - 1].prompt;
    ok(new RegExp(`From the original: "[^"]*${who} counted 417 cracks[^"]*"[^\\n]*\\[source: summaries/`).test(p), `★ ${at} → Ask: a detail no page carries comes from the original`, p.slice(p.indexOf(chat.DETAIL_HEADER), p.indexOf(chat.DETAIL_HEADER) + 700));
    invalidateGraph();
    const kr = await searchWikiHandler({ query: left, domain }, st);
    const kl = (kr.exact_lines || []).find((l) => l.line.includes('417 cracks') && l.line.includes(who));
    ok(kl && kl.from_the_original === true, `★ ${at} → the MCP: and says it is from the original`, J(kr.exact_lines));
    console.log(`  ${at}: slowest Ask turn without its model ${Math.round(slowest)} ms`);
  }
}

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
