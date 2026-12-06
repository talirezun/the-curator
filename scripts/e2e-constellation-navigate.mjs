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
 *   · a click selects: exactly the page and its one-step neighbours lit
 *     (the layout's edges, both ways); Open and "Ask about this page · ≈ $"
 *     reach the host; a click on empty space clears it;
 *   · a selection never changes an answer's numbers;
 *   · keyboard: arrows walk the named dots (focus ring, the SR live line),
 *     Enter opens, Esc steps out; double-click flies, double-click on empty
 *     space steps back; the breadcrumb and the inset follow the camera;
 *   · reduced motion: zoom and flight are instant cuts;
 *   · idle: 0 frames after every interaction;
 *   · measured: frame times orbiting and zooming at ~20,000 pages, Full and Light.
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
${['tokens/base.css', 'tokens/color.css', 'tokens/identity.css', 'tokens/space.css', 'tokens/shape.css', 'tokens/motion.css', 'tokens/typography.css', 'tokens/fonts-local.css', 'shell.css', 'shared/marker.css', 'shared/button.css', 'shared/viz.css', 'shared/constellation/constellation.css'].map((f) => '<link rel="stylesheet" href="/next/' + f + '">').join('\n')}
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
  askPrice: () => ({ low: 0.002, high: 0.011 }),
  canAsk: (r) => r.domain === (q.get('asking') || 'fermentation'),
  onTierChange: (t) => window.__events.push(['tier', t]),
  onReady: () => { window.__ready = true; },
  onConnect() {}, onFullScreen() {}, onClose() {},
  onClearMap() { window.__events.push(['clear']); },
});
</script></body></html>`;
const RAF_COUNTER = `(() => { const r = window.requestAnimationFrame.bind(window); window.__raf = 0;
  window.requestAnimationFrame = (fn) => r((t) => { window.__raf++; fn(t); }); })();`;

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
    else {
      const m = u.pathname.match(/^\/api\/constellation\/([^/]+)\/layout$/);
      const L = m ? world.layout(decodeURIComponent(m[1])) : null;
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
  const KEYS = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Escape: 27, Enter: 13, 0: 48 };
  const key = async (k, mods = 0) => {
    const c = { key: k, code: k === '0' ? 'Digit0' : k, windowsVirtualKeyCode: KEYS[k], modifiers: mods };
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
  const drag = async (x0, y0, x1, y1) => {
    await move(x0, y0);
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', clickCount: 1, buttons: 1 });
    for (let i = 1; i <= 10; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (x1 - x0) * i / 10, y: y0 + (y1 - y0) * i / 10, button: 'left', buttons: 1 }); await delay(16); }
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', clickCount: 1, buttons: 0 });
  };
  return { until, asleep, rafIn, shot, stageXY, move, wheel, key, dbl, dbg, screenOf, pressAt, drag };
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

let browser = null; let conn = null;
try {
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
  step('★ the selection card: Open and "Ask about this page" with its price on the button', selCard && selCard.open && /Ask about this page/.test(selCard.ask || '') && /\$/.test(selCard.ask || ''), selCard);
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
  step('★ real presses: Ask about this page reaches the host with the page, Open opens it', ev.length === 2 && ev[0][0] === 'ask' && ev[0][1].path === sel.path && ev[1][0] === 'open' && ev[1][1].path === sel.path, ev);
  // empty space: a click clears
  const findEmpty = () => page.evaluate(() => { const s = window.__stage; const d = s.debug(); const sp = document.querySelector('.cst-space').getBoundingClientRect(); for (let y = 200; y < sp.height - 150; y += 23) for (let x = 120; x < sp.width - 120; x += 29) { const L = s.pageList(); let far = true; for (const l of d.nav.labels) if (Math.abs(l.x - x) < 60 && Math.abs(l.y - y) < 40) { far = false; break; } if (far && !document.elementFromPoint(sp.left + x, sp.top + y).closest('.cst-pcard, .cst-nav, .cst-badge')) return [x, y]; } return null; });
  const empty = await findEmpty();
  await page.click(ox + empty[0], oy + empty[1], { settleMs: 250 });
  const dc = await H.dbg();
  step('a click on empty space clears the selection (nothing lit, no card)', dc.nav.sel === null && dc.nav.lit.length === 0 && await page.evaluate(() => document.querySelector('.cst-selcard').hidden), dc.nav);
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
  step('★ Esc steps out: the selection first', (await H.dbg()).nav.sel === null);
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
  step('the run finished without an exception', false, e && e.stack ? e.stack : String(e));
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
