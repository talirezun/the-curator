#!/usr/bin/env node
/**
 * e2e-backup.mjs — the v4.12.0 Backup page (C-9 · C-10 · C-11 · C-12, the
 * rail ◆, the name drawer), DRIVEN IN A REAL BROWSER (LIVE_LOCAL).
 *
 * An ISOLATED world (its own knowledge folder, user-data folder, FAKE HOME,
 * CURATOR_NO_OPEN, the model stubbed). Sync is connected to a LOCAL BARE
 * repository (file://), so Back up now really runs. The v4.12.0 readings
 * (GET /api/sync/overview, /originals, /api/computers, /api/raw-names/*) are
 * answered from scripts/fixtures/backup-v412/readings.json through CDP's
 * Fetch domain — shaped exactly as CONTRACT §1.6/§7/§8 — and /api/sync/status
 * is the REAL answer with the contract's `needs` merged in. After package A
 * merges, the real routes answer instead and the fixtures go.
 * Every press is a REAL POINTER press at the control's centre after a hit
 * test (CDP mouse events), never el.click().
 *
 *   A  needs (b2): ◆ 1 on the rail; "14 changes"; the need row holds the ONE
 *      primary Back up now; the header none.
 *   B  Back up now: the press answers fast (Backing up…), no layout shift;
 *      after it the ◆ leaves, the headline says the wiki is backed up and
 *      never "Everything is backed up" (97 originals), Back up now secondary (b1).
 *   C  the originals drawer (b4): focus on its title, Tab stays inside, Esc
 *      returns focus to the row; Show in Finder sends the domain; the
 *      (H9: no garbled-names fix here — it is Health's, e2e-domain).
 *   D  the connection drawer (b5); E the name drawer (e1): PUT /api/computers/this.
 *   F  Pro (b3): Now · Changes ↑14 ↓3 · Connection.  G  375 px (p3).
 *
 *   node scripts/e2e-backup.mjs [--shots <dir>] [--keep]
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
const FX = JSON.parse(readFileSync(path.join(REPO, 'scripts/fixtures/backup-v412/readings.json'), 'utf8'));

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 200) : '')); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}
if (!findBrowser()) { console.log('⊘ e2e-backup: no Chrome / Chromium / Edge found — skipped.'); process.exit(0); }

// ── the isolated world ─────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-backup-'));
const ws = { domains: path.join(base, 'home', 'Knowledge'), userData: path.join(base, 'userdata'), home: path.join(base, 'home'), remote: path.join(base, 'remote.git') };
mkdirSync(ws.domains, { recursive: true });
mkdirSync(ws.userData, { recursive: true });
const GENV = { ...process.env, HOME: ws.home, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
for (const slug of ['early-computing', 'reading']) {
  mkdirSync(path.join(ws.domains, slug, 'wiki', 'concepts'), { recursive: true });
  writeFileSync(path.join(ws.domains, slug, 'CLAUDE.md'), `# ${slug}\n\nA synthetic domain.\n`);
  writeFileSync(path.join(ws.domains, slug, 'wiki', 'index.md'), `# ${slug}\n`);
  writeFileSync(path.join(ws.domains, slug, 'wiki', 'log.md'), '# log\n');
  writeFileSync(path.join(ws.domains, slug, 'wiki', 'concepts', 'a.md'), '---\ntitle: A\n---\n\n# A\n\nA synthetic page.\n');
}
execFileSync('git', ['init', '-q', '--bare', '-b', 'main', ws.remote], { env: GENV });
const REMOTE_URL = 'file://' + ws.remote;
const FAKE_TOKEN = ['ghp', 'E2Ebackup'.padEnd(36, '0')].join('_');
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains, geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });
const stubLog = path.join(base, 'stub.log');
writeFileSync(stubLog, '');
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData, CURATOR_TEST_DOMAINS_DIR: ws.domains,
  CURATOR_TEST_INSTALL_HOME: ws.home, HEALTH_STUB_LOG: stubLog, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' });
const origin = `http://localhost:${port}`;
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/health-model-stub.mjs'), path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
{
  const r = await fetch(origin + '/api/sync/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ repoUrl: REMOTE_URL, token: FAKE_TOKEN, mode: 'push' }) });
  step('setup: Sync connected to a local bare repository', r.ok, r.status + ' ' + (await r.text()).slice(0, 200));
}

let browser = null;
try {
  browser = await launchBrowser();
  const conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 900, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });

  // v4.13.0 (integrated): this suite draws the Backup page over CONTRACT
  // fixtures (status, overview, computers…) on a server that is NOT connected,
  // where the real PUT /api/sync/auto rightly answers 409 sync-not-configured.
  // So the switch's answers are fixtures here too, the route's own shape; the
  // REAL route is pressed on the connected ONE world (e2e-world-v412, s1) and
  // its rules are test-auto-backup's. The real route must still be served:
  const AUTO_STUB = true;
  step('the real GET /api/sync/auto is served (200)', (await fetch(origin + '/api/sync/auto').catch(() => ({ status: 0 }))).status === 200);
  const autoState = { enabled: false, intervalMin: 15, last: null, nextAt: null };
  // ── the contract readings, answered from the fixtures ─────────────────────
  let mode = 'needs';
  const calls = [];
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const fulfil = (p, status, body) => page.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: status,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(JSON.stringify(body)).toString('base64') }).catch(() => {});
  conn.on(page.sessionId, 'Fetch.requestPaused', async (p) => {
    const u = new URL(p.request.url);
    const at = u.pathname;
    try {
      if (at === '/api/sync/status' && p.responseStatusCode) {
        const { body, base64Encoded } = await page.send('Fetch.getResponseBody', { requestId: p.requestId });
        const real = JSON.parse(base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body);
        const want = mode === 'needs' ? FX.statusNeeds : FX.statusSafe;
        return fulfil(p, 200, { ...real, changesCount: want.changesCount, needs: want.needs, needsCount: want.needsCount, lastSync: real.lastSync || want.lastSync });
      }
      if (at === '/api/sync/overview') return fulfil(p, 200, clone(mode === 'needs' ? FX.overviewNeeds : FX.overviewSafe));
      if (at === '/api/sync/originals') return fulfil(p, 200, clone(FX.originals));
      if (at === '/api/computers' && p.request.method === 'GET') return fulfil(p, 200, clone(FX.computers));
      if (at === '/api/computers/this') { calls.push({ at, body: p.request.postData }); const c = clone(FX.computers.thisComputer); c.name = JSON.parse(p.request.postData || '{}').name || c.defaultName; return fulfil(p, 200, { ok: true, thisComputer: { ...c, published: { state: 'waiting' } }, published: false }); }
      if (at === '/api/raw-names/preview') { calls.push({ at }); return fulfil(p, 200, clone(FX.rawNamesPreview)); }
      if (at === '/api/raw-names/fix') { calls.push({ at, body: p.request.postData }); return fulfil(p, 200, clone(FX.rawNamesFixed)); }
      if (at === '/api/sync/originals/reveal') { calls.push({ at, body: p.request.postData }); return fulfil(p, 200, { ok: true }); }
      // v4.13.0 (CONTRACT §1.7) — the route's answers as fixtures (see above).
      if (at === '/api/sync/auto' && AUTO_STUB) {
        calls.push({ at, method: p.request.method, body: p.request.postData || '' });
        if (p.request.method === 'PUT') {
          let b = null;
          try { b = JSON.parse(p.request.postData || ''); } catch { b = null; }
          if (!b || Object.keys(b).length !== 1 || typeof b.enabled !== 'boolean') return fulfil(p, 400, { ok: false, code: 'invalid-body', error: 'invalid body' });
          autoState.enabled = b.enabled;
          autoState.nextAt = b.enabled ? new Date(Date.now() + 15 * 60000).toISOString() : null;
        }
        return fulfil(p, 200, { ok: true, ...autoState });
      }
    } catch { /* fall through */ }
    page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
  });
  await page.send('Fetch.enable', { patterns: [
    { urlPattern: '*/api/sync/status', requestStage: 'Response' },
    ...['*/api/sync/overview', '*/api/sync/originals', '*/api/sync/originals/reveal', '*/api/computers', '*/api/computers/this', '*/api/raw-names/*', ...(AUTO_STUB ? ['*/api/sync/auto'] : [])]
      .map((urlPattern) => ({ urlPattern, requestStage: 'Request' })),
  ] });

  await page.navigate(origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'sync'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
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
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const hitTest = (sel) => page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { ok: false, why: 'missing' };
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return { ok: false, why: 'no box' };
    const x = r.x + r.width / 2; const y = r.y + r.height / 2;
    const top = document.elementFromPoint(x, y);
    return { ok: !!top && (top === el || el.contains(top)), x, y, why: top ? top.tagName + '.' + String(top.className).slice(0, 60) : 'null' };
  }, sel);
  const press = async (sel) => {
    const h = await hitTest(sel);
    if (!h.ok) throw new Error('real-pointer press refused on ' + sel + ': ' + h.why);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
  };
  const key = async (k, code, keyCode, mods = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode, modifiers: mods });
  };
  const words = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, sel);
  const badge = () => page.evaluate(() => { const b = document.querySelector('#rail .rail-btn[data-view="sync"] .rail-badge'); return b ? { need: b.classList.contains('rail-need'), text: b.textContent.trim() } : null; });
  const activeId = () => page.evaluate(() => { const a = document.activeElement; return a === document.body ? 'BODY' : (a && (a.id || a.className)) || ''; });
  const drawerOpen = () => page.evaluate(() => !!document.querySelector('#reader-root [data-kit-drawer]'));
  const noSideways = () => page.evaluate(() => { const m = document.querySelector('main.main') || document.scrollingElement; return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
  const reloadPage = async () => { await page.evaluate(() => location.reload()); await until('the Backup page', () => !!document.querySelector('.syn-v412 [data-syn-glance]'), null, 40000); await delay(900); };

  // ═══ A. needs (b2) ═══════════════════════════════════════════════════════
  await until('the Backup page', () => !!document.querySelector('.syn-v412 [data-syn-glance]'), null, 40000);
  await until('the rail ◆', () => !!document.querySelector('#rail .rail-btn[data-view="sync"] .rail-need'), null, 20000);
  await delay(800);
  const b0 = await badge();
  step('A: the rail Backup item carries ◆ 1 for the one need', b0 && b0.need && b0.text === '1', JSON.stringify(b0));
  step('A: the picture’s line says the need: "14 changes not backed up · the oldest is 4 days old" (D5)', /^14 changes not backed up · the oldest is 4 days old/.test(await words('#syn-line')), await words('#syn-line'));
  const prim = await page.evaluate(() => ({ n: document.querySelectorAll('.syn-v412 .btn-primary').length, inNeed: !!document.querySelector('#syn-line #btn-sync-now'), header: !!document.querySelector('.syn-v412 .kit-op-acts #btn-sync-now.btn-primary') }));
  step('A: ONE primary — Back up now at the top right, where it stays while it runs; none in the line (v4.22.0)', prim.n === 1 && !prim.inNeed && prim.header, JSON.stringify(prim));
  step('A: and no band says it twice', !(await words('.syn-v412 .kit-band-needs')));
  await shot('b2-backup-needs-you');

  // ═══ B. Back up now: fast, no shift; the ◆ leaves (b1) ═══════════════════
  await page.evaluate(() => {
    window.__cls = 0; window.__t = { down: 0, busy: 0 };
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: false }); } catch { /* no API */ }
    document.addEventListener('pointerdown', () => { window.__t.down = performance.now(); }, { capture: true, once: true });
    const mo = new MutationObserver(() => { const b = document.getElementById('btn-sync-now'); if (!window.__t.busy && b && (b.disabled || b.getAttribute('aria-disabled') === 'true' || /Backing up/.test(b.textContent))) { window.__t.busy = performance.now(); } });
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  mode = 'safe';
  await press('#btn-sync-now');
  await until('the run to start or end', () => window.__t.busy > 0, null, 10000);
  const lat = await page.evaluate(() => Math.round(window.__t.busy - window.__t.down));
  step('B: the press answers within 300 ms (Backing up… / disabled)', lat >= 0 && lat < 300, lat + ' ms');
  await until('the run to settle', () => { const b = document.getElementById('btn-sync-now'); return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && !/Backing up/.test(b.textContent); }, null, 60000);
  await until('the ◆ to leave', () => !document.querySelector('#rail .rail-btn[data-view="sync"] .rail-need'), null, 20000);
  await delay(800);
  step('B: after Back up now the rail ◆ is gone (no badge with nothing unsafe)', (await badge()) === null, JSON.stringify(await badge()));
  const cls = await page.evaluate(() => window.__cls);
  step('B: no layout shift from the press (CLS < 0.1)', cls < 0.1, cls.toFixed(3));
  const head = await words('#syn-line .kl-words b');
  step('B: "Your knowledge is backed up"; the row says 97 original files are only on this computer', head === 'Your knowledge is backed up' && /97 original files are only on this computer/.test(await words('[data-kit-row="originals"]')), head);
  step('B: never "Everything is backed up" while originals are only here', !/Everything is backed up/.test(await words('.syn-v412')));
  step('B: Back up now is secondary with nothing to send', await page.evaluate(() => { const b = document.getElementById('btn-sync-now'); return !!b && b.classList.contains('btn-secondary') && !document.querySelector('.syn-v412 .btn-primary'); }));
  step('B: no Changes row at 0; the originals row says ○ Not in the backup', await page.evaluate(() => !document.querySelector('[data-kit-row="changes"]') && /Not in the backup/.test((document.querySelector('[data-kit-row="originals"]') || {}).textContent || '')));
  await shot('b1-backup-safe');

  // ═══ C. the originals drawer (b4) ════════════════════════════════════════
  await press('#syn-open-originals');
  await until('the originals drawer', () => /Original files on this computer only/.test((document.querySelector('#reader-root') || {}).textContent || ''), null, 10000);
  await delay(400);
  step('C: focus lands on the drawer’s title', (await activeId()) === 'kit-drawer-title', await activeId());
  const dr = await words('#reader-root');
  step('C: 97 files · 412 MB · in 6 domains; Show in Finder ×6; the Time Machine line; Copy the list',
    /97 files · 412 MB · in 6 domains/.test(dr) && (dr.match(/Show in Finder/g) || []).length >= 6 && /Time Machine: no backup disk is set up on this computer/.test(dr) && /Copy the list/.test(dr), dr.slice(0, 300));
  let inside = true;
  for (let i = 0; i < 24; i++) {
    await key('Tab', 'Tab', 9);
    if (!(await page.evaluate(() => { const r = document.getElementById('reader-root'); return !!r && r.contains(document.activeElement); }))) { inside = false; break; }
  }
  step('C: Tab stays inside the drawer (the focus trap)', inside);
  await shot('b4-keep-a-copy-drawer');
  await press('#reader-root [data-syn-act="reveal"]');
  await delay(400);
  const rv = calls.filter((c) => c.at === '/api/sync/originals/reveal').pop();
  step('C: Show in Finder sends POST /api/sync/originals/reveal {domain}', rv && JSON.parse(rv.body).domain === 'early-computing', rv && rv.body);
  // H9 (fix round 2): the garbled-names fix is Health's only (e2e-domain
  // drives it there); the drawer opens on ONE verdict. RETIRED BY NAME here:
  // 'C: the preview names the new name, what it was, and a skipped file',
  // 'C: Fix sends the preview’s basis; the outcome says where to undo it',
  // 'C: focus never falls to body after the fix'.
  step('C H9: the drawer opens on one verdict and holds no garbled-names fix', /Only on [^—]+ — a lost disk loses them\./.test(dr) && !/garbled/i.test(dr) && !(await page.evaluate(() => !!document.getElementById('syn-gb-open'))), dr.slice(0, 200));
  await key('Escape', 'Escape', 27);
  await delay(500);
  step('C: Esc closes the drawer and returns focus to the row', !(await drawerOpen()) && (await activeId()) === 'syn-open-originals', await activeId());

  // ═══ D. the connection drawer (b5) ═══════════════════════════════════════
  await press('#syn-open-connection');
  await until('the connection drawer', () => /Connected to/.test((document.querySelector('#reader-root .kit-drawer-title') || {}).textContent || ''), null, 10000);
  await delay(400);
  const cd = await words('#reader-root');
  step('D: the GitHub token with Open GitHub access · the no-undo note · Disconnect… bottom left',
    /GitHub token/.test(cd) && /on this computer only/.test(cd) && /Open GitHub access/.test(cd) && !/Replace GitHub token/.test(cd) && /can’t undo a backup/.test(cd) && await page.evaluate(() => !!document.querySelector('#reader-root .kit-drawer-foot-start [data-syn-dr="disconnect"]')), cd.slice(0, 300));
  await shot('b5-connection-drawer');
  // v4.13.0 (N-5, §6-4): the ONE automatic-backup switch — off by default, a real press turns it on.
  await until('the automatic-backup switch', () => !!document.getElementById('syn-auto-switch'), null, 10000);
  const sw0 = await page.evaluate(() => { const s = document.getElementById('syn-auto-switch'); return { checked: s.getAttribute('aria-checked'), row: (s.closest('.kit-drawer-row') || {}).textContent.replace(/\s+/g, ' ') }; });
  step('D v4.13.0: the switch reads "Back up automatically while The Curator is open · every 15 min · sends only", OFF by default',
    sw0.checked === 'false' && /Back up automatically while The Curator is open · every 15 min · sends only/.test(sw0.row) && /every backup is a press/.test(sw0.row), JSON.stringify(sw0));
  await press('#syn-auto-switch');
  await until('the switch is on', () => { const s = document.getElementById('syn-auto-switch'); return s && s.getAttribute('aria-checked') === 'true'; }, null, 10000);
  const sw1 = await page.evaluate(() => ({ row: (document.getElementById('syn-auto-switch').closest('.kit-drawer-row') || {}).textContent.replace(/\s+/g, ' '), focus: document.activeElement && document.activeElement.id }));
  step('D v4.13.0: a real press turns it on (PUT {enabled:true} only), the line says when it runs, focus stays on the switch',
    /the first automatic backup is within 15 min/.test(sw1.row) && sw1.focus === 'syn-auto-switch' && calls.some((c) => c.at === '/api/sync/auto' && c.method === 'PUT' && c.body === '{"enabled":true}') === AUTO_STUB,
    JSON.stringify({ sw1, calls: calls.filter((c) => c.at === '/api/sync/auto') }));
  step('D v4.13.0: the switch row lays out as a drawer line (its words one or two lines wide, never a ragged column)',
    await page.evaluate(() => { const t = document.querySelector('#reader-root .syn-auto-item .kit-drawer-row-title'); const r = t && t.getBoundingClientRect(); return !!r && r.width > 250 && r.height < 48; }));
  await shot('b5b-connection-auto-on');
  await press('#syn-auto-switch');
  await until('the switch is off again', () => { const s = document.getElementById('syn-auto-switch'); return s && s.getAttribute('aria-checked') === 'false'; }, null, 10000);
  step('D v4.13.0: pressed again, it is off again', true);
  await key('Escape', 'Escape', 27);
  await delay(400);

  // ═══ E. the name drawer (e1) ════════════════════════════════════════════
  await press('#syn-cn-rename');
  await until('the name drawer', () => !!document.getElementById('cn-name-input'), null, 10000);
  await delay(400);
  step('E: one field prefilled "Mac mini", the OS-name hint, your other computers', await page.evaluate(() => document.getElementById('cn-name-input').value === 'Mac mini')
    && /Sam’s Mac mini/.test(await words('#reader-root')) && /MacBook Pro/.test(await words('#reader-root')));
  await shot('e1-name-this-computer');
  await page.evaluate(() => { const i = document.getElementById('cn-name-input'); i.focus(); i.select(); });
  await page.send('Input.insertText', { text: 'Studio' });
  await press('#cn-save');
  await until('the drawer to close', () => !document.getElementById('cn-name-input'), null, 10000);
  const put = calls.filter((c) => c.at === '/api/computers/this').pop();
  step('E: Save the name sends PUT /api/computers/this {name:"Studio"}', put && JSON.parse(put.body).name === 'Studio', put && put.body);
  await delay(400);
  step('E: focus goes back to Rename', (await activeId()) === 'syn-cn-rename', await activeId());

  // ═══ F. Pro (b3) ═════════════════════════════════════════════════════════
  mode = 'needs';
  await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'pro' }) }); });
  await reloadPage();
  const tabsSeen = await page.evaluate(() => [...document.querySelectorAll('.syn-v412 [role="tab"]')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()));
  step('F: Pro tabs Now · Changes ↑14 ↓3 · Connection', JSON.stringify(tabsSeen) === JSON.stringify(['Now', 'Changes ↑14 ↓3', 'Connection']), JSON.stringify(tabsSeen));
  step('F: Pro keeps ONE primary (the need’s Back up now)', await page.evaluate(() => document.querySelectorAll('.syn-v412 .btn-primary').length === 1));
  await shot('b3-backup-pro');
  await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'simple' }) }); });

  // ═══ G. 375 px (p3) ══════════════════════════════════════════════════════
  mode = 'safe';
  await page.setViewport(375, 812, 2);
  await reloadPage();
  step('G: 375 px — no sideways scroll', await noSideways());
  step('G: 375 px — the glance stacks (nodes one under another)', await page.evaluate(() => { const n = [...document.querySelectorAll('#syn-live .kl-place, #syn-live .syn-out')].map((e) => e.getBoundingClientRect()); return n.length === 3 && n[1].top > n[0].bottom && n[2].top > n[1].bottom; }));
  await shot('p3-backup-375');
  await page.setViewport(1440, 900, 1);
} catch (err) {
  step('the run itself', false, err && err.stack ? err.stack : String(err));
  console.log(serverLog.split('\n').slice(-20).join('\n'));
} finally {
  try { if (browser) await browser.close(); } catch { /* gone */ }
  child.kill();
  if (!KEEP) rmSync(base, { recursive: true, force: true });
}
console.log('\n' + '─'.repeat(60));
console.log((failed ? 'FAIL' : 'PASS') + ' — e2e-backup ' + passed + '/' + failed);
process.exit(failed ? 1 : 0);
