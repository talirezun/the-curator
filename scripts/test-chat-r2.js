#!/usr/bin/env node
/**
 * test-chat-r2.js — Ask's "plan, then read", fix round R2 (2026-12-08), from
 * the live evaluation's run 2. A SYNTHETIC world (invented names); the REAL
 * router, sendMessage and llm.js with only the provider SDK faked
 * (test-helpers/pinned-harness.mjs). No network, no spend.
 *
 *   §1 VALUES THAT DIFFER (chat-differs.js): the code finds the same quantity
 *      with different values across the pages sent ("367" vs "~400 commits";
 *      "17 read / 7 write" vs "14 / 10"), and the same value with different
 *      target years on one page ("by 2030" vs "by 2026"); never a version, a
 *      day, a year, "N of M", a time series, a contrast on one line, two things
 *      on one page, or anything for a question that is not a comparison or a
 *      figures question. The planned prompt carries the block and its rule.
 *   §2 DATES: every source page sent carries its card's date ([Date: …]); a
 *      page with no own date but an ingest day says that day; a key-facts page
 *      carries its article's; a by-date plan lists the app's order, a
 *      month-only date placed by the code; the no-placeholder rule.
 *   §3 DILUTION: a page read in part keeps title, opening and Key Facts first,
 *      drops repeated lines and link lists; the fit gives every page its key
 *      facts before more prose; a fact question reads at most 8 pages, a bridge
 *      10; a list question is never capped; a source linking both opened
 *      subjects is added first.
 *   §4 FINDABILITY: the planner sees the pages whose TEXT names the question's
 *      rare words and, for "the latest …", a family's highest versions; a gap
 *      question sees each source's forward-looking line; the cached stable
 *      block is byte-identical whatever the question.
 *   §5 THE PLANNER CALL: PLAN_MAX_TOKENS 12,288 reaches the provider; the
 *      planner's prompt carries the text-match block; two calls.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { startHarness, parsePrompt } from './test-helpers/pinned-harness.mjs';
import { pagesOf } from './test-helpers/pinned-world.mjs';

const H = await startHarness();
const chat = await import('../src/brain/chat.js');
const P = await import('../src/brain/chat-plan.js');
const Cd = await import('../src/brain/chat-cards.js');
const Df = await import('../src/brain/chat-differs.js');
const { readWikiPages } = await import('../src/brain/files.js');
const T = chat.__testing;

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : ''}`);
}
const { lookUp } = await import('../src/brain/detail-lookup.js');
const section = (s) => console.log(`\n${s}`);
const J = (x) => JSON.stringify(x);
const isPlan = (c) => c.system === P.PLANNER_SYSTEM;
const para = (w, n) => (w + ' ').repeat(Math.ceil(n / (w.length + 1))).slice(0, n);
const fm = (o) => '---\n' + Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n---\n';

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 values that differ, found by the code');
{
  const A = { path: 'summaries/kilnora-case-study-key-facts-2026-12-04-aa01.md', content: fm({ type: 'summary' }) + '## Key Facts\n- Orchestrator sessions: roughly 300; sub-agents spawned: more than 400; commits: 367.\n- Lines of code: about 17,000 across 3 apps.\n' };
  const B = { path: 'summaries/year-in-glass-key-facts-2026-12-04-bb02.md', content: fm({ type: 'summary' }) + '## Key Facts\n- Four named products account for roughly 660 of those commits: Kilnora / Project-12 ~400; Glassmith 167; Furnace Tool 75; Other 51.\n- Kilnora: about 17,000 lines.\n' };
  const titleOf = (p) => (p === A.path ? 'Kilnora · A Case Study' : 'A Year in Glass');
  const g = Df.findDiffering([A, B], 'Do my numbers for Kilnora agree across articles?', { titleOf });
  const commits = g.find((x) => x.label === 'commit');
  ok(commits && commits.values.length === 2 && commits.values.some((v) => v.text === '367' && v.paths[0] === A.path) && commits.values.some((v) => /~400/.test(v.text) && v.paths[0] === B.path),
    '★ "367 commits" on one page and "Kilnora ~400" in another page\'s list of commits: found, each with its page', J(g));
  ok(!g.some((x) => x.label === 'line'), '"about 17,000 lines" on both pages agrees: not listed', J(g.map((x) => x.label)));

  const C = { path: 'summaries/glass-mcp-guide.md', content: '# The Glass MCP Guide\n\n## Key Facts\n- Glass MCP as described here: 24 tools, 17 that read and 7 that write.\n' };
  const E = { path: 'summaries/graph-to-glass.md', content: '# From Graph to Glass: the Glass MCP\n\n## Key Facts\n- Tool count as of 26 September 2026: 24 tools, 14 that read and 10 in the write block, of which seven change files on disk.\n' };
  const g2 = Df.findDiffering([C, E], 'How many tools does the Glass MCP have, and do my articles agree on the split?');
  const labels = g2.map((x) => x.label).sort();
  ok(J(labels) === J(['read', 'write']) && g2.every((x) => x.values.length === 2), '★ "17 read + 7 write" vs "14 read + 10 write": both differences found; the 24 tools they agree on is not', J(g2));

  const F = { path: 'summaries/kiln-energy-key-facts-2026-12-04-cc03.md', content: '# Kiln Energy Figures\n\n## Key Facts\n'
    + '- Agency projection as stated in the abstract: kiln electricity demand to more than double by 2030, reaching nearly 1,000 TWh.\n'
    + '- Agency projection as stated in the body: kiln energy use could double to nearly 1,000 TWh by 2026, 3.5% of demand.\n'
    + '- Kilns used 176 TWh in 2023.\n' };
  const g3 = Df.findDiffering([F], 'What energy figures did I cite for kilns?');
  ok(g3.length === 1 && g3[0].kind === 'year' && J(g3[0].values.map((v) => v.text)) === J(['nearly 1,000 by 2030', 'nearly 1,000 by 2026']),
    '★ the same 1,000 TWh tied to 2030 and to 2026 on ONE page is found; 176 TWh in 2023 is a time series, not a difference', J(g3));

  // precision
  ok(Df.findDiffering([A, B], 'Tell me about Kilnora.').length === 0 && Df.findDiffering([F], 'Tell me about Kiln Energy.').length === 0,
    '★ a question that is neither a comparison nor a figures question gets no list (not even the 2030 / 2026 projection)');
  const noise = [
    { path: 'summaries/n1.md', content: '# Glass Runs\n\n- Model Haiku 4.5 read and saved in 5 of 8 runs; Sonnet 5 in 8 of 8 runs on 25 September 2026.\n- Version v3.80.0 shipped; Article 12 of the series.\n- Glass members on 20 September 2026: 94 members.\n- 48 to 72 developer-months versus about 2.\n' },
    { path: 'summaries/n2.md', content: '# Glass Runs Again\n\n- Model Haiku 4.6 read and saved in 7 of 8 runs; Sonnet 6 in 6 of 8 runs on 25 September 2026.\n- Version v3.81.0 shipped; Article 13 of the series.\n- Glass members on 30 September 2026: 97 members.\n- 48 to 72 developer-months versus about 2.\n' },
  ];
  ok(Df.findDiffering(noise, 'Do my Glass numbers agree across runs?').length === 0, '★ never a version, an article number, "N of M", a time series by date, or a contrast both pages state', J(Df.findDiffering(noise, 'Do my Glass numbers agree across runs?')));
  const onePage = { path: 'summaries/one.md', content: '# Glass Tests\n\n- Glass pricing document: 29 facts kept.\n- Glass operating plan: 64 facts kept.\n' };
  ok(Df.findDiffering([onePage], 'Do my Glass numbers agree?').length === 0, '★ two values on ONE page are two things, not a difference');

  // the planned prompt carries the block and its rule — and nothing when nothing differs
  const cards = new Map([[A.path, null], [B.path, null]].filter(() => false));
  const plan = (paths) => ({ origin: 'planner', paths, chosen: paths.map((p) => ({ path: p, why: '' })), by: 'relevance', cards, cardsTotal: 9 });
  const pr = T.buildPlannedPrompt('d', [A, B], [], 'Do my numbers for Kilnora agree across articles?', 'balanced', null, {}, [], plan([A.path, B.path]));
  ok(pr.includes(Df.DIFFERS_HEADER) && pr.includes(Df.DIFFERS_RULE) && pr.indexOf(Df.DIFFERS_HEADER) > pr.lastIndexOf('--- FILE:') && pr.indexOf(Df.DIFFERS_HEADER) < pr.indexOf('[New message from user]'),
    '★ the planned prompt lists the differing values after the pages, and its rule tells the answer to give each with its source');
  ok(/\[source: summaries\/kilnora-case-study-key-facts-2026-12-04-aa01\.md\]/.test(pr.slice(pr.indexOf(Df.DIFFERS_HEADER))), 'each value names its page as a citation');
  const quiet = T.buildPlannedPrompt('d', [A, B], [], 'Tell me about Kilnora.', 'balanced', null, {}, [], plan([A.path, B.path]));
  ok(!quiet.includes(Df.DIFFERS_HEADER) && !quiet.includes(Df.DIFFERS_RULE), 'nothing differs → no block, no rule');
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 each page\'s date, as the answer reads it');
{
  const log = '# Log\n'
    + '## [2026-10-30] ingest | four verbs\nPages created or updated:\n  - summaries/four-verbs.md\n\n'
    + '## [2026-12-04] mcp:compile_to_wiki | four verbs facts\nPages created or updated:\n  - summaries/four-verbs-key-facts-2026-12-04-dd04.md\n\n'
    + '## [2026-12-04] mcp:compile_to_wiki | paper\nPages created or updated:\n  - summaries/annealing-paper-2026-12-04-ee05.md\n\n'
    + '## [2026-11-16] ingest | details\nPages created or updated:\n  - summaries/kiln-details.md\n\n';
  const pages = [
    { path: 'log.md', content: log },
    { path: 'summaries/four-verbs.md', content: fm({ type: 'summary', date: '2026-10-30' }) + '# Melt, Blow, Cut, Polish\n\n## Key Takeaways\n- Four verbs of glass.\n' },
    { path: 'summaries/four-verbs-key-facts-2026-12-04-dd04.md', content: fm({ type: 'summary' }) + '## Key Takeaways\n- Fact supplement to [[summaries/four-verbs]]: its figures.\n\n## Key Facts\n- Four verbs, four eras.\n' },
    { path: 'summaries/annealing-paper-2026-12-04-ee05.md', content: fm({ type: 'summary' }) + '# Annealing Paper\n\n## Key Facts\n- Research article, October 2026; the annealing study.\n' },
    { path: 'summaries/kiln-details.md', content: fm({ type: 'summary' }) + '# Kiln Details\n\n- Published: November 2026\n\nDetails.\n' },
  ];
  const cr = Cd.buildCards(pages, { today: '2026-12-08' });
  const verbs = cr.cards.get('summaries/four-verbs.md');
  ok(verbs.addedHow === 'ingest' && verbs.dateKind === 'added', 'PRECONDITION: the four-verbs card has no own date, an ingest day', J(verbs));
  ok(J(chat.plannedDateOf(verbs)) === J({ text: "no date of its own; added to the person's notes 30 October 2026", kind: 'added' }), '★ a page with only an ingest day: that day, said as the day it was added');
  // fix round R3: a month-only date says the day is not recorded (retired form: "… (month only) — stated by the source" alone)
  ok(chat.plannedDateOf(cr.cards.get('summaries/annealing-paper-2026-12-04-ee05.md')).text === "October 2026 (month only) — from the source's own text; give the month only — the day is not recorded", 'a month-only own date says so');
  ok(chat.plannedDateOf(cr.cards.get('summaries/kiln-details.md')).text === 'November 2026 (month only) — stated by the source; give the month only — the day is not recorded', 'a stated date says so');
  ok(chat.humanDate('2026-10-30') === '30 October 2026' && chat.humanDate('2026-10') === 'October 2026 (month only)' && chat.humanDate('soon') === 'soon', 'dates in words');
  const chosen = ['summaries/kiln-details.md', 'summaries/four-verbs.md', 'summaries/annealing-paper-2026-12-04-ee05.md'];
  const plan = { origin: 'planner', paths: P.pathsOf(chosen.map((p) => ({ path: p })), cr.cards), chosen: chosen.map((p) => ({ path: p, why: '' })), by: 'date', cards: cr.cards, cardsTotal: cr.total, today: '2026-12-08' };
  const pr = T.buildPlannedPrompt('d', pages, [], 'What did I write in October?', 'balanced', null, {}, [], plan);
  ok(pr.includes("--- FILE: summaries/four-verbs.md ---\n[Date: no date of its own; added to the person's notes 30 October 2026]\n"), '★ the four-verbs page carries its day under its file header (it read "date not recorded" before)', pr.slice(pr.indexOf('--- FILE: summaries/four-verbs.md'), pr.indexOf('--- FILE: summaries/four-verbs.md') + 200));
  ok(pr.includes('--- FILE: summaries/four-verbs-key-facts-2026-12-04-dd04.md ---\n[Key facts of the source "Melt, Blow, Cut, Polish" — that source\'s date: '), '★ a key-facts page carries its article\'s title and date');
  const list = pr.slice(pr.indexOf(chat.DATE_ORDER_LIST_HEADER));
  // fix round R4 retired the form "…; placed by the day it was added, 16 November 2026" (run 4's answers echoed the
  // added DAY as the date: "December 2026 (month only) — added 1 December 2026"); the place is said, never the day
  ok(pr.includes(chat.DATE_ORDER_LIST_HEADER) && list.includes('1. "Kiln Details" — November 2026 (month only) — stated by the source; give the month only — the day is not recorded' + chat.PLACED_BY_ADDED) && !/16 November 2026/.test(list)
    && /2\. "Melt, Blow, Cut, Polish" — no date of its own; added to the person's notes 30 October 2026/.test(list)
    && /3\. "Annealing Paper" — October 2026 \(month only\) — from the source's own text; give the month only — the day is not recorded; placed after every source with a day in October 2026/.test(list),
    '★ a by-date plan lists the app\'s order; a month-only date says where the code placed it', list.slice(0, 800));
  ok(!/say "date not recorded" — never present the day/.test(pr) && /give that day as "added <day>"/.test(pr), 'the date rule gives an added day instead of "date not recorded"');
  ok(chat.PLANNED_ANSWER_RULES.includes('never invent a placeholder') && pr.includes(chat.PLANNED_ANSWER_RULES), '★ the rule against an invented series item (an invented title for a missing number)');
  const rel = T.buildPlannedPrompt('d', pages, [], 'What is the four verbs page about?', 'balanced', null, {}, [], { ...plan, by: 'relevance' });
  ok(!rel.includes(chat.DATE_ORDER_LIST_HEADER) && rel.includes('[Date: '), 'by relevance: no order list, the pages still dated');
  const ent = T.buildPlannedPrompt('d', [...pages, { path: 'entities/kiln.md', content: '# Kiln\n' }], [], 'q', 'balanced', null, {}, [], { ...plan, chosen: [{ path: 'entities/kiln.md', why: '' }], paths: ['entities/kiln.md'], by: 'relevance' });
  ok(ent.includes('--- FILE: entities/kiln.md ---\n# Kiln'), 'an entity page has no date line');
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 dilution: what a page read in part keeps, the focus caps');
{
  const long = fm({ type: 'summary' }) + '# Kilnora Case Study\n\nOne person, eight weeks, a kiln controller.\n\n## Key Takeaways\n'
    + Array.from({ length: 12 }, (_, i) => `- Documentation served as the control plane for the agents${['', ' here', ' too', ' indeed', ' again', ' as ever', ' once more', ' as before', ' still', ' always', ' throughout', ' overall'][i]}.`).join('\n') + '\n'
    + ['amber', 'cobalt', 'ruby', 'opal', 'jade', 'onyx', 'pearl', 'slate', 'umber', 'ochre', 'teal', 'coral', 'ivory', 'sable', 'flax', 'moss', 'rust', 'plum', 'sage', 'wheat']
      .map((w) => `- ${para(`${w} takeaway about ${w} furnace habits and ${w} moulds`, 140)}`).join('\n') + '\n\n## Entities Mentioned\n'
    + Array.from({ length: 30 }, (_, i) => `- [[maker-${i}]]`).join('\n') + '\n\n## Notes\n' + para('notes about the build', 2000)
    + '\n\n## Key Facts\n- Commits: 367; agents: more than 400.\n- Response time: about 480 ms.\n';
  const part = P.plannedPart(long, 'What are the lessons of the kiln controller?', 1500);
  ok(part && part.content.length <= 1500, 'within its share', part && part.content.length);
  ok(part && /367/.test(part.content) && /480 ms/.test(part.content) && /^# Kilnora Case Study/.test(part.content), '★ the title and the Key Facts (the figures) are kept', part && part.content);
  ok(part && (part.content.match(/control plane/g) || []).length === 1, '★ a line repeated twelve times is kept once', part && (part.content.match(/control plane/g) || []).length);
  ok(part && !/maker-\d/.test(part.content), '★ the "Entities Mentioned" link list is never read in part');
  const dg = chat.digestPage(long, 'What are the lessons of the kiln controller?', 1500);
  ok(dg && (dg.content.match(/control plane/g) || []).length > 1, 'CONTROL: the keyword path\'s digest (unchanged) keeps the repeats', dg && (dg.content.match(/control plane/g) || []).length);
  ok(P.plannedPart('short', 'q', 100) === null, 'a page that fits is not cut');
  // Key Facts come before other lines with figures
  const kfFirst = '# Glaze Notes\n\nOpening.\n\n## Body\n' + Array.from({ length: 40 }, (_, i) => `- Batch ${i} fired at ${1100 + i} degrees for ${3 + i} hours in kiln ${i}.`).join('\n')
    + '\n\n## Key Facts\n- Kilnora glazes with cobalt.\n- Kilnora cools slowly overnight.\n- Kilnora sells through one gallery.\n';
  const kp = P.plannedPart(kfFirst, 'glaze', 700);
  ok(kp && /cobalt/.test(kp.content) && /one gallery/.test(kp.content), '★ the Key Facts (even without a figure) come before body lines with figures', kp && kp.content);

  // the fit: a key-facts page keeps its facts while long prose pages share the rest
  const kf = { path: 'summaries/k-key-facts-2026-12-04-ff06.md', content: fm({ type: 'summary' }) + '## Key Facts\n' + Array.from({ length: 30 }, (_, i) => `- Figure ${i}: ${1000 + i} units of glass measured.`).join('\n') + '\n' };
  const prose = Array.from({ length: 18 }, (_, i) => ({ path: `summaries/prose-${i}.md`, content: `# Prose ${i}\n\n` + para(`prose about glass ${i}`, 9000) }));
  const fit = P.fitPlanned([kf, ...prose], [...prose.map((p) => p.path), kf.path], 'glass');
  const kfSent = fit.selected.find((s) => s.page.path === kf.path);
  ok(kfSent && kfSent.page.content.includes('Figure 29'), '★ the key-facts page (its need is under a fair share) is sent whole after 18 long pages', kfSent && kfSent.page.content.length);
  ok(fit.contentBytes <= 60000 && fit.selected.length === 19, '60,000 held, every page sent', J({ b: fit.contentBytes, n: fit.selected.length }));

  // a LONG page with a large Key Facts section keeps all its facts: every page first gets up to its need
  // (title, opening, Key Facts) within a fair share, then the rest is shared by length
  const bigKf = { path: 'summaries/big-key-facts.md', content: '# Big Facts\n\nOpening line.\n\n## Key Facts\n'
    + Array.from({ length: 60 }, (_, i) => `- Measured figure ${i}: ${2000 + i} units of glass in batch ${i}, lot ${i * 7}.`).join('\n')
    + '\n\n## Body\n' + Array.from({ length: 60 }, (_, i) => `- body line ${i} ${para(`prose word${i}`, 80)}`).join('\n') + '\n' };
  const fitBig = P.fitPlanned([bigKf, ...prose], [...prose.map((p) => p.path), bigKf.path], 'glass');
  const bigSent = fitBig.selected.find((x) => x.page.path === bigKf.path);
  ok(bigSent && bigSent.digest && bigSent.page.content.includes('Measured figure 59') && fitBig.contentBytes <= 60000,
    '★ a long page whose Key Facts exceed an equal share keeps every fact (need first, then the rest by length)', bigSent && bigSent.page.content.length);
  // room a part leaves (its repeats left out) goes to the other pages read in part
  const rep = { path: 'summaries/repeats.md', content: '# Repeats\n\n' + Array.from({ length: 80 }, () => '- The same sentence about the kiln and the glass, again and again.').join('\n') + '\n' };
  const dist = { path: 'summaries/distinct.md', content: '# Distinct\n\n' + Array.from({ length: 120 }, (_, i) => `- line ${i}: ${['amber', 'cobalt', 'ruby', 'opal', 'jade', 'onyx'][i % 6]}${i} furnace${i} batch${i} mould${i} lustre${i} enamel${i}.`).join('\n') + '\n' };
  const fitRoom = P.fitPlanned([rep, dist], [rep.path, dist.path], 'glass', { contentBudget: 4000 });
  const dSent = fitRoom.selected.find((x) => x.page.path === dist.path);
  ok(dSent && dSent.page.content.length > 3000 && fitRoom.contentBytes <= 4000, '★ the room a page of repeats leaves is given to the other page read in part (budget held)', J({ d: dSent && dSent.page.content.length, b: fitRoom.contentBytes }));

  // focus caps
  ok(P.focusOf('How many tools does the Glass MCP have?') === 'fact' && P.focusOf('Which concepts link Kilnora to Glassmith?') === 'bridge'
    && P.focusOf('List every article in the series, how many there are.') === null && P.focusOf('What do I keep coming back to?') === null
    && P.focusOf('How many tools does it have, and do my articles agree on the split?') === null, '★ fact / bridge / never a list, "every" or whether sources agree');
  const cards = new Map();
  const picks = Array.from({ length: 14 }, (_, i) => `summaries/p-${String(i).padStart(2, '0')}.md`);
  for (const [i, p] of picks.entries()) cards.set(p, { id: i + 1, path: p, kind: 'S', title: `P ${i}`, sortKey: '', supplements: [], aliases: [], linkedFrom: [] });
  const parsed = { ok: true, chosen: picks.map((p) => ({ path: p, why: 'x' })), by: 'relevance', paths: picks.slice(), dropped: 0, capped: 0 };
  const f = P.completePlan(parsed, { cards, pages: [] }, { question: 'How many tools does it have?' });
  ok(f.chosen.length === P.PLAN_FACT_MAX_PICKS && J(f.chosen.map((c) => c.path)) === J(picks.slice(0, 8)) && f.capped === 6, '★ a fact question reads the planner\'s first 8 pages (the rest counted as capped)', J({ n: f.chosen.length, capped: f.capped }));
  const b = P.completePlan(parsed, { cards, pages: [] }, { question: 'What connects P 1 to P 2?' });
  ok(b.chosen.length === P.PLAN_BRIDGE_MAX_PICKS, '★ a bridge question reads at most 10', b.chosen.length);
  const l = P.completePlan(parsed, { cards, pages: [] }, { question: 'List every page, how many there are.' });
  ok(l.chosen.length === 14 && !l.capped, 'a list question is never capped');
  const n = P.completePlan(parsed, { cards, pages: [] });
  ok(n.chosen.length === 14, 'no question → as before');

  // a source linking BOTH opened subjects is added first
  const c2 = new Map();
  const mk = (p, o) => c2.set(p, { id: c2.size + 1, path: p, kind: 'S', title: p, sortKey: '2026-01-01', supplements: [], aliases: [], linkedFrom: [], ...o });
  for (const s of ['summaries/a1.md', 'summaries/a2.md', 'summaries/a3.md', 'summaries/both.md', 'summaries/b1.md']) mk(s, {});
  mk('entities/alpha.md', { kind: 'E', title: 'Alpha', linkedFrom: ['summaries/a1.md', 'summaries/a2.md', 'summaries/a3.md', 'summaries/both.md'] });
  mk('entities/beta.md', { kind: 'E', title: 'Beta', linkedFrom: ['summaries/b1.md', 'summaries/both.md'] });
  const pb = { ok: true, chosen: [{ path: 'entities/alpha.md', why: '' }, { path: 'entities/beta.md', why: '' }], by: 'relevance', paths: [], dropped: 0, capped: 0 };
  const done = P.completePlan(pb, { cards: c2, pages: [] }, { question: 'What connects Alpha to Beta?' });
  ok(done.chosen[2] && done.chosen[2].path === 'summaries/both.md', '★ the source that links both opened subjects is added first', J(done.chosen.map((c) => c.path)));
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 findability: the question\'s words in the pages\' text; a gap question\'s lines');
{
  const pages = [{ path: 'log.md', content: '# Log\n' }];
  for (let i = 0; i < 60; i++) pages.push({ path: `summaries/s-${String(i).padStart(2, '0')}.md`, content: `# Source ${i}\n\nA note on glass ${i} that mentions Glassco Ember ${i % 3 === 0 ? '4.5' : '4.6'} in passing.\n` });
  pages.push({ path: 'summaries/newest-models.md', content: '# Shop Notes\n\n## Key Facts\n- Model options added: Glassco Ember 5.5 and Glassco Flint 5.5.\n' });
  pages.push({ path: 'summaries/audit-notes.md', content: '# Build Notes\n\n## Key Facts\n- Flint 5.5 orchestrated; Blaze 5.2 for the hardest audits.\n' });
  pages.push({ path: 'summaries/older-blaze.md', content: '# Older Notes\n\nGlassco Blaze 5.1 was tried once. Release 0.9.4 of the kiln tool shipped.\n' });
  pages.push({ path: 'summaries/analysis-2026-11-08-aa77.md', content: fm({ type: 'summary' }) + '# If you analyse my notes, what is missing\n\n## Key Takeaways\n- Four undiscovered research angles were identified: kiln tokenomics, handoff security, cooperative governance, conductor load.\n' });
  pages.push({ path: 'summaries/roadmap.md', content: '# Furnace Roadmap\n\n- Mainnet 1.0 is planned after an external audit.\n- Calendar support is planned, no date promised.\n' });
  const cr = Cd.buildCards(pages, { today: '2026-12-08' });
  // v4.22.0: textMatches (a rare-word test that named the page, never the line) is
  // retired; the block's rows are the look-up's lines (detail-lookup.js) under the
  // family's highest versions.
  const rowsOf = (q) => Cd.detailRows(cr, q, lookUp(Cd.lookPages(cr.pages), q).hits);
  const m = rowsOf('What are the latest Glassco models I mention in my notes?');
  const top = m.slice(0, 3).map((x) => x.card.path);
  ok(top.includes('summaries/newest-models.md') && top.includes('summaries/audit-notes.md'), '★ "the latest Glassco models": the pages naming the family\'s highest versions come first (Blaze 5.2 counts: "Glassco Blaze" is written elsewhere)', J(m.map((x) => [x.card.path, x.note])));
  ok(!m.slice(0, 2).some((x) => /s-\d\d/.test(x.card.path)), 'the 60 pages naming old versions come after');
  const r = rowsOf('What changed in release 0.9.4?');
  ok(r.length && r[0].card.path === 'summaries/older-blaze.md' && /0\.9\.4/.test(r[0].note), '★ a rare version in the question finds the one page whose text names it', J(r.map((x) => [x.card.path, x.note])));
  ok(rowsOf('what do i keep coming back to?').length === 0, 'no detail asked for → no block');

  const q = 'What did I say was coming next that has not happened yet?';
  ok(Cd.isGapAsk(q) && !Cd.isGapAsk('Tell me about glass.'), 'a gap question is recognised');
  const gl = Cd.gapLines(cr).map((x) => x.card.path);
  ok(gl.includes('summaries/roadmap.md') && gl.includes('summaries/analysis-2026-11-08-aa77.md'), '★ forward-looking lines: the roadmap and the analysis that names undiscovered angles', J(gl));
  const withQ = Cd.cardBlocks(cr, q, { question: q });
  const plain = Cd.cardBlocks(cr, q, {});
  ok(withQ.stable === plain.stable, '★ the cached stable block is byte-identical whatever the question');
  ok(withQ.dynamic.includes(Cd.GAP_HEADER) && !plain.dynamic.includes(Cd.GAP_HEADER) && !Cd.cardBlocks(cr, 'Tell me about glass.', { question: 'Tell me about glass.' }).dynamic.includes(Cd.GAP_HEADER),
    '★ the gap block only for a gap question');
  const lq = 'What are the latest Glassco models I mention?';
  const withM = Cd.cardBlocks(cr, lq, { question: lq });
  const id = cr.cards.get('summaries/newest-models.md').id;
  ok(withM.dynamic.includes(Cd.TEXT_MATCH_HEADER) && new RegExp(`^\\[${id}\\] S · Shop Notes · names `, 'm').test(withM.dynamic) && withM.shownIds.get(id) === 'summaries/newest-models.md',
    '★ the text-match block shows the card with what it names, and its id is a valid pick', withM.dynamic.slice(0, 600));
}

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 the planner call over the real router');
{
  const D = 'r2lab';
  const W = path.join(H.DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
  mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: R2 Lab\n\nInvented notes about glass.\n');
  writeFileSync(path.join(W, 'index.md'), '# R2 Lab — Index\n');
  let log = '# Log\n';
  for (let i = 0; i < 40; i++) {
    const slug = `note-${String(i).padStart(2, '0')}`;
    writeFileSync(path.join(W, 'summaries', slug + '.md'), fm({ type: 'summary' }) + `# Note ${i}\n\n- Published: 2026-0${1 + (i % 9)}-1${i % 9}\n\nGlassco Ember 4.${i % 5} in passing. ` + para(`glass note ${i}`, 2500) + '\n');
    log += `## [2026-0${1 + (i % 9)}-1${i % 9}] ingest | ${slug}\nPages created or updated:\n  - summaries/${slug}.md\n\n`;
  }
  writeFileSync(path.join(W, 'summaries', 'shop-notes.md'), fm({ type: 'summary' }) + '# Shop Notes\n\n- Published: 2026-03-02\n\n## Key Facts\n- Model options added: Glassco Ember 5.5 and Glassco Flint 5.5.\n');
  log += '## [2026-03-02] ingest | shop\nPages created or updated:\n  - summaries/shop-notes.md\n\n';
  writeFileSync(path.join(W, 'log.md'), log);
  const pages = await pagesOf(readWikiPages, D);
  ok(P.needsPlanning(pages), 'PRECONDITION: r2lab plans');
  let planPrompt = null;
  H.answer = (call) => {
    if (!isPlan(call)) return 'The newest are Ember 5.5 and Flint 5.5 [source: summaries/shop-notes.md].';
    planPrompt = call.prompt;
    const idm = /^\[(\d+)\] S · Shop Notes · names /m.exec(call.prompt);
    return JSON.stringify({ open: idm ? [{ id: Number(idm[1]), why: 'names the newest' }] : [], by: 'relevance' });
  };
  H.calls.length = 0;
  const s = await H.sse(D, { message: 'What are the latest Glassco models I mention?' });
  ok(s.status === 200 && H.calls.length === 2 && isPlan(H.calls[0]), '★ two calls: the planner, then the answer', J(H.calls.map((c) => (isPlan(c) ? 'plan' : 'answer'))));
  ok(H.calls[0].body.max_tokens === P.PLAN_MAX_TOKENS && P.PLAN_MAX_TOKENS === 12288, '★ the planner call is sent with PLAN_MAX_TOKENS 12,288 (a thinking model spent 3,932 of 4,096)', H.calls[0].body.max_tokens);
  ok(planPrompt && planPrompt.includes(Cd.TEXT_MATCH_HEADER) && planPrompt.indexOf(Cd.TEXT_MATCH_HEADER) > planPrompt.indexOf(P.PLAN_OTHERS_HEADER), '★ the planner sees the text-match block, after the cache boundary');
  const files = parsePrompt(H.calls[1].prompt).files;
  ok(J(files) === J(['summaries/shop-notes.md']) && /--- FILE: summaries\/shop-notes\.md ---\n\[Date: 2 March 2026 — stated by the source\]/.test(H.calls[1].prompt), '★ the page chosen from that block is read, dated', J(files));
}

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
