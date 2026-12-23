// views/settings/page.js — the Settings page's MARKUP, composed only from the
// shared kit (phase 5 of the Simple/Pro redesign, release 1: v4.6.0,
// CONTRACT-settings-v460).
//
// DOM-FREE: every function returns a string from a plain model
// (views/settings/model.js), so scripts/test-settings-page.js renders it in
// plain Node.
//
// ── WHAT THIS FILE MAY DRAW ─────────────────────────────────────────────────
// The page anatomy (shared/object-page.js), tabs (shared/tabs.js), rows
// (shared/row.js), data tables (shared/table.js), notices (shared/notice.js),
// and status chips (shared/status.js).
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
// Every warning, cost, refusal, confirm and outcome is on the page, not in a
// fold. scripts/test-settings-behaviour.js renders the REAL page tab by tab.

import { objectPage } from '../../shared/object-page.js';
import { tabs } from '../../shared/tabs.js';
import { row } from '../../shared/row.js';
import { notice } from '../../shared/notice.js';
import { table } from '../../shared/table.js';
import { statusChip } from '../../shared/status.js';
import { explainerMark } from '../../shared/explainer.js';
import { SETTINGS_TABS_ID, checkChipKind } from './model.js';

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
  trash: 'settings.trash',
});

/** An ⓘ whose panel ends in facts of THIS computer (the install, the trash's folders): one press, no line on the page. `more` is trusted HTML. */
export const markWith = (mark, more) => (mark && more ? { btn: mark.btn, panel: mark.panel.replace(/<\/div>$/, () => more + '</div>') } : mark);

/**
 * The header (v4.21.0, owner-approved redesign): the title, ONE status
 * sentence, the tab's ⓘ beside the title (its "How this works", opened in
 * place under the sentence), the tab strip. No kicker (it said "Settings"
 * above "Settings"), no lede line under the tabs (the tab's name says it),
 * no figure strip (every figure is on a row below). No header action.
 *   m = { sentence, items, tab, more } — `more`: the facts that end the ⓘ's panel
 */
export function renderSettingsHeader(m) {
  const x = m || {};
  const key = TAB_EXPLAINERS[x.tab];
  const mark = key ? markWith(explainerMark('stg-why-' + x.tab, key), x.more) : null;
  return '<div class="stg-head">' + objectPage({
    title: 'Settings',
    titleInfo: mark ? mark.btn : '',
    statusSentence: x.sentence || '',
    subline: mark ? mark.panel : '',
    tabs: tabs({ id: SETTINGS_TABS_ID, label: 'Settings', items: x.items || [], active: x.tab }),
  }) + '</div>';
}

/** The panel that holds the selected tab's body. */
export function renderTabPanel(tab, bodyHtml) {
  return '<section class="stg-panel" data-stg-panel="' + esc(tab) + '" role="tabpanel" id="' + SETTINGS_TABS_ID + '-panel-' + esc(tab)
    + '" aria-labelledby="' + SETTINGS_TABS_ID + '-tab-' + esc(tab) + '" tabindex="-1">'
    + (bodyHtml || '') + '</section>';
}

// ═══════════════════════════════════════════════════════════════════════════
// AI MODEL & KEYS
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
// GENERAL › SYSTEM CHECK
// ═══════════════════════════════════════════════════════════════════════════

/** Every check as a kit table with its detail. */
export function checksTableHtml(checks) {
  const list = Array.isArray(checks) ? checks : [];
  if (!list.length) return '';
  return table({
    id: 'stg-checks',
    caption: 'Every check, with its detail',
    columns: [{ id: 'check', label: 'Check' }, { id: 'result', label: 'Result' }, { id: 'detail', label: 'Detail' }],
    rows: list.map((c, i) => ({ id: 'c' + i, cells: {
      check: String(c.label || ''),
      // A reading (`info`) has no verdict: "—", never a guessed chip.
      result: checkChipKind(c.status) ? { html: statusChip(checkChipKind(c.status)), sort: String(c.status || '') } : { html: '<span aria-label="A reading, not a check">—</span>', sort: 'info' },
      detail: String(c.detail || ''),
    } })),
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// KNOWLEDGE FOLDER
// ═══════════════════════════════════════════════════════════════════════════
