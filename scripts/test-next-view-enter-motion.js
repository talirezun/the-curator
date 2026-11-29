/**
 * test-next-view-enter-motion.js — OFFLINE suite for the /next shell's
 * per-navigation motion, REWRITTEN for v4.5.1 (CONTRACT-nav-v451).
 *
 * Until v4.5.0 this suite pinned v3.57.0's two-phase motion: an EXIT class
 * that faded both columns to opacity 0 over `--dur-instant` and HELD them
 * there (`forwards`) until a timer mounted the next view, then an ENTER class
 * that faded and slid them in. The 2026-11-29 navigation audit measured that
 * gap — both columns at opacity ≈0 for 2-3 frames on every press, nothing
 * fully shown before ~230 ms — and v4.5.1 replaced it with a cross-fade: the
 * old columns are kept on screen in two fading `.cur-leaving` layers while
 * the new view, mounted and live, fades in under them. The new behaviour is
 * EXECUTED in scripts/test-nav-transition.js §1 (rail first, the layers, the
 * fallbacks, last wins, the press during a fade, focus, scroll).
 *
 * WHAT THIS FILE KEEPS: the invariants that outlived the mechanism, and the
 * ledger of the pins it retired.
 *
 *   §1 RETIRED, BY NAME. Every v3.57.0 pin, with the reason it no longer
 *      applies, and a check that the retired piece is really gone from the
 *      CODE (comments stripped) — a half-removed mechanism (a class still
 *      added, a rule still matching) is the silent failure this file existed
 *      to catch, so it is still caught.
 *   §2 THE INVARIANTS THAT CARRY OVER, re-pinned on the new pieces:
 *      · CONTAINING BLOCK: nothing transforms #main or #view-root (opacity
 *        only — a transform re-anchors #reader-root's fixed scrim; measured in
 *        v3.57.0: a probe moved from left:0 to left:340);
 *      · DOUBLE-FIRE: the fade-in is on the two STABLE containers, never on
 *        a `-inner` element that setMain()/setSidebar() replace;
 *      · CLASS DRIFT: the class app.js gives the layers is the class
 *        shell.css styles (the JS constant, read and compared);
 *      · TOKENS: both durations are motion tokens, zeroed by reduced motion,
 *        and the layer rule has its own reduced-motion escape (the shape
 *        scripts/test-next-reduced-motion.js recognises).
 *
 * Zero dependencies — node: builtins only.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const appSrc = readFileSync(path.join(ROOT, 'src/public/next/app.js'), 'utf8');
const cssSrc = readFileSync(path.join(ROOT, 'src/public/next/shell.css'), 'utf8');
const motionSrc = readFileSync(path.join(ROOT, 'src/public/next/tokens/motion.css'), 'utf8');

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
}
function section(t) { console.log(`\n${t}`); }

/** Code only: a comment that NAMES a retired piece must not count as it. */
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
const appCode = stripComments(appSrc);
const cssCode = stripComments(cssSrc);
const motionCode = stripComments(motionSrc);

/** `function name(`…`}`, brace-matched. */
function fnBody(src, name) {
  const m = new RegExp('(?:^|\\n)(?:export\\s+)?function ' + name + '\\s*\\(').exec(src);
  if (!m) return null;
  let i = src.indexOf('{', src.indexOf(')', m.index)); let d = 0; const s = i;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}') { d--; if (d === 0) return src.slice(s, i + 1); } }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────
section('§1 RETIRED, BY NAME — the v3.57.0 pins and why each no longer applies');

const RETIRED = [
  ['VIEW_ENTER_CLASS / playViewEnter() (the enter class and its remove → reflow → add restart idiom)',
    'the new view fades in by Element.animate on #view-root/#sidebar; there is no class to restart', /\bplayViewEnter\b|\bVIEW_ENTER_CLASS\b/],
  ['VIEW_EXIT_CLASS / applyViewExit() / clearViewExit() (the exit class, cleared first in mountView)',
    'there is no exit phase: the old columns are kept in leaving layers instead of being faded to 0', /\bapplyViewExit\b|\bclearViewExit\b|\bVIEW_EXIT_CLASS\b/],
  ['VIEW_EXIT_TOKEN = --dur-instant and the 80 ms exit TIMER before the mount',
    'a press never waits for an animation; the mount waits one painted frame for the rail (afterNextPaint)', /\bVIEW_EXIT_TOKEN\b/],
  ['VIEW_ENTER_TARGETS (one list for both halves)',
    'the two containers are named where they are animated; §2 pins them', /\bVIEW_ENTER_TARGETS\b/],
];
for (const [name, why, re] of RETIRED) ok(!re.test(appCode), `RETIRED ${name} — ${why}; gone from app.js code`);

const RETIRED_CSS = [
  ['#view-root.view-enter / #sidebar.view-enter and @keyframes shell-enter-main/-sidebar (the 180 ms fade-and-slide in)',
    'the fade-in is opacity only, by Element.animate', /\.view-enter\b|shell-enter-(main|sidebar)/],
  ['#view-root.view-exit / #sidebar.view-exit and @keyframes shell-exit-main/-sidebar (the held fade to opacity 0, `forwards`)',
    'nothing is held at opacity 0 any more — the blank frames the audit measured', /\.view-exit\b|shell-exit-(main|sidebar)/],
  ['the translateX axis choice (8px / 5px in, -6px / -4px out)',
    'there is no slide', /translateX\((8|5|-6|-4)px\)/],
];
for (const [name, why, re] of RETIRED_CSS) ok(!re.test(cssCode), `RETIRED ${name} — ${why}; gone from shell.css code`);

// ─────────────────────────────────────────────────────────────────────────
section('§2 The invariants that carry over, on the new pieces');

const crossFade = fnBody(appSrc, 'crossFadeMount');
ok(!!crossFade, 'app.js has crossFadeMount() (the mount with its departure)');
const animated = crossFade ? [...crossFade.matchAll(/\.animate\(\s*\[([^\]]*)\]/g)].map((m) => m[1]) : [];
ok(animated.length >= 2, `crossFadeMount animates (found ${animated.length} keyframe lists)`);
ok(animated.length > 0 && animated.every((k) => /opacity/.test(k) && !/transform|translate|scale/.test(k)),
  'CONTAINING BLOCK: every animation is opacity-only — no transform on #view-root (it would re-anchor #reader-root\'s fixed scrim)');
ok(!/getElementById\('main'\)\.animate|\.main\b[^;]*\.animate/.test(appCode), '…and #main itself is never animated');
ok(crossFade && /for \(const id of \['view-root', 'sidebar'\]\)[\s\S]{0,200}\.animate\(/.test(crossFade) && !/inner[^;\n]*\.animate\(/.test(crossFade),
  'DOUBLE-FIRE: the fade-in targets the two STABLE containers, never a `-inner` element setMain()/setSidebar() replace');

const leavingConst = (/const LEAVING_CLASS = '([^']+)';/.exec(appSrc) || [])[1];
ok(!!leavingConst, `app.js names the layer class in one constant (LEAVING_CLASS = ${JSON.stringify(leavingConst)})`);
const layerRule = leavingConst ? new RegExp('\\.' + leavingConst + '\\s*\\{([^}]*)\\}').exec(cssCode) : null;
ok(!!layerRule, 'CLASS DRIFT: shell.css styles exactly that class');
ok(layerRule && /position:\s*fixed/.test(layerRule[1]) && /pointer-events:\s*none/.test(layerRule[1]) && /overflow:\s*hidden/.test(layerRule[1]),
  '…fixed, clipped, and taking NO pointer events (a click during the fade reaches the new view)');
ok(leavingConst && new RegExp('\\.' + leavingConst + '-at\\s*\\{[^}]*position:\\s*absolute').test(cssCode), '…and its inner placement box is absolute');

ok(/const VIEW_OUT_TOKEN = '--dur-view-out';/.test(appSrc) && /const VIEW_IN_TOKEN = '--dur-view-in';/.test(appSrc),
  'TOKENS: the durations are read from --dur-view-out / --dur-view-in, never written as numbers');
ok(/--dur-view-out:\s*\d+ms;/.test(motionCode) && /--dur-view-in:\s*\d+ms;/.test(motionCode), '…both are declared in tokens/motion.css');
const reduceRoot = /@media \(prefers-reduced-motion: reduce\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(motionCode);
ok(reduceRoot && /--dur-view-out:\s*0ms/.test(reduceRoot[1]) && /--dur-view-in:\s*0ms/.test(reduceRoot[1]),
  '…and both are zeroed under reduced motion (resolvedMotionMs then swaps instantly)');
ok(leavingConst && new RegExp('@media \\(prefers-reduced-motion: reduce\\)\\s*\\{\\s*\\.' + leavingConst + '\\s*\\{[^}]*animation:\\s*none').test(cssCode),
  '…and the layer rule has its own reduced-motion escape');

// v4.5.1 fix round (audit M3: both survived as mutations).
// THE LAYER SITS UNDER EVERY OVERLAY. A leaving layer is a picture of the old
// column for ~90 ms; it must never paint over the reader, a toast, a dialog,
// a menu or the first-run panel that a press just opened. Every z-index an
// overlay in /next declares (any value above the in-column 1-5 band) is read
// from disk, and the layer's must be lower than all of them.
{
  const { readdirSync, statSync } = await import('node:fs');
  const walk = (d) => readdirSync(d).flatMap((n) => { const f = path.join(d, n); return statSync(f).isDirectory() ? walk(f) : (f.endsWith('.css') ? [f] : []); });
  const overlayZ = [];
  for (const f of walk(path.join(ROOT, 'src/public/next'))) {
    const code = stripComments(readFileSync(f, 'utf8'));
    for (const m of code.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (leavingConst && m[1].includes('.' + leavingConst)) continue;
      const z = /z-index:\s*(\d+)/.exec(m[2]);
      if (z && Number(z[1]) > 5) overlayZ.push(Number(z[1]));
    }
  }
  const layerZ = layerRule ? Number((/z-index:\s*(\d+)/.exec(layerRule[1]) || [])[1]) : NaN;
  ok(overlayZ.length >= 5 && Number.isFinite(layerZ) && layerZ < Math.min(...overlayZ),
    `Z-ORDER: the leaving layer (z-index ${layerZ}) is under every overlay in /next (lowest overlay: ${Math.min(...overlayZ)}, of ${overlayZ.length})`);
}
// NOTHING IS STYLED THROUGH A COLUMN CONTAINER (v4.5.1 fix round, audit
// minor 2). The cross-fade LIFTS a column's content out of #sidebar / #main /
// #view-root into a `.cur-leaving` layer after #app-shell, so a rule that
// reaches content through one of them (`#sidebar .cur-sb-figure`) stops
// matching for the 90 ms the old page fades, and the leaving picture
// restyles under the user's eyes (measured: the Projects sidebar figure 140 →
// 211 px). Every selector in /next is read from disk.
{
  const { readdirSync, statSync } = await import('node:fs');
  const walk = (d) => readdirSync(d).flatMap((n) => { const f = path.join(d, n); return statSync(f).isDirectory() ? walk(f) : (f.endsWith('.css') ? [f] : []); });
  const THROUGH = /(^|[\s>+~(])(#sidebar|\.sidebar|#main|\.main|#view-root|#app-shell|\.app-shell)(?![\w-])[^\s>+~,()]*\s*[>+~\s]\s*[^\s{]/;
  const hits = [];
  let seen = 0;
  for (const f of walk(path.join(ROOT, 'src/public/next'))) {
    const code = stripComments(readFileSync(f, 'utf8'));
    for (const m of code.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      for (const sel of m[1].split(',')) { const t = sel.trim(); if (!t || t.startsWith('@')) continue; seen++; if (THROUGH.test(t)) hits.push(path.relative(ROOT, f) + ' :: ' + t); }
    }
  }
  ok(THROUGH.test('#sidebar .cur-sb-meta .cur-sb-figure') && !THROUGH.test('.sidebar-inner .cur-sb-figure') && !THROUGH.test('#main { x }'.split('{')[0].trim()),
    'control: the matcher catches the v4.5.0 Projects rule and passes the scoped one');
  ok(seen > 500 && hits.length === 0,
    `LIFTED CONTENT: no rule in /next styles content THROUGH #sidebar, #main, #view-root or #app-shell (${seen} selectors read)` + (hits.length ? ' — ' + hits.join('; ') : ''));
}
// THE OLD PICTURE LEAVES FASTER THAN THE NEW ONE ARRIVES, and both are short:
// the departure is felt but never holds the old page over the new one (the
// contract's ~90 ms out, ~160 ms in; G3 settles by 200 ms).
{
  const ms = (name) => { const m = new RegExp(name + ':\\s*(\\d+)ms;').exec(motionCode); return m ? Number(m[1]) : NaN; };
  const out = ms('--dur-view-out'); const inn = ms('--dur-view-in');
  ok(out > 0 && inn > 0 && out < inn, `DURATIONS: the old column fades out (${out} ms) faster than the new one fades in (${inn} ms)`);
  ok(out <= 120 && inn <= 200, '…and both fit inside the 200 ms the place must settle by (out ≤ 120, in ≤ 200)');
}

console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ /next view motion assertions green');
