#!/usr/bin/env node
/**
 * e2e-settings.mjs — LIVE_LOCAL. Settings on the kit (v4.6.0, phase 5
 * release 1, CONTRACT-settings-v460) in a REAL browser, against an isolated
 * demo world (scripts/demo-domain.mjs), with the model STUBBED
 * (scripts/test-helpers/chat-model-stub.mjs: no provider is ever called; its
 * log is asserted clean). Never the real knowledge folder, never the real
 * .curator-config.json: CURATOR_TEST_USER_DATA_DIR, CURATOR_TEST_DOMAINS_DIR,
 * a fake HOME and CURATOR_NO_OPEN.
 *
 * EVERY PRESS IS A REAL POINTER PRESS: the control is hit-tested at its
 * centre with elementFromPoint and pressed with CDP mouse events; a covered
 * control is a failure (the v4.5.0 B1 lesson), never `el.click()`.
 *
 *   1. one page, no sidebar: the header, the ONE sentence, four tabs
 *   2. every tab in Simple, pressed; focus on the tab, never <body>
 *   3. one version (v4.23.0): the rail's Pro switch changes nothing on any
 *      tab, focus never on <body>; and every fold a tab has, opened by one
 *      press: All models and spending limits, Every check, Folder paths
 *   4. a key added, replaced and disconnected (a fake key; nothing is called)
 *   5. a build pick, and a refused pick (the refusal simulated at the route)
 *      — #build-pick-error on screen in Simple
 *   6. Choose folder refused while Sync is connected (simulated): the
 *      refusal and Open Sync, in Simple
 *   7. a trash restore, and a typed Delete forever
 *   8. the doors: "updates" lands on General with Software update (its
 *      heading) in view and focused; "health" lands on Spending limits, the
 *      fold open and its input there; and a REAL door from another view —
 *      Domain › Add's "Change model" — lands on Your AI model, focused (M5)
 *   8b. a background read landing (delayed 4 s) while a key is being typed and
 *      while the model menu is open: nothing is repainted under the user (M2)
 *   8c. (final round) a model menu opened as soon as Settings shows is not
 *      closed by the entry's own reads landing (held 2.5 s)
 *   8d. (final round) leaving Settings brings the sidebar back; the desktop
 *      update dialog's door (desktop/lib/menu.js settingsClickJs('updates'))
 *      lands on General's Software update
 *   9. 375 px, every tab, its fold open too: no sideways scroll; both themes
 *
 * --shots <dir> writes the screen-review shots; --keep keeps the world.
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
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
  console.log('⊘ e2e-settings: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-settings-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', new Date().toISOString(), '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
});
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains,
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });
const stubLog = path.join(base, 'stub.log');
writeFileSync(stubLog, '');

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const noGithub = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData,
  CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home, CHAT_STUB_LOG: stubLog,
  // v4.20.0 (F66): Setup › GitHub access, opened in 6b, asks GitHub about the backup's token. Here GitHub is a
  // loopback port nobody listens on, so the question is refused at once and nothing leaves this computer.
  CURATOR_TEST_GITHUB_API: 'http://127.0.0.1:' + noGithub + '/' });
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/chat-model-stub.mjs'), path.join(REPO, 'src', 'server.js')],
  { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

// v4.17.0 (owner A8): four tabs — the Agents tab is Setup › Connect your AI agent.
const TABS = ['general', 'providers', 'trash'];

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
    localStorage.setItem('curator-next-view', 'chat'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await page.navigate(origin);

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
  const setTheme = async (theme) => {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    await page.evaluate((t) => { localStorage.setItem('curator-next-theme', t); document.documentElement.setAttribute('data-theme', t); }, theme);
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast]').forEach((t) => { t.style.display = 'none'; }));
    await delay(250);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const hitTest = (sel, which = 0) => page.evaluate((s, w) => {
    const all = [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length);
    const el = w === 'last' ? all[all.length - 1] : all[w];
    if (!el) return { ok: false, why: 'missing' };
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return { ok: false, why: 'no box' };
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    const top = document.elementFromPoint(x, y);
    const hit = !!top && (top === el || el.contains(top));
    const d = (n) => (n ? (n.tagName + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).join('.') : '')).slice(0, 90) : 'null');
    return { ok: hit, x, y, why: hit ? '' : 'covered by ' + d(top), target: d(el) };
  }, sel, which);
  const press = async (sel, which = 0) => {
    const h = await hitTest(sel, which);
    if (!h.ok) throw new Error('real-pointer press refused on ' + sel + ' [' + which + ']: ' + h.why);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    return h;
  };
  const typeText = async (text) => { await page.send('Input.insertText', { text }); };
  // Never <body>, and never the tab PANEL (tabindex -1, no outline: a focus
  // nobody can see — audit minor 1).
  const notBody = () => page.evaluate(() => !!document.activeElement && document.activeElement !== document.body
    && !document.activeElement.matches('[data-stg-panel]'));
  const activeId = () => page.evaluate(() => (document.activeElement ? document.activeElement.id || document.activeElement.className || document.activeElement.tagName : null));
  const noSideways = () => page.evaluate(() => {
    const m = document.querySelector('main.main') || document.scrollingElement;
    return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
  });
  const selected = () => page.evaluate(() => { const t = document.querySelector('.stg-head [role="tab"][aria-selected="true"]'); return t ? t.getAttribute('data-kit-tab') : null; });
  const text = () => page.evaluate(() => (document.getElementById('view-root') || document.body).innerText.replace(/\s+/g, ' '));
  const isPro = () => page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'on');
  const pressTab = async (id) => {
    await press('#stt-tab-' + id);
    await until('tab ' + id, (t) => { const s = document.querySelector('.stg-head [role="tab"][aria-selected="true"]'); return s && s.getAttribute('data-kit-tab') === t && !!document.querySelector('[data-stg-panel="' + t + '"]'); }, id);
    await delay(300);
  };
  // Below 600 px the rail is a top bar (fix round A): the Pro switch is in its
  // menu, so a person opens the menu first and closes it after (real presses).
  const menuOpen = () => page.evaluate(() => document.body.classList.contains('rail-open'));
  const phoneMenu = () => page.evaluate(() => { const m = document.getElementById('rail-menu-toggle'); return !!m && m.getClientRects().length > 0; });
  const pressPro = async () => {
    const was = await isPro();
    const phone = await phoneMenu();
    if (phone && !(await menuOpen())) { await press('#rail-menu-toggle'); await until('the menu', () => document.body.classList.contains('rail-open'), null, 4000); }
    await press('#rail-pro-switch');
    if (phone && await menuOpen()) { await press('#rail-menu-toggle'); await until('the menu shut', () => !document.body.classList.contains('rail-open'), null, 4000); }
    await until('Pro ' + (was ? 'off' : 'on'), (w) => (document.documentElement.getAttribute('data-pro') === 'on') !== w, was);
    await delay(500);
  };

  // ── 1. One page, no sidebar ─────────────────────────────────────────────
  await until('the app', () => !!document.querySelector('[data-view="settings"]'));
  await press('[data-view="settings"]');
  await until('Settings', () => !!document.querySelector('.stg-head .kit-op-title'));
  await delay(1200);
  {
    const h = await page.evaluate(() => ({
      title: document.querySelector('.stg-head .kit-op-title').textContent,
      sentence: (document.querySelector('.stg-head .kit-op-status') || {}).textContent || '',
      tabs: [...document.querySelectorAll('.stg-head [role="tab"]')].map((t) => t.getAttribute('data-kit-tab')),
      sidebar: getComputedStyle(document.getElementById('sidebar')).display,
      guide: !!document.getElementById('stg-guide-btn') || /Show Setup/.test(document.getElementById('view-root').textContent),
      own: !!document.querySelector('#view-root [data-theme-choice], #view-root #settings-pro-switch'),
    }));
    step('one object page: the title, three tabs in order', h.title === 'Settings' && h.tabs.join(',') === TABS.join(','), h.tabs.join(','));
    step('nothing needs the person: no line under the title (v4.24.0)', h.sentence === '', h.sentence);
    step('no sidebar (the tabs are the navigation)', h.sidebar === 'none', h.sidebar);
    step('no Show Setup, no theme control and no Pro switch of its own (v4.17.0: the rail holds each, once)', !h.guide && !h.own);
  }
  await shot('simple-general-1440-dark');

  // ── 2. Every tab ──────────────────────────────────────────────
  for (const t of TABS) {
    await pressTab(t);
    step(t + ': pressed with the mouse, shown, focus on its tab', await selected() === t && await page.evaluate((x) => document.activeElement && document.activeElement.id === 'stt-tab-' + x, t), await activeId());
    // v4.24.0: two jobs, two lines, one price each; the keys; one spending line. Nothing in a fold.
    if (t === 'providers') {
      await until('the two lines', () => document.querySelectorAll('[data-stg-line] .mdl-price').length === 2, null, 15000);
      step('AI model & keys: two lines with one price each, three keys, one spending line, no fold and no rate', await page.evaluate(() => { const p = document.querySelector('[data-stg-panel]'); const w = p.innerText.replace(/\s+/g, ' ');
        return /Building your wiki .+ up to \S+( ¢)? an article/.test(w) && /Answering in Ask .+ up to \S+( ¢)? an answer/.test(w) && p.querySelectorAll('[data-stg-change^="key:"]').length === 3 && /Search for duplicate pages/.test(w) && !p.querySelector('details') && !/per 1M|context/.test(w); }), (await text()).replace(/\s+/g, ' ').slice(0, 300));
    }
    step(t + ': no word of Pro, no switch to it (v4.23.0)', await page.evaluate(() => !document.querySelector('.stg-quiet, #view-root [data-stg-act="pro-on"]')
      && !/\bPro\b/.test(document.querySelector('[data-stg-panel]').innerText)), await page.evaluate(() => (document.querySelector('[data-stg-panel]').innerText.match(/.{0,40}\bPro\b.{0,30}/) || [''])[0]));
    await shot('simple-' + t + '-1440-dark');
  }
  // v4.23.0: this install's facts are one press away, in Software update's ⓘ (no check to run first).
  await pressTab('general');
  step('Software update: the install facts are not on the page…', await page.evaluate(() => { const f = document.querySelector('[data-stg-install-facts]'); return !!f && f.getClientRects().length === 0; }));
  await press('#settings-update-recovery-info-btn');
  await delay(300);
  step('…and one press on its ⓘ shows them', await page.evaluate(() => { const f = document.querySelector('[data-stg-install-facts]'); return !!f && f.getClientRects().length > 0 && /v\d+\.\d+\.\d+ on disk/.test(f.textContent); }), await page.evaluate(() => (document.querySelector('[data-stg-install-facts]') || {}).textContent));
  await shot('general-install-facts-1440-dark');
  await press('#settings-update-recovery-info-btn');
  // Keyboard: arrows move along the strip.
  await press('#stt-tab-general');
  await delay(200);
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await until('arrow to AI model & keys', () => { const s = document.querySelector('.stg-head [role="tab"][aria-selected="true"]'); return s && s.getAttribute('data-kit-tab') === 'providers'; });
  await delay(300);
  step('← → move along the tabs, and focus follows (never <body>)', await page.evaluate(() => document.activeElement && document.activeElement.id === 'stt-tab-providers'), await activeId());

  // ── 2b. v4.17.0 (owner A8): a door that still asks for the retired Agents
  //    tab lands on General and opens Setup › Connect your AI agent. ──
  {
    await page.evaluate(() => { if (window.__curatorSettingsDoor) window.__curatorSettingsDoor('mcp'); });
    await press('[data-view="home"]').catch(() => {});
    await delay(300);
    await press('[data-view="settings"]');
    await until('Setup opened', () => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden; }, null, 30000).catch(() => {});
    step('a door to the retired Agents tab lands on General and opens Setup (Connect your AI agent)',
      await selected() === 'general' && await page.evaluate(() => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden; }));
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await delay(400);
  }
  await page.setViewport(1440, 1000, 1);
  if (!(await page.evaluate(() => !!document.getElementById('stt-tab-general')))) {
    await press('[data-view="settings"]');
    await until('Settings again', () => !!document.getElementById('stt-tab-general'), null, 30000);
    await delay(400);
  }

  // ── 3. One version (v4.23.0) ────────────────────────────────────────────
  // RETIRED BY NAME: 'Pro on · …: the same tab', 'Pro · AI model & keys: no figure strip, and the catalogue',
  // 'Pro · … its listbox', 'Pro · Ask: the same info note', 'Pro off · …: back to Simple' — what they held is in the folds below.
  for (const t of TABS) {
    await pressTab(t);
    await delay(400);
    // ONE thing more in Pro (v4.24.0, owner decision 29): the exact technical name under each model. It is taken out here and counted below.
    const ids = () => page.evaluate(() => [...document.querySelectorAll('[data-stg-panel] .mdl-id')].map((e) => e.textContent));
    const panel = () => page.evaluate(() => { const p = document.querySelector('[data-stg-panel]'); let w = p.innerText; for (const e of p.querySelectorAll('.mdl-id')) w = w.replace(e.innerText, ''); return w; }).then((w) => w.replace(/\s+/g, ' ').replace(/just now|\d+ min ago/g, 'then').trim());
    const plain = await panel(); const without = await ids();
    await pressPro();
    step('Pro on · ' + t + ': word for word the same panel, focus not on <body>', await selected() === t && (await panel()) === plain && await notBody(), await activeId());
    const names = await ids();
    if (t === 'providers') step('Pro names each model exactly, Simple does not', without.length === 0 && names.length >= 1 && names.every((x) => /^[a-z0-9.:/_-]+$/i.test(x)), names.join(','));
    await pressPro();
  }
  await pressTab('trash');
  const pathsSeen = () => page.evaluate(() => { const d = document.querySelector('[data-stg-panel="trash"] .trash-folder'); return !!d && d.getClientRects().length > 0 && /Where each one goes back to/.test(d.innerText) && /domains\//.test(d.innerText); });
  step('Trash: no folder path on the page', !(await pathsSeen()) && !/domains\//.test(await page.evaluate(() => document.querySelector('[data-stg-panel="trash"]').innerText)));
  await press('[data-tx-info="settings-block-info-trash"]');
  await delay(300);
  step('…one press on its ⓘ says the trash folder and where each thing goes back to', await pathsSeen());
  await shot('trash-info-open-1440-dark');
  await press('[data-tx-info="settings-block-info-trash"]');

  // Ask's own pick is said on its line, and the list opened from it shows the same
  {
    await pressTab('providers');
    await press('#stg-change-ask');
    await until('the list', () => document.querySelectorAll('#reader-root .mdl-item').length >= 2, null, 10000);
    step('Change opens the list: every line has its price, one is chosen, focus is in the panel', await page.evaluate(() => { const r = document.getElementById('reader-root'); const p = [...r.querySelectorAll('[data-mdl-use]')];
      return p.length >= 2 && p.every((b) => /up to|free/.test(b.textContent)) && r.querySelectorAll('[aria-checked="true"]').length === 1 && r.contains(document.activeElement); }), await activeId());
    await shot('models-ask-1440-dark');
    const i = await page.evaluate(() => [...document.querySelectorAll('#reader-root [data-mdl-use]')].findIndex((b) => b.getAttribute('aria-checked') !== 'true'));
    const name = await page.evaluate((k) => document.querySelectorAll('#reader-root [data-mdl-use]')[k].querySelector('.mdl-name').firstChild.textContent.trim(), i);
    await press('#reader-root [data-mdl-use]', i);
    await until('the line changed', (n) => !document.querySelector('#reader-root .mdl') && document.querySelector('[data-stg-line="ask"]').textContent.includes(n), name, 10000);
    step('one press chooses it: the panel closes, the line says ' + name + ', focus is back on Change', await page.evaluate(() => document.activeElement && document.activeElement.id === 'stg-change-ask'), await activeId());
    await press('#stg-change-build');
    await until('the list', () => document.querySelectorAll('#reader-root .mdl-item').length >= 1, null, 10000);
    await press('#reader-root [data-mdl-more]');
    await until('more', () => !!document.getElementById('mdl-q'), null, 5000);
    await press('#mdl-q');
    await typeText('flash 3.7');
    await until('found', () => !!document.querySelector('#reader-root .mdl-list.is-out'), null, 5000);
    step('More models: what is not offered is found by its name, with the reason', await page.evaluate(() => /Not offered/.test(document.querySelector('.mdl-list.is-out').textContent) && /now answers with Flash 3\.8/.test(document.querySelector('.mdl-list.is-out').textContent)));
    await shot('models-build-more-1440-dark');
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until('closed', () => !document.querySelector('#reader-root .mdl'), null, 5000);
    await page.evaluate(() => localStorage.removeItem('curator-next-chat-model'));
  }

  // ── 4. A key: add, cancel, replace, disconnect (Simple) ─────────────────
  await pressTab('providers');
  {
    // Cancel first (audit minor 2): the row closes back to its kit Row, focused.
    await press('[data-stg-change="key:anthropic"]');
    await until('the key field', () => !!document.getElementById('replace-input-anthropic'));
    await press('[data-cancel-replace="anthropic"]');
    await until('closed', () => !document.getElementById('replace-input-anthropic'));
    await delay(300);
    step('Cancel closes the key row back to its kit Row, with focus on its Add key', await page.evaluate(() => !document.querySelector('[data-stg-key-open="anthropic"]')
      && document.activeElement && document.activeElement.getAttribute('data-stg-change') === 'key:anthropic'), await activeId());
    await press('[data-stg-change="key:anthropic"]');
    await until('the key field', () => !!document.getElementById('replace-input-anthropic'));
    step('Add key opens the key field in place, focused', await page.evaluate(() => document.activeElement && document.activeElement.id === 'replace-input-anthropic'));
    await typeText('anthropic-e2e-fake-key-0001');
    await press('[data-save-key="anthropic"]');
    await until('the key saved', () => !document.getElementById('replace-input-anthropic') && /Change/.test((document.querySelector('[data-stg-change="key:anthropic"]') || {}).textContent || ''), null, 15000);
    await delay(600);
    step('a key added in Simple: Anthropic\'s kit Row says Change, focus on it', await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-stg-change') === 'key:anthropic'), await activeId());
    await press('[data-stg-change="key:anthropic"]');
    await until('the replace field', () => !!document.getElementById('replace-input-anthropic'));
    await typeText('anthropic-e2e-fake-key-0002');
    await press('[data-save-key="anthropic"]');
    await until('replaced', () => !document.getElementById('replace-input-anthropic') && !!document.querySelector('[data-stg-change="key:anthropic"]'), null, 15000);
    await delay(400);
    step('a key replaced in Simple: still connected, focus not on <body>', await notBody(), await activeId());
    const cfgBefore = JSON.parse(readFileSync(path.join(ws.userData, '.curator-config.json'), 'utf8'));
    step('the key reached the ISOLATED config only, ending …0002', String(cfgBefore.anthropicApiKey || '').endsWith('0002'));
    await press('[data-stg-change="key:anthropic"]');
    await until('the open row', () => !!document.querySelector('[data-disconnect="anthropic"]'));
    await press('[data-disconnect="anthropic"]');
    try { await until('a confirm', () => !!document.querySelector('.cfd-confirm'), null, 1500); await press('.cfd-confirm'); } catch { /* no confirm on this build */ }
    await until('disconnected', () => !document.querySelector('[data-disconnect="anthropic"]'), null, 15000);
    await delay(500);
    step('a key disconnected in Simple: the row says Not connected, focus not on <body>', /Not connected/.test(await text()) && await notBody(), await activeId());
    await shot('simple-providers-key-done');
  }

  // ── 5. A build pick, and a refused pick ─────────────────────────────────
  {
    const pickOther = async () => {
      await press('#stg-change-build');
      await until('the list', () => document.querySelectorAll('#reader-root .mdl-item').length >= 1, null, 10000);
      await press('#reader-root [data-mdl-more]');
      await until('more', () => document.querySelectorAll('#reader-root [data-mdl-use]').length > 1, null, 5000);
      const i = await page.evaluate(() => [...document.querySelectorAll('#reader-root [data-mdl-use]')].findIndex((b) => b.getAttribute('aria-checked') !== 'true'));
      const n = await page.evaluate((k) => document.querySelectorAll('#reader-root [data-mdl-use]')[k].querySelector('.mdl-name').firstChild.textContent.trim(), i);
      await press('#reader-root [data-mdl-use]', i);
      return n;
    };
    const n = await pickOther();
    await until('the pick saved', (x) => !document.querySelector('#reader-root .mdl') && document.querySelector('[data-stg-line="build"]').textContent.includes(x), n, 15000);
    step('a build pick: the line says ' + n + ' with its price for an article', /up to \S+( ¢)?\s*an article/.test(await page.evaluate(() => document.querySelector('[data-stg-line="build"]').innerText)));
    await page.evaluate(() => {
      const real = window.fetch;
      window.__realFetch = real;
      window.fetch = (u, o) => (String(u).includes('/api/config/api-keys/build-model')
        ? Promise.resolve(new Response(JSON.stringify({ ok: false, error: 'That model is not offered for building a wiki on this key.' }), { status: 400, headers: { 'content-type': 'application/json' } }))
        : real(u, o));
    });
    await pickOther();
    await until('the refusal', () => /not offered for building/.test((document.querySelector('#reader-root .kit-notice-error') || {}).textContent || ''), null, 10000);
    step('a refused pick: the list stays open and says why, and the line is unchanged', await page.evaluate((x) => document.querySelector('[data-stg-line="build"]').textContent.includes(x), n) && await notBody(), await activeId());
    await shot('models-refused-pick');
    await page.evaluate(() => { window.fetch = window.__realFetch; });
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until('closed', () => !document.querySelector('#reader-root .mdl'), null, 5000);
  }

  // ── 6. Choose folder refused while Sync is connected (simulated) ───────
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'get-started' } })));
  await until('Setup › Start', () => !!document.getElementById('su-folder-change'));
  {
    await page.evaluate(() => {
      const real = window.fetch;
      window.__realFetch = real;
      window.fetch = (u, o) => (String(u).includes('/api/config/pick-folder')
        ? Promise.resolve(new Response(JSON.stringify({ ok: false, reason: 'sync-connected', error: 'The knowledge folder can’t change while Backup is connected. Disconnect Sync first, then choose the folder.' }), { status: 400, headers: { 'content-type': 'application/json' } }))
        : real(u, o));
    });
    await press('#su-folder-change');
    await until('the refusal', () => /while Backup is connected/.test(document.getElementById('setup-dock').innerText), null, 10000);
    await delay(300);
    step('Change… refused while Backup is connected (v4.24.0: in Setup › Start): the refusal and Open Backup in its row', await page.evaluate(() => !!document.getElementById('su-folder-backup')));
    step('…focus not on <body>', await notBody(), await activeId());
    await shot('simple-storage-sync-refusal');
    await page.evaluate(() => { window.fetch = window.__realFetch; });
    await page.evaluate(() => document.querySelector('[data-su-act="dismiss"]').click()); await delay(400);
  }

  // ── 6b. v4.20.0 (F66): the old door `github-token` opens Setup › GitHub access ──
  {
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'github' } })));
    // v4.22.0: GitHub access is a part of Setup's page "GitHub and your computers"; the door lands on its heading.
    await until('GitHub access in Setup', () => /Tokens stay on this computer/.test((document.getElementById('setup-dock') || {}).innerText || '') && !!document.querySelector('#setup-dock #su-part-github'), null, 15000);
    await delay(300);
    const landed = await page.evaluate(() => { const h = document.getElementById('su-part-github'); const r = h.getBoundingClientRect(); const t = document.elementFromPoint(r.left + 8, r.top + r.height / 2);
      return { seen: r.top >= 0 && r.bottom <= innerHeight && !!t && (t === h || h.contains(t)), focus: document.activeElement === h, words: h.textContent }; });
    step('the door lands on GitHub access: its heading in sight, with the focus', landed.seen && landed.focus && /GitHub access/.test(landed.words), JSON.stringify(landed));
    step('GitHub access opens beside Settings, nothing typed and no field yet', await page.evaluate(() => !document.querySelector('#setup-dock input[type="password"]')));
    await shot('simple-github-access');
    await press('#rail-setup');
    await delay(500);
    step('Setup closed: focus not on <body>', await notBody(), await activeId());
  }

  // ── 7. Trash: restore, and Delete forever with the typed name ───────────
  await pressTab('trash');
  {
    const entries = await page.evaluate(async () => (await (await fetch('/api/trash')).json()).entries || []);
    step('the demo trash has entries to work on', entries.length >= 2, entries.length);
    if (entries.length >= 2) {
      await press('[data-trash-restore]', 0);
      await until('the restore outcome', () => !!document.getElementById('trash-outcome-ok'), null, 15000);
      await delay(300);
      step('a trash restore: its outcome is said, focus not on <body>', /Restored/.test(await text()) && await notBody(), await activeId());
      await press('#trash-outcome-ok');
      await delay(400);
      const rowId = await page.evaluate(() => { const b = document.querySelector('[data-trash-delete]'); return b ? b.closest('.trash-row').getAttribute('data-trash-id') || b.getAttribute('data-trash-id') : null; });
      const left = await page.evaluate(async () => (await (await fetch('/api/trash')).json()).entries || []);
      const target = left.find((e) => e.id === rowId) || left[0];
      const word = target.name || target.id;
      await press('[data-trash-delete]', 0);
      await until('the typed confirm', () => !!document.getElementById('trash-del-input'));
      step('Delete forever asks for the typed name, and Delete waits for it', await page.evaluate(() => document.getElementById('trash-del-go').disabled === true));
      await press('#trash-del-input');
      await typeText(word);
      await delay(200);
      await shot('simple-trash-typed-confirm');
      await press('#trash-del-go');
      await until('the delete outcome', () => !!document.getElementById('trash-outcome-ok'), null, 15000);
      await delay(300);
      step('a typed Delete forever: its outcome is said, focus not on <body>', await notBody(), await activeId());
    }
  }

  // ── 8. The doors ────────────────────────────────────────────────────────
  {
    const door = async (id) => {
      await press('#rail [data-view="domains"]'); // Chat is hosted (Ask), not on the rail
      await delay(600);
      await page.evaluate(async (s) => { const app = await import('/next/app.js'); app.requestSettingsSection(s); }, id);
      await press('[data-view="settings"]');
      await until('Settings', () => !!document.querySelector('.stg-head'));
      await delay(1500);
    };
    await door('updates');
    step('the "updates" door lands on General with Software update\'s HEADING in view (audit minor 3)', await selected() === 'general'
      && await page.evaluate(() => { const h = document.querySelector('#stg-updates .settings-job-title'); const r = h.getBoundingClientRect(); return r.top >= 0 && r.bottom < innerHeight; }),
      await page.evaluate(() => JSON.stringify(document.querySelector('#stg-updates .settings-job-title').getBoundingClientRect())));
    // (This door is asked for by script and entered by the RAIL's own press,
    // so the rail button keeps its focus — a control that still holds focus
    // is never robbed. The real door below, whose button leaves with its
    // view, is where focus must land ON the anchor.)
    step('…and focus is not on <body> or the panel', await notBody(), await activeId());
    step('the Software update row states where you are, beside Check for updates (screen review 3)',
      /You have v\d/.test(await page.evaluate(() => (document.querySelector('[data-stg-update-state]') || {}).textContent || '')),
      await page.evaluate(() => (document.querySelector('[data-stg-update-state]') || {}).textContent));
    // A REAL door from another view (audit M5): Domain › Add's "Change model".
    // (Pro is off: until package ask's one version of Add is merged, "· Change" may still be Pro's there.)
    if (!(await isPro())) await pressPro();
    await press('[data-view="domains"]');
    await until('Domains', () => !!document.getElementById('dmt-tab-add'), null, 15000);
    await delay(600);
    await press('#dmt-tab-add');
    await until('the run line\'s door', () => !!document.querySelector('[data-ai-run-door="model"]'), null, 15000);
    await delay(400);
    await press('[data-ai-run-door="model"]');
    await until('the list of models', () => document.querySelectorAll('#reader-root .mdl-item').length >= 1, null, 15000);
    step('Domain › Add\'s "Change" (pressed with the mouse) opens the same list right there, over Add (v4.24.0)', await page.evaluate(() => !!document.querySelector('.ing-add') && /Model for building/.test(document.getElementById('kit-drawer-title').textContent)) && await notBody(), await activeId());
    await shot('add-door-change-model');
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until('closed', () => !document.querySelector('#reader-root .mdl'), null, 5000);
    await press('[data-view="settings"]');
    await until('Settings', () => !!document.querySelector('.stg-head'), null, 15000);
    if (await isPro()) await pressPro();
    await delay(500);
    await door('health');
    step('Health\'s door ("health") lands on AI model & keys › Spending, in view', await selected() === 'providers'
      && await page.evaluate(() => { const r = document.getElementById('stg-spending').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && /up to/.test(document.getElementById('stg-spending').innerText); }));
    await shot('providers-spending-limits');
  }

  // ── 8b. A background read lands under a user (audit M2) ────────────────
  {
    await page.evaluate(() => {
      const real = window.__realFetch || window.fetch;
      window.__realFetch = real;
      // v4.17.0: the Agents tab's reads left with it; the late reads are General's and Trash's.
      // The late trash read carries one more item, so the header's sentence changes when it paints.
      const more = (res) => res.clone().json().then((j) => {
        if (j && Array.isArray(j.entries) && j.entries.length) j.entries = j.entries.concat([{ ...j.entries[0], id: String(j.entries[0].id) + '-late' }]);
        return new Response(JSON.stringify(j), { status: res.status, headers: { 'Content-Type': 'application/json' } });
      }).catch(() => res);
      window.fetch = (u, o) => (/\/api\/config\/default-domain|\/api\/trash/.test(String(u))
        ? new Promise((r) => setTimeout(r, /\/api\/trash/.test(String(u)) ? 6000 : 4000)).then(() => real(u, o)).then((res) => (/\/api\/trash/.test(String(u)) ? more(res) : res)) : real(u, o));
    });
    await press('#rail [data-view="domains"]'); // Chat is hosted (Ask), not on the rail
    await delay(600);
    await press('[data-view="settings"]');
    await until('Settings', () => !!document.querySelector('.stg-head'));
    if (await selected() !== 'providers') await pressTab('providers');
    await until('rows', () => !!document.querySelector('[data-stg-change="key:anthropic"]'));
    await press('[data-stg-change="key:anthropic"]');
    await until('the key field', () => !!document.getElementById('replace-input-anthropic'));
    await typeText('sk-typing');
    await page.evaluate(() => { const i = document.getElementById('replace-input-anthropic'); i.__mark = 1; i.setSelectionRange(2, 2); });
    await delay(5500);
    step('a late background read does not repaint under a typed key (same node, value, focus, caret)', await page.evaluate(() => {
      const i = document.getElementById('replace-input-anthropic');
      return !!i && i.__mark === 1 && i.value === 'sk-typing' && document.activeElement === i && i.selectionStart === 2; }));
    await press('[data-cancel-replace="anthropic"]');
    await delay(300);
    await press('#rail [data-view="domains"]'); // Chat is hosted (Ask), not on the rail
    await delay(600);
    await press('[data-view="settings"]');
    await until('the model picker', () => !!document.querySelector('[data-lb-trigger="stg-ceiling"]'));
    // Let the entry's own first reads (keys, config, domains, price) land; the
    // delayed reads (default domain, trash) are the ones under test.
    await delay(1500);
    await page.evaluate(() => { const h = document.querySelector('.kit-op-status'); window.__statusBeforeMenu = h ? h.textContent : ''; });
    await press('[data-lb-trigger="stg-ceiling"]');
    await until('the menu', () => !!document.querySelector('.lb-menu [role="option"]'));
    await delay(5500);
    step('a late background read does not close an open model menu', await page.evaluate(() => !!document.querySelector('.lb-menu [role="option"]')));
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await delay(1500);
    step('…and once the menu closes, the deferred paint lands (the late trash reading is on its tab: 2)', await page.evaluate(() => {
      const h = document.querySelector('[data-kit-tab="trash"] .kit-tab-count'); return !!h && h.textContent === '2'; }),
      await page.evaluate(() => document.querySelector('.stg-head').innerText));
    await page.evaluate(() => { window.fetch = window.__realFetch; });
  }

  // ── 8c. The entry's own reads never close a menu opened in the first second
  //        (v4.6.0 final round): every read the entry starts except the keys
  //        (the picker needs them) is held 2.5 s, the model menu is opened the
  //        moment its trigger exists, and must still be open after they land.
  {
    await page.evaluate(() => {
      const real = window.__realFetch || window.fetch;
      window.__realFetch = real;
      window.__held = 0;
      window.fetch = (u, o) => {
        const url = String(u);
        if (/\/api\/version|\/api\/config(\?|$)|\/api\/trash|\/api\/mcp\/config|\/api\/config\/default-domain/.test(url)) {
          window.__held++;
          return new Promise((r) => setTimeout(r, 2500)).then(() => real(u, o));
        }
        return real(u, o);
      };
    });
    await press('#rail [data-view="domains"]'); // Chat is hosted (Ask), not on the rail
    await delay(600);
    await press('[data-view="settings"]');
    await until('the model picker', () => !!document.querySelector('[data-lb-trigger="stg-ceiling"]'), null, 15000);
    const t0 = Date.now();
    await press('[data-lb-trigger="stg-ceiling"]');
    await until('the menu', () => !!document.querySelector('.lb-menu [role="option"]'));
    const openedAfter = Date.now() - t0;
    await delay(4000);
    const held = await page.evaluate(() => window.__held);
    step('a menu opened in the first second is not closed by the entry\'s own reads landing (' + held + ' reads held 2.5 s)',
      held > 0 && await page.evaluate(() => !!document.querySelector('.lb-menu [role="option"]')), 'opened ' + openedAfter + ' ms after the trigger appeared');
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await delay(1500);
    step('…and once it closes, what they read is painted (the providers are drawn)', await page.evaluate(() => !!document.querySelector('[data-stg-providers]')),
      await page.evaluate(() => document.querySelector('.stg-head').innerText));
    await page.evaluate(() => { window.fetch = window.__realFetch; });
  }

  // ── 8d. The desktop update dialog's door, and the sidebar coming back ────
  {
    const menu = await import(path.join(REPO, 'desktop/lib/menu.js'));
    await press('[data-view="domains"]');
    await until('Domains', () => !!document.getElementById('dmt-tab-add') || !!document.querySelector('#sidebar .sidebar-inner, #sidebar > *'), null, 15000);
    await delay(800);
    step('leaving Settings brings the sidebar back (the shell\'s no-sidebar flag is cleared)', await page.evaluate(() =>
      !document.documentElement.hasAttribute('data-no-sidebar') && getComputedStyle(document.getElementById('sidebar')).display !== 'none'),
      await page.evaluate(() => getComputedStyle(document.getElementById('sidebar')).display));
    // What the Mac/Windows app runs when the update dialog's Open Settings is pressed.
    const landed = await page.evaluate((js) => (0, eval)(js), menu.settingsClickJs('updates'));
    await until('Settings', () => !!document.querySelector('.stg-head'), null, 15000);
    await delay(1600);
    step('the desktop update dialog\'s door (settingsClickJs(\'updates\')) lands on General, Software update in view',
      landed === true && await selected() === 'general' && await page.evaluate(() => {
        const h = document.querySelector('#stg-updates .settings-job-title'); const r = h && h.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom < innerHeight; }),
      String(landed) + ' ' + await selected());
    step('…with the shell\'s no-sidebar flag set', await page.evaluate(() => document.documentElement.hasAttribute('data-no-sidebar')));
    step('…and focus not on <body>', await notBody(), await activeId());
  }

  // ── 9. 375 px, both modes, both themes ──────────────────────────────────
  await page.setViewport(375, 812, 2);
  await delay(600);
  for (const t of TABS) {
    await pressTab(t);
    for (const open of [false, true]) {
      if (open) { const has = await page.evaluate(() => { const d = document.querySelector('[data-stg-panel] details.cur-fold'); return !!d && !d.open; }); if (!has) continue; await press('[data-stg-panel] details.cur-fold > summary'); await delay(400); }
      step('375 px · ' + t + (open ? ' · fold open' : '') + ': no sideways scroll', await noSideways(), await page.evaluate(() => {
        const m = document.querySelector('main.main') || document.scrollingElement; return 'main ' + m.scrollWidth + '/' + m.clientWidth + ', page ' + document.documentElement.scrollWidth + '/' + innerWidth; }));
      if (t === 'general' || t === 'providers') await shot(t + (open ? '-fold' : '') + '-375-dark');
    }
  }
  await page.setViewport(1440, 1000, 1);
  await setTheme('light');
  await delay(400);
  for (const t of ['general', 'providers']) { await pressTab(t); await shot('simple-' + t + '-1440-light'); }
  await pressTab('providers');
  await setTheme('dark');

  // v4.24.0: "Try once" pressed here waits in Ask for the next question (a doubled line once threw it away).
  await press('#stg-change-ask');
  await until('the list', () => !!document.querySelector('#reader-root [data-mdl-try]'), null, 10000);
  await press('#reader-root [data-mdl-try]');
  await until('Ask', () => !!document.getElementById('chat-input'), null, 15000);
  await until('the notice or the second answer', () => !!document.querySelector('[data-try-next]') || !!document.getElementById('chat-trial'), null, 6000).catch(() => {});
  step('★ Try once from Settings arrives in Ask, with its price', await page.evaluate(() => { const n = document.querySelector('[data-try-next]'); return !!n && /beside it for up to .+ more/.test(n.textContent); }), await page.evaluate(() => (document.getElementById('chat-composer-notice') || {}).textContent));

  const consoleErrors = await page.evaluate(() => (window.__curatorErrors || []).length);
  step('no uncaught page error was recorded', consoleErrors === 0, consoleErrors);
  step('no call reached any host but the stub', !readFileSync(stubLog, 'utf8').includes('blocked'), readFileSync(stubLog, 'utf8').slice(0, 300));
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
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-settings: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
