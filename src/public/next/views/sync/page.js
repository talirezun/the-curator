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
import { statusChip, markerShape, marker, stateDoor, MARKER_WORDS } from '../../shared/status.js';
import { needsBand, primaryCount } from '../../shared/bands.js';
import { button, infoTip, linkButton } from '../../shared/button.js';
import { setupDoor } from '../projects/doors.js';
import { icon } from '../../shared/icons.js';
import { drawerSection, drawerGroup, drawerFacts, drawerNote } from '../../shared/drawer.js';
import { notice } from '../../shared/notice.js';
import { table } from '../../shared/table.js';
import { renderOverview } from '../../shared/overview.js';
import { explainerMark } from '../../shared/explainer.js';
import { fmtCount } from '../../shared/format.js';
import {
  SYNC_TABS_ID, SYNC_TAB_ITEMS, MORE_IN_PRO_LINE, SYNC_UNDO_NOTE, MENU_NOTE, TAB_LEDES, TOKEN_FACT,
  splitFirstSentence, supportLine, domainWord, domainShown, AUTO_BACKUP_WORDS,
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
  const info = explainerMark('sync-page-info', 'backup.page');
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
    tabs: pro ? tabs({ id: SYNC_TABS_ID, label: 'Backup', items: SYNC_TAB_ITEMS, active: m.tab, pro: true }) : '',
  }) + info.panel + '</div>';
}

/** An error in full: its first sentence as the title, the rest, and the support line. */
export function errorNotice(message, detail, code, id) {
  const { title, line } = splitFirstSentence(message);
  const sup = supportLine(detail, code);
  return '<div class="syn-alert"' + (id ? ' id="' + esc(id) + '"' : '') + '>'
    + notice({ tone: 'error', title: title || 'Backup could not finish.', line, detail: sup }) + '</div>';
}

/**
 * The status READ failed (sync fix round, audit M1): said in full, with Try
 * again, in both modes — never "Not connected", never the connect form.
 */
export function statusReadNotice(message, detail, code, retrying) {
  const { title, line } = splitFirstSentence(message || 'The Curator could not read the Backup status.');
  const sup = supportLine(detail, code);
  return '<div class="syn-alert" id="sync-status-read-failed" data-never-pro>' + notice({
    tone: 'error',
    title: 'The Backup status could not be read.',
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
      + ' ' + linkButton({ label: 'Turn on Pro', attrs: { 'data-syn-act': 'pro-on' } }) + '</p>')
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
    row({ id: 'repo', title: 'Repository', meta: m.repo + ' · branch main', action: { label: 'Replace GitHub token…', attrs: { 'data-syn-act': 'token-open', ...off } } }),
    row({ id: 'folder', title: 'Folder this backup is bound to', meta: m.folder
      ? m.folder + ' · the folder cannot change while connected'
      : 'Not recorded yet — the next backup records it' }),
    row({ id: 'token', title: 'GitHub token', meta: TOKEN_FACT }),
    row({ id: 'disconnect', title: 'Disconnect this repository', meta: 'Your files stay exactly as they are; only the Backup connection is removed.' }),
  ].join('');
  // SIMPLIFY #24 (DESIGN.md verb map): Disconnect is the kit's destructive
  // outline; it opens the confirm (sync.js openDisconnect).
  return '<section class="syn-panel"' + panelAttrs('connection', m.active) + '>'
    + '<p class="syn-lede">' + esc(TAB_LEDES.connection) + '</p>'
    + '<div class="syn-card">' + rows + '</div>'
    + '<div class="syn-toolbar">' + button({ kind: 'destructive', size: 'sm', label: 'Disconnect', asks: true, attrs: { 'data-syn-act': 'disconnect-open', ...off } }) + '</div>'
    + '</section>';
}

// ── v4.17.0 (P2, owner A8): NOT CONNECTED — the page SHOWS, Setup DOES ──
// The connect form left the page's first screen: ONE door into Setup ›
// Backup › Connect (F's `backup-connect` flow). Setup hands a connect that
// needs a choice about files already on both sides back to this page, so the
// page keeps that form behind ONE link ("…choose how they combine"); while the
// form is open the door is not drawn (one connect control on the screen).
export const CONNECT_DOOR_ID = 'syn-connect-door';
export const CONNECT_DOOR_LABEL = 'Connect Backup…';
export const CONNECT_DOOR_TARGET = Object.freeze({ section: 'backup', item: 'backup', flow: 'backup-connect' });
export const CONNECT_HERE_LABEL = 'Files already here and on GitHub? Choose how they combine';

/** The not-connected page's body: what Backup is, the ONE door, the choice link. */
export function notConnectedHtml() {
  return '<div class="sync-setup-card" data-syn-connect>'
    + '<div class="sync-setup-title">Back up to a private GitHub repository</div>'
    + '<p class="settings-hint-text">Your knowledge folder is copied to GitHub, so another computer can start from it. Setup connects it in three steps.</p>'
    + '<div class="syn-toolbar">' + setupDoor(CONNECT_DOOR_TARGET, { label: CONNECT_DOOR_LABEL, size: 'md', id: CONNECT_DOOR_ID }) + '</div>'
    + '<p class="settings-hint-text">' + linkButton({ label: CONNECT_HERE_LABEL, attrs: { 'data-syn-act': 'connect-here' } }) + '</p>'
    + '</div>';
}


// ═══════════════════════════════════════════════════════════════════════════
//  v4.12.0 — THE BACKUP PAGE (pictures b1 b2 b3 b4 b5 p3)
// ═══════════════════════════════════════════════════════════════════════════
// Drawn from the kit: object page, needs band (shared/bands.js), rows,
// markers' shapes (shared/status.js), buttons, drawer parts. The GLANCE (this
// computer ⇄ GitHub ⇄ other computers) has no kit part yet (shared/viz.js's
// flowDiagram names brains and takes only its own verbs), so it is drawn here
// as LAYOUT (`syn-gl-*`) around kit markers — reported to the orchestrator.

/**
 * A state mark with this page's words. A fixed word is drawn by the kit's
 * marker() from shared/status.js's closed vocabulary (v4.12.0 integration:
 * 'Not in the backup', 'Token works', 'Token refused', …). The age and count
 * forms ("Backed up 12 min ago", "14 changes waiting", the Time Machine
 * sentences) are composed here in the SAME markup — markerShape, the kit's
 * classes — since a closed list cannot hold an age.
 */
export function stateMark(kind, word) {
  if (Object.prototype.hasOwnProperty.call(MARKER_WORDS, kind) && MARKER_WORDS[kind].indexOf(word) !== -1) return marker(kind, { word });
  return '<span class="kit-mk kit-mk-' + esc(kind) + '" data-state="' + esc(kind) + '">' + markerShape(kind) +
    '<span class="kit-mk-word">' + esc(word) + '</span></span>';
}

/** Back up now, in its place (model.backUpNowPlace); '' when a need's row holds it. */
export function backUpNowButton(place, acting, disabled) {
  if (place === 'none') return '';
  const label = acting === 'sync' ? 'Backing up…' : 'Back up now';
  return '<button type="button" class="btn ' + (place === 'primary' ? 'btn-primary' : 'btn-secondary') + '" id="btn-sync-now" data-syn-place="' + esc(place) + '"' + (disabled ? ' disabled' : '') + '>'
    + '<span class="sync-now-icon' + (acting === 'sync' ? ' is-spinning' : '') + '">' + icon('sync', { size: 14 }) + '</span> ' + esc(label) + '</button>';
}

/** The glance picture (b1/b2): this computer ⇄ GitHub ⇄ each other computer. */
export function glanceHtml(g, figMark) {
  // `figMark`: the held "checking…" mark (views/sync.js checkingFigureHtml)
  // after each count of this computer's edge, while a kept read refreshes.
  const fm = typeof figMark === 'string' ? figMark : '';
  const node = (nd, kind) => '<div class="syn-gl-node" data-gl-node="' + esc(nd.id) + '"' + (kind === 'this' ? ' data-gl-this' : '') + '>'
    + '<p class="syn-gl-name">' + icon(kind === 'github' ? 'git' : 'computer', { size: 15 }) + '<span class="syn-gl-title">' + esc(nd.name) + '</span>'
    + (nd.tag ? '<span class="syn-gl-tag">' + esc(nd.tag) + '</span>' : '') + '</p>'
    + (kind === 'github' ? '<p class="syn-gl-repo"><code>' + esc(nd.repo) + '</code></p>' : '<p class="syn-gl-mark">' + stateMark(nd.mark.kind, nd.mark.word) + '</p>')
    + (nd.sub ? '<p class="syn-gl-sub">' + esc(nd.sub) + '</p>' : '')
    // H1: another computer's newer saves on GitHub, not here yet.
    + (nd.saves ? '<p class="syn-gl-sub syn-gl-saves" data-gl-saves>' + markerShape('waiting') + ' ' + esc(nd.saves) + '</p>' : '') + '</div>';
  const edge = (top, bottom, tone, id, mk) => '<div class="syn-gl-edge" data-gl-edge="' + esc(id) + '" data-tone="' + esc(tone) + '">'
    + (top ? '<span class="syn-gl-label">' + esc(top) + (mk || '') + '</span>' : '<span class="syn-gl-label syn-gl-label-none" aria-hidden="true"></span>') + '<span class="syn-gl-line" aria-hidden="true"></span>'
    + '<span class="syn-gl-label">' + esc(bottom) + (mk || '') + '</span></div>';
  let out = node(g.thisNode, 'this') + edge(g.edge.up, g.edge.down, g.edge.tone, 'this-github', fm) + node(g.github, 'github');
  for (const o of g.others) out += edge(o.edge.top, o.edge.bottom, o.edge.tone, 'github-' + o.id) + node(o, 'other');
  return '<section class="syn-gl" data-syn-glance data-others="' + g.others.length + '" aria-label="This computer, GitHub and your other computers"><div class="syn-gl-in"' + (g.others.length > 1 ? ' data-many' : '') + '>' + out + '</div></section>';
}

/** The needs band (only from `needs`): the first fix is the view's one primary. */
export function backupNeedsHtml(items, disabled, stepDown) {
  if (!items || !items.length) return '';
  const firstBackUp = items.findIndex((it) => it.fix.act === 'back-up-now');
  return '<div class="syn-needs">' + needsBand({
    items: items.map((it, i) => ({
      icon: it.icon, reason: it.reason, detail: it.detail,
      fix: button({ kind: i === 0 && !stepDown ? 'primary' : 'secondary', size: 'sm', label: it.fix.label, disabled: !!disabled,
        id: i === firstBackUp ? 'btn-sync-now' : undefined,
        attrs: { 'data-syn-act': 'need-' + it.fix.act, 'data-need': it.id } }),
    })),
  }) + '</div>';
}

/** The page's rows (Simple; Pro's Now). */
export function backupRowsHtml(rows) {
  return '<div class="syn-card" data-syn-list>' + rows.map((r) => row({
    id: r.id, icon: r.icon, title: r.title, meta: r.meta, opens: !!r.opens, wrap: true, wrapMeta: r.wrapMeta === true, targetId: 'syn-open-' + r.id,
    // v4.19.1 (F47): a refused GitHub token is replaced on THIS page (Setup's own step opens it here), so its word is that press.
    status: r.mark ? stateDoor(stateMark(r.mark.kind, r.mark.word), null, r.mark.word === 'GitHub token refused' ? { word: r.mark.word, attrs: { 'data-syn-act': 'token-open' }, act: 'replace the GitHub token', id: 'syn-door-' + r.id } : { word: r.mark.word }) : '',
    action: r.link ? { label: r.link, attrs: { 'data-syn-act': 'open-' + r.id } } : null,
  })).join('') + '</div>';
}

/** The quiet line under the page: the backup is plain markdown in your own GitHub repository. */
export function backupQuietLine(pro) {
  return '<p class="syn-quiet syn-quiet-line">' + icon('git', { size: 14 }) + ' <span>Plain markdown in your own GitHub repository</span>'
    + (pro ? '' : '<span class="syn-quiet-pro">More in Pro ' + linkButton({ label: 'Turn on Pro', attrs: { 'data-syn-act': 'pro-on' } }) + '</span>') + '</p>';
}

/**
 * The whole connected page (b1/b2 Simple; b3 Pro).
 *   m = { pro, headline:{lead,rest}, statusMark, thisLineHtml, backUpHtml, menuHtml,
 *         alertsHtml, glanceHtml, needsHtml, rowsHtml, tabsHtml, panelsHtml }
 * Simple: header → glance → needs → rows → quiet line; no tabs.
 * Pro: header → tabs → the panels (Now holds glance → needs → rows).
 * ONE primary per view: a need's fix wins it (shared/bands.js's rule) — THROWS.
 */
export function backupPage(m) {
  const info = explainerMark('sync-page-info', 'backup.page');
  const rest = m.headline.rest ? '<span class="syn-head-rest"> ' + esc(m.headline.rest) + '</span>' : '';
  const html = '<div class="syn-head syn-head-v412" data-syn-mode="' + (m.pro ? 'pro' : 'simple') + '">' + objectPage({
    kicker: 'Backup',
    title: 'Backup and your computers',
    titleInfo: info.btn,
    statusSentence: m.headline.lead,
    statusMark: rest + (m.statusMark || ''),
    primaryAction: m.backUpHtml || '',
    moreMenu: m.menuHtml || '',
    strip: (m.thisLineHtml || '') + (m.pro ? '' : (m.glanceHtml || '')),
    needs: m.pro ? '' : (m.needsHtml || ''),
    tabs: m.pro ? m.tabsHtml : '',
  }) + info.panel + '</div>'
    + (m.alertsHtml || '')
    + (m.pro ? (m.panelsHtml || '') : (m.rowsHtml || ''))
    + backupQuietLine(m.pro);
  const p = primaryCount(html);
  if (p > 1) throw new Error('backupPage: one primary per view (got ' + p + ')');
  if (m.needsHtml && primaryCount(m.backUpHtml || '') > 0) throw new Error('backupPage: the needs-you fix wins the primary');
  return html;
}

/** Pro's Now panel: the glance → the needs → the rows. */
export function backupNowPanel(m) {
  return '<section class="syn-panel"' + panelAttrs('now', m.active) + '>' + (m.glanceHtml || '') + (m.needsHtml || '') + (m.rowsHtml || '') + '</section>';
}

/** The original-files drawer's body (b4). `d` = model.originalsDrawerModel; `garbledHtml` from views/sync/garbled.js. */
export function originalsDrawerBody(d, garbledHtml) {
  // H9: the counts under the verdict (the drawer's line), then why.
  const why = '<p class="kit-drawer-lede syn-dr-counts">' + esc(d.line) + '</p><p class="kit-drawer-lede">' + esc(d.whyWords) + '</p>';
  const doms = drawerGroup({
    label: 'By domain · ' + fmtCount(d.domains.length),
    rows: d.domains.map((x) => ({
      icon: 'domain', title: x.name || x.domain, sub: x.meta,
      action: x.revealable ? { kind: 'quiet', label: d.revealWord, attrs: { 'data-syn-act': 'reveal', 'data-domain': x.domain } } : null,
    })),
  });
  const keep = drawerSection({
    label: 'Ways to keep a copy',
    body: (d.timeMachine ? '<p class="syn-dr-line">' + stateMark(d.timeMachine.kind, d.timeMachine.word) + ' ' + infoTip({ id: 'syn-tm-info', key: 'backup.time-machine' }) + '</p>' : '')
      + '<p class="kit-drawer-lede">' + esc(d.keepCopyWords) + '</p>',
  });
  return why + doms + keep + (garbledHtml || '');
}

/** The connection drawer's body (b5): the facts, the token, the no-undo note. */
/** v4.13.0 (N-5, §6-4): the automatic-backup switch — ONE place, both modes.
 *  `m` is autoBackupModel(); '' when the server does not say. */
export function autoBackupGroupHtml(m, busy) {
  if (!m) return '';
  const sw = '<button type="button" role="switch" class="cur-switch syn-auto-switch" id="syn-auto-switch" data-syn-act="auto-toggle"'
    + ' aria-checked="' + (m.enabled ? 'true' : 'false') + '" aria-label="' + esc(m.title || 'Back up automatically') + '"'
    + (busy ? ' aria-disabled="true"' : '') + '><span class="cur-switch-knob"></span></button>';
  return '<section class="kit-drawer-grp syn-auto" aria-label="Automatic backup" data-never-pro>'
    + '<h3 class="kit-drawer-grp-h">Automatic backup<span class="kit-drawer-grp-route"> · this computer only</span>' + infoTip({ id: 'syn-auto-info', key: 'backup.auto' }) + '</h3>'
    + '<div class="kit-drawer-row is-' + (!m.paused && m.enabled ? 'ready' : 'off') + ' syn-auto-item" data-state="' + (!m.paused && m.enabled ? 'ready' : 'off') + '" data-auto-enabled="' + (m.enabled ? '1' : '0') + '">' + markerShape(!m.paused && m.enabled ? 'ready' : 'off', 16)
    + '<span class="kit-drawer-row-text"><label class="kit-drawer-row-title" for="syn-auto-switch">' + esc(m.title) + '</label>'
    + '<span class="kit-drawer-row-sub" id="syn-auto-sub" aria-live="polite">' + esc(m.sub) + '</span></span>'
    + '<span class="kit-drawer-row-act">' + sw + '</span></div></section>';
}

export function connectionDrawerBody(facts, busy, revealWord, auto) {
  return drawerFacts(facts)
    + autoBackupGroupHtml(auto ? { ...auto, title: auto.title || AUTO_BACKUP_WORDS.title } : null, busy)
    // H4 (fix round 2): the folder is opened, never printed, in Simple.
    + (revealWord ? drawerGroup({
      label: 'Your knowledge folder',
      rows: [{ kind: 'ready', title: 'The folder this backup copies', sub: 'plain markdown, yours',
        action: { kind: 'secondary', label: revealWord, attrs: { 'data-syn-act': 'reveal-folder' } } }],
    }) : '')
    // Cold gate 3: an action, not a state — no ✓ beside it.
    + drawerGroup({
      label: 'GitHub token',
      rows: [{ icon: 'key', title: 'Replace the GitHub token', sub: 'when GitHub says it expired, or to use a new one',
        action: { kind: 'secondary', label: 'Replace GitHub token…', attrs: { 'data-syn-act': 'token-open', ...(busy ? { 'aria-disabled': 'true' } : {}) } } }],
    })
    // G4: how to roll a backup back is the ⓘ's (backup.page), never prose here.
    + drawerNote('The Curator can’t undo a backup.', infoTip({ id: 'syn-undo-info', key: 'backup.page' }));
}

/** The changes drawer's body (Simple): what Back up now sends, by domain. */
export function changesDrawerBody(f) {
  const rows = f.pendingDomains.map((d) => ({ kind: 'needs-you', title: domainShown(d), sub: fmtCount(d.count) + (d.count === 1 ? ' change' : ' changes') + ' to send' }));
  return (rows.length ? drawerGroup({ label: 'To send · by domain', rows }) : '')
    + (f.incoming > 0 ? drawerNote(fmtCount(f.incoming) + (f.incoming === 1 ? ' change waits' : ' changes wait') + ' on GitHub to come here; Back up now also brings them in.') : '')
    + drawerNote('More in Pro: the list of files, Send only and Get only.');
}

/** Re-exported so views/sync.js counts primaries — and draws the kit's buttons (G3) — through its SP namespace. */
export { primaryCount, button as kitButton };
