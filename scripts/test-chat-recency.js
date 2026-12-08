#!/usr/bin/env node
/**
 * test-chat-recency.js — Ask's retrieval fixes of 2026-12-07 (owner F1, F2,
 * F3, F5 and the doubled-folder citation), over a SYNTHETIC domain written for
 * this suite (invented names, nothing personal), the REAL router, sendMessage
 * and llm.js; only the provider SDK is faked (test-helpers/pinned-harness.mjs).
 * No network, no spend.
 *
 *   §1 F1 THE RECENT INTENT: a time word WITH a source noun routes to 'recent';
 *      the NEGATIVE list (near-misses) never does; N from the ask (default 5,
 *      at most 10).
 *   §2 F2 THE ONE DATE RULE (pageDate): `published:` frontmatter, else the
 *      FIRST ingest/compile entry in log.md (earliest date, wherever it sits in
 *      the file), else `created:`, else none; a "Published:" line in the prose
 *      is never read as a publication date; deterministic over page order.
 *   §3 SUPPLEMENTS AND SAVED CHATS: a supplement takes its (newest) parent's
 *      date, sorts under it and is not an article; a `compile` page is a saved
 *      chat, not an article.
 *   §4 THE RECENT PROMPT: the newest N articles are the first FILE blocks, in
 *      date order; the catalogue lists summaries newest first, each line with
 *      its date kind; paths dropped from the OLDEST lines first, then the oldest
 *      lines cut; today's date in THIS prompt only; budgets unchanged.
 *   §5 MONEY AND INVARIANTS: one provider call per recent send; the system
 *      prompt (the cached prefix) is the same as an ordinary ask's; a
 *      selection ask is never 'recent' and its plan is its send.
 *   §6 F5 FILLERS DO NOT COUNT: a page read after the first skip does not make
 *      an answer notable; a page read BEFORE the skip still does; a left-out
 *      newest article is notable, reason 'recent'.
 *   §7 F3 TITLES: a page with no `# H1` is listed by its path, never by its
 *      first `##` heading ("Key Takeaways"); H1 and frontmatter `title` are the
 *      title; scoring is unchanged; the ordinary prompt is pinned by sha.
 *   §9 THE SKIM (2026-12-08): the openings of the newest SKIM_K articles not
 *      read in full, labelled path · title · date kind, after the whole pages,
 *      inside the same 60,000 budget; the instruction to rank by the date each
 *      text states; plan == send (the read frame is every page whose text is
 *      sent); one provider call; the recent prompt pinned by sha (today's date
 *      normalised). §3 also pins the widened supplement wording + its negatives.
 *   §8 CITED PATHS: `summaries/summaries/x.md`, a missing `.md`, a bare unique
 *      name resolve to the real page on the server AND in the browser's Sources
 *      list (one shared rule); words and ambiguous names stay mentions.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { startHarness, parsePrompt } from './test-helpers/pinned-harness.mjs';
import { pagesOf } from './test-helpers/pinned-world.mjs';
import { loadAnswerModules } from './test-helpers/answer-modules.js';

const H = await startHarness();
const chat = await import('../src/brain/chat.js');
const R = await import('../src/brain/chat-recency.js');
const { readWikiPages } = await import('../src/brain/files.js');
const { localDateStamp } = await import('../src/brain/local-date.js');
const { resolveCitedPath } = await import('../src/public/next/shared/cited-path.js');
const T = chat.__testing;

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sha = (s) => createHash('sha256').update(s).digest('hex');

// ── The fixture domain: "rlab" ──────────────────────────────────────────
const D = 'rlab';
const W = path.join(H.DOM, D, 'wiki');
for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: Recency Lab\n\nInvented articles about glass kilns.\n');
const body = (words, n = 1400) => (words + ' ').repeat(Math.ceil(n / (words.length + 1))).slice(0, n);
// `created:` deliberately DISAGREES with the log on the logged pages (2026-06-15, a
// bulk re-write day): the log's first entry is the date, never `created:`.
const fm = (o) => '---\n' + Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n---\n';
const SUM = {
  'a-oldest':  fm({ type: 'summary', created: '2026-06-15', source: 'a.pdf' }) + '# Annealing Basics\n\n' + body('annealing kiln glass'),
  'b-mid':     fm({ type: 'summary', created: '2026-06-15', source: 'b.pdf' }) + '# Batch Recipes\n\n' + body('batch recipe silica'),
  'c-pub':     fm({ type: 'summary', created: '2026-02-01', published: '2026-11-30', source: 'c.pdf' }) + '# Cullet Markets\n\n' + body('cullet market price'),
  'm-prose':   fm({ type: 'summary', created: '2026-06-15', source: 'm.pdf' }) + '# Mould Making\n\n## Key Facts\n- Published: 2026-12-05\n\n' + body('mould plaster'),
  'z-newest':  fm({ type: 'summary', created: '2026-06-15', source: 'z.pdf' }) + '# Zinc Glazes\n\n' + body('zinc glaze kiln'),
  'y-second':  fm({ type: 'summary', created: '2026-06-15', source: 'y.pdf' }) + '# Yellow Lustre\n\n' + body('lustre yellow kiln'),
  'x-third-2026-11-20-ab01': fm({ type: 'summary', created: '2026-06-15' }) + '## Key Takeaways\n- Xenon lamps in kiln sight glasses.\n\n' + body('xenon lamp kiln'),
  'w-nolog':   fm({ type: 'summary', created: '2026-11-25', source: 'w.pdf' }) + '# Wood Firing\n\n' + body('wood firing ash'),
  'v-undated': '# Vitrification\n\n' + body('vitrification'),
  'z-newest-key-facts-2026-12-06-ab12': fm({ type: 'summary', created: '2026-12-06' }) + '## Key Takeaways\n- Fact supplement to [[summaries/z-newest]]: the figures of the zinc article.\n\n## Key Facts\n- Published: 2019-01-01\n',
  'q-multi-key-facts-2026-12-06-cd34': fm({ type: 'summary', created: '2026-12-06' }) + '## Key Takeaways\n- Fact supplement to [[summaries/a-oldest]] and [[b-mid]]: their figures.\n',
  's-saved-chat-2026-12-04-aa11': fm({ type: 'summary', created: '2026-12-04' }) + '# Kiln Questions Answered\n\n' + body('kiln question answer'),
};
for (const [slug, text] of Object.entries(SUM)) writeFileSync(path.join(W, 'summaries', slug + '.md'), text + '\n');
writeFileSync(path.join(W, 'entities', 'kiln-works.md'), '# Kiln Works\n\nA workshop. [[summaries/z-newest]] [[summaries/a-oldest]]\n');
writeFileSync(path.join(W, 'concepts', 'kiln.md'), '# Kiln\n\nAn oven for glass. kiln kiln.\n');
writeFileSync(path.join(W, 'concepts', 'open-questions.md'), '## Open Kiln Questions\n\nkiln questions without an H1.\n');
writeFileSync(path.join(W, 'concepts', 'titled.md'), fm({ type: 'concept', title: 'A Front-Matter Title' }) + '## Not The Title\n\nkiln.\n');
const entry = (date, kind, title, paths, extra = '') => `## [${date}] ${kind} | ${title}\n${extra}Pages created or updated:\n${paths.map((p) => '  - ' + p).join('\n')}\n\n`;
writeFileSync(path.join(W, 'log.md'), '# Ingest Log — Recency Lab\n' +
  entry('2026-01-10', 'ingest', 'Annealing Basics', ['summaries/a-oldest.md', 'concepts/kiln.md']) +
  // a hand-reordered log: y's re-ingest of 12-06 sits BEFORE its first ingest of 12-01
  entry('2026-12-06', 'ingest', 'Yellow Lustre (again)', ['summaries/y-second.md']) +
  entry('2026-02-01', 'ingest', 'Cullet Markets', ['summaries/c-pub.md']) +
  entry('2026-03-02', 'ingest', 'Batch Recipes', ['summaries/b-mid.md']) +
  entry('2026-04-01', 'ingest', 'Mould Making', ['summaries/m-prose.md']) +
  entry('2026-05-01', 'repair', 'Mould Making', ['summaries/v-undated.md']) +   // a repair never dates a page
  entry('2026-11-20', 'mcp:compile_to_wiki', 'Xenon', ['summaries/x-third-2026-11-20-ab01.md']) +
  entry('2026-12-01', 'ingest', 'Yellow Lustre', ['summaries/y-second.md']) +
  entry('2026-12-03', 'ingest', 'Zinc Glazes', ['summaries/z-newest.md', 'entities/kiln-works.md']) +
  entry('2026-12-04', 'compile', 'Kiln Questions Answered', ['summaries/s-saved-chat-2026-12-04-aa11.md'], 'From conversation: "kiln?"\n') +
  entry('2026-12-06', 'mcp:compile_to_wiki', 'Zinc — Key Facts', ['summaries/z-newest-key-facts-2026-12-06-ab12.md', 'summaries/q-multi-key-facts-2026-12-06-cd34.md']));
writeFileSync(path.join(W, 'index.md'), '# Recency Lab — Index\n');
const pages = await pagesOf(readWikiPages, D);
const NEWEST5 = ['summaries/z-newest.md', 'summaries/y-second.md', 'summaries/c-pub.md', 'summaries/w-nolog.md', 'summaries/x-third-2026-11-20-ab01.md'];

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 F1 the recent intent: a time word with a source noun, and only that');
export const RECENT_POSITIVES = [
  'give me a list of last 5 articles that are written, and just also add how they are connected, so which are the main connecting topics between them.',
  'What are my latest articles?',
  'list the most recent articles',
  'show me the newest sources',
  'my 3 most recent notes',
  'ten newest papers please',
  'the last article I wrote',
  'what is the newest article I wrote',
  'which articles did I add this week?',
  'articles I ingested recently',
  'what did I add recently?',
  'what have I written in the last two weeks... sorry, what have I added this month',
  'summarise my latest post',
  'give me the latest articles',
  // 2026-12-08: the owner's own wording, and the own-items forms of the tightened rule
  'Can you check my latest five articles? List them based on the newest and the oldest',
  'What is in my latest notes?',
  'What have I written about stoicism recently?',
  'give me the 10 newest articles about zinc kiln',
];
export const RECENT_NEGATIVES = [
  'What is the last chapter of the kiln book about?',
  'recent advances in fermentation',
  'What are the latest findings on wild koji?',
  'summarise the last page of my notes on miso',
  'list the last pages of the report',
  'list every brewery in my notes',
  'how many articles mention koji?',
  'Which is the newest technique for brining?',
  'What was new in the last version of the engine?',
  'Create a new page about koji',
  'What did the last speaker say?',
  'tell me more about the new article format',
  'last time we talked about kilns, what did you say?',
  'What is koji?',
  'Should I read about the Analytical Engine or ENIAC first?',
  'what are the latest trends in glass art',
  'compare the recent and the old kiln designs',
  // 2026-12-08 (audit N1): ordinary questions the first rule read as recent — a
  // noun that doubles as a verb or a common noun, or a topical "latest X"
  'What did Tesla report last year?',
  'How many patents did IBM file last year?',
  'What did the Fed report this week?',
  'Summarize the IPCC report this year',
  'What does the recent paper by Smith say about zinc?',
  'What was the last document Lincoln signed?',
  'What did we add to the recipe last week?',
  'what are the latest papers saying about transformers',
  'Explain the last essay of Montaigne',
  'Which notes today matter',
  'who wrote the last report on koji',
  'What is the latest source of lithium?',
  'what is the newest page table format in linux',
  'In the last few pages the author argues what?',
  'Did Apple file recently for a patent?',
  'what does the latest report say about brine salinity',
  'How did the paper last year change the field?',
  'What notes did Beethoven write last',
  'is the recent article on koji right about temperature?',
  'show the last file system design',
  'summarise my notes on recent ingest failures',
  'What documents did Nixon sign in the last days of his presidency?',
  'how do I save recently edited files',
  'What got published this year about zinc?',
  'the last two sources of error in the kiln model',
  // RETIRED from the positives (deliberate, 2026-12-08): a topical existence
  // question, not a request for the person's newest items
  'Is there a recent article about zinc?',
];
for (const q of RECENT_POSITIVES) ok(chat.detectQueryIntent(q) === 'recent', `★ recent: "${q.slice(0, 60)}"`, chat.detectQueryIntent(q));
for (const q of RECENT_NEGATIVES) {
  const got = chat.detectQueryIntent(q);
  ok(got !== 'recent', `★ NOT recent: "${q.slice(0, 60)}"`, got);
  ok(got === chat.detectQueryIntentWithoutRecency(q), `…and it keeps its pre-recency class (${got})`);
}
ok(chat.detectQueryIntent('Here is a pasted list: the latest articles are X and Y. How does trust work?') === 'synthesis',
  'classified on the ASK (extractAsk): a pasted "latest articles" line does not route the real question');
for (const [q, n] of [['last 5 articles', 5], ['the 3 most recent notes', 3], ['ten newest papers', 10], ['my latest articles', 5],
  ['last 40 articles', 10], ['a couple of recent articles', 2], ['the newest article', 5]]) {
  ok(R.recentCount(q) === n, `N for "${q}" is ${n}`, R.recentCount(q));
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 F2 the one date rule (pageDate)');
const log = R.readLogFirstDates(pages.find((p) => p.path === 'log.md').content);
const pg = (slug) => pages.find((p) => p.path === `summaries/${slug}.md`);
ok(same(R.pageDate(pg('c-pub'), { log }), { date: '2026-11-30', kind: 'published' }), '★ `published:` frontmatter is the publication date');
ok(same(R.pageDate(pg('a-oldest'), { log }), { date: '2026-01-10', kind: 'added' }), 'else the first ingest entry: added');
ok(same(R.pageDate(pg('y-second'), { log }), { date: '2026-12-01', kind: 'added' }), '★ the EARLIEST entry wins even when a later re-ingest sits above it in the file');
ok(same(R.pageDate(pg('m-prose'), { log }), { date: '2026-04-01', kind: 'added' }), '★ a "Published:" line in the prose is never read as a publication date');
ok(same(R.pageDate(pg('w-nolog'), { log }), { date: '2026-11-25', kind: 'added' }), 'not in the log: `created:`, still "added"');
ok(R.pageDate(pg('v-undated'), { log }) === null, 'no date anywhere: null (a repair entry never dates a page)');
ok(same(R.pageDate(pg('x-third-2026-11-20-ab01'), { log }), { date: '2026-11-20', kind: 'added' }), 'an mcp:compile_to_wiki entry dates a page');
const rows = R.datedSummaries(pages);
const rows2 = R.datedSummaries([...pages].reverse());
ok(same(rows.map((r) => [r.path, r.date, r.kind, r.role, r.parent]), rows2.map((r) => [r.path, r.date, r.kind, r.role, r.parent])),
  '★ deterministic: the same pages in another order give the same dates and order');

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 supplements and saved chats');
const row = (slug) => rows.find((r) => r.path === `summaries/${slug}.md`);
ok(row('z-newest-key-facts-2026-12-06-ab12').role === 'supplement' && row('z-newest-key-facts-2026-12-06-ab12').date === '2026-12-03'
  && row('z-newest-key-facts-2026-12-06-ab12').parent === 'summaries/z-newest.md', '★ a supplement takes its parent\'s date (not its own 12-06)', JSON.stringify(row('z-newest-key-facts-2026-12-06-ab12')));
ok(row('q-multi-key-facts-2026-12-06-cd34').parent === 'summaries/b-mid.md' && row('q-multi-key-facts-2026-12-06-cd34').date === '2026-03-02',
  'a supplement of two articles (one linked without the folder) takes the NEWEST parent\'s date');
const order = rows.map((r) => r.path);
ok(order.indexOf('summaries/z-newest-key-facts-2026-12-06-ab12.md') === order.indexOf('summaries/z-newest.md') + 1, 'a supplement sorts directly under its parent');
ok(row('s-saved-chat-2026-12-04-aa11').role === 'saved-chat', 'a page first written by `compile` is a saved chat');
ok(same(R.newestArticles(rows, 5).map((r) => r.path), NEWEST5),
  '★ the newest 5 ARTICLES: no supplement, no saved chat; a z-named page sorts by date, not name', JSON.stringify(R.newestArticles(rows, 5).map((r) => r.path)));
ok(order[order.length - 1] === 'summaries/v-undated.md', 'an undated page sorts last');

// Widened 2026-12-08: other ways the MCP named a supplement — and the near-misses that are not one.
{
  const S = new Set(['summaries/z-newest.md', 'summaries/a-oldest.md', 'summaries/b-mid.md']);
  const head = (line) => fm({ type: 'summary' }) + '## Key Takeaways\n- ' + line + '\n';
  const SUP_POSITIVE = [
    ['Fact supplement covering four method articles by [[someone]]: [[summaries/z-newest]], [[summaries/a-oldest]] and [[ghost]].', ['summaries/z-newest.md', 'summaries/a-oldest.md']],
    ['Key facts supplement for [[summaries/b-mid]]: the figures.', ['summaries/b-mid.md']],
    ['Key-facts supplement of [[z-newest]].', ['summaries/z-newest.md']],
    ['Facts supplement on [[summaries/a-oldest]].', ['summaries/a-oldest.md']],
    ['Second fact supplement to [[summaries/b-mid]], continuing the first.', ['summaries/b-mid.md']],
    ['Fact supplement to [[summaries/z-newest]]: as before.', ['summaries/z-newest.md']],
  ];
  const SUP_NEGATIVE = [
    'A dietary supplement for [[summaries/z-newest]] participants was tested.',
    'The supplement market grew; see [[summaries/a-oldest]].',
    'Supplementary notes for [[summaries/b-mid]].',
    'Supplemental facts for [[summaries/b-mid]].',
    'Key facts of [[summaries/z-newest]] are listed below.',
    'Fact supplement covering [[someone]]\'s talks (no summary named).',
    'This article covers vitamins, a supplement on [[summaries/z-newest]] markets.',
  ];
  for (const [line, want] of SUP_POSITIVE) ok(same(R.supplementParents(head(line), S), want), `★ supplement: "${line.slice(0, 50)}"`, JSON.stringify(R.supplementParents(head(line), S)));
  for (const line of SUP_NEGATIVE) ok(same(R.supplementParents(head(line), S), []), `★ NOT a supplement: "${line.slice(0, 50)}"`, JSON.stringify(R.supplementParents(head(line), S)));
  // and in the date rule: a "covering" supplement inherits its parent's date and is never an article
  const cov = [...pages, { path: 'summaries/cov-2026-12-07-ee01.md', content: fm({ type: 'summary', created: '2026-12-07' }) + '## Key Takeaways\n- Fact supplement covering two articles: [[summaries/a-oldest]] and [[summaries/c-pub]].\n' }];
  const cr = R.datedSummaries(cov).find((r) => r.path === 'summaries/cov-2026-12-07-ee01.md');
  ok(cr.role === 'supplement' && cr.parent === 'summaries/c-pub.md' && cr.date === '2026-11-30' && !R.newestArticles(R.datedSummaries(cov), 10).some((r) => r.path === cr.path),
    '★ a "covering" supplement takes its newest parent\'s date and is never counted as an article', JSON.stringify(cr && { role: cr.role, parent: cr.parent, date: cr.date }));
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 the recent prompt');
const Q = 'give me a list of last 5 articles that are written, and just also add how they are connected, so which are the main connecting topics between them.';
const read = {};
const readPaths = [];
const P = T.buildPrompt(D, pages, [], Q, 'balanced', null, read, readPaths, null);
const files = parsePrompt(P).files;
ok(same(files.slice(0, 5), NEWEST5), '★ the 5 newest articles are the FIRST five pages read, newest first', JSON.stringify(files));
ok(same(readPaths.slice(0, 5), NEWEST5), '…and the map\'s read frame says the same');
ok(read.intent === 'recent' && read.pageBudget === 60000 && read.catalogueBudget === 12000 && read.maxPages === 50,
  '★ the record: intent recent; budgets unchanged (60,000 · 12,000 · 50 pages)', JSON.stringify(read));
ok(read.pageChars <= 60000 && read.pages <= 50 && read.catalogueChars <= 12000, 'within the budgets');
const catStart = P.indexOf(R.RECENT_CATALOGUE_HEADER);
ok(catStart > 0 && !P.includes('[Domain catalogue'), 'the recent catalogue replaces the domain catalogue');
const cat = P.slice(catStart + R.RECENT_CATALOGUE_HEADER.length + 1, P.indexOf('\n\n---\n', catStart)).split('\n');
ok(cat[0] === '2026-12-04 added · saved chat · Kiln Questions Answered · summaries/s-saved-chat-2026-12-04-aa11.md', 'line 1: the saved chat (newest), marked', cat[0]);
ok(cat[1] === '2026-12-03 added · Zinc Glazes · summaries/z-newest.md', '★ the newest article, "date kind · title · path"', cat[1]);
ok(cat[2] === '  ↳ supplement to the line above · summaries/z-newest-key-facts-2026-12-06-ab12.md', '★ its supplement under it (no title of its own: the path)', cat[2]);
ok(cat.some((l) => l.startsWith('2026-11-30 published · Cullet Markets')), '★ a recorded publication date says "published"');
ok(cat.some((l) => l.startsWith('2026-04-01 added · Mould Making')) && !cat.some((l) => l.includes('2026-12-05')), 'a prose date is never on the line');
ok(cat[cat.length - 1].startsWith('date not recorded · Vitrification'), 'the undated page last, said plainly');
ok(cat.every((l) => /^(\d{4}-\d{2}-\d{2} (added|published)|date not recorded|  ↳ supplement)/.test(l)), 'every line says its date kind', cat.join('\n'));
const today = localDateStamp();
ok(P.includes(`Today's date: ${today}.`) && P.indexOf(`Today's date`) > P.indexOf('[New message from user]'), '★ today\'s date is in the recent prompt, after the question (never in the prefix)');
const plain = T.buildPrompt(D, pages, [], 'What is a zinc glaze?', 'balanced');
ok(!plain.includes("Today's date") && !plain.includes(today) && plain.includes('[Domain catalogue'), '★ an ordinary ask carries no date and the ordinary catalogue');
ok(/Retrieval: the 5 newest articles by date/.test(P), 'the selection note says how the first pages were chosen');

// The cut: 300 long-titled summaries do not fit 12,000 characters.
{
  const big = [{ path: 'log.md', content: '# Log\n' + Array.from({ length: 300 }, (_, i) => entry(`2025-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, 'ingest', 'T' + i, [`summaries/s-${String(i).padStart(3, '0')}.md`])).join('') }];
  for (let i = 0; i < 300; i++) big.push({ path: `summaries/s-${String(i).padStart(3, '0')}.md`, content: `# A Long Invented Title Number ${i} About Kilns And Glass Furnaces\n\nkiln\n` });
  const brows = R.datedSummaries(big);
  const c = R.buildRecentCatalogue(brows, 12000, (p) => chat.pageTitle(p)).split('\n');
  const chars = c.join('\n').length;
  ok(chars <= 12000, '★ the recent catalogue holds its budget', chars);
  ok(/^\(… \d+ more pages not shown in catalogue …\)$/.test(c[c.length - 1]), 'a cut says how many more, in the usual words', c[c.length - 1]);
  ok(c[0].startsWith(brows[0].date) && !c.slice(0, -1).some((l) => / · summaries\//.test(l)), 'too long even without paths: paths dropped, the NEWEST lines kept');
  const mid = R.buildRecentCatalogue(brows.slice(0, 120), 12000, (p) => chat.pageTitle(p)).split('\n');
  const withPath = mid.map((l) => / · summaries\/\S+\.md$/.test(l));
  const k = withPath.indexOf(false);
  ok(k > 0 && withPath.slice(k).every((x) => !x) && mid.join('\n').length <= 12000, '★ paths go on the newest lines first and are dropped from the oldest', `${k} of ${mid.length}`);
}

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 money and invariants: one call, the cached prefix, a selection is never recent');
{
  H.calls.length = 0;
  H.answer = 'The newest is Zinc Glazes [source: summaries/z-newest.md].';
  const s = await H.sse(D, { message: Q });
  ok(s.status === 200 && H.calls.length === 1, '★ ONE provider call for a recent send', H.calls.length);
  const done = s.frames.find((f) => f.type === 'done') || {};
  const readFrame = s.frames.find((f) => f.type === 'read') || {};
  ok(same((readFrame.pages || []).slice(0, 5), NEWEST5), 'the read frame lists the newest five first', JSON.stringify(readFrame));
  ok(H.calls[0] && H.calls[0].prompt.includes(R.RECENT_CATALOGUE_HEADER), 'the prompt sent is the recent prompt');
  const s2 = await H.sse(D, { message: 'What is a zinc glaze?' });
  ok(s2.status === 200 && H.calls.length === 2 && H.calls[0].system === H.calls[1].system && H.calls[0].system.length > 0,
    '★ the system prompt (the cached prefix) is the same for a recent and an ordinary ask');
  const pre = (p) => p.slice(0, p.indexOf('\n\n') + 2);
  ok(pre(H.calls[0].prompt) === pre(H.calls[1].prompt), 'the prompt\'s first paragraph is the same too');
  ok(done.message && done.message.read && done.message.read.intent === 'recent' || (done.read && done.read.intent === 'recent') || JSON.stringify(done).includes('"intent":"recent"'),
    'the stored read record says intent recent', JSON.stringify(done).slice(0, 300));

  // A selection ask worded as a recency question: never recent, and the plan is the send.
  const SEL = ['summaries/a-oldest.md', 'summaries/b-mid.md', 'concepts/kiln.md'];
  const pq = 'What are the latest articles here?';
  ok(chat.detectQueryIntent(pq) === 'recent', 'PRECONDITION: unpinned, this ask is recent');
  const pinOut = {};
  const pp = T.buildPrompt(D, pages, [], pq, 'balanced', null, {}, [], { paths: SEL, out: pinOut });
  ok(!pp.includes(R.RECENT_CATALOGUE_HEADER) && !pp.includes("Today's date") && !/Instructions \(RECENCY/.test(pp), '★ a selection ask is never the recent intent (it reads exactly the selection)');
  H.calls.length = 0;
  const plan = await H.post(`/chat/${D}/plan`, { message: pq, pinned: { pages: SEL, origin: 'map-lasso' } });
  const sp = await H.sse(D, { message: pq, pinned: { pages: SEL, origin: 'map-lasso' } });
  ok(plan.status === 200 && sp.status === 200 && H.calls.length === 1, 'the plan makes no call; the send makes one', H.calls.length);
  ok(same(parsePrompt(H.calls[0].prompt).files, plan.json && plan.json.readPaths), '★ plan == send for a recency-worded selection ask', `${JSON.stringify(parsePrompt(H.calls[0].prompt).files)} vs ${JSON.stringify(plan.json && plan.json.readPaths)}`);
  ok(plan.json && plan.json.promptChars === H.calls[0].system.length + H.calls[0].prompt.length, '…and the planned size is the sent size', `${plan.json && plan.json.promptChars} vs ${H.calls[0].system.length + H.calls[0].prompt.length}`);
}

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 F5 fillers do not count; a left-out newest article does');
{
  const cand = (p, size, score, extra = {}) => ({ page: { path: p, content: 'x'.repeat(size) }, score, ...extra });
  const FIT = { contentBudget: 1000, maxPages: 50, digestThreshold: Infinity };
  // best fits, a strong long page does not, weak small FILLERS take the rest
  const fill = chat.fitCandidates([cand('concepts/best.md', 100, 9), cand('concepts/strong.md', 950, 5),
    cand('concepts/f1.md', 150, 1), cand('concepts/f2.md', 150, 1)], 'q', FIT);
  ok(fill.budgetLimited === true && fill.selected.length === 3 && fill.budgetNotable === false && same(fill.leftOutPaths, []),
    '★ a page that outranks only FILLERS read after the first skip: not notable', JSON.stringify({ n: fill.budgetNotable, why: fill.budgetNotableReason }));
  const before = chat.fitCandidates([cand('concepts/best.md', 100, 9), cand('concepts/weak.md', 150, 1), cand('concepts/strong.md', 950, 5)], 'q', FIT);
  ok(before.budgetNotable === true && before.budgetNotableReason === 'outranked' && same(before.leftOutPaths, ['concepts/strong.md']),
    '★ a page that outranks a page read BEFORE the skip: notable, outranked', JSON.stringify({ n: before.budgetNotable, why: before.budgetNotableReason }));
  const piv = chat.fitCandidates([cand('entities/p.md', 2000, 1000, { priority: true }), cand('concepts/a.md', 100, 3)], 'q', FIT);
  ok(piv.budgetNotableReason === 'pivot', 'a left-out pivot: still notable, pivot');
  const best = chat.fitCandidates([cand('concepts/huge.md', 2000, 9), cand('concepts/a.md', 100, 3)], 'q', FIT);
  ok(best.budgetNotableReason === 'best', 'the best match left out: still notable, best');
  const rec = chat.fitCandidates([cand('summaries/n1.md', 300, 1000, { recent: true }), cand('summaries/n2.md', 900, 1000, { recent: true }),
    cand('concepts/a.md', 100, 3)], 'q', FIT);
  ok(rec.budgetNotable === true && rec.budgetNotableReason === 'recent' && same(rec.leftOutPaths, ['summaries/n2.md']),
    '★ a newest article left out of a recent ask: notable, reason recent, named', JSON.stringify({ why: rec.budgetNotableReason, l: rec.leftOutPaths }));
  const rr = chat.normalizeReadRecord({ intent: 'recent', pages: 2, pageChars: 1, pageBudget: 60000, cataloguePages: 1, catalogueChars: 1, catalogueBudget: 12000, budgetNotable: true, budgetNotableReason: 'recent' });
  ok(rr && rr.intent === 'recent' && rr.budgetNotableReason === 'recent', 'the read record keeps intent and reason "recent"');
  // Over selectRelevantPages: the recent pages get in first, in order, and the digest pass never shortens one for a keyword page.
  const sr = chat.selectRelevantPages(pages, 'zinc kiln', { recentPaths: NEWEST5 });
  ok(same(sr.selected.slice(0, 5).map((e) => e.page.path), NEWEST5) && sr.selected.slice(0, 5).every((e) => e.recent === true && !e.priority),
    'selectRelevantPages: the recent pages first, marked recent (never [pivot])');
  const sp = chat.selectRelevantPages(pages, 'zinc kiln');
  ok(sp.selected.every((e) => !('recent' in e)) && !('recentCount' in sp), 'CONTROL: without recentPaths the result carries no recent field');
}

// ── §7 ───────────────────────────────────────────────────────────────────
section('§7 F3 titles: the H1, else the path; scoring unchanged; the ordinary prompt pinned');
{
  const catalogue = T.buildSlugCatalogue(pages, new Map(), new Set(), 1e9).split('\n');
  const line = (p) => catalogue.find((l) => l === p || l.startsWith(p + ' '));
  ok(line('summaries/x-third-2026-11-20-ab01.md') === 'summaries/x-third-2026-11-20-ab01.md', '★ no `# H1`: listed by path, never as "Key Takeaways"', line('summaries/x-third-2026-11-20-ab01.md'));
  ok(!catalogue.some((l) => / — Key Takeaways\b/.test(l)), '★ no catalogue line is titled "Key Takeaways"');
  ok(line('concepts/open-questions.md') === 'concepts/open-questions.md', 'a `##` heading is not a title');
  ok(line('concepts/titled.md') === 'concepts/titled.md — A Front-Matter Title', 'a frontmatter `title:` is the title');
  ok(line('summaries/z-newest.md') === 'summaries/z-newest.md — Zinc Glazes', 'the `# H1` is the title');
  const pgOpen = pages.find((p) => p.path === 'concepts/open-questions.md');
  // slug ×3 (open, questions) + first heading "## Open Kiln Questions" ×2 (open, questions) + head ×1 (open, questions, questions)
  ok(T.scorePage(pgOpen, new Set(['open', 'questions'])) === 3 * 2 + 2 * 2 + 3, 'scoring still reads the first heading\'s words (a relevance signal, unchanged)', T.scorePage(pgOpen, new Set(['open', 'questions'])));
  ok(chat.pageTitle(pgOpen) === 'Open Questions' && chat.pageTitleIsSlug(pgOpen) === true, 'pageTitle is deriveTitle (the slug made readable as the last resort)');
  // The ordinary prompt over this fixture, pinned (computed on this change; the
  // old rule listed x-third and open-questions by their ## headings).
  const PIN = '034622b7b6f74ccc00ac84cc205bb1f8de452323196e14e474f0fac9678925fe';
  const h = sha(T.buildPrompt(D, pages, [], 'What is a zinc glaze?', 'balanced'));
  ok(h === PIN, '★ the ordinary prompt over the fixture is byte-identical to its pin', h);
  if (process.env.RECENCY_PRINT_PIN) console.log('  pin:', h);
}

// ── §8 ───────────────────────────────────────────────────────────────────
section('§8 cited paths: one rule on the server and in the Sources list');
{
  const wiki = [{ path: 'summaries/z-newest-key-facts-2026-12-06-ab12.md', content: '## Key Takeaways\n' }, { path: 'entities/kiln-works.md', content: '# Kiln Works\n' },
    { path: 'concepts/kiln.md', content: '# Kiln\n' }, { path: 'entities/kiln.md', content: '# Kiln (company)\n' }, { path: 'log.md', content: '# Log\n' }, { path: 'index.md', content: '# I\n' }];
  const paths = wiki.map((p) => p.path);
  const table = [
    ['summaries/summaries/z-newest-key-facts-2026-12-06-ab12.md', 'summaries/z-newest-key-facts-2026-12-06-ab12.md'],
    ['summaries/summaries/z-newest-key-facts-2026-12-06-ab12', 'summaries/z-newest-key-facts-2026-12-06-ab12.md'],
    ['wiki/entities/kiln-works.md', 'entities/kiln-works.md'],
    ['entities/kiln-works', 'entities/kiln-works.md'],
    ['kiln-works', 'entities/kiln-works.md'],
    ['kiln-works.md', 'entities/kiln-works.md'],
    ['kiln', null],                 // two pages named kiln.md: never a guess
    ['catalogue', null],
    ['handoff state', null],
    ['index', null],                // never index.md / log.md by a bare name
    ['summaries/ghost.md', null],
  ];
  const isPage = (x) => paths.includes(x);
  for (const [raw, want] of table) ok(resolveCitedPath(raw, isPage, paths) === want, `resolve ${JSON.stringify(raw)} → ${want}`, resolveCitedPath(raw, isPage, paths));
  const cited = chat.buildCitedPages(table.map((x) => x[0]), wiki);
  ok(same(cited, ['summaries/z-newest-key-facts-2026-12-06-ab12.md', 'entities/kiln-works.md']), '★ the server: a doubled folder, a missing .md and a bare unique name are the real pages', JSON.stringify(cited));
  const titles = chat.buildCitationTitles(['summaries/summaries/z-newest-key-facts-2026-12-06-ab12.md', 'kiln-works'], wiki);
  ok(titles && titles['entities/kiln-works.md'] === 'Kiln Works' && 'summaries/z-newest-key-facts-2026-12-06-ab12.md' in titles, 'titles are keyed by the real path', JSON.stringify(titles));
  const { A } = await loadAnswerModules();
  const raw = 'Facts [source: summaries/summaries/z-newest-key-facts-2026-12-06-ab12.md] and [source: kiln-works] and [source: catalogue].';
  const r = A.renderAnswer(raw, { pages: cited });
  ok(same(r.sources.map((s) => s.path), cited) && same(r.mentions, ['catalogue']),
    '★ the Sources list: the doubled-folder citation is a numbered page, never "unverified — not a wiki page"', JSON.stringify({ s: r.sources.map((s) => s.path), m: r.mentions }));
  // the two halves agree over the whole table (the dumb cross-check)
  let agree = 0;
  for (const [x] of table) {
    const srv = chat.buildCitedPages([x], wiki)[0] || null;
    const cli = A.renderAnswer(`[source: ${x}]`, { pages: paths.filter((p) => /^(entities|concepts|summaries)\//.test(p)) }).sources.map((s) => s.path)[0] || null;
    if (srv === cli) agree++;
  }
  ok(agree === table.length, 'server and browser give the same page for every row', `${agree} of ${table.length}`);
}

// ── §9 ───────────────────────────────────────────────────────────────────
section('§9 the skim: the openings of the newest articles, inside the same budget, one call');
{
  const Q9 = 'give me a list of last 5 articles that are written, and just also add how they are connected, so which are the main connecting topics between them.';
  const read9 = {};
  const rp9 = [];
  const P9 = T.buildPrompt(D, pages, [], Q9, 'balanced', null, read9, rp9, null);
  const blocks = [...P9.matchAll(/^--- (FILE|OPENING): (\S+?\.md)(?: ·[^\n]*)? ---(?:  \[pivot\])?$/gm)].map((m) => [m[1], m[2]]);
  const openings = blocks.filter((b) => b[0] === 'OPENING').map((b) => b[1]);
  const SKIMMED = ['summaries/m-prose.md', 'summaries/b-mid.md', 'summaries/a-oldest.md', 'summaries/v-undated.md'];
  ok(same(openings, SKIMMED), '★ the openings: the next newest ARTICLES after the five read in full, in date order (no supplement, no saved chat)', JSON.stringify(openings));
  const lastFile = Math.max(...blocks.map((b, i) => (b[0] === 'FILE' ? i : -1)));
  const firstOpen = blocks.findIndex((b) => b[0] === 'OPENING');
  ok(firstOpen > lastFile && P9.indexOf('--- OPENING:') < P9.indexOf('[New message from user]'), 'the openings come after every page read in full, before the question');
  ok(same(rp9, blocks.map((b) => b[1])), '★ plan == send: the read frame lists every page whose text is sent, in prompt order (whole pages, then openings)', JSON.stringify({ rp9, blocks }));
  const mBlock = P9.slice(P9.indexOf('--- OPENING: summaries/m-prose.md'), P9.indexOf('--- OPENING: summaries/b-mid.md'));
  ok(mBlock.startsWith('--- OPENING: summaries/m-prose.md · Mould Making · 2026-04-01 added · whole page ---\n# Mould Making'),
    '★ each opening is labelled with its path, title and date with its kind', mBlock.slice(0, 160));
  ok(mBlock.includes('Published: 2026-12-05'), '★ the date the text itself states is IN the evidence (the one the catalogue line cannot show)');
  ok(!/^type: summary/m.test(mBlock), 'the opening starts after the frontmatter');
  const bBlock = P9.slice(P9.indexOf('--- OPENING: summaries/b-mid.md'), P9.indexOf('--- OPENING: summaries/a-oldest.md'));
  ok(bBlock.includes('(Key Facts supplement summaries/q-multi-key-facts-2026-12-06-cd34.md:)\n## Key Takeaways\n- Fact supplement to'),
    'an article\'s first supplement opening rides with it (a supplement often states the article\'s date)', bBlock.slice(-300));
  ok(P9.includes('--- OPENING: summaries/v-undated.md · Vitrification · date not recorded · whole page ---'), 'an undated article says "date not recorded"');
  // RE-PINNED 2026-12-08 (audit N4): the openings are counted APART from the
  // pages read whole (was: pages = files + openings, "68 pages" of 50)
  ok(read9.skimmed === 4 && read9.pages === parsePrompt(P9).files.length && read9.pages <= read9.maxPages, '★ the record: skimmed 4, counted APART from the pages read whole', JSON.stringify(read9));
  const skimText = P9.slice(P9.indexOf(R.SKIM_HEADER(4)), P9.indexOf('\n\n---\n', P9.indexOf(R.SKIM_HEADER(4))));
  const fileChars = read9.pageChars - skimText.length;
  ok(skimText.length > 0 && read9.pageChars <= 60000 && fileChars > 0, '★ pageChars = the whole pages + the openings, within 60,000', JSON.stringify({ pc: read9.pageChars, skim: skimText.length }));
  ok(/RANK by the date each text itself states when it states one/.test(P9) && /say which date you used/.test(P9) && /only date is the day it was "added", say so plainly/.test(P9),
    '★ the instruction: rank by the date each text states, say which date was used, say when it is only "added"');
  const plain9 = T.buildPrompt(D, pages, [], 'What is a zinc glaze?', 'balanced');
  ok(!plain9.includes('--- OPENING:') && !plain9.includes('[Openings of') && !/RANK by the date/.test(plain9), '★ an ordinary ask carries no openings and no ranking line');
  // The recent prompt itself, pinned (today's date normalised): computed on this change.
  // RE-PINNED 2026-12-08 (deliberate): the recent block's two citation lines
  // are now the enumerate block's own (chat.js LIST_CITE_LINE /
  // LIST_NO_PATHS_LINE) — a recent answer came back with markdown links. The
  // pin before was 32963359…5642; the cross-check below proves the prompt
  // differs from it ONLY in those two lines.
  const RECENT_PIN = '75d336ba2242b579fc774d01e39a43da6e5a471eb136a27f33899b1a1c66a1ae';
  const norm9 = P9.split(localDateStamp()).join('YYYY-MM-DD');
  const h9 = sha(norm9);
  ok(h9 === RECENT_PIN, '★ the recent prompt over the fixture is byte-identical to its pin', h9);
  const back9 = norm9
    .replace('- ' + chat.LIST_CITE_LINE + '\n- ' + chat.LIST_NO_PATHS_LINE + '\n', '- Cite each item with [source: path/to/page.md] beside its title.\n- NEVER paste the catalogue verbatim or output bare file paths — cite with [source: …] beside prose.\n');
  ok(sha(back9) === '32963359dfe7ea1aa66a7a1d347935891d69d41e917e83b275342f73cd135642',
    '★ cross-check: with its two old citation lines put back, the recent prompt is the pre-2026-12-08 pin (nothing else changed)', sha(back9));
  if (process.env.RECENCY_PRINT_PIN) console.log('  recent pin:', h9);

  // Over the real send: one provider call, the openings in what was sent, the read frame the same.
  H.calls.length = 0;
  H.answer = 'Mould Making states 2026-12-05 [source: summaries/m-prose.md].';
  const s9 = await H.sse(D, { message: Q9 });
  ok(s9.status === 200 && H.calls.length === 1, '★ ONE provider call for a recent send with openings', H.calls.length);
  const sent = H.calls[0] ? H.calls[0].prompt : '';
  const sentBlocks = [...sent.matchAll(/^--- (?:FILE|OPENING): (\S+?\.md)(?: ·[^\n]*)? ---(?:  \[pivot\])?$/gm)].map((m) => m[1]);
  const rf = s9.frames.find((f) => f.type === 'read') || {};
  ok(sentBlocks.includes('summaries/m-prose.md') && same(rf.pages, sentBlocks), '★ the read frame == the pages whose text was sent', JSON.stringify({ rf: rf.pages, sentBlocks }));

  // Under pressure: 40 long articles. The whole pages give way to the openings' reserve.
  const big = [{ path: 'log.md', content: '# Log\n' + Array.from({ length: 40 }, (_, i) => entry(`2026-${String(1 + Math.floor(i / 4)).padStart(2, '0')}-${String(1 + (i % 4) * 7).padStart(2, '0')}`, 'ingest', 'B' + i, [`summaries/b-${String(i).padStart(2, '0')}.md`])).join('') }];
  for (let i = 0; i < 40; i++) big.push({ path: `summaries/b-${String(i).padStart(2, '0')}.md`, content: fm({ type: 'summary', source: `b${i}.pdf` }) + `# Big Article ${i}\n\n` + body(`kiln glass number ${i}`, 9000) });
  const br = {};
  const brp = [];
  const BP = T.buildPrompt(D, big, [], 'my 5 latest articles', 'balanced', null, br, brp, null);
  const bOpen = [...BP.matchAll(/^--- OPENING: (\S+?\.md)/gm)].map((m) => m[1]);
  const bFile = parsePrompt(BP).files;
  const newest = R.newestArticles(R.datedSummaries(big), R.SKIM_K).map((r) => r.path);
  ok(br.pageChars <= 60000, '★ whole pages + openings stay within the 60,000 page budget', br.pageChars);
  ok(bOpen.length >= 15 && same(bOpen, newest.filter((p) => !bFile.includes(p)).slice(0, bOpen.length)),
    '★ the openings are the newest SKIM_K articles not read in full, newest first (any cut is the oldest)', JSON.stringify({ n: bOpen.length, files: bFile.length }));
  ok(bFile.length >= 1 && bFile.every((p) => newest.slice(0, 5).includes(p)), 'room is still left for the newest read in full', JSON.stringify(bFile));
  const each = BP.split(/^--- OPENING: /m).slice(1).map((x) => x.split('\n\n---\n')[0]);
  ok(each.every((x) => x.length <= R.SKIM_EXCERPT_CHARS + 200), 'each opening is at most SKIM_EXCERPT_CHARS (plus its label)', Math.max(...each.map((x) => x.length)));
  ok(same(brp, [...bFile, ...bOpen]), 'plan == send under pressure too');
  // buildSkim alone: excluded paths skipped, the budget held, nothing when nothing fits
  const sk = R.buildSkim(R.datedSummaries(big), { exclude: new Set([newest[0]]), budget: 5000 });
  ok(sk.chars <= 5000 && !sk.paths.includes(newest[0]) && sk.paths[0] === newest[1], 'buildSkim: the excluded page skipped, the budget held, newest first', JSON.stringify(sk.paths));
  ok(R.buildSkim(R.datedSummaries(big), { budget: 50 }).text === '', 'buildSkim: nothing fits → no block at all');
}

// ── §10 ──────────────────────────────────────────────────────────────────
section('§10 (audit N1, N4, N8, 2026-12-08) a recent ask with a topic keeps its pages; the best match counts; no "next 0"');
{
  // TOPIC: "about annealing" — only a-oldest is about it; without the topic rule the five newest (none about it) are read first
  ok(R.recentTopic('give me the latest articles about annealing') === 'annealing' && R.recentTopic('my latest articles') === null
    && R.recentTopic('what have I written about stoicism recently?') === 'stoicism', 'recentTopic: the words after about / on, time words dropped; none → null');
  const rpT = [];
  const PT = T.buildPrompt(D, pages, [], 'give me the latest articles about annealing', 'balanced', null, {}, rpT, null);
  const filesT = parsePrompt(PT).files;
  ok(filesT[0] === 'summaries/a-oldest.md', '★ the topic\'s newest article is read FIRST (not displaced by five unrelated newer ones)', JSON.stringify(filesT));
  ok(!NEWEST5.slice(0, 2).every((p) => filesT.slice(0, 2).includes(p)), 'the five newest unrelated articles are not the first pages read', JSON.stringify(filesT.slice(0, 5)));
  ok(PT.includes('[Summaries in this domain, NEWEST FIRST') && PT.includes('summaries/z-newest.md'), 'the catalogue still lists every summary, newest first');
  // A topic no article matches: the newest articles, as for no topic
  const rpN = [];
  const PN = T.buildPrompt(D, pages, [], 'give me the latest articles about tungsten', 'balanced', null, {}, rpN, null);
  ok(parsePrompt(PN).files[0] === NEWEST5[0], 'a topic no article matches: the newest articles, as without a topic', JSON.stringify(parsePrompt(PN).files.slice(0, 3)));
  // BEST: a recent ask WITH a topic whose best keyword match did not fit raises the card
  const big = (p, n) => ({ path: p, content: '# ' + p + '\n\n' + 'zinc '.repeat(n) });
  const cands = [
    { page: big('summaries/r1.md', 3000), score: 1e6, recent: true },
    { page: big('summaries/r2.md', 3000), score: 1e6, recent: true },
    { page: big('concepts/zinc-best.md', 9000), score: 40 },
    { page: big('concepts/zinc-small.md', 100), score: 2 },
  ];
  const withTopic = T.fitCandidates ? T.fitCandidates(cands, 'latest articles about zinc', { contentBudget: 33000, digestThreshold: Infinity, recentTopic: true })
    : chat.fitCandidates(cands, 'latest articles about zinc', { contentBudget: 33000, digestThreshold: Infinity, recentTopic: true });
  const noTopic = chat.fitCandidates(cands, 'latest articles about zinc', { contentBudget: 33000, digestThreshold: Infinity });
  const loadedT = withTopic.selected.map((x) => x.page.path);
  ok(loadedT.includes('summaries/r1.md') && !loadedT.includes('concepts/zinc-best.md'), 'PRECONDITION: the recent pages filled the budget, the best topic match did not fit', JSON.stringify(loadedT));
  ok(withTopic.budgetNotable === true && withTopic.budgetNotableReason === 'best' && withTopic.leftOutPaths.includes('concepts/zinc-best.md'),
    '★ a recent ask with a topic: the displaced best match raises the card (reason best, named in leftOut)', JSON.stringify({ n: withTopic.budgetNotable, why: withTopic.budgetNotableReason, lo: withTopic.leftOutPaths }));
  ok(noTopic.budgetNotable === false, 'without a topic the same pages raise no card (a plain recent ask matched only "latest articles")', JSON.stringify({ n: noTopic.budgetNotable, why: noTopic.budgetNotableReason }));
  // N8: every newest article read in full → no openings, and no "the next 0" sentence
  const P8 = T.buildPrompt(D, pages, [], 'ten newest articles please', 'balanced', null, {}, [], null);
  ok(P8.includes('Instructions (RECENCY query') && !P8.includes('[Openings of'), 'PRECONDITION: a recent ask with no openings');
  ok(!/next 0 newest/.test(P8) && !/OPENINGS of the next/.test(P8), '★ N8: no "OPENINGS of the next 0 newest articles" when nothing is skimmed');
  // N4: the record's pages never exceed maxPages and the openings are counted apart
  const rec = chat.normalizeReadRecord({ intent: 'recent', pages: 6, skimmed: 19, pageChars: 59000, pageBudget: 60000, maxPages: 50, cataloguePages: 126, catalogueChars: 11962, catalogueBudget: 12000 });
  ok(rec && rec.pages === 6 && rec.skimmed === 19, '★ N4: the normalised record keeps openings apart (19 openings beside 6 pages)', JSON.stringify(rec));
}

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
