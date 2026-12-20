#!/usr/bin/env node
/**
 * test-next-domain-dots.js — OFFLINE suite, zero dependencies, no network,
 * no browser.
 *
 * Guards two findings fixed in views/domains.js + views/domains.css:
 *
 *   1. THE DOMAIN IDENTITY DOTS WERE UNTHEMEABLE. Six raw hex values lived in
 *      `DOMAIN_DOT_PALETTE` and were emitted as `style="background:#3FBFD8"`.
 *      An inline style cannot be reached by any stylesheet or `[data-theme]`
 *      block, so the DARK values were painted in LIGHT too and every dot sat
 *      under WCAG 1.4.11's 3:1 non-text floor there — worst 1.77, and 1.85 for
 *      dot 1 on the selected row, which is the figure CLAUDE.md records.
 *
 *   2. CODE-SHAPED TEXT IN THE HEALTH ROWS MUST BE MONO. `.dm-issue-main`
 *      already carried `mono` at every emission site (the reported "renders in
 *      sans" premise did not survive contact with the source — see NOT
 *      ENFORCED). What was genuinely in the body face was the META column:
 *      `suggests entities/foo` and `→ some-slug` are slugs, and they now sit
 *      in their own `<span class="mono">`.
 *
 * ── WHAT THIS SUITE CANNOT DO. READ THIS FIRST. ──────────────────────────
 * It does not render anything. Every contrast figure below is ARITHMETIC over
 * colour values parsed off disk, joined to a MODEL of which surface each dot
 * sits on. That model is stated explicitly in §5 and was validated once in a
 * real browser (headless Chrome over CDP, both themes, probe controlled at
 * 1.00 on an identical pair and 21.00 on black-on-white); this suite is the
 * RATCHET that stops those numbers rotting back, not the measurement.
 *
 * ── ENFORCED ─────────────────────────────────────────────────────────────
 *  §1 The contrast and CIEDE2000 helpers are validated by controls before any
 *     of their output is trusted.
 *  §2 tokens/color.css parses into two GENUINELY DIFFERENT theme maps. A bare
 *     `indexOf('[data-theme="light"]')` also matches that file's own header
 *     COMMENT, which is how a previous tool in this repo reported both themes
 *     identical; comments are stripped and the maps are compared.
 *  §3 CLASS INVARIANT: no `style=` attribute anywhere in views/domains.js
 *     carries a literal colour. Scanned over the whole file, not a named list.
 *  §4 The dot slots are ENUMERATED BY RUNNING the real `identityDotClass`
 *     IMPORTED from shared/sidebar.js — never a hardcoded list of class names
 *     — and each returned class must have BOTH a default rule and a
 *     `[data-theme="light"]` rule in shared/sidebar.css. v3.65.1 moved both
 *     halves there: views/domains.js's `domainDotClass` was a SECOND copy of
 *     the same arithmetic under a second family of names, and the twelve
 *     colour rules existed TWICE (views/domains.css and views/memory.css,
 *     byte-identical, each painting both rails because CSS has no per-view
 *     scope). §4 now also asserts that `dm-row-dot-N` survives as a MARKUP
 *     alias that resolves no background anywhere — which is the whole
 *     content of "one palette".
 *  §5 Every slot clears 3:1 against every backdrop a domain row can have, in
 *     BOTH themes. The backdrop list is derived from the `.dm-row` rules on
 *     disk plus `.sidebar` in shell.css, so moving a row's background moves
 *     the check with it.
 *  §6 SEPARABILITY: the six stay tellable apart. Minimum pairwise CIEDE2000
 *     within each theme is asserted against a floor, and the six values are
 *     asserted DISTINCT — a set that passes contrast by converging is a
 *     broken feature, not a fixed one.
 *  §7 Health rows: `renderIssueRow` is EXECUTED for every key in the real
 *     `HEALTH_CATEGORIES` (enumerated from disk) plus an unknown key for the
 *     `default:` branch, the output is parsed with a class-stack tokenizer,
 *     and every code-shaped run — by sentinel AND by shape — must sit inside
 *     an element carrying `mono`.
 *  §8 POSITIVE CONTROLS: every detector in §3–§7 is run against a planted
 *     defect and must FIRE. A detector nobody has watched fail is this repo's
 *     most-recorded defect shape.
 *
 * ── NOT ENFORCED ─────────────────────────────────────────────────────────
 *  · THE CASCADE. This suite reads declarations, it does not resolve
 *    specificity, order or `!important`. A later sheet redeclaring
 *    `.dm-row-dot-1 { background: … }` would win in a browser and pass here.
 *  · THE BACKDROP MODEL. `.dm-row` paints `transparent`, so the unselected
 *    backdrop is taken from `.sidebar`'s `--surface`. A DOM change that nests
 *    the row inside some other painted container is invisible here.
 *  · TRANSLUCENT COLOURS. Every value on this path is opaque today and the
 *    parser REFUSES an `rgba()`/`color-mix()` value rather than guessing at a
 *    composite — refusing is loud, guessing is a wrong verdict.
 *  · WHICH FIELDS ARE CODE-SHAPED. §7's sentinel list is a hand-maintained
 *    judgement about `issue` fields. A NEW branch in `renderIssueRow` reading
 *    a field name the fixture does not supply escapes the sentinel half; the
 *    generic shape half still catches it if the value looks like a path or a
 *    `[[wikilink]]`, and nothing catches a bare new slug field.
 *  · THE ORIGINAL FINDING-2 PREMISE. "`.dm-issue-main` renders paths in sans"
 *    is NOT reproduced: `mono` has been on that span since v3.2.0 (`git log
 *    -S'mono dm-issue-main'` returns exactly the file's introducing commit).
 *    §7 pins the mono treatment so it cannot be lost, but this suite does not
 *    claim to have fixed a defect there, because there was none.
 *  · RENDERING. No layout, no computed style, no paint. See the header.
 */

import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readdirSync } from 'fs';
// v3.89.0: a health row is the section kit's fold item (real function).
import { SECTION_KIT } from './test-helpers/section-kit.js';
import { stripComments, functionSource } from './test-helpers/source-scan.js';
// THE MAPPING AND THE ROW ARE IMPORTED, NOT LIFTED (v3.65.1). Both are
// exported from a module this suite can simply load; rebuilding either from
// its source text would be a second chance to get it wrong.
import { identityDotClass, IDENTITY_DOT_SLOTS, renderSidebarRow }
  from '../src/public/next/shared/sidebar.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOMAINS_JS = path.join(ROOT, 'src/public/next/views/domains.js');
const DOMAINS_CSS = path.join(ROOT, 'src/public/next/views/domains.css');
const SHELL_CSS = path.join(ROOT, 'src/public/next/shell.css');
/* ── shared/sidebar.css IS NOW THE WHOLE OF IT (v3.65.0, v3.65.1) ─────────
   v3.65.0 moved the row — `.dm-row`, its hover / active / press states and
   the dot's SHAPE — out of views/domains.css into the kit when all three
   sidebars became one component, leaving the six identity COLOURS behind.
   v3.65.1 moved those too, because leaving them made the palette one view's
   property: views/memory.css had declared its own byte-identical copy of the
   same twelve rules, and CSS has no per-view scope, so each copy painted BOTH
   rails. §5 now reads the row rules AND the six colours from this one file. */
const SIDEBAR_CSS = path.join(ROOT, 'src/public/next/shared/sidebar.css');
const COLOR_CSS = path.join(ROOT, 'src/public/next/tokens/color.css');
/* tokens/material.css is read TOO, and it is not optional. The `.sidebar` /
   `.rail` planes moved off `--surface` onto `--mat-sidebar`, which is declared
   only here — so a table built from color.css alone resolves the one backdrop
   that matters to NULL and the whole of §5 silently stops grading the
   commonest row state. Concatenated in LINK ORDER (index.html loads material
   after color, same (0,1,0) specificity) so a redefinition here wins exactly
   as it does in the browser. `topLevelRules` skips every `@`-prelude block, so
   the reduced-transparency and increased-contrast degradations are excluded:
   grading the shipped design against its fallback would grade the fallback. */
const MATERIAL_CSS = path.join(ROOT, 'src/public/next/tokens/material.css');
/* tokens/identity.css (v3.66.0) holds the palette's VALUES now — `--id-1` …
   `--id-12` per theme — and shared/sidebar.css's slot rules only name them.
   Linked after material.css in index.html, so concatenated after it here. */
const IDENTITY_CSS = path.join(ROOT, 'src/public/next/tokens/identity.css');

/** Every stylesheet under /next, relative to ROOT — walked, never listed, so
 *  a new view sheet that re-declares an identity slot is caught on arrival. */
function walkNextCss(dir) {
  const out = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, d.name);
    if (d.isDirectory()) out.push(...walkNextCss(abs));
    else if (d.name.endsWith('.css')) out.push(path.relative(ROOT, abs).split(path.sep).join('/'));
  }
  return out;
}
const ALL_NEXT_CSS = walkNextCss(path.join(ROOT, 'src/public/next'));

const jsRaw = readFileSync(DOMAINS_JS, 'utf8');
const js = stripComments(jsRaw);
const domainsCss = readFileSync(DOMAINS_CSS, 'utf8');
const shellCss = readFileSync(SHELL_CSS, 'utf8');
const sidebarCss = readFileSync(SIDEBAR_CSS, 'utf8');
const colorCss = readFileSync(COLOR_CSS, 'utf8');
const materialCss = readFileSync(MATERIAL_CSS, 'utf8');
const identityCss = readFileSync(IDENTITY_CSS, 'utf8');
/* views/domains.css JOINS THE TOKEN TABLE, and that is a real widening of
   what this suite reads rather than a convenience. The three derived rungs
   this file has always carried as literals (`#16768C`/`#438126`/`#925E13`)
   are now declared ONCE as `--dm-ink-entity`/`-concept`/`-summary` and
   referenced by both the row dots below AND `.dm-stat-value`, because two
   rules needing one colour is what a name is for. A table built from the
   tokens/ files alone resolves those three to NULL and §5 stops grading the
   three dots it exists for — so the view's own custom properties are read
   too, concatenated LAST because index.html links views/ after tokens/ and
   `:root` in a view file therefore wins the same tie in the browser. */
// shared/sidebar.css joins the token universe in v3.65.1: `--id-ink-1/-2/-3`
// (the identity palette's three derived light rungs, formerly `--dm-ink-*` in
// views/domains.css) are declared there now, and a universe without it
// resolves all three to null — which would make §5 grade nothing while
// reporting green.
const tokenCss = `${colorCss}\n${materialCss}\n${identityCss}\n${sidebarCss}\n${domainsCss}`;

let passed = 0, failed = 0;
const ok = (cond, label) => { if (cond) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}`); } };
const eq = (a, b, label) => ok(a === b, `${label}${a === b ? '' : ` (got ${JSON.stringify(a)}, expected ${JSON.stringify(b)})`}`);
const section = (t) => console.log(`\n${t}`);

console.log('Domain identity dots + health-row mono — offline guard\n');

// ── colour maths ───────────────────────────────────────────────────────────
function parseHex(h) {
  const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(String(h).trim());
  if (!m) return null;
  const s = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
function relLum(rgb) {
  const l = rgb.map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
}
function contrast(a, b) {
  const A = relLum(parseHex(a)), B = relLum(parseHex(b));
  const hi = Math.max(A, B), lo = Math.min(A, B);
  return (hi + 0.05) / (lo + 0.05);
}
const r2 = (n) => Math.round(n * 100) / 100;

function toLab(hex) {
  const [r, g, b] = parseHex(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  let X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  let Y = (0.2126 * r + 0.7152 * g + 0.0722 * b);
  let Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  X = f(X); Y = f(Y); Z = f(Z);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
/** CIEDE2000. Perceptual distance — the honest way to ask "are these two dots
 *  still tellable apart?", which a contrast ratio cannot answer (two colours
 *  of equal luminance have contrast 1.00 and may be wildly different hues). */
function deltaE2000(h1, h2) {
  const [L1, a1, b1] = toLab(h1), [L2, a2, b2] = toLab(h2);
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Math.pow(Cb, 7) / (Math.pow(Cb, 7) + Math.pow(25, 7))));
  const ap1 = (1 + G) * a1, ap2 = (1 + G) * a2;
  const Cp1 = Math.hypot(ap1, b1), Cp2 = Math.hypot(ap2, b2);
  const hf = (b, a) => { if (a === 0 && b === 0) return 0; const h = Math.atan2(b, a) * 180 / Math.PI; return h < 0 ? h + 360 : h; };
  const hp1 = hf(b1, ap1), hp2 = hf(b2, ap2);
  const dLp = L2 - L1, dCp = Cp2 - Cp1;
  let dhp = 0;
  if (Cp1 * Cp2 !== 0) { dhp = hp2 - hp1; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin(dhp * Math.PI / 360);
  const Lbp = (L1 + L2) / 2, Cbp = (Cp1 + Cp2) / 2;
  let hbp;
  if (Cp1 * Cp2 === 0) hbp = hp1 + hp2;
  else { hbp = hp1 + hp2; if (Math.abs(hp1 - hp2) > 180) hbp += (hbp < 360 ? 360 : -360); hbp /= 2; }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * Math.PI / 180) + 0.24 * Math.cos(2 * hbp * Math.PI / 180)
    + 0.32 * Math.cos((3 * hbp + 6) * Math.PI / 180) - 0.20 * Math.cos((4 * hbp - 63) * Math.PI / 180);
  const dth = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
  const Rc = 2 * Math.sqrt(Math.pow(Cbp, 7) / (Math.pow(Cbp, 7) + Math.pow(25, 7)));
  const Sl = 1 + (0.015 * Math.pow(Lbp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
  const Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dth * Math.PI / 180) * Rc;
  return Math.sqrt(Math.pow(dLp / Sl, 2) + Math.pow(dCp / Sc, 2) + Math.pow(dHp / Sh, 2) + Rt * (dCp / Sc) * (dHp / Sh));
}

// ── CSS reading ────────────────────────────────────────────────────────────
function stripCssComments(css) { return css.replace(/\/\*[\s\S]*?\*\//g, ''); }

/**
 * Top-level rules only, as {selectors: string[], body: string}. Anything
 * inside an at-rule block (`@media`, `@supports`) is DELIBERATELY skipped
 * rather than flattened — a media-scoped override is a different fact from an
 * unconditional one and silently folding the two together is how a guard ends
 * up asserting something it never checked.
 */
function topLevelRules(css) {
  const src = stripCssComments(css);
  const out = [];
  let i = 0;
  while (i < src.length) {
    const open = src.indexOf('{', i);
    if (open === -1) break;
    const prelude = src.slice(i, open).trim();
    let depth = 0, end = -1;
    for (let j = open; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') { depth--; if (depth === 0) { end = j; break; } }
    }
    if (end === -1) break;
    if (!prelude.startsWith('@')) {
      out.push({ selectors: prelude.split(',').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean), body: src.slice(open + 1, end) });
    }
    i = end + 1;
  }
  return out;
}

/** LAST declaration of `prop` among top-level rules naming exactly `selector`. */
function declFor(css, selector, prop) {
  let value = null;
  for (const rule of topLevelRules(css)) {
    if (!rule.selectors.includes(selector)) continue;
    const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;}]+)`, 'g');
    let m;
    while ((m = re.exec(rule.body)) !== null) value = m[1].trim();
  }
  return value;
}

/** Custom properties declared inside the LAST top-level rule matching `selector`. */
function tokenMap(css, selector) {
  const map = new Map();
  for (const rule of topLevelRules(css)) {
    if (!rule.selectors.includes(selector)) continue;
    const re = /(--[a-z0-9-]+)\s*:\s*([^;}]+)/gi;
    let m;
    while ((m = re.exec(rule.body)) !== null) map.set(m[1], m[2].trim());
  }
  return map;
}

/**
 * Resolve a value to a hex literal through `var()` chains. `primary` is the
 * theme map, `base` the `:root` map a theme only partially overrides.
 * Returns null on anything that is not an opaque hex — never a guess.
 */
function resolveColor(value, primary, base, seen = new Set()) {
  if (value == null) return null;
  let v = String(value).trim();
  for (let hops = 0; hops < 12; hops++) {
    const m = /^var\(\s*(--[a-z0-9-]+)\s*(?:,[^)]*)?\)$/i.exec(v);
    if (!m) break;
    const name = m[1];
    if (seen.has(name)) return null;              // cycle
    seen.add(name);
    const next = primary.get(name) ?? base.get(name);
    if (next == null) return null;
    v = String(next).trim();
  }
  return parseHex(v) ? v.toUpperCase() : null;
}

/** Parses `#rgb`, `#rrggbb`, `rgb()` and `rgba()` into {r,g,b,a}. Returns null
 *  on anything else — a gradient, a keyword, an unresolved var. Never a guess. */
function parseRgba(value) {
  const v = String(value == null ? '' : value).trim();
  const hex = parseHex(v);
  if (hex) return { r: hex[0], g: hex[1], b: hex[2], a: 1 };
  const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)\s*(?:[,/]\s*([\d.]+)\s*)?\)$/i.exec(v);
  if (!m) return null;
  return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
}

/** Source-over composite of a translucent `top` onto an OPAQUE `bottom`,
 *  returned as an uppercase hex. Channels are rounded, because a rounded 8-bit
 *  channel is what the compositor actually writes. */
function compositeOver(top, bottom) {
  const ch = (t, b) => Math.round(t * top.a + b * (1 - top.a));
  const to2 = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${to2(ch(top.r, bottom.r))}${to2(ch(top.g, bottom.g))}${to2(ch(top.b, bottom.b))}`.toUpperCase();
}

/**
 * Resolve a BACKDROP to the opaque hex a pixel actually ends up.
 *
 * THE MATERIAL MODEL, stated so it can be argued with. `.sidebar` and `.rail`
 * paint `var(--mat-sidebar)`, which is a TRANSLUCENT rgba over a
 * `backdrop-filter: blur() saturate()`. `resolveColor` correctly refuses it,
 * and refusing is the right default — but here the composite is knowable
 * rather than guessed, for the reason shell.css states at `.rail`: these are
 * grid COLUMNS with nothing behind them but the body's own canvas, so the
 * filter has nothing to sample. A blur of a flat field is that flat field, and
 * `saturate()` of a near-achromatic field leaves it near-achromatic. So the
 * plane is the alpha composite over `--canvas`, which is what this computes.
 *
 * If chrome is ever moved to OVERLAP content, this model stops holding and the
 * honest fix is to fail here rather than to composite over the wrong bottom.
 *
 * `bottomHex` NAMES THAT BOTTOM, and it is not optional decoration. A row's
 * hover and selected fills are now `--mat-row-hover` / `--mat-row-active` —
 * alpha overlays that composite onto the SIDEBAR PLANE, which is itself a
 * composite over `--canvas`. Compositing them straight onto `--canvas`
 * instead skips a layer and reports a contrast the screen never shows. The
 * default stays `--canvas` so the plane itself resolves as before.
 */
function resolveSurface(value, primary, base, bottomHex = null) {
  const direct = resolveColor(value, primary, base);
  if (direct) return direct;
  // Walk the var() chain by hand so a translucent terminal value survives.
  let v = String(value == null ? '' : value).trim();
  const seen = new Set();
  for (let hops = 0; hops < 12; hops++) {
    const m = /^var\(\s*(--[a-z0-9-]+)\s*(?:,[^)]*)?\)$/i.exec(v);
    if (!m) break;
    if (seen.has(m[1])) return null;
    seen.add(m[1]);
    const next = primary.get(m[1]) ?? base.get(m[1]);
    if (next == null) return null;
    v = String(next).trim();
  }
  const top = parseRgba(v);
  if (!top || top.a >= 1) return null;
  const bottom = parseRgba(bottomHex || resolveColor('var(--canvas)', primary, base));
  if (!bottom) return null;
  return compositeOver(top, bottom);
}

// ── §1 helper controls ─────────────────────────────────────────────────────
section('§1 The helpers are controlled before any of their output is believed');
eq(r2(contrast('#123456', '#123456')), 1, 'contrast(identical pair) === 1.00');
eq(r2(contrast('#000000', '#FFFFFF')), 21, 'contrast(black, white) === 21.00');
eq(r2(contrast('#FFFFFF', '#000000')), 21, 'contrast is symmetric');
eq(r2(deltaE2000('#3FBFD8', '#3FBFD8')), 0, 'deltaE2000(identical pair) === 0.00');
eq(r2(deltaE2000('#FFFFFF', '#000000')), 100, 'deltaE2000(white, black) === 100.00');
ok(parseHex('not-a-colour') === null, 'parseHex refuses a non-hex value (null, never a guess)');
ok(parseHex('rgba(0,0,0,0.5)') === null, 'parseHex refuses a translucent value rather than treating it as opaque');
eq(compositeOver({ r: 255, g: 255, b: 255, a: 0.5 }, { r: 0, g: 0, b: 0, a: 1 }), '#808080', 'compositeOver(50% white, black) === #808080');
eq(compositeOver({ r: 17, g: 34, b: 51, a: 1 }, { r: 255, g: 255, b: 255, a: 1 }), '#112233', 'compositeOver(opaque top, anything) === the top');
ok(parseRgba('rgba(21,21,31,0.92)').a === 0.92 && parseRgba('#112233').r === 17, 'parseRgba reads both rgba() and #rrggbb');
ok(parseRgba('linear-gradient(red, blue)') === null, 'parseRgba refuses a gradient (null, never a guess)');

// ── §2 the two theme maps ──────────────────────────────────────────────────
section('§2 tokens/color.css + tokens/material.css yield two genuinely different theme maps');
const DARK_TOKENS = tokenMap(tokenCss, ':root');
const LIGHT_TOKENS = tokenMap(tokenCss, '[data-theme="light"]');
ok(DARK_TOKENS.size > 40, `:root declares ${DARK_TOKENS.size} custom properties`);
ok(LIGHT_TOKENS.size > 20, `[data-theme="light"] declares ${LIGHT_TOKENS.size} custom properties`);
{
  // The trap: the file's own header COMMENT contains the literal string
  // `[data-theme="light"]`. Comments are stripped before parsing, and the
  // proof that the two blocks really differ is a value comparison.
  const shared = [...LIGHT_TOKENS.keys()].filter((k) => DARK_TOKENS.has(k));
  const differing = shared.filter((k) => DARK_TOKENS.get(k) !== LIGHT_TOKENS.get(k));
  ok(shared.length > 10, `${shared.length} token names appear in BOTH blocks`);
  ok(differing.length > 10, `${differing.length} of them hold DIFFERENT values — the light block is real, not a comment match`);
  eq(resolveColor('var(--surface)', DARK_TOKENS, DARK_TOKENS), '#0C0C14', '--surface resolves dark');
  eq(resolveColor('var(--surface)', LIGHT_TOKENS, DARK_TOKENS), '#FFFFFF', '--surface resolves light');
  // ANTI-VACUITY on the concatenation itself: if material.css silently stopped
  // being read, every figure below would still compute — against the OLD
  // backdrop — and this suite would pass while grading a surface the app no
  // longer paints. So the material table is asserted present and themed.
  ok(DARK_TOKENS.has('--mat-sidebar'), 'the material table is really in the map (--mat-sidebar is present at :root)');
  ok(LIGHT_TOKENS.has('--mat-sidebar'), '--mat-sidebar is redefined in the light block too');
  ok(DARK_TOKENS.get('--mat-sidebar') !== LIGHT_TOKENS.get('--mat-sidebar'), 'and the two values genuinely differ');
  ok(resolveColor('var(--mat-sidebar)', DARK_TOKENS, DARK_TOKENS) === null,
    'resolveColor still REFUSES --mat-sidebar (it is translucent) — so the composite below is doing real work, not duplicating it');
}

// ── §3 no inline colour anywhere in views/domains.js ───────────────────────
section('§3 CLASS INVARIANT — no style= attribute in views/domains.js carries a colour');
/**
 * Enumerates every `style="…"` / `style='…'` attribute literal in the file and
 * flags any whose value contains a hex, an rgb()/hsl() function, or a CSS
 * colour keyword on a paint property. Not a list of known offenders: the
 * scan is the whole file.
 */
function inlineColorStyles(source) {
  const out = [];
  const re = /style\s*=\s*(["'])([^"']*)\1/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    const val = m[2];
    if (/#[0-9a-fA-F]{3,8}\b/.test(val) || /\b(?:rgba?|hsla?|color-mix)\s*\(/i.test(val)) out.push(val);
  }
  return out;
}
{
  const offenders = inlineColorStyles(js);
  eq(offenders.length, 0, `zero inline-colour style attributes${offenders.length ? `: ${offenders.join(' | ')}` : ''}`);
  // Anti-vacuity: the scanner must actually be finding style attributes to
  // look at, or "zero offenders" means only that the regex stopped matching.
  // ANTI-VACUITY, RE-AIMED (v3.65.0). It used to require this FILE to contain
  // at least one `style=` attribute, and the one it was really counting was
  // the KNOWLEDGE eyebrow's `style="margin-top:10px"` — which moved into
  // shared/sidebar.css when the sidebar became a component, taking the
  // scanner's only sample with it. "Zero offenders" then meant "the regex
  // found nothing to look at", which is the exact silence this assertion
  // exists to prevent. So the scanner is proved on a PLANTED sample instead:
  // it is a fact about the detector, not about how many inline styles this
  // view happens to have left.
  const anyStyleAttrs = (js.match(/style\s*=\s*(["'])[^"']*\1/g) || []).length;
  ok(inlineColorStyles('<i style="background:#3FBFD8">').length === 1
     && inlineColorStyles('<i style="margin-top:10px">').length === 0,
    `the scanner CAN see an inline colour and does not fire on an inline layout value `
    + `(this file has ${anyStyleAttrs} style= attribute(s) left) — so 0 offenders is a reading, not a silence`);
  ok(!/DOMAIN_DOT_PALETTE/.test(js), 'the old DOMAIN_DOT_PALETTE hex array is gone from the source');
}

// ── §4 the slots, enumerated by RUNNING the real class picker ──────────────
section('§4 Dot slots enumerated by executing the real identityDotClass');
let slotCount = null;
{
  // THE MAPPING IS THE KIT'S (v3.65.1) and is IMPORTED, not lifted: it is an
  // exported function in a module this suite can load, so a sandbox rebuilt
  // from its source text would only be a second chance to get it wrong.
  ok(typeof identityDotClass === 'function', 'identityDotClass imported from shared/sidebar.js');
  slotCount = IDENTITY_DOT_SLOTS;
  // Pinned to a LITERAL, not read back off the constant the code uses.
  eq(slotCount, 12, 'twelve identity slots (v3.66.0; six before — the design gives each domain a stable colour by list position)');
  // AND THE SECOND MAPPING IS GONE. Comments are stripped first, so the note
  // views/domains.js leaves behind naming the deleted function cannot satisfy
  // this — the shape that let a sibling suite stay green over a deleted rule.
  const jsCode = js;
  ok(!/function\s+domainDotClass/.test(jsCode),
    'views/domains.js defines NO domainDotClass — that was the second copy of this arithmetic');
  ok(!/DOMAIN_DOT_SLOTS/.test(jsCode),
    '...and no DOMAIN_DOT_SLOTS either — one slot count, in the kit');
}
const SLOT_CLASSES = [];
if (slotCount) {
  for (let i = 0; i < slotCount; i++) SLOT_CLASSES.push(identityDotClass(i));
  const unique = new Set(SLOT_CLASSES);
  eq(unique.size, slotCount, 'every slot yields a DISTINCT class');
  eq(identityDotClass(slotCount), SLOT_CLASSES[0], 'the picker wraps around at the slot count');
  eq(identityDotClass(slotCount * 3 + 2), SLOT_CLASSES[2], 'and keeps wrapping for a long domain list');
  eq(SLOT_CLASSES[0], 'cur-sb-dot-1', 'and the names are the KIT\'s, not a view\'s');
}
{
  // ── ONE PALETTE: `dm-row-dot-N` IS MARKUP ONLY ───────────────────────────
  // It survives as an alias because scripts/test-sidebar-status-rows.js §8b
  // compares this sidebar's markup against a FROZEN v3.64.2 reference token
  // for token. What it must NOT do is paint: a second family of names that
  // resolved a background would be the two-palette defect wearing the fix's
  // clothes. Checked across every /next stylesheet, not a named pair.
  const painted = [];
  for (const rel of ALL_NEXT_CSS) {
    const bare = readFileSync(path.join(ROOT, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (let n = 1; n <= 12; n++) {
      if (new RegExp('\\.dm-row-dot-' + n + '\\b[^{}]*\\{').test(bare)) painted.push(`${rel} .dm-row-dot-${n}`);
    }
  }
  ok(painted.length === 0,
    `no stylesheet in /next declares a rule for .dm-row-dot-N — it is an alias the kit `
    + `emits and nothing paints (${ALL_NEXT_CSS.length} stylesheets scanned)`, painted.join(', '));
  // ── AND THE KIT'S OWN SLOTS ARE DECLARED IN EXACTLY ONE FILE ────────────
  // MUTATION M7 is why this is separate from the check above: planting
  // `.cur-sb-dot-1 { background: var(--teal-500) }` in views/domains.css
  // re-creates the exact defect v3.65.1 removed — two copies, no per-view
  // scope, the later link order silently winning — and a scan for the RETIRED
  // family cannot see it. views/memory.css is the one KNOWN second copy and
  // is excluded BY NAME with its deletion recorded, not by a pattern that
  // would also excuse a new one.
  const declarers = ALL_NEXT_CSS.filter((rel) => {
    const bare = readFileSync(path.join(ROOT, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    return /\.cur-sb-dot-\d+(?![0-9-])[^{}]*\{/.test(bare);
  });
  const unexpected = declarers.filter((rel) =>
    rel !== 'src/public/next/shared/sidebar.css');
  ok(unexpected.length === 0,
    'the identity palette is declared in shared/sidebar.css and nowhere else — '
    + 'views/memory.css deleted its second copy in v3.65.1; there is NO exemption', unexpected.join(', '));
  ok(declarers.includes('src/public/next/shared/sidebar.css'),
    'CONTROL — the declarer scan really finds the kit, so "nowhere else" is a reading');
  // POSITIVE CONTROL for the scan above: the same detector, on a planted rule.
  ok(/\.dm-row-dot-1\b[^{}]*\{/.test('.dm-row-dot-1, .x { background: red; }'),
    'CONTROL: the alias scanner DOES fire on a planted rule, including inside a selector list');
  // ...and the alias really is emitted, by the kit, beside the kit token.
  const dmRow = renderSidebarRow({ alias: 'dm', name: 'A', dotClass: identityDotClass(3) });
  ok(/cur-sb-dot-4 dm-row-dot-4/.test(dmRow),
    'CONTROL: a `dm` row emits the alias beside the kit slot, naming the SAME slot', dmRow);
}
{
  // The call site itself — a function with no callers proves nothing (this
  // repo's root cause 3).
  // THE CALL SITE MOVED INTO A DESCRIPTOR (v3.65.0). The dot's class used to
  // be concatenated into a `<span class="dm-row-dot ...">` written here; the
  // row is shared/sidebar.js's now and the view hands it the class NAME
  // through `dotClass`, which the component FILTERS to [A-Za-z0-9_-] rather
  // than escaping — an attribute value that can carry a quote is how a class
  // slot becomes an attribute injection. Both halves are asserted: that the
  // picker is still called from the row builder, and that what is passed is a
  // name and not a style.
  const rowFn = functionSource(js, 'renderSidebar') || js;
  // v3.76.0: THE SLOT IS THE DOMAIN'S RECORDED ONE. Views paint through
  // `identitySlotClass(slot)` (or `domainIdentityClass(map, slug)`), and the
  // slot comes off the server's `identitySlot` / `identity` fields — never a
  // position in a list, which moves when a domain is added or deleted.
  ok(/dotClass:\s*identitySlotClass\(d\.identitySlot\)/.test(rowFn),
    'the row hands the kit a class NAME from identitySlotClass(d.identitySlot) — inside renderSidebar, '
    + 'the domain\'s RECORDED slot, so the picker has a real caller and not merely a definition');
  ok(/identitySlotClass\s*\}?\s*from '\.\.\/shared\/sidebar\.js'/.test(js)
    || /identitySlotClass[\s\S]{0,120}from '\.\.\/shared\/sidebar\.js'/.test(js),
    '...and it is IMPORTED from the kit rather than redefined here');
  // EVERY SURFACE THAT NAMES A DOMAIN (v3.65.1 decision 7, re-keyed v3.76.0).
  for (const [rel, what] of [
    ['src/public/next/views/chat.js', "Chat's domain chips"],
    ['src/public/next/views/chat-list.js', "Chat's conversation rows"],
    ['src/public/next/views/ingest.js', "Ingest's DESTINATION rows"],
    ['src/public/next/views/memory.js', "the Context rail's project rows"],
    // v4.21.0: Settings names no domain any more (its per-domain list left; Your brain lists them) — retired by name: "Settings' per-domain lines".
    ['src/public/next/views/shared.js', "the Shared Brain section"],
    ['src/public/next/views/shared-brain-wizard.js', "the Shared Brain wizard's domain list"],
  ]) {
    const src = readFileSync(path.join(ROOT, rel), 'utf8');
    const code = stripComments(src);
    ok(/from '\.\.\/shared\/sidebar\.js'/.test(src) && /(identitySlotClass|domainIdentityClass)\(/.test(code),
      `${what} take their colour from the kit's recorded-slot mapping (${rel})`);
    ok(!/cur-sb-dot-\d/.test(code),
      `...and ${rel} hardcodes no slot class — the slot goes through the mapping`);
  }
  // ★ THE GUARD FOR THE 2026-09-25 DEFECT: no view may colour a domain by a
  // POSITION. `identityDotClass(index)` / `depthIdentityClass(index)` are the
  // palette arithmetic only; a view that calls either is keying a colour on
  // where a domain sits in some list. Enumerated FROM DISK, so a new view is
  // covered without an edit here.
  {
    const viewsDir = path.join(ROOT, 'src/public/next/views');
    const offenders = readdirSync(viewsDir).filter((f) => f.endsWith('.js'))
      .filter((f) => /\b(identityDotClass|depthIdentityClass|identitySlot)\s*\(/.test(
        stripComments(readFileSync(path.join(viewsDir, f), 'utf8'))));
    ok(offenders.length === 0,
      '★ NO view calls a position-keyed identity mapping (identityDotClass / depthIdentityClass / identitySlot) — '
      + 'a colour keyed on a list position is how deleting one domain recoloured another',
      offenders.join(', '));
    ok(/\bidentityDotClass\s*\(/.test('x = identityDotClass(i);'),
      'CONTROL: that detector DOES fire on a position-keyed call');
  }
  {
    // COMMENTS STRIPPED FIRST, and that is not tidiness: views/chat.js's own
    // docblock now QUOTES the markup it replaced, and a raw-source scan reads
    // that quotation as the defect. Caught by this assertion going red on the
    // commit that fixed the thing it checks.
    const chat = stripComments(
      readFileSync(path.join(ROOT, 'src/public/next/views/chat.js'), 'utf8'));
    ok(!/chat-type-dot[^>]*style\s*=/.test(chat),
      "Chat's scope chip carries NO inline colour — it was "
      + '`style="background:var(--accent)"` on every chip, one violet for every domain');
    ok(/chat-type-dot[^>]*style\s*=/.test('<span class="chat-type-dot" style="background:var(--accent)">'),
      'CONTROL: that detector DOES fire on the markup this release deleted');
    ok(/cur-sb-dot[\s\S]{0,40}identitySlotClass\(/.test(chat),
      "...and the chip's dot is the kit's glyph, coloured by the one mapping");
  }
  ok(!/dm-row-dot[^>]*style\s*=/.test(js), 'the dot span carries no style attribute at all');
  ok(/dotClass\?:/.test(readFileSync(SIDEBAR_CSS.replace(/\.css$/, '.js'), 'utf8')),
    'CONTROL — and the component really does take a `dotClass`, so the field name above is '
    + 'the one it reads rather than a string this suite invented');
}

// ── §5 contrast, both themes, every backdrop a row can have ────────────────
section('§5 Every dot clears the 3:1 non-text floor, both themes, every row state');
/**
 * THE BACKDROP MODEL, stated so it can be argued with:
 *   · `.dm-row` paints `transparent`, so an ordinary row's backdrop is the
 *     nearest painted ancestor — `.sidebar`, which since the material pass
 *     paints the TRANSLUCENT `--mat-sidebar` rather than the opaque
 *     `--surface`. `resolveSurface` composites it over `--canvas`; the
 *     justification for that bottom is on the helper.
 *   · `.dm-row:hover`   paints `--mat-row-hover`.
 *   · `.dm-row.active`  paints `--mat-row-active`  ← the worst case, and the
 *     one an arithmetic check against `--surface` alone would miss (2.17 vs
 *     the 1.85 a browser reads on the selected row).
 *
 * THE LAST TWO WERE `--surface-hover` / `--surface-active` UNTIL THE MATERIAL
 * PASS. An opaque fill on a translucent plane replaces the material for the
 * width of the row — the blur stops and the hover reads as a hole rather than
 * as a lit row — so both moved onto the alpha overlays AppKit uses, which
 * composite ONTO the plane instead of covering it. That is why they are now
 * resolved with the sidebar plane as their bottom rather than the canvas:
 * skipping that layer would report a ratio the screen never shows.
 *
 * All three are READ OFF DISK below rather than hardcoded, so a change to any
 * of those rules moves this check with it.
 */
const BACKDROP_TOKENS = [];
{
  // THE THREE ROW RULES ARE THE KIT'S SINCE v3.65.0. Read from
  // shared/sidebar.css, and asserted ABSENT from views/domains.css — because
  // a view copy left behind would be a second declaration free to drift from
  // the one the browser actually applies, and this whole section is an
  // arithmetic check over the values the browser applies.
  const rowBg = declFor(sidebarCss, '.cur-sb-row', 'background');
  eq(rowBg, 'transparent', '.cur-sb-row paints `transparent` (so the sidebar is the real backdrop)');
  ok(declFor(domainsCss, '.dm-row', 'background') === null,
    '...and views/domains.css no longer declares the row at all — the rules MOVED, they were not copied');
  const sidebarBg = declFor(shellCss, '.sidebar', 'background');
  ok(sidebarBg !== null, `.sidebar background read from shell.css (${sidebarBg})`);
  const hoverBg = declFor(sidebarCss, '.cur-sb-row:hover', 'background');
  const activeBg = declFor(sidebarCss, '.cur-sb-row.active', 'background');
  ok(hoverBg !== null, `.cur-sb-row:hover background read from disk (${hoverBg})`);
  ok(activeBg !== null, `.cur-sb-row.active background read from disk (${activeBg})`);
  // The third element is the BOTTOM to composite onto: null means `--canvas`
  // (correct for the plane itself), `sidebarBg` means "onto the plane".
  BACKDROP_TOKENS.push(
    ['row on sidebar', sidebarBg, null],
    ['row hovered', hoverBg, sidebarBg],
    ['row SELECTED', activeBg, sidebarBg]);
}

const FLOOR_NON_TEXT = 3.0;
// v3.66.0: ONE rule per slot, reading `--id-N`; the THEME is the token's
// business (tokens/identity.css). So both themes read the same selector and
// resolve it through their own token table — and a theme-scoped slot rule is
// asserted ABSENT below, since one would out-paint the token in one theme only.
const THEMES = [
  { name: 'dark', selectorFor: (cls) => `.${cls}`, tokens: DARK_TOKENS },
  { name: 'light', selectorFor: (cls) => `.${cls}`, tokens: LIGHT_TOKENS },
];
for (const cls of SLOT_CLASSES) {
  ok(declFor(sidebarCss, `[data-theme="light"] .${cls}`, 'background') === null,
    `.${cls} has NO [data-theme="light"] rule that could out-paint its token in one theme`);
}
const resolvedSlots = { dark: [], light: [] };
for (const theme of THEMES) {
  for (const cls of SLOT_CLASSES) {
    const decl = declFor(sidebarCss, theme.selectorFor(cls), 'background');
    ok(decl !== null, `${theme.name}: .${cls} has a background declaration (${theme.selectorFor(cls)})`);
    const hex = decl === null ? null : resolveColor(decl, theme.tokens, DARK_TOKENS);
    ok(hex !== null, `${theme.name}: .${cls} resolves to an opaque hex (${decl} -> ${hex})`);
    if (hex) resolvedSlots[theme.name].push({ cls, hex });
  }
}
for (const theme of THEMES) {
  eq(resolvedSlots[theme.name].length, slotCount, `${theme.name}: all ${slotCount} slots resolved`);
  for (const { cls, hex } of resolvedSlots[theme.name]) {
    for (const [label, token, bottomTok] of BACKDROP_TOKENS) {
      const bottom = bottomTok ? resolveSurface(bottomTok, theme.tokens, DARK_TOKENS) : null;
      const bg = resolveSurface(token, theme.tokens, DARK_TOKENS, bottom);
      ok(bg !== null, `${theme.name}: backdrop "${label}" resolves (${token} -> ${bg})`);
      if (!bg) continue;
      const cr = contrast(hex, bg);
      ok(cr >= FLOOR_NON_TEXT, `${theme.name}: .${cls} ${hex} on ${label} ${bg} = ${r2(cr)} >= ${FLOOR_NON_TEXT}`);
    }
  }
}
{
  // RATCHET on the worst reading in each theme, pinned to LITERALS taken from
  // the browser measurement. A palette edit that quietly walks a dot toward
  // the floor moves this number and is reported even while it still passes.
  const worst = (name) => {
    let lo = Infinity, at = '';
    for (const { cls, hex } of resolvedSlots[name]) {
      for (const [label, token, bottomTok] of BACKDROP_TOKENS) {
        const T = name === 'dark' ? DARK_TOKENS : LIGHT_TOKENS;
        const bottom = bottomTok ? resolveSurface(bottomTok, T, DARK_TOKENS) : null;
        const bg = resolveSurface(token, T, DARK_TOKENS, bottom);
        if (!bg) continue;
        const cr = contrast(hex, bg);
        if (cr < lo) { lo = cr; at = `.${cls} on ${label}`; }
      }
    }
    return { lo: r2(lo), at };
  };
  const wLight = worst('light'), wDark = worst('dark');
  /* ── BOTH RATCHETS MOVED, AND THE MOVE IS A FINDING, NOT A RELAXATION ────
     They were 3.44 (light) and 6.77 (dark), both measured against an OPAQUE
     `--surface-active` on the selected row. That fill was replaced by
     `--mat-row-active`, the alpha overlay AppKit uses, because an opaque fill
     on a translucent plane stops the blur for the width of the row and reads
     as a hole rather than as a lit row.

     An overlay by definition moves the selected row FURTHER from the plane
     than a hand-picked surface colour did — +10% white on dark, +10% ink on
     light — and every one of these dots is a MID-TONE, so both directions
     cost contrast. Recomputed against the real stack (overlay over plane over
     canvas, rather than overlay over canvas, which skipped a layer):
         dark   6.77 -> 5.49      light  3.44 -> 3.07
     Both still clear WCAG 1.4.11's 3:1 floor for a non-text indicator, which
     is the requirement. THE LIGHT MARGIN IS 0.07 AND IT IS WRITTEN DOWN
     RATHER THAN ROUNDED AWAY: the worst reading is `.dm-row-dot-4`
     (`--teal-600`) on a selected row, and the palette has no `--teal-700` to
     step it to. If a future palette edit needs headroom here, that missing
     rung is where it comes from — not from this number.

     The floors below are re-derived from the readings above, and they are
     still floors: the ratchet reports drift while it passes, these two fail. */
  /* ── v3.66.0: THE PALETTE CHANGED, SO BOTH RATCHETS MOVED AGAIN ──────────
     Twelve new hues chosen to sit ΔE00 ≥ 20 from every freshness, tone and
     danger ink (tokens/identity.css records the rule). The selection floor was
     3.3:1 (3:1 plus margin) on every surface, not "as high as before":
         light 3.07 -> 3.60   (slot 2 olive; it ROSE — the old worst, teal,
                              was --fresh-hot itself and is gone)
         dark  5.49 -> 3.69   (slot 9 purple; it FELL — a saturated mid-tone
                              on the selected row, the price of twelve hues
                              that are not green, teal, amber, red or grey)
     Both clear WCAG 1.4.11's 3:1 floor with the design's 0.3 margin.
     scripts/test-identity-palette.js grades the same hexes on every surface
     the design lists, and the widget's menu bands, independently. */
  eq(wLight.lo, 3.5, `light: worst dot reads 3.50 (${wLight.at}) — was 3.07 with the v3.65.1 palette, 3.60 before the map's olive (2026-12-07)`);
  eq(wDark.lo, 3.69, `dark: worst dot reads 3.69 (${wDark.at}) — was 5.49 with the v3.65.1 palette`);
  ok(wDark.lo >= 3.3, `dark: worst dot ${wDark.lo} still clears the palette's 3.3 selection floor`);
  ok(wLight.lo >= 3.3, `light: worst dot ${wLight.lo} still clears the palette's 3.3 selection floor (WCAG 1.4.11 is 3:1)`);
}
{
  /* AN INDEPENDENT CHECK ON THE COMPOSITE MODEL ITSELF.
     material.css's reduced-transparency block collapses each material to "the
     tone the translucent value composites to over the canvas" — a value a
     human typed by hand, in a block `topLevelRules` skips and this suite has
     therefore never read. It is arrived at by a completely different route
     from `resolveSurface`'s arithmetic, so if the two agree, the model is
     confirmed by something other than its own author. If someone later edits
     one and not the other, this is the assertion that says so. */
  const opaqueFallback = (themeSel) => {
    const src = stripCssComments(materialCss);
    const at = src.indexOf('@media (prefers-reduced-transparency: reduce)');
    if (at < 0) return null;
    let depth = 0, end = -1;
    for (let j = src.indexOf('{', at); j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}') { depth--; if (depth === 0) { end = j; break; } }
    }
    if (end < 0) return null;
    const block = src.slice(at, end);
    const selAt = block.indexOf(themeSel);
    if (selAt < 0) return null;
    const m = /--mat-sidebar\s*:\s*(#[0-9a-fA-F]{6})/.exec(block.slice(selAt));
    return m ? m[1].toUpperCase() : null;
  };
  const fbDark = opaqueFallback(':root');
  const fbLight = opaqueFallback('[data-theme="light"]');
  ok(fbDark !== null && fbLight !== null, `the reduced-transparency fallbacks were found (${fbDark} / ${fbLight})`);
  eq(resolveSurface('var(--mat-sidebar)', DARK_TOKENS, DARK_TOKENS), fbDark,
    'dark: the composite of --mat-sidebar over --canvas equals the hand-typed opaque fallback');
  eq(resolveSurface('var(--mat-sidebar)', LIGHT_TOKENS, DARK_TOKENS), fbLight,
    'light: the composite of --mat-sidebar over --canvas equals the hand-typed opaque fallback');
  ok(fbDark !== fbLight, 'and the two fallbacks differ, so the agreement above is not two nulls or one constant');
}

// ── §6 separability ────────────────────────────────────────────────────────
section('§6 The slots stay tellable apart — contrast fixed by convergence is not fixed');
// v3.66.0: NESTED floors. Slots 1–8 are the categorical set (most installs
// have fewer than 8 domains) and keep a floor at least as strict as the old
// six's 10; slots 9–12 are the honest remainder, each told from a same-family
// neighbour by lightness, at 7.5 — recorded in the docs, not hidden.
const DE_FLOOR = 10;
const DE_FLOOR_FIRST8 = 15;
const DE_FLOOR_ALL12 = 7.5;
const minPair = (set) => {
  let min = Infinity, pair = '';
  for (let i = 0; i < set.length; i++) {
    for (let j = i + 1; j < set.length; j++) {
      const d = deltaE2000(set[i], set[j]);
      if (d < min) { min = d; pair = `${set[i]} vs ${set[j]}`; }
    }
  }
  return { min, pair };
};
for (const name of ['dark', 'light']) {
  const set = resolvedSlots[name].map((s) => s.hex);
  eq(new Set(set).size, set.length, `${name}: all ${set.length} values are distinct`);
  const a = minPair(set.slice(0, 8));
  const f8 = name === 'light' ? 11 : DE_FLOOR_FIRST8; // light: the map's sky sits 11.0 from blue (owner, 2026-12-07)
  ok(a.min >= f8, `${name}: slots 1–8 — minimum pairwise CIEDE2000 is ${r2(a.min)} (${a.pair}) >= ${f8}`);
  const b = minPair(set);
  ok(b.min >= DE_FLOOR_ALL12, `${name}: all ${set.length} — minimum pairwise CIEDE2000 is ${r2(b.min)} (${b.pair}) >= ${DE_FLOOR_ALL12} — over the ~2.3 JND`);
}

// ── §7 health rows: code-shaped text is mono ───────────────────────────────
section('§7 Health rows — every path, slug and [[wikilink]] renders in mono');
/** Minimal HTML tokenizer that tracks the CLASS STACK, so a nested
 *  `<span class="mono">` inside a sans parent is attributed correctly. A
 *  regex over `<span …>(.*?)</span>` cannot do that and would mis-report the
 *  meta column, which is exactly the element this section is about. */
function textRuns(html) {
  const runs = [];
  const stack = [];
  let i = 0, buf = '';
  const flush = () => {
    if (buf.trim()) runs.push({ text: buf, classes: stack.flatMap((f) => f.classes) });
    buf = '';
  };
  while (i < html.length) {
    if (html[i] === '<') {
      flush();
      const end = html.indexOf('>', i);
      if (end === -1) break;
      const tag = html.slice(i + 1, end);
      if (tag.startsWith('/')) stack.pop();
      else if (!tag.endsWith('/')) {
        const cm = /class\s*=\s*(["'])([^"']*)\1/.exec(tag);
        stack.push({ classes: cm ? cm[2].split(/\s+/).filter(Boolean) : [] });
      }
      i = end + 1;
      continue;
    }
    buf += html[i];
    i++;
  }
  flush();
  return runs;
}
{
  const runs = textRuns('<span class="a"><span class="mono">X</span> Y</span>');
  eq(runs.length, 2, 'tokenizer control: two text runs from a nested span');
  ok(runs[0].classes.includes('mono') && runs[0].text.includes('X'), 'tokenizer control: the nested run carries mono');
  ok(!runs[1].classes.includes('mono') && runs[1].text.includes('Y'), 'tokenizer control: the outer run does not');
}

let renderIssueRow = null, HEALTH_KEYS = [];
{
  const fnSrc = functionSource(js, 'renderIssueRow');
  ok(fnSrc !== null, 'renderIssueRow extracted from views/domains.js');
  if (fnSrc) {
    renderIssueRow = new Function(
      'escapeHtml', 'renderFoldItem',
      `${fnSrc}\nreturn renderIssueRow;`
    )((s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
      SECTION_KIT.renderFoldItem);
  }
  ok(typeof renderIssueRow === 'function', 'renderIssueRow runs in a sandbox');

  // ENUMERATED FROM DISK — the category list is read out of the real
  // HEALTH_CATEGORIES, so a seventh category added tomorrow is exercised here
  // without anybody remembering to add it.
  const m = /const\s+HEALTH_CATEGORIES\s*=\s*\[/.exec(js);
  ok(m !== null, 'HEALTH_CATEGORIES located in views/domains.js');
  if (m) {
    const open = js.indexOf('[', m.index);
    let depth = 0, end = -1;
    for (let i = open; i < js.length; i++) {
      if (js[i] === '[') depth++;
      else if (js[i] === ']') { depth--; if (depth === 0) { end = i; break; } }
    }
    const arr = new Function(`return ${js.slice(open, end + 1)};`)();
    HEALTH_KEYS = arr.map((c) => c.key);
  }
  ok(HEALTH_KEYS.length >= 6, `${HEALTH_KEYS.length} health categories enumerated from disk: ${HEALTH_KEYS.join(', ')}`);
}

/** Sentinels chosen so every code-shaped one is unmistakable in the output.
 *  `type` is DELIBERATELY prose ("concept") — it is a word, not a slug, and
 *  demanding mono for it would be the opposite error. */
const SENTINEL_ISSUE = {
  sourceFile: 'entities/zz-src-page.md',
  linkText: 'zz-link-target',
  path: 'concepts/zz-orphan-page.md',
  type: 'concept',
  keep: 'entities/zz-keep.md',
  remove: 'concepts/zz-remove.md',
  files: ['entities/zz-var-a.md', 'entities/zz-var-b.md'],
  suggestedSlug: 'zz-suggested-slug',
  suggestedTarget: 'entities/zz-suggested-target.md',
  summary: 'summaries/zz-summary.md',
  entity: 'entities/zz-entity.md',
};
const CODE_SHAPED_FIELDS = ['sourceFile', 'linkText', 'path', 'keep', 'remove', 'suggestedSlug', 'suggestedTarget', 'summary', 'entity'];
const PROSE_FIELDS = ['type'];

/** Returns [] when clean, or a list of offences. Shared with §8's controls. */
function monoOffences(renderer, keys) {
  const bad = [];
  for (const key of [...keys, 'zzUnknownCategoryForTheDefaultBranch']) {
    const html = renderer(key, { ...SENTINEL_ISSUE, ...(key === 'hyphenVariants' ? {} : {}) }, false);
    const runs = textRuns(html);
    // (a) sentinel half — every code-shaped VALUE that appears must be mono.
    for (const field of CODE_SHAPED_FIELDS) {
      const value = SENTINEL_ISSUE[field];
      const needles = Array.isArray(value) ? value : [value];
      for (const needle of needles) {
        for (const run of runs) {
          if (!run.text.includes(needle)) continue;
          if (!run.classes.includes('mono')) bad.push(`${key}: ${field} "${needle}" rendered outside mono`);
        }
      }
    }
    // (b) shape half — anything that LOOKS like a path or a wikilink, whatever
    //     field it came from, including fields this fixture never supplied.
    for (const run of runs) {
      if (run.classes.includes('mono')) continue;
      const shapes = run.text.match(/\[\[[^\]]+\]\]|[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+/g) || [];
      for (const s of shapes) bad.push(`${key}: code-shaped "${s}" rendered outside mono`);
    }
    // (c) the container itself.
    for (const run of runs) {
      if (run.classes.includes('dm-issue-main') && !run.classes.includes('mono')) {
        bad.push(`${key}: .dm-issue-main is not mono`);
      }
    }
  }
  return bad;
}
if (renderIssueRow && HEALTH_KEYS.length) {
  const bad = monoOffences(renderIssueRow, HEALTH_KEYS);
  eq(bad.length, 0, `zero code-shaped runs in the body face across ${HEALTH_KEYS.length + 1} row types${bad.length ? `:\n      ${bad.join('\n      ')}` : ''}`);
  // Anti-vacuity: prove the checker actually saw sentinels, or "0 offences"
  // could just mean the renderer returned nothing recognisable.
  let seen = 0;
  for (const key of HEALTH_KEYS) {
    const runs = textRuns(renderIssueRow(key, SENTINEL_ISSUE, false));
    for (const run of runs) for (const f of CODE_SHAPED_FIELDS) if (run.text.includes(SENTINEL_ISSUE[f])) seen++;
  }
  ok(seen >= 6, `the checker actually found ${seen} code-shaped sentinel run(s) to judge`);
  // And the prose field is NOT forced into mono — a rule that monos everything
  // is not the typographic rule, it is the absence of one.
  const orphanRuns = textRuns(renderIssueRow('orphans', SENTINEL_ISSUE, false));
  // STAGE 2: the deck's item line for this row is the path alone, so the prose word left
  // the row. Its counterpart: the words a row does say are in the body face.
  const typeRun = orphanRuns.find((r) => r.text.trim() === SENTINEL_ISSUE.type);
  ok(!typeRun, `the orphan row no longer repeats its "${PROSE_FIELDS[0]}": the path says it`);
  const factRuns = textRuns(renderIssueRow('brokenLinks', { ...SENTINEL_ISSUE, suggestedTarget: 't' }, false));
  ok(factRuns.some((r) => /goes to/.test(r.text) && !r.classes.includes('mono')), 'and the row\'s own words stay in the body face');
}
{
  // Every SOURCE emission of dm-issue-main carries mono — the executed check
  // above only covers rows renderIssueRow builds, and there are others
  // (the dismissed list, the semantic-dupe handled rows).
  // v3.89.0: every such row is the section kit's renderFoldItem now, which
  // writes `mono` into the one class list it emits for the main cell — so
  // the source check is: no hand-written dm-issue-main left in this view,
  // three or more kit calls, and the kit's own emission carries mono.
  const classAttrs = js.match(/class="([^"]*dm-issue-main[^"]*)"/g) || [];
  eq(classAttrs.length, 0, `no hand-written dm-issue-main class list is left in views/domains.js${classAttrs.length ? `: ${classAttrs.join(' | ')}` : ''}`);
  const kitCalls = (js.match(/renderFoldItem\(\{/g) || []).length;
  ok(kitCalls >= 3, `${kitCalls} renderFoldItem emission sites found in source`);
  const kitSrc = readFileSync(path.join(ROOT, 'src/public/next/shared/section.js'), 'utf8');
  ok(/cls\('mono cur-fold-item-main', a\.itemMain\)/.test(kitSrc),
    "shared/section.js renderFoldItem's main cell carries mono beside its kit name and the dm-issue-main alias");
}

// ── §7b the cascade half of the mono rule ──────────────────────────────────
section('§7b — nothing in views/domains.css can out-declare shell.css\'s .mono');
{
  // `.mono { font-family: var(--font-mono) }` lives in shell.css, and
  // views/domains.css is linked AFTER it at EQUAL specificity — so a single
  // `.dm-issue-main { font-family: … }` in this file would silently win and
  // §7's structural check would still be green. That is the "a CSS fix can be
  // inert" shape v3.23.0 records, pointed the other way.
  const indexHtml = readFileSync(path.join(ROOT, 'src/public/next/index.html'), 'utf8');
  const order = [...indexHtml.matchAll(/href="([^"]+\.css)"/g)].map((m) => m[1]);
  const shellAt = order.findIndex((h) => h.endsWith('/shell.css'));
  const viewAt = order.findIndex((h) => h.endsWith('/views/domains.css'));
  ok(shellAt >= 0 && viewAt >= 0, `both sheets are linked (shell #${shellAt}, domains #${viewAt})`);
  ok(viewAt > shellAt, 'views/domains.css loads AFTER shell.css — so an equal-specificity font-family here would WIN');
  const monoRule = declFor(shellCss, '.mono', 'font-family');
  eq(monoRule, 'var(--font-mono)', 'shell.css .mono still declares var(--font-mono) — the rule everything above relies on');

  // Every class the executed renderer pairs with `mono` must be free of a
  // font-family declaration in this view's own sheet.
  const monoPartners = new Set();
  if (renderIssueRow && HEALTH_KEYS.length) {
    for (const key of HEALTH_KEYS) {
      for (const run of textRuns(renderIssueRow(key, SENTINEL_ISSUE, false))) {
        if (!run.classes.includes('mono')) continue;
        for (const c of run.classes) if (c !== 'mono') monoPartners.add(c);
      }
    }
  }
  ok(monoPartners.size > 0, `${monoPartners.size} class(es) ride alongside mono on health rows: ${[...monoPartners].join(', ')}`);
  // v3.89.0: shared/section.css is linked after shell.css too, so it is held
  // to the same rule.
  const kitCss = readFileSync(path.join(ROOT, 'src/public/next/shared/section.css'), 'utf8');
  for (const cls of monoPartners) {
    const ff = declFor(domainsCss, `.${cls}`, 'font-family');
    ok(ff === null, `views/domains.css declares no font-family for .${cls}${ff ? ` (found "${ff}", which would beat .mono)` : ''}`);
    const kf = declFor(kitCss, `.${cls}`, 'font-family');
    ok(kf === null, `shared/section.css declares no font-family for .${cls}${kf ? ` (found "${kf}", which would beat .mono)` : ''}`);
  }
}

// ── §8 positive controls ───────────────────────────────────────────────────
section('§8 POSITIVE CONTROLS — every detector is watched failing');
{
  const planted = 'html += \'<span class="dm-row-dot" style="background:#3FBFD8"></span>\';';
  ok(inlineColorStyles(planted).length === 1, '§3 detector FIRES on a planted inline background hex');
  ok(inlineColorStyles('el.setAttribute("style", "width:8px")').length === 0, '§3 detector does NOT fire on a colourless inline style');
  ok(inlineColorStyles('<span style="color: rgba(1,2,3,.5)">').length === 1, '§3 detector FIRES on an inline rgba() too');
}
{
  const cssMissingLight = '.cur-sb-dot-1 { background: var(--entity-500); }';
  ok(declFor(cssMissingLight, '[data-theme="light"] .cur-sb-dot-1', 'background') === null,
    '§5 absence detector returns null when a slot has no [data-theme="light"] rule');
  ok(declFor('[data-theme="light"] .cur-sb-dot-1 { background: #16768C; }', '[data-theme="light"] .cur-sb-dot-1', 'background') === '#16768C',
    '§5 absence detector FIRES on a planted theme-scoped slot rule (so its null on the kit is a finding, not blindness)');
  ok(resolveColor('var(--id-1)', LIGHT_TOKENS, DARK_TOKENS) !== resolveColor('var(--id-1)', DARK_TOKENS, DARK_TOKENS),
    '§5 the slot TOKEN really is themed — one rule, two values — so grading both themes through it grades two palettes');
  // The comment trap, planted: a rule named only inside a CSS comment must NOT
  // be read as a rule.
  ok(declFor('/* [data-theme="light"] .cur-sb-dot-9 { background: #FFF; } */', '[data-theme="light"] .cur-sb-dot-9', 'background') === null,
    '§4 detector is not satisfied by a selector that appears only in a CSS comment');
}
{
  const failing = resolveColor('var(--entity-500)', LIGHT_TOKENS, DARK_TOKENS);   // the OLD light value
  const lightSurfaceActive = resolveColor('var(--surface-active)', LIGHT_TOKENS, DARK_TOKENS);
  const cr = contrast(failing, lightSurfaceActive);
  ok(cr < FLOOR_NON_TEXT, `§5 detector FIRES on the pre-fix value: ${failing} on ${lightSurfaceActive} = ${r2(cr)} < 3.0`);
  eq(r2(cr), 1.85, 'and it reproduces the 1.85 figure CLAUDE.md records for this exact pairing');
}
{
  const converged = ['#16768C', '#16768D', '#438126', '#925E13', '#C33345', '#63637A'];
  let min = Infinity;
  for (let i = 0; i < converged.length; i++) for (let j = i + 1; j < converged.length; j++) min = Math.min(min, deltaE2000(converged[i], converged[j]));
  ok(min < DE_FLOOR, `§6 detector FIRES on a converged palette (min ΔE ${r2(min)}) — six passing-but-identical dots are a broken feature`);
}
{
  // §7 controls: a renderer that drops mono from the main span, and one that
  // puts a slug in the sans meta column — the exact shape this change fixed.
  const sansMain = (type, issue) => `<div class="dm-issue-row"><span class="dm-issue-main">${issue.sourceFile} → [[${issue.linkText}]]</span></div>`;
  const sansMeta = (type, issue) => `<div class="dm-issue-row"><span class="mono dm-issue-main">${issue.path}</span><span class="dm-issue-meta">suggests ${issue.suggestedTarget}</span></div>`;
  const clean = (type, issue) => `<div class="dm-issue-row"><span class="mono dm-issue-main">${issue.path}</span><span class="dm-issue-meta">suggests <span class="mono">${issue.suggestedTarget}</span></span></div>`;
  ok(monoOffences(sansMain, ['brokenLinks']).length > 0, '§7 detector FIRES when .dm-issue-main loses mono');
  ok(monoOffences(sansMeta, ['brokenLinks']).length > 0, '§7 detector FIRES when the meta column renders a slug in the body face');
  ok(monoOffences(clean, ['brokenLinks']).length === 0, '§7 detector stays quiet on the corrected shape (so its firing above is a finding)');
  const plantedSheet = '.dm-issue-main { font-size: 11px; font-family: var(--font-sans); }';
  ok(declFor(plantedSheet, '.dm-issue-main', 'font-family') === 'var(--font-sans)',
    '§7b detector FIRES on a planted sans font-family for a mono-carrying class');
  ok(declFor('.dm-issue-main { font-size: 11px; }', '.dm-issue-main', 'font-family') === null,
    '§7b detector does NOT fire on a rule with no font-family (so its firing above is a finding)');

{
  // §5's BACKDROP resolver, watched failing. It must return null — not a
  // guess — on anything it cannot honestly composite, because a null is what
  // turns into a reported ✗ upstream, and a guess would turn into a green
  // reading of a surface nobody measured.
  const fake = new Map([['--mat-sidebar', 'linear-gradient(#111, #222)'], ['--canvas', '#0C0C14']]);
  ok(resolveSurface('var(--mat-sidebar)', fake, fake) === null,
    '§5 detector: resolveSurface REFUSES a gradient backdrop rather than guessing');
  const noCanvas = new Map([['--mat-sidebar', 'rgba(21,21,31,0.92)']]);
  ok(resolveSurface('var(--mat-sidebar)', noCanvas, noCanvas) === null,
    '§5 detector: resolveSurface REFUSES a translucent plane whose --canvas it cannot resolve');
  const good = new Map([['--mat-sidebar', 'rgba(21,21,31,0.92)'], ['--canvas', '#0C0C14']]);
  eq(resolveSurface('var(--mat-sidebar)', good, good), '#14141E',
    '§5 detector: and it DOES resolve the well-formed pair (so the two nulls above are findings, not blindness)');
}
}

console.log(`\nPassed: ${passed}   Failed: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
