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
 *   · v4.18.0 (contract §7, §8): each agent's task line, ONE Orchestrator tag,
 *     "kept in step", one Needs-you row per orchestrated project, ONE token per
 *     real event (never replayed by the 60 s re-read), no layout shift while it
 *     travels, and under reduced motion no token at all.
 * Fix round 1: every reading is the REAL route's, over the one consistent
 * world of scripts/fixtures/world-v412/ (no shim, no `force`).
 *
 *   node scripts/e2e-home.mjs [--shots <dir>] [--keep]
 */
import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { buildWorld, SERVER_PRELOAD, DOMAIN } from './fixtures/world-v412/world.mjs';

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

// ── the isolated world (the one consistent world, fix round 1) ─────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-home-'));
const W = buildWorld(base);
// v4.13.0 (P2, N-8): ONE optional need in the same world, so "Not now" has a
// row to press — a page named the same in two folders is a Health CHOICE
// (crossFolderDupes). Written here, in this suite only; the world is unchanged.
{
  const ent = path.join(W.ws.domains, DOMAIN, 'wiki', 'entities');
  const first = readdirSync(ent).filter((f) => f.endsWith('.md')).sort()[0];
  copyFileSync(path.join(ent, first), path.join(W.ws.domains, DOMAIN, 'wiki', 'concepts', first));
}

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, W.env, { PORT: String(port), CURATOR_NO_OPEN: '1' });
const child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

await fetch(origin + '/api/sync/remote-status').catch(() => null);
for (const p of ['exhibit-site', 'lecture-series']) await fetch(origin + '/api/setup/projects/' + DOMAIN + '/' + p).catch(() => null);
// v4.13.0: the free local Health scan records the choice Home counts.
await fetch(origin + '/api/health/' + DOMAIN).catch(() => null);
// What the REAL route says is in use now — the page must say exactly that.
const PRES = await (await fetch(origin + '/api/presence')).json();
const LIVE_IDS = PRES.here.filter((x) => x.inUseNow === true).map((x) => x.id).sort().join();

let browser = null;
let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 1000, 1);
  // v4.13.0 (integrated): the REAL snooze route and rule — no stand-in. A
  // server or build without them fails here, never passes on a stand-in.
  {
    const route = (await fetch(origin + '/api/needs/snooze').catch(() => ({ status: 0 }))).status;
    const rule = await fetch(origin + '/next/shared/needs-snooze-rule.js').then((r) => r.ok && /javascript/.test(r.headers.get('content-type') || '')).catch(() => false);
    step('the real snooze route (GET /api/needs/snooze 200) and rule module are served', route === 200 && rule, JSON.stringify({ route, rule }));
  }
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await page.navigate(origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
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
    // The shell reopens the last view: a press that went to Projects (C-14) must not decide where this lands.
    await page.evaluate(() => { try { localStorage.setItem('curator-next-view', 'home'); } catch { /* */ } }).catch(() => null);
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
      // v4.21.0 (owner-approved order): Needs you, then Who is working where, then How your knowledge moves, then the brains.
      first: (() => { const at = (q) => all.indexOf(document.querySelector(q)); const n = at('.hm-needs'), p = at('.hm-presence'), m = at('.hm-map-sec'), c = at('.hm-cards');
        return p >= 0 && m > p && c > m && (n < 0 || n < p); })(),
      here: here ? here.textContent.replace(/\s+/g, ' ') : '',
      other: other ? other.textContent.replace(/\s+/g, ' ') : '',
      live: [...pres.querySelectorAll('[data-live="1"]')].map((x) => x.closest('[data-presence]') && x.closest('[data-presence]').getAttribute('data-presence')),
      subline: ((document.querySelector('.kit-op-subline') || {}).textContent || '').replace(/\s+/g, ' '),
    };
  });
  step('v4.21.0: Needs you, then Who is working where, then How your knowledge moves, then the brains', h1.first, JSON.stringify(h1));
  step('h1: "in use now" only where the real /api/presence says inUseNow', h1.live.slice().sort().join() === LIVE_IDS && LIVE_IDS.includes('codex'), JSON.stringify({ page: h1.live, route: LIVE_IDS }));
  // v4.13.0 (m1, N-6): RETIRED BY NAME "asked your notes … · a chat app" — the chat is the Claude app row's quiet sub-line.
  // Integration: when the Claude app's Code tab is not used here, P1 lists it under Set up later
  // carrying its chat line — on its row, or on that line, never a row of its own.
  step('m1: the Claude app’s chat says "its chat: last searched your brain …", never "in use now"', (/Claude app[^·]{0,40}its chat: last searched your brain /.test(h1.here) || /\+\d+ more[^]*Claude app/.test(h1.here)) && !/Claude app\s*its chat[^·]*in use now/.test(h1.here), h1.here);
  step('h1: an agent harness that saved here just now is never "Set up later" (Antigravity, C-3)', !/Set up later here:[^]*Antigravity/.test(h1.here) && /Antigravity/.test(h1.here), h1.here);
  // v4.13.0 (N-5, words.js AS_OF_BACKUP): RETIRED BY NAME "as of its last backup, ‹age›" and "saved ‹project› ‹age›".
  step('m1: the other computer is "as of its backup ‹age›", shows only its save and the honesty ⓘ',
    /MacBook Pro/.test(h1.other) && /as of its backup 20 min ago/.test(h1.other) && /exhibit-site · last save 6 days ago/.test(h1.other) && /we only know what they saved — not their setup/.test(h1.other)
    && !/\b(used|in use|Resumes|connected)\b/.test(h1.other), h1.other);
  step('C-1: the header says "This computer: Mac mini"', /This computer: Mac mini/.test(h1.subline), h1.subline);
  // Audit M1 (2026-12-10): Rename on Home was a dead button (no mount token). A REAL pointer press opens the drawer.
  await pressAt('#hm-cn-rename');
  step('M1: a real press on Rename (Home) opens the name drawer with the computer\'s name in the field', await until('the name drawer', () => { const i = document.getElementById('cn-name-input'); return i ? i.value : null; }, null, 8000).then((v) => /Mac mini/.test(v)).catch(() => false));
  await pressAt('#reader-root [data-drawer-close]');
  await until('the drawer to close', () => !document.querySelector('#reader-root .reader-panel'), null, 6000).catch(() => null);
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
  // ── v4.21.0: How your knowledge moves (design A), in a real browser ──
  {
    const wires = await page.evaluate(() => document.querySelectorAll('.hm-map .hm-map-wire').length);
    step('v4.21.0: the map is drawn with its wires from the real boxes', wires >= 4, String(wires));
    // Release review of v4.22.0: Home's next reading emptied the layer and nothing drew it again.
    await page.evaluate(() => { window.__reads = 0; const f = window.fetch; window.fetch = (u, o) => f(u, o).then((r) => { if (/\/api\/presence/.test(String(u))) window.__reads++; return r; }); document.dispatchEvent(new CustomEvent('curator:setup-changed')); });
    await until('the next reading', () => window.__reads > 0);
    await delay(1500);
    const laid = await page.evaluate(() => document.querySelectorAll('.hm-map .hm-map-wire').length);
    step('★ and still after Home has read again', laid === wires, JSON.stringify({ wires, laid }));
    for (const w of [375, 320]) {
      await page.setViewport(w, 900, 1); await delay(500);
      const cut = await page.evaluate(() => {
        const bad = [...document.querySelectorAll('.hm-map-title, .hm-map-sub, .hm-row-title, .hm-row-sub')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
        for (const k of document.querySelectorAll('.hm-map-mk')) { const a = k.firstElementChild.getBoundingClientRect(); const n = k.closest('.hm-map-node').getBoundingClientRect(); if (a.right > n.right - 6) bad.push('mark: ' + k.textContent); }
        const l = document.querySelector('.hm-page .kit-op-subline').getBoundingClientRect(); const h = document.querySelector('.hm-body > .hm-needs .hm-sec-head').getBoundingClientRect();
        return { bad, gap: h.top - l.bottom, wires: document.querySelectorAll('.hm-map .hm-map-wire').length, wide: document.scrollingElement.scrollWidth - innerWidth };
      });
      step('★ ' + w + ' px: every fact of the map and the cards in full, Needs you clear of the line above it', !cut.bad.length && cut.gap >= 16 && cut.wires === wires && cut.wide <= 0, JSON.stringify(cut));
      await shot('h1-home-' + w);
    }
    await page.setViewport(1440, 1000, 1); await delay(400);
    const pt = await page.evaluate(() => {
      const el = document.querySelector('[data-map-node="backup"]'); el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y });
    await delay(250);
    const lit = await page.evaluate(() => ({ wires: document.querySelectorAll('.hm-map-wire.is-lit').length, cap: (document.querySelector('[data-map-cap]') || {}).textContent || '' }));
    step('v4.21.0: pointing at Backup lights its routes and says where a press goes', lit.wires >= 2 && /Backup/.test(lit.cap) && (/Press to open/.test(lit.cap) || /set up/i.test(lit.cap)), JSON.stringify(lit));
    const fit = async (w) => {
      await page.setViewport(w, 1000, 1); await delay(400);
      return page.evaluate(() => { const m = document.querySelector('.hm-map'); const g = m.getBoundingClientRect(); return [...m.querySelectorAll('.hm-map-node')].every((n) => { const r = n.getBoundingClientRect(); return r.right <= g.right + 1 && r.left >= g.left - 1; }) && document.scrollingElement.scrollWidth <= innerWidth + 1; });
    };
    for (const w of [1440, 1000, 720]) step('v4.21.0: at ' + w + ' px every node sits inside the map, no sideways scroll', await fit(w));
    if (SHOTS) {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
      for (const [w, theme] of [[1440, 'dark'], [1440, 'light'], [1000, 'dark'], [1000, 'light'], [720, 'dark']]) {
        await page.setViewport(w, 1000, 1);
        await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); document.querySelector('.hm-map-sec').scrollIntoView({ block: 'start' }); }, theme);
        await delay(400);
        await shot('v421-map-' + w + '-' + theme);
      }
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await page.setViewport(1440, 1000, 1);
      const full = await page.evaluate(() => { const m = document.getElementById('main'); return Math.ceil(Math.max(document.scrollingElement.scrollHeight, m ? m.scrollHeight + m.getBoundingClientRect().top : 0)); });
      await page.setViewport(1440, Math.min(full + 40, 6000), 1); await delay(500);
      await page.evaluate(() => { window.scrollTo(0, 0); const m = document.getElementById('main'); if (m) m.scrollTop = 0; });
      await shot('v421-home-full-1440-dark');
    }
    await page.setViewport(1440, 1000, 1); await delay(300);
    const before = await page.evaluate(() => { window.__clicks = []; document.addEventListener('click', (e) => { window.__clicks.push(String(e.target.className && e.target.className.baseVal !== undefined ? e.target.className.baseVal : e.target.className) + '@' + e.defaultPrevented); }, true); const w = console.warn; window.__warns = []; console.warn = (...a) => { window.__warns.push(a.join(' ')); w(...a); }; const n = document.querySelector('[data-map-node="you"]'); return { act: n.getAttribute('data-hm-act'), role: n.getAttribute('role'), bound: !!n.__hmBound }; });
    await pressAt('[data-map-node="you"]');
    await until('Your brain', () => !document.querySelector('.hm-page'), null, 8000).catch(() => null);
    const after = await page.evaluate(() => ({ active: (() => { try { return localStorage.getItem('curator-next-view') || ''; } catch { return ''; } })(), clicks: window.__clicks, warns: window.__warns, hash: location.hash, home: !!document.querySelector('.hm-page'), view: (document.querySelector('[data-view]') || {}).getAttribute ? document.querySelector('[data-view]').getAttribute('data-view') : '' }));
    step('v4.21.0: pressing Your brain on the map opens Your brain', !after.home && after.active === 'domains', JSON.stringify({ before, after }));
    await home();
  }
  const cls = await page.evaluate(() => window.__cls || 0);
  // Home's own content only (the shell's boot swap is not Home's); 0.1 is the
  // web's own "good" line for a first visit, which has nothing cached to draw.
  step('fluency: Home\'s own content barely moves once painted (CLS ' + cls.toFixed(3) + ' ≤ 0.1)', cls <= 0.1, JSON.stringify(await page.evaluate(() => window.__clsSrc)));
  // v4.17.1 (item 5): the model-update banner sits ABOVE the view. Drawn after Home it pushed Home
  // down ~115 px a moment after boot — a shift the count above never saw (its source is the view
  // root, before .hm-page exists). Here its answer is held back 900 ms so it surely arrives after
  // Home could paint: the view itself (#view-root, its page, .hm-page) is never pushed down.
  {
    const held = [];
    const onPaused = async (p) => {
      if (!/\/api\/config\/model-retirement$/.test(new URL(p.request.url).pathname)) return page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
      held.push(Date.now());
      await delay(900);
      page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
    };
    conn.on(page.sessionId, 'Fetch.requestPaused', onPaused);
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/config/model-retirement*', requestStage: 'Request' }] });
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__vrShift = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) for (const x of e.sources || []) if (x.node && (x.node.id === \"view-root\" || (x.node.parentElement && x.node.parentElement.id === \"view-root\") || (x.node.classList && x.node.classList.contains(\"hm-page\"))) && x.currentRect.y - x.previousRect.y > 0.5) window.__vrShift.push([Math.round(e.startTime), String(x.node.id || x.node.className || x.node.nodeName).slice(0, 40), Math.round(x.previousRect.y), Math.round(x.currentRect.y)]); }).observe({ type: "layout-shift", buffered: true }); } catch (e) {}' });
    await home();
    await delay(1200);
    const r5 = await page.evaluate(() => {
      const b = document.getElementById('model-retirement-banner'); const vr = document.getElementById('view-root');
      return { banner: !!b, above: !!(b && vr && (b.compareDocumentPosition(vr) & Node.DOCUMENT_POSITION_FOLLOWING)), shifts: window.__vrShift || [] };
    });
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {});
    await page.send('Fetch.disable').catch(() => {});
    step('item 5: the model-update banner (answer held back 900 ms) is drawn above Home', held.length > 0 && r5.banner && r5.above, JSON.stringify({ held: held.length, ...r5 }));
    step('item 5: the view is never pushed down when the banner arrives (Home waits for it; #view-root and .hm-page never move down)', r5.shifts.length === 0, JSON.stringify(r5.shifts));
  }
  // The scan finished: the card shows its kept result, not "checking…".
  {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__v412fx && (window.__v412fx.background = { ok: true, running: null, waiting: 0, lastAt: new Date().toISOString(), paused: null });' });
    await home();
    const after = await page.evaluate(async () => (await fetch('/api/health/background')).json());
    if (!after.running) step('C-7: once the scan is not reading, no card says "checking…" (the kept result shows)', !(await page.evaluate(() => /checking…/.test(document.querySelector('.hm-cards').textContent))));
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
  // v4.17.0 (owner A8, s05b): RETIRED BY NAME 'C-14: Home's "Fix it in Handoffs ›" lands on the project…' —
  // a project's need on Home is ONE "Fix in Setup": a real press opens Setup docked beside Home, and
  // closing Setup hands focus back to the door (contract §3.8).
  step('no Setup chip on Home (the rail is the one door to Setup; storyboard s05b)', await page.evaluate(() => !document.querySelector('#hm-setup-chip, [data-hm-act="setup"]') && !/Setup · \d+ of \d+/.test(document.querySelector('.kit-op-head, .hm-page').textContent)));
  const fix = await page.evaluate(() => { const b = document.querySelector('.hm-need[data-brain="agents"] [data-setup-door]'); return b ? { id: b.id, words: b.textContent.trim() } : null; });
  if (fix) {
    step('a project’s need carries ONE door, "Fix in Setup"', fix.words === 'Fix in Setup', JSON.stringify(fix));
    await pressAt('#' + fix.id);
    const opened = await until('Setup', () => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden && d.textContent.trim().length > 20 && !!document.querySelector('.hm-page'); }, null, 8000).then(() => true, () => false);
    step('a real press on it opens Setup docked beside Home (Home stays)', opened);
    if (opened) {
      await pressAt('#setup-dock [data-su-act="dismiss"][data-su-close]');
      await until('Setup closed', () => { const d = document.getElementById('setup-dock'); return !d || d.hidden; }, null, 6000).catch(() => null);
      const a = await page.evaluate(() => (document.activeElement || {}).id || '');
      step('closing Setup hands focus back to the door', a === fix.id, a);
    }
  } else {
    step('Needs you: no project need in this world (nothing to press) — the list says so', await page.evaluate(() => !document.querySelector('.hm-need[data-brain="agents"]')));
  }

  // ── v4.13.0 P2 (m1; N-4, N-8) — real pointer presses ────────────────────
  {
    const legend = await page.evaluate(() => ((document.querySelector('.hm-pc-legend') || {}).textContent || '').replace(/\s+/g, ' '));
    step('m1: the legend under the picture says in use now · open now · used 3 days ago (an example, v4.15.1)', /in use now asked The Curator in the last 10 min/.test(legend) && /open now connected, not asking yet/.test(legend) && /used 3 days ago when it last asked \(an example\)/.test(legend) && !/‹age›/.test(legend), legend);
    // What the REAL route says is open now — the page says exactly that (none in a world without P1's open bridge).
    const OPEN_IDS = (PRES.here || []).filter((x) => x.openNow === true && x.inUseNow !== true).map((x) => x.id).sort().join();
    const pageOpen = await page.evaluate(() => [...document.querySelectorAll('.hm-pc-chip[data-pc-state="open-now"]')].map((x) => x.getAttribute('data-presence')).sort().join());
    step('N-4: "open now" only where the real /api/presence says openNow (route: [' + OPEN_IDS + '])', pageOpen === OPEN_IDS, JSON.stringify({ page: pageOpen, route: OPEN_IDS }));
    step('N-4: open now is never under "Set up later"', await page.evaluate(() => { const idle = (document.querySelector('.hm-pc-idle') || {}).textContent || ''; return ![...document.querySelectorAll('.hm-pc-chip[data-pc-state="open-now"] .hm-pc-name')].some((n) => idle.includes(n.textContent)); }));
    step('N-6: the Claude app is named ONCE on this computer (one row, or once on the Set up later line)', await page.evaluate(() => { const node = document.querySelector('.hm-pc-node.is-here'); const rows = node.querySelectorAll('[data-presence="claude-desktop"]').length; const idle = ((node.querySelector('.hm-pc-idle') || {}).textContent || '').split('Claude app').length - 1; return rows + idle === 1; }));
    const railCount = () => page.evaluate(() => { const b = document.querySelector('#rail .rail-btn[data-view="home"] .rail-need'); return b ? Number(b.textContent.replace(/\D/g, '')) : 0; });
    const bandCount = () => page.evaluate(() => document.querySelectorAll('.hm-needs-list:not(.hm-snoozed-list) > .hm-need').length);
    const rowSel = '.hm-need[data-need="you:' + DOMAIN + '"]';
    const hasRow = await page.evaluate((s) => !!document.querySelector(s), rowSel);
    step('N-8: the Health choice is a Needs you row with "Not now · back in 3 days"', hasRow && await page.evaluate((s) => /Not now · back in 3 days/.test(document.querySelector(s).textContent), rowSel),
      await page.evaluate(() => (document.querySelector('.hm-needs') || {}).textContent));
    step('N-8: a Backup need never offers Not now', await page.evaluate(() => [...document.querySelectorAll('.hm-need[data-brain="backup"]')].every((r) => !r.querySelector('[data-hm-act="snooze"]'))
      && document.querySelectorAll('.hm-need[data-brain="backup"]').length > 0));
    const before = { rail: await railCount(), band: await bandCount(), grey: await page.evaluate((x) => !!document.querySelector('.hm-lvl-grey ' + x), rowSel) };
    await shot('h1-v4130-needs-before-snooze');
    if (hasRow) {
      await pressAt(rowSel + ' [data-hm-act="snooze"]');
      await until('the row left the count', (s) => !document.querySelector(s) && !!document.querySelector('.hm-snoozed'), rowSel, 15000);
      const after = { rail: await railCount(), band: await bandCount() };
      // v4.17.1 (A31 rule 1, picture 01b): a Health choice is a GREY row ("When you have time"); the rail's
      // Home badge counts red + amber only, so Not now takes it off Home's list and the badge stays.
      step('N-8: Not now (a real press) takes the grey Health row off the list (one fewer); the rail\'s red + amber badge is unchanged', before.grey && after.band === before.band - 1 && after.rail === before.rail, JSON.stringify({ before, after }));
      const line = await page.evaluate(() => { const p = document.querySelector('.hm-snoozed'); const r = p.getBoundingClientRect(); return { t: p.textContent.replace(/\s+/g, ' '), visible: r.width > 0 && r.height > 0 && getComputedStyle(p).visibility !== 'hidden' }; });
      step('never-hide: the snoozed need stays visible — "1 snoozed · back ‹day›" with what it is', line.visible && /1 snoozed · back (Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+ \w{3}/.test(line.t) && /Early Computing · 1 choice/.test(line.t), JSON.stringify(line));
      step('the Your brain card says it in grey ("1 choice · snoozed"), no ◆', await page.evaluate(() => { const r = [...document.querySelectorAll('.hm-card[data-brain="you"] .hm-row')].find((x) => /Early Computing/.test(x.textContent)); const m = r && r.querySelector('.hm-mk'); return !!m && m.getAttribute('data-state') === 'off' && /1 choice · snoozed/.test(m.textContent); }));
      step('focus never lands on the page body after Not now', await page.evaluate(() => document.activeElement && document.activeElement !== document.body));
      await shot('h3-home-snoozed');
      // Show → the drawer, then Show again (real presses).
      await pressAt('#hm-snoozed-show');
      await until('the snoozed drawer', () => { const r = document.getElementById('reader-root'); return r && /Show again/.test(r.textContent) ? 1 : null; }, null, 10000);
      await shot('h4-home-snoozed-drawer');
      step('Show opens the right-side drawer listing the snoozed need with its day', await page.evaluate(() => /Early Computing/.test(document.getElementById('reader-root').textContent) && /back (Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+/.test(document.getElementById('reader-root').textContent)));
      await pressAt('#reader-root [data-hm-unsnooze]');
      await until('the row is back', (s) => !!document.querySelector(s), rowSel, 15000);
      const back = { rail: await railCount(), band: await bandCount() };
      step('Show again (a real press) brings it back into the counts', back.band === before.band && back.rail === before.rail && await page.evaluate(() => !document.querySelector('.hm-snoozed')), JSON.stringify({ before, back }));
      await page.evaluate(() => { const c = document.querySelector('#reader-root [data-drawer-close]'); if (c) c.click(); });
    }
    // The world's changes are old, so Needs you holds them: the same changes are not said a second time in a chip (release review of v4.22.0).
    const said = await page.evaluate(() => { const t = document.querySelector('.hm-page').innerText; return { chip: !!document.querySelector('.hm-backup-chip'), need: (document.querySelector('[data-need="backup:stale-changes"]') || {}).innerText || '', times: (t.match(/\d+ changes? (?:since your last backup|not backed up)/g) || []).length }; });
    // v4.17.0 (SIMPLIFY #5): ONE "Back up now" on Home.
    const backUps = await page.evaluate(() => [...document.querySelectorAll('#view-root button')].filter((b) => b.offsetParent !== null && b.textContent.trim() === 'Back up now').length);
    step('the waiting changes are said once, in Needs you, with the ONE "Back up now"', !said.chip && said.times === 1 && /\d+ changes? not backed up/.test(said.need) && backUps === 1, JSON.stringify({ said, backUps }));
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
  // ── v4.18.0 ALIVE (contract §6, §7, §8): the §6 presence fields, layered onto the REAL
  // readings in the page (the store's routes land in a parallel package; the shape is §6's).
  // Checks the task lines, the ONE Orchestrator tag, kept in step, the Needs-you row per
  // project, the one motion (once, on a real event, no layout shift) and reduced motion.
  {
    const ALIVE = `(() => {
      window.__tokens = [];
      new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeType === 1 && n.classList.contains('hm-pc-token')) {
        let path = ''; try { const a = n.getAnimations()[0]; path = a ? String(a.effect.getKeyframes()[0].offsetPath || '') : ''; } catch (e) { path = 'err'; }
        window.__tokens.push({ id: n.getAttribute('data-pc-token'), path, at: performance.now() }); } }).observe(document, { childList: true, subtree: true });
      const of = window.fetch;
      const at = new Date(Date.now() - 3000).toISOString();
      window.fetch = async (u, o) => {
        const r = await of(u, o);
        const url = String(u && u.url ? u.url : u);
        if (!r.ok) return r;
        if (/\\/api\\/presence(\\?|$)/.test(url)) {
          const j = await r.clone().json();
          const hs = (j.here || []).filter((h) => h.kind !== 'chat-app');
          if (hs[0]) Object.assign(hs[0], { agent: hs[0].id + '/here-m', role: 'orchestrator', task: { project: 'exhibit-site', id: 'T-006', title: 'Filter chips', state: 'in-review', as: 'review' } });
          if (hs[1]) Object.assign(hs[1], { agent: hs[1].id + '/here-m', role: null, task: { project: 'exhibit-site', id: 'T-004', title: 'Results page', state: 'in-progress' } });
          const oc = (j.others || [])[0];
          if (oc) { oc.sentAt = new Date(Date.now() - 60000).toISOString(); j.lane = { on: true, trouble: null, sentAt: oc.sentAt, checkedAt: oc.sentAt, arrivedAt: oc.sentAt, openSince: null, backupConnected: true }; oc.route = 'lane'; oc.laneAt = new Date(Date.now() - 60000).toISOString(); const s = (oc.saves || [])[0]; if (s) Object.assign(s, { agent: s.harnessId + '/there-m', role: null, task: { project: 'exhibit-site', id: 'T-009', title: 'Highlight matches', state: 'in-progress' } }); }
          const s0 = oc && (oc.saves || [])[0];
          j.events = s0 && hs[0] ? [{ kind: 'task-moved', at, from: s0.harnessId + '/there-m', to: hs[0].id + '/here-m', id: 'T-006' }] : [];
          return new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        if (/\\/api\\/needs(\\?|$)/.test(url)) {
          const j = await r.clone().json();
          j.rows = [{ kind: 'tasks', level: 'amber', domain: '${DOMAIN}', project: 'exhibit-site', title: 'exhibit-site', tasks: [{ id: 'T-007', why: 'merge' }, { id: 'T-005', why: 'blocked' }],
            fix: { kind: 'page', label: 'Review…', target: { view: 'projects', tab: 'now', task: 'T-007', domain: '${DOMAIN}', project: 'exhibit-site' } } }];
          return new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return r;
      };
    })();`;
    await page.setViewport(1440, 1000, 1);
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: ALIVE });
    await home();
    await delay(1600);
    const a = await page.evaluate(() => ({
      tasks: [...document.querySelectorAll('.hm-pc-task')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()),
      tags: document.querySelectorAll('[data-pc-orch]').length,
      orchRow: (document.querySelector('[data-pc-orch]') || { closest: () => null }).closest('[data-pc-agent]') ? document.querySelector('[data-pc-orch]').closest('[data-pc-agent]').getAttribute('data-pc-agent') : '',
      instep: [...document.querySelectorAll('.hm-pc-instep .hm-pc-asof')].map((x) => x.textContent),
      wires: document.querySelectorAll('.hm-pc-wires path').length,
      tokens: window.__tokens, left: document.querySelectorAll('.hm-pc-token').length,
      landed: !!document.querySelector('.hm-pc-task.is-landed[data-task="T-006"]'),
      need: [...document.querySelectorAll('.hm-need[data-need^="tasks:"]')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()),
      ring: (() => { const m = document.querySelector('.hm-pc-chip.is-live .hm-pc-mono'); return m ? getComputedStyle(m, '::after').animationName : ''; })(),
      cls: window.__cls,
      sentence: (document.querySelector('.hm-page') || {}).textContent || '',
    }));
    step('v4.18: each agent shows its task (T-006 reviewing Filter chips · T-004 Results page · T-009 on the other computer)', a.tasks.some((t) => /T-006\s*reviewing Filter chips\s*In review/.test(t)) && a.tasks.some((t) => /T-004\s*Results page\s*In progress/.test(t)) && a.tasks.some((t) => /T-009\s*Highlight matches/.test(t)), JSON.stringify(a.tasks));
    step('v4.18: ONE Orchestrator tag, on the orchestrator\'s row', a.tags === 1 && /\/here-m$/.test(a.orchRow), JSON.stringify(a));
    step('v4.18: the other computer reads "last change 1 min ago" (v4.19.0); the wires are laid', a.instep.some((t) => /last change (1 min ago|just now)/.test(t)) && a.wires >= 2, JSON.stringify(a));
    step('v4.18: the real event sent ONE token T-006 along an offset-path, and it has landed (gone, the line washed)', a.tokens.length === 1 && a.tokens[0].id === 'T-006' && /^path\(["']M/.test(a.tokens[0].path) && a.left === 0, JSON.stringify(a.tokens));
    step('v4.22: Needs you has ONE row for the project, the question first: "T-005 asks … · T-007 waits for your merge", Review…', a.need.length === 1 && /T-005 (asks you a question|asks: “[^”]*”) · T-007 waits for your merge/.test(a.need[0]) && /Review…/.test(a.need[0]), JSON.stringify(a.need));
    step('v4.18: the sentence above the map says who works on what ("… agents are working on project exhibit-site", picture 01)', /(Two|Three|Four|Five) agents are working on project exhibit-site\./.test(a.sentence), a.sentence.replace(/\s+/g, ' ').slice(0, 200));
    step('v4.19.1: in use now is a still ring (a state never moves)', a.ring === 'none', a.ring);
    step('v4.18: the motion moves no box (CLS ' + Number(a.cls).toFixed(3) + ' ≤ 0.1)', a.cls <= 0.1, JSON.stringify(await page.evaluate(() => window.__clsSrc)));
    await delay(61500);
    step('v4.18: the 60 s re-read of presence never replays the same event (still one token)', await page.evaluate(() => window.__tokens.length) === 1, JSON.stringify(await page.evaluate(() => window.__tokens)));
    await shot('v418-home-alive');
    // Reduced motion: the end state only — no token is ever made, the ring is still.
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await home();
    await delay(1600);
    const r = await page.evaluate(() => ({ tokens: window.__tokens.length, tasks: document.querySelectorAll('.hm-pc-task').length,
      ring: (() => { const m = document.querySelector('.hm-pc-chip.is-live .hm-pc-mono'); return m ? getComputedStyle(m, '::after').animationName : ''; })() }));
    step('v4.18 reduced motion: no token, no offset-path animation; the lines say the end state; the ring is still', r.tokens === 0 && r.tasks >= 3 && r.ring === 'none', JSON.stringify(r));
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  }
  // ── v4.19.0 (U3; pictures 01, 09): the one door, then people. Layered onto the real readings as above.
  {
    const layer = (lane, people) => `(() => { const of = window.fetch; const ago = (m) => new Date(Date.now() - m * 60000 - 5000).toISOString(); window.__teamAsked = 0;
      const json = (v) => new Response(JSON.stringify(v), { status: 200, headers: { 'Content-Type': 'application/json' } });
      window.fetch = async (u, o) => { const url = String(u && u.url ? u.url : u);
        if (/\\/api\\/team\\//.test(url)) { window.__teamAsked++; return json({ ok: true, on: ${people}, repo: 'acme-demo/platform-brain', team: ${people} ? { brain: { id: 'c1', label: 'Platform team' }, connection: { checkedAt: ago(1) } } : null }); }
        const r = await of(u, o);
        if (/\\/api\\/presence(\\?|$)/.test(url) && r.ok) { const j = await r.clone().json();
          j.lane = { on: ${lane}, trouble: null, sentAt: ago(3), checkedAt: ago(1), arrivedAt: ago(9), openSince: null, backupConnected: true }; j.events = [];
          for (const c of j.others) { c.sentAt = ago(9); c.backupAt = c.backupAt || ago(1200); }
          // What the real answer carries with a Team project (routes/computers.js): its people AND where their work travels.
          if (${people}) j.teams = [{ domain: '${DOMAIN}', project: 'exhibit-site', brain: { id: 'c1', label: 'Platform team' }, repo: 'acme-demo/platform-brain', checkedAt: ago(1) }];
          if (${people}) j.people = [{ person: 200, name: 'Ben Ito', asOf: ago(14), confirmation: 'confirmed', saves: [{ harnessId: 'codex', label: 'Codex', computer: 'ThinkPad', at: ago(20), domain: '${DOMAIN}', project: 'exhibit-site', role: null, task: null }] }];
          return json(j); }
        if (/\\/api\\/needs(\\?|$)/.test(url) && r.ok && ${people}) return json({ ok: true, rows: [{ key: 'offer:build:x', kind: 'offer', level: 'amber', domain: '${DOMAIN}', project: 'exhibit-site', title: 'Ana Kos asks you to do T-009 Highlight matches', detail: '14 min ago. Your agents do nothing until you accept.', ids: ['T-009'],
          fix: { kind: 'page', label: 'Read the task…', target: { view: 'projects', tab: 'now', domain: '${DOMAIN}', project: 'exhibit-site', task: 'T-009' } } }] });
        return r; }; })();`;
    // One script at a time: each world replaces the one before it.
    let last = null;
    const world = async (lane, people) => { if (last) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: last }); last = (await page.send('Page.addScriptToEvaluateOnNewDocument', { source: layer(lane, people) })).identifier; await home(); };
    for (const w of [1440, 900, 600]) {
      await page.setViewport(w, 1000, 1);
      await world(false, false);
      step('v4.19 ' + w + ': the backup node says why and holds the one door; no sideways scroll', await page.evaluate(() => { const d = [...document.querySelectorAll('#hm-keep-in-step')].filter((x) => x.getClientRects().length); return d.length === 1 && /handoffs travel only when you back up/.test(d[0].closest('.hm-pc-link').textContent); }) && await noSideways());
    }
    step('v4.19: no Team project: /api/team is never asked', await page.evaluate(() => window.__teamAsked) === 0);
    await page.setViewport(1440, 1000, 1);
    await world(false, false);
    // pressAt scrolls the door to the middle of the screen first: the places are measured after that. Beside the open
    // panel the page is narrower and folds (v4.17.1 A33: the chip wraps, the map stacks), so boxes may move; what must
    // hold is the reader's place: the page does not scroll away, and closing puts every box back where it was.
    const place = () => page.evaluate(() => ({ scroll: document.getElementById('main').scrollTop, presence: document.querySelector('.hm-presence').getBoundingClientRect().top, door: document.querySelector('#hm-keep-in-step').getBoundingClientRect().top }));
    await page.evaluate(() => document.querySelector('#hm-keep-in-step').scrollIntoView({ block: 'center' }));
    const was = await place();
    await pressAt('#hm-keep-in-step');
    await until('Setup at the lane’s card', () => { const d = document.querySelector('.su-dock'); return d && /Keep your computers in step/.test(d.textContent); }, null, 15000);
    const opened = { ...(await place()), inPanel: await page.evaluate(() => document.querySelector('.su-dock').contains(document.activeElement)) };
    step('v4.19: a real press on the door opens the existing card; the page does not scroll away; focus is in the panel', Math.abs(opened.scroll - was.scroll) <= 60 && opened.inPanel, JSON.stringify({ was, opened }));
    await page.evaluate(() => { const b = document.querySelector('.su-dock [aria-label="Close Setup"]'); if (b) b.setAttribute('data-e2e-close', '1'); });
    await pressAt('[data-e2e-close="1"]'); await delay(700);
    const back = await place();
    step('v4.19: closing Setup gives focus back to the door, and every box is where it was', await page.evaluate(() => document.activeElement && document.activeElement.id === 'hm-keep-in-step') && Math.abs(back.presence - was.presence) < 2 && Math.abs(back.door - was.door) < 2, JSON.stringify({ was, back }));
    for (const w of [1440, 900]) {
      await page.setViewport(w, 1200, 1);
      await world(true, true);
      const p = await page.evaluate(() => ({ routes: [...document.querySelectorAll('.hm-pc-route')].map((r) => r.textContent.replace(/\s+/g, ' ')), wires: document.querySelectorAll('.hm-pc-wires path').length, cls: window.__cls }));
      step('v4.19 ' + w + ': two ways to travel, each beside what travels on it, wired; no layout shift', p.routes.length === 2 && /Your backup.*kept in step · checked/.test(p.routes[0]) && /Shared Brain “Platform team”.*Ben Ito.*as of their last update, 14 min ago/.test(p.routes[1]) && p.wires >= 4 && p.cls <= 0.1, JSON.stringify(p));
      step('v4.19 ' + w + ': no sideways scroll', await noSideways());
      await shot('v419-home-people-' + w);
    }
    await pressAt('[data-need="offer:build:x"] [data-hm-act="tasks"]');
    // The page's own loader is a .prj-page too: the project is open when what they know is drawn (this world's need is faked, so it has no board).
    // Home itself stands a moment longer, fading in its own inert layer over the new page (app.js, the leaving layers).
    await until('the project', () => !!document.querySelector('#view-root .prj-page .prj-know') && !document.querySelector('.cur-leaving'), null, 15000).catch(() => null);
    const landed = await page.evaluate(() => ({ title: (document.querySelector('.prj-page h1') || {}).textContent || '', tab: !!document.querySelector('.prj-page .prj-know'), home: !!document.querySelector('.hm-page') }));
    step('v4.19: Read the task… opens the project', /exhibit-site/.test(landed.title) && landed.tab && !landed.home, JSON.stringify(landed));
  }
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
