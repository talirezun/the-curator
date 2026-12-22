#!/usr/bin/env node
/**
 * e2e-wizard-dismiss.mjs — the Shared Brain wizard keeps what was typed,
 * DRIVEN IN A REAL BROWSER with real pointer events (LIVE_LOCAL, v4.5.1).
 *
 * The owner lost a typed token twice (REPRO-sb-wizard-dismiss): a click on
 * the backdrop — which covers the whole window, rail included — closed an
 * empty wizard and raised the discard bar on a typed one, a text selection
 * that ended outside the card did the same, and with the bar up a second
 * stray click or Escape closed it and wiped the token. This drives every one
 * of those gestures with CDP mouse and key events at coordinates (each
 * backdrop point is first proven by elementFromPoint to BE the backdrop) and
 * checks the wizard is still open with every value intact:
 *
 *   · create mode, step 1 (Setup) EMPTY: a backdrop click, a double click;
 *   · step 1 TYPED (a pasted GitHub link): a backdrop click, a drag from the
 *     field out to the backdrop, a drag from the backdrop into the card, a
 *     double click, two Escapes (the first asks "You pressed Escape.", focus
 *     on Keep editing; the second means Keep editing), Close twice (still
 *     asking), Enter on the focused Keep editing;
 *   · Continue with the pasted link: the field reads owner/name;
 *   · step 2 (Your token) with a token typed: the same gestures. Since v4.20.0
 *     (F66) the step shows the normal kind of GitHub token, and one press beside
 *     GitHub's own refusal shows the older kind a guest needs: a person reaches
 *     both forms on GitHub, by pointer (create) and by keyboard alone (join);
 *   · only the bar's Discard closes it;
 *   · join mode, step 1 EMPTY and TYPED (an invite pasted), and step 2.
 *   · THE READER: text typed into a field in the open reader survives a
 *     click outside the panel, and a rail press asks first (Keep editing
 *     stays; Discard and go goes).
 *
 * Isolated world: scripts/demo-domain.mjs --workspace, its own user-data and
 * domains dirs, a FAKE HOME for the server only, CURATOR_NO_OPEN. No key is
 * real and nothing reaches GitHub (the token is never checked).
 *
 *   node scripts/e2e-wizard-dismiss.mjs [--keep]
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEEP = process.argv.includes('--keep');

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 220) : '')); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}
if (!findBrowser()) {
  console.log('⊘ e2e-wizard-dismiss: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-wizard-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', new Date().toISOString(), '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
});
// Pro on: the domain page's Shared Brain tab is drawn for every domain in Pro
// (in Simple only for a domain that already has one).
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains, uiDetail: 'pro',
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });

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

// A synthetic invite (invites are metadata only — no credential in them).
const INVITE = 'sbi_' + Buffer.from(JSON.stringify({ v: 1, repo: 'e2e-owner/e2e-brain', name: 'E2E Group', shared_domain: 'e2e-cohort', branch: 'main', storage_type: 'github' })).toString('base64url');
const PASTED_LINK = 'https://github.com/e2e-owner/e2e-brain.git';
const FAKE_PAT = 'github_pat_E2E' + 'x'.repeat(40);

let browser = null;
let conn = null;
const consoleErrors = [];
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.send('Runtime.enable');
  conn.on(page.sessionId, 'Runtime.exceptionThrown', (ev) => consoleErrors.push(String(ev.exceptionDetails && ev.exceptionDetails.text)));
  await page.setViewport(1360, 900, 1);
  await page.navigate(origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-view', 'domains');
    localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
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
  const mouse = (type, x, y, buttons, clickCount = 1) => page.send('Input.dispatchMouseEvent', {
    type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : clickCount });
  const hitOf = (sel) => page.evaluate((s) => {
    const el = document.querySelector(s); if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect(); const x = r.left + Math.min(r.width / 2, 40); const y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, ok: !!hit && (hit === el || el.contains(hit)) };
  }, sel);
  const press = async (sel) => {
    const h = await hitOf(sel);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel);
    await mouse('mouseMoved', h.x, h.y, 0);
    await mouse('mousePressed', h.x, h.y, 1); await mouse('mouseReleased', h.x, h.y, 0);
    await delay(160);
  };
  const key = async (k, code, keyCode) => {
    // Enter carries its text, or the browser does not activate a focused button.
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode, ...(k === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}) });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode });
    await delay(160);
  };
  const typeInto = async (sel, text) => { await press(sel); await page.send('Input.insertText', { text }); await delay(200); };
  // THE MAC APP'S INJECTED RAIL CLICKS (desktop/main.js): ⌘, runs
  // SETTINGS_CLICK_JS, built from desktop/lib/menu.js's SETTINGS_NAV_SELECTOR
  // exactly as main.js builds it; the tray's Open Project Context clicks the
  // memory rail button the same way. Run as main.js runs them
  // (webContents.executeJavaScript ≈ Runtime.evaluate of the string).
  const { SETTINGS_NAV_SELECTOR } = await import(path.join(REPO, 'desktop', 'lib', 'menu.js'));
  const SETTINGS_CLICK_JS = '(() => { const el = document.querySelector(' + JSON.stringify(SETTINGS_NAV_SELECTOR) + ');' +
    ' if (!el) return false; el.click(); return true; })()';
  const TRAY_PROJECTS_JS = '(() => { const rail = document.querySelector("[data-view=\\"memory\\"]"); if (!rail) return "no-view"; rail.click(); return "view"; })()';
  const inject = async (js) => { const r = await page.send('Runtime.evaluate', { expression: js, returnByValue: true }); await delay(350); return r && r.result ? r.result.value : null; };
  // The token step's two kinds. window.open is caught, so nothing reaches GitHub.
  const OLDER = '#sbw-pat-steps [data-sbw-gh="older"]';
  const catchOpens = () => page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  const opened = () => page.evaluate(() => window.__opened.slice());
  const isFine = (u) => /^https:\/\/github\.com\/settings\/personal-access-tokens\/new\?/.test(u || '') && /[?&]target_name=e2e-owner(&|$)/.test(u) && /[?&]contents=write(&|$)/.test(u);
  const isClassic = (u) => /^https:\/\/github\.com\/settings\/tokens\/new\?/.test(u || '') && /[?&]scopes=repo(&|$)/.test(u);
  const tokenStep = () => page.evaluate((older) => {
    const p = document.getElementById('sbw-panel-step-3'); const shown = (e) => !!e && e.getClientRects().length > 0;
    return { t: p ? p.innerText : '', create: shown(document.getElementById('sbw-pat-create')), older: shown(document.querySelector(older)), active: (document.activeElement || {}).id || '' };
  }, OLDER);
  /** A point on the BACKDROP, proven to be the backdrop by a hit test. */
  const backdrop = () => page.evaluate(() => {
    const card = document.querySelector('.sbw-card'); if (!card) return null;
    const c = card.getBoundingClientRect();
    for (const [x, y] of [[40, innerHeight - 40], [Math.max(8, c.left - 60), c.top + 40], [innerWidth - 40, innerHeight / 2], [40, 40]]) {
      const hit = document.elementFromPoint(x, y);
      if (hit && hit.id === 'sbw-scrim') return { x, y };
    }
    return null;
  });
  const st = () => page.evaluate(() => {
    const bar = document.getElementById('sbw-discard');
    const a = document.activeElement;
    return {
      open: !!document.getElementById('sbw-scrim'),
      bar: !!bar && !bar.classList.contains('sbw-hidden'),
      barText: bar ? (document.getElementById('sbw-discard-text') || {}).textContent || '' : '',
      repo: (document.getElementById('sbw-admin-repo') || {}).value,
      pat: (document.getElementById('sbw-pat-input') || {}).value,
      invite: (document.getElementById('sbw-invite-token') || {}).value,
      step: (document.getElementById('sbw-stepcount') || {}).textContent || '',
      active: a ? (a.id || a.tagName) : null,
      body: a === document.body,
      inWizard: !!a && !!document.getElementById('sbw-scrim') && document.getElementById('sbw-scrim').contains(a),
      confirm: !!document.querySelector('.cfd-card'),
      confirmTitle: (document.querySelector('.cfd-title') || {}).textContent || '',
      confirmText: (document.querySelector('.cfd-card') || {}).textContent || '',
      rail: (document.querySelector('#rail .rail-btn.active') || { getAttribute: () => null }).getAttribute('data-view'),
    };
  });
  const clickAt = async (p, count = 1) => {
    await mouse('mouseMoved', p.x, p.y, 0);
    for (let i = 1; i <= count; i++) { await mouse('mousePressed', p.x, p.y, 1, i); await mouse('mouseReleased', p.x, p.y, 0, i); }
    await delay(250);
  };
  const dragFieldOut = async (sel, p) => {
    const f = await hitOf(sel);
    await mouse('mouseMoved', f.x, f.y, 0); await mouse('mousePressed', f.x, f.y, 1);
    const steps = 8;
    for (let i = 1; i <= steps; i++) await mouse('mouseMoved', f.x + (p.x - f.x) * i / steps, f.y + (p.y - f.y) * i / steps, 1);
    await mouse('mouseReleased', p.x, p.y, 0); await delay(250);
  };
  const dragIn = async (p, sel) => {
    const f = await hitOf(sel);
    await mouse('mouseMoved', p.x, p.y, 0); await mouse('mousePressed', p.x, p.y, 1);
    await mouse('mouseMoved', (p.x + f.x) / 2, (p.y + f.y) / 2, 1);
    await mouse('mouseMoved', f.x, f.y, 1); await mouse('mouseReleased', f.x, f.y, 0); await delay(250);
  };
  /** Every stray gesture, then: open, no bar raised by them, values intact. */
  const strayGestures = async (label, want) => {
    const p = await backdrop();
    step(label + ': a point on the backdrop exists and hit-tests to it', !!p, JSON.stringify(p));
    if (!p) return;
    const field = want.repo !== undefined ? '#sbw-admin-repo' : want.pat !== undefined ? '#sbw-pat-input' : '#sbw-invite-token';
    await clickAt(p);
    let s = await st();
    step(label + ': a click on the backdrop leaves it open, asks nothing', s.open && !s.bar, JSON.stringify(s));
    step(label + ': …and the focus stays inside the wizard, never on body (final round)', s.inWizard && !s.body, s.active);
    await clickAt(p, 2);
    s = await st();
    step(label + ': a DOUBLE click on the backdrop leaves it open, asks nothing', s.open && !s.bar, JSON.stringify(s));
    if (await page.evaluate((x) => !!document.querySelector(x) && document.querySelector(x).offsetParent !== null, field)) {
      await dragFieldOut(field, p);
      s = await st();
      step(label + ': a drag from the field out to the backdrop (selecting text) leaves it open', s.open && !s.bar, JSON.stringify(s));
      await dragIn(p, field);
      s = await st();
      step(label + ': a drag from the backdrop into the card leaves it open', s.open && !s.bar, JSON.stringify(s));
    }
    for (const k of Object.keys(want)) step(label + ': ' + k + ' is intact after the backdrop gestures', s[k] === want[k], JSON.stringify(s[k]));
  };
  const escapeTwice = async (label, want) => {
    await key('Escape', 'Escape', 27);
    let s = await st();
    if (want) {
      step(label + ': the first Escape ASKS, and says why ("You pressed Escape.")', s.open && s.bar && /^You pressed Escape\. Discard what you typed\?/.test(s.barText), JSON.stringify(s));
      step(label + ': …with focus on Keep editing', s.active === 'sbw-discard-no', s.active);
      await key('Escape', 'Escape', 27);
      s = await st();
      step(label + ': the SECOND Escape means Keep editing — open, bar gone, focus not on body', s.open && !s.bar && !s.body, JSON.stringify(s));
      for (const k of Object.keys(want)) step(label + ': ' + k + ' is intact after two Escapes', s[k] === want[k], JSON.stringify(s[k]));
    }
  };
  const openWizard = async (mode) => {
    // The three brains joined up (2026-12-02): the wizard opens from Team's
    // brain — Start or join › the door › Continue (which turns Shared Brain
    // on first when it is off). The domain page hosts no Shared Brain panel.
    await press('#rail .rail-btn[data-view="shared"]').catch(() => {});
    await until('Team\'s brain', () => !!document.getElementById('tb-start-join'), null, 40000)
      .catch(async (e) => { console.log('    buttons:', await page.evaluate(() => [...document.querySelectorAll('#view-root button')].map((b) => b.id || b.textContent.trim().slice(0, 30)).join(' | '))); throw e; });
    await delay(400);
    await press('#tb-start-join');
    await until('the Start or join drawer', () => !!document.querySelector('#reader-root .tb-doors'), null, 8000);
    const door = mode === 'create' ? 'start' : 'join';
    const pressed = await page.evaluate((d) => { const b = document.querySelector('#reader-root [data-tb-act="door-' + d + '"], #reader-root [data-door="' + d + '"][aria-pressed]'); return b ? b.getAttribute('aria-pressed') : null; }, door);
    if (pressed !== 'true') {
      await press('#reader-root [data-tb-act="door-' + door + '"], #reader-root .tb-doors [data-door="' + door + '"]');
      await delay(300);
    }
    // V-2 (a), v4.11.1: Join's step 1 is IN the drawer — the invite code is
    // pasted there and read with no request; Continue lights up only then and
    // opens the wizard AT the token step with the invite carried.
    if (door === 'join') {
      await typeInto('#tb-invite-code', INVITE);
      await until('the invite read in the drawer', () => { const b = document.getElementById('tb-continue'); return b && b.getAttribute('aria-disabled') !== 'true'; }, null, 5000);
    }
    await press('#reader-root [data-tb-act="continue"][data-door="' + door + '"]');
    await until('the wizard', () => !!document.querySelector('.sbw-card'), null, 20000);
    await delay(400);
  };

  // ── CREATE MODE ─────────────────────────────────────────────────────────
  await openWizard('create');
  await strayGestures('create · Setup, EMPTY', {});
  step('create · Setup, EMPTY: still open after every backdrop gesture (it used to close on one click)', (await st()).open);
  await escapeTwice('create · Setup, EMPTY', null);
  step('create · Setup, EMPTY: Escape on an empty wizard closes it (nothing to lose)', !(await st()).open);

  await openWizard('create');
  await typeInto('#sbw-admin-repo', PASTED_LINK);
  await strayGestures('create · Setup, TYPED', { repo: PASTED_LINK });
  await escapeTwice('create · Setup, TYPED', { repo: PASTED_LINK });
  await press('#sbw-close');
  let s = await st();
  step('create · Setup, TYPED: Close asks, and says "You pressed Close."', s.open && s.bar && /^You pressed Close\./.test(s.barText), JSON.stringify(s));
  await press('#sbw-close');
  s = await st();
  step('create · Setup, TYPED: Close a SECOND time still only asks', s.open && s.bar && s.repo === PASTED_LINK, JSON.stringify(s));
  step('…focus is on Keep editing', s.active === 'sbw-discard-no', s.active);
  await key('Enter', 'Enter', 13);
  s = await st();
  step('create · Setup, TYPED: Enter on the focused Keep editing keeps editing', s.open && !s.bar && s.repo === PASTED_LINK, JSON.stringify(s));
  step('x3: …and gives the focus back to the field that held the text (not the Close button pressed before)', s.active === 'sbw-admin-repo', s.active);

  // FINAL ROUND (re-audit open 2): a navigation while the wizard holds typing
  // ASKS, from the Mac app's injected rail clicks too.
  const railBefore = s.rail;
  let v = await inject(SETTINGS_CLICK_JS);
  s = await st();
  step('⌘, (the Mac app clicks the Settings rail button) on a TYPED wizard ASKS "Discard what you typed?"', v === true && s.confirm && /Discard what you typed/.test(s.confirmTitle) && /Shared Brain setup/.test(s.confirmText) && /Going to Settings/.test(s.confirmText), JSON.stringify({ v, t: s.confirmText }));
  step('…the wizard and its text stay, and the rail has not moved', s.open && s.repo === PASTED_LINK && s.rail === railBefore, JSON.stringify(s));
  step('…with the focus on Keep editing, so Enter never discards', /cfd-cancel/.test(await page.evaluate(() => (document.activeElement || {}).className || '')), s.active);
  await press('.cfd-cancel');
  s = await st();
  step('Keep editing (a real pointer press): the question goes, the wizard and its text stay', !s.confirm && s.open && s.repo === PASTED_LINK && s.rail === railBefore, JSON.stringify(s));
  step('…and the focus is back IN the wizard, on the field holding the text', s.active === 'sbw-admin-repo', s.active);
  // Focus already lost (on body) when ⌘, arrives: Keep editing still lands
  // in the field, not wherever the question was opened from.
  await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  await inject(SETTINGS_CLICK_JS);
  await press('.cfd-cancel');
  s = await st();
  step('…with focus on body when ⌘, arrived, Keep editing still puts it in the field holding the text', !s.confirm && s.open && s.active === 'sbw-admin-repo', s.active);
  await inject(SETTINGS_CLICK_JS);
  await key('Enter', 'Enter', 13);
  s = await st();
  step('Enter on that question keeps editing (the wizard and its text stay)', !s.confirm && s.open && s.repo === PASTED_LINK, JSON.stringify(s));
  v = await inject(TRAY_PROJECTS_JS);
  s = await st();
  step('the tray\'s Open Project Context (an injected click on the Projects rail button) asks too', v === 'view' && s.confirm && /Going to Agents’ brain/.test(s.confirmText), JSON.stringify({ v, t: s.confirmText }));
  await key('Escape', 'Escape', 27);
  s = await st();
  step('…Escape answers the QUESTION only: no discard bar, the wizard, its text and the field\'s focus stay', !s.confirm && s.open && !s.bar && s.repo === PASTED_LINK && s.active === 'sbw-admin-repo', JSON.stringify(s));
  await page.evaluate(async () => { const app = await import('/next/app.js'); app.navigate('sync'); });
  await delay(350);
  s = await st();
  step('a programmatic navigate() asks the same question', s.confirm && /Going to Backup/.test(s.confirmText) && s.open, JSON.stringify(s));
  await press('.cfd-cancel');

  // The pasted link is a repository.
  await page.evaluate(() => { for (const [id, v] of [['sbw-admin-name', 'E2E Group'], ['sbw-admin-shared-domain', 'e2e-cohort']]) { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } });
  await press('#sbw-admin-step1-next');
  await until('the token step', () => /Step 2 of 5/.test((document.getElementById('sbw-stepcount') || {}).textContent || ''), null, 15000).catch(() => null);
  s = await st();
  step('Continue with a pasted GitHub link: the field reads owner/name', s.repo === 'e2e-owner/e2e-brain', JSON.stringify(s.repo));
  step('…and the next step is Your token (Setup → Your token)', /Step 2 of 5/.test(s.step), s.step + ' ' + await page.evaluate(() => [...document.querySelectorAll('.sbw-status')].map((e) => e.textContent).join(' / ')));
  if (/Step 2 of 5/.test(s.step)) {
    await catchOpens();
    let g = await tokenStep();
    step('Your token: the normal kind is ready to create, with the owner filled in, and a guest reads GitHub\'s own sentence with the way to the older kind beside it',
      g.create && g.older && /owner e2e-owner/.test(g.t) && /lasts one year/.test(g.t) && /Cannot find the specified resource owner/.test(g.t) && !/opens everything your GitHub account can open/.test(g.t), JSON.stringify(g));
    await press('#sbw-pat-create');
    step('…Create opens GitHub\'s form for the normal kind, for that owner', isFine((await opened()).pop()), JSON.stringify(await opened()));
    await press(OLDER);
    g = await tokenStep();
    step('…a pointer press on "Then you need the older kind" shows it, with what it opens said first, the focus on Create', g.create && !g.older && /opens everything your GitHub account can open/.test(g.t) && g.active === 'sbw-pat-create', JSON.stringify(g));
    await press('#sbw-pat-create');
    step('…and Create now opens GitHub\'s form for the older kind', isClassic((await opened()).pop()), JSON.stringify(await opened()));
    await typeInto('#sbw-pat-input', FAKE_PAT);
    await strayGestures('create · Your token, a token TYPED', { pat: FAKE_PAT });
    await escapeTwice('create · Your token, a token TYPED', { pat: FAKE_PAT });
    await inject(SETTINGS_CLICK_JS);
    s = await st();
    step('Your token, a token TYPED: ⌘, asks (and says nothing of an admin code: none is minted yet)', s.confirm && !/admin code/.test(s.confirmText) && s.open && s.pat === FAKE_PAT,
      JSON.stringify({ t: s.confirmText }));
    await press('.cfd-cancel');
    s = await st();
    step('…Keep editing keeps it, the focus on the token field', !s.confirm && s.open && s.pat === FAKE_PAT && s.active === 'sbw-pat-input', JSON.stringify(s));
  }
  await press('#sbw-close');
  await press('#sbw-discard-yes');
  s = await st();
  step('only the bar\'s Discard closes a typed wizard', !s.open, JSON.stringify(s));

  // ── JOIN MODE ───────────────────────────────────────────────────────────
  // V-2 (a), v4.11.1: the invite is read in the drawer; the wizard opens at
  // the TOKEN step ("Your token") with it, focus in the token field.
  await openWizard('join');
  s = await st();
  step('join: the wizard opens at the token step with the drawer\'s invite (V-2 a), focus in the token field',
    /Step 2 of 4/.test(s.step) && s.invite === INVITE && s.active === 'sbw-pat-input', JSON.stringify({ step: s.step, invite: s.invite === INVITE, active: s.active }));
  // The older kind by keyboard alone: from the token field back to it, Enter, then Enter on Create.
  await catchOpens();
  let back = 0;
  for (; back < 8 && !(await page.evaluate((o) => !!document.activeElement && document.activeElement.matches(o), OLDER)); back++) {
    for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
    await delay(80);
  }
  await key('Enter', 'Enter', 13);
  const kb = await tokenStep();
  await key('Enter', 'Enter', 13);
  step('join: by keyboard alone (Shift+Tab × ' + back + ', Enter) the older kind is reached and its GitHub form opens',
    back < 8 && /opens everything your GitHub account can open/.test(kb.t) && kb.active === 'sbw-pat-create' && isClassic((await opened()).pop()), JSON.stringify({ back, active: kb.active, opened: await opened() }));
  await press('#sbw-pat-input');
  await strayGestures('join · token step, invite carried', { invite: INVITE });
  await escapeTwice('join · token step, invite carried', { invite: INVITE });
  const canGo = await page.evaluate(() => { const b = document.getElementById('sbw-step1-next'); return !!b && !b.disabled; });
  step('join: the server read the synthetic invite again and kept it (step 1\'s Continue enabled)', canGo);
  await press('#sbw-panel-step-3 [data-sbw-action="back"]');
  await until('join step 1', () => /Step 1 of 4/.test((document.getElementById('sbw-stepcount') || {}).textContent || ''), null, 10000).catch(() => null);
  s = await st();
  // The drawer's join hides the Access panel (stepSequence), so the row reads 1 to 4: token is 2 of 4, Back is 1 of 4.
  step('join: Back reaches step 1 of 4 (the invite)', /Step 1 of 4/.test(s.step), s.step);
  await strayGestures('join · step 2', { invite: INVITE });
  await escapeTwice('join · step 2', { invite: INVITE });
  await press('#sbw-close');
  await press('#sbw-discard-yes');
  step('join: Discard closes it', !(await st()).open);

  // A MINTED, shown-once admin token (the token check and the invite are
  // answered in the page: nothing reaches GitHub). ⌘, asks and says so.
  await openWizard('create');
  await page.evaluate(() => {
    const of = window.fetch; window.__ofw = of;
    window.fetch = async (u, o) => {
      const p = String(u);
      if (p === '/api/sharedbrain/validate-pat') return new Response(JSON.stringify({ valid: true, hasWriteAccess: true, repoFullName: 'e2e-owner/e2e-brain' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (p === '/api/sharedbrain/generate-invite') return new Response(JSON.stringify({ token: 'sbi_STUBINVITE', admin_token: 'sbat_STUB_ADMIN_TOKEN_ONCE' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return of(u, o);
    };
  });
  await typeInto('#sbw-admin-repo', 'e2e-owner/e2e-brain');
  await page.evaluate(() => { for (const [id, v] of [['sbw-admin-name', 'E2E Group'], ['sbw-admin-shared-domain', 'e2e-cohort']]) { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } });
  await press('#sbw-admin-step1-next');
  await until('the token step', () => /Step 2 of 5/.test((document.getElementById('sbw-stepcount') || {}).textContent || ''), null, 15000).catch(() => null);
  await typeInto('#sbw-pat-input', FAKE_PAT);
  await press('#sbw-pat-check');
  await until('the token accepted', () => { const b = document.getElementById('sbw-step3-next'); return b && !b.disabled; }, null, 10000).catch(() => null);
  await press('#sbw-step3-next');
  await until('the minted admin code', () => /sbat_STUB_ADMIN_TOKEN_ONCE/.test((document.getElementById('sbw-admin-admin-token') || {}).textContent || ''), null, 10000).catch(() => null);
  const adminTok = () => page.evaluate(() => (document.getElementById('sbw-admin-admin-token') || {}).textContent || '');
  step('the admin code is minted and shown once (stubbed, control)', /sbat_STUB_ADMIN_TOKEN_ONCE/.test(await adminTok()), await adminTok());
  await inject(SETTINGS_CLICK_JS);
  s = await st();
  step('a MINTED admin code: ⌘, asks, and says the admin code is not saved and cannot be shown again', s.confirm && /admin code is not saved either/.test(s.confirmText) && /cannot be shown again/.test(s.confirmText) && s.open, s.confirmText);
  await press('.cfd-cancel');
  s = await st();
  step('…Keep editing (real pointer): the wizard and the admin code stay, the focus inside the wizard', !s.confirm && s.open && /sbat_STUB_ADMIN_TOKEN_ONCE/.test(await adminTok()) && s.inWizard, JSON.stringify(s));
  await inject(TRAY_PROJECTS_JS);
  await press('.cfd-confirm');
  await until('Projects', () => (document.querySelector('#rail .rail-btn.active') || { getAttribute: () => null }).getAttribute('data-view') === 'memory', null, 10000).catch(() => null);
  s = await st();
  step('…only Discard and go discards it: the wizard is gone, Projects is shown', !s.open && !s.confirm && s.rail === 'memory', JSON.stringify(s));
  await page.evaluate(() => { if (window.__ofw) window.fetch = window.__ofw; });

  // Discard and go: the ONE press that leaves a typed wizard.
  await openWizard('create');
  await typeInto('#sbw-admin-repo', PASTED_LINK);
  await inject(SETTINGS_CLICK_JS);
  await press('.cfd-confirm');
  await until('Settings', () => (document.querySelector('#rail .rail-btn.active') || { getAttribute: () => null }).getAttribute('data-view') === 'settings', null, 10000).catch(() => null);
  s = await st();
  step('Discard and go (a real pointer press) discards and goes: the wizard is gone, Settings is shown', !s.open && !s.confirm && s.rail === 'settings', JSON.stringify(s));
  // A wizard holding nothing closes on navigation as before.
  await openWizard('create');
  v = await inject(SETTINGS_CLICK_JS);
  await delay(400);
  s = await st();
  step('an EMPTY wizard: ⌘, goes straight to Settings, no question (as before)', v === true && !s.open && !s.confirm && s.rail === 'settings', JSON.stringify(s));

  // ── THE READER ──────────────────────────────────────────────────────────
  // A field in the open reader (injected: which readers carry one depends on
  // the workspace); the guard is generic, over any text field in the reader.
  await press('#rail .rail-btn[data-view="domains"]');
  await until('the domain page', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 30000);
  await delay(400);
  await press('#dmt-tab-pages');
  await until('a page row', () => !!document.querySelector('[data-dm-panel="pages"] .kit-row-open, [data-dm-panel="pages"] [data-kit-row-open]'), null, 15000);
  await press('[data-dm-panel="pages"] .kit-row-open, [data-dm-panel="pages"] [data-kit-row-open]');
  await until('the reader', () => !!document.querySelector('#reader-scrim.open .reader-body'), null, 15000);
  await delay(400);
  await page.evaluate(() => { document.querySelector('#reader-scrim .reader-body').insertAdjacentHTML('afterbegin', '<input type="text" id="e2e-reader-field" style="width:200px">'); });
  await typeInto('#e2e-reader-field', 'half-typed folder path');
  const outside = await page.evaluate(() => {
    const panel = document.querySelector('#reader-scrim .reader-panel').getBoundingClientRect();
    for (const [x, y] of [[panel.left - 40, innerHeight / 2], [40, innerHeight - 40]]) {
      const hit = document.elementFromPoint(x, y); if (hit && hit.id === 'reader-scrim') return { x, y };
    }
    return null;
  });
  step('the reader: a point outside the panel hit-tests to its scrim', !!outside, JSON.stringify(outside));
  if (outside) {
    await clickAt(outside);
    const r = await page.evaluate(() => ({ open: !!document.querySelector('#reader-scrim.open'), v: (document.getElementById('e2e-reader-field') || {}).value }));
    step('the reader: a click outside the panel does NOT close a reader holding typed text', r.open && r.v === 'half-typed folder path', JSON.stringify(r));
  }
  await press('#rail .rail-btn[data-view="sync"]');
  await delay(300);
  let q = await page.evaluate(() => ({ confirm: !!document.querySelector('.cfd-card'), title: (document.querySelector('.cfd-title') || {}).textContent, reader: !!document.querySelector('#reader-scrim.open'),
    rail: (document.querySelector('#rail .rail-btn.active') || {}).getAttribute ? document.querySelector('#rail .rail-btn.active').getAttribute('data-view') : null }));
  step('the reader: a rail press with typed text ASKS first ("Discard what you typed?"), and the rail has not moved', q.confirm && /Discard what you typed/.test(q.title || '') && q.reader && q.rail === 'domains', JSON.stringify(q));
  const rq = () => page.evaluate(() => ({ confirm: !!document.querySelector('.cfd-card'), reader: !!document.querySelector('#reader-scrim.open'), v: (document.getElementById('e2e-reader-field') || {}).value,
    ae: document.activeElement === document.body ? 'body' : ((document.activeElement || {}).id || (document.activeElement || {}).className) }));
  q = await rq();
  step('x7: the reader question opens with the focus on Keep editing, never on Discard and go', /cfd-cancel/.test(q.ae || ''), q.ae);
  await key('Enter', 'Enter', 13);
  q = await rq();
  step('x7: …so Enter keeps editing: the reader and its text stay', !q.confirm && q.reader && q.v === 'half-typed folder path', JSON.stringify(q));
  step('x3: …and the focus is back in the field that held the text', q.ae === 'e2e-reader-field', q.ae);
  await press('#rail .rail-btn[data-view="sync"]');
  await delay(300);
  await press('.cfd-cancel');
  q = await rq();
  step('the reader: Keep editing leaves the reader open with the text, on the same page', !q.confirm && q.reader && q.v === 'half-typed folder path', JSON.stringify(q));
  step('x3: …focus is back in the field that held the text (not the rail button that was pressed)', q.ae === 'e2e-reader-field', q.ae);
  await press('#rail .rail-btn[data-view="sync"]');
  await delay(300);
  await key('Escape', 'Escape', 27);
  q = await page.evaluate(() => ({ confirm: !!document.querySelector('.cfd-card'), reader: !!document.querySelector('#reader-scrim.open'), v: (document.getElementById('e2e-reader-field') || {}).value }));
  step('the reader: Escape on that question answers the QUESTION only — the reader and its text stay', !q.confirm && q.reader && q.v === 'half-typed folder path', JSON.stringify(q));
  await press('#rail .rail-btn[data-view="sync"]');
  await delay(300);
  await press('.cfd-confirm');
  await until('Sync', () => (document.querySelector('#rail .rail-btn.active') || { getAttribute: () => null }).getAttribute('data-view') === 'sync' && !document.querySelector('#reader-scrim.open'), null, 10000).catch(() => null);
  q = await page.evaluate(() => ({ rail: (document.querySelector('#rail .rail-btn.active') || { getAttribute: () => null }).getAttribute('data-view'), reader: !!document.querySelector('#reader-scrim.open') }));
  step('the reader: Discard and go goes', q.rail === 'sync' && !q.reader, JSON.stringify(q));

  // x2: a PRE-FILLED field left as drawn is not typing: a rail press goes.
  await press('#rail .rail-btn[data-view="domains"]');
  await until('the domain page', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 30000);
  await delay(400);
  await press('#dmt-tab-pages');
  await until('a page row', () => !!document.querySelector('[data-dm-panel="pages"] .kit-row-open, [data-dm-panel="pages"] [data-kit-row-open]'), null, 15000);
  await press('[data-dm-panel="pages"] .kit-row-open, [data-dm-panel="pages"] [data-kit-row-open]');
  await until('the reader', () => !!document.querySelector('#reader-scrim.open .reader-body'), null, 15000);
  await delay(400);
  await page.evaluate(() => { document.querySelector('#reader-scrim .reader-body').insertAdjacentHTML('afterbegin', '<input type="text" id="e2e-prefilled" value="/Users/someone/brain" style="width:200px">'); });
  await press('#e2e-prefilled');   // focused and clicked, never changed
  await press('#rail .rail-btn[data-view="sync"]');
  await until('Sync', () => (document.querySelector('#rail .rail-btn.active') || { getAttribute: () => null }).getAttribute('data-view') === 'sync', null, 10000).catch(() => null);
  q = await page.evaluate(() => ({ confirm: !!document.querySelector('.cfd-card'), rail: (document.querySelector('#rail .rail-btn.active') || { getAttribute: () => null }).getAttribute('data-view'), reader: !!document.querySelector('#reader-scrim.open') }));
  step('x2: a PRE-FILLED field left as drawn is not typing — a rail press goes with no question', !q.confirm && q.rail === 'sync' && !q.reader, JSON.stringify(q));
  step('no uncaught page errors', consoleErrors.length === 0, consoleErrors.join(' | '));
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
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-wizard-dismiss: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
