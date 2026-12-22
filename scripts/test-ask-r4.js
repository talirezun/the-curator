#!/usr/bin/env node
/**
 * test-ask-r4.js — Ask + map, fix round R4 (live evaluation run 4, 2026-12-08).
 * A SYNTHETIC world (invented names); the REAL router, sendMessage and llm.js
 * with only the provider SDK faked (scripts/test-helpers/pinned-harness.mjs).
 * No network, no spend.
 *
 *   §1 THE FIT (chat-plan.js fitPlanned): every page first gets its NEED
 *      (title, opening, Key Facts — a short key-facts page whole), max-min
 *      fair, not capped at an equal share: measured on the owner's copy, a
 *      fact line of a 2.7–5.5 KB key-facts page was cut among 30 pages.
 *   §2 "THE LATEST <THING>" IS A TOPIC (chat-date-select.js isTopicLatestAsk;
 *      chat.js runPlanner): a planner's "by":"date" for "the latest Glassco
 *      kilns I mention" is read by relevance, never the five newest articles;
 *      the pages naming each member's highest version lead the plan
 *      (withFamilyPages) and the answer is told those versions
 *      (chat-cards.js familyVersions, chat.js familyVersionsBlock).
 *   §3 THE MAP'S "VIA" (shape.js answerShape, centrePages): on a dense
 *      world a specific RELEVANT via first; a quoted page that would stand
 *      alone is joined through its pair's most relevant shared hub; an
 *      incidental page never wins over a relevant one; the brain's centre
 *      (the author's own page) is never a via.
 *   §4 LAYERS (views/chat/page.js mapHeadHtml): a non-Research state is said
 *      in the head line AND "Back to Research" is one press from it.
 *   §5 DATES: a month-only source whose text gives the day ("Draft v1 written
 *      1 December 2026") reads "December 2026 (draft written 1 December)";
 *      the code's list never gives the day a page was added as its date.
 *   §6 TITLES: an answer's [[wikilink]] to a real page carries its title
 *      (buildCitationTitles), so the thread reads the title.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { startHarness, parsePrompt } from './test-helpers/pinned-harness.mjs';
import { pagesOf } from './test-helpers/pinned-world.mjs';
import { loadAnswerModules } from './test-helpers/answer-modules.js';

const H = await startHarness();
const chat = await import('../src/brain/chat.js');
const P = await import('../src/brain/chat-plan.js');
const Cd = await import('../src/brain/chat-cards.js');
const DS = await import('../src/brain/chat-date-select.js');
const SH = await import('../src/public/next/shared/constellation/shape.js');
const W = await import('../src/public/next/shared/constellation/model.js');
const PG = await import('../src/public/next/views/chat/page.js');
const MM = await import('../src/public/next/views/chat/map-model.js');
const { readWikiPages } = await import('../src/brain/files.js');
const T = chat.__testing;

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const J = (x) => JSON.stringify(x);
const isPlan = (c) => c.system === P.PLANNER_SYSTEM;
const TODAY = '2026-12-08';
const fm = (o) => '---\n' + Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n---\n';
const para = (w, n) => { let s = ''; let i = 0; while (s.length < n) s += `${w} sentence ${i++} about the kiln and the long cooling. `; return s; };

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 the fit: each page its need first (max-min fair), never capped at an equal share');
{
  // 49 long prose pages (need = their opening) and one 3.8 KB key-facts page whose LAST fact matters
  const kf = { path: 'summaries/glass-key-facts-2026-12-04-ab12.md', content: '# Glass Facts\n\nFact supplement to the glass article.\n\n## Key Facts\n'
    + Array.from({ length: 76 }, (_, i) => `- Figure ${i}: ${1000 + i} units of glass were measured.`).join('\n') + '\n- Peak spend: zq-last-figure 300 a day.\n' };
  const prose = Array.from({ length: 49 }, (_, i) => ({ path: `summaries/prose-${String(i).padStart(2, '0')}.md`, content: `# Prose ${i}\n\n` + para(`prose${i}`, 9000) }));
  ok(kf.content.length > 3500 && kf.content.length < P.PLAN_PART_NEED_MAX && P.partNeed(kf.content) === kf.content.length, 'PRECONDITION: the key-facts page needs all of itself (under PLAN_PART_NEED_MAX)', kf.content.length);
  const fit = P.fitPlanned([...prose, kf], [...prose.map((p) => p.path), kf.path], 'glass spend', { contentBudget: 60000, maxPages: 50 });
  const sent = fit.selected.find((s) => s.page.path === kf.path);
  const fair = Math.floor((60000 - fit.selected.reduce((a, s) => a + s.page.path.length + 30, 0)) / 50);
  ok(fair < kf.content.length, 'PRECONDITION: an equal share is smaller than the page', { fair, len: kf.content.length });
  ok(sent && !sent.digest && sent.page.content.includes('zq-last-figure 300 a day'), '★ the key-facts page is sent WHOLE among 50 pages (its last figure kept)', sent && sent.page.content.length);
  ok(fit.contentBytes <= 60000 && fit.selected.length === 50, 'the budget held, every page sent', J({ b: fit.contentBytes, n: fit.selected.length }));
}

// ── §2 the world on disk ─────────────────────────────────────────────────
const D = 'r4lab';
const SUMS = [];
{
  const WK = path.join(H.DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(WK, f), { recursive: true });
  mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: R4 Lab\n');
  writeFileSync(path.join(WK, 'index.md'), '# R4 Lab\n');
  const big = para('filler', 4000);
  let log = '# Log\n';
  const add = (p, content, date, kind = 'ingest') => { writeFileSync(path.join(WK, p), content); if (date) log += `## [${date}] ${kind} | x\nPages created or updated:\n  - ${p}\n\n`; };
  // eight dated articles (the newest five would be "the latest articles")
  for (let i = 0; i < 8; i++) {
    const p = `summaries/article-${i}.md`; SUMS.push(p);
    add(p, fm({ type: 'summary' }) + `# Article ${i}\n\n- Published: 2026-11-${String(20 - i).padStart(2, '0')}\n\nAn essay on kilns.\n\n${big}\n`, `2026-11-${String(20 - i).padStart(2, '0')}`);
  }
  // the family: "Glassco Kiln 4" and "Glassco Blower 3" written with the family name; the newest versions deep in other pages
  add('entities/glassco-kiln-4.md', '# Glassco Kiln 4\n\nThe Glassco Kiln 4 was the workhorse. Also mentioned: Glassco Blower 3.\n\n' + big + '\n');
  add('entities/glassco-blower-3.md', '# Glassco Blower 3\n\nGlassco Blower 3, an older blower.\n\n' + big + '\n');
  add('summaries/studio-notes.md', fm({ type: 'summary' }) + '# Studio Notes\n\n- Published: 2026-06-02\n\nA long note.\n\n' + big + '\n\n## Key Facts\n- New tools added on 8 October 2026: Kiln 5.5 for the long cooling, Blower 4.2 for the thin glass.\n', '2026-06-02');
  add('summaries/old-review.md', fm({ type: 'summary' }) + '# Old Review\n\n- Published: 2025-03-01\n\nThe Glassco Kiln 4 and the Glassco Blower 3 in use.\n\n' + big + '\n', '2025-03-01');
  for (let i = 0; i < 40; i++) add(`concepts/c-${i}.md`, `# Concept ${i}\n\n${big}\n`);
  writeFileSync(path.join(WK, 'log.md'), log);
}
const pages = await pagesOf(readWikiPages, D);
ok(P.needsPlanning(pages), 'PRECONDITION: r4lab is past the answer\'s budget');
const idOf = (prompt, title) => { const m = new RegExp(`^\\[(\\d+)\\] (?:S|chat|E|C) · ${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?: · |$)`, 'm').exec(prompt); return m ? Number(m[1]) : null; };

section('§2 "the latest <thing>" is a topic, never the newest articles; the highest versions reach the answer');
{
  const Q = 'What are the latest Glassco tools I mention in my notes?';
  ok(DS.isTopicLatestAsk(Q) && DS.isTopicLatestAsk("What's the newest version of Kilnware in my notes, and what changed in it?") && DS.isTopicLatestAsk('What does the latest research say about kilns?'),
    '★ "the latest <models / version / research>" is a topic ask');
  for (const q of ['Can you check my latest five articles? List them from the newest to the oldest.', 'List them from the newest to the oldest with a short description', 'What did I write in October?',
    'show me my newest posts', 'the last three essays I wrote', 'What is new in my latest Kilnware posts?', 'what was the last thing I published']) {
    ok(!DS.isTopicLatestAsk(q) || q.startsWith('List them'), `CONTROL: a question about the person's writing is not a topic ask: "${q}"`);
  }
  // chat.js asks it of the WHOLE message too: "List them from the newest…" after "my latest five articles" stays a date ask
  ok(DS.isTopicLatestAsk('List them from the newest to the oldest with a short description') && !DS.isTopicLatestAsk('Can you check my latest five articles? List them from the newest to the oldest.'),
    'the ask alone can read as a topic; the whole message does not (runPlanner checks both)');
  const fams = Cd.familyVersions(Cd.buildCards(pages, { today: TODAY }), Q);
  ok(fams.length === 1 && fams[0].family === 'Glassco' && J(fams[0].rows.map((r) => `${r.name} ${r.v}`)) === J(['Kiln 5.5', 'Blower 4.2'])
    && fams[0].rows[0].paths[0] === 'summaries/studio-notes.md' && /8 October 2026/.test(fams[0].rows[0].line),
  '★ familyVersions: each member\'s HIGHEST version in the notes, with the line (its date) and the page', J(fams));
  ok(Cd.familyVersions(Cd.buildCards(pages, { today: TODAY }), 'What are the Glassco tools?').length === 0, 'CONTROL: no "latest" word, no family block');

  // end to end: the planner (wrongly) says by date and picks the old pages
  H.answer = (call) => (isPlan(call) ? J({ open: ['Glassco Kiln 4', 'Old Review'].map((t) => ({ id: idOf(call.prompt, t), why: 'planner pick' })), by: 'date' }) : 'Kiln 5.5 [source: summaries/studio-notes.md].');
  H.fail = null; H.calls.length = 0;
  const s = await H.sse(D, { message: Q });
  ok(s.status === 200 && H.calls.length === 2, '★ two calls: plan, then answer', H.calls.length);
  const ans = H.calls.find((c) => !isPlan(c));
  const files = parsePrompt(ans.prompt).files;
  const pl = (s.frames.find((f) => f.type === 'done') || {}).read.plan;
  ok(pl && pl.by === 'relevance' && !pl.dateSelected && !ans.prompt.includes('The app chose the') && !ans.prompt.includes("Today's date"),
    '★ no date selection, no date order: the planner\'s "by":"date" is read by relevance', J(pl));
  ok(!files.includes('summaries/article-0.md'), '★ the newest ARTICLES are not read as "the latest"', J(files));
  ok(files[0] === 'summaries/studio-notes.md' && pl.chosen[0].path === 'summaries/studio-notes.md' && /^added: names Glassco Kiln 5\.5/.test(pl.chosen[0].why),
    '★ the page naming the highest version leads the plan (its why says so) and is read first', J({ files: files.slice(0, 3), chosen: pl.chosen.slice(0, 2) }));
  ok(ans.prompt.includes(chat.FAMILY_VERSIONS_HEADER('Glassco')) && /  - Kiln 5\.5 — "[^"]*8 October 2026[^"]*" \[source: summaries\/studio-notes\.md\]/.test(ans.prompt) && /  - Blower 4\.2/.test(ans.prompt),
    '★ the answer is told the highest versions, each with its line and source', ans.prompt.slice(ans.prompt.indexOf('- The app searched'), ans.prompt.indexOf('- The app searched') + 500));
  ok(J(s.frames.find((f) => f.type === 'read').pages) === J(files), 'plan == send: the read frame is what the prompt carried');
  // CONTROL: a real date ask still date-selects
  H.answer = (call) => (isPlan(call) ? J({ open: [{ id: idOf(call.prompt, 'Old Review'), why: 'x' }], by: 'date' }) : 'Article 0 [source: summaries/article-0.md].');
  H.calls.length = 0;
  const s2 = await H.sse(D, { message: 'Can you check my latest five articles? List them from the newest to the oldest.' });
  const pl2 = (s2.frames.find((f) => f.type === 'done') || {}).read.plan;
  ok(pl2 && pl2.by === 'date' && pl2.dateSelected && J(pl2.dateSelected.paths) === J(SUMS.slice(0, 5)), 'CONTROL: "my latest five articles" is still the code\'s five', J(pl2 && pl2.dateSelected));
  ok(!H.calls.find((c) => !isPlan(c)).prompt.includes('- The app searched the text of EVERY page'), 'CONTROL: no family block on a date selection');
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 the map\'s via: relevant first, a hub for a page that would stand alone, never the centre');
{
  // A dense synthetic brain. Quoted: A (0), B (1), C (2). Summaries 0..59; entities/concepts 100+.
  const adj = new Map(); const kind = new Map();
  const link = (a, b) => { if (a === b) return; for (const [x, y] of [[a, b], [b, a]]) { if (!adj.has(x)) adj.set(x, new Set()); adj.get(x).add(y); } };
  for (let i = 0; i < 60; i++) kind.set(i, 'summary');
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  // background concepts 100..399, each linked by 3–5 summaries (A, B, C have their own private neighbourhoods)
  for (let c = 100; c < 400; c++) { kind.set(c, 'concept'); const n = 6 + Math.floor(rnd() * 4); for (let k = 0; k < n; k++) link(c, 3 + Math.floor(rnd() * 57)); }
  for (let k = 0; k < 8; k++) { link(0, 400 + k); link(1, 420 + k); link(2, 440 + k); kind.set(400 + k, 'concept'); kind.set(420 + k, 'concept'); kind.set(440 + k, 'concept'); }
  // the author's page X (500): linked by 55 of 60 summaries — the brain's centre
  const X = 500; kind.set(X, 'entity'); for (let i = 0; i < 55; i++) link(X, i);
  // a namesake of the author (501): same title, few links — the centre too
  const X2 = 501; kind.set(X2, 'entity'); link(X2, 0); link(X2, 1); link(X2, 400); link(X2, 401); link(X2, 420); link(X2, 421);
  // a hub H (600, a product): links A, B, 30 summaries and many of A's and B's neighbours (relevant to both)
  const HB = 600; kind.set(HB, 'entity'); link(HB, 0); link(HB, 1); for (let i = 10; i < 30; i++) link(HB, i); for (let k = 0; k < 6; k++) { link(HB, 400 + k); link(HB, 420 + k); }
  // an incidental entity T (700): links A and B and nothing else of theirs
  const TI = 700; kind.set(TI, 'entity'); link(TI, 0); link(TI, 1); link(TI, 59);
  // a specific relevant concept S (800): links B, C and four of their neighbours
  const S = 800; kind.set(S, 'concept'); link(S, 1); link(S, 2); link(S, 421); link(S, 422); link(S, 441); link(S, 442);
  const N = 801;
  const nb = (i) => [...(adj.get(i) || [])];
  const isHub = (i) => i === HB;
  const cap = SH.degreePercentile(Array.from({ length: N }, (_, i) => nb(i).length));
  const titleOf = (i) => (i === X || i === X2 ? 'Ana Author' : `p${i}`);
  const centre = SH.centrePages({ count: N, kindOf: (i) => kind.get(i), neighbours: nb, titleOf });
  ok(centre.has(X) && centre.has(X2) && !centre.has(HB) && centre.size === 2, '★ centrePages: the page linked by most sources, and its namesake, are the centre; the product hub is not', [...centre]);
  ok(nb(S).length <= cap && nb(TI).length <= cap && nb(HB).length > cap, 'PRECONDITION: S and T are specific (≤ the p90 cap), H is above it', { cap, S: nb(S).length, T: nb(TI).length, H: nb(HB).length });
  const shape = SH.answerShape({ quoted: [0, 1, 2], neighbours: nb, isHub, viaMaxDegree: cap, isCentre: (i) => centre.has(i) });
  const has = (a, b) => shape.edges.some((e) => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a));
  ok(shape.via.includes(S) && has(1, S) && has(S, 2), '★ B–C through the specific, RELEVANT concept S', J(shape));
  ok(shape.via.includes(HB) && J(shape.hubVia) === J([HB]) && has(0, HB) && has(HB, 1), '★ A would stand alone: joined to B through the shared HUB relevant to both', J(shape));
  ok(!shape.via.includes(TI), '★ the incidental entity never wins over a relevant hub', J(shape.via));
  ok(!shape.via.includes(X) && !shape.via.includes(X2), '★ the brain\'s centre (and its namesake) is never a via', J(shape.via));
  ok(shape.unlinked.length === 0, '★ nothing stands alone: the picture shows the real structure', J(shape.unlinked));
  // CONTROLS: what the rules exclude
  const noCentre = SH.answerShape({ quoted: [0, 1, 2], neighbours: nb, isHub, viaMaxDegree: cap });
  ok(noCentre.via.includes(X) || noCentre.via.includes(X2) || noCentre.via.includes(HB), 'CONTROL: without the centre rule the author page competes (it links A and B)', J(noCentre.via));
  const noHub = SH.answerShape({ quoted: [0, 1, 2], neighbours: nb, isHub, viaMaxDegree: cap, isCentre: (i) => centre.has(i), maxHubVia: 0 });
  ok(noHub.via.includes(TI) && !noHub.via.includes(HB), 'CONTROL: with no hub allowed, the incidental page is the last resort (A is not left alone while one exists)', J(noHub.via));
  // two quoted pages sharing ONLY an incidental page and a relevant non-hub above the cap: the relevant one
  const adj2 = new Map(adj); adj2.set(0, new Set([...adj.get(0)].filter((j) => j !== HB))); adj2.set(HB, new Set([...adj.get(HB)].filter((j) => j !== 0)));
  const nb2 = (i) => [...(adj2.get(i) || [])];
  const s2 = SH.answerShape({ quoted: [0, 1], neighbours: nb2, isHub: () => false, viaMaxDegree: cap, isCentre: (i) => centre.has(i) });
  ok(J(s2.via) === J([TI]), 'CONTROL: when the incidental page is all the two share, it still joins them (never left alone while a link exists)', J(s2.via));
  ok(nb(X2).length <= cap, 'PRECONDITION: the namesake is specific and relevant to A and B (it would win without the centre rule)', nb(X2).length);
  // the map's Sources ("stands alone") read the SAME rule from the layout (map-model.js unlinkedPaths)
  // s0 and s1 share only the author's page (12), which also links one private neighbour of each (13, 14): relevant, but the centre
  const L = { nodes: Array.from({ length: 12 }, (_, i) => ({ id: i, path: `summaries/s${i}.md`, kind: 'summary', title: `S${i}` }))
    .concat([{ id: 12, path: 'entities/ana-author.md', kind: 'entity', title: 'Ana Author' }, { id: 13, path: 'concepts/k13.md', kind: 'concept', title: 'K13' }, { id: 14, path: 'concepts/k14.md', kind: 'concept', title: 'K14' }]),
    edges: Array.from({ length: 11 }, (_, i) => [i, 12]).concat([[0, 13], [1, 14], [12, 13], [12, 14]]) };
  const unNo = MM.unlinkedPaths(['summaries/s0.md', 'summaries/s1.md'], { nodes: L.nodes.map((n) => (n.id === 12 ? { ...n, title: 'Ana Author' } : n)), edges: L.edges.filter((e) => !(e[1] === 12 && e[0] >= 2)) });
  ok(unNo.size === 0, 'CONTROL: the same page linked by FEW sources (no centre) joins them', [...unNo]);
  const un = MM.unlinkedPaths(['summaries/s0.md', 'summaries/s1.md'], L);
  ok(un.has('summaries/s0.md') && un.has('summaries/s1.md'), '★ map-model: two pages that share ONLY the centre (linked by 11 of 12 sources) stand alone — the centre is no via', [...un]);
  const stageSrc = (await import('node:fs')).readFileSync(new URL('../src/public/next/shared/constellation/stage.js', import.meta.url), 'utf8');
  ok(/answerShape\(\{ quoted: q, neighbours: \(g\) => D\.adj\[g\], isHub, viaMaxDegree: viaDegreeCap\(\), isCentre: \(g\) => ctr\.has\(g\) \}\)/.test(stageSrc) && /centrePages\(\{ count: D\.N \|\| 0, kindOf: \(g\) => D\.kind\[g\]/.test(stageSrc),
    'stage.js draws by the same centre rule (SOURCE-LEVEL LINE PIN, said as such: the stage needs WebGL)');
  // the counts: at most MAX_HUB_VIA hubs
  ok(SH.MAX_HUB_VIA === 2 && SH.VIA_MIN_OVERLAP === 3 && SH.HUB_VIA_MIN_SHARE === 0.05 && SH.CENTRE_SHARE === 0.5, 'the limits: 2 hubs per answer, overlap ≥ 3, hub share ≥ 0.05, centre > 50 % of sources');
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 layers: the state said, and Research one press away');
{
  // the head line says the state (unchanged, test-constellation-ask); the way back sits beside the stage's Layers button.
  // SOURCE-LEVEL LINE PINS (said as such: the stage needs WebGL; e2e-constellation presses it with real pointer events)
  const src = (await import('node:fs')).readFileSync(new URL('../src/public/next/shared/constellation/stage.js', import.meta.url), 'utf8');
  ok(/stateWords\(layers, \{ hasOthers: hasOthers\(\) \}\)\.key !== 'research'\n\s+\? button\(\{ kind: 'quiet', size: 'sm', label: W\.LAYER_STATE\.toResearch, attrs: \{ 'data-cst-act': 'layers-research'/.test(src),
    '★ stage.js: "Back to Research" is drawn beside the Layers button only while the state is not Research (source pin)');
  ok(/else if \(a === 'layers-research'\) \{ applyLayers\(RESEARCH, true\);/.test(src), '★ stage.js: its press applies Research AS the person\'s choice (fromUser → kept on this computer) (source pin)');
  ok(W.allScreenWords().includes(W.LAYER_STATE.toResearch) && W.allScreenWords().includes(W.LAYER_STATE.toResearchTip), 'the words are the word guard\'s');
  ok(W.LAYER_STATE.toResearch === 'Back to Research' && !/save/i.test(W.LAYER_STATE.toResearch), '★ the button says what it does: "Back to Research", never "Save to wiki" (a word sweep\'s mistake, E1 finding 3)');
}

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 dates: the day the text gives, never the day it was added');
{
  ok(J(Cd.dayInTextOf('Glass Notes article, December 2026. Draft v1 written 1 December 2026, about 2,100 words.', '2026-12')) === J({ date: '2026-12-01', phrase: 'draft written' }), '★ "Draft v1 written 1 December 2026" → draft written, 1 December');
  ok(J(Cd.dayInTextOf('Published on November 8, 2026 by the studio.', '2026-11')) === J({ date: '2026-11-08', phrase: 'published' }), 'the US order too');
  ok(Cd.dayInTextOf('Draft v1 written 1 December 2026.', '2026-11') === null && Cd.dayInTextOf('The kiln ran on 1 December 2026.', '2026-12') === null, 'CONTROL: another month, or a day with no writing verb, is not the source\'s day');
  const pg = [
    { path: 'summaries/dec.md', content: fm({ type: 'summary' }) + '# December Essay\n\n*An article by the studio, December 2026. Draft v1 written 1 December 2026.*\n' },
    { path: 'summaries/nov.md', content: fm({ type: 'summary' }) + '# November Essay\n\n*An article by the studio, November 2026.*\n' },
    { path: 'log.md', content: '# Log\n## [2026-12-03] ingest | x\nPages created or updated:\n  - summaries/dec.md\n\n## [2026-11-12] ingest | x\nPages created or updated:\n  - summaries/nov.md\n\n' },
  ];
  const cr = Cd.buildCards(pg, { today: TODAY });
  const dec = cr.cards.get('summaries/dec.md');
  ok(dec.own && dec.own.date === '2026-12' && J(dec.dayInText) === J({ date: '2026-12-01', phrase: 'draft written' }), 'PRECONDITION: the card has a month and the day its text gives', J(dec));
  ok(chat.plannedDateOf(dec).text === "December 2026 (draft written 1 December) — from the source's own text", '★ "December 2026 (draft written 1 December)"', chat.plannedDateOf(dec).text);
  ok(chat.plannedDateOf(cr.cards.get('summaries/nov.md')).text === "November 2026 (month only) — from the source's own text; give the month only — the day is not recorded", 'CONTROL: no day in the text → the month only');
  ok(!dec.full.includes('draft written'), 'the planner\'s card is unchanged (the day is the answer\'s only)');
  const chosen = ['summaries/dec.md', 'summaries/nov.md'];
  const sel = { kind: 'latest', n: 2, order: 'newest', paths: chosen, total: 2, capped: 0 };
  const plan = { origin: 'planner', paths: chosen, chosen: chosen.map((p) => ({ path: p, why: '' })), by: 'date', dateSelected: sel, cards: cr.cards, cardsTotal: 2, today: TODAY };
  const pr = T.buildPlannedPrompt('d', pg, [], 'my latest two articles', 'balanced', null, {}, [], plan);
  const list = pr.slice(pr.indexOf('- The app chose'));
  ok(list.includes('1. "December Essay" — December 2026 (draft written 1 December) — from the source\'s own text' + chat.PLACED_BY_ADDED)
    && list.includes('2. "November Essay" — November 2026 (month only)') && !/3 December 2026|12 November 2026/.test(list),
  '★ the code\'s list gives each date as the text gives it, and NEVER the day a page was added', list.slice(0, 900));
  ok(!/its place within the month is the day it was added, said as such/.test(pr), 'the retired header line is gone');
}

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 an answer\'s [[wikilink]] carries its page\'s title');
{
  const pg = [
    { path: 'entities/glassco.md', content: '# Glassco Studio\n\nA studio.\n' },
    { path: 'summaries/s1.md', content: fm({ type: 'summary' }) + '# First Essay\n\nText.\n' },
  ];
  const t = chat.buildCitationTitles(['summaries/s1.md'], pg, 'See [[glassco]] and [[nowhere-page]] [source: summaries/s1.md].');
  ok(t && t['summaries/s1.md'] === 'First Essay' && t['entities/glassco.md'] === 'Glassco Studio' && !Object.keys(t).some((k) => k.includes('nowhere')),
    '★ a [[wikilink]] to a real page carries its title; one to no page carries nothing', J(t));
  ok(J(chat.buildCitationTitles(['summaries/s1.md'], pg)) === J({ 'summaries/s1.md': 'First Essay' }), 'CONTROL: without the answer text, exactly as before');
  ok(J(chat.buildCitationTitles([], pg, 'See [[glassco]].')) === J({ 'entities/glassco.md': 'Glassco Studio' }), 'a wikilink alone (no citation) is titled too');
}

// ── §7 ───────────────────────────────────────────────────────────────────
section('§7 a stronger model recommended for Ask (owner decision 2026-12-08): shown, never chosen for the person');
{
  const llm = await import('../src/brain/llm.js');
  const MR = await import('../src/public/next/shared/model-row.js');
  const { AP } = await loadAnswerModules();
  const MW = await import('../src/public/next/views/chat/model.js');
  const fs = await import('node:fs');
  ok(J(llm.RECOMMENDED_ASK_MODELS) === J({ gemini: 'gemini-3.7-flash', anthropic: 'claude-sonnet-5-5', openrouter: 'moonshotai/kimi-k2-0905' }), '★ ONE table: Gemini 3.7 Flash · Sonnet 5.5 · Kimi K2 (0905)', J(llm.RECOMMENDED_ASK_MODELS));
  for (const [p, m] of Object.entries(llm.RECOMMENDED_ASK_MODELS)) {
    ok(llm.isOfferableModel(p, m) && llm.getModelPrice(m) && llm.getModelPrice(m).input > 0, `${p}: the recommendation is offerable and priced from the registry`, J(llm.getModelPrice(m)));
    ok(!llm.isLightAnswerModel(m), `${p}: the recommendation is not in the light tier`);
  }
  ok(llm.recommendedAskModelFor('anthropic') === 'claude-sonnet-5-5' && llm.recommendedAskModelFor('nobody') === null, 'recommendedAskModelFor: the table, offerable only');
  ok(llm.getDefaultModel('gemini') !== llm.RECOMMENDED_ASK_MODELS.gemini && llm.isLightAnswerModel(llm.getDefaultModel('gemini')), '★ the stored DEFAULT answer model is unchanged (the recommendation is no default)', llm.getDefaultModel('gemini'));
  // the route: key-gated, additive; reading it writes nothing
  const cfgPath = path.join(H.UD, '.curator-config.json');
  const before = fs.readFileSync(cfgPath, 'utf8');
  const g = await H.get('/config/api-keys');
  ok(g.status === 200 && g.json && g.json.recommendedAsk && g.json.recommendedAsk.anthropic === 'claude-sonnet-5-5' && g.json.recommendedAsk.gemini === null && g.json.recommendedAsk.openrouter === null,
    '★ GET api-keys: the recommendation per KEYED provider', J(g.json && g.json.recommendedAsk));
  H.answer = 'Kiln 5.5 [source: summaries/studio-notes.md].'; H.calls.length = 0;
  await H.sse(D, { message: 'What is in the studio notes?' });
  const ans = H.calls.find((c) => !isPlan(c));
  ok(ans && ans.body.model !== llm.RECOMMENDED_ASK_MODELS.anthropic, '★ a send still answers on the person\'s model, never the recommended one', ans && ans.body.model);
  ok(fs.readFileSync(cfgPath, 'utf8') === before, '★ no stored choice changes: the config file is byte-identical after the read and a send');
  // the tag: the composer's model rows (model-row.js)
  const entry = { id: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash', input: 1.5, output: 7.5 };
  ok(MR.modelRowBodyHtml('gemini', entry, { isRecommended: true }).includes(MR.RECOMMENDED_FOR_ASK) && MR.RECOMMENDED_FOR_ASK === 'Recommended for Ask', '★ the composer row of the recommended model carries the quiet tag');
  ok(!MR.modelRowBodyHtml('gemini', entry, {}).includes(MR.RECOMMENDED_FOR_ASK), 'CONTROL: no tag on another row');
  // SOURCE-LEVEL LINE PINS (said as such: the composer is a browser module)
  const chatSrc = fs.readFileSync(new URL('../src/public/next/views/chat.js', import.meta.url), 'utf8');
  ok(/isRecommended: isRecommendedAskRow\(provider, entry\),/.test(chatSrc) && /r\[provider\] === entry\.id/.test(chatSrc) && /state\.recommendedAsk = data && data\.recommendedAsk/.test(chatSrc), 'chat.js: the picker tags the row the server names (source pin)');
  // the note by tier
  const light = ['gemini-3.5-flash-lite'];
  const lite = AP.lightLineHtml({ role: 'assistant', model: 'gemini-3.5-flash-lite', content: 'x' }, light, 'Gemini 3.7 Flash');
  ok(lite.includes('For the most accurate answers, choose Gemini 3.7 Flash for Ask') && /data-light-pick/.test(lite) && /kit-notice-info/.test(lite) && /data-never-pro/.test(lite),
    '★ a light answer: "For the most accurate answers, choose Gemini 3.7 Flash for Ask", info tone, one press to the picker', lite);
  // pre-release (2026-12-08): the model is chosen in Ask's composer picker — Settings has no picker — so no light-note word sends the person to Settings
  ok(!/in Settings/.test(lite) && !/in Settings/.test(AP.LIGHT_LINE) && !/in Settings/.test(MW.PLAN_WORDS.lightLine) && MW.PLAN_WORDS.lightLine === AP.LIGHT_LINE,
    '★ the light note never says "in Settings" (the picker is Ask\'s); the words agree in answer-parts and model.js');
  ok(AP.lightLineHtml({ role: 'assistant', model: 'gemini-3.7-flash', content: 'x' }, light, 'Gemini 3.7 Flash') === '', '★ never under a stronger model');
  ok(AP.lightLineHtml({ role: 'assistant', model: 'gemini-3.5-flash-lite', content: 'x' }, light, '').includes(AP.LIGHT_LINE) && /data-light-pick/.test(AP.lightLineHtml({ role: 'assistant', model: 'gemini-3.5-flash-lite' }, light)), 'no recommendation offerable: the plain line, with the same press to the picker');
  // Settings › Chat: its three functions evaluated from the source with their helpers injected
  const setSrc = fs.readFileSync(new URL('../src/public/next/views/settings.js', import.meta.url), 'utf8');
  const fnSrc = (name) => { const i = setSrc.indexOf('function ' + name + '('); let d = 0; let j = setSrc.indexOf('{', i); for (; j < setSrc.length; j++) { if (setSrc[j] === '{') d++; else if (setSrc[j] === '}' && --d === 0) break; } return setSrc.slice(i, j + 1); };
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const words = /const LIGHT_NOTE_WORDS = [^\n]*\n/.exec(setSrc)[0] + /const LIGHT_NOTE_RECOMMENDED = [^\n]*\n/.exec(setSrc)[0];
  const mk = new Function('escapeHtml', 'formatModelPrice', 'providerLabel', 'RECOMMENDED_FOR_ASK', 'kitNotice', 'chatStartFacts', 'rememberedChatPick', 'readStoredChatPick',
    words + [fnSrc('recommendedAskOf'), fnSrc('recommendedAskRowsHtml'), fnSrc('lightModelNoteHtml')].join('\n') + '\nreturn { recommendedAskRowsHtml, lightModelNoteHtml };');
  const price = (i, o) => '$' + i + ' in · $' + o + ' out';
  const S7 = mk(esc, price, (p) => ({ gemini: 'Gemini' }[p] || p), MR.RECOMMENDED_FOR_ASK, (o) => '<div class="kit-notice kit-notice-' + o.tone + '">' + o.title + '</div>',
    () => ({ provider: 'gemini', model: 'gemini-3.5-flash-lite', count: 9 }), () => null, () => null);
  const k = { recommendedAsk: { gemini: 'gemini-3.7-flash', anthropic: null, openrouter: null }, lightModels: light, offerable: { gemini: [entry, { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' }] } };
  const rows = S7.recommendedAskRowsHtml(k);
  ok(/data-stg-recommended-ask="gemini"/.test(rows) && rows.includes('Recommended for Ask') && rows.includes('Gemini 3.7 Flash') && rows.includes('$1.5 in · $7.5 out per 1M tokens'), '★ Settings › Chat: the recommended model, tagged, with its registry price', rows);
  ok(S7.lightModelNoteHtml(k).includes('For the most accurate answers, choose Gemini 3.7 Flash for Ask') && !/in Settings/.test(S7.lightModelNoteHtml(k)), '★ Settings\' light note names it for Ask (light tier), never "in Settings"');
  const S7b = mk(esc, price, (p) => p, MR.RECOMMENDED_FOR_ASK, (o) => o.title, () => ({ provider: 'gemini', model: 'gemini-3.7-flash', count: 9 }), () => null, () => null);
  ok(S7b.lightModelNoteHtml(k) === '', 'CONTROL: no note on a stronger model');
  ok(S7.recommendedAskRowsHtml({ recommendedAsk: { gemini: 'gemini-3.7-flash' }, offerable: { gemini: [] } }) === '', 'CONTROL: a model the install does not offer is not shown');
}

H.close && await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
