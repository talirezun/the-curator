#!/usr/bin/env node
/**
 * e2e-projects.mjs — the Projects page (phase 2), DRIVEN IN A REAL BROWSER
 * (LIVE_LOCAL; replaces e2e-context-pro.mjs, whose five-step page is gone).
 *
 * Starts the app on a free port against an ISOLATED world (scripts/demo-domain.mjs
 * --workspace, its own user-data and domains dirs, a FAKE HOME, CURATOR_NO_OPEN)
 * and drives the page the way a person does:
 *
 *   · Simple: three tabs and the one quiet line; the note on the Now tab;
 *     the tab strip by keyboard (←/→ move AND select, focus stays on a tab);
 *     a harness row opens its steps in the reader and closing the reader puts
 *     focus back on the row (never body); Connect an agent opens ONE flow.
 *   · Pro: six tabs, the tile strip, the per-computer table; no "PRO" label
 *     on the page; turning Pro off from a Pro-only tab falls back to Now.
 *   · 375 px: no sideways scroll in either mode; the tables stack.
 *   · both themes.
 *
 *   node scripts/e2e-projects.mjs [--shots <dir>] [--keep]
 *
 * With --shots, saves the acceptance screenshots (Simple Now / Agents /
 * Starting kit, Pro Agents / History / Budget / Computers, dark and light, and
 * 375 px). The demo workspace is synthetic; nothing personal is on screen
 * except what the connect flow's MCP entry would show — that step is never
 * photographed.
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
  await page.setViewport(1360, 1000, 1);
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
    // Toasts are transient and can carry provider news; they are not the page.
    await page.evaluate(() => document.querySelectorAll('.cur-toast, [data-toast]').forEach((t) => { t.style.display = 'none'; }));
    // At phone width the Pro tile strip fills the first screen; a 375 px shot
    // scrolls the tab strip to the top so the tab's own content is in frame.
    if (/-375$/.test(name)) await page.evaluate(() => { const t = document.querySelector('.kit-op-tabs'); if (t) t.scrollIntoView({ block: 'start' }); });
    await delay(150);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const key = async (k, code, keyCode) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode });
  };
  const click = (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return false; el.click(); return true; }, sel);
  const active = () => page.evaluate(() => { const a = document.activeElement; return a ? { id: a.id || '', body: a === document.body, tab: a.getAttribute && a.getAttribute('data-kit-tab') } : null; });
  const setPro = async (on) => {
    await page.evaluate(async (v) => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v ? 'pro' : 'simple' }) }); }, on);
    await page.evaluate(() => location.reload());
    await until('the page after a mode change', (want) => document.documentElement.getAttribute('data-pro') === want && !!document.querySelector('.prj-page [role="tablist"]'), on ? 'on' : 'off', 30000);
    await delay(500);
  };
  const tab = async (id) => {
    await click('#prj-tab-' + id);
    await until('tab ' + id, (t) => !!document.querySelector('[data-prj-panel="' + t + '"]'), id);
    await delay(400);
  };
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
  const inView = (sel) => page.evaluate((x) => { const el = document.querySelector(x); if (!el) return false; const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, sel);
  const noSideways = () => page.evaluate(() => {
    const m = document.querySelector('main.main') || document.scrollingElement;
    return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
  });

  await until('Projects › exhibit-site', () => !!document.querySelector('.prj-page [role="tablist"]') && !!document.querySelector('.kit-op-status'), null, 40000);
  await until('the setup check', () => /Agents/.test(document.querySelector('#prj-tab-agents') ? document.querySelector('#prj-tab-agents').textContent : '')
    && !!document.querySelector('#prj-tab-agents .kit-tab-count'), null, 30000);
  await delay(600);

  // ── 1. Simple ─────────────────────────────────────────────────────────────
  step('opens in Simple (Pro off) with the rail word "Projects"', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off'
    && /Projects/.test(document.querySelector('[data-view="memory"], .rail [aria-current="page"]') ? document.querySelector('[data-view="memory"], .rail [aria-current="page"]').textContent : document.body.textContent)));
  const simpleTabs = await page.evaluate(() => [...document.querySelectorAll('[data-kit-tab]')].map((b) => b.getAttribute('data-kit-tab')));
  step('Simple draws three tabs: Now · Agents · Starting kit', JSON.stringify(simpleTabs) === '["now","agents","kit"]', simpleTabs);
  step('the title is the project\'s name, the status sentence real', await page.evaluate(() => document.querySelector('.kit-op-title').textContent === 'exhibit-site'
    && /saved a note/.test(document.querySelector('.kit-op-status').textContent)), await page.evaluate(() => document.querySelector('.kit-op-status').textContent));
  await tab('now');
  step('Now shows the latest note as text on the page', await page.evaluate(() => (document.querySelector('.prj-handoff-body') || {}).textContent.length > 80));
  step('one quiet "More in Pro" line, and no PRO label anywhere', await page.evaluate(() => document.querySelectorAll('.prj-quiet').length === 1
    && !document.querySelector('.prj-page [data-pro-mark], .prj-page [data-pro-drawn], .prj-page [data-detail="pro"]')));
  await shot('simple-now-dark');
  // The Simple note reader says the agent and the computer in plain words (e2e polish).
  await click('[data-prj-act="open-note"]');
  await until('the note reader', () => !!document.querySelector('#reader-root .mem-reader-doc'), null, 10000);
  await delay(300);
  step('Simple: the note reader shows no raw "handoff:" / "machine:" metadata and no backlinks', await page.evaluate(() => {
    const t = document.getElementById('reader-root').innerText;
    return !/handoff:|machine:/i.test(t) && !/backlinks/i.test(t); }), await page.evaluate(() => document.getElementById('reader-root').innerText.slice(0, 200).replace(/\s+/g, ' ')));
  await key('Escape', 'Escape', 27);
  await delay(400);

  // Tabs by keyboard: focus the selected tab, → moves AND selects.
  await page.evaluate(() => document.getElementById('prj-tab-now').focus());
  await key('ArrowRight', 'ArrowRight', 39);
  await until('Agents by keyboard', () => !!document.querySelector('[data-prj-panel="agents"]'));
  await delay(300);
  const a1 = await active();
  step('→ on the tab strip selects Agents and keeps focus on its tab (never body)', a1 && a1.tab === 'agents' && !a1.body, JSON.stringify(a1));
  // Agents setup (2026-11-30): one CHECKLIST card per agent (shared/checklist.js), each with one closed-vocabulary chip.
  step('Agents: one checklist card per agent, each with one closed-vocabulary chip', await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-prj-panel="agents"] .kit-cl')];
    return cards.length >= 2 && cards.every((r) => r.querySelectorAll('.kit-cl-status .kit-chip').length === 1);
  }));
  await shot('simple-agents-dark');

  // A row opens its steps in the reader; closing returns focus to the row.
  const opened = await click('[data-prj-panel="agents"] .kit-cl-open');
  await until('the harness reader', () => !!document.querySelector('#reader-root .mem-setup-reader'));
  await delay(300);
  step('a harness row opens its setup steps in the reader', opened);
  await key('Escape', 'Escape', 27);
  await delay(500);
  const a2 = await active();
  step('closing the reader puts focus back on the row (never body)', a2 && /^mem-setup-tool-/.test(a2.id) && !a2.body, JSON.stringify(a2));

  // The one connect flow.
  await click('#prj-connect');
  await until('the connect flow', () => !!document.querySelector('#reader-root .prj-connect'));
  await delay(300);
  step('Connect an agent opens ONE flow in the reader: pick → this computer → this project', await page.evaluate(() =>
    document.querySelectorAll('#reader-root .prj-connect .prj-step').length === 3 && document.querySelectorAll('#reader-root .prj-connect .kit-row').length >= 2));
  step('the flow\'s heading has focus', (await active()).id === 'prj-connect-h', JSON.stringify(await active()));
  step('the flow says what is true: it sets the agent up where it can, otherwise shows what to paste', await page.evaluate(() =>
    /sets it up for you where it can; otherwise it shows exactly what to paste/.test(document.querySelector('#reader-root .prj-connect').textContent)));
  await shot('simple-connect-pick-dark');
  {
    const before = await page.evaluate(() => (document.querySelector('#prj-tab-agents .kit-tab-count') || {}).textContent);
    const picked = await page.evaluate(() => { const r = [...document.querySelectorAll('#reader-root [data-kit-row-open^="connect:"]')].find((b) => /Not set up for this project yet/.test(b.closest('.kit-row').textContent)); if (!r) return null; r.click(); return r.getAttribute('data-kit-row-open'); });
    if (picked) {
      await until('the picked agent', () => !!document.querySelector('#reader-root [data-prj-connect="back"]'), null, 10000);
      await delay(800);
      step('a picked agent\'s flow: "On this computer" then "For this project", and a Done', await page.evaluate(() => {
        const parts = [...document.querySelectorAll('#reader-root .prj-flow-part > .prj-h, #reader-root section.prj-flow-part > h2')].map((h) => h.textContent);
        return parts[0] === 'On this computer' && parts.includes('For this project') && !!document.querySelector('#reader-root [data-prj-connect="done"]'); }));
      await page.evaluate(() => document.querySelector('#reader-root [data-prj-connect="back"]').click());
      await delay(800);
      step('Back leaves the project\'s agent list unchanged (e2e m14)', await page.evaluate(() => (document.querySelector('#prj-tab-agents .kit-tab-count') || {}).textContent) === before, picked);
    }
  }
  await key('Escape', 'Escape', 27);
  await delay(400);
  step('closing the flow returns focus to Connect an agent', (await active()).id === 'prj-connect', JSON.stringify(await active()));

  await tab('kit');
  step('Starting kit: Brief · Documents · Knowledge rows and the one bar', await page.evaluate(() =>
    document.querySelectorAll('[data-prj-panel="kit"] .kit-row').length === 3 && !!document.querySelector('[data-prj-panel="kit"] .prj-meter')));
  await shot('simple-kit-dark');
  await click('[data-prj-act="brief-edit"]');
  await until('the brief editor', () => !!document.getElementById('mem-brief-text'));
  step('Edit on the Brief row opens today\'s editor, focus in the text', (await active()).id === 'mem-brief-text', JSON.stringify(await active()));
  await click('#mem-brief-cancel');
  await delay(300);

  // ── 2. Pro ────────────────────────────────────────────────────────────────
  await setPro(true);
  const proTabs = await page.evaluate(() => [...document.querySelectorAll('[data-kit-tab]')].map((b) => b.getAttribute('data-kit-tab')));
  step('Pro draws six tabs', JSON.stringify(proTabs) === '["now","agents","kit","history","budget","computers"]', proTabs);
  step('Pro: every tab has the same style (History, Budget, Computers are not link-coloured; review item 3)', await page.evaluate(() => {
    const col = (id) => getComputedStyle(document.getElementById('prj-tab-' + id)).color;
    return col('history') === col('agents') && col('budget') === col('agents') && col('computers') === col('agents'); }));
  step('Pro: the sidebar meta gives way before the freshness dot (review item 5)', await page.evaluate(() =>
    [...document.querySelectorAll('#sidebar .cur-sb-meta')].every((m) => { const d = m.querySelector('.fresh-dot'); if (!d) return true; const r = d.getBoundingClientRect(); const mr = m.getBoundingClientRect(); return r.right <= mr.right + 1; })));
  step('Pro: the tile strip, and still no PRO label on the page', await page.evaluate(() => !!document.querySelector('.prj-page .cur-ov')
    && !document.querySelector('.prj-page [data-pro-mark], .prj-page [data-pro-drawn]')));
  await tab('now');
  step('Pro › now: the note, plus its facts as a table (work-stream, harness, model, computer, size, file)', await page.evaluate(() =>
    !!document.querySelector('[data-prj-panel="now"] .prj-handoff-body') && /Work-stream/.test((document.querySelector('[data-kit-table="prj-now-facts"]') || {}).textContent || '')));
  // v4.6.0 (owner P-1): "About this note" is ONE card with its heading
  // inside, and the note's footer actions are never cut — measured.
  const footFits = () => page.evaluate(() => {
    const card = document.querySelector('[data-prj-panel="now"] section.prj-card[aria-label="The latest note"]');
    const acts = card && card.querySelector('.prj-foot-acts');
    if (!acts) return { ok: false, why: 'no actions line' };
    const cr = card.getBoundingClientRect();
    const bad = [...acts.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.right > cr.right + 0.5 || b.scrollWidth > b.clientWidth + 1; })
      .map((b) => b.textContent.trim());
    const facts = card.querySelector('.prj-foot-facts');
    const below = facts && acts.getBoundingClientRect().top >= facts.getBoundingClientRect().bottom - 1;
    return { ok: bad.length === 0 && below, why: (below ? '' : 'actions not below the facts; ') + bad.join(' | ') };
  });
  step('Pro › now: "About this note" is its own card with its heading inside (owner P-1)', await page.evaluate(() => {
    const c = document.querySelector('[data-prj-panel="now"] section.prj-card[aria-label="About this note"]');
    return !!c && !!c.querySelector('h2') && /About this note/.test(c.querySelector('h2').textContent) && !!c.querySelector('[data-kit-table="prj-now-facts"]'); }));
  { const f = await footFits(); step('Pro › now: the footer\'s actions sit on their own line, none cut by the card (1360 px)', f.ok, f.why); }
  await shot('pro-now-dark');
  for (const id of ['agents', 'history', 'budget', 'computers']) {
    await tab(id);
    step('Pro › ' + id + ': data is open — a table, no fold', await page.evaluate((t) => !!document.querySelector('[data-prj-panel="' + t + '"] .kit-table')
      && !document.querySelector('[data-prj-panel="' + t + '"] > .prj-stack > details'), id));
    await shot('pro-' + id + '-dark');
  }

  // ── 2b. folded in from e2e-context-pro.mjs (retired with the five-step page) ──
  await tab('agents');
  {
    // Check again with a harness's reader open: the reader is refreshed in
    // place and "What Setup read" stays as the user left it.
    await click('#mem-setup-tool-claude-code');
    await until('Claude Code\'s reader', () => !!document.querySelector('#reader-root .mem-setup-evfold'), null, 8000);
    await delay(300);
    await page.evaluate(() => { document.querySelector('#reader-root .mem-setup-evfold').open = false; });
    await page.evaluate(() => { const b = document.querySelector('[data-prj-panel="agents"] [data-setup-act="check"]'); if (b) b.click(); });
    await delay(400);
    await until('the re-check to land', () => !document.querySelector('[data-prj-panel="agents"] [data-setup-act="check"][disabled]'), null, 15000);
    await delay(800);
    step('Check again with a reader open: the reader stays, "What Setup read" stays shut as left', await page.evaluate(() => {
      const f = document.querySelector('#reader-root .mem-setup-evfold'); return !!f && f.open === false; }));
    await page.evaluate(() => document.getElementById('reader-close-btn').click());
    await delay(400);
  }
  {
    await click('#mem-setup-tool-antigravity');
    await until('Antigravity\'s reader', () => !!document.querySelector('#reader-root .mem-setup-evfold'), null, 8000);
    await page.evaluate(() => { document.querySelector('#reader-root .mem-setup-evfold').open = true; });
    const t = await page.evaluate(() => document.querySelector('#reader-root .mem-setup-evbody').innerText);
    step('Antigravity\'s "What Setup read": no maintainer notes or test dates', t.length > 40
      && !/maintainer|observed|three separate files|not seen used|\b20\d\d-\d\d-\d\d\b/i.test(t), t.replace(/\s+/g, ' ').slice(0, 300));
    await page.evaluate(() => document.getElementById('reader-close-btn').click());
    await delay(400);
  }
  {
    // v4.3.0 fix round (e2e M6): Pro's add menu leads to the ONE connect flow.
    const before = await page.evaluate(() => (document.querySelector('#prj-tab-agents .kit-tab-count') || {}).textContent);
    await click('#mem-setup-add');
    await until('the Add menu', () => [...document.querySelectorAll('[role="option"]')].some((o) => /Cursor/.test(o.textContent || '')), null, 8000);
    await page.evaluate(() => { const o = [...document.querySelectorAll('[role="option"]')].find((x) => /Cursor/.test(x.textContent || '')); if (o) o.click(); });
    await until('the connect flow at Cursor', () => /Cursor/.test((document.querySelector('#reader-root #prj-connect-h') || {}).textContent || ''), null, 15000);
    await delay(600);
    step('Pro\'s add menu opens the ONE connect flow at that agent, focus inside it', await page.evaluate(() =>
      document.activeElement !== document.body && document.getElementById('reader-root').contains(document.activeElement)));
    await page.evaluate(() => document.querySelector('#reader-root [data-prj-connect="back"]').click());
    await delay(1200);
    await page.evaluate(() => document.getElementById('reader-close-btn').click());
    await delay(800);
    step('...and backing out leaves the agent list unchanged (it is added only when you go ahead)',
      await page.evaluate(() => (document.querySelector('#prj-tab-agents .kit-tab-count') || {}).textContent) === before, before);
  }
  // Pro off while on a Pro-only tab → Now.
  await tab('history');
  await setPro(false);
  step('turning Pro off on a Pro-only tab falls back to Now', await page.evaluate(() => !!document.querySelector('[data-prj-panel="now"]')));

  // ── 3. light theme ──────────────────────────────────────────────────────
  await setTheme('light');
  await delay(300);
  await tab('now'); await shot('simple-now-light');
  await tab('agents'); await shot('simple-agents-light');
  await tab('kit'); await shot('simple-kit-light');
  await setPro(true);
  await setTheme('light');
  for (const id of ['now', 'agents', 'history', 'budget', 'computers']) { await tab(id); await shot('pro-' + id + '-light'); }

  // ── 4. 375 px ─────────────────────────────────────────────────────────────
  await setTheme('dark');
  await page.setViewport(375, 812, 1);
  await delay(500);
  step('375 px: the tab strip scrolls sideways on one line, it never wraps (review item 7)', await page.evaluate(() => {
    const tabsEl = document.querySelector('.kit-tabs'); const tops = [...tabsEl.querySelectorAll('.kit-tab')].map((t) => Math.round(t.getBoundingClientRect().top));
    return new Set(tops).size === 1 && tabsEl.scrollWidth > tabsEl.clientWidth; }));
  step('375 px: the Pro tiles are a compact strip, not the whole first screen (review item 9)', await page.evaluate(() => {
    const g = document.querySelector('.prj-tiles .cur-ov-grid'); return !!g && g.getBoundingClientRect().height < innerHeight * 0.4; }),
    await page.evaluate(() => { const g = document.querySelector('.prj-tiles .cur-ov-grid'); return g ? Math.round(g.getBoundingClientRect().height) : null; }));
  step('no tile figure wraps (review item 4)', await page.evaluate(() => [...document.querySelectorAll('.prj-tiles .cur-ov-value')].every((v) => getComputedStyle(v).whiteSpace === 'nowrap')));
  for (const id of ['now', 'agents', 'history', 'budget', 'computers']) {
    await tab(id);
    step('375 px, Pro › ' + id + ': no sideways scroll (tables stack)', await noSideways());
    // v4.5.0 final round: a stacked card's value stays BESIDE its label and
    // right-aligned, wrapping in its own column (shared/table.css). Wrapping
    // the value UNDER the label left it left-aligned ("set up on each
    // computer") and made Projects' cards taller.
    {
      const bad = await page.evaluate((pid) => {
        const out = [];
        for (const td of document.querySelectorAll('[data-prj-panel="' + pid + '"] .kit-table .kit-td')) {
          if (getComputedStyle(td).display !== 'flex' || !td.textContent.trim()) continue;
          const rg = document.createRange(); rg.selectNodeContents(td); const rects = [...rg.getClientRects()].filter((x) => x.width > 0);
          if (!rects.length) continue;
          const tr = td.getBoundingClientRect(); const cs = getComputedStyle(td);
          const right = Math.max(...rects.map((x) => x.right)); const top = Math.min(...rects.map((x) => x.top));
          if (tr.right - parseFloat(cs.paddingRight) - right > 4 || top - tr.top - parseFloat(cs.paddingTop) > 4) out.push(td.getAttribute('data-label') + ': ' + td.textContent.trim().slice(0, 40));
        }
        return out;
      }, id);
      step('375 px, Pro › ' + id + ': every stacked value sits beside its label, right-aligned', bad.length === 0, bad.join(' | '));
    }
    if (id === 'history') {
      step('375 px: a table caption is a line of its own (review item 11)', await page.evaluate(() => {
        const c = document.querySelector('[data-prj-panel="history"] .kit-table-caption'); const w = c && c.closest('.kit-table-wrap');
        return !!c && getComputedStyle(c).display === 'block' && c.getBoundingClientRect().width >= w.getBoundingClientRect().width * 0.8; }));
    }
    if (id === 'now') { const f = await footFits(); step('375 px, Pro › now: the footer\'s actions wrap on their own line, none cut (owner P-1)', f.ok, f.why); }
    await shot('pro-' + id + '-375');
  }
  await setPro(false);
  for (const id of ['now', 'agents', 'kit']) {
    await tab(id);
    step('375 px, Simple › ' + id + ': no sideways scroll', await noSideways());
    if (id === 'agents') {
      // v4.6.0 (owner P-2): a row that is not Ready says WHY on the row.
      const r = await page.evaluate(() => [...document.querySelectorAll('[data-prj-panel="agents"] .kit-cl')].map((card) => ({
        chip: ((card.querySelector('.kit-cl-status .kit-chip-label') || {}).textContent || '').trim(),
        meta: ((card.querySelector('.kit-cl-why') || {}).textContent || '').trim() })));
      const bad = r.filter((x) => x.chip && !/^Ready$/.test(x.chip) && (!x.meta || /^\d+ (steps? left|to fix)\b/.test(x.meta)));
      step('Simple › agents: every row that is not Ready says why on the row (owner P-2)', r.length > 0 && bad.length === 0, JSON.stringify(bad.length ? bad : r).slice(0, 400));
    }
    await shot('simple-' + id + '-375');
  }
  // ── 4b. v4.3.0 fix round — the must-fix behaviours, in Simple (AFTER the
  //        acceptance shots: these steps write saves and change settings) ──
  await page.setViewport(1360, 1000, 1);
  await setPro(false);
  await tab('agents');
  // Review items 1–2 and e2e M6: the toolbar connects; a fix appears once; the folder prompt is an optional notice.
  step('Simple › Agents: the toolbar says "+ Connect an agent" (no "+ Add an agent harness")', await page.evaluate(() =>
    !!document.querySelector('#prj-agents-connect') && !document.querySelector('[data-prj-panel="agents"] #mem-setup-add')));
  step('a row whose fix is in a notice carries a SHORT reason and no fix button (the fix appears once)', await page.evaluate(() => {
    const notices = [...document.querySelectorAll('[data-prj-panel="agents"] .kit-notice-title')].map((n) => n.textContent);
    const cards = [...document.querySelectorAll('[data-prj-panel="agents"] .kit-cl')];
    return cards.length > 0 && cards.every((r) => { const meta = (r.querySelector('.kit-cl-why') || {}).textContent || ''; return !notices.some((t) => t.length > 20 && meta.includes(t.replace(/\.$/, ''))); });
  }));
  // Owner decision (2026-11-30): A FIX APPEARS ONCE — a warning about an
  // agent's line points to that line and carries no button; no press on a
  // notice is also drawn inside a checklist card.
  {
    const r = await page.evaluate(() => {
      const panel = document.querySelector('[data-prj-panel="agents"]');
      const id = (b) => [...b.attributes].filter((a) => /^data-(setup|prj)-act$|^data-(tool|skill|path|cmd|name)$|^href$/.test(a.name)).map((a) => a.name + '=' + a.value).sort().join(' ');
      const inCards = new Set([...panel.querySelectorAll('.kit-cl button, .kit-cl a[href]')].map(id));
      const notices = [...panel.querySelectorAll('.kit-notice')];
      const pointing = notices.filter((n) => /Its fix is on .+’s checklist, on the “.+” line\./.test(n.textContent));
      const twice = notices.flatMap((n) => [...n.querySelectorAll('button, a[href]')].map(id)).filter((x) => x && inCards.has(x));
      return { pointing: pointing.length, pointingWithButton: pointing.filter((n) => n.querySelector('button, a[href]')).length, twice };
    });
    step('Simple › Agents: a fix appears ONCE — a notice about an agent\'s line points to it with no button, and no notice press is also on a card',
      r.pointing > 0 && r.pointingWithButton === 0 && r.twice.length === 0, JSON.stringify(r));
  }
  step('the folder prompt is a kit notice, optional for a project without code', await page.evaluate(() =>
    [...document.querySelectorAll('[data-prj-panel="agents"] .kit-notice')].some((n) => /If this project has a folder on this/.test(n.textContent) && /without code can skip/.test(n.textContent))));
  // e2e M4: focus after Check again stays on the control, never body.
  await page.evaluate(() => document.querySelector('[data-prj-panel="agents"] [data-setup-act="check"]').focus());
  await page.evaluate(() => document.querySelector('[data-prj-panel="agents"] [data-setup-act="check"]').click());
  await delay(2500);
  step('after Check again, focus is on Check again (never body)', await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-setup-act') === 'check'),
    JSON.stringify(await active()));
  // e2e M3: a background paint never shuts an open menu, never takes a field.
  await click('#prj-more');
  await until('the ··· menu', () => document.getElementById('prj-more').getAttribute('aria-expanded') === 'true');
  agentSave('claude-code', 'A SAVE WHILE THE MENU IS OPEN');
  await wake();
  await delay(3000);
  step('a background refresh does NOT close an open menu (···)', await page.evaluate(() => document.getElementById('prj-more').getAttribute('aria-expanded') === 'true'));
  await click('#prj-more');   // the trigger toggles the menu shut
  await until('the menu to close', () => document.getElementById('prj-more').getAttribute('aria-expanded') !== 'true', null, 4000).catch(() => null);
  await until('the deferred paint after the menu closes', () => /just now/.test(document.querySelector('.kit-op-status').textContent), null, 15000).catch(() => null);
  step('...and the deferred paint lands once it closes', await page.evaluate(() => /just now/.test(document.querySelector('.kit-op-status').textContent)),
    await page.evaluate(() => document.querySelector('.kit-op-status').textContent));
  if (await click('[data-prj-panel="agents"] .kit-notice [data-setup-act="choose-repo"]')) {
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
  }
  // Audit B1: a NEW work-stream saved after mount becomes the Now card's note.
  await tab('now');
  agentSave('session-after-mount', 'A NEW WORK-STREAM AFTER MOUNT');
  await wake();
  await until('the new work-stream on the Now card', () => /A NEW WORK-STREAM AFTER MOUNT/.test((document.querySelector('.prj-handoff-body') || {}).textContent || ''), null, 15000).catch(() => null);
  step('B1: a work-stream added after mount is fetched and shown on Now (never stuck on "Reading the note…")', await page.evaluate(() =>
    /A NEW WORK-STREAM AFTER MOUNT/.test((document.querySelector('.prj-handoff-body') || {}).textContent || '') && !document.querySelector('.prj-handoff-body [aria-busy="true"]')));
  // e2e M7: delete says whose notes, the card is AT the press and in view, Keep it returns focus.
  const delLabel = await page.evaluate(() => (document.querySelector('[data-prj-panel="now"] [data-ws-delete]') || {}).textContent || '');
  // re-audit 2 item 3: it names the NOTES (the work-stream), never one agent.
  step('the Now card\'s delete names the notes it deletes, never one agent', /^Delete the notes saved as “[^”]+”…$/.test(delLabel) && !/’s notes/.test(delLabel), delLabel);
  await page.evaluate(() => document.querySelector('[data-prj-panel="now"] [data-ws-delete]').click());
  await until('the delete card', () => !!document.querySelector('.mem-wsdel-card') && !document.querySelector('.mem-wsdel-card [disabled]#mem-ws-del-no'), null, 8000);
  await delay(600);
  step('the confirm card renders AT the note (before Earlier notes) and is in view, its field focused', await page.evaluate(() => {
    const card = document.querySelector('.mem-wsdel-card'); const earlier = [...document.querySelectorAll('.prj-h')].find((h) => /Earlier notes/.test(h.textContent));
    const r = card.getBoundingClientRect();
    return (!earlier || (card.compareDocumentPosition(earlier) & Node.DOCUMENT_POSITION_FOLLOWING)) && r.top < innerHeight && r.bottom > 0
      && document.activeElement && document.activeElement.id === 'mem-ws-del-input';
  }));
  step('...and shows the name to type as visible text', await page.evaluate(() => !!document.querySelector('.mem-wsdel-card code.mem-wsdel-name')));
  step('...and says who saved them, by agent and computer', await page.evaluate(() => /^Saved by .+ \(.+\)\.$/.test(((document.querySelector('.mem-wsdel-card .mem-wsdel-savedby') || {}).textContent || '').trim())),
    await page.evaluate(() => (document.querySelector('.mem-wsdel-card .mem-wsdel-savedby') || {}).textContent || 'none'));
  await click('#mem-ws-del-no');
  await delay(500);
  step('Keep it puts focus back on the Delete press (never body)', await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-ws-delete')),
    JSON.stringify(await active()));
  // Audit M1: over the window is said in Simple.
  await page.evaluate(async () => { await fetch('/api/config/context-window', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contextWindowTokens: 8000, harnessEstimateTokens: 6000 }) }); });
  await page.evaluate(() => location.reload());
  await until('the page again', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
  await delay(1500);
  await tab('kit');
  await until('the measurement', () => !!document.querySelector('[data-prj-panel="kit"] .prj-meter'), null, 15000).catch(() => null);
  step('M1: Simple › Starting kit says "Over the window by …" when the start does not fit', await page.evaluate(() => /Over the window by ≈/.test(document.querySelector('[data-prj-panel="kit"]').textContent)));
  step('the reading-budget picker is beside the bar, in Simple', await page.evaluate(() => !!document.querySelector('[data-prj-panel="kit"] #mem-budget-lb')));
  await page.evaluate(async () => { await fetch('/api/config/context-window', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contextWindowTokens: 200000, harnessEstimateTokens: null }) }); });
  await page.evaluate(() => location.reload());
  await until('the page again', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
  await delay(1200);
  await tab('kit');
  await click('[data-kit-row-open="kit:documents"]');
  await delay(600);
  step('Simple: the Documents row opens the list — each with its At-start picker, Edit, Delete', await page.evaluate(() =>
    document.querySelectorAll('[data-kit-table="prj-docs"] [data-fnd-first] [data-lb-trigger]').length >= 1
    && document.querySelectorAll('[data-kit-table="prj-docs"] [data-fnd-delete]').length >= 1));
  // e2e M4: Save brief by keyboard → focus on the Brief's Edit, and the next Tab stays on the page.
  await click('[data-prj-act="brief-edit"]');
  await until('the brief editor', () => !!document.getElementById('mem-brief-text'));
  await page.evaluate(() => { const t = document.getElementById('mem-brief-text'); t.value = t.value + '\nOne more line.'; t.dispatchEvent(new Event('input', { bubbles: true })); t.focus(); });
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 's', code: 'KeyS', modifiers: 4, windowsVirtualKeyCode: 83 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 's', code: 'KeyS', modifiers: 4, windowsVirtualKeyCode: 83 });
  await until('the save to land', () => !document.getElementById('mem-brief-text'), null, 10000).catch(() => null);
  await delay(800);
  step('after Save brief, focus is on the Brief\'s Edit (never body)', await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-prj-act') === 'brief-edit'),
    JSON.stringify(await active()));
  // e2e M2: + New project lands on a working form with focus in it.
  await click('#mem-new-project');
  await until('the Domains create form', () => !!document.getElementById('dm-proj-name') && document.activeElement && document.activeElement.id === 'dm-proj-name', null, 15000).catch(() => null);
  step('+ New project lands on the create form, focus in its name field, in view', await page.evaluate(() => {
    const el = document.getElementById('dm-proj-name'); if (!el || document.activeElement !== el) return false;
    const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), JSON.stringify(await active()));
  await page.evaluate(() => { const b = document.querySelector('.rail [data-view="memory"], [data-rail="memory"], #rail-btn-memory'); if (b) b.click(); });
  await until('Projects again', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 20000);
  await delay(800);

  // ── 5. e2e M7: a real delete, then every count agrees ───────────────────
  await page.setViewport(1360, 1000, 1);
  await setPro(true);
  await tab('now');
  {
    const scope = await page.evaluate(() => document.querySelector('[data-prj-panel="now"] [data-ws-delete]').getAttribute('data-ws-delete'));
    await page.evaluate(() => document.querySelector('[data-prj-panel="now"] [data-ws-delete]').click());
    await until('the delete preview', () => !!document.querySelector('.mem-wsdel-card code.mem-wsdel-name') && !!document.querySelector('.mem-wsdel-list'), null, 8000);
    await page.evaluate((sc) => { const i = document.getElementById('mem-ws-del-input'); i.value = sc; i.dispatchEvent(new Event('input', { bubbles: true })); }, scope);
    await page.evaluate(() => document.getElementById('mem-ws-del-go').click());
    await until('the outcome', () => !!document.getElementById('mem-ws-del-dismiss'), null, 15000);
    await delay(4000);
    const counts = await page.evaluate((sc) => ({
      history: (document.querySelector('#prj-tab-history .kit-tab-count') || {}).textContent || '',
      agentsTab: (document.querySelector('#prj-tab-agents .kit-tab-count') || {}).textContent || '',
      agentsTile: ((([...document.querySelectorAll('.prj-tiles .cur-ov-card')].find((c) => /Agents/i.test(c.textContent)) || { querySelector: () => null }).querySelector('.cur-ov-value')) || {}).textContent || '',
      outcome: document.querySelector('.mem-wsdel-outcome') ? document.querySelector('.mem-wsdel-outcome').textContent : '',
      deletedStillListed: [...document.querySelectorAll('[data-kit-row-open^="note:"]')].some((b) => decodeURIComponent((b.getAttribute('data-kit-row-open') || '').split(':')[1] || '') === sc),
    }), scope);
    const n = (x) => (/\d+/.exec(x) || [''])[0];
    step('after a delete, the Agents tab count and the Agents tile agree', n(counts.agentsTab) === n(counts.agentsTile), JSON.stringify(counts));
    step('...the deleted work-stream is listed nowhere, and the outcome prints no long path', !counts.deletedStillListed && !/\/Users\/|\.curator-trash/.test(counts.outcome), JSON.stringify(counts));
    await click('#mem-ws-del-dismiss');
    await delay(500);
    step('Dismiss puts focus on the page (never body)', await page.evaluate(() => document.activeElement && document.activeElement !== document.body), JSON.stringify(await active()));
  }
  // ── 6. Agents setup (2026-11-30, owner-approved PROPOSAL-agents-setup) ──
  // The instructions card, the per-agent checklist, Copy the instructions
  // (clipboard), Show the file, the reader's one step left first, "Open this
  // project in ‹agent›" with the second-copy notice, All computers / This Mac
  // — at 1440 and 375 px, with REAL pointer presses at coordinates
  // (elementFromPoint + CDP mouse events), never el.click().
  {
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
    const copied = () => page.evaluate(() => (window.__copied || []).slice());
    const recordClipboard = () => page.evaluate(() => {
      window.__copied = [];
      navigator.clipboard.writeText = (t) => { window.__copied.push(String(t)); return Promise.resolve(); };
    });
    await page.setViewport(1440, 1000, 1);
    await setPro(false);
    await tab('agents');
    await recordClipboard();
    step('Agents setup: the instructions card is first, in Simple, with Copy the instructions and (no folder yet) Set the folder', await page.evaluate(() => {
      const c = document.getElementById('prj-agents-instructions'); if (!c) return false;
      const cards = document.querySelector('[data-prj-panel="agents"] .kit-cl');
      return /This project’s agent instructions/.test(c.textContent) && !!c.querySelector('[data-setup-act="copy-block"]') && !!c.querySelector('[data-setup-act="choose-repo"]')
        && (!cards || (c.compareDocumentPosition(cards) & Node.DOCUMENT_POSITION_FOLLOWING));
    }));
    await pressAt('#prj-agents-instructions [data-setup-act="copy-block"]');
    await until('the copy', () => (window.__copied || []).length > 0, null, 8000).catch(() => null);
    const block = (await copied())[0] || '';
    step('Copy the instructions puts the project\'s instructions on the clipboard (a real press)', /exhibit-site/.test(block) && block.length > 200, block.slice(0, 120));
    // Fix round (audit M3): "Show the file" with NO folder set was a dead
    // press — a new user's first state. It opens the set-the-folder prompt,
    // with the caret in its field, and says why.
    const noFolderShow = '[data-prj-panel="agents"] .kit-cl-item[data-cl-item="instructions"] [data-setup-act="file-open"]';
    if (await page.evaluate((x) => !!document.querySelector(x), noFolderShow)) {
      await pressAt(noFolderShow);
      await until('the folder prompt', () => document.activeElement && document.activeElement.id === 'mem-setup-repo-input', null, 8000).catch(() => null);
      await delay(300);
      step('M3: Show the file with no folder set opens the set-the-folder prompt, caret in its field, and says why (never a dead press)', await page.evaluate(() => {
        const a = document.activeElement; const toast = [...document.querySelectorAll('.cur-toast')].map((t) => t.textContent).join(' ');
        return !!a && a.id === 'mem-setup-repo-input' && /Set this project’s folder first/.test(toast);
      }), JSON.stringify(await active()));
      await shot('agents-setup-show-file-no-folder-1440');
    } else step('M3: an agent card\'s "Show the file" is drawn before the folder is set', false);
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
    await pressAt('[data-prj-panel="agents"] [data-setup-act="check"]');
    await until('the instruction files', () => !!document.querySelector('#prj-agents-instructions [data-kit-row-open="file:AGENTS.md"]'), null, 20000).catch(() => null);
    await delay(800);
    step('the instructions card lists each file, its state and who reads it', await page.evaluate(() => {
      const t = (document.getElementById('prj-agents-instructions') || {}).textContent || '';
      return /AGENTS\.md/.test(t) && /CLAUDE\.md/.test(t) && /read by/.test(t) && /~\/code\/exhibit-site/.test(t);
    }), await page.evaluate(() => ((document.getElementById('prj-agents-instructions') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 400)));
    step('the second copy of this project on this computer is said (both modes: a kit notice)', await page.evaluate(() =>
      [...document.querySelectorAll('[data-prj-panel="agents"] .kit-notice')].some((n) => /Another copy of exhibit-site is on this/.test(n.textContent) && /exhibit-site-old/.test(n.textContent))));
    const cardFacts = await page.evaluate(() => [...document.querySelectorAll('[data-prj-panel="agents"] .kit-cl')].map((c) => ({
      id: c.id, folded: !!c.querySelector('.kit-cl-ticks'),
      items: [...c.querySelectorAll('.kit-cl-item')].map((li) => ({ key: li.getAttribute('data-cl-item'), buttons: li.querySelectorAll('button').length,
        lead: ((li.querySelector('.kit-cl-lead') || {}).textContent || ''), route: !!li.querySelector('.kit-cl-route') })),
      next: c.querySelectorAll('.kit-cl-item.is-next').length, why: ((c.querySelector('.kit-cl-why') || {}).textContent || '').trim(),
      chip: ((c.querySelector('.kit-cl-status .kit-chip-label') || {}).textContent || '').trim() })));
    const open = cardFacts.filter((c) => !c.folded);
    step('each agent not Ready: four lines (Connected · Knows how · Knows this project · Has saved), each with a route and its state in words',
      open.length >= 1 && open.every((c) => c.items.map((i) => i.key).join() === 'connect,skills,instructions,save' && c.items.every((i) => i.route && /\.$/.test(i.lead))), JSON.stringify(cardFacts).slice(0, 600));
    step('…one action a line, the instructions line always its pair (Copy + Show the file); at most one tinted to-do line',
      open.every((c) => c.items.every((i) => i.buttons <= (i.key === 'instructions' ? 2 : 1)) && c.items.find((i) => i.key === 'instructions').buttons === 2 && c.next <= 1), JSON.stringify(open));
    step('…and a "Needs you" never stands without its reason', cardFacts.every((c) => c.chip !== 'Needs you' || c.why.length > 10), JSON.stringify(cardFacts.map((c) => [c.chip, c.why])));
    await shot('agents-setup-simple-1440');
    // A press inside a checklist line returns focus to that line, never body.
    const ag = open.find((c) => /antigravity/.test(c.id)) || open[0];
    await recordClipboard();
    await pressAt('#' + ag.id + '-instructions [data-setup-act="copy-block"]');
    await delay(1500);
    const f1 = await page.evaluate(() => { const a = document.activeElement; return { body: a === document.body, inItem: !!(a && a.closest && a.closest('.kit-cl-item')), id: a && (a.id || a.getAttribute('data-setup-act')) }; });
    step('a press inside a checklist line copies, and focus stays in that line after the repaint (never body)', !f1.body && f1.inItem && (await copied()).length === 1, JSON.stringify(f1));
    // Show the file: the file opens in the reader.
    await pressAt('#' + ag.id + '-instructions [data-setup-act="file-open"]');
    await until('the file reader', () => /AGENTS\.md|CLAUDE\.md/.test((document.querySelector('#reader-root') || {}).textContent || '') && !!document.querySelector('#reader-root .reader-body, #reader-root article, #reader-root [class*="reader"]'), null, 10000).catch(() => null);
    await delay(500);
    step('Show the file opens the instruction file in the reader', await page.evaluate(() => /exhibit-site/.test((document.querySelector('#reader-root') || {}).textContent || '')));
    await key('Escape', 'Escape', 27);
    await delay(600);
    step('…closing it, focus is not on body', !(await active()).body, JSON.stringify(await active()));
    // The agent's reader: the one step left first.
    await pressAt('#' + ag.id + ' .kit-cl-open');
    await until('the agent reader', () => !!document.querySelector('#reader-root .mem-setup-reader'), null, 10000);
    await delay(500);
    const rd = await page.evaluate(() => {
      const r = document.querySelector('#reader-root .mem-setup-reader');
      const pos = (s) => { const el = r.querySelector(s); return el ? [...r.querySelectorAll('*')].indexOf(el) : -1; };
      return { todo: pos('.mem-setup-todo'), done: pos('.mem-setup-done'), ev: pos('.mem-setup-evfold'), type: ((document.querySelector('#reader-root') || {}).textContent || '').includes('Agent'),
        text: r.textContent.replace(/\s+/g, ' ').slice(0, 300) };
    });
    step('the reader: the one step left first, then what is done, then the evidence folded', rd.todo >= 0 && rd.todo < rd.done && rd.done < rd.ev, JSON.stringify(rd));
    await shot('agents-setup-reader-1440');
    const hasOpenIn = await page.evaluate(() => !!document.querySelector('#reader-root [data-setup-act="open-in-agent"]'));
    if (hasOpenIn) {
      await pressAt('#reader-root [data-setup-act="open-in-agent"]');
      await until('the folder sheet', () => !!document.getElementById('mem-setup-open-h'), null, 8000);
      await delay(400);
      step('"Open this project in ‹agent›": the exact folder, three steps, the check prompt and its answer; focus on its heading', await page.evaluate(() => {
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
      await shot('agents-setup-open-sheet-1440');
      // Fix round (audit M5): "Use the other one" in the sheet sets that copy
      // as the folder; the sheet repaints in place and focus never lands on body.
      const useSel = '#reader-root .mem-setup-open-sheet [data-setup-act="use-repo"]';
      if (await page.evaluate((x) => !!document.querySelector(x), useSel)) {
        await pressAt(useSel);
        await until('the sheet on the other copy', () => /exhibit-site-old/.test(((document.querySelector('#reader-root .mem-setup-open-sheet .mem-setup-folder') || {}).textContent) || ''), null, 20000).catch(() => null);
        await delay(800);
        const f = await page.evaluate(() => { const a = document.activeElement; const r = document.getElementById('reader-root');
          return { body: a === document.body, inReader: !!(a && r && r.contains(a)), id: a && (a.id || a.getAttribute('data-setup-act')),
            folder: ((document.querySelector('#reader-root .mem-setup-open-sheet .mem-setup-folder') || {}).textContent || '').replace(/\s+/g, ' ') }; });
        step('M5: "Use the other one" in the sheet sets that copy as the folder; the sheet follows, focus stays in it (never body)', !f.body && f.inReader && /exhibit-site-old/.test(f.folder), JSON.stringify(f));
        await shot('agents-setup-use-other-1440');
        // Back to the first folder for the rest of this section.
        await page.evaluate(async (p) => fetch('/api/setup/projects/early-computing/exhibit-site/repo', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: p }) }), repo);
      } else step('M5: the sheet offers "Use the other one" for the second copy', false);
    } else {
      step('"Open this project in ‹agent›" is reachable from the reader (the to-do box, or the save step under Then)', false, rd.text);
    }
    await key('Escape', 'Escape', 27);
    await delay(600);
    step('closing the reader, focus is not on body', !(await active()).body, JSON.stringify(await active()));
    await pressAt('[data-prj-panel="agents"] [data-setup-act="check"]');
    await delay(2500);
    // 375 px, Simple.
    await page.setViewport(375, 812, 2);
    await delay(600);
    step('375 px, Simple › Agents with the checklist: no sideways scroll', await noSideways());
    await shot('agents-setup-simple-375');
    // Pro: All computers / This Mac.
    await page.setViewport(1440, 1000, 1);
    await setPro(true);
    await tab('agents');
    step('Pro: the toggle is All computers / This ‹computer›, never "Per harness"; a Reason column', await page.evaluate(() => {
      const p = document.querySelector('[data-prj-panel="agents"]'); const t = p.textContent;
      return !!p.querySelector('[data-kit-seg="all"]') && !!p.querySelector('[data-kit-seg="here"]') && /All computers/.test(t) && !/Per harness/.test(t)
        && [...p.querySelectorAll('th')].some((h) => /Reason/.test(h.textContent));
    }));
    step('Pro: the instructions card is there too', await page.evaluate(() => !!document.getElementById('prj-agents-instructions')));
    // Fix round (audit M6): Pro's table FITS at 1440 as the mockup does — the
    // routes under the column names, every column inside the panel, and a
    // Reason column wide enough to read (it was ~80 px, five lines).
    const fit = await page.evaluate(() => {
      const t = document.querySelector('[data-kit-table="prj-agents"] table'); const panel = document.querySelector('[data-prj-panel="agents"]');
      if (!t || !panel) return null;
      const pr = panel.getBoundingClientRect(); const ths = [...t.querySelectorAll('th')];
      const reason = ths.find((h) => /^Reason/.test(h.textContent.trim()));
      return { tableRight: Math.round(t.getBoundingClientRect().right), panelRight: Math.round(pr.right), vw: innerWidth,
        last: Math.round(ths[ths.length - 1].getBoundingClientRect().right), reasonW: reason ? Math.round(reason.getBoundingClientRect().width) : 0,
        subs: t.querySelectorAll('.kit-th-sub').length };
    });
    step('M6 Pro at 1440: every column fits in the panel, the routes sit under the names, Reason is readable (≥ 180 px)',
      !!fit && fit.last <= fit.panelRight + 1 && fit.tableRight <= fit.vw && fit.reasonW >= 180 && fit.subs >= 5, JSON.stringify(fit));
    await shot('agents-setup-pro-all-1440');
    await pressAt('[data-kit-seg="here"]');
    await delay(800);
    step('This ‹computer›: every row names this computer; focus stays on the toggle', await page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-kit-table="prj-agents"] tbody tr')];
      return rows.length >= 1 && rows.every((r) => /this /.test(r.textContent)) && document.activeElement && document.activeElement.getAttribute('data-kit-seg') === 'here';
    }));
    await pressAt('[data-kit-seg="all"]');
    await delay(600);
    await page.setViewport(375, 812, 2);
    await delay(600);
    step('375 px, Pro › Agents: no sideways scroll', await noSideways());
    await shot('agents-setup-pro-375');
    await page.setViewport(1360, 1000, 1);
    // Leave the page as the next section expects it: on Now.
    await tab('now');
  }
  {
    // v4.5.1 fix round (audit M1 and p05): an arrival that CARRIES a project
    // request starts at the TOP and opens what was asked for, even when the
    // page is warm (kept index) and was left scrolled down. Real pointer
    // presses at coordinates throughout (elementFromPoint + CDP mouse events).
    const press = async (sel) => {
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
    await page.setViewport(1360, 520, 1);
    await setPro(true);
    await until('Projects', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    await press('#rail .rail-btn[data-view="domains"]'); await until('Domains', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 30000); await delay(500);
    await press('#rail .rail-btn[data-view="memory"]'); await until('Projects again', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000); await delay(600);
    const max = await page.evaluate(() => { const m = document.getElementById('main'); m.scrollTop = Math.min(400, m.scrollHeight - m.clientHeight); return m.scrollTop; });
    await press('#rail .rail-btn[data-view="domains"]'); await until('Domains', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 30000); await delay(500);
    await press('#rail .rail-btn[data-view="memory"]'); await until('Projects (warm)', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000); await delay(400);
    const plain = await page.evaluate(() => document.getElementById('main').scrollTop);
    step('control: a plain warm return to Projects is at its remembered scroll', max > 40 && Math.abs(plain - max) <= 4, 'left at ' + max + ', back at ' + plain);
    await press('#rail .rail-btn[data-view="domains"]'); await until('Domains', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 30000); await delay(500);
    await press('#dmt-tab-projects');
    await until('the domain\'s projects', () => !!document.querySelector('[data-dm-panel="projects"] [data-kit-row-open^="project:"]'), null, 15000);
    await delay(300);
    // Sample #main's scroll in every frame from the press until the page settles.
    await page.evaluate(() => { window.__m1 = []; const t0 = performance.now(); const tick = () => { const m = document.getElementById('main'); window.__m1.push({ t: performance.now() - t0, st: m ? m.scrollTop : -1, prj: !!document.querySelector('.prj-page') }); if (performance.now() - t0 < 1500) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await press('[data-dm-panel="projects"] [data-kit-row-open="project:exhibit-site"]');
    await until('Projects › exhibit-site', () => !!document.querySelector('.prj-page [role="tablist"]'), null, 30000);
    await delay(1600);
    const frames = await page.evaluate(() => window.__m1.filter((f) => f.prj));
    const opened = await page.evaluate(() => (document.querySelector('.kit-op-title, .prj-page h1') || {}).textContent || '');
    step('AUDIT M1: "Open in Projects" on a warm page starts at the TOP in every frame (never the remembered scroll)',
      frames.length > 3 && frames.every((f) => f.st <= 4), 'frames ' + frames.length + ', scrolls ' + [...new Set(frames.map((f) => Math.round(f.st)))].join(','));
    step('…and opens the project it asked for', /exhibit-site/i.test(opened), opened);
    await page.setViewport(1360, 1000, 1);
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
