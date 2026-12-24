// model-choice.js — the ONE list of models behind Settings, Ask and Add (v4.24.0).
//
// Two jobs: BUILDING the wiki and ANSWERING in Ask. For each: which model is used,
// one price ("up to 5 ¢" for one article or one answer), two or three good choices,
// and "more" for people who like to experiment. Every check happens here, in the
// backend; the screen only draws.
//
//   · A quality word stands only where The Curator's own test compared models
//     (model-results.json), and only while the tested version is what answers.
//   · Ask may use a model nobody tested: a weak answer costs one answer and is seen.
//     Building may not: broken pages stay. `canBuild` is llm.js isBuildLaneModel.
//   · Hidden models (free, a host that keeps text, too small, ending, failed, a twin
//     of a model one has directly) are found only by their name, with the reason.
//     The one in use stays and its line says why.
//   · The price is the HIGH end of the app's own estimate, the page-choosing step
//     included, worked out by the same code as the price on the button.
//
// Reads only: no write, no AI call, no request.

import * as llm from './llm.js';
import { currentResult, buildFailure, roundOf, resultsOfRound } from './model-results.js';
import { APP_CONTEXT_FLOOR_BUILD_TOKENS } from './openrouter-eligibility.js';
import { typicalAnswerRange } from '../public/next/views/chat/model.js';
import { answerCostUsd } from '../public/next/shared/answer-price.js';
import { centsUp, moneyWords } from '../public/next/shared/format-usd.js';
import { getApiKeys, getSelectedModel, getActiveProvider } from './config.js';

export const PROVIDERS = Object.freeze(['gemini', 'anthropic', 'openrouter']);
const COMPANY = Object.freeze({ gemini: 'Google', anthropic: 'Anthropic', openrouter: 'OpenRouter' });
const MAKERS = Object.freeze({ 'z-ai': 'Z.ai', upstage: 'Upstage', moonshotai: 'Moonshot', 'ibm-granite': 'IBM', qwen: 'Alibaba', google: 'Google', anthropic: 'Anthropic', openai: 'OpenAI', deepseek: 'DeepSeek', mistralai: 'Mistral', minimax: 'MiniMax', 'x-ai': 'xAI', 'meta-llama': 'Meta' });
const DAY = 86_400_000;
/** A rise is said on the model's own line from 14 days before until 14 days after; in the list always, once it is known. */
export const RISE_LINE_DAYS = 14;
const YEAR_DAYS = 365;
/** What one run of the nine-run test can send and get back at most, for the "Test · up to" price (the room of a plan: ingest.js MULTI_PHASE_OUTLINE_TOKENS). */
export const TEST_RUN = Object.freeze({ runs: 9, inputTokens: 85_000, outputTokens: 24_576 });

/**
 * The good choices, in the order they are tried. Only the connected, offered and fitting ones
 * are shown, at most three; the cheapest of them is always among them.
 */
const GOOD = Object.freeze({
  ask: ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.5-flash-lite', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'z-ai/glm-5.3-flash', 'upstage/solar-pro4'],
  build: ['claude-haiku-5-5', 'gemini-3.5-flash-lite', 'upstage/solar-pro4', 'z-ai/glm-5.3-flash'],
});

export { centsUp, moneyWords };
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function dayWords(iso, nowMs = Date.now()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return '';
  const far = Math.abs(Date.parse(m[0] + 'T00:00:00Z') - nowMs) > 300 * DAY;
  return Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1] + (far ? ' ' + m[1] : '');
}

/** { label, maker, via }: "Z.ai: GLM 5.3 Flash" is the name GLM 5.3 Flash by Z.ai, through OpenRouter. */
export function nameOf(provider, entry) {
  const id = entry && entry.id ? String(entry.id) : '';
  let label = (entry && entry.label) || id;
  if (provider !== 'openrouter') return { label, maker: COMPANY[provider] || provider, via: '' };
  const vendor = id.replace(/^~/, '').split('/')[0];
  let maker = Object.hasOwn(MAKERS, vendor) ? MAKERS[vendor] : '';
  const cut = label.indexOf(': ');
  if (cut > 0 && cut < 40) { maker = maker || label.slice(0, cut); label = label.slice(cut + 2); }
  return { label, maker: maker || vendor, via: 'OpenRouter' };
}
const makerWords = (n) => n.maker + (n.via ? ', through ' + n.via : '');

/** The same model on the person's own Google or Anthropic key? OpenRouter writes 5.5 where the maker writes 5-5. */
function twinOf(id, direct) {
  const bare = id.replace(/^~?(google|anthropic)\//, '');
  if (bare === id) return null;
  const norm = (x) => x.replace(/\./g, '-');
  return direct.find((d) => norm(d.entry.id) === norm(bare)) || null;
}

/**
 * Why a model is not in the list, or null when it fits. ONE reason, the first that counts.
 * @param {object} row  { provider, entry }
 * @param {'ask'|'build'} job
 * @param {{direct: Array, nowMs: number}} ctx  direct = the offers on the person's own Google/Anthropic keys
 */
export function hiddenReason(row, job, ctx) {
  const { provider, entry } = row;
  const id = entry.id;
  const f = provider === 'openrouter' ? llm.openRouterFacts(id) : null;
  if (entry.free === true) return 'free: its host may use your text to train, and OpenRouter allows 50 questions a day';
  const failed = buildFailure(id, f && f.version);
  const res = currentResult(id, f && f.version);
  // Plans it cannot write say nothing about answers: a model that answered our questions stays for Ask.
  if (failed && !(job === 'ask' && res.ask && !res.ask.failed)) return failed;
  if (provider !== 'openrouter') {
    // Google answers an old name with a newer model: the newer one is the honest line.
    const r = /now answers with (.+?)(;|$)/.exec(res.why || '');
    return r ? `Google now answers with ${r[1]}` : null;
  }
  if (!f) return 'not checked yet: OpenRouter’s list is being read';
  if (/:[a-z]/i.test(id)) return 'a second copy of another model in this list';
  if (f.textOnly === false) return 'writes more than text';
  if (f.endsOn) return `OpenRouter ends it on ${dayWords(f.endsOn, ctx.nowMs)}`;
  if (isNum(f.createdUnixSec) && ctx.nowMs - f.createdUnixSec * 1000 > YEAR_DAYS * DAY) return 'older than a year';
  if (f.noStorage === false) return 'no host that can do the work promises not to keep your text';
  if (f.noStorage === null || f.noStorage === undefined) return 'it could not be checked whether its hosts keep your text';
  const twin = twinOf(id, ctx.direct || []);
  if (twin) return `you have it directly with your ${COMPANY[twin.provider]} key`;
  if (job === 'build') {
    if (!(f.context >= APP_CONTEXT_FLOOR_BUILD_TOKENS)) return 'too little room for the list of a whole wiki';
    if (f.tiered === true) return 'its price changes with the length of a text, so an article cannot be priced';
  }
  return null;
}

const RULE_WORDS = Object.freeze({
  json_mode: 'gives no structured answers', knowable_price: 'its price is not known before the call', not_moving_alias: 'a name that moves from model to model',
  not_batch_only: 'answers only hours later', output_ceiling: 'too little room for an answer', context_window: 'too little room for a question with its pages',
  not_expiring: 'OpenRouter ends it soon', text_output: 'writes no text',
});

const ruleWords = (rule) => (Object.hasOwn(RULE_WORDS, rule) ? RULE_WORDS[rule] : 'it did not pass our checks');

// ── Prices ───────────────────────────────────────────────────────────────────

/** The entry as it is priced at a moment: the server knows every date (resolveModelPrice). */
function entryAt(entry, atMs) {
  const p = llm.resolveModelPrice(entry.id, atMs);
  return { id: entry.id, thinks: entry.thinks, free: entry.free, cacheReadMultiplier: entry.cacheReadMultiplier,
    priceTierThresholdTokens: entry.priceTierThresholdTokens, priceAbove: entry.priceAbove, input: p ? p.input : null, output: p ? p.output : null };
}
function planEntry(provider) {
  const p = llm.planningModelFor(provider);
  return p ? llm.listOfferableModels(provider).find((e) => e.id === p.model) || null : null;
}
/** The highest end of one answer, the page choice included when this wiki needs it. */
export function answerUsd(provider, entry, { planned, atMs, priceOf = null }) {
  const at = (e) => { const x = entryAt(e, atMs); const q = priceOf && priceOf(e.id); return q ? { ...x, input: q.input, output: q.output } : x; };
  const own = at(entry);
  const plan = planned ? planEntry(provider) : null;
  const planAt = plan ? at(plan) : null;
  const r = typicalAnswerRange(own, (u) => answerCostUsd(own, provider, u), { planned: planned === true, provider,
    ...(planAt ? { planEntry: planAt, planPrice: (u) => answerCostUsd(planAt, provider, u) } : {}) });
  return r && typeof r === 'object' ? r.high : null;
}

/**
 * A price that rises, for one row: { onIso, done, usd, wasUsd, text } | null. For Ask the model
 * that chooses the pages counts too: Flash Lite 3.5 rises because Flash 3.7 does.
 */
function riseOf(row, job, ctx) {
  const { provider, entry } = row;
  const plan = job === 'ask' && ctx.planned ? planEntry(provider) : null;
  const own = llm.priceChangeOf(entry.id, ctx.nowMs);
  const change = own || (plan ? llm.priceChangeOf(plan.id, ctx.nowMs) : null);
  if (!change) return null;
  const day = Date.parse(change.onIso + 'T00:00:00Z');
  const price = (atMs, priceOf = null) => (job === 'ask' ? answerUsd(provider, entry, { planned: ctx.planned, atMs, priceOf }) : ctx.article(entry.id, atMs));
  let was; let next;
  if (!change.done) { was = price(ctx.nowMs); next = price(day + DAY); }
  else {
    next = price(ctx.nowMs);
    // A promotion's own old price is known by date; a raise that was seen is priced with the kept figure.
    const old = (id) => { const c = llm.priceChangeOf(id, ctx.nowMs); return c && c.done ? c.before : null; };
    was = job === 'ask' ? price(ctx.nowMs, old) : (isNum(next) && change.after.input > 0 ? next * Math.max(change.before.input / change.after.input, change.before.output / change.after.output) : null);
  }
  if (!isNum(was) || !isNum(next) || centsUp(next) <= centsUp(was)) return null;
  const company = provider === 'openrouter' ? 'OpenRouter' : COMPANY[provider];
  const twice = own && Math.abs(change.after.input / change.before.input - 2) < 0.05 && Math.abs(change.after.output / change.before.output - 2) < 0.05;
  const on = dayWords(change.onIso, ctx.nowMs);
  const text = change.done
    ? `Since ${on} ${company} charges ${twice ? 'double' : 'more'}: up to ${moneyWords(next)}, it was ${moneyWords(was)}`
    : own ? `${company} ${twice ? 'doubles' : 'raises'} its price on ${on}: up to ${moneyWords(next)}` : `From ${on} up to ${moneyWords(next)}`;
  return { onIso: change.onIso, done: change.done, near: Math.abs(day - ctx.nowMs) <= RISE_LINE_DAYS * DAY, usd: next, wasUsd: was, text };
}

// ── The list ─────────────────────────────────────────────────────────────────

/** The offers of every connected key. */
function connectedRows() {
  const k = getApiKeys();
  const has = { gemini: k.geminiApiKey, anthropic: k.anthropicApiKey, openrouter: k.openrouterApiKey };
  const rows = [];
  for (const provider of PROVIDERS) if (has[provider]) for (const entry of llm.listOfferableModels(provider)) rows.push({ provider, entry });
  return rows;
}

function rowWire(row, job, ctx) {
  const { provider, entry } = row;
  const f = provider === 'openrouter' ? llm.openRouterFacts(entry.id) : null;
  const res = currentResult(entry.id, f && f.version);
  const n = nameOf(provider, entry);
  const canBuild = llm.isBuildLaneModel(provider, entry.id);
  const usd = job === 'ask' ? answerUsd(provider, entry, { planned: ctx.planned, atMs: ctx.nowMs }) : ctx.article(entry.id, ctx.nowMs);
  const tested = job === 'ask' ? !!(res.ask && !res.ask.failed) : canBuild;
  const p = entryAt(entry, ctx.nowMs);
  const testUsd = job === 'build' && !canBuild && isNum(p.input) && isNum(p.output)
    ? TEST_RUN.runs * (TEST_RUN.inputTokens * p.input + TEST_RUN.outputTokens * p.output) / 1e6 : null;
  const passed = job === 'build' && res.build && res.build.passed && !compares(res.build.round); // a pass in a test everybody passes: no figure beside those of a harder one
  const facts = !passed && job === 'build' && res.build && isNum(res.build.facts) ? { facts: res.build.facts, seconds: res.build.seconds || null } : null;
  const round = (job === 'build' ? res.build && res.build.round : res.ask && res.ask.round) || null;
  const notes = [];
  if (job === 'ask') {
    if (res.ask && isNum(res.ask.lacked)) notes.push(`in our test ${res.ask.lacked} of ${res.ask.questions} answers lacked one figure`);
    else if (res.ask && isNum(res.ask.right)) notes.push(`in our ${compares(res.ask.round) ? '' : 'short '}test ${res.ask.right} of ${res.ask.questions} answers were right`);
    else if (!res.ask) notes.push(res.why || 'answers not compared yet');
  } else {
    const mine = ownTest(row, f, ctx.nowMs);
    if (!facts) notes.push(mine || (passed ? `passed our short test of ${dayWords((roundOf(res.build.round) || {}).date, ctx.nowMs)}` : '') || res.why || (canBuild ? 'facts not counted yet' : 'not tested for building'));
  }
  return {
    provider, id: entry.id, ...n, by: makerWords(n),
    state: tested ? (job === 'build' ? 'can-build' : 'tested') : 'not-tested',
    testedBy: job === 'build' ? llm.measurementProvenance(provider, entry.id) : (tested ? 'curator' : null),
    word: job === 'ask' && res.ask && res.ask.word ? res.ask.word : '',
    round, ...(facts ? facts : {}), ...(job === 'ask' && res.ask && isNum(res.ask.right) ? { right: res.ask.right, seconds: res.ask.seconds || null } : {}), note: notes.join(' · '),
    usd: isNum(usd) ? usd : null, price: isNum(usd) ? 'up to ' + moneyWords(usd) : (entry.free === true ? 'free' : 'price not published'),
    rise: riseOf(row, job, ctx), ...(testUsd !== null ? { testUsd, testPrice: 'up to ' + moneyWords(testUsd) } : {}),
  };
}

/** The person's own test of a model, in one clause, or ''. They paid for it: it is said, passed or not. */
function ownTest(row, facts, nowMs) {
  if (row.provider !== 'openrouter') return '';
  const rec = llm.getLocalQualification(row.entry.id);
  if (!rec || typeof rec.measuredAt !== 'string') return '';
  const on = `your test of ${dayWords(rec.measuredAt, nowMs)}${typeof rec.domain === 'string' && rec.domain ? ` on “${rec.domain}”` : ''}`;
  const n = isNum(rec.runsCompleted) ? rec.runsCompleted : 0;
  if (llm.isPassingRecord(rec)) {
    const old = rec.version && facts && facts.version && rec.version !== facts.version;
    return old ? `the maker changed this model after ${on}` : `${on}: all ${n} replies can be used`;
  }
  const c = rec.counts || {};
  const bad = Math.max(0, n - (c.raw || 0) - (c.repaired || 0));
  return bad ? `${on}: ${bad} of ${n} replies could not be used` : `${on} did not finish`;
}

const byPrice = (a, b) => (a.usd === null ? Infinity : a.usd) - (b.usd === null ? Infinity : b.usd) || a.label.localeCompare(b.label);

/** Did this round tell models apart? One that everybody passes gives no word and no order. */
function compares(round) { const r = roundOf(round); return !!r && r.compares !== false; }

/** The rows one round compared with each other, newest round first; a round of one compares nothing. */
function comparedRows(rows, value) {
  const by = new Map();
  for (const r of rows) if (r.round && compares(r.round) && isNum(value(r))) { if (!by.has(r.round)) by.set(r.round, []); by.get(r.round).push(r); }
  const day = (id) => { const x = roundOf(id); return (x && x.date) || ''; };
  return [...by].filter(([, l]) => l.length >= 2).sort((a, b) => (day(a[0]) < day(b[0]) ? 1 : -1)).map(([, l]) => l)[0] || [];
}

/**
 * Two or three good choices, with their word. Where a round compared models on the same articles or
 * questions, it decides: the best, the fastest and the cheapest of those that are not far behind it.
 * Measured against EVERY model of the round, also those this person has no key for: with a Google key
 * alone, 39 of 100 facts is not "the most".
 * Without one, the standing order (GOOD), and no word but the calculated "Cheapest".
 */
function goodChoices(rows, job) {
  const usable = rows.filter((r) => r.usd !== null && (job === 'ask' || r.state === 'can-build'));
  const value = (r) => (job === 'build' ? r.facts : r.right);
  const compared = comparedRows(usable, value);
  if (compared.length) {
    const all = resultsOfRound(compared[0].round, job).filter((x) => isNum(job === 'build' ? x.facts : x.right));
    const top = Math.max(...all.map((x) => (job === 'build' ? x.facts : x.right)));
    const share = job === 'build' ? 0.4 : 0.8;
    const best = compared.find((r) => value(r) >= top) || null;
    const near = compared.filter((r) => value(r) >= top * share);
    const quickest = Math.min(...all.filter((x) => (job === 'build' ? x.facts : x.right) >= top * share && isNum(x.seconds)).map((x) => x.seconds));
    const timed = near.filter((r) => isNum(r.seconds));
    const fast = timed.find((r) => r.seconds <= quickest) || null;
    const cheap = near.length > 1 ? near.slice().sort(byPrice)[0] : null;
    const out = [];
    for (const [r, word] of [[best, job === 'build' ? 'Keeps the most facts' : 'Most right answers'], [fast, 'Fastest'], [cheap, 'Cheapest']]) if (r && !out.some((x) => x.id === r.id)) out.push({ ...r, word });
    // One model may be two of these: the next best fills the place, without a word.
    for (const r of near.slice().sort((a, b) => value(b) - value(a))) if (out.length < 3 && !out.some((x) => x.id === r.id)) out.push({ ...r, word: '' });
    if (out.length) return out;
  }
  const pool = GOOD[job].map((id) => usable.find((r) => r.id === id)).filter(Boolean);
  if (!pool.length) return [];
  const cheapest = pool.slice().sort(byPrice)[0];
  const picks = pool.slice(0, 3);
  if (!picks.includes(cheapest)) picks[picks.length - 1] = cheapest;
  return picks.map((r) => ({ ...r, word: r.word || (r === cheapest && picks.length > 1 ? 'Cheapest' : '') }));
}

function testDates(rows, job) {
  const rounds = new Set();
  for (const r of rows) if (r.round && (job === 'ask' || isNum(r.facts))) rounds.add(r.round);
  const list = [...rounds].map(roundOf).filter(Boolean).sort((a, b) => (a.date < b.date ? 1 : -1));
  return list[0] || null;
}

/**
 * The current model of a job. `ask` = the person's own pick for Ask as the browser keeps it
 * ({ provider, id }), or null: then Ask uses the model that builds.
 */
function currentOf(job, ask) {
  if (job === 'ask' && ask && ask.id) return { provider: ask.provider, id: ask.id, follows: false };
  let info = null;
  try { info = llm.getProviderInfo(); } catch { return null; }
  return { provider: info.provider, id: info.model, follows: job === 'ask', env: process.env.LLM_MODEL === info.model };
}

/**
 * What the build line must add when the model in force is not the one chosen here. Two cases, both
 * about what is spent: a model fixed from outside (LLM_MODEL), and a choice the app could not keep.
 */
function overruled(cur, label) {
  if (cur.env) return { kind: 'fixed', title: `${label} is set outside The Curator`, text: 'LLM_MODEL in the environment this app was started from decides. A choice here counts only after that is removed.' };
  const pick = getSelectedModel(cur.provider);
  if (!pick || pick === cur.id || llm.retiredModelSuccessor(cur.provider, pick) === cur.id) return null;
  const e = llm.listOfferableModels(cur.provider).find((x) => x.id === pick);
  const n = nameOf(cur.provider, e || { id: pick, label: pick });
  return { kind: 'refused', title: `Your choice, ${n.label}, is not the one that builds`, text: `${e ? 'It has not passed a test for building' : 'It is not offered any more'}, so ${label} builds. Press Change to choose again.` };
}

/** What the app would use if the person left the choice to it: said only to somebody who chose. */
function autoFor(job, ask, rows, ctx) {
  const price = (r) => { const w = rows.find((x) => x.provider === r.provider && x.id === r.entry.id) || rowWire(r, job, ctx); return { provider: w.provider, id: w.id, label: w.label, usd: w.usd, price: w.price }; };
  const find = (provider, id) => ctx.offers.find((r) => r.provider === provider && r.entry.id === id) || null;
  if (job === 'ask') {
    if (!ask || !ask.id) return null;
    const b = currentOf('ask', null);
    const r = b && !b.env ? find(b.provider, b.id) : null;
    return r ? price(r) : null;
  }
  const b = currentOf('build', null);
  if (!b || b.env || !getSelectedModel(b.provider)) return null;
  // Not back to Haiku 4.5: the app itself advises Haiku 5.5 (suggestionFor).
  const r = b.provider === 'anthropic' && find('anthropic', 'claude-haiku-5-5') ? null : find(b.provider, llm.appDefaultModel(b.provider));
  return r && r.entry.id !== b.id && llm.isBuildLaneModel(r.provider, r.entry.id) ? price(r) : null;
}

/**
 * The line of one job, and the state that needs an answer.
 * notice: null | { kind: 'gone'|'unfit', title, text }
 */
export function lineOf(job, rows, ctx, ask) {
  const cur = currentOf(job, ask);
  if (!cur) return null;
  const row = ctx.offers.find((r) => r.provider === cur.provider && r.entry.id === cur.id) || null;
  const absent = llm.catalogueAbsence(cur.provider, cur.id) === 'missing' && cur.provider === 'openrouter';
  const hold = cur.provider === 'openrouter' ? llm.openRouterPriceHold(cur.id) : null;
  if (!row && cur.env) {
    const n = nameOf(cur.provider, { id: cur.id, label: cur.id });
    return { ...cur, ...n, by: makerWords(n), word: '', price: 'price not published', usd: null, rise: null, gone: false, notice: job === 'build' ? overruled(cur, n.label) : null };
  }
  if (!row || absent) {
    const left = cur.provider === 'openrouter' && Object.hasOwn(llm.openRouterDropped(), cur.id) ? llm.openRouterDropped()[cur.id] : null;
    const known = Object.hasOwn(llm.RETIRED_MODELS, cur.id) ? llm.RETIRED_MODELS[cur.id] : null;
    const n = nameOf(cur.provider, { id: cur.id, label: (known && known.label) || (row && row.entry.label) || (left && left.label) || cur.id.split('/').pop() });
    const old = known && known.lastPrice ? known.lastPrice : (row ? llm.getModelPrice(cur.id) : null);
    const cheaper = !old ? null : ctx.picks[job].filter((r) => { const p = llm.getModelPrice(r.id); const t = llm.priceTierFor(r.id); const q = t ? t.above : p; return  q && q.input <= old.input && q.output <= old.output; }).length;
    return { ...cur, ...n, by: makerWords(n), word: '', price: '–', usd: null, rise: null, gone: true,
      notice: { kind: 'gone', title: `${n.label} ${left ? 'cannot be used any more' : 'is gone'}. ${job === 'build' ? 'Building has stopped' : 'Ask has stopped'}, nothing was spent.`,
        text: (left ? `${upper(ruleWords(left.rule))}. ` : `${COMPANY[cur.provider]} no longer has it. `) + (cheaper
          ? `${cheaper === 1 ? 'One good choice costs' : cheaper + ' good choices cost'} the same or less: press Change.`
          : 'The good choices cost more, so The Curator asks you first: press Change.') } };
  }
  const wire = rows.find((r) => r.provider === cur.provider && r.id === cur.id) || rowWire(row, job, ctx);
  const picked = ctx.picks[job].find((r) => r.id === cur.id && r.provider === cur.provider);
  const why = hiddenReason(row, job, ctx);
  const quiet = !why || /^you have it directly|^Google now answers/.test(why);
  // The model that builds and may not: never silently (a pick kept from an older version, or a test that no longer counts).
  const notBuilding = job === 'build' && !llm.isBuildLaneModel(cur.provider, cur.id);
  const notice = hold ? priceNotice(job, wire, hold)
    : (job === 'build' && overruled(cur, wire.label)) || (notBuilding ? untestedNotice(cur, wire, ctx) : null)
      || (!quiet ? { kind: 'unfit', title: `${wire.label} is no longer one of our choices`, text: `${upper(why)}. It still ${job === 'build' ? 'builds' : 'answers'} until you change it; new people do not get it.` } : null);
  return { ...wire, ...cur, word: (picked && picked.word) || wire.word || '', gone: false,
    rise: wire.rise && wire.rise.near ? wire.rise : null,
    also: why && /^Google now answers/.test(why) ? why : (job === 'ask' && /lacked one figure$/.test(wire.note) ? wire.note : ''),
    notice };
}

/** OpenRouter raised the price of the model in use: nothing goes on at it until this is pressed (llm.js openRouterPriceHold). */
function priceNotice(job, wire, hold) {
  const unit = job === 'build' ? 'an article' : 'an answer';
  const was = isNum(wire.usd) ? wire.usd / Math.max(hold.now.input / (hold.was.input || hold.now.input || 1), hold.now.output / (hold.was.output || hold.now.output || 1), 1) : null;
  return { kind: 'price', title: `${wire.label} costs more now. Nothing goes on until you agree`,
    text: `OpenRouter raised its price: ${wire.price} ${unit}${was !== null ? `, it was ${moneyWords(was)}` : ''}. Agree, or press Change for another model.`,
    agree: { id: hold.id, input: hold.now.input, output: hold.now.output, label: `Go on, ${wire.price} ${unit}` } };
}

/**
 * The model that builds is one nobody tested in the version that answers now, or one that failed (owner,
 * decision 6: it stays, the app never switches by itself). Said once: `key` lets the browser remember "Keep it",
 * then `quiet` stays on the line. `use`: a tested one, with its price on the press.
 */
function untestedNotice(cur, wire, ctx) {
  const f = cur.provider === 'openrouter' ? llm.openRouterFacts(cur.id) : null;
  const version = (f && f.version) || null;
  const failed = buildFailure(cur.id, version);
  const res = currentResult(cur.id, version);
  const now = /now answers with (.+?)(;|$)/.exec(res.why || '');
  const mine = /^your test of .+could not be used$/.test(wire.note) ? wire.note : '';
  const cause = failed ? `our test${now ? ` of ${now[1]}, which Google now answers with,` : ''} failed: ${failed}`
    : mine || (now ? `Google now answers with ${now[1]}, and that one is not tested for building` : /changed this model after/.test(wire.note) ? wire.note : 'no test for building passed on the version that answers now');
  const good = ctx.picks.build.filter((r) => r.id !== cur.id && r.usd !== null);
  const use = good.find((r) => r.provider === cur.provider) || good[0] || null;
  return { kind: failed || mine ? 'failed' : 'untested', key: ['build', cur.id, now ? now[1] : version || '', failed || mine ? 'failed' : 'untested'].join('|'),
    title: failed || mine ? `${wire.label} builds your pages, and it failed a test` : `${wire.label} builds your pages, and it is not tested`,
    text: `${upper(cause)}. Broken pages would stay. It still builds until you change it.`,
    quiet: failed || mine ? 'failed a test for building' : 'not tested for building',
    ...(use ? { use: { provider: use.provider, id: use.id, label: use.label, price: `${use.price} an article` } } : {}) };
}
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** People who never chose and still build with Haiku 4.5 are shown the better start (owner decision 9); nobody is moved. */
function suggestionFor(line, rows) {
  if (!line || line.gone || line.provider !== 'anthropic' || line.id !== 'claude-haiku-4-5' || getSelectedModel('anthropic')) return null;
  const r = rows.find((x) => x.id === 'claude-haiku-5-5');
  return r && r.usd !== null && line.usd !== null && r.usd < line.usd
    ? { provider: r.provider, id: r.id, label: r.label, text: `${r.label} costs ${r.price} an article instead of ${line.price}${isNum(r.facts) ? `; in our test it kept ${r.facts} of 100 facts` : ''}.` } : null;
}

/**
 * Everything the screens need for one or both jobs.
 * @param {{ job?: 'ask'|'build', ask?: {provider, id}|null, domain?: string, planned?: boolean, article: Function, nowMs?: number, list?: boolean }} o
 */
export function modelChoices(o) {
  const nowMs = isNum(o.nowMs) ? o.nowMs : Date.now();
  const offers = connectedRows();
  const direct = offers.filter((r) => r.provider !== 'openrouter');
  const ctx = { nowMs, planned: o.planned === true, article: o.article, offers, direct, picks: {} };
  const jobs = o.job ? [o.job] : ['build', 'ask'];
  const out = { connected: PROVIDERS.filter((p) => offers.some((r) => r.provider === p)), planned: ctx.planned, domain: o.domain || null, active: getActiveProvider() || null };
  for (const job of jobs) {
    const fit = [];
    const hidden = [];
    for (const row of offers) {
      const why = hiddenReason(row, job, ctx);
      if (why) { hidden.push({ row, why }); continue; }
      fit.push(row);
    }
    // Without `list`, only the few rows the two lines need are priced: Settings opens at once.
    const cur = currentOf(job, o.ask);
    const wanted = o.list ? fit : fit.filter((r) => GOOD[job].includes(r.entry.id) || !!currentResult(r.entry.id, (llm.openRouterFacts(r.entry.id) || {}).version)[job] || (cur && r.provider === cur.provider && r.entry.id === cur.id));
    const rows = wanted.map((r) => rowWire(r, job, ctx));
    const picks = goodChoices(rows, job);
    ctx.picks[job] = picks;
    const line = lineOf(job, rows, ctx, o.ask);
    const builders = fit.filter((r) => llm.isBuildLaneModel(r.provider, r.entry.id)).length;
    const payload = { line, count: job === 'ask' ? fit.length : builders, testable: job === 'build' ? fit.length - builders : 0 };
    if (job === 'build') payload.suggestion = suggestionFor(line, rows);
    if (o.list) {
      payload.auto = autoFor(job, o.ask, rows, ctx);
      const pickIds = new Set(picks.map((r) => r.provider + '|' + r.id));
      const rest = rows.filter((r) => !pickIds.has(r.provider + '|' + r.id));
      rest.sort((a, b) => (job === 'build' ? (a.state === 'can-build' ? 0 : 1) - (b.state === 'can-build' ? 0 : 1) : 0) || byPrice(a, b));
      payload.picks = picks;
      payload.more = rest;
      const seen = new Set();
      payload.hidden = [];
      for (const h of hidden) { const n = nameOf(h.row.provider, h.row.entry); seen.add(h.row.entry.id); payload.hidden.push({ provider: h.row.provider, id: h.row.entry.id, label: n.label, by: makerWords(n), why: h.why }); }
      if (out.connected.includes('openrouter')) {
        for (const [id, d] of Object.entries(llm.openRouterDropped())) {
          if (seen.has(id)) continue;
          const n = nameOf('openrouter', { id, label: d.label });
          payload.hidden.push({ provider: 'openrouter', id, label: n.label, by: makerWords(n), why: ruleWords(d.rule) });
        }
      }
      payload.round = testDates(picks, job);
    }
    out[job] = payload;
  }
  return out;
}

/** What Add has to say about the model that builds, or null: the same notice as in Settings. */
export function buildNotice(article) {
  const l = modelChoices({ job: 'build', article }).build.line;
  return l && l.notice && ['price', 'untested', 'failed'].includes(l.notice.kind) ? l.notice : null;
}

/**
 * What Home says about the models in use (owner, decision 29): one is gone, one waits for a yes to a raised
 * price, or a price rises within 14 days. ONE row per model, also when it does both jobs. Nothing of that kind:
 * [] at once, and `price` (it reads the knowledge folder) is never asked.
 * → [{ key, kind: 'gone'|'price'|'rise', job, title, detail }]
 */
export async function modelNeeds({ ask = null, price, nowMs = Date.now() } = {}) {
  const near = (id) => { const c = id ? llm.priceChangeOf(id, nowMs) : null; return !!c && Math.abs(Date.parse(c.onIso + 'T00:00:00Z') - nowMs) <= RISE_LINE_DAYS * DAY; };
  // As Ask judges it: a list nobody has read yet (no answer, no key) does not say that a model is gone.
  const missing = (c) => llm.catalogueAbsence(c.provider, c.id) === 'missing';
  const says = (job) => {
    const c = currentOf(job, ask);
    if (!c || c.env) return false;
    if (missing(c)) return true;
    if (c.provider === 'openrouter' && llm.openRouterPriceHold(c.id)) return true;
    const plan = job === 'ask' ? planEntry(c.provider) : null;
    return near(c.id) || near(plan && plan.id);
  };
  if (!['build', 'ask'].some(says)) return [];
  const p = await price();
  const all = modelChoices({ ask, domain: p.domain, planned: p.planned, article: p.article, nowMs });
  const out = [];
  for (const job of ['build', 'ask']) {
    const l = all[job].line;
    if (!l || l.env) continue;
    const n = l.notice;
    const both = !!all.ask.line && all.ask.line.id === l.id && all.ask.line.provider === l.provider;
    if (out.some((x) => x.id === l.id)) continue;
    if (n && n.kind === 'gone' && !missing(l)) continue;
    const row = n && n.kind === 'gone' ? { kind: 'gone', title: n.title.replace(/, nothing was spent\.$/, ''), detail: `Nothing was spent. ${n.text.replace(/: press Change\.$/, '.')}` }
      : n && n.kind === 'price' ? { kind: 'price', title: n.title, detail: n.text.replace(/ Agree, or press Change for another model\.$/, '') }
      : l.rise ? { kind: 'rise', on: l.rise.onIso, title: `${job === 'ask' && !near(l.id) ? 'An answer with ' + l.label : l.label} ${l.rise.done ? 'costs more now' : 'will cost more'}`, detail: `${l.rise.text} ${job === 'build' ? 'an article' : 'an answer'}${l.rise.done ? '' : `, now ${l.price}`}` } : null;
    if (row) out.push({ key: ['models', row.kind, l.id, row.on || ''].join(':'), id: l.id, job, both: job === 'build' && both, ...row });
  }
  return out;
}

export const __testing = { GOOD, goodChoices, riseOf, twinOf, currentOf, RULE_WORDS };
