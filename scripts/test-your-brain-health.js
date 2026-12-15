#!/usr/bin/env node
/**
 * test-your-brain-health.js — OFFLINE. Your brain › Health (the "Your brain"
 * redesign, owner decisions B-4 … B-8 and B-21, pictures y2 / y3 / y5 / y7 / p1,
 * 2026-12-02).
 *
 * WHAT IT HOLDS
 *   §1  B-4 the ring counts PAGES: every check's per-page attribution, a page in
 *       any choice counts there, a page that cannot be placed NEVER counts as
 *       fine, and the totals add up.
 *   §2  B-5 ONE list in order (Free repairs → Your choices → Not checked yet →
 *       Recent changes / Left as is), one unit per number on every row and in the
 *       legend, choices named by outcome, a deleting choice says so on its row.
 *   §3  B-6 the ONE primary by state: a choice waits → the first choice's button;
 *       none → Repair N pages · free; nothing → no primary. Exactly one.
 *   §4  Repair N pages · free calls ONLY the free types through /fix — never
 *       /fix-all-safe and never a type that deletes (requests intercepted).
 *   §5  Never-hide and Simple/Pro parity over the REAL Health render (the same
 *       lifted code the page runs), both modes, every arm.
 *   §6  The drawer: a merge choice's destructive button names what it deletes,
 *       asks first, and the press asks ON ITS ROW (no write); a pair's Review…
 *       opens the review desk, whose 500 ms seen-gate and server basis are the
 *       desk's own (scripts/test-merge-basis-gate.js, test-next-semantic-gate.js
 *       — this suite proves the choice never bypasses it).
 *   §K  F4 B: the quiet "Add publication dates" row (count > 0, never on a
 *       mirror, never in the ring or counts, the outcome kept on the row in both
 *       modes) and its drawer (preview words, one primary, basis only in Pro).
 *   §7  Y-S1: a domain switch draws the SAME domain's cached report at once with
 *       "checking…" and every action held; another domain's cache never shows.
 *
 * EVERYTHING RUNS REAL CODE: views/domain/health-{model,page}.js are imported,
 * and the view's functions are cut out of views/domains.js by brace-matching
 * (this repo's house technique) and run with `new Function` against the REAL
 * kit (section.js, ai-run.js, drawer.js, status.js, text.js). Only I/O, the
 * shell's icon and the compare job are stood in for.
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageParityFaults, proGuardFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';
import { SECTION_KIT } from './test-helpers/section-kit.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
const MODEL = await import('../src/public/next/views/domain/health-model.js');
const PAGE = await import('../src/public/next/views/domain/health-page.js');
const { renderRunsOn, renderSpent, aiActionDisabledAttrs } = await import('../src/public/next/shared/ai-run.js');
const { renderStatus } = await import('../src/public/next/shared/text.js');
const { marker } = await import('../src/public/next/shared/status.js');
const DRAWER = await import('../src/public/next/shared/drawer.js');
const { infoTip, button: kitButton } = await import('../src/public/next/shared/button.js');
const { formatUsdHonest, formatUsdTypical } = await import('../src/public/next/shared/format-usd.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

function extract(source, name) {
  const re = new RegExp(`(?:^|\\n)(?:async\\s+)?function ${name}\\s*\\(`);
  const m = re.exec(source);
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
// A `const NAME = [ … ];` or `= { … };` spanning lines, brace-matched.
function extractConstBlock(source, name) {
  const re = new RegExp(`(?:^|\\n)const ${name} = ([\\[{(]|new )`);
  const m = re.exec(source);
  if (!m) throw new Error(`extractConstBlock: "${name}" not found`);
  const start = m.index + (source[m.index] === '\n' ? 1 : 0);
  let i = start; let d = 0; let seen = false;
  for (; i < source.length; i++) {
    const c = source[i];
    if (c === '[' || c === '{' || c === '(') { d++; seen = true; }
    else if (c === ']' || c === '}' || c === ')') { d--; if (seen && d === 0) { i++; break; } }
  }
  return source.slice(start, source.indexOf(';', i) + 1);
}

// ═══════════════════════════════════════════════════════════════════════════
// THE SANDBOX: the view's Health renderers, as shipped.
// ═══════════════════════════════════════════════════════════════════════════
const FNS = ['renderYourBrainHealth', 'healthRescanButton', 'renderCompareRowV2', 'healthChoiceInputs', 'healthPaidButton', 'healthReviewButton',
  'lastTimeHtml', 'stateAttrs', 'quickAiButton', 'renderLaneTrace', 'n0', 'healthScanLabel', 'recentChangeCount', 'costReadout',
  'formatUsd', 'relTime', 'healthDrawerContent', 'drawerIssueRows', 'renderIssueRow', 'renderShowMore', 'healthPageThatGoes',
  'deletedPageCount', 'describeDismissed', 'changeMeta', 'changeTitleSaysCount', 'undoWords', 'listPages', 'renderOutcomeLine', 'renderAnchorStack',
  'renderAnchorHere', 'renderConfirmCard', 'renderPendingPlan', 'liveBatchPairs', 'activeSemanticScan', 'activeSemanticQuote',
  'semanticCoverageFrom', 'semanticPairKey', 'repairAllFree', 'freeRepairCount', 'confirmFixAllOfType', 'mergeQuestion',
  'renderAnsweredCard', 'healthStackHome', 'undismissIssue', 'dropIssuesLocally', 'changeRecordsWanted'];
const CONSTS = ['PRO_CLEAR_FREE', 'PRO_CLEAR_CHOICE', 'HEALTH_DRAWER_TITLES', 'FREE_REPAIR_TYPES_SET', 'DESTRUCTIVE_FIX_TYPES', 'FREE_REPAIR_ORDER'];

function world(opts) {
  const o = opts || {};
  const inject = {
    ...SECTION_KIT,
    ...MODEL, ...PAGE, marker, infoTip, renderRunsOn, renderSpent, aiActionDisabledAttrs, renderStatus, formatUsdHonest, formatUsdTypical, kitButton,
    drawerContent: DRAWER.drawerContent, drawerSection: DRAWER.drawerSection, drawerChecks: DRAWER.drawerChecks, drawerNote: DRAWER.drawerNote,
    escapeHtml: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    icon: () => '', buttonRingHtml: () => '<span class="ring"></span>', formatAge: () => '2 min ago',
    renderMirrorNote: () => '<div class="tx-status">This domain is a read-only copy of a Shared Brain</div>',
    renderErrorDetail: () => '',
    GIT_UNDO_NOTE: 'Every change here can be undone in Recent changes for 30 days, on this computer, while its pages stay unchanged.',
    GIT_UNDO_WARN: 'WARN',
    AUTO_FIX_TYPES: new Set(['brokenLinks', 'orphans', 'folderPrefixLinks', 'crossFolderDupes', 'hyphenVariants', 'missingBacklinks', 'summaryLinkSections']),
    HEALTH_DRAWER_INFO: '<span class="kit-tip"></span>',
    HEALTH_INFO: { btn: '<button type="button" class="tx-info-btn" aria-label="About Wiki health">i</button>', panel: '' },
    ISSUE_PAGE: 20,
    inFlightWriteSlugs: new Set(o.crossMount ? ['early-computing'] : []),
    compareAll: { reading: () => '', actions: (slug, button) => button, line: () => '' },
    beginDomainWrite: () => () => {}, isCurrentMount: () => true, myMountToken: 1,
    plainError: (e) => String(e && e.message || e), userMessageFrom: () => ({ detail: '' }),
    loadHealth: async () => {}, render: () => {}, loadDismissedRecords: async () => {},
  };
  const names = Object.keys(inject);
  const body = `
    let pro = ${o.pro ? 'true' : 'false'};
    const isPro = () => pro;
    const state = __state;
    const fetchJSON = __fetch;
    ${CONSTS.map((c) => extractConstBlock(SRC, c)).join('\n')}
    ${FNS.map((f) => extract(SRC, f)).join('\n')}
    return { ${FNS.join(', ')}, setPro(v) { pro = v; } };`;
  const st = Object.assign({
    activeSlug: 'early-computing', healthSlug: 'early-computing', health: null, healthLoading: false,
    // The REAL row shape (GET /api/domains: slug + displayName). Until v4.11.1
    // this fixture carried a `name` the app never has, which hid gate #14's slug.
    domains: [{ slug: 'early-computing', displayName: 'Early Computing' }], readonlySet: new Set(),
    busyKey: null, estimates: {}, semanticScan: null, semanticQuote: null, semanticQuoteLoading: false,
    rowLines: {}, rowBusy: new Set(), rowArming: {}, leftRows: {}, groupVisible: {}, confirm: null, pendingPlan: null,
    healthTrace: null, aiAvailable: true, aiRunsOn: { model: 'flash-lite', modelLabel: 'Flash Lite 3.5' }, aiSpent: null,
    changeRecords: null, dismissedRecords: null, expandedGroups: new Set(), compareArrivals: null, aiProgress: null,
    countProgress: null, laneRun: null,
  }, o.state || {});
  const calls = [];
  const fetchImpl = o.fetch || (async (url, init) => { calls.push({ url, method: (init && init.method) || 'GET', body: init && init.body }); return { fixed: 1, total: 1 }; });
  const api = new Function('__state', '__fetch', ...names, body)(st, async (u, i) => { calls.push({ url: u, method: (i && i.method) || 'GET', body: i && i.body }); if (fetchImpl === o.fetch) return o.fetch(u, i); if (/^\/api\/health\/[^/]+$/.test(u)) return JSON.parse(JSON.stringify(st.health)); return { fixed: 1, total: 1 }; }, ...names.map((n) => inject[n]));
  return Object.assign(api, { state: st, calls });
}

// The demo-shaped report (PROPOSAL §7), with every check present.
const P = (f, s) => f + '/' + s + '.md';
function demoReport() {
  return {
    domain: 'early-computing', scannedAt: '2026-12-02T10:00:00Z', checkedAt: '2026-12-02T10:00:00Z',
    counts: { entities: 200, concepts: 100, summaries: 12, dismissed: 3 }, dismissedRecords: 3, recentChanges: 2,
    missingBacklinks: [
      { summary: P('summaries', 's1'), entity: P('entities', 'babbage'), summarySlug: 's1' },
      { summary: P('summaries', 's2'), entity: P('entities', 'babbage'), summarySlug: 's2' },
      { summary: P('summaries', 's1'), entity: P('entities', 'lovelace'), summarySlug: 's1' },
    ],
    folderPrefixLinks: [{ sourceFile: P('entities', 'turing'), linkText: 'entities/enigma' }],
    summaryLinkSections: [{ summary: P('summaries', 's3'), duplicateLines: 1, conceptsToMove: 0, entitiesToMove: 0 }],
    brokenLinks: [
      { sourceFile: P('entities', 'zuse'), linkText: 'z3', suggestedTarget: 'z3-computer' },
      { sourceFile: P('entities', 'hopper'), linkText: 'cobol-lang' },
      { sourceFile: P('entities', 'hopper'), linkText: 'mark-ii' },
    ],
    orphans: [{ path: 'entities/eniac.md', type: 'entity', slug: 'eniac' }, { path: 'concepts/stored-program.md', type: 'concept', slug: 'stored-program' }],
    crossFolderDupes: [{ keep: 'entities/analytical-engine.md', remove: 'concepts/analytical-engine.md' }],
    hyphenVariants: [{ files: ['vonneumann', 'von-neumann'], suggestedSlug: 'von-neumann' }],
    indexDrift: [{ missing: 14, stale: 0, duplicates: 0, repointable: 0, sampleMissing: ['entities/a1.md', 'entities/a2.md', 'entities/babbage.md'] }],
  };
}
function cleanReport() {
  return { domain: 'night-sky', scannedAt: '2026-12-02T10:00:00Z', counts: { entities: 30, concepts: 10, summaries: 8, dismissed: 0 }, dismissedRecords: 0,
    missingBacklinks: [], folderPrefixLinks: [], summaryLinkSections: [], brokenLinks: [], orphans: [], crossFolderDupes: [], hyphenVariants: [], indexDrift: [] };
}
const PAIR = { keepFolder: 'entities', keepSlug: 'charles-babbage', removeFolder: 'entities', removeSlug: 'charles-babage', confidence: 'high', status: 'open', spellingVariant: false };

// ═══════════════════════════════════════════════════════════════════════════
section('§1 B-4: the ring counts PAGES — every check attributed, unplaced never fine');
// ═══════════════════════════════════════════════════════════════════════════
{
  const pk = MODEL.pagesOf;
  ok(JSON.stringify(pk('brokenLinks', { sourceFile: 'entities/x.md' })) === '["entities/x"]', 'brokenLinks → the page the link is written on (sourceFile)');
  ok(JSON.stringify(pk('folderPrefixLinks', { sourceFile: 'concepts/y.md' })) === '["concepts/y"]', 'folderPrefixLinks → sourceFile');
  ok(JSON.stringify(pk('orphans', { path: 'entities/o.md' })) === '["entities/o"]', 'orphans → path');
  ok(JSON.stringify(pk('missingBacklinks', { summary: 'summaries/s.md', entity: 'entities/e.md' })) === '["entities/e"]', 'missingBacklinks → the page MISSING the link (entity), not the summary');
  ok(JSON.stringify(pk('summaryLinkSections', { summary: 'summaries/s.md' })) === '["summaries/s"]', 'summaryLinkSections → the summary');
  ok(JSON.stringify(pk('crossFolderDupes', { keep: 'entities/k.md', remove: 'concepts/k.md' })) === '["entities/k","concepts/k"]', 'crossFolderDupes → keep + remove');
  ok(JSON.stringify(pk('hyphenVariants', { files: ['ab', 'a-b'] })) === '["entities/ab","entities/a-b"]', 'hyphenVariants → every page of the group (entity stems)');
  ok(JSON.stringify(pk('pair', PAIR)) === '["entities/charles-babbage","entities/charles-babage"]', 'a duplicate pair → both pages');
  ok(pk('orphans', {}).length === 0 && pk('nonsense', { path: 'x' }).length === 0, 'an issue that names no page is attributed to none (counted unplaced)');
  const d = MODEL.indexDriftPages({ indexDrift: [{ missing: 14, sampleMissing: ['entities/a.md', 'entities/b.md'] }] });
  ok(d.named.length === 2 && d.unplaced === 12, 'indexDrift: the sample is named, the rest (14 − 2 = 12) cannot be placed');

  const r = demoReport();
  const t = MODEL.healthTally(r, { pairs: [PAIR] });
  ok(t.total === 312, 'total = the scan\'s entities + concepts + summaries (312)', t.total);
  // choices: pair (2) + cross (2) + hyphen (2) + orphans (2) + open broken on hopper (1) = 9 distinct
  ok(t.choices === 9, 'choices: every page a choice names, distinct (pair 2 + same name 2 + nearly 2 + orphans 2 + hopper 1 = 9)', t.choices);
  // free: babbage, lovelace (backlinks), turing (prefix), s3 (summary), zuse (broken known), a1, a2 (drift; babbage
  // is already free) + 11 unplaced drift pages (14 − 3 named) = 7 + 11 = 18
  ok(t.unplaced.free === 11, 'the page-list check\'s unnamed pages are UNPLACED (14 missing − 3 named = 11)', t.unplaced.free);
  ok(t.free === 18, 'free: distinct named pages (7) + unplaced (11) = 18', t.free);
  ok(t.fine === 312 - 18 - 9, 'fine = total − free − choices (285): an unplaced page is SUBTRACTED from fine', t.fine);
  ok(t.fine + t.free + t.choices === t.total, 'the three add up to the total');
  // A page in a choice AND a free repair counts once, in choices.
  const both = MODEL.healthTally({ counts: { entities: 10 }, orphans: [{ path: 'entities/x.md' }], missingBacklinks: [{ entity: 'entities/x.md', summary: 'summaries/s.md' }] });
  ok(both.choices === 1 && both.free === 0 && both.fine === 9, 'a page in a choice and a free repair counts ONCE, in choices');
  // Unplaced never fine, floored at 0.
  const over = MODEL.healthTally({ counts: { entities: 5 }, indexDrift: [{ missing: 40, sampleMissing: [] }] });
  ok(over.fine === 0 && over.free === 5, 'more unplaced pages than pages: fine is 0 (never "all fine"), and the lane never counts more pages than the wiki has', JSON.stringify(over));
  const overC = MODEL.healthTally({ counts: { entities: 12 }, orphans: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ path: 'entities/o' + i + '.md' })), indexDrift: [{ missing: 11, sampleMissing: ['entities/a.md'] }] });
  ok(overC.choices === 8 && overC.free === 4 && overC.fine === 0 && overC.choices + overC.free + overC.fine === 12, 'past the total, choices keep their count and free takes what is left (the three always add up)', JSON.stringify(overC));
  const unnamed = MODEL.healthTally({ counts: { entities: 5 }, orphans: [{}] });
  ok(unnamed.choices === 1 && unnamed.fine === 4, 'an issue that names no page still takes one page out of fine');
  const clean = MODEL.healthTally(cleanReport());
  ok(clean.fine === 48 && clean.free === 0 && clean.choices === 0, 'a clean wiki: every page fine (48 of 48)');
  ok(MODEL.healthTally(r, { pairs: [PAIR], walkWaiting: 3 }).choices === 12, 'a family walk\'s waiting pages count as choices (unplaced)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 B-5: ONE list, in order, one unit per number');
// ═══════════════════════════════════════════════════════════════════════════
const RENDER = (o) => {
  const w = world(o);
  w.state.health = o.report;
  if (o.pairs) w.state.semanticScan = { slug: 'early-computing', pairs: o.pairs, previewed: new Set(), coverage: o.coverage || null };
  if (o.mutate) o.mutate(w);
  return { w, html: w.renderYourBrainHealth(w.state.domains[0], o.report, !!o.readonly, !!o.crossMount, !!o.revalidating, '<span>2 min ago</span>', o.report.checkedAt || o.report.scannedAt, '', w.healthRescanButton(true, !!o.revalidating)) };
};
{
  const { html } = RENDER({ report: demoReport(), pairs: [PAIR] });
  const order = ['class="yh-ring-card"', 'aria-label="Free repairs"', 'aria-label="Your choices"', 'aria-label="Not checked yet"', 'id="yh-open-changes"', 'id="yh-open-left"'];
  const at = order.map((n) => html.indexOf(n));
  ok(at.every((i) => i >= 0) && at.every((i, k) => k === 0 || i > at[k - 1]), 'the order: ring → Free repairs → Your choices → Not checked yet → Recent changes → Left as is', at.join(','));
  const keys = [...html.matchAll(/data-group-key="([^"]+)"/g)].map((m) => m[1]);
  ok(keys.join(',') === 'missingBacklinks,folderPrefixLinks,summaryLinkSections,brokenLinks,indexDrift,duplicates,crossFolderDupes,hyphenVariants,orphans,brokenLinksOpen,compare',
    'free rows, then choices named by outcome, then the compare offer', keys.join(','));
  const t = words(html);
  ok(/\b285 pages fine\b/.test(t) && /\b18 pages in 5 free repairs\b/.test(t) && /\b9 pages in 5 choices\b/.test(t),
    'the legend: "N pages fine · N pages in K free repairs · N pages in K choices" — rows counted per lane', t.slice(0, 300));
  ok(/Pages missing a link back 2 pages · 3 links to add/.test(t), 'a row\'s reason carries its own units ("2 pages · 3 links to add")');
  ok(/Links written with a folder name 1 page · 1 link/.test(t), '"1 page · 1 link"');
  ok(/The page list is out of date 14 pages missing from it · rebuilt on its own, after a preview/.test(t), 'the page-list row says how it is fixed');
  ok(/Two pages may be the same charles-babbage ↔ charles-babage · 2 pages · merging deletes 1 page/.test(t), 'a pair is named by outcome, says its pages and that merging deletes 1');
  ok(/Same name in two folders 2 pages · 1 pair · merging deletes 1 page/.test(t), 'same name in two folders: pages · pairs · what merging deletes');
  ok(/2 pages nothing links to keep them, or let the AI suggest links/.test(t), 'orphans: "N pages nothing links to"');
  ok(/2 links point to pages that don’t exist on 1 page/.test(t), 'broken links: "N links point to pages that don\'t exist · on N pages"');
  ok(/Your choices 5/.test(t), 'the choices head counts ROWS: "Your choices ◆5"');
  ok(/Possible duplicates names differ · not compared yet Not checked/.test(t), 'Not checked yet: "Possible duplicates · names differ · not compared yet · ○ Not checked"');
  ok(!/data-state="needs-you"[^>]*data-group-key="compare"/.test(html) && /aria-label="Not checked yet"/.test(html), 'the compare offer is NOT in the ◆ lane');
  ok(/Recent changes 2[^]*undo for 30 days/.test(t) && /Left as is 3/.test(t), 'the two quiet rows carry their counts');
  // Every number on a row carries a unit word right after it.
  const rows = [...html.matchAll(/<span class="yh-reason[^"]*"[^>]*>([^]*?)<\/span><\/span>/g)].map((m) => words(m[1]));
  const bare = rows.filter((x) => /\b\d[\d,]*\b(?!\s*(pages?|links?|pairs?|groups?|rows?|summaries|of|%))/.test(x.replace(/charles-\w+/g, '')));
  ok(rows.length >= 8 && bare.length === 0, 'F1: every figure in a reason line carries its unit', bare.join(' | '));
  // Nothing folds (B-5, B-7): no row is a <details>; detail is one press away, in the drawer.
  ok(!/<details/.test(html) && !/<details/.test(RENDER({ report: demoReport(), pairs: [PAIR], pro: true }).html), 'no row folds, in either mode: every detail opens in the drawer');
  // y3: nothing to look at
  const clean = RENDER({ report: cleanReport() }).html;
  const ct = words(clean);
  ok(/Nothing to look at 8 checks · no AI/.test(ct), 'y3: "Nothing to look at · 8 checks · no AI"');
  const legend = words(/<ul class="yh-legend">[^]*?<\/ul>/.exec(clean)[0]);
  ok(legend === '48 pages fine', 'y3: the full ring, nothing but "pages fine" in the legend', legend);
  ok(!/aria-label="Free repairs"|aria-label="Your choices"/.test(clean), 'y3: no empty lanes are drawn');
  // Compared, none found: ✓ Checked
  const checked = RENDER({ report: cleanReport(), pairs: [], coverage: { total: 40, checked: 40, left: 0, next: 0 } }).html;
  ok(/All 40 pairs compared · none left Checked/.test(words(checked)) && !/semanticDupes/.test(checked), 'compared and none found: "✓ Checked", and no Compare button');
  // A mirror: the list, no fix buttons, the mirror note.
  const mirror = RENDER({ report: demoReport(), pairs: [PAIR], readonly: true }).html;
  ok(/read-only copy of a Shared Brain/.test(mirror), 'a read-only copy says so');
  ok(!/id="dm-repair-all-btn"|dm-review-btn|yh-review-btn|data-action="(orphans|brokenLinks|indexPlan|semanticDupes)"/.test(mirror), 'a read-only copy draws the list with NO fix buttons');
  ok(!/btn-primary/.test(mirror), 'a read-only copy has no primary');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 B-6: the ONE primary, chosen by state');
// ═══════════════════════════════════════════════════════════════════════════
const primaries = (html) => [...html.matchAll(/<button[^>]*class="btn btn-primary[^"]*"[^>]*>([^]*?)<\/button>/g)].map((m) => words(m[1]));
{
  let p = primaries(RENDER({ report: demoReport(), pairs: [PAIR] }).html);
  ok(p.length === 1 && p[0] === 'Review…', 'a choice waits: the FIRST choice\'s Review… is the one primary', JSON.stringify(p));
  const html = RENDER({ report: demoReport(), pairs: [PAIR] }).html;
  ok(/class="btn btn-secondary btn-xs dm-lane-btn" id="dm-repair-all-btn"/.test(html), '…and Repair N pages · free is secondary beside it');
  // No pair: the first choice is Same name in two folders.
  p = primaries(RENDER({ report: demoReport() }).html);
  ok(p.length === 1 && p[0] === 'Review…' && /class="btn btn-primary btn-xs yh-review-btn" data-health-open="crossFolderDupes"/.test(RENDER({ report: demoReport() }).html), 'without a pair, the next first choice (Same name in two folders) holds it');
  // Only orphans: its paid button is the primary, price ON it.
  const only = Object.assign(cleanReport(), { orphans: [{ path: 'entities/x.md' }] });
  const oh = RENDER({ report: only, mutate: (w) => { w.state.estimates.orphans = { estimatedUsd: 0.003, priceKnown: true }; } }).html;
  p = primaries(oh);
  ok(p.length === 1 && /Suggest links/.test(p[0]) && /\$0\.003/.test(p[0]), 'a paid first choice is the primary, its price on it', JSON.stringify(p));
  ok(/class="btn btn-primary[^"]*\bkit-btn-paid\b/.test(oh) && !/btn-primary btn-ai/.test(oh), '…in the kit\'s paid-primary face (never a restyled btn-ai)');
  {
    const paid = new Function(extract(SRC, 'healthIsPaid') + '\nreturn healthIsPaid;')();
    const el = (c) => ({ classList: { contains: (x) => c.split(' ').includes(x) } });
    ok(paid(el('btn btn-primary kit-btn-paid')) && paid(el('btn btn-ai')) && !paid(el('btn btn-primary')), 'focus treats the paid primary as paid, so it never lands there by itself');
  }
  // Y-S2: while its estimate is read, the paid button shows a price SKELETON and cannot be pressed.
  const sk = RENDER({ report: only, mutate: (w) => { w.state.estimates.orphans = 'loading'; } }).html;
  const skBtn = /<button[^>]*data-action="orphans"[^>]*>[^]*?<\/button>/.exec(sk)[0];
  ok(/yh-cost-sk/.test(skBtn) && /\sdisabled/.test(skBtn) && !/\$/.test(skBtn), 'estimating: a price skeleton on the button, never a figure it has not got, and no press');
  // No choice: Repair is primary.
  const freeOnly = Object.assign(cleanReport(), { missingBacklinks: [{ summary: 'summaries/s.md', entity: 'entities/e.md' }] });
  p = primaries(RENDER({ report: freeOnly }).html);
  ok(p.length === 1 && /^Repair 1 page · free$/.test(p[0]), 'no choice waits: "Repair N pages · free" is the primary', JSON.stringify(p));
  // Nothing: none.
  ok(primaries(RENDER({ report: cleanReport() }).html).length === 0, 'nothing to do: NO primary (never invented)');
  // Only the page list: its Preview is not invented into a primary.
  const driftOnly = Object.assign(cleanReport(), { indexDrift: [{ missing: 2, sampleMissing: ['entities/a.md'] }] });
  const dh = RENDER({ report: driftOnly }).html;
  ok(primaries(dh).length === 0 && /Preview the rebuild/.test(dh) && !/dm-repair-all-btn/.test(dh), 'only the page list: Preview the rebuild, no Repair button and no primary');
  ok(MODEL.healthPrimary({ choiceRows: [{ key: 'a' }], repairPages: 4 }) === 'choice:a' && MODEL.healthPrimary({ choiceRows: [], repairPages: 4 }) === 'repair' &&
    MODEL.healthPrimary({ choiceRows: [], repairPages: 0 }) === null && MODEL.healthPrimary({ readonly: true, choiceRows: [{ key: 'a' }] }) === null, 'healthPrimary: choice → repair → none; a read-only copy none');
  // Pro: same primary.
  p = primaries(RENDER({ report: demoReport(), pairs: [PAIR], pro: true }).html);
  ok(p.length === 1 && p[0] === 'Review…', 'Pro: the same one primary');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 Repair N pages · free: the free types only, never /fix-all-safe, never a delete');
// ═══════════════════════════════════════════════════════════════════════════
{
  const scope = MODEL.freeRepairScope(demoReport());
  ok(JSON.stringify(scope.types) === '["folderPrefixLinks","missingBacklinks","brokenLinks","summaryLinkSections"]', 'its scope is the four free types, in /fix-all-safe\'s order without the two that delete', JSON.stringify(scope.types));
  ok(scope.pages === 5, 'N counts distinct PAGES the free types touch (babbage, lovelace, turing, zuse, s3 = 5)', scope.pages);
  ok(MODEL.FREE_REPAIR_TYPES.every((t) => MODEL.DELETING_TYPES.indexOf(t) === -1), 'no deleting type is a free type');
  const { w } = RENDER({ report: demoReport(), pairs: [PAIR] });
  ok(/Repair 5 pages · free/.test(RENDER({ report: demoReport(), pairs: [PAIR] }).html), 'the button names its scope: "Repair 5 pages · free"');
  await w.repairAllFree('early-computing');
  const posts = w.calls.filter((c) => c.method === 'POST');
  ok(posts.length === 4 && posts.every((c) => /\/fix$/.test(c.url)), 'it calls POST /fix once per free type, and nothing else', posts.map((c) => c.url).join(' '));
  ok(!w.calls.some((c) => /fix-all-safe/.test(c.url)), 'it NEVER calls /fix-all-safe');
  const types = posts.map((c) => JSON.parse(c.body).type);
  ok(types.every((t) => MODEL.FREE_REPAIR_TYPES.indexOf(t) !== -1) && !types.some((t) => /crossFolderDupes|hyphenVariants/.test(t)), 'every type it sends is free; never crossFolderDupes or hyphenVariants', types.join(','));
  ok(!w.calls.some((c) => /index\/apply|index\/plan/.test(c.url)), 'the page list is NOT part of it (it keeps its own Preview the rebuild)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 Never-hide and Simple/Pro parity over the REAL Health render');
// ═══════════════════════════════════════════════════════════════════════════
{
  const arms = {
    demo: { report: demoReport(), pairs: [PAIR] },
    clean: { report: cleanReport() },
    mirror: { report: demoReport(), pairs: [PAIR], readonly: true },
    crossMount: { report: demoReport(), crossMount: true },
    revalidating: { report: demoReport(), revalidating: true },
    noKey: { report: demoReport(), mutate: (w) => { w.state.aiAvailable = false; w.state.aiRunsOn = null; } },
    outcome: { report: demoReport(), mutate: (w) => { w.state.rowLines = { 'group:orphans': { key: 'group:orphans', tone: 'error', text: 'Could not save: offline' } }; } },
    question: { report: demoReport(), mutate: (w) => { w.state.confirm = { anchor: 'group:crossFolderDupes', tier: 'danger', title: 'Merge 1 page with the same name?', body: '1 page is deleted', warn: 'WARN', confirmLabel: 'Merge and delete 1' }; } },
  };
  for (const [name, arm] of Object.entries(arms)) {
    const simple = RENDER(Object.assign({}, arm, { pro: false })).html;
    const pro = RENDER(Object.assign({}, arm, { pro: true })).html;
    const faults = pageParityFaults({ simpleTabs: { health: simple }, proTabs: { health: pro } });
    ok(faults.length === 0, name + ': every warning, cost, question and outcome in Pro is in Simple too', faults.join(' | '));
    ok(proGuardFaults(simple).length === 0 && proGuardFaults(pro).length === 0, name + ': nothing protected sits in a Pro-only element');
    ok(primaries(simple).length <= 1 && primaries(pro).length <= 1, name + ': at most one primary in either mode');
  }
  // CONTROL: the parity check catches a Pro-only warning.
  const simple = RENDER({ report: demoReport(), pro: false }).html;
  const planted = RENDER({ report: demoReport(), pro: true }).html.replace('</ul>', '<li class="dm-plan-note">Only in Pro: 3 pages are deleted</li></ul>');
  ok(pageParityFaults({ simpleTabs: { health: simple }, proTabs: { health: planted } }).length > 0, 'CONTROL: a warning drawn only in Pro is caught');
  // Pro adds cells and Clear rows, never different words for the same thing.
  const pro = RENDER({ report: demoReport(), pairs: [PAIR], pro: true }).html;
  const pt = words(pro);
  ok(/Check Affects Last repair here/.test(words(pro.replace(/aria-hidden="true"/g, ''))), 'Pro: the table\'s heads Check · Affects · Last repair here (gate final #2)');
  ok(/Links written with a folder name 1 page · 1 link/.test(pt) && /Two pages may be the same [^]*2 pages · 1 pair/.test(pt), 'Pro: Affects carries its units ("1 page · 1 link", "2 pages · 1 pair")');
  const cleanPro = words(RENDER({ report: cleanReport(), pro: true }).html);
  ok((cleanPro.match(/Clear/g) || []).length === 9, 'Pro: every check with nothing open reads "✓ Clear" (5 free + 4 choice checks; duplicates waits in Not checked yet until compared)', (cleanPro.match(/Clear/g) || []).length);
  // Gate final #2 (y7 vs y2): one data model — duplicates is never Clear while its pairs are not compared.
  { const cleanProHtml = RENDER({ report: cleanReport(), pro: true }).html;
    const cleanSimple = words(RENDER({ report: cleanReport(), pro: false }).html);
    ok(!/Two pages may be the same[^]{0,80}Clear/.test(words(cleanProHtml)) && /not compared yet/.test(words(cleanProHtml)) && /not compared yet/.test(cleanSimple),
      'Pro: an uncompared wiki never reads "Two pages may be the same · Clear"; both modes say "not compared yet"', words(cleanProHtml).slice(0, 400));
    // The figures for the duplicates arrive while the person looks at the row: nothing above its ⓘ may come or go.
    const rowsAbove = (h) => (h.slice(0, h.indexOf('Possible duplicates')).match(/data-row-key="[^"]*"/g) || []).join();
    const compared = RENDER({ report: cleanReport(), pro: true, mutate: (w) => { w.state.semanticQuote = { slug: w.state.activeSlug, forNext: 0, est: { totalPairs: 0, checkedPairs: 0, leftPairs: 0, nextPairs: 0, candidatePairs: 0, estimatedUsd: 0 } }; } }).html;
    ok(/No two page names look alike/.test(words(compared)) && /Checked/.test(words(compared)) && rowsAbove(cleanProHtml).length > 0 && rowsAbove(compared) === rowsAbove(cleanProHtml),
      'Pro: the answer "no pairs" changes its own row and adds none above it', [rowsAbove(cleanProHtml), rowsAbove(compared)]);
    ok(!/yh-affects">[^<]*<span class="kit-mk/.test(cleanProHtml) && /yh-affects">nothing open</.test(cleanProHtml),
      'Pro: the Affects column never holds a status; a clear check affects "nothing open" and its ✓ Clear is the row\'s marker');
    ok(/<span class="yh-cell yh-last"><span class="yh-none">none here<\/span><\/span>/.test(cleanProHtml) && !/yh-last">—</.test(cleanProHtml),
      'Pro: no record → "none here", never a bare dash'); }
  ok(/8 checks/.test(cleanPro) && !/0\.\d s/.test(cleanPro), 'Pro: "· 8 checks" (known), no scan time (not in the report, so not claimed)');
  const lastPro = RENDER({ report: demoReport(), pro: true, mutate: (w) => { w.state.changeRecords = [{ id: '1', kind: 'missingBacklinks', at: '2026-11-20T10:00:00Z', title: 'x', pages: 1 }]; } }).html;
  ok(/repaired <span data-age-at="2026-11-20T10:00:00Z"/.test(lastPro), 'Pro: Last time from this computer\'s Recent changes ("repaired ‹age›")');
  ok(MODEL.lastTimeOf('orphans', []) === null && /<span class="yh-cell yh-last"><span class="yh-none">none here<\/span><\/span>/.test(lastPro), 'no record, no claim: "none here"');
  // Merge leftover c (2026-12-03): the column was "—" on every row in the running app, because the
  // records were read only when Recent changes was opened. Pro reads them; Simple still waits for the list.
  { const wp = world({ pro: true }); const ws = world({ pro: false }); const wo = world({ pro: false }); wo.state.expandedGroups.add('changes');
    ok(wp.changeRecordsWanted() === true && ws.changeRecordsWanted() === false && wo.changeRecordsWanted() === true,
      'Pro reads Recent changes for its Last time column with the list shut; Simple reads them only for the open list'); }
  // F1 also in Simple's legend units are always in words.
  ok(MODEL.ringLegend({ fine: 1, free: 1, choices: 1, freeRows: 1, choiceRows: 1 }).map((l) => l.text).join('|') === 'page fine|page in 1 free repair|page in 1 choice', 'the legend\'s singulars');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 The drawer: outcome-named, it asks first, the pair goes through the desk');
// ═══════════════════════════════════════════════════════════════════════════
{
  const { w } = RENDER({ report: demoReport(), pairs: [PAIR] });
  const cross = w.healthDrawerContent('crossFolderDupes');
  const foot = cross.drawer.footHtml;
  ok(/data-kit-btn="destructive"[^>]*data-health-do="merge-type"[^>]*>[^]*Merge · deletes concepts\/analytical-engine…/.test(foot),
    'Same name in two folders: the destructive button NAMES the page it deletes, and asks ("…")', words(foot));
  ok(/kit-drawer-foot-start"><button[^>]*btn-danger/.test(foot), '…on the start side of the footer (destructive left)');
  ok(/Merging deletes 1 page · Early Computing/.test(words(cross.drawer.headHtml)) && /data-state="needs-you"/.test(cross.drawer.headHtml), 'head: ◆ + "Merging deletes 1 page · ‹domain›"');
  ok(/What the merge does[^]*No line is lost — checked before anything is deleted/.test(words(cross.bodyHtml)), 'what the merge does, as status checks, the last: no line is lost');
  ok(/kicker[^]*Health/.test(cross.drawer.headHtml) && /data-brain|kit-brain|brain/.test(cross.drawer.headHtml), 'kicker: Your brain · Health');
  const hy = w.healthDrawerContent('hyphenVariants');
  ok(/Merge · deletes vonneumann…/.test(words(hy.drawer.footHtml)), 'Nearly the same name: names the page that goes (not the suggested name)');
  // The press asks on the row; it never writes.
  w.state.health = demoReport();
  await w.confirmFixAllOfType('early-computing', 'crossFolderDupes');
  ok(w.state.confirm && w.state.confirm.tier === 'danger' && /Merge and delete 1/.test(w.state.confirm.confirmLabel), 'the merge press opens the danger question first');
  ok(!w.calls.some((c) => c.method === 'POST'), '…and writes NOTHING until it is answered');
  // A free type's drawer: Repair · free, no destructive.
  const fr = w.healthDrawerContent('missingBacklinks');
  ok(/Repair 2 pages · free/.test(words(fr.drawer.footHtml)) && !/btn-danger/.test(fr.drawer.footHtml), 'a free repair\'s drawer: "Repair N pages · free", nothing destructive');
  ok(/No AI · nothing deleted · Early Computing/.test(words(fr.drawer.headHtml)), '…and says no AI, nothing deleted');
  // Orphans: each item with its own outcome-named action.
  const or = w.healthDrawerContent('orphans');
  ok((or.bodyHtml.match(/dm-dismiss-btn/g) || []).length === 2 && /Leave as is/.test(or.bodyHtml), 'Pages nothing links to: every item with its own "Leave as is"');
  // Recent changes and Left as is open with their lists.
  w.state.changeRecords = [{ id: 'c1', at: '2026-12-01T10:00:00Z', title: 'Added 2 links back', status: 'ready', pages: 2, pageList: ['a', 'b'] }];
  ok(/dm-change-undo-btn" data-change-id="c1"/.test(w.healthDrawerContent('changes').bodyHtml), 'Recent changes: each change with Undo (the all-or-nothing undo, unchanged)');
  w.state.dismissedRecords = [{ type: 'orphans', path: 'entities/q.md' }];
  ok(/dm-restore-btn/.test(w.healthDrawerContent('left').bodyHtml) && /Bring back/.test(w.healthDrawerContent('left').bodyHtml), 'Left as is: each with Bring back');
  // The pair: Review… opens the DESK (dm-review-btn), never a merge.
  const html = RENDER({ report: demoReport(), pairs: [PAIR] }).html;
  const pairRow = /<li[^>]*data-group-key="duplicates"[^]*?<\/li>/.exec(html)[0];
  ok(/class="btn btn-primary btn-xs dm-review-btn" data-review="1"/.test(pairRow) && !/hr-merge|merge-type|btn-danger/.test(pairRow), 'the pair\'s Review… opens the review desk (its 500 ms seen-gate and server basis), never a merge');
  ok(!/data-health-open="duplicates"/.test(html), '…and it has no drawer route around the desk');
  // Busy while revalidating: every action held (Y-S1).
  const rv = RENDER({ report: demoReport(), pairs: [PAIR], revalidating: true }).html;
  const live = [...rv.matchAll(/<button[^>]*>/g)].map((m) => m[0]).filter((b) => /dm-review-btn|yh-review-btn|dm-repair-all-btn|data-action="/.test(b) && !/\sdisabled|aria-disabled="true"/.test(b));
  ok(live.length === 0, 'revalidating: every fix and AI button is held until the report is current', live.join('\n'));
  ok(/checking…/.test(words(rv)) && /aria-busy="true"[^>]*>[^]*Checking…/.test(rv), 'revalidating: the ring card says "checking…" and Check again is busy');
}

// Audit survivor m17: a DISABLED (or aria-disabled) action in a Health drawer
// does nothing — no close, no question, no dispatch. The REAL click handler.
{
  const mk = (attrs) => {
    const btn = { disabled: !!attrs.disabled, hasAttribute: (a) => a in attrs, getAttribute: (a) => (a in attrs ? attrs[a] : null), closest: (sel) => (sel === 'button' ? btn : sel === '.kit-drawer' ? {} : null) };
    return btn;
  };
  const run = (attrs) => {
    const log = [];
    const fn = new Function('healthDrawer', 'isCurrentReader', 'isCurrentMount', 'myMountToken', 'state', 'shell', 'closeHealthDrawerState', 'dispatchHealthAction',
      'confirmFixAllOfType', 'runIndexRebuildPlan', 'mergeSemanticDuplicates', 'confirmSemanticReset', 'document', 'onHealthClick',
      extract(SRC, 'onHealthDrawerClick') + '\nreturn onHealthDrawerClick;')(
      { key: 'crossFolderDupes', epoch: 1 }, () => true, () => true, 1,
      { domains: [{ slug: 'early-computing' }], activeSlug: 'early-computing' },
      { closeReader: () => log.push('close') }, () => log.push('closeState'), (f) => { log.push('dispatch'); return f(); },
      () => log.push('confirm'), () => log.push('plan'), () => log.push('merge'), () => log.push('reset'),
      { querySelector: () => null }, () => log.push('page'));
    const btn = mk(attrs);
    fn({ target: btn, preventDefault() {}, stopPropagation() {} });
    return log;
  };
  const on = run({ 'data-health-do': 'merge-type', 'data-type': 'crossFolderDupes' });
  ok(on.includes('dispatch') && on.includes('close'), 'CONTROL — an enabled drawer action closes the drawer and asks on its row', on.join(','));
  for (const attrs of [{ 'data-health-do': 'merge-type', 'data-type': 'crossFolderDupes', 'aria-disabled': 'true' }, { 'data-health-do': 'repair-type', 'data-type': 'missingBacklinks', disabled: true }]) {
    const log = run(attrs);
    ok(log.length === 0, 'a ' + (attrs.disabled ? 'disabled' : 'aria-disabled') + ' drawer action does NOTHING (no close, no question, no dispatch)', log.join(','));
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 Y-S1: the SAME domain\'s cached report at once; never another domain\'s');
// ═══════════════════════════════════════════════════════════════════════════
{
  const deps = {
    resetDomainScopedHealthState: () => {}, totalOpenIssues: () => 1, loadEstimates: () => Promise.resolve(),
    reportAsyncActionFailure: () => {}, isCurrentMount: () => true, render: () => {}, fetchJSON: () => new Promise(() => {}),
    syncSemanticScan: () => {}, loadChangeRecords: () => Promise.resolve(),
  };
  const names = Object.keys(deps);
  const build = new Function('state', ...names, extract(SRC, 'loadHealth') + '\nreturn loadHealth;');
  const A = { counts: {}, scannedAt: 'a' };
  const B = { counts: {}, scannedAt: 'b' };
  const st = { activeSlug: 'b', health: A, healthSlug: 'a', healthLoading: false, healthSummary: {}, aiAvailable: false, cache: { a: { health: A }, b: { health: B } }, expandedGroups: new Set() };
  build(st, ...names.map((n) => deps[n]))('b', 1);
  ok(st.health === B && st.healthSlug === 'b', 'a switch to b draws b\'s OWN cached report at once');
  ok(st.healthStale === true && st.healthLoading === true, '…flagged stale while it is checked again ("checking…", actions held)');
  const st2 = { activeSlug: 'c', health: A, healthSlug: 'a', healthLoading: false, healthSummary: {}, aiAvailable: false, cache: { a: { health: A } }, expandedGroups: new Set() };
  build(st2, ...names.map((n) => deps[n]))('c', 1);
  ok(st2.health === null && st2.healthSlug === null, 'a domain with no cache of its own draws NOTHING of another domain\'s (the slug gate holds)');
  // Y-S2: the estimates are read BESIDE the re-check, not after it.
  const est = [];
  const deps2 = Object.assign({}, deps, { loadEstimates: (slug, t, o) => { est.push({ slug, o }); return Promise.resolve(); } });
  const build2 = new Function('state', ...names, extract(SRC, 'loadHealth') + '\nreturn loadHealth;');
  const st3 = { activeSlug: 'b', health: A, healthSlug: 'a', healthLoading: false, healthSummary: {}, aiAvailable: true, cache: { b: { health: B } }, expandedGroups: new Set(), estimates: {} };
  build2(st3, ...names.map((n) => deps2[n]))('b', 1);
  ok(est.length === 1 && est[0].slug === 'b' && est[0].o && est[0].o.onlyMissing === true, 'with the domain\'s cached report on screen, its prices are asked for at once, while the scan still runs (the scan never resolves here)', JSON.stringify(est));
  const est2 = [];
  const deps3 = Object.assign({}, deps, { loadEstimates: () => { est2.push(1); return Promise.resolve(); } });
  build2({ activeSlug: 'c', health: null, healthSlug: null, healthLoading: false, healthSummary: {}, aiAvailable: true, cache: {}, expandedGroups: new Set(), estimates: {} }, ...names.map((n) => deps3[n]))('c', 1);
  ok(est2.length === 0, 'a first visit (nothing cached) asks for no price before the scan says what needs one');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 The integration run of e2e-wiki-health (2026-12-02): each defect it found, pinned');
// ═══════════════════════════════════════════════════════════════════════════
// Each was measured in the browser walk (scripts/e2e-wiki-health.mjs) and is held
// here on the REAL code, so it fails offline before it fails a person.
{
  const { parse } = await import('./test-helpers/kit-dom.js');
  // kit-dom answers selectors; these few calls are what the view's paint helpers also use.
  const augment = (root) => {
    const proto = Object.getPrototypeOf(root);
    if (!proto.__yhAug) {
      proto.__yhAug = true;
      // An id selector, as the attribute it is (kit-dom reads classes and attributes).
      const matches = proto.matches;
      proto.matches = function (sel) { return matches.call(this, sel.replace(/#([A-Za-z][\w-]*)/g, '[id="$1"]')); };
      Object.defineProperty(proto, 'style', { get() { return this.__style || (this.__style = {}); } });
      proto.getBoundingClientRect = function () { const b = this.__box || { top: 0, height: 20, width: 100 }; return { top: b.top, bottom: b.top + b.height, height: b.height, width: b.width, left: 0, right: b.width }; };
      proto.getClientRects = function () { return [this.getBoundingClientRect()]; };
      proto.replaceWith = function (n) { const i = this.parent.children.indexOf(this); this.parent.children[i] = n; n.parent = this.parent; };
      proto.appendChild = function (n) { this.children.push(n); n.parent = this; return n; };
      Object.defineProperty(proto, 'ownerDocument', { get() { return { createElement: (t) => { const n = parse('<' + t + '></' + t + '>').children[0]; n.parent = null; return n; } }; } });
      Object.defineProperty(proto, 'className', { get() { return this.attrs.class || ''; }, set(v) { this.attrs.class = v; } });
      Object.defineProperty(proto, 'innerHTML', { set(v) { this.children = parse(v).children; for (const c of this.children) c.parent = this; }, get() { return ''; } });
      Object.defineProperty(proto, 'isConnected', { get() { return true; } });
    }
    return root;
  };

  // P1. A free type repaired from its drawer: its ROW answers at once (aria-busy, the
  // working ring in the icon's box), and takes no new room (no button appears).
  {
    const busy = RENDER({ report: demoReport(), mutate: (w) => { w.state.busyKey = 'group:missingBacklinks'; } }).html;
    const row = /<li[^>]*data-group-key="missingBacklinks"[^]*?<\/li>/.exec(busy)[0];
    ok(/^<li aria-busy="true" class="yh-row/.test(row) && /<span class="yh-ic"><span class="ring"><\/span><span class="visually-hidden">Repairing…<\/span><\/span>/.test(row),
      'a free type at work from its drawer: its row is aria-busy, the working ring in the icon\'s own box', row.slice(0, 300));
    ok(!/<button(?![^>]*yh-open)/.test(row), '…and no button is added to the row (a busy button grew it 28 px at phone width)', row);
    const idle = RENDER({ report: demoReport() }).html;
    ok(!/aria-busy="true" class="yh-row/.test(idle), 'at rest no row is busy');
  }

  // P2. The slot under a row is always drawn, so a leaving question, plan or line has a
  // place in the next paint (row-motion puts it back into the same parent).
  {
    const h = PAGE.healthRow({ key: 'x', icon: 'page', title: 'T', reason: 'r' });
    ok(/<div class="yh-after"><\/div><\/li>$/.test(h), 'healthRow draws an EMPTY .yh-after when nothing is under the row (a plan card vanished in one frame without it; the rows under it jumped 181 px)', h);
    ok(/<div class="yh-after"><\/div><\/li>/.test(PAGE.quietRows({ changes: 1, left: 0 })), 'the quiet rows too');
  }

  // P3. Bring back, in the Left as is drawer: the sentence is a line IN the drawer (the
  // item leaves the list; nothing there holds a leaving row), else under the quiet row.
  {
    const { w } = RENDER({ report: demoReport() });
    const rec = { type: 'orphans', path: 'entities/q.md' };
    w.state.expandedGroups.add('dismissed');
    w.state.dismissedRecords = [];
    ok(w.healthStackHome('restore:' + JSON.stringify(rec)) === 'drawer:left', 'brought back, its item gone from the open drawer: its line lives in that drawer');
    w.state.expandedGroups.delete('dismissed');
    ok(w.healthStackHome('restore:' + JSON.stringify(rec)) === 'quiet:left', '…with the drawer shut, under the Left as is row on the page (not lane-end:decision, behind the drawer)');
    w.state.expandedGroups.add('dismissed');
    w.state.rowLines = { 'drawer:left': { key: 'restore:x', tone: 'success', text: 'Brought back.' } };
    ok(/dm-outcome[^]*Brought back\./.test(w.healthDrawerContent('left').bodyHtml), 'the Left as is drawer draws that line');
    w.state.health = demoReport(); w.state.dismissedRecords = [rec];
    await w.undismissIssue('early-computing', rec);
    ok(w.state.rowNote && w.state.rowNote.text === 'Brought back.' && w.state.rowNote.held !== true,
      'Bring back files a LINE, not a held row (a held row is the page\'s, and the drawer showed nothing)', JSON.stringify(w.state.rowNote));
  }

  // P4. The LAST item left as is: its list is empty, but the row stays, saying so, with Undo.
  {
    const { w } = RENDER({ report: Object.assign(demoReport(), { orphans: [] }) });
    const issue = { path: 'entities/eniac.md', type: 'entity', slug: 'eniac' };
    const k = 'issue:orphans:' + JSON.stringify(issue);
    w.state.leftRows = { [k]: { slug: 'early-computing', key: k, group: 'orphans', type: 'orphans', issue, index: 0 } };
    const body = w.healthDrawerContent('orphans').bodyHtml;
    ok(/dm-left-undo-btn/.test(body) && /entities\/eniac\.md/.test(body), 'the last one left as is is still drawn in its drawer, with Undo (it vanished: no outcome, no Undo)', words(body).slice(0, 200));
    w.state.leftRows = {};
    ok(/Nothing is left on this list\./.test(words(w.healthDrawerContent('orphans').bodyHtml)), '…and when it has gone, the list says it is empty');
  }

  // P5. A held free row says its outcome IN PLACE of its reason line, at that line's
  // height: appended, it opened a new grid row and grew the row by 32 px.
  {
    const deps = { heldOutcome: (k) => (k === 'group:missingBacklinks' ? { text: 'Repaired 2' } : null), icon: () => '', escapeHtml: (x) => String(x) };
    const decorate = new Function(...Object.keys(deps), extract(SRC, 'decorateLeavingRow') + '\nreturn decorateLeavingRow;')(...Object.values(deps));
    const html = PAGE.healthRow({ key: 'missingBacklinks', icon: 'page', title: 'Pages missing a link back', reason: '2 pages' });
    const live = augment(parse(html)).children[0];
    const clone = parse(html).children[0];
    live.querySelector('.yh-reason').__box = { top: 0, height: 17, width: 120 };
    const hadGcs = globalThis.getComputedStyle;
    globalThis.getComputedStyle = () => ({ marginTop: '2px' });
    decorate(clone, 'group:missingBacklinks', live);
    globalThis.getComputedStyle = hadGcs;
    const text = clone.querySelector('.yh-text');
    const done = text.children.find((c) => c.classList && c.classList.contains('dm-row-done'));
    ok(!!done && !text.querySelector('.yh-reason') && done.style.height === '17px' && done.style.marginTop === '2px',
      'the held row\'s sentence takes the reason line\'s place, at its height and margin', JSON.stringify(done && done.style));
    ok(!clone.children.some((c) => c.classList && c.classList.contains('dm-row-done')), '…and nothing is appended to the row (no new grid row)');
  }

  // P6. A press holds its width with min-width too (a row's end shrank the locked width
  // 175 → 133 px at phone width), holds the pressed row's reason line, and holds a
  // control in the Health drawer.
  {
    const root = augment(parse(
      '<section class="dm-health"><li class="yh-row" data-group-key="compare"><span class="yh-text"><span class="yh-reason">r</span></span>' +
      '<span class="yh-end"><button class="btn" data-action="semanticDupes" aria-disabled="true">Compare…</button></span></li></section>' +
      '<div id="reader-root"><div class="kit-drawer"><button id="dm-confirm-yes" aria-disabled="true">Undoing…</button></div></div>'));
    const doc = { querySelector: (q) => root.querySelector(q) };
    const st = { busyKey: 'x', healthLoading: false, rowBusy: new Set(), confirm: null, pressLocks: { 'action:semanticDupes': 175, '@reason:compare': 52, '#dm-confirm-yes': 90 } };
    const fns = ['findHealthControl', 'healthMorphKey', 'applyPressLocks'].map((f) => extract(SRC, f)).join('\n');
    new Function('state', 'document', fns + '\nreturn applyPressLocks;')(st, doc)();
    const btn = root.querySelector('[data-action="semanticDupes"]');
    ok(btn.style.width === '175px' && btn.style.minWidth === '175px', 'a pressed control keeps its width AND min-width while it works', JSON.stringify(btn.style));
    ok(root.querySelector('.yh-reason').style.minHeight === '52px', 'the pressed row\'s reason line keeps its height while it works (a shorter reading moved the question under it up 32 px)');
    ok(root.querySelector('#dm-confirm-yes').style.width === '90px', 'a control pressed in the Health drawer keeps its width (Undo\'s yes grew 30 px)');
  }

  // P7. A question answered IN the drawer is drawn answered there for the moment it is
  // read, under the pointer; the line follows (the drawer said nothing for a second).
  {
    const { w } = RENDER({ report: demoReport() });
    w.state.drawerAnswered = { anchor: 'change:c1', title: 'Undo “x”?', body: 'b', warn: '', text: 'Undone. 2 pages are back as they were.' };
    const card = w.renderAnchorStack('change:c1', false);
    ok(/dm-confirm-card[^]*dm-confirm-actions"><span class="dm-row-done"[^]*Undone\. 2 pages are back as they were\./.test(card) && !/dm-confirm-yes/.test(card),
      'the answered card says its outcome where its buttons were', card);
    const deps = { isCurrentMount: () => true, render: () => {}, HEALTH_HOLD_MS: 1000, healthRowCollapseMs: () => 240, noteHealthTrace: () => {}, dropIssuesLocally: () => {}, HEALTH_EMPTY_ROW_MS: 1500 };
    const st = { rowNote: { key: 'change:c1', tone: 'success', text: 'Undone.' }, rowNoteFrom: null, activeSlug: 's', pressAnchor: null, rowOutcomes: {}, leftRows: {}, rowArming: {}, rowAway: {},
      confirm: { busy: true, anchor: 'change:c1', title: 'Undo?', body: 'b' } };
    const doc = { querySelector: (q) => (q === '#reader-root .kit-drawer #dm-confirm-yes' ? {} : null) };
    const take = new Function('state', 'document', ...Object.keys(deps), 'let planLeaving = false;\n' + extract(SRC, 'takeHealthNote') + '\nreturn takeHealthNote;')(st, doc, ...Object.values(deps));
    take(1);
    ok(st.drawerAnswered && st.drawerAnswered.text === 'Undone.' && !st.rowOutcomes.confirm && st.rowOutcomes['change:c1'].notBefore > 0,
      'answered in the drawer: the card is drawn answered, and the line waits behind it', JSON.stringify({ a: st.drawerAnswered, o: st.rowOutcomes }));
  }

  // P8. Rows above the press, settled by the reading that follows it, settle with the page
  // held still: the anchor is one of Your brain's rows or lane heads (the .dm- pair alone
  // found none at all, and the page moved 186 px). Focus after a press finds Your brain's lanes.
  {
    const root = augment(parse('<section class="dm-health"><section class="yh-lane"><h3 class="yh-lane-head">Your choices</h3><ul><li class="yh-row" data-group-key="orphans">o</li></ul></section></section>'));
    let held = null;
    const deps = { healthFloor: { position: () => 100, hold: (v) => { held = v; } }, releaseHeldRows: () => {}, pageY: () => 500, healthPressY: 400, healthRowKey: () => null };
    const doc = { querySelector: (q) => root.querySelector(q) };
    new Function('document', ...Object.keys(deps), extract(SRC, 'settleHealthRows') + '\nreturn settleHealthRows;')(doc, ...Object.values(deps))();
    ok(held !== null, 'a settle finds an anchor among Your brain\'s rows and holds the page by it');
    const sec = augment(parse('<section class="dm-health"><section class="yh-lane" data-row-key="lane:decision"><button id="a">Review…</button></section><section class="yh-lane" data-row-key="lane:free"><button id="b">Repair</button></section><button id="dm-rescan-btn">Check again</button></section>')).children[0];
    const next = new Function('state', extract(SRC, 'healthNextTargets') + '\nreturn healthNextTargets;')({ pressAnchor: 'group:orphans' })(sec);
    ok(next[0] && next[0].getAttribute('id') === 'a' && next[1] && next[1].getAttribute('id') === 'b', 'focus after a press finds the next control in Your brain\'s lanes (.yh-lane), its own lane first', next.map((b) => b && b.getAttribute('id')).join());
  }

  // P9. The trace's place is always drawn, so at phone width its reserved line is there
  // before a trace arrives (a trace moving lanes moved the rows above the press 24 px).
  {
    const h = RENDER({ report: demoReport() }).html;
    const head = (label) => (new RegExp('aria-label="' + label + '"[^>]*>(<h3[^]*?</h3>)').exec(h) || [])[1] || '';
    ok(/<span class="yh-trace"><\/span>/.test(head('Free repairs')), 'Free repairs\' head holds an empty trace slot', head('Free repairs'));
    ok(/<span class="yh-lane-aside"><span class="yh-trace"><\/span><\/span>/.test(head('Your choices')), 'Your choices\' head holds an empty trace slot', head('Your choices'));
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§A Fix round A: the unchecked offer is its own card; no closing prose; the model behind an ⓘ; Ready, not Done');
// ═══════════════════════════════════════════════════════════════════════════
{
  // Gate #7: "Nothing to look at" never holds the AI offer that contradicts it.
  const clean = RENDER({ report: cleanReport() }).html;
  const nothing = (/<section class="yh-lane yh-lane-clear"[^]*?<\/section>/.exec(clean) || [''])[0];
  ok(!!nothing && !/Possible duplicates|Compare|Not checked/.test(words(nothing)), '"Nothing to look at" holds no row — the AI offer is not inside it', words(nothing));
  const after = clean.slice(clean.indexOf(nothing) + nothing.length);
  ok(/aria-label="Not checked yet"/.test(after) && /Possible duplicates/.test(words(after)), 'the AI offer is its own "Not checked yet" card, under it');
  let threw = false;
  try { PAGE.nothingCard({ checks: 8, rowsHtml: '<li>x</li>' }); } catch { threw = true; }
  ok(threw, 'nothingCard THROWS when handed a row');
  // Gate #8: no closing prose; undo is the Recent changes row.
  for (const [name, rep] of [['demo', demoReport()], ['clean', cleanReport()]]) {
    const t = words(RENDER({ report: rep }).html);
    ok(!/Every change here can be undone/.test(t) && /Recent changes [^]*undo for 30 days/.test(t), name + ': no undo sentence at the end; the Recent changes row says "undo for 30 days"');
    ok(!/Runs on Flash Lite 3\.5 · each AI action shows its cost/.test(t), name + ': the model line is not a closing line');
    ok(/runs on Flash Lite 3\.5/.test(t) && /Each AI check shows its price on its button/.test(t) && /Change model/.test(t), name + ': the model is the AI card’s note, the rest behind its ⓘ (with Change model)');
  }
  // A WARNING about the model stays on screen, in both modes.
  for (const pro of [false, true]) {
    const nk = RENDER({ report: demoReport(), pro, mutate: (w) => { w.state.aiAvailable = false; w.state.aiRunsOn = { job: 'wiki-health', needsKey: true }; } }).html;
    ok(/Needs an API key/.test(words(nk)) && !/id="yh-ai-info/.test(nk), (pro ? 'Pro' : 'Simple') + ': with no key the warning line stays, and no ⓘ replaces it');
  }
  // The free lane's ✓ reads Ready to a screen reader while repairs wait (audit minor 3).
  const demo = RENDER({ report: demoReport() }).html;
  const freeHead = (/aria-label="Free repairs"[^>]*>(<h3[^]*?<\/h3>)/.exec(demo) || [])[1] || '';
  ok(/Ready/.test(words(freeHead)) && !/Done/.test(words(freeHead)), 'Free repairs with repairs waiting: its mark says "Ready", never "Done"', words(freeHead));
}

section('§J v4.11.1 (gate #14): the Recent changes drawer — the domain\'s name, "7 pages" once, the normal face');
{
  const w = world();
  w.state.health = demoReport();
  w.state.changeRecords = [
    { id: 'c1', at: '2026-12-01T10:00:00Z', title: 'Fixed broken links in 7 pages', status: 'ready', pages: 7, pageList: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] },
    { id: 'c2', at: '2026-12-01T09:00:00Z', title: 'Merged babbage-engine into analytical-engine', status: 'ready', pages: 2, pageList: ['a', 'b'] },
  ];
  const d = w.healthDrawerContent('changes');
  const head = words(d.drawer.headHtml);
  ok(/2 changes · Early Computing/.test(head) && !/early-computing/.test(head), 'J: the drawer\'s line names the domain ("2 changes · Early Computing"), never its slug', head);
  const row1 = (/data-row-key="change:c1"[\s\S]*?(?=data-row-key="change:c2"|$)/.exec(d.bodyHtml) || [d.bodyHtml])[0];
  ok((words(row1).match(/7 pages/g) || []).length === 1, 'J: "7 pages" is said ONCE on the row (the title says it; the meta does not repeat it)', words(row1));
  const row2 = (/data-row-key="change:c2"[\s\S]*$/.exec(d.bodyHtml) || [''])[0];
  ok(/2 pages/.test(words(row2)), 'J CONTROL: a title that does not say its count keeps "2 pages" in the meta', words(row2).slice(0, 200));
  const css = readFileSync(join(ROOT, 'src/public/next/views/domain/health.css'), 'utf8');
  ok(/\.yh-drawer-list \.dm-issue-main\.mono \{ font-family: var\(--font-sans\); \}/.test(css) && /class="mono cur-fold-item-main[^"]*\bdm-issue-main\b/.test(d.bodyHtml) && /yh-drawer-list/.test(d.bodyHtml),
    'J: the drawer\'s change text is in the normal face (its .mono main is set to the sans face inside .yh-drawer-list, which beats shell.css .mono)');
}

section('§K F4 B (2026-12-08): the quiet "Add publication dates" row and its drawer');
{
  const PD = await import('../src/public/next/views/domain/published-dates.js');
  const withN = (n, extra) => Object.assign(demoReport(), n === undefined ? {} : { statedPublicationDates: n }, extra || {});
  const row = (html) => (/<li class="yh-quiet-row" data-row-key="quiet:published"[^]*?<\/li>/.exec(html) || [''])[0];
  const h12 = RENDER({ report: withN(12) }).html;
  const r12 = row(h12);
  ok(/id="yh-open-published"/.test(r12) && /data-yh-published="12"/.test(r12) && /12 summaries state when they were published/.test(words(r12)) && /Add… · free/.test(words(r12)),
    '★ K1: count > 0 → ONE quiet row "12 summaries state when they were published · Add… · free", a button that opens the drawer', words(r12));
  ok((h12.match(/data-row-key="quiet:published"/g) || []).length === 1, 'K1: exactly one');
  const quiet = (/<ul class="yh-quiet"[^]*?<\/ul>/.exec(h12) || [''])[0];
  ok(quiet.includes('id="yh-open-published"') && quiet.indexOf('id="yh-open-published"') > quiet.indexOf('id="yh-open-left"'), 'K1: it is a quiet row, after Left as is');
  ok(/1 summary states when it was published/.test(words(row(RENDER({ report: withN(1) }).html))), 'K1: one summary, singular');
  for (const v of [0, null, undefined, -1, '12', 1.5]) ok(row(RENDER({ report: withN(v) }).html) === '', `★ K2: no row for statedPublicationDates = ${JSON.stringify(v)}`);
  ok(row(RENDER({ report: withN(12), readonly: true }).html) === '', '★ K3: a read-only (read-only copy) domain shows no row, whatever the count');
  // Never in the ring or the counts: the ring card and every lane are byte-identical with and without it.
  const h0 = RENDER({ report: withN(undefined) }).html;
  const ring = (h) => (/<section class="yh-ring-card"[^]*?<\/section>/.exec(h) || [h.slice(0, 4000)])[0];
  ok(ring(h12) === ring(h0) && h12.replace(r12, '') === h0, '★ K4: never in the ring, the choices or the free count — the page is the same but for the row');
  ok(JSON.stringify(MODEL.healthTally(withN(99), { pairs: [] })) === JSON.stringify(MODEL.healthTally(withN(undefined), { pairs: [] })), 'K4: healthTally ignores it');
  const p12 = RENDER({ report: withN(12), pro: true }).html;
  ok(words(row(p12)) === words(r12) && pageParityFaults({ simpleTabs: { health: h12 }, proTabs: { health: p12 } }).length === 0, 'K5: Simple and Pro draw the same row');
  // The outcome stays on the row, in both modes, and opens Recent changes (where the undo is).
  const done = { state: { publishedDone: { slug: 'early-computing', added: 12 } } };
  const o0 = row(RENDER({ report: withN(0), ...done }).html);
  ok(/Added 12 publication dates/.test(words(o0)) && /undo in Recent changes/.test(words(o0)) && /data-never-pro/.test(o0) && /data-health-open="changes"/.test(o0) && !/data-yh-published/.test(o0),
    '★ K6: after a fill the row keeps the OUTCOME ("Added 12 publication dates · undo in Recent changes"), never Pro-only, and opens Recent changes', o0);
  ok(words(row(RENDER({ report: withN(0), pro: true, ...done }).html)) === words(o0), 'K6: the outcome is the same in Pro');
  ok(row(RENDER({ report: withN(0), state: { publishedDone: { slug: 'night-sky', added: 3 } } }).html) === '', 'K6: another domain\'s outcome is never drawn here');
  ok(row(RENDER({ report: withN(0), readonly: true, ...done }).html) === '', 'K6: a read-only copy draws no outcome either');
  ok(/data-yh-published="2"/.test(row(RENDER({ report: withN(2), ...done }).html)), 'K6: a count again (after Undo) is the count row');
  ok(PAGE.publishedRow(0, { added: 0 }) === '' && PAGE.publishedRow(null, null) === '', 'K6: nothing added, nothing drawn');

  // The drawer (pure): the preview — page · date · the exact text; left out with its reason; ONE primary.
  const reply = { ok: true, domain: 'early-computing', count: 3, fixable: 2, basis: 'pd-' + 'a'.repeat(40),
    items: [{ path: 'summaries/on-computable-numbers.md', date: '1936-11-12', text: 'Published: 12 November 1936 <b>bold</b>', from: 'summaries/on-computable-numbers.md' },
      { path: 'summaries/first-draft.md', date: '1945-06', text: 'Published: June 1945', from: 'summaries/first-draft-key-facts.md' }],
    skipped: [{ path: 'summaries/two-dates.md', reason: 'ambiguous', lines: ['Published: 1 May 2026', 'Written on 3 June 2026'] }] };
  const m = PD.publishedPreviewModel(reply);
  const pv = PD.publishedSectionHtml({ phase: 'preview', preview: m });
  const pt = words(pv);
  ok(/summaries\/on-computable-numbers\.md/.test(pt) && /1936-11-12 · “Published: 12 November 1936 <b>bold<\/b>”/.test(pt) && !/<b>bold/.test(pv),
    '★ K7: each row says the page, the date and the exact text (escaped)', pt.slice(0, 300));
  ok(/1945-06 · “Published: June 1945” · from its Key Facts supplement/.test(pt), 'K7: a date found on the supplement says so');
  ok(/Left out · 1/.test(pt) && /summaries\/two-dates\.md/.test(pt) && /left out: its text gives more than one date/.test(pt) && /Written on 3 June 2026/.test(pt), '★ K7: a summary left out says why, with its lines');
  ok((pv.match(/btn-primary|data-kind="primary"|kit-btn-primary/g) || []).length === 1 && /id="yh-pd-fix"/.test(pv) && /Add 2 dates/.test(pt), '★ K7: ONE primary, "Add 2 dates"', pv.match(/class="[^"]*btn[^"]*"/g));
  ok(/Undo it for 30 days in Wiki health › Recent changes/.test(pt), 'K7: the undo pointer is said before the press');
  ok(!/pd-a{40}/.test(pv) && /pd-a{40}/.test(PD.publishedSectionHtml({ phase: 'preview', preview: m, pro: true })) && /data-pro-drawn/.test(PD.publishedSectionHtml({ phase: 'preview', preview: m, pro: true })),
    'K8: Pro may show the basis (marked data-pro-drawn); Simple does not');
  ok(words(PD.publishedSectionHtml({ phase: 'preview', preview: m, pro: true })).replace(/Preview pd-a{40}/, '').replace(/\s+/g, ' ') === pt.replace(/\s+/g, ' '), 'K8: otherwise Simple and Pro say the same');
  const dn = PD.publishedSectionHtml({ phase: 'done', outcome: PD.publishedOutcomeWords({ ok: true, added: 2, undo: { id: 'x' } }) });
  ok(/data-never-pro/.test(dn) && /Added 2 publication dates\./.test(words(dn)) && /Wiki health › Recent changes/.test(words(dn)), '★ K9: the outcome in the drawer, never Pro-only, with where to undo it');
  const st = PD.publishedSectionHtml({ phase: 'error', stale: true });
  ok(/Something changed since the preview/.test(words(st)) && /Nothing was changed/.test(words(st)) && /data-pd-act="preview"/.test(st), 'K9: a stale basis is said, with Check again');
  ok(PD.publishedPreviewModel({ ok: true, items: 'x', skipped: [] }) === null && PD.publishedOutcomeWords({ ok: true }) === null, 'K9: a reply of the wrong shape is no preview and no outcome');
  // The flow: GET the preview for THIS domain; the press POSTs that domain and that basis, nothing else.
  const calls = [];
  const fake = async (url, init) => { calls.push({ url, init }); return { ok: true, json: async () => (/preview/.test(url) ? reply : { ok: true, added: 2, undo: { domain: 'early-computing', id: 'u1' } }) }; };
  const flow = PD.createPublishedFlow({ domain: 'early-computing', onChange: () => {}, fetchImpl: fake });
  await flow.act('preview');
  await flow.act('fix');
  ok(calls.length === 2 && calls[0].url === '/api/published-dates/preview?domain=early-computing' && !calls[0].init, 'K10: opening reads the preview of this domain');
  ok(calls[1].url === '/api/published-dates/fix' && calls[1].init.method === 'POST' && calls[1].init.body === JSON.stringify({ domain: 'early-computing', basis: reply.basis, skip: [] }),
    '★ K10: the press posts the domain, the PREVIEW\'s basis and the pages left out (none), nothing else', calls[1] && calls[1].init && calls[1].init.body);
  ok(flow.state.phase === 'done' && flow.state.outcome.added === 2, 'K10: the outcome lands');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('Your brain › Health assertions FAILED'); process.exit(1); }
