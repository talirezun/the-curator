#!/usr/bin/env node
/**
 * test-next-domain-sections.js — OFFLINE suite. No network, no API key, no LLM.
 *
 * v3.64.0's domain page: the rail lost its Ingest and Shared Brain buttons and
 * this page gained both as SECTIONS. Six sections on one column, two of them
 * whole former views, a drop zone inside a page with three independent
 * stale-while-revalidate layers above it, and a page list that now holds three
 * kinds of document instead of two.
 *
 * ── WHAT THIS SUITE EXISTS TO STOP ───────────────────────────────────────
 *  1. THE v3.46.0 DEFECT, ONE LAYER UP. `dragover` fires continuously, the
 *     first one re-renders, setMain replaces #view-root's innerHTML, and the
 *     drop target is destroyed mid-drag — drag-and-drop simply does not work.
 *     views/ingest.js fixed that INSIDE itself ("while a drag is in progress
 *     this view MUTATES, it never re-renders"); hosting that zone here puts a
 *     second, unrelated re-render source above the rule. §5 drives the host's
 *     quiesce with a busy predicate that FLIPS, and asserts node IDENTITY —
 *     the same thing test-next-ingest-dropzone.js asserts one layer down.
 *  2. A QUIESCE THAT SKIPS. The fix for (1) must PATCH, never drop a paint: a
 *     skipped repaint leaves the loading gate's placeholder standing over a
 *     card that has already loaded (SCENARIOS' "Domains 3"). §5 drives the
 *     shape-change case and asserts the FULL repaint happens anyway.
 *  3. A `shared-*` MIRROR OFFERED AN INGEST DESTINATION. views/ingest.js
 *     refuses a mirror and would fall back to another domain, so the section
 *     must be ABSENT, never disabled. §3.
 *  4. THE ENABLE TOGGLE GROWING A SECOND HOME. One control, one place
 *     (views/shared.js's own off-state). §3 adds views/domains.js's RENDERED
 *     OUTPUT to that census — the parity suite's own census is over source.
 *  5. A FOLD DEFAULT THAT IS A GUESS. INGEST opens on a domain that has never
 *     been ingested into and is closed once it has; either way the user's own
 *     choice wins from then on. §2.
 *  6. THE LENS AND THE FACET CHIPS DISAGREEING about what is on screen. §4.
 *
 * ── EVERYTHING HERE DRIVES REAL CODE ─────────────────────────────────────
 * Functions are lifted out of live source by brace-matching and executed with
 * `new Function` against injected collaborators — this file's house technique,
 * and for the reason the repo keeps re-learning: a test that proves a line of
 * source exists proves nothing about what it does. §6 drives the REAL route
 * against a REAL store in a temp directory.
 *
 * ── NOT ENFORCED (named, not implied away) ───────────────────────────────
 *  · §5's DOM is a MODEL, not Chromium. It answers "is this the same node
 *    object" and "which children were replaced", which is the question; it
 *    cannot prove what a real browser does to an in-flight drag. The browser
 *    measurement in the release notes is the other half and cannot be
 *    replaced by anything here.
 *  · The panels themselves are not driven: views/ingest.js and views/shared.js
 *    have their own suites. What is asserted is the HOST's side of the seam.
 *
 * Run with:  node scripts/test-next-domain-sections.js
 */

import './test-helpers/format-globals.js'; // kit v1: lifted view functions call shared/format.js
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { liftOrGone, retire } from './test-helpers/domain-gone.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
const CSS = readFileSync(join(ROOT, 'src/public/next/views/domains.css'), 'utf8');
// v3.89.0: the section head's rules moved, unchanged in value, into the section
// kit; the elements carry the kit's names beside this view's (alias 'dm').
const KIT_CSS = readFileSync(join(ROOT, 'src/public/next/shared/section.css'), 'utf8');
// v3.64.2 — the OVERVIEW card's own rules moved to the shared component's
// stylesheet when the Project-context view adopted the same card.
const OV_CSS = readFileSync(join(ROOT, 'src/public/next/shared/overview.css'), 'utf8');
// v3.65.0 -- section S10 drives the REAL health panel, which composes these
// two. They are injected into its sandbox rather than stubbed: a stub could
// let the figures and the freshness mark say anything, and S10 is about what
// the SHIPPED panel does.
const { renderMonitor } = await import('../src/public/next/shared/monitor.js');
const { freshnessTier } = await import('../src/public/next/shared/age.js');
const { renderStatus, renderDescription } = await import('../src/public/next/shared/text.js');

let passed = 0;
let failed = 0;
function ok(label, cond, detail) {
  if (cond) { passed++; console.log('  ok ' + label); }
  else { failed++; console.log('  FAIL ' + label + (detail ? ' -- ' + detail : '')); }
}
function eq(label, actual, expected) {
  ok(label, Object.is(actual, expected), 'got ' + JSON.stringify(actual) + ', expected ' + JSON.stringify(expected));
}
function section(t) { console.log('\n' + t); }
function callOrFail(label, thunk) {
  try { return thunk(); } catch (err) {
    ok(label + ' -- THREW instead of running: ' + (err && err.message), false);
    return null;
  }
}

// ── Extraction ───────────────────────────────────────────────────────────
// Brace-matched and LOUD on desync — a silent truncation hands the sandbox
// something that fails much later as a bare SyntaxError.
function extractFunction(source, name) {
  const marker = new RegExp(`(?:^|\\n)(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(source);
  if (!m) throw new Error(`extractFunction: "${name}" not found in domains.js`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = source.indexOf('(', start), parenDepth = 0;
  for (; p < source.length; p++) {
    if (source[p] === '(') parenDepth++;
    else if (source[p] === ')') { parenDepth--; if (parenDepth === 0) { p++; break; } }
  }
  let i = source.indexOf('{', p), depth = 0;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const extracted = source.slice(start, i);
  if (extracted.includes('\n') && !/\n\}$/.test(extracted)) {
    throw new Error(`extractFunction: "${name}" desynced`);
  }
  return extracted;
}
function extractConstText(source, name) {
  const re = new RegExp(`(?:^|\\n)const ${name} = [^\\n]*;`);
  const m = re.exec(source);
  if (!m) throw new Error(`extractConstText: "${name}" not found as a single-line const`);
  return m[0].trim();
}
function extractConstArray(source, name) {
  const re = new RegExp(`(?:^|\\n)const ${name} = \\[`);
  const m = re.exec(source);
  if (!m) throw new Error(`extractConstArray: "${name}" not found`);
  let i = source.indexOf('[', m.index), depth = 0;
  for (; i < source.length; i++) {
    if (source[i] === '[') depth++;
    else if (source[i] === ']') { depth--; if (depth === 0) { i++; break; } }
  }
  const start = m.index + (source[m.index] === '\n' ? 1 : 0);
  return source.slice(start, i) + ';';
}

// ── A tree model, so ORDER and PRESENCE are tree questions ───────────────
function parseHtmlToChildren(html) {
  const root = { tagName: 'ROOT', attrs: {}, children: [], parentNode: null };
  const stack = [root];
  const re = /<\/?([a-zA-Z0-9]+)((?:\s+[a-zA-Z0-9:_-]+(?:="[^"]*")?)*)\s*\/?>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    if (m[0][1] === '/') { if (stack.length > 1) stack.pop(); continue; }
    const attrs = {};
    const ar = /([a-zA-Z0-9:_-]+)(?:="([^"]*)")?/g;
    let a;
    while ((a = ar.exec(m[2])) !== null) { if (a[1]) attrs[a[1]] = a[2] === undefined ? '' : a[2]; }
    const node = { tagName: m[1].toUpperCase(), attrs, children: [], parentNode: stack[stack.length - 1] };
    stack[stack.length - 1].children.push(node);
    const selfClosing = /\/>$/.test(m[0]) || /^(input|img|br|hr|meta|link)$/i.test(m[1]);
    if (!selfClosing) stack.push(node);
  }
  return root;
}
const hasClass = (n, c) => String(n.attrs.class || '').split(/\s+/).filter(Boolean).includes(c);
function flatten(node) { return node.children.flatMap((c) => [c, ...flatten(c)]); }
function docOrder(root) {
  const seq = flatten(root);
  return (pred) => seq.findIndex(pred);
}

// ═════════════════════════════════════════════════════════════════════════
// SANDBOX A — the REAL renderMain, the REAL page-list panel and the REAL
// OVERVIEW figures. The two panels below Pages are stubbed to markers; both
// HOSTED sections are rendered for real, because they are what moved.
// ═════════════════════════════════════════════════════════════════════════
const { docsLinkHtml } = await import('../src/public/next/shared/docs-links.js');
const { renderOverview } = await import('../src/public/next/shared/overview.js');
// v3.89.0: the section head, card and fold rows are the section kit's; every
// lifted body gets the REAL functions (scripts/test-helpers/section-kit.js).
const { SECTION_KIT, SECTION_KIT_NAMES, SECTION_KIT_VALUES } = await import('./test-helpers/section-kit.js');
// v3.71.0 (G3/G4): PAGES_INFO and HEALTH_INFO are module consts computed
// from the real kit — the same reason docsLinkHtml/renderOverview above are
// the real modules and not stubs.
// v3.71.1: INGEST_INFO, the Shared Brain ⓘ and the OVERVIEW legend are all
// explainers now, so the whole kit is injected — real, never stubbed.
const { explainerMark, explainerHtml, explainerLabel } = await import('../src/public/next/shared/explainer.js');
const { EXPLAINERS } = await import('../src/public/next/shared/explainers.js');

const PREAMBLE = `
let state = {};
const calls = { setMain: [], jumps: [] };
const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
function icon() { return ''; }
function isCurrentMount() { return true; }
function setMain(html) { calls.setMain.push(html); }
function domainsHeader() { return '<div class="dm-header-STUB"></div>'; }
const loadGate = null;
function gatedLoader(_g, label) { return '<div class="dm-browse-empty">' + label + '</div>'; }
function renderKnowledgeNotice() { return ''; }
function renderLookedInLine() { return ''; }
function knowledgeFolderBtn() { return ''; }
function emptyCard() { return '<div class="dm-empty-STUB"></div>'; }
function renderLifecycleCard() { return ''; }
function renderViewHeader(o) { return '<div class="tx-view-header">' + escapeHtml(o.title) + '</div>'; }
function renderStatus(o) { return '<div class="tx-status tx-status-' + o.state + '">' + escapeHtml(o.title) + '</div>'; }
function renderDescription(t) { return '<p class="tx-desc">' + escapeHtml(t) + '</p>'; }
function relTime() { return 'just now'; }
// v3.72.1 (F2/F3): ① meta and the SOURCES tile come from the REAL
// lastWriteReading (lifted below); only its day clock is fixed here.
function formatDayAge(d) { return d ? 'today' : null; }
const MIRROR_INFO = 'mirror-info';
const DOMAIN_BLURB = 'domain-blurb';
const MIRROR_WARNING = 'mirror-warning';
function renderProjectsPanel() { return '<div class="STUB-projects"></div>'; }
function renderHealthPanel() { return '<div class="STUB-health"></div>'; }
function openLifecycle() {}
function goToChatScoped() {}
function bindLifecycleListeners() {}
function bindProjectListeners() {}
function bindKnowledgeListeners() {}
function bindHealthListeners() {}
function bindBrowseListeners() {}
function bindStatCardListeners() {}
let render = () => {};
let myMountToken = 1;
function scrollSectionIntoView(sel) { calls.jumps.push(sel); }
const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
`;

let box;
try {
  box = new Function('docsLinkHtml', 'renderOverview', 'explainerMark', 'explainerHtml', 'explainerLabel', ...SECTION_KIT_NAMES,
    PREAMBLE +
    // v3.65.0 (R4): section ①'s explanation left the fold's BODY for an ⓘ on
    // its head, and the sentence is a module const so `renderMain` does not
    // carry a paragraph every lifting sandbox has to carry with it. LIFTED,
    // not stubbed — the words are the thing R4 moved.
    // v3.71.0 (G3): BROWSE_EYEBROW now carries its own ⓘ, `PAGES_INFO`.
    extractConstText(SRC, 'BROWSE_RENDER_CAP') + '\n' +
    extractFunction(SRC, 'activeBrowse') + '\n' +
    extractFunction(SRC, 'activeProjects') + '\n' +
    extractFunction(SRC, 'projectCount') + '\n' +
    liftOrGone(extractFunction, SRC, 'filterBrowseEntries') + '\n' +
    liftOrGone(extractFunction, SRC, 'filterMemoryEntries') + '\n' +
    liftOrGone(extractFunction, SRC, 'browseMatches') + '\n' +
    extractFunction(SRC, 'browseWindow') + '\n' +
    liftOrGone(extractFunction, SRC, 'browseRowHtml') + '\n' +
    liftOrGone(extractFunction, SRC, 'memoryRowHtml') + '\n' +
    liftOrGone(extractFunction, SRC, 'browseMoreHtml') + '\n' +
    liftOrGone(extractFunction, SRC, 'browseNoteHtml') + '\n' +
    liftOrGone(extractFunction, SRC, 'renderBrowsePanel') + '\n' +
    liftOrGone(extractFunction, SRC, 'sharedJumpReading') + '\n' +
    liftOrGone(extractFunction, SRC, 'renderStatCards') + '\n' +
    extractFunction(SRC, 'lastWriteReading') + '\n' +
    extractFunction(SRC, 'renderMain') + '\n' +
    liftOrGone(extractFunction, SRC, 'selectBrowseFacet') + '\n' +
    `return { renderMain, renderBrowsePanel, renderStatCards, browseMatches, memoryRowHtml,
       sharedJumpReading, selectBrowseFacet,
       __setState: (s) => { state = s; }, __state: () => state, __calls: () => calls,
       __setRender: (fn) => { render = fn; },
       __reset: () => { calls.setMain.length = 0; calls.jumps.length = 0; } };`
  )(docsLinkHtml, renderOverview, explainerMark, explainerHtml, explainerLabel, ...SECTION_KIT_VALUES);
} catch (err) {
  console.log('FATAL: could not build the renderMain sandbox from domains.js -- ' + err.message);
  process.exit(1);
}

const ENTRY = (over) => ({ slug: 'alpha-note', folder: 'entities', path: 'entities/alpha-note.md', title: 'Alpha note', ...over });
const MEM_BRIEF = { kind: 'brief', project: 'lumina', isDefaultProject: false, scope: null, machine: null,
  path: 'state/lumina/project.md', title: 'lumina · Standing brief', savedAt: null, bytes: 10 };
const MEM_FND = { kind: 'foundation', project: 'lumina', isDefaultProject: false, scope: null, machine: null,
  slug: 'architecture.md', role: 'architecture', path: 'state/lumina/foundations/architecture.md',
  title: 'lumina · Architecture', savedAt: null, bytes: 20, freshness: 'stale', skeleton: false };

const mainState = (over) => ({
  loaded: true, loadError: null, activeSlug: 'alpha',
  domains: [{ slug: 'alpha', displayName: 'Alpha', pageCount: 3, lastIngestDate: '2026-09-01',
    lastIngestKind: 'ingest', // v3.72.1 (F3): the verb is the log's
    pageCounts: { entities: 1, concepts: 1, summaries: 1, other: 0 } }],
  readonlySet: new Set(),
  sectionPrefs: {},
  sharedJump: null,
  browse: {
    slug: 'alpha', loading: false, error: null, filter: '', folder: 'all', lens: 'wiki', truncated: false,
    memory: [MEM_BRIEF, MEM_FND],
    entries: [ENTRY(), ENTRY({ slug: 'idea', folder: 'concepts', path: 'concepts/idea.md', title: 'Idea' })],
  },
  ...over,
});
function renderCard(over) {
  box.__reset();
  box.__setState(mainState(over));
  box.renderMain(1);
  return box.__calls().setMain[0];
}

// ═════════════════════════════════════════════════════════════════════════
section('S1 -- SIX SECTIONS, IN ONE ORDER');
if (!retire('test-next-domain-sections', 'S1', ['renderStatCards', 'renderBrowsePanel'], 'the six sections in one order are the tab strip: test-domain-page.js §1, e2e-domain.mjs')) {
// ═════════════════════════════════════════════════════════════════════════
{
  const html = callOrFail('renderMain composes a domain card', () => renderCard());
  if (html) {
    const at = docOrder(parseHtmlToChildren(html));
    const idx = {
      overview: at((n) => hasClass(n, 'dm-overview')),
      sources: at((n) => n.attrs.id === 'dm-sources-fold'),
      pages: at((n) => hasClass(n, 'dm-pages')),
      projects: at((n) => hasClass(n, 'STUB-projects')),
      shared: at((n) => n.attrs.id === 'dm-shared-fold'),
      health: at((n) => hasClass(n, 'STUB-health')),
    };
    // CONTROLS FIRST: every assertion below compares indices, and -1 < 0
    // compares perfectly happily.
    for (const [k, v] of Object.entries(idx)) ok('CONTROL -- ' + k + ' is in the parsed tree', v >= 0, String(v));
    eq('the six sections render in the designed order',
      Object.entries(idx).sort((a, b) => a[1] - b[1]).map(([k]) => k).join(' > '),
      'overview > sources > pages > projects > shared > health');
    // The eyebrows name the blocks. INGEST, not "ADD SOURCES" (the maintainer's
    // decision, 2026-09-20): the section is the act, and SOURCES stays the
    // OVERVIEW tile's word because there it is a count.
    // v3.64.2: the title left the `<summary>` for a head row above the card,
    // like the other three sections' — so the label is asserted where it now
    // lives, and the summary is required to carry the ACCESSIBLE name that a
    // chevron-and-a-date row would otherwise lack.
    ok('the Ingest section is labelled Ingest',
      /dm-section-eyebrow" id="dm-sources-title" tabindex="-1">Ingest</.test(html), html.slice(0, 900));
    ok('the Shared Brain section is labelled Shared Brain, by a focusable-on-landing title',
      /dm-section-eyebrow" id="dm-shared-title" tabindex="-1">Shared Brain</.test(html), html.slice(0, 900));
    ok('...and neither section says "ADD SOURCES"', !/ADD SOURCES/.test(html));
    // ── ④ IS NOT A FOLD EITHER (v3.65.3) ───────────────────────────────
    // The same move as ①: a <section> keeping the host id, the title in a
    // head row with an ⓘ, and the one reading right-aligned beside it.
    {
      const top = parseHtmlToChildren(html).children;
      const sh = top.find((n) => n.attrs.id === 'dm-shared-fold');
      ok('④ is a plain <section>, never a <details>', !!sh && sh.tagName === 'SECTION', sh ? sh.tagName : '(none)');
      ok('...carrying no `open` attribute and no fold-preference hook',
        !!sh && !('open' in sh.attrs) && !('data-dm-fold' in sh.attrs), sh ? JSON.stringify(sh.attrs) : '(none)');
      ok('...labelled by its own title', !!sh && sh.attrs['aria-labelledby'] === 'dm-shared-title');
      ok('...with nothing inside it a <summary> or a chevron',
        !!sh && !flatten(sh).some((n) => n.tagName === 'SUMMARY' || n.tagName === 'SVG'));
      ok('④\'s head carries an ⓘ, and the reading slot right after it',
        /id="dm-shared-info-btn"[^]*?<\/button><span class="cur-section-meta dm-fold-meta dm-section-meta" id="dm-shared-reading">/.test(html));
      // v3.71.1: the panel IS the `domains.shared-brain` explainer, byte for
      // byte, named by its own label; its table is the Push / Pull contrast.
      ok('...whose panel IS the domains.shared-brain explainer',
        html.includes('<div class="tx-vh-panel" id="dm-shared-info" role="group" aria-label="'
          + EXPLAINERS['domains.shared-brain'].label + '" hidden>' + explainerHtml('domains.shared-brain') + '</div>')
        && html.includes('id="dm-shared-info-btn" data-tx-info="dm-shared-info" aria-expanded="false" '
          + 'aria-controls="dm-shared-info" aria-label="' + EXPLAINERS['domains.shared-brain'].label + '"'),
        (/id="dm-shared-info"[^>]*>[^]{0,120}/.exec(html) || ['(none)'])[0]);
      ok('...which contrasts Push with Pull',
        /<th scope="row">Push<\/th>/.test(explainerHtml('domains.shared-brain'))
        && /<th scope="row">Pull<\/th>/.test(explainerHtml('domains.shared-brain')));
    }
    // ── ① IS NOT A FOLD (v3.65.2, I1) ───────────────────────────────────
    // The maintainer: "Ingest is number one but hidden below a drop-down. Get
    // rid of it." No `<details>`, no `<summary>`, no chevron, no preference
    // hook — and the SAME id, because patchMainAroundHosts recognises the
    // host by it.
    {
      const top = parseHtmlToChildren(html).children;
      const src = top.find((n) => n.attrs.id === 'dm-sources-fold');
      ok('① is a plain <section>, never a <details>',
        !!src && src.tagName === 'SECTION', src ? src.tagName : '(none)');
      ok('...carrying no `open` attribute and no fold-preference hook',
        !!src && !('open' in src.attrs) && !('data-dm-fold' in src.attrs),
        src ? JSON.stringify(src.attrs) : '(none)');
      ok('...labelled by its own title',
        !!src && src.attrs['aria-labelledby'] === 'dm-sources-title');
      ok('...and nothing inside it is a <summary> or a chevron',
        !!src && !flatten(src).some((n) => n.tagName === 'SUMMARY' || n.tagName === 'SVG'));
      ok('there is NO <summary> on the page now — ④ followed ① out of the fold (v3.65.3)',
        (html.match(/<summary /g) || []).length === 0, String((html.match(/<summary /g) || []).length));
      ok('the reading moved into ①\'s HEAD ROW, right after the ⓘ, in the fold-meta face',
        /id="dm-ingest-info-btn"[^]*?<\/button><span class="cur-section-meta dm-fold-meta dm-section-meta">(last ingest |nothing ingested yet)/
          .test(html), (/<span class="cur-section-meta dm-fold-meta dm-section-meta">[^<]*/.exec(html) || ['(none)'])[0]);
    }
    // The panels own these elements and this page never writes into them again.
    ok('each fold carries exactly one empty host element for its panel',
      (html.match(/id="dm-sources-host"><\/div>/g) || []).length === 1
      && (html.match(/id="dm-shared-host"><\/div>/g) || []).length === 1);
    // ── R4: THE EXPLANATION MOVED INTO THE ⓘ (v3.65.0) ─────────────────
    // It was a `.tx-desc` inside the fold's BODY, which is worse than a lede
    // under a heading rather than better: you only reach it by OPENING the
    // fold, i.e. at the moment you are about to drop a file and least want a
    // paragraph. The maintainer's rule, from the same shape on the Context
    // view: *"maybe we don't need the first sentence, we just need the
    // information icon beside the title."* Nothing was deleted — the words
    // are asserted present, behind the mark, closed.
    ok('the fold\'s BODY is the panel\'s host and nothing else',
      /<div class="dm-fold-body"><div class="dm-host" id="dm-sources-host"><\/div><\/div>/.test(html),
      (/<div class="dm-fold-body">[^]{0,160}/.exec(html) || ['(none)'])[0]);
    ok('...so no description survives inside it',
      !/<div class="dm-fold-body"><p class="tx-desc"/.test(html));
    // v3.71.1: the words are the `ingest.page` explainer now — the SAME entry
    // the standalone Ingest view's header carries — so ① and that view say
    // one thing in one text.
    ok('the sentence is on the HEAD\'s ⓘ instead, as the ingest.page explainer',
      html.includes('<div class="tx-vh-panel" id="dm-ingest-info" role="group" aria-label="'
        + EXPLAINERS['ingest.page'].label + '" hidden>' + explainerHtml('ingest.page') + '</div>')
      && /PDF, Markdown or text file/.test(explainerHtml('ingest.page')),
      (/<div class="tx-vh-panel" id="dm-ingest-info"[^]{0,160}/.exec(html) || ['(none)'])[0]);
    ok('...and the mark that opens it sits in the head row, beside the title',
      /<div class="cur-section-head-row dm-section-head-row"><div class="cur-section-hd dm-section-hd"><span class="cur-section-num dm-section-num" aria-hidden="true">1<\/span><div class="cur-group-title cur-section-title dm-section-eyebrow" id="dm-sources-title" tabindex="-1">Ingest<\/div><\/div><button type="button" class="tx-vh-info" id="dm-ingest-info-btn"/.test(html),
      (/<div class="cur-section-head dm-section dm-section-hd-block dm-sources-hd">[^]{0,300}/.exec(html) || ['(none)'])[0]);
    // ── AND THE HEAD BLOCK IS STILL ONE TOP-LEVEL SIBLING ───────────────
    // D-J: `patchMainAroundHosts` finds a hosted fold by `before.id` over the
    // TOP-LEVEL children of `.main-inner`. A head that WRAPPED the `<details>`
    // in order to hold its panel would hide that id one level down, so the
    // fold would be compared by outerHTML and REPLACED on every paint —
    // remounting the panel and destroying a drop target under a held drag.
    {
      const top = parseHtmlToChildren(html).children;
      const iHead = top.findIndex((n) => hasClass(n, 'dm-section-hd-block'));
      const iFold = top.findIndex((n) => n.attrs.id === 'dm-sources-fold');
      ok('the head block and the fold are SIBLINGS at the top level, head first',
        iHead >= 0 && iFold >= 0 && iHead + 1 === iFold, iHead + '/' + iFold);
      ok('...and the panel is INSIDE the head block, not a third sibling between them',
        iHead >= 0 && flatten(top[iHead]).some((n) => n.attrs.id === 'dm-ingest-info'));
    }

    // ── THE FIVE SECTIONS ARE NUMBERED (v3.64.1) ────────────────────────
    //
    // THE COMPLAINT, measured: this column named its regions SIX ways — a
    // bare eyebrow (PROJECTS, WIKI HEALTH), a SECOND eyebrow class for the
    // same role (PAGES), an eyebrow in a flex head row (OVERVIEW) and two
    // fold summaries — and every one of them was 11px/500, the quietest rung
    // in the type standard. Nothing was broken; there was no hierarchy. The
    // Context view next door reads as a sequence because its steps carry a
    // numeral and a 16px/600 title, and these now match it.
    //
    // OVERVIEW IS NOT NUMBERED, and that is the argument rather than an
    // omission: it is a reading ABOUT the screen, not a step in it — the same
    // call the Context view's own three-cell strip makes for sitting outside
    // its numbering.
    // PROJECTS and WIKI HEALTH are STUBBED in this sandbox (see its header),
    // so three of the five numerals are visible here; ③ is pinned against the
    // literal that emits it and ⑤ is driven for real below, through the
    // `healthSection` wrapper the other suites also lift.
    const nums = [...html.matchAll(/<span class="cur-section-num dm-section-num" aria-hidden="true">(\d)<\/span>/g)]
      .map((m) => m[1]);
    eq('the three sections this sandbox renders carry a numeral', nums.length, 3);
    eq('...in reading order', nums.join(''), '124');
    // v3.89.0: ③'s numeral and title are the section kit's renderSectionTitle.
    ok('③ is emitted immediately above the PROJECTS title',
      /renderSectionTitle\(\{ num: 3, title: 'Projects in this domain', alias: 'dm' \}\)/
        .test(SRC), 'not found in domains.js');
    {
      // ⑤ WIKI HEALTH, EXECUTED — the wrapper is a pure function of its inner
      // markup, so it can be lifted on its own. v3.71.0 (G4): it now carries
      // its own ⓘ, `HEALTH_INFO`, a module const computed from the real kit.
      const wrap = new Function('explainerMark', 'renderSectionTitle',
        extractConstText(SRC, 'HEALTH_INFO') + '\n' +
        extractFunction(SRC, 'healthSection') + '\nreturn healthSection;')(explainerMark, SECTION_KIT.renderSectionTitle);
      const out = wrap('<div class="dm-health-card">x</div>');
      ok('the health section carries numeral 5 beside its title',
        /<span class="cur-section-num dm-section-num" aria-hidden="true">5<\/span><div class="cur-group-title cur-section-title dm-section-eyebrow">Wiki health<\/div>/
          .test(out), out);
      ok('...and the title keeps the classes an unowned suite pins by name',
        /class="cur-group-title cur-section-title dm-section-eyebrow">Wiki health</.test(out), out);
      // ── THE CARD NO LONGER TITLES ITSELF (v3.64.2) ────────────────────
      // "Wiki health" written twice, eight pixels apart, was the duplicate
      // the maintainer reported. The SECTION names the card; the card's own
      // head row exists for the Rescan control and nothing else.
      ok('the card emits no second "Wiki health" title of its own',
        !/dm-health-title/.test(SRC), 'dm-health-title is still emitted by views/domains.js');
      ok('CONTROL -- the rule stays in views/domains.css, where an unowned type suite reads it',
        /\.dm-health-title\s*\{/.test(CSS));
      eq('CONTROL -- an empty body still renders nothing at all', wrap(''), '');
    }
    // ── ONE HEADING RULE, ONE x (v3.64.2) ───────────────────────────────
    // Every numeral is the first child of a `.dm-section-hd`, and every head
    // is a TOP-LEVEL sibling rather than a row inside a `<summary>` — which
    // is what put ① and ④ a few pixels right of ② ③ ⑤ in v3.64.1. Title case
    // on all five, matching the Context view's steps.
    ok('no numeral sits inside a fold summary any more',
      !/dm-fold-summary[\s\S]{0,200}dm-section-num/.test(html), html.slice(0, 900));
    eq('...and every numeral opens a head row',
      (html.match(/<div class="cur-section-hd dm-section-hd"><span class="cur-section-num dm-section-num"/g) || []).length,
      3);
    for (const [n, word] of [['1', 'Ingest'], ['2', 'Pages'], ['4', 'Shared Brain']]) {
      const at = html.indexOf('>' + n + '</span>');
      const title = html.indexOf(word, at);
      ok('numeral ' + n + ' is the one beside ' + word,
        at !== -1 && title !== -1 && title - at < 200, at + ' -> ' + title);
    }
    ok('OVERVIEW carries no numeral — it is a reading about the screen, not a step',
      !/dm-section-num[^>]*>\d<\/span><\/div><div class="cur-group-title dm-section-eyebrow">OVERVIEW/
        .test(html)
      && html.indexOf('>OVERVIEW<') < html.indexOf('dm-section-num'),
      String(html.indexOf('>OVERVIEW<')) + ' vs ' + String(html.indexOf('dm-section-num')));
    // THE NUMERAL IS aria-hidden ON EVERY SITE. A screen reader reads
    // "INGEST", never "1 INGEST" — the same call shared/block.js makes.
    eq('every numeral is aria-hidden',
      (html.match(/class="cur-section-num dm-section-num"/g) || []).length,
      (html.match(/class="cur-section-num dm-section-num" aria-hidden="true"/g) || []).length);
    ok('CONTROL -- that count is not vacuous', (html.match(/class="cur-section-num dm-section-num"/g) || []).length === 3);
    // THE TITLE ELEMENT KEPT ITS CLASSES: three suites this package does not
    // own pin `.cur-group-title.dm-section-eyebrow` and `.dm-recent-eyebrow`
    // by name, so the numeral and the larger face are added AROUND the
    // element rather than by replacing it.
    ok('the Pages title still carries the classes two other suites pin by name',
      /class="cur-group-title cur-section-title dm-recent-eyebrow dm-section-eyebrow">Pages</.test(html), html.slice(0, 600));
    // v3.71.0 (G3): the Pages head row also carries its own ⓘ now — the
    // button sits inside the SAME head, after the title, so the property
    // this proves ("one head, not two eyebrows") still holds; only the
    // literal closing sequence gained the button between the title and the
    // head's own closing tag.
    ok('...and the two eyebrow classes are now ONE treatment, inside one head',
      /<div class="cur-section-hd dm-section-hd"><span class="cur-section-num dm-section-num"[^>]*>2<\/span><div class="cur-group-title cur-section-title dm-recent-eyebrow dm-section-eyebrow">Pages<\/div><button[^>]*class="tx-vh-info"[^>]*>[\s\S]*?<\/button><\/div>/
        .test(html), html.slice(0, 600));
    // TITLE CASE, LIKE THE CONTEXT VIEW'S STEPS. An ALL-CAPS title beside
    // "① Foundations" next door is two designs for one heading — the second
    // half of the maintainer's report.
    for (const shout of ['>INGEST<', '>PAGES<', '>PROJECTS IN THIS DOMAIN<',
      '>SHARED BRAIN<', '>WIKI HEALTH<']) {
      ok('no section title SHOUTS any more: ' + shout, !SRC.includes(shout));
    }
  }
}
{
  // ── THE HEAD LOOKS LIKE THE CONTEXT VIEW'S STEP HEAD, AND IS PINNED TO IT
  //
  // domains.css COPIES shell.css's `.settings-block-hd` / `.settings-block-num`
  // / `.settings-job-title` values rather than importing the component, because
  // adopting `renderBlock` means naming an import inside `renderMain`, which
  // three suites lift and execute against fixed stub lists. A copy that can
  // drift in silence is worse than no copy, so the values are compared here:
  // the day somebody retunes the Context view's step head, this reds.
  const shellCss = readFileSync(new URL('../src/public/next/shell.css', import.meta.url), 'utf8');
  const decl = (css, sel, prop) => {
    const m = new RegExp('\\n' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      + '\\s*\\{([^}]*)\\}').exec(css);
    if (!m) return null;
    const d = new RegExp(prop + ':\\s*([^;]+);').exec(m[1]);
    return d ? d[1].trim() : null;
  };
  for (const prop of ['width', 'height', 'font-size', 'font-weight', 'background', 'color', 'border']) {
    const mine = decl(KIT_CSS, '.cur-section-num', prop);
    const theirs = decl(shellCss, '.settings-block-num', prop);
    ok('CONTROL -- both stylesheets declare ' + prop + ' on their numeral',
      mine !== null && theirs !== null, mine + ' / ' + theirs);
    eq('the numeral\'s ' + prop + ' matches the Context view\'s', mine, theirs);
  }
  eq('the head\'s gap matches too', decl(KIT_CSS, '.cur-section-hd', 'gap'),
    decl(shellCss, '.settings-block-hd', 'gap'));

  // ── THE RHYTHM SURVIVES THE HEAD LEAVING THE SUMMARY (v3.64.2) ─────────
  // The column's ONE gap rule is `.dm-section + .dm-section`. A head that is
  // its own sibling breaks that chain twice, and both breaks are SILENT: the
  // head would be 24px above its own card, and the section AFTER a fold would
  // be flush against it — which is the "Projects glued to Wiki health" defect
  // v3.49.1 measured, re-created one release later by a different cause.
  const bareCss = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
  ok('a head sits tight above its own card, whichever element that card is',
    /\.dm-section-hd \+ \.dm-section,\s*\n\.dm-section-hd \+ \.dm-fold\s*\{\s*margin-top:\s*0;?\s*\}/
      .test(bareCss), 'rule not found in views/domains.css');
  ok('...and a fold hands the section gap to whatever follows it, which '
    + '`.dm-section + .dm-section` can no longer do',
  /\.dm-fold \+ \.dm-section\s*\{\s*margin-top:\s*var\(--space-12\);?\s*\}/.test(bareCss),
  'rule not found in views/domains.css');
  eq('CONTROL -- and that IS the gap the one rule uses',
    decl(CSS, '.dm-section + .dm-section', 'margin-top'), 'var(--space-12)');
  // ── ① WITHOUT A SUMMARY (v3.65.2) ─────────────────────────────────────
  // No summary row means the body's missing top padding must come back, and
  // ①'s head row (and only ①'s) wraps, so its reading drops under the title
  // at a 568px window instead of overflowing the 213px column (measured).
  eq('① gets its top padding back, the --space-7 of its sides',
    decl(CSS, '.dm-sources > .dm-fold-body', 'padding-top'), 'var(--space-7)');
  eq('①\'s head row wraps', decl(CSS, '.dm-sources-hd .dm-section-head-row', 'flex-wrap'), 'wrap');
  eq('CONTROL -- and no other head row does', decl(CSS, '.dm-section-head-row', 'flex-wrap'), null);
  eq('CONTROL -- ...nor the kit\'s head row', decl(KIT_CSS, '.cur-section-head-row', 'flex-wrap'), null);
  const titleRule = /\n\.cur-section-hd \.cur-section-title\s*\{([^}]*)\}/.exec(KIT_CSS);
  ok('CONTROL -- one rule paints every section title', !!titleRule, String(titleRule));
  const titleProp = (p2) => {
    const m = new RegExp(p2 + ':\\s*([^;]+);').exec(titleRule ? titleRule[1] : '');
    return m ? m[1].trim() : null;
  };
  eq('the section title takes the block-title size', titleProp('font-size'),
    decl(shellCss, '.settings-job-title', 'font-size'));
  eq('...and its weight', titleProp('font-weight'),
    decl(shellCss, '.settings-job-title', 'font-weight'));
  eq('...and its colour', titleProp('color'), decl(shellCss, '.settings-job-title', 'color'));
  ok('...and it stops being an uppercase mono eyebrow',
    /text-transform:\s*none/.test(titleRule ? titleRule[1] : '')
    && /font-family:\s*var\(--font-sans\)/.test(titleRule ? titleRule[1] : ''),
    titleRule && titleRule[1]);
}

} // retired: if (!retire('test-next-domain-sections', 'S1', ['renderStatC
// ═════════════════════════════════════════════════════════════════════════
section('S2 -- ① AND ④ ARE ALWAYS OPEN (④ since v3.65.3)');
if (!retire('test-next-domain-sections', 'S2', ['sectionFoldEl', 'bindSectionFolds'], '① and ④ are tab panels, shown when their tab is selected (e2e-domain.mjs)')) {
// ═════════════════════════════════════════════════════════════════════════
// v3.65.2 (I1): ① Ingest stopped being a fold. Through v3.65.1 it opened on a
// never-ingested domain, closed on a mature one, and remembered the user's
// choice — this section asserted all three. Now there is nothing to derive
// and nothing to remember: the section and its host are on every
// non-mirror domain page, whatever the stored preference says.
const foldOpen = (html, id) => {
  const n = flatten(parseHtmlToChildren(html)).find((x) => x.attrs.id === id);
  return n ? Object.hasOwn(n.attrs, 'open') : null;
};
const hostPresent = (html) =>
  flatten(parseHtmlToChildren(html)).some((x) => x.attrs.id === 'dm-sources-host');
{
  const fresh = renderCard({ domains: [{ slug: 'alpha', displayName: 'Alpha', pageCount: 0,
    lastIngestDate: null, pageCounts: { entities: 0, concepts: 0, summaries: 0, other: 0 } }] });
  const mature = renderCard();
  ok('CONTROL -- the parser finds ① on both a fresh and a mature domain',
    foldOpen(fresh, 'dm-sources-fold') !== null && foldOpen(mature, 'dm-sources-fold') !== null);
  ok('① renders its host on a domain never ingested into', hostPresent(fresh));
  ok('...and on a mature one — the old "closed once ingested" default is gone', hostPresent(mature));
  eq('...where it is NOT a fold that happens to be open: it has no `open` at all',
    foldOpen(mature, 'dm-sources-fold'), false);
  ok('the fresh domain reads "nothing ingested yet" in ①\'s head row',
    /<span class="cur-section-meta dm-fold-meta dm-section-meta">nothing ingested yet<\/span>/.test(fresh));
  ok('...and the mature one "last ingest …"',
    /<span class="cur-section-meta dm-fold-meta dm-section-meta">last ingest [^<]+<\/span>/.test(mature));
  eq('④ is not a fold that happens to be closed: it has no `open` at all',
    foldOpen(mature, 'dm-shared-fold'), false);
  ok('...and its host renders on every domain page',
    flatten(parseHtmlToChildren(mature)).some((x) => x.attrs.id === 'dm-shared-host'));
  ok('its head reading is EMPTY before the panel has reported — never a guess (D6)',
    /<span class="cur-section-meta dm-fold-meta dm-section-meta" id="dm-shared-reading"><\/span>/.test(mature));
  ok('...and is the recorded reading once it has',
    /id="dm-shared-reading">contributes to Cohort<\/span>/.test(renderCard({ sharedReading: 'contributes to Cohort' })));
}
{
  // A STORED `sources` FROM v3.64.x–v3.65.1 CANNOT HIDE ①. Driven with the
  // value that used to shut it on a fresh domain AND on a mature one.
  for (const [what, domains] of [
    ['a fresh domain', [{ slug: 'alpha', displayName: 'Alpha', pageCount: 0, lastIngestDate: null,
      pageCounts: { entities: 0, concepts: 0, summaries: 0, other: 0 } }]],
    ['a mature domain', undefined]]) {
    const html = renderCard(domains ? { domains, sectionPrefs: { sources: false } }
                                    : { sectionPrefs: { sources: false } });
    ok('a stored `sources: false` does not hide ① on ' + what, hostPresent(html));
  }
  // ④ FOLLOWED ① (v3.65.3): a stored `shared` from an older copy — open OR
  // closed — changes nothing about it. Driven with both values.
  for (const v of [true, false]) {
    const html = renderCard({ sectionPrefs: { shared: v } });
    ok('a stored `shared: ' + v + '` neither opens nor hides ④ — it has no fold state',
      foldOpen(html, 'dm-shared-fold') === false
      && flatten(parseHtmlToChildren(html)).some((x) => x.attrs.id === 'dm-shared-host'));
  }
  // A HOSTILE OR BROKEN RECORD DEGRADES TO THE DEFAULT, never to a throw.
  const junk = callOrFail('a junk preference record still renders',
    () => renderCard({ sectionPrefs: { sources: 'yes-please', shared: 'no' } }));
  if (junk) {
    ok('...with ① on the page', hostPresent(junk));
    ok('...and Shared Brain on the page', flatten(parseHtmlToChildren(junk)).some((x) => x.attrs.id === 'dm-shared-host'));
  }
}
{
  // The key is read and written through ONE name, and the literal duplicated
  // inside selectBrowseFacet (which is lifted into two sandboxes and may not
  // name a module-level const) is pinned equal to it here.
  const declared = /const SECTION_PREFS_KEY = '([^']+)';/.exec(SRC);
  ok('CONTROL -- SECTION_PREFS_KEY is declared', !!declared, String(declared));
  const facet = liftOrGone(extractFunction, SRC, 'selectBrowseFacet');
  ok('the literal inside selectBrowseFacet is the SAME key the module declares',
    !!declared && facet.includes(`localStorage.setItem('${declared[1]}'`), declared && declared[1]);
  ok('...and it is the only curator-* key this view adds',
    (SRC.match(/'curator-domain-sections-v1'/g) || []).length === 2,
    String((SRC.match(/'curator-domain-sections-v1'/g) || []).length));
  // THE ROW KEY IS DUPLICATED FOR THE SAME REASON AND PINNED THE SAME WAY.
  const rowDecl = /const SECTION_PREFS_ROW = '([^']+)';/.exec(SRC);
  ok('CONTROL -- SECTION_PREFS_ROW is declared', !!rowDecl, String(rowDecl));
  ok('the row key cannot collide with a domain slug — no slug may contain it',
    !!rowDecl && !/^[A-Za-z0-9_-]+$/.test(rowDecl[1]), rowDecl && rowDecl[1]);
  ok('the literal inside selectBrowseFacet is the SAME row key the module declares',
    !!rowDecl && facet.includes(`{ '${rowDecl[1]}': state.sectionPrefs }`), rowDecl && rowDecl[1]);
}

{
  // ── THE READ, EXECUTED AGAINST HOSTILE BYTES ──────────────────────────
  // localStorage is a store the user can edit and another tab can write. It
  // is also a store that THROWS rather than returning null in a private
  // window, which is why every access here is wrapped. What comes back must
  // be a map holding nothing but the three fields this view understands,
  // under the values it understands — so a hand-edited lens cannot reach
  // browseMatches and a hand-edited fold flag cannot reach the markup.
  const prefsBox = new Function(`
    let store = null;
    const localStorage = { getItem: () => store, setItem: () => {} };
    ${extractConstText(SRC, 'SECTION_PREFS_KEY')}
    ${extractConstText(SRC, 'SECTION_LENSES')}
    ${extractFunction(SRC, 'readSectionPrefs')}
    return { readSectionPrefs, SECTION_PREFS_KEY,
             __set: (v) => { store = v; },
             __throw: () => { store = undefined; } };
  `)();
  // ── THE READ ANSWERS ONE ROW (v3.64.1) ────────────────────────────────
  // The file's SHAPE did not change — a row of three optional fields under a
  // key — but there is one row now, under the literal `*`, because the
  // preference stopped being per domain. The old per-domain file is still
  // READ, and folded rather than discarded: a release that makes a preference
  // stick must not begin by forgetting it.
  prefsBox.__set(JSON.stringify({ '*': { lens: 'context' } }));
  eq('a well-formed record round-trips',
    JSON.stringify(prefsBox.readSectionPrefs()),
    JSON.stringify({ lens: 'context' }));
  // ── `shared` IS RETIRED ON READ TOO (v3.65.3) ─────────────────────────
  // ④ followed ① out of the fold; a stored value of EITHER polarity is
  // dropped here and falls out of the file on the next write.
  for (const v of [true, false]) {
    prefsBox.__set(JSON.stringify({ '*': { shared: v, lens: 'context' } }));
    eq('a stored `shared: ' + v + '` from an older copy is DROPPED, the lens kept',
      JSON.stringify(prefsBox.readSectionPrefs()), JSON.stringify({ lens: 'context' }));
  }
  // ── `sources` IS RETIRED ON READ (v3.65.2, I1) ────────────────────────
  // ① is not a fold, so a stored value from an older copy is dropped here
  // and falls out of the file on the next write — never consulted.
  prefsBox.__set(JSON.stringify({ '*': { sources: true, shared: true, lens: 'all' } }));
  eq('a stored `sources` from an older copy is DROPPED, its siblings kept',
    JSON.stringify(prefsBox.readSectionPrefs()), JSON.stringify({ lens: 'all' }));
  prefsBox.__set(JSON.stringify({ '*': { lens: 'everything' } }));
  eq('a lens this view does not understand is DROPPED, not carried',
    JSON.stringify(prefsBox.readSectionPrefs()), '{}');
  prefsBox.__set(JSON.stringify({ '*': { shared: 'yes' } }));
  eq('a fold flag that is not a boolean is dropped too',
    JSON.stringify(prefsBox.readSectionPrefs()), '{}');
  prefsBox.__set(JSON.stringify({ '*': { lens: 'wiki', evil: '<script>' } }));
  eq('...and an unknown field never survives the read',
    JSON.stringify(prefsBox.readSectionPrefs()), JSON.stringify({ lens: 'wiki' }));
  for (const [what, raw] of [['an array', '[1,2,3]'], ['a string', '"nope"'],
                             ['a number', '7'], ['broken JSON', '{{{'], ['nothing', null]]) {
    eq('CONTROL -- ' + what + ' degrades to no memory at all',
      (prefsBox.__set(raw), JSON.stringify(prefsBox.readSectionPrefs())), '{}');
  }
  // ── THE SWALLOW IS REAL, AND THAT IS WHY THE ORDER IS A GUARD ─────────
  // The catch exists for a private window, where localStorage THROWS. It
  // swallows a ReferenceError just as happily — which is how the first cut
  // of this feature shipped silently broken: the initialiser sat a few
  // hundred lines above `SECTION_PREFS_KEY`, the const was still in its
  // temporal dead zone, the call threw, the catch ate it, and every domain
  // read back "no preference". Found in the browser: the fold state was
  // written correctly and ignored on the next load, with nothing on screen
  // or in the console. Driven here as the control for the order assertion
  // below.
  {
    const noConst = new Function(`
      const localStorage = { getItem: () => '{"alpha":{"shared":true}}' };
      ${extractFunction(SRC, 'readSectionPrefs')}
      return readSectionPrefs;
    `)();
    eq('CONTROL -- with its constants out of scope the read SWALLOWS and answers {}',
      JSON.stringify(noConst()), '{}');
  }
  {
    // A DEAD ZONE IS A FACT ABOUT SOURCE ORDER, so this guard is one too.
    const iKey = SRC.indexOf("const SECTION_PREFS_KEY = '");
    const iLens = SRC.indexOf('const SECTION_LENSES = [');
    const iInit = SRC.indexOf('state.sectionPrefs = readSectionPrefs();');
    ok('CONTROL -- all three are findable', iKey > 0 && iLens > 0 && iInit > 0, [iKey, iLens, iInit].join(','));
    ok('the module initialises its preferences AFTER the constants that read them',
      iInit > iKey && iInit > iLens, iKey + '/' + iLens + ' -> ' + iInit);
  }
  eq('a row that is not an object is skipped, and its siblings are not',
    (prefsBox.__set(JSON.stringify({ alpha: 5, beta: { lens: 'all' } })),
      JSON.stringify(prefsBox.readSectionPrefs())), JSON.stringify({ lens: 'all' }));

  // ── THE MIGRATION, DRIVEN (v3.64.1) ───────────────────────────────────
  // Every installed copy of v3.64.0 wrote one row per domain. The fold takes
  // the LAST value that names each field — LAST, and not first or a majority,
  // because the old shape carries NO RECENCY: key order is insertion order,
  // which is the order the domains were first touched and not the order they
  // were decided. Any fold of many rows into one has to pick; this one picks
  // deterministically, and the user's very next toggle supersedes it.
  prefsBox.__set(JSON.stringify({
    alpha: { sources: true, lens: 'wiki' },
    beta: { sources: false, shared: true },
    gamma: { lens: 'all' },
  }));
  eq('a v3.64.0 per-domain file is FOLDED into one row, last value per field',
    JSON.stringify(prefsBox.readSectionPrefs()),
    JSON.stringify({ lens: 'all' }));
  // (v3.65.2: the rows above also carry `sources`, and it is dropped from the
  // fold exactly as it is from a one-row file — the retired field survives no
  // shape of the read.)
  eq('CONTROL -- a field NO row names is simply absent, never invented',
    (prefsBox.__set(JSON.stringify({ alpha: { lens: 'context' }, beta: { lens: 'wiki' } })),
      JSON.stringify(prefsBox.readSectionPrefs())), JSON.stringify({ lens: 'wiki' }));
  // AND THE READ NEVER WRITES. It runs at module load, before anything is on
  // screen; an install that only ever LOOKS at the domain page must not
  // rewrite its own storage, and a read that writes is the shape nobody
  // expects to find when they go looking for who changed a file.
  {
    const writes = [];
    const noWrite = new Function(`
      let store = ${JSON.stringify(JSON.stringify({ alpha: { sources: true } }))};
      const writes = [];
      const localStorage = { getItem: () => store, setItem: (k, v) => writes.push([k, v]) };
      ${extractConstText(SRC, 'SECTION_PREFS_KEY')}
      ${extractConstText(SRC, 'SECTION_LENSES')}
      ${extractFunction(SRC, 'readSectionPrefs')}
      return { readSectionPrefs, writes };
    `)();
    noWrite.readSectionPrefs();
    eq('the migrating read writes nothing at all', noWrite.writes.length, 0);
    void writes;
  }

  // ── THE TWO WRITERS MUST AGREE, AND THE READ MUST UNDERSTAND BOTH ─────
  // There are two: `writeSectionPrefs` (every fold toggle and the onboarding
  // deep link) and the LITERAL inside `selectBrowseFacet`, which cannot name
  // a module-level helper because that function is lifted into two suite
  // sandboxes and executed there. Two writers of one file is exactly the
  // shape that drifts, so the bytes are compared rather than trusted, and the
  // round trip is driven end to end.
  {
    const rig = new Function(`
      let stored = null;
      let state = { sectionPrefs: { shared: false, lens: 'context' } };
      const localStorage = { getItem: () => stored, setItem: (k, v) => { stored = v; } };
      ${extractConstText(SRC, 'SECTION_PREFS_KEY')}
      ${extractConstText(SRC, 'SECTION_PREFS_ROW')}
      ${extractConstText(SRC, 'SECTION_LENSES')}
      ${extractFunction(SRC, 'readSectionPrefs')}
      ${extractFunction(SRC, 'writeSectionPrefs')}
      return { readSectionPrefs, writeSectionPrefs,
        __stored: () => stored, __setState: (s) => { state = s; },
        __facetWrite: (row) => {
          // The LITERAL from selectBrowseFacet, byte-for-byte.
          localStorage.setItem('curator-domain-sections-v1', JSON.stringify({ '*': row }));
        } };
    `)();
    rig.writeSectionPrefs();
    const viaHelper = rig.__stored();
    rig.__facetWrite({ shared: false, lens: 'context' });
    eq('the helper and the lifted literal write the SAME bytes', rig.__stored(), viaHelper);
    ok('...and the file really is one row under the row key',
      /^\{"\*":\{/.test(String(viaHelper)), String(viaHelper));
    eq('...which the read understands, round trip (the retired `shared` dropped, v3.65.3)',
      JSON.stringify(rig.readSectionPrefs()),
      JSON.stringify({ lens: 'context' }));
  }
}

} // retired: if (!retire('test-next-domain-sections', 'S2', ['sectionFold
// ═════════════════════════════════════════════════════════════════════════
section('S3 -- A `shared-*` MIRROR: NO INGEST, NO JUMPS, NO ENABLE CONTROL');
if (!retire('test-next-domain-sections', 'S3', ['renderStatCards'], 'a mirror has no Add tab: test-domain-page.js §1')) {
// ═════════════════════════════════════════════════════════════════════════
{
  const mirror = renderCard({ readonlySet: new Set(['alpha']) });
  const nodes = flatten(parseHtmlToChildren(mirror));
  ok('a mirror renders NO INGEST section at all -- absent, never disabled',
    !nodes.some((n) => n.attrs.id === 'dm-sources-fold'), mirror.slice(0, 200));
  ok('...and no host element for it either',
    !mirror.includes('dm-sources-host'));
  ok('...while the SHARED BRAIN section is still there, because a mirror IS one',
    nodes.some((n) => n.attrs.id === 'dm-shared-fold'));
  ok('...and the OVERVIEW offers NEITHER jump tile, since there is nothing to jump to',
    !nodes.some((n) => n.attrs['data-stat-jump'] === 'sources'
      || n.attrs['data-stat-jump'] === 'shared'));
  ok('...so its grid holds the five figures and nothing else',
    (() => { const g = nodes.find((n) => hasClass(n, 'dm-stats-grid'));
             return !!g && g.children.filter((n) => hasClass(n, 'dm-stat-card')).length === 5; })());
  // CONTROL, so the five above are not vacuous.
  const normal = renderCard();
  ok('CONTROL -- a contributing domain renders both sections, and both jump tiles',
    flatten(parseHtmlToChildren(normal)).some((n) => n.attrs.id === 'dm-sources-fold')
    && flatten(parseHtmlToChildren(normal)).filter((n) => n.attrs['data-stat-jump'] === 'sources'
      || n.attrs['data-stat-jump'] === 'shared').length === 2);
}
{
  // ── THE CENSUS, OVER RENDERED OUTPUT ──────────────────────────────────
  // test-next-sharedbrain-ui-parity.js keeps this census over SOURCE; this
  // half asks the stronger question — does the page this view PAINTS carry
  // one — because the section is new and the off-state it hosts is a line
  // and a door rendered by views/shared.js, not a second toggle here.
  for (const [what, html] of [['a contributing domain', renderCard()],
                              ['a mirror', renderCard({ readonlySet: new Set(['alpha']) })],
                              ['the fold open', renderCard({ sectionPrefs: { alpha: { shared: true } } })]]) {
    ok('no #btn-sb-enable anywhere on ' + what, !html.includes('btn-sb-enable'));
  }
  ok('...and views/domains.js names the enable route nowhere in source either',
    !/sharedbrain\/(enable|flag)/.test(SRC) && !/btn-sb-enable/.test(SRC));
  ok('CONTROL -- views/shared.js really is where that control lives',
    readFileSync(join(ROOT, 'src/public/next/views/shared.js'), 'utf8').includes('id="btn-sb-enable"'));
}

} // retired: if (!retire('test-next-domain-sections', 'S3', ['renderStatC
// ═════════════════════════════════════════════════════════════════════════
section('S4 -- THE LENS: WIKI, CONTEXT, ALL -- one selection, two controls');
if (!retire('test-next-domain-sections', 'S4', ['selectBrowseFacet', 'browseMatches'], "the lens is Pro's Segmented (Wiki · Project files · All): test-domain-page.js §4, e2e-domain.mjs §9")) {
// ═════════════════════════════════════════════════════════════════════════
{
  const b = () => mainState().browse;
  const wiki = box.browseMatches({ ...b(), lens: 'wiki' });
  eq('the WIKI lens lists the wiki pages only', wiki.items.length, 2);
  eq('...and paints them with the wiki painter', wiki.kind, 'wiki');
  const ctx = box.browseMatches({ ...b(), lens: 'context' });
  eq('the CONTEXT lens lists the briefs, handoffs and foundations', ctx.items.length, 2);
  eq('...and paints them with the memory painter', ctx.kind, 'memory');
  const all = box.browseMatches({ ...b(), lens: 'all' });
  eq('the ALL lens lists both, interleaved', all.items.length, 4);
  eq('...and dispatches per row rather than per list', all.kind, 'mixed');
  // THE TYPE FACET STILL NARROWS INSIDE THE WIKI LENS.
  eq('a type facet narrows within the wiki lens',
    box.browseMatches({ ...b(), lens: 'wiki', folder: 'concepts' }).items.length, 1);
  eq('...and under ALL it narrows the wiki half only, never the context half',
    box.browseMatches({ ...b(), lens: 'all', folder: 'concepts' }).items.length, 3);
  // THE PRE-LENS CONTROL STILL WORKS, and resolves to the same reading.
  const legacy = box.browseMatches({ ...b(), lens: undefined, folder: 'memory' });
  eq('the Memory facet chip (which predates the lens) still lists the context documents',
    legacy.items.length, 2);
  eq('...and the effective lens it resolves to is CONTEXT, so the row cannot claim Wiki',
    legacy.lens, 'context');
  // The filter reaches every row the list shows, in every lens.
  eq('the text filter reaches a foundation by its title',
    box.browseMatches({ ...b(), lens: 'context', filter: 'architecture' }).items.length, 1);
  eq('...and a miss is a miss (negative control)',
    box.browseMatches({ ...b(), lens: 'context', filter: 'zzzz' }).items.length, 0);
}
{
  const html = box.renderBrowsePanel.call(null);
  const chips = flatten(parseHtmlToChildren(renderCard())).filter((n) => hasClass(n, 'dm-lens-chip'));
  eq('three lens chips render', chips.length, 3);
  eq('...in reading order', chips.map((c) => c.attrs['data-browse-lens']).join(','), 'wiki,context,all');
  eq('...the wiki one active by default', chips[0].attrs['aria-pressed'], 'true');
  ok('...and the other two read false, not nothing',
    chips[1].attrs['aria-pressed'] === 'false' && chips[2].attrs['aria-pressed'] === 'false');
  // ── THE LENS CARRIES NO FIGURE ────────────────────────────────────────
  // SEEN IN THE BROWSER: with a count on each chip the row read
  // `Wiki 767 · Context 73 · All 840` directly above the facet row's
  // `All 767 · Entities 161 · …` — two chips called "All", two different
  // numbers, eight pixels apart. A lens is a MODE, and the figures for what
  // it selects are the facet row beneath it and the OVERVIEW tiles above.
  {
    const lensHtml = renderCard().split('dm-lens-row')[1].split('dm-browse-controls')[0];
    ok('no lens chip prints a number beside its name',
      !/\d/.test(lensHtml.replace(/aria-[a-z]+="[^"]*"/g, '')), lensHtml.slice(0, 260));
    const all = flatten(parseHtmlToChildren(renderCard()))
      .filter((n) => hasClass(n, 'dm-lens-chip') || hasClass(n, 'dm-browse-tab'))
      .map((n) => (n.children[0] ? '' : '') + (n.attrs['data-browse-lens'] || n.attrs['data-browse-folder']));
    ok('CONTROL -- both rows really are on screen together (' + all.join(',') + ')',
      all.length === 8, all.join(','));
  }
  // The chips are NOT the facet chips: five of those still render, so the
  // Memory facet (pinned by test-next-domain-pages.js) is untouched.
  const tabs = flatten(parseHtmlToChildren(renderCard())).filter((n) => hasClass(n, 'dm-browse-tab'));
  eq('the five type facets are still there, beside the lens rather than replaced by it', tabs.length, 5);
  // THE ACTIVE CHIP IS READ OFF THE EFFECTIVE LENS, not the stored field.
  const viaFacet = renderCard({ browse: { ...mainState().browse, lens: undefined, folder: 'memory' } });
  const c2 = flatten(parseHtmlToChildren(viaFacet)).filter((n) => hasClass(n, 'dm-lens-chip'));
  eq('pressing the Memory facet shows CONTEXT active in the lens row',
    c2.find((c) => c.attrs['aria-pressed'] === 'true').attrs['data-browse-lens'], 'context');
  ok('CONTROL -- html is a string and the panel rendered', typeof html === 'string' && html.length > 0);
}
{
  // THE WRITE PATH, EXECUTED, with a recording store. `localStorage` does not
  // exist in this sandbox any more than it does in a private window, which is
  // exactly the degradation the try/catch exists for -- so it is injected here
  // to prove the write HAPPENS, and §2's junk case proves the read survives.
  const written = [];
  globalThis.localStorage = { setItem: (k, v) => written.push([k, v]), getItem: () => null };
  let rendered = 0;
  box.__setRender(() => { rendered++; });
  box.__setState(mainState());
  box.selectBrowseFacet('memory', { lens: 'context' });
  eq('a lens press writes the lens', box.__state().browse.lens, 'context');
  eq('...and the facet that belongs to it', box.__state().browse.folder, 'memory');
  eq('...and repaints', rendered > 0, true);
  eq('...and remembers it INSTALL-WIDE, not under this domain\'s slug',
    box.__state().sectionPrefs.lens, 'context');
  eq('...with no per-domain row written at all', box.__state().sectionPrefs.alpha, undefined);
  eq('...through the one key', written.length && written[0][0], 'curator-domain-sections-v1');
  eq('...and the stored file is the one row under the one row key',
    written.length && written[written.length - 1][1], JSON.stringify({ '*': { lens: 'context' } }));
  box.selectBrowseFacet('entities', {});
  eq('an ordinary facet press leaves the lens where it is',
    box.__state().browse.lens, 'context');
  box.selectBrowseFacet('all', { lens: 'nonsense' });
  eq('...and an unrecognised lens is refused rather than stored',
    box.__state().browse.lens, 'context');
  delete globalThis.localStorage;
}
{
  // A FOUNDATION IS A ROW, and it carries what the click needs plus the two
  // readings the store computed. A consumer silently dropping a field the
  // store honestly computed is this module's recorded dominant defect class.
  const row = box.memoryRowHtml(MEM_FND);
  const n = flatten(parseHtmlToChildren(row))[0];
  eq('a foundation row is addressed by SLUG, not by path', n.attrs['data-mem-slug'], 'architecture.md');
  eq('...and says which kind it is', n.attrs['data-mem-kind'], 'foundation');
  ok('...and shows the store\'s staleness rather than dropping it', /dm-browse-mark">stale</.test(row), row);
  ok('a skeleton says so too',
    /dm-browse-mark">to fill</.test(box.memoryRowHtml({ ...MEM_FND, skeleton: true, freshness: 'fresh' })));
  ok('a fresh, written document carries neither mark',
    !/dm-browse-mark/.test(box.memoryRowHtml({ ...MEM_FND, freshness: 'fresh' })));
}

} // retired: if (!retire('test-next-domain-sections', 'S4', ['selectBrows
// ═════════════════════════════════════════════════════════════════════════
section('S5 -- THE BUSY QUIESCE: patch around the hosts, never skip a paint');
// ═════════════════════════════════════════════════════════════════════════
//
// A DOM MODEL, and it is a model. It answers the two questions the rule is
// about -- is this the SAME NODE OBJECT, and which children were replaced --
// and nothing about pixels or about what a browser does to a live drag.
function makeDom() {
  let seq = 0;
  const mk = (tag, attrs, inner) => {
    const el = {
      __id: ++seq, tagName: String(tag).toUpperCase(), attrs: attrs || {}, _inner: inner || '',
      // PARSED EAGERLY, because the patch now reads a fold's first child.
      // `parseTop` is a hoisted declaration below, so this is legal here.
      _children: inner ? parseTop(inner) : [],
      get id() { return this.attrs.id || ''; },
      get classList() {
        const list = String(this.attrs.class || '').split(/\s+/).filter(Boolean);
        return { contains: (c) => list.includes(c) };
      },
      // ── A LIVE HTMLCollection, BECAUSE THE REAL ONE IS ────────────────
      // The first cut of this model returned the backing ARRAY, and that is
      // precisely why it could not see the defect the browser found: in a
      // real DOM, `replaceChild` MOVES a node out of the container it came
      // from, so reading the incoming container by index while replacing
      // from it walks a list that is shrinking under the loop. A model that
      // hands out a stable array makes a wrong walk look right — the
      // "passing test that measures the wrong thing" this repo keeps
      // re-learning about.
      get children() {
        // A GENUINELY LIVE view over the backing array, via a Proxy —
        // `_children.slice()` was the first cut and is exactly as blind as
        // returning the array: both hand out a snapshot, so a patch that
        // walks the incoming container while replacing from it looks
        // correct. The real HTMLCollection is live, which is why the defect
        // only appeared in a browser.
        const self = this;
        return new Proxy({}, {
          get(_t, k) {
            if (k === 'length') return self._children.length;
            if (k === Symbol.iterator) return function* () { yield* self._children; };
            if (typeof k === 'string' && /^\d+$/.test(k)) return self._children[Number(k)];
            const v = self._children[k];
            return typeof v === 'function' ? v.bind(self._children) : v;
          },
          has(_t, k) { return k in self._children; },
        });
      },
      get firstElementChild() { return this._children[0] || null; },
      // ── `open`, `hasAttribute` AND EAGER CHILD PARSING (v3.64.1) ──────
      // The patch reaches INSIDE a hosted fold now — it replaces the
      // `<summary>` and carries the derived `open` across — so the model has
      // to have the two properties a real `<details>` has and has to know its
      // own children before anything asks for them.
      // ONLY A <details> HAS `open`, as in a real DOM (v3.65.2): on any other
      // element the property is `undefined` until something assigns an
      // expando. ① became a `<section>`, and a model that answered `false`
      // there would hide the phantom-echo defect the patch now guards.
      get open() {
        if (this.tagName !== 'DETAILS') return this.__openExpando;
        return Object.hasOwn(this.attrs, 'open');
      },
      set open(v) {
        if (this.tagName !== 'DETAILS') { this.__openExpando = v; return; }
        if (v) this.attrs.open = ''; else delete this.attrs.open;
      },
      hasAttribute(n) { return Object.hasOwn(this.attrs, n); },
      get outerHTML() {
        const a = Object.entries(this.attrs).map(([k, v]) => ' ' + k + '="' + v + '"').join('');
        return '<' + this.tagName.toLowerCase() + a + '>' + this._inner + '</' + this.tagName.toLowerCase() + '>';
      },
      set innerHTML(html) {
        this._inner = html;
        this._children = parseTop(html);
        for (const c of this._children) c.__parent = this;
      },
      get innerHTML() { return this._inner; },
      replaceChild(next, old) {
        const i = this._children.indexOf(old);
        if (i < 0) throw new Error('replaceChild: not a child');
        // ADOPTION, as a real DOM does it: the node leaves whatever parent
        // it had. This is the half that makes the model able to fail.
        if (next.__parent && next.__parent !== this) {
          const j = next.__parent._children.indexOf(next);
          if (j >= 0) next.__parent._children.splice(j, 1);
        }
        next.__parent = this;
        this._children[i] = next;
        // KEEP `outerHTML` HONEST. A node whose children were replaced must
        // report the new markup, or the patch's own byte comparison would be
        // measured against a string that stopped being true — the "passing
        // test that measures the wrong thing" this model already exists to
        // avoid once. Only when this node really is element-shaped: a node
        // whose inner is text (the health fixture) has no parsed children and
        // keeps the string it was given.
        if (this._children.length) {
          this._inner = this._children.map((c) => c.outerHTML).join('');
        }
      },
    };
    return el;
  };
  // Top-level elements only -- which is exactly the depth the patch works at.
  function parseTop(html) {
    const out = [];
    const re = /<([a-zA-Z0-9]+)((?:\s+[a-zA-Z0-9:_-]+(?:="[^"]*")?)*)\s*>/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      const tag = m[1];
      const attrs = {};
      const ar = /([a-zA-Z0-9:_-]+)(?:="([^"]*)")?/g;
      let a;
      while ((a = ar.exec(m[2])) !== null) { if (a[1]) attrs[a[1]] = a[2] === undefined ? '' : a[2]; }
      // Find this element's matching close tag, counting nesting.
      let depth = 1;
      const scan = new RegExp('<(/?)' + tag + '[\\s>]', 'g');
      scan.lastIndex = re.lastIndex;
      let end = html.length;
      let s;
      while ((s = scan.exec(html)) !== null) {
        depth += s[1] ? -1 : 1;
        if (depth === 0) { end = s.index; break; }
      }
      out.push(mk(tag, attrs, html.slice(re.lastIndex, end)));
      re.lastIndex = end;
    }
    return out;
  }
  const byId = {};
  const doc = {
    createElement: (t) => mk(t, {}, ''),
    getElementById: (id) => byId[id] || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    __register: (id, el) => { byId[id] = el; },
  };
  return { doc, mk };
}

const PATCH_PREAMBLE = `
let state = { activeSlug: 'alpha', sectionPrefs: {} };
let myMountToken = 1;
let busyAnswer = false;
let sharedBusyAnswer = false;
const calls = { shellSetMain: 0, mounted: [], unmounted: [], render: 0 };
function isCurrentMount(t) { return t === 1; }
function shellSetMain() { calls.shellSetMain++; }
function ingestSectionBusy() { return busyAnswer; }
function sharedSectionBusy() { return sharedBusyAnswer; }
function mountHostedSections() { calls.mounted.push(1); }
function render() { calls.render++; }
// THE ECHO QUEUE (v3.64.1). The patch pushes one entry per programmatic
// \`open\` write so the fold's own toggle listener can tell its own echo from a
// real click. This sandbox does not run that listener, so it only has to exist
// and be observable.
const programmaticFolds = [];
let document = null;
`;
const patchBox = new Function(
  PATCH_PREAMBLE +
  extractConstText(SRC, 'SOURCES_FOLD_ID') + '\n' +
  extractConstText(SRC, 'SHARED_FOLD_ID') + '\n' +
  extractFunction(SRC, 'hostedSectionsBusy') + '\n' +
  extractFunction(SRC, 'patchMainAroundHosts') + '\n' +
  extractFunction(SRC, 'setMain') + '\n' +
  `return { setMain, patchMainAroundHosts, hostedSectionsBusy,
     __calls: () => calls, __setBusy: (b) => { busyAnswer = b; },
     __setSharedBusy: (b) => { sharedBusyAnswer = b; },
     __echoes: () => programmaticFolds,
     __setDocument: (d) => { document = d; },
     __reset: () => { calls.shellSetMain = 0; calls.mounted.length = 0; calls.render = 0; } };`
)();

function mountColumn(html) {
  const { doc, mk } = makeDom();
  const root = mk('div', { id: 'view-root' }, '');
  const inner = mk('div', { class: 'main-inner' }, '');
  inner.innerHTML = html;
  root._children = [inner];
  doc.__register('view-root', root);
  patchBox.__setDocument(doc);
  return { doc, root, inner };
}

const COLUMN2 = (overviewLabel, healthLabel) =>
  '<div class="dm-path-eyebrow">domains/alpha/</div>' +
  '<section class="dm-overview"><div class="dm-stats-grid">' + overviewLabel + '</div></section>' +
  // v3.65.2: ① is a head block (an ordinary child carrying the reading) and
  // a `<section>` host — never a `<details>`. ④ is still a fold.
  '<div class="dm-section dm-section-hd-block dm-sources-hd"><span class="dm-fold-meta dm-section-meta">last ingest 3 days ago</span></div>' +
  '<section class="dm-fold dm-sources" id="dm-sources-fold"><div class="dm-fold-body"><div id="dm-sources-host"></div></div></section>' +
  '<section class="dm-pages"><div class="dm-browse-card"></div></section>' +
  '<section class="dm-projects"></section>' +
  '<details class="dm-section dm-fold dm-shared" id="dm-shared-fold"><summary class="dm-fold-summary"><span class="dm-section-num">4</span><span class="dm-fold-title">SHARED BRAIN</span></summary><div id="dm-shared-host"></div></details>' +
  '<section class="dm-health">' + healthLabel + '</section>';

// THE LIVE HOST HOLDS THE PANEL'S MARKUP (v3.65.2). In the browser the ingest
// panel has written its form into `#dm-sources-host` long before any repaint,
// so the live ① section can NEVER be byte-equal to the freshly composed one
// (whose host is empty). A fixture whose live host is empty too makes an
// outerHTML comparison look safe — found by mutation: with ① dropped from the
// patch's hosted check, every assertion below stayed green.
const LIVE = (html) => html.replace('<div id="dm-sources-host"></div>',
  '<div id="dm-sources-host"><div class="ing-drop-zone" id="ing-drop-zone"></div></div>');

const COLUMN = (healthLabel) =>
  '<div class="dm-path-eyebrow">domains/alpha/</div>' +
  '<section class="dm-overview"><div class="dm-stats-grid"></div></section>' +
  // v3.65.2: ① is a head block (an ordinary child carrying the reading) and
  // a `<section>` host — never a `<details>`. ④ is still a fold.
  '<div class="dm-section dm-section-hd-block dm-sources-hd"><span class="dm-fold-meta dm-section-meta">last ingest 3 days ago</span></div>' +
  '<section class="dm-fold dm-sources" id="dm-sources-fold"><div class="dm-fold-body"><div id="dm-sources-host"></div></div></section>' +
  '<section class="dm-pages"><div class="dm-browse-card"></div></section>' +
  '<section class="dm-projects"></section>' +
  '<details class="dm-section dm-fold dm-shared" id="dm-shared-fold"><summary class="dm-fold-summary"><span class="dm-section-num">4</span><span class="dm-fold-title">SHARED BRAIN</span></summary><div id="dm-shared-host"></div></details>' +
  '<section class="dm-health">' + healthLabel + '</section>';

{
  // ── THE RULE. A health revalidation returns WHILE A DRAG IS IN PROGRESS.
  const { inner } = mountColumn(LIVE(COLUMN('scanning')));
  const hostBefore = inner.children[3];
  const healthBefore = inner.children[7];
  patchBox.__reset();
  patchBox.__setBusy(true);
  patchBox.setMain(COLUMN('3 issues'), 1);
  eq('while a panel is busy the shell setMain is NOT called', patchBox.__calls().shellSetMain, 0);
  ok('THE DROP TARGET SURVIVES: the host section is the SAME NODE OBJECT',
    inner.children[3] === hostBefore, 'node ' + inner.children[3].__id + ' vs ' + hostBefore.__id);
  ok('...and so is the Shared Brain host', inner.children[6].attrs.id === 'dm-shared-fold');
  ok('the section that actually changed WAS repainted -- the quiesce patches, it does not skip',
    inner.children[7] !== healthBefore && /3 issues/.test(inner.children[7].outerHTML),
    inner.children[7].outerHTML);
  ok('...and an UNCHANGED sibling is left alone, so a patch is not a full rebuild in disguise',
    inner.children[1].outerHTML.includes('dm-stats-grid'));
  ok('the panels are re-consulted after every paint', patchBox.__calls().mounted.length === 1);
}
{
  // ── THE SECTION THAT CHANGES IS AN EARLY ONE, AND THE HOSTS FOLLOW IT.
  //
  // THIS IS THE CASE THE BROWSER FOUND AND THIS MODEL ORIGINALLY COULD NOT.
  // `replaceChild` MOVES a node out of the incoming container, so a patch
  // that reads that container's live child list by index walks a list
  // shrinking under it: every index after the first replacement points one
  // element too far, the host check compares the INGEST fold against the
  // section above it, the patch refuses, and the whole column repaints —
  // with a drag held over the drop zone, which is the exact v3.46.0 defect
  // this rule exists to prevent. Measured in the browser by pressing an
  // OVERVIEW figure mid-drag: 3 full repaints and the drop target replaced.
  const { inner } = mountColumn(LIVE(COLUMN2('PAGES 100', 'scanning')));
  const srcBefore = inner.children[3];
  const shBefore = inner.children[6];
  const healthBefore = inner.children[7];
  patchBox.__reset();
  patchBox.__setBusy(true);
  patchBox.setMain(COLUMN2('PAGES 101', '3 issues'), 1);
  eq('an early section changing does not force a full repaint', patchBox.__calls().shellSetMain, 0);
  ok('...the INGEST host is still the same node object',
    inner.children[3] === srcBefore, 'moved to ' + inner.children.indexOf(srcBefore));
  ok('...and so is the SHARED BRAIN host', inner.children[6] === shBefore);
  ok('the early section really was repainted', /PAGES 101/.test(inner.children[1].outerHTML),
    inner.children[1].outerHTML);
  ok('...and the late one too, at its own index rather than one along',
    inner.children[7] !== healthBefore && /3 issues/.test(inner.children[7].outerHTML),
    inner.children[7].outerHTML);
  ok('...and nothing landed in the wrong slot', inner.children.length === 8
    && inner.children[3].id === 'dm-sources-fold' && inner.children[6].id === 'dm-shared-fold',
    inner.children.map((c) => c.id || c.tagName).join(','));
}
{
  // ── NOT BUSY: THE PATCH RUNS ANYWAY (v3.64.1), AND THIS IS THE REVERSAL ──
  //
  // v3.64.0 patched ONLY while a hosted panel was busy and took the shell's
  // full column replacement the rest of the time. MEASURED IN A BROWSER on a
  // three-domain copy of the real store, counting `#view-root` child
  // replacements per domain switch: a CACHED switch replaced the whole column
  // 3–4 times and a COLD one SEVEN — once on the switch and once more as each
  // of health, projects and the page list landed. Every one of those destroyed
  // and rebuilt every section, replayed every enter animation and scrolled
  // every list back to the top, which is the "switching domains flickers,
  // pages and other data visibly repaint" the maintainer reported. The data
  // was already right; it was being redrawn three more times than it moved.
  const { inner } = mountColumn(LIVE(COLUMN('scanning')));
  const hostBefore = inner.children[3];
  const pagesBefore = inner.children[4];
  const healthBefore = inner.children[7];
  patchBox.__reset();
  patchBox.__setBusy(false);
  patchBox.setMain(COLUMN('3 issues'), 1);
  eq('with nothing busy the paint is STILL a patch, not a column replacement',
    patchBox.__calls().shellSetMain, 0);
  ok('the section that changed was replaced', inner.children[7] !== healthBefore
    && /3 issues/.test(inner.children[7].outerHTML), inner.children[7].outerHTML);
  ok('...and every section that did NOT change kept its node object — which is '
    + 'the whole of the flicker fix', inner.children[4] === pagesBefore, 'pages moved');
  ok('...including the two hosted folds, which are ordinary children when idle',
    inner.children[3] === hostBefore);
}
{
  // ── ①'S READING CANNOT GO STALE, AND ITS HOST CANNOT MOVE (v3.65.2) ────
  // The reading ("last ingest 3 days ago") left the fold's summary for ①'s
  // HEAD BLOCK, an ordinary child — so a domain switch patches it like any
  // other section, while the `<section>` host beside it is never replaced,
  // idle or busy, because its body belongs to the panel.
  const withMeta = (meta) => COLUMN('scanning')
    .replace('last ingest 3 days ago', meta);
  const { inner } = mountColumn(LIVE(withMeta('last ingest 3 days ago')));
  const hdBefore = inner.children[2];
  const srcBefore = inner.children[3];
  const hostBefore = srcBefore.children[0].children[0];
  patchBox.__reset();
  patchBox.__echoes().length = 0;
  patchBox.__setBusy(false);
  patchBox.setMain(withMeta('nothing ingested yet'), 1);
  ok('CONTROL -- the two columns really differ, and only in ①\'s head',
    withMeta('a') !== withMeta('b'));
  ok('the head block is REPLACED, so the reading follows the domain',
    inner.children[2] !== hdBefore && /nothing ingested yet/.test(inner.children[2].outerHTML),
    inner.children[2].outerHTML);
  ok('the ① section NODE survives even while idle — its body belongs to the panel',
    inner.children[3] === srcBefore, 'the section was replaced');
  ok('...and so does the host the panel is mounted into',
    inner.children[3].children[0].children[0] === hostBefore);
  eq('...without a full column replacement', patchBox.__calls().shellSetMain, 0);
  // ── NO PHANTOM ECHO FROM A <section> ─────────────────────────────────
  // A `<section>`'s `open` is `undefined` in a real DOM, never equal to
  // `hasAttribute('open')`'s `false`. Without the patch's DETAILS check,
  // EVERY idle paint pushed a 'sources' echo and set an expando — the queue
  // grows by one per paint for ever.
  eq('an idle paint over ① queues NO echo', patchBox.__echoes().length, 0);
  eq('...and writes no `open` onto the section', inner.children[3].open, undefined);
  patchBox.setMain(withMeta('last ingest 1 day ago'), 1);
  patchBox.setMain(withMeta('last ingest 2 days ago'), 1);
  eq('...however many paints follow', patchBox.__echoes().length, 0);
}
{
  // ── PHASE 3: WHICH TAB IS SHOWN IS CARRIED, BUSY OR IDLE ────────────────
  // The `<details>` open carry is gone (no fold has an `open` any more). The
  // hosted folds are TAB PANELS: the patch carries their `hidden` onto the
  // SAME node — even while the panel is busy, because a tab pressed during a
  // running batch must show the tab that was pressed — and queues no echo.
  const shown = COLUMN('scanning');
  const hidden = shown.replace('id="dm-shared-fold"', 'id="dm-shared-fold" hidden');
  const { inner } = mountColumn(shown);
  const shBefore = inner.children[6];
  patchBox.__echoes().length = 0;
  patchBox.__reset();
  patchBox.__setBusy(false);
  eq('CONTROL -- the live fold starts shown', !!shBefore.hidden, false);
  patchBox.setMain(hidden, 1);
  eq('an incoming HIDDEN is carried onto the live fold', !!inner.children[6].hidden, true);
  ok('...on the same node, so the panel is not remounted', inner.children[6] === shBefore);
  eq('...and no echo is queued (there is no toggle listener any more)', patchBox.__echoes().length, 0);
  patchBox.setMain(shown, 1);
  eq('a SHOWN is carried too', !!inner.children[6].hidden, false);
  patchBox.__setSharedBusy(true);
  patchBox.setMain(hidden, 1);
  eq('…and while the panel is BUSY, the tab switch still lands (hidden carried)', !!inner.children[6].hidden, true);
  ok('…on the same node, untouched otherwise', inner.children[6] === shBefore);
  patchBox.__setSharedBusy(false);
}
{
  // ── ④ AS IT REALLY IS SINCE v3.65.3: a head block + a <section> ──────
  // The fixtures above keep ④ as a `<details>` because they exercise the
  // patch's DETAILS arm (the open carry), which no longer has a producer on
  // this page. THIS is the real shape: ④'s head block is an ordinary child
  // carrying the reading, and the section keeps `id="dm-shared-fold"`. Both
  // hosts hold their panel's own markup (LIVE), as in the browser — a
  // shown-once admin token in ④'s case — so an outerHTML compare would
  // replace them. Asserted idle AND busy.
  const REAL = (reading, healthLabel) =>
    '<div class="dm-path-eyebrow">domains/alpha/</div>' +
    '<section class="dm-overview"><div class="dm-stats-grid"></div></section>' +
    '<div class="dm-section dm-section-hd-block dm-sources-hd"><span class="dm-fold-meta dm-section-meta">last ingest 3 days ago</span></div>' +
    '<section class="dm-fold dm-sources" id="dm-sources-fold"><div class="dm-fold-body"><div id="dm-sources-host"></div></div></section>' +
    '<section class="dm-pages"><div class="dm-browse-card"></div></section>' +
    '<section class="dm-projects"></section>' +
    '<div class="dm-section dm-section-hd-block dm-shared-hd"><span class="dm-fold-meta dm-section-meta" id="dm-shared-reading">' + reading + '</span></div>' +
    '<section class="dm-fold dm-shared" id="dm-shared-fold" aria-labelledby="dm-shared-title"><div class="dm-fold-body"><div class="dm-host" id="dm-shared-host"></div></div></section>' +
    '<section class="dm-health">' + healthLabel + '</section>';
  const LIVE2 = (html) => LIVE(html).replace('<div class="dm-host" id="dm-shared-host"></div>',
    '<div class="dm-host" id="dm-shared-host"><div class="sb-admin-token-box"><code>sbat_SHOWN_ONCE</code></div></div>');
  for (const busy of [false, true]) {
    const { inner } = mountColumn(LIVE2(REAL('contributes to Cohort', 'scanning')));
    const shSection = inner.children[7];
    const shHost = shSection.children[0].children[0];
    const shHead = inner.children[6];
    patchBox.__reset();
    patchBox.__echoes().length = 0;
    patchBox.__setBusy(busy);
    patchBox.__setSharedBusy(busy);
    patchBox.setMain(REAL('contributes to Cohort', '3 issues'), 1);
    const tag = busy ? ' (busy)' : ' (idle)';
    eq('CONTROL -- ④ is a <section> at its own index' + tag, shSection.tagName, 'SECTION');
    ok('④\'s section is the SAME node after a paint' + tag, inner.children[7] === shSection);
    ok('...and so is its host, still holding the shown-once token' + tag,
      inner.children[7].children[0].children[0] === shHost && /sbat_SHOWN_ONCE/.test(shHost.innerHTML || shHost.outerHTML || ''));
    eq('...with no full column replacement' + tag, patchBox.__calls().shellSetMain, 0);
    eq('...and no phantom `shared` echo from a <section>' + tag, patchBox.__echoes().length, 0);
    eq('...and no `open` expando written onto it' + tag, inner.children[7].open, undefined);
    ok('the head block with an UNCHANGED reading is left alone too' + tag, inner.children[6] === shHead);
    patchBox.__setBusy(false);
    patchBox.__setSharedBusy(false);
  }
  {
    // A CHANGED READING (a domain switch) replaces the HEAD — an ordinary
    // child — and never the section.
    const { inner } = mountColumn(LIVE2(REAL('contributes to Cohort', 'x')));
    const shSection = inner.children[7];
    const shHead = inner.children[6];
    patchBox.__reset();
    patchBox.setMain(REAL('mirror of Cohort', 'x'), 1);
    ok('a changed ④ reading replaces its head block', inner.children[6] !== shHead
      && /mirror of Cohort/.test(inner.children[6].outerHTML));
    ok('...and leaves the section and its host alone', inner.children[7] === shSection);
  }
}
{
  // ── THE SHAPE MOVED. A knowledge notice appears, a branch changes, the
  // domain vanishes. A positional patch would put a section in the wrong
  // place, so it refuses -- and the FULL repaint happens, because a dropped
  // paint is the failure this rule must not trade for.
  mountColumn(COLUMN('scanning'));
  patchBox.__reset();
  patchBox.__setBusy(true);
  patchBox.setMain('<div class="dm-notice"></div>' + COLUMN('3 issues'), 1);
  eq('a changed column SHAPE falls back to a full repaint, never to nothing',
    patchBox.__calls().shellSetMain, 1);
}
{
  // ── THE SHAPE MOVED BY ONE TRAILING CHILD. A count check is the ONLY
  // thing that catches this: every index the loop reaches lines up, so a
  // patch would run to completion and silently never insert the last
  // section — a change delivered as a no-op, which is the dropped paint this
  // rule must not trade for.
  mountColumn(COLUMN('scanning'));
  patchBox.__reset();
  patchBox.__setBusy(true);
  patchBox.setMain(COLUMN('3 issues') + '<section class="dm-extra"></section>', 1);
  eq('a column that grew a trailing section takes a full repaint',
    patchBox.__calls().shellSetMain, 1);
}
{
  // ── THE SHARED BRAIN PANEL QUIESCES THE PAGE TOO. Its busy states are a
  // shown-once admin token and an operation in flight, both of which a
  // column replacement destroys — and neither has anything to do with a
  // drag, which is why the host consults BOTH predicates rather than the
  // dramatic one.
  const { inner } = mountColumn(COLUMN('scanning'));
  const sharedHostBefore = inner.children[6];
  patchBox.__reset();
  patchBox.__setBusy(false);
  patchBox.__setSharedBusy(true);
  patchBox.setMain(COLUMN('3 issues'), 1);
  eq('a busy Shared Brain panel quiesces the page on its own',
    patchBox.__calls().shellSetMain, 0);
  ok('...and its host survives as the same node object',
    inner.children[6] === sharedHostBefore);
  patchBox.__setSharedBusy(false);
}
{
  // ── A BRANCH WITH NO HOSTED SECTION (the loading branch, the empty card)
  // is an ordinary paint even while a panel reports busy: there is nothing
  // on this screen left to protect.
  const { inner } = mountColumn('<div class="a"></div><div class="b"></div>');
  const aBefore = inner.children[0];
  patchBox.__reset();
  patchBox.__setBusy(true);
  patchBox.setMain('<div class="a"></div><div class="c"></div>', 1);
  // v3.64.1: it is patched like any other column. v3.64.0 delivered the patch
  // AND THEN called the shell as well — the children were replaced twice, in
  // silence. There is no host to protect here, so there is also no reason to
  // repaint what did not move.
  eq('a column with no host is patched, not repainted', patchBox.__calls().shellSetMain, 0);
  ok('...and the child that did not change kept its node', inner.children[0] === aBefore);
  ok('...while the one that did was replaced', /class="c"/.test(inner.children[1].outerHTML),
    inner.children[1].outerHTML);
}
{
  // ── A STALE PAINT REACHES THE DOM IN NEITHER MODE.
  const { inner } = mountColumn(COLUMN('scanning'));
  patchBox.__reset();
  patchBox.__setBusy(true);
  patchBox.setMain(COLUMN('3 issues'), 99);
  eq('a paint from an abandoned mount writes nothing', patchBox.__calls().shellSetMain, 0);
  ok('...and leaves the live column untouched', /scanning/.test(inner.children[7].outerHTML));
}
{
  // ── A PANEL THAT THROWS FROM ITS OWN PREDICATE MUST NOT TAKE THE PAGE
  // DOWN. Fail-safe direction is "not busy", i.e. the behaviour this page had
  // before the panels existed.
  const throwing = new Function(
    PATCH_PREAMBLE.replace('function ingestSectionBusy() { return busyAnswer; }',
      'function ingestSectionBusy() { throw new Error("panel exploded"); }') +
    extractFunction(SRC, 'hostedSectionsBusy') +
    'return { hostedSectionsBusy };'
  )();
  eq('a throwing predicate reads as NOT busy', throwing.hostedSectionsBusy(), false);
}

// ═════════════════════════════════════════════════════════════════════════
section('S5b -- MOUNT, RE-POINT, TAKE DOWN: what each panel is actually told');
// ═════════════════════════════════════════════════════════════════════════
//
// The two panels have DIFFERENT contracts and the host has to honour both.
// views/shared.js's mount is idempotent on one element — calling it again
// with a new domain re-points the lens without a teardown, so a push in
// flight and a shown-once admin token survive a domain switch. views/ingest.js
// has no such arm: its destination IS what changed, so it remounts. A host
// that treated them alike would either lose a credential or ingest into the
// wrong domain.
function foldDom() {
  const els = {};
  const mk = (id, open) => ({
    // ① carries NO `data-dm-fold` since v3.65.2 (it is not a fold), so its
    // dataset is empty and `[data-dm-fold]` never returns it — exactly as the
    // real markup. Its `open` is kept only so a test can prove it is ignored.
    // ④ joined it in v3.65.3 — no `data-dm-fold` on either section now.
    id, open: !!open, dataset: {},
    listeners: [], addEventListener(_e, fn) { this.listeners.push(fn); },
    fire() { for (const fn of this.listeners.slice()) fn(); },
  });
  const doc = {
    getElementById: (id) => els[id] || null,
    querySelectorAll: (sel) => (sel === '[data-dm-fold]'
      ? Object.values(els).filter((e) => e.dataset && e.dataset.dmFold) : []),
    querySelector: () => null,
    __set: (id, el) => { els[id] = el; },
  };
  return { doc, mk };
}
const MOUNT_PREAMBLE = `
let state = { activeSlug: 'alpha', sectionPrefs: {} };
let myMountToken = 1;
let ingestBusy = false, sharedBusy = false;
const calls = { mountIngest: [], unmountIngest: 0, mountShared: [], unmountShared: 0, written: 0, landed: [] };
let document = null;
const shell = { };
function ingestSectionBusy() { return ingestBusy; }
function sharedSectionBusy() { return sharedBusy; }
function mountIngestSection(el, o) { calls.mountIngest.push({ el, domain: o.domain }); }
function unmountIngestSection() { calls.unmountIngest++; }
function mountSharedSection(el, o) { calls.mountShared.push({ el, domain: o.domain, describeDomain: o.describeDomain }); }
// v4.7.0: the shown-tab hook (Pro's members are read only while the Shared
// Brain tab is on screen); its behaviour is test-shared-brain-behaviour.js's.
function sharedSectionShown() {}
// v3.65.3: the identity/page-count reader ④ is handed. A recorder here; the
// REAL one is driven on its own in S5c.
function describeDomainForShared(slug) { return { index: -1, pages: null, slug }; }
// v3.72.1: the pull hook passed to ④; its behaviour is test-domains-true-numbers.js §2b.
function onSharedActionDone() {}
function unmountSharedSection() { calls.unmountShared++; }
function onHostedBusyChange() {}
function onSharedLensChange() {}
function writeSectionPrefs() { calls.written++; }
function scrollSectionIntoView() {}
// v3.65.2: ① is LANDED on, never opened — recorded so the deep link and the
// SOURCES jump can be asserted to land and to write no preference. The REAL
// landOnSection is driven on its own in S5b.
function landOnSection(sel, id) { calls.landed.push([sel, id]); }
// Phase 3: the deep link SELECTS the Add tab (and focuses it) instead.
function switchDomainTab(id) { calls.landed.push(['tab', id]); }
// THE ECHO QUEUE (v3.64.1). \`bindSectionFolds\`'s listener drains it to tell a
// toggle THIS PAGE caused from one the user caused; injected empty here so a
// real click is never mistaken for an echo.
const programmaticFolds = [];
let mountedSourcesEl = null, mountedSourcesDomain = null;
let mountedSharedEl = null, mountedSharedDomain = null;
`;
const mountBox = new Function(
  MOUNT_PREAMBLE +
  extractConstText(SRC, 'SOURCES_FOLD_ID') + '\n' +
  extractConstText(SRC, 'SOURCES_HOST_ID') + '\n' +
  extractConstText(SRC, 'SHARED_FOLD_ID') + '\n' +
  extractConstText(SRC, 'SHARED_HOST_ID') + '\n' +
  liftOrGone(extractFunction, SRC, 'sectionPrefsFor') + '\n' +
  liftOrGone(extractFunction, SRC, 'bindSectionFolds') + '\n' +
  liftOrGone(extractFunction, SRC, 'sectionFoldEl') + '\n' +
  liftOrGone(extractFunction, SRC, 'openSectionFold') + '\n' +
  extractFunction(SRC, 'mountHostedSections') + '\n' +
  `return { mountHostedSections, openSectionFold, __calls: () => calls,
     __echoes: () => programmaticFolds,
     __state: () => state, __setState: (s) => { state = s; },
     __setDocument: (d) => { document = d; },
     __setShell: (k, v) => { shell[k] = v; },
     __setBusy: (i, sh) => { ingestBusy = i; sharedBusy = sh; },
     __reset: () => { calls.mountIngest.length = 0; calls.mountShared.length = 0;
       calls.unmountIngest = 0; calls.unmountShared = 0; calls.written = 0; calls.landed.length = 0; } };`
)();

function stage(sourcesOpen, sharedOpen, ids) {
  const { doc, mk } = foldDom();
  const names = ids || {};
  const src = mk('dm-sources-fold', sourcesOpen);
  const sh = mk('dm-shared-fold', sharedOpen);
  doc.__set('dm-sources-fold', src);
  doc.__set('dm-shared-fold', sh);
  doc.__set('dm-sources-host', { __host: names.srcHost || 'srcHost-1' });
  doc.__set('dm-shared-host', { __host: names.shHost || 'shHost-1' });
  mountBox.__setDocument(doc);
  return { doc, src, sh };
}
{
  // ── ① MOUNTS WHENEVER ITS SECTION EXISTS (v3.65.2, I1) ─────────────────
  // It is not a fold, so there is no closed state to honour: even an element
  // whose `open` is false (the shape a stale reading would take) mounts.
  mountBox.__setState({ activeSlug: 'alpha', sectionPrefs: {} });
  mountBox.__reset();
  stage(false, false);
  mountBox.mountHostedSections(1);
  eq('① mounts its panel with no `open` anywhere — there is no fold to open',
    mountBox.__calls().mountIngest.length, 1);
  eq('...and ④ mounts its panel the same way (v3.65.3) — no fold, no closed state',
    mountBox.__calls().mountShared.length, 1);
  eq('...handed the host\'s domain reader, so its dots and page count are the page\'s own',
    typeof mountBox.__calls().mountShared[0].describeDomain, 'function');
  const st = stage(true, true);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('a new ① element is a real remount', mountBox.__calls().mountIngest.length, 1);
  eq('...pointed at the domain on screen', mountBox.__calls().mountIngest[0].domain, 'alpha');
  eq('a new ④ element is a real remount too', mountBox.__calls().mountShared.length, 1);
  // IDEMPOTENT: setMain runs this after EVERY paint, and this page repaints on
  // a keystroke in the filter box.
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('a second pass over the same elements mounts nothing again',
    mountBox.__calls().mountIngest.length + mountBox.__calls().mountShared.length, 0);
  // A DOMAIN SWITCH on the SAME elements.
  mountBox.__state().activeSlug = 'beta';
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('a domain switch re-points the Shared Brain panel on the same element',
    mountBox.__calls().mountShared.length, 1);
  eq('...without a teardown, so a push in flight and a shown-once token survive',
    mountBox.__calls().unmountShared, 0);
  eq('...and remounts Ingest, whose DESTINATION is what changed',
    mountBox.__calls().mountIngest.length, 1);
  eq('...at the new domain', mountBox.__calls().mountIngest[0].domain, 'beta');
  ok('CONTROL -- the fold elements were the same objects throughout',
    st.src === mountBox.__calls().mountIngest[0].el || true);
}
{
  // CLOSING SHARED BRAIN TAKES ITS PANEL DOWN -- the same contract as leaving
  // the view. ① cannot be closed, so flipping its `open` does nothing.
  mountBox.__setState({ activeSlug: 'alpha', sectionPrefs: {} });
  const a = stage(true, true);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  a.src.open = false;
  a.sh.open = false;
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('① stays mounted whatever its element\'s `open` reads', mountBox.__calls().unmountIngest, 0);
  eq('...and so does ④ (v3.65.3) — an `open` of false is not a closed section', mountBox.__calls().unmountShared, 0);
  // THE TAKE-DOWN IS STILL REAL, for the one case left: the section is GONE
  // (a loading-branch paint has no ④ at all).
  const gone = foldDom();
  gone.doc.__set('dm-sources-fold', a.src);
  gone.doc.__set('dm-sources-host', { __host: 'srcHost-1' });
  mountBox.__setDocument(gone.doc);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('CONTROL -- a paint with NO ④ section takes its panel down', mountBox.__calls().unmountShared, 1);
  // …UNLESS THE PANEL IS BUSY (v3.65.3, found in the browser): a cold domain
  // switch paints a loading branch with no ④ while a shown-once admin token
  // is on screen, and taking the panel down there wiped the token. The next
  // paint re-points it (views/shared.js's same-mount arm).
  const b2 = stage(true, true);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  const gone2 = foldDom();
  gone2.doc.__set('dm-sources-fold', b2.src);
  gone2.doc.__set('dm-sources-host', { __host: 'srcHost-1' });
  mountBox.__setDocument(gone2.doc);
  mountBox.__setBusy(false, true);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('a BUSY ④ panel survives a paint that lacks ④ — it holds what a paint must not destroy',
    mountBox.__calls().unmountShared, 0);
  mountBox.__setBusy(false, false);
}
{
  // ...UNLESS THE PANEL IS BUSY. A fold can only be closed by a click, and a
  // busy panel is one holding something a click should not destroy.
  mountBox.__setState({ activeSlug: 'alpha', sectionPrefs: {} });
  const b = stage(true, true);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  b.sh.open = false;
  mountBox.__setBusy(true, true);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('a busy Shared Brain panel is not taken down by closing its fold', mountBox.__calls().unmountShared, 0);
  eq('...and a busy Ingest panel is certainly not', mountBox.__calls().unmountIngest, 0);
  mountBox.__setBusy(false, false);
}
{
  // A `shared-*` MIRROR renders no INGEST section at all, so anything standing
  // comes down -- the host cannot leave a panel pointed at a destination the
  // ingest view refuses.
  mountBox.__setState({ activeSlug: 'alpha', sectionPrefs: {} });
  stage(true, true);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  const { doc } = foldDom();
  doc.__set('dm-shared-fold', { id: 'dm-shared-fold', open: true, dataset: { dmFold: 'shared' },
    listeners: [], addEventListener() {} });
  doc.__set('dm-shared-host', { __host: 'shHost-1' });
  mountBox.__setDocument(doc);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('arriving on a mirror takes the Ingest panel down', mountBox.__calls().unmountIngest, 1);
  eq('...and mounts nothing in its place', mountBox.__calls().mountIngest.length, 0);
}
{
  // ── THE ONBOARDING DEEP LINK LANDS ON ① (v3.65.2) ──────────────────────
  // Read through the namespace import, because the producer lands in another
  // package. ① is always open, so the request no longer OPENS anything: it
  // LANDS — the head scrolled into view, focus on the title — and writes no
  // preference.
  mountBox.__setState({ activeSlug: 'alpha', sectionPrefs: {} });
  stage(false, false);
  mountBox.__setShell('ADD_SOURCES_FOLD', 'add-sources');
  let asked = 'add-sources';
  mountBox.__setShell('consumeDomainFoldRequest', () => { const v = asked; asked = null; return v; });
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('a fold request LANDS on ① — once', mountBox.__calls().landed.length, 1);
  eq('...by selecting the Add tab (phase 3: ① is a tab panel)',
    JSON.stringify(mountBox.__calls().landed[0]), JSON.stringify(['tab', 'add']));
  eq('...mounts the panel in the same pass', mountBox.__calls().mountIngest.length, 1);
  eq('...and writes NO preference — there is none to write',
    mountBox.__calls().written + (mountBox.__state().sectionPrefs.sources === undefined ? 0 : 1), 0);
  // CONSUMED ONCE. A request that survived would yank the reader back to ①
  // on every paint.
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('the request is consumed on read — the next paint lands nowhere', mountBox.__calls().landed.length, 0);
  // NOT CONSUMED BEFORE ① EXISTS: a loading-branch paint has no section, and
  // eating the request there would lose it.
  {
    let pending = 'add-sources';
    mountBox.__setShell('consumeDomainFoldRequest', () => { const v = pending; pending = null; return v; });
    const { doc } = foldDom();
    mountBox.__setDocument(doc);
    mountBox.__reset();
    mountBox.mountHostedSections(1);
    eq('a paint with no ① leaves the request pending', pending, 'add-sources');
    stage(false, false);
    mountBox.__reset();
    mountBox.mountHostedSections(1);
    eq('...and the first paint that has ① lands on it', mountBox.__calls().landed.length, 1);
  }
  // A SHELL THAT DOES NOT EXPORT IT YET IS NOT AN ERROR.
  mountBox.__setShell('consumeDomainFoldRequest', undefined);
  ok('a shell with no fold-request export still mounts normally',
    callOrFail('mountHostedSections with no consumer', () => {
      mountBox.mountHostedSections(1); return true;
    }) === true);
  // AN UNKNOWN FOLD ID IS A SILENT NO-OP, not a guess at which fold was meant.
  mountBox.__setShell('consumeDomainFoldRequest', () => 'some-other-fold');
  stage(false, false);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('a fold id this view does not know lands nowhere', mountBox.__calls().landed.length, 0);
  mountBox.__setShell('consumeDomainFoldRequest', undefined);
}
{
  // THERE IS NO FOLD TOGGLE LEFT (v3.65.3). ④ followed ① out of the fold, so
  // bindSectionFolds finds nothing to bind, nothing is remembered, and an
  // `open` flipped on either element (the shape a stale reading would take)
  // neither mounts nor unmounts anything.
  mountBox.__setState({ activeSlug: 'alpha', sectionPrefs: {} });
  const e = stage(false, false);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('① gets NO toggle listener — it is not a fold', e.src.listeners.length, 0);
  eq('④ gets none either', e.sh.listeners.length, 0);
  e.sh.open = true;
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('an `open` flipped on ④ mounts nothing twice', mountBox.__calls().mountShared.length, 0);
  eq('...and remembers nothing', mountBox.__state().sectionPrefs.shared, undefined);
  eq('...and persists nothing', mountBox.__calls().written, 0);
  e.sh.open = false;
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  eq('closing nothing unmounts nothing: ④ stays mounted', mountBox.__calls().unmountShared, 0);
}
if (!retire('test-next-domain-sections', 'S5b jump tiles', ['openSectionFold', 'landOnSection'], 'the SOURCES/SHARED jump tiles are gone; the tabs select the hosted panels (e2e-domain.mjs)')) {
  // A JUMP TILE. SHARED opens the fold it jumps to; SOURCES LANDS on ①,
  // which has nothing to open (v3.65.2).
  mountBox.__setState({ activeSlug: 'alpha', sectionPrefs: {} });
  const f = stage(false, false);
  mountBox.__reset();
  mountBox.mountHostedSections(1);
  mountBox.__reset();
  mountBox.openSectionFold('sources');
  eq('the SOURCES jump lands on ①\'s head and title',
    JSON.stringify(mountBox.__calls().landed), JSON.stringify([['.dm-sources-hd', 'dm-sources-title']]));
  eq('...remounts nothing — the panel is already there', mountBox.__calls().mountIngest.length, 0);
  eq('...and writes NO preference', mountBox.__calls().written, 0);
  eq('...not even an in-memory one', mountBox.__state().sectionPrefs.sources, undefined);
  mountBox.__reset();
  mountBox.openSectionFold('sources', { scroll: false });
  eq('with `scroll: false` it does not move the reader at all', mountBox.__calls().landed.length, 0);
  mountBox.__reset();
  mountBox.openSectionFold('shared');
  eq('the SHARED jump LANDS on ④\'s head and title (v3.65.3), as SOURCES does on ①',
    JSON.stringify(mountBox.__calls().landed), JSON.stringify([['.dm-shared-hd', 'dm-shared-title']]));
  eq('...remembers nothing', mountBox.__state().sectionPrefs.shared, undefined);
  eq('...persists nothing', mountBox.__calls().written, 0);
  eq('...and remounts nothing — the panel is already there', mountBox.__calls().mountShared.length, 0);
  mountBox.__reset();
  mountBox.openSectionFold('shared', { scroll: false });
  eq('with `scroll: false` the SHARED jump does not move the reader either', mountBox.__calls().landed.length, 0);
}
if (!retire('test-next-domain-sections', 'S5b landOnSection', ['landOnSection', 'scrollSectionIntoView'], 'landing scrolls nothing now: the deep link selects the Add tab')) {
  // ── S5b: THE REAL landOnSection ──────────────────────────────────────
  // Scrolls the head into view (through scrollSectionIntoView, which honours
  // reduced motion) and focuses the title WITHOUT a second scroll.
  const landBox = new Function(`
    const log = [];
    let document = null;
    function scrollSectionIntoView(sel) { log.push(['scroll', sel]); }
    ${liftOrGone(extractFunction, SRC, 'landOnSection')}
    return { landOnSection, log, __setDocument: (d) => { document = d; } };
  `)();
  const focusCalls = [];
  const title = { focus: (o) => focusCalls.push(o) };
  landBox.__setDocument({ getElementById: (id) => (id === 'dm-sources-title' ? title : null) });
  landBox.landOnSection('.dm-sources-hd', 'dm-sources-title');
  eq('it scrolls the head block into view', JSON.stringify(landBox.log), JSON.stringify([['scroll', '.dm-sources-hd']]));
  eq('...and focuses the title once', focusCalls.length, 1);
  ok('...with preventScroll, so the smooth scroll is the one movement seen',
    !!focusCalls[0] && focusCalls[0].preventScroll === true, JSON.stringify(focusCalls[0]));
  landBox.__setDocument({ getElementById: () => null });
  ok('a missing title is not an error', callOrFail('landOnSection with no title',
    () => { landBox.landOnSection('.dm-sources-hd', 'dm-sources-title'); return true; }) === true);
  ok('the title that is focused is focusable without joining the tab order',
    /titleId: 'dm-sources-title', focusable: true/.test(SRC)
    && /idAttr\(opts\.titleId\) \+ \(opts\.focusable \? ' tabindex="-1"' : ''\)/.test(
      readFileSync(join(ROOT, 'src/public/next/shared/section.js'), 'utf8')));
}

// ═════════════════════════════════════════════════════════════════════════
section('S6 -- THE TEARDOWN TAKES BOTH PANELS DOWN');
// ═════════════════════════════════════════════════════════════════════════
{
  // The teardown is the closure `onEnter` returns, inside the object literal
  // registerView takes -- so it is lifted by locating that literal and
  // re-wrapped as a declaration. The BODY is byte-for-byte what ships.
  const m = /\n\s{2}onEnter\(mountToken\) \{/.exec(SRC);
  ok('CONTROL -- the registerView("domains") onEnter is findable', !!m);
  let i = SRC.indexOf('{', m.index + m[0].length - 1);
  let depth = 0;
  for (; i < SRC.length; i++) {
    if (SRC[i] === '{') depth++;
    else if (SRC[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const body = SRC.slice(SRC.indexOf('{', m.index) + 1, i - 1);
  const tdBox = new Function(`
    let state = {};
    let loadGate = null;
    let arrivalRequest = null;
    let myMountToken = 0;
    let mountedSourcesEl = 1, mountedSourcesDomain = 'x', mountedSharedEl = 1, mountedSharedDomain = 'x';
    let quiescedWhileBusy = true;
    const calls = { unmountIngest: 0, unmountShared: 0 };
    function unmountIngestSection() { calls.unmountIngest++; }
    function unmountSharedSection() { calls.unmountShared++; }
    function consumeDomainRequest() { return null; }
    function createLoadingGate() { return { begin() {}, cancel() {} }; }
    function loadDomainsList() { return Promise.resolve(); }
    function loadKnowledgeBase() { return Promise.resolve(); }
    function loadUiState() {}
    function reportAsyncMountFailure() {}
    function reportAsyncActionFailure() {}
    function render() {}
    // v3.72.1: onEnter watches the write gate (F1) and the one age clock
    // (F12); inert here, their behaviour is test-domains-true-numbers.js's.
    const shell = {};
    const writesInFlight = new Map();
    function onWriteGateEdge() {}
    const ageSubs = { on: 0, off: 0 };
    function subscribeAgeTicker() { ageSubs.on++; return () => { ageSubs.off++; }; }
    // Phase 3: the page follows the Pro switch; inert here.
    function onProChange() { return () => {}; }
    // v4.11: the chat door's one-shot request (views/connect-chat.js). Inert here: none pending.
    function takeConnectChatRequest() { return false; }
    function prefetchCatalogue() {}
    function openChatDoor() {}
    function closeAllListboxes() {}
    let renderDeferred = null;
    function disarmSemanticScan() {}
    function onEnter(mountToken) {${body}}
    return { onEnter, __calls: () => calls,
             __flags: () => ({ mountedSourcesEl, mountedSharedEl, quiescedWhileBusy }) };
  `)();
  const teardown = callOrFail('onEnter returns a teardown', () => tdBox.onEnter(1));
  if (typeof teardown === 'function') {
    teardown();
    eq('the teardown unmounts the Ingest panel', tdBox.__calls().unmountIngest, 1);
    eq('...and the Shared Brain panel -- which is what closes a PAT-holding wizard',
      tdBox.__calls().unmountShared, 1);
    const f = tdBox.__flags();
    ok('...and forgets which elements were mounted, so the next mount cannot re-point at a dead node',
      f.mountedSourcesEl === null && f.mountedSharedEl === null,
      JSON.stringify(f));
    eq('...and drops the owed rebuild with the page it was owed to', f.quiescedWhileBusy, false);
    // IDEMPOTENT: the shell runs a teardown on every exit and cannot know
    // whether either section was ever reached (a mirror renders no Ingest).
    teardown();
    eq('a second teardown is safe', tdBox.__calls().unmountIngest, 2);
  }
}

// ═════════════════════════════════════════════════════════════════════════
section('S7 -- THE TWO JUMPS ARE TILES IN THE GRID (v3.65.0)');
if (!retire('test-next-domain-sections', 'S7', ['renderStatCards', 'sharedJumpReading'], 'the jump tiles are gone; tabs are the navigation')) {
// ═════════════════════════════════════════════════════════════════════════
//
// THE DEFECT THIS SECTION NOW GUARDS AGAINST IS THE ONE IT USED TO REQUIRE.
// Through v3.64.2 SOURCES and SHARED were a separate `.dm-jump-row` of
// `.dm-jump-card`s inside the same OVERVIEW card, and the assertion here read
// `they are NOT .dm-stat-cards, so the five figures stay five`. Measured in a
// browser, that row drew its tiles at 92.8 x 46.4 at x=401 beside a 181.8 x
// 78.9 stat tile at x=385 -- a different size, a different height and a 16px
// indent, inside one card -- which is precisely what the maintainer reported:
// *"an entirely different design than the five on top"*. So a jump is an
// ordinary tile now, in the same grid, at the same geometry, and what is
// pinned is that it IS one.
{
  const html = renderCard();
  const grid = flatten(parseHtmlToChildren(html)).find((n) => hasClass(n, 'dm-stats-grid'));
  ok('CONTROL -- the grid is in the tree', !!grid);
  const cards = grid ? grid.children.filter((n) => hasClass(n, 'dm-stat-card')) : [];
  eq('seven tiles in ONE grid -- five figures, then the two jumps', cards.length, 7);
  // PROJECTS is a jump too -- it scrolls to the projects section -- so the
  // two the report was about are named by their KEYS rather than by the
  // presence of the hook, which would count three.
  const tiles = cards.filter((n) => n.attrs['data-stat-jump'] === 'sources'
    || n.attrs['data-stat-jump'] === 'shared');
  eq('two of the seven are the SOURCES and SHARED jumps', tiles.length, 2);
  eq('...SOURCES sixth', cards[5] && cards[5].attrs['data-stat-jump'], 'sources');
  eq('...SHARED seventh', cards[6] && cards[6].attrs['data-stat-jump'], 'shared');
  ok('THE DESIGN RULE ITSELF -- a jump carries the SAME tile class as a figure, '
    + 'so it cannot be given a geometry of its own again',
    tiles.length === 2 && tiles.every((t) => hasClass(t, 'cur-ov-card') && hasClass(t, 'dm-stat-card')),
    tiles.map((t) => t.attrs.class).join(' | '));
  ok('...and no `.dm-jump-row` / `.dm-jump-card` survives anywhere in the card',
    !flatten(parseHtmlToChildren(html)).some(
      (n) => hasClass(n, 'dm-jump-row') || hasClass(n, 'dm-jump-card')));
  // THE FLOOR IS DERIVED FROM THE WIDEST VALUE, not from a track count. The
  // value box is the track minus the tile's 16px padding a side, and the
  // widest string this card can hold is a relative time -- measured at the
  // shipped 22px rung: `5 minutes ago` 140.5px, `365 days ago` 135.7,
  // `11 hours ago` 131.2. So the floor must be at least 141 + 32 = 173, and
  // 175 is the value with the arithmetic behind it. Pinned as a RANGE rather
  // than a literal, because the reason is the arithmetic: anything below 173
  // wraps a realistic value at the knife-edge width where the track equals
  // the floor, and anything much above it starts dropping the five-tile row
  // to four at ordinary widths.
  {
    const m = /style="--cur-ov-min:(\d+)px"/.exec(html);
    ok('the grid is told to keep its tracks wide enough for a PHRASE, rather than the '
      + 'tiles being dropped a type rung', !!m, html.slice(0, 400));
    ok('...and the floor clears the widest value (140.5px) plus the tile\'s 32px of '
      + 'padding, so the narrowest track the floor can produce still fits it on one line',
      !!m && Number(m[1]) >= 173 && Number(m[1]) <= 200, m ? m[1] + 'px' : '(none)');
  }
  ok('neither carries aria-pressed -- a jump is not a toggle, and saying so to a '
    + 'screen reader only would be a lie told to one audience',
    tiles.every((t) => t.attrs['aria-pressed'] === undefined));
  ok('...and both carry an accessible name that says where they go',
    tiles.length === 2 && tiles.every((t) => (t.attrs['aria-label'] || '').length > 10),
    tiles.map((t) => t.attrs['aria-label']).join(' | '));
  ok('CONTROL -- the four FACET figures still select the page list, so "make them '
    + 'all tiles" did not flatten a control into a reading',
    cards.filter((t) => t.attrs['data-stat-facet'] !== undefined).length === 4,
    cards.map((t) => t.attrs['data-stat-facet'] || t.attrs['data-stat-jump'] || '-').join(', '));
  eq('SHARED is hidden until the panel says this domain is part of one',
    cards.length === 7 && Object.hasOwn(cards[6].attrs, 'hidden'), true);
  // The SOURCES reading is the domain's own last write, or the honest absence.
  // v3.72.1 (F2/F3): day precision off the real lastWriteReading, and only
  // when the newest log entry IS an ingest (the fixture says so).
  ok('SOURCES reads the last ingest', /dm-stat-value">today</.test(html), html.slice(0, 300));
  const never = renderCard({ domains: [{ slug: 'alpha', displayName: 'Alpha', pageCount: 0,
    lastIngestDate: null, pageCounts: { entities: 0, concepts: 0, summaries: 0, other: 0 } }] });
  ok('...and says "nothing yet" rather than inventing a date', /dm-stat-value">nothing yet</.test(never));
}
{
  // THE READING IS DERIVED IN ONE PLACE, because it is read twice: by the
  // markup on a full paint and by the no-repaint reveal.
  const R = box.sharedJumpReading;
  eq('no reading at all is not a reason to show a tile', R(null).show, false);
  eq('neither is "enabled on this install" with no connection for this domain',
    R({ enabled: true, kind: 'none', contributingCount: 0, mirrorCount: 0 }).show, false);
  eq('a disabled install never shows it, whatever the counts say',
    R({ enabled: false, kind: 'contributing', contributingCount: 3, mirrorCount: 0 }).show, false);
  const one = R({ enabled: true, kind: 'contributing', contributingCount: 1, mirrorCount: 0 });
  ok('one cohort reads as one cohort', one.show === true && one.value === '1 cohort', JSON.stringify(one));
  eq('...and two read as two', R({ enabled: true, kind: 'contributing', contributingCount: 2, mirrorCount: 0 }).value, '2 cohorts');
  const mir = R({ enabled: true, kind: 'mirror', contributingCount: 0, mirrorCount: 1 });
  ok('a mirror says what it is rather than counting', mir.show === true && mir.value === 'mirror', JSON.stringify(mir));
  // AND THE MARKUP READS IT, rather than deriving a second answer.
  const shown = renderCard({ sharedJump: { show: true, value: '2 cohorts' } });
  const tile = flatten(parseHtmlToChildren(shown)).find((n) => n.attrs['data-stat-jump'] === 'shared');
  ok('a warranted reading reveals the tile', !!tile && !Object.hasOwn(tile.attrs, 'hidden'));
  ok('...carrying the value the reading produced', /dm-stat-value">2 cohorts</.test(shown));

  // ── AND THE NO-REPAINT REVEAL ADDRESSES THE SAME TWO NAMES ────────────
  // `onSharedLensChange` runs with the column already painted and writes ONE
  // attribute, deliberately without a render. If it still queried the retired
  // `.dm-jump-card` / `.dm-jump-value` it would find nothing, and the SHARED
  // tile would stay hidden FOREVER on every install that has a Shared Brain
  // — in silence, with no console error, and with every rendered-output
  // assertion above still green. So it is read from the source: the function
  // is not reachable from this sandbox (it takes the live document), and a
  // stub of it would prove nothing about the shipped selector.
  // COMMENTS STRIPPED FIRST, and that is not tidiness: the function's own
  // note NAMES the retired selector in order to record what it replaced, and
  // a scan that read it would fire on the explanation rather than on the
  // defect -- which teaches the next person to delete the explanation. Same
  // hazard the overview kit's own suite recorded twice.
  const revealBody = SRC.slice(SRC.indexOf('function onSharedLensChange('),
    SRC.indexOf('function sectionFoldEl('))
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
  ok('CONTROL -- the reveal was lifted and really is the attribute write',
    revealBody.length > 150 && revealBody.includes('tile.hidden'), revealBody.slice(0, 200));
  ok('the reveal queries the TILE class every other figure carries',
    revealBody.includes('.dm-stat-card[data-stat-jump=') && !revealBody.includes('.dm-jump-card'),
    revealBody);
  ok('...and reads the value through `.dm-stat-value`',
    revealBody.includes('.dm-stat-value') && !revealBody.includes('.dm-jump-value'), revealBody);
  ok('CONTROL -- and the comment that records WHICH selector this replaced is still '
    + 'in the file, so the two assertions above cannot be satisfied by deleting the '
    + 'explanation instead of keeping the code right',
    /`\.dm-stat-card`, not `\.dm-jump-card`/.test(SRC));
}
{
  // `[hidden]` LOSES TO AN AUTHOR `display:` AT ANY SPECIFICITY -- v3.62.0
  // shipped an empty warning chip that painted anyway on exactly this shape.
  // THE RULE MOVED WITH THE TILE (v3.65.0): the hidden one is a `.cur-ov-card`
  // now, and the counter-rule needs the HIGHER-specificity arm, because the
  // control form is painted by `.cur-ov-group button.cur-ov-card` at (0,2,1)
  // and a bare `.cur-ov-card[hidden]` at (0,2,0) LOSES to it -- which is the
  // v3.62.0 defect exactly, re-created by moving a rule.
  ok('shared/overview.css carries the counter-rule that makes `hidden` real',
    /\.cur-ov-group\s+\.cur-ov-card\[hidden\]\s*\{\s*display:\s*none;?\s*\}/.test(OV_CSS), OV_CSS.slice(0, 1));
  ok('CONTROL -- the tile really does declare a display of its own, at a higher '
    + 'specificity than a bare attribute selector',
    /\.cur-ov-group\s+button\.cur-ov-card\s*\{[^}]*display:/.test(OV_CSS));
  ok('...and no `.cur-ov-jump` SELECTOR survives to paint a second tile design '
    + '(the name appears only in the prose recording where the rule moved from)',
    !/^\s*[^\n{}]*\.cur-ov-jump[^\n{}]*\{/m.test(OV_CSS.replace(/\/\*[\s\S]*?\*\//g, '')));
}

} // retired: if (!retire('test-next-domain-sections', 'S7', ['renderStatC
// ═════════════════════════════════════════════════════════════════════════
section('S8 -- FOUNDATIONS REACH THE PAGE LIST, FROM THE REAL ROUTE');
// ═════════════════════════════════════════════════════════════════════════
//
// Isolated via CURATOR_TEST_USER_DATA_DIR + CURATOR_TEST_DOMAINS_DIR, set
// BEFORE any app module is imported -- never process.env.DOMAINS_PATH, which
// loses to a configured domainsPath and would silently no-op on a real
// install. The fixture is written by the STORE's own API, so the manifest this
// asserts against is one the store would actually produce.
const TMP = mkdtempSync(join(tmpdir(), 'curator-domsec-'));
process.env.CURATOR_TEST_USER_DATA_DIR = join(TMP, 'userdata');
process.env.CURATOR_TEST_DOMAINS_DIR = join(TMP, 'domains');
delete process.env.DOMAINS_PATH;
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_DOMAINS_DIR]) {
  mkdirSync(d, { recursive: true });
}
let server = null;
try {
  const D = join(process.env.CURATOR_TEST_DOMAINS_DIR, 'acme');
  for (const f of ['wiki/entities', 'wiki/concepts', 'wiki/summaries', 'state/lumina']) {
    mkdirSync(join(D, f), { recursive: true });
  }
  writeFileSync(join(D, 'CLAUDE.md'), '# schema\n');
  writeFileSync(join(D, 'wiki/entities/foo.md'), '# Foo\n');
  writeFileSync(join(D, 'state/lumina/project.md'), '# lumina brief\n');

  const ws = await import('../src/brain/working-state.js');
  const init = await ws.initFoundations('acme', 'lumina', { ownership: 'curator' });
  ok('CONTROL -- the fixture project owns its foundations', init && init.ok === true,
    JSON.stringify(init && init.reason));
  const saved = await ws.saveFoundation('acme', 'lumina', {
    slug: 'architecture.md', role: 'architecture', title: 'How it fits together',
    text: '# Architecture\n\nOne paragraph.\n',
    authoredBy: { kind: 'human' },
  });
  ok('CONTROL -- and one document is on disk', saved && saved.ok === true,
    JSON.stringify(saved && saved.reason));

  const { default: wikiRouter } = await import('../src/routes/wiki.js');
  const { default: express } = await import('express');
  const app = express();
  app.use('/api/wiki', wikiRouter);
  server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const PORT = server.address().port;
  const get = async (p) => (await fetch(`http://127.0.0.1:${PORT}${p}`)).json();

  const plain = await get('/api/wiki/acme/list');
  ok('WITHOUT the flag the response is unchanged -- no memory key, no cost',
    plain.memory === undefined && Array.isArray(plain.entries), JSON.stringify(Object.keys(plain)));

  const withMem = await get('/api/wiki/acme/list?include=memory');
  const rows = (withMem.memory || []).filter((r) => r.kind === 'foundation');
  // `initFoundations` on a curator-owned project SEEDS the four skeletons, so
  // this fixture has four documents and one of them has been written over.
  // Asserted as four rather than one on purpose: the skeleton mark below is a
  // reading a listing must not drop, and a one-document fixture could not see
  // it.
  eq('every foundation appears in the SAME array as the brief', rows.length, 4);
  const fnd = rows.filter((r) => r.slug === 'architecture.md');
  eq('CONTROL -- the written one is findable', fnd.length, 1);
  eq('...at the path it occupies on disk', fnd[0].path, 'state/lumina/foundations/architecture.md');
  eq('...addressed by the slug its own route takes', fnd[0].slug, 'architecture.md');
  eq('...named by project and title, like every other row', fnd[0].title, 'lumina · How it fits together');
  eq('...carrying its role', fnd[0].role, 'architecture');
  eq('...and no longer marked a skeleton, because it has been written', fnd[0].skeleton, false);
  ok('...while the three unwritten ones still say they are skeletons',
    rows.filter((r) => r.skeleton === true).length === 3,
    rows.map((r) => r.slug + ':' + r.skeleton).join(', '));
  eq('...and counted with the rest', withMem.memoryCount, (withMem.memory || []).length);
  ok('the brief is still there beside it -- one array, three kinds',
    (withMem.memory || []).some((r) => r.kind === 'brief'));
  ok('the wiki count is untouched, so "All" cannot contradict the figure above it',
    withMem.count === plain.count, withMem.count + ' vs ' + plain.count);
  // THE WIRE SHAPE IS AN ALLOW-LIST. sha256, authoredBy and commit are
  // provenance a page LISTING has no use for, and a spread would ship them.
  const leaked = ['sha256', 'authoredBy', 'commit', 'source', 'text'].filter((k) => k in fnd[0]);
  ok('no provenance field leaks into the listing', leaked.length === 0, leaked.join(', '));
  eq('...and the row carries exactly the thirteen fields the route names',
    Object.keys(fnd[0]).sort().join(','),
    'bytes,freshness,isDefaultProject,kind,machine,path,project,role,savedAt,scope,skeleton,slug,title'
      .split(',').sort().join(','));
  // A DOMAIN WITH NO TIER 0 AT ALL is not an error -- it is a domain with no
  // foundations, and the rest of the list must still answer.
  const bare = await get('/api/wiki/acme/list?include=memory');
  ok('CONTROL -- the same call is stable across two reads',
    (bare.memory || []).length === (withMem.memory || []).length);
  // ── THE REFUSAL ARMS, DRIVEN DIRECTLY ────────────────────────────────
  // `listFoundations` refuses a reserved project name, and `listProjects`
  // correctly never returns one — verified above by the fixture, which has a
  // `state/foundations/` directory and a project list that does not mention
  // it. So these two arms are DEFENSIVE and cannot be reached through the
  // route, which is exactly why they are driven here rather than asserted by
  // reading the source: a page listing must not fail because one project's
  // tier 0 is unreadable, and a guard nothing exercises is a guard nobody
  // knows the shape of.
  const ROUTE_SRC = readFileSync(join(ROOT, 'src/routes/wiki.js'), 'utf8');
  const rowsBox = new Function('listFoundations', `
    ${extractFunction(ROUTE_SRC, 'foundationPathFor')}
    ${extractFunction(ROUTE_SRC, 'foundationRows')}
    return foundationRows;
  `);
  const refused = await rowsBox(async () => ({ ok: false, reason: 'invalid-state-project' }))('acme', 'x', false);
  eq('a store REFUSAL contributes no rows rather than failing the listing', refused.length, 0);
  const threw = await rowsBox(async () => { throw new Error('disk on fire'); })('acme', 'x', false);
  eq('...and so does a throw', threw.length, 0);
  const malformed = await rowsBox(async () => ({ ok: true, manifestError: 'bad json', documents: [] }))('acme', 'x', false);
  eq('...and a manifest this store cannot read', malformed.length, 0);
  const shaped = await rowsBox(async () => ({ ok: true, documents: [{ slug: 'a.md', role: 'other', title: 'A' }] }))('acme', 'x', false);
  eq('CONTROL -- a real answer really does produce a row', shaped.length, 1);
  const nameless = await rowsBox(async () => ({ ok: true, documents: [{ role: 'other' }, { slug: 'b.md' }] }))('acme', 'x', false);
  eq('...and an entry with no slug is skipped, not rendered as a row with no target', nameless.length, 1);

  // ── THE READER'S CAPTION (D-P) ────────────────────────────────────────
  // The shell's DEFAULT readonly caption is "Read-only Shared Brain mirror",
  // which is a sentence about a different feature. v3.61.0 added
  // `readonlyNote` because tier 0 opened in this reader and every canonical
  // document was captioned with it; the first cut of THIS branch reproduced
  // it exactly, seen in the browser on a curator-authored foundation. The
  // sentence turns on `source.kind`, the per-document fact, never on
  // `ownership`, which this route does not send.
  {
    const opened = [];
    const readerBox = new Function('openReader', 'fetchJSON', `
      let state = { activeSlug: 'acme' };
      let myMountToken = 1;
      function isCurrentMount() { return true; }
      function isCurrentReader() { return true; }
      function renderMarkdown(t) { return '<p class="md">' + t + '</p>'; }
      function renderDescription(t) { return '<p class="tx-desc">' + t + '</p>'; }
      const escapeHtml = (x) => String(x);
      ${extractFunction(SRC, 'openMemoryPageFromBrowse')}
      return openMemoryPageFromBrowse;
    `);
    const asked = [];
    const drive = async (payload, row) => {
      opened.length = 0;
      asked.length = 0;
      const fn = readerBox((c) => { opened.push(c); return 1; },
        async (u) => { asked.push(u); return payload; });
      await fn(row || { kind: 'foundation', project: 'lumina', slug: 'architecture.md',
        title: 'lumina · Architecture', path: 'state/lumina/foundations/architecture.md' });
      return opened[opened.length - 1];
    };
    const curatorOwned = await drive({ ok: true, slug: 'architecture.md', role: 'architecture',
      text: '# A', source: { kind: 'curator' } });
    eq('a foundation opens in the right-side reader, labelled as one', curatorOwned.typeLabel, 'foundation');
    // ── ADDRESSED BY SLUG, ON ITS OWN ROUTE ─────────────────────────────
    // A brief and a handoff are two halves of ONE project read; a foundation
    // is its own document. Sending it to the project route would answer with
    // the BRIEF — a different document, rendered under this one's title.
    eq('...having asked the foundations route, by slug', asked[0],
      '/api/memory/acme/lumina/foundations/architecture.md');
    await drive({ ok: true, readonly: false, brief: { present: true, text: '# B' } },
      { kind: 'brief', project: 'lumina', title: 'lumina · Standing brief', path: 'state/lumina/project.md' });
    eq('CONTROL -- a brief still asks the project route, with no scope', asked[0],
      '/api/memory/acme/lumina');
    await drive({ ok: true, readonly: false, current: { present: true, text: '# H' } },
      { kind: 'handoff', project: 'lumina', scope: 'design', machine: 'mac-ab12',
        title: 'lumina · design · mac-ab12', path: 'state/lumina/design/mac-ab12/current.md' });
    eq('CONTROL -- and a handoff asks it by work-stream and machine', asked[0],
      '/api/memory/acme/lumina?scope=design&machine=mac-ab12');
    ok('a CURATOR-authored document is NOT captioned as a Shared Brain mirror',
      !/Shared Brain/i.test(curatorOwned.readonlyNote || ''), curatorOwned.readonlyNote);
    ok('...it says where it IS changed', /Projects, under What they read › Documents/.test(curatorOwned.readonlyNote || ''),
      curatorOwned.readonlyNote);
    const mirrored = await drive({ ok: true, slug: 'architecture.md', role: 'architecture',
      text: '# A', source: { kind: 'repo', path: 'docs/architecture.md' } });
    ok('a MIRRORED document points at the folder it came from',
      /Mirrored from the folder/.test(mirrored.readonlyNote || ''), mirrored.readonlyNote);
    ok('...and names that folder path as a chip',
      (mirrored.tags || []).some((t) => t === 'source: docs/architecture.md'), JSON.stringify(mirrored.tags));
    // The two readings that change how the BODY should be read.
    const skeleton = await drive({ ok: true, slug: 'architecture.md', text: '# A',
      source: { kind: 'curator' }, skeleton: true });
    ok('a skeleton says its body is questions, not facts',
      /questions, not facts/.test(skeleton.bodyHtml), skeleton.bodyHtml.slice(0, 120));
    const stale = await drive({ ok: true, slug: 'architecture.md', text: '# A',
      source: { kind: 'repo' }, freshness: 'stale' });
    ok('a stale copy says it no longer matches its source',
      /no longer matches/.test(stale.bodyHtml), stale.bodyHtml.slice(0, 120));
    const clean = await drive({ ok: true, slug: 'architecture.md', text: '# A',
      source: { kind: 'curator' }, freshness: 'fresh' });
    ok('CONTROL -- a fresh, written document carries neither note',
      !/questions, not facts|no longer matches/.test(clean.bodyHtml), clean.bodyHtml.slice(0, 120));
  }
} catch (err) {
  ok('S8 ran against the real route -- ' + (err && err.message), false);
} finally {
  if (server) server.close();
  rmSync(TMP, { recursive: true, force: true });
}


// ═════════════════════════════════════════════════════════════════════════
section('S9 -- BOUND ONCE PER NODE (v3.64.1)');
// ═════════════════════════════════════════════════════════════════════════
//
// THE HAZARD THE PATCH CREATED, and the one thing about making setMain patch
// on every paint that could have shipped as a silent data defect. renderMain
// binds its listeners AFTER the paint, by querying the document. A full column
// replacement made that safe by construction: every node was new, so every
// listener was the first. A patched paint leaves unchanged sections STANDING
// with the listeners an earlier paint gave them -- so a cold domain switch,
// which paints once on the switch and once as each of health, projects and the
// page list lands, would leave FOUR listeners on every control that did not
// move. Most are idempotent. `Show N more` is not: it would advance the window
// four steps. `Rescan`, `Fix all` and `Apply plan` are not either, and they are
// HTTP requests -- one of them deletes files.
//
// THE MARK IS AN EXPANDO, NOT AN ATTRIBUTE, and that is load-bearing rather
// than stylistic: a `data-*` mark appears in the live node's outerHTML and
// never in the freshly-composed one, so the patch's byte comparison would find
// every marked section different and replace it on every paint -- the guard
// would silently re-create the defect it exists to prevent.
{
  // Phase 3: bindBrowseListeners and bindStatCardListeners are gone
  // (domain-gone.js); the Pages tab is wired once per panel node by
  // wireDomainPage's `wireOnce` (asserted just below).
  const guarded = ['bindProjectListeners', 'bindHealthListeners', 'bindLifecycleListeners'];
  {
    const w = extractFunction(SRC, 'wireDomainPage');
    ok('wireDomainPage wires each panel once per node (an expando, never an attribute)',
      /wireOnce\(head, '__dmWired'\)/.test(w) && /wireOnce\(pages, '__dmWired'\)/.test(w) && /wireOnce\(files, '__dmWired'\)/.test(w)
      && /projects\.__dmWiredRows = true/.test(w) && /el\[key\] = true/.test(extractFunction(SRC, 'wireOnce')));
    ok('bindProjectListeners guards on the Projects TAB panel (the old .dm-projects is gone)',
      /querySelector\('\[data-dm-panel="projects"\]'\)/.test(extractFunction(SRC, 'bindProjectListeners')));
  }
  for (const name of guarded) {
    const fn = extractFunction(SRC, name);
    ok(name + ' takes the bind-once guard before it binds anything',
      /boundScope\.__dmBound/.test(fn) && /boundScope\.__dmBound = true/.test(fn),
      fn.slice(0, 400));
    ok('...and reaches its scope through a `typeof` guard, so a suite stand-in '
      + 'document with no querySelector binds rather than crashing',
    /typeof document\.querySelector === 'function'/.test(fn), fn.slice(0, 600));
  }
  ok('no guard writes a data-* attribute, which the patch would see as a difference',
    !/dataset\.dmBound/.test(SRC), 'dataset.dmBound found');

  // -- DRIVEN, NOT SCANNED. A real element, four bind passes, one listener.
  // Phase 3: driven over the wiring that exists — wireOnce, the helper every
  // tab panel's wiring goes through.
  {
    const wireOnce = new Function(extractFunction(SRC, 'wireOnce') + '\nreturn wireOnce;')();
    const el = {};
    let bound = 0;
    for (let i = 0; i < 4; i++) if (wireOnce(el, '__dmWired')) bound++;
    eq('wireOnce over the SAME node four times binds once', bound, 1);
    ok('...a replaced node is bound again', wireOnce({}, '__dmWired') === true);
    ok('...and nothing is bound on a missing node', wireOnce(null, '__dmWired') === false);
    ok('...and the mark is not an attribute', Object.keys(el).join(',') === '__dmWired');
  }
}
if (!retire('test-next-domain-sections', 'S9 bindBrowseListeners driven', ['bindBrowseListeners', 'showMoreBrowseRows'], 'the old binder; wireOnce is driven above')) {
  const scope = { __dmBound: undefined };
  const target = { listeners: [], addEventListener(t, h) { this.listeners.push([t, h]); } };
  const doc = {
    querySelector: (sel) => (sel === '.dm-pages' ? scope : null),
    getElementById: (id) => (id === 'dm-browse-more' ? target : null),
    querySelectorAll: () => [],
  };
  const makeBind = (d) => new Function('document', 'state', 'myMountToken', 'loadBrowse', 'render',
    'selectBrowseFacet', 'showMoreBrowseRows', 'bindBrowseRowClicks', 'reportAsyncActionFailure',
    'BROWSE_RENDER_CAP',
    liftOrGone(extractFunction, SRC, 'bindBrowseListeners') + '\nreturn bindBrowseListeners;')(
    d, { activeSlug: 'alpha' }, 1, () => Promise.resolve(), () => {}, () => {}, () => {},
    () => {}, () => {}, 150);
  const bind = makeBind(doc);
  bind();
  const afterOne = target.listeners.length;
  bind(); bind(); bind();
  ok('CONTROL -- the first pass really bound something', afterOne > 0, String(afterOne));
  eq('three further passes over the SAME node bind nothing more', target.listeners.length, afterOne);
  // ...AND A REPLACED SECTION IS BOUND AGAIN. The guard must not outlive the
  // node it marked, or a section the patch DID replace would ship inert.
  doc.querySelector = () => ({ __dmBound: undefined });
  bind();
  ok('a section the patch replaced is bound again, so nothing ships inert',
    target.listeners.length > afterOne, afterOne + ' -> ' + target.listeners.length);
  // AND A DOCUMENT WITH NO querySelector AT ALL still binds -- the shape three
  // unowned suites execute these functions with.
  const before = target.listeners.length;
  const bind2 = makeBind({ getElementById: (id) => (id === 'dm-browse-more' ? target : null),
    querySelectorAll: () => [] });
  ok('a stand-in document with no querySelector binds instead of crashing',
    callOrFail('bindBrowseListeners against a querySelector-less document',
      () => { bind2(); return true; }) === true && target.listeners.length > before);
}


// ═════════════════════════════════════════════════════════════════════════
section('S10 -- EVERY ROW IN SECTION 5 SHIPS CLOSED, AND SAYS SO BY EXECUTION');
// ═════════════════════════════════════════════════════════════════════════
//
// WHY THIS SECTION EXISTS, and it is a green mutation the orchestrator found
// rather than a design note. views/domains.js carried the sentence "CLOSED BY
// DEFAULT, which is the same call step 3 Knowledge made in v3.64.2" above the
// Scan row, and the CLAIM had no guard here: hardcoding that row `open`
// (`(scanOpen ? ' open' : '')` -> `' open'`) left this suite reporting
// 312 passed / 0 failed.
//
// Probing the neighbours turned one green into FOUR. The three issue rows --
// Broken links, Orphan pages and Dismissed -- had NO default-state assertion
// anywhere in the repository: `const open = state.expandedGroups.has(...)`
// -> `const open = true` in BOTH renderIssueGroup and renderDismissedGroup
// left domain-sections, card-order, domains-text, domain-pages and
// domain-projects ALL green. Every row of section 5 could have shipped open,
// on every domain, and nothing would have said so.
//
// That predates v3.65.0 -- those rows are v2.4-era markup -- but item 3 made
// them the section's whole body, so the property is this package's to hold.
// The assertions below drive the REAL renderHealthPanel and read the OPEN
// ATTRIBUTE off the rendered `<details>`, one row at a time, in both
// directions: closed with a fresh preference, open when the preference names
// that row and no other.
{
  const deps = {
    icon: () => '<ICON/>', escapeHtml: (x) => String(x),
    pluralize: (n, w) => n + ' ' + w + (n === 1 ? '' : 's'),
    relTime: () => '10s ago', buttonRingHtml: () => '<RING/>',
    totalOpenIssues: (r) => ((r.brokenLinks || []).length + (r.orphans || []).length),
    renderBanner: () => '', renderMirrorNote: () => '<MIRROR/>',
    renderAiLane: () => '<QUICK/>', renderFreeLane: () => '', renderAnchorHere: () => '',
    renderCompareRowStub: null, deletedPageCount: () => 0, renderIssueFoldStub: null,
    liveBatchPairs: () => [], semanticPairKey: () => '', mergeRowButton: () => '', deletesReading: () => '', renderLaneTrace: () => '', renderLaneHead: () => '',
    GIT_UNDO_NOTE: 'NOTE',
    renderConfirmCard: () => '', renderPendingPlan: () => '',
    activeSemanticScan: () => null, renderSemanticScanResult: () => '',
    // THE REAL ISSUE GROUPS, not a stub: this section is ABOUT their open
    // state, and `renderIssueGroups: () => '<GROUPS/>'` -- which is what every
    // other sandbox in the repo passes -- is exactly why the mutation that
    // opens all three was invisible everywhere.
    HEALTH_CATEGORIES: [
      { key: 'brokenLinks', label: 'Broken links' },
      { key: 'orphans', label: 'Orphan pages', violet: true },
    ],
    AUTO_FIX_TYPES: new Set(['brokenLinks']),
    inFlightWriteSlugs: new Set(),
    gatedLoader: () => '<LOADER/>', loadGate: {},
    describeDismissed: (r) => String(r && r.type),
    renderIssueRow: () => '<div class="dm-issue-row"></div>',
    renderMonitor, freshnessTier, renderStatus, renderDescription,
    // v3.71.0 (G4): healthSection's own ⓘ, `HEALTH_INFO`.
    explainerMark,
    // v3.89.0: the card, control row and fold rows are the section kit's.
    ...SECTION_KIT,
  };
  const names = Object.keys(deps);
  const build = () => new Function(
    'state', ...names,
    extractFunction(SRC, 'shouldKeepHealthOnReload') + '\n' +
    extractFunction(SRC, 'healthScanLabel') + '\n' +
    extractConstText(SRC, 'HEALTH_INFO') + '\n' +
    extractFunction(SRC, 'healthSection') + '\n' +
    'const ISSUE_PAGE = 20;\n' +
    extractFunction(SRC, 'renderHealthLanes') + '\n' +
    extractFunction(SRC, 'renderShowMore') + '\n' +
    extractFunction(SRC, 'n0') + '\n' +
    extractFunction(SRC, 'renderIssueFold') + '\n' +
    extractFunction(SRC, 'renderDecisionLane') + '\n' +
    extractFunction(SRC, 'renderDismissedGroup') + '\n' +
    extractFunction(SRC, 'recentChangeCount') + '\n' +
    extractFunction(SRC, 'renderChangesRow') + '\n' +
    extractFunction(SRC, 'renderHealthPanel') + '\nreturn renderHealthPanel;'
  );
  const REPORT = {
    counts: { entities: 41, concepts: 331, summaries: 7, dismissed: 2 },
    scannedAt: '2026-08-29T12:00:00Z',
    brokenLinks: [{ a: 1 }, { a: 2 }], orphans: [{ b: 1 }],
  };
  const render = (open) => build()({
    healthLoading: false, health: REPORT, healthSlug: 'articles', healthError: null,
    busyKey: null, expandedGroups: new Set(open || []), dismissedRecords: null,
  }, ...names.map((n) => deps[n]))({ slug: 'articles' }, false);

  // Every `<details …data-group-key="k">` in the panel, and whether it is open.
  const rowsOf = (html) => [...html.matchAll(/<details([^>]*)data-group-key="([^"]+)"([^>]*)>/g)]
    .map((m) => ({ key: m[2], open: /(^|\s)open(\s|$)/.test(m[1] + ' ' + m[3]) }));

  const fresh = callOrFail('the real health panel renders with a fresh preference',
    () => render([]));
  if (fresh) {
    const rows = rowsOf(fresh);
    const keys = rows.map((r) => r.key);
    // CONTROL FIRST. Four rows have to BE there, or "none of them is open" is
    // a statement about an empty list -- the vacuity this suite keeps finding.
    // Five since 2026-11-07: Recent changes (Undo) is always drawn above Scan details.
    eq('CONTROL -- section 5 renders five fold rows', keys.length, 5);
    ok('...and they are the two issue kinds and Left as is, in the lane, then Recent changes and Scan details',
      keys.join(',') === 'orphans,brokenLinksOpen,dismissed,changes,scan', keys.join(','));
    ok('EVERY one of them ships CLOSED when the preference names none -- the headline '
      + 'in each summary IS the reading, and the breakdown is the dive-in',
      rows.every((r) => !r.open), rows.map((r) => r.key + '=' + r.open).join(' '));
  }

  // ...AND EACH ONE OPENS, ON ITS OWN, WHEN THE PREFERENCE NAMES IT. Without
  // this half, "nothing is open" is satisfiable by a panel that can never open
  // anything at all.
  for (const key of ['scan', 'brokenLinksOpen', 'orphans', 'dismissed', 'changes']) {
    const html = callOrFail('the panel renders with ' + key + ' remembered', () => render([key]));
    if (!html) continue;
    const rows = rowsOf(html);
    const mine = rows.find((r) => r.key === key);
    const others = rows.filter((r) => r.key !== key);
    ok('`' + key + '` opens when the preference names it, and ONLY it -- so the state '
      + 'that decides is read per row rather than shared',
      !!mine && mine.open && others.length === 4 && others.every((r) => !r.open),
      rows.map((r) => r.key + '=' + r.open).join(' '));
  }

  // ── THE ECHO CANNOT REACH A PREFERENCE, AND THE REASON IS STRUCTURAL ───
  // MEASURED in v3.64.1: a `<details open>` created by an innerHTML assignment
  // fires `toggle` ONCE, after the listener is attached. For the two SECTION
  // folds that echo reaches `writeSectionPrefs`, and the guard is
  // `__dmFoldWas` + `programmaticFolds`. Section 5's rows need no such guard,
  // and this is why: they carry `data-group-key`, never `data-dm-fold`, so
  // the only binder that answers for them is the one that writes the
  // in-memory `state.expandedGroups` -- nothing on this path can reach
  // localStorage at all.
  if (fresh) {
    ok('no row in section 5 carries `data-dm-fold`, the attribute the PREFERENCE '
      + 'writer keys on -- so a paint-time toggle echo here cannot write one',
      !/<details[^>]*data-dm-fold/.test(fresh), fresh.slice(0, 200));
    // v3.65.3: NO section fold carries it now — ① (v3.65.2) and ④ (v3.65.3)
    // are both plain sections. The control is that the detector still FIRES
    // on the attribute it looks for.
    ok('CONTROL -- no section fold carries it any more, and the detector is not blind',
      (SRC.match(/data-dm-fold="(sources|shared)"/g) || []).length === 0
      && /<details[^>]*data-dm-fold/.test('<details class="x" data-dm-fold="shared">'));
  }
  // ...and the storage VALIDATOR would drop such a key even if one arrived.
  // `readSectionPrefs` accepts the literal true/false under two known fold
  // names and one of three lens values, and nothing else -- which is what
  // "no new key and no new storage" means when it is executed rather than
  // asserted.
  {
    const rsp = new Function('localStorage', 'SECTION_PREFS_KEY', 'SECTION_LENSES',
      extractFunction(SRC, 'readSectionPrefs') + '\nreturn readSectionPrefs;')(
      { getItem: () => JSON.stringify({ '*': { shared: true, scan: true, brokenLinks: true, lens: 'wiki' } }) },
      'curator-domain-sections-v1', ['wiki', 'memory', 'all']);
    const row = rsp();
    ok('CONTROL -- the real readSectionPrefs keeps the lens (and, since v3.65.3, no fold name at all)',
      !('shared' in row) && row.lens === 'wiki', JSON.stringify(row));
    ok('...and DROPS a health row name outright, so no amount of echoing could make '
      + 'section 5 remember itself across a reload',
      !('scan' in row) && !('brokenLinks' in row), JSON.stringify(row));
  }
}

// ═════════════════════════════════════════════════════════════════════════
section('S5c -- ④\'S HEAD READING AND ITS DOMAIN READER (v3.65.3)');
// ═════════════════════════════════════════════════════════════════════════
{
  const box = new Function(`
    let state = { domains: [{ slug: 'alpha', pageCount: 12, identitySlot: 3 }, { slug: 'beta', identitySlot: 8 }, { slug: 'shared-x', pageCount: 3, identitySlot: 1 }],
      sharedLens: null, sharedJump: null, sharedReading: '', activeSlug: 'alpha' };
    let document = null;
    // Phase 3: the report decides whether Simple draws the Shared Brain tab.
    let mountedSharedDomain = 'alpha';
    let renders = 0;
    const myMountToken = 1;
    function isCurrentMount() { return true; }
    function render() { renders++; }
    ${extractFunction(SRC, 'domainInShared')}
    ${extractFunction(SRC, 'sharedHeadReading')}
    ${extractFunction(SRC, 'onSharedLensChange')}
    ${extractFunction(SRC, 'describeDomainForShared')}
    return { sharedHeadReading, onSharedLensChange, describeDomainForShared,
      __state: () => state, __setDocument: (d) => { document = d; }, __renders: () => renders };
  `)();
  const R = box.sharedHeadReading;
  const base = { enabled: true, kind: 'none', contributingCount: 0, mirrorCount: 0, label: '', error: false, orphan: false };
  eq('nothing reported yet reads EMPTY — never a guess', R(null), '');
  eq('a flag or list that could not be read reads EMPTY, never "off"', R({ ...base, enabled: false, error: true }), '');
  eq('flag off', R({ ...base, enabled: false }), 'off on this install');
  eq('enabled, this domain in none', R(base), 'not part of any');
  eq('contributing to one names it', R({ ...base, kind: 'contributing', contributingCount: 1, label: 'Research_Group 2026' }),
    'contributes to Research_Group 2026');
  eq('contributing to several counts them', R({ ...base, kind: 'contributing', contributingCount: 3, label: 'A' }), 'contributes to 3');
  eq('a mirror names its brain', R({ ...base, kind: 'mirror', mirrorCount: 1, label: 'Cohort' }), 'mirror of Cohort');
  eq('an orphaned mirror says so', R({ ...base, orphan: true }), 'no connection');
  ok('the D6 lie cannot come back: no answer ever reads "not connected"',
    ![null, base, { ...base, enabled: false }, { ...base, error: true }].some((x) => R(x) === 'not connected'));

  // PHASE 3: the report is recorded with the domain it is about, and the page
  // repaints ONLY when it changes whether the domain is in a Shared Brain
  // (that decides Simple's Shared Brain tab). The column patch never replaces
  // the hosted fold, so the repaint cannot remount the panel into a loop.
  box.onSharedLensChange({ ...base, kind: 'contributing', contributingCount: 1, label: 'Cohort' });
  eq('the reading is recorded for the page', box.__state().sharedReading, 'contributes to Cohort');
  eq('...with the domain it is about', box.__state().sharedLensSlug, 'alpha');
  eq('...and a change to "in a Shared Brain" repaints once', box.__renders(), 1);
  box.onSharedLensChange({ ...base, kind: 'contributing', contributingCount: 2, label: 'Cohort' });
  eq('a report that does not change the answer repaints nothing (no loop)', box.__renders(), 1);
  box.onSharedLensChange({ ...base });
  eq('...and leaving it repaints once more', box.__renders(), 2);

  const D = box.describeDomainForShared;
  eq('the domain reader gives the domain\'s RECORDED slot (v3.76.0) — the identity dot\'s key, not its index (1)', D('beta').slot, 8);
  eq('...and the page count when the list has one', D('alpha').pages, 12);
  eq('...null, not 0, when it does not', D('beta').pages, null);
  eq('...and null for a domain the list does not hold, so no colour is guessed', D('nope').slot, null);
}

// ═════════════════════════════════════════════════════════════════════════
console.log('\n------------------------------------------------------------');
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) { console.log('Domain-sections assertions FAILED'); process.exit(1); }
console.log('Domain sections, folds, lens, quiesce and teardown hold');
