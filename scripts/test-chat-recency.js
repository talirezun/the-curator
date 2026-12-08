#!/usr/bin/env node
/**
 * test-chat-recency.js — Ask's retrieval fixes of 2026-12-07 (owner F2, F3, F5
 * and the doubled-folder citation), over a SYNTHETIC domain written for this
 * suite (invented names, nothing personal), the REAL router, sendMessage and
 * llm.js; only the provider SDK is faked (test-helpers/pinned-harness.mjs).
 * No network, no spend.
 *
 * PLAN, THEN READ (2026-12-08) RETIRED the hand-written RECENT intent and its
 * skim (owner decision D7); the planner reads dates on cards instead
 * (test-chat-cards.js, test-chat-plan-read.js). Retired here BY NAME:
 *   §1 "★ recent: …" (18 positives), "★ NOT recent: …" / "…and it keeps its
 *      pre-recency class", "N for … is …" (recentCount) — replaced by §1 below:
 *      no ask is 'recent' any more and each keeps its pre-recency class;
 *   §4 the recent prompt ("★ the 5 newest articles are the FIRST five pages
 *      read", "the recent catalogue replaces the domain catalogue", the
 *      catalogue line pins, "★ today's date is in the recent prompt", "★ the
 *      recent catalogue holds its budget", "★ paths go on the newest lines
 *      first …");
 *   §5 "★ ONE provider call for a recent send", "the read frame lists the newest
 *      five first", "the prompt sent is the recent prompt", "★ the system prompt
 *      (the cached prefix) is the same for a recent and an ordinary ask", "the
 *      stored read record says intent recent", "★ a selection ask is never the
 *      recent intent", "★ plan == send for a recency-worded selection ask" (plan
 *      == send stays pinned by test-chat-pinned.js and test-chat-plan-read.js);
 *   §6 "★ a newest article left out of a recent ask: notable, reason recent,
 *      named", "selectRelevantPages: the recent pages first, marked recent";
 *   §9 the skim (every assertion, both pins 75d336ba… and 32963359…);
 *   §10 the recent topic, "★ a recent ask with a topic: the displaced best
 *      match raises the card", N8, N4's skim record.
 *
 * What stays:
 *   §1 NO ASK IS RECENT: the old positives classify as before the recent
 *      intent (detectQueryIntentWithoutRecency); an old record's 'recent' reads.
 *   §2 F2 THE ONE DATE RULE (pageDate): `published:` frontmatter, else the
 *      FIRST ingest/compile entry in log.md (earliest date, wherever it sits in
 *      the file), else `created:`, else none; deterministic over page order.
 *   §3 SUPPLEMENTS AND SAVED CHATS (card data now): a supplement takes its
 *      (newest) parent's date, sorts under it and is not an article; a
 *      `compile` page is a saved chat; the widened supplement wording + negatives.
 *   §6 F5 FILLERS DO NOT COUNT: a page read after the first skip does not make
 *      an answer notable; a page read BEFORE the skip still does.
 *   §7 F3 TITLES: a page with no `# H1` is listed by its path; the ordinary
 *      prompt is pinned by sha (unchanged by plan-then-read).
 *   §8 CITED PATHS: one rule on the server and in the Sources list.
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
section('§1 no ask is recent any more (plan, then read retired the intent)');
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
for (const q of [...RECENT_POSITIVES, ...RECENT_NEGATIVES]) {
  const got = chat.detectQueryIntent(q);
  ok(got !== 'recent' && got === chat.detectQueryIntentWithoutRecency(q), `★ never recent, its pre-recency class (${got}): "${q.slice(0, 50)}"`, got);
}
ok(!('recentAskOf' in chat) && !('isRecentAsk' in R) && !('buildSkim' in R) && !('buildRecentCatalogue' in R) && !('recentCount' in R),
  '★ retired: recentAskOf, isRecentAsk, recentCount, the recent catalogue and the skim are gone');
ok(chat.READ_INTENTS.includes('recent') && chat.BUDGET_NOTABLE_REASONS.includes('recent'), 'an answer recorded with intent / reason "recent" still reads');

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

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 F5 fillers do not count');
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
  const rr = chat.normalizeReadRecord({ intent: 'recent', pages: 2, pageChars: 1, pageBudget: 60000, cataloguePages: 1, catalogueChars: 1, catalogueBudget: 12000, budgetNotable: true, budgetNotableReason: 'recent' });
  ok(rr && rr.intent === 'recent' && rr.budgetNotableReason === 'recent', 'an OLD read record keeps intent and reason "recent"');
  const sp = chat.selectRelevantPages(pages, 'zinc kiln');
  ok(sp.selected.every((e) => !('recent' in e)) && !('recentCount' in sp), 'selectRelevantPages carries no recent field');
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

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
