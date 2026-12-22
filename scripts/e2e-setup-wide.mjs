#!/usr/bin/env node
/**
 * e2e-setup-wide.mjs — the wide Setup (A33 v4.17.1; its form since v4.20.0,
 * owner 2026-12-16, F47–F50). LIVE_LOCAL: a real browser, REAL pointer presses (elementFromPoint
 * hit-test + CDP mouse events, never el.click()), on the isolated demo world
 * (scripts/fixtures/world-v412: built by scripts/demo-domain.mjs into a temp
 * folder; fake HOME, own user-data and knowledge folder, CURATOR_NO_OPEN).
 * Setup's reads are answered in the browser (CDP Fetch) with SYNTHETIC, long
 * content — the migration preview with kept words, a long project path, a long
 * project name, a long harness name — so the hardest panel is the one measured.
 * Nothing is written to a harness.
 *
 *   §1 THE FORM: one kit button left of ×, "Wide panel", aria-pressed; a real
 *      press gives Setup the whole work area beside the rail, the page behind it
 *      keeps its width and takes no press and no focus; the focus stays on the
 *      toggle; the server holds the choice; a reload opens Setup wide; a second
 *      press narrows.
 *   §1b THE WAY THROUGH: a project in the tree, "Open the project", the rail,
 *      ×, Escape and Back, pressed in a real browser (the rules themselves are
 *      held by test-setup-tree.js).
 *   §2 THE OVERFLOW GATE: Setup at 1000 / 1440 / 1920, narrow and wide, and
 *      Home, Your brain, Wiki health, Backup and a project page beside the
 *      narrow Setup: ZERO text past its card or container, no box whose content
 *      is wider than it, the page ≥ 640 whenever docked.
 *   §3 THE GATE: under 800 px no toggle and a 420 px panel; from 800 px the
 *      wide form; nothing is animated.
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
import { answerOf } from './fixtures/setup-layers/worlds.mjs';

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
const RENAME = [['silver-harbor', 'harbor'], ['harbor-travel', 'trip-planner'], ['cedar-notes', 'recipes'], ['kite-relay', LONG_PROJECT], ['lantern', 'orchard'],
  ['river-gate', 'beacon'], ['home-page', 'notes'], ['"curator"', '"demo-app"'], ['/curator"', '/demo-app"'], ['"orbit"', '"garden"'], ['/orbit"', '/garden"'],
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
  const CARD = '.kit-file,.kit-files-line,.su-nextcard,.su-tn,.su-node,.su-part,.su-sec,.kit-diff,.su-diff,.su-opt,.su-pick,.su-total,.su-fixall,.su-head,.su-card-acts,.su-done-line,.su-crumb,.kit-drawer-grp,.kit-row,.cur-row,.btn,.kit-btn,.kit-link,.hm-need,.kit-band,.kit-op-head';
  const name = (el) => (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : el.tagName.toLowerCase());
  const scrollsX = (el) => { for (let a = el; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll') return a; } return null; };
  const truncates = (el) => { for (let a = el; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.textOverflow === 'ellipsis' && cs.overflowX !== 'visible') return true; } return false; };
  const sr = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return (r.width <= 1 && r.height <= 1) || cs.clipPath === 'inset(50%)' || /rect\\(0/.test(cs.clip || ''); };
  const out = [];
  for (const root of document.querySelectorAll('#main, #setup-dock')) {
    const rcs = getComputedStyle(root);
    if (root.id === 'main' && document.body.classList.contains('setup-wide')) continue;   // covered: nobody reads it
    if (rcs.display === 'none' || root.hidden) continue;
    const rr = root.getBoundingClientRect();
    const box = { left: rr.left, right: rr.right - (root.id === 'main' ? parseFloat(rcs.paddingRight) || 0 : 0) };
    const where = root.id === 'main' ? 'page' : 'panel';
    for (const el of root.querySelectorAll('*')) {
      if (el.closest('svg') || el.closest('[hidden]') || el.closest('#reader-root') || el.closest('.visually-hidden')) continue;   // text inside visually-hidden text is not counted either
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
  let world = wideWorld();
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
    await until('Setup', () => !!document.querySelector('#setup-dock .su-tn'), null, 20000);
    await delay(400);
  };
  const openPreview = async () => {
    // An optional update waits on its project's own page (v4.22.0): wide shows what changes at once, narrow after "Update…".
    await page.evaluate(() => document.querySelector('.su-tree [id^="su-tn-project"][id$="-recipes"]').scrollIntoView({ block: 'center' }));
    await pressAt('.su-tree [id^="su-tn-project"][id$="-recipes"]');
    await until('its step', () => !!document.querySelector('#su-card-2-go, #su-ia-go'), null, 20000);
    if (await page.evaluate(() => !document.getElementById('su-ia-go') && !!document.getElementById('su-card-2-go'))) await pressAt('#su-card-2-go');
    await until('the migration preview', () => !!document.querySelector('#su-card-2 [data-su-kept]') && !!document.getElementById('su-ia-go'), null, 20000);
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
  step('wide = the window less the rail: 1368 at 1440', after.dockW === 1368, JSON.stringify({ before: before.dockW, after: after.dockW }));
  // A message above the page ("Your AI model was updated") lies behind Setup too: Tab reached its Dismiss there (release review of v4.22.0).
  const hidden = await page.evaluate(async () => {
    const m = document.getElementById('main'); const w = document.createElement('div'); w.id = 'e2e-message'; w.className = 'main-inner above-page'; w.innerHTML = '<button type="button">Dismiss</button>'; m.insertBefore(w, document.getElementById('view-root'));
    const b = w.querySelector('button'); b.focus(); const got = document.activeElement === b; w.remove(); return !got;
  });
  step('★ a message above the page takes no focus while Setup covers it', hidden);
  const behind = await page.evaluate(() => {
    const v = document.getElementById('view-root'); const r = v.getBoundingClientRect(); const s = document.getElementById('sidebar').getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, 300);
    return { inert: v.hasAttribute('inert') && document.getElementById('sidebar').hasAttribute('inert'), side: Math.round(s.width), pad: getComputedStyle(document.getElementById('main')).paddingRight, covered: !!hit && document.getElementById('setup-dock').contains(hit), rail: document.getElementById('rail').getBoundingClientRect().width };
  });
  step('the page waits behind it: its sidebar and width untouched, inert, covered; the rail stays', behind.inert && behind.side > 200 && behind.pad === '0px' && behind.covered && behind.rail === 72, JSON.stringify(behind));
  step('the server holds the choice: GET /api/config/setup-dock → wide', (await serverDock()) === 'wide');
  await shot('wide-dark-1440-domain');
  await load('dark', 'domains');
  await openSetup();
  await delay(400);
  ts = await toggleState();
  const re = await check();
  step('a reload opens Setup wide (the server answer, this computer)', ts && ts.pressed === 'true' && ts.wide && re.dockW === 1368, JSON.stringify({ ts, dock: re.dockW }));
  await pressAt('#setup-dock [data-su-wide-toggle]');
  await delay(350);
  ts = await toggleState();
  step('a second press narrows: aria-pressed false, focus kept, 420 again', ts && ts.pressed === 'false' && ts.focus && !ts.wide && (await check()).dockW === 420 && await page.evaluate(() => document.getElementById('sidebar').getBoundingClientRect().width > 200), JSON.stringify(ts));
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

  // ── §1b the way through ──────────────────────────────────────────────────
  console.log('\n§1b the tree, “Open the project”, the rail, Escape and Back (1440, dark)');
  {
    const at = () => page.evaluate(() => ({ wide: document.body.classList.contains('setup-wide'), open: !document.getElementById('setup-dock').hidden, title: (document.querySelector('#su-dh, #setup-dock .su-crumb-t') || {}).textContent || '',
      view: (document.querySelector('#rail .rail-btn.active') || { dataset: {} }).dataset.view || '', focus: document.activeElement === document.body ? '' : document.activeElement.id || document.activeElement.className, page: (document.querySelector('#view-root h1') || {}).textContent || '' }));
    await load('dark', 'domains', { 'curator-next-setup-dock': 'wide' });
    const top = await page.evaluate(() => { const m = document.getElementById('main'); m.scrollTop = 160; return m.scrollTop; });
    await openSetup();
    const second = await page.evaluate(() => { const b = [...document.querySelectorAll('.su-tree [id^="su-tn-project"]')][2]; return b ? { id: b.id, name: b.querySelector('b').textContent } : null; });
    await pressAt('#' + second.id); await delay(500);
    let a = await at();
    step('a project in the tree: its setup on the right, Setup stays wide, the focus in the tree', a.wide && a.title === second.name && a.focus === second.id && a.view === 'domains', JSON.stringify({ a, second }));
    await page.evaluate(() => history.back()); await delay(500);
    a = await at();
    step('Back: Setup is narrow at the same project, the app is still there', a.open && !a.wide && a.title === second.name && a.focus !== '', JSON.stringify(a));
    await pressAt('#setup-dock [data-su-wide-toggle]'); await delay(300);
    await pressAt('#rail .rail-btn[data-view="home"]'); await until('Home', () => !!document.querySelector('.hm-page'), null, 20000); await delay(400);
    a = await at();
    step('a press on the rail: Home, with the narrow Setup beside it at the same project', a.open && !a.wide && a.title === second.name && a.view === 'home', JSON.stringify(a));
    await pressAt('#setup-dock [data-su-wide-toggle]'); await delay(300);
    await pressAt('#setup-dock [data-su-act="open-page"]'); await until('the project page', () => !!document.querySelector('.prj-page'), null, 30000).catch(() => null); await delay(500);
    a = await at();
    step('“Open the project”: Agents’ brain, Setup narrow beside it, the focus on something', a.open && !a.wide && a.view === 'memory' && a.focus !== '', JSON.stringify(a));
    await load('dark', 'domains', { 'curator-next-setup-dock': 'wide' });
    await page.evaluate((y) => { document.getElementById('main').scrollTop = y; }, top);
    await openSetup(); await page.pressKey('Escape'); await delay(400);
    a = await at();
    step('Escape with nothing chosen: the page as it was, its scroll place too', !a.open && a.view === 'domains' && a.focus !== '' && await page.evaluate((y) => document.getElementById('main').scrollTop === y, top), JSON.stringify({ a, top }));
    await openSetup(); await pressAt('#' + second.id); await delay(300); await page.pressKey('Escape'); await delay(900);
    a = await at();
    step('Escape with another project chosen: that project’s page', !a.open && a.view === 'memory' && a.focus !== '', JSON.stringify(a));
  }

  // ── §2 the overflow gate ──────────────────────────────────────────────────
  console.log('\n§2 the overflow gate (long synthetic content; the migration preview open)');
  for (const theme of ['dark', 'light']) {
    for (const w of [1000, 1440, 1920]) {
      for (const form of ['normal', 'wide']) {
        await page.setViewport(w, 900, 1);
        await load(theme, 'domains', { 'curator-next-setup-dock': form });
        await openSetup();
        await openPreview();
        await gate(`${theme} ${w} ${form}`);
        await shot(`${form}-${theme}-${w}-preview`);
        if (form !== 'wide') continue;
        for (const [sel, label] of [['[id^="su-tn-project"]', 'a project'], ['[id^="su-tn-harness"]', 'an agent'], ['#su-tn-layer-github', 'GitHub and your computers'], ['#su-tn-layer-team', 'Team'], ['#su-tn-layer-start', 'Start'], ['#su-tn-connect', 'Connect another']]) {
          if (!(await page.evaluate((x) => !!document.querySelector('.su-tree ' + x), sel))) continue;
          await page.evaluate((x) => document.querySelector('.su-tree ' + x).scrollIntoView({ block: 'center' }), sel);
          await pressAt('.su-tree ' + sel); await delay(600);
          await gate(`${theme} ${w} wide, ${label}`);
        }
      }
    }
  }
  // The pages beside the NARROW Setup: each follows its place, not the window (F39, F49).
  for (const theme of ['dark', 'light']) {
    for (const w of [1440, 1920]) {
      await page.setViewport(w, 900, 1);
      for (const [view, ready, label, tab] of [['home', '.hm-page', 'Home'], ['domains', '.dm-page, [data-view-root="domains"], .kit-op', 'Your brain'], ['domains', '[data-kit-tab="health"]', 'Wiki health', '[data-kit-tab="health"]'], ['sync', '#view-root h1', 'Backup'], ['memory', '.prj-page', 'project page']]) {
        await load(theme, view, { 'curator-next-setup-dock': 'normal' });
        await until(label, (s) => !!document.querySelector(s), ready, 30000).catch(() => null);
        if (tab && await page.evaluate((x) => !!document.querySelector(x), tab)) { await pressAt(tab); await delay(900); }
        await openSetup();
        await delay(500);
        await gate(`${theme} ${w} ${label} beside the narrow Setup`);
        await shot(`beside-${theme}-${w}-${label.replace(/ /g, '-')}`);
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
      // v4.21.0 (design B): the file chips became rows of "Instructions and skills" (#prj-agents-reads), one state each.
      const files = await page.evaluate(() => {
        const list = document.getElementById('prj-agents-reads');
        if (!list) return null;
        const lr = list.getBoundingClientRect();
        const rows = [...list.querySelectorAll('.kit-row')].map((li) => {
          const r = li.getBoundingClientRect();
          const st = li.querySelector('.kit-mk-need-act-word, .kit-mk-word');
          const sr = st ? [...st.getClientRects()] : [];
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, word: st ? st.textContent.trim() : '', wordLines: new Set(sr.map((t) => Math.round(t.top))).size,
            stInside: !st || (() => { const b = st.getBoundingClientRect(); return b.left >= r.left - 0.5 && b.right <= r.right + 0.5; })(),
            iso: /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(li.textContent),
            // A kit row's meta carries its own full text as a title (for a cut line); a title that says MORE than the text is the fault.
            titled: [...li.querySelectorAll('[title]')].some((t) => t.getAttribute('title').trim() !== t.textContent.trim()) };
        });
        return { lines: rows.map((r) => r.word), n: rows.length, inCard: rows.every((r) => r.left >= lr.left - 1 && r.right <= lr.right + 1), overlaps: rows.filter((r) => !r.stInside).length,
          oneLineWords: rows.every((r) => r.wordLines <= 1), iso: rows.some((r) => r.iso), titled: rows.some((r) => r.titled), pro: document.documentElement.getAttribute('data-pro') === 'on' };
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
  console.log('\n§2c P10 the Agent harnesses table: no › that opens nothing');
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
    // v4.18.0 (P10, owner: never the same information twice): the harness table's rows open nothing and draw no ›.
    const t = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-prj-panel="agents"] .kit-st-row')];
      return { rows: rows.length, chev: rows.filter((r) => r.querySelector('.kit-st-chev')).length, open: rows.filter((r) => r.querySelector('[data-kit-row-open]')).length };
    });
    step('P10: the harness table draws its rows, none with a › and none opening a reader', t.rows >= 1 && t.chev === 0 && t.open === 0, JSON.stringify(t));
    // v4.21.0 (design B): each row of Instructions and skills has ONE door, inside its row: its state's chip, or its ›.
    const f = await page.evaluate(() => {
      const list = document.getElementById('prj-agents-reads'); if (!list) return null;
      const rows = [...list.querySelectorAll('.kit-row')];
      const bad = rows.filter((r) => { const d = r.querySelectorAll('.kit-mk-need-act, [data-kit-row-open]').length; const doors = r.querySelectorAll('.kit-mk-need-act').length + (r.matches('[data-kit-row-open]') ? 1 : 0); return doors > 1 || d > 1; }).length;
      return { rows: rows.length, bad };
    });
    step('P10: each row of Instructions and skills has at most ONE door, inside it', !!f && f.rows >= 1 && f.bad === 0, JSON.stringify(f));
    await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'simple' }) }); });
  }

  // ── §2d the approved people (v4.22.0, setup-design), every layer's page, and on a phone's width ──
  console.log('\n§2d the three people of the approved pictures: every page, 375 px, 1000 and 1440');
  world = null;
  for (const who of ['first', 'one', 'team']) {
    world = { answer: (m, u) => answerOf(who, m, u) };
    for (const [w, dock, theme] of [[375, 'normal', 'light'], [1000, 'wide', 'dark'], [1440, 'normal', 'dark']]) {
      await page.setViewport(w, 900, 1);
      await load(theme, 'home', { 'curator-next-setup-dock': dock });
      if (w < 600) { await pressAt('#rail-menu-toggle'); await delay(300); await page.evaluate(() => document.getElementById('rail-setup').scrollIntoView({ block: 'center' })); }   // a phone's width: the rail opens from the top bar
      await openSetup();
      const faults = [];
      const heights = new Set();
      for (const key of ['left', 'layer-start', 'layer-github', 'layer-team', 'connect', 'projects']) {
        const id = (await page.evaluate((k) => ['su-tn-' + k, 'su-li-' + k].find((x) => document.getElementById(x)) || '', key));
        if (!id) continue;
        await page.evaluate((x) => document.getElementById(x).scrollIntoView({ block: 'center' }), id);
        await pressAt('#' + id); await delay(250);
        // On a phone's width the panel covers the page, which nobody reads then.
        const out = (await check()).out.filter((o) => w >= 600 || o.where === 'panel'); if (out.length) faults.push([key, out.slice(0, 2)]);
        if (dock === 'wide') { heights.add(await page.evaluate(() => { const t = document.querySelector('.su-tree'); return Math.round(document.getElementById('su-tn-layer-github').getBoundingClientRect().top - t.getBoundingClientRect().top); })); continue; }
        if (await page.evaluate(() => !!document.getElementById('su-level-back'))) await pressAt('#su-level-back');
        await delay(150);
      }
      step(`${who} ${w} ${dock} ${theme}: every page, nothing past its container` + (dock === 'wide' ? '; GitHub never moves' : ''), !faults.length && heights.size <= 1, JSON.stringify([faults, [...heights]]));
    }
  }

  // ── §3 the gate ───────────────────────────────────────────────────────────
  world = wideWorld();
  console.log('\n§3 under 800 px; nothing moves');
  await page.setViewport(780, 900, 1);
  await load('dark', 'domains', { 'curator-next-setup-dock': 'wide' });
  await openSetup();
  await delay(400);
  const narrow = await page.evaluate(() => { const t = document.querySelector('#setup-dock [data-su-wide-toggle]'); return { drawn: !!t && t.getBoundingClientRect().width > 0, dock: Math.round(document.getElementById('setup-dock').getBoundingClientRect().width), tree: !!document.querySelector('.su-w') }; });
  step('780 px: no toggle drawn, the panel is the normal 420 (the remembered wide sleeps)', !narrow.drawn && narrow.dock === 420 && !narrow.tree, JSON.stringify(narrow));
  await gate('dark 780 (remembered wide, not applied)');
  await page.setViewport(800, 900, 1);
  await delay(400);
  step('…at 800 px it comes back: 728, the tree beside the branch', (await check()).dockW === 728 && await page.evaluate(() => !!document.querySelector('.su-w .su-tree')));
  await gate('dark 800 wide');
  await page.setViewport(1440, 900, 1);
  await delay(300);
  await pressAt('#setup-dock [data-su-wide-toggle]');
  const moving = await page.evaluate(() => { const d = document.getElementById('setup-dock'); return { n: document.getAnimations().filter((x) => x instanceof CSSTransition && /^(width|padding-right|grid-template-columns)$/.test(x.transitionProperty)).length, w: Math.round(d.getBoundingClientRect().width) }; });
  step('the press changes the form at once: no layout is animated', moving.n === 0 && moving.w === 420, JSON.stringify(moving));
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
