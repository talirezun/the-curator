#!/usr/bin/env node
/**
 * e2e-sync.mjs — the Sync page on the kit (phase 5, CONTRACT-sync-v480),
 * DRIVEN IN A REAL BROWSER (LIVE_LOCAL).
 *
 * An ISOLATED world: its own knowledge folder, user-data folder and a FAKE
 * HOME; CURATOR_NO_OPEN; the model stubbed (no provider call is possible).
 * The GitHub backup is a LOCAL BARE REPOSITORY (`file://…`), and a second
 * clone of it plays "another computer" — no network, no GitHub, no token.
 * Every press is a REAL POINTER press at the control's centre after a hit
 * test (CDP mouse events), never el.click().
 *
 *   1  not connected: the header, today's connect card, no sidebar column;
 *      (Amendment 1) another copy's connection at ~/.knowledge-git, to a
 *      different repository: the card names the folder and the repository;
 *      Use that repository instead (the adopt card, then Cancel); Set that
 *      connection aside… (confirm, Keep it, again, Set it aside: renamed on
 *      disk, the outcome with its undo, focus on Connect, 375 px);
 *      then connect through the card (Push my wiki).
 *   2  Simple: ONE sentence, the Up / Down / Shared Brain rows, no tabs, no
 *      Push only, the quiet "More in Pro" line; "···" › Replace token… opens
 *      the form with focus in its field, Cancel puts focus on "···";
 *      Disconnect… opens today's confirm with focus on Cancel.
 *   3  (server restarted, so the remote check is fresh) another computer has
 *      pushed: the sentence and the Down row count it; the Up row counts the
 *      local changes.
 *   4  Pro: the figure strip, Now · Changes · Connection; By domain and Files
 *      from /api/sync/pending, Up/Down, the filter keeping its caret; the
 *      Connection tab's folder (~-relative) and token fact; Push only refused
 *      by GitHub (an error in full); Pull only; Push only.
 *   5  the deletion question in BOTH modes: Cancel changes nothing; Delete
 *      them runs; focus never on body.
 *   6  a token error (the one forced response: GitHub cannot be asked
 *      offline) opens Replace token beside it; Check and save (forced OK).
 *   7  375 px in both modes: no sideways scroll; both themes.
 *   8  Disconnect: the page returns to the connect card, focus in its field.
 *   Sync fix round: a cold load parks focus on #main; the foreign card's
 *   clean address on its own line; Use that repository keeps and puts back
 *   what was typed; the set-aside outcome survives a visit; focus on Back up now
 *   after Connect; the deletion question survives a visit; a FAILED status
 *   read (forced 500) says so with Try again and no form; 375 px labels and
 *   tiles break only at a space; the held connect card is released on
 *   /status alone with slow reads out (8b); and Use that repository instead
 *   driven to a finished sync (9).
 *
 *   node scripts/e2e-sync.mjs [--shots <dir>] [--keep]
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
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
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 900) : '')); }
  return !!ok;
}
if (!findBrowser()) {
  console.log('⊘ e2e-sync: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── the isolated world ─────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-sync-'));
const ws = {
  domains: path.join(base, 'home', 'Knowledge'), userData: path.join(base, 'userdata'), home: path.join(base, 'home'),
  remote: path.join(base, 'remote.git'), other: path.join(base, 'other'),
};
mkdirSync(ws.domains, { recursive: true });
mkdirSync(ws.userData, { recursive: true });
const GENV = { ...process.env, HOME: ws.home, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
const git = (cwd, ...a) => execFileSync('git', a, { cwd, env: GENV, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const page1 = (title) => `---\ntitle: ${title}\n---\n\n# ${title}\n\nA synthetic page.\n`;
function seedDomain(root, slug, pages) {
  mkdirSync(path.join(root, slug, 'wiki', 'concepts'), { recursive: true });
  writeFileSync(path.join(root, slug, 'CLAUDE.md'), `# ${slug}\n\nA synthetic domain.\n`);
  writeFileSync(path.join(root, slug, 'wiki', 'index.md'), `# ${slug}\n`);
  writeFileSync(path.join(root, slug, 'wiki', 'log.md'), `# log\n`);
  for (const p of pages) writeFileSync(path.join(root, slug, 'wiki', 'concepts', p + '.md'), page1(p));
}
seedDomain(ws.domains, 'articles', ['retry-storm', 'payments-team', 'old-note', 'circuit-breaker', 'backoff', 'idempotency', 'rate-limit', 'jitter']);
seedDomain(ws.domains, 'work', ['standup', 'roadmap']);
seedDomain(ws.domains, 'lectures', ['week-1']);
execFileSync('git', ['init', '-q', '--bare', '-b', 'main', ws.remote], { env: GENV });
const REMOTE_URL = 'file://' + ws.remote;
// Amendment 1: another copy of The Curator's connection, beside the knowledge
// folder (~/.knowledge-git), pointing at a DIFFERENT repository.
const FRIEND = path.join(base, 'friend.git');
execFileSync('git', ['init', '-q', '--bare', '-b', 'main', FRIEND], { env: GENV });
const FRIEND_URL = 'file://' + FRIEND;
{
  const og = path.join(ws.home, '.knowledge-git');
  const gd = (...a) => execFileSync('git', ['--git-dir=' + og, '--work-tree=' + ws.domains, ...a], { env: GENV, stdio: ['ignore', 'pipe', 'pipe'] });
  execFileSync('git', ['init', '-q', '--bare', og], { env: GENV });
  gd('config', 'core.bare', 'false');
  gd('remote', 'add', 'origin', FRIEND_URL);
}
// A token in GitHub's shape, built at run time (no credential-shaped literal in the repository).
const FAKE_TOKEN = ['ghp', 'E2Esynthetic'.padEnd(36, '0')].join('_');
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains,
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });
const stubLog = path.join(base, 'stub.log');
writeFileSync(stubLog, '');

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData,
  CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home, HEALTH_STUB_LOG: stubLog,
  GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' });
let child = null;
let serverLog = '';
const origin = `http://localhost:${port}`;
async function startServer() {
  child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/health-model-stub.mjs'), path.join(REPO, 'src', 'server.js')],
    { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (d) => { serverLog += d; });
  child.stderr.on('data', (d) => { serverLog += d; });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) return; } catch { /* not yet */ } await delay(200); }
  throw new Error('the server did not start');
}
async function stopServer() {
  if (!child) return;
  const c = child;
  child = null;
  await new Promise((res) => { c.once('exit', res); c.kill(); setTimeout(res, 4000); });
}
await startServer();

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
    await delay(250);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const fullShot = async (name) => {
    if (!SHOTS) return;
    // The whole column: the main pane scrolls, so it is grown for the capture and put back.
    const h = await page.evaluate(() => { const m = document.querySelector('main.main'); return m ? Math.min(6000, m.scrollHeight + 40) : 1000; });
    const vp = await page.evaluate(() => [innerWidth, innerHeight]);
    await page.setViewport(vp[0], Math.max(vp[1], h), 1);
    await delay(350);
    await shot(name);
    await page.setViewport(vp[0], vp[1], vp[0] < 500 ? 2 : 1);
    await delay(250);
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
    return { ok: hit, x, y, why: hit ? '' : 'covered by ' + d(top) };
  }, sel, which);
  const press = async (sel, which = 0) => {
    const h = await hitTest(sel, which);
    if (!h.ok) throw new Error('real-pointer press refused on ' + sel + ' [' + which + ']: ' + h.why);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    return h;
  };
  const typeText = async (text) => { await page.send('Input.insertText', { text }); };
  const key = async (k, code, keyCode) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode });
  };
  const active = () => page.evaluate(() => { const a = document.activeElement; return a ? { id: a.id || '', body: a === document.body, act: a.getAttribute && a.getAttribute('data-syn-act'), tab: a.getAttribute && a.getAttribute('data-kit-tab'), text: (a.textContent || '').trim().slice(0, 40) } : null; });
  const notBody = () => page.evaluate(() => !!document.activeElement && document.activeElement !== document.body);
  const sentence = () => page.evaluate(() => { const p = document.querySelector('.syn-page .kit-op-status'); return p ? p.textContent : null; });
  const noSideways = () => page.evaluate(() => {
    const m = document.querySelector('main.main') || document.scrollingElement;
    return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
  });
  // What sticks out, when something does (a diagnostic for a failed check).
  const widest = () => page.evaluate(() => [...document.querySelectorAll('.syn-page *')]
    .filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && e.getClientRects().length)
    .slice(-4).map((e) => e.tagName + '.' + String(e.className).slice(0, 50) + ' r=' + Math.round(e.getBoundingClientRect().right)).join(' | '));
  const setPro = async (on) => {
    await page.evaluate(async (v) => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v ? 'pro' : 'simple' }) }); }, on);
    await page.evaluate(() => location.reload());
    await until('the page after a mode change', (want) => document.documentElement.getAttribute('data-pro') === want && !!document.querySelector('.syn-page .kit-op-status'), on ? 'on' : 'off', 30000);
    await delay(700);
  };
  const settled = async (label) => {
    await until(label || 'the run to settle', () => {
      const b = document.getElementById('btn-sync-now');
      return b && !b.disabled && !/Syncing/.test(b.textContent);
    }, null, 60000);
    await delay(500);
  };
  // ONE Fetch.requestPaused listener for the whole run; each step sets the
  // policy (a forced answer, a delay, a failure) and Fetch.disable ends it.
  let onPaused = null;
  conn.on(page.sessionId, 'Fetch.requestPaused', async (p) => {
    if (onPaused) { try { await onPaused(p); return; } catch { /* fall through */ } }
    page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
  });
  const fulfil = (p, status, body) => page.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: status,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(JSON.stringify(body)).toString('base64') }).catch(() => {});
  const goTo = async (view) => {
    await press('#rail [data-view="' + view + '"]:not(.rail-home)');
    await delay(500);
  };
  // v4.12.0 (b5): Replace token… and Disconnect… live in the Connection
  // drawer (no "···" menu on the Backup page). RETIRED BY NAME: the "···"
  // menu's token/disconnect entries and 'focus on "···"' after Cancel.
  const connAct = async (value) => {
    await press('#syn-open-connection');
    await until('the connection drawer', () => !!document.querySelector('#reader-root [data-syn-act="token-open"]'), null, 8000);
    await press(value === 'token' ? '#reader-root [data-syn-act="token-open"]' : '#syn-dr-disconnect');
    await delay(300);
  };
  const menu = async (value) => {
    await press('#sync-more');
    await until('the "···" menu', () => !!document.querySelector('[role="listbox"] [data-lb-value]'), null, 5000);
    await press('[role="listbox"] [data-lb-value="' + value + '"]');
    await delay(400);
  };

  // ═══ 1. Not connected ═══════════════════════════════════════════════════
  await until('the Sync page', () => !!document.querySelector('.syn-page .kit-op-status'), null, 40000);
  // v4.17.0 (P2, owner A8): the page SHOWS, Setup DOES — not connected, the
  // page's ONE connect control is the door into Setup › Backup › Connect.
  await until('the door into Setup', () => !!document.getElementById('syn-connect-door'), null, 20000);
  step('not connected: one sentence', /^Not connected\./.test(await sentence()), await sentence());
  // B-25 (2026-12-02): the place reads Backup on screen — the rail caption and
  // the page's kicker and title; the view id stays sync.
  step('Backup on screen: rail caption, kicker and title "Backup and your computers"', await page.evaluate(() => {
    const cap = document.querySelector('#rail [data-view="sync"] .rail-cap');
    const k = document.querySelector('.syn-page .kit-op-kicker');
    const t = document.querySelector('.syn-page .kit-op-title');
    return !!cap && cap.textContent.trim() === 'Backup' && !!k && k.textContent.trim() === 'Backup' && !!t && t.textContent.trim() === 'Backup and your computers';
  }));
  step('a COLD load of Sync: focus parked on #main, never body (audit 12)', await page.evaluate(() => document.activeElement && document.activeElement.id === 'main'), JSON.stringify(await active()));
  step('not connected: ONE connect control on the page — the door, no form, no second Connect', await page.evaluate(() =>
    !document.getElementById('setup-repo-url') && !document.getElementById('btn-sync-connect')
    && [...document.querySelectorAll('.syn-page button')].filter((b) => /^Connect/.test(b.textContent.trim())).length === 1));
  // The door, pressed for real: Setup opens docked at Backup › Connect (F's backup-connect flow).
  await press('#syn-connect-door');
  await until('Setup at Backup › Connect', () => !!document.querySelector('[data-su-flow="backup-connect"]'), null, 15000);
  step('the door opens Setup at Backup › Connect, the repository field there', await page.evaluate(() => !!document.querySelector('[data-su-flow="backup-connect"] #su-bk-repo')));
  await key('Escape', 'Escape', 27);
  await delay(500);
  step('closing Setup returns focus to the door (never body)', (await active()).id === 'syn-connect-door', JSON.stringify(await active()));
  // The page keeps the connect that needs a choice (Setup hands those back here), behind ONE link.
  await press('.syn-page [data-syn-act="connect-here"]');
  await until('the connect card', () => !!document.getElementById('setup-repo-url'), null, 20000);
  step('…"choose how they combine" opens the form in place, focus in its first field, the door gone', (await active()).id === 'setup-repo-url'
    && await page.evaluate(() => !document.getElementById('syn-connect-door')), JSON.stringify(await active()));
  step('not connected: today\'s connect card, its three starting directions', await page.evaluate(() =>
    [...document.querySelectorAll('.sync-setup-field .theme-seg-btn')].map((b) => b.dataset.mode).join() === 'push,merge,pull'));
  step('no sidebar column while Sync is mounted', await page.evaluate(() => document.documentElement.hasAttribute('data-no-sidebar')
    && getComputedStyle(document.getElementById('sidebar')).display === 'none'));
  await shot('01-not-connected-1440-dark');
  // ═══ 1b. Amendment 1: "Another install already syncs this folder" ═══════
  // Another copy of The Curator left its connection at ~/.knowledge-git, the
  // knowledge folder's sibling, pointing at a different repository.
  await press('#setup-repo-url');
  await typeText(REMOTE_URL);
  await press('#setup-token');
  await typeText(FAKE_TOKEN);
  await press('#btn-sync-connect');
  await until('the foreign card', () => !!document.querySelector('[data-sync-decision="foreign"]'), null, 30000);
  const fWords = await page.evaluate(() => document.querySelector('[data-sync-decision="foreign"]').textContent.replace(/\s+/g, ' '));
  step('foreign: the card names the folder that holds the other connection and its repository', /keeps its Backup connection in ~\/\.knowledge-git\./.test(fWords) && /friend\.git/.test(fWords), fWords);
  step('foreign: the repository is the CLEAN address, on a line of its own (never https://***@…)', await page.evaluate((u) => {
    const line = document.querySelector('[data-sync-decision="foreign"] .sync-decision-repo-line');
    return !!line && line.textContent.trim() === u && !/\*\*\*/.test(document.querySelector('[data-sync-decision="foreign"]').textContent);
  }, FRIEND_URL), await page.evaluate(() => (document.querySelector('.sync-decision-repo-line') || {}).textContent));
  step('foreign: two ways out — Use that repository instead, Set that connection aside…', await page.evaluate(() =>
    !!document.getElementById('btn-foreign-use') && !!document.getElementById('btn-foreign-aside')));
  step('foreign: focus on the card\'s first action, never body', (await active()).id === 'btn-foreign-use', JSON.stringify(await active()));
  await shot('01b-foreign-card-1440-dark');
  await press('#btn-foreign-use');
  await until('the adopt card', () => !!document.querySelector('.sync-decision') && /This folder is already backed up/.test(document.querySelector('.sync-decision').textContent), null, 30000);
  step('Use that repository instead: the address is that repository and the card says it joins it, files unchanged', await page.evaluate((u) =>
    document.getElementById('setup-repo-url').value === u && /nothing in your folder is changed/.test(document.querySelector('.sync-decision').textContent), FRIEND_URL));
  step('Use that repository instead: focus on the adopt card\'s Connect', (await active()).id === 'btn-decide-go', JSON.stringify(await active()));
  step('...the adopt card says what was typed (never overwritten silently, audit 9)', await page.evaluate((t) =>
    (document.querySelector('[data-sync-typed]') || {}).textContent.includes('You typed ' + t), REMOTE_URL), await page.evaluate(() => (document.querySelector('[data-sync-typed]') || {}).textContent));
  await shot('01c-foreign-use-adopt-1440-dark');
  await press('#btn-decide-cancel');
  await delay(300);
  step('Cancel: focus back on Connect (never body)', (await active()).id === 'btn-sync-connect', JSON.stringify(await active()));
  step('...and the address typed is put back', await page.evaluate((t) => document.getElementById('setup-repo-url').value === t, REMOTE_URL),
    await page.evaluate(() => document.getElementById('setup-repo-url').value));
  await press('#setup-repo-url');
  await page.evaluate(() => document.getElementById('setup-repo-url').select());
  await typeText(REMOTE_URL);
  await press('#btn-sync-connect');
  await until('the foreign card again', () => !!document.getElementById('btn-foreign-aside'), null, 30000);
  await press('#btn-foreign-aside');
  await until('the set-aside confirm', () => !!document.querySelector('[data-sync-decision="foreign-aside"]'), null, 5000);
  const cWords = await page.evaluate(() => document.querySelector('[data-sync-decision="foreign-aside"]').textContent.replace(/\s+/g, ' '));
  step('Set that connection aside…: a confirm that names the folder and the new name; nothing is deleted', /rename the folder ~\/\.knowledge-git to \.knowledge-git-set-aside-\d{4}-\d\d-\d\d/.test(cWords) && /Nothing is deleted/.test(cWords), cWords);
  step('the confirm: focus on Keep it', (await active()).id === 'btn-aside-keep', JSON.stringify(await active()));
  await shot('01d-foreign-aside-confirm-1440-dark');
  await press('#btn-aside-keep');
  await delay(300);
  step('Keep it: back to the card, focus on Set that connection aside…, the folder still there', (await active()).id === 'btn-foreign-aside' && existsSync(path.join(ws.home, '.knowledge-git', 'HEAD')), JSON.stringify(await active()));
  await press('#btn-foreign-aside');
  await until('the set-aside confirm again', () => !!document.getElementById('btn-aside-go'), null, 5000);
  await press('#btn-aside-go');
  await until('the set-aside outcome', () => !!document.querySelector('[data-sync-aside-outcome]'), null, 20000);
  const oWords = await page.evaluate(() => document.querySelector('[data-sync-aside-outcome]').textContent.replace(/\s+/g, ' '));
  const asideName = (/(\.knowledge-git-set-aside-\d{4}-\d\d-\d\d(?:-\d+)?)/.exec(oWords) || [])[1];
  step('Set it aside: the outcome says where it went and how to undo', /~\/\.knowledge-git is now ~\/\.knowledge-git-set-aside-/.test(oWords) && /To undo, rename/.test(oWords), oWords);
  step('on disk: renamed beside the knowledge folder, never deleted', !!asideName && !existsSync(path.join(ws.home, '.knowledge-git')) && existsSync(path.join(ws.home, asideName, 'HEAD')), asideName);
  step('the outcome: focus on Connect', (await active()).id === 'btn-sync-connect', JSON.stringify(await active()));
  await shot('01e-foreign-aside-outcome-1440-dark');
  await page.setViewport(375, 812, 2);
  await delay(400);
  step('375 px: the outcome and the form, no sideways scroll', await noSideways(), await widest());
  step('375 px: the starting directions never break mid-word or run into the hint (audit 10)', await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.sync-setup-field .theme-seg-btn')];
    const hint = document.querySelector('.sync-mode-hint').getBoundingClientRect();
    const track = document.querySelector('.sync-setup-field .theme-segmented').getBoundingClientRect();
    return btns.length === 3 && btns.every((b) => { const r = b.getBoundingClientRect(); return r.height <= 30 && b.scrollWidth <= b.clientWidth + 1 && r.bottom <= track.bottom + 0.5 && r.right <= track.right + 0.5; })
      && hint.top >= track.bottom - 0.5;
  }), await page.evaluate(() => [...document.querySelectorAll('.sync-setup-field .theme-seg-btn')].map((b) => { const r = b.getBoundingClientRect(); return Math.round(r.top) + ':' + Math.round(r.height) + ':' + b.scrollWidth + '/' + b.clientWidth; }).join(' ')));
  await shot('01f-foreign-aside-outcome-375-dark');
  await page.setViewport(1440, 1000, 1);
  await delay(300);
  // The outcome is KEPT until this computer connects (audit 6): a visit
  // elsewhere and back still shows where the folder went and how to undo it.
  await goTo('domains'); // the three-brain rail: Chat is hosted (Ask), not on the rail
  await goTo('sync');
  await until('the connect card after a visit', () => !!document.getElementById('setup-repo-url') && !document.getElementById('setup-repo-url').closest('[inert]'), null, 20000);
  step('the set-aside outcome survives a visit elsewhere (kept until connected)', await page.evaluate(() => /To undo, rename/.test((document.querySelector('[data-sync-aside-outcome]') || {}).textContent || '')));
  await press('#setup-repo-url');
  await page.evaluate(() => document.getElementById('setup-repo-url').select());
  await typeText(REMOTE_URL);
  await press('#setup-token');
  await typeText(FAKE_TOKEN);
  await press('#btn-sync-connect');
  // v4.12.0 (B, b1/b2): the connected page is the Backup page.
  await until('connected', () => !!document.querySelector('.syn-page.syn-v412') && !!document.getElementById('btn-sync-now'), null, 60000);
  await delay(300);
  step('a successful Connect puts focus on Back up now, never body (audit M3)', (await active()).id === 'btn-sync-now', JSON.stringify(await active()));
  // RETIRED BY NAME (v4.12.0, the Backup page replaces the Sync page): 'right
  // after connecting, the Down row is read' — the glance's GitHub edge says it.
  await delay(600);

  // ═══ 2. Simple, connected ═══════════════════════════════════════════════
  step('opens in Simple (Pro off)', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off'));
  const s1 = await sentence();
  // RETIRED BY NAME (v4.12.0 Backup page): 'ONE sentence: repository, last
  // synced, both directions', 'the Up, Down and Shared Brain rows', 'Simple:
  // the quiet lines (no undo; …)' — the headline rule (C-11), the glance and
  // the three rows replace them; the no-undo note is in the Connection drawer.
  step('the headline: backed up, never "Everything is backed up" unless no original is only here (C-11)', /^(Everything is backed up\.|Your knowledge is backed up\.)/.test(s1.trim()), s1);
  step('the Connection row, the glance (this computer ⇄ GitHub)', await page.evaluate(() => !!document.querySelector('[data-kit-row="connection"]') && !!document.querySelector('.syn-gl [data-gl-this]')));
  step('Simple: no tab strip, no figure strip, no Send only / Get updates only', await page.evaluate(() =>
    !document.querySelector('.syn-page [role="tablist"], .syn-page .cur-ov, #btn-sync-push, #btn-sync-pull')));
  step('Simple: the quiet line (plain markdown in your own repository; More in Pro)', await page.evaluate(() =>
    /Plain markdown in your own GitHub repository/.test((document.querySelector('.syn-quiet-line') || {}).textContent || '') && /More in Pro/.test(document.querySelector('.syn-quiet-line').textContent)));
  step('the old sidebar list "Domains backed up" is gone', await page.evaluate(() => !/DOMAINS BACKED UP/i.test(document.body.textContent)));
  await fullShot('02-simple-connected-1440-dark');

  await connAct('token');
  step('Connection › Replace token…: the form opens with focus in its field', await page.evaluate(() => document.activeElement && document.activeElement.id === 'sync-token-input'), JSON.stringify(await active()));
  await shot('03-simple-replace-token-1440-dark');
  await press('#btn-token-cancel');
  await delay(300);
  step('Cancel: the form goes, focus on Back up now (never body)', (await active()).id === 'btn-sync-now', JSON.stringify(await active()));
  await connAct('disconnect');
  step('Connection › Disconnect: today\'s confirm, focus on its Cancel', await page.evaluate(() => !!document.getElementById('btn-disconnect-confirm') && document.activeElement && document.activeElement.id === 'btn-disconnect-cancel'), JSON.stringify(await active()));
  step('...its words unchanged', await page.evaluate(() => /Disconnect this repository\? Your local wiki files stay exactly as they are/.test(document.getElementById('sync-disconnect-confirm').textContent)));
  await press('#btn-disconnect-cancel');
  await delay(300);
  step('Cancel: still connected, focus on Back up now', (await active()).id === 'btn-sync-now' && await page.evaluate(() => !!document.querySelector('.syn-page.syn-v412') && !!document.getElementById('btn-sync-now')), JSON.stringify(await active()));

  // ═══ 3. Another computer pushes; local changes. A restarted server's remote check is fresh. ═══
  git(base, 'clone', '-q', REMOTE_URL, ws.other);
  git(ws.other, 'config', 'user.email', 'other@e2e'); git(ws.other, 'config', 'user.name', 'Other computer'); git(ws.other, 'config', 'commit.gpgsign', 'false');
  writeFileSync(path.join(ws.other, 'work', 'wiki', 'concepts', 'from-studio.md'), page1('From studio'));
  writeFileSync(path.join(ws.other, 'articles', 'wiki', 'concepts', 'from-studio-a.md'), page1('From studio A'));
  writeFileSync(path.join(ws.other, 'articles', 'wiki', 'concepts', 'from-studio-b.md'), page1('From studio B'));
  git(ws.other, 'add', '-A'); git(ws.other, 'commit', '-q', '-m', 'from another computer'); git(ws.other, 'push', '-q', 'origin', 'main');
  writeFileSync(path.join(ws.domains, 'articles', 'wiki', 'concepts', 'retry-storm.md'), page1('Retry storm, revised'));
  writeFileSync(path.join(ws.domains, 'articles', 'wiki', 'concepts', 'new-idea.md'), page1('New idea'));
  writeFileSync(path.join(ws.domains, 'lectures', 'wiki', 'concepts', 'week-1.md'), page1('Week 1, revised'));
  await stopServer();
  await startServer();
  await page.evaluate(() => location.reload());
  await until('the Changes row', () => /3 changes here/.test((document.querySelector('[data-kit-row="changes"]') || {}).textContent || ''), null, 40000);
  await delay(500);
  const s2 = await sentence();
  // v4.12.0 (b2): the headline counts what is here; the Changes row says both directions.
  step('the headline: "3 changes on this computer are not backed up."', /^3 changes on this computer are not backed up\./.test(s2.trim()), s2);
  await until('the incoming count', () => /3 from .+ to bring in/.test((document.querySelector('[data-kit-row="changes"]') || {}).textContent || ''), null, 40000).catch(() => null);
  step('the Changes row: "3 changes here · 3 from … to bring in"', await page.evaluate(() => /3 changes here · 3 from .+ to bring in/.test(document.querySelector('[data-kit-row="changes"]').textContent)),
    await page.evaluate(() => document.querySelector('[data-kit-row="changes"]').textContent.replace(/\s+/g, ' ')));
  await fullShot('04-simple-both-directions-1440-dark');
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await page.evaluate(() => { localStorage.setItem('curator-next-theme', 'light'); document.documentElement.setAttribute('data-theme', 'light'); });
  await delay(300);
  await fullShot('05-simple-both-directions-1440-light');
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await page.evaluate(() => { localStorage.setItem('curator-next-theme', 'dark'); document.documentElement.setAttribute('data-theme', 'dark'); });

  // ═══ 4. Pro ══════════════════════════════════════════════════════════════
  await setPro(true);
  await until('the pending lists', () => !!document.querySelector('[data-kit-table="syn-domains"]'), null, 20000);
  // RETIRED BY NAME (v4.12.0, b3): 'Pro: the figure strip, five tiles in order' — no overview tiles.
  step('Pro: no figure strip (b3)', await page.evaluate(() => !document.querySelector('.syn-page .cur-ov')));
  step('Pro: tabs Now · Changes · Connection', await page.evaluate(() => [...document.querySelectorAll('[data-kit-tabs="synt"] [data-kit-tab]')].map((b) => b.getAttribute('data-kit-tab')).join() === 'now,changes,connection'));
  step('Pro: no "More in Pro" line', await page.evaluate(() => !/More in Pro/.test(document.querySelector('.syn-page').textContent)));
  await press('#synt-tab-changes');
  await delay(300);
  step('Changes: shown, the others hidden; focus on its tab', await page.evaluate(() => !document.querySelector('[data-syn-panel="changes"]').hidden && document.querySelector('[data-syn-panel="now"]').hidden) && (await active()).tab === 'changes');
  const domainsTable = await page.evaluate(() => [...document.querySelectorAll('[data-kit-table="syn-domains"] tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent.trim()).join(':')));
  step('By domain: articles up 2 / down 2, lectures 1 / 0, work 0 / 1', domainsTable.includes('articles:2:2') && domainsTable.includes('lectures:1:0') && domainsTable.includes('work:0:1'), JSON.stringify(domainsTable));
  const upFiles = await page.evaluate(() => [...document.querySelectorAll('[data-kit-table="syn-files"] tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent.trim()).join('|')));
  step('Files (Up): path · change · domain', upFiles.includes('articles/wiki/concepts/new-idea.md|new|articles') && upFiles.includes('articles/wiki/concepts/retry-storm.md|changed|articles') && upFiles.length === 3, JSON.stringify(upFiles));
  step('"Showing 3 of 3"', await page.evaluate(() => /Showing 3 of 3/.test(document.querySelector('.syn-shown').textContent)));
  await press('[data-kit-segmented="syn-dir"] [data-kit-seg="down"]');
  await delay(300);
  const downFiles = await page.evaluate(() => [...document.querySelectorAll('[data-kit-table="syn-files"] tbody tr')].map((tr) => tr.querySelector('td').textContent.trim()));
  step('Files (Down): the three files from the other computer', downFiles.length === 3 && downFiles.every((p) => /from-studio/.test(p)), JSON.stringify(downFiles));
  await press('#syn-files-filter');
  await typeText('studio-a');
  await delay(300);
  step('the filter narrows the list and keeps the caret in the field', await page.evaluate(() => document.activeElement && document.activeElement.id === 'syn-files-filter'
    && document.querySelectorAll('[data-kit-table="syn-files"] tbody tr').length === 1 && /matching/.test(document.querySelector('.syn-shown').textContent)));
  await fullShot('06-pro-changes-1440-dark');
  await page.evaluate(() => { const i = document.getElementById('syn-files-filter'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await press('#synt-tab-connection');
  await delay(300);
  step('Connection: the repository, the folder (~-relative), the token fact, Disconnect…', await page.evaluate(() => {
    const t = document.querySelector('[data-syn-panel="connection"]').textContent;
    return /\/remote · branch main/.test(t) && /~\/Knowledge · the folder cannot change while connected/.test(t)
      && /Saved on this computer\. GitHub does not tell The Curator when it expires\./.test(t) && /Disconnect…/.test(t);
  }), await page.evaluate(() => document.querySelector('[data-syn-panel="connection"]').textContent.replace(/\s+/g, ' ').slice(0, 400)));
  await shot('07-pro-connection-1440-dark');
  await press('[data-syn-panel="connection"] [data-syn-act="token-open"]');
  await delay(300);
  step('Connection › Replace token…: the form, focus in its field', (await active()).id === 'sync-token-input');
  await press('#btn-token-cancel');
  await delay(300);
  step('...Cancel: focus not on body', await notBody(), JSON.stringify(await active()));

  await press('#synt-tab-changes');
  await delay(200);
  await press('#btn-sync-push');
  await settled('Send only');
  const pushErr = await page.evaluate(() => { const e = document.getElementById('sync-action-error'); return e ? e.textContent.replace(/\s+/g, ' ') : null; });
  step('Send only while GitHub is ahead: refused, the error in full on the page', !!pushErr && /GitHub has changes/.test(pushErr) && /Technical detail \(for support\)/.test(pushErr), pushErr);
  step('...focus kept on Send only (never body)', (await active()).id === 'btn-sync-push', JSON.stringify(await active()));
  await fullShot('08-pro-push-refused-1440-dark');
  await press('#btn-sync-pull');
  await settled('Get updates only');
  const pullOut = await page.evaluate(() => { const e = document.getElementById('sync-outcome'); return e ? e.textContent.replace(/\s+/g, ' ') : null; });
  step('Get updates only: the outcome counts the changes (H6)', !!pullOut && /Brought in 3 changes from GitHub/.test(pullOut), pullOut);
  step('...the other computer\'s files are here', existsSync(path.join(ws.domains, 'work', 'wiki', 'concepts', 'from-studio.md')));
  await press('#btn-sync-push');
  await settled('Send only again');
  const pushOut = await page.evaluate(() => { const e = document.getElementById('sync-outcome'); return e ? e.textContent.replace(/\s+/g, ' ') : null; });
  step('Send only: sent, outcome on the page (V-4, H6: "Backed up — sent N changes to GitHub.")', !!pushOut && /Backed up — sent \d+ changes? to GitHub/.test(pushOut) && !/Pushed/.test(pushOut), pushOut);
  await until('the counts back to zero', () => /^(Everything is backed up\.|Your knowledge is backed up\.)/.test(document.querySelector('.syn-page .kit-op-status').textContent.trim()), null, 30000);
  step('the sentence after both: everything agreed', true);

  // ═══ 5. The deletion question, both modes ════════════════════════════════
  for (const p of ['circuit-breaker', 'backoff', 'idempotency', 'rate-limit', 'jitter', 'old-note']) rmSync(path.join(ws.domains, 'articles', 'wiki', 'concepts', p + '.md'));
  await setPro(false);
  await press('#btn-sync-now');
  await until('the deletion question', () => !!document.getElementById('btn-deletions-confirm'), null, 60000);
  await delay(400);
  step('Simple: the deletion question, on the page (never Pro-only)', await page.evaluate(() => /would delete 6 pages from your GitHub backup \(articles 6\)/.test(document.querySelector('.syn-alerts').textContent)));
  step('...focus on its heading', (await active()).id === 'sync-deletion-title', JSON.stringify(await active()));
  await fullShot('09-simple-deletion-question-1440-dark');
  await goTo('domains'); // the three-brain rail: Chat is hosted (Ask), not on the rail
  await goTo('sync');
  await until('the question after a visit', () => !!document.getElementById('btn-deletions-confirm'), null, 15000);
  step('the unanswered deletion question is still asked after a visit elsewhere (audit 8)', await page.evaluate(() =>
    /would delete 6 pages from your GitHub backup/.test(document.querySelector('.syn-alerts').textContent)));
  await press('#btn-deletions-cancel');
  await delay(400);
  step('Cancel: nothing deleted on GitHub (the remote still has the pages)', /circuit-breaker\.md/.test(execFileSync('git', ['--git-dir', ws.remote, 'ls-tree', '-r', '--name-only', 'main'], { env: GENV }).toString()));
  step('...the outcome says so, focus on Back up now', await page.evaluate(() => /Cancelled\.\s*Nothing was changed/.test(document.getElementById('sync-outcome').textContent)) && (await active()).id === 'btn-sync-now');
  await setPro(true);
  await press('#synt-tab-now');
  await press('#btn-sync-now');
  await until('the deletion question (Pro)', () => !!document.getElementById('btn-deletions-confirm'), null, 60000);
  await delay(300);
  step('Pro: the same question, above the tabs', await page.evaluate(() => {
    const card = document.getElementById('btn-deletions-confirm');
    const alerts = document.querySelector('.syn-alerts');
    return !!card && alerts.contains(card);
  }));
  await press('#synt-tab-connection');
  await delay(200);
  step('...still on screen with another tab selected', await page.evaluate(() => { const r = document.getElementById('btn-deletions-confirm').getBoundingClientRect(); return r.width > 0 && r.height > 0; }));
  await shot('10-pro-deletion-question-1440-dark');
  await press('#btn-deletions-confirm');
  await settled('the confirmed sync');
  const delOut = await page.evaluate(() => { const e = document.getElementById('sync-outcome'); return e ? e.textContent.replace(/\s+/g, ' ') : null; });
  step('Delete them: the sync ran, outcome on the page', !!delOut && /Backed up/.test(delOut) && !/Sync complete|pushed/.test(delOut), delOut);
  step('...focus not on body', await notBody(), JSON.stringify(await active()));
  step('...the pages are gone from GitHub', !/circuit-breaker\.md/.test(execFileSync('git', ['--git-dir', ws.remote, 'ls-tree', '-r', '--name-only', 'main'], { env: GENV }).toString()));

  // ═══ 6. A token error (forced: GitHub cannot be asked offline) ═══════════
  const forced = [];
  onPaused = async (p) => {
    const url = p.request.url;
    // The reads that follow a saved token are slow here (a loaded computer): the
    // page must never leave focus on body while it waits for them.
    if (/\/api\/sync\/(?:status|backup-report|remote-status)$/.test(url)) { await delay(700); await page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {}); return; }
    forced.push(url);
    const body = /\/api\/sync\/token$/.test(url)
      ? { success: true, configured: true }
      : { error: 'GitHub refused the token. The token for this repository was rejected. Paste a new one with Contents: Read and write; your backup history stays as it is.', detail: 'remote: Invalid username or token.', code: 'sync-token-rejected' };
    await fulfil(p, /\/api\/sync\/token$/.test(url) ? 200 : 500, body);
  };
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/sync/sync', requestStage: 'Request' }, { urlPattern: '*/api/sync/token', requestStage: 'Request' }, { urlPattern: '*/api/sync/status', requestStage: 'Request' }, { urlPattern: '*/api/sync/backup-report', requestStage: 'Request' }] });
  await press('#synt-tab-now');
  await press('#btn-sync-now');
  await until('the token error', () => !!document.getElementById('sync-token-input'), null, 30000);
  await delay(400);
  step('a token error: in full, with its support line', await page.evaluate(() => {
    const e = document.getElementById('sync-action-error');
    return !!e && /GitHub refused the token\./.test(e.textContent) && /Technical detail \(for support\): remote: Invalid username or token\. \(code: sync-token-rejected\)/.test(e.textContent);
  }), await page.evaluate(() => (document.getElementById('sync-action-error') || {}).textContent));
  step('...Replace token opens beside it, focus in its field', (await active()).id === 'sync-token-input', JSON.stringify(await active()));
  await fullShot('11-pro-token-error-1440-dark');
  await typeText(FAKE_TOKEN);
  await press('#btn-token-save');
  await until('the token outcome', () => /GitHub token replaced/.test((document.getElementById('sync-outcome') || {}).textContent || ''), null, 20000);
  step('Check and save: "GitHub token replaced.", the error gone', await page.evaluate(() => !document.getElementById('sync-action-error') && !document.getElementById('sync-token-input')));
  step('...focus not on body', await notBody(), JSON.stringify(await active()));
  await page.send('Fetch.disable');
  onPaused = null;
  step('only the two forced routes were answered by the test', forced.length === 2 && forced.every((u) => /\/api\/sync\/(sync|token)$/.test(u)), JSON.stringify(forced));

  // ═══ 6b. A status read that FAILS (audit M1) ═════════════════════════════
  onPaused = (p) => fulfil(p, 500, { error: 'The Curator could not read the Backup status.', detail: 'forced by the test', code: 'sync-failed' });
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/sync/status', requestStage: 'Request' }] });
  await page.evaluate(() => location.reload());
  await until('the failed read', () => !!document.querySelector('[data-syn-act="status-retry"]'), null, 30000);
  await delay(400);
  step('a failed status read: said, with Try again — never "Not connected", never the connect form (both modes: Pro here)', await page.evaluate(() =>
    /The Backup status could not be read\./.test(document.querySelector('.syn-page').textContent) && !/Not connected\./.test(document.querySelector('.syn-page .kit-op-status').textContent)
    && !document.getElementById('setup-repo-url') && !document.getElementById('setup-token')),
  await page.evaluate(() => document.querySelector('.syn-page').textContent.replace(/\s+/g, ' ').slice(0, 300)));
  await shot('11b-status-read-failed-1440-dark');
  await page.send('Fetch.disable');
  onPaused = null;
  await press('[data-syn-act="status-retry"]');
  await until('the page after Try again', () => !!document.getElementById('btn-sync-now'), null, 30000);
  await delay(300);
  step('Try again: the connected page, focus on Back up now (never body)', (await active()).id === 'btn-sync-now' && await page.evaluate(() => !!document.querySelector('.syn-page.syn-v412') && !!document.getElementById('btn-sync-now')), JSON.stringify(await active()));

  // ═══ 6c. A status re-read that FAILS on a RETURN (final round, N1) ════════
  // The return paints the kept read; the failed re-read must paint its notice
  // and Try again over it — never only strip the checking marks (stale counts
  // would then read as current).
  await press('#rail [data-view="domains"]:not(.rail-home)');
  await until('the Domains page', () => !document.querySelector('.syn-page'), null, 10000);
  await delay(400);
  onPaused = (p) => fulfil(p, 500, { error: 'The Curator could not read the Backup status.', detail: 'forced by the test (return)', code: 'sync-failed' });
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/sync/status', requestStage: 'Request' }] });
  await press('#rail [data-view="sync"]:not(.rail-home)');
  const tRet = Date.now();
  let retOk = true;
  try {
    await until('the failed re-read on the return', () => !!document.querySelector('.syn-page [data-syn-act="status-retry"]')
      && /The Backup status could not be read\./.test(document.querySelector('.syn-page').textContent), null, 1500);
  } catch { retOk = false; }
  const retMs = Date.now() - tRet;
  step('a return whose status re-read FAILS: the notice and Try again paint within 1.5 s (N1)', retOk, retMs + ' ms; ' + await page.evaluate(() => (document.querySelector('.syn-page') || document.body).textContent.replace(/\s+/g, ' ').slice(0, 300)));
  step('...over the kept page: never "Not connected", never the connect form', await page.evaluate(() =>
    !/^Not connected\./.test((document.querySelector('.syn-page .kit-op-status') || {}).textContent || '') && !document.getElementById('setup-repo-url')));
  await shot('11c-status-reread-failed-on-return-1440-dark');
  await page.send('Fetch.disable');
  onPaused = null;
  await press('[data-syn-act="status-retry"]');
  await until('the page after Try again (return)', () => !!document.getElementById('btn-sync-now') && !document.querySelector('[data-syn-act="status-retry"]'), null, 30000);
  await delay(300);
  step('...Try again: the connected page again', await page.evaluate(() => !!document.querySelector('.syn-page.syn-v412') && !!document.getElementById('btn-sync-now') && !document.querySelector('[data-syn-act="status-retry"]')), await sentence());

  // ═══ 7. 375 px, both modes ═══════════════════════════════════════════════
  writeFileSync(path.join(ws.domains, 'work', 'wiki', 'concepts', 'a-very-long-file-name-that-should-wrap-rather-than-push-the-column-sideways-at-375.md'), page1('Long'));
  await page.setViewport(375, 812, 2);
  await page.evaluate(() => location.reload());
  await until('the page at 375', () => !!document.querySelector('.syn-page .kit-op-status'), null, 30000);
  await delay(1200);
  for (const t of ['now', 'changes', 'connection']) {
    await press('#synt-tab-' + t);
    await delay(300);
    step('Pro 375 px ' + t + ': no sideways scroll', await noSideways(), await widest());
    if (t === 'now') {
      step('Pro 375 px: no tile figure breaks inside a word (audit 10)', await page.evaluate(() => [...document.querySelectorAll('.syn-strip .cur-ov-value')].every((v) => {
        const words = v.textContent.trim().split(/\s+/).length;
        const r = document.createRange(); r.selectNodeContents(v);
        const tops = new Set([...r.getClientRects()].map((x) => Math.round(x.top)));
        return getComputedStyle(v).overflowWrap === 'normal' && tops.size <= words;
      })), await page.evaluate(() => [...document.querySelectorAll('.syn-strip .cur-ov-value')].map((v) => v.textContent.trim()).join(' | ')));
    }
    await fullShot('12-pro-' + t + '-375-dark');
  }
  await setPro(false);
  step('Simple 375 px: no sideways scroll', await noSideways(), await widest());
  await fullShot('13-simple-375-dark');
  await press('#btn-sync-now');
  await settled('a sync at 375');
  step('Simple 375 px: Back up now presses, the outcome shows, focus kept', await page.evaluate(() => !!document.getElementById('sync-outcome')) && (await active()).id === 'btn-sync-now', JSON.stringify(await active()));
  await page.setViewport(1440, 1000, 1);
  await delay(400);

  // ═══ 8. Disconnect ═══════════════════════════════════════════════════════
  await connAct('disconnect');
  await press('#btn-disconnect-confirm');
  await until('the door again', () => !!document.getElementById('syn-connect-door'), null, 30000);
  await delay(600);
  step('Disconnect: the page returns to not connected, focus on its door into Setup', (await active()).id === 'syn-connect-door', JSON.stringify(await active()));
  step('...the knowledge folder is untouched', existsSync(path.join(ws.domains, 'articles', 'wiki', 'concepts', 'retry-storm.md')));

  // ═══ 8b. The held connect card is released on /status alone (audit M2) ═══
  // A return to a page last read as not connected paints an inert picture;
  // with the backup walk and the Shared Brain list slow (3 s), the live card
  // must take a click and typing as soon as the status has landed.
  onPaused = async (p) => { await delay(3000); page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {}); };
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/sync/backup-report', requestStage: 'Request' }, { urlPattern: '*/api/sharedbrain/*', requestStage: 'Request' }] });
  await goTo('domains'); // the three-brain rail: Chat is hosted (Ask), not on the rail
  await press('#rail [data-view="sync"]:not(.rail-home)');
  const t0 = Date.now();
  await until('the live card', () => { const i = document.getElementById('syn-connect-door'); return i && !i.closest('[inert]'); }, null, 2500);
  const liveMs = Date.now() - t0;
  await press('.syn-page [data-syn-act="connect-here"]');
  await until('the form', () => !!document.getElementById('setup-repo-url'), null, 2500);
  await press('#setup-repo-url');
  await typeText('typed-while-slow');
  step('the live card is released on the status alone (' + liveMs + ' ms, the slow reads still out) and takes typing', liveMs < 2500
    && await page.evaluate(() => document.getElementById('setup-repo-url').value === 'typed-while-slow' && document.activeElement.id === 'setup-repo-url'), liveMs);
  await delay(3500);
  step('...the slow reads land without wiping what was typed or moving the focus', await page.evaluate(() =>
    document.getElementById('setup-repo-url').value === 'typed-while-slow' && document.activeElement.id === 'setup-repo-url'));
  await page.send('Fetch.disable');
  onPaused = null;

  // ═══ 9. Use that repository instead, driven to a finished sync (audit 9) ═══
  // Another copy's connection again, this time with a history: the person
  // types this computer's old repository, then chooses the other one.
  {
    const og = path.join(ws.home, '.knowledge-git');
    const gd = (...a) => execFileSync('git', ['--git-dir=' + og, '--work-tree=' + ws.domains, ...a], { env: GENV, stdio: ['ignore', 'pipe', 'pipe'] });
    execFileSync('git', ['init', '-q', '-b', 'main', '--bare', og], { env: GENV });
    gd('config', 'core.bare', 'false');
    gd('config', 'user.email', 'friend@e2e'); gd('config', 'user.name', 'Friend'); gd('config', 'commit.gpgsign', 'false');
    gd('remote', 'add', 'origin', FRIEND_URL);
    gd('add', '-A'); gd('commit', '-q', '-m', 'the other copy\'s history'); gd('push', '-q', 'origin', 'main');
  }
  await page.evaluate(() => { const i = document.getElementById('setup-repo-url'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await press('#setup-repo-url');
  await typeText(REMOTE_URL);
  await press('#setup-token');
  await typeText(FAKE_TOKEN);
  await press('#btn-sync-connect');
  await until('the foreign card (9)', () => !!document.getElementById('btn-foreign-use'), null, 30000);
  await press('#btn-foreign-use');
  await until('the adopt card (9)', () => !!document.getElementById('btn-decide-go'), null, 30000);
  await press('#btn-decide-go');
  // v4.12.0: the repository is named by the Connection row ("Connected to …").
  await until('connected to that repository', () => { const r = document.querySelector('.syn-page [data-kit-row="connection"]'); return !!document.getElementById('btn-sync-now') && !!r && /Connected to .*friend/.test(r.textContent); }, null, 60000);
  await delay(300);
  step('Use that repository instead → Connect: connected to the other repository (adopted), focus on Back up now', (await active()).id === 'btn-sync-now', JSON.stringify(await active()) + ' ' + await sentence());
  step('...the other connection was adopted, not moved', existsSync(path.join(ws.home, '.knowledge-git', 'HEAD')));
  writeFileSync(path.join(ws.domains, 'work', 'wiki', 'concepts', 'after-adopt.md'), page1('After adopt'));
  await press('#btn-sync-now');
  await settled('the sync after adopting');
  const adoptOut = await page.evaluate(() => { const e = document.getElementById('sync-outcome'); return e ? e.textContent.replace(/\s+/g, ' ') : null; });
  step('...Back up now finishes: the new page reached that repository', !!adoptOut && /Backed up/.test(adoptOut) && !/Sync complete|pushed/.test(adoptOut)
    && /after-adopt\.md/.test(execFileSync('git', ['--git-dir', FRIEND, 'ls-tree', '-r', '--name-only', 'main'], { env: GENV }).toString()), adoptOut);
  await shot('14-use-that-repository-synced-1440-dark');

  step('no uncaught error in the page', page.consoleErrors.filter((e) => !/favicon|ERR_|Failed to load resource/.test(e)).length === 0, JSON.stringify(page.consoleErrors.slice(0, 5)));
  step('no call reached any host but the stub', !readFileSync(stubLog, 'utf8').includes('blocked'), readFileSync(stubLog, 'utf8').slice(0, 300));
} catch (err) {
  step('the run finished', false, err && err.stack ? err.stack : String(err));
  console.log(serverLog.slice(-2500));
} finally {
  try { if (conn) conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
  await stopServer();
  if (!KEEP) rmSync(base, { recursive: true, force: true });
  else console.log('kept: ' + base);
}
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-sync: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
