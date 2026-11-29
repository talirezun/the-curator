/**
 * test-next-sync-spin.js — OFFLINE suite for the Sync view's "Sync now"
 * refresh icon.
 *
 * Reported directly: clicking "Sync now" changes the button LABEL to
 * "Syncing…" but the refresh icon beside it stayed perfectly still — no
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
 *   §1 idle: no `.sync-now-icon` class, no `is-spinning`, label "Sync now".
 *   §2 mid-sync (`state.acting = 'sync'`): `is-spinning` present, label
 *      "Syncing…", and the icon is INSIDE the #btn-sync-now button (never
 *      a sibling element that merely looks adjacent).
 *   §3 mid-push / mid-pull (`state.acting = 'push'|'pull'`): the "Sync now"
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
// The REAL monitor, injected into the lifted `renderConfigured` below.
import { renderMonitor } from '../src/public/next/shared/monitor.js';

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
  'freshState', 'renderConfigured', 'renderSharedBrainRow', 'renderDisconnect',
  'formatSyncTime', 'crossWriteBusy', 'activeWriteInfo', 'crossWriteTitle',
  // v3.72.1
  'pendingNoteText', 'sharedBrainRowLines',
  // 2026-11-19: the error detail line and Replace token
  'syncErrorHtml', 'tokenErrorCodes', 'tokenPanelOpen', 'renderTokenPanel',
  // v4.5.1: a page painted from the last visit's read says it is checking.
  'checkingNoteHtml',
];
const APP_FNS = ['icon', 'escapeHtml'];

const sandboxSrc =
  // Stand-ins ONLY for things renderConfigured's dependency graph reaches
  // that are genuinely out of scope for this suite (an imported write-gate
  // reader from app.js's OTHER half, and shared/text.js's renderStatus,
  // which is exercised by its own suite). Both are held at their "nothing
  // is busy" / "never called" values so §1-§5's real path never touches
  // them — crossWriteBusy() returns false via isAnyWriteBusy() alone,
  // so activeWriteInfo()/crossWriteTitle() are dead code on every render
  // this suite performs, matching the fixture's `disabled: false` intent.
  `function isAnyWriteBusy() { return false; }\n` +
  `function getDomainWriteLabel() { return null; }\n` +
  `function renderStatus() { return '<div class="stub-status"></div>'; }\n` +
  `function backupReportHtml() { return ''; }\n` +
  extractObjectOrSimpleConst(appSrc, 'ICON_BODY', 'app.js') + '\n' +
  extractObjectOrSimpleConst(appSrc, 'MISSING_ICON_BODY', 'app.js') + '\n' +
  APP_FNS.map((n) => extractFunction(appSrc, n, 'app.js')).join('\n\n') + '\n' +
  // v3.71.1: renderConfigured prints SYNC_UNDO_NOTE beside the actions.
  extractObjectOrSimpleConst(syncSrc, 'SYNC_UNDO_NOTE', 'views/sync.js') + '\n' +
  SYNC_FNS.map((n) => extractFunction(syncSrc, n, 'views/sync.js')).join('\n\n') + '\n' +
  `let state = freshState();\n` +
  `return { state, renderConfigured, freshState };\n`;

// THE REAL MONITOR, THROUGH THE CONSTRUCTOR (v3.65.0). `renderConfigured`
// renders the connection strip through shared/monitor.js now (M11), and a
// module-level import is NOT visible inside a body lifted by
// `extractFunction` — a free `renderMonitor` there is a ReferenceError, i.e.
// a suite that crashes instead of asserting. It is passed REAL, not stubbed,
// so what §1-§5 measure is still the markup the view ships: this suite's
// subject is a spinning icon inside that same returned string.
const sandbox = new Function('renderMonitor', sandboxSrc)(renderMonitor);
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
  const note = (kept.match(/<span class="sync-pending-note">([\s\S]*?)<\/span><\/span>/) || [, ''])[1];
  ok(/3 local changes not pushed<span class="sync-checking"> \u2014 checking\u2026$/.test(note),
    'a page painted from the KEPT read says "— checking…" inside its pending note, from its first paint (the old count is never shown as current)');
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
  ok(btn.includes('Sync now') && !btn.includes('Syncing…'), 'label reads "Sync now"');
}

section('2. Mid-sync — state.acting = "sync"');
{
  Object.assign(state, freshState());
  state.acting = 'sync';
  const html = renderConfigured(statusFixture);
  const btn = extractButton(html, 'btn-sync-now');
  ok(btn.includes('sync-now-icon is-spinning'), 'is-spinning is present on the icon wrapper');
  ok(btn.includes('Syncing…'), 'label reads "Syncing…"');
  ok(/<span class="sync-now-icon is-spinning">[\s\S]*?<svg[\s\S]*?<\/svg>[\s\S]*?<\/span>/.test(btn), 'the spinning wrapper CONTAINS the icon <svg> — not a sibling element');
  ok(btn.indexOf('sync-now-icon') < btn.indexOf('Syncing…'), 'the icon precedes the label, inside the same button');
}

section('3. Mid-push / mid-pull — this button never spins for another button’s action');
for (const kind of ['push', 'pull']) {
  Object.assign(state, freshState());
  state.acting = kind;
  const html = renderConfigured(statusFixture);
  const btn = extractButton(html, 'btn-sync-now');
  ok(!btn.includes('is-spinning'), `acting="${kind}": the Sync-now icon is NOT spinning`);
  ok(btn.includes('Sync now'), `acting="${kind}": the Sync-now label is unchanged ("Sync now")`);
}

section('4. Settling — a real onAction()-shaped transition (sync -> null) stops the spin');
{
  Object.assign(state, freshState());
  state.acting = 'sync';
  ok(extractButton(renderConfigured(statusFixture), 'btn-sync-now').includes('is-spinning'), 'spinning while acting');
  state.acting = null; // mirrors onAction()'s finally-block reset, both on success AND on a caught error
  const settled = extractButton(renderConfigured(statusFixture), 'btn-sync-now');
  ok(!settled.includes('is-spinning'), 'is-spinning is gone once acting is cleared — same render() call path, no leftover flag');
  ok(settled.includes('Sync now'), 'label reverts to "Sync now"');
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

section('8. The connection reading is THE MONITOR \u2014 the same call the MCP bridge makes (v3.65.0, M11)');
{
  // `.sync-status-card > .sync-status-top` was a hand copy of
  // views/settings.js's bridge status card: the same `.status-pill`, the same
  // mono `<code>` identity line, the same trailing age, written twice in two
  // files. Both are `renderMonitor()` now. Asserted on the RENDERED string,
  // not on a class name in the source, because what matters is that the same
  // two facts still reach the screen through the one component.
  const html = renderConfigured(statusFixture);
  ok(html.includes('cur-mon'), 'renderConfigured paints a monitor');
  ok(/cur-mon-state cur-mon-ok[^]*Connected/.test(html),
    '\u2026whose head word is the connection state, in the ok tone');
  ok(html.includes('https://github.com/example/knowledge-base'),
    '\u2026the repository it is connected TO is a reading');
  // v3.72.1 (truth audit sync F1): `lastSync` is now the RECORDED time of a
  // successful sync; null means none has been recorded on this install —
  // which for an install connected before v3.72.1 is not "never synced", so
  // the words say what is known.
  ok(/cur-mon-key">last synced/.test(html) && html.includes('not recorded yet') && !/last synced<\/span><span class="cur-mon-value">never/.test(html),
    '\u2026and so is the time of the last sync, which with none recorded says "not recorded yet", never "never"');
  ok((html.match(/class="cur-mon"/g) || []).length === 1,
    'exactly ONE monitor \u2014 the warning, the cross-write refusal and the action row beside it '
    + 'are not readings and must not become instruments');
  ok(!html.includes('status-pill') && !html.includes('sync-status-top')
     && !html.includes('sync-repo') && !html.includes('sync-last'),
    'and none of the four retired class names is written any more \u2014 an unreferenced set of '
    + 'card rules is what a fifth hand-built status card gets assembled out of');
  ok(!/class="[^"]*\bmono\b[^"]*"/.test(html),
    'the repo URL keeps the code face from --type-mono on the block, not from the `mono` '
    + 'utility, so this view spends one fewer of the budget that exists to stop screens '
    + 'reading as build logs');
}

console.log('\n' + '─'.repeat(62));
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) {
  console.log('❌ Sync "Sync now" spin-icon assertions failed');
  process.exit(1);
} else {
  console.log('✅ All Sync spin-icon assertions green');
}
