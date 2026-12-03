// views/home/page.js — HOME's markup from the kit (B-18; picture h1).
//
// DOM-FREE: returns strings, so scripts/test-home.js renders it in Node in
// both modes. Header (The Curator / Home · ONE sentence · Ask · Add a source)
// → "Needs you ◆N", one list across the three brains, each row tagged with its
// brain and holding ONE button (the first is the view's one primary, priced
// when it is a Send) → three brain cards → Pro only: the flow "how your
// knowledge moves" → the quiet line. Nothing is folded; no warning, cost or
// outcome is Pro-only (Pro adds the flow, which says nothing the cards don't).

import { button, infoTip } from '../../shared/button.js';
import { markerShape } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { brainTile } from '../../shared/brains.js';
import { flowDiagram } from '../../shared/viz.js';
import { objectPage } from '../../shared/object-page.js';
import { primaryCount, quietLine } from '../../shared/bands.js';
import { count } from '../../shared/labels.js';
import { skeletonRows } from '../../shared/skeleton.js';
import { fmtCount } from '../../shared/format.js';
import { CHECK_AGAIN } from '../../shared/verbs.js';
import { BRAIN_NAMES, HOME_BRAINS, homeClearLine } from './model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const CHEV = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

function mark(kind, text) {
  const k = kind === 'none' ? 'off' : kind;
  return '<span class="kit-mk kit-mk-' + k + ' hm-mk" data-state="' + k + '">' + markerShape(k) + '<span class="kit-mk-word">' + esc(text) + '</span></span>';
}

/** One needs-you row's button: its kind decides the press; the first is primary. */
function fixButton(it) {
  const f = it.fix;
  const attrs = { 'data-hm-act': f.kind, 'data-hm-key': it.key };
  if (f.kind === 'send' || f.kind === 'review') attrs['data-hm-target'] = String(f.target);
  if (f.kind === 'open' || f.kind === 'fix-next') { attrs['data-hm-domain'] = f.target.domain; attrs['data-hm-project'] = f.target.project; }
  return button({ kind: it.primary ? 'primary' : 'secondary', size: 'sm', label: f.label, paid: f.kind === 'send' && f.paid ? f.paid : undefined,
    id: 'hm-fix-' + String(it.key).replace(/[^A-Za-z0-9_-]/g, '-'), attrs });
}

function needsList(items) {
  if (!items.length) return '';
  const rows = items.map((it) => '<li class="hm-need" data-state="needs-you" data-brain="' + esc(it.brain) + '" data-need="' + esc(it.key) + '">' +
    (it.brain === 'backup' ? '<span class="kit-brain-tile hm-backup-tile" aria-hidden="true">' + icon('sync', { size: 15 }) + '</span>' : brainTile(it.brain)) +
    '<span class="hm-need-text"><span class="hm-need-title">' + esc(it.title) + '</span>' +
      '<span class="hm-need-detail"><span class="hm-need-brain">' + esc(BRAIN_NAMES[it.brain]) + '</span>' + (it.detail ? ' · ' + esc(it.detail) : '') + '</span></span>' +
    '<span class="hm-need-fix">' + fixButton(it) + '</span></li>').join('');
  return '<section class="hm-needs" data-state="needs-you" aria-label="Needs you">' +
    '<h2 class="hm-sec-head">Needs you ' + count(items.length, { need: true }) + '</h2>' +
    '<ul class="hm-needs-list">' + rows + '</ul></section>';
}

function card(brain, c, loading) {
  const name = BRAIN_NAMES[brain];
  const head = '<header class="hm-card-head">' + brainTile(brain) + '<h2 class="hm-card-title">' + esc(name) + '</h2>' +
    (brain === 'agents' ? infoTip({ id: 'hm-agents-info', key: 'home.page' }) : '') +
    '<button type="button" class="kit-link hm-card-open" data-hm-act="place" data-hm-brain="' + brain + '">Open' + CHEV + '</button></header>';
  if (loading) return '<article class="hm-card" data-brain="' + brain + '" aria-busy="true">' + head + skeletonRows(3) + '</article>';
  const rows = c.rows.length
    ? c.rows.map((r) => '<div class="hm-row"><span class="hm-row-ic" aria-hidden="true">' + icon(brain === 'you' ? 'domain' : brain === 'team' ? 'team' : 'project', { size: 15 }) + '</span>' +
        '<span class="hm-row-text"><span class="hm-row-title">' + esc(r.title) + '</span>' + (r.sub ? '<span class="hm-row-sub">' + esc(r.sub) + '</span>' : '') + '</span>' +
        mark(r.kind, r.word) + '</div>').join('') + (c.more ? '<p class="hm-more">and ' + fmtCount(c.more) + ' more</p>' : '')
    : '<p class="hm-empty">' + esc(c.empty) + '</p>';
  return '<article class="hm-card" data-brain="' + brain + '">' + head + rows + '</article>';
}

/**
 * m: { pro, loading, needs, cards, sentence, flow, folder, partsMissing: [brain] }
 */
export function homePageHtml(m) {
  const pro = !!m.pro;
  const needs = Array.isArray(m.needs) ? m.needs : [];
  const actions = button({ kind: 'secondary', label: 'Ask', icon: 'chat', id: 'hm-ask', attrs: { 'data-hm-act': 'ask' } }) +
    button({ kind: 'secondary', label: 'Add a source', icon: 'plus', id: 'hm-add', attrs: { 'data-hm-act': 'add' } });
  // The count is said ONCE on the page — the band head — and once on the
  // rail; never a third time in the sentence (gate #9).
  const sentence = (m.sentence || 'Plain markdown, yours') + '.';
  const statusMark = '';
  const loadingNeeds = m.loading
    ? '<section class="hm-needs" aria-busy="true"><h2 class="hm-sec-head">Needs you</h2><div class="hm-sk">' + skeletonRows(2) + '<span class="visually-hidden">Reading what needs you…</span></div></section>'
    : (needs.length ? needsList(needs) : (() => {
      // Reaudit N1: never a ✓ over sources the app has not read.
      const cl = homeClearLine(m.cards);
      return '<p class="hm-clear" data-hm-clear="' + cl.kind + '">' + mark(cl.kind, cl.word) + '</p>';
    })());
  const missing = Array.isArray(m.missing) && m.missing.length
    ? '<p class="hm-quiet">' + esc(m.missing.map((b) => BRAIN_NAMES[b]).join(' and ')) + ' could not be read just now, so ' + (m.missing.length === 1 ? 'it adds' : 'they add') + ' nothing to this list. <button type="button" class="kit-link" data-hm-act="retry">' + esc(CHECK_AGAIN) + '</button></p>'
    : '';
  const cards = '<div class="hm-cards">' + HOME_BRAINS.map((b) => card(b, (m.cards && m.cards[b]) || { rows: [], more: 0, empty: '' }, !!m.loading)).join('') + '</div>';
  const flow = pro && m.flow && !m.loading
    ? '<section class="hm-flow" aria-label="How your knowledge moves"><h2 class="hm-sec-head">How your knowledge moves</h2><div class="hm-flow-in">' + flowDiagram({ ...m.flow, showText: false }) + '</div></section>'
    : '';
  const html = objectPage({
    kickerHtml: '<p class="kit-band-kicker hm-kicker">' + icon('home', { size: 15 }) + '<span>The Curator</span><span class="kit-band-sep" aria-hidden="true">/</span><span>Home</span></p>',
    title: 'Home', titleInfo: infoTip({ id: 'hm-info', key: 'home.page' }),
    statusSentence: sentence, statusMark,
    primaryAction: actions,
    body: '<div class="hm-body">' + loadingNeeds + missing + cards + flow + '</div>',
    after: quietLine({ path: (m.folder || 'your knowledge folder') + ' · plain markdown, yours', kind: 'markdown',
      proHint: pro ? '' : 'More in Pro <button type="button" class="kit-link" data-hm-act="pro-on">Turn on Pro</button>' }),
  });
  const p = primaryCount(html);
  if (p > 1) throw new Error('home: one primary per view (got ' + p + ')');
  return '<div class="hm-page">' + html + '</div>';
}
