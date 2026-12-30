#!/usr/bin/env node
/**
 * e2e-home-overlap.mjs — Pro's Home & All projects geometry, overlap and DOM focus-order suite (LIVE_LOCAL).
 *
 * Starts the real app on a free port over an invented awkward world (test-helpers/overlap-world.mjs) with a fake
 * HOME and measures real browser rectangles (Range rects for text nodes, getBoundingClientRect for signs/buttons):
 *   1. Preconditions: the awkward data is really on screen ("changed hands", green .wk-mk svg, .wk-lt b, Needs you)
 *   2. Home at 1440, 900, 375 px (Pro on): no .wk-name text over .wk-box; no .wk-mk svg or .wk-lt b over buttons/links
 *      or another row's text; no two buttons overlap; nothing scrolls sideways; Needs you beside Handoffs at 1440,
 *      above Who is working where with matching DOM focusable order at 900 and 375
 *   3. Live resize 1440 -> 375 -> 1440 on the same page without reload: order follows
 *   4. All projects at 1440 and 375 px: finished plan opened by "All 11" shows 11 task lines; no overlap of task
 *      texts, signs and buttons; nothing scrolls sideways
 *
 *   node scripts/e2e-home-overlap.mjs [--shots <dir>]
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
import { writeOverlapWorld, HERE, BUSY_PROJECT } from './test-helpers/overlap-world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0;
let failed = 0;
const step = (name, ok, detail) => {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 900) : '')); }
};
if (!findBrowser()) {
  console.log('⊘ e2e-home-overlap: no Chrome / Chromium / Edge found — skipped.');
  process.exit(0);
}

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-overlap-'));
const NOW = Date.now();
const ud = path.join(base, 'ud');
const domains = path.join(base, 'domains');
const home = path.join(base, 'home');
for (const d of [ud, domains, home]) mkdirSync(d, { recursive: true });
writeFileSync(path.join(ud, '.curator-install-id'), 'aa11bb\n');
writeFileSync(path.join(ud, '.curator-machine-id'), HERE + '\n');
writeFileSync(path.join(ud, '.curator-config.json'), JSON.stringify({ uiDetail: 'pro', computerName: 'Studio Mac' }), { mode: 0o600 });
writeOverlapWorld(domains, NOW);
const call = (o) => JSON.stringify({ ts: new Date(NOW - 60e3).toISOString(), ...o, sid: '5e5520000001' }) + '\n';
writeFileSync(
  path.join(ud, '.mcp-usage.jsonl'),
  call({ ev: 'session', client: 'claude-code', app: 'claude-code' })
  + call({ tool: 'get_project_context', domain: 'projects', ok: true, refused: false, ms: 9, project: BUSY_PROJECT }),
);

const port = await new Promise((res) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});
const env = {
  ...process.env,
  PORT: String(port),
  CURATOR_NO_OPEN: '1',
  CURATOR_TEST_USER_DATA_DIR: ud,
  CURATOR_TEST_DOMAINS_DIR: domains,
  CURATOR_TEST_SETUP_HOME: home,
  HOME: home,
  DOTENV_CONFIG_PATH: path.join(base, 'none'),
};
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'ignore', 'pipe'] });
let log = '';
child.stderr.on('data', (d) => { log += d; });
const origin = `http://localhost:${port}`;

/** Shared browser-side geometry helpers injected into evaluate calls. */
function measureHomeInPage() {
  const TOL = 0.5;
  const ov = (a, b) => a.left < b.right - TOL && b.left < a.right - TOL && a.top < b.bottom - TOL && b.top < a.bottom - TOL;
  const isVisible = (el) => {
    if (!el || !el.isConnected) return false;
    if (el.closest('[hidden], [inert], .visually-hidden, .wk-fold[data-open="false"], .ap-fold:not(.is-open)')) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };
  const rectObj = (r, label) => ({ left: Math.round(r.left * 10) / 10, right: Math.round(r.right * 10) / 10, top: Math.round(r.top * 10) / 10, bottom: Math.round(r.bottom * 10) / 10, label });
  const textRectsOf = (root) => {
    if (!root || !isVisible(root)) return [];
    const out = [];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode())) {
      const txt = (node.nodeValue || '').trim();
      if (!txt) continue;
      const parent = node.parentElement;
      if (!parent || !isVisible(parent)) continue;
      const pcs = getComputedStyle(parent);
      const clipsX = pcs.overflowX === 'hidden' || pcs.overflowX === 'clip';
      const clipsY = pcs.overflowY === 'hidden' || pcs.overflowY === 'clip';
      const clip = (clipsX || clipsY) ? parent.getBoundingClientRect() : null;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (r.width <= 0.5 || r.height <= 0.5) continue;
        let left = r.left, right = r.right, top = r.top, bottom = r.bottom;
        if (clip) {
          if (clipsX) { left = Math.max(left, clip.left); right = Math.min(right, clip.right); }
          if (clipsY) { top = Math.max(top, clip.top); bottom = Math.min(bottom, clip.bottom); }
        }
        if (right - left > 0.5 && bottom - top > 0.5) out.push(rectObj({ left, right, top, bottom }, txt.slice(0, 60)));
      }
    }
    return out;
  };
  const focusablesOf = (root) => {
    if (!root) return [];
    return [...root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter((el) => isVisible(el));
  };

  const grid = document.querySelector('.wk-grid');
  const rows = grid ? [...grid.querySelectorAll('.wk-project')].filter(isVisible) : [];
  const allBoxes = grid ? [...grid.querySelectorAll('.wk-box')].filter(isVisible).map((b) => ({ el: b, r: rectObj(b.getBoundingClientRect(), b.getAttribute('data-wk-day') || 'box') })) : [];

  // 1. No .wk-name text (Range over text nodes) lies over any .wk-box.
  const textOverBox = [];
  for (const row of rows) {
    const nameEl = row.querySelector('.wk-name');
    const tRects = textRectsOf(nameEl);
    for (const tr of tRects) {
      for (const bx of allBoxes) {
        if (ov(tr, bx.r)) textOverBox.push({ text: tr.label, textRect: tr, box: bx.r });
      }
    }
  }

  // 2. No sign (.wk-mk svg) or visible letters (.wk-lt b) overlaps a button/link (.wk-acts, Continue…, Open, etc.) or another row's text.
  const signOrLetterOverlap = [];
  const rowTextMap = new Map(rows.map((row) => [row, textRectsOf(row.querySelector('.wk-name')).concat(textRectsOf(row.querySelector('.wk-end')))]));
  const extraGridTexts = grid ? textRectsOf(grid.querySelector('.wk-more-line')).concat(textRectsOf(grid.querySelector('.wk-key'))) : [];
  const gridControls = grid
    ? [...grid.querySelectorAll('.wk-acts, .wk-acts button, .wk-acts a, [data-continue], [data-wk-act="open"], button:not([data-wk-bar]), a[href]')]
      .filter(isVisible)
      .map((el) => ({ el, r: rectObj(el.getBoundingClientRect(), (el.textContent || el.className || '').trim().slice(0, 40)) }))
    : [];

  for (const row of rows) {
    const marks = [...row.querySelectorAll('.wk-mk svg')].filter(isVisible).map((el) => ({ kind: 'mk', el, r: rectObj(el.getBoundingClientRect(), 'wk-mk') }));
    const letters = [...row.querySelectorAll('.wk-lt b')].filter(isVisible).map((el) => ({ kind: 'lt', el, r: rectObj(el.getBoundingClientRect(), (el.textContent || '').trim()) }));
    const ownNext = textRectsOf(row.querySelector('.wk-next'));
    for (const item of marks.concat(letters)) {
      for (const c of gridControls) {
        if (ov(item.r, c.r)) signOrLetterOverlap.push({ item: item.kind + ':' + item.r.label, over: 'control:' + c.r.label, itemRect: item.r, overRect: c.r });
      }
      for (const nt of ownNext) {
        if (ov(item.r, nt)) signOrLetterOverlap.push({ item: item.kind + ':' + item.r.label, over: 'next:' + nt.label, itemRect: item.r, overRect: nt });
      }
      for (const otherRow of rows) {
        if (otherRow === row) continue;
        for (const ot of rowTextMap.get(otherRow) || []) {
          if (ov(item.r, ot)) signOrLetterOverlap.push({ item: item.kind + ':' + item.r.label, over: 'other-row:' + ot.label, itemRect: item.r, overRect: ot });
        }
      }
      for (const et of extraGridTexts) {
        if (ov(item.r, et)) signOrLetterOverlap.push({ item: item.kind + ':' + item.r.label, over: 'grid-meta:' + et.label, itemRect: item.r, overRect: et });
      }
    }
  }

  // 3. No two visible buttons overlap on Home.
  const page = document.querySelector('.wk-page');
  const buttons = page
    ? [...page.querySelectorAll('button, a[href], [role="button"], [role="link"]')]
      .filter(isVisible)
      .map((el) => ({ el, r: rectObj(el.getBoundingClientRect(), (el.textContent || el.getAttribute('aria-label') || el.id || el.className).trim().slice(0, 40)) }))
    : [];
  const buttonOverlap = [];
  for (let i = 0; i < buttons.length; i++) {
    for (let j = i + 1; j < buttons.length; j++) {
      const a = buttons[i], b = buttons[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      if (ov(a.r, b.r)) buttonOverlap.push({ a: a.r.label, b: b.r.label, ra: a.r, rb: b.r });
    }
  }

  // 4. Sideways scroll.
  const main = document.getElementById('main');
  const overflowCards = [...document.querySelectorAll('.wk-page .wk-card, .wk-page .hn-card')]
    .filter(isVisible)
    .filter((c) => c.getBoundingClientRect().right > window.innerWidth + 1)
    .map((c) => ({ cls: c.className, right: Math.round(c.getBoundingClientRect().right), vw: window.innerWidth }));
  const sideways = {
    docOverflow: document.documentElement.scrollWidth - window.innerWidth,
    mainOverflow: main ? main.scrollWidth - main.clientWidth : 0,
    overflowCards,
  };

  // 5. Relative positions and DOM focus order of Needs you, Who is working where, and Handoffs.
  const needsEl = [document.querySelector('.wk-side'), document.querySelector('.hn-card')].find(isVisible) || document.querySelector('.wk-side') || document.querySelector('.hn-card');
  const hnCard = [document.querySelector('.hn-card'), needsEl].find(isVisible) || needsEl;
  const whoEl = [document.querySelector('.wk-who-where'), document.querySelector('.hm-presence')].find(isVisible) || document.querySelector('.wk-who-where') || document.querySelector('.hm-presence');
  const needsRect = needsEl ? rectObj(needsEl.getBoundingClientRect(), 'needs') : null;
  const hnRect = hnCard ? rectObj(hnCard.getBoundingClientRect(), 'hn-card') : null;
  const whoRect = whoEl ? rectObj(whoEl.getBoundingClientRect(), 'who') : null;
  const gridRect = grid ? rectObj(grid.getBoundingClientRect(), 'wk-grid') : null;

  const needsFocus = focusablesOf(needsEl);
  const whoFocus = focusablesOf(whoEl);
  let domOrderOk = needsFocus.length > 0 && whoFocus.length > 0;
  for (const a of needsFocus) {
    for (const b of whoFocus) {
      if (!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)) { domOrderOk = false; break; }
    }
    if (!domOrderOk) break;
  }

  const needsBesideHandoffs = !!(hnRect && gridRect && hnRect.left >= gridRect.right - 1 && hnRect.top < gridRect.bottom && gridRect.top < hnRect.bottom);
  const needsAboveWho = !!(needsRect && whoRect && needsRect.bottom <= whoRect.top + 1 && needsRect.top < whoRect.top);

  return {
    textOverBox: textOverBox.slice(0, 12),
    signOrLetterOverlap: signOrLetterOverlap.slice(0, 12),
    buttonOverlap: buttonOverlap.slice(0, 12),
    sideways,
    layout: {
      needsBesideHandoffs,
      needsAboveWho,
      domOrderOk,
      needsFocusCount: needsFocus.length,
      whoFocusCount: whoFocus.length,
      needsRect,
      hnRect,
      whoRect,
      gridRect,
    },
    samePage: window.__samePage || null,
  };
}

function measureAllProjectsInPage() {
  const TOL = 0.5;
  const ov = (a, b) => a.left < b.right - TOL && b.left < a.right - TOL && a.top < b.bottom - TOL && b.top < a.bottom - TOL;
  const isVisible = (el) => {
    if (!el || !el.isConnected) return false;
    if (el.closest('[hidden], [inert], .visually-hidden, .ap-fold:not(.is-open)')) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };
  const rectObj = (r, label) => ({ left: Math.round(r.left * 10) / 10, right: Math.round(r.right * 10) / 10, top: Math.round(r.top * 10) / 10, bottom: Math.round(r.bottom * 10) / 10, label });
  const textRectsOf = (root, excludeSel = null) => {
    if (!root || !isVisible(root)) return [];
    const out = [];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode())) {
      const txt = (node.nodeValue || '').trim();
      if (!txt) continue;
      const parent = node.parentElement;
      if (!parent || !isVisible(parent)) continue;
      if (excludeSel && parent.closest(excludeSel)) continue;
      const pcs = getComputedStyle(parent);
      const clipsX = pcs.overflowX === 'hidden' || pcs.overflowX === 'clip';
      const clipsY = pcs.overflowY === 'hidden' || pcs.overflowY === 'clip';
      const clip = (clipsX || clipsY) ? parent.getBoundingClientRect() : null;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (r.width <= 0.5 || r.height <= 0.5) continue;
        let left = r.left, right = r.right, top = r.top, bottom = r.bottom;
        if (clip) {
          if (clipsX) { left = Math.max(left, clip.left); right = Math.min(right, clip.right); }
          if (clipsY) { top = Math.max(top, clip.top); bottom = Math.min(bottom, clip.bottom); }
        }
        if (right - left > 0.5 && bottom - top > 0.5) out.push(rectObj({ left, right, top, bottom }, txt.slice(0, 60)));
      }
    }
    return out;
  };

  const page = document.querySelector('.ap-page');
  const taskOverlaps = [];
  const tasks = page ? [...page.querySelectorAll('.ap-task')].filter(isVisible) : [];
  for (const task of tasks) {
    const tid = (task.querySelector('.ap-id') || {}).textContent?.trim() || task.id || 'task';
    const groups = [];
    const addGroup = (name, rects) => { if (rects.length) groups.push({ name, rects }); };
    addGroup('title', textRectsOf(task.querySelector('.ap-title')));
    const tok = task.querySelector('.ap-tok');
    if (isVisible(tok)) addGroup('tok', [rectObj(tok.getBoundingClientRect(), 'tok')]);
    const stops = [...task.querySelectorAll('.ap-stop')];
    stops.forEach((st, si) => {
      const sg = st.querySelector('.ap-sign');
      if (isVisible(sg)) addGroup('stop-' + si + '-sign', [rectObj(sg.getBoundingClientRect(), 'sign-' + si)]);
      const nameRects = textRectsOf(st.querySelector('.ap-name')).concat(textRectsOf(st.querySelector('.ap-no')));
      addGroup('stop-' + si + '-text', nameRects);
    });
    const nowEl = task.querySelector('.ap-now');
    addGroup('now-text', textRectsOf(nowEl, '.ap-act'));
    const actBtns = nowEl ? [...nowEl.querySelectorAll('.ap-act button, .ap-act a')].filter(isVisible) : [];
    actBtns.forEach((b, bi) => addGroup('now-btn-' + bi, [rectObj(b.getBoundingClientRect(), (b.textContent || '').trim().slice(0, 30))]));

    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        for (const ra of groups[i].rects) {
          for (const rb of groups[j].rects) {
            if (ov(ra, rb)) {
              taskOverlaps.push({ task: tid, a: groups[i].name + ':' + ra.label, b: groups[j].name + ':' + rb.label, ra, rb });
            }
          }
        }
      }
    }
  }

  // No two visible buttons overlap inside .ap-page.
  const buttons = page
    ? [...page.querySelectorAll('button, a[href], [role="button"], [role="link"]')]
      .filter(isVisible)
      .map((el) => ({ el, r: rectObj(el.getBoundingClientRect(), (el.textContent || el.getAttribute('aria-label') || el.id || el.className).trim().slice(0, 40)) }))
    : [];
  const buttonOverlaps = [];
  for (let i = 0; i < buttons.length; i++) {
    for (let j = i + 1; j < buttons.length; j++) {
      const a = buttons[i], b = buttons[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      if (ov(a.r, b.r)) buttonOverlaps.push({ a: a.r.label, b: b.r.label, ra: a.r, rb: b.r });
    }
  }

  const main = document.getElementById('main');
  const overflowCards = page
    ? [...page.querySelectorAll('.ap-card')]
      .filter(isVisible)
      .filter((c) => c.getBoundingClientRect().right > window.innerWidth + 1)
      .map((c) => ({ id: c.id || c.className, right: Math.round(c.getBoundingClientRect().right), vw: window.innerWidth }))
    : [];
  const sideways = {
    docOverflow: document.documentElement.scrollWidth - window.innerWidth,
    mainOverflow: main ? main.scrollWidth - main.clientWidth : 0,
    overflowCards,
  };

  return {
    visibleTasks: tasks.length,
    taskOverlaps: taskOverlaps.slice(0, 12),
    buttonOverlaps: buttonOverlaps.slice(0, 12),
    sideways,
  };
}

let browser = null;
let conn = null;
try {
  let ready = false;
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(origin + '/api/version')).ok) { ready = true; break; } } catch { /* not yet */ }
    await delay(200);
  }
  if (!ready) throw new Error('server did not start in time: ' + log.slice(-400));

  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);

  const until = async (label, fn, arg, ms = 30000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null;
      try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(80);
    }
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const clickMatch = async (sel, textRe) => {
    const h = await page.evaluate(([q, src]) => {
      const re = src ? new RegExp(src) : null;
      const el = [...document.querySelectorAll(q)].find((x) => (!re || re.test((x.textContent || '').trim())));
      if (!el) return { ok: false, reason: 'missing' };
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      const X = r.left + Math.min(40, r.width / 2);
      const Y = r.top + r.height / 2;
      const hit = document.elementFromPoint(X, Y);
      return { X, Y, ok: !!hit && (hit === el || el.contains(hit)), text: (el.textContent || '').trim() };
    }, [sel, textRe ? textRe.source : '']);
    if (!h.ok) throw new Error('covered or missing: ' + sel + (textRe ? ' ' + textRe : '') + ' ' + JSON.stringify(h));
    await page.click(h.X, h.Y);
  };

  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__err = [];
      addEventListener('error', (e) => window.__err.push(e.message));
      addEventListener('unhandledrejection', (e) => window.__err.push(String(e.reason && e.reason.stack || e.reason)));`,
  });

  await page.setViewport(1440, 1700, 1);
  await page.navigate(origin + '/api/version');
  await page.evaluate(() => {
    localStorage.clear();
    for (const [k, x] of Object.entries({
      'curator-next-theme': 'light',
      'curator-next-view': 'home',
      'curator-next-pro': 'on',
      'curator-next-onboarding-dismissed-v1': '1',
    })) localStorage.setItem(k, x);
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1');
  });
  await page.navigate(origin);
  await until('Pro’s Home with Needs you and Handoffs', () => (
    document.querySelector('.hm-map-sec')
    && document.querySelector('.hm-presence:not([aria-busy])')
    && document.querySelector('.wk-boxes')
    && document.querySelector('.hn-card:not([aria-busy])')
  ));
  await delay(500);

  // ── 1. Preconditions: awkward data really is on screen ────────────────
  console.log('\n1. awkward data on screen');
  const pre = await page.evaluate(() => {
    const names = [...document.querySelectorAll('.wk-grid .wk-name')].map((e) => e.textContent.replace(/\s+/g, ' ').trim());
    const changedHands = names.find((t) => /\d+\s+handoffs?\s+and\s+\d+\s+plans?\s+·\s+changed\s+hands\s+\d+×/.test(t)) || '';
    const vis = (el) => {
      if (!el || el.closest('[hidden], .wk-fold[data-open="false"]')) return false;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0.5 && r.height > 0.5;
    };
    const mkCount = [...document.querySelectorAll('.wk-grid .wk-mk svg')].filter(vis).length;
    const ltCount = [...document.querySelectorAll('.wk-grid .wk-lt b')].filter(vis).length;
    const actsCount = [...document.querySelectorAll('.wk-grid .wk-acts')].filter(vis).length;
    const quietLine = (document.querySelector('.wk-more-line') || document.querySelector('.wk-quiet') || {}).textContent || '';
    const needsCount = [...document.querySelectorAll('.wk-side button:not([disabled]), .hn-card button:not([disabled])')].filter(vis).length;
    const whoCount = [...document.querySelectorAll('.wk-who-where [tabindex="0"], .hm-presence [tabindex="0"]')].filter(vis).length;
    return { changedHands, mkCount, ltCount, actsCount, quietLine: quietLine.replace(/\s+/g, ' ').trim(), needsCount, whoCount };
  });
  step('busy project line with handoffs, plans and "changed hands" is on screen', !!pre.changedHands, pre);
  step('at least one green .wk-mk svg sign is on screen', pre.mkCount > 0, pre);
  step('at least one visible .wk-lt b letter is on screen', pre.ltCount > 0, pre);
  step('Needs you and Who is working where both have visible focusable elements', pre.needsCount > 0 && pre.whoCount > 0, pre);
  step('quiet projects without a handoff are represented', /without a handoff/.test(pre.quietLine), pre);

  // ── 2. Home geometry & order at 1440, 900 and 375 px ──────────────────
  console.log('\n2. Home at 1440, 900 and 375 px');
  for (const w of [1440, 900, 375]) {
    await page.setViewport(w, 1700, 1);
    await delay(450);
    await shot('home-' + w);
    const m = await page.evaluate(measureHomeInPage);
    step(`Home ${w} px: no .wk-name text lies over a .wk-box`, m.textOverBox.length === 0, m.textOverBox);
    step(`Home ${w} px: no .wk-mk sign or .wk-lt letter overlaps buttons/links or another row’s text`, m.signOrLetterOverlap.length === 0, m.signOrLetterOverlap);
    step(`Home ${w} px: no two buttons overlap`, m.buttonOverlap.length === 0, m.buttonOverlap);
    step(`Home ${w} px: nothing scrolls sideways`, m.sideways.docOverflow <= 1 && m.sideways.mainOverflow <= 1 && m.sideways.overflowCards.length === 0, m.sideways);
    if (w === 1440) {
      step('Home 1440 px: Needs you stands beside Handoffs', m.layout.needsBesideHandoffs, m.layout);
    } else {
      step(
        `Home ${w} px: Needs you is above Who is working where and DOM focus order matches`,
        m.layout.needsAboveWho && m.layout.domOrderOk,
        m.layout,
      );
    }
  }

  // ── 3. Live resize 1440 -> 375 -> 1440 without reload ─────────────────
  console.log('\n3. live resize 1440 -> 375 -> 1440 without reload');
  await page.setViewport(1440, 1700, 1);
  await delay(450);
  await page.evaluate(() => { window.__samePage = 'no-reload'; });
  const r1 = await page.evaluate(measureHomeInPage);
  step('resize start (1440): Needs you stands beside Handoffs', r1.samePage === 'no-reload' && r1.layout.needsBesideHandoffs, r1.layout);

  await page.setViewport(375, 1700, 1);
  await delay(450);
  const r2 = await page.evaluate(measureHomeInPage);
  step(
    'resize 1440 -> 375 (same page): Needs you moves above Who is working where with matching DOM focus order',
    r2.samePage === 'no-reload' && r2.layout.needsAboveWho && r2.layout.domOrderOk,
    { samePage: r2.samePage, layout: r2.layout },
  );

  await page.setViewport(1440, 1700, 1);
  await delay(450);
  const r3 = await page.evaluate(measureHomeInPage);
  step(
    'resize 375 -> 1440 (same page): Needs you stands beside Handoffs again',
    r3.samePage === 'no-reload' && r3.layout.needsBesideHandoffs,
    { samePage: r3.samePage, layout: r3.layout },
  );

  // ── 4. All projects at 1440 and 375 px ────────────────────────────────
  console.log('\n4. All projects at 1440 and 375 px');
  await clickMatch('.rail-btn', /Agents/);
  await until('All projects with active and finished plans', () => (
    document.querySelector('.ap-page .ap-task') && document.querySelector('.ap-plan.is-done [data-ap-act="fold"]')
  ));
  await delay(400);

  const hasAll11 = await page.evaluate(() => {
    const btn = document.querySelector('.ap-plan.is-done [data-ap-act="fold"]');
    return btn ? (btn.textContent || '').trim() : '';
  });
  step('All projects: finished plan has "All 11" toggle', /All\s+11/.test(hasAll11), hasAll11);

  await clickMatch('.ap-plan.is-done [data-ap-act="fold"]', /All\s+11/);
  await until('finished plan fold opens', () => document.querySelector('.ap-plan.is-done .ap-fold.is-open'));
  await delay(450);

  const doneTaskCount = await page.evaluate(() => document.querySelectorAll('.ap-plan.is-done .ap-tasks .ap-task').length);
  step('All projects: finished plan opened by "All 11" shows 11 task lines', doneTaskCount === 11, { shown: doneTaskCount, expected: 11 });

  for (const w of [1440, 375]) {
    await page.setViewport(w, 1700, 1);
    await delay(450);
    await shot('all-projects-' + w);
    const ap = await page.evaluate(measureAllProjectsInPage);
    step(`All projects ${w} px: task lines are visible`, ap.visibleTasks > 0, { visibleTasks: ap.visibleTasks });
    step(`All projects ${w} px: no overlap of task texts, signs and buttons`, ap.taskOverlaps.length === 0 && ap.buttonOverlaps.length === 0, { taskOverlaps: ap.taskOverlaps, buttonOverlaps: ap.buttonOverlaps });
    step(`All projects ${w} px: nothing scrolls sideways`, ap.sideways.docOverflow <= 1 && ap.sideways.mainOverflow <= 1 && ap.sideways.overflowCards.length === 0, ap.sideways);
  }

  // ── 5. No page or server errors ───────────────────────────────────────
  const errs = await page.evaluate(() => window.__err || []);
  step('no error on the page', errs.length === 0, errs);
  step('the server wrote no error', !/Error/.test(log), log.slice(-400));
} catch (err) {
  failed++;
  console.log('  \x1b[31m✗\x1b[0m stopped: ' + ((err && err.stack) || err));
} finally {
  try { if (conn) await conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  child.kill();
  await delay(300);
  rmSync(base, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
