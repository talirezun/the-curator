#!/usr/bin/env node
/**
 * test-domain-page.js — OFFLINE. The Domain page on the kit (phase 3,
 * CONTRACT-domain-v3, 2026-11-28): the real model (views/domain/model.js) and
 * the real kit markup (views/domain/page.js), in plain Node, in both modes.
 *
 *   §1 the tabs: Simple draws Add · Pages · Health (+ Projects / Shared Brain
 *      when the domain has one, or the "···" menu opened it); Pro draws six;
 *      a mirror has no Add; a remembered Pro-only tab falls back with Pro off
 *      and comes back with Pro on; an install with no memory lands on Add
 *   §2 the ONE status sentence, from real state; every figure through
 *      shared/format.js
 *   §3 the header: kicker, name, sentence, Ask this domain, "···"; Pro's figure
 *      strip; no numbered sections, no PRO marks, no folds
 *   §4 Pages: Simple rows + plain type words; Pro's table (columns, sort,
 *      Columns picker, the Wiki · Project files · All lens); paging words
 *   §5 NEVER-HIDE tab by tab (pageParityFaults), with a planted-notice
 *      cross-check; and the panels Pro does not change are drawn by code that
 *      never asks which mode is on
 *   §6 THE KIT GUARD: the page's own classes are layout only
 *   §7 the "···" menu: Rename and Delete always (today's confirms), and the two
 *      doors that start a project or a Shared Brain join in Simple
 *   §8 the panel marker: asPanel/panelAttrs keep the hosted ids, hide the
 *      unselected tab, and never rename a host
 *
 * Every guard here is proven by mutation (see the contract report).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../src/public/next/views/domain/model.js');
const P = await import('../src/public/next/views/domain/page.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const NOW = Date.parse('2026-11-28T12:00:00Z');
const ids = (items, pro) => items.filter((t) => !t.pro || pro).map((t) => t.id);

section('§1 the tabs');
{
  const base = { counts: { pages: 3527, toLookAt: 21, projects: 0 } };
  const plain = M.domainTabItems(base);
  ok(JSON.stringify(ids(plain, false)) === '["add","pages","health"]', 'Simple: Add · Pages · Health', ids(plain, false));
  ok(JSON.stringify(ids(plain, true)) === '["add","pages","health","projects","shared","files"]', 'Pro: all six, in order', ids(plain, true));
  const withP = M.domainTabItems({ ...base, hasProjects: true });
  ok(ids(withP, false).includes('projects') && !ids(withP, false).includes('shared'), 'Simple: Projects appears when the domain has one');
  const withS = M.domainTabItems({ ...base, inShared: true });
  ok(ids(withS, false).includes('shared') && !ids(withS, false).includes('projects'), 'Simple: Shared Brain appears when the domain is in one');
  const opened = M.domainTabItems({ ...base, opened: new Set(['projects', 'shared']) });
  ok(ids(opened, false).includes('projects') && ids(opened, false).includes('shared'), 'Simple: the "···" doors draw Projects / Shared Brain so the task can start there');
  ok(!ids(opened, false).includes('files'), 'Simple never draws Files (Pro-only data)');
  const mirror = M.domainTabItems({ ...base, readonly: true, inShared: true });
  ok(!ids(mirror, true).includes('add') && ids(mirror, false)[0] === 'pages', 'a mirror has no Add tab (ingest refuses a mirror); it opens on Pages');
  ok(plain.find((t) => t.id === 'add').panelId === 'dm-sources-fold' && plain.find((t) => t.id === 'shared').panelId === 'dm-shared-fold',
    'the hosted tabs control the hosts by their own ids');
  ok(plain.find((t) => t.id === 'pages').count === 3527 && plain.find((t) => t.id === 'health').count === 21, 'Pages and Health carry their counts');
  ok(M.domainTabItems({ counts: { pages: 5, toLookAt: null } }).find((t) => t.id === 'health').count === undefined, 'an unchecked Health has no badge (never a made-up 0)');
  ok(M.resolveDomainTab(plain, 'files', false) === 'add', 'a remembered Pro-only tab falls back to the first tab with Pro off');
  ok(M.resolveDomainTab(plain, 'files', true) === 'files', '…and is the tab again with Pro on');
  ok(M.resolveDomainTab(plain, null, false) === 'add', 'the upgrade path: no remembered tab lands on Add');
  ok(M.resolveDomainTab(plain, 'bogus', true) === 'add', 'an unknown remembered value lands on the first tab');
  ok(M.resolveDomainTab(mirror, 'add', false) === 'pages', 'a remembered Add on a mirror lands on Pages');
  const strip = (await import('../src/public/next/shared/tabs.js')).tabs({ id: M.DOMAIN_TABS_ID, label: 'Domain', items: plain, active: 'pages', pro: false });
  ok(/aria-controls="dm-sources-fold"/.test(strip) && /aria-controls="dmt-panel-pages"/.test(strip), 'the strip points each tab at its panel (hosted ids kept)');
  ok((strip.match(/role="tab"/g) || []).length === 3, 'Simple\'s strip draws exactly three tabs', strip);
}

section('§2 the one status sentence');
{
  const s = M.domainStatusSentence({ pages: 3527, sources: 100, lastAdded: '2026-11-21', toLookAt: 21 }, NOW);
  ok(s === '3,527 pages from 100 sources. Last added 1 week ago. 21 things to look at.', 'the mockup\'s sentence, from real state', s);
  ok(M.domainStatusSentence({ pages: 1, sources: 1, lastAdded: '2026-11-28', toLookAt: 1 }, NOW) === '1 page from 1 source. Last added today. 1 thing to look at.', 'singular forms');
  ok(M.domainStatusSentence({ pages: 0, toLookAt: null }, NOW) === 'No pages yet. Add a source to start.', 'an empty domain says what to do');
  ok(/Health not checked yet\./.test(M.domainStatusSentence({ pages: 5, sources: 1, toLookAt: null }, NOW)), 'an unchecked domain says so (never "nothing to look at")');
  ok(/Nothing to look at at the last check\./.test(M.domainStatusSentence({ pages: 5, toLookAt: 0, stale: true }, NOW)), 'a check made before the wiki changed says "at the last check"');
  const mir = M.domainStatusSentence({ pages: 6, sources: 2, lastAdded: '2026-11-01', toLookAt: 0, mirror: true }, NOW);
  ok(/read-only Shared Brain mirror/.test(mir) && !/Last added/.test(mir), 'a mirror says it is read-only and never "last added"', mir);
  ok(M.domainStatusSentence({ pages: 3, toLookAt: 0 }, NOW).split('. ').length <= 3, 'one sentence-line, never a paragraph');
  const tiles = M.domainTiles({ pages: 3527, counts: { entities: 649, concepts: 2778, summaries: 100 }, sources: 100, lastAdded: '2026-11-21', bytes: 14.2 * 1024 * 1024, folder: 'domains/articles/' }, NOW);
  ok(tiles.map((t) => t.label).join(' · ') === 'Pages · Entities · Concepts · Summaries · Sources · Size', 'Pro\'s strip: Pages · Entities · Concepts · Summaries · Sources · Size');
  ok(tiles[0].value === '3,527' && tiles[5].value === '14 MB' && tiles[0].sub === 'in domains/articles/' && tiles[5].sub === 'of the pages in the list',
    'figures through format.js; the folder under Pages, and Size says it sums the listed pages (audit minor 2)', JSON.stringify(tiles));
  const mt = M.domainTiles({ pages: 6, counts: { summaries: 0 }, sources: 0, lastAdded: '2026-11-21', mirror: true }, NOW);
  ok(mt[4].sub === 'added in the Shared Brain' && !/last/.test(mt[4].sub), 'a mirror\'s Sources tile never says "last added" (audit minor 2)', JSON.stringify(mt[4]));
  // v4.4.0 re-audit item 5: a mirror IS checked by Health (its tab lists what
  // it finds), so its sentence says the same count as any domain's.
  const ms3 = M.domainStatusSentence({ pages: 6, sources: 2, toLookAt: 3, mirror: true }, NOW);
  ok(/read-only Shared Brain mirror\. 3 things to look at\.$/.test(ms3), 'a mirror with Health issues says how many, as any domain (re-audit item 5)', ms3);
  const ms = M.domainStatusSentence({ pages: 6, sources: 2, toLookAt: null, mirror: true }, NOW);
  ok(/Health not checked yet\./.test(ms) && !/Nothing to look at/.test(ms), 'a mirror not checked yet says so, never a made-up "Nothing to look at" (audit minor 2)', ms);
  // M3 (audit): a stale count is said as a stale count, with a number too.
  ok(M.domainStatusSentence({ pages: 5, sources: 1, toLookAt: 4, stale: true }, NOW).endsWith('4 things to look at at the last check.'),
    'a count from a check made before the wiki changed says "at the last check" (audit M3, mutation 29)');
  ok(M.domainTiles({ pages: 2, counts: {} }, NOW)[5].value === '—', 'an unknown size is "—", never 0');
  // Every figure goes through shared/format.js: the two modules write no number formatting of their own.
  for (const f of ['model.js', 'page.js']) {
    const src = readFileSync(join(ROOT, 'src/public/next/views/domain', f), 'utf8');
    ok(!/toLocaleString|toFixed\(|\/ ?1024|\/ ?1000\b/.test(src), f + ' formats no figure itself (shared/format.js only)');
  }
}

section('§3 the header');
const tilesFix = M.domainTiles({ pages: 23, counts: { entities: 11, concepts: 8, summaries: 4 }, sources: 4, lastAdded: '2026-11-14', bytes: 13312, folder: 'domains/early-computing/' }, NOW);
const head = (pro, tab) => P.renderDomainHeader({ pro, title: 'Early <Computing>', identityDot: 'cur-sb-dot-2',
  sentence: '23 pages from 4 sources.', menuHtml: '<span class="lb"><button class="lb-btn" id="dm-more">···</button></span>',
  tiles: tilesFix, items: M.domainTabItems({ counts: { pages: 23, toLookAt: 9 } }), tab });
{
  const s = head(false, 'add');
  const p = head(true, 'pages');
  ok(/<h1 class="kit-op-title">Early &lt;Computing&gt;<\/h1>/.test(s), 'the title is the domain\'s name, escaped');
  ok(/<p class="kit-op-kicker">[\s\S]*Domain<\/span>/.test(s), 'the kicker says Domain');
  ok(/<p class="kit-op-status">23 pages from 4 sources\.<\/p>/.test(s), 'ONE status sentence under the name');
  ok(/id="dm-ask-btn"[^>]*>Ask this domain</.test(s) && /id="dm-ask-btn"/.test(p), 'Ask this domain is the primary action in both modes');
  ok(/id="dm-more"/.test(s), 'the "···" menu sits beside it');
  ok(!/cur-ov/.test(s) && /cur-ov/.test(p), 'the figure strip is Pro\'s; Simple has the sentence');
  ok(/data-kit-tab="files"/.test(p) && !/data-kit-tab="files"/.test(s), 'Files is drawn only in Pro');
  for (const [mode, html] of [['Simple', s], ['Pro', p]]) {
    ok(!/data-detail="pro"|data-pro-mark|>PRO</.test(html), mode + ': no per-block PRO marking');
    ok(!/<details/.test(html), mode + ': no fold in the header');
    ok(!/settings-block-num|cur-section-num|dm-section-num|[①②③④⑤]/.test(html), mode + ': no numbered section');
  }
  // v4.4.0 re-audit item 2: the strip's track floor is 96 px (two tiles to a
  // row at 375 px), set through the overview's own --cur-ov-min.
  ok(/style="--cur-ov-min:96px"/.test(p), 'Pro\'s figure strip asks for a 96 px track floor (minTrack 96; re-audit item 2)', (/--cur-ov-min:[^"]*/.exec(p) || ['none'])[0]);
  ok(/kicker[^>]*>[\s\S]*read-only mirror/.test(P.renderDomainHeader({ pro: false, title: 'x', sentence: 'y.', items: [], tab: 'pages', mirror: true })), 'a mirror\'s kicker says read-only mirror');
}

section('§4 Pages');
const entries = [
  { path: 'entities/ada-lovelace.md', slug: 'ada-lovelace', folder: 'entities', title: 'Ada Lovelace', bytes: 745, changedAt: new Date(NOW - 3600e3).toISOString(), linksIn: 4, linksOut: 4 },
  { path: 'concepts/algorithm.md', slug: 'algorithm', folder: 'concepts', title: 'Algorithm', bytes: 402, changedAt: new Date(NOW - 86400e3 * 9).toISOString(), linksIn: 3, linksOut: 2 },
  { path: 'summaries/src.md', slug: 'src', folder: 'summaries', title: 'Retry Storms', bytes: 6100, changedAt: null, linksIn: 0, linksOut: 9 },
];
const memory = [{ kind: 'brief', project: 'exhibit-site', path: 'state/exhibit-site/project.md', title: 'exhibit-site · Standing brief', savedAt: new Date(NOW - 3600e3).toISOString(), bytes: 900 }];
const pagesModel = (pro, extra) => ({
  pro, state: 'ready', active: true, filter: '', type: 'all', lens: 'wiki',
  rows: pro ? entries.map((e) => M.proPageRow(e, NOW)) : entries.map(M.simplePageRow),
  shownLine: M.showingLine(150, 3527), more: '150', truncated: true,
  sortBy: { id: 'page', dir: 'asc' }, hiddenColumns: [], columnsMenuHtml: pro ? '<span class="lb"><button class="lb-btn" id="dm-cols">Columns</button></span>' : '',
  ...(extra || {}),
});
{
  const s = P.pagesPanel(pagesModel(false));
  const p = P.pagesPanel(pagesModel(true));
  ok(/class="kit-row/.test(s) && !/kit-table/.test(s), 'Simple: kit rows, no table');
  // M3 (audit, mutation 24): Simple has the search field — searching is a
  // task that finishes in Simple.
  ok(/<input type="search"[^>]*id="dm-browse-filter"/.test(s) && /id="dm-browse-filter"/.test(p), 'Simple (and Pro) draw the search field');
  // Minor 2 (audit): the lede names what the lens lists.
  const ctx = P.pagesPanel(pagesModel(true, { lens: 'context' }));
  ok(words(ctx).includes('The briefs, handoffs and documents agents keep') && !words(ctx).includes('Every page The Curator wrote from your sources.'),
    'under Project files the lede says what is listed (audit minor 2)');
  ok(words(P.pagesPanel(pagesModel(false, { lens: 'context' }))).includes('Every page The Curator wrote from your sources.'), '…Simple has no lens, so its lede is the wiki\'s');
  // M2 (audit, mutation 05): the "other files" line is never-hide in both modes.
  const otherLine = M.otherFilesLine(3);
  for (const pro of [false, true]) {
    const h = P.pagesPanel(pagesModel(pro, { otherLine }));
    ok(/<p class="dmp-more" data-never-pro>3 other files in this domain are not in this list/.test(h), (pro ? 'Pro' : 'Simple') + ' draws the "other files" line, marked never-hide');
  }
  ok(/kit-table/.test(p) && !/class="kit-row /.test(p), 'Pro: a kit table');
  ok(['All', 'People & things', 'Ideas', 'Sources'].every((w) => words(s).includes(w)), 'Simple\'s type words: All · People & things · Ideas · Sources');
  ok(['Entities', 'Concepts', 'Summaries'].every((w) => words(p).includes(w)), 'Pro\'s type words: Entities · Concepts · Summaries');
  ok(/data-kit-segmented="dm-lens"/.test(p) && ['Wiki', 'Project files'].every((w) => words(p).includes(w)) && !/data-kit-segmented="dm-lens"/.test(s),
    'the lens is Pro\'s, named plainly: Wiki · Project files · All');
  const segWords = (h) => [...h.matchAll(/data-kit-seg="[^"]+">([^<]+)</g)].map((m) => m[1]).join(' · ');
  ok(segWords(p) === 'All · Entities · Concepts · Summaries · Wiki · Project files · All' && !/Context|Memory/.test(segWords(s)),
    'no control says "Context" or "Memory" for the lens (v4.3.0 KNOWN item)', segWords(p));
  ok(['Page', 'Type', 'Path', 'Links in', 'Links out', 'Size', 'Changed'].every((w) => words(p).includes(w)), 'Pro\'s columns: Page · Type · Path · Links in · Links out · Size · Changed');
  ok(/data-kit-sort="linksIn"/.test(p) && /aria-sort="ascending"/.test(p), 'the columns sort (the sorted head says so)');
  const hid = P.pagesPanel(pagesModel(true, { hiddenColumns: ['path', 'size'] }));
  ok(!/data-kit-sort="path"/.test(hid) && !/data-kit-sort="size"/.test(hid) && /data-kit-sort="page"/.test(hid), 'the Columns picker hides columns; Page always stays');
  ok(/id="dm-cols"/.test(p) && !/id="dm-cols"/.test(s), 'the Columns picker is Pro\'s');
  ok(words(s).includes('Showing 150 of 3,527') && /id="dm-browse-more"[^>]*>Show 150 more</.test(s), 'paging as before: "Showing 150 of 3,527 · Show 150 more"');
  ok(words(s).includes('This list is incomplete.') && words(p).includes('This list is incomplete.'), 'the incomplete-list warning is in both modes');
  const r = M.proPageRow(entries[0], NOW);
  ok(r.cells.size.text === '745 bytes' && r.cells.size.sort === 745 && r.cells.changed.text === '1 hr ago', 'Pro\'s figures through format.js, sorting by the number', JSON.stringify(r.cells));
  ok(M.proPageRow({ path: 'concepts/x.md', folder: 'concepts' }, NOW).cells.linksIn.text === '—', 'an unread figure is "—", never 0');
  ok(M.proProjectFileRow(memory[0], NOW).cells.type === 'brief', 'a project file is a row of the same table under the Project files lens');
  ok(Array.isArray(M.filterProjectFiles(undefined, '')) && M.filterProjectFiles(undefined, 'x').length === 0, 'an older server with no project files: an empty list, never a throw');
  ok(M.filterPages(entries, 'ada', 'all').length === 1 && M.filterPages(entries, '', 'concepts').length === 1, 'search and type filter');
  ok(M.simplePageRow(entries[1]).meta === 'Idea' && M.simplePageRow(entries[0]).meta === 'Person or thing', 'Simple says a page\'s kind in plain words');
  const empty = P.pagesPanel(pagesModel(false, { rows: [], emptyWords: 'No pages yet. Add a source and its pages appear here.' }));
  ok(words(empty).includes('No pages yet.'), 'an empty domain\'s Pages says what to do');
  const err = P.pagesPanel({ pro: false, state: 'error', error: 'EACCES', active: true });
  ok(/role="alert"/.test(err) && /data-dm-act="pages-retry"/.test(err), 'a failed read is an error notice with Try again');
}

section('§5 NEVER-HIDE, tab by tab (D1)');
// One fixture world, rendered by the same functions in both modes. Hosted
// panels (Add, Health, Shared Brain) are composed by code that never asks
// which mode is on — proven below — so the same markup stands for both.
const HOSTED = {
  add: '<section class="dm-fold dm-sources"><div class="kit-notice kit-notice-attention" role="status"><p class="kit-notice-title">This source looks like one you already added.</p></div><p class="ai-run">Runs on Flash Lite 3.5 · ≈$0.001</p></section>',
  health: '<section class="dm-section dm-health"><div class="kit-notice kit-notice-error" role="alert"><p class="kit-notice-title">Could not repair 2 pages.</p></div><span class="hr-outcome">Repaired 3 links.</span></section>',
  shared: '<section class="dm-fold dm-shared"><div class="kit-notice kit-notice-attention" role="status"><p class="kit-notice-title">2 pages were skipped.</p></div></section>',
};
const projectsModel = { state: 'ready', rows: [{ id: 'project:exhibit-site', title: 'exhibit-site', meta: 'Brief written · last save 1 hr ago', index: 0 }], canWrite: true,
  notes: ['This server can list projects but not change them.'], active: true };
function tabsFor(pro) {
  const items = M.domainTabItems({ hasProjects: true, inShared: true, counts: { pages: 3, toLookAt: 2, projects: 1 } });
  const out = {};
  for (const t of items.filter((x) => !x.pro || pro)) {
    if (t.id === 'pages') out.pages = P.pagesPanel(pagesModel(pro));
    else if (t.id === 'projects') out.projects = P.projectsPanel(projectsModel);
    else if (t.id === 'files') out.files = P.filesPanel({ state: 'ready', rows: M.fileRows({ raw: [{ area: 'raw', name: 'a.pdf', bytes: 10, changedAt: null }] }, NOW), notes: ['Original sources stay on the computer that added them; they are not synced.'], active: true });
    else out[t.id] = HOSTED[t.id];
  }
  out.header = head(pro, 'pages');
  return out;
}
{
  const PRO_ONLY = ['files'];
  const faults = pageParityFaults({ simpleTabs: tabsFor(false), proTabs: tabsFor(true), proOnly: PRO_ONLY });
  ok(faults.length === 0, 'every warning, refusal, cost and outcome Pro shows is on a Simple tab', faults.join('\n'));
  ok(words(tabsFor(false).pages).includes('This list is incomplete.') && words(tabsFor(false).projects).includes('This server can list projects but not change them.'),
    'CONTROL: the fixture really carries never-hide items on Simple\'s tabs');
  const planted = { ...tabsFor(true), files: tabsFor(true).files + '<div class="kit-notice kit-notice-error" role="alert"><p class="kit-notice-title">Only in Files</p></div>' };
  const caught = pageParityFaults({ simpleTabs: tabsFor(false), proTabs: planted, proOnly: PRO_ONLY });
  ok(caught.some((f) => /Pro-only tab "files" holds a never-hide item/.test(f)), 'a notice planted in the Pro-only Files tab is caught', caught.join('\n'));
  const plantedPages = { ...tabsFor(true), pages: tabsFor(true).pages + '<div class="kit-notice kit-notice-attention" role="status"><p class="kit-notice-title">Pro pages only</p></div>' };
  ok(pageParityFaults({ simpleTabs: tabsFor(false), proTabs: plantedPages, proOnly: PRO_ONLY }).length === 1, 'a warning only Pro\'s Pages draws is caught');
  // AMENDMENT (builder): the Files tab's OWN read failure is the one notice a
  // Pro-only tab holds — it is about a list Simple never reads. Pinned by name
  // so nothing else can join it.
  const filesErr = P.filesPanel({ state: 'error', error: 'EACCES', active: true });
  ok(words(filesErr).includes('Could not list this domain’s files.'), 'the Files tab says when its own list cannot be read');
  // The panels Pro does not change are drawn by code that never asks the mode.
  const dm = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
  const fnBody = (name) => {
    const i = dm.search(new RegExp('^(?:async )?function ' + name + '\\(', 'm'));
    if (i < 0) return null;
    let d = 0; let j = dm.indexOf('{', dm.indexOf(')', i));
    for (; j < dm.length; j++) { if (dm[j] === '{') d++; else if (dm[j] === '}' && --d === 0) break; }
    return dm.slice(i, j + 1);
  };
  for (const name of ['renderHealthPanel', 'renderReviewPanel', 'renderLifecycleCard', 'renderBanner', 'renderProjectLifecycleCard', 'renderCopyOutcome', 'renderKnowledgeNotice', 'healthSection', 'renderDecisionLane', 'renderFreeLane', 'renderAiLane', 'renderConfirmCard']) {
    const b = fnBody(name);
    ok(b !== null && !/\bisPro\(|\bpro\b/.test(b.replace(/data-never-pro/g, '')), name + ' never asks which mode is on (its warnings, costs and outcomes are the same in both)', b === null ? 'function gone' : '');
  }
  // v4.7.0 (CONTRACT-sharedbrain-v470): views/shared.js LEFT this list. The
  // Shared Brain tab is rebuilt on the kit with two layouts (Pro adds the
  // figure strip, the members table and the admin's tools, P5-D7), so it asks
  // the mode by design; its never-hide parity is pinned over the REAL render in
  // both modes by scripts/test-shared-brain-behaviour.js (retired pin, by name:
  // "views/shared.js (hosted) never asks which mode is on").
  for (const f of ['ingest.js', 'health-review.js', 'health-family.js', 'health-compare.js']) {
    let src = readFileSync(join(ROOT, 'src/public/next/views', f), 'utf8');
    // v4.4.0 (REVIEW-screen-v440 item 1): ingest.js asks the mode in ONE
    // place — the typical run line's WORDS (tokens are a Pro word) — plus the
    // import and the repaint subscription. Its parity (the cost in both modes)
    // is pinned by scripts/test-domain-behaviour.js §A. Nowhere else.
    if (f === 'ingest.js') {
      const i = src.indexOf('function typicalRunLineHtml(');
      const j = src.indexOf('\n}\n', i);
      ok(i > 0 && j > i, 'ingest.js: the one mode question is typicalRunLineHtml');
      src = src.slice(0, i) + src.slice(j + 3);
      src = src.replace("import { isPro, onProChange } from '../shared/pro.js';", '').replace(/onProChange\(/g, '');
    }
    ok(!/shared\/pro\.js|\bisPro\(/.test(src), 'views/' + f + ' (hosted) never asks which mode is on');
  }
  // The column keeps its shape in both modes: every panel is always a child.
  const rm = fnBody('renderMain');
  ok(rm && /\+\n\s*pagesPanelHtml\(on\('pages'\)\) \+/.test(rm) && /\+\n\s*filesPanelHtml\(on\('files'\)\) \+/.test(rm) && /projectsPanelHtml\(readonly, on\('projects'\)\)/.test(rm)
    && /id="dm-shared-fold"/.test(rm) && /<p class="dmp-quiet" hidden><\/p>/.test(rm), 'renderMain draws every panel in both modes (hidden when not selected), so a tab switch or a Pro toggle never remounts a hosted panel');
}

section('§6 THE KIT GUARD — the page\'s own classes are layout only');
{
  const dir = join(ROOT, 'src/public/next/views/domain');
  const files = readdirSync(dir).filter((f) => /\.(js|css)$/.test(f));
  ok(['page.js', 'model.js', 'domain.css'].every((f) => files.includes(f)), 'the three modules exist', files);
  const FORBIDDEN = /^dmp-[a-z0-9-]*(row|chip|pill|badge|tag|note|notice|warn|alert|table|cell|th|td|fold|summary|details|status|dot|tab)(-|$)/;
  const own = new Set();
  for (const f of files) for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/\bdmp-[a-z0-9-]+/g)) own.add(m[0]);
  const bad = [...own].filter((c) => FORBIDDEN.test(c));
  ok(bad.length === 0, 'no dmp- class names a row, chip, notice, table, fold, tab or status (' + own.size + ' checked)', bad.join(', '));
  const page = readFileSync(join(dir, 'page.js'), 'utf8');
  const literal = [...page.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split("'")[0].split(/\s+/)).filter((c) => /^[a-z][a-z0-9-]*$/.test(c));
  const stray = [...new Set(literal.filter((c) => !/^dmp-/.test(c) && !/^btn(-|$)/.test(c)))];
  ok(stray.length === 0, 'page.js writes no class outside its layout set and the buttons (kit parts come from the kit\'s calls)', stray.join(', '));
  const css = readFileSync(join(dir, 'domain.css'), 'utf8');
  ok(!/(^|[\s,}])\.(?:kit|dm|cur)-/m.test(css), 'domain.css restyles no kit-, dm- or cur- class');
  const rendered = Object.values(tabsFor(true)).concat(Object.values(tabsFor(false))).filter((h) => !Object.values(HOSTED).includes(h)).join('')
    + P.projectsPanel({ ...projectsModel, manageFor: 'exhibit-site', manageHtml: '' });
  const KNOWN = /^(kit-|dmp-|btn|visually-hidden$|is-|tx-|xp$|xp-|cur-sb-dot|cur-ov|cur-group$|cur-group-title$|cur-eyebrow$|lb|kit$)/;  // cur-group/cur-eyebrow: renderOverview's own (KIT_CLASSES)
  const classes = [...new Set([...rendered.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))];
  const odd = classes.filter((c) => !KNOWN.test(c));
  ok(odd.length === 0, 'the rendered page uses only kit, dmp- layout, button and listbox classes (' + classes.length + ' checked)', odd.join(', '));
}

section('§7 the "···" menu');
{
  const plain = P.domainMenuOptions({ offerProject: true, offerShared: true }).map((o) => o.value);
  ok(JSON.stringify(plain) === '["rename","project-new","join-shared","start-shared","delete"]', 'Rename · New project · Join a Shared Brain · Start a new Shared Brain (v4.7.0, P5-D8) · Delete', plain);
  const drawn = P.domainMenuOptions({}).map((o) => o.value);
  ok(JSON.stringify(drawn) === '["rename","delete"]', 'with both tabs drawn, only Rename and Delete', drawn);
  ok(P.domainMenuOptions({ mirror: true }).some((o) => o.value === 'rename') && P.domainMenuOptions({ mirror: true }).some((o) => o.value === 'delete'),
    'a mirror keeps Rename and Delete, as the old header drew them');
  ok(P.domainMenuOptions({ offerProject: true }).every((o) => o.action === true), 'every row is an action row (the menu holds no value)');
}

section('§8 the panel marker');
{
  const a = P.asPanel('<section class="dm-section dm-health"><p>x</p></section>', 'health', false);
  ok(/^<section data-dm-panel="health" id="dmt-panel-health" role="tabpanel" aria-labelledby="dmt-tab-health" tabindex="-1" hidden class="dm-section dm-health">/.test(a), 'asPanel marks the first tag, keeps the section\'s classes, hides the unselected tab', a);
  const host = P.panelAttrs('add', true);
  ok(!/\bid=/.test(host) && /aria-labelledby="dmt-tab-add"/.test(host) && !/hidden/.test(host), 'a hosted panel keeps its own id (never renamed); the selected one is shown');
  ok(P.asPanel('', 'health', true) === '', 'nothing in, nothing out');
  ok(P.moreInProLine(true) === '' && /data-dm-act="pro-on"/.test(P.moreInProLine(false)), 'the quiet "More in Pro" line is Simple\'s, with its one door');
  const proj = P.projectsPanel({ ...projectsModel, manageFor: 'exhibit-site', manageHtml: '<button class="btn btn-secondary btn-xs" data-proj-rename="exhibit-site">Rename</button>' });
  ok(/aria-expanded="true"/.test(proj) && /data-proj-rename="exhibit-site"/.test(proj), 'Projects: a row\'s Manage opens today\'s controls under it');
  ok(/id="dm-proj-new-btn"/.test(P.projectsPanel(projectsModel)) && !/id="dm-proj-new-btn"/.test(P.projectsPanel({ ...projectsModel, canWrite: false })), 'New project is offered only where it can be written');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('FAIL'); process.exit(1); }
