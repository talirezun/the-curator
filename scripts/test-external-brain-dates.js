#!/usr/bin/env node
/**
 * test-external-brain-dates.js — "my latest N" on a brain built ELSEWHERE
 * (2026-12-08). People adopt The Curator to maintain brains another tool or
 * the person wrote: such a brain has pages with frontmatter `created:` /
 * `date:` and a log.md that names none of them. Before this, every such page
 * had no date the code could select by (no own date, no ingest day), so a
 * date question answered "no source with a date".
 *
 * A SYNTHETIC external brain (invented names) on disk; the REAL route, with
 * the provider SDK faked (test-helpers/pinned-harness.mjs). No network, no spend.
 *
 *   §1 THE CARDS (chat-cards.js): a page no log entry names is placed by its
 *      frontmatter day (`created:`, else `date:`, a time after the day allowed),
 *      said "added", never stated or dated; it sorts AFTER every card with a date
 *      of its own or an ingest day (the own-date-first order); a page the log
 *      names (an agent's compile) keeps its old place, last.
 *   §2 THE SELECTION (chat-date-select.js): "my latest three articles" selects
 *      by those days, an own date first; a month selects by them too.
 *   §3 END TO END: the answer is told the code's list, each row "added … by the
 *      page's created date — never call it the source's date", and never "no
 *      source with a date"; the drawer's sentence for an empty "latest" ask has
 *      words, never "dated undefined".
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { startHarness, parsePrompt } from './test-helpers/pinned-harness.mjs';
import { loadAnswerModules } from './test-helpers/answer-modules.js';

const H = await startHarness();
const chat = await import('../src/brain/chat.js');
const P = await import('../src/brain/chat-plan.js');
const Cd = await import('../src/brain/chat-cards.js');
const DS = await import('../src/brain/chat-date-select.js');
const { AM } = await loadAnswerModules();

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const J = (x) => JSON.stringify(x);
const isPlan = (c) => c.system === P.PLANNER_SYSTEM;
const TODAY = '2026-12-08';

// ── The external brain ───────────────────────────────────────────────────
// Five articles with only a frontmatter day (three `created:`, one `date:`, one
// `created:` with a time), one with a date of its own (`published:`), one an
// agent compiled (the log names it), one with no day at all. log.md has a
// heading and no entry for any of them.
const fm = (o) => '---\n' + Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n---\n';
const BRAIN = [
  ['summaries/glass-tides.md', fm({ type: 'summary', created: '2025-03-14' }) + '# Glass Tides\n\nAn essay on harbour glass.\n'],
  ['summaries/ember-ledger.md', fm({ type: 'summary', date: '2025-06-02' }) + '# Ember Ledger\n\nNotes on kiln fuel.\n'],
  ['summaries/quiet-furnace.md', fm({ type: 'summary', created: '2025-09-21T08:15' }) + '# Quiet Furnace\n\nOn low-noise burners.\n'],
  ['summaries/salt-glaze.md', fm({ type: 'summary', created: '2024-11-30' }) + '# Salt Glaze\n\nA glaze that needs salt.\n'],
  ['summaries/cullet-yard.md', fm({ type: 'summary', created: '2025-01-09' }) + '# Cullet Yard\n\nWhere broken glass waits.\n'],
  ['summaries/old-manifesto.md', fm({ type: 'summary', created: '2025-10-01', published: '2023-04-05' }) + '# Old Manifesto\n\nWritten long ago.\n'],
  ['summaries/agent-digest-2025-11-02-ab12.md', fm({ type: 'summary', created: '2025-11-02' }) + '# Agent Digest\n\nAn agent wrote this.\n'],
  ['summaries/undated-scrap.md', '# Undated Scrap\n\nNo day anywhere.\n'],
];
const LOG = '# Log\n\n## [2025-11-02] mcp:compile_to_wiki | digest\nPages created or updated:\n  - summaries/agent-digest-2025-11-02-ab12.md\n\n';
const D = 'elsewhere';
{
  const W = path.join(H.DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
  mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: Elsewhere\n');
  writeFileSync(path.join(W, 'index.md'), '# Elsewhere\n');
  writeFileSync(path.join(W, 'log.md'), LOG);
  const big = 'filler words about glass and kilns. '.repeat(120);
  for (const [p, c] of BRAIN) writeFileSync(path.join(W, p), c + '\n' + big + '\n');
  // past the answer's budget, so the ask plans (and the code selects by date)
  for (let i = 0; i < 60; i++) writeFileSync(path.join(W, 'concepts', `c-${i}.md`), `# Concept ${i}\n\n${big}\n`);
}

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 the cards');
const cr = await Cd.loadCards(D, { today: TODAY });
const card = (p) => cr.cards.get(p);
{
  const g = card('summaries/glass-tides.md');
  ok(g.addedHow === 'created' && g.added === '2025-03-14' && g.sortKey === '2025-03-14' && !g.stated && !g.own,
    '★ a page no log entry names: placed by its `created:` day, said "added", no own date', J({ h: g.addedHow, a: g.added, k: g.sortKey }));
  ok(/ · no date of its own · added 2025-03-14 · /.test(g.full) && !/stated|dated/.test(g.full), 'its card says "no date of its own · added D" — never stated or dated', g.full);
  ok(card('summaries/ember-ledger.md').added === '2025-06-02' && card('summaries/ember-ledger.md').addedHow === 'created', '★ `date:` when there is no `created:`');
  ok(card('summaries/quiet-furnace.md').added === '2025-09-21', 'a day with a time after it ("2025-09-21T08:15") is that day', card('summaries/quiet-furnace.md').added);
  ok(Cd.wikiDayOf({ created: 'last spring' }) === null && Cd.wikiDayOf({ date: '2025-13' }) === null && Cd.wikiDayOf({ created: '2025-02-03 9:05' }) === '2025-02-03',
    'a frontmatter day must be a day (text or a month alone is none)');
  const ag = card('summaries/agent-digest-2025-11-02-ab12.md');
  ok(ag.addedHow === 'other' && ag.sortKey === '', 'CONTROL: a page the log names (an agent compiled it) keeps the old rule: no place by its day, last', J({ h: ag.addedHow, k: ag.sortKey }));
  ok(card('summaries/undated-scrap.md').sortKey === '' && card('summaries/undated-scrap.md').added === null, 'a page with no day anywhere: last');
  const b = Cd.cardBlocks(cr, 'anything', { score: () => 0 });
  const order = b.stable.split('\n').map((l) => (/ · ([^·]+?) · /.exec(l) || [])[1]);
  ok(J(order) === J(['Old Manifesto', 'Quiet Furnace', 'Ember Ledger', 'Glass Tides', 'Cullet Yard', 'Salt Glaze', 'Agent Digest', 'Undated Scrap']),
    '★ the own-date-first order: a date of its own (2023) first, then the frontmatter days newest first, then the agent\'s page and the page with none', J(order));
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 the selection');
{
  const latest = DS.dateAskOf('Can you check my latest three articles?', TODAY);
  const sel = DS.selectByDate(cr, latest);
  ok(J(sel.paths) === J(['summaries/old-manifesto.md', 'summaries/quiet-furnace.md', 'summaries/ember-ledger.md']) && sel.total === 3,
    '★ "my latest three articles" on a brain with no ingest log: selected (own date first, then by the days the pages were created)', J(sel));
  const all = DS.selectByDate(cr, DS.dateAskOf('Can you check my latest twenty articles?', TODAY));
  ok(!all.paths.includes('summaries/agent-digest-2025-11-02-ab12.md') && !all.paths.includes('summaries/undated-scrap.md') && all.paths.length === 6,
    'the agent\'s page and the page with no day never enter a date selection', J(all.paths));
  const june = DS.selectByDate(cr, DS.dateAskOf('What did I write in June 2025?', TODAY));
  ok(J(june.paths) === J(['summaries/ember-ledger.md']), 'a month selects by the frontmatter day too', J(june));
  const pd = chat.plannedDateOf(card('summaries/glass-tides.md'));
  ok(pd && pd.kind === 'added' && /added to the person's notes 14 March 2025/.test(pd.text) && /never call it the source's date/.test(pd.text),
    '★ the answer reads it as the day it was added, never as the source\'s date', J(pd));
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 end to end');
{
  H.answer = (call) => (isPlan(call) ? J({ open: [], by: 'date' }) : 'Newest first: Old Manifesto [source: summaries/old-manifesto.md].');
  H.fail = null;
  H.calls.length = 0;
  const s = await H.sse(D, { message: 'Can you check my latest three articles?' });
  const ans = H.calls.find((c) => !isPlan(c));
  ok(s.status === 200 && ans, 'PRECONDITION: the ask was answered', J(s.status));
  const files = parsePrompt(ans.prompt).files;
  ok(J(files.slice(0, 3)) === J(['summaries/old-manifesto.md', 'summaries/quiet-furnace.md', 'summaries/ember-ledger.md']), '★ the code\'s three are read', J(files));
  ok(ans.prompt.includes('The app chose the 3 newest sources') && !ans.prompt.includes("The app found no source of the person's own with a date"),
    '★ the answer is told the list — never "no source with a date"', ans.prompt.slice(ans.prompt.indexOf('- The app'), ans.prompt.indexOf('- The app') + 300));
  ok(/"Quiet Furnace" — no date of its own; added to the person's notes 21 September 2025 \(by the page's created date — never call it the source's date\)/.test(ans.prompt),
    '★ each such row says "added", never a publication date', ans.prompt.slice(ans.prompt.indexOf('- The app'), ans.prompt.indexOf('- The app') + 600));
  const pl = (s.frames.find((f) => f.type === 'done') || {}).read.plan;
  ok(pl && J(pl.dateSelected && pl.dateSelected.paths) === J(files.slice(0, 3)), 'the record carries the selection', J(pl));
  // the drawer's sentence for a "latest" ask with nothing dated (it said "dated undefined")
  const empty = AM.dateSelectedSentence({ dateSelected: { kind: 'latest', n: 5, paths: [] } });
  ok(empty === 'The app found no source with a date.' && !/undefined/.test(empty), '★ an empty "latest" selection, in words', empty);
  ok(AM.dateSelectedSentence({ dateSelected: { kind: 'month', month: '2025-07', paths: [] } }) === 'The app found no source dated July 2025.', 'CONTROL: an empty month keeps its sentence');
}

// ── §4 ───────────────────────────────────────────────────────────────────
// FINAL AUDIT A1: a page was dated from a sentence about something ELSE; the
// code then selected, ordered and labelled by that date.
section('§4 a date about something else is never the page\'s own');
{
  const OTHER = [
    'The EU AI Act was published in July 2024 and takes effect in stages.',
    'Thinking, Fast and Slow, the book from October 2011, still frames the debate.',
    'The original paper (June 2017) introduced attention.',
    'The report of 12 March 2020 cut rates to zero.',
    'As of January 2023 the tool had 100 million users, I note.',
    'In the episode, recorded 3 May 2019, the guest says X.',
    'A second edition dated 1 March 1999 exists.',
    'Research article citing the original paper (June 2017) on attention.',
    // AUDIT4 R1: the date must sit next to the kind or the dating verb; a long sentence is judged from its true start
    'Published in July 2024, the EU AI Act takes effect in stages.',
    'Released in March 2023, GPT-4 scored in the 90th percentile.',
    'Written in June 1949, Orwell\'s novel still frames the debate.',
    'This paper argues the crash of October 1987 was a liquidity event.',
    'This article revisits the launch of the iPhone in June 2007.',
    'Substack article by Jane Doe on how OpenAI launched ChatGPT in November 2022.',
    'Research report by Goldman Sachs: rates were cut on 12 March 2020.',
    'Study finds 40% of workers used AI in March 2024.',
    'Post-pandemic demand peaked in June 2022.',
    'Talk of a recession grew in October 2022.',
    'Paper losses reached $2bn in March 2020.',
    'Memo: the merger closed on 3 January 2022.',
    'Prices were accurate as of March 2021 in the cited survey.',
    'The committee\'s long-delayed quarterly report on monetary conditions across the euro area showed that rates were cut on 12 March 2020.',
    // a window cut mid-sentence would start right before "Research article," (a long run of letters puts the 90-character window's start there)
    `The committee of the long-delayed review of monetary conditions across the euro area ${'y'.repeat(56)} released Research article, June 2017.`,
    'Talk October 2022 was cancelled for want of a hall.',
    'Report June 2022 figures are in.',
    'The original paper dated June 2017 introduced attention.',
    'A second report dated 1 March 1999 exists.',
    // AUDIT5 S1 (a) a possessive or a long determiner phrase before the kind
    'The original Transformer paper was published in June 2017.',
    'The first GPT-4 technical report was released in March 2023.',
    'The landmark Nature article published in February 1998 was later retracted.',
    'A widely read Substack essay published in March 2023 made the same case.',
    'OpenAI blog post published in November 2022 announced ChatGPT.',
    'Vaswani\'s paper was published in June 2017.',
    'The author criticises Orwell\'s essay published in June 1946.',
    // (b) the date followed by a comma and a new subject
    'Released in March 2023 by OpenAI, GPT-4 scored in the 90th percentile.',
    'Published in July 2024 by the European Union, the AI Act takes effect in stages.',
    'Published in July 2024 in the Official Journal, the EU AI Act takes effect in stages.',
    'Written in June 1949 for a post-war audience, Orwell\'s novel still frames the debate.',
    // (c) the author slot swallowing a participle
    'Substack article by Jane Doe arguing March 2020 was the turning point.',
    'Article by Jane Doe revisiting 9 November 1989.',
    'Research article by Jane Doe covering the March 2020 crash.',
    // (d) a verb and someone else\'s work before the kind; a bare "on" between kind and date
    'Critics dismissed Orwell\'s essay, published in June 1949.',
    'Many cite Vaswani\'s paper (June 2017) as the turning point.',
    'Responds to Krugman\'s column (12 March 2020).',
    'Cites Shannon thesis, written in August 1937.',
    'Explains why Lancet paper, published in February 1998, was retracted.',
    'Essay on 9 November 1989 and the fall of the Berlin Wall.',
    'Article on May 1968 and the student movement.',
    // S3 an abbreviation is not a sentence end
    'The paper by Vaswani et al. published in June 2017.',
    'GPT-4 was built in the U.S. Released 14 March 2023.',
    'Essay by critics arguing March 2020.',
    'Transformer paper (June 2017) introduced attention.',
    'Research article (June 2017) introduced attention.',
    'Essay on 9 November 1989.',
    'Article on May 1968.',
    'Orwell\'s essay, published in June 1949.',
    'Vaswani\'s article, published in June 2017.',
    'The authors of the original attention paper, working across two labs and several product teams, published it in June 2017.',
  ];
  const got = OTHER.map((l) => Cd.ownDateOf(`## Key Takeaways\n- ${l}\n- Another line.\n`, TODAY));
  ok(got.every((x) => x === null), '★ sentences about another work or event (AUDIT3 A1 and AUDIT4 R1): none dates the page', J(OTHER.filter((l, i) => got[i])));
  const OWN = [
    ['Research article, October 2026; part of an invented series.', '2026-10'],
    ['Field essay by Jane Doe (August 2025): on coatings.', '2025-08'],
    ['An article by the studio, December 2026.', '2026-12'],
    ['Newsletter by Jane Doe, current as of July 2026: a follow-up.', '2026-07'],
    ['Written 4 May 2026 for the kiln club.', '2026-05-04'],
    ['This essay was published in September 2025.', '2025-09'],
    ['Research report from the kiln folder (PDF dated October 2025).', '2025-10'],
    ['Research paper by Jane Doe (May 2025, example.com), on kilns.', '2025-05'],
    ['Research report from the kiln folder (PDF dated October 2025) on agents.', '2025-10'],
    ['From Glass to Light article by Jane Doe (August 2025): a guide.', '2025-08'],
    ['Blog article by an invented author, current as of July 2026: a follow-up.', '2026-07'],
    ['Published: 4 May 2025, by Jane Doe; part of a series.', '2025-05-04'],
    ['Research paper by invented author (June 2025): kilns.', '2025-06'],
    ['Published on 12 March 2024', '2024-03-12'],
    ['Written in October 2025 by Jane Doe', '2025-10'],
    ['Date: 2024-03-12', '2024-03-12'],
    ['**Published:** 3 May 2025', '2025-05-03'],
    ['Memo: dated 3 January 2022 for the board.', '2022-01-03'],
  ];
  const own = OWN.map(([l]) => Cd.ownDateOf(`## Key Takeaways\n- ${l}\n`, TODAY));
  ok(own.every((x, i) => x && x.date === OWN[i][1]), '★ CONTROL: a sentence about THIS text still gives its own date', J(own.map((x, i) => [OWN[i][1], x && x.date])));
  // AUDIT5 position: a prose sentence dates the page only in its OPENING (first two body lines / first 400 characters); a labelled line anywhere
  const filler = Array.from({ length: 3 }, (_, i) => `- Plain line ${i}.`).join('\n');
  const deepProse = Cd.ownDateOf(`## Key Takeaways\n${filler}\n- Research article, October 2026; part of a series.\n`, TODAY);
  const deepLabel = Cd.ownDateOf(`## Key Takeaways\n${filler}\n- Published: 4 May 2026\n`, TODAY);
  const openLabel = Cd.ownDateOf(`## Key Takeaways\n- Published: 4 May 2026\n${filler}\n`, TODAY);
  const openProse = Cd.ownDateOf(`## Key Takeaways\n- Research article, October 2026; part of a series.\n${filler}\n`, TODAY);
  ok(deepProse === null && deepLabel === null && openProse && openProse.date === '2026-10' && openLabel && openLabel.date === '2026-05-04', '★ a prose sentence or a labelled line outside the opening gives no own date; in the opening both do', J([deepProse, deepLabel, openProse && openProse.date, openLabel && openLabel.date]));
  // end to end on cards: nine notes added 10–18 November, seven with such a sentence → "my latest five" are the five newest
  const pg = OTHER.slice(0, 8).map((l, i) => ({ path: `summaries/note-${i}.md`, content: `---\ntype: summary\n---\n# Note ${i}\n\n## Key Takeaways\n- ${l}\n` }));
  pg.push({ path: 'summaries/note-x.md', content: '---\ntype: summary\n---\n# Note X\n\n## Key Takeaways\n- Nothing dated.\n' });
  for (let i = 0; i < 6; i++) pg.push({ path: `summaries/old-${i}.md`, content: `---\ntype: summary\n---\n# Old ${i}\n\n- Plain.\n` });
  let log = '# Log\n';
  pg.forEach((p, i) => { const d = i < 9 ? `2026-11-${10 + i}` : `2026-09-1${i - 9}`; log += `## [${d}] ingest | x\nPages created or updated:\n  - ${p.path}\n\n`; });
  pg.push({ path: 'log.md', content: log });
  const cr2 = Cd.buildCards(pg, { today: TODAY });
  const sel = DS.selectByDate(cr2, DS.dateAskOf('What are my latest five articles?', TODAY));
  ok(J(sel.paths) === J(['summaries/note-x.md', 'summaries/note-7.md', 'summaries/note-6.md', 'summaries/note-5.md', 'summaries/note-4.md']), '★ "my latest five": the five newest notes (by the days they were added), none pushed out by a date about something else', J(sel.paths));
  ok(chat.plannedDateOf(cr2.cards.get('summaries/note-2.md')).text === "no date of its own; added to the person's notes 12 November 2026", 'the answer is told the day it was added — never "June 2017 … from the source\'s own text"', chat.plannedDateOf(cr2.cards.get('summaries/note-2.md')).text);
}

H.close && await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
