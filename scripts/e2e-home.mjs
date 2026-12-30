#!/usr/bin/env node
/**
 * e2e-home.mjs — HOME in a real browser (LIVE_LOCAL; v4.23.0, the owner's pictures 1 and 2).
 *
 * Three computers, each the real server on a free port with its own invented
 * world (CURATOR_TEST_USER_DATA_DIR, a fake HOME, CURATOR_NO_OPEN):
 *   an owner with agents and a backup (scripts/fixtures/world-v412),
 *   a writer without agents (scripts/demo-domain.mjs), and an empty one.
 * Presses are real pointer events at coordinates (elementFromPoint + CDP).
 *   · the page's order; what the owner took away is gone;
 *   · Not now, Show, Show again; a door into Setup and focus back on it;
 *   · an agent's question in its own words, with who asks, and Review…;
 *   · the ask box: the words typed survive a new reading of Home and a visit
 *     elsewhere, the domain can be chosen by keyboard, Ask starts a NEW
 *     conversation in that domain with that question (no model is called: the
 *     answer is a fixed reply, and no other POST to Ask leaves the page);
 *   · Carry on opens the conversation, the project and the domain it names;
 *   · no layout shift, no sideways scroll at 1440, 900, 375 px; nothing drawn
 *     outside its card; the banner above never pushes the page down;
 *   · Rename for this computer is still reachable, in Backup;
 *   · Pro: its own page, and back, with focus never on the body.
 *
 *   node scripts/e2e-home.mjs [--shots <dir>] [--keep]
 */
import { spawn } from 'node:child_process';
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { buildWorld, SERVER_PRELOAD, DOMAIN } from './fixtures/world-v412/world.mjs';
import { writeDemoDomains } from './demo-domain.mjs';

import { notNowInLine } from './test-helpers/press-kit.mjs';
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

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-home-'));
const FAKE_KEY = 'zz-not-a-real-key-000000000000';
const children = [];
let serverLog = '';
async function serve(env0, preload = []) {
  const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
  Object.assign(env, env0, { PORT: String(port), CURATOR_NO_OPEN: '1', DOTENV_CONFIG_PATH: path.join(base, 'no-such.env') });
  const child = spawn(process.execPath, [...preload, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  for (const st of [child.stdout, child.stderr]) st.on('data', (d) => { serverLog += d; });
  const origin = `http://localhost:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) return origin; } catch { /* not yet */ } await delay(200); }
  throw new Error('the server did not start');
}
/** A computer of its own: its data, knowledge and HOME in one throwaway folder. */
function room(name) {
  const dir = (x) => { const d = path.join(base, name, x); mkdirSync(d, { recursive: true }); return d; };
  return { CURATOR_TEST_USER_DATA_DIR: dir('user'), CURATOR_TEST_DOMAINS_DIR: dir('domains'), HOME: dir('home'), USERPROFILE: dir('home') };
}
/** One source as an ingest logs it, today: 11 entities, 8 concepts and 4 summaries written. */
function logSource(domains) {
  const d = new Date(); const day = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  const pages = [['entities', 11], ['concepts', 8], ['summaries', 4]].flatMap(([k, n]) => Array.from({ length: n }, (_, i) => `  - ${k}/page-${i}.md`));
  appendFileSync(path.join(domains, DOMAIN, 'wiki', 'log.md'), `\n## [${day}] ingest | Notes on the Analytical Engine\nPages created or updated:\n${pages.join('\n')}\n`);
}
const post = (o, url, body) => fetch(o + url, { method: 'POST', headers: { 'Content-Type': 'application/json', origin: o }, body: JSON.stringify(body) });

let browser = null;
let conn = null;
try {
  // ── the owner's world: agents, a second computer, Backup with old changes, one Health choice ──
  const W = buildWorld(path.join(base, 'owner'));
  {
    const ent = path.join(W.ws.domains, DOMAIN, 'wiki', 'entities');
    const first = readdirSync(ent).filter((f) => f.endsWith('.md')).sort()[0];
    copyFileSync(path.join(ent, first), path.join(W.ws.domains, DOMAIN, 'wiki', 'concepts', first));
  }
  logSource(W.ws.domains);
  const origin = await serve(W.env, SERVER_PRELOAD);
  await post(origin, '/api/config/api-keys', { geminiApiKey: FAKE_KEY });
  await fetch(origin + '/api/sync/remote-status').catch(() => null);
  for (const p of ['exhibit-site', 'lecture-series']) await fetch(origin + '/api/setup/projects/' + DOMAIN + '/' + p).catch(() => null);
  await fetch(origin + '/api/health/' + DOMAIN).catch(() => null);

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
  const theme = (t) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: t }] });
  /** A fresh visit to one computer, on Home. */
  const visit = async (o, t = 'light') => {
    await theme(t);
    await page.navigate(o + '/api/version');
    await page.evaluate((x) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', x); localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, t);
  };
  await visit(origin);
  // NO MODEL IS EVER CALLED: every POST to Ask is answered in the page with a fixed reply, and counted.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__asked = []; { const f = window.fetch; window.fetch = (u, o) => {
    const url = String(u && u.url ? u.url : u);
    if (o && o.method === 'POST' && url.includes('/api/chat/')) { const b = JSON.parse(o.body); window.__asked.push({ url, message: b.message, conversationId: b.conversationId });
      return new Promise((r) => setTimeout(() => r(new Response(JSON.stringify({ conversationId: '11111111-1111-4111-8111-111111111111', answer: 'A fixed reply.', citations: [], title: b.message }), { status: 200, headers: { 'Content-Type': 'application/json' } })), 400)); }
    return f(u, o); }; }` });
  // Fluency is measured from Home's FIRST PAINT (the app's own boot swap into the view is not Home's).
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__cls = 0; window.__clsSrc = []; window.__homeAt = Infinity;
    new MutationObserver((r, o) => { if (document.querySelector('.hm-page')) { window.__homeAt = performance.now(); o.disconnect(); } }).observe(document, { childList: true, subtree: true });
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput && e.startTime >= window.__homeAt) { window.__cls += e.value; for (const x of e.sources || []) window.__clsSrc.push((x.node && (x.node.className || x.node.nodeName)) + ''); } }).observe({ type: 'layout-shift', buffered: true }); } catch (e) { /* */ }` });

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
  const words = (sel) => page.evaluate((q) => { const e = document.querySelector(q); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
  const noSideways = () => page.evaluate(() => {
    const m = document.getElementById('main') || document.scrollingElement;
    return document.scrollingElement.scrollWidth <= window.innerWidth + 1 && (!m || m.scrollWidth <= m.clientWidth + 1);
  });
  const READY = () => !!document.querySelector('.hm-page .kit-band-quiet') && !document.querySelector('.hm-page [aria-busy]');
  const home = async (o = origin) => {
    // The shell reopens the last view: an earlier press must not decide where this lands.
    await page.evaluate(() => { try { localStorage.setItem('curator-next-view', 'home'); } catch { /* */ } }).catch(() => null);
    await page.navigate(o);
    await until('Home', READY, null, 40000);
    await delay(900);
  };
  const key = async (k, code, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, modifiers }); };
  const type = (t) => page.send('Input.insertText', { text: t });
  const railHome = async () => { await pressAt('#rail .rail-btn[data-view="home"]'); await until('Home', READY); await until('the old page to fade', () => !document.querySelector('.cur-leaving')); await delay(500); };
  /** Anything drawn past its own card. */
  const spills = () => page.evaluate(() => [...document.querySelectorAll('.hm-page .hn-need, .hm-page .hm-go, .hm-page .hm-ask')].filter((c) => {
    const b = c.getBoundingClientRect();
    return [...c.querySelectorAll('*')].some((e) => { if (e.closest('.visually-hidden') || e.closest('.wk-fold[data-open="false"]')) return false; const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > b.right + 1 || r.left < b.left - 1 || r.bottom > b.bottom + 1); });
  }).map((c) => c.textContent.slice(0, 60)));

  // ═══ The owner's Home ═════════════════════════════════════════════════════
  await home();
  const h = await page.evaluate(() => {
    const at = (q) => { const e = document.querySelector(q); return e ? e.getBoundingClientRect().top : null; };
    return { tops: ['.hm-near', '#hm-askbox', '.hm-carry', '.kit-band-quiet'].map(at), text: document.querySelector('.hm-page').innerText.replace(/\s+/g, ' '),
      kinds: [...document.querySelectorAll('.hm-go')].map((x) => x.getAttribute('data-carry')), ask: (document.getElementById('hm-ask') || {}).innerText || '',
      width: document.querySelector('.hm-page').getBoundingClientRect().width, cls: window.__cls };
  });
  step('the page in the picture’s order: needs, ask, carry on, the quiet line (v4.26.0: what can wait stands in the fold)', h.tops.every((x, i) => x !== null && (i === 0 || x > h.tops[i - 1])), JSON.stringify(h.tops));
  step('what the owner took away is gone', !/who is working where|how your knowledge moves|activity|this computer:|rename|since your last backup|pro view/i.test(h.text), h.text.slice(0, 500));
  step('Ask carries its price', /Ask\s*(≈ \$|up to|<|free)/.test(h.ask.replace(/\s+/g, ' ')), h.ask);
  step('Carry on: the last conversation, project and source', h.kinds.join() === 'conversation,project,added', h.kinds.join());
  step('the source added last: its domain, its pages, their kinds as a bar', /Added Notes on the Analytical Engine Early Computing · 23 pages/.test(await words('[data-carry="added"]')) && await page.evaluate(() => document.querySelectorAll('[data-carry="added"] rect').length) === 3, await words('[data-carry="added"]'));
  step('one column, as wide as the picture’s', h.width > 780 && h.width <= 861, String(h.width));
  step('fluency: Home barely moves once painted (CLS ' + h.cls.toFixed(3) + ' ≤ 0.1)', h.cls <= 0.1, JSON.stringify(await page.evaluate(() => window.__clsSrc)));
  await shot('owner-1440-light');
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

  // ── Not now, Show again (in-place fold) ──
  {
    const rail = () => page.evaluate(() => { const b = document.querySelector('#rail .rail-btn[data-view="home"] .rail-need'); return b ? Number(b.textContent.replace(/\D/g, '')) : 0; });
    const urgent = () => page.evaluate(() => document.querySelectorAll('.hn-need[data-level="red"], .hn-need[data-level="amber"]').length);
    step('the rail’s number is the red and amber rows', await rail() === await urgent(), JSON.stringify([await rail(), await urgent()]));
    // v4.26.0: what has time, and what was put off, stands in the in-place fold behind #hn-more (no See all).
    const row = '.hn-need[data-need="you:' + DOMAIN + '"]:not(.hn-put-item)', put = '.hn-put-item[data-need="you:' + DOMAIN + '"]';
    step('no See all button; #hn-more toggles the in-place fold', await page.evaluate(() => !document.getElementById('hm-see-all') && !!document.getElementById('hn-more')));
    await pressAt('#hn-more');
    await until('the fold to open', () => document.getElementById('hn-fold')?.getAttribute('data-open') === 'true', null, 10000);
    step('a Health choice offers "Not now · back in 3 days", a Backup need "back tomorrow" (v4.26.0)',
      await page.evaluate((x) => /Not now · back in 3 days/.test((document.querySelector(x + ' [data-put-away]') || {}).getAttribute?.('aria-label') || ''), row)
      && await page.evaluate(() => { const b = [...document.querySelectorAll('.hn-need[data-brain="backup"]')]; return b.length > 0 && b.every((r) => /Not now · back tomorrow/.test((r.querySelector('[data-put-away]') || {}).getAttribute?.('aria-label') || '')); }));
    await pressAt(row + ' [data-put-away]');
    await until('the row to move to Put off', (x) => !!document.querySelector(x), put, 15000);
    step('it leaves the list and is still said, with its day; focus is not on the body', /Early Computing.*back (Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+ \w{3}/.test(await words(put)) && await page.evaluate(() => document.activeElement !== document.body), await words(put));
    await delay(400);
    await pressAt(put + ' [data-put-back]');
    await until('the row to come back', (x) => !!document.querySelector(x), row, 15000);
    step('Show again brings it back', await page.evaluate((x) => !document.querySelector(x), put));
    await pressAt('#hn-more');
    await delay(400);
    const b = await page.evaluate(() => ({ n: [...document.querySelectorAll('.hm-page button')].filter((x) => x.textContent.trim() === 'Back up now').length }));
    step('ONE Back up now on the page', b.n === 1, JSON.stringify(b));
  }

  // ── Ask with nothing typed: the box says it waits, and nothing is sent ──
  {
    const look = () => page.evaluate((b, t) => { const x = document.querySelector(b); const i = document.getElementById(t); const c = getComputedStyle(x); const r = x.getBoundingClientRect(); const l = document.getElementById('kit-copy-live');
    return { focus: document.activeElement === i, words: i.placeholder, border: c.borderTopColor, ring: c.boxShadow, ink: getComputedStyle(i, '::placeholder').color, at: [r.top - x.parentElement.getBoundingClientRect().top, r.width, r.height, x.querySelector('.btn-primary').getBoundingClientRect().top - r.top].map(Math.round).join(), said: l ? l.textContent : '' }; }, '#hm-askbox', 'hm-ask-text');
    const W = 'Type your question, then press Ask';
    const waits = (was, n) => n.focus && n.words === W && n.border !== was.border && n.ring !== was.ring && n.ink !== was.ink && n.at === was.at && n.said === W + '.';
    for (const t of ['light', 'dark']) for (const [w, hh] of [[1440, 1000], [375, 812]]) {
      await page.evaluate((x) => document.documentElement.setAttribute('data-theme', x), t); await page.setViewport(w, hh, 1); await delay(700);
      await page.evaluate((x) => { const i = document.getElementById(x); i.scrollIntoView({ block: 'center' }); i.focus(); }, 'hm-ask-text'); await delay(400);
      const was = await look(); let now = null;
      const asks = await page.evaluate(() => window.__asked.length);
      await pressAt('#hm-ask'); await delay(500);
      const one = await look(); await shot('waits-' + w + '-' + t);
      step('★ ' + w + ' px, ' + t + ': Ask with nothing typed: the box says what it waits for, in place, and nothing is asked', waits(was, one) && await page.evaluate(() => window.__asked.length) === asks, JSON.stringify({ was, one }));
      await page.evaluate(() => { const l = document.getElementById('kit-copy-live'); if (l) l.textContent = ''; });
      await pressAt('#hm-ask'); await delay(500);
      step('…a second press answers the same', waits(was, now = await look()), JSON.stringify({ was, now }));
      await page.evaluate(() => { window.__reads = 0; const f = window.fetch; window.fetch = (u, o) => f(u, o).then((r) => { if (/\/api\/presence/.test(String(u))) window.__reads++; return r; }); document.dispatchEvent(new CustomEvent('curator:changed')); });
      await until('Home to read again', () => window.__reads > 0); await delay(1500);
      step('★ …and it stands while Home reads again', waits(was, now = await look()), JSON.stringify({ was, now }));
      await page.evaluate((x) => document.getElementById(x).blur(), 'hm-ask-text'); await delay(400);
      const left = await look();
      step('…leaving the box puts its usual words back', left.words === was.words && left.ring !== one.ring, JSON.stringify(left));
      await page.evaluate((x) => { const l = document.getElementById('kit-copy-live'); if (l) l.textContent = ''; document.getElementById(x).focus(); }, 'hm-ask-text'); await key('Enter', 'Enter', 13, 2); await delay(500);
      step('…and the keyboard answers the same', waits(was, now = await look()), JSON.stringify({ was, now }));
      await page.send('Input.insertText', { text: 'W' }); await delay(400);
      const typed = await look();
      step('…the first letter ends it', typed.words === was.words && typed.border === was.border, JSON.stringify(typed));
      await page.evaluate((x) => { const i = document.getElementById(x); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }, 'hm-ask-text');
    }
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light')); await page.setViewport(1440, 1000, 1); await delay(500);
  }

  // ── the ask box ──
  {
    await pressAt('#hm-ask');
    step('Ask with nothing typed: the box takes the focus, nothing is asked', await page.evaluate(() => document.activeElement.id === 'hm-ask-text' && window.__asked.length === 0));
    await type('Who wrote the');
    await page.evaluate(() => { window.__reads = 0; const f = window.fetch; window.fetch = (u, o) => f(u, o).then((r) => { if (/\/api\/presence/.test(String(u))) window.__reads++; return r; }); document.dispatchEvent(new CustomEvent('curator:changed')); });
    await until('Home to read again', () => window.__reads > 0);
    await delay(1500);
    await type(' first compiler?');
    step('★ the words, the caret and the focus stand while Home reads again', await page.evaluate(() => { const t = document.getElementById('hm-ask-text'); return document.activeElement === t && t.value === 'Who wrote the first compiler?'; }), await page.evaluate(() => document.getElementById('hm-ask-text').value));
    await pressAt('#rail .rail-btn[data-view="domains"]');
    await until('Your brain', () => !document.querySelector('.hm-page'), null, 15000);
    await railHome();
    step('…and across a visit to another page', await page.evaluate(() => document.getElementById('hm-ask-text').value) === 'Who wrote the first compiler?');
    const was = await words('#hm-ask-domain');
    await page.evaluate(() => document.getElementById('hm-ask-domain').focus());
    await key('ArrowDown', 'ArrowDown', 40); await until('the list of domains', () => document.querySelectorAll('[role="option"]').length > 1);
    await key('ArrowDown', 'ArrowDown', 40); await key('Enter', 'Enter', 13); await delay(400);
    const now = await words('#hm-ask-domain');
    step('the domain is chosen with the keyboard; focus stays on it', now !== was && await page.evaluate(() => document.activeElement.id === 'hm-ask-domain'), JSON.stringify({ was, now }));
    await page.evaluate(() => document.getElementById('hm-ask-text').focus());
    await key('Enter', 'Enter', 13, 2);
    await until('Ask', () => window.__asked.length > 0 && !!document.getElementById('chat-input'), null, 20000).catch(() => null);
    const a = await page.evaluate(() => ({ asked: window.__asked, thread: (document.querySelector('#view-root') || {}).innerText || '' }));
    step('★ Ask starts a NEW conversation in that domain with that question, once', a.asked.length === 1 && a.asked[0].message === 'Who wrote the first compiler?' && !a.asked[0].conversationId && a.asked[0].url.endsWith('/' + now.toLowerCase().replace(/ /g, '-')) && /Who wrote the first compiler\?/.test(a.thread), JSON.stringify(a.asked));
    await delay(900);
    await shot('owner-asked');
    await railHome();
    step('back on Home the box is empty', await page.evaluate(() => document.getElementById('hm-ask-text').value) === '');
  }

  // ── Carry on ──
  {
    const title = await words('[data-carry="conversation"] .hm-go-title');
    const asked = await page.evaluate(() => window.__asked.length);
    await pressAt('[data-carry="conversation"]');
    await until('the conversation', (t) => !document.querySelector('.hm-page') && (document.getElementById('view-root').innerText || '').includes(t), title, 15000).catch(() => null);
    step('the conversation card opens that conversation, and asks nothing', (await words('#view-root')).includes(title) && await page.evaluate(() => window.__asked.length) === asked, title);
    await railHome();
    await pressAt('[data-carry="added"]');
    step('the source card opens its domain’s Add tab', await until('Add', () => { const t = document.getElementById('dmt-tab-add'); return !!t && t.getAttribute('aria-selected') === 'true'; }, null, 15000).then(() => true, () => false));
    await railHome();
    const p = await words('[data-carry="project"] .hm-go-title');
    await pressAt('[data-carry="project"]');
    await until('the project', () => !!document.querySelector('.prj-page h1') && !document.querySelector('.hm-page'), null, 30000).catch(() => null);
    step('the project card opens that project', (await words('.prj-page h1')) === p, p + ' / ' + await words('.prj-page h1'));
    await railHome();
  }

  // ── an agent asks: the task fields layered onto the real answers ──
  {
    const LAYER = `(() => { const of = window.fetch; const json = (v) => new Response(JSON.stringify(v), { status: 200, headers: { 'Content-Type': 'application/json' } });
      window.fetch = async (u, o) => { const r = await of(u, o); const at = new URL(String(u && u.url ? u.url : u), location.href).pathname; if (!r.ok) return r;
        if (at === '/api/presence') { const j = await r.clone().json(); const hs = j.here.filter((x) => x.kind !== 'chat-app');
          if (hs[0]) Object.assign(hs[0], { agent: 'a/here', task: { project: 'exhibit-site', id: 'T-001', title: 'Offline test on the kiosk', state: 'blocked' } });
          if (hs[1]) Object.assign(hs[1], { agent: 'b/here', task: { project: 'exhibit-site', id: 'T-002', title: 'Captions', state: 'in-progress' } });
          return json(j); }
        if (at.endsWith('/tasks')) return json({ ok: true, on: true, counts: { merged: 1, blocked: 1, 'in-progress': 1, todo: 2 }, tasks: [] });
        if (at === '/api/needs') return json({ ok: true, rows: [{ kind: 'tasks', level: 'amber', domain: '${DOMAIN}', project: 'exhibit-site', title: 'exhibit-site', tasks: [{ id: 'T-001', why: 'blocked', question: 'May I test on the real kiosk on Thursday?' }, { id: 'T-007', why: 'merge' }],
          fix: { kind: 'page', label: 'Review…', target: { view: 'projects', tab: 'now', task: 'T-001', domain: '${DOMAIN}', project: 'exhibit-site' } } }] });
        return r; }; })();`;
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: LAYER });
    await home();
    const q = await words('.hn-need.is-question');
    step('★ the question first, in its own words: project, who asks, what else waits', /“May I test on the real kiosk on Thursday\?”/.test(q) && /exhibit-site · .+ asks you · T-007 waits for your merge/.test(q) && await page.evaluate(() => document.querySelector('.hn-list .hn-need').classList.contains('is-question')), q);
    step('the line under Home says who is at work', /Two agents are working on project exhibit-site\./.test(await words('.kit-op-status')), await words('.kit-op-status'));
    step('the project’s card: "1 of 5 done · 2 agents at work", five parts', /1 of 5 done · 2 agents at work/.test(await words('[data-carry="project"]')) && await page.evaluate(() => document.querySelectorAll('[data-carry="project"] rect').length) === 5, await words('[data-carry="project"]'));
    for (const t of ['light', 'dark']) {
      await page.evaluate((x) => document.documentElement.setAttribute('data-theme', x), t);
      for (const [w, hh] of [[1440, 1000], [900, 1000], [375, 2400]]) {
        await page.setViewport(w, hh, 1); await delay(400);
        const sp = await spills();
        step(w + ' px, ' + t + ': no sideways scroll, nothing outside its card', await noSideways() && !sp.length, JSON.stringify(sp));
        await shot('question-' + w + '-' + t);
      }
    }
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await page.setViewport(1440, 1000, 1); await delay(300);
    await pressAt('.hn-need.is-question .hn-acts button:not([data-put-away])');
    await until('the project', () => !!document.querySelector('.prj-page h1') && !document.querySelector('.hm-page'), null, 30000).catch(() => null);
    step('Review… opens the project', /exhibit-site/.test(await words('.prj-page h1')), await words('.prj-page h1'));
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }

  // ── Pro and back ──
  {
    await home();
    const has = /javascript/.test((await fetch(origin + '/next/views/home/work/page.js')).headers.get('content-type') || '');
    await pressAt('#rail-pro-switch'); await delay(2500);
    const p = await page.evaluate(() => ({
      work: (document.getElementById('hm-work') || {}).textContent || '',
      def: !!document.querySelector('.hm-page'),
      needs: document.querySelectorAll('.hn-card > .hn-list > .hn-need').length,
      allNeeds: document.querySelectorAll('.hn-need').length,
      more: !!document.getElementById('hn-more'),
      body: document.activeElement === document.body,
    }));
    step(has ? 'Pro is its own page, with the needs on it' : 'without Pro’s page in this copy, Home stands', has ? p.work.length > 20 && !p.def && p.needs > 0 && p.needs <= 3 && p.more : p.def, JSON.stringify(p).slice(0, 300));
    step('focus is not on the body', !p.body);
    await shot('pro');
    await pressAt('#rail-pro-switch'); await until('Default Home', READY, null, 15000); await delay(800);
    step('and back: Default Home whole, with its box and Carry on', await page.evaluate(() => !!document.getElementById('hm-askbox') && !!document.querySelector('.hm-carry')));
  }

  // ── v4.26.0: Pro switched on another page, before Home was opened: the rail and the widget's reading say one number ──
  {
    await page.navigate(origin + '/api/version');
    await page.evaluate(() => localStorage.setItem('curator-next-view', 'domains'));
    await page.navigate(origin + '/');
    const rail = () => page.evaluate(() => { const b = document.querySelector('#rail .rail-btn[data-view="home"] .rail-need'); return b ? Number(b.textContent.replace(/\D/g, '')) : null; });
    const both = async () => [await rail(), (await (await fetch(origin + '/api/glance')).json()).badge];
    const same = async () => { let v = null; for (let i = 0; i < 40; i++) { v = await both(); if (v[0] !== null && v[0] === v[1]) return v; await delay(500); } return v; };
    const calm = await same();
    await page.evaluate(() => { const f = window.fetch; window.__glance = 0; window.fetch = (u, o) => { if (/\/api\/glance$/.test(String(u && u.url ? u.url : u))) window.__glance++; return f(u, o); }; });
    const read = () => page.evaluate(() => window.__glance);
    await pressAt('#rail-pro-switch'); await delay(1200);
    const pro = await same();
    step('★ Pro switched on Your brain before Home was opened: the rail says the widget’s number', calm[0] === calm[1] && pro[0] === pro[1] && await page.evaluate(() => !document.querySelector('.hm-page, #hm-work')), JSON.stringify({ calm, pro }));
    step('…read again for the new level, once', await read() === 1, JSON.stringify(await read()));   // here both levels count alike
    await pressAt('#rail-pro-switch'); await delay(1200);
    await visit(origin); await home();
  }

  // ── Rename left Home: Backup has it ──
  {
    await pressAt('#rail [data-view="sync"]');
    await until('Backup', () => !!document.querySelector('[data-syn-act="rename"]'), null, 30000).catch(() => null);
    const sel = await page.evaluate(() => { const b = document.querySelector('[data-syn-act="rename"]'); if (!b) return ''; b.id = b.id || 'e2e-rename'; return '#' + b.id; });
    await until('the old page to fade', () => !document.querySelector('.cur-leaving'));
    if (sel) await pressAt(sel);
    step('this computer’s name can be changed in Backup', !!sel && await until('the name drawer', () => (document.getElementById('cn-name-input') || {}).value || null, null, 8000).then(() => true, () => false));
  }

  // ═══ A writer without agents ══════════════════════════════════════════════
  {
    const env = room('writer');
    writeDemoDomains(env.CURATOR_TEST_DOMAINS_DIR); logSource(env.CURATOR_TEST_DOMAINS_DIR);
    const o = await serve(env);
    await post(o, '/api/config/api-keys', { geminiApiKey: FAKE_KEY });
    await visit(o); await home(o);
    const t = await words('.hm-page');
    const kinds = await page.evaluate(() => [...document.querySelectorAll('.hm-go')].map((x) => x.getAttribute('data-carry')).join());
    step('a writer: two conversations and the last source; no word about agents', kinds === 'conversation,conversation,added' && !/agent/i.test(t), JSON.stringify({ kinds, t }));
    step('nothing needs them, and what was not checked is named', /Nothing needs you · \d+ domains? not checked yet|Nothing needs you right now/.test(t), t.slice(0, 200));
    await shot('writer-1440-light');
    const foot = /only on this computer Back up…/.test(t);
    if (foot) await pressAt('#hm-note');
    step('★ the foot says the brain is only on this computer, and leads to Backup', foot && await until('Backup', () => !document.querySelector('.hm-page') && /Backup/.test((document.querySelector('#view-root h1') || {}).textContent || ''), null, 15000).then(() => true, () => false), t.slice(-160));
  }

  // ═══ The first launch ═════════════════════════════════════════════════════
  {
    const o = await serve(room('first'));
    await visit(o); await home(o);
    // v4.24.0 (owner): the first launch is the first ten minutes; "Not now" leaves the calm Home of before, with its needs.
    const f = await words('#hm-first');
    step('the first launch: the first ten minutes, the key first, one step open', /Your first ten minutes.*1 Your key.*2 One article 3 Your first question/.test(f) && await page.evaluate(() => document.querySelectorAll('.ft-step.is-now').length === 1 && !!document.getElementById('ft-key')) && !/Carry on/.test(await words('.hm-page')), f);
    step('…and what its own steps ask is not asked a second time beside them', !(await words('.hm-page')).replace(f, '').match(/API key|first domain/i), (await words('.hm-page')).slice(0, 400));
    await shot('first-ten-1440-light');
    await pressAt('#ft-no');
    await until('Not now', () => !document.querySelector('#hm-first .ft') && document.querySelectorAll('.hn-need').length > 0, null, 15000).catch(() => null);
    const t = await words('.hm-page');
    step('Not now: three steps, no box, nothing to carry on', /Drop in what you read It becomes linked pages Ask, with the source beside it/.test(t) && !(await words('#hm-askbox')) && !/Carry on/.test(t), t);
    step('and what is missing first', await page.evaluate(() => document.querySelectorAll('.hn-need').length) > 0, t.slice(0, 300));
    await shot('first-1440-light');
    // ── a door into Setup, and back (the owner's world has no need of Setup's) ──
    {
      const id = await page.evaluate(() => (document.querySelector('.hn-need [data-setup-door]') || {}).id || '');
      if (id) {
        await pressAt('#' + id);
        const opened = await until('Setup', () => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden && d.textContent.trim().length > 20 && !!document.querySelector('.hm-page'); }, null, 8000).then(() => true, () => false);
        await delay(600);
        step('Fix in Setup opens Setup beside Home', opened);
        step('beside it: no sideways scroll, nothing drawn outside its card', await noSideways() && !(await spills()).length, JSON.stringify(await spills()));
        await shot('first-setup-beside');
        await pressAt('#setup-dock [data-su-act="dismiss"][data-su-close]');
        await until('Setup closed', () => { const d = document.getElementById('setup-dock'); return !d || d.hidden; }, null, 6000).catch(() => null);
        step('closing it gives focus back to the door', await page.evaluate(() => (document.activeElement || {}).id || '') === id);
      } else step('a need with a door into Setup is on the page', false);
    }
    await page.setViewport(375, 900, 1); await delay(400);
    step('375 px: no sideways scroll', await noSideways()); await shot('first-375');
  }
} catch (err) {
  step('the run finished', false, err && err.stack ? err.stack : String(err));
  console.log(serverLog.slice(-2000));
} finally {
  try { if (conn) conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
  for (const c of children) c.kill();
  if (!KEEP) rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  else console.log('kept: ' + base);
}
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-home: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
