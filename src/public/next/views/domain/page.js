// views/domain/page.js — the Domain page's MARKUP, composed only from the
// shared kit (phase 3 of the Simple/Pro redesign, CONTRACT-domain-v3).
//
// DOM-FREE: every function returns a string from a plain model
// (views/domain/model.js), so scripts/test-domain-page.js renders it in plain
// Node, in both modes, and compares them.
//
// ── WHAT THIS FILE MAY DRAW ─────────────────────────────────────────────────
// The page anatomy (shared/object-page.js), tabs and segmented
// (shared/tabs.js), rows (shared/row.js), data tables (shared/table.js),
// notices (shared/notice.js) and the figure strip (shared/overview.js). Its
// own classes (`dmp-*`, views/domain/domain.css) are LAYOUT ONLY: a panel's
// stack, the card that holds a list, a toolbar, the search field, the quiet
// line. A `dmp-` class that names a row, chip, note, table or fold is refused
// by scripts/test-domain-page.js (the kit guard).
//
// ── THE COLUMN IS SIBLINGS, NOT ONE ARTICLE ────────────────────────────────
// views/domains.js patches the main column child by child and recognises the
// two HOSTED panels (Ingest, Shared Brain) by their own ids among the
// column's TOP-LEVEL children, never replacing them (a drop held over the
// drop zone, a push in flight, a shown-once admin token keep their nodes).
// So the header is one child and every tab panel is its own child, marked
// `data-dm-panel`; a panel that is not the selected tab is `hidden`, never
// removed, so switching tabs paints nothing and a hosted panel never remounts.
//
// ── NEVER-HIDE (owner decision D1) ──────────────────────────────────────────
// Every warning, cost, refusal, confirm and outcome is drawn in BOTH modes:
// Pro-only parts here are data (the figure strip, the Pages table's columns,
// the Files list), never a notice. scripts/test-domain-page.js renders both
// modes tab by tab and fails on a notice that exists in Pro only.

import { objectPage } from '../../shared/object-page.js';
import { tabs, segmented } from '../../shared/tabs.js';
import { row } from '../../shared/row.js';
import { notice } from '../../shared/notice.js';
import { table } from '../../shared/table.js';
import { renderOverview } from '../../shared/overview.js';
import { explainerMark, explainerWordMark, explainerHtml, explainerLabel } from '../../shared/explainer.js';
import {
  DOMAIN_TABS_ID, HOSTED_PANEL_IDS, PAGE_COLUMNS, FILE_COLUMNS,
  SIMPLE_TYPE_CHOICES, PRO_TYPE_CHOICES, LENS_CHOICES,
} from './model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** The one quiet line under the tabs in Simple. */
export const MORE_IN_PRO_LINE = 'More in Pro: every page in a table with its links and size, the project files, and this domain’s other files.';

/** One sentence per tab, said once at the top of the panel. Explanation only. */
export const TAB_LEDES = Object.freeze({
  add: 'Drop a source and The Curator writes it into this domain’s wiki.',
  pages: 'Every page The Curator wrote from your sources.',
  // Pro's lens (v4.4.0 audit, minor 2): the sentence names what is listed.
  'pages-context': 'The briefs, handoffs and documents agents keep for this domain’s projects.',
  'pages-all': 'Every page The Curator wrote, and the files agents keep for this domain’s projects.',
  health: 'What needs tidying, and what it costs.',
  projects: 'The projects agents work on in this domain.',
  shared: 'Share this domain’s pages with a group, or get theirs.',
  files: 'The originals, the index, the log and the schema — read-only.',
});
/** The tab's sentence and its "How this works" (the explainer that was the old
 *  numbered section's ⓘ), opened in place. Literal keys, one call each
 *  (scripts/test-explainer-adoption.js reads them). */
export function lede(tab, variant) {
  const W = 'How this works';
  const words = (variant && TAB_LEDES[tab + '-' + variant]) || TAB_LEDES[tab] || '';
  const mark = tab === 'add' ? explainerWordMark('dm-why-add', 'ingest.page', W)
    : tab === 'pages' ? explainerWordMark('dm-why-pages', 'domains.pages', W)
      : tab === 'projects' ? explainerWordMark('dm-why-projects', 'domains.projects', W)
        : tab === 'shared' ? explainerWordMark('dm-why-shared', 'domains.shared-brain', W)
          : null;
  return '<div class="dmp-lede"><p class="dmp-lede-text">' + esc(words) + '</p>'
    + (mark ? mark.btn : '') + '</div>' + (mark ? mark.panel : '');
}

/**
 * The attributes of one top-level panel child (leading space).
 *   tab     the tab id
 *   active  whether it is the selected tab (else `hidden`)
 *   first   the panel's FIRST child carries the tabpanel role and the id the
 *           tab controls; later siblings of the same tab only the marker.
 */
export function panelAttrs(tab, active, first) {
  const hostId = HOSTED_PANEL_IDS[tab];
  return ' data-dm-panel="' + esc(tab) + '"'
    + (first !== false
      ? (hostId ? '' : ' id="' + DOMAIN_TABS_ID + '-panel-' + esc(tab) + '"')
        + ' role="tabpanel" aria-labelledby="' + DOMAIN_TABS_ID + '-tab-' + esc(tab) + '" tabindex="-1"'
      : '')
    + (active ? '' : ' hidden');
}

/**
 * Put the panel attributes on the FIRST tag of an HTML string a section
 * renderer composed (Wiki health, the hosted folds). The renderers keep their
 * own markup; only the opening tag gains the marker, so their morph, their
 * press rule and their ids stay exactly as they were.
 */
export function asPanel(html, tab, active, first) {
  if (typeof html !== 'string' || !html) return '';
  const m = /^(\s*<[a-zA-Z][a-zA-Z0-9-]*)/.exec(html);
  if (!m) return html;
  return m[1] + panelAttrs(tab, active, first) + html.slice(m[1].length);
}

/**
 * The header child: kicker, name, ONE status sentence, Ask this domain, the
 * "···" menu, Pro's figure strip, the tab strip.
 *   m = { pro, title, identityDot, sentence, menuHtml, tiles, items, tab, mirror }
 */
export function renderDomainHeader(m) {
  const pro = !!m.pro;
  const strip = pro && Array.isArray(m.tiles) && m.tiles.length
    // minTrack 96 (v4.4.0 audit, minor 4): at 375 px the six tiles sat in one
    // column and pushed the tabs two screens down; a lower track floor keeps
    // two to a row there (one row of six on a desktop, as before).
    ? renderOverview({ id: 'dm-ov', eyebrow: 'Overview', cards: m.tiles, minTrack: 96, infoText: explainerHtml('domains.overview'), infoLabel: explainerLabel('domains.overview'), infoHtml: true })
    : '';
  return '<div class="dmp-head" data-dm-mode="' + (pro ? 'pro' : 'simple') + '">' + objectPage({
    identityDot: m.identityDot || '',
    kicker: m.mirror ? 'Domain · read-only mirror' : 'Domain',
    title: m.title,
    statusSentence: m.sentence,
    primaryAction: '<button type="button" class="btn btn-primary" id="dm-ask-btn">Ask this domain</button>',
    // What a domain is (the old header's ⓘ), beside the menu.
    moreMenu: (m.menuHtml || '') + (m.mirror ? explainerMark('dm-page-info', 'domains.page-mirror') : explainerMark('dm-page-info', 'domains.page')).btn,
    strip,
    tabs: tabs({ id: DOMAIN_TABS_ID, label: 'Domain', items: m.items, active: m.tab, pro }),
  }) + (m.mirror ? explainerMark('dm-page-info', 'domains.page-mirror') : explainerMark('dm-page-info', 'domains.page')).panel + '</div>';
}

/** The "···" menu's options (shared/listbox.js action rows). */
export function domainMenuOptions(o) {
  const opts = o || {};
  const out = [];
  // Rename and Delete on every domain, a mirror included — as the old header
  // drew them; their confirms are today's (the lifecycle card).
  out.push({ value: 'rename', label: 'Rename…', action: true });
  if (opts.offerProject) out.push({ value: 'project-new', label: 'New project…', action: true });
  if (opts.offerShared) {
    out.push({ value: 'join-shared', label: 'Join a Shared Brain…', action: true });
    // v4.7.0 (P5-D8, B-SB1): create from the domain, too — opens the wizard in place.
    out.push({ value: 'start-shared', label: 'Start a new Shared Brain…', action: true });
  }
  // v4.11 (harness setup, owner D2): Your brain's door for a chat app. It
  // lives here until the three-brain rail gives Your brain its own header.
  if (opts.offerChat) out.push({ value: 'connect-chat', label: 'Connect a chat app…', action: true });
  out.push({ value: 'delete', label: 'Delete…', action: true });
  return out;
}

/** The quiet line under the tabs in Simple. */
export function moreInProLine(pro) {
  if (pro) return '';
  return '<p class="dmp-quiet">' + esc(MORE_IN_PRO_LINE)
    + ' <button type="button" class="dmp-link" data-dm-act="pro-on">Turn on Pro ›</button></p>';
}

// ═══════════════════════════════════════════════════════════════════════════
// PAGES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * m = { pro, state: 'loading'|'error'|'ready', error, filter, type, lens,
 *       rows (Simple: [{id,title,meta}]; Pro: table rows), shownLine, more,
 *       truncated, sortBy, hiddenColumns, columnsMenuHtml, emptyWords, active }
 */
export function pagesPanel(m) {
  const pro = !!m.pro;
  const head = lede('pages', pro && (m.lens === 'context' || m.lens === 'all') ? m.lens : null);
  let body;
  if (m.state === 'loading') {
    body = '<p class="dmp-wait" aria-busy="true">Reading the pages…</p>';
  } else if (m.state === 'error') {
    body = notice({ tone: 'error', title: 'Could not list pages.', line: m.error || '', actions: [{ label: 'Try again', attrs: { 'data-dm-act': 'pages-retry' } }] });
  } else {
    const search = '<input type="search" class="dmp-search" id="dm-browse-filter" placeholder="Search pages…" aria-label="Search pages" value="' + esc(m.filter || '') + '">';
    const type = segmented({ id: 'dm-type', label: 'Which pages', items: pro ? PRO_TYPE_CHOICES : SIMPLE_TYPE_CHOICES, active: m.type || 'all' });
    const lens = pro ? segmented({ id: 'dm-lens', label: 'Which documents', items: LENS_CHOICES, active: m.lens || 'wiki' }) : '';
    const toolbar = '<div class="dmp-toolbar">' + search + (m.lens === 'context' ? '' : type) + lens
      + (pro && m.columnsMenuHtml ? '<span class="dmp-toolbar-end">' + m.columnsMenuHtml + '</span>' : '') + '</div>';
    const trunc = m.truncated
      ? notice({ tone: 'attention', title: 'This list is incomplete.', line: 'This domain has more pages than the list can return.' })
      : '';
    let list;
    const rows = Array.isArray(m.rows) ? m.rows : [];
    if (!rows.length) {
      list = '<p class="dmp-wait">' + esc(m.emptyWords || 'No pages match that search.') + '</p>';
    } else if (pro) {
      const hidden = new Set(m.hiddenColumns || []);
      const cols = PAGE_COLUMNS.filter((c) => c.fixed || !hidden.has(c.id));
      list = table({ id: 'dm-pages', caption: 'Pages', columns: cols, rows, sortBy: m.sortBy || null, opens: true });
    } else {
      list = '<div class="dmp-card dmp-list">' + rows.map((r) => row({ id: r.id, title: r.title, meta: r.meta, opens: true })).join('') + '</div>';
    }
    const more = m.shownLine
      ? '<p class="dmp-more">' + esc(m.shownLine)
        + (m.more ? ' · <button type="button" class="dmp-link" id="dm-browse-more" data-dm-act="pages-more">Show ' + esc(m.more) + ' more</button>' : '') + '</p>'
      : '';
    // Why the Pages count and the list differ: never Pro-only (data-never-pro).
    const other = m.otherLine ? '<p class="dmp-more" data-never-pro>' + esc(m.otherLine) + '</p>' : '';
    body = toolbar + trunc + list + more + other;
  }
  return '<section class="dmp-panel"' + panelAttrs('pages', m.active, true) + '>' + head + '<div class="dmp-stack">' + body + '</div></section>';
}

// ═══════════════════════════════════════════════════════════════════════════
// FILES (Pro)
// ═══════════════════════════════════════════════════════════════════════════

/** m = { state, error, rows, sortBy, notes: [string], active } */
export function filesPanel(m) {
  let body;
  // 'idle' = not read yet and not shown: nothing is being read, so the panel
  // is not marked busy (M1, v4.4.0 audit: a hidden idle panel kept aria-busy).
  if (m.state === 'loading') body = '<p class="dmp-wait" aria-busy="true">Reading the files…</p>';
  else if (m.state === 'idle') body = '<p class="dmp-wait">The files are listed when this tab is open.</p>';
  else if (m.state === 'error') body = notice({ tone: 'error', title: 'Could not list this domain’s files.', line: m.error || '', actions: [{ label: 'Try again', attrs: { 'data-dm-act': 'files-retry' } }] });
  else if (!m.rows || !m.rows.length) body = '<p class="dmp-wait">No other files in this domain.</p>';
  else {
    body = table({ id: 'dm-files', caption: 'Files', columns: FILE_COLUMNS, rows: m.rows, sortBy: m.sortBy || null, opens: true })
      + (Array.isArray(m.notes) ? m.notes.map((n) => '<p class="dmp-more">' + esc(n) + '</p>').join('') : '');
  }
  return '<section class="dmp-panel"' + panelAttrs('files', m.active, true) + '>' + lede('files') + '<div class="dmp-stack">' + body + '</div></section>';
}

// ═══════════════════════════════════════════════════════════════════════════
// PROJECTS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * m = { state, error, rows: [{id,title,meta}], canWrite, readonly, truncatedLine,
 *       manageHtml (TRUSTED: the open project's manage strip — today's copy,
 *       rename and delete controls), manageFor, formHtml (TRUSTED: today's
 *       create/rename/delete card), outcomeHtml (TRUSTED), notes: [string], active }
 */
export function projectsPanel(m) {
  const out = [];
  if (m.outcomeHtml) out.push(m.outcomeHtml);
  if (m.state === 'loading') out.push('<p class="dmp-wait" aria-busy="true">Reading the projects…</p>');
  else if (m.state === 'error') out.push(notice({ tone: 'error', title: 'Could not read this domain’s projects.', line: m.error || '' }));
  else if (!m.rows || !m.rows.length) {
    out.push('<p class="dmp-wait">No projects yet. A project is a thing you build inside this domain; agents keep their working notes per project.</p>');
  } else {
    out.push('<div class="dmp-card dmp-list">' + m.rows.map((r) => row({
      id: r.id, title: r.title, meta: r.meta, opens: true, targetId: 'dm-prj-open-' + r.index,
      action: { label: m.manageFor === r.title ? 'Close' : 'Manage', attrs: { 'data-dm-act': 'project-manage', 'data-dm-project': r.title, 'aria-expanded': m.manageFor === r.title ? 'true' : 'false' } },
    }) + (m.manageFor === r.title && m.manageHtml ? '<div class="dmp-manage">' + m.manageHtml + '</div>' : '')).join('') + '</div>');
  }
  if (m.truncatedLine) out.push('<p class="dmp-more">' + esc(m.truncatedLine) + '</p>');
  // A note's first sentence is the notice's title, the rest its line (the
  // kit keeps a title short).
  for (const n of m.notes || []) {
    const parts = String(n).split(/(?<=\.)\s+/);
    out.push(notice({ tone: 'info', title: parts[0], line: parts.slice(1).join(' ') }));
  }
  if (m.formHtml) out.push(m.formHtml);
  else if (m.canWrite) out.push('<div class="dmp-actions"><button type="button" class="btn btn-secondary" id="dm-proj-new-btn">New project</button></div>');
  return '<section class="dmp-panel"' + panelAttrs('projects', m.active, true) + '>' + lede('projects') + '<div class="dmp-stack">' + out.join('') + '</div></section>';
}
