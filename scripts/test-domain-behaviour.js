#!/usr/bin/env node
/**
 * test-domain-behaviour.js — OFFLINE. The Domain page's BEHAVIOUR, driven
 * through the REAL code of views/domains.js and views/ingest.js (v4.4.0 fix
 * round, after the candidate audit AUDIT-v4.4.0-candidate.md).
 *
 * The audit found two gaps scripts/test-domain-page.js cannot close, because
 * that suite renders views/domain/{model,page}.js and never the page itself:
 *
 *   M2  never-hide over what renderMain draws ITSELF — the mirror notice, the
 *       page banner (every outcome, Health's too), the lifecycle outcome and
 *       refusal, the "other files" line, the mirror's projects note. §B renders
 *       the REAL renderMain, tab by tab, in BOTH modes, over fixtures that
 *       carry each, and runs pageParityFaults over the shown panels only
 *       (a hidden panel is not on screen), plus a both-modes word check.
 *   M3  behaviour with no offline pin: the Files list loading when its tab is
 *       pressed, shown at a cold boot, or shown by the Pro switch (§C); the
 *       Pro switch repainting (§C); "New project…" in Simple's "···" (§D);
 *       stats that land being painted (§E); the Files reader escaping (§F);
 *       restoreDomainFocus and the deferred-paint retry (§G); the typical run
 *       line, its 20 KB request against its words, Simple's plain words and
 *       Pro's tokens (§A).
 *
 * EVERYTHING HERE RUNS REAL SOURCE: functions are cut out of the shipped files
 * by brace-matching (this repo's house technique) and executed with
 * `new Function` against injected collaborators. Only I/O and the hosted
 * panels' insides are stubbed; the kit, the model and the page come from their
 * real modules. Every guard is proven by mutation (the fix-round report).
 *
 * NOT ENFORCED HERE: the browser. scripts/e2e-domain.mjs is the other half
 * (LIVE_LOCAL): the cold-boot Files list, focus after a rename, 375 px.
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOM = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
const ING = readFileSync(join(ROOT, 'src/public/next/views/ingest.js'), 'utf8');

const M = await import('../src/public/next/views/domain/model.js');
const P = await import('../src/public/next/views/domain/page.js');
const { notice } = await import('../src/public/next/shared/notice.js');
// shared/listbox.js imports app.js (the shell, which needs a browser); the
// trigger it draws is stood in for — the menu's OPTIONS are asserted from the
// real domainMenuCfg, never from markup.
const renderListboxHtml = (cfg) => '<span class="lb"><button type="button" class="lb-btn" id="' + cfg.id + '" data-lb-trigger="' + cfg.id + '">' + cfg.triggerText + '</button></span>';
const { sortRows, nextSort } = await import('../src/public/next/shared/table.js');
const { renderRunsOn } = await import('../src/public/next/shared/ai-run.js');
const { formatUsdHonest } = await import('../src/public/next/shared/format-usd.js');
const { fmtSize } = await import('../src/public/next/shared/format.js');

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
section('§A Add: the typical run line (REVIEW-screen-v440 item 1; audit M3)');
// ═══════════════════════════════════════════════════════════════════════════
{
  const build = new Function('renderRunsOn', 'formatUsdHonest', 'fmtSize', 'fetchImpl', `
    let pro = false;
    const isPro = () => pro;
    let state = {};
    let hostCtx = { domain: 'early-computing' };
    const QUEUE_API = '/api/ingest-queue';
    const fetch = fetchImpl;
    const renders = [];
    function render(t) { renders.push(t); }
    function isCurrentMount() { return true; }
    function ensureAiRunDoors() {}
    const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const icon = () => '';
    const renderListboxHtml = () => '<div data-stub="listbox"></div>';
    const domainListboxCfg = () => ({});
    const renderDropZoneHtml = () => '<div data-stub="dropzone"></div>';
    const renderSelectedFileHtml = () => '';
    const verbatimPointerHtml = () => '';
    const renderStatus = (o) => '<div>' + o.title + '</div>';
    const isRemoteIngestRunning = () => false;
    const isDomainWriteBusy = () => false;
    const getDomainWriteLabel = () => 'ingest';
    const renderProgress = () => '', renderRemoteProgress = () => '', renderRemoteOutcome = () => '',
      renderDuplicate = () => '', renderIngestFailure = () => '', renderResult = () => '';
    ${extractConst(ING, 'TYPICAL_ARTICLE_BYTES')}
    ${extract(ING, 'typicalRunLineHtml')}
    ${extract(ING, 'typicalCostWords')}
    ${extract(ING, 'refreshTypicalEstimate')}
    ${extract(ING, 'renderConfirmGrid')}
    ${extract(ING, 'renderIngestForm')}
    return {
      setPro: (v) => { pro = v; }, setState: (s) => { state = s; }, getState: () => state,
      setHost: (h) => { hostCtx = h; }, renders,
      refreshTypicalEstimate, renderIngestForm, typicalRunLineHtml, TYPICAL_ARTICLE_BYTES,
    };
  `);
  const sent = [];
  const runsOn = { model: 'gemini-flash-lite', modelLabel: 'Flash Lite 3.5', inputTokensLow: 52000, inputTokensHigh: 52000, outputTokensLow: 8000, outputTokensHigh: 8000, usdLow: 0.04, usdHigh: 0.07 };
  const fetchImpl = async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return { ok: true, json: async () => ({ runsOn }) }; };
  const ing = build(renderRunsOn, formatUsdHonest, fmtSize, fetchImpl);
  ing.setState({ domain: 'early-computing', domains: [{ slug: 'early-computing' }], submitting: false, file: null });
  await ing.refreshTypicalEstimate(1);
  ok(sent.length === 1 && /\/estimate$/.test(sent[0].url), 'the free estimate route is asked once');
  const askedBytes = sent[0] && sent[0].body.files[0].size;
  ok(askedBytes === 20 * 1024, 'it asks about a 20 KB text (TYPICAL_ARTICLE_BYTES), M3 mutation 17', askedBytes);

  ing.setPro(false);
  const simple = ing.renderIngestForm();
  const sw = words(simple);
  ok(/id="ing-typical-runline"/.test(simple), 'hosted with no file: the run line is drawn before the drop (M3 mutation 25)');
  ok(/Runs on Flash Lite 3\.5 · about \$0\.04–\$0\.07 for a typical article/.test(sw), 'Simple: "Runs on <model> · about $x–$y for a typical article"', sw);
  ok(!/token/i.test(sw), 'Simple never says "tokens" (a Pro word)', sw);
  ok(!/ai-run-fig/.test(simple.slice(simple.indexOf('ing-typical-runline'))), 'Simple: the cost is in the body font, not the monospace figure');
  ing.setPro(true);
  const pro = ing.renderIngestForm();
  const pw = words(pro);
  ok(/≈60k tokens/.test(pw) && /\$0\.04–\$0\.07/.test(pw), 'Pro: the tokens and the same cost', pw);
  const sizeWord = /typical article \(([^)]+) of text\)/.exec(pw);
  ok(sizeWord && sizeWord[1] === fmtSize(askedBytes), 'Pro: the size the words name is the size the request sent (' + (sizeWord && sizeWord[1]) + ')', pw);
  const money = (t) => (/\$0\.04–\$0\.07/.exec(t) || [])[0];
  ok(money(sw) && money(sw) === money(pw), 'the cost FIGURE is the same in both modes (never-hide)');
  ok(/class="ing-act-row"/.test(simple) && simple.indexOf('ing-submit-btn') < simple.indexOf('ing-typical-runline')
    && simple.indexOf('ing-typical-runline') < simple.indexOf('</div>', simple.indexOf('ing-typical-runline') + 1) + 7,
    'hosted: the button and the line that prices it are one block (REVIEW item 3)');
  ok(/class="ing-label ing-label-quiet" for="ing-file-input">File</.test(simple), 'hosted: the "File" label stays for a screen reader and takes no line (REVIEW item 3)');
  ing.setHost(null);
  ing.setPro(false);
  const standalone = ing.renderIngestForm();
  ok(!/ing-typical-runline/.test(standalone) && !/ing-act-row/.test(standalone) && /class="ing-label" for/.test(standalone),
    'standalone Add a source is unchanged: no typical line, no act row, the label shown');
  ing.setHost({ domain: 'early-computing' });
  ing.setState({ ...ing.getState(), file: { name: 'a.md' }, singleRunLineHtml: '<p class="ai-run" id="ing-single-runline">x</p>' });
  ok(!/ing-typical-runline/.test(ing.renderIngestForm()) && /ing-single-runline/.test(ing.renderIngestForm()), 'a chosen file shows its own line instead');
}

// ═══════════════════════════════════════════════════════════════════════════
// The renderMain sandbox (§B–§F): the REAL renderMain and the real functions
// it composes the page from; the kit, model and page are the real modules.
// ═══════════════════════════════════════════════════════════════════════════
const LIFT = [
  'renderMain', 'readDomainTab', 'rememberDomainTab', 'healthCountFor', 'domainInShared', 'domainPageItems', 'domainTabFor',
  'domainMenuCfg', 'domainHeaderHtml', 'pagesRowsNow', 'otherCountNow', 'columnsCfg', 'pagesPanelHtml', 'ensureBrowseStats',
  'activeFiles', 'loadFiles', 'ensureFilesShown', 'domainFilesModel', 'openFileRow', 'projectManageHtml', 'projectsPanelHtml',
  'focusId', 'switchDomainTab', 'openDomainTab', 'onDomainMenu', 'currentItemsForFocus', 'activeBrowse', 'activeProjects',
  'domainIsEmpty', 'domainDetailNow', 'goesToBrains', 'goesFromBrain', 'loadSharedList', 'openDomainDetail', 'closeDomainDetail',
  'onGoesTo', 'tabLabelFor', 'projectCount',
  'browseWindow', 'renderBanner', 'renderCopyOutcome', 'renderLifecycleCard', 'deleteConfirmMatches', 'pluralize',
  'onDomainProChange', 'changeRecordsWanted', 'onColumnsPick', 'reopenColumns', 'focusOffBody', 'refreshDomainFigures', 'retryFiles', 'sharedBrainOfDomain',
];
const sandboxSrc = `
  let state = {};
  let pro = false;
  const isPro = () => pro;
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
  function render(GitHub token, mode) { calls.renders.push(mode || 'press'); renderMain(GitHub token); }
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
  function renderProjectLifecycleCard() { return state.__projectCard || ''; }
  function identitySlotClass(n) { return 'cur-sb-dot-' + n; }
  function explainerMark(id) { return { btn: '<button type="button" class="xp" id="' + id + '-btn">ⓘ</button>', panel: '' }; }
  function explainerHtml() { return ''; }
  function explainerLabel() { return ''; }
  function wireDomainPage() {}
  function goToChatScoped() {}
  const shell = { navigate(v) { calls.nav.push(v); } };
  function requestProject(slug, name) { calls.nav.push('request:' + slug + '/' + name); }
  function bindLifecycleListeners() {}
  function bindProjectListeners() {}
  function bindKnowledgeListeners() {}
  function bindHealthListeners() {}
  function closeAllListboxes() {}
  function openSharedBrainFlow(kind, o) { calls.sbFlow.push(kind + ':' + (o && o.domain)); }
  function goToTeamBrain(id, o) { calls.nav.push('team:' + (id || '') + (o ? ':' + JSON.stringify(o) : '')); }
  function openLifecycle(mode) { calls.lifecycle.push(mode); }
  function openProjectLifecycle(mode) { calls.projectLc.push(mode); }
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
  ${LIFT.map((n) => extract(DOM, n)).join('\n')}
  return {
    renderMain, switchDomainTab, onDomainMenu, domainMenuCfg, domainPageItems, ensureBrowseStats, openFileRow, onDomainProChange,
    loadFiles, calls, onColumnsPick, reopenColumns, focusOffBody, refreshDomainFigures, retryFiles,
    openDomainDetail, closeDomainDetail, onGoesTo, loadSharedList, domainTabFor,
    setMount: (v) => { mountLive = v; }, setCols: (c) => { colsListbox = c; },
    setDoc: (d) => { document = d || defaultDocument; },
    setState: (s) => { state = s; }, getState: () => state, setPro: (v) => { pro = v; },
    setFetch: (fn) => { fetchAnswer = fn; },
    setSbList: (fn) => { sbAnswer = fn; },
    reset: () => { for (const k of Object.keys(calls)) calls[k].length = 0; mountLive = true; colsListbox = null; document = defaultDocument; },
  };
`;
const sb = new Function(
  'DOMAIN_TABS_ID', 'DOMAIN_TAB_IDS', 'DETAIL_IDS', 'domainTabItems', 'resolveDomainTab', 'domainStateLine', 'healthMark', 'goesToModel',
  'filterPages', 'filterProjectFiles', 'pageRowModel', 'sortPagesForList', 'proPageRow', 'proProjectFileRow', 'showingLine', 'fileRows',
  'projectRowModel', 'totalBytes', 'PAGE_COLUMNS', 'FILE_COLUMNS', 'otherFilesLine', 'kindCounts', 'holdsParts', 'weekBuckets', 'sourcesLine',
  'renderDomainHeader', 'domainMenuOptions', 'moreInProLine', 'pagesPanel', 'projectsPanel', 'asPanel', 'panelAttrs', 'detailAttrs', 'detailBackRow', 'tabLede',
  'notice', 'renderListboxHtml', 'sortRows', 'nextSort', 'fmtCount', 'fmtSize',
  sandboxSrc,
)(
  M.DOMAIN_TABS_ID, M.DOMAIN_TAB_IDS, M.DETAIL_IDS, M.domainTabItems, M.resolveDomainTab, M.domainStateLine, M.healthMark, M.goesToModel,
  M.filterPages, M.filterProjectFiles, M.pageRowModel, M.sortPagesForList, M.proPageRow, M.proProjectFileRow, M.showingLine, M.fileRows,
  M.projectRowModel, M.totalBytes, M.PAGE_COLUMNS, M.FILE_COLUMNS, M.otherFilesLine, M.kindCounts, M.holdsParts, M.weekBuckets, M.sourcesLine,
  P.renderDomainHeader, P.domainMenuOptions, P.moreInProLine, P.pagesPanel, P.projectsPanel, P.asPanel, P.panelAttrs, P.detailAttrs, P.detailBackRow, P.lede,
  notice, renderListboxHtml, sortRows, nextSort, globalThis.fmtCount, fmtSize,
);

const ENTRIES = [
  { path: 'entities/ada.md', slug: 'ada', folder: 'entities', title: 'Ada Lovelace' },
  { path: 'concepts/algorithm.md', slug: 'algorithm', folder: 'concepts', title: 'Algorithm' },
];
function world(over) {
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
/** The panels ON SCREEN (header, notices, the shown tab) of one paint. */
function shownHtml(html) {
  const root = parseHtml(html);
  const keep = root.children.filter((n) => n.tag === '#text' || !(n.attrs && 'hidden' in n.attrs));
  const ser = (n) => n.tag === '#text' ? n.text
    : '<' + n.tag + Object.entries(n.attrs).map(([k, v]) => ' ' + k + '="' + String(v).replace(/"/g, '&quot;') + '"').join('') + '>' + n.children.map(ser).join('') + '</' + n.tag + '>';
  return keep.map(ser).join('');
}
/** Render every tab this mode draws; returns { tabId: shown html }. */
function renderTabs(w, pro) {
  sb.setPro(pro);
  const out = {};
  sb.setState(world(w));
  const st = sb.getState();
  const items = sb.domainPageItems(st.domains[0], st.readonlySet.has(st.activeSlug)).filter((t) => !t.pro || pro);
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

// ═══════════════════════════════════════════════════════════════════════════
section('§B NEVER-HIDE over the REAL renderMain, tab by tab (audit M2)');
// ═══════════════════════════════════════════════════════════════════════════
const PROJECT_ROW = { project: 'exhibit-site', hasBrief: true, writtenAt: null };
const FIXTURES = {
  'a read-only copy (with a project)': {
    w: { readonly: true, slug: 'shared-cohort', projects: [PROJECT_ROW] },
    must: ['Edits here are not kept', 'This read-only copy is read-only. Its projects cannot be created, renamed or deleted here'],
  },
  'a page banner (an outcome, Health’s included)': {
    w: { state: { banner: { tone: 'success', text: 'Repaired 3 links in 2 pages.' } } },
    must: ['Repaired 3 links in 2 pages.'],
    // The outcome names itself to the guard, so a Pro-only wrapper around it
    // is caught structurally (proGuardFaults), not only by these words.
    marked: /<div class="dm-banner dm-banner-success"[^>]*\sdata-never-pro[=>\s]/,
  },
  'a lifecycle outcome': {
    w: { state: { lifecycleOutcome: { tone: 'success', text: 'Deleted “Old Notes”. It was moved to The Curator’s trash.' } } },
    must: ['Deleted “Old Notes”. It was moved to The Curator’s trash.'],
  },
  'a lifecycle refusal': {
    w: { state: { lifecycle: { mode: 'rename', slug: 'early-computing', displayName: 'X', refusal: 'A domain with that name already exists.' } } },
    must: ['Not done — the server refused this.', 'A domain with that name already exists.'],
  },
  'the other-files line': {
    w: { other: 3 },
    must: ['3 other files in this domain are not in this list'],
  },
  'a server that cannot change projects': {
    w: { projects: [PROJECT_ROW], canWrite: false },
    must: ['This server can list projects but not change them. Update The Curator to create, rename or delete a project from here.'],
  },
};
for (const [name, fx] of Object.entries(FIXTURES)) {
  let simpleTabs; let proTabs;
  try { simpleTabs = renderTabs(fx.w, false); proTabs = renderTabs(fx.w, true); } catch (e) { ok(false, name + ': renderMain ran', e && e.stack); continue; }
  const faults = pageParityFaults({ simpleTabs, proTabs, proOnly: [] });
  ok(faults.length === 0, name + ': every protected text Pro shows is on a Simple tab', faults.join('\n'));
  const visible = (tabs) => Object.values(tabs).map((h) => words(h)).join(' ');
  if (fx.marked) ok(Object.values(simpleTabs).concat(Object.values(proTabs)).every((h) => fx.marked.test(h)), name + ': marked never-hide (data-never-pro) on every tab, in both modes (mutation N5)');
  for (const m of fx.must) {
    ok(visible(simpleTabs).includes(m) && visible(proTabs).includes(m), name + ': both modes say “' + m.slice(0, 70) + '”',
      'Simple: ' + visible(simpleTabs).includes(m) + ' · Pro: ' + visible(proTabs).includes(m));
  }
}
{
  // CONTROLS: the parity check really sees what only one mode draws.
  const s = renderTabs({}, false);
  const p = renderTabs({}, true);
  const planted = { ...p, pages: p.pages + '<div class="dm-banner dm-banner-success" data-never-pro><span>Only in Pro</span></div>' };
  ok(pageParityFaults({ simpleTabs: s, proTabs: planted, proOnly: [] }).some((f) => /Only in Pro/.test(f)), 'CONTROL: an outcome drawn only in Pro is caught');
  const hiddenOnly = shownHtml('<div>a</div><section hidden><p class="tx-status">gone</p></section>');
  ok(!/gone/.test(hiddenOnly), 'CONTROL: a hidden panel is not counted as on screen');
  ok(Object.keys(s).join() === 'add,pages,health,detail:projects' && Object.keys(p).join() === Object.keys(s).join(),
    'CONTROL: both modes draw the same three tabs and the Projects detail panel (B-1, B-3; the Shared Brain detail retired at the integration)', Object.keys(s) + ' / ' + Object.keys(p));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§C Pages › Domain files (Pro; was the Files tab, B-2) loads whenever it is shown (audit M1, M3)');
// ═══════════════════════════════════════════════════════════════════════════
const listing = { schema: [{ area: 'schema', name: 'CLAUDE.md', bytes: 10, changedAt: null }], raw: [{ area: 'raw', name: 'a.md', bytes: 5, changedAt: null }], wiki: [], other: [] };
const flush = () => new Promise((r) => setTimeout(r, 0));
/** A world with Pages shown and its Domain files chip pressed. */
function filesWorld(over) {
  const w = world(over);
  w.tab = 'pages';
  w.browse.folder = 'files';
  return w;
}
{
  // (1) Pages shown with the chip pressed: the paint reads the list once
  sb.setPro(true); sb.setState(filesWorld()); sb.reset();
  sb.setFetch(async () => listing);
  sb.switchDomainTab('pages');
  ok(sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === 1, 'Pages with Domain files pressed reads the list once (mutation 11)', sb.calls.fetch.join(', '));
  await flush();
  ok(/data-kit-table="dm-files"/.test(sb.calls.setMain[sb.calls.setMain.length - 1]), '…and the table is painted when it lands');

  // (2) a cold boot with the chip pressed: the first paint reads it
  sb.setState(filesWorld()); sb.reset();
  sb.renderMain(1);
  ok(sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === 1, 'a paint with Domain files shown and no list reads it (cold boot, M1)', sb.calls.fetch.join(', '));
  ok(/aria-busy="true">Reading the files/.test(sb.calls.setMain[0]), '…saying so while it reads');
  await flush();
  ok(/data-kit-table="dm-files"/.test(sb.calls.setMain[sb.calls.setMain.length - 1]), '…and the table lands without a press');
  const after = sb.calls.fetch.length;
  sb.renderMain(1);
  ok(sb.calls.fetch.length === after, 'a list already read is not read again by the next paint');

  // (3) Simple has no Domain files chip and never reads the list; the Pro
  // switch with the chip remembered reads it.
  sb.setPro(false); sb.setState(filesWorld()); sb.reset();
  sb.renderMain(1);
  ok(sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === 0, 'Simple never reads the Domain files list');
  sb.setPro(true); sb.setState(world({ state: { tab: 'pages' } })); sb.reset();
  sb.renderMain(1);
  ok(sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === 0, 'Pro Pages with All pressed never reads the Domain files list (only its chip does; mutation M15)');
  sb.setPro(false); sb.setState(filesWorld()); sb.reset();
  sb.renderMain(1);
  ok(!/data-kit-filter="files"/.test(sb.calls.setMain[0]) && /data-kit-filter="all" aria-pressed="true"/.test(sb.calls.setMain[0]),
    'Simple draws no Domain files chip, and lists All');
  sb.setPro(true); sb.reset();
  sb.onDomainProChange(1);
  ok(sb.calls.renders.length >= 1, 'the Pro switch repaints the page (mutation 26)', sb.calls.renders.join());
  ok(sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === 1, 'turning Pro on with Domain files remembered reads the list (M1)');
  await flush();
  ok(/data-kit-table="dm-files"/.test(sb.calls.setMain[sb.calls.setMain.length - 1]), '…and the table lands without a press');

  // (4) re-read after a write, DRIVEN: the REAL refreshDomainFigures.
  sb.setPro(true); sb.setState(filesWorld()); sb.reset();
  sb.setFetch(async () => listing);
  sb.renderMain(1); await flush();
  ok(sb.getState().files && sb.getState().files.listing && sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === 1, 'setup: the Domain files list was read once');
  sb.setFetch(async (u) => (/\/stats$/.test(u) ? { slug: 'early-computing', pageCount: 6 } : listing));
  await sb.refreshDomainFigures('early-computing', 1);
  await flush();
  ok(sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === 2, 'a write on the shown domain reads its Domain files list again (M1)', sb.calls.fetch.join(', '));
  ok(/data-kit-table="dm-files"/.test(sb.calls.setMain[sb.calls.setMain.length - 1]), '…and the fresh list is painted');
  sb.setState(world({ state: { tab: 'pages' } })); sb.reset();
  sb.getState().files = { slug: 'other-domain', loading: false, error: null, listing };
  sb.setFetch(async (u) => (/\/stats$/.test(u) ? { slug: 'early-computing', pageCount: 6 } : listing));
  await sb.refreshDomainFigures('early-computing', 1);
  ok(sb.getState().files && sb.getState().files.slug === 'other-domain', 'CONTROL: another domain\'s list is left alone');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§D the "···" menu opens the detail panels (B-3; audit M3)');
// ═══════════════════════════════════════════════════════════════════════════
{
  sb.setPro(false); sb.setState(world()); const st = sb.getState();
  const vals = sb.domainMenuCfg(st.domains[0], false, sb.domainPageItems(st.domains[0], false)).options.map((o) => o.value);
  ok(JSON.stringify(vals) === '["rename","projects","project-new","shared","join-shared","start-shared","delete"]',
    'the menu: Rename · Projects… · New project… · Shared Brain… · Join · Start · Delete (mutation 12)', vals.join());
  sb.setState(world({ readonly: true }));
  const st3 = sb.getState();
  const vals3 = sb.domainMenuCfg(st3.domains[0], true, sb.domainPageItems(st3.domains[0], true)).options.map((o) => o.value);
  ok(!vals3.includes('project-new') && !vals3.includes('join-shared') && vals3.includes('rename') && vals3.includes('delete') && vals3.includes('projects'),
    'a read-only copy: no New project, no Join; Rename, Projects… and Delete stay');
  sb.setState(world()); sb.reset();
  sb.onDomainMenu('project-new', sb.getState().domains[0]);
  ok(sb.calls.projectLc.includes('create') && sb.getState().detail && sb.getState().detail.id === 'projects',
    'New project… opens the Projects detail panel and its create form');
  const shown = shownHtml(sb.calls.setMain[sb.calls.setMain.length - 1] || '');
  ok(/data-dm-detail="projects"/.test(shown) && !/data-dm-panel="pages"/.test(shown), '…which is shown in place of the tab panels');
  sb.setState(world()); sb.reset();
  sb.onDomainMenu('join-shared', sb.getState().domains[0]);
  ok(!sb.getState().detail && !sb.calls.sbFlow.length && sb.calls.nav.join() === 'team::{"drawer":"start-join","chosen":"join","domain":"early-computing"}',
    'Join a Shared Brain… opens Team\'s brain\'s Start or join drawer on the Join door (integration, 2026-12-02)', sb.calls.nav.join());
  sb.onDomainMenu('projects', sb.getState().domains[0]);
  sb.closeDomainDetail();
  ok(sb.getState().detail === null, 'the back line closes the detail panel');
  sb.onDomainMenu('projects', sb.getState().domains[0]);
  sb.switchDomainTab('health');
  ok(sb.getState().detail === null && sb.getState().tab === 'health', 'a tab press closes a detail panel too');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§E Pro\'s table figures are painted when they land (audit M3)');
// ═══════════════════════════════════════════════════════════════════════════
{
  sb.setPro(true); sb.setState(world({ state: { tab: 'pages' } })); sb.reset();
  sb.setFetch(async () => ({ entries: [{ path: 'entities/ada.md', bytes: 745, changedAt: null, linksIn: 4, linksOut: 1 }] }));
  await sb.ensureBrowseStats(1);
  ok(sb.calls.renders.includes('idle'), 'stats that land repaint the page (a background paint; mutation 10)', sb.calls.renders.join());
  ok(sb.getState().browse.hasStats === true && sb.getState().browse.entries[0].bytes === 745, '…with the figures on the rows');
  ok(/745 bytes/.test(sb.calls.setMain[sb.calls.setMain.length - 1] || ''), '…and the size is in the painted table');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§F the Files reader escapes what it shows (audit M3)');
// ═══════════════════════════════════════════════════════════════════════════
{
  sb.setPro(true); sb.setState(world()); sb.reset();
  sb.setFetch(async () => ({ text: '<img src=x onerror=alert(1)> & <b>x</b>' }));
  await sb.openFileRow('raw:notes.txt');
  const shown = sb.calls.reader[sb.calls.reader.length - 1];
  ok(shown && /^<pre class="mono">&lt;img src=x onerror=alert\(1\)&gt; &amp; &lt;b&gt;x&lt;\/b&gt;<\/pre>$/.test(shown.bodyHtml), 'a text file is escaped into <pre> (mutation 19)', shown && shown.bodyHtml);
  ok(shown && shown.readonly === true, '…read-only');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§G focus and the deferred paint (audit M3)');
// ═══════════════════════════════════════════════════════════════════════════
{
  const g = new Function('fake', `
    const document = fake.document;
    const window = { CSS: { escape: (s) => s } };
    const CSS = window.CSS;
    let renderDeferred = null;
    let listboxOpen = false;
    const isListboxOpen = () => listboxOpen;
    const timers = [];
    const setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
    const paints = [];
    function isCurrentMount() { return true; }
    function renderSidebar() {}
    function renderMain(t) { paints.push(t); fake.repaint(); }
    function captureOpenInfoPanels() { return []; }
    function restoreOpenInfoPanels() {}
    function captureCardReserve() {}
    ${extract(DOM, 'captureDomainFocus')}
    ${extract(DOM, 'restoreDomainFocus')}
    ${extract(DOM, 'render')}
    return { render, setOpen: (v) => { listboxOpen = v; }, timers, paints };
  `);
  // A tiny document: a root holding one field; a repaint replaces the field.
  function makeDoc() {
    const doc = { body: { id: 'BODY' }, activeElement: null };
    const root = { id: 'view-root', kids: [] };
    const field = (gen) => ({ id: 'dm-browse-filter', gen, isConnected: true, selectionStart: 3, selectionEnd: 3, sel: null,
      getAttribute: () => null, focus() { doc.activeElement = this; }, setSelectionRange(a, b) { this.sel = [a, b]; } });
    let cur = field(1);
    root.contains = (el) => el === cur;
    doc.getElementById = (id) => (id === 'view-root' ? root : id === cur.id ? cur : null);
    doc.querySelector = (sel) => {
      if (/aria-expanded="true"\]\[data-lb-trigger\]/.test(sel)) return doc.__openTrigger || null;
      return /#dm-browse-filter$/.test(sel) ? cur : null;
    };
    return {
      document: doc,
      field: () => cur,
      repaint: () => { const old = cur; old.isConnected = false; cur = field(old.gen + 1); if (doc.activeElement === old) doc.activeElement = doc.body; },
    };
  }
  const fake = makeDoc();
  const r = g(fake);
  fake.field().focus();
  r.render(1);
  ok(fake.document.activeElement === fake.field() && fake.field().gen === 2, 'a paint that replaced the focused field gives focus back to the new one (restoreDomainFocus; mutation 13)',
    fake.document.activeElement && fake.document.activeElement.id);
  ok(fake.field().sel && fake.field().sel[0] === 3, '…with the caret where it was');
  // The deferred paint: an open menu holds the paint; it is retried.
  r.setOpen(true); fake.document.__openTrigger = { id: 'dm-more' };
  const before = r.paints.length;
  r.render(1, 'idle');
  ok(r.paints.length === before && r.timers.length === 1, 'a paint while a menu is open waits (it never closes the menu)');
  r.setOpen(false); fake.document.__openTrigger = null;
  r.timers[0].fn();
  ok(r.paints.length === before + 1, '…and is retried once the menu has closed (mutation 15)', r.paints.length - before);
}


// ═══════════════════════════════════════════════════════════════════════════
section('§H the final fix round (re-audit items 1–4), driven through the real code');
// ═══════════════════════════════════════════════════════════════════════════
{
  // ITEM 1: a Files read that lands after its mount was left drops its entry,
  // so coming back reads the list again (it stuck on "Reading the files…").
  sb.setPro(true); sb.setState(filesWorld()); sb.reset();
  let release;
  sb.setFetch(() => new Promise((r) => { release = () => r(listing); }));
  sb.switchDomainTab('pages');
  ok(sb.getState().files && sb.getState().files.loading === true, 'setup: Files is being read');
  sb.setMount(false);           // the user left Domains (pressed Chat)
  release(); await flush(); await flush();
  ok(sb.getState().files === null, 'a read that lands after the mount was left drops its "being read" entry (re-audit item 1)', JSON.stringify(sb.getState().files));
  sb.setMount(true);            // back on Domains: the next paint reads it again
  sb.setFetch(async () => listing);
  const before1 = sb.calls.fetch.filter((u) => /\/files$/.test(u)).length;
  sb.renderMain(2); await flush();
  ok(sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === before1 + 1, '…and the page, shown again, reads the list again');
  ok(/data-kit-table="dm-files"/.test(sb.calls.setMain[sb.calls.setMain.length - 1]), '…and the table lands (never "Reading the files…" for ever)');
  // A NEWER read's entry is never dropped by an older, stale one.
  sb.setState(filesWorld()); sb.reset();
  let releaseOld;
  sb.setFetch(() => new Promise((r) => { releaseOld = () => r(listing); }));
  const old = sb.loadFiles('early-computing', 1);
  const newer = { slug: 'early-computing', loading: true, error: null, listing: null };
  sb.getState().files = newer;
  sb.setMount(false); releaseOld(); await old;
  ok(sb.getState().files === newer, 'CONTROL: a stale read leaves a newer read\'s entry alone');

  // ITEM 2: a Files read ERROR clears "being read" and says so, with Try again.
  sb.setState(filesWorld()); sb.reset();
  sb.setFetch(async () => { throw new Error('the folder could not be read'); });
  await sb.loadFiles('early-computing', 1);
  const fe = sb.getState().files;
  ok(fe && fe.loading === false && fe.error === 'the folder could not be read', 'a read error clears loading and keeps the error (re-audit item 2)', JSON.stringify(fe));
  const errHtml = sb.calls.setMain[sb.calls.setMain.length - 1] || '';
  const filesPart = errHtml.slice(errHtml.indexOf('data-dm-panel="pages"'));
  ok(!/Reading the files/.test(filesPart.slice(0, 2000)) && /data-dm-act="files-retry"/.test(filesPart) && /the folder could not be read/.test(filesPart),
    '…the panel shows the error and Try again, not "Reading the files…"');

  // ITEM 3: Files › Try again keeps focus off <body> (the button it pressed is
  // repainted away by "Reading the files…"): focus goes to the Files tab.
  sb.setState(filesWorld()); sb.reset();
  const fd = { body: { id: 'BODY' }, activeElement: null, els: {} };
  fd.activeElement = fd.body;
  fd.getElementById = (id) => fd.els[id] || (fd.els[id] = { id, isConnected: true, addEventListener() {}, contains: () => false, focus() { fd.activeElement = this; }, scrollIntoView() {} });
  fd.querySelector = () => null; fd.querySelectorAll = () => [];
  sb.setDoc(fd);
  sb.setFetch(() => new Promise(() => {}));
  sb.retryFiles(1);
  ok(fd.activeElement && fd.activeElement.id === 'dmt-tab-pages', 'Domain files › Try again: focus goes to the Pages tab, never <body> (re-audit item 3)', fd.activeElement && fd.activeElement.id);
  ok(sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === 1, '…and the list is read again');

  // focusOffBody, offline (only e2e-domain caught it before): lost focus goes
  // to the first selector on the page, else the shown tab; a live control the
  // user is on is left alone.
  sb.setState(world({ state: { tab: 'pages' } })); sb.reset();
  const bd = { body: { id: 'BODY' }, els: {} };
  const mk = (id) => ({ id, isConnected: true, focus() { bd.activeElement = this; }, scrollIntoView() {} });
  bd.banner = mk('the-banner');
  bd.activeElement = bd.body;
  bd.getElementById = (id) => bd.els[id] || (bd.els[id] = mk(id));
  bd.querySelector = (sel) => (sel === '#view-root .dm-banner' ? bd.banner : null);
  sb.setDoc(bd);
  ok(sb.focusOffBody(['.missing', '.dm-banner']) && bd.activeElement === bd.banner, 'focusOffBody: focus lost to <body> goes to the first selector on the page (the outcome)');
  bd.activeElement = bd.body;
  sb.focusOffBody(['.missing']);
  ok(bd.activeElement && bd.activeElement.id === 'dmt-tab-pages', 'focusOffBody: with none on the page, the shown tab takes it', bd.activeElement && bd.activeElement.id);
  const live = mk('dm-browse-filter'); bd.activeElement = live;
  ok(sb.focusOffBody(['.dm-banner']) === false && bd.activeElement === live, 'focusOffBody: a control the user is on is never taken from');
  const gone = mk('old'); gone.isConnected = false; bd.activeElement = gone;
  sb.focusOffBody(['.dm-banner']);
  ok(bd.activeElement === bd.banner, 'focusOffBody: focus on a control the repaint removed counts as lost');

  // The Pro switch keeps focus on the page (domains.js onDomainProChange):
  // focus inside the view that the repaint drops goes to the shown tab.
  sb.setPro(false); sb.setState(world({ state: { tab: 'pages' } })); sb.reset();
  const pd = { body: { id: 'BODY' }, els: {} };
  const pm = (id) => ({ id, isConnected: true, focus() { pd.activeElement = this; }, scrollIntoView() {}, contains: () => false, addEventListener() {} });
  const inside = pm('dm-ask-btn');
  pd.activeElement = inside;
  pd.els['view-root'] = { id: 'view-root', contains: (el) => el === inside };
  pd.getElementById = (id) => pd.els[id] || (pd.els[id] = pm(id));
  pd.querySelector = () => null; pd.querySelectorAll = () => [];
  sb.setDoc(pd);
  const realSetMainCount = sb.calls.setMain.length;
  // The repaint (setMain) drops focus to <body>, as innerHTML does.
  const origPush = sb.calls.setMain.push.bind(sb.calls.setMain);
  sb.calls.setMain.push = (h) => { pd.activeElement = pd.body; return origPush(h); };
  sb.setPro(true);
  sb.onDomainProChange(1);
  delete sb.calls.setMain.push;
  ok(sb.calls.setMain.length > realSetMainCount && pd.activeElement && pd.activeElement.id === 'dmt-tab-pages',
    'the Pro switch: focus that was on the page and fell to <body> goes to the shown tab (re-audit item 2)', pd.activeElement && pd.activeElement.id);
  pd.activeElement = pm('rail-pro-switch'); // focus outside the page: left alone
  const outside = pd.activeElement;
  sb.calls.setMain.push = (h) => origPush(h);
  sb.onDomainProChange(1);
  delete sb.calls.setMain.push;
  ok(pd.activeElement === outside, 'CONTROL: focus outside the page (the rail switch itself) is left where it is');

  // ITEM 2 + 4: Columns reopens ON the row just chosen — and only over Pages
  // with its trigger VISIBLE (it opened over another tab).
  const mkCols = (rects, hiddenAncestor) => {
    const opened = [];
    const trigger = { isConnected: true, getClientRects: () => rects, closest: (sel) => (sel === '[hidden]' && hiddenAncestor ? {} : null) };
    return { opened, api: { trigger, open: (o) => opened.push(o) } };
  };
  sb.setPro(true); sb.setState(world({ state: { tab: 'pages' } })); sb.reset();
  let c = mkCols([{ width: 40, height: 20 }]);
  sb.setCols(c.api);
  sb.onColumnsPick(1, 'path');
  ok(JSON.stringify(sb.getState().pagesHidden) === '["path"]', 'a Columns pick hides that column');
  ok(sb.calls.timers.includes(0), '…and reopens the menu after the click has bubbled (a 0 ms timer)');
  await flush();
  ok(c.opened.length === 1 && c.opened[0] && c.opened[0].activeValue === 'path', '…ON the row just chosen (activeValue; re-audit item 2)', JSON.stringify(c.opened));
  sb.getState().tab = 'health';
  c = mkCols([{ width: 40, height: 20 }]); sb.setCols(c.api);
  ok(sb.reopenColumns(1, 'path') === false && c.opened.length === 0, 'Columns never reopens once another tab is shown (re-audit item 4)');
  sb.getState().tab = 'pages';
  c = mkCols([], false); sb.setCols(c.api);
  ok(sb.reopenColumns(1, 'path') === false && c.opened.length === 0, 'Columns never reopens on a trigger in the document but not visible (no client rects; re-audit item 4)');
  c = mkCols([{ width: 40, height: 20 }], true); sb.setCols(c.api);
  ok(sb.reopenColumns(1, 'path') === false && c.opened.length === 0, '…nor on one inside a [hidden] panel');
  c = mkCols([{ width: 40, height: 20 }]); sb.setCols(c.api);
  ok(sb.reopenColumns(1, 'type') === true && c.opened.length === 1, 'CONTROL: a visible trigger over Pages reopens');
  sb.setMount(false);
  c = mkCols([{ width: 40, height: 20 }]); sb.setCols(c.api);
  ok(sb.reopenColumns(1, 'type') === false, 'CONTROL: a left mount never reopens');
}

// ── ITEM 5: a mirror with Health issues says so, in the sentence and the
// Health tab's badge, as any domain (its Health tab already listed them).
for (const pro of [false, true]) {
  sb.setPro(pro); sb.setState(world({ readonly: true, slug: 'shared-cohort', state: { tab: 'pages' } })); sb.reset();
  sb.getState().healthSummary = { 'shared-cohort': { count: 3, choices: 3, free: 0, stale: false } };
  sb.renderMain(1);
  const html = sb.calls.setMain[sb.calls.setMain.length - 1] || '';
  const status = (/<p class="kit-op-status">([\s\S]*?)<\/p>/.exec(html) || [])[1] || '';
  const sentence = words(status);
  ok(/a read-only copy of a Shared Brain/.test(sentence) && /3 choices wait/.test(sentence) && /kit-mk-needs-you/.test(status),
    (pro ? 'Pro' : 'Simple') + ': a read-only copy\'s state line says it is a read-only copy, and its marker says 3 choices wait (re-audit item 5)', sentence);
  const healthTab = (/<button[^>]*data-kit-tab="health"[^>]*>[\s\S]*?<\/button>/.exec(html) || [''])[0];
  ok(/kit-count-need[\s\S]*>3</.test(healthTab), (pro ? 'Pro' : 'Simple') + ': …and its Health tab carries ◆ 3', healthTab.slice(0, 300));
}

// ── New project / New domain take focus in their name field (re-audit item 3)
{
  const lc = new Function('fake', `
    const document = fake.document;
    let state = { activeSlug: 'early-computing', tab: 'projects' };
    let myMountToken = 1;
    const PROJECT_BRIEF_TEMPLATE = '# Brief';
    function freshChooser() { return {}; }
    function render() { fake.repaint(state); }
    ${extract(DOM, 'focusId')}
    ${extract(DOM, 'freshProjectLifecycle')}
    ${extract(DOM, 'openProjectLifecycle')}
    ${extract(DOM, 'openLifecycle')}
    return { openProjectLifecycle, openLifecycle, getState: () => state };
  `);
  function makeDoc() {
    const doc = { body: { id: 'BODY' }, activeElement: null, els: {} };
    doc.getElementById = (id) => doc.els[id] || null;
    doc.querySelector = () => null;
    return {
      document: doc,
      repaint: (st) => {
        doc.activeElement = doc.body;   // innerHTML drops focus
        const els = {};
        const el = (id) => (els[id] = { id, isConnected: true, focus() { doc.activeElement = this; }, scrollIntoView() {} });
        el('dm-proj-new-btn');
        if (st.projectLc && (st.projectLc.mode === 'create' || st.projectLc.mode === 'rename')) el('dm-proj-name');
        if (st.lifecycle && (st.lifecycle.mode === 'create' || st.lifecycle.mode === 'rename')) el('dm-lc-name');
        doc.els = els;
      },
    };
  }
  let f = makeDoc();
  let l = lc(f);
  l.openProjectLifecycle('create');
  ok(f.document.activeElement && f.document.activeElement.id === 'dm-proj-name', 'New project: focus goes into the form\'s name field, never <body> (re-audit item 3)', f.document.activeElement && f.document.activeElement.id);
  f = makeDoc(); l = lc(f);
  l.openLifecycle('create');
  ok(f.document.activeElement && f.document.activeElement.id === 'dm-lc-name', 'New domain (the sidebar\'s): focus goes into the Name field, never <body> (re-audit item 3)', f.document.activeElement && f.document.activeElement.id);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§I Add: Clear all and the live Pro switch (re-audit item 2)');
// ═══════════════════════════════════════════════════════════════════════════
{
  // Clear all: the REAL wireQueueListeners, its click handler run.
  const w = new Function('fake', `
    const document = fake.document;
    let state = { queueJob: null, selectedFiles: [] };
    let myMountToken = 1;
    function resetQueueSelection() { fake.repaint(); }
    ${extract(ING, 'wireQueueListeners')}
    return { wireQueueListeners };
  `);
  const doc = { body: { id: 'BODY' }, activeElement: null };
  const els = {};
  const el = (id) => (els[id] = { id, isConnected: true, handlers: {}, addEventListener(t, fn) { this.handlers[t] = fn; }, focus() { doc.activeElement = this; } });
  el('ing-queue-clear-btn'); el('ing-drop-zone');
  doc.getElementById = (id) => els[id] || null;
  doc.querySelectorAll = () => [];
  const clear = els['ing-queue-clear-btn'];
  const fake = { document: doc, repaint: () => { clear.isConnected = false; doc.activeElement = doc.body; } };
  w(fake).wireQueueListeners();
  doc.activeElement = clear;
  clear.handlers.click();
  ok(doc.activeElement && doc.activeElement.id === 'ing-drop-zone', 'Clear all: focus goes to the drop zone that replaces the batch, never <body>', doc.activeElement && doc.activeElement.id);

  // The hosted Add tab subscribes to the Pro switch and repaints on it (the
  // run line changes words with the LIVE switch); the full page does not.
  const s = new Function(`
    let hostCtx = null, state = null, unsubscribeProSwitch = null, activityRunningIds = null, myMountToken = 0;
    let loadGate = null, unsubscribeWriteGate = null, renderedActivitySignature = null, activityWakeHandler = null;
    let removeDocumentDragGuards = null;
    const subs = [];
    const renders = [];
    function stopIngest() {}
    function freshState() { return {}; }
    // views/ingest.js's hosted Add tab wires its own listeners (Your brain › Add, B-9).
    function installAddTabListeners() {}
    function onProChange(fn) { subs.push(fn); return () => { subs.splice(subs.indexOf(fn), 1); }; }
    function isCurrentMount() { return true; }
    function render(t) { renders.push(t); }
    function createLoadingGate() { return { begin() {}, cancel() {} }; }
    function loadDomains() { return new Promise(() => {}); }
    function refreshActivity() { return Promise.resolve(); }
    function refreshTypicalEstimate() { return Promise.resolve(); }
    function reportAsyncMountFailure() {}
    function onWriteGateChange() { return () => {}; }
    function checkActiveQueueJob() { return Promise.resolve(); }
    function activitySignature() { return ''; }
    function scheduleActivityPoll() {}
    function installDocumentDragGuards() { return () => {}; }
    ${extract(ING, 'startIngest')}
    return { startIngest, subs, renders };
  `)();
  s.startIngest(7, null);
  ok(s.subs.length === 0, 'the full-page Add a source view does not subscribe to the Pro switch');
  s.startIngest(8, { domain: 'early-computing' });
  ok(s.subs.length === 1, 'the hosted Add tab subscribes to the Pro switch');
  const n0 = s.renders.length;
  if (s.subs[0]) s.subs[0](true);
  ok(s.renders.length === n0 + 1 && s.renders[s.renders.length - 1] === 8, '…and repaints on it, so the run line follows the LIVE switch (re-audit item 2)', s.renders.join());
}

// ═══════════════════════════════════════════════════════════════════════════
section('§J shared/listbox.js opens ON a named row (activeValue; re-audit item 2)');
// ═══════════════════════════════════════════════════════════════════════════
{
  const LB = readFileSync(join(ROOT, 'src/public/next/shared/listbox.js'), 'utf8').replace(/\nexport function /g, '\nfunction ');
  // A small DOM: enough elements for mountListbox's open() to build, place and
  // mark its menu. Rows are parsed out of the menu's own markup.
  function fakeEl(tag) {
    const e = {
      tagName: tag, id: '', attrs: {}, dataset: {}, style: {}, children: [], handlers: {}, isConnected: true,
      scrollTop: 0, scrollHeight: 100, clientHeight: 100, offsetTop: 0, offsetHeight: 20, offsetWidth: 100,
      classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, contains(c) { return this.s.has(c); }, toggle(c, on) { if (on === undefined ? !this.s.has(c) : on) this.s.add(c); else this.s.delete(c); } },
      setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); },
      getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(t, fn) { (this.handlers[t] = this.handlers[t] || []).push(fn); },
      removeEventListener() {},
      getBoundingClientRect: () => ({ top: 10, bottom: 30, left: 10, right: 110, width: 100, height: 20 }),
      contains(x) { return x === this || this.children.includes(x); },
      remove() { this.isConnected = false; },
      focus() {},
      querySelector(sel) {
        if (sel.startsWith('#')) return this.children.find((c) => c.id === sel.slice(1)) || null;
        if (sel === '.lb-opt.is-active') return this.children.find((c) => c.classList.contains('is-active')) || null;
        return null;
      },
      querySelectorAll() { return []; },
    };
    Object.defineProperty(e, 'innerHTML', { set(h) {
      e.children = [...String(h).matchAll(/<div class="lb-opt[^"]*" id="([^"]+)"/g)].map((m) => { const r = fakeEl('div'); r.id = m[1]; r.classList.add('lb-opt'); return r; });
    } });
    return e;
  }
  const doc = { body: fakeEl('body'), activeElement: null };
  const trig = fakeEl('button'); trig.id = 'cols'; trig.dataset.lbTrigger = 'cols';
  doc.getElementById = (id) => (id === 'cols' ? trig : null);
  doc.createElement = (t) => fakeEl(t);
  doc.body.appendChild = (m) => { doc.body.children.push(m); };
  doc.contains = () => true;
  doc.addEventListener = () => {}; doc.removeEventListener = () => {};
  const mount = new Function('document', 'window', 'CSS', 'requestAnimationFrame', 'cancelAnimationFrame', 'icon', 'escapeHtml', `
    let openInstance = null; let uid = 0; const TYPEAHEAD_MS = 800;
    ${extract(LB, 'normaliseOptions')}
    ${extract(LB, 'findOption')}
    ${extract(LB, 'triggerLabelFor')}
    ${extract(LB, 'optionRowHtml')}
    ${extract(LB, 'menuHtml')}
    ${extract(LB, 'mountListbox')}
    return mountListbox;
  `)(doc, { innerHeight: 800, innerWidth: 1200 }, { escape: (s) => s }, () => 1, () => {}, () => '',
    (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const opts = ['type', 'path', 'linksIn', 'size'].map((v) => ({ value: v, label: v, action: true }));
  const api = mount({ id: 'cols', options: opts, actionValues: opts.map((o) => o.value) });
  ok(!!api, 'setup: the real mountListbox mounted on a fake trigger');
  api.open();
  ok(trig.getAttribute('aria-activedescendant') === 'cols-opt-0', 'open() with no row named starts on the first row', trig.getAttribute('aria-activedescendant'));
  api.close({ focusTrigger: false });
  api.open({ activeValue: 'linksIn' });
  ok(trig.getAttribute('aria-activedescendant') === 'cols-opt-2', 'open({activeValue}) starts ON that row — Columns keeps the keyboard user\'s place (re-audit item 2)', trig.getAttribute('aria-activedescendant'));
  api.close({ focusTrigger: false });
  api.open({ activeValue: 'no-such-row' });
  ok(trig.getAttribute('aria-activedescendant') === 'cols-opt-0', 'CONTROL: an unknown row falls back to the first');
  api.close({ focusTrigger: false });
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('FAIL'); process.exit(1); }
