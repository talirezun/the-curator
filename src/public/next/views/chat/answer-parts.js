// views/chat/answer-parts.js — the answer body's MARKUP beyond the Sources
// block (CONTRACT Amendment 6, package H). DOM-FREE: every export returns a
// string, drawn ONLY from kit parts (shared/button.js, row.js, viz.js,
// drawer.js). Classes of its own are `answer-*`, layout only.
//
// ── THE INTERFACE (frozen in H's first commit; G calls it) ───────────────────
//   readRowHtml(model, { index, panel }) → TRUSTED markup for
//       shared/answer.js sourcesHtml's `map.readRow`: the "+ 42 more pages
//       read, not quoted ›" row (both modes) and, only when true, its calm
//       second line (never-hide, `data-never-pro`). '' for a null model.
//       Hook: `data-ans-read="<index>"`; the press target's id is
//       `ans-read-<index>` (`ans-read-p-<index>` in the full-screen panel).
//   answerActionsHtml({ index, copy, reask, map, mapFull, costHtml,
//       answeredBy, pro, modelLabel, elapsedMs, failed }) → the per-answer
//       action row: [Copy] [Ask again…] [Show this answer on the map] and the
//       cost at the right (Simple "Cost $x"; Pro "‹model› · 1.9 s · $x").
//       copy / reask  booleans: draw that button
//       map      'off' (no button) | 'show' | 'on' (pressed: "This answer is on
//                the map ✓", aria-pressed="true")
//       mapFull  true: the button opens the map full screen ("… ⤢", phone)
//       costHtml TRUSTED: the cost figure (G's), '' when none
//       costParts  text: "choosing pages $0.005 · answer $0.008" when the answer
//                chose its pages first (plan, then read), else ''
//       answeredBy Simple: the answering model when it is not the quiet
//                line's ("answered by …"), else ''
//       failed   true: a failed turn — Ask again only, no cost
//       Hooks: `data-ans-copy`, `data-ans-reask`, `data-ans-map` = index.
//   readDrawerBodyHtml(model, { showAll, pro }) → the drawer's body.
//
// ── NEVER-HIDE ───────────────────────────────────────────────────────────────
// The cost figure and the left-out line carry `data-never-pro` and are drawn
// the same in both modes (scripts/test-ask-answer.js runs the parity guard
// over these functions and proves it by mutation). Pro adds only the model and
// the time beside the cost, and tokens and rates in the drawer.

import { button } from '../../shared/button.js';
import { row } from '../../shared/row.js';
import { pageKindTag } from '../../shared/page-kind.js';
import { stackBar } from '../../shared/viz.js';
import { drawerSection, drawerNote } from '../../shared/drawer.js';
import { ICON_NAMES } from '../../shared/icons.js';
import { fmtCount } from '../../shared/format.js';
import { notice } from '../../shared/notice.js';
import { readRowTitle, leftOutLine, secondsWords, planOf, fallbackSentence, DRAWER_FIRST } from './answer-model.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const idx = (i) => (Number.isInteger(i) && i >= 0 ? i : 0);
const plural = (n, one, many) => fmtCount(n) + ' ' + (n === 1 ? one : many);

/** The "+ 42 more pages read, not quoted ›" row; its second line only when true. */
export function readRowHtml(model, o) {
  if (!model) return '';
  const x = o || {};
  const i = idx(x.index);
  const line = leftOutLine(model);
  return '<div class="answer-read" data-ans-read="' + i + '">' +
    row({
      id: 'ans-read-' + i,
      targetId: 'ans-read-' + (x.panel ? 'p-' : '') + i,
      icon: 'plus',
      // D6 (fix round 1): one quiet row at every width — a small plain "+"
      quiet: true,
      title: readRowTitle(model),
      opens: true,
      metaHtml: line ? '<span class="answer-read-left" data-never-pro>' + escapeHtml(line) + '</span>' : undefined,
    }) +
  '</div>';
}

/**
 * A fallback's one sentence, under the answer in BOTH modes (an outcome, never
 * behind a control): "Pages were chosen by matching words — choosing pages from
 * the wiki's cards failed (the reply could not be read)." '' for every other
 * answer.
 */
export function planNoticeHtml(message) {
  const plan = planOf(message);
  // fix round R3: the planner failed on a date question and the app's date selection was read alone — said too
  if (plan && plan.how === 'date') {
    return '<div class="answer-plan-notice" data-plan-notice data-never-pro>' +
      notice({ tone: 'info', title: 'Pages were chosen by date', line: 'The app chose the sources by their own dates; choosing more pages with the AI failed' + (plan.failed ? ' (' + fallbackSentence(plan.failed).replace(/^.*\((.*)\)\.$/, '$1') + ')' : '') + '.' }) + '</div>';
  }
  if (!plan || plan.how !== 'fallback') return '';
  return '<div class="answer-plan-notice" data-plan-notice data-never-pro>' +
    notice({ tone: 'info', title: 'Pages were chosen by matching words', line: fallbackSentence(plan.failed) }) + '</div>';
}

/**
 * GRACEFUL DEGRADATION (fix round R3, owner input 2026-12-08): under an answer
 * the LIGHT tier wrote (the SERVED model, `message.model`, is one of
 * `lightModels` — the server's llm.js LIGHT_ANSWER_MODELS), one quiet line in
 * BOTH modes, an info note. Fix round R4 (owner decision 2026-12-08: "release
 * with a stronger model recommended for Ask"): it NAMES the model recommended
 * for Ask on that provider (`recommended` = its label; llm.js
 * RECOMMENDED_ASK_MODELS) — "For the most accurate answers, choose ‹model› for
 * Ask" — and carries one press that opens the model picker
 * (`data-light-pick`). With no recommendation it says LIGHT_LINE, with the same
 * press. The model is chosen in Ask's composer picker (Settings has none), so
 * the words never send the person to Settings (pre-release, 2026-12-08). Never under
 * a stronger model, a failed answer, or an answer with no model. ''.
 */
export const LIGHT_LINE = 'A stronger model answers more accurately — choose one for Ask';
export const LIGHT_LINE_RECOMMENDED = (label) => 'For the most accurate answers, choose ' + String(label) + ' for Ask';
export const LIGHT_PICK_LABEL = 'Choose a model';
export function lightLineHtml(message, lightModels, recommended) {
  const m = message || null;
  const id = m && typeof m.model === 'string' ? m.model : '';
  if (!id || !Array.isArray(lightModels) || !lightModels.includes(id)) return '';
  if (m.failed === true || m.error) return '';
  const label = typeof recommended === 'string' && recommended.trim() ? recommended.trim().slice(0, 80) : '';
  // owner decision 2026-12-08: an INFO note (kit notice, tone info — never amber), the same in Simple and Pro
  return '<div class="answer-light-line" data-light-line data-never-pro>' + notice({ tone: 'info', title: label ? LIGHT_LINE_RECOMMENDED(label) : LIGHT_LINE,
    actions: [{ label: LIGHT_PICK_LABEL, attrs: { 'data-light-pick': '' } }] }) + '</div>';
}

/** The map's icon once the set has one (G may add it); none until then. */
const MAP_ICON = ICON_NAMES.indexOf('map') !== -1 ? 'map' : undefined;

export function answerActionsHtml(o) {
  const x = o || {};
  const i = String(idx(x.index));
  const failed = x.failed === true;
  const btns = [];
  if (!failed && x.copy) {
    btns.push('<span class="answer-act-copy">' + button({ kind: 'secondary', size: 'sm', icon: 'copy', label: 'Copy', attrs: { 'data-ans-copy': i } }) +
      // the outcome for a reader who cannot see the glyph change; OUTSIDE the
      // button (a live region inside a named control is not announced well)
      '<span class="visually-hidden" role="status" aria-live="polite" data-copy-status></span></span>');
  }
  if (x.reask) {
    btns.push(button({ kind: 'secondary', size: 'sm', icon: 'sync', label: 'Ask again', asks: true, attrs: { 'data-ans-reask': i } }));
  }
  if (!failed && (x.map === 'show' || x.map === 'on')) {
    const on = x.map === 'on';
    btns.push(button({
      kind: 'secondary', size: 'sm', icon: MAP_ICON,
      label: on ? 'This answer is on the map ✓' : 'Show this answer on the map' + (x.mapFull ? ' ⤢' : ''),
      attrs: { 'data-ans-map': i, 'aria-pressed': on ? 'true' : 'false' },
    }));
  }
  let cost = '';
  if (!failed && typeof x.costHtml === 'string' && x.costHtml) {
    // plan, then read: the total, then its two parts, in BOTH modes (never Pro-only)
    const fig = '<span class="answer-cost-fig" data-never-pro>' + x.costHtml + '</span>' +
      (typeof x.costParts === 'string' && x.costParts
        ? '<span class="answer-cost-parts" data-never-pro> (' + escapeHtml(x.costParts) + ')</span>' : '');
    if (x.pro) {
      const meta = [typeof x.modelLabel === 'string' ? x.modelLabel : '', secondsWords(x.elapsedMs)].filter(Boolean)
        .map((t) => escapeHtml(t) + '<span class="answer-sep" aria-hidden="true"> · </span>').join('');
      cost = '<span class="answer-cost">' + meta + fig + '</span>';
    } else {
      cost = '<span class="answer-cost">Cost ' + fig +
        (x.answeredBy ? '<span class="answer-sep" aria-hidden="true"> · </span>answered by ' + escapeHtml(x.answeredBy) : '') + '</span>';
    }
  }
  if (!btns.length && !cost) return '';
  return '<div class="answer-actions"><span class="answer-actions-btns">' + btns.join('') + '</span>' + cost + '</div>';
}

/** One labelled bar: what it counts, its figure, the bar, the limit's note. */
function barHtml(b) {
  const parts = [{ label: b.label, value: Math.max(0, b.value), tone: 'brain' }];
  const total = typeof b.total === 'number' && b.total > 0 ? Math.max(b.total, b.value) : undefined;
  let svg = '';
  try {
    svg = stackBar({ label: b.label + ' · ' + b.figure, parts, total, unit: b.unit || 'count', fluid: true, width: 240, height: 6 });
  } catch { svg = ''; }
  return '<div class="answer-rd-bar' + (b.full ? ' is-full' : '') + '" data-bar="' + escapeHtml(b.id) + '">' +
    '<p class="answer-rd-bar-head"><span class="answer-rd-bar-label">' + escapeHtml(b.label) + '</span>' +
      '<span class="answer-rd-bar-fig">' + escapeHtml(b.figure) + '</span></p>' +
    svg +
    (b.note ? '<p class="answer-rd-bar-note">' + escapeHtml(b.note) + '</p>' : '') +
  '</div>';
}

/** A page row in the drawer: its title, its kind, opens the page. */
function pageRowHtml(r, key) {
  // D4 (fix round 1, m4): the kind at the RIGHT, on the title's line
  // the kind is the kit's tag with the app's page-type dot (shared/page-kind.js), as Sources and the map show it
  return row({ id: key, title: r.title, metaHtml: r.kind ? pageKindTag(r.kind) : '', opens: true, metaEnd: true });
}

/**
 * The drawer's body (m4): What the AI was given (three bars) · Left out for
 * space · Of the N pages read: Q quoted · R not quoted (rows, "Show all R") ·
 * Cost. Row ids are `rd-lo-<k>` (left out) and `rd-nq-<k>` (not quoted); the
 * drawer resolves them against its own model, never a path in the DOM.
 */
export function readDrawerBodyHtml(model, o) {
  if (!model) return '';
  const x = o || {};
  let html = '';
  // HOW THE PAGES WERE CHOSEN (plan, then read): first, because it is what the
  // other sections are the result of. The counts are the record's own; a
  // fallback's reason and a chosen page that was not sent are outcomes — the
  // same in Simple and Pro, never behind a control.
  const hc = model.howChosen;
  if (hc) {
    const rows = hc.rows.map((r, k) => row({
      id: 'rd-pl-' + k, title: r.title,
      meta: (r.notSent ? 'not sent, no room — ' : '') + (r.why || ''),
      wrapMeta: true, opens: true, quiet: true,
    })).join('');
    html += drawerSection({
      label: 'How the pages were chosen', id: 'answer-rd-chosen',
      body: '<div class="answer-rd-chosen" data-how="' + escapeHtml(hc.how) + '" data-never-pro>' +
        '<p class="answer-rd-how">' + escapeHtml(hc.title) + '</p>' +
        (hc.headline ? drawerNote(hc.headline) : '') +
        (hc.sentence ? '<p class="kit-drawer-note answer-rd-fallback" role="note">' + escapeHtml(hc.sentence) + '</p>' : '') +
        (rows ? '<div class="answer-rd-rows">' + rows + '</div>' : '') +
        '</div>',
    });
  }
  if (model.bars.length) {
    html += drawerSection({ label: 'What the AI was given', body: '<div class="answer-rd-bars">' + model.bars.map(barHtml).join('') + '</div>' });
  }
  if (model.leftOut) {
    const lo = model.leftOut;
    const n = typeof lo.count === 'number' ? lo.count : lo.rows.length;
    const label = 'Left out for space' + (n > 0 ? ' · ' + plural(n, 'page', 'pages') : '');
    const rows = lo.rows.map((r, k) => pageRowHtml(r, 'rd-lo-' + k)).join('');
    html += drawerSection({
      label,
      body: '<div class="answer-rd-left" data-never-pro>' +
        (rows ? '<div class="answer-rd-rows">' + rows + '</div>' : drawerNote('This answer did not record which page; a page that matched did not fit.')) +
        (lo.more ? drawerNote('and ' + plural(lo.more, 'more page', 'more pages') + ' like it') : '') +
        drawerNote(lo.note) + '</div>',
    });
  }
  if (model.pinnedLine) {
    html += drawerSection({ label: 'Your selection', body: '<div data-never-pro>' + drawerNote(model.pinnedLine) + '</div>' });
  }
  const nq = model.notQuoted;
  // D4 (fix round 1): the quoted figure is the Sources' own; a page quoted
  // from its title only is said apart, never subtracted (the drawer said
  // "7 quoted" beside Sources' "8 quoted · 1 quoted from its title only")
  const tq = Number.isInteger(model.titleOnlyQuoted) ? model.titleOnlyQuoted : 0;
  const readLabel = tq > 0
    ? fmtCount(model.quotedCount) + ' quoted (the cited pages; ' + fmtCount(tq) + ' of them from ' + (tq === 1 ? 'its title' : 'their titles') + ' only) · ' +
      fmtCount(nq.length) + ' of the ' + plural(model.readCount, 'page', 'pages') + ' read, not quoted'
    : 'Of the ' + plural(model.readCount, 'page', 'pages') + ' read: ' + fmtCount(model.quotedCount) + ' quoted (the cited pages) · ' + fmtCount(nq.length) + ' not quoted';
  if (model.readCount > 0) {
    const shown = x.showAll ? nq : nq.slice(0, DRAWER_FIRST);
    html += drawerSection({
      label: readLabel,
      id: 'answer-rd-read',
      body: (shown.length ? '<div class="answer-rd-rows">' + shown.map((r, k) => pageRowHtml(r, 'rd-nq-' + k)).join('') + '</div>' : '') +
        (!x.showAll && nq.length > DRAWER_FIRST
          ? '<p class="answer-rd-all">' + button({ kind: 'secondary', size: 'sm', label: 'Show all ' + fmtCount(nq.length), attrs: { 'data-rd-all': '' } }) + '</p>' : '') +
        (!nq.length && model.readCount && !model.listKept ? drawerNote('This answer did not keep the list of the pages it read.') : ''),
    });
  }
  const c = model.cost;
  const fig = '<span class="answer-rd-cost-fig" data-never-pro>' + escapeHtml(c.figure || 'not recorded for this answer') + '</span>';
  const rest = c.line.split(' · ').slice(1).map(escapeHtml).join(' · ');
  html += drawerSection({
    label: 'Cost',
    body: '<p class="answer-rd-cost">' + fig + (rest ? ' · ' + rest : '') + '</p>' +
      (c.parts ? '<p class="answer-rd-cost-parts" data-never-pro>' + escapeHtml(c.parts) + '</p>' : '') +
      (x.pro && (c.planTokens || c.tokens || c.rates)
        ? '<p class="answer-rd-tokens">' + escapeHtml([c.planTokens, c.planTokens ? c.answerTokens : c.tokens, c.rates].filter(Boolean).join(' · ')) + '</p>' : ''),
  });
  return html;
}
