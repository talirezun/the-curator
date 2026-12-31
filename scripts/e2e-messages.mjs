#!/usr/bin/env node
/**
 * e2e-messages.mjs — v4.26.1: the two "Needs you" messages in a real browser, on an invented world
 * (test-helpers/messages-world.mjs; GitHub is a stand-in). REAL pointer presses at coordinates (elementFromPoint);
 * window.open is caught in the page, nothing leaves it.
 *
 *   §1 the project page: Open #15 → calm; Home (Pro, Simple), the rail and GET /api/glance follow
 *   §2 new commits → amber again
 *   §3 "exists twice": closed and opened on Home; the second folder is removed
 *   §4 Not now on the project page: put off on Home, the rail and the widget too
 *   §5 merged: gone, also from the widget, from the project page alone
 *
 *   node scripts/e2e-messages.mjs            SHOTS=<dir> keeps the pictures
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, renameSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import * as kit from './test-helpers/press-kit.mjs';
import { CdpPage } from './visual/cdp.js';
import { buildWorld, worldEnv, sayGitHub, FAKE_GITHUB, ROOT } from './test-helpers/messages-world.mjs';

const SHOTS = process.env.SHOTS ? path.resolve(process.env.SHOTS) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0, failed = 0;
const ok = (c, name, d) => { if (c) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (d === undefined ? '' : '\n      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900))); } };
if (!kit.findBrowser()) { console.log('⊘ e2e-messages: no browser found, skipped.'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-messages-'));
const w = buildWorld(base);
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const origin = `http://localhost:${port}`;
const child = spawn(process.execPath, ['--import', FAKE_GITHUB, path.join(ROOT, 'src', 'server.js')], { cwd: ROOT, env: { ...worldEnv(base), CURATOR_NO_OPEN: '1', PORT: String(port) }, stdio: 'ignore' });
let b = null;
try {
  for (let i = 0; ; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } if (i > 200) throw new Error('the server did not start'); await delay(150); }
  const get = async (at) => (await fetch(origin + at)).json();
  const glanceTask = async () => { const g = await get('/api/glance'); return { badge: g.badge, task: (g.needs || []).find((x) => /^tasks:/.test(x.key)) || null }; };

  // The check of the projects runs a few seconds after the first read: every number below is taken after it.
  for (let i = 0; ; i++) { const j = await get('/api/memory/projects/needs-summary'); if (!j.computing) break; if (i > 300) throw new Error('the projects were never checked'); await delay(200); }

  b = await kit.openBrowser();
  const page = await CdpPage.create(b.conn);
  // window.open is caught in the page: nothing leaves it. Errors are collected.
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; };' });
  const bad = [];
  b.conn.on(page.sessionId, 'Runtime.exceptionThrown', (p) => bad.push(String(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text).slice(0, 300)));
  b.conn.on(page.sessionId, 'Runtime.consoleAPICalled', (p) => { if (p.type === 'error') bad.push((p.args || []).map((a) => a.value ?? a.description).join(' ').slice(0, 300)); });
  b.conn.on(page.sessionId, 'Network.responseReceived', (p) => { if (p.response.status >= 400 && /\/api\//.test(p.response.url)) bad.push(p.response.status + ' ' + p.response.url); });
  await page.send('Network.enable');
  await page.setViewport(1240, 900, SHOTS ? 2 : 1);
  await kit.goto(page, origin + '/api/version');
  await page.evaluate(() => {
    localStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'memory');
    localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); localStorage.setItem('curator-memory-last-project-v1', JSON.stringify({ work: 'curator' }));
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1');
  });
  const until = async (label, fn, arg, ms = 30000) => { const t0 = Date.now(); for (;;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out: ' + label + ' — ' + await page.evaluate(() => document.getElementById('view-root')?.innerText.slice(0, 900).replace(/\n+/g, ' / '))); await delay(150); } };
  const text = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).join(' | '), sel);
  const press = async (sel, t = null) => { await kit.settled(page); await kit.pressSel(page, sel, t); };
  /** Go there inside the running page, as the rail does: no reload. */
  const go = (view) => page.evaluate(async (v) => {
    const { navigate } = await import('/next/app.js');
    if (v === 'memory') { const { requestProject } = await import('/next/views/memory.js'); navigate('settings'); requestProject('work', 'curator', { needs: true, tab: 'now' }); }
    else if (v === 'home') navigate('settings');
    navigate(v);
  }, view);
  const shot = async (name, sel) => {
    if (!SHOTS) return;
    await kit.settled(page); await delay(300);
    const r = await page.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; el.scrollIntoView({ block: 'center' }); const q = el.getBoundingClientRect(); return { x: q.left - 8, y: q.top - 8 + scrollY, width: q.width + 16, height: q.height + 16 }; }, sel);
    if (!r) return;
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...r, scale: 1 }, captureBeyondViewport: true });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const rail = () => page.evaluate(() => Number(document.querySelector('#rail .rail-btn[data-view="home"] .rail-need')?.textContent.replace(/\D/g, '') || 0));
  const PRJ = '.prj-page .kit-home-need[data-need="task:T-014"]';
  const HOME = '.hn-need[data-need="tasks:work/curator:T-014"]';
  const COPY = '.hn-need[data-need="left:project:work/curator"]';
  /** The tab's number, the band's number, the sidebar's mark, and how T-014 stands in "Who builds what". */
  const page1 = () => page.evaluate(() => {
    const num = (e) => Number((e && e.textContent.replace(/\D/g, '')) || 0);
    const card = document.querySelector('.prj-page .lv-b[data-pn-open="T-014"]');
    const chip = document.querySelector('.prj-page .lv-tk[data-task="T-014"], .prj-page .lv-seg[data-task="T-014"]');
    return { tab: num(document.querySelector('.prj-page [role="tab"] .kit-count, .prj-page [role="tab"] [data-kit-count]') || [...document.querySelectorAll('.prj-page [role="tab"]')].find((t) => /Tasks and handoffs/.test(t.textContent))?.querySelector('[class*="count"]')),
      band: num(document.querySelector('.prj-page .kit-home-needs:not([data-state="error"]) .kit-home-needs-head [class*="count"]')),
      side: [...document.querySelectorAll('#sidebar [data-mem-project="curator"]')].map((e) => e.closest('li, div').innerText.replace(/\s+/g, ' ')).join(' '),
      card: card ? card.getAttribute('data-k') : null, words: card ? card.innerText.replace(/\s+/g, ' ') : '', chip: chip ? (chip.classList.contains('is-need') || chip.getAttribute('data-seg') === 'need' ? 'need' : 'on') : null };
  });
  const all = async () => {
    await go('home'); await page.evaluate(async () => { (await import('/next/app.js')).navigate('memory'); });
    await until('Agents’ brain', () => document.querySelector('#mem-all-projects'));
    await press('#mem-all-projects');
    await until('All projects', () => document.querySelector('#main .ap-now'));
    await kit.settled(page);
    return page.evaluate(() => ({ line: [...document.querySelectorAll('.ap-now')].map((e) => e.closest('li').innerText.replace(/\s+/g, ' ')).find((t) => /T-014/.test(t)) || '', head: document.getElementById('ap-needs')?.innerText.trim() || '', amber: !!document.querySelector('.ap-act.is-need') }));
  };
  const opens = () => page.evaluate(() => window.__opened);

  console.log('\n§1 Open #15');
  await kit.goto(page, origin + '/next/');
  await go('memory');   // Pro's Agents' brain opens on All projects
  await until('the merge row', (s) => document.querySelector(s + ' [data-prj-act="task-open-pr"]'), PRJ);
  await kit.settled(page);
  let g = await glanceTask();
  ok(/You merge this one/.test(await text(PRJ)) && g.task && g.task.waits === true, 'control: amber on the project page, the dot is on', [await text(PRJ), g]);
  await go('home'); await until('Home', (s) => document.querySelector(s), HOME); await kit.settled(page);
  const before = { rail: await rail(), row: await page.evaluate((s) => document.querySelector(s).getAttribute('data-state'), HOME) };
  ok(before.row === 'needs-you' && before.rail === g.badge, 'control: amber on Home, the rail says the widget\'s number', [before, g.badge]);
  await go('memory'); await until('the merge row again', (s) => document.querySelector(s + ' [data-prj-act="task-open-pr"]'), PRJ);
  await shot('open-1-before', '.prj-page .kit-home-needs');
  const was = await page1();
  ok(was.tab === 2 && was.band === 2 && was.card === 'need' && was.chip === 'need' && /Needs you/.test(was.words), 'control: tab and band say 2; the card and the chip are amber', was);
  await press(PRJ + ' [data-prj-act="task-open-pr"]');
  ok((await opens()).some((u) => /curator-site\/pull\/15$/.test(u)), 'the pull request is asked to open (caught in the page)', await opens());
  await until('the calm row', (s) => /Opened .*waiting for your merge/.test(document.querySelector(s)?.innerText || ''), PRJ);
  await kit.settled(page);
  const calm = await page.evaluate((s) => { const li = document.querySelector(s); const sec = li.closest('.kit-home-needs'); return { state: li.getAttribute('data-state'), list: sec.getAttribute('data-state'), head: sec.querySelector('.kit-home-needs-head').innerText.trim(), primary: !!li.querySelector('.btn-primary'), notNow: li.querySelector('[data-put-away]')?.innerText.trim(), back: li.querySelector('.kit-put-back')?.innerText.trim() }; }, PRJ);
  ok(calm.state === 'off' && !calm.primary && calm.notNow === 'Not now' && calm.back === 'back in 3 days' && !/\d/.test(calm.head.split('\n')[0]), '★ calm: grey, no violet button, a real Not now button', calm);
  await shot('open-2-after', '.prj-page .kit-home-needs');
  const now = await page1();
  ok(now.band === 1 && now.tab === 1, '★ the tab says the same number as the band', now);
  ok(now.card === 'on' && now.chip === 'on' && !/Needs you/.test(now.words) && /Opened .*waiting for your merge/.test(now.words), '★ "Who builds what": calm chip and card, "Opened …" in the card’s line', now);
  await shot('open-2-after-picture', '.prj-page .lv-sec');
  let a = await all();
  ok(/Opened .*waiting for your merge/.test(a.line) && a.head === '' && !a.amber, '★ All projects: calm, nothing waits for you', a);
  await shot('open-2-after-all-projects', '#main .ap-now');
  g = await glanceTask();
  ok(g.task && g.task.calm === true && g.task.waits === false && g.badge === before.rail - 1, '★ the widget: not counted, no dot', g);
  await go('home'); await until('the calm row on Home', (s) => document.querySelector(s + '[data-state="off"]'), HOME); await kit.settled(page);
  ok(/Opened .*waiting for your merge/.test(await text(HOME)) && await rail() === before.rail - 1, '★ Home in Pro: calm; the rail counts one less', [await text(HOME), await rail()]);
  await shot('open-2-after-home-pro', '#view-root .hn-card');

  console.log('\n§2 new commits');
  sayGitHub(base, { head: 'b'.repeat(40) });
  await delay(5200);   // one question per pull request and five seconds
  await go('memory');
  await until('amber again', (s) => /New changes since you opened it\. You merge this one/.test(document.querySelector(s)?.innerText || ''), PRJ);
  await kit.settled(page);
  g = await glanceTask();
  ok(await page.evaluate((s) => document.querySelector(s).getAttribute('data-state'), PRJ) === 'needs-you' && g.task.waits === true && g.badge === before.rail, '★ amber again, counted, the dot is back', [await text(PRJ), g]);
  await shot('open-3-new', '.prj-page .kit-home-needs');
  const news = await page1();
  ok(news.tab === 2 && news.card === 'need' && news.chip === 'need' && /Needs you/.test(news.words), '★ tab, card and chip are amber again on news', news);

  console.log('\n§3 the code folder exists twice');
  await go('home'); await until('the row', (s) => document.querySelector(s), COPY); await kit.settled(page);
  const closed = await text(COPY);
  ok(/The code folder of project curator exists twice/.test(closed) && /Projects\/curator and ~\/old\/curator/.test(closed), '★ closed: the new words and both folders', closed);
  await shot('twice-1-closed', COPY);
  await press(COPY + ' .hn-what');
  await until('opened', (s) => document.querySelector(s + ' .hn-full-acts'), COPY); await kit.settled(page);
  const full = await page.evaluate((s) => { const li = document.querySelector(s); return { words: li.querySelector('.hn-full-body').innerText.replace(/\s+/g, ' '), acts: [...li.querySelectorAll('.hn-full-acts button')].map((x) => x.innerText.trim()), clock: li.querySelectorAll('.kit-btn-icon[data-put-away]').length, puts: li.querySelectorAll('[data-put-away]').length }; }, COPY);
  ok(/exists twice: ~\/Projects\/curator and ~\/old\/curator\./.test(full.words) && /An agent may work in the wrong one\. Keep one folder, or choose the right one in Setup\./.test(full.words) && full.acts.join() === 'Fix in Setup,Not now' && full.clock === 0 && full.puts === 1, '★ opened: in full, the fix and a real Not now beside it, no bare clock', full);
  await shot('twice-2-opened', COPY);
  const PRJCOPY = '.prj-page .kit-home-need[data-need="task:copy:0"]';
  const twiceOnPage = () => page.evaluate(() => [...document.querySelectorAll('.prj-page .kit-home-need')].filter((e) => /exists twice/.test(e.innerText)).length);
  const cut = await page.evaluate((s) => { const e = document.querySelector(s + ' .hn-small'); return e ? { over: e.scrollWidth - e.clientWidth, h: e.clientHeight } : null; }, COPY);
  // The row is open here; close it and measure the closed line.
  await press(COPY + ' .hn-what'); await until('closed again', (s) => document.querySelector(s + ' .hn-small'), COPY); await kit.settled(page);
  const line = await page.evaluate((s) => { const e = document.querySelector(s + ' .hn-small'); return { over: e.scrollWidth - e.clientWidth, text: e.innerText }; }, COPY);
  ok(line.over <= 1, '★ closed: both folders are read, nothing is cut', [line, cut]);
  await shot('twice-1-closed', COPY);
  // Not now on Home → gone on the project page; Show again there → Not now on the page → gone on Home.
  await press(COPY + ' [data-put-away]');
  await until('put off on Home', (s) => !document.querySelector(s + ':not(.hn-put-item)'), COPY);
  await go('memory'); await until('the page', (s) => document.querySelector(s), PRJ); await kit.settled(page);
  ok(await twiceOnPage() === 0, '★ put off on Home: put off on the project page', await text('.prj-page .kit-home-needs'));
  await press('.prj-page .kit-home-needs .kit-put-show button');
  await until('shown again', () => [...document.querySelectorAll('.prj-page .kit-home-need')].some((e) => /exists twice/.test(e.innerText)));
  await kit.settled(page);
  await press('.prj-page .kit-home-need[data-need="task:' + 'copy:0"] [data-put-away], .prj-page .kit-home-need[data-need*="copy:0"] [data-put-away]');
  await until('put off on the page', () => ![...document.querySelectorAll('.prj-page .kit-home-need')].some((e) => /exists twice/.test(e.innerText)));
  await go('home'); await until('Home', (s) => document.querySelector(s), HOME); await kit.settled(page);
  ok(await page.evaluate((s) => !document.querySelector(s + ':not(.hn-put-item)'), COPY), '★ put off on the project page: put off on Home', await text('#view-root .hn-card'));
  await press('#hn-more'); await press('#hn-fold .hn-put-item[data-need="left:project:work/curator"] [data-put-back]');
  await until('back on Home', (s) => document.querySelector(s + ':not(.hn-put-item)'), COPY);
  renameSync(w.copy, w.copy + '-removed');
  await go('home'); await until('Home again', (s) => document.querySelector(s), HOME);
  await until('the row gone', (s) => !document.querySelector(s), COPY, 40000);
  g = await get('/api/glance');
  ok(!g.needs.some((x) => /exists twice/.test(x.detail + x.title)), '★ the second folder removed: gone on Home and in the widget, without a reload', g.needs);
  await go('memory'); await until('the project page', (s) => document.querySelector(s), PRJ); await kit.settled(page);
  await until('no copy on the page', () => !/exists twice/.test(document.querySelector('.prj-page').innerText), null, 40000);
  ok(true, '★ and on the project page');

  console.log('\n§4 Not now on the project page');
  await shot('not-now-1-before', '.prj-page .kit-home-needs');
  await press(PRJ + ' [data-put-away]');
  await until('the row put away', (s) => !document.querySelector(s), PRJ);
  await kit.settled(page);
  await shot('not-now-2-put-away', '.prj-page .kit-home-needs');
  const off = await page1();
  ok(!/Needs you/.test(off.side), '★ and the sidebar’s mark goes with it (one reading)', off.side);
  ok(off.tab === 0 && off.card === 'on' && off.chip === 'on' && !/Needs you/.test(off.words) && /Waits for your merge/.test(off.words), '★ after Not now: no number on the tab, the card and the chip are calm', off);
  await shot('not-now-2-picture', '.prj-page .lv-sec');
  a = await all();
  ok(/Waits for your merge/.test(a.line) && a.head === '' && !a.amber, '★ All projects: calm after Not now too', a);
  g = await glanceTask();
  ok(!g.task, '★ the widget no longer lists it: no dot', g);
  await go('home'); await until('Home', () => document.querySelector('#view-root .hn-card:not([aria-busy])')); await kit.settled(page);
  await until('not on Home', (s) => !document.querySelector(s + ':not(.hn-put-item)'), HOME);
  ok(/put off/.test(await text('#hn-more')) && await rail() === (await glanceTask()).badge, '★ Home in Pro: put off too; the rail says the same number', [await text('#hn-more'), await rail()]);

  console.log('\n§5 Home in Simple, then merged');
  await kit.setUiDetail(page, false);
  await kit.goto(page, origin + '/next/');
  await page.evaluate(async () => { (await import('/next/app.js')).navigate('home'); });
  await until('Simple Home', () => document.querySelector('#view-root .hm-near .hn-card:not([aria-busy])')); await kit.settled(page);
  ok(!/waits for your merge|need your review/.test(await text('#view-root .hm-near .hn-card > .hn-list')), '★ Home in Simple: put off there too', await text('#view-root .hm-near'));
  await press('#hn-more'); await until('the fold', () => document.querySelector('#hn-fold[data-open="true"] [data-put-back]'));
  await press('#hn-fold .hn-put-item[data-need="tasks:work/curator"] [data-put-back]');
  await until('back', () => document.querySelector('.hn-need[data-need="tasks:work/curator"]:not(.hn-put-item)'));
  await kit.settled(page);
  await shot('simple-1-home', '#view-root .hm-near');
  await go('memory'); await until('the project page', (s) => document.querySelector(s + ' [data-prj-act="task-open-pr"]'), PRJ);
  await press(PRJ + ' [data-prj-act="task-open-pr"]');
  await until('calm', (s) => /Opened/.test(document.querySelector(s)?.innerText || ''), PRJ);
  await go('home'); await until('calm in Simple', () => document.querySelector('.hn-need[data-need="tasks:work/curator"][data-state="off"]')); await kit.settled(page);
  g = await glanceTask();
  ok(g.task && g.task.waits === false && await rail() === g.badge, '★ Home in Simple: calm and not counted', [g, await rail()]);
  await shot('simple-2-home-opened', '#view-root .hm-near');
  sayGitHub(base, { merged: true });
  await delay(5200);
  await go('memory');
  await until('gone', (s) => !!document.querySelector('.prj-page') && !document.querySelector(s), PRJ);
  await delay(800);
  g = await glanceTask();
  ok(!g.task, '★ merged: gone from the widget, looking only at the project page', g);
  await until('the rail', (n) => Number(document.querySelector('#rail .rail-btn[data-view="home"] .rail-need')?.textContent.replace(/\D/g, '') || 0) === n, g.badge);
  ok(true, '★ and the rail');

  ok(bad.length === 0, 'no console error, exception or failed request', bad.slice(0, 5));
} catch (err) {
  failed++;
  console.log('  ✗ ' + (err && err.stack || err));
} finally {
  if (b) await b.close();
  child.kill();
  await delay(300);
  rmSync(base, { recursive: true, force: true });
}
console.log(`\ne2e-messages: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
