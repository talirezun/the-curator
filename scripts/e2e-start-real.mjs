#!/usr/bin/env node
/**
 * e2e-start-real.mjs: the whole way of a start list with the REAL routes, real pointer presses and the real store (v4.26.0). An agent's
 * list is put there as the MCP tool does it (start-list.js saveList); everything after it is pressed on the page.
 *
 *   no folder yet · a change in the moment of the press · "I have seen it" · Yes, start · the steps · started, read from the disk
 *   an agent signs in, plans, finishes a task · the way back to the page · Undo · two lists, Put away · a long word
 *   the server killed in the middle, started again, Finish · killed again, Undo · nothing of it is ever done twice
 *
 * Offline: invented data, a fake home, no key, no real agent app. SHOTS=<dir> keeps pictures.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import * as W from './test-helpers/start-world.mjs';
import * as kit from './test-helpers/press-kit.mjs';
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 1200)}`}`); } };
if (!kit.findBrowser()) { log('⊘ e2e-start-real: no browser found, skipped.'); process.exit(0); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const w = W.makeDirs('e2e-start-real'); let b = null, srv = null;
try {
  writeFileSync(path.join(w.UD, '.curator-config.json'), JSON.stringify({ computerName: 'Studio Mac' }), { mode: 0o600 });
  const m = await W.load(w);
  await m.F.createDomain('balcony', 'balcony', '', 'generic'); await m.WS.createProject('balcony', 'herb-shelf', {});
  await m.WS.saveWorkingState('balcony', { project: 'herb-shelf', scope: 'claude-code', harness: 'Claude Code', headline: 'The first step stands', nowState: 'x' });
  const list = (o = {}) => ({ ...W.LIST, tasks: ['Show the classes', 'Book a place', 'Send an e-mail after booking'].map((title) => ({ title, by: 'codex' })), note: 'E-mail password', ...o });
  // An agent's list, saved as the MCP tool does it. While the server writes the same store (the start lock), saveList answers
  // "busy: Another list is being saved. Try again."; an agent tries again, so this does too, for at most 5 s.
  const send = async (l, o = {}) => {
    let r;
    for (let i = 0; i < 20; i++) { r = await m.SL.saveList({ sentAs: 'claude-code', ready: true, list: l, ...o }); if (r.ok || r.reason !== 'busy') break; await wait(250); }
    if (!r.ok) throw new Error('list: ' + JSON.stringify(r)); return r.listId;
  };

  const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const origin = `http://localhost:${port}`; let out = '';
  const up = async (more = {}) => {
    const env = { ...process.env, HOME: w.HOME, USERPROFILE: w.HOME, CURATOR_TEST_SETUP_HOME: w.HOME, CURATOR_NO_BG_HEALTH: '1', CURATOR_NO_OPEN: '1', DOTENV_CONFIG_PATH: path.join(w.TMP, 'none'), PORT: String(port), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', ...more };
    for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
    srv = spawn(process.execPath, ['--import', path.join(W.ROOT, 'scripts/test-helpers/start-real-preload.mjs'), 'src/server.js'], { cwd: W.ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    srv.stdout.on('data', (d) => { out += d; }); srv.stderr.on('data', (d) => { out += d; });
    for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) return; } catch { /* not yet */ } await wait(200); }
    throw new Error('no server: ' + out.slice(-1500));
  };
  const down = async () => { const s = srv; if (s && s.exitCode === null && s.signalCode === null) { s.kill('SIGKILL'); await new Promise((r) => s.once('exit', r)); } };
  process.on('exit', () => { if (srv) srv.kill('SIGKILL'); });
  await up({ START_STEP_MS: '350' });
  b = await kit.openBrowser(); const page = await kit.makePage(b.conn); page.origin = origin;
  const text = (sel) => page.evaluate((q) => { const e = document.querySelector(q); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
  const press = async (sel) => { await kit.settled(page); await kit.pressSel(page, sel); };
  const until = async (fn, ms = 12000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await wait(100); } return false; };
  const yes = () => page.evaluate(() => { const e = document.getElementById('st-yes'); return e ? !e.disabled : null; });
  const has = (re, sel = '.st-page', ms) => until(async () => re.test(await text(sel)), ms);
  const goHome = async () => {
    await page.setViewport(1440, 1000); await kit.goto(page, origin + '/api/version');
    await page.evaluate(() => { localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); });
    await kit.goto(page, origin); await kit.settled(page); await until(() => page.evaluate(() => !!document.querySelector('.hn-need, [data-hm-clear]'))); await kit.settled(page);
  };
  const open = async (id) => { await goHome(); const sel = '#view-root [data-hm-act="start"]'; const n = await page.evaluate((q, i) => { const l = [...document.querySelectorAll(q)]; const at = l.findIndex((e) => e.outerHTML.includes(i)); return at < 0 ? 0 : at; }, sel, id || ''); await kit.pressSel(page, sel, null, { index: n }); await until(() => page.evaluate(() => !!document.querySelector('.st-page h1'))); };
  const shot = async (name) => { if (!process.env.SHOTS) return; mkdirSync(process.env.SHOTS, { recursive: true }); await kit.settled(page); writeFileSync(path.join(process.env.SHOTS, name + '.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  const picks = (dir) => page.evaluate((d) => { const was = window.fetch; window.fetch = (u, o) => (String(u).endsWith('/api/config/pick-path') ? Promise.resolve(new Response(JSON.stringify({ ok: true, path: d }), { headers: { 'Content-Type': 'application/json' } })) : was(u, o)); }, dir);
  const wrote = () => existsSync(path.join(w.DOM, 'yoga-studio')) || existsSync(path.join(w.PARENT, 'yoga-booking'));
  const meta = (d, p) => { try { return JSON.parse(readFileSync(path.join(w.DOM, d, 'state', p, 'project.json'), 'utf8')); } catch { return null; } };

  log('\nThe list comes, the folder is chosen');
  const A = await send(list()); await goHome();
  ok(/yoga-booking waits for your yes Claude’s list is ready Look/.test(await text('#view-root')), 'Home has one row', await text('#view-root .hn-need'));
  await open(A); ok(await has(/Choose the folder for your projects first\./) && !(await yes()), 'no folder for projects yet: no press', await text('.st-page')); await shot('real-1-no-folder');
  ok(await until(() => existsSync(path.join(w.UD, '.start', 'lists', A + '.app.json'))), 'what he reads now is noted: a list that changes before the folder is chosen is marked as new');
  await picks(w.PARENT); await press('#st-parent');
  ok(await until(async () => (await yes()) === true) && (await text('.st-page')).includes(w.PARENT), 'chosen: the page says where, and the press comes', await text('.st-page')); await shot('real-2-ready');
  ok(!/Something|New:|Changed after/.test(await text('.st-page')), 'and that is not called something new');
  await press('#st-show'); ok(await has(/get_project_context/, '#reader-root'), 'Show opens the whole instructions'); await press('#reader-root [aria-label*="Close"]');

  log('\nA change in the moment of the press');
  const more = list({ tasks: [...list().tasks, { title: 'Cancel a booking', by: 'codex' }] });
  await send(more, { listId: A }); await press('#st-yes');
  ok(await has(/Changed after you looked/) && !wrote(), 'nothing starts', await text('.st-page')); ok(/New: “Cancel a booking”/.test(await text('.st-go')), 'the new thing stands beside the press', await text('.st-go')); await shot('real-3-changed');
  await wait(800); await press('#st-seen'); await wait(700); ok((await yes()) === false, 'seen: it waits');
  ok(await until(async () => (await yes()) === true), 'and comes back');

  log('\nYes, start');
  await press('#st-yes');
  ok(await until(() => page.evaluate(() => !!document.querySelector('.st-run .kl-layer.is-doing'))), 'the steps go', await text('.st-page')); await shot('real-4-running');
  ok(await has(/Started at \d\d:\d\d on Studio Mac/, '.st-page', 30000), 'started, when and where', await text('.st-page')); await kit.settled(page); await shot('real-5-started');
  const s = await text('.st-page');
  ok(meta('yoga-studio', 'yoga-booking').started.state === 'on' && existsSync(path.join(w.PARENT, 'yoga-booking', 'AGENTS.md')) && readFileSync(path.join(w.PARENT, 'yoga-booking', 'CLAUDE.md'), 'utf8') === '@AGENTS.md\n', 'it is really there, for Claude Code too');
  ok(/0 of 4 merged/.test(s) && /Ready to start/.test(s) && /Sign in to Codex/.test(s) && /Codex.{0,30}connected/.test(s) && /Continue…/.test(s), 'the words of picture 7', s);
  ok(readdirSync(path.join(w.UD, '.start', 'runs')).length === 1, 'one start');

  log('\nWhat the agents do afterwards');
  await m.WS.saveWorkingState('yoga-studio', { project: 'yoga-booking', scope: 'codex', harness: 'Codex', headline: 'Begun', nowState: 'x' });
  const me = m.WS.machineId(); const t = (n, title, state) => `- [${state === 'merged' ? 'x' : ' '}] T-00${n} ${title} | status: ${state} | by: codex/${me}`;
  const spec = await m.WS.saveSpec('yoga-studio', 'yoga-booking', { scope: 'claude-code', harness: 'claude-code', baseVersion: 0, text: `# Spec: yoga-booking\n\n## Goal\n\nIt opens.\n\n## Tasks\n\n${[t(1, 'Show the classes', 'merged'), t(2, 'Book a place', 'in-progress'), t(3, 'Send an e-mail', 'todo')].join('\n')}\n` });
  await goHome(); ok(spec.ok && !/waits for your yes/.test(await text('#view-root')), 'Home asks nothing of the list any more', [spec, await text('#view-root')]);
  await page.evaluate(() => { localStorage.setItem('curator-next-view', 'memory'); }); await kit.reload(page); await kit.settled(page);
  await kit.pressSel(page, '#sidebar button, #sidebar a', 'yoga-booking'); await has(/yoga-booking/, '.prj-page h1'); await kit.settled(page);
  { const p1 = await text('.prj-page'); ok(/one agent plans, one builds, one checks\./.test(p1), 'who plans, who builds, who checks', p1.slice(0, 600)); ok(!/every handoff is now kept/.test(p1), 'a brand-new project is told of no news', p1.slice(0, 900)); }
  await m.WS.saveWorkingState('yoga-studio', { project: 'yoga-booking', scope: 'claude-code', harness: 'Claude Code', headline: 'Planned', nowState: 'x' });
  { const t = await page.evaluate(async () => (await (await fetch('/api/setup/projects/yoga-studio/yoga-booking')).json())); const c = (t.tools || []).find((x) => x.id === 'claude-code'); ok(!/doesn’t know this project/.test(JSON.stringify(t.toFix)) && c && c.block && c.block.state === 'ok', 'Claude Code knows the new project', [t.toFix, c && c.block && c.block.state]); }
  await kit.pressSel(page, '.prj-page button, .prj-page a', 'Started from a list'); ok(await has(/Started at/), 'the project leads back to its list', await text('.prj-page'));
  const after = await text('.st-page'); ok(/1 of 3 merged/.test(after) && /In progress/.test(after) && !/Sign in to Codex|Ready to start.*Ready to start/.test(after), 'it says how far the project really is', after); await shot('real-6-later');

  log('\nUndo');
  await press('#st-undo'); ok(await until(async () => /stays, because there is more in it by now|goes to the Trash/.test(await text('.cfd-card'))), 'it says first what goes and what stays', await text('.cfd-card')); const said = await text('.cfd-card'); ok(/Codex.* disconnected\./.test(said), 'and which agent apps it disconnects', said); await shot('real-7-undo');
  await press('.cfd-confirm'); ok(await has(/Undone/, '.st-page', 20000), 'undone', await text('.st-page')); await shot('real-8-undone');
  const u = await text('.st-status'); ok(/because there is more in it/.test(said) && /The brain yoga-studio stays/.test(u) && existsSync(path.join(w.DOM, 'yoga-studio', 'state', 'yoga-booking')), 'an agent saved there, so the brain stays, and that is what is said', [said, u]);
  ok(/Codex.* not connected any more\./.test(u), 'and names them afterwards', u);
  ok(meta('yoga-studio', 'yoga-booking').started.state === 'off' && meta('yoga-studio', 'yoga-booking').orchestration.on === false, 'nothing is in force any more'); ok(existsSync(path.join(w.PARENT, 'yoga-booking')), 'the folder stays');

  log('\nTwo lists, a long word');
  const two = { brain: 'garden-club', project: 'garden-diary', folder: 'garden-diary' };
  const B = await send(list(two)); const C = await send(list({ ...two, goal: 'Another goal.' }), { sentAs: 'codex' }); await open(B);
  ok(await has(/Two lists for one project/) && (await yes()) === null, 'neither can start', await text('.st-page')); const here = await page.evaluate(() => document.querySelector('.st-page').getAttribute('data-start')); await press('#st-away-' + (here === B ? C : B));   // Home has one row for the two; it leads to the newer one
  ok(await until(async () => (await yes()) === true), 'one put away: the other can', await text('.st-page')); ok(!existsSync(path.join(w.DOM, 'garden-club')), 'and nothing has started');
  await send(list({ ...two, tasks: [...list().tasks, { title: 'W'.repeat(80), by: 'codex' }] }), { listId: here, sentAs: here === B ? 'claude-code' : 'codex' }); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await has(/Changed after you looked/);
  await kit.settled(page); const cut = () => page.evaluate(() => [...document.querySelectorAll('.st-page .kit-home-need-reason')].some((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().right > e.closest('.kit-home-needs-list').getBoundingClientRect().right + 1; }));
  ok(!(await cut()), 'a word of 80 letters is not cut'); await page.setViewport(375, 1400); await kit.settled(page); ok(!(await cut()), 'nor at 375'); await shot('real-9-long'); await page.setViewport(1440, 1000);
  await kit.settled(page); await press('.st-page [data-start-menu]'); await wait(400); await page.evaluate(() => { const o = [...document.querySelectorAll('[role="option"]')].find((x) => /Put away/.test(x.textContent)); if (o) o.id = 'e2e-away'; }); await press('#e2e-away'); ok(await has(/Put away The Curator has made nothing\./), 'the quiet Put away', await text('.st-page'));

  log('\nThe server killed in the middle');
  const kill = async (names, at) => {
    await down(); await up({ START_KILL_AT: at, START_STEP_MS: '150' }); const id = await send(list(names)); await open(id); await until(async () => (await yes()) === true); await press('#st-yes');
    ok(await until(() => srv.exitCode !== null || srv.signalCode !== null), `the server is dead after ${at}`); await wait(2600); const quiet = await text('.st-page');
    ok(/The Curator did not answer/.test(quiet), 'the page says that nobody answers', quiet);
    await up({ START_STEP_MS: '100' }); await wait(500); await open(id);
    ok(await has(/Stopped halfway/), 'started again: stopped halfway, and nothing went on by itself', await text('.st-page')); return id;
  };
  await kill({ brain: 'cook-book', project: 'soup-list', folder: 'soup-list' }, 'project'); ok((await page.evaluate(() => [...document.querySelectorAll('#sidebar *')].filter((e) => !e.children.length && e.textContent.trim() === 'soup-list').length)) === 1, 'it stands once in the list on the left'); await shot('real-10-halfway');
  await press('#st-finish'); ok(await has(/Started at/, '.st-page', 30000) && meta('cook-book', 'soup-list').started.state === 'on', 'Finish makes the rest', await text('.st-page'));
  await press('#st-undo'); ok(await until(async () => /goes to the Trash/.test(await text('.cfd-card'))), 'Undo says that it goes to the Trash', [await text('.cfd-card'), await text('.st-page')]); await press('.cfd-confirm');
  ok(await has(/Undone cook-book is in the Trash; the folder stays\./, '.st-page', 20000) && !existsSync(path.join(w.DOM, 'cook-book')), 'nobody touched it: Undo takes it to the Trash', await text('.st-page'));
  await kill({ brain: 'balcony', newBrain: false, project: 'seed-box', folder: 'seed-box' }, 'instructions');
  await press('#st-undo'); ok(await until(async () => /seed-box goes to the Trash/.test(await text('.cfd-card'))), 'Undo names the project alone', [await text('.cfd-card'), await text('.st-page')]); await press('.cfd-confirm');
  ok(await has(/Undone The project seed-box is in the Trash; the brain balcony and the folder stay\./, '.st-page', 20000) && !existsSync(path.join(w.DOM, 'balcony', 'state', 'seed-box')) && existsSync(path.join(w.DOM, 'balcony', 'state', 'herb-shelf')), 'Undo after a stop: his brain and his other project stay', await text('.st-page')); await shot('real-11-undone');

  log('\nThe press right after “Choose folder…”, ten times');
  await down(); await up({ START_STEP_MS: '0' }); let first = 0; const dead = [];
  for (let k = 0; k < 10; k++) {
    const cfg = path.join(w.UD, '.curator-config.json'); const c = JSON.parse(readFileSync(cfg, 'utf8')); delete c.startParent; writeFileSync(cfg, JSON.stringify(c), { mode: 0o600 });
    const name = 'ten-' + 'abcdefghij'[k]; await open(await send(list({ brain: name + '-brain', project: name, folder: name }))); await has(/Choose the folder for your projects first\./);
    await picks(w.PARENT); await page.evaluate(() => { window.__tickets = 0; const was = window.fetch; window.fetch = (u, o) => { if (/\/ticket$/.test(String(u))) window.__tickets++; return was(u, o); }; });
    await press('#st-parent'); await until(async () => (await yes()) === true); const asked = await page.evaluate(() => window.__tickets); await kit.pressSel(page, '#st-yes');
    const went = await has(/Started at|already used|Nothing was started/, '.st-page', 20000) && /Started at/.test(await text('.st-page'));
    if (went) first++; if (!went || asked !== 1) dead.push([k, asked, (await text('.st-page')).slice(0, 200)]);
  }
  ok(first === 10 && !dead.length, 'the first press starts, and one ticket was asked for, every time', [first, dead]);
  ok(!/yoga|garden|cook-book|soup|seed-box|ten-[a-j]|Cancel a booking/.test(out), 'no name and no list text in the server’s log', out.split('\n').filter((l) => /yoga|garden|cook-book|soup|seed-box/.test(l)).slice(0, 5));
  const errors = (page.consoleErrors || []).filter((x) => !/ERR_CONNECTION_REFUSED|Failed to fetch|Failed to load resource/.test(JSON.stringify(x))); ok(!errors.length, 'no error in the console', errors);
} catch (e) { failed++; log('✗ ' + (e && e.stack || e)); } finally { if (srv) srv.kill('SIGKILL'); if (b) { try { await b.close(); } catch { /* gone */ } } }
log(`\ne2e-start-real: ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
