#!/usr/bin/env node
/**
 * e2e-home.mjs — HOME in a real browser (LIVE_LOCAL; v4.12.0 package C,
 * pictures h1, h2, p1).
 *
 * Starts the app on a free port against an ISOLATED world (the demo
 * workspace, its own user-data and domains dirs, a FAKE HOME,
 * CURATOR_NO_OPEN, CURATOR_TEST_USER_DATA_DIR) and checks, with real
 * pointer presses at coordinates (elementFromPoint + CDP mouse events):
 *   · "Who is working where" is drawn first: this computer live, the other
 *     computer "as of its last backup", only its saves, the honesty line;
 *   · "in use now" is said only where /api/presence says inUseNow;
 *   · a chat app says "asked your notes …", never "in use now";
 *   · a domain the background scan reads says "checking…"; when it is not
 *     reading, the card shows its kept result (C-7);
 *   · a needs press ("Fix it in Next session ›") lands on that project's
 *     Next session with focus in its needs home (C-14);
 *   · no layout shift once painted (CLS by PerformanceObserver), and no
 *     sideways scroll at 375 px (p1).
 * The v4.12.0 routes answer through scripts/fixtures/presence-v412/shim.mjs
 * (the CONTRACT's shapes) only while the server says 404.
 *
 *   node scripts/e2e-home.mjs [--shots <dir>] [--keep]
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { shimSource } from './fixtures/presence-v412/shim.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}

if (!findBrowser()) {
  console.log('⊘ e2e-home: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── the isolated world ─────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-home-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', new Date().toISOString(), '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
});
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains,
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential', computerName: 'Mac mini' }, null, 2), { mode: 0o600 });

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData,
  CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home, CURATOR_NO_BG_HEALTH: '1' });
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

const PRESENCE = JSON.parse(readFileSync(path.join(REPO, 'scripts/fixtures/presence-v412/presence.json'), 'utf8'));
// The fixture's times, moved to now (its 25-min-ago save stays 25 min ago).
const shift = Date.now() - Date.parse(PRESENCE.now);
const moved = JSON.parse(JSON.stringify(PRESENCE), (k, v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v) ? new Date(Date.parse(v) + shift).toISOString() : v));

let browser = null;
let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 1000, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await page.navigate(origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: shimSource({ presence: moved, force: ['presence', 'computers'] }) });
  // Layout shift, counted from the first paint (P7-12 fluency).
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__cls = 0; window.__clsSrc = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput && e.startTime >= (window.__homeAt || 0) && (e.sources || []).some((x) => x.node && x.node.closest && x.node.closest(".hm-page"))) { window.__cls += e.value; for (const x of e.sources || []) window.__clsSrc.push([Math.round(e.value * 1000) / 1000, x.node && x.node.className ? String(x.node.className).slice(0, 40) : (x.node && x.node.nodeName), Math.round(x.previousRect.y), Math.round(x.currentRect.y), Math.round(x.previousRect.height), Math.round(x.currentRect.height)]); } }).observe({ type: "layout-shift", buffered: true }); } catch (e) {}' });

  const until = async (label, fn, arg, ms = 20000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null;
      try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(120);
    }
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast]').forEach((t) => { t.style.display = 'none'; }));
    await delay(150);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const pressAt = async (sel) => {
    const h = await page.evaluate((x) => {
      const el = document.querySelector(x); if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { x: cx, y: cy, ok: !!hit && (hit === el || el.contains(hit)) };
    }, sel);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
  };
  const noSideways = () => page.evaluate(() => {
    const m = document.getElementById('main') || document.scrollingElement;
    return document.scrollingElement.scrollWidth <= window.innerWidth + 1 && (!m || m.scrollWidth <= m.clientWidth + 1);
  });
  const home = async () => {
    await page.navigate(origin);
    await until('Home', () => !!document.querySelector('.hm-page .hm-cards') && !document.querySelector('.hm-card[aria-busy]') && !!document.querySelector('.hm-presence'), null, 30000);
    await delay(800);
  };

  // Fluency is measured from Home's FIRST PAINT (the app's own boot swap
  // into the view is not Home's): the counter starts when .hm-page appears.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__homeAt = Infinity; new MutationObserver((r, o) => { if (document.querySelector(".hm-page")) { window.__homeAt = performance.now(); o.disconnect(); } }).observe(document, { childList: true, subtree: true });' });
  await home();
  const h1 = await page.evaluate(() => {
    const body = document.querySelector('.hm-body');
    const all = [...body.querySelectorAll('*')];
    const pres = document.querySelector('.hm-presence');
    const here = pres.querySelector('.hm-pc-node.is-here');
    const other = pres.querySelector('.hm-pc-node:not(.is-here)');
    return {
      first: all.indexOf(pres) >= 0 && (!document.querySelector('.hm-needs, .hm-clear') || all.indexOf(pres) < all.indexOf(document.querySelector('.hm-needs, .hm-clear'))),
      here: here ? here.textContent.replace(/\s+/g, ' ') : '',
      other: other ? other.textContent.replace(/\s+/g, ' ') : '',
      live: [...pres.querySelectorAll('[data-live="1"]')].map((x) => x.closest('[data-presence]') && x.closest('[data-presence]').getAttribute('data-presence')),
      subline: ((document.querySelector('.kit-op-subline') || {}).textContent || '').replace(/\s+/g, ' '),
    };
  });
  step('h1: "Who is working where" is drawn first, above Needs you', h1.first, JSON.stringify(h1));
  step('h1: "in use now" only where /api/presence says inUseNow (Codex)', h1.live.join() === 'codex', JSON.stringify(h1.live));
  step('h1: the chat app says "asked your notes … · a chat app", never "in use now"', /Claude app\s*asked your notes .* · a chat app/.test(h1.here), h1.here);
  step('h1: "+1 not used lately · Antigravity"', /\+1 not used lately · Antigravity/.test(h1.here), h1.here);
  step('h1: the other computer is "as of its last backup", shows only its save and the honesty ⓘ',
    /MacBook Pro/.test(h1.other) && /as of its last backup, 20 min ago/.test(h1.other) && /saved exhibit-site 25 min ago/.test(h1.other) && /we only know what they saved — not their setup/.test(h1.other)
    && !/\b(used|in use|Resumes|connected)\b/.test(h1.other), h1.other);
  step('C-1: the header says "This computer: Mac mini"', /This computer: Mac mini/.test(h1.subline), h1.subline);
  // C-7: checking… while the background scan reads a domain.
  const bg = await page.evaluate(async () => (await fetch('/api/health/background')).json());
  const cardWord = (slug) => page.evaluate((s) => {
    const rows = [...document.querySelectorAll('.hm-card[data-brain="you"] .hm-row')];
    const r = rows.find((x) => (x.querySelector('.hm-row-title') || {}).textContent && x.textContent.toLowerCase().includes(s.replace(/-/g, ' ').toLowerCase()));
    return r ? ((r.querySelector('.kit-mk-word') || {}).textContent || '') : null;
  }, slug);
  if (bg && bg.running) {
    const w = await cardWord(bg.running);
    step('C-7: the domain the background scan reads says "checking…"', w === 'checking…', String(w));
  } else {
    step('C-7: no scan is reading now, so no card says "checking…"', !(await page.evaluate(() => /checking…/.test(document.querySelector('.hm-cards').textContent))));
  }
  await shot('h1-home-simple');
  const cls = await page.evaluate(() => window.__cls || 0);
  // Home's own content only (the shell's boot swap is not Home's); 0.1 is the
  // web's own "good" line for a first visit, which has nothing cached to draw.
  step('fluency: Home\'s own content barely moves once painted (CLS ' + cls.toFixed(3) + ' ≤ 0.1)', cls <= 0.1, JSON.stringify(await page.evaluate(() => window.__clsSrc)));
  // The scan finished: the card shows its kept result, not "checking…".
  {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__v412fx && (window.__v412fx.background = { ok: true, running: null, waiting: 0, lastAt: new Date().toISOString(), paused: null });' });
    await home();
    const after = await page.evaluate(async () => (await fetch('/api/health/background')).json());
    if (!after.running) step('C-7: once the scan is not reading, no card says "checking…" (the kept result shows)', !(await page.evaluate(() => /checking…/.test(document.querySelector('.hm-cards').textContent))));
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
  // Needs you: a project need goes to Next session's needs home (C-14).
  const fix = await page.evaluate(() => { const b = document.querySelector('.hm-need [data-hm-act="fix-next"]'); return b ? b.id : null; });
  if (fix) {
    await pressAt('#' + fix);
    await until('Projects', () => !!document.querySelector('[data-prj-panel="now"]'), null, 20000);
    const f = await until('focus in the needs home', () => { const h = document.querySelector('.prj-page .kit-home-needs'); const a = document.activeElement; return h && a && h.contains(a) ? 'yes' : null; }, null, 15000).catch(() => null);
    step('C-14: Home\'s "Fix it in Next session ›" lands on Next session with focus in its needs home', f === 'yes');
    await home();
  } else {
    step('Needs you: no project need in this world (nothing to press) — the list says so', await page.evaluate(() => !document.querySelector('.hm-need[data-brain="agents"]')));
  }
  // h2 — Pro: the 24-hour strip.
  await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'pro' }) }); });
  await home();
  step('h2: Pro adds "Activity · last 24 hours" (this computer from its log, the other from its saves)', await page.evaluate(() => /Activity · last 24 hours/.test(document.querySelector('.hm-body').textContent) && !!document.querySelector('.hm-activity svg')));
  await shot('h2-home-presence-pro');
  await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'simple' }) }); });
  // p1 — 375 px.
  await page.setViewport(375, 812, 2);
  await home();
  step('p1: 375 px — no sideways scroll, the presence picture stacks', await noSideways());
  await shot('p1-home-375');
} catch (err) {
  step('the run finished', false, err && err.stack ? err.stack : String(err));
  console.log(serverLog.slice(-2000));
} finally {
  try { if (conn) conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
  child.kill();
  if (!KEEP) rmSync(base, { recursive: true, force: true });
  else console.log('kept: ' + base);
}
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-home: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
