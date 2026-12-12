#!/usr/bin/env node
/**
 * test-button-centring.js — OFFLINE. v4.17.0 package K, owner A4: the label of
 * a button sits on the button's centre, at every size, in both themes.
 *
 * What is computed here, from the REAL stylesheets (not a source-line grep):
 *   · the cascade of `.btn` / `.btn-xs` in shell.css (last declaration wins),
 *     with `var()` and `calc()` resolved (--control-md/-sm from tokens, the
 *     border width, --btn-optical);
 *   · per size: the line height is an even whole number of px (14 md / 12 sm);
 *   · the label's offset from the button centre = (top padding − bottom
 *     padding) / 2 + the font's own sit-low offset. The font offset is the
 *     one MEASURED number (scripts/e2e-button-centring.mjs, the running app:
 *     the mean of the lowercase and capital centres, +0.98 px md / +0.60 px
 *     sm in the system sans, identical in light and dark) — so this test
 *     also holds that the correction removes it to within 0.5 px;
 *   · the tokens are theme-independent (no `[data-theme]` rule touches a
 *     button's height, padding, font or line-height), so one answer is the
 *     answer for both themes;
 *   · kit-seg options and listbox buttons end up the same outer height as the
 *     `.btn` of their tier, and the icon button has no lift.
 * The REAL measurement (getBoundingClientRect, real fonts, light and dark) is
 * scripts/e2e-button-centring.mjs.
 *
 * Mutations proven (restored by cp, sha256 checked): the old
 * `padding-bottom`-free `.btn` (no lift) → red; `line-height: 1` again → red;
 * `.btn-xs` lift of 1px → red; kit-seg `min-height` without the −2px → red.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = path.join(ROOT, 'src/public/next');
const read = (p) => readFileSync(path.join(NEXT, p), 'utf8');
let passed = 0; let failed = 0;
function ok(c, m, d) { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + JSON.stringify(d).slice(0, 400) : '')); } }
const section = (s) => console.log('\n' + s);

const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** Every `selector { body }` whose selector list contains `sel` EXACTLY, in file order. */
function blocks(css, sel) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(strip(css))) !== null) {
    const sels = m[1].split(',').map((x) => x.trim());
    if (sels.includes(sel)) out.push(m[2]);
  }
  return out;
}
const decls = (body) => Object.fromEntries(body.split(';').map((d) => d.trim()).filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));
function cascade(css, sels) {
  const props = {};
  for (const sel of sels) for (const b of blocks(css, sel)) Object.assign(props, decls(b));
  return props;
}
const tokenCss = ['material.css', 'space.css', 'shape.css', 'base.css'].map((f) => read('tokens/' + f)).join('\n') + '\n' + read('shell.css');
function tokenPx(name) {
  const m = new RegExp(name + '\\s*:\\s*([\\d.]+)px').exec(strip(tokenCss));
  return m ? parseFloat(m[1]) : NaN;
}
/** Resolve a length: `Npx`, `0`, `var(--x)` (a px token), `calc(var(--x) * N)`. */
function px(v, vars) {
  if (v === undefined) return 0;
  v = String(v).trim();
  let m;
  if ((m = /^calc\(\s*var\((--[\w-]+)\)\s*\*\s*([\d.]+)\s*\)$/.exec(v))) return px('var(' + m[1] + ')', vars) * parseFloat(m[2]);
  if ((m = /^var\((--[\w-]+)\)$/.exec(v))) return vars[m[1]] !== undefined ? px(vars[m[1]], vars) : tokenPx(m[1]);
  if ((m = /^([\d.]+)px$/.exec(v))) return parseFloat(m[1]);
  if (v === '0') return 0;
  return NaN;
}

const SHELL = read('shell.css');
const BUTTON = read('shared/button.css');
/** The measured offset of the system sans's optical centre (mean of lowercase and capitals) below its line box centre, px. */
const FONT_SITS_LOW = { md: 0.98, sm: 0.60 };
const TIERS = { md: ['.btn'], sm: ['.btn', '.btn-xs'] };

function geometry(tier) {
  const p = cascade(SHELL, TIERS[tier]);
  const vars = Object.fromEntries(Object.entries(p).filter(([k]) => k.startsWith('--')));
  // Variables declared on `.btn` itself AND the shell's `--btn-border-w` (declared on a different rule).
  const bw = px('var(--btn-border-w)', {});
  const h = px(p.height, vars);
  const padT = px(p['padding-top'] !== undefined ? p['padding-top'] : /^\s*(\S+)/.exec(p.padding || '0')[1], vars);
  const padB = p['padding-bottom'] !== undefined ? px(p['padding-bottom'], vars) : px((p.padding || '0').trim().split(/\s+/).length === 1 ? p.padding : (p.padding.trim().split(/\s+/)[0]), vars);
  const lh = px(p['line-height'] !== undefined ? p['line-height'] : /\/\s*([\d.]+px|[\d.]+)\s+/.exec(p.font || '') && /\/\s*([\d.]+px|[\d.]+)/.exec(p.font)[1], vars);
  return { p, h, bw, padT, padB, lh, optical: px('var(--btn-optical)', vars) };
}

section('§1  the geometry, per size, computed from the stylesheets');
for (const tier of ['md', 'sm']) {
  const g = geometry(tier);
  const want = tier === 'md' ? 32 : 28;
  ok(g.h === want, tier + ': the height is the tier token (' + want + ' px)', g);
  ok(Number.isFinite(g.lh) && g.lh > 0, tier + ': the line height is a fixed px length (not the old unitless 1)', g.p['line-height']);
  ok(Number.isInteger(g.lh) && g.lh % 2 === 0 && g.lh === (tier === 'md' ? 14 : 12), tier + ': the line height is an EVEN whole number of px (' + g.lh + ', was the odd ' + (tier === 'md' ? 13 : 11) + ')', g);
  ok(g.h - 2 * g.bw - g.padT - g.padB - g.lh >= 8, tier + ': the label has room inside the button (padding and border never squeeze the line)', g);
  // The label's centre relative to the button's: padding shifts it by (padT − padB)/2; the font sits low by FONT_SITS_LOW.
  const off = (g.padT - g.padB) / 2 + FONT_SITS_LOW[tier];
  ok(Math.abs(off) <= 0.5, tier + ': label centre within 0.5 px of the button centre (' + off.toFixed(2) + ' px)', { off, g });
  ok(g.optical === (tier === 'md' ? 1 : 0.5) && g.padB === 2 * g.optical, tier + ': the lift is --btn-optical (' + g.optical + ' px) taken from the bottom padding', g);
}

section('§2  both themes — nothing theme-scoped re-tunes a button\'s geometry');
{
  const themed = [];
  const re = /([^{}]*\[data-theme[^{}]*)\{([^{}]*)\}/g;
  let m;
  const css = strip(SHELL) + strip(BUTTON);
  while ((m = re.exec(css)) !== null) {
    if (/\.btn\b|\.kit-btn\b/.test(m[1]) && /(^|;|\s)(height|padding[\w-]*|line-height|font|font-size|min-height)\s*:/.test(m[2])) themed.push(m[1].trim());
  }
  ok(themed.length === 0, 'no `[data-theme]` rule sets a button\'s height, padding, font or line-height — one answer for light and dark', themed);
}

section('§3  the icon stays on the centre; the icon button is not lifted');
{
  ok(/\.btn svg\s*\{[^}]*top:\s*var\(--btn-optical\)/.test(strip(SHELL)), 'every icon inside a button is pushed back down by the same --btn-optical (so a glyph stays on the centre)');
  const ibtn = cascade(BUTTON, ['.kit-btn-icon']);
  ok(ibtn.padding === '0', 'the square icon button has no padding, so no lift', ibtn);
  ok(cascade(BUTTON, ['.kit-btn-icon svg']).top === '0', 'and its glyph is not pushed down either', cascade(BUTTON, ['.kit-btn-icon svg']));
  ok(!/kit-/.test(strip(SHELL).slice(strip(SHELL).indexOf('--btn-optical: 1px'), strip(SHELL).indexOf('--btn-optical: 1px') + 400)), 'shell.css names no kit- class in the centring block (the kit owns its own prefixes)');
}

section('§4  same-tier controls are the same height');
{
  const seg = cascade(read('shared/tabs.css'), ['.kit-seg-opt']);
  const segBorder = 1; // `.kit-seg { border: 1px solid }`
  const optH = px((seg['min-height'] || '').replace(/^calc\((.*)\)$/, '$1').replace(/\s*-\s*2px$/, ''), {});
  ok(/-\s*2px\)$/.test(seg['min-height'] || '') && optH === 32 && optH - 2 + 2 * segBorder === 32, 'a kit-seg option is control-md − 2 px inside the strip\'s 1 px border: the strip is exactly a md button (32 px)', seg['min-height']);
  const lb = cascade(read('shared/listbox.css'), ['.lb-btn.btn-xs']);
  ok(px(lb.height, {}) === 28, '`.lb-btn.btn-xs` is the 28 px tier (it rendered 32 px before)', lb);
  const lbMd = cascade(read('shared/listbox.css'), ['.lb-btn']);
  ok(px(lbMd.height, {}) === 32, '`.lb-btn` is the 32 px tier', lbMd);
}

console.log('\n' + (failed ? '✗' : '✓') + ' test-button-centring: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
