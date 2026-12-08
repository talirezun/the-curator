#!/usr/bin/env node
/**
 * test-ask-link-citations.js — a recent ask's answer is numbered, listed and
 * lit (2026-12-08, owner report on a recent ask: "15 pages read, 0 quoted",
 * no Sources block, the drawer "did not keep the list of the pages it read").
 *
 * ROOT CAUSES, each pinned here:
 *   §1 "Can you check my latest five articles? List them …" was classified as
 *      an ENUMERATION: extractAsk picks the last command ("List them …") and
 *      the time word + noun are in the question before it. The recent
 *      catalogue, the newest articles and the skim never ran.
 *      recentAskOf: a last ask that points back ("them/these/those/they") at
 *      the question or command directly before it is recent when that one is.
 *   §2 The recent block's citation lines are the enumerate block's own
 *      (LIST_CITE_LINE / LIST_NO_PATHS_LINE); the enumerate prompt keeps its
 *      words byte for byte.
 *   §3 The model answered with markdown links [Title](summaries/x.md), which
 *      nothing read as a citation. ONE rule (shared/cited-path.js), server
 *      (extractCitations) and browser (renderAnswer's cite.link): a link
 *      whose target resolves to a page READ for this answer is a citation;
 *      a link to a page not read is not (an unverified mention in the
 *      browser), a URL is not, an image is not, and with no link in the
 *      answer the citations are exactly the `[source: …]` captures.
 *   §4 A cited Key Facts supplement is numbered as its ARTICLE
 *      (foldSupplementCitations; `citedVia` supplement → article); the
 *      supplement is the source's companion, said on its row; a supplement
 *      naming several articles stays itself.
 *   §5 END TO END over the real sendMessage (provider SDK faked, no network):
 *      the recent intent runs; the result and the stored message carry
 *      citedPages, citedVia and readPaths; the browser's Sources (the map's
 *      settleList is built from them) equal the server's citedPages; the read
 *      row, the drawer, the Sources and the map head agree on one count; the
 *      live answer's drawer lists the pages read.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadAnswerModules } from './test-helpers/answer-modules.js';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'ask-links-'));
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
const chat = await import('../src/brain/chat.js');
const CP = await import('../src/public/next/shared/cited-path.js');
const { A, AM } = await loadAnswerModules();
const MD = await import('../src/public/next/shared/markdown.js');
const MAP = await import('../src/public/next/views/chat/map-model.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const J = (x) => JSON.stringify(x);

// ═════════════════════════════════════════════════════════════════════════
section('§1 the recent intent: a follow-on command that points back at a recent question');
{
  const OWNER_SHAPE = 'Can you check my latest five articles? List them based on the newest and the oldest and add a really short description of each article so I know what it is about';
  ok(chat.extractAsk(OWNER_SHAPE).startsWith('List them'), 'PRECONDITION: extractAsk picks the last command ("List them …")');
  ok(chat.detectQueryIntentWithoutRecency(OWNER_SHAPE) === 'enumerate', 'PRECONDITION: without recency this ask is an enumeration (what the owner got)');
  ok(chat.detectQueryIntent(OWNER_SHAPE) === 'recent', '★ the owner\'s shape is RECENT', chat.detectQueryIntent(OWNER_SHAPE));
  ok(chat.recentAskOf(OWNER_SHAPE) === 'Can you check my latest five articles?', '★ the sentence that makes it recent is the question before', chat.recentAskOf(OWNER_SHAPE));
  const yes = [
    'What are my newest notes? Summarise them in a table.',
    'Show me the 3 most recent articles. Rank them by date.',
    'Can you find my latest articles? Describe each of them briefly.',
  ];
  for (const q of yes) ok(chat.detectQueryIntent(q) === 'recent', `recent: "${q}"`, chat.detectQueryIntent(q));
  const no = [
    ['Here is a pasted list: the latest articles are X and Y. List them.', 'a pasted statement (not a question or command) before the pointer'],
    ['Here is a pasted list: the latest articles are X and Y. How does trust work?', 'no pointer in the last ask'],
    ['Tell me about AI agents. List them.', 'the sentence before is not recent'],
    ['I read the latest five articles yesterday. Compare them with the old ones.', 'the sentence before is not a question or command'],
    ['What are my latest articles? Also, how does trust work?', 'the last ask does not point back'],
    ['What are my latest articles? Fine. List them.', 'the recent question is not DIRECTLY before the pointer'],
  ];
  for (const [q, why] of no) ok(chat.detectQueryIntent(q) !== 'recent', `not recent — ${why}`, chat.detectQueryIntent(q));
  ok(chat.recentAskOf('What is a zinc glaze?') === null && chat.recentAskOf('') === null && chat.recentAskOf(null) === null, 'an ordinary ask, empty, null: null');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 one citation wording for both list asks');
{
  ok(chat.LIST_CITE_LINE === 'Cite each with [source: path/to/page.md] next to a short readable title.', 'the enumerate citation line, word for word as before');
  ok(chat.LIST_NO_PATHS_LINE === 'NEVER paste the domain catalogue verbatim or output bare file paths on their own — every path must sit inside a [source: …] citation beside prose.', 'the enumerate no-paths line, word for word as before');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 a markdown link to a page READ is a citation — server and browser, one rule');
const READ = ['summaries/alpha.md', 'summaries/beta.md', 'entities/koji.md'];
const PAGES_ALL = ['summaries/alpha.md', 'summaries/beta.md', 'summaries/gamma.md', 'entities/koji.md'];
{
  const ans = 'First [Alpha](summaries/alpha.md), then [Gamma](summaries/gamma.md), ' +
    'see [the site](https://example.com/summaries/beta.md), ![pic](summaries/beta.md), ' +
    'and [Koji](entities/koji) plus [source: summaries/beta.md] and [Beta again](summaries/summaries/beta.md#top).';
  const cites = chat.extractCitations(ans, READ);
  ok(J(cites) === J(['summaries/alpha.md', 'entities/koji.md', 'summaries/beta.md', 'summaries/beta.md']),
    '★ server: read links (resolved: .md added, doubled folder, #anchor) and [source:] in text order; not the unread page, the URL, the image', J(cites));
  // a DUMB cross-check: every `](…)` target, kept only when it is literally read after the obvious clean-ups
  const dumb = [];
  for (const m of ans.matchAll(/(!?)\[([^\]]*)\]\(([^)]*)\)/g)) {
    if (m[1] === '!') continue;
    const t = m[3].replace(/#.*$/, '').replace(/^summaries\/summaries\//, 'summaries/');
    const cand = /\.md$/.test(t) ? t : t + '.md';
    if (READ.includes(cand)) dumb.push(cand);
  }
  const linksOnly = chat.extractCitations(ans.replace(/\[source:[^\]]*\]/g, ''), READ);
  ok(J(dumb) === J(linksOnly) && dumb.length === 3, 'cross-check: a plain regex scan finds the same three read links', J({ dumb, linksOnly }));
  ok(J(chat.extractCitations(ans, [])) === J(['summaries/beta.md']), 'with no read list only `[source: …]` counts');
  const plain = 'A [source: a.md] and [source: concepts/b.md, entities/c.md].';
  ok(J(chat.extractCitations(plain, READ)) === J([...plain.matchAll(/\[source:\s*([^\]]+)\]/g)].map((m) => m[1].trim())),
    '★ an answer with no link: exactly the old `[source: …]` captures');
  ok(J(chat.extractCitations('Read [source: summaries/alpha.md](summaries/beta.md).', READ)) === J(['summaries/alpha.md']),
    'a `[source: …](…)` is the source form, never also a link');

  // browser
  const r = A.renderAnswer(ans, { pages: ['summaries/alpha.md', 'entities/koji.md', 'summaries/beta.md'], read: READ });
  ok(J(r.sources.map((s) => s.path)) === J(['summaries/alpha.md', 'entities/koji.md', 'summaries/beta.md']), '★ browser: the same pages, numbered in text order', J(r.sources.map((s) => s.path)));
  ok(J(r.mentions) === J(['summaries/gamma.md']), '★ a link to a page NOT read is an unverified mention', J(r.mentions));
  const nums = [...r.html.matchAll(/data-cite-n="(\d+)"/g)].map((m) => +m[1]);
  ok(J(nums) === J([1, 2, 3, 3]), 'inline markers: Alpha 1, Koji 2, [source: beta] 3, the beta link 3', J(nums));
  ok(r.html.includes('First Alpha<button type="button" class="chat-cite-n" data-cite-n="1">'), 'the link\'s label stays as text, its target becomes the numbered marker');
  ok(r.html.includes('[Gamma](summaries/gamma.md)') && r.html.includes('[the site](https://example.com/summaries/beta.md)') && r.html.includes('![pic](summaries/beta.md)'),
    'an unread page link, a URL and an image are left EXACTLY as written');
  ok(!/\shref=|\ssrc=/.test(r.html), 'no href/src sink is ever emitted');
  // No hook (the wiki reader): byte-identical to the pre-change output for the same text
  const noHook = MD.renderMarkdown('See [Alpha](summaries/alpha.md).');
  ok(noHook === '<p>See [Alpha](summaries/alpha.md).</p>', 'without the answer hook (the reader) a link renders as before', noHook);
  // An ordinary answer that merely MENTIONS a path, not as a link: unchanged
  const mention = A.renderAnswer('The page summaries/alpha.md covers it.', { pages: [], read: READ });
  ok(mention.sources.length === 0 && mention.mentions.length === 0 && mention.html === '<p>The page summaries/alpha.md covers it.</p>', 'a bare path in prose is not a citation (unchanged)');
  // Old answer: no read list → the server's verdict alone
  const old = A.renderAnswer('See [Alpha](summaries/alpha.md).', { pages: [] });
  ok(old.sources.length === 0 && J(old.mentions) === J(['summaries/alpha.md']), 'no read list and the server did not count it: a mention, not a source');
  // Saved before the server counted links, but with its read list: the rule applies
  const saved = A.renderAnswer('See [Alpha](summaries/alpha.md).', { pages: [], read: READ });
  ok(J(saved.sources.map((s) => s.path)) === J(['summaries/alpha.md']), 'an answer saved with its read list numbers a read link too (the rule, not the record, decides)');
  // escaping: an & in a label, a < in text, both sides agree
  const esc = 'R&D [Alpha & co](summaries/alpha.md) <b>x</b>';
  ok(J(chat.extractCitations(esc, READ)) === J(['summaries/alpha.md']) && A.renderAnswer(esc, { pages: ['summaries/alpha.md'], read: READ }).sources.length === 1,
    'escaping does not change which links count (raw on the server, escaped in the browser)');
  ok(A.renderAnswer(esc, { pages: ['summaries/alpha.md'], read: READ }).html.includes('&lt;b&gt;'), 'escape-first still holds around a link');
  // ONE TABLE: the server's list and the browser's sources agree over many answers
  const table = [
    'x [A](summaries/alpha.md) y [B](beta) z [G](summaries/gamma.md)',
    '[K](./entities/koji.md) and [K2](wiki/entities/koji.md) and [source: summaries/beta.md]',
    'nothing cited here',
    '[source: summaries/alpha.md, summaries/beta.md] then [A](summaries/alpha.md)',
    '[A](summaries/alpha.md?x=1) [mail](mailto:a@b.c) [proto](//host/summaries/alpha.md)',
  ];
  const pagesOf = (cites) => chat.buildCitedPages([...new Set(cites)], PAGES_ALL.map((p) => ({ path: p, content: 'x' })));
  for (const t of table) {
    const server = pagesOf(chat.extractCitations(t, READ));
    const browser = A.renderAnswer(t, { pages: server, read: READ }).sources.map((s) => s.path);
    ok(J(server) === J(browser), `one rule: server = browser for ${J(t.slice(0, 50))}`, J({ server, browser }));
  }
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 a cited Key Facts supplement is numbered as its article');
const WORLD = [
  { path: 'summaries/alpha.md', content: '---\ntype: summary\n---\n# Alpha\n\nAn article.\n' },
  { path: 'summaries/alpha-key-facts.md', content: '---\ntype: summary\n---\n## Key Takeaways\n- Fact supplement to [[summaries/alpha]]: the figures.\n' },
  { path: 'summaries/beta.md', content: '---\ntype: summary\n---\n# Beta\n\nAn article.\n' },
  { path: 'summaries/multi-facts.md', content: '---\ntype: summary\n---\n## Key Takeaways\n- Fact supplement covering two articles: [[summaries/alpha]], [[summaries/beta]].\n' },
];
{
  const f = chat.foldSupplementCitations(['summaries/alpha-key-facts.md', 'summaries/beta.md', 'summaries/alpha.md', 'summaries/multi-facts.md'], WORLD);
  ok(J(f.pages) === J(['summaries/alpha.md', 'summaries/beta.md', 'summaries/multi-facts.md']), '★ the supplement is numbered as its article, first appearance kept, the article once', J(f.pages));
  ok(J(f.via) === J({ 'summaries/alpha-key-facts.md': 'summaries/alpha.md' }), '★ via: supplement → article; a supplement of several articles stays itself', J(f.via));
  ok(chat.foldSupplementCitations(['summaries/beta.md'], WORLD).via === null, 'no supplement cited: via is null');
  const r = A.renderAnswer('A [source: summaries/alpha-key-facts.md] B [source: summaries/beta.md] C [Alpha facts](summaries/alpha-key-facts.md)',
    { pages: f.pages.slice(0, 2), via: f.via, read: ['summaries/alpha-key-facts.md', 'summaries/beta.md'] });
  ok(J(r.sources.map((s) => s.path)) === J(['summaries/alpha.md', 'summaries/beta.md']), '★ browser: the article is the source (one number), the supplement is not a second row', J(r.sources));
  ok(J(r.sources[0].companions) === J(['summaries/alpha-key-facts.md']) && r.sources[1].companions === undefined, 'the supplement is the article\'s companion');
  ok(J([...r.html.matchAll(/data-cite-n="(\d+)"/g)].map((m) => +m[1])) === J([1, 2, 1]), 'the supplement\'s inline marker and its link carry the article\'s number');
  ok(r.mentions.length === 0, 'the supplement is never an unverified mention');
  ok(J(A.quotedPathsOf(r.sources)) === J(['summaries/alpha.md', 'summaries/alpha-key-facts.md', 'summaries/beta.md']), 'quotedPathsOf: each source and its companions');
  const html = A.sourcesHtml(r.sources, r.mentions, {});
  ok(html.includes(A.COMPANION_WORDS) && (html.match(/answer-src-companion/g) || []).length === 1, '★ the article\'s row says it was quoted from its Key Facts (both modes: data-never-pro)', html.slice(0, 300));
  ok(/data-never-pro[^>]*>[\s\S]*answer-src-companion/.test(html), 'the companion note sits in the never-Pro notes');
  // a supplement that was READ and quoted is never "read, not quoted" — row and drawer alike
  const msgS = { role: 'assistant', content: 'x', readPaths: ['summaries/alpha-key-facts.md', 'summaries/beta.md', 'entities/koji.md'],
    read: { intent: 'recent', pages: 3, pageChars: 10, pageBudget: 60000, maxPages: 50, cataloguePages: 1, catalogueChars: 1, catalogueBudget: 12000 } };
  const rowS = AM.readRowModel(msgS, msgS.readPaths, A.quotedPathsOf(r.sources));
  const drS = AM.readDrawerModel({ message: msgS, sources: r.sources });
  ok(rowS.notQuoted === 1 && drS.notQuoted.length === 1 && drS.notQuoted[0].path === 'entities/koji.md' && drS.titleOnlyQuoted === 0,
    '★ the quoted supplement counts as quoted: 1 of 3 read, not quoted (koji), in the row AND the drawer; its article is not "title only"', J({ row: rowS.notQuoted, drawer: drS.notQuoted.map((x) => x.path), tq: drS.titleOnlyQuoted }));
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 end to end: a recent ask answered with markdown links (real sendMessage, faked SDK)');
const DOMAIN = 'zzlinks';
const W = path.join(DOM, DOMAIN, 'wiki');
for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
mkdirSync(path.join(DOM, DOMAIN, 'conversations'), { recursive: true });
writeFileSync(path.join(DOM, DOMAIN, 'CLAUDE.md'), '# zzlinks schema\n');
writeFileSync(path.join(W, 'index.md'), '# Index\n');
const day = (i) => `2026-11-${String(10 + i).padStart(2, '0')}`;
let log = '# Log\n';
for (let i = 1; i <= 7; i++) {
  writeFileSync(path.join(W, 'summaries', `essay-${i}.md`), `---\ntype: summary\n---\n# Essay number ${i}\n\nThe essay on glaze chemistry part ${i}.\n`);
  log += `\n## [${day(i)}] ingest | essay ${i}\n- summaries/essay-${i}.md\n`;
}
writeFileSync(path.join(W, 'summaries', 'essay-7-key-facts.md'), '---\ntype: summary\n---\n## Key Takeaways\n- Fact supplement to [[summaries/essay-7]]: the figures of essay 7.\n');
log += `\n## [${day(8)}] mcp:compile_to_wiki | facts\n- summaries/essay-7-key-facts.md\n`;
writeFileSync(path.join(W, 'log.md'), log);
writeFileSync(path.join(W, 'concepts', 'tide-pools.md'), '---\ntype: concept\n---\n# Tide pools\n\nRock pools by the sea.\n');
writeFileSync(path.join(W, 'entities', 'glaze.md'), '---\ntype: entity\n---\n# Glaze\n\nA glassy coating.\n');

let answerText = '';
let prompts = [];
__setAnthropicClientFactory(() => ({
  messages: {
    create: async (body) => { prompts.push(JSON.stringify(body)); return { stop_reason: 'end_turn', content: [{ type: 'text', text: answerText }], usage: { input_tokens: 10, output_tokens: 5 } }; },
    stream: (body) => {
      prompts.push(JSON.stringify(body));
      return { on() { return this; }, finalMessage: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: answerText }], usage: { input_tokens: 10, output_tokens: 5 } }) };
    },
  },
}));
{
  answerText = 'Your newest five, newest first:\n\n' +
    '1. [Essay number 7](summaries/essay-7-key-facts.md) — part seven.\n' +
    '2. [Essay number 6](summaries/essay-6.md) — part six.\n' +
    '3. [Essay number 5](summaries/summaries/essay-5.md) — part five.\n' +
    '4. [Essay number 4](summaries/essay-4) — part four.\n' +
    '5. [Essay number 3](summaries/essay-3.md) — part three.\n\n' +
    'Unrelated: [Tide pools](concepts/tide-pools.md) and [the docs](https://example.com).';
  const Q = 'Can you check my latest five articles? List them from newest to oldest with a short note on each.';
  const res = await chat.sendMessage(DOMAIN, null, Q, { responseStyle: 'balanced' });
  const P = prompts[prompts.length - 1] || '';
  ok(P.includes('Instructions (RECENCY query'), '★ the recent block was sent (not the enumeration one)');
  ok(P.includes(chat.LIST_CITE_LINE.replace(/"/g, '\\"')) && !P.includes('beside its title'), '★ the recent block carries the enumerate citation line');
  ok(res.read && res.read.intent === 'recent', 'the read record says recent', J(res.read && res.read.intent));
  ok(Array.isArray(res.readPaths) && res.readPaths.length > 0, '★ the live result carries the pages read (the drawer lists them live)', J(res.readPaths));
  // audit N4: whole pages and openings counted apart, and together they are the pages read
  ok(res.read.pages <= res.read.maxPages && res.read.pages + (res.read.skimmed || 0) === (res.readPaths || []).length,
    '★ N4: the record\'s pages (whole) + its openings = the pages read; pages never above the cap', J({ pages: res.read.pages, skimmed: res.read.skimmed, read: (res.readPaths || []).length }));
  if (res.read.skimmed) {
    const bars = AM.readDrawerModel({ message: { role: 'assistant', content: res.answer, read: res.read, readPaths: res.readPaths }, sources: [] }).bars;
    const pb = bars.find((b) => b.id === 'pages');
    ok(pb && new RegExp('and ' + res.read.skimmed + ' opening').test(pb.figure), 'the drawer\'s "Pages read" says the openings beside the pages', pb && pb.figure);
  }
  const read = res.readPaths || [];
  const want = ['summaries/essay-7.md', 'summaries/essay-6.md', 'summaries/essay-5.md', 'summaries/essay-4.md', 'summaries/essay-3.md'];
  ok(!read.includes('summaries/essay-7-key-facts.md') && read.includes('summaries/essay-7.md') && !read.includes('concepts/tide-pools.md'),
    'PRECONDITION: essay 7 was read, its supplement and the tide-pools page were not', J(read));
  ok(J(res.citedPages) === J(want), '★ citedPages: the five linked articles in order (the unread supplement of a read article numbered as essay 7)', J({ cited: res.citedPages, read }));
  ok(!res.citedPages.includes('concepts/tide-pools.md'), '★ a link to a page not read is not cited');
  ok(J(res.citedVia) === J({ 'summaries/essay-7-key-facts.md': 'summaries/essay-7.md' }), 'citedVia names the supplement', J(res.citedVia));
  ok(res.citationTitles && res.citationTitles['summaries/essay-7.md'] === 'Essay number 7', 'the article numbered for its supplement has its title', J(res.citationTitles));
  // stored
  const files = readdirSync(path.join(DOM, DOMAIN, 'conversations')).filter((f) => f.endsWith('.json'));
  const conv = JSON.parse(readFileSync(path.join(DOM, DOMAIN, 'conversations', files[0]), 'utf8'));
  const m = conv.messages[conv.messages.length - 1];
  ok(J(m.citedPages) === J(res.citedPages) && J(m.readPaths) === J(res.readPaths) && J(m.citedVia || null) === J(res.citedVia || null), 'the stored message carries the same three records');
  // the browser, live (from the result) and reopened (from disk): ONE count
  const live = { role: 'assistant', content: res.answer, citations: res.citations, citationTitles: res.citationTitles, citedPages: res.citedPages,
    ...(res.citedVia ? { citedVia: res.citedVia } : {}), readPaths: res.readPaths, read: res.read };
  for (const [label, msg] of [['live', live], ['reopened', m]]) {
    const r = A.renderAnswer(msg.content, { titles: msg.citationTitles, citations: msg.citations, pages: msg.citedPages, read: msg.readPaths, via: msg.citedVia });
    ok(J(r.sources.map((s) => s.path)) === J(msg.citedPages), `★ ${label}: the Sources are the server's citedPages, in order`, J(r.sources.map((s) => s.path)));
    ok(J(r.mentions) === J(['concepts/tide-pools.md']), `${label}: the unread page link is an unverified mention`, J(r.mentions));
    const settle = MAP.settleList(r.sources, DOMAIN, new Set());
    ok(settle.length === r.sources.length && settle.every((x, i) => x.ref.path === r.sources[i].path), `${label}: the map lights exactly the Sources (settleList)`);
    const row = AM.readRowModel(msg, msg.readPaths, A.quotedPathsOf(r.sources));
    const drawer = AM.readDrawerModel({ message: msg, sources: r.sources });
    ok(drawer.listKept === true && drawer.readCount === (msg.readPaths || []).length, `★ ${label}: the drawer keeps the list of the pages read`, J({ kept: drawer.listKept, n: drawer.readCount }));
    ok(row.notQuoted === drawer.notQuoted.length, `★ ${label}: row and drawer agree on "not quoted"`, J({ row: row.notQuoted, drawer: drawer.notQuoted.length }));
    ok(drawer.quotedCount === r.sources.length && r.sources.length === msg.citedPages.length && r.sources.length > 0, `★ ${label}: drawer quoted = Sources = map = citedPages (${r.sources.length})`);
    const quotedRead = (msg.readPaths || []).filter((p) => A.quotedPathsOf(r.sources).includes(p)).length;
    ok(quotedRead + row.notQuoted === (msg.readPaths || []).length, `${label}: quoted-and-read + not quoted = pages read`);
  }
  // the reloaded thread renders numbered markers where the links were
  const rr = A.renderAnswer(m.content, { pages: m.citedPages, read: m.readPaths, via: m.citedVia, citations: m.citations });
  ok((rr.html.match(/data-cite-n=/g) || []).length >= 5, 'the five links became numbered markers', (rr.html.match(/data-cite-n=/g) || []).length);
}

// An ordinary ask with a markdown link to a page read, and one with none
{
  answerText = 'Glaze is glassy [Glaze](entities/glaze.md) [source: entities/glaze.md].';
  const res = await chat.sendMessage(DOMAIN, null, 'What is a glaze?', { responseStyle: 'balanced' });
  ok((res.readPaths || []).includes('entities/glaze.md') ? J(res.citedPages) === J(['entities/glaze.md']) : true, 'an ordinary answer: a read link and a [source:] of one page are ONE source', J(res.citedPages));
  answerText = 'Glaze is glassy [source: entities/glaze.md].';
  const res2 = await chat.sendMessage(DOMAIN, null, 'What is a glaze?', { responseStyle: 'balanced' });
  ok(J(res2.citations) === J(['entities/glaze.md']) && res2.citedVia === undefined, 'no link, no supplement: citations as before, no citedVia key');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
