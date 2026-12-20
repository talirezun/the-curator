/**
 * test-next-settings-default-section.js — OFFLINE suite, zero dependencies.
 *
 * Guards the fix for: Settings always mounted on "Providers & keys" instead
 * of "General", the first row in the sidebar. Both the macOS tray's
 * `Settings…` item and the in-app rail button resolve to the same
 * `navigate('settings')` -> `onEnter` -> `freshState()`, so there was ONE
 * cause with two symptoms: `freshState()`'s `section:` field was hardcoded to
 * `'providers'` ("matches the design prototype's default state" — a comment
 * justifying a value that had drifted from what the prototype actually
 * showed first), and `onEnter`'s mount-time prefetch
 * (`ensureSectionData('providers', mountToken)`) agreed with it. Two
 * hand-typed literals, in two places, that happened to agree with each other
 * but not with `SETTINGS_SECTIONS` — the array `renderSidebar` actually walks
 * to draw the rail in order, so General is first ON SCREEN and was never
 * first ON MOUNT.
 *
 * THE FIX is not "change 'providers' to 'general'" — a second hand-typed
 * literal is exactly how this drifted the first time, and a future reorder
 * of SETTINGS_SECTIONS would silently reopen the bug. Both sites now read
 * `SETTINGS_SECTIONS[0][0]`, so the landing section and the sidebar order
 * cannot disagree by construction.
 *
 * WHAT THIS SUITE MUST NOT DO: assert `state.section === 'general'` or
 * `argument === 'general'`. That is root cause 4 from
 * scripts/test-helpers/source-scan.js's own docblock — pinning a LITERAL that
 * happens to equal what the code currently computes proves nothing about
 * whether the code DERIVES it. Every assertion below reads
 * `SETTINGS_SECTIONS` out of the live file and compares against THAT, never
 * against a string retyped here.
 *
 * TECHNIQUE: the same brace-matched extraction + `new Function` execution
 * scripts/test-next-settings-scroll-and-scale.js and
 * scripts/test-next-loading-gate.js use, via the shared
 * scripts/test-helpers/source-scan.js helpers. `freshState()` is a pure
 * object literal (verified below — no free-variable calls in its body other
 * than the SETTINGS_SECTIONS lookup), so it is extracted and RUN for real.
 * `onEnter`'s mount-time prefetch call is scoped to `onEnter` specifically
 * (via `functionSource`, not a file-wide regex) so a same-named call
 * elsewhere in the file — `wireGlobalListeners`' section-switch handler also
 * calls `ensureSectionData(state.section, myMountToken)` — cannot stand in
 * for the mount-time one; its argument expression is then evaluated against
 * the real, extracted `SETTINGS_SECTIONS`, not retyped.
 */

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { stripComments, functionSource } from './test-helpers/source-scan.js';
// The REAL docs-link builder (see §6b). Imported rather than stubbed so a
// fold's "Read more in the guide" is proved to resolve through the frozen
// table in shared/docs-links.js, whose keys scripts/test-docs-links.js
// checks against the actual markdown headings in docs/.
import { docsLinkHtml } from '../src/public/next/shared/docs-links.js';
import { explainerHtml, explainerMark } from '../src/public/next/shared/explainer.js';
// The REAL sidebar kit, injected into the lifted `renderSidebar` below.
import { machineWord } from '../src/public/next/views/mcp-install.js';
import { renderSidebarHead, renderSidebarGroup, renderSidebarRow } from '../src/public/next/shared/sidebar.js';
import { proSwitchHtml } from '../src/public/next/shared/pro.js';
import { row as kitRowReal } from '../src/public/next/shared/row.js';
import { marker as markerReal } from '../src/public/next/shared/status.js';
import { segmented as segmentedReal } from '../src/public/next/shared/tabs.js';
import * as SETTINGS_MODEL from '../src/public/next/views/settings/model.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = join(ROOT, 'src/public/next');

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  \x1b[32m✓\x1b[0m ${label}`); }
  else { failed++; console.log(`  \x1b[31m✗ ${label}\x1b[0m`); }
}
function eq(a, b, label) { ok(a === b, `${label} (got ${JSON.stringify(a)}, expected ${JSON.stringify(b)})`); }

const settingsSrc = readFileSync(join(NEXT, 'views/settings.js'), 'utf8');
/** settings.js as the ENGINE reads it — every scan below reads THIS, not the
 *  raw file, so a deleted/changed line left behind as a `//` comment cannot
 *  satisfy a positive assertion (the lesson recorded at the top of
 *  test-next-settings-scroll-and-scale.js). */
const settingsCode = stripComments(settingsSrc);

// ── §0  Pull SETTINGS_SECTIONS out of the live file and execute it ────────
console.log('\n§0  SETTINGS_SECTIONS, extracted and executed (never retyped)');
const SECTIONS_SRC = /const SETTINGS_SECTIONS = \[[\s\S]*?\n\];/.exec(settingsCode);
ok(!!SECTIONS_SRC, 'SETTINGS_SECTIONS is found in views/settings.js');
const SETTINGS_SECTIONS = SECTIONS_SRC ? new Function(SECTIONS_SRC[0] + '\nreturn SETTINGS_SECTIONS;')() : null;
ok(Array.isArray(SETTINGS_SECTIONS) && SETTINGS_SECTIONS.length > 1,
  `SETTINGS_SECTIONS is a real array with more than one entry (${SETTINGS_SECTIONS ? SETTINGS_SECTIONS.length : 0} found) — a one-entry array could never expose a first-vs-default disagreement`);
eq(SETTINGS_SECTIONS[0][0], 'general',
  'sanity check on the fixture, not the fix: General really is the first row today (renderSidebar walks this same array in order to draw the rail)');

// ── §1  freshState()'s default section is DERIVED from the array ──────────
console.log("\n§1  freshState()'s mount-time default equals SETTINGS_SECTIONS[0][0]");
const freshStateSrc = functionSource(settingsCode, 'freshState');
ok(freshStateSrc !== null, 'freshState() is found in views/settings.js');
// CONTROL on the extraction itself: freshState() must be a pure object
// literal referencing only SETTINGS_SECTIONS, or "run it" below would either
// throw (safe) or silently depend on some OTHER free variable this suite
// never wires up (unsafe — a ReferenceError inside a try/catch would look
// like "it works" for the wrong reason). Scoped to freshState's own body via
// functionSource, so a call living in a sibling function cannot count.
ok(freshStateSrc !== null && !/[A-Za-z_$][A-Za-z0-9_$]*\s*\(/.test(freshStateSrc.replace(/^function freshState\s*\(\)\s*\{/, '')),
  'CONTROL: freshState() calls nothing else — it is a plain object literal, so executing it exercises exactly one free variable (SETTINGS_SECTIONS) and nothing this suite has not accounted for');
let defaultSection = null;
if (freshStateSrc) {
  const freshStateFn = new Function('SETTINGS_SECTIONS', freshStateSrc + '\nreturn freshState;')(SETTINGS_SECTIONS);
  const state = freshStateFn();
  defaultSection = state.section;
}
eq(defaultSection, SETTINGS_SECTIONS[0][0],
  'EXECUTED: the real freshState(), run for real, sets state.section to SETTINGS_SECTIONS[0][0] — derived from the array, not a hand-typed literal that happens to agree with it today');

// ── §2  onEnter's mount-time prefetch targets the SAME section ────────────
console.log('\n§2  onEnter\'s mount-time prefetch agrees with the default — the two sites that disagreed');
const onEnterSrc = functionSource(settingsCode, 'onEnter');
ok(onEnterSrc !== null, 'onEnter() is found (scoped extraction — a same-named ensureSectionData(...) call in wireGlobalListeners\' section-switch handler must not be able to stand in for this one)');
const PREFETCH_RE = /ensureSectionData\(([^,]+),\s*mountToken\)/;
const prefetchMatch = onEnterSrc ? PREFETCH_RE.exec(onEnterSrc) : null;
ok(!!prefetchMatch, 'onEnter() prefetches via ensureSectionData(<something>, mountToken) — the mount-time call this whole suite exists to pin');
let prefetchSection = null;
if (prefetchMatch) {
  // EXECUTE the real argument expression against the real, extracted array —
  // never a textual comparison of the two call sites' source strings, which
  // could be satisfied by two DIFFERENT hardcoded literals that happen to
  // read the same.
  prefetchSection = new Function('SETTINGS_SECTIONS', `return (${prefetchMatch[1]});`)(SETTINGS_SECTIONS);
}
eq(prefetchSection, SETTINGS_SECTIONS[0][0],
  'EXECUTED: the prefetch argument, evaluated for real, resolves to SETTINGS_SECTIONS[0][0]');
eq(prefetchSection, defaultSection,
  'AND the two sites agree with EACH OTHER — this is the actual shape of the bug: two independently-typed literals that agreed with each other while disagreeing with the sidebar order');

// ── §3  Anti-vacuity control: prove the check above can actually fail ─────
console.log('\n§3  CONTROL — the agreement check is capable of reporting a mismatch');
// The two assertions above cannot be trusted on their own: if `checkAgreement`
// always returned true, or if SETTINGS_SECTIONS/defaultSection/prefetchSection
// were all derived from the same expression by construction, every run would
// pass regardless of what the source says. This proves the comparison itself
// can fail, using a FABRICATED sections array whose first entry differs from
// what a (simulated) hardcoded default and prefetch would produce — exactly
// the historical shape: two literals ('providers') agreeing with each other
// while disagreeing with the array's real first entry ('zzz-mutated-first').
function checkAgreement(sections, actualDefault, actualPrefetch) {
  const expected = sections[0][0];
  return {
    expected,
    defaultMatches: actualDefault === expected,
    prefetchMatches: actualPrefetch === expected,
  };
}
// Positive control: the REAL values computed above must agree via this same
// function (proves checkAgreement is not simply always-false either).
const realCheck = checkAgreement(SETTINGS_SECTIONS, defaultSection, prefetchSection);
ok(realCheck.defaultMatches && realCheck.prefetchMatches,
  'CONTROL: checkAgreement reports a MATCH on the real, unmutated values — so a false-negative in §1/§2 above is not being masked by an always-red comparator');
// Negative control: a fabricated array whose first entry does not match two
// literals that agree with each other but not with it.
const fabricatedSections = [['zzz-mutated-first', 'Mutated', ''], ...SETTINGS_SECTIONS.slice(1)];
const mismatchCheck = checkAgreement(fabricatedSections, 'providers', 'providers');
ok(mismatchCheck.defaultMatches === false,
  'CONTROL: checkAgreement reports a MISMATCH when the (simulated) default disagrees with the fabricated array\'s first entry — proving §1\'s assertion is capable of failing, not just capable of passing');
ok(mismatchCheck.prefetchMatches === false,
  'CONTROL: …and likewise for the prefetch side — proving §2\'s assertion is capable of failing');
// And a control on the control: two literals that DO agree with a fabricated
// array's first entry must still report a match, so this isn't a comparator
// that only ever says "mismatch".
const agreeingCheck = checkAgreement(fabricatedSections, 'zzz-mutated-first', 'zzz-mutated-first');
ok(agreeingCheck.defaultMatches && agreeingCheck.prefetchMatches,
  'CONTROL: …and reports a MATCH when the values genuinely agree with a different (fabricated) first entry — the comparator is not simply always-false');

// ── §4  THE ORDER OF THE ROWS (v3.49.0) ──────────────────────────────────
console.log('\n§4  THE SIDEBAR ORDER — deliberately pinned, and here is why');
// ─────────────────────────────────────────────────────────────────────────
// UNTIL v3.49.0 NOTHING PINNED THE ORDER, only that General was first. The
// rail ran General -> Providers -> MCP -> Health -> Knowledge base, which was
// the order the sections happened to be BUILT in, and a power user's report
// was that the thing he came back for most — Software update — was at the
// bottom of the screen.
//
// The order is now by how often a person returns to a section, and this
// section EXISTS TO STOP A REVERT: re-sorting this array back into build
// order is not a tidy-up, it is the defect. If a future release genuinely
// re-decides the order, this block is the place to record that decision —
// change it deliberately, with the reason, rather than deleting it to go
// green.
//
// THE ONE THING THAT IS NOT HERE: a "Software update" row. It is a BLOCK
// inside General (the first one — see renderGeneral), not a section, because
// it is a multi-state panel that shares state.version and the install-mode
// capability with the rest of General, and the sidebar footer's "Updates"
// button already lands on it. §5 pins that it is General's first block, so
// the two halves of this decision cannot drift apart.
// v3.76.0: Trash joins LAST — a place you go to after a delete, not a setting.
// v4.6.0 (P5-D1/D2): the five TABS, in the same order; `health` is no longer
// a place — Health & scan limits is AI model & keys › Spending limits.
// v4.17.0 (owner A8): the Agents tab (`mcp`) left — connecting is Setup's.
const EXPECTED_ORDER = ['general', 'providers', 'storage', 'trash'];
const actualOrder = SETTINGS_SECTIONS.map(([id]) => id);
ok(JSON.stringify(actualOrder) === JSON.stringify(EXPECTED_ORDER),
  `the rail is ordered by how often a section is returned to: ${EXPECTED_ORDER.join(' -> ')} (got ${actualOrder.join(' -> ')})`);
ok(!actualOrder.includes('mcp'),
  'no Agents tab (v4.17.0, owner A8: Settings keeps preferences only; Setup › Connect your AI agent connects)');
// RETIRED by name (v4.6.0): "Health & scan limits is the last SETTING" — it
// is not a tab; its door resolves to Spending limits (test-settings-page §2).
ok(!actualOrder.includes('health'), 'Health & scan limits is not a tab of its own (P5-D2: Spending limits, on AI model & keys)');
ok(actualOrder.indexOf('trash') === actualOrder.length - 1,
  'Trash is last of all (v3.76.0) — visited after a delete, never to set anything');

// RETIRED BY NAME (v4.6.0 fix round, audit minor 10 — the sidebar body was
// removed; Settings has had no sidebar since P5-D1 and the tabs are drawn
// from SETTINGS_SECTIONS through the tab strip, pinned by
// scripts/test-settings-page.js §1 and test-settings-behaviour.js §A):
//   "Agents' hint on darwin: \"Whether your agents reach your knowledge\""
//   "on win32: the same words, no \"this Mac\""
//   "before the platform is known: the same words"
//   "CONTROL: the rendered rail really was parsed — …"
//   "EXECUTED: renderSidebar paints the rows in that order (…)"
// What renderSidebar paints NOW is pinned in §5 below (an empty, hidden shell).
const renderSidebarSrc = functionSource(settingsCode, 'renderSidebar');
ok(renderSidebarSrc !== null, 'renderSidebar() is found in views/settings.js');

// A REORDER MUST NOT ORPHAN A SECTION. renderMain dispatches by id with a
// final `else`, so order cannot break it — but a row whose id no arm names
// and which is not the fallback would render the fallback's body under
// someone else's title, silently.
const renderMainSrc = functionSource(settingsCode, 'renderMain');
ok(renderMainSrc !== null, 'renderMain() is found');
if (renderMainSrc) {
  // v4.6.0: renderMain dispatches on the resolved `tab`.
  const named = new Set([...renderMainSrc.matchAll(/\btab === '([a-z]+)'/g)].map((m) => m[1]));
  const unnamed = actualOrder.filter((id) => !named.has(id));
  ok(unnamed.length === 1,
    `exactly one section id is unnamed in renderMain and therefore takes the final else (found: ${unnamed.join(', ') || 'none'}) — two would mean one section renders another's body`);
  ok(named.size + 1 === SETTINGS_SECTIONS.length,
    `CONTROL: every row has a body — ${named.size} explicit arms + 1 fallback for ${SETTINGS_SECTIONS.length} rows`);
}

// ── §5  SOFTWARE UPDATE IS GENERAL'S FIRST BLOCK (v3.49.0) ────────────────
console.log('\n§5  Software update opens the General section');
// ─────────────────────────────────────────────────────────────────────────
// The other half of §4's decision, and the half the report was actually
// about. Asserted by POSITION inside renderGeneral's own body — a substring
// check would have been green throughout the defect, because the block was
// always present, just third.
//
// The block's CONTENTS are not asserted here: its copy, its buttons and its
// phase ring are pinned by scripts/test-update-in-app.js and
// scripts/test-update-installer.js, and nothing about them changed.
const renderGeneralSrc = functionSource(settingsCode, 'renderGeneral');
ok(renderGeneralSrc !== null, 'renderGeneral() is found');
if (renderGeneralSrc) {
  const iUpdates = renderGeneralSrc.indexOf('id="block-updates"');
  // v4.21.0: Appearance is one card of kit rows, opened by renderTextSize().
  const iGroup = renderGeneralSrc.indexOf('renderTextSize()');
  const iCheck = renderGeneralSrc.indexOf('btn-run-quick-check');
  // v4.17.0 (owner A8): no Show Setup block — the rail's Setup entry is one press away.
  ok(renderGeneralSrc.indexOf('btn-show-setup-guide') === -1, 'no Show Setup block on General (v4.17.0)');
  ok(iUpdates >= 0 && iGroup >= 0 && iCheck >= 0,
    `CONTROL: all three of General's blocks were located (${iUpdates}/${iGroup}/${iCheck}) — a missing one would make the comparisons below vacuous`);
  ok(iUpdates < iGroup, 'Software update comes BEFORE the appearance group — the reported defect');
  ok(iUpdates < iCheck, '…and before System check');
  ok(renderGeneralSrc.indexOf('id="block-updates"', iUpdates + 1) === -1,
    'there is exactly one update block — it was MOVED, not copied');
}

// ── §6  GENERAL IS FOUR UNNUMBERED BLOCKS, AND THE LEDES ARE SHORT ────────
console.log('\n§6  General uses settingsBlock, and no lede runs past 13 words');
// ─────────────────────────────────────────────────────────────────────────
// §5 above pins the ORDER of the four blocks. This pins the SHAPE they now
// have, and it is driven rather than grepped: renderGeneral is lifted out of
// the live file with its own helpers and EXECUTED against a stub state, so
// "the lede is at most twenty words" is measured on the string a user is
// served, not on a source literal that a later concatenation could lengthen.
//
// WHY A WORD COUNT IS A GUARD AT ALL. The pattern this release applies is a
// bold title, a lede of at most twenty visible words, and everything longer
// behind the ⓘ or deleted. A word count is the only part of that which a
// machine can check, and it is exactly the part that rots: the four blocks
// here opened with 29, 55, 29 and 25 words respectively, none of which was
// written as a paragraph — each grew one clarifying clause at a time.
{
  /** Brace-matched function source, from the COMMENT-STRIPPED file so a
   *  deleted call left behind as `// …` cannot satisfy anything below. */
  function fnSrc(name) {
    const m = new RegExp(`(?:^|\\n)function ${name}\\s*\\(`).exec(settingsCode);
    if (!m) throw new Error(`§6: function ${name} not found`);
    const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
    let i = settingsCode.indexOf('{', settingsCode.indexOf('(', start)), depth = 0;
    for (; i < settingsCode.length; i++) {
      if (settingsCode[i] === '{') depth++;
      else if (settingsCode[i] === '}') { depth--; if (depth === 0) { i++; break; } }
    }
    const out = settingsCode.slice(start, i);
    if (!/\n\}$/.test(out)) throw new Error(`§6: function ${name} desynced`);
    return out;
  }
  function constSrc(re, what) {
    const m = re.exec(settingsCode);
    if (!m) throw new Error(`§6: ${what} not found`);
    return m[0];
  }

  // ── 6a  THE SOURCE-LEVEL HALF ──────────────────────────────────────────
  const gsrc = functionSource(settingsCode, 'renderGeneral');
  ok(gsrc !== null, 'renderGeneral() is found');
  const nullBlocks = (gsrc.match(/settingsBlock\(null,/g) || []).length;
  ok(nullBlocks >= 3,
    `renderGeneral composes at least three settingsBlock(null, …) blocks (found ${nullBlocks}) — the same ` +
    'component Providers & keys uses, and `null` because none of General\'s is step 1 of anything');
  ok(!/class="settings-section"/.test(gsrc),
    'and it concatenates them BARE, with no .settings-section wrapper — that wrapper is `display: flex; ' +
    'gap: 24px` and the blocks already carry a 24px margin, so keeping both would put 73px between them');
  ok(!/settingsBlock\([0-9]/.test(gsrc),
    'no block here is numbered — a numeral would claim a reading order this section does not have');

  // ── 6b  EXECUTED ───────────────────────────────────────────────────────
  // Only the four functions whose OUTPUT is being measured are lifted;
  // everything else is a stub passed in by name, so an unlisted collaborator
  // is a named ReferenceError here rather than a wrong answer in the app.
  const pieces = [
    // v3.71.1: TX_INFO_GLYPH, UPDATE_RECOVERY_INFO(_INSTALLER) and the local
    // infoMark are gone from settings.js — every ⓘ is the REAL shared
    // explainer kit, injected below as `explainerMark`.
    constSrc(/const BACKGROUND_MODE_LABELS = \{[\s\S]*?\n\};/, 'BACKGROUND_MODE_LABELS'),
    constSrc(/const BACKGROUND_MODE_WORDS_WIN32 = \{[\s\S]*?\n\};/, 'BACKGROUND_MODE_WORDS_WIN32'),
    constSrc(/const BACKGROUND_MODE_LABELS_WIN32 = \{[\s\S]*?\n\};/, 'BACKGROUND_MODE_LABELS_WIN32'),
    constSrc(/const MENU_BAR_FAIL_NOTE = '[^\n]*';/, 'MENU_BAR_FAIL_NOTE'),
    constSrc(/const UPDATE_MARK = Object\.freeze\(\{[\s\S]*?\n\}\);/, 'UPDATE_MARK'),
    fnSrc('settingsBlock'), fnSrc('installUpdateStyle'), fnSrc('backgroundModeFacts'), fnSrc('switchHtml'),
    fnSrc('renderTextSize'), fnSrc('renderBackgroundMode'), fnSrc('renderBackgroundModeAfter'), fnSrc('renderGeneral'),
  ].join('\n\n');

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const STUBS = {
    escapeHtml: esc,
    // THE REAL ONE, imported at the top of this file — not a stub. A fold that
    // promises "Read more in the guide" and emits a dead href is the rot
    // shared/docs-links.js exists to prevent, and docsUrl() THROWS on a key
    // that is not in its table, so a typo reds this suite here.
    docsLinkHtml,
    // THE REAL explainer kit (import-free, headless): an unknown key THROWS,
    // so a typo'd block key reds this suite here.
    explainerMark,
    explainerHtml,
    icon: () => '<svg aria-hidden="true"></svg>',
    proSwitchHtml, // v4.2 — the REAL switch, so the Pro block renders as shipped
    PRO_SWITCH_HINT: SETTINGS_MODEL.PRO_SWITCH_HINT, // v4.6.0 — the hint is views/settings/model.js's
    currentTheme: () => 'dark',
    currentFontScale: () => 'default',
    fontScaleOptions: () => [['compact', 'Compact', 'More on screen'], ['default', 'Default', 'The default size']],
    updatesAreBusy: () => false,
    renderUpdateStatus: () => '<div class="upd-status"></div>',
    renderQuickSummary: () => '',
    renderLiveConfirm: () => '',
    renderLiveResult: () => '',
    // v4.21.0: the kit parts the rows are built from — the REAL ones.
    kitRow: kitRowReal,
    marker: markerReal,
    segmented: segmentedReal,
    browserPlatform: () => 'darwin',
    errorDetailHtml: () => '',
  };
  const BASE = {
    quick: null, live: null, liveConfirmOpen: false, quickLoading: false,
    updateChecking: false,
    config: { backgroundModes: ['window', 'tray', 'tray-only'], backgroundMode: 'tray' },
    version: { version: '9.9.9' },
  };
  function renderWith(state, updaterAttached) {
    const names = [...Object.keys(STUBS), 'state', 'inAppUpdate', 'updaterAttached'];
    const vals = [...Object.keys(STUBS).map((k) => STUBS[k]), state, null, updaterAttached];
    return new Function(...names, pieces + '\nreturn renderGeneral;')(...vals)();
  }

  // THE THREE INSTALL MODES. The update lede forks on them, so a count taken
  // in one mode says nothing about the other two — and the longest of the
  // three paragraphs this replaced (43 words) was the one only a packaged
  // build with no attached updater ever saw.
  const INSTALLER = { ...BASE, version: { version: '9.9.9', capabilities: { updateStyle: 'download-installer' } } };
  const MODES = [
    ['git checkout', BASE, null],
    ['packaged, updater attached', INSTALLER, true],
    ['packaged, no updater', INSTALLER, false],
  ];
  const stripTags = (h) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  let rendered = null, worst = 0, ledesSeen = 0, renderErr = null;
  for (const [label, st, attached] of MODES) {
    let html = '';
    try { html = renderWith(st, attached); } catch (e) { renderErr = `${label}: ${e && e.message}`; }
    ok(renderErr === null, `renderGeneral runs for "${label}"${renderErr ? ` — it does not: ${renderErr}` : ''}`);
    if (renderErr) break;
    if (label === 'git checkout') rendered = html;
    const ledes = [...html.matchAll(/<p class="settings-job-lede settings-block-lede">([\s\S]*?)<\/p>/g)]
      .map((m) => stripTags(m[1]));
    // v4.6.0 fix round (screen review 4): Pro is a row in Appearance — four
    // ledes (retired by name: "five ledes, one per block (v4.2: + Pro mode)").
    // v4.17.0 (owner A8): three — the Setup block and the Pro row left (retired by name: "four ledes, one per block").
    // v4.21.0 (owner-approved redesign): NO lede — a section is a heading and
    // one card of rows; what a lede said is the heading's ⓘ or a row's meta.
    // (Retired by name: "renders three ledes, one per block (no Setup block, no Pro row)",
    // the 13-word ceiling and "CONTROL: nine ledes were actually measured".)
    eq(ledes.length, 0, `"${label}" renders no lede: a heading and one card of rows`);
    ledesSeen += (html.match(/class="settings-job-title"/g) || []).length;
  }
  ok(ledesSeen === 9, `CONTROL: three section headings (This app, Appearance, Checks) were rendered in each of the three modes (got ${ledesSeen})`);
  console.log(`      (longest lede across all three install modes: ${worst} words)`);

  // ── 6c  THE FAILURE-MODE SENTENCE IS NOT BEHIND A CLICK ────────────────
  // v3.16.1: a warning behind a click is not a warning. Three separate things
  // can eat a new menu bar icon on a modern Mac and macOS gives an app no way
  // to find out which, so the setting says so itself — VISIBLY, whenever the
  // icon is on. Everything neutral about the same control moved under the
  // Appearance block's ⓘ in this release, which is exactly the edit that could
  // take this with it by accident.
  const NEEDLE = 'If the icon does not appear';
  /** Remove every balanced <div …> subtree whose opening tag matches `startRe`. */
  function dropSubtrees(html, startRe) {
    let out = html, guard = 0, removed = 0;
    while (guard++ < 50) {
      const m = new RegExp(startRe).exec(out);
      if (!m) break;
      const scan = /<div\b|<\/div>/g;
      scan.lastIndex = m.index;
      let depth = 0, end = -1, t;
      while ((t = scan.exec(out)) !== null) {
        if (t[0] === '</div>') { depth--; if (depth === 0) { end = t.index + t[0].length; break; } }
        else depth++;
      }
      if (end === -1) break;
      out = out.slice(0, m.index) + out.slice(end);
      removed++;
    }
    return { out, removed };
  }
  if (rendered) {
    ok(rendered.includes(NEEDLE),
      'with the menu bar icon ON, the failure-mode sentence is in the rendered HTML');
    const iconOff = renderWith({ ...BASE, config: { backgroundModes: ['window', 'tray', 'tray-only'], backgroundMode: 'window' } }, null);
    ok(!iconOff.includes(NEEDLE),
      'CONTROL: and it is absent with the icon OFF, so the assertion above is about the ON state and not about the string existing');

    const folds = dropSubtrees(rendered, '<div class="settings-block-info">');
    const panels = dropSubtrees(folds.out, '<div class="tx-vh-panel"');
    ok(folds.removed + panels.removed >= 4,
      `CONTROL: the fold remover really removed something (${folds.removed} info wrappers + ${panels.removed} loose panels) — ` +
      'without this, "the sentence survived" would be satisfied by a remover that does nothing');
    // v3.71.1: a fold's guide link is now the explainer's guide card
    // (`xp-guide`), not a "Read more in the guide" sentence.
    ok(/class="xp-guide"/.test(rendered) && !/class="xp-guide"|data-explainer=/.test(panels.out),
      'CONTROL: …and what it removed was the folds — every explainer (and its guide card) is gone from the remainder');
    ok(panels.out.includes(NEEDLE),
      'the failure-mode sentence SURVIVES the removal of every fold and hidden panel — it is on screen, not behind the ⓘ');
    // ANCHORED INSIDE A TAG. A bare /\shidden/ also matches the sentence's own
    // prose — "filed into a hidden section by a menu bar organiser" — so the
    // first draft of this line went red on the very string it is guarding.
    ok(!/<[^>]*\shidden[\s>]/.test(panels.out),
      'and nothing else in General is emitted with a hidden ATTRIBUTE, so there is no second place the sentence could have been parked');
    // The per-mode consequence line is the other thing the design pass was
    // told to keep visible. It is generated from BACKGROUND_MODE_LABELS, so
    // pinning the table's own second column keeps this honest.
    // RETIRED BY NAME (v4.6.0 fix round, screen review 5): "and so does the
    // ACTIVE mode's consequence line" — the Menu bar icon is ONE row whose
    // switch states the mode; the per-mode sentence is drawn only for the
    // segmented fallback (N modes). Its absence with the switch is pinned:
    ok(!panels.out.includes('A menu bar icon, alongside the Dock icon. It says what needs you'),
      'with the switch (one row), the per-mode consequence line is not a fourth stacked line');
  }
}

// ═════════════════════════════════════════════════════════════
console.log('\n§5  THE SIDEBAR IS THE APP’S ONE SIDEBAR (v3.65.0)');
// ═════════════════════════════════════════════════════════════
//
// EXECUTED against the REAL component, on the same lifted `renderSidebar` §4
// runs, because what the maintainer reported is a rendered thing: *"the same
// goes for the Settings sidebar: follow the Domains pattern — use the Updates
// button, put it on top in the same design as Domains ... if I select General
// I get a violet line on the left; we don\u2019t get this in Domains or Context
// ... we don\u2019t need this line."*
{
  // RETIRED BY NAME (v4.6.0 fix round, audit minor 10): the old sidebar's
  // body, its Updates button and its three `.settings-nav-row` state rules
  // were removed (Settings has no sidebar since P5-D1). Retired with it:
  //   "UPDATES IS THE TOP SECONDARY — …", "…ON TOP: …", "…and it has LEFT the
  //   footer, …", "…exactly alone: …", "the selected row is the FILLED row —
  //   …", "…exactly one of them", "…with no edge element of any kind in the
  //   markup (R10)", "both names ride the same element: `…`" (×4),
  //   "the dot, the figure and the age line are OMITTED, not rendered empty",
  //   ".settings-nav-row:hover/.active/:active takes the ALPHA OVERLAY …" (×3),
  //   "…and `.active` is declared AFTER `:hover`, …", "…and this file declares
  //   NO box for the row any more …", "a secondary with NO primary above it
  //   takes no top margin …".
  // v4.6.0: the first-run doors press the TABS (the Setup release: Setup's
  // "Add an API key" presses the AI model & keys tab; its Connect step is
  // inside the panel, so the Agents-tab door retired with views/onboarding.js).
  ok(/getElementById\('stt-tab-providers'\)/.test(readFileSync(join(NEXT, 'views/setup/wire.js'), 'utf8')),
    'views/setup/wire.js presses the AI model & keys TAB (the rail rows are gone from the screen)');
  {
    // What renderSidebar paints: an empty, hidden shell (executed).
    let shell = '';
    new Function('state', 'setSidebar', 'lastSidebarHtml', renderSidebarSrc + '\nreturn renderSidebar;')(
      { section: 'general' }, (h) => { shell = h; }, null)(1);
    ok(/aria-hidden="true"/.test(shell) && !/settings-nav-row|settings-updates-btn|data-section=/.test(shell),
      'Settings ships with no sidebar (P5-D1): the column is an empty, hidden shell — no rows, no Updates button');
  }
  const css = readFileSync(join(NEXT, 'views/settings.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/\.settings-nav-row|\.settings-sidebar-footer|\.settings-restart-flag|cur-sb-secondary/.test(css),
    'the dead sidebar rules are gone from views/settings.css (audit minor 10)');

  // (2) shared/monitor.css stacks a line into one column below 640px but keeps
  // `white-space: nowrap` on the key — correct while the key is the stable
  // left column of a two-column grid, pointless once there is no second
  // column. Measured at 568: "Last session start" is 133px in a 110px track,
  // and the line, the list and the block each reported an overflow that main
  // did not have.
  // v3.89.0: promoted into the monitor kit as the identifier-keys option
  // (`keys: 'identifier'`), which the MCP page's monitors now pass.
  const monCss = readFileSync(join(ROOT, 'src/public/next/shared/monitor.css'), 'utf8');
  ok(/@media\s*\(max-width:\s*640px\)\s*\{[^}]*\.cur-mon-ident\s+\.cur-mon-key[^{]*\{[^}]*white-space:\s*normal/.test(monCss),
    'the session monitor\u2019s captions may WRAP once the pair has stacked \u2014 the monitor kit\u2019s '
    + 'identifier-keys option, which the MCP page passes');
}

console.log(`\nPassed: ${passed}   Failed: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
