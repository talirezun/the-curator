#!/usr/bin/env node
/**
 * test-constellation-layers.js — OFFLINE (CN-25 phase 1; T10, T11 pure part).
 * The layers' rules on plain data (shared/constellation/layers.js):
 *
 *   §1  the two views: Research (the default) and Everything, "Custom" when a
 *       switch differs; normalizeLayers drops unknown keys and repairs values
 *   §2  T10 ONE MASK: for every layer and both views, toggling a layer changes
 *       ONLY that layer's bits; the ALWAYS bits (quoted, selection, title only,
 *       new page) are in every mask (Research never clears the quoted bit)
 *   §3  the most-linked rule reads linksIn (never neighbours), per domain
 *   §4  Added recently from `created:` only: this week / this month windows,
 *       a date ahead of today or a malformed one is never marked
 *   §5  T11 the legend: every DRAWN mark has its line, nothing undrawn has one
 *   §6  per-zoom defaults: the four zooms, the title budget, the count line
 *   §7  the words: the panel, the head line's view, the domain counts
 *   (the Layers panel's own suite is test-constellation-layers-panel.js,
 *   package K's from Amendment 7 on)
 */
import * as L from '../src/public/next/shared/constellation/layers.js';
import * as W from '../src/public/next/shared/constellation/model.js';

let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); }
}

console.log('§1 the two views');
{
  ok(L.viewOf(L.RESEARCH) === 'research' && L.viewOf(L.EVERYTHING) === 'everything', 'Research and Everything are recognised');
  ok(L.viewOf({}) === 'research' && L.viewOf(null) === 'research', 'nothing remembered: the Research view (the default)');
  ok(L.viewOf({ ...L.RESEARCH, types: true }) === 'custom', 'one switch differs: Custom');
  const n = L.normalizeLayers({ on: { titles: 'yes', links: 'some', recent: 'year', bogus: 1, orphans: true } });
  ok(n.titles === true && n.links === 'answer' && n.recent === 'off' && n.orphans === true && !('bogus' in n), 'wrong values take Research\'s, unknown keys are dropped', n);
  ok(JSON.stringify(Object.keys(L.layersState(L.EVERYTHING))) === '["on"]', 'the stored shape is { on: { … } } (the view is derived, never stored)');
  ok(L.RESEARCH.read === true && L.RESEARCH.links === 'answer' && L.RESEARCH.earlier === false && L.RESEARCH.types === false, 'Research: the answer, its links, read pages; no extra marks');
}

console.log('§2 T10 one mask, each toggle its own bits');
{
  for (const name of L.ALWAYS) ok(L.hasBit(L.maskOf(L.RESEARCH), name) && L.hasBit(L.maskOf(L.EVERYTHING), name) && L.hasBit(L.maskOf({ titles: false, read: false }), name), '★ "' + name + '" is drawn in every view (never-hide)');
  ok(['quoted', 'selected', 'titleOnly', 'newPage'].every((k) => L.ALWAYS.includes(k)), 'the ALWAYS list holds the quoted pages, the selection, title-only and the new page');
  const toggled = (on, k) => {
    const x = L.normalizeLayers(on);
    if (k === 'links') return { ...x, links: x.links === 'all' ? 'answer' : 'all' };
    if (k === 'recent') return { ...x, recent: x.recent === 'off' ? 'week' : 'off' };
    return { ...x, [k]: !x[k] };
  };
  let isolated = 0; const bad = [];
  for (const base of [L.RESEARCH, L.EVERYTHING]) {
    for (const k of L.ALL_KEYS) {
      const a = L.maskOf(base); const b = L.maskOf(toggled(base, k));
      const diff = Object.keys(L.BIT).filter((nm) => L.hasBit(a, nm) !== L.hasBit(b, nm));
      if (diff.every((d) => L.LAYER_BITS[k].includes(d))) isolated++; else bad.push({ k, diff });
    }
  }
  ok(isolated === L.ALL_KEYS.length * 2, '★ T10: every toggle in both views, the four page types included, changes only its own bits (' + isolated + '/' + L.ALL_KEYS.length * 2 + ')', bad);
  ok(L.maskOf({ ...L.RESEARCH, recent: 'month' }) !== L.maskOf({ ...L.RESEARCH, recent: 'week' }) && L.hasBit(L.maskOf({ ...L.RESEARCH, recent: 'month' }), 'recentMonth'), 'this week and this month are two bits');
  ok(L.hasBit(5, 'quoted') && L.hasBit(5, 'read') && !L.hasBit(5, 'selected'), 'hasBit reads a float bit field exactly');
  ok(L.kindCode('entity') === 0 && L.kindCode('concept') === 1 && L.kindCode('summary') === 2 && L.kindCode('x') === 3, 'the kind (shape) code');
}

console.log('§3 most linked');
{
  // domain 0: 200 pages, linksIn = index (0..199); domain 1: 10 pages, linksIn 0,1,2 (below the minimum)
  const N = 210; const dom = new Uint16Array(N); const li = new Int32Array(N);
  for (let g = 0; g < 200; g++) { dom[g] = 0; li[g] = g; }
  for (let g = 200; g < 210; g++) { dom[g] = 1; li[g] = (g - 200) % 3; }
  const s = L.mostLinkedSet(li, dom, N);
  ok(s.size === 2 && s.has(199) && s.has(198), 'the top 1% of a domain by linksIn (200 pages → 2)', [...s]);
  ok(![...s].some((g) => g >= 200), 'never a page with fewer than ' + L.MOST_LINKED.min + ' pages linking to it');
  const big = new Int32Array(5000).fill(50); const dbig = new Uint16Array(5000);
  ok(L.mostLinkedSet(big, dbig, 5000).size === L.MOST_LINKED.cap, 'at most ' + L.MOST_LINKED.cap + ' per domain');
}

console.log('§4 Added recently: from created: only');
{
  ok(L.recentOf('2026-12-06', '2026-12-06') === 'week' && L.recentOf('2026-11-30', '2026-12-06') === 'week' && L.recentOf('2026-11-29', '2026-12-06') === 'month', 'this week = the last 7 days, today included; the 8th day back is this month');
  ok(L.recentOf('2026-11-07', '2026-12-06') === 'month' && L.recentOf('2026-11-06', '2026-12-06') === null, 'this month = the last 30 days');
  ok(L.recentOf('2026-12-07', '2026-12-06') === null, 'a date ahead of today is not marked');
  ok(L.recentOf('2026-02-31', '2026-03-01') === null && L.recentOf('yesterday', '2026-12-06') === null && L.recentOf(null, '2026-12-06') === null, 'a malformed date is not marked');
  ok(L.daysBetween('2026-12-31', '2027-01-01') === 1 && L.daysBetween('2026-03-28', '2026-03-30') === 2, 'whole calendar days (across a year, across a clock change)');
  ok(/^\d{4}-\d{2}-\d{2}$/.test(L.todayOf(new Date(2026, 11, 6))) && L.todayOf(new Date(2026, 11, 6)) === '2026-12-06', 'today in the computer\'s own calendar');
}

console.log('§5 T11 the legend');
{
  const drawn = { selected: true, titleOnly: true, types: true, mostLinked: true, orphans: true, recentWeek: true, counts: true, allLinks: true, earlier: true };
  const e = L.legendEntries(drawn);
  ok(L.legendFaults(drawn, e).length === 0 && e.length === Object.keys(drawn).length, '★ every drawn mark has its line (' + e.length + ')');
  ok(L.legendFaults(drawn, e.filter((x) => x.key !== 'orphans')).join() === 'orphans', '★ the guard catches a drawn mark without its line');
  ok(L.legendEntries({}).length === 0 && L.legendEntries({ recentWeek: true }).map((x) => x.text).join() === W.LAYER_LEGEND.recentWeek, 'nothing undrawn has a line; the words are model.js\'s');
  // A1 (integration): at 1440×800 beside Ask's column the full words did not fit; the date's source is the ⓘ's, and a
  // line that does not fit says its entries' short words (stage.js drawLegend, e2e k7)
  ok(W.LAYER_LEGEND.recentWeek === 'added this week' && W.LAYER_LEGEND.recentMonth === 'added this month' && W.LAYER_TIPS.recent.includes('“created” date'), 'Added recently\'s legend entry is its glyph (the ✓ ring) and two words; where the date comes from is its ⓘ');
  const all = L.legendEntries(Object.fromEntries(L.LEGEND_KEYS.map((k) => [k, true])));
  ok(all.filter((e) => e.short).every((e) => e.short.length < e.text.length) && ['selected', 'titleOnly', 'newPage', 'earlier', 'mostLinked', 'orphans', 'counts'].every((k) => all.find((e) => e.key === k).short), 'the marks that can be said in fewer words carry a SHORTER short form', all);
  ok(L.legendEntries({ faint: 'full colour = concepts · other pages faint' })[0].short === undefined, 'the filter entry (stateWords) has no short form: it is already the state in words');
}

console.log('§6 per-zoom defaults');
{
  ok(L.zoomLevelOf('brain', 0) === 'brain' && L.zoomLevelOf('domain', 0.3) === 'domain' && L.zoomLevelOf('domain', 1) === 'neighbourhood' && L.zoomLevelOf('page', 1) === 'page', 'the four zooms');
  ok(L.titleBudgetFor(40, L.RESEARCH) === 40 && L.titleBudgetFor(40, L.EVERYTHING) === 56 && L.titleBudgetFor(40, { ...L.RESEARCH, titles: false }) === 0, 'Everything puts more titles on a screen; Titles off: none by zoom');
  ok(L.countsShown(L.RESEARCH, 'brain') && !L.countsShown(L.RESEARCH, 'domain') && L.countsShown({ ...L.RESEARCH, recent: 'week' }, 'domain') && !L.countsShown({ ...L.RESEARCH, domains: false }, 'brain'), 'domain counts at the wide view, or with Added recently on');
}

console.log('§7 the words');
{
  // RETIRED (integration, A6): "a non-default view is said in the head line" (W.viewSaid), "Added recently says how many pages
  // have no date (l3)" (W.recentNote) and "the word \"preset\" is never on screen" (W.LAYERS) — the CN-25 words, unused since
  // Amendment 7: the head says stateWords().head (§3), the undated line is the panel foot's (undatedLine), and the words are LAYER_PANEL's
  ok(['LAYERS', 'viewSaid', 'inView', 'recentNote', 'recentCount'].every((k) => !(k in W)) && L.ALL_KEYS.every((k) => !('line' in W.LAYER_WORDS[k])), 'the CN-25 panel\'s words are gone (nothing on screen says them)');
  ok(!/preset/i.test(JSON.stringify([W.LAYER_PANEL, W.LAYER_STATE.research, W.LAYER_STATE.everything, W.LAYER_STATE.custom])), 'the word "preset" is never on screen');
  ok(W.domainCounts({ pages: 900, recent: 'week', added: 6 }) === '900 pages · ✓ 6 added this week' && W.domainCounts({ pages: 500, recent: 'week', added: 0 }) === '500 pages · none added this week', 'the counts under a domain name (l2, l3)');
  ok(W.undatedLine(212) === '212 pages have no date and are not marked', 'Added recently says how many pages have no date (the panel foot)');
  ok(L.ALL_KEYS.every((k) => W.LAYER_WORDS[k] && W.LAYER_WORDS[k].name && typeof W.LAYER_WORDS[k].phrase === 'string' && W.LAYER_WORDS[k].source === W.LAYER_TIPS[k]), 'every layer row has a name, its phrase (or none) and its ⓘ sentence (MAP-7, MAP-9)');
}

console.log('§8 Amendment 7: the page-type keys (optional, absent = on)');
{
  const old9 = { titles: true, links: 'answer', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off' };
  const n = L.normalizeLayers({ on: old9 });
  ok(L.TYPE_KEYS.every((k) => n[k] === true), 'an old-shape state (nine keys) reads every type as on', n);
  ok(L.viewOf(old9) === 'research' && L.viewOf({ ...L.EVERYTHING, summaries: undefined }) === 'everything', 'an old-shape state keeps its view');
  for (const k of L.TYPE_KEYS) ok(L.viewOf({ ...L.RESEARCH, [k]: false }) === 'custom' && L.viewOf({ ...L.EVERYTHING, [k]: false }) === 'custom', 'viewOf: "' + k + '" off is Custom (from Research and from Everything)');
  ok(L.TYPE_KEYS.every((k) => L.RESEARCH[k] === true && L.EVERYTHING[k] === true), 'Research and Everything both set every type on');
  ok(L.normalizeLayers({ on: { ...old9, concepts: 'no', entities: false } }).concepts === true && L.normalizeLayers({ on: { ...old9, entities: false } }).entities === false, 'a mistyped type key reads as on; false stays false');
  ok(JSON.stringify(Object.keys(L.layersState(L.RESEARCH).on)) === JSON.stringify(['titles', 'read', 'earlier', 'domains', 'types', 'mostLinked', 'orphans', 'links', 'recent', 'summaries', 'entities', 'concepts', 'others']), 'the stored `on` holds the nine keys and the four types (`types` stays the Shapes row on disk)');
  ok(L.RESEARCH.types === false && L.onlyType(L.RESEARCH, 'concept').types === false, 'MAP-3: Shapes never switches itself on (not by Research, not by "Only")');
}

console.log('§9 Amendment 7: the kind bits, "Only", one uniform');
{
  ok(L.BIT.kindOff0 === 12 && L.BIT.kindOff1 === 13 && L.BIT.kindOff2 === 14 && L.BIT.kindOff3 === 15 && L.BIT.focused === 16, 'kindOff0..3 are bits 12–15, focused is 16 (§2.2)');
  ok(Math.max(...Object.values(L.BIT)) < 24, 'every bit stays below 2^24 (a float attribute holds it exactly)');
  for (const [t, kind] of Object.entries(L.KIND_OF_TYPE)) {
    const m = L.maskOf({ ...L.RESEARCH, [t]: false });
    ok(L.hasBit(m, 'kindOff' + L.kindCode(kind)) && !L.hasBit(L.maskOf(L.RESEARCH), 'kindOff' + L.kindCode(kind)), 'maskOf: "' + t + '" off sets kindOff' + L.kindCode(kind) + ' (its kind code), on clears it');
  }
  for (const kind of ['summary', 'entity', 'concept', 'other']) {
    const o = L.onlyType(L.EVERYTHING, kind);
    const t = L.TYPE_OF_KIND[kind];
    ok(L.TYPE_KEYS.every((k) => o[k] === (k === t)) && L.LAYER_KEYS.every((k) => o[k] === L.EVERYTHING[k]), '"Only" ' + kind + ': that type on, the other three off (others included), every other layer unchanged');
    // a toggle and Only change the ONE mask uniform: the mask is all that differs
    const diff = Object.keys(L.BIT).filter((nm) => L.hasBit(L.maskOf(L.EVERYTHING), nm) !== L.hasBit(L.maskOf(o), nm));
    ok(diff.every((nm) => /^kindOff\d$/.test(nm)) && diff.length === 3, '"Only" ' + kind + ' changes only kind bits of the mask (' + diff.join(',') + ')');
  }
  ok(L.onlyType(L.RESEARCH, 'concepts').concepts === true && L.onlyType(L.RESEARCH, 'concepts').entities === false, '"Only" takes a type key or a kind');
}

console.log('§10 Amendment 7: never-hide — PINNED, not ALWAYS; the faint rule');
{
  const allOff = L.maskOf({ ...L.RESEARCH, summaries: false, entities: false, concepts: false, others: false });
  const onlyC = L.maskOf(L.onlyType(L.RESEARCH, 'concept'));
  ok(!L.PINNED.includes('muchLinked') && L.ALWAYS.includes('muchLinked'), 'PINNED is its own set: ALWAYS holds muchLinked, PINNED does not');
  // ★ mutation PINNED → ALWAYS: a much-linked entity would stay full strength under "Concepts only"
  ok(L.isFaint(L.bit('muchLinked'), 'entity', 0, onlyC) === true, '★ a much-linked page of a faint type IS faint (PINNED → ALWAYS must be red)');
  ok(L.isFaint(L.bit('mostLinked') + L.bit('read') + L.bit('earlier') + L.bit('orphan') + L.bit('recentWeek'), 'summary', 0, onlyC) === true, 'a layer mark does not pin a page (read, earlier, most linked, orphan, recent)');
  for (const k of ['quoted', 'selected', 'titleOnly', 'newPage', 'focused']) ok(L.PINNED.includes(k) && L.isFaint(L.bit(k), 'entity', 0, allOff) === false, '★ ' + k + ' stays full strength with every type off');
  ok(L.isFaint(L.bit('focused'), 'summary', 0, onlyC) === false && L.isFaint(0, 'summary', 0, onlyC) === true, '★ the focused bit pins the page whose card is open (the focused bit dropped must be red)');
  ok(L.isFaint(0, 'entity', 1, allOff) === false && L.isFaint(0, 'entity', 0.5, onlyC) === false, '★ lit > 0 (the answer\'s shape: via pages, Connect\'s steps) pins (lit ignored must be red)');
  ok(L.isFaint(0, 'concept', 0, onlyC) === false && L.isFaint(0, 1, 0, onlyC) === false, 'a bright type is never faint (kind as a name or a code)');
  ok(L.isFaint(0, 'other', 0, L.maskOf({ ...L.RESEARCH, others: false })) === true && L.isFaint(0, 'other', 0, L.maskOf(L.RESEARCH)) === false, 'other pages follow the Other pages switch');
  // DUMB CROSS-CHECK: the shader's float arithmetic (floor / mod) over random flags and masks
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const bitOf = (v, b) => Math.floor(v / b) % 2;
  const shader = (flags, kind, litBit, mask) => {
    const koff = bitOf(mask, kind < 0.5 ? 4096 : kind < 1.5 ? 8192 : kind < 2.5 ? 16384 : 32768);
    let pin = 0; for (const b of [1, 2, 256, 512, 65536]) pin = Math.max(pin, bitOf(flags, b));
    pin = Math.max(pin, litBit);
    return koff > 0.5 && pin < 0.5;
  };
  let agree = 0; const bad = [];
  for (let i = 0; i < 5000; i++) {
    const flags = Math.floor(rnd() * 2 ** 18); const kind = Math.floor(rnd() * 4); const lit = rnd() < 0.2 ? 1 : 0;
    const on = { ...L.RESEARCH }; for (const k of L.TYPE_KEYS) on[k] = rnd() < 0.5;
    const m = L.maskOf(on);
    const flagsNoLit = flags - (L.hasBit(flags, 'answerLit') ? L.bit('answerLit') : 0);
    if (L.isFaint(flagsNoLit, kind, lit, m) === shader(flagsNoLit, kind, lit, m)) agree++; else bad.push({ flags, kind, lit, m });
  }
  ok(agree === 5000, '★ isFaint agrees with the shader\'s floor/mod arithmetic on 5,000 random pages (' + agree + ')', bad.slice(0, 3));
}

console.log('§11 Amendment 7: the state words (ONE source)');
{
  const S = (on, o) => L.stateWords(on, o);
  ok(S(L.RESEARCH).button === 'Layers · Research' && S(L.RESEARCH).head === '' && S(L.EVERYTHING).button === 'Layers · Everything', 'Research and Everything name themselves; the head says nothing at Research');
  const c = S(L.onlyType(L.RESEARCH, 'concept'));
  ok(c.key === 'only' && c.label === 'Concepts only' && c.button === 'Layers · Concepts only' && c.head === 'Concepts only' && c.tabLine === 'Concepts only: the other types are faint.' && c.legend === 'full colour = concepts · other pages faint', 'm4: "Concepts only" on the button, the head, the tab line and the legend', c);
  ok(S({ ...L.onlyType(L.RESEARCH, 'concept'), orphans: true }).key === 'only', '"Only" names the state whatever the other layers');
  const all = S({ ...L.RESEARCH, summaries: false, entities: false, concepts: false, others: false });
  ok(all.key === 'custom' && all.allFaint && all.tabLine === 'All page types are faint.' && all.button === 'Layers · Custom', 'every type off is allowed: "All page types are faint" (owner)', all);
  ok(S({ ...L.RESEARCH, entities: false }).key === 'custom' && S({ ...L.RESEARCH, orphans: true }).key === 'custom' && S({ ...L.RESEARCH, orphans: true }).legend === null, 'two types bright is Custom; Custom with every type bright has no filter entry');
  ok(S({ ...L.RESEARCH, others: false }).key === 'research' && S({ ...L.RESEARCH, others: false }, { hasOthers: true }).key === 'custom', '`others` counts only when the brain has other pages');
  ok(S(L.onlyType(L.RESEARCH, 'other'), { hasOthers: true }).label === 'Other pages only', '"Other pages only"');
  ok(!('layersOnCount' in L) && !('layersOn' in W), '"Layers · 1 on" retired: no count on the button (MAP-14)');
}

console.log('§12 Amendment 7: the legend\'s quoted entry, the domain label');
{
  const q = W.legend({ view: 'answer', quoted: 1 }).find((e) => e.key === 'quoted');
  ok(/always shown/.test(q.text) && /always shown/.test(q.short) && /same numbers as Cited pages/.test(q.text), '★ the quoted entry says "always shown" in full AND in its narrow-stage short form (the short "quoted" must be red)', q);
  ok(W.domainCounts({ pages: 240, bright: { count: 61, kind: 'concept' } }) === '61 concepts of 240 pages', 'm4: "61 concepts of 240 pages"');
  ok(W.domainCounts({ pages: 240, bright: { count: 1, kind: 'entity' } }) === '1 entity of 240 pages' && W.domainCounts({ pages: 240, bright: { count: 0 } }) === 'none of 240 pages in full colour' && W.domainCounts({ pages: 240, bright: { count: 179 } }) === '179 of 240 pages in full colour', 'one type, a mix, none bright');
  ok(W.domainCounts({ pages: 240, bright: { count: 61, kind: 'concept' }, recent: 'week', added: 6 }) === '61 concepts of 240 pages · ✓ 6 added this week' && W.domainCounts({ pages: 900, recent: 'week', added: 6 }) === '900 pages · ✓ 6 added this week', 'the filter and Added recently together; no filter: as before');
  ok(L.countsShown(L.onlyType(L.RESEARCH, 'concept'), 'answer') && !L.countsShown(L.RESEARCH, 'answer') && !L.countsShown({ ...L.onlyType(L.RESEARCH, 'concept'), domains: false }, 'answer'), 'a type filter puts its count under the domain name in every view (with Domains on)');
  ok(L.LEGEND_LINE2.includes('faint') && L.LEGEND_LINE2.includes('types') && !L.LEGEND_LINE2.includes('earlier') && !L.LEGEND_LINE2.includes('selected'), 'line 2 holds the type and map layers; line 1 the answer and its layers');
  ok(L.legendEntries({ faint: 'full colour = concepts · other pages faint' })[0].text === 'full colour = concepts · other pages faint', 'the faint entry says the stateWords legend');
  ok(W.screenWordFaults(W.allScreenWords().join(' \n ')).length === 0, 'no MAP word says Constellation, Flat, hub or dimmed', W.screenWordFaults(W.allScreenWords().join(' \n ')));
  ok(W.layersFoot('Early Computing') === 'Counts for Early Computing · remembered here' && W.layersFoot(null) === 'Counts for your whole brain · remembered here' && W.undatedLine(12) === '12 pages have no date and are not marked' && W.chipLabel(42) === 'Select the 42 pages', 'the foot, the undated line, the chip (m2, m6)');
}

console.log('§13 Amendment 7 MAP-6: scope counts (and their cost at 20,000 pages)');
{
  // a world: 3 domains; kinds by g % 4; a few marks
  const N = 20000; const dom = new Uint16Array(N); const kc = new Uint8Array(N);
  for (let g = 0; g < N; g++) { dom[g] = g < 9000 ? 0 : g < 15000 ? 1 : 2; kc[g] = g % 4; }
  const sets = { read: [1, 2, 3, 9001, 9002], earlier: [5, 6], mostLinked: new Set([10, 11, 12, 15003]), orphans: new Set([4, 8, 9004, 15000]), recentWeek: new Set([16000, 16001]), recentMonth: null };
  const mask = L.maskOf(L.onlyType(L.RESEARCH, 'concept'));
  const flags = new Float32Array(N); flags[2] = L.bit('selected');
  const faint = (g) => L.isFaint(flags[g], kc[g], 0, mask);
  const c = L.scopeCounts({ N, dom, kindCode: kc, scope: 0, faint, sets });
  // the dumb count
  const dumb = (gs) => (gs == null ? null : [...gs].filter((g) => dom[g] === 0 && !(kc[g] !== 1 && !(g === 2))).length);
  ok(c.read === dumb(sets.read) && c.earlier === dumb(sets.earlier) && c.mostLinked === dumb(sets.mostLinked) && c.orphans === dumb(sets.orphans) && c.recentWeek === 0 && c.recentMonth === null, '★ a selecting count = in scope AND not faint (a dumb cross-check), null where not known', { c, read: dumb(sets.read) });
  ok(c.read === 2, 'the selected (pinned) entity counts, the faint ones do not (read 1, 2, 3 in scope: 1 concept + 1 selected)', c.read);
  ok(c.types.entity === 2250 && c.types.concept === 2250 && c.types.summary === 2250 && c.types.other === 2250, 'type counts include faint pages, over the scope only', c.types);
  const whole = L.scopeCounts({ N, dom, kindCode: kc, scope: null, faint: () => false, sets });
  ok(whole.types.entity + whole.types.concept + whole.types.summary + whole.types.other === N && whole.read === 5, 'the whole brain: every page');
  for (const key of ['read', 'earlier', 'mostLinked', 'orphans', 'recentWeek']) {
    const picked = L.scopePages(sets[key], { N, dom, scope: 0, faint });
    ok(picked.length === c[key], '★ the "' + key + '" chip selects exactly its count (' + picked.length + ')');
  }
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) L.scopeCounts({ N, dom, kindCode: kc, scope: 1, faint, sets: { ...sets, mostLinked: new Set(Array.from({ length: 500 }, (_, k) => k * 37)) } });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 20;
  console.log('    measured: scopeCounts over 20,000 pages = ' + ms.toFixed(2) + ' ms per breadcrumb change / panel draw (never per frame)');
  ok(ms < 30, 'scope counts at 20,000 pages stay well under a frame budget per breadcrumb change (' + ms.toFixed(2) + ' ms)');
}

// ── Fix round B (B3): "faint" means ONE thing — a page type switched off ──
{
  console.log('\nB3 · "faint" is only ever a page type switched off');
  const EX = await import('../src/public/next/shared/explainers.js');
  const legendAll = W.legend({ view: 'answer', quoted: true, unlinked: true, read: true, via: true, faintRing: true, limited: { shown: 3, total: 9 } });
  const words = [
    ...W.allScreenWords(), ...Object.values(W.LAYER_LEGEND), ...Object.values(W.LAYER_LEGEND_SHORT), W.CHIPS.info,
    ...legendAll.flatMap((e) => [e.text, e.short]).filter(Boolean),
    ...Object.entries(EX.EXPLAINERS).filter(([k]) => /^map\./.test(k)).flatMap(([, e]) => [e.label, e.title, e.lead, ...(Array.isArray(e.body) ? e.body : [])]).filter((x) => typeof x === 'string'),
  ];
  const aboutTypes = /page types?|\btypes\b|concepts|entities|summaries|other pages|every page type/i;
  const strays = words.filter((t) => /faint/i.test(t) && !aboutTypes.test(t));
  ok(words.length > 200 && strays.length === 0, '★ B3: every "faint" on the map\'s words is about page types switched off (' + words.filter((t) => /faint/i.test(t)).length + ' uses checked)', JSON.stringify(strays));
  ok(/^half-lit = /.test(W.LAYER_LEGEND.earlier) && /^half-lit = /.test(W.LAYER_LEGEND_SHORT.earlier), '★ B3: an earlier answer\'s pages are "half-lit" in the legend (its own word)', W.LAYER_LEGEND.earlier);
}

console.log('\n' + '─'.repeat(60) + '\nPassed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
