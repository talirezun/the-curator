#!/usr/bin/env node
/**
 * e2e-domain.mjs — the Domain page on the kit (phase 3, CONTRACT-domain-v3),
 * DRIVEN IN A REAL BROWSER (LIVE_LOCAL).
 *
 * Starts the app on a free port against an ISOLATED world (scripts/demo-domain.mjs,
 * its own user-data and domains dirs, a FAKE HOME, CURATOR_NO_OPEN) with the
 * model stubbed (scripts/test-helpers/health-model-stub.mjs): no provider call
 * is possible, and the stub's refusal log is asserted empty. Then, the way a
 * person does it:
 *
 *   · Simple: Add · Pages · Health (+ Projects, the demo domain has two), the
 *     one status sentence, no numbered section, the quiet "More in Pro" line;
 *     the Add tab's run line with its cost before a file, and a picked tiny .md
 *     file's own estimate (the UI path up to the cost — no real ingest: a
 *     real ingest needs a full model stub, see the report);
 *   · Ingest pressed by a real pointer with the ingest STREAM answered in the
 *     page (a canned `done` frame, no model, no write): the finished report
 *     beside the drop field with their tops aligned and equal widths at 1440,
 *     stacked with the same left edge and width at 1100 and 375 (owner
 *     report, 2026-12-01);
 *   · the tab strip by keyboard (←/→ move AND select, focus stays on a tab);
 *     Pages: search, a row opens the reader, Esc puts focus back on the row;
 *   · Health: a FREE repair (no model) — the outcome on the row, focus never on body;
 *   · "···" › Rename… and Delete…: today's confirm cards, Cancel changes nothing;
 *   · tab memory across a reload; Pro on: six tabs, the figure strip, the Pages
 *     table with real links and sizes, Files, Projects; a remembered Files tab
 *     falls back to Add with Pro off and comes back with Pro on;
 *   · a background paint never closes the open "···" menu;
 *   · 375 px: no sideways scroll in either mode, the tab strip scrolls, the
 *     table stacks; both themes.
 *
 *   node scripts/e2e-domain.mjs [--shots <dir>] [--keep]
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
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
  console.log('⊘ e2e-domain: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── the isolated world ─────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-domain-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', new Date().toISOString(), '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
});
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains,
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });
// One original source, so the Files tab has a raw file to list.
mkdirSync(path.join(ws.domains, 'early-computing', 'raw'), { recursive: true });
writeFileSync(path.join(ws.domains, 'early-computing', 'raw', 'on-early-machines.md'), '# On early machines\n\nA short synthetic note.\n');
const tiny = path.join(base, 'tiny-note.md');
writeFileSync(tiny, '# A tiny note\n\nCharles Babbage designed the Analytical Engine.\n');
const stubLog = path.join(base, 'stub.log');
writeFileSync(stubLog, '');

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData,
  CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home, HEALTH_STUB_LOG: stubLog });
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/health-model-stub.mjs'), path.join(REPO, 'src', 'server.js')],
  { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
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
  await page.setViewport(1360, 1000, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await page.navigate(origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'domains'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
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
    await delay(200);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const key = async (k, code, keyCode) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode });
  };
  const click = (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return false; if (el.focus) el.focus(); el.click(); return true; }, sel);
  const active = () => page.evaluate(() => { const a = document.activeElement; return a ? { id: a.id || '', body: a === document.body, tab: a.getAttribute && a.getAttribute('data-kit-tab'), text: (a.textContent || '').trim().slice(0, 40) } : null; });
  const notBody = () => page.evaluate(() => !!document.activeElement && document.activeElement !== document.body);
  const tabsDrawn = () => page.evaluate(() => [...document.querySelectorAll('[data-kit-tabs="dmt"] [data-kit-tab]')].map((b) => b.getAttribute('data-kit-tab')));
  const shown = () => page.evaluate(() => [...document.querySelectorAll('[data-dm-panel]')].filter((p) => !p.hidden && p.getAttribute('role') === 'tabpanel').map((p) => p.getAttribute('data-dm-panel')));
  const tab = async (id) => { await click('#dmt-tab-' + id); await until('tab ' + id, (t) => { const p = document.querySelector('[data-dm-panel="' + t + '"][role="tabpanel"]'); return p && !p.hidden; }, id); await delay(300); };
  const noSideways = () => page.evaluate(() => {
    const m = document.querySelector('main.main') || document.scrollingElement;
    return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
  });
  const setPro = async (on) => {
    await page.evaluate(async (v) => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v ? 'pro' : 'simple' }) }); }, on);
    await page.evaluate(() => location.reload());
    await until('the page after a mode change', (want) => document.documentElement.getAttribute('data-pro') === want && !!document.querySelector('[data-kit-tabs="dmt"]'), on ? 'on' : 'off', 30000);
    await delay(700);
  };

  await until('the Domain page', () => !!document.querySelector('[data-kit-tabs="dmt"]') && !!document.querySelector('.kit-op-status'), null, 40000);
  await until('the health count', () => /things? to look at|Nothing to look at/.test(document.querySelector('.kit-op-status').textContent), null, 30000);
  await delay(600);

  // ── 1. Simple ─────────────────────────────────────────────────────────────
  step('opens in Simple (Pro off)', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off'));
  const sTabs = await tabsDrawn();
  step('Simple draws Add · Pages · Health, plus Projects because this domain has two', JSON.stringify(sTabs) === '["add","pages","health","projects"]', sTabs);
  step('an install with no remembered tab lands on Add', JSON.stringify(await shown()) === '["add"]', await shown());
  const status = await page.evaluate(() => document.querySelector('.kit-op-status').textContent);
  step('ONE status sentence from real state', /^23 pages from 4 sources\. Last added .+\. \d+ things? to look at\.$/.test(status), status);
  step('no numbered section, no overview tiles, no PRO label', await page.evaluate(() => !document.querySelector('.cur-section-num, .dm-section-num, .cur-ov, [data-pro-mark], [data-detail="pro"]')
    && !/[①②③④⑤]/.test(document.querySelector('#view-root').textContent)));
  step('one quiet "More in Pro" line', await page.evaluate(() => document.querySelectorAll('.dmp-quiet:not([hidden])').length === 1));
  await until('the typical run line', () => !!document.getElementById('ing-typical-runline'), null, 15000);
  step('Add: the run line says the model and the cost before a file is chosen',
    await page.evaluate(() => /Runs on .+\$/.test(document.getElementById('ing-typical-runline').textContent) && /typical article/.test(document.getElementById('ing-typical-runline').textContent)),
    await page.evaluate(() => document.getElementById('ing-typical-runline').textContent));
  step('Add: the domain picker is not drawn on the domain\'s own page', await page.evaluate(() => !document.getElementById('ing-domain')));
  await shot('simple-add-dark');
  {
    const { root } = await page.send('DOM.getDocument', { depth: -1, pierce: true });
    const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#ing-file-input' });
    await page.send('DOM.setFileInputFiles', { nodeId, files: [tiny] });
    await until('the file\'s own estimate', () => !!document.getElementById('ing-runline'), null, 15000);
    step('a picked file: its own run line with tokens and cost, and Ingest enabled (not pressed: no model call)',
      await page.evaluate(() => /Runs on .+\$/.test(document.getElementById('ing-runline').textContent) && !document.getElementById('ing-submit-btn').disabled),
      await page.evaluate(() => document.getElementById('ing-runline').textContent));
    await shot('simple-add-file-dark');
  }

  // ── 1b. ★ The finished report beside the drop field: aligned, proportionate ─
  // Owner report (2026-12-01): after an ingest the "Ingest finished" report
  // sat beside the drop field with its top lower (the report's own top
  // margin) and, stacked at a narrower window, narrower than the field (a
  // 640 px cap inside a wider cell). The ingest stream is answered IN THE PAGE
  // (a canned SSE `done` frame for POST /api/ingest only): no model call, no
  // write. Ingest is pressed with a real pointer.
  {
    await page.evaluate(() => {
      window.__realFetch = window.fetch;
      window.fetch = async (url, opts) => {
        if (String(url) === '/api/ingest' && opts && opts.method === 'POST') {
          const done = { type: 'done', title: 'A tiny note', pagesWritten: [], warnings: [
            'On 4 pages (entities/charles-babbage.md, entities/ada-lovelace.md, …and 2 more), some new wording was not added because it looked mostly like what the page already says. What each page held is untouched.'],
            changes: ['summaries/a-tiny-note.md', 'entities/charles-babbage.md', 'entities/analytical-engine.md', 'concepts/difference-engine.md']
              .map((p, i) => ({ canonPath: p, status: i ? 'updated' : 'created', bytesBefore: 900, bytesAfter: 1100 + i * 40, bulletsAdded: i ? 1 : 0 })) };
          const body = 'data: ' + JSON.stringify({ type: 'progress', pct: 40, message: 'Writing pages…' }) + '\n\n' + 'data: ' + JSON.stringify(done) + '\n\n';
          return new Response(new Blob([body]).stream(), { status: 200, headers: { 'content-type': 'text/event-stream' } });
        }
        return window.__realFetch(url, opts);
      };
    });
    const h = await page.evaluate(() => {
      const el = document.getElementById('ing-submit-btn');
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2; const y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      return { ok: !!top && (top === el || el.contains(top)), x, y };
    });
    step('Ingest is hit by a real pointer at its centre', h.ok);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    await until('the finished report', () => !!document.querySelector('[data-dm-panel="add"] .ing-result .ing-warnings'), null, 15000);
    await page.evaluate(() => { window.fetch = window.__realFetch; });
    const geo = () => page.evaluate(() => {
      const dz = document.querySelector('[data-dm-panel="add"] .ing-drop-zone').getBoundingClientRect();
      const rs = document.querySelector('[data-dm-panel="add"] .ing-result').getBoundingClientRect();
      const r = (b) => ({ top: Math.round(b.top), left: Math.round(b.left), width: Math.round(b.width), bottom: Math.round(b.bottom) });
      return { dz: r(dz), rs: r(rs) };
    });
    for (const [w, hgt, layout] of [[1440, 1000, 'side'], [1100, 1000, 'stack'], [375, 812, 'stack']]) {
      await page.setViewport(w, hgt, w === 375 ? 2 : 1);
      await delay(500);
      const g = await geo();
      if (layout === 'side') {
        step('★ ' + w + ' px: the report sits BESIDE the drop field with their tops aligned (≤ 4 px)', g.rs.left > g.dz.left + g.dz.width && Math.abs(g.rs.top - g.dz.top) <= 4, JSON.stringify(g));
        step('★ ' + w + ' px: …and the two are the same width (equal columns, ≤ 4 px)', Math.abs(g.rs.width - g.dz.width) <= 4, JSON.stringify(g));
      } else {
        step('★ ' + w + ' px: the report is STACKED under the drop field', g.rs.top >= g.dz.bottom, JSON.stringify(g));
        step('★ ' + w + ' px: …with the same left edge and the same width (≤ 2 px)', Math.abs(g.rs.left - g.dz.left) <= 2 && Math.abs(g.rs.width - g.dz.width) <= 2, JSON.stringify(g));
      }
      step(w + ' px: no sideways scroll with the report open', await noSideways());
      await shot('simple-add-report-' + w);
    }
    await page.setViewport(1360, 1000, 1);
    await delay(400);
  }

  // ── 2. The tab strip by keyboard ──────────────────────────────────────────
  await click('#dmt-tab-add');
  await page.evaluate(() => document.getElementById('dmt-tab-add').focus());
  await key('ArrowRight', 'ArrowRight', 39);
  await delay(400);
  const a1 = await active();
  step('→ moves AND selects (Pages), focus stays on the tab', a1 && a1.tab === 'pages' && JSON.stringify(await shown()) === '["pages"]', JSON.stringify(a1));
  await key('ArrowRight', 'ArrowRight', 39);
  await delay(400);
  step('→ again: Health, focus on its tab', (await active()).tab === 'health' && JSON.stringify(await shown()) === '["health"]');
  await key('ArrowLeft', 'ArrowLeft', 37);
  await delay(400);
  step('← back to Pages', (await active()).tab === 'pages');

  // ── 3. Pages ──────────────────────────────────────────────────────────────
  step('Pages: rows by title, each opening the reader', await page.evaluate(() => {
    const t = [...document.querySelectorAll('[data-dm-panel="pages"] .kit-row-title')].map((x) => x.textContent);
    return t.length === 23 && t[0] === 'Ada Lovelace';
  }));
  step('Pages: the type control says All · People & things · Ideas · Sources', await page.evaluate(() =>
    [...document.querySelectorAll('[data-kit-segmented="dm-type"] [data-kit-seg]')].map((b) => b.textContent).join(' · ') === 'All · People & things · Ideas · Sources'));
  await page.evaluate(() => { const i = document.getElementById('dm-browse-filter'); i.focus(); i.value = 'turing'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await delay(400);
  step('search filters as you type and keeps the caret in the field', await page.evaluate(() => document.activeElement && document.activeElement.id === 'dm-browse-filter'
    && document.querySelectorAll('[data-dm-panel="pages"] .kit-row').length === 2
    && [...document.querySelectorAll('[data-dm-panel="pages"] .kit-row-title')].every((t) => /turing/i.test(t.textContent))));
  await shot('simple-pages-dark');
  await click('[data-dm-panel="pages"] [data-kit-row-open]');
  await until('the reader', () => !!document.querySelector('.reader-title') && /Turing/.test(document.querySelector('.reader-title').textContent), null, 10000);
  await key('Escape', 'Escape', 27);
  await delay(500);
  const afterReader = await active();
  step('closing the reader puts focus back on the row (never body)', afterReader && !afterReader.body && /Turing/.test(afterReader.text), JSON.stringify(afterReader));
  await page.evaluate(() => { const i = document.getElementById('dm-browse-filter'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });

  // ── 4. Health: a free repair ──────────────────────────────────────────────
  await tab('health');
  await until('the health lanes', () => !!document.querySelector('.dm-health .cur-card'), null, 20000);
  await shot('simple-health-dark');
  const free = await page.evaluate(() => { const b = document.querySelector('[data-group-key="missingBacklinks"] .dm-group-fixall-btn') || document.querySelector('.dm-lane[data-row-key="lane:free"] .dm-group-fixall-btn'); return b ? b.textContent.trim() : null; });
  if (step('Health: a free repair is offered (no model)', !!free, free)) {
    await click('[data-group-key="missingBacklinks"] .dm-group-fixall-btn, .dm-lane[data-row-key="lane:free"] .dm-group-fixall-btn');
    await until('the repair outcome', () => !!document.querySelector('.dm-health .dm-outcome, .dm-health .dm-row-done, .dm-health .dm-banner, .dm-confirm-card'), null, 20000);
    const conf = await page.evaluate(() => !!document.querySelector('.dm-confirm-card'));
    if (conf) await click('#dm-confirm-yes');
    await until('the outcome line', () => !!document.querySelector('.dm-health .dm-outcome, .dm-health .dm-row-done'), null, 20000);
    await delay(800);
    step('the outcome is on the row, focus is not on body', await notBody(), JSON.stringify(await active()));
    step('...and the Health tab is still the one shown', JSON.stringify(await shown()) === '["health"]');
  }

  // ── 5. "···" › Rename… / Delete… — today's confirms, Cancel changes nothing ─
  for (const [label, value] of [['Rename', 'rename'], ['Delete', 'delete']]) {
    await click('#dm-more');
    await until('the menu', () => !!document.querySelector('[role="listbox"]'), null, 5000);
    await page.evaluate((v) => { const o = document.querySelector('[role="option"][data-lb-value="' + v + '"]'); o.click(); }, value);
    await until(label + ' card', () => !!document.getElementById('dm-lc-cancel'), null, 8000);
    if (value === 'delete') await until('the delete preview', () => !!document.getElementById('dm-lc-confirm'), null, 8000);
    await shot('simple-' + value + '-confirm-dark');
    await click('#dm-lc-cancel');
    await delay(500);
    step('"···" › ' + label + '…: today\'s card, Cancel closes it, the domain is unchanged, focus not on body',
      await page.evaluate(() => !document.getElementById('dm-lc-cancel') && document.querySelector('.kit-op-title').textContent === 'Early Computing') && await notBody(),
      JSON.stringify(await active()));
  }
  step('the domain folder is still there', readdirSync(ws.domains).includes('early-computing'));
  // v4.4.0 fix round (audit minor 1): a SUCCESSFUL rename — by the button and
  // by Enter — leaves focus on its outcome, never on body.
  for (const [name, how] of [['Early computing', 'button'], ['Early Computing', 'Enter']]) {
    await click('#dm-more');
    await until('the menu', () => !!document.querySelector('[role="listbox"]'), null, 5000);
    await page.evaluate(() => document.querySelector('[role="option"][data-lb-value="rename"]').click());
    await until('the rename card', () => !!document.getElementById('dm-lc-name'), null, 8000);
    await page.evaluate((n) => { const i = document.getElementById('dm-lc-name'); i.focus(); i.value = n; i.dispatchEvent(new Event('input', { bubbles: true })); }, name);
    if (how === 'Enter') await key('Enter', 'Enter', 13); else await click('#dm-lc-submit');
    await until('the renamed title', (n) => document.querySelector('.kit-op-title') && document.querySelector('.kit-op-title').textContent === n && !document.getElementById('dm-lc-name'), name, 15000);
    await delay(600);
    step('a successful Rename (' + how + '): the outcome is shown and focus is not on body', await notBody() && await page.evaluate(() => !!document.querySelector('.dm-banner')), JSON.stringify(await active()));
  }

  // ── 6. a background paint never closes the open menu ──────────────────────
  await click('#dm-more');
  await until('the menu', () => !!document.querySelector('[role="listbox"]'), null, 5000);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.evaluate(async () => { await fetch('/api/domains/stats'); });
  await delay(1600);
  step('the "···" menu is still open after background reads', await page.evaluate(() => !!document.querySelector('[role="listbox"]')));
  await key('Escape', 'Escape', 27);
  await delay(300);

  // ── 6b. v4.11 (harness setup, owner D2, mockup m5): "···" › Connect a chat app… —
  //    Your brain's door, a right-side drawer; Esc hands focus back to "···". ──
  await click('#dm-more');
  await until('the menu', () => !!document.querySelector('[role="listbox"]'), null, 5000);
  step('"···" offers Connect a chat app… (Your brain\'s door)', await page.evaluate(() => !!document.querySelector('[role="option"][data-lb-value="connect-chat"]')));
  await page.evaluate(() => document.querySelector('[role="option"][data-lb-value="connect-chat"]').click());
  await until('the chat app drawer', () => /Connect a chat app/.test((document.querySelector('#reader-root .kit-drawer-title') || {}).textContent || ''), null, 8000);
  step('…it opens at once as a drawer with the question, the search field and Which app? · Connect · Teach it · Try it', await page.evaluate(() => {
    const r = document.getElementById('reader-root'); return !!r.querySelector('input#cc-pick-q[type="search"]') && /Which do you use\?/.test(r.textContent)
      && /Which app\?/.test(r.textContent) && /Try it/.test(r.textContent) && !!r.querySelector('.kit-brain-tile[data-brain="you"]'); }));
  await until('its list', () => !!document.querySelector('#cc-pick-q-list [data-kit-row-open^="pick:"]'), null, 15000);
  step('…the Claude app\'s chat is listed under Chat apps, with where it runs', await page.evaluate(() => {
    const r = document.querySelector('#cc-pick-q-list [data-kit-row="pick:claude-desktop"]'); return !!r && /Runs in Chat/.test(r.textContent); }));
  await shot('simple-connect-chat-1440');
  await key('Escape', 'Escape', 27);
  await until('the drawer to close', () => !document.querySelector('#reader-root .reader-panel'), null, 6000).catch(() => null);
  await delay(300);
  step('…Esc closes it and focus returns to "···"', await page.evaluate(() => (document.activeElement || {}).id === 'dm-more'), JSON.stringify(await active()));

  // ── 7. tab memory across a reload ─────────────────────────────────────────
  await tab('pages');
  await page.evaluate(() => location.reload());
  await until('the page again', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 30000);
  await delay(800);
  step('the selected tab is remembered across a reload', JSON.stringify(await shown()) === '["pages"]', await shown());

  // ── 7b. "Turn on Pro ›" focuses the shown tab IN VIEW (audit minor 1) ──────
  await page.evaluate(() => { const m = document.querySelector('main.main') || document.scrollingElement; m.scrollTop = m.scrollHeight; });
  await delay(300);
  await click('[data-dm-act="pro-on"]');
  await until('Pro on', () => document.documentElement.getAttribute('data-pro') === 'on', null, 8000);
  await delay(600);
  const proFocus = await page.evaluate(() => { const a = document.activeElement; const r = a && a.getBoundingClientRect(); return { tab: a && a.getAttribute('data-kit-tab'), top: r ? Math.round(r.top) : null, bottom: r ? Math.round(r.bottom) : null, h: innerHeight }; });
  step('"Turn on Pro ›": focus on the shown tab, inside the window', !!proFocus.tab && proFocus.top >= 0 && proFocus.bottom <= proFocus.h, JSON.stringify(proFocus));
  await setPro(false);

  // ── 8. light, Simple ──────────────────────────────────────────────────────
  await setTheme('light');
  await tab('add');
  await shot('simple-add-light');
  await tab('pages');
  await shot('simple-pages-light');
  await setTheme('dark');

  // ── 9. Pro ────────────────────────────────────────────────────────────────
  await setPro(true);
  const pTabs = await tabsDrawn();
  step('Pro draws six tabs: Add · Pages · Health · Projects · Shared Brain · Files', JSON.stringify(pTabs) === '["add","pages","health","projects","shared","files"]', pTabs);
  step('Pro: the figure strip under the sentence', await page.evaluate(() => document.querySelectorAll('.dmp-head .cur-ov-card, .dmp-head [class*="cur-ov"]').length > 0));
  await tab('pages');
  await until('the page figures', () => [...document.querySelectorAll('[data-kit-table="dm-pages"] td[data-label="Size"]')].some((td) => /bytes|KB/.test(td.textContent)), null, 20000);
  step('Pro Pages: a sortable table with Links in, Links out, Size and Changed read from disk', await page.evaluate(() => {
    const heads = [...document.querySelectorAll('[data-kit-table="dm-pages"] th')].map((t) => t.textContent.trim());
    const linksIn = [...document.querySelectorAll('[data-kit-table="dm-pages"] td[data-label="Links in"]')].map((t) => t.textContent.trim());
    return ['Page', 'Type', 'Path', 'Links in', 'Links out', 'Size', 'Changed'].every((h) => heads.includes(h)) && linksIn.some((x) => /^\d+$/.test(x) && x !== '0');
  }));
  await click('[data-kit-table="dm-pages"] [data-kit-sort="linksIn"]');
  await delay(400);
  step('sorting by Links in puts the most-linked page first, focus stays on the head', await page.evaluate(() => {
    const v = [...document.querySelectorAll('[data-kit-table="dm-pages"] td[data-label="Links in"]')].map((t) => Number(t.textContent));
    return v.length > 3 && v[0] >= v[v.length - 1] && document.activeElement && document.activeElement.getAttribute('data-kit-sort') === 'linksIn';
  }));
  // v4.4.0 fix round (audit minor 4): the Columns menu stays open for the next
  // pick, on the row just chosen.
  await click('#dm-cols');
  await until('the Columns menu', () => !!document.querySelector('[role="listbox"]'), null, 5000);
  await page.evaluate(() => document.querySelector('[role="option"][data-lb-value="path"]').click());
  await delay(500);
  const colsAfter = await page.evaluate(() => ({ open: !!document.querySelector('[role="listbox"]'), pathShown: !!document.querySelector('[data-kit-table="dm-pages"] [data-kit-sort="path"]'),
    active: (document.querySelector('[role="listbox"] [role="option"].is-active, [role="listbox"] [aria-selected="true"]') || {}).textContent || '' }));
  step('Columns: a pick hides the column and the menu stays open for the next one', colsAfter.open && !colsAfter.pathShown, JSON.stringify(colsAfter));
  await page.evaluate(() => document.querySelector('[role="option"][data-lb-value="path"]').click());
  await delay(500);
  step('…a second pick shows it again', await page.evaluate(() => !!document.querySelector('[data-kit-table="dm-pages"] [data-kit-sort="path"]')));
  await key('Escape', 'Escape', 27);
  await delay(300);
  step('the lens says Wiki · Project files · All', await page.evaluate(() =>
    [...document.querySelectorAll('[data-kit-segmented="dm-lens"] [data-kit-seg]')].map((b) => b.textContent).join(' · ') === 'Wiki · Project files · All'));
  await shot('pro-pages-dark');
  await click('[data-kit-segmented="dm-lens"] [data-kit-seg="context"]');
  await delay(400);
  step('Project files lists the briefs and notes in the same table', await page.evaluate(() => [...document.querySelectorAll('[data-kit-table="dm-pages"] td[data-label="Type"]')].some((t) => /brief|handoff/.test(t.textContent))));
  await click('[data-kit-segmented="dm-lens"] [data-kit-seg="wiki"]');
  await tab('files');
  await until('the files', () => !!document.querySelector('[data-kit-table="dm-files"]'), null, 15000);
  step('Files lists the schema, index, log and the original source', await page.evaluate(() => {
    const t = document.querySelector('[data-kit-table="dm-files"]').textContent;
    return /CLAUDE\.md/.test(t) && /wiki\/index\.md/.test(t) && /wiki\/log\.md/.test(t) && /raw\/on-early-machines\.md/.test(t);
  }));
  await click('[data-kit-table="dm-files"] [data-kit-row-open="raw:on-early-machines.md"]');
  await until('the file in the reader', () => /A short synthetic note/.test((document.querySelector('.reader-body-text') || {}).textContent || ''), null, 10000);
  step('a file opens read-only in the reader', true);
  await key('Escape', 'Escape', 27);
  await delay(400);
  await shot('pro-files-dark');
  await tab('projects');
  await shot('pro-projects-dark');
  step('Projects: one kit row per project, opening in Projects', await page.evaluate(() => document.querySelectorAll('[data-dm-panel="projects"] [data-kit-row-open^="project:"]').length === 2));
  await setTheme('light');
  await tab('pages');
  await shot('pro-pages-light');
  await setTheme('dark');

  // ── 10. the Pro fallback ─────────────────────────────────────────────────
  await tab('files');
  await setPro(false);
  step('a remembered Files tab falls back to Add with Pro off', JSON.stringify(await shown()) === '["add"]', await shown());
  await setPro(true);
  step('...and Files is the tab again with Pro on', JSON.stringify(await shown()) === '["files"]', await shown());
  // M1 (v4.4.0 audit): a cold boot with Files remembered reads the list with
  // no press — the table lands, and no idle hidden panel stays aria-busy.
  const filesLanded = await until('the files table after a cold boot', () => !!document.querySelector('[data-dm-panel="files"]:not([hidden]) [data-kit-table="dm-files"]'), null, 15000).catch(() => false);
  step('a cold boot on a remembered Files tab lists the files (no press)', !!filesLanded,
    await page.evaluate(() => (document.querySelector('[data-dm-panel="files"]') || {}).innerText));
  // …and the live Pro switch, off then on, with Files remembered.
  await page.evaluate(() => document.querySelector('[data-pro-switch]').click());
  await until('Simple', () => document.documentElement.getAttribute('data-pro') === 'off', null, 8000);
  await page.evaluate(() => document.querySelector('[data-pro-switch]').click());
  await until('Pro', () => document.documentElement.getAttribute('data-pro') === 'on', null, 8000);
  const afterSwitch = await until('the files table after the Pro switch', () => !!document.querySelector('[data-dm-panel="files"]:not([hidden]) [data-kit-table="dm-files"]'), null, 15000).catch(() => false);
  step('turning Pro on with Files remembered lists the files (no press)', !!afterSwitch,
    await page.evaluate(() => (document.querySelector('[data-dm-panel="files"]') || {}).innerText));
  await setPro(false);
  step('Simple after a reload: the hidden, unread Files panel is not marked busy',
    await page.evaluate(() => { const p = document.querySelector('[data-dm-panel="files"]'); return !!p && p.hidden && !p.querySelector('[aria-busy="true"]'); }));

  // ── 11. 375 px ────────────────────────────────────────────────────────────
  await page.setViewport(375, 812, 2);
  await delay(600);
  for (const [mode, on] of [['Simple', false], ['Pro', true]]) {
    if (on) await setPro(true);
    for (const t of ['add', 'pages', 'health']) {
      await tab(t);
      step(mode + ' 375 px ' + t + ': no sideways scroll', await noSideways());
    }
    step(mode + ' 375 px: the tab strip scrolls rather than wraps or clips', await page.evaluate(() => {
      const s = document.querySelector('[data-kit-tabs="dmt"]');
      return s && (s.scrollWidth <= s.clientWidth + 1 || getComputedStyle(s).overflowX !== 'visible');
    }));
    await tab('pages');
    await shot((on ? 'pro' : 'simple') + '-pages-375');
    if (on) {
      step('Pro 375 px: the table stacks (cells carry their labels)', await page.evaluate(() => {
        const td = document.querySelector('[data-kit-table="dm-pages"] td');
        return !!td && getComputedStyle(td).display !== 'table-cell';
      }));
    }
  }
  await setPro(false);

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
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-domain: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
