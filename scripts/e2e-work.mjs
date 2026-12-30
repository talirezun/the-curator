#!/usr/bin/env node
/**
 * e2e-work.mjs — PRO'S HOME in a real browser (LIVE_LOCAL; v4.23.0, owner's pictures 4 and 5).
 *
 * The app on a free port over a synthetic save history (test-helpers/work-world.mjs) in temp folders with a fake
 * HOME; real pointer presses at coordinates (elementFromPoint + CDP mouse events) and real keys. It checks:
 *   · the page answers from its own reading: boxes, sentence and headlines agree with GET /api/work
 *   · every press answers, by pointer and by keyboard; focus never lands on the body
 *   · coming back and "something changed" together are ONE reading, none while the window is hidden, none by itself
 *   · no git is started; no sideways scroll at 375 and 900 px; no layout shift when the reading arrives
 *
 *   node scripts/e2e-work.mjs [--shots <dir>] [--alone]
 *   --alone   draw the page into an empty column itself (before Home's own page calls it)
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { writeWeek, HERE } from './test-helpers/work-world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const ALONE = args.includes('--alone');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0, failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); } else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail !== undefined ? ' — ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700) : '')); }
}
if (!findBrowser()) { console.log('⊘ e2e-work: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-work-'));
const NOW = Date.now();
async function world(kind) {
  const dir = path.join(base, kind);
  const ud = path.join(dir, 'ud'), domains = path.join(dir, 'domains'), home = path.join(dir, 'home');
  for (const d of [ud, domains, home]) mkdirSync(d, { recursive: true });
  writeFileSync(path.join(ud, '.curator-install-id'), 'aa11bb\n'); writeFileSync(path.join(ud, '.curator-machine-id'), HERE + '\n');
  writeFileSync(path.join(ud, '.curator-config.json'), JSON.stringify({ uiDetail: 'pro', computerName: 'Studio Mac' }), { mode: 0o600 });
  writeWeek(domains, NOW, kind);
  const call = (extra) => JSON.stringify({ ts: new Date(NOW - 60e3).toISOString(), ...extra, sid: '5e5520000001' }) + '\n';
  writeFileSync(path.join(ud, '.mcp-usage.jsonl'), call({ ev: 'session', client: 'claude-code', app: 'claude-code' }) + call({ tool: 'get_project_context', domain: 'projects', ok: true, refused: false, ms: 9, project: 'exhibit-site' }));
  const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
  const env = { ...process.env, PORT: String(port), CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: ud, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_SETUP_HOME: home, HOME: home, DOTENV_CONFIG_PATH: path.join(dir, 'none') };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
  const child = spawn(process.execPath, [path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'ignore', 'pipe'] });
  let log = ''; child.stderr.on('data', (d) => { log += d; });
  const origin = `http://localhost:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  return { origin, domains, child, log: () => log };
}

let browser = null; let conn = null; const kids = [];
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  const until = async (label, fn, arg, ms = 15000) => {
    const t0 = Date.now();
    for (;;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(80); }
  };
  const open = async (origin) => {
    await page.navigate(origin + '/api/version');
    await page.evaluate((v) => {
      localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'light'); localStorage.setItem('curator-next-view', v); localStorage.setItem('curator-next-pro', 'on');
      localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1');
    }, ALONE ? 'settings' : 'home');
    await page.navigate(origin);
    if (ALONE) {
      await until('the app', () => !!document.querySelector('#view-root')?.firstElementChild && !!document.querySelector('#rail [data-view="home"]'), null, 30000);
      await delay(1500);
      await page.evaluate(async () => {
        const root = document.getElementById('view-root');
        document.querySelectorAll('#model-retirement-banner').forEach((x) => x.remove());
        root.innerHTML = '<div class="main-inner"><div id="alone"></div></div>'; window.__went = [];
        const row = (t, d, b, lv) => '<li class="hm-need" data-level="' + lv + '"><span class="hm-need-text"><span class="hm-need-title">' + t + '</span><span class="hm-need-detail">' + d + '</span></span><span class="hm-need-fix"><button type="button" class="btn btn-xs btn-secondary kit-btn">' + b + '</button></span></li>';
        window.__needs = '<div class="hn-head"><h2 class="hm-sec-head">Needs you <span class="hm-lvl-count hn-count" data-level="amber">2</span></h2></div>'
          + '<div class="hn-card" data-tone="amber"><ul class="hn-list">'
          + '<li class="hn-need" data-level="amber"><button type="button" class="hn-what">“May I test on the real kiosk on Thursday?”</button><div class="hn-meta"><span class="hn-small">exhibit-site · Antigravity asks you</span><span class="hn-acts"><button type="button" class="btn btn-xs btn-secondary kit-btn">Review…</button></span></div></li>'
          + '<li class="hn-need" data-level="amber"><button type="button" class="hn-what">Travel MacBook saved newer handoffs</button><div class="hn-meta"><span class="hn-small">Projects exhibit-site and star-atlas</span><span class="hn-acts"><button type="button" class="btn btn-xs btn-secondary kit-btn">Back up now</button></span></div></li>'
          + '</ul></div>';
        window.__work = await import('/next/views/home/work/page.js');
        window.__work.renderWork(document.getElementById('alone'), { needsHtml: window.__needs, go: (a, t) => window.__went.push([a, t]) });
      });
    }
    await until('the reading', () => !!document.querySelector('.wk-boxes') && (document.getElementById('alone') ? true : !!document.querySelector('.hn-card:not([aria-busy])')));
    await delay(400);
  };
  const shot = async (name, full = false) => {
    if (!SHOTS) return;
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const pressAt = async (sel) => {
    // The page stands still first (CONTRIBUTING, End-to-end rules): the same place in three frames.
    await page.evaluate(async (x) => { let was = ''; for (let i = 0, same = 0; i < 90 && same < 3; i++) { await new Promise((r) => requestAnimationFrame(r)); const e = document.querySelector(x); if (e && i === 0) e.scrollIntoView({ block: 'center' }); const r = e ? e.getBoundingClientRect() : {}; const at = [r.left, r.top, r.width].join(); same = at === was ? same + 1 : 0; was = at; } }, sel);
    const h = await page.evaluate((x) => {
      const el = document.querySelector(x); if (!el) return null; el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const hit = document.elementFromPoint(cx, cy);
      return { x: cx, y: cy, ok: !!hit && (hit === el || el.contains(hit)), over: hit && (hit.id || hit.className) };
    }, sel);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel + ' ' + JSON.stringify(h));
    await page.click(h.x, h.y);
  };
  const seen = () => page.evaluate(() => {
    const allBtn = document.getElementById('wk-day-all');
    const dayAll = allBtn ? parseInt((/\d[\d,]*/.exec(allBtn.textContent) || ['0'])[0].replace(/,/g, ''), 10) : 0;
    const n = [...document.querySelectorAll('#wk-day-more[data-open="true"] .wk-story [data-wk-act="saves"]')].reduce((t, b) => t + parseInt((/\d[\d,]*/.exec(b.textContent) || ['1'])[0].replace(/,/g, ''), 10), 0);
    return {
      day: (document.getElementById('wk-day-h') || {}).textContent || '',
      date: (document.querySelector('.dl-date') || {}).textContent || '',
      dayAll,
      dayOpen: document.getElementById('wk-day-more')?.getAttribute('data-open') === 'true',
      n,
      status: document.querySelector('.wk-said').textContent,
      nearRows: document.querySelectorAll('.wk-projects-near > .wk-project').length,
      rows: document.querySelectorAll('.wk-project').length,
      moreOpen: document.getElementById('wk-rest')?.getAttribute('data-open') === 'true',
      focus: document.activeElement === document.body ? 'BODY' : document.activeElement.id || document.activeElement.className,
    };
  });
  const wide = () => page.evaluate(() => { const m = document.getElementById('main'); return document.scrollingElement.scrollWidth <= innerWidth + 1 && m.scrollWidth <= m.clientWidth + 1; });
  const keyed = async (k, c, n) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: c, windowsVirtualKeyCode: n, ...(k === 'Enter' && type === 'rawKeyDown' ? { type: 'keyDown', text: '\r' } : {}) }); await delay(120); };
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__asked = []; const f0 = window.fetch; window.fetch = function (u) { if (String(u && u.url || u).includes('/api/work')) window.__asked.push(String(u));
      const p0 = f0.apply(this, arguments); if (new URL(String(u && u.url || u), location.href).pathname !== '/api/needs') return p0;
      // Five things that need the person, two of them questions: more than the three that stand near.
      const row = (k, why) => ({ kind: 'tasks', level: 'amber', title: k, detail: '', domain: 'projects', project: k, ids: ['T-001'], tasks: [{ id: 'T-001', why, ...(why === 'blocked' ? { question: 'May I go on with ' + k + '?' } : {}) }], fix: { kind: 'page', label: 'Review…', target: { view: 'projects', tab: 'now', task: 'T-001', domain: 'projects', project: k } } });
      return p0.then(async (r) => { const j = await r.json(); return new Response(JSON.stringify({ ...j, rows: (j.rows || []).concat(['need-a', 'need-b'].map((k) => row(k, 'blocked')), ['need-c', 'need-d', 'need-e'].map((k) => row(k, 'merge'))) }), { headers: { 'content-type': 'application/json' } }); }); };
    window.__shift = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput && (e.sources || []).some((x) => x.node && x.node.closest && x.node.closest('.wk-page'))) window.__shift += e.value; }).observe({ type: 'layout-shift', buffered: true });` });

  await page.setViewport(1440, 960, 1);
  const N = await world('normal'); kids.push(N.child);
  await open(N.origin);
  const api = await (await fetch(N.origin + '/api/work?range=week')).json();
  let s = await seen();
  step('the sentence, the three resting lines and the day line are the reading’s', s.status === api.totals.saves + ' on ' + api.totals.projects + ' projects in the last 7 days' && s.nearRows === 3 && s.rows === api.rows.length && !s.moreOpen && s.dayAll === api.list.total && !s.dayOpen && /^(Today|Yesterday|Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)$/.test(s.day) && /\d+ \w+$/.test(s.date), [s, api.totals]);
  step('one reading when the page opens', (await page.evaluate(() => window.__asked.length)) === 1, await page.evaluate(() => window.__asked));
  step('nothing moves when the reading arrives (layout shift ≤ 0.1)', (await page.evaluate(() => window.__shift)) <= 0.1, await page.evaluate(() => window.__shift));
  step('who works now stands on its project', await page.evaluate(() => /exhibit-site/.test(document.querySelector('.wk-projects-near .wk-using')?.closest('.wk-project').textContent || '')));
  await shot('week-light');

  if (!ALONE) {
    // Paired cards at 1440: equal top and bottom at rest, independent folds, focus stays on the pressed line, Tab skips folded content, and clock snooze + Show again.
    await until('both folds ready', () => !!document.getElementById('hn-more') && !!document.getElementById('wk-more-btn'));
    await delay(400);
    const pairRects = () => page.evaluate(() => {
      const g = document.querySelector('.wk-grid').getBoundingClientRect();
      const c = document.querySelector('.hn-card').getBoundingClientRect();
      return { g: { top: g.top, bottom: g.bottom, height: g.height }, c: { top: c.top, bottom: c.bottom, height: c.height }, focus: document.activeElement ? document.activeElement.id : '' };
    });
    const r0 = await pairRects();
    step('1440 at rest: the two cards’ top and bottom edges differ by less than 1 px', Math.abs(r0.g.top - r0.c.top) < 1 && Math.abs(r0.g.bottom - r0.c.bottom) < 1, r0);
    await pressAt('#hn-more');
    await until('hn-fold open', () => document.getElementById('hn-fold')?.getAttribute('data-open') === 'true');
    await delay(400);
    const r1 = await pairRects();
    step('after #hn-more is pressed: only the right card is higher, focus stays on #hn-more', r1.c.height > r0.c.height + 5 && Math.abs(r1.g.height - r0.g.height) < 1 && r1.focus === 'hn-more', { r0, r1 });
    await pressAt('#hn-more');
    await until('hn-fold closed', () => document.getElementById('hn-fold')?.getAttribute('data-open') === 'false');
    await delay(400);
    await pressAt('#wk-more-btn');
    await until('wk-rest open', () => document.getElementById('wk-rest')?.getAttribute('data-open') === 'true');
    await delay(400);
    const r2 = await pairRects();
    step('after #wk-more-btn is pressed: only the left card is higher, focus stays on #wk-more-btn', r2.g.height > r0.g.height + 5 && Math.abs(r2.c.height - r0.c.height) < 1 && r2.focus === 'wk-more-btn', { r0, r2 });
    await pressAt('#wk-more-btn');
    await until('wk-rest closed', () => document.getElementById('wk-rest')?.getAttribute('data-open') === 'false');
    await delay(400);
    step('closing #wk-more-btn keeps focus on it', (await page.evaluate(() => document.activeElement?.id)) === 'wk-more-btn');

    // Tab traversal across .wk-pair while all folds are closed: nothing folded takes Tab.
    await page.evaluate(() => { const s0 = document.querySelector('[data-kit-segmented="wk-range"] [tabindex="0"]'); if (s0) s0.focus(); });
    const tabHits = []; const foldedHits = [];
    for (let i = 0; i < 80; i++) {
      for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      const info = await page.evaluate(() => {
        const a = document.activeElement;
        const inPair = !!(a && a.closest('.wk-pair'));
        const inFold = !!(a && a.closest('.wk-fold[data-open="false"]'));
        return { id: a ? (a.id || a.className || a.tagName) : '', inPair, inFold };
      });
      if (info.inFold) foldedHits.push(info.id);
      if (info.inPair) tabHits.push(info.id);
      else if (tabHits.length) break;
    }
    step('nothing folded takes the Tab key', foldedHits.length === 0 && tabHits.includes('wk-more-btn') && tabHits.includes('wk-day-all') && tabHits.includes('hn-more'), { foldedHits, saw: ['wk-more-btn', 'wk-day-all', 'hn-more'].filter((x) => tabHits.includes(x)) });

    // Clock press puts a need off, the number and line say it, and Show again brings it back.
    const snoozeTarget = await page.evaluate(() => {
      const li = document.querySelector('.hn-card > .hn-list > .hn-need[data-snoozable="1"]');
      const count = [...document.querySelectorAll('.hn-head .hn-count')].reduce((sum, e) => sum + Number(e.textContent.replace(/\D/g, '') || 0), 0);
      return li ? { key: li.getAttribute('data-need'), level: li.getAttribute('data-level'), count, stays: /tomorrow/.test(li.querySelector('[data-put-away]').title) } : null;
    });
    if (snoozeTarget) {
      await pressAt('.hn-card > .hn-list > .hn-need[data-need="' + snoozeTarget.key + '"] [data-put-away]');
      await until('need put off', (k) => !document.querySelector('.hn-card > .hn-list > .hn-need[data-need="' + k + '"]') && /1 put off, back/.test(document.getElementById('hn-more')?.textContent || ''), snoozeTarget.key);
      const afterOff = await page.evaluate(() => ({
        count: [...document.querySelectorAll('.hn-head .hn-count')].reduce((sum, e) => sum + Number(e.textContent.replace(/\D/g, '') || 0), 0),
        more: (document.getElementById('hn-more') || {}).textContent.replace(/\s+/g, ' ').trim(),
      }));
      step('a clock press puts a need off, the number (a serious one stays in it) and the line say it', afterOff.count === snoozeTarget.count - (snoozeTarget.stays ? 0 : 1) && /1 put off, back/.test(afterOff.more), { before: snoozeTarget, afterOff });
      await pressAt('#hn-more');
      await until('put-off row visible', (k) => document.getElementById('hn-fold')?.getAttribute('data-open') === 'true' && !!document.querySelector('#hn-fold .hn-put-item[data-need="' + k + '"] [data-put-back]'), snoozeTarget.key);
      await delay(350);
      await pressAt('#hn-fold .hn-put-item[data-need="' + snoozeTarget.key + '"] [data-put-back]');
      await until('need restored', (k) => !!document.querySelector('.hn-card > .hn-list > .hn-need[data-need="' + k + '"]') && !document.querySelector('#hn-fold .hn-put-item[data-need="' + k + '"]'), snoozeTarget.key);
      const afterBack = await page.evaluate(() => ({
        count: [...document.querySelectorAll('.hn-head .hn-count')].reduce((sum, e) => sum + Number(e.textContent.replace(/\D/g, '') || 0), 0),
        more: (document.getElementById('hn-more') || {}).textContent.replace(/\s+/g, ' ').trim(),
      }));
      step('Show again brings it back and restores the number', afterBack.count === snoozeTarget.count && !/put off/.test(afterBack.more), { before: snoozeTarget, afterBack });
      if (await page.evaluate(() => document.getElementById('hn-fold')?.getAttribute('data-open') === 'true')) {
        await pressAt('#hn-more');
        await until('hn-fold closed again', () => document.getElementById('hn-fold')?.getAttribute('data-open') === 'false');
        await delay(350);
      }

      // Keyboard: Tab to the clock, Enter puts it off and focus lands on #hn-more (never body or top); Enter on Show again keeps focus in .hn-card.
      await page.evaluate(() => { const w = document.querySelector('.hn-card > .hn-list > .hn-need[data-snoozable="1"] .hn-what'); if (w) w.focus(); });
      let clockKey = '';
      for (let i = 0; i < 10; i++) {
        await keyed('Tab', 'Tab', 9);
        clockKey = await page.evaluate(() => {
          const a = document.activeElement;
          return a && a.hasAttribute('data-put-away') && a.closest('.hn-need') ? a.closest('.hn-need').getAttribute('data-need') : '';
        });
        if (clockKey) break;
      }
      if (clockKey) {
        await keyed('Enter', 'Enter', 13);
        await until('need put off by key', (k) => !document.querySelector('.hn-card > .hn-list > .hn-need[data-need="' + k + '"]'), clockKey);
        const focusOff = await page.evaluate(() => document.activeElement ? document.activeElement.id || document.activeElement.tagName : '');
        step('★ keyboard: Tab + Enter on clock puts need off and moves focus to #hn-more', focusOff === 'hn-more', focusOff);
        await keyed('Enter', 'Enter', 13);
        await until('hn-fold open by key', (k) => document.getElementById('hn-fold')?.getAttribute('data-open') === 'true' && !!document.querySelector('#hn-fold .hn-put-item[data-need="' + k + '"] [data-put-back]'), clockKey);
        let onShowAgain = false;
        for (let i = 0; i < 40; i++) {
          await keyed('Tab', 'Tab', 9);
          onShowAgain = await page.evaluate((k) => {
            const a = document.activeElement;
            return !!(a && a.hasAttribute('data-put-back') && a.closest('.hn-put-item[data-need="' + k + '"]'));
          }, clockKey);
          if (onShowAgain) break;
        }
        if (onShowAgain) {
          await keyed('Enter', 'Enter', 13);
          await until('need restored by key', (k) => !!document.querySelector('.hn-card > .hn-list > .hn-need[data-need="' + k + '"]') && !document.querySelector('#hn-fold .hn-put-item[data-need="' + k + '"]'), clockKey);
          const focusBack = await page.evaluate(() => {
            const a = document.activeElement;
            return { id: a ? a.id || a.tagName : '', inCard: !!(a && a.closest && a.closest('.hn-card')) };
          });
          step('★ keyboard: Enter on Show again restores need and keeps focus on #hn-more or inside .hn-card', focusBack.id === 'hn-more' || focusBack.inCard, focusBack);
        } else step('Tab reached Show again in #hn-fold', false);
        if (await page.evaluate(() => document.getElementById('hn-fold')?.getAttribute('data-open') === 'true')) {
          await pressAt('#hn-more');
          await until('hn-fold closed after key check', () => document.getElementById('hn-fold')?.getAttribute('data-open') === 'false');
          await delay(350);
        }
      } else step('Tab reached a clock button in .hn-card', false);
    } else step('a snoozable need is present on Pro’s Home', false);
  }

  // Agents in use now, one to twelve on the first line: they stand beside the last day's box (at 375 px on a line of their own), never over it or the name.
  await page.evaluate(() => { const f = window.fetch; window.__using = 0; window.fetch = (u, o) => f(u, o).then(async (r) => {
    if (!window.__using || !String((u && u.url) || u).includes('/api/work')) return r;
    const j = await r.json();
    const list = Array.from({ length: window.__using }, (_, i) => ({ id: ['claude-code', 'codex', 'opencode'][i % 3], name: ['Claude Code', 'Codex', 'opencode'][i % 3] + ' ' + (i + 1), at: new Date().toISOString() }));
    j.rows.forEach((row, idx) => { row.now = idx === 0 ? list : []; });
    return new Response(JSON.stringify(j), { headers: { 'content-type': 'application/json' } }); }); });
  for (const n of [1, 2, 3, 12]) {
    const bad = []; const said = [];
    for (const w of [1440, 1280, 1000, 900, 375]) {
      await page.setViewport(w, 960, 1); await page.evaluate((x) => { window.__using = x; }, n);
      for (const range of ['month', 'week']) {
        await pressAt('[data-kit-segmented="wk-range"] [data-kit-seg="' + range + '"]');
        await until(range + ' with ' + n, (q) => document.querySelector('.wk-grid').getAttribute('data-range') === q[0] && (document.querySelector('.wk-projects-near .wk-using')?.title || '').split(', ').length === q[1], [range, n]);
        await delay(200);
        // v4.24.1: who works now stands under the project's name, never over its days.
        const m = await page.evaluate(() => { const li = document.querySelector('.wk-projects-near .wk-using').closest('.wk-project'); const at = (x) => li.querySelector(x).getBoundingClientRect(); const u = at('.wk-using'), b = at('.wk-boxes'), c = document.querySelector('.wk-grid').getBoundingClientRect(); const beside = u.top < b.bottom && u.bottom > b.top;
          return { gap: Math.round(beside ? b.left - u.right : b.top - u.bottom), inside: li.querySelector('.wk-end').getBoundingClientRect().right <= c.right + 1, face: li.querySelector('.wk-using').innerText.replace(/\s+/g, ' ') }; });
        said.push(w + ' ' + range + ' ' + m.gap); if (m.gap < 0 || !m.inside || !(await wide())) bad.push([w, range, m]);
        if (n > 2 && !m.face.includes('+' + (n - 2))) bad.push([w, range, 'no +' + (n - 2), m.face]);
      }
      if (n === 3 && (w === 1280 || w === 375)) await shot('three-in-use-' + w);
    }
    step(n + ' in use now: beside the boxes at every width (px: ' + said.join(', ') + ')', bad.length === 0, bad);
  }
  await page.evaluate(() => { window.__using = 0; }); await page.setViewport(1440, 960, 1);
  await pressAt('[data-kit-segmented="wk-range"] [data-kit-seg="month"]'); await until('the month', () => document.querySelector('.wk-grid').getAttribute('data-range') === 'month');
  await pressAt('[data-kit-segmented="wk-range"] [data-kit-seg="week"]'); await until('the week again', () => document.querySelector('.wk-grid').getAttribute('data-range') === 'week'); await delay(300);

  const other = api.days[3];
  // The day's box where no bar is near: a press there chooses the day.
  { const p = await page.evaluate((d) => { for (const b of document.querySelectorAll('.wk-box[data-wk-day="' + d + '"]')) { const r = b.getBoundingClientRect(); const l = [...b.querySelectorAll('[data-wk-bar]')].map((x) => x.getBoundingClientRect()); for (let x = r.left + 3; x < r.right - 2; x++) if (l.every((q) => Math.max(q.left - x, x - q.right) > 10)) return { x, y: r.top + r.height / 2 }; } return null; }, other); if (!p) throw new Error('no free place in a box'); await page.click(p.x, p.y); }
  await until('the pressed day', (d) => document.querySelector('[data-kit-tab="' + d + '"]').getAttribute('aria-selected') === 'true' && document.querySelectorAll('.wk-box.is-on[data-wk-day="' + d + '"]').length > 0, other);
  const listed = await (await fetch(N.origin + '/api/work?range=week&day=' + other)).json();
  await delay(200); s = await seen();
  step('a press on a box lists that day', s.dayAll === listed.list.total, [s, listed.list.total]);
  await page.evaluate((d) => document.querySelector('[data-kit-tab="' + d + '"]').focus(), other);
  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await delay(400);
  s = await seen();
  step('the arrow keys go from day to day, focus on the day', s.focus === 'wk-day-tab-' + api.days[4], s);
  for (let i = 0; i < 2; i++) { await pressAt('#wk-step-on'); await delay(400); }
  s = await seen();
  step('› to the last day: its button is off and the focus is on the day’s name, not the body', s.focus === 'wk-day-h', s);

  await pressAt('[data-kit-tab="' + api.day + '"]'); await delay(400);
  await pressAt('.dl-track [data-dl-stop]');
  await until('one stop story open', () => document.getElementById('wk-day-more')?.getAttribute('data-open') === 'true' && document.querySelectorAll('#wk-day-more .wk-story').length === 1);
  await pressAt('#wk-day-all');
  await until('all day stories open', () => document.getElementById('wk-day-more')?.getAttribute('data-open') === 'true' && document.getElementById('wk-day-all')?.getAttribute('aria-expanded') === 'true');
  await delay(350);
  s = await seen();
  step('the day tells each project that saved (in #wk-day-more via #wk-day-all)', (await page.evaluate(() => document.querySelectorAll('#wk-day-more .wk-story').length)) === new Set(api.list.saves.map((x) => x.domain + x.project)).size && s.n === api.list.total, s);

  // v4.24.1: the bars speak.
  const barPoint = (off) => page.evaluate((o) => { const b = [...document.querySelectorAll('.wk-projects-near .wk-project [data-wk-bar]')].find((x) => { const r = x.getBoundingClientRect(); return x.closest('.wk-box').getBoundingClientRect().right - r.right > 9 && [...x.closest('.wk-box').querySelectorAll('[data-wk-bar]')].every((q) => q === x || q.getBoundingClientRect().left > r.right + 24 || q.getBoundingClientRect().right < r.left - 1); }); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); const box = b.closest('.wk-box').getBoundingClientRect(); return { x: Math.min(r.right + o, box.right - 1), y: r.top + r.height / 2, id: b.id, room: box.right - r.right }; }, off);
  const near = await barPoint(8);
  if (near && near.room > 9) {
    await delay(250);   // the scroll that brought it here is over
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: near.x, y: near.y }); await delay(150);
    const pop = await page.evaluate(() => { const p = document.getElementById('wk-pop'); return p && !p.hidden ? { text: p.innerText, r: p.getBoundingClientRect().toJSON(), on: (document.querySelector('.wk-b.is-pointed') || {}).id } : null; });
    step('★ pointing 8 px beside a bar: it says when, who and what', !!pop && pop.on === near.id && / h · /.test(pop.text) && /Press to read/.test(pop.text) && pop.r.left >= 0 && pop.r.right <= 1440, pop);
    await shot('bar-speaks');
    await page.click(near.x, near.y);
    await until('the day view', () => !!document.querySelector('.reader-panel-day .hd-line'));
    step('★ …and a press opens that handoff, over Home', await page.evaluate(() => !!document.querySelector('.wk-page') && !document.querySelector('#wk-pop:not([hidden])')));
    await shot('bar-opened');
    await pressAt('#reader-close-btn'); await until('closed', () => !document.querySelector('#reader-root .reader-scrim:not(.reader-closing)')); await delay(100);
    step('× comes back to the bar', (await page.evaluate(() => document.activeElement.id)) === near.id, await page.evaluate(() => document.activeElement.id));
  } else step('a bar with room beside it', false, near);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
  const tab0 = await page.evaluate(() => { const b = document.querySelector('.wk-projects-near .wk-project [data-wk-bar][tabindex="0"]'); b.focus(); return b.id; });
  await keyed('ArrowLeft', 'ArrowLeft', 37);
  const k1 = await page.evaluate(() => ({ id: document.activeElement.id, pop: !document.getElementById('wk-pop').hidden }));
  step('★ the keyboard: one stop per line, ← to the bar before, and it speaks', k1.id !== tab0 && /^wk-b-/.test(k1.id) && k1.pop, [tab0, k1]);
  await keyed('Enter', 'Enter', 13); await until('the day view by key', () => !!document.querySelector('.reader-panel-day .hd-line')); await keyed('Escape', 'Escape', 27);
  await until('closed again', () => !document.querySelector('#reader-root .reader-scrim:not(.reader-closing)')); await delay(100);
  step('Enter opens it, Esc comes back to the bar', (await page.evaluate(() => document.activeElement.id)) === k1.id, await page.evaluate(() => document.activeElement.id));
  const story = await page.evaluate(() => document.querySelector('#wk-day-more .wk-line .kit-row-title').textContent);
  await pressAt('#wk-day-more .wk-line .kit-row-open'); await until('that handoff', (t) => (document.querySelector('.reader-panel-day .hd-line') || {}).textContent === t, story);
  step('★ a headline of the day opens its handoff', true);
  await keyed('Escape', 'Escape', 27); await until('closed', () => !document.querySelector('#reader-root .reader-scrim:not(.reader-closing)'));
  await pressAt('#wk-saves-0'); await until('all of the day', () => !!document.querySelector('.reader-panel-day .hd-item')); step('and “All n of the day” all of them', true);
  await keyed('Escape', 'Escape', 27); await until('closed', () => !document.querySelector('#reader-root .reader-scrim:not(.reader-closing)'));
  await pressAt('#wk-day-all'); await until('day fold closed', () => document.getElementById('wk-day-more')?.getAttribute('data-open') === 'false'); await delay(350);

  await pressAt('#wk-computer'); await delay(200);
  await pressAt('.lb-opt:last-child'); await delay(500);
  s = await seen();
  step('one computer: the sentence says so, focus stays on the choice', / from /.test(s.status) && s.focus === 'wk-computer', s);
  await pressAt('#wk-computer'); await delay(200); await pressAt('.lb-opt'); await delay(400);

  for (const [i, r] of ['day', 'week', 'month'].entries()) {
    if (r !== 'week') await pressAt('[data-kit-seg="' + r + '"]'); else await pressAt('[data-kit-seg="week"]');
    await delay(500);
    const want = await (await fetch(N.origin + '/api/work?range=' + r + '&day=' + api.day)).json();
    s = await seen();
    step(r + ': the page is that reading', s.status.startsWith(want.totals.saves + ' on '), [s, want.totals]);
    await shot((i + 1) + '-' + r);
  }
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await delay(200); await shot('month-dark');
  await pressAt('[data-kit-seg="week"]'); await delay(400); await shot('week-dark');
  for (const w of [900, 375]) {
    await page.setViewport(w, 900, 1); await delay(500);
    for (const r of ['day', 'month', 'week']) { await pressAt('[data-kit-seg="' + r + '"]'); await delay(400); step(w + ' px, ' + r + ': nothing scrolls sideways', await wide()); await shot(w + '-' + r); }
  }
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light')); await page.setViewport(1440, 960, 1); await delay(300);

  // v4.24.1: the strip at every width, with and without Setup docked beside the page. Bars stay bars, no letters lie on
  // each other, no day touches the next, a box is at least as wide as v4.24.0's; Month's thirty days say their whole
  // day to a screen reader, and from about 900 px every figure stands there.
  await page.send('Accessibility.enable');
  const strip = () => page.evaluate(() => {
    const grid = document.querySelector('.wk-grid'); const G = grid.getBoundingClientRect().width;
    const tabs = [...grid.querySelectorAll('.wk-heads .kit-tab')];
    const text = (el) => { const q = document.createRange(); q.selectNodeContents(el); return q.getBoundingClientRect(); };
    const shown = tabs.map((t, i) => { const l = t.querySelector('.kit-tab-label'); const c = getComputedStyle(l); return c.visibility !== 'visible' || c.opacity === '0' ? null : { i, ...text(l).toJSON() }; }).filter(Boolean);
    const gaps = shown.slice(1).map((x, k) => x.left - shown[k].right);
    const bars = [...grid.querySelectorAll('.wk-projects-near [data-wk-bar]')];
    let overlaps = 0;
    for (const line of grid.querySelectorAll('.wk-projects-near .wk-boxes')) { const l = [...line.querySelectorAll('.wk-lt b')].filter((b) => getComputedStyle(b).visibility === 'visible').map((b) => b.getBoundingClientRect()); overlaps += l.slice(1).filter((r, k) => r.left < l[k].right + 1).length; }
    const same = [...grid.querySelectorAll('.wk-projects-near .wk-lt b')].filter((b) => { const [x, y] = b.textContent.split('→'); return x === y; }).length;
    const out = [...grid.querySelectorAll('.wk-projects-near .wk-next, .wk-projects-near .wk-acts button, .wk-projects-near .wk-acts a')].filter((e) => { const r = e.getBoundingClientRect(); return !(r.width > 0 && r.right <= grid.getBoundingClientRect().right + 1); }).length;
    const bar = bars.length ? Math.min(...bars.map((b) => b.getBoundingClientRect().width)) : 0;
    return { G: Math.round(G), box: Math.round(grid.querySelector('.wk-box').getBoundingClientRect().width * 10) / 10, bar: Math.round(bar * 10) / 10, overlaps, same, out,
      n: tabs.length, shown: shown.map((x) => x.i), on: tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'), least: Math.round(Math.min(...gaps) * 10) / 10 };
  });
  const measured = [];
  for (const docked of [false, true]) {
    if (docked) { await page.setViewport(1440, 900, 1); await pressAt('#rail-setup'); await until('Setup beside the page', () => document.body.classList.contains('setup-docked'), null, 8000); }
    for (const w of [1440, 1280, 1100, 1000, 900, 700]) {
      await page.setViewport(w, 900, 1); await delay(500);
      if (docked && !(await page.evaluate(() => document.body.classList.contains('setup-docked')))) continue;   // narrower, Setup lies over the page
      // From 1100 px down Setup lies over the page: the page beneath is as wide as without it (measured above), and the range stands under Setup.
      if (docked && await page.evaluate(() => document.querySelector('.wk-page').getBoundingClientRect().right > document.getElementById('setup-dock').getBoundingClientRect().left + 1)) continue;
      for (const range of ['week', 'month']) {
        const at = w + (docked ? ' with Setup' : '') + ', ' + range;
        await pressAt('[data-kit-seg="' + range + '"]'); await until(range, (r) => document.querySelector('.wk-grid').getAttribute('data-range') === r, range); await delay(350);
        const m = await strip(); measured.push(at + ': card ' + m.G + ', box ' + m.box + ', bar ' + m.bar + ', least day gap ' + m.least);
        step(at + ': every bar is a bar (' + m.bar + ' px), no letters on each other, none with the same on both sides, Next and its presses inside', m.bar >= 2.5 && m.overlaps === 0 && m.same === 0 && m.out === 0 && (await wide()), m);
        // v4.24.0's box: name 10.5rem, end 13rem, the same gaps.
        if (range === 'week' && m.G < 800) step(at + ': a box at least as wide as v4.24.0’s (' + m.box + ' px)', m.box >= (m.G - 168 - 208 - 36) / 7, m);
        if (range === 'week') step(at + ': the week days do not touch', m.shown.length === 7 && m.least >= 2, m);
        else {
          const all = Array.from({ length: 30 }, (_, i) => i);
          const want = w >= 900 ? all : null;
          step(at + ': ' + (want ? 'all thirty day numbers' : 'every seventh day number') + ', none touching (least gap ' + m.least + ')', m.n === 30 && m.least >= 2 && (want ? m.shown.join() === want.join() : m.shown.join() === all.filter((i) => i % 7 === 0 || i === m.on).join()), m);
          const { nodes } = await page.send('Accessibility.getFullAXTree');
          const names = nodes.filter((x) => !x.ignored && x.role?.value === 'tab' && /, (\d|None)/.test(x.name?.value || '')).map((x) => x.name.value);
          step(at + ': a screen reader hears each day with its number', names.length === 30 && names.every((x) => /^\d{1,2} \S+, /.test(x)), [names.length, names.slice(0, 3)]);
        }
        if (w === 1440 || w <= 1100) { await shot('strip-' + w + (docked ? '-setup' : '') + '-' + range); await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await delay(200); await shot('strip-' + w + (docked ? '-setup' : '') + '-' + range + '-dark'); await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light')); await delay(100); }
      }
    }
  }
  console.log(measured.join('\n'));
  await page.setViewport(1440, 960, 1); await delay(300); await pressAt('#rail-setup'); await delay(600);
  await pressAt('[data-kit-seg="week"]'); await delay(500);

  // When it reads.
  const asked = () => page.evaluate(() => window.__asked.length);
  let a0 = await asked();
  await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new CustomEvent('curator:changed')); setTimeout(() => window.dispatchEvent(new Event('focus')), 60); }); await delay(900);
  step('coming back and "something changed" together are one reading', (await asked()) === a0 + 1, [a0, await asked()]);
  a0 = await asked();
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); window.dispatchEvent(new Event('focus')); document.dispatchEvent(new CustomEvent('curator:changed')); }); await delay(700);
  step('none while the window is hidden', (await asked()) === a0);
  appendFileSync(path.join(N.domains, 'projects/state/star-atlas/claude-code', HERE, 'journal.jsonl'), JSON.stringify({ at: new Date().toISOString(), scope: 'claude-code', machine: HERE, harness: 'claude-code', headline: 'Saved while nobody looked', bytes: 9 }) + '\n');
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); }); await delay(900);
  step('one when it is seen again, with the save made meanwhile', (await asked()) === a0 + 1 && (await page.evaluate(() => document.querySelector('.wk-said').textContent)).startsWith((api.totals.saves + 1) + ' on '), [a0, await asked()]);
  a0 = await asked(); await delay(4000);
  step('left alone it asks nothing', (await asked()) === a0);

  if (ALONE) {
    await pressAt('#wk-open-0'); await pressAt('#wk-ask'); await pressAt('#wk-add');
    const went = await page.evaluate(() => window.__went.map(([a, t]) => a + (t ? ':' + t.domain + '/' + t.project : '')).join());
    step('›, Ask and Add a source go through Home', went === 'open:projects/exhibit-site,ask,add', went);
    const kept = await page.evaluate(() => { const n = document.querySelector('.wk-side .hn-need'); n.__mark = 1; window.__work.renderWork(document.getElementById('alone'), { needsHtml: window.__needs, go: () => {} }); return document.querySelector('.wk-side .hn-need').__mark === 1; });
    step('Home’s repaint keeps the needs’ own nodes (their presses stay bound) and asks nothing', kept && (await asked()) === a0);
    await page.evaluate(() => { window.__work.disposeWork(); window.dispatchEvent(new Event('focus')); document.dispatchEvent(new CustomEvent('curator:changed')); }); await delay(600);
    step('a page that left asks nothing', (await asked()) === a0);
  }
  else {
    // On Home itself: every reading of the app, not only this page's.
    await page.evaluate(() => { const of = window.fetch; window.__all = []; window.fetch = (u, o) => { const m = (o && o.method) || 'GET'; if (m === 'GET') window.__all.push(new URL(String(u && u.url ? u.url : u), location.href).pathname + new URL(String(u && u.url ? u.url : u), location.href).search); return of(u, o); }; });
    const all = () => page.evaluate(() => { const l = window.__all; window.__all = []; return l; });
    // The rail asks for Backup's state by itself at every focus (app.js, as before); it is not Home's.
    const twice = (l) => l.filter((u, i) => !u.startsWith('/api/sync/') && l.indexOf(u) !== i);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new CustomEvent('curator:changed')); setTimeout(() => window.dispatchEvent(new Event('focus')), 60); }); await delay(2500);
    let l = await all();
    step('Home and this page together: coming back asks each thing once', l.filter((u) => u.startsWith('/api/work')).length === 1 && !twice(l).length, { twice: twice(l), l });
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')); }); await delay(2500);
    l = await all();
    step('…and nothing at all while the window is hidden', !l.length, l);
    await page.evaluate(() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); }); await delay(1500); await all();
    // Open the Needs fold and a need before switching Pro off: switching Pro back on starts at rest.
    if (await page.evaluate(() => !!document.getElementById('hn-more'))) {
      await pressAt('#hn-more');
      await until('hn-fold open before Pro off', () => document.getElementById('hn-fold')?.getAttribute('data-open') === 'true');
      await pressAt('.hn-card > .hn-list > .hn-need .hn-what');
      await until('need open before Pro off', () => !!document.querySelector('.hn-card .hn-full[data-open="true"]'));
    }
    for (let i = 0; i < 3; i++) { await pressAt('#rail-pro-switch'); await until('Default Home', () => !!document.querySelector('.hm-page') && !document.querySelector('.wk-page')); await delay(700); if (i < 2) { await pressAt('#rail-pro-switch'); await until('Pro Home', () => !!document.querySelector('.wk-page') && !document.querySelector('.hm-page')); await delay(700); } }
    await all();
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new CustomEvent('curator:changed')); }); await delay(2000);
    l = await all();
    const left = await page.evaluate(() => ({ work: document.querySelectorAll('.wk-page, [data-wk-act], #wk-range').length, menus: document.querySelectorAll('.lb-menu, .lb-list').length, homes: document.querySelectorAll('.hm-page').length }));
    step('Pro switched on and off three times leaves nothing behind: no part of its page, no reading of its own, one Home', !left.work && !left.menus && left.homes === 1 && !l.some((u) => u.startsWith('/api/work')) && !twice(l).length, { left, twice: twice(l), l });
    await pressAt('#rail-pro-switch'); await until('Pro Home', () => !!document.querySelector('.wk-page')); await delay(900);
    const nearReset = await page.evaluate(() => ({
      foldOpen: document.getElementById('hn-fold')?.getAttribute('data-open') === 'true',
      anyNeedOpen: !!document.querySelector('.hn-card .hn-full[data-open="true"]'),
    }));
    step('and on again it is there with one reading, Needs you back at rest', (await all()).filter((u) => u.startsWith('/api/work')).length === 1 && !nearReset.foldOpen && !nearReset.anyNeedOpen, nearReset);

    // 375 px: nothing wider than the window, and no line in Who is working where crosses a box of another computer.
    await page.setViewport(375, 960, 1); await delay(400);
    await page.evaluate(async () => {
      window.__f375 = window.fetch;
      const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
      window.fetch = async (u, o) => {
        const at = new URL(String(u && u.url || u), location.href).pathname;
        if (at === '/api/sync/status') return json({ configured: true, changesCount: 0, needs: [], needsCount: 0, lastSync: new Date(Date.now() - 36e5).toISOString(), repoUrl: 'https://github.com/a/b' });
        if (at === '/api/presence') {
          const r = await window.__f375(u, o);
          if (!r.ok) return r;
          const j = await r.json();
          const nowIso = new Date().toISOString();
          j.lane = { ...(j.lane || {}), backupConnected: true, state: 'ok', lastAt: nowIso };
          const baseOther = (j.others || [])[0] || { key: 'cc22dd', name: 'Travel MacBook', backupAt: nowIso, saves: [] };
          j.others = [baseOther, { key: 'dd33ee', name: 'Office Mini', backupAt: nowIso, saves: [{ harnessId: 'codex', label: 'Codex', project: 'engine-sim', domain: 'projects', at: nowIso }] }];
          return json(j);
        }
        return window.__f375(u, o);
      };
      const st = await import('/next/shared/sync-status.js');
      await st.readSyncStatus({ origin: 'test-375' });
      document.dispatchEvent(new CustomEvent('curator:changed'));
    });
    await until('two other computers and lines at 375', () => document.querySelectorAll('.hw-map [data-hw^="pc:"]').length >= 2 && document.querySelectorAll('.hw-map .kl-flow path.kl-line[data-line^="pc:"]').length >= 2);
    await delay(300);
    const narrowCheck = await page.evaluate(() => {
      const m = document.getElementById('main');
      const noScroll = document.scrollingElement.scrollWidth <= window.innerWidth + 1 && (!m || m.scrollWidth <= m.clientWidth + 1);
      const wideEls = [...document.querySelectorAll('.hw-map, .wk-grid, .dl-card, .hn-card')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => e.className);
      const svg = document.querySelector('.hw-map .kl-flow .kl-lines');
      const sr = svg ? svg.getBoundingClientRect() : null;
      const boxes = [...document.querySelectorAll('.hw-map [data-hw^="pc:"]')].map((e) => ({ id: e.getAttribute('data-hw'), r: e.getBoundingClientRect() }));
      const paths = [...document.querySelectorAll('.hw-map .kl-flow path.kl-line[data-line]')];
      const crosses = [];
      if (sr) {
        for (const p of paths) {
          const id = p.getAttribute('data-line');
          const len = p.getTotalLength();
          for (let k = 0; k <= 40; k++) {
            const pt = p.getPointAtLength((len * k) / 40);
            const X = sr.left + pt.x; const Y = sr.top + pt.y;
            const hit = boxes.find((b) => X > b.r.left + 2 && X < b.r.right - 2 && Y > b.r.top + 2 && Y < b.r.bottom - 2);
            if (hit) { crosses.push(id + ' crosses ' + hit.id); break; }
          }
        }
      }
      if (window.__f375) { window.fetch = window.__f375; delete window.__f375; }
      return { noScroll, wideEls, lines: paths.length, boxes: boxes.length, crosses };
    });
    step('375 px: nothing wider than the window, no line crosses a box of another computer', narrowCheck.noScroll && !narrowCheck.wideEls.length && narrowCheck.boxes >= 2 && narrowCheck.lines >= 3 && !narrowCheck.crosses.length, narrowCheck);
    await page.setViewport(1440, 960, 1); await delay(300);
  }
  const git = await (await fetch(N.origin + '/api/diagnostics/spawns')).json();
  step('no git was started by the save history', !JSON.stringify(git).includes('work-history'), git);
  const T = await world('thin'); kids.push(T.child);
  await open(T.origin);
  await shot('thin-week-light');
  step('a thin week is told whole', (await seen()).rows === 3);
  if (!(await page.evaluate(() => !!document.getElementById('wk-day-all')))) { const box = await page.evaluate(() => { const b = [...document.querySelectorAll('.wk-box[data-wk-day]')].find((x) => x.querySelector('[data-wk-bar]')); return b && b.getAttribute('data-wk-day'); }); await pressAt('[data-kit-tab="' + box + '"]'); await until('day has saves', () => !!document.getElementById('wk-day-all')); }
  await pressAt('#wk-day-all');
  await until('thin day story open', () => document.getElementById('wk-day-more')?.getAttribute('data-open') === 'true' && !!document.getElementById('wk-project-0'));
  await delay(350);
  const name = await page.evaluate(() => document.querySelector('#wk-project-0').textContent.replace('›', '').trim());
  await pressAt('#wk-project-0'); await until('the project', (n) => (document.querySelector('.prj-page h1') || {}).textContent === n, name);
  step('★ the project’s name in the day’s story opens the project', true);
  step('the servers wrote no error', !/Error|\[work\]/.test(N.log() + T.log()), (N.log() + T.log()).slice(-500));
} catch (err) { failed++; console.log('  \x1b[31m✗\x1b[0m stopped: ' + ((err && err.stack) || err)); } finally {
  try { if (conn) await conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  for (const k of kids) k.kill();
  await delay(300);
  rmSync(base, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
