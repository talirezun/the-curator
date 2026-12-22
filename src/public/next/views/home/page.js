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
import { markerShape, stateDoor, inUseNowMark } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { brainTile } from '../../shared/brains.js';
import { activityBars } from '../../shared/viz.js';
import { mapHtml } from './map.js';
import { doorKey, canonJson } from './map-model.js';
import { objectPage } from '../../shared/object-page.js';
import { primaryCount, quietLine } from '../../shared/bands.js';
import { count } from '../../shared/labels.js';
import { skeletonRows } from '../../shared/skeleton.js';
import { fmtCount } from '../../shared/format.js';
import { CHECK_AGAIN, BACK_UP_NOW } from '../../shared/verbs.js';
import { setupDoor, needSaid } from '../projects/doors.js';
import { PRO_VIEW_HINT, PRO_VIEW_TURN_ON } from '../../shared/words.js';
import { BRAIN_NAMES, HOME_BRAINS, needsCount, homeClearLine, PRESENCE_WORDS, PRESENCE_LEGEND, NOT_NOW, LEVEL_TITLES, ORCHESTRATOR_TAG, PRESENCE_CAPS } from './model.js';
import { KEPT_IN_STEP, HOME_WORDS, HOME_U3, LAST_CHECK_HOW } from '../../shared/words.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function mark(kind, text) {
  const k = kind === 'none' ? 'off' : kind;
  return '<span class="kit-mk kit-mk-' + k + ' hm-mk" data-state="' + k + '">' + markerShape(k) + '<span class="kit-mk-word">' + esc(text) + '</span></span>';
}

/** One needs-you row's button: its kind decides the press; the first is primary. */
function fixButton(it) {
  const f = it.fix;
  // v4.17.0 (A8, s05b): a door into Setup — secondary sm, one per need.
  if (f.kind === 'door') return setupDoor(f.door, { label: f.label, id: 'hm-fix-' + String(it.key).replace(/[^A-Za-z0-9_-]/g, '-'), attrs: needSaid(it.title) });
  // v4.19.0: a Team project's row (`page`) opens the project's Tasks tab like a tasks row: at the task, the role offer or the change it names.
  const attrs = { 'data-hm-act': f.kind === 'page' ? 'tasks' : f.kind, 'data-hm-key': it.key };
  if (f.kind === 'send' || f.kind === 'review') attrs['data-hm-target'] = String(f.target);
  if (f.kind === 'open' || f.kind === 'fix-next' || f.kind === 'tasks' || f.kind === 'page') { attrs['data-hm-domain'] = f.target.domain; attrs['data-hm-project'] = f.target.project; }
  // v4.18.0: Review… opens the project's Tasks tab at the task that waits.
  if ((f.kind === 'tasks' || f.kind === 'page') && f.target.task) attrs['data-hm-task'] = f.target.task;
  if (f.kind === 'page' && f.target.plan) attrs['data-hm-plan'] = '1';
  if (f.kind === 'page' && f.target.held) attrs['data-hm-held'] = f.target.held;
  return button({ kind: it.primary ? 'primary' : 'secondary', size: 'sm', label: f.label, paid: f.kind === 'send' && f.paid ? f.paid : undefined,
    id: 'hm-fix-' + String(it.key).replace(/[^A-Za-z0-9_-]/g, '-'), attrs });
}

/** v4.13.0 (N-8): "Not now · back in 3 days" — a quiet press on a SNOOZABLE
 *  row only (the model decides; a Backup need, a send, a failure never). */
function notNowButton(it) {
  if (!it.snoozable) return '';
  return button({ kind: 'quiet', size: 'sm', label: NOT_NOW, icon: 'clock',
    id: 'hm-snooze-' + String(it.key).replace(/[^A-Za-z0-9_-]/g, '-'), attrs: { 'data-hm-act': 'snooze', 'data-hm-key': it.key } });
}

/** The snoozed line under the list: "2 snoozed · back Tue 8 Dec  ‹what›  Show".
 *  Snoozed needs leave the ◆ counts but stay visible (N-8), in both modes. */
export function snoozedLineHtml(line) {
  if (!line) return '';
  return '<p class="hm-snoozed" data-hm-snoozed="' + line.count + '" data-never-pro>' + icon('clock', { size: 14 })
    + '<span class="hm-snoozed-count">' + esc(line.words) + '</span>'
    + (line.what ? '<span class="hm-snoozed-what">' + esc(line.what) + '</span>' : '')
    + '<button type="button" class="kit-link hm-snoozed-show" id="hm-snoozed-show" data-hm-act="snoozed-show">Show</button></p>';
}

function needRowHtml(it, fixHtml, detailHtml, state = 'needs-you') {
  return '<li class="hm-need' + (state === 'needs-you' ? '' : ' hm-need-snoozed') + '" data-state="' + state + '" data-brain="' + esc(it.brain) + '" data-need="' + esc(it.key) + '"' + (it.snoozable ? ' data-snoozable="1"' : '') + '>' +
    (it.brain === 'backup' || it.brain === 'setup' ? '<span class="kit-brain-tile hm-backup-tile" aria-hidden="true">' + icon(it.brain === 'setup' ? (it.key === 'setup:get-started' ? 'key' : 'gear') : 'sync', { size: 15 }) + '</span>' : brainTile(it.brain)) +
    '<span class="hm-need-text"><span class="hm-need-title">' + esc(it.title) + '</span>' +
      '<span class="hm-need-detail"><span class="hm-need-brain">' + esc(BRAIN_NAMES[it.brain]) + '</span>' + detailHtml + '</span></span>' +
    '<span class="hm-need-fix">' + fixHtml + '</span></li>';
}

function needsList(items, snoozed) {
  if (!items.length) return '';
  // M8: the quiet Setup row ("Not yet") is drawn off, never ◆.
  const rows = items.map((it) => needRowHtml(it, fixButton(it) + notNowButton(it), it.detail ? ' · ' + esc(it.detail) : '', it.quiet ? 'off' : 'needs-you')).join('');
  return '<section class="hm-needs" data-state="needs-you" aria-label="Needs you">' +
    '<h2 class="hm-sec-head">Needs you ' + count(needsCount(items), { need: true }) + '</h2>' +
    '<ul class="hm-needs-list">' + rows + '</ul>' + snoozedLineHtml(snoozed) + '</section>';
}


/**
 * v4.17.1 (package UI, A31; C1–C6): the needs in THREE levels — red "An
 * agent can't work", amber "Needs you", grey "When you have time". One row
 * per project or agent; every Fix in Setup is secondary (the level carries
 * the urgency, DESIGN.md's verb map); a row's title is the project's or the
 * agent's name. Each level's count is said once, in its head.
 */
const LEVEL_MARK = { red: 'error', amber: 'needs-you', grey: 'update' };
function levelRowHtml(it, lv) {
  const fix = fixButton({ ...it, primary: false });
  const tile = it.brain === 'setup' || it.brain === 'backup'
    ? '<span class="kit-brain-tile hm-backup-tile" aria-hidden="true">' + icon(it.brain === 'setup' ? 'key' : 'sync', { size: 15 }) + '</span>' : brainTile(it.brain);
  return '<li class="hm-need" data-state="' + (lv === 'red' ? 'error' : lv === 'amber' ? 'needs-you' : 'update') + '" data-level="' + lv + '" data-brain="' + esc(it.brain) + '" data-need="' + esc(it.key) + '"' +
    (it.setup ? ' data-opens-setup="1"' : '') + (it.snoozable ? ' data-snoozable="1"' : '') + '>' + tile +
    '<span class="hm-need-text"><span class="hm-need-title">' + esc(it.title) + '</span>' +
      (it.detail ? '<span class="hm-need-detail">' + esc(it.detail) + '</span>' : '') + '</span>' +
    '<span class="hm-need-fix">' + fix + notNowButton(it) + '</span></li>';
}
export function levelsHtml(levels, snoozed, only) {
  const lv = levels || {};
  const any = ['red', 'amber', 'grey'].some((k) => Array.isArray(lv[k]) && lv[k].length);
  if (!any) return '';
  // v4.21.0 (Home's order): red and amber first; "When you have time" after the brain cards.
  const kinds = Array.isArray(only) ? only : ['red', 'amber', 'grey'];
  return kinds.map((k) => {
    const rows = Array.isArray(lv[k]) ? lv[k] : [];
    if (!rows.length) return '';
    const n = k === 'grey' ? rows.length : needsCount(rows);
    const cnt = '<span class="hm-lvl-count" data-level="' + k + '">' + markerShape(LEVEL_MARK[k], 10) + fmtCount(n) + '</span>';
    return '<section class="hm-needs hm-lvl hm-lvl-' + k + '" data-level="' + k + '" data-state="' + (k === 'red' ? 'error' : k === 'amber' ? 'needs-you' : 'update') + '" aria-label="' + esc(LEVEL_TITLES[k]) + '">' +
      '<h2 class="hm-sec-head">' + esc(LEVEL_TITLES[k]) + ' ' + cnt + '</h2>' +
      '<ul class="hm-needs-list">' + rows.map((it) => levelRowHtml(it, k)).join('') + '</ul>' + (k === 'grey' || (k === 'amber' && !(lv.grey || []).length) ? snoozedLineHtml(snoozed) : '') + '</section>';
  }).join('');
}

/** The snoozed drawer's body (Show): each snoozed need, its day, Show again. */
export function snoozedDrawerBody(list, fmtDay) {
  const rows = (Array.isArray(list) ? list : []).map((it) => needRowHtml({ ...it, snoozable: false },
    button({ kind: 'secondary', size: 'sm', label: 'Show again', id: 'hm-unsnooze-' + String(it.key).replace(/[^A-Za-z0-9_-]/g, '-'),
      attrs: { 'data-hm-unsnooze': it.snoozeKey } }),
    ' · back ' + esc(fmtDay(it.until) || 'later'), 'off')).join('');
  return '<p class="kit-drawer-lede">Out of the ◆ count on this computer until the day shown — sooner if they change.</p>'
    + '<ul class="hm-needs-list hm-snoozed-list">' + rows + '</ul>';
}


/** A project's own page, at the task, the request or the held change it names (the Needs you row's press). */
function pageAttrs(t) {
  return { 'data-hm-act': 'tasks', 'data-hm-domain': t.domain, 'data-hm-project': t.project, ...(t.task ? { 'data-hm-task': t.task } : {}), ...(t.plan ? { 'data-hm-plan': '1' } : {}), ...(t.held ? { 'data-hm-held': t.held } : {}) };
}

/** v4.22.0 (B2 F7): what a card's row opens: the domain, the Shared Brain or the project it names. */
function openAttrs(brain, r) {
  if (brain === 'you') return { 'data-hm-act': 'review', 'data-hm-target': r.key };
  if (brain === 'team') return { 'data-hm-act': 'team-brain', 'data-hm-target': r.key };
  return { 'data-hm-act': 'open', 'data-hm-domain': r.target.domain, 'data-hm-project': r.target.project };
}
const attrText = (a) => Object.entries(a).map(([k, v]) => ' ' + k + '="' + esc(v) + '"').join('');

function card(brain, c, loading, all) {
  const name = BRAIN_NAMES[brain];
  const head = '<header class="hm-card-head">' + brainTile(brain) + '<h2 class="hm-card-title">' + esc(name) + '</h2>' +
    (brain === 'agents' ? infoTip({ id: 'hm-agents-info', key: 'home.agents-brain' }) : '') +
    // v4.21.0: no Open here — the map's brain node is the one door to each brain.
    '</header>';
  if (loading) return '<article class="hm-card" data-brain="' + brain + '" aria-busy="true">' + head + skeletonRows(3) + '</article>';
  const shown = all && c.rest ? c.rows.concat(c.rest) : c.rows;
  const rows = c.rows.length
    ? shown.map((r) => '<div class="hm-row"><span class="hm-row-ic" aria-hidden="true">' + icon(brain === 'you' ? 'domain' : brain === 'team' ? 'team' : 'project', { size: 15 }) + '</span>' +
        '<span class="hm-row-text hm-row-open" role="link" tabindex="0" id="hm-card-open-' + esc(String(r.key).replace(/[^A-Za-z0-9_-]/g, '-')) + '"' + attrText(openAttrs(brain, r)) + '><span class="hm-row-title" title="' + esc(r.title) + '">' + esc(r.title) + '</span>' + (r.sub ? '<span class="hm-row-sub" title="' + esc(r.sub) + '">' + esc(r.sub) + '</span>' : '') + '</span>' +
        // v4.19.1 (F47): a project's word that has a fix is the press to it.
        stateDoor(mark(r.kind, r.word), r.door || null, { word: r.word, about: r.title, id: 'hm-card-door-' + r.key, ...(r.page ? { attrs: pageAttrs(r.page), act: 'open the project' } : {}) }) + '</div>').join('')
      + (c.more && !all ? '<p class="hm-more">' + button({ kind: 'quiet', size: 'sm', label: 'and ' + fmtCount(c.more) + ' more', id: 'hm-more-' + brain, attrs: { 'data-hm-act': 'more', 'data-hm-brain': brain } }) + '</p>' : '')
    : '<p class="hm-empty">' + esc(c.empty) + '</p>';
  return '<article class="hm-card" data-brain="' + brain + '">' + head + rows + '</article>';
}


/** The ⓘ of "Who is working where" (CONTRACT §9, `home.presence`). */
function tipOr(id) {
  return infoTip({ id, key: 'home.presence' });
}

const MONO = (label) => String(label || '?').split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

/** "○ open now" — the off ring in the neutral grey, the live word beside it
 *  (v4.13.0, N-4: its connection runs here, it is not asking yet). */
function openNowMark() {
  return '<span class="kit-mk kit-mk-off hm-mk-open" data-state="off" data-open="1">' + markerShape('off', 12)
    + '<span class="kit-mk-word">' + esc(PRESENCE_LEGEND[1].word) + '</span></span>';
}
/** A row's state on the right: ● in use now · ○ open now · used ‹age›. */
function stateHtml(c) {
  if (c.live) return '<span class="hm-pc-state">' + inUseNowMark() + '</span>';
  if (c.open) return '<span class="hm-pc-state">' + openNowMark() + '</span>';
  return c.used ? '<span class="hm-pc-state hm-pc-used" data-used="1">' + esc(c.used) + '</span>' : '';
}

/** One harness / chat app on this computer: a mono tile, its name, its line
 *  (place · project · what its saves prove), the Claude app's chat as a quiet
 *  sub-line, and its state (v4.13.0 m1). */
function chipHtml(c) {
  return '<li class="hm-pc-chip' + (c.live ? ' is-live' : '') + '" data-presence="' + esc(c.id) + '" data-pc-state="' + esc(c.state || '') + '"' + (c.chat ? ' data-chat-app="1"' : '') + agentAttr(c) + '>'
    + '<span class="hm-pc-mono" aria-hidden="true">' + esc(c.mono || MONO(c.label)) + '</span>'
    + '<span class="hm-pc-text">' + nameHtml(c) + (c.line ? '<span class="hm-pc-line">' + esc(c.line) + '</span>' : '')
    + (c.sub ? '<span class="hm-pc-line hm-pc-sub" data-chat-line="1">' + esc(c.sub) + '</span>' : '') + taskHtml(c.task) + '</span>'
    + stateHtml(c) + '</li>';
}

// ── v4.18.0 (contract §7, §8; pictures 01, 01b, 01c) ─────────────────────
/** The agent a row draws (`<scope>/<machine>`), so a travelling task finds it. */
function agentAttr(c) {
  return ' data-pc-agent="' + esc(c.agent || '') + '" data-pc-harness="' + esc(c.id || '') + '"';
}
/** The name, and the ONE neutral Orchestrator tag (the "this computer" tag's part; never a marker, never a colour). */
function nameHtml(c) {
  return '<span class="hm-pc-name">' + esc(c.label) + (c.orch ? ' <span class="hm-pc-tag hm-pc-orch" data-pc-orch="1">' + esc(ORCHESTRATOR_TAG) + '</span>' : '') + '</span>';
}
/** The task an agent is on: its state's shape, its id, its title, its state word. One line. */
export function taskHtml(t) {
  if (!t) return '';
  return '<span class="hm-pc-task" data-k="' + esc(t.kind) + '" data-task="' + esc(t.id) + '" data-task-state="' + esc(t.state) + '">' + markerShape(t.kind, 12)
    + '<b>' + esc(t.id) + '</b><span class="hm-pc-task-t">' + esc((t.verb ? t.verb + ' ' : '') + t.title) + '</span>'
    + '<span class="hm-pc-task-w">' + esc(t.word) + '</span></span>';
}

/** The legend under the picture (m1): each live word once, with its meaning. */
function legendHtml(m) {
  const mk = (st) => (st === 'in-use-now' ? markerShape('waiting', 10) : st === 'open-now' ? markerShape('off', 10) : '');
  const t = m && m.legendTask;
  // v4.18.0 (picture 01): while orchestration is on, the legend says what the picture shows —
  // in use now, a task line, kept in step — and nothing else.
  const items = t ? PRESENCE_LEGEND.filter((x) => x.state === 'in-use-now') : PRESENCE_LEGEND;
  return '<p class="hm-pc-legend" data-pc-legend="1">' + items.map((x) => '<span class="hm-pc-legend-item">' + mk(x.state)
    + '<strong>' + esc(x.word) + '</strong> <span>' + esc(x.means) + '</span></span>').join('')
    // v4.18.0: a task line, explained with a REAL one on screen; the lane's word when a computer is kept in step.
    + (t ? '<span class="hm-pc-legend-item" data-pc-legend-task="1">' + markerShape(t.kind, 10) + '<strong>' + esc(t.id) + '</strong> <span>the task an agent is on</span></span>' : '')
    + (m && m.lane ? '<span class="hm-pc-legend-item" data-pc-legend-lane="1">' + icon('curator', { size: 13 }) + '<strong>' + esc(KEPT_IN_STEP) + '</strong> <span>arrives from your other computer within about 2 min, while The Curator is open there</span></span>' : '')
    + '</p>';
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
    // v4.21.0 (scale): the harnesses not active now are ONE line, never a row each.
    + (m.moreLine ? '<p class="hm-pc-idle" data-pc-more="1">' + esc(m.moreLine) + '</p>' : '')
    + (m.idleLine ? '<p class="hm-pc-idle">' + esc(m.idleLine) + '</p>' : '')
    // E2 (fix round 2): the log's reach is the presence ⓘ's, never a footnote here.
    + '</article>';
  // Screen note C6 (v4.12.0): "we only know what it saved" is the node's ⓘ
  // (home.other-computer), not a line of prose under it.
  const savesHtml = (list) => '<ul class="hm-pc-chips">' + list.map((s) => '<li class="hm-pc-chip" data-saved="1"' + (s.open ? ' data-open-at-backup="1"' : '') + agentAttr(s) + '><span class="hm-pc-mono" aria-hidden="true">' + esc(s.mono || MONO(s.label)) + '</span>'
    + '<span class="hm-pc-text">' + nameHtml(s) + '<span class="hm-pc-line">' + esc(s.line) + '</span>' + taskHtml(s.task) + '</span></li>').join('') + '</ul>';
  // ONE node shape for a computer and a person (picture 09): its icon, its name, when it was last heard from.
  const node = (c, o2) => '<article class="hm-pc-node" ' + o2.attr + ' aria-label="' + esc(c.name) + '">'
    // v4.12.1 (owner F2): the ⓘ is held WITH its "as of" words (one group that
    // does not break), so it never wraps onto a line of its own.
    + '<header class="hm-pc-head">' + icon(o2.icon, { size: 15 }) + '<strong class="hm-pc-title">' + esc(c.name) + '</strong>'
    + (c.asOf ? '<span class="hm-pc-asof-wrap' + (c.lane ? ' hm-pc-instep' : '') + '">' + (c.lane ? icon('curator', { size: 13 }) : '') + '<span class="hm-pc-asof">' + esc(c.asOf) + '</span>'
      + o2.tip + '</span>' : '') + '</header>'
    + (c.saves.length ? savesHtml(c.saves) : c.known === false ? '' : '<p class="hm-pc-empty">' + esc(PRESENCE_WORDS.noSaveThere) + '</p>')
    // v4.19.0 (F7): a computer nobody named says what to do about it.
    + (c.hint && c.known === false ? '<p class="hm-pc-idle" data-hm-unconfirmed="1">' + esc(c.hint) + '</p>' : '')
    + (c.hint && c.known !== false ? '<p class="hm-pc-idle" data-hm-unnamed="1">' + esc(c.hint) + '</p>' : '')
    // N-5: that computer's own setting, as of its backup — never "live".
    + (c.auto ? '<p class="hm-pc-idle hm-pc-auto" data-hm-auto-there="1">' + esc(c.auto) + '</p>' : '')
    + '</article>';
  // v4.21.0 (scale): at most PRESENCE_CAPS.computers boxes; the rest are ONE line of names.
  const restPcs = m.others.slice(PRESENCE_CAPS.computers);
  const morePcs = restPcs.length ? '<p class="hm-pc-idle" data-pc-more-computers="' + restPcs.length + '">' + esc('+' + restPcs.length + ' more ' + (restPcs.length === 1 ? 'computer' : 'computers') + ' · ' + restPcs.map((c) => c.name).join(', ')) + '</p>' : '';
  const computers = m.others.slice(0, PRESENCE_CAPS.computers).map((c, i) => node(c, { attr: 'data-computer="' + esc(c.key || '') + '"', icon: 'computer', // While the lane is on its time is a last CHANGE, which can be old: the ⓘ says how it catches up.
    tip: infoTip({ id: 'hm-pc-info-' + i, key: 'home.other-computer', detail: m.connection.state === 'off' ? undefined : LAST_CHECK_HOW }) })).join('');
  const line = (t, mk) => '<span class="hm-pc-line' + (mk ? ' hm-pc-link-lane' : '') + '">' + (mk ? icon('curator', { size: 13 }) : '') + esc(t) + '</span>';
  const linkNode = (ic, title, lines, attr = '') => '<div class="hm-pc-link"' + attr + '><span class="hm-pc-link-node">' + icon(ic, { size: 14 }) + '<span><strong>' + esc(title) + '</strong>' + lines + '</span></span></div>';
  // v4.19.0 (pictures 01, 09): each way to travel stands beside what travels on it. Your backup: where it
  // is, how the connection stands (shared/arrivals.js) and, while it is off, the ONE door to keeping the
  // computers in step. While it is stopped its sentence is the Needs-you row's, so the node only says that it is.
  const c0 = m.connection;
  const link = m.backupConnected || o.link
    ? linkNode('sync', 'Your backup', (o.link ? line(o.link.where) + (o.link.when ? line(o.link.when) : '') : '') + line(c0.state === 'stopped' ? HOME_U3.nodeStopped : c0.node, c0.state !== 'off' && c0.state !== 'stopped')
      + (c0.door ? '<span class="hm-pc-door">' + setupDoor({ section: c0.door.section, item: c0.door.item, flow: c0.door.flow }, { id: 'hm-keep-in-step', label: c0.door.label }) + '</span>' : ''), ' data-pc-connection="' + esc(c0.state) + '"') : '';
  const route = (linkHtml, nodes, key) => '<div class="hm-pc-route"' + (key ? ' data-pc-route="' + esc(key) + '"' : '') + '>' + linkHtml + '<div class="hm-pc-others">' + nodes + '</div></div>';
  let at = 0;
  const routes = (computers ? route(link, computers + morePcs) : '') + m.teamRoutes.map((t) => route(
    t.known ? linkNode('team', t.title, line(HOME_WORDS.teamBoxDetail) + (o.pro && t.repo ? line('GitHub · ' + t.repo) : '') + (t.checked ? line(t.checked, true) : ''), ' data-pc-team="1"') : '',
    t.people.map((x) => node(x, { attr: 'data-person="' + esc(x.key) + '"', icon: 'person', tip: infoTip({ id: 'hm-pp-info-' + at++, key: 'home.other-person' }) })).join(''), t.key)).join('');
  return '<section class="hm-presence" aria-labelledby="hm-presence-h">'
    + '<div class="hm-sec-bar"><h2 class="hm-sec-head" id="hm-presence-h">' + esc(PRESENCE_WORDS.head) + '</h2>' + tipOr('hm-presence-info')
    // v4.19.0 (F3): no line at the right: every head says "live", "as of …" or "last change …" itself.
    + '</div>'
    // v4.18.0 (§7, §8): ONE wire layer under the nodes (drawn from the real boxes by
    // views/home/motion.js); a travelling task is a token over it, only on a real event.
    + '<div class="hm-pc-map' + (routes ? '' : ' is-alone') + (m.hasTasks ? ' has-tasks' : '') + '">'
    + (routes ? '<svg class="hm-pc-wires" aria-hidden="true" focusable="false"></svg>' : '')
    + here + (routes ? '<div class="hm-pc-routes">' + routes + '</div>' : '') + legendHtml(m) + '</div></section>';
}

/** The presence picture's place while Home reads (no layout shift on arrival). */
function presenceWait() {
  return '<section class="hm-presence" aria-busy="true"><div class="hm-sec-bar"><h2 class="hm-sec-head">' + esc(PRESENCE_WORDS.head) + '</h2>' + tipOr('hm-presence-info') + '</div>'
    + '<div class="hm-pc-map hm-pc-wait">' + skeletonRows(3) + '<span class="visually-hidden">Reading who is working where…</span>' + legendHtml(null) + '</div></section>';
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
  // The Setup release: "Setup · N of M ready" (first-run discovery; the rail's
  // Setup entry is the permanent door). Gone once every counted section is ready.
  // v4.17.0 (storyboard s05b, SIMPLIFY #1): no Setup chip — the rail's Setup
  // is the one door; a not-ready required section is a Needs-you row.
  const actions =
    button({ kind: 'secondary', label: 'Ask', icon: 'chat', id: 'hm-ask', attrs: { 'data-hm-act': 'ask' } }) +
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
      + (m.chip.kind === 'needs-you' ? '<span class="visually-hidden">Backup needs you: </span>' : '') + esc(m.chip.words) + '</span>' + (m.chip.auto ? '<button type="button" class="kit-link hm-backup-auto" id="hm-auto-backup" data-hm-act="auto-backup">' + esc(m.chip.auto) + '</button>' : '')
      // SIMPLIFY #5: ONE Back up now per screen — the Needs-you row's when it has one.
      + (needs.some((n) => n && n.fix && n.fix.kind === 'back-up-now') ? '' : button({ kind: 'secondary', size: 'sm', label: BACK_UP_NOW, id: 'hm-back-up-now', attrs: { 'data-hm-act': 'back-up-now' } })) + '</span>'
    : '';
  // The same changes are never said twice: while a Needs-you row holds them (with the press), the chip is away.
  const statusMark = needs.some((n) => n && (n.key === 'backup:stale-changes' || n.key === 'backup:never-backed-up')) ? '' : chip;
  const loadingNeeds = m.loading
    ? '<section class="hm-needs" aria-busy="true"><h2 class="hm-sec-head">Needs you</h2><div class="hm-sk">' + skeletonRows(1) + '<span class="visually-hidden">Reading what needs you…</span></div></section>'
    : (m.levels && levelsHtml(m.levels, m.snoozed)) ? levelsHtml(m.levels, m.snoozed, ['red', 'amber']) : (needs.length && !m.levels ? needsList(needs, m.snoozed) : (() => {
      // Reaudit N1: never a ✓ over sources the app has not read.
      // Screen note C4 (v4.12.0): the empty list's line sits in the needs
      // place, under its own head — never a line floating between sections.
      const cl = homeClearLine(m.cards);
      return '<section class="hm-needs hm-needs-clear" aria-label="Needs you"><h2 class="hm-sec-head">Needs you</h2>'
        + '<p class="hm-clear" data-hm-clear="' + cl.kind + '">' + mark(cl.kind, cl.word) + '</p>' + snoozedLineHtml(m.snoozed) + '</section>';
    })());
  const missing = Array.isArray(m.missing) && m.missing.length
    ? '<p class="hm-quiet">' + esc(m.missing.map((b) => BRAIN_NAMES[b]).join(' and ')) + ' could not be read just now, so ' + (m.missing.length === 1 ? 'it adds' : 'they add') + ' nothing to this list. <button type="button" class="kit-link" data-hm-act="retry">' + esc(CHECK_AGAIN) + '</button></p>'
    : '';
  const cards = '<div class="hm-cards">' + HOME_BRAINS.map((b) => card(b, (m.cards && m.cards[b]) || { rows: [], more: 0, empty: '' }, !!m.loading, !!(m.allRows && m.allRows.has(b)))).join('') + '</div>';
  // v4.21.0: "When you have time" goes after the brain cards (Home's order: what needs me → what is
  // happening now → how it all connects → what is in it → what can wait).
  const later = !m.loading && m.levels ? levelsHtml(m.levels, m.snoozed, ['grey']) : '';
  // v4.21.0: How your knowledge moves, in Simple and Pro (it carries states and doors). A node whose
  // door another control on this screen already holds (a Needs-you row, the backup chip) is not a door.
  const presenceBlock = m.loading ? presenceWait() : presenceHtml(m.presence, { pro, link: m.backupLink }) + (pro ? activityHtml(m.activity) : '');
  const before = loadingNeeds + missing + later + statusMark + presenceBlock;
  const taken = new Set();
  before.replace(/data-setup-door="([^"]*)"/g, (x, j) => { try { taken.add('setup:' + canonJson(JSON.parse(j.replace(/&quot;/g, '"').replace(/&amp;/g, '&')))); } catch { /* not a door */ } return x; });
  before.replace(/data-hm-act="([^"]*)"((?:\s+data-hm-[a-z]+="[^"]*")*)/g, (x, act, rest) => {
    const at = (k) => { const r = new RegExp('data-hm-' + k + '="([^"]*)"').exec(rest); return r ? r[1] : ''; };
    taken.add('act:' + [act, at('brain'), at('target')].join('|')); return x; });
  const flow = m.map && !m.loading ? mapHtml({ ...m.map, nodes: m.map.nodes.map((n) => (n.door && taken.has(doorKey(n.door)) ? { ...n, door: null } : n)) }) : '';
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
    // v4.21.0 (owner-approved order): Needs you → Who is working where → Activity (Pro) → How your
    // knowledge moves → the three brains → When you have time.
    body: '<div class="hm-body">' + loadingNeeds + missing + presenceBlock + flow + cards + later + '</div>',
    after: quietLine({ path: (m.folder || 'your knowledge folder') + ' · plain markdown, yours', kind: 'markdown',
      // v4.15.1 (cold gate): "More in Pro · Turn on Pro" read as a paid upgrade;
      // the words say it is a free view (shared/words.js, one source).
      proHint: pro ? '' : esc(PRO_VIEW_HINT) + ' <button type="button" class="kit-link" data-hm-act="pro-on" aria-label="Turn on Pro view">' + esc(PRO_VIEW_TURN_ON) + '</button>' }),
  });
  const p = primaryCount(html);
  if (p > 1) throw new Error('home: one primary per view (got ' + p + ')');
  return '<div class="hm-page">' + html + '</div>';
}
