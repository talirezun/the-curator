// views/chat/model.js — what the Chat page SAYS, decided from plain data
// (phase 4 of the Simple/Pro redesign, CONTRACT-chat-v4, 2026-11-28).
//
// DOM-FREE and import-light: scripts/test-chat-page.js runs every function
// here in plain Node. views/chat.js gathers its state into these calls and
// views/chat/page.js draws the answers from the shared kit.
//
// ── THE PAGE (owner decision D6) ────────────────────────────────────────────
// Simple: the composer is the text box, the domain picker and Send, with ONE
// quiet line under it naming the model and what an answer typically costs.
// Pro adds the Project, Length and Model pickers, the per-answer internals
// and a "What was read" table. A Pro setting that is not at its default is
// STATED in the quiet line (D1), so Simple never runs on a setting it cannot
// see.

import { fmtCount } from '../../shared/format.js';
import { formatUsdHonest } from '../../shared/format-usd.js';

/** The answer lengths, in the Length picker's order, and their words. The
 *  stored values are the server's `responseStyle` names (unchanged). */
export const STYLE_ORDER = Object.freeze(['concise', 'balanced', 'comprehensive']);
export const STYLE_WORDS = Object.freeze({ concise: 'Short', balanced: 'Balanced', comprehensive: 'Long' });
export const DEFAULT_STYLE = 'balanced';

/**
 * A TYPICAL ANSWER, for the quiet line's "about $x an answer" — never a bill.
 * The prompt is bounded by the retrieval's fixed budgets (60,000 characters of
 * page text, 12,000 of catalogue, plus the domain schema and the recent
 * conversation): about 18,000 tokens when the budget is full, less on a small
 * domain. 15,000 in is the middle of the measured range; 600 out is a
 * Balanced answer of a few paragraphs. Every answer then states what it
 * really cost, priced at answer time.
 */
export const TYPICAL_ANSWER_TOKENS = Object.freeze({ input: 15000, output: 600 });

/**
 * What a typical answer costs on a model catalogue entry
 * ({ free?, input, output } in USD per 1M tokens): a number, 'free', or null
 * when the price is not published.
 */
export function typicalAnswerUsd(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (entry.free === true) return 'free';
  const ok = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  if (!ok(entry.input) || !ok(entry.output)) return null;
  return (TYPICAL_ANSWER_TOKENS.input * entry.input + TYPICAL_ANSWER_TOKENS.output * entry.output) / 1e6;
}

/**
 * THE QUIET LINE under the composer, in plain words (body font, no tokens):
 *
 *   "Answers from your Articles pages · runs on Flash Lite 3.5 · about $0.002 an answer"
 *
 * plus every Pro setting that is not at its default, in words:
 *   · a model picked in Pro            → "runs on <model>, your pick"
 *   · an answer length other than Balanced → "answers Short" / "answers Long"
 *   · a project scope                  → "scoped to project <name>"
 *
 *   o.domainName   the domain the next answer reads
 *   o.modelLabel   the model the next answer runs on ('' when unknown)
 *   o.modelPicked  true when that model was picked (not the default)
 *   o.price        typicalAnswerUsd(...) for that model
 *   o.style        the answer length ('balanced' by default)
 *   o.project      the project the next answer is scoped to, or null
 *   o.noModel      true when no provider can answer (no key): says so
 */
export function quietLineText(o) {
  const x = o || {};
  const parts = [];
  parts.push('Answers from your ' + (x.domainName || 'domain') + ' pages');
  if (x.noModel) {
    parts.push('add an AI key in Settings to ask');
    return parts.join(' · ');
  }
  if (x.modelLabel) parts.push('runs on ' + x.modelLabel + (x.modelPicked ? ', your pick' : ''));
  if (x.price === 'free') parts.push('free');
  else if (typeof x.price === 'number') {
    const usd = formatUsdHonest(x.price);
    if (usd) parts.push('about ' + usd + ' an answer');
  }
  const style = STYLE_ORDER.includes(x.style) ? x.style : DEFAULT_STYLE;
  if (style !== DEFAULT_STYLE) parts.push('answers ' + STYLE_WORDS[style]);
  if (typeof x.project === 'string' && x.project) parts.push('scoped to project ' + x.project);
  return parts.join(' · ');
}

/** How the retrieval read the question — `read.intent` in words. */
export const ASKED_AS = Object.freeze({ enumerate: 'a list', decision: 'a decision', synthesis: 'an explanation' });

/** A part of a budget as a whole percent, never 0 for a non-zero part. */
export function budgetPercent(part, budget) {
  if (!(typeof part === 'number' && part >= 0) || !(typeof budget === 'number' && budget > 0)) return null;
  const p = Math.round((part / budget) * 100);
  return part > 0 && p === 0 ? 1 : p;
}

/**
 * The "What was read for this answer" rows, from the answer's stored `read`
 * record (src/brain/chat.js normalizeReadRecord), or null for an answer
 * written before it was recorded. Sizes are CHARACTERS: the unit both budgets
 * are counted in.
 */
export function readRows(read) {
  if (!read || typeof read !== 'object' || !ASKED_AS[read.intent]) return null;
  const num = (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);
  if (num(read.pages) === null || num(read.pageChars) === null || !num(read.pageBudget)
    || num(read.cataloguePages) === null || num(read.catalogueChars) === null || !num(read.catalogueBudget)) return null;
  const digests = num(read.digests) || 0;
  return [
    {
      id: 'pages',
      what: 'Page text · asked as ' + ASKED_AS[read.intent] +
        (digests ? ' · ' + digests + ' long page' + (digests === 1 ? '' : 's') + ' in part' : ''),
      pages: read.pages,
      chars: read.pageChars,
      ofBudget: budgetPercent(read.pageChars, read.pageBudget) + '% of ' + fmtCount(read.pageBudget),
    },
    {
      id: 'catalogue',
      what: 'Catalogue of titles' + (read.catalogueCut ? ' · cut at its budget' : ''),
      pages: read.cataloguePages,
      chars: read.catalogueChars,
      ofBudget: budgetPercent(read.catalogueChars, read.catalogueBudget) + '% of ' + fmtCount(read.catalogueBudget),
    },
  ];
}

/**
 * The one sentence a BUDGET-LIMITED retrieval earns, in both modes (never
 * hidden): some page that matched the question did not fit the fixed reading
 * budget, so it was not read for this answer. '' otherwise.
 */
export function readLimitedSentence(read) {
  if (!read || typeof read !== 'object' || read.budgetLimited !== true) return '';
  const n = typeof read.pages === 'number' ? read.pages : null;
  return (n === null ? 'Not every' : 'Read ' + fmtCount(n) + ' matching page' + (n === 1 ? '' : 's') + '; not every') +
    ' matching page fit the reading budget. A narrower question reads the rest.';
}

/** "2 questions · 2 answers", "no answers yet" for none. */
export function turnCountsText(questions, answers) {
  return questions + ' question' + (questions === 1 ? '' : 's') + ' · ' +
    (answers === 0 ? 'no answers yet' : answers + ' answer' + (answers === 1 ? '' : 's'));
}

/** A conversation id as the head shows it: the first 4 characters and "…". */
export function shortConversationId(id) {
  const s = typeof id === 'string' ? id.trim() : '';
  return s ? s.slice(0, 4) + '…' : '';
}

/**
 * The Pro head's ONE status sentence: the counts, about this conversation and
 * the token estimate, each a live fact. Simple has no sentence (the title and
 * the domain say where the user is).
 *
 *   o.questions, o.answers   the thread on screen
 *   o.lastRead               the last answer's `read` record, or null
 *   o.startedAge             "started 12 min ago" or ''
 *   o.conversationId         the id, or null for a new chat
 *   o.project                the project the last answer recorded, or null
 *   o.historyTokens          the estimated tokens of conversation the next
 *                            question carries, or null
 *   o.tokensText             that estimate already formatted (fmtTokens)
 */
export function proHeadSentence(o) {
  const x = o || {};
  const parts = [];
  if (x.lastRead && typeof x.lastRead.pages === 'number') {
    parts.push(fmtCount(x.lastRead.pages) + ' page' + (x.lastRead.pages === 1 ? '' : 's') + ' read');
  }
  if (x.conversationId) parts.push(turnCountsText(x.questions || 0, x.answers || 0));
  if (x.project) parts.push('project ' + x.project);
  if (x.startedAge) parts.push(x.startedAge);
  if (x.conversationId) parts.push('conversation ' + shortConversationId(x.conversationId));
  if (x.tokensText) parts.push(x.tokensText + ' tokens of conversation go with the next question');
  return parts.join(' · ');
}

/** The empty state's example question, by domain kind — one line, a real ask. */
export function exampleQuestion(domainName) {
  return 'What are the main ideas in my ' + (domainName || 'domain') + ' pages?';
}
