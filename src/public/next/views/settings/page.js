// views/settings/page.js — the Settings page's MARKUP, composed only from the
// shared kit (phase 5 of the Simple/Pro redesign, release 1: v4.6.0,
// CONTRACT-settings-v460).
//
// DOM-FREE: every function returns a string from a plain model
// (views/settings/model.js), so scripts/test-settings-page.js renders it in
// plain Node, in both modes, and compares them.
//
// ── WHAT THIS FILE MAY DRAW ─────────────────────────────────────────────────
// The page anatomy (shared/object-page.js), tabs (shared/tabs.js), rows
// (shared/row.js), data tables (shared/table.js), notices (shared/notice.js),
// status chips (shared/status.js) and the figure strip (shared/overview.js).
// Its own classes (`stg-*`, views/settings.css) are LAYOUT ONLY: a panel's
// stack, the lede, the card that holds a list of rows, the quiet line. A
// `stg-` class that names a row, chip, note, table or fold is refused by
// scripts/test-settings-page.js (the kit guard).
//
// ── WHAT IT DOES NOT DRAW ───────────────────────────────────────────────────
// The blocks views/settings.js already draws and fifty-odd suites pin (the
// update panel, the model picker, the key rows, the folder picker, the trash
// list): a tab HOSTS them, the way the Domain page hosts Ingest and Wiki
// health. This file draws the page around them and the Simple rows that
// replace a Pro instrument (one kit Row per provider, per agent).
//
// ── NEVER-HIDE (owner decision D1) ──────────────────────────────────────────
// Every warning, cost, refusal, confirm and outcome is drawn in BOTH modes.
// scripts/test-settings-behaviour.js renders the REAL page tab by tab in both
// modes over fixtures for every never-hide item and runs pageParityFaults.

import { objectPage } from '../../shared/object-page.js';
import { tabs } from '../../shared/tabs.js';
import { row } from '../../shared/row.js';
import { notice } from '../../shared/notice.js';
import { table } from '../../shared/table.js';
import { statusChip } from '../../shared/status.js';
import { renderOverview } from '../../shared/overview.js';
import { explainerWordMark, explainerHtml, explainerLabel } from '../../shared/explainer.js';
import { SETTINGS_TABS_ID, TAB_LEDES, checkChipKind } from './model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** Each tab's "How this works" is the explainer that was its section's ⓘ.
 *  Literal keys, one per tab (scripts/test-explainer-adoption.js reads them). */
const TAB_EXPLAINERS = Object.freeze({
  general: 'settings.general',
  providers: 'settings.providers',
  storage: 'settings.storage',
  mcp: 'settings.mcp',
  trash: 'settings.trash',
});

/**
 * The header: kicker "Settings", the title, ONE status sentence, Show setup
 * guide (the header's secondary action), Pro's figure strip when the tab has
 * one, the tab strip.
 *   m = { pro, sentence, items, tab, strip }
 */
export function renderSettingsHeader(m) {
  const x = m || {};
  return '<div class="stg-head" data-stg-mode="' + (x.pro ? 'pro' : 'simple') + '">' + objectPage({
    kicker: 'Settings',
    title: 'Settings',
    statusSentence: x.sentence || '',
    primaryAction: '<button type="button" class="btn btn-secondary" id="stg-guide-btn">Show setup guide</button>',
    strip: x.pro && typeof x.strip === 'string' ? x.strip : '',
    tabs: tabs({ id: SETTINGS_TABS_ID, label: 'Settings', items: x.items || [], active: x.tab, pro: !!x.pro }),
  }) + '</div>';
}

/** The tab's one sentence and its "How this works", opened in place. */
export function renderTabLede(tab) {
  const key = TAB_EXPLAINERS[tab];
  const mark = key ? explainerWordMark('stg-why-' + tab, key, 'How this works') : null;
  return '<div class="stg-lede"><p class="stg-lede-text">' + esc(TAB_LEDES[tab] || '') + '</p>'
    + (mark ? mark.btn : '') + '</div>' + (mark ? mark.panel : '');
}

/** The panel that holds the selected tab's body. */
export function renderTabPanel(tab, bodyHtml) {
  return '<section class="stg-panel" data-stg-panel="' + esc(tab) + '" role="tabpanel" id="' + SETTINGS_TABS_ID + '-panel-' + esc(tab)
    + '" aria-labelledby="' + SETTINGS_TABS_ID + '-tab-' + esc(tab) + '" tabindex="-1">'
    + renderTabLede(tab) + (bodyHtml || '') + '</section>';
}

/** The quiet line in Simple: what Pro adds, the non-default settings, and
 *  "Turn on Pro ›". '' in Pro. */
export function renderQuietLine(text, pro) {
  if (pro || !text) return '';
  return '<p class="stg-quiet">' + esc(text)
    + ' <button type="button" class="stg-link" data-stg-act="pro-on">Turn on Pro ›</button></p>';
}

// ═══════════════════════════════════════════════════════════════════════════
// AI MODEL & KEYS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * One kit Row per provider (Simple). The row's ONE action opens today's key
 * row in place (Add key / Replace key), which holds Save, Cancel, Disconnect,
 * Test this key and every outcome — so every key task finishes in Simple.
 *   p = { id, name, tagline, connected, keyTail }
 */
export function providerRowHtml(p) {
  const x = p || {};
  const meta = x.connected
    ? (x.keyTail ? 'Key ····' + x.keyTail + ' · saved on this computer' : 'Key saved on this computer')
    : (x.tagline || '');
  return row({
    title: x.name || x.id || '',
    meta,
    status: statusChip(x.connected ? 'ready' : 'off'),
    action: { label: x.connected ? 'Replace key' : 'Add key', attrs: { 'data-stg-key': x.id, 'aria-label': (x.connected ? 'Replace the ' : 'Add a ') + (x.name || x.id) + ' key' } },
  });
}

/** The providers card in Simple: rows (or a provider's open key row) in one card. */
export function providersCardHtml(rowsHtml) {
  return '<div class="stg-card" data-stg-providers>' + (rowsHtml || '') + '</div>';
}

/** The typical-article price under "Your AI model" (P5-D10): the same words
 *  Domain › Add's run line says. */
export function typicalArticleHtml(words) {
  if (!words) return '';
  return '<p class="stg-typical" data-stg-typical>' + esc(words) + '</p>';
}

/**
 * Chat, in one row (Simple and Pro): "Answers on ‹model›" and Chat's quiet-line
 * range. `pick` = the composer's remembered pick on this computer, said.
 */
export function chatRowHtml(c) {
  const x = c || {};
  if (!x.label) return '';
  const meta = [x.price, x.pick ? 'your pick in Chat: ' + x.pick : 'the same model unless you pick another in Chat'].filter(Boolean).join(' · ');
  return '<div class="stg-card" data-stg-chat>' + row({ title: 'Answers on ' + x.label, meta }) + '</div>';
}

/** Pro's figure strip on AI model & keys. */
export function aiStripHtml(cards) {
  if (!Array.isArray(cards) || !cards.length) return '';
  return renderOverview({ id: 'stg-ai-ov', eyebrow: 'Overview', cards, minTrack: 96,
    infoText: explainerHtml('settings.providers'), infoLabel: explainerLabel('settings.providers'), infoHtml: true });
}

// ═══════════════════════════════════════════════════════════════════════════
// GENERAL › SYSTEM CHECK
// ═══════════════════════════════════════════════════════════════════════════

/** Pro: every check as a kit table with its detail. */
export function checksTableHtml(checks) {
  const list = Array.isArray(checks) ? checks : [];
  if (!list.length) return '';
  return table({
    id: 'stg-checks',
    caption: 'Every check, with its detail',
    columns: [{ id: 'check', label: 'Check' }, { id: 'result', label: 'Result' }, { id: 'detail', label: 'Detail' }],
    rows: list.map((c, i) => ({ id: 'c' + i, cells: {
      check: String(c.label || ''),
      result: { html: statusChip(checkChipKind(c.status)), sort: String(c.status || '') },
      detail: String(c.detail || ''),
    } })),
    pro: true,
  });
}

/** Pro: the install's facts in one line. */
export function installFactsHtml(line) {
  if (!line) return '';
  return '<p class="stg-facts" data-stg-install-facts><span class="stg-facts-k">This install</span> ' + esc(line) + '</p>';
}

// ═══════════════════════════════════════════════════════════════════════════
// KNOWLEDGE FOLDER
// ═══════════════════════════════════════════════════════════════════════════

/** "4 domains · 5,202 pages" under the folder (both modes). */
export function folderSentenceHtml(text) {
  if (!text) return '';
  return '<p class="stg-sentence" data-stg-folder-sentence>' + esc(text) + '</p>';
}

/** A failing saved GitHub token, said as a needs-you notice (both modes). */
export function ghTokenFailNotice(failed, repo) {
  if (!failed) return '';
  return notice({ tone: 'attention', title: 'Your saved GitHub token did not read that repository.',
    line: (repo ? 'The test of ' + repo + ' failed, so a project mirroring it cannot update. ' : '')
      + 'Replace the token, or check that it can read the repository.' });
}

// ═══════════════════════════════════════════════════════════════════════════
// AGENTS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * One kit Row per agent on this computer (Simple): status chip and ONE
 * action — Fix / Connect, which opens the Projects connect flow (owner D8).
 *   a = { id, label, state: 'ready'|'needs-you'|'off'|'unknown', meta }
 */
export function agentRowHtml(a) {
  const x = a || {};
  const kind = ['ready', 'needs-you', 'off', 'unknown'].includes(x.state) ? x.state : 'unknown';
  const action = kind === 'ready' ? null
    : { label: kind === 'needs-you' ? 'Fix' : 'Connect', attrs: { 'data-mcpi-act': 'to-projects', 'data-stg-agent': x.id || '' } };
  return row({ title: x.label || x.id || '', meta: x.meta || '', status: statusChip(kind), action });
}

/** The agents card in Simple. */
export function agentsCardHtml(rowsHtml, emptyWords) {
  return '<div class="stg-card" data-stg-agents>' + (rowsHtml || ('<p class="stg-empty">' + esc(emptyWords || 'No agent found on this computer yet.') + '</p>')) + '</div>';
}
