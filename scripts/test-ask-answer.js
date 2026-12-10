#!/usr/bin/env node
/**
 * test-ask-answer.js — OFFLINE. The Ask answer body (CONTRACT Amendment 6,
 * package H; PROPOSAL rev 3 ASK-4…ASK-8, ASK-16; mockups m1 m2 m4 m5), over
 * the REAL renderers: shared/answer.js sourcesHtml, views/chat/answer-model.js,
 * answer-parts.js, answer-actions.js and read-drawer.js.
 *
 *   §1 readRowModel — the counts, and the left-out fact keyed on
 *      `budgetNotable` only (never `budgetLimited`, v4.5.0 audit M2), named or
 *      counted from I's record when it carries it
 *   §2 Sources — one-line kit table rows; Pro's "kind" and "pages linking
 *      here" columns; "stands alone" in BOTH modes; map Off: no layout, no
 *      stands-alone and no links column; the panel: no columns; no path
 *   §3 NEVER-HIDE: the answer body in Simple and Pro through the parity guard
 *      (test-helpers/pro-guard.js pageParityFaults), plus the two facts the
 *      contract names — the cost and the left-out line on the face in both
 *   §4 the action row: Copy · Ask again… · Show this answer on the map /
 *      pressed "This answer is on the map ✓"; Simple "Cost $x", Pro
 *      "‹model› · 1.9 s · $x"; a failed turn has Ask again only
 *   §5 the "What this answer read" drawer (m4): three labelled bars with the
 *      limit actually hit, left out, the read-not-quoted rows with "Show all",
 *      the cost (Pro adds tokens and rates)
 *   §6 the presses, delegated, in a small DOM: the read row opens the drawer
 *      (focus goes back to the row), a Sources row opens its page from
 *      anywhere on the row, a drawer row opens its page, "Show all"
 *
 * Real pointer presses at coordinates are scripts/e2e-chat.mjs's.
 */
import { loadAnswerModules } from './test-helpers/answer-modules.js';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';
import { makeDocument } from './test-helpers/map-dom.js';

const { A, AM, AP, AA, RD } = await loadAnswerModules();

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
/** What a sighted reader sees: visually-hidden text and Pro-only subtrees left out. */
const face = (h) => textOf(parseHtml(String(h).replace(/<span class="visually-hidden"[^>]*>[^<]*<\/span>/g, '')), { skipPro: true }).replace(/\s+/g, ' ').trim();

// ── ONE world (the mockups' data): 50 read, 8 quoted, 42 not, 1 left out ────
const QUOTED = [
  ['summaries/from-looms-to-memory.md', 'From Looms to Memory — reading notes'],
  ['concepts/punched-card.md', 'Punched Card'],
  ['summaries/notes-on-the-analytical-engine.md', 'Notes on the Analytical Engine'],
  ['entities/eniac.md', 'ENIAC'],
  ['summaries/first-draft-edvac.md', 'First Draft of a Report on the EDVAC'],
  ['concepts/stored-program-computer.md', 'Stored-Program Computer'],
  ['summaries/on-computable-numbers.md', 'On Computable Numbers'],
  ['concepts/compiler.md', 'Compiler'],
];
const OTHER = Array.from({ length: 42 }, (_, k) => (k % 3 === 0 ? 'concepts/' : 'entities/') + 'page-' + k + '.md');
const READ = [...QUOTED.map((q) => q[0]), ...OTHER];
const TITLES = Object.fromEntries([...QUOTED, ...OTHER.map((p, k) => [p, 'Read Page ' + k])]);
const CONTENT = 'The stored-program idea mattered most ' + QUOTED.map((q) => '[source: ' + q[0] + ']').join(' ');
function msg(over) {
  return Object.assign({
    role: 'assistant', content: CONTENT, citationTitles: Object.fromEntries(QUOTED), citedPages: QUOTED.map((q) => q[0]),
    read: { intent: 'decision', pages: 50, pageChars: 18405, pageBudget: 60000, maxPages: 50, digests: 0, budgetLimited: true,
      cataloguePages: 169, catalogueChars: 12000, catalogueBudget: 12000, catalogueCut: true, budgetNotable: true,
      historyMessages: 2, historyChars: 900, projectChars: 0, budgetNotableReason: 'outranked',
      leftOut: [{ path: 'entities/harvard-mark-i.md' }], leftOutCount: 1, historyMax: 20 },
    readPaths: READ.slice(),
    readTitles: Object.assign({}, TITLES, { 'entities/harvard-mark-i.md': 'Harvard Mark I' }),
    priced: { free: false, inPerM: 0.1, outPerM: 0.4, costUsd: 0.0048, at: '2026-12-06T10:00:00.000Z' },
    usage: { inputTokens: 12343, outputTokens: 426, cachedReadTokens: 0, cacheWriteTokens: 0 },
    elapsedMs: 1900,
  }, over || {});
}
const M = msg();
const R = A.renderAnswer(M.content, { titles: M.citationTitles, pages: M.citedPages });
const LAYOUT_UNLINKED = new Set(['summaries/on-computable-numbers.md']);
const LINKS = new Map([['concepts/punched-card.md', 5], ['entities/eniac.md', 6], ['concepts/compiler.md', 2]]);

/** The answer body as G composes it: Sources (with the read row) + the action row. */
function body(o) {
  const x = Object.assign({ pro: false, map: 'show', layout: true, m: M, index: 1 }, o || {});
  const r = A.renderAnswer(x.m.content, { titles: x.m.citationTitles, pages: x.m.citedPages });
  const rm = AM.readRowModel(x.m, x.m.readPaths || null, r.sources.map((s) => s.path));
  return A.sourcesHtml(r.sources, r.mentions, {
    detail: x.pro,
    map: Object.assign({
      numClass: 'cur-sb-dot-3',
      readRow: AP.readRowHtml(rm, { index: x.index }),
    }, x.layout ? { unlinked: LAYOUT_UNLINKED, linksIn: LINKS } : {}),
  }) + AP.answerActionsHtml({
    index: x.index, copy: true, reask: true, map: x.layout ? x.map : 'off', costHtml: '$0.0048',
    costParts: AM.costWords({ message: x.m }).parts,
    pro: x.pro, modelLabel: 'Flash Lite 3.5', elapsedMs: 1900,
  });
}

section('§1 readRowModel: the counts, and the left-out fact keyed on budgetNotable');
{
  const rm = AM.readRowModel(M, READ, R.sources.map((s) => s.path));
  ok(rm && rm.total === 50 && rm.notQuoted === 42, 'the m1 world: 50 read, 42 not quoted', JSON.stringify(rm));
  ok(rm.leftOut && rm.leftOut.count === 1, 'leftOutCount 1 → { count: 1 }');
  // RETIRED (fix round B, B2): 'the row says "42 more pages read, not quoted"' — the row names the read total now
  ok(AM.readRowTitle(rm) === '42 of the 50 pages read, not quoted', 'the row says "42 of the 50 pages read, not quoted"', AM.readRowTitle(rm));
  ok(AM.leftOutLine(rm) === '1 page that matched was left out for space', 'the calm second line names the count', AM.leftOutLine(rm));
  const three = AM.readRowModel(msg({ read: Object.assign({}, M.read, { leftOutCount: 3 }) }), READ, 8);
  ok(AM.leftOutLine(three) === '3 pages that matched were left out for space', '…plural for three', AM.leftOutLine(three));
  const old = msg({ read: Object.assign({}, M.read, { leftOut: undefined, leftOutCount: undefined }) });
  const om = AM.readRowModel(old, READ, 8);
  ok(om.leftOut && om.leftOut.count === null && AM.leftOutLine(om) === 'A page that matched was left out for space',
    'an answer from before I\'s record: the UNCOUNTED words ("A page that matched was left out for space")', AM.leftOutLine(om));
  // integration: I's record says leftOutCount null (budgetNotableReason 'other') even with a named list — never a count from the list
  const nul = AM.readRowModel(msg({ read: Object.assign({}, M.read, { budgetNotableReason: 'other', leftOut: [{ path: 'entities/a.md' }, { path: 'entities/b.md' }], leftOutCount: null }) }), READ, 8);
  ok(nul.leftOut && nul.leftOut.count === null && AM.leftOutLine(nul) === AM.LEFT_OUT_UNCOUNTED,
    '★ leftOutCount null on a notable answer: the UNCOUNTED words, never "2 pages" from the named list', AM.leftOutLine(nul));
  const limitedOnly = msg({ read: Object.assign({}, M.read, { budgetNotable: false, budgetNotableReason: null, budgetLimited: true, leftOut: [], leftOutCount: 0 }) });
  const lm = AM.readRowModel(limitedOnly, READ, 8);
  ok(lm.leftOut === null && AM.leftOutLine(lm) === '', '★ budgetLimited alone (nearly every answer) says NOTHING — the line is keyed on budgetNotable (v4.5.0 M2)');
  const pinned = msg({ pinned: { count: 18, full: 15, part: 1, titleOnly: 2, notSent: 1, titleOnlyPaths: [], outside: [] } });
  const pm = AM.readRowModel(pinned, READ, 8);
  ok(pm.leftOut === null && pm.pinned && /2 selected pages went by title only · 1 selected page was not sent, no room/.test(AM.leftOutLine(pm)),
    'a selection ask: no unpinned left-out fact; its own titleOnly / notSent said instead', AM.leftOutLine(pm));
  ok(AM.readRowModel({ role: 'assistant', content: 'x' }, null, 0) === null, 'an answer with neither a record nor a read list → null (nothing invented)');
  const allQuoted = AM.readRowModel(msg({ readPaths: QUOTED.map((q) => q[0]) }), QUOTED.map((q) => q[0]), R.sources.map((s) => s.path));
  ok(allQuoted.notQuoted === 0 && AM.readRowTitle(allQuoted) === 'What this answer read', 'every page read was quoted: the row names the drawer');
  ok(AM.readRowModel(M, null, 8).total === 50 && AM.readRowModel(M, null, 8).notQuoted === 42, 'no read list: the record\'s page count, minus the quoted count');
}

section('§2 Sources: one-line kit rows; Pro columns; stands alone in both modes; no path');
{
  const simple = body({ pro: false });
  const pro = body({ pro: true });
  for (const [mode, h] of [['Simple', simple], ['Pro', pro]]) {
    ok((h.match(/data-src-row="\d+"/g) || []).length === 8 && /data-kit-table="answer-sources"/.test(h), mode + ': 8 rows on the kit table');
    ok(!/\.md\b/.test(h), mode + ': no raw path anywhere (face or accessible name)');
    ok(/Cited pages · 8 quoted/.test(face(h)), mode + ': the head says "Cited pages · 8 quoted"', face(h).slice(0, 80));
    ok(!/pages read for this answer/.test(h), mode + ': RETIRED the "Cited pages · N quoted · M pages read" head');
    // fix round B (B6): the note sits in the title's cell (answer-src-notes, never-pro), no longer its own column
    ok(/data-src-row="7"[\s\S]*?answer-src-notes" data-never-pro[^>]*><span class="answer-src-alone"><span class="answer-src-alone-mark"><\/span><span class="answer-src-note-t">stands alone/.test(h),
      mode + ': ★ row 7 says "◌ stands alone" on its face (never-hide)');
    ok(/Source 7: <\/span><span class="answer-src-title">On Computable Numbers<\/span><span class="visually-hidden">, summary page, stands alone/.test(h),
      mode + ': …and in its accessible name');
    ok(/answer-src-n cur-sb-dot-3/.test(h), mode + ': the number wears the domain\'s identity colour');
    ok(!/answer-legend|chp-map-key|page-chip|numbers in/.test(h), mode + ': RETIRED the type legend and the numbers-key line (into the ⓘ)');
    ok(!/chp-also-read|Also read/.test(h), mode + ': RETIRED alsoReadHtml — the read row replaces it');
  }
  ok(!/>kind</.test(simple) && !/pages linking here/.test(simple), 'Simple: no kind and no links column');
  ok(/>kind<\/th>/.test(pro) && />pages linking here<\/th>/.test(pro), 'Pro: the labelled columns "kind" and "pages linking here"');
  ok(/data-src-row="4"[\s\S]*?answer-src-kind"><span class="kit-tag"><span class="kit-tag-dot kit-tag-dot-entity" aria-hidden="true"><\/span>entity<[\s\S]*?data-label="pages linking here">6</.test(pro), 'Pro: ENIAC reads "entity · 6"');
  ok(/answer-src-kind"><span class="kit-tag"><span class="kit-tag-dot kit-tag-dot-concept" aria-hidden="true"><\/span>concept</.test(pro) && !/kit-chip|kit-filter|kit-count/.test(pro.slice(pro.indexOf('answer-src-kind'))), 'Pro: kinds are the kit\'s neutral kind tag with the app\'s page-type dot (shared/page-kind.js), never a pill or a filter chip');
  // RETIRED by name (pre-release consistency pass, owner 2026-12-08): "Pro: kinds are plain text, not pills" — the word is
  // now drawn as the kit's KIND tag (labels.js tag, the one part for a kind), the same tag the map's cards show
  ok(!/page-chip-meta/.test(pro), 'RETIRED: Pro\'s path chips (page-chip-meta "concept · concepts/x.md")');
  const off = body({ pro: true, layout: false });
  ok(!/stands alone/.test(off) && !/pages linking here/.test(off) && />kind<\/th>/.test(off),
    'map Off (no layout): no stands-alone and no links column — Pro keeps kind (Q3)');
  ok(!/data-ans-map/.test(off), 'map Off: no "Show this answer on the map"');
  const panel = A.sourcesHtml(R.sources, [], { detail: true, map: { panel: true, unlinked: LAYOUT_UNLINKED, linksIn: LINKS, headEnd: '<button type="button" class="btn" data-kit-btn="quiet">Hide list</button>', foot: '<span>Flash Lite 3.5 · 1.9 s</span><span>Cost <span data-never-pro>$0.0048</span></span>' } });
  ok(/is-panel/.test(panel) && !/>kind<\/th>/.test(panel) && !/pages linking here/.test(panel) && /stands alone/.test(panel),
    'the full-screen panel: no columns, "stands alone" kept');
  ok(/answer-sources-head-end"><button[^>]*>Hide list/.test(panel) && /answer-sources-foot"><span>Flash Lite/.test(panel), '…with its head control and its cost foot inside the block');
  // the CN-20 fold keeps "stands alone" on its own line
  const many = Array.from({ length: 16 }, (_, k) => ({ n: k + 1, path: 'entities/p' + k + '.md', type: 'entity', title: 'P' + k }));
  const folded = A.sourcesHtml(many, [], { map: { foldAfter: 12, unlinked: new Set(['entities/p14.md']), words: { unlinked: 'stands alone', andMore: (k) => 'and ' + k + ' more' } } });
  ok(/<summary class="cur-fold-summary"><span class="cur-fold-label">and 4 more<\/span><span class="cur-fold-meta"><span class="answer-sources-fold-note" data-never-pro>1 stands alone/.test(folded),
    'a long list folds after 12 ("and 4 more") and the fold\'s own line says "1 stands alone"');
  ok(/data-ans-read="1"/.test(simple) && /data-ans-read="1"/.test(pro), 'the read row is the block\'s last row in both modes');
  const info = A.sourcesHtml(R.sources, [], { map: { info: '<span class="kit-tip">i</span>' } });
  ok(/Cited pages<\/strong> · 8 quoted<\/span><span class="kit-tip">i<\/span>/.test(info), 'the ⓘ (TRUSTED infoTip markup) sits right after the head words');
  const mentions = A.sourcesHtml(R.sources, ['catalogue']);
  ok(/answer-mentions">1 unverified mention — not a wiki page: /.test(mentions), 'unverified mentions: one quiet line');
}

section('§3 NEVER-HIDE: the answer body, Simple and Pro, through the parity guard');
{
  for (const [name, o] of [['map on', { map: 'on' }], ['map shown elsewhere', { map: 'show' }], ['map Off', { layout: false }],
    ['an older answer (uncounted)', { m: msg({ read: Object.assign({}, M.read, { leftOut: undefined, leftOutCount: undefined }) }) }],
    ['a selection ask', { m: msg({ pinned: { count: 18, full: 15, part: 1, titleOnly: 2, notSent: 1, titleOnlyPaths: [], outside: [] } }) }]]) {
    const simple = body(Object.assign({}, o, { pro: false }));
    const pro = body(Object.assign({}, o, { pro: true }));
    const faults = pageParityFaults({ simpleTabs: { answer: simple }, proTabs: { answer: pro } });
    ok(faults.length === 0, '★ ' + name + ': every never-hide text Pro shows is on Simple\'s face', faults.join(' | '));
  }
  const simple = body({ pro: false });
  const pro = body({ pro: true });
  for (const [mode, h] of [['Simple', simple], ['Pro', pro]]) {
    ok(/\$0\.0048/.test(face(h)), '★ ' + mode + ': the cost is on the face');
    ok(/1 page that matched was left out for space/.test(face(h)), '★ ' + mode + ': the left-out line is on the FACE (the read row\'s second line), not only in the drawer');
    ok(/stands alone/.test(face(h)), '★ ' + mode + ': "stands alone" is on the face');
    ok(/class="answer-cost-fig" data-never-pro>\$0\.0048</.test(h) && /class="answer-read-left" data-never-pro>/.test(h),
      mode + ': the cost figure and the left-out line carry data-never-pro (the parity guard reads them)');
  }
  ok(/Cost \$0\.0048/.test(face(simple)) && !/Flash Lite/.test(face(simple)), 'Simple: "Cost $0.0048", no model');
  ok(/Flash Lite 3\.5 · 1\.9 s · \$0\.0048/.test(face(pro)), 'Pro: "Flash Lite 3.5 · 1.9 s · $0.0048"', face(pro).slice(-80));
  ok(!/tokens/.test(face(simple)) && !/tokens/.test(face(pro)), 'no tokens on the answer\'s face in either mode (they are in the drawer)');
  const none = body({ m: msg({ read: Object.assign({}, M.read, { budgetNotable: false, budgetNotableReason: null, leftOut: [], leftOutCount: 0 }) }) });
  ok(!/left out/.test(face(none)), 'CONTROL: nothing left out → no left-out line (only when true)');
}

section('§4 the action row');
{
  const row = (o) => AP.answerActionsHtml(Object.assign({ index: 2, copy: true, reask: true, map: 'show', costHtml: '$0.0048' }, o));
  const s = row({});
  ok(/data-ans-copy="2"[\s\S]*data-ans-reask="2"[\s\S]*data-ans-map="2"/.test(s), 'Copy · Ask again… · Show this answer on the map, in that order');
  ok(/>Ask again…<\/span>/.test(s), 'Ask again ends in "…": it opens the priced model dialog before anything is spent');
  ok(/aria-pressed="false"[^>]*><span>Show this answer on the map<\/span>/.test(s), 'not shown: "Show this answer on the map", aria-pressed="false"');
  const on = row({ map: 'on' });
  ok(/data-ans-map="2" aria-pressed="true"><span>This answer is on the map ✓<\/span>/.test(on), '★ shown: the SAME button, pressed — "This answer is on the map ✓", never a separate status text');
  ok(/Show this answer on the map ⤢/.test(row({ mapFull: true })), 'phone: "Show this answer on the map ⤢" (it opens the map full screen)');
  ok(!/data-ans-map/.test(row({ map: 'off' })), 'map Off: no third button');
  const failed = row({ failed: true });
  ok(/data-ans-reask/.test(failed) && !/data-ans-copy|data-ans-map|Cost/.test(failed), 'a failed turn: Ask again only, no Copy, no map, no cost');
  ok(/Cost <span class="answer-cost-fig" data-never-pro>\$0\.0048<\/span><span class="answer-sep" aria-hidden="true"> · <\/span>answered by Flash 3\.7/.test(row({ answeredBy: 'Flash 3.7' })),
    'Simple names a model only when it is not the quiet line\'s ("answered by …")');
  ok((s.match(/data-kit-btn="secondary" data-kit-size="sm"/g) || []).length === 3, 'every button is the kit\'s secondary at 28 px');
  ok(row({ copy: false, reask: false, map: 'off', costHtml: '' }) === '', 'nothing to draw → no row');
}

section('§5 the "What this answer read" drawer (m4)');
{
  const opts = { message: M, index: 1, question: 'In comparison to all key data points, which mattered most — the stored-program idea or the shift to electronic architecture?', questionNo: 2, pro: true, returnFocusTo: 'ans-read-1' };
  const { payload, model } = RD.readDrawerContent(opts);
  const head = payload.drawer.headHtml;
  const b = payload.bodyHtml;
  const t = face(head + b);
  ok(/What this answer read/.test(head) && /Your brain · Ask/.test(head), 'the title and its kicker (P7-13)');
  ok(/Q2 · In comparison to all key data points, which mattered most — the stored-program idea or…/.test(t), 'the question line "Q2 · …", cut at a word', t.slice(0, 200));
  ok(payload.returnFocusTo === 'ans-read-1', 'Esc returns focus to the row that opened it');
  ok(model.bars.map((x) => x.id).join() === 'pages,titles,history', 'three bars: pages read · titles listed · conversation so far');
  ok(/Pages read 50 of 50 pages · the limit/.test(t), '★ "Pages read · 50 of 50 pages · the limit" — the limit actually hit', t);
  ok(/An answer reads at most 50 pages; this one used all 50 \(18,405 characters\)\./.test(t), '…and the plain line that explains the left-out page');
  ok(/Titles listed, so it knows what else exists 169 titles · its space is full/.test(t), '"Titles listed… · 169 titles · its space is full"');
  ok(/Conversation so far 2 earlier messages of the 20 it keeps/.test(t), '"Conversation so far · 2 earlier messages of the 20 it keeps" (I\'s historyMax)');
  ok((b.match(/data-viz="stack"/g) || []).length === 3, 'each bar is the kit\'s stackBar');
  ok(/Left out for space · 1 page/.test(t) && /data-kit-row-open="rd-lo-0">Harvard Mark I</.test(b), 'Left out for space · 1 page: Harvard Mark I, a row that opens it');
  ok(/It matched the question, but 50 pages had already been read\./.test(t), '…with why');
  ok(/Of the 50 pages read: 8 quoted \(the cited pages\) · 42 not quoted/.test(t), '"Of the 50 pages read: 8 quoted (the cited pages) · 42 not quoted"');
  ok((b.match(/data-kit-row-open="rd-nq-\d+"/g) || []).length === 6 && /data-rd-all[^>]*><span>Show all 42<\/span>/.test(b), 'six rows, then "Show all 42"');
  {
    // D4 (fix round 1): a page quoted from its TITLE only (in the Sources, not
    // among the pages read) — the drawer's quoted figure is the Sources' own,
    // never "7 quoted" beside Sources' "8 quoted · 1 quoted from its title only"
    const readNoEdvac = READ.filter((p) => p !== 'summaries/first-draft-edvac.md').concat(['entities/page-extra.md']);
    const t1 = face(RD.readDrawerContent(Object.assign({}, opts, { message: msg({ readPaths: readNoEdvac }) })).payload.bodyHtml);
    ok(/8 quoted \(the cited pages; 1 of them from its title only\) · 43 of the 50 pages read, not quoted/.test(t1) && !/\b7 quoted/.test(t1),
      '★ D4: a page quoted from its title only is QUOTED — "8 quoted (the cited pages; 1 of them from its title only) · 43 of the 50 pages read, not quoted"', t1.slice(0, 700));
  }
  // pre-release consistency pass (2026-12-08): the kind is the kit's tag with the app's page-type dot (shared/page-kind.js)
  ok(/rd-nq-0">Read Page 0<\/button><span class="kit-row-meta kit-row-meta-tags"><span class="kit-tag"><span class="kit-tag-dot kit-tag-dot-concept" aria-hidden="true"><\/span>concept</.test(b), 'one row per page: its title (from the answer\'s readTitles) and its kind as the kit\'s type tag, never a name broken across lines');
  const all = RD.readDrawerContent(opts, { showAll: true }).payload.bodyHtml;
  ok((all.match(/data-kit-row-open="rd-nq-\d+"/g) || []).length === 42 && !/data-rd-all/.test(all), 'Show all: all 42 rows');
  ok(/Cost \$0\.0048 · Flash Lite 3\.5 · 1\.9 s|Cost \$0\.0048 · 1\.9 s/.test(t) && /12,343 tokens in · 426 out · priced when answered: \$0\.10 in \/ \$0\.40 out per 1M/.test(t), 'Pro: the cost, then tokens and the rates priced when answered', t.slice(-200));
  const simple = face(RD.readDrawerContent(Object.assign({}, opts, { pro: false, modelLabel: 'Flash Lite 3.5' })).payload.bodyHtml);
  ok(/Cost \$0\.0048 · Flash Lite 3\.5 · 1\.9 s/.test(simple) && !/tokens/.test(simple), 'Simple: the cost, model and time; no tokens', simple.slice(-120));
  ok(!/\.md\b/.test(face(b)), 'no raw path on the drawer\'s face');
  // the limit that was hit is the TEXT budget, not the page cap
  const text = RD.readDrawerContent(Object.assign({}, opts, { message: msg({ read: Object.assign({}, M.read, { pages: 31, pageChars: 59800, maxPages: 50 }) }) })).model;
  ok(text.bars[0].figure === '31 pages · its text space is full' && text.bars[0].full, 'a text-budget hit: "31 pages · its text space is full"', text.bars[0].figure);
  const roomy = RD.readDrawerContent(Object.assign({}, opts, { message: msg({ read: Object.assign({}, M.read, { pages: 12, pageChars: 9000, budgetLimited: false, budgetNotable: false, leftOut: [], leftOutCount: 0, historyMax: undefined }) }) })).model;
  ok(roomy.bars[0].figure === '12 of 50 pages' && !roomy.bars[0].full && roomy.leftOut === null, 'no limit hit: "12 of 50 pages", no left-out section');
  ok(roomy.bars[2].figure === '2 earlier messages', 'an answer without historyMax: no invented "of the 20"');
  const oldRec = RD.readDrawerContent(Object.assign({}, opts, { message: msg({ read: Object.assign({}, M.read, { leftOut: undefined, leftOutCount: undefined }) }) }));
  ok(/did not record which page/.test(face(oldRec.payload.bodyHtml)), 'an older answer: the left-out section says the page was not recorded');
}

section('§6 the presses, delegated (a small DOM)');
{
  const thread = [{ role: 'user', content: 'First?' }, msg(), { role: 'user', content: 'In comparison to all key data points, which mattered most?' }, msg()];
  const html = '<div id="chat-thread"><div class="chat-msg chat-msg-assistant" data-msg-index="3">' + body({ index: 3, pro: false }) + '</div></div>' +
    '<aside class="chp-map-panel" data-ans-index="3">' + A.sourcesHtml(R.sources, [], { map: { panel: true } }) + '</aside><div id="reader-root"></div>';
  const doc = makeDocument(html);
  globalThis.document = doc;
  const log = [];
  let payload = null;
  const deps = {
    thread: () => thread, pro: () => false, titleOf: () => '',
    reask: (i) => log.push(['reask', i]), showOnMap: (i) => log.push(['map', i]),
    sourceOf: (i, n) => (i === 3 ? (R.sources[n - 1] || null) : null),
    openPage: (p, t, back) => log.push(['page', p, t, back]), flyTo: (i, p) => log.push(['fly', i, p]),
    openReader: (p) => { payload = p; doc.getElementById('reader-root').innerHTML = '<div data-kit-drawer>' + p.drawer.headHtml + p.bodyHtml + '</div>'; return 7; },
  };
  const threadEl = doc.getElementById('chat-thread');
  AA.wireAnswerBody(threadEl, deps);
  AA.wireAnswerBody(doc.querySelector('.chp-map-panel'), deps);
  threadEl.querySelector('[data-ans-reask="3"]').querySelector('span').dispatch('click');
  threadEl.querySelector('[data-ans-map="3"]').dispatch('click');
  ok(JSON.stringify(log) === '[["reask",3],["map",3]]', 'Ask again… and Show this answer on the map call the caller with the answer\'s index (a press on the label inside counts)', JSON.stringify(log));
  log.length = 0;
  // a press on the KIND-less note cell (not the button) still opens the row
  const tr7 = threadEl.querySelectorAll('.kit-tr-opens')[6];
  tr7.querySelector('.answer-src-alone').dispatch('click');
  ok(log.length === 2 && log[0][1] === 'summaries/on-computable-numbers.md' && log[0][2] === 'On Computable Numbers' && log[1][0] === 'fly',
    'a press anywhere on a Sources row opens its page — and, with the map open, flies to it', JSON.stringify(log));
  ok(log[0][3] === 'ans-src-3-7' && tr7.querySelector('[data-kit-row-open]').id === 'ans-src-3-7', '…focus goes back to the row\'s own button when the reader closes');
  log.length = 0;
  doc.querySelector('.chp-map-panel').querySelectorAll('.kit-tr-opens')[1].querySelector('.answer-src-title').dispatch('click');
  ok(log.length === 2 && log[0][1] === 'concepts/punched-card.md' && /-p$/.test(log[0][3]), 'the full-screen panel\'s rows open by the panel\'s data-ans-index', JSON.stringify(log));
  log.length = 0;
  threadEl.querySelector('[data-ans-read="3"] [data-kit-row-open]').dispatch('click');
  ok(payload && payload.title === 'What this answer read' && payload.returnFocusTo === 'ans-read-3', '★ the read row opens the drawer; Esc returns focus to the row');
  ok(/Q2 · In comparison to all key data points, which mattered most\?/.test(payload.drawer.headHtml), '…naming its question and its number');
  const root = doc.getElementById('reader-root');
  root.querySelector('[data-kit-row-open="rd-lo-0"]').dispatch('click');
  ok(log.length === 1 && log[0][1] === 'entities/harvard-mark-i.md' && log[0][2] === 'Harvard Mark I', 'a drawer row opens its page (resolved from the drawer\'s own list, never a path in the DOM)', JSON.stringify(log));
  root.querySelector('[data-rd-all]').dispatch('click');
  ok(root.querySelectorAll('[data-kit-row-open^="rd-nq-"]').length === 42 || root.querySelectorAll('.kit-row').length >= 42, '"Show all 42" repaints the list in full');
  ok(doc.activeElement && doc.activeElement.getAttribute && doc.activeElement.getAttribute('data-kit-row-open') === 'rd-nq-6', '…and focus lands on the first newly shown row, never on body');
  delete globalThis.document;
}

section('§B2 (fix round B): the counts ADD UP for a reader, in every place they appear');
{
  // the gate's world: 50 read, 8 quoted, ONE of the 8 seen by its title only
  // (not in the read list) → 7 read and quoted, 43 read and not quoted
  const MMOD = await import(new URL('../src/public/next/views/chat/map-model.js', import.meta.url).href);
  const titleOnlyPath = 'summaries/seen-by-title.md';
  const read50 = [...QUOTED.slice(0, 7).map((q) => q[0]), ...Array.from({ length: 43 }, (_, k) => 'entities/n-' + k + '.md')];
  const quoted8 = [...QUOTED.slice(0, 7).map((q) => q[0]), titleOnlyPath];
  const m = msg({ readPaths: read50, read: Object.assign({}, M.read, { pages: 50 }) });
  const rm = AM.readRowModel(m, read50, quoted8);
  const row = AM.readRowTitle(rm);
  const titleOnly = quoted8.filter((p) => !read50.includes(p)).length;
  const head = MMOD.mapHeadline({ hasAnswer: true, read: 50, quoted: 8, titleOnly });
  const src = MMOD.sourcesHeadWords({ quoted: 8, read: 50, titleOnly });
  const sources = quoted8.map((p, k) => ({ n: k + 1, path: p, title: 'T' + k }));
  const dm = AM.readDrawerModel({ message: m, readList: read50, sources });
  // read the numbers back off the WORDS, as a reader does
  const r = /^(\d+) of the (\d+) pages read, not quoted$/.exec(row);
  const h = /^(\d+) pages read, (\d+) quoted \((\d+) from its title only\)$/.exec(head);
  const s = /^Cited pages · (\d+) quoted \((\d+) from its title only\)$/.exec(src);
  ok(!!r && !!h && !!s, 'the words: "' + row + '" · "' + head + '" · "' + src + '"', JSON.stringify({ row, head, src }));
  if (r && h && s) {
    const [nq, total] = [Number(r[1]), Number(r[2])];
    const [hRead, hQuoted, hTitle] = [Number(h[1]), Number(h[2]), Number(h[3])];
    ok(total === hRead, '★ B2: the read row\'s total is the head\'s "pages read" (' + total + ' = ' + hRead + ')');
    ok(nq + (hQuoted - hTitle) === hRead, '★ B2: not quoted + (quoted − from its title only) = pages read (' + nq + ' + (' + hQuoted + ' − ' + hTitle + ') = ' + hRead + ')');
    ok(Number(s[1]) === hQuoted && Number(s[2]) === hTitle, '★ B2: Sources\' head says the same quoted count and the same aside as the map\'s head');
  }
  ok(dm.quotedCount === 8 && dm.titleOnlyQuoted === 1 && dm.notQuoted.length === 43 && dm.readCount === 50,
    '★ B2: the drawer\'s figures are the same four (8 quoted, 1 by title, 43 not quoted, 50 read)', JSON.stringify({ q: dm.quotedCount, t: dm.titleOnlyQuoted, nq: dm.notQuoted.length, r: dm.readCount }));
  // the Layers row counts the 43: its name must not say the 50's words
  const CM = await import(new URL('../src/public/next/shared/constellation/model.js', import.meta.url).href);
  ok(/not quoted/i.test(CM.LAYER_WORDS.read.name) && !/^Read for this answer$/.test(CM.LAYER_WORDS.read.name),
    '★ B2: the Layers row that counts the read-not-quoted pages is named for them ("' + CM.LAYER_WORDS.read.name + '"), never "Read for this answer" beside the head\'s "50 pages read"');
}

section('§B9 (fix round B): ONE money format — an estimate and the bill it becomes in the same digits');
{
  const BT = await import(new URL('../src/public/next/shared/button.js', import.meta.url).href);
  const F = await import(new URL('../src/public/next/shared/format.js', import.meta.url).href);
  const bad = [];
  for (const c of [0.00087, 0.0009, 0.0035, 0.0048, 0.0125, 0.25, 1.2]) {
    const bill = AM.costWords({ message: msg({ priced: { free: false, inPerM: 0.3, outPerM: 2.5, costUsd: c } }) }).figure;
    const est = BT.costText({ usd: c, exact: true });
    if (bill !== F.fmtUsd(c) || est !== '≈ ' + F.fmtUsd(c)) bad.push({ c, bill, est, shared: F.fmtUsd(c) });
  }
  const range = BT.costText({ low: 0.0012, high: 0.0087, exact: true });
  ok(bad.length === 0 && range === '≈ ' + F.fmtUsd(0.0012) + '–' + F.fmtUsd(0.0087),
    '★ B9: the drawer\'s cost and an exact estimate are both the shared formatter\'s (fmtUsd) — "' + range + '" beside "' + F.fmtUsd(0.00087) + '"', JSON.stringify({ bad, range }));
  ok(BT.costText({ low: 0.0012, high: 0.0087 }) === '≈ $0.001–$0.009', 'B9: without `exact` every other paid button keeps its typical figure (additive)', BT.costText({ low: 0.0012, high: 0.0087 }));
}

section('§P "plan, then read": how the pages were chosen, the two costs, the fallback sentence');
{
  const CHOSEN = [
    { path: 'summaries/from-looms-to-memory.md', why: 'the article that names the stored-program idea' },
    { path: 'concepts/punched-card.md', why: 'how the first computers took their program' },
    { path: 'entities/eniac.md', why: 'the computer it is compared with' },
    { path: 'entities/harvard-mark-i.md', why: 'the electromechanical contrast' },
  ];
  const PLAN = { how: 'planner', by: 'relevance', chosen: CHOSEN, cardsShown: { sources: 82, other: 502 }, cardsTotal: 3457, failed: null, dropped: 0, capped: 0,
    model: 'gemini-3.5-flash-lite', usage: { inputTokens: 9200, outputTokens: 310, cachedReadTokens: 0, cacheWriteTokens: 0 },
    priced: { free: false, inPerM: 0.1, outPerM: 0.4, costUsd: 0.0052, at: '2026-12-08T10:00:00.000Z' } };
  const planned = msg({ read: Object.assign({}, M.read, { pages: 12, digests: 3, budgetNotable: true, budgetNotableReason: 'planned-not-sent',
    leftOut: [{ path: 'entities/harvard-mark-i.md' }], leftOutCount: 1, plan: PLAN }) });
  const opts = { message: planned, index: 1, question: 'q', questionNo: 1, pro: false, returnFocusTo: 'ans-read-1' };
  const dm = AM.readDrawerModel({ message: planned, readList: READ.slice(0, 12), sources: R.sources });
  ok(dm.howChosen && dm.howChosen.how === 'planner' && dm.howChosen.rows.length === 4, 'the drawer model carries "how the pages were chosen": the four pages, in the planner\'s order');
  ok(dm.howChosen.rows.map((r) => r.path).join() === CHOSEN.map((c) => c.path).join(), '…in the planner\'s ORDER, not sorted');
  const sTxt = face(RD.readDrawerContent(opts).payload.bodyHtml);
  const pTxt = face(RD.readDrawerContent(Object.assign({}, opts, { pro: true })).payload.bodyHtml);
  for (const [mode, t] of [['Simple', sTxt], ['Pro', pTxt]]) {
    ok(/How the pages were chosen/.test(t), '★ ' + mode + ': a "How the pages were chosen" section');
    ok(/Chose 4 pages from the cards of 3,457 \(82 sources, 502 others shown\) · read 9 whole, 3 in part · 1 chosen page was not sent, no room/.test(t),
      '★ ' + mode + ': the headline counts — chose 4 of 3,457 cards, read 9 whole + 3 in part (= the 12 pages read), 1 chosen page not sent', t.slice(0, 500));
    ok(/the article that names the stored-program idea/.test(t) && /not sent, no room — the electromechanical contrast/.test(t), '★ ' + mode + ': each chosen page with the planner\'s short reason; the unsent one says so');
  }
  ok(dm.readCount === 12, 'the same 12 pages read as the Sources, the read row and the map\'s head (readCount)');
  ok(/data-kit-row-open="rd-pl-0"/.test(RD.readDrawerContent(opts).payload.bodyHtml) && /Chosen by relevance/.test(sTxt), 'a chosen page opens its page (rd-pl-k); the section names how: "Chosen by relevance"');
  ok(AM.readRowModel(planned, READ.slice(0, 12), []).leftOut.planned === true && /1 chosen page was not sent, no room/.test(AM.leftOutLine(AM.readRowModel(planned, READ.slice(0, 12), []))),
    'the read row\'s calm line says "1 chosen page was not sent, no room" (never "a page that matched")');
  // cost in two parts, in BOTH modes
  const cw = AM.costWords({ message: planned, pro: false });
  ok(cw.parts === 'choosing pages $0.0052 · answer $0.0048', '★ the cost line in two parts: "' + cw.parts + '"');
  ok(AM.recordedTotalUsd(planned) === 0.0052 + 0.0048 && cw.figure === '$0.0100', 'the TOTAL is the two recorded prices added ($0.0100)', cw.figure);
  ok(/choosing pages \$0\.0052 · answer \$0\.0048/.test(sTxt) && /choosing pages \$0\.0052 · answer \$0\.0048/.test(pTxt), '★ both parts are on the drawer\'s face in Simple AND Pro');
  ok(!/tokens/.test(sTxt) && /choosing pages: 9,200 tokens in · 310 out/.test(pTxt) && /answer: 12,343 tokens in · 426 out/.test(pTxt), 'Pro adds the tokens per step; Simple has none');
  const bodyP = (pro) => body({ pro, m: planned });
  for (const pro of [false, true]) {
    ok(/\(choosing pages \$0\.0052 · answer \$0\.0048\)/.test(face(bodyP(pro))) && /class="answer-cost-parts" data-never-pro>/.test(bodyP(pro)),
      '★ ' + (pro ? 'Pro' : 'Simple') + ': the answer\'s action row carries the two parts, data-never-pro');
    ok(pageParityFaults({ simpleTabs: { answer: bodyP(false) }, proTabs: { answer: bodyP(true) } }).length === 0, 'parity: every never-hide text Pro shows is on Simple\'s face');
  }
  ok(AP.answerActionsHtml({ index: 0, copy: true, costHtml: '$0.01', costParts: '' }).indexOf('answer-cost-parts') === -1, 'CONTROL: one call → no parts, the bare figure');
  // fallback: the outcome sentence, never Pro-only
  for (const [failed, why] of [['provider', 'the AI call failed'], ['max-tokens', 'the reply was cut off'], ['bad-reply', 'the reply could not be read'], ['empty', 'it chose no page']]) {
    const fb = msg({ read: Object.assign({}, M.read, { plan: { how: 'fallback', by: null, chosen: [], cardsShown: null, cardsTotal: null, failed, priced: failed === 'provider' ? null : PLAN.priced, usage: null } }) });
    const html = AP.planNoticeHtml(fb);
    const sentence = 'Pages were chosen by matching words — choosing pages from the wiki’s cards failed (' + why + ').';
    ok(face(html).includes(sentence) && /data-never-pro/.test(html), '★ fallback (' + failed + '): "' + sentence + '" on the face, data-never-pro');
    ok(face(RD.readDrawerContent({ message: fb, pro: false }).payload.bodyHtml).includes(sentence), '…and in the drawer\'s section, in Simple');
  }
  const noCharge = AM.costWords({ message: msg({ read: Object.assign({}, M.read, { plan: { how: 'fallback', failed: 'provider', chosen: [], priced: null } }) }) });
  ok(noCharge.parts === '' && AM.recordedTotalUsd(msg({ read: Object.assign({}, M.read, { plan: { how: 'fallback', failed: 'provider', chosen: [], priced: null } }) })) === null,
    'a failed step 1 that completed no call was not billed: no first part');
  ok(AP.planNoticeHtml(planned) === '' && AP.planNoticeHtml(M) === '', 'CONTROL: a planned answer and an older answer carry no fallback sentence');
  // other ways the pages came
  const sel = msg({ pinned: { count: 18, full: 15, part: 1, titleOnly: 2, notSent: 0, titleOnlyPaths: [], outside: [] } });
  ok(/18 pages selected on the map — none had to be chosen for you/.test(face(RD.readDrawerContent({ message: sel, pro: false }).payload.bodyHtml)), 'a selection ask: "You chose the pages", the count from its record');
  const small = msg({ read: Object.assign({}, M.read, { pages: 6, plan: { how: 'small-wiki', chosen: [], failed: null, priced: null } }) });
  ok(/small enough to read whole, so no pages had to be chosen · read 6 whole/.test(face(RD.readDrawerContent({ message: small, pro: false }).payload.bodyHtml)), 'a small wiki: says no pages had to be chosen');
  ok(AM.howChosenModel({ message: M }) === null && !/How the pages were chosen/.test(face(RD.readDrawerContent({ message: M, pro: false }).payload.bodyHtml)), 'CONTROL: an answer from before this release has no such section');
  // an unreadable plan record is no plan, never a throw
  ok(AM.planOf(msg({ read: Object.assign({}, M.read, { plan: { how: 'nonsense' } }) })) === null && AM.planOf(msg({ read: Object.assign({}, M.read, { plan: 'x' }) })) === null, 'a malformed plan record is ignored');
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-ask-answer: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
