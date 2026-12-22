// views/sync/page.js — the Sync page's MARKUP, composed only from the shared
// kit (phase 5 of the Simple/Pro redesign, CONTRACT-sync-v480).
//
// DOM-FREE: every function returns a string from a plain model
// (views/sync/model.js) plus TRUSTED fragments views/sync.js composed from
// today's parts (the deletion question, the backup report — kept as they are, their words pinned by their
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
//               the Disconnect confirm, the split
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
import { liveSteps, place, route, share } from '../../shared/live-steps.js';
import { deletionButtonsHtml } from '../../shared/sync-deletion-card.js';
import { RENAME } from '../../shared/verbs.js';
import { drawerSection, drawerGroup, drawerFacts, drawerNote } from '../../shared/drawer.js';
import { notice } from '../../shared/notice.js';
import { table } from '../../shared/table.js';
import { renderOverview } from '../../shared/overview.js';
import { explainerMark } from '../../shared/explainer.js';
import { fmtCount } from '../../shared/format.js';
import {
  SYNC_TABS_ID, SYNC_TAB_ITEMS, MORE_IN_PRO_LINE, SYNC_UNDO_NOTE, MENU_NOTE, TAB_LEDES, TOKEN_DOOR,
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

/** The door to the one place a token is changed. */
export const OPEN_ACCESS = 'Open GitHub access';

/**
 * The Connection panel (Pro).
 *   m = { active, repo, token, folder, busy }
 */
export function connectionPanel(m) {
  const off = m.busy ? { 'aria-disabled': 'true' } : {};
  const rows = [
    row({ id: 'repo', title: 'Repository', meta: m.repo + ' · branch main', }),
    row({ id: 'folder', title: 'Folder this backup is bound to', meta: m.folder
      ? m.folder + ' · the folder cannot change while connected'
      : 'Not recorded yet — the next backup records it' }),
    row({ id: 'token', title: 'GitHub token', meta: m.token, action: { label: OPEN_ACCESS, attrs: { 'data-setup-door': JSON.stringify(TOKEN_DOOR) } } }),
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

/** The not-connected page's body: what Backup is, and the ONE door (its choices are Setup's too, v4.20.0). */
export function notConnectedHtml() {
  return '<div class="sync-setup-card" data-syn-connect>'
    + '<div class="sync-setup-title">Back up to a private GitHub repository</div>'
    + '<p class="settings-hint-text">Your knowledge folder is copied to GitHub, so another computer can start from it. Setup connects it in three steps.</p>'
    + '<div class="syn-toolbar">' + setupDoor(CONNECT_DOOR_TARGET, { label: CONNECT_DOOR_LABEL, size: 'md', id: CONNECT_DOOR_ID }) + '</div>'
    + '</div>';
}


// ═══════════════════════════════════════════════════════════════════════════
//  v4.12.0 — THE BACKUP PAGE (pictures b1 b2 b3 b4 b5 p3)
// ═══════════════════════════════════════════════════════════════════════════
// Drawn from the kit: object page, needs band (shared/bands.js), rows,
// markers' shapes (shared/status.js), buttons, drawer parts, and the picture
// from shared/live-steps.js; `syn-map`, `syn-out…` only lay it out.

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

/**
 * Back up now, in its place (live.js `header`); '' when the picture's line or a need's row holds it. While the backup
 * runs it keeps its place and the focus (aria-disabled; onAction refuses a second start by itself).
 */
export function backUpNowButton(place, acting, disabled) {
  if (place === 'none') return '';
  const label = acting === 'sync' ? 'Backing up…' : 'Back up now';
  return '<button type="button" class="btn ' + (place === 'primary' ? 'btn-primary' : 'btn-secondary') + '" id="btn-sync-now" data-syn-place="' + esc(place) + '"' + (acting ? ' aria-disabled="true"' : disabled ? ' disabled' : '') + '>'
    + '<span class="sync-now-icon' + (acting === 'sync' ? ' is-spinning' : '') + '">' + icon('sync', { size: 14 }) + '</span> ' + esc(label) + '</button>';
}

/** The picture's id, and the id its first line takes the focus by (a question, a failure). */
export const LIVE_ID = 'syn-live';
export const LINE_ID = 'syn-line';

/** What stands under a line's words: the support line, the quiet seconds, its button(s). */
function underLine(l, m, first) {
  const off = m.disabled ? ' disabled' : '';
  const b = l.ask ? deletionButtonsHtml(m.askDetails, { disabled: m.disabled })
    : l.fix ? fixButton(l.fix, { primary: true, disabled: m.disabled, holds: l.fix.fix.act === 'back-up-now' })
      : !l.button ? ''
        : l.button.door ? '<button type="button" class="btn btn-primary" data-setup-door="' + esc(JSON.stringify(l.button.door)) + '">' + esc(l.button.label) + '</button>'
          : '<button type="button" class="btn ' + (first ? 'btn-primary' : 'btn-secondary') + '" id="' + (l.button.act === 'try-again' ? 'btn-sync-again' : 'btn-sync-now') + '"' + (l.button.act === 'try-again' ? ' data-syn-act="try-again"' : '') + off + '>' + esc(l.button.label) + '</button>';
  return (l.quiet ? '<p class="syn-wait">' + esc(l.quiet) + '</p>' : '')
    + (l.support ? '<p class="syn-support">Technical detail (for support): <code>' + esc(l.support) + '</code></p>' : '')
    + (first && m.checking ? m.checking : '') + b;
}

/**
 * THE LIVE PICTURE (v4.22.0): this computer, GitHub, then the other computers and the phone; one line under it.
 * `p` = live.js livePicture(); o = { rename, disabled, askDetails, checking (the held "checking…" mark), figMark (the same, on a count) }.
 */
export function pictureHtml(p, o = {}) {
  const main = p.main;
  const num = (cls, w, opens) => (w ? '<span class="syn-num is-' + cls + '">' + (opens ? '<button type="button" class="syn-link" id="syn-open-changes" data-syn-act="open-changes" aria-haspopup="dialog">' + esc(w) + '</button>' : esc(w)) + (o.figMark || '') + '</span>' : '');
  const out = (x) => '<li class="syn-out' + (x.tone ? ' is-' + x.tone : '') + (x.on ? ' is-on' : '') + '" data-out="' + esc(x.id) + '">' + icon(x.phone ? 'phone' : 'computer', { size: 26 })
    + '<div><b>' + esc(x.name) + '</b><small>' + esc(x.when) + '</small></div>'
    + '<p class="syn-out-state' + (x.strong ? ' is-strong' : '') + '">' + (x.mark ? markerShape({ done: 'ready', failed: 'error', still: 'waiting', off: 'off' }[x.mark], 12) : '') + '<span>' + esc(x.state) + '</span></p>'
    + (x.saves ? '<small class="syn-out-more" data-gl-saves>' + esc(x.saves) + '</small>' : '') + (x.share ? share(x.share) : '') + '</li>';
  const stage = place({ icon: 'computer', name: p.me.name, tag: 'this computer', sub: p.me.sub, mark: p.me.mark, state: p.me.state,
    html: o.rename ? '<button type="button" class="syn-link" id="syn-cn-rename" data-syn-act="rename" aria-label="' + esc(RENAME + ' this computer: ' + p.me.name) + '">' + RENAME + '</button>' : '' })
    + '<div class="syn-main">' + route({ id: 'syn-route', dir: 'hv', state: main.state, mark: main.mark, run: main.run }) + num('up', main.up, main.upOpens) + num('down', main.down) + '</div>'
    + place({ icon: 'git', name: 'GitHub', sub: p.github.sub, state: p.github.state })
    + (p.outs.length ? '<ul class="syn-outs" aria-label="Your other computers and your phone">' + p.outs.map(out).join('') + '</ul>' : '');
  return liveSteps({
    id: LIVE_ID, label: 'Backup: this computer, GitHub, your other computers and your phone', cls: 'syn-map' + (p.outs.length ? '' : ' is-two'), stage,
    attrs: ' data-syn-glance data-others="' + p.outs.filter((x) => !x.phone).length + '"',
    line: p.lines.map((l, i) => ({ id: i ? LINE_ID + '-' + i : LINE_ID, state: l.state, words: l.words, more: l.more, html: underLine(l, o, i === 0 || !p.lines[0].button) })),
    steps: p.steps.length ? p.steps : null,
  });
}

/** A need's ONE fix. `holds`: it is the page's Back up now (#btn-sync-now). */
function fixButton(it, { primary, disabled, holds }) {
  return button({ kind: primary ? 'primary' : 'secondary', size: 'sm', label: it.fix.label, disabled: !!disabled && !it.fix.door,
    id: holds ? 'btn-sync-now' : undefined,
    attrs: it.fix.door ? { 'data-setup-door': JSON.stringify(it.fix.door), 'data-need': it.id } : { 'data-syn-act': 'need-' + it.fix.act, 'data-need': it.id } });
}

/** The needs the picture's line does not say (only from `needs`): the first fix is the primary when nothing above holds it. */
export function backupNeedsHtml(items, disabled, stepDown) {
  if (!items || !items.length) return '';
  const firstBackUp = items.findIndex((it) => it.fix.act === 'back-up-now');
  return '<div class="syn-needs">' + needsBand({
    items: items.map((it, i) => ({
      icon: it.icon, reason: it.reason, detail: it.detail,
      fix: fixButton(it, { primary: i === 0 && !stepDown, disabled, holds: i === firstBackUp }),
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
 * The whole connected page.
 *   m = { pro, backUpHtml, menuHtml, pictureHtml, alertsHtml, needsHtml, rowsHtml, tabsHtml, panelsHtml }
 * The picture and its line (every outcome and question) stand above the tabs in both modes, so no tab hides one.
 * Simple: header → picture → needs → rows. Pro: header → picture → needs → tabs → the panels (Now holds the rows).
 * ONE primary per view — THROWS.
 */
export function backupPage(m) {
  const info = explainerMark('sync-page-info', 'backup.page');
  const html = '<div class="syn-head syn-head-v412" data-syn-mode="' + (m.pro ? 'pro' : 'simple') + '">' + objectPage({
    kicker: 'Backup',
    title: 'Backup and your computers',
    titleInfo: info.btn,
    primaryAction: m.backUpHtml || '',
    moreMenu: m.menuHtml || '',
    strip: m.pictureHtml || '',
    needs: m.needsHtml || '',
    tabs: m.pro ? m.tabsHtml : '',
  }) + info.panel + '</div>'
    + (m.alertsHtml || '')
    + (m.pro ? (m.panelsHtml || '') : (m.rowsHtml || ''))
    + backupQuietLine(m.pro);
  const p = primaryCount(html);
  if (p > 1) throw new Error('backupPage: one primary per view (got ' + p + ')');
  return html;
}

/** Pro's Now panel: the rows (the picture and the needs stand above the tabs). */
export function backupNowPanel(m) {
  return '<section class="syn-panel"' + panelAttrs('now', m.active) + '>' + (m.rowsHtml || '') + '</section>';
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

export function connectionDrawerBody(facts, busy, revealWord, auto, token) {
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
      rows: [{ icon: 'key', title: 'For this backup', sub: token || 'on this computer only',
        action: { kind: 'secondary', label: OPEN_ACCESS, attrs: { 'data-setup-door': JSON.stringify(TOKEN_DOOR) } } }],
    })
    // G4: how to roll a backup back is the ⓘ's (backup.page), never prose here.
    + drawerNote('The Curator can’t undo a backup.', infoTip({ id: 'syn-undo-info', key: 'backup.page' }));
}

/** The changes drawer's body (Simple): what Back up now sends, by domain. */
export function changesDrawerBody(f) {
  const rows = f.pendingDomains.map((d) => ({ kind: 'waiting', title: domainShown(d), sub: fmtCount(d.count) + (d.count === 1 ? ' change' : ' changes') + ' to send' }));
  return (rows.length ? drawerGroup({ label: 'To send · by domain', rows }) : '')
    + (f.incoming > 0 ? drawerNote(fmtCount(f.incoming) + (f.incoming === 1 ? ' change waits' : ' changes wait') + ' on GitHub to come here; Back up now also brings them in.') : '')
    + drawerNote('More in Pro: the list of files, Send only and Get only.');
}

/** Re-exported so views/sync.js counts primaries — and draws the kit's buttons (G3) — through its SP namespace. */
export { primaryCount, button as kitButton };
