#!/usr/bin/env node
/**
 * test-chat-cards.js — the CARDS of Ask's "plan, then read" (2026-12-08,
 * src/brain/chat-cards.js): one line per page, from which the planner call
 * chooses what the answer reads. A SYNTHETIC wiki (invented names, nothing
 * personal); no model, no network.
 *
 *   §1 THE FIELDS: path-order ids; a source's stated date from `published:`, a
 *      labelled line, a byline; a date line when none (a line about the wiki
 *      itself skipped); added from the FIRST log entry, else `created:`, else
 *      "?"; a Key Facts supplement folded into its article (no card of its
 *      own), its stated date inherited "(key facts)"; a supplement of a
 *      supplement folded into the root article; a slug title without the MCP's
 *      date-hash suffix; a saved chat is `chat`; an entity/concept card is
 *      short with how many summaries link it (0 omitted).
 *   §2 THE BLOCKS: the stable block (every source card, newest first) is
 *      byte-identical across questions and follow-ups; the budget is never
 *      exceeded; past 60 % sources go short, past 75 % they are counted; the
 *      question's words choose the other cards, then the most linked; every
 *      id in the text is in shownIds and nothing else is; "read last time".
 *   §3 THE CACHE: loadCards re-reads only a changed file; a removed file drops
 *      out; pages handed in are never read again.
 *   §4 SMALL WIKI: domainNeedsPlanning (the Ask button's `planned`) agrees
 *      with needsPlanning (the send's decision) and with the answer's budgets.
 *   §5 FIX ROUND R (the live evaluation's T1 failure, invented names): own
 *      dates from the top lines only, content dates refused, newest first by
 *      own date, agent-written undated pages last, month-only inside its
 *      month, a companion folded, series and co-authors, chats last, one card
 *      per name, untitled titles; completePlan's additions and by-date order.
 *   §6 THE ADDITIONS ARE BOUNDED AND READ SECOND: a hub adds only matches, at
 *      most 10, a source naming the subject first; fitPlanned's extra tier.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, utimesSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'cards-'));
const DOM = path.join(TMP, 'domains');
mkdirSync(DOM, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = DOM;
process.env.CURATOR_NO_OPEN = '1';
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOM);
const C = await import('../src/brain/chat-cards.js');
const P = await import('../src/brain/chat-plan.js');
const chat = await import('../src/brain/chat.js');
const { tokenize } = await import('../src/brain/sharedbrain-delta.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const J = (x) => JSON.stringify(x);
const TODAY = '2026-12-08';
const fm = (o) => '---\n' + Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n---\n';
const entry = (date, kind, title, paths) => `## [${date}] ${kind} | ${title}\nPages created or updated:\n${paths.map((p) => '  - ' + p).join('\n')}\n\n`;

// ── The world ────────────────────────────────────────────────────────────
function world() {
  const pages = [
    { path: 'summaries/a-pub.md', content: fm({ type: 'summary', created: '2026-01-02', published: '2026-11-30' }) + '# Annealing Kilns\n\n## Key Takeaways\n- Annealing removes stress from [[kiln-works]] glass.\n' },
    { path: 'summaries/b-label.md', content: fm({ type: 'summary', created: '2026-01-02' }) + '# Batch Recipes\n\n- Published: April 23, 2026, by an invented author.\n\nSilica and soda.\n' },
    { path: 'summaries/c-byline.md', content: fm({ type: 'summary', created: '2026-01-02' }) + '# Cullet Notes\n\nMay 14, 2026 · 5 min read\n\nCullet is broken glass.\n' },
    { path: 'summaries/d-dateline.md', content: fm({ type: 'summary', created: '2026-01-02' }) + '# Dichroic Coatings\n\n- Compiled into this wiki before 4 December 2026.\n- Field essay by an invented glassblower, October 2025, on coatings.\n' },
    { path: 'summaries/h-content-date.md', content: fm({ type: 'summary', created: '2026-01-02' }) + '# Harbour Glass\n\n- The first harbour kiln opened in November 1998; the trade arrived in May 2001.\n' },
    { path: 'summaries/e-added.md', content: fm({ type: 'summary', created: '2026-03-03' }) + '# Enamel Basics\n\nEnamel is fused glass powder on [[kiln-works]].\n' },
    { path: 'summaries/f-nodate.md', content: '# Fusing\n\nFusing joins glass.\n' },
    { path: 'summaries/e-added-key-facts-2026-12-04-ab12.md', content: fm({ type: 'summary', created: '2026-12-04' }) + '## Key Takeaways\n- Fact supplement to [[summaries/e-added]]: its figures.\n\n## Key Facts\n- Published: 2025-09-01\n' },
    { path: 'summaries/e-added-key-facts-part-2-2026-12-05-cd34.md', content: fm({ type: 'summary', created: '2026-12-05' }) + '## Key Takeaways\n- Second fact supplement to [[summaries/e-added-key-facts-2026-12-04-ab12]], continuing it.\n' },
    { path: 'summaries/glass-myths-2026-12-04-0bbd.md', content: fm({ type: 'summary', created: '2026-12-04' }) + '## Key Takeaways\n- Glass is not a slow liquid; [[kiln-works]] says so.\n' },
    { path: 'summaries/s-saved-chat.md', content: fm({ type: 'summary', created: '2026-12-02' }) + '# Kiln Questions Answered\n\nA saved answer about [[kiln]].\n' },
    { path: 'entities/kiln-works.md', content: '# Kiln Works\n\nA workshop.\n' },
    { path: 'entities/lone-maker.md', content: '# Lone Maker\n\nNobody links here.\n' },
    { path: 'concepts/kiln.md', content: '# Kiln\n\nAn oven.\n' },
    { path: 'index.md', content: '# Index\n' },
    { path: 'log.md', content: '# Log\n'
      + entry('2026-01-10', 'ingest', 'Annealing', ['summaries/a-pub.md'])
      + entry('2026-12-06', 'ingest', 'Enamel again', ['summaries/e-added.md'])
      + entry('2026-02-01', 'ingest', 'Enamel', ['summaries/e-added.md'])
      + entry('2026-12-02', 'compile', 'Kiln Questions Answered', ['summaries/s-saved-chat.md'])
      + entry('2026-12-04', 'mcp:compile_to_wiki', 'Key facts', ['summaries/e-added-key-facts-2026-12-04-ab12.md', 'summaries/glass-myths-2026-12-04-0bbd.md']) },
  ];
  return pages;
}
const pages = world();
const R = C.buildCards(pages, { today: TODAY });
const card = (p) => R.cards.get(p);

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 the fields');
{
  const scope = pages.map((p) => p.path).filter((p) => /^(entities|concepts|summaries)\//.test(p)).sort();
  ok(scope.every((p, i) => R.byId.get(i + 1) === p), '★ ids are path-order numbers over the three folders (code units)', J([...R.byId]));
  ok(R.total === scope.length - 2, 'total counts cards: the two folded supplements have none', R.total);
  const a = card('summaries/a-pub.md');
  ok(a.kind === 'S' && a.stated && a.stated.date === '2026-11-30' && a.stated.how === 'published' && / · stated 2026-11-30 · added 2026-01-10 · /.test(a.full),
    '★ stated from `published:`; added from the log', a.full);
  ok(card('summaries/b-label.md').stated.date === '2026-04-23' && card('summaries/b-label.md').stated.how === 'label', '★ stated from a labelled line in the summary', J(card('summaries/b-label.md').stated));
  ok(card('summaries/c-byline.md').stated && card('summaries/c-byline.md').stated.date === '2026-05-14', '★ stated from a byline near the top', J(card('summaries/c-byline.md').stated));
  const d = card('summaries/d-dateline.md');
  ok(!d.stated && d.own && / · dated 2025-10 \(its text: "Field essay[^"]*"\)/.test(d.full) && !d.own.line.includes('4 December') && d.own.date === '2025-10',
    '★ the line about the wiki itself ("compiled … before 4 December 2026") is skipped', d.full);
  ok(/ · dated 2025-10 \(its text: "[^"]*October 2025[^"]*"\) · added 2026-01-02 · /.test(d.full) && !/stated/.test(d.full) && d.own && d.own.date === '2025-10',
    '★ a date the text gives as its OWN ("Field essay by …, October 2025"): "dated", with the words it comes from — never "stated"', d.full);
  const h = card('summaries/h-content-date.md');
  ok(!h.own && !h.stated && / · no date of its own · added 2026-01-02 · The first harbour/.test(h.full) && !/dated|date line|stated/.test(h.full),
    '★ a date the text TALKS ABOUT ("opened in November 1998") is not the page\'s date and is not shown', h.full);
  const e = card('summaries/e-added.md');
  ok(e.added === '2026-02-01', '★ added = the EARLIEST log entry (a re-ingest higher in the file never wins)', e.added);
  ok(e.stated && e.stated.date === '2025-09-01' && / · stated 2025-09-01 \(key facts\) · /.test(e.full), '★ an article with no date of its own takes its supplement\'s, said "(key facts)"', e.full);
  ok(e.supplements.length === 2 && / · \+2 key facts · /.test(e.full), '★ its supplements are folded (a supplement of a supplement too) and counted', J(e.supplements));
  ok(!R.cards.has('summaries/e-added-key-facts-2026-12-04-ab12.md') && !R.cards.has('summaries/e-added-key-facts-part-2-2026-12-05-cd34.md'), '★ a folded supplement has no card of its own');
  const f = card('summaries/f-nodate.md');
  ok(f.added === null && / · no date of its own · added \? · /.test(f.full) && f.sortKey === '', 'no date at all: "no date of its own · added ?", sorts last', f.full);
  const g = card('summaries/glass-myths-2026-12-04-0bbd.md');
  ok(g.title === 'Glass Myths' && g.full.startsWith(`[${g.id}] S · Glass Myths · `), '★ no title of its own: the slug without the "-YYYY-MM-DD-xxxx" suffix, titled as Sources title it', g.full);
  ok(g.first === 'Glass is not a slow liquid; kiln works says so.', 'the first line: links as their words, markdown stripped', g.first);
  ok(card('summaries/s-saved-chat.md').kind === 'chat' && card('summaries/s-saved-chat.md').full.includes('] chat · Kiln Questions Answered'), '★ a page first written by `compile` is a saved chat: kind chat');
  const kw = card('entities/kiln-works.md');
  ok(kw.kind === 'E' && kw.sources === 3 && kw.short === `[${kw.id}] E · Kiln Works · 3` && kw.full === kw.short, '★ an entity card: kind, title, how many summaries link it', kw.short);
  const lone = card('entities/lone-maker.md');
  ok(lone.short === `[${lone.id}] E · Lone Maker`, 'a count of 0 is omitted', lone.short);
  ok(card('concepts/kiln.md').kind === 'C' && card('concepts/kiln.md').sources === 1, 'a concept card: C, linked by the saved chat', card('concepts/kiln.md').short);
  ok(!R.cards.has('index.md') && !R.cards.has('log.md'), 'index.md and log.md have no card');
  // determinism
  const R2 = C.buildCards([...pages].reverse(), { today: TODAY });
  ok(J([...R.cards.values()].map((c) => c.full)) === J([...R2.cards.values()].map((c) => c.full)), 'deterministic: the same pages in another order give the same cards');
  // a short source card: id, kind, title and ONE date
  ok(a.short === `[${a.id}] S · Annealing Kilns · stated 2026-11-30 · added 2026-01-10` && e.short.endsWith(' · stated 2025-09-01 (key facts) · added 2026-02-01')
    && f.short.endsWith(' · no date of its own · added ?'), 'the short source card carries its own date (or says it has none) and the added day', J([a.short, e.short, f.short]));
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 the blocks');
const score = (q) => { const t = new Set(tokenize(q)); return (p) => chat.__testing.scorePage(p, t); };
{
  const b1 = C.cardBlocks(R, 'what about kiln works?', { score: score('what about kiln works?') });
  const b2 = C.cardBlocks(R, 'enamel and fusing', { score: score('enamel and fusing'), readLastTime: new Set(['concepts/kiln.md']) });
  ok(b1.stable === b2.stable && b1.stable.length > 0, '★ the stable block is byte-identical across two questions and a follow-up');
  const srcLines = b1.stable.split('\n');
  // own dates: a 11-30, c 05-14, b 04-23, d 2025-10, e 2025-09-01 (key facts); h: no own date and NO log entry (created only) →
  // placed by its created day AFTER every card with a date of its own or an ingest day (a brain built elsewhere, 2026-12-08;
  // retired pin: "no date of its own and not ingested → last (by path)", which put h after Fusing and Glass Myths);
  // glass myths (the log names it: mcp) → last; f none → last; the chat after every source
  const order = srcLines.map((l) => (/ · ([^·]+?) · /.exec(l) || [])[1]);
  ok(srcLines.length === 9 && J(order) === J(['Annealing Kilns', 'Cullet Notes', 'Batch Recipes', 'Dichroic Coatings', 'Enamel Basics', 'Harbour Glass', 'Fusing', 'Glass Myths', 'Kiln Questions Answered']),
    '★ every source card, newest first by its OWN date; a page no log entry names by its created day after those; an agent\'s page or no day at all → last (by path); the saved chat after every source', J(order));
  ok(srcLines[srcLines.length - 1].includes('] chat · '), 'the saved chat answer is the last card');
  ok(b2.dynamic.startsWith(C.READ_LAST_TIME_LINE([card('concepts/kiln.md').id])), '★ "read last time" opens the question\'s block', b2.dynamic.split('\n')[0]);
  const ids = (text) => [...text.matchAll(/(?:^|\s)\[(\d+)\]/g)].map((m) => Number(m[1]));
  for (const [label, b] of [['b1', b1], ['b2', b2]]) {
    const shownInText = new Set(ids(b.stable + '\n' + b.dynamic));
    ok([...shownInText].every((i) => b.shownIds.has(i)) && [...b.shownIds.keys()].every((i) => shownInText.has(i)), `★ ${label}: every id in the text is in shownIds, and only those`, J({ text: [...shownInText], ids: [...b.shownIds.keys()] }));
  }
  ok(b1.dynamic.split('\n')[0] === card('entities/kiln-works.md').short, 'the question\'s words choose the first other card', b1.dynamic);
  ok(b1.shown.sources === 9 && b1.shown.other === 3 && b1.total === R.total, 'shown counts', J(b1.shown));

  // A big wiki: the budget is never exceeded; sources past 60% go short, past 75% are counted.
  const big = [{ path: 'log.md', content: '# Log\n' }];
  for (let i = 0; i < 400; i++) big.push({ path: `summaries/s-${String(i).padStart(3, '0')}.md`, content: fm({ type: 'summary', created: `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}` }) + `# An Invented Long Title For Source Number ${i} About Glass\n\nThe first line of source ${i} talks about kilns and furnaces and annealing at length.\n` });
  for (let i = 0; i < 3000; i++) big.push({ path: `entities/e-${String(i).padStart(4, '0')}.md`, content: `# Entity ${i} ${i % 50 === 0 ? 'furnace' : 'other'}\n\nx\n` });
  const RB = C.buildCards(big, { today: TODAY });
  for (const budget of [8000, 20000, 40000, 60000]) {
    const b = C.cardBlocks(RB, 'furnace', { budget, score: score('furnace') });
    const total = b.stable.length + 1 + b.dynamic.length;
    ok(total <= budget, `★ budget ${budget}: stable + other ≤ budget`, total);
    ok(b.stable.length + 1 <= budget * C.STABLE_SHORT_SHARE + 1, `budget ${budget}: the stable block within 75 %`, b.stable.length);
  }
  const b40 = C.cardBlocks(RB, 'furnace', { budget: 40000, score: score('furnace') });
  const L = b40.stable.split('\n');
  const fullN = L.filter((l) => / · The first line/.test(l)).length;
  ok(fullN > 0 && L.some((l) => !/ · The first line/.test(l) && /^\[\d+\] S · /.test(l)) && /^\(… \d+ more sources not shown\)$/.test(L[L.length - 1]),
    '★ past 60 % sources go short, past 75 % they are counted', `${fullN} full · last: ${L[L.length - 1]}`);
  const fullChars = L.slice(0, fullN).reduce((a, l) => a + l.length + 1, 0);
  ok(fullChars <= 40000 * C.STABLE_FULL_SHARE, 'the full cards stay within 60 %', fullChars);
  const dyn = b40.dynamic.split('\n');
  ok(dyn[0].includes('furnace') && /^\(… \d+ more entity and concept pages not shown; the source pages link them\)$/.test(dyn[dyn.length - 1]), '★ the matching cards first, then the rest counted', `${dyn[0]} … ${dyn[dyn.length - 1]}`);
  ok(C.cardBlocks(RB, 'furnace', { budget: 40000, score: score('furnace') }).stable === C.cardBlocks(RB, 'annealing', { budget: 40000, score: score('annealing') }).stable, 'the stable block over budget is still question-independent');
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 the cache');
{
  const D = 'cardsdom';
  const W = path.join(DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
  writeFileSync(path.join(DOM, D, 'CLAUDE.md'), '# Domain: Cards\n');
  for (const p of pages) writeFileSync(path.join(W, p.path), p.content);
  C.__clearCardCache();
  const r1 = await C.loadCards(D, { today: TODAY });
  const n1 = C.__cardFileReads();
  ok(r1.total === R.total && J([...r1.cards.values()].map((c) => c.full)) === J([...R.cards.values()].map((c) => c.full)), 'loadCards from disk = buildCards over the same pages');
  ok(n1 === pages.length - 1, 'the first load reads every page and log.md (not index.md)', n1);
  await C.loadCards(D, { today: TODAY });
  ok(C.__cardFileReads() === n1, '★ an untouched wiki: no file is read again', C.__cardFileReads() - n1);
  const target = path.join(W, 'summaries/f-nodate.md');
  writeFileSync(target, '# Fusing Revised\n\nFusing joins glass, revised.\n');
  const later = new Date(Date.now() + 5000);
  utimesSync(target, later, later);
  const r3 = await C.loadCards(D, { today: TODAY });
  ok(C.__cardFileReads() === n1 + 1 && r3.cards.get('summaries/f-nodate.md').title === 'Fusing Revised', '★ a touched file is re-read (one read) and re-carded', C.__cardFileReads() - n1);
  rmSync(path.join(W, 'entities/lone-maker.md'));
  const r4 = await C.loadCards(D, { today: TODAY });
  ok(!r4.cards.has('entities/lone-maker.md') && r4.total === R.total - 1 && C.__cardFileReads() === n1 + 1, '★ a removed file drops out (no read)');
  const before = C.__cardFileReads();
  await C.loadCards(D, { pages, today: TODAY });
  ok(C.__cardFileReads() === before, 'pages handed in are never read from disk');
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 small wiki: the Ask button and the send agree');
{
  ok(C.SMALL_WIKI_CONTENT_CHARS === chat.__testing.CONTENT_BUDGET_CHARS && C.SMALL_WIKI_MAX_PAGES === chat.__testing.MAX_PAGES_LOADED,
    '★ the small-wiki rule uses the answer\'s own budgets (60,000 · 50 pages)');
  const mk = (name, n, size) => {
    const W = path.join(DOM, name, 'wiki');
    for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
    writeFileSync(path.join(W, 'index.md'), '# I\n' + 'x'.repeat(90000));   // index.md and log.md never count
    writeFileSync(path.join(W, 'log.md'), '# L\n');
    const out = [];
    for (let i = 0; i < n; i++) {
      const p = `concepts/c-${i}.md`;
      const content = '# C\n' + 'é'.repeat(size);    // 2 bytes a character: bytes over, characters under
      writeFileSync(path.join(W, p), content);
      out.push({ path: p, content });
    }
    return out;
  };
  const cases = [['tiny', 10, 100, false], ['wide', 51, 10, true], ['heavy', 20, 4000, true], ['bytes-only', 20, 2500, false]];
  for (const [name, n, size, want] of cases) {
    const pgs = mk(name, n, size);
    const viaButton = await C.domainNeedsPlanning(name);
    const viaSend = P.needsPlanning([...pgs, { path: 'index.md', content: 'x'.repeat(90000) }, { path: 'log.md', content: '' }]);
    ok(viaButton === want && viaSend === want, `★ ${name}: planned = ${want} for the button and for the send`, J({ viaButton, viaSend }));
  }
  ok(await C.domainNeedsPlanning('no-such-domain') === true, 'an unreadable wiki answers true (the costlier price is shown)');
}

// ── §5 ───────────────────────────────────────────────────────────────────
// FIX ROUND R (2026-12-08): the live evaluation's T1 failure, rebuilt with
// invented names. Five truly newest articles; five OLD papers an agent wrote
// on one recent day (each with its own older date in its text); a date the
// text talks about; a companion page of the same article; month-only dates
// inside one month; a draft; a saved chat; three namesake entity pages.
section('§5 fix round R: own dates, newest first, one card per article, the app\'s part of the plan');
{
  const W5 = [];
  let log5 = '# Log\n';
  const add = (p, content, date, kind = 'ingest') => { W5.push({ path: p, content }); if (date) log5 += entry(date, kind, p, [p]); return p; };
  const N1 = add('summaries/slow-cooling-season.md', fm({ type: 'summary' }) + '# Slow Cooling Season\n\n## Key Takeaways\n- Field essay by an invented writer, December 2026. Cooling slowly.\n', '2026-12-01');
  const N2 = add('summaries/kiln-logbook.md', fm({ type: 'summary' }) + '# Kiln Logbook\n\n## Key Takeaways\n- The logbook keeps every firing, worked on 14 and 15 November 2026.\n- by [[mara-vetro]] and [[ivo-pane]].\n', '2026-11-16');
  const N2C = add('summaries/kiln-logbook-numbers-2026-12-04-0bbd.md', fm({ type: 'summary', created: '2026-12-04' }) + '## Key Takeaways\n- Article 13 of the Kiln Diaries series by an invented writer.\n- Companion to [[summaries/kiln-logbook]], which covers the same firings.\n\n## Key Facts\n- Published: November 2026 on an invented blog.\n', '2026-12-04', 'mcp:compile_to_wiki');
  const N3 = add('summaries/crates-for-cullet.md', fm({ type: 'summary' }) + '# Crates for Cullet\n\nThe carrying problem.\n', '2026-11-15');
  add('summaries/crates-for-cullet-key-facts-2026-12-04-aa11.md', fm({ type: 'summary', created: '2026-12-04' }) + '## Key Takeaways\n- Fact supplement to [[summaries/crates-for-cullet]]: its figures.\n\n## Key Facts\n- Published: 2026-11-15\n', '2026-12-04', 'mcp:compile_to_wiki');
  const N4 = add('summaries/shop-window.md', fm({ type: 'summary' }) + '# Glass in the Shop Window\n\nWindows sell.\n', '2026-11-12');
  add('summaries/shop-window-key-facts-2026-12-04-bb22.md', fm({ type: 'summary', created: '2026-12-04' }) + '## Key Takeaways\n- Fact supplement to [[summaries/shop-window]]: stated in the November 2026 article.\n\n## Key Facts\n- Published November 2026.\n', '2026-12-04', 'mcp:compile_to_wiki');
  const N5 = add('summaries/bench-tools.md', fm({ type: 'summary' }) + '# Four Bench Tools\n\n- The blowpipe arrived in Europe in November 1622; the jacks followed in May 1701.\n', '2026-10-30');
  const DRAFT = add('summaries/kiln-x-piece.md', fm({ type: 'summary' }) + '# Kiln X Piece (DRAFT, NOT POSTED)\n\nA draft.\n', '2026-10-28');
  const OLDP = [
    ['old-a-2026-12-04-1111', '- Research paper by an invented author (May 2025, invented.example), on kilns.', '2025-05'],
    ['old-b-2026-12-04-2222', '- The paper behind the Kiln Diaries.\n\n## Key Facts\n- Research article, October 2026; Glass Notes Series, Kiln Diaries: Article 12.', '2026-10'],
    ['old-c-2026-12-04-3333', '- Blog article by an invented author, current as of July 2026: a follow-up.', '2026-07'],
    ['old-d-2026-12-04-4444', '- Glass Notes article by an invented author (August 2025): a guide.', '2025-08'],
    ['old-e-2026-12-04-5555', '- Research report from an invented folder (PDF dated October 2025) on agents.', '2025-10'],
  ].map(([slug, line, d]) => ({ p: add(`summaries/${slug}.md`, fm({ type: 'summary', created: '2026-12-04' }) + `## Key Takeaways\n${line}\n`, '2026-12-04', 'mcp:compile_to_wiki'), d }));
  const DEEP = add('summaries/old-f-2026-12-04-6666.md', fm({ type: 'summary', created: '2026-12-04' }) + '## Key Takeaways\n- On kiln policy.\n- Two.\n- Three.\n- Four.\n- Five.\n- Six.\n- A national kiln strategy was published in July 2025.\n', '2026-12-04', 'mcp:compile_to_wiki');
  const CHAT = add('summaries/a-what-are-my-kiln-topics-2026-11-08-f074.md', fm({ type: 'summary' }) + '# What Are My Kiln Topics\n\nAn earlier answer; see [[summaries/bench-tools]] and [[summaries/shop-window]].\n', '2026-11-08', 'compile');
  for (const [slug, title] of [['mara-vetro', 'Mara Vetro'], ['vetro-m', 'Mara Větro'], ['m-vetro', 'MARA VETRO!']]) add(`entities/${slug}.md`, `# ${title}\n\nAn invented glassblower.\n`);
  add('entities/ivo-pane.md', '# Ivo Pane\n\nAn invented writer.\n');
  add('summaries/vetro-profile.md', fm({ type: 'summary' }) + '# A Profile of Mara\n\nOn [[mara-vetro]], [[vetro-m]] and [[m-vetro]].\n', '2026-03-01');
  W5.push({ path: 'log.md', content: log5 });
  const R5 = C.buildCards(W5, { today: TODAY });
  const c5 = (p) => R5.cards.get(p);
  const b5 = C.cardBlocks(R5, 'Can you check my latest five articles?', { score: score('latest five articles') });
  const lines = b5.stable.split('\n');
  const pathAt = (l) => R5.byId.get(Number(/^\[(\d+)\]/.exec(l)[1]));
  ok(J(lines.slice(0, 5).map(pathAt)) === J([N1, N2, N3, N4, N5]), '★ T1 rebuilt: the five truly newest are the FIRST five source cards, in true order', J(lines.slice(0, 7)));
  ok(lines.slice(0, 5).every((l) => !/old-/.test(pathAt(l))), '★ no paper an agent wrote on the recent day is among them');
  const k2 = c5(N2);
  ok(!R5.cards.has(N2C) && k2.supplements.includes(N2C) && / · stated 2026-11 \(key facts\) · added 2026-11-16 · series: Kiln Diaries, Article 13 · by Mara Vetro and Ivo Pane · \+1 key facts/.test(k2.full),
    '★ a companion page of the same article folds into ONE card (its stated date, its series, the co-authors on the card)', k2.full);
  ok(k2.sortKey === '2026-11-16' && c5(N4).sortKey === '2026-11-12' && c5(N3).sortKey === '2026-11-15', '★ month-only dates sort inside their month, on the day each was ingested', J([k2.sortKey, c5(N3).sortKey, c5(N4).sortKey]));
  ok(/ · stated 2026-11 \(key facts\)/.test(c5(N4).full), 'a supplement\'s "Published November 2026" dates its article');
  ok(/ · no date of its own · added 2026-10-30/.test(c5(N5).full) && c5(N5).sortKey === '2026-10-30', '★ "arrived in Europe in November 1622" is not the page\'s date: no date of its own, placed by its ingest day', c5(N5).full);
  for (const { p, d } of OLDP) ok(c5(p).own && c5(p).own.date === d && / · dated \d{4}-\d{2} \((its text|its key facts)?.*"/.test(c5(p).full), `★ an agent-written paper is placed by its OWN date from its text (${d})`, c5(p).full);
  ok(c5(DEEP).own === null && c5(DEEP).sortKey === '' && lines.indexOf(c5(DEEP).full) > lines.indexOf(c5(OLDP[0].p).full),
    '★ a date deep in a list ("strategy was published in July 2025") is not read; written by an agent with no date of its own → after every dated card', c5(DEEP).full);
  ok(lines[lines.length - 1] === c5(CHAT).full && c5(CHAT).kind === 'chat', '★ the saved chat sits after every source', lines[lines.length - 1]);
  ok(c5(DRAFT).full.includes('(DRAFT, NOT POSTED)') && P.PLANNER_SYSTEM.includes('DRAFT or NOT POSTED is not a published piece'), 'a draft says so on its card; the planner is told what that means');
  // namesakes
  const ents = [...R5.cards.values()].filter((c) => c.kind === 'E' && /vetro/i.test(c.path));
  ok(ents.length === 1 && J(ents[0].aliases) === J(['entities/m-vetro.md', 'entities/vetro-m.md']) && ents[0].path === 'entities/mara-vetro.md' && ents[0].sources === 2,
    '★ three pages of one name ("Mara Vetro", "Mara Větro", "MARA VETRO!"): ONE card, the others follow it, its count the union', J(ents.map((c) => ({ p: c.path, a: c.aliases, n: c.sources }))));
  ok(![...b5.shownIds.values()].some((p) => ents[0].aliases.includes(p)), 'a namesake is never shown (its id cannot be chosen)');
  ok(J(P.pathsOf([{ path: ents[0].path }], R5.cards)) === J([ents[0].path, ...ents[0].aliases]), '★ opening the card reads its namesakes too');

  // completePlan: the app's part
  const sc = (q) => { const t = new Set(tokenize(q)); const by = new Map(W5.map((x) => [x.path, x])); return (p) => (by.has(p) ? chat.__testing.scorePage(by.get(p), t) : 0); };
  const plan = (chosen, by = 'relevance') => ({ ok: true, chosen: chosen.map((p) => ({ path: p, why: 'p' })), by, paths: P.pathsOf(chosen.map((p) => ({ path: p })), R5.cards), dropped: 0, capped: 0 });
  const e1 = P.completePlan(plan([ents[0].path]), R5, { score: sc('everything about Mara Vetro') });
  ok(J(e1.chosen.map((c) => c.path)) === J([ents[0].path, 'summaries/vetro-profile.md', N2]) && e1.added === 2 && e1.chosen.slice(1).every((c) => c.why.startsWith('added: a source that links Mara Vetro')),
    '★ an opened entity brings every source that links it or a namesake (best keyword match first), said as added by the app', J(e1.chosen));
  const e2 = P.completePlan(plan([ents[0].path]), R5, {});
  ok(J(e2.chosen.map((c) => c.path)) === J([ents[0].path, N2, 'summaries/vetro-profile.md']), 'at equal score, the newest source first', J(e2.chosen));
  ok(e1.paths.includes(N2C) && e1.paths.includes('entities/vetro-m.md'), 'their key facts and the namesakes follow in the read list');
  const many = W5.filter((x) => x.path.startsWith('summaries/') && !x.path.includes('key-facts') && x.path !== N2C && x.path !== CHAT).map((x) => x.path);
  const capped = P.completePlan(plan([...many.slice(0, 19), ents[0].path].slice(0, 20)), R5, {});
  ok(capped.chosen.length <= P.PLAN_MAX_PICKS, '★ never more than 20 picks with the added sources', capped.chosen.length);
  const linkedChat = P.completePlan(plan([CHAT]), R5, {});
  ok(J(linkedChat.chosen.map((c) => c.path)) === J([CHAT, N4, N5]) && /^added: a source the saved chat/.test(linkedChat.chosen[1].why),
    '★ a plan of saved chats only gets the sources the chat rests on', J(linkedChat.chosen));
  const shuffled = P.completePlan(plan([N5, ents[0].path, N2, OLDP[1].p, N1], 'date'), R5, {});
  ok(J(shuffled.chosen.map((c) => c.path).filter((p) => p.startsWith('summaries/')).slice(0, 4)) === J([N1, N2, N5, OLDP[1].p]) && shuffled.chosen[shuffled.chosen.length - 1].path === ents[0].path,
    '★ by date the CODE orders the chosen sources newest first by their own dates (12-01, 11-16, 10-30 ingested, then October 2026 month-only); the entity page after them', J(shuffled.chosen.map((c) => [c.path, (c5(c.path) || {}).sortKey])));
  // an untitled page's title in Sources and "Also read": the slug without the date-hash, as on its card
  const ct = chat.buildCitationTitles([OLDP[0].p], W5);
  const rt = chat.buildReadTitles([OLDP[0].p, N1], W5);
  ok(ct[OLDP[0].p] === 'Old A' && rt[OLDP[0].p] === 'Old A' && rt[N1] === 'Slow Cooling Season' && c5(OLDP[0].p).title === 'Old A',
    '★ an untitled page is "Old A" in Sources, "Also read" and on its card — never "Old A 2026 12 04 1111"', J({ ct, rt }));
  const rel = P.completePlan(plan([N5, N1]), R5, {});
  ok(J(rel.chosen.map((c) => c.path)) === J([N5, N1]), 'by relevance the planner\'s order stays');
}

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 fix round R: what the app adds is bounded and read second');
{
  const W6 = [];
  let log6 = '# Log\n';
  const day = (i) => `2026-${String(1 + (i % 11)).padStart(2, '0')}-${String(1 + (i % 27)).padStart(2, '0')}`;
  for (let i = 0; i < 40; i++) {
    const p = `summaries/s-${String(i).padStart(2, '0')}.md`;
    const links = ['[[hub-thing]]', ...(i < 15 ? ['[[mid-thing]]'] : [])].join(' ');
    const words = i === 7 ? 'about lanterns' : i === 9 ? 'Mid Thing is the subject here' : 'about glass';
    W6.push({ path: p, content: fm({ type: 'summary' }) + `# Source ${i}\n\nA source ${words}. ${links}\n` });
    log6 += entry(day(i), 'ingest', p, [p]);
  }
  W6.push({ path: 'entities/hub-thing.md', content: '# Hub Thing\n\nLinked by every source.\n' });
  W6.push({ path: 'entities/mid-thing.md', content: '# Mid Thing\n\nLinked by fifteen.\n' });
  W6.push({ path: 'log.md', content: log6 });
  const R6 = C.buildCards(W6, { today: TODAY });
  const by6 = new Map(W6.map((x) => [x.path, x]));
  const sc6 = (q) => { const t = new Set(tokenize(q)); return (p) => (by6.has(p) ? chat.__testing.scorePage(by6.get(p), t) : 0); };
  const plan6 = (paths) => ({ ok: true, chosen: paths.map((p) => ({ path: p, why: '' })), by: 'relevance', paths: P.pathsOf(paths.map((p) => ({ path: p })), R6.cards), dropped: 0, capped: 0 });
  ok(R6.cards.get('entities/hub-thing.md').sources === 40 && 40 > Math.max(P.PLAN_HUB_SOURCES, 40 * P.PLAN_HUB_SHARE), 'PRECONDITION: the hub is linked by all 40 sources');
  const hub = P.completePlan(plan6(['entities/hub-thing.md']), R6, { score: sc6('lanterns') });
  ok(J(hub.chosen.map((c) => c.path)) === J(['entities/hub-thing.md', 'summaries/s-07.md']), '★ a HUB adds only the sources the question\'s words pick out', J(hub.chosen));
  const mid = P.completePlan(plan6(['entities/mid-thing.md']), R6, { score: sc6('tell me everything') });
  ok(mid.added === P.PLAN_MAX_ADDED && mid.chosen.length === 1 + P.PLAN_MAX_ADDED, '★ at most PLAN_MAX_ADDED (10) sources are added for one plan', J({ added: mid.added }));
  ok(mid.chosen[1].path === 'summaries/s-09.md', '★ a source that NAMES the subject in its own words ranks first', J(mid.chosen.slice(0, 3)));
  const rest = mid.chosen.slice(2).map((c) => R6.cards.get(c.path).sortKey);
  ok(rest.every((k, i) => i === 0 || rest[i - 1] >= k), 'then newest first', J(rest));
  ok(J(mid.extraPaths) === J(mid.chosen.slice(1).map((c) => c.path)), 'extraPaths = the pages the app added', J(mid.extraPaths));

  // fitPlanned: the additions are read SECOND and are never "notable"
  const big = [{ path: 'summaries/p-main.md', content: '# Main\n\n## Key Facts\n- Figure: 421 of 636.\n\n' + 'main text line\n'.repeat(2400) }];
  for (let i = 0; i < 12; i++) big.push({ path: `summaries/x-${i}.md`, content: `# Extra ${i}\n\n` + `extra text ${i}\n`.repeat(400) });
  const paths6 = big.map((x) => x.path);
  const extra = new Set(paths6.slice(1));
  const plain = P.fitPlanned(big, paths6, 'figure');
  const tiered = P.fitPlanned(big, paths6, 'figure', { extra });
  const mainPlain = plain.selected.find((e) => e.page.path === 'summaries/p-main.md');
  const mainTiered = tiered.selected.find((e) => e.page.path === 'summaries/p-main.md');
  ok(mainTiered.page.content.length > 3 * mainPlain.page.content.length, '★ the planner\'s page keeps its room: the app\'s additions take at most 40 % of it', J({ plain: mainPlain.page.content.length, tiered: mainTiered.page.content.length }));
  ok(tiered.contentBytes <= 60000 && tiered.budgetNotable === false && tiered.notSentPaths.length === 0, '★ within 60,000; an addition with no room is never "notable"', J({ bytes: tiered.contentBytes, notSent: tiered.notSentPaths, extraNotSent: tiered.extraNotSentPaths }));
  const small = [{ path: 'summaries/p-main.md', content: '# Main\n\nshort\n' }, ...big.slice(1, 3)];
  const sp = small.map((x) => x.path);
  ok(J(P.fitPlanned(small, sp, 'q', { extra: new Set(sp.slice(1)) }).selected) === J(P.fitPlanned(small, sp, 'q').selected), 'when everything fits whole, the tiers change nothing');
  ok(J({ ...P.fitPlanned(big, paths6, 'figure', { extra: new Set() }), extraNotSentPaths: [] }) === J({ ...plain, extraNotSentPaths: [] }), 'no additions → exactly the one-tier fit');
}

rmSync(TMP, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
