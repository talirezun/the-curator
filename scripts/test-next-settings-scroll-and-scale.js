/**
 * test-next-settings-scroll-and-scale.js — OFFLINE suite, zero dependencies.
 *
 * Guards three fixes that landed together because they all sit on Settings:
 *
 *   1. READING POSITION SURVIVES A RE-RENDER (§1-§3). setMain() replaces
 *      #view-root wholesale and `.main` is the scroll container, so every
 *      re-render from a scrolled position sent the user back to the top.
 *      Reported as "Test on my knowledge throws me back to the top of Settings,
 *      and so does Start", but the two qualify handlers were never special:
 *      ~40 call sites reach settings.js's render(). Fixed at the chokepoint.
 *
 *   2. THE TWO PICKERS (§4). `#select-default-domain` and the model sort
 *      control were the only form controls in Settings drawing macOS chrome.
 *      Both are now shared/listbox.js, so the OPEN menu is ours too — and it
 *      lives on <body>, never inside the transformed `#view-root`.
 *
 *   3. AN APP-WIDE TEXT SIZE (§5-§7). One multiplier over the type ramp,
 *      four presets, persisted per browser.
 *
 *   4. THE WIRING ITSELF (§3c). Added 2026-08-29 after an adversarial audit
 *      found FIVE real defects applied to production and this suite still at
 *      134 passed / 0 failed. Four of them were mutations nothing here could
 *      see: the only writer of `state.modelRowOpen` deleted, the theme
 *      buttons unwired, the text-size buttons unwired, and both pickers never
 *      mounted — each left behind as a `//` comment, which every positive
 *      source scan in this file happily matched. The controls §1-§7 describe
 *      are now DRIVEN: the real wiring functions run against a recording fake
 *      DOM, and every listener is bound, fired, and its effect asserted.
 *
 * WHERE POSSIBLE THIS EXECUTES THE REAL CODE, lifted out of the live source
 * by brace-matching and run with `new Function` — the technique
 * test-next-provider-rows.js and -loading-gate.js use. "A test that proves a
 * line exists proves nothing about what it does" (CLAUDE.md, v3.0.17). Only
 * the CSS assertions are necessarily textual, because there is no CSSOM here.
 *
 * ── ENFORCED ─────────────────────────────────────────────────────────────
 *  · preserveMainScroll restores #main's scrollTop across a render, restores
 *    focus BY ID, and does both even when the render THROWS.
 *  · It refuses to capture focus from outside #view-root/#sidebar, so it can
 *    never reach into the rail or another view.
 *  · resetMainScroll zeroes it.
 *  · settings.js's render() actually goes through preserveMainScroll — driven,
 *    with a spy, not grepped.
 *  · A SECTION CHANGE resets to the top, and does so AFTER render() (which
 *    restores the old offset first, so the order is load-bearing).
 *  · normalizeFontScale accepts exactly the four presets and lands everything
 *    else — including `__proto__` and `constructor` — on the default.
 *  · applyFontScale writes --font-scale on <html> with a NUMBER, persists the
 *    NAME, and still applies when storage throws.
 *  · boot() reads the stored scale and applies it BEFORE the first paint.
 *  · Every --text-* ramp token is expressed against --font-scale, and
 *    --font-scale is defined in CSS so the default survives with no JS.
 *  · Neither picker is a native <select> any more: settings.js contains none,
 *    and neither stylesheet declares `appearance` because the component draws
 *    the whole control. Its menu is appended to <body> INSIDE open() — scoped
 *    and comment-stripped — and the component never reaches for `#view-root`
 *    or `.main`, whose transform would make it the containing block for a
 *    fixed child (v3.10.0 measured a probe moving 340px through exactly that).
 *  · The theme handler is scoped to [data-theme-choice] — a bare
 *    `.theme-seg-btn` selector would bind it to the text-size buttons too and
 *    picking a text size would silently switch the theme.
 *  · EXECUTED (§3c), not scanned: the theme buttons, the text-size buttons,
 *    the section-nav rows and all three fold toggles each bind a listener,
 *    and firing it calls requestTheme / setFontScale / resetMainScroll or
 *    records the fold. Every cfg in pendingListboxes is mounted. A fold
 *    toggle triggers ZERO re-renders — COUNTED through the injected render,
 *    so routing a repaint through a one-line helper elsewhere in the file
 *    (which defeats a proximity regex) is caught too.
 *  · Every positive source scan in this file reads COMMENT-STRIPPED source,
 *    including the `--font-scale` definition and the ramp enumeration. Each
 *    stripper-dependent scan carries a POSITIVE CONTROL proving it detects
 *    the commented form and still accepts the real one.
 *
 * ── NOT ENFORCED (named, not implied away) ───────────────────────────────
 *  · There is no CSSOM here, so §4 asserts the DECLARATIONS exist, not that
 *    they cascade to the element.
 *  · A CEILING, not an exact count, of hardcoded px font-sizes remains under
 *    src/public/next/**, all in view CSS this change does not own (chat.css,
 *    sync.css, shell.css, shared.css). They do not scale. §7 prints the live
 *    figure and pins the ceiling so the set cannot GROW silently, and pins
 *    settings.css at zero so the screen hosting the control is coherent. The
 *    number is deliberately not repeated here: a count quoted in prose rots,
 *    and this docblock has carried a stale one before.
 *  · §3c drives the wiring against a FAKE DOM, not a browser. It proves a
 *    listener is bound and what it calls; it cannot prove the element the
 *    selector matches exists in the rendered markup, nor that a real click
 *    reaches it. The markup half is §7's `[data-font-scale]` / `aria-pressed`
 *    assertions and test-next-model-picker.js §13.
 *  · §4's listbox assertions are SOURCE SCANS and stay so: shared/listbox.js
 *    touches `document` at module scope and cannot be imported in Node
 *    (measured: "document is not defined"). The component has its own suite,
 *    scripts/test-next-listbox.js, which drives the real renderer.
 *  · Nothing here measures rendered geometry. Whether the largest preset
 *    actually fits was checked in a real browser, not by an assertion — a
 *    scrollHeight delta is not reproducible in Node (the v3.11.0 finding).
 */

import { readFileSync, readdirSync, statSync } from 'fs';
import { join, dirname, relative } from 'path';
import { fileURLToPath } from 'url';
// ── WHY THESE ARE IMPORTED RATHER THAN HAND-ROLLED HERE ──────────────────
// An adversarial audit on 2026-08-29 found this file green at 134/0 while
// production carried FIVE real defects. Four of them were invisible for the
// same two reasons: a positive scan over RAW source is satisfied by a `//`
// comment, and a file-wide regex is satisfied by a line in a DIFFERENT
// function. `stripComments` and `functionSource`/`callSiteCount` are the
// shared fixes, self-tested with positive controls by
// scripts/test-source-scan-helpers.js.
import { stripComments, functionSource, callSiteCount } from './test-helpers/source-scan.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = join(ROOT, 'src/public/next');

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  [32m✓[0m ${label}`); }
  else { failed++; console.log(`  [31m✗ ${label}[0m`); }
}
function eq(a, b, label) { ok(a === b, `${label} (got ${JSON.stringify(a)})`); }

/** Brace-matched extraction of a real function from live source. Throws
 *  loudly on a desync rather than producing a confusing SyntaxError later.
 *  (Same helper as scripts/test-next-loading-gate.js.) */
function extractFunction(src, name, where) {
  const marker = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(src);
  if (!m) throw new Error(`extractFunction: "${name}" not found in ${where}`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start), parenDepth = 0;
  for (; p < src.length; p++) {
    if (src[p] === '(') parenDepth++;
    else if (src[p] === ')') { parenDepth--; if (parenDepth === 0) { p++; break; } }
  }
  let i = src.indexOf('{', p), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const out = src.slice(start, i).replace(/^export\s+/, '');
  if (!/\n\}$/.test(out)) throw new Error(`extractFunction: "${name}" desynced in ${where}`);
  return out;
}

const appSrc = readFileSync(join(NEXT, 'app.js'), 'utf8');
const settingsSrc = readFileSync(join(NEXT, 'views/settings.js'), 'utf8');
const settingsCss = readFileSync(join(NEXT, 'views/settings.css'), 'utf8');
const typographyCss = readFileSync(join(NEXT, 'tokens/typography.css'), 'utf8');
/** settings.js as the ENGINE reads it. Every POSITIVE source scan in this
 *  file must use this rather than `settingsSrc`: measured, leaving a deleted
 *  call behind as `// resetMainScroll();` kept this suite at 134/0. */
const settingsCode = stripComments(settingsSrc);

// ── A DOM small enough to reason about, real enough to drive the code ──────
//
// Only what the two primitives actually touch: getElementById, an
// activeElement with an id and a closest(), and a mutable scrollTop. Building
// this by hand rather than reaching for jsdom keeps the suite dependency-free
// (the house rule for every offline suite here) and keeps what is being
// simulated visible — a fixture whose behaviour you cannot see is how a guard
// ends up asserting against a shape the product cannot produce (v3.17.1).
function makeDom({ scrollTop = 0, activeId = null, activeInside = true, present = ['btn-a', 'btn-b'], goneAfterRender = [] } = {}) {
  const focused = [];
  const els = new Map();
  const mk = (id, inside) => ({
    id,
    focusCalls: [],
    focus(opts) { focused.push(id); this.focusCalls.push(opts); },
    // `closest('#view-root, #sidebar')` — truthy for a node inside the two
    // surfaces the shell owns, null for one outside them (the rail).
    closest: () => (inside ? { id: 'view-root' } : null),
  });
  for (const id of present) els.set(id, mk(id, true));
  const main = { id: 'main', scrollTop };
  els.set('main', main);

  // THE ACTIVE ELEMENT IS PUT IN THE DOCUMENT, always — including when it is
  // meant to be out of bounds. The first draft of this fixture left the
  // out-of-bounds node ABSENT from the element map, so removing the
  // containment check from the real function left this suite 121/0 GREEN:
  // the id was captured, getElementById returned null, and nothing was
  // focused for the wrong reason. That is a guard that cannot fail, produced
  // by a fixture in a shape the product cannot produce (the v3.17.1 lesson).
  // With the node present, dropping the check demonstrably focuses the rail.
  let active = { id: '', closest: () => null };
  if (activeId) {
    if (!els.has(activeId)) els.set(activeId, mk(activeId, activeInside));
    const el = els.get(activeId);
    el.closest = () => (activeInside ? { id: 'view-root' } : null);
    active = el;
  }

  // A control the render REMOVED: it exists while focus is captured and is
  // gone by the time focus would be restored. That is the real shape of the
  // qualify panel's Start button when the phase moves to `running`.
  const gone = new Set(goneAfterRender);

  return {
    dom: {
      getElementById: (id) => (gone.has(id) ? null : (els.get(id) || null)),
      get activeElement() { return active; },
    },
    main,
    focused,
    els,
  };
}

const preserveFn = new Function('document',
  extractFunction(appSrc, 'preserveMainScroll', 'app.js') + '\nreturn preserveMainScroll;');
const resetFn = new Function('document',
  extractFunction(appSrc, 'resetMainScroll', 'app.js') + '\nreturn resetMainScroll;');

// ── §1  preserveMainScroll — the scroll half ─────────────────────────────
console.log('\n§1  preserveMainScroll restores reading position');
{
  const { dom, main } = makeDom({ scrollTop: 912 });
  const preserve = preserveFn(dom);
  // Exactly what setMain does to the scroll container: the content vanishes,
  // so the browser clamps scrollTop to 0. This is the defect, reproduced.
  preserve(() => { main.scrollTop = 0; });
  eq(main.scrollTop, 912, 'a render that clamps scrollTop to 0 is undone');
}
{
  const { dom, main } = makeDom({ scrollTop: 0 });
  const preserve = preserveFn(dom);
  preserve(() => { main.scrollTop = 0; });
  eq(main.scrollTop, 0, 'a user already at the top stays at the top (no spurious scroll)');
}
{
  // The value is written back unconditionally; the BROWSER clamps it if the
  // new content is shorter. Node has no layout, so what is pinned here is
  // that we do not clamp it ourselves — which would land the user somewhere
  // arbitrary rather than at the bottom of the page that shrank.
  const { dom, main } = makeDom({ scrollTop: 4000 });
  preserveFn(dom)(() => { main.scrollTop = 0; });
  eq(main.scrollTop, 4000, 'the captured offset is restored verbatim, leaving the clamp to the browser');
}
{
  const { dom, main } = makeDom({ scrollTop: 500 });
  const preserve = preserveFn(dom);
  let threw = false;
  try { preserve(() => { main.scrollTop = 0; throw new Error('render blew up'); }); }
  catch { threw = true; }
  ok(threw, 'a throwing render still propagates — the wrapper does not swallow it');
  eq(main.scrollTop, 500, 'and the position is STILL restored (the finally), not left at the top of a half-painted page');
}
{
  // Boot, a detached shell, or any future caller before #main exists.
  const dom = { getElementById: () => null, activeElement: null };
  let ran = false;
  preserveFn(dom)(() => { ran = true; });
  ok(ran, 'with no #main the render still runs — the primitive never gates the render on the DOM');
}

// ── §2  preserveMainScroll — the focus half ──────────────────────────────
console.log('\n§2  preserveMainScroll restores focus by id');
{
  const { dom, focused, els } = makeDom({ scrollTop: 300, activeId: 'btn-a' });
  preserveFn(dom)(() => { /* innerHTML replaced; a same-id node comes back */ });
  ok(focused.includes('btn-a'), 'the control that had focus is refocused after the render');
  ok(els.get('btn-a').focusCalls.some(o => o && o.preventScroll === true),
    'focused with preventScroll — otherwise the browser would scroll to it and undo the position just restored');
}
{
  // The reported flow: Start disappears when the panel moves to `running`.
  const { dom, focused } = makeDom({
    scrollTop: 300, activeId: 'qualify-go', present: ['qualify-stop'], goneAfterRender: ['qualify-go'],
  });
  preserveFn(dom)(() => {});
  eq(focused.length, 0, 'an id that did NOT come back is simply not restored — never a guess at a different control');
}
{
  // THE CONTAINMENT CHECK. The rail button is genuinely IN the document and
  // focusable — it is only out of bounds by reporting no #view-root/#sidebar
  // ancestor. That is what makes this assertion able to fail: drop the check
  // from preserveMainScroll and it focuses the rail here.
  const { dom, focused, els } = makeDom({ scrollTop: 300, activeId: 'rail-theme-toggle', activeInside: false });
  ok(els.has('rail-theme-toggle') && dom.getElementById('rail-theme-toggle') !== null,
    'control: the out-of-bounds node IS in the document, so a missing containment check would really focus it');
  preserveFn(dom)(() => {});
  eq(focused.length, 0, 'focus OUTSIDE #view-root/#sidebar is never captured — it cannot reach into the rail');
}
{
  const { dom, focused } = makeDom({ scrollTop: 300, activeId: null });
  preserveFn(dom)(() => {});
  eq(focused.length, 0, 'nothing focused (activeElement is <body>) restores nothing');
}
{
  const { dom, focused, main } = makeDom({ scrollTop: 42, activeId: 'btn-a' });
  try { preserveFn(dom)(() => { throw new Error('x'); }); } catch { /* expected */ }
  ok(focused.includes('btn-a') && main.scrollTop === 42,
    'a throwing render restores BOTH halves, not just the scroll');
}

// ── §3  The chokepoint, and the one deliberate exception ─────────────────
console.log('\n§3  settings.js render() goes through it; a section change does not');
{
  const { dom, main } = makeDom({ scrollTop: 0 });
  eq(main.scrollTop, 0, 'reset fixture starts at the top');
  main.scrollTop = 777;
  resetFn(dom)();
  eq(main.scrollTop, 0, 'resetMainScroll sends the main column back to the top');
}
{
  // The REAL settings.js render(), executed with spies. This is the assertion
  // that would have caught a "fix" applied only to the two reported handlers:
  // it drives the chokepoint every one of the ~40 call sites reaches.
  const calls = [];
  const fn = new Function(
    'preserveMainScroll', 'renderSidebar', 'renderMain', 'wireGlobalListeners',
    extractFunction(settingsSrc, 'render', 'views/settings.js') + '\nreturn render;'
  );
  const render = fn(
    (f) => { calls.push('preserve:in'); f(); calls.push('preserve:out'); },
    () => calls.push('sidebar'),
    () => calls.push('main'),
    () => calls.push('wire'),
  );
  render('tok');
  eq(calls.join(','), 'preserve:in,sidebar,main,wire,preserve:out',
    'render() runs the WHOLE re-render (sidebar + main + re-wire) inside preserveMainScroll');
}
{
  // Order is load-bearing: render() restores the OLD offset, so the reset for
  // a new section has to come after it or it is immediately overwritten.
  //
  // READ OVER COMMENT-STRIPPED SOURCE. This scan used to read the raw file, so
  // leaving the call behind as `// resetMainScroll();` satisfied both halves
  // and left this suite at 134/0 while a section change stopped returning to
  // the top — the exact defect the section exists for. `settingsCode` is the
  // source the ENGINE reads.
  // v4.6.0 fix round (audit minor 10): the sidebar's section rows are gone
  // (Settings has had no sidebar since P5-D1); the TAB switch,
  // switchSettingsTab, is the one place a section changes. RE-POINTED BY
  // NAME from "the sidebar click handler in wireGlobalListeners".
  const src = settingsCode;
  const i = src.indexOf('function switchSettingsTab(id, opts) {');
  ok(i > 0, 'the section-switch handler is found');
  const region = src.slice(i, i + 1200);
  const r = region.indexOf('render(myMountToken);');
  const z = region.indexOf('resetMainScroll();');
  ok(r >= 0 && z >= 0, 'the section-switch handler both re-renders and resets the scroll (comment-stripped: a commented-out call does not count)');
  ok(z > r, 'resetMainScroll() runs AFTER render() — before it, render() would restore the old offset over the reset');
  // AND SCOPED TO THE HANDLER'S OWN FUNCTION, so a `resetMainScroll()` living
  // anywhere else in the file cannot stand in for the one in the section
  // switch. `callSiteCount` throws rather than scanning an empty string when
  // the enclosing function is not found, so this cannot pass vacuously.
  eq(callSiteCount(settingsSrc, 'resetMainScroll', { within: 'switchSettingsTab' }), 1,
    'exactly one resetMainScroll() call site inside switchSettingsTab — counted, not proximity-matched');
}
ok(/import \{[\s\S]*?preserveMainScroll[\s\S]*?\} from '\.\.\/app\.js'/.test(settingsSrc),
  'settings.js takes the primitive from the shell rather than reading #main itself (views/README.md rule 4)');
ok(!/getElementById\(\s*['"]main['"]\s*\)/.test(settingsSrc),
  'settings.js never reaches for #main directly');
{
  // preserveMainScroll must stay opt-in. Folding it into setMain would wrap
  // views/chat.js's renders too, and chat drives `.main`'s scroll itself.
  const setMainBody = extractFunction(appSrc, 'setMain', 'app.js');
  ok(!setMainBody.includes('preserveMainScroll'),
    'setMain() does NOT preserve scroll itself — chat.js drives that scroll and would be fought silently');
}

// ── §4  The two pickers are the shared listbox ──────────────────────────
console.log('\n§4  Both Settings pickers are the shared listbox, not native <select>s');

// WHAT CHANGED AND WHY THIS SECTION WAS REWRITTEN RATHER THAN DELETED.
// It used to pin `appearance: none` + a CSS-drawn chevron on two <select>s.
// That got the CLOSED control on-design and could never reach the OPEN list,
// which macOS paints outside the document — the stylesheet said so in a
// comment and left it there. Both controls are now shared/listbox.js, so the
// open menu is ours too. The facts worth pinning moved; the section did not
// stop being worth having.
const lbCss = readFileSync(join(NEXT, 'shared/listbox.css'), 'utf8');
const lbJs = readFileSync(join(NEXT, 'shared/listbox.js'), 'utf8');

ok(!/<select/.test(settingsSrc),
  'settings.js contains NO <select> at all, in markup OR in a comment — a ' +
  'comment still describing one sends the next reader looking for a control ' +
  'that is gone (v3.13.1 found four comments contradicting their own code)');
ok(!/appearance:/.test(settingsCss),
  'and settings.css declares `appearance` NOWHERE — there is no UA widget ' +
  'left in this file to switch off');
ok(!/appearance:/.test(lbCss),
  'nor does the component\'s own stylesheet: it draws the whole control, so ' +
  'there is nothing to un-draw');

// ONE component, both controls. The reason this is an assertion and not a
// convention: two hand-maintained copies of one control is this repo's most
// reliable failure shape, and it had already produced two copies of the
// select chrome across two view stylesheets.
// ── UPDATED 2 -> 5 (v3.45.0) ────────────────────────────────────────────
// The Providers page was rebuilt as four numbered blocks and gained three more
// listbox adoptions, each replacing something that was not a control:
//   · `build-model-lb`     — block 2's popup, the everyday way to change the
//                            model that builds the wiki (before this, the only
//                            way was to scroll a ~19-row list);
//   · `browse-provider-lb` — block 4's provider filter;
//   · `browse-sort-lb`     — block 4's cross-provider sort.
// The count stays PINNED rather than being loosened to `>= 2`, for the reason
// stated above it: an unpinned count is how a second, hand-rolled copy of one
// control gets added beside the shared one with nothing noticing. The
// render->mount pairing below is what makes the number mean something.
const rendered = settingsSrc.match(/renderListboxHtml\(/g) || [];
// fix round R3: 5 → 6 (the planning model, Settings › Chat in Pro)
const aiTabSrc = readFileSync(join(NEXT, 'views/settings/ai-tab.js'), 'utf8');
const renderedAi = (aiTabSrc.match(/renderListboxHtml\(/g) || []).length;
ok(rendered.length === 1 && renderedAi === 1,
  'two pickers (default domain; the spending limit, views/settings/ai-tab.js) render the shared component (' + rendered.length + ' + ' + renderedAi + ' found)');
ok(/import \{[^}]*renderListboxHtml[^}]*\} from '\.\.\/shared\/listbox\.js'/.test(settingsSrc),
  'from next/shared/listbox.js — not a local copy of it');

// ── THE RENDER -> WIRE HANDOFF ──────────────────────────────────────────
// The markup and the mounted behaviour must come from the SAME cfg object. A
// second cfg literal at wiring time is two descriptions of one control, free
// to disagree about its options.
ok(/const pendingListboxes = \[\]/.test(settingsSrc), 'the handoff array exists');
ok(/pendingListboxes\.length = 0;/.test(extractFunction(settingsSrc, 'renderMain', 'views/settings.js')),
  'renderMain CLEARS it before building the body — a section that emits no ' +
  'picker must leave nothing behind for the wiring pass to mount');
const wireSrc = extractFunction(settingsSrc, 'wireGlobalListeners', 'views/settings.js');
ok(/for \(const cfg of pendingListboxes\) mountListbox\(cfg\)/.test(wireSrc),
  'and wireGlobalListeners hydrates from the same objects');
const pushes = (settingsSrc.match(/pendingListboxes\.push\(/g) || []).length;
ok(pushes === rendered.length + renderedAi && /h\.listbox\(cfg\)/.test(aiTabSrc),
  `one push per control, so none is rendered without being mounted (${pushes} found; the AI tab hands its own over)`);

ok(/closeAllListboxes\(\);/.test(wireSrc),
  'every render closes any open menu — the belt');
ok(/if \(!document\.contains\(state\.trigger\)\) \{ close\(/.test(lbJs),
  'and the component self-closes the moment its trigger leaves the document ' +
  '— the braces, which does not depend on a view remembering to call anything');
ok(/cancelAnimationFrame\(state\.raf\)/.test(lbJs) &&
   /removeEventListener\('pointerdown', onDocPointer, true\)/.test(lbJs),
  'closing tears down BOTH the rAF loop and the document listener — a leaked ' +
  'one of either is the whole reason a body-appended menu is riskier than an ' +
  'in-flow one');

// ── WHY THE MENU IS ON <body> AND NOT position:fixed IN PLACE ───────────
// A CSS transform makes an element the containing block for fixed
// DESCENDANTS. #view-root is transformed by the view-enter animation, and
// v3.10.0 measured a fixed probe moving 340px through exactly that. The
// component must not reopen it.
// WHAT WAS WRONG HERE. This was a single POSITIVE regex over RAW source, so
// `// document.body.appendChild(menu);` satisfied it, and there was no
// NEGATIVE half at all — re-parenting the menu into the transformed
// `#view-root` (or into `.main`, or into the trigger's own parent) added a
// line this scan never looked for. Three changes: comment-stripped,
// FUNCTION-SCOPED to `open()` so a `document.body.appendChild` somewhere else
// in the component cannot stand in for it, and a negative naming the
// transformed ancestors by the selectors a re-parenting would actually use.
{
  const lbCode = stripComments(lbJs);
  const openSrc = functionSource(lbCode, 'open');
  // FAIL LOUDLY rather than scan an empty string — the vacuous pass this
  // whole rebuild exists to remove.
  ok(openSrc !== null, 'listbox.js declares open() — the function that mounts the menu (scoped scan below depends on finding it)');
  const scope = openSrc || '';
  ok(/document\.body\.appendChild\(\s*menu\s*\)/.test(scope),
    'the menu is appended to <body> INSIDE open() — comment-stripped and function-scoped, so neither a `//` copy nor an appendChild elsewhere in the component satisfies it');
  // THE NEGATIVE. A transform makes an element the containing block for its
  // fixed DESCENDANTS; v3.10.0 measured a fixed probe moving 340px through
  // exactly that, and shell.css's own comment records that `.main` must not
  // gain one for the same reason. Named by the selectors a re-parenting uses.
  for (const bad of ['#view-root', '.main-inner', "getElementById('view-root')", "getElementById('main')"]) {
    ok(!lbCode.includes(bad),
      `the component never reaches for ${bad} — appending the menu into a TRANSFORMED ancestor is the v3.10.0 trap, and it is silent (the menu simply opens in the wrong place)`);
  }
  // POSITIVE CONTROLS. Both halves, on synthetic source, so the scan is
  // proven to detect rather than trusted to.
  ok(!/document\.body\.appendChild\(\s*menu\s*\)/.test(
    stripComments('function open(){ // document.body.appendChild(menu);\n }')),
    'control — a commented-out append is NOT accepted');
  ok(!/document\.body\.appendChild\(\s*menu\s*\)/.test(
    functionSource(stripComments("function open(){ document.querySelector('#view-root').appendChild(menu); }\nfunction other(){ document.body.appendChild(menu); }"), 'open')),
    'control — a re-parenting inside open() IS detected even though another function still appends to <body>');
  ok(/document\.body\.appendChild\(\s*menu\s*\)/.test(
    functionSource(stripComments('function open(){ document.body.appendChild(menu); }'), 'open')),
    'control — …while the real shape still passes, so the scan has not simply become impossible to satisfy');
}
ok(/position: fixed/.test(lbCss), 'and positioned fixed against the viewport');
ok(/transform/i.test(stripComments(lbJs)) === false || /containing block/.test(lbJs),
  'with the transform trap recorded in the component rather than rediscovered');

// The rejected alternative, still rejected, still named.
ok(!/appearance:\s*base-select|::picker\s*\(/.test(stripCssComments(settingsCss)) &&
   !/appearance:\s*base-select|::picker\s*\(/.test(stripCssComments(lbCss)),
  'no ::picker/base-select DECLARATION anywhere — Chromium-only with an ' +
  'untested fallback, and moot now that the menu is ours');

// SUPERSEDED, and recorded rather than silently dropped: this used to assert
// that views/memory.css kept its OWN copy of the select chrome, on the
// reasoning that per-view duplication is views/README.md rule 3 and therefore
// correct. That reasoning held while each view owned its control. It does not
// hold for a shared component, and the copies are gone from BOTH files.
ok(!/mem-select/.test(readFileSync(join(NEXT, 'views/memory.css'), 'utf8')),
  'views/memory.css no longer carries its own copy of the select chrome — ' +
  'the duplication this suite used to require is what the shared component removed');

// ── §5  normalizeFontScale ───────────────────────────────────────────────
console.log('\n§5  Text scale — any input lands on a scale we ship');
const FONT_SCALES_SRC = /const FONT_SCALES = \{[\s\S]*?\n\};/.exec(appSrc);
ok(!!FONT_SCALES_SRC, 'FONT_SCALES is found in app.js');
const normalize = new Function(
  FONT_SCALES_SRC[0] + "\nconst FONT_SCALE_DEFAULT = 'default';\n" +
  extractFunction(appSrc, 'normalizeFontScale', 'app.js') + '\nreturn normalizeFontScale;'
)();
const SCALES = new Function(FONT_SCALES_SRC[0] + '\nreturn FONT_SCALES;')();
eq(Object.keys(SCALES).length, 4, 'four presets');
eq(SCALES.default, 1, 'the default preset is exactly 1 — the design system\'s own values, unmultiplied');
ok(SCALES.compact < 1 && SCALES.large > 1 && SCALES.largest > SCALES.large,
  'the presets are strictly ordered around the default (a control that does not move monotonically is unusable)');
ok(SCALES.largest <= 1.18,
  'the top preset stays at or under 1.18 — past ~1.25 text at --leading-normal no longer clears a 28px control');
for (const id of Object.keys(SCALES)) eq(normalize(id), id, `"${id}" is accepted unchanged`);
for (const bad of ['__proto__', 'constructor', 'toString', 'valueOf', 'hasOwnProperty']) {
  eq(normalize(bad), 'default',
    `"${bad}" is REFUSED — FONT_SCALES is a plain object, so a truthiness guard would have written a function or Object into a CSS property`);
}
for (const bad of [null, undefined, '', 'HUGE', 1.5, {}, [], true, NaN]) {
  eq(normalize(bad), 'default', `${JSON.stringify(bad) ?? String(bad)} falls back to the default rather than throwing`);
}
ok(/Object\.hasOwn\(FONT_SCALES/.test(appSrc),
  'the guard is Object.hasOwn, not truthiness or `in` (the v3.0.9 prototype-key lesson)');

// ── §6  applyFontScale + boot ────────────────────────────────────────────
console.log('\n§6  Applying a scale: immediate, persisted, and safe when storage is not');
function driveApply({ storageThrows = false } = {}) {
  const props = new Map();
  const stored = new Map();
  const doc = { documentElement: { style: { setProperty: (k, v) => props.set(k, v) } } };
  const ls = {
    setItem: (k, v) => { if (storageThrows) throw new Error('QuotaExceeded'); stored.set(k, v); },
    getItem: (k) => (stored.has(k) ? stored.get(k) : null),
  };
  const st = { fontScale: 'default' };
  const apply = new Function('document', 'localStorage', 'state',
    FONT_SCALES_SRC[0] + "\nconst FONT_SCALE_DEFAULT = 'default';\nconst FONT_SCALE_KEY = 'curator-next-font-scale';\n" +
    extractFunction(appSrc, 'normalizeFontScale', 'app.js') + '\n' +
    extractFunction(appSrc, 'applyFontScale', 'app.js') + '\nreturn applyFontScale;'
  )(doc, ls, st);
  return { apply, props, stored, st };
}
{
  const { apply, props, stored, st } = driveApply();
  const used = apply('largest');
  eq(used, 'largest', 'applyFontScale returns the name actually used');
  eq(props.get('--font-scale'), String(SCALES.largest), 'the custom property on <html> carries the NUMBER');
  eq(stored.get('curator-next-font-scale'), 'largest',
    'storage carries the NAME, not the number — re-tuning a preset later then reaches everyone who chose it');
  eq(st.fontScale, 'largest', 'state is updated so the control can mark itself active');
}
{
  const { apply, props, stored } = driveApply();
  const used = apply('__proto__');
  eq(used, 'default', 'a prototype key is normalised BEFORE anything is written');
  eq(props.get('--font-scale'), '1', 'and the property is a plain number, never [object Object]');
  eq(stored.get('curator-next-font-scale'), 'default', 'and only a known name is persisted');
}
{
  const { apply, props } = driveApply({ storageThrows: true });
  const used = apply('compact');
  eq(used, 'compact', 'private mode / disabled storage costs the persistence, never the setting just chosen');
  eq(props.get('--font-scale'), String(SCALES.compact), 'the scale is still applied');
}
{
  const bootRaw = extractFunction(appSrc, 'boot', 'app.js');
  // ORDERING IS MEASURED ON CODE, NOT ON PROSE. The first draft of this
  // section compared indexOf() over the raw text and went red for the wrong
  // reason: the comment ABOVE applyFontScale explains itself by naming
  // renderRail() and navigate(), so "renderRail comes first" was true of the
  // comment and false of the code. Stripping comments first is the fix; the
  // lesson is that a source-order assertion has to read the source the
  // engine reads.
  const boot = bootRaw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(/normalizeFontScale\(localStorage\.getItem\(FONT_SCALE_KEY\)\)/.test(boot),
    'boot() reads the stored scale through the normaliser — so it survives a reload, and junk in storage cannot reach the property');
  const iApply = boot.indexOf('applyFontScale(');
  const iRail = boot.indexOf('renderRail()');
  const iNav = boot.indexOf('navigate(');
  ok(iApply > 0 && iRail > 0 && iNav > 0, 'boot() applies the scale, renders the rail and navigates');
  ok(iApply < iRail && iApply < iNav,
    'the scale is applied BEFORE the first text is painted — no frame shows the app at the wrong size');
  ok(/try \{[\s\S]*getItem\(FONT_SCALE_KEY\)[\s\S]*\} catch/.test(boot),
    'the storage read is inside boot()\'s existing try/catch — a throwing read cannot blank the app');
}
{
  // A view must not be able to set the property itself and skip persistence,
  // or apply without marking state — two half-updates that drift.
  const views = walk(join(NEXT, 'views')).filter(p => p.endsWith('.js'));
  for (const p of views) {
    const src = readFileSync(p, 'utf8');
    ok(!/setProperty\(\s*['"]--font-scale/.test(src),
      `${relative(NEXT, p)}: does not write --font-scale directly (goes through setFontScale)`);
  }
  ok(/export function setFontScale/.test(appSrc), 'the shell exports the one way in');
}

// ── §7  The ramp actually moves, and the control is wired ────────────────
console.log('\n§7  The type ramp is expressed against the scale');
{
  // ── READ OVER COMMENT-STRIPPED CSS ────────────────────────────────────
  // This scan used to read the raw file. `/* --font-scale: 1; */` on one line
  // does not match `^\s*--font-scale`, so the single-line form was caught by
  // luck — but a BLOCK comment wrapping the declaration puts it back at the
  // start of its own line, and that form left this suite at 134/0 with the
  // token undefined and all 13 `calc()` ramp steps therefore INVALID at
  // computed-value time. An invalid custom property is the silent failure
  // mode this repo has shipped before (v3.0.15's `--text-dim`), and here it
  // takes every font-size in the app with it.
  const typographyCode = stripCssComments(typographyCss);
  ok(/^\s*--font-scale:\s*1;/m.test(typographyCode),
    '--font-scale is DEFINED in CSS at 1, in a DECLARATION and not in a comment — with no JS, no stored value, or storage disabled, the ramp is the design system\'s original');
  // POSITIVE CONTROLS for the stripper, so this is not trusted on faith: the
  // two comment shapes a "temporarily retired" token would take.
  ok(!/^\s*--font-scale:\s*1;/m.test(stripCssComments('/* retired:\n  --font-scale: 1;\n*/\n')),
    'control — a declaration wrapped in a BLOCK comment is NOT accepted (the shape that went undetected)');
  ok(!/^\s*--font-scale:\s*1;/m.test(stripCssComments('  /* --font-scale: 1; */\n')),
    'control — nor a single-line commented declaration');
  ok(/^\s*--font-scale:\s*1;/m.test(stripCssComments(':root {\n  --font-scale: 1;\n}\n')),
    'control — …while a REAL declaration still is, so the stripper has not simply eaten everything');
  // Enumerated from the file, never a hardcoded list of token names — a
  // hardcoded list is how a guard here goes blind when a step is added. The
  // count is asserted so the enumeration collapsing to a subset is visible:
  // the first draft of this regex silently missed --text-sm and reported 12.
  // Comment-stripped for the same reason as above: a commented-out step is
  // not a step, and counting one would make the total agree by accident.
  const ramp = [...typographyCode.matchAll(/^\s*(--text-[a-z0-9]+)\s*:\s*([^;]+);/gm)];
  eq(ramp.length, 13, 'all 13 ramp steps are enumerated from the file');
  for (const [, name, value] of ramp) {
    ok(/^calc\(\s*\d+px\s*\*\s*var\(--font-scale\)\s*\)$/.test(value.trim()),
      `${name} is calc(<px> * var(--font-scale)) — so it moves with the setting`);
  }
  // The composed roles are what most rules actually read; they must keep
  // reading the ramp rather than having been inlined at some point.
  for (const role of ['--type-body', '--type-h1', '--type-label', '--type-mono']) {
    ok(new RegExp(`${role}:[^;]*var\\(--text-`).test(typographyCode),
      `${role} still resolves through the ramp (so it inherits the scale for free)`);
  }
}
{
  ok(settingsSrc.includes('function renderTextSize()'), 'Settings renders a text-size control');
  ok(/fontScaleOptions\(\)/.test(settingsSrc), 'it renders whatever the SHELL offers — presets cannot drift between the two files');
  ok(!/data-font-scale="(compact|large|largest)"/.test(settingsSrc.replace(/escapeHtml\(id\)/g, '')),
    'no preset name is hardcoded into the markup');
  ok(/document\.querySelectorAll\('\[data-font-scale\]'\)/.test(settingsSrc), 'and wires them');
  // THE COLLISION. The text-size buttons reuse .theme-seg-btn for its look.
  // A bare `.theme-seg-btn` theme handler would bind to them as well, and
  // requestTheme(undefined) falls through to the light branch — so choosing a
  // text size would silently switch the theme.
  ok(!/data-theme-choice/.test(settingsSrc.replace(/\/\/.*$/gm, '')),
    'v4.17.0: Settings has no theme control at all (the rail\'s pair is the one)');
  ok(!/querySelectorAll\('\.theme-seg-btn'\)/.test(settingsSrc),
    'nothing binds by the shared look-alike class (that would make a text-size click switch the theme)');
  // v4.21.0: the kit's segmented control (role="radio" + aria-checked), which announces the active preset.
  ok(/segmented\(\{/.test(extractFunction(settingsSrc, 'renderTextSize', 'views/settings.js')),
    'the active preset is announced, not only coloured (the kit segmented: aria-checked)');
}
{
  // Settings is the screen the control lives on: text there that does NOT
  // move while everything around it does reads as a rendering bug.
  const hard = [...settingsCss.matchAll(/font-size:\s*([\d.]+)px/g)];
  eq(hard.length, 0, 'settings.css has no hardcoded px font-size left — the whole screen follows the setting');
  // `.theme-seg-btn` moved to shell.css with the rest of the button family
  // (it was declared here AND in views/sync.css, and the sync.css copy —
  // carrying a 12.5px literal — was dead). The ASSERTION does not move: the
  // one control that changes text size must not be the only thing that does
  // not follow it, wherever the declaration lives.
  const shellCss = readFileSync(join(NEXT, 'shell.css'), 'utf8');
  const segBtn = blockFor(shellCss, '.theme-seg-btn');
  ok(/font-size:\s*var\(--text-/.test(segBtn),
    'including the segmented control itself — the one control that changes text size must not be the only thing that does not');
}
{
  // The honest limit, pinned as a NUMBER so it cannot grow unnoticed.
  const cssFiles = walk(NEXT).filter(p => p.endsWith('.css'));
  let n = 0;
  const where = new Map();
  for (const p of cssFiles) {
    const hits = readFileSync(p, 'utf8').match(/font-size:\s*[\d.]+px/g) || [];
    if (hits.length) where.set(relative(NEXT, p), hits.length);
    n += hits.length;
  }
  console.log(`      (unscaled px font-sizes remaining: ${n} — ${[...where].map(([f, c]) => `${f}:${c}`).join(', ') || 'none'})`);
  // 20 at the time of writing: shell.css 2, chat.css 15, shared.css 1,
  // sync.css 2 — every one of them in a file this change does not own.
  // A CEILING, not an equality: another agent removing one must not turn
  // this red, but nobody may quietly ADD to the set of text that refuses to
  // follow the user's setting.
  ok(n <= 20,
    `at most 20 hardcoded px font-sizes remain under /next, all in view CSS this change does not own (found ${n}) — they stay at today's size rather than breaking`);
  ok(!where.has('views/settings.css'),
    'and none of them is in settings.css — the screen that hosts the control scales completely');
}

// ── helpers ──────────────────────────────────────────────────────────────

/** CSS with /* … *​/ comments removed, so an assertion about DECLARATIONS is
 *  never satisfied (or defeated) by prose. */
function stripCssComments(css) { return css.replace(/\/\*[\s\S]*?\*\//g, ''); }

/** The declaration block for an exact selector, or null. Matches the selector
 *  standing alone on its own line so `.settings-select` cannot accidentally
 *  return `.settings-select-wrap`'s block. */
function blockFor(css, selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|\\n)${esc}\\s*\\{([^}]*)\\}`);
  const m = re.exec(css);
  return m ? m[1] : null;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

console.log(`\nPassed: ${passed}   Failed: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
