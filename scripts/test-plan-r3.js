#!/usr/bin/env node
/**
 * test-plan-r3.js — Ask's "plan, then read", fix round R3 (owner decision
 * 2026-12-08: "code picks dates + smart planner"). A SYNTHETIC world (invented
 * names); the REAL router, sendMessage and llm.js with only the provider SDK
 * (Anthropic) or the network (Gemini) faked. No network, no spend.
 *
 *   §1 THE DATE ASK (chat-date-select.js dateAskOf): latest N, a month, a
 *      year, oldest first; the retired recent intent's near misses (and new
 *      ones) are never a date ask.
 *   §2 THE CODE'S SELECTION (selectByDate): the N newest by their own dates,
 *      supplements folded, saved chats and drafts out unless asked, an
 *      agent-written undated page never in; a month; a year.
 *   §3 THE PLAN (withDateSelection): the selection first, always; the
 *      planner's pages context; a failed planner → the selection alone.
 *   §4 THE FLOOR (floorPlan): a synthesis plan of one saved chat gets the
 *      strongest sources up to six; a fact question is never floored.
 *   §5 LIMITED THINKING (llm.js thinkingParamsFor): the planner's request
 *      carries it on a thinking model; EVERY other request is byte-identical.
 *   §6 THE PLANNING MODEL (planningModelFor): defaults, a pick, a retired pick
 *      moved forward, each default offerable and priced.
 *   §7 END TO END (the real route): planning model first, the answer's model
 *      on failure, the date selection always sent (plan == send), a failed
 *      planner on a date ask reads the selection, the record says it all.
 *   §8 THE ANSWER: completeness rule, the light-tier rule only for a light
 *      model, wiki dates out of the page text, the date list and context.
 *   §9 THE BROWSER: the Ask button prices step 1 on the planning model; the
 *      light line by tier; an answer's [[wikilink]] reads as its title.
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
const llm = await import('../src/brain/llm.js');
const config = await import('../src/brain/config.js');
const { readWikiPages } = await import('../src/brain/files.js');
const CM = await import('../src/public/next/views/chat/model.js');
const { A, AM, AP } = await loadAnswerModules();
const T = chat.__testing;

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const J = (x) => JSON.stringify(x);
const isPlan = (c) => c.system === P.PLANNER_SYSTEM;
const TODAY = '2026-12-08';

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 the date ask: careful detection');
{
  const a = (q) => DS.dateAskOf(q, TODAY);
  ok(J(a('Can you check my latest five articles? List them from the newest to the oldest.')) === J({ kind: 'latest', n: 5, order: 'newest', chats: false, drafts: false }), '★ "my latest five articles" → latest 5');
  ok(J(a('What did I write in October?')) === J({ kind: 'month', month: '2026-10', order: 'newest', chats: false, drafts: false }), '★ "what did I write in October" → the latest October on or before today');
  ok(a('What did I publish in November? Oldest first.')?.order === 'oldest' && a('What did I publish in November? Oldest first.')?.month === '2026-11', '★ "oldest first" is kept');
  ok(DS.dateAskOf('What did I write in October?', '2027-03-02')?.month === '2026-10', 'a month after today\'s month is last year\'s');
  ok(a('articles I published in September 2025')?.month === '2025-09', 'a month with its year');
  ok(a('What have I written this year?')?.kind === 'year' && a('What have I written this year?')?.year === '2026', 'this year → the year');
  ok(a('my latest article')?.n === 1 && a('the last three essays I wrote')?.n === 3 && a('show me my newest posts')?.n === 5, 'N: a singular noun 1, a count word, the default 5');
  ok(a('my latest articles and saved chats')?.chats === true && a('my latest articles, drafts included')?.drafts === true && a('my latest articles')?.chats === false, 'chats and drafts only when the question names them');
  const NEG = [
    // the retired recent intent's near misses (scripts/test-chat-recency.js RECENT_NEGATIVES, before plan-then-read)
    'What is the last chapter of the kiln book about?', 'recent advances in fermentation', 'What are the latest findings on wild koji?',
    'summarise the last page of my notes on miso', 'list the last pages of the report', 'list every brewery in my notes', 'how many articles mention koji?',
    'Which is the newest technique for brining?', 'What was new in the last version of the engine?', 'Create a new page about koji', 'What did the last speaker say?',
    'tell me more about the new article format', 'last time we talked about kilns, what did you say?', 'What is koji?', 'what are the latest trends in glass art',
    'compare the recent and the old kiln designs', 'What did Tesla report last year?', 'How many patents did IBM file last year?', 'What did the Fed report this week?',
    'Summarize the IPCC report this year', 'What does the recent paper by Smith say about zinc?', 'What was the last document Lincoln signed?',
    'what are the latest papers saying about transformers', 'Explain the last essay of Montaigne', 'Which notes today matter', 'who wrote the last report on koji',
    'What is the latest source of lithium?', 'what is the newest page table format in linux', 'In the last few pages the author argues what?',
    'what does the latest report say about brine salinity', 'How did the paper last year change the field?', 'is the recent article on koji right about temperature?',
    'show the last file system design', 'summarise my notes on recent ingest failures',
    // R3's own: a topic in a month, the run's N-questions (latest = newest THING, not the person's writing)
    'What did my notes say in October about kilns?', 'What happened in October?', 'What did Tesla publish in October?',
    'What does the latest research say about kiln glazes?', 'What are the latest Glassco models I mention in my notes?',
    "What's the newest version of Kilnware in my notes, and what changed in it?", "What's the latest research I cite on glass and jobs?",
  ];
  const fp = NEG.filter((q) => a(q) !== null);
  ok(fp.length === 0, `★ none of ${NEG.length} near misses is a date ask`, J(fp));
  ok(DS.looseDateAskOf('What does the latest research say?', TODAY)?.kind === 'latest', 'the loose reading (a planner that said "by":"date") takes a bare time word');
  ok(DS.looseDateAskOf('What is koji?', TODAY) === null, 'CONTROL: the loose reading needs a time word');
}

// ── A synthetic card world for §2–§4 ─────────────────────────────────────
const fm = (o) => '---\n' + Object.entries(o).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n---\n';
const entry = (date, kind, p) => `## [${date}] ${kind} | x\nPages created or updated:\n  - ${p}\n\n`;
function world() {
  const pages = []; let log = '# Log\n';
  const add = (p, content, date, kind = 'ingest') => { pages.push({ path: p, content }); if (date) log += entry(date, kind, p); };
  add('summaries/a-dec.md', fm({ type: 'summary' }) + '# December Essay\n\nAn article by an invented writer, December 2026.\n', '2026-12-01');
  add('summaries/b-numbers.md', fm({ type: 'summary' }) + '# Kiln Ledger\n\nThe kept figures.\n', '2026-11-16');
  add('summaries/b-numbers-key-facts-2026-12-04-0b0d.md', fm({ type: 'summary' }) + '## Key Takeaways\n- Fact supplement to [[summaries/b-numbers]]: figures stated in the November 2026 article.\n\n## Key Facts\n- Published November 2026.\n', '2026-12-04', 'mcp:compile_to_wiki');
  add('summaries/c-courier.md', fm({ type: 'summary' }) + '# Courier Notes\n\n- Published: 2026-11-15\n\nCarrying notes between shops.\n', '2026-11-15');
  add('summaries/d-window.md', fm({ type: 'summary', date: '2026-11-12', created: '2026-11-12' }) + '# Workshop Window\n\n- Published: November 2026\n\nShow the work.\n', '2026-11-12');
  add('summaries/e-furnaces.md', fm({ type: 'summary' }) + '# Three Furnaces\n\nMelt, hold, cool.\n', '2026-10-30');
  add('summaries/f-paper-2026-12-04-c3d4.md', fm({ type: 'summary' }) + '# Annealing Paper\n\n## Key Facts\n- Research article, October 2026; a design study.\n', '2026-12-04', 'mcp:compile_to_wiki');
  add('summaries/g-draft.md', fm({ type: 'summary' }) + '# Glaze Line, in-depth (DRAFT, NOT POSTED)\n\nA draft.\n', '2026-10-28');
  add('summaries/h-case.md', fm({ type: 'summary' }) + '# A Case Study\n\nEight weeks.\n', '2026-10-21');
  add('summaries/i-chat-2026-11-08-a1b2.md', fm({ type: 'summary' }) + '# A Saved Answer About Glazes\n\n- Published: 2026-11-08\n\nA saved answer naming [[summaries/a-dec]].\n', '2026-11-08', 'compile');
  add('summaries/j-old-2026-12-04-1111.md', fm({ type: 'summary' }) + '# An Old Report\n\nAbout glass.\n', '2026-12-04', 'mcp:compile_to_wiki');
  add('summaries/k-sept.md', fm({ type: 'summary' }) + '# September Piece\n\n- Published: 2026-09-30\n\nThe right context.\n', '2026-09-30');
  add('summaries/l-plans.md', fm({ type: 'summary' }) + '# Plans Ahead\n\n- Published: 2026-08-10\n\nThe calendar check is planned for a later step.\n', '2026-08-10');
  add('entities/glaze-line.md', '# Glaze Line\n\nSee [[summaries/c-courier]].\n', null);
  pages.push({ path: 'log.md', content: log });
  return pages;
}
const cr = Cd.buildCards(world(), { today: TODAY });

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 the code\'s selection');
{
  const latest = DS.selectByDate(cr, DS.dateAskOf('my latest five articles', TODAY));
  ok(J(latest.paths) === J(['summaries/a-dec.md', 'summaries/b-numbers.md', 'summaries/c-courier.md', 'summaries/d-window.md', 'summaries/e-furnaces.md']),
    '★ the five newest by their OWN dates (month-only by the day added; an ingest day for a page with none); the agent-written paper, the saved chat, the draft and the undated report out', J(latest.paths));
  ok(!latest.paths.includes('summaries/b-numbers-key-facts-2026-12-04-0b0d.md'), 'a key-facts supplement is never its own item (it follows its article)');
  const oct = DS.selectByDate(cr, DS.dateAskOf('What did I write in October?', TODAY));
  ok(J(oct.paths) === J(['summaries/e-furnaces.md', 'summaries/h-case.md', 'summaries/f-paper-2026-12-04-c3d4.md']) && oct.total === 3,
    '★ a month: every source dated in it — a month-only paper after the days, the draft out', J(oct));
  const octD = DS.selectByDate(cr, { ...DS.dateAskOf('What did I write in October?', TODAY), drafts: true });
  ok(octD.paths.includes('summaries/g-draft.md'), 'a draft only when the question names drafts');
  const nov = DS.selectByDate(cr, DS.dateAskOf('What did I publish in November? Oldest first.', TODAY));
  ok(J(nov.paths) === J(['summaries/b-numbers.md', 'summaries/c-courier.md', 'summaries/d-window.md']) && !nov.paths.includes('summaries/i-chat-2026-11-08-a1b2.md'),
    '★ November: three, the saved chat of 8 Nov never one', J(nov.paths));
  const year = DS.selectByDate(cr, DS.dateAskOf('What have I written this year?', TODAY));
  ok(year.total === 9 && !year.paths.includes('summaries/j-old-2026-12-04-1111.md'), 'a year: every source dated in it (no undated page)', J(year));
  ok(DS.selectByDate(cr, { kind: 'month', month: '2026-07', order: 'newest' }).paths.length === 0, 'an empty month selects nothing');
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 the plan: the selection first and always');
{
  const ask = DS.dateAskOf('my latest five articles', TODAY);
  const sel = DS.selectByDate(cr, ask);
  const planner = { ok: true, by: 'date', dropped: 0, capped: 0, chosen: [{ path: 'summaries/f-paper-2026-12-04-c3d4.md', why: 'planner: october paper' }, { path: 'summaries/c-courier.md', why: 'planner' }, { path: 'entities/glaze-line.md', why: 'planner' }], extraPaths: ['summaries/c-courier.md', 'summaries/k-sept.md'] };
  planner.paths = P.pathsOf(planner.chosen, cr.cards);
  const r = P.withDateSelection(planner, cr, sel, ask);
  ok(J(r.chosen.map((c) => c.path).slice(0, 5)) === J(sel.paths) && r.chosen.slice(0, 5).every((c) => c.why.startsWith('chosen by the app')), '★ the five come first, in the code\'s order, with the app\'s why');
  ok(J(r.chosen.slice(5).map((c) => c.path)) === J(['summaries/f-paper-2026-12-04-c3d4.md', 'entities/glaze-line.md']), '★ the planner\'s pages follow as context; one it also chose is not twice');
  ok(r.paths.indexOf('summaries/b-numbers-key-facts-2026-12-04-0b0d.md') === r.paths.indexOf('summaries/b-numbers.md') + 1, 'an article\'s key facts are read with it');
  ok(r.by === 'date' && J(r.dateSelected.paths) === J(sel.paths) && r.dateSelected.kind === 'latest' && r.dateSelected.n === 5, 'the plan is by date and records the selection');
  ok(J(r.extraPaths) === J(['summaries/k-sept.md']), 'an app addition the code selected is no longer an extra (it is read as a primary)');
  const alone = P.withDateSelection(null, cr, sel, ask);
  ok(alone.ok && J(alone.chosen.map((c) => c.path)) === J(sel.paths), '★ no planner reply: the selection alone');
  ok(P.withDateSelection(null, cr, { paths: [], total: 0, capped: 0 }, ask) === null, 'nothing selected and no reply: nothing (keyword retrieval answers)');
  const many = { ok: true, by: 'relevance', dropped: 0, capped: 0, chosen: Array.from({ length: 20 }, (_, i) => ({ path: i < 13 ? [...cr.cards.keys()][i] : 'entities/glaze-line.md', why: '' })) };
  ok(P.withDateSelection(many, cr, sel, ask).chosen.length <= P.PLAN_MAX_PICKS, 'never more than PLAN_MAX_PICKS in all');
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 the floor');
{
  const one = { ok: true, by: 'relevance', dropped: 0, capped: 0, chosen: [{ path: 'summaries/i-chat-2026-11-08-a1b2.md', why: '' }] };
  one.paths = P.pathsOf(one.chosen, cr.cards);
  const f = P.floorPlan(one, cr, { question: 'What themes run across my articles?' });
  const srcs = f.chosen.filter((c) => cr.cards.get(c.path).kind === 'S');
  ok(srcs.length === P.PLAN_FLOOR_SOURCES && f.floor === P.PLAN_FLOOR_SOURCES && f.chosen[0].path === one.chosen[0].path, '★ a theme plan of one saved chat gets six sources, the chat kept first', J(f.chosen));
  ok(!f.chosen.some((c) => /draft/i.test(cr.cards.get(c.path).title)), 'a draft is never a floor source');
  const gap = P.floorPlan(one, cr, { question: "What haven't I written about yet that my notes point to?" });
  ok(gap.chosen[1] && gap.chosen[1].path === 'summaries/l-plans.md', '★ a gap question: the sources that say what is planned come first', J(gap.chosen.map((c) => c.path)));
  ok(P.floorPlan(one, cr, { question: 'How many tools does the courier have?' }) === one, 'a fact question is never floored');
  ok(P.floorPlan(one, cr, { question: 'What are the latest Glassco models I mention?' }) === one, 'a "latest X" question is never floored');
  const two = { ok: true, by: 'relevance', dropped: 0, capped: 0, chosen: [{ path: 'summaries/a-dec.md', why: '' }, { path: 'summaries/c-courier.md', why: '' }] };
  ok(P.floorPlan(two, cr, { question: 'What themes run across my articles?' }) === two, 'CONTROL: a plan of two sources is left alone');
}

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 limited thinking: the planner only, byte-identical for everyone else');
{
  ok(J(llm.thinkingParamsFor('gemini', 'gemini-3.7-flash', 'limited')) === J({ thinkingConfig: { thinkingLevel: 'low' } }), '★ a thinking Gemini model: thinkingLevel low');
  ok(llm.thinkingParamsFor('gemini', 'gemini-3.5-flash-lite', 'limited') === null, 'a non-thinking model: nothing');
  ok(J(llm.thinkingParamsFor('anthropic', 'claude-haiku-5-5', 'limited')) === J({ thinking: { type: 'disabled' } }), '★ a thinking Anthropic model: no extended thinking');
  ok(llm.thinkingParamsFor('anthropic', 'claude-haiku-4-5', 'limited') === null, 'Haiku 4.5 (no thinking): nothing');
  ok(llm.thinkingParamsFor('openrouter', 'z-ai/glm-5.3-flash', 'limited') === null, 'OpenRouter: nothing (require_parameters would 404 an unsupported parameter)');
  ok(llm.thinkingParamsFor('gemini', 'gemini-3.7-flash', undefined) === null && llm.thinkingParamsFor('gemini', 'gemini-3.7-flash', 'low') === null, 'only the literal "limited" asks');
  // Gemini: the real request through the SDK, captured at fetch
  const cfgPath = path.join(H.UD, '.curator-config.json');
  const { readFileSync } = await import('node:fs');
  const before = readFileSync(cfgPath, 'utf8');
  writeFileSync(cfgPath, JSON.stringify({ geminiApiKey: 'zz-fake-gemini-key-for-tests', anthropicApiKey: 'zz-fake-anthropic-key-for-tests', activeProvider: 'anthropic' }) + '\n');
  const realFetch = globalThis.fetch;
  const bodies = [];
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('generativelanguage.googleapis.com')) {
      bodies.push(init.body);
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"open":[]}' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 3 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return realFetch(url, init);
  };
  try {
    await llm.generateText('S', 'U', 100, 'json', null, { provider: 'gemini', model: 'gemini-3.7-flash' });
    await llm.generateText('S', 'U', 100, 'json', null, { provider: 'gemini', model: 'gemini-3.7-flash', thinking: 'limited' });
    await llm.generateText('S', 'U', 100, 'json', null, { provider: 'gemini', model: 'gemini-3.5-flash-lite', thinking: 'limited' });
  } finally { globalThis.fetch = realFetch; writeFileSync(cfgPath, before); }
  const PIN = '{"generationConfig":{"maxOutputTokens":100,"responseMimeType":"application/json"},"safetySettings":[],"systemInstruction":{"role":"system","parts":[{"text":"S"}]},"contents":[{"role":"user","parts":[{"text":"U"}]}]}';
  ok(bodies[0] === PIN, '★ a caller that does not ask: the Gemini request byte-identical to the shape before R3', bodies[0]);
  ok(JSON.parse(bodies[1]).generationConfig.thinkingConfig?.thinkingLevel === 'low' && bodies[1] !== PIN, '★ the planner\'s request carries thinkingLevel low', bodies[1]);
  ok(bodies[2] === PIN.replace('"gemini-3.7-flash"', ''), 'a non-thinking model asked to limit: its request unchanged', bodies[2]);
  // Anthropic, through the harness's SDK seam
  H.calls.length = 0;
  H.answer = 'ok';
  await llm.generateText('S', 'U', 100, 'text', null, { provider: 'anthropic', model: 'claude-haiku-5-5' });
  await llm.generateText('S', 'U', 100, 'json', null, { provider: 'anthropic', model: 'claude-haiku-5-5', thinking: 'limited' });
  await llm.generateText('S', 'U', 100, 'json', null, { provider: 'anthropic', model: 'claude-haiku-4-5', thinking: 'limited' });
  const APIN = '{"model":"claude-haiku-5-5","max_tokens":100,"system":"S","messages":[{"role":"user","content":"U"}]}';
  ok(J(H.calls[0].body) === APIN, '★ a caller that does not ask: the Anthropic request byte-identical', J(H.calls[0].body));
  ok(J(H.calls[1].body) === APIN.replace('}]}', '}],"thinking":{"type":"disabled"}}'), '★ the planner\'s request: no extended thinking', J(H.calls[1].body));
  ok(!('thinking' in H.calls[2].body), 'Haiku 4.5 asked to limit: unchanged', J(H.calls[2].body));
}

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 the planning model');
{
  for (const [p, id] of Object.entries(llm.PLANNING_DEFAULTS)) {
    ok(llm.isOfferableModel(p, id) && !Object.hasOwn(llm.RETIRED_MODELS, id), `★ ${p}'s planning default ${id} is offerable and not retired`);
    const price = llm.getModelPrice(id);
    ok(price && Number.isFinite(price.input) && Number.isFinite(price.output), `${p}'s planning default is priced from the registry`);
  }
  ok(J(llm.planningModelFor('gemini', null)) === J({ provider: 'gemini', model: 'gemini-3.7-flash', source: 'default' }), 'Gemini: Flash 3.7 by default');
  ok(llm.planningModelFor('gemini', 'gemini-3.5-flash').model === 'gemini-3.5-flash' && llm.planningModelFor('gemini', 'gemini-3.5-flash').source === 'picked', 'a pick of Flash 3.5 (non-Lite) is honoured');
  ok(llm.planningModelFor('openrouter', 'z-ai/glm-5.3-flash').model === 'z-ai/glm-5.3-flash', 'a pick of GLM 5.3 on OpenRouter is honoured');
  ok(J(llm.planningModelFor('gemini', 'gemini-2.5-flash')) === J({ provider: 'gemini', model: 'gemini-3.5-flash-lite', source: 'moved' }), '★ a retired pick moves FORWARD to its successor');
  ok(llm.planningModelFor('gemini', 'not-a-model').source === 'default', 'an unknown pick: the default');
  ok(llm.planningModelFor('nope', null) === null, 'an unknown provider: none (the answer model plans)');
  ok(llm.isLightAnswerModel('gemini-3.5-flash-lite') && !llm.isLightAnswerModel('gemini-3.7-flash') && !llm.isLightAnswerModel('claude-sonnet-5-5'), '★ the light tier: Flash Lite in, the stronger models out');
  // the pick is stored per provider and cleared back to the default
  config.setPlanningModelPick('anthropic', 'claude-sonnet-5-5');
  ok(llm.planningModelFor('anthropic').model === 'claude-sonnet-5-5', 'a stored pick is read');
  config.setPlanningModelPick('anthropic', null);
  ok(llm.planningModelFor('anthropic').model === 'claude-haiku-5-5' && !('planningModels' in JSON.parse((await import('node:fs')).readFileSync(path.join(H.UD, '.curator-config.json'), 'utf8'))), 'cleared: the default, and no key left in the file');
  const r = await H.post('/config/api-keys/planning-model', { provider: 'anthropic', model: 'not-a-model' });
  ok(r.status === 400 && !r.text.includes('not-a-model'), 'the route refuses an unknown id without echoing it', r.text);
  const g = await H.get('/config/api-keys');
  ok(g.json && g.json.planning && g.json.planning.anthropic && g.json.planning.anthropic.model === 'claude-haiku-5-5' && g.json.planning.gemini === null && J(g.json.lightModels) === J(llm.LIGHT_ANSWER_MODELS),
    'GET api-keys: the planning model of each keyed provider, the light tier', J(g.json && { planning: g.json.planning, light: g.json.lightModels }));
}

// ── §7 ───────────────────────────────────────────────────────────────────
section('§7 end to end');
const D = 'r3lab';
{
  const W = path.join(H.DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(W, f), { recursive: true });
  mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: R3 Lab\n');
  writeFileSync(path.join(W, 'index.md'), '# R3 Lab\n');
  const big = 'filler words about glass and kilns. '.repeat(120);
  for (const p of world()) {
    if (p.path === 'log.md') { writeFileSync(path.join(W, 'log.md'), p.content); continue; }
    writeFileSync(path.join(W, p.path), p.content + '\n' + big + '\n');
  }
  for (let i = 0; i < 60; i++) writeFileSync(path.join(W, 'concepts', `c-${i}.md`), `# Concept ${i}\n\n${big}\n`);
}
const pages = await pagesOf(readWikiPages, D);
ok(P.needsPlanning(pages), 'PRECONDITION: r3lab is past the answer\'s budget');
const SEL5 = ['summaries/a-dec.md', 'summaries/b-numbers.md', 'summaries/c-courier.md', 'summaries/d-window.md', 'summaries/e-furnaces.md'];
const idOf = (prompt, title) => { const m = new RegExp(`^\\[(\\d+)\\] (?:S|chat|E|C) · ${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?: · |$)`, 'm').exec(prompt); return m ? Number(m[1]) : null; };
{
  // the planner (wrongly) picks the October paper and the case study as "the latest"
  H.answer = (call) => (isPlan(call) ? J({ open: ['Annealing Paper', 'A Case Study'].map((t) => ({ id: idOf(call.prompt, t), why: 'planner pick' })), by: 'date' }) : 'Newest first: December Essay [source: summaries/a-dec.md].');
  H.fail = null;
  H.calls.length = 0;
  const s = await H.sse(D, { message: 'Can you check my latest five articles?' });
  const plans = H.calls.filter(isPlan);
  ok(s.status === 200 && plans.length === 1 && H.calls.length === 2, '★ two calls: the planning model, then the answer', J(H.calls.map((c) => c.body.model)));
  ok(plans[0].body.model === 'claude-haiku-5-5' && J(plans[0].body.thinking) === J({ type: 'disabled' }), '★ step 1 on the PLANNING model with no extended thinking', J(plans[0].body));
  const ans = H.calls.find((c) => !isPlan(c));
  ok(ans.body.model === 'claude-haiku-4-5' && !('thinking' in ans.body), '★ the answer on the person\'s model, its request unchanged', J({ m: ans.body.model }));
  const files = parsePrompt(ans.prompt).files;
  ok(J(files.slice(0, 6)) === J([SEL5[0], SEL5[1], 'summaries/b-numbers-key-facts-2026-12-04-0b0d.md', ...SEL5.slice(2)]), '★ the code\'s five (with key facts) are read first, whatever the planner chose', J(files));
  const done = s.frames.find((f) => f.type === 'done') || {};
  const pl = done.read && done.read.plan;
  ok(pl && pl.how === 'planner' && pl.planner === 'planning' && pl.thinking === 'limited' && J(pl.dateSelected?.paths) === J(SEL5), '★ the record: the planning model planned, thinking limited, the code\'s selection', J(pl));
  ok(J(done.readPaths || []) === J(files) || J((done.read && done.read.readPaths) || files) === J(files), 'plan == send: the read list is what the prompt carried');
  ok(ans.prompt.includes('The app chose the 5 newest sources by their own dates') && ans.prompt.includes(chat.DATE_CONTEXT_HEADER) && /Other pages opened for context only[^\n]*"Annealing Paper"/.test(ans.prompt),
    '★ the answer is told the code\'s list and that the planner\'s pages are context only');
  ok(!/^date: 2026-11-12$/m.test(ans.prompt) && !/^created: 2026-11-12$/m.test(ans.prompt) && ans.prompt.includes('[Date: November 2026 (month only) — stated by the source; give the month only — the day is not recorded]'),
    '★ the month-only page: no wiki date in its text, its month said as a month');
}
{
  // the planning model fails; the answer's model plans
  H.fail = (c) => (isPlan(c) && c.body.model === 'claude-haiku-5-5' ? Object.assign(new Error('zz-planning-down'), { status: 400 }) : null);
  H.calls.length = 0;
  const s = await H.sse(D, { message: 'What themes run across my writing?' });
  const plans = H.calls.filter(isPlan);
  ok(plans.length === 2 && plans[1].body.model === 'claude-haiku-4-5' && !('thinking' in plans[1].body), '★ the planning model failed: the answer\'s model plans, as before R3', J(plans.map((c) => c.body.model)));
  const pl = (s.frames.find((f) => f.type === 'done') || {}).read.plan;
  ok(pl.planner === 'answer' && pl.firstTry && pl.firstTry.asked === 'claude-haiku-5-5' && pl.firstTry.failed === 'provider', '★ the record says which model planned and why the planning model did not', J(pl));
  ok(AM.chooserSentence(AM.planOf({ read: { plan: pl } }), (id) => (id === 'claude-haiku-5-5' ? 'Haiku 5.5' : 'Haiku 4.5')) === 'Pages chosen by Haiku 4.5, the answer’s model. Haiku 5.5, the planning model, was asked first (the AI call failed).',
    'the drawer says it in words');
  H.fail = null;
}
{
  // every planner fails on a date ask: the code's selection is read alone
  H.fail = (c) => (isPlan(c) ? Object.assign(new Error('zz-down'), { status: 400 }) : null);
  H.calls.length = 0;
  const s = await H.sse(D, { message: 'What did I write in October?' });
  const ans = H.calls.find((c) => !isPlan(c));
  const pl = (s.frames.find((f) => f.type === 'done') || {}).read.plan;
  ok(pl.how === 'date' && pl.failed === 'provider' && J(pl.chosen.map((c) => c.path)) === J(['summaries/e-furnaces.md', 'summaries/h-case.md', 'summaries/f-paper-2026-12-04-c3d4.md']), '★ how "date": the code\'s October set, said with the failure', J(pl));
  ok(J(parsePrompt(ans.prompt).files) === J(['summaries/e-furnaces.md', 'summaries/h-case.md', 'summaries/f-paper-2026-12-04-c3d4.md']), '★ plan == send: exactly the selection was read');
  const hc = AM.howChosenModel({ message: { read: { ...((s.frames.find((f) => f.type === 'done') || {}).read) } } });
  ok(hc && hc.how === 'date' && /The app chose every source dated October 2026 by their own dates \(3\)/.test(hc.sentence), 'the drawer: chosen by date, and why', J(hc));
  const pn = AP.planNoticeHtml({ read: (s.frames.find((f) => f.type === 'done') || {}).read });
  ok(pn.includes('Pages were chosen by date') && pn.includes('(the AI call failed)') && pn.includes('data-never-pro'), '★ under the answer, in both modes: chosen by date, and that the AI part failed', pn);
  H.fail = null;
}

// ── §8 ───────────────────────────────────────────────────────────────────
section('§8 the answer');
{
  ok(chat.PLANNED_ANSWER_RULES.includes('Include every figure, date and name from these pages that answers the question') && chat.PLANNED_ANSWER_RULES.includes('Article 9 is not in your notes'), '★ the completeness rule');
  const plan = { origin: 'planner', paths: ['summaries/a-dec.md'], chosen: [{ path: 'summaries/a-dec.md', why: '' }], by: 'relevance', cards: cr.cards, cardsTotal: cr.total, today: TODAY };
  const pg = world();
  const heavy = T.buildPlannedPrompt('d', pg, [], 'q', 'balanced', null, {}, [], plan);
  const light = T.buildPlannedPrompt('d', pg, [], 'q', 'balanced', null, {}, [], { ...plan, lightAnswer: true });
  ok(!heavy.includes(chat.LIGHT_ANSWER_RULE) && light.includes(chat.LIGHT_ANSWER_RULE) && light.replace('\n' + chat.LIGHT_ANSWER_RULE, '') === heavy, '★ the accuracy-before-detail rule only for a light answer model, and nothing else changes');
  ok(chat.withoutWikiDates('---\ntype: summary\ndate: 2026-11-12\ncreated: 2026-11-12\npublished: 2026-11-08\n---\n# T\n') === '---\ntype: summary\npublished: 2026-11-08\n---\n# T\n', 'wiki dates out of the frontmatter, a published date kept');
  ok(chat.withoutWikiDates('# No frontmatter\ndate: 1 May\n') === '# No frontmatter\ndate: 1 May\n', 'a page with no frontmatter is untouched');
  const ask = DS.dateAskOf('What did I write in July?', TODAY);
  const none = P.withDateSelection({ ok: true, by: 'date', chosen: [{ path: 'summaries/k-sept.md', why: '' }], dropped: 0, capped: 0 }, cr, DS.selectByDate(cr, ask), ask);
  const pr = T.buildPlannedPrompt('d', pg, [], 'What did I write in July?', 'balanced', null, {}, [], { ...plan, ...none, cards: cr.cards });
  ok(pr.includes("The app found no source of the person's own dated July 2026: say so plainly"), '★ an empty month: the answer is told to say so', pr.slice(pr.indexOf('- The app')));
  // pre-release (2026-12-08, found by e2e-constellation 8d): a "latest N" ask whose brain has no source with a date
  // of its own or an ingest day said "dated undefined" — the line had a period only for a month or a year
  const latest = DS.dateAskOf('Can you check my latest five articles?', TODAY);
  const noneL = P.withDateSelection({ ok: true, by: 'date', chosen: [{ path: 'summaries/k-sept.md', why: '' }], dropped: 0, capped: 0 }, cr, { paths: [], total: 0, capped: 0 }, latest);
  const prL = T.buildPlannedPrompt('d', pg, [], 'Can you check my latest five articles?', 'balanced', null, {}, [], { ...plan, ...noneL, cards: cr.cards });
  ok(latest && latest.kind === 'latest' && prL.includes("The app found no source of the person's own with a date (its own, the day it was ingested, or the day its page was created): say so plainly") && !/undefined/.test(prL),
    '★ an empty "latest N" selection: the answer is told to say so in words (never "dated undefined")', prL.slice(prL.indexOf('- The app'), prL.indexOf('- The app') + 160));
}

// ── §9 ───────────────────────────────────────────────────────────────────
section('§9 the browser');
{
  const entry = { id: 'gemini-3.5-flash-lite', input: 0.3, output: 2.5 };
  const price = (u) => (u.inputTokens * 0.3 + u.outputTokens * 2.5) / 1e6;
  const planPrice = (u) => (u.inputTokens * 0.75 + u.outputTokens * 3.75) / 1e6;
  const one = CM.twoStepAnswerRange(entry, price, { planned: true, provider: 'gemini' });
  const two = CM.twoStepAnswerRange(entry, price, { planned: true, provider: 'gemini', planEntry: { id: 'gemini-3.7-flash' }, planPrice });
  const a = CM.typicalAnswerRange(entry, price);
  const want = a.high + planPrice(CM.TYPICAL_PLAN_RANGE.high);
  ok(Math.abs(two.high - want) < 1e-12 && two.high > one.high, '★ the Ask button prices step 1 on the PLANNING model', J({ one, two, want }));
  ok(CM.TYPICAL_PLAN_RANGE.high.outputTokens === 2500, 'the limited planner\'s output, high end: 2,500 (stated)');
  ok(J(CM.twoStepAnswerRange(entry, price, { planned: false, planPrice })) === J(a), 'one call: the planning model plays no part');
  ok(CM.twoStepAnswerRange({ ...entry, free: true }, price, { planned: true, planEntry: { free: true }, planPrice }) === 'free', 'both free: free');
  // the light line by tier
  const light = ['gemini-3.5-flash-lite'];
  ok(AP.lightLineHtml({ role: 'assistant', model: 'gemini-3.5-flash-lite', content: 'x' }, light).includes(AP.LIGHT_LINE) && AP.LIGHT_LINE === 'A stronger model answers more accurately — choose one for Ask', '★ the light line under a light model\'s answer');
  ok(AP.lightLineHtml({ role: 'assistant', model: 'gemini-3.7-flash', content: 'x' }, light) === '', '★ never under a stronger model');
  ok(AP.lightLineHtml({ role: 'assistant', model: 'gemini-3.5-flash-lite', failed: true }, light) === '' && AP.lightLineHtml({ role: 'assistant' }, light) === '', 'never under a failed answer or one with no model');
  ok(/data-never-pro/.test(AP.lightLineHtml({ model: 'gemini-3.5-flash-lite' }, light)), 'the same in Simple and Pro');
  ok(/kit-notice-info/.test(AP.lightLineHtml({ model: 'gemini-3.5-flash-lite' }, light)) && !/kit-notice-(?:attention|error)/.test(AP.lightLineHtml({ model: 'gemini-3.5-flash-lite' }, light)), '★ an INFO note (kit notice, tone info), never amber');
  ok(llm.isLightAnswerModel(llm.getDefaultModel('gemini')) && !Object.hasOwn(llm.PLANNING_DEFAULTS, 'x'), 'the Gemini default answer model is in the light tier (the note shows for it)');
  // an answer's [[wikilink]] reads as its title
  const r = A.renderAnswer('See [[the-kiln]], [[glaze-line|the line]] and [[cooling-state]] [source: entities/the-kiln.md].', { titles: { 'entities/the-kiln.md': 'The Kiln' } });
  ok(r.html.includes('See The Kiln, the line and cooling state') && !r.html.includes('[[') && !r.html.includes('chat-wikilink'), '★ an answer\'s wikilinks read as titles (else their words), never as [[…]]', r.html);
  const { renderMarkdown } = await import('../src/public/next/shared/markdown.js').catch(() => ({ renderMarkdown: null }));
  if (renderMarkdown) ok(renderMarkdown('[[the-kiln]]').includes('chat-wikilink'), 'CONTROL: the wiki reader (no hook) is unchanged');
}

H.close && await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
