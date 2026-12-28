/**
 * cloud-setup-browser.mjs: Setup › Claude & ChatGPT in a real browser, with real pointer presses at coordinates, over the
 * app's real server in an invented world. /api/cloud and /api/computers are answered in the page (window.__x), so nothing is
 * sent anywhere. Used by e2e-cloud-may-save.mjs and e2e-cloud-remove-stop.mjs. SHOTS=<folder> keeps pictures.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net'; import os from 'node:os'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from '../visual/browser.js';
import { CdpConnection, CdpPage } from '../visual/cdp.js';
import { buildWorld, SERVER_PRELOAD } from '../fixtures/world-v412/world.mjs';
const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
export { findBrowser, delay };

function stub() {
  const real = window.fetch.bind(window);
  const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
  const X = window.__x = { sent: [], hold: null, status: {}, saves: { ok: true, waiting: 0, oldest: null, recording: { claude: false, chatgpt: false }, heldBy: null }, remove: null };
  window.fetch = async (u, i = {}) => {
    const p = new URL(typeof u === 'string' ? u : u.url, location.href).pathname;
    if (!/^\/api\/(cloud\/|computers$)/.test(p)) return real(u, i);
    const body = i.body ? JSON.parse(i.body) : null; X.sent.push([i.method || 'GET', p, body]);
    if (p === '/api/cloud/status') return J({ ok: true, setUp: true, before: { backup: true, onGitHub: true, backedUp: true }, readToken: true, domainsHere: ['early-computing'], domains: ['early-computing'], adminHere: true, address: 'https://curator-abc123.example.workers.dev/mcp', tokenLink: '', tokenKept: { since: null }, recorded: false, chatgptMaySave: true, ...X.status });
    if (p === '/api/cloud/check') return J({ ok: true, version: '6', asOf: new Date().toISOString(), lastAskedAt: new Date().toISOString(), apps: { claude: { signedInAt: new Date().toISOString() }, chatgpt: { signedInAt: new Date().toISOString() } } });
    if (p === '/api/cloud/saves') return J(X.saves, X.saves.ok ? 200 : 504);
    if (p === '/api/cloud/recording') { await new Promise((r) => { X.hold = r; }); Object.assign(X.saves.recording, body); return J({ ok: true, recording: { ...X.saves.recording }, cloudIndex: { ok: true } }); }
    if (p === '/api/cloud/pairing-code') return J({ ok: true, code: '48217730', expiresAt: new Date(Date.now() + 6e5).toISOString() });
    if (p === '/api/cloud/remove') return J(X.remove || { ok: true, effects: ['server', 'storage', 'branch', 'local'].map((id) => ({ id, done: true })) }, X.remove ? 409 : 200);
    if (p === '/api/computers') return J({ ok: true, others: [{ name: 'Laptop', named: true }] });
    return J({ ok: false, code: 'failed', words: 'Not answered here.' }, 500);
  };
}

/** Runs `body(t)`; `t`: start, press, X (run in the page), until, step, shot, size. Always stops what it started. */
export async function inBrowser(name, body) {
  let passed = 0, failed = 0; const step = (n, ok, d) => { if (ok) passed++; else failed++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok || d === undefined ? '' : ' — ' + String(JSON.stringify(d)).slice(0, 500)}`); };
  if (!findBrowser()) { console.log(`⊘ ${name}: no Chrome / Chromium / Edge found — skipped (it needs a real browser).`); process.exit(0); }
  const SHOTS = process.env.SHOTS ? path.resolve(process.env.SHOTS) : null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-cloud-setup-')); const env = { ...process.env, ...buildWorld(base).env, CURATOR_NO_OPEN: '1' };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
  let browser, conn, srv;
  try {
    const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
    srv = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env: { ...env, PORT: String(port) }, stdio: 'ignore' });
    const O = `http://localhost:${port}`; for (let i = 0; i < 150; i++) { try { if ((await fetch(O + '/api/version')).ok) break; } catch { /* starting */ } await delay(200); }
    browser = await launchBrowser(); conn = await CdpConnection.connect(browser.wsUrl); const page = await CdpPage.create(conn);
    const X = (fn, arg) => page.evaluate(fn, arg);
    const until = async (label, fn, arg, ms = 15000) => { for (const t0 = Date.now(); ;) { let v = null; try { v = await X(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out: ' + label); await delay(60); } };
    const box = (x) => { const e = document.getElementById(x); if (!e || e.disabled) return null; let r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) { e.scrollIntoView({ block: 'center' }); r = e.getBoundingClientRect(); } const cx = r.left + r.width / 2, cy = r.top + r.height / 2, hit = document.elementFromPoint(cx, cy); return { cx, cy, top: r.top, ok: !!hit && (hit === e || e.contains(hit)) }; };
    /** A press at coordinates, once the control stands still and nothing covers it. */
    const press = async (id) => { let was = null; for (const t0 = Date.now(); ;) { const b = await until('#' + id, box, id); if (was && b.ok && Math.abs(b.cy - was.cy) < 0.5 && b.cx === was.cx) { await page.click(b.cx, b.cy); return; } was = b; if (Date.now() - t0 > 10000) throw new Error('covered or moving: ' + id); await delay(120); } };
    const start = async (set = {}, theme = 'dark') => {
      await page.navigate(O + '/api/version');
      await X((t) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', t); localStorage.setItem('curator-next-view', 'home'); }, theme);
      await page.navigate(O + '/'); await until('Home', () => !!document.querySelector('.hm-page'), null, 40000);
      await X(stub); await X((s) => { Object.assign(window.__x, s); document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'connect', item: 'phone', flow: 'phone' } })); }, set);
      await until('the page', () => !!document.getElementById('su-ph-remove'));
    };
    const shot = async (n) => { if (!SHOTS) return; await delay(300); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, n + '.png'), Buffer.from(data, 'base64')); };
    /** Nothing sticks out of the panel, the page does not scroll sideways, and a notice has its buttons under its words. */
    const fits = () => X(() => { const d = document.getElementById('setup-dock').getBoundingClientRect(); const n = document.querySelector('#setup-dock .kit-notice'), a = n && n.querySelector('.kit-notice-acts'); return document.documentElement.scrollWidth <= innerWidth && (!a || a.getBoundingClientRect().top >= n.querySelector('.kit-notice-text').getBoundingClientRect().bottom - 1) && [...document.querySelectorAll('#setup-dock .su-ph-addrs *, #setup-dock .kit-notice *')].every((e) => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= d.left - 1 && r.right <= d.right + 1); }); });
    const say = () => X(() => document.querySelector('#setup-dock .su-flow').innerText.replace(/\s+/g, ' '));
    const sent = (p, m) => X(([a, b]) => window.__x.sent.filter((s) => s[1] === a && (!b || s[0] === b)).map((s) => s[2]), [p, m || '']);
    await body({ start, press, X, until, step, shot, fits, say, sent, size: (w, h) => page.setViewport(w, h, 2), focus: () => X(() => document.activeElement && document.activeElement.id), key: async (k) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k === ' ' ? 'Space' : k, windowsVirtualKeyCode: { Tab: 9, Enter: 13, Escape: 27, ' ': 32 }[k], ...(type === 'keyDown' && k !== 'Tab' && k !== 'Escape' ? { text: k === 'Enter' ? '\r' : k } : {}) }); } });
  } catch (err) { step('the run finished', false, String(err && err.stack || err)); } finally {
    if (conn) { try { await conn.close(); } catch { /* */ } } if (browser) { try { await browser.close(); } catch { /* */ } } if (srv) srv.kill('SIGKILL');
    await delay(300); rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0);
}
