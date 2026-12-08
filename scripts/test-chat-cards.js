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
    { path: 'summaries/d-dateline.md', content: fm({ type: 'summary', created: '2026-01-02' }) + '# Dichroic Coatings\n\n- Compiled into this wiki before 4 December 2026.\n- Field note by an invented glassblower, October 2025, on coatings.\n' },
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
  ok(!d.stated && d.dateLine && d.dateLine.includes('October 2025') && !d.dateLine.includes('4 December'),
    '★ a date line when nothing is stated; the line about the wiki itself ("compiled … before 4 December 2026") is skipped', J(d.dateLine));
  ok(/ · date line: "[^"]*October 2025[^"]*" · added 2026-01-02 · /.test(d.full) && !/stated/.test(d.full), 'the card quotes the date line and never calls it published or stated', d.full);
  const e = card('summaries/e-added.md');
  ok(e.added === '2026-02-01', '★ added = the EARLIEST log entry (a re-ingest higher in the file never wins)', e.added);
  ok(e.stated && e.stated.date === '2025-09-01' && / · stated 2025-09-01 \(key facts\) · /.test(e.full), '★ an article with no date of its own takes its supplement\'s, said "(key facts)"', e.full);
  ok(e.supplements.length === 2 && / · \+2 key facts · /.test(e.full), '★ its supplements are folded (a supplement of a supplement too) and counted', J(e.supplements));
  ok(!R.cards.has('summaries/e-added-key-facts-2026-12-04-ab12.md') && !R.cards.has('summaries/e-added-key-facts-part-2-2026-12-05-cd34.md'), '★ a folded supplement has no card of its own');
  const f = card('summaries/f-nodate.md');
  ok(f.added === null && / · added \? · /.test(f.full), 'no date at all: "added ?"', f.full);
  const g = card('summaries/glass-myths-2026-12-04-0bbd.md');
  ok(g.title === 'glass myths' && g.full.startsWith(`[${g.id}] S · glass myths · `), '★ no title of its own: the slug without the "-YYYY-MM-DD-xxxx" suffix', g.full);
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
  ok(a.short === `[${a.id}] S · Annealing Kilns · stated 2026-11-30` && e.short.endsWith(' · stated 2025-09-01 (key facts)') && f.short.endsWith(' · added ?'), 'the short source card carries one date', J([a.short, e.short, f.short]));
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 the blocks');
const score = (q) => { const t = new Set(tokenize(q)); return (p) => chat.__testing.scorePage(p, t); };
{
  const b1 = C.cardBlocks(R, 'what about kiln works?', { score: score('what about kiln works?') });
  const b2 = C.cardBlocks(R, 'enamel and fusing', { score: score('enamel and fusing'), readLastTime: new Set(['concepts/kiln.md']) });
  ok(b1.stable === b2.stable && b1.stable.length > 0, '★ the stable block is byte-identical across two questions and a follow-up');
  const srcLines = b1.stable.split('\n');
  ok(srcLines.length === 8 && srcLines[0].includes('glass myths') && srcLines[1].includes('Kiln Questions Answered') && srcLines[2].includes('Annealing Kilns') && srcLines[3].includes('Cullet Notes'), 'every source card, newest first (stated, else added)', b1.stable);
  ok(srcLines[srcLines.length - 1].includes('Fusing'), 'the undated source last');
  ok(b2.dynamic.startsWith(C.READ_LAST_TIME_LINE([card('concepts/kiln.md').id])), '★ "read last time" opens the question\'s block', b2.dynamic.split('\n')[0]);
  const ids = (text) => [...text.matchAll(/(?:^|\s)\[(\d+)\]/g)].map((m) => Number(m[1]));
  for (const [label, b] of [['b1', b1], ['b2', b2]]) {
    const shownInText = new Set(ids(b.stable + '\n' + b.dynamic));
    ok([...shownInText].every((i) => b.shownIds.has(i)) && [...b.shownIds.keys()].every((i) => shownInText.has(i)), `★ ${label}: every id in the text is in shownIds, and only those`, J({ text: [...shownInText], ids: [...b.shownIds.keys()] }));
  }
  ok(b1.dynamic.split('\n')[0] === card('entities/kiln-works.md').short, 'the question\'s words choose the first other card', b1.dynamic);
  ok(b1.shown.sources === 8 && b1.shown.other === 3 && b1.total === R.total, 'shown counts', J(b1.shown));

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

rmSync(TMP, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
