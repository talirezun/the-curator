#!/usr/bin/env node
/**
 * e2e-setup-left.mjs — v4.17.1, package UI (owner approval A31; findings
 * C1–C6, D1, D3, D10). LIVE_LOCAL: a real browser, REAL pointer presses
 * (elementFromPoint hit-test + CDP mouse events, never el.click()), on the
 * isolated demo world (scripts/fixtures/world-v412: fake HOME, own user-data
 * and knowledge folder, CURATOR_NO_OPEN). Nothing is written to a harness:
 * every press stops before the press that writes, and that button is asserted.
 *
 *   §1 COUNTS AGREE: Setup's head "N left" = the rail's Setup figure = Home's
 *      rows that open Setup; the rail's Home badge = Home's red + amber rows.
 *   §2 ≤ 3 PRESSES, every row kind on Home: Fix in Setup (1) lands on THAT
 *      item's card at level 2 with Back (one landing); its verb (2) opens the
 *      card's step; the press that does it (3) is on screen and enabled.
 *      The commit row (B6): Fix in Setup (1) → Copy the request (2).
 *   §3 NO FLICKER: a quiet refresh removes no element from the panel
 *      (MutationObserver), and only "Checking…" appears at the end of the
 *      head's sentence; the × does not move.
 *   §4 COPY FEEDBACK (D10): every copy control met on these screens is
 *      pressed: its own label reads "Copied ✓" (or "Couldn’t copy"), the
 *      button keeps its width and focus, a live region says it.
 *   --shots <dir> writes the approved pictures' states from this build.
 *
 *   node scripts/e2e-setup-left.mjs [--shots <dir>] [--keep]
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
import { buildWorld, SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}
if (!findBrowser()) { console.log('⊘ e2e-setup-left: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const cleanEnv = () => {
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL', 'CODEX_HOME', 'XDG_CONFIG_HOME']) delete env[k];
  return env;
};

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-left-'));
const W = buildWorld(base);
let browser = null; let conn = null; let srv = null;
const COMMIT = { count: 2, projects: [{ domain: 'early-computing', project: 'exhibit-site', folder: 'exhibit-site', files: ['CLAUDE.md'] }, { domain: 'early-computing', project: 'lecture-series', folder: 'lecture-series', files: ['AGENTS.md'] }],
  prompt: 'In each project folder below, commit ONLY the file(s) named.\n- exhibit-site: CLAUDE.md\n- lecture-series: AGENTS.md\n' };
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
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  try { await page.send('Browser.grantPermissions', { origin: O, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }); } catch { /* the face says "Couldn’t copy" then — still feedback */ }

  const until = async (label, fn, arg, ms = 20000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(120);
    }
  };
  let presses = 0;
  const pressAt = async (sel) => {
    const h = await page.evaluate((x) => {
      const el = document.querySelector(x); if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { x: cx, y: cy, ok: !!hit && (hit === el || el.contains(hit)), hit: hit ? hit.tagName + '.' + hit.className : null };
    }, sel);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel + (h ? ' hit ' + h.hit : ''));
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    presses++;
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast]').forEach((t) => { t.hidden = true; }));
    await delay(250);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const closeSetup = async () => { if (await page.evaluate(() => !document.getElementById('setup-dock').hidden)) await pressAt('#setup-dock [data-su-close]'); await delay(200); };
  const goHome = async () => { await pressAt('#rail .rail-btn[data-view="home"]'); await until('Home', () => !!document.querySelector('.hm-page')); await delay(600); };

  await page.navigate(O + '/api/version');
  await page.evaluate((c) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'home'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); localStorage.setItem('curator-setup-commit-v1', JSON.stringify(c)); }, COMMIT);
  await page.navigate(O + '/');
  await until('Home with its levels', () => !!document.querySelector('.hm-page') && !!document.querySelector('.hm-lvl'), null, 40000);
  await delay(1500);

  // ── §1 counts agree ─────────────────────────────────────────────────────
  console.log('\n§1 counts agree');
  const homeRows = await page.evaluate(() => [...document.querySelectorAll('.hm-need[data-opens-setup="1"]')].map((r) => ({ key: r.getAttribute('data-need'), title: r.querySelector('.hm-need-title').textContent, level: r.getAttribute('data-level') })));
  const railN = await page.evaluate(() => { const s = document.querySelector('#rail-setup [data-setup-left]'); return s ? Number(s.getAttribute('data-setup-left')) : 0; });
  const badge = await page.evaluate(() => { const b = document.querySelector('#rail .rail-btn[data-view="home"] .rail-need'); return b ? Number(b.textContent.replace(/\D+/g, '')) : 0; });
  const redAmber = await page.evaluate(() => document.querySelectorAll('.hm-need[data-level="red"], .hm-need[data-level="amber"]').length);
  await pressAt('#rail-setup');
  await until('Setup', () => /left|nothing left/.test((document.getElementById('su-title') || {}).textContent || ''));
  const head = await page.evaluate(() => document.getElementById('su-title').textContent);
  const headN = /nothing left/.test(head) ? 0 : Number((head.match(/(\d+) left/) || [])[1]);
  step('Setup\'s head (' + head + ') = the rail\'s Setup figure (' + railN + ') = Home\'s rows that open Setup (' + homeRows.length + ')', headN === railN && railN === homeRows.length && headN > 0, JSON.stringify(homeRows));
  step('the rail\'s Home badge (' + badge + ') = Home\'s red + amber rows (' + redAmber + ')', badge === redAmber);
  step('the commit row (B6) is ONE grey row', homeRows.filter((r) => /changes to commit/.test(r.title)).length === 1 && homeRows.find((r) => /changes to commit/.test(r.title)).level === 'grey', JSON.stringify(homeRows.map((r) => r.title)));
  const l1 = await page.evaluate(() => ({ primaries: document.querySelectorAll('#setup-dock .btn-primary').length, closes: document.querySelectorAll('#setup-dock [data-su-close]').length, linesWithButtons: [...document.querySelectorAll('#setup-dock .su-li')].filter((l) => l.querySelector('button')).length, level: document.querySelector('#setup-dock .su-panel').getAttribute('data-su-level') }));
  step('level 1: at most one primary (the next card is the only doer), one ×, every line is one press that only opens', l1.primaries <= 1 && l1.closes === 1 && l1.linesWithButtons === 0 && l1.level === '1', JSON.stringify(l1));
  await shot('02-setup-next-dark-1440');

  // ── §3 no flicker ──────────────────────────────────────────────────────
  console.log('\n§3 no flicker');
  await until('a quiet head (no read in flight)', () => { const c = document.querySelector('#setup-dock .su-checking'); return !!c && c.classList.contains('is-off'); }, null, 20000).catch(() => null);
  const xBefore = await page.evaluate(() => document.querySelector('#setup-dock [data-su-close]').getBoundingClientRect().x);
  await page.evaluate(() => {
    window.__removed = 0; window.__sawChecking = false;
    const dock = document.getElementById('setup-dock');
    window.__mo = new MutationObserver((ms) => { for (const m of ms) for (const n of m.removedNodes) if (n.nodeType === 1) window.__removed++; });
    window.__mo.observe(dock, { childList: true, subtree: true });
    window.__mo2 = new MutationObserver(() => { const c = dock.querySelector('.su-checking'); if (c && !c.classList.contains('is-off')) window.__sawChecking = true; });
    window.__mo2.observe(dock, { attributes: true, subtree: true, attributeFilter: ['class'] });
  });
  await page.evaluate(async () => { const m = await import('/next/views/setup/wire.js'); await m.refreshSetup({ plan: true }); });
  await delay(400);
  const fl = await page.evaluate(() => { window.__mo.disconnect(); window.__mo2.disconnect(); return { removed: window.__removed, checking: window.__sawChecking, x: document.querySelector('#setup-dock [data-su-close]').getBoundingClientRect().x }; });
  step('a quiet refresh removes NO element from the panel (MutationObserver: ' + fl.removed + ' removed)', fl.removed === 0, JSON.stringify(fl));
  step('…"Checking…" appeared at the end of the head\'s sentence while it read', fl.checking === true);
  step('…and the × did not move', Math.abs(fl.x - xBefore) < 0.5, JSON.stringify([xBefore, fl.x]));

  // ── §2 ≤ 3 presses from Home, every row kind ──────────────────────────
  console.log('\n§2 ≤ 3 presses from Home to done, every row kind');
  await closeSetup();
  const kinds = new Map();
  for (const r of homeRows) { const k = /^left:commit$/.test(r.key) ? 'commit' : /^left:harness:/.test(r.key) ? 'agent' : /^left:project:/.test(r.key) ? 'project' : 'section'; if (!kinds.has(k)) kinds.set(k, r); }
  const copySeen = [];
  for (const [kind, r] of kinds) {
    await goHome();
    presses = 0;
    const sel = '.hm-need[data-need="' + r.key + '"] [data-setup-door]';
    await pressAt(sel);
    await until('level 2 of ' + r.title, () => (document.querySelector('#setup-dock .su-panel') || {}).getAttribute && document.querySelector('#setup-dock .su-panel').getAttribute('data-su-level') === '2').catch(() => null);
    const land = await page.evaluate(() => ({ back: !!document.getElementById('su-level-back'), crumb: (document.querySelector('.su-crumb-t') || {}).textContent || '', go: !!document.getElementById('su-card-2-go'), copy: !!document.getElementById('su-commit-copy') }));
    step(kind + ' · "' + r.title + '": Fix in Setup lands on ITS card at level 2 with a real Back (one landing)', land.back && (kind === 'commit' || kind === 'section' || land.crumb === r.title), JSON.stringify(land));
    if (kind === 'commit') {
      const w0 = await page.evaluate(() => document.getElementById('su-commit-copy').getBoundingClientRect().width);
      await pressAt('#su-commit-copy');
      await delay(150);
      const c = await page.evaluate(() => ({ face: document.querySelector('#su-commit-copy .kit-copy').getAttribute('data-copy-face'), text: document.querySelector('#su-commit-copy .kit-copy-b').textContent, focus: document.activeElement && document.activeElement.id, w: document.getElementById('su-commit-copy').getBoundingClientRect().width, live: (document.getElementById('kit-copy-live') || {}).textContent }));
      await delay(100);
      const live = await page.evaluate(() => (document.getElementById('kit-copy-live') || {}).textContent || '');
      step('commit · ' + presses + ' presses to done: "Copy the request for my agent" answers on itself (' + c.text + '), same width, focus kept, said aloud', presses <= 2 && (c.face === 'ok' || c.face === 'failed') && Math.abs(c.w - w0) < 0.5 && c.focus === 'su-commit-copy' && /Copied|Couldn/.test(live), JSON.stringify({ c, live, presses }));
      copySeen.push('Copy the request for my agent');
      await shot('06c-commit-copied-dark-1440');
      continue;
    }
    if (kind === 'section') { step('section · ' + r.title + ': its page opens at level 2 in 1 press', presses === 1); continue; }
    await pressAt('#su-card-2-go');
    await until('the card\'s step', () => !!document.querySelector('#setup-dock .su-card-flow'), null, 20000).catch(() => null);
    await until('the card\'s plan', () => !document.querySelector('#setup-dock .su-card-flow [aria-busy="true"]'), null, 20000).catch(() => null);
    await delay(400);
    const doer = await page.evaluate(() => { const b = document.querySelector('#setup-dock .su-card-flow .btn-primary'); return b ? { label: b.textContent.trim(), disabled: b.disabled } : null; });
    step(kind + ' · ' + r.title + ': ' + presses + ' presses so far; the press that does it ("' + (doer && doer.label) + '") is on the card, enabled → ' + (presses + 1) + ' presses to done', presses === 2 && doer && !doer.disabled, JSON.stringify(doer));
    if (kind === 'agent') await shot('04b-setup-item-card-dark-1440');
    // §4: every copy control on this card answers on itself.
    const copies = await page.evaluate(() => [...new Set([...document.querySelectorAll('#setup-dock button')].map((b) => b.textContent.trim()).filter((t) => /^Copy\b/.test(t)))]);
    const byLabel = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('#setup-dock button')].find((x) => x.textContent.trim() === l || x.textContent.trim().startsWith(l)); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, hit: (() => { const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === b || b.contains(h)); })() }; }, label);
    for (const label of copies) {
      const p0 = await byLabel(label);
      if (!p0 || !p0.hit) { step('D10 · "' + label + '" is pressable', false, JSON.stringify(p0)); continue; }
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p0.x, y: p0.y });
      await page.click(p0.x, p0.y);
      await delay(200);
      const c = await page.evaluate((l) => { const a = document.activeElement; const f = a && a.querySelector ? a.querySelector('.kit-copy') : null; return { face: f ? f.getAttribute('data-copy-face') : null, focusIsIt: !!a && a.tagName === 'BUTTON' && a.textContent.includes(l) || !!(f && f.textContent.includes(l)), w: a ? a.getBoundingClientRect().width : 0 }; }, label);
      const live = await page.evaluate(() => (document.getElementById('kit-copy-live') || {}).textContent || '');
      step('D10 · "' + label + '" answers on itself (' + c.face + '), focus kept, same width, said aloud', (c.face === 'ok' || c.face === 'failed') && c.focusIsIt && Math.abs(c.w - p0.w) < 0.5 && /Copied|Couldn/.test(live), JSON.stringify({ c, live, w0: p0.w }));
      copySeen.push(label);
      await delay(2300);
      const back = await page.evaluate(() => { const a = document.activeElement; const f = a && a.querySelector ? a.querySelector('.kit-copy') : null; return f ? f.getAttribute('data-copy-face') : 'gone'; });
      step('…and returns to its label after about 2 s', back === 'idle' || back === 'gone', back);
    }
    await pressAt('#su-level-back');
    await delay(300);
    step(kind + ' · Back returns to level 1', await page.evaluate(() => document.querySelector('#setup-dock .su-panel').getAttribute('data-su-level') === '1'));
    await closeSetup();
  }
  step('D10: at least one copy control was pressed on these screens (' + copySeen.join(' · ') + ')', copySeen.length >= 1);

  // ── Light-theme pictures ──────────────────────────────────────────────
  if (SHOTS) {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    await page.evaluate(() => localStorage.setItem('curator-next-theme', 'light'));
    await page.navigate(O + '/');
    await until('Home', () => !!document.querySelector('.hm-lvl'), null, 40000);
    await delay(1200);
    await shot('01b-home-after-light-1440');
    await pressAt('#rail-setup');
    await delay(1500);
    await shot('02-setup-next-light-1440');
  }
  const errs = srv.log().split('\n').filter((l) => /Unhandled|TypeError|ReferenceError/.test(l));
  step('the server logged no TypeError/ReferenceError', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (err) {
  step('the run finished', false, err && err.stack);
} finally {
  try { if (conn) await conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
  if (srv) srv.child.kill();
  if (!KEEP) rmSync(base, { recursive: true, force: true });
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
