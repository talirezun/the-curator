#!/usr/bin/env node
/**
 * e2e-projects.mjs — the Projects page, "Your agents' brain" (release 6.1,
 * kit v2), DRIVEN IN A REAL BROWSER (LIVE_LOCAL).
 *
 * Starts the app on a free port against an ISOLATED world (scripts/demo-domain.mjs
 * --workspace, its own user-data and domains dirs, a FAKE HOME, CURATOR_NO_OPEN)
 * and drives the page the way a person does — every user press is a REAL
 * POINTER press at coordinates (elementFromPoint + CDP mouse events, never
 * el.click()), every key a CDP key event:
 *
 *   · both modes draw the SAME three tabs: Now · Agent harnesses · Starting kit,
 *     and the five bands (header · glance · needs you · tabs · record · quiet);
 *   · Now: the relay glance and "Who resumes from it"; the needs-you band's
 *     first fix is the page's ONE primary (the header's Connect steps down);
 *     the latest note; the Record band opens and stays open across a repaint;
 *   · Agent harnesses: the readiness grid and one row per harness; a row's
 *     chevron opens the harness DRAWER (role=dialog, named by the harness,
 *     focus on its title), Tab stays inside, Esc and the footer's Close put
 *     focus back on the row; "Connect an agent harness" opens the connect
 *     drawer and Esc returns to it; Starting kit's Reading budget row opens
 *     the budget drawer;
 *   · Pro adds the glance figures and the Rows/Table switch;
 *   · 1440 and 375 px (no sideways scroll), both themes.
 *
 *   node scripts/e2e-projects.mjs [--shots <dir>] [--keep]
 *
 * With --shots, saves the acceptance screenshots at 1440 px: Simple Now,
 * Simple Agent harnesses, Pro Now, Pro Agent harnesses, the harness drawer
 * open (Simple and Pro), dark; plus the light theme and 375 px. The demo
 * workspace is synthetic; nothing personal is on screen except what the
 * connect flow's MCP entry would show — that step is never photographed.
 */
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, utimesSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 220) : '')); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}
// v4.11.2 (audit A4): EVERY drawer's footer sits flush at the drawer's
// bottom, opaque, nothing renders below or under it, and the body's last
// element is reachable by scrolling. Measured on the live drawer.
let PAGE_REF = null;
async function footCheck(label) {
  const r = await PAGE_REF.evaluate(() => {
    const panel = document.querySelector('#reader-root .reader-panel');
    const foot = document.querySelector('#reader-root .kit-drawer-foot');
    const sc = document.querySelector('#reader-root .kit-drawer-scroll');
    if (!panel || !foot || !sc) return { missing: [!!panel, !!foot, !!sc] };
    const pb = panel.getBoundingClientRect(); const fb = foot.getBoundingClientRect();
    const x = fb.left + Math.min(40, fb.width / 2);
    const at = (y) => { const e = document.elementFromPoint(x, y); return e ? (foot.contains(e) ? 'foot' : (sc.contains(e) ? 'body' : (e.closest('.reader-panel') ? 'panel' : 'outside'))) : 'none'; };
    const justInside = [at(fb.top + 2), at(fb.bottom - 2)];
    sc.scrollTop = sc.scrollHeight;
    const kids = [...sc.querySelectorAll('.kit-drawer-body > *')].filter((e) => e.getBoundingClientRect().height > 0);
    const last = kids[kids.length - 1];
    const lb = last ? last.getBoundingClientRect() : null;
    const bg = getComputedStyle(foot).backgroundColor;
    const opaque = !/rgba\([^)]*,\s*0(\.\d+)?\)$/.test(bg) && bg !== 'transparent';
    sc.scrollTop = 0;
    return { gap: Math.abs(fb.bottom - pb.bottom), justInside, lastBottom: lb ? Math.round(lb.bottom) : null, footTop: Math.round(fb.top), opaque, bg };
  });
  // L4 (v4.11.2 fix round): the floating ✕ overlays the scroll area; at every
  // scroll position nothing interactive in the body is under it, and the
  // body's content box ends left of it.
  const x = await PAGE_REF.evaluate(() => {
    const sc = document.querySelector('#reader-root .kit-drawer-scroll');
    const close = document.querySelector('#reader-root .reader-close');
    if (!sc || !close) return { missing: [!!sc, !!close] };
    // Make it scroll whatever the world's content: a short scroll area (put back below).
    const was = sc.getAttribute('style');
    sc.style.flex = '0 0 180px'; sc.style.height = '180px';
    const cb = close.getBoundingClientRect();
    const contentRight = sc.getBoundingClientRect().left + sc.clientWidth - parseFloat(getComputedStyle(sc).paddingRight);
    const under = [];
    const max = Math.max(0, sc.scrollHeight - sc.clientHeight);
    for (let y = 0; y <= max + 1; y += Math.max(12, Math.floor(max / 30) || 12)) {
      sc.scrollTop = Math.min(y, max);
      for (const e of sc.querySelectorAll('a, button, input, select, textarea, summary, [tabindex], [role="button"]')) {
        const b = e.getBoundingClientRect();
        if (!b.width || !b.height) continue;
        if (b.right > cb.left && b.left < cb.right && b.bottom > cb.top && b.top < cb.bottom) under.push((e.className || e.tagName) + '@' + sc.scrollTop);
      }
      if (y >= max) break;
    }
    sc.scrollTop = 0;
    if (was === null) sc.removeAttribute('style'); else sc.setAttribute('style', was);
    return { closeLeft: Math.round(cb.left), contentRight: Math.round(contentRight), scrolls: max > 0, under: under.slice(0, 4) };
  });
  step('L4 (' + label + '): scrolled anywhere, nothing interactive is under the ✕ and the body ends left of it',
    !x.missing && x.scrolls && x.under.length === 0 && x.contentRight <= x.closeLeft, JSON.stringify(x));
  return step('A4 (' + label + '): the footer is flush at the drawer’s bottom (≤ 1 px), opaque, the points just inside its top and bottom edges are the footer (no body under or below it), and the last body element scrolls clear of it',
    !r.missing && r.gap <= 1 && r.justInside[0] === 'foot' && r.justInside[1] === 'foot' && r.opaque && (r.lastBottom === null || r.lastBottom <= r.footTop + 1), JSON.stringify(r));
}

if (!findBrowser()) {
  console.log('⊘ e2e-projects: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── the isolated world ─────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-projects-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
const NOW = new Date().toISOString();
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', NOW, '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
});
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains,
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential', computerName: 'Mac mini' }, null, 2), { mode: 0o600 });
// v4.12.0 (C-1): the second computer published its friendly name (the
// CONTRACT's exact bytes, §1.4) — read by GET /api/computers once package A
// is on the branch; until then the shim answers with the same name.
function writeComputerFile(name) {
  mkdirSync(path.join(ws.domains, '.curator', 'computers'), { recursive: true });
  writeFileSync(path.join(ws.domains, '.curator', 'computers', '7a1b2c.json'), JSON.stringify({ v: 1, name, nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: '2026-12-04T09:12:03.000Z' }, null, 2) + '\n');
}
writeComputerFile('MacBook Pro');
// AUDIT P7 (fix round): a SECOND computer saved this project — "studio-mini"
// (a synthetic machine id), Claude Code under its own name 2 days ago and
// Antigravity under "main" 1 day ago — so Pro's other-computer column and
// Simple's "Other computers" row are drawn and asserted.
{
  const second = (scope, harness, ago, headline) => {
    const at = new Date(Date.now() - ago).toISOString();
    const dir = path.join(ws.domains, 'early-computing', 'state', 'exhibit-site', scope, 'demo-studio-7a1b2c');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'current.md'), '# Working state — ' + scope + '\n\n> ' + headline + '\n\n_Machine: demo-studio-7a1b2c · Scope: ' + scope
      + ' · Saved: ' + at + ' · Harness: ' + harness + ' · Model: demo · Curator: 4.10.0_\n\n## Where things stand\n\n' + headline + '\n');
    appendFileSync(path.join(dir, 'journal.jsonl'), JSON.stringify({ at, scope, machine: 'demo-studio-7a1b2c', harness, model: 'demo', curator: '4.10.0', headline, bytes: 200, rejections: [] }) + '\n');
    // The sessions route groups by the files' own clock (CONTRACT A3: the
    // newest current.md mtime), so the file carries the save's time.
    utimesSync(path.join(dir, 'current.md'), new Date(at), new Date(at));
  };
  second('claude-code', 'Claude Code', 2 * 86400e3, 'Timeline colours checked on the studio display');
  second('main', 'Antigravity', 86400e3, 'Map of the gallery drafted');
  // v4.12.0 (C-5): one session older than 7 days, so Past sessions and its drawer are drawn.
  second('session-2026-11-10-hours', 'Claude Code', 20 * 86400e3, 'Opening-hours widget: timezones fixed');
}
// An Antigravity config with our entry, so the list has a second harness.
mkdirSync(path.join(ws.home, '.gemini/config'), { recursive: true });
writeFileSync(path.join(ws.home, '.gemini/config/mcp_config.json'), JSON.stringify({ mcpServers: { 'my-curator': { command: '/usr/bin/true' } } }, null, 2) + '\n');

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData,
  CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home });
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

let browser = null;
let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  PAGE_REF = page;
  const setTheme = async (theme) => {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    await page.evaluate((t) => { localStorage.setItem('curator-next-theme', t); document.documentElement.setAttribute('data-theme', t); }, theme);
  };
  await page.setViewport(1440, 1000, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await page.navigate(origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'memory'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    localStorage.setItem('curator-memory-last-project-v1', JSON.stringify({ 'early-computing': 'exhibit-site' }));
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  // R4 (audit item 8): count the listeners that REALLY reach the DOM. This
  // wrapper is installed before the app, so the wiring ledger captures it as
  // its own `orig`: every registration it lets through (a new slot's
  // trampoline, or a pass-through) is counted here per element; a slot the
  // ledger re-uses is never counted again.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const reg = new WeakMap(); window.__realListeners = (el) => reg.get(el) || 0;
    const o = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (t, f, x) { if (this && this.nodeType === 1) reg.set(this, (reg.get(this) || 0) + 1); return o.call(this, t, f, x); };
  })();` });
  // Whatever stands above the project's tabs must be there before them: a notice, a line or a longer sentence that lands
  // later moves them under a press ("timed out waiting for tab now": the press met empty page; "This computer: …" came
  // 29 px late on every load). Every load is watched, frame by frame, for its first 4 s; what moved them is named, and
  // judged at the end. One thing is let through: the one sentence about the project finding its words, and with them its
  // second line, in the first second. A narrower page (the Setup panel beside it) is another layout, not a late line.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { let last = null; const t0 = performance.now();
    const say = () => { const p = document.querySelector('#view-root .prj-page'); const t = p && p.querySelector('[role="tablist"]'); const m = document.getElementById('main'); if (!t || !m) return null;
      const h = (e) => Math.round(e.getBoundingClientRect().height); const head = p.querySelector('.kit-op') || p;
      return { y: Math.round(t.getBoundingClientRect().top - m.getBoundingClientRect().top + m.scrollTop), seen: Math.round(t.getBoundingClientRect().top) + ' seen, scrolled ' + Math.round(m.scrollTop) + ' of ' + m.scrollHeight + ', main at ' + Math.round(m.getBoundingClientRect().top) + ', root at ' + Math.round(document.getElementById('view-root').getBoundingClientRect().top) + ', inner ' + getComputedStyle(p.parentElement).paddingTop, w: m.clientWidth - parseFloat(getComputedStyle(m).paddingRight || 0), title: (p.querySelector('h1') || {}).textContent, above: [...m.children].filter((e) => e.id !== 'view-root').map((e) => e.id + ' ' + h(e)).concat([...head.children].slice(0, 4).map((e) => e.className + ' ' + h(e) + ' ' + (e.className === 'kit-op-tabs' ? '' : e.textContent.replace(/\\s+/g, ' ').slice(0, 130)))) }; };
    const f = () => { const n = say(); if (n && last && n.w === last.w && n.title === last.title && Math.abs(n.y - last.y) > 1) { const l = JSON.parse(sessionStorage.getItem('e2e-moved') || '[]'); l.push({ ms: Math.round(performance.now() - t0), from: last, to: n }); sessionStorage.setItem('e2e-moved', JSON.stringify(l)); }
      last = n; if (performance.now() - t0 < 4000) requestAnimationFrame(f); }; requestAnimationFrame(f); })();` });
  // v4.12.0: the CONTRACT's shapes for the routes package A adds (only on a 404).
  {
    const computers = JSON.parse(readFileSync(path.join(REPO, 'scripts/fixtures/presence-v412/computers.json'), 'utf8'));
    computers.others = [{ key: 'install:7a1b2c', name: 'MacBook Pro', nameSource: 'user', platform: 'darwin', installIds: ['7a1b2c'], machineIds: ['demo-studio-7a1b2c'],
      named: true, lastBackupAt: new Date(Date.now() - 20 * 60000).toISOString(), lastBackupKnown: true }];
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: shimSource({ computers,
      setupUse: { antigravity: { inUse: false, why: null, inUseNow: false, lastUsedAt: new Date(Date.now() - 66 * 86400e3).toISOString(), lastSavedAt: null } } }) });
  }
  await page.navigate(origin);
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!window.__curatorBooted)); i++) await delay(100);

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
    // Toasts and the app-wide provider-news banner are transient and are not the page.
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner').forEach((t) => { t.style.display = 'none'; }));
    await page.evaluate(() => document.querySelectorAll('.cur-toast, [data-toast]').forEach((t) => { t.style.display = 'none'; }));
    // A page shot starts at the top of the page (a drawer shot keeps the page as it is behind it).
    if (!/^drawer-|agents-setup-/.test(name)) await page.evaluate(() => { const m = document.getElementById('main'); if (m && !document.querySelector('#reader-root .reader-panel')) m.scrollTop = 0; });
    if (/-375$/.test(name)) await page.evaluate(() => { const t = document.querySelector('.kit-op-tabs, .kit-tabs'); if (t && !document.querySelector('#reader-root .reader-panel')) t.scrollIntoView({ block: 'start' }); });
    await delay(150);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const key = async (k, code, keyCode, modifiers = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: keyCode, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode, modifiers });
  };
  const esc = () => key('Escape', 'Escape', 27);
  // A REAL pointer press at the element's centre: the hit test must land on
  // it (or inside it) — a covered or missing control is a failure, never a
  // synthetic click.
  const pointOf = (sel, at) => page.evaluate((x, where) => {
    const el = document.querySelector(x); if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const target = where ? el.querySelector(where) || el : el;
    const r = target.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    // A press AT a part of a row (its chevron) is received by the row's open
    // control, which covers the row (row.css ::after): that is the hit.
    const rowOpen = !!where && !!hit && hit.matches && hit.matches('[data-kit-row-open]') && el.contains(hit);
    return { x: cx, y: cy, ok: !!hit && (hit === el || el.contains(hit)) && (!where || rowOpen), hit: hit ? hit.tagName + (hit.id ? '#' + hit.id : '') + '.' + String(hit.className && hit.className.baseVal !== undefined ? hit.className.baseVal : hit.className).split(' ')[0] : null };
  }, sel, at || null);
  const pressAt = async (sel, at) => {
    const h = await pointOf(sel, at);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel + (at ? ' › ' + at : '') + (h ? ' — the hit test found ' + h.hit : ''));
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
  };
  const exists = (sel) => page.evaluate((x) => !!document.querySelector(x), sel);
  const active = () => page.evaluate(() => { const a = document.activeElement; return a ? { id: a.id || '', body: a === document.body, tab: a.getAttribute && a.getAttribute('data-kit-tab'),
    act: a.getAttribute && (a.getAttribute('data-setup-act') || a.getAttribute('data-prj-act')), inReader: !!(document.getElementById('reader-root') && document.getElementById('reader-root').contains(a)) } : null; });
  // A reload that has HAPPENED: location.reload() returns while the old page still stands, so a wait for "the tabs are
  // there" was met by the old page and the next press was lost with it (2026-12-15: "timed out waiting for tab now").
  const reload = async () => {
    await page.evaluate(() => { window.__oldPage = true; location.reload(); });
    await until('the new page', () => window.__oldPage !== true && !!window.__curatorBooted, null, 30000);
  };
  const setPro = async (on) => {
    await page.evaluate(async (v) => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v ? 'pro' : 'simple' }) }); }, on);
    await reload();
    await until('the page after a mode change', (want) => document.documentElement.getAttribute('data-pro') === want && !!document.querySelector('.prj-page [role="tablist"]'), on ? 'on' : 'off', 30000);
    await delay(600);
  };
  const tab = async (id) => {
    // A person presses a tab that stands still. (That nothing but the sentence moves it is judged at the end.)
    const yOf = () => page.evaluate((x) => { const e = document.querySelector(x); return e ? Math.round(e.getBoundingClientRect().top) : null; }, '#prj-tab-' + id);
    for (let i = 0, was = null; i < 20; i++) { const y = await yOf(); if (y !== null && y === was) break; was = y; await delay(120); }
    await pressAt('#prj-tab-' + id);
    await until('tab ' + id, (t) => !!document.querySelector('[data-prj-panel="' + t + '"]'), id).catch(async (e) => {
      // What stands there instead: a lost press is an app fault until this says otherwise.
      throw new Error(e.message + ' — ' + JSON.stringify(await page.evaluate(() => ({ view: localStorage.getItem('curator-next-view'), panels: [...document.querySelectorAll('[data-prj-panel]')].map((x) => x.getAttribute('data-prj-panel')),
        tabs: [...document.querySelectorAll('.prj-page [role="tab"]')].map((x) => x.id + ':' + x.getAttribute('aria-selected') + ':' + getComputedStyle(x).pointerEvents), moved: JSON.parse(sessionStorage.getItem('e2e-moved') || '[]').slice(-3), reader: !!document.querySelector('#reader-root .reader-panel'), dock: (document.getElementById('setup-dock') || {}).hidden,
        focus: (document.activeElement || {}).id, main: ((document.getElementById('main') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 300) }))));
    });
    await delay(400);
  };
  const drawerOpen = () => page.evaluate(() => {
    const p = document.querySelector('#reader-root .reader-panel'); if (!p) return null;
    return { role: p.getAttribute('role'), label: p.getAttribute('aria-label'), drawer: p.classList.contains('kit-drawer-panel'),
      title: ((p.querySelector('#kit-drawer-title') || {}).textContent || '').trim() };
  });
  const closedReader = () => until('the reader to close', () => !document.querySelector('#reader-root .reader-panel'), null, 6000).catch(() => null);
  // An agent's save, written to disk the way the store writes it, and the
  // view's WAKE (focus) — the poll's own refresh path, run now.
  const STATE = path.join(ws.domains, 'early-computing', 'state', 'exhibit-site');
  const agentSave = (scope, headline, harness = 'Claude Code') => {
    const dir = path.join(STATE, scope, 'demo-mac-4d3e2f');
    mkdirSync(dir, { recursive: true });
    const at = new Date().toISOString();
    writeFileSync(path.join(dir, 'current.md'), '# Working state — ' + scope + '\n\n> ' + headline + '\n\n_Machine: demo-mac-4d3e2f · Scope: ' + scope
      + ' · Saved: ' + at + ' · Harness: ' + harness + ' · Model: claude-opus-5-5 · Curator: 4.3.0_\n\n## Where things stand\n\n' + headline + '. The next step is in the list below.\n\n## Next steps\n\n- Check it on the second computer\n');
    appendFileSync(path.join(dir, 'journal.jsonl'), JSON.stringify({ at, scope, machine: 'demo-mac-4d3e2f', harness, model: 'claude-opus-5-5', curator: '4.3.0', headline, bytes: 300, rejections: [] }) + '\n');
  };
  const wake = () => page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const noSideways = () => page.evaluate(() => {
    const m = document.querySelector('main.main') || document.scrollingElement;
    return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
  });
  /** The five bands, in DOM order (the record and needs may be absent). */
  const bands = () => page.evaluate(() => {
    const page0 = document.querySelector('.prj-page'); const all = [...page0.querySelectorAll('*')];
    const at = (s) => { const el = page0.querySelector(s); return el ? all.indexOf(el) : -1; };
    return { title: at('.kit-op-title'), glance: at('.kit-band-glance'), needs: at('.kit-band-needs'), tabs: at('[data-kit-tabs="prj"]'),
      record: at('.kit-band-record'), quiet: at('.kit-band-quiet') };
  });
  const bandsInOrder = (b) => [b.title, b.glance, b.needs, b.tabs, b.record, b.quiet].filter((x) => x >= 0).every((x, i, a) => i === 0 || x > a[i - 1])
    && b.title >= 0 && b.glance >= 0 && b.tabs >= 0 && b.quiet >= 0;
  /** The one-primary rule, read on screen. */
  // F7 (audit 2026-12-01): ONE primary per VIEW — counted over the sidebar
  // AND the main column (the sidebar's "+ New project" was a second one).
  const primaries = () => page.evaluate(() => {
    const ps = [...document.querySelectorAll('#sidebar .btn-primary, #view-root .btn-primary')].filter((b) => b.offsetParent !== null);
    const band = document.querySelector('.prj-page .kit-band-needs');
    const c = document.getElementById('prj-connect');
    return { n: ps.length, inBand: ps.length === 1 && !!band && band.contains(ps[0]), needs: !!band,
      connectPrimary: !!c && c.classList.contains('btn-primary'), connectText: c ? c.textContent.trim() : '' };
  });
  /** F2: the relay's newest end is IN VIEW inside its cell (the latest node's box). */
  const relayInView = () => page.evaluate(() => {
    const fig = document.querySelector('.kit-band-glance [data-viz="relay"]');
    const cell = document.querySelector('.kit-band-glance .kit-band-visual');
    const latest = fig && fig.querySelector('circle.kit-relay-save.is-latest');
    if (!fig || !cell || !latest) return { ok: false, why: 'no relay or no latest node' };
    const f = fig.getBoundingClientRect(); const c = cell.getBoundingClientRect(); const l = latest.getBoundingClientRect();
    const left = Math.max(f.left, c.left); const right = Math.min(f.right, c.right);
    const names = [...document.querySelectorAll('.kit-band-aside-name > span')].map((x) => ({ t: x.textContent, cut: x.scrollWidth > x.clientWidth + 1 }));
    return { ok: l.left >= left - 0.5 && l.right <= right + 0.5, latest: [Math.round(l.left), Math.round(l.right)], cell: [Math.round(left), Math.round(right)],
      namesWhole: names.every((n) => !n.cut && !/…$/.test(n.t)), names };
  });
  /** Tab presses inside an open drawer: focus never leaves the panel. */
  const tabStaysInside = async (n, shift) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      await key('Tab', 'Tab', 9, shift ? 8 : 0);
      await delay(40);
      out.push(await page.evaluate(() => { const p = document.querySelector('#reader-root .reader-panel'); const a = document.activeElement; return !!p && !!a && a !== document.body && p.contains(a); }));
    }
    return out.every(Boolean);
  };

  /**
   * v4.17.0 (owner A8): ONE press on a door (real pointer) opens Setup docked
   * beside the page; its × closes it and focus comes back to the door.
   */
  const setupDoorRound = async (sel, label) => {
    await pressAt(sel);
    const opened = await until(label + ' opens Setup', () => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden && d.textContent.trim().length > 20 && !!document.querySelector('.prj-page'); }, null, 8000).then(() => true, () => false);
    step(label + ': a real press opens Setup docked beside the page (the page stays)', opened);
    if (!opened) return;
    await pressAt('#setup-dock [data-su-act="dismiss"][data-su-close]');
    const back = await until('Setup closed', () => { const d = document.getElementById('setup-dock'); return !d || d.hidden; }, null, 6000).then(() => true, () => false);
    const a = await active();
    step(label + ': closing Setup hands focus back to the door', back && a.id === String(sel).replace(/^#/, ''), JSON.stringify(a));
  };

  await until('Projects › exhibit-site', () => !!document.querySelector('.prj-page [role="tablist"]') && !!document.querySelector('.kit-op-status'), null, 40000);
  await until('the setup check', () => !!document.querySelector('.kit-ho-pick .kit-mk') && !document.querySelector('.kit-ho-pick .kit-mk-working'), null, 30000);
  await delay(800);

  // ═══ ROUND 3 (P7-1 … P7-15, owner 2026-12-02): the tabbed page, driven ═══
  // RETIRED BY NAME (round 3): every step of release 6.1's sections 1–7 that
  // pinned the five bands, the page-level glance (the relay + "Who resumes
  // from it", the readiness grid, the starting-kit stack bar), the page-level
  // needs band, the Record band, the Rows/Table switch and the v4.9.0
  // checklist card in the harness drawer. Their guarantees that survive —
  // one primary per view, never-hide in both modes, the drawer's focus and
  // trap, no sideways scroll at 375, real pointer presses — are re-pinned
  // below on the round-3 page.
  const r3primaries = () => page.evaluate(() => {
    const ps = [...document.querySelectorAll('#sidebar .btn-primary, #view-root .btn-primary')].filter((b) => b.offsetParent !== null);
    const c = document.getElementById('prj-setup');
    const home = document.querySelector('.prj-page .kit-home-needs');
    return { n: ps.length, ids: ps.map((b) => b.id || b.textContent.trim()), inHome: ps.length >= 1 && !!home && home.contains(ps[0]), home: !!home,
      connectPrimary: !!c && c.classList.contains('btn-primary'), noConnect: !document.getElementById('prj-connect') && !document.getElementById('prj-more') };
  });

  // ── R1. Simple, 1440, dark: Next session ─────────────────────────────────
  step('opens in Simple (Pro off)', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off'));
  step('the tabs are Handoffs · Agent harnesses · What they read (v4.13.0 N-9; P7-2)', await page.evaluate(() =>
    [...document.querySelectorAll('[data-kit-tabs="prj"] .kit-tab-label')].map((x) => x.textContent).join(' · ') === 'Handoffs · Agent harnesses · What they read'));
  step('no page-level glance band and no page-level needs band (P7-5)', await page.evaluate(() => !document.querySelector('.kit-band-glance, .kit-band-needs, .kit-band-record')));
  const order = await page.evaluate(() => { const all = [...document.querySelectorAll('.prj-page *')]; const at = (s) => all.indexOf(document.querySelector(s));
    return [at('.kit-op-title'), at('[data-kit-tabs="prj"]'), at('.prj-panel'), at('.kit-band-quiet')]; });
  step('header → tabs → the tab’s content → quiet line', order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), JSON.stringify(order));
  const p1 = await r3primaries();
  // v4.17.0 (owner A8, storyboard s01): the header's ONE action is "Setup for this project"; a need's fix is a secondary door.
  step('at most ONE primary on the view; "Setup for this project" is secondary; no Connect, no ··· menu', p1.n <= 1 && !p1.connectPrimary && p1.noConnect && await exists('#prj-setup[data-setup-door]'), JSON.stringify(p1));
  step(p1.home ? 'something needs you: no fix is the primary (each is "Fix in Setup" or a run that stays)' : 'nothing needs you: the primary is Copy “continue” prompt',
    p1.home ? !p1.inHome : p1.ids[0] === 'prj-copy-continue', JSON.stringify(p1));
  step('the latest note is a compact card that opens its drawer (P7-1)', await exists('.kit-ho-note[data-kit-row-open="note:latest"]'));
  step('who can continue from it on this Mac: one pick per agent harness, each with its state word', await page.evaluate(() =>
    document.querySelectorAll('.kit-ho-pick').length >= 1 && [...document.querySelectorAll('.kit-ho-pick')].every((p) => (p.querySelector('.kit-mk-word') || {}).textContent)));
  // v4.17.0 review M7 + M3: Setup docked at 1440 — the latest-handoff card
  // stacks by its OWN width (never 98 px wide, one word a line), and Pro docks
  // beside the page exactly like Simple (one dock width, one threshold).
  {
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'agents-brain' } })));
    await until('Setup docked', () => document.body.classList.contains('setup-docked') && !document.getElementById('setup-dock').hidden, null, 10000).catch(() => null);
    await delay(500);
    const dk = await page.evaluate(() => {
      const note = document.querySelector('.kit-ho-note');
      const main = document.querySelector('.main');
      const pad = (m) => parseFloat(getComputedStyle(m).paddingRight) || 0;
      const simplePad = pad(main);
      const was = document.documentElement.getAttribute('data-pro');
      document.documentElement.setAttribute('data-pro', 'on');
      const proPad = pad(main);
      const dockW = document.getElementById('setup-dock').getBoundingClientRect().width;
      if (was === null) document.documentElement.removeAttribute('data-pro'); else document.documentElement.setAttribute('data-pro', was);
      return { noteW: note ? Math.round(note.getBoundingClientRect().width) : null, simplePad, proPad, dockW: Math.round(dockW) };
    });
    step('M7 ★ docked at 1440: the latest-handoff card keeps a readable width (it stacks by its own width)', dk.noteW !== null && dk.noteW >= 280, JSON.stringify(dk));
    step('M3 ★ docked at 1440: Pro reserves the dock\'s width exactly as Simple does (420 px), so nothing sits under the panel', dk.simplePad === 420 && dk.proPad === 420, JSON.stringify(dk));
    await pressAt('#setup-dock [data-su-close]').catch(() => {});
    await delay(300);
  }
  step('an Every save row (no Record band) opens the Every save drawer (v4.13.0; was History, P7-6)', await exists('[data-kit-row-open="history"]'));
  step('the sidebar rows are TWO lines (no headline line) with a mark (P7-11)', await page.evaluate(() => {
    const r = document.querySelector('#sidebar .mem-row.active'); return !!r && !r.querySelector('.cur-sb-event') && !document.getElementById('mem-refresh'); }));
  step('no sideways scroll at 1440', await noSideways());
  await shot('r3-next-session-1440');
  // Audit M3 (fix round B): a settled page runs NO animation — the hidden
  // "Checking…" place once spun forever and cost every rail press a frame.
  await delay(1500);
  // v4.19.1: none at all, the "in use now" ● included — a state stands still.
  const anims = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running')
    .map((a) => (a.effect && a.effect.target && (a.effect.target.getAttribute('class') || a.effect.target.tagName)) || '?'));
  step('a settled page runs no animation (the hidden Checking… place never spins)', anims.length === 0, JSON.stringify(anims));

  // ── R2. the note drawer ──
  await pressAt('.kit-ho-note');
  await until('the handoff drawer', () => /latest handoff/i.test((document.querySelector('#reader-root .kit-drawer-kicker') || {}).textContent || ''), null, 8000);
  const nd = await drawerOpen();
  step('the note drawer opens (role=dialog), titled by the note’s headline', !!nd && nd.role === 'dialog' && nd.title.length > 3, JSON.stringify(nd));
  {
    const parts = await page.evaluate(() => {
      const f = document.querySelector('#reader-root .kit-drawer-foot');
      return { foot: !!f, del: !!(f && f.querySelector('.kit-drawer-foot-start [data-ws-delete]')), copy: !!(f && f.querySelector('.kit-drawer-foot-end .btn-primary[data-prj-act="copy-continue"]')),
        grp: document.querySelectorAll('#reader-root .kit-drawer-grp').length, card: document.querySelectorAll('#reader-root .kit-drawer-card').length }; });
    step('…with its parts, Delete (left, asks first) and Copy “continue” prompt (right, its one primary)', parts.foot && parts.del && parts.copy && parts.card >= 1, JSON.stringify(parts));
  }
  await footCheck('the note drawer');
  await shot('drawer-r3-note');
  // Fix round B (audit Tests): main's thresholds restored — 25 Tabs and 10 Shift+Tabs.
  step('Tab, pressed 25 times, never leaves the drawer', await tabStaysInside(25, false));
  step('…nor does Shift+Tab, pressed 10 times', await tabStaysInside(10, true));
  await esc(); await closedReader();
  const backNote = await active();
  step('Esc closes it and focus returns to the card (never body)', !!backNote && !backNote.body && /mem-ws-active|prj-note-open/.test(backNote.id), JSON.stringify(backNote));

  // ── R3. P7-12: Copy feedback within 100 ms (a real pointer press) ──
  {
    await page.evaluate(() => { window.__copyT = null; const b = document.getElementById('prj-copy-continue'); const t0 = { v: 0 };
      b.addEventListener('pointerdown', () => { t0.v = performance.now(); }, { capture: true });
      new MutationObserver(() => { if (b.hasAttribute('data-prj-flash') && window.__copyT === null) window.__copyT = performance.now() - t0.v; }).observe(b, { attributes: true }); });
    await pressAt('#prj-copy-continue');
    await delay(300);
    const ms = await page.evaluate(() => window.__copyT);
    step('P7-12: Copy “continue” prompt says “Copied ✓” within 100 ms of the press (before the clipboard answers)', typeof ms === 'number' && ms <= 100, String(ms));
  }

  // ── R4. P7-12: a refresh PATCHES — no blink, no layout shift, focus kept ──
  // Audit item 8: NOT vacuous. Three real saves land between paints, each
  // with a new headline, and each wake must DRAW that headline (the patch
  // happened) before the checks run.
  {
    await page.evaluate(() => { const b = document.getElementById('prj-copy-continue'); b.focus(); window.__keep = document.querySelector('.kit-ho-note');
      window.__before = new Map([...document.querySelectorAll('.prj-page *')].map((el) => [el, window.__realListeners(el)]));
      window.__cls = 0; window.__clsSrc = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) { window.__cls += e.value; for (const s of e.sources || []) { const n = s.node; window.__clsSrc.push(((n && n.id) || (n && n.className && String(n.className).slice(0, 40)) || (n && n.nodeName) || '?') + ' ' + Math.round(s.previousRect.y) + '→' + Math.round(s.currentRect.y) + ' h' + Math.round(s.previousRect.height) + '→' + Math.round(s.currentRect.height)); } } }).observe({ type: 'layout-shift', buffered: false }); } catch { window.__cls = -1; }
      // What GREW above the note when it shifts: every element added or resized in the page, with its height.
      window.__grew = []; const pg = document.querySelector('.prj-page');
      try { new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { const h = Math.round(n.getBoundingClientRect().height); if (h) window.__grew.push('+' + String(n.className || n.nodeName).slice(0, 40) + ' h' + h + ' in ' + String((m.target && m.target.className) || '').slice(0, 30) + ' “' + (n.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90) + '” at ' + Math.round(performance.now())); } })
        .observe(pg, { childList: true, subtree: true }); } catch {} });
    const heads = ['Lighting plan sent to the gallery', 'Lighting plan checked by the curator', 'Lighting plan signed by the gallery'];
    let drawn = 0;
    for (const h of heads) {
      agentSave('claude-code', h);
      // The poll's own path, woken until it lands (a wake while a refresh
      // is in flight is dropped by design, as a poll tick would be).
      let ok = false;
      for (let w = 0; w < 12 && !ok; w++) {
        await wake();
        ok = await until('the patch drawing “' + h + '”', (x) => (document.querySelector('.prj-page') || {}).textContent && document.querySelector('.kit-ho-note') && document.querySelector('.kit-ho-note').textContent.includes(x), h, 1500).catch(() => false);
      }
      if (ok) drawn++;
      else console.log('R4 debug:', JSON.stringify(await page.evaluate(() => ({ hidden: document.hidden, note: ((document.querySelector('.kit-ho-note') || {}).textContent || '').slice(0, 200),
        inPage: /Lighting plan/.test((document.querySelector('.prj-page') || {}).textContent || '') }))));
      await delay(300);
    }
    const kept = await page.evaluate(() => {
      let grew = 0; let kept = 0;
      for (const [el, n] of window.__before) { if (!el.isConnected) continue; kept++; if (window.__realListeners(el) > n) grew++; }
      return { same: window.__keep === document.querySelector('.kit-ho-note'), focus: (document.activeElement || {}).id, cls: window.__cls, src: (window.__clsSrc || []).slice(0, 8), grewAbove: window.__cls > 0 ? (window.__grew || []).slice(0, 12) : [], grew, kept };
    });
    step('R4: three saves between paints are each DRAWN (the patch really changed the page)', drawn === 3, 'drawn ' + drawn + ' of 3');
    step('P7-12 / S4: …and the note card is the same node through all three (no innerHTML repaint)', drawn === 3 && kept.same, JSON.stringify(kept));
    step('…and focus stays where it was', drawn === 3 && kept.focus === 'prj-copy-continue', JSON.stringify(kept));
    step('…and nothing shifts (cumulative layout shift < 0.02)', drawn === 3 && kept.cls >= 0 && kept.cls < 0.02, String(kept.cls) + ' ' + JSON.stringify(kept.src) + ' added: ' + JSON.stringify(kept.grewAbove));
    step('…and exactly one listener per element and handler: no kept node gains a real listener across three patches (the wiring ledger)', drawn === 3 && kept.kept > 20 && kept.grew === 0, JSON.stringify(kept));
    const once = await page.evaluate(() => { let n = 0;
      const orig = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = (t) => { n++; return orig(t).catch(() => {}); };
      window.__nCopy = () => n; return true; });
    await pressAt('#prj-copy-continue'); await delay(300);
    step('…and a press after the patches runs ONCE', once && (await page.evaluate(() => window.__nCopy())) === 1, String(await page.evaluate(() => window.__nCopy())));
  }

  // ── R5. Agent harnesses: the steps table, the instructions line, the harness drawer ──
  // v4.12.0 (a1/a2, C-14): Simple's tab is ONE grid and its link; the steps
  // table and the instructions line are Pro's — so R5 runs with Pro on (the
  // grid itself is checked in the v4.12.0 section below).
  await setPro(true);
  await tab('agents');
  step('Agent harnesses: the steps table — the columns are the legend (P7-7)', await page.evaluate(() =>
    !!document.querySelector('table[data-part="steps-table"]') && /Connected/.test(document.querySelector('table[data-part="steps-table"] thead').textContent)
      && /Last read or save/.test(document.querySelector('table[data-part="steps-table"] thead').textContent)));
  step('Check again is on this tab (P7-11)', await exists('#prj-check-again'));
  step('the needs-you rows are not repeated here; the count stays on the tab (P7-3)', await page.evaluate(() => !document.querySelector('.kit-home-needs')));
  // v4.17.0 (owner A8): RETIRED BY NAME 'file chips + Copy the instructions + ›' — copying is Setup's (A6).
  // v4.21.0 (design B): RETIRED BY NAME the file chips; the files are rows of "Instructions and skills", each with ONE door.
  step('this project’s instructions: rows in Instructions and skills (no Copy the instructions on the page)', await page.evaluate(() =>
    !!document.querySelector('#prj-agents-reads') && !document.querySelector('#prj-copy-instructions')));
  step('Pro draws the table INSTEAD of the grid, with ONE Check again (SIMPLIFY #4)', await page.evaluate(() =>
    !document.querySelector('.prj-grid [data-harness]') && document.querySelectorAll('[data-prj-panel="agents"] [data-setup-act="check"]').length === 1));
  const p5 = await r3primaries();
  step('at most one primary on this view', p5.n <= 1, JSON.stringify(p5));
  await shot('r3-agent-harnesses-1440');
  // v4.18.0 P10 (owner: never the same information twice): the table's rows hold
  // every fact of the harness reader and their own Fix in Setup, so they open
  // nothing and draw no ›. RETIRED BY NAME 'a harness row opens its drawer' FROM THE
  // TABLE — the reader is opened from "Who can continue" on the Handoffs tab.
  step('P10: the harness table\'s rows open nothing and draw no ›', await page.evaluate(() => {
    const t = document.querySelector('table[data-part="steps-table"]');
    return !!t && !t.querySelector('.kit-st-open, tbody [data-kit-row-open]') && [...t.querySelectorAll('tbody .kit-st-chev-c')].every((c) => !c.textContent.trim() && !c.querySelector('svg'));
  }));
  await tab('now');
  const firstOpen = await page.evaluate(() => { const b = document.querySelector('.kit-ho-pick-open[data-kit-row-open^="harness:"]'); return b ? b.id : null; });
  step('…the harness reader opens from a "Who can continue" pick instead', !!firstOpen, String(firstOpen));
  await pressAt('#' + firstOpen);
  await until('the harness drawer', () => /agent harness/i.test((document.querySelector('#reader-root .kit-drawer-kicker') || {}).textContent || ''), null, 8000);
  step('a harness row opens its drawer: kicker, title, marker + one line (P7-13)', await page.evaluate(() => !!document.querySelector('#reader-root .kit-drawer-head .kit-mk')
    && !!document.querySelector('#reader-root .kit-drawer-state .kit-drawer-line')));
  await footCheck('the harness drawer');
  step('…what is already done, or the to-do rail', await page.evaluate(() =>
    // v4.19.0 (12b, 12c): nothing missing → "Already done"; a part missing → the to-do rail.
    (/Already done/i.test((document.querySelector('#reader-root .kit-drawer-grp-h') || {}).textContent || '') || !!document.querySelector('#reader-root [data-viz="steps"]'))));
  step('…one action per line', await page.evaluate(() => [...document.querySelectorAll('#reader-root .kit-drawer-row')].every((r) => r.querySelectorAll(':scope > .kit-drawer-row-act button').length <= 1)));
  await shot('drawer-r3-harness');
  await esc(); await closedReader();
  const backH = await active();
  step('Esc returns focus to the row it opened from', !!backH && backH.id === firstOpen, JSON.stringify(backH));
  await tab('agents');
  // v4.21.0 (design B): a file row whose state Setup can fix is that fix's door; only a file with nothing to fix opens
  // the instructions drawer. When every file here has a fix, there is no drawer row, and that is checked, not skipped.
  const hasDrawerRow = await exists('#prj-agents-instructions');
  if (!hasDrawerRow) {
    step('every instruction file here has its fix as its door (the action chip), so none opens the drawer', await page.evaluate(() => {
      const list = document.getElementById('prj-agents-reads'); if (!list) return false;
      const chips = list.querySelectorAll('.kit-mk-need-act'); return chips.length >= 1; }));
  }
  if (hasDrawerRow) {
  await pressAt('#prj-agents-instructions');
  await until('the instructions drawer', () => /instructions/i.test((document.querySelector('#reader-root .kit-drawer-kicker') || {}).textContent || ''), null, 8000);
  step('the instructions drawer: one group per file, read by which agent harness, from the project’s git', await page.evaluate(() =>
    /Read by/i.test((document.querySelector('#reader-root .kit-drawer-grp-h') || {}).textContent || '')));
  // v4.11.1 K (gate #15): a rail, when there is one, sits above the first file card; the footer is
  // PINNED — scrolled to the top of a long body, its bottom edge is still inside the panel.
  // v4.11.2 (A4): RETIRED BY NAME the "…getComputedStyle(foot).position === 'sticky'" half of
  // this step; the footer is now outside the scroll area, measured by footCheck.
  step('K: the update rail (if any) comes before the per-file cards', await page.evaluate(() => {
    const rail = document.querySelector('#reader-root [data-rail-kind]'); const grp = document.querySelector('#reader-root .kit-drawer-grp');
    return !rail || !grp || !!(rail.compareDocumentPosition(grp) & Node.DOCUMENT_POSITION_FOLLOWING);
  }));
  await footCheck('the instructions drawer');
  await shot('drawer-r3-instructions');
  await esc(); await closedReader();
  }
  await setPro(false);

  // ── R5b. v4.11 harness setup (owner D1 · D2 · D10, mockups m1/m4/m5): the
  //    "Runs in …" line, Connect an agent harness's "Which do you use?" with
  //    search, and the cross-link to Your brain › Connect a chat app. ──
  {
    // v4.12.0: "Runs in …" is a line of the steps table, which is Pro's (a2).
    await setPro(true);
    await tab('agents');
    step('v4.11: each harness row on the steps table says where it runs, in a plain line ("Runs in …", never pills)', await page.evaluate(() => {
      const t = document.querySelector('table[data-part="steps-table"]'); return !!t && /Runs in /.test(t.textContent) && !t.querySelector('.kit-tag'); }));
    await tab('now');
    // v4.17.0 (owner A8): RETIRED BY NAME the Connect drawer steps ("opens at once as a drawer", the
    // search, "agy", "Claude app", the pick step's primary, "Esc returns focus to Connect") — connecting
    // is Setup's; the page's door opens Setup docked beside it (real pointer press), and closing Setup
    // hands focus back to the door (contract §3.8).
    await setupDoorRound('#prj-setup', 'the header’s “Setup for this project”');
    await setPro(false);
  }

  // ── R6. What they read (v4.13.0: the mounted tab, views/projects/read-wire.js) ──
  // RETIRED BY NAME (v4.13.0, N-14): 'What they read: ONE bar with its parts in words, and
  // four rows, one action each (P7-9)', 'the bar never says the total is "of the reading
  // budget"', 'no budget select on the tab', 'the Reading budget drawer holds the select…'
  // — the Reading budget row is gone; e2e-what-they-read.mjs drives the new tab and its
  // drawers. Re-pinned here: the tab is the mounted one, three rows, the picture to scale.
  await tab('kit');
  await until('What they read, mounted', () => document.querySelectorAll('[data-prj-panel="kit"] #rd-slot > #rd-host .rd-row').length === 3, null, 20000).catch(() => null);
  step('What they read: the mounted tab — the picture and three rows (Brief · Foundations · Your brain and Team’s brain)', await page.evaluate(() =>
    !!document.querySelector('#rd-host .rd-picture') && [...document.querySelectorAll('#rd-host .rd-row .kit-row-title')].map((t) => t.textContent.trim()).join('|') === 'Brief|Foundations|Your brain and Team’s brain'));
  await shot('r3-what-they-read-1440');

  // ── R7. the Every save drawer (v4.13.0; RETIRED BY NAME 'the History drawer:
  // the relay on straight lanes and this work-stream's journal' — the relay is
  // the tab's own picture now, N-10) ──
  await tab('now');
  await pressAt('[data-kit-row-open="history"]');
  await until('the Every save drawer', () => /Every save/.test((document.querySelector('#reader-root .kit-drawer') || {}).textContent || ''), null, 8000);
  step('the Every save drawer lists the saves (or says it is reading them), no relay inside', await page.evaluate(() =>
    (!!document.querySelector('#reader-root [data-kit-table="prj-every"]') || /Reading the saves|No save in this range/.test(document.querySelector('#reader-root').textContent))
      && !document.querySelector('#reader-root [data-viz="relay"]')));
  await footCheck('the Every save drawer');
  await esc(); await closedReader();

  // ── R7b. focus return: History, budget, instructions, a needs-you › (audit m2) ──
  // v4.12.0: the instructions line is Pro's (a1), so this loop runs with Pro on.
  await setPro(true);
  // v4.13.0: the Reading budget row is gone (its drawer's focus return is e2e-what-they-read's).
  for (const [sel, label] of [['[data-kit-row-open="history"]', 'Every save'], ['#prj-agents-instructions', 'instructions']]) {
    if (sel === '#prj-agents-instructions') await tab('agents'); else await tab('now');
    const id = await page.evaluate((x) => { const el = document.querySelector(x); return el ? el.id : null; }, sel);
    await pressAt(sel);
    await until(label + ' drawer', () => !!document.querySelector('#reader-root .kit-drawer'), null, 8000);
    await esc(); await closedReader();
    const back = await active();
    step('focus returns to the ' + label + ' control after its drawer (never body)', !!back && !back.body && !!id && back.id === id, JSON.stringify([id, back]));
  }
  await tab('now');
  if (await exists('.kit-home-need-open')) {
    const id = await page.evaluate(() => document.querySelector('.kit-home-need-open').id);
    await pressAt('.kit-home-need-open');
    await until('a needs-you drawer', () => !!document.querySelector('#reader-root .kit-drawer'), null, 8000);
    await esc(); await closedReader();
    const back = await active();
    step('m2: focus returns to the needs-you › it opened from', !!back && back.id === id && /-open$/.test(id), JSON.stringify([id, back]));
  }

  // ── R7c. clipboard contents ──
  await page.send('Browser.grantPermissions', { origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
  const clip = () => page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return 'ERR ' + e.message; } });
  await pressAt('#prj-copy-continue'); await delay(300);
  const c1 = await clip();
  step('Copy “continue” prompt puts the continue prompt for THIS project on the clipboard', /get_project_context/.test(c1) && /exhibit-site/.test(c1), c1.slice(0, 160));
  await tab('agents');
  // v4.17.0 (A8): RETIRED BY NAME 'Copy the instructions puts the composed block on the clipboard' (Setup's now).
  await pressAt('#prj-agents-instructions');
  await until('the instructions drawer', () => !!document.querySelector('#reader-root .kit-drawer'), null, 8000);
  step('the instructions drawer is read-only: no copy, no folder press (A8)', await page.evaluate(() =>
    !document.querySelector('#reader-root [data-setup-act="copy-block"], #reader-root [data-setup-act="choose-repo"], #reader-root [data-setup-act="change-repo"], #reader-root [data-prj-act="copy-update-message"]')));
  // (Copy a message for your agent harness is pressed in R11, where the drawer has an old block to update.)
  await esc(); await closedReader();
  await setPro(false);

  // ── R7d. the timeline in the browser: dots inside the figure, the newest last, no curve (v4.13.0: on the tab itself) ──
  await tab('now');
  await until('the Handoffs timeline', () => !!document.querySelector('[data-prj-panel="now"] [data-viz="relay"]'), null, 15000);
  const rel = await page.evaluate(() => {
    const f = document.querySelector('[data-prj-panel="now"] [data-viz="relay"] svg'); const fr = f.getBoundingClientRect();
    const nodes = [...f.querySelectorAll('circle.kit-relay-save')].map((c) => c.getBoundingClientRect());
    const latest = f.querySelector('circle.kit-relay-save.is-latest'); const l = latest && latest.getBoundingClientRect();
    return { n: nodes.length, inside: nodes.every((r) => r.left >= fr.left - 1 && r.right <= fr.right + 1), latestRight: !!l && nodes.filter((r) => Math.abs((r.top + r.bottom) / 2 - (l.top + l.bottom) / 2) < 2).every((r) => r.left <= l.left + 0.5), curve: !!f.querySelector('path.kit-relay-line'),
      xs: nodes.map((r) => Math.round(r.left)), lx: l ? Math.round(l.left) : null, label: (f.getAttribute('aria-label') || (f.querySelector('title') || {}).textContent || '').slice(0, 300) };
  });
  step('the relay in the browser: every save inside the figure, the latest the rightmost of its row (x order is time order), no curve between computers', rel.n > 0 && rel.inside && rel.latestRight && !rel.curve, JSON.stringify(rel));
  await esc(); await closedReader();

  // ── R7e. Brief › Edit (the press that once threw the page on two primaries) ──
  // v4.13.0: Edit is the mounted tab's, and the editor is in the drawer (N-15).
  await tab('kit');
  await until('What they read, mounted', () => !!document.querySelector('#rd-host [data-rd-act="brief-edit"]'), null, 20000);
  await pressAt('#rd-host [data-rd-act="brief-edit"]');
  await until('the brief editor', () => !!document.querySelector('#reader-root textarea'), null, 8000);
  const pr = await r3primaries();
  // v4.13.0: the editor's Save is the DRAWER's primary; the page under it keeps at most one (none on What they read).
  step('Brief › Edit opens the editor and the page keeps at most ONE primary (it never throws)', pr.n <= 1 && await exists('.prj-page') && await exists('#reader-root textarea'), JSON.stringify(pr));
  await esc(); await closedReader();
  await delay(300);

  // ── R7f. the door into Setup (v4.17.0, A8: was the Connect drawer) ──
  await setupDoorRound('#prj-setup', '“Setup for this project” from What they read');

  // ── R7g. the delete flow: the note drawer's Delete opens the confirm under the note ──
  await tab('now');
  await pressAt('.kit-ho-note');
  await until('the note drawer', () => !!document.querySelector('#reader-root [data-ws-delete]'), null, 8000);
  await until('no toast over the drawer', () => ![...document.querySelectorAll('.cur-toast')].some((t) => t.offsetParent !== null), null, 8000).catch(() => null);
  await page.evaluate(() => document.querySelectorAll('.cur-toast').forEach((t) => { t.style.display = 'none'; }));
  await pressAt('#reader-root [data-ws-delete]');
  await until('the confirm card', () => !!document.querySelector('#view-root .mem-wsdel-card, #view-root [id^="mem-ws-del"]'), null, 8000);
  step('Delete these notes… closes the drawer and opens ONE confirm card on the page', await page.evaluate(() => !document.querySelector('#reader-root .reader-panel') && document.querySelectorAll('#view-root .mem-wsdel-card').length === 1));
  // Fix round B (audit Tests): restored from main — the card names the notes
  // and who saved them; Keep it is a real press and focus lands on the page.
  await until('the delete card ready', () => !!document.querySelector('.mem-wsdel-card') && !document.querySelector('.mem-wsdel-card [disabled]#mem-ws-del-no'), null, 8000);
  step('…the card shows the name to type, and says who saved them, by agent and computer', await page.evaluate(() => !!document.querySelector('.mem-wsdel-card code.mem-wsdel-name')
    && /^Saved by .+ \(.+\)\.$/.test(((document.querySelector('.mem-wsdel-card .mem-wsdel-savedby') || {}).textContent || '').trim())),
    await page.evaluate(() => (document.querySelector('.mem-wsdel-card .mem-wsdel-savedby') || {}).textContent || 'none'));
  step('…its field is focused and the card is in view', await page.evaluate(() => { const c = document.querySelector('.mem-wsdel-card').getBoundingClientRect();
    return c.top < innerHeight && c.bottom > 0 && document.activeElement && document.activeElement.id === 'mem-ws-del-input'; }));
  await pressAt('#mem-ws-del-no');
  await until('the card gone', () => !document.querySelector('.mem-wsdel-card'), null, 5000).catch(() => null);
  await delay(400);
  const keep = await active();
  step('Keep it (a real press) closes the card and puts focus on the Next session heading (never body)', !(await exists('.mem-wsdel-card')) && !keep.body && keep.id === 'prj-now-h', JSON.stringify(keep));

  // ── R7h. a REAL delete, on a work-stream made for it (the rest of the world is untouched) ──
  agentSave('stream-to-delete', 'A STREAM MADE TO BE DELETED');
  await wake();
  await until('the new stream as the latest note', () => /A STREAM MADE TO BE DELETED/.test((document.querySelector('[data-prj-panel="now"] .kit-ho-note') || {}).textContent || ''), null, 15000).catch(() => null);
  await pressAt('.kit-ho-note');
  await until('its note drawer', () => (document.querySelector('#reader-root [data-ws-delete]') || { getAttribute: () => '' }).getAttribute('data-ws-delete') === 'stream-to-delete', null, 8000);
  await page.evaluate(() => document.querySelectorAll('.cur-toast').forEach((t) => { t.style.display = 'none'; }));
  await pressAt('#reader-root [data-ws-delete]');
  await until('the delete preview', () => !!document.querySelector('.mem-wsdel-card code.mem-wsdel-name') && !!document.querySelector('.mem-wsdel-list'), null, 8000);
  await page.evaluate(() => { const i = document.getElementById('mem-ws-del-input'); i.focus(); });
  await page.send('Input.insertText', { text: 'stream-to-delete' });
  await until('Delete enabled', () => { const g = document.getElementById('mem-ws-del-go'); return !!g && !g.disabled; }, null, 5000);
  await pressAt('#mem-ws-del-go');
  await until('the outcome', () => !!document.getElementById('mem-ws-del-dismiss'), null, 15000);
  await delay(2500);
  const gone = await page.evaluate(() => ({
    outcome: (document.querySelector('.mem-wsdel-outcome') || {}).textContent || '',
    listed: [...document.querySelectorAll('[data-kit-row-open^="note:"], [data-ws-delete]')].some((b) => /stream-to-delete/.test(decodeURIComponent(b.getAttribute('data-kit-row-open') || b.getAttribute('data-ws-delete') || ''))),
    latest: /A STREAM MADE TO BE DELETED/.test((document.querySelector('[data-prj-panel="now"]') || {}).textContent || ''),
  }));
  step('a real delete (pressed, typed, confirmed): the work-stream is listed nowhere and is no longer the latest note; the outcome prints no long path', !gone.listed && !gone.latest && !/\/Users\/|\.curator-trash/.test(gone.outcome), JSON.stringify(gone));
  step('…and it is gone from disk', !existsSync(path.join(STATE, 'stream-to-delete', 'demo-mac-4d3e2f', 'current.md')));
  await pressAt('#mem-ws-del-dismiss');
  await delay(500);
  step('Dismiss puts focus on the page (never body)', !(await active()).body, JSON.stringify(await active()));

  // ── R7i. a background refresh never takes focus from a field the user is in ──
  // v4.13.0: the brief is edited in the drawer (shared/md-editor.js), over the page.
  await tab('kit');
  await until('What they read, mounted', () => !!document.querySelector('#rd-host [data-rd-act="brief-edit"]'), null, 20000);
  await pressAt('#rd-host [data-rd-act="brief-edit"]');
  await until('the brief editor', () => !!document.querySelector('#reader-root textarea'), null, 8000);
  await page.evaluate(() => { const t = document.querySelector('#reader-root textarea'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
  await page.send('Input.insertText', { text: ' TYPING-HERE' });
  agentSave('claude-code', 'A SAVE WHILE TYPING');
  await wake();
  await delay(3000);
  step('a background refresh never takes focus from a field the user is in (nor its text)', await page.evaluate(() =>
    document.activeElement && document.activeElement.tagName === 'TEXTAREA' && !!document.activeElement.closest('#reader-root') && /TYPING-HERE$/.test(document.activeElement.value)),
    await page.evaluate(() => JSON.stringify({ a: document.activeElement && (document.activeElement.id || document.activeElement.tagName) })));
  // Leave without saving: Esc asks (unsaved guard), Discard.
  await page.evaluate(() => { const t = document.querySelector('#reader-root textarea'); if (t) { t.value = t.value.replace(/ TYPING-HERE$/, ''); t.dispatchEvent(new Event('input', { bubbles: true })); } });
  await esc(); await closedReader().catch(() => null);
  await delay(400);

  // ── R7j. over the window: said in Simple, as a needs-you row with its one fix ──
  await page.evaluate(async () => { await fetch('/api/config/context-window', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contextWindowTokens: 8000, harnessEstimateTokens: 6000 }) }); });
  await reload();
  await until('the page again', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
  await tab('now');
  await until('the measurement on Next session', () => [...document.querySelectorAll('.kit-home-need')].some((li) => /Over the window by ≈/.test(li.textContent)), null, 20000).catch(() => null);
  step('Simple says "Over the window by …" as a needs-you row when the start does not fit, with Open the reading budget', await page.evaluate(() =>
    [...document.querySelectorAll('.kit-home-need')].some((li) => /Over the window by ≈/.test(li.textContent) && !!li.querySelector('[data-prj-act="budget-open"]'))),
    await page.evaluate(() => [...document.querySelectorAll('.kit-home-need')].map((li) => li.textContent.replace(/\s+/g, ' ').slice(0, 80)).join(' | ')));
  if (await exists('.kit-home-need [data-prj-act="budget-open"]')) {
    const fixId = await page.evaluate(() => document.querySelector('.kit-home-need [data-prj-act="budget-open"]').id);
    await pressAt('.kit-home-need [data-prj-act="budget-open"]');
    // v4.13.0: the fix opens What they read's own "Change window or budget" drawer (the tab
    // comes forward with it). RETIRED BY NAME: '…Esc hands focus back to that fix (never
    // body)' — the fix is on Handoffs, the drawer on What they read; Esc lands on the tab.
    await until('the budget drawer', () => /Change window or budget/.test((document.querySelector('#reader-root .kit-drawer-title') || {}).textContent || ''), null, 10000).catch(() => null);
    step('…its one fix opens What they read’s Change window or budget drawer', /Change window or budget/.test(await page.evaluate(() => (document.querySelector('#reader-root .kit-drawer-title') || {}).textContent || '')) && !!fixId);
    await esc(); await closedReader(); await delay(400);
    const a = await active();
    step('…Esc gives focus to What they read’s Change window or budget link (never body)', !a.body && a.id === 'rd-change-budget', JSON.stringify({ fixId, a }));
  }
  await page.evaluate(async () => { await fetch('/api/config/context-window', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contextWindowTokens: 200000, harnessEstimateTokens: null }) }); });
  await reload();
  await until('the page again', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
  await delay(800);
  await tab('now');

  // ── R8. Pro, 1440 ──
  await setPro(true);
  await until('Projects in Pro', () => !!document.querySelector('.prj-page[data-prj-mode="pro"]'), null, 30000);
  const p8 = await r3primaries();
  step('Pro: the same tabbed page, at most ONE primary, no Connect (A8)', p8.n <= 1 && p8.noConnect && !p8.connectPrimary && await page.evaluate(() => !document.querySelector('.kit-band-glance, .kit-band-needs')), JSON.stringify(p8));
  step('Pro: the saves timeline on Handoffs (as in Simple), with its legend in the ⓘ and the range chips', await page.evaluate(() =>
    !!document.querySelector('[data-prj-panel="now"] [data-viz="relay"]') && !document.querySelector('[data-prj-panel="now"] .prj-relay-legend')
      && !!document.querySelector('[data-prj-panel="now"] [data-kit-filter="range-30"]')));
  await shot('r3-next-session-pro-1440');
  await tab('agents');
  // v4.12.1 (N-7, owner 2026-12-05): RETIRED BY NAME 'Pro: the other computer
  // is a COLUMN of the steps table, by its friendly name (H5), and every
  // column fits 1440' and 'Pro: in the other computer’s column, Antigravity’s
  // save under "main" there is a NEUTRAL cell … (R-a, live)' — Pro's steps
  // table holds this computer's four checks; the GRID above says each
  // computer by name (H5) and its saves (R-a), once.
  step('N-7: Pro’s steps table has no column per other computer and no "Next session" column, and fits 1440', await page.evaluate(() => {
    const t = document.querySelector('table[data-part="steps-table"]'); const w = t.closest('.kit-st-wrap');
    const heads = [...t.querySelectorAll('thead th')].map((x) => x.textContent.trim());
    return !heads.some((x) => /its last save there|^Next session$/.test(x)) && w.scrollWidth <= w.clientWidth + 1; }), await page.evaluate(() => document.querySelector('table[data-part="steps-table"] thead').textContent.replace(/\s+/g, ' ')));
  // v4.17.0 (SIMPLIFY #4): Pro draws the TABLE instead of the grid; the other computer is the table's column.
  step('R-a (table, live): in the other computer’s column, Antigravity’s save under "main" is NEUTRAL and Claude Code’s own-name save is ✓; the column is a friendly name (H5)', await page.evaluate(() => {
    const t = document.querySelector('table[data-part="steps-table"]'); if (!t) return false;
    const heads = [...t.querySelectorAll('thead th')]; const ix = heads.findIndex((h, i) => i > 0 && /Last read or save/.test((heads[i - 1] || {}).textContent || ''));
    if (ix < 0 || /studio-mini|-[0-9a-f]{6}/i.test(heads[ix].textContent)) return false;
    const rowOf = (re) => [...t.querySelectorAll('tbody tr')].find((tr) => re.test(tr.querySelector('th').textContent));
    const cellOf = (tr) => tr && tr.children[ix];
    const ag = cellOf(rowOf(/Antigravity/)); const cc = cellOf(rowOf(/Claude Code/));
    return !!ag && ag.getAttribute('data-state') === 'off' && /under the name “main”|under another name/.test(ag.textContent) && !!cc && cc.getAttribute('data-state') === 'ready'; }),
    await page.evaluate(() => JSON.stringify([...document.querySelectorAll('table[data-part="steps-table"] tr')].map((tr) => tr.textContent.replace(/\s+/g, ' ').trim().slice(0, 160)))));
  await shot('r3-agent-harnesses-pro-1440');
  await tab('kit');
  await until('What they read, mounted', () => !!document.querySelector('#rd-host [data-rd-total]'), null, 20000).catch(() => null);
  // v4.13.0 (N-14): one picture in both modes — the window size chips are in it (Pro says tokens).
  step('Pro: What they read draws the picture against a window, with the window size chips', await page.evaluate(() =>
    !!document.querySelector('#rd-host .rd-scale [data-viz="stack"], #rd-host .rd-scale svg') && !!document.querySelector('#rd-host [data-kit-filter^="rdwin-"]') && /tokens/.test(document.querySelector('#rd-host [data-rd-total]').textContent)));
  await shot('r3-what-they-read-pro-1440');
  await setPro(false);
  await tab('now');

  await tab('agents');
  // RETIRED BY NAME (v4.12.0, a1): 'Simple: the other computer is a ROW under
  // "Other computers" saying “Can’t be seen from here”'. It is a COLUMN of the
  // grid in both modes, saying only what its saves prove.
  step('Simple: the other computer is a column of the grid, saying only what its saves prove (never this computer’s checks)', await page.evaluate(() => {
    const g = document.querySelector('[data-prj-panel="agents"] .prj-grid'); if (!g) return false;
    const cells = [...g.querySelectorAll('.prj-grid-slot[data-col="c0"]')];
    return cells.length > 0 && cells.every((c) => /^(Can continue|Saved |no save from there yet)/.test(c.textContent.replace(((c.querySelector('.prj-grid-cn') || {}).textContent || ''), '').trim())) && !document.querySelector('[data-prj-panel="agents"] table[data-part="steps-table"]'); }));
  await shot('d-running');
  await tab('now');
  // Merge leftover a (2026-12-03): at 375 px a harness's state word was cut
  // at its card's edge ("Res" for Resumes). Every marker word on the page must
  // lie inside every ancestor that clips, and inside the viewport.
  const clippedWords = () => page.evaluate(() => {
    const out = []; const seen = [];
    for (const mk of document.querySelectorAll('#view-root .kit-mk')) {
      // The WORDS' extent, not the box's: a marker squeezed into a 14 px column keeps a 14 px box while its text runs on.
      const box0 = mk.getBoundingClientRect(); if (!box0.width) continue;
      const rg = document.createRange(); rg.selectNodeContents(mk); const r = rg.getBoundingClientRect();
      if (r.right > box0.right + 1) { out.push(mk.textContent.trim() + ' runs past its own box (' + Math.round(r.right) + ' > ' + Math.round(box0.right) + ')'); }
      seen.push(mk.textContent.trim() + '@' + Math.round(r.left) + '-' + Math.round(r.right));
      if (r.right > window.innerWidth + 1 || r.left < -1) { out.push(mk.textContent.trim() + ' off the viewport (' + Math.round(r.right) + ')'); continue; }
      // …and inside the card or row that holds it (a word painted over its own border reads as cut).
      const box = mk.parentElement && mk.parentElement.closest('.kit-ho-pick, tr, li, .kit-card, [class*="-card"]');
      if (box) { const br = box.getBoundingClientRect(); const pad = parseFloat(getComputedStyle(box).paddingRight) || 0;
        if (r.right > br.right - Math.min(pad, 4) + 1) { out.push(mk.textContent.trim() + ' past its ' + String(box.className || box.tagName).slice(0, 30) + ' (' + Math.round(r.right) + ' > ' + Math.round(br.right) + ')'); continue; } }
      for (let a = mk.parentElement; a && a !== document.body; a = a.parentElement) {
        const cs = getComputedStyle(a); if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        if (a.scrollWidth > a.clientWidth + 1 && /auto|scroll/.test(cs.overflowX)) continue; // a scroller shows it by scrolling
        const ar = a.getBoundingClientRect();
        if (r.right > ar.right + 1 || r.left < ar.left - 1) { out.push(mk.textContent.trim() + ' cut by ' + String(a.className || a.tagName).slice(0, 40) + ' (' + Math.round(r.right) + ' > ' + Math.round(ar.right) + ')'); break; }
      }
    }
    return { out, seen };
  });
  // ── R9. 375 px ──
  await page.setViewport(375, 812, 2);
  await delay(800);
  { const c = await clippedWords(); step('375: every state word on Next session is whole (none cut at a card\u2019s edge)', c.seen.length >= 2 && c.out.length === 0, c.out.join('; ') + ' | seen ' + c.seen.join(', ')); }
  step('375: no sideways scroll on Next session', await noSideways());
  step('375: the tab strip scrolls and keeps the full names', await page.evaluate(() => {
    const t = document.querySelector('[data-kit-tabs="prj"]'); return !!t && getComputedStyle(t).overflowX !== 'visible'
      && /What they read/.test(t.textContent); }));
  await shot('r3-next-session-375');
  await tab('agents');
  step('375: no sideways scroll on Agent harnesses', await noSideways());
  // v4.12.0 (a1): Simple's tab is the grid; at 375 px it stacks one cell a line.
  // RETIRED BY NAME: '375: every state word on Agent harnesses is whole' (the
  // kit markers lived in the steps table) and '375: the table stacks as cards —
  // each cell names its column' (the table is Pro's now).
  step('375: the grid stacks, and every cell word lies inside the viewport', await page.evaluate(() => {
    const cells = [...document.querySelectorAll('[data-prj-panel="agents"] .prj-grid-slot')];
    return cells.length >= 2 && cells.every((c) => { const w = c.querySelector('.prj-grid-word'); const r = w.getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.left >= 0; }); }));
  await tab('kit');
  step('375: What they read fits (no sideways scroll)', await noSideways());
  await pressAt('[data-kit-row-open="history"]').catch(() => null);
  await tab('now');
  await pressAt('.kit-ho-note');
  await until('the note drawer at 375', () => !!document.querySelector('#reader-root .kit-drawer'), null, 8000);
  step('375: a drawer fits the phone (no sideways scroll inside it)', await page.evaluate(() => { const p = document.querySelector('#reader-root .reader-panel'); return !!p && p.scrollWidth <= p.clientWidth + 1; }));
  await esc(); await closedReader();
  await setPro(true);
  step('375 Pro: no sideways scroll on Next session', await noSideways());
  { const c = await clippedWords(); step('375 Pro: every state word on Next session is whole', c.seen.length >= 2 && c.out.length === 0, c.out.join('; ') + ' | seen ' + c.seen.join(', ')); }
  await setPro(false);
  await page.setViewport(1440, 1000, 1);
  await tab('now');

  // ── R9b. the first visit (audit M1): before a first save, what needs you is
  // drawn under the three-step rail, counted on the header and the tab ──
  {
    const repo = path.join(base, 'lecture-repo');
    mkdirSync(repo, { recursive: true });
    execFileSync('git', ['init', '-q', repo]);
    const put = await page.evaluate(async (p) => (await fetch('/api/setup/projects/early-computing/lecture-series/repo', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: p }) })).status, repo);
    await page.evaluate(() => localStorage.setItem('curator-memory-last-project-v1', JSON.stringify({ 'early-computing': 'lecture-series' })));
    await reload();
    await until('lecture-series’ first visit', () => !!document.querySelector('.prj-page .prj-rail') && /lecture-series/.test((document.querySelector('.kit-op-title') || {}).textContent || ''), null, 30000);
    await until('its setup check', () => !!document.querySelector('.prj-page .kit-home-needs') || !document.querySelector('.kit-mk-working'), null, 30000);
    await delay(800);
    const fv = await page.evaluate(() => {
      const all = [...document.querySelectorAll('.prj-page *')]; const rail = document.querySelector('.prj-rail'); const home = document.querySelector('.prj-page .kit-home-needs');
      const ps = [...document.querySelectorAll('#sidebar .btn-primary, #view-root .btn-primary')].filter((b) => b.offsetParent !== null);
      const tabN = (document.querySelector('#prj-tab-now .kit-count, #prj-tab-now .kit-tab-count') || {}).textContent || '';
      return { home: !!home, under: !!home && all.indexOf(home) > all.indexOf(rail), marker: !!home && /This folder isn’t marked as this project yet/.test(home.textContent),
        titlesNoPath: !!home && [...home.querySelectorAll('.kit-home-need-reason')].every((r) => !/(^|\s)(~?\/)\S*\//.test(r.textContent)),
        message: !!home && !!home.querySelector('[data-setup-act="copy-message"], [data-setup-act="copy-command"]'),
        door: !!home && !!home.querySelector('[data-setup-door]'), fixPrimary: !!home && !!home.querySelector('.btn-primary'),
        copyOnce: document.querySelectorAll('.prj-page [data-setup-act="copy-block"]').length <= 1,
        rows: home ? home.querySelectorAll('.kit-home-need, li').length : 0, tabN, header: ((document.querySelector('.prj-page .prj-needs-line') || {}).textContent || '').trim(),
        primaries: ps.length, primaryInRail: ps.length === 1 && !!document.querySelector('.prj-rail-foot, .prj-rail') && !!ps[0].closest('.kit-card, .prj-rail-foot') && !(home && home.contains(ps[0])) };
    });
    step('first visit: the folder was set (the route answered 200)', put === 200, String(put));
    step('M1: before a first save, the needs-you home is drawn UNDER the three-step rail, saying the folder isn’t marked as this project yet', fv.home && fv.under && fv.marker, JSON.stringify(fv));
    // v4.17.0 (owner A8, storyboard s01): RETIRED BY NAME '…the fix is Copy a message for your agent harness',
    // '…counted on the tab and in the header' and '…ONE primary … the rail’s pending step' — every fix is a
    // secondary "Fix in Setup"; the count is said once, on the tab.
    step('gate #2: no row title is a path; the fix is ONE "Fix in Setup" (no command, no copy on the page)', fv.titlesNoPath && fv.door && !fv.message && fv.copyOnce, JSON.stringify(fv));
    // v4.17.0 gate fix (bug 5) + storyboard: a project never saved anywhere is "Waiting for its first
    // handoff" — NOT needs-you — on every surface (sidebar, Setup, Home); the page's Handoffs tab follows
    // the same ONE mark (projectMark), so it carries no ◆ while the needs are still LISTED above.
    step('M1: …listed, and the tab carries no ◆ before a first save (Waiting, one number with the sidebar, Setup and Home); the header carries no second count', fv.rows >= 1 && !/[1-9]/.test(fv.tabN) && fv.header === '', JSON.stringify(fv));
    step('…no primary among the fixes (they are secondary doors)', fv.primaries <= 1 && !fv.fixPrimary, JSON.stringify(fv));
    await shot('j-running');
    await page.evaluate(() => localStorage.setItem('curator-memory-last-project-v1', JSON.stringify({ 'early-computing': 'exhibit-site' })));
    await reload();
    await until('back on exhibit-site', () => !!document.querySelector('.prj-page [role="tablist"]') && /exhibit-site/.test((document.querySelector('.kit-op-title') || {}).textContent || ''), null, 30000);
    await delay(600);
  }

  // ── R10. the skeleton: a fresh arrival is drawn in its final shape, never blank ──
  {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__sk = []; document.addEventListener('DOMContentLoaded', () => {
      const t0 = performance.now(); const root = document.getElementById('view-root');
      const look = () => { const p = document.querySelector('.prj-panel'); if (p) window.__sk.push({ t: performance.now() - t0, sk: !!p.querySelector('.kit-sk-block'), empty: !p.textContent.trim() && !p.querySelector('.kit-sk-block') }); };
      if (root) new MutationObserver(look).observe(root, { subtree: true, childList: true }); });` });
    await reload();
    await until('Projects after a reload', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    await delay(1500);
    const sk = await page.evaluate(() => (window.__sk || []).slice(0, 80));
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    step('P7-12: a pane is never blank while it loads (a skeleton in its shape, or the content)', sk.length > 0 && sk.every((x) => !x.empty), 'samples ' + sk.length + ' ' + JSON.stringify(sk.filter((x) => x.empty).slice(0, 3)));
  }

  // ── 8. a warm arrival that carries a request starts at the top (v4.5.1 M1) ──
  {
    await page.setViewport(1360, 520, 1);
    await setPro(true);
    await until('Projects', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    await pressAt('#rail .rail-btn[data-view="domains"]'); await until('Domains', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 30000); await delay(500);
    await pressAt('#rail .rail-btn[data-view="memory"]'); await until('Projects again', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000); await delay(600);
    const max = await page.evaluate(() => { const m = document.getElementById('main'); m.scrollTop = Math.min(400, m.scrollHeight - m.clientHeight); return m.scrollTop; });
    await pressAt('#rail .rail-btn[data-view="domains"]'); await until('Domains', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 30000); await delay(500);
    await pressAt('#rail .rail-btn[data-view="memory"]'); await until('Projects (warm)', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000); await delay(400);
    const plain = await page.evaluate(() => document.getElementById('main').scrollTop);
    step('control: a plain warm return to Projects is at its remembered scroll', max > 40 && Math.abs(plain - max) <= 4, 'left at ' + max + ', back at ' + plain);
    await pressAt('#rail .rail-btn[data-view="domains"]'); await until('Domains', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 30000); await delay(500);
    // Your brain (B-3): a domain's projects are a detail panel, opened from "···" › Projects….
    await pressAt('#dm-more'); await until('the menu', () => !!document.querySelector('[role="option"][data-lb-value="projects"]'), null, 5000);
    await pressAt('[role="option"][data-lb-value="projects"]');
    await until('the domain\'s projects', () => !!document.querySelector('[data-dm-panel="projects"] [data-kit-row-open^="project:"]'), null, 15000);
    await delay(300);
    await page.evaluate(() => { window.__m1 = []; const t0 = performance.now(); const tick = () => { const m = document.getElementById('main'); window.__m1.push({ t: performance.now() - t0, st: m ? m.scrollTop : -1, prj: !!document.querySelector('.prj-page') }); if (performance.now() - t0 < 1500) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await pressAt('[data-dm-panel="projects"] [data-kit-row-open="project:exhibit-site"]');
    await until('Projects › exhibit-site', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    await delay(1600);
    const frames = await page.evaluate(() => window.__m1.filter((f) => f.prj));
    const opened = await page.evaluate(() => (document.querySelector('.kit-op-title, .prj-page h1') || {}).textContent || '');
    step('AUDIT M1: "Open in Projects" on a warm page starts at the TOP in every frame (never the remembered scroll)',
      frames.length > 3 && frames.every((f) => f.st <= 4), 'frames ' + frames.length + ', scrolls ' + [...new Set(frames.map((f) => Math.round(f.st)))].join(','));
    step('…and opens the project it asked for', /exhibit-site/i.test(opened), opened);
    await page.setViewport(1440, 1000, 1);
  }
  // ── R11. an OLD instruction block, live (audit M3): the difference never
  // calls The Curator's own retired words "yours" ──
  {
    const repo = path.join(base, 'exhibit-repo');
    mkdirSync(repo, { recursive: true });
    execFileSync('git', ['init', '-q', repo]);
    writeFileSync(path.join(repo, '.curator-project'), 'early-computing/exhibit-site\n');
    writeFileSync(path.join(repo, 'AGENTS.md'), '# Exhibit site\n\n' + [
      "This repository's working state lives in The Curator (project `early-computing/exhibit-site`, see",
      '`.curator-project`). At the START of every session call the my-curator MCP tool',
      '`get_working_state` with project "exhibit-site" and scope "latest" and read the standing',
      'brief before acting. SAVE with `save_working_state` under project "exhibit-site", scope',
      '"main", after every material decision and at least every ten tool calls, and ALWAYS',
      'before you stop; a save overwrites, so send the complete state each time.',
    ].join('\n') + '\n\nNever push to main without asking me first.\n');
    const put = await page.evaluate(async (p) => (await fetch('/api/setup/projects/early-computing/exhibit-site/repo', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: p }) })).status, repo);
    await setPro(false);
    await until('exhibit-site with its folder', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    await until('its check', () => !!document.querySelector('.kit-ho-pick .kit-mk') && !document.querySelector('.kit-ho-pick .kit-mk-working'), null, 30000);
    await delay(800);
    await tab('agents');
    await pressAt('#prj-agents-instructions');
    await until('the instructions drawer', () => /instructions/i.test((document.querySelector('#reader-root .kit-drawer-kicker') || {}).textContent || ''), null, 8000);
    await page.evaluate(() => document.querySelectorAll('#reader-root details').forEach((d) => { d.open = true; }));
    await delay(300);
    const diff = await page.evaluate(() => { const r = document.getElementById('reader-root');
      const words = [...r.querySelectorAll('[class*="kit-diff"]')].filter((x) => !x.children.length).map((x) => x.textContent.trim());
      return { yours: words.some((w) => w === 'yours') || /\byours\b/.test(r.textContent), runs: r.querySelectorAll('.kit-diff-l').length, ticks: /`/.test(r.textContent),
        // v4.18.0 (1df2cd41: one word, "Update available"; RETIRED BY NAME "update ready").
        agents: (r.textContent.match(/AGENTS\.md · Update available/g) || []).length, wordsOnce: (r.textContent.match(/AGENTS\.md · Update available · still works(?!: )/g) || []).length === 1 && !/still works: Update available/.test(r.textContent) && (r.textContent.match(/still works/g) || []).length === 1, claude: /CLAUDE\.md · missing/.test(r.textContent), doors: r.querySelectorAll('[data-setup-door]').length,
        text: r.textContent.replace(/\s+/g, ' ').slice(0, 400) }; });
    // v4.17.1 (A30 short section, "pages show, Setup does"): the drawer SAYS each file's state and
    // carries ONE "Fix in Setup"; what changes (the diff) is Setup's card (picture 03a), never the drawer's.
    step('gate #3 live (Simple): the drawer says each file\'s state ("AGENTS.md · Update available", "CLAUDE.md · missing"), no diff runs, no backticks, never "yours", ONE "Fix in Setup"', put === 200 && diff.agents === 1 && diff.wordsOnce && diff.claude && diff.runs === 0 && !diff.ticks && !diff.yours && diff.doors === 1, JSON.stringify({ put, ...diff }));
    step('gate #3 live: the drawer counts files by state ("1 missing · 1 Update available"), never "0 of N current"', !/ of \d+ current/.test(diff.text) && /\d+ missing · \d+ Update available/.test(diff.text), diff.text);
    await esc(); await closedReader();
    await setPro(true);
    await tab('agents');
    await pressAt('#prj-agents-instructions');
    await until('the instructions drawer (Pro)', () => /instructions/i.test((document.querySelector('#reader-root .kit-drawer-kicker') || {}).textContent || ''), null, 8000);
    await delay(300);
    // M3, re-pointed to where the diff lives now: the drawer's ONE door → Setup's card for this project (level 2) → "Update…".
    const doorId = await page.evaluate(() => { const d = document.querySelector('#reader-root [data-setup-door]'); if (!d) return null; if (!d.id) d.id = 'e2e-r11-door'; return d.id; });
    let dp = { card: false };
    if (doorId) {
      await pressAt('#' + doorId);
      const go = await until('exhibit-site\'s card in Setup', () => { const c = document.getElementById('su-card-2'); return c && c.getAttribute('data-su-card') === 'project:early-computing/exhibit-site' && document.getElementById('su-card-2-go') ? document.getElementById('su-card-2-go').textContent.trim() : null; }, null, 15000).catch(() => null);
      if (go) {
        await pressAt('#su-card-2-go');
        await until('what changes, in the card', () => !!document.querySelector('#su-card-2 .su-card-what li') && !!document.getElementById('su-card-do'), null, 20000).catch(() => null);
      }
      dp = await page.evaluate((g) => { const c = document.getElementById('su-card-2'); if (!c) return { card: false, go: g };
        const words = [...c.querySelectorAll('.kit-diff-who')].map((x) => x.textContent.trim()).filter(Boolean);
        return { card: true, go: g, reader: !!document.querySelector('#reader-root .reader-panel'), what: [...c.querySelectorAll('.su-card-what li')].map((l) => l.textContent.replace(/\s+/g, ' ').trim()), who: words, yours: words.includes('yours') || /\byours\b/.test(c.textContent), ticks: /`/.test(c.textContent),
          counts: /\d+ (old )?(Curator )?lines?\b/.test(c.textContent), primaries: c.querySelectorAll('.btn-primary').length, verb: ((document.getElementById('su-card-do') || {}).textContent || '').trim() }; }, go);
    }
    step('M3 live (Pro): "Fix in Setup" in the drawer closes the drawer (Setup is never under it) → the project\'s card → "Update…" says what changes per file ("AGENTS.md in exhibit-repo: replace The Curator\'s section."), never "yours", no backticks, no line counts, ONE "Update"',
      dp.card && !dp.reader && dp.go === 'Update…' && dp.what.some((w) => /^AGENTS\.md in exhibit-repo: replace The Curator's section\./.test(w)) && !dp.yours && !dp.ticks && !dp.counts && dp.primaries === 1 && dp.verb === 'Update', JSON.stringify(dp));
    await shot('r11-setup-card-older-section');
    await page.evaluate(() => { const b = document.querySelector('#setup-dock [data-su-close]'); if (b) b.focus(); });
    await pressAt('#setup-dock [data-su-close]').catch(() => null);
    await delay(300);
    await esc(); await closedReader();
    await setPro(false);
    await tab('agents');
    await pressAt('#prj-agents-instructions');
    await until('the instructions drawer again', () => /instructions/i.test((document.querySelector('#reader-root .kit-drawer-kicker') || {}).textContent || ''), null, 8000);
    await delay(300);
    await page.evaluate(() => document.querySelectorAll('#reader-root details').forEach((d) => { d.open = true; }));
    await delay(200);
    await shot('drawer-r3-instructions-old');
    await page.evaluate(() => document.querySelectorAll('.cur-toast').forEach((t) => { t.style.display = 'none'; }));
    // v4.17.0 (owner A8): RETIRED BY NAME 'Copy a message for your agent harness puts the update message on the
    // clipboard…' — updating an old block is Setup's (A6's "Let my agent do it"); the drawer keeps ONE door.
    step('the old block: the drawer says it, and its state words lead to ONE place in Setup (v4.20.0; no copy press)', await page.evaluate(() =>
      !document.querySelector('#reader-root #prj-dr-copy-message, #reader-root [data-setup-act="copy-block"]') && (() => { const d = [...document.querySelectorAll('#reader-root [data-setup-door]')]; return d.length >= 1 && d.every((x) => x.getAttribute('data-setup-door') === d[0].getAttribute('data-setup-door')); })()));
    await esc(); await closedReader();
  }
  // ── R12. nothing needs you (audit item 9: R1's second primary state) ──
  // The folder gets the CURRENT instructions (what Copy the instructions put
  // on the clipboard in R7c), and Antigravity saves under its own name.
  {
    const repo = path.join(base, 'exhibit-repo');
    // v4.17.0: the CURRENT instructions from the app's own composer (Copy the instructions left the page, A8).
    const c2 = (await import(pathToFileURL(path.join(REPO, 'src/public/next/shared/agent-instructions.js')).href)).composeAgentInstructionsFull({ domain: 'early-computing', project: 'exhibit-site', domainNeeded: false });
    writeFileSync(path.join(repo, 'AGENTS.md'), c2.trim() + '\n');
    writeFileSync(path.join(repo, 'CLAUDE.md'), c2.trim() + '\n');
    execFileSync('git', ['-C', repo, 'add', '-A']);
    execFileSync('git', ['-C', repo, '-c', 'user.name=demo', '-c', 'user.email=demo@example.invalid', 'commit', '-q', '-m', 'instructions']);
    agentSave('antigravity', 'Gallery map checked against the floor plan', 'Antigravity');
    // …and its skills are installed where Antigravity reads them (this app's own skills).
    for (const sk of ['my-curator', 'curator-continuity']) cpSync(path.join(REPO, 'skills', sk), path.join(ws.home, '.gemini/config/plugins/the-curator/skills', sk), { recursive: true });
    await reload();
    await until('exhibit-site, all set', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    await tab('now');
    await until('its check', () => !!document.querySelector('.kit-ho-pick .kit-mk') && !document.querySelector('.kit-ho-pick .kit-mk-working'), null, 30000);
    await delay(800);
    const p12 = await r3primaries();
    const left = await page.evaluate(() => [...document.querySelectorAll('.prj-page .kit-home-need')].map((x) => x.textContent.replace(/\s+/g, ' ').trim().slice(0, 90)));
    step('R1’s other state: with nothing needing you there is no needs home, and the ONE primary is Copy “continue” prompt', !p12.home && p12.n === 1 && p12.ids[0] === 'prj-copy-continue', JSON.stringify({ p12, left }));
    await shot('a-running');
  }

  // ── R13 + R15 (v4.11 / v4.11.1 B): RETIRED BY NAME in v4.17.0 (owner A8) — the project page's
  //    Connect drawer, its pick list, its cross-link to Your brain › Connect a chat app and the
  //    "ONE connect drawer, both doors, 1440 and 375" round. Connecting is Setup's (Setup ›
  //    Connect, package F's e2e-setup); the page keeps ONE door, pressed in R5b and R7f above.
  {
    await page.setViewport(1440, 1000, 1);
    await setPro(false);
    await until('Projects', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    step('A8: no Connect drawer on the project page — no "Connect an agent harness", no ··· menu, no pick list', await page.evaluate(() =>
      !document.getElementById('prj-connect') && !document.getElementById('prj-more') && !/Connect an agent harness/.test(document.querySelector('.prj-page').textContent)));
  }

  // ── R14. Gate final #1: Home and the Projects sidebar, ONE world, ONE moment ──
  // Every project's kept reading counted once: Home's Agents' brain row, its
  // needs list and the Projects sidebar's ◆ say the same number.
  {
    await page.setViewport(1440, 1000, 1);
    await pressAt('#rail [data-view="memory"]');
    await until('Projects', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    await delay(2500);
    const side = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#sidebar .mem-row[data-mem-project]')].map((r) => {
      const c = (r.closest('.cur-sb-pair') || r).querySelector('.kit-count-need'); return [r.getAttribute('data-mem-project'), c ? Number((c.textContent.match(/\d+/) || ['0'])[0]) : 0]; })));
    await pressAt('#rail [data-view="home"]');
    await until('Home', () => !!document.querySelector('.hm-page .hm-cards') && !document.querySelector('.hm-card[aria-busy]'), null, 20000);
    await delay(800);
    const home = await page.evaluate(() => {
      const card = document.querySelector('.hm-card[data-brain="agents"]');
      const rows = card ? [...card.querySelectorAll('.hm-row')].map((r) => [(r.querySelector('.hm-row-title') || {}).textContent, ((r.querySelector('.kit-mk-word') || {}).textContent || '')]) : [];
      const needs = [...document.querySelectorAll('.hm-need')].map((n) => n.textContent.replace(/\s+/g, ' '));
      return { rows, needs, clear: (document.querySelector('.hm-clear') || {}).textContent || '' };
    });
    const bad = [];
    for (const [title, word] of home.rows) {
      const n = Number((/^(\d+) needs? a step/.exec(word) || [0, 0])[1]);
      if (title in side && side[title] !== n && !/Open to check|Not checked here/.test(word)) bad.push(title + ': sidebar ' + side[title] + ' vs Home ' + word);
      // v4.12.0 (C-3, h1): one Home row PER NEED, its detail led by the project.
      if (n > 0 && home.needs.filter((t) => t.includes('Agents’ brain · ' + title)).length !== n) bad.push(title + ': Home card says ' + n + ' but its needs list has ' + home.needs.filter((t) => t.includes('Agents’ brain · ' + title)).length);
    }
    if (home.needs.length === 0 && Object.values(side).some((v) => v > 0) && /Nothing needs you/.test(home.clear)) bad.push('Home says nothing needs you while the sidebar shows ◆');
    step('gate final #1: Home (card and needs list) and the Projects sidebar give each project the same ◆ count, in one world', bad.length === 0, JSON.stringify({ side, home, bad }).slice(0, 700));
    await shot('h1-projects-world');
  }
  // ═════════════════════════════════════════════════════════════════════
  // v4.12.0 "computers" (package C): the grid (a1/a2), Fix it in Next
  // session › (C-14), sessions (n1/n3), the relay's lane names (n2), 375 (p2).
  // The v4.12.0 routes answer through scripts/fixtures/presence-v412/shim.mjs
  // until package A's are on the branch (then the server answers itself).
  // ═════════════════════════════════════════════════════════════════════
  {
    if (await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'on')) await setPro(false);
    await page.setViewport(1440, 1000, 1);
    await page.evaluate(() => localStorage.setItem('curator-next-view', 'memory')); await reload();
    await until('the project page', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    await delay(1200);
    // a1 — Simple's Agent harnesses tab is ONE grid + its link.
    await tab('agents');
    await until('the grid', () => !!document.querySelector('.prj-grid [data-harness]'), null, 20000);
    const a1 = await page.evaluate(() => ({
      cols: [...document.querySelectorAll('.prj-grid-col-name')].map((x) => x.textContent),
      steps: !!document.querySelector('[data-prj-panel="agents"] [data-part="steps-table"]'),
      honesty: /For other computers we only know what they saved — not their setup\./.test(document.querySelector('.prj-grid').textContent),
      other: [...document.querySelectorAll('.prj-grid-slot[data-col="c0"]')].map((c) => c.textContent.replace(((c.querySelector('.prj-grid-cn') || {}).textContent || ''), '').replace(/\s+/g, ' ').trim()),
      line: ((document.querySelector('.kit-op-subline') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
      fix: !!document.querySelector('.prj-grid-slot[data-state="needs-you"] [data-setup-door]'),
    }));
    step('a1: Simple is ONE grid (no steps table), this computer first, the other computer a column named by its friendly name', !a1.steps && a1.cols[0] === 'Mac mini' && a1.cols.includes('MacBook Pro'), JSON.stringify(a1));
    step('a1: another computer says only what its saves prove; the honesty line is under the grid', a1.honesty && a1.other.every((t) => /^(Can continue.*saved |Saved |no save from there yet)/.test(t)), JSON.stringify(a1.other));
    step('C-1: the header says "This computer: Mac mini"', /This computer: Mac mini/.test(a1.line), a1.line);
    step('C-3: an agent harness not in use here reads "Set up later" in its cell, never ◆', await page.evaluate(() => {
      const r = document.querySelector('.prj-grid-tr.is-later'); if (!r) return false;
      const c = r.querySelector('.prj-grid-slot[data-col="here"]'); return /^Set up later/.test(c.textContent.replace(((c.querySelector('.prj-grid-cn') || {}).textContent || ''), '').trim()) && c.getAttribute('data-state') !== 'needs-you'; }));
    await shot('a1-harnesses-simple');
    // v4.17.0 (owner A8, q1): RETIRED BY NAME 'C-14: "Fix it in Handoffs ›" lands on Handoffs…' — a ◆ cell's ONE door is "Fix in Setup".
    if (a1.fix) {
      const id = await page.evaluate(() => document.querySelector('.prj-grid-slot[data-state="needs-you"] [data-setup-door]').id);
      await setupDoorRound('#' + id, 'a ◆ cell’s “Fix in Setup”');
    } else {
      step('q1: no harness in use needs you in this world, so no cell carries a door', !(await exists('.prj-grid [data-setup-door]')));
    }
    await tab('now');
    // v4.13.0 (P3, N-10): RETIRED BY NAME 'n1: Recent sessions · last 7 days
    // lists the sessions…' and the n3 Past sessions drawer steps — re-pinned:
    // the timeline, Older handoffs (N) → its drawer (a dialog), no Delete in it.
    await until('the Handoffs timeline', () => !!document.querySelector('[data-prj-panel="now"] [data-save-key]'), null, 15000);
    const n1 = await page.evaluate(() => ({
      dots: document.querySelectorAll('[data-prj-panel="now"] [data-save-key]').length,
      older: !!document.querySelector('[data-kit-row-open="older"]'),
      every: /Every save/.test(document.querySelector('[data-prj-panel="now"]').textContent),
      oldWords: /Other work-streams|Recent sessions|Past sessions/.test(document.querySelector('[data-prj-panel="now"]').textContent),
    }));
    step('k1: the timeline\'s dots are presses; Every save is its own row; no sessions words', n1.dots >= 1 && n1.every && !n1.oldWords, JSON.stringify(n1));
    await shot('k1-handoffs-simple');
    if (n1.older) {
      await pressAt('[data-kit-row-open="older"]');
      const d = await until('the Older handoffs drawer', () => { const p = document.querySelector('#reader-root .reader-panel'); return p && /Earlier work/.test(p.textContent) ? p.getAttribute('role') : null; }, null, 8000);
      step('k4: Earlier work opens its drawer (a dialog), grouped by agent harness', d === 'dialog' && /· \d+/.test(await page.evaluate(() => document.querySelector('#reader-root').textContent)), d);
      step('k4: the drawer lists no Delete — it is in one handoff\'s own drawer', !(await exists('#reader-root [data-ws-delete]')));
      await esc();
      await closedReader();
      step('k4: Esc returns focus to the Earlier work row', await page.evaluate(() => { const a = document.activeElement; return !!a && a.getAttribute('data-kit-row-open') === 'older'; }));
    } else {
      step('k4: no older handoff here, so no Older handoffs row (the demo world)', true);
    }
    // n2 / a2 — Pro: the steps table under the grid; the relay's lanes by name.
    await setPro(true);
    await tab('agents');
    // v4.17.0 (SIMPLIFY #4): RETIRED BY NAME 'a2: Pro adds the steps table under the grid' — the table INSTEAD of it.
    step('a2: Pro draws the steps table INSTEAD of the grid', !(await exists('[data-prj-panel="agents"] .prj-grid')) && await exists('[data-prj-panel="agents"] [data-part="steps-table"]'));
    await shot('a2-harnesses-pro');
    await tab('now');
    const lanes = await page.evaluate(() => [...document.querySelectorAll('.kit-relay text.kit-viz-t-name')].map((t) => t.getAttribute('data-full')));
    step('n2: the relay names its lanes by computer ("Mac mini" over "this computer", "MacBook Pro")', lanes.includes('Mac mini') && lanes.includes('MacBook Pro'), JSON.stringify(lanes));
    await shot('n2-next-pro');
    // A 40-character name: the lane label never overflows into the plot.
    // 40 characters: the name rule's maximum (a 41-character name is refused
    // on read by the real /api/computers since the integration).
    const LONG = 'The studio Mac in the gallery backoffice';
    writeComputerFile(LONG);
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__v412fx && (window.__v412fx.computers.others[0].name = ' + JSON.stringify(LONG) + ');' });
    await reload();
    await until('the relay', () => !!document.querySelector('.kit-relay text.kit-viz-t-name'), null, 30000);
    await delay(1500);
    const lab = await page.evaluate((full) => {
      const t = [...document.querySelectorAll('.kit-relay text.kit-viz-t-name')].find((x) => x.getAttribute('data-full') === full);
      const line = document.querySelector('.kit-relay .kit-relay-lane');
      if (!t || !line) return null;
      return { right: t.getBBox().x + t.getBBox().width, start: Number(line.getAttribute('x1')), title: !!t.querySelector('title'), shown: t.textContent };
    }, LONG);
    step('n2: a 40-character lane name is cut with "…" before the plot, its full name in <title>', !!lab && lab.title && lab.right <= lab.start && /…/.test(lab.shown), JSON.stringify(lab));
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    writeComputerFile('MacBook Pro');
    await setPro(false);
    // p2 — 375 px: no sideways scroll on Next session or Agent harnesses.
    await page.setViewport(375, 812, 2);
    await reload();
    await until('the project page at 375', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    await delay(1200);
    await tab('now');
    const ns = await noSideways();
    await shot('p2-next-375');
    await tab('agents');
    step('p2: 375 px — no sideways scroll on Next session or Agent harnesses', ns && await noSideways());
    await page.setViewport(1440, 1000, 1);

    // ── v4.14.1 audit F3: the three NEW drawers, opened with REAL pointer presses ──
    // (M1 was a dead Rename button with every offline suite green.)
    await tab('now');
    await pressAt('#prj-cn-rename');
    await until('the Rename drawer', () => !!document.querySelector('#reader-root .reader-panel #cn-name-input'), null, 8000).then(
      () => step('F3: a real press on Agents’ brain › Rename opens the computer-name drawer', true),
      () => step('F3: a real press on Agents’ brain › Rename opens the computer-name drawer', false, 'no drawer after the press'));
    await esc(); await closedReader();

    // New project: type a name that ends in punctuation, press Create, land on the project it made.
    const npPress = await page.evaluate(() => !!document.getElementById('mem-new-project'));
    if (npPress) {
      await pressAt('#mem-new-project');
      await until('the New project drawer', () => !!document.querySelector('#reader-root .reader-panel #np-name'), null, 8000);
      await pressAt('#np-name');
      await page.send('Input.insertText', { text: 'E2E Fresh Project!' });
      await delay(300);
      const hint = await page.evaluate(() => (document.getElementById('np-msg') || {}).textContent || '');
      step('F2: the drawer says the name the store will really create (no trailing dash)', /“e2e-fresh-project”|"e2e-fresh-project"/.test(hint) && !/e2e-fresh-project-/.test(hint), hint);
      await pressAt('#np-create');
      await closedReader();
      const landed = await until('the new project page', () => /e2e-fresh-project/.test(document.querySelector('.prj-page') ? document.querySelector('.prj-page').textContent : ''), null, 15000).then(() => true, () => false);
      step('F2/F3: a real press on Create makes the project and lands on it', landed, await page.evaluate(() => (document.querySelector('.prj-page') || { textContent: 'no page' }).textContent.slice(0, 120)));
    } else {
      step('F3: New project button is on this page', false, 'no #mem-new-project');
    }
    // v4.17.0 (owner A8, q1): RETIRED BY NAME 'F3: a real press on Set the folder opens the folder drawer' —
    // the folder is set in Setup; the page's files line says "Project folder · not set on …" with ONE door.
    await tab('agents');
    await delay(800);
    const folderDoor = await page.evaluate(() => { const l = document.querySelector('.kit-files-line'); const d = l && l.querySelector('[data-setup-door]'); return d ? { id: d.id, words: l.textContent.replace(/\s+/g, ' ').trim() } : null; });
    // A brand-new project has no agent harness yet: the tab says so, and its ONE door is the header's.
    const noHarness = await page.evaluate(() => /No agent harness on this project yet/.test((document.querySelector('[data-prj-panel="agents"]') || {}).textContent || ''));
    // A project not in use here yet: its folder is no need (v4.14.2), so no door but the header's.
    const anyDoor = await page.evaluate(() => document.querySelectorAll('[data-prj-panel="agents"] [data-setup-door]').length);
    step('the new project: a folder line with ONE “Fix in Setup” when its folder is a need here, else no door but the header’s (never a folder press on the page)',
      ((!!folderDoor && /Project folder/.test(folderDoor.words) && /not set on/.test(folderDoor.words)) || (!folderDoor && anyDoor === 0)) && await exists('#prj-setup[data-setup-door]'), JSON.stringify({ folderDoor, noHarness, anyDoor }));
    if (folderDoor) await setupDoorRound('#' + folderDoor.id, 'the folder’s “Fix in Setup”');
    step('no folder drawer and no Set the folder… press on the page (A8)', !(await exists('.prj-page [data-setup-act="choose-repo"], .prj-page [data-setup-act="change-repo"]')));
  }

  // ── v4.16.1 (owner's check of v4.16.0): the Handoffs tab says "did not
  // survive" ONLY when the handoff's content was lost. Three real saves by
  // the app's own store into exhibit-site, each the newest, each looked at
  // on the Handoffs tab after a real press on the project's sidebar row.
  {
    const saveScript = path.join(base, 'v4161-save.mjs');
    writeFileSync(saveScript, "const ws = await import(" + JSON.stringify(new URL('file://' + path.join(REPO, 'src/brain/working-state.js')).href) + ");\n"
      + "const r = await ws.saveWorkingState('early-computing', JSON.parse(process.argv[2]));\n"
      + "process.stdout.write(JSON.stringify({ ok: r.ok, kind: ws.classifySaveNotes(r.notes || []) }));\n");
    const saveNow = (input) => JSON.parse(execFileSync(process.execPath, [saveScript, JSON.stringify(input)], { cwd: REPO,
      env: { ...env, PORT: '' }, stdio: ['ignore', 'pipe', 'inherit'] }).toString());
    const lookAt = async (headline) => {
      // Away and back with REAL presses on the sidebar rows, so the page reads the newest save.
      if (await exists('#sidebar .mem-row[data-mem-project="lecture-series"]')) { await pressAt('#sidebar .mem-row[data-mem-project="lecture-series"]'); await delay(700); }
      await pressAt('#sidebar .mem-row[data-mem-domain="early-computing"][data-mem-project="exhibit-site"]');
      await until('exhibit-site', () => /exhibit-site/.test((document.querySelector('.kit-op-title') || {}).textContent || ''), null, 15000);
      await tab('now');
      return until('the newest handoff on the card', (h) => (document.querySelector('[data-prj-panel="now"]') || { textContent: '' }).textContent.includes(h), headline, 20000).then(() => true, () => false);
    };
    const banners = () => page.evaluate(() => {
      const p = document.querySelector('[data-prj-panel="now"]');
      const notes = [...(p ? p.querySelectorAll('.kit-notice') : [])].map((n) => ({ text: n.textContent.replace(/\s+/g, ' ').trim(), alert: n.getAttribute('role') === 'alert' }));
      return { red: notes.filter((n) => /did not survive/.test(n.text)), notes, quiet: !!(p && p.querySelector('[data-prj-save-noted]')), quietText: ((p && p.querySelector('[data-prj-save-noted]')) || {}).textContent || '' };
    });
    if (await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'on')) await setPro(false);

    // 1 · a NOTED save (an observation without a time: the store fills it in and says so).
    const a = saveNow({ project: 'exhibit-site', scope: 'antigravity', harness: 'antigravity', headline: 'V4161 noted save', nowState: 'All saved.', observations: ['The kiosk route works.'] });
    step('v4.16.1: the store calls the first save "noted" (nothing lost)', a.ok && a.kind === 'noted', JSON.stringify(a));
    step('v4.16.1: the noted save is the newest on the Handoffs tab', await lookAt('V4161 noted save'));
    const b1 = await banners();
    step('v4.16.1 ★ Simple: a noted save shows NO red "did not survive" banner and no quiet line', b1.red.length === 0 && !b1.notes.some((n) => n.alert) && !b1.quiet, JSON.stringify(b1));
    await shot('v4161-handoffs-noted-simple');
    await setPro(true);
    await tab('now');
    const b2 = await banners();
    // v4.18.0 (P13): the note lives in that save's reader (Pro), never on the Handoffs tab.
    step('v4.16.1 ★ Pro: still no red banner, and no normalisation line on the tab (P13: it is in the save\'s reader)', b2.red.length === 0 && !b2.quiet, JSON.stringify(b2));
    await shot('v4161-handoffs-noted-pro');
    await setPro(false);

    // 2 · the owner's save: the same note, plus one foundations-read entry the store dropped.
    const o = saveNow({ project: 'exhibit-site', scope: 'antigravity', harness: 'antigravity', headline: 'V4161 receipt save', nowState: 'All saved.', observations: ['The kiosk route works.'], foundationsRead: ['not-a-pair'] });
    step('v4.16.1: the store calls the owner-shaped save "trimmed" (its fail-safe for the dropped receipt)', o.ok && o.kind === 'trimmed', JSON.stringify(o));
    await lookAt('V4161 receipt save');
    const b3 = await banners();
    step('v4.16.1 ★ the owner-shaped save: no red banner; an info line says the handoff was saved in full', b3.red.length === 0 && b3.notes.some((n) => /saved in full/.test(n.text) && !n.alert), JSON.stringify(b3));

    // 3 · the other direction: a save whose body WAS cut short keeps the red banner.
    const l = saveNow({ project: 'exhibit-site', scope: 'antigravity', harness: 'antigravity', headline: 'V4161 lost save', nowState: 'x '.repeat(40000), observations: ['The kiosk route works.'] });
    step('v4.16.1: the store calls a cut-short body "trimmed"', l.ok && l.kind === 'trimmed', JSON.stringify(l));
    await lookAt('V4161 lost save');
    const b4 = await banners();
    step('v4.16.1 ★ a save whose content was cut short DOES show the red banner, quoting that note (not the observation note)', b4.red.length === 1 && /nowState: truncated/.test(b4.red[0].text) && !/observation time/.test(b4.red[0].text), JSON.stringify(b4));
    // Put a complete save back on top, for anything after this block.
    saveNow({ project: 'exhibit-site', scope: 'antigravity', harness: 'antigravity', headline: 'V4161 clean save', nowState: 'All saved.' });
  }
  // ═══ v4.19.0 (package U2): TASKS WITH SEVERAL PEOPLE (pictures 05 to 08c) ═══
  // The route's answers are played in the page (the real routes over the real store are test-team-pages.js's);
  // what only a browser can show is pressed here: layout, the half second, held keys, focus.
  {
    const { teamTasks, heldAnswer } = await import('./fixtures/team-v419/tasks.mjs');
    const play = async (o) => page.evaluate((ans, held) => {
      window.__teamFetch = window.__teamFetch || window.fetch; window.__answers = []; window.__tasksNow = ans;
      window.fetch = async (u, q) => {
        const url = String(u); const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
        if (/\/api\/memory\/[^/]+\/[^/]+\/tasks$/.test(url)) return json(window.__tasksNow);
        if (/\/api\/team\/.*\/held\//.test(url) && (!q || q.method !== 'POST')) return json(held);
        if (/\/api\/team\//.test(url) && q && q.method === 'POST') { window.__answers.push({ url, body: JSON.parse(q.body) }); return json({ ok: true, changed: true, sent: true, queued: false }); }
        return window.__teamFetch(u, q);
      };
      document.dispatchEvent(new CustomEvent('curator:setup-changed'));
    }, o, heldAnswer());
    const said = () => page.evaluate(() => ((document.querySelector('#reader-root') || {}).textContent || '').replace(/\s+/g, ' '));
    const closed = () => page.evaluate(() => (document.getElementById('prj-team-accept') || { getAttribute: () => null }).getAttribute('aria-disabled') === 'true');
    const sent = () => page.evaluate(() => window.__answers.length);
    await tab('now');
    await play(teamTasks({ viewer: 'ben' }));
    await until('the request', () => !!document.getElementById('prj-task-fix-T-009'), null, 10000);
    step('07a: Ben is asked once, above; his own row has it in amber', await page.evaluate(() => !!document.querySelector('[data-pn-who] #prj-tcard-T-009.is-need') && /Ana Kos asks you to do T-009 Highlight matches/.test(document.querySelector('.kit-home-needs').textContent)));
    // Enter held down from this button: the drawer opens, and the same key must not accept.
    await page.evaluate(() => document.getElementById('prj-task-fix-T-009').focus());
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await until('the request drawer', () => !!document.getElementById('prj-team-accept'), null, 8000);
    step('07b: focus is in the drawer, Accept is closed', (await active()).inReader && await closed());
    await page.evaluate(() => document.getElementById('prj-team-accept').focus());
    for (let i = 0; i < 12; i++) { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', autoRepeat: true }); await delay(80); }
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    step('07b ★ a key held down from the page never accepts, also after the half second', await sent() === 0 && !(await closed()), JSON.stringify(await page.evaluate(() => window.__answers)));
    await footCheck('the request');
    await shot('team-07b');
    // A text longer than the drawer: closed until it was read to its end.
    await esc(); await closedReader();
    const long = teamTasks({ viewer: 'ben' }); const note = Array.from({ length: 70 }, (x, i) => 'Line ' + (i + 1) + ' of a long request.').join('\n');
    long.team.asked[0].note = note; long.team.asked[0].text = '8'.repeat(64);
    await play(long); await delay(800); await pressAt('#prj-task-fix-T-009'); await delay(900);
    step('07b: a long text is not read by its first lines', await closed());
    await pressAt('#prj-team-accept'); await delay(200);
    step('07b: a press then answers, and sends nothing', await sent() === 0 && /Read the text to its end first\./.test(await said()));
    await page.evaluate(async () => { const s = document.querySelector('#reader-root .kit-drawer-scroll'); for (let y = 0; y < s.scrollHeight; y += s.clientHeight / 3) { s.scrollTop = y; await new Promise((r) => setTimeout(r, 620)); } s.scrollTop = s.scrollHeight; await new Promise((r) => setTimeout(r, 620)); });
    step('07b: scrolled through at reading pace, it opens', !(await closed()));
    // The tick brings another text while the drawer is open.
    const other = JSON.parse(JSON.stringify(long)); other.team.asked[0].note = 'Something else now.'; other.team.asked[0].text = '7'.repeat(64);
    await page.evaluate((x) => { window.__tasksNow = x; document.dispatchEvent(new CustomEvent('curator:setup-changed')); }, other);
    await until('the new text', () => /Something else now\./.test(document.querySelector('#reader-root').textContent), null, 8000);
    step('07b ★ another text closes it again and says so', await closed() && /The task changed while you were reading it\./.test(await said()) && await sent() === 0);
    await delay(900);
    await page.evaluate((x) => { window.__tasksNow = x; }, teamTasks({ viewer: 'ben', t9: 'accepted' }));
    await pressAt('#prj-team-accept');
    await until('the task in his row', () => !!document.getElementById('prj-tcard-T-009') && !document.querySelector('#reader-root .reader-panel'), null, 8000);
    const a7 = await page.evaluate(() => window.__answers[0]); const f7 = await active();
    step('07c: one answer, with the hash of the text on screen; the task is in his row and has the focus', await sent() === 1 && a7.body.text === '7'.repeat(64) && a7.body.answer === 'accepted' && f7.id === 'prj-tcard-T-009', JSON.stringify({ a7, f7 }));
    // v4.20.0 (F55): the control panel of six people, by mouse and by keyboard, beside Setup and read again.
    {
      const { teamAnswer } = await import('./fixtures/panel-v420/world.mjs');
      const six = teamAnswer({ now: Date.now() });
      await play(six);
      await until('six people', () => document.querySelectorAll('[data-pn-who]').length === 7, null, 8000);
      // A task whose column changed slides once (500 ms, tasks-wire.js createBoardFlip): that is a real change, allowed
      // by the motion rule. What must not be there is motion that stays, so it is read after the slide has ended.
      await delay(700);
      const ids = await page.evaluate(() => ({ amber: [...document.querySelectorAll('.pn-c.is-need')].map((x) => x.getAttribute('data-task')).sort().join(), side: document.querySelector('#main').scrollWidth - document.querySelector('#main').clientWidth, moving: document.getAnimations().filter((a) => a.playState === 'running' && document.querySelector('.prj-tasks').contains(a.effect && a.effect.target)).length,
        what: document.getAnimations().filter((a) => a.playState === 'running' && document.querySelector('.prj-tasks').contains(a.effect && a.effect.target)).map((a) => [a.animationName || a.transitionProperty || a.constructor.name, a.effect.target.getAttribute('class') || a.effect.target.tagName, String(a.effect.getTiming().iterations), Math.round(a.currentTime || 0)].join(':')) }));
      step('F55: amber is exactly what waits for this person; no sideways scroll; nothing moves', ids.amber === six.needsYou.slice().sort().join() && ids.side <= 1 && ids.moving === 0, JSON.stringify(ids));
      await pressAt('#prj-person-p200'); await delay(200);
      step('F55: a person: their row is open, the others are one line, focus stays', await page.evaluate(() => document.activeElement.id === 'prj-person-p200' && document.querySelectorAll('.pn-r.is-small').length === 6));
      // The same answer again, as the 30 s reading brings it: filter, focus, scroll and nodes stay.
      const kept = await page.evaluate(async () => { const m = document.querySelector('#main'); m.scrollTop = 200; const n = document.querySelector('#prj-tcard-T-024'); const top = m.scrollTop; const minute = Math.floor(Date.now() / 60000); let drawn = 0; const o = new MutationObserver((l) => { drawn += l.length; }); for (const x of document.querySelectorAll('[data-prj-board], .lv-relay')) o.observe(x, { subtree: true, childList: true, attributes: true, characterData: true }); document.dispatchEvent(new CustomEvent('curator:setup-changed')); await new Promise((r) => setTimeout(r, 900)); o.disconnect(); return { quiet: drawn === 0 || minute !== Math.floor(Date.now() / 60000), node: n === document.querySelector('#prj-tcard-T-024'), top: m.scrollTop === top, focus: document.activeElement.id, held: document.querySelector('#prj-person-p200').getAttribute('aria-pressed') }; });
      step('F55 ★ a second reading keeps the filter, the focus, the scroll and the nodes, and redraws nothing', kept.quiet && kept.node && kept.top && kept.focus === 'prj-person-p200' && kept.held === 'true', JSON.stringify(kept));
      await pressAt('#prj-tcard-T-017');
      await until('its pop-up', () => /T-017/.test((document.querySelector('#kit-drawer-title') || {}).textContent || ''), null, 8000);
      await pressAt('#kit-drawer-next'); await delay(300);
      step('F55: › goes to the next task of the filter and keeps the focus', await page.evaluate(() => /T-024/.test(document.querySelector('#kit-drawer-title').textContent) && document.activeElement.id === 'kit-drawer-next'));
      await esc(); await closedReader();
      await pressAt('#prj-show-all'); await delay(200); await pressAt('#prj-col-merged'); await delay(300);
      step('F55: a number opens its finished tasks by day', await page.evaluate(() => document.querySelectorAll('.pn-day .pn-f').length === 14));
      await shot('panel-merged');
      await pressAt('#prj-show-all'); await delay(200);
    }
    // 08c
    await play(teamTasks({ viewer: 'ana', t9: 'accepted', held: true, waiting: true }));
    await until('the held change', () => !!document.querySelector('[data-prj-act="team-held"]'), null, 8000);
    step('05: everybody has a row with the time of their facts, and GitHub’s confirmation is one quiet line', await page.evaluate(() => document.querySelectorAll('[data-pn-who] .pn-p small').length >= 3 && /as of/.test(document.querySelector('[data-pn-who="p200"]').textContent) && document.querySelectorAll('.prj-team-line').length === 1 && /Cara: waiting for GitHub to confirm/.test(document.querySelector('.prj-tasks').textContent)));
    await shot('team-08c');
    await pressAt('[data-prj-act="team-held"]');
    await until('the comparison', () => !!document.querySelector('#reader-root .prj-held'), null, 8000); await delay(800);
    step('08c: whose line is whose, two choices, no violet', /Cara’s change/.test(await said()) && /Ben’s own/.test(await said()) && await page.evaluate(() => !document.querySelector('#reader-root .btn-primary')));
    await shot('team-08c-drawer');
    // The message about the press before still stands: never over this drawer's own buttons.
    { const clear = [];
      for (const w of [375, 900, 1440]) { await page.setViewport(w, 900, 1); await delay(300);
        clear.push(await page.evaluate((ww) => { const bs = [...document.querySelectorAll('#reader-root .kit-drawer-foot button')]; const t = document.querySelector('.cur-toast');
          return { w: ww, toast: !!t, buttons: bs.length, hit: bs.filter((b) => { const r = b.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h === b || b.contains(h); }).length, whole: !!t && t.getBoundingClientRect().left >= 0 && t.getBoundingClientRect().top >= 0 }; }, w)); }
      step('08c: a message still on screen covers none of the drawer’s buttons, at 375, 900 and 1440', clear.every((c) => c.toast && c.whole && c.buttons > 0 && c.hit === c.buttons), JSON.stringify(clear)); }
    await pressAt('#prj-team-decline'); await closedReader();
    step('08c: Keep ignoring it is sent; focus never falls on the page itself', (await page.evaluate(() => window.__answers.at(-1).body.use)) === false && !(await active()).body);
    for (const w of [900, 375]) { await page.setViewport(w, 900, 1); await delay(300); step('05 at ' + w + ' px: nothing scrolls sideways', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); }
    await page.setViewport(1440, 900, 1);
    await page.evaluate(() => { window.fetch = window.__teamFetch; document.dispatchEvent(new CustomEvent('curator:setup-changed')); });
  }
  { const moved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('e2e-moved') || '[]'));
    // Each part above the tabs as "name height words": only a part whose HEIGHT changed can have moved them.
    const size = (t) => t.split(' ').slice(0, 2).join(' ');
    const named = (x, a, c) => x[a].above.filter((t) => !x[c].above.some((u) => size(u) === size(t)) && !/^kit-op-(body|tabs)/.test(t));
    const late = moved.filter((x) => { const what = [...named(x, 'to', 'from'), ...named(x, 'from', 'to')]; return !(x.ms < 1000 && what.length > 0 && what.every((t) => /^kit-op-status/.test(t))); });
    const kinds = {};
    for (const x of late) { const k = `${x.to.w} px, ${x.to.y - x.from.y} px down: ` + (x.to.above.filter((t) => !x.from.above.includes(t) && !/^kit-op-(body|tabs)/.test(t)).join(' | ') || '(nothing named)') + ' WAS ' + x.from.above.filter((t) => !x.to.above.includes(t) && !/^kit-op-(body|tabs)/.test(t)).join(' | '); (kinds[k] = kinds[k] || []).push(x.ms); }
    step('every load: once the project’s tabs are drawn, nothing that lands above them moves them', late.length === 0, late.length + ' times, named below (' + (moved.length - late.length) + ' were the sentence finding its words)');
    for (const [k, v] of Object.entries(kinds)) console.log('      ' + v.length + ' × ' + k.slice(0, 420) + ' at ' + v.slice(0, 5).join(', ') + ' ms');
    for (const x of late.slice(0, 4)) console.log('      at ' + x.ms + ' ms: ' + x.from.seen + ' → ' + x.to.seen); }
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
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-projects: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
