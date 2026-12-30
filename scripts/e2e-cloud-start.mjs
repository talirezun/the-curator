#!/usr/bin/env node
/**
 * e2e-cloud-start.mjs: a brain and a project started from Claude, in a real browser with real pointer presses (order F4): from the
 * plan that came in, over "I have read it", to "Orchestrate it". The app's real server and its own parts; offline, invented data. SHOTS=<dir> keeps pictures.
 */
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as kit from './test-helpers/press-kit.mjs';
import { S, homePage, openWorld, serve } from './test-helpers/cloud-home-world.mjs';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log; console.error = console.warn = () => {};
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
if (!kit.findBrowser()) { log('⊘ e2e-cloud-start: no browser found, skipped.'); process.exit(0); }
let b = null, srv = null; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  b = await kit.openBrowser();   // before the world: that sets HOME, and a browser with an empty one hangs
  const w = await openWorld(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-cloud-start-')))); await w.own('flower-shop', 'Flower shop', 'web-shop'); w.settings(); await w.add(S.start()); await w.press(); w.key();
  srv = await serve(w); srv.theirs({ saves: 0 }); const h = await homePage(kit, b.conn, srv.origin), { page } = h;
  const open = async (view, sel, o = {}) => { await h.open({ ms: 300, ...o, width: 1440 }); await page.evaluate((v) => localStorage.setItem('curator-next-view', v), view); await kit.reload(page); await wait(1200); await kit.settled(page); if (sel) await h.press(sel); await wait(800); if (o.width) { await page.setViewport(o.width, 1000); await wait(400); } await kit.settled(page); };
  const PROJECT = '#sidebar [data-mem-project="wedding-season"]', main = async () => (await h.text('.prj-page'))[0] || '', need = async () => (await h.text('.prj-page [data-need="cloud-plan"]'))[0] || '';
  const until = async (fn) => { for (let i = 0; i < 40; i++) { if (await fn()) break; await wait(200); } await kit.settled(page); };

  log('\nThe brain');
  await open('domains', '#sidebar [data-domain-slug="wedding-season"]'); await h.shot('brain');
  ok(/^Goes to 1 project ›? ?Started from Claude & ChatGPT · they can read it/.test((await h.text('.dmp-goes'))[0] || ''), 'where it was started, and that they can read it', await h.text('.dmp-goes'));
  await h.press('.dmp-goes [data-setup-door]'); await wait(1000); ok(/Claude & ChatGPT/.test((await h.text('#setup-panel, .su-panel, [data-su-panel]'))[0] || (await h.text('body'))[0]) && await page.evaluate(() => /Wedding season|wedding-season/.test((document.querySelector('.su-body, #setup-panel, .su-panel') || {}).innerText || '')), 'the press opens the list in Setup, with this brain in it'); await h.shot('brain-setup');

  log('\nThe project, the plan not read');
  await open('memory', PROJECT); await h.shot('project-unread');
  ok(/^A plan came in from Claude 3 tasks\. Until you have read it, agents see it as unread\. Look$/.test(await need()), 'the plan stands first', await need());
  ok(!/No save yet|Three steps|none yet/.test(await main()) && /Setup for this project/.test(await main()), 'in place of “No save yet” and the three steps', (await main()).slice(0, 300));
  ok(!(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /\/api\/cloud|home\/look/.test(r.name)))), 'nothing more was asked for it, and Look is not loaded');
  await h.press('[data-need="cloud-plan"] button'); ok((await h.text('#reader-root #lk')).length === 1, 'Look opens on the right', await h.text('#reader-root'));

  log('\nHe has read it');
  await kit.pressSel(page, '#reader-root button', 'I have read it'); await until(async () => /You have read the plan/.test((await h.text('#reader-root'))[0] || '')); ok(/You have read the plan/.test((await h.text('#reader-root'))[0] || ''), 'I have read it, pressed: Look says so', (await h.text('#reader-root'))[0]);
  await kit.pressSel(page, '#reader-root button', '^\\s*(Close|Done)').catch(() => kit.key(page, 'Escape')); await kit.settled(page);
  await until(async () => !(await need())); ok(!(await need()), 'the page follows by itself, without a reload', await need()); await open('memory', PROJECT); await h.shot('project-read-alone');
  ok(!(await need()) && !/No save yet/.test(await main()) && /Three steps/.test(await main()) && /3 tasks/.test(await main()) && /two agents/.test(await main()), 'no agent has worked here: the steps, and what the plan waits for; no “No save yet”, no button that leads to a “no”', (await main()).slice(0, 700));
  await w.add(S.note('Five town halls asked', { app: 'chatgpt', ago: 9e4 })); await w.add(S.note('Prices are done', { ago: 6e4 })); await w.press(); await open('memory', PROJECT);
  ok(!(await need()) && /one of them on a computer/.test(await main()) && /Prices are done/.test(await main()), 'two cloud agents alone: no button, the note says one must be on a computer', (await main()).slice(0, 700));
  const W = await import('../src/brain/working-state.js');
  await W.saveWorkingState('wedding-season', { project: 'wedding-season', scope: 'claude-code', harness: 'Claude Code', headline: 'Prices checked on this Mac', nowState: 'Checked.', nextSteps: ['Letter to the growers'] });
  await open('memory', PROJECT); await h.shot('project-can-start');
  ok(/^Its plan can start 3 tasks, for Claude and ChatGPT Orchestrate it$/.test(await need()) && /Prices checked on this Mac/.test(await main()), 'with a save from a computer: it can start, and the last handoff stands below', await need());
  await h.press('[data-need="cloud-plan"] button'); await wait(1200); ok(/wedding-season · Orchestrate this project/.test((await h.text('.su-body'))[0] || ''), 'Orchestrate it: its page in Setup opens', (await h.text('.su-body'))[0]); await h.shot('orchestrate');
  // First: where do his agents work? Then who plans, then who builds.
  const seen = (sel) => page.evaluate((q) => !!document.querySelector(q), sel);
  await until(() => seen('#su-orch-s-one, #su-orch-s-computers, [id^="su-orch-p-"]')); if (await seen('#su-orch-s-one')) { await h.press('#su-orch-s-one'); await until(() => seen('[id^="su-orch-p-"]')); }
  if (!(await seen('[id^="su-orch-p-"]'))) throw new Error('no choice of who plans: ' + (await h.text('.su-body'))[0]);
  await h.press('[id^="su-orch-p-"]:not([disabled])'); if (await page.evaluate(() => !!document.getElementById('su-orch-next'))) await h.press('#su-orch-next');
  await h.press('#su-orch-go'); await until(async () => page.evaluate(() => !!document.querySelector('#su-orch-change, #su-orch-continue')));
  const on = await srv.call('GET', '/memory/wedding-season/wedding-season/tasks'); await h.shot('orchestrated'); await h.press('#setup-dock [data-su-close]'); await until(async () => !(await need()));
  ok(on.on === true && !(await need()), 'Orchestrate, pressed: it is on, and the row is gone by itself', on);

  log('\nPro, dark, narrow');
  await w.add(['save_project_brief', { domain: 'wedding-season', project: 'wedding-season', text: '# Second plan\n\n- T-009 | Ribbon | claude | needs:\n' }, { ago: 1000 }]); await w.press();
  await open('memory', PROJECT, { pro: true, theme: 'dark' }); await h.shot('project-pro'); ok(/^A plan came in from Claude 1 task\./.test(await need()), 'Pro says the same, also on an orchestrated project', await need());
  await open('memory', PROJECT, { width: 375, theme: 'dark' }); await h.shot('project-375'); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.kit-home-need')].every((e) => e.scrollWidth <= e.clientWidth + 1)) && /^A plan came in/.test(await need()), 'at 375 px nothing is cut');
} catch (err) { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 600)); }
if (b) await b.close(); if (srv) srv.stop();
log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0);
