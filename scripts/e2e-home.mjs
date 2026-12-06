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
  // ── v4.13.0 P1 STAND-IN (CONTRACT §1.8), ONLY while this branch lacks P1 ──
  // When the server answers 404 for the snooze route or the rule module (P1
  // not merged yet), the browser's requests for exactly those two are
  // answered here, faithful to the contract: GET/PUT/DELETE /api/needs/snooze
  // over an in-memory list (3 days, expired pruned, backup:/team: refused) and
  // the pure rule. With P1 merged both answer 200 and this installs nothing.
  const P1_STUB = { route: (await fetch(origin + '/api/needs/snooze').catch(() => ({ status: 0 }))).status === 404,
    rule: await fetch(origin + '/next/shared/needs-snooze-rule.js').then((r) => !(r.ok && /javascript/.test(r.headers.get('content-type') || ''))).catch(() => true) };
  if (P1_STUB.route || P1_STUB.rule) {
    const RULE_SRC = [
      'export const SNOOZE_MS = 3 * 24 * 3600 * 1000;',
      "const REASONS = new Set(['skills-old', 'instructions-old', 'no-save-yet', 'set-up-later']);",
      'export const SNOOZABLE_REASONS = Object.freeze([...REASONS]);',
      'export function isSnoozable(key) { const k = String(key || "");',
      '  if (/^you:[a-z0-9][a-z0-9-]*:health-choices$/.test(k)) return true;',
      '  const m = /^agents:[a-z0-9][a-z0-9-]*\\/[a-z0-9][a-z0-9._-]*:[a-z0-9-]+:([a-z0-9-]+)$/.exec(k); return !!(m && REASONS.has(m[1])); }',
      'export function fingerprintOf(item) { return "fp:" + JSON.stringify([item && item.key, item && item.title]); }',
      'export function isSnoozed(item, entry, now) { return !!entry && Date.parse(entry.until) > now && entry.fingerprint === fingerprintOf(item); }',
    ].join('\n');
    const snoozes = [];
    const isSnoozableKey = (k) => /^you:[a-z0-9][a-z0-9-]*:health-choices$/.test(k) || /^agents:.+:(skills-old|instructions-old|no-save-yet|set-up-later)$/.test(k);
    const patterns = [];
    if (P1_STUB.route) patterns.push({ urlPattern: '*/api/needs/snooze*' });
    if (P1_STUB.rule) patterns.push({ urlPattern: '*/next/shared/needs-snooze-rule.js*' });
    await page.send('Fetch.enable', { patterns });
    conn.on(page.sessionId, 'Fetch.requestPaused', (ev) => {
      const { requestId, request } = ev;
      const reply = (code, body, type = 'application/json') => page.send('Fetch.fulfillRequest', { requestId, responseCode: code,
        responseHeaders: [{ name: 'Content-Type', value: type }], body: Buffer.from(body).toString('base64') }).catch(() => {});
      if (/needs-snooze-rule\.js/.test(request.url)) return reply(200, RULE_SRC, 'text/javascript');
      const now = Date.now();
      for (let i = snoozes.length - 1; i >= 0; i--) if (Date.parse(snoozes[i].until) <= now) snoozes.splice(i, 1);
      let body = {};
      try { body = request.postData ? JSON.parse(request.postData) : {}; } catch { body = null; }
      if (request.method === 'GET') return reply(200, JSON.stringify({ ok: true, now: new Date(now).toISOString(), items: snoozes }));
      if (!body || typeof body.key !== 'string') return reply(400, JSON.stringify({ ok: false, code: 'invalid-body', error: 'invalid body' }));
      if (request.method === 'PUT') {
        if (!isSnoozableKey(body.key)) return reply(400, JSON.stringify({ ok: false, code: 'not-snoozable', error: 'This need cannot be snoozed.' }));
        const item = { key: body.key, until: new Date(now + 3 * 24 * 3600 * 1000).toISOString(), fingerprint: String(body.fingerprint || ''), snoozedAt: new Date(now).toISOString() };
        const at = snoozes.findIndex((x) => x.key === body.key);
        if (at >= 0) snoozes[at] = item; else snoozes.push(item);
        return reply(200, JSON.stringify({ ok: true, item }));
      }
      if (request.method === 'DELETE') { const at = snoozes.findIndex((x) => x.key === body.key); if (at >= 0) snoozes.splice(at, 1); return reply(200, JSON.stringify({ ok: true })); }
      return reply(405, JSON.stringify({ ok: false, error: 'method' }));
    });
    console.log('  (P1 not merged: the snooze route and rule are answered by this suite’s contract stand-in)');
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
      first: all.indexOf(pres) >= 0 && (!document.querySelector('.hm-needs, .hm-clear') || all.indexOf(pres) < all.indexOf(document.querySelector('.hm-needs, .hm-clear'))),
      here: here ? here.textContent.replace(/\s+/g, ' ') : '',
      other: other ? other.textContent.replace(/\s+/g, ' ') : '',
      live: [...pres.querySelectorAll('[data-live="1"]')].map((x) => x.closest('[data-presence]') && x.closest('[data-presence]').getAttribute('data-presence')),
      subline: ((document.querySelector('.kit-op-subline') || {}).textContent || '').replace(/\s+/g, ' '),
    };
  });
  step('h1: "Who is working where" is drawn first, above Needs you', h1.first, JSON.stringify(h1));
  step('h1: "in use now" only where the real /api/presence says inUseNow', h1.live.slice().sort().join() === LIVE_IDS && LIVE_IDS.includes('codex'), JSON.stringify({ page: h1.live, route: LIVE_IDS }));
  // v4.13.0 (m1, N-6): RETIRED BY NAME "asked your notes … · a chat app" — the chat is the Claude app row's quiet sub-line.
  step('m1: the Claude app’s chat says "its chat: last searched your brain …", never "in use now"', /Claude app\s*its chat: last searched your brain /.test(h1.here) && !/Claude app\s*its chat[^·]*in use now/.test(h1.here), h1.here);
  step('h1: an agent harness that saved here just now is never "Set up later" (Antigravity, C-3)', !/Set up later here:[^]*Antigravity/.test(h1.here) && /Antigravity/.test(h1.here), h1.here);
  // v4.13.0 (N-5, words.js AS_OF_BACKUP): RETIRED BY NAME "as of its last backup, ‹age›" and "saved ‹project› ‹age›".
  step('m1: the other computer is "as of its backup ‹age›", shows only its save and the honesty ⓘ',
    /MacBook Pro/.test(h1.other) && /as of its backup 20 min ago/.test(h1.other) && /last save exhibit-site 6 days ago/.test(h1.other) && /we only know what they saved — not their setup/.test(h1.other)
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
    step('C-14: Home\'s "Fix it in Handoffs ›" lands on the project with focus in its needs home', f === 'yes');
    await home();
  } else {
    step('Needs you: no project need in this world (nothing to press) — the list says so', await page.evaluate(() => !document.querySelector('.hm-need[data-brain="agents"]')));
  }

  // ── v4.13.0 P2 (m1; N-4, N-8) — real pointer presses ────────────────────
  {
    const legend = await page.evaluate(() => ((document.querySelector('.hm-pc-legend') || {}).textContent || '').replace(/\s+/g, ' '));
    step('m1: the legend under the picture says in use now · open now · used ‹age›', /in use now asked The Curator in the last 10 min/.test(legend) && /open now connected, not asking yet/.test(legend) && /used ‹age› last asked/.test(legend), legend);
    // What the REAL route says is open now — the page says exactly that (none in a world without P1's open bridge).
    const OPEN_IDS = (PRES.here || []).filter((x) => x.openNow === true && x.inUseNow !== true).map((x) => x.id).sort().join();
    const pageOpen = await page.evaluate(() => [...document.querySelectorAll('.hm-pc-chip[data-pc-state="open-now"]')].map((x) => x.getAttribute('data-presence')).sort().join());
    step('N-4: "open now" only where the real /api/presence says openNow (route: [' + OPEN_IDS + '])', pageOpen === OPEN_IDS, JSON.stringify({ page: pageOpen, route: OPEN_IDS }));
    step('N-4: open now is never under "Set up later"', await page.evaluate(() => { const idle = (document.querySelector('.hm-pc-idle') || {}).textContent || ''; return ![...document.querySelectorAll('.hm-pc-chip[data-pc-state="open-now"] .hm-pc-name')].some((n) => idle.includes(n.textContent)); }));
    step('N-6: the Claude app is ONE row on this computer', await page.evaluate(() => document.querySelectorAll('.hm-pc-node.is-here [data-presence="claude-desktop"]').length === 1));
    const railCount = () => page.evaluate(() => { const b = document.querySelector('#rail .rail-btn[data-view="home"] .rail-need'); return b ? Number(b.textContent.replace(/\D/g, '')) : 0; });
    const bandCount = () => page.evaluate(() => document.querySelectorAll('.hm-needs-list:not(.hm-snoozed-list) > .hm-need').length);
    const rowSel = '.hm-need[data-need="you:' + DOMAIN + '"]';
    const hasRow = await page.evaluate((s) => !!document.querySelector(s), rowSel);
    step('N-8: the Health choice is a Needs you row with "Not now · back in 3 days"', hasRow && await page.evaluate((s) => /Not now · back in 3 days/.test(document.querySelector(s).textContent), rowSel),
      await page.evaluate(() => (document.querySelector('.hm-needs') || {}).textContent));
    step('N-8: a Backup need never offers Not now', await page.evaluate(() => [...document.querySelectorAll('.hm-need[data-brain="backup"]')].every((r) => !r.querySelector('[data-hm-act="snooze"]'))
      && document.querySelectorAll('.hm-need[data-brain="backup"]').length > 0));
    const before = { rail: await railCount(), band: await bandCount() };
    await shot('h1-v4130-needs-before-snooze');
    if (hasRow) {
      await pressAt(rowSel + ' [data-hm-act="snooze"]');
      await until('the row left the count', (s) => !document.querySelector(s) && !!document.querySelector('.hm-snoozed'), rowSel, 15000);
      const after = { rail: await railCount(), band: await bandCount() };
      step('N-8: Not now (a real press) takes it out of the ◆ counts — band and rail both drop by one', after.band === before.band - 1 && after.rail === before.rail - 1, JSON.stringify({ before, after }));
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
    // The chip from v4.12.1 is kept; this computer's automatic backup is said only when the server says it.
    const st = await page.evaluate(async () => (await fetch('/api/sync/status')).json());
    const chip = await page.evaluate(() => ((document.querySelector('.hm-backup-chip') || {}).textContent || '').replace(/\s+/g, ' '));
    step('the v4.12.1 chip is kept ("N changes not backed up · Back up now")', /\d+ changes? not backed up/.test(chip) && /Back up now/.test(chip), chip);
    step('automatic backup is said in the chip only when the status reading carries `auto`', st && st.auto ? /automatic|automatically/.test(chip) : !/automatic/.test(chip), JSON.stringify({ auto: st && st.auto, chip }));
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
