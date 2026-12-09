#!/usr/bin/env node
/**
 * test-ask-final-audit.js — the pre-release final audit's Ask findings
 * (2026-12-08), each pinned so a mutation goes red. A SYNTHETIC world
 * (invented names); the REAL router, sendMessage and llm.js with only the
 * Anthropic SDK faked (test-helpers/pinned-harness.mjs). No network, no spend.
 *
 *   §1 A2 — limited thinking only where the model accepts it: Anthropic's
 *      `thinking: {type:'disabled'}` is never sent to Sonnet 5.5 or Opus 5.5
 *      (`thinkingOff: false`, the API lists it as unsupported) and is still
 *      sent to Haiku 5.5; B3 — the record says "limited" only when sent.
 *   §2 A4 — money and behaviour: step 1 priced on the PLANNING model; a billed,
 *      failed first try counted in the total; no second try when the planning
 *      model IS the answer model; `thinking` never on the answer's call (a
 *      thinking answer model); a planning default not offerable here never
 *      returned. B2 — Pro's step-1 token line counts both tries.
 *   §3 A3 — a topic in a period ("What have I written about koji in October?")
 *      selects the period's sources that name the topic, and the answer is told
 *      to answer from them — never "the list … never drop one".
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { startHarness } from './test-helpers/pinned-harness.mjs';
import { loadAnswerModules } from './test-helpers/answer-modules.js';

const H = await startHarness();
const chat = await import('../src/brain/chat.js');
const P = await import('../src/brain/chat-plan.js');
const Cd = await import('../src/brain/chat-cards.js');
const DS = await import('../src/brain/chat-date-select.js');
const llm = await import('../src/brain/llm.js');
const config = await import('../src/brain/config.js');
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

// ── The world: 70 pages (past the answer's budget), eight October sources ──
const fm = (o) => '---\n' + Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n---\n';
const D = 'audit';
{
  const W = path.join(H.DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
  mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: Audit\n');
  writeFileSync(path.join(W, 'index.md'), '# Audit\n');
  const big = 'filler words about glass and kilns. '.repeat(120);
  let log = '# Log\n';
  for (let i = 0; i < 8; i++) {
    const p = `summaries/oct-${i}.md`;
    const about = i % 3 === 0 ? 'Koji moulds and rice.' : 'Kiln shelves and wash.';
    writeFileSync(path.join(W, p), fm({ type: 'summary', published: `2026-10-${String(10 + i)}` }) + `# October Piece ${i}\n\n${about}\n\n${big}\n`);
    log += `## [2026-10-${10 + i}] ingest | x\nPages created or updated:\n  - ${p}\n\n`;
  }
  writeFileSync(path.join(W, 'log.md'), log);
  for (let i = 0; i < 62; i++) writeFileSync(path.join(W, 'concepts', `c-${i}.md`), `# Concept ${i}\n\n${big}\n`);
}
const idOf = (prompt, title) => { const m = new RegExp(`^\\[(\\d+)\\] (?:S|chat|E|C) · ${title}(?: · |$)`, 'm').exec(prompt); return m ? Number(m[1]) : null; };
const goodPlan = (call) => J({ open: [{ id: idOf(call.prompt, 'October Piece 1'), why: 'x' }], by: 'relevance' });
const planOfSse = (s) => ((s.frames.find((f) => f.type === 'done') || {}).read || {}).plan || null;

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 A2 / B3 limited thinking only where it is accepted');
{
  ok(llm.thinkingParamsFor('anthropic', 'claude-sonnet-5-5', 'limited') === null && llm.thinkingParamsFor('anthropic', 'claude-opus-5-5', 'limited') === null,
    '★ Sonnet 5.5 and Opus 5.5: no `thinking` field (the API lists `disabled` as unsupported)');
  ok(J(llm.thinkingParamsFor('anthropic', 'claude-haiku-5-5', 'limited')) === J({ thinking: { type: 'disabled' } }), '★ CONTROL: Haiku 5.5 still gets `disabled`');
  ok(J(llm.thinkingParamsFor('gemini', 'gemini-3.7-flash', 'limited')) === J({ thinkingConfig: { thinkingLevel: 'low' } }), 'CONTROL: Gemini unchanged');
  // end to end: Sonnet 5.5 picked as the planning model
  config.setPlanningModelPick('anthropic', 'claude-sonnet-5-5');
  H.answer = (call) => (isPlan(call) ? goodPlan(call) : 'Answer [source: summaries/oct-1.md].');
  H.fail = null; H.calls.length = 0;
  const s = await H.sse(D, { message: 'What do my kiln notes say about wash?' });
  const plans = H.calls.filter(isPlan);
  ok(s.status === 200 && plans.length === 1 && plans[0].body.model === 'claude-sonnet-5-5' && !('thinking' in plans[0].body),
    '★ a Sonnet 5.5 planner is asked ONCE, with no `thinking` field (it would be refused)', J(plans.map((c) => [c.body.model, c.body.thinking])));
  const pl = planOfSse(s);
  ok(pl && pl.planner === 'planning' && !pl.thinking, '★ B3: the record does not say "limited" when no parameter was sent', J(pl && { planner: pl.planner, thinking: pl.thinking }));
  config.setPlanningModelPick('anthropic', null);
  H.calls.length = 0;
  const s2 = await H.sse(D, { message: 'What do my kiln notes say about wash?' });
  const p2 = H.calls.filter(isPlan);
  ok(p2.length === 1 && p2[0].body.model === 'claude-haiku-5-5' && J(p2[0].body.thinking) === J({ type: 'disabled' }) && planOfSse(s2).thinking === 'limited',
    '★ CONTROL: the default Haiku 5.5 planner is sent `disabled`, and the record says "limited"', J(p2.map((c) => [c.body.model, c.body.thinking])));
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 A4 money and behaviour');
{
  // step 1 priced on the PLANNING model (Haiku 5.5, $0.10 in), the answer on Haiku 4.5 ($1 in)
  H.answer = (call) => (isPlan(call) ? goodPlan(call) : 'Answer [source: summaries/oct-1.md].');
  H.calls.length = 0;
  const s = await H.sse(D, { message: 'What do my kiln notes say about wash?' });
  const pl = planOfSse(s);
  const ans = H.calls.find((c) => !isPlan(c));
  ok(ans && ans.body.model === 'claude-haiku-4-5', 'PRECONDITION: the answer is on Haiku 4.5', ans && ans.body.model);
  ok(pl && pl.priced && pl.priced.inPerM === 0.1 && pl.priced.outPerM === 0.5, '★ step 1 is priced on the PLANNING model\'s rates (Haiku 5.5), never the answer\'s', J(pl && pl.priced));

  // a billed, failed first try: the planning model replies with no plan; the answer's model plans
  H.answer = (call) => (isPlan(call) ? (call.body.model === 'claude-haiku-5-5' ? 'no plan here, sorry' : goodPlan(call)) : 'Answer [source: summaries/oct-1.md].');
  H.calls.length = 0;
  const s2 = await H.sse(D, { message: 'What do my kiln notes say about wash?' });
  const p2 = planOfSse(s2);
  ok(p2 && p2.planner === 'answer' && p2.firstTry && p2.firstTry.failed === 'bad-reply' && p2.firstTry.priced && p2.firstTry.priced.costUsd > 0, 'PRECONDITION: a billed, failed first try', J(p2 && p2.firstTry));
  const second = await chat.__testing.priceServedAnswer('claude-haiku-4-5', p2.usage);
  ok(p2 && Math.abs(p2.priced.costUsd - (p2.firstTry.priced.costUsd + second.costUsd)) < 1e-12, '★ the total counts BOTH tries (the first was billed)', J({ total: p2.priced.costUsd, first: p2.firstTry.priced.costUsd, second: second.costUsd }));
  // B2: Pro's step-1 token line counts both tries
  const cw = AM.costWords({ message: { priced: { free: false, inPerM: 1, outPerM: 5, costUsd: 0.001 }, usage: { inputTokens: 100, outputTokens: 10 }, read: { plan: p2 } }, pro: true });
  const u1 = p2.firstTry.usage; const u2 = p2.usage;
  ok(cw.planTokens.includes((u1.inputTokens + u2.inputTokens).toLocaleString('en-US') + ' tokens in · ' + (u1.outputTokens + u2.outputTokens).toLocaleString('en-US') + ' out'),
    '★ B2: Pro\'s "choosing pages" tokens are both tries\' (the cost beside it is their sum)', cw.planTokens);

  // the planning model IS the answer model: never asked twice
  H.answer = (call) => (isPlan(call) ? 'no plan here, sorry' : 'Answer [source: summaries/oct-1.md].');
  H.calls.length = 0;
  const s3 = await H.sse(D, { message: 'What do my kiln notes say about wash?', provider: 'anthropic', model: 'claude-haiku-5-5' });
  const plans3 = H.calls.filter(isPlan);
  ok(s3.status === 200 && plans3.length === 1, '★ planning model = answer model: a failed plan is NOT asked again of the same model', J(H.calls.map((c) => [isPlan(c) ? 'plan' : 'answer', c.body.model])));
  // a THINKING answer model (Haiku 5.5): its answer request never carries the planner's limit
  const ans3 = H.calls.find((c) => !isPlan(c));
  ok(ans3 && ans3.body.model === 'claude-haiku-5-5' && !('thinking' in ans3.body), '★ `thinking` is never sent on the ANSWER\'s call, even for a thinking model', J(ans3 && ans3.body.thinking));
  ok(llm.listOfferableModels('anthropic').find((m) => m.id === 'claude-haiku-5-5').thinks === true, 'PRECONDITION: Haiku 5.5 is a thinking model');

  // a planning default that is not offerable here is never returned
  ok(llm.planningModelFor('gemini', null, { gemini: 'gemini-not-offerable-here' }) === null, '★ a planning default not offerable here → none (the answer model plans)');
  ok(J(llm.planningModelFor('gemini', null, { gemini: 'gemini-3.7-flash' })) === J({ provider: 'gemini', model: 'gemini-3.7-flash', source: 'default' }), 'CONTROL: an offerable default is returned');
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 A3 a topic in a period');
{
  const q = 'What have I written about koji in October?';
  const ask = DS.dateAskOf(q, TODAY);
  ok(ask && ask.kind === 'month' && ask.month === '2026-10' && ask.topic === 'koji', '★ the period AND its topic are read', J(ask));
  ok(DS.dateAskOf('Which of my essays mention zinc in 2024?', TODAY).topic === 'zinc' && DS.dateAskOf('What did I write about tin glazes last year?', TODAY).topic === 'tin glazes',
    'other topic forms', J([DS.dateAskOf('Which of my essays mention zinc in 2024?', TODAY), DS.dateAskOf('What did I write about tin glazes last year?', TODAY)]));
  ok(!('topic' in DS.dateAskOf('What did I write in October?', TODAY)) && !('topic' in DS.dateAskOf('What did I publish in November? Oldest first.', TODAY)), 'CONTROL: a period alone has no topic');
  const cr = await Cd.loadCards(D, { today: TODAY });
  const sel = DS.selectByDate(cr, ask);
  ok(J(sel.paths) === J(['summaries/oct-6.md', 'summaries/oct-3.md', 'summaries/oct-0.md']) && sel.total === 3, '★ the October sources that name koji — not all eight', J(sel));
  ok(DS.selectByDate(cr, DS.dateAskOf('What did I write in October?', TODAY)).total === 8, 'CONTROL: the period alone selects all eight');
  H.answer = (call) => (isPlan(call) ? goodPlan(call) : 'Answer [source: summaries/oct-0.md].');
  H.calls.length = 0;
  await H.sse(D, { message: q });
  const ap = H.calls.find((c) => !isPlan(c)).prompt;
  ok(ap.includes('- The app chose the sources dated October 2026 whose text names "koji"') && ap.includes("Answer the person's question from them") && !ap.includes('never add, drop or re-date one') && !ap.includes('the list the person asked for'),
    '★ the answer is told to answer from them — never "the list … never drop one"', ap.slice(ap.indexOf('- The app'), ap.indexOf('- The app') + 300));
  ok(AM.dateSelectedSentence({ dateSelected: { kind: 'month', month: '2026-10', topic: 'koji', paths: ['a', 'b', 'c'] } }) === 'The app chose the 3 sources dated October 2026 whose text names “koji”; any other page was read for context.', 'the drawer says it in words');

  // AUDIT4 R2: a topic that names nothing of a period that HAS sources is not "no source" — the period's sources are given
  const qm = 'What have I written about pricing in October?';
  const askM = DS.dateAskOf(qm, TODAY);
  const selM = DS.selectByDate(cr, askM);
  ok(askM.topic === 'pricing' && selM.total === 8 && selM.topicMissed === true, '★ R2: a topic found in none of October\'s eight sources falls back to the eight, said so (topicMissed)', J(selM));
  ok(!('topicMissed' in sel), 'CONTROL: a topic that matches carries no topicMissed', J(sel));
  H.answer = (call) => (isPlan(call) ? goodPlan(call) : 'Answer [source: summaries/oct-0.md].');
  H.calls.length = 0;
  await H.sse(D, { message: qm });
  const apM = H.calls.find((c) => !isPlan(c)).prompt;
  ok(!apM.includes('found no source') && !apM.includes('never present another page as one') && apM.includes('- The app chose the sources dated October 2026, by their own dates') && apM.includes('say the words did not match') && apM.includes("answer the person's question from them"),
    '★ R2: the answer is told to answer from the period\'s sources — never "found no source … never present another page"', apM.slice(apM.indexOf('- The app'), apM.indexOf('- The app') + 400));
  ok(chat.DATE_TOPIC_MISSED_HEADER({ kind: 'month', month: '2026-10', topic: 'x' }).includes('October 2026'), 'the missed-topic header names the period');
  // AUDIT4 R3: an upper-case two-letter topic word is kept; a short word matches as a whole word, not a prefix
  ok(DS.dateAskOf('What have I written about AI in October?', TODAY).topic === 'AI' && DS.dateAskOf('Which of my essays mention the EU AI Act in 2024?', TODAY).topic === 'EU AI act'
    && DS.dateAskOf('What did I write about UX in October?', TODAY).topic === 'UX', '★ R3: AI / EU / UX are topic words', J([DS.dateAskOf('What have I written about AI in October?', TODAY), DS.dateAskOf('Which of my essays mention the EU AI Act in 2024?', TODAY)]));
  ok(!('topic' in (DS.dateAskOf('What have I written about it in October?', TODAY) || {})) && !('topic' in (DS.dateAskOf('What did I write about me in October?', TODAY) || {})), 'CONTROL: a lower-case two-letter word is still no topic');
  const mk = (id, title, body) => ({ path: `summaries/${id}.md`, content: `---\ntype: summary\npublished: 2026-10-1${id.length % 9}\n---\n# ${title}\n\n${body}\n` });
  const pgs = [mk('p1', 'Action plan', 'Take action today and react quickly.'), mk('p2', 'The Act', 'The Act passed.'), mk('p3', 'Ai notes', 'AI systems are growing.'), mk('p4', 'Said', 'The mail was sent.'), mk('p5', 'Lower', 'the ai of it, in lower case only.')];
  const crT = Cd.buildCards(pgs, { today: TODAY });
  crT.pages = pgs;
  const selAct = DS.selectByDate(crT, { kind: 'month', month: '2026-10', order: 'newest', topic: 'act' });
  ok(J(selAct.paths) === J(['summaries/p2.md']) && !selAct.topicMissed, '★ R3: "act" matches the whole word "Act", not "action"', J(selAct));
  const selAI = DS.selectByDate(crT, { kind: 'month', month: '2026-10', order: 'newest', topic: 'AI' });
  ok(J(selAI.paths) === J(['summaries/p3.md']), '★ R3: "AI" matches the capitals, as a whole word', J(selAI));
  // AUDIT5 S2: a four-letter plural is a WHOLE word after its "s" is stripped ("arts" ≠ "article"), a longer word keeps the prefix
  const pgs2 = [mk('q1', 'Article about glass', 'An artificial article on kilns.'), mk('q2', 'Art of glaze', 'The arts of the studio.'), mk('q3', 'Pricing', 'Pricing of cullet.')];
  const crS = Cd.buildCards(pgs2, { today: TODAY }); crS.pages = pgs2;
  const selArts = DS.selectByDate(crS, { kind: 'month', month: '2026-10', order: 'newest', topic: 'arts' });
  ok(J(selArts.paths) === J(['summaries/q2.md']) && !selArts.topicMissed, '★ S2: "arts" matches the word "arts", not "article" or "artificial"', J(selArts));
  const selPr = DS.selectByDate(crS, { kind: 'month', month: '2026-10', order: 'newest', topic: 'kilns' });
  ok(J(selPr.paths) === J(['summaries/q1.md']) && !selPr.topicMissed, 'CONTROL: a longer plural keeps the prefix ("kilns" → "kiln…")', J(selPr));
  const pgs3 = [mk('n1', 'New prices', 'New prices were announced.'), mk('n2', 'Daily', 'The news today.')];
  const crN = Cd.buildCards(pgs3, { today: TODAY }); crN.pages = pgs3;
  const selNews = DS.selectByDate(crN, { kind: 'month', month: '2026-10', order: 'newest', topic: 'news' });
  ok(J(selNews.paths) === J(['summaries/n2.md']) && !selNews.topicMissed, '★ T6: "news" matches the word "news", never "New"', J(selNews));
  const selMail = DS.selectByDate(crT, { kind: 'month', month: '2026-10', order: 'newest', topic: 'AI' });
  ok(!selMail.paths.includes('summaries/p4.md') && !selMail.paths.includes('summaries/p5.md'), '"AI" never matches inside "mail" or "said", nor a lower-case "ai" (case-sensitive)', J(selMail));
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 B4 a cancel during the retry still carries what the first try spent');
{
  // the planning model (Haiku 5.5) replies with no plan (a billed, failed first try) and the answer's model is asked next; that call is cancelled
  H.fail = null;
  H.answer = (call) => (isPlan(call) && call.body.model === 'claude-haiku-5-5' ? 'no plan here, sorry' : 'Answer [source: summaries/oct-1.md].');
  const ac = new AbortController();
  // the retry (the answer model's plan, the second planner call) is cancelled: the person pressed Stop while it ran
  H.fail = (call) => (isPlan(call) && call.body.model !== 'claude-haiku-5-5' ? (ac.abort(), llm.makeAbortError()) : null);
  H.calls.length = 0;
  const err = await chat.sendMessage(D, null, 'What do my kiln notes say about wash?', { responseStyle: 'balanced', signal: ac.signal }).then(() => null, (e) => e);
  H.fail = null;
  ok(H.calls.filter(isPlan).length === 2 && !H.calls.some((c) => !isPlan(c)), 'PRECONDITION: the first try was billed, the retry was cancelled, no answer call', J(H.calls.map((c) => [isPlan(c) ? 'plan' : 'answer', c.body.model])));
  ok(err && llm.isAbortError(err), 'PRECONDITION: the send was cancelled', err && err.message);
  ok(err && err.spent && err.spent.plan && err.spent.plan.costUsd > 0, '★ B4: the cancelled error carries `spent.plan` (the billed first try)', err && J({ m: err.message, s: err.spent }));
  H.answer = (call) => (isPlan(call) ? goodPlan(call) : 'Answer [source: summaries/oct-1.md].');
}

H.close && await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
