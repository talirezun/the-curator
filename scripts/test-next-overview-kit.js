#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════════
 *  test-next-overview-kit.js — ONE overview card, rendered by TWO views.
 * ════════════════════════════════════════════════════════════════════════════
 *
 * OFFLINE. No network, no API key, no LLM, no filesystem outside this repo.
 *
 * ── WHAT THIS SUITE EXISTS TO STOP ─────────────────────────────────────────
 *
 * The maintainer's brief was one question about two screenshots: the domain
 * page drew its readings as a grid of stat cards under an `OVERVIEW` eyebrow
 * with an ⓘ; the Project-context page drew the same idea as a three-cell mono
 * strip with a lone ⓘ pushed to the right. *"How are these the same?"* They
 * are one component now. Six ways that could quietly stop being true:
 *
 *   1. ONE OF THE TWO VIEWS GROWING ITS OWN MARKUP AGAIN. §1 renders BOTH
 *      views' real inputs through the shipped function and requires the
 *      element shape — head, eyebrow, ⓘ, `.cur-group`, grid, card, value — to
 *      be the SAME on both. The two adopters may differ in exactly three ways
 *      (the Domains alias tokens, the optional second line, and a per-host
 *      track floor), and §1c enumerates that difference rather than allowing
 *      any difference.
 *   2. THE ALIAS LEAKING. The `dm-` tokens exist so four shipped suites, this
 *      view's own listeners and its column-patch walk keep addressing the
 *      same elements. They are the DOMAINS page's, and §2 fails if one
 *      reaches the Context view's output — that is how a "shared" component
 *      becomes one view's component with a second caller.
 *   3. A FILTER HIGHLIGHT APPEARING WHERE THERE IS NO FILTER. `aria-pressed`
 *      on the Context cards would tell a screen-reader user that a reading is
 *      a toggle they have not pressed. §3 requires the selected state on the
 *      Domains facet cards and NOWHERE else, and requires the ⓘ to say in
 *      words that these are readings rather than a filter.
 *   4. A CALLER-SUPPLIED STRING REACHING THE PAGE UNESCAPED. Every label,
 *      value, sub-line, accessible name, facet key and jump key comes from
 *      the store or from a user-named domain. §4 drives the XSS corpus
 *      through all of them. `markHtml` and `infoText`+`infoHtml` are the two
 *      NAMED trusted fields and the suite pins that they are the only two —
 *      including `toneClass`, which is a class NAME and is filtered to the
 *      class alphabet rather than escaped.
 *   5. A READING PRINTED AS A PERCENTAGE OR A RATIO. Both screens answer
 *      "where does this stand", and a `4/6` or an `83%` on either one implies
 *      a target neither app surface claims. §5 fails on one in either view's
 *      real output.
 *   6. THE CARD LOSING ITS STYLESHEET. Every class the component emits must
 *      resolve a rule, the press must keep its reduced-motion escape, and the
 *      `[hidden]` counter-rule must survive — `[hidden]` loses to an author
 *      `display:` at any specificity, which is how v3.62.0 shipped a warning
 *      chip that painted anyway. §6 reads shared/overview.css for all three.
 *
 * ── EXECUTED, NOT SCANNED ──────────────────────────────────────────────────
 * §1–§5 run the REAL `renderOverview`, and the two views' REAL card builders
 * (`renderStatCards` from views/domains.js, `renderLayerStrip` from
 * views/memory.js) lifted by brace-matching and executed with `new Function`
 * — the technique the sibling view suites use. A source regex proving a line
 * exists proves nothing about what it does.
 *
 * ── WHAT IS DELIBERATELY NOT HERE ──────────────────────────────────────────
 *  · Either view's own behaviour around the card — the facet write path, the
 *    fold that a jump opens, the column patch. scripts/test-next-domain-
 *    sections.js, -pages.js and test-next-memory-view.js own those, and each
 *    now runs the REAL component rather than a stub.
 *  · Rendering, layout and contrast. Nothing in Node measures a pixel; the
 *    browser pass (both themes, 1370 and 568, zero console errors) is
 *    recorded in the release row, not here.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { renderOverview } from '../src/public/next/shared/overview.js';
import { docsLinkHtml } from '../src/public/next/shared/docs-links.js';
import { freshnessTier } from '../src/public/next/shared/age.js';
// The REAL budget, from the module that owns it — a literal typed here
// would be this suite asserting against its own copy.
import { FOUNDATIONS_BUDGET_BYTES } from '../src/public/next/shared/foundations-init.js';
import * as FSRC from '../src/public/next/shared/foundations-sources.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const NEXT = path.join(ROOT, 'src/public/next');
const KIT_JS = readFileSync(path.join(NEXT, 'shared/overview.js'), 'utf8');
const KIT_CSS = readFileSync(path.join(NEXT, 'shared/overview.css'), 'utf8');
const BLOCK_JS = readFileSync(path.join(NEXT, 'shared/block.js'), 'utf8');
const DOMAINS_JS = readFileSync(path.join(NEXT, 'views/domains.js'), 'utf8');
const MEMORY_JS = readFileSync(path.join(NEXT, 'views/memory.js'), 'utf8');
const INDEX_HTML = readFileSync(path.join(NEXT, 'index.html'), 'utf8');

let passed = 0;
let failed = 0;
function ok(cond, msg, detail) {
  if (cond) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + msg); return true; }
  failed++;
  console.log('  \x1b[31m✗\x1b[0m ' + msg + (detail === undefined ? '' : ' — ' + String(detail).slice(0, 400)));
  return false;
}
function eq(msg, got, want) {
  return ok(got === want, msg, 'got ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want));
}
function section(t) { console.log('\n\x1b[1m' + t + '\x1b[0m'); }

/** Brace-match a top-level `function name(` out of a module's source. */
function extractFunction(src, name, file) {
  const at = src.indexOf('function ' + name + '(');
  if (at === -1) throw new Error('no function ' + name + ' in ' + file);
  let i = src.indexOf('{', at);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(at, i + 1); }
  }
  throw new Error('unbalanced ' + name + ' in ' + file);
}

const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

// ── A MINIMAL DOM READER ───────────────────────────────────────────────────
// Enough to ask "which elements, with which classes, in which order" without
// a dependency. Attributes are read off the raw tag text, so nothing is
// normalised away — an unescaped quote stays visible.
function tags(html) {
  const out = [];
  const re = /<(\w+)\b([^>]*)>/g;
  let m;
  while ((m = re.exec(html))) {
    const attrs = {};
    const are = /([\w:-]+)(?:="([^"]*)")?/g;
    let a;
    while ((a = are.exec(m[2]))) attrs[a[1]] = a[2] === undefined ? '' : a[2];
    out.push({ tag: m[1].toUpperCase(), attrs, classes: (attrs.class || '').split(/\s+/).filter(Boolean) });
  }
  return out;
}
const withClass = (html, c) => tags(html).filter((t) => t.classes.includes(c));
const shape = (html) => tags(html)
  .filter((t) => t.classes.some((c) => c.startsWith('cur-')))
  .map((t) => t.tag + '.' + t.classes.filter((c) => c.startsWith('cur-')).join('.'))
  .join(' > ');

// ═════════════════════════════════════════════════════════════════════════
// THE TWO VIEWS' REAL CARD BUILDERS
// ═════════════════════════════════════════════════════════════════════════
//
// Lifted and executed rather than re-described. The point of this file is
// that two screens go through one component; a fixture typed here would prove
// that a fixture does.

// PHASE 3 (the Domain page, 2026-11-28): the Domains adopter is the Domain
// page's Pro figure strip — the REAL `domainTiles` (views/domain/model.js)
// through the REAL header (views/domain/page.js renderDomainHeader), cut out
// of the header exactly as the browser draws it. The old stat cards
// (`renderStatCards`, the dm- alias, the facet toggles and jump tiles) are
// gone: scripts/test-helpers/domain-gone.js.
// "YOUR BRAIN" (2026-12-02, P7-5): the Domain page's Pro figure strip LEFT —
// a tabbed page has no page-level glance; Pro adds the pages' size to the
// Pages picture instead (scripts/test-your-brain-domain.js). The first
// adopter here is now the Sync page's Pro strip: the REAL `syncTiles`
// (views/sync/model.js) through the REAL header (views/sync/page.js
// syncHeader), cut out exactly as the browser draws it. Retired by name:
// "the grid holds six figures on a domain", "Domains: …its panel body IS the
// domains.overview explainer" and the Domains ⓘ anatomy (the strip's ⓘ left
// with it; the ⓘ-in-the-head anatomy is the kit's own, §4 and §6).
const SMODEL = await import('../src/public/next/views/sync/model.js');
const SPAGE = await import('../src/public/next/views/sync/page.js');
function domainsOverview() {
  const head = SPAGE.syncHeader({ pro: true, connected: true, sentence: 'x.', tab: 'pending',
    tiles: SMODEL.syncTiles({ status: { ahead: 2, changedFiles: 3, lastSync: '2026-09-17T10:00:00Z' }, remote: { behind: 1, checkedAt: '2026-09-17T10:00:00Z' }, domains: ['alpha', 'beta'] }, Date.parse('2026-09-18T10:00:00Z')) });
  const i = head.indexOf('<section class="cur-ov"');
  const j = head.indexOf('</section>', i);
  return i < 0 ? '' : head.slice(i, j + '</section>'.length);
}

const XP = await import('../src/public/next/shared/explainer.js');
const { retire } = await import('./test-helpers/domain-gone.js');

// PHASE 2 (Projects, 2026-11-27): the Context page's strip (`renderLayerStrip`,
// six step doors with an ⓘ) is gone with the numbered steps. The second
// adopter of the overview card is the Projects page's Pro tile strip: the
// REAL `projectTiles` (views/projects/model.js) through the REAL
// `renderOverview`, exactly as views/memory.js `prjTiles` composes it.
const PM = await import('../src/public/next/views/projects/model.js');
function contextOverview(over) {
  const o = over || {};
  return renderOverview({ id: 'prj-ov', eyebrow: 'Overview', cards: PM.projectTiles({
    lastSave: { age: '12 min ago', who: o.who || 'Claude Code', computer: o.computer || 'this Mac' },
    agents: { count: 3, needYou: 1 }, saves7: 78,
    documents: { count: 2, readFirst: 1 }, knowledge: { pages: 767, domains: 1 },
    kit: { tokens: 25900, share: '2.6% of 1M' },
  }) });
}

// ═════════════════════════════════════════════════════════════════════════
section('§1 — ONE SHAPE. Both views render the SAME elements.');
// ═════════════════════════════════════════════════════════════════════════
const DOM = domainsOverview();
const CTX = contextOverview();
{
  ok(DOM.length > 200 && CTX.length > 200, 'CONTROL — both views produced a card',
    DOM.length + '/' + CTX.length);

  // THE SHAPE, elementwise, taken over the kit's own classes only — so the
  // Domains aliases and the host section classes cannot make two identical
  // structures look different.
  const shapeOf = (html) => tags(html)
    .filter((t) => t.classes.some((c) => c === 'cur-ov' || c.startsWith('cur-ov-')))
    .map((t) => t.tag + '.' + t.classes.filter((c) => c === 'cur-ov' || c.startsWith('cur-ov-'))[0]);
  const d = shapeOf(DOM);
  const c = shapeOf(CTX);
  eq('the wrapper is a <section class="cur-ov"> on both', d[0] + '|' + c[0],
    'SECTION.cur-ov|SECTION.cur-ov');
  eq('...then the head, the eyebrow, the group and the grid, in that order — on Domains',
    d.slice(1, 5).join(' > '),
    'DIV.cur-ov-head > DIV.cur-ov-eyebrow > DIV.cur-ov-group > DIV.cur-ov-grid');
  eq('...and on Context, the same four',
    c.slice(1, 5).join(' > '),
    'DIV.cur-ov-head > DIV.cur-ov-eyebrow > DIV.cur-ov-group > DIV.cur-ov-grid');

  eq('the grid holds five figures on Sync: Not on GitHub · In commits · Not here yet · Last backed up · Domains',
    withClass(DOM, 'cur-ov-card').length, 5);
  // v3.65.0's Context package: the fixture's `state.knowledge` is a Map
  // keyed by domain, exactly the shape `renderLayerStrip` requires — with it
  // supplied (see contextOverview() above), the KNOWLEDGE card the fixture
  // was silently dropping now renders, so the strip carries FOUR cards, not
  // three. Both figures below move the same way.
  // v3.67.0: FIVE — the SESSION START reading joins the grid (hidden until
  // measured, rendered all the same, CAPTURE's own rule).
  // v3.77.0: SIX — the SETUP reading (hidden until step 5's check lands).
  eq('...and six on a project', withClass(CTX, 'cur-ov-card').length, 6);
  eq('every figure on both carries a `.cur-ov-value`',
    withClass(DOM, 'cur-ov-value').length + '/' + withClass(CTX, 'cur-ov-value').length, '5/6');
  ok(/class="cur-eyebrow">Not on GitHub</.test(DOM) && /class="cur-eyebrow">Foundations</i.test(CTX),
    'and every figure is captioned by the SAME `.cur-eyebrow` the kit uses everywhere');

  // THE EYEBROW AND ITS ⓘ — one pattern, one word, one component.
  for (const [name, html, id, label] of [
    // (The Domains strip's ⓘ left with the strip — "Your brain", P7-5.)
  ]) {
    if (name === 'Domains') {
      ok(html.includes('hidden>' + XP.explainerHtml('domains.overview') + '</div>'),
        'Domains: ...and its panel body IS the domains.overview explainer');
    }
    ok(new RegExp('class="cur-ov-eyebrow[^"]*">OVERVIEW<', 'i').test(html),
      name + ': the card is captioned OVERVIEW', html.slice(0, 200));
    ok(html.includes('data-tx-info="' + id + '"'),
      name + ': the ⓘ is the SHARED mark, with this view\'s own panel id');
    ok(new RegExp('<div class="tx-vh-panel" id="' + id + '"[^>]*hidden>').test(html),
      name + ': ...and it ships CLOSED', html.slice(0, 400));
    ok(html.includes('aria-label="' + label + '"'), name + ': ...with an accessible name');
    // THE ⓘ IS INSIDE THE HEAD ROW, never floated beside the card. That was
    // the visible half of the reported difference between the two screens.
    // INSIDE the head row, not merely before the card. An index compare
    // passes for a mark rendered after the head closes — which is exactly
    // the "lone ⓘ floating beside the readings" this release removed — so
    // the anatomy is pinned elementwise: head > eyebrow > button, then the
    // panel, then the group.
    ok(new RegExp('<div class="cur-ov-head[^"]*"><div class="cur-ov-eyebrow[^"]*">[^<]*</div>'
      + '<button type="button" class="tx-vh-info"').test(html),
    name + ': ...and it sits INSIDE the head row, beside the eyebrow it belongs to',
    html.slice(html.indexOf('cur-ov-head') - 20, html.indexOf('cur-ov-head') + 260));
    const panel = html.indexOf('tx-vh-panel');
    const group = html.indexOf('cur-ov-group');
    ok(panel !== -1 && panel < group,
      name + ': ...with its panel between the head and the card', panel + '/' + group);
  }  // The Projects strip carries NO ⓘ of its own: the page's ⓘ beside "···"
  // says what a project is, and each tab has its "How this works" (D5: no
  // per-block marking on this page).
  ok(new RegExp('class="cur-ov-eyebrow[^"]*">OVERVIEW<', 'i').test(CTX), 'Projects: the card is captioned Overview (the eyebrow style sets the case)');
  ok(!/tx-vh-info|tx-vh-panel/.test(CTX), 'Projects: ...and carries no ⓘ of its own');
}
{
  // §1c — THE ONLY THREE PERMITTED DIFFERENCES, enumerated (v3.65.0).
  //
  // It was the alias, the second line and the FIGURE RUNG. The rung is gone:
  // re-measured at the real column width, the wrap that justified it does not
  // happen (the value's content box is 277.7px in the 3-track grid at 1370 and
  // the longest realistic value is 174.8px; it wraps only below ~207px, which
  // is a 1024px window or a 1370px one with the onboarding guide docked). Two
  // views at two type sizes are two designs, which is the whole report. In its
  // place, a per-host TRACK FLOOR — different content, one design.
  section('§1c — the two adopters may differ in exactly three ways');
  // Phase 3: the Domain strip's tiles carry a second line each, like Projects'.
  eq('the Sync figures carry one second line each', withClass(DOM, 'cur-ov-sub').length, 5);
  // v3.72.1: 4 — AGENT SESSIONS gained "last 30 days" when a count was taken
  // (truth audit F3), beside DOCUMENTS/MEMORY/KNOWLEDGE's own second lines.
  eq('the Projects figures carry one each (all six, every reading in hand)', withClass(CTX, 'cur-ov-sub').length, 6);
  ok(!/dm-stat-value/.test(DOM) && !/dm-stat-value/.test(CTX),
    'and neither carries the retired dm- alias any more — see §2');
  // ── THE THIRD IS A TRACK FLOOR, NOT A TYPE RUNG ──────────────────────
  ok(!/cur-ov-value-phrase/.test(DOM) && !/cur-ov-value-phrase/.test(CTX)
    && !/cur-ov-value-phrase/.test(KIT_JS) && !/cur-ov-value-phrase/.test(KIT_CSS),
  'NEITHER view drops a rung any more — the second figure size is gone from '
    + 'the markup, the module and the stylesheet');
  // COMMENTS STRIPPED, and this is the repo's recorded hazard in its INVERTED
  // form: the module's own comment EXPLAINS the rung it retired, so a raw
  // scan read the explanation as the declaration and reported it as still
  // shipped. Caught by this assertion going red on its first run. A guard
  // that fires on prose teaches people to delete the explanation.
  const KIT_JS_BARE = KIT_JS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/opts\.figure/.test(KIT_JS_BARE) && !/figure:\s*'phrase'/.test(KIT_JS_BARE),
    '...and `figure` is not an option the component takes at all');
  ok(/figure: 'phrase'/.test(KIT_JS),
    'CONTROL: ...while the module still EXPLAINS the rung it retired, in prose');
  const optioned = new Set();
  for (const m of KIT_JS_BARE.matchAll(/opts\.(\w+)/g)) optioned.add(m[1]);
  optioned.delete('id'); optioned.delete('eyebrow'); optioned.delete('cards');
  optioned.delete('infoText'); optioned.delete('infoLabel');
  optioned.delete('infoHtml'); optioned.delete('alias'); optioned.delete('sectionClass');
  eq('...and `minTrack` is the only OPTION the component takes beyond its content '
    + 'and its host\'s own classes', [...optioned].sort().join(','), 'minTrack');
  // THE FLOOR IS A CUSTOM PROPERTY WITH A DEFAULT, not a second rung: a host
  // that passes nothing gets the stylesheet's 110px and renders exactly the
  // bytes it rendered before the property existed.
  const floored = renderOverview({ id: 'p', eyebrow: 'P', minTrack: 210,
    cards: [{ label: 'A', value: 'saved 12 min ago' }] });
  ok(/<section class="cur-ov" style="--cur-ov-min:210px">/.test(floored),
    'a host raises the floor with ONE custom property on the section',
    floored.slice(0, 120));
  ok(!/style="/.test(renderOverview({ id: 'p', eyebrow: 'P',
    cards: [{ label: 'A', value: '1' }] })),
  '...and a host that passes nothing emits no style attribute at all');
  ok(/var\(--cur-ov-min,\s*110px\)/
    .test(KIT_CSS.replace(/\/\*[\s\S]*?\*\//g, '')),
  '...because the stylesheet carries the DEFAULT, so an unset host is unaffected '
    + '(the `min(…, 100%)` wrap around it is §6\'s own assertion)');
  // THE VALUE IS ARITHMETIC, NOT A STRING. A custom property lands in a
  // `style` attribute, and a caller-composed one is an attribute injection
  // with a paint attached.
  for (const bad of ['210px', '210px;background:red', NaN, Infinity, 10, 4000, null, {}]) {
    ok(!/style="/.test(renderOverview({ id: 'p', eyebrow: 'P', minTrack: bad,
      cards: [{ label: 'A', value: '1' }] })),
    'a `minTrack` of ' + JSON.stringify(bad) + ' is REFUSED, not interpolated');
  }
  // ANTI-VACUITY: a `sub` handed to the Domains shape would render, so the
  // absence above is the CALLER's decision and not a capability the kit lacks.
  ok(renderOverview({ id: 'x', eyebrow: 'X', cards: [{ label: 'A', value: '1', sub: 's' }] })
    .includes('cur-ov-sub'),
  'CONTROL: the kit renders a second line when it is given one');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 — THE ALIAS IS THE DOMAINS PAGE\'S, and it stays there');
// ═════════════════════════════════════════════════════════════════════════
{
  // SIX, not the nine v3.64.2 carried. `dm-jump-row`, `dm-jump-card` and
  // `dm-jump-value` went with the jump ROW: a jump is an ordinary card now,
  // so it wears `dm-stat-card` like every other tile. The one suite that
  // still names those three is scripts/test-next-domain-sections.js (P2's),
  // which pins them from the Domains side and moves when that view adopts.
  retire('test-next-overview-kit', '§2 the dm- alias tokens on the Domains card', 'renderStatCards', 'the strip is the kit\'s plain card, aliasless');
  ok(!([...DOM.matchAll(/class="([^"]*)"/g)].map((m) => m[1]).join(' ').match(/\bdm-/)), 'the Domain page\'s strip carries no dm- token (it asks for no alias)');
  for (const gone of ['dm-jump-row', 'dm-jump-card', 'dm-jump-value']) {
    ok(!KIT_JS.includes(gone) || !new RegExp("'" + gone + "'").test(KIT_JS),
      'the component emits no `' + gone + '` — that alias retired with the jump row');
  }
  const leaked = (CTX.match(/\bdm-[\w-]+/g) || []);
  eq('...and NOT ONE `dm-` token reaches the Context view', leaked.join(','), '');
  ok(!MEMORY_JS.includes("alias: 'dm'"), 'views/memory.js does not ask for the alias');
  ok(!/alias: 'dm'/.test(DOMAINS_JS.replace(/renderSidebar[A-Za-z]*\(\{[\s\S]*?\}\)/g, '').replace(/renderSection[A-Za-z]*\(\{[^}]*\}\)/g, '').replace(/renderCard\([^)]*\)/g, '').replace(/\/\/.*$/gm, '').match(/renderOverview\(\{[^}]*\}/g) || ''),
    'views/domains.js asks renderOverview for no alias either (phase 3)');
  ok(!/--dm-ink/.test(KIT_CSS.replace(/\/\*[\s\S]*?\*\//g, '')),
    'and the kit\'s stylesheet declares no `--dm-ink-*` token');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 — A FILTER HIGHLIGHT ONLY WHERE THERE IS A FILTER');
// ═════════════════════════════════════════════════════════════════════════
{
  const pressed = (html) => (html.match(/aria-pressed="(true|false)"/g) || []);
  retire('test-next-overview-kit', '§3 the Domains facet toggles', ['renderStatCards', 'selectBrowseFacet'], 'the type Segmented on the Pages tab is the filter now');
  eq('NO Domain figure carries aria-pressed — the figures are readings; the tabs and the Segmented are the controls (phase 3)',
    pressed(DOM).length, 0);
  eq('NO Context card carries aria-pressed — there is no filter on that page',
    pressed(CTX).length, 0);
  // The Projects tiles are READINGS, not doors: the tabs are the navigation
  // (there are no numbered steps left to jump to).
  const jumps = tags(CTX).filter((t) => t.attrs['data-ov-jump'] !== undefined);
  eq('no Projects tile is a jump — the tab strip is the navigation', jumps.length, 0);
  ok(!DOM.includes('not a filter'), 'CONTROL: the Domains ⓘ makes no "not a filter" claim');
  eq('no Domain tile is a jump either — the tab strip is the navigation (phase 3)',
    tags(DOM).filter((t) => t.attrs['data-ov-jump'] !== undefined).length, 0);
}
{
  // ── §3b — A JUMP IS AN ORDINARY CARD (v3.65.0, R5) ───────────────────
  //
  // MEASURED CAUSE. The jump row drew SOURCES at 92.8 x 46.4 at x=401 beside
  // a 181.8 x 78.9 stat tile at x=385 — a different size, a different height
  // and a 16px indent, inside the same card: *"I don't understand why it is
  // here and why it is an entirely different design than the five on top"*.
  //
  // THE VIEWS HAVE NOT ADOPTED YET (P1 lands first, by the release's own
  // landing order), so the two builders lifted above still pass a legacy
  // `jumps: [...]` array. Two things are therefore asserted here: what an
  // ADOPTING host passes and what it gets, and that the legacy key is inert
  // rather than half-rendered.
  const adopted = renderOverview({
    id: 'dm-overview-info', eyebrow: 'OVERVIEW', alias: 'dm',
    cards: [
      { label: 'PAGES', value: '767', facet: 'all', active: true },
      { label: 'SOURCES', value: '14 days ago', jump: 'sources', name: 'Sources, 14 days ago' },
      { label: 'SHARED', value: '—', jump: 'shared', hidden: true, name: 'Shared' },
    ],
  });
  const tiles = withClass(adopted, 'cur-ov-card');
  eq('a jump card is a `.cur-ov-card` like every other tile — same class, same '
    + 'padding, same track', tiles.length, 3);
  ok(tiles.every((t) => t.classes.includes('dm-stat-card')),
    '...including the alias, so the Domains page cannot tell them apart either');
  ok(!/cur-ov-jump/.test(adopted) && !/dm-jump/.test(adopted),
    '...and not one jump-row class survives in the markup');
  ok(/data-ov-jump="sources"/.test(adopted) && /data-stat-jump="sources"/.test(adopted),
    'the hook `bindStatCardListeners` binds is emitted by the CARD path, so that '
    + 'binder needs no change');
  ok(!/data-ov-jump="sources"[^>]*aria-pressed/.test(adopted),
    'a jump carries NO aria-pressed — it does not stay pressed, and saying so to '
    + 'a screen reader only would be a lie told to one audience');
  ok(/aria-pressed="true"/.test(adopted), 'CONTROL: the facet card still does');

  // RENDERED AND HIDDEN, NEVER OMITTED. The tile is revealed later by ONE
  // attribute write with no repaint; an OMITTED tile means the reveal has
  // nothing to write to and the reading never appears. (v3.64.2 closed this
  // exact assertion after it passed GREEN against a fixture that only ever
  // drove the shown state.)
  ok(/data-ov-jump="shared"[^>]*hidden>/.test(adopted),
    'a card whose answer has not arrived is RENDERED and HIDDEN',
    adopted.slice(adopted.indexOf('shared') - 120, adopted.indexOf('shared') + 200));
  ok(withClass(adopted, 'cur-ov-card').length === 3,
    '...so the grid holds the same number of tiles either way');
  const shown = renderOverview({ id: 'x', eyebrow: 'O',
    cards: [{ label: 'SHARED', value: '2 groups', jump: 'shared' }] });
  ok(!/hidden>/.test(shown), 'CONTROL: ...and carries no `hidden` once the answer lands');
  // A PLAIN tile and a HIDDEN plain tile, so the attribute is not a property
  // of the control path only.
  ok(/<div class="cur-ov-card" hidden>/.test(renderOverview({ id: 'x', eyebrow: 'O',
    cards: [{ label: 'A', value: '1', hidden: true }] })),
  '...and a non-control tile takes it too');

  // THE LEGACY KEY IS INERT. views/domains.js and views/memory.js still pass
  // `jumps: [...]` until P2 and P3 adopt; it must render NOTHING rather than
  // an empty row or a stray container.
  const legacy = renderOverview({ id: 'x', eyebrow: 'O', alias: 'dm',
    cards: [{ label: 'A', value: '1' }],
    jumps: [{ key: 'sources', label: 'SOURCES', value: '14 days ago' }] });
  ok(!/cur-ov-jump/.test(legacy) && !/dm-jump/.test(legacy) && !/SOURCES/.test(legacy),
    'a legacy `jumps: [...]` array renders NOTHING — not an empty row, not a stray tile',
    legacy);
  eq('...and the card it was passed beside still renders',
    withClass(legacy, 'cur-ov-card').length, 1);
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 — EVERY CALLER STRING IS ESCAPED, AND TWO NAMED FIELDS ARE NOT');
// ═════════════════════════════════════════════════════════════════════════
const XSS = '<img src=x onerror=alert(1)>';
const ATTR = '" onmouseover="alert(1)';
{
  const hostile = renderOverview({
    id: 'x' , eyebrow: 'OVER' + XSS, sectionClass: 'ok ' + XSS,
    infoText: XSS, infoLabel: ATTR,
    alias: XSS,
    cards: [{ label: XSS, value: ATTR, sub: XSS, toneClass: 'good ' + ATTR,
      facet: XSS, active: true, name: ATTR },
    { label: 'B', value: 'v', jump: ATTR, name: XSS }],
    jumps: [{ key: ATTR, label: XSS, value: ATTR, name: XSS }],
  });
  ok(!hostile.includes('<img '), 'no hostile element survives anywhere in the card', hostile.slice(0, 300));
  // The STRING "onerror=" survives as escaped TEXT, which is correct and is
  // the point; what must not exist is a TAG carrying it as an attribute.
  // The STRING "onerror=" survives as escaped TEXT, and `onmouseover=&quot;`
  // survives inside an escaped attribute VALUE. Both are correct and are the
  // point. What must not exist is a real handler attribute, which needs a
  // real quote after the `=` — the exact byte escaping removes.
  ok(!/\son\w+="/.test(hostile), '...and no tag carries a hostile handler',
    hostile.slice(0, 400));
  ok(/aria-label="&quot; onmouseover=&quot;/.test(hostile),
    'CONTROL: the attribute-breaking payload IS present, escaped — so the line above is '
    + 'about escaping and not about an input that never arrived');
  ok(!/ onmouseover="/.test(hostile), '...and nothing breaks out of an attribute',
    hostile.slice(0, 600));
  ok(!hostile.includes('class="ok <'), 'the section class is a class NAME slot, filtered rather than escaped');
  ok(/class="cur-ov-value[^"]*good"/.test(hostile),
    '...and so is toneClass: the safe token survives and the rest is dropped', hostile.slice(0, 900));
  ok(!/\balias\b/.test('') && !hostile.includes('dm-stat-card'),
    'an alias the kit does not recognise adds NOTHING, rather than being interpolated');

  // THE TWO TRUSTED FIELDS, named and proven.
  const trusted = renderOverview({ id: 'y', eyebrow: 'Y',
    infoText: '<p><b>bold</b></p>', infoHtml: true,
    cards: [{ label: 'A', value: '1', markHtml: '<span class="fresh-dot fresh-live"></span>' }] });
  ok(trusted.includes('<b>bold</b>'), '`infoText` + `infoHtml: true` is trusted markup');
  ok(trusted.includes('<span class="fresh-dot fresh-live"></span>'), '`markHtml` is trusted markup');
  ok(renderOverview({ id: 'z', eyebrow: 'Z', infoText: '<b>x</b>',
    cards: [{ label: 'A', value: '1' }] }).includes('&lt;b&gt;'),
  '...and WITHOUT `infoHtml` the same string is escaped — the default is safe');

  // REAL HOSTILE INPUT THROUGH THE REAL VIEW. The domain name is a user
  // string and it reaches the KNOWLEDGE card's second line.
  const hostileCtx = contextOverview({ who: XSS, computer: XSS });
  ok(!hostileCtx.includes('<img ') && hostileCtx.includes('&lt;img'), 'a hostile HARNESS and COMPUTER name are escaped on the real Projects card',
    hostileCtx.slice(0, 400));
}
{
  // NO READING, NO INSTRUMENT.
  eq('an overview with no card renders nothing at all',
    renderOverview({ id: 'a', eyebrow: 'A', cards: [] }), '');
  eq('...nor without an id', renderOverview({ eyebrow: 'A', cards: [{ label: 'x', value: 1 }] }), '');
  eq('...nor without an eyebrow', renderOverview({ id: 'a', cards: [{ label: 'x', value: 1 }] }), '');
  eq('...and a non-object argument is refused rather than throwing',
    renderOverview(undefined), '');
  // A card with no value is dropped, not printed as an empty figure.
  eq('a card with a null value is dropped',
    withClass(renderOverview({ id: 'a', eyebrow: 'A',
      cards: [{ label: 'x', value: null }, { label: 'y', value: 0 }] }), 'cur-ov-card').length, 1);
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 — NO PERCENTAGES, NO RATIOS, AND A MARK NEVER READS ALONE');
// ═════════════════════════════════════════════════════════════════════════
{
  const visible = (html) => html
    .replace(/<div class="tx-vh-panel"[\s\S]*?<\/div>/g, ' ')
    .replace(/<[^>]*>/g, ' ');
  ok(!/\d+\s*%/.test(visible(DOM)), 'Domains: no percentage is printed on the card');
  ok(!/\b\d+\s*\/\s*\d+\b/.test(visible(DOM)), 'Domains: and no ratio either');
  // PROJECTS (phase 2, the owner-approved mockup): ONE percentage, the
  // starting kit's share of the agent's window, always WITH its denominator
  // ("2.6% of 1M") — a share of a stated whole, never a score against a target.
  const pcts = visible(CTX).match(/\d+(?:\.\d+)?\s*%[^<]{0,12}/g) || [];
  ok(pcts.length === 1 && /% of \S+/.test(pcts[0]), 'Projects: the one percentage is the kit\'s share, said with its whole', JSON.stringify(pcts));
  ok(!/\b\d+\s*\/\s*\d+\b/.test(visible(CTX)), 'Projects: and no ratio');
  ok(!/fresh-dot/.test(CTX), 'Projects: no mark on a tile — every reading is in words');
  ok(!/fresh-dot/.test(DOM),
    'the Domains figures take no mark, because nothing there is a comparison against a clock');
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 — THE STYLESHEET, AND THE THREE RULES THAT FAIL SILENTLY');
// ═════════════════════════════════════════════════════════════════════════
{
  ok(INDEX_HTML.includes('href="/next/shared/overview.css"'),
    'the stylesheet is LINKED — an unlinked one is unstyled AND invisible to test-css-tokens.js §5');
  const linkAt = INDEX_HTML.indexOf('/next/shared/overview.css');
  const firstView = INDEX_HTML.indexOf('/next/views/');
  ok(linkAt !== -1 && firstView !== -1 && linkAt < firstView,
    '...ABOVE the view sheets, so a host may still place it at equal specificity',
    linkAt + ' vs ' + firstView);

  const bare = KIT_CSS.replace(/\/\*[\s\S]*?\*\//g, '');
  const emitted = new Set();
  for (const m of KIT_JS.matchAll(/class="(cur-ov[\w-]*)/g)) emitted.add(m[1]);
  for (const m of KIT_JS.matchAll(/cls\('(cur-ov[\w-]*)'/g)) emitted.add(m[1]);
  ok(emitted.size >= 7, 'CONTROL — the component emits ' + emitted.size + ' kit classes',
    [...emitted].join(','));
  for (const c of emitted) {
    ok(new RegExp('\\.' + c + '\\b').test(bare), '`.' + c + '` resolves a rule in the kit stylesheet');
  }
  // THE WRAPPER'S ONE RULE is the track floor's DEFAULT. Declared rather than
  // left as a `var()` fallback: a fallback-only custom property is UNDEFINED
  // to scripts/test-css-tokens.js §7 — the guard v3.0.12's `var(--text-dim)`
  // bought — and it reported this one on its first run.
  ok(/\.cur-ov\s*\{[^}]*--cur-ov-min:\s*110px/.test(bare),
    'the section declares the track floor\'s default, so the property is DEFINED');

  // THE FLOOR MUST NOT OVERFLOW A CONTAINER NARROWER THAN ITSELF. Measured on
  // Domains at 568px: `.cur-ov-grid 175 > 158` — `minmax(var(--cur-ov-min,
  // 110px), 1fr)` alone makes a track that is never narrower than the floor,
  // so a container below the floor overflows it (Context's 210px floor would
  // clip 52px at the same width). `min(var(--cur-ov-min, 110px), 100%)` wraps
  // the custom property so the track can shrink below the floor once the
  // container itself is narrower than it.
  ok(/minmax\(\s*min\(\s*var\(--cur-ov-min,\s*110px\)\s*,\s*100%\s*\)\s*,\s*1fr\s*\)/.test(bare),
    'the track-floor declaration wraps `var(--cur-ov-min, …)` in `min(…, 100%)`, so the grid '
      + 'never overflows a container narrower than the floor');

  // THE PRESS AND ITS ESCAPE, in the same file, in that order.
  const press = /\.cur-ov-group button\.cur-ov-card:active,\s*\.cur-ov-group button\.cur-ov-card\[aria-pressed\]:active\s*\{([^}]*)\}/.exec(bare);
  ok(!!press, 'the press rule carries both the bare and the [aria-pressed] arm',
    'the two-arm press selector is gone');
  const sel = /\.cur-ov-group button\.cur-ov-card\[aria-pressed="true"\]\s*\{([^}]*)\}/.exec(bare);
  ok(!!sel && bare.indexOf(press[0]) > bare.indexOf(sel[0]),
    '...declared AFTER the selected fill it has to outrank');
  const rm = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\}\s*\}/.exec(bare);
  ok(!!rm && /cur-ov-card\[aria-pressed\]:active/.test(rm[1]) && /transform:\s*none/.test(rm[1]),
    'every press declared here has its reduced-motion escape here too', rm && rm[1]);
  // EVERY press, enumerated FROM the file rather than from this list: a new
  // `:active` with a transform and no escape must red, and it cannot if the
  // check names the selectors it expects.
  {
    const pressed = [...bare.matchAll(/([^{}]*:active[^{}]*)\{([^}]*)\}/g)]
      .filter((m) => /transform:\s*translate/.test(m[2]))
      .map((m) => m[1].trim());
    const escaped = rm ? rm[1] : '';
    const naked = pressed.filter((selList) => !selList.split(',')
      .every((sel) => escaped.includes(sel.trim())));
    ok(pressed.length > 0 && naked.length === 0,
      'CONTROL + RULE: every press transform in the file (' + pressed.length
        + ') is named in the reduced-motion block', naked.join(' | '));
  }
  ok(bare.lastIndexOf('@media (prefers-reduced-motion') > bare.lastIndexOf('.cur-ov-sub'),
    '...declared LAST in the file, because a media query adds no specificity and would '
    + 'otherwise lose to the later of two tied `.class:pseudo` rules');

  // ── `[hidden]` LOSES TO AN AUTHOR `display:` AT ANY SPECIFICITY ───────
  // And "any" is the point: the counter-rule has to OUTRANK the highest
  // `display` declared on a card, not merely exist. The first cut of this
  // rule was `.cur-ov-card[hidden]` at (0,2,0) against
  // `.cur-ov-group button.cur-ov-card { display: block }` at (0,2,1) — it
  // LOST, and a hidden jump card would have painted. Scored here rather than
  // pattern-matched, so the arithmetic is the assertion.
  {
    const score = (sel) => {
      const classes = (sel.match(/\.[A-Za-z][\w-]*/g) || []).length
        + (sel.match(/\[[^\]]+\]/g) || []).length
        + (sel.match(/:(?!:)[a-z-]+(\([^)]*\))?/g) || []).length;
      const els = (sel.match(/(?:^|[\s>+~])([a-z][\w-]*)/g) || []).length;
      return classes * 10 + els;
    };
    const displaysOnCard = [...bare.matchAll(/([^{}]*cur-ov-card[^{}]*)\{([^}]*)\}/g)]
      .filter((m) => /(?:^|;)\s*display\s*:/.test(m[2]) && !/\[hidden\]/.test(m[1]))
      .flatMap((m) => m[1].split(',').map((x) => x.trim()));
    const hiddenRule = [...bare.matchAll(/([^{}]*cur-ov-card\[hidden\][^{}]*)\{([^}]*)\}/g)]
      .filter((m) => /display:\s*none/.test(m[2]))
      .flatMap((m) => m[1].split(',').map((x) => x.trim()));
    ok(hiddenRule.length > 0,
      'the kit carries the counter-rule that makes `hidden` real on a card');
    const best = Math.max(0, ...hiddenRule.map(score));
    const worst = displaysOnCard.map((sel) => sel + ' = ' + score(sel))
      .filter((_, i) => score(displaysOnCard[i]) > best);
    ok(displaysOnCard.length > 0,
      'CONTROL — a card really does declare a `display` of its own ('
        + displaysOnCard.join(' | ') + ')');
    ok(worst.length === 0,
      '...and the [hidden] rule OUTRANKS every one of them (best ' + best + ')',
      worst.join(' | '));
  }

  // THE JUMP ROW'S OWN RULES WENT WITH IT.
  for (const dead of ['.cur-ov-jumps', '.cur-ov-jump', '.cur-ov-jump-value',
    '.cur-ov-value-phrase']) {
    ok(!new RegExp('\\' + dead + '[\\s,{\\[]').test(bare),
      'the stylesheet declares no `' + dead + '` — the row and the second rung retired together');
  }

  // THE MOVE WAS A MOVE. views/domains.css must no longer own the card.
  const domCss = readFileSync(path.join(NEXT, 'views/domains.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  for (const dead of ['.dm-stats-grid', '.dm-stat-card', '.dm-stat-value', '.dm-jump-card',
    '.dm-jump-row', '.dm-jump-value', '.dm-stats-group']) {
    ok(!new RegExp('\\' + dead + '[\\s,{]').test(domCss),
      'views/domains.css declares no rule for `' + dead + '` — the card moved, it was not copied');
  }
  // The three ink classes stayed in views/domains.css; the RAMP they read did
  // not. v3.65.1 moved the identity palette — six colour rules x two themes
  // plus these three derived light rungs — into shared/sidebar.css beside the
  // glyph it paints, so a domain is one colour on every screen that names it.
  // `--dm-ink-*` became `--id-ink-1/-2/-3` with them — and in v3.66.0 those
  // were renamed for what they are, the PAGE-TYPE inks
  // (`--type-ink-entity/-concept/-summary`, tokens/identity.css), so the
  // domain palette could move without re-colouring these three figures.
  ok(/\.dm-stat-entity\s*\{[^}]*--type-ink-entity\b/.test(domCss)
    && /\.dm-stat-concept\s*\{[^}]*--type-ink-concept\b/.test(domCss)
    && /\.dm-stat-summary\s*\{[^}]*--type-ink-summary\b/.test(domCss),
    'CONTROL: the three ink classes stayed, and read the page-TYPE inks, not the identity palette');
  ok(!/--id-ink-/.test(domCss),
    '...and the retired `--id-ink-*` names are gone from this view too');
  ok(!/--dm-ink-/.test(domCss),
    '...and the retired `--dm-ink-*` names are gone from this view entirely');
}

// ═════════════════════════════════════════════════════════════════════════
section('§7 — THE COPIED HELPER, PINNED RATHER THAN TRUSTED');
// ═════════════════════════════════════════════════════════════════════════
{
  // shared/block.js records why every import-free kit module carries its own
  // escapeHtml. The copies must not be "improved" independently.
  const grab = (src) => {
    const fn = extractFunction(src, 'escapeHtml', 'kit');
    return fn.replace(/\s+/g, ' ').trim();
  };
  eq('shared/overview.js\'s escapeHtml is byte-identical to shared/block.js\'s (modulo whitespace)',
    grab(KIT_JS), grab(BLOCK_JS));
  // ANTI-VACUITY: it actually escapes.
  eq('CONTROL — and it escapes all five characters',
    new Function(extractFunction(KIT_JS, 'escapeHtml', 'kit') + '\nreturn escapeHtml;')()('<&>"\''),
    '&lt;&amp;&gt;&quot;&#39;');
  // THE KIT TAKES ONE IMPORT, AND IT IS THE SHARED MARK.
  const imports = [...KIT_JS.matchAll(/^import .*from '([^']+)';$/gm)].map((m) => m[1]);
  eq('the kit imports exactly one module — the shared ⓘ', imports.join(','), './text.js');
}

section('§8 — figureBox (v4.8.0): the figure its own box beside a mark, opt-in');
{
  const MARK = '<span class="sync-checking sync-checking-figure">checking\u2026</span>';
  const card = { label: 'Not on GitHub', value: '2,791', markHtml: MARK };
  const plain = renderOverview({ id: 'fb', eyebrow: 'Overview', cards: [card] });
  const boxed = renderOverview({ id: 'fb', eyebrow: 'Overview', cards: [{ ...card, figureBox: true }] });
  ok(plain.includes('<div class="cur-ov-value">' + MARK + '2,791</div>'), 'without figureBox the value is byte-identical: mark, then the bare figure', plain);
  ok(boxed.includes('<div class="cur-ov-value">' + MARK + '<span>2,791</span></div>'),
    'with figureBox the figure is its own <span> beside the mark (a leaf box, so e2e-navigation G4 sees it painted)', boxed);
  const noMark = renderOverview({ id: 'fb', eyebrow: 'Overview', cards: [{ label: 'x', value: '6', figureBox: true }] });
  ok(noMark.includes('<div class="cur-ov-value">6</div>'), 'figureBox without a mark changes nothing', noMark);
  const esc = renderOverview({ id: 'fb', eyebrow: 'Overview', cards: [{ ...card, value: '<b>', figureBox: true }] });
  ok(esc.includes('<span>&lt;b&gt;</span>') && !esc.includes('<b>'), 'the boxed figure is still escaped', esc);
}

console.log('\n  ' + '─'.repeat(60));
console.log('  Passed: ' + passed + '   Failed: ' + failed);
if (failed) {
  console.log('  \x1b[31m❌ ' + failed + ' overview-kit assertion(s) failed\x1b[0m');
  process.exit(1);
}
console.log('  \x1b[32m✅ one overview card, two views, one shape\x1b[0m');
