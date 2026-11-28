// views/domain/model.js — what the Domain page SAYS, decided from plain data
// (phase 3 of the Simple/Pro redesign, CONTRACT-domain-v3, 2026-11-28).
//
// DOM-FREE and import-light: scripts/test-domain-page.js runs every function
// here in plain Node. views/domains.js gathers its state into these calls and
// views/domain/page.js draws the answers from the shared kit.
//
// ── THE PAGE (owner decisions D1, D2) ───────────────────────────────────────
// One object page: kicker "Domain", the name, ONE status sentence, Ask this
// domain, a "···" menu, then a tab strip. Simple draws Add · Pages · Health
// (+ Projects / Shared Brain when this domain has one); Pro draws all six.
// Numbered sections and the five-colour tile row are gone; Pro has a figure
// strip in the header instead.

import { fmtCount, fmtPages, fmtAge, fmtSize } from '../../shared/format.js';

/** The tab strip's id prefix (DOM ids `dmt-tab-<id>`, `dmt-panel-<id>`). */
export const DOMAIN_TABS_ID = 'dmt';

/** The two hosted panels keep the DOM ids the column patch recognises them by
 *  (views/domains.js patchMainAroundHosts): the tab controls them by these. */
export const HOSTED_PANEL_IDS = Object.freeze({ add: 'dm-sources-fold', shared: 'dm-shared-fold' });

/** Every tab, in order. `always` = drawn in both modes; `ifPresent` = drawn in
 *  Simple only when the domain has one (or the user asked to open it). */
export const DOMAIN_TABS = Object.freeze([
  { id: 'add', label: 'Add', kind: 'always' },
  { id: 'pages', label: 'Pages', kind: 'always' },
  { id: 'health', label: 'Health', kind: 'always' },
  { id: 'projects', label: 'Projects', kind: 'ifPresent' },
  { id: 'shared', label: 'Shared Brain', kind: 'ifPresent' },
  { id: 'files', label: 'Files', kind: 'pro' },
]);
export const DOMAIN_TAB_IDS = Object.freeze(DOMAIN_TABS.map((t) => t.id));

/**
 * The items for shared/tabs.js tabs(). A tab that Simple does not draw carries
 * `pro: true`, so the kit draws it only while Pro is on.
 *
 *   readonly      a `shared-*` mirror: no Add tab (ingest refuses a mirror).
 *   hasProjects   the domain has at least one project.
 *   inShared      the domain contributes to, or mirrors, a Shared Brain.
 *   opened        Set of `ifPresent` tab ids the user asked to open from the
 *                 "···" menu (New project, Join a Shared Brain) — the one way
 *                 to START those tasks in Simple, so every task finishes there.
 *   counts        { pages, toLookAt, projects } — null = unknown (no badge).
 */
export function domainTabItems(o) {
  const opts = o || {};
  const opened = opts.opened instanceof Set ? opts.opened : new Set(opts.opened || []);
  const counts = opts.counts || {};
  const out = [];
  for (const t of DOMAIN_TABS) {
    if (t.id === 'add' && opts.readonly) continue;
    const item = { id: t.id, label: t.label };
    if (HOSTED_PANEL_IDS[t.id]) item.panelId = HOSTED_PANEL_IDS[t.id];
    if (t.kind === 'pro') item.pro = true;
    if (t.kind === 'ifPresent') {
      const present = t.id === 'projects' ? !!opts.hasProjects : !!opts.inShared;
      if (!present && !opened.has(t.id)) item.pro = true;
    }
    const c = t.id === 'pages' ? counts.pages : t.id === 'health' ? counts.toLookAt
      : t.id === 'projects' ? counts.projects : undefined;
    if (typeof c === 'number' && Number.isFinite(c)) item.count = c;
    out.push(item);
  }
  return out;
}

/** The tab to draw: the remembered one when it is drawn in this mode, else the
 *  first drawn (Add, or Pages on a mirror). A remembered Pro-only tab falls
 *  back with Pro off — and comes back when Pro is on again. */
export function resolveDomainTab(items, remembered, pro) {
  const drawn = (items || []).filter((t) => !t.pro || pro);
  if (drawn.some((t) => t.id === remembered)) return remembered;
  return drawn.length ? drawn[0].id : null;
}

/** The type segmented control on Pages: Simple's plain words, Pro's store words. */
export const SIMPLE_TYPE_CHOICES = Object.freeze([
  { id: 'all', label: 'All' },
  { id: 'entities', label: 'People & things' },
  { id: 'concepts', label: 'Ideas' },
  { id: 'summaries', label: 'Sources' },
]);
export const PRO_TYPE_CHOICES = Object.freeze([
  { id: 'all', label: 'All' },
  { id: 'entities', label: 'Entities' },
  { id: 'concepts', label: 'Concepts' },
  { id: 'summaries', label: 'Summaries' },
]);
/** Pro's lens: which kind of document the table lists (v4.3.0 KNOWN item:
 *  "Context" and "Memory" are named plainly now). */
export const LENS_CHOICES = Object.freeze([
  { id: 'wiki', label: 'Wiki' },
  { id: 'context', label: 'Project files' },
  { id: 'all', label: 'All' },
]);

/** The Pro table's columns. `page` is always drawn; the rest are the Columns
 *  picker's to show or hide. */
export const PAGE_COLUMNS = Object.freeze([
  { id: 'page', label: 'Page', sort: true, fixed: true },
  { id: 'type', label: 'Type', sort: true },
  { id: 'path', label: 'Path', sort: true },
  { id: 'linksIn', label: 'Links in', sort: true, numeric: true },
  { id: 'linksOut', label: 'Links out', sort: true, numeric: true },
  { id: 'size', label: 'Size', sort: true, numeric: true },
  { id: 'changed', label: 'Changed', sort: true, numeric: true },
]);
export const DEFAULT_HIDDEN_COLUMNS = Object.freeze([]);

const TYPE_WORD = { entities: 'entity', concepts: 'concept', summaries: 'summary' };
const SIMPLE_TYPE_WORD = { entities: 'Person or thing', concepts: 'Idea', summaries: 'Source' };
const MEMORY_TYPE_WORD = { brief: 'brief', handoff: 'handoff', foundation: 'document' };

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const ms = (iso) => { const t = typeof iso === 'string' ? Date.parse(iso) : NaN; return Number.isFinite(t) ? t : null; };

/**
 * ONE STATUS SENTENCE (D2), from real state:
 *   "3,527 pages from 100 sources. Last added 1 week ago. 21 things to look at."
 *
 *   pages       the domain's page count (pageCount, every .md under wiki/)
 *   sources     summaries — one summary page is written per source read
 *   lastAdded   the last ingest date ('YYYY-MM-DD' or ISO), or null
 *   toLookAt    open Health items (null = not checked yet on this computer)
 *   stale       the count is from a check made before the wiki last changed
 *   mirror      a read-only Shared Brain mirror
 */
export function domainStatusSentence(o, now = Date.now()) {
  const d = o || {};
  const pages = num(d.pages);
  const parts = [];
  if (pages === null) parts.push('Reading this domain…');
  else if (pages === 0) parts.push(d.mirror ? 'No pages yet. A read-only Shared Brain mirror.' : 'No pages yet. Add a source to start.');
  else {
    const src = num(d.sources);
    parts.push(fmtPages(pages) + (src && src > 0 ? ' from ' + fmtCount(src) + (src === 1 ? ' source' : ' sources') : '') + '.');
    if (d.mirror) parts.push('A read-only Shared Brain mirror.');
    const age = d.lastAdded ? dayAge(d.lastAdded, now) : null;
    if (age && !d.mirror) parts.push('Last added ' + age + '.');
  }
  // A mirror is checked by Health like any domain (its Health tab lists what
  // it finds; the fixes belong in the contributing domain), so its sentence
  // says what that check found, from the same count — never a made-up
  // "Nothing to look at." when it was not checked (v4.4.0 re-audit, item 5:
  // a mirror with three issues said nothing here while its tab said three).
  if (pages !== null && pages > 0) {
    const n = num(d.toLookAt);
    if (n === null) parts.push('Health not checked yet.');
    else if (n === 0) parts.push(d.stale ? 'Nothing to look at at the last check.' : 'Nothing to look at.');
    else parts.push(fmtCount(n) + (n === 1 ? ' thing' : ' things') + ' to look at' + (d.stale ? ' at the last check' : '') + '.');
  }
  return parts.join(' ');
}

/** A day-precision age for a 'YYYY-MM-DD' log date ("today", "1 week ago"). */
export function dayAge(dateStr, now = Date.now()) {
  if (typeof dateStr !== 'string' || !dateStr) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return fmtAge(dateStr, now);
  const then = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  const n = new Date(now); const today = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  const days = Math.round((today - then) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return fmtAge(then, today);
}

/** The sidebar row's meta: "3,527 pages · 1 week ago" (age by the sidebar kit). */
export function sidebarFigure(pageCount) {
  return fmtPages(num(pageCount)) || '— pages';
}

/**
 * Pro's figure strip: Pages · Entities · Concepts · Summaries · Sources · Size.
 * The folder sits under Pages (it holds them); Size says what it sums — the
 * page files in the list, not the whole folder (v4.4.0 audit, minor 2). A
 * mirror's sources were added elsewhere, so it never says "last added".
 */
export function domainTiles(o, now = Date.now()) {
  const d = o || {};
  const c = d.counts || {};
  const tile = (label, value, sub) => ({ label, value: value === null || value === undefined ? '—' : value, sub: sub || '' });
  const lastAge = d.lastAdded ? dayAge(d.lastAdded, now) : null;
  const pagesSub = num(c.other) > 0 ? fmtCount(c.other) + ' not in the list' : (d.folder ? 'in ' + d.folder : 'in this domain');
  return [
    tile('Pages', fmtCount(num(d.pages)), pagesSub),
    tile('Entities', fmtCount(num(c.entities)), 'people, tools, places'),
    tile('Concepts', fmtCount(num(c.concepts)), 'ideas'),
    tile('Summaries', fmtCount(num(c.summaries)), 'one per source'),
    tile('Sources', fmtCount(num(d.sources)), d.mirror ? 'added in the Shared Brain' : (lastAge ? 'last ' + lastAge : 'none added yet')),
    tile('Size', num(d.bytes) === null ? '—' : fmtSize(d.bytes), 'of the pages in the list'),
  ];
}

/**
 * F8 (v3.72.1) on the new page: `pageCount` counts EVERY .md under wiki/, and
 * the list holds only the three canonical folders — so when OTHER files exist
 * the Pages count and the list differ, and the page says why instead of
 * letting two figures disagree. null when there are none.
 */
export function otherFilesLine(other) {
  const n = num(other);
  if (!n || n <= 0) return null;
  return fmtCount(n) + (n === 1 ? ' other file in this domain is' : ' other files in this domain are') + ' not in this list (they are not in the three page folders).';
}

/** Filter the wiki entries by text and type. */
export function filterPages(entries, filter, type) {
  const q = String(filter || '').trim().toLowerCase();
  return (entries || []).filter((e) => {
    if (type && type !== 'all' && e.folder !== type) return false;
    if (!q) return true;
    return ((e.slug || '') + ' ' + (e.title || '')).toLowerCase().includes(q);
  });
}

/** Filter the project files (memory rows) by text. */
export function filterProjectFiles(rows, filter) {
  const q = String(filter || '').trim().toLowerCase();
  if (!q) return (rows || []).slice();
  return (rows || []).filter((r) => ((r.title || '') + ' ' + (r.path || '')).toLowerCase().includes(q));
}

/** Simple's page row: title, and the page's kind in plain words. */
export function simplePageRow(e) {
  return { id: 'page:' + e.path, title: e.title || e.slug || e.path, meta: SIMPLE_TYPE_WORD[e.folder] || '' };
}

/** Pro's table row for a wiki page. Figures are numbers (the table sorts them)
 *  with their words from shared/format.js. */
export function proPageRow(e, now = Date.now()) {
  const size = num(e.bytes);
  const at = ms(e.changedAt);
  return {
    id: 'page:' + e.path,
    cells: {
      page: e.title || e.slug || e.path,
      type: TYPE_WORD[e.folder] || e.folder || '',
      path: { text: e.path, sort: e.path },
      linksIn: num(e.linksIn) === null ? { text: '—', sort: null } : e.linksIn,
      linksOut: num(e.linksOut) === null ? { text: '—', sort: null } : e.linksOut,
      size: size === null ? { text: '—', sort: null } : { text: fmtSize(size), sort: size },
      changed: at === null ? { text: '—', sort: null } : { text: fmtAge(at, now), sort: at },
    },
  };
}

/** Pro's table row for a project file (brief, handoff, document). */
export function proProjectFileRow(r, now = Date.now()) {
  const size = num(r.bytes);
  const at = ms(r.savedAt);
  return {
    id: 'file:' + r.path,
    cells: {
      page: r.title || r.path,
      type: MEMORY_TYPE_WORD[r.kind] || r.kind || '',
      path: { text: r.path, sort: r.path },
      linksIn: { text: '—', sort: null },
      linksOut: { text: '—', sort: null },
      size: size === null ? { text: '—', sort: null } : { text: fmtSize(size), sort: size },
      changed: at === null ? { text: '—', sort: null } : { text: fmtAge(at, now), sort: at },
    },
  };
}

/** "Showing 150 of 3,527" — null when everything is shown. */
export function showingLine(shown, total) {
  if (!(total > shown)) return null;
  return 'Showing ' + fmtCount(shown) + ' of ' + fmtCount(total);
}

/** Files tab: one row per file, from GET /api/wiki/:domain/files. */
const FILE_KIND = { raw: 'Original source', wiki: 'Wiki file', schema: 'Domain schema', other: 'Other note' };
export function fileRows(listing, now = Date.now()) {
  const l = listing || {};
  const all = [].concat(l.schema || [], l.wiki || [], l.raw || [], l.other || []);
  return all.map((f) => {
    const at = ms(f.changedAt);
    const size = num(f.bytes);
    return {
      id: f.area + ':' + f.name,
      cells: {
        file: f.area === 'raw' ? 'raw/' + f.name : f.area === 'schema' ? f.name : 'wiki/' + f.name,
        kind: FILE_KIND[f.area] || f.area,
        size: size === null ? { text: '—', sort: null } : { text: fmtSize(size), sort: size },
        changed: at === null ? { text: '—', sort: null } : { text: fmtAge(at, now), sort: at },
      },
    };
  });
}
export const FILE_COLUMNS = Object.freeze([
  { id: 'file', label: 'File', sort: true },
  { id: 'kind', label: 'Kind', sort: true },
  { id: 'size', label: 'Size', sort: true, numeric: true },
  { id: 'changed', label: 'Changed', sort: true, numeric: true },
]);

/** A project row in the domain's Projects tab. */
export function projectRowModel(r, now = Date.now()) {
  const saved = r.writtenAt || r.lastWriteAt || null;
  const age = saved ? fmtAge(saved, now) : null;
  const meta = [
    r.hasBrief ? 'Brief written' : 'No brief yet',
    age ? 'last save ' + age : 'no saves yet',
    r.isDefaultProject ? 'the domain’s own project' : null,
  ].filter(Boolean).join(' · ');
  return { id: 'project:' + r.project, title: String(r.project), meta };
}

/** The sum of the page sizes, when every listed page carries one. */
export function totalBytes(entries) {
  let sum = 0;
  for (const e of entries || []) {
    if (num(e.bytes) === null) return null;
    sum += e.bytes;
  }
  return (entries || []).length ? sum : null;
}
