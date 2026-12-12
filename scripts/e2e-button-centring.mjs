#!/usr/bin/env node
/**
 * e2e-button-centring.mjs — the label sits on the button's centre, measured
 * in a real browser (LIVE_LOCAL; v4.17.0 package K, owner A4).
 *
 * Starts the app on a free port with an ISOLATED user-data dir, the dev kit
 * page on (CURATOR_KIT_PAGE=1) and CURATOR_NO_OPEN, then, in the LIGHT and
 * the DARK theme, for EVERY `.btn` on the kit page (every kind and both
 * sizes, with and without an icon, and the AI-paid face):
 *   · finds the label's real baseline (a zero-size inline probe),
 *   · takes the lowercase centre (baseline − x-height / 2) and the capital
 *     centre (baseline − cap-height / 2), from the page's own font,
 *   · the OPTICAL centre is their mean; its offset from the button's border
 *     box centre must be within ±0.5 px,
 *   · the leading icon's centre must be within ±0.5 px of the button's centre,
 *   · the button's height is its tier's token (32 / 28 px) and a kit-seg
 *     option, a listbox button (`.lb-btn`, and `.lb-btn.btn-xs`) and a
 *     `.btn` of the same tier have the SAME outer height.
 *
 *   node scripts/e2e-button-centring.mjs [--keep]
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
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
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 900) : '')); }
  return !!ok;
}

if (!findBrowser()) {
  console.log('⊘ e2e-button-centring: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-btn-'));
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', CURATOR_KIT_PAGE: '1', CURATOR_TEST_USER_DATA_DIR: path.join(base, 'ud'), HOME: path.join(base, 'home') });
const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

/** In the page: one reading per visible `.btn` that has a text label. */
const MEASURE = (rootSel) => {
  const cv = document.createElement('canvas').getContext('2d');
  const out = [];
  document.querySelector(rootSel).querySelectorAll('.btn').forEach((b) => {
    const br = b.getBoundingClientRect();
    if (!br.width || !br.height) return;
    const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    let n; let node = null;
    while ((n = w.nextNode())) { if (n.textContent.trim()) { node = n; break; } }
    if (!node) return;
    let wrap = null;
    if (node.parentElement === b) { wrap = document.createElement('span'); node.parentNode.insertBefore(wrap, node); wrap.appendChild(node); }
    const el = node.parentElement; const cs = getComputedStyle(el);
    cv.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const x = cv.measureText('x').actualBoundingBoxAscent; const H = cv.measureText('H').actualBoundingBoxAscent;
    const probe = document.createElement('span');
    probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    el.insertBefore(probe, el.firstChild);
    const base0 = probe.getBoundingClientRect().bottom; probe.remove();
    if (wrap) { wrap.parentNode.insertBefore(node, wrap); wrap.remove(); }
    const b2 = b.getBoundingClientRect(); const c = b2.top + b2.height / 2;
    const ic = b.querySelector('svg'); let iconOff = null;
    if (ic) { const r = ic.getBoundingClientRect(); iconOff = r.top + r.height / 2 - c; }
    out.push({
      tier: b.classList.contains('btn-xs') ? 'sm' : 'md', kind: b.getAttribute('data-kit-btn') || '', h: b2.height,
      lower: base0 - x / 2 - c, cap: base0 - H / 2 - c, optical: base0 - (x + H) / 4 - c, iconOff, text: node.textContent.trim().slice(0, 16),
    });
  });
  return out;
};

let browser = null; let conn = null;
const fmt = (v) => (Math.round(v * 100) / 100).toFixed(2);
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.navigate(origin + '/next/kit.html');
  for (const [theme, dpr] of [['light', 2], ['dark', 2], ['light', 1], ['dark', 1]]) {
    await page.setViewport(1440, 1200, dpr);
    // The kit page draws every part in a DARK column and a LIGHT one (`data-theme="light"`).
    const rootSel = theme === 'light' ? '.k2-col[data-theme="light"]' : '.k2-col:not([data-theme])';
    await delay(300);
    const rows = await page.evaluate(MEASURE, rootSel);
    step(theme + ' @' + dpr + 'x: the kit page draws buttons (≥ 12 measured, both tiers)', rows.length >= 12 && rows.some((r) => r.tier === 'md') && rows.some((r) => r.tier === 'sm'), rows.length);
    for (const tier of ['md', 'sm']) {
      const set = rows.filter((r) => r.tier === tier);
      const worst = set.reduce((m, r) => Math.max(m, Math.abs(r.optical)), 0);
      const lo = set.reduce((m, r) => Math.max(m, Math.abs(r.lower)), 0);
      const cp = set.reduce((m, r) => Math.max(m, Math.abs(r.cap)), 0);
      console.log('    ' + theme + ' @' + dpr + 'x ' + tier + ': n=' + set.length + ' h=' + [...new Set(set.map((r) => r.h))].join('/') + ' optical ' + fmt(set[0].optical) + ' (worst ' + fmt(worst) + ') lowercase ' + fmt(set[0].lower) + ' capitals ' + fmt(set[0].cap));
      step(theme + ' @' + dpr + 'x ' + tier + ': every label within 0.5 px of the button centre (optical mean)', worst <= 0.5, JSON.stringify(set.filter((r) => Math.abs(r.optical) > 0.5).slice(0, 3)));
      step(theme + ' @' + dpr + 'x ' + tier + ': lowercase and capitals each within 1 px', lo <= 1 && cp <= 1, fmt(lo) + ' / ' + fmt(cp));
      step(theme + ' @' + dpr + 'x ' + tier + ': height is the tier token (' + (tier === 'md' ? 32 : 28) + ' px)', set.every((r) => r.h === (tier === 'md' ? 32 : 28)), [...new Set(set.map((r) => r.h))].join());
      const icons = set.filter((r) => r.iconOff !== null);
      step(theme + ' @' + dpr + 'x ' + tier + ': a leading icon stays on the button centre (±0.5 px)', icons.every((r) => Math.abs(r.iconOff) <= 0.5), JSON.stringify(icons.filter((r) => Math.abs(r.iconOff) > 0.5).slice(0, 3)));
    }
    // Same-tier controls have the same outer height.
    const heights = await page.evaluate((rs) => {
      const mk = (html) => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:-9999px;top:0'; d.innerHTML = html; document.querySelector(rs).appendChild(d); return d; };
      const d = mk('<span class="kit-seg" id="__seg"><button class="kit-seg-opt" role="radio">One</button><button class="kit-seg-opt" role="radio">Two</button></span>' +
        '<button class="btn btn-secondary" id="__md">Md</button><button class="btn btn-secondary btn-xs" id="__sm">Sm</button>' +
        '<span class="lb"><button class="lb-btn" id="__lbmd">List</button></span><span class="lb"><button class="lb-btn btn-xs" id="__lbxs">List</button></span>');
      const h = (id) => d.querySelector(id).getBoundingClientRect().height;
      const r = { seg: d.querySelector('#__seg').getBoundingClientRect().height, md: h('#__md'), sm: h('#__sm'), lbmd: h('#__lbmd'), lbxs: h('#__lbxs') };
      d.remove(); return r;
    }, rootSel);
    step(theme + ' @' + dpr + 'x: kit-seg is as tall as a md button (' + JSON.stringify(heights) + ')', heights.seg === heights.md);
    step(theme + ' @' + dpr + 'x: a listbox button is as tall as a md button; `.lb-btn.btn-xs` as a sm button', heights.lbmd === heights.md && heights.lbxs === heights.sm);
  }
} catch (err) {
  step('the run finished', false, err && err.stack ? err.stack : String(err));
  console.log(serverLog.slice(-2000));
} finally {
  try { if (conn) conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
  child.kill();
  if (!KEEP) rmSync(base, { recursive: true, force: true });
}
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-button-centring: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
