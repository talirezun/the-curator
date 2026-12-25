#!/usr/bin/env node
/**
 * e2e-constellation-navigate.mjs — MOVING AROUND THE MAP IN A REAL BROWSER
 * (CN-23, owner 2026-12-06: "the whole point is the navigation").
 *
 * The app on a free port against an ISOLATED world (the demo workspace and
 * the scaled synthetic brain written as wiki pages, its own user-data dir, a
 * FAKE HOME, CURATOR_NO_OPEN, the layouts arranged by the app's own job), the
 * stage mounted on a bare host page as Ask mounts it (onPageOpen, onAskPage,
 * askPrice, canAsk). Every press is a REAL pointer or key event at
 * coordinates (CDP Input), never el.click().
 *
 *   · zoom toward the cursor: a dot under the cursor keeps its pixel (±2 px)
 *     through wheel zooms in and out; the damping ends (0 frames after);
 *   · semantic zoom: no page titles zoomed out, more mid, more close; never
 *     overlapping (labels.js navLabelFaults on the drawn geometry, and the
 *     boxes as drawn by the browser); boxes joined to their dots by leaders;
 *   · the hover card is TRUE: title, domain, kind, "linked from N pages" =
 *     the layout's linksIn, the page's first line read from the file on
 *     disk; its neighbours faintly lit; never under the cursor or a number;
 *   · a click FOCUSES: exactly the page and its one-step neighbours lit
 *     (the layout's edges, both ways); Open reaches the host; the card's
 *     "Ask about this page ›" is FREE (owner Q1, CN-24): it makes the
 *     selection that one page and hands over, nothing priced; a click on
 *     empty space (Move) clears the focus only, never the selection;
 *   · a selection never changes an answer's numbers;
 *   · keyboard: arrows walk the named dots (focus ring, the SR live line),
 *     Enter opens, Esc steps out; double-click flies, double-click on empty
 *     space steps back; the breadcrumb and the inset follow the camera;
 *   · reduced motion: zoom and flight are instant cuts;
 *   · idle: 0 frames after every interaction;
 *   · measured: frame times orbiting and zooming at ~20,000 pages, Full and Light;
 *     and (CN-25) p95 at ~20,000 pages with EVERY layer on and a selection, Full;
 *   · §9 SELECT AND ASK (CN-24, owner (a), Amendment 5 T8/T9): the tool bar
 *     (Move · Select · Layers · − · +, "N selected · Clear" always in Select);
 *     a Move drag turns and selects nothing; a Select drag lassoes and the
 *     camera stays still (the live line while drawing); Shift-drag in Move
 *     lassoes and adds, ⌥-drag removes; a click in Move focuses, Shift-click
 *     toggles; an empty click: Move clears the focus only, Select clears
 *     nothing; Esc in order (lasso · panel · focus · selection · out); ⌘Z
 *     restores; V / S / L; X on a focused number; one announcement per change.
 *
 *   node scripts/e2e-constellation-navigate.mjs [--shots <dir>] [--keep] [--scale 0.3] [--big 20000]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { writeDemoDomains } from './demo-domain.mjs';
import { buildConstellationWorld, etagOf } from './fixtures/constellation/world.mjs';
import { writeConstellationDomains } from './fixtures/constellation/write-world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
const SCALE = args.includes('--scale') ? Number(args[args.indexOf('--scale') + 1]) : 0.3;
const BIG = args.includes('--big') ? Number(args[args.indexOf('--big') + 1]) : 20000;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0; let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900) : '')); }
  return !!ok;
}
const measured = {};

if (!findBrowser()) { console.log('⊘ e2e-constellation-navigate: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

// ── the isolated world ─────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-cnav-'));
const dirs = { home: path.join(base, 'home'), domains: path.join(base, 'domains'), userData: path.join(base, 'user-data') };
mkdirSync(dirs.home, { recursive: true }); mkdirSync(dirs.userData, { recursive: true });
writeDemoDomains(dirs.domains, { now: new Date('2026-12-01T09:00:00Z') });
const WORLD = writeConstellationDomains(dirs.domains, { scale: SCALE }).world;
const ANSWER = WORLD.answer();
// the ~20k brain for the frame-time measure: served through CDP Fetch (no 20k files on disk)
const unit = buildConstellationWorld({ scale: 1 }).totalPages;
const BIGWORLD = buildConstellationWorld({ scale: BIG / unit });

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { HOME: dirs.home, CURATOR_TEST_DOMAINS_DIR: dirs.domains, CURATOR_TEST_USER_DATA_DIR: dirs.userData, CURATOR_NO_OPEN: '1', CURATOR_NO_BG_HEALTH: '1', PORT: String(port), CURATOR_BG_CONSTELLATION: '1', CURATOR_CONSTELLATION_FAST: '1' });
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; }); child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
{
  const t0 = Date.now(); let st = [];
  for (let i = 0; i < 400; i++) { try { st = (await (await fetch(origin + '/api/constellation/status')).json()).domains || []; } catch { st = []; } if (st.length && st.every((d) => d.state === 'ready')) break; await delay(500); }
  step('the app arranged every domain (' + st.length + ' domains, ' + WORLD.totalPages + ' pages)', st.length >= 6 && st.every((d) => d.state === 'ready'), (Date.now() - t0) + ' ms');
}
// the layouts as the app serves them: the test's own truth for links and linksIn
const LAYOUT = {};
for (const d of (await (await fetch(origin + '/api/constellation/landmarks')).json()).domains) {
  const r = await fetch(origin + '/api/constellation/' + encodeURIComponent(d.domain) + '/layout');
  if (r.status === 200) LAYOUT[d.domain] = { ...(await r.json()), label: d.label };
}

const HARNESS = `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><title>Map stage</title>
${['tokens/base.css', 'tokens/color.css', 'tokens/identity.css', 'tokens/space.css', 'tokens/shape.css', 'tokens/motion.css', 'tokens/typography.css', 'tokens/fonts-local.css', 'tokens/material.css', 'shell.css', 'shared/marker.css', 'shared/button.css', 'shared/tabs.css', 'shared/switch.css', 'shared/viz.css', 'shared/constellation/constellation.css'].map((f) => '<link rel="stylesheet" href="/next/' + f + '">').join('\n')}
<script type="importmap">{ "imports": { "three": "/next/vendor/three/three.module.js", "three/addons/": "/next/vendor/three/addons/" } }</script>
<style>html,body{margin:0;height:100%;background:var(--canvas);overflow:hidden} #host{position:absolute;top:0;right:0;width:100%;height:900px}</style>
</head><body><div id="host"></div>
<script type="module">
import { mountStage } from '/next/shared/constellation/stage.js';
const q = new URLSearchParams(location.search);
window.__events = [];
window.__stage = await mountStage(document.getElementById('host'), {
  mode: q.get('mode') || 'full',
  onPageOpen: (r) => window.__events.push(['open', r]),
  onAskPage: (r, title) => window.__events.push(['ask', r, title]),
  canAsk: (r) => r.domain === (q.get('asking') || 'fermentation'),
  onSelectionChange: (sel) => window.__events.push(['sel', sel.count, sel.origin, sel.canUndo]),
  onLayersChange: (st) => window.__events.push(['layers', st]),
  now: q.get('today') ? () => new Date(q.get('today') + 'T12:00:00') : undefined,
  onTierChange: (t) => window.__events.push(['tier', t]),
  onReady: () => { window.__ready = true; },
  onConnect() {}, onFullScreen() {}, onClose() {},
  onClearMap() { window.__events.push(['clear']); },
});
</script></body></html>`;
const RAF_COUNTER = `(() => { const r = window.requestAnimationFrame.bind(window); window.__raf = 0;
  window.requestAnimationFrame = (fn) => r((t) => { window.__raf++; fn(t); });
  // CN-25 T13: every buffer upload the page makes (bufferSubData / bufferData), counted
  window.__gl = { sub: 0, data: 0 };
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!C) continue;
    const s0 = C.prototype.bufferSubData; C.prototype.bufferSubData = function () { window.__gl.sub++; return s0.apply(this, arguments); };
    const d0 = C.prototype.bufferData; C.prototype.bufferData = function () { window.__gl.data++; return d0.apply(this, arguments); }; } })();`;
/** The layers' facts for a world served through CDP (the big brain): created
 *  dates spread over this week / this month / older, and some pages nothing
 *  links to — enough for every layer's marks to be DRAWN at scale (their truth
 *  is the facts route's own suite, package D). */
function factsFor(world, domain, today) {
  const L = world.layout(domain); if (!L) return null;
  const created = {}; const orphans = []; const t = new Date(today + 'T12:00:00Z').getTime();
  L.nodes.forEach((nd, i) => {
    if (i % 9 === 0) created[nd.path] = new Date(t - (i % 6) * 86400000).toISOString().slice(0, 10);
    else if (i % 9 === 1) created[nd.path] = new Date(t - (10 + (i % 15)) * 86400000).toISOString().slice(0, 10);
    else if (i % 9 < 7) created[nd.path] = new Date(t - (60 + (i % 300)) * 86400000).toISOString().slice(0, 10);
    if (nd.kind !== 'summary' && i % 23 === 0) orphans.push(nd.path);
  });
  return { domain, key: L.key, created, undated: [], malformed: [], orphans };
}
const TODAY = new Date().toISOString().slice(0, 10);
/** The synthetic big brain's layout carries no linksIn: count it from its edges (i links to j), as the app's layout does. */
function withLinksIn(L) {
  if (!L || L.nodes.every((nd) => Number.isInteger(nd.linksIn))) return L;
  const inn = new Array(L.nodes.length).fill(0);
  for (const [i, j] of L.edges) if (i !== j) inn[j]++;
  return { ...L, nodes: L.nodes.map((nd, i) => ({ ...nd, linksIn: inn[i] })) };
}

async function openStage(conn, { query = '', reduced = false, width = 1440, height = 900, world = null } = {}) {
  const page = await CdpPage.create(conn);
  await page.setViewport(width, height, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RAF_COUNTER });
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/__cnav-harness*' }, ...(world ? [{ urlPattern: '*/api/constellation/*' }] : [])] });
  page.conn.on(page.sessionId, 'Fetch.requestPaused', async (p) => {
    const u = new URL(p.request.url);
    let body = null; let type = 'application/json'; let code = 200; let etag = null;
    if (u.pathname === '/__cnav-harness') { body = HARNESS; type = 'text/html; charset=utf-8'; }
    else if (u.pathname === '/api/constellation/landmarks') body = JSON.stringify(world.landmarks);
    else if (/\/facts$/.test(u.pathname)) { const f = factsFor(world, decodeURIComponent(u.pathname.split('/')[3]), TODAY); if (f) body = JSON.stringify(f); else { code = 404; body = JSON.stringify({ code: 'unknown-domain' }); } }
    else {
      const m = u.pathname.match(/^\/api\/constellation\/([^/]+)\/layout$/);
      const L = m ? withLinksIn(world.layout(decodeURIComponent(m[1]))) : null;
      if (L) { etag = etagOf(L); body = JSON.stringify(L); } else { code = 404; body = JSON.stringify({ code: 'unknown-domain' }); }
    }
    try { await page.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: code, responseHeaders: [{ name: 'Content-Type', value: type }, ...(etag ? [{ name: 'ETag', value: etag }] : [])], body: Buffer.from(body).toString('base64') }); } catch { /* gone */ }
  });
  await page.navigate(origin + '/__cnav-harness' + query);
  return page;
}

function helpers(page) {
  const until = async (label, fn, arg, ms = 20000) => {
    const t0 = Date.now();
    for (;;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(60); }
  };
  const asleep = async () => {
    try { return await until('the stage to sleep', () => { const s = window.__stage; if (!s) return false; const d = s.debug(); return !d.awake && !d.probing && !d.flight && !d.nav.zooming && d.probeState !== 'waiting' && d.probeState !== 'running'; }, undefined, 30000); }
    catch (e) { const d = await page.evaluate(() => { const x = window.__stage.debug(); return { awake: x.awake, probing: x.probing, flight: x.flight, probeState: x.probeState, zooming: x.nav.zooming, camera: x.camera, target: x.nav.target, frames: x.frames }; }); throw new Error(e.message + ' ' + JSON.stringify(d)); }
  };
  const rafIn = async (ms) => { const a = await page.evaluate(() => window.__raf); await delay(ms); const b = await page.evaluate(() => window.__raf); return b - a; };
  const shot = async (name) => { if (!SHOTS) return; await delay(150); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const stageXY = () => page.evaluate(() => { const r = document.querySelector('.cst-space').getBoundingClientRect(); return [r.left, r.top]; });
  const move = async (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const wheel = async (x, y, dy, n = 1) => { for (let i = 0; i < n; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy }); await delay(30); } };
  const KEYS = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Escape: 27, Enter: 13, 0: 48, s: 83, v: 86, l: 76, x: 88, z: 90 };
  const key = async (k, mods = 0) => {
    const c = { key: k, code: k === '0' ? 'Digit0' : /^[a-z]$/.test(k) ? 'Key' + k.toUpperCase() : k, windowsVirtualKeyCode: KEYS[k], modifiers: mods };
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...c }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...c }); await delay(120);
  };
  const dbl = async (x, y) => {
    for (const cc of [1, 2]) for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: cc, buttons: type === 'mousePressed' ? 1 : 0 });
    await delay(80);
  };
  const dbg = () => page.evaluate(() => { const d = window.__stage.debug(); return { ...d, geometry: undefined }; });
  const screenOf = (ref) => page.evaluate((r) => window.__stage.debug().nav.screen(r), ref);
  const pressAt = async (sel) => {
    const h = await page.evaluate((x) => { const el = document.querySelector(x); if (!el) return null; const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2; const hit = document.elementFromPoint(cx, cy); return { x: cx, y: cy, ok: !!hit && (hit === el || el.contains(hit)) }; }, sel);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel);
    await move(h.x, h.y); await page.click(h.x, h.y);
  };
  const drag = async (x0, y0, x1, y1, modifiers = 0) => {
    await move(x0, y0);
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', clickCount: 1, buttons: 1, modifiers });
    for (let i = 1; i <= 10; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (x1 - x0) * i / 10, y: y0 + (y1 - y0) * i / 10, button: 'left', buttons: 1, modifiers }); await delay(16); }
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', clickCount: 1, buttons: 0, modifiers });
  };
  /** A free-form loop through `pts` (page coords) with the left button held; `hold` runs mid-way, before the release. */
  const loop = async (pts, { modifiers = 0, hold = null, release = true } = {}) => {
    await move(pts[0][0], pts[0][1]);
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pts[0][0], y: pts[0][1], button: 'left', clickCount: 1, buttons: 1, modifiers });
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      for (let k = 1; k <= 6; k++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a[0] + (b[0] - a[0]) * k / 6, y: a[1] + (b[1] - a[1]) * k / 6, button: 'left', buttons: 1, modifiers }); await delay(12); }
    }
    let held = null; if (hold) held = await hold();
    const last = pts[pts.length - 1];
    if (release) await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: last[0], y: last[1], button: 'left', clickCount: 1, buttons: 0, modifiers });
    await delay(80);
    return held;
  };
  const clickMods = async (x, y, modifiers = 0) => {
    await move(x, y);
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, buttons: 1, modifiers });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1, buttons: 0, modifiers });
    await delay(200);
  };
  return { until, asleep, rafIn, shot, stageXY, move, wheel, key, dbl, dbg, screenOf, pressAt, drag, loop, clickMods };
}

/** The drawn titles: the stage's geometry checked by labels.js, and the boxes as the browser drew them. */
const labelCheck = (page) => page.evaluate(async () => {
  const L = await import('/next/shared/constellation/labels.js');
  const n = window.__stage.debug().nav;
  const placed = n.labels.map((l) => ({ id: l.g, x: l.x, y: l.y, bx: l.box[0], by: l.box[1], w: l.box[2], h: l.box[3] }));
  const sp = document.querySelector('.cst-space').getBoundingClientRect();
  const rel = (e) => { const r = e.getBoundingClientRect(); return { x0: r.left - sp.left, y0: r.top - sp.top, x1: r.right - sp.left, y1: r.bottom - sp.top }; };
  const badges = [...document.querySelectorAll('.cst-badge:not([hidden])')].map(rel);
  const panels = [...document.querySelectorAll('.cst-legend:not([hidden]), .cst-inset:not([hidden]), .cst-nav:not([hidden]), .cst-pcard:not([hidden])')].map(rel);
  const faults = L.navLabelFaults(placed, badges.concat(panels));
  const boxes = [...document.querySelectorAll('.cst-navlabel:not([hidden])')].map(rel);
  let drawn = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (L.rectsOverlap(boxes[i], boxes[j])) drawn++;
  const leaders = document.querySelectorAll('.cst-marks-svg .cst-nav-leader').length;
  return { count: placed.length, faults: faults.length, faultList: faults.slice(0, 4), drawnOverlaps: drawn, drawn: boxes.length, leaders, titles: n.labels.slice(0, 6).map((l) => l.title) };
});

/** The first line of a page, read from the FILE on disk (independently of navigate.js). */
function firstLineOnDisk(domain, rel) {
  const t = readFileSync(path.join(dirs.domains, domain, 'wiki', rel), 'utf8').split('\n');
  let i = 0; if (t[0] === '---') { i = t.indexOf('---', 1) + 1; }
  for (; i < t.length; i++) { const s = t[i].trim(); if (!s || s.startsWith('#')) continue; return s.replace(/^[-*]\s+/, '').replace(/\*\*/g, '').replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, (m, a) => a.split('/').pop()); }
  return '';
}
const nbrsOf = (domain, p) => {
  const L = LAYOUT[domain]; const i = L.nodes.findIndex((nd) => nd.path === p); const s = new Set();
  for (const [a, b] of L.edges) { if (a === i && b !== i) s.add(L.nodes[b].path); if (b === i && a !== i) s.add(L.nodes[a].path); }
  return s;
};

/** §10 — LAYERS AT SCALE (CN-25.6): ~20,000 pages, Full, EVERY layer on, a
 *  selection of 1,000 pages, an answer: the frame time while orbiting and
 *  zooming (p95, measured and reported, not asserted); a toggle uploads no
 *  buffer; a selection change uploads one. `--only 10` runs it alone. */
async function layersAtScale(conn) {
  console.log('\n10 · layers at ' + BIGWORLD.totalPages + ' pages, every layer on (Full)');
  const bp = await openStage(conn, { query: '?mode=full', world: BIGWORLD });
  const B = helpers(bp);
  await B.until('the big stage', () => window.__ready === true, undefined, 60000);
  await B.asleep();
  const A = BIGWORLD.answer();
  await bp.evaluate((A2) => { const s = window.__stage; s.beginAnswer({ domain: A2.domain, question: A2.question }); s.read(A2.read); s.settle({ cited: A2.cited }); }, A);
  await B.until('the reframe', () => !window.__stage.debug().flight, undefined, 15000);
  await bp.evaluate(() => { const s = window.__stage; const L = s.pageList(); const refs = []; for (let g = 0; g < L.length && refs.length < 1000; g += 17) refs.push(L[g]); s.setSelection(refs, { origin: 'map-helper' }); s.setEarlier(L.slice(0, 400).filter((_, i) => i % 3 === 0)); });
  await bp.evaluate(() => window.__stage.setLayers({ on: { titles: true, links: 'all', read: true, earlier: true, domains: true, types: true, mostLinked: true, orphans: true, recent: 'week' } }));
  await B.until('the facts', () => window.__stage.debug().nav.facts === 'ready', undefined, 20000);
  await B.asleep();
  const dn = (await B.dbg()).nav.drawn;
  step('every phase-1 layer draws its marks at ' + BIGWORLD.totalPages + ' pages (selection, types, most linked, nothing links here, added this week, all links, earlier)', dn.selected && dn.types && dn.mostLinked && dn.orphans && dn.recentWeek && dn.allLinks && dn.earlier, dn);
  // T13 at scale: a toggle changes a uniform, never a buffer
  const gl0 = await bp.evaluate(() => ({ ...window.__gl }));
  const ups = [];
  for (const k of ['types', 'mostLinked', 'orphans', 'read', 'earlier']) {
    const a = await bp.evaluate(() => window.__gl.sub + window.__gl.data);
    await bp.evaluate((key) => { const s = window.__stage; const on = s.layers.on; s.setLayers({ on: { ...on, [key]: !on[key] } }); }, k);
    await B.asleep();
    const b = await bp.evaluate(() => window.__gl.sub + window.__gl.data);
    await bp.evaluate((key) => { const s = window.__stage; const on = s.layers.on; s.setLayers({ on: { ...on, [key]: !on[key] } }); }, k);
    await B.asleep();
    ups.push(b - a);
  }
  step('★ T13 at scale: a layer toggle uploads NO buffer (' + ups.join(', ') + ' uploads for types, most linked, nothing links here, read, earlier)', ups.every((u) => u === 0), { ups, gl0 });
  // Amendment 7 at scale: each page-type switch and "Only" change the ONE mask uniform (0 uploads);
  // the scope counts (MAP-6) cost, per breadcrumb change / panel draw, at this size
  const tups = [];
  for (const k of ['summaries', 'entities', 'concepts']) {
    const a = await bp.evaluate(() => window.__gl.sub + window.__gl.data);
    await bp.evaluate((key) => { const s = window.__stage; const on = s.layers.on; s.setLayers({ on: { ...on, [key]: !on[key] } }); }, k);
    await B.asleep();
    tups.push((await bp.evaluate(() => window.__gl.sub + window.__gl.data)) - a);
    await bp.evaluate((key) => { const s = window.__stage; const on = s.layers.on; s.setLayers({ on: { ...on, [key]: !on[key] } }); }, k);
    await B.asleep();
  }
  const oa = await bp.evaluate(() => window.__gl.sub + window.__gl.data);
  await bp.evaluate(() => { const s = window.__stage; s.setLayers({ on: { ...s.layers.on, summaries: false, entities: false, concepts: true, others: false } }); });
  await B.asleep();
  const onlyUp = (await bp.evaluate(() => window.__gl.sub + window.__gl.data)) - oa;
  const cost = await bp.evaluate(() => { const s = window.__stage; const t = []; for (let i = 0; i < 10; i++) { const t0 = performance.now(); s.layerCounts(); s.layerCounts({ all: true }); t.push((performance.now() - t0) / 2); } t.sort((a, b) => a - b); return { median: Math.round(t[5] * 100) / 100, max: Math.round(t[9] * 100) / 100, faint: s.debug().nav.faintCount }; });
  measured.scopeCounts20k = cost;
  step('★ T13 at scale: each page-type toggle and "Only" upload NO buffer (' + tups.join(', ') + ' · Only ' + onlyUp + ')', tups.every((u) => u === 0) && onlyUp === 0, { tups, onlyUp });
  step('measured: the scope counts over ' + BIGWORLD.totalPages + ' pages with ' + cost.faint + ' faint take ' + cost.median + ' ms (max ' + cost.max + ') per breadcrumb change or panel draw — never per frame', cost.median < 50, cost);
  const fz = await bp.evaluate(() => { const s = window.__stage; const u = s.debug().nav.flagsUploads; const L = s.pageList(); s.select(L[123]); const a = s.debug().nav.flagsUploads - u; s.select(L[4567]); const b = s.debug().nav.flagsUploads - u - a; s.select(null); return [a, b]; });
  step('★ a focus change at scale uploads the flags at most once (' + fz.join(', ') + ')', fz.every((x) => x <= 1), fz);
  await bp.evaluate(() => { const s = window.__stage; s.setLayers({ on: { ...s.layers.on, summaries: true, entities: true, concepts: true, others: true } }); });
  await B.asleep();
  const s0 = await bp.evaluate(() => window.__gl.sub + window.__gl.data);
  await bp.evaluate(() => { const s = window.__stage; s.setSelection(s.pageList().slice(0, 50), { origin: 'map-helper', add: true }); });
  await B.asleep();
  const s1 = await bp.evaluate(() => window.__gl.sub + window.__gl.data);
  step('★ a selection change uploads ONE attribute (' + (s1 - s0) + ')', s1 - s0 === 1, s1 - s0);
  const [bx, by] = await B.stageXY();
  const startT = async () => bp.evaluate(() => { window.__ts = []; window.__on = true; const tick = (t) => { window.__ts.push(t); if (window.__on) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const stopT = async () => bp.evaluate(() => { window.__on = false; const ts = window.__ts; const d = []; for (let i = 1; i < ts.length; i++) d.push(ts[i] - ts[i - 1]); d.sort((a, b) => a - b); const q = (p) => Math.round(d[Math.min(d.length - 1, Math.floor(d.length * p))] * 10) / 10; return { frames: d.length, p50: q(0.5), p90: q(0.9), p95: q(0.95), p99: q(0.99) }; });
  await startT();
  await bp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: bx + 700, y: by + 450, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 0; i < 60; i++) { await bp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bx + 700 + i * 6, y: by + 450 + Math.sin(i / 8) * 40, button: 'left', buttons: 1 }); await delay(30); }
  await bp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bx + 1060, y: by + 450, button: 'left', buttons: 0, clickCount: 1 });
  const orbit = await stopT();
  await B.asleep();
  await startT();
  for (let i = 0; i < 40; i++) { await bp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: bx + 760, y: by + 430, deltaX: 0, deltaY: -20 }); await delay(45); }
  await B.until('the zoom to settle', () => !window.__stage.debug().nav.zooming, undefined, 8000);
  const zoom = await stopT();
  const tier = await bp.evaluate(() => window.__stage.tier);
  measured.everyLayer = { pages: BIGWORLD.totalPages, tier, orbit, zoom };
  step('measured (' + tier + ', ' + BIGWORLD.totalPages + ' pages, every layer on, 1,050 selected): orbiting p95 ' + orbit.p95 + ' ms (p50 ' + orbit.p50 + '), zooming p95 ' + zoom.p95 + ' ms (p50 ' + zoom.p50 + ') — target ≤ 16.7 ms, reported not asserted', orbit.frames > 20 && zoom.frames > 20, { orbit, zoom });
  await B.move(bx + 4, by + 880); await delay(600); await B.asleep();
  step('idle with every layer on at ' + BIGWORLD.totalPages + ' pages: 0 frames', (await B.rafIn(2000)) === 0);
  await B.shot('cn25-20k-every-layer');
  await bp.close();
}

/** §9 — SELECT AND ASK (CN-24): its own page, its own answer. `--only 9` runs it alone. */
async function selectAndAsk(conn) {
  // ═══ 9 · SELECT AND ASK (CN-24, owner (a), Amendment 5 T8 / T9) ═════
  console.log('\n9 · select and ask: the tool bar, the lasso, focus vs selection, Esc, ⌘Z, keys (real pointer and key events)');
  {
    const sp = await openStage(conn);
    const S = helpers(sp);
    await S.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
    await S.asleep();
    const [qx, qy] = await S.stageXY();
    await sp.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read); for (const c of A.cited) s.cite(c.n, c.ref); s.settle({ cited: A.cited }); }, ANSWER);
    await S.until('the reframe', () => !window.__stage.debug().flight, undefined, 10000);
    await S.asleep();
    // one announcement per selection change: every non-empty text the live line takes
    await sp.evaluate(() => { window.__said = []; const l = document.querySelector('.cst-live'); new MutationObserver(() => { const t = l.textContent; if (t) window.__said.push(t); }).observe(l, { childList: true, characterData: true, subtree: true }); });
    const said = () => sp.evaluate(() => window.__said.splice(0));
    const tb = () => sp.evaluate(() => ({ text: document.querySelector('.cst-tools').innerText.replace(/\s+/g, ' ').trim(), signs: [...document.querySelectorAll('.cst-tools [data-kit-btn="icon"]')].map((b) => b.getAttribute('aria-label')).join(), tool: window.__stage.tool, move: (document.querySelector('[data-kit-seg="move"]') || {}).getAttribute?.('aria-checked'), count: (document.querySelector('.cst-selbox:not([hidden]) .cst-sc-count') || {}).textContent || null, clear: !!document.querySelector('.cst-selbox:not([hidden]) [data-cst-act="sel-clear"]') }));
    const t0 = await tb();
    step('★ the tool bar: Move · Select · Layers · − · +; Move is the tool when the map opens', t0.tool === 'move' && t0.move === 'true' && /Move/.test(t0.text) && /Select/.test(t0.text) && /Layers/.test(t0.text) && t0.signs === 'Zoom out,Zoom in', t0);
    const picked = async () => (await S.dbg()).nav.picked;
    const quotedG = await sp.evaluate(() => [...document.querySelectorAll('.cst-badge')].map((b) => window.__stage.pageList().findIndex((r) => r.path === b._ref.path && r.domain === b._ref.domain)));
    /** A box around the numbered pages (page coords), its corners on the canvas itself. */
    const boxAround = () => sp.evaluate(() => {
      // the numbers AND their pages' dots (a lasso picks a page by its dot)
      const s1 = document.querySelector('.cst-space').getBoundingClientRect(); const d1 = window.__stage.debug();
      const dots = [...document.querySelectorAll('.cst-badge')].map((b) => d1.nav.screen(b._ref));
      if (dots.some((p) => !p)) return { ok: false, why: 'a numbered page is out of view' };
      const rs = [...[...document.querySelectorAll('.cst-badge:not([hidden])')].map((b) => b.getBoundingClientRect()),
        ...dots.map(([x, y]) => ({ left: s1.left + x - 3, right: s1.left + x + 3, top: s1.top + y - 3, bottom: s1.top + y + 3 }))];
      let x0 = Math.min(...rs.map((r) => r.left)) - 36; let x1 = Math.max(...rs.map((r) => r.right)) + 36;
      let y0 = Math.min(...rs.map((r) => r.top)) - 36; let y1 = Math.max(...rs.map((r) => r.bottom)) + 36;
      // fix round 1 (D3): the fit now FILLS the free area, so after T8a's turn
      // a number can sit within 36 px of the stage's edge — the loop is
      // clamped to the stage (4 px in), every number still inside it
      const sp = document.querySelector('.cst-space').getBoundingClientRect();
      x0 = Math.max(x0, sp.left + 4); x1 = Math.min(x1, sp.right - 4); y0 = Math.max(y0, sp.top + 4); y1 = Math.min(y1, sp.bottom - 4);
      const onCanvas = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && e.classList.contains('cst-canvas'); };
      const inside = rs.every((r) => r.left >= x0 && r.right <= x1 && r.top >= y0 && r.bottom <= y1);
      return { x0, x1, y0, y1, ok: inside && [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].every(([x, y]) => onCanvas(x, y)) };
    });
    const emptyPage = () => sp.evaluate(() => { const s = window.__stage; const d = s.debug(); const sp2 = document.querySelector('.cst-space').getBoundingClientRect(); const L = s.pageList();
      const boxes = d.nav.labels.map((l) => l.box);
      for (let y = 220; y < sp2.height - 160; y += 19) for (let x = 140; x < sp2.width - 330; x += 23) { let far = true; for (let g = 0; g < L.length && far; g++) { const p = d.nav.screen(L[g]); if (p && Math.abs(p[0] - x) < 22 && Math.abs(p[1] - y) < 22) far = false; }
        // a title's box picks its page too (stage.js pickAt): an "empty" point is outside every drawn title
        for (const b of boxes) if (far && x >= b[0] - 6 && x <= b[0] + b[2] + 6 && y >= b[1] - 6 && y <= b[1] + b[3] + 6) far = false;
        if (!far) continue; const e = document.elementFromPoint(sp2.left + x, sp2.top + y); if (e && e.classList.contains('cst-canvas')) return [sp2.left + x, sp2.top + y]; } return null; });

    // the tool bar in BOTH themes (owner 2026-12-06: "select and move buttons are broken in the
    // light mode"): every word on its own background ≥ 4.5:1, the pressed segment ≥ 3:1 against
    // the unpressed one, measured from the computed colours (composited down to the page)
    {
      const measure = () => sp.evaluate(() => {
        const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
        const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
        const over = (top, bot) => [0, 1, 2].map((i) => top[i] * top[3] + bot[i] * (1 - top[3])).concat(1);
        const bgOf = (el) => { const chain = []; for (let n = el; n && n.nodeType === 1; n = n.parentElement) chain.push(rgba(getComputedStyle(n).backgroundColor)); let c = [255, 255, 255, 1]; for (let i = chain.length - 1; i >= 0; i--) c = over(chain[i], c); return c; };
        const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
        const ratio = (a, b) => { const x = lum(a); const y = lum(b); return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100; };
        const textOn = (el) => { const bg = bgOf(el); return ratio(over(rgba(getComputedStyle(el).color), bg), bg); };
        const on = document.querySelector('.cst-tools [aria-checked="true"]'); const off = document.querySelector('.cst-tools [aria-checked="false"]');
        const btns = [...document.querySelectorAll('.cst-tools button:not([aria-checked])')].filter((b) => b.offsetParent && !b.disabled);
        // v4.24.1 (owner's yes to the drawing): the pressed one stands on the app's plate, and it is the plate's LINE that stands out from the bar, ≥ 3:1
        const line = over(rgba(getComputedStyle(on, '::before').borderTopColor), bgOf(off));
        return { theme: document.documentElement.dataset.theme, pressedText: textOn(on), unpressedText: textOn(off), indicator: ratio(line, bgOf(off)), buttons: btns.map((b) => [b.textContent.trim() || b.getAttribute('aria-label'), textOn(b)]) };
      });
      const dark = await measure();
      await sp.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
      await delay(200);
      const light = await measure();
      await sp.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await delay(200);
      const good = (m) => m.pressedText >= 4.5 && m.unpressedText >= 4.5 && m.indicator >= 3 && m.buttons.length >= 3 && m.buttons.every((b) => b[1] >= 4.5);
      step('★ the tool bar reads in the LIGHT theme: pressed ' + light.pressedText + ':1, unpressed ' + light.unpressedText + ':1, the line of the pressed one ' + light.indicator + ':1 against the bar, every button ≥ 4.5:1', light.theme === 'light' && good(light), light);
      step('★ the tool bar reads in the dark theme the same: pressed ' + dark.pressedText + ':1, unpressed ' + dark.unpressedText + ':1, indicator ' + dark.indicator + ':1', dark.theme === 'dark' && good(dark), dark);
    }

    // the map's pointer (owner 2026-12-06): the arrow in Move, a crosshair in Select and while
    // any lasso is drawn, the hand over a number in both; a key changes it with no mouse move
    {
      const cursorAt = (x, y) => sp.evaluate((pt) => { const e = document.elementFromPoint(pt[0], pt[1]); return e ? getComputedStyle(e).cursor + '@' + (typeof e.className === 'string' ? e.className.split(' ')[0] : e.tagName) : null; }, [x, y]);
      const badgeAt = await sp.evaluate(() => { const b = document.querySelector('.cst-badge:not([hidden])'); const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      const ec = await emptyPage();
      await S.move(ec[0], ec[1]); await delay(150);
      const cMove = await cursorAt(ec[0], ec[1]);
      await S.move(badgeAt[0], badgeAt[1]); await delay(150);
      const bMove = await cursorAt(badgeAt[0], badgeAt[1]);
      step('★ cursor: in Move the map shows the ordinary arrow over empty space (' + cMove + ') and the hand over a quoted number (' + bMove + ')', cMove === 'default@cst-canvas' && bMove === 'pointer@cst-badge', { cMove, bMove });
      await S.move(ec[0], ec[1]); await delay(150);
      await sp.evaluate(() => document.querySelector('.cst-space').focus());
      await S.key('s');
      const cSel = await cursorAt(ec[0], ec[1]);
      const bSel = await cursorAt(badgeAt[0], badgeAt[1]);
      await S.key('v');
      const cBack = await cursorAt(ec[0], ec[1]);
      step('★ cursor: S turns it to a CROSSHAIR over empty space at once, no mouse move (' + cSel + '), a number keeps the hand (' + bSel + '); V brings the arrow back (' + cBack + ')', cSel === 'crosshair@cst-canvas' && bSel === 'pointer@cst-badge' && cBack === 'default@cst-canvas', { cSel, bSel, cBack });
      // a Shift-drag lasso in Move: the crosshair while it is drawn (the map holds the pointer)
      const n0 = (await picked()).length;
      const held = await S.loop([[ec[0], ec[1]], [ec[0] + 30, ec[1]], [ec[0] + 30, ec[1] + 24], [ec[0], ec[1] + 24]], { modifiers: 8,
        hold: () => sp.evaluate(() => ({ lasso: window.__stage.debug().nav.lasso, space: getComputedStyle(document.querySelector('.cst-space')).cursor, canvas: getComputedStyle(document.querySelector('.cst-canvas')).cursor })) });
      await delay(200);
      const after = await cursorAt(ec[0], ec[1]);
      step('★ cursor: a Shift-drag lasso in Move shows the crosshair while drawn (space ' + held.space + ', map ' + held.canvas + '), the arrow after (' + after + ')', held.lasso && held.space === 'crosshair' && held.canvas === 'crosshair' && after === 'default@cst-canvas', { held, after });
      if ((await picked()).length !== n0) { await S.key('Escape'); await S.key('Escape'); }
      await said();
      step('the cursor checks left the map as they found it: Move, nothing selected', (await tb()).tool === 'move' && (await picked()).length === n0, { tool: (await tb()).tool, picked: (await picked()).length });
      await S.asleep();
    }

    // the tool keys from anywhere but a field (owner 2026-12-06: "if I press on the keyboard, this
    // is not working"): real key events with the focus on the page's body, then in a composer
    {
      const ec = await emptyPage();
      const cursorAt = (x, y) => sp.evaluate((pt) => { const e = document.elementFromPoint(pt[0], pt[1]); return e ? getComputedStyle(e).cursor : null; }, [x, y]);
      const typeKey = async (k) => { const c = { key: k, code: 'Key' + k.toUpperCase(), windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) };
        await sp.send('Input.dispatchKeyEvent', { type: 'keyDown', text: k, unmodifiedText: k, ...c }); await sp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...c }); await delay(120); };
      await sp.evaluate(() => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); });
      const onBody = await sp.evaluate(() => document.activeElement === document.body);
      await typeKey('s');
      const kS = { tool: (await tb()).tool, cursor: await cursorAt(ec[0], ec[1]) };
      await typeKey('v');
      const kV = { tool: (await tb()).tool, cursor: await cursorAt(ec[0], ec[1]) };
      step('★ keys: with the focus on the page\'s body, S picks Select (the crosshair at once) and V picks Move', onBody && kS.tool === 'select' && kS.cursor === 'crosshair' && kV.tool === 'move' && kV.cursor === 'default', { onBody, kS, kV });
      await sp.evaluate(() => { const t = document.createElement('textarea'); t.className = 'zz-composer'; t.setAttribute('aria-label', 'Ask'); t.style.cssText = 'position:fixed;left:8px;bottom:8px;width:200px;height:40px;z-index:99'; document.body.appendChild(t); t.focus(); });
      await typeKey('v'); await typeKey('s');
      const comp = await sp.evaluate(() => { const t = document.querySelector('.zz-composer'); const v = t.value; const f = document.activeElement === t; t.remove(); return { v, f }; });
      const kC = (await tb()).tool;
      step('★ keys: typing "vs" in a composer types the letters and the tool stays Move', comp.f && comp.v === 'vs' && kC === 'move', { comp, tool: kC });
      await sp.evaluate(() => document.querySelector('.cst-space').focus());
    }

    // T8a · a Move drag turns the map and selects nothing
    const e0 = await emptyPage();
    const c0 = (await S.dbg()).camera;
    // a SHORT turn (fix round 1, D3): the fit now fills the free area, so a
    // 120 px turn carried a numbered page out of view before T8b's lasso
    await S.drag(e0[0], e0[1], e0[0] + 40, e0[1] + 14);
    await delay(500);
    const d8a = await S.dbg();
    step('★ T8: a Move drag TURNS the map and selects nothing', JSON.stringify(d8a.camera) !== JSON.stringify(c0) && d8a.nav.picked.length === 0, { cam: d8a.camera, picked: d8a.nav.picked.length });
    await S.asleep();

    // the tool: a real press on Select
    await S.pressAt('[data-kit-seg="select"]');
    const t1 = await tb();
    step('★ Select pressed: the tool is Select and the card says "Nothing selected" (always said in Select)', t1.tool === 'select' && t1.count === 'Nothing selected' && !/selected/.test(t1.text), t1);

    // T8b · a Select drag lassoes; the camera does not move; the live line while drawing
    const bx = await boxAround();
    const cam1 = (await S.dbg()).camera; const tgt1 = (await S.dbg()).nav.target;
    const mid = await S.loop([[bx.x0, bx.y0], [bx.x1, bx.y0 + 4], [bx.x1 - 4, bx.y1], [bx.x0 + 3, bx.y1 - 2], [bx.x0, bx.y0 + 6]], {
      hold: () => sp.evaluate(() => { const l = document.querySelector('.cst-lasso-label'); return { shown: !l.hidden, text: l.innerText.replace(/\s+/g, ' '), path: !!document.querySelector('.cst-lasso .cst-lasso-path'), lasso: window.__stage.debug().nav.lasso }; }),
    });
    await delay(300);
    const d8b = await S.dbg();
    const inQ = quotedG.every((g) => d8b.nav.picked.includes(g));
    step('★ T8: a Select drag LASSOES (' + d8b.nav.picked.length + ' pages, every numbered page inside) and the camera stays still', bx.ok && inQ && d8b.nav.picked.length >= quotedG.length && JSON.stringify(d8b.camera) === JSON.stringify(cam1) && JSON.stringify(d8b.nav.target) === JSON.stringify(tgt1), { box: bx, picked: d8b.nav.picked.length, cam1, cam: d8b.camera });
    step('★ while drawing: the dashed loop and the live line "N pages · all in Fermentation · let go to select"', mid.shown && mid.path && mid.lasso && /\d+ pages? · all in Fermentation/.test(mid.text) && /let go to select/.test(mid.text), mid);
    const n1 = d8b.nav.picked.length;
    const t2 = await tb();
    step('★ the card, and only it, says "' + n1 + ' selected" with Clear', t2.count === n1 + ' selected' && t2.clear && !/selected|Clear/.test(t2.text), t2);
    const flags = await sp.evaluate((gs) => gs.every((g) => Math.floor(window.__stage.debug().nav.flags(g) / 2) % 2 === 1), d8b.nav.picked);
    step('the selection is ONE flag attribute: every selected page carries the "selected" bit (its white ring)', flags);
    const s1 = await said();
    step('★ ONE announcement for the change: "' + (s1[0] || '') + '"', s1.length === 1 && new RegExp(n1 + ' pages selected · all in Fermentation').test(s1[0]), s1);
    const card = await sp.evaluate(() => { const c = document.querySelector('.cst-selbox'); return c && !c.hidden ? c.innerText.replace(/\s+/g, ' ') : null; });
    const rows = await sp.evaluate(() => ({ links: (document.querySelector('.cst-selbox [data-cst-act="sel-links"]') || {}).title || '', undo: (document.querySelector('.cst-selbox [data-cst-act="sel-undo"]') || { getAttribute() {} }).getAttribute('aria-label') }));
    // v4.24.1: a helper is a row with its count at the end; its full sentence is the hover text, Undo a sign with its name
    step('the selection card: "N selected · in Fermentation", the helpers with their counts, Undo, Clear · Esc (s2)', card && new RegExp(n1 + ' selected').test(card) && /in Fermentation/.test(card) && /Pages they link to \d+/.test(card) && /^Select their links · \d+$/.test(rows.links) && rows.undo === 'Undo' && /Clear · Esc/.test(card), { card, rows });

    // T8 · an empty click in Select clears nothing
    const e1 = await emptyPage();
    await S.clickMods(e1[0], e1[1]);
    step('★ T8: an empty click in Select clears NOTHING (the selection stays)', (await picked()).length === n1, (await picked()).length);

    // a click on a page in Select toggles it AND focuses it
    const cands = await sp.evaluate((q) => { const out = []; const s = window.__stage; const d = s.debug(); const L = s.pageList(); const sp2 = document.querySelector('.cst-space').getBoundingClientRect();
      const P = L.map((r) => d.nav.screen(r));
      // a page alone under the pointer (no other dot within 14 px), on the canvas itself, not selected nor numbered
      for (let g = 0; g < L.length; g++) { if (d.nav.picked.includes(g) || q.includes(g)) continue; const p = P[g]; if (!p || p[0] < 160 || p[1] < 200 || p[0] > sp2.width - 330 || p[1] > sp2.height - 160) continue;
        let alone = true; for (let h = 0; h < L.length && alone; h++) if (h !== g && P[h] && Math.abs(P[h][0] - p[0]) < 14 && Math.abs(P[h][1] - p[1]) < 14) alone = false; if (!alone) continue;
        const e = document.elementFromPoint(sp2.left + p[0], sp2.top + p[1]); if (!e || !e.classList.contains('cst-canvas')) continue; out.push({ g, x: sp2.left + p[0], y: sp2.top + p[1] }); if (out.length >= 12) break; } return out; }, quotedG);
    /** Where a press takes page g NOW (a title box or a lit neighbour may win the dot's own pixel): the pointer's hover says. */
    const aimAt = async (g) => {
      const [ox2, oy2] = await S.stageXY();
      const p = await sp.evaluate((gg) => window.__stage.debug().nav.screen(window.__stage.pageList()[gg]), g);
      if (!p) return null;
      for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [3, 3], [-3, -3], [3, -3], [-3, 3], [5, 0], [-5, 0], [0, 5], [0, -5]]) {
        await S.move(ox2 + p[0] + dx, oy2 + p[1] + dy); await delay(120);
        if ((await S.dbg()).nav.hover === g) return { x: ox2 + p[0] + dx, y: oy2 + p[1] + dy };
      }
      return null;
    };
    // the page a press there would take: the one the pointer hovers (a title box may sit over a dot)
    let readPage = null;
    for (const c of cands) { await S.move(c.x, c.y); await delay(160); if ((await S.dbg()).nav.hover === c.g) { readPage = c; break; } }
    await S.move(cands[0].x - 300, cands[0].y + 300); await delay(100);
    await S.clickMods(readPage.x, readPage.y);
    const d8c = await S.dbg();
    step('★ a click on a page in Select toggles it into the selection AND focuses it (its card)', d8c.nav.picked.includes(readPage.g) && d8c.nav.sel === readPage.g && d8c.nav.picked.length === n1 + 1, { sel: d8c.nav.sel, n: d8c.nav.picked.length, readPage, at: await sp.evaluate((g) => [window.__stage.debug().nav.screen(window.__stage.pageList()[g]), window.__stage.debug().nav.screen(window.__stage.pageList()[285]), document.querySelector('.cst-space').getBoundingClientRect().top], readPage.g) });
    const s2 = await said();
    step('one announcement for that click (the selection\'s, not two)', s2.length === 1 && /selected/.test(s2[0]), s2);
    await delay(450); // not a double-click's second press
    { const a = await aimAt(readPage.g); await S.clickMods(a ? a.x : readPage.x, a ? a.y : readPage.y); }
    step('a second click toggles it out again', (await picked()).length === n1, { n: (await picked()).length, under: await sp.evaluate((pt) => { const e = document.elementFromPoint(pt.x, pt.y); return (e && (typeof e.className === 'string' ? e.className : e.tagName)) + ' sel=' + window.__stage.debug().nav.sel + ' hover=' + window.__stage.debug().nav.hover; }, readPage) });
    await said();

    // V: back to Move (the key on the map)
    await sp.evaluate(() => document.querySelector('.cst-space').focus());
    await S.key('v');
    step('★ T9: V picks Move, S picks Select', (await tb()).tool === 'move' && await (async () => { await S.key('s'); const t = (await tb()).tool; await S.key('v'); return t === 'select'; })());
    const t3 = await tb();
    step('in Move with a selection, the card still says "' + n1 + ' selected"', t3.count === n1 + ' selected', t3);

    // a click on a page in Move FOCUSES it; the selection is untouched
    { const a = await aimAt(readPage.g); await S.clickMods(a ? a.x : readPage.x, a ? a.y : readPage.y); }
    const d8d = await S.dbg();
    step('★ a click in Move focuses the page, the selection untouched', d8d.nav.sel === readPage.g && d8d.nav.picked.length === n1, { sel: d8d.nav.sel, n: d8d.nav.picked.length });
    await delay(450);
    // Shift-click in Move toggles it in the selection
    { const a = await aimAt(readPage.g); await S.clickMods(a ? a.x : readPage.x, a ? a.y : readPage.y, 8); }
    step('★ Shift-click in Move toggles the page into the selection', (await picked()).includes(readPage.g) && (await picked()).length === n1 + 1);
    await said();
    // an empty click in Move clears the focus only
    const e2 = await emptyPage();
    await S.clickMods(e2[0], e2[1]);
    const d8e = await S.dbg();
    step('★ T8: an empty click in Move clears the FOCUS only (the selection stays)', d8e.nav.sel === null && d8e.nav.picked.length === n1 + 1, { sel: d8e.nav.sel, n: d8e.nav.picked.length });

    // ⌥-drag in Move removes; Shift-drag in Move adds — the camera never moves
    await S.asleep();
    const camM = (await S.dbg()).camera;
    const bxM = await boxAround();
    await S.loop([[bxM.x0, bxM.y0], [bxM.x1, bxM.y0 + 3], [bxM.x1 - 3, bxM.y1], [bxM.x0, bxM.y1 - 3], [bxM.x0 + 2, bxM.y0 + 5]], { modifiers: 1 });
    await delay(300);
    const d8f = await S.dbg();
    step('★ T8: ⌥-drag in Move REMOVES the pages inside (the numbered ones gone) and the camera stays still', quotedG.every((g) => !d8f.nav.picked.includes(g)) && d8f.nav.picked.length < n1 + 1 && JSON.stringify(d8f.camera) === JSON.stringify(camM), { n: d8f.nav.picked.length, cam: d8f.camera, camM });
    await S.loop([[bxM.x0, bxM.y0], [bxM.x1, bxM.y0 + 3], [bxM.x1 - 3, bxM.y1], [bxM.x0, bxM.y1 - 3], [bxM.x0 + 2, bxM.y0 + 5]], { modifiers: 8 });
    await delay(300);
    const d8g = await S.dbg();
    step('★ T8: Shift-drag in Move LASSOES and adds (the numbered ones back) and the camera stays still — Shift-drag no longer pans', quotedG.every((g) => d8g.nav.picked.includes(g)) && JSON.stringify(d8g.camera) === JSON.stringify(camM), { n: d8g.nav.picked.length, cam: d8g.camera, camM });
    const nNow = d8g.nav.picked.length;
    await said();
    // Ctrl-drag still moves (pans): the camera's target moves, nothing selected
    const e3 = await emptyPage(); const tgM = (await S.dbg()).nav.target;
    await S.drag(e3[0], e3[1], e3[0] + 90, e3[1] + 30, 2);
    await delay(400);
    const d8h = await S.dbg();
    step('Ctrl-drag (and right-drag) still MOVE the map: the target moved, the selection unchanged', JSON.stringify(d8h.nav.target) !== JSON.stringify(tgM) && d8h.nav.picked.length === nNow, { t0: tgM, t1: d8h.nav.target });
    await S.asleep();

    // T9 · X on a focused number takes its page out / puts it back
    await sp.evaluate(() => window.__stage.focusBadge(3));
    const g3 = await sp.evaluate(() => window.__stage.pageList().findIndex((r) => r.path === document.querySelector('.cst-badge[data-n="3"]')._ref.path));
    const kx = async () => { const c = { key: 'x', code: 'KeyX', windowsVirtualKeyCode: 88 }; await sp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...c }); await sp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...c }); await delay(150); };
    await kx(); const x1 = (await picked()).includes(g3);
    await kx(); const x2 = (await picked()).includes(g3);
    step('★ T9: X on a focused number toggles its page in the selection (out, then back)', x1 === false && x2 === true && await sp.evaluate(() => document.activeElement.classList.contains('cst-badge')), { x1, x2 });
    await said();

    // ESC IN ORDER (§1): lasso · panel · focus · selection · out; ⌘Z restores
    await sp.evaluate(() => document.querySelector('.cst-space').focus());
    await S.key('s');
    const bxE = await boxAround();
    const esc1 = await S.loop([[bxE.x0, bxE.y0], [bxE.x0 + 140, bxE.y0 + 10], [bxE.x0 + 120, bxE.y0 + 120]], { release: false, hold: async () => { const before = (await S.dbg()).nav.lasso; await S.key('Escape'); return { before, after: (await S.dbg()).nav.lasso }; } });
    await sp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bxE.x0 + 120, y: bxE.y0 + 120, button: 'left', clickCount: 1, buttons: 0 });
    await delay(200);
    step('★ Esc 1: a lasso in progress is cancelled (nothing changed)', esc1.before === true && esc1.after === false && (await picked()).length === nNow, { esc1, n: (await picked()).length });
    await S.key('l');
    const pOpen = (await S.dbg()).nav.panel;
    await sp.evaluate(() => document.querySelector('.cst-space').focus());
    await S.key('Escape');
    const pClosed = (await S.dbg()).nav.panel;
    step('★ L opens Layers; Esc 2: an open panel closes (the selection stays)', pOpen === true && pClosed === false && (await picked()).length === nNow, { pOpen, pClosed });
    await S.key('v');
    { const a = await aimAt(readPage.g); await S.clickMods(a ? a.x : readPage.x, a ? a.y : readPage.y); }
    const fOn = (await S.dbg()).nav.sel;
    await S.key('Escape');
    const fOff = (await S.dbg()).nav.sel;
    step('★ Esc 3: the focus clears (the selection stays)', fOn === readPage.g && fOff === null && (await picked()).length === nNow, { fOn, fOff });
    await said();
    await S.key('Escape');
    const cleared = await picked(); const s3 = await said();
    step('★ Esc 4: the selection clears, announced with its undo ("' + (s3[0] || '') + '")', cleared.length === 0 && s3.length === 1 && /Selection cleared · (⌘Z|Ctrl\+Z) brings it back/.test(s3[0]), { n: cleared.length, s3 });
    const t4 = await tb();
    step('in Move with nothing selected, nothing is said about a selection', t4.count === null, t4);
    await S.key('z', 4);
    const back = await picked(); const s4 = await said();
    step('★ ⌘Z brings the selection back (' + back.length + ' pages), announced once', back.length === nNow && s4.length === 1 && /Selection restored/.test(s4[0]), { n: back.length, s4 });
    await S.key('Escape'); await said(); // the selection again
    const lv0 = (await S.dbg()).nav.level;
    await S.key('Escape');
    await S.until('the step out', () => !window.__stage.debug().flight, undefined, 6000);
    const lv1 = (await S.dbg()).nav.level;
    step('★ Esc 5: with nothing else to close, one level out (' + lv0 + ' → ' + lv1 + ')', lv0 !== lv1 || lv0 === 'brain', { lv0, lv1 });
    // the pin: "N selected · Clear" is said in Select also at 0
    await S.key('s');
    const t5 = await tb();
    step('★ pin: in Select with nothing selected the card still says "Nothing selected"', t5.count === 'Nothing selected' && await sp.evaluate(() => { const e = document.querySelector('.cst-selbox:not([hidden]) .cst-sc-count'); const r = e && e.getBoundingClientRect(); return !!r && r.width > 20 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none'; }), t5);
    const ev = await sp.evaluate(() => window.__events.filter((e) => e[0] === 'sel'));
    step('the host heard every change (onSelectionChange) with its origin and whether Undo can', ev.length >= 8 && ev.some((e) => e[2] === 'map-lasso') && ev.some((e) => e[2] === 'map-click') && ev.some((e) => e[3] === true), ev.slice(-4));
    await S.shot('cn24-s1-select');
    await S.asleep();
    step('★ idle after every gesture: 0 frames', (await S.rafIn(2000)) === 0);
    // the map closed: the tool keys are the page's again (nothing listens, nothing is taken)
    await sp.evaluate(() => { window.__kp = []; window.addEventListener('keydown', (e) => window.__kp.push(e.defaultPrevented)); const t0 = window.__stage.tool; window.__stage.destroy(); document.body.focus(); window.__t0 = t0; });
    for (const k of ['s', 'v', 's']) { const c = { key: k, code: 'Key' + k.toUpperCase(), windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) }; await sp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...c }); await sp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...c }); }
    await delay(150);
    const closed = await sp.evaluate(() => ({ gone: !document.querySelector('.cst'), prevented: window.__kp, before: window.__t0, after: window.__stage.tool }));
    step('★ keys: with the map closed, S and V do nothing and are never taken from the page', closed.gone && closed.prevented.length === 3 && closed.prevented.every((x) => x === false) && closed.after === closed.before, closed);
    await sp.close();
  }

}

/** §11 — THE ASK REDESIGN'S MAP CHROME (Amendment 6, package I): the answer's
 *  titles stay inside the canvas (a title near the right edge flips left), at
 *  the Largest text too (the titles are measured in the font they are drawn
 *  in); the breadcrumb never wraps and the legend is one line at a 500 px
 *  stage; the pressed Move reads ≥ 4.5:1 at 500 px in both themes; the
 *  light rail's captions read ≥ 4.5:1 on two views. `--only 11` runs it alone. */
const CONTRAST = () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, bot) => [0, 1, 2].map((i) => top[i] * top[3] + bot[i] * (1 - top[3])).concat(1);
  const bgOf = (el) => { const chain = []; for (let n = el; n && n.nodeType === 1; n = n.parentElement) chain.push(rgba(getComputedStyle(n).backgroundColor)); let c = [255, 255, 255, 1]; for (let i = chain.length - 1; i >= 0; i--) c = over(chain[i], c); return c; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a); const y = lum(b); return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100; };
  window.__textOn = (el) => { const bg = bgOf(el); return ratio(over(rgba(getComputedStyle(el).color), bg), bg); };
};
async function askChrome(conn) {
  console.log('\n11 · the Ask redesign\'s map chrome: titles inside the canvas, one-line breadcrumb and legend, Move and the light rail readable');
  for (const [width, scale] of [[500, 1], [500, 1.3], [1440, 1.3]]) {
    const sp = await openStage(conn, { width });
    const S = helpers(sp);
    await S.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
    await sp.evaluate((k) => { document.documentElement.style.setProperty('--font-scale', String(k)); window.__stage.resize(); }, scale);
    await S.asleep();
    await sp.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read); for (const c of A.cited) s.cite(c.n, c.ref); s.settle({ cited: A.cited }); }, ANSWER);
    await S.until('the reframe', () => !window.__stage.debug().flight, undefined, 10000);
    await S.asleep();
    const tag = width + ' px' + (scale !== 1 ? ', text ×' + scale : '');
    // the answer's titles as the browser drew them, against the canvas
    const titles = async () => sp.evaluate(() => {
      const c = document.querySelector('.cst-space').getBoundingClientRect();
      const ts = [...document.querySelectorAll('.cst-title')].map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { t: e.textContent, x0: r.left - c.left, x1: r.right - c.left, y0: r.top - c.top, y1: r.bottom - c.top, sw: e.scrollWidth, cw: e.clientWidth, short: e.classList.contains('is-short'), ellipsis: cs.textOverflow === 'ellipsis' && cs.overflow === 'hidden' }; });
      const bs = [...document.querySelectorAll('.cst-badge:not([hidden])')].map((e) => { const r = e.getBoundingClientRect(); return { n: e.dataset.n, x0: r.left - c.left + 1, x1: r.right - c.left - 1, y0: r.top - c.top + 1, y1: r.bottom - c.top - 1 }; });
      const hit = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
      const geo = (window.__stage.debug().geometry || { items: [] }).items.filter((it) => !it.hidden && it.text);
      const wide = ts.map((r) => { const g = geo.find((it) => it.text === r.t); return g && (r.x1 - r.x0) > g.w + 1 ? { t: r.t, drawn: Math.round(r.x1 - r.x0), placed: g.w } : null; }).filter(Boolean);
      return { w: c.width, h: c.height, ts, out: ts.filter((r) => r.x0 < 0 || r.y0 < 0 || r.x1 > c.width || r.y1 > c.height), clipped: ts.filter((r) => !r.short && r.sw > r.cw + 1), shortNoEllipsis: ts.filter((r) => r.short && !r.ellipsis),
        underBadge: ts.flatMap((r) => bs.filter((b) => hit(r, b)).map((b) => ({ t: r.t, n: b.n }))), wide, font: window.__stage.debug().titleFont, drawnFont: (() => { const e = document.querySelector('.cst-title'); if (!e) return null; const cs = getComputedStyle(e); return [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join(' '); })() };
    });
    // pan the answer toward the right edge, so titles sit by it (a real drag, Move)
    const before = await titles();
    const [qx, qy] = await S.stageXY();
    const dragged = [];
    for (const dx of [0, Math.round(before.w * 0.28)]) {
      if (dx) { await S.drag(qx + before.w * 0.3, qy + before.h * 0.55, qx + before.w * 0.3 + dx, qy + before.h * 0.55); await S.asleep(); }
      dragged.push(await titles());
    }
    const all = dragged.flatMap((d) => d.ts);
    const out = dragged.flatMap((d) => d.out);
    const nearRight = all.filter((r) => r.x1 > before.w * 0.8).length;
    step('★ ' + tag + ': every answer title as drawn is inside the canvas (' + all.length + ' drawn, ' + nearRight + ' by the right edge)', all.length >= 3 && out.length === 0, { out: out.slice(0, 3), w: before.w });
    // Retired pin (named, fix-r5): "no title is cut inside its own box" over EVERY title — round V (18f0cf6b)
    // shortens a quoted title on purpose to fit the free room (labels.js: 3/4, 1/2, … of its width, `is-short`),
    // drawn with an ellipsis; the pin now holds for every title drawn whole, and a shortened one must show its ellipsis.
    step(tag + ': no title drawn whole is cut inside its own box (the measured width holds the drawn words)', dragged.every((d) => d.clipped.length === 0), dragged.flatMap((d) => d.clipped).slice(0, 3));
    step(tag + ': a title shortened to fit (round V) ends in an ellipsis, never a hard cut (' + dragged.reduce((n, d) => n + d.ts.filter((r) => r.short).length, 0) + ' shortened)', dragged.every((d) => d.shortNoEllipsis.length === 0), dragged.flatMap((d) => d.shortNoEllipsis).slice(0, 3));
    step('★ ' + tag + ': every title is drawn no wider than it was placed (measured in the font it is drawn in)', dragged.every((d) => d.wide.length === 0), { wide: dragged.flatMap((d) => d.wide).slice(0, 4), font: dragged[0].font, drawnFont: dragged[0].drawnFont });
    step('★ ' + tag + ': no title is drawn under a number', dragged.every((d) => d.underBadge.length === 0), dragged.flatMap((d) => d.underBadge).slice(0, 4));
    if (width === 500) {
      // focus a page, so the breadcrumb has all three places
      await sp.evaluate(() => document.querySelector('.cst-space').focus({ preventScroll: true }));
      await S.key('ArrowRight'); await delay(300); await S.asleep();
      const nav = await sp.evaluate(() => {
        const n = document.querySelector('.cst-nav'); const cr = document.querySelector('.cst-crumbs'); const tl = document.querySelector('.cst-tools');
        const lis = [...cr.querySelectorAll('li')].map((l) => l.getBoundingClientRect());
        const rn = n.getBoundingClientRect(); const rc = cr.getBoundingClientRect(); const rt = tl.getBoundingClientRect(); const sp2 = document.querySelector('.cst-space').getBoundingClientRect();
        return { crumbs: lis.length, text: cr.innerText.replace(/\s+/g, ' '), navH: Math.round(rn.height), toolsH: Math.round(rt.height), crumbsH: Math.round(rc.height), sameRow: Math.abs((rc.top + rc.bottom) / 2 - (rt.top + rt.bottom) / 2) <= 3, liTops: lis.map((r) => Math.round(r.top)), inside: rn.right <= sp2.right + 0.5 };
      });
      step('★ ' + tag + ': the breadcrumb never wraps: one row beside the tools (' + nav.crumbs + ' places, "' + nav.text + '")', nav.crumbs >= 3 && nav.sameRow && new Set(nav.liTops).size === 1 && nav.navH <= nav.toolsH + 8 && nav.inside, nav);
      const lg = await sp.evaluate(() => {
        const l = document.querySelector('.cst-legend'); const items = [...l.querySelectorAll('.cst-lg-item')].map((e) => e.getBoundingClientRect());
        const r = l.getBoundingClientRect(); const ins = document.querySelector('.cst-inset'); const ri = ins && !ins.hidden ? ins.getBoundingClientRect() : null;
        return { text: l.innerText.replace(/\s+/g, ' ').trim(), titles: [...l.querySelectorAll('.cst-lg-item')].map((e) => e.title).join(' · '), h: Math.round(r.height), tops: [...new Set(items.map((x) => Math.round(x.top)))], n: items.length,
          cut: [...l.querySelectorAll('.cst-lg-t')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent), overInset: !!ri && r.left < ri.right && r.right > ri.left && r.top < ri.bottom && r.bottom > ri.top };
      });
      // (Amendment 7: the entries sit in a .cst-lg-row line; "one line" = no entry wraps below another — tops within 3 px)
      step('★ ' + tag + ': the legend is ONE line (' + lg.n + ' entries, ' + lg.h + ' px)', !l_hidden(lg) && Math.max(...lg.tops) - Math.min(...lg.tops) <= 3 && lg.h <= 34, lg);
      step(tag + ': the legend says "stands alone" and "quoted — always shown" (MAP-5, also on a narrow stage); its entries keep the full words as their titles', /^quoted — always shown, same numbers as Cited pages · stands alone: no links to the other quoted pages · read, not quoted/.test(lg.titles) && /quoted — always shown(, same numbers as Cited pages)? stands alone(: no links to the other quoted pages)? read, not quoted/.test(lg.text) && !/no link to the others|not linked/.test(lg.text + lg.titles), lg);
      step('★ ' + tag + ': a narrow stage\'s legend shortens no word and sits clear of the inset', (scale !== 1 || lg.cut.length === 0) && !lg.overInset, lg);
      if (scale === 1) {
        await sp.evaluate(CONTRAST);
        const mv = async () => sp.evaluate(() => { const on = document.querySelector('.cst-tools [aria-checked="true"]'); return { theme: document.documentElement.dataset.theme, text: on && on.textContent.trim(), ratio: on ? window.__textOn(on) : 0 }; });
        const dk = await mv();
        await sp.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await delay(200);
        const lt = await mv();
        await sp.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await delay(200);
        step('★ ' + tag + ': the pressed "' + lt.text + '" reads ' + lt.ratio + ':1 (light) and ' + dk.ratio + ':1 (dark), each ≥ 4.5:1', lt.theme === 'light' && /Move/.test(lt.text || '') && lt.ratio >= 4.5 && dk.ratio >= 4.5, { lt, dk });
      }
    }
    await S.shot('ask-i-chrome-' + width + '-' + scale);
    await sp.close();
  }
  // the Layers panel at a short window (owner, 2026-12-06: with Added recently
  // on, its last rows and its foot were cut off): every expanding layer on, the
  // panel stays inside the stage and its last switch and its foot can be reached
  {
    const sp = await openStage(conn, { width: 500, height: 800, query: '?today=' + TODAY });
    const S = helpers(sp);
    await S.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
    await sp.evaluate(() => { document.getElementById('host').style.height = '100vh'; window.__stage.resize(); });
    await S.asleep();
    await sp.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read); for (const c of A.cited) s.cite(c.n, c.ref); s.settle({ cited: A.cited }); }, ANSWER);
    await S.until('the reframe', () => !window.__stage.debug().flight, undefined, 10000);
    await S.asleep();
    await S.pressAt('.cst-tools [data-cst-act="layers"]');
    await S.until('the panel', () => !document.querySelector('.cst-layers').hidden, undefined, 4000);
    const pressInPanel = async (sel) => {
      await sp.evaluate((x) => { document.querySelector(x).scrollIntoView({ block: 'nearest' }); }, sel);
      await delay(120); await S.pressAt(sel); await delay(250);
    };
    for (const k of ['recent', 'orphans', 'mostLinked', 'types', 'earlier', 'domains']) {
      const off = await sp.evaluate((key) => { const e = document.querySelector('.cst-layers [data-cst-layer="' + key + '"]'); return !!e && e.getAttribute('aria-checked') !== 'true'; }, k);
      if (off) await pressInPanel('.cst-layers [data-cst-layer="' + k + '"]');
    }
    try { await S.until('the facts', () => window.__stage.debug().nav.facts === 'ready', undefined, 15000); } catch { /* reported below */ }
    await S.asleep();
    const reach = (sel) => sp.evaluate((x) => {
      const e = [...document.querySelectorAll(x)].pop(); if (!e) return { found: false };
      e.scrollIntoView({ block: 'nearest' });
      const r = e.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { found: true, ok: !!hit && (hit === e || e.contains(hit)), cy: Math.round(cy), vh: innerHeight };
    }, sel);
    const box = await sp.evaluate(() => { const p = document.querySelector('.cst-layers'); const r = p.getBoundingClientRect(); const s0 = document.querySelector('.cst-space').getBoundingClientRect(); return { bottom: Math.round(r.bottom), spaceBottom: Math.round(s0.bottom), vh: innerHeight, scrolls: p.scrollHeight > p.clientHeight + 1, body: (() => { const b = p.querySelector('.cst-ly-body'); return b ? { sh: b.scrollHeight, ch: b.clientHeight, overflowY: getComputedStyle(b).overflowY } : null; })(), legendTop: (() => { const l = document.querySelector('.cst-legend'); return l && !l.hidden ? Math.round(l.getBoundingClientRect().top) : null; })(), on: [...p.querySelectorAll('[data-cst-layer][aria-checked="true"]')].map((b) => b.dataset.cstLayer) }; });
    const lastSwitch = await reach('.cst-layers [data-cst-layer]');
    const foot = await reach('.cst-layers .cst-ly-foot');
    // RETIRED (integration): "… stays inside the stage at 500 × 800 and scrolls inside" read the PANEL's own scrollHeight —
    // since Amendment 7 (K) the panel never scrolls (overflow hidden), its BODY does, and with 28 px rows every layer fits
    // 500 × 800 unscrolled (red on f7f887c2 before this integration). The body scrolling when it does not fit is
    // e2e-constellation k7's (1440 × 640); here: inside the stage, above the legend, and the body either whole or scrolling.
    const bodyOk = !!box.body && (box.body.sh <= box.body.ch + 1 || box.body.overflowY === 'auto');
    step('★ the Layers panel with every expanding layer on (' + box.on.join(', ') + ') stays inside the stage at 500 × 800, ends above the legend, and its body is whole or scrolls inside', box.bottom <= box.spaceBottom && box.bottom <= box.vh && (box.legendTop == null || box.bottom <= box.legendTop + 1) && !box.scrolls && bodyOk && box.on.includes('recent'), box);
    step('★ its last switch and its foot can be reached: scrolled into view, the point at their centre is theirs', lastSwitch.ok && foot.ok, { lastSwitch, foot });
    await S.shot('ask-i-layers-short');
    await sp.close();
  }
  // the light rail on two views of the real app
  {
    const page = await CdpPage.create(conn);
    await page.setViewport(1280, 900, 1);
    await page.navigate(origin + '/api/version');
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'light'); localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
    const rails = [];
    for (const view of ['home', 'domains']) {
      await page.evaluate((v) => localStorage.setItem('curator-next-view', v), view);
      await page.navigate(origin);
      const t0 = Date.now();
      while (Date.now() - t0 < 20000) { const ok = await page.evaluate(() => document.querySelectorAll('.rail-btn').length > 3).catch(() => false); if (ok) break; await delay(100); }
      await delay(400);
      await page.evaluate(CONTRAST);
      rails.push(await page.evaluate((v) => ({ view: v, theme: document.documentElement.dataset.theme, caps: [...document.querySelectorAll('.rail-btn:not(.active)')].filter((b) => b.offsetParent).map((b) => [b.innerText.replace(/\s+/g, ' ').trim(), window.__textOn(b)]) }), view));
    }
    // ≥ 4.5:1 is the floor (Q4); ≥ 7:1 is the owner's "normal text, not disabled": the old --text-3 grey met the floor and still read as disabled
    for (const r of rails) step('★ light theme, ' + r.view + ': every rail caption reads as normal text, ≥ 7:1 (lowest ' + Math.min(...r.caps.map((c) => c[1])) + ':1, ' + r.caps.length + ' captions)', r.theme === 'light' && r.caps.length >= 3 && r.caps.every((c) => c[1] >= 7), r);
    await page.close();
  }
}
const l_hidden = (lg) => lg.n === 0;

const ONLY = args.includes('--only') ? String(args[args.indexOf('--only') + 1]) : null;
let browser = null; let conn = null;
try {
  if (ONLY) { browser = await launchBrowser(); conn = await CdpConnection.connect(browser.wsUrl); if (ONLY === '9') await selectAndAsk(conn); if (ONLY === '10') await layersAtScale(conn); if (ONLY === '11') await askChrome(conn); throw Object.assign(new Error('only'), { only: true }); }
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await openStage(conn);
  const H = helpers(page);
  await H.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
  await H.asleep();
  const [ox, oy] = await H.stageXY();

  // ═══ 1 · zoomed out: domain names only ════════════════════════════════
  console.log('\n1 · semantic zoom and zoom toward the cursor');
  const wide = await labelCheck(page);
  const names = await page.evaluate(() => document.querySelectorAll('.cst-name').length);
  step('zoomed out: the domain names and no page titles (' + names + ' names)', wide.count === 0 && names >= 6, { wide, names });
  const d0 = await H.dbg();
  step('the breadcrumb says Whole brain; the inset rests (whole brain)', d0.nav.level === 'brain' && await page.evaluate(() => document.querySelector('.cst-crumbs').innerText.trim() === 'Whole brain'), d0.nav);
  await H.shot('cn23-1-zoomed-out');

  // the most linked-to page of Fermentation: zoom toward it with the wheel
  const fer = LAYOUT.fermentation;
  // a much-linked page in the thick of the cloud (not one on its rim): the most linked of the 30 nearest its centre
const hubNode = fer.nodes.slice().sort((a, b) => Math.hypot(a.x, a.y, a.z) - Math.hypot(b.x, b.y, b.z)).slice(0, 30).sort((a, b) => (b.linksIn || 0) - (a.linksIn || 0))[0];
  const hubRef = { domain: 'fermentation', path: hubNode.path };
  let drift = 0; const counts = [wide.count]; const steps = []; const covers = [];
  // where the rule says EVERY page may carry a title (its cloud fills the view at its depth): how many do, in the open middle of the view
  const coverNow = () => page.evaluate(() => { const s = window.__stage; const d = s.debug().nav; const L = s.pageList(); const titled = new Set(d.labels.map((l) => l.g)); const sp = document.querySelector('.cst-space').getBoundingClientRect(); let inView = 0; let t = 0;
    L.forEach((r, g) => { const p = d.screen(r); if (p && p[0] > 220 && p[0] < sp.width - 220 && p[1] > 160 && p[1] < sp.height - 160 && d.allowance(r) >= 1) { inView++; if (titled.has(g)) t++; } }); return { inView, titled: t }; });
  for (let k = 0; k < 13; k++) {
    const p0 = await H.screenOf(hubRef);
    await H.move(ox + p0[0], oy + p0[1]);
    await H.wheel(ox + p0[0], oy + p0[1], -240, 2);
    await H.until('the zoom to settle', () => !window.__stage.debug().nav.zooming, undefined, 8000);
    const p1 = await H.screenOf(hubRef);
    const dd = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); drift = Math.max(drift, dd);
    const lc = await labelCheck(page);
    covers.push(await coverNow());
    counts.push(lc.count); steps.push({ dd: Math.round(dd * 100) / 100, n: lc.count, faults: lc.faults, lvl: (await H.dbg()).nav.level });
    if (k === 0) await H.shot('cn23-2-mid');
  }
  measured.zoomDriftPx = Math.round(drift * 100) / 100;
  step('★ zoom toward the cursor: the dot under the cursor keeps its pixel through 13 wheel zooms (worst ' + measured.zoomDriftPx + ' px, ±2)', drift <= 2, steps);
  const cover = covers.filter((c) => c.inView >= 3).reduce((a, c) => ({ inView: a.inView + c.inView, titled: a.titled + c.titled }), { inView: 0, titled: 0 });
  measured.closeCover = cover;
  const peak = Math.max(...counts);
  step('★ semantic zoom: none zoomed out, then the most linked pages, then more as you come closer (' + counts.join(' → ') + ')', counts[0] === 0 && counts[1] > 0 && peak > counts[1] * 2, counts);
  step('★ close up: (nearly) every page in view carries its title (' + cover.titled + ' of ' + cover.inView + ' pages the rule titles in the middle of the view, over the zoom steps)', cover.inView > 0 && cover.titled >= Math.ceil(cover.inView * 0.75), cover);
  const close = await labelCheck(page);
  step('★ close up: the titles never overlap a title, a titled dot, a number or a panel (labels.js on the drawn geometry)', close.faults === 0 && steps.every((s) => s.faults === 0), close);
  step('★ the boxes as the browser drew them never overlap, each joined to its dot by a leader (' + close.drawn + ' boxes, ' + close.leaders + ' leaders)', close.drawnOverlaps === 0 && close.drawn === close.count && close.leaders >= close.count, close);
  const d1 = await H.dbg();
  step('the breadcrumb follows the camera: Whole brain › Fermentation', d1.nav.level === 'domain' && d1.nav.domain === 'fermentation' && /Whole brain\s*›?\s*Fermentation/i.test(await page.evaluate(() => document.querySelector('.cst-crumbs').innerText.replace(/\n/g, ' '))), d1.nav.level);
  step('the inset shows the camera (its mark and "You are here · Fermentation")', await page.evaluate(() => { const i = document.querySelector('.cst-inset'); return !i.hidden && !!i.querySelector('.cst-inset-cam') && /You are here · Fermentation/.test(i.innerText); }));
  await H.asleep();
  const idleZoom = await H.rafIn(2500);
  step('★ idle after zooming: 0 frames (the damping ended)', idleZoom === 0, idleZoom);
  await H.shot('cn23-3-close');
  // zoom back out at the same dot: it stays under the cursor too
  { const p0 = await H.screenOf(hubRef); await H.wheel(ox + p0[0], oy + p0[1], 240, 2); await H.until('the zoom to settle', () => !window.__stage.debug().nav.zooming, undefined, 8000); const p1 = await H.screenOf(hubRef);
    step('zooming OUT about the cursor keeps that dot too', Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) <= 2, { p0, p1 }); await H.wheel(ox + p1[0], oy + p1[1], -240, 2); await H.until('the zoom to settle', () => !window.__stage.debug().nav.zooming, undefined, 8000); }

  // ═══ 2 · the hover card ═══════════════════════════════════════════════
  console.log('\n2 · the hover card');
  await H.asleep();
  const lab = (await H.dbg()).nav.labels.find((l) => l.g != null);
  const hv = await page.evaluate((g) => { const s = window.__stage; const all = s.pageList(); return null; }, lab.g);
  void hv;
  await H.move(ox + lab.x, oy + lab.y);
  await H.until('the hover card', () => { const c = document.querySelector('.cst-hovcard'); return c && !c.hidden && !/…$/.test(c.querySelector('.cst-pcard-line').textContent); }, undefined, 8000);
  const card = await page.evaluate(() => { const c = document.querySelector('.cst-hovcard'); const sp = document.querySelector('.cst-space').getBoundingClientRect(); const r = c.getBoundingClientRect(); return { title: c.querySelector('.cst-pcard-title').textContent, meta: c.querySelector('.cst-pcard-meta').textContent, line: c.querySelector('.cst-pcard-line').textContent, rect: { x0: r.left - sp.left, y0: r.top - sp.top, x1: r.right - sp.left, y1: r.bottom - sp.top }, leader: !!document.querySelector('.cst-card-leader') }; });
  const dh = await H.dbg();
  const hovG = dh.nav.hover;
  const hovRef = await page.evaluate((g) => { const L = window.__stage.pageList(); return L[g]; }, hovG);
  const node = LAYOUT[hovRef.domain].nodes.find((nd) => nd.path === hovRef.path);
  const fl = firstLineOnDisk(hovRef.domain, hovRef.path);
  step('★ the card names the page under the cursor: ' + card.title, card.title.startsWith(node.title), { card, node: node.title });
  step('★ the card says its domain, its kind and "linked from N pages" = the layout\'s linksIn (' + node.linksIn + ')', card.meta === LAYOUT[hovRef.domain].label + ' · ' + (['entity', 'concept', 'summary'].includes(node.kind) ? node.kind : 'page') + ' · linked from ' + node.linksIn + (node.linksIn === 1 ? ' page' : ' pages'), card.meta);
  step('★ the card\'s first line is the page\'s first line on disk', card.line === fl && fl.length > 3, { card: card.line, disk: fl });
  const cur = { x: lab.x, y: lab.y };
  step('★ the card is beside its dot on a leader, never under the cursor', card.leader && !(cur.x > card.rect.x0 - 4 && cur.x < card.rect.x1 + 4 && cur.y > card.rect.y0 - 4 && cur.y < card.rect.y1 + 4), { cur, rect: card.rect });
  const hn = nbrsOf(hovRef.domain, hovRef.path);
  const litPaths = await page.evaluate((gs) => { const L = window.__stage.pageList(); return gs.map((g) => L[g].path); }, dh.nav.lit);
  step('hovering lights the page and, faintly, its ' + hn.size + ' neighbours (nothing else)', litPaths.length === hn.size + 1 && [...hn].every((p) => litPaths.includes(p)) && litPaths.includes(hovRef.path), { lit: litPaths.length, nbrs: hn.size });
  await H.shot('cn23-4-hover-card');

  // ═══ 3 · a click selects ══════════════════════════════════════════════
  console.log('\n3 · a click selects a page and its links');
  await page.click(ox + lab.x, oy + lab.y, { settleMs: 300 });
  const ds = await H.dbg();
  const sel = await page.evaluate(() => window.__stage.selection);
  const nb = nbrsOf(sel.domain, sel.path);
  const litS = await page.evaluate((gs) => { const L = window.__stage.pageList(); return gs.map((g) => L[g].path); }, ds.nav.lit);
  step('★ select lights EXACTLY the page and its one-step neighbours (' + nb.size + ', the layout\'s links both ways)', sel.path === hovRef.path && litS.length === nb.size + 1 && [...nb].every((p) => litS.includes(p)) && sel.neighbours.length === nb.size, { lit: litS.length, nbrs: nb.size });
  const selCard = await page.evaluate(() => { const c = document.querySelector('.cst-selcard'); return c && !c.hidden ? { text: c.innerText, open: !!c.querySelector('[data-cst-act="sel-open"]'), ask: (c.querySelector('[data-cst-act="sel-ask"]') || {}).innerText || null } : null; });
  step('★ the page card: Open and a FREE "Ask about this page ›" (owner Q1: no price on it; the composer\'s button is the one priced button)', selCard && selCard.open && /Ask about this page ›/.test(selCard.ask || '') && !/\$/.test(selCard.ask || ''), selCard);
  const titled = (await H.dbg()).nav.labels.map((l) => l.g);
  const nbG = await page.evaluate((ps) => { const L = window.__stage.pageList(); return ps.map((p) => L.findIndex((x) => x.path === p.path && x.domain === p.domain)); }, sel.neighbours);
  const onScreen = [];
  for (const r of sel.neighbours) { const sp = await H.screenOf(r); if (sp && sp[0] > 40 && sp[1] > 110 && sp[0] < 1400 && sp[1] < 760) onScreen.push(await page.evaluate((x) => window.__stage.pageList().findIndex((y) => y.path === x.path && y.domain === x.domain), r)); }
  step('the selected page and its neighbours in view carry titles where they fit (' + onScreen.filter((g) => titled.includes(g)).length + ' of ' + onScreen.length + ' in view)', titled.includes(ds.nav.sel) && onScreen.filter((g) => titled.includes(g)).length >= Math.min(2, onScreen.length), { titled: titled.length, onScreen: onScreen.length });
  step('the breadcrumb: Whole brain › Fermentation › the page', new RegExp('Fermentation\\s*›?\\s*' + node.title.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(await page.evaluate(() => document.querySelector('.cst-crumbs').innerText.replace(/\n/g, ' '))));
  step('a screen reader hears the page, its facts and how many links are lit', await page.evaluate((t) => document.querySelector('.cst-live').textContent.startsWith(t) && /linked page/.test(document.querySelector('.cst-live').textContent), node.title));
  await H.move(ox + 30, oy + 860);
  await H.shot('cn23-5-selection');
  await H.pressAt('.cst-selcard [data-cst-act="sel-ask"]');
  await H.pressAt('.cst-selcard [data-cst-act="sel-open"]');
  const ev = await page.evaluate(() => window.__events.filter((e) => e[0] === 'ask' || e[0] === 'open'));
  const askSel = await page.evaluate(() => window.__stage.getSelection());
  step('★ real presses: "Ask about this page ›" makes the selection that ONE page and reaches the host (nothing sent); Open opens it', ev.length === 2 && ev[0][0] === 'ask' && ev[0][1].path === sel.path && ev[1][0] === 'open' && ev[1][1].path === sel.path && askSel.count === 1 && askSel.refs[0].path === sel.path && askSel.origin === 'map-page', { ev, askSel });
  // empty space: a click clears
  const findEmpty = () => page.evaluate(() => { const s = window.__stage; const d = s.debug(); const sp = document.querySelector('.cst-space').getBoundingClientRect(); for (let y = 200; y < sp.height - 150; y += 23) for (let x = 120; x < sp.width - 120; x += 29) { const L = s.pageList(); let far = true; for (const l of d.nav.labels) if (Math.abs(l.x - x) < 60 && Math.abs(l.y - y) < 40) { far = false; break; } if (far && !document.elementFromPoint(sp.left + x, sp.top + y).closest('.cst-pcard, .cst-nav, .cst-badge')) return [x, y]; } return null; });
  const empty = await findEmpty();
  await page.click(ox + empty[0], oy + empty[1], { settleMs: 250 });
  const dc = await H.dbg();
  step('★ owner (a): a click on empty space (Move) clears the FOCUS (nothing lit, no card) and keeps the selection', dc.nav.sel === null && dc.nav.lit.length === 0 && await page.evaluate(() => document.querySelector('.cst-selcard').hidden) && dc.nav.picked.length === 1, dc.nav);
  await page.evaluate(() => window.__stage.clearSelection());
  await H.asleep();
  step('★ idle after hover, click and clear: 0 frames', (await H.rafIn(2000)) === 0);

  // ═══ 4 · keyboard ═════════════════════════════════════════════════════
  console.log('\n4 · keyboard');
  step('a click on the map focuses it (keys work after a click)', await page.evaluate(() => document.activeElement === document.querySelector('.cst-space')));
  await H.key('ArrowRight');
  const k1 = await H.dbg();
  await H.key('ArrowRight');
  const k2 = await H.dbg();
  const kt = await page.evaluate(() => ({ live: document.querySelector('.cst-live').textContent, ring: !!document.querySelector('.cst-marks-svg .cst-kring'), labelFocus: !!document.querySelector('.cst-navlabel.is-kfocus'), focus: document.activeElement === document.querySelector('.cst-space') }));
  step('★ the arrow keys walk the named dots (a page, then the next one to the right)', k1.nav.sel != null && k2.nav.sel != null && k1.nav.sel !== k2.nav.sel && k1.nav.labels.some((l) => l.g === k1.nav.sel), { a: k1.nav.sel, b: k2.nav.sel });
  const pa = k1.nav.labels.find((l) => l.g === k1.nav.sel); const pb = k2.nav.labels.find((l) => l.g === k2.nav.sel);
  step('ArrowRight went right', pa && pb && pb.x > pa.x, { pa, pb });
  step('★ focus visible (a focus ring on the dot and its title) and a screen reader hears the page', kt.ring && kt.labelFocus && kt.focus && /Enter opens it/.test(kt.live), kt);
  await H.key('Enter');
  const ke = await page.evaluate(() => window.__events.filter((e) => e[0] === 'open').at(-1));
  const kref = await page.evaluate((g) => window.__stage.pageList()[g], k2.nav.sel);
  step('★ Enter opens the focused page', ke && ke[1].path === kref.path, { ke, kref });
  await H.key('Escape');
  step('★ Esc steps out: the focus first', (await H.dbg()).nav.sel === null);
  const before = (await H.dbg()).nav.level;
  await H.key('Escape');
  await H.until('the step back', () => !window.__stage.debug().flight, undefined, 5000);
  const after = (await H.dbg()).nav.level;
  step('★ Esc again steps one level out (' + before + ' → ' + after + ')', before === 'domain' && after === 'brain', { before, after });
  const camA = (await H.dbg()).camera;
  await H.key('ArrowLeft', 8);
  const camB = (await H.dbg()).camera;
  step('Shift + arrow keys turn the map', JSON.stringify(camA) !== JSON.stringify(camB));
  await H.key('Escape');
  await H.asleep();

  // ═══ 5 · double-click flies, double-click on empty space steps back ═══
  console.log('\n5 · double-click');
  const tgt = await H.screenOf(hubRef);
  const m0 = (await H.dbg()).moves;
  await H.dbl(ox + tgt[0], oy + tgt[1]);
  await H.until('the flight', () => !window.__stage.debug().flight, undefined, 6000);
  const df = await H.dbg();
  const hubPos = await page.evaluate((r) => { const s = window.__stage; return s.debug().nav.screen(r); }, hubRef);
  const { w: SW, h: SH } = await page.evaluate(() => { const r = document.querySelector('.cst-space').getBoundingClientRect(); return { w: r.width, h: r.height }; });
  step('★ double-click on a dot flies to it: one move, the page in the middle, selected, the breadcrumb at the page', df.moves === m0 + 1 && Math.abs(hubPos[0] - SW / 2) < 4 && Math.abs(hubPos[1] - SH / 2) < 4 && df.nav.level === 'page', { moves: df.moves - m0, hubPos, level: df.nav.level });
  await H.asleep();
  await H.key('Escape'); // the selection
  const e2 = await findEmpty();
  await H.dbl(ox + e2[0], oy + e2[1]);
  await H.until('the flight', () => !window.__stage.debug().flight, undefined, 6000);
  step('double-click on empty space steps back one level (page → domain)', (await H.dbg()).nav.level === 'domain', (await H.dbg()).nav);
  await H.asleep();
  step('★ idle after flights: 0 frames', (await H.rafIn(2000)) === 0);

  // ═══ 6 · a selection never changes an answer's numbers ════════════════
  console.log('\n6 · a selection and an answer\'s numbers');
  const settled = await page.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read); for (const c of A.cited) s.cite(c.n, c.ref); return s.settle({ cited: A.cited }); }, ANSWER);
  await H.until('the reframe', () => !window.__stage.debug().flight, undefined, 10000);
  await H.asleep();
  const badges = () => page.evaluate(() => [...document.querySelectorAll('.cst-badge')].map((b) => b.dataset.n + '=' + b.getAttribute('aria-label')).join('|'));
  const b0 = await badges();
  const notQuoted = LAYOUT.fermentation.nodes.find((nd) => !ANSWER.cited.some((c) => c.ref.path === nd.path) && !ANSWER.read.includes(nd.path));
  await page.evaluate((r) => window.__stage.select(r), { domain: 'fermentation', path: notQuoted.path });
  await delay(200);
  const b1 = await badges();
  const lit1 = (await H.dbg()).nav.lit.length;
  await page.evaluate(() => document.querySelector('.cst-space').focus());
  await H.key('Escape');
  const b2 = await badges();
  const settled2 = await page.evaluate((A) => window.__stage.settle({ cited: A.cited }), ANSWER);
  step('★ selecting a page keeps every number and its name (8 badges, byte-identical), and Esc leaves them too', b0 === b1 && b1 === b2 && b0.split('|').length === 8 && JSON.stringify(settled) === JSON.stringify(settled2), { b0: b0.slice(0, 120), b1: b1.slice(0, 120) });
  step('the answer stays lit under a selection', lit1 > 50, lit1);

  // ═══ 6b · fix round 4: owner (b), F4, F6 ══════════════════════════════
  console.log('\n6b · Whole brain and 0 move only the camera; Clear the map clears; a crumb press keeps focus; idle after a real drag');
  const litA = (await H.dbg()).nav.lit.length;
  await page.evaluate(() => document.querySelector('.cst-space').focus());
  await H.key('0');
  await H.until('the flight to end', () => !window.__stage.debug().flight, undefined, 10000);
  const k0 = await H.dbg();
  step('★ owner (b): the key 0 flies back to the whole brain and KEEPS the answer (its 8 numbers, its lit pages); nothing is cleared', k0.nav.level === 'brain' && k0.view === 'answer' && (await badges()) === b0 && k0.nav.lit.length === litA && !(await page.evaluate(() => window.__events.some((e) => e[0] === 'clear'))), { level: k0.nav.level, view: k0.view, lit: k0.nav.lit.length, litA });
  // the breadcrumb's "Whole brain", pressed with a real pointer
  await page.evaluate((r) => window.__stage.flyTo(r), { domain: 'fermentation', path: notQuoted.path });
  await H.until('the flight to end', () => !window.__stage.debug().flight, undefined, 10000);
  await delay(300);
  await H.pressAt('button.cst-crumb[data-cst-crumb="brain"]');
  await H.until('the flight to end', () => !window.__stage.debug().flight, undefined, 10000);
  await delay(400);
  const kc = await H.dbg();
  const focusNow = await page.evaluate(() => (document.activeElement === document.body ? 'BODY' : document.activeElement.className || document.activeElement.tagName));
  step('★ owner (b): the breadcrumb\'s Whole brain moves only the camera — the answer\'s 8 numbers and lit pages stay', kc.nav.level === 'brain' && kc.view === 'answer' && (await badges()) === b0 && kc.nav.lit.length === litA, { level: kc.nav.level, view: kc.view, lit: kc.nav.lit.length });
  step('★ F4: after a real press on the crumb, focus is on the map (the crumb became the current place), never on the page\'s body', focusNow !== 'BODY' && /cst-space|cst-crumb/.test(String(focusNow)), focusNow);
  // the head's "Clear the map": the ONE thing that clears, and the host hears it
  await H.pressAt('.cst-head [data-cst-act="clear"]');
  await H.until('the flight to end', () => !window.__stage.debug().flight, undefined, 10000);
  const kx = await H.dbg();
  step('★ owner (b): "Clear the map" clears the answer (no number, nothing lit) and tells the host', kx.view === 'brain' && (await badges()) === '' && await page.evaluate(() => window.__events.filter((e) => e[0] === 'clear').length === 1), { view: kx.view });
  step('the head\'s button is named "Clear the map"; no head button says Whole brain', await page.evaluate(() => /Clear the map/.test(document.querySelector('.cst-head').innerText) && !/Whole brain/.test(document.querySelector('.cst-head').innerText)));
  // F6: a REAL drag, then the glide ends — 0 frames over 4 s (the epsilon idle
  // guard in onFrame); at the closest and the farthest zoom too (the controls'
  // own distance limits are left at 0 and ∞: nothing can clamp a hair under one)
  await H.asleep();
  const [fx, fy] = await H.stageXY(); const fcx = fx + 452; const fcy = fy + 450;
  const dragIdle = async () => { await H.drag(fcx, fcy, fcx + 160, fcy + 60); await delay(3000); return H.rafIn(4000); };
  const i0 = await dragIdle();
  await H.wheel(fcx, fcy, -240, 90); await H.until('the zoom to settle', () => { const d = window.__stage.debug(); return !d.nav.zooming && !d.flight; }, undefined, 20000);
  const iMin = await dragIdle();
  await H.wheel(fcx, fcy, 240, 160); await H.until('the zoom to settle', () => { const d = window.__stage.debug(); return !d.nav.zooming && !d.flight; }, undefined, 20000);
  const iMax = await dragIdle();
  measured.idleAfterDrag = { mid: i0, closest: iMin, farthest: iMax };
  step('★ F6: after a real pointer drag, 0 frames in the 4 s after the glide (at the whole brain, the closest zoom and the farthest)', i0 === 0 && iMin === 0 && iMax === 0, measured.idleAfterDrag);
  await page.close();

  // ═══ 7 · reduced motion ═══════════════════════════════════════════════
  console.log('\n7 · reduced motion');
  const rp = await openStage(conn, { reduced: true });
  const R = helpers(rp);
  await R.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
  await R.asleep();
  const [rx, ry] = await R.stageXY();
  const rp0 = await R.screenOf(hubRef);
  await R.move(rx + rp0[0], ry + rp0[1]);
  const f0 = await rp.evaluate(() => window.__raf);
  await rp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: rx + rp0[0], y: ry + rp0[1], deltaX: 0, deltaY: -400 });
  await delay(250);
  const f1 = await rp.evaluate(() => window.__raf);
  const rz = await R.dbg(); const rp1 = await R.screenOf(hubRef);
  step('★ reduced motion: a wheel zoom is an instant cut (' + (f1 - f0) + ' frames; the damped glide takes ~20), the dot still under the cursor', !rz.nav.zooming && f1 - f0 <= 5 && Math.hypot(rp1[0] - rp0[0], rp1[1] - rp0[1]) <= 2, { frames: f1 - f0, rp0, rp1 });
  const m1 = (await R.dbg()).moves;
  const g0 = await rp.evaluate(() => window.__raf);
  await R.dbl(rx + rp1[0], ry + rp1[1]);
  await delay(250);
  const g1 = await rp.evaluate(() => window.__raf);
  const rf = await R.dbg();
  step('★ reduced motion: double-click is a cut to the page (one move, no flight frames: ' + (g1 - g0) + ')', rf.moves === m1 + 1 && !rf.flight && g1 - g0 <= 4, { moves: rf.moves - m1, frames: g1 - g0 });
  await R.asleep();
  step('reduced motion: 0 frames after', (await R.rafIn(2000)) === 0);
  await rp.close();

  await selectAndAsk(conn);
  await askChrome(conn);
  await layersAtScale(conn);

  // ═══ 8 · measured: ~20,000 pages, Full and Light ══════════════════════
  console.log('\n8 · frame times at ' + BIGWORLD.totalPages + ' pages (orbiting and zooming)');
  for (const mode of ['full', 'light']) {
    const bp = await openStage(conn, { query: '?mode=' + mode, world: BIGWORLD });
    const B = helpers(bp);
    await B.until('the big stage', () => window.__ready === true, undefined, 60000);
    await B.asleep();
    const [bx, by] = await B.stageXY();
    const tier = await bp.evaluate(() => window.__stage.tier);
    const startT = async () => bp.evaluate(() => { window.__ts = []; window.__on = true; const tick = (t) => { window.__ts.push(t); if (window.__on) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    const stopT = async () => bp.evaluate(() => { window.__on = false; const ts = window.__ts; const d = []; for (let i = 1; i < ts.length; i++) d.push(ts[i] - ts[i - 1]); d.sort((a, b) => a - b); const q = (p) => Math.round(d[Math.min(d.length - 1, Math.floor(d.length * p))] * 10) / 10; return { frames: d.length, p50: q(0.5), p90: q(0.9), p99: q(0.99), fps: Math.round(1000 / (d.reduce((a, b) => a + b, 0) / d.length)) }; });
    // orbit: a real drag for ~2 s
    await startT();
    await bp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: bx + 700, y: by + 450, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 0; i < 60; i++) { await bp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bx + 700 + i * 6, y: by + 450 + Math.sin(i / 8) * 40, button: 'left', buttons: 1 }); await delay(30); }
    await bp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bx + 1060, y: by + 450, button: 'left', buttons: 0, clickCount: 1 });
    const orbit = await stopT();
    await B.asleep();
    // zoom in with the wheel toward a point, ~2 s
    await startT();
    for (let i = 0; i < 40; i++) { await bp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: bx + 760, y: by + 430, deltaX: 0, deltaY: -20 }); await delay(45); }
    await B.until('the zoom to settle', () => !window.__stage.debug().nav.zooming, undefined, 8000);
    const zoom = await stopT();
    const lc = await labelCheck(bp);
    measured['orbit_' + tier + '_' + BIGWORLD.totalPages] = orbit; measured['zoom_' + tier + '_' + BIGWORLD.totalPages] = zoom; measured['titles_' + tier] = lc.count;
    step('measured (' + tier + ', ' + BIGWORLD.totalPages + ' pages): orbiting ' + orbit.fps + ' fps (p50 ' + orbit.p50 + ' ms, p90 ' + orbit.p90 + ' ms); zooming ' + zoom.fps + ' fps (p50 ' + zoom.p50 + ', p90 ' + zoom.p90 + ' ms); ' + lc.count + ' titles, ' + lc.faults + ' overlaps', orbit.frames > 20 && zoom.frames > 20 && lc.faults === 0 && tier === mode, { orbit, zoom, lc });
    await B.move(bx + 4, by + 880); await delay(600); await B.asleep();
    const idleBig = await B.rafIn(2000);
    step('idle at ' + BIGWORLD.totalPages + ' pages (' + tier + '): 0 frames', idleBig === 0, idleBig);
    await B.shot('cn23-6-20k-' + tier);
    await bp.close();
  }
} catch (e) {
  if (!(e && e.only)) step('the run finished without an exception', false, e && e.stack ? e.stack : String(e));
} finally {
  try { if (browser) await browser.close(); } catch { /* gone */ }
  child.kill('SIGTERM');
  if (!KEEP) rmSync(base, { recursive: true, force: true });
}
console.log('\nmeasured: ' + JSON.stringify(measured));
console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
if (failed && serverLog) console.log(serverLog.slice(-1500));
process.exit(failed ? 1 : 0);
