// views/shared-brain/page.js — the Shared Brain TAB's markup, composed from the
// shared kit (phase 5 release 2, CONTRACT-sharedbrain-v470; acceptance picture
// mockup-shared-brain.png).
//
// DOM-FREE: every function returns a string from a plain model
// (views/shared-brain/model.js + what views/shared.js gathers), so
// scripts/test-shared-brain-page.js renders it in plain Node, in both modes.
//
// ── WHAT THIS FILE MAY DRAW ─────────────────────────────────────────────────
// Rows (shared/row.js), notices (shared/notice.js), status chips
// (shared/status.js), the members table (shared/table.js) and the figure strip
// (shared/overview.js). Its own classes (`sbp-*`, views/shared-brain/
// shared-brain.css) are LAYOUT ONLY: a block's stack, the card that holds a
// list, the checklist's steps, a confirm's frame, the quiet line. The suite
// refuses an `sbp-` class that names a row, chip, note, table or fold.
//
// ── EMBEDDED FLOWS (named, like Projects' EMBEDDED_FLOWS) ──────────────────
// Four parts are today's views/shared.js markup, passed in as TRUSTED HTML and
// placed, never re-drawn: the Replace token panel (renderReplaceToken), the
// revoke panel (renderRevokePanel: who · admin token · typed confirm), the
// revoke outcome (renderRevokeOutcomeHtml) and the error support line
// (errorDetailHtml). Each holds a credential field or an outcome whose words
// are pinned by their own suites, so this file does not fork them.
//
// ── THE ROOT KEEPS `.sb-card[data-conn-id]` ────────────────────────────────
// views/shared.js's listeners, revealInCard and updateRevokeGateUi find a
// connection by that root, and every button here carries the SAME
// `data-sb-action` the full view uses: one mechanism behind both hosts.

import { row } from '../../shared/row.js';
import { notice } from '../../shared/notice.js';
import { statusChip } from '../../shared/status.js';
import { table } from '../../shared/table.js';
import { renderOverview } from '../../shared/overview.js';
import { MEMBER_COLUMNS } from './model.js';

/** The parts of this tab that are today's views/shared.js markup, placed as is. */
export const EMBEDDED_FLOWS = Object.freeze(['replaceTokenHtml', 'revokePanelHtml', 'revokeOutcomeHtml', 'detailHtml']);

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
function attrs(a) {
  if (!a || typeof a !== 'object') return '';
  let out = '';
  for (const k of Object.keys(a)) {
    if (!/^(data|aria)-[a-z0-9-]+$/.test(k) && k !== 'id') continue;
    out += ' ' + k + '="' + esc(a[k]) + '"';
  }
  return out;
}
/** A kit-class button (the classes the kit's rows and notices use). */
export function btn(label, a, tier) {
  // Three LITERAL class lists (scripts/test-next-button-chrome.js resolves a
  // button's border from the classes it can read).
  const rest = attrs(a) + '>' + esc(label) + '</button>';
  if (tier === 'primary') return '<button type="button" class="btn btn-xs btn-primary"' + rest;
  if (tier === 'ghost') return '<button type="button" class="btn btn-xs btn-ghost"' + rest;
  return '<button type="button" class="btn btn-xs btn-secondary"' + rest;
}
/** A safe outbound link (https only — every URL here is GitHub's). */
function link(label, url) {
  if (typeof url !== 'string' || !/^https:\/\//.test(url)) return esc(label);
  return '<a class="sbp-link" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label) + '</a>';
}

/** A notice whose LINE is followed by a trusted support line (errorDetailHtml). */
function noticeWithDetail(n, detailHtml) {
  return notice(n) + (detailHtml || '');
}

// ═══════════════════════════════════════════════════════════════════════════
// ONE CONNECTION
// ═══════════════════════════════════════════════════════════════════════════

/** The identity row: dot, name, role, the "N to send" chip, the repo. */
export function identityRow(b) {
  const chip = b.toSend > 0 ? statusChip('needs-you', { count: b.toSend, label: 'to send' })
    : b.toSend === null && !b.readOnly && !b.onMirror ? statusChip('unknown') : '';
  return '<div class="sbp-id">'
    + '<span class="sbp-id-name">' + (b.dotClass ? '<span class="cur-sb-dot ' + esc(b.dotClass) + '" aria-hidden="true"></span>' : '')
      + '<span class="sbp-id-title">' + esc(b.name) + '</span></span>'
    + '<span class="sbp-id-role">' + esc(b.roleWords) + '</span>'
    + chip
    + (b.repo ? '<span class="sbp-id-repo">' + (b.repo.url ? link(b.repo.label, b.repo.url) : esc(b.repo.label)) + '</span>' : '')
  + '</div>';
}

/** The checklist — "✓ then 1–4", ticked from real state; the only numbering on the tab. */
export function checklistHtml(items) {
  if (!Array.isArray(items) || !items.length) return '';
  return '<section class="sbp-card sbp-next" aria-label="Next steps">'
    + '<header class="sbp-card-head"><h3 class="sbp-h">Next steps</h3>'
      + '<p class="sbp-sub">Until these are done, the group’s shared wiki stays empty.</p></header>'
    + '<ol class="sbp-steps">' + items.map((it) => '<li class="sbp-step' + (it.done ? ' is-done' : '') + '" data-sb-step="' + esc(it.key) + '" data-never-pro>'
      + '<span class="sbp-step-num" aria-hidden="true">' + (it.done ? '✓' : String(it.n)) + '</span>'
      + '<span class="sbp-step-text"><span class="sbp-step-title">' + esc(it.title)
        + (it.done ? '<span class="visually-hidden"> — done</span>' : '') + '</span>'
        + (it.line ? '<span class="sbp-step-line">' + esc(it.line) + '</span>' : '') + '</span>'
      + (it.action ? btn(it.action.label, it.action.attrs, it.key === 'send' || it.n === firstOpen(items) ? 'primary' : null) : '')
      + '</li>').join('') + '</ol></section>';
}
function firstOpen(items) {
  const f = items.find((x) => !x.done);
  return f ? f.n : -1;
}

/** The invite helper (both modes): opened from the admin's permanent
 *  "Invite someone" row or the checklist's step 2, drawn ONCE, under the row
 *  (owner, 2026-11-30). The invite token is always viewable and copyable
 *  here; it is never the admin token. */
export function inviteHelperHtml(h, o) {
  const opts = o || {};
  const copy = opts.inviteError
    ? noticeWithDetail({ tone: 'error', title: 'The invite token could not be made.', line: opts.inviteError }, opts.inviteDetailHtml)
    : '<p class="sbp-line">' + esc(h.inviteLine) + (h.notAdmin ? ' ' + esc(h.notAdmin) : '') + '</p>'
      + (opts.cautionHtml || '')
      + (opts.inviteToken ? '<code class="sbp-code" aria-label="Invite token">' + esc(opts.inviteToken) + '</code>'
        : '<p class="sbp-quiet" aria-busy="true">Getting the invite token…</p>')
      + '<div class="sbp-acts">' + btn(opts.inviteLoading ? 'Getting the invite token…' : 'Copy invite token', { 'data-sb-act': 'invite-copy', 'data-sb-key': opts.keyCopy || '', ...(opts.inviteLoading ? { 'aria-disabled': 'true' } : {}) }, 'primary') + '</div>';
  return '<section class="sbp-frame sbp-invite" aria-label="Invite your group" id="sbp-invite-' + esc(opts.connId || '') + '">'
    + '<header class="sbp-card-head"><h3 class="sbp-h">' + esc(h.title) + '</h3>'
      + btn('Close', { 'data-sb-act': 'invite-helper-close', 'data-sb-key': opts.keyClose || '' }, 'ghost') + '</header>'
    + (h.collaborators ? '<p class="sbp-line"><span class="sbp-n">1</span> ' + esc(h.collaborators.line) + ' ' + link(h.collaborators.label + ' ›', h.collaborators.url) + '</p>' : '')
    + '<div class="sbp-sublist"><span class="sbp-n">' + (h.collaborators ? '2' : '1') + '</span><div class="sbp-grow">' + copy + '</div></div>'
    + '<div class="sbp-sublist"><span class="sbp-n">' + (h.collaborators ? '3' : '2') + '</span><div class="sbp-grow">'
      + '<p class="sbp-line sbp-strong">' + esc(h.tokenTitle) + '</p>'
      + h.tokenCases.map((c) => '<p class="sbp-line">' + esc(c.when) + ' ' + esc(c.what) + ' ' + link(c.link.label + ' ›', c.link.url) + '</p>').join('')
      + '<p class="sbp-quiet">' + esc(h.tokenNote) + '</p>'
    + '</div></div>'
  + '</section>';
}

/** One confirm frame: the question, its line, then its two buttons. */
export function confirmHtml(c) {
  // A confirm is never-hide (D1): marked so the parity guard checks it.
  return '<div class="sbp-frame sbp-confirm" role="group" data-never-pro aria-label="' + esc(c.question) + '">'
    + '<p class="sbp-line"><strong>' + esc(c.question) + '</strong> ' + esc(c.line) + '</p>'
    + (c.extraHtml || '')
    + '<div class="sbp-acts">' + btn(c.go.label, c.go.attrs, c.danger ? null : 'primary')
      + btn(c.cancel.label, c.cancel.attrs, 'ghost') + '</div>'
  + '</div>';
}

/** One row of the tab (kit Row) and what sits under it: a confirm, an outcome. */
export function itemHtml(it) {
  return '<div class="sbp-item" data-sb-item="' + esc(it.key) + '">'
    // `wrap`: a tab row's title is never cut off at 375 px (fix round, minor 8).
    + row({ id: 'sb-' + it.key, title: it.title, meta: it.meta, status: it.status || '', action: it.action || null, wrap: true })
    + (it.lineHtml ? '<p class="sbp-line sbp-rowline"' + (it.neverPro ? ' data-never-pro' : '') + '>' + it.lineHtml + '</p>' : '')
    + (it.underHtml ? '<div class="sbp-under">' + it.underHtml + '</div>' : '')
  + '</div>';
}

/** The shown-once admin token — LOUD in BOTH modes, never behind Pro. */
export function shownTokenHtml(t) {
  if (!t || !t.value) return '';
  return '<section class="sbp-frame sbp-once" role="alert" aria-label="Your new admin token" data-never-pro>'
    + notice({ tone: 'attention', title: 'Your new admin token — shown once', line: 'Store it in a password manager now. It authorises removing members from ' + (t.brain || 'this brain') + '; the old token stopped working. The Curator cannot show it again, and leaving this page discards it.' })
    + '<code class="sbp-code" aria-label="Admin token">' + esc(t.value) + '</code>'
    + '<div class="sbp-acts">' + btn('Copy', { 'data-sb-action': 'token-copy', ...(t.keyCopy ? { 'data-sb-key': t.keyCopy } : {}) })
      + btn('I’ve stored it — hide', { 'data-sb-action': 'token-hide', ...(t.keyHide ? { 'data-sb-key': t.keyHide } : {}) }, 'primary') + '</div>'
  + '</section>';
}

/**
 * One connection block. `b` is gathered by views/shared.js:
 *   { id, kind: 'contributing'|'mirror', name, dotClass, roleWords, toSend,
 *     readOnly, onMirror, repo, sentence, steps, inviteHelperHtml,
 *     notices: [notice html], rows: [itemHtml input], shownTokenHtml,
 *     revokeOutcomeHtml, adminSimpleLine, pro: {tilesHtml, adminHtml, membersHtml} }
 */
export function connectionHtml(b, pro) {
  const out = [];
  out.push(identityRow(b));
  if (b.sentence) out.push('<p class="sbp-sentence">' + esc(b.sentence) + '</p>');
  // Loud first: the shown-once token and a revoke's outcome sit above
  // everything, in both modes (data-never-pro), and never move behind Pro.
  if (b.shownTokenHtml) out.push(b.shownTokenHtml);
  if (b.revokeOutcomeHtml) out.push('<div class="sbp-outcome" data-never-pro>' + b.revokeOutcomeHtml + '</div>');
  for (const n of b.notices || []) out.push(n);
  if (pro && b.pro && b.pro.tilesHtml) out.push(b.pro.tilesHtml);
  if (b.steps) out.push(checklistHtml(b.steps));
  out.push('<div class="sbp-card sbp-rows">' + (b.rows || []).map(itemHtml).join('') + '</div>');
  if (!pro && b.adminSimpleLine) {
    out.push('<p class="sbp-quiet sbp-admin-line">' + esc(b.adminSimpleLine)
      + ' <button type="button" class="sbp-textbtn" data-sb-act="pro-on" data-sb-key="' + esc(String(b.id || '') + ':pro-on') + '">Turn on Pro ›</button></p>');
  }
  if (pro && b.pro) {
    if (b.pro.adminHtml || b.pro.membersHtml) {
      out.push('<div class="sbp-cols">'
        + (b.pro.membersHtml ? '<section class="sbp-col" aria-label="Members">' + b.pro.membersHtml + '</section>' : '')
        + (b.pro.adminHtml ? '<section class="sbp-col" aria-label="Admin">' + b.pro.adminHtml + '</section>' : '')
      + '</div>');
    }
  }
  return '<div class="sb-card sbp-conn" data-conn-id="' + esc(b.id) + '" data-sb-kind="' + esc(b.kind) + '">' + out.join('') + '</div>';
}

/** Pro's figure strip (readings only — never a notice). */
export function tilesHtml(cards, id) {
  return renderOverview({ id: id || 'sbp-ov', eyebrow: 'Shared Brain', cards, minTrack: 96 });
}

/** Pro's members table. `rows` from model.memberRows; `revoke` adds the
 *  admin's Revoke… per member (never for "you"). */
export function membersHtml(o) {
  const m = o || {};
  let body;
  if (m.state === 'loading') body = '<p class="sbp-quiet" aria-busy="true">Reading the members…</p>';
  else if (m.state === 'error') body = noticeWithDetail({ tone: 'error', title: 'Could not read the members.', line: m.error || '', actions: [{ label: 'Try again', attrs: { 'data-sb-act': 'members-retry' } }] }, m.detailHtml);
  else if (!m.rows || !m.rows.length) body = '<p class="sbp-quiet">Nobody has sent pages to this brain yet.</p>';
  else {
    const cols = MEMBER_COLUMNS.concat(m.revoke ? [{ id: 'act', label: 'Remove' }] : []);
    body = table({
      id: 'sbp-members-' + String(m.connId || '').replace(/[^A-Za-z0-9_-]/g, ''),
      caption: 'Members',
      columns: cols,
      pro: true,
      rows: m.rows.map((r) => ({
        id: r.id,
        cells: {
          member: { html: esc(r.name) + (r.short && !r.self ? ' <span class="sbp-faint">' + esc(r.short) + '</span>' : ''), sort: r.name },
          pages: r.pages,
          share: { text: r.share === null ? '—' : r.share + '%', sort: r.share === null ? -1 : r.share },
          last: { text: r.lastText, sort: r.lastSort === null ? -1 : r.lastSort },
          // Its own focus key (fix round, M4): Close on the revoke panel gives
          // focus back to the Revoke… that opened it.
          ...(m.revoke ? { act: { html: r.self ? '' : btn('Revoke…', { 'data-sb-revoke-member': r.fellowId, 'data-sb-key': revokeKey(m.connId, r.fellowId) }), sort: '' } } : {}),
        },
      })),
    });
  }
  return '<h3 class="sbp-eyebrow">Members</h3>' + body + (m.panelHtml || '');
}

/** The focus key of a member's Revoke… (shared with views/shared.js). */
export function revokeKey(connId, fellowId) {
  return String(connId || '') + ':revoke-' + String(fellowId || '');
}

/** Pro's Admin card: Run synthesis, Invite someone (a GitHub brain only) and
 *  Admin token (Rotate admin token…) — each a kit row with its confirm, helper
 *  or outcome under it. In Simple, Run synthesis and Invite someone are drawn
 *  among the rows instead, and Admin token only while its rotate is open,
 *  running or has an outcome (views/shared.js sbSimpleRows). */
export function adminCardHtml(items) {
  return '<h3 class="sbp-eyebrow">Admin</h3><div class="sbp-card sbp-rows">' + (items || []).map(itemHtml).join('') + '</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// THE TAB
// ═══════════════════════════════════════════════════════════════════════════

/** The empty tab (P5-D8): Join opens the wizard IN PLACE; Start is Pro's
 *  second action and Simple's quiet one. */
export function emptyHtml(w, o) {
  const opts = o || {};
  return '<div class="sbp-card sbp-empty">'
    + '<h3 class="sbp-h">' + esc(w.title) + '</h3>'
    + '<p class="sbp-line">' + esc(w.line) + '</p>'
    + (opts.drawnLine ? '<p class="sbp-quiet">' + esc(opts.drawnLine) + '</p>' : '')
    + (opts.error ? opts.error : '')
    + '<div class="sbp-acts">'
      + btn(opts.busy ? 'Turning Shared Brain on…' : w.join, { id: 'sbp-join', 'data-sb-act': 'join', 'data-sb-key': ':join', ...(opts.busy ? { 'aria-disabled': 'true' } : {}) }, 'primary')
      + (opts.pro ? btn(w.start, { id: 'sbp-start', 'data-sb-act': 'start', 'data-sb-key': ':start', ...(opts.busy ? { 'aria-disabled': 'true' } : {}) }) : '')
    + '</div>'
    + (opts.pro ? '' : '<p class="sbp-quiet">Running a group yourself? <button type="button" class="sbp-textbtn" id="sbp-start" data-sb-act="start" data-sb-key=":start">' + esc(w.start) + '</button></p>')
  + '</div>';
}

/** Pro: every brain this install belongs to, then (when `withActs`) Join,
 *  Start and the door to the full Shared Brain page. */
export function brainsHtml(list, w, withActs) {
  const items = Array.isArray(list) ? list : [];
  if (!items.length && !withActs) return '';
  return '<section class="sbp-brains" aria-label="Your shared brains"><h3 class="sbp-eyebrow">Your shared brains</h3>'
    + (items.length ? '<div class="sbp-card">' + items.map((x) => row({ id: 'sbp-brain-' + x.id, title: x.name, meta: x.meta, status: x.status || '' })).join('') + '</div>' : '')
    + (withActs
      ? '<div class="sbp-acts">' + btn(w.join, { 'data-sb-act': 'join', 'data-sb-key': ':join-2' }) + btn(w.start, { 'data-sb-act': 'start', 'data-sb-key': ':start-2' }, 'primary')
        + btn('Open the Shared Brain page', { id: 'btn-sb-open-view' }, 'ghost') + '</div>'
      : '')
  + '</section>';
}

/**
 * The whole tab body (what views/shared.js writes into #dm-shared-host).
 *   m = { pro, state: 'loading'|'flag-error'|'list-error'|'empty'|'orphan'|'ready',
 *         loadingHtml, errorHtml, emptyWords, emptyOpts, orphanHtml,
 *         outcomeHtml, blocks, brains, words }
 */
export function sharedTabHtml(m) {
  const pro = !!m.pro;
  const out = [];
  if (m.outcomeHtml) out.push(m.outcomeHtml);
  if (m.state === 'loading') out.push(m.loadingHtml || '<p class="sbp-quiet" aria-busy="true">Reading your Shared Brain connections…</p>');
  else if (m.state === 'flag-error' || m.state === 'list-error') out.push(m.errorHtml || '');
  else if (m.state === 'empty') out.push(emptyHtml(m.emptyWords, { ...(m.emptyOpts || {}), pro }));
  else if (m.state === 'orphan') out.push(m.orphanHtml || '');
  else for (const b of m.blocks || []) out.push(connectionHtml(b, pro));
  // Simple, a domain already in a brain (fix round, minor 6): joining or
  // starting ANOTHER brain finishes in Simple too — a quiet line, as on the
  // empty tab. Pro has "Your shared brains" with both.
  if (!pro && m.state === 'ready' && m.words) {
    out.push('<p class="sbp-quiet sbp-another">Another group? '
      + '<button type="button" class="sbp-textbtn" data-sb-act="join" data-sb-key=":join-another">' + esc(m.words.join) + '</button>'
      + ' · <button type="button" class="sbp-textbtn" data-sb-act="start" data-sb-key=":start-another">' + esc(m.words.start) + '</button></p>');
  }
  if (pro && m.brains && m.words) {
    if (m.state === 'ready' || m.state === 'orphan') out.push(brainsHtml(m.brains, m.words, true));
    else if (m.state === 'empty') out.push(brainsHtml(m.brains, m.words, false));
  }
  return '<div class="sbp" data-sb-mode="' + (pro ? 'pro' : 'simple') + '">' + out.join('') + '</div>';
}
