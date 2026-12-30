#!/usr/bin/env node
/**
 * test-live-flow.js — OFFLINE. shared/live-flow.js and the flow additions to
 * shared/live-steps.js / live-steps.css: geometry, non-destructive tone updates,
 * guarded queued journeys, counted glows, first-paint news filtering, and CSS rules.
 */
import { readFileSync } from 'node:fs';

let passed = 0; let failed = 0;
const ok = (c, m, x) => { if (c) { passed++; console.log(`  ✓ ${m}`); } else { failed++; console.log(`  ✗ ${m}${x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 500) : ''}`); } };

// ── minimal DOM fakes ────────────────────────────────────────────────────
let reduced = false;
let allowAnimate = true;
let deferAnims = false;
let signSize = null;
const anims = [];
const pendingAnims = [];

function flushAnims() {
  while (pendingAnims.length) pendingAnims.shift()();
}

function makeClassList(initial = '') {
  const set = new Set(String(initial).split(/\s+/).filter(Boolean));
  return {
    add: (...c) => c.forEach((x) => set.add(x)),
    remove: (...c) => c.forEach((x) => set.delete(x)),
    contains: (c) => set.has(c),
  };
}

function parseAttrs(str) {
  const out = {};
  for (const m of str.matchAll(/([a-zA-Z0-9_-]+)="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

function makeEl(tag, rect = null) {
  const attrs = {};
  let html = '';
  const el = {
    tagName: tag.toLowerCase(),
    className: '',
    textContent: '',
    style: {},
    children: [],
    parentNode: null,
    isConnected: true,
    writes: 0,
    _rect: rect,
    classList: makeClassList(),
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    setAttribute(k, v) { attrs[k] = String(v); },
    appendChild(ch) { ch.parentNode = el; el.children.push(ch); return ch; },
    remove() {
      if (!el.parentNode) return;
      const i = el.parentNode.children.indexOf(el);
      if (i >= 0) el.parentNode.children.splice(i, 1);
      el.parentNode = null;
    },
    getBoundingClientRect() { return el._rect || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; },
    getClientRects() { return el._rect && el._rect.width > 0 ? [el._rect] : []; },
    querySelector(sel) {
      if (sel === '.kl-lines') return el._svg || null;
      if (sel === '.kl-signs') return el._signs || null;
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '.kl-lines path.kl-line' || sel === 'path.kl-line') {
        const host = el._svg || el;
        return host.children.filter((c) => c.tagName === 'path');
      }
      return [];
    },
    get innerHTML() { return html; },
    set innerHTML(v) {
      html = String(v);
      el.writes++;
      if (el.tagName === 'svg') {
        el.children = [];
        for (const m of html.matchAll(/<path\s+([^>]+)\/>/g)) {
          const p = makeEl('path');
          const a = parseAttrs(m[1]);
          for (const [k, val] of Object.entries(a)) p.setAttribute(k, val);
          p.classList = makeClassList(a.class || '');
          el.appendChild(p);
        }
      }
    },
  };
  if (signSize && tag.toLowerCase() === 'span') {
    el.offsetWidth = signSize.w;
    el.offsetHeight = signSize.h;
  }
  if (allowAnimate) {
    el.animate = (keyframes, options) => {
      let finished;
      if (deferAnims) finished = new Promise((res) => pendingAnims.push(res));
      else finished = Promise.resolve();
      const rec = { el, keyframes, options, finished };
      anims.push(rec);
      return rec;
    };
  }
  return el;
}

function makeLayer(width = 400, height = 200) {
  const layer = makeEl('span', { left: 10, top: 20, right: 10 + width, bottom: 20 + height, width, height });
  layer._svg = makeEl('svg');
  layer._signs = makeEl('span');
  layer.appendChild(layer._svg);
  layer.appendChild(layer._signs);
  return layer;
}

const makeBox = (l, t, w, h) => makeEl('div', { left: l, top: t, right: l + w, bottom: t + h, width: w, height: h });

globalThis.window = { matchMedia: () => ({ matches: reduced }) };
globalThis.document = { hidden: false, documentElement: {}, createElement: (t) => makeEl(t) };
globalThis.getComputedStyle = () => ({
  getPropertyValue: (n) => ({ '--ease-in-out': 'cubic-bezier(0.45, 0, 0.15, 1)', '--ease-out': 'cubic-bezier(0.20, 0, 0, 1)', '--dur-slower': '400ms' }[n] || ''),
  borderRadius: '8px',
});
globalThis.Element = { prototype: { animate: () => {} } };

const L = await import('../src/public/next/shared/live-steps.js');
const F = await import('../src/public/next/shared/live-flow.js');

console.log('\n(1) curvePath and elbowPath\n');
{
  const a = { l: 0, t: 20, r: 100, b: 80, cx: 50, cy: 50 };
  const b = { l: 200, t: 60, r: 300, b: 120, cx: 250, cy: 90 };
  ok(F.curvePath(a, b) === 'M100 50C150 50 150 90 200 90', 'curvePath produces fixed cubic S-curve', F.curvePath(a, b));
  ok(F.elbowPath(a, b) === 'M100 72 H200', 'elbowPath horizontal overlapping boxes', F.elbowPath(a, b));
  const c = { l: 200, t: 140, r: 300, b: 200, cx: 250, cy: 170 };
  ok(F.elbowPath(a, c) === 'M100 72 H150 V152 H200', 'elbowPath horizontal stepped boxes', F.elbowPath(a, c));
  ok(F.elbowPath(a, c, true) === 'M92 80 V110 H212 V140', 'elbowPath stacked routes from bottom to top', F.elbowPath(a, c, true));
}

console.log('\n(2) layLines\n');
{
  const layer = makeLayer(400, 200);
  const a = makeBox(10, 40, 100, 60);
  const b = makeBox(210, 80, 100, 60);
  const n1 = F.layLines(layer, [{ id: 'a-b', from: a, to: b, tone: 'on', shape: 'curve' }]);
  ok(n1 === 1 && layer._svg.writes === 1, 'draws 1 line and writes once', { n1, writes: layer._svg.writes });
  const pathNode = layer._svg.children[0];
  ok(pathNode && pathNode.getAttribute('data-tone') === 'on' && pathNode.getAttribute('data-k') === 'on', 'sets data-tone and data-k');

  const n2 = F.layLines(layer, [{ id: 'a-b', from: a, to: b, tone: 'on', shape: 'curve' }]);
  ok(n2 === 1 && layer._svg.writes === 1, 'second equal call writes nothing', { n2, writes: layer._svg.writes });

  const n3 = F.layLines(layer, [{ id: 'a-b', from: a, to: b, tone: 'live', shape: 'curve' }]);
  ok(n3 === 1 && layer._svg.writes === 1 && layer._svg.children[0] === pathNode && pathNode.getAttribute('data-tone') === 'live' && pathNode.getAttribute('data-k') === 'live',
    'a new tone keeps the same path node and updates data-tone/data-k', { writes: layer._svg.writes, tone: pathNode.getAttribute('data-tone') });

  const zeroLayer = makeLayer(0, 200);
  const n0 = F.layLines(zeroLayer, [{ id: 'a-b', from: a, to: b, tone: 'on' }]);
  ok(n0 === 0 && zeroLayer._svg.writes === 0, 'layer without width returns 0 and touches nothing', { n0, writes: zeroLayer._svg.writes });
}

console.log('\n(3) journey guards, queue, and cleanup\n');
{
  const layer = makeLayer(400, 200);
  const a = makeBox(10, 40, 100, 60);
  const b = makeBox(210, 80, 100, 60);
  F.layLines(layer, [{ id: 'l1', from: a, to: b, tone: 'on', shape: 'curve' }]);
  const pathNode = layer._svg.children[0];

  reduced = true;
  ok(await F.journey(layer, { line: 'l1', icon: 'page' }) === false && layer._signs.children.length === 0, 'false under reduced motion');
  reduced = false;

  document.hidden = true;
  ok(await F.journey(layer, { line: 'l1', icon: 'page' }) === false && layer._signs.children.length === 0, 'false when document is hidden');
  document.hidden = false;

  const savedAnimate = Element.prototype.animate;
  Element.prototype.animate = undefined;
  allowAnimate = false;
  const noAnimLayer = makeLayer(400, 200);
  F.layLines(noAnimLayer, [{ id: 'l1', from: a, to: b, tone: 'on', shape: 'curve' }]);
  ok(await F.journey(noAnimLayer, { line: 'l1', icon: 'page' }) === false && noAnimLayer._signs.children.length === 0, 'false without Element.animate');
  Element.prototype.animate = savedAnimate;
  allowAnimate = true;

  deferAnims = true;
  anims.length = 0;
  const p1 = F.journey(layer, { line: 'l1', icon: 'page', label: '3', key: 'ev-1' });
  await Promise.resolve(); await Promise.resolve();
  ok(layer._signs.children.length === 1 && pathNode.classList.contains('is-lit'), 'while travelling: one sign and line is lit');
  const dup = await F.journey(layer, { line: 'l1', icon: 'page', key: 'ev-1' });
  ok(dup === false, 'false for a played key');

  const p2 = F.journey(layer, { line: 'l1', icon: 'page' });
  const p3 = F.journey(layer, { line: 'l1', icon: 'page' });
  const p4 = await F.journey(layer, { line: 'l1', icon: 'page' });
  ok(p4 === false, 'false for the fourth at once (MOST = 3)');

  // Release queued journeys one by one (macrotask drains the full microtask chain)
  for (let i = 0; i < 4; i++) { flushAnims(); await new Promise((r) => setTimeout(r, 0)); }
  const res = await Promise.all([p1, p2, p3]);
  ok(res.every((r) => r === true), 'first three journeys all complete as true', res);
  ok(layer._signs.children.length === 0 && !pathNode.classList.contains('is-lit'), 'after finish: sign is gone and line is unlit');
  ok(await F.journey(layer, { line: 'l1', icon: 'page', key: 'ev-1' }) === false, 'played key still false after completion');
  deferAnims = false;

  const remounted = makeLayer(400, 200);
  F.layLines(remounted, [{ id: 'l1', from: a, to: b, tone: 'on', shape: 'curve' }]);
  ok(await F.journey(remounted, { line: 'l1', icon: 'page', key: 'ev-1' }) === false, 'played key survives layer re-mount');
  F.forgetPlayed();
  ok(await F.journey(remounted, { line: 'l1', icon: 'page', key: 'ev-1' }) === true, 'forgetPlayed clears played keys');
  F.forgetPlayed();
}

console.log('\n(4) back runs from 100% to 0%\n');
{
  const layer = makeLayer(400, 200);
  const a = makeBox(10, 40, 100, 60);
  const b = makeBox(210, 80, 100, 60);
  F.layLines(layer, [{ id: 'l1', from: a, to: b, tone: 'on', shape: 'curve' }]);
  anims.length = 0;
  ok(await F.journey(layer, { line: 'l1', back: true, icon: 'handoff' }) === true, 'back journey travels');
  const pathAnim = anims.find((x) => x.keyframes.some((k) => 'offsetDistance' in k));
  ok(pathAnim && pathAnim.keyframes[0].offsetDistance === '100%' && pathAnim.keyframes[1].offsetDistance === '0%' && pathAnim.keyframes[2].offsetDistance === '0%',
    'back runs from 100% to 0%', pathAnim && pathAnim.keyframes);
}

console.log('\n(4b) travelling sign transform keeps front edge at target box\n');
{
  const cases = [
    ['curve rightward', 'curve', makeBox(10, 40, 100, 60), makeBox(210, 80, 100, 60), false, 'translateX(50%)', 'translateX(-50%)'],
    ['curve rightward back', 'curve', makeBox(10, 40, 100, 60), makeBox(210, 80, 100, 60), true, 'translateX(-50%)', 'translateX(50%)'],
    ['curve leftward', 'curve', makeBox(210, 40, 100, 60), makeBox(10, 80, 100, 60), false, 'translateX(-50%)', 'translateX(50%)'],
    ['curve leftward back', 'curve', makeBox(210, 40, 100, 60), makeBox(10, 80, 100, 60), true, 'translateX(50%)', 'translateX(-50%)'],
    ['elbow rightward', 'elbow', makeBox(10, 40, 100, 60), makeBox(210, 80, 100, 60), false, 'translateX(50%)', 'translateX(-50%)'],
    ['elbow rightward back', 'elbow', makeBox(10, 40, 100, 60), makeBox(210, 80, 100, 60), true, 'translateX(-50%)', 'translateX(50%)'],
    ['elbow leftward', 'elbow', makeBox(210, 40, 100, 60), makeBox(10, 80, 100, 60), false, 'translateX(-50%)', 'translateX(50%)'],
    ['elbow leftward back', 'elbow', makeBox(210, 40, 100, 60), makeBox(10, 80, 100, 60), true, 'translateX(50%)', 'translateX(-50%)'],
    ['elbow down', 'elbow', makeBox(40, 10, 100, 60), makeBox(40, 130, 100, 60), false, 'translateY(50%)', 'translateY(-50%)'],
    ['elbow down back', 'elbow', makeBox(40, 10, 100, 60), makeBox(40, 130, 100, 60), true, 'translateY(-50%)', 'translateY(50%)'],
    ['elbow up', 'elbow', makeBox(40, 130, 100, 60), makeBox(40, 10, 100, 60), false, 'translateY(-50%)', 'translateY(50%)'],
    ['elbow up back', 'elbow', makeBox(40, 130, 100, 60), makeBox(40, 10, 100, 60), true, 'translateY(50%)', 'translateY(-50%)'],
  ];
  const allowedKeys = new Set(['offsetPath', 'offsetDistance', 'transform', 'opacity', 'offset', 'easing']);
  for (const [name, shape, from, to, back, tA, tZ] of cases) {
    const layer = makeLayer(400, 300);
    F.layLines(layer, [{ id: 'l1', from, to, tone: 'on', shape }]);
    anims.length = 0;
    const ran = await F.journey(layer, { line: 'l1', back, icon: 'handoff', label: 'T-002' });
    const pathAnim = anims.find((x) => x.keyframes.some((k) => 'offsetDistance' in k));
    const kf = pathAnim && pathAnim.keyframes;
    ok(ran === true && kf && kf[0].transform === tA && kf[1].transform === tZ && kf[2].transform === tZ,
      `${name}: ${tA} -> ${tZ}`, kf);
    const badKey = anims.flatMap((a) => a.keyframes.flatMap((k) => Object.keys(k))).find((k) => !allowedKeys.has(k));
    ok(!badKey, `${name}: only allowed keyframe properties`, badKey);
  }
  // Fallback when layer.__ends is absent: derive sense from path d point order.
  for (const [name, shape, from, to, back, tA, tZ] of [
    ['no-ends elbow rightward', 'elbow', makeBox(10, 40, 100, 60), makeBox(210, 80, 100, 60), false, 'translateX(50%)', 'translateX(-50%)'],
    ['no-ends elbow down back', 'elbow', makeBox(40, 10, 100, 60), makeBox(40, 130, 100, 60), true, 'translateY(-50%)', 'translateY(50%)'],
  ]) {
    const layer = makeLayer(400, 300);
    F.layLines(layer, [{ id: 'l1', from, to, tone: 'on', shape }]);
    layer.__ends = null;
    anims.length = 0;
    const ran = await F.journey(layer, { line: 'l1', back, icon: 'handoff', label: 'T-002' });
    const pathAnim = anims.find((x) => x.keyframes.some((k) => 'offsetDistance' in k));
    const kf = pathAnim && pathAnim.keyframes;
    ok(ran === true && kf && kf[0].transform === tA && kf[1].transform === tZ && kf[2].transform === tZ,
      `${name}: ${tA} -> ${tZ}`, kf);
  }
  // Narrow gap (< sign size) uses tZ for both start and end; wide gap stays tA -> tZ.
  signSize = { w: 36, h: 24 };
  try {
    for (const [name, shape, from, to, tA, tZ] of [
      ['narrow gap rightward', 'elbow', makeBox(10, 40, 100, 60), makeBox(123, 40, 100, 60), 'translateX(-50%)', 'translateX(-50%)'],
      ['narrow gap downward', 'elbow', makeBox(40, 10, 100, 60), makeBox(40, 83, 100, 60), 'translateY(-50%)', 'translateY(-50%)'],
      ['wide gap rightward', 'elbow', makeBox(10, 40, 100, 60), makeBox(210, 40, 100, 60), 'translateX(50%)', 'translateX(-50%)'],
      ['wide gap downward', 'elbow', makeBox(40, 10, 100, 60), makeBox(40, 130, 100, 60), 'translateY(50%)', 'translateY(-50%)'],
    ]) {
      const layer = makeLayer(400, 300);
      F.layLines(layer, [{ id: 'l1', from, to, tone: 'on', shape }]);
      anims.length = 0;
      const ran = await F.journey(layer, { line: 'l1', icon: 'handoff', label: 'T-002' });
      const pathAnim = anims.find((x) => x.keyframes.some((k) => 'offsetDistance' in k));
      const kf = pathAnim && pathAnim.keyframes;
      ok(ran === true && kf && kf[0].transform === tA && kf[1].transform === tZ && kf[2].transform === tZ,
        `${name}: ${tA} -> ${tZ}`, kf);
    }
  } finally {
    signSize = null;
  }
}

console.log('\n(5) glow is counted, never Infinity\n');
{
  const layer = makeLayer(400, 200);
  const b = makeBox(210, 80, 100, 60);
  anims.length = 0;
  ok(await F.glow(layer, b, 2) === true, 'glow runs and returns true');
  ok(anims[0] && anims[0].options.iterations === 2 && Number.isFinite(anims[0].options.iterations), 'glow uses requested count (2)', anims[0] && anims[0].options);
  ok(layer.children.every((c) => c.className !== 'kl-glow'), 'glow element is removed after finish');

  anims.length = 0;
  ok(await F.glow(layer, b, 99) === true && anims[0].options.iterations === 4, 'glow caps iterations at 4', anims[0] && anims[0].options);
  anims.length = 0;
  ok(await F.glow(layer, b, Number.POSITIVE_INFINITY) === true && anims[0].options.iterations === 4 && Number.isFinite(anims[0].options.iterations),
    'glow with Infinity is capped at 4, never Infinity', anims[0] && anims[0].options);
}

{
  const layer = makeLayer(400, 200);
  const b = makeBox(210, 80, 100, 60);
  reduced = true;
  anims.length = 0;
  F.slideIn(b);
  ok(await F.glow(layer, b) === false && anims.length === 0, 'glow and slideIn move nothing under reduced motion');
  reduced = false;
}

console.log('\n(6) createNews\n');
{
  const news = F.createNews();
  ok(news.see('p1', [{ id: 'a', is: '1' }]).length === 0, 'first look says nothing');
  ok(news.see('p1', [{ id: 'a', is: '1' }]).length === 0, 'same state says nothing');
  const ch = news.see('p1', [{ id: 'a', is: '2' }]);
  ok(ch.length === 1 && ch[0].id === 'a' && ch[0].is === '2', 'a change is reported once', ch);
  ok(news.see('p1', [{ id: 'a', is: '2' }]).length === 0, 'same changed state says nothing next time');
  ok(news.see('p1', [{ id: 'b', is: '1' }]).length === 0, 'unknown id without fresh says nothing');
  const fr = news.see('p1', [{ id: 'c', is: '1', fresh: true }]);
  ok(fr.length === 1 && fr[0].id === 'c', 'unknown id with fresh === true is new', fr);
  ok(news.see('p1', [{ id: 'a', is: '' }, { id: 'd', is: null, fresh: true }]).length === 0, 'empty or null is never new');
  ok(news.see('p2', [{ id: 'a', is: '9', fresh: true }]).length === 0, 'another where learns anew and says nothing');
}

console.log('\n(7) CSS rules and reduced motion\n');
{
  const css = readFileSync(new URL('../src/public/next/shared/live-steps.css', import.meta.url), 'utf8');
  const frames = css.match(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})+/g).join(' ').match(/([a-z-]+):/g);
  ok(frames.every((x) => ['transform:', 'opacity:'].includes(x)), 'every keyframe only uses transform or opacity', [...new Set(frames)]);
  const redIdx = css.indexOf('@media (prefers-reduced-motion: reduce)');
  const flowCss = css.slice(css.indexOf('.kl-flow'), redIdx >= 0 ? redIdx : css.length);
  const trans = [...flowCss.matchAll(/transition:\s*([^;]+);/g)].map((m) => m[1].trim()).filter((v) => !/^none\b/.test(v));
  const transProps = trans.flatMap((t) => t.split(',').map((p) => p.trim().split(/\s+/)[0]));
  ok(transProps.length > 0 && transProps.every((p) => ['transform', 'opacity', 'stroke'].includes(p)),
    'flow transitions only use transform, opacity, or stroke', transProps);
  const redBlock = redIdx >= 0 ? css.slice(redIdx) : '';
  ok(redBlock.includes('.kl-sign') && redBlock.includes('.kl-glow') && redBlock.includes('.kl-line'),
    'reduced-motion block names kl-sign, kl-glow, and kl-line');
}

console.log('\n(8) live-steps.js exports preserved\n');
{
  const old = ['STATES', 'place', 'placeChoice', 'route', 'stack', 'share', 'line', 'liveSteps', 'framesBetween', 'GAP_MS', 'TRIP_MS', 'pace'];
  ok(old.every((k) => k in L), 'every export of live-steps.js at 931f89ad still exists', old.filter((k) => !(k in L)));
  ok(Array.isArray(L.LINE_TONES) && L.LINE_TONES.length === 6 && typeof L.flowLayer === 'function', 'LINE_TONES and flowLayer exported');
  const fl = L.flowLayer(' data-x="1"');
  ok(fl.includes('class="kl-flow"') && fl.includes('data-morph-owned') && fl.includes('class="kl-lines"') && fl.includes('class="kl-signs"') && fl.includes('data-x="1"'),
    'flowLayer renders expected markup', fl);
}

console.log('\n(9) line tone WCAG contrast (>= 3:1 dark and light; on >= 1.4x idle)\n');
{
  const colorCss = readFileSync(new URL('../src/public/next/tokens/color.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const stepsCss = readFileSync(new URL('../src/public/next/shared/live-steps.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  const parseDecls = (block) => {
    const map = {};
    for (const m of (block || '').matchAll(/(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);/g)) map[m[1]] = m[2].trim();
    return map;
  };
  const rootMatch = /:root\s*\{([^}]*)\}/.exec(colorCss);
  const lightMatch = /\[data-theme="light"\]\s*\{([^}]*)\}/.exec(colorCss);
  const darkVars = parseDecls(rootMatch && rootMatch[1]);
  const lightVars = { ...darkVars, ...parseDecls(lightMatch && lightMatch[1]) };

  const resolveToken = (vars, name, seen = new Set()) => {
    if (seen.has(name)) return null;
    seen.add(name);
    const v = vars[name];
    if (!v) return null;
    const m = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*\)$/.exec(v);
    return m ? resolveToken(vars, m[1], seen) : v;
  };
  const hexToRgb = (hex) => {
    const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const lum = ([r, g, b]) => {
    const ch = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  };
  const contrast = (a, b) => {
    const la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };

  const ruleStroke = (selRe) => {
    const m = selRe.exec(stepsCss);
    if (!m) return null;
    const sm = /stroke\s*:\s*([^;]+);/.exec(m[1]);
    return sm ? sm[1].trim() : null;
  };
  const extractVar = (val) => {
    const m = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*\)$/.exec(val || '');
    return m ? m[1] : null;
  };

  const cssIdle = extractVar(ruleStroke(/\.kl-lines\s+\.kl-line\s*\{([^}]*)\}/));
  const cssOn = extractVar(ruleStroke(/\.kl-lines\s+\.kl-line\[data-tone="on"\]\s*\{([^}]*)\}/));
  const cssLiveRaw = ruleStroke(/\.kl-lines\s+\.kl-line\[data-tone="live"\]\s*\{([^}]*)\}/);
  const cssLiveMatch = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*,\s*var\(\s*(--[a-zA-Z0-9_-]+)\s*\)\s*\)$/.exec(cssLiveRaw || '');
  const cssNeed = extractVar(ruleStroke(/\.kl-lines\s+\.kl-line\[data-tone="need"\]\s*\{([^}]*)\}/));
  const cssBad = extractVar(ruleStroke(/\.kl-lines\s+\.kl-line\[data-tone="bad"\]\s*\{([^}]*)\}/));
  const cssDone = extractVar(ruleStroke(/\.kl-lines\s+\.kl-line\[data-tone="done"\]\s*\{([^}]*)\}/));

  ok(cssIdle === '--text-faint', 'CSS idle tone reads --text-faint', cssIdle);
  ok(cssOn === '--text-3', 'CSS on tone reads --text-3', cssOn);
  ok(!!cssLiveMatch && cssLiveMatch[1] === '--brain' && cssLiveMatch[2] === '--accent', 'CSS live tone reads var(--brain, var(--accent))', cssLiveRaw);
  ok(cssNeed === '--st-need', 'CSS need tone reads --st-need', cssNeed);
  ok(cssBad === '--status-err', 'CSS bad tone reads --status-err', cssBad);
  ok(cssDone === '--st-done', 'CSS done tone reads --st-done', cssDone);

  const grounds = ['--canvas', '--surface', '--surface-raised', '--surface-sunken'];
  const worstContrast = (vars, token) => {
    const fg = hexToRgb(resolveToken(vars, token));
    if (!fg) return 0;
    return Math.min(...grounds.map((g) => {
      const bg = hexToRgb(resolveToken(vars, g));
      return bg ? contrast(fg, bg) : 0;
    }));
  };

  const tones = [
    ['idle', cssIdle],
    ['on', cssOn],
    ['live', cssLiveMatch ? cssLiveMatch[2] : null],
    ['live (you)', '--brain-you'],
    ['live (team)', '--brain-team'],
    ['live (agents)', '--brain-agents'],
    ['need', cssNeed],
    ['bad', cssBad],
    ['done', cssDone],
  ];

  const results = {};
  for (const [label, token] of tones) {
    const d = worstContrast(darkVars, token);
    const l = worstContrast(lightVars, token);
    results[label] = { d, l };
    console.log(`  ${label} (${token}): dark ${d.toFixed(2)}:1 · light ${l.toFixed(2)}:1`);
    ok(d >= 3 && l >= 3, `${label} (${token}) contrast >= 3:1 in dark (${d.toFixed(2)}) and light (${l.toFixed(2)})`);
  }
  const darkRatio = results.on.d / results.idle.d;
  const lightRatio = results.on.l / results.idle.l;
  ok(darkRatio >= 1.4 && lightRatio >= 1.4,
    `on is at least 1.4x idle in dark (${darkRatio.toFixed(2)}x) and light (${lightRatio.toFixed(2)}x)`);

  // Old route lines (.kl-r::before) match the new lines' contrast and dashed/solid roles.
  const ruleBody = (css, re) => { const m = re.exec(css); return m ? m[1] : null; };
  const declVar = (body, re) => { const m = re.exec(body || ''); return m ? m[1] : null; };
  const rPlainBody = ruleBody(stepsCss, /(?:^|\n)\s*\.kl-r::before\s*\{([^}]*)\}/);
  const rLitBody = ruleBody(stepsCss, /(?:^|\n)\s*\.kl-r\.is-lit::before\s*\{([^}]*)\}/);
  const rDimBody = ruleBody(stepsCss, /(?:^|\n)\s*\.kl-r\.is-dim::before\s*\{([^}]*)\}/);
  const rWaitBody = ruleBody(stepsCss, /(?:^|\n)\s*\.kl-r\.is-wait::before\s*,\s*\.kl-r\.is-need::before\s*\{([^}]*)\}/);
  const rNeedBody = ruleBody(stepsCss, /(?:^|\n)\s*\.kl-r\.is-need::before\s*\{([^}]*)\}/);
  const rBadBody = ruleBody(stepsCss, /(?:^|\n)\s*\.kl-r\.is-bad::before\s*\{([^}]*)\}/);

  const rPlain = declVar(rPlainBody, /background\s*:\s*var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/);
  const rLit = declVar(rLitBody, /background\s*:\s*var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/);
  const rDim = declVar(rDimBody, /border\s*:\s*0\s+dashed\s+var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/);
  const rWait = declVar(rWaitBody, /border\s*:\s*0\s+dashed\s+var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/);
  const rNeed = declVar(rNeedBody, /border-color\s*:\s*var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/);
  const rBad = declVar(rBadBody, /background\s*:\s*var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/);

  ok(rPlain === '--text-faint' && !/\bdashed\b/.test(rPlainBody || ''), '.kl-r::before plain is solid --text-faint', rPlainBody);
  ok(rLit === '--text-3', '.kl-r.is-lit::before is solid --text-3', rLitBody);
  ok(rDim === '--text-faint' && /\bdashed\b/.test(rDimBody || '') && /background\s*:\s*none\b/.test(rDimBody || ''),
    '.kl-r.is-dim::before is dashed --text-faint via border', rDimBody);
  ok(!/\.kl-r\.is-dim(?:::before)?\s*\{[^}]*\bopacity\s*:/.test(stepsCss), 'no opacity on .kl-r.is-dim');

  const normalCss = stepsCss.slice(0, stepsCss.indexOf('@media (prefers-reduced-motion: reduce)'));
  const wideMatch = /@container\s*\(min-width:\s*720px\)\s*\{([\s\S]*?)\n\}/.exec(normalCss);
  ok(/\.kl-r\.is-h:is\([^)]*\.is-dim[^)]*\)::before\s*\{[^}]*border-top-width:\s*2px/.test(normalCss)
    && /\.kl-r\.is-v:is\([^)]*\.is-dim[^)]*\)::before\s*\{[^}]*border-left-width:\s*2px/.test(normalCss)
    && /\.kl-r\.is-hv:is\([^)]*\.is-dim[^)]*\)::before\s*\{[^}]*border-left-width:\s*2px/.test(normalCss)
    && !!(wideMatch && /\.kl-r\.is-hv:is\([^)]*\.is-dim[^)]*\)::before\s*\{[^}]*border-left-width:\s*0\s*;\s*border-top-width:\s*2px/.test(wideMatch[1])),
    '.kl-r.is-dim::before sets dashed border width for h, v, hv narrow and hv wide');

  const rRes = {};
  for (const [label, token] of [['plain', rPlain], ['lit', rLit], ['dim', rDim], ['wait', rWait], ['need', rNeed], ['bad', rBad]]) {
    const d = worstContrast(darkVars, token);
    const l = worstContrast(lightVars, token);
    rRes[label] = { d, l };
    ok(d >= 3 && l >= 3, `.kl-r ${label} (${token}) contrast >= 3:1 in dark (${d.toFixed(2)}) and light (${l.toFixed(2)})`);
  }
  const rDarkRatio = rRes.lit.d / rRes.plain.d;
  const rLightRatio = rRes.lit.l / rRes.plain.l;
  ok(rDarkRatio >= 1.4 && rLightRatio >= 1.4,
    `.kl-r lit is at least 1.4x plain in dark (${rDarkRatio.toFixed(2)}x) and light (${rLightRatio.toFixed(2)}x)`);

  const picsCss = readFileSync(new URL('../src/public/next/views/projects/pictures/pictures.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const ppLit = ruleBody(picsCss, /\.pp-line\s+\.kl-r\.is-lit::before\s*\{([^}]*)\}/);
  ok(!!(ppLit && /background\s*:\s*var\(\s*--brain\s*,\s*var\(\s*--accent\s*\)\s*\)/.test(ppLit)),
    'pictures.css .pp-line .kl-r.is-lit::before uses var(--brain, var(--accent))', ppLit);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
