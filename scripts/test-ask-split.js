#!/usr/bin/env node
/**
 * test-ask-split.js — OFFLINE. The Ask column's layout rules (CONTRACT
 * Amendment 6, package G), over the REAL modules and stylesheets:
 *
 *   §1 the split's grip (views/chat/split.js): 420–640, default 500, the keys,
 *      the kept width (curator-next-ask-split-v1), anything unreadable is 500.
 *   §2 the column follows ITS OWN width: `.chp-view` is a container, narrow
 *      under 640; the kit's object page opt-in (`stack: 'container'`) is
 *      byte-identical without it; the head is sticky on a solid background.
 *   §3 the banner above the split (ASK-17): shared/model-retirement.js
 *      publishes --app-banner-h; the map's top follows it; the banner is
 *      sticky above the split.
 *   §4 Ask's ⓘ kept in the column (shared/text.js bindTipToBox, opt-in by
 *      `data-tip-bound`): inside the box, a visible ✕; nothing for any other ⓘ.
 *   §5 the light theme: the framed dark stage, and the rail labels at
 *      --text-2 — contrast ≥ 4.5:1 on the rail's plane (both measured here).
 *   §6 the explainer words (§2.3): chat.page, ask.sources, ask.read ≤ 2 sentences.
 *
 *   node scripts/test-ask-split.js
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const SPLIT = await import('../src/public/next/views/chat/split.js');
const OP = await import('../src/public/next/shared/object-page.js');
const TEXT = await import('../src/public/next/shared/text.js');
const { EXPLAINERS } = await import('../src/public/next/shared/explainers.js');
const { sentenceCount } = await import('../src/public/next/shared/button.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n' + t);
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

// ═════════════════════════════════════════════════════════════════════════
section('§1 the split\'s grip — 420–640, default 500, keys, kept on this computer');
// ═════════════════════════════════════════════════════════════════════════
{
  ok(SPLIT.SPLIT_MIN === 420 && SPLIT.SPLIT_MAX === 640 && SPLIT.SPLIT_DEFAULT === 500, '★ the range is 420–640 px, default 500');
  ok(SPLIT.SPLIT_KEY === 'curator-next-ask-split-v1', 'kept under curator-next-ask-split-v1');
  ok(SPLIT.clampWidth(300) === 420 && SPLIT.clampWidth(900) === 640 && SPLIT.clampWidth(512.6) === 513 && SPLIT.clampWidth('x') === 500 && SPLIT.clampWidth(NaN) === 500,
    '★ a width is clamped into the range and whole; anything unreadable is the default');
  const mem = new Map();
  const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  ok(SPLIT.readWidth(store) === 500, 'nothing kept → 500');
  SPLIT.writeWidth(store, 600);
  ok(SPLIT.readWidth(store) === 600 && JSON.parse(mem.get(SPLIT.SPLIT_KEY)).width === 600, '★ a width written is the width read back (a reload keeps it)');
  mem.set(SPLIT.SPLIT_KEY, '{"width":9999}');
  ok(SPLIT.readWidth(store) === 640, 'a kept width out of range is clamped, never trusted');
  mem.set(SPLIT.SPLIT_KEY, 'not json');
  ok(SPLIT.readWidth(store) === 500, 'a kept value that cannot be read is the default');
  ok(SPLIT.readWidth({ getItem() { throw new Error('denied'); } }) === 500, 'a storage that refuses is the default');
  ok(SPLIT.nextWidth(500, 'ArrowRight', false) === 520 && SPLIT.nextWidth(500, 'ArrowLeft', false) === 480 &&
    SPLIT.nextWidth(500, 'ArrowRight', true) === 560 && SPLIT.nextWidth(630, 'ArrowRight', false) === 640,
    '★ arrows step 20 px (Shift 60), never past the range');
  ok(SPLIT.nextWidth(500, 'Home') === 420 && SPLIT.nextWidth(500, 'End') === 640 && SPLIT.nextWidth(600, 'Enter') === 500 && SPLIT.nextWidth(500, 'a') === null,
    'Home/End go to the ends, Enter resets, other keys are not the grip\'s');
  const src = read('src/public/next/views/chat/split.js');
  ok(/role', 'separator'/.test(src) && /aria-valuemin/.test(src) && /aria-valuenow/.test(src) && /'dblclick'/.test(src) && /'pointerdown'/.test(src) && /tabIndex = 0/.test(src),
    'the grip is a focusable, valued separator (pointer, keys, double-click) — the e2e drives each by real presses');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 the column follows its own width — a container, narrow under 640');
// ═════════════════════════════════════════════════════════════════════════
{
  const css = strip(read('src/public/next/views/chat/chat-page.css'));
  ok(/\.chp-view \{ container: ask \/ inline-size; \}/.test(css), '★ .chp-view is a CSS container (container: ask / inline-size) — the layout follows the column, never the window');
  ok(/@container ask \(max-width: 639px\) \{[^@]*?\.chp-qline:not\(\[hidden\]\) \{ display: block; \}/.test(css), '★ narrow (under 640 px of column): the "↑ Q2" line shows');
  ok(/:root\[data-chat-map="split"\] \.chp-view \{[^}]*width: var\(--ask-col-w\);/.test(css) && /left: calc\(var\(--app-rail-w\) \+ var\(--ask-col-w\)\);/.test(css),
    '★ the split column and the map\'s left edge read ONE width (--ask-col-w), never a fixed 460 px');
  ok(!/460px/.test(css), 'the fixed 460 px is gone');
  const head = /\.chp-head \{([^}]*)\}/.exec(css)[1];
  ok(/position: sticky/.test(head) && /background: var\(--canvas\)/.test(head) && /\.chp-head::after \{[^}]*linear-gradient/.test(css),
    '★ the head is sticky on a SOLID background with a short fade under it (nothing shows through)');
  // the kit opt-in
  const plain = { title: 'T', kicker: 'K', identityDot: 'cur-sb-dot-2', titleInfo: '<span class="kit-tip">i</span>', primaryAction: '<button>x</button>' };
  const a = OP.objectPage(plain);
  const b = OP.objectPage(Object.assign({ stack: 'nope' }, plain));
  const c = OP.objectPage(Object.assign({ stack: 'container' }, plain));
  ok(a === b && !/kit-op-cq/.test(a), '★ the kit\'s object page is byte-identical without the opt-in');
  ok(/class="kit-op kit-op-cq"/.test(c) && /<h1 class="kit-op-title" title="T">T<\/h1>/.test(c), 'with `stack: \'container\'`: kit-op-cq, and the full title on hover');
  const op = strip(read('src/public/next/shared/object-page.css'));
  ok(/@container \(max-width: 639px\) \{[\s\S]*grid-template-areas: "kicker acts" "title title"[\s\S]*-webkit-line-clamp: 2/.test(op),
    '★ narrow: the buttons share the kicker\'s row, the title takes the full width, at most two lines');
  ok(/\.kit-op-cq \.kit-op-title \{[^}]*text-overflow: ellipsis/.test(op), 'wide: one line with an ellipsis beside the buttons');
  ok(!/kit-/.test(css.replace(/chp-[a-z0-9-]+/g, '')), 'chat-page.css restyles no kit- class (the narrow head is the kit\'s own opt-in)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 the banner above the split (ASK-17)');
// ═════════════════════════════════════════════════════════════════════════
{
  const set = [];
  globalThis.document = {
    documentElement: { style: { setProperty: (k, v) => set.push(k + '=' + v) } },
    getElementById: () => null,
  };
  const MR = await import('../src/public/next/shared/model-retirement.js');
  const el = { isConnected: true, getBoundingClientRect: () => ({ height: 57.2 }) };
  ok(MR.publishBannerHeight(el) === 58 && set.pop() === '--app-banner-h=58px', '★ the banner\'s measured height is published as --app-banner-h');
  ok(MR.publishBannerHeight(null) === 0 && set.pop() === '--app-banner-h=0px', '…and 0 when there is no banner');
  delete globalThis.document;
  const css = strip(read('src/public/next/views/chat/chat-page.css'));
  ok(/\.chp-map \{[^}]*top: var\(--app-banner-h\);/.test(css), '★ the map\'s fixed box starts BELOW the banner (it no longer covers it)');
  ok(/:root\[data-chat-map="split"\] #model-retirement-banner \{[^}]*position: sticky;[^}]*top: 0;/.test(css) && /:root\[data-chat-map="split"\] \{ --ask-head-top: var\(--app-banner-h\); \}/.test(css),
    '★ with the split up the banner stays full width above Ask and the map, and Ask\'s head sits under it');
  const mr = read('src/public/next/shared/model-retirement.js');
  ok(/main\.insertBefore\(wrap, viewRoot\);\s*publishBannerHeight\(wrap\);/.test(mr) && /if \(el\) el\.remove\(\);\s*publishBannerHeight\(null\);/.test(mr),
    'drawn → measured; dismissed → 0 (source lines: a DOM insert is not a behaviour Node can drive)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 Ask\'s ⓘ is kept inside the column (data-tip-bound), with a visible ✕');
// ═════════════════════════════════════════════════════════════════════════
{
  const made = [];
  globalThis.document = { createElement: (t) => { const n = { tagName: t, children: [], attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { this.children.push(c); } }; made.push(n); return n; } };
  const mk = (anchorLeft, boxL, boxR) => {
    const attrs = { 'aria-label': 'About Ask' };
    const panel = {
      style: {}, firstChild: null, inserted: null,
      parentElement: { getBoundingClientRect: () => ({ left: anchorLeft, right: anchorLeft + 16 }) },
      getAttribute: (k) => attrs[k], setAttribute: (k, v) => { attrs[k] = v; }, hasAttribute: (k) => k in attrs,
      querySelector: () => null, insertBefore(n) { this.inserted = n; },
    };
    const box = { getBoundingClientRect: () => ({ left: boxL, right: boxR, width: boxR - boxL }) };
    return { panel, box, attrs };
  };
  // the ⓘ near the column's right edge (a long title): the bubble is pulled inside
  const r1 = mk(440, 72, 572);
  const out = TEXT.bindTipToBox(r1.panel, r1.box);
  const left = 440 + out.left;
  ok(out.width === 380 && left >= 72 + 8 && left + out.width <= 572 - 8, '★ the bubble sits INSIDE the column (8 px margins), never past its edges', JSON.stringify(out));
  ok(r1.attrs['data-tip-boxed'] === '' && r1.panel.style.width === '380px', 'its width is capped to the column (≤ 380 px)');
  const x = r1.panel.inserted && r1.panel.inserted.children.find((c) => c.attrs && 'data-tx-close' in c.attrs);
  ok(!!x && x.attrs['aria-label'] === 'Close' && r1.panel.inserted.children[0].textContent === 'About Ask', '★ a visible ✕ (named "Close") and the bubble\'s name');
  const r2 = mk(100, 72, 412);
  const o2 = TEXT.bindTipToBox(r2.panel, r2.box);
  ok(o2.width === 324 && 100 + o2.left >= 80 && 100 + o2.left + o2.width <= 404, 'a 340 px column: the bubble narrows to fit', JSON.stringify(o2));
  delete globalThis.document;
  const src = read('src/public/next/shared/text.js');
  ok(/const box = willOpen && btn\.closest\('\[data-tip-bound\]'\);\s*if \(box\) bindTipToBox\(panel, box\);/.test(src), 'opt-in only: a kit-tip outside a data-tip-bound box is untouched (source line)');
  ok(/closest\('\[data-tx-close\]'\)[\s\S]{0,400}close\(owner\); if \(typeof owner\.focus === 'function'\) owner\.focus\(\);/.test(src), '✕ closes it and focus goes back to the ⓘ (as Escape does)');
  const page = read('src/public/next/views/chat/page.js');
  ok(/class="chp-head" id="chat-head" data-tip-bound/.test(page), 'Ask\'s head is the box (data-tip-bound)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 the light theme — the framed dark stage, the rail labels at ≥ 4.5:1');
// ═════════════════════════════════════════════════════════════════════════
{
  const css = strip(read('src/public/next/views/chat/chat-page.css'));
  // RETIRED (LM-1, owner 2026-12-07): "★ ASK-12: the dark stage in a light frame —
  // a 6 px mat of the page and an outline". The stage follows the theme; the gate
  // asked for ONE 1 px edge round the light map instead of the mat.
  const lightMap = /\[data-theme="light"\] \.chp-map \{[^}]*\}/.exec(css);
  ok(!!lightMap && /border: 1px solid var\(--border-strong\);/.test(lightMap[0]) && !/6px|outline/.test(lightMap[0]),
    '★ LM-1: the light map is the light stage with ONE 1 px edge (no 6 px mat, no outline)', lightMap && lightMap[0]);
  const shell = strip(read('src/public/next/shell.css'));
  ok(/\[data-theme="light"\] \.rail-btn:not\(\.active\) \{ color: var\(--text-2\); \}/.test(shell), '★ owner Q4: one rule — the light rail\'s labels at --text-2, app-wide');
  // the contrast, from the tokens themselves
  const color = read('src/public/next/tokens/color.css');
  const lightAt = (src) => { const m = /^\[data-theme="light"\][^{]*\{/m.exec(src); return m ? m.index : -1; };
  const light = color.slice(lightAt(color));
  const tok = (name) => (new RegExp('--' + name + ':\\s*(#[0-9A-Fa-f]{6})').exec(light) || [])[1];
  const mat = read('src/public/next/tokens/material.css');
  const lightMat = mat.slice(lightAt(mat));
  const sb = /--mat-sidebar:\s*rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/.exec(lightMat);
  const canvasHex = tok('canvas');
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lin = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  const L = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const canvas = hex(canvasHex);
  const a = Number(sb[4]);
  const plane = [1, 2, 3].map((i) => Math.round(Number(sb[i]) * a + canvas[i - 1] * (1 - a)));
  const t2 = ratio(hex(tok('text-2')), plane);
  const t3 = ratio(hex(tok('text-3')), plane);
  ok(t2 >= 4.5, '★ the light rail label (--text-2 ' + tok('text-2') + ') on the rail plane is ' + t2.toFixed(2) + ':1 (≥ 4.5)');
  ok(t2 > t3 + 1, '…and clearly darker than the old --text-3 (' + t3.toFixed(2) + ':1), so it no longer reads as disabled');
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 Ask\'s explainer words (§2.3)');
// ═════════════════════════════════════════════════════════════════════════
{
  const e = EXPLAINERS['chat.page'];
  ok(e.label === 'About Ask' && e.lead === 'Ask your notes a question: the answer is written only from your own pages, and numbers the pages it quotes. The same numbers mark those pages on the Map.' && !e.visual,
    '★ chat.page: "About Ask", the contract\'s two sentences, no frame visual');
  for (const k of ['chat.page', 'ask.sources', 'ask.read']) ok(sentenceCount(EXPLAINERS[k].lead) <= 2, k + ': at most two sentences');
  ok(/stands alone/.test(EXPLAINERS['ask.sources'].lead) && /Map/.test(EXPLAINERS['ask.sources'].lead) && /left out/.test(EXPLAINERS['ask.read'].lead),
    'ask.sources says the numbers match the map and what "stands alone" means; ask.read why a page can be left out');
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-ask-split: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
