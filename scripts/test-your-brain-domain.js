#!/usr/bin/env node
/**
 * test-your-brain-domain.js — OFFLINE. The domain page as "Your brain"
 * (owner decisions B-1, B-2, B-3, B-10, B-19, B-20; 2026-12-02), driven
 * through the REAL code: views/domain/{model,page,sidebar-foot}.js imported,
 * and views/domains.js's own functions cut out by brace-matching and run with
 * `new Function` (only I/O and the hosted panels' insides are stubbed).
 *
 *   §1 the tabs and the opening tab by state: Add · Pages · Health; Pages
 *      opens first, Add for an EMPTY domain, the remembered tab wins when it is
 *      drawn, a mirror has no Add — through the REAL domainTabFor
 *   §2 the "Goes to" line: several Shared Brains, the projects count, none →
 *      no line, a mirror comes FROM one, and never a state the data does not
 *      carry — through the REAL goesToBrains over a connection list
 *   §3 every figure carries its unit in the header and the Pages picture (F1)
 *   §4 no entity/concept/summary hue in Simple (B-20), over the real render
 *   §5 Pages as rows and as a table over the REAL renderMain, every panel
 *   §6 the detail panel is reachable and the column keeps its shape (the
 *      Shared Brain host retired at the integration: Team's brain), shown only when
 *      opened; tab/detail/view paints have the same children in the same order
 *   §7 the sidebar foot hook (B-10)
 *   §8 the read-only payload: `sourcesIn` and `source` on the stats, and the
 *      sources-added record from log.md (`include=activity`)
 *
 * Every new guard is proven by mutation (the build report).
 */
import './test-helpers/format-globals.js';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TMP = mkdtempSync(join(tmpdir(), 'curator-yourbrain-'));
mkdirSync(join(TMP, 'userdata'), { recursive: true });
mkdirSync(join(TMP, 'domains'), { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = join(TMP, 'userdata');
process.env.CURATOR_TEST_DOMAINS_DIR = join(TMP, 'domains');
delete process.env.DOMAINS_PATH;

const DOM = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
const M = await import('../src/public/next/views/domain/model.js');
const P = await import('../src/public/next/views/domain/page.js');
const F = await import('../src/public/next/views/domain/sidebar-foot.js');
const { notice } = await import('../src/public/next/shared/notice.js');
const { sortRows, nextSort } = await import('../src/public/next/shared/table.js');
const { fmtSize } = await import('../src/public/next/shared/format.js');
const renderListboxHtml = (cfg) => '<span class="lb"><button type="button" class="lb-btn" id="' + cfg.id + '" data-lb-trigger="' + cfg.id + '">' + cfg.triggerText + '</button></span>';

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

function extract(source, name) {
  const marker = new RegExp(`(?:^|\\n)(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(source);
  if (!m) throw new Error(`extract: "${name}" not found`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = source.indexOf('(', start); let pd = 0;
  for (; p < source.length; p++) { if (source[p] === '(') pd++; else if (source[p] === ')') { pd--; if (pd === 0) { p++; break; } } }
  let i = source.indexOf('{', p); let d = 0;
  for (; i < source.length; i++) { if (source[i] === '{') d++; else if (source[i] === '}') { d--; if (d === 0) { i++; break; } } }
  return source.slice(start, i);
}
function extractConst(source, name) {
  const m = new RegExp(`(?:^|\\n)const ${name} = [^\\n]*;`).exec(source);
  if (!m) throw new Error(`extractConst: "${name}" not found`);
  return m[0].trim();
}

// ── The renderMain sandbox: the REAL page code of views/domains.js ────────────
const LIFT = [
  'renderMain', 'readDomainTab', 'rememberDomainTab', 'healthCountFor', 'domainInShared', 'domainPageItems', 'domainTabFor',
  'domainIsEmpty', 'domainDetailNow', 'domainMenuCfg', 'goesToBrains', 'goesFromBrain', 'loadSharedList', 'domainHeaderHtml',
  'pagesRowsNow', 'otherCountNow', 'columnsCfg', 'pagesPanelHtml', 'ensureBrowseStats', 'activeFiles', 'loadFiles', 'ensureFilesShown',
  'domainFilesModel', 'projectsPanelHtml', 'tabLabelFor', 'projectCount', 'focusId', 'switchDomainTab',
  'openDomainDetail', 'closeDomainDetail', 'openDomainTab', 'onDomainMenu', 'onGoesTo', 'currentItemsForFocus', 'activeBrowse',
  'activeProjects', 'browseWindow', 'renderBanner', 'renderLifecycleCard', 'deleteConfirmMatches', 'pluralize',
  'focusOffBody', 'sharedBrainOfDomain', 'readPagesView', 'pagesAsTable',
];
const sandboxSrc = `
  let state = {};
  const calls = { setMain: [], fetch: [], nav: [], sbFlow: [], projectLc: [] };
  let sbAnswer = async () => ({ connections: [] });
  const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = () => '';
  const errorDetailHtml = () => '';
  const DOMAIN_TEMPLATES = [];
  let myMountToken = 1;
  function isCurrentMount() { return true; }
  function isCurrentReader() { return true; }
  let colsListbox = null;
  function setMain(html) { calls.setMain.push(html); }
  function render(token) { renderMain(token); }
  function domainsHeader() { return ''; }
  const loadGate = null;
  function gatedLoader() { return ''; }
  function renderKnowledgeNotice() { return ''; }
  function renderLookedInLine() { return ''; }
  function knowledgeFolderBtn() { return ''; }
  function emptyCard() { return ''; }
  function thisMachine() { return 'Mac'; }
  function renderHealthPanel() { return '<section class="dm-section dm-health"><h2>Wiki health</h2>' + (state.__healthHtml || '') + '</section>'; }
  const reviewDesk = { isOpen: () => false };
  function identitySlotClass(n) { return 'cur-sb-dot-' + n; }
  function explainerMark(id) { return { btn: '<button type="button" class="xp" id="' + id + '-btn">ⓘ</button>', panel: '' }; }
  function wireDomainPage() {}
  function goToChatScoped() {}
  const shell = { navigate(v) { calls.nav.push(v); } };
  function requestProject(slug, name) { calls.nav.push('request:' + slug + '/' + name); }
  function bindLifecycleListeners() {}
  function bindKnowledgeListeners() {}
  function bindHealthListeners() {}
  function closeAllListboxes() {}
  function openSharedBrainFlow(kind, o) { calls.sbFlow.push(kind + ':' + (o && o.domain)); }
  function goToTeamBrain(id, o) { calls.nav.push('team:' + (id || '') + (o ? ':' + JSON.stringify(o) : '')); }
  function openLifecycle() {}
  function reportAsyncActionFailure(e) { throw e; }
  function plainError(e) { return e && e.message ? e.message : String(e); }
  function renderMarkdown(t) { return escapeHtml(t); }
  function renderStatus(o) { return '<div class="tx-status">' + escapeHtml(o.title) + '</div>'; }
  async function fetchJSON(url) { calls.fetch.push(url); return String(url).endsWith('/api/sharedbrain/list') ? sbAnswer(url) : {}; }
  function openReader() { return 1; }
  function loadBrowse() { return Promise.resolve(); }
  const localStorage = { _v: {}, getItem(k) { return this._v[k] === undefined ? null : this._v[k]; }, setItem(k, v) { this._v[k] = String(v); } };
  let document = { activeElement: null, body: {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  ${extractConst(DOM, 'MIRROR_PROJECTS_NOTE')}
  ${extractConst(DOM, 'READONLY_SERVER_PROJECTS_NOTE')}
  ${extractConst(DOM, 'MIRROR_WARNING')}
  ${extractConst(DOM, 'BROWSE_RENDER_CAP')}
  ${extractConst(DOM, 'DOMAIN_TAB_KEY')}
  ${extractConst(DOM, 'PAGES_VIEW_KEY')}
  ${LIFT.map((n) => extract(DOM, n)).join('\n')}
  return {
    renderMain, domainTabFor, domainPageItems, goesToBrains, goesFromBrain, loadSharedList, switchDomainTab, openDomainDetail,
    closeDomainDetail, onDomainMenu, onGoesTo, calls, localStorage,
    setState: (s) => { state = s; }, getState: () => state,  setSb: (fn) => { sbAnswer = fn; },
    last: () => calls.setMain[calls.setMain.length - 1] || '',
  };
`;
const NAMES = ['DOMAIN_TABS_ID', 'DOMAIN_TAB_IDS', 'DETAIL_IDS', 'domainTabItems', 'resolveDomainTab', 'domainStateLine', 'healthMark', 'goesToModel',
  'filterPages', 'filterProjectFiles', 'pageRowModel', 'sortPagesForList', 'tablePageRow', 'tableProjectFileRow', 'showingLine', 'fileRows',
  'projectRowModel', 'totalBytes', 'PAGE_COLUMNS', 'FILE_COLUMNS', 'otherFilesLine', 'kindCounts', 'holdsParts', 'weekBuckets', 'sourcesLine'];
const PNAMES = ['renderDomainHeader', 'domainMenuOptions', 'pagesPanel', 'projectsPanel', 'asPanel', 'panelAttrs', 'detailAttrs', 'detailBackRow'];
const sb = new Function(...NAMES, ...PNAMES, 'tabLede', 'notice', 'renderListboxHtml', 'sortRows', 'nextSort', 'fmtCount', 'fmtSize', sandboxSrc)(
  ...NAMES.map((n) => M[n]), ...PNAMES.map((n) => P[n]), P.lede, notice, renderListboxHtml, sortRows, nextSort, globalThis.fmtCount, fmtSize,
);

const NOW = Date.now();
const iso = (daysAgo) => new Date(NOW - daysAgo * 86400e3).toISOString();
const ENTRIES = [
  { path: 'entities/ada.md', slug: 'ada', folder: 'entities', title: 'Ada Lovelace', linksIn: 4, linksOut: 3, sourcesIn: 2, bytes: 700, changedAt: iso(1) },
  { path: 'concepts/algorithm.md', slug: 'algorithm', folder: 'concepts', title: 'Algorithm', linksIn: 3, linksOut: 2, sourcesIn: 0, bytes: 400, changedAt: iso(9) },
  { path: 'summaries/notes.md', slug: 'notes', folder: 'summaries', title: 'Notes on the Engine', linksIn: 0, linksOut: 9, sourcesIn: 0, source: 'notes.pdf', bytes: 2000, changedAt: iso(2) },
];
function day(d) { const n = new Date(NOW); const t = new Date(n.getFullYear(), n.getMonth(), n.getDate() - d, 12); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); }
function world(over) {
  const o = over || {};
  const slug = o.slug || 'early-computing';
  const readonly = !!o.readonly;
  return {
    loaded: true, loadError: null, activeSlug: slug,
    domains: [{ slug, displayName: readonly ? 'Shared Cohort' : 'Early Computing', identitySlot: 1, pageCount: o.pages === undefined ? 3 : o.pages, lastIngestDate: day(2),
      pageCounts: { entities: 1, concepts: 1, summaries: 1, other: 0 } }],
    readonlySet: new Set(readonly ? [slug] : []),
    healthSummary: { [slug]: { count: o.choices === undefined ? 2 : o.choices, choices: o.choices === undefined ? 2 : o.choices, free: 0, stale: false } },
    browse: { slug, loading: false, error: null, filter: '', folder: 'all', lens: 'wiki', truncated: false, entries: o.pages === 0 ? [] : ENTRIES, memory: [], hasStats: true,
      activity: { ingestDays: [{ date: day(2), n: 2 }, { date: day(20), n: 1 }] } },
    projects: { slug, loading: false, error: null, rows: o.projects || [], canWrite: !readonly, readonly },
    sbList: o.sbList === undefined ? null : o.sbList,
    files: null, banner: null, lifecycle: null, lifecycleOutcome: null, tab: o.tab === undefined ? null : o.tab, detail: o.detail || null,
  };
}
function paint(over, table) {
  sb.setState({ ...world(over), pagesView: table ? 'table' : 'rows' });
  sb.calls.setMain.length = 0;
  sb.renderMain(1);
  return sb.last();
}
/** The top-level children of a paint, as [{tag, id, panel, hidden}]. */
function children(html) {
  return parseHtml(html).children.filter((n) => n.tag !== '#text').map((n) => ({
    tag: n.tag, id: n.attrs.id || '', panel: n.attrs['data-dm-panel'] || n.attrs['data-dm-backrow'] || (n.attrs.class || '').split(' ')[0], hidden: 'hidden' in n.attrs,
  }));
}
function shown(html) {
  const keep = parseHtml(html).children.filter((n) => n.tag === '#text' || !(n.attrs && 'hidden' in n.attrs));
  const ser = (n) => n.tag === '#text' ? n.text
    : '<' + n.tag + Object.entries(n.attrs).map(([k, v]) => ' ' + k + '="' + String(v).replace(/"/g, '&quot;') + '"').join('') + '>' + n.children.map(ser).join('') + '</' + n.tag + '>';
  return keep.map(ser).join('');
}
const shownPanel = (html) => children(html).filter((c) => !c.hidden && c.panel !== 'dmp-head' && c.tag !== 'p').map((c) => c.panel).join(',');

// ═══════════════════════════════════════════════════════════════════════════
section('§1 the tabs and the opening tab by state (B-1)');
// ═══════════════════════════════════════════════════════════════════════════
{
  const ids = (h) => [...h.matchAll(/data-kit-tab="([a-z]+)"/g)].map((m) => m[1]).join(',');
  const active = (h) => (/class="kit-tab is-active"[^>]*data-kit-tab="([a-z]+)"/.exec(h) || [])[1];
  for (const table of [false, true]) {
    const h = paint({}, table);
    ok(ids(h) === 'add,pages,health', (table ? 'Table' : 'Rows') + ': the strip is Add · Pages · Health', ids(h));
    ok(active(h) === 'pages' && shownPanel(h) === 'pages', (table ? 'Table' : 'Rows') + ': with no memory, Pages opens first', active(h) + ' / ' + shownPanel(h));
  }
  const empty = paint({ pages: 0 });
  ok(active(empty) === 'add' && shownPanel(empty) === 'add', 'an EMPTY domain (0 pages) opens on Add', active(empty) + ' / ' + shownPanel(empty));
  const remembered = paint({ tab: 'health' });
  ok(active(remembered) === 'health' && shownPanel(remembered) === 'health', 'the remembered tab wins when it is drawn');
  const remEmpty = paint({ pages: 0, tab: 'pages' });
  ok(active(remEmpty) === 'pages', '…even on an empty domain (remembered Pages)');
  const mirror = paint({ readonly: true, slug: 'shared-cohort', tab: 'add' });
  ok(ids(mirror) === 'pages,health' && active(mirror) === 'pages' && !/id="dm-sources-fold"/.test(mirror), 'a mirror has no Add (a remembered Add lands on Pages)');
  const mirrorEmpty = paint({ readonly: true, slug: 'shared-cohort', pages: 0 });
  ok(active(mirrorEmpty) === 'pages', 'an empty mirror opens on Pages (it has no Add)');
  ok(paint({ tab: 'files' }).includes('data-kit-tab="pages"') && active(paint({ tab: 'files' })) === 'pages', 'a value the strip does not draw (the old Files) lands on Pages');
  ok(extractConst(DOM, 'DOMAIN_TAB_KEY') === "const DOMAIN_TAB_KEY = 'curator-domain-tab-v2';", 'the remembered tab is a new key (v1 remembered Add for most installs)');
  // The badges.
  const h = paint({ choices: 3 });
  const tab = (id) => (new RegExp('<button[^>]*data-kit-tab="' + id + '"[^>]*>[\\s\\S]*?</button>').exec(h) || [''])[0];
  ok(/kit-tab-state">3 pages from 1 source</.test(tab('pages')), 'Pages says its page count');
  ok(/kit-count-need[\s\S]*>3</.test(tab('health')), 'Health carries ◆ 3 when choices wait');
  ok(!/kit-count/.test((/<button[^>]*data-kit-tab="health"[^>]*>[\s\S]*?<\/button>/.exec(paint({ choices: 0 })) || [''])[0]), 'no badge when no choice waits');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 the "Goes to" line (B-3)');
// ═══════════════════════════════════════════════════════════════════════════
const CONNS = [
  { id: 'c1', label: 'Lab Notes', shared_brain_slug: 'lab-notes', local_domains: ['early-computing'], pending_pages: 23 },
  { id: 'c2', label: 'Star Club', shared_brain_slug: 'star-club', local_domains: ['early-computing', 'night-sky'], pending_pages: 0 },
  { id: 'c3', label: 'Book Circle', shared_brain_slug: 'book-circle', local_domains: ['reading'], pending_pages: null },
  { id: 'c4', label: 'Cohort', shared_brain_slug: 'cohort', local_domains: [], pending_pages: 5 },
];
{
  const line = (h) => (/<div class="dmp-goes"[\s\S]*?<\/div>/.exec(h) || [''])[0];
  sb.setState(world({ sbList: CONNS }));
  const brains = sb.goesToBrains('early-computing');
  ok(JSON.stringify(brains.map((b) => b.name)) === '["Lab Notes","Star Club"]', 'a domain goes to EVERY Shared Brain that lists it in local_domains (several)', JSON.stringify(brains));
  const h = paint({ sbList: CONNS, projects: [{ project: 'site' }, { project: 'book' }] });
  const g = line(h);
  ok(/Goes to/.test(words(g)) && /Lab Notes/.test(g) && /Star Club/.test(g) && !/Book Circle|Cohort/.test(g), 'the line names both, and no other', words(g));
  ok(/data-state="needs-you"[\s\S]*23 pages to send/.test(g), 'Lab Notes: ◆ 23 pages to send (its local count, from data the app already has)');
  ok((g.match(/to send/g) || []).length === 1, 'Star Club (0 to send) carries no state: never a made-up "All sent"');
  ok(/2 projects ›/.test(words(g)) && !/read by/.test(words(g)), '"2 projects ›": the domain\'s project count (v4.11.1: "read by 2 projects" retired)');
  const unknown = line(paint({ sbList: [{ id: 'x', label: 'Lab Notes', shared_brain_slug: 'l', local_domains: ['early-computing'], pending_pages: null }] }));
  ok(/Lab Notes/.test(unknown) && !/to send|needs-you/.test(unknown), 'a count the app could not take (null) draws just the name');
  ok(!/dmp-goes/.test(paint({ sbList: [] })), 'no Shared Brain and no project: no line at all');
  ok(!/dmp-goes/.test(paint({ sbList: null })), 'the list not read yet (or Shared Brain off): no line, never a guess');
  const onlyP = line(paint({ sbList: [], projects: [{ project: 'site' }] }));
  ok(/1 project ›/.test(words(onlyP)) && !/data-dm-goes="shared"/.test(onlyP), 'projects alone: "1 project ›"');
  const mir = line(paint({ readonly: true, slug: 'shared-lab-notes', sbList: CONNS }));
  ok(/Comes from/.test(words(mir)) && /Lab Notes/.test(mir) && !/Goes to/.test(words(mir)), 'a mirror says where it comes FROM (its Shared Brain)', words(mir));
  const orphan = line(paint({ readonly: true, slug: 'shared-gone', sbList: [] }));
  ok(/Comes from a Shared Brain/.test(words(orphan)), 'a mirror no connection makes says "a Shared Brain", never a made-up name');
  // The chips go somewhere.
  sb.setState(world({ sbList: CONNS, projects: [{ project: 'site' }] }));
  // Integration (2026-12-02): a chip opens THAT Shared Brain's page in Team's
  // brain; with pages waiting, Send's priced confirm opens there.
  const chips = [...line(paint({ sbList: CONNS })).matchAll(/<button[^>]*data-dm-goes="shared"[^>]*>/g)].map((m) => m[0]);
  const attr = (tag, a) => { const m = new RegExp(a + '="([^"]*)"').exec(tag); return m ? m[1] : null; };
  const el = (tag) => ({ getAttribute: (a) => attr(tag, a) });
  ok(chips.length === 2 && attr(chips[0], 'data-dm-brain') === 'c1' && attr(chips[0], 'data-dm-pending') === '23' && attr(chips[1], 'data-dm-pending') === null,
    'each chip names its connection, and its pending count only when pages wait', chips.join(' | '));
  sb.calls.nav.length = 0;
  sb.onGoesTo('shared', el(chips[0]));
  ok(sb.calls.nav.join() === 'team:c1:{"confirm":"push"}' && !sb.getState().detail, 'a chip with pages to send opens its Shared Brain in Team\'s brain with Send\'s confirm open (no detail panel)', sb.calls.nav.join());
  sb.calls.nav.length = 0;
  sb.onGoesTo('shared', el(chips[1]));
  ok(sb.calls.nav.join() === 'team:c2', 'a chip with nothing waiting opens the page, no confirm', sb.calls.nav.join());
  sb.calls.nav.length = 0;
  sb.setState(world({ sbList: CONNS, projects: [{ project: 'site' }] }));
  sb.onGoesTo('projects');
  ok(sb.calls.nav.join() === 'request:early-computing/site,memory', '"N projects" goes to the Agents\' brain place (Projects)', sb.calls.nav.join());
  // The model alone.
  ok(M.goesToModel({ brains: [], projects: 0 }) === null && M.goesToModel({}) === null, 'goesToModel: nothing → null');
  ok(M.brainChipState({ pending: 0 }) === null && M.brainChipState({ pending: null }) === null && M.brainChipState({ pending: 1 }).word === '1 page to send',
    'brainChipState: a state only for a known count above 0, with its unit');
  // The connection list is read once and only re-read when asked.
  sb.setState(world({ sbList: null }));
  sb.calls.fetch.length = 0;
  sb.setSb(async () => ({ connections: CONNS }));
  await sb.loadSharedList(1);
  ok(sb.calls.fetch.filter((u) => /sharedbrain\/list$/.test(u)).length === 1 && Array.isArray(sb.getState().sbList) && sb.getState().sbList.length === 4, 'the list is read (GET /api/sharedbrain/list) and held');
  await sb.loadSharedList(1);
  ok(sb.calls.fetch.filter((u) => /sharedbrain\/list$/.test(u)).length === 1, '…and not read again by the next paint');
  sb.setSb(async () => { throw new Error('404 Shared Brain is off'); });
  await sb.loadSharedList(1, true);
  ok(Array.isArray(sb.getState().sbList) && sb.getState().sbList.length === 0, 'Shared Brain off (the route refuses): an empty list, no chips, no error on the page');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 every figure carries its unit (F1)');
// ═══════════════════════════════════════════════════════════════════════════
const UNIT = /^(pages?|sources?|weeks?|days?|hours?|hrs?|mins?|minutes?|months?|years?|choices?|projects?|links?|KB|MB|GB|bytes?|in|ago|%)\b/;
function unitFaults(text) {
  const out = [];
  for (const m of text.matchAll(/(\d[\d,.]*)\s*([^\s·]*)/g)) {
    const rest = text.slice(m.index + m[1].length).trim();
    if (!UNIT.test(rest)) out.push(m[0] + ' …' + rest.slice(0, 20));
  }
  return out;
}
{
  for (const table of [false, true]) {
    const h = paint({ sbList: CONNS, projects: [{ project: 'site' }, { project: 'book' }], choices: 3 }, table);
    const head = (/<div class="dmp-head"[\s\S]*?<div class="dmp-tabs">/.exec(h) || [''])[0];
    const status = [...h.matchAll(/<span class="kit-tab-state">([\s\S]*?)<\/span>/g)].map((m) => words(m[1])).join(' · ');
    const goes = words((/<div class="dmp-goes"[\s\S]*?<\/div>/.exec(head) || [''])[0]);
    ok(unitFaults(status).length === 0 && /Last source 2 days ago · 3 pages from 1 source · 3 choices wait/.test(status),
      (table ? 'Table' : 'Rows') + ': the tabs\' states say every figure with its unit', status + ' | ' + unitFaults(status).join(', '));
    ok(unitFaults(goes).length === 0, (table ? 'Table' : 'Rows') + ': the Goes to line says every figure with its unit', goes + ' | ' + unitFaults(goes).join(', '));
    const pic = (/<section class="dmp-picture"[\s\S]*?<\/section>/.exec(h) || [''])[0];
    const visible = words(pic.replace(/<figcaption[\s\S]*?<\/figcaption>/g, ''));
    ok(pic && unitFaults(visible).length === 0, (table ? 'Table' : 'Rows') + ': the Pages picture says every figure with its unit', visible + ' | ' + unitFaults(visible).join(', '));
    ok(/3 sources in 12 weeks · newest 2 days ago/.test(visible), (table ? 'Table' : 'Rows') + ': "3 sources in 12 weeks · newest 2 days ago" from the log record', visible);
  }
  // CONTROL: the unit check really fails a bare figure.
  ok(unitFaults('312 · last added').length === 1 && unitFaults('312 pages').length === 0, 'CONTROL: a bare figure is caught, a figure with its unit passes');
  // The week buckets are honest: no record → "not known", never zeros.
  const none = M.weekBuckets(null, NOW);
  ok(none.length === 12 && none.every((b) => b.n === null) && M.sourcesLine(none, null, NOW) === 'Not known on this server', 'an older server (no activity): every week "not known", never 0');
  const wb = M.weekBuckets([{ date: day(0), n: 1 }, { date: day(6), n: 2 }, { date: day(7), n: 4 }, { date: day(83), n: 8 }, { date: day(84), n: 16 }], NOW);
  ok(wb[11].n === 3 && wb[10].n === 4 && wb[0].n === 8 && wb.reduce((s, b) => s + b.n, 0) === 15, 'a week is seven local days ending today; older than 12 weeks is not counted', JSON.stringify(wb.map((b) => b.n)));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 no entity/concept/summary hue (B-20)');
// ═══════════════════════════════════════════════════════════════════════════
{
  const HUE = /kit-tag-dot|kit-stack-(entity|concept|summary)|--type-(entity|concept|summary)|dm-type-/;
  const s = paint({ sbList: CONNS });
  ok(!HUE.test(s), 'the whole domain page draws no type hue', (HUE.exec(s) || [])[0]);
  ok(/kit-stack-brain"/.test(s) && /kit-stack-brain-soft/.test(s) && /kit-stack-brain-dim/.test(s), '"What it holds" uses the brain colour\'s three shades');
  const tones = M.holdsParts({ entities: 1, concepts: 1, summaries: 1 }).map((p) => p.tone).join();
  ok(tones === 'brain,brain-soft,brain-dim', 'holdsParts: brain · brain-soft · brain-dim, never the type hues', tones);
  // CONTROL: the check sees a hue when one is drawn.
  ok(HUE.test(P.pagesPanel({ state: 'ready', active: true, rows: [], picture: { parts: [{ label: 'x', value: 1, tone: 'summary' }] } })), 'CONTROL: a summary-hued part is caught');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 rows and table: the same warnings and outcomes over the REAL renderMain, every panel');
// ═══════════════════════════════════════════════════════════════════════════
function panelsFor(over, table) {
  const out = {};
  for (const t of ['add', 'pages', 'health']) out[t] = shown(paint({ ...over, tab: t }, table));
  for (const d of ['projects', 'shared']) out['detail:' + d] = shown(paint({ ...over, detail: { slug: (over && over.slug) || 'early-computing', id: d } }, table));
  return out;
}
{
  const FIX = [
    ['a domain with choices, a Shared Brain and projects', { sbList: CONNS, projects: [{ project: 'site' }], choices: 3 }],
    ['a mirror', { readonly: true, slug: 'shared-lab-notes', sbList: CONNS, projects: [{ project: 'site' }] }],
    ['an empty domain', { pages: 0, choices: null }],
  ];
  for (const [name, over] of FIX) {
    const s = panelsFor(over, false);
    const p = panelsFor(over, true);
    const faults = pageParityFaults({ simpleTabs: s, proTabs: p, proOnly: [] });
    ok(faults.length === 0, name + ': every warning, cost, refusal, confirm and outcome shown with the table is shown with the rows', faults.join('\n'));
    const head = (h) => words((/<div class="dmp-head"[\s\S]*?<div class="dmp-tabs">/.exec(h) || [''])[0]);
    ok(head(s.pages) === head(p.pages), name + ': the header says the same words with both', head(s.pages) + '\n' + head(p.pages));
  }
  // CONTROL: an item only the table draws is caught over these panels.
  const s = panelsFor({}, false);
  const p = panelsFor({}, true);
  p.pages += '<div class="kit-notice kit-notice-attention" role="status"><p class="kit-notice-title">Only with the table</p></div>';
  ok(pageParityFaults({ simpleTabs: s, proTabs: p, proOnly: [] }).some((f) => /Only with the table/.test(f)), 'CONTROL: an outcome drawn only with the table is caught');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 the detail panel is reachable; the column keeps its shape (B-3); Shared Brains are Team\'s brain\'s');
// ═══════════════════════════════════════════════════════════════════════════
{
  const shapes = [];
  const sh = (h) => JSON.stringify(children(h).map((c) => [c.tag, c.id, c.panel]));
  for (const table of [false, true]) {
    for (const tab of ['add', 'pages', 'health']) shapes.push(sh(paint({ tab, sbList: CONNS }, table)));
    shapes.push(sh(paint({ detail: { slug: 'early-computing', id: 'projects' }, sbList: CONNS }, table)));
  }
  ok(new Set(shapes).size === 1, 'every tab, the Projects detail and both views paint the SAME children in the same order (the column patch never falls back, so a hosted panel never remounts)', [...new Set(shapes)].join('\n'));
  const kids = children(paint({ sbList: CONNS }));
  ok(!kids.find((c) => c.id === 'dm-shared-fold') && kids.find((c) => c.id === 'dm-sources-fold'),
    'integration (2026-12-02): the hosted Shared Brain panel is retired from the domain page; Add\'s hosted panel stays');
  const proj = paint({ detail: { slug: 'early-computing', id: 'projects' }, tab: 'health' });
  ok(/data-dm-detail="projects"/.test(shown(proj)) && /‹ Back to Health/.test(shown(proj)), 'the Projects panel opens with "‹ Back to Health" when Health was the tab');
  ok(!/data-dm-detail="projects"/.test(shown(paint({ detail: { slug: 'another-domain', id: 'projects' } }))), 'a detail opened on another domain is not shown here');
  ok(!/data-dm-detail="shared"/.test(shown(paint({ detail: { slug: 'early-computing', id: 'shared' }, sbList: CONNS }))), 'an old "shared" detail is not a panel any more (it draws the tab)');
  // How each is reached (driven):
  sb.setState(world({ sbList: CONNS }));
  sb.onDomainMenu('projects', sb.getState().domains[0]);
  ok(sb.getState().detail.id === 'projects', '"···" › Projects… opens the Projects panel');
  sb.closeDomainDetail();
  sb.calls.nav.length = 0;
  sb.onDomainMenu('shared', sb.getState().domains[0]);
  ok(sb.calls.nav.join() === 'team:' && !sb.getState().detail, '"···" › Shared Brain… on a domain in two Shared Brains opens Team\'s brain\'s list', sb.calls.nav.join());
  sb.setState(world({ sbList: CONNS.slice(0, 1) }));
  sb.calls.nav.length = 0;
  sb.onDomainMenu('shared', sb.getState().domains[0]);
  ok(sb.calls.nav.join() === 'team:c1', '…in exactly one, it opens that Shared Brain\'s page', sb.calls.nav.join());
  sb.calls.nav.length = 0;
  sb.onDomainMenu('start-shared', sb.getState().domains[0]);
  sb.onDomainMenu('join-shared', sb.getState().domains[0]);
  ok(sb.calls.nav.join() === 'team::{"drawer":"start-join","chosen":"start","domain":"early-computing"},team::{"drawer":"start-join","chosen":"join","domain":"early-computing"}' && !sb.calls.sbFlow.length,
    '"···" › Start / Join open Team\'s brain\'s Start or join drawer on that door, carrying the domain to pre-tick (no wizard over the domain page)', sb.calls.nav.join());
}


// ═══════════════════════════════════════════════════════════════════════════
section('§7 the sidebar foot hook (B-10)');
// ═══════════════════════════════════════════════════════════════════════════
{
  const html = F.yourBrainSidebarFootHtml({});
  ok(/^<div class="dmp-sb-foot" data-yb-foot /.test(html) && /^Use your brain in AI apps/.test(words(html)) && F.isDefaultSidebarFoot(), 'the foot is headed "Use your brain in AI apps"', words(html));
  ok(!/none yet|connected|not set up/i.test(words(html)) && !/kit-mk-shape/.test(html), 'before the first reading the foot claims no state (no "None yet", no mark)');
  let bound = 0;
  const el = { querySelector: () => ({ addEventListener: () => { bound++; } }) };
  F.bindYourBrainSidebarFoot({ querySelector: () => el }, {});
  // v4.21.1 (P11): two rows, ONE press each, both doors into Setup; the one document listener opens them.
  const doors = (h) => [...h.matchAll(/data-setup-door="([^"]*)"/g)].map((x) => JSON.parse(x[1].replace(/&quot;/g, '"')));
  const d = doors(html);
  ok(bound === 0 && d.length === 2 && (html.match(/<button/g) || []).length === 2 && d[0].flow === 'chat-app' && !d[0].item && d[1].flow === 'phone' && d[1].item === 'phone' && d.every((x) => x.section === 'connect'),
    'two rows, one press each: the connect flow, and Claude & ChatGPT directly', d);
  // The facts are Setup's own lines, over a real overview's shape: whatever the tree says, the foot says.
  const { leftModel } = await import('../src/public/next/views/setup/left.js');
  const W = (x) => ({ simple: x, pro: x });
  const H = (id, title, x) => ({ id: 'harness:' + id, kind: 'harness', title: W(title), state: 'ready', skills: 'current', summary: W(''), ...x });
  const model = (items, phone) => leftModel({ ok: true, v: 2, sections: [{ id: 'connect', title: 'Connect your AI agent', items, phone }] });
  const line = (m, i) => words(F.sidebarFootRowsHtml(m).split('<div class="kit-row ')[i + 1].replace(/^[^>]*>/, '')).trim();
  const off = { setUp: false };
  const all = [H('claude-desktop', 'Claude app'), H('codex', 'Codex', { state: 'waiting' }), H('antigravity', 'Antigravity', { entry: 'not-found', state: 'waiting' }), H('opencode', 'OpenCode', { skills: 'older' })];
  const none = [H('claude-desktop', 'Claude app', { state: 'off' }), H('codex', 'Codex', { failed: true }), H('claude-code', 'Claude Code (terminal)', { entry: 'app-only', state: 'off' }), H('opencode', 'OpenCode', { lost: true, state: 'needs-you' }), H('antigravity', 'Antigravity', { removed: true, state: 'off' })];
  ok(line(model(none, off), 0) === 'On this computer None yet', 'none connected: "None yet" (failed, lost, removed, app-only and only-installed ones are not connected)', line(model(none, off), 0));
  ok(line(model([all[0]], off), 0) === 'On this computer Claude app', 'one: its name');
  ok(/^On this computer \S.* and 2 more$/.test(line(model(all, off), 0)), 'four: two names "and 2 more"; an older skill or an entry not found is still connected', line(model(all, off), 0));
  const phone = [[off, 'Not set up', 'off'], [{ setUp: true }, 'Connected', 'ready'], [{ setUp: true, updateAvailable: true }, 'Update available', 'needs-you']];
  for (const [f, word, mark] of phone) {
    const m = model(all, f);
    const h = F.sidebarFootRowsHtml(m).split('id="dm-phone-door"')[1];
    ok(line(m, 1) === 'On your phone and the web Claude & ChatGPT · ' + word && h.includes('kit-mk-' + mark) && m.agents.find((l) => l.key === 'phone').word === word, 'phone and web: "' + word + '", the tree\'s own word and mark', line(m, 1));
  }
  const m0 = model(none.slice(0, 1), off);
  ok(!/kit-mk-needs-you/.test(F.sidebarFootRowsHtml(m0)) && !m0.items.some((i) => i.key === 'phone'), 'nothing set up is never amber here, and the phone row is never counted');
  const before = F.setYourBrainSidebarFoot({ render: (ctx) => '<button type="button" class="x" data-test-foot>' + (ctx.tag || '') + '</button>', bind: (e, ctx) => { ctx.bound = true; } });
  ok(/data-test-foot/.test(F.yourBrainSidebarFootHtml({ tag: 'T' })) && /data-test-foot>T</.test(F.yourBrainSidebarFootHtml({ tag: 'T' })) && !F.isDefaultSidebarFoot(), 'an installed foot draws instead, given the context');
  const ctx = {};
  F.bindYourBrainSidebarFoot({ querySelector: () => ({}) }, ctx);
  ok(ctx.bound === true, '…and binds');
  F.setYourBrainSidebarFoot({ render: () => { throw new Error('boom'); }, bind() {} });
  ok(/Use your brain in AI apps/.test(F.yourBrainSidebarFootHtml({})), 'a foot whose render throws never takes the sidebar down: the default is drawn');
  let threw = false;
  try { F.setYourBrainSidebarFoot({ render: 'x' }); } catch { threw = true; }
  ok(threw, 'a malformed foot is refused');
  F.setYourBrainSidebarFoot(null);
  ok(F.isDefaultSidebarFoot() && before !== null, 'null restores the default (the previous foot is returned)');
  const side = extract(DOM, 'renderSidebar');
  ok(/yourBrainSidebarFootHtml\(sidebarFootCtx\(\)\)/.test(side) && /bindSidebarFoot\(\)/.test(side), 'the domains sidebar draws and binds its foot through the hook');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 the read-only payload: sourcesIn, source, and sources added');
// ═══════════════════════════════════════════════════════════════════════════
{
  const { wikiPageStats, ingestActivity, countIngestDays, __clearWikiReadCache } = await import('../src/brain/wiki-read.js');
  const D = join(TMP, 'domains', 'acme');
  for (const f of ['wiki/entities', 'wiki/concepts', 'wiki/summaries']) mkdirSync(join(D, f), { recursive: true });
  writeFileSync(join(D, 'CLAUDE.md'), '# Acme\n');
  writeFileSync(join(D, 'wiki/entities/ada.md'), '# Ada\n[[algorithm]]\n');
  writeFileSync(join(D, 'wiki/concepts/algorithm.md'), '# Algorithm\n[[ada]]\n');
  writeFileSync(join(D, 'wiki/summaries/one.md'), '---\nsource: "turing-1936.pdf"\n---\n# One\n[[ada]] [[algorithm]]\n');
  writeFileSync(join(D, 'wiki/summaries/two.md'), '---\nsource: notes\u0007.md\n---\n# Two\n[[ada]]\n');
  writeFileSync(join(D, 'wiki/summaries/three.md'), '# Three, no source recorded\n[[ada]]\n');
  __clearWikiReadCache('acme');
  const st = await wikiPageStats('acme');
  const ada = st.get('entities/ada.md');
  ok(ada && ada.linksIn === 4 && ada.sourcesIn === 3, 'sourcesIn counts the SUMMARIES that link to a page (3 of its 4 links in)', JSON.stringify(ada));
  ok(st.get('concepts/algorithm.md').sourcesIn === 1, '…per page');
  ok(st.get('summaries/one.md').source === 'turing-1936.pdf', 'a summary carries its declared original file (`source:` frontmatter, quotes stripped)');
  ok(st.get('summaries/two.md').source === 'notes .md', '…narrowed: a control character becomes a space', JSON.stringify(st.get('summaries/two.md').source));
  ok(!('source' in st.get('summaries/three.md')) && !('source' in ada), 'no declared source → no field (never a made-up one); entities never carry one');
  const log = '# Ingest Log — acme\n\n## [' + day(1) + '] ingest | One\nx\n## [' + day(1) + '] ingest | Two\n## [' + day(3) + '] compile | A chat\n## [' + day(3) + '] repair | x\n[' + day(3) + '] Shared Brain pull from lab\n## [' + day(200) + '] ingest | Old\n';
  writeFileSync(join(D, 'wiki/log.md'), log);
  const counted = countIngestDays(log);
  ok(counted.get(day(1)) === 2 && !counted.has(day(3)) && counted.get(day(200)) === 1, 'only `## [date] ingest` headings count as sources added (not compile, repair or a pull)');
  const act = await ingestActivity('acme', { now: NOW });
  ok(act.days === 84 && JSON.stringify(act.ingestDays) === JSON.stringify([{ date: day(1), n: 2 }]), 'ingestActivity: the last 84 days, oldest first, per local day', JSON.stringify(act));
  const none = await ingestActivity('no-such-domain', { now: NOW });
  ok(Array.isArray(none.ingestDays) && none.ingestDays.length === 0, 'no log.md: an empty record, never an error');
  // The route: opt-in, byte-identical without the flag.
  const { default: wikiRouter } = await import('../src/routes/wiki.js');
  const { default: express } = await import('express');
  const app = express(); app.use('/api/wiki', wikiRouter);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/wiki/acme/list';
  try {
    const plain = await (await fetch(base)).json();
    ok(!('activity' in plain) && plain.entries.every((e) => !('sourcesIn' in e)), 'without the flags the list is as before (no activity, no figures)');
    const full = await (await fetch(base + '?include=memory,stats,activity')).json();
    ok(full.activity && Array.isArray(full.activity.ingestDays) && full.activity.ingestDays[0].n === 2, '`include=activity` adds the sources-added record');
    const one = full.entries.find((e) => e.path === 'summaries/one.md');
    ok(one && one.source === 'turing-1936.pdf' && typeof one.sourcesIn === 'number' && typeof one.linksIn === 'number', '`include=stats` carries sourcesIn and a Source\'s file, in the ONE read the page makes');
  } finally {
    server.close();
  }
}

// Fix round A (audit minor 6): ONE GET /api/domains/stats per arrival — the
// domain page and its hosted Add panel share a read that starts within
// SHARE_MS, each with its own copy; a failure is never shared.
{
  const DS = await import('../src/public/next/shared/domain-stats.js');
  DS.__resetDomainStats();
  let calls = 0;
  const loader = () => { calls++; return Promise.resolve({ domains: [{ slug: 'a' }] }); };
  const t0 = 1_000_000;
  const [a, b] = await Promise.all([DS.readDomainStats(loader, t0), DS.readDomainStats(loader, t0 + 200)]);
  ok(calls === 1, 'two reads 200 ms apart: ONE request (got ' + calls + ')');
  ok(a !== b && JSON.stringify(a) === JSON.stringify(b), '…each caller gets its own copy of the same answer');
  a.domains[0].slug = 'changed';
  ok(b.domains[0].slug === 'a', '…so one caller cannot change what the other reads');
  await DS.readDomainStats(loader, t0 + 300);
  ok(calls === 2, 'a read after the first ANSWERED asks again, even within SHARE_MS (a read after a rename never gets the old answer)');
  DS.__resetDomainStats();
  let failed = 0;
  const bad = () => { failed++; return Promise.reject(new Error('offline')); };
  await DS.readDomainStats(bad, t0).catch(() => {});
  await new Promise((r) => setTimeout(r, 0));
  await DS.readDomainStats(loader, t0 + 10);
  ok(failed === 1 && calls === 3, 'a failed read is never shared: the next caller asks again');
  DS.__resetDomainStats();
}

rmSync(TMP, { recursive: true, force: true });
console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('FAIL'); process.exit(1); }
