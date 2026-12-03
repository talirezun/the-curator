// views/sync/page.js — the Sync page's MARKUP, composed only from the shared
// kit (phase 5 of the Simple/Pro redesign, CONTRACT-sync-v480).
//
// DOM-FREE: every function returns a string from a plain model
// (views/sync/model.js) plus TRUSTED fragments views/sync.js composed from
// today's parts (the deletion question, the Replace token form, the backup
// report, the connect card — kept as they are, their words pinned by their
// own suites). scripts/test-sync-page.js renders it in plain Node in both modes.
//
// ── WHAT THIS FILE MAY DRAW ─────────────────────────────────────────────────
// The page anatomy (shared/object-page.js), tabs and segmented
// (shared/tabs.js), rows (shared/row.js), status chips (shared/status.js),
// tables (shared/table.js), notices (shared/notice.js) and the figure strip
// (shared/overview.js). Its own classes (`syn-*`, views/sync.css) are LAYOUT
// ONLY: the column's stack, the card that holds the rows, a toolbar, the
// filter field, the quiet lines. A `syn-` class that names a row, chip, note,
// table or fold is refused by scripts/test-sync-page.js (the kit guard).
//
// ── THE COLUMN ──────────────────────────────────────────────────────────────
//   header      kicker Sync, the title, ONE sentence, Back up now, "···", ⓘ;
//               Pro adds the figure strip and the tab strip.
//   alerts      EVERY warning, question, error, form and outcome — the
//               deletion question, an error in full with its support line,
//               the Replace token form, the Disconnect confirm, the split
//               install, the wait on another write, the run outcome. ABOVE
//               the tabs, in both modes, so no tab ever hides one (the
//               never-hide rule, D1), and drawn once, so its ids are unique.
//   panels      Now (both modes: the Up, Down and Shared Brain rows); Pro:
//               Changes, Connection. A panel that is not the selected tab is
//               `hidden`, never removed: a tab switch paints nothing.
//   foot        under every tab, both modes: the backup report, the no-undo
//               line, and in Simple the one quiet "More in Pro" line.

import { objectPage } from '../../shared/object-page.js';
import { tabs, segmented } from '../../shared/tabs.js';
import { row } from '../../shared/row.js';
import { statusChip } from '../../shared/status.js';
import { notice } from '../../shared/notice.js';
import { table } from '../../shared/table.js';
import { renderOverview } from '../../shared/overview.js';
import { explainerMark } from '../../shared/explainer.js';
import { fmtCount } from '../../shared/format.js';
import {
  SYNC_TABS_ID, SYNC_TAB_ITEMS, MORE_IN_PRO_LINE, SYNC_UNDO_NOTE, MENU_NOTE, TAB_LEDES, TOKEN_FACT,
  splitFirstSentence, supportLine, domainWord,
} from './model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function chipOf(st) {
  if (!st) return '';
  if (st.count !== undefined) return statusChip(st.kind, { count: st.count, label: st.label });
  return st.label ? statusChip(st.kind, { label: st.label }) : statusChip(st.kind);
}

/** The attributes of a top-level panel (leading space). */
export function panelAttrs(tab, active) {
  return ' data-syn-panel="' + esc(tab) + '" id="' + SYNC_TABS_ID + '-panel-' + esc(tab) + '"'
    + ' role="tabpanel" aria-labelledby="' + SYNC_TABS_ID + '-tab-' + esc(tab) + '" tabindex="-1"'
    + (active ? '' : ' hidden');
}

/**
 * The header.
 *   m = { pro, sentence, statusMark, primaryHtml, menuHtml, tiles, tab, connected }
 */
export function syncHeader(m) {
  const pro = !!m.pro && !!m.connected;
  const info = explainerMark('sync-page-info', 'sync.page');
  // Wrapped so its figures break only at a space at 375 px (the page's
  // `overflow-wrap: anywhere` broke "unkno/wn", audit 10).
  const strip = pro && Array.isArray(m.tiles) && m.tiles.length
    ? '<div class="syn-strip">' + renderOverview({ id: 'syn-ov', eyebrow: 'Overview', cards: m.tiles, minTrack: 96 }) + '</div>'
    : '';
  return '<div class="syn-head" data-syn-mode="' + (m.pro ? 'pro' : 'simple') + '">' + objectPage({
    // B-25 (owner, 2026-12-02): the place reads Backup on screen — your own
    // copy on GitHub and your other computers. The view id and API stay sync.
    kicker: 'Backup',
    title: 'Backup and your computers',
    statusSentence: m.sentence,
    statusMark: m.statusMark || '',
    primaryAction: m.primaryHtml || '',
    moreMenu: (m.menuHtml || '') + info.btn,
    strip,
    tabs: pro ? tabs({ id: SYNC_TABS_ID, label: 'Sync', items: SYNC_TAB_ITEMS, active: m.tab, pro: true }) : '',
  }) + info.panel + '</div>';
}

/** An error in full: its first sentence as the title, the rest, and the support line. */
export function errorNotice(message, detail, code, id) {
  const { title, line } = splitFirstSentence(message);
  const sup = supportLine(detail, code);
  return '<div class="syn-alert"' + (id ? ' id="' + esc(id) + '"' : '') + '>'
    + notice({ tone: 'error', title: title || 'Sync could not finish.', line, detail: sup }) + '</div>';
}

/**
 * The status READ failed (sync fix round, audit M1): said in full, with Try
 * again, in both modes — never "Not connected", never the connect form.
 */
export function statusReadNotice(message, detail, code, retrying) {
  const { title, line } = splitFirstSentence(message || 'The Curator could not read the sync status.');
  const sup = supportLine(detail, code);
  return '<div class="syn-alert" id="sync-status-read-failed" data-never-pro>' + notice({
    tone: 'error',
    title: 'The sync status could not be read.',
    line: [title, line].filter(Boolean).join(' ') + ' Nothing was changed. Try again; if it keeps failing, restart The Curator.',
    detail: sup,
    actions: [{ label: retrying ? 'Reading…' : 'Try again', primary: true, attrs: { 'data-syn-act': 'status-retry', ...(retrying ? { 'aria-disabled': 'true' } : {}) } }],
  }) + '</div>';
}

/** An outcome: what happened, in words. */
export function outcomeNotice(message) {
  const { title, line } = splitFirstSentence(message);
  return '<div class="syn-alert" id="sync-outcome" data-never-pro>' + notice({ tone: 'info', title, line }) + '</div>';
}

/** A warning that asks nothing (the split install, the wait on another write). */
export function attentionNotice(title, line, id) {
  return '<div class="syn-alert"' + (id ? ' id="' + esc(id) + '"' : '') + '>' + notice({ tone: 'attention', title, line }) + '</div>';
}

/**
 * The alerts column child: every never-hide item, in both modes.
 *   m = { items: [html…] } — each already a notice or one of today's cards.
 */
export function alertsChild(items) {
  const list = (Array.isArray(items) ? items : []).filter(Boolean);
  return '<div class="syn-alerts" data-syn-alerts aria-live="polite">' + list.join('') + '</div>';
}

/**
 * The Now panel: the Up, Down and Shared Brain rows.
 *   m = { active, rows: [{id,title,meta,status,action?}] }
 */
export function nowPanel(m) {
  // `mark`: the held "checking…" mark (views/sync.js checkingFigureHtml) on a
  // figure painted from the last visit's read, after its chip (audit 7).
  const rows = (m.rows || []).map((r) => row({
    id: r.id, title: r.title, meta: r.meta, status: chipOf(r.status) + (r.mark || ''),
    action: r.action || null,
  })).join('');
  return '<section class="syn-panel"' + panelAttrs('now', m.active) + '>'
    + '<div class="syn-card">' + rows + '</div>'
    + '</section>';
}

/**
 * The foot, after every panel and so under every tab, in both modes: the
 * backup report (what is not backed up — never-hide), the no-undo line
 * beside wherever the run buttons are (v3.71.1), and in Simple the one quiet
 * line naming what Pro adds.
 *   m = { pro, backupHtml }
 */
export function footChild(m) {
  return '<div class="syn-foot">'
    + (m.backupHtml || '')
    + '<p class="syn-quiet" data-never-pro>' + esc(SYNC_UNDO_NOTE) + ' ' + esc(MENU_NOTE) + '</p>'
    + (m.pro ? '' : '<p class="syn-quiet">' + esc(MORE_IN_PRO_LINE)
      + ' <button type="button" class="syn-link" data-syn-act="pro-on">Turn on Pro ›</button></p>')
    + '</div>';
}

export const DOMAIN_COLUMNS = Object.freeze([
  { id: 'domain', label: 'Domain', sort: true },
  { id: 'up', label: 'Up', numeric: true, sort: true },
  { id: 'down', label: 'Down', numeric: true, sort: true },
]);
export const FILE_COLUMNS = Object.freeze([
  { id: 'path', label: 'Path', sort: true },
  { id: 'change', label: 'Change', sort: true },
  { id: 'domain', label: 'Domain', sort: true },
]);

/** The By domain table. rows = model.byDomainRows; dotOf(domain) → identity class. */
export function byDomainTable(rows, dotOf, sortBy) {
  if (!rows || !rows.length) return '<p class="syn-quiet">No domains in this backup yet.</p>';
  return table({
    id: 'syn-domains', caption: 'By domain', columns: DOMAIN_COLUMNS, pro: true, sortBy: sortBy || null,
    rows: rows.map((r) => {
      const dot = typeof dotOf === 'function' ? dotOf(r.domain) : '';
      return {
        id: 'd-' + (r.domain || 'top'),
        cells: {
          domain: { html: (dot ? '<span class="cur-sb-dot ' + esc(dot) + '" aria-hidden="true"></span> ' : '') + esc(domainWord(r.domain)), sort: domainWord(r.domain) },
          up: r.up === null ? { text: 'unknown', sort: -1 } : r.up,
          down: r.down === null ? { text: 'unknown', sort: -1 } : r.down,
        },
      };
    }),
  });
}

/** The Files region (re-drawn alone while the filter is typed in). */
export function filesRegion(fr, shownLine, sortBy, state) {
  if (state === 'loading') return '<p class="syn-quiet" aria-busy="true">Reading the list of files…</p>';
  if (state === 'error') return '';
  const body = fr.rows.length
    ? table({
      // Named by the "Files" heading above its filter, not a second caption.
      id: 'syn-files', columns: FILE_COLUMNS, pro: true, sortBy: sortBy || null,
      rows: fr.rows.map((r, i) => ({ id: 'f' + i, cells: { path: { html: '<span class="syn-path">' + esc(r.path) + '</span>', sort: r.path }, change: r.change, domain: r.domain } })),
    })
    : '<p class="syn-quiet">' + (fr.listed ? 'No file matches that filter.' : 'Nothing in this direction.') + '</p>';
  return body + (shownLine ? '<p class="syn-quiet syn-shown">' + esc(shownLine)
    + (fr.more > 0 ? ' · <button type="button" class="syn-link" id="syn-files-all" data-syn-act="files-all">Show all</button>' : '') + '</p>' : '');
}

/**
 * The Changes panel (Pro).
 *   m = { active, runButtonsHtml, domainRows, dotOf, domainsSort, filesState,
 *         filesError, filter, dir, upTotal, downTotal, filesHtml }
 */
export function changesPanel(m) {
  const head = '<p class="syn-lede">' + esc(TAB_LEDES.changes) + '</p>';
  const dir = segmented({
    id: 'syn-dir', label: 'Which direction',
    items: [
      { id: 'up', label: 'Up' + (typeof m.upTotal === 'number' ? ' ' + fmtCount(m.upTotal) : '') },
      { id: 'down', label: 'Down' + (typeof m.downTotal === 'number' ? ' ' + fmtCount(m.downTotal) : '') },
    ],
    active: m.dir === 'down' ? 'down' : 'up',
  });
  const filesErr = m.filesState === 'error'
    ? notice({ tone: 'error', title: 'The list of files could not be read.', line: m.filesError || '', actions: [{ label: 'Try again', attrs: { 'data-syn-act': 'pending-retry' } }] })
    : '';
  return '<section class="syn-panel"' + panelAttrs('changes', m.active) + '>'
    + head
    + '<div class="syn-toolbar">' + (m.runButtonsHtml || '') + '</div>'
    + '<div class="syn-split">'
    // By domain is named by its own table caption (shared/table.js).
    + '<div class="syn-col">' + byDomainTable(m.domainRows, m.dotOf, m.domainsSort) + '</div>'
    + '<div class="syn-col"><h2 class="syn-h" id="syn-files-h">Files</h2>'
    + filesErr
    + '<div class="syn-toolbar"><input type="search" class="syn-filter" id="syn-files-filter" placeholder="Filter files…" aria-label="Filter files" value="' + esc(m.filter || '') + '">' + dir + '</div>'
    + '<div id="syn-files-region">' + (m.filesHtml || '') + '</div>'
    + '</div></div>'
    + '</section>';
}

/**
 * The Connection panel (Pro).
 *   m = { active, repo, folder, busy }
 */
export function connectionPanel(m) {
  const off = m.busy ? { 'aria-disabled': 'true' } : {};
  const rows = [
    row({ id: 'repo', title: 'Repository', meta: m.repo + ' · branch main', action: { label: 'Replace token…', attrs: { 'data-syn-act': 'token-open', ...off } } }),
    row({ id: 'folder', title: 'Folder this backup is bound to', meta: m.folder
      ? m.folder + ' · the folder cannot change while connected'
      : 'Not recorded yet — the next sync records it' }),
    row({ id: 'token', title: 'Token', meta: TOKEN_FACT }),
    row({ id: 'disconnect', title: 'Disconnect this repository…', meta: 'Your files stay exactly as they are; only the sync connection is removed.', action: { label: 'Disconnect…', attrs: { 'data-syn-act': 'disconnect-open', ...off } } }),
  ].join('');
  return '<section class="syn-panel"' + panelAttrs('connection', m.active) + '>'
    + '<p class="syn-lede">' + esc(TAB_LEDES.connection) + '</p>'
    + '<div class="syn-card">' + rows + '</div>'
    + '</section>';
}

/** "···" menu options (shared/listbox.js action rows). */
export function syncMenuOptions({ busy } = {}) {
  return [
    { value: 'token', label: 'Replace token…', action: true, disabled: !!busy },
    { value: 'disconnect', label: 'Disconnect…', action: true, disabled: !!busy },
  ];
}
