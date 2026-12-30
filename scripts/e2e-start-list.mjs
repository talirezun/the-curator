#!/usr/bin/env node
/**
 * e2e-start-list.mjs: the page of one start list in a real browser, with real pointer presses (v4.26.0, stage 3).
 *
 *   Home's row leads there · nothing is cut · Enter right after opening starts nothing · the press comes alive after the time to read
 *   a list that changes in the moment of the press starts nothing and says what is new · "I have seen it" · the steps · Undo
 *   two lists against each other · stopped halfway · started on another computer · a project's own way back to the page
 *
 * The routes are answered by test-helpers/start-stand-in.mjs; the rest is the real app. Offline, invented data. SHOTS=<dir> keeps pictures.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as kit from './test-helpers/press-kit.mjs';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 900)}`}`); } };
if (!kit.findBrowser()) { log('⊘ e2e-start-list: no browser found, skipped.'); process.exit(0); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let b = null, srv = null;
try {
  b = await kit.openBrowser();
  const dir = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-start-'))); const ud = path.join(dir, 'ud'), domains = path.join(dir, 'domains'), home = path.join(dir, 'home');
  for (const d of [ud, domains, home]) mkdirSync(d, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home, CURATOR_TEST_USER_DATA_DIR: ud, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_NO_OPEN: '1', CURATOR_TEST_INSTALL_HOME: home, CURATOR_TEST_SETUP_HOME: home, DOTENV_CONFIG_PATH: path.join(dir, 'none'), START_STAND_IN: '1' };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
  writeFileSync(path.join(ud, '.curator-config.json'), JSON.stringify({ computerName: 'Studio Mac' }), { mode: 0o600 });
  // Two projects of the person's own, made by the app's own store.
  await new Promise((res, rej) => { const c = spawn(process.execPath, ['--input-type=module', '-e', `import * as WS from ${JSON.stringify(path.join(REPO, 'src/brain/working-state.js'))}; import * as F from ${JSON.stringify(path.join(REPO, 'src/brain/files.js'))};
    for (const [d, p] of [['home', 'holiday-flat'], ['balcony-garden', 'herb-shelf']]) { await F.createDomain(d, d, '', 'generic'); await WS.createProject(d, p, {}); await WS.saveWorkingState(d, { project: p, scope: 'claude-code', harness: 'Claude Code', headline: 'The first step stands', nowState: 'It stands.', nextSteps: ['Go on'] }); }`], { cwd: REPO, env: { ...env, START_STAND_IN: '' }, stdio: ['ignore', 'ignore', 'inherit'] }); c.on('exit', (x) => (x ? rej(new Error('the world could not be made')) : res())); });
  const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  srv = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/start-stand-in.mjs'), 'src/server.js'], { cwd: REPO, env: { ...env, PORT: String(port) }, stdio: 'ignore' }); process.on('exit', () => srv.kill('SIGKILL'));
  const origin = `http://localhost:${port}`; for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await wait(200); }
  const page = await kit.makePage(b.conn); page.origin = origin;
  const scene = (o) => fetch(origin + '/api/start-scene', { method: 'POST', body: JSON.stringify(o) }); const seen = async () => (await fetch(origin + '/api/start-scene')).json();
  const A = 'aaaaaaaaaaaa', B = 'bbbbbbbbbbbb';
  const text = (sel) => page.evaluate((q) => { const e = document.querySelector(q); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
  const press = async (sel) => { await kit.settled(page); await kit.pressSel(page, sel); };
  const until = async (fn, ms = 9000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await wait(100); } return false; };
  const yes = () => page.evaluate(() => { const e = document.getElementById('st-yes'); if (!e) return null; const r = e.getBoundingClientRect(); return { off: e.disabled, focus: document.activeElement === e, y: Math.round(r.top), x: Math.round(r.left) }; });
  const goHome = async ({ pro = false, width = 1440, height = 1000, theme = 'dark' } = {}) => {
    await page.setViewport(width, height); await kit.goto(page, origin + '/api/version');
    await page.evaluate((t) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', t); localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, theme);
    await kit.goto(page, origin); await kit.setUiDetail(page, pro); await kit.reload(page); await kit.settled(page); await until(() => page.evaluate(() => !!document.querySelector('.hn-need, [data-hm-clear]')));
    await kit.settled(page);
  };
  const LOOK = '#view-root .hn-need [data-hm-act="start"]';
  const openList = async (o) => { await goHome(o); await press(LOOK); await until(() => page.evaluate(() => !!document.querySelector('.st-page h1'))); };
  const shot = async (name) => { if (!process.env.SHOTS) return; await page.evaluate(() => document.querySelectorAll('.cur-toast, #model-retirement-banner').forEach((x) => x.remove())); writeFileSync(path.join(process.env.SHOTS, name + '.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  /** Cut or sticking out: nothing on the page may be. */
  const cut = () => page.evaluate(() => { const m = document.getElementById('main').getBoundingClientRect(); return [...document.querySelectorAll('.st-page *')].filter((e) => { if (e.closest('svg, .visually-hidden')) return false; const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width && (r.right > m.right + 1 || (e.scrollWidth > e.clientWidth + 1 && s.overflowX === 'hidden') || (e.scrollHeight > e.clientHeight + 1 && s.overflowY === 'hidden' && !e.matches('.kit-ho, .su-list'))); }).map((e) => e.className || e.tagName).slice(0, 5); });

  log('\nHome, and Enter right after opening');
  await scene({ lists: [{ id: A, scene: 'ready' }] }); await goHome(); await shot('list-home-1440-dark');
  ok(/yoga-booking waits for your yes Claude’s list is ready Look/.test(await text('#view-root .hn-need')), 'Home has one row', await text('#view-root .hn-need'));
  await press(LOOK); await until(() => page.evaluate(() => !!document.querySelector('.st-page h1')));
  const t0 = Date.now(); let y = await yes();
  ok(y && y.off && !y.focus, 'on opening the press is pale and has no focus', y);
  for (let i = 0; i < 3; i++) { await kit.key(page, 'Enter'); await kit.key(page, 'Space'); await wait(120); }
  ok((await seen()).starts === 0 && !(await seen()).log.some((l) => /press$/.test(l[1])), 'Enter and Space right after opening start nothing', await seen());
  ok(await until(async () => (await yes()).off === false) && Date.now() - t0 >= 1700, 'it comes alive after the time to read', Date.now() - t0);
  y = await yes(); await kit.key(page, 'Enter'); await wait(300);
  ok(!y.focus && (await seen()).starts === 0, 'alive, it still has no focus: Enter starts nothing', y);
  const t = await text('.st-page');
  const WORDS = ['Waits for your yes The Curator has made nothing yet.', 'yoga-studio a new brain', 'the project in it', 'in /Users/ana/Projects', 'Private repository on GitHub, by Claude', 'Codex gets connected: it can read and write all your brains', 'The usual instructions for agents, in the folder', 'Claude plans · this computer', '“A page where people book a yoga class.”', 'Sent as Claude, 00:01', 'Antigravitychecks · this computer', 'Codexbuilds · this computer next Show the classes then Book a place then Send an e-mail after booking', 'Youmerge', 'They are told: at most 2 at once · Claude may start Antigravity', 'The tasks are Claude’s words. Later ones need no new yes', 'Sign in to Codex', 'Claude’s note: “E-mail password”', 'The agents are told to ask you first', 'Costs extra', 'Goes public', 'Merging', 'Someone new', 'An agreement, not a lock. Your plans’ credits are used without asking.', 'No, or something else? Tell Claude.', 'You can undo it later, but the folder, the repository and anything backed up stay.'];
  ok(WORDS.every((w) => t.includes(w)), 'the words of the picture', WORDS.filter((w) => !t.includes(w)));
  ok((await page.evaluate(() => document.querySelectorAll('.st-page [data-pn-flow] path').length)) === 3, 'three lines, one to each box');
  ok(!(await cut()).length, 'nothing is cut', await cut());
  ok((await page.evaluate(() => document.querySelectorAll('#sidebar [data-start-id][aria-current]').length)) === 1, 'it stands among the projects');
  await shot('list-6-1440-dark');
  await press('#st-show'); await wait(400); ok(/get_project_context/.test(await text('#reader-root')), 'Show opens the whole instructions', (await text('#reader-root')).slice(0, 200)); await shot('list-show-1440-dark'); await press('#reader-root [aria-label*="Close"]');

  log('\nA change in the moment of the press');
  await scene({ lists: [{ id: A, scene: 'ready' }], changeAtPress: 'changed' }); await openList(); await until(async () => (await yes()).off === false);
  await press('#st-yes'); await until(async () => /Changed after you looked/.test(await text('.st-page')));
  let w = await seen(); ok(w.starts === 0, 'nothing starts', w);
  ok(/Yes, start New: “Cancel a booking” I have seen it$/.test(await text('.st-go')) && (await yes()).off, 'the press is pale, the new thing stands beside it', await text('.st-go'));
  ok(/then Cancel a booking New/.test(await text('.lv-bs')), 'and is marked in its place', await text('.lv-bs'));
  await wait(700); await kit.settled(page); await shot('list-6b-1440-dark'); ok(!(await cut()).length, 'nothing is cut', await cut());
  const before = await yes(); await press('#st-seen'); const t1 = Date.now(); await wait(900); const mid = await yes();
  ok(mid.off && !mid.focus && mid.y === before.y && mid.x === before.x, 'after “I have seen it” it waits, in its place, without the focus', [before, mid]);
  ok(await until(async () => (await yes()).off === false) && Date.now() - t1 >= 1700, 'and comes back after 2 seconds', Date.now() - t1);

  log('\nA change while the pointer rests on the press');
  await scene({ lists: [{ id: A, scene: 'ready' }] }); await openList({ height: 700 }); await until(async () => (await yes()).off === false);
  await page.evaluate(() => { document.getElementById('st-yes').scrollIntoView({ block: 'center' }); }); await kit.settled(page); const p0 = await yes();
  await scene({ lists: [{ id: A, scene: 'changed' }] }); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await until(async () => (await yes()).off);
  const p1 = await yes(); ok(Math.abs(p1.y - p0.y) <= 1, 'the press stands where it stood', [p0, p1]);
  await page.evaluate(() => { const r = document.getElementById('st-yes').getBoundingClientRect(); window.__at = [r.left + 20, r.top + 10]; }); const [px, py] = await page.evaluate(() => window.__at); await kit.pressPoint(page, px, py); await wait(300);
  ok((await seen()).starts === 0, 'a press on it starts nothing');

  log('\nThe normal way');
  await scene({ lists: [{ id: A, scene: 'ready' }], stepMs: 500 }); await openList(); await until(async () => (await yes()).off === false); await press('#st-yes');
  ok(await until(() => page.evaluate(() => !!document.querySelector('.st-run .kl-layer.is-doing'))), 'the steps go'); await wait(1200); await shot('list-running-1440-dark');
  ok(!(await yes()), 'the press is gone while it runs');
  ok(await until(async () => /Started at 00:02 on Studio Mac/.test(await text('.st-page'))), 'it says when and where it was started', await text('.st-status'));
  w = await seen(); const pressed = w.log.filter((l) => /press$/.test(l[1])); ok(w.starts === 1 && pressed.length === 1 && Object.keys(pressed[0][2]).join() === 'ticket', 'started once; the press sends only its ticket', w.log);
  await kit.settled(page); await shot('list-7-1440-dark'); const d = await text('.st-page');
  ok(['Continue…', 'Setup for this project', 'Needs you 1 needs you Sign in to Codex Show me', 'Claude makes it next', 'Codex is connected', 'Claude plans · 0 of 3 merged', 'Sign in first', 'Ready to start'].every((x) => d.includes(x)), 'the words of picture 7', d);
  ok((await page.evaluate(() => [...document.querySelectorAll('.st-page .rd-tile')].map((e) => !!e.querySelector('.kit-mk-ready')).join())) === 'true,true,true,false', 'a tick only at what The Curator made, never at the repository');
  ok(!(await cut()).length, 'nothing is cut', await cut());
  await press('#st-sign-codex'); await wait(300); await press('#st-sign-done'); await wait(300);
  ok(!/Needs you/.test(await text('.st-page')) && !/Sign in first/.test(await text('.st-page')), 'Done takes the row away, without a tick');

  log('\nUndo');
  await press('#st-undo'); ok(await until(async () => /yoga-studio goes to the Trash/.test(await text('.cfd-card'))), 'Undo says first what goes and what stays', await text('.cfd-card')); await shot('list-undo-1440-dark');
  await press('.cfd-confirm'); ok(await until(async () => /Undone yoga-studio is in the Trash; the folder stays\./.test(await text('.st-page'))), 'undone, and what stays', await text('.st-status')); await kit.settled(page); await shot('list-undone-1440-dark');
  ok(!(await page.evaluate(() => !!document.querySelector('.st-page .kit-mk-ready'))) && !(await yes()), 'no tick and no press is left');

  log('\nTwo lists');
  await scene({ lists: [{ id: A, scene: 'two-lists' }, { id: B, scene: 'two-lists', over: { sentAs: { id: 'codex', name: 'Codex' } } }] }); await openList();
  ok(!(await yes()) && (await page.evaluate(() => document.querySelectorAll('.st-page [data-st-act="away"]').length)) === 2, 'no press, and Put away at each', await text('.kit-home-needs')); await shot('list-two-1440-dark');
  await press('#st-away-' + B); ok(await until(async () => { const v = await yes(); return !!v && v.off === false; }), 'with one put away the other can start'); ok((await seen()).starts === 0, 'and nothing has started');
  await press('.st-page [data-start-menu]'); await wait(400); await page.evaluate(() => { const o = [...document.querySelectorAll('[role="option"]')].find((x) => /Put away/.test(x.textContent)); if (o) o.id = 'e2e-away'; }); await press('#e2e-away');
  ok(await until(async () => /Put away The Curator has made nothing\./.test(await text('.st-page'))), 'the quiet Put away in the menu', await text('.st-status'));

  log('\nStopped halfway, elsewhere, the other states');
  await scene({ lists: [{ id: A, scene: 'ready' }], stopAt: 3, stepMs: 100 }); await openList(); await until(async () => (await yes()).off === false); await press('#st-yes');
  ok(await until(async () => /Stopped halfway/.test(await text('.st-page')) && /Finish/.test(await text('.kit-home-needs'))), 'stopped halfway: Finish and Undo', await text('.st-page')); await kit.settled(page); await shot('list-halfway-1440-dark');
  await press('#st-finish'); ok(await until(async () => /Started at/.test(await text('.st-page'))), 'Finish makes the rest');
  await scene({ lists: [], elsewhere: [{ brain: 'home', project: 'holiday-flat', version: 1, computer: 'Travel MacBook', at: new Date(new Date().setHours(0, 1, 0, 0)).toISOString() }] }); await goHome();
  ok(/Started on Travel MacBook at 00:01 holiday-flat in home Open/.test(await text('#view-root')), 'started on another computer: a row on Home', await text('#view-root .hn-need')); await press('#view-root [data-hm-act="started"]'); await until(async () => /holiday-flat/.test(await text('.prj-page h1')));
  ok((await seen()).log.some((l) => l[1] === '/api/start/seen' && l[2].version === 1), 'opened is seen');
  await scene({ lists: [{ id: A, scene: 'started', over: {} }].map((l) => ({ ...l })) }); await fetch(origin + '/api/start');
  for (const [s, re] of [['draft', /Not ready yet/], ['taken', /You already have a project called yoga-booking\./], ['no-parent', /Choose the folder for your projects first\./], ['own-brain', /in your brain balcony-garden/], ['alone', /Claudebuilds/], ['many', /3 things are different/], ['unreadable', /tasks\[2\]\.title has a character/]]) {
    await scene({ lists: [{ id: A, scene: s === 'draft' ? 'ready' : s }] }); await goHome();
    if (s === 'draft') await scene({ lists: [{ id: A, scene: s }] });
    await press(LOOK); await until(async () => re.test(await text('.st-page'))); await wait(2600); const v = await yes(); const live = ['own-brain', 'alone'].includes(s);
    ok(re.test(await text('.st-page')) && (live ? v && !v.off : !v || v.off), s + (live ? ': can start' : ': cannot start'), [await text('.st-page'), v]); ok(!(await cut()).length, s + ': nothing is cut', await cut()); await shot('list-' + s + '-1440-dark');
  }

  log('\nNarrow and light');
  for (const [width, theme] of [[1440, 'light'], [375, 'dark'], [375, 'light']]) for (const [s, n] of [['ready', '6'], ['changed', '6b'], ['started', '7']]) {
    await scene({ lists: [{ id: A, scene: s === 'started' ? 'ready' : s }], stepMs: 20 }); const tall = width === 375 ? 1900 : 1000;
    await openList({ width, theme, height: tall }); if (s === 'started') { await until(async () => (await yes()).off === false); await press('#st-yes'); await until(async () => /Started at/.test(await text('.st-page'))); } else if (s === 'ready') await until(async () => (await yes()).off === false);
    await kit.settled(page); ok(!(await cut()).length, `${n} at ${width}, ${theme}: nothing is cut`, await cut()); await shot(`list-${n}-${width}-${theme}`);
  }
  ok(!(page.consoleErrors || []).length, 'no error in the console', page.consoleErrors);
} catch (e) { failed++; log('✗ ' + (e && e.stack || e)); } finally { if (srv) srv.kill('SIGKILL'); if (b) { try { await b.close(); } catch { /* gone */ } } }
log(`\ne2e-start-list: ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
