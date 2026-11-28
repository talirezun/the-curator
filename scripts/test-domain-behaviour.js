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
    'standalone Ingest is unchanged: no typical line, no act row, the label shown');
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
  'activeFiles', 'loadFiles', 'ensureFilesShown', 'filesPanelHtml', 'openFileRow', 'projectManageHtml', 'projectsPanelHtml',
  'focusId', 'switchDomainTab', 'openDomainTab', 'onDomainMenu', 'currentItemsForFocus', 'activeBrowse', 'activeProjects',
  'browseWindow', 'renderBanner', 'renderCopyOutcome', 'renderLifecycleCard', 'deleteConfirmMatches', 'pluralize',
  'onDomainProChange',
];
const sandboxSrc = `
  let state = {};
  let pro = false;
  const isPro = () => pro;
  const calls = { setMain: [], fetch: [], renders: [], reader: [], focus: [], lifecycle: [], projectLc: [], loads: [] };
  let fetchAnswer = async () => ({});
  const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = () => '';
  const errorDetailHtml = () => '';
  const DOMAIN_TEMPLATES = [];
  let myMountToken = 1;
  function isCurrentMount() { return true; }
  function isCurrentReader() { return true; }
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
  function renderProjectLifecycleCard() { return state.__projectCard || ''; }
  function identitySlotClass(n) { return 'cur-sb-dot-' + n; }
  function explainerMark(id) { return { btn: '<button type="button" class="xp" id="' + id + '-btn">ⓘ</button>', panel: '' }; }
  function explainerHtml() { return ''; }
  function explainerLabel() { return ''; }
  function wireDomainPage() {}
  function goToChatScoped() {}
  function bindLifecycleListeners() {}
  function bindProjectListeners() {}
  function bindKnowledgeListeners() {}
  function bindHealthListeners() {}
  function closeAllListboxes() {}
  function openLifecycle(mode) { calls.lifecycle.push(mode); }
  function openProjectLifecycle(mode) { calls.projectLc.push(mode); }
  function reportAsyncActionFailure(e) { throw e; }
  function plainError(e) { return e && e.message ? e.message : String(e); }
  function renderMarkdown(t) { return '<div class="md">' + escapeHtml(t) + '</div>'; }
  function renderStatus(o) { return '<div class="tx-status tx-status-' + o.state + '">' + escapeHtml(o.title) + ' ' + escapeHtml(o.detail || '') + '</div>'; }
  async function fetchJSON(url) { calls.fetch.push(url); return fetchAnswer(url); }
  function openReader(o) { calls.reader.push(o); return calls.reader.length; }
  function loadBrowse(slug) { calls.loads.push('browse:' + slug); return Promise.resolve(); }
  const localStorage = { _v: {}, getItem(k) { return this._v[k] === undefined ? null : this._v[k]; }, setItem(k, v) { this._v[k] = String(v); } };
  const document = { activeElement: null, body: {}, getElementById: (id) => ({ id, addEventListener() {}, contains: () => false, focus() { calls.focus.push(id); document.activeElement = this; } }), querySelector: () => null, querySelectorAll: () => [] };
  ${extractConst(DOM, 'MIRROR_PROJECTS_NOTE')}
  ${extractConst(DOM, 'READONLY_SERVER_PROJECTS_NOTE')}
  ${extractConst(DOM, 'MIRROR_WARNING')}
  ${extractConst(DOM, 'BROWSE_RENDER_CAP')}
  ${extractConst(DOM, 'DOMAIN_TAB_KEY')}
  ${LIFT.map((n) => extract(DOM, n)).join('\n')}
  return {
    renderMain, switchDomainTab, onDomainMenu, domainMenuCfg, domainPageItems, ensureBrowseStats, openFileRow, onDomainProChange,
    loadFiles, calls,
    setState: (s) => { state = s; }, getState: () => state, setPro: (v) => { pro = v; },
    setFetch: (fn) => { fetchAnswer = fn; },
    reset: () => { for (const k of Object.keys(calls)) calls[k].length = 0; },
  };
`;
const sb = new Function(
  'DOMAIN_TABS_ID', 'DOMAIN_TAB_IDS', 'domainTabItems', 'resolveDomainTab', 'domainStatusSentence', 'domainTiles',
  'filterPages', 'filterProjectFiles', 'simplePageRow', 'proPageRow', 'proProjectFileRow', 'showingLine', 'fileRows',
  'projectRowModel', 'totalBytes', 'PAGE_COLUMNS', 'FILE_COLUMNS', 'otherFilesLine',
  'renderDomainHeader', 'domainMenuOptions', 'moreInProLine', 'pagesPanel', 'filesPanel', 'projectsPanel', 'asPanel', 'panelAttrs', 'tabLede',
  'notice', 'renderListboxHtml', 'sortRows', 'nextSort', 'fmtCount',
  sandboxSrc,
)(
  M.DOMAIN_TABS_ID, M.DOMAIN_TAB_IDS, M.domainTabItems, M.resolveDomainTab, M.domainStatusSentence, M.domainTiles,
  M.filterPages, M.filterProjectFiles, M.simplePageRow, M.proPageRow, M.proProjectFileRow, M.showingLine, M.fileRows,
  M.projectRowModel, M.totalBytes, M.PAGE_COLUMNS, M.FILE_COLUMNS, M.otherFilesLine,
  P.renderDomainHeader, P.domainMenuOptions, P.moreInProLine, P.pagesPanel, P.filesPanel, P.projectsPanel, P.asPanel, P.panelAttrs, P.lede,
  notice, renderListboxHtml, sortRows, nextSort, globalThis.fmtCount,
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
    domains: [{ slug, displayName: readonly ? 'Shared Cohort' : 'Early Computing', identitySlot: 1, pageCount: 5, lastIngestDate: '2026-11-20',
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
  return out;
}

// ═══════════════════════════════════════════════════════════════════════════
section('§B NEVER-HIDE over the REAL renderMain, tab by tab (audit M2)');
// ═══════════════════════════════════════════════════════════════════════════
const PROJECT_ROW = { project: 'exhibit-site', hasBrief: true, writtenAt: null };
const FIXTURES = {
  'a mirror (with a project)': {
    w: { readonly: true, slug: 'shared-cohort', projects: [PROJECT_ROW] },
    must: ['Edits here are not kept', 'This mirror is read-only. Its projects cannot be created, renamed or deleted here'],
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
  const faults = pageParityFaults({ simpleTabs, proTabs, proOnly: ['files'] });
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
  ok(pageParityFaults({ simpleTabs: s, proTabs: planted, proOnly: ['files'] }).some((f) => /Only in Pro/.test(f)), 'CONTROL: an outcome drawn only in Pro is caught');
  const hiddenOnly = shownHtml('<div>a</div><section hidden><p class="tx-status">gone</p></section>');
  ok(!/gone/.test(hiddenOnly), 'CONTROL: a hidden panel is not counted as on screen');
  ok(Object.keys(s).join() === 'add,pages,health' && Object.keys(p).join() === 'add,pages,health,projects,shared,files', 'CONTROL: Simple draws three tabs here, Pro six', Object.keys(s) + ' / ' + Object.keys(p));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§C the Files list loads whenever Files is shown (audit M1, M3)');
// ═══════════════════════════════════════════════════════════════════════════
const listing = { schema: [{ area: 'schema', name: 'CLAUDE.md', bytes: 10, changedAt: null }], raw: [{ area: 'raw', name: 'a.md', bytes: 5, changedAt: null }], wiki: [], other: [] };
const flush = () => new Promise((r) => setTimeout(r, 0));
{
  // (1) a press on the Files tab
  sb.setPro(true); sb.setState(world()); sb.reset();
  sb.setFetch(async () => listing);
  sb.switchDomainTab('files');
  ok(sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === 1, 'pressing Files reads the list once (mutation 11)', sb.calls.fetch.join(', '));
  await flush();
  ok(/data-kit-table="dm-files"/.test(sb.calls.setMain[sb.calls.setMain.length - 1]), '…and the table is painted when it lands');

  // (2) a cold boot with Files remembered: the first paint reads it
  sb.setState(world({ state: { tab: 'files' } })); sb.reset();
  sb.renderMain(1);
  ok(sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === 1, 'a paint with Files shown and no list reads it (cold boot, M1)', sb.calls.fetch.join(', '));
  ok(/aria-busy="true">Reading the files/.test(sb.calls.setMain[0]), '…saying so while it reads');
  await flush();
  ok(/data-kit-table="dm-files"/.test(sb.calls.setMain[sb.calls.setMain.length - 1]), '…and the table lands without a press');
  const after = sb.calls.fetch.length;
  sb.renderMain(1);
  ok(sb.calls.fetch.length === after, 'a list already read is not read again by the next paint');

  // (3) the Pro switch with Files remembered
  sb.setPro(false); sb.setState(world({ state: { tab: 'files' } })); sb.reset();
  sb.renderMain(1);
  ok(sb.calls.fetch.length === 0, 'Simple never reads the Files list');
  const idle = sb.calls.setMain[0];
  const filesPart = idle.slice(idle.indexOf('data-dm-panel="files"'));
  ok(!/aria-busy/.test(filesPart.slice(0, filesPart.indexOf('</section>'))), 'Simple: the hidden, unread Files panel is not marked busy (M1)');
  sb.setPro(true); sb.reset();
  sb.onDomainProChange(1);
  ok(sb.calls.renders.length >= 1, 'the Pro switch repaints the page (mutation 26)', sb.calls.renders.join());
  ok(sb.calls.fetch.filter((u) => /\/files$/.test(u)).length === 1, 'turning Pro on with Files remembered reads the list (M1)');
  await flush();
  ok(/data-kit-table="dm-files"/.test(sb.calls.setMain[sb.calls.setMain.length - 1]), '…and the table lands without a press');

  // (4) re-read after a write: refreshDomainFigures drops the list (the next
  // paint with Files shown reads it again — (2) proves that half).
  const rf = extract(DOM, 'refreshDomainFigures');
  ok(/state\.files && state\.files\.slug === slug\) \{\s*state\.files = null;/.test(rf), 'a write on the domain drops its Files list so it is read again (M1: re-read after an ingest)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§D the "···" menu starts the tasks Simple has no tab for (audit M3)');
// ═══════════════════════════════════════════════════════════════════════════
{
  sb.setPro(false); sb.setState(world()); const st = sb.getState();
  const items = sb.domainPageItems(st.domains[0], false);
  const vals = sb.domainMenuCfg(st.domains[0], false, items).options.map((o) => o.value);
  ok(vals.includes('project-new') && vals.includes('join-shared'), 'Simple, no project and no Shared Brain: "New project…" and "Join a Shared Brain…" are offered (mutation 12)', vals.join());
  sb.setState(world({ projects: [PROJECT_ROW] }));
  const st2 = sb.getState();
  const vals2 = sb.domainMenuCfg(st2.domains[0], false, sb.domainPageItems(st2.domains[0], false)).options.map((o) => o.value);
  ok(!vals2.includes('project-new'), 'once Simple draws Projects, the menu does not offer it twice');
  sb.setState(world({ readonly: true }));
  const st3 = sb.getState();
  const vals3 = sb.domainMenuCfg(st3.domains[0], true, sb.domainPageItems(st3.domains[0], true)).options.map((o) => o.value);
  ok(!vals3.includes('project-new') && vals3.includes('rename') && vals3.includes('delete'), 'a mirror: no New project; Rename and Delete stay');
  sb.setState(world()); sb.reset();
  sb.onDomainMenu('project-new', sb.getState().domains[0]);
  ok(sb.calls.projectLc.includes('create') && (sb.getState().openedTabs['early-computing'] || []).includes('projects') && sb.getState().tab === 'projects',
    'choosing it draws Projects for this domain and opens the create form');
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

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('FAIL'); process.exit(1); }
