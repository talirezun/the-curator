#!/usr/bin/env node
/**
 * test-constellation-paper.js — OFFLINE. THE LIGHT STAGE (LM-1…LM-8, owner
 * 2026-12-07): the Map follows the app's theme. Every figure here is
 * RE-COMPUTED from the hexes in the token files, so an edit that walks a
 * colour under a floor reds rather than ships.
 *
 *   §1  the palette on the light stage: every slot's map rung (--map-id-N,
 *       tokens/color.css) ≥ 3:1 on the light --space-bg; a white number on
 *       each ≥ 4.5:1; each domain's NAME ink (78 % rung + --ink-1000, on its
 *       near-opaque plate over its own cloud) ≥ 4.5:1; the via label and
 *       leader ink (--text-2) ≥ 4.5:1; the gate's three look-alikes (sky,
 *       olive, cyan-teal) parted as 30 % washes (ΔE00 ≥ 14) while every slot
 *       keeps its hue family (OKLCH hue within 22° of its identity rung) and
 *       all twelve stay ≥ 7.5 apart (the identity palette's own floor)
 *   §2  no raw colour in the map's stylesheets: no hex, rgb(), hsl() or
 *       colour keyword in constellation.css or chat-page.css — tokens only
 *   §3  no rule in constellation.css paints --ink-50 / --ink-1000 directly: a
 *       mark ON the stage is --cst-mark, a number ON a domain colour is
 *       --cst-on-c (a token declaration may alias them; a property may not)
 *   §4  one surface, one ink: every kit token the DARK blocks restate (.cst,
 *       .cst-layers, .chp-map-head) is given back to the light theme
 *       (inherit) in its light block — a token restated dark later and
 *       forgotten here would paint a dark control on the light stage
 *   §5  LM-5: the legend's and the domain counts' words are theme-neutral
 *       ("full colour", never "bright")
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { IDENTITY_PALETTE } from '../src/public/next/shared/identity-palette.js';
import { LAYER_STATE, domainCounts } from '../src/public/next/shared/constellation/model.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 700) : '')); }
}

// ── colour arithmetic (WCAG 2 contrast, CIEDE2000, OKLCH) ─────────────────
const hexRgb = (h) => { const m = /^#([0-9a-fA-F]{6})$/.exec(String(h).trim()); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };
const rgbHex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const lum = (h) => { const [r, g, b] = hexRgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** color-mix(in srgb, a t, b) — on the encoded values, as the browser does */
const mix = (a, b, t) => { const A = hexRgb(a); const B = hexRgb(b); return rgbHex(A.map((v, i) => v * t + B[i] * (1 - t))); };
function toLab(hex) {
  const [r, g, b] = hexRgb(hex).map(lin);
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047); const Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b); const Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
function dE00(h1, h2) {
  const [L1, a1, b1] = toLab(h1); const [L2, a2, b2] = toLab(h2);
  const C1 = Math.hypot(a1, b1); const C2 = Math.hypot(a2, b2); const Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Math.pow(Cb, 7) / (Math.pow(Cb, 7) + Math.pow(25, 7))));
  const ap1 = (1 + G) * a1; const ap2 = (1 + G) * a2; const Cp1 = Math.hypot(ap1, b1); const Cp2 = Math.hypot(ap2, b2);
  const hf = (b, a) => { if (a === 0 && b === 0) return 0; const h = Math.atan2(b, a) * 180 / Math.PI; return h < 0 ? h + 360 : h; };
  const hp1 = hf(b1, ap1); const hp2 = hf(b2, ap2); const dLp = L2 - L1; const dCp = Cp2 - Cp1;
  let dhp = 0; if (Cp1 * Cp2 !== 0) { dhp = hp2 - hp1; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin(dhp * Math.PI / 360);
  const Lbp = (L1 + L2) / 2; const Cbp = (Cp1 + Cp2) / 2;
  let hbp = hp1 + hp2; if (Cp1 * Cp2 !== 0) { if (Math.abs(hp1 - hp2) > 180) hbp += (hbp < 360 ? 360 : -360); hbp /= 2; }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * Math.PI / 180) + 0.24 * Math.cos(2 * hbp * Math.PI / 180) + 0.32 * Math.cos((3 * hbp + 6) * Math.PI / 180) - 0.20 * Math.cos((4 * hbp - 63) * Math.PI / 180);
  const dth = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2)); const Rc = 2 * Math.sqrt(Math.pow(Cbp, 7) / (Math.pow(Cbp, 7) + Math.pow(25, 7)));
  const Sl = 1 + (0.015 * Math.pow(Lbp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbp - 50, 2)); const Sc = 1 + 0.045 * Cbp; const Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dth * Math.PI / 180) * Rc;
  return Math.sqrt(Math.pow(dLp / Sl, 2) + Math.pow(dCp / Sc, 2) + Math.pow(dHp / Sh, 2) + Rt * (dCp / Sc) * (dHp / Sh));
}
function okHue(hex) {
  const [r, g, b] = hexRgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b); const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b); const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s; const bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  return (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360;
}
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

// ── the token files, the dark (:root) and light blocks apart ──────────────
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
function blocks(css) {
  const c = stripComments(css);
  const at = c.indexOf('[data-theme="light"]');
  const decl = (src) => { const m = new Map(); for (const d of src.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) m.set(d[1], d[2].trim()); return m; };
  return { dark: decl(c.slice(0, at)), light: decl(c.slice(at)) };
}
const COLOR = blocks(read('src/public/next/tokens/color.css'));
const IDENT = blocks(read('src/public/next/tokens/identity.css'));
function resolve(theme, name, depth = 0) {
  const v = (COLOR[theme].get(name) ?? IDENT[theme].get(name) ?? COLOR.dark.get(name) ?? IDENT.dark.get(name));
  if (v == null || depth > 6) return null;
  const m = /^var\((--[a-z0-9-]+)\)$/.exec(v);
  return m ? resolve(theme, m[1], depth + 1) : v.toUpperCase();
}

console.log('§1 the palette on the light stage');
const STAGE = resolve('light', '--space-bg');
const WHITE = resolve('light', '--ink-0');
const INK = resolve('light', '--ink-1000');
ok(STAGE === '#EFF1F7' && resolve('dark', '--space-bg') === '#0B0E1C', 'LM-2: the light stage is the soft cool #EFF1F7; the dark space keeps #0B0E1C', { STAGE });
ok(contrast(STAGE, resolve('light', '--canvas')) < 1.2 && contrast(STAGE, resolve('light', '--canvas')) > 1.04, 'LM-2: the stage is one step off the page (a surface, not a slab): ' + contrast(STAGE, resolve('light', '--canvas')).toFixed(2) + ':1 on --canvas');
const RUNG = Array.from({ length: 12 }, (_, i) => resolve('light', '--map-id-' + (i + 1)));
ok(RUNG.every((h) => hexRgb(h)), 'every slot has a map rung on the light stage (--map-id-1…12 resolve to a hex)', RUNG);
ok(Array.from({ length: 12 }, (_, i) => resolve('dark', '--map-id-' + (i + 1))).every((h, i) => h === IDENTITY_PALETTE.dark[i]), 'the dark map rungs ARE the identity palette (the dark map is untouched)');
// ONE COLOUR PER DOMAIN (owner, 2026-12-07): the light map's rungs and the identity palette's light rungs are the SAME twelve values
// (sky #005ADB, olive #7D7800 and cyan-teal #018076 were tuned for this stage and are now the identity rungs too)
ok(RUNG.every((h, i) => h === IDENTITY_PALETTE.light[i].toUpperCase()), '★ one colour per domain: every light map rung (--map-id-N) EQUALS the identity palette\'s light rung — the map, Sources and the sidebar draw a domain the same', RUNG);
ok(['#005ADB', '#7D7800', '#018076'].every((h, k) => RUNG[[0, 1, 3][k]] === h), 'the three rungs tuned for the stage (sky, olive, cyan-teal) keep their tuned values as the identity rungs');
const identityCss = read('src/public/next/tokens/identity.css');
ok(['--id-1:  #005ADB', '--id-2:  #7D7800', '--id-4:  #018076'].every((d) => identityCss.includes(d)), 'tokens/identity.css (the sidebar dots, Sources numbers) carries the same three light values');
const rows = RUNG.map((h, i) => ({ slot: i + 1, h, onStage: contrast(h, STAGE), white: contrast(WHITE, h), name: contrast(mix(h, INK, 0.78), mix(STAGE, h, 0.96)) }));
console.log('    slot  rung     dot:stage  white:dot  name:plate');
for (const r of rows) console.log('    ' + String(r.slot).padStart(4) + '  ' + r.h + '  ' + r.onStage.toFixed(2).padStart(8) + '  ' + r.white.toFixed(2).padStart(8) + '  ' + r.name.toFixed(2).padStart(9));
ok(rows.every((r) => r.onStage >= 3), '★ every domain dot ≥ 3:1 on the light stage (lowest ' + Math.min(...rows.map((r) => r.onStage)).toFixed(2) + ':1)', rows.filter((r) => r.onStage < 3));
ok(rows.every((r) => r.white >= 4.5), '★ every white number ≥ 4.5:1 on its domain colour (lowest ' + Math.min(...rows.map((r) => r.white)).toFixed(2) + ':1)', rows.filter((r) => r.white < 4.5));
ok(rows.every((r) => r.name >= 4.5), '★ every domain NAME (78 % rung + ink) ≥ 4.5:1 on its near-opaque plate over its own cloud (lowest ' + Math.min(...rows.map((r) => r.name)).toFixed(2) + ':1)', rows.filter((r) => r.name < 4.5));
const T2 = resolve('light', '--text-2'); const T3 = resolve('light', '--text-3'); const T1 = resolve('light', '--text');
ok(contrast(T2, STAGE) >= 4.5 && contrast(T2, mix(STAGE, '#FFFFFF', 0.86)) >= 4.5, '★ the gate: a via title and a leader line (--text-2) ≥ 4.5:1 on the stage and on a title\'s veil (' + contrast(T2, STAGE).toFixed(2) + ':1)');
ok(contrast(T1, STAGE) >= 4.5 && contrast(T3, STAGE) >= 3, 'the stage\'s other inks: --text ' + contrast(T1, STAGE).toFixed(2) + ':1, --text-3 (a line, a quiet word) ' + contrast(T3, STAGE).toFixed(2) + ':1');
const wash = (h) => mix(h, STAGE, 0.3);
const trio = [[1, 2], [1, 4], [2, 4]].map(([a, b]) => ({ pair: a + '↔' + b, washed: dE00(wash(RUNG[a - 1]), wash(RUNG[b - 1])), was: dE00(wash(IDENTITY_PALETTE.light[a - 1]), wash(IDENTITY_PALETTE.light[b - 1])) }));
for (const t of trio) console.log('    washes ' + t.pair + ': ΔE00 ' + t.washed.toFixed(1) + ' (identity rungs: ' + t.was.toFixed(1) + ')');
ok(trio.every((t) => t.washed >= 14), '★ the gate: sky, olive and cyan-teal parted on the light stage — every pair ≥ 14 ΔE00 as a 30 % wash (lowest ' + Math.min(...trio.map((t) => t.washed)).toFixed(1) + '; the identity rungs: ' + Math.min(...trio.map((t) => t.was)).toFixed(1) + ')', trio);
const hues = RUNG.map((h, i) => hueGap(okHue(h), okHue(IDENTITY_PALETTE.light[i])));
ok(hues.every((d) => d <= 22), 'one hue family per slot: every map rung within 22° (OKLCH) of its identity rung (largest ' + Math.max(...hues).toFixed(1) + '°)', hues.map((d) => d.toFixed(1)));
let minPair = Infinity; let who = '';
for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) { const d = dE00(RUNG[i], RUNG[j]); if (d < minPair) { minPair = d; who = (i + 1) + '↔' + (j + 1); } }
ok(minPair >= 7.5, 'all twelve map rungs stay ≥ 7.5 ΔE00 apart, the identity palette\'s own floor (closest ' + who + ' ' + minPair.toFixed(1) + ')');

console.log('§2 no raw colour in the map\'s stylesheets');
const CST = read('src/public/next/shared/constellation/constellation.css');
const CHP = read('src/public/next/views/chat/chat-page.css');
const RAW = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|(?<![-\w])(?:white|black|red|green|blue|gray|grey|silver|navy|yellow|orange|purple)(?![-\w])/;
for (const [name, css] of [['constellation.css', CST], ['chat-page.css', CHP]]) {
  const decls = [...stripComments(css).matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/g)].filter((m) => RAW.test(m[2]));
  ok(decls.length === 0, '★ ' + name + ': every colour is a token — no hex, rgb(), hsl() or colour keyword in any declaration', decls.map((m) => m[0]).slice(0, 6));
}

console.log('§3 a mark or a number on the stage goes through its token');
const direct = [...stripComments(CST).matchAll(/(^|[;{\s])([a-z-]+)\s*:\s*([^;{}]*var\(--ink-(?:50|1000)\)[^;{}]*);/g)].filter((m) => !m[2].startsWith('--'));
ok(direct.length === 0, '★ no rule in constellation.css paints --ink-50 or --ink-1000 directly (a token declaration may alias them; a property reads --cst-mark / --cst-on-c / the restated kit tokens)', direct.map((m) => m[2] + ': ' + m[3]).slice(0, 8));
ok(/--cst-mark:\s*var\(--text\)/.test(CST) && /--cst-on-c:\s*var\(--ink-0\)/.test(CST), 'on the light stage a mark is the text ink and a number on a domain colour is white');

console.log('§4 one surface, one ink: every dark restatement is given back in light');
function blockOf(css, selector) {
  const c = stripComments(css); const out = [];
  const re = new RegExp('(^|\\})\\s*' + selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g');
  for (const m of c.matchAll(re)) out.push(m[2]);
  return out.join('\n');
}
const names = (body) => [...body.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]).filter((n) => !n.startsWith('--cst-') && !n.startsWith('--chp-'));
for (const [file, css, dark, light] of [['constellation.css', CST, '.cst', '[data-theme="light"] .cst'], ['constellation.css', CST, '.cst-layers', '[data-theme="light"] .cst-layers'], ['chat-page.css', CHP, '.chp-map-head', '[data-theme="light"] .chp-map-head']]) {
  const d = names(blockOf(css, dark)); const lb = blockOf(css, light);
  // given back (inherit), or — where the light stage needs its own (MAP-15's OFF switch) — restated light
  const missing = d.filter((n) => !new RegExp(n.replace(/-/g, '\\-') + ':\\s*(inherit|var\\(--(?:text|surface|border|accent|ink-(?:0|25|50|100|200|300|400)))\\b').test(lb));
  ok(d.length >= 7 && missing.length === 0 && /color-scheme:\s*light/.test(lb), '★ ' + file + ' ' + dark + ': all ' + d.length + ' restated kit tokens are given back to the light theme (inherit, or a light value), color-scheme light', missing);
}

console.log('§5 LM-5: theme-neutral words');
const only = LAYER_STATE.legend({ kind: 'concept', faint: ['entity', 'summary'] });
ok(only === 'full colour = concepts · other pages faint', 'the legend\'s "Only" entry: "' + only + '" (one word in both themes)');
const dc = domainCounts({ pages: 240, bright: { count: 179 } });
ok(dc === '179 of 240 pages in full colour' && !/bright/.test(dc), 'a domain\'s count with a type faint: "' + dc + '"');

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
