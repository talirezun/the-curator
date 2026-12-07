#!/usr/bin/env node
/**
 * test-constellation-flat.js — OFFLINE. The Map's STILL drawing,
 * shared/viz.js constellationFlat (Light's "still drawing", the no-WebGL and
 * reduced-power baseline; CN-15, CN-18) — and the files that make the moving
 * map load (the vendored three.js, the import map, the space token).
 *
 *   §1  a figure like the seven: the picture aria-hidden, the facts as text —
 *       every number with its title, the unlinked words, the via pages
 *   §2  the same numbers and dashed rings as the moving map; `drawBadges:
 *       false` leaves the numbers to the host's real buttons (and the ring
 *       to them); a page with no position (a map still being arranged) is
 *       placed on a circle, never dropped
 *   §3  escape-first: a title is text, never markup
 *   §4  the whole brain: one cloud and one name per domain
 *   §5  NOT one of the seven (VIZ_KINDS unchanged — bend B2), and a bad
 *       colour never reaches a style attribute
 *   §6  the vendored three.js: pinned files and hashes (VERSION), LICENSE kept,
 *       only core + bloom + composer + orbit (+ the passes they import); the
 *       import map in index.html points at them; the space token is defined
 *       once, in tokens/color.css
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { constellationFlat, constellationFlatLayout, VIZ_KINDS } from '../src/public/next/shared/viz.js';
import { UNLINKED, screenWordFaults } from '../src/public/next/shared/constellation/model.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); }
}
const C = '#B6D431';
const ANSWER = {
  width: 904, height: 900, view: 'answer',
  nodes: [
    { id: 'a', x: 0.1, y: 0.2, kind: 'quoted', n: 1, title: 'Notes on Wild Miso', colour: C },
    { id: 'b', x: 0.3, y: 0.3, kind: 'quoted', n: 2, title: 'Zelemma Field Notes on Miso (2024)', colour: C },
    { id: 'c', x: 0.9, y: 0.8, kind: 'quoted', n: 3, title: 'Haloth Field Notes on Koji (2003)', colour: C, unlinked: true },
    { id: 'v', x: 0.2, y: 0.5, kind: 'via', title: 'via Siluno Brewery', colour: C },
    { id: 'r', x: 0.6, y: 0.1, kind: 'read', colour: C, ring: true },
  ],
  edges: [['a', 'b', 1], ['a', 'v', 0.6], ['v', 'b', 0.6]],
};
const facts = (html) => [...html.matchAll(/<li>([^<]*)<\/li>/g)].map((m) => m[1]);

console.log('§1 a figure with its facts as text');
{
  const h = constellationFlat(ANSWER);
  ok(/^<figure class="kit-viz kit-viz-constellation" data-viz="constellation">/.test(h), 'a kit figure, data-viz="constellation"');
  ok(/<svg class="kit-viz-svg cst-flat"[^>]*aria-hidden="true"/.test(h), 'the picture is aria-hidden');
  const f = facts(h);
  ok(f[0] === '1 Notes on Wild Miso' && f[1] === '2 Zelemma Field Notes on Miso (2024)' && f[2] === '3 Haloth Field Notes on Koji (2003) — ' + UNLINKED, 'every number with its title, in order, and the unlinked words', f);
  ok(f.includes('via Siluno Brewery'), 'the via page is in the text');
  ok(/class="kit-viz-alt-title">The pages behind this answer</.test(h), 'labelled "The pages behind this answer"');
  ok(screenWordFaults(h.replace(/<[^>]*>/g, ' ')).length === 0, 'no forbidden word in the drawing\'s words (its text, not its code names)');
}

console.log('§2 the same numbers and rings');
{
  const h = constellationFlat(ANSWER);
  ok((h.match(/class="cst-flat-badge"/g) || []).length === 3 && (h.match(/class="cst-flat-num"[^>]*>\d</g) || []).length === 3, 'three numbered badges');
  ok((h.match(/class="cst-flat-unlinked"/g) || []).length === 1, 'the dashed ring on the unlinked page');
  ok((h.match(/class="cst-flat-ring"/g) || []).length === 1, 'the faint ring on the read page linked from many pages');
  const host = constellationFlat({ ...ANSWER, drawBadges: false });
  ok(!/cst-flat-badge|cst-flat-num|cst-flat-unlinked/.test(host), 'drawBadges false: the numbers and the ring are left to the host\'s buttons');
  ok(facts(host).length === facts(h).length, 'and the text alternative is unchanged');
  const L = constellationFlatLayout(ANSWER);
  const xs = L.placed.items.map((it) => [it.x, it.y]);
  ok(xs.every(([x, y]) => x >= 40 && x <= 864 && y >= 40 && y <= 860), 'every page fitted inside the box', xs);
  const arranging = constellationFlat({ width: 600, height: 400, view: 'answer', nodes: [{ id: 'p', kind: 'quoted', n: 1, title: 'A', colour: C }, { id: 'q', kind: 'quoted', n: 2, title: 'B', colour: C }] });
  ok((arranging.match(/class="cst-flat-badge"/g) || []).length === 2, 'pages with no position (a map still being arranged) are placed on a circle, never dropped');
}

console.log('§3 escape-first');
{
  const h = constellationFlat({ width: 400, height: 300, view: 'answer', nodes: [{ id: 'x', x: 0, y: 0, kind: 'quoted', n: 1, title: '<img src=x onerror=alert(1)> & "q"', colour: C }] });
  ok(!/<img/.test(h) && /&lt;img src=x onerror=alert\(1\)&gt; &amp; &quot;q&quot;/.test(h), 'a title is text, never markup');
  const bad = constellationFlat({ width: 400, height: 300, view: 'answer', nodes: [{ id: 'x', x: 0, y: 0, kind: 'quoted', n: 1, title: 'A', colour: 'red;background:url(x)' }] });
  ok(!/url\(x\)/.test(bad) && /--cst-c:#A8A8BC/.test(bad), '§5 a colour that is not #rrggbb never reaches a style attribute');
}

console.log('§4 the whole brain');
{
  const h = constellationFlat({ width: 904, height: 900, view: 'brain', landmarks: [{ id: 'f', label: 'Fermentation', x: 3, y: 0, colour: C, count: 1500 }, { id: 'o', label: 'Ocean Science', x: -1.5, y: 2.6, colour: '#E34CBB', count: 1100 }] });
  ok((h.match(/class="cst-flat-cloud"/g) || []).length === 2 && /FERMENTATION/.test(h) && /OCEAN SCIENCE/.test(h), 'one cloud and one name per domain');
  ok(facts(h).join('|') === 'Fermentation · 1,500 pages|Ocean Science · 1,100 pages', 'the text says each domain and its pages', facts(h));
}

console.log('§5 not one of the seven');
{
  ok(JSON.stringify(VIZ_KINDS) === JSON.stringify(['ring', 'bars', 'stack', 'relay', 'steps', 'grid', 'flow']), 'VIZ_KINDS is still the seven (the Map is bend B2, an eighth part beside them)');
}

console.log('§6 the vendored three.js, the import map, the space token');
{
  const V = path.join(ROOT, 'src/public/next/vendor/three');
  const list = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = path.join(d, f); if (statSync(p).isDirectory()) walk(p); else list.push(path.relative(V, p).split(path.sep).join('/')); } };
  walk(V);
  const want = ['LICENSE', 'VERSION', 'three.core.js', 'three.module.js', 'addons/controls/OrbitControls.js', 'addons/postprocessing/EffectComposer.js', 'addons/postprocessing/MaskPass.js', 'addons/postprocessing/Pass.js', 'addons/postprocessing/RenderPass.js', 'addons/postprocessing/ShaderPass.js', 'addons/postprocessing/UnrealBloomPass.js', 'addons/shaders/CopyShader.js', 'addons/shaders/LuminosityHighPassShader.js'];
  ok(JSON.stringify(list.sort()) === JSON.stringify(want.slice().sort()), 'only core + bloom + composer + orbit (and the passes and shaders they import)', list);
  ok(/MIT License/.test(readFileSync(path.join(V, 'LICENSE'), 'utf8')) && /Copyright © 2010-2\d{3} three\.js authors/.test(readFileSync(path.join(V, 'LICENSE'), 'utf8')), 'the MIT licence is kept');
  const ver = readFileSync(path.join(V, 'VERSION'), 'utf8');
  ok(/three\.js 0\.187\.0/.test(ver), 'pinned: three.js 0.187.0');
  const rows = [...ver.matchAll(/^([0-9a-f]{64})  \.\/(.+)$/gm)];
  const mism = rows.filter(([, h, f]) => createHash('sha256').update(readFileSync(path.join(V, f))).digest('hex') !== h).map((r) => r[2]);
  ok(rows.length === 11 && mism.length === 0, 'every vendored file matches its pinned sha256 (' + rows.length + ' files)', mism);
  const imports = [];
  for (const f of list.filter((x) => x.startsWith('addons/'))) for (const m of readFileSync(path.join(V, f), 'utf8').matchAll(/^\s*(?:import|export)[^;]*?from\s+'([^']+)'/gm)) imports.push([f, m[1]]);
  const unresolved = imports.filter(([f, spec]) => spec !== 'three' && !list.includes(path.posix.normalize(path.posix.join(path.posix.dirname(f), spec))));
  ok(unresolved.length === 0, 'every addon import resolves to a vendored file or "three"', unresolved);
  const html = readFileSync(path.join(ROOT, 'src/public/next/index.html'), 'utf8');
  const map = html.match(/<script type="importmap">([^<]*)<\/script>/);
  let parsed = null; try { parsed = JSON.parse(map[1]); } catch { parsed = null; }
  ok(parsed && parsed.imports.three === '/next/vendor/three/three.module.js' && parsed.imports['three/addons/'] === '/next/vendor/three/addons/', 'index.html\'s one import map line points at the vendored files', map && map[1]);
  ok(html.indexOf('type="importmap"') < html.indexOf('src="/next/app.js"'), 'the import map comes before the first module script');
  ok(/<link rel="stylesheet" href="\/next\/shared\/constellation\/constellation\.css">/.test(html), 'constellation.css is linked (test-css-tokens finds stylesheets from index.html)');
  const color = readFileSync(path.join(ROOT, 'src/public/next/tokens/color.css'), 'utf8');
  const sb = [...color.matchAll(/--space-bg:\s*(#[0-9A-Fa-f]{6})/g)].map((m) => m[1]);
  // RETIRED (LM-1, owner 2026-12-07): "--space-bg in tokens/color.css: dark and
  // restated under light with the SAME value (the space is dark in both themes)".
  // The stage follows the theme now; scripts/test-constellation-paper.js grades it.
  ok(sb.length === 2 && sb[0].toUpperCase() === '#0B0E1C' && sb[1].toUpperCase() === '#EFF1F7', '--space-bg in tokens/color.css: the dark navy space under :root, the soft cool light stage (LM-2) under light', sb);
}

console.log('§7 a far page never squeezes the answer into a corner (integration)');
{
  // seven quoted pages close together, one unlinked page far away (c5's 5)
  const nodes = [];
  for (let i = 0; i < 7; i++) nodes.push({ id: 'p' + i, x: 0.1 + (i % 3) * 0.02, y: 0.2 + Math.floor(i / 3) * 0.02, kind: 'quoted', n: i + 1, title: 'Page ' + (i + 1), colour: C });
  nodes.push({ id: 'far', x: 4.0, y: 3.0, kind: 'quoted', n: 8, title: 'Far page', colour: C, unlinked: true });
  const o = { width: 900, height: 800, view: 'answer', nodes, edges: [['p0', 'p1'], ['p1', 'p2']], box: { x0: 40, y0: 90, x1: 860, y1: 710 } };
  const L = constellationFlatLayout(o);
  const pts = nodes.filter((n) => n.id !== 'far').map((n) => L.at(n.id));
  const span = Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));
  ok(span > 0.5 * (860 - 40), '★ the seven close pages fill the drawing (span ' + Math.round(span) + ' px of 820), not a corner', span);
  const f = L.at('far');
  const onEdge = Math.min(Math.abs(f[0] - 40), Math.abs(f[0] - 860), Math.abs(f[1] - 90), Math.abs(f[1] - 710)) < 1;
  ok(onEdge && f[0] > 450 && f[1] > 400, '★ the far page sits on the box\'s edge, toward where it is (down and right)', f);
  ok(L.far.length === 1 && L.far[0].id === 'far', 'it is the one page marked far', L.far);
  const h = constellationFlat(o);
  ok((h.match(/class="cst-flat-far"/g) || []).length === 1, 'a short dashed leader points on from it');
  ok(h.includes('Far page') && h.includes(UNLINKED), 'its number, title and "not linked" words are still said');
  const near = constellationFlatLayout({ ...o, nodes: nodes.filter((n) => n.id !== 'far') });
  ok(near.far.length === 0, 'CONTROL: with no far page nothing is marked far');
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
