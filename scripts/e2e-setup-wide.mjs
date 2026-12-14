#!/usr/bin/env node
/**
 * e2e-setup-wide.mjs — A33 (v4.17.1, owner decision 2026-12-14, the PUSH-ASIDE
 * rule). LIVE_LOCAL: a real browser, REAL pointer presses (elementFromPoint
 * hit-test + CDP mouse events, never el.click()), on the isolated demo world
 * (scripts/fixtures/world-v412: built by scripts/demo-domain.mjs into a temp
 * folder; fake HOME, own user-data and knowledge folder, CURATOR_NO_OPEN).
 * Setup's reads are answered in the browser (CDP Fetch) with SYNTHETIC, long
 * content — the migration preview with kept words, a long project path, a long
 * project name, a long harness name — so the hardest panel is the one measured.
 * Nothing is written to a harness.
 *
 *   §1 THE TOGGLE: one kit button left of ×, "Wide panel", aria-pressed; a real
 *      press widens to min(50vw, 100vw − rail − 640), the sidebar steps aside,
 *      the page keeps ≥ 640 and its primary action in view; focus stays on the
 *      toggle; the server holds the choice (GET /api/config/setup-dock); a
 *      reload opens Setup wide; a second press narrows.
 *   §2 THE OVERFLOW GATE: page and panel at 1132 / 1440 / 1920, normal and
 *      wide, and mid-move (the REAL CSS transitions frozen at 50/100/150 ms by
 *      the Web Animations API): ZERO text past its card or container, no box
 *      whose content is wider than it, the page ≥ 640 whenever docked.
 *      Home, Your brain and a project page are each measured beside wide Setup.
 *   §3 THE GATE AND THE MOTION: under 1132 px no toggle and a 420 px panel;
 *      the move is 200 ms ease-out; under prefers-reduced-motion it is instant.
 *
 *   node scripts/e2e-setup-wide.mjs [--shots <dir>] [--keep]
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
import { buildWorld, SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';
import { macWorld } from './fixtures/setup-left/stubs.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 900) : '')); }
  return !!ok;
}
if (!findBrowser()) { console.log('⊘ e2e-setup-wide: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

// ── Synthetic long content (no real project, path or person) ──────────────
const LONG_PROJECT = 'community-allotment-garden-planner-north-district-2026';
const LONG_PATH = '/Users/demo/Documents/Clients/North-District-Allotments/' + LONG_PROJECT + '/apps/web-frontend';
const LONG_HARNESS = 'Visual Studio Code Insiders · GitHub Copilot Agent Mode (Preview)';
// The MacBook fixture's project names are replaced in EVERY answer (ids and words alike, so the world stays consistent).
const RENAME = [['emerald-shield', 'harbor'], ['mv-travel-mcp', 'trip-planner'], ['field-notes', 'recipes'], ['agentlink', LONG_PROJECT], ['lumina', 'orchard'],
  ['conduit', 'beacon'], ['talirezun', 'notes'], ['"curator"', '"demo-app"'], ['/curator"', '/demo-app"'], ['"ott"', '"garden"'], ['/ott"', '/garden"'],
  ['"OpenCode"', '"' + LONG_HARNESS + '"'], ['OpenCode', 'Copilot Agent Mode']];
const renameJson = (o) => JSON.parse(RENAME.reduce((s, [a, b]) => s.split(a).join(b), JSON.stringify(o)));
const unrename = (o) => (o ? JSON.parse(RENAME.slice(0, 11).reduce((s, [a, b]) => s.split(b).join(a), JSON.stringify(o))) : o);
const INSTR_SCAN = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'setup-api', 'v2', 'instructions-scan-rule-claude-only-codex.json'), 'utf8'));
function wideWorld() {
  const w = macWorld();
  w.st.opencodeFixed = true;               // the first card is the instructions update (the migration preview)
  return {
    answer(method, url, body) {
      // v4.18.0 (P1): the instructions flow's first step — a file to create, so the
      // "Keep it on this computer only" row is drawn (the scan of a real repository's shape).
      if (new URL(url).pathname === '/api/setup/connect/instructions/scan') return renameJson(INSTR_SCAN);
      let ans = w.answer(method, url, unrename(body));
      if (!ans) return null;
      if (new URL(url).pathname === '/api/setup/instructions-all/plan' && Array.isArray(ans.projects)) {
        let first = true;
        for (const pr of ans.projects) {
          const f = (pr.files || []).find((x) => x.writes);
          if (!f) continue;
          // The first project that writes carries the hardest words: a 130-character path inside a kept line and in the diff.
          if (first) {
            first = false;
            f.additions = [{ text: 'Always run the seed-catalogue importer from ' + LONG_PATH + '/scripts before a release, never from the repository root.', negation: true }, { text: 'Use metric units in every planting table.' }];
            if (f.diff && typeof f.diff.after === 'string') f.diff.after = f.diff.after.replace(/\n/, '\nFolder: ' + LONG_PATH + '\n');
          } else f.additions = [{ text: 'Prefer the build host in the garden shed; the old file server is read-only.' }];
        }
      }
      return renameJson(ans);
    },
  };
}

// ── The overflow check (runs in the page) ──────────────────────────────────
// (a) a non-inline box holding text whose content is wider than it (scrollWidth > clientWidth + 1);
// (b) a text line (Range rects) past its nearest card;
// (c) a text line past the root's usable box — for the page that ends at its
//     padding-right, so page text under the docked panel fails;
// (d) crushed text: a word set one or two letters per line (≥ 4 lines, none
//     wider than 2.5 em) — the column is too narrow for what it holds.
// Not counted, by design: a box that truncates on purpose (text-overflow:
// ellipsis), a box that scrolls on purpose (overflow-x auto/scroll) and the
// text inside it, visually-hidden text, and anything not rendered.
const CHECK = `(() => {
  const CARD = '.kit-file,.kit-files-line,.su-nextcard,.su-li,.su-sec,.kit-diff,.su-diff,.su-opt,.su-pick,.su-total,.su-fixall,.su-head,.su-card-acts,.su-done-line,.su-crumb,.kit-drawer-grp,.kit-row,.cur-row,.btn,.kit-btn,.kit-link,.hm-need,.kit-band,.kit-op-head';
  const name = (el) => (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : el.tagName.toLowerCase());
  const scrollsX = (el) => { for (let a = el; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll') return a; } return null; };
  const truncates = (el) => { for (let a = el; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.textOverflow === 'ellipsis' && cs.overflowX !== 'visible') return true; } return false; };
  const sr = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return (r.width <= 1 && r.height <= 1) || cs.clipPath === 'inset(50%)' || /rect\\(0/.test(cs.clip || ''); };
  const out = [];
  for (const root of document.querySelectorAll('#main, #setup-dock')) {
    const rcs = getComputedStyle(root);
    if (rcs.display === 'none' || root.hidden) continue;
    const rr = root.getBoundingClientRect();
    const box = { left: rr.left, right: rr.right - (root.id === 'main' ? parseFloat(rcs.paddingRight) || 0 : 0) };
    const where = root.id === 'main' ? 'page' : 'panel';
    for (const el of root.querySelectorAll('*')) {
      if (el.closest('svg') || el.closest('[hidden]') || el.closest('#reader-root')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || sr(el)) continue;
      const own = scrollsX(el);
      if (own === el || truncates(el)) continue;
      const texty = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own && texty && cs.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) out.push({ where, el: name(el), kind: 'scrollWidth', detail: el.scrollWidth + '>' + el.clientWidth });
      if (own) continue;
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        const card = el.closest(CARD);
        const cr = card && root.contains(card) ? card.getBoundingClientRect() : null;
        // (d) crushed: a word broken one or two letters per line (the column is too narrow for it).
        const rects = [...rg.getClientRects()].filter((t) => t.width >= 1);
        const fs = parseFloat(cs.fontSize) || 13;
        if (n.textContent.trim().length >= 8 && rects.length >= 4 && Math.max(...rects.map((t) => t.width)) < 2.5 * fs) out.push({ where, el: name(el), kind: 'crushed', detail: rects.length + ' lines, widest ' + Math.round(Math.max(...rects.map((t) => t.width))) + ' px "' + n.textContent.trim().slice(0, 30) + '"' });
        for (const t of rects) {
          const txt = ' "' + n.textContent.trim().slice(0, 40) + '"';
          if (cr && (t.left < cr.left - 1 || t.right > cr.right + 1)) out.push({ where, el: name(el), kind: 'past ' + name(card), detail: Math.round(t.left) + '..' + Math.round(t.right) + ' vs ' + Math.round(cr.left) + '..' + Math.round(cr.right) + txt });
          if (t.left < box.left - 1 || t.right > box.right + 1) out.push({ where, el: name(el), kind: 'past the ' + where, detail: Math.round(t.left) + '..' + Math.round(t.right) + ' vs ' + Math.round(box.left) + '..' + Math.round(box.right) + txt });
        }
      }
    }
  }
  const m = document.getElementById('main');
  const docked = document.body.classList.contains('setup-docked') && parseFloat(getComputedStyle(m).paddingRight) > 0;
  const pageW = m.getBoundingClientRect().width - (parseFloat(getComputedStyle(m).paddingRight) || 0);
  const dock = document.getElementById('setup-dock');
  return { out, docked, pageW: Math.round(pageW), dockW: dock && !dock.hidden ? Math.round(dock.getBoundingClientRect().width) : 0 };
})()`;

const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const cleanEnv = () => {
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL', 'CODEX_HOME', 'XDG_CONFIG_HOME']) delete env[k];
  return env;
};

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-wide-'));
const W = buildWorld(base);
let browser = null; let conn = null; let srv = null;
try {
  const port = await freePort();
  const child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env: { ...cleanEnv(), ...W.env, PORT: String(port), CURATOR_NO_OPEN: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  srv = { child, log: () => log };
  const O = `http://localhost:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(O + '/api/version')).ok) break; } catch { /* */ } await delay(200); }

  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 900, 1);

  const until = async (label, fn, arg, ms = 20000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(120);
    }
  };
  const hitOf = (sel) => page.evaluate((x) => {
    const el = document.querySelector(x); if (!el) return null;
    const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return { x: cx, y: cy, ok: r.width > 0 && !!hit && (hit === el || el.contains(hit)), hit: hit ? hit.tagName + '.' + hit.className : null };
  }, sel);
  const pressAt = async (sel) => {
    const h = await hitOf(sel);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel + (h ? ' hit ' + h.hit : ''));
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
  };
  /** A real press with NO settle, then the page's CSS transitions frozen at `t` ms. */
  const pressAndFreeze = async (sel, t) => {
    const h = await hitOf(sel);
    if (!h || !h.ok) throw new Error('press refused: ' + sel);
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: h.x, y: h.y, button: 'left', clickCount: 1 });
    return page.evaluate((tt) => { const as = document.getAnimations().filter((a) => a instanceof CSSTransition); as.forEach((a) => { a.pause(); a.currentTime = tt; }); return as.map((a) => a.transitionProperty + ':' + a.effect.getTiming().duration); }, t);
  };
  const finish = () => page.evaluate(() => { document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* */ } }); });
  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast]').forEach((t) => { t.hidden = true; }));
    await delay(200);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const check = () => page.evaluate(new Function('return ' + CHECK));
  const gate = async (label) => {
    const r = await check();
    const pageOk = !r.docked || r.pageW >= 640;
    step(label + ': 0 text past its container' + (r.docked ? ', page ' + r.pageW + ' ≥ 640' : '') + ' (dock ' + r.dockW + ')', r.out.length === 0 && pageOk, JSON.stringify({ n: r.out.length, first: r.out.slice(0, 5), pageW: r.pageW }));
    return r;
  };
  const serverDock = async () => (await (await fetch(O + '/api/config/setup-dock')).json()).setupDock;

  // Setup's reads: the synthetic long world.
  const world = wideWorld();
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/setup/*', requestStage: 'Request' }] });
  conn.on(page.sessionId, 'Fetch.requestPaused', async (ev) => {
    let ans = null;
    try { ans = world.answer(ev.request.method, ev.request.url, ev.request.postData ? JSON.parse(ev.request.postData) : null); } catch { ans = null; }
    try {
      if (ans) await page.send('Fetch.fulfillRequest', { requestId: ev.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(JSON.stringify(ans)).toString('base64') });
      else await page.send('Fetch.continueRequest', { requestId: ev.requestId });
    } catch { /* the page moved on */ }
  });

  const load = async (theme, view, extra) => {
    await page.navigate(O + '/api/version');
    await page.evaluate((o) => {
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('curator-next-theme', o.theme); localStorage.setItem('curator-next-view', o.view);
      localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1');
      localStorage.setItem('curator-setup-instructions-seen-v1', 'recipes');
      localStorage.setItem('curator-memory-last-project-v1', JSON.stringify({ 'early-computing': 'exhibit-site' }));
      for (const [k, v] of Object.entries(o.extra || {})) localStorage.setItem(k, v);
    }, { theme, view, extra });
    if (extra && extra['curator-next-setup-dock']) {
      // The choice lives on the server (this computer): set it there, as a press would.
      await page.evaluate((v) => fetch('/api/config/setup-dock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ setupDock: v }) }).then((r) => r.status), extra['curator-next-setup-dock']);
    }
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    await page.navigate(O + '/');
    await until('the app', () => !!document.querySelector('#view-root') && document.querySelector('#view-root').textContent.trim().length > 40, null, 40000);
    await delay(900);
  };
  const openSetup = async () => {
    if (await page.evaluate(() => !document.getElementById('setup-dock').hidden)) return;
    await pressAt('#rail-setup');
    await until('Setup', () => /left|nothing left/.test((document.getElementById('su-title') || {}).textContent || ''), null, 20000);
    await delay(400);
  };
  const openPreview = async () => {
    await pressAt('#su-card-go');
    await until('the migration preview', () => !!document.querySelector('#su-card [data-su-kept]') && !!document.getElementById('su-ia-go'), null, 20000);
    await delay(300);
  };
  const toggleState = () => page.evaluate(() => { const t = document.querySelector('#setup-dock [data-su-wide-toggle]'); return t ? { pressed: t.getAttribute('aria-pressed'), shown: t.getBoundingClientRect().width > 0, focus: document.activeElement === t, wide: document.body.classList.contains('setup-wide') } : null; });

  // ── §1 the toggle ─────────────────────────────────────────────────────────
  console.log('\n§1 the toggle (real presses, 1440, dark)');
  await page.setViewport(1440, 900, 1);
  await load('dark', 'domains');
  step('a fresh install reads normal on the server', (await serverDock()) === 'normal');
  await openSetup();
  const headInfo = await page.evaluate(() => {
    const g = document.querySelector('#setup-dock .su-head-tools'); const b = g ? [...g.children] : [];
    return { n: b.length, first: b[0] && b[0].getAttribute('aria-label'), second: b[1] && b[1].getAttribute('aria-label'), sameClass: b.length === 2 && b[0].className === b[1].className,
      w: b.map((x) => Math.round(x.getBoundingClientRect().width)), top: b.map((x) => Math.round(x.getBoundingClientRect().top)) };
  });
  step('the head: [Wide panel] [Close Setup], the same kit element, the same size, one row', headInfo.n === 2 && headInfo.first === 'Wide panel' && headInfo.second === 'Close Setup' && headInfo.sameClass && headInfo.w[0] === headInfo.w[1] && headInfo.top[0] === headInfo.top[1], JSON.stringify(headInfo));
  await shot('normal-dark-1440-domain');
  const before = await check();
  await pressAt('#setup-dock [data-su-wide-toggle]');
  await delay(350);
  let ts = await toggleState();
  const after = await check();
  step('a real press widens: aria-pressed true, focus stays on the toggle', ts && ts.pressed === 'true' && ts.focus && ts.wide, JSON.stringify(ts));
  step('wide = min(50vw, 100vw − 72 − 640) = 720 at 1440; the page beside it 648', after.dockW === 720 && after.pageW === 648, JSON.stringify({ before: [before.dockW, before.pageW], after: [after.dockW, after.pageW] }));
  const side = await page.evaluate(() => { const s = document.getElementById('sidebar'); const cs = getComputedStyle(s); return { w: Math.round(s.getBoundingClientRect().width), vis: cs.visibility, op: cs.opacity }; });
  step('the sidebar stepped aside (0 wide, hidden after its fade), the rail stays', side.w === 0 && side.vis === 'hidden' && await page.evaluate(() => document.getElementById('rail').getBoundingClientRect().width === 72), JSON.stringify(side));
  const prim = await page.evaluate(() => {
    const b = [...document.querySelectorAll('#main .btn-primary, #main .kit-btn[data-kit-btn="primary"]')].find((x) => x.getBoundingClientRect().width > 0);
    if (!b) return { none: true };
    const r = b.getBoundingClientRect(); const d = document.getElementById('setup-dock').getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { label: b.textContent.trim(), right: Math.round(r.right), dockLeft: Math.round(d.left), hit: !!hit && (hit === b || b.contains(hit)) };
  });
  step('the page\'s primary action stays in view and pressable, left of the panel', prim.none || (prim.right <= prim.dockLeft && prim.hit), JSON.stringify(prim));
  step('the server holds the choice: GET /api/config/setup-dock → wide', (await serverDock()) === 'wide');
  await shot('wide-dark-1440-domain');
  await load('dark', 'domains');
  await openSetup();
  await delay(400);
  ts = await toggleState();
  const re = await check();
  step('a reload opens Setup wide (the server answer, this computer)', ts && ts.pressed === 'true' && ts.wide && re.dockW === 720, JSON.stringify({ ts, dock: re.dockW }));
  await pressAt('#setup-dock [data-su-wide-toggle]');
  await delay(350);
  ts = await toggleState();
  step('a second press narrows: aria-pressed false, focus kept, 420 again, sidebar back', ts && ts.pressed === 'false' && ts.focus && !ts.wide && (await check()).dockW === 420 && await page.evaluate(() => document.getElementById('sidebar').getBoundingClientRect().width > 200), JSON.stringify(ts));
  step('…and the server says normal', (await serverDock()) === 'normal');
  // Keyboard: Tab from the title reaches the toggle, Space presses it.
  await page.evaluate(() => document.getElementById('su-title').focus());
  await page.pressKey('Tab');
  const kf = await page.evaluate(() => !!document.activeElement && document.activeElement.hasAttribute('data-su-wide-toggle'));
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await delay(350);
  ts = await toggleState();
  step('keyboard: Tab from the title lands on the toggle; Space widens; focus stays', kf && ts.pressed === 'true' && ts.focus, JSON.stringify({ kf, ts }));
  await pressAt('#setup-dock [data-su-wide-toggle]');
  await delay(350);

  // ── §2 the overflow gate ──────────────────────────────────────────────────
  console.log('\n§2 the overflow gate (page + panel; long synthetic content; the migration preview open)');
  for (const theme of ['dark', 'light']) {
    for (const w of [1132, 1440, 1920]) {
      await page.setViewport(w, 900, 1);
      await load(theme, 'domains', { 'curator-next-setup-dock': 'normal' });
      await openSetup();
      await openPreview();
      await gate(`${theme} ${w} normal`);
      await shot(`normal-${theme}-${w}-preview`);
      for (const t of [50, 100, 150]) {
        await pressAndFreeze('#setup-dock [data-su-wide-toggle]', t);
        await gate(`${theme} ${w} mid-move t=${t} ms`);
        if (w === 1440 && t === 100) await shot(`mid-move-${theme}-1440-100ms`);
        await finish();
        await pressAndFreeze('#setup-dock [data-su-wide-toggle]', 0);   // back to normal for the next frame
        await finish();
        await delay(80);
      }
      await pressAt('#setup-dock [data-su-wide-toggle]');
      await delay(350);
      await gate(`${theme} ${w} wide`);
      await shot(`wide-${theme}-${w}-preview`);
      await pressAt('#setup-dock [data-su-wide-toggle]');
      await delay(300);
    }
  }
  // Home, Your brain, a project page, each beside wide Setup.
  for (const theme of ['dark', 'light']) {
    for (const w of [1440, 1920]) {
      await page.setViewport(w, 900, 1);
      for (const [view, ready, label] of [['home', '.hm-page', 'Home'], ['domains', '.dm-page, [data-view-root="domains"], .kit-op', 'Your brain'], ['memory', '.prj-page', 'project page']]) {
        await load(theme, view, { 'curator-next-setup-dock': 'wide' });
        await until(label, (s) => !!document.querySelector(s), ready, 30000).catch(() => null);
        await openSetup();
        await delay(500);
        await gate(`${theme} ${w} ${label} beside wide Setup`);
        await shot(`wide-${theme}-${w}-${view}`);
      }
    }
  }

  // ── §2b v4.18.0 (P1, P6): the two screens the owner found broken ──────────
  console.log('\n§2b P1 the "Keep it on this computer only" row · P6 the instruction-files card (1132/1440/1920, normal and wide)');
  for (const w of [1132, 1440, 1920]) {
    for (const dock of ['normal', 'wide']) {
      await page.setViewport(w, 900, 1);
      // P6: the project page's Agent harnesses tab, its instruction-files card.
      await load('dark', 'memory', { 'curator-next-setup-dock': dock });
      await until('the project page', () => !!document.querySelector('#prj-tab-agents'), null, 30000).catch(() => null);
      if (await page.evaluate(() => !!document.querySelector('#prj-tab-agents'))) {
        await pressAt('#prj-tab-agents');
        await until('the agents tab', () => !!document.querySelector('[data-prj-panel="agents"]'), null, 15000).catch(() => null);
        await delay(400);
      }
      await openSetup();
      await delay(400);
      const files = await page.evaluate(() => {
        const line = document.querySelector('[data-prj-panel="agents"] .kit-files-line');
        if (!line) return null;
        const lr = line.getBoundingClientRect();
        const door = line.querySelector('.kit-files-act .btn, .kit-files-act button');
        const dr = door ? door.getBoundingClientRect() : null;
        const rows = [...line.querySelectorAll('.kit-file')].map((li) => {
          const r = li.getBoundingClientRect();
          const wd = li.querySelector('.kit-file-word');
          const wr = wd ? [...(() => { const g = document.createRange(); g.selectNodeContents(wd); return g.getClientRects(); })()].filter((t) => t.width >= 1) : [];
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, wordLines: new Set(wr.map((t) => Math.round(t.top))).size, iso: /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(li.textContent), titled: !!li.querySelector('[title]') };
        });
        const overlaps = dr ? rows.filter((r) => !(r.right <= dr.left + 0.5 || r.left >= dr.right - 0.5 || r.bottom <= dr.top + 0.5 || r.top >= dr.bottom - 0.5)).length : 0;
        return { n: rows.length, inCard: rows.every((r) => r.left >= lr.left - 1 && r.right <= lr.right + 1), overlaps, oneLineWords: rows.every((r) => r.wordLines <= 1), iso: rows.some((r) => r.iso), titled: rows.some((r) => r.titled), pro: document.documentElement.getAttribute('data-pro') === 'on' };
      });
      step(`P6 ${w} ${dock}: the instruction-files card is drawn`, !!files && files.n >= 1, JSON.stringify(files));
      if (files) {
        step(`P6 ${w} ${dock}: every file row inside the card, the door never over a row, one state word on one line`, files.inCard && files.overlaps === 0 && files.oneLineWords, JSON.stringify(files));
        step(`P6 ${w} ${dock}: no ISO time and no tooltip over the text in Simple`, files.pro || (!files.iso && !files.titled), JSON.stringify(files));
      }
      await gate(`P6 ${w} ${dock} project page, Agent harnesses tab`);
      await shot(`p6-files-${w}-${dock}`);
      // P1: the instructions flow's first step, its "Keep it on this computer only" row.
      await page.evaluate(() => {
        const b = document.createElement('button');
        b.type = 'button'; b.id = 'e2e-door-instr'; b.textContent = 'door';
        b.setAttribute('data-setup-door', JSON.stringify({ section: 'agents-brain', item: 'project:early-computing/exhibit-site', flow: 'instructions', args: { domain: 'early-computing', project: 'exhibit-site' } }));
        b.style.cssText = 'position:fixed;left:80px;top:8px;z-index:99999';
        document.body.appendChild(b);
      });
      await pressAt('#e2e-door-instr');
      const keep = await until('the keep-local row', () => !!document.querySelector('#setup-dock [data-su-act="keep-local"]'), null, 15000).then(() => true, () => false);
      step(`P1 ${w} ${dock}: the instructions flow draws "Keep it on this computer only"`, keep);
      if (keep) {
        const k = await page.evaluate(() => {
          const lab = document.querySelector('#setup-dock [data-su-act="keep-local"]').closest('label');
          const b = lab.querySelector('b'); const sp = lab.querySelector('.su-opt-text > span') || lab.querySelector('span');
          const lines = (el) => { const g = document.createRange(); g.selectNodeContents(el); return new Set([...g.getClientRects()].filter((t) => t.width >= 1).map((t) => Math.round(t.top))).size; };
          const br = b.getBoundingClientRect(); const sr = sp.getBoundingClientRect();
          return { titleLines: lines(b), overlap: !(br.bottom <= sr.top + 0.5 || sr.bottom <= br.top + 0.5 || br.right <= sr.left + 0.5 || sr.right <= br.left + 0.5) };
        });
        step(`P1 ${w} ${dock}: the title on one line, never over its description`, k.titleLines === 1 && !k.overlap, JSON.stringify(k));
      }
      await gate(`P1 ${w} ${dock} the instructions flow`);
      await shot(`p1-keep-${w}-${dock}`);
    }
  }

  // ── §2c v4.18.0 (P10): the harness table's › opens its reader (Pro) ──────
  console.log('\n§2c P10 the Agent harnesses table: every › is a live press');
  {
    await page.setViewport(1440, 900, 1);
    await load('dark', 'memory', { 'curator-next-setup-dock': 'normal' });
    await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'pro' }) }); });
    await page.evaluate(() => location.reload());
    await until('Pro', () => document.documentElement.getAttribute('data-pro') === 'on' && !!document.querySelector('#prj-tab-agents'), null, 30000).catch(() => null);
    await delay(600);
    await pressAt('#prj-tab-agents');
    await until('the harness table', () => !!document.querySelector('[data-prj-panel="agents"] .kit-st-row'), null, 20000).catch(() => null);
    await delay(400);
    const { deadChevrons } = await import('./test-helpers/press.mjs');
    const dead = await deadChevrons(page);
    step('P10: no › on the project page that is not a press (the gate\'s dead-chevron check)', dead.length === 0, JSON.stringify(dead));
    const chev = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-prj-panel="agents"] .kit-st-row')].filter((r) => r.querySelector('.kit-st-chev'));
      return rows.map((r) => { const c = r.querySelector('.kit-st-chev').getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2, name: (r.querySelector('.kit-st-open') || {}).textContent || '' }; });
    });
    step('P10: the Pro table draws rows with a ›', chev.length >= 1, JSON.stringify(chev));
    let opened = 0;
    const missed = [];
    for (let i = 0; i < chev.length; i++) {
      // In view first, then the glyph's centre where it now is (a row below the fold is pressed where a person would see it).
      const c = await page.evaluate((k) => {
        const r = [...document.querySelectorAll('[data-prj-panel="agents"] .kit-st-row')].filter((x) => x.querySelector('.kit-st-chev'))[k];
        r.scrollIntoView({ block: 'center' });
        const b = r.querySelector('.kit-st-chev').getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2, name: (r.querySelector('.kit-st-open') || {}).textContent || '' };
      }, i);
      await delay(150);
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y });
      await page.click(c.x, c.y);
      const ok1 = await until('the reader', () => !!document.querySelector('#reader-root .reader-panel'), null, 6000).then(() => true, () => false);
      if (ok1) opened++; else missed.push(c.name);
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await until('the reader closed', () => !document.querySelector('#reader-root .reader-panel'), null, 6000).catch(() => null);
      await delay(200);
    }
    step('P10: a real press on each row\'s › opens its reader', chev.length >= 1 && opened === chev.length, JSON.stringify({ rows: chev.map((c) => c.name), opened, missed }));
    await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'simple' }) }); });
  }

  // ── §3 the gate and the motion ────────────────────────────────────────────
  console.log('\n§3 under 1132 px; the motion');
  await page.setViewport(1100, 900, 1);
  await load('dark', 'domains', { 'curator-next-setup-dock': 'wide' });
  await openSetup();
  await delay(400);
  const narrow = await page.evaluate(() => { const t = document.querySelector('#setup-dock [data-su-wide-toggle]'); return { drawn: !!t && t.getBoundingClientRect().width > 0, dock: Math.round(document.getElementById('setup-dock').getBoundingClientRect().width) }; });
  step('1100 px: no toggle drawn, the panel is 420 (the remembered wide sleeps)', !narrow.drawn && narrow.dock === 420, JSON.stringify(narrow));
  await gate('dark 1100 (remembered wide, not applied)');
  await page.setViewport(1440, 900, 1);
  await delay(400);
  step('…and on a wider window the remembered choice comes back (720)', (await check()).dockW === 720);
  await pressAt('#setup-dock [data-su-wide-toggle]');
  await delay(350);
  const trans = await pressAndFreeze('#setup-dock [data-su-wide-toggle]', 0);
  const props = trans.join(' ');
  step('the move: panel width, page edge and sidebar track, each 200 ms', /width:200/.test(props) && /padding-right:200/.test(props) && /grid-template-columns:200/.test(props) && /opacity:200/.test(props), props);
  const easing = await page.evaluate(() => getComputedStyle(document.getElementById('setup-dock')).transitionTimingFunction);
  step('…ease-out (the motion token)', /cubic-bezier\(0\.2, 0, 0, 1\)/.test(easing), easing);
  await finish();
  await pressAt('#setup-dock [data-su-wide-toggle]');
  await delay(350);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await delay(100);
  const rm = await pressAndFreeze('#setup-dock [data-su-wide-toggle]', 0);
  const rmW = await page.evaluate(() => Math.round(document.getElementById('setup-dock').getBoundingClientRect().width));
  step('prefers-reduced-motion: no transition runs, the panel is wide at once', rm.every((x) => /:0$/.test(x)) && rmW === 720, JSON.stringify({ rm, rmW }));
  await finish();
  await page.send('Emulation.setEmulatedMedia', { features: [] });
} catch (e) {
  step('the run finished', false, e && e.stack ? e.stack : String(e));
  if (srv) console.log(srv.log().split('\n').slice(-15).join('\n'));
} finally {
  try { if (conn) await conn.close(); } catch { /* */ }
  try { if (browser && browser.close) await browser.close(); } catch { /* */ }
  try { if (srv) srv.child.kill('SIGTERM'); } catch { /* */ }
  if (!KEEP) { try { rmSync(base, { recursive: true, force: true }); } catch { /* */ } }
}
console.log(`\nPassed: ${passed}   Failed: ${failed}`);
process.exit(failed ? 1 : 0);
