/**
 * test-next-sync-spin.js — OFFLINE suite for the Sync view's "Back up now"
 * refresh icon.
 *
 * Reported directly: clicking "Back up now" changes the button LABEL to
 * "Backing up…" but the refresh icon beside it stayed perfectly still — no
 * signal that anything was in flight beyond the text. Fixed in
 * views/sync.js (renderConfigured) + views/sync.css by wrapping the icon
 * in a `.sync-now-icon` span and toggling an `.is-spinning` class on it
 * from the SAME `acting === 'sync'` condition that already drives the
 * label text, reusing tokens/motion.css's `curator-spin` keyframe at the
 * same 1.15s cadence as shared/progress-ring.css's `.pring-orbit` (one
 * spin speed in the app, not two nearly-identical ones).
 *
 * ── WHY THIS FILE EXISTS SEPARATELY FROM test-next-reduced-motion.js ────
 * That suite already covers, MECHANICALLY, that `.sync-now-icon.is-spinning
 * svg`'s hardcoded `1.15s` duration is neutralized by a same-file, same-
 * selector `prefers-reduced-motion: reduce` rule that itself sets
 * `animation` — it walks the whole /next tree and would fail if this rule
 * were ever removed or defeated. What it does NOT check is the JS half:
 * that the class is actually wired to the real in-flight state, on the
 * right button, and only while genuinely syncing. That is what this file
 * behaviourally verifies, by extracting and running the REAL functions
 * from views/sync.js (brace-matched, `new Function`, the technique
 * scripts/test-next-onboarding.js and scripts/test-next-progress-ring.js
 * already use) rather than re-reading the source with a regex.
 *
 * `icon` and `escapeHtml` are ALSO extracted from the real app.js (not
 * hand-written stand-ins), so the HTML this suite inspects is the exact
 * markup the button would carry in the running app, byte for byte.
 *
 * ── COVERED, behaviourally ────────────────────────────────────────────
 *   §1 idle: no `.sync-now-icon` class, no `is-spinning`, label "Back up now".
 *   §2 mid-sync (`state.acting = 'sync'`): `is-spinning` present, label
 *      "Backing up…", and the icon is INSIDE the #btn-sync-now button (never
 *      a sibling element that merely looks adjacent).
 *   §3 mid-push / mid-pull (`state.acting = 'push'|'pull'`): the "Back up now"
 *      icon does NOT spin — this button's icon reflects THIS button's own
 *      in-flight request, never another button's.
 *   §4 after settling (`state.acting = null`, mirroring onAction()'s
 *      finally-block reset): spinning stops — the class is DERIVED from
 *      state on every render, not a one-way flag some other code has to
 *      remember to clear.
 *   §5 the icon SVG itself still renders (never swallowed by the wrapper).
 *
 * ── COVERED as a source-level guard, stated as such ──────────────────
 *   §6 `onAction()` calls `render(token)` immediately after setting
 *      `state.acting = kind` and again after clearing it in `finally` — so
 *      the spin both starts and stops through the same repaint path this
 *      suite exercises, on every exit (success AND error), not just the
 *      happy path. Verified by reading the real onAction() source rather
 *      than re-running it (it performs a real fetch()).
 *
 * Zero dependencies — node: builtins only, no browser, no DOM, no network.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
// Phase 5 (CONTRACT-sync-v480): renderConfigured draws the page from the kit
// through two namespaces (views/sync/{model,page}.js) and a few kit helpers;
// they are injected REAL into the lifted body below, as the monitor was.
import './test-helpers/format-globals.js';
import * as SM from '../src/public/next/views/sync/model.js';
import * as SP from '../src/public/next/views/sync/page.js';
import { activeTab } from '../src/public/next/shared/tabs.js';
import { domainIdentityClass } from '../src/public/next/shared/sidebar.js';
import { deletionCardHtml } from '../src/public/next/shared/sync-deletion-card.js';
import { isCatalogueCode } from '../src/public/next/shared/user-errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const syncSrc = readFileSync(path.join(ROOT, 'src/public/next/views/sync.js'), 'utf8');
const syncCss = readFileSync(path.join(ROOT, 'src/public/next/views/sync.css'), 'utf8');
const appSrc = readFileSync(path.join(ROOT, 'src/public/next/app.js'), 'utf8');

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
}
function section(t) { console.log(`\n${t}`); }

// ── Brace-matched extraction (same technique as test-next-onboarding.js
// and test-next-progress-ring.js) ─────────────────────────────────────────
function extractFunction(src, name, fileLabel) {
  const marker = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(src);
  if (!m) throw new Error(`extractFunction: "${name}" not found in ${fileLabel}`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);

  let p = src.indexOf('(', start);
  if (p === -1) throw new Error(`extractFunction: "${name}" has no parameter list`);
  let parenDepth = 0;
  for (; p < src.length; p++) {
    if (src[p] === '(') parenDepth++;
    else if (src[p] === ')') { parenDepth--; if (parenDepth === 0) { p++; break; } }
  }
  let i = src.indexOf('{', p);
  if (i === -1) throw new Error(`extractFunction: "${name}" has no body`);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const extracted = src.slice(start, i).replace(/^export\s+/, '');
  if (!/\n\}$/.test(extracted)) {
    throw new Error(`extractFunction: "${name}" extraction does not end at a top-level closing brace — the matcher desynced (${fileLabel})`);
  }
  return extracted;
}

// Brace-matched, for `const X = { ... };` and simple `const X = '...';`
// alike — icon() depends on app.js's ICON_BODY table (no line-ending-`;`
// extractor can cross that many lines safely) and MISSING_ICON_BODY.
function extractObjectOrSimpleConst(src, name, fileLabel) {
  const marker = new RegExp(`(?:^|\\n)const ${name} =\\s*`);
  const m = marker.exec(src);
  if (!m) throw new Error(`extractObjectOrSimpleConst: "${name}" not found in ${fileLabel}`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  const valueStart = start + (m[0].length - (m[0].startsWith('\n') ? 1 : 0));
  if (src[valueStart] === '{') {
    let depth = 0, i = valueStart;
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
    }
    const semi = src.indexOf(';', i);
    if (semi === -1) throw new Error(`extractObjectOrSimpleConst: "${name}" object has no terminating ";" (${fileLabel})`);
    return src.slice(start, semi + 1);
  }
  // Simple value: up to the first line-ending ';'.
  const re = new RegExp(`(?:^|\\n)const ${name} =[\\s\\S]*?;[ \\t]*\\n`, 'm');
  const mm = re.exec(src);
  if (!mm) throw new Error(`extractObjectOrSimpleConst: simple "${name}" not found in ${fileLabel}`);
  return mm[0].trim();
}

// ── Assemble a sandbox from REAL views/sync.js functions + REAL app.js
// helpers. Everything renderConfigured() can reach at runtime — including
// `state` itself — is the genuine implementation; nothing here is a
// hand-written stand-in for view logic. ───────────────────────────────────
const SYNC_FNS = [
  'freshState', 'renderConfigured', 'renderDisconnect',
  'formatSyncTime', 'crossWriteBusy', 'activeWriteInfo', 'crossWriteTitle',
  // v3.72.1
  'sharedBrainRowLines',
  // 2026-11-19: the error detail line and Replace token
  'syncErrorHtml', 'tokenErrorCodes', 'tokenPanelOpen', 'renderTokenPanel',
  // v4.5.1: a page painted from the last visit's read says it is checking.
  'checkingNoteHtml',
  // Phase 5: the page's own parts.
  'errorHtml', 'syncNowButtonHtml', 'runButtonsHtml', 'syncMenuCfg', 'filesRegionHtml', 'splitDetail',
  // Sync fix round: the figure marks and the failed status read.
  'checkingFigureHtml', 'statusReadFailedHtml',
];
const APP_FNS = ['icon', 'escapeHtml'];

const sandboxSrc =
  // Stand-ins ONLY for what is out of scope here: the write-gate reader
  // (held at "nothing is busy"), the backup report (its own suite), the Pro
  // switch (held at Simple; the Pro layout is test-sync-behaviour.js's), the
  // listbox trigger (shared/listbox.js needs a browser) and the machine word.
  `function isAnyWriteBusy() { return false; }\n` +
  `function getDomainWriteLabel() { return null; }\n` +
  `function backupReportHtml() { return ''; }\n` +
  // v4.12.0: the this-computer line (its own suite, test-computer-name-drawer)
  // and the report's warnings (test-sync-behaviour) are out of scope here.
  `function backupWarningsHtml() { return ''; }\n` +
  `function thisComputerLine() { return ''; }\n` +
  `function isPro() { return false; }\n` +
  `function thisMachine() { return 'Mac'; }\n` +
  `function renderListboxHtml(cfg) { return '<button id="' + cfg.id + '">···</button>'; }\n` +
  extractObjectOrSimpleConst(appSrc, 'ICON_BODY', 'app.js') + '\n' +
  extractObjectOrSimpleConst(appSrc, 'MISSING_ICON_BODY', 'app.js') + '\n' +
  APP_FNS.map((n) => extractFunction(appSrc, n, 'app.js')).join('\n\n') + '\n' +
  extractObjectOrSimpleConst(syncSrc, 'SPLIT_TITLE', 'views/sync.js') + '\n' +
  extractObjectOrSimpleConst(syncSrc, 'SM_BACK_UP_NOW', 'views/sync.js') + '\n' +
  SYNC_FNS.map((n) => extractFunction(syncSrc, n, 'views/sync.js')).join('\n\n') + '\n' +
  `let state = freshState();\n` +
  `return { state, renderConfigured, freshState };\n`;

const sandbox = new Function('SM', 'SP', 'activeTab', 'domainIdentityClass', 'deletionCardHtml', 'isCatalogueCode', sandboxSrc)(
  SM, SP, activeTab, domainIdentityClass, deletionCardHtml, isCatalogueCode);
const { state, renderConfigured, freshState } = sandbox;

// A minimal, realistic `status` payload — the same shape GET /api/sync/status
// returns, per this view's own header comment.
const statusFixture = { repoUrl: 'https://github.com/example/knowledge-base', lastSync: null, changesCount: 3 };

function extractButton(html, id) {
  // The button is self-closing-free HTML built by string concatenation, so
  // a simple "from <button ... id="X" to the matching </button>" slice is
  // exact for this markup (no nested <button> anywhere in this view).
  const openIdx = html.indexOf('id="' + id + '"');
  ok(openIdx !== -1, `#${id} is present in the rendered markup`);
  if (openIdx === -1) return '';
  const tagStart = html.lastIndexOf('<button', openIdx);
  const closeIdx = html.indexOf('</button>', openIdx);
  return html.slice(tagStart, closeIdx + '</button>'.length);
}

section('0. v4.5.1 — a page painted from a kept read says it is checking');
{
  Object.assign(state, freshState());
  const fresh = renderConfigured(statusFixture);
  ok(!/sync-checking/.test(fresh) && !/checking…/.test(fresh), 'a page from a CURRENT read carries no checking mark');
  Object.assign(state, freshState(), { revalidating: true });
  const kept = renderConfigured(statusFixture);
  // Phase 5: the counts are the ONE status sentence now; the mark follows it
  // inside the same paragraph (shared/object-page.js `statusMark`).
  const note = (kept.match(/<p class="kit-op-status">([\s\S]*?)<\/p>/) || [, ''])[1];
  // v4.12.0 (C-11): the sentence is the Backup headline ("3 changes" + " on
  // this computer are not backed up."); the mark still follows it.
  ok(/3 changes<\/span><span class="syn-head-rest"> on this computer are not backed up\.<\/span><span class="sync-checking"> \u2014 checking\u2026<\/span>$/.test(note),
    'a page painted from the KEPT read says "— checking…" right after the counts in its status sentence, from its first paint (the old count is never shown as current)');
  // Final round (re-audit open 1/3, x6): the mark is drawn HELD until the
  // view's 150 ms timer sets checkingShown; the stylesheet keeps a held mark
  // invisible and shows it only by that state, the same under reduced motion.
  Object.assign(state, freshState(), { revalidating: true, checkingShown: true });
  ok(/<span class="sync-checking is-shown"> \u2014 checking\u2026<\/span>/.test(renderConfigured(statusFixture)), 'after the hold the mark is drawn shown (is-shown), so a repaint keeps it shown');
  {
    const css = syncCss.replace(/\/\*[\s\S]*?\*\//g, '');
    const held = /\.sync-checking\s*\{([^}]*)\}/.exec(css);
    const shown = /\.sync-checking\.is-shown\s*\{([^}]*)\}/.exec(css);
    ok(held && /opacity:\s*0\s*;/.test(held[1]) && !/animation/.test(held[1]), 'sync.css: a held mark is invisible by a STATE, not an animation a repaint restarts');
    ok(shown && /opacity:\s*1\s*;/.test(shown[1]), 'sync.css: .is-shown shows it');
    // Phase 5 (e2e-navigation G4 at 375 px): the held mark takes no room in the
    // sentence, so a return paints the page at the height it was left.
    const room = /\.sync-checking:not\(\.is-shown\)\s*\{([^}]*)\}/.exec(css);
    ok(room && /position:\s*absolute/.test(room[1]) && /width:\s*0/.test(room[1]) && /overflow:\s*hidden/.test(room[1]),
      'sync.css: a held mark is out of the flow and clipped to nothing (no extra line at 375 px)');
    const rm = [];
    for (let i = css.indexOf('prefers-reduced-motion'); i !== -1; i = css.indexOf('prefers-reduced-motion', i + 1)) {
      let j = css.indexOf('{', i); let depth = 0; let k = j;
      for (; k < css.length; k++) { if (css[k] === '{') depth++; else if (css[k] === '}' && --depth === 0) break; }
      rm.push(css.slice(j, k + 1));
    }
    ok(!rm.some((b) => /sync-checking/.test(b)), 'sync.css: reduced motion does not skip the hold (a step is not motion)');
  }
  Object.assign(state, freshState());
}

section('1. Idle — nothing in flight');
{
  Object.assign(state, freshState());
  const html = renderConfigured(statusFixture);
  const btn = extractButton(html, 'btn-sync-now');
  ok(btn.includes('sync-now-icon') && !btn.includes('is-spinning'), 'the icon wrapper is present without is-spinning');
  ok(btn.includes('Back up now') && !btn.includes('Backing up…'), 'label reads "Back up now"');
}

section('2. Mid-sync — state.acting = "sync"');
{
  Object.assign(state, freshState());
  state.acting = 'sync';
  const html = renderConfigured(statusFixture);
  const btn = extractButton(html, 'btn-sync-now');
  ok(btn.includes('sync-now-icon is-spinning'), 'is-spinning is present on the icon wrapper');
  ok(btn.includes('Backing up…'), 'label reads "Backing up…"');
  ok(/<span class="sync-now-icon is-spinning">[\s\S]*?<svg[\s\S]*?<\/svg>[\s\S]*?<\/span>/.test(btn), 'the spinning wrapper CONTAINS the icon <svg> — not a sibling element');
  ok(btn.indexOf('sync-now-icon') < btn.indexOf('Backing up…'), 'the icon precedes the label, inside the same button');
}

section('3. Mid-push / mid-pull — this button never spins for another button’s action');
for (const kind of ['push', 'pull']) {
  Object.assign(state, freshState());
  state.acting = kind;
  const html = renderConfigured(statusFixture);
  const btn = extractButton(html, 'btn-sync-now');
  ok(!btn.includes('is-spinning'), `acting="${kind}": the Sync-now icon is NOT spinning`);
  ok(btn.includes('Back up now'), `acting="${kind}": the Sync-now label is unchanged ("Back up now")`);
}

section('4. Settling — a real onAction()-shaped transition (sync -> null) stops the spin');
{
  Object.assign(state, freshState());
  state.acting = 'sync';
  ok(extractButton(renderConfigured(statusFixture), 'btn-sync-now').includes('is-spinning'), 'spinning while acting');
  state.acting = null; // mirrors onAction()'s finally-block reset, both on success AND on a caught error
  const settled = extractButton(renderConfigured(statusFixture), 'btn-sync-now');
  ok(!settled.includes('is-spinning'), 'is-spinning is gone once acting is cleared — same render() call path, no leftover flag');
  ok(settled.includes('Back up now'), 'label reverts to "Back up now"');
}

section('5. The icon itself is never swallowed by the wrapper');
{
  Object.assign(state, freshState());
  const btn = extractButton(renderConfigured(statusFixture), 'btn-sync-now');
  ok(/<svg[^>]*viewBox="0 0 24 24"/.test(btn), 'a real <svg viewBox="0 0 24 24"> renders inside the button (icon() was not stubbed for this assertion — it is the real app.js function)');
}

section('6. Source-level guard — onAction() repaints on BOTH the start and the settle of every action, success and error alike');
{
  const onAction = extractFunction(syncSrc, 'onAction', 'views/sync.js');
  ok(/state\.acting\s*=\s*kind;[\s\S]{0,80}render\(token\)/.test(onAction), 'render(token) is called immediately after state.acting is set — the spin starts on click, not on response');
  // v3.89.2: the settle moved out of onAction — the run belongs to the shell
  // (shared/sync-run.js) so it survives navigation, and the CURRENT mount
  // clears `acting` and repaints in onSyncRunChanged() via seedFromSyncRun().
  // The runner settles on success AND on a caught error (its try/catch always
  // reaches settle()); both behaviours are driven for real in
  // scripts/test-sync-run-survives-navigation.js §2d/§2j and §3b/§3c.
  ok(/await startSyncRun\(kind(, opts)?\)/.test(onAction), 'onAction hands the run to the shell-level runner');
  const changed = extractFunction(syncSrc, 'onSyncRunChanged', 'views/sync.js');
  ok(/seedFromSyncRun\(state,[\s\S]*render\(mountToken\)/.test(changed), 'a settle clears state.acting (seedFromSyncRun) and repaints — never left spinning after a failed sync');
}

// ── The CSS half, from disk (test-next-reduced-motion.js already proves
// the reduce-escape MECHANICALLY across the whole /next tree; this is a
// named, file-specific confirmation that the exact selectors this suite
// exercised above actually exist in views/sync.css). ──────────────────────
section('7. views/sync.css carries the animation and its reduce escape for this exact class');
{
  ok(/\.sync-now-icon\.is-spinning\s+svg\s*\{[^}]*animation:\s*curator-spin\s+1\.15s\s+linear\s+infinite/.test(syncCss),
    '.sync-now-icon.is-spinning svg animates with curator-spin at 1.15s (same cadence as .pring-orbit)');
  ok(/prefers-reduced-motion:\s*reduce\s*\)\s*\{[\s\S]*?\.sync-now-icon\.is-spinning\s+svg\s*\{[^}]*animation:\s*none/.test(syncCss),
    'a prefers-reduced-motion: reduce rule in the SAME file disables it (animation: none) for the same selector');
}

section('8. The connection reading (phase 5: the object page\'s ONE sentence; the M11 monitor is retired)');
{
  // RETIRED BY NAME (CONTRACT-sync-v480): the five v3.65.0 monitor pins —
  // "renderConfigured paints a monitor", "…whose head word is the connection
  // state", "…the repository … is a reading", "…the time of the last sync …
  // says 'not recorded yet'", "exactly ONE monitor". The page is the kit's
  // object page: the repository and the last sync are its status sentence.
  // The same two facts must still reach the screen, so they are asserted on
  // the rendered string here.
  const html = renderConfigured(statusFixture);
  const status = ((html.match(/<p class="kit-op-status">([\s\S]*?)<\/p>/) || [, ''])[1]).replace(/<[^>]+>/g, '');
  // v4.12.0 (C-11): RETIRED BY NAME — "the repository it is connected TO is
  // in the one sentence" and "…says 'No sync recorded yet on this computer'":
  // the headline answers "is it backed up"; the repository is on the
  // Connection row and the glance, and a computer with no backup says
  // "no backup yet" there. The same facts must reach the screen:
  const words = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  ok(/Connected to github\.com\/example\/knowledge-base/.test(words), 'the repository it is connected TO is on the Connection row');
  ok(/last backup|no backup yet|Not backed up yet/.test(words) && !/never/i.test(status),
    'with no backup recorded the page says "no backup yet", never "never"');
  ok(!html.includes('cur-mon') && !html.includes('status-pill') && !html.includes('sync-status-top')
     && !html.includes('sync-repo') && !html.includes('sync-last') && !html.includes('sync-status-card'),
    'no monitor and none of the retired card class names is written');
  ok(!/class="[^"]*\bmono\b[^"]*"/.test(html), 'no `mono` utility class on the connected page');
}

console.log('\n' + '─'.repeat(62));
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) {
  console.log('❌ Sync "Back up now" spin-icon assertions failed');
  process.exit(1);
} else {
  console.log('✅ All Sync spin-icon assertions green');
}
