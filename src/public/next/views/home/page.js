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
import { markerShape, inUseNowMark } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { brainTile } from '../../shared/brains.js';
import { flowDiagram, activityBars } from '../../shared/viz.js';
import { objectPage } from '../../shared/object-page.js';
import { primaryCount, quietLine } from '../../shared/bands.js';
import { count } from '../../shared/labels.js';
import { skeletonRows } from '../../shared/skeleton.js';
import { fmtCount } from '../../shared/format.js';
import { CHECK_AGAIN, BACK_UP_NOW } from '../../shared/verbs.js';
import { BRAIN_NAMES, HOME_BRAINS, homeClearLine, PRESENCE_WORDS } from './model.js';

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


/** The ⓘ of "Who is working where" (CONTRACT §9, `home.presence`). */
function tipOr(id) {
  return infoTip({ id, key: 'home.presence' });
}

const MONO = (label) => String(label || '?').split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

/** One harness / chat app on this computer: a mono tile, its name, one line,
 *  and "● in use now" (neutral, from inUseNow only). */
function chipHtml(c) {
  return '<li class="hm-pc-chip' + (c.live ? ' is-live' : '') + '" data-presence="' + esc(c.id) + '"' + (c.chat ? ' data-chat-app="1"' : '') + '>'
    + '<span class="hm-pc-mono" aria-hidden="true">' + esc(c.mono || MONO(c.label)) + '</span>'
    + '<span class="hm-pc-text"><span class="hm-pc-name">' + esc(c.label) + '</span>' + (c.line ? '<span class="hm-pc-line">' + esc(c.line) + '</span>' : '') + '</span>'
    + (c.live ? inUseNowMark() : '') + '</li>';
}

/**
 * h1 — WHO IS WORKING WHERE (C-4, C-13). This computer first (live, from its
 * own log), the backup between, each other computer "as of its last
 * backup" showing ONLY what its saves prove. m = presenceModel().
 */
export function presenceHtml(m, o = {}) {
  if (!m) return '';
  const here = '<article class="hm-pc-node is-here" aria-label="' + esc(m.thisComputer) + ', this computer">'
    + '<header class="hm-pc-head">' + icon('computer', { size: 15 }) + '<strong class="hm-pc-title">' + esc(m.thisComputer) + '</strong>'
    + '<span class="hm-pc-tag">' + esc(PRESENCE_WORDS.thisComputer) + '</span><span class="hm-pc-asof">' + esc(PRESENCE_WORDS.live) + '</span></header>'
    + (m.chips.length ? '<ul class="hm-pc-chips">' + m.chips.map(chipHtml).join('') + '</ul>'
      : '<p class="hm-pc-empty">No agent harness has used The Curator here in the last 14 days.</p>')
    + (m.idleLine ? '<p class="hm-pc-idle">' + esc(m.idleLine) + '</p>' : '')
    // E2 (fix round 2): the log's reach is the presence ⓘ's, never a footnote here.
    + '</article>';
  // Screen note C6 (v4.12.0): "we only know what it saved" is the node's ⓘ
  // (home.other-computer), not a line of prose under it.
  const others = m.others.map((c, i) => '<article class="hm-pc-node" data-computer="' + esc(c.key || '') + '" aria-label="' + esc(c.name) + '">'
    // v4.12.1 (owner F2): the ⓘ is held WITH its "as of" words (one group that
    // does not break), so it never wraps onto a line of its own.
    + '<header class="hm-pc-head">' + icon('computer', { size: 15 }) + '<strong class="hm-pc-title">' + esc(c.name) + '</strong>'
    + '<span class="hm-pc-asof-wrap"><span class="hm-pc-asof">' + esc(c.asOf) + '</span>'
    + infoTip({ id: 'hm-pc-info-' + i, key: 'home.other-computer' }) + '</span></header>'
    + (c.saves.length ? '<ul class="hm-pc-chips">' + c.saves.map((s) => '<li class="hm-pc-chip" data-saved="1"><span class="hm-pc-mono" aria-hidden="true">' + esc(s.mono || MONO(s.label)) + '</span>'
      + '<span class="hm-pc-text"><span class="hm-pc-name">' + esc(s.label) + '</span><span class="hm-pc-line">' + esc(s.line) + '</span></span></li>').join('') + '</ul>'
      : '<p class="hm-pc-empty">No save from there yet.</p>')
    + (c.waiting ? '<p class="hm-pc-idle hm-pc-waiting" data-hm-waiting>' + markerShape('waiting') + ' ' + esc(c.waiting) + '</p>' : '')
    + '</article>').join('');
  const link = m.others.length && o.backup
    ? '<div class="hm-pc-link" aria-hidden="false"><span class="hm-pc-link-node">' + icon('sync', { size: 14 }) + '<span><strong>Your backup</strong><span class="hm-pc-line">' + esc(o.backup) + '</span></span></span></div>'
    : '';
  return '<section class="hm-presence" aria-labelledby="hm-presence-h">'
    + '<div class="hm-sec-bar"><h2 class="hm-sec-head" id="hm-presence-h">' + esc(PRESENCE_WORDS.head) + '</h2>' + tipOr('hm-presence-info')
    // H11: one time window per card — the presence card keeps its own words
    // in both modes; "last 24 hours" is the Activity card's alone.
    + '<span class="hm-sec-aside">' + esc(PRESENCE_WORDS.aside) + '</span></div>'
    + '<div class="hm-pc-map' + (m.others.length ? '' : ' is-alone') + '">' + here + link + others + '</div></section>';
}

/** The presence picture's place while Home reads (no layout shift on arrival). */
function presenceWait() {
  return '<section class="hm-presence" aria-busy="true"><div class="hm-sec-bar"><h2 class="hm-sec-head">' + esc(PRESENCE_WORDS.head) + '</h2>' + tipOr('hm-presence-info')
    + '<span class="hm-sec-aside">' + esc(PRESENCE_WORDS.aside) + '</span></div>'
    + '<div class="hm-pc-map hm-pc-wait">' + skeletonRows(3) + '<span class="visually-hidden">Reading who is working where…</span></div></section>';
}

/** h2 (Pro) — the 24-hour strip: this computer's calls per hour per harness
 *  (its own log), other computers' saves (known from their backup). */
export function activityHtml(a) {
  if (!a || (!a.here.length && !a.others.length)) return '';
  const hours = (b) => b.map((n, i) => ({ label: (24 - i) + ' h ago', n }));
  // H11 (fix round 2): each row says its unit — "N calls" — and the row's
  // tooltip says what a bar is (calls to The Curator in one hour).
  const total = (b) => b.reduce((t, n) => t + (Number.isInteger(n) ? n : 0), 0);
  const here = a.here.map((r) => '<div class="hm-act-row" title="' + esc(r.label + ': calls to The Curator per hour') + '"><span class="hm-act-name">' + esc(r.label) + '</span>'
    + activityBars({ label: r.label + ', calls per hour, last 24 hours', unit: 'calls', buckets: hours(r.buckets), width: 360, height: 20 })
    + '<span class="hm-act-saves hm-act-unit">' + esc(fmtCount(total(r.buckets)) + (total(r.buckets) === 1 ? ' call' : ' calls')) + '</span></div>').join('');
  const others = a.others.map((r) => '<div class="hm-act-row"><span class="hm-act-name">' + esc(r.label) + '<span class="hm-pc-line">' + esc(r.computer) + '</span></span>'
    + '<span class="hm-act-saves">' + esc(fmtCount(r.count) + (r.count === 1 ? ' save' : ' saves') + ' · ' + r.line) + '</span></div>').join('');
  // G11: the time is said under the bars (24 h ago · 12 h ago · now); the
  // two captions say where each half comes from ONCE — no second hint in
  // the section head.
  const ticks = here ? '<div class="hm-act-row hm-act-ticks" aria-hidden="true"><span class="hm-act-name"></span>'
    + '<span class="hm-act-tick-row"><span>24 h ago</span><span>12 h ago</span><span>now</span></span></div>' : '';
  return '<section class="hm-activity" aria-labelledby="hm-act-h"><div class="hm-sec-bar"><h2 class="hm-sec-head" id="hm-act-h">Activity · last 24 hours</h2></div>'
    + '<div class="hm-act">' + (here ? '<p class="hm-act-cap">This computer · from its own log of The Curator’s use</p>' + here + ticks : '')
    + (others ? '<p class="hm-act-cap">Other computers · from their saves, as of their last backup</p>' + others : '') + '</div></section>';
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
  // v4.12.1 (owner F1): the backup chip beside the header line — "● N changes
  // not backed up · Back up now" (secondary; ◆ only for a real need, whose
  // row is in Needs you). In both modes: a state is never Pro-only.
  const chip = m.chip && Number.isInteger(m.chip.count) && m.chip.count > 0
    ? '<span class="hm-backup-chip" data-hm-backup-count="' + m.chip.count + '" data-state="' + (m.chip.kind === 'needs-you' ? 'needs-you' : 'waiting') + '" data-never-pro>'
      // Fix round 1 (audit low F9): the state is said to a screen reader too,
      // and a change of it is announced politely (the words are a live region).
      + '<span class="hm-backup-chip-word" role="status" aria-live="polite">' + markerShape(m.chip.kind === 'needs-you' ? 'needs-you' : 'waiting', 12)
      + (m.chip.kind === 'needs-you' ? '<span class="visually-hidden">Backup needs you: </span>' : '') + esc(m.chip.words) + '</span>'
      + button({ kind: 'secondary', size: 'sm', label: BACK_UP_NOW, id: 'hm-back-up-now', attrs: { 'data-hm-act': 'back-up-now' } }) + '</span>'
    : '';
  const statusMark = chip;
  const loadingNeeds = m.loading
    ? '<section class="hm-needs" aria-busy="true"><h2 class="hm-sec-head">Needs you</h2><div class="hm-sk">' + skeletonRows(1) + '<span class="visually-hidden">Reading what needs you…</span></div></section>'
    : (needs.length ? needsList(needs) : (() => {
      // Reaudit N1: never a ✓ over sources the app has not read.
      // Screen note C4 (v4.12.0): the empty list's line sits in the needs
      // place, under its own head — never a line floating between sections.
      const cl = homeClearLine(m.cards);
      return '<section class="hm-needs hm-needs-clear" aria-label="Needs you"><h2 class="hm-sec-head">Needs you</h2>'
        + '<p class="hm-clear" data-hm-clear="' + cl.kind + '">' + mark(cl.kind, cl.word) + '</p></section>';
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
    // Fluency (P7-12): the this-computer line's place is held while it is read,
    // so its arrival never moves the page.
    // The held place has the line's OWN shape (.cn-line, with a Rename-sized
    // word), so the real line lands without moving the page (a 5 px shift
    // measured on the real routes, fix round 1).
    subline: typeof m.subline === 'string' && m.subline ? m.subline
      : (m.loading || m.sublineWait ? '<p class="cn-line hm-sub-wait" aria-hidden="true">' + icon('computer', { size: 14 }) + '<span class="cn-line-k">This computer:</span> <strong class="cn-line-name">Mac</strong> <span class="cn-line-rename">Rename</span></p>' : ''),
    // h1: the picture first (Who is working where), then Needs you, the cards.
    // While loading, its place is held by a skeleton of the same size.
    body: '<div class="hm-body">' + (m.loading ? presenceWait() : presenceHtml(m.presence, { pro, backup: m.backupLine }) + (pro ? activityHtml(m.activity) : ''))
      + loadingNeeds + missing + cards + flow + '</div>',
    after: quietLine({ path: (m.folder || 'your knowledge folder') + ' · plain markdown, yours', kind: 'markdown',
      proHint: pro ? '' : 'More in Pro <button type="button" class="kit-link" data-hm-act="pro-on">Turn on Pro</button>' }),
  });
  const p = primaryCount(html);
  if (p > 1) throw new Error('home: one primary per view (got ' + p + ')');
  return '<div class="hm-page">' + html + '</div>';
}
