#!/usr/bin/env node
/**
 * e2e-constellation-density.mjs — THE DARK STAGE ON A DENSE BRAIN, in a real
 * browser (2026-12-08; owner: a ~3,500-page domain drew as a washed-out white
 * blob at the whole-brain view — "when you zoom in, it's okay").
 *
 * Writes the scaled demo world (six domains) PLUS one synthetic dense domain
 * (`dense-notes`: 3,500 pages, 3–7 links each, ≈ 17,900 links; invented names
 * only), starts the app on a free port against temp dirs (CURATOR_TEST_*,
 * CURATOR_NO_OPEN, a fake HOME), lets the app's own job arrange the layouts,
 * mounts the stage on a bare page and reads the canvas (every overlay
 * hidden) at three FIXED cameras — the whole brain, a mid view and a close
 * view inside the dense domain — each with the density gain OFF (the drawing
 * before this change, one uniform) and ON:
 *   · whole: OFF reproduces the blob (blown pixels, Y ≥ 200, > 1 %); ON has
 *     ≤ 0.5 % blown, its lit pixels carry MORE colour (saturation), and the
 *     resting network stays visible (CN-22: p99 ≥ 12 above the space, the mean
 *     ≥ 0.6 above it);
 *   · close: ON and OFF are the same picture (≤ 0.5 % of pixels differ by more
 *     than 8 levels) — the zoomed-in look is unchanged;
 *   · the six small domains' gain is 1 at the whole view (the shader's rule
 *     computed from the stage's own figures);
 *   · 0 frames in 3 s idle after the comparisons.
 *   node scripts/e2e-constellation-density.mjs [--out <dir>] [--pages 3500] [--per 3,7] [--keep]
 * Self-skips at exit 0 with no browser.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { writeDemoDomains } from './demo-domain.mjs';
import { writeConstellationDomains } from './fixtures/constellation/write-world.mjs';
import { writeSyntheticDomain } from './fixtures/constellation/brain.mjs';
import { decodePng } from './visual/png.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const OUT = arg('--out', null);
const PAGES = Number(arg('--pages', '3500'));
const PER = String(arg('--per', '3,7')).split(',').map(Number);
if (OUT) mkdirSync(OUT, { recursive: true });
let passed = 0; let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 600) : '')); }
}
if (!findBrowser()) { console.log('⊘ e2e-constellation-density: no Chrome / Chromium / Edge found — skipped.'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-density-'));
const dirs = { home: path.join(base, 'home'), domains: path.join(base, 'domains'), userData: path.join(base, 'user-data') };
mkdirSync(dirs.home, { recursive: true }); mkdirSync(dirs.userData, { recursive: true });
writeDemoDomains(dirs.domains, { now: new Date('2026-12-01T09:00:00Z') });
writeConstellationDomains(dirs.domains, { scale: 0.3 });
const dense = writeSyntheticDomain(dirs.domains, 'dense-notes', PAGES, { seed: 23, perPage: PER });
console.log(`dense-notes: ${dense.nodes.length} pages, ${dense.edges.length} links`);

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { HOME: dirs.home, CURATOR_TEST_DOMAINS_DIR: dirs.domains, CURATOR_TEST_USER_DATA_DIR: dirs.userData, CURATOR_NO_OPEN: '1', CURATOR_NO_BG_HEALTH: '1', PORT: String(port), CURATOR_BG_CONSTELLATION: '1', CURATOR_CONSTELLATION_FAST: '1' });
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
const origin = `http://localhost:${port}`;
let browser = null;
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  for (let i = 0; i < 600; i++) {
    let st = [];
    try { st = (await (await fetch(origin + '/api/constellation/status')).json()).domains || []; } catch { st = []; }
    if (st.length >= 7 && st.every((d) => d.state === 'ready')) break;
    await delay(500);
  }
  const HARNESS = `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><title>density</title>
${['tokens/base.css', 'tokens/color.css', 'tokens/identity.css', 'tokens/space.css', 'tokens/shape.css', 'tokens/motion.css', 'tokens/typography.css', 'tokens/material.css', 'shell.css', 'shared/button.css', 'shared/constellation/constellation.css'].map((f) => '<link rel="stylesheet" href="/next/' + f + '">').join('\n')}
<script type="importmap">{ "imports": { "three": "/next/vendor/three/three.module.js", "three/addons/": "/next/vendor/three/addons/" } }</script>
<style>html,body{margin:0;height:100%;background:var(--canvas);overflow:hidden} #host{position:absolute;inset:0}</style></head><body><div id="host"></div>
<script type="module">
import { mountStage } from '/next/shared/constellation/stage.js';
window.__stage = await mountStage(document.getElementById('host'), { mode: 'full', onReady: () => { window.__ready = true; },
  onPageOpen() {}, onTierChange() {}, onConnect() {}, onFullScreen() {}, onClose() {}, onOpenSettings() {}, onClearMap() {}, onAskPage() {}, askPrice: () => null, canAsk: () => false });
</script></body></html>`;
  browser = await launchBrowser();
  const conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 900, 1);
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: '(() => { const r = window.requestAnimationFrame.bind(window); window.__raf = 0; window.requestAnimationFrame = (fn) => r((t) => { window.__raf++; fn(t); }); })();' });
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/__density*' }] });
  page.conn.on(page.sessionId, 'Fetch.requestPaused', (p) => page.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }], body: Buffer.from(HARNESS).toString('base64') }).catch(() => {}));
  await page.navigate(origin + '/__density');
  const until = async (fn, ms = 60000) => { const t0 = Date.now(); for (;;) { let v = null; try { v = await page.evaluate(fn); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout'); await delay(80); } };
  await until(() => window.__ready === true);
  const asleep = () => until(() => { const d = window.__stage.debug(); return !d.awake && !d.flight && d.probeState !== 'running' && d.probeState !== 'waiting'; });
  await asleep();
  const info = await page.evaluate(() => { const d = window.__stage.debug(); return { tier: d.tier, renderer: d.renderer }; });
  async function read(name) {
    await asleep(); await delay(300);
    const box = await page.evaluate(() => {
      document.querySelectorAll('.cst-names, .cst-titles, .cst-badges, .cst-leaders, .cst-rings, .cst-legend, .cst-inset, .cst-head, .cst-navlabels, .cst-marks, .cst-nav, .cst-pcard').forEach((e) => { e.style.visibility = 'hidden'; });
      const r = document.querySelector('.cst-space').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height };
    });
    await delay(200);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 1 } });
    if (OUT) writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64'));
    const img = decodePng(Buffer.from(data, 'base64'));
    let blown = 0; let n = 0; let litN = 0; let sat = 0; const Ys = [];
    for (let y = 70; y < img.height - 70; y += 2) for (let x = 0; x < img.width; x += 2) {
      const i = (y * img.width + x) * img.channels; const R = img.data[i], Gc = img.data[i + 1], B = img.data[i + 2];
      const Y = 0.2126 * R + 0.7152 * Gc + 0.0722 * B; Ys.push(Y); n++;
      if (Y >= 200) blown++;
      if (Y >= 40) { litN++; const mx = Math.max(R, Gc, B); sat += (mx - Math.min(R, Gc, B)) / mx; }
    }
    Ys.sort((a, b) => a - b);
    const bg = Ys[Math.floor(Ys.length * 0.2)]; const mean = Ys.reduce((a, b) => a + b, 0) / Ys.length; const p99 = Ys[Math.floor(Ys.length * 0.99)];
    await page.evaluate(() => document.querySelectorAll('.cst-names, .cst-titles, .cst-badges, .cst-leaders, .cst-rings, .cst-legend, .cst-inset, .cst-head, .cst-navlabels, .cst-marks, .cst-nav, .cst-pcard').forEach((e) => { e.style.visibility = ''; }));
    return { blown: Math.round((blown / n) * 10000) / 100, sat: litN ? Math.round((sat / litN) * 100) / 100 : 0,
      bg: Math.round(bg * 10) / 10, p99: Math.round(p99), restAbove: Math.round((mean - bg) * 100) / 100, img };
  }
  const bigDiff = (a, b) => { let k = 0; const n = a.width * a.height; for (let i = 0; i < a.data.length; i += a.channels) if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > 8) k++; return Math.round((k / n) * 10000) / 100; };
  const gain = async (on) => { await page.evaluate((v) => { const d = window.__stage.debug().density; if (v) d.on(); else d.off(); }, on); await asleep(); };
  const both = async (name) => { await gain(false); const off = await read(name + '-off'); await gain(true); const on = await read(name + '-on'); return { off, on, diff: bigDiff(off.img, on.img) }; };
  const strip = (r) => { const { img, ...rest } = r; return rest; };
  const out = { info, pages: dense.nodes.length, links: dense.edges.length };
  // ONE camera on every run: a fixed whole-brain camera, set exactly
  const w0 = await page.evaluate(() => window.__stage.cameraState());
  const R0 = Math.round(Math.hypot(...w0.pos) / 100) * 100;
  const whole = { key: w0.key, target: [0, 0, 0], pos: [0, Math.round(R0 * 0.34), Math.round(R0 * 0.94)] };
  await page.evaluate((c) => window.__stage.setCamera(c), whole);
  const W = await both('whole-brain');
  const dens = await page.evaluate(() => { const d = window.__stage.debug(); return { k: d.density.k, uScale: d.density.uScale, domains: d.density.domains, camera: d.camera }; });
  // the dense domain's busiest page (node 0, a hub) is the target of the two close cameras
  await page.evaluate((r) => window.__stage.flyTo(r), { domain: 'dense-notes', path: dense.nodes[0].path });
  await asleep();
  const t = (await page.evaluate(() => window.__stage.cameraState())).target.map((v) => Math.round(v));
  await page.evaluate(() => window.__stage.select(null));
  const dir = whole.pos.map((v, i) => v - whole.target[i]); const len = Math.hypot(...dir);
  const at = (k) => ({ key: whole.key, target: t, pos: t.map((v, i) => v + (dir[i] / len) * len * k) });
  await page.evaluate((c) => window.__stage.setCamera(c), at(0.35)); const M = await both('dense-mid');
  await page.evaluate((c) => window.__stage.setCamera(c), at(0.08)); const C = await both('dense-close');
  out.whole = { off: strip(W.off), on: strip(W.on), diff: W.diff }; out.mid = { off: strip(M.off), on: strip(M.on), diff: M.diff }; out.close = { off: strip(C.off), on: strip(C.on), diff: C.diff };
  console.log('    measured: ' + JSON.stringify(out));
  step('PRECONDITION: the dense overview with the gain OFF is the owner\'s blob (> 1 % blown pixels)', W.off.blown > 1, strip(W.off));
  step('★ whole brain, gain ON: ≤ 0.5 % blown (was ' + W.off.blown + ' %)', W.on.blown <= 0.5, strip(W.on));
  step('★ whole brain, gain ON: the colour reads — the lit pixels\' saturation rises (' + W.off.sat + ' → ' + W.on.sat + ')', W.on.sat > W.off.sat + 0.03, { off: W.off.sat, on: W.on.sat });
  step('★ CN-22 with the gain ON: the resting network is visible (p99 ≥ 12 above the space, the mean ≥ 0.6 above it)', W.on.p99 - W.on.bg >= 12 && W.on.restAbove >= 0.6, strip(W.on));
  step('mid view: no more blown than OFF', M.on.blown <= M.off.blown, { off: M.off.blown, on: M.on.blown });
  step('★ close view: the zoomed-in picture is unchanged (' + C.diff + ' % of pixels differ by > 8 levels, ≤ 0.5 %)', C.diff <= 0.5, C.diff);
  const depth = Math.hypot(...dens.camera);
  const small = dens.domains.filter((d) => d.domain !== 'dense-notes').map((d) => ({ domain: d.domain, overlap: Math.round(d.links * depth / dens.uScale * 100) / 100 }));
  step('★ the six small domains: overlap under K at the whole view, so their gain is exactly 1 (unchanged)', small.length === 6 && small.every((d) => d.overlap < dens.k.links), { k: dens.k.links, small });
  const dn = dens.domains.find((d) => d.domain === 'dense-notes');
  step('the dense domain\'s overlap at the whole view is far over K (the gain acts there)', dn && dn.links * depth / dens.uScale > dens.k.links * 2, dn);
  { // THE LIGHT STAGE (S3, owner 2026-12-22): 3,500 pages were a solid disc; the links thin out by the size of the brain
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await delay(400); await until(() => window.__stage.debug().lightStage); await asleep();
    const ink = (img) => { let k = 0; let n = 0; const bg = [0, 1, 2].map((c) => img.data[(img.width * (img.height - 80) + 4) * img.channels + c]); for (let i = 0; i < img.data.length; i += img.channels) { n++; if (Math.max(Math.abs(img.data[i] - bg[0]), Math.abs(img.data[i + 1] - bg[1]), Math.abs(img.data[i + 2] - bg[2])) > 150) k++; } return Math.round((k / n) * 10000) / 100; };
    await page.evaluate((c) => window.__stage.setCamera(c), whole); const LW = await both('light-whole');
    await page.evaluate((c) => window.__stage.setCamera(c), at(0.08)); const LC = await both('light-close');
    const cover = (img) => { let t = 0; let n = 0; const bg = [0, 1, 2].map((c) => LW.on.img.data[(img.width * (img.height - 80) + 4) * img.channels + c]); for (let i = 0; i < img.data.length; i += img.channels) { n++; t += Math.abs(img.data[i] - bg[0]); } return Math.round((t / n) * 10) / 10; };
    const v = { off: ink(LW.off.img), on: ink(LW.on.img), closeOff: cover(LC.off.img), closeOn: cover(LC.on.img) };
    console.log('    light: ' + JSON.stringify(v));
    step('★ the light stage, whole brain: the solid disc is gone (nearly full-colour pixels ' + v.off + ' % → ' + v.on + ' %)', v.off > 5 && v.on < v.off / 2, v);
    step('the light stage, close: the links are paler and still there (mean ink ' + v.closeOff + ' → ' + v.closeOn + ')', v.closeOn >= 15 && v.closeOn >= v.closeOff * 0.4 && v.closeOn <= v.closeOff, v);
  }
  const idle = await (async () => { const a = await page.evaluate(() => window.__raf || 0); await delay(3000); const b = await page.evaluate(() => window.__raf || 0); return b - a; })();
  step('0 frames in 3 s idle after the comparisons', idle === 0, idle);
} finally {
  if (browser) try { await browser.close(); } catch { /* gone */ }
  child.kill('SIGTERM');
  await delay(300);
  if (!args.includes('--keep')) rmSync(base, { recursive: true, force: true });
}
console.log(`\ne2e-constellation-density: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
