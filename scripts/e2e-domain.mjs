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
 *   · "Your brain" (2026-12-02): Add · Pages · Health in BOTH modes, Pages
 *     first; the state line with its health mark, Goes to (2
 *     projects), Ask ‹domain› secondary; the Pages picture and kind chips;
 *     Domain files (Pro's chip, was the Files tab); the Projects detail panel
 *     from "···" with its back line; no figure strip; the quiet line;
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
 *   · tab memory across a reload; Pro on: the same three tabs, the Pages
 *     table with real links and sizes, Domain files, the Projects panel;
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
import { measurePaidButtons } from './test-helpers/paid-measure.mjs';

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
// v4.12.0 integration (C-12): one original whose name an upload garbled
// (the owner's byte pattern c3a2 c280 c299 = "’" read as Latin-1), so Wiki
// health draws its quiet garbled-names row.
writeFileSync(path.join(ws.domains, 'early-computing', 'raw', 'Block Labs\u00e2\u0080\u0099 notes.md'), '# Block Labs notes\n\nA synthetic note.\n');
// Fix round 1 (audit F1): a SECOND domain with a garbled name, so the Health
// door's preview (one domain) and an all-domains plan differ — the Fix press
// below must send its domain or the server calls the basis stale.
mkdirSync(path.join(ws.domains, 'night-sky', 'raw'), { recursive: true });
writeFileSync(path.join(ws.domains, 'night-sky', 'raw', 'Star\u00e2\u0080\u0099s chart.md'), '# A star chart\n');
// F4 B (2026-12-08): one summary whose own text states when its source was
// published, so Wiki health draws the quiet "Add publication dates" row.
{
  const sumPath = path.join(ws.domains, 'early-computing', 'wiki', 'summaries', 'on-computable-numbers.md');
  const t = readFileSync(sumPath, 'utf8');
  if (!t.includes('## Key Points\n')) throw new Error('fixture: the demo summary changed shape');
  writeFileSync(sumPath, t.replace('## Key Points\n', '## Key Points\n- Published: 12 November 1936, in the Proceedings of the London Mathematical Society.\n'));
}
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
  await until('the health mark', () => /choices? waits?|free repairs?|Healthy|Health not checked yet/.test(document.querySelector('.kit-op-status').textContent), null, 30000);
  await delay(600);

  // ── 1. Simple ─────────────────────────────────────────────────────────────
  step('opens in Simple (Pro off)', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off'));
  const sTabs = await tabsDrawn();
  step('Simple draws Add · Pages · Health (B-1; Projects and Shared Brain are not tabs)', JSON.stringify(sTabs) === '["add","pages","health"]', sTabs);
  step('an install with no remembered tab lands on Pages (the domain has pages)', JSON.stringify(await shown()) === '["pages"]', await shown());
  const status = await page.evaluate(() => document.querySelector('.kit-op-status').textContent);
  step('ONE state line from real state, with its health mark', /^23 pages from 4 sources · last added .+(choices? waits?|free repairs?|Healthy|Health not checked yet)/.test(status), status);
  step('Goes to: 2 projects › (the demo domain has two; v4.11.1)', await page.evaluate(() => /2 projects\s*›/.test((document.querySelector('.dmp-goes') || {}).textContent || '')));
  step('Ask ‹domain› is a secondary header button; the header holds no primary', await page.evaluate(() => {
    const a = document.getElementById('dm-ask-btn');
    return !!a && a.getAttribute('data-kit-btn') === 'secondary' && /^Ask /.test(a.textContent.trim()) && !document.querySelector('.dmp-head .btn-primary');
  }));
  step('the Pages picture: What it holds and Sources added', await page.evaluate(() => !!document.querySelector('[data-dm-panel="pages"] [data-viz="stack"]') && !!document.querySelector('[data-dm-panel="pages"] [data-viz="bars"]')));
  await tab('add');
  step('no numbered section, no overview tiles, no PRO label', await page.evaluate(() => !document.querySelector('.cur-section-num, .dm-section-num, .cur-ov, [data-pro-mark], [data-detail="pro"]')
    && !/[①②③④⑤]/.test(document.querySelector('#view-root').textContent)));
  step('one quiet "More in Pro" line', await page.evaluate(() => document.querySelectorAll('.dmp-quiet:not([hidden])').length === 1));
  // The Add tab (2026-12-02, "Your brain" B-9 / Y-S6): one card — the drop
  // field, the staged files each with its own price, ONE priced button — and
  // Added recently under it. (If Add is not the tab on screen, open it.)
  await page.evaluate(() => { const t = document.getElementById('dmt-tab-add'); if (t) t.click(); });
  await until('the typical model line', () => !!document.getElementById('ing-typical-runline'), null, 15000);
  step('Add: the model and a typical article\'s price are said before a file is chosen',
    await page.evaluate(() => /AI model:/.test(document.getElementById('ing-typical-runline').textContent) && /typical article/.test(document.getElementById('ing-typical-runline').textContent)),
    await page.evaluate(() => document.getElementById('ing-typical-runline').textContent));
  step('Add: the domain picker is not drawn on the domain\'s own page', await page.evaluate(() => !document.getElementById('ing-domain')));
  step('Add: with nothing staged there is NO primary in the Add panel',
    await page.evaluate(() => document.querySelectorAll('[data-dm-panel="add"] [data-kit-btn="primary"]').length === 0));
  await shot('simple-add-dark');
  {
    const { root } = await page.send('DOM.getDocument', { depth: -1, pierce: true });
    const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#ing-file-input' });
    await page.send('DOM.setFileInputFiles', { nodeId, files: [tiny] });
    await until('the staged file\'s own price', () => { const b = document.getElementById('ing-add-btn'); return !!b && !b.disabled && !!b.getAttribute('data-kit-cost'); }, null, 15000);
    // v4.11.2 (audit A5 · O11 D1): the kit's AI-paid construction (the one Health's
    // paid primary now uses too) — label and price ≥ 4.5:1 in dark AND light, every
    // text box inside the border, left padding = right padding, never clipped, at
    // 1360 and at 375.
    for (const [w, h, theme] of [[1360, 1000, 'dark'], [1360, 1000, 'light'], [375, 812, 'dark'], [375, 812, 'light']]) {
      await page.setViewport(w, h, 1); await setTheme(theme); await delay(250);
      const paid = await page.evaluate(measurePaidButtons);
      step(`A5/D1 (${w} ${theme}): every AI-paid button reads ≥ 4.5:1, its text inside its border, padding even (±1 px), nothing clipped`,
        paid.length > 0 && paid.every((b) => b.contrast >= 4.5 && b.inside && !b.clipped && Math.abs(b.padL - b.padR) <= 1), JSON.stringify(paid));
    }
    await page.setViewport(1360, 1000, 1); await setTheme('dark'); await delay(150);
    step('a staged file: its row with its size and its own price, and ONE priced button (not pressed yet)',
      await page.evaluate(() => {
        const rows = document.querySelectorAll('[data-dm-panel="add"] [data-kit-row^="staged:"]');
        const btn = document.getElementById('ing-add-btn');
        return rows.length === 1 && /\$/.test(rows[0].textContent) && /\d (bytes|KB|MB)/.test(rows[0].textContent)
          && document.querySelectorAll('[data-dm-panel="add"] [data-kit-btn="primary"]').length === 1 && /Add 1 to the wiki/.test(btn.textContent);
      }),
      await page.evaluate(() => (document.querySelector('[data-kit-row^="staged:"]') || {}).textContent));
    await shot('simple-add-file-dark');
  }

  // ── 1b. ★ The press: progress in the row, the outcome announced, the run first
  // in Added recently, and its report one press away in the drawer ──────────────
  // The ingest stream is answered IN THE PAGE (a canned SSE `done` frame for POST
  // /api/ingest only): no model call, no write. Add is pressed with a real pointer.
  // (Replaces v4.9.1's "report beside the drop field" geometry: the report no
  // longer sits beside the field — it opens in the drawer.)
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
      const el = document.getElementById('ing-add-btn');
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2; const y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      return { ok: !!top && (top === el || el.contains(top)), x, y };
    });
    step('Add is hit by a real pointer at its centre', h.ok);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    await until('the outcome', () => !!document.querySelector('[data-dm-panel="add"] .ing-add-outcome'), null, 15000);
    await page.evaluate(() => { window.fetch = window.__realFetch; });
    step('★ the outcome is announced in words (role=status): what was added, and its note',
      await page.evaluate(() => { const o = document.querySelector('[data-dm-panel="add"] .ing-add-outcome'); return o.getAttribute('role') === 'status' && /A tiny note/.test(o.textContent) && /1 new page · 3 updated · 1 note/.test(o.textContent); }),
      await page.evaluate(() => document.querySelector('[data-dm-panel="add"] .ing-add-outcome').textContent));
    step('★ the run is FIRST in Added recently, with its note ON the row',
      await page.evaluate(() => { const r = document.querySelector('[data-dm-panel="add"] [data-kit-row="recent:0"]'); return !!r && /A tiny note/.test(r.textContent) && /1 note/.test(r.textContent); }));
    await delay(400);
    step('★ the staged list is empty again and focus is not on body', await page.evaluate(() => !document.querySelector('[data-kit-row^="staged:"]') && document.activeElement !== document.body),
      JSON.stringify({ staged: await page.evaluate(() => document.querySelectorAll('[data-kit-row^="staged:"]').length), active: await active() }));
    const o = await page.evaluate(() => { const el = document.getElementById('ing-recent-open-0'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; });
    await page.click(o.x, o.y);
    await until('the report drawer', () => !!document.querySelector('[data-kit-drawer]'), null, 8000);
    step('★ the row opens the REPORT in the drawer: kicker, new / updated, notes, cost',
      await page.evaluate(() => { const d = document.querySelector('[data-kit-drawer]').textContent; return /Your brain · Add/.test(d) && /New pages · 1/.test(d) && /Updated · 3/.test(d) && /Notes · 1/.test(d) && /What it cost/.test(d); }));
    await key('Escape', 'Escape', 27);
    await delay(300);
    step('Esc closes it and focus returns to the row', await page.evaluate(() => (document.activeElement || {}).id === 'ing-recent-open-0'));
    for (const [w, hgt] of [[1440, 1000], [1100, 1000], [375, 812]]) {
      await page.setViewport(w, hgt, w === 375 ? 2 : 1);
      await delay(500);
      const g = await page.evaluate(() => {
        const card = document.querySelector('[data-dm-panel="add"] .ing-add-card').getBoundingClientRect();
        const list = document.querySelector('[data-dm-panel="add"] .ing-add-recent').getBoundingClientRect();
        return { cardLeft: Math.round(card.left), cardWidth: Math.round(card.width), listLeft: Math.round(list.left), listWidth: Math.round(list.width), listTop: Math.round(list.top), cardBottom: Math.round(card.bottom) };
      });
      step('★ ' + w + ' px: one column — Added recently UNDER the card, same left edge and width (≤ 2 px)',
        g.listTop >= g.cardBottom && Math.abs(g.listLeft - g.cardLeft) <= 2 && Math.abs(g.listWidth - g.cardWidth) <= 2, JSON.stringify(g));
      step(w + ' px: no sideways scroll on the Add tab', await noSideways());
      await shot('simple-add-recent-' + w);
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
  step('Pages: one row per page, each with its kind tag, each opening the reader', await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-dm-panel="pages"] .kit-row[data-kit-row^="page:"]')];
    return rows.length === 23 && rows.every((r) => !!r.querySelector('.kit-tag'));
  }));
  step('Pages: the chips say All · Entities · Concepts · Summaries, with counts', await page.evaluate(() =>
    [...document.querySelectorAll('[data-dm-panel="pages"] [data-kit-filter]')].map((b) => b.getAttribute('data-kit-filter')).join() === 'all,entities,concepts,summaries'));
  step('a Source row shows its original file (B-2)', await page.evaluate(() =>
    [...document.querySelectorAll('[data-dm-panel="pages"] .kit-row[data-kit-row^="page:summaries/"]')].some((r) => !!r.querySelector('.kit-tag-mono'))));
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

  // ── 4. Health: a free repair (Your brain › Health, B-4…B-8: the ring card,
  //    one list, "Repair N pages · free" — nothing that deletes, no question) ──
  await tab('health');
  await until('the health ring', () => !!document.querySelector('.dm-health .yh-ring-card'), null, 20000);
  await shot('simple-health-dark');
  // ★ v4.11.1 (owner bug: "3,521/3,537" crossed the ring's stroke): the ring's
  // centre — a short percent over "healthy" — sits INSIDE the inner circle, in
  // the ring's own units (getBBox), at 1440 and 375, in Simple and in Pro.
  const ringCentreFits = () => page.evaluate(() => {
    const svg = document.querySelector('.dm-health .yh-ring-card [data-viz="ring"] svg');
    if (!svg) return { ok: false, why: 'no ring' };
    const track = svg.querySelector('circle.kit-ring-track');
    const r = Number(track.getAttribute('r')); const sw = Number(track.getAttribute('stroke-width'));
    const cx = Number(track.getAttribute('cx')); const cy = Number(track.getAttribute('cy'));
    const inner = r - sw / 2;
    const out = [];
    for (const t of svg.querySelectorAll('text')) {
      const b = t.getBBox();
      const corners = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]];
      const far = Math.max(...corners.map(([x, y]) => Math.hypot(x - cx, y - cy)));
      out.push({ text: t.textContent, w: Math.round(b.width * 10) / 10, far: Math.round(far * 10) / 10, inner });
    }
    const fig = (svg.querySelector('.kit-ring-c-fig') || {}).textContent || '';
    return { ok: out.length > 0 && out.every((x) => x.far <= x.inner + 0.5) && /^(100|[1-9]?\d|<1)%$/.test(fig), fig, out };
  });
  for (const pro of [false, true]) {
    if (pro) { await setPro(true); await tab('health'); await until('the health ring (Pro)', () => !!document.querySelector('.dm-health .yh-ring-card'), null, 20000); }
    for (const [w, hgt] of [[1440, 1000], [375, 812]]) {
      await page.setViewport(w, hgt, w === 375 ? 2 : 1);
      await delay(500);
      const g = await ringCentreFits();
      step('★ ' + (pro ? 'Pro' : 'Simple') + ' ' + w + ' px: the ring\'s centre (' + (g.fig || '?') + ' healthy) sits inside the inner circle — never across the stroke', g.ok, JSON.stringify(g));
    }
    await page.setViewport(1360, 1000, 1);
    await delay(400);
    if (pro) { await setPro(false); await tab('health'); await until('the health ring', () => !!document.querySelector('.dm-health .yh-ring-card'), null, 20000); }
  }
  const free = await page.evaluate(() => { const b = document.getElementById('dm-repair-all-btn'); return b ? b.textContent.replace(/\s+/g, ' ').trim() : null; });
  if (step('Health: a free repair is offered (no model), its button says what it repairs', !!free && /Repair \d+ pages?/.test(free) && /free/i.test(free), free)) {
    await click('#dm-repair-all-btn');
    await until('the repair outcome', () => /Repaired \d+/.test((document.querySelector('.dm-health') || {}).innerText || '') || !!document.querySelector('.dm-confirm-card'), null, 20000);
    step('…it asks no question (a free repair deletes nothing)', await page.evaluate(() => !document.querySelector('.dm-confirm-card')));
    await delay(800);
    step('the outcome is on the list, focus is not on body', await notBody(), JSON.stringify(await active()));
    step('...and the Health tab is still the one shown', JSON.stringify(await shown()) === '["health"]');
  }

  // ── 4b. v4.12.0 (C-12): the quiet garbled-names row opens the SAME previewed
  //    fix as Backup's drawer; the preview names the new name; Esc returns
  //    focus to the row. Nothing is renamed here (no Fix press). ──
  {
    // A real pointer press at the control's centre after a hit test (v4.5.0 rule).
    const pressReal = async (sel) => {
      const h = await page.evaluate((s2) => {
        const el = document.querySelector(s2); if (!el) return { ok: false };
        el.scrollIntoView({ block: 'center' });
        const r = el.getBoundingClientRect(); const x = r.x + r.width / 2; const y = r.y + r.height / 2;
        const top = document.elementFromPoint(x, y);
        return { ok: !!top && (top === el || el.contains(top)), x, y };
      }, sel);
      if (!h.ok) return false;
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
      await page.click(h.x, h.y);
      return true;
    };
    await until('the garbled-names row', () => !!document.getElementById('yh-open-garbled'), null, 20000).catch(() => null);
    const rowText = await page.evaluate(() => { const b = document.getElementById('yh-open-garbled'); return b ? b.textContent.replace(/\s+/g, ' ').trim() : null; });
    if (step('Health: ONE quiet row "1 original file name is garbled · Repair… · free"', !!rowText && /1 original file name is garbled/.test(rowText) && /Repair… · free/.test(rowText), rowText)) {
      step('…the row is hit by a real pointer at its centre', await pressReal('#yh-open-garbled'));
      await until('the garbled-names drawer', () => /Garbled file names/.test((document.querySelector('#reader-root') || {}).textContent || ''), null, 10000).catch(() => null);
      const dr = await page.evaluate(() => ((document.querySelector('#reader-root') || {}).textContent || '').replace(/\s+/g, ' '));
      step('…it opens the garbled-names drawer (views/sync/garbled.js)', /Garbled file names/.test(dr) && !!(await page.evaluate(() => document.getElementById('syn-gb-open'))), dr.slice(0, 200));
      await pressReal('#syn-gb-open');
      await until('the preview', () => !!document.getElementById('syn-gb-fix'), null, 10000).catch(() => null);
      const pv = await page.evaluate(() => ((document.querySelector('#reader-root') || {}).textContent || '').replace(/\s+/g, ' '));
      step('…the preview (this domain) names the new name "Block Labs’ notes.md" and offers Fix 1 garbled file name', /Block Labs’ notes\.md/.test(pv) && /Fix 1 garbled file name/.test(pv), pv.slice(0, 300));
      await key('Escape', 'Escape', 27);
      await delay(500);
      step('…Esc closes it and returns focus to the row', (await page.evaluate(() => (document.activeElement || {}).id)) === 'yh-open-garbled', JSON.stringify(await active()));
      // Fix round 1 (audit F1): PRESS Fix in the Health door. It renames this
      // domain's file only; another domain's garbled name stays.
      await pressReal('#yh-open-garbled');
      await until('the garbled-names drawer again', () => !!document.getElementById('syn-gb-open'), null, 10000).catch(() => null);
      await pressReal('#syn-gb-open');
      await until('the preview again', () => !!document.getElementById('syn-gb-fix'), null, 10000).catch(() => null);
      step('…Fix is hit by a real pointer at its centre', await pressReal('#syn-gb-fix'));
      await until('the outcome', () => /Fixed 1 file name|could not|Something changed/.test((document.querySelector('#reader-root') || {}).textContent || ''), null, 15000).catch(() => null);
      const outTxt = await page.evaluate(() => ((document.querySelector('#reader-root') || {}).textContent || '').replace(/\s+/g, ' '));
      step('…the outcome says "Fixed 1 file name." with where to undo it (never "Something changed since the preview")',
        /Fixed 1 file name\./.test(outTxt) && /Wiki health › Recent changes/.test(outTxt) && !/Something changed since the preview/.test(outTxt), outTxt.slice(0, 300));
      const rawEarly = readdirSync(path.join(ws.domains, 'early-computing', 'raw'));
      const rawNight = readdirSync(path.join(ws.domains, 'night-sky', 'raw'));
      step('…on disk: this domain’s file renamed, the other domain’s left as it was',
        rawEarly.includes('Block Labs\u2019 notes.md') && !rawEarly.includes('Block Labs\u00e2\u0080\u0099 notes.md') && rawNight.includes('Star\u00e2\u0080\u0099s chart.md'), JSON.stringify({ rawEarly, rawNight }));
      await key('Escape', 'Escape', 27);
      await delay(300);
      await until('the quiet row goes', () => !document.getElementById('yh-open-garbled'), null, 15000).catch(() => null);
      step('…after the fix the quiet row is gone (the Health list re-read)', !(await page.evaluate(() => !!document.getElementById('yh-open-garbled'))));
    }
  }

  // ── 4c. F4 B (2026-12-08): the quiet "Add publication dates" row — real
  //    pointer presses: open the drawer (the preview), Add, the outcome on the
  //    drawer and on the row, the one line on disk, then Undo through Recent
  //    changes puts the summary back byte for byte. ──
  {
    const pressReal = async (sel) => {
      const h = await page.evaluate((s2) => {
        const el = document.querySelector(s2); if (!el) return { ok: false };
        el.scrollIntoView({ block: 'center' });
        const r = el.getBoundingClientRect(); const x = r.x + r.width / 2; const y = r.y + r.height / 2;
        const top = document.elementFromPoint(x, y);
        return { ok: !!top && (top === el || el.contains(top)), x, y };
      }, sel);
      if (!h.ok) return false;
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
      await page.click(h.x, h.y);
      return true;
    };
    const drawerText = () => page.evaluate(() => ((document.querySelector('#reader-root') || {}).textContent || '').replace(/\s+/g, ' '));
    const sumPath = path.join(ws.domains, 'early-computing', 'wiki', 'summaries', 'on-computable-numbers.md');
    const before = readFileSync(sumPath, 'utf8');
    await until('the publication-dates row', () => !!document.querySelector('#yh-open-published[data-yh-published]'), null, 20000).catch(() => null);
    const rowText = await page.evaluate(() => { const b = document.getElementById('yh-open-published'); return b ? b.textContent.replace(/\s+/g, ' ').trim() : null; });
    if (step('Health: ONE quiet row "1 summary states when it was published · Add… · free"', !!rowText && /1 summary states when it was published/.test(rowText) && /Add… · free/.test(rowText)
      && (await page.evaluate(() => document.querySelectorAll('[data-row-key="quiet:published"]').length)) === 1, rowText)) {
      step('…the row is hit by a real pointer at its centre', await pressReal('#yh-open-published'));
      await until('the preview', () => !!document.getElementById('yh-pd-fix'), null, 10000).catch(() => null);
      const pv = await drawerText();
      step('…the drawer shows the preview: the page, the date and the exact line, and ONE primary "Add 1 date"',
        /Add publication dates/.test(pv) && /summaries\/on-computable-numbers\.md/.test(pv) && /1936-11-12 · “Published: 12 November 1936, in the Proceedings/.test(pv) && /Add 1 date/.test(pv)
        && (await page.evaluate(() => document.querySelectorAll('#reader-root .btn-primary, #reader-root [data-kind="primary"]').length)) === 1, pv.slice(0, 400));
      step('…nothing is written by opening it', readFileSync(sumPath, 'utf8') === before);
      step('…Add is hit by a real pointer at its centre', await pressReal('#yh-pd-fix'));
      await until('the outcome', () => /Added 1 publication date|could not|Something changed/.test((document.querySelector('#reader-root') || {}).textContent || ''), null, 15000).catch(() => null);
      const out = await drawerText();
      step('…the outcome says "Added 1 publication date." and where to undo it', /Added 1 publication date\./.test(out) && /Wiki health › Recent changes/.test(out), out.slice(0, 300));
      const after = readFileSync(sumPath, 'utf8');
      step('…on disk: ONE line, published: 1936-11-12, and nothing else changed',
        /\npublished: 1936-11-12\n/.test(after) && after.replace('published: 1936-11-12\n', '') === before, after.slice(0, 260));
      await key('Escape', 'Escape', 27);
      await until('the outcome row', () => /Added 1 publication date/.test((document.getElementById('yh-open-published') || {}).textContent || ''), null, 15000).catch(() => null);
      const oRow = await page.evaluate(() => { const b = document.getElementById('yh-open-published'); return b ? { t: b.textContent.replace(/\s+/g, ' ').trim(), never: !!b.closest('[data-never-pro]') } : null; });
      step('…the row keeps the outcome ("Added 1 publication date · undo in Recent changes"), never Pro-only', !!oRow && /Added 1 publication date/.test(oRow.t) && /undo in Recent changes/.test(oRow.t) && oRow.never, JSON.stringify(oRow));
      step('…Esc returned focus to the row', (await page.evaluate(() => (document.activeElement || {}).id)) === 'yh-open-published', JSON.stringify(await active()));
      // Undo: the outcome row opens Recent changes; Undo asks, then puts the page back.
      step('…the outcome row is hit by a real pointer and opens Recent changes', await pressReal('#yh-open-published'));
      await until('the change with Undo', () => !!document.querySelector('#reader-root .dm-change-undo-btn') && /Added 1 publication date/.test((document.querySelector('#reader-root') || {}).textContent || ''), null, 15000).catch(() => null);
      step('…Recent changes lists "Added 1 publication date" with Undo', /Added 1 publication date/.test(await drawerText()) && (await page.evaluate(() => !!document.querySelector('#reader-root .dm-change-undo-btn'))), (await drawerText()).slice(0, 300));
      step('…Undo is hit by a real pointer', await pressReal('#reader-root .dm-change-undo-btn'));
      await until('the undo question', () => !!document.querySelector('#reader-root #dm-confirm-yes'), null, 10000).catch(() => null);
      await delay(500);
      step('…Yes ("Undo" on the question) is hit by a real pointer', await pressReal('#reader-root #dm-confirm-yes'));
      await until('undone', () => /Undone/.test(((document.querySelector('#reader-root') || {}).textContent || '') + ((document.querySelector('.dm-health') || {}).textContent || '')), null, 15000).catch(() => null);
      step('…after Undo the summary is byte-identical to before', readFileSync(sumPath, 'utf8') === before,
        (await drawerText()).slice(0, 500) + ' | ' + ((await page.evaluate(() => ((document.querySelector('.dm-health') || {}).textContent || '').replace(/\s+/g, ' '))).match(/.{0,200}(Undone|Nothing was undone|undo).{0,200}/i) || [''])[0]);
      await key('Escape', 'Escape', 27);
      await until('the count row again', () => !!document.querySelector('#yh-open-published[data-yh-published="1"]'), null, 15000).catch(() => null);
      step('…and the row offers the date again (the count is back)', await page.evaluate(() => !!document.querySelector('#yh-open-published[data-yh-published="1"]')));
    }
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

  // ── 6b. B-10 (integration, 2026-12-02): Connect a chat app is the foot of
  //    Your brain's sidebar — one entry point; "···" no longer carries it. ──
  await click('#dm-more');
  await until('the menu', () => !!document.querySelector('[role="listbox"]'), null, 5000);
  step('"···" no longer offers Connect a chat app (one entry point: the sidebar foot, B-10)', await page.evaluate(() => !document.querySelector('[role="option"][data-lb-value="connect-chat"]')));
  await key('Escape', 'Escape', 27);
  await delay(300);
  await click('#dm-chat-app-door');
  await until('the chat app drawer', () => /Connect a chat app/.test((document.querySelector('#reader-root .kit-drawer-title') || {}).textContent || ''), null, 8000);
  step('…the sidebar foot opens it at once as a drawer with the question, the search field and Which app? · Connect · Add the skill · Try it (v4.11.1 B)', await page.evaluate(() => {
    const r = document.getElementById('reader-root'); return !!r.querySelector('input#cc-pick-q[type="search"]') && /Which do you use\?/.test(r.textContent)
      && /Which app\?/.test(r.textContent) && /Add the skill/.test(r.textContent) && !/Teach it/.test(r.textContent) && /Try it/.test(r.textContent) && !!r.querySelector('.kit-brain-tile[data-brain="you"]')
      && /Your brain · chat app/.test((r.querySelector('.kit-drawer-kicker') || {}).textContent || ''); }));
  await until('its list', () => !!document.querySelector('#cc-pick-q-list [data-kit-row-open^="pick:"]'), null, 15000);
  step('…the Claude app\'s chat is listed under Chat apps, with where it runs', await page.evaluate(() => {
    const r = document.querySelector('#cc-pick-q-list [data-kit-row="pick:claude-desktop"]'); return !!r && /Runs in the Claude app’s chat/.test(r.textContent); }));
  // Fix round A (gate #18): a drawer's bar shows no slug and no book icon —
  // the drawer's own head names it; the ✕ stays.
  step('…the bar above the drawer shows no internal slug, only its ✕', await page.evaluate(() => {
    const h = document.querySelector('#reader-root .reader-header');
    const path = h && h.querySelector('.reader-path');
    const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
    return !!h && (!path || (path.textContent === '' && !vis(path))) && vis(h.querySelector('.reader-close')) && !vis(h.querySelector(':scope > svg'));
  }));
  // v4.11.2 (screen compare E1): no band that holds only the ✕ — the kicker
  // is the drawer's first line and the ✕ sits on its row, clear of its text.
  step('…E1: the kicker is the first line (≤ 32 px below the panel top), the ✕ is centred on its row (≤ 6 px) and clear of its text', await page.evaluate(() => {
    const p = document.querySelector('#reader-root .reader-panel'); const k = document.querySelector('#reader-root .kit-drawer-kicker');
    const x = document.querySelector('#reader-root .reader-close');
    if (!p || !k || !x) return false;
    const pb = p.getBoundingClientRect(); const kb = k.getBoundingClientRect(); const xb = x.getBoundingClientRect();
    const span = k.lastElementChild ? k.lastElementChild.getBoundingClientRect() : kb;
    return kb.top - pb.top <= 32 && Math.abs((kb.top + kb.bottom) / 2 - (xb.top + xb.bottom) / 2) <= 6 && span.right <= xb.left;
  }));
  await shot('simple-connect-chat-1440');
  await key('Escape', 'Escape', 27);
  await until('the drawer to close', () => !document.querySelector('#reader-root .reader-panel'), null, 6000).catch(() => null);
  await delay(300);
  step('…Esc closes it and focus returns to the sidebar foot\'s row', await page.evaluate(() => (document.activeElement || {}).id === 'dm-chat-app-door'), JSON.stringify(await active()));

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
  step('Pro draws the same three tabs: Add · Pages · Health', JSON.stringify(pTabs) === '["add","pages","health"]', pTabs);
  step('Pro: no figure strip above the tabs (P7-5)', await page.evaluate(() => !document.querySelector('.dmp-head [class*="cur-ov"]')));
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
  step('the lens says Wiki · Foundations · All', await page.evaluate(() =>
    [...document.querySelectorAll('[data-kit-segmented="dm-lens"] [data-kit-seg]')].map((b) => b.textContent).join(' · ') === 'Wiki · Foundations · All'));
  await shot('pro-pages-dark');
  await click('[data-kit-segmented="dm-lens"] [data-kit-seg="context"]');
  await delay(400);
  step('Foundations lists the briefs and notes in the same table', await page.evaluate(() => [...document.querySelectorAll('[data-kit-table="dm-pages"] td[data-label="Type"]')].some((t) => /brief|handoff/.test(t.textContent))));
  await click('[data-kit-segmented="dm-lens"] [data-kit-seg="wiki"]');
  await click('[data-dm-panel="pages"] [data-kit-filter="files"]');
  await until('the files', () => !!document.querySelector('[data-kit-table="dm-files"]'), null, 15000);
  step('Pages › Domain files lists the schema, index, log and the original source', await page.evaluate(() => {
    const t = document.querySelector('[data-kit-table="dm-files"]').textContent;
    return /CLAUDE\.md/.test(t) && /wiki\/index\.md/.test(t) && /wiki\/log\.md/.test(t) && /raw\/on-early-machines\.md/.test(t);
  }));
  await click('[data-kit-table="dm-files"] [data-kit-row-open="raw:on-early-machines.md"]');
  await until('the file in the reader', () => /A short synthetic note/.test((document.querySelector('.reader-body-text') || {}).textContent || ''), null, 10000);
  step('a file opens read-only in the reader', true);
  await key('Escape', 'Escape', 27);
  await delay(400);
  await shot('pro-files-dark');
  await click('[data-dm-panel="pages"] [data-kit-filter="all"]');
  await click('#dm-more');
  await until('the menu', () => !!document.querySelector('[role="option"][data-lb-value="projects"]'), null, 5000);
  await page.evaluate(() => document.querySelector('[role="option"][data-lb-value="projects"]').click());
  await until('the Projects panel', () => { const p = document.querySelector('[data-dm-detail="projects"]'); return p && !p.hidden; }, null, 8000);
  await shot('pro-projects-dark');
  step('"···" › Projects…: the panel, one kit row per project, opening in Projects', await page.evaluate(() => document.querySelectorAll('[data-dm-panel="projects"] [data-kit-row-open^="project:"]').length === 2
    && [...document.querySelectorAll('[data-dm-panel]')].filter((p) => !p.hidden && /^(add|pages|health)$/.test(p.getAttribute('data-dm-panel'))).length === 0));
  step('…with focus on its "‹ Back to" line', await page.evaluate(() => (document.activeElement || {}).getAttribute && document.activeElement.getAttribute('data-dm-act') === 'detail-back'));
  await click('[data-dm-backline="projects"] [data-dm-act="detail-back"]');
  await delay(300);
  step('the back line returns to the tab, focus on it', JSON.stringify(await shown()) === '["pages"]' && (await active()).tab === 'pages');
  await setTheme('light');
  await tab('pages');
  await shot('pro-pages-light');
  await setTheme('dark');

  // ── 10. Domain files is Pro's (B-2) ─────────────────────────────────────
  // (Retired by name, "Your brain": "a remembered Files tab falls back to Add
  // with Pro off", "...and Files is the tab again with Pro on", "a cold boot on
  // a remembered Files tab lists the files", "turning Pro on with Files
  // remembered lists the files" and "the hidden, unread Files panel is not
  // marked busy" — there is no Files tab; the chip's loading is pinned
  // offline, scripts/test-domain-behaviour.js §C.)
  await tab('pages');
  await click('[data-dm-panel="pages"] [data-kit-filter="files"]');
  await until('the files', () => !!document.querySelector('[data-kit-table="dm-files"]'), null, 15000);
  await page.evaluate(() => document.querySelector('[data-pro-switch]').click());
  await until('Simple', () => document.documentElement.getAttribute('data-pro') === 'off', null, 8000);
  await delay(500);
  step('with Pro off there is no Domain files chip and the list is All', await page.evaluate(() => !document.querySelector('[data-kit-filter="files"]')
    && !!document.querySelector('[data-kit-filter="all"][aria-pressed="true"]') && !document.querySelector('[data-kit-table="dm-files"]')));
  await setPro(false);

  // ── 10a. The rail's footer is named for what it shows (fix round A, gate:
  //    "52" on Backup read as errors; the theme icon had no label). ─────────
  // v4.12.1 (owner F1) SUPERSEDES OQ-3 — RETIRED BY NAME 'the Backup rail
  // item: no badge without a need (OQ-3); "N files not backed up yet" is its
  // name and tooltip, for a pointer and a screen reader'. This world has
  // changes waiting and no need: a GREY count (never ◆), the same N in its
  // name and visible tooltip, in CHANGES (fix round 1, F6).
  step('the Backup rail item: a GREY count while changes wait and nothing is wrong (F1); "N changes not backed up yet" is its name and tooltip, for a pointer and a screen reader', await page.evaluate(() => {
    const b = document.querySelector('#rail .rail-btn[data-view="sync"]');
    const g = b && b.querySelector('.rail-badge');
    const n = (b && (b.getAttribute('aria-label') || '').match(/(\d+) changes? not backed up yet/)) || null;
    const noBadge = !!g && g.getAttribute('data-state') === 'waiting' && !!n && g.textContent.trim() === n[1];
    // Gate final #9: for a pointer it is a VISIBLE tooltip (data-tip, drawn on
    // hover and focus), the native title dropped so the two never show at once.
    return noBadge && /\d+ changes? not backed up yet/.test(b.getAttribute('aria-label') || '') && /\d+ changes? not backed up yet/.test(b.getAttribute('data-tip') || '')
      && !b.hasAttribute('title') && getComputedStyle(b, '::after').display === 'none';
  }), await page.evaluate(() => { const b = document.querySelector('#rail .rail-btn[data-view="sync"]'); return b && b.getAttribute('aria-label'); }));
  {
    // The theme is a sun | moon pill (a radiogroup): two halves, named Light and Dark,
    // exactly one checked and it is the page's theme; a REAL press on the other half flips it.
    const themeState = () => page.evaluate(() => {
      const g = document.getElementById('rail-theme');
      const halves = [...document.querySelectorAll('#rail-theme [role="radio"]')].map((b) => ({ name: b.getAttribute('aria-label'), set: b.getAttribute('data-theme-set'), checked: b.getAttribute('aria-checked') }));
      return { group: g && g.getAttribute('role') === 'radiogroup' && g.getAttribute('aria-label'), halves, theme: document.documentElement.getAttribute('data-theme') };
    });
    const t0 = await themeState();
    const names = t0.halves.map((h) => h.name).sort().join('|');
    const checked = t0.halves.filter((h) => h.checked === 'true');
    step('the theme pill says what it does: a "Theme" group of two radios named Light and Dark, one checked = the page theme',
      t0.group === 'Theme' && names === 'Dark|Light' && checked.length === 1 && checked[0].set === t0.theme, JSON.stringify(t0));
    const other = t0.halves.find((h) => h.checked !== 'true').set;
    const hit = await page.evaluate((w) => {
      const el = document.querySelector('#rail [data-theme-set="' + w + '"]'); if (!el) return { ok: false };
      const r = el.getBoundingClientRect(); const x = r.x + r.width / 2; const y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      return { ok: !!top && (top === el || el.contains(top)), x, y };
    }, other);
    if (hit.ok) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hit.x, y: hit.y }); await page.click(hit.x, hit.y); await delay(300); }
    const t1 = await themeState();
    step('a real press on the other half switches the theme and moves the check', hit.ok && t1.theme === other && t1.halves.find((h) => h.set === other).checked === 'true', JSON.stringify(t1));
    await page.evaluate((w) => document.querySelector('#rail [data-theme-set="' + w + '"]').click(), t0.theme); // put it back
    await delay(200);
  }

  // ── 10b. Home → Your brain reads the domain list ONCE (fix round A, audit
  //    minor 6: the page and its hosted Add panel each fetched it). ──────────
  {
    await click('#rail .rail-btn[data-view="home"]');
    await until('Home', () => !document.querySelector('[data-kit-tabs="dmt"]') && !!document.querySelector('#view-root [data-brain], #view-root .hm-page'), null, 15000).catch(() => null);
    await delay(1200);
    await page.evaluate(() => {
      window.__statsReads = 0;
      if (!window.__fetchCounted) {
        const f = window.fetch.bind(window);
        window.fetch = (u, i) => { if (String(u).split('?')[0] === '/api/domains/stats') window.__statsReads++; return f(u, i); };
        window.__fetchCounted = true;
      }
    });
    await click('#rail .rail-btn[data-view="domains"]');
    await until('the Domain page', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 15000);
    await delay(2000);
    const reads = await page.evaluate(() => window.__statsReads);
    step('Home → Your brain: ONE GET /api/domains/stats (the page and its Add panel share it)', reads === 1, 'reads: ' + reads);
  }

  // ── 11. 375 px ────────────────────────────────────────────────────────────
  await page.setViewport(375, 812, 2);
  await delay(600);
  for (const [mode, on] of [['Simple', false], ['Pro', true]]) {
    if (on) await setPro(true);
    for (const t of ['add', 'pages', 'health']) {
      await tab(t);
      step(mode + ' 375 px ' + t + ': no sideways scroll', await noSideways());
      // Fix round A (gate #1): every priced button is whole on screen — its
      // price is never clipped by the window or by its own box.
      const priced = await page.evaluate(() => [...document.querySelectorAll('#view-root button')]
        .filter((b) => b.offsetParent && /\$\s?\d/.test(b.textContent))
        .map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim().slice(0, 40), l: r.left, r: r.right, clip: b.scrollWidth > b.clientWidth + 1 }; }));
      step(mode + ' 375 px ' + t + ': every priced button fits, its price whole', priced.every((b) => b.l >= 0 && b.r <= 375.5 && !b.clip), JSON.stringify(priced));
      const tabsWhole = await page.evaluate(() => [...document.querySelectorAll('[data-kit-tabs="dmt"] [data-kit-tab]')].every((b) => b.scrollWidth <= b.clientWidth + 1));
      step(mode + ' 375 px ' + t + ': no tab name is cut inside its tab', tabsWhole);
    }
    // Fix round A (gate #1, picture p1): no rail below 600 px — a top bar with
    // the menu button and the place; the page takes the whole width.
    const bar = await page.evaluate(() => {
      const r = document.getElementById('rail').getBoundingClientRect();
      const m = document.querySelector('main.main').getBoundingClientRect();
      const menu = document.getElementById('rail-menu-toggle');
      const place = document.getElementById('rail-place');
      return { rw: r.width, rh: r.height, ml: m.left, mt: m.top, menu: !!menu && menu.offsetParent !== null,
        place: place ? place.textContent.trim() : '', nav: [...document.querySelectorAll('#rail .rail-btn[data-view]')].filter((b) => b.offsetParent).length };
    });
    step(mode + ' 375 px: the rail is a top bar (menu button, the place), the page starts at the left edge',
      bar.rh <= 56 && bar.rw >= 374 && bar.ml === 0 && bar.mt >= 40 && bar.menu && bar.place === 'Your brain' && bar.nav === 0, JSON.stringify(bar));
    await click('#rail-menu-toggle'); await delay(350);
    const menuOpen = await page.evaluate(() => ({ exp: document.getElementById('rail-menu-toggle').getAttribute('aria-expanded'),
      nav: [...document.querySelectorAll('#rail .rail-btn[data-view]')].filter((b) => b.offsetParent).map((b) => b.dataset.view),
      focus: document.activeElement && document.activeElement.getAttribute('data-view') }));
    step(mode + ' 375 px: the menu button opens every place, focus on the first',
      menuOpen.exp === 'true' && ['home', 'domains', 'shared', 'memory', 'sync', 'settings'].every((v) => menuOpen.nav.includes(v)) && menuOpen.focus === 'home', JSON.stringify(menuOpen));
    await key('Escape', 'Escape', 27); await delay(300);
    step(mode + ' 375 px: Escape closes the menu and focus returns to its button', await page.evaluate(() =>
      document.getElementById('rail-menu-toggle').getAttribute('aria-expanded') === 'false' && document.activeElement && document.activeElement.id === 'rail-menu-toggle'
      && [...document.querySelectorAll('#rail .rail-btn[data-view]')].every((b) => !b.offsetParent)));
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

  // ── SHOTS for the orchestrator (only with --shots): the running app at 1440
  //    Simple unless noted — Pages, Health, a Health item's drawer, Add with a
  //    staged file, the chat-app drawer, Home; Health in Pro; Health at 375. ──
  if (SHOTS) {
    await page.setViewport(1440, 1000, 1);
    // Fix round A: the orchestrator's captures are taken in the DARK theme.
    await setTheme('dark');
    await tab('pages'); await delay(500); await shot('y1-running');
    await tab('health'); await until('the ring', () => !!document.querySelector('.dm-health .yh-ring-card'), null, 20000).catch(() => null); await delay(500);
    await shot('y2-running');
    if (await click('.dm-health [data-health-open]')) {
      await until('a health drawer', () => !!document.querySelector('#reader-root .kit-drawer-title'), null, 8000).catch(() => null);
      await delay(500); await shot('y5-running');
      await key('Escape', 'Escape', 27); await delay(400);
    }
    await tab('add'); await delay(400);
    {
      const { root } = await page.send('DOM.getDocument', { depth: -1, pierce: true });
      const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#ing-file-input' });
      if (nodeId) {
        await page.send('DOM.setFileInputFiles', { nodeId, files: [tiny] });
        await until('staged', () => !!document.querySelector('[data-kit-row^="staged:"]'), null, 15000).catch(() => null);
        await delay(800); await shot('y4-running');
        await click('[data-ing-unstage]'); await delay(300);
      }
    }
    await click('#dm-chat-app-door');
    await until('the chat app drawer', () => /Connect a chat app/.test((document.querySelector('#reader-root .kit-drawer-title') || {}).textContent || ''), null, 8000).catch(() => null);
    await until('its list', () => !!document.querySelector('#cc-pick-q-list [data-kit-row-open^="pick:"]'), null, 15000).catch(() => null);
    await delay(400); await shot('y6-running');
    await key('Escape', 'Escape', 27); await delay(400);
    await setPro(true);
    await tab('health'); await delay(800); await shot('y7-running');
    await setPro(false);
    await page.setViewport(375, 812, 1); await delay(400);
    await tab('health'); await delay(800); await shot('p1-running');
    await page.setViewport(1440, 1000, 1);
    await click('#rail .rail-btn[data-view="home"]');
    await until('Home', () => !!document.querySelector('#view-root [data-brain]') && !document.querySelector('[data-kit-tabs="dmt"]'), null, 15000).catch(() => null);
    await delay(1200); await shot('h1-running-demo');
    await setTheme('dark');
  }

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
