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
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';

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
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });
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
  const setPro = async (on) => {
    await page.evaluate(async (v) => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v ? 'pro' : 'simple' }) }); }, on);
    await page.evaluate(() => location.reload());
    await until('the page after a mode change', (want) => document.documentElement.getAttribute('data-pro') === want && !!document.querySelector('.prj-page [role="tablist"]'), on ? 'on' : 'off', 30000);
    await delay(600);
  };
  const tab = async (id) => {
    await pressAt('#prj-tab-' + id);
    await until('tab ' + id, (t) => !!document.querySelector('[data-prj-panel="' + t + '"]'), id);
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
      + ' · Saved: ' + at + ' · Harness: ' + harness + ' · Model: claude-opus-5-5 · Curator: 4.3.0_\n\n## Where things stand\n\nBODY ' + headline + '\n');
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

  await until('Projects › exhibit-site', () => !!document.querySelector('.prj-page [role="tablist"]') && !!document.querySelector('.kit-op-status'), null, 40000);
  await until('the setup check', () => !!document.querySelector('#prj-tab-agents .kit-tab-count, #prj-tab-agents .kit-count'), null, 30000);
  await delay(800);

  // ── 1. Simple, 1440 px, dark ──────────────────────────────────────────────
  step('opens in Simple (Pro off) with the rail word "Projects"', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off'
    && /Projects/.test(document.querySelector('[data-view="memory"], .rail [aria-current="page"]') ? document.querySelector('[data-view="memory"], .rail [aria-current="page"]').textContent : document.body.textContent)));
  const tabsOf = () => page.evaluate(() => [...document.querySelectorAll('[data-kit-tab]')].map((b) => b.getAttribute('data-kit-tab') + ':' + (b.querySelector('.kit-tab-label') || b).textContent.trim()));
  const simpleTabs = await tabsOf();
  step('Simple draws three tabs: Now · Agent harnesses · Starting kit', JSON.stringify(simpleTabs) === '["now:Now","agents:Agent harnesses","kit:Starting kit"]', simpleTabs);
  // RE-POINTED (6.1 fix round, S2): "resumes" is a harness's state on this
  // computer — the sentence names the harnesses "Who resumes from it" marks
  // Resumes, or says the newest note and that none is ready yet.
  step('the title is the project\'s name; the sentence agrees with "Who resumes from it" (one meaning of "resumes")', await page.evaluate(() => {
    const t = document.querySelector('.kit-op-status').textContent;
    const ready = [...document.querySelectorAll('.kit-band-aside-item')].filter((li) => /Resumes/.test(li.textContent)).map((li) => li.querySelector('.kit-band-aside-name').textContent.trim());
    const m = /^([^.]+?) resumes? from .+’s note/.exec(t);
    const said = m ? m[1].split(/, | and /) : [];
    return document.querySelector('.kit-op-title').textContent === 'exhibit-site'
      && (ready.length ? JSON.stringify(said.sort()) === JSON.stringify(ready.sort()) : /^The newest note is .+’s/.test(t) && /is ready to resume from it yet/.test(t));
  }), await page.evaluate(() => document.querySelector('.kit-op-status').textContent));
  await tab('now');
  step('Now: the five bands in order (header · glance · needs you · tabs · record · quiet line)', bandsInOrder(await bands()), JSON.stringify(await bands()));
  step('Now\'s glance: the RELAY with its text alternative, and "Who resumes from it · this ‹computer›" beside it', await page.evaluate(() => {
    const g = document.querySelector('.kit-band-glance'); if (!g) return false;
    return !!g.querySelector('[data-viz="relay"]') && (g.querySelector('.kit-viz-alt') || {}).textContent.length > 20
      && /Who resumes from it · this /.test((g.querySelector('.kit-band-aside') || {}).textContent || '') && g.querySelectorAll('.kit-band-aside-item').length >= 1
      && [...g.querySelectorAll('.kit-band-aside-item')].every((li) => !!li.querySelector('.kit-mk'));
  }), await page.evaluate(() => ((document.querySelector('.kit-band-aside') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 200)));
  {
    const p = await primaries();
    step('ONE primary on the page: the needs-you band\'s first fix while something needs you, else "Connect an agent harness"',
      p.n === 1 && (p.needs ? p.inBand && !p.connectPrimary : p.connectPrimary) && /Connect an agent harness/.test(p.connectText), JSON.stringify(p));
    if (p.needs) step('…every needs-you item says its reason first and carries exactly ONE fix', await page.evaluate(() => [...document.querySelectorAll('.kit-band-need')].every((li) =>
      (li.querySelector('.kit-band-need-reason') || {}).textContent.length > 5 && li.querySelectorAll('.kit-band-need-fix button, .kit-band-need-fix a').length === 1)));
  }
  { const v = await relayInView(); step('F2: Simple › Now at 1440: the relay\'s latest node is inside its cell (the newest end in view)', v.ok, JSON.stringify(v)); }
  step('Now shows the latest note on the page, in its columns', await page.evaluate(() => !!document.querySelector('.prj-latest-title') && ((document.querySelector('.prj-latest-cols') || {}).textContent || '').length > 40));
  step('one quiet "More in Pro" line, and no PRO label anywhere', await page.evaluate(() => (document.querySelector('.kit-band-quiet') || {}).textContent.includes('More in Pro')
    && document.querySelectorAll('.prj-page .kit-band-quiet').length === 1 && !document.querySelector('.prj-page [data-pro-mark], .prj-page [data-pro-drawn], .prj-page [data-detail="pro"]')));
  step('no "How this works" / "Learn more" word marks; the ⓘ is a glyph', await page.evaluate(() => !/How this works|Learn more/.test(document.querySelector('.prj-page').textContent)));
  await shot('simple-now-dark');
  // The Simple note reader says the agent and the computer in plain words.
  await pressAt('[data-prj-act="open-note"]');
  await until('the note reader', () => !!document.querySelector('#reader-root .mem-reader-doc'), null, 10000);
  await delay(300);
  step('Simple: the note reader shows no raw "handoff:" / "machine:" metadata and no backlinks', await page.evaluate(() => {
    const t = document.getElementById('reader-root').innerText;
    return !/handoff:|machine:/i.test(t) && !/backlinks/i.test(t); }), await page.evaluate(() => document.getElementById('reader-root').innerText.slice(0, 200).replace(/\s+/g, ' ')));
  await esc(); await closedReader(); await delay(300);
  // The Record band: folded by default; the user's open survives a repaint.
  step('the Record band is last and folded by default', await page.evaluate(() => { const d = document.querySelector('.kit-band-record details'); return !!d && !d.open; }));
  await pressAt('.kit-band-record details > summary');
  await delay(300);
  agentSave('claude-code', 'A SAVE WHILE THE RECORD IS OPEN');
  await wake();
  await until('the repaint after a save', () => /A SAVE WHILE THE RECORD IS OPEN/.test(document.querySelector('.prj-page').textContent), null, 15000).catch(() => null);
  await delay(600);
  step('…opened by a press, it STAYS open across a background repaint', await page.evaluate(() => { const d = document.querySelector('.kit-band-record details'); return !!d && d.open; }));
  step('…and holds this work-stream\'s journal', await page.evaluate(() => !!document.querySelector('.kit-band-record [data-kit-table="prj-journal"]')));
  await pressAt('.kit-band-record details > summary');
  await delay(300);

  // Tabs by keyboard: focus the selected tab, → moves AND selects.
  await page.evaluate(() => document.getElementById('prj-tab-now').focus());
  await key('ArrowRight', 'ArrowRight', 39);
  await until('Agent harnesses by keyboard', () => !!document.querySelector('[data-prj-panel="agents"]'));
  await delay(300);
  const a1 = await active();
  step('→ on the tab strip selects Agent harnesses and keeps focus on its tab (never body)', a1 && a1.tab === 'agents' && !a1.body, JSON.stringify(a1));
  step('Agent harnesses: the five bands in order', bandsInOrder(await bands()), JSON.stringify(await bands()));
  step('…the glance is the READINESS GRID (this computer first) with its text alternative', await page.evaluate(() => {
    // The grid IS a table: its caption and its cells' words are the text.
    const g = document.querySelector('.kit-band-glance [data-viz="grid"]'); return !!g && !!g.querySelector('table caption') && g.textContent.replace(/\s+/g, ' ').length > 40
      && /This /.test((g.querySelector('thead') || g).textContent); }));
  const rowsInfo = () => page.evaluate(() => [...document.querySelectorAll('[data-prj-panel="agents"] .kit-row[data-kit-row^="harness:"]')].map((r) => ({
    id: r.getAttribute('data-kit-row'), title: ((r.querySelector('.kit-row-title') || {}).textContent || '').trim(),
    meta: ((r.querySelector('.kit-row-meta') || {}).textContent || '').trim(), buttons: r.querySelectorAll('.kit-row-act').length,
    word: ((r.querySelector('.kit-mk') || {}).textContent || '').trim(), needs: !!r.querySelector('.kit-mk-needs-you') })));
  const rows = await rowsInfo();
  step('…one row per agent harness, each with its marker in words and at most ONE button', rows.length >= 2 && rows.every((r) => r.word && r.buttons <= 1), JSON.stringify(rows).slice(0, 500));
  step('…a row that needs you carries no button (its fix is the band\'s: a fix appears once)', rows.filter((r) => r.needs).every((r) => r.buttons === 0), JSON.stringify(rows.filter((r) => r.needs)));
  step('…every row that is not Ready says WHY first, never a bare count (owner P-2)', rows.filter((r) => !/Resumes/.test(r.word)).every((r) => r.meta.length > 10 && !/^\d+ (steps? left|to fix)\b/.test(r.meta)), JSON.stringify(rows.map((r) => [r.word, r.meta])));
  step('…the instructions row is there, with Copy the instructions', await page.evaluate(() => !!document.querySelector('[data-prj-panel="agents"] [data-kit-row="instructions"] [data-setup-act="copy-block"]')));
  await shot('simple-agents-dark');

  // ── the harness DRAWER ──
  const first = rows[0];
  const firstTool = first.id.slice('harness:'.length);
  const rowSel = '[data-prj-panel="agents"] .kit-row[data-kit-row="' + first.id + '"]';
  await pressAt(rowSel, '.kit-row-chev');
  await until('the harness drawer', () => !!document.querySelector('#reader-root .kit-drawer-panel #kit-drawer-title'), null, 10000);
  await delay(400);
  {
    const d = await drawerOpen();
    step('the row\'s chevron opens the harness DRAWER: role=dialog, named by the harness', !!d && d.role === 'dialog' && d.drawer && d.label === first.title && d.title === first.title, JSON.stringify(d));
    step('…focus moves INTO the drawer, on its title', (await active()).id === 'kit-drawer-title', JSON.stringify(await active()));
    step('…it holds the checklist (three things and one save) and "Open this project in ‹harness›"', await page.evaluate(() => !!document.querySelector('#reader-root .kit-cl')
      && /Open this project in /.test(document.getElementById('reader-root').textContent) && /On your other computers/.test(document.getElementById('reader-root').textContent)));
    await shot('drawer-simple-dark');
    step('…Tab, pressed 25 times, never leaves the drawer', await tabStaysInside(25, false));
    step('…nor does Shift+Tab, pressed 10 times', await tabStaysInside(10, true));
    await esc(); await closedReader(); await delay(300);
    step('Esc closes it and focus returns to the row (#mem-setup-tool-…)', (await active()).id === 'mem-setup-tool-' + firstTool, JSON.stringify(await active()));
    await pressAt(rowSel, '.kit-row-chev');
    await until('the harness drawer again', () => !!document.querySelector('#reader-root .kit-drawer-panel #kit-drawer-title'), null, 10000);
    await delay(300);
    await pressAt('#reader-root [data-drawer-close]');
    await closedReader(); await delay(300);
    step('the footer\'s Close does the same: closed, focus on the row', (await active()).id === 'mem-setup-tool-' + firstTool && !(await drawerOpen()), JSON.stringify(await active()));
  }

  // ── the connect drawer ──
  await pressAt('#prj-connect');
  await until('the connect drawer', () => !!document.querySelector('#reader-root .prj-connect'), null, 10000);
  await delay(400);
  {
    const d = await drawerOpen();
    step('"Connect an agent harness" opens ONE flow in a drawer named by it: pick → this computer → this project',
      !!d && d.role === 'dialog' && d.label === 'Connect an agent harness' && await page.evaluate(() =>
        document.querySelectorAll('#reader-root .prj-connect [data-viz="steps"] li').length === 3 && document.querySelectorAll('#reader-root .prj-connect .kit-row').length >= 2), JSON.stringify(d));
    step('…focus is inside the drawer (never body)', (await active()).inReader, JSON.stringify(await active()));
    step('…and it says what is true: it sets it up where it can, otherwise shows what to paste', await page.evaluate(() =>
      /sets it up for you where it can; otherwise it shows exactly what to paste/.test(document.querySelector('#reader-root .prj-connect').textContent)));
    const before = await page.evaluate(() => ((document.querySelector('#prj-tab-agents .kit-tab-count, #prj-tab-agents .kit-count') || {}).textContent || ''));
    const picked = await page.evaluate(() => { const r = [...document.querySelectorAll('#reader-root [data-kit-row-open^="connect:"]')].find((b) => /Not set up for this project yet/.test(b.closest('.kit-row').textContent)); return r ? r.getAttribute('data-kit-row-open') : null; });
    if (picked) {
      await pressAt('#reader-root [data-kit-row-open="' + picked + '"]');
      await until('the picked agent harness', () => !!document.querySelector('#reader-root [data-prj-connect="back"]'), null, 10000);
      await delay(800);
      step('a picked agent harness\'s flow: "On this computer" then "For this project", and a Done', await page.evaluate(() => {
        const parts = [...document.querySelectorAll('#reader-root .prj-connect .kit-drawer-sec > .kit-drawer-eyebrow')].map((h) => h.textContent);
        return parts[0] === 'On this computer' && parts.includes('For this project') && !!document.querySelector('#reader-root [data-prj-connect="done"]'); }));
      await pressAt('#reader-root [data-prj-connect="back"]');
      await delay(800);
      step('Back leaves the project\'s list of agent harnesses unchanged (e2e m14)', await page.evaluate(() => ((document.querySelector('#prj-tab-agents .kit-tab-count, #prj-tab-agents .kit-count') || {}).textContent || '')) === before, picked);
    }
    await esc(); await closedReader(); await delay(400);
    step('Esc closes the connect drawer and returns focus to #prj-connect', (await active()).id === 'prj-connect', JSON.stringify(await active()));
  }

  // ── Starting kit and the Reading budget drawer ──
  await tab('kit');
  step('Starting kit: the bands in order; Brief · Documents · Knowledge · Reading budget rows; the stack bar', bandsInOrder(await bands()) && await page.evaluate(() =>
    ['kit:brief', 'kit:documents', 'kit:knowledge', 'kit:budget'].every((id) => !!document.querySelector('[data-prj-panel="kit"] [data-kit-row="' + id + '"]'))
    && !!document.querySelector('.kit-band-glance [data-viz]')));
  await shot('simple-kit-dark');
  await pressAt('[data-prj-panel="kit"] [data-kit-row="kit:budget"]', '.kit-row-chev');
  await until('the budget drawer', () => !!document.querySelector('#reader-root .kit-drawer-panel #kit-drawer-title'), null, 10000);
  await delay(400);
  step('the Reading budget row opens its drawer (named "Reading budget"), focus on its title', (await drawerOpen() || {}).label === 'Reading budget' && (await active()).id === 'kit-drawer-title', JSON.stringify(await drawerOpen()));
  await esc(); await closedReader(); await delay(300);
  step('…Esc returns focus to the Reading budget row', (await active()).id === 'prj-kit-budget', JSON.stringify(await active()));
  await pressAt('[data-prj-panel="kit"] [data-kit-row="kit:brief"] [data-prj-act="brief-edit"]');
  await until('the brief editor', () => !!document.getElementById('mem-brief-text'), null, 8000).catch(() => null);
  step('Edit on the Brief row opens today\'s editor, focus in the text', (await active()).id === 'mem-brief-text', JSON.stringify(await active())
    + ' ' + await page.evaluate(() => { const r = document.getElementById('reader-root'); return 'reader:' + (r ? r.textContent.slice(0, 80) : '') + ' panel:' + ((document.querySelector('[data-prj-panel]') || {}).getAttribute ? document.querySelector('[data-prj-panel]').getAttribute('data-prj-panel') : '') + ' edits:' + document.querySelectorAll('[data-prj-act="brief-edit"]').length; }));
  if (await exists('#mem-brief-cancel')) await pressAt('#mem-brief-cancel');
  await delay(300);

  // ── 2. Pro, 1440 px, dark ─────────────────────────────────────────────────
  await setPro(true);
  const proTabs = await tabsOf();
  step('Pro draws the SAME three tabs (History, Budget, Computers are retired)', JSON.stringify(proTabs) === JSON.stringify(simpleTabs), proTabs);
  step('Pro: no PRO label on the page', await page.evaluate(() => !document.querySelector('.prj-page [data-pro-mark], .prj-page [data-pro-drawn]')));
  await tab('now');
  step('Pro › Now: the glance adds ≤ 3 figures, on their own row under the relay and its aside (F2)', await page.evaluate(() => { const n = document.querySelectorAll('.kit-band-glance .kit-band-figrow .kit-band-fig').length; return n >= 1 && n <= 3; }));
  { const v = await relayInView(); step('F2: Pro › Now at 1440: the relay\'s latest node is inside its cell, and the aside\'s names are whole (never "Claude …")', v.ok && v.namesWhole, JSON.stringify(v)); }
  { const p = await primaries(); step('Pro › Now: still ONE primary, by the same rule', p.n === 1 && (p.needs ? p.inBand : p.connectPrimary), JSON.stringify(p)); }
  await pressAt('.kit-band-record details > summary');
  await delay(400);
  step('Pro › Now: the Record band holds the journal AND every note of every work-stream (v4.x History)', await page.evaluate(() =>
    !!document.querySelector('.kit-band-record [data-kit-table="prj-journal"]') && !!document.querySelector('.kit-band-record [data-kit-table="prj-history"]')));
  await pressAt('.kit-band-record details > summary');
  await delay(300);
  await shot('pro-now-dark');
  await tab('agents');
  step('Pro › Agent harnesses: the glance figures and the Rows / Table switch', await page.evaluate(() => document.querySelectorAll('.kit-band-glance .kit-band-fig').length >= 1
    && !!document.querySelector('[data-kit-segmented="prj-agents-view"] [data-kit-seg="rows"]') && !!document.querySelector('[data-kit-segmented="prj-agents-view"] [data-kit-seg="table"]')
    && !document.querySelector('[data-kit-seg="all"], [data-kit-seg="here"]')));
  await shot('pro-agents-dark');
  await pressAt('[data-kit-segmented="prj-agents-view"] [data-kit-seg="table"]');
  await until('the table', () => !!document.querySelector('[data-kit-table="prj-agents"] table'), null, 8000).catch(() => null);
  await delay(400);
  {
    const fit = await page.evaluate(() => {
      const t = document.querySelector('[data-kit-table="prj-agents"] table'); const panel = document.querySelector('[data-prj-panel="agents"]');
      if (!t || !panel) return null;
      const pr = panel.getBoundingClientRect(); const ths = [...t.querySelectorAll('th')];
      const reason = ths.find((h) => /^Reason/.test(h.textContent.trim()));
      return { rows: t.querySelectorAll('tbody tr').length, computers: [...t.querySelectorAll('tbody tr')].every((r) => r.querySelectorAll('td').length > 2),
        last: Math.round(ths[ths.length - 1].getBoundingClientRect().right), panelRight: Math.round(pr.right),
        reasonW: reason ? Math.round(reason.getBoundingClientRect().width) : 0, subs: t.querySelectorAll('.kit-th-sub').length,
        focus: document.activeElement && document.activeElement.getAttribute('data-kit-seg') };
    });
    step('Pro › Table: one table over ALL computers; every column fits at 1440; Reason readable; the routes under the names; focus on the switch',
      !!fit && fit.rows >= 2 && fit.last <= fit.panelRight + 1 && fit.reasonW >= 180 && fit.subs >= 5 && fit.focus === 'table', JSON.stringify(fit));
    await shot('pro-agents-table-dark');
  }
  await pressAt('[data-kit-segmented="prj-agents-view"] [data-kit-seg="rows"]');
  await delay(500);
  // The harness drawer in Pro: the facts too.
  await pressAt(rowSel, '.kit-row-chev');
  await until('the harness drawer (Pro)', () => !!document.querySelector('#reader-root .kit-drawer-panel #kit-drawer-title'), null, 10000);
  await delay(400);
  step('Pro: the harness drawer adds its Facts', await page.evaluate(() => /Facts/.test(document.getElementById('reader-root').textContent) && !!document.querySelector('#reader-root .kit-drawer-facts')));
  await shot('drawer-pro-dark');
  {
    // Check again with a drawer open: it follows the new reading in place, and
    // the "Every step, in full" fold stays as the user left it.
    await page.evaluate(() => { const f = document.querySelector('#reader-root [data-fold-key="prj-drawer-steps"]'); if (f) f.open = true; });
    await esc(); await closedReader(); await delay(300);
    await pressAt(rowSel, '.kit-row-chev');
    await until('the harness drawer (Pro) again', () => !!document.querySelector('#reader-root .kit-drawer-panel #kit-drawer-title'), null, 10000);
    await page.evaluate(() => { const b = document.querySelector('[data-prj-panel="agents"] [data-setup-act="check"]'); if (b) b.click(); });
    await until('the re-check to land', () => !document.querySelector('[data-prj-panel="agents"] [data-setup-act="check"][disabled]'), null, 15000).catch(() => null);
    await delay(1000);
    step('a re-check with the drawer open: the drawer stays open, focus inside it (never body)', !!(await drawerOpen()) && (await active()).inReader, JSON.stringify(await active()));
    await esc(); await closedReader(); await delay(300);
  }
  {
    // Pro's add menu leads to the ONE connect drawer.
    const before = await page.evaluate(() => ((document.querySelector('#prj-tab-agents .kit-tab-count, #prj-tab-agents .kit-count') || {}).textContent || ''));
    if (await exists('#mem-setup-add')) {
      await pressAt('#mem-setup-add');
      await until('the Add menu', () => [...document.querySelectorAll('[role="option"]')].some((o) => /Cursor/.test(o.textContent || '')), null, 8000);
      await page.evaluate(() => { const o = [...document.querySelectorAll('[role="option"]')].find((x) => /Cursor/.test(x.textContent || '')); if (o) o.setAttribute('data-e2e-pick', '1'); });
      await pressAt('[data-e2e-pick="1"]');
      await until('the connect drawer at Cursor', () => /Cursor/.test((document.querySelector('#reader-root #prj-connect-h') || {}).textContent || ''), null, 15000);
      await delay(600);
      step('Pro\'s add menu opens the ONE connect drawer at that agent harness, focus inside it', (await active()).inReader, JSON.stringify(await active()));
      await pressAt('#reader-root [data-prj-connect="back"]');
      await delay(1200);
      await esc(); await closedReader(); await delay(600);
      step('…and backing out leaves the list unchanged (it is added only when you go ahead)',
        await page.evaluate(() => ((document.querySelector('#prj-tab-agents .kit-tab-count, #prj-tab-agents .kit-count') || {}).textContent || '')) === before, before);
    } else step('Pro keeps the add menu on the Agent harnesses tab', false);
  }

  // ── 3. light theme ──────────────────────────────────────────────────────
  await setTheme('light');
  await delay(300);
  await tab('now'); await shot('pro-now-light');
  await tab('agents'); await shot('pro-agents-light');
  await setPro(false);
  await setTheme('light');
  await tab('now'); await shot('simple-now-light');
  await tab('agents'); await shot('simple-agents-light');
  await tab('kit'); await shot('simple-kit-light');

  // ── 4. 375 px ─────────────────────────────────────────────────────────────
  await setTheme('dark');
  await page.setViewport(375, 812, 1);
  await delay(500);
  step('375 px: the tab strip stays on one line (it scrolls, never wraps)', await page.evaluate(() => {
    const tabsEl = document.querySelector('.kit-tabs'); const tops = [...tabsEl.querySelectorAll('.kit-tab')].map((t) => Math.round(t.getBoundingClientRect().top));
    return new Set(tops).size === 1; }));
  for (const pro of [false, true]) {
    if (pro) await setPro(true);
    for (const id of ['now', 'agents', 'kit']) {
      await tab(id);
      step('375 px, ' + (pro ? 'Pro' : 'Simple') + ' › ' + id + ': no sideways scroll', await noSideways(), await page.evaluate(() => {
        const m = document.querySelector('main.main') || document.scrollingElement;
        const mr = m.getBoundingClientRect().right;
        const clipped = (e) => { for (let p = e.parentElement; p && p !== m; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o !== 'visible') return true; } return false; };
        const wide = [...m.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > mr + 0.5 && e.getBoundingClientRect().width > 0
          && (!e.parentElement || e.parentElement.getBoundingClientRect().right <= mr + 0.5))
          .slice(0, 6)
          .map((e) => e.tagName + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).split(' ').slice(0, 2).join('.') + ' r=' + Math.round(e.getBoundingClientRect().right) + ' w=' + Math.round(e.getBoundingClientRect().width));
        // Which subtree, hidden, takes the sideways scroll away?
        const culprits = [];
        const walk = (el, depth) => {
          for (const c of el.children) {
            const prev = c.style.display; c.style.display = 'none';
            const fixed = m.scrollWidth <= m.clientWidth + 1;
            c.style.display = prev;
            if (fixed) { culprits.push(c.tagName + '.' + String(c.className && c.className.baseVal !== undefined ? c.className.baseVal : c.className).split(' ').slice(0, 2).join('.')); if (depth < 7) walk(c, depth + 1); return; }
          }
        };
        walk(m, 0);
        return 'main ' + m.scrollWidth + '/' + m.clientWidth + ' doc ' + document.documentElement.scrollWidth + ' · ' + wide.join(' | ') + ' · culprit path: ' + culprits.join(' > ');
      }));
      if (id === 'now') { const v = await relayInView(); step('F2: 375 px, ' + (pro ? 'Pro' : 'Simple') + ' › Now: the relay opens at its newest end (the latest node in view)', v.ok, JSON.stringify(v)); }
      if (id === 'now') {
        // m11: the note's Delete is never cut by its card at phone width.
        const del = await page.evaluate(() => { const b = document.querySelector('[data-prj-panel="now"] [data-ws-delete]'); const c = b && b.closest('.prj-card');
          if (!b || !c) return { ok: true, none: true }; const r = b.getBoundingClientRect(); const k = c.getBoundingClientRect(); return { ok: r.right <= k.right + 0.5 && r.left >= k.left - 0.5, b: [Math.round(r.left), Math.round(r.right)], card: [Math.round(k.left), Math.round(k.right)] }; });
        step('m11: 375 px, ' + (pro ? 'Pro' : 'Simple') + ' › Now: "Delete the notes saved as …" fits inside its card', del.ok, JSON.stringify(del));
      }
      await shot((pro ? 'pro-' : 'simple-') + id + '-375');
    }
    // A drawer at phone width: inside the screen, no sideways scroll.
    await tab('agents');
    await pressAt(rowSel, '.kit-row-chev');
    await until('the harness drawer at 375', () => !!document.querySelector('#reader-root .kit-drawer-panel #kit-drawer-title'), null, 10000);
    await delay(400);
    step('375 px, ' + (pro ? 'Pro' : 'Simple') + ': the harness drawer fits the screen', await page.evaluate(() => {
      const p = document.querySelector('#reader-root .reader-panel'); const r = p.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }));
    await shot('drawer-' + (pro ? 'pro' : 'simple') + '-375');
    await esc(); await closedReader(); await delay(300);
  }
  await page.setViewport(1440, 1000, 1);
  await setPro(false);

  // ── 5. the must-fix behaviours, in Simple (AFTER the acceptance shots:
  //       these steps write saves and change settings) ──
  await tab('agents');
  // Check again keeps focus on itself.
  await pressAt('[data-prj-panel="agents"] [data-setup-act="check"]');
  await delay(2500);
  step('after Check again, focus is on Check again (never body)', (await active()).act === 'check', JSON.stringify(await active()));
  // A background paint never shuts an open menu, never takes a field.
  await pressAt('#prj-more');
  await until('the ··· menu', () => document.getElementById('prj-more').getAttribute('aria-expanded') === 'true');
  agentSave('claude-code', 'A SAVE WHILE THE MENU IS OPEN');
  await wake();
  await delay(3000);
  step('a background refresh does NOT close an open menu (···)', await page.evaluate(() => document.getElementById('prj-more').getAttribute('aria-expanded') === 'true'));
  await pressAt('#prj-more');   // the trigger toggles the menu shut
  await until('the menu to close', () => document.getElementById('prj-more').getAttribute('aria-expanded') !== 'true', null, 4000).catch(() => null);
  await until('the deferred paint after the menu closes', () => /just now/.test(document.querySelector('.kit-op-status').textContent), null, 15000).catch(() => null);
  step('...and the deferred paint lands once it closes', await page.evaluate(() => /just now/.test(document.querySelector('.kit-op-status').textContent)),
    await page.evaluate(() => document.querySelector('.kit-op-status').textContent));
  // RE-POINTED (6.1 fix round, S3): with a harness held back by it, the
  // folder not set is ONE needs-you item (its fix "Set the folder…"), and the
  // tab's optional prompt is not said a second time.
  if (await exists('.kit-band-need [data-setup-act="choose-repo"]')) {
    step('S3: the folder not set is ONE needs-you item, "This project’s folder is not set on this …", with "Set the folder…"', await page.evaluate(() => {
      const items = [...document.querySelectorAll('.kit-band-need')];
      const f = items.filter((li) => /This project’s folder is not set on this/.test(li.textContent));
      return f.length === 1 && /Set the folder…/.test(f[0].querySelector('.kit-band-need-fix').textContent)
        && !items.some((li) => li !== f[0] && /Set this project’s folder/.test(li.textContent))
        && ![...document.querySelectorAll('[data-prj-panel="agents"] .kit-notice')].some((n) => /If this project has a folder on this/.test(n.textContent));
    }), await page.evaluate(() => [...document.querySelectorAll('.kit-band-need')].map((li) => li.textContent.replace(/\s+/g, ' ').slice(0, 90)).join(' | ')));
    await pressAt('.kit-band-need [data-setup-act="choose-repo"]');
    await until('the folder field', () => !!document.getElementById('mem-setup-repo-input'), null, 5000).catch(() => null);
    await page.evaluate(() => { const f = document.getElementById('mem-setup-repo-input'); if (f) { f.focus(); f.value = '/tmp/typing-here'; } });
    agentSave('claude-code', 'A SAVE WHILE TYPING');
    await wake();
    await delay(3000);
    step('a background refresh never takes focus from a field the user is in', await page.evaluate(() =>
      document.activeElement && document.activeElement.id === 'mem-setup-repo-input' && document.activeElement.value === '/tmp/typing-here'),
      await page.evaluate(() => JSON.stringify({ a: document.activeElement && (document.activeElement.id || document.activeElement.tagName), f: !!document.getElementById('mem-setup-repo-input') })));
    await page.evaluate(() => { const f = document.getElementById('mem-setup-repo-input'); if (f) f.blur(); });
    await delay(1200);
  } else step('S3: the folder not set is a needs-you item with "Set the folder…" before a folder is set', false);
  // Audit B1: a NEW work-stream saved after mount becomes the Now note.
  await tab('now');
  agentSave('session-after-mount', 'A NEW WORK-STREAM AFTER MOUNT');
  await wake();
  await until('the new work-stream on Now', () => /A NEW WORK-STREAM AFTER MOUNT/.test((document.querySelector('[data-prj-panel="now"] .prj-latest') || {}).textContent || ''), null, 15000).catch(() => null);
  step('B1: a work-stream added after mount is fetched and shown on Now (never stuck on "Reading the note…")', await page.evaluate(() =>
    /A NEW WORK-STREAM AFTER MOUNT/.test((document.querySelector('[data-prj-panel="now"] .prj-latest') || {}).textContent || '') && !document.querySelector('[data-prj-panel="now"] .prj-latest [aria-busy="true"]')));
  // e2e M7: delete says whose notes, the card is AT the press and in view, Keep it returns focus.
  const delLabel = await page.evaluate(() => ((document.querySelector('[data-prj-panel="now"] [data-ws-delete]') || {}).textContent || '').trim());
  step('the note\'s delete names the notes it deletes, never one agent', /^Delete the notes saved as “[^”]+”…$/.test(delLabel) && !/’s notes/.test(delLabel), delLabel);
  await pressAt('[data-prj-panel="now"] [data-ws-delete]');
  await until('the delete card', () => !!document.querySelector('.mem-wsdel-card') && !document.querySelector('.mem-wsdel-card [disabled]#mem-ws-del-no'), null, 8000);
  await delay(600);
  step('the confirm card renders AT the note (before Other work-streams) and is in view, its field focused', await page.evaluate(() => {
    const card = document.querySelector('.mem-wsdel-card'); const others = [...document.querySelectorAll('.prj-eyebrow')].find((h) => /Other work-streams/.test(h.textContent));
    const r = card.getBoundingClientRect();
    return (!others || (card.compareDocumentPosition(others) & Node.DOCUMENT_POSITION_FOLLOWING)) && r.top < innerHeight && r.bottom > 0
      && document.activeElement && document.activeElement.id === 'mem-ws-del-input';
  }));
  step('...and shows the name to type as visible text', await page.evaluate(() => !!document.querySelector('.mem-wsdel-card code.mem-wsdel-name')));
  step('...and says who saved them, by agent and computer', await page.evaluate(() => /^Saved by .+ \(.+\)\.$/.test(((document.querySelector('.mem-wsdel-card .mem-wsdel-savedby') || {}).textContent || '').trim())),
    await page.evaluate(() => (document.querySelector('.mem-wsdel-card .mem-wsdel-savedby') || {}).textContent || 'none'));
  await pressAt('#mem-ws-del-no');
  await delay(500);
  step('Keep it puts focus back on the Delete press (never body)', await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-ws-delete')),
    JSON.stringify(await active()));
  // Audit M1: over the window is said in Simple — a needs-you item, page-level.
  await page.evaluate(async () => { await fetch('/api/config/context-window', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contextWindowTokens: 8000, harnessEstimateTokens: 6000 }) }); });
  await page.evaluate(() => location.reload());
  await until('the page again', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
  // F5 (audit 2026-12-01): a drawer opened from the needs-you band on ANOTHER
  // tab (Now) hands focus back to the pressed fix — never body.
  await tab('now');
  await until('the measurement on Now', () => !!document.querySelector('.kit-band-need [data-prj-act="budget-open"]'), null, 15000).catch(() => null);
  if (await exists('.kit-band-need [data-prj-act="budget-open"]')) {
    const fixId = await page.evaluate(() => document.querySelector('.kit-band-need [data-prj-act="budget-open"]').id);
    await pressAt('.kit-band-need [data-prj-act="budget-open"]');
    await until('the budget drawer from Now', () => (document.querySelector('#reader-root .reader-panel') || { getAttribute: () => '' }).getAttribute('aria-label') === 'Reading budget', null, 10000).catch(() => null);
    await delay(300);
    await esc(); await closedReader(); await delay(400);
    const a = await active();
    step('F5: Now → the band\'s "Open the reading budget" → the drawer → Esc: focus is back on that fix (never body)', !!fixId && a.id === fixId && !a.body, JSON.stringify({ fixId, a }));
  } else step('F5: the over-the-window item is in the band on Now', false);
  await tab('kit');
  await until('the measurement', () => /Over the window by ≈/.test(document.querySelector('.prj-page').textContent), null, 15000).catch(() => null);
  step('M1: Simple says "Over the window by …" as a needs-you item when the start does not fit', await page.evaluate(() =>
    [...document.querySelectorAll('.kit-band-need')].some((li) => /Over the window by ≈/.test(li.textContent) && !!li.querySelector('[data-prj-act="budget-open"]'))));
  await pressAt('.kit-band-need [data-prj-act="budget-open"]');
  await until('the budget drawer from the band', () => (document.querySelector('#reader-root .reader-panel') || { getAttribute: () => '' }).getAttribute('aria-label') === 'Reading budget', null, 10000).catch(() => null);
  step('…its ONE fix opens the Reading budget drawer', (await drawerOpen() || {}).label === 'Reading budget', JSON.stringify(await drawerOpen()));
  await esc(); await closedReader(); await delay(300);
  step('the reading-budget picker is on Starting kit, in Simple', await exists('[data-prj-panel="kit"] #mem-budget-lb'));
  await page.evaluate(async () => { await fetch('/api/config/context-window', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contextWindowTokens: 200000, harnessEstimateTokens: null }) }); });
  await page.evaluate(() => location.reload());
  await until('the page again', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
  await delay(1200);
  await tab('kit');
  await pressAt('[data-prj-panel="kit"] [data-kit-row="kit:documents"]', '.kit-row-chev');
  await delay(600);
  step('Simple: the Documents row opens the list — each with its At-start picker, Edit, Delete', await page.evaluate(() =>
    document.querySelectorAll('[data-kit-table="prj-docs"] [data-fnd-first] [data-lb-trigger]').length >= 1
    && document.querySelectorAll('[data-kit-table="prj-docs"] [data-fnd-delete]').length >= 1));
  // e2e M4: Save brief by keyboard → focus on the Brief's Edit.
  await pressAt('[data-prj-act="brief-edit"]');
  await until('the brief editor', () => !!document.getElementById('mem-brief-text'));
  await page.evaluate(() => { const t = document.getElementById('mem-brief-text'); t.value = t.value + '\nOne more line.'; t.dispatchEvent(new Event('input', { bubbles: true })); t.focus(); });
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 's', code: 'KeyS', modifiers: 4, windowsVirtualKeyCode: 83 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 's', code: 'KeyS', modifiers: 4, windowsVirtualKeyCode: 83 });
  await until('the save to land', () => !document.getElementById('mem-brief-text'), null, 10000).catch(() => null);
  await delay(800);
  step('after Save brief, focus is on the Brief\'s Edit (never body)', (await active()).act === 'brief-edit', JSON.stringify(await active()));
  // e2e M2: + New project lands on a working form with focus in it.
  await pressAt('#mem-new-project');
  await until('the Domains create form', () => !!document.getElementById('dm-proj-name') && document.activeElement && document.activeElement.id === 'dm-proj-name', null, 15000).catch(() => null);
  step('+ New project lands on the create form, focus in its name field, in view', await page.evaluate(() => {
    const el = document.getElementById('dm-proj-name'); if (!el || document.activeElement !== el) return false;
    const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), JSON.stringify(await active()));
  await pressAt('#rail .rail-btn[data-view="memory"]');
  await until('Projects again', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 20000);
  await delay(800);

  // ── 6. a real delete: listed nowhere after it ───────────────────────────
  await setPro(true);
  await tab('now');
  {
    const scope = await page.evaluate(() => document.querySelector('[data-prj-panel="now"] [data-ws-delete]').getAttribute('data-ws-delete'));
    await pressAt('[data-prj-panel="now"] [data-ws-delete]');
    await until('the delete preview', () => !!document.querySelector('.mem-wsdel-card code.mem-wsdel-name') && !!document.querySelector('.mem-wsdel-list'), null, 8000);
    await page.evaluate((sc) => { const i = document.getElementById('mem-ws-del-input'); i.value = sc; i.dispatchEvent(new Event('input', { bubbles: true })); }, scope);
    await pressAt('#mem-ws-del-go');
    await until('the outcome', () => !!document.getElementById('mem-ws-del-dismiss'), null, 15000);
    await delay(4000);
    const after = await page.evaluate((sc) => ({
      outcome: document.querySelector('.mem-wsdel-outcome') ? document.querySelector('.mem-wsdel-outcome').textContent : '',
      deletedStillListed: [...document.querySelectorAll('[data-kit-row-open^="note:"]')].some((b) => decodeURIComponent((b.getAttribute('data-kit-row-open') || '').split(':')[1] || '') === sc),
    }), scope);
    step('after a delete, the deleted work-stream is listed nowhere, and the outcome prints no long path', !after.deletedStillListed && !/\/Users\/|\.curator-trash/.test(after.outcome), JSON.stringify(after));
    await pressAt('#mem-ws-del-dismiss');
    await delay(500);
    step('Dismiss puts focus on the page (never body)', !(await active()).body, JSON.stringify(await active()));
  }

  // ── 7. Agents setup in the drawers (v4.9.0's checklist, on 6.1's surfaces) ──
  {
    const copied = () => page.evaluate(() => (window.__copied || []).slice());
    const recordClipboard = () => page.evaluate(() => {
      window.__copied = [];
      navigator.clipboard.writeText = (t) => { window.__copied.push(String(t)); return Promise.resolve(); };
    });
    await setPro(false);
    await tab('agents');
    await recordClipboard();
    // The instructions row → its drawer: Copy the instructions and (no folder yet) Set the folder.
    await pressAt('[data-prj-panel="agents"] [data-kit-row="instructions"]', '.kit-row-chev');
    await until('the instructions drawer', () => (document.querySelector('#reader-root .reader-panel') || { getAttribute: () => '' }).getAttribute('aria-label') === 'This project’s instructions', null, 10000).catch(() => null);
    await delay(400);
    step('the instructions row opens its drawer: Copy the instructions, and (no folder yet) Set the folder', await page.evaluate(() =>
      !!document.querySelector('#reader-root [data-setup-act="copy-block"]') && !!document.querySelector('#reader-root [data-setup-act="choose-repo"]')));
    await pressAt('#reader-root #prj-agents-instructions-card [data-setup-act="copy-block"]');
    await until('the copy', () => (window.__copied || []).length > 0, null, 8000).catch(() => null);
    const block = (await copied())[0] || '';
    step('Copy the instructions puts the project\'s instructions on the clipboard (a real press)', /exhibit-site/.test(block) && block.length > 200, block.slice(0, 120));
    await esc(); await closedReader(); await delay(300);
    step('…Esc returns focus to the instructions row', (await active()).id === 'prj-agents-instructions', JSON.stringify(await active()));
    // M3: "Show the file" with no folder set (in the harness drawer's checklist).
    await pressAt(rowSel, '.kit-row-chev');
    await until('the harness drawer', () => !!document.querySelector('#reader-root .kit-drawer-panel #kit-drawer-title'), null, 10000);
    await delay(300);
    const noFolderShow = '#reader-root .kit-cl-item[data-cl-item="instructions"] [data-setup-act="file-open"]';
    if (await exists(noFolderShow)) {
      await pressAt(noFolderShow);
      await until('the folder prompt', () => document.activeElement && document.activeElement.id === 'mem-setup-repo-input', null, 8000).catch(() => null);
      await delay(300);
      step('M3: Show the file with no folder set opens the set-the-folder prompt, caret in its field, and says why (never a dead press)', await page.evaluate(() => {
        const a = document.activeElement; const toast = [...document.querySelectorAll('.cur-toast')].map((t) => t.textContent).join(' ');
        return !!a && a.id === 'mem-setup-repo-input' && /Set this project’s folder first/.test(toast);
      }), JSON.stringify(await active()));
      await page.evaluate(() => { const f = document.getElementById('mem-setup-repo-input'); if (f) f.blur(); });
    } else step('M3: the harness drawer\'s checklist draws "Show the file" before the folder is set', false);
    if (await drawerOpen()) { await esc(); await closedReader(); }
    await delay(300);
    // A project folder on this computer with the instructions in it, and a
    // SECOND copy of it (decision 8), both named in Claude Code's folder list.
    const repo = path.join(ws.home, 'code', 'exhibit-site');
    const old = path.join(ws.home, 'Desktop', 'exhibit-site-old');
    for (const dir of [repo, old]) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, '.curator-project'), 'early-computing/exhibit-site\n');
      writeFileSync(path.join(dir, 'AGENTS.md'), block + '\n\n# Exhibit site\n');
      writeFileSync(path.join(dir, 'CLAUDE.md'), block + '\n\n# Exhibit site\n');
      const g = (...a) => execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...a], { cwd: dir, stdio: 'ignore' });
      g('init'); g('add', '-A'); g('commit', '-m', 'instructions');
    }
    writeFileSync(path.join(ws.home, '.claude.json'), JSON.stringify({ projects: { [repo]: {}, [old]: {} } }, null, 2));
    const put = await page.evaluate(async (p) => (await fetch('/api/setup/projects/early-computing/exhibit-site/repo', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: p }) })).ok, repo);
    step('(set the project folder for the rest of this section)', put);
    await page.evaluate(() => location.reload());
    await until('the page again', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    await tab('agents');
    await pressAt('[data-prj-panel="agents"] [data-setup-act="check"]');
    await until('the second copy', () => /Another copy of exhibit-site is on this/.test(document.querySelector('.prj-page').textContent), null, 20000).catch(() => null);
    await delay(800);
    step('the second copy of this project on this computer is a needs-you item, with ONE fix', await page.evaluate(() =>
      [...document.querySelectorAll('.kit-band-need')].some((li) => /Another copy of exhibit-site is on this/.test(li.textContent) && /exhibit-site-old/.test(li.textContent)
        && li.querySelectorAll('.kit-band-need-fix button').length === 1)));
    await pressAt('[data-prj-panel="agents"] [data-kit-row="instructions"]', '.kit-row-chev');
    await until('the instructions drawer with files', () => !!document.querySelector('#reader-root [data-kit-row-open="file:AGENTS.md"]'), null, 15000).catch(() => null);
    step('the instructions drawer lists each file, its state and who reads it, in the set folder', await page.evaluate(() => {
      const t = (document.getElementById('reader-root') || {}).textContent || '';
      return /AGENTS\.md/.test(t) && /CLAUDE\.md/.test(t) && /read by/.test(t) && /~\/code\/exhibit-site/.test(t);
    }), await page.evaluate(() => ((document.getElementById('reader-root') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 400)));
    await esc(); await closedReader(); await delay(300);
    // A harness's drawer: the four lines with their routes; a press inside a line keeps focus there.
    const r2 = await rowsInfo();
    const ag = r2.find((r) => /antigravity/.test(r.id)) || r2[0];
    const agSel = '[data-prj-panel="agents"] .kit-row[data-kit-row="' + ag.id + '"]';
    await pressAt(agSel, '.kit-row-chev');
    await until('the harness drawer', () => !!document.querySelector('#reader-root .kit-drawer-panel .kit-cl'), null, 10000);
    await delay(400);
    const cl = await page.evaluate(() => {
      const c = document.querySelector('#reader-root .kit-cl'); if (!c) return null;
      return { folded: !!c.querySelector('.kit-cl-ticks'), items: [...c.querySelectorAll('.kit-cl-item')].map((li) => ({ key: li.getAttribute('data-cl-item'), buttons: li.querySelectorAll('button').length,
        lead: ((li.querySelector('.kit-cl-lead') || {}).textContent || ''), route: !!li.querySelector('.kit-cl-route') })), next: c.querySelectorAll('.kit-cl-item.is-next').length };
    });
    step('the harness drawer: four lines (Connected · Knows how · Knows this project · Has saved), each with its route and its state in words; one action a line (the instructions pair the exception); at most one tinted line',
      !!cl && (cl.folded || (cl.items.map((i) => i.key).join() === 'connect,skills,instructions,save' && cl.items.every((i) => i.route && /\.$/.test(i.lead))
        && cl.items.every((i) => i.buttons <= (i.key === 'instructions' ? 2 : 1)) && cl.next <= 1)), JSON.stringify(cl).slice(0, 600));
    await shot('agents-setup-drawer-1440');
    if (cl && !cl.folded) {
      await recordClipboard();
      await pressAt('#reader-root .kit-cl-item[data-cl-item="instructions"] [data-setup-act="copy-block"]');
      await delay(1500);
      const f1 = await page.evaluate(() => { const a = document.activeElement; return { body: a === document.body, inItem: !!(a && a.closest && a.closest('.kit-cl-item')), inReader: !!(a && document.getElementById('reader-root').contains(a)) }; });
      step('a press inside a checklist line copies, and focus stays in that line (never body)', !f1.body && f1.inItem && f1.inReader && (await copied()).length === 1, JSON.stringify(f1));
    }
    // Antigravity's evidence, folded inside the drawer ("Every step, in full").
    {
      const ev = await page.evaluate(() => {
        const f = document.querySelector('#reader-root [data-fold-key="prj-drawer-steps"]'); if (f) f.open = true;
        const e = document.querySelector('#reader-root .mem-setup-evfold'); if (e) e.open = true;
        return ((document.querySelector('#reader-root .mem-setup-evbody') || {}).innerText || '');
      });
      step('the drawer\'s "Every step, in full" holds what Setup read, with no maintainer notes or test dates', ev.length > 40
        && !/maintainer|observed|three separate files|not seen used|\b20\d\d-\d\d-\d\d\b/i.test(ev), ev.replace(/\s+/g, ' ').slice(0, 300));
    }
    // Show the file (folder set): the instruction file opens in the reader.
    if (await exists('#reader-root .kit-cl-item[data-cl-item="instructions"] [data-setup-act="file-open"]')) {
      await pressAt('#reader-root .kit-cl-item[data-cl-item="instructions"] [data-setup-act="file-open"]');
      await until('the file reader', () => /exhibit-site/.test((document.querySelector('#reader-root') || {}).textContent || '') && !document.querySelector('#reader-root .kit-drawer-panel'), null, 10000).catch(() => null);
      await delay(500);
      step('Show the file opens the instruction file in the reader', await page.evaluate(() => /exhibit-site/.test((document.querySelector('#reader-root') || {}).textContent || '') && !document.querySelector('#reader-root .kit-drawer-panel')));
      await esc();
      await until('the drawer back', () => !!document.querySelector('#reader-root .kit-drawer-panel .kit-cl'), null, 8000).catch(() => null);
      await delay(500);
      // m11 (audit 2026-12-01): a reader opened from a drawer brings the
      // drawer back when it closes, focus on the press that opened it.
      step('m11: closing the file brings the harness drawer BACK, focus on "Show the file" inside it (never body)', await page.evaluate(() => {
        const a = document.activeElement; return !!document.querySelector('#reader-root .kit-drawer-panel .kit-cl') && !!a && a.getAttribute('data-setup-act') === 'file-open'
          && document.getElementById('reader-root').contains(a); }), JSON.stringify(await active()));
    }
    // "Open this project in ‹harness›": the folder sheet.
    if (await exists('#reader-root [data-setup-act="open-in-agent"]')) {
      await pressAt('#reader-root [data-setup-act="open-in-agent"]');
      await until('the folder sheet', () => !!document.getElementById('mem-setup-open-h'), null, 8000);
      await delay(400);
      step('"Open this project in ‹harness›": the exact folder, three steps, the check prompt and its answer; focus on its heading', await page.evaluate(() => {
        const r = document.querySelector('#reader-root .mem-setup-open-sheet'); const t = r.textContent;
        return /~\/code\/exhibit-site/.test(t) && r.querySelectorAll('.settings-block-num').length === 3 && /print your working folder/.test(t) && /early-computing\/exhibit-site/.test(t)
          && document.activeElement && document.activeElement.id === 'mem-setup-open-h';
      }));
      step('…the sheet says the second copy, and that the folder a save came from is unknown', await page.evaluate(() => {
        const t = document.querySelector('#reader-root .mem-setup-open-sheet').textContent; return /Another copy of exhibit-site/.test(t) && /last opened in: unknown/.test(t); }));
      await recordClipboard();
      await pressAt('#reader-root [data-setup-act="copy-check-prompt"]');
      await delay(500);
      step('…Copy puts the check prompt on the clipboard', /print your working folder/.test((await copied())[0] || ''), (await copied())[0]);
      const useSel = '#reader-root .mem-setup-open-sheet [data-setup-act="use-repo"]';
      if (await exists(useSel)) {
        await pressAt(useSel);
        await until('the sheet on the other copy', () => /exhibit-site-old/.test(((document.querySelector('#reader-root .mem-setup-open-sheet .mem-setup-folder') || {}).textContent) || ''), null, 20000).catch(() => null);
        await delay(800);
        const f = await page.evaluate(() => { const a = document.activeElement; const r = document.getElementById('reader-root');
          return { body: a === document.body, inReader: !!(a && r && r.contains(a)), folder: ((document.querySelector('#reader-root .mem-setup-open-sheet .mem-setup-folder') || {}).textContent || '').replace(/\s+/g, ' ') }; });
        step('M5: "Use the other one" in the sheet sets that copy as the folder; the sheet follows, focus stays in it (never body)', !f.body && f.inReader && /exhibit-site-old/.test(f.folder), JSON.stringify(f));
        await page.evaluate(async (p) => fetch('/api/setup/projects/early-computing/exhibit-site/repo', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: p }) }), repo);
      } else step('M5: the sheet offers "Use the other one" for the second copy', false);
    } else step('"Open this project in ‹harness›" is in the harness drawer', false);
    await esc();
    await until('the drawer back after the sheet', () => !!document.querySelector('#reader-root .kit-drawer-panel'), null, 8000).catch(() => null);
    await delay(500);
    step('closing the sheet brings the drawer back, focus inside it (never body)', !(await active()).body && (await active()).inReader, JSON.stringify(await active()));
    await esc(); await closedReader(); await delay(600);
    step('…and closing the drawer, focus is not on body', !(await active()).body, JSON.stringify(await active()));
    // Leave the page as the next section expects it: on Now (its kept paint
    // needs no setup check, so the remembered scroll is measured on it).
    await tab('now');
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
    await pressAt('#dmt-tab-projects');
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
