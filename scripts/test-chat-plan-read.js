#!/usr/bin/env node
/**
 * test-chat-plan-read.js — Ask's "plan, then read" (2026-12-08) over the REAL
 * router, sendMessage and llm.js; only the provider SDK is faked
 * (test-helpers/pinned-harness.mjs), dispatching on the system prompt:
 * PLANNER_SYSTEM → a scripted planner reply, anything else → the answer.
 * A SYNTHETIC world (invented names); no network, no spend.
 *
 *   §1 A PLANNED ASK: exactly 2 provider calls; frames planning → plan → read →
 *      delta → done; step 2's FILE blocks are the chosen pages + their Key
 *      Facts supplements in the PLANNER'S order; the read frame, readPaths and
 *      the record's plan say what was sent; the done frame and the disk agree.
 *   §2 THE FIT: the planner's order (never re-ranked by keyword score), every
 *      chosen page sent (fair share: whole or in part, never dropped for a long
 *      first page), 60,000 / 50 pages held (with 50 long picks too).
 *   §3 THE REPLY, STRICTLY: shown ids only, unknown and not-shown dropped and
 *      counted, duplicates removed, 25 → 20 (capped 5), `by` junk → relevance,
 *      supplements after their article; open [] → empty; junk → bad-reply.
 *   §4 FAILURE → TODAY'S RETRIEVAL, SAID: provider error, a cut-off reply,
 *      an unreadable reply, an empty plan — each a fallback whose prompt is
 *      byte-equal to the keyword prompt (sha), the record's `failed` set, the
 *      planner never asked twice.
 *   §5 ONE CALL: a small wiki skips step 1; a selection ask skips it (plan ==
 *      send stays).
 *   §6 MONEY: step 1 and step 2 priced APART on a tiered model (one call above
 *      the tier, one below); a step 2 that throws after a billed step 1
 *      carries `spent.plan`, nothing persisted; a cancel during step 1
 *      persists nothing.
 *   §7 THE CACHE BOUNDARY AND TODAY'S DATE: the cached prefix is the stable
 *      source block only; today's date is after it; in step 2 only for a
 *      by-date plan.
 *   §8 SILENCE: a planned send writes nothing to stdout.
 *   §9 FIX ROUND R over the real router: a by-date plan is ordered by the
 *      code; an opened entity brings its source; the planned answer's rules;
 *      no catalogue line in a planned prompt. (§3 tolerance of the reply's
 *      shape, never its content; §4 the unusable reply kept in the record.)
 */
import { mkdirSync, writeFileSync, readdirSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { startHarness, parsePrompt } from './test-helpers/pinned-harness.mjs';
import { pagesOf } from './test-helpers/pinned-world.mjs';

const H = await startHarness();
const chat = await import('../src/brain/chat.js');
const P = await import('../src/brain/chat-plan.js');
const Cd = await import('../src/brain/chat-cards.js');
const llm = await import('../src/brain/llm.js');
const { readWikiPages } = await import('../src/brain/files.js');
const { localDateStamp } = await import('../src/brain/local-date.js');
const T = chat.__testing;

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const J = (x) => JSON.stringify(x);
const sha = (s) => createHash('sha256').update(s).digest('hex');
const isPlan = (c) => c.system === P.PLANNER_SYSTEM;

// ── The world: "plab", shaped like the owner's measurement ───────────────
// Old articles added recently (a compile day), six truly newest by their OWN
// dates, the newest a 28 KB essay, Key Facts supplements, entities.
const D = 'plab';
const W = path.join(H.DOM, D, 'wiki');
for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: Plan Lab\n\nInvented essays about glass.\n');
writeFileSync(path.join(W, 'index.md'), '# Plan Lab — Index\n');
const fm = (o) => '---\n' + Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n---\n';
const para = (w, n) => (w + ' ').repeat(Math.ceil(n / (w.length + 1))).slice(0, n);
const entry = (date, kind, title, paths) => `## [${date}] ${kind} | ${title}\nPages created or updated:\n${paths.map((p) => '  - ' + p).join('\n')}\n\n`;
let log = '# Log\n';
const TRUE = [];
const mkSum = (slug, text, date, kind = 'ingest') => {
  writeFileSync(path.join(W, 'summaries', slug + '.md'), text);
  log += entry(date, kind, slug, [`summaries/${slug}.md`]);
  return `summaries/${slug}.md`;
};
// the six newest by their own dates (t1 is 28 KB)
TRUE.push(mkSum('t1-cooling-essay', fm({ type: 'summary' }) + '# Slow Cooling Season\n\nEssay by an invented writer, December 2026.\n\n## Key Takeaways\n'
  + Array.from({ length: 60 }, (_, i) => `- Takeaway ${i}: ${para('slow cooling argument', 300)}`).join('\n') + '\n\n## Body\n' + para('long essay body about slow cooling', 9000) + '\n', '2026-12-01'));
TRUE.push(mkSum('t2-logbook', fm({ type: 'summary' }) + '# Kiln Logbook Figures\n\n- Published: 2026-11-16\n\n' + para('kiln logbook figures', 6000) + '\n', '2026-11-16'));
TRUE.push(mkSum('t3-crates', fm({ type: 'summary' }) + '# Crates for Cullet\n\nThe carrying problem.\n\n' + para('crates for cullet', 6000) + '\n', '2026-11-15'));
writeFileSync(path.join(W, 'summaries', 't3-crates-key-facts-2026-12-04-aa11.md'), fm({ type: 'summary' }) + '## Key Takeaways\n- Fact supplement to [[summaries/t3-crates]]: its figures.\n\n## Key Facts\n- Published: 2026-11-15\n');
TRUE.push(mkSum('t4-shop-window', fm({ type: 'summary' }) + '# Glass in the Shop Window\n\n- Published: November 2026\n\n' + para('shop window glass', 6000) + '\n', '2026-11-12'));
TRUE.push(mkSum('t5-bench-tools', fm({ type: 'summary' }) + '# Four Bench Tools\n\n- Published: 2026-10-30\n\n' + para('four bench tools', 6000) + '\n', '2026-10-30'));
TRUE.push(mkSum('t6-case-study', fm({ type: 'summary' }) + '# A Case Study in Annealing\n\n- Published: 2026-10-21\n\n' + para('annealing case study', 6000) + '\n', '2026-10-21'));
// old articles, many added on one recent compile day
const OLD = [];
for (let i = 0; i < 110; i++) {
  const slug = `old-${String(i).padStart(3, '0')}-${['cullet', 'batch', 'enamel', 'lustre', 'mould'][i % 5]}`;
  OLD.push(mkSum(slug, fm({ type: 'summary' }) + `# Old Note ${i} on ${['Cullet', 'Batch', 'Enamel', 'Lustre', 'Mould'][i % 5]}\n\nA note from March 2024 about glass ${i} and the furnace, the batch, the kiln and the slow cooling schedule of the week.\n\n` + para(`old note ${i} glass`, 3000) + '\n',
    i < 40 ? '2026-12-04' : `2025-0${1 + (i % 9)}-1${i % 9}`, i < 40 ? 'mcp:compile_to_wiki' : 'ingest'));
}
for (let i = 0; i < 30; i++) writeFileSync(path.join(W, 'entities', `maker-${i}.md`), `# Maker ${i}\n\nAn invented maker. [[summaries/${OLD[i].slice(10, -3)}]]\n`);
writeFileSync(path.join(W, 'concepts', 'annealing.md'), '# Annealing\n\nSlow cooling of glass.\n');
writeFileSync(path.join(W, 'log.md'), log);
const pages = await pagesOf(readWikiPages, D);
const Q = 'Can you check my latest five articles? List them from the newest to the oldest with a short description of each.';

// The scripted planner: ids by title from the cards it was shown.
const idByTitle = (prompt, title) => { const m = new RegExp(`^\\[(\\d+)\\] (?:S|chat|E|C) · ${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?: · |$)`, 'm').exec(prompt); return m ? Number(m[1]) : null; };
const TITLES = ['Slow Cooling Season', 'Kiln Logbook Figures', 'Crates for Cullet', 'Glass in the Shop Window', 'Four Bench Tools', 'A Case Study in Annealing'];
let planScript = (prompt) => JSON.stringify({ open: TITLES.map((t) => ({ id: idByTitle(prompt, t), why: `newest by date: ${t}` })), by: 'date' });
const ANSWER = 'Newest first: Slow Cooling Season [source: summaries/t1-cooling-essay.md].';
H.answer = (call) => (isPlan(call) ? planScript(call.prompt) : ANSWER);
const answerCalls = () => H.calls.filter((c) => !isPlan(c));
const convFiles = (d) => (existsSync(path.join(H.DOM, d, 'conversations')) ? readdirSync(path.join(H.DOM, d, 'conversations')).filter((f) => f.endsWith('.json')) : []);

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 a planned ask: two calls, the planner\'s pages, what was sent recorded');
let planned = null;
{
  ok(P.needsPlanning(pages), 'PRECONDITION: plab is past the answer\'s budget');
  H.calls.length = 0;
  const s = await H.sse(D, { message: Q });
  planned = s;
  ok(s.status === 200 && H.calls.length === 2 && isPlan(H.calls[0]) && !isPlan(H.calls[1]), '★ exactly 2 provider calls: the planner, then the answer', J(H.calls.map((c) => (isPlan(c) ? 'plan' : 'answer'))));
  const types = s.frames.map((f) => f.type);
  const firstDelta = types.findIndex((t) => t === 'content' || t === 'reasoning');
  ok(types[0] === 'planning' && types[1] === 'plan' && types[2] === 'read' && firstDelta > 2 && types[types.length - 1] === 'done',
    '★ frames in order: planning, plan, read, delta…, done', J(types));
  const want = [...TRUE.slice(0, 3), 'summaries/t3-crates-key-facts-2026-12-04-aa11.md', ...TRUE.slice(3)];
  const files = parsePrompt(H.calls[1].prompt).files;
  ok(J(files) === J(want), '★ step 2 reads the chosen pages, each Key Facts supplement right after its article, in the planner\'s order', J(files));
  const planF = s.frames.find((f) => f.type === 'plan');
  // fix round R3: a "latest five" ask is SELECTED by the code (the five newest by their own dates, the app's why);
  // the planner's sixth page is context (retired pin: "the plan frame: the chosen pages and why, by date" — every why the planner's)
  ok(planF && planF.how === 'planner' && planF.by === 'date' && J(planF.chosen.map((c) => c.path)) === J(TRUE)
    && planF.chosen.slice(0, 5).every((c) => c.why.startsWith('chosen by the app')) && planF.chosen[5].why.startsWith('newest by date'),
    '★ the plan frame: the code\'s five by date first (the app\'s why), the planner\'s page as context', J(planF));
  const readF = s.frames.find((f) => f.type === 'read');
  const done = s.frames.find((f) => f.type === 'done');
  ok(J(readF.pages) === J(files) && J(done.readPaths) === J(files), '★ the read frame and readPaths are exactly what step 2 sent');
  const pl = done.read && done.read.plan;
  ok(pl && pl.how === 'planner' && J(pl.chosen) === J(planF.chosen) && pl.cardsTotal > 100 && pl.cardsShown.sources > 70 && pl.failed === null,
    '★ the record\'s plan says what was chosen and how many cards were shown', J(pl));
  ok(done.read.pages === files.length && done.read.pageChars <= 60000 && done.read.budgetNotable === false, 'the record counts the pages sent, within the budget', J(done.read));
  ok(pl.model && pl.usage && pl.priced && done.priced && done.usage, 'each call has its own model, usage and price');
  const conv = JSON.parse(readFileSync(path.join(H.DOM, D, 'conversations', `${done.conversationId}.json`), 'utf8'));
  const msg = conv.messages[conv.messages.length - 1];
  ok(J(msg.read) === J(done.read) && J(msg.readPaths) === J(done.readPaths), '★ the disk and the done frame carry the same read record (plan included)');
  ok(!H.calls[1].prompt.includes('[Domain catalogue') && H.calls[1].prompt.includes(chat.PLANNED_CARDS_HEADER) && H.calls[1].prompt.includes(chat.PLANNED_INSTRUCTION),
    '★ a planned answer: the chosen pages\' cards instead of the catalogue, and the planned instruction');
  ok(/^Plan: 6 pages chosen from the cards of \d+ pages \(by date\)\. Loaded \d+ in full/m.test(H.calls[1].prompt), 'the plan note says what was chosen and loaded', (/^Plan: .*$/m.exec(H.calls[1].prompt) || [''])[0]);
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 the fit: the planner\'s order, every chosen page sent, budgets held');
{
  // the planner's order differs from the keyword order and from path order
  const order = [TRUE[4], OLD[3], TRUE[0], OLD[50], TRUE[2]];
  planScript = (prompt) => {
    const ids = order.map((p) => { const c = pages.find((x) => x.path === p); const t = (/^# (.+)$/m.exec(c.content) || [])[1]; return idByTitle(prompt, t); });
    return JSON.stringify({ open: ids.map((id) => ({ id })), by: 'relevance' });
  };
  H.calls.length = 0;
  const s = await H.sse(D, { message: 'Tell me about bench tools, old cullet notes and slow cooling.' });
  const files = parsePrompt(H.calls[1].prompt).files;
  const want = [TRUE[4], OLD[3], TRUE[0], OLD[50], TRUE[2], 'summaries/t3-crates-key-facts-2026-12-04-aa11.md'];
  ok(J(files) === J(want), '★ the planner\'s order is kept (never re-ranked by keyword score or links)', J(files));
  const byOrderPinned = (await import('../src/brain/chat-pinned.js')).orderPinned(want.map((p) => ({ path: p, content: pages.find((x) => x.path === p).content })), 'cullet', 'cullet', { score: (pg) => T.scorePage(pg, new Set(['cullet'])) }).map((c) => c.page.path);
  ok(J(byOrderPinned) !== J(want), 'CONTROL: a selection\'s order (orderPinned) would differ here', J(byOrderPinned));
  ok(s.frames.find((f) => f.type === 'done').read.budgetNotable === false, 'every chosen page sent: nothing notable');

  // A realistic over-budget plan: the 28 KB essay first, then 11 more (≈ 95 KB raw)
  const many = [TRUE[0], ...TRUE.slice(1), ...OLD.slice(0, 6)];
  const raw = many.reduce((a, p) => a + pages.find((x) => x.path === p).content.length, 0);
  const fit = P.fitPlanned(pages, many, Q);
  ok(raw > 60000 && fit.selected.length === many.length && fit.notSentPaths.length === 0, '★ fair share: every chosen page is sent (whole or in part), none dropped for the long first page', J({ raw, sent: fit.selected.length, notSent: fit.notSentPaths }));
  ok(fit.contentBytes <= 60000 && fit.digestCount >= 1 && fit.selected[0].digest && fit.selected[0].page.content.includes('December 2026'),
    '★ within 60,000; the long essay read in part, its opening (and its date) kept', J({ bytes: fit.contentBytes, parts: fit.digestCount }));
  ok(J(fit.selected.map((e) => e.page.path)) === J(many), 'the fit keeps the given order');
  // greedy in the same order would have left pages out (the measured defect)
  let used = 0; let greedy = 0;
  for (const p of many) { const c = pages.find((x) => x.path === p).content.length + p.length + 30; if (used + c <= 60000) { used += c; greedy++; } }
  ok(greedy < many.length || fit.selected.filter((e) => !e.digest).length < many.length, 'CONTROL: the whole pages do not all fit (the budget is exercised)');

  // 50 long picks: the digest's 1,500-char lead overshoots its share; the trim holds the budget
  // a lead of short lines (kept whole up to 1,500) and a Key Facts section (always kept): a digest over its ~1,100 share
  const fifty = Array.from({ length: 50 }, (_, i) => ({ path: `summaries/long-${String(i).padStart(2, '0')}.md`, content: '# Long ' + i + '\n\n'
    + Array.from({ length: 8 }, (_, k) => para(`lead line ${k} of page ${i} about glass`, 170)).join('\n') + '\n\n## Key Facts\n'
    + Array.from({ length: 6 }, (_, k) => `- fact ${k}: ${para('kiln figure', 110)}`).join('\n') + '\n\n## Key Takeaways\n' + Array.from({ length: 30 }, (_, k) => `- point ${k}: ${para('glass', 120)}`).join('\n') + '\n' }));
  const overshoot = chat.digestPage(fifty[0].content, 'glass', 1100);
  ok(overshoot && overshoot.content.length > 1100, 'CONTROL: here a digest overshoots its share (the lead and Key Facts are always kept)', overshoot && overshoot.content.length);
  const f50 = P.fitPlanned(fifty, fifty.map((p) => p.path), 'glass');
  ok(f50.contentBytes <= 60000 && f50.selected.length === 50, '★ 50 long picks: 60,000 held, all 50 sent in part', J({ bytes: f50.contentBytes, n: f50.selected.length }));
  const f60 = P.fitPlanned([...fifty, ...Array.from({ length: 10 }, (_, i) => ({ path: `concepts/x-${i}.md`, content: 'x' }))], [...fifty.map((p) => p.path), ...Array.from({ length: 10 }, (_, i) => `concepts/x-${i}.md`)], 'glass');
  ok(f60.selected.length === 50 && f60.notSentPaths.length === 10 && f60.budgetNotable === true && f60.budgetNotableReason === 'planned-not-sent' && J(f60.leftOutPaths) === J(f60.notSentPaths),
    '★ 60 picks: 50 pages sent, the rest named as not sent (planned-not-sent)', J({ n: f60.selected.length, ns: f60.notSentPaths.length }));
  ok(P.fitPlanned(pages, ['summaries/ghost.md', TRUE[1]], 'q').notSentPaths[0] === 'summaries/ghost.md', 'a path not in the wiki is not sent');
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 the planner\'s reply, read strictly');
{
  const cr = await Cd.loadCards(D, { pages });
  const blocks = Cd.cardBlocks(cr, 'q', { budget: 4000 });
  const shown = [...blocks.shownIds.keys()];
  const notShown = [...cr.byId.keys()].find((id) => !blocks.shownIds.has(id) && cr.cards.has(cr.byId.get(id)));
  ok(shown.length > 10 && notShown, 'PRECONDITION: a small budget shows some cards and not others', J({ shown: shown.length, notShown }));
  const r = P.parsePlan(JSON.stringify({ open: [{ id: shown[0], why: 'a\u0007b ' + 'w'.repeat(200) }, { id: 999999 }, { id: notShown }, { id: shown[0] }, shown[1], { id: String(shown[2]) }, { id: 'x' }], by: 'chronological' }), blocks.shownIds, cr);
  ok(r.ok && J(r.chosen.map((c) => c.path)) === J([shown[0], shown[1], shown[2]].map((i) => blocks.shownIds.get(i))), '★ only shown ids are accepted, in the planner\'s order, duplicates removed', J(r));
  ok(r.dropped === 3, '★ an unknown id, a NOT-SHOWN id and a junk id are dropped and counted', r.dropped);
  ok(r.chosen[0].why.length <= 120 && !/\u0007/.test(r.chosen[0].why), 'why: control characters removed, ≤ 120 chars');
  ok(r.by === 'relevance', '`by` junk → relevance');
  const t3 = cr.cards.get(TRUE[2]);
  const withSup = P.parsePlan({ open: [{ id: t3.id }], by: 'date' }, new Map([[t3.id, TRUE[2]]]), cr);
  ok(J(withSup.paths) === J([TRUE[2], 'summaries/t3-crates-key-facts-2026-12-04-aa11.md']) && withSup.chosen.length === 1 && withSup.by === 'date', '★ a chosen article brings its supplement right after it (not a pick)');
  const ids25 = shown.slice(0, 25);
  const r25 = P.parsePlan(JSON.stringify({ open: ids25.map((id) => ({ id })) }), blocks.shownIds, cr);
  ok(r25.chosen.length === 20 && r25.capped === 5, '★ 25 picks → 20, capped 5', J({ n: r25.chosen.length, capped: r25.capped }));
  ok(J(P.parsePlan('{"open":[]}', blocks.shownIds, cr)) === J({ ok: false, failed: 'empty', dropped: 0, capped: 0 }), 'open: [] → empty');
  ok(P.parsePlan('I would open the essays.', blocks.shownIds, cr).failed === 'bad-reply', 'prose → bad-reply');
  ok(P.parsePlan('{"a":[1],"b":[2]}', blocks.shownIds, cr).failed === 'bad-reply', 'no `open` array and two other arrays (which one?) → bad-reply');
  // Fix round R: tolerant of the reply's SHAPE, never of its content.
  const [s0, s1] = [shown[0], shown[1]].map((i) => blocks.shownIds.get(i));
  const shapes = [
    ['prose, then a fenced block', 'Here is my plan:\n```json\n{"open":[{"id":' + shown[0] + '},{"id":' + shown[1] + '}],"by":"date"}\n```\nDone.'],
    ['prose around a bare object', 'I would open these: {"open":[' + shown[0] + ',' + shown[1] + '],"by":"date"} — thanks'],
    ['a bare array', '[{"id":' + shown[0] + '},{"id":' + shown[1] + '}]'],
    ['another key for the list', '{"pages":[' + shown[0] + ',' + shown[1] + '],"by":"date"}'],
    ['ids written "[12]", under `page`, or as a card line', JSON.stringify({ open: [`[${shown[0]}]`, { page: shown[1] }] })],
    ['a shown page\'s path', JSON.stringify({ open: [{ path: s0 }, `${shown[1]} S · some title`] })],
  ];
  for (const [label, raw] of shapes) {
    const x = P.parsePlan(raw, blocks.shownIds, cr);
    ok(x.ok && J(x.chosen.map((c) => c.path)) === J([s0, s1]), `★ tolerant: ${label}`, J(x));
  }
  const notShownPath = cr.byId.get(notShown);
  ok(P.parsePlan(JSON.stringify({ open: [{ path: notShownPath }, { path: 'summaries/ghost.md' }] }), blocks.shownIds, cr).failed === 'bad-reply',
    '★ …never of its content: a path that was not shown (or does not exist) is still dropped', notShownPath);
  ok(P.parsePlan(JSON.stringify({ open: [{ id: notShown }, { id: 999999 }] }), blocks.shownIds, cr).failed === 'bad-reply', '★ nothing valid → bad-reply (never a page that was not shown)');
  ok(P.parsePlan('```json\n{"open":[' + shown[0] + '],"by":"date"}\n```', blocks.shownIds, cr).ok, 'a fenced reply parses');
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 failure → today\'s keyword retrieval, said honestly');
{
  planScript = (prompt) => JSON.stringify({ open: TITLES.slice(0, 2).map((t) => ({ id: idByTitle(prompt, t) })), by: 'date' });
  // fix round R3: §4 asks a question that is NOT about dates — a date question is answered by the code's
  // selection when the planner fails (§4b) — and the planning model fails first, then the answer's model
  // plans once more (retired pin: "the planner asked ONCE, then one answer").
  const Q4 = 'Which tools do I keep on the bench?';
  const keywordPrompt = sha(T.buildPrompt(D, pages, [], Q4, 'balanced'));
  const cases = [
    ['provider', () => { H.fail = (c) => (isPlan(c) ? Object.assign(new Error('zz-planner-down'), { status: 400 }) : null); }, false],
    ['max-tokens', () => { H.fail = null; planScript = () => ({ stop_reason: 'max_tokens', text: '{"open":[{"id":1' }); }, true],
    ['bad-reply', () => { planScript = () => 'Sure! I would open the newest essays.'; }, true],
    ['empty', () => { planScript = () => '{"open":[],"by":"relevance"}'; }, true],
  ];
  for (const [why, arrange, billed] of cases) {
    arrange();
    H.calls.length = 0;
    const s = await H.sse(D, { message: Q4 });
    const done = s.frames.find((f) => f.type === 'done') || {};
    const plans = H.calls.filter(isPlan).length;
    const wantPlans = why === 'empty' ? 1 : 2;
    ok(s.status === 200 && plans === wantPlans && answerCalls().length === 1,
      `★ ${why}: ${wantPlans === 2 ? 'the planning model, then the answer\'s model, plan' : 'the planner is asked ONCE (no page is an answer)'}, then one answer`, J({ plans, answers: answerCalls().length, types: s.frames.map((f) => f.type) }));
    const planCalls = H.calls.filter(isPlan);
    ok(planCalls[0].body.model === 'claude-haiku-5-5' && J(planCalls[0].body.thinking) === J({ type: 'disabled' })
      && (wantPlans === 1 || (planCalls[1].body.model === answerCalls()[0].body.model && !('thinking' in planCalls[1].body))),
      `${why}: the planning model first (limited thinking), the answer's model second (unchanged request)`, J(planCalls.map((c) => [c.body.model, c.body.thinking])));
    const ans = answerCalls()[0];
    ok(ans && sha(ans.prompt) === keywordPrompt, `★ ${why}: the answer's prompt is byte-equal to the keyword retrieval prompt`, ans && sha(ans.prompt));
    const pl = done.read && done.read.plan;
    ok(pl && pl.how === 'fallback' && pl.failed === why && J(pl.chosen) === '[]', `★ ${why}: the record says fallback and why`, J(pl));
    ok(billed ? !!(pl && pl.priced) : !(pl && pl.priced), `${why}: step 1 ${billed ? 'completed, so it is priced and recorded' : 'never completed: no price'}`, J(pl && pl.priced));
    const pf = s.frames.find((f) => f.type === 'plan');
    ok(pf && pf.how === 'fallback' && pf.failed === why, `${why}: the plan frame says so before the read frame`, J(pf));
    const keeps = why === 'bad-reply' || why === 'empty';
    ok(keeps ? typeof pl.reply === 'string' && pl.reply.length > 0 : !('reply' in pl), `★ ${why}: the record ${keeps ? 'KEEPS the unusable reply for diagnosis' : 'has no reply to keep'}`, J(pl && pl.reply));
  }
  // the kept reply is cut to PLAN_REPLY_MAX_CHARS and control characters go (line breaks stay)
  planScript = () => 'No JSON here.\u0007\n' + 'x'.repeat(5000);
  H.calls.length = 0;
  const big = await H.sse(D, { message: Q4 });
  const bpl = (big.frames.find((f) => f.type === 'done') || {}).read.plan;
  ok(bpl.failed === 'bad-reply' && bpl.reply.length === P.PLAN_REPLY_MAX_CHARS && bpl.reply.startsWith('No JSON here. \n') && !/\u0007/.test(bpl.reply),
    '★ the kept reply: ≤ 2,048 chars, control characters replaced, line breaks kept', J({ n: bpl.reply.length, head: bpl.reply.slice(0, 20) }));
  ok(!('reply' in (big.frames.find((f) => f.type === 'plan') || {})), 'the plan frame does not carry the reply (the record does)');
  ok(chat.normalizePlanRecord({ how: 'planner', by: 'date', chosen: [], reply: 'x' }).reply === undefined && chat.normalizePlanRecord({ how: 'fallback', failed: 'provider', chosen: [], reply: 'x' }).reply === undefined,
    'a reply is kept only with a bad-reply or empty fallback');
  H.fail = null;
  planScript = (prompt) => JSON.stringify({ open: TITLES.map((t) => ({ id: idByTitle(prompt, t), why: `newest by date: ${t}` })), by: 'date' });
}

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 one call: a small wiki, a selection ask');
{
  const S = 'tinyplan';
  const SW = path.join(H.DOM, S, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(SW, f), { recursive: true });
  writeFileSync(path.join(H.DOM, S, 'CLAUDE.md'), '# Domain: Tiny\n');
  writeFileSync(path.join(SW, 'index.md'), '# I\n');
  writeFileSync(path.join(SW, 'log.md'), '# L\n');
  writeFileSync(path.join(SW, 'summaries', 'one.md'), '# One\n\nKoji notes.\n');
  writeFileSync(path.join(SW, 'concepts', 'koji.md'), '# Koji\n\nA mould.\n');
  H.calls.length = 0;
  const s = await H.sse(S, { message: 'What is koji?' });
  const done = s.frames.find((f) => f.type === 'done') || {};
  ok(s.status === 200 && H.calls.length === 1 && !isPlan(H.calls[0]), '★ a small wiki: ONE call, no planner', J(H.calls.length));
  ok(!s.frames.some((f) => f.type === 'planning' || f.type === 'plan'), 'no planning or plan frame');
  ok(done.read && done.read.plan && done.read.plan.how === 'small-wiki' && done.read.plan.priced === null, 'the record says small-wiki', J(done.read && done.read.plan));
  ok(sha(H.calls[0].prompt) === sha(T.buildPrompt(S, await pagesOf(readWikiPages, S), [], 'What is koji?', 'balanced')), '★ the small wiki\'s prompt is the keyword prompt, byte for byte');
  const st = await H.get(`/chat/${S}`);
  ok(st.status === 200, 'CONTROL: the tiny domain is known');

  // a selection ask: one call, plan == send
  const SEL = [TRUE[0], TRUE[1], OLD[0], 'entities/maker-3.md'];
  H.calls.length = 0;
  const plan = await H.post(`/chat/${D}/plan`, { message: Q, pinned: { pages: SEL, origin: 'map-lasso' } });
  const sp = await H.sse(D, { message: Q, pinned: { pages: SEL, origin: 'map-lasso' } });
  ok(plan.status === 200 && sp.status === 200 && H.calls.length === 1 && !isPlan(H.calls[0]), '★ a selection ask: no planner call, one answer', J(H.calls.length));
  ok(J(parsePrompt(H.calls[0].prompt).files) === J(plan.json.readPaths), '★ plan == send for a selection ask', J({ sent: parsePrompt(H.calls[0].prompt).files, plan: plan.json.readPaths }));
  const sd = sp.frames.find((f) => f.type === 'done');
  ok(sd && sd.read && !('plan' in sd.read), 'a selection answer has no plan record');
}

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 money: two calls priced apart; a step-2 failure says what step 1 cost; a cancel persists nothing');
{
  const MODEL = 'claude-haiku-5-5';
  ok(llm.isAboveTierCall(MODEL, { inputTokens: 120000 }) && !llm.isAboveTierCall(MODEL, { inputTokens: 9000 }),
    'PRECONDITION: a tiered model (120,000 prompt tokens is above its tier)');
  const PLAN_U = { input_tokens: 120000, output_tokens: 300 };
  const ANS_U = { input_tokens: 9000, output_tokens: 800 };
  H.usage = (c) => (isPlan(c) ? PLAN_U : ANS_U);
  H.calls.length = 0;
  const s = await H.sse(D, { message: Q, provider: 'anthropic', model: MODEL });
  const done = s.frames.find((f) => f.type === 'done') || {};
  const pl = done.read && done.read.plan;
  ok(done.model === MODEL && pl && pl.model === MODEL, 'PRECONDITION: both calls served by the tiered model', J({ a: done.model, p: pl && pl.model }));
  const planUsd = llm.priceUsageUsd(MODEL, { inputTokens: 120000, outputTokens: 300, cachedReadTokens: 0, cacheWriteTokens: 0, calls: 1 });
  const ansUsd = llm.priceUsageUsd(MODEL, { inputTokens: 9000, outputTokens: 800, cachedReadTokens: 0, cacheWriteTokens: 0, calls: 1 });
  ok(pl && Math.abs(pl.priced.costUsd - planUsd) < 1e-12 && pl.priced.inPerM === 0.5, '★ step 1 priced on its OWN call: above the tier', J(pl && pl.priced));
  ok(Math.abs(done.priced.costUsd - ansUsd) < 1e-12 && done.priced.inPerM === 0.1, '★ step 2 priced on its own call: below the tier', J(done.priced));
  ok(done.usage.inputTokens === 9000 && pl.usage.inputTokens === 120000, '★ usage kept apart (never summed into one figure)', J({ a: done.usage, p: pl.usage }));
  const summed = llm.priceUsageUsd(MODEL, { inputTokens: 129000, outputTokens: 1100, cachedReadTokens: 0, cacheWriteTokens: 0, calls: 1 });
  ok(Math.abs(summed - (planUsd + ansUsd)) > 1e-6, 'CONTROL: one summed usage would price differently (all above the tier)', J({ summed, parts: planUsd + ansUsd }));
  const conv = JSON.parse(readFileSync(path.join(H.DOM, D, 'conversations', `${done.conversationId}.json`), 'utf8'));
  ok(J(conv.messages[conv.messages.length - 1].read.plan.priced) === J(pl.priced), 'step 1\'s price is stored with the answer');
  H.usage = null;

  // step 2 throws after a billed step 1: spent.plan, nothing persisted
  const before = convFiles(D).length;
  H.fail = (c) => (!isPlan(c) ? Object.assign(new Error('zz-answer-down'), { status: 400 }) : null);
  H.calls.length = 0;
  const e = await H.sse(D, { message: Q });
  const ef = e.frames.find((f) => f.type === 'error');
  ok(ef && ef.spent && ef.spent.plan && ef.spent.plan.costUsd > 0 && !e.frames.some((f) => f.type === 'done'), '★ a step 2 failure after a billed step 1: the error frame says what step 1 cost', J(ef));
  ok(convFiles(D).length === before, 'nothing persisted');
  const ej = await H.post(`/chat/${D}`, { message: Q });
  ok(ej.status >= 400 && ej.json && ej.json.spent && ej.json.spent.plan.costUsd > 0, 'the JSON error body carries the same spent', J(ej.json));
  H.fail = null;

  // cancel during step 1: nothing persisted, no second call
  const release = H.hold();
  H.calls.length = 0;
  const ac = new AbortController();
  const pending = fetch(`${H.base}/chat/${D}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: Q, stream: true }), signal: ac.signal }).then((r) => r.text()).catch(() => 'aborted');
  for (let i = 0; i < 200 && H.calls.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
  ok(H.calls.length === 1 && isPlan(H.calls[0]), 'PRECONDITION: the planner call is in flight');
  ac.abort();
  await pending;
  release();
  await new Promise((r) => setTimeout(r, 150));
  ok(H.calls.length === 1, '★ a cancel during step 1: no answer call', H.calls.length);
  ok(convFiles(D).length === before, '★ …and nothing persisted');
}

// ── §7 ───────────────────────────────────────────────────────────────────
section('§7 the cache boundary and today\'s date');
{
  H.calls.length = 0;
  await H.sse(D, { message: Q });
  const pc = H.calls.find(isPlan);
  const content = pc.body.messages[0].content;
  const blocks = Array.isArray(content) ? content : [{ text: content }];
  const today = localDateStamp();
  ok(Array.isArray(content) && blocks.length === 2 && blocks[0].cache_control, '★ the planner\'s stable card block is sent as the cached prefix', J(blocks.map((b) => ({ n: (b.text || '').length, c: !!b.cache_control }))));
  ok(blocks[0].text.startsWith(P.PLAN_SOURCES_HEADER) && blocks[0].text.endsWith('\n---\n') && !blocks[0].text.includes("Today's date") && !blocks[0].text.includes(Q),
    '★ the cached prefix is the source cards only: no date, no question');
  ok(blocks[1].text.includes(`Today's date: ${today}`) && blocks[1].text.endsWith(Q), 'today\'s date and the question come after it');
  const blocks2 = (() => { H.calls.length = 0; return H.sse(D, { message: 'And which of them is about annealing?' }); })();
  await blocks2;
  const pc2 = H.calls.find(isPlan);
  ok(pc2.body.messages[0].content[0].text === blocks[0].text, '★ the cached prefix is byte-identical for another question (a cache hit)');
  ok(!/^Read last time/m.test(pc2.prompt), 'a new conversation has no "read last time"');
  // step 2: today's date only for a by-date plan
  const relPrompt = T.buildPrompt(D, pages, [], 'What is annealing?', 'balanced', null, {}, [], { origin: 'planner', paths: [TRUE[5]], chosen: [{ path: TRUE[5], why: '' }], by: 'relevance', cards: new Map(), cardsTotal: 9 });
  const datePrompt = T.buildPrompt(D, pages, [], Q, 'balanced', null, {}, [], { origin: 'planner', paths: [TRUE[5]], chosen: [{ path: TRUE[5], why: '' }], by: 'date', cards: new Map(), cardsTotal: 9, today: '2026-12-08' });
  ok(!relPrompt.includes("Today's date") && datePrompt.includes("- Today's date: 2026-12-08.") && datePrompt.indexOf("Today's date") > datePrompt.indexOf('[New message from user]'),
    '★ step 2 carries today\'s date only for a by-date plan, after the question');
  ok(datePrompt.includes(chat.LIST_CITE_LINE) && datePrompt.includes(chat.PLANNED_NO_PATHS_LINE), 'the date-order block carries the list citation lines (the planned form: no catalogue)');
  // a follow-up: the previous answer's pages are named for the planner
  const first = planned.frames.find((f) => f.type === 'done');
  H.calls.length = 0;
  await H.sse(D, { message: 'Make it shorter.', conversationId: first.conversationId });
  const fp = H.calls.find(isPlan);
  ok(fp && /^Read last time \(the pages the previous answer read\): \[\d+\]/m.test(fp.prompt) && fp.prompt.indexOf('Read last time') > fp.body.messages[0].content[0].text.length,
    '★ a follow-up: "read last time" names the previous answer\'s pages, after the cached prefix');
}

// ── §9 ───────────────────────────────────────────────────────────────────
section('§9 fix round R: the app\'s part of the plan, the planned answer\'s rules');
{
  // (a) by date, the CODE orders: the planner lists the true six shuffled.
  const shuffled = [TITLES[3], TITLES[0], TITLES[5], TITLES[1], TITLES[4], TITLES[2]];
  planScript = (prompt) => JSON.stringify({ open: shuffled.map((t) => ({ id: idByTitle(prompt, t) })), by: 'date' });
  H.calls.length = 0;
  const s = await H.sse(D, { message: Q });
  const files = parsePrompt(H.calls[1].prompt).files;
  const want = [...TRUE.slice(0, 3), 'summaries/t3-crates-key-facts-2026-12-04-aa11.md', ...TRUE.slice(3)];
  ok(J(files) === J(want), '★ a by-date plan: step 2 reads the chosen pages NEWEST FIRST by their own dates, whatever order the planner listed', J(files));
  const pf = s.frames.find((f) => f.type === 'plan');
  ok(J(pf.chosen.map((c) => c.path)) === J(TRUE), 'the plan frame shows the code\'s order', J(pf.chosen.map((c) => c.path)));
  // (b) an E page opened → the sources that link it (or that it names) follow, within 20.
  const entity = 'entities/maker-3.md';
  planScript = (prompt) => JSON.stringify({ open: [{ id: Number((new RegExp('^\\[(\\d+)\\] E · Maker 3(?: · |$)', 'm').exec(prompt) || [])[1]) }], by: 'relevance' });
  H.calls.length = 0;
  const e = await H.sse(D, { message: 'Everything about Maker 3.' });
  const efiles = parsePrompt(H.calls[1].prompt).files;
  ok(J(efiles) === J([entity, OLD[3]]), '★ an opened entity page brings the source it names (the app adds it, never the planner)', J(efiles));
  const epf = e.frames.find((f) => f.type === 'plan');
  ok(epf.chosen.length === 2 && epf.chosen[1].path === OLD[3] && /^added: a source that links Maker 3/.test(epf.chosen[1].why), 'the plan says the app added it, and why', J(epf.chosen));
  // (c) the planned answer's rules, and no catalogue anywhere in a planned prompt
  const ap = H.calls[1].prompt;
  ok(ap.includes(chat.PLANNED_ANSWER_RULES) && /EVERY page/.test(ap) && /give EACH value with its own source/.test(ap) && /say "you" and "your"/.test(ap) && /Never print \[\[wikilinks\]\]/.test(ap),
    '★ the planned answer: every page, every disagreeing value with its source, "you" for the author, no wikilinks / paths / file-date talk');
  for (const intent of ['synthesis', 'enumerate', 'decision']) {
    ok(!/catalogue/i.test(chat.plannedIntentInstructionsOf(intent)), `★ the planned ${intent} instructions never mention a catalogue (a planned prompt has none)`);
  }
  ok(/catalogue/i.test(T.buildPrompt(D, pages, [], 'What is annealing?', 'balanced')), 'CONTROL: the keyword prompt still has its catalogue');
  planScript = (prompt) => JSON.stringify({ open: TITLES.map((t) => ({ id: idByTitle(prompt, t), why: `newest by date: ${t}` })), by: 'date' });
}

// ── §8 ───────────────────────────────────────────────────────────────────
section('§8 silence: a planned send writes nothing to stdout');
{
  const orig = process.stdout.write.bind(process.stdout);
  let writes = 0;
  process.stdout.write = (...a) => { writes++; return true; };
  try {
    H.calls.length = 0;
    await chat.sendMessage(D, null, Q, {});
    await Cd.loadCards(D);
    await Cd.domainNeedsPlanning(D);
  } finally { process.stdout.write = orig; }
  ok(writes === 0 && H.calls.length === 2, '★ no stdout from a planned send, the cards or the planning check', J({ writes, calls: H.calls.length }));
  for (const f of ['src/brain/chat-cards.js', 'src/brain/chat-plan.js']) {
    const src = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    ok(!/console\.log|process\.stdout/.test(src), `${f} never writes stdout`);
  }
}

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
