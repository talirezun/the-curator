#!/usr/bin/env node
/**
 * e2e-home-pictures.mjs — PRO'S HOME, ITS TWO PICTURES, in a real browser (LIVE_LOCAL; v4.24.0).
 *
 * The app on a free port over an invented save history (test-helpers/work-world.mjs) with a fake HOME.
 *   A the page: its order, one line per project on the chosen day, every place a door, by pointer and by key
 *   B the map with 0, 1, 2, 3, 5 and 8 other computers at 900, 1440, 1920 and 375 px: no card over another or over a
 *     heading, no wire through a card it does not lead to, nothing scrolls sideways
 *   C a backup that goes (its steps given by hand): the runner on its wire only while its step travels, as on Backup;
 *     nothing at rest is animated; reduced motion stands still
 *   D left alone the pictures ask only for the change marks (shared/live-marks.js); Default never loads them
 *
 *   node scripts/e2e-home-pictures.mjs [--shots <dir>]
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
import { writeWeek, HERE } from './test-helpers/work-world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0, failed = 0;
const step = (name, ok, detail) => {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); } else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 900) : '')); }
};
if (!findBrowser()) { console.log('⊘ e2e-home-pictures: no Chrome / Chromium / Edge found — skipped.'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-hpic-'));
const NOW = Date.now();
const ud = path.join(base, 'ud'), domains = path.join(base, 'domains'), home = path.join(base, 'home');
for (const d of [ud, domains, home]) mkdirSync(d, { recursive: true });
writeFileSync(path.join(ud, '.curator-install-id'), 'aa11bb\n'); writeFileSync(path.join(ud, '.curator-machine-id'), HERE + '\n');
writeFileSync(path.join(ud, '.curator-config.json'), JSON.stringify({ uiDetail: 'pro', computerName: 'Studio Mac' }), { mode: 0o600 });
writeWeek(domains, NOW, 'normal');
const call = (o) => JSON.stringify({ ts: new Date(NOW - 60e3).toISOString(), ...o, sid: '5e5520000001' }) + '\n';
writeFileSync(path.join(ud, '.mcp-usage.jsonl'), call({ ev: 'session', client: 'claude-code', app: 'claude-code' }) + call({ tool: 'get_project_context', domain: 'projects', ok: true, refused: false, ms: 9, project: 'exhibit-site' }));
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env, PORT: String(port), CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: ud, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_SETUP_HOME: home, HOME: home, DOTENV_CONFIG_PATH: path.join(base, 'none') };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'ignore', 'pipe'] });
let log = ''; child.stderr.on('data', (d) => { log += d; });
const origin = `http://localhost:${port}`;

/** One real save through mcp/server.js over stdio JSON-RPC, as an agent harness makes it. */
async function mcpSave(headline) {
  const proc = spawn(process.execPath, [path.join(REPO, 'mcp', 'server.js'), '--domains-path', domains], { cwd: REPO, env, stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = ''; let err = ''; let id = 0;
  const waiters = new Map();
  proc.stdout.on('data', (d) => {
    buf += d;
    for (let i; (i = buf.indexOf('\n')) >= 0;) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      try { const m = JSON.parse(line); if (m.id !== undefined && waiters.has(m.id)) { waiters.get(m.id)(m); waiters.delete(m.id); } } catch { /* not JSON */ }
    }
  });
  proc.stderr.on('data', (d) => { err += d; });
  const rpc = (method, params) => new Promise((resolve, reject) => {
    const my = ++id;
    const t = setTimeout(() => reject(new Error('MCP ' + method + ' timed out: ' + err.slice(-400))), 20000);
    waiters.set(my, (m) => { clearTimeout(t); resolve(m); });
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: my, method, params }) + '\n');
  });
  const usagePath = path.join(ud, '.mcp-usage.jsonl');
  const saveLines = () => {
    try { return readFileSync(usagePath, 'utf8').split('\n').filter((l) => l.includes('"tool":"save_working_state"')).length; }
    catch { return 0; }
  };
  try {
    await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-code', version: '1.0.0' } });
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const before = saveLines();
    const res = await rpc('tools/call', { name: 'save_working_state', arguments: { domain: 'projects', project: 'exhibit-site', scope: 'claude-code', harness: 'Claude Code', headline, now_state: headline, next_steps: ['Continue'] } });
    // The server appends the usage line without waiting; wait for it to land before SIGTERM (a real harness keeps the server running).
    for (const end = Date.now() + 5000; saveLines() <= before && Date.now() < end;) await delay(20);
    return res;
  } finally {
    proc.kill('SIGTERM');
  }
}

let browser = null; let conn = null;
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  browser = await launchBrowser(); conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  const until = async (label, fn, arg, ms = 30000) => { const t0 = Date.now(); for (;;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(80); } };
  const shot = async (name) => { if (!SHOTS) return; const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const open = async (pro = 'on') => {
    await page.navigate(origin + '/api/version');
    await page.evaluate((v) => { localStorage.clear(); for (const [k, x] of Object.entries({ 'curator-next-theme': 'light', 'curator-next-view': 'home', 'curator-next-pro': v, 'curator-next-onboarding-dismissed-v1': '1' })) localStorage.setItem(k, x); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, pro);
    if (pro === 'off') await fetch(origin + '/api/config/ui-detail', { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ uiDetail: 'simple' }) }).catch(() => {});
    await page.navigate(origin);
    await until(pro === 'on' ? 'Pro’s Home' : 'Home', (v) => (v === 'on' ? document.querySelector('.hm-map-sec') && document.querySelector('.hm-presence:not([aria-busy])') && document.querySelector('.wk-boxes') : document.querySelector('.hm-page .hm-body')), pro);
    await delay(500);
  };
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__asked = []; window.__err = []; addEventListener('error', (e) => __err.push(e.message)); addEventListener('unhandledrejection', (e) => __err.push(String(e.reason && e.reason.stack || e.reason)));
    const f0 = window.fetch; window.__answer = {}; window.fetch = function (u, o) { const at = new URL(String(u && u.url || u), location.href).pathname; window.__asked.push(at); return window.__answer[at] ? window.__answer[at](o) : f0.apply(this, arguments); };` });
  await page.setViewport(1440, 1700, 1);

  console.log('\nA the page');
  await open();
  const order = await page.evaluate(() => ['.kit-op-status', '.hm-presence', '.wk-grid', '.dl-card', '.hm-map-sec'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top)));
  step('in this order: all your projects · Who is working where · the saves · the chosen day · How your knowledge moves', order.every((y, i) => !i || y > order[i - 1]), order);
  const side = await page.evaluate(() => { const a = document.querySelector('.hn-card').getBoundingClientRect(), b = document.querySelector('.wk-grid').getBoundingClientRect(); return Math.abs(a.top - b.top) < 2 && a.left > b.right; });
  step('the needs stand at the side of the saves', side);
  const pressAt = async (sel, i = 0) => { const h = await page.evaluate((x) => { const e = document.querySelectorAll(x[0])[x[1]]; if (!e) return { ok: false }; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const X = r.left + Math.min(40, r.width / 2), Y = r.top + r.height / 2; const hit = document.elementFromPoint(X, Y); return { X, Y, ok: !!hit && (hit === e || e.contains(hit)) }; }, [sel, i]); if (!h.ok) throw new Error('covered or missing: ' + sel); await page.click(h.X, h.Y); };
  await pressAt('#wk-day-all');
  await until('day fold open', () => document.getElementById('wk-day-more')?.getAttribute('data-open') === 'true' && document.querySelectorAll('#wk-day-more .wk-story').length > 0);
  await delay(350);
  const day = await page.evaluate(() => [...document.querySelectorAll('#wk-day-more .wk-story')].map((l) => ({ p: l.querySelector('h3').textContent, h: l.querySelectorAll('.wk-line').length, n: l.querySelector('[data-wk-act="saves"]').textContent })));
  step('the chosen day: each project once, with its telling headlines (' + day.map((d) => d.p + ' ' + d.n).join(', ') + ')', day.length > 0 && new Set(day.map((d) => d.p)).size === day.length && day.every((d) => d.h >= 1 && d.h <= 3), day);
  await pressAt('#wk-day-all');
  await until('day fold closed', () => document.getElementById('wk-day-more')?.getAttribute('data-open') === 'false');
  const dead = await page.evaluate(() => [...document.querySelectorAll('.hm-map-node, .hm-pc-agent, .hm-pc-title, .hw-cur, .hw-backup > b')].filter((e) => e.getAttribute('role') !== 'link' || e.tabIndex !== 0 || !(e.dataset.hmAct || e.dataset.setupDoor)).map((e) => e.textContent.slice(0, 40)));
  step('every place in both pictures is a door, for the pointer and the keyboard', !dead.length, dead);
  {
    const pt = await page.evaluate(() => {
      const el = document.querySelector('.hw-map [data-hw="a:claude-code"]');
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    if (pt) {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y });
      await delay(150);
      const pointed = await page.evaluate(() => ({
        pointing: document.querySelector('.hw-map')?.classList.contains('is-pointing'),
        lit: [...document.querySelectorAll('.hw-map .kl-flow path.kl-line.is-pointed')].map((p) => p.getAttribute('data-line')),
        say: (document.querySelector('.hw-map .hw-say') || {}).textContent?.trim() || '',
      }));
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
      await delay(150);
      const cleared = await page.evaluate(() => !document.querySelector('.hw-map.is-pointing') && !(document.querySelector('.hw-map .hw-say') || {}).textContent?.trim());
      step('pointing at a place lights its lines and says one sentence', pointed.pointing && pointed.lit.includes('a:claude-code') && pointed.say.length > 5 && cleared, { pointed, cleared });
    } else step('a place [data-hw="a:claude-code"] exists on Who is working where', false);
  }
  await pressAt('.is-here .hm-pc-agent');
  step('an agent opens its project', await until('the project', () => /exhibit-site/.test((document.querySelector('.prj-page h1') || {}).textContent || '')));
  await open();
  await page.evaluate(() => document.querySelector('[data-map-node="you"]').focus());
  const cap = await page.evaluate(() => document.querySelector('[data-map-cap]').textContent);
  step('at a place: the line under the map says what travels there and where a press goes', /what you add.*Press to open Your brain/.test(cap), cap);
  await page.pressKey('Enter');
  step('Enter is its press', await until('Your brain', () => !document.querySelector('.wk-page') && location && !document.querySelector('.hm-map')));

  console.log('\nB the map holds every place');
  await open();
  for (const w of [900, 1440, 1920, 375]) for (const n of [0, 1, 2, 3, 5, 8]) {
    await page.setViewport(w, 1900, 1); await delay(120);
    const m = await page.evaluate(async (n1) => {
      const [MM, M, MW] = await Promise.all(['map-model', 'map', 'map-wire'].map((f) => import('/next/views/home/pictures/' + f + '.js')));
      const host = document.querySelector('.wk-moves');
      host.innerHTML = M.mapHtml(MM.mapModel({ domains: 8, projects: 10, harnesses: Array.from({ length: 5 }, (_, i) => ({ id: 'h' + i, label: 'Agent ' + i })), backup: { configured: true }, computers: Array.from({ length: n1 }, (_, i) => 'Office computer number ' + (i + 1)), shared: [{ id: 'x', name: 'Research team', people: 4 }], cloud: { setUp: true }, thisName: 'Studio Mac' }));
      MW.drawMapWires(host.querySelector('.hm-map'));
      const box = (e) => e.getBoundingClientRect(); const map = box(host.querySelector('.hm-map'));
      const cards = [...host.querySelectorAll('.hm-map-node')].map((e) => ({ id: e.dataset.mapNode, r: box(e) }));
      const heads = [...host.querySelectorAll('.hm-map-place')].map((e) => ({ id: 'heading ' + e.textContent, r: box(e) }));
      const over = []; const all = cards.concat(heads);
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i].r, b = all[j].r; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) over.push(all[i].id + ' × ' + all[j].id); }
      for (const c of all) if (c.r.right > map.right || c.r.bottom > map.bottom || c.r.left < map.left) over.push(c.id + ' leaves the map');
      const through = [];
      for (const p of host.querySelectorAll('.hm-map-wire')) for (let k = 0; k <= 40; k++) { const q = p.getPointAtLength(p.getTotalLength() * k / 40); const X = q.x + map.left, Y = q.y + map.top; const c = cards.find((x) => X > x.r.left + 3 && X < x.r.right - 3 && Y > x.r.top + 3 && Y < x.r.bottom - 3); if (c && c.id !== p.dataset.from && c.id !== p.dataset.to) { through.push(p.dataset.edge + ' through ' + c.id); break; } }
      const main = document.getElementById('main');
      return { cards: cards.filter((c) => /^computer/.test(c.id)).length, over, through, h: Math.round(map.height), wide: getComputedStyle(host.querySelector('.hm-map-col')).display !== 'contents', side: main.scrollWidth - main.clientWidth };
    }, n);
    // Narrow: what stands in a further row is reached behind the row before it (its wire goes under the card).
    const wires = m.wide ? m.through : m.through.filter((x) => !/^(backup-c|shared:|folder-)/.test(x) || /^folder-backup/.test(x));
    step(`${w} px, ${n} other computers: no card over another, no wire through one (${m.h} px high)`, !m.over.length && !wires.length && m.side <= 1 && m.cards === (n === 0 || n > 5 ? 1 : n), m);
    if (n === 5) await shot('map-5-' + w);
  }

  console.log('\nC what moves');
  await page.setViewport(1440, 1700, 1); await open();
  // First reading after opening moves nothing on the flow layer.
  await page.evaluate(() => {
    window.__firstMoved = false;
    const layer = document.querySelector('.hw-map .kl-flow');
    if (layer && layer.querySelector('.kl-sign, .kl-glow, .kl-line.is-lit')) window.__firstMoved = true;
    if (layer) {
      window.__firstMo = new MutationObserver(() => { if (layer.querySelector('.kl-sign, .kl-glow, .kl-line.is-lit')) window.__firstMoved = true; });
      window.__firstMo.observe(layer, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
  });
  await delay(1500);
  const firstMoved = await page.evaluate(() => { if (window.__firstMo) window.__firstMo.disconnect(); return window.__firstMoved; });
  step('the first reading after opening moves nothing', !firstMoved);
  await until('at rest after initial breathe', () => document.getAnimations().filter((a) => a.playState === 'running').length === 0, null, 9000);
  const running = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => (a.animationName || 'script') + ' ' + (a.effect.target.className || a.effect.target.tagName)));
  let r = await running();
  step('at rest, once the sign of the agent in use has breathed: nothing is animated', !r.length, r);

  // Real MCP save: within 9 s a .kl-sign travels on a:claude-code in the right direction, and 3 s after end nothing runs.
  const startTripSampler = (lineId, markSame = false) => page.evaluate(([lid, mark]) => {
    window.__trip = { started: false, ended: false, sawSign: false, sameNode: true, pts: [], lineLen: 0, signW: 0 };
    let firstNode = null;
    const tick = () => {
      const sign = document.querySelector('.hw-map .kl-flow .kl-sign[data-sign="' + lid + '"]');
      const p = document.querySelector('.hw-map .kl-flow path.kl-line[data-line="' + lid + '"]');
      if (sign && p) {
        if (!firstNode) { firstNode = sign; if (mark) sign.__same = 1; }
        else if (mark && sign.__same !== 1) window.__trip.sameNode = false;
        const svg = p.ownerSVGElement.getBoundingClientRect();
        const total = p.getTotalLength();
        const p0 = p.getPointAtLength(0);
        const p1 = p.getPointAtLength(total);
        const sx = svg.left + p0.x, sy = svg.top + p0.y;
        const ex = svg.left + p1.x, ey = svg.top + p1.y;
        const dx = ex - sx, dy = ey - sy;
        const len = Math.hypot(dx, dy);
        const sr = sign.getBoundingClientRect();
        if (sr.width > 0 && sr.height > 0 && len > 0) {
          const mx = sr.left + sr.width / 2, my = sr.top + sr.height / 2;
          const proj = ((mx - sx) * dx + (my - sy) * dy) / len;
          window.__trip.lineLen = len;
          window.__trip.signW = Math.max(window.__trip.signW, sr.width);
          window.__trip.pts.push({ proj, mx, my });
        }
        window.__trip.started = true;
        window.__trip.sawSign = true;
      } else if (window.__trip.started && !sign) {
        window.__trip.ended = true;
        return;
      }
      if (!window.__trip.ended) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [lineId, markSame]);

  const evalTrip = () => page.evaluate(() => {
    const t = window.__trip || { pts: [] };
    const pts = t.pts || [];
    const first = pts[0] ? pts[0].proj : 0;
    const last = pts.length ? pts[pts.length - 1].proj : 0;
    const span = last - first;
    // live-flow.js tripShift insets the sign by half its width at each end so it never overlaps a box; max middle travel is lineLen - signW.
    const travelable = Math.max(1, (t.lineLen || 0) - (t.signW || 0));
    return { sawSign: !!t.sawSign, ended: !!t.ended, sameNode: !!t.sameNode, frames: pts.length, first: Math.round(first * 10) / 10, last: Math.round(last * 10) / 10, span: Math.round(span * 10) / 10, lineLen: Math.round((t.lineLen || 0) * 10) / 10, signW: Math.round((t.signW || 0) * 10) / 10, pct: Math.round((span / travelable) * 100) };
  });

  await startTripSampler('a:claude-code', false);
  const save1 = await mcpSave('Real MCP save on the line');
  step('a real MCP process saves a handoff', !!(save1 && save1.result && !save1.result.isError), save1 && save1.result);
  await until('sign finishes travelling within 9 s', () => window.__trip && window.__trip.ended, null, 9000);
  const tr1 = await evalTrip();
  step('within 9 s a .kl-sign travels on that agent’s line (≥ 60 % in the right direction)', tr1.sawSign && tr1.frames >= 4 && tr1.span > 0 && tr1.pct >= 60, tr1);
  await until('sign and glow leave', () => !document.querySelector('.hw-map .kl-flow .kl-sign, .hw-map .kl-flow .kl-glow'), null, 5000);
  await delay(3500);
  const afterSave = await page.evaluate(() => ({ anims: document.getAnimations().length, signs: document.querySelectorAll('.kl-sign').length, glows: document.querySelectorAll('.kl-glow').length }));
  step('3 s after its end nothing runs (no animations, no .kl-sign, no .kl-glow)', afterSave.anims === 0 && afterSave.signs === 0 && afterSave.glows === 0, afterSave);

  // Repaint half way does not stop it.
  await startTripSampler('a:claude-code', true);
  await mcpSave('Real MCP save through a repaint');
  await until('sign mid-flight', () => window.__trip && window.__trip.sawSign, null, 9000);
  await pressAt('[data-kit-seg="month"]');
  await until('sign finishes after repaint', () => window.__trip && window.__trip.ended, null, 6000);
  const tr2 = await evalTrip();
  step('a repaint half way does not stop the travelling sign', tr2.sawSign && tr2.sameNode && tr2.frames >= 4 && tr2.span > 0 && tr2.pct >= 60, tr2);
  await pressAt('[data-kit-seg="week"]');
  await until('back to week and idle', () => document.querySelector('.wk-grid')?.getAttribute('data-range') === 'week' && !document.querySelector('.kl-sign, .kl-glow'), null, 6000);
  await delay(500);

  // With reduced motion: no sign at all, and the words change.
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const beforeReduced = await page.evaluate(() => {
    window.__sawReduced = false;
    const layer = document.querySelector('.hw-map .kl-flow');
    if (layer) {
      window.__redMo = new MutationObserver(() => { if (layer.querySelector('.kl-sign, .kl-glow')) window.__sawReduced = true; });
      window.__redMo.observe(layer, { childList: true, subtree: true });
    }
    return (document.querySelector('.wk-said') || {}).textContent || '';
  });
  await mcpSave('Real MCP save under reduced motion');
  await until('words change under reduced motion', (prev) => ((document.querySelector('.wk-said') || {}).textContent || '') !== prev, beforeReduced, 9000);
  await delay(500);
  const redRes = await page.evaluate(() => {
    if (window.__redMo) window.__redMo.disconnect();
    return { saw: window.__sawReduced, signs: document.querySelectorAll('.kl-sign, .kl-glow').length, said: (document.querySelector('.wk-said') || {}).textContent || '' };
  });
  step('with reduced motion: no sign at all and the words change', !redRes.saw && redRes.signs === 0 && redRes.said !== beforeReduced, { beforeReduced, redRes });
  await page.send('Emulation.setEmulatedMedia', { features: [] }); await delay(300);

  // With the window hidden: no sign at all.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    window.__sawHidden = false;
    const layer = document.querySelector('.hw-map .kl-flow');
    if (layer) {
      window.__hidMo = new MutationObserver(() => { if (layer.querySelector('.kl-sign, .kl-glow')) window.__sawHidden = true; });
      window.__hidMo.observe(layer, { childList: true, subtree: true });
    }
  });
  await mcpSave('Real MCP save while window is hidden');
  await delay(6500);
  const hidRes = await page.evaluate(() => {
    if (window.__hidMo) window.__hidMo.disconnect();
    const out = { saw: window.__sawHidden, signs: document.querySelectorAll('.kl-sign, .kl-glow').length };
    delete document.hidden; delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
    return out;
  });
  step('with the window hidden: no sign at all', !hidRes.saw && hidRes.signs === 0, hidRes);
  await until('idle after unhiding', () => !document.querySelector('.kl-sign, .kl-glow'), null, 8000);
  await delay(500);

  await page.evaluate(async () => {
    window.__job = { running: { id: 1, kind: 'sync', startedAt: new Date().toISOString(), steps: [] }, last: null, phone: null };
    window.__do = (id, n) => { for (const s of window.__job.running.steps) if (s.state === 'doing') s.state = 'done'; window.__job.running.steps.push({ id, state: 'doing', startedAt: new Date().toISOString(), ...(n ? { n } : {}) }); };
    const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
    window.__answer['/api/sync/job'] = async () => json(window.__job);
    window.__answer['/api/sync/sync'] = () => new Promise((res) => { window.__end = () => { const j = window.__job; for (const s of j.running.steps) s.state = 'done'; j.last = { ...j.running, state: 'done', finishedAt: new Date().toISOString() }; j.running = null; res(json({ pushResult: { pushed: true, filesChanged: 3 } })); }; });
    // This world has no Backup: the page is given one, as a person's has.
    window.__sr = await import('/next/shared/sync-run.js');
    const st = await import('/next/shared/sync-status.js');
    window.__answer['/api/sync/status'] = async () => json({ configured: true, changesCount: 3, needs: [], needsCount: 0, lastSync: new Date(Date.now() - 36e5).toISOString(), repoUrl: 'https://github.com/a/b' });
    await st.readSyncStatus({ origin: 'test' });
  });
  await until('Backup on the map', () => /Waiting/.test(document.querySelector('[data-map-node="backup"]').textContent));
  await page.evaluate(() => { window.__do('look'); });
  await pressAt('#hm-back-up-here');
  const st = () => page.evaluate(() => ({ backup: document.querySelector('[data-map-node="backup"]').textContent, box: document.querySelector('.hw-backup[data-hw="backup"]').className, words: document.querySelector('.hw-backup[data-hw="backup"]').textContent, run: (document.querySelector('.hm-run-host .kl-run') || {}).className || '', label: (document.querySelector('.hm-run-host .kl-run') || {}).textContent || '' }));
  await until('Backing up', () => /Backing up…/.test(document.querySelector('[data-map-node="backup"]').textContent)); await delay(700);
  let s = await st();
  step('it looks for changes here: both pictures say so, the box breathes, nothing travels', /is-busy/.test(s.box) && !s.run && /Looking for changes here…/.test(s.words), s);
  await page.evaluate(() => window.__do('send', 3)); await until('the runner', () => document.querySelector('.hm-run-host .kl-run.is-going')); s = await st();
  const pos = []; for (let i = 0; i < 8; i++) { pos.push(await page.evaluate(() => Math.round(document.querySelector('.hm-run-host .kl-run > span').getBoundingClientRect().left * 10) / 10)); await shot('run-' + i); await delay(170); }
  step('it sends 3 changes: the Backup page’s runner goes along the wire with its number (' + pos.join(' ') + ')', s.label === '3' && new Set(pos).size > 3 && /Sending 3 changes/.test(s.words), { s, pos });
  await page.evaluate(() => { document.querySelector('.hm-run-host .kl-run').__same = 1; });
  await pressAt('[data-kit-seg="month"]'); await delay(700);
  step('a repaint does not start the journey again', await page.evaluate(() => document.querySelector('.hm-run-host .kl-run').__same === 1));
  await page.evaluate(() => window.__end()); await until('the end', () => !document.querySelector('.hm-run-host .kl-run') && !/Backing up…/.test(document.querySelector('[data-map-node="backup"]').textContent)); await delay(1500);
  r = await running();
  step('it ended: the runner has left, nothing on the pictures moves', !r.filter((x) => /hm-|kl-|wk-/.test(x)).length, r);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await page.evaluate(() => { window.__job = { running: { id: 2, kind: 'sync', startedAt: new Date().toISOString(), steps: [] }, last: null, phone: null }; window.__do('send', 3); window.__sr.startSyncRun('sync'); });
  await until('the runner', () => document.querySelector('.hm-run-host .kl-run')); await delay(300);
  r = await running(); s = await st();
  step('reduced motion: the same state, standing still', !r.filter((x) => /hm-|kl-|wk-/.test(x)).length && /Backing up…/.test(s.backup), { r, s });
  await page.evaluate(() => window.__end()); await page.send('Emulation.setEmulatedMedia', { features: [] }); await delay(800);

  console.log('\nD what is asked');
  await open(); await delay(1500);
  await page.evaluate(() => { window.__asked.length = 0; }); await delay(6000);
  const asked = await page.evaluate(() => window.__asked.filter((u) => !/^\/api\/(sync|version)/.test(u)));
  step('left alone, the pictures ask for nothing but the change marks', asked.every((u) => /\/api\/presence\/marks$/.test(String(u && u.url || u))), asked);
  const errs = await page.evaluate(() => window.__err);
  step('no error on the page', !errs.length, errs);
  await open('off');
  const def = await page.evaluate(() => ({ p: document.querySelectorAll('.hm-presence, .hm-map').length, files: performance.getEntriesByType('resource').map((x) => x.name).filter((u) => /home\/(work|pictures)\/.*\.js|\/api\/work/.test(u)) }));
  step('Default: no picture, none of its files loaded, nothing of Pro’s asked', !def.p && !def.files.length, def);
  step('the server wrote no error', !/Error/.test(log), log.slice(-400));
} catch (err) { failed++; console.log('  \x1b[31m✗\x1b[0m stopped: ' + ((err && err.stack) || err)); } finally {
  try { if (conn) await conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  child.kill(); await delay(300);
  rmSync(base, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
