#!/usr/bin/env node
/**
 * test-domain-page.js — OFFLINE. The Domain page on the kit: the real model
 * (views/domain/model.js) and the real kit markup (views/domain/page.js), in
 * plain Node, in both modes. Rebuilt for "Your brain" (owner decisions B-1,
 * B-2, B-3, B-19, B-20; 2026-12-02) — the tab order, opening tab, Goes to
 * line and detail panels are pinned in scripts/test-your-brain-domain.js.
 *
 *   §1 the tabs: Add · Pages · Health in BOTH modes; a mirror has no Add;
 *      Pages carries its page count, Health ◆ N only when choices wait
 *   §2 the ONE state line and the health marker, from real state; every
 *      figure through shared/format.js
 *   §3 the header: brain kicker, the dot + name + ⓘ, the state line, Ask
 *      ‹domain› (SECONDARY, B-19) and "···"; no figure strip; no PRO marks
 *   §4 Pages: the picture (what it holds, sources added), the kind chips, the
 *      rows (kind tag, a Source's original file, one fact, age), Pro's table,
 *      Domain files (Pro), paging words
 *   §5 NEVER-HIDE, panel by panel (pageParityFaults), with a planted-notice
 *      cross-check; and the panels Pro does not change are drawn by code that
 *      never asks which mode is on
 *   §6 THE KIT GUARD: the page's own classes are layout only
 *   §7 the "···" menu
 *   §8 the panel markers: tab panels and detail panels
 *
 * Every guard here is proven by mutation (see the build report).
 */
import './test-helpers/format-globals.js';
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

section('§1 the tabs');
{
  const plain = M.domainTabItems({ counts: { pages: 3527, choices: 21, lastAdded: '2026-11-27', mark: M.healthMark({ n: 21 }) } }, NOW);
  ok(JSON.stringify(plain.map((t) => t.id)) === '["add","pages","health"]', 'Add · Pages · Health, in that order (B-1)', plain.map((t) => t.id));
  const mirror = M.domainTabItems({ readonly: true, counts: { pages: 5 } });
  ok(JSON.stringify(mirror.map((t) => t.id)) === '["pages","health"]', 'a read-only copy has no Add tab (ingest refuses a read-only copy)');
  ok(plain.find((t) => t.id === 'add').panelId === 'dm-sources-fold', 'Add controls the hosted Add a source panel by its own id');
  ok(plain.find((t) => t.id === 'pages').state === '3,527 pages' && plain.find((t) => t.id === 'pages').count === undefined, 'Pages says its page count under its name, once (v4.24.0)');
  ok(M.domainTabItems({ counts: { pages: 23, sources: 4 } }).find((t) => t.id === 'pages').state === '23 pages from 4 sources', '…and from how many sources');
  ok(plain.find((t) => t.id === 'add').state === 'Last source yesterday' && M.domainTabItems({ counts: { pages: 0 } })[0].state === 'No source yet', 'Add says when the last source came');
  const hs = (c) => M.domainTabItems({ counts: { pages: 3, ...c } }, NOW).find((t) => t.id === 'health').state;
  ok(hs({ choices: 1, mark: M.healthMark({ n: 1 }), checks: '8 checks, 7 clear' }) === '8 checks, 7 clear' && hs({ choices: 2, mark: M.healthMark({ n: 2, stale: true }) }) === '2 choices wait at the last check'
    && hs({ choices: null, mark: M.healthMark({ n: null }) }) === 'Not checked yet', 'Health says the checks when their report is in hand, else what the last one found, else that there was none');
  ok(/snoozed until/.test(hs({ choices: 2, choicesSnoozed: true, checks: '8 checks, 7 clear', mark: M.healthMark({ n: 2, snoozedUntil: '2099-01-01T00:00:00Z' }) })), 'a snoozed need says until when, whatever else is known');
  ok(plain.find((t) => t.id === 'health').need === 21 && plain.find((t) => t.id === 'health').count === undefined, 'Health carries ◆ N (need), never the grey count');
  ok(M.domainTabItems({ counts: { pages: 5, choices: null } }).find((t) => t.id === 'health').need === undefined, 'an unchecked Health has no badge (never a made-up 0)');
  ok(M.domainTabItems({ counts: { pages: 5, choices: 0 } }).find((t) => t.id === 'health').need === undefined, 'no choices waiting: no badge');
  const strip = (await import('../src/public/next/shared/tabs.js')).tabs({ id: M.DOMAIN_TABS_ID, label: 'Domain', items: plain, active: 'pages' });
  ok(/aria-controls="dm-sources-fold"/.test(strip) && /aria-controls="dmt-panel-pages"/.test(strip), 'the strip points each tab at its panel (hosted ids kept)');
  ok((strip.match(/role="tab"/g) || []).length === 3, 'the strip draws exactly three tabs', strip);
  ok(M.DETAIL_IDS.join() === 'projects' && !M.DOMAIN_TAB_IDS.includes('shared') && !M.DOMAIN_TAB_IDS.includes('projects') && !M.DOMAIN_TAB_IDS.includes('files'),
    'Projects is a detail panel, never a tab; Shared Brain is neither (Team\'s brain since the integration, 2026-12-02); Files is gone (B-2, B-3)');
}

section('§2 the one state line and the health marker');
{
  ok(M.domainStateLine({ pages: 312 }) === '', 'no line when the tabs say it all (v4.24.0: a figure stands once)');
  ok(M.domainStateLine({ pages: 0 }) === 'No pages yet · add a source to start', 'an empty domain says what to do');
  ok(M.domainStateLine({ pages: null }) === 'Reading this domain…', 'an unknown count says it is being read, never 0');
  ok(/read-only copy of a Shared Brain/i.test(M.domainStateLine({ pages: 6, mirror: true })) && /No pages yet · a read-only copy/.test(M.domainStateLine({ pages: 0, mirror: true })), 'a read-only copy says it is one');
  ok(JSON.stringify(M.healthMark({ n: 3 })) === '{"kind":"needs-you","word":"3 choices wait"}', 'choices waiting: ◆ "3 choices wait"');
  ok(M.healthMark({ n: 1 }).word === '1 choice waits', 'singular: "1 choice waits"');
  ok(JSON.stringify(M.healthMark({ n: 0 })) === '{"kind":"ready","word":"Healthy"}', 'none: ✓ "Healthy"');
  ok(JSON.stringify(M.healthMark({ n: null })) === '{"kind":"off","word":"Health not checked yet"}', 'not checked: ○ "Health not checked yet" (never "Healthy")');
  // Fix round A (audit M2): "Healthy" only with no choice AND no free repair;
  // free repairs alone are a neutral count, never ◆.
  ok(JSON.stringify(M.healthMark({ n: 0, free: 1 })) === '{"kind":"off","word":"1 free repair"}', 'free repairs alone: ○ "1 free repair" — never "Healthy", never ◆');
  ok(JSON.stringify(M.healthMark({ n: 0, free: 3, stale: true })) === '{"kind":"off","word":"3 free repairs at the last check"}', '…plural, and a stale one says so');
  ok(M.healthMark({ n: 2, free: 5 }).kind === 'needs-you' && M.healthMark({ n: 2, free: 5 }).word === '2 choices wait', 'choices and free repairs: ◆ counts the choices only');
  ok(M.healthMark({ n: 4, stale: true }).word === '4 choices wait at the last check' && M.healthMark({ n: 0, stale: true }).word === 'Healthy at the last check',
    'a count from a check made before the wiki changed says "at the last check"');
  for (const f of ['model.js', 'page.js']) {
    const src = readFileSync(join(ROOT, 'src/public/next/views/domain', f), 'utf8');
    ok(!/toLocaleString|toFixed\(|\/ ?1024|\/ ?1000\b/.test(src), f + ' formats no figure itself (shared/format.js only)');
  }
}

section('§3 the header');
const items = M.domainTabItems({ counts: { pages: 23, choices: 3, lastAdded: '2026-11-14', checks: '8 checks, 5 clear' } }, NOW);
const head = (tab, extra) => P.renderDomainHeader({ title: 'Early <Computing>', identityDot: 'cur-sb-dot-2',
  stateLine: '',
  goesTo: M.goesToModel({ brains: [{ id: 'c1', name: 'Lab Notes', pending: 23 }], projects: 2 }),
  menuHtml: '<span class="lb"><button class="lb-btn" id="dm-more">···</button></span>', items, tab, ...(extra || {}) });
{
  const s = head('pages');
  ok(/<h1 class="kit-op-title">Early &lt;Computing&gt;<\/h1>/.test(s), 'the title is the domain\'s name, escaped');
  ok(/data-brain="you"/.test(s) && /Your brain<\/span>[\s\S]*Domains<\/span>/.test(s), 'the brain kicker: Your brain / Domains');
  ok(/kit-op-title-row"><span class="cur-sb-dot cur-sb-dot-2"/.test(s), 'the domain\'s identity dot leads the title (its RECORDED slot)');
  ok(/data-explainer="domains\.page"/.test(s), 'the ⓘ after the name (domains.page)');
  ok(!/kit-op-status/.test(s) && (words(s).match(/23 pages(?! to send)/g) || []).length === 1 && /Last source 2 weeks ago/.test(words(s)) && /8 checks, 5 clear/.test(words(s)), 'the pages, the last source and Health stand once, under their tabs', words(s));
  ok(/kit-tabs-live[^>]*data-brain="you"/.test(s) && /data-kit-tab="health"[\s\S]*kit-count-need[\s\S]*3[\s\S]*choices wait/.test(s), 'the bar wears Your brain\'s colour; Health is amber only because choices wait');
  ok(/id="dm-ask-btn"[^>]*>[\s\S]*Ask Early &lt;Computing&gt;</.test(s) && /data-kit-btn="secondary"[^>]*id="dm-ask-btn"|id="dm-ask-btn"[^>]*data-kit-btn="secondary"/.test(s),
    'Ask ‹domain› is a SECONDARY header button (B-19)');
  ok(!/btn-primary/.test(s), 'the header holds no primary (P7-10: the primary is chosen inside the tab)');
  ok(/id="dm-more"/.test(s), 'the "···" menu sits beside it');
  ok(!/cur-ov/.test(s) && !/data-viz/.test(s), 'no figure strip and no picture above the tabs (P7-5)');
  ok(s.indexOf('dmp-goes') > s.indexOf('kit-op-title') && s.indexOf('dmp-goes') < s.indexOf('role="tablist"'), 'Goes to sits between the title and the tabs');
  ok(!/<details/.test(s), 'no fold in the header');
  ok(!/[①②③④⑤]/.test(s), 'no numbered section');
  ok(/data-explainer="domains\.page-mirror"/.test(head('pages', { readonly: true })), 'a read-only copy\'s ⓘ explains a read-only copy');
}

section('§4 Pages');
const entries = [
  { path: 'entities/ada-lovelace.md', slug: 'ada-lovelace', folder: 'entities', title: 'Ada Lovelace', bytes: 745, changedAt: new Date(NOW - 3600e3).toISOString(), linksIn: 4, linksOut: 4, sourcesIn: 2 },
  { path: 'concepts/algorithm.md', slug: 'algorithm', folder: 'concepts', title: 'Algorithm', bytes: 402, changedAt: new Date(NOW - 86400e3 * 9).toISOString(), linksIn: 3, linksOut: 2, sourcesIn: 0 },
  { path: 'summaries/src.md', slug: 'src', folder: 'summaries', title: 'Retry Storms', bytes: 6100, changedAt: new Date(NOW - 86400e3 * 2).toISOString(), linksIn: 0, linksOut: 9, sourcesIn: 0, source: 'retry-storms.pdf' },
];
const memory = [{ kind: 'brief', project: 'exhibit-site', path: 'state/exhibit-site/project.md', title: 'exhibit-site · Standing brief', savedAt: new Date(NOW - 3600e3).toISOString(), bytes: 900 }];
const buckets = M.weekBuckets([{ date: '2026-11-26', n: 2 }, { date: '2026-11-10', n: 1 }], NOW);
const picture = (table) => ({ parts: M.holdsParts({ entities: 141, concepts: 118, summaries: 53 }), buckets, barsLine: M.sourcesLine(buckets, '2026-11-26', NOW), sizeLine: table ? '2.4 MB of pages' : null });
const pagesModel = (table, extra) => ({
  view: table ? 'table' : 'rows', state: 'ready', active: true, filter: '', kind: 'all', lens: 'wiki', picture: picture(table), counts: M.kindCounts(entries),
  rows: table ? entries.map((e) => M.tablePageRow(e, NOW)) : M.sortPagesForList(entries).map((e) => M.pageRowModel(e, NOW)),
  shownLine: M.showingLine(150, 3527), more: '150', truncated: true,
  sortBy: { id: 'page', dir: 'asc' }, hiddenColumns: [], columnsMenuHtml: table ? '<span class="lb"><button class="lb-btn" id="dm-cols">Columns</button></span>' : '',
  ...(extra || {}),
});
{
  const s = P.pagesPanel(pagesModel(false));
  const p = P.pagesPanel(pagesModel(true));
  ok(/class="kit-row/.test(s) && !/kit-table/.test(s), 'Rows: kit rows, no table');
  ok(/kit-table/.test(p) && !/class="kit-row /.test(p), 'Table: a kit table');
  ok(/<input type="search"[^>]*id="dm-browse-filter"/.test(s) && /id="dm-browse-filter"/.test(p), 'both views draw the search field');
  ok([s, p].every((h) => /data-kit-segmented="dm-view"[\s\S]*data-kit-seg="rows"[\s\S]*data-kit-seg="table"/.test(h)) && /aria-checked="true"[^>]*data-kit-seg="rows"/.test(s) && /aria-checked="true"[^>]*data-kit-seg="table"/.test(p),
    '★ Rows or Table: a choice on the page, for everyone');
  // The picture: in both views, above the list.
  for (const [mode, h] of [['Rows', s], ['Table', p]]) {
    ok(/data-viz="stack"/.test(h) && /data-viz="bars"/.test(h) && h.indexOf('data-viz="stack"') < h.indexOf('dm-browse-filter'), mode + ': the picture (what it holds, sources added) sits above the list');
    ok(/What it holds/.test(words(h)) && /Sources added · 12 weeks/.test(words(h)), mode + ': both cells name what they show');
  }
  ok(['Entities', 'Concepts', 'Summaries'].every((w) => new RegExp(w + ' <span class="kit-stack-lg-v"></span>').test(s)) && /Entities: 141 pages/.test(s),
    'what it holds: the parts named; the counts are on the chips under it and in the text alternative');
  ok(words(s).includes('3 sources in 12 weeks · newest 2 days ago'), 'sources added: "N sources in 12 weeks · newest …" (every figure with its unit)', words(s).slice(0, 400));
  ok(words(p).includes('2.4 MB of pages') && !words(s).includes('2.4 MB'), 'the table adds the pages\' size to the picture');
  const oneWeek = P.pagesPanel(pagesModel(false, { picture: { ...picture(false), buckets: M.weekBuckets([{ date: '2026-11-26', n: 2 }], NOW) } }));
  ok(/data-viz="stack"/.test(oneWeek) && !/data-viz="bars"|Sources added/.test(oneWeek), '★ one week with sources is nothing to compare: no bars');
  // The chips: ONE set of words in both views.
  const chipWords = (h) => [...h.matchAll(/data-kit-filter="([^"]+)"/g)].map((m) => m[1]).join(',');
  ok(chipWords(s) === 'all,entities,concepts,summaries,files' && chipWords(p) === 'all,entities,concepts,summaries,files', 'chips: All · Entities · Concepts · Summaries · Domain files', chipWords(s) + ' / ' + chipWords(p));
  ok(/data-kit-filter="all" aria-pressed="true">All <span class="kit-count">3</.test(s) && /data-kit-filter="summaries" aria-pressed="false">Summaries <span class="kit-count">1</.test(s),
    'each chip carries its count; All is pressed');
  ok(['Entities', 'Concepts', 'Summaries'].every((w) => words(p).includes(w)) && !/People &amp; things|People & things|\bIdeas\b/.test(words(p).replace(/Domain files/, '')),
    'the table uses the same words (one name per thing): Entities · Concepts · Summaries, never People & things · Ideas');
  // The rows.
  const srcRow = (/<div class="kit-row[^"]*" data-kit-row="page:summaries\/src\.md">[\s\S]*?<\/div>/.exec(s) || [''])[0];
  ok(/kit-tag">Summary</.test(srcRow) && /kit-tag kit-tag-mono">retry-storms\.pdf</.test(srcRow), 'a Summary row shows its kind tag and its ORIGINAL file (B-2)', srcRow.slice(0, 600));
  ok(/links to 9 pages/.test(srcRow) && /2 days ago/.test(srcRow), '…one fact with its unit ("links to 9 pages") and its age');
  ok(/from 2 sources/.test(s) && /3 links in/.test(s), 'a page says "from N sources" when sources link to it, else "N links in"');
  ok(!/kit-tag-dot/.test(s), 'no type hue in the rows: the kind tags are neutral (B-20)');
  ok(s.indexOf('Ada Lovelace') < s.indexOf('Retry Storms') && s.indexOf('Retry Storms') < s.indexOf('Algorithm'), 'Rows lists newest first when every page carries its clock');
  ok(JSON.stringify(M.sortPagesForList([{ title: 'b' }, { title: 'a', changedAt: '2026-01-01T00:00:00Z' }]).map((e) => e.title)) === '["a","b"]'
    && JSON.stringify(M.sortPagesForList([{ title: 'b' }, { title: 'a' }]).map((e) => e.title)) === '["a","b"]', 'without every clock, by title');
  const bare = M.pageRowModel({ path: 'concepts/x.md', folder: 'concepts', title: 'X' }, NOW);
  ok(bare.fact === null && bare.age === null && bare.source === null, 'a page with no figures says none (never a made-up 0)');
  // v4.11.1 (gate #12) — the row time says what it is; the chip word; the tag under a type chip.
  ok(/<span class="dmp-age">changed 2 days ago<\/span>/.test(srcRow) && /<span class="dmp-age">changed 1 hour ago<\/span>|<span class="dmp-age">changed 1 hr ago<\/span>|<span class="dmp-age">changed [^<]+<\/span>/.test(s)
    && [...s.matchAll(/<span class="dmp-age">([^<]+)<\/span>/g)].every((m) => /^changed /.test(m[1])), 'H: every row\'s time reads "changed ‹age›" (the page file changed), never a bare age', srcRow.slice(0, 400));
  {
    const gt = P.goesToLine(M.goesToModel({ brains: [], projects: 2 }));
    ok(/<span>2 projects<\/span><span class="dmp-goes-chev" aria-hidden="true">›<\/span>/.test(gt) && !/read by/.test(gt), 'H: the "Goes to" chip word reads "2 projects ›" (never "read by 2 projects")', gt);
    ok(/<span>1 project<\/span>/.test(P.goesToLine(M.goesToModel({ projects: 1 }))), 'H: …"1 project" for one');
  }
  for (const [id, word] of [['entities', 'Entity'], ['concepts', 'Concept'], ['summaries', 'Summary']]) {
    const only = entries.filter((e) => e.folder === id);
    const h = P.pagesPanel(pagesModel(false, { kind: id, rows: only.map((e) => M.pageRowModel(e, NOW)) }));
    const hp = P.pagesPanel(pagesModel(true, { kind: id, rows: only.map((e) => M.tablePageRow(e, NOW)) }));
    ok(!new RegExp('kit-tag">' + word + '<').test(h) && /kit-row/.test(h), 'H: under the "' + id + '" chip the rows draw no "' + word + '" type tag');
    ok(!/data-col="type"|>Type</.test(hp.replace(/data-kit-filter[^>]*>/g, '')), 'H: …and the table draws no Type column under it');
  }
  ok(/kit-tag">Entity</.test(s) && /kit-tag">Concept</.test(s) && /kit-tag">Summary</.test(s), 'H CONTROL: under All, every row keeps its type tag');
  // v4.17.0 (SIMPLIFY #18): ONE word per kind — the glossary's, the same as the filter chips.
  ok(!/Person or thing|kit-tag">Idea<|kit-tag">Source</.test(s + p), 'one word per kind: the rows say Entity · Concept · Summary (the filters\' words), never Person or thing · Idea · Source');
  ok(/>Type</.test(P.pagesPanel(pagesModel(true))), 'H CONTROL: under All, the table keeps its Type column');
  // M2 (audit, mutation 05): the "other files" line is never hidden, in both views.
  const otherLine = M.otherFilesLine(3);
  for (const table of [false, true]) {
    const h = P.pagesPanel(pagesModel(table, { otherLine }));
    ok(/<p class="dmp-more" data-never-pro>3 other files in this domain are not in this list/.test(h), (table ? 'Table' : 'Rows') + ' draws the "other files" line');
  }
  ok(/data-kit-segmented="dm-lens"/.test(p) && ['Wiki', 'Foundations'].every((w) => words(p).includes(w)) && !/data-kit-segmented="dm-lens"/.test(s),
    'the lens is the table\'s, named plainly: Wiki · Foundations · All');
  ok(['Page', 'Type', 'Path', 'Links in', 'Links out', 'Size', 'Changed'].every((w) => words(p).includes(w)), 'the columns: Page · Type · Path · Links in · Links out · Size · Changed');
  ok(M.tablePageRow(entries[2], NOW).cells.type === 'Summary', 'the Type column says the kind in the same words (no hue)');
  ok(/data-kit-sort="linksIn"/.test(p) && /aria-sort="ascending"/.test(p), 'the columns sort (the sorted head says so)');
  const hid = P.pagesPanel(pagesModel(true, { hiddenColumns: ['path', 'size'] }));
  ok(!/data-kit-sort="path"/.test(hid) && !/data-kit-sort="size"/.test(hid) && /data-kit-sort="page"/.test(hid), 'the Columns picker hides columns; Page always stays');
  ok(/id="dm-cols"/.test(p) && !/id="dm-cols"/.test(s), 'the Columns picker is the table\'s');
  ok(words(s).includes('150 of 3,527') && /id="dm-browse-more"[^>]*>Show more</.test(s), 'paging: "150 of 3,527 · Show more" (y1)');
  ok(words(s).includes('This list is incomplete.') && words(p).includes('This list is incomplete.'), 'the incomplete-list warning is in both views');
  const r = M.tablePageRow(entries[0], NOW);
  ok(r.cells.size.text === '745 bytes' && r.cells.size.sort === 745 && r.cells.changed.text === '1 hr ago', 'the table\'s figures through format.js, sorting by the number', JSON.stringify(r.cells));
  ok(M.tablePageRow({ path: 'concepts/x.md', folder: 'concepts' }, NOW).cells.linksIn.text === '—', 'an unread figure is "—", never 0');
  ok(M.tableProjectFileRow(memory[0], NOW).cells.type === 'brief', 'a project file is a row of the same table under the Foundations lens');
  ok(Array.isArray(M.filterProjectFiles(undefined, '')) && M.filterProjectFiles(undefined, 'x').length === 0, 'an older server with no project files: an empty list, never a throw');
  ok(M.filterPages(entries, 'ada', 'all').length === 1 && M.filterPages(entries, '', 'concepts').length === 1 && M.filterPages(entries, 'storms.pdf', 'all').length === 1,
    'search (title, slug and a Source\'s file) and the kind filter');
  // Domain files (a chip).
  const files = P.pagesPanel(pagesModel(true, { kind: 'files', files: { state: 'ready', rows: M.fileRows({ schema: [{ area: 'schema', name: 'CLAUDE.md', bytes: 10, changedAt: null }], raw: [{ area: 'raw', name: 'a.pdf', bytes: 10, changedAt: null }] }, NOW), notes: ['Original sources stay on the computer that added them; they are not synced.'] } }));
  ok(/data-kit-table="dm-files"/.test(files) && /CLAUDE\.md/.test(files) && /raw\/a\.pdf/.test(files) && !/data-kit-table="dm-pages"/.test(files), 'Domain files lists CLAUDE.md, index.md, log.md and the originals (the Files tab\'s list)');
  ok(/data-kit-filter="files" aria-pressed="true"/.test(files), '…with its chip pressed');
  ok(/data-kit-table="dm-files"/.test(P.pagesPanel(pagesModel(false, { kind: 'files', files: { state: 'ready', rows: M.fileRows({ schema: [{ area: 'schema', name: 'CLAUDE.md', bytes: 10, changedAt: null }] }, NOW) } }))) && !/dm-view|dm-cols|dm-lens/.test(files), 'the same list from Rows, and no view, lens or columns to choose while it shows');
  const fErr = P.pagesPanel(pagesModel(true, { kind: 'files', files: { state: 'error', error: 'EACCES' } }));
  ok(words(fErr).includes('Could not list this domain’s files.') && /data-dm-act="files-retry"/.test(fErr), 'Domain files says when its list cannot be read, with Try again');
  const empty = P.pagesPanel(pagesModel(false, { rows: [], emptyWords: 'No pages yet. Add a source and its pages appear here.', picture: { parts: M.holdsParts({}), buckets } }));
  ok(words(empty).includes('No pages yet.') && !/data-viz="stack"/.test(empty), 'an empty domain\'s Pages says what to do, with no empty picture');
  const err = P.pagesPanel({ state: 'error', error: 'EACCES', active: true });
  ok(/role="alert"/.test(err) && /data-dm-act="pages-retry"/.test(err), 'a failed read is an error notice with Try again');
  const load = P.pagesPanel({ state: 'loading', active: true });
  ok(/aria-busy="true"/.test(load) && /kit-sk/.test(load) && words(load).includes('Reading the pages…'), 'a cold read draws a skeleton of the list, never a blank wait (P7-12)');
}

section('§5 what is always in sight, panel by panel');
const HOSTED = {
  add: '<section class="dm-fold dm-sources"><div class="kit-notice kit-notice-attention" role="status"><p class="kit-notice-title">This source looks like one you already added.</p></div><p class="ai-run">Runs on Flash Lite 3.5 · ≈$0.001</p></section>',
  health: '<section class="dm-section dm-health"><div class="kit-notice kit-notice-error" role="alert"><p class="kit-notice-title">Could not repair 2 pages.</p></div><span class="hr-outcome">Repaired 3 links.</span></section>',
  shared: '<section class="dm-fold dm-shared"><div class="kit-notice kit-notice-attention" role="status"><p class="kit-notice-title">2 pages were skipped.</p></div></section>',
};
const projectsModel = { state: 'ready', rows: [{ id: 'project:exhibit-site', title: 'exhibit-site', meta: 'Brief written · last save 1 hr ago', index: 0 }], canWrite: true,
  notes: ['This server can list projects but not change them.'], active: true, backTo: 'Pages' };
function panelsFor(table) {
  return {
    header: head('pages'),
    add: HOSTED.add, pages: P.pagesPanel(pagesModel(table)), health: HOSTED.health,
    'detail:projects': P.projectsPanel(projectsModel), 'detail:shared': HOSTED.shared,
  };
}
{
  const faults = pageParityFaults({ simpleTabs: panelsFor(false), proTabs: panelsFor(true), proOnly: [] });
  ok(faults.length === 0, 'every warning, refusal, cost and outcome Table shows is in Rows too', faults.join('\n'));
  ok(words(panelsFor(false).pages).includes('This list is incomplete.') && words(panelsFor(false)['detail:projects']).includes('This server can list projects but not change them.'),
    'CONTROL: the fixture really carries never-hide items on the panels');
  const plantedPages = { ...panelsFor(true), pages: panelsFor(true).pages + '<div class="kit-notice kit-notice-attention" role="status"><p class="kit-notice-title">Table only</p></div>' };
  ok(pageParityFaults({ simpleTabs: panelsFor(false), proTabs: plantedPages, proOnly: [] }).length === 1, 'CONTROL: a warning only the table draws is caught');
  const dm = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
  const fnBody = (name) => {
    const i = dm.search(new RegExp('^(?:async )?function ' + name + '\\(', 'm'));
    if (i < 0) return null;
    let d = 0; let j = dm.indexOf('{', dm.indexOf(')', i));
    for (; j < dm.length; j++) { if (dm[j] === '{') d++; else if (dm[j] === '}' && --d === 0) break; }
    return dm.slice(i, j + 1);
  };
  const asks = ['domains.js', 'domains.css', 'ingest.js', 'ingest.css', 'health-review.js', 'health-compare.js', 'health-family.js']
    .concat(readdirSync(join(ROOT, 'src/public/next/views/domain')).map((f) => 'domain/' + f))
    .filter((f) => /\bisPro\b|onProChange|shared\/pro\.js|data-pro\b|data-detail=|uiDetail/.test(readFileSync(join(ROOT, 'src/public/next/views', f), 'utf8')));
  // v4.24.0 (owner, lost/LIST.md 10): the list beside the domains says in Pro what was written last in each. That one line of domains.js asks, and paints again when the switch moves.
  const list = (readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8').match(/\bisPro\(\)/g) || []).length;
  ok(asks.join() === 'domains.js' && list === 1, '★ one version of a domain: only the list’s line of what was written last reads the switch', asks.join(', ') + ' · ' + list);
  // The column keeps its shape: every panel is always a child.
  const rm = fnBody('renderMain');
  ok(rm && /\+\n\s*pagesPanelHtml\(on\('pages'\)\) \+/.test(rm) && /projectsPanelHtml\(readonly, detail === 'projects'\)/.test(rm)
    && !/id="dm-shared-fold"/.test(rm) && !/filesPanelHtml/.test(rm),
    'renderMain draws every panel (hidden when not shown), so a tab switch or a detail panel never remounts a hosted panel');
}

section('§6 THE KIT GUARD — the page\'s own classes are layout only');
{
  const dir = join(ROOT, 'src/public/next/views/domain');
  const own = ['page.js', 'model.js', 'domain.css', 'sidebar-foot.js'];
  const files = readdirSync(dir).filter((f) => own.includes(f));
  ok(own.every((f) => files.includes(f)), 'the four modules exist', files);
  const FORBIDDEN = /^dmp-[a-z0-9-]*(row|chip|pill|badge|tag|note|notice|warn|alert|table|cell|th|td|fold|summary|details|status|dot|tab)(-|$)/;
  const classes = new Set();
  for (const f of files) for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/\bdmp-[a-z0-9-]+/g)) classes.add(m[0]);
  const bad = [...classes].filter((c) => FORBIDDEN.test(c));
  ok(bad.length === 0, 'no dmp- class names a row, chip, notice, table, fold, tab or status (' + classes.size + ' checked)', bad.join(', '));
  const page = readFileSync(join(dir, 'page.js'), 'utf8');
  const literal = [...page.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split("'")[0].split(/\s+/)).filter((c) => /^[a-z][a-z0-9-]*$/.test(c));
  const stray = [...new Set(literal.filter((c) => !/^dmp-/.test(c) && !/^btn(-|$)/.test(c)))];
  ok(stray.length === 0, 'page.js writes no class outside its layout set and the buttons (kit parts come from the kit\'s calls)', stray.join(', '));
  const css = readFileSync(join(dir, 'domain.css'), 'utf8');
  ok(!/(^|[\s,}])\.(?:kit|dm|cur)-/m.test(css), 'domain.css restyles no kit-, dm- or cur- class');
  ok(!/--st-need/.test(css.replace(/\[data-state="needs-you"\][^{]*\{[^}]*\}/g, '')), 'domain.css takes amber ONLY under a needs-you selector');
  const rendered = Object.values(panelsFor(true)).concat(Object.values(panelsFor(false))).filter((h) => !Object.values(HOSTED).includes(h)).join('')
    + P.projectsPanel({ ...projectsModel, manageFor: 'exhibit-site', manageHtml: '' });
  const KNOWN = /^(kit-|dmp-|btn|visually-hidden$|is-|tx-|xp$|xp-|cur-sb-dot|lb|kit$)/;
  const used = [...new Set([...rendered.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))];
  const odd = used.filter((c) => !KNOWN.test(c));
  ok(odd.length === 0, 'the rendered page uses only kit, dmp- layout, button and listbox classes (' + used.length + ' checked)', odd.join(', '));
}

section('§7 the "···" menu');
{
  const plain = P.domainMenuOptions({}).map((o) => o.value);
  ok(JSON.stringify(plain) === '["rename","projects","project-new","shared","join-shared","start-shared","delete"]',
    'Rename · Projects… · New project… · Shared Brain… · Join · Start a new Shared Brain · Delete (the tasks that left the strip start here, B-3)', plain);
  const mirror = P.domainMenuOptions({ mirror: true }).map((o) => o.value);
  ok(JSON.stringify(mirror) === '["rename","projects","shared","delete"]', 'a read-only copy: Rename · Projects… · Shared Brain… · Delete', mirror);
  ok(P.domainMenuOptions({}).every((o) => o.action === true), 'every row is an action row (the menu holds no value)');
}

section('§8 the panel markers');
{
  const a = P.asPanel('<section class="dm-section dm-health"><p>x</p></section>', 'health', false);
  ok(/^<section data-dm-panel="health" id="dmt-panel-health" role="tabpanel" aria-labelledby="dmt-tab-health" tabindex="-1" hidden class="dm-section dm-health">/.test(a), 'asPanel marks the first tag, keeps the section\'s classes, hides the unselected tab', a);
  const host = P.panelAttrs('add', true);
  ok(!/\bid=/.test(host) && /aria-labelledby="dmt-tab-add"/.test(host) && !/hidden/.test(host), 'a hosted panel keeps its own id (never renamed); the selected one is shown');
  ok(P.asPanel('', 'health', true) === '', 'nothing in, nothing out');
  const sh = P.detailAttrs('projects', false);
  ok(/data-dm-detail="projects"/.test(sh) && /role="region" aria-label="Projects"/.test(sh) && / hidden$/.test(sh), 'a detail panel is a named region (no tab controls it), hidden until opened');
  ok(/id="dm-detail-projects"/.test(P.detailAttrs('projects', true)) && !/hidden/.test(P.detailAttrs('projects', true)), 'the Projects detail panel has its own id and shows when opened');
  ok(/data-dm-backline="projects"[\s\S]*data-dm-act="detail-back">‹ Back to Health</.test(P.projectsPanel({ ...projectsModel, backTo: 'Health' })), 'a detail panel opens with "‹ Back to ‹tab›"');
  const row = P.detailBackRow('shared', 'Add', false);
  ok(/data-dm-backrow="shared" hidden/.test(row) && /‹ Back to Add/.test(row), 'the hosted Shared Brain\'s back line is its own column child (the hosted fold is never re-composed)');
  const proj = P.projectsPanel(projectsModel);
  ok(!/Manage|data-proj-|data-dm-act="project-manage"/.test(proj) && /data-kit-row-open="/.test(proj) && /rename or delete it there/.test(proj), 'Projects: a row is one press to the project in Agents’ brain, where it is renamed or deleted (v4.20.0)');
  ok(/id="dm-proj-new-btn"/.test(P.projectsPanel(projectsModel)) && !/id="dm-proj-new-btn"/.test(P.projectsPanel({ ...projectsModel, canWrite: false })), 'New project is offered only where it can be written');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('FAIL'); process.exit(1); }
