#!/usr/bin/env node
/**
 * e2e-cited-line.mjs (v4.22.0, "Exact"): a cited source opens the reader AT THE LINE,
 * marked, and the Map lights a page the answer knows only by one line, DRIVEN IN A REAL
 * BROWSER over the app's real routes (the chat stub answers; no provider call, no
 * spend). Every press is a real pointer at hit-tested coordinates.
 *   · a number in the text: the reader opens, the claim's own line is marked and in sight;
 *   · the second number of the same page lands on ITS line; the Sources row lands too;
 *   · a claim without a figure opens the page at its top, nothing marked;
 *   · Esc gives focus back; at 760 px and in the light theme the mark is seen;
 *   · the Map: the page read by its line alone is named among the quoted pages.
 *
 *   node scripts/e2e-cited-line.mjs [--shots <dir>]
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
import { writeConstellationDomains } from './fixtures/constellation/write-world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 200) : '')); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}
if (!findBrowser()) {
  console.log('⊘ e2e-cited-line: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── the ONE world ─────────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-line-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', new Date().toISOString(), '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
});
writeConstellationDomains(ws.domains, { scale: 0.3, mirror: true });
// a long page whose two facts stand far below its top
const PARA = Array.from({ length: 40 }, (_, i) => `The workshop kept plain notes about glass, sand and heat, part ${i + 1} of many.`).join('\n\n');
writeFileSync(path.join(ws.domains, 'fermentation', 'wiki', 'entities', 'odrin-works.md'),
  `---\ntype: entity\n---\n# Odrin Works\n\n${PARA}\n\n## Costs, 2025\n\n- The furnace licence cost 1.250 EUR a year.\n- See [[koji]].\n\n${PARA}\n\n- The kiln opened on 2024-03-08 in Brno.\n\n${PARA}\n`);
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains,
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });
const answersFile = path.join(base, 'answers.json');
const P = '[source: entities/odrin-works.md]';
writeFileSync(answersFile, JSON.stringify([{ match: 'furnace licence', answer: `The furnace licence was €1,250 a year ${P}. The kiln opened on 8 March 2024 ${P}.\n\nOdrin Works values careful craft ${P}.` },
  ...JSON.parse(readFileSync(path.join(REPO, 'scripts', 'fixtures', 'constellation', 'answers.json'), 'utf8'))]));
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData,
  CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home, CHAT_STUB_LOG: path.join(base, 'stub.log'),
  CHAT_STUB_ANSWERS: answersFile, CHAT_STUB_CHUNK_MS: '60', CHAT_STUB_LATENCY_MS: '200',
  CURATOR_BG_CONSTELLATION: '1', CURATOR_CONSTELLATION_FAST: '1' });
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/chat-model-stub.mjs'), path.join(REPO, 'src', 'server.js')],
  { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
for (let i = 0; i < 400; i++) {
  let st = [];
  try { st = (await (await fetch(origin + '/api/constellation/status')).json()).domains || []; } catch { st = []; }
  if (st.length && st.every((d) => d.state === 'ready')) break;
  await delay(500);
}

let browser = null;
let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 900, 1);
  const theme = async (t) => {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: t }] });
    await page.evaluate((x) => { localStorage.setItem('curator-next-theme', x); document.documentElement.setAttribute('data-theme', x); }, t);
    await delay(250);
  };
  await page.navigate(origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'chat'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); localStorage.setItem('curator-next-chat-domain', 'fermentation'); });
  await page.navigate(origin);
  const until = async (label, fn, arg, ms = 20000) => {
    const t = Date.now();
    for (;;) {
      let v = null;
      try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t > ms) throw new Error('timed out waiting for ' + label);
      await delay(120);
    }
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    await delay(400);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const hitTest = (sel, which = 0, noScroll = false) => page.evaluate((s, w, ns) => {
    const all = [...document.querySelectorAll(s)];
    const el = w === 'last' ? all[all.length - 1] : all[w];
    if (!el) return { ok: false, why: 'missing' };
    if (!ns) el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return { ok: false, why: 'no box' };
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    const top = document.elementFromPoint(x, y);
    const hit = !!top && (top === el || el.contains(top));
    const d = (n) => (n ? (n.tagName + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).join('.') : '')).slice(0, 90) : 'null');
    return { ok: hit, x, y, why: hit ? '' : 'covered by ' + d(top) };
  }, sel, which, noScroll);
  const press = async (sel, which = 0, noScroll = false) => {
    const h = await hitTest(sel, which, noScroll);
    if (!h.ok) throw new Error('real-pointer press refused on ' + sel + ' [' + which + ']: ' + h.why);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    return h;
  };
  const key = async (k, code, keyCode, mods = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode, modifiers: mods });
    await delay(120);
  };
  const answers = () => page.evaluate(() => document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length);
  const ask = async (text) => {
    const before = await answers();
    await press('#chat-input');
    await page.send('Input.insertText', { text });
    await press('#chat-send-btn');
    const t = Date.now();
    for (;;) {
      const busy = await page.evaluate(() => !!document.querySelector('#chat-send-btn[data-send-stop]'));
      if (!busy && (await answers()) > before) break;
      if (Date.now() - t > 40000) throw new Error('timed out waiting for the answer');
      await delay(80);
    }
    await delay(600);
  };
  /** The open reader: its mark, whether it is in sight, and what is marked. */
  const reader = () => page.evaluate(() => {
    const box = document.querySelector('.reader-scrim.open .reader-body');
    if (!box || !box.querySelector('.reader-body-text')) return null;
    const m = [...box.querySelectorAll('.reader-cited-line')];
    const b = box.getBoundingClientRect(); const r = m[0] ? m[0].getBoundingClientRect() : null;
    return { n: m.length, text: m[0] ? m[0].textContent : '', seen: !!r && r.top >= b.top && r.bottom <= b.bottom, scroll: Math.round(box.scrollTop), bg: m[0] ? getComputedStyle(m[0]).backgroundColor : '' };
  });
  const openBy = async (sel, which = 0) => { await press(sel, which); await until('the reader', () => !!document.querySelector('.reader-scrim.open .reader-body-text')); await delay(400); return reader(); };
  const closeReader = async () => { await key('Escape', 'Escape', 27); await until('the reader closed', () => !document.querySelector('.reader-scrim.open')); await delay(250); };

  await until('Ask', () => !!document.querySelector('#chat-input'));
  await ask('How much did the furnace licence cost at Odrin Works?');
  const N = '#chat-thread .chat-msg-assistant [data-cite-n="1"]';
  let r = await openBy(N, 0);
  step('★ the first number opens the page at the claim\'s line, marked and in sight', r.n === 1 && r.seen && r.scroll > 200 && /The furnace licence cost 1\.250 EUR a year/.test(r.text), JSON.stringify(r));
  step('the mark has a colour of its own', !/rgba\(0, 0, 0, 0\)|transparent/.test(r.bg), r.bg);
  step('a screen reader hears it', /^The cited line: /.test(r.text), r.text);
  await shot('cited-line-dark');
  await closeReader();
  r = await openBy(N, 1);
  step('★ the second number of the same page lands on ITS line (a date in another form)', r.n === 1 && r.seen && /2024-03-08/.test(r.text), JSON.stringify(r));
  await closeReader();
  r = await openBy(N, 2);
  step('★ a claim with no figure opens the page at its top, nothing marked', r.n === 0 && r.scroll === 0, JSON.stringify(r));
  await closeReader();
  r = await openBy('#chat-thread .answer-sources [data-kit-row-open]', 0);
  step('★ the Sources row lands on the line too', r.n === 1 && r.seen && /1\.250 EUR/.test(r.text), JSON.stringify(r));
  await closeReader();
  step('Esc gives focus back to the row', await page.evaluate(() => !!document.activeElement && document.activeElement.hasAttribute('data-kit-row-open')));

  await press('#chat-map-btn');
  await until('the map', () => !!document.querySelector('#chat-map'));
  await delay(4000);
  const lit = await page.evaluate(() => ({ named: [...document.querySelectorAll('#chat-map *')].filter((e) => e.childElementCount === 0 && /Odrin Works/.test(e.textContent || '')).length,
    head: ((document.querySelector('.chp-map-head') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 200) }));
  step('★ the Map: the quoted page is on it, as every quoted page', lit.named > 0 || /1 quoted/.test(lit.head), JSON.stringify(lit));
  await shot('cited-line-map');

  r = await openBy('#chat-map .cst-badge:not([hidden])', 0);
  step('★ the quoted star on the Map opens the page at the line', r.n === 1 && r.seen && /1\.250 EUR/.test(r.text), JSON.stringify(r));
  await closeReader();
  await press('#chat-map-close');
  await until('the map closed', () => !document.querySelector('#chat-map'));
  await theme('light');
  await page.setViewport(760, 900, 1);
  await delay(600);
  r = await openBy(N, 0);
  step('narrow and light: the line is marked and in sight', r.n === 1 && r.seen, JSON.stringify(r));
  await shot('cited-line-light-760');
} catch (e) {
  step('the run reached its end', false, (e && e.stack) || e);
  console.log(serverLog.slice(-2000));
} finally {
  try { if (conn) await conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  try { child.kill('SIGTERM'); } catch { /* gone */ }
  await delay(300);
  try { rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* best effort */ }
}
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-cited-line: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
