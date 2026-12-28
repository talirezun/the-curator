// views/domain/model.js — what the Domain page SAYS, decided from plain data.
//
// DOM-FREE and import-light: scripts/test-domain-page.js and
// scripts/test-your-brain-domain.js run every function here in plain Node.
// views/domains.js gathers its state into these calls and
// views/domain/page.js draws the answers from the shared kit.
//
// ── "YOUR BRAIN" (owner decisions B-1, B-2, B-3, B-19, B-20; 2026-12-02) ────
// The page is a TABBED page (kit v2, P7-5): header → tabs → [the tab's
// picture → its rows]. The header is the brain kicker "Your brain / Domains",
// the domain's dot + name + ⓘ, ONE state line ("312 pages from 53 sources ·
// last added 2 days ago" + the health marker), the "Goes to" line, and two
// secondary actions: Ask ‹domain› and "···".
//
//   tabs     Add · Pages · Health (B-1). Pages opens first; Add for an EMPTY
//            domain; the remembered tab wins when it is drawn; a mirror has
//            no Add. Files merged into Pages (B-2).
//   details  Shared Brain and Projects LEFT the strip (B-3). Until Team's
//            brain lands, their panels stay in the column as DETAIL panels,
//            reached from the "Goes to" chips and the "···" menu, each with a
//            quiet "‹ Back to ‹tab›" line.

import { fmtCount, fmtPages, fmtAge, fmtSize } from '../../shared/format.js';
import { ENTITIES, CONCEPTS, SUMMARIES, PHONE_AND_WEB } from '../../shared/words.js';

/** The tab strip's id prefix (DOM ids `dmt-tab-<id>`, `dmt-panel-<id>`). */
export const DOMAIN_TABS_ID = 'dmt';

/** The two hosted panels keep the DOM ids the column patch recognises them by
 *  (views/domains.js patchMainAroundHosts): they are never renamed. */
export const HOSTED_PANEL_IDS = Object.freeze({ add: 'dm-sources-fold', shared: 'dm-shared-fold' });

/** The three tabs, in order (B-1). */
export const DOMAIN_TABS = Object.freeze([
  { id: 'add', icon: 'plus', label: 'Add' },
  { id: 'pages', icon: 'page', label: 'Pages' },
  { id: 'health', icon: 'repair', label: 'Health' },
]);
export const DOMAIN_TAB_IDS = Object.freeze(DOMAIN_TABS.map((t) => t.id));

/** The DETAIL panel (B-3): in the column, never in the strip. The Shared
 *  Brain detail retired at the integration (2026-12-02): a domain's Shared
 *  Brains are Team's brain's pages (goToTeamBrain). */
export const DETAIL_PANELS = Object.freeze([
  { id: 'projects', label: 'Projects' },
]);
export const DETAIL_IDS = Object.freeze(DETAIL_PANELS.map((d) => d.id));

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const whole = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
const ms = (iso) => { const t = typeof iso === 'string' ? Date.parse(iso) : NaN; return Number.isFinite(t) ? t : null; };
const plural = (n, one, many) => fmtCount(n) + ' ' + (n === 1 ? one : many);

/**
 * The items for shared/tabs.js tabs().
 *   readonly   a `shared-*` mirror: no Add tab (ingest refuses a mirror).
 *   counts     { pages, choices } — `choices` is Health's "choices waiting"
 *              (views/domains.js healthCountFor; null = not known → no badge;
 *              0 → no badge). `lastAdded`: the last ingest's day, `checks`:
 *              "8 checks, 7 clear" when this page holds the report, `mark`:
 *              healthMark()'s answer, said when it does not.
 *   v4.24.0: each tab says under its name what is there now, so the figures
 *   stand once (they were in the line under the title too).
 */
export function domainTabItems(o, now = Date.now()) {
  const opts = o || {};
  const counts = opts.counts || {};
  const out = [];
  for (const t of DOMAIN_TABS) {
    if (t.id === 'add' && opts.readonly) continue;
    const item = { id: t.id, icon: t.icon, label: t.label, state: '' };
    if (HOSTED_PANEL_IDS[t.id]) item.panelId = HOSTED_PANEL_IDS[t.id];
    if (t.id === 'add') {
      const age = counts.lastAdded ? dayAge(counts.lastAdded, now) : null;
      item.state = age ? 'Last source ' + age : counts.pages === 0 ? 'No source yet' : '';
    }
    if (t.id === 'pages' && whole(counts.pages) !== null) item.state = counts.pages === 0 ? 'No pages yet'
      : fmtPages(counts.pages) + (whole(counts.sources) ? ' from ' + plural(counts.sources, 'source', 'sources') : '');
    if (t.id === 'health') {
      const mark = counts.mark || {};
      item.state = mark.snoozed || !counts.checks ? String(mark.word || '').replace(/^Health not/, 'Not') : counts.checks;
      if (whole(counts.choices) !== null && counts.choices > 0) {
        // Audit F4: a snoozed Health need is a plain count (grey), never ◆.
        if (counts.choicesSnoozed === true) item.count = counts.choices;
        else { item.need = counts.choices; item.needWord = counts.choices === 1 ? 'choice waits' : 'choices wait'; }
      }
    }
    out.push(item);
  }
  return out;
}

/**
 * The tab to draw (B-1): the remembered one when it is drawn; else Add for an
 * EMPTY domain (0 pages, and Add is drawn); else Pages.
 *   o = { empty }
 */
export function resolveDomainTab(items, remembered, o) {
  const drawn = (items || []).map((t) => t.id);
  if (drawn.includes(remembered)) return remembered;
  const empty = !!(o && typeof o === 'object' && o.empty === true);
  if (empty && drawn.includes('add')) return 'add';
  if (drawn.includes('pages')) return 'pages';
  return drawn.length ? drawn[0] : null;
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

/**
 * THE LINE UNDER THE TITLE: only what no tab says. The pages, the last source
 * and Health stand under their tabs (domainTabItems, v4.24.0).
 *   pages   the domain's page count, null = unknown
 *   mirror  a read-only Shared Brain mirror
 */
export function domainStateLine(o) {
  const d = o || {};
  const pages = num(d.pages);
  if (pages === null) return 'Reading this domain…';
  if (d.mirror) return pages === 0 ? 'No pages yet · a read-only copy of a Shared Brain' : 'A read-only copy of a Shared Brain';
  return pages === 0 ? 'No pages yet · add a source to start' : '';
}

/**
 * What Health says when the report is not in hand, from the SAME number the Health
 * tab carries (healthCountFor → "choices waiting"; fix round A, audit M2):
 *   n > 0             ◆ needs-you  "3 choices wait" / "1 choice waits"
 *   n = 0, free > 0   ○ off        "2 free repairs" — never ◆, never Healthy
 *   n = 0, free = 0   ✓ ready      "Healthy"
 *   null              ○ off        "Health not checked yet"
 * A count from a check made before the wiki last changed says so.
 */
export function healthMark(o) {
  const h = o || {};
  const n = whole(h.n);
  const free = whole(h.free) || 0;
  const tail = h.stale ? ' at the last check' : '';
  if (n === null) return { kind: 'off', word: 'Health not checked yet' };
  if (n === 0 && free > 0) return { kind: 'off', word: (free === 1 ? '1 free repair' : fmtCount(free) + ' free repairs') + tail };
  if (n === 0) return { kind: 'ready', word: 'Healthy' + tail };
  const said = (n === 1 ? '1 choice waits' : fmtCount(n) + ' choices wait') + tail;
  // v4.13.0 (N-8): snoozed on Home ("Not now · back in 3 days", this computer
  // only) — the same words in GREY with the day it comes back: out of the ◆
  // counts, never out of sight. `snoozedUntil` is the snooze's ISO `until`.
  const until = typeof h.snoozedUntil === 'string' ? Date.parse(h.snoozedUntil) : NaN;
  if (Number.isFinite(until) && until > (Number.isFinite(h.now) ? h.now : Date.now())) {
    return { kind: 'off', snoozed: true, word: said + ' · snoozed until ' + backDay(until) };
  }
  return { kind: 'needs-you', word: said };
}
/** "Tue 8 Dec" — the same day form as Home's snoozed line. */
function backDay(t) {
  const d = new Date(t);
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' + d.getDate() + ' '
    + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
}

/**
 * THE "GOES TO" LINE (B-3): where this domain's knowledge goes, on every tab.
 *   brains    [{ id, name, pending }] — each Shared Brain this domain
 *             contributes to (`local_domains[]`). `pending` is the
 *             connection's own local "pages to send" count when the app
 *             already has it (GET /api/sharedbrain/list, an mtime scan; no
 *             network); null = not known → the chip is just the name.
 *   from      { id, name } — a MIRROR's Shared Brain (it comes FROM it).
 *   projects  the domain's project count (null = not read yet).
 * Returns null when there is nothing to say (the line is not drawn).
 */
export function goesToModel(o) {
  const g = o || {};
  if (g.readonly) {
    const from = g.from && typeof g.from === 'object' ? g.from : null;
    return { dir: 'from', label: 'Comes from', items: [{ kind: 'brain', id: from && from.id ? String(from.id) : '', name: from && from.name ? String(from.name) : 'a Shared Brain', pending: null }] };
  }
  const items = [];
  for (const b of Array.isArray(g.brains) ? g.brains : []) {
    if (!b || typeof b.name !== 'string' || !b.name.trim()) continue;
    items.push({ kind: 'brain', id: String(b.id || ''), name: b.name.trim(), pending: whole(b.pending) });
  }
  const p = whole(g.projects);
  // v4.11.1 (gate #12): "read by 2 projects" read backwards beside "Goes to";
  // the chip says the count and its › ("Goes to · 2 projects ›").
  if (p !== null && p > 0) items.push({ kind: 'projects', n: p, word: plural(p, 'project', 'projects') });
  const cloud = g.cloud && typeof g.cloud === 'object' ? { name: PHONE_AND_WEB, reads: typeof g.cloud.reads === 'boolean' ? g.cloud.reads : null } : null;
  if (!items.length && !cloud) return null;
  return { dir: items.length ? 'to' : 'from', label: items.length ? 'Goes to' : 'Started from', items, ...(cloud ? { cloud } : {}) };
}

/** A Shared Brain chip's state words, only from data the app has. */
export function brainChipState(item) {
  const n = item ? whole(item.pending) : null;
  if (n === null || n === 0) return null;
  return { kind: 'needs-you', word: plural(n, 'page', 'pages') + ' to send', n };
}

/** The sidebar row's figure: "3,527 pages" (the age by the sidebar kit). */
export function sidebarFigure(pageCount) {
  return fmtPages(num(pageCount)) || '— pages';
}

// ═══════════════════════════════════════════════════════════════════════════
// PAGES (B-2): the tab's picture, then the list
// ═══════════════════════════════════════════════════════════════════════════

/** The list's kind chips, then Domain files (CLAUDE.md, index.md, log.md and the originals). */
export const KIND_CHOICES = Object.freeze([
  { id: 'all', label: 'All' },
  { id: 'entities', label: ENTITIES },
  { id: 'concepts', label: CONCEPTS },
  { id: 'summaries', label: SUMMARIES },
]);
export const FILES_CHOICE = Object.freeze({ id: 'files', label: 'Domain files' });
/** Pages as rows or as a table: a choice kept on this computer. */
export const VIEW_CHOICES = Object.freeze([
  { id: 'rows', label: 'Rows' },
  { id: 'table', label: 'Table' },
]);
/** The table's lens: which kind of document it lists. */
export const LENS_CHOICES = Object.freeze([
  { id: 'wiki', label: 'Wiki' },
  { id: 'context', label: 'Foundations' },
  { id: 'all', label: 'All' },
]);

/** How many pages of each kind the list holds (the chips' counts). */
export function kindCounts(entries) {
  const c = { all: 0, entities: 0, concepts: 0, summaries: 0 };
  for (const e of entries || []) {
    c.all += 1;
    if (e && Object.prototype.hasOwnProperty.call(c, e.folder) && e.folder !== 'all') c[e.folder] += 1;
  }
  return c;
}

/**
 * "WHAT IT HOLDS" (y1, B-20): the parts in SHADES OF THE BRAIN COLOUR, with
 * words — never the entity/concept/summary hues (the summary hue is amber and
 * would read as "needs you"). From the domain's own counts.
 */
export function holdsParts(counts) {
  const c = counts || {};
  return [
    { label: 'Entities', value: whole(c.entities) || 0, tone: 'brain' },
    { label: 'Concepts', value: whole(c.concepts) || 0, tone: 'brain-soft' },
    { label: 'Summaries', value: whole(c.summaries) || 0, tone: 'brain-dim' },
  ];
}

/** A local calendar day as 'YYYY-MM-DD'. */
function dayKey(t) {
  const d = new Date(t);
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

/**
 * "SOURCES ADDED · 12 WEEKS": the ingests per week, newest last, from the
 * list payload's `activity.ingestDays` (log.md's ingest headings; src/brain/
 * wiki-read.js ingestActivity). A week is seven local days ending today.
 * `days` null/absent (an older server) → every bucket is null ("not known"),
 * never a row of zeros.
 */
export function weekBuckets(days, now = Date.now(), weeks = 12) {
  const known = Array.isArray(days);
  const n0 = new Date(now);
  const today = new Date(n0.getFullYear(), n0.getMonth(), n0.getDate());
  const byDay = new Map();
  if (known) for (const d of days) if (d && typeof d.date === 'string' && whole(d.n) !== null) byDay.set(d.date, (byDay.get(d.date) || 0) + d.n);
  const out = [];
  for (let w = weeks - 1; w >= 0; w--) {
    let n = 0;
    for (let k = 0; k < 7; k++) {
      const t = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (w * 7 + k));
      n += byDay.get(dayKey(t.getTime())) || 0;
    }
    out.push({ label: w === 0 ? 'This week' : w === 1 ? 'Last week' : w + ' weeks ago', n: known ? n : null });
  }
  return out;
}

/** The bars' sub-line: "33 sources in 12 weeks · newest 2 days ago". */
export function sourcesLine(buckets, lastAdded, now = Date.now()) {
  const b = Array.isArray(buckets) ? buckets : [];
  if (!b.length || b.some((x) => x.n === null)) return 'Not known on this server';
  const total = b.reduce((s, x) => s + x.n, 0);
  const age = lastAdded ? dayAge(lastAdded, now) : null;
  return plural(total, 'source', 'sources') + ' in ' + plural(b.length, 'week', 'weeks') + (age ? ' · newest ' + age : '');
}

// v4.17.0 (SIMPLIFY #18): ONE word per kind of page — the glossary's
// (docs/glossary.md: Entities · Concepts · Summaries), the same as the
// filters and the legend above the list. Singular on a row.
const KIND_WORD = { entities: 'Entity', concepts: 'Concept', summaries: 'Summary' };

/** Filter the wiki entries by text and kind. */
export function filterPages(entries, filter, type) {
  const q = String(filter || '').trim().toLowerCase();
  return (entries || []).filter((e) => {
    if (type && type !== 'all' && e.folder !== type) return false;
    if (!q) return true;
    return ((e.slug || '') + ' ' + (e.title || '') + ' ' + (e.source || '')).toLowerCase().includes(q);
  });
}

/** Filter the project files (memory rows) by text. */
export function filterProjectFiles(rows, filter) {
  const q = String(filter || '').trim().toLowerCase();
  if (!q) return (rows || []).slice();
  return (rows || []).filter((r) => ((r.title || '') + ' ' + (r.path || '')).toLowerCase().includes(q));
}

/** Newest first when every page carries its clock, else by title. */
export function sortPagesForList(entries) {
  const list = (entries || []).slice();
  const order = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
  const byTitle = (x, y) => order.compare(String(x.title || x.slug), String(y.title || y.slug));
  if (list.length && list.every((e) => ms(e.changedAt) !== null)) {
    return list.sort((x, y) => (ms(y.changedAt) - ms(x.changedAt)) || byTitle(x, y));
  }
  return list.sort(byTitle);
}

/**
 * ONE ROW of the Pages list (as a row):
 *   kind    the neutral tag word (Summary / Entity / Concept) — no hue
 *   source  a Source's ORIGINAL file (its `source:` frontmatter), or null
 *   fact    ONE figure the data carries, with its unit, or null (never made up):
 *           a Source → "links to N pages"; a page → "from N sources" when
 *           sources link to it, else "N links in"
 *   age     "changed ‹age›" — since the page file changed — or null
 */
export function pageRowModel(e, now = Date.now()) {
  const folder = e.folder;
  let fact = null;
  if (folder === 'summaries') {
    const out = whole(e.linksOut);
    if (out !== null && out > 0) fact = 'links to ' + plural(out, 'page', 'pages');
  } else {
    const src = whole(e.sourcesIn);
    const inn = whole(e.linksIn);
    if (src !== null && src > 0) fact = 'from ' + plural(src, 'source', 'sources');
    else if (inn !== null && inn > 0) fact = plural(inn, 'link', 'links') + ' in';
  }
  const at = ms(e.changedAt);
  return {
    id: 'page:' + e.path,
    title: e.title || e.slug || e.path,
    kind: KIND_WORD[folder] || 'Page',
    icon: folder === 'summaries' ? 'source' : 'page',
    source: folder === 'summaries' && typeof e.source === 'string' && e.source.trim() ? e.source.trim() : null,
    fact,
    // v4.11.1 (gate #12): the row's time is when the page FILE changed —
    // said so ("changed 2 weeks ago"), never a bare age beside "last added".
    age: at === null ? null : 'changed ' + fmtAge(at, now),
  };
}

/** The table's columns. `page` is always drawn; the rest are the Columns
 *  picker's to show or hide. Type is plain words (B-20: no hue). */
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

const TYPE_WORD = KIND_WORD;
const MEMORY_TYPE_WORD = { brief: 'brief', handoff: 'handoff', foundation: 'document' };

/** The table's row for a wiki page. Figures are numbers (the table sorts them)
 *  with their words from shared/format.js. */
export function tablePageRow(e, now = Date.now()) {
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

/** The table's row for a project file (brief, handoff, document). */
export function tableProjectFileRow(r, now = Date.now()) {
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

/** "7 of 312" — null when everything is shown. */
export function showingLine(shown, total) {
  if (!(total > shown)) return null;
  return fmtCount(shown) + ' of ' + fmtCount(total);
}

/**
 * F8 (v3.72.1): `pageCount` counts EVERY .md under wiki/, and the list holds
 * only the three page folders — so when OTHER files exist the page says why
 * the two figures differ. null when there are none.
 */
export function otherFilesLine(other) {
  const n = num(other);
  if (!n || n <= 0) return null;
  return fmtCount(n) + (n === 1 ? ' other file in this domain is' : ' other files in this domain are') + ' not in this list (they are not in the three page folders).';
}

/** Domain files: one row per file, from
 *  GET /api/wiki/:domain/files. */
const FILE_KIND = { raw: 'Original source', wiki: 'Wiki file', schema: 'Domain schema', other: 'Other file' };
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

/** A project row in the domain's Projects detail panel. */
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
