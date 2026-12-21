// views/setup/page.js — THE SETUP PANEL's markup (v4.17.0, package F;
// pictures s01–s08, p0–p4, q3, r1, r3).
//
// DOM-FREE: returns strings, so scripts/test-setup-panel-v2.js renders it in
// Node in both layouts and runs the never-Pro-only guard over it.
//
// Built from the kit only: the row (shared/row.js) for a thing you OPEN, the
// drawer group (shared/drawer.js) for a thing with a state and ≤ 1 action,
// the fold (renderFoldRow), stepsRail (in the flows), progressRingHtml,
// marker/markerShape, brainTile, button / linkButton / infoTip, the kit's
// `cn-field` for a text field. The `su-*` classes are this panel's own
// (views/setup/setup.css): the dock, a section card, choice cards, the picker.
//
// NEVER PRO-ONLY: a refusal, a fallback notice, every outcome and every line a
// flow says carry `data-never-pro` and are drawn in BOTH layouts; Pro adds
// facts (paths, ids, the full summary words), never a control Simple lacks.

import { button, iconButton, infoTip, linkButton } from '../../shared/button.js';
import { marker, markerShape } from '../../shared/status.js';
import { brainTile } from '../../shared/brains.js';
import { icon } from '../../shared/icons.js';
import { githubPageHtml } from './github.js';
import { drawerGroup, drawerSection, drawerNote } from '../../shared/drawer.js';
import { progressRingHtml } from '../../shared/progress-ring.js';
import { renderFoldRow } from '../../shared/section.js';
import { row } from '../../shared/row.js';
import { SETUP_WORDS, FOLDER_WHY, panelModel, wordsOf } from './model.js';
import { sectionList } from './items.js';
import { MARKER_WORDS } from '../../shared/status.js';
import { routeMarkHtml } from '../../shared/route-mark.js';

/** A marker in the section's or row's word when that word is on the closed list; else the kind's own word (the meta line says the rest). */
function setupMark(kind, word, o) {
  const ok = word && Object.prototype.hasOwnProperty.call(MARKER_WORDS, kind) && MARKER_WORDS[kind].indexOf(word) !== -1;
  return marker(kind, Object.assign({}, o || {}, ok ? { word } : {}));
}
import { API_KEY_WHOSE, API_KEY_WHERE, API_KEY_PROVIDERS } from '../../shared/words.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ── The panel's own live lines and pressable options (ONE place; every flow draws through these) ──
/** A live line: `tone` 'status' (polite: a copy, a waiting step) or 'alert' (a refusal). Always both layouts. */
export function liveLine(cls, text, tone, attrs) {
  const role = tone === 'alert' ? 'alert' : 'status';
  return '<p class="' + esc(cls) + '" role="' + role + '"' + (attrs || '') + '>' + text + '</p>';
}
/** A pressable option of the panel (a choice card, a picker row, a back link): one <button>. */
export function optionButton(o) {
  const radio = o.radio === true;
  return '<button type="button" class="' + esc(o.cls) + (o.on ? ' is-on' : '') + '"' + (radio ? ' role="radio" aria-checked="' + (o.on ? 'true' : 'false') + '"' : '') +
    (o.id ? ' id="' + esc(o.id) + '"' : '') + (o.act ? ' data-su-act="' + esc(o.act) + '"' : '') + (o.value !== undefined ? ' data-su-value="' + esc(o.value) + '"' : '') +
    (o.extra || '') + '>' + (o.inner || '') + '</button>';
}

const idOf = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '-');
/** A SetupTarget carried by a control (the wire parses it and opens it through setupTarget). */
export const targetAttr = (t) => (t && typeof t === 'object' ? JSON.stringify({ section: t.section, item: t.item || null, flow: t.flow || null, step: t.step || 1, args: t.args || {}, ...(t.need ? { need: t.need } : {}) }) : '');

// A33 (v4.17.1, owner decision 2026-12-14): ONE width toggle beside the ×, the
// kit's iconButton twice, pinned top right as one group. The name never changes
// ("Wide panel"); aria-pressed says the state and the icon shows it. The same
// in Simple and Pro, at every level. Below 1132 px shell.css does not draw it.
export const WIDE_WORDS = Object.freeze({ label: 'Wide panel' });
/** The head's two controls: [Wide panel] [×]. `wide` = the panel is wide now. */
export function headTools(o) {
  const x = o || {};
  const wide = x.wide === true;
  return '<div class="su-head-tools">' +
    iconButton({ icon: wide ? 'narrow' : 'widen', label: WIDE_WORDS.label, id: 'su-wide', attrs: { 'data-su-act': 'wide', 'data-su-wide-toggle': '1', 'aria-pressed': wide ? 'true' : 'false' } }) +
    iconButton({ icon: 'x', label: x.closeLabel || 'Close Setup', attrs: { 'data-su-act': 'dismiss', 'data-su-close': '1' } }) + '</div>';
}

/** The head: the still ring, the title, the next step; the computer line; the dots. */
export function headHtml(m, o) {
  const opts = o || {};
  const f = m.fig;
  const close = headTools({ wide: opts.wide, closeLabel: SETUP_WORDS.dismiss });
  // A door opened Setup beside a page (q3, s02): ONE sticky line, so the page keeps its context.
  if (opts.door) {
    return '<header class="su-head su-head-line" data-su-head="door">' +
      (f.known && f.counted > 0 ? miniRingHtml({ counted: f.counted, ready: f.ready, size: 20, className: 'su-chip-ring' }) : '') +
      '<h2 class="su-title" id="su-title" tabindex="-1">' + esc(m.title) + '</h2>' +
      '<p class="su-next" data-never-pro>' + esc(m.next) + '</p>' + close + '</header>';
  }
  const ring = f.known && f.counted > 0
    ? progressRingHtml({ size: 52, stages: Array.from({ length: f.counted }, (_, i) => 'Section ' + (i + 1)), stage: f.ready, stageProgress: 0,
      complete: f.done, still: true, center: 'auto', tone: 'ok', className: 'su-ring' })
    : '<span class="su-ring su-ring-empty" aria-hidden="true"></span>';
  return '<header class="su-head">' + ring +
    '<div class="su-head-text"><div class="su-title-row"><h2 class="su-title" id="su-title" tabindex="-1">' + esc(m.title) + '</h2>' +
      infoTip({ id: 'su-frame-info', key: 'onboarding.frame' }) + '</div>' +
    '<p class="su-next" data-never-pro>' + esc(m.next) + '</p></div>' + close +
  '</header>' +
  // ONE count, said once (SIMPLIFY #6): the still ring and the title; no dot row.
  // S1: Setup is about THIS computer; "Change" opens What you came for (S2).
  (f.known && m.here ? '<p class="su-count-note" data-su-here data-never-pro>' + icon('computer', { size: 13 }) + ' ' + esc(m.here.on) + ' · ' + esc(m.here.counting) + ' ' +
    '<button type="button" class="kit-link" data-kit-link id="su-goals-change" data-su-act="target" data-su-target="' + esc(targetAttr({ section: 'get-started', flow: 'goals' })) + '">' + esc(SETUP_WORDS.change) + '</button></p>' : '');
}

function sectionHead(sec, open, ctx) {
  const tile = sec.brain ? brainTile(sec.brain) : '<span class="su-n" aria-hidden="true">' + icon(sec.icon || 'spark', { size: 14 }) + '</span>';
  const ch = sec.id === 'connect' && ctx && ctx.connectHead ? ctx.connectHead : null;
  const mk = ch ? marker(ch.kind, ch.count !== undefined ? { word: ch.word, count: ch.count, countFirst: true } : { word: ch.word }) : setupMark(sec.marker.kind, sec.marker.word);
  return '<h3 class="su-sec-hh"><button type="button" class="su-sec-h" id="su-sec-' + idOf(sec.id) + '-h" aria-expanded="' + (open ? 'true' : 'false') + '"' +
    ' aria-controls="su-sec-' + idOf(sec.id) + '-b" data-su-act="toggle" data-su-id="' + esc(sec.id) + '"' + (ch ? ' data-su-head="flow"' : '') + '>' + tile +
    '<span class="su-t kit-row-text"><span class="kit-row-title">' + esc(sec.title) + (sec.optional ? '<span class="su-optional"> · ' + SETUP_WORDS.optional + '</span>' : '') + '</span>' +
      (sec.summary ? '<span class="kit-row-meta">' + esc(sec.summary) + '</span>' : '') + '</span>' +
    (ch && ch.who ? '<span class="su-who" data-never-pro>' + esc(ch.who) + ' ·</span>' : '') + mk + '</button></h3>';
}

function metaHtml(r, pro) {
  // review m6: ONE word per state in Setup — a ready item reads "Done", as its section does.
  const mk = r.markKind ? setupMark(r.markKind, r.markWord || (r.markKind === 'ready' ? 'Done' : undefined), { solo: true }) : '';
  const parts = [r.meta].filter(Boolean);
  return mk + '<span>' + esc(parts.join(' · ')) + '</span>' + (pro && r.proLine ? '<span class="su-pro-path">' + esc(r.proLine) + '</span>' : '');
}

/** A row you open → the pressable row (inside a drawer group's frame); a line with a state → the drawer line. */
function rowsHtml(rows, ctx, label) {
  const opens = rows.filter((r) => r.opens);
  const lines = rows.filter((r) => !r.opens);
  const openHtml = opens.map((r) => row({ id: 'su-it:' + r.id, icon: r.icon, title: r.title, opens: true, wrapMeta: true, metaHtml: metaHtml(r, ctx.pro), targetId: 'su-it-' + idOf(r.id) })).join('');
  const frame = (l, body) => (l ? '<section class="kit-drawer-grp" aria-label="' + esc(l) + '"><h3 class="kit-drawer-grp-h">' + esc(l) + '</h3>' + body + '</section>' : body);
  return (opens.length ? frame(label, openHtml) : '') +
    (lines.length ? drawerGroup({ label: opens.length || !label ? 'Also here' : label, rows: lines.map((r) => ({ kind: r.markKind || 'off', title: r.title, sub: r.meta,
      word: r.state === 'needs-you' ? 'Needs you' : r.markKind === 'ready' ? 'Done' : undefined,
      action: r.act && (r.act.target || r.act.href) ? { kind: 'secondary', label: r.act.words, id: 'su-line-' + idOf(r.id), attrs: actAttrs(r.act) } : undefined })) }) : '');
}
function actAttrs(a) {
  // B amendment 2: a project never saved anywhere — its act COPIES the start prompt.
  if (a.copy === 'start-prompt' && a.target && a.target.args && a.target.args.domain && a.target.args.project) {
    return { 'data-su-act': 'copy-start', 'data-su-value': a.target.args.domain + '/' + a.target.args.project };
  }
  if (a.target) return { 'data-su-act': 'target', 'data-su-target': targetAttr(a.target) };
  if (a.href) return { 'data-su-act': 'href', 'data-su-href': a.href };
  return { 'data-su-act': 'none' };
}

function listHtml(sec, ctx) {
  const lst = sectionList(sec, { pro: ctx.pro, filter: (ctx.filter || {})[sec.id], foldOpen: (ctx.foldOpen || {})[sec.id] });
  const filter = lst.filter ? '<div class="cn-field"><label class="visually-hidden" for="su-filter-' + idOf(sec.id) + '">' + SETUP_WORDS.filter + ' ' + esc(sec.title) + '</label>' +
    '<input type="search" class="cn-input" id="su-filter-' + idOf(sec.id) + '" data-su-filter="' + esc(sec.id) + '" placeholder="' + SETUP_WORDS.filter + '…" autocomplete="off" spellcheck="false" value="' + esc(lst.query) + '"></div>' : '';
  const groups = lst.groups.map((g) => {
    if (g.fold) {
      const body = rowsHtml(g.rows, ctx, g.label);
      return renderFoldRow({ key: 'su-fold-' + sec.id, open: g.fold.open, label: g.fold.words, hostClass: 'su-fold', bodyHtml: body || drawerNote(SETUP_WORDS.noMatch) });
    }
    return rowsHtml(g.rows, ctx, g.label);
  }).join('');
  return filter + groups + (lst.matchesNone ? drawerNote(SETUP_WORDS.noMatch) : '');
}

function keyWhereHtml(ctx) {
  const open = ctx.keyWhere === true;
  return '<p class="su-lead su-key-whose" data-never-pro>' + esc(API_KEY_WHOSE) + '</p>' +
    '<p class="su-acts su-key-where-row"><button type="button" class="kit-link su-key-where" id="su-key-where" data-su-act="key-where" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="su-key-list">' +
      esc(API_KEY_WHERE) + ' <span aria-hidden="true">›</span></button></p>' +
    '<ul class="su-key-list" id="su-key-list"' + (open ? '' : ' hidden') + '>' + API_KEY_PROVIDERS.map((p) =>
      '<li data-su-provider="' + esc(p.id) + '">' + linkButton({ label: p.name, href: p.href, external: true }) + '<span> · ' + esc(p.note) + '</span></li>').join('') +
      '<li class="su-key-then">Then paste it in Settings › AI model &amp; keys: <b>Add an API key</b> opens it.</li></ul>';
}

export function choiceCard(o) {
  return optionButton({ cls: 'su-card', radio: true, on: o.on, id: o.id, act: o.act, value: o.value,
    inner: '<span class="su-radio" aria-hidden="true"></span><span class="su-card-text"><b>' + esc(o.title) + '</b><span>' + esc(o.line) + '</span></span>' });
}

function sectionExtras(sec, ctx) {
  if (sec.id === 'get-started') {
    const keyOpen = sec.items.some((i) => i && i.id === 'api-key' && i.state === 'needs-you') && !ctx.agentsOnly;
    return (keyOpen ? keyWhereHtml(ctx) : '') +
      '<p class="su-agents-only" data-never-pro><span>' + esc(ctx.agentsOnly ? SETUP_WORDS.agentsOnlyOn : SETUP_WORDS.agentsOnly) + '</span>' +
      button({ kind: 'secondary', size: 'sm', label: ctx.agentsOnly ? SETUP_WORDS.agentsOnlyUndo : SETUP_WORDS.agentsOnlyPress, id: 'su-agents-only',
        attrs: { 'data-su-act': 'agents-only', 'aria-pressed': ctx.agentsOnly ? 'true' : 'false' } }) + '</p>';
  }
  if (sec.id === 'messaging' && sec.state !== 'ready') {
    return '<div class="su-cards" role="radiogroup" aria-label="How your agents send messages">' +
      choiceCard({ id: 'su-msg-copy', act: 'messaging', value: 'copy', on: ctx.messaging === 'copy', title: 'Copy messages yourself', line: 'The app writes each message for you to copy.' }) +
      choiceCard({ id: 'su-msg-agentlink', act: 'messaging', value: 'agentlink', on: ctx.messaging === 'agentlink', title: 'Messages (AgentLink)', line: 'Set up AgentLink in its own app; your agents then message each other.' }) + '</div>';
  }
  return '';
}

/** A2: "Already using The Curator on another computer?" — Yes opens Add this computer. */
export const FIRST_QUESTION = 'Already using The Curator on another computer?';
function firstQuestionHtml() {
  return '<div class="su-cards" role="group" aria-label="' + esc(FIRST_QUESTION) + '"><p class="su-lead"><b>' + esc(FIRST_QUESTION) + '</b></p>' +
    '<button type="button" class="su-card" id="su-first-yes" data-su-act="target" data-su-target="' + esc(targetAttr({ section: 'backup', item: 'backup', flow: 'add-computer' })) + '">' +
      '<span class="su-card-text"><b>Yes, add this computer</b><span>Your knowledge folder comes from your backup on GitHub; then connect an agent harness and set your project folders.</span></span></button>' +
    '<button type="button" class="su-card" id="su-first-no" data-su-act="first-no">' +
      '<span class="su-card-text"><b>No, this is my first</b><span>Start here: an API key, then your first domain.</span></span></button></div>';
}

function sectionActs(sec) {
  const acts = sec.actions.filter((a) => a && a.words && (a.target || a.href));
  if (!acts.length) return '';
  return '<p class="su-acts">' + acts.map((a) => button({ kind: 'secondary', size: 'sm', label: wordsOf(a.words, false), icon: /^new-/.test(a.id || '') ? 'plus' : undefined,
    id: 'su-act-' + idOf(sec.id) + '-' + idOf(a.id || 'act'), attrs: actAttrs({ target: a.target, href: a.href }) })).join('') + '</p>';
}

function noticeHtml(n) {
  return n ? liveLine('su-line', esc(n), 'status', ' data-never-pro data-su-notice') : '';
}

function drillHtml(sec, v, ctx) {
  const pro = ctx.pro;
  const d = v.drill;
  const out = v.outcome ? '<p class="su-outcome" role="status" data-never-pro data-su-outcome="' + esc(v.outcome.kind || 'ready') + '">' +
    marker(v.outcome.kind === 'needs-you' ? 'needs-you' : v.outcome.kind === 'waiting' ? 'waiting' : 'ready', { word: v.outcome.kind === 'needs-you' ? 'Needs you' : v.outcome.kind === 'waiting' ? 'Waiting' : 'Done', solo: true }) +
    '<span>' + esc(v.outcome.text) + '</span></p>' : '';
  if (!d || d.loading) return out + '<p class="su-lead" aria-busy="true">' + SETUP_WORDS.checking + '</p>';
  if (d.gone || d.error) return '<p class="su-refusal" role="alert" data-never-pro>' + esc(d.words || (d.gone ? 'That is no longer listed here.' : 'This could not be read just now.')) + '</p>';
  const lines = (list) => list.map((r) => ({
    kind: r.kind, icon: r.icon, title: r.title, sub: r.sub, word: r.word,
    extraHtml: r.route ? routeMarkHtml(r.route, { pro }) : '',
    // v4.18.0: the lane's "Turn off" is a quiet press that acts here (POST /api/sync/lane {on:false}).
    action: r.act && r.act.lane === 'off' ? { kind: 'quiet', label: r.act.words, id: 'su-row-' + idOf(r.id), attrs: { 'data-su-act': 'lane-off' } }
      : r.act && r.act.target ? { kind: 'secondary', label: r.act.words, id: 'su-row-' + idOf(r.id), attrs: actAttrs(r.act) } : undefined,
  }));
  const idle = v.idle ? '<p class="su-gloss" data-never-pro>' + esc(d.title + ' is not in use here, so nothing here needs you.') + '</p>' : '';
  const folderWhy = d.kind === 'project' && d.rows.some((r) => r.id === 'folder' && r.state === 'needs-you') ? '<p class="su-gloss su-folder-why" data-never-pro>' + esc(FOLDER_WHY) + '</p>' : '';
  const acts = d.actions.filter((a) => a.target).map((a) => button({ kind: 'secondary', size: 'sm', label: a.words, id: 'su-dact-' + idOf(a.id || 'a'), attrs: actAttrs(a) })).join('');
  // In the wide form the one door to this thing's page stands beside its name (wide.js), never twice.
  const page = ctx.wide ? '' : d.actions.filter((a) => a.href && !a.target).map((a) => '<button type="button" class="kit-link" data-kit-link data-su-act="href" data-su-href="' + esc(a.href) + '" id="su-open-page">' + esc(a.words) + '<span aria-hidden="true">›</span></button>').join('');
  // v4.19.0 (F5, picture 01c): Backup's page has two lists, this computer and the others.
  const body = Array.isArray(d.groups) ? '<div class="su-stack">' + d.groups.map((g) => drawerGroup({ label: g.label, rows: lines(g.rows) })).join('') + '</div>'
    : drawerGroup({ label: d.title, route: pro && d.proTitle && d.proTitle !== d.title ? d.proTitle : '', rows: lines(d.rows) });
  return out + body + idle + folderWhy +
    (acts ? '<p class="su-acts">' + acts + '</p>' : '') + (page ? '<p class="su-acts">' + page + '</p>' : '');
}

const outcomeLine = (o) => '<p class="su-outcome" role="status" data-never-pro>' + marker('ready', { word: 'Done', solo: true }) + '<span>' + esc(o.text) + '</span></p>';

function flowBodyHtml(sec, v) {
  return (v.title ? '<p class="su-lead"><b>' + esc(v.title) + '</b></p>' : '') + '<div class="su-flow" data-su-flow="' + esc(v.flow) + '">' + (v.flowHtml || '') + '</div>';
}

function sectionBody(sec, ctx) {
  const v = ctx.view && ctx.view.section === sec.id ? ctx.view : null;
  if (v && v.kind === 'flow') return flowBodyHtml(sec, v);
  if (v && v.kind === 'item') return drillHtml(sec, v, ctx);
  // v4.20.0 (F66): one row per GitHub token, never the generic list.
  if (sec.id === 'github') return noticeHtml(v && v.notice) + (v && v.outcome ? outcomeLine(v.outcome) : '') + githubPageHtml(ctx.githubRows, { pro: ctx.pro });
  const lead = sec.state !== 'ready' && sec.lead ? '<p class="su-lead">' + esc(sec.lead) + '</p>' : '';
  const gloss = sec.state !== 'ready' && sec.gloss ? '<p class="su-gloss" data-su-gloss>' + esc(sec.gloss) + '</p>' : '';
  // The protected line says the SIMPLE words in both layouts; Pro adds its own beside it.
  const nowS = sec.nowYouCan ? wordsOf(sec.nowYouCan, false) : '';
  const nowP = sec.nowYouCan && ctx.pro ? wordsOf(sec.nowYouCan, true) : '';
  const now = nowS ? '<p class="su-now" data-never-pro>' + esc(nowS) + '</p>' + (nowP && nowP !== nowS ? '<p class="su-pro-detail">' + esc(nowP) + '</p>' : '') : '';
  // A2 (r3): the first question of a first run — another computer already uses The Curator?
  const ask = sec.id === 'get-started' && ctx.firstQuestion ? firstQuestionHtml() : '';
  return noticeHtml(v && v.notice) + ask + (v && v.outcome ? outcomeLine(v.outcome) : '') +
    lead + gloss + listHtml(sec, ctx) + sectionExtras(sec, ctx) + sectionActs(sec) + now;
}

function sectionHtml(sec, open, ctx, quiet) {
  return '<section class="su-sec' + (quiet ? ' is-quiet' : '') + (open ? ' is-open' : '') + '" data-su-sec="' + esc(sec.id) + '" data-state="' + sec.marker.kind + '">' +
    sectionHead(sec, open, ctx) +
    '<div class="su-sec-b" id="su-sec-' + idOf(sec.id) + '-b"' + (open ? '' : ' hidden') + '>' + (open ? sectionBody(sec, ctx) : '') + '</div></section>';
}

/** Before the first reading, or when it failed: one line (and Check again). Both forms. */
export function unreadHtml(loading) {
  return loading ? '<p class="su-lead" aria-busy="true">Reading what is set up…</p>'
    : '<p class="su-refusal" role="alert" data-never-pro>' + esc(SETUP_WORDS.unread) + '</p>' +
      '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: SETUP_WORDS.checkAgain, id: 'su-retry', attrs: { 'data-su-act': 'retry' } }) + '</p>';
}

/**
 * The whole panel. `ov` the overview answer (or null while reading / on a
 * failure), `ui` = { open, pro, loading, door, view, filter, foldOpen,
 * agentsOnly, messaging, keyWhere, connectHead }.
 *   view = { section, kind: 'list'|'item'|'flow', notice?, outcome?, drill?, idle?, flow?, flowHtml?, title? }
 */
export function panelHtml(ov, ui) {
  const u = ui || {};
  const pro = !!u.pro;
  const m = panelModel(ov, { open: u.open, pro });
  const ctx = { pro, agentsOnly: u.agentsOnly === true || m.agentsOnly, messaging: u.messaging || null, keyWhere: u.keyWhere === true,
    view: u.view || null, filter: u.filter || {}, firstQuestion: u.firstQuestion === true && m.fig.known && m.fig.ready === 0, foldOpen: u.foldOpen || {}, connectHead: u.connectHead || null };
  let body;
  if (!m.known) {
    body = unreadHtml(u.loading);
  } else {
    const main = m.main.map((s) => sectionHtml(s, m.open === s.id, ctx, false)).join('');
    const more = m.more.length ? drawerSection({ label: SETUP_WORDS.more, body: m.more.map((s) => sectionHtml(s, m.open === s.id, ctx, true)).join('') }) : '';
    body = main + more;
  }
  return '<div class="su-panel' + (u.door ? ' is-door' : '') + '" data-su-mode="' + (pro ? 'pro' : 'simple') + '">' +
    '<div class="su-scroll">' + headHtml(m, { door: !!u.door, wide: u.wide === true }) + '<div class="su-body">' + body + '</div></div>' +
    // ONE Close (the × in the head) and the "reopen" sentence once (SIMPLIFY #7).
    '<footer class="su-foot"><span class="su-foot-note">' + esc(SETUP_WORDS.reopen) + '</span></footer>' +
  '</div>';
}

/** v4.16 compatibility: Home's chip is gone (storyboard: no Home Setup chip). */
export function homeChipHtml() { return ''; }

/**
 * A small segmented ring (one arc per counted section, filled when ready) for
 * the rail's Setup entry and the door head — the panel head's ring in miniature.
 * Decorative (aria-hidden): the caller says the figure in words.
 */
export function miniRingHtml(o) {
  const n = Math.max(1, Number(o && o.counted) || 1);
  const ready = Math.max(0, Math.min(n, Number(o && o.ready) || 0));
  const size = Number(o && o.size) || 24;
  const r = size / 2 - 2.5;
  const c = size / 2;
  const gap = n > 1 ? 0.35 : 0;
  const seg = (2 * Math.PI) / n;
  const arc = (i) => {
    const a0 = -Math.PI / 2 + i * seg + gap / 2;
    const a1 = -Math.PI / 2 + (i + 1) * seg - gap / 2;
    const p = (a) => (c + r * Math.cos(a)).toFixed(2) + ' ' + (c + r * Math.sin(a)).toFixed(2);
    if (n === 1) return '<circle cx="' + c + '" cy="' + c + '" r="' + r.toFixed(2) + '"/>';
    return '<path d="M' + p(a0) + ' A' + r.toFixed(2) + ' ' + r.toFixed(2) + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + p(a1) + '"/>';
  };
  let segs = '';
  for (let i = 0; i < n; i++) segs += '<g class="mini-ring-seg' + (i < ready ? ' is-done' : '') + '">' + arc(i) + '</g>';
  const cls = o && typeof o.className === 'string' && /^[\w -]*$/.test(o.className) ? ' ' + o.className : '';
  return '<svg class="mini-ring' + cls + '" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" fill="none" stroke-width="3" stroke-linecap="butt" aria-hidden="true" focusable="false">' + segs + '</svg>';
}

/**
 * v4.17.1 (package UI, D1): one of the other sections as a LEVEL-2 page —
 * its own body (list, item drill-in or flow) under a real Back button, the
 * ONE Back of the page (F5: no second link inside it). The
 * same `ui` as panelHtml; `id` the section. '' when the section is not listed.
 */
export function sectionBodyHtml(ov, ui, id) {
  const u = ui || {};
  const pro = !!u.pro;
  const m = panelModel(ov, { open: id, pro });
  const sec = m.main.concat(m.more).find((s) => s.id === id);
  if (!sec) return '';
  const ctx = { pro, agentsOnly: u.agentsOnly === true || m.agentsOnly, messaging: u.messaging || null, keyWhere: u.keyWhere === true,
    view: u.view || null, filter: u.filter || {}, firstQuestion: u.firstQuestion === true && m.fig.known && m.fig.ready === 0, foldOpen: u.foldOpen || {}, connectHead: u.connectHead || null, wide: u.wide === true, githubRows: u.githubRows || [] };
  return '<section class="su-sec is-open is-page" data-su-sec="' + esc(sec.id) + '" data-su-view="' + esc((ctx.view && ctx.view.section === sec.id && ctx.view.kind) || 'list') + '" data-state="' + sec.marker.kind + '"><div class="su-sec-b" id="su-sec-' + idOf(sec.id) + '-b">' + sectionBody(sec, ctx) + '</div></section>';
}
