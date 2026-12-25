#!/usr/bin/env node
/**
 * e2e-handoff-days.mjs — OLDER HANDOFFS CAN BE READ (LIVE_LOCAL; v4.24.1), in a real browser.
 *
 * The app over an invented world: 40 saves of one agent and 3 of another in a project, a Backup history of its own (a
 * local git folder) that holds some of the texts. Real pointer presses, real keys.
 *
 *   · Pro: a circle opens its day; the days, the list, the text; ‹ › and the strip; ↑ ↓ ← → / Esc; × gives the focus back
 *   · a text of the backup, a headline alone and the way to the next one; the whole text and its parts
 *   · the search: marked, over all days, an empty answer, Esc clears it and only then closes
 *   · Simple: the same view from "All handoffs", with Earlier work at its foot
 *   · nothing is asked before the press
 *   · 1440, 900 and 375 px, light and dark: nothing cut off sideways
 *
 *   node scripts/e2e-handoff-days.mjs [--shots <dir>]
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
import { writePair, writeDomain, HERE, HOUR } from './test-helpers/work-world.mjs';
import { SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';   // no request leaves, no Finder

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : '')); } };
if (!findBrowser()) { console.log('⊘ e2e-handoff-days: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-days-'));
const ud = path.join(base, 'ud'), domains = path.join(base, 'domains'), home = path.join(base, 'home'), gitDir = path.join(base, 'knowledge-git');
for (const d of [ud, domains, home]) mkdirSync(d, { recursive: true });
writeFileSync(path.join(ud, '.curator-install-id'), 'aa11bb\n'); writeFileSync(path.join(ud, '.curator-machine-id'), HERE + '\n');
const config = (level) => writeFileSync(path.join(ud, '.curator-config.json'), JSON.stringify({ uiDetail: level, computerName: 'Studio Mac' }), { mode: 0o600 });
config('pro');
const D = 'projects', P = 'exhibit-site';
writeDomain(domains, D, [P, 'empty-one']);
const g = (a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '--git-dir=' + gitDir, '--work-tree=' + domains, ...a], { cwd: domains, stdio: 'ignore' });
execFileSync('git', ['--git-dir=' + gitDir, 'init', '-q', '-b', 'main']);
// Four saves a day for ten days, until yesterday; a backup after some of them.
const now = Date.now(); const noon = (back) => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, 12).getTime(); };
const mine = [];
for (let i = 0; i < 40; i++) {
  const back = 10 - Math.floor(i / 4);
  mine.push({ at: noon(back) + (i % 4) * HOUR, model: 'Opus 5.6', headline: `Part ${i} of the opening week is written and read once more by the curators, the pictures come next`, body: `The kiosk holds part ${i}.${i === 6 ? ' The lighthouse picture is licensed.' : ''}\n\n${'A longer paragraph about the captions, the wall panel and the printer. '.repeat(12)}\n\n## Next steps\n1. Part ${i + 1}\n2. Ask about the printer\n\n## Traps and dead ends\n- The old cable` });
  writePair(domains, { domain: D, project: P, scope: 'claude-code', machine: HERE, saves: mine });
  if ([6, 7, 21, 35, 38].includes(i)) { g(['add', '-A']); g(['commit', '-q', '-m', 'Backup ' + i]); }
}
writePair(domains, { domain: D, project: P, scope: 'codex', machine: HERE, saves: [3, 2, 1].map((b) => ({ at: noon(b) + 5 * HOUR, headline: 'Codex checked the page of day ' + b, body: 'Checked ' + b })) });
writePair(domains, { domain: D, project: P, scope: 'older-name', machine: HERE, saves: [{ at: noon(9) + 30 * 60000, harness: 'claude-code', headline: 'An older piece of work', body: 'Old' }] });
writeFileSync(path.join(ud, '.sync-config.json'), JSON.stringify({ repoUrl: 'https://github.com/example/no-such-brain.git', token: '', gitDir }), { mode: 0o600 });

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env, PORT: String(port), CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: ud, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_SETUP_HOME: home, CURATOR_TEST_INSTALL_HOME: home, HOME: home, DOTENV_CONFIG_PATH: path.join(base, 'none') };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
const child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'ignore', 'pipe'] });
let log = ''; child.stderr.on('data', (d) => { log += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

let browser = null; let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  const until = async (label, fn, arg, ms = 15000) => { for (const t0 = Date.now(); ;) { let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label); await delay(80); } };
  const press = async (sel) => {
    await until(sel, (x) => !!document.querySelector(x), sel);
    let last = null;
    for (let i = 0; i < 50; i++) {
      const p = await page.evaluate((x) => { const el = document.querySelector(x); if (!el) return null; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const h = document.elementFromPoint(cx, cy); return { x: cx, y: cy, ok: !!h && (h === el || el.contains(h)), hit: h && h.outerHTML.slice(0, 80) }; }, sel);
      if (p && last && p.ok && Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); await page.click(p.x, p.y); return; }
      last = p; await delay(60);
    }
    throw new Error('press refused (covered or missing): ' + sel + ' ' + JSON.stringify(last));
  };
  const KEYS = { ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, Escape: 27, '/': 191 };
  const key = async (k) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k === '/' ? 'Slash' : k, windowsVirtualKeyCode: KEYS[k] }); await delay(80); };
  const typeIn = (t) => page.send('Input.insertText', { text: t });
  const seen = () => page.evaluate(() => {
    const h = document.querySelector('#reader-root .reader-scrim:not(.reader-closing) .hd'); if (!h) return null;
    const on = h.querySelector('[data-hd-item][aria-selected="true"]');
    return { day: h.querySelector('.hd-title').textContent, sub: h.querySelector('.hd-sub').textContent, rows: [...h.querySelectorAll('[role="option"] b')].map((r) => r.textContent.slice(0, 12)), on: on && on.textContent, line: (h.querySelector('.hd-line') || {}).textContent, text: h.querySelector('.hd-text').textContent, foot: h.querySelector('.hd-foot').textContent, focus: document.activeElement.className + '#' + document.activeElement.id, marks: h.querySelectorAll('mark').length };
  });
  const closed = () => until('the view to close', () => !document.querySelector('#reader-root .reader-scrim:not(.reader-closing)'));
  const focusId = () => page.evaluate(() => (document.activeElement === document.body ? 'BODY' : document.activeElement.id));
  const row = () => until('the rows', () => !!document.querySelector('.hd-item') && !!document.querySelector('.hd-line'));
  const shot = async (name) => { if (!SHOTS) return; await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast').forEach((t) => { t.style.display = 'none'; })); await delay(300); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const wide = () => page.evaluate(() => { const p = document.querySelector('.reader-panel-day'); const b = p.getBoundingClientRect(); return { doc: document.scrollingElement.scrollWidth - innerWidth, out: [...p.querySelectorAll('*')].filter((e) => { if (e.closest('.hd-days') && !e.matches('.hd-days')) return false;   /* the days scroll in their own place */ const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > b.right + 1 || r.left < b.left - 1) && !e.closest('.visually-hidden, svg, [hidden]'); }).slice(0, 4).map((e) => e.className || e.tagName) }; });
  const fits = async (name) => { const x = await wide(); step(name, x.doc <= 1 && !x.out.length, x); };
  const openProject = async (pro) => {
    config(pro ? 'pro' : 'simple');
    await page.navigate(origin + '/api/version');
    await page.evaluate((v) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'memory'); localStorage.setItem('curator-next-pro', v); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, pro ? 'on' : 'off');
    await page.navigate(origin);
    const title = () => /exhibit-site/.test((document.querySelector('.prj-page h1') || {}).textContent || '');
    await until('the list of projects', () => [...document.querySelectorAll('button')].some((b) => /exhibit-site/.test(b.textContent)), null, 30000);
    await delay(500);
    if (!(await page.evaluate(title))) {
      const p = await page.evaluate(() => { const el = [...document.querySelectorAll('button')].find((b) => /^\s*exhibit-site/.test(b.textContent)); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + 30, y: r.top + r.height / 2 }; });
      if (p) await page.click(p.x, p.y);
    }
    await until('the project', () => /exhibit-site/.test((document.querySelector('.prj-page h1') || {}).textContent || '') && !!document.querySelector('#prj-history-open'), null, 30000);
    await delay(600);
  };
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__asked = []; const f0 = window.fetch; window.fetch = function (u) { const w = String((u && u.url) || u); window.__asked.push(w); const s = window.__slow; return s && w.includes(s[0]) ? new Promise((r) => setTimeout(r, s[1])).then(() => f0.apply(this, arguments)) : f0.apply(this, arguments); };' });

  await page.setViewport(1440, 900, 1);
  await openProject(true);
  step('★ nothing of the older handoffs is asked before a press', !(await page.evaluate(() => window.__asked.some((u) => /handoff-(days|text|search)/.test(u)))));
  await until('the circles', () => document.querySelectorAll('.pp-dot').length >= 3);
  await shot('project-pro');
  const dot = await page.evaluate(() => { const l = [...document.querySelectorAll('.pp-lane')].find((x) => /Claude/.test(x.textContent)); return '#' + l.querySelectorAll('.pp-dot')[2].id; });
  await press(dot); await row();
  await until('its text', () => !!document.querySelector('.hd-body .kit-drawer-card, .hd-bare'));
  let s = await seen();
  step('★ a circle opens its day, on that agent’s newest handoff', /^Part /.test(s.line) && s.rows.length >= 4, s);
  step('the focus is on the chosen row', /hd-item/.test(s.focus), s.focus);
  await until('the size line', () => !!document.querySelector('.hd-who'));
  step('★ opened from a project, Pro says the handoff’s size', / · [\d.,]+ (bytes?|KB|MB)$/.test((await page.evaluate(() => document.querySelector('.hd-who').textContent)).trim()), await page.evaluate(() => document.querySelector('.hd-who').textContent));
  await shot('day-pro');
  const first = s.line;
  await key('ArrowDown'); s = await seen();
  step('★ ↓ reads the one before', s.line !== first && /hd-item/.test(s.focus), s.line);
  await key('ArrowUp'); s = await seen();
  step('↑ comes back', s.line === first);
  const day = s.day;
  await key('ArrowLeft'); await until('another day', (d) => document.querySelector('.hd-title').textContent !== d, day); s = await seen();
  step('★ ← is the day before', s.day !== day && s.rows.length >= 3, s);
  await press('#hd-on'); await until('back', (d) => document.querySelector('.hd-title').textContent === d, day); await delay(80);
  step('› is the next day, and keeps the focus', (await focusId()) === 'hd-on', await focusId());
  await press('.hd-day[data-hd-day]'); await until('the first day', (d) => document.querySelector('.hd-title').textContent !== d, day); s = await seen();
  step('★ a day of the strip opens it', s.day !== day && !/undefined|NaN/.test(s.sub + s.day), [s.day, s.sub]);
  await fits('nothing sticks out at 1440');

  const strip = () => page.evaluate(() => { const b = document.querySelector('.hd-days'); const on = b.querySelector('.is-current').getBoundingClientRect(); const a = b.getBoundingClientRect(); return { n: b.children.length, said: document.querySelector('.hd-foot').innerText, on: (document.querySelector('.hd-range [aria-checked="true"]') || {}).textContent, seen: on.left >= a.left - 1 && on.right <= a.right + 1 }; });
  let r = await strip(); step('★ 7 days, 30 days, All stand beside the days, 30 days chosen', r.n === 30 && r.on === '30 days' && r.seen && /44 handoffs in the last 30 days = \d+ in full \+ \d+ headline only/.test(r.said), r);
  const dayNow = (await seen()).day;
  await press('.hd-range [data-kit-seg="7"]'); await delay(120); r = await strip(); step('★ 7 days, and the sum at the foot follows', r.n === 7 && / days = \d+ in full/.test(r.said) && /(last|these) 7 days/.test(r.said) && r.on === '7 days' && r.seen && (await seen()).day === dayNow, r);
  await key('ArrowRight'); await key('ArrowRight'); r = await strip(); step('★ by its own arrows to All: only days with a handoff, the day stays', r.on === 'All' && r.n >= 10 && r.n < 30 && r.seen && (await seen()).day === dayNow, r);
  await shot('day-all'); await press('.hd-range [data-kit-seg="30"]'); await delay(100);
  await key('/'); step('/ goes to the search', (await focusId()) === 'hd-q');
  await typeIn('lighthouse');
  await until('the search', () => /1 handoff/.test((document.querySelector('.hd-count') || {}).textContent || ''));
  await until('its text', () => !!document.querySelector('.hd-body mark'));
  s = await seen();
  step('★ the search finds a word in a text that only the backup has, and marks it', s.rows.length === 1 && /from your backup/.test(s.on) && s.marks >= 2, s);
  await until('its day', () => (document.querySelector('.hd-day.is-current') || {}).getAttribute?.('data-hd-day') !== document.querySelector('.hd-day[data-hd-day]').getAttribute('data-hd-day'));
  step('…and the days on top follow what was found', true);
  await shot('search-pro');
  await page.evaluate(() => { document.getElementById('hd-q').select(); }); await typeIn('no such word');
  await until('nothing found', () => /No handoff has/.test(document.querySelector('.hd-list').textContent));
  step('nothing found is said', /only the headline is searched/.test(await page.evaluate(() => document.querySelector('.hd-list').textContent)));
  await key('Escape'); await until('the day again', () => !document.querySelector('.hd-count') && document.getElementById('hd-q').value === '' && document.querySelectorAll('.hd [role="option"]').length > 1);
  step('★ Esc clears the search first, the view stays', !!(await seen()));

  for (let i = 0; i < 12 && !(await page.evaluate(() => !!document.querySelector('.hd-item.is-bare'))); i++) { await key('ArrowRight'); await delay(250); }
  await press('.hd-item.is-bare'); await until('no text', () => /Only the headline was kept/.test(document.querySelector('.hd-text').textContent));
  s = await seen(); const bare = s.line;
  await shot('headline-only');
  await press('#hd-next'); await until('the next one', (b) => { const l = document.querySelector('.hd-line'); return l && l.textContent !== b; }, bare);
  step('★ without a text the view says so and leads to the next one', true);
  await press('#hd-latest'); await until('the latest', () => /the latest/.test((document.querySelector('.hd-tag') || {}).textContent || ''));
  step('the latest handoff is one press away, with Continue…', await page.evaluate(() => !!document.querySelector('#hd-continue')));
  await press('#hd-whole'); await delay(100); s = await seen();
  step('the whole text, word for word', /Back to its parts/.test(s.text) && /Where things stand/.test(s.text), s.text.slice(0, 300));
  await press('#hd-older'); await until('earlier work', () => /Earlier work/.test((document.querySelector('#reader-root #kit-drawer-title') || {}).textContent || ''));
  step('★ Earlier work is still there, in its own panel', await page.evaluate(() => !document.querySelector('.reader-panel-day')));
  await press('#reader-root [data-prj-act="panel-back"]'); await row();
  await key('Escape'); await closed();
  step('Esc closes it, the focus is not lost', (await focusId()) !== 'BODY', await focusId());
  await press(dot); await row(); await press('#reader-close-btn'); await closed(); await delay(80);
  step('★ × gives the focus back to the circle that was pressed', '#' + (await focusId()) === dot, await focusId());

  for (const [w, h] of [[900, 800], [375, 740]]) {
    await page.setViewport(w, h, 1); await delay(250);
    await press('#prj-history-open'); await until('open', () => !!document.querySelector('.hd-item')); await delay(300);
    await fits('nothing sticks out at ' + w);
    const wide = await page.evaluate(() => { const r = document.querySelector('.reader-panel-day').getBoundingClientRect(); const x = document.elementFromPoint(r.left + 12, r.top + 200); return { w: Math.round(r.width), top: !!(x && x.closest('.reader-panel-day')) }; });
    step('★ it takes the window at ' + w + ', over the list of projects', wide.w === (w === 900 ? 855 : 375) && wide.top, JSON.stringify(wide));
    { const x = await strip(); step('the chosen day and the three choices are in sight at ' + w, x.seen && x.n === 30, x); }
    if (w === 900) { const cut = await page.evaluate(() => { const b = document.querySelector('.hd-days').getBoundingClientRect(); return [...document.querySelectorAll('.hd-day span:last-child')].map((x) => { const r = x.getBoundingClientRect(); return r.left < b.left - 0.5 && r.right > b.left + 0.5 ? x.textContent : null; }).filter(Boolean); }); step('★ no day is cut at the start of the strip at 900', !cut.length, cut); }
    await shot('day-' + w);
    if (w === 375) {
      await press('.hd-list [role="option"][tabindex="-1"]'); await until('the text', () => { const t = document.querySelector('.hd-text'); return t && getComputedStyle(t).display !== 'none' && !!document.querySelector('.hd-line'); });
      step('on a phone the text takes the room', await page.evaluate(() => getComputedStyle(document.querySelector('.hd-list')).display === 'none'));
      await fits('…and nothing sticks out');
      await shot('text-375');
      await press('#hd-list-back'); await delay(80); step('…and the list is one press back', await page.evaluate(() => getComputedStyle(document.querySelector('.hd-list')).display !== 'none'));
    }
    await key('Escape'); await closed();
  }

  await page.setViewport(1440, 900, 1);
  await openProject(false);
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  await press('#prj-history-open'); await row();
  await until('earlier work', () => !!document.querySelector('#hd-older')).catch(() => null);
  s = await seen();
  step('★ Simple: the same view, with how many there are and Earlier work at its foot', /44 handoffs in the last 30 days/.test(s.foot) && /Earlier work \(1\)/.test(s.foot), s.foot);
  await shot('day-simple-light');
  await key('Escape'); await closed();
  step('and the focus is back on All handoffs', (await focusId()) === 'prj-history-open', await focusId());

  // What comes late, or while something changes, never undoes a press (v4.24.1, second reader).
  const title = () => page.evaluate(() => document.querySelector('.hd-title').textContent);
  const slow = (v) => page.evaluate((x) => { window.__slow = x; }, v);
  const other = '.hd-day[data-hd-day]:not(.is-current)';
  const find = async (t) => { await key('/'); await page.evaluate(() => { document.getElementById('hd-q').select(); }); await typeIn(t); };
  await press('#prj-history-open'); await row();
  await find('Part'); await until('found', () => !!document.querySelector('.hd-count'));
  await press(other); await until('the day', () => !document.querySelector('.hd-count')); await delay(200);
  await key('Escape'); await delay(400);
  step('★ after a search and a day, one Esc closes', (await seen()) === null);
  if (await seen()) { await key('Escape'); await closed(); }
  await press('#prj-history-open'); await row();
  await slow(['handoff-search', 900]); await find('Part'); await delay(450);
  await press(other); await delay(1300); await slow(null);
  step('★ a search that answers after a day was pressed does not come back', await page.evaluate(() => !document.querySelector('.hd-count')));
  await key('Escape'); await delay(400); if (await seen()) { await key('Escape'); } await closed();
  await press('#prj-history-open'); await row(); await delay(200);
  const was = await title();
  await slow(['handoff-days', 500]); await press('#hd-back'); await delay(100);
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('curator:changed', { detail: {} }))); await delay(1400); await slow(null);
  step('★ something changed while a day was being read: the day that was pressed opens', (await title()) !== was, await title());
  { const id = await page.evaluate((x) => { const l = [...document.querySelectorAll(x)]; const b = l[l.length - 2]; b.focus(); b.click(); return b.getAttribute('data-hd-day'); }, other); await until('that day', (d) => (document.querySelector('.hd-day.is-current') || { getAttribute() {} }).getAttribute('data-hd-day') === d, id); await delay(100);
    step('★ a day pressed keeps the focus', (await page.evaluate(() => document.activeElement.getAttribute('data-hd-day'))) === id, await focusId()); }
  await key('Escape'); await closed();
  await page.setViewport(700, 740, 1); await delay(250);
  await press('#prj-history-open'); await row(); await delay(200);
  { const o = await page.evaluate(() => { const b = document.querySelector('.hd-days'); const max = b.scrollWidth - b.clientWidth; b.scrollLeft = 0; return max; });
    await key('ArrowDown'); await delay(200);
    step('★ the days one scrolled to stay when another handoff is chosen', o > 40 && (await page.evaluate(() => document.querySelector('.hd-days').scrollLeft)) === 0, o); }
  await key('Escape'); await closed();
  await page.setViewport(1440, 420, 1); await delay(250);
  await press('#prj-history-open'); await row(); await press('#hd-latest').catch(() => null); await until('the latest', () => !!document.querySelector('#hd-continue'));
  await key('ArrowDown'); await key('ArrowUp'); await key('ArrowDown'); await delay(150);
  writePair(domains, { domain: D, project: P, scope: 'codex', machine: HERE, saves: [3, 2, 1].map((b) => ({ at: noon(b) + 5 * HOUR, headline: 'Codex checked the page of day ' + b, body: 'Checked ' + b })).concat({ at: Date.now() - 1000, headline: 'Codex saved again', body: 'Again. '.repeat(400) }) });
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await until('the new save', () => /45 handoffs/.test(document.querySelector('.hd-foot').textContent));
  await key('ArrowUp'); await until('its text', () => !!document.querySelector('.hd-who'));
  step('★ a newer handoff came: the one read before is no more “the latest”', await page.evaluate(() => !document.querySelector('#hd-continue') && !/the latest/.test(document.querySelector('.hd-who').textContent)), (await seen()).text.slice(0, 200));
  await press('#hd-latest'); await until('the latest', () => !!document.querySelector('#hd-continue')); await delay(100);
  await page.evaluate(() => { document.querySelector('.hd-text').scrollTop = 60; });
  mine.push({ at: Date.now() - 500, headline: 'One more', body: 'x' }); writePair(domains, { domain: D, project: P, scope: 'claude-code', machine: HERE, saves: mine });
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await until('the new save', () => /46 handoffs/.test(document.querySelector('.hd-foot').textContent)); await until('its text again', () => !!document.querySelector('.hd-who') && !document.querySelector('#hd-continue')); await delay(100);
  // The line over the text changes its height, and the browser keeps the words in place: a few pixels, never the top.
  step('★ …and the text one is reading stays where it is', Math.abs((await page.evaluate(() => document.querySelector('.hd-text').scrollTop)) - 60) <= 15, await page.evaluate(() => document.querySelector('.hd-text').scrollTop));
  await key('Escape'); await closed();
  step('no error on the server', !/Error|error:/.test(log), log.slice(-400));
} catch (e) { step('the run', false, e.stack || String(e)); console.log(log.slice(-600)); } finally {
  try { if (conn) conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  child.kill(); await delay(200); rmSync(base, { recursive: true, force: true });
}
console.log(`\ne2e-handoff-days: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
