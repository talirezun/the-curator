#!/usr/bin/env node
/**
 * e2e-constellation-render.mjs — THE MAP'S STAGE IN A REAL BROWSER
 * (LIVE_LOCAL; Constellation package B; T1, T2, T5, T6, T7b, T8).
 *
 * Starts the app on a free port against an ISOLATED world (the demo
 * workspace in its own domains dir, its own user-data dir, a FAKE HOME,
 * CURATOR_NO_OPEN) and mounts the stage (shared/constellation/stage.js) on a
 * bare host page. The Map's readings (the layout routes' shapes) are the fixed synthetic
 * brain of scripts/fixtures/constellation/world.mjs (≈ 5,000 pages, six
 * domains), served through CDP Fetch so the picture is the same on every
 * computer. Frames are counted by a requestAnimationFrame wrapper installed
 * before the page runs (not by the stage's own counter).
 *
 *   · T5 render on demand: 0 frames in 5 s idle (brain view, then settled);
 *     0 while the page is hidden; 0 while the window has lost focus; frames
 *     resume on input.
 *   · T7b the camera does not move from mid-answer to settled: badges 1–4
 *     within ±2 px; no domain name over a badge, a title or a dot of the
 *     answer; the placement has no forbidden intersection (labels.js).
 *   · T2 never visual-only: the canvas is aria-hidden; each number is a
 *     <button> named "Source n: title"; a real pointer press on a badge opens
 *     that page (onPageOpen).
 *   · T8 the quoted page linked from very many pages is numbered and drawn
 *     like any quoted page.
 *   · T1 reduced motion (emulated media): one frame per step, the camera
 *     jumps (no flight frames), 0 frames after settle.
 *   · T6 the ladder on SwiftShader: software renderer → Light at once, the
 *     probe after settle → the still drawing in < 5 s, the grey line and
 *     "Light · still drawing" on screen.
 *   · T6b no screen word "Constellation", "Flat", "hub" or "dimmed".
 *   · §1c LAYERS (CN-25) and the selection's screens (CN-24, Amendment 5):
 *     T10 a toggle and a view never re-render a number (the same elements,
 *     byte-identical) and the quoted bit is in every view's mask; T11 every
 *     DRAWN mark has its legend line (Research and Everything); T13 a toggle
 *     uploads no buffer (bufferSubData / bufferData counted), a selection
 *     change uploads one; l1 l2 l3 s1 s2 (map half) captured with --shots.
 *     `--only layers` runs §1c alone.
 *   · §1t THE LIGHT STAGE (LM-1…LM-8): one live theme switch rebuilds once and
 *     keeps the view, 0 frames and 0 uploads after; ink against the stage
 *     (dots ≥ 3:1, a wash only round a numbered page, faint 1.1–1.5:1, the
 *     resting web); the words ≥ 4.5:1; near-opaque name plates; dark → light →
 *     dark draws the very dark canvas it left. `--only light` runs it alone.
 *
 *   node scripts/e2e-constellation-render.mjs [--shots <dir>] [--keep] [--fixture] [--scale 0.3]
 *
 * REAL ROUTES BY DEFAULT (integration, 2026-12-05): the same brain is written
 * to disk as wiki pages (scripts/fixtures/constellation/write-world.mjs) and
 * the stage reads package A's OWN routes — layouts arranged by A's background
 * job (CURATOR_BG_CONSTELLATION=1 CURATOR_CONSTELLATION_FAST=1, with
 * CURATOR_TEST_USER_DATA_DIR), Connect from A's /path. `--fixture` serves the
 * readings through CDP Fetch from world.mjs instead (the fixed picture of the
 * package's first build), the only reason left to use it.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
import { decodePng } from './visual/png.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700) : '')); }
  return !!ok;
}
const measured = {};

if (!findBrowser()) {
  console.log('⊘ e2e-constellation-render: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── the isolated world ─────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-cst-'));
const dirs = { home: path.join(base, 'home'), domains: path.join(base, 'domains'), userData: path.join(base, 'user-data') };
mkdirSync(dirs.home, { recursive: true }); mkdirSync(dirs.userData, { recursive: true });
writeDemoDomains(dirs.domains, { now: new Date('2026-12-01T09:00:00Z') });
const FIXTURE = args.includes('--fixture');
const SCALE = args.includes('--scale') ? Number(args[args.indexOf('--scale') + 1]) : (FIXTURE ? 1 : 0.3);
// the brain on disk (real routes), or only in memory (--fixture)
const WORLD = FIXTURE ? buildConstellationWorld({ scale: SCALE }) : writeConstellationDomains(dirs.domains, { scale: SCALE }).world;
const ANSWER = WORLD.answer();

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { HOME: dirs.home, CURATOR_TEST_DOMAINS_DIR: dirs.domains, CURATOR_TEST_USER_DATA_DIR: dirs.userData, CURATOR_NO_OPEN: '1', CURATOR_NO_BG_HEALTH: '1', PORT: String(port),
  ...(FIXTURE ? {} : { CURATOR_BG_CONSTELLATION: '1', CURATOR_CONSTELLATION_FAST: '1' }) });
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
if (!FIXTURE) {
  const t0 = Date.now(); let st = [];
  for (let i = 0; i < 400; i++) { try { st = (await (await fetch(origin + '/api/constellation/status')).json()).domains || []; } catch { st = []; } if (st.length && st.every((d) => d.state === 'ready')) break; await delay(500); }
  step('real routes: A\'s own job arranged every domain (' + st.length + ' domains, ' + WORLD.totalPages + ' pages)', st.length >= 6 && st.every((d) => d.state === 'ready'), (Date.now() - t0) + ' ms');
} else console.log('  · fixture mode: the readings come from world.mjs through CDP Fetch');
const HARNESS = `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><title>Map stage</title>
${['tokens/base.css', 'tokens/color.css', 'tokens/identity.css', 'tokens/space.css', 'tokens/shape.css', 'tokens/motion.css', 'tokens/typography.css', 'tokens/fonts-local.css', 'tokens/material.css', 'shell.css', 'shared/marker.css', 'shared/button.css', 'shared/tabs.css', 'shared/switch.css', 'shared/viz.css', 'shared/constellation/constellation.css'].map((f) => '<link rel="stylesheet" href="/next/' + f + '">').join('\n')}
<script type="importmap">{ "imports": { "three": "/next/vendor/three/three.module.js", "three/addons/": "/next/vendor/three/addons/" } }</script>
<style>html,body{margin:0;height:100%;background:var(--canvas);overflow:hidden} #host{position:absolute;top:0;right:0;width:904px;height:900px} body.full #host{width:100%}</style>
</head><body><div id="host"></div>
<script type="module">
import { mountStage } from '/next/shared/constellation/stage.js';
const q = new URLSearchParams(location.search);
window.__events = [];
const hold = (ms) => { const t = performance.now(); while (performance.now() - t < ms) { /* a slow computer */ } };
// ?burn=50: the MAP is slow (50 ms in every frame it draws, none in a frame it leaves empty); ?busy=60: something else holds the computer in every frame
if (q.get('burn')) { const ms = +q.get('burn'); const until = q.get('burnFor') ? performance.now() + +q.get('burnFor') : Infinity; let last = -1; let n = 0; const tick = () => { n++; if (!(window.__stage && window.__stage.tier === 'still')) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) for (const k of ['drawArrays', 'drawElements']) { const f = C.prototype[k]; C.prototype[k] = function () { if (n !== last && performance.now() < until) { last = n; hold(ms); } return f.apply(this, arguments); }; } }
if (q.get('busy')) { const b = () => { hold(+q.get('busy')); requestAnimationFrame(b); }; requestAnimationFrame(b); }
window.__t0 = performance.now();
window.__stage = await mountStage(document.getElementById('host'), {
  mode: q.get('mode') || 'auto', rememberedTier: q.get('tier') || null,
  onPageOpen: (r) => window.__events.push(['open', r]),
  onTierChange: (t, why, info) => window.__events.push(['tier', t, why, info, Math.round(performance.now() - window.__t0)]),
  onReady: () => { window.__ready = true; },
  onConnect() { window.__events.push(['connect']); }, onFullScreen(on) { window.__events.push(['full', on]); },
  onClose() { window.__events.push(['close']); }, onOpenSettings() { window.__events.push(['settings']); },
  onClearMap() { window.__events.push(['clear']); },
  onAskPage: (r, t) => window.__events.push(['ask', r, t]), askPrice: () => ({ low: 0.01, high: 0.02 }), canAsk: () => true,
});
</script></body></html>`;

const RAF_COUNTER = `(() => { const r = window.requestAnimationFrame.bind(window); window.__raf = 0;
  window.requestAnimationFrame = (fn) => r((t) => { window.__raf++; fn(t); });
  // CN-25 T13: every buffer upload the page makes (bufferSubData / bufferData), counted
  window.__gl = { sub: 0, data: 0 };
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!C) continue;
    const s0 = C.prototype.bufferSubData; C.prototype.bufferSubData = function () { window.__gl.sub++; return s0.apply(this, arguments); };
    const d0 = C.prototype.bufferData; C.prototype.bufferData = function () { window.__gl.data++; return d0.apply(this, arguments); }; } })();`;

async function openStagePage(conn, { query = '', reduced = false, width = 1440, height = 900, dpr = 1, world = WORLD, slowLandmarksMs = 0, missingOnce = null } = {}) {
  const page = await CdpPage.create(conn);
  await page.setViewport(width, height, dpr);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RAF_COUNTER });
  const extra = [];
  if (!FIXTURE && slowLandmarksMs) extra.push({ urlPattern: '*/api/constellation/landmarks' });
  if (!FIXTURE && missingOnce) extra.push({ urlPattern: '*/api/constellation/' + missingOnce + '/layout' });
  let missedOnce = false;
  await page.send('Fetch.enable', { patterns: [...(FIXTURE ? [{ urlPattern: '*/api/constellation/*' }] : extra), { urlPattern: '*/__cst-harness*' }] });
  page.conn.on(page.sessionId, 'Fetch.requestPaused', async (p) => {
    const u = new URL(p.request.url);
    if (!FIXTURE && u.pathname !== '/__cst-harness') {
      // real routes, held or answered once as "no layout yet" for an entry-path test
      if (u.pathname === '/api/constellation/landmarks' && slowLandmarksMs) await delay(slowLandmarksMs);
      if (missingOnce && !missedOnce && u.pathname === '/api/constellation/' + missingOnce + '/layout') {
        missedOnce = true;
        return page.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 202, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
          body: Buffer.from(JSON.stringify({ domain: missingOnce, ready: false, state: 'arranging' })).toString('base64') }).catch(() => {});
      }
      return page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
    }
    let body = null; let type = 'application/json'; let code = 200; let etag = null;
    if (u.pathname === '/__cst-harness') { body = HARNESS; type = 'text/html; charset=utf-8'; }
    else if (u.pathname === '/api/constellation/landmarks') body = JSON.stringify(world.landmarks);
    else if (u.pathname === '/api/constellation/path') body = JSON.stringify(world.path(u.searchParams.get('from'), u.searchParams.get('to')));
    else {
      const m = u.pathname.match(/^\/api\/constellation\/([^/]+)\/layout$/);
      const L = m ? world.layout(decodeURIComponent(m[1])) : null;
      if (L) { etag = etagOf(L); const inm = p.request.headers && (p.request.headers['If-None-Match'] || p.request.headers['if-none-match']); if (inm === etag) { code = 304; body = ''; } else body = JSON.stringify(L); }
      else { code = 404; body = JSON.stringify({ code: 'unknown-domain' }); }
    }
    try {
      await page.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: code, responseHeaders: [{ name: 'Content-Type', value: type }, ...(etag ? [{ name: 'ETag', value: etag }] : [])], body: Buffer.from(body).toString('base64') });
    } catch { /* page gone */ }
  });
  await page.navigate(origin + '/__cst-harness' + query);
  return page;
}

function helpers(page) {
  const until = async (label, fn, arg, ms = 20000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null;
      try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(60);
    }
  };
  const asleep = () => until('the stage to sleep', () => { const s = window.__stage; if (!s) return false; const d = s.debug(); return !d.awake && !d.probing && !d.flight && d.probeState !== 'waiting' && d.probeState !== 'running'; }, undefined, 30000);
  const rafIn = async (ms) => { const a = await page.evaluate(() => window.__raf); await delay(ms); const b = await page.evaluate(() => window.__raf); return b - a; };
  const shot = async (name) => {
    if (!SHOTS) return;
    await delay(120);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const pressAt = async (sel) => {
    const at = () => page.evaluate((x) => {
      const el = document.querySelector(x); if (!el) return null;
      const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { x: cx, y: cy, ok: !!hit && (hit === el || el.contains(hit)) };
    }, sel);
    // It stands still first (CONTRIBUTING › End-to-end rules): the same place twice, 80 ms apart.
    let h = await at();
    for (let i = 0; i < 40; i++) { await delay(80); const n = await at(); const still = h && n && n.ok && n.x === h.x && n.y === h.y; h = n; if (still) break; }
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
  };
  const screenWords = () => page.evaluate(() => {
    const s = document.querySelector('.cst'); if (!s) return '';
    const al = [...s.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' | ');
    return s.innerText + ' | ' + al + ' | ' + (s.getAttribute('aria-label') || '');
  });
  // real pointer input (CDP mouse events at coordinates), for the moving-around pins
  const wheel = async (x, y, dy, n = 1, gap = 30) => { for (let i = 0; i < n; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy }); await delay(gap); } };
  const settleZoom = () => until('the zoom to settle', () => { const d = window.__stage.debug(); return !d.nav.zooming && !d.flight; }, undefined, 20000);
  const drag = async (x0, y0, x1, y1) => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0 });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', clickCount: 1, buttons: 1 });
    for (let i = 1; i <= 10; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (x1 - x0) * i / 10, y: y0 + (y1 - y0) * i / 10, button: 'left', buttons: 1 }); await delay(16); }
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', clickCount: 1, buttons: 0 });
  };
  const space = () => page.evaluate(() => { const r = document.querySelector('.cst-space').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  return { until, asleep, rafIn, shot, pressAt, screenWords, wheel, settleZoom, drag, space };
}

/** F1 / F5 (fix round 4): every quoted number VISIBLE and on top — not hidden,
 *  inside the stage, and the element at its centre is the number itself (never
 *  a panel, the breadcrumb, an SVG layer or another number), and no card drawn
 *  over it. → { quoted, visible, bad: ['n:why'] } */
const numbersOnTop = (page) => page.evaluate(() => {
  const sp = document.querySelector('.cst-space').getBoundingClientRect();
  const cards = [...document.querySelectorAll('.cst-pcard, .cst-card')].filter((c) => !c.hidden && getComputedStyle(c).display !== 'none' && getComputedStyle(c).visibility !== 'hidden').map((c) => c.getBoundingClientRect());
  const bs = [...document.querySelectorAll('.cst-badge')];
  const bad = []; let visible = 0;
  for (const b of bs) {
    const cs = getComputedStyle(b);
    if (b.hidden || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) { bad.push(b.dataset.n + ':hidden'); continue; }
    const r = b.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    if (r.width < 6 || cx < sp.left || cx > sp.right || cy < sp.top || cy > sp.bottom) { bad.push(b.dataset.n + ':outside'); continue; }
    const hit = document.elementFromPoint(cx, cy);
    if (hit !== b) { const c = hit ? (typeof hit.className === 'string' ? hit.className : (hit.className && hit.className.baseVal) || hit.tagName) : 'nothing'; bad.push(b.dataset.n + ':under ' + String(c).slice(0, 30)); continue; }
    if (cards.some((c) => c.left < r.right && c.right > r.left && c.top < r.bottom && c.bottom > r.top)) { bad.push(b.dataset.n + ':under a card'); continue; }
    visible++;
  }
  return { quoted: bs.length, visible, bad };
});

const FORBIDDEN = /(^|[^A-Za-z])(constellation|flat|hubs?|dimmed)($|[^A-Za-z])/i;
/** CN-19's free area on screen: below the head band, above the legend and the inset, inside the stage. */
async function freeAreaCheck(page) {
  const r = await page.evaluate(() => {
    const sp = document.querySelector('.cst-space').getBoundingClientRect();
    const rel = (q) => ({ x0: q.left - sp.left, y0: q.top - sp.top, x1: q.right - sp.left, y1: q.bottom - sp.top });
    let top = 0; let bottom = sp.height;
    for (const e of document.querySelectorAll('.cst-head, .chp-map-head, .cst-legend:not([hidden]), .cst-inset:not([hidden])')) {
      const q = rel(e.getBoundingClientRect()); if (!q.x1 || q.y1 - q.y0 < 1) continue;
      if (q.y0 <= 24) top = Math.max(top, q.y1);   // the whole head band, its fade included
      else if (q.y1 >= sp.height - 24) bottom = Math.min(bottom, q.y0);
    }
    const free = { x0: 0, y0: top, x1: sp.width, y1: bottom };
    const inside = (q) => q.x0 >= free.x0 - 1 && q.x1 <= free.x1 + 1 && q.y0 >= free.y0 - 1 && q.y1 <= free.y1 + 1;
    const badges = [...document.querySelectorAll('.cst-badge:not([hidden])')];
    const bad = [];
    for (const b of badges) { if (b.hasAttribute('data-edge')) bad.push('edge-held ' + b.dataset.n); if (!inside(rel(b.getBoundingClientRect()))) bad.push('badge ' + b.dataset.n); }
    for (const t of document.querySelectorAll('.cst-title')) if (!inside(rel(t.getBoundingClientRect()))) bad.push('title ' + t.textContent.slice(0, 30));
    const g = window.__stage.debug().geometry;
    for (const l of (g && g.lines) || []) for (const [x, y] of [[l[0], l[1]], [l[2], l[3]]]) if (!(x >= 0 && x <= free.x1 && y >= free.y0 - 1 && y <= free.y1 + 1)) bad.push('line end ' + Math.round(x) + ',' + Math.round(y));
    const b5 = document.querySelector('.cst-badge[data-n="5"]'); 
    return { badges: badges.length, bad, free, fit: window.__stage.debug().lastFit, b5: b5 && rel(b5.getBoundingClientRect()), flight: window.__stage.debug().flight };
  });
  return [r.badges >= 8 && r.bad.length === 0, r];
}
/** D3 (fix round 1): how much of the fit box the answer's shape fills, as the
 *  stage measured it with the real projection (lastFit.bbox); one axis must
 *  reach the box (a bisection on the distance), the other is the shape's own. */
async function fitFill(page) {
  const f = await page.evaluate(() => window.__stage.debug().lastFit);
  if (!f || !f.bbox || !f.box || f.fail) return [false, { fit: f }];
  const fx = (f.bbox.x1 - f.bbox.x0) / (f.box.x1 - f.box.x0); const fy = (f.bbox.y1 - f.bbox.y0) / (f.box.y1 - f.box.y0);
  const centred = Math.abs((f.bbox.x0 + f.bbox.x1) / 2 - (f.box.x0 + f.box.x1) / 2) <= 6 && Math.abs((f.bbox.y0 + f.bbox.y1) / 2 - (f.box.y0 + f.box.y1) / 2) <= 6;
  return [Math.max(fx, fy) >= 0.9 && centred, { fill: [Math.round(fx * 100), Math.round(fy * 100)], centred, fit: f }];
}
/** CN-22: INK on screen (Rec. 709 luminance, 0–255) of the map's canvas, with
 *  every overlay hidden for the reading. `avoid` = [x, y] stage points whose
 *  30 px neighbourhood is left out of the RESTING reading (the lit answer).
 *  LM-1 (2026-12-07): the reading is SYMMETRIC — ink against the stage. On the
 *  dark stage ink is light above the space (Y, as ever: every dark pin reads
 *  the same numbers); on the light stage ink is dark below it (255 − Y), so
 *  "above the space" means "away from the stage" in both themes. */
async function canvasLight(page, { lit = [], avoid = [] } = {}) {
  const box = await page.evaluate(() => {
    document.querySelectorAll('.cst-names, .cst-titles, .cst-badges, .cst-leaders, .cst-rings, .cst-legend, .cst-inset, .cst-head, .cst-navlabels, .cst-marks, .cst-nav, .cst-pcard').forEach((e) => { e.dataset.cn22 = e.style.visibility; e.style.visibility = 'hidden'; });
    const r = document.querySelector('.cst-space').getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, light: document.documentElement.getAttribute('data-theme') === 'light' };
  });
  await delay(250);
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 1 } });
  await page.evaluate(() => document.querySelectorAll('[data-cn22]').forEach((e) => { e.style.visibility = e.dataset.cn22; delete e.dataset.cn22; }));
  const img = decodePng(Buffer.from(data, 'base64'));
  const Y0 = (x, y) => { const i = (Math.min(img.height - 1, Math.max(0, Math.round(y))) * img.width + Math.min(img.width - 1, Math.max(0, Math.round(x)))) * img.channels; return 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]; };
  const Y = box.light ? (x, y) => 255 - Y0(x, y) : Y0;
  const near = (x, y) => avoid.some(([ax, ay]) => Math.abs(ax - x) < 30 && Math.abs(ay - y) < 30);
  const rest = [];
  for (let y = 70; y < img.height - 70; y += 3) for (let x = 0; x < img.width; x += 3) if (!near(x, y)) rest.push(Y(x, y));
  rest.sort((a, b) => a - b);
  const bg = rest[Math.floor(rest.length * 0.2)];
  const mean = rest.reduce((a, b) => a + b, 0) / rest.length;
  const p99 = rest[Math.floor(rest.length * 0.99)];
  const litVals = lit.map(([x, y]) => { let m = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) m = Math.max(m, Y(x + dx, y + dy)); return m; });
  const litMean = litVals.length ? litVals.reduce((a, b) => a + b, 0) / litVals.length : null;
  return { bg: Math.round(bg * 10) / 10, mean: Math.round(mean * 10) / 10, restAbove: Math.round((mean - bg) * 100) / 100, p99: Math.round(p99), litMean: litMean === null ? null : Math.round(litMean), ratio: litMean === null ? null : Math.round(((litMean - bg) / Math.max(1, p99 - bg)) * 100) / 100 };
}
const badgeRects = (page) => page.evaluate(() => [...document.querySelectorAll('.cst-badge')].filter((b) => !b.hidden).map((b) => { const r = b.getBoundingClientRect(); return { n: +b.dataset.n, x: Math.round(r.left * 10) / 10, y: Math.round(r.top * 10) / 10, name: b.getAttribute('aria-label'), tag: b.tagName, unlinked: b.classList.contains('is-unlinked') }; }));


/** §1c — LAYERS (CN-25) and the selection's screens (CN-24): T10, T11, T13
 *  with real pointer presses; the acceptance screens s1, s2 (map half), l1,
 *  l2, l3 from the ONE world. `--only layers` runs it alone. */
async function layersRender(conn) {
  console.log('\n1c · layers (CN-25): one mask, never-hide, no upload on a toggle; the selection\'s screens');
  const lp = await openStagePage(conn, { query: '?mode=full' });
  const H = helpers(lp);
  await H.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
  await H.asleep();
  await lp.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read, { titleOnly: A.titleOnly || [] }); for (const c of A.cited) s.cite(c.n, c.ref); s.settle({ cited: A.cited }); }, ANSWER);
  await H.until('the reframe', () => !window.__stage.debug().flight, undefined, 15000);
  await H.asleep();
  const badgeDom = () => lp.evaluate(() => { const bs = [...document.querySelectorAll('.cst-badge')]; bs.forEach((b, i) => { if (!b.__id) b.__id = 'b' + i + '-' + Math.random(); }); return { ids: bs.map((b) => b.__id).join('|'), html: bs.map((b) => b.outerHTML.replace(/ style="[^"]*"/, '').replace(/ hidden=""/, '')).join('') }; });
  // the numbers' places with no panel open (a panel is an obstacle the numbers keep clear of)
  const researchRects = await badgeRects(lp);
  // the Layers panel: a REAL press on the tool bar's button
  await H.pressAt('.cst-tools [data-cst-act="layers"]');
  await H.until('the panel', () => !document.querySelector('.cst-layers').hidden, undefined, 4000);
  await H.asleep();
  const before = await badgeDom();
  const panel = await lp.evaluate(() => document.querySelector('.cst-layers').innerText.replace(/\s+/g, ' '));
  step('the Layers panel opens from the tool bar: the views, "Always shown", the layers by name, "remembered" (l1; Amendment 7: no locked switch, no per-row line)', /Research/.test(panel) && /Everything/.test(panel) && /Always shown/.test(panel) && /Titles/.test(panel) && /Read, not quoted/.test(panel) && /Nothing links here/.test(panel) && /Added recently/.test(panel) && /remembered/i.test(panel), panel.slice(0, 300));
  step('the panel is a labelled dialog and focus moved into it', await lp.evaluate(() => { const p = document.querySelector('.cst-layers'); return p.getAttribute('role') === 'dialog' && p.contains(document.activeElement) && !!document.getElementById(p.getAttribute('aria-labelledby')); }));
  await H.shot('cn25-l1-layers-panel');
  const research = { mask: (await lp.evaluate(() => window.__stage.debug().nav.mask)), rects: await badgeRects(lp) };
  // T13: count the GL uploads around each toggle (real presses on the switches)
  const up = () => lp.evaluate(() => window.__gl.sub + window.__gl.data);
  const toggles = [];
  for (const k of ['types', 'mostLinked', 'earlier', 'read', 'titles', 'domains']) {
    const a = await up();
    await H.pressAt('.cst-layers [data-cst-layer="' + k + '"]');
    await H.asleep();
    const b = await up();
    const d1 = await lp.evaluate(() => window.__stage.debug().nav);
    toggles.push({ k, uploads: b - a, mask: d1.mask });
    await H.pressAt('.cst-layers [data-cst-layer="' + k + '"]');
    await H.asleep();
  }
  step('★ T13: a layer toggle changes ONE uniform — 0 buffer uploads for each of ' + toggles.length + ' real presses', toggles.every((t) => t.uploads === 0), toggles);
  // the Everything view (a real press), the facts read once, lazily
  const f0 = await lp.evaluate(() => window.__stage.debug().nav.facts);
  await H.pressAt('.cst-layers [data-kit-seg="everything"]');
  await H.until('the facts', () => window.__stage.debug().nav.facts !== 'loading' && window.__stage.debug().nav.facts !== 'idle', undefined, 15000);
  await H.asleep();
  const ev = await lp.evaluate(() => ({ d: window.__stage.debug().nav, view: document.querySelector('.cst-tools').innerText }));
  step('the facts are read only when a layer needs them (' + f0 + ' → ' + ev.d.facts + ')', f0 === 'idle' && ev.d.facts === 'ready', { f0, f: ev.d.facts });
  if (!FIXTURE) {
    // integration: the marks come from package D's REAL facts route (no stand-in, nothing intercepted)
    const fr = await fetch(origin + '/api/constellation/' + encodeURIComponent(ANSWER.domain) + '/facts');
    const fj = fr.status === 200 ? await fr.json() : null;
    step('the facts are the real route\'s answer (200, created dates and Health\'s orphans from the files)', !!fj && fj.domain === ANSWER.domain && typeof fj.key === 'string' && fj.key !== 'stand-in' && Object.keys(fj.created || {}).length > 0 && Array.isArray(fj.orphans) && fj.orphans.length > 0, fj && { key: fj.key, created: Object.keys(fj.created).length, orphans: fj.orphans.length });
  }
  const after = await badgeDom();
  await H.pressAt('.cst-tools [data-cst-act="layers"]'); await H.asleep();   // closed: the same conditions as the Research reading
  const everything = { rects: await badgeRects(lp) };
  research.rects = researchRects;
  await H.pressAt('.cst-tools [data-cst-act="layers"]'); await H.asleep();
  if (before.html !== after.html) console.log('    T10 diff: ' + JSON.stringify([before.html, after.html]).slice(0, 900));
  step('★ T10: the badges are the SAME elements, byte-identical, after every toggle and the Everything view (a layer never re-renders a number)', before.ids === after.ids && before.html === after.html && before.ids.split('|').length === ANSWER.cited.length, { n: before.ids.split('|').length, ids: before.ids === after.ids, html: before.html === after.html, b: before.ids.slice(0, 80), a: after.ids.slice(0, 80) });
  step('★ l2: Research and Everything show the same numbers in the same places (±1 px)', research.rects.length === ANSWER.cited.length && everything.rects.length === research.rects.length && research.rects.every((r, i) => Math.abs(r.x - everything.rects[i].x) <= 1 && Math.abs(r.y - everything.rects[i].y) <= 1 && r.name === everything.rects[i].name), { n: [research.rects.length, everything.rects.length], diff: research.rects.map((r, i) => [r, everything.rects[i]]).filter(([r, e]) => !e || Math.abs(r.x - e.x) > 1 || Math.abs(r.y - e.y) > 1) });
  const q = await lp.evaluate(() => { const L = window.__stage.pageList(); const d = window.__stage.debug().nav; return [...document.querySelectorAll('.cst-badge')].map((b) => L.findIndex((r) => r.path === b._ref.path && r.domain === b._ref.domain)).every((g) => Math.floor(d.flags(g) / 1) % 2 === 1); });
  step('★ T10: every quoted page carries the quoted bit, in the mask of both views', q && Math.floor(research.mask) % 2 === 1 && Math.floor(ev.d.mask) % 2 === 1, { research: research.mask, everything: ev.d.mask });
  // T11: never-hide — every DRAWN mark has its legend line, in both views
  const legendCheck = () => lp.evaluate(async () => { const Ly = await import('/next/shared/constellation/layers.js'); const d = window.__stage.debug().nav.drawn; const have = new Set([...document.querySelectorAll('.cst-legend .cst-lg-item')].map((e) => e.dataset.key)); const missing = Object.keys(d).filter((k) => d[k] && !have.has(k)); const lf = Ly.legendFaults(d, [...have].map((key) => ({ key }))); return { drawn: Object.keys(d).filter((k) => d[k]), missing, lf, hidden: document.querySelector('.cst-legend').hidden }; });
  const lgE = await legendCheck();
  step('★ T11 (Everything): every drawn mark has its legend line (' + lgE.drawn.join(', ') + ')', lgE.missing.length === 0 && lgE.lf.length === 0 && !lgE.hidden && lgE.drawn.includes('types') && lgE.drawn.includes('mostLinked'), lgE);
  await H.shot('cn25-l2-everything');
  await H.pressAt('.cst-layers [data-kit-seg="research"]');
  await H.asleep();
  const lgR = await legendCheck();
  step('★ T11 (Research): the quoted pages, the via pages and the read pages keep their lines; no layer line without its mark', lgR.missing.length === 0 && lgR.lf.length === 0 && lgR.drawn.includes('quoted') && lgR.drawn.includes('via') && !lgR.drawn.includes('types'), lgR);
  const r8 = await badgeRects(lp);
  step('★ never-hide: in the Research view all ' + ANSWER.cited.length + ' numbers are there', r8.length === ANSWER.cited.length, r8.length);
  await H.pressAt('.cst-tools [data-cst-act="layers"]'); // close
  await H.shot('cn25-l2-research');
  // T13: a selection change uploads ONE attribute
  const u0 = await up();
  await lp.evaluate(() => { const s = window.__stage; s.setSelection(s.pageList().slice(0, 30), { origin: 'map-helper' }); });
  await H.asleep();
  const u1 = await up();
  step('★ T13: a selection change uploads ONE attribute (' + (u1 - u0) + ')', u1 - u0 === 1, u1 - u0);
  await lp.evaluate(() => window.__stage.clearSelection());
  await H.asleep();

  // s1 · the lasso mid-drag (Select pressed, the live line) and s2 · its outcome (rings, the card, helpers)
  await H.pressAt('[data-kit-seg="select"]');
  const bx = await lp.evaluate(() => { const rs = [...document.querySelectorAll('.cst-badge:not([hidden])')].map((b) => b.getBoundingClientRect()); return { x0: Math.min(...rs.map((r) => r.left)) - 50, x1: Math.max(...rs.map((r) => r.right)) + 50, y0: Math.min(...rs.map((r) => r.top)) - 40, y1: Math.max(...rs.map((r) => r.bottom)) + 40 }; });
  const ring = []; for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2; ring.push([(bx.x0 + bx.x1) / 2 + Math.cos(a) * (bx.x1 - bx.x0) / 2, (bx.y0 + bx.y1) / 2 + Math.sin(a) * (bx.y1 - bx.y0) / 2]); }
  await lp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: ring[0][0], y: ring[0][1] });
  await lp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: ring[0][0], y: ring[0][1], button: 'left', clickCount: 1, buttons: 1 });
  for (let i = 1; i < ring.length - 3; i++) { await lp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: ring[i][0], y: ring[i][1], button: 'left', buttons: 1 }); await delay(14); }
  const live = await lp.evaluate(() => document.querySelector('.cst-lasso-label').innerText.replace(/\s+/g, ' '));
  step('s1: the live line while the lasso is drawn ("' + live + '")', /\d+ pages? · all in Fermentation/.test(live) && /let go to select/.test(live), live);
  await H.shot('cn24-s1-lasso');
  for (let i = ring.length - 3; i < ring.length; i++) { await lp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: ring[i][0], y: ring[i][1], button: 'left', buttons: 1 }); await delay(14); }
  await lp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: ring[ring.length - 1][0], y: ring[ring.length - 1][1], button: 'left', clickCount: 1, buttons: 0 });
  await H.asleep();
  const s2 = await lp.evaluate(() => ({ n: window.__stage.getSelection().count, card: document.querySelector('.cst-selbox').innerText.replace(/\s+/g, ' '), tools: document.querySelector('.cst-tools').innerText.replace(/\s+/g, ' ') }));
  step('s2: the pages ring white, the card says "N selected · in Fermentation" with its helpers and Clear; the tool bar does not say it again', s2.n >= 8 && new RegExp(s2.n + ' selected').test(s2.card) && /in Fermentation/.test(s2.card) && /Pages they link to/.test(s2.card) && /Clear/.test(s2.card) && !/selected/.test(s2.tools), s2);
  await H.shot('cn24-s2-selection-map');
  // the free card Ask (owner Q1): a real press on a page, then on "Ask about this page ›"
  await lp.evaluate(() => window.__stage.clearSelection());
  await lp.evaluate(() => window.__stage.setTool('move'));
  await lp.evaluate((A) => window.__stage.select(A.cited[2].ref), ANSWER);
  await H.asleep();
  await H.pressAt('.cst-selcard [data-cst-act="sel-ask"]');
  const ask = await lp.evaluate(() => ({ ev: window.__events.filter((e) => e[0] === 'ask'), sel: window.__stage.getSelection(), label: document.querySelector('.cst-selcard [data-cst-act="sel-ask"]').innerText, paid: !!document.querySelector('.cst-selcard .kit-btn-paid') }));
  step('★ the card\'s "Ask about this page ›" is FREE: no price on it, the selection becomes that one page, the host is handed the page (nothing sent)', !ask.paid && !/\$/.test(ask.label) && ask.sel.count === 1 && ask.sel.refs[0].path === ANSWER.cited[2].ref.path && ask.ev.length === 1, ask);
  await lp.evaluate(() => { window.__stage.select(null); window.__stage.clearSelection(); });

  // l3 · the whole brain with Added recently on: counts under each domain's name
  await lp.evaluate(() => { window.__stage.showBrain(); window.__stage.setLayers({ on: { titles: true, links: 'answer', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'week' } }); });
  await H.until('the flight to end', () => !window.__stage.debug().flight, undefined, 15000);
  await H.asleep();
  const l3 = await lp.evaluate(() => ({ names: [...document.querySelectorAll('.cst-name')].map((e) => e.innerText.replace(/\s+/g, ' ')), head: document.querySelector('.cst-headline').innerText, counts: window.__stage.layerCounts({ all: true }), legend: document.querySelector('.cst-legend').innerText, btn: document.querySelector('.cst-tools [data-cst-act="layers"]').innerText }));
  const sumNames = l3.names.reduce((a, t) => { const m = /✓ ([\d,]+) added this week/.exec(t); return a + (m ? Number(m[1].replace(/,/g, '')) : 0); }, 0);
  step('★ l3: at the whole brain every domain\'s name says its pages and "✓ N added this week"; they add up to the head line\'s figure (' + sumNames + ')', l3.names.length >= 6 && l3.names.every((t) => /pages · (✓ \d+ added this week|none added this week)/.test(t)) && new RegExp(sumNames + ' added this week').test(l3.head) && sumNames === l3.counts.recentWeek, l3);
  step('l3: the legend says the mark and where the counts are; the button names the state, "Layers · Custom" (MAP-14: no count)', /\badded this week/.test(l3.legend) && !/created date|✓ added/.test(l3.legend) && /counts under each domain name/.test(l3.legend) && /Layers · Custom/.test(l3.btn) && !/\d+ on/.test(l3.btn), { legend: l3.legend, btn: l3.btn });
  await H.pressAt('.cst-tools [data-cst-act="layers"]');
  await H.asleep();
  // Fix round B (B8): every domain name sits ON a plate, above the rings and the
  // zoom's titles — its words read over the brightest thing that can be under them
  const plates = await lp.evaluate(() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
    const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3]));
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const ratio = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const names = document.querySelector('.cst-names'); const later = (sel) => { const e = document.querySelector(sel); return !!e && !!(names.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_PRECEDING); };
    // the worst underlay: a bright link or glow (the ink ramp's lightest)
    const bright = rgba(getComputedStyle(document.querySelector('.cst')).getPropertyValue('--cst-ink').trim() || '#fff'); bright[3] = 1;
    return { above: later('.cst-rings') && later('.cst-titles') && later('.cst-navlabels'), names: [...document.querySelectorAll('.cst-name')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => {
      // the element's opacity applies to the plate and its words together, over the underlay
      const cs = getComputedStyle(e); const op = Number(cs.opacity); const bg = rgba(cs.backgroundColor); const tx = rgba(cs.color);
      const P = over(bg, bright); const T = over(tx, P);
      const seenP = over([...P, op], bright); const seenT = over([...T, op], bright);
      return { t: e.innerText.split('\n')[0], ratio: Math.round(ratio(seenT, seenP) * 100) / 100, plateA: bg[3] };
    }) };
  });
  step('★ B8 (k-m6, l2, l3): every domain name is drawn ABOVE the rings and titles, on a plate, its words ≥ 4.5:1 over the brightest link or glow under it',
    plates.above && plates.names.length >= 3 && plates.names.every((n) => n.plateA > 0.5 && n.ratio >= 4.5), JSON.stringify(plates));
  await H.shot('cn25-l3-added-recently');
  await lp.close();
}

/** §1e — MAP LAYERS (Amendment 7, MAP-1…16): page types FADE, never hide.
 *  The ONE world's answer; "Only" (a real press on the panel's [data-cst-only]
 *  when the panel draws it, else the same applyLayers through setLayers);
 *  never-hide (quoted, numbered, via, focused, selected stay full strength —
 *  measured on the canvas); faint is INERT (no hover at a faint page's own
 *  coordinates, a lasso over faint pages selects 0, no title so the arrow keys
 *  skip it, a chip's N = the selection it makes); 0 buffer uploads on a type
 *  toggle and on Only; ≤ 1 flags upload per focus change; 0 frames idle after;
 *  the legend's quoted entry says "always shown" in every state and on a
 *  narrow stage; the domain label. `--only faint` runs it alone. */
async function faintRender(conn) {
  console.log('\n1e · map layers (Amendment 7): page types fade, never hide; faint is inert; one uniform');
  const lp = await openStagePage(conn, { query: '?mode=full' });
  const H = helpers(lp);
  await H.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
  await H.asleep();
  await lp.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read, { titleOnly: A.titleOnly || [] }); for (const c of A.cited) s.cite(c.n, c.ref); s.settle({ cited: A.cited }); }, ANSWER);
  await H.until('the reframe', () => !window.__stage.debug().flight, undefined, 15000);
  await H.asleep();
  const RESEARCH = { titles: true, links: 'answer', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off' };
  // the kinds of the quoted pages; the kind kept bright is the one FEWEST quoted pages have (most quoted pages pinned)
  const kinds = await lp.evaluate((A) => { const L = window.__stage.pageList(); const k = {}; for (const c of A.cited) { const r = L.find((x) => x.domain === c.ref.domain && x.path === c.ref.path); if (r) k[r.kind] = (k[r.kind] || 0) + 1; } return k; }, ANSWER);
  const KEEP = ['summary', 'concept', 'entity'].sort((a, b) => (kinds[a] || 0) - (kinds[b] || 0))[0];
  const onlyOn = { ...RESEARCH, summaries: KEEP === 'summary', entities: KEEP === 'entity', concepts: KEEP === 'concept', others: false };
  console.log('    quoted pages by kind ' + JSON.stringify(kinds) + ' · "Only" keeps ' + KEEP + ' bright');
  // the state of the map, read in the page
  const probe = () => lp.evaluate((A) => {
    const s = window.__stage; const d = s.debug(); const L = s.pageList(); const sp = document.querySelector('.cst-space').getBoundingClientRect();
    const gOf = (r) => L.findIndex((x) => x.domain === r.domain && x.path === r.path);
    const quoted = A.cited.map((c) => gOf(c.ref)).filter((g) => g >= 0);
    const via = (d.geometry && d.geometry.items ? d.geometry.items : []).filter((it) => !it.badge && /^v\d+$/.test(it.id)).map((it) => +it.id.slice(1));
    return { quoted, via, faintQuoted: quoted.filter((g) => d.nav.faint(g)), faintVia: via.filter((g) => d.nav.faint(g)), faintCount: d.nav.faintCount, mask: d.nav.mask, labels: d.nav.labels.map((l) => l.g), faintLabels: d.nav.labels.filter((l) => d.nav.faint(l.g)).map((l) => l.g),
      badges: [...document.querySelectorAll('.cst-badge:not([hidden])')].length, btn: (document.querySelector('.cst-tools [data-cst-act="layers"]') || {}).innerText || '', head: document.querySelector('.cst-headline').innerText,
      legendQuoted: ((document.querySelector('.cst-legend .cst-lg-item[data-key="quoted"] .cst-lg-t') || {}).textContent) || '', line2: [...document.querySelectorAll('.cst-legend .cst-lg-line2 .cst-lg-item')].map((e) => e.dataset.key), w: sp.width };
  }, ANSWER);
  const up = () => lp.evaluate(() => window.__gl.sub + window.__gl.data);
  const panelHas = (sel) => lp.evaluate((x) => { const p = document.querySelector('.cst-layers'); return !!(p && !p.hidden && p.querySelector(x)); }, sel);
  const openPanel = async (on) => { const open = await lp.evaluate(() => !document.querySelector('.cst-layers').hidden); if (open !== on) { await H.pressAt('.cst-tools [data-cst-act="layers"]'); await H.asleep(); } };
  // ── the canvas, before: the quoted pages and the pages that will fade
  const pick = await lp.evaluate((keep) => {
    const s = window.__stage; const d = s.debug(); const L = s.pageList(); const sp = document.querySelector('.cst-space').getBoundingClientRect();
    const pts = L.map((r, g) => ({ g, kind: r.kind, p: d.nav.screen(r) })).filter((x) => x.p && x.p[0] > 30 && x.p[1] > 120 && x.p[0] < sp.width - 30 && x.p[1] < sp.height - 120);
    const busy = (d.geometry.items || []).map((it) => [it.x, it.y]);
    const lone = (x) => !busy.some(([a, b]) => Math.hypot(a - x.p[0], b - x.p[1]) < 34) && !pts.some((y) => y !== x && Math.hypot(y.p[0] - x.p[0], y.p[1] - x.p[1]) < 16);
    return { fade: pts.filter((x) => x.kind !== keep && lone(x)).slice(0, 40).map((x) => ({ g: x.g, p: x.p })) };
  }, KEEP);
  const qPts = async () => lp.evaluate((A) => { const s = window.__stage; const d = s.debug(); return A.cited.map((c) => d.nav.screen(c.ref)).filter(Boolean); }, ANSWER);
  // the via pages of a kind that will fade (lit by the answer's shape only: answerLit pins them in the shader)
  const viaPts = async () => lp.evaluate((keep) => { const s = window.__stage; const d = s.debug(); const L = s.pageList(); return (d.geometry.items || []).filter((it) => !it.badge && /^v\d+$/.test(it.id)).map((it) => +it.id.slice(1)).filter((g) => L[g].kind !== keep).map((g) => d.nav.screen(L[g])).filter(Boolean); }, KEEP);
  const vp0 = await viaPts();
  const before = { fade: await canvasLight(lp, { lit: pick.fade.map((x) => x.p) }), quoted: await canvasLight(lp, { lit: await qPts() }), via: vp0.length ? await canvasLight(lp, { lit: vp0 }) : null };
  const r0 = await probe();
  step('PRECONDITION: Research has nothing faint, every quoted number drawn (' + r0.badges + ')', r0.faintCount === 0 && r0.badges === ANSWER.cited.length && pick.fade.length >= 10, { faint: r0.faintCount, badges: r0.badges, fade: pick.fade.length });
  // ── "Only": a real press when the panel draws it; T13 0 uploads
  await openPanel(true);
  const onlySel = '.cst-layers [data-cst-only="' + KEEP + '"]';
  const pressed = await panelHas('[data-cst-only="' + KEEP + '"]');
  let u0 = await up();
  if (pressed) await H.pressAt(onlySel); else await lp.evaluate((on) => window.__stage.setLayers({ on }), onlyOn);
  await H.asleep();
  const onlyUploads = (await up()) - u0;
  await openPanel(false);
  const idle = await H.rafIn(5000);
  const r1 = await probe();
  const sw = await lp.evaluate(async (on) => { const Ly = await import('/next/shared/constellation/layers.js'); return Ly.stateWords(on, { hasOthers: window.__stage.hasOtherPages }); }, onlyOn);
  step('"Only" ' + KEEP + (pressed ? ' (a real press on the panel\'s Only)' : ' (setLayers: this panel draws no Only yet — package K)') + ' fades the other types (' + r1.faintCount + ' pages faint)', r1.faintCount > 0 && r1.mask !== r0.mask, { faint: r1.faintCount });
  step('★ T13: "Only" changes ONE uniform — 0 buffer uploads (' + onlyUploads + ')', onlyUploads === 0, onlyUploads);
  step('★ T5: 0 frames in 5 s once the change settled (' + idle + ')', idle === 0, idle);
  step('★ never-hide: every quoted (numbered) page stays full strength — none faint, all ' + ANSWER.cited.length + ' numbers drawn', r1.faintQuoted.length === 0 && r1.badges === ANSWER.cited.length, r1);
  step('★ never-hide: the via pages (the answer\'s lit shape) stay full strength (' + r1.via.length + ')', r1.faintVia.length === 0, r1);
  const after = { fade: await canvasLight(lp, { lit: pick.fade.map((x) => x.p) }), quoted: await canvasLight(lp, { lit: await qPts() }), via: vp0.length ? await canvasLight(lp, { lit: await viaPts() }) : null };
  measured.faint = { before, after };
  console.log('    canvas: the fading pages ' + before.fade.litMean + ' → ' + after.fade.litMean + ' (space ' + after.fade.bg + '); the quoted pages ' + before.quoted.litMean + ' → ' + after.quoted.litMean);
  step('★ the shader fades them: the faint pages\' light above the space drops below half (' + (before.fade.litMean - before.fade.bg).toFixed(0) + ' → ' + (after.fade.litMean - after.fade.bg).toFixed(0) + ')', (after.fade.litMean - after.fade.bg) <= 0.5 * (before.fade.litMean - before.fade.bg), { before: before.fade, after: after.fade });
  step('★ the shader keeps the quoted pages full strength (≥ 85 % of their light)', (after.quoted.litMean - after.quoted.bg) >= 0.85 * (before.quoted.litMean - before.quoted.bg), { before: before.quoted, after: after.quoted });
  if (before.via) step('★ the shader keeps the via pages of a faint kind full strength (answerLit: ' + vp0.length + ' pages, ' + before.via.litMean + ' → ' + after.via.litMean + ')', (after.via.litMean - after.via.bg) >= 0.85 * (before.via.litMean - before.via.bg), { before: before.via, after: after.via });
  else console.log('    (no via page of a fading kind in this answer: the shader\'s answerLit is checked through the quoted and via flags only)');
  step('MAP-5: the Layers button, the head and the legend say "' + sw.label + '"', r1.btn.includes(sw.button) && r1.head.includes(sw.head) && r1.line2.includes('faint'), { btn: r1.btn, head: r1.head, line2: r1.line2 });
  step('★ the legend\'s quoted entry says "always shown" (' + r1.legendQuoted + ')', /always shown/.test(r1.legendQuoted), r1.legendQuoted);
  // each type toggle (a real press when the panel draws the switch): 0 uploads
  const tog = [];
  await openPanel(true);
  for (const k of ['summaries', 'entities', 'concepts']) {
    const has = await panelHas('[data-cst-layer="' + k + '"]');
    const a = await up();
    if (has) await H.pressAt('.cst-layers [data-cst-layer="' + k + '"]'); else await lp.evaluate((key) => { const s = window.__stage; s.setLayers({ on: { ...s.layers.on, [key]: !s.layers.on[key] } }); }, k);
    await H.asleep();
    tog.push({ k, press: has, uploads: (await up()) - a });
    if (has) await H.pressAt('.cst-layers [data-cst-layer="' + k + '"]'); else await lp.evaluate((key) => { const s = window.__stage; s.setLayers({ on: { ...s.layers.on, [key]: !s.layers.on[key] } }); }, k);
    await H.asleep();
  }
  await openPanel(false);
  step('★ T13: each page-type toggle changes ONE uniform — 0 buffer uploads', tog.every((t) => t.uploads === 0), tog);
  // every type off: still every quoted number, still "always shown"
  await lp.evaluate((on) => window.__stage.setLayers({ on }), { ...RESEARCH, summaries: false, entities: false, concepts: false, others: false });
  await H.asleep();
  const r2 = await probe();
  step('★ every type off (allowed): the quoted and via pages stay, the legend says "always shown", the button "' + r2.btn + '"', r2.faintQuoted.length === 0 && r2.faintVia.length === 0 && r2.badges === ANSWER.cited.length && /always shown/.test(r2.legendQuoted) && /Custom/.test(r2.btn), r2);
  // the legend in every state, and on a narrow stage
  const states = [['Research', RESEARCH], ['Everything', { titles: true, links: 'all', read: true, earlier: true, domains: true, types: true, mostLinked: true, orphans: true, recent: 'week' }],
    ...['summary', 'entity', 'concept'].map((k) => ['only ' + k, { ...RESEARCH, summaries: k === 'summary', entities: k === 'entity', concepts: k === 'concept', others: false }]), ['Custom', { ...RESEARCH, orphans: true }]];
  const lg = [];
  for (const [name, on] of states) { await lp.evaluate((o) => window.__stage.setLayers({ on: o }), on); await H.asleep(); const r = await probe(); lg.push({ name, q: r.legendQuoted, btn: r.btn }); }
  await lp.evaluate(() => { document.getElementById('host').style.width = '700px'; });
  await H.until('the narrow stage', () => document.querySelector('.cst').classList.contains('is-narrow'), undefined, 4000);
  await H.asleep();
  lg.push({ name: 'narrow stage', q: (await probe()).legendQuoted });
  await lp.evaluate(() => { document.getElementById('host').style.width = ''; });
  await H.until('the wide stage', () => !document.querySelector('.cst').classList.contains('is-narrow'), undefined, 4000);
  await H.asleep();
  step('★ the legend\'s quoted entry says "always shown" in EVERY state and on a narrow stage (' + lg.length + ')', lg.every((x) => /always shown/.test(x.q)), lg);
  // ── faint is INERT
  await lp.evaluate((on) => window.__stage.setLayers({ on }), onlyOn);
  await H.asleep();
  const sp = await H.space();
  // where the faint pages stand NOW (the narrow stage may have been fitted anew meanwhile), those with no bright page or title at the pointer
  const fadeNow = await lp.evaluate((fs) => { const n = window.__stage.debug().nav; const at = window.__stage.pageList().map((r, g) => ({ g, p: n.screen(r) })).filter((x) => x.p);
    const bright = at.filter((x) => !n.faint(x.g));
    return fs.filter((x) => n.faint(x.g)).map((x) => at.find((y) => y.g === x.g)).filter((x) => x && !bright.some((b) => Math.hypot(b.p[0] - x.p[0], b.p[1] - x.p[1]) < 16) && !n.labels.some((l) => x.p[0] >= l.box[0] && x.p[0] <= l.box[0] + l.box[2] && x.p[1] >= l.box[1] && x.p[1] <= l.box[1] + l.box[3])); }, pick.fade);
  // hover: a real pointer at a faint page's own coordinates — no hover, no card; the same point with the type on hovers it
  const hov = [];
  for (const f of fadeNow.slice(0, 6)) {
    await lp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sp.x + 5, y: sp.y + sp.h - 5 });
    await delay(80);
    await lp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sp.x + f.p[0], y: sp.y + f.p[1] });
    await delay(250);
    hov.push(await lp.evaluate((g) => ({ g, hover: window.__stage.debug().nav.hover, card: !document.querySelector('.cst-hovcard').hidden }), f.g));
  }
  step('★ faint is inert: a real pointer on ' + hov.length + ' faint pages hovers none and shows no card', hov.length >= 3 && hov.every((h) => h.hover == null && !h.card), hov);
  await lp.evaluate(() => window.__stage.setLayers({ on: { ...window.__stage.layers.on, summaries: true, entities: true, concepts: true, others: true } }));
  await H.asleep();
  const hov2 = [];
  for (const f of fadeNow.slice(0, 6)) {
    await lp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sp.x + 5, y: sp.y + sp.h - 5 });
    await delay(80);
    await lp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sp.x + f.p[0], y: sp.y + f.p[1] });
    await delay(250);
    hov2.push(await lp.evaluate(() => window.__stage.debug().nav.hover));
  }
  await lp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sp.x + 5, y: sp.y + sp.h - 5 });
  step('the dumb cross-check: the same pointer with every type on hovers those pages (' + hov2.filter((h, i) => h === fadeNow[i].g).length + '/' + hov2.length + ')', hov2.filter((h, i) => h === fadeNow[i].g).length >= Math.min(3, hov2.length), hov2);
  // close up (the titles of semantic zoom on): fly to a bright page, then let go of it
  await lp.evaluate((keep) => { const s = window.__stage; s.showBrain(); const L = s.pageList(); const r = L.find((x) => x.kind === keep && x.domain === 'early-computing') || L.find((x) => x.kind === keep); s.flyTo(r); }, KEEP);
  await H.until('the flight', () => !window.__stage.debug().flight, undefined, 15000);
  await lp.evaluate(() => window.__stage.select(null));
  await H.asleep();
  // with every type on: titled pages of the kinds that will fade, alone on screen (their dot is above the dust: the lasso reads it)
  await lp.evaluate(() => { const s = window.__stage; s.setLayers({ on: { ...s.layers.on, summaries: true, entities: true, concepts: true, others: true } }); });
  await H.asleep();
  const boxes = await lp.evaluate((keep) => {
    const s = window.__stage; const d = s.debug().nav; const L = s.pageList(); const sp = document.querySelector('.cst-space').getBoundingClientRect();
    const pts = L.map((r, g) => ({ g, kind: r.kind, p: d.screen(r) })).filter((x) => x.p);
    return d.labels.map((l) => pts.find((x) => x.g === l.g)).filter((x) => x && x.kind !== keep && x.p[0] > 40 && x.p[1] > 140 && x.p[0] < sp.width - 40 && x.p[1] < sp.height - 120)
      .filter((x) => !pts.some((y) => y.g !== x.g && Math.abs(y.p[0] - x.p[0]) < 13 && Math.abs(y.p[1] - x.p[1]) < 13)).slice(0, 8).map((x) => ({ g: x.g, p: x.p }));
  }, KEEP);
  await H.pressAt('[data-kit-seg="select"]');
  const lassoBox = async (f) => { const x0 = sp.x + f.p[0] - 9; const y0 = sp.y + f.p[1] - 9; await H.drag(x0, y0, x0 + 18, y0 + 18); await H.asleep(); const n = await lp.evaluate(() => window.__stage.getSelection().count); await lp.evaluate(() => window.__stage.clearSelection()); await H.asleep(); return n; };
  const lassoOn = []; for (const f of boxes) lassoOn.push({ g: f.g, n: await lassoBox(f) });
  const usable = boxes.filter((f, i) => lassoOn[i].n > 0);
  await lp.evaluate((on) => window.__stage.setLayers({ on: { ...window.__stage.layers.on, summaries: on.summaries, entities: on.entities, concepts: on.concepts, others: on.others } }), onlyOn);
  await H.asleep();
  const lassoOff = []; for (const f of usable) lassoOff.push({ g: f.g, faint: await lp.evaluate((g) => window.__stage.debug().nav.faint(g), f.g), n: await lassoBox(f) });
  step('★ faint is inert: a lasso over faint pages selects 0 (' + lassoOff.length + ' boxes that select ' + lassoOn.filter((x) => x.n > 0).map((x) => x.n).join('/') + ' with every type on)', usable.length >= 2 && lassoOff.every((x) => x.n === 0 && x.faint), { on: lassoOn, off: lassoOff });
  await H.pressAt('[data-kit-seg="move"]');
  await H.asleep();
  // the titles and the arrow keys: no faint page carries a title, the arrow keys never land on one
  const r3 = await probe();
  await lp.evaluate(() => document.querySelector('.cst-space').focus());
  const walk = [];
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) {
    const code = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[key];
    for (const t of ['keyDown', 'keyUp']) await lp.send('Input.dispatchKeyEvent', { type: t, key, code: key, windowsVirtualKeyCode: code });
    await delay(150);
    walk.push(await lp.evaluate(() => { const d = window.__stage.debug().nav; return { sel: d.sel, faint: d.sel != null && d.faint(d.sel) }; }));
  }
  step('★ faint is inert: no title on a faint page (' + r3.labels.length + ' titles, ' + r3.faintLabels.length + ' faint)', r3.labels.length > 0 && r3.faintLabels.length === 0, { labels: r3.labels.length, faint: r3.faintLabels });
  step('★ the arrow keys (real keys) never land on a faint page (' + walk.filter((w) => w.sel != null).length + ' steps)', walk.some((w) => w.sel != null) && walk.every((w) => !w.faint), walk);
  // focus: ≤ 1 flags upload per focus change; a focused page is pinned
  await lp.evaluate(() => window.__stage.select(null));
  const fcs = await lp.evaluate((fs) => {
    const s = window.__stage; const L = s.pageList(); const out = [];
    const f0 = fs.find((x) => s.debug().nav.faint(x.g));
    for (const g of [f0 ? f0.g : 0, fs[fs.length - 1].g]) {
      const u = s.debug().nav.flagsUploads; s.select(L[g]); const d = s.debug().nav;
      out.push({ g, uploads: d.flagsUploads - u, faintWhileFocused: d.faint(g) });
    }
    const u = s.debug().nav.flagsUploads; s.select(null); out.push({ clear: true, uploads: s.debug().nav.flagsUploads - u, faintAfter: f0 ? s.debug().nav.faint(f0.g) : null });
    return out;
  }, fadeNow);
  step('★ a focus change uploads the flags at most once, and the focused page is full strength (pinned) while its card is open', fcs.every((x) => x.uploads <= 1) && fcs.slice(0, 2).every((x) => x.faintWhileFocused === false) && fcs[2].faintAfter === true, fcs);
  // "Add pages…" by name may select a faint page: it is then pinned
  const add = await lp.evaluate((g) => { const s = window.__stage; const r = s.pageList()[g]; s.setSelection([r], { origin: 'map-search', add: true }); const f = s.debug().nav.faint(g); s.clearSelection(); return { f, after: s.debug().nav.faint(g) }; }, fadeNow[0].g);
  step('"Add pages…" by name selects a faint page; it is then pinned (full strength) — and faint again once unselected', add.f === false && add.after === true, add);
  // a chip's N = the selection it makes (scope: the breadcrumb's; faint pages left out)
  await lp.evaluate((on) => window.__stage.setLayers({ on: { ...on, mostLinked: true } }), onlyOn);
  await H.asleep();
  await openPanel(true);
  let chip = null;
  for (const key of ['read', 'mostLinked', 'orphans']) { if (await panelHas('[data-cst-act="layer-select"][data-cst-layer-sel="' + key + '"]')) { chip = key; break; } }
  if (chip) {
    const n = await lp.evaluate((k) => window.__stage.layerCounts()[k], chip);
    const nAll = await lp.evaluate((k) => { const s = window.__stage; const was = s.layers; s.setLayers({ on: { ...was.on, summaries: true, entities: true, concepts: true, others: true } }); const c = s.layerCounts()[k]; s.setLayers(was); return c; }, chip);
    await H.asleep();
    await H.pressAt('.cst-layers [data-cst-act="layer-select"][data-cst-layer-sel="' + chip + '"]');
    await H.asleep();
    const got = await lp.evaluate(() => { const s = window.__stage; const sel = s.getSelection(); const L = s.pageList(); return { count: sel.count }; });
    step('★ the "' + chip + '" chip selects exactly its count (' + n + ' of ' + nAll + ' with every type on: faint pages are not counted)', got.count === n && n > 0 && n <= nAll, { n, nAll, got });
    await lp.evaluate(() => window.__stage.clearSelection());
  } else step('the panel draws a count chip', false, 'no [data-cst-act="layer-select"] in the panel');
  await openPanel(false);
  // the domain label: "61 concepts of 240 pages"
  await lp.evaluate((on) => window.__stage.setLayers({ on }), onlyOn);
  await lp.evaluate(() => window.__stage.showBrain());
  await H.until('the flight', () => !window.__stage.debug().flight, undefined, 15000);
  await H.asleep();
  const names = await lp.evaluate(() => [...document.querySelectorAll('.cst-name')].map((e) => { const c = e.querySelector('.cst-name-count'); return { t: c ? c.textContent : '', filter: !!(c && c.classList.contains('cst-dlabel-filter')) }; }));
  const word = { summary: 'summar(y|ies)', entity: 'entit(y|ies)', concept: 'concepts?' }[KEEP];
  step('★ MAP-5: every domain label says what is bright ("N ' + KEEP + 's of M pages", cst-dlabel-filter) (' + names.length + ')', names.length >= 3 && names.every((x) => x.filter && new RegExp('^[\\d,]+ ' + word + ' of [\\d,]+ pages?').test(x.t)), names);
  const cms = await lp.evaluate(() => window.__stage.debug().nav.countMs);
  measured.scopeCountMs = cms;
  console.log('    the scope counts took ' + (+cms).toFixed(2) + ' ms (' + (await lp.evaluate(() => window.__stage.pageList().length)) + ' pages)');
  await H.shot('map-j-only-' + KEEP);
  await lp.evaluate(() => window.__stage.setLayers({ on: { titles: true, links: 'answer', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off' } }));
  await lp.close();
}

/** §1d — LINKS = ALL IS VISIBLE (owner bug, 2026-12-06: "links are not visible"
 *  with Links = All). In both tiers and both themes, with the answer on the
 *  map, at the whole brain and zoomed in: a REAL press on "All" in the Layers
 *  panel raises the links above the space past a threshold (CN-22's
 *  canvasLight), a press on "The answer's" brings them down again, and the
 *  answer's lit links still stand ≥ 2.5× above the All web around them.
 *  `--only links` runs it alone. */
async function linksAll(conn) {
  console.log('\n1d · Links = All: every link visible, the answer still above it (both tiers, both themes)');
  for (const mode of ['full', 'light']) {
    for (const theme of ['dark', 'light']) {
      const lp = await openStagePage(conn, { query: '?mode=' + mode });
      const H = helpers(lp);
      await H.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
      await lp.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      await H.asleep();
      const tier = await lp.evaluate(() => window.__stage.tier);
      await lp.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read); for (const c of A.cited) s.cite(c.n, c.ref); s.settle({ cited: A.cited }); }, ANSWER);
      await H.until('the reframe', () => !window.__stage.debug().flight, undefined, 15000);
      await H.asleep();
      const tag = tier + ', ' + theme;
      const answerArea = async () => {
        const geo = await lp.evaluate(() => window.__stage.debug().geometry);
        const mids = (geo.lines || []).map((l) => [(l[0] + l[2]) / 2, (l[1] + l[3]) / 2]).filter(([x, y]) => x > 5 && y > 75 && x < geo.width - 5 && y < geo.height - 75);
        const avoid = [...(geo.lines || []).flatMap((l) => { const out = []; for (let t = 0; t <= 1; t += 0.05) out.push([l[0] + (l[2] - l[0]) * t, l[1] + (l[3] - l[1]) * t]); return out; }), ...geo.items.map((it) => [it.x, it.y])];
        return { mids, avoid };
      };
      const pressLinks = async (id) => {
        await H.pressAt('.cst-tools [data-cst-act="layers"]');
        await H.until('the panel', () => !document.querySelector('.cst-layers').hidden, undefined, 4000);
        await H.pressAt('.cst-layers [data-kit-seg="' + id + '"]');
        await H.pressAt('.cst-tools [data-cst-act="layers"]');
        await H.asleep();
      };
      const a0 = await answerArea();
      const off = await canvasLight(lp, { lit: a0.mids, avoid: a0.avoid });
      await pressLinks('all');
      const flag = await lp.evaluate(() => window.__stage.debug().nav.allLinks);
      const a1 = await answerArea();
      const on = await canvasLight(lp, { lit: a1.mids, avoid: a1.avoid });
      measured['linksAll_' + tier + '_' + theme] = { off, on };
      console.log('    links ' + tag + ': answer\'s ' + JSON.stringify(off) + ' · All ' + JSON.stringify(on));
      step('the press on "All" reaches the stage (its links uniform is 1)', flag === 1, flag);
      step('★ ' + tag + ', the answer on the map: with Links = All the web stands clearly above the space (p99 ' + (on.p99 - on.bg) + ' above, mean +' + on.restAbove + '; the answer\'s links only: ' + (off.p99 - off.bg) + ', +' + off.restAbove + ')',
        on.p99 - on.bg >= 40 && on.restAbove >= 2 && on.restAbove >= off.restAbove * 3, { on, off });
      step('★ ' + tag + ': the answer\'s lit links still stand ≥ 2.5× above the All web around them', on.litMean / Math.max(1, on.mean) >= 2.5, { lit: on.litMean, mean: on.mean });
      // the whole brain, then zoomed in, still All
      await lp.evaluate(() => window.__stage.showBrain());
      await H.until('the flight', () => !window.__stage.debug().flight, undefined, 15000);
      await H.asleep();
      const brain = await canvasLight(lp);
      step('★ ' + tag + ', the whole brain: every domain\'s links visible (p99 ' + (brain.p99 - brain.bg) + ' above the space, mean +' + brain.restAbove + ')', brain.p99 - brain.bg >= 40 && brain.restAbove >= 2, brain);
      const [sx, sy] = await lp.evaluate(() => { const r = document.querySelector('.cst-space').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      for (let i = 0; i < 8; i++) { await lp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: sx, y: sy, deltaX: 0, deltaY: -120 }); await delay(40); }
      await H.until('the zoom', () => !window.__stage.debug().nav.zooming, undefined, 8000);
      await H.asleep();
      const close = await canvasLight(lp);
      step('★ ' + tag + ', zoomed in: the links stay visible (p99 ' + (close.p99 - close.bg) + ' above, mean +' + close.restAbove + ')', close.p99 - close.bg >= 40 && close.restAbove >= 1.0, close);
      await H.shot('links-all-' + tier + '-' + theme);
      // back to the answer's links: the web drops again
      await lp.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read); for (const c of A.cited) s.cite(c.n, c.ref); s.settle({ cited: A.cited }); }, ANSWER);
      await H.until('the reframe', () => !window.__stage.debug().flight, undefined, 15000);
      await H.asleep();
      await pressLinks('answer');
      const a2 = await answerArea();
      const back = await canvasLight(lp, { lit: a2.mids, avoid: a2.avoid });
      step('★ ' + tag + ': "The answer\'s" again — the web drops back (mean +' + back.restAbove + ' vs All +' + on.restAbove + ')', (await lp.evaluate(() => window.__stage.debug().nav.allLinks)) === 0 && back.restAbove <= on.restAbove / 3, { back, on });
      await lp.close();
    }
  }
}

/** §1t — THE LIGHT STAGE (LM-1…LM-8, owner 2026-12-07): the map follows the
 *  theme. ONE live switch rebuilds the scene once and keeps the view (camera,
 *  target, no move), then 0 frames and 0 uploads; on the light stage every
 *  mark is INK against the stage (numbered and via dots ≥ 3:1, a wash only
 *  round a numbered page, faint pages plainly faint yet there, the resting
 *  brain a visible web); the words on it ≥ 4.5:1 (titles, via titles, the
 *  leader lines, the numbers, the legend), the domain names on near-opaque
 *  plates; and the switch back draws the very dark canvas it left (0 values
 *  differ). `--only light` runs it alone. */
async function lightStage(conn) {
  console.log('\n1t · the light stage (LM-1…LM-8): one live switch, the view kept, ink against the stage');
  const lp = await openStagePage(conn, { query: '?mode=full' });
  const H = helpers(lp);
  await H.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
  await H.asleep();
  const showAnswer = async () => {
    await lp.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read); for (const c of A.cited) s.cite(c.n, c.ref); s.settle({ cited: A.cited }); }, ANSWER);
    await H.until('the reframe', () => !window.__stage.debug().flight, undefined, 15000);
    await H.asleep();
  };
  await showAnswer();
  const OVER = '.cst-names, .cst-titles, .cst-badges, .cst-leaders, .cst-rings, .cst-legend, .cst-inset, .cst-head, .cst-navlabels, .cst-marks, .cst-nav, .cst-pcard';
  const canvasPng = async () => {
    const box = await lp.evaluate((sel) => { document.querySelectorAll(sel).forEach((e) => { e.dataset.lt = e.style.visibility; e.style.visibility = 'hidden'; }); const r = document.querySelector('.cst-space').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, OVER);
    await delay(250);
    const { data } = await lp.send('Page.captureScreenshot', { format: 'png', clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 1 } });
    await lp.evaluate(() => document.querySelectorAll('[data-lt]').forEach((e) => { e.style.visibility = e.dataset.lt; delete e.dataset.lt; }));
    return decodePng(Buffer.from(data, 'base64'));
  };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const relL = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => { const x = relL(a); const y = relL(b); return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100; };
  const px = (img, x, y) => { const i = (Math.min(img.height - 1, Math.max(0, Math.round(y))) * img.width + Math.min(img.width - 1, Math.max(0, Math.round(x)))) * img.channels; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
  /** the darkest pixel within r of (x, y): a dot's own ink */
  const inkAt = (img, x, y, r = 2) => { let best = px(img, x, y); let bl = relL(best); for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const c = px(img, x + dx, y + dy); const l = relL(c); if (l < bl) { bl = l; best = c; } } return best; };
  /** a wash round the dot at (x, y): the mean contrast against the stage over a ring just
   *  OUTSIDE the dot's own disc (its edge found where the ink drops under 1.6:1), every
   *  pixel near one of the answer's lines left out (a line is not a wash) */
  const ringMean = (img, x, y, stage, r0, r1, skip) => { let sum = 0; let n = 0; for (let dy = -r1; dy <= r1; dy++) for (let dx = -r1; dx <= r1; dx++) { const d = Math.hypot(dx, dy); if (d < r0 || d > r1 || skip(x + dx, y + dy)) continue; sum += ratio(px(img, x + dx, y + dy), stage); n++; } return n ? sum / n : 1; };
  const segD = (p, l) => { const [x1, y1, x2, y2] = l; const vx = x2 - x1; const vy = y2 - y1; const t = Math.max(0, Math.min(1, ((p[0] - x1) * vx + (p[1] - y1) * vy) / Math.max(1e-9, vx * vx + vy * vy))); return Math.hypot(p[0] - x1 - t * vx, p[1] - y1 - t * vy); };
  const haloAt = (img, x, y, stage, lines) => {
    const skip = (a, b) => lines.some((l) => segD([a, b], l) < 3);
    let rd = 1; while (rd < 14 && ringMean(img, x, y, stage, rd, rd + 1, () => false) >= 1.6) rd++;
    return Math.round(ringMean(img, x, y, stage, rd + 1, rd + 6, skip) * 1000) / 1000;
  };
  const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
  const sameArr = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
  const up = () => lp.evaluate(() => window.__gl.sub + window.__gl.data);
  const stageOf = (im) => { const v = []; for (const [x, y] of [[8, 80], [im.width - 8, 80], [8, im.height - 8], [im.width - 8, im.height - 8], [im.width / 2, im.height - 8]]) v.push(px(im, x, y)); v.sort((a, b) => relL(b) - relL(a)); return v[0]; };

  const d0 = await lp.evaluate(() => window.__stage.debug());
  step('PRECONDITION: the stage starts dark, no theme rebuild yet', d0.lightStage === false && d0.themeRebuilds === 0, { lightStage: d0.lightStage, rebuilds: d0.themeRebuilds });

  // ── the live switch → light ──────────────────────────────────────────
  await lp.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await H.until('the light stage', () => { const d = window.__stage.debug(); return d.lightStage === true && d.themeRebuilds === 1; }, undefined, 15000);
  await H.asleep();
  const d1 = await lp.evaluate(() => window.__stage.debug());
  step('★ LM-8: ONE live theme switch → ONE rebuild, the view kept (the camera and its target the same, no camera move)', d1.themeRebuilds === 1 && sameArr(d1.camera, d0.camera) && sameArr(d1.target, d0.target) && d1.moves === d0.moves && d1.view === 'answer', { d0: [d0.camera, d0.target, d0.moves], d1: [d1.camera, d1.target, d1.moves] });
  const ua = await up(); const idle = await H.rafIn(5000); const ub = await up();
  step('★ LM-8: the switch settled — 0 frames in 5 s and 0 buffer uploads (' + idle + ' frames, ' + (ub - ua) + ' uploads)', idle === 0 && ub === ua, { idle, uploads: ub - ua });
  const rungs = await lp.evaluate((slots) => slots.map((s) => getComputedStyle(document.documentElement).getPropertyValue('--map-id-' + s).trim().toUpperCase()), d1.domainSlot);
  step('★ LM-3: every domain wears its map light rung (--map-id-N) on the light stage', d1.domainHex.every((h, i) => h.toUpperCase() === rungs[i]) && !sameArr(d1.domainHex, d0.domainHex), { hex: d1.domainHex, rungs });
  await H.shot('lt-answer-light');

  // ── ink against the stage, on the canvas ─────────────────────────────
  const img = await canvasPng();
  const stageC = stageOf(img);
  step('LM-2: the stage is the soft cool #EFF1F7 (read ' + JSON.stringify(stageC) + ')', Math.abs(stageC[0] - 239) <= 2 && Math.abs(stageC[1] - 241) <= 2 && Math.abs(stageC[2] - 247) <= 2, stageC);
  const quoted = await lp.evaluate((A) => { const d = window.__stage.debug(); return A.cited.map((c) => d.nav.screen(c.ref)).filter(Boolean); }, ANSWER);
  const viaP = await lp.evaluate(() => { const s = window.__stage; const d = s.debug(); const L = s.pageList(); return (d.geometry.items || []).filter((it) => !it.badge && /^v\d+$/.test(it.id)).map((it) => d.nav.screen(L[+it.id.slice(1)])).filter(Boolean); });
  const qInk = quoted.map(([x, y]) => ratio(inkAt(img, x, y), stageC));
  const vInk = viaP.map(([x, y]) => ratio(inkAt(img, x, y), stageC));
  measured.lightStage = { stage: stageC, quotedDots: qInk, viaDots: vInk };
  step('★ the quoted dots are ink on the stage, each ≥ 3:1 (lowest ' + Math.min(...qInk) + ':1, ' + qInk.length + ' dots)', qInk.length === ANSWER.cited.length && qInk.every((r) => r >= 3), qInk);
  step('★ the via dots are ink on the stage, each ≥ 3:1 (lowest ' + (vInk.length ? Math.min(...vInk) : '–') + ':1, ' + vInk.length + ' dots)', vInk.length >= 1 && vInk.every((r) => r >= 3), vInk);
  const lines = (d1.geometry && d1.geometry.lines) || [];
  const qHalo = quoted.map(([x, y]) => haloAt(img, x, y, stageC, lines)); const vHalo = viaP.map(([x, y]) => haloAt(img, x, y, stageC, lines));
  measured.lightStage.halo = { quoted: qHalo, via: vHalo };
  console.log('    halo round a dot (mean contrast at 7–11 px): quoted ' + JSON.stringify(qHalo) + ' · via ' + JSON.stringify(vHalo));
  step('the dumb cross-check: a quoted page DOES wear a wash on the light stage (ring median ' + med(qHalo) + ':1 > 1.02)', med(qHalo) > 1.02, qHalo);
  step('★ the gate: a wash only round a NUMBERED page — the via pages wear none (ring median ' + med(vHalo) + ':1, at most half the quoted pages\' ' + med(qHalo) + ':1 above the stage)', vHalo.length >= 1 && med(vHalo) - 1 <= (med(qHalo) - 1) * 0.5, { qHalo, vHalo });

  // ── the words on the light stage ─────────────────────────────────────
  const words = await lp.evaluate(() => {
    const rgb = (s) => { const t = String(s); const v = (t.match(/[\d.]+/g) || []).map(Number); if (/^color\(srgb/.test(t)) return [v[0] * 255, v[1] * 255, v[2] * 255, v.length > 3 ? v[3] : 1]; return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1]; };
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const ratio = (a, b) => { const x = L(a); const y = L(b); return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100; };
    const over = (top, bot) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + bot[i] * (1 - a)); };
    const cst = document.querySelector('.cst'); const stage = rgb(getComputedStyle(cst).backgroundColor);
    // a word on its own veil over the stage; an element faded by opacity counts its opacity in
    const onIts = (e) => { const cs = getComputedStyle(e); const bg = over(rgb(cs.backgroundColor), stage); const fg = rgb(cs.color); const o = Number(cs.opacity); return ratio(over([fg[0], fg[1], fg[2], fg[3] * o], bg), bg); };
    const strokeOn = (e, prop, op) => { const cs = getComputedStyle(e); const c = rgb(cs[prop]); return ratio(over([c[0], c[1], c[2], c[3] * Number(cs[op])], stage), stage); };
    return {
      titles: [...cst.querySelectorAll('.cst-title:not(.is-via)')].map(onIts),
      viaTitles: [...cst.querySelectorAll('.cst-title.is-via')].map(onIts),
      leaders: [...cst.querySelectorAll('.cst-leaders line')].map((e) => strokeOn(e, 'stroke', 'strokeOpacity')),
      numbers: [...cst.querySelectorAll('.cst-badge')].map((b) => ratio(rgb(getComputedStyle(b).color), rgb(getComputedStyle(b).backgroundColor))),
      legend: onIts(cst.querySelector('.cst-legend')),
    };
  });
  measured.lightStage.words = words;
  const allAt = (a, f) => a.length > 0 && a.every((r) => r >= f);
  step('★ the titles on the light stage ≥ 4.5:1 on their veil (lowest ' + Math.min(...words.titles) + ':1)', allAt(words.titles, 4.5), words.titles);
  step('★ the gate: the via titles ≥ 4.5:1 (lowest ' + (words.viaTitles.length ? Math.min(...words.viaTitles) : '–') + ':1)', allAt(words.viaTitles, 4.5), words.viaTitles);
  step('★ the gate: the leader lines ≥ 4.5:1 on the stage (lowest ' + (words.leaders.length ? Math.min(...words.leaders) : '–') + ':1, ' + words.leaders.length + ' lines)', allAt(words.leaders, 4.5), words.leaders);
  step('★ a white number on its domain colour ≥ 4.5:1 (lowest ' + Math.min(...words.numbers) + ':1)', allAt(words.numbers, 4.5), words.numbers);
  step('the legend\'s words ≥ 4.5:1 on its veil (' + words.legend + ':1)', words.legend >= 4.5, words.legend);

  // ── the faint pages on the light stage (LM-7: one constant, 15 %) ────
  const kinds = await lp.evaluate((A) => { const L = window.__stage.pageList(); const k = {}; for (const c of A.cited) { const r = L.find((x) => x.domain === c.ref.domain && x.path === c.ref.path); if (r) k[r.kind] = (k[r.kind] || 0) + 1; } return k; }, ANSWER);
  const KEEP = ['summary', 'concept', 'entity'].sort((a, b) => (kinds[a] || 0) - (kinds[b] || 0))[0];
  const pick = await lp.evaluate((keep) => {
    const s = window.__stage; const d = s.debug(); const L = s.pageList(); const sp = document.querySelector('.cst-space').getBoundingClientRect();
    const pts = L.map((r, g) => ({ g, kind: r.kind, p: d.nav.screen(r) })).filter((x) => x.p && x.p[0] > 30 && x.p[1] > 120 && x.p[0] < sp.width - 30 && x.p[1] < sp.height - 120);
    const busy = (d.geometry.items || []).map((it) => [it.x, it.y]);
    const lone = (x) => !busy.some(([a, b]) => Math.hypot(a - x.p[0], b - x.p[1]) < 34) && !pts.some((y) => y !== x && Math.hypot(y.p[0] - x.p[0], y.p[1] - x.p[1]) < 16);
    return pts.filter((x) => x.kind !== keep && lone(x)).slice(0, 40).map((x) => x.p);
  }, KEEP);
  const RESEARCH = { titles: true, links: 'answer', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off' };
  const u0 = await up();
  await lp.evaluate((on) => window.__stage.setLayers({ on }), { ...RESEARCH, summaries: KEEP === 'summary', entities: KEEP === 'entity', concepts: KEEP === 'concept', others: false });
  await H.asleep();
  const onlyUploads = (await up()) - u0;
  const imgF = await canvasPng();
  const fInk = pick.map(([x, y]) => ratio(inkAt(imgF, x, y, 1), stageC)).sort((a, b) => a - b);
  const qInkF = quoted.map(([x, y]) => ratio(inkAt(imgF, x, y), stageC));
  measured.lightStage.faint = { median: med(fInk), min: fInk[0], max: fInk[fInk.length - 1], n: fInk.length, quotedLowest: Math.min(...qInkF) };
  console.log('    faint dots on the light stage: median ' + med(fInk) + ':1 (' + fInk[0] + '–' + fInk[fInk.length - 1] + ', ' + fInk.length + ' dots) · quoted lowest ' + Math.min(...qInkF));
  step('★ T13 on the light stage: "Only" changes one uniform — 0 buffer uploads (' + onlyUploads + ')', onlyUploads === 0, onlyUploads);
  step('★ LM-7 + the gate: a faint page on the light stage is THERE and plainly faint — its median ink > 1.1:1 and < 1.5:1 (' + med(fInk) + ':1)', fInk.length >= 10 && med(fInk) > 1.1 && med(fInk) < 1.5, measured.lightStage.faint);
  step('★ never-hide on the light stage: the quoted (pinned) dots stay full strength, ≥ 3:1 (lowest ' + Math.min(...qInkF) + ':1)', qInkF.every((r) => r >= 3), qInkF);
  await H.shot('lt-faint-light');
  await lp.evaluate((on) => window.__stage.setLayers({ on }), RESEARCH);
  await H.asleep();

  // ── the resting brain on the light stage (CN-22, ink against the stage) ──
  await lp.evaluate(() => window.__stage.showBrain());
  await H.until('the flight', () => !window.__stage.debug().flight, undefined, 15000);
  await H.asleep();
  const rest = await canvasLight(lp);
  const imgB = await canvasPng();
  const names = await lp.evaluate(() => { const sp = document.querySelector('.cst-space').getBoundingClientRect(); return [...document.querySelectorAll('.cst-name')].map((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2 - sp.left, r.top + r.height / 2 - sp.top]; }); });
  const cover = names.map(([cx, cy]) => { let ink = 0; let n = 0; for (let y = cy - 100; y <= cy + 100; y += 2) for (let x = cx - 100; x <= cx + 100; x += 2) { if (x < 0 || y < 0 || x >= imgB.width || y >= imgB.height) continue; n++; if (ratio(px(imgB, x, y), stageC) >= 1.05) ink++; } return Math.round((ink / Math.max(1, n)) * 100); }).sort((a, b) => b - a);
  measured.lightStage.rest = { rest, cover };
  console.log('    the resting brain on the light stage: ' + JSON.stringify(rest) + ' · ink cover round each name ' + JSON.stringify(cover) + ' %');
  step('★ CN-22 on the light stage: the brain at rest is a VISIBLE web — its darkest dots and links ≥ 12 from the stage, more than a speck on average', rest.p99 - rest.bg >= 12 && rest.restAbove >= 0.6, rest);
  step('★ the resting brain reads: ≥ 20 % of a domain\'s cloud carries ink (the densest ' + cover[0] + ' %)', cover.length >= 3 && cover[0] >= 20, cover);
  const plates = await lp.evaluate(() => [...document.querySelectorAll('.cst-name')].map((e) => { const t = getComputedStyle(e).backgroundColor; const v = (t.match(/[\d.]+/g) || []).map(Number); return v.length > 3 ? v[3] : 1; }));
  step('★ the gate: every domain name sits on a near-opaque plate (alpha ≥ 0.95; lowest ' + Math.min(...plates) + ')', plates.length >= 3 && plates.every((a) => a >= 0.95), plates);
  await H.shot('lt-brain-light');

  // ── dark → light → dark: the very canvas it left ─────────────────────
  await showAnswer();
  await lp.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await H.until('the dark stage', () => { const d = window.__stage.debug(); return d.lightStage === false && d.themeRebuilds === 2; }, undefined, 15000);
  await H.asleep();
  const darkC = await canvasPng();
  const dc = await lp.evaluate(() => window.__stage.debug());
  await lp.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await H.until('light again', () => window.__stage.debug().themeRebuilds === 3, undefined, 15000);
  await H.asleep();
  await lp.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await H.until('dark again', () => window.__stage.debug().themeRebuilds === 4, undefined, 15000);
  await H.asleep();
  const darkD = await canvasPng();
  const dd = await lp.evaluate(() => window.__stage.debug());
  let diff = 0; for (let i = 0; i < darkC.data.length; i++) if (darkC.data[i] !== darkD.data[i]) diff++;
  measured.lightStage.roundTripDiff = diff;
  step('★ LM-8: dark → light → dark draws the very dark canvas it left (' + diff + ' of ' + darkC.data.length + ' channel values differ), the camera unmoved', darkC.width === darkD.width && darkC.height === darkD.height && diff === 0 && sameArr(dc.camera, dd.camera) && dc.moves === dd.moves, { diff, dc: dc.camera, dd: dd.camera });
  const idleD = await H.rafIn(5000);
  step('★ back on the dark stage: 0 frames in 5 s', idleD === 0, idleD);
  await lp.close();
}

let browser = null; let conn = null; let swBrowser = null;
/** 3 · the ladder (T6, P16) on a software renderer. `--only ladder` runs it alone. */
async function ladder() {
  // ═══ 3 · the ladder on SwiftShader (T6) ═══════════════════════════════
  console.log('\n3 · the ladder on a software renderer (SwiftShader)');
  swBrowser = await launchBrowser({ extraArgs: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const swConn = await CdpConnection.connect(swBrowser.wsUrl);
  // 3a · SwiftShader as it is on this computer: the renderer string alone → Light
  const sp = await openStagePage(swConn);
  const S = helpers(sp);
  await S.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
  const first = await sp.evaluate(() => window.__events.find((e) => e[0] === 'tier'));
  const sw = await sp.evaluate(() => window.__stage.debug());
  measured.swRenderer = sw.renderer; measured.swFirstTier = first && first[1]; measured.swFirstTierMs = first && first[4];
  step('the software renderer is reported (' + sw.renderer + ')', /swiftshader/i.test(sw.renderer), sw.renderer);
  step('T6: a software renderer → Light at once (' + (first && first[4]) + ' ms after mount), said to the host in plain words', first && first[1] === 'light' && first[4] < 5000 && /software/.test(first[2]) && first[3].remember === false, first);
  // measured to its end: good at once, or three slow moments (a busy computer draws SwiftShader at 2 frames a second)
  await S.until('the measuring to end', () => { const s = window.__stage; const p = s && s.debug().probe; return s && (s.tier === 'still' || (p && p.slow === 0)); }, undefined, 90000);
  await S.asleep();
  measured.swProbe = (await sp.evaluate(() => window.__stage.debug())).probe;
  measured.swTierAfterProbe = await sp.evaluate(() => window.__stage.tier);
  step('the probe after the settled view keeps Light when SwiftShader keeps up here (p90 ' + (measured.swProbe && Math.round(measured.swProbe.p90)) + ' ms), never up to Full', measured.swTierAfterProbe === (measured.swProbe && measured.swProbe.p90 > 40 && !measured.swProbe.busy ? 'still' : 'light'), measured);
  await sp.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read); s.settle({ cited: A.cited }); }, ANSWER);
  await S.asleep();
  const swl = await S.screenWords();
  step('T6: the grey line "Running lighter on this computer" is on screen in Light', /Running lighter on this computer/.test(swl), swl.slice(0, 300));
  const swIdleL = await S.rafIn(3000);
  measured.swIdleLight = swIdleL;
  step('T5: Light on SwiftShader draws no frames when idle', swIdleL === 0, swIdleL);
  await S.shot('cn-B-6a-light-swiftshader');
  await sp.close();
  // 3b · a computer whose frames take 50 ms. MEASURED: SwiftShader on this Mac draws
  // Light at 60 fps (p90 16.7 ms, even at 40,000 pages on 2560 x 1440), so the
  // slow computer is emulated (?burn=50: 50 ms of work in every frame the map
  // draws, none in one it leaves empty) and the REAL probe decides.
  const tp2 = await openStagePage(swConn, { query: '?burn=50' });
  const T = helpers(tp2);
  // v4.22.0 (P16): one slow moment (9 s of slow frames once the map stands, then none) lowers nothing.
  if (!browser) { browser = await launchBrowser(); conn = await CdpConnection.connect(browser.wsUrl); }
  const mo = await openStagePage(conn, { query: '?burn=90&burnFor=13000' });
  const M = helpers(mo);
  const began = await M.until('the first level', () => window.__stage && window.__stage.tier);
  await M.until('the slow moment to be measured', () => { const p = window.__stage && window.__stage.debug().probe; return p && p.slow === 1; }, undefined, 30000);
  await M.until('a good moment after it', () => { const p = window.__stage.debug().probe; return p && p.slow === 0 && p.p90 <= 40; }, undefined, 30000);
  step('★ P16: one slow moment is measured, asked again 10 s later and forgotten: the map stays where it was', (await mo.evaluate(() => window.__events.filter((e) => e[0] === 'tier').map((e) => e[1]).join())) === began, await mo.evaluate(() => window.__stage.debug().probe));
  await mo.close();
  // v4.22.0: the computer is busy with something else, for longer than three slow moments: nothing is lowered
  const bz = await openStagePage(conn, { query: '?busy=60' });
  const B = helpers(bz);
  const b0 = await B.until('the first level', () => window.__stage && window.__stage.tier, undefined, 60000);
  await B.until('the first question', () => { const p = window.__stage.debug().probe; return p && p.busy; }, undefined, 60000);
  for (let k = 0; k < 28; k++) { await bz.evaluate(() => { const c = window.__stage.cameraState(); window.__stage.setCamera({ ...c, pos: [c.pos[0] + 3, c.pos[1], c.pos[2]] }); window.__stage.resize(); }); await delay(700); await bz.evaluate(() => { window.__stage.flyTo(window.__stage.pageList()[Math.floor(performance.now()) % 40]); }); await delay(700); }
  const bd = await bz.evaluate(() => ({ probe: window.__stage.debug().probe, tiers: window.__events.filter((e) => e[0] === 'tier').map((e) => e[1]).join() }));
  step('★ a computer that is busy with something else: 40 s of slow frames, asked, and the map stays ' + b0, bd.tiers === b0 && bd.probe && bd.probe.p90 > 40 && bd.probe.slow === 0, bd);
  await bz.close();
  // the first step down on a sharp screen: the same map (glow, stars), one picture point per screen point, and then Light
  const sf = await openStagePage(conn, { query: '?burn=60', dpr: 2 });
  const F = helpers(sf);
  const pix = () => sf.evaluate(() => { const c = document.querySelector('.cst-canvas'); return Math.round(c.width / c.clientWidth * 10) / 10; });
  await F.until('the first level', () => window.__ready && window.__stage && window.__stage.tier === 'full', undefined, 30000); const p0 = await pix();
  await F.until('the softer level', () => window.__stage.tier === 'soft', undefined, 60000); const p1 = await pix();
  const sw1 = await F.screenWords(); const ev = await sf.evaluate(() => window.__events.filter((e) => e[0] === 'tier').pop());
  step('★ slow on a sharp screen: first the full map a little less sharp (picture points per screen point ' + p0 + ' → ' + p1 + '), remembered, and the map says so', p0 === 2 && p1 === 1 && ev[1] === 'soft' && ev[3].remember === true && /Running lighter on this computer/.test(sw1), { p0, p1, ev });
  await sf.close();
  let stillMs = null;
  try {
    await T.until('the still drawing', () => window.__stage && window.__stage.tier === 'still', undefined, 60000);
    stillMs = await tp2.evaluate(() => { const e = window.__events.find((x) => x[0] === 'tier' && x[1] === 'still'); return e ? e[4] : null; });
  } catch { /* reported below */ }
  const tdbg = await tp2.evaluate(() => window.__stage.debug());
  measured.slowStillMs = stillMs; measured.slowProbe = tdbg.probe;
  step('T6: on a computer whose frames take 50 ms the ladder reaches the still drawing, only after three slow moments 10 s apart (' + stillMs + ' ms; probe p90 ' + (tdbg.probe && Math.round(tdbg.probe.p90)) + ' ms)', tdbg.tier === 'still' && stillMs !== null && stillMs > 20000 && stillMs < 45000, { tier: tdbg.tier, stillMs, probe: tdbg.probe });
  const tierEv = await tp2.evaluate(() => window.__events.filter((e) => e[0] === 'tier'));
  step('onTierChange: Light then the still drawing, the measured step remembered', tierEv.length >= 2 && tierEv[0][1] === 'light' && tierEv.some((e) => e[1] === 'still' && typeof e[2] === 'string' && e[2].length > 5 && e[3].remember === true), tierEv);
  await tp2.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read); s.settle({ cited: A.cited }); }, ANSWER);
  await T.asleep();
  const sww = await T.screenWords();
  step('T6: the grey line is on screen in the still drawing', /Running lighter on this computer/.test(sww), sww.slice(0, 300));
  step('T6b: the kicker says "Light · still drawing"', /Light · still drawing/i.test(await tp2.evaluate(() => document.querySelector('.cst-kicker').textContent)));
  step('T6b: no forbidden word in the still drawing', !FORBIDDEN.test(sww), sww.match(FORBIDDEN));
  const sb = await badgeRects(tp2);
  step('the still drawing keeps the 8 numbers as buttons and the dashed ring on 5', sb.length === 8 && sb.find((b) => b.n === 5).unlinked, sb);
  const stillFaults = await tp2.evaluate(async () => {
    const L = await import('/next/shared/constellation/labels.js');
    const g = window.__stage.debug().geometry; if (!g) return ['no geometry'];
    return L.placementFaults({ items: g.items, landmarks: g.landmarks }, g.lines, []);
  });
  step('T7: no title over a line, a badge or another title in the still drawing', stillFaults.length === 0, stillFaults);
  const swIdle = await T.rafIn(3000);
  measured.stillIdle = swIdle;
  step('T5: the still drawing draws no frames when idle', swIdle === 0, swIdle);
  const T2 = helpers(tp2);
  await T2.pressAt('[data-cst-act="tierinfo"]');
  const pop = await tp2.evaluate(() => { const p = document.querySelector('.cst-pop'); return p && !p.hidden ? p.innerText : null; });
  step('the ⓘ opens the explanation with Open Settings (c5)', !!pop && /Open Settings/.test(pop) && /not affected/.test(pop), pop);
  await T.shot('cn-B-6-light-still-tier-line');
  await T2.pressAt('[data-cst-act="settings"]');
  step('Open Settings goes to the host (onOpenSettings)', await tp2.evaluate(() => window.__events.some((e) => e[0] === 'settings')));
  await tp2.close();
}

const ONLY = args.includes('--only') ? String(args[args.indexOf('--only') + 1]) : null;
try {
  if (ONLY === 'layers') { browser = await launchBrowser(); conn = await CdpConnection.connect(browser.wsUrl); await layersRender(conn); throw Object.assign(new Error('only'), { only: true }); }
  if (ONLY === 'links') { browser = await launchBrowser(); conn = await CdpConnection.connect(browser.wsUrl); await linksAll(conn); throw Object.assign(new Error('only'), { only: true }); }
  if (ONLY === 'light') { browser = await launchBrowser(); conn = await CdpConnection.connect(browser.wsUrl); await lightStage(conn); throw Object.assign(new Error('only'), { only: true }); }
  if (ONLY === 'ladder') { await ladder(); throw Object.assign(new Error('only'), { only: true }); }
  if (ONLY === 'faint') { browser = await launchBrowser(); conn = await CdpConnection.connect(browser.wsUrl); await faintRender(conn); throw Object.assign(new Error('only'), { only: true }); }
  // ═══ 1 · the GPU browser: render on demand, the answer, presses ═══════
  console.log('\n1 · render on demand and the answer (this computer\'s GPU)');
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await openStagePage(conn);
  const H = helpers(page);
  await H.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
  const info = await page.evaluate(() => window.__stage.debug());
  measured.renderer = info.renderer; measured.startTier = info.tier;
  step('the stage mounts and draws (' + info.tier + ' on "' + info.renderer + '")', ['full', 'light', 'still'].includes(info.tier));
  const hiddenCanvas = await page.evaluate(() => { const c = document.querySelector('.cst-canvas'); return c && c.getAttribute('aria-hidden') === 'true'; });
  step('T2: the canvas is aria-hidden', hiddenCanvas);
  await H.shot('cn-B-0-brain');
  await H.asleep();
  const restBrain = await canvasLight(page);
  measured.restBrain = restBrain;
  console.log('    CN-22 resting brain (whole-brain view): ' + JSON.stringify(restBrain));
  step('★ CN-22: the brain at rest is a VISIBLE network — its brightest dots and links stand ≥ 12 above the space (was 1), more than a speck on average', restBrain.p99 - restBrain.bg >= 12 && restBrain.restAbove >= 0.6, restBrain);
  await H.asleep();
  const idle1 = await H.rafIn(5000);
  measured.idleBrain = idle1;
  step('T5: 0 frames in 5 s idle on the whole-brain view', idle1 === 0, idle1);

  // the answer, as the stream would drive it (C wires the real stream)
  await page.evaluate((A) => { window.__stage.beginAnswer({ domain: A.domain, question: A.question }); }, ANSWER);
  await delay(250);
  await page.evaluate((A) => { window.__stage.read(A.read); }, ANSWER);
  await delay(400);
  for (let n = 1; n <= 4; n++) { await page.evaluate((c) => window.__stage.cite(c.n, c.ref), ANSWER.cited[n - 1]); await delay(150); }
  await H.until('the flight to end', () => !window.__stage.debug().flight, undefined, 15000);
  await delay(300);
  const mid = await badgeRects(page);
  const midCam = (await page.evaluate(() => window.__stage.debug())).camera;
  const midStreaming = await page.evaluate(() => window.__stage.debug().streaming);
  step('mid-answer: 4 badges, still streaming', mid.length === 4 && midStreaming, mid);
  await H.shot('cn-B-2-mid-answer');
  for (let n = 5; n <= 8; n++) { await page.evaluate((c) => window.__stage.cite(c.n, c.ref), ANSWER.cited[n - 1]); await delay(120); }
  await delay(300);
  // T7b (CN-18 kept): from the first citation to the moment the answer settles nothing moves
  const pre = await badgeRects(page);
  const preDbg = await page.evaluate(() => window.__stage.debug());
  const drift = mid.map((b) => { const f = pre.find((x) => x.n === b.n); return f ? Math.max(Math.abs(f.x - b.x), Math.abs(f.y - b.y)) : 999; });
  measured.badgeDrift = Math.max(...drift);
  step('T7b: badges 1–4 stay put while the answer streams (±2 px)', drift.every((d) => d <= 2), { drift, mid, pre });
  step('T7b: the camera did not move from the first citation to the end of the stream', JSON.stringify(midCam) === JSON.stringify(preDbg.camera), { midCam, pre: preDbg.camera });
  const settled = await page.evaluate((A) => window.__stage.settle({ cited: A.cited }), ANSWER);
  await H.until('the reframe to end', () => !window.__stage.debug().flight, undefined, 15000);
  await delay(600);
  const postDbg = await page.evaluate(() => window.__stage.debug());
  measured.reframeMoves = postDbg.moves - preDbg.moves;
  step('★ CN-19: exactly ONE camera move after the answer settles (the reframe)', postDbg.moves - preDbg.moves === 1, { before: preDbg.moves, after: postDbg.moves });
  await page.evaluate((A) => window.__stage.settle({ cited: A.cited }), ANSWER);
  await delay(300);
  step('★ CN-19: settling the same answer again moves nothing', (await page.evaluate(() => window.__stage.debug().moves)) === postDbg.moves);
  const fin = await badgeRects(page);
  step('★ CN-19 (1440×900): every quoted number, title and link end lies in the free area — none held at an edge', ...(await freeAreaCheck(page)));
  step('★ CN-19 (fix round 1, D3): the fit FILLS the free area — the answer\'s shape spans ≥ 90% of the fit box on one axis (was 29% × 36% in Ask)', ...(await fitFill(page)));
  {
    // the free area, not the whole stage: a head band as tall as a wrapped
    // head line with the tier line and the chips (a narrow window) — the fit
    // must keep the answer below it, at 1440×900 too
    await page.evaluate((A) => { document.querySelector('.cst-head').style.paddingBottom = '330px'; window.__stage.showBrain(); window.__stage.beginAnswer({ domain: A.domain, question: A.question }); window.__stage.read(A.read); for (const c of A.cited) window.__stage.cite(c.n, c.ref); window.__stage.settle({ cited: A.cited }); }, ANSWER);
    await H.until('the reframe to end', () => !window.__stage.debug().flight, undefined, 15000);
    await delay(700);
    step('★ CN-19 (1440×900, a tall head band): the fit is to the FREE area, not the whole stage', ...(await freeAreaCheck(page)));
    step('★ CN-19 (a tall head band): the fit still FILLS what is left', ...(await fitFill(page)));
    // D3: the free area changes under the SETTLED answer (Ask's split ↔ full
    // screen): refit() fits it again in ONE move, and never once the person moved
    {
      await page.evaluate(() => { document.querySelector('.cst-head').style.paddingBottom = ''; });
      const m0 = await page.evaluate(() => window.__stage.debug().moves);
      const did = await page.evaluate(() => window.__stage.refit());
      await H.until('the refit to end', () => !window.__stage.debug().flight, undefined, 15000);
      await delay(600);
      const m1 = await page.evaluate(() => window.__stage.debug().moves);
      const [ok, info] = await fitFill(page);
      const [okFree, infoFree] = await freeAreaCheck(page);
      step('★ D3: refit() after the free area grew is ONE move, fills the new free area and keeps every number in it', did === true && m1 - m0 === 1 && ok && okFree, { did, moves: m1 - m0, info, bad: infoFree.bad });
      await page.evaluate(() => { document.querySelector('.cst-head').style.paddingBottom = '330px'; });
    }
    await page.evaluate((A) => { document.querySelector('.cst-head').style.paddingBottom = ''; window.__stage.showBrain(); window.__stage.beginAnswer({ domain: A.domain, question: A.question }); window.__stage.read(A.read); for (const c of A.cited) window.__stage.cite(c.n, c.ref); window.__stage.settle({ cited: A.cited }); }, ANSWER);
    await H.until('the reframe to end', () => !window.__stage.debug().flight, undefined, 15000);
    await delay(700);
  }
  // ── Fix round B (B1): the fit on a NARROW stage, after a RESIZE, and an answer
  // shown again whose fit fails (the owner's numbers stacked at the left edge) ──
  {
    const runAnswer = (o) => page.evaluate((A, x) => { const s = window.__stage; s.showBrain(); s.beginAnswer({ domain: A.domain, question: A.question, restore: !!x.restore }); s.read(A.read); for (const c of A.cited) s.cite(c.n, c.ref); s.settle({ cited: A.cited }); }, ANSWER, o || {});
    const flightDone = async () => { await H.until('the flight to end', () => !window.__stage.debug().flight, undefined, 15000); await delay(700); };
    const setHost = (w) => page.evaluate((x) => { document.getElementById('host').style.width = x; }, w);
    // B1c: the stage shrinks under the settled answer (Ask's column dragged to 640 px)
    const m0 = await page.evaluate(() => window.__stage.debug().moves);
    await setHost('376px');
    await delay(1300); await flightDone();
    const m1 = await page.evaluate(() => window.__stage.debug().moves);
    const [okR, infoR] = await freeAreaCheck(page);
    step('★ B1: the stage shrank under a settled answer (904 → 376 px): the SAME fit again, in ONE move, and every number on its dot in the new free area', m1 - m0 === 1 && okR, { moves: m1 - m0, bad: infoR.bad, fit: infoR.fit });
    // B1a: an answer settling on that narrow stage fits (the fixed 150 px title room left a 44 px box: "no room")
    await runAnswer(); await flightDone();
    const nf = await page.evaluate(() => window.__stage.debug().lastFit);
    const [okN, infoN] = await freeAreaCheck(page);
    step('★ B1: on a 376 px stage the answer FITS (no "no room"), every number on its dot, none held at an edge', !!nf && !nf.fail && okN, { fit: nf, bad: infoN.bad });
    // B1b: an answer shown again (restore) whose fit FAILS, after the camera flew far away:
    // the camera still comes to the answer (it stayed where it was: every number at an edge)
    await page.evaluate(() => { document.querySelector('.cst-head').style.paddingBottom = '820px'; });
    await page.evaluate((A) => { const far = A.farRef; window.__stage.showBrain(); if (far) window.__stage.flyTo(far); }, (() => { const dd = WORLD.domains.find((d) => d !== ANSWER.domain); const L = WORLD.layout(dd); return { farRef: L && L.nodes.length ? { domain: dd, path: L.nodes[L.nodes.length - 1].path } : null }; })());
    await flightDone();
    const onStage = () => page.evaluate((A) => { const d = window.__stage.debug(); const r = document.querySelector('.cst-space').getBoundingClientRect(); return { moves: d.moves, fit: d.lastFit, on: A.cited.map((c) => { const p = d.nav.screen(c.ref); return !!p && p[0] >= 0 && p[0] <= r.width && p[1] >= 0 && p[1] <= r.height; }) }; }, ANSWER);
    const pre = await onStage();
    // shown again (the record's answer, as Ask's sync() does it): no showBrain, no opening flight
    await page.evaluate((A) => { const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question, restore: true }); s.read(A.read); for (const c of A.cited) s.cite(c.n, c.ref); s.settle({ cited: A.cited }); }, ANSWER);
    await flightDone();
    const rb = await onStage();
    rb.before = pre.on;
    step('★ B1: an answer shown again whose fit fails ("no room") is still framed — one move to it, every quoted page on the stage (they were off it before)', !!rb.fit && !!rb.fit.fail && rb.moves - pre.moves === 1 && rb.on.every(Boolean) && !pre.on.every(Boolean), JSON.stringify(rb));
    await page.evaluate(() => { document.querySelector('.cst-head').style.paddingBottom = ''; });
    await setHost('');
    await delay(1300);
    await runAnswer(); await flightDone();
  }
  // ── Fix round B (B4): "stands alone" never rings a page a drawn line reaches ──
  {
    const drawn = await page.evaluate(() => { const g = window.__stage.debug().geometry; return g && g.lines ? g.lines.length : 0; });
    const linked1 = ANSWER.cited.map((c) => (c.n === 1 ? Object.assign({}, c, { linked: false }) : c));
    await page.evaluate((C) => { window.__stage.settle({ cited: C }); }, linked1);
    await delay(300);
    const b1 = (await badgeRects(page)).find((b) => b.n === 1);
    step('★ B4: a quoted page the answer\'s lines reach is never ringed "stands alone", even when the host says linked:false', drawn > 0 && !!b1 && b1.unlinked === false, JSON.stringify({ drawn, b1 }));
    await page.evaluate((A) => window.__stage.settle({ cited: A.cited }), ANSWER);
    await delay(300);
  }
  step('T2: 8 numbers, each a <button> named "Source n: title" in Sources order',
    fin.length === 8 && fin.every((b, k) => b.tag === 'BUTTON' && b.n === k + 1 && b.name === 'Source ' + (k + 1) + ': ' + ANSWER.cited[k].title), fin.map((b) => b.name));
  const tabOrder = await page.evaluate(() => [...document.querySelectorAll('.cst-badges > button')].map((b) => +b.dataset.n));
  step('T2: the buttons sit in Sources order (Tab order)', JSON.stringify(tabOrder) === JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8]), tabOrder);
  step('the page linked to none of the others carries the dashed ring (and settle reports it)', fin.find((b) => b.n === 5).unlinked === true && settled.unlinked.some((u) => u.n === 5), { fin5: fin.find((b) => b.n === 5), settled });
  step('T8: the quoted page linked from very many pages is numbered like any quoted page (badge 6)', fin.some((b) => b.n === 6 && !b.unlinked), fin);
  // geometry: no title over a line, badge, title or domain name; names hidden over the answer
  const faults = await page.evaluate(async () => {
    const L = await import('/next/shared/constellation/labels.js');
    const g = window.__stage.debug().geometry; if (!g) return ['no geometry'];
    return L.placementFaults({ items: g.items, landmarks: g.landmarks }, g.lines, []);
  });
  step('T7: no forbidden intersection in the settled placement', Array.isArray(faults) && faults.length === 0, faults);
  const domOverlap = await page.evaluate(() => {
    const names = [...document.querySelectorAll('.cst-name')].map((e) => e.getBoundingClientRect());
    const things = [...document.querySelectorAll('.cst-badge:not([hidden]), .cst-title')].map((e) => e.getBoundingClientRect());
    const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return names.reduce((s, a) => s + things.filter((b) => hit(a, b)).length, 0);
  });
  step('T7b: no domain name sits on a badge or a title (measured on screen)', domOverlap === 0, domOverlap);
  const words = await H.screenWords();
  step('T6b: no "Constellation", "Flat", "hub" or "dimmed" on the stage (settled answer)', !FORBIDDEN.test(words), words.match(FORBIDDEN));
  step('the head says the answer in one line: "50 pages read, 8 quoted"', /50 pages read, 8 quoted/.test(words), words.slice(0, 200));
  await H.shot('cn-B-3-settled');
  {
    // CN-22: the lit answer (its links' midpoints) against the resting brain around it
    const geo = await page.evaluate(() => window.__stage.debug().geometry);
    const mids = (geo.lines || []).map((l) => [(l[0] + l[2]) / 2, (l[1] + l[3]) / 2]).filter(([x, y]) => x > 5 && y > 75 && x < geo.width - 5 && y < geo.height - 75);
    const avoid = [...(geo.lines || []).flatMap((l) => { const out = []; for (let t = 0; t <= 1; t += 0.05) out.push([l[0] + (l[2] - l[0]) * t, l[1] + (l[3] - l[1]) * t]); return out; }), ...geo.items.map((it) => [it.x, it.y])];
    const lit = await canvasLight(page, { lit: mids, avoid });
    measured.litAnswer = lit;
    console.log('    CN-22 settled answer: ' + JSON.stringify(lit));
    // the owner's measure: lit ≥ 2.5× the resting luminance (the answer's links against the brain around it)
    step('★ CN-22: the answer still pops — its lit links ≥ 2.5× the resting luminance around it', lit.litMean / lit.mean >= 2.5, { lit: lit.litMean, rest: lit.mean, ratio: Math.round((lit.litMean / lit.mean) * 100) / 100 });
  }
  await H.asleep();
  const idle2 = await H.rafIn(5000);
  measured.idleSettled = idle2;
  step('T5: 0 frames in 5 s idle after the answer settled', idle2 === 0, idle2);

  // a real pointer press on badge 3 opens that page
  await H.pressAt('.cst-badge[data-n="3"]');
  const ev = await page.evaluate(() => window.__events.filter((e) => e[0] === 'open'));
  step('a real press on badge 3 opens that page (onPageOpen)', ev.length === 1 && ev[0][1].path === ANSWER.cited[2].ref.path, ev);

  // hidden and blurred: frames stop while something would move
  await page.evaluate(() => window.__stage.showBrain());
  await delay(300);
  const moving = await H.rafIn(600);
  step('Whole brain moves (frames while it turns)', moving > 5, moving);
  // try a real hide: another tab in front
  const other = await CdpPage.create(conn);
  await other.send('Page.bringToFront');
  await delay(300);
  let vis = await page.evaluate(() => document.visibilityState);
  let simulated = false;
  if (vis !== 'hidden') {
    simulated = true;
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    vis = 'hidden';
  }
  const hiddenFrames = await H.rafIn(2000);
  measured.hidden = hiddenFrames; measured.hiddenSimulated = simulated;
  step('T5: 0 frames while the page is hidden' + (simulated ? ' (hidden simulated: this browser keeps covered pages visible)' : ' (a real background tab)'), hiddenFrames === 0, hiddenFrames);
  if (simulated) await page.evaluate(() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); });
  await page.send('Page.bringToFront');
  await other.close();
  await delay(200);
  const back = await H.rafIn(500);
  step('frames resume when the page is shown again', back > 0, back);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const blurFrames = await H.rafIn(1500);
  measured.blurred = blurFrames;
  step('T5: 0 frames while the window has lost focus (blur / minimise)', blurFrames === 0, blurFrames);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const afterFocus = await H.rafIn(500);
  step('frames resume on focus', afterFocus > 0, afterFocus);

  {
    // CN-19 at 1280×800: the same answer in a smaller window, fitted again
    const sp2 = await openStagePage(conn, { width: 1280, height: 800 });
    const H2 = helpers(sp2);
    await sp2.evaluate(() => { document.body.classList.add('full'); document.getElementById('host').style.height = innerHeight + 'px'; });
    await H2.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
    await sp2.evaluate((A) => { window.__stage.resize(); window.__stage.beginAnswer({ domain: A.domain, question: A.question }); window.__stage.read(A.read); for (const c of A.cited) window.__stage.cite(c.n, c.ref); window.__stage.settle({ cited: A.cited }); }, ANSWER);
    await H2.until('the reframe to end', () => !window.__stage.debug().flight, undefined, 15000);
    await delay(800);
    step('★ CN-19 (1280×800): every quoted number, title and link end lies in the free area — none held at an edge', ...(await freeAreaCheck(sp2)));
    await H2.shot('cn-B-3b-settled-1280');
    await sp2.close();
  }

  for (const [vw, vh] of [[1440, 900], [1280, 800]]) {
    // CN-19 entry paths: an answer ALREADY settled when the map's data arrives
    // (Map / Show on the map on a finished answer, a reload with the map open)
    const ep = await openStagePage(conn, { width: vw, height: vh, slowLandmarksMs: 1500 });
    const E = helpers(ep);
    await ep.evaluate(() => { document.body.classList.add('full'); document.getElementById('host').style.height = innerHeight + 'px'; });
    await E.until('the stage object', () => !!window.__stage, undefined, 20000);
    const early = await ep.evaluate((A) => { const r = window.__ready === true; window.__stage.resize(); window.__stage.beginAnswer({ domain: A.domain, question: A.question, readCount: A.read.length }); window.__stage.settle({ cited: A.cited }); return r; }, ANSWER);
    await E.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
    await E.until('no flight', () => !window.__stage.debug().flight, undefined, 15000);
    await delay(700);
    const [okE, rE] = await freeAreaCheck(ep);
    step('★ N1 (' + vw + '×' + vh + '): settled BEFORE the map had its data — drawn fitted, no number held at an edge', !early && okE, JSON.stringify({ early, ...rE }));
    await ep.close();
    // a layout that arrives after "Arranging…": the domain answers 202 once, then the stage is asked again
    const lp = await openStagePage(conn, { width: vw, height: vh, missingOnce: ANSWER.domain });
    const L2 = helpers(lp);
    await lp.evaluate(() => { document.body.classList.add('full'); document.getElementById('host').style.height = innerHeight + 'px'; });
    await L2.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
    await lp.evaluate((A) => { window.__stage.resize(); window.__stage.beginAnswer({ domain: A.domain, question: A.question }); for (const c of A.cited) window.__stage.cite(c.n, c.ref); window.__stage.settle({ cited: A.cited }); }, ANSWER);
    const stillFirst = await lp.evaluate(() => document.querySelector('.cst').hasAttribute('data-still'));
    await lp.evaluate(() => window.__stage.refresh());
    await L2.until('the map arrived', () => !document.querySelector('.cst').hasAttribute('data-still'), undefined, 20000);
    await L2.until('no flight', () => !window.__stage.debug().flight, undefined, 15000);
    await delay(700);
    const [okL, rL] = await freeAreaCheck(lp);
    step('★ N1 (' + vw + '×' + vh + '): the layout arrives after "Arranging…" — drawn fitted, no number held at an edge', stillFirst && okL, JSON.stringify({ stillFirst, ...rL }));
    await lp.close();
  }
  {
    // N2: a citation that arrives DURING the opening flight lands on a still camera
    const np = await openStagePage(conn);
    const N = helpers(np);
    await N.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
    const r = await np.evaluate(async (A) => {
      const s = window.__stage; s.beginAnswer({ domain: A.domain, question: A.question }); s.read(A.read);
      const flyingBefore = s.debug().flight;
      s.cite(1, A.cited[0].ref);
      const d1 = s.debug();
      await new Promise((res) => setTimeout(res, 600));
      s.cite(2, A.cited[1].ref);
      await new Promise((res) => setTimeout(res, 400));
      const d2 = s.debug();
      return { flyingBefore, flightAfter: d1.flight, cam1: d1.camera, cam2: d2.camera, moves1: d1.moves, moves2: d2.moves };
    }, ANSWER);
    step('★ N2: a citation that arrives during the opening flight lands on a still camera (the flight ends at once; nothing moves after)',
      r.flyingBefore === true && r.flightAfter === false && JSON.stringify(r.cam1) === JSON.stringify(r.cam2) && r.moves1 === r.moves2, r);
    await np.close();
  }

  // Connect, full screen
  const a = ANSWER.cited[0].ref; const b = WORLD.find('ocean-science', 'Deep Plankton');
  const P = FIXTURE ? WORLD.path(a.domain + ':' + a.path, b.domain + ':' + b.path)
    : await (await fetch(origin + '/api/constellation/path?from=' + encodeURIComponent(a.domain + ':' + a.path) + '&to=' + encodeURIComponent(b.domain + ':' + b.path))).json();
  step('Connect: A\'s /path found the path the stage draws', P && P.found === true && Array.isArray(P.steps), JSON.stringify(P).slice(0, 200));
  await page.evaluate(() => { document.body.classList.add('full'); });
  await page.evaluate((p) => { window.__stage.setFullScreen(true, { title: 'Koji and miso', domains: 6 }); window.__stage.connect(p); }, P);
  await H.until('the path flight to end', () => !window.__stage.debug().flight, undefined, 15000);
  await delay(300);
  const steps = await badgeRects(page);
  step('Connect: every step on screen, a numbered button "Step n: title" (the path framed whole)', steps.length === P.steps.length && steps.every((s, k) => s.n === k + 1 && s.name.startsWith('Step ' + (k + 1) + ': ' + P.steps[k].title)), steps.map((s) => s.name));
  const cw = await H.screenWords();
  step('Connect: the head says "N steps · M pages · K domains"', new RegExp(P.hops + ' steps · ' + P.steps.length + ' pages · 2 domains').test(cw), cw.slice(0, 240));
  step('T6b: no forbidden word on the Connect stage', !FORBIDDEN.test(cw), cw.match(FORBIDDEN));
  await H.shot('cn-B-4-connect-fullscreen');
  await page.evaluate(() => { document.body.classList.remove('full'); window.__stage.setFullScreen(false); window.__stage.resize(); });
  await page.close();

  // ═══ 1b · many pages (CN-20) and going back (CN-21) ═══════════════════
  console.log('\n1b · an answer that quotes many pages; going back to an earlier answer');
  for (const mode of ['auto', 'light']) {
    const mp = await openStagePage(conn, { query: '?mode=' + mode });
    const M = helpers(mp);
    await mp.evaluate(() => { document.body.classList.add('full'); document.getElementById('host').style.height = innerHeight + 'px'; });
    await M.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
    const BIG = WORLD.answerMany(46, 300);
    const play = (A) => mp.evaluate((X) => { const st = window.__stage; st.resize(); st.beginAnswer({ domain: X.domain, question: X.question, restore: true }); st.read(X.read); for (const c of X.cited) st.cite(c.n, c.ref); return st.settle({ cited: X.cited }); }, A);
    if (mode === 'light') {
      // F3 (fix round 4): CN-22's pin in LIGHT too — the resting network visible (it has no bloom)
      await M.asleep();
      const restL = await canvasLight(mp);
      measured.restBrainLight = restL;
      console.log('    CN-22 resting brain, Light: ' + JSON.stringify(restL));
      step('★ F3 / CN-22 (Light): the brain at rest is a VISIBLE network — brightest dots and links ≥ 12 above the space, more than a speck on average', restL.p99 - restL.bg >= 12 && restL.restAbove >= 0.6, restL);
      await M.shot('cn-F3-light-rest');
      await play(ANSWER);
      await M.until('the reframe to end', () => !window.__stage.debug().flight, undefined, 15000);
      await M.asleep();
      const geo = await mp.evaluate(() => window.__stage.debug().geometry);
      const mids = (geo.lines || []).map((l) => [(l[0] + l[2]) / 2, (l[1] + l[3]) / 2]).filter(([x, y]) => x > 5 && y > 75 && x < geo.width - 5 && y < geo.height - 75);
      const avoid = [...(geo.lines || []).flatMap((l) => { const o2 = []; for (let t = 0; t <= 1; t += 0.05) o2.push([l[0] + (l[2] - l[0]) * t, l[1] + (l[3] - l[1]) * t]); return o2; }), ...geo.items.map((it) => [it.x, it.y])];
      const litL = await canvasLight(mp, { lit: mids, avoid });
      measured.litAnswerLight = litL;
      step('★ F3 / CN-22 (Light): the answer still pops — its lit links ≥ 2.5× the resting luminance around it', litL.litMean / litL.mean >= 2.5, { lit: litL.litMean, rest: litL.mean, ratio: Math.round((litL.litMean / litL.mean) * 100) / 100 });
    }
    await play(BIG);
    await M.until('the reframe to end', () => !window.__stage.debug().flight, undefined, 15000);
    await delay(800);
    // the view as it settled (CN-21 compares the restored view with THIS, before anyone turns the map)
    const camA = (await mp.evaluate(() => window.__stage.debug())).camera;
    const posA = await badgeRects(mp);
    const g = await mp.evaluate(async () => {
      const L = await import('/next/shared/constellation/labels.js');
      const titles = [...document.querySelectorAll('.cst-title:not(.is-via)')].length;
      const compact = document.querySelectorAll('.cst-badge.is-compact').length;
      const badges = document.querySelectorAll('.cst-badge').length;
      const geo = window.__stage.debug().geometry;
      const faults = geo ? L.placementFaults({ items: geo.items, landmarks: geo.landmarks }, geo.lines, []) : ['no geometry'];
      return { titles, compact, badges, faults: faults.length, legend: (document.querySelector('.cst-legend') || {}).innerText || '', tier: window.__stage.tier };
    });
    step('★ CN-20 (' + g.tier + ', 46 quoted / 300 read): every number is a button; at most the budget carries titles (' + g.titles + '), the rest are compact', g.badges === 46 && g.titles >= 1 && g.titles <= 12 && g.compact === 46 - 12, g);
    step('★ CN-20 (' + g.tier + '): the legend says how many carry a title on screen, and that all are in Sources', new RegExp('\\b' + g.titles + ' of 46 labelled · all in Cited pages').test(g.legend), g.legend);
    if (g.tier !== 'still') {
      step('★ CN-20 (' + g.tier + '): no title over a title, a number, a line or a domain name', g.faults === 0, g);
      step('★ CN-20 (' + g.tier + '): the fit still holds — no number held at an edge, all in the free area', ...(await freeAreaCheck(mp)));
      // frame times while the person turns the map (Shift + arrow keys; CN-23: plain arrows walk the named dots), measured by rAF time stamps
      const ft = await mp.evaluate(async () => {
        const sp = document.querySelector('.cst-space'); sp.focus();
        const ts = []; let on = true; const tick = (t) => { ts.push(t); if (on) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
        for (let i = 0; i < 30; i++) { sp.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true })); await new Promise((r) => setTimeout(r, 50)); }
        on = false;
        const d = []; for (let i = 1; i < ts.length; i++) d.push(ts[i] - ts[i - 1]);
        d.sort((a, b) => a - b);
        return { frames: d.length, p50: Math.round(d[d.length >> 1] * 10) / 10, p90: Math.round(d[Math.floor(d.length * 0.9)] * 10) / 10 };
      });
      measured['turn_' + g.tier + '_' + WORLD.totalPages] = ft;
      step('CN-20 measured (' + g.tier + ', ' + WORLD.totalPages + ' pages, 46 quoted / 300 read): turning the map p50 ' + ft.p50 + ' ms, p90 ' + ft.p90 + ' ms a frame', ft.frames > 10, ft);
    }
    if (mode === 'auto') {
      // CN-21: an earlier answer shown again is drawn exactly as when it settled
      await play(ANSWER);
      await M.until('the reframe to end', () => !window.__stage.debug().flight, undefined, 15000);
      await delay(600);
      const m0 = await mp.evaluate(() => window.__stage.debug().moves);
      await play(BIG);
      const m1 = await mp.evaluate(() => window.__stage.debug().moves);
      await M.until('the reframe to end', () => !window.__stage.debug().flight, undefined, 15000);
      await delay(800);
      const camB = (await mp.evaluate(() => window.__stage.debug())).camera;
      const posB = await badgeRects(mp);
      const drift = posA.map((b) => { const f = posB.find((x) => x.n === b.n); return f ? Math.max(Math.abs(f.x - b.x), Math.abs(f.y - b.y)) : 999; });
      step('★ CN-21: going back is ONE move', m1 - m0 === 1, { m0, m1 });
      step('★ CN-21: the earlier answer comes back exactly — the same camera and the same numbers in the same places (±2 px)',
        JSON.stringify(camA) === JSON.stringify(camB) && posA.length === posB.length && Math.max(...drift) <= 2, { camA, camB, maxDrift: Math.max(...drift), fit: await mp.evaluate(() => window.__stage.debug().lastFit) });
      await M.shot('cn-B-6-many-pages');
    }
    if (g.tier !== 'still') {
      // ── F1 / F5 (fix round 4): NEVER A QUOTED NUMBER UNDER A PANEL, NEVER
      // HIDDEN — the auditor's scenarios, each read by elementFromPoint at every
      // number's centre (the number itself must be there), counting the VISIBLE
      // numbers (not merely the .cst-badge elements)
      const sp0 = await M.space(); const ccx = sp0.x + sp0.w / 2; const ccy = sp0.y + sp0.h / 2;
      const BIG60 = WORLD.answerMany(60, 500);
      // F9: however many pages are quoted, the trace (and the one reframe) ends in a few seconds — then nothing moves
      {
        const t0 = Date.now();
        await play(BIG60);
        await M.until('the map to stop drawing', () => !window.__stage.debug().awake, undefined, 30000);
        const settleMs = Date.now() - t0;
        measured['settle60_' + g.tier] = settleMs;
        step('★ F9 (' + g.tier + '): 60 quoted pages — the lit links\' trace and the reframe are over within 4 s (' + settleMs + ' ms; was ~12 s)', settleMs <= 4000, settleMs);
      }
      const scenarios = [
        ['8 quoted, zoomed in at the centre', ANSWER, [0, 0], 60, false],
        ['46 quoted, zoomed in at the bottom right, then a page selected', BIG, [sp0.w * 0.3, sp0.h * 0.3], 30, true],
        ['46 quoted, zoomed in at the top left', BIG, [-sp0.w * 0.3, -sp0.h * 0.3], 30, false],
        ['46 quoted, zoomed in hard at the centre', BIG, [0, 0], 60, false],
        ['60 quoted, zoomed in at the centre, then a page selected', BIG60, [0, 0], 40, true],
        ['60 quoted, zoomed all the way out', BIG60, [0, 0], -140, false],
      ];
      for (const [label, A, [dx, dy], clicks, sel] of scenarios) {
        await play(A);
        await M.until('the reframe to end', () => !window.__stage.debug().flight, undefined, 15000);
        await delay(500);
        await M.wheel(ccx + dx, ccy + dy, clicks > 0 ? -240 : 240, Math.abs(clicks));
        await M.settleZoom(); await delay(700);
        let r = await numbersOnTop(mp);
        step('★ F1/F5 (' + g.tier + ', ' + label + '): all ' + A.cited.length + ' quoted numbers VISIBLE and on top — none under a panel, a card, a layer or another number', r.visible === A.cited.length && r.bad.length === 0, r);
        if (sel) {
          await mp.evaluate((ref) => window.__stage.select(ref), { domain: A.domain, path: A.read[A.read.length - 1] });
          await delay(700);
          r = await numbersOnTop(mp);
          step('★ F1/F5 (' + g.tier + ', ' + label + ', the selection card open): still all ' + A.cited.length + ' visible and on top', r.visible === A.cited.length && r.bad.length === 0, r);
          if (mode === 'auto' && A === BIG) await M.shot('cn-F1-46-zoomed-selected');
          await mp.evaluate(() => window.__stage.select(null));
        }
      }
    }
    await mp.close();
  }

  await layersRender(conn);
  await faintRender(conn);
  await lightStage(conn);

  // ═══ 2 · reduced motion (T1) ══════════════════════════════════════════
  console.log('\n2 · reduced motion (the computer\'s setting, emulated)');
  const rp = await openStagePage(conn, { reduced: true });
  const R = helpers(rp);
  await R.until('the stage to be ready', () => window.__ready === true, undefined, 30000);
  step('the driver reads reduced motion from the computer', await rp.evaluate(() => window.__stage.debug().reduced === true));
  await R.asleep();
  const f0 = await rp.evaluate(() => window.__raf);
  await rp.evaluate((A) => { window.__stage.beginAnswer({ domain: A.domain, question: A.question }); }, ANSWER);
  await delay(120);
  const c0 = (await rp.evaluate(() => window.__stage.debug())).camera;
  await rp.evaluate((A) => window.__stage.read(A.read), ANSWER);
  await delay(120);
  const c1 = (await rp.evaluate(() => window.__stage.debug())).camera;
  for (const c of ANSWER.cited) { await rp.evaluate((x) => window.__stage.cite(x.n, x.ref), c); await delay(60); }
  const fPre = await rp.evaluate(() => window.__raf);
  const mPre = await rp.evaluate(() => window.__stage.debug().moves);
  await rp.evaluate((A) => window.__stage.settle({ cited: A.cited }), ANSWER);
  const flightNow = await rp.evaluate(() => window.__stage.debug().flight);
  await delay(200);
  const f1 = await rp.evaluate(() => window.__raf);
  const c2 = (await rp.evaluate(() => window.__stage.debug())).camera;
  const mPost = await rp.evaluate(() => window.__stage.debug().moves);
  // the settle step draws its new view (one redraw for the lit links, one for the cut): no flight frames
  step('★ CN-19 reduced motion: the reframe is an instant cut — no flight, no animation frames', !flightNow && mPost - mPre === 1 && f1 - fPre <= 2, { flightNow, moves: mPost - mPre, frames: f1 - fPre });
  const calls = 2 + ANSWER.cited.length + 1;
  measured.reducedFrames = f1 - f0;
  step('T1: no flight, flare or trace — at most one frame per step (' + (f1 - f0) + ' frames for ' + calls + ' steps)', f1 - f0 <= calls + 2, f1 - f0);
  step('T1: the camera jumped to the answer at once (no flight)', JSON.stringify(c0) !== JSON.stringify(c1) && Array.isArray(c2), { c0, c1, c2 });
  const rb = await badgeRects(rp);
  step('T1: the settled view is there at once with its 8 numbers', rb.length === 8, rb.length);
  await R.asleep();
  const rIdle = await R.rafIn(3000);
  step('T1: 0 frames after the settled view', rIdle === 0, rIdle);
  await R.shot('cn-B-5-reduced-settled');
  await rp.close();

  await ladder();
} catch (e) {
  if (!(e && e.only)) step('the run finished without an exception', false, e && e.stack ? e.stack : String(e));
} finally {
  try { if (browser) await browser.close(); } catch { /* gone */ }
  try { if (swBrowser) await swBrowser.close(); } catch { /* gone */ }
  child.kill('SIGTERM');
  if (!KEEP) rmSync(base, { recursive: true, force: true });
}

console.log('\nmeasured: ' + JSON.stringify(measured));
console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
if (failed && serverLog) console.log(serverLog.slice(-1500));
process.exit(failed ? 1 : 0);
