#!/usr/bin/env node
/**
 * e2e-constellation-small.mjs — A SMALL BRAIN ON THE MAP, in a real browser
 * (v4.19.0, owner finding F22: one domain of 16 pages, full screen on Windows,
 * drew its pages as dots the size of the background stars and its links as
 * good as invisible).
 *
 * A tiny static server in this process hands the stage (shared/constellation/
 * stage.js, the shipped file) invented worlds as route answers: one domain of
 * 1, 5, 16, 50, 150, 499, 500 and 620 pages, and six domains of mixed size.
 * No app server, no wiki, no user data. The layouts are the app's own
 * (computeLayout, ringLayout). Every picture is read at the opening
 * whole-brain view with the words hidden:
 *   · a page's DISC: its width in CSS px where it stands ≥ 40 levels off the stage;
 *   · a LINK: how far the middle of a link stands off the stage (median);
 *   · a background STAR beside them (dark, Full).
 * The sparse gain (stage.js FEW, navigate.js fewGain) can be held off, so the
 * same camera gives the picture before this change:
 *   · 1 … 150 pages read: disc ≥ 6 px, above the stars, links visible, names;
 *   · 500 and more pages: byte-identical pixels with the gain on and off;
 *   · 499 next to 500: no jump;
 *   · zooming never jumps, no upload on a toggle, 0 frames idle.
 * §waiting (F23): the stage's card while a map is opening, queued, failed or not
 * answered, and the map appearing by itself — no press, no reload.
 *   node scripts/e2e-constellation-small.mjs [--out <dir>] [--only <text>] (`--only frame`: that section alone; `loop`, `answer` too) [--table] [--stage <dir>]
 * --stage serves another copy of shared/constellation (a comparison by hand).
 * Self-skips at exit 0 with no browser.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { decodePng } from './visual/png.js';
import { syntheticGraph } from './fixtures/constellation/brain.mjs';
import { computeLayout } from '../src/brain/constellation-layout.js';
import { hubThreshold } from '../src/brain/constellation-graph.js';
import { ringLayout } from '../src/routes/constellation.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const OUT = arg('--out', null); const ONLY = arg('--only', null); const STAGE = arg('--stage', null); const TABLE = args.includes('--table');
if (OUT) mkdirSync(OUT, { recursive: true });
let passed = 0; let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 700) : '')); }
}
const ok1 = (ok, name, detail) => step(name, ok, detail);
if (!findBrowser()) { console.log('⊘ e2e-constellation-small: no Chrome / Chromium / Edge found — skipped.'); process.exit(0); }

// ── the invented worlds ───────────────────────────────────────────────────
const NAMES = ['garden-notes', 'ocean-field', 'clock-repair', 'bread-lab', 'night-sky', 'old-maps'];
function makeDomain(name, n, seed) {
  const g = syntheticGraph(n, { seed, perPage: [1, 4] });
  const degree = g.nodes.map(() => 0); const linksIn = g.nodes.map(() => 0);
  for (const [a, b] of g.edges) { degree[a]++; degree[b]++; linksIn[a]++; }
  const th = hubThreshold(degree); const pos = computeLayout({ nodes: g.nodes, edges: g.edges });
  const cap = (s) => s.replace(/(^|\s)\w/g, (c) => c.toUpperCase());
  return { name, count: n, layout: { domain: name, ready: true, key: name + n, version: 1, count: n, state: 'ready', edges: g.edges, bridges: [],
    nodes: g.nodes.map((nd, i) => ({ id: i, path: nd.path, title: cap(nd.title), kind: nd.kind, degree: degree[i], linksIn: linksIn[i], hub: degree[i] >= th, x: pos[3 * i], y: pos[3 * i + 1], z: pos[3 * i + 2] })) } };
}
const worlds = new Map();
const world = (key, counts) => {
  const doms = counts.map((n, k) => makeDomain(NAMES[k], n, 11 + k)); const ring = ringLayout(doms);
  worlds.set(key, { doms, pages: counts.reduce((a, b) => a + b, 0), landmarks: { domains: doms.map((d, k) => ({ domain: d.name, label: d.name.replace('-', ' '), identitySlot: k + 1, mirror: false, count: d.count, ready: true, centre: ring[k].centre, radius: ring[k].radius })) } });
};
for (const n of [1, 5, 16, 50, 150, 499, 500, 620]) world(String(n), [n]);
world('six', [4, 9, 16, 24, 40, 60]);       // six small domains, 153 pages
world('six-large', [16, 40, 120, 200, 260, 90]); // six domains, 726 pages: as before

const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const HARNESS = (w, theme, mode) => `<!doctype html><html lang="en" data-theme="${theme}"><head><meta charset="utf-8"><title>small</title>
${['tokens/base.css', 'tokens/color.css', 'tokens/identity.css', 'tokens/space.css', 'tokens/shape.css', 'tokens/motion.css', 'tokens/typography.css', 'tokens/material.css', 'shell.css', 'shared/button.css', 'shared/constellation/constellation.css'].map((f) => '<link rel="stylesheet" href="/next/' + f + '">').join('\n')}
<script type="importmap">{ "imports": { "three": "/next/vendor/three/three.module.js", "three/addons/": "/next/vendor/three/addons/" } }</script>
<style>html,body{margin:0;height:100%;background:var(--canvas);overflow:hidden} #host{position:absolute;inset:0}</style></head><body><div id="host"></div>
<script type="module">
import { mountStage } from '/next/shared/constellation/stage.js';
window.__stage = await mountStage(document.getElementById('host'), { mode: '${mode}', reducedMotion: new URLSearchParams(location.search).get('rm') === '1', fetch: (u, i) => fetch('/w/${w}' + u, i),
  onReady: () => { window.__ready = true; }, onPageOpen() {}, onTierChange() {}, onFullScreen() {}, onClose() {}, onAskPage() {}, canAsk: () => false });
</script></body></html>`;
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost'); const p = decodeURIComponent(u.pathname);
  const send = (body, type) => { res.setHeader('Content-Type', type); res.end(body); };
  if (p.startsWith('/h/')) return send(HARNESS(p.slice(3), u.searchParams.get('theme') || 'dark', u.searchParams.get('mode') || 'full'), MIME['.html']);
  const m = /^\/w\/([^/]+)\/api\/constellation\/(.+)$/.exec(p);
  if (m) {
    const w = worlds.get(m[1]);
    if (w.wait === 'down') { res.statusCode = 500; return res.end('{}'); }
    if (w.wait && m[2] === 'landmarks') return send(JSON.stringify({ domains: w.landmarks.domains.map((d) => ({ ...d, ready: !w.wait.only ? false : d.domain !== w.wait.only })) }), 'application/json');
    if (w.wait && (!w.wait.only || m[2] === w.wait.only + '/layout')) { if (u.searchParams.get('again') === '1') { w.wait = null; w.again = true; } res.statusCode = 202; return send(JSON.stringify({ ready: false, ...(w.wait || { state: 'queued' }) }), 'application/json'); }
    if (m[2] === 'landmarks') return send(JSON.stringify(w.landmarks), 'application/json');
    const d = w.doms.find((x) => m[2] === x.name + '/layout');
    if (d) res.setHeader('ETag', '"' + d.layout.key + '"');
    if (d) return send(JSON.stringify(d.layout), 'application/json');
  }
  if (p.startsWith('/next/') && !p.includes('..')) {
    const rel = p.slice(6); const c = 'shared/constellation/';
    try { return send(readFileSync(STAGE && rel.startsWith(c) ? path.join(STAGE, rel.slice(c.length)) : path.join(REPO, 'src/public/next', rel)), MIME[path.extname(p)] || 'application/octet-stream'); } catch { /* 404 */ }
  }
  res.statusCode = 404; res.end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = 'http://localhost:' + server.address().port;

let browser = null;
try {
  browser = await launchBrowser();
  const conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  const until = async (fn, ms = 30000) => { const t0 = Date.now(); for (;;) { let v = null; try { v = await page.evaluate(fn); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout: ' + fn); await delay(60); } };
  const asleep = () => until(() => { const d = window.__stage.debug(); return !d.awake && !d.flight && d.probeState !== 'running' && d.probeState !== 'waiting'; });
  /** Open a world at its opening view, held still (reduced motion: no turn). */
  async function open(w, { vw = 2000, vh = 1250, dpr = 1, theme = 'dark', mode = 'full' } = {}) {
    await page.setViewport(vw, vh, dpr);
    await page.navigate(origin + '/h/' + w + '?theme=' + theme + '&mode=' + mode + '&rm=1');
    await until(() => window.__ready === true); await asleep(); await delay(150);
  }
  const HIDE = '.cst-names, .cst-titles, .cst-badges, .cst-leaders, .cst-rings, .cst-legend, .cst-inset, .cst-head, .cst-navlabels, .cst-marks, .cst-nav, .cst-pcard';
  async function shot({ words = false, name } = {}) {
    await asleep();
    await page.evaluate((s, v) => document.querySelectorAll(s).forEach((e) => { e.style.visibility = v; }), HIDE, words ? '' : 'hidden');
    await delay(120);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    if (OUT && name) writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64'));
    await page.evaluate((s) => document.querySelectorAll(s).forEach((e) => { e.style.visibility = ''; }), HIDE);
    return decodePng(Buffer.from(data, 'base64'));
  }
  /** Discs, links and stars of the picture on screen. */
  async function measure(w, dpr, img) {
    const doms = worlds.get(w).doms; const refs = []; const links = [];
    for (const d of doms) { const o = refs.length; d.layout.nodes.forEach((n) => refs.push({ domain: d.name, path: n.path })); d.layout.edges.forEach(([a, b]) => links.push([o + a, o + b])); }
    const at = await page.evaluate((rs) => { const n = window.__stage.debug().nav; return { xy: rs.map((r) => n.screen(r)), labels: n.labels.length }; }, refs);
    const px = (x, y) => { const X = Math.round(x * dpr); const Y = Math.round(y * dpr); if (X < 0 || Y < 0 || X >= img.width || Y >= img.height) return null; const i = (Y * img.width + X) * img.channels; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
    const bg = px(img.width / dpr - 3, img.height / dpr - 3);
    const off = (c) => (c ? Math.max(Math.abs(c[0] - bg[0]), Math.abs(c[1] - bg[1]), Math.abs(c[2] - bg[2])) : 0);
    const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
    const discs = []; const peaks = [];
    for (const p of at.xy) {
      if (!p || !px(p[0], p[1])) continue; const spans = [];
      for (let k = 0; k < 4; k++) { let t = 0; const c = Math.cos(k * Math.PI / 4); const s = Math.sin(k * Math.PI / 4); for (const sg of [1, -1]) { let r = 0; while (r < 40 && off(px(p[0] + sg * c * r, p[1] + sg * s * r)) >= 40) r += 0.5 / dpr; t += r; } spans.push(t); }
      discs.push(Math.min(...spans)); peaks.push(off(px(p[0], p[1]))); // the narrowest: a link through the disc does not widen it
    }
    const lk = []; for (const [a, b] of links) { const p = at.xy[a]; const q = at.xy[b]; if (!p || !q || Math.hypot(p[0] - q[0], p[1] - q[1]) < 60) continue; const mx = (p[0] + q[0]) / 2; const my = (p[1] + q[1]) / 2; let v = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) v = Math.max(v, off(px(mx + i / dpr, my + j / dpr))); lk.push(v); }
    const r1 = (v) => Math.round(v * 10) / 10;
    return { disc: r1(med(discs)), least: r1(Math.min(...discs)), inView: discs.length, page: med(peaks), link: med(lk), names: at.labels, pages: refs.length };
  }
  const hold = async (on) => { await page.evaluate((v) => { const f = window.__stage.debug().few; if (f) (v ? f.on : f.off)(); }, on); await asleep(); };

  const card = () => page.evaluate(() => { const c = document.querySelector('.cst-wait'); return c && c.getClientRects().length ? c.textContent : ''; });
  const drawn = () => until(() => !document.querySelector('.cst-wait') && document.querySelectorAll('.cst-navlabel:not([hidden])').length >= 4, 12000).then(() => true, () => false);
  const reach = async (w) => { await page.setViewport(1440, 900, 1); await page.navigate(origin + '/h/' + w + '?rm=1'); await until(() => window.__ready === true); await delay(120); };
  const frame = async () => { // §frame (v4.22.0): a moving map adds no element and lays the page out once a frame. One node added per frame made
    // the browser style the whole Ask page again, twice a frame (overlay.js), and the panels were measured after the titles
    const ns = worlds.get('620').doms[0].layout.nodes; const q = [3, 40, 90, 200].map((i, k) => ({ n: k + 1, ref: { domain: NAMES[0], path: ns[i].path }, title: ns[i].title }));
    for (const what of ['titles', 'answer', 'card']) {
      await open('620', { vw: 1440, vh: 900 });
      await page.evaluate((d, c, w, ref) => { const st = window.__stage; if (w === 'answer') { st.beginAnswer({ domain: d, question: 'q', readCount: 4, restore: true }); st.settle({ cited: c }); } else if (w === 'card') st.flyTo(ref); else { const k = st.cameraState(); st.setCamera({ ...k, pos: k.pos.map((v) => v * 0.45) }); } }, NAMES[0], q, what, q[1].ref);
      await asleep(); await page.send('Performance.enable');
      const layouts = async () => (await page.send('Performance.getMetrics')).metrics.find((m) => m.name === 'LayoutCount').value;
      const turn = (n) => page.evaluate(async (k) => {
        const st = window.__stage; let nodes = 0; let grew = 0; const f = st.debug().frames; const c = st.cameraState(); const o = c.pos.map((v, i) => v - c.target[i]);
        const mo = new MutationObserver((l) => { let here = 0; for (const m of l) here += m.addedNodes.length + m.removedNodes.length; nodes += here; if (here) grew++; }); mo.observe(document.querySelector('.cst'), { childList: true, subtree: true });
        for (let i = 1; i <= k; i++) { const a = 0.35 * Math.sin((i / k) * 2 * Math.PI); st.setCamera({ ...c, pos: [c.target[0] + o[0] * Math.cos(a) + o[2] * Math.sin(a), c.target[1] + o[1], c.target[2] - o[0] * Math.sin(a) + o[2] * Math.cos(a)] }); await new Promise((r) => requestAnimationFrame(r)); }
        await new Promise((r) => requestAnimationFrame(r)); mo.disconnect(); return { nodes, grew, frames: st.debug().frames - f, titles: document.querySelectorAll('.cst-navlabel, .cst-title').length, card: [...document.querySelectorAll('.cst-pcard')].some((e) => !e.hidden) };
      }, n);
      await turn(80); await asleep(); const l0 = await layouts(); const r = await turn(80); const per = Math.round(((await layouts()) - l0) / r.frames * 100) / 100;
      step(`★ a moving map (${what}): the same movement again adds or removes no element, one layout a frame`, r.frames >= 70 && r.titles >= 4 && r.nodes === 0 && per <= 1.15 && (what !== 'card' || r.card), { ...r, layoutsPerFrame: per });
    }
  };
  const farLoop = async () => { // §loop (v4.22.0, E1 finding 8): real pointer, the opening view
    await open('six-large', { vw: 1440, vh: 900 });
    await page.evaluate(() => { window.__stage.setTool('select'); window.__stage.setSelection([window.__stage.pageList()[5]]); }); await asleep();
    const mid = () => page.evaluate((d) => { const st = window.__stage; const n = st.debug().nav; const p = st.pageList().filter((r) => r.domain === d).map((r) => n.screen(r)).filter(Boolean); return [0, 1].map((i) => p.reduce((a, q) => a + q[i], 0) / p.length); }, NAMES[4]);
    let at = await mid();
    const drag = async (d) => {
      const pts = [[-d, -d], [d, -d + 9], [d - 9, d], [-d + 9, d - 9], [-d, -d + 9]].map(([x, y]) => [at[0] + x, at[1] + y]);
      const ev = (type, [x, y]) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
      await ev('mousePressed', pts[0]); for (const p of pts.slice(1)) { await ev('mouseMoved', p); await delay(30); }
      const said = await page.evaluate(() => document.querySelector('.cst-lasso-label').textContent); await ev('mouseReleased', pts[4]); await delay(150);
      return { said, n: await page.evaluate(() => window.__stage.getSelection().count) };
    };
    const far = await drag(60);
    ok1(far.said === 'Zoom in to pick pages here' && far.n === 1, '★ a loop around dots too small to pick: "Zoom in to pick pages here", and the selection already made stays', far);
    await page.evaluate((d) => { const s = window.__stage; s.flyTo(s.pageList().find((r) => r.domain === d)); }, NAMES[4]); await asleep(); at = [720, 450];
    const near = await drag(140);
    ok1(/^\d+ pages? · /.test(near.said) && near.n > 1, '★ closer, the same loop takes pages', near);
  };
  const smallAnswer = async () => {
    const nodes = worlds.get('16').doms[0].layout.nodes; const cited = [0, 4].map((i, k) => ({ n: k + 1, ref: { domain: NAMES[0], path: nodes[i].path }, title: nodes[i].title }));
    await open('16', {});
    await page.evaluate((d, c) => { window.__stage.beginAnswer({ domain: d, question: 'q', readCount: 2, restore: true }); window.__stage.settle({ cited: c }); }, NAMES[0], cited);
    await asleep(); await delay(200); const img = await shot({ name: 'answer-16' });
    const peak = await (async () => { const xy = await page.evaluate((rs) => { const n = window.__stage.debug().nav; const lit = new Set(n.lit); return rs.map((r) => ({ p: n.screen(r), lit: lit.has(n.gi(r)) })); }, nodes.map((n) => ({ domain: NAMES[0], path: n.path })));
      const Y1 = (x, y) => { const i = (Math.round(y) * img.width + Math.round(x)) * img.channels; return 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]; };
      // the disc, not the one pixel where its links meet: the mean of 5 × 5
      const Y = (p) => { let t = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) t += Y1(p[0] + a, p[1] + b); return t / 25; };
      const inView = (p) => p && p[0] > 2 && p[1] > 2 && p[0] < img.width - 2 && p[1] < img.height - 2;
      const L = xy.filter((x) => x.lit && inView(x.p)).map((x) => Y(x.p)); const R = xy.filter((x) => !x.lit && inView(x.p)).map((x) => Y(x.p)); return { lit: Math.round(Math.min(...L)), rest: Math.round(Math.max(0, ...R)), n: [L.length, R.length] }; })();
    step('★ the answer focus in a small brain: the dimmest answer page is ≥ 3 × the brightest other page', peak.n[0] >= 2 && peak.lit >= 3 * peak.rest, peak);
    // S1 in a brain of a middle size (release review of v4.22.0: its links were black behind an answer, where the approved
    // picture has about 9 % of the ground lit): links that stand alone are seen, in both themes, and the answer stays far above them.
    for (const w of ['150', '500']) for (const theme of ['dark', 'light']) {
      const ns = worlds.get(w).doms[0].layout.nodes; const q = [3, 9, 21].map((i, k) => ({ n: k + 1, ref: { domain: NAMES[0], path: ns[i].path }, title: ns[i].title }));
      await open(w, { theme });
      await page.evaluate((d, c) => { window.__stage.beginAnswer({ domain: d, question: 'q', readCount: 3, restore: true }); window.__stage.settle({ cited: c }); }, NAMES[0], q);
      await asleep(); await delay(200); const im = await shot({ name: 'answer-' + w + '-' + theme });
      const at = await page.evaluate((ps, d) => { const n = window.__stage.debug().nav; return ps.map((p) => n.screen({ domain: d, path: p })).filter(Boolean); }, q.map((x) => x.ref.path), NAMES[0]);
      const px = (x, y) => { const i = (Math.round(y) * im.width + Math.round(x)) * im.channels; return [im.data[i], im.data[i + 1], im.data[i + 2]]; };
      const ground = []; for (let y = 6; y < im.height - 6; y += 2) for (let x = 6; x < im.width - 6; x += 3) if (!at.some(([a, b]) => Math.hypot(a - x, b - y) < 40)) ground.push(px(x, y));
      const mid = [0, 1, 2].map((c) => { const v = ground.map((p) => p[c]).sort((a, b) => a - b); return v[v.length >> 1]; });
      const off = (p) => Math.max(...p.map((v, c) => Math.abs(v - mid[c])));
      const lit = Math.round(1000 * ground.filter((p) => off(p) >= 8).length / ground.length) / 10; const strong = Math.round(1000 * ground.filter((p) => off(p) >= 80).length / ground.length) / 10;
      const dot = Math.min(...at.map(([x, y]) => { let m = 0; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) m = Math.max(m, off(px(x + a, y + b))); return m; }));
      step('★ ' + w + ' pages, ' + theme + ': behind an answer the brain is faintly lit, the answer far above it', lit >= 3 && strong < 1 && dot >= 100, { groundLit: lit + ' %', strong: strong + ' %', dimmestQuoted: dot });
    }
  };
  if (ONLY === 'frame') await frame();
  else if (ONLY === 'answer') await smallAnswer();
  else if (ONLY === 'loop') await farLoop();
  else if (TABLE) {
    const rows = [];
    const scenes = [];
    for (const w of ['1', '5', '16', '50', '150', '500', '620', 'six', 'six-large']) for (const theme of ['dark', 'light']) scenes.push([w, { theme }]);
    for (const mode of ['full', 'light']) for (const [vw, vh, dpr] of [[1440, 900, 2], [900, 700, 1], [1333, 833, 1.5]]) scenes.push(['16', { mode, vw, vh, dpr }]);
    scenes.push(['16', { mode: 'light' }], ['50', { mode: 'light' }]);
    for (const [w, o] of scenes) {
      const name = [w, o.theme || 'dark', o.mode || 'full', o.vw || 2000, 'x' + (o.dpr || 1)].join('-');
      if (ONLY && !name.includes(ONLY)) continue;
      await open(w, o); const m = await measure(w, o.dpr || 1, await shot());
      if (OUT) await shot({ words: true, name });
      rows.push({ name, ...m }); console.log(name.padEnd(28), JSON.stringify(m));
    }
  } else {
    { // §waiting
      const w = worlds.get('16');
      w.wait = { state: 'queued', waitingFor: 'ingest' }; await reach('16');
      const said = await card(); ok1(/being prepared/.test(said) && /source being added is finished/.test(said), '★ waiting: the stage says the map is being prepared and what it waits for', said);
      if (OUT) await shot({ words: true, name: 'waiting-queued' });
      w.wait = null; ok1(await drawn(), '★ … and it appears by itself when it is ready');
      w.wait = { state: 'failed' }; await reach('16'); const f = await card();
      if (OUT) await shot({ words: true, name: 'waiting-failed' });
      const at = await page.evaluate(() => { const b = document.querySelector('.cst-wait button'); const r = b.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2; return { x, y, hit: document.elementFromPoint(x, y).closest('button') === b }; });
      for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
      ok1(/could not be prepared/.test(f) && at.hit && await drawn() && w.again, '★ a failed layout: said, and a real press on Try again brings the map', { f, at });
      w.wait = 'down'; await reach('16'); const d = await card(); w.wait = null;
      ok1(/could not be prepared/.test(d) && await drawn(), '★ the server does not answer: said, and the map appears by itself once it does', d);
      const s6 = worlds.get('six'); s6.wait = { only: 'old-maps', state: 'queued' }; await reach('six');
      const part = await page.evaluate(() => window.__stage.debug().wait); s6.wait = null;
      ok1(part.card === null && part.part && part.part.missing === 1 && part.part.total === 6 && await card() === '', 'one of six domains missing: the map is drawn, the band gets the one line', part);
      // a person looking around keeps their view when the map is read again
      await open('16', {}); await page.evaluate(() => document.querySelector('.cst-space').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true }))); await asleep();
      const cam = await page.evaluate(() => window.__stage.debug().camera.join()); const keep = w.doms[0].layout; w.doms[0].layout = { ...keep, key: 'again', nodes: keep.nodes.slice(0, 15), edges: keep.edges.filter((e) => e[0] < 15 && e[1] < 15) };
      await page.evaluate(() => window.__stage.refresh()); await asleep(); w.doms[0].layout = keep;
      const aft = await page.evaluate(() => ({ cam: window.__stage.debug().camera.join(), n: window.__stage.pageList().length }));
      ok1(aft.n === 15 && aft.cam === cam, '★ read again under a person who moved the map: the pages change, their view does not', { cam, aft });
    }
    for (const theme of ['dark', 'light']) for (const [w, disc, link, names] of [['1', 9, 0, 1], ['5', 9, 60, 3], ['16', 8, 60, 14], ['50', 5, 50, 25], ['150', 3, 30, 25], ['six', 3, 25, 12]]) {
      await open(w, { theme });
      await hold(false); const off = await measure(w, 1, await shot()); await hold(true); const on = await measure(w, 1, await shot());
      const ok = on.disc >= disc && on.page >= 90 && on.link >= link && on.names >= names && on.least > 0;
      step(`★ ${w} page(s), ${theme}: discs ≥ ${disc} px, links ≥ ${link} off the stage, ≥ ${names} names (without the gain: disc ${off.disc}, page ${off.page}, link ${off.link})`, ok, on);
      if (w === '16') step(`  16, ${theme}: every page opened inside the view`, await page.evaluate((rs) => { const n = window.__stage.debug().nav; const r = document.querySelector('.cst-space').getBoundingClientRect(); return rs.every((x) => { const p = n.screen(x); return p && p[0] > 8 && p[1] > 8 && p[0] < r.width - 8 && p[1] < r.height - 8; }); }, worlds.get('16').doms[0].layout.nodes.map((n) => ({ domain: NAMES[0], path: n.path }))));
    }
    for (const [vw, vh, dpr, mode] of [[1440, 900, 2, 'full'], [1333, 833, 1.5, 'full'], [900, 700, 1, 'full'], [1333, 833, 1.5, 'light'], [900, 700, 1, 'light']]) {
      await open('16', { vw, vh, dpr, mode }); const m = await measure('16', dpr, await shot());
      step(`★ 16 pages at ${vw} wide, density ${dpr}, ${mode}: discs ≥ 6 px, links visible, names`, m.disc >= 6 && m.page >= 150 && m.link >= 50 && m.names >= 10, m);
    }
    const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;
    const BASE = 1000 * Math.hypot(0.75, 1.9); // the fixed whole-brain camera (stage.js GALAXY_DIR)
    for (const w of ['500', '620', 'six-large']) for (const theme of ['dark', 'light']) {
      await open(w, { theme }); await hold(false); const off = await shot(); await hold(true); const on = await shot();
      const d = await page.evaluate(() => { const x = window.__stage.debug(); return { cam: Math.hypot(...x.camera), few: [x.few.gain, x.few.link, x.few.all] }; });
      step(`★ ${w}, ${theme}: as before — the same pixels with and without the gain, the same camera`, same(on, off) && d.few.every((v) => v === 1) && Math.abs(d.cam - BASE) < 1, d);
    }
    {
      const r = {}; for (const w of ['499', '500']) { await open(w, { theme: 'light' }); r[w] = await measure(w, 1, await shot()); }
      step('★ 499 beside 500 pages: no jump in size, light or names', Math.abs(r[499].disc - r[500].disc) <= 0.5 && Math.abs(r[499].link - r[500].link) <= 8 && Math.abs(r[499].names - r[500].names) <= 6, r);
    }
    await open('16', {});
    const sizes = []; for (let k = 0; k < 10; k++) { const m = await measure('16', 1, await shot()); if (m.inView < 3) break; sizes.push(m.disc); await page.evaluate(() => document.querySelector('.cst-space').dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }))); await asleep(); }
    step('★ zooming in step by step: a disc never jumps (0.8 … 1.5 × the step before)', sizes.length >= 3 && sizes.every((v, i) => !i || (v >= sizes[i - 1] * 0.8 && v <= sizes[i - 1] * 1.5)), sizes);
    await open('16', {});
    const up = await page.evaluate(() => { const a = window.__stage.debug().nav.flagsUploads; const s = window.__stage; s.setLayers({ on: { ...s.layers.on, types: true, links: 'all' } }); return window.__stage.debug().nav.flagsUploads - a; });
    await asleep(); const all = await measure('16', 1, await shot());
    step('Links · All and Page types in a small brain: 0 uploads, the links brighter than at rest', up === 0 && all.link > 130, { up, all });
    await frame(); await farLoop();
    const f0 = await page.evaluate(() => window.__stage.debug().frames); await delay(2500); const f1 = await page.evaluate(() => window.__stage.debug().frames);
    step('0 frames in 2.5 s idle', f1 === f0, f1 - f0);
    await smallAnswer();
  }
} finally {
  if (browser) try { await browser.close(); } catch { /* gone */ }
  server.close();
}
if (!TABLE) console.log(`\ne2e-constellation-small: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
