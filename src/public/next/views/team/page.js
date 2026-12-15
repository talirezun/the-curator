// views/team/page.js — TEAM'S BRAIN's markup, composed from the kit
// (B-11…B-17, B-24, B-27; acceptance pictures t1–t6, 2026-12-02).
//
// DOM-FREE: every function returns a string (or a drawer payload) from a plain
// model (views/team/model.js + what views/shared.js gathers), so
// scripts/test-team-brain.js renders it in plain Node, in both modes.
//
// ── WHAT IS DRAWN ───────────────────────────────────────────────────────────
//   THE LIST (t1)   header (Team's brain / Shared Brains · You're in N ·
//                   Ask · Start or join) → ONE two-way table whose columns ARE
//                   the legend (Shared Brain · From your domain · You send ·
//                   You get, V-6 a) → the quiet line. No sidebar
//                   (B-11). One action per row; the ONE primary is the first
//                   row that needs you (a priced Send).
//   ONE BRAIN (t2/t3/t6)  header (breadcrumb back to the list, the name, the
//                   role, its facts; Ask · Invite (admin) ) → the FLOW picture
//                   (B-17) → the priced Send row carrying the reason line (or
//                   the steps rail before a first send) → "Send and receive"
//                   (Get updates; Combine for an admin, B-16/B-27) → "Who
//                   wrote it" (rows; Pro: a table) → "This connection" as ONE
//                   row opening its drawer (Pro: the facts grid) → the quiet
//                   line. Member and admin share this ONE page (B-15).
//   DRAWERS        Invite (t4: a three-step rail, Open GitHub, Copy the invite
//                   code), Start or join (t5: two doors), This connection
//                   (token, what is shared, admin token, Leave…), a person,
//                   and a row's details.
//
// ── THE SAFETY FLOWS ARE PLACED, NEVER RE-DRAWN ─────────────────────────────
// The confirms, outcomes, the Replace token panel, the rotate confirm, the
// shown-once admin token, the revoke panel and its outcome are views/shared.js
// markup, passed in as TRUSTED HTML (each is pinned by its own suite). They
// sit IN THE PAGE (never in a drawer), under the row they belong to, so a
// credential field or a shown-once token is never inside an overlay that Esc
// or a scrim press would close.
//
// ── NEVER-HIDE ──────────────────────────────────────────────────────────────
// Every price, reason, confirm, outcome, refusal, skipped page and the token's
// verdict is drawn in BOTH modes. Pro adds the people TABLE (times sent, first
// and last sent) and the connection's facts grid; it removes nothing.

import { setupDoor } from '../projects/doors.js';
import { TEAM_PROJECTS } from '../../shared/words.js';
import { button, infoTip, linkButton, iconButton } from '../../shared/button.js';
import { markerShape, marker } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { brainTile } from '../../shared/brains.js';
import { flowDiagram, stepsRail } from '../../shared/viz.js';
import { objectPage } from '../../shared/object-page.js';
import { primaryCount, quietLine } from '../../shared/bands.js';
import { drawerContent, drawerSection } from '../../shared/drawer.js';
import { skeletonRows, skeletonBar } from '../../shared/skeleton.js';
import { fmtCount } from '../../shared/format.js';
import { CHECK_AGAIN } from '../../shared/verbs.js';
import { SEND_REASON, SEND_REASON_SHORT, rowMeta } from './model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const CHEV = '<svg class="tb-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

/** ONE PRIMARY PER VIEW. The composition steps every other primary down
 *  (an open confirm owns it); a page that still draws two is a bug: it THROWS
 *  where the suites render (Node), and in the app it is logged, never thrown
 *  at a person mid-action (a throw would leave the page unpainted). */
const STRICT = typeof window === 'undefined';
export function onePrimaryBroken(msg) {
  if (STRICT) throw new Error(msg);
  try { console.error('[team] ' + msg); } catch { /* no console */ }
}

/** A state mark with free words ("Pulled 6 days ago"): the kit marker's
 *  shape and colour (shared/status.js), the words the model decided.
 *  `o.asOfAt` (an ISO time) adds " · as of ‹age›", the age TICKING in place
 *  (shared/age-ticker.js: `data-age-at` + `data-age-text`), so a reading's
 *  age is never a frozen word (reaudit minor 5). */
export function stateMark(kind, text, o) {
  const k = kind === 'none' ? 'off' : kind;
  const at = o && typeof o.asOfAt === 'string' && o.asOfAt ? o.asOfAt : '';
  const lead = o && o.agePrefix === 'checked' ? 'checked' : 'as of';
  const asOf = at ? ' · ' + lead + ' <span data-age-at="' + esc(at) + '" data-age-text>' + esc((o && o.asOf) || 'just now') + '</span>' : '';
  return '<span class="kit-mk kit-mk-' + k + ' tb-mk" data-state="' + k + '">' + markerShape(k) +
    '<span class="kit-mk-word">' + esc(text) + asOf + '</span></span>';
}

/** Combine's state (B-27, V-1 a): "● N people sent since" is the neutral
 *  WAITING mark (work is there, nothing is wrong), never the hollow ring;
 *  every other state is a stateMark with its "as of ‹age›". */
export function combineMark(cs) {
  if (cs && cs.kind === 'waiting') return '<span class="tb-mk-wrap">' + marker('waiting', { word: cs.word, count: cs.count, countFirst: true }) + '</span>';
  return stateMark(cs.kind, cs.text, cs.asOfAt ? { asOfAt: cs.asOfAt, asOf: cs.asOf } : undefined);
}

/** The page kicker: [team tile] Team's brain / ‹place›. `back` makes "Shared
 *  Brains" a button to the list (the breadcrumb). */
function kicker(place, back) {
  return '<p class="kit-band-kicker tb-crumbs" data-brain="team">' + brainTile('team') +
    '<span class="kit-band-brain">Team’s brain</span><span class="kit-band-sep" aria-hidden="true">/</span>' +
    (back ? '<button type="button" class="tb-crumb" data-tb-act="list" id="tb-crumb-list">' + esc(place) + '</button>' : '<span>' + esc(place) + '</span>') +
  '</p>';
}

function page(o) {
  const html = objectPage({
    brain: 'team', kickerHtml: o.kickerHtml, title: o.title, titleInfo: o.info || '',
    statusSentence: o.sentence, statusMark: o.statusMark || '',
    primaryAction: o.actions || '', body: '<div class="tb-body">' + o.body + '</div>', after: o.after || '',
  });
  const p = primaryCount(html);
  if (p > 1) onePrimaryBroken('team page: one primary per view (got ' + p + ')');
  return '<div class="tb-page" data-tb-page="' + esc(o.kind) + '">' + html + '</div>';
}

function proHint(pro) {
  return pro ? '' : 'More in Pro ' + '<button type="button" class="kit-link tb-pro-on" data-tb-act="pro-on">Turn on Pro</button>';
}

/** One action button. `a` = { label, act? | sb?, primary?, paid?, busy?, disabled?, key } */
function act(a) {
  if (!a) return '';
  const attrs = {};
  if (a.sb) attrs['data-sb-action'] = a.sb;
  if (a.act) attrs['data-tb-act'] = a.act;
  if (a.key) attrs['data-sb-key'] = a.key;
  if (a.id) attrs['data-tb-id'] = a.id;
  if (a.disabled || a.busy) attrs['aria-disabled'] = 'true';
  return button({ kind: a.primary ? 'primary' : 'secondary', size: 'sm', label: a.label, paid: a.paid || undefined, attrs, icon: a.icon,
    id: a.key ? 'tb-act-' + String(a.key).replace(/[^A-Za-z0-9_-]/g, '-') : undefined });
}

// ═══════════════════════════════════════════════════════════════════════════
// THE LIST (t1)
// ═══════════════════════════════════════════════════════════════════════════

/** The two doors (B-13): the empty place and the Start or join drawer share them.
 *  The chosen door is tinted and carries ✓ (picture t5). */
export function doorsHtml(o = {}) {
  const busy = !!o.busy;
  const door = (kind, title, line, ic) =>
    '<button type="button" class="tb-door' + (o.chosen === kind ? ' is-on' : '') + '" data-tb-act="door-' + kind + '"' + (busy ? ' aria-disabled="true"' : '') +
      (o.chosen ? ' aria-pressed="' + (o.chosen === kind ? 'true' : 'false') + '"' : '') + '>' +
      '<span class="tb-door-title">' + icon(ic, { size: 16 }) + '<span>' + esc(title) + '</span>' +
        (o.chosen === kind ? '<span class="tb-door-chosen">' + markerShape('ready') + '<span class="visually-hidden">chosen</span></span>' : '') + '</span>' +
      '<span class="tb-door-line">' + esc(line) + '</span></button>';
  return '<div class="tb-doors" role="group" aria-label="Start or join">' +
    door('join', 'Join', 'Someone sent you an invite', 'invite') +
    door('start', 'Start a new one', 'You’ll be its admin', 'plus') + '</div>';
}

/**
 * m: { pro, state: 'loading'|'flag-error'|'list-error'|'empty'|'off'|'ready',
 *      rows, sentence, errorHtml, outcomeHtml, askDomain, flowBusy, rowBusy: {id: label} }
 */
export function teamListHtml(m) {
  const pro = !!m.pro;
  const info = infoTip({ id: 'tb-list-info', key: 'shared.page' });
  const actions = [];
  if (m.state === 'ready' && str(m.askDomain)) actions.push(button({ kind: 'secondary', label: 'Ask a Shared Brain', icon: 'chat', attrs: { 'data-tb-act': 'ask', 'data-domain': m.askDomain } }));
  if (m.state !== 'loading') actions.push(button({ kind: 'secondary', label: 'Start or join', icon: 'plus', id: 'tb-start-join', attrs: { 'data-tb-act': 'start-join' }, disabled: !!m.flowBusy }));
  let body;
  let sentence = m.sentence || '';
  if (m.state === 'loading') {
    body = '<div class="tb-card tb-sk" aria-busy="true"><span class="visually-hidden">Reading your Shared Brains…</span>' + skeletonRows(3) + '</div>';
    sentence = 'Reading your Shared Brains…';
  } else if (m.state === 'flag-error' || m.state === 'list-error') {
    body = m.errorHtml || '';
    sentence = 'Your Shared Brains could not be read.';
  } else if (m.state === 'empty' || m.state === 'off') {
    sentence = m.state === 'off' ? 'Shared Brain is off on this computer; joining or starting one turns it on.' : 'You’re in no Shared Brain yet.';
    body = '<section class="tb-empty" aria-label="Start or join">' +
      '<p class="tb-empty-line">A Shared Brain is a wiki a group writes together. Each person keeps their own domains and sends an AI summary of the pages they choose.</p>' +
      doorsHtml({ busy: !!m.flowBusy }) + (m.flowErrorHtml || '') + '</section>';
  } else {
    body = listTable(m.rows || [], m);
  }
  return page({
    kind: 'list',
    kickerHtml: kicker('Shared Brains', false),
    title: 'Shared Brains', info, sentence,
    statusMark: m.state === 'ready' && m.needsYou ? ' ' + stateMark('needs-you', 'Pages wait to send') : '',
    actions: actions.join(''),
    body: (m.outcomeHtml || '') + body,
    after: quietLine({ path: 'each Shared Brain is plain markdown in a GitHub repository the group owns', kind: 'git', proHint: proHint(pro) }),
  });
}

function listTable(rows, m) {
  const busy = m.rowBusy || {};
  const head = '<thead><tr>' +
    '<th scope="col" class="tb-th">Shared Brain</th>' +
    '<th scope="col" class="tb-th">From your domain</th>' +
    // V-6 (a): plain heads (the gate read the arrows as maths).
    '<th scope="col" class="tb-th">You send</th>' +
    '<th scope="col" class="tb-th">You get</th>' +
    '<th scope="col" class="tb-th tb-th-act"><span class="visually-hidden">Action</span></th>' +
    '<th scope="col" class="tb-th tb-th-chev"><span class="visually-hidden">Open</span></th></tr></thead>';
  const body = rows.map((r) => {
    const meta = rowMeta(r);
    const sendCell = r.readOnly ? '<span class="tb-none">—</span>'
      : stateMark(r.send.kind, r.send.text) +
        (r.send.kind === 'needs-you'
          ? '<span class="tb-cell-sub">' + esc(SEND_REASON_SHORT) + '</span>'
          : (str(r.send.sub) ? '<span class="tb-cell-sub">' + esc(r.send.sub) + '</span>' : ''));
    let action = '';
    const b = busy[r.id];
    if (r.action && r.action.kind === 'send') {
      action = act({ label: b || ('Send ' + fmtCount(r.send.count)), sb: 'push-open', key: r.id + ':push-open', primary: r.action.primary, paid: r.paid || null, busy: !!b, icon: r.paid ? undefined : 'send' });
    } else if (r.action && r.action.kind === 'pull') {
      action = act({ label: b || 'Get updates', sb: 'pull', key: r.id + ':pull', busy: !!b, icon: 'pull' });
    }
    return '<tr class="tb-tr sb-card' + (r.send.kind === 'needs-you' ? ' is-need' : '') + '" data-conn-id="' + esc(r.id) + '" data-tb-row="' + esc(r.id) + '">' +
      '<th scope="row" class="tb-td tb-td-name"><span class="tb-name-ic" aria-hidden="true">' + icon('team', { size: 15 }) + '</span>' +
        '<span class="tb-name-text"><button type="button" class="tb-open" data-tb-act="open" data-tb-id="' + esc(r.id) + '" id="tb-open-' + esc(r.id) + '">' + esc(r.name) + '</button>' +
        '<span class="tb-name-meta"><span class="kit-tag">' + esc(r.roleWord) + '</span>' + (meta ? ' ' + esc(meta) : '') + '</span></span></th>' +
      '<td class="tb-td" data-label="From your domain">' + (r.from.length ? esc(r.from.join(', ')) : '<span class="tb-none">—</span>') + '</td>' +
      '<td class="tb-td tb-td-send' + (r.send.kind === 'needs-you' ? ' is-need' : '') + '" data-label="You send">' + sendCell + '</td>' +
      '<td class="tb-td" data-label="You get">' + stateMark(r.pull.kind, r.pull.text) + '</td>' +
      '<td class="tb-td tb-td-act">' + action + '</td>' +
      // v4.17.0 (P2, G1): the name is the row's ONE open control; the chevron
      // only says the row opens (it was a second button to the same page).
      // v4.18.0 gate: the name's press covers the whole row (team.css), so the ›
      // sits inside it — a person's click on the › opens the brain.
      '<td class="tb-td tb-td-chev"><span class="tb-chev-btn" aria-hidden="true">' + CHEV + '</span></td></tr>' +
      // A confirm or an outcome sits on its own line UNDER its row (never in
      // the narrow action cell), still inside this connection's .sb-card so
      // its buttons reach the same handlers.
      (r.underHtml ? '<tr class="tb-tr-under sb-card" data-conn-id="' + esc(r.id) + '"><td class="tb-td" colspan="6">' + r.underHtml + '</td></tr>' : '');
  }).join('');
  return '<div class="tb-card tb-table-wrap"><table class="tb-table" aria-label="Your Shared Brains: what you send and what you get">' + head + '<tbody>' + body + '</tbody></table></div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// ONE SHARED BRAIN (t2, t3, t6)
// ═══════════════════════════════════════════════════════════════════════════

/** One row of a card: icon · title + line · state · ONE button · ›. */
function brainRow(r) {
  return '<div class="tb-row' + (r.need ? ' is-need' : '') + '"' + (r.key ? ' data-tb-rowkey="' + esc(r.key) + '"' : '') + (r.need ? ' data-state="needs-you"' : '') + '>' +
    '<span class="tb-row-ic" aria-hidden="true">' + icon(r.icon || 'info', { size: 16 }) + '</span>' +
    '<span class="tb-row-text"><span class="tb-row-title">' + esc(r.title) + (r.titleInfo || '') + '</span>' +
      (r.lineHtml ? '<span class="tb-row-line">' + r.lineHtml + '</span>' : (str(r.line) ? '<span class="tb-row-line">' + esc(r.line) + '</span>' : '')) + '</span>' +
    (r.stateHtml ? '<span class="tb-row-state">' + r.stateHtml + '</span>' : '') +
    (r.actionHtml ? '<span class="tb-row-act">' + r.actionHtml + '</span>' : '') +
    (r.open ? '<button type="button" class="tb-chev-btn" data-tb-act="' + esc(r.open.act) + '"' + (r.open.id ? ' data-tb-id="' + esc(r.open.id) + '"' : '') +
      (r.open.target ? ' id="' + esc(r.open.target) + '"' : '') + ' aria-label="' + esc(r.open.label) + '">' + CHEV + '</button>' : '') +
  '</div>' + (r.underHtml ? '<div class="tb-under">' + r.underHtml + '</div>' : '');
}

function section(label, inner, o = {}) {
  return '<section class="tb-sec" aria-label="' + esc(label) + '">' +
    '<h2 class="tb-sec-head">' + esc(label) + (Number.isInteger(o.count) ? ' <span class="kit-count">' + fmtCount(o.count) + '</span>' : '') + (o.info || '') + '</h2>' +
    inner + '</section>';
}

/**
 * m: { pro, id, name, roleWord, admin, readOnly, facts, needWord,
 *      flow, sendRow?: {title, line, actionHtml, underHtml, need},
 *      steps?: [...], rows: [...brainRow specs], people: { state, rows, error, cachedAt, detailHtml, revokeHtml },
 *      connection: { stateHtml, facts }, noticesHtml, shownTokenHtml, panelsHtml, askDomain, canInvite, repoLine }
 */
export function brainPageHtml(m) {
  const pro = !!m.pro;
  const info = infoTip({ id: 'tb-brain-info', key: 'shared.page' });
  const actions = [];
  if (str(m.askDomain)) actions.push(button({ kind: 'secondary', label: 'Ask ' + m.name, icon: 'chat', attrs: { 'data-tb-act': 'ask', 'data-domain': m.askDomain } }));
  if (m.canInvite) actions.push(button({ kind: 'secondary', label: 'Invite', icon: 'invite', id: 'tb-invite', attrs: { 'data-tb-act': 'invite' } }));
  const roleTag = '<span class="kit-tag tb-role">' + esc(m.roleWord) + '</span>';

  const glance = '<section class="tb-glance" aria-label="How it moves">' + flowDiagram({ ...m.flow, showText: false }) + '</section>';

  // No stepper before a first send (v4.11.1, gate-3 #6, picture t3): the
  // amber Send row IS the next step; Combine and Get updates say their state.
  let sendBlock = '';
  if (m.sendRow) sendBlock += '<div class="tb-card tb-need-card' + (m.sendRow.need ? ' is-need' : '') + '">' + brainRow({ ...m.sendRow, key: 'send', icon: 'send' }) + '</div>';

  const rowsHtml = (m.rows || []).map(brainRow).join('');
  const sync = rowsHtml ? section('Send and receive', '<div class="tb-card">' + rowsHtml + '</div>') : '';

  const people = peopleHtml(m.people || { state: 'loading' }, pro);
  const conn = connectionHtml(m.connection || {}, pro);

  // "This connection" is ONE block in both modes (V-3 a, picture t6): its
  // row (the token's state, › to the drawer); Pro adds the facts under the
  // row INSIDE the same card — never a second heading or a second row.
  const body = (m.noticesHtml || '') + glance + sendBlock + sync +
    section('Who wrote it', people, { count: m.people && Array.isArray(m.people.rows) && m.people.state === 'ready' ? m.people.rows.length : undefined,
      info: infoTip({ id: 'tb-who-info', key: 'team.who-wrote' }) }) +
    (m.revokeHtml || '') +
    '<div class="tb-card tb-conn-card">' + conn + '</div>' +
    (m.panelsHtml || '') +
    // v4.19.0: last on the page, because it arrives after the first paint: nothing above it moves.
    projectsHtml(m.projects);
  return page({
    kind: 'brain',
    kickerHtml: kicker('Shared Brains', true),
    title: m.name,
    info: roleTag + info,
    sentence: m.facts || ' ',
    statusMark: m.needWord ? ' ' + stateMark('needs-you', m.needWord) : '',
    actions: actions.join(''),
    body: '<div class="sb-card tb-brain" data-conn-id="' + esc(m.id) + '">' + (m.shownTokenHtml || '') + body + '</div>',
    after: quietLine({ path: m.repoLine || 'plain markdown in a repository the group owns', kind: 'git', proHint: proHint(pro) }),
  });
}

/** The projects that use this Shared Brain, and the Team projects to join (model projectRows). */
function projectsHtml(rows) {
  if (!Array.isArray(rows) || !rows.length) return '';
  return section(TEAM_PROJECTS.head, '<div class="tb-card">' + rows.map((r) => brainRow({ key: 'project-' + r.key, icon: 'project', title: r.title,
    actionHtml: r.join ? setupDoor(r.join.target, { id: 'tb-join-' + r.key, label: r.join.label }) : '' })).join('') + '</div>');
}

function peopleHtml(p, pro) {
  if (p.state === 'loading') {
    return '<div class="tb-card tb-sk" aria-busy="true"><span class="visually-hidden">Reading who wrote it…</span>' + skeletonRows(3) + '</div>';
  }
  if (p.state === 'error') {
    return '<div class="tb-card">' + (p.errorHtml || '') + '</div>';
  }
  const rows = Array.isArray(p.rows) ? p.rows : [];
  // v4.17.0 (consistency audit §1.3, G2): Check again is ONE control type
  // app-wide — the kit's secondary, sm.
  const asOf = str(p.asOf) ? '<p class="tb-asof">' + esc(p.asOf) + ' ' + button({ kind: 'secondary', size: 'sm', label: CHECK_AGAIN, attrs: { 'data-tb-act': 'people-refresh' } }) + '</p>' : '';
  // v4.11.2 (screen t6 #10): the empty state is a normal row — icon · words · line.
  if (!rows.length) return '<div class="tb-card"><div class="tb-row tb-people-empty"><span class="tb-row-ic" aria-hidden="true">' + markerShape('off', 14) + '</span><span class="tb-row-text">'
    + '<span class="tb-row-title">No one listed yet</span><span class="tb-row-line">you appear here after your first send</span></span></div></div>' + asOf;
  if (pro) {
    const head = '<thead><tr><th scope="col" class="tb-th">Person</th><th scope="col" class="tb-th tb-num">Pages sent ' + infoTip({ id: 'tb-pages-info', key: 'team.pages-sent' }) + '</th><th scope="col" class="tb-th">Share of pages sent</th>' +
      '<th scope="col" class="tb-th tb-num">Sends ' + infoTip({ id: 'tb-sends-info', key: 'team.sends' }) + '</th><th scope="col" class="tb-th">Last sent</th><th scope="col" class="tb-th">First sent</th>' +
      '<th scope="col" class="tb-th tb-th-chev"><span class="visually-hidden">Open</span></th></tr></thead>';
    const body = rows.map((r) => '<tr class="tb-tr">' +
      '<th scope="row" class="tb-td tb-td-name"><span class="tb-avatar' + (r.self ? ' is-you' : '') + '" aria-hidden="true">' + esc(r.initials) + '</span><span>' + esc(r.display) + '</span></th>' +
      '<td class="tb-td tb-num" data-label="Pages sent">' + fmtCount(r.pages) + '</td>' +
      '<td class="tb-td" data-label="Share of pages sent">' + shareBar(r.share) + '</td>' +
      '<td class="tb-td tb-num" data-label="Sends">' + (r.sends === null ? '—' : fmtCount(r.sends)) + '</td>' +
      '<td class="tb-td" data-label="Last sent">' + esc(r.lastText) + '</td>' +
      '<td class="tb-td" data-label="First sent">' + esc(r.firstText) + '</td>' +
      '<td class="tb-td tb-td-chev"><button type="button" class="tb-chev-btn" data-tb-act="person" data-tb-id="' + esc(r.id) + '" id="tb-person-' + esc(r.id) + '" aria-label="Open ' + esc(r.display) + '">' + CHEV + '</button></td></tr>').join('');
    return '<div class="tb-card tb-table-wrap"><table class="tb-table tb-people-table" aria-label="Who wrote it">' + head + '<tbody>' + body + '</tbody></table></div>' + asOf;
  }
  // v4.11.2 (gate F3): Simple says the same words as Pro's columns, with the same ⓘ.
  return '<div class="tb-card"><p class="tb-people-key">Pages sent · Share of pages sent ' + infoTip({ id: 'tb-pages-info', key: 'team.pages-sent' }) + '</p>' + rows.map((r) => '<div class="tb-row tb-person">' +
    '<span class="tb-avatar' + (r.self ? ' is-you' : '') + '" aria-hidden="true">' + esc(r.initials) + '</span>' +
    '<span class="tb-row-text"><span class="tb-row-title">' + esc(r.display) + '</span>' + (r.since ? '<span class="tb-row-line">' + esc(r.since) + '</span>' : '') + '</span>' +
    '<span class="tb-person-share"><span class="tb-share-words">' + fmtCount(r.pages) + (r.pages === 1 ? ' page sent' : ' pages sent') + (r.share === null ? '' : ' · ' + r.share + '%') + '</span>' + shareBar(r.share, true) + '</span>' +
    '<span class="tb-row-line tb-person-sent">' + esc(r.sentText) + '</span>' +
    '<button type="button" class="tb-chev-btn" data-tb-act="person" data-tb-id="' + esc(r.id) + '" id="tb-person-' + esc(r.id) + '" aria-label="Open ' + esc(r.display) + '">' + CHEV + '</button></div>').join('') + '</div>' + asOf;
}

function shareBar(pct, bare) {
  const p = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
  return '<span class="tb-share" aria-hidden="true"><span class="tb-share-fill" style="width:' + p + '%"></span></span>' +
    (bare ? '' : '<span class="tb-share-pct">' + (Number.isFinite(pct) ? pct + '%' : '—') + '</span>');
}

function connectionHtml(c, pro) {
  const row = brainRow({
    title: 'This connection', line: (c.facts ? c.facts.parts : ['your GitHub token', 'what is shared']).join(' · '), icon: 'key',
    stateHtml: c.stateHtml || '', open: { act: 'connection', label: 'Open this connection', target: 'tb-conn-open' },
  });
  if (!(pro && c.facts)) return row;
  const f = c.facts;
  const cell = (label, value) => '<div class="tb-fact"><dt>' + esc(label) + '</dt><dd>' + value + '</dd></div>';
  const repo = (f.repoUrl ? '<a class="tb-mono" href="' + esc(f.repoUrl) + '" target="_blank" rel="noopener">' + esc(f.repoName || f.repo) + '</a>' : '<span class="tb-mono">' + esc(f.repoName || f.repo) + '</span>') +
    (f.branch ? ' <span class="tb-quiet-inline">· ' + esc(f.branch) + '</span>' : '');
  return row + '<dl class="tb-facts tb-facts-inrow">' +
    // v4.11.2 (screen #9): a local-folder brain has no repository — the row
    // says where it is and what it holds, never "Repository".
    (f.branch || f.repoUrl ? cell('Repository', repo) : cell('Where it lives', '<span>a folder on this computer · plain markdown the group shares</span>')) +
    cell('Your copy', esc(f.copy)) +
    cell('Last combine', esc(f.lastCombine)) +
    cell('Pages that failed to send', esc(String(f.failed))) +
    (f.adminToken ? cell('Admin code', esc(f.adminToken)) : '') +
    '</dl>';
}

// ═══════════════════════════════════════════════════════════════════════════
// DRAWERS (one pattern, P7-13)
// ═══════════════════════════════════════════════════════════════════════════

/** Invite (t4, B-14): three steps, Open GitHub, Copy the invite code. */
export function inviteDrawer(m) {
  const copied = !!m.copied;
  const steps = stepsRail({ label: 'Invite someone', steps: [
    { label: 'Add them on GitHub', state: copied ? 'done' : 'now', sub: 'they accept by email' },
    { label: 'Send them the code', state: copied ? 'done' : 'todo' },
    { label: 'They join', state: 'todo', sub: 'with the code' },
  ] });
  const gh = str(m.collaboratorsUrl)
    ? linkButton({ label: 'Open GitHub', href: m.collaboratorsUrl, external: true, attrs: { 'data-tb-act': 'invite-github' } })
    : '';
  const codeBtn = m.loading
    ? '<span class="tb-quiet">' + skeletonBar(120, 12) + '<span class="visually-hidden">Making the invite code…</span></span>'
    : button({ kind: copied ? 'secondary' : 'primary', size: 'sm', label: copied ? 'Copied ✓' : 'Copy the invite code', icon: 'copy', attrs: { 'data-tb-act': 'invite-copy' }, disabled: !m.code });
  const body = steps +
    drawerSection({ label: 'On GitHub · the group’s repository', body:
      '<div class="tb-row"><span class="tb-row-ic" aria-hidden="true">' + icon('git', { size: 16 }) + '</span><span class="tb-row-text"><span class="tb-row-title">Add them as a collaborator</span>' +
      '<span class="tb-row-line">' + esc(m.repoPath || 'the repository') + ' › Settings › Collaborators</span></span><span class="tb-row-act">' + gh + '</span></div>' }) +
    drawerSection({ label: 'The invite code · safe to send', body:
      '<div class="tb-row"><span class="tb-row-ic" aria-hidden="true">' + icon('invite', { size: 16 }) + '</span><span class="tb-row-text"><span class="tb-row-title">The invite code</span>' +
      '<span class="tb-row-line">where the group lives and its terms · not a password, not your admin code</span></span><span class="tb-row-act">' + codeBtn + '</span></div>' +
      (m.errorHtml || '') + (m.cautionHtml || '') }) +
    '<p class="tb-quiet">They join with their own GitHub token. They appear under “Who wrote it” after their first send.</p>';
  return drawerContent({
    title: 'Invite someone to ' + m.name, kicker: 'Team’s brain · invite', brain: 'team',
    line: '3 steps · nothing secret is shared', body, returnFocusTo: 'tb-invite',
  });
}

/** The invite code's status line under the paste field (t5): "✓ ‹name› ·
 *  ‹owner/repo›" once it reads, the plain reason when it does not, nothing
 *  while the field is empty. views/shared.js rewrites it in place on input. */
export function inviteStatusHtml(inv) {
  if (inv && inv.ok && inv.metadata) {
    // v4.11.2 (gate F5): "Invite for:" (was "Read:").
    return stateMark('ready', 'Invite for: ' + inv.metadata.name + ' · ' + inv.metadata.repo);
  }
  if (inv && str(inv.error)) return '<span class="tb-invite-err">' + esc(inv.error) + '</span>';
  return '';
}

/**
 * Start or join (t5, B-13, V-2 a): two doors (the chosen one tinted, ✓); a
 * WIZARD rail "Step 1 of 4"; for Join, step 1 HERE: "The invite code", a
 * paste field read on paste with no request (TM.decodeInvite) — an invite is
 * not a password. Continue opens the page's wizard AT the token step with the
 * read invite; "Steps 2–4 continue on the page". THE GITHUB TOKEN FIELD IS
 * NEVER IN THIS DRAWER: a credential stays out of an overlay that Esc or a
 * scrim press would close (V-2, the standing rule). `m.invite` =
 * { text, ok, metadata, error } (kept by views/shared.js across a repaint).
 */
export function startJoinDrawer(m) {
  const chosen = m.chosen === 'start' ? 'start' : 'join';
  const inv = m.invite || null;
  const steps = chosen === 'join'
    ? [{ label: 'The invite', state: 'now' }, { label: 'Your GitHub token', state: 'todo' }, { label: 'What you share', state: 'todo' }, { label: 'Join', state: 'todo' }]
    : [{ label: 'Make the repository on GitHub', state: 'now', sub: 'the app does not create it' }, { label: 'Your GitHub token', state: 'todo' }, { label: 'What you share', state: 'todo' }, { label: 'Your admin code', state: 'todo', sub: 'shown once' }];
  let section;
  if (chosen === 'join') {
    section = drawerSection({ label: 'The invite code', body:
      // v4.11.2 (gate F5): no ring before "Paste it here" — it read as a radio button.
      '<div class="tb-row tb-invite-row"><span class="tb-row-text">' +
        '<label class="tb-row-title" for="tb-invite-code">Paste it here</label>' +
        '<span class="tb-row-line" id="tb-invite-hint">someone in the group sent it · not a password</span>' +
        '<textarea id="tb-invite-code" class="tb-invite-field" rows="3" spellcheck="false" autocomplete="off" placeholder="the code they sent…" aria-describedby="tb-invite-hint tb-invite-status">' + esc(inv && inv.text ? inv.text : '') + '</textarea>' +
        '<span class="tb-invite-status" id="tb-invite-status" aria-live="polite">' + inviteStatusHtml(inv) + '</span>' +
      '</span></div>' }) +
      '<p class="tb-quiet">Steps 2–4 continue on the page.</p>';
  } else {
    section = '<p class="tb-quiet">' + esc('Make an empty repository on GitHub first; the app does not create it. Then your GitHub token, which of your domains send pages, and the admin code, shown once.') + '</p>';
  }
  const ready = chosen === 'start' || !!(inv && inv.ok);
  const body = doorsHtml({ chosen }) +
    stepsRail({ label: chosen === 'join' ? 'Join a Shared Brain' : 'Start a Shared Brain', kind: 'wizard', steps }) +
    section + (m.errorHtml || '');
  return drawerContent({
    title: 'Start or join a Shared Brain', kicker: 'Team’s brain · start or join', brain: 'team', body, returnFocusTo: 'tb-start-join',
    // R5 (v4.11.2 fix round): the title carries its ⓘ.
    infoHtml: infoTip({ id: 'tb-sj-info', key: 'team.start-join' }),
    footer: { end: [{ kind: 'primary', label: chosen === 'join' ? 'Continue to join' : 'Continue to start', id: 'tb-continue', attrs: { 'data-tb-act': 'continue', 'data-door': chosen, ...(ready ? {} : { 'aria-disabled': 'true' }) } }] },
  });
}

/** This connection (B-15, F11): the token, what is shared, the admin token, Leave…. */
export function connectionDrawer(m) {
  const f = m.facts || { parts: [] };
  const tokenRow = '<div class="tb-row"><span class="tb-row-ic" aria-hidden="true">' + icon('key', { size: 16 }) + '</span>' +
    '<span class="tb-row-text"><span class="tb-row-title">Your GitHub token</span><span class="tb-row-line">' + esc(m.tokenLine || '') + '</span></span>' +
    (m.tokenStateHtml ? '<span class="tb-row-state">' + m.tokenStateHtml + '</span>' : '') +
    (m.github ? '<span class="tb-row-act">' + button({ kind: 'secondary', size: 'sm', label: m.checking ? 'Checking…' : 'Check now', attrs: { 'data-tb-act': 'token-check', ...(m.checking ? { 'aria-disabled': 'true' } : {}) } }) +
      button({ kind: 'secondary', size: 'sm', label: 'Replace GitHub token', asks: true, attrs: { 'data-tb-act': 'token-replace' } }) + '</span>' : '') + '</div>';
  const leaves = '<p class="tb-quiet">' + esc(m.leavesLine || '') + '</p>';
  const facts = '<dl class="tb-facts tb-facts-1">' +
    '<div class="tb-fact"><dt>Repository</dt><dd class="tb-mono">' + esc(f.repo || '—') + '</dd></div>' +
    '<div class="tb-fact"><dt>Your copy</dt><dd class="tb-mono">' + esc(f.copy || '—') + '</dd></div>' +
    '<div class="tb-fact"><dt>Last combine run</dt><dd>' + esc(f.lastCombine || '—') + '</dd></div>' +
    '<div class="tb-fact"><dt>Pages that failed to send</dt><dd>' + esc(String(Number.isInteger(f.failed) ? f.failed : 0)) + '</dd></div></dl>';
  const admin = m.admin
    ? drawerSection({ label: 'Admin code', body: '<div class="tb-row"><span class="tb-row-ic" aria-hidden="true">' + icon('lock', { size: 16 }) + '</span><span class="tb-row-text"><span class="tb-row-title">Kept on this computer</span>' +
      '<span class="tb-row-line">It lets you remove someone. Rotate it if it leaked; the new one is shown once.</span></span><span class="tb-row-act">' +
      button({ kind: 'secondary', size: 'sm', label: 'Rotate', asks: true, attrs: { 'data-tb-act': 'rotate' } }) + '</span></div>' })
    : '';
  const leave = m.leaveAsk
    ? '<div class="tb-leave-ask" role="group" aria-label="Leave ' + esc(m.name) + '?">' +
        '<p class="tb-row-title">Leave ' + esc(m.name) + '?</p><p class="tb-quiet">' + esc(m.leaveWords || '') + '</p>' +
        (m.leaveExtra ? '<p class="tb-quiet tb-strong">' + esc(m.leaveExtra) + '</p>' : '') +
        '<div class="tb-acts">' + button({ kind: 'destructive', size: 'sm', solid: true, inConfirm: true, label: m.leaving ? 'Leaving…' : 'Leave', attrs: { 'data-tb-act': 'leave-confirm', ...(m.leaving ? { 'aria-disabled': 'true' } : {}) } }) +
        button({ kind: 'quiet', size: 'sm', label: 'Cancel', attrs: { 'data-tb-act': 'leave-cancel' } }) + '</div></div>'
    : '';
  const body = drawerSection({ label: 'Your GitHub token · this computer only', body: tokenRow + (m.tokenNoticeHtml || '') }) +
    drawerSection({ label: 'What is shared', body: leaves }) +
    admin +
    drawerSection({ label: 'The facts', body: facts }) +
    (m.skipsHtml || '') + leave;
  return drawerContent({
    title: 'This connection', kicker: 'Team’s brain · ' + m.name, brain: 'team', body, returnFocusTo: 'tb-conn-open',
    marker: m.tokenKind ? { kind: m.tokenKind } : undefined,
    footer: { start: m.leaveAsk ? [] : [{ kind: 'destructive', label: 'Leave ' + m.name, asks: true, attrs: { 'data-tb-act': 'leave' } }] },
  });
}

/** A person (B-14): pages, share, times sent; the admin's Remove…. */
export function personDrawer(m) {
  const r = m.person;
  const facts = '<dl class="tb-facts tb-facts-1">' +
    '<div class="tb-fact"><dt>Pages</dt><dd>' + fmtCount(r.pages) + (r.share === null ? '' : ' · ' + r.share + '% of the shared pages they sent') + '</dd></div>' +
    '<div class="tb-fact"><dt>Sends</dt><dd>' + (r.sends === null ? '—' : fmtCount(r.sends)) + '</dd></div>' +
    '<div class="tb-fact"><dt>Last sent</dt><dd>' + esc(r.lastText) + '</dd></div>' +
    '<div class="tb-fact"><dt>First sent</dt><dd>' + esc(r.firstText) + '</dd></div></dl>';
  const remove = m.canRemove && !r.self
    ? drawerSection({ label: 'Remove', body: '<p class="tb-quiet">Removing erases everything they sent and rebuilds the shared wiki from everyone else. It cannot be undone, and it needs your admin code.</p>' })
    : '';
  return drawerContent({
    title: r.display, kicker: 'Team’s brain · who wrote it', brain: 'team', body: facts + remove, returnFocusTo: 'tb-person-' + r.id,
    footer: { start: m.canRemove && !r.self ? [{ kind: 'destructive', label: 'Remove ' + r.display, asks: true, attrs: { 'data-tb-act': 'remove', 'data-fellow': r.fellowId || '' } }] : [] },
  });
}

/** A row's details (the ›): what the row does, in words. */
export function rowDrawer(m) {
  return drawerContent({
    title: m.title, kicker: 'Team’s brain · ' + m.name, brain: 'team',
    body: m.paras.map((p) => '<p class="tb-quiet">' + esc(p) + '</p>').join('') + (m.extraHtml || ''),
    returnFocusTo: m.back,
  });
}

export { SEND_REASON };
