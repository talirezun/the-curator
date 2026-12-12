// views/domain/page.js — the Domain page's MARKUP, composed only from the
// shared kit ("Your brain", owner decisions B-1 B-2 B-3 B-19 B-20, 2026-12-02;
// on kit v1's object page since phase 3).
//
// DOM-FREE: every function returns a string from a plain model
// (views/domain/model.js), so scripts/test-domain-page.js and
// scripts/test-your-brain-domain.js render it in plain Node, in both modes.
//
// ── WHAT THIS FILE MAY DRAW ─────────────────────────────────────────────────
// The tabbed page (shared/bands.js tabbedPage), tabs (shared/tabs.js), rows
// (shared/row.js), tags, counts and filter chips (shared/labels.js), the two
// pictures (shared/viz.js stackBar, activityBars), buttons and ⓘ
// (shared/button.js), data tables (shared/table.js) and notices
// (shared/notice.js). Its own classes (`dmp-*`, views/domain/domain.css) are
// LAYOUT ONLY. A `dmp-` class that names a row, chip, note, table or fold is
// refused by scripts/test-domain-page.js (the kit guard).
//
// ── THE COLUMN IS SIBLINGS, NOT ONE ARTICLE ────────────────────────────────
// views/domains.js patches the main column child by child and recognises the
// two HOSTED panels (Ingest, Shared Brain) by their own ids among the
// column's TOP-LEVEL children, never replacing them (a drop held over the
// drop zone, a push in flight, a shown-once admin token keep their nodes).
// So the header is one child and every panel — the three tabs AND the two
// detail panels — is its own child, marked `data-dm-panel`; a panel that is
// not shown is `hidden`, never removed, so switching tabs (or opening a
// detail panel) paints nothing and a hosted panel never remounts.
//
// ── NEVER-HIDE ──────────────────────────────────────────────────────────────
// Every warning, cost, refusal, confirm and outcome is drawn in BOTH modes:
// Pro-only parts here are data (the Pages table's columns, the Domain files
// chip and its table, the size figure), never a notice.

import { tabbedPage } from '../../shared/bands.js';
import { tabs, segmented } from '../../shared/tabs.js';
import { row } from '../../shared/row.js';
import { notice } from '../../shared/notice.js';
import { table } from '../../shared/table.js';
import { tag, count, filterChip } from '../../shared/labels.js';
import { stackBar, activityBars } from '../../shared/viz.js';
import { button, infoTip, linkButton } from '../../shared/button.js';
import { markerShape } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { explainerWordMark } from '../../shared/explainer.js';
import { skeletonBlock, skeletonRows } from '../../shared/skeleton.js';
import {
  DOMAIN_TABS_ID, HOSTED_PANEL_IDS, PAGE_COLUMNS, FILE_COLUMNS, KIND_CHOICES, FILES_CHOICE, LENS_CHOICES,
  DETAIL_PANELS, brainChipState,
} from './model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** The words of the quiet line under the panels in Simple. */
// Fix round A (gate #8): the line is short, as on Home ("More in Pro · Turn
// on Pro"); what Pro adds is behind its ⓘ (explainer `domains.more-pro`), and
// a domain never speaks of "project files".
export const MORE_IN_PRO_LINE = 'More in Pro';

/** One sentence at the top of a DETAIL panel (B-3). Explanation only. The
 *  tabs carry no sentence: their picture says what they hold (y1, y4). */
export const TAB_LEDES = Object.freeze({
  projects: 'The projects agents work on in this domain.',
  shared: 'Share this domain’s pages with a group, or get theirs.',
});
/** A detail panel's sentence and its explainer, opened in place. Literal keys,
 *  one call each (scripts/test-explainer-adoption.js reads them). */
export function lede(tab) {
  const W = 'How this works';
  const words = TAB_LEDES[tab] || '';
  if (!words) return '';
  const mark = tab === 'projects' ? explainerWordMark('dm-why-projects', 'domains.projects', W)
    : tab === 'shared' ? explainerWordMark('dm-why-shared', 'domains.shared-brain', W)
      : null;
  return '<div class="dmp-lede"><p class="dmp-lede-text">' + esc(words) + '</p>'
    + (mark ? mark.btn : '') + '</div>' + (mark ? mark.panel : '');
}

/**
 * The attributes of one top-level TAB panel child (leading space).
 *   tab     the tab id
 *   active  whether it is the shown tab (else `hidden`)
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

/** The attributes of a DETAIL panel (B-3): a named region, not a tab panel —
 *  the strip has no tab for it. The hosted Shared Brain fold keeps its id. */
export function detailAttrs(id, active) {
  const d = DETAIL_PANELS.find((x) => x.id === id);
  const label = d ? d.label : id;
  return ' data-dm-panel="' + esc(id) + '" data-dm-detail="' + esc(id) + '"'
    + (HOSTED_PANEL_IDS[id] ? '' : ' id="dm-detail-' + esc(id) + '"')
    + ' role="region" aria-label="' + esc(label) + '" tabindex="-1"'
    + (active ? '' : ' hidden');
}

/** The quiet "‹ Back to ‹tab›" line at the top of a detail panel. */
export function backLine(tabLabel, forId) {
  return '<p class="dmp-back" data-dm-backline="' + esc(forId || '') + '"><button type="button" class="dmp-link" data-dm-act="detail-back">‹ Back to ' + esc(tabLabel || 'Pages') + '</button></p>';
}

/** The Shared Brain detail panel's back line, as its OWN column child: the
 *  hosted fold is never re-composed (views/domains.js patchMainAroundHosts
 *  carries only its `hidden`), so a line inside it would go stale. */
export function detailBackRow(id, tabLabel, active) {
  return '<div class="dmp-detail-back" data-dm-backrow="' + esc(id) + '"' + (active ? '' : ' hidden') + '>' + backLine(tabLabel, id) + '</div>';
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

/** The health marker beside the state line (model.js healthMark): the kit's
 *  marker shape and colour, with the page's own count in words. */
export function healthMarkHtml(h) {
  if (!h || !h.kind || !h.word) return '';
  return '<span class="dmp-state-mark" data-state="' + esc(h.kind) + '"' + (h.snoozed ? ' data-snoozed="1" data-never-pro' : '') + '>'
    + markerShape(h.kind, 12) + '<span>' + esc(h.word) + '</span></span>';
}

/**
 * THE "GOES TO" LINE (B-3), on every tab. Each item is a LINK (it goes
 * somewhere): a Shared Brain opens its panel; "N projects" goes to
 * the Agents' brain place (Projects). A state appears only where the data
 * carries one (brainChipState). A mirror's line says where it comes FROM.
 */
export function goesToLine(g) {
  if (!g || !Array.isArray(g.items) || !g.items.length) return '';
  const items = g.items.map((it) => {
    if (it.kind === 'projects') {
      return '<button type="button" class="dmp-goes-link" data-dm-goes="projects">' + icon('agents', { size: 14 })
        + '<span>' + esc(it.word) + '</span><span class="dmp-goes-chev" aria-hidden="true">›</span></button>';
    }
    const st = brainChipState(it);
    return '<button type="button" class="dmp-goes-link" data-dm-goes="shared"' + (it.id ? ' data-dm-brain="' + esc(it.id) + '"' : '')
      + (Number.isInteger(it.pending) && it.pending > 0 ? ' data-dm-pending="' + it.pending + '"' : '') + '>'
      + icon('team', { size: 14 }) + '<span>' + esc(it.name) + '</span>'
      + (st ? '<span class="dmp-goes-state" data-state="needs-you">' + markerShape('needs-you', 10) + '<span>' + esc(st.word) + '</span></span>' : '')
      + '<span class="dmp-goes-chev" aria-hidden="true">›</span></button>';
  }).join('');
  return '<div class="dmp-goes" role="group" aria-label="' + esc(g.label) + '"><span class="dmp-goes-label" aria-hidden="true">' + esc(g.label) + '</span>' + items + '</div>';
}

/**
 * The header child: brain kicker, the domain's dot + name + ⓘ, ONE state line
 * with the health marker, Ask ‹domain› (secondary, B-19) and "···", the
 * "Goes to" line, then the tab strip.
 *   m = { pro, title, identityDot, readonly, stateLine, health, goesTo,
 *         menuHtml, items, tab, detail }
 * With a detail panel shown, the strip still marks the tab its back line
 * returns to (pressing it closes the detail).
 */
export function renderDomainHeader(m) {
  const pro = !!m.pro;
  const items = (m.items || []).map((t) => (Number.isInteger(t.need) && t.need > 0
    ? { ...t, countHtml: count(t.need, { need: true, label: t.need === 1 ? 'choice waits' : 'choices wait' }) } : t));
  const title = String(m.title || 'Domain');
  const page = tabbedPage({
    brain: 'you',
    place: 'Domains',
    title,
    identityDot: m.identityDot || '',
    // Literal keys, one call each (scripts/test-explainer-adoption.js reads them).
    info: m.readonly ? infoTip({ id: 'dm-page-info', key: 'domains.page-mirror' }) : infoTip({ id: 'dm-page-info', key: 'domains.page' }),
    sentence: m.stateLine || '',
    statusMark: healthMarkHtml(m.health),
    actions: button({ kind: 'secondary', label: 'Ask ' + title, icon: 'chat', id: 'dm-ask-btn' }),
    more: m.menuHtml || '',
  });
  return '<div class="dmp-head" data-dm-mode="' + (pro ? 'pro' : 'simple') + '">' + page
    + goesToLine(m.goesTo)
    + '<div class="dmp-tabs">' + tabs({ id: DOMAIN_TABS_ID, label: 'Domain', items, active: m.tab, pro }) + '</div>'
    + '</div>';
}

/** Setup's New project flow for this domain (contract §3.8). PURE. */
export function newProjectTarget(slug) {
  const t = { section: 'agents-brain', flow: 'new-project' };
  return typeof slug === 'string' && /^[a-z0-9][a-z0-9._-]{0,99}$/i.test(slug) ? { ...t, args: { domain: slug } } : t;
}

/** The New project door (a kit secondary carrying its Setup target). */
export function newProjectDoor(slug) {
  return button({ kind: 'secondary', label: 'New project', id: 'dm-proj-new-btn', icon: 'plus',
    attrs: { 'data-setup-door': JSON.stringify(newProjectTarget(slug)) } });
}

/** The "···" menu's options (shared/listbox.js action rows). Every task the
 *  strip no longer has a tab for starts here (B-3). */
export function domainMenuOptions(o) {
  const opts = o || {};
  const out = [];
  out.push({ value: 'rename', label: 'Rename…', action: true });
  out.push({ value: 'projects', label: 'Projects…', action: true });
  if (!opts.mirror) out.push({ value: 'project-new', label: 'New project…', action: true });
  // Always offered (the menu is mounted once per page): Team's brain, the
  // domain's one Shared Brain page or the list (integration, 2026-12-02).
  out.push({ value: 'shared', label: 'Shared Brain…', action: true });
  if (!opts.mirror) {
    out.push({ value: 'join-shared', label: 'Join a Shared Brain…', action: true });
    out.push({ value: 'start-shared', label: 'Start a new Shared Brain…', action: true });
  }
  out.push({ value: 'delete', label: 'Delete…', action: true });
  return out;
}

/** The quiet line under the panels in Simple. */
export function moreInProLine(pro) {
  if (pro) return '';
  // A <div>, never a <p>: the ⓘ toggletip carries block content, and a <p> is
  // closed by the parser at it — Turn on Pro fell OUT of the line and its
  // listener (measured: e2e-domain's "Pro on" timed out).
  return '<div class="dmp-quiet">' + esc(MORE_IN_PRO_LINE) + ' ' + infoTip({ id: 'dmp-more-pro-info', key: 'domains.more-pro' })
    + ' ' + linkButton({ label: 'Turn on Pro', attrs: { 'data-dm-act': 'pro-on' } }) + '</div>';
}

// ═══════════════════════════════════════════════════════════════════════════
// PAGES (B-2): the tab's picture, then the list
// ═══════════════════════════════════════════════════════════════════════════

/**
 * The picture: "WHAT IT HOLDS" (a stack bar in shades of the brain colour,
 * with words and counts) beside "SOURCES ADDED · 12 WEEKS" (activity bars and
 * a sub-line). Every figure says its unit. Pro adds the pages' size.
 *   p = { parts, buckets, barsLine, sizeLine? }
 */
export function pagesPicture(p) {
  if (!p || !Array.isArray(p.parts)) return '';
  const total = p.parts.reduce((s, x) => s + x.value, 0);
  if (!(total > 0)) return '';
  const holds = stackBar({ label: 'What it holds', parts: p.parts, unit: 'pages', legend: true, fluid: true, width: 560, height: 12 });
  const bars = Array.isArray(p.buckets) && p.buckets.length
    ? activityBars({ label: 'Sources added, 12 weeks', unit: 'sources', buckets: p.buckets, width: 300, height: 40 })
    : '';
  return '<section class="dmp-picture" aria-label="What this domain holds">'
    + '<div class="dmp-picture-part"><p class="dmp-caption"><span>What it holds</span>' + infoTip({ id: 'dm-pages-info', key: 'domains.pages' }) + '</p>' + holds
      + (p.sizeLine ? '<p class="dmp-sub">' + esc(p.sizeLine) + '</p>' : '') + '</div>'
    + (bars ? '<div class="dmp-picture-part"><p class="dmp-caption">Sources added · 12 weeks</p>' + bars
      + (p.barsLine ? '<p class="dmp-sub">' + esc(p.barsLine) + '</p>' : '') + '</div>' : '')
    + '</section>';
}

/** One Simple row: icon · title · the kind tag (+ a Source's original file)
 *  · one fact · age · ›. No type hue (B-20). */
export function pageRowHtml(r) {
  const metaHtml = (r.kind ? tag({ label: r.kind }) : '') + (r.source ? tag({ label: r.source, mono: true }) : '');
  const right = (r.fact ? '<span class="dmp-fact">' + esc(r.fact) + '</span>' : '')
    + (r.age ? '<span class="dmp-age">' + esc(r.age) + '</span>' : '');
  return row({ id: r.id, title: r.title, icon: r.icon, metaHtml, status: right || undefined, opens: true });
}

/**
 * m = { pro, state: 'loading'|'error'|'ready', error, picture, filter, kind,
 *       counts, lens, rows (Simple: pageRowModel; Pro: table rows), shownLine,
 *       more, truncated, sortBy, hiddenColumns, columnsMenuHtml, emptyWords,
 *       files (Pro, the Domain files chip: { state, rows, sortBy, notes, error }),
 *       otherLine, active }
 */
export function pagesPanel(m) {
  const pro = !!m.pro;
  let body;
  if (m.state === 'loading') {
    // A skeleton, never a blank wait (P7-12): the list's own shape.
    body = skeletonBlock('<div class="dmp-card dmp-list">' + skeletonRows(5) + '</div>', 'Reading the pages…');
  } else if (m.state === 'error') {
    body = notice({ tone: 'error', title: 'Could not list pages.', line: m.error || '', actions: [{ label: 'Try again', attrs: { 'data-dm-act': 'pages-retry' } }] });
  } else {
    const kind = m.kind === 'files' && !pro ? 'all' : (m.kind || 'all');
    const c = m.counts || {};
    const search = '<label class="dmp-search-wrap">' + icon('search', { size: 15 })
      + '<input type="search" class="dmp-search" id="dm-browse-filter" placeholder="Find a page…" aria-label="Find a page" value="' + esc(m.filter || '') + '"></label>';
    const chips = KIND_CHOICES.map((k) => filterChip({ id: k.id, label: k.label, on: kind === k.id, count: Number.isInteger(c[k.id]) ? c[k.id] : undefined }))
      .concat(pro ? [filterChip({ id: FILES_CHOICE.id, label: FILES_CHOICE.label, on: kind === 'files' })] : []).join('');
    // Pro's lens, with the ⓘ that tells the wiki (knowledge) from the project files (memory, documents).
    const lens = pro && kind !== 'files' ? segmented({ id: 'dm-lens', label: 'Which documents', items: LENS_CHOICES, active: m.lens || 'wiki' })
      + infoTip({ id: 'dm-lens-info', key: 'domains.overview' }) : '';
    const toolbar = '<div class="dmp-toolbar">' + search + '<span class="dmp-chips" role="group" aria-label="Which pages">' + chips + '</span>' + lens
      + (pro && kind !== 'files' && m.columnsMenuHtml ? '<span class="dmp-toolbar-end">' + m.columnsMenuHtml + '</span>' : '') + '</div>';
    if (kind === 'files') {
      body = toolbar + filesList(m.files || {});
    } else {
      const trunc = m.truncated
        ? notice({ tone: 'attention', title: 'This list is incomplete.', line: 'This domain has more pages than the list can return.' })
        : '';
      let list;
      const rows = Array.isArray(m.rows) ? m.rows : [];
      if (!rows.length) {
        list = '<p class="dmp-empty">' + esc(m.emptyWords || 'No pages match that search.') + '</p>';
      } else if (pro) {
        const hidden = new Set(m.hiddenColumns || []);
        // A type chip filters to ONE type: its Type column would say the same word on every row.
        const cols = PAGE_COLUMNS.filter((col) => col.fixed || (!hidden.has(col.id) && !(col.id === 'type' && kind !== 'all')));
        list = table({ id: 'dm-pages', caption: 'Pages', columns: cols, rows, sortBy: m.sortBy || null, opens: true });
      } else {
        // v4.11.1 (gate #12): under a type chip every row is that type — the
        // tag would repeat the chip's word on every row, so it is not drawn.
        list = '<div class="dmp-card dmp-list" id="dm-pages-list">' + rows.map((r) => pageRowHtml(kind === 'all' ? r : { ...r, kind: null })).join('') + '</div>';
      }
      const more = m.shownLine
        ? '<p class="dmp-more">' + esc(m.shownLine)
          + (m.more ? ' · <button type="button" class="dmp-link" id="dm-browse-more" data-dm-act="pages-more">Show more</button>' : '') + '</p>'
        : '';
      body = toolbar + trunc + list + more;
    }
    // Why the Pages count and the list differ: never Pro-only (data-never-pro).
    if (m.otherLine) body += '<p class="dmp-more" data-never-pro>' + esc(m.otherLine) + '</p>';
    body = pagesPicture(m.picture) + body;
  }
  return '<section class="dmp-panel"' + panelAttrs('pages', m.active, true) + '><div class="dmp-stack">' + body + '</div></section>';
}

/** The Domain files list (Pro's chip on Pages; was the Files tab):
 *  f = { state, error, rows, sortBy, notes } */
export function filesList(f) {
  if (f.state === 'loading' || f.state === 'idle') return '<p class="dmp-empty" aria-busy="true">Reading the files…</p>';
  if (f.state === 'error') return notice({ tone: 'error', title: 'Could not list this domain’s files.', line: f.error || '', actions: [{ label: 'Try again', attrs: { 'data-dm-act': 'files-retry' } }] });
  if (!f.rows || !f.rows.length) return '<p class="dmp-empty">No other files in this domain.</p>';
  return table({ id: 'dm-files', caption: 'Domain files', columns: FILE_COLUMNS, rows: f.rows, sortBy: f.sortBy || null, opens: true })
    + (Array.isArray(f.notes) ? f.notes.map((n) => '<p class="dmp-more">' + esc(n) + '</p>').join('') : '');
}

// ═══════════════════════════════════════════════════════════════════════════
// PROJECTS (a DETAIL panel since "Your brain", B-3)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * m = { state, error, rows: [{id,title,meta}], canWrite, readonly, truncatedLine,
 *       manageHtml (TRUSTED: the open project's manage strip — today's copy,
 *       rename and delete controls), manageFor, formHtml (TRUSTED: today's
 *       create/rename/delete card), outcomeHtml (TRUSTED), notes: [string],
 *       active, backTo (the tab label the back line returns to) }
 */
export function projectsPanel(m) {
  const out = [];
  if (m.outcomeHtml) out.push(m.outcomeHtml);
  if (m.state === 'loading') out.push('<p class="dmp-empty" aria-busy="true">Reading the projects…</p>');
  else if (m.state === 'error') out.push(notice({ tone: 'error', title: 'Could not read this domain’s projects.', line: m.error || '' }));
  else if (!m.rows || !m.rows.length) {
    out.push('<p class="dmp-empty">No projects yet. A project is a thing you build inside this domain; agents keep their handoffs per project.</p>');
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
  // v4.17.0 (owner A8: one flow, two doors): New project is a DOOR into
  // Setup's New project flow, with this domain chosen — never a second form.
  else if (m.canWrite) out.push('<div class="dmp-actions">' + newProjectDoor(m.slug) + '</div>');
  return '<section class="dmp-panel"' + detailAttrs('projects', m.active) + '>' + backLine(m.backTo, 'projects') + lede('projects') + '<div class="dmp-stack">' + out.join('') + '</div></section>';
}
