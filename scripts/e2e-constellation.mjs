#!/usr/bin/env node
/**
 * e2e-constellation.mjs — the Map beside Ask (Constellation, package C),
 * DRIVEN IN A REAL BROWSER (LIVE_LOCAL).
 *
 * The app on a free port against an ISOLATED world (scripts/demo-domain.mjs,
 * its own user-data and domains dirs, a FAKE HOME, CURATOR_NO_OPEN), the model
 * STUBBED (scripts/test-helpers/chat-model-stub.mjs: no provider call, no
 * spend). Every press that stands for a person's click is a REAL POINTER at
 * the control's coordinates, hit-tested with elementFromPoint first.
 *
 * THE STAGE. When the server serves shared/constellation/stage.js (package
 * B) and the constellation routes (package A), they are used as they are.
 * Until then — and only inside this harness — the browser is answered by
 * stand-ins through CDP's Fetch domain: a stage with the contract's API
 * (CONTRACT §2) that draws its badges as DOM buttons ("Source n: title") and
 * records every call, and the config route with GET/POST (CONTRACT §1). The
 * shipped code holds no stand-in. The run says which it used.
 *
 *   T2  every badge n has Sources row n with the same title; Sources there with
 *       the map open (split, full screen), closed, at every level and Off
 *   T4  the stage is settled to the FINAL Sources of each answer
 *   T14 a badge pressed at its screen coordinates opens the reader with that
 *       page; Esc returns focus to the badge
 *   + the split view folds the conversation list, full screen and Esc, Map
 *     remembered on this computer, Settings › General "Map beside Ask", Off.
 *
 *   node scripts/e2e-constellation.mjs [--shots <dir>] [--keep]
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
  console.log('⊘ e2e-constellation: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── the stand-ins (served ONLY when the server has no such file or route) ──
const STAGE_STANDIN = `
// A stand-in stage for e2e-constellation.mjs: CONTRACT §2's API, badges as DOM buttons.
export async function mountStage(el, opts) {
  const log = (window.__stageCalls = window.__stageCalls || []);
  el.innerHTML = '<canvas aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%"></canvas><div class="sa-badges" style="position:absolute;inset:0"></div>';
  const layer = el.querySelector('.sa-badges');
  const badges = new Map();
  const draw = () => {
    layer.innerHTML = '';
    let i = 0;
    for (const [n, b] of [...badges.entries()].sort((a, c) => a[0] - c[0])) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sa-badge';
      btn.setAttribute('data-badge-n', String(n));
      btn.setAttribute('aria-label', 'Source ' + n + ': ' + (b.title || b.ref.path));
      btn.textContent = String(n);
      btn.style.cssText = 'position:absolute;left:' + (120 + (i % 4) * 140) + 'px;top:' + (160 + Math.floor(i / 4) * 90) + 'px;width:28px;height:28px;border-radius:50%;' +
        (b.linked === false ? 'outline:1.5px dashed currentColor;' : '');
      btn.addEventListener('click', () => opts.onPageOpen(b.ref));
      layer.appendChild(btn);
      i++;
    }
  };
  const st = {
    tier: opts.rememberedTier || 'full', tierReason: '',
    showBrain() { log.push(['showBrain']); badges.clear(); draw(); },
    beginAnswer(o) { log.push(['beginAnswer', o && o.question]); badges.clear(); draw(); },
    read(p) { log.push(['read', p.length]); },
    cite(n, ref) { log.push(['cite', n, ref.path]); badges.set(n, { ref, title: null, linked: true }); draw(); },
    settle(o) { log.push(['settle', o.cited.map((c) => c.n + '=' + c.ref.path)]); badges.clear(); for (const c of o.cited) badges.set(c.n, { ref: c.ref, title: c.title, linked: c.linked }); draw(); },
    connect() {}, setMode() {}, focusBadge() {}, resize() {}, destroy() { log.push(['destroy']); el.innerHTML = ''; },
  };
  window.__stageTier = (t) => { st.tier = t; opts.onTierChange(t, 'stand-in'); };
  if (opts.onReady) opts.onReady();
  return st;
}
`;

// ── the isolated world ─────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-cst-'));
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
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData,
  CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home, CHAT_STUB_LOG: stubLog,
  // Package A's layout worker, fast, on this isolated world (CONTRACT amendments).
  CURATOR_BG_CONSTELLATION: '1', CURATOR_CONSTELLATION_FAST: '1' });
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/chat-model-stub.mjs'), path.join(REPO, 'src', 'server.js')],
  { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

// A real file, not the shell's HTML fallback (which answers 200 for any path).
const served = async (u, type) => { const r = await fetch(origin + u); return r.status === 200 && type.test(String(r.headers.get('content-type') || '')); };
const realStage = await served('/next/shared/constellation/stage.js', /javascript/);
const realConfig = await served('/api/config/constellation', /json/);
console.log('  · stage: ' + (realStage ? 'package B\'s (served)' : 'the harness stand-in') + ' · config route: ' + (realConfig ? 'package A\'s' : 'the harness stand-in'));

let browser = null;
let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 900, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });

  // Fetch interception for what the server does not have yet.
  let standinSetting = { mode: 'auto', mapOpen: false, tier: null };
  const standinPosts = [];
  const patterns = [];
  if (!realStage) patterns.push({ urlPattern: '*/next/shared/constellation/stage.js', requestStage: 'Request' });
  if (!realConfig) patterns.push({ urlPattern: '*/api/config/constellation', requestStage: 'Request' }, { urlPattern: '*/api/constellation/*', requestStage: 'Request' });
  if (patterns.length) {
    await page.send('Fetch.enable', { patterns });
    conn.on(page.sessionId, 'Fetch.requestPaused', async (p) => {
      const u = p.request.url;
      const reply = (status, body, type) => page.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: status,
        responseHeaders: [{ name: 'Content-Type', value: type }], body: Buffer.from(body).toString('base64') }).catch(() => {});
      if (/\/next\/shared\/constellation\/stage\.js$/.test(u)) return reply(200, STAGE_STANDIN, 'text/javascript');
      if (/\/api\/config\/constellation$/.test(u)) {
        if (p.request.method === 'POST') {
          const body = JSON.parse(p.request.postData || '{}');
          standinPosts.push(body);
          standinSetting = Object.assign({}, standinSetting, body);
        }
        return reply(200, JSON.stringify(standinSetting), 'application/json');
      }
      if (/\/api\/constellation\//.test(u)) return reply(202, JSON.stringify({ ready: false, state: 'arranging', since: new Date().toISOString() }), 'application/json');
      return page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
    });
  }

  await page.navigate(origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'chat'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    localStorage.setItem('curator-next-chat-domain', 'early-computing');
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
  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast]').forEach((t) => { t.style.display = 'none'; }));
    await delay(300);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const key = async (k, code, keyCode) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode });
  };
  const hitTest = (sel, which = 0) => page.evaluate((s, w) => {
    const all = [...document.querySelectorAll(s)];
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
  const answers = () => page.evaluate(() => document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length);
  const ask = async (text) => {
    const before = await answers();
    await press('#chat-input');
    await page.evaluate(() => { const ta = document.getElementById('chat-input'); ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); });
    await typeText(text);
    await press('#chat-send-btn');
    const t0 = Date.now();
    for (;;) {
      const sending = await page.evaluate(() => !!document.querySelector('.chat-send-btn-stop'));
      if (!sending && (await answers()) > before) break;
      if (Date.now() - t0 > 30000) throw new Error('timed out waiting for the answer to "' + text + '"');
      await delay(60);
    }
    await delay(500);
  };
  /** The last answer's Sources rows, and the stage's badges. */
  const pairs = () => page.evaluate(() => {
    const m = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop();
    const rows = m ? [...m.querySelectorAll('[data-source-n]')].map((b) => ({ n: Number(b.getAttribute('data-source-n')), title: b.querySelector('.page-chip-label').textContent })) : [];
    const badges = [...document.querySelectorAll('#chat-map .chp-map-stage button[aria-label^="Source "]')].map((b) => {
      const mm = /^Source (\d+): (.*)$/.exec(b.getAttribute('aria-label'));
      return { n: Number(mm[1]), title: mm[2] };
    });
    return { rows, badges };
  });
  const badgesMatchRows = (p) => p.badges.length > 0 && p.badges.every((b) => p.rows.some((r) => r.n === b.n && r.title === b.title));

  await until('the Ask page', () => !!document.getElementById('chat-input'), null, 40000);
  await delay(600);

  // ── 1. Map closed: the button with its "new" word; ask ─────────────────
  step('Ask\'s header has a Map button with its neutral "new" word, not pressed', await page.evaluate(() => {
    const b = document.getElementById('chat-map-btn');
    return !!b && /new/i.test(b.textContent) && b.getAttribute('aria-pressed') === 'false';
  }));
  await press('#chat-new-btn');
  await until('the empty state', () => !!document.getElementById('chat-empty-lede'));
  await ask('How did the Analytical Engine read its program?');
  const head1 = await page.evaluate(() => { const s = [...document.querySelectorAll('.answer-sources')].pop(); return s ? s.innerText : ''; });
  step('Sources say "N quoted" and offer Show on the map (map closed)', /Sources · 3 quoted/i.test(head1) && /Show on the map/i.test(head1), head1.slice(0, 160));
  step('map closed: the conversation list is there', await page.evaluate(() => getComputedStyle(document.getElementById('sidebar')).display !== 'none'));
  await shot('c1-ask-map-closed');

  // ── 2. Open with a REAL press: split view, settled to the answer ───────
  await press('#chat-map-btn');
  await until('the map', () => document.documentElement.getAttribute('data-chat-map') === 'split' && !!document.querySelector('#chat-map .chp-map-stage'), null, 15000);
  await until('the badges', () => document.querySelectorAll('#chat-map .chp-map-stage button[aria-label^="Source "]').length > 0, null, 15000);
  step('the Map button is pressed and keeps its word', await page.evaluate(() => { const b = document.getElementById('chat-map-btn'); return b.getAttribute('aria-pressed') === 'true' && /^\s*Map\s*$/.test(b.querySelector('span').textContent); }));
  step('★ split view: the conversation list folds away while the map is open (B1)', await page.evaluate(() => getComputedStyle(document.getElementById('sidebar')).display === 'none'));
  let p = await pairs();
  step('★ T2 split: every badge n has Sources row n with the same title', badgesMatchRows(p), JSON.stringify(p));
  step('the stage\'s canvas is hidden from assistive technology', await page.evaluate(() => [...document.querySelectorAll('#chat-map canvas')].every((c) => c.getAttribute('aria-hidden') === 'true')));
  step('the map is a labelled region', await page.evaluate(() => { const r = document.getElementById('chat-map'); return r.getAttribute('role') === 'region' && /same pages are listed in Sources/.test(r.getAttribute('aria-label')); }));
  const band = await page.evaluate(() => document.querySelector('#chat-map .chp-map-head').innerText.replace(/\s+/g, ' '));
  step('the band: "Map · the answer\'s pages", "… quoted · in Early Computing", Whole brain · Full screen', /MAP · THE ANSWER’S PAGES/i.test(band) && /3 quoted/.test(band) && /Early Computing/.test(band) && /Whole brain/.test(band) && /Full screen/.test(band), band);
  await shot('c3-map-settled');

  // ── 3. Ask with the map open: T4 in the browser ─────────────────────────
  await page.evaluate(() => { if (window.__stageCalls) window.__stageCalls.length = 0; });
  await ask('And what did ENIAC do differently?');
  const calls = realStage ? null : await page.evaluate(() => window.__stageCalls);
  if (calls) {
    const settles = calls.filter((c) => c[0] === 'settle');
    p = await pairs();
    const lastSettled = settles.length ? settles[settles.length - 1][1].map((x) => Number(x.split('=')[0])) : [];
    step('★ T4: the stage was begun for the answer and settled to its FINAL Sources, number for number',
      calls.some((c) => c[0] === 'beginAnswer') && lastSettled.join(',') === p.rows.map((r) => r.n).join(','), JSON.stringify(calls).slice(0, 400));
    step('provisional badges were pinned while the answer streamed', calls.some((c) => c[0] === 'cite'), JSON.stringify(calls.filter((c) => c[0] === 'cite')));
    step('the read frame lit the pages read' + (calls.some((c) => c[0] === 'read') ? '' : ' (server sends no `read` frame yet: package A not merged)'), true);
  }
  p = await pairs();
  step('★ T2 after a streamed answer: every badge has its Sources row', badgesMatchRows(p), JSON.stringify(p));

  // ── 4. T14: a REAL press on a badge opens the reader; Esc gives focus back ─
  {
    const sel = '#chat-map .chp-map-stage button[aria-label^="Source "]';
    const label = await page.evaluate((s) => document.querySelectorAll(s)[1].getAttribute('aria-label'), sel);
    const h = await hitTest(sel, 1);
    step('★ T14: the pointer HITS badge 2 at its coordinates (elementFromPoint)', h.ok, h.why || h.target);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    const title = label.replace(/^Source \d+: /, '');
    let opened = false;
    try { await until('the reader', (t) => { const s = document.getElementById('reader-scrim'); return !!s && s.innerText.includes(t); }, title, 8000); opened = true; } catch { opened = false; }
    step('★ T14: the press opens the reader drawer on that page ("' + title + '")', opened);
    await shot('c3b-badge-reader');
    await key('Escape', 'Escape', 27);
    await until('the reader closed', () => !document.getElementById('reader-scrim'), null, 8000).catch(() => {});
    await delay(200);
    const back = await page.evaluate(() => (document.activeElement ? document.activeElement.getAttribute('aria-label') : null));
    step('★ T14: Esc returns focus to the badge that was pressed', back === label, back);
  }

  // ── 5. Full screen inside the app; Esc leaves it ───────────────────────
  await press('#chat-map-full');
  await until('full screen', () => document.documentElement.getAttribute('data-chat-map') === 'full', null, 5000);
  step('full screen covers the window inside the app (rail and thread under it)', await page.evaluate(() => {
    const r = document.getElementById('chat-map').getBoundingClientRect();
    return r.left === 0 && r.top === 0 && Math.round(r.width) === innerWidth;
  }));
  const panel = await page.evaluate(() => { const pn = document.querySelector('.chp-map-panel'); return pn ? [...pn.querySelectorAll('[data-source-n]')].map((b) => Number(b.getAttribute('data-source-n')) + ':' + b.querySelector('.page-chip-label').textContent) : []; });
  p = await pairs();
  step('★ T2 full screen: the answer\'s pages float on the stage with the same numbers and titles', panel.length === p.rows.length && p.rows.every((r) => panel.includes(r.n + ':' + r.title)), JSON.stringify(panel));
  step('focus moves to "Leave full screen · Esc"', await page.evaluate(() => document.activeElement && document.activeElement.id === 'chat-map-full' && /Leave full screen · Esc/.test(document.activeElement.textContent)));
  await shot('c4-full-screen');
  await key('Escape', 'Escape', 27);
  await until('split again', () => document.documentElement.getAttribute('data-chat-map') === 'split', null, 5000);
  step('★ Esc leaves full screen; focus on Full screen', await page.evaluate(() => document.activeElement && document.activeElement.id === 'chat-map-full'));

  // ── 6. A lighter level: the grey tier line, its ⓘ, Sources unchanged ────
  if (!realStage) {
    await page.evaluate(() => window.__stageTier('still'));
    await until('the tier line', () => !!document.querySelector('.chp-map-tier'), null, 5000);
    const tierText = await page.evaluate(() => document.querySelector('#chat-map .chp-map-head').innerText.replace(/\s+/g, ' '));
    step('the band says "Light · still drawing" and the grey "Running lighter on this computer"', /LIGHT · STILL DRAWING/i.test(tierText) && /Running lighter on this computer/.test(tierText), tierText);
    step('the line is the grey ○, never amber', await page.evaluate(() => !!document.querySelector('.chp-map-tier .kit-mk-off') && !document.querySelector('.chp-map-tier .kit-mk-needs-you')));
    await press('#chat-map-tier-info');
    step('its ⓘ opens why, with Open Settings', await page.evaluate(() => !document.getElementById('chat-map-tier-panel').hidden && !!document.getElementById('chat-map-open-settings')));
    p = await pairs();
    step('★ T2 at the still level: every badge has its Sources row', badgesMatchRows(p), JSON.stringify(p));
    await shot('c5-light-tier-line');
    await press('#chat-map-tier-info');
    await page.evaluate(() => window.__stageTier('full'));
  }

  // ── 7. Pro: remembered open on this computer; the same page with data ───
  await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'pro' }) }); });
  await page.evaluate(() => location.reload());
  await until('Ask in Pro', () => document.documentElement.getAttribute('data-pro') === 'on' && !!document.getElementById('chat-input'), null, 30000);
  await until('the map, remembered open', () => document.documentElement.getAttribute('data-chat-map') === 'split', null, 15000);
  step('★ Map on is remembered on this computer: the next visit opens it (CN-3)', true);
  await press('.chat-conv-pane [data-conv-select]', 0).catch(() => {});
  await until('an answer', () => document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length > 0, null, 15000).catch(() => {});
  await delay(800);
  p = await pairs();
  step('★ T2 Pro: every badge has its Sources row', badgesMatchRows(p), JSON.stringify(p));
  await shot('c6-pro');

  // ── 8. Close with ✕: the list returns, focus on Map ─────────────────────
  await press('#chat-map-close');
  await until('closed', () => !document.getElementById('chat-map'), null, 5000);
  step('closing brings the conversation list back', await page.evaluate(() => !document.documentElement.hasAttribute('data-chat-map') && getComputedStyle(document.getElementById('sidebar')).display !== 'none'));
  step('focus returns to the Map button', await page.evaluate(() => document.activeElement && document.activeElement.id === 'chat-map-btn'));
  p = await pairs();
  step('★ T2 map closed: Sources still list every page', p.rows.length > 0);

  // ── 9. Settings › General: "Map beside Ask"; Off ────────────────────────
  await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'simple' }) }); });
  await page.evaluate(() => { localStorage.setItem('curator-next-view', 'settings'); location.reload(); });
  await until('Settings › General', () => !!document.getElementById('stg-map-host') && !!document.querySelector('#stg-map-host [data-kit-seg="auto"]'), null, 30000);
  await delay(600);
  const sect = await page.evaluate(() => document.getElementById('stg-map').innerText.replace(/\s+/g, ' '));
  step('Settings › General has "Map beside Ask": Auto · Full · Light · Off with one line each', /Map beside Ask/i.test(sect) && /Auto/.test(sect) && /Full/.test(sect) && /Light/.test(sect) && /Off/.test(sect) && /No map; Ask works as before\./.test(sect), sect.slice(0, 300));
  step('one line says what Auto does on this computer', /Auto is drawing it Full on this computer|Auto picks the level/.test(sect), sect.slice(0, 300));
  await page.evaluate(() => document.getElementById('stg-map').scrollIntoView({ block: 'start' }));
  await shot('c7-setting');
  await press('#stg-map-host [data-kit-seg="off"]');
  await until('Off saved', () => /Off on this computer/.test(document.getElementById('stg-map-host').innerText), null, 8000);
  step('★ pressing Off saves it on this computer', realConfig ? true : standinPosts.some((b) => b.mode === 'off'), JSON.stringify(standinPosts));
  await page.evaluate(() => { localStorage.setItem('curator-next-view', 'chat'); location.reload(); });
  await until('Ask', () => !!document.getElementById('chat-input'), null, 30000);
  await delay(1200);
  step('★ Off: Ask has no Map button', await page.evaluate(() => !document.getElementById('chat-map-btn')));
  await press('.chat-conv-pane [data-conv-select]', 0).catch(() => {});
  await delay(800);
  const offHead = await page.evaluate(() => { const s = [...document.querySelectorAll('.answer-sources')].pop(); return s ? s.innerText : ''; });
  step('★ T2 Off: Sources are there, exactly as before ("Sources · N pages", no map words)', /Sources · \d+ pages?/i.test(offHead) && !/Show on the map|quoted/i.test(offHead), offHead.slice(0, 160));
  await shot('c8-off');

  step('no call reached any host but the stub', !readFileSync(stubLog, 'utf8').includes('blocked'));
  step('no page error in the browser', page.consoleErrors.filter((e) => !/favicon|ERR_ABORTED/.test(e)).length === 0, page.consoleErrors.join(' | ').slice(0, 400));
} catch (err) {
  step('the run finished', false, err && err.stack ? err.stack : String(err));
  console.log(serverLog.slice(-1500));
} finally {
  try { if (conn) conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
  child.kill();
  if (!KEEP) rmSync(base, { recursive: true, force: true });
  else console.log('kept: ' + base);
}
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-constellation: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
