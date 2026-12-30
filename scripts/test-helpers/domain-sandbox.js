// scripts/test-helpers/domain-sandbox.js — the Domain page's REAL renderMain
// in plain Node (moved verbatim out of scripts/test-domain-behaviour.js in
// v4.17.0, package P2, so G1 — scripts/test-one-control-per-action.js — can
// render the same page). The real functions views/domains.js composes the
// page from are lifted by brace-match; the kit, model and page are the real
// modules; only I/O and the shell are stood in for.
import './format-globals.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml } from './pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOM = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
const M = await import('../../src/public/next/views/domain/model.js');
const P = await import('../../src/public/next/views/domain/page.js');
const { notice } = await import('../../src/public/next/shared/notice.js');
// shared/listbox.js imports app.js (the shell, which needs a browser); the
// trigger it draws is stood in for — the menu's OPTIONS are asserted from the
// real domainMenuCfg, never from markup.
const renderListboxHtml = (cfg) => '<span class="lb"><button type="button" class="lb-btn" id="' + cfg.id + '" data-lb-trigger="' + cfg.id + '">' + cfg.triggerText + '</button></span>';
const { sortRows, nextSort } = await import('../../src/public/next/shared/table.js');
const { fmtSize } = await import('../../src/public/next/shared/format.js');

function extract(source, name) {
  const marker = new RegExp(`(?:^|\\n)(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(source);
  if (!m) throw new Error(`extract: "${name}" not found`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = source.indexOf('(', start); let pd = 0;
  for (; p < source.length; p++) { if (source[p] === '(') pd++; else if (source[p] === ')') { pd--; if (pd === 0) { p++; break; } } }
  let i = source.indexOf('{', p); let d = 0;
  for (; i < source.length; i++) { if (source[i] === '{') d++; else if (source[i] === '}') { d--; if (d === 0) { i++; break; } } }
  const out = source.slice(start, i);
  if (out.includes('\n') && !/\n\}$/.test(out)) throw new Error(`extract: "${name}" desynced`);
  return out;
}
function extractConst(source, name) {
  const m = new RegExp(`(?:^|\\n)const ${name} = [^\\n]*;`).exec(source);
  if (!m) throw new Error(`extractConst: "${name}" not found`);
  return m[0].trim();
}
// ═══════════════════════════════════════════════════════════════════════════
// The renderMain sandbox (§B–§F): the REAL renderMain and the real functions
// it composes the page from; the kit, model and page are the real modules.
// ═══════════════════════════════════════════════════════════════════════════
const LIFT = [
  'renderMain', 'readDomainTab', 'rememberDomainTab', 'healthCountFor', 'domainInShared', 'domainPageItems', 'domainTabFor',
  'domainMenuCfg', 'domainHeaderHtml', 'pagesRowsNow', 'otherCountNow', 'columnsCfg', 'pagesPanelHtml', 'ensureBrowseStats',
  'activeFiles', 'loadFiles', 'ensureFilesShown', 'domainFilesModel', 'openFileRow', 'projectsPanelHtml',
  'focusId', 'switchDomainTab', 'openDomainTab', 'onDomainMenu', 'currentItemsForFocus', 'activeBrowse', 'activeProjects',
  'domainIsEmpty', 'domainDetailNow', 'goesToBrains', 'goesFromBrain', 'loadSharedList', 'openDomainDetail', 'closeDomainDetail',
  'onGoesTo', 'tabLabelFor', 'projectCount',
  'browseWindow', 'renderBanner', 'renderLifecycleCard', 'pluralize',
  'readPagesView', 'pagesAsTable', 'onColumnsPick', 'reopenColumns', 'focusOffBody', 'refreshDomainFigures', 'retryFiles', 'sharedBrainOfDomain',
];
const sandboxSrc = `
  let state = {};
  const calls = { setMain: [], fetch: [], renders: [], reader: [], focus: [], lifecycle: [], projectLc: [], loads: [], timers: [], nav: [], sbFlow: [] };
  let fetchAnswer = async () => ({});
  const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = () => '';
  const errorDetailHtml = () => '';
  const DOMAIN_TEMPLATES = [];
  let myMountToken = 1;
  let mountLive = true;
  function isCurrentMount() { return mountLive; }
  function isCurrentReader() { return true; }
  let colsListbox = null;
  // Recorded and really scheduled (flush() runs them).
  const setTimeout = (fn, ms) => { calls.timers.push(ms); return globalThis.setTimeout(fn, ms); };
  function statsRowChanged() { return false; }
  function seedHealthSummaries() {}
  function rescan() {}
  function setMain(html) { calls.setMain.push(html); }
  function render(token, mode) { calls.renders.push(mode || 'press'); renderMain(token); }
  function domainsHeader() { return ''; }
  const loadGate = null;
  function gatedLoader() { return ''; }
  function renderKnowledgeNotice() { return ''; }
  function renderLookedInLine() { return ''; }
  function knowledgeFolderBtn() { return ''; }
  function emptyCard() { return ''; }
  function thisMachine() { return 'Mac'; }
  // Wiki health is hosted unchanged and has its own suites; here it is its
  // section with the outcome the page banner must never hide.
  function renderHealthPanel() { return '<section class="dm-section dm-health"><h2>Wiki health</h2>' + (state.__healthHtml || '') + '</section>'; }
  const reviewDesk = { isOpen: () => false };
  function identitySlotClass(n) { return 'cur-sb-dot-' + n; }
  function explainerMark(id) { return { btn: '<button type="button" class="xp" id="' + id + '-btn">ⓘ</button>', panel: '' }; }
  function explainerHtml() { return ''; }
  function explainerLabel() { return ''; }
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
  function openLifecycle(mode) { calls.lifecycle.push(mode); }
  function openDeleteDomain() { calls.lifecycle.push('delete'); }
  // v4.17.0 (owner A8): New project is a door into Setup's New project flow.
  function openSetupAt(t) { calls.nav.push('setup:' + JSON.stringify(t)); }
  function reportAsyncActionFailure(e) { throw e; }
  function plainError(e) { return e && e.message ? e.message : String(e); }
  function renderMarkdown(t) { return '<div class="md">' + escapeHtml(t) + '</div>'; }
  function renderStatus(o) { return '<div class="tx-status tx-status-' + o.state + '">' + escapeHtml(o.title) + ' ' + escapeHtml(o.detail || '') + '</div>'; }
  // The "Goes to" line's list (GET /api/sharedbrain/list) answers on its own,
  // so a test's held promise is never this read's.
  let sbAnswer = async () => ({ connections: [] });
  async function fetchJSON(url) { calls.fetch.push(url); return String(url).endsWith('/api/sharedbrain/list') ? sbAnswer(url) : fetchAnswer(url); }
  function openReader(o) { calls.reader.push(o); return calls.reader.length; }
  function loadBrowse(slug) { calls.loads.push('browse:' + slug); return Promise.resolve(); }
  const localStorage = { _v: {}, getItem(k) { return this._v[k] === undefined ? null : this._v[k]; }, setItem(k, v) { this._v[k] = String(v); } };
  const defaultDocument = { activeElement: null, body: {}, getElementById: (id) => ({ id, addEventListener() {}, contains: () => false, focus() { calls.focus.push(id); document.activeElement = this; } }), querySelector: () => null, querySelectorAll: () => [] };
  let document = defaultDocument;
  ${extractConst(DOM, 'MIRROR_PROJECTS_NOTE')}
  ${extractConst(DOM, 'READONLY_SERVER_PROJECTS_NOTE')}
  ${extractConst(DOM, 'MIRROR_WARNING')}
  ${extractConst(DOM, 'BROWSE_RENDER_CAP')}
  ${extractConst(DOM, 'DOMAIN_TAB_KEY')}
  ${extractConst(DOM, 'PAGES_VIEW_KEY')}
  ${LIFT.map((n) => extract(DOM, n)).join('\n')}
  return {
    renderMain, switchDomainTab, onDomainMenu, domainMenuCfg, domainPageItems, ensureBrowseStats, openFileRow, pagesAsTable, localStorage,
    loadFiles, calls, onColumnsPick, reopenColumns, focusOffBody, refreshDomainFigures, retryFiles,
    openDomainDetail, closeDomainDetail, onGoesTo, loadSharedList, domainTabFor,
    setMount: (v) => { mountLive = v; }, setCols: (c) => { colsListbox = c; },
    setDoc: (d) => { document = d || defaultDocument; },
    setState: (s) => { state = s; }, getState: () => state, 
    // Pages as rows or as a table: the choice kept on this computer
    setTable: (v) => { localStorage.setItem(PAGES_VIEW_KEY, v ? 'table' : 'rows'); delete state.pagesView; },
    setFetch: (fn) => { fetchAnswer = fn; },
    setSbList: (fn) => { sbAnswer = fn; },
    reset: () => { for (const k of Object.keys(calls)) calls[k].length = 0; mountLive = true; colsListbox = null; document = defaultDocument; },
  };
`;
export const sb = new Function(
  'DOMAIN_TABS_ID', 'DOMAIN_TAB_IDS', 'DETAIL_IDS', 'domainTabItems', 'resolveDomainTab', 'domainStateLine', 'healthMark', 'goesToModel',
  'filterPages', 'filterProjectFiles', 'pageRowModel', 'sortPagesForList', 'tablePageRow', 'tableProjectFileRow', 'showingLine', 'fileRows',
  'projectRowModel', 'totalBytes', 'PAGE_COLUMNS', 'FILE_COLUMNS', 'otherFilesLine', 'kindCounts', 'holdsParts', 'weekBuckets', 'sourcesLine',
  'renderDomainHeader', 'domainMenuOptions', 'pagesPanel', 'projectsPanel', 'asPanel', 'panelAttrs', 'detailAttrs', 'detailBackRow', 'tabLede',
  'notice', 'renderListboxHtml', 'sortRows', 'nextSort', 'fmtCount', 'fmtSize', 'newProjectTarget',
  sandboxSrc,
)(
  M.DOMAIN_TABS_ID, M.DOMAIN_TAB_IDS, M.DETAIL_IDS, M.domainTabItems, M.resolveDomainTab, M.domainStateLine, M.healthMark, M.goesToModel,
  M.filterPages, M.filterProjectFiles, M.pageRowModel, M.sortPagesForList, M.tablePageRow, M.tableProjectFileRow, M.showingLine, M.fileRows,
  M.projectRowModel, M.totalBytes, M.PAGE_COLUMNS, M.FILE_COLUMNS, M.otherFilesLine, M.kindCounts, M.holdsParts, M.weekBuckets, M.sourcesLine,
  P.renderDomainHeader, P.domainMenuOptions, P.pagesPanel, P.projectsPanel, P.asPanel, P.panelAttrs, P.detailAttrs, P.detailBackRow, P.lede,
  notice, renderListboxHtml, sortRows, nextSort, globalThis.fmtCount, fmtSize, P.newProjectTarget,
);

export const ENTRIES = [
  { path: 'entities/ada.md', slug: 'ada', folder: 'entities', title: 'Ada Lovelace' },
  { path: 'concepts/algorithm.md', slug: 'algorithm', folder: 'concepts', title: 'Algorithm' },
];
export function world(over) {
  const slug = (over && over.slug) || 'early-computing';
  const readonly = !!(over && over.readonly);
  return {
    loaded: true, loadError: null, activeSlug: slug,
    domains: [{ slug, displayName: readonly ? 'Shared Group' : 'Early Computing', identitySlot: 1, pageCount: 5, lastIngestDate: '2026-11-20',
      pageCounts: { entities: 1, concepts: 1, summaries: 1, other: (over && over.other) || 0 } }],
    readonlySet: new Set(readonly ? [slug] : []),
    healthSummary: { [slug]: { count: 2, stale: false } },
    browse: { slug, loading: false, error: null, filter: '', folder: 'all', lens: 'wiki', truncated: false, entries: ENTRIES, memory: [] },
    projects: { slug, loading: false, error: null, rows: (over && over.projects) || [], canWrite: over && over.canWrite === false ? false : !readonly, readonly },
    files: null,
    banner: null, lifecycle: null, lifecycleOutcome: null, openedTabs: {}, tab: null,
    ...(over && over.state),
  };
}
/** v4.21.1 (P13): the first screen of a computer with no domain, the real renderMain and startWaysHtml with the real kit. */
const { row: kitRow } = await import('../../src/public/next/shared/row.js');
const { button: kitButton } = await import('../../src/public/next/shared/button.js');
const { setupDoor } = await import('../../src/public/next/views/projects/doors.js');
export function firstScreenHtml(kbBusy = false) {
  return new Function('kitRow', 'kitButton', 'setupDoor', 'escapeHtml', `
    const state = { loaded: true, loadError: null, domains: [], kbBusy: ${!!kbBusy}, kb: { domainsPath: '/demo/domains' }, banner: null, lifecycleOutcome: null };
    let out = ''; let bound = 0;
    const isCurrentMount = () => true; const domainsHeader = () => ''; const renderKnowledgeNotice = () => ''; const renderLifecycleCard = () => '';
    const setMain = (h) => { out = h; }; const bindKnowledgeListeners = () => {}; const bindLifecycleListeners = () => {}; const bindSidebarButtons = () => { bound++; };
    const emptyCard = (o) => '<div class="empty-card"><div class="empty-title">' + escapeHtml(o.title) + '</div>' + o.body + (o.actionHtml || '') + '</div>';
    ${['renderMain', 'startWaysHtml', 'knowledgeFolderBtn', 'renderLookedInLine'].map((n) => extract(DOM, n)).join('\n')}
    renderMain(1); return { html: out, bound };
  `)(kitRow, kitButton, setupDoor, (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
}
/** The panels ON SCREEN (header, notices, the shown tab) of one paint. */
export function shownHtml(html) {
  const root = parseHtml(html);
  const keep = root.children.filter((n) => n.tag === '#text' || !(n.attrs && 'hidden' in n.attrs));
  const ser = (n) => n.tag === '#text' ? n.text
    : '<' + n.tag + Object.entries(n.attrs).map(([k, v]) => ' ' + k + '="' + String(v).replace(/"/g, '&quot;') + '"').join('') + '>' + n.children.map(ser).join('') + '</' + n.tag + '>';
  return keep.map(ser).join('');
}
/** Render every tab, Pages as a table or as rows; returns { tabId: shown html }. */
export function renderTabs(w, table) {
  sb.setTable(table);
  const out = {};
  sb.setState(world(w));
  const st = sb.getState();
  const items = sb.domainPageItems(st.domains[0], st.readonlySet.has(st.activeSlug));
  for (const t of items) {
    sb.setState(world(w));
    sb.getState().tab = t.id;
    sb.reset();
    sb.renderMain(1);
    const html = sb.calls.setMain[sb.calls.setMain.length - 1] || '';
    out[t.id] = shownHtml(html);
  }
  // The DETAIL panel ("Your brain", B-3): shown when opened. (The Shared
  // Brain detail retired at the integration, 2026-12-02: Team's brain.)
  for (const id of ['projects']) {
    sb.setState(world(w));
    sb.getState().tab = 'pages';
    sb.getState().detail = { slug: sb.getState().activeSlug, id };
    sb.reset();
    sb.renderMain(1);
    out['detail:' + id] = shownHtml(sb.calls.setMain[sb.calls.setMain.length - 1] || '');
  }
  return out;
}
