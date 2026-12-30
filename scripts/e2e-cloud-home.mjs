#!/usr/bin/env node
/**
 * e2e-cloud-home.mjs: Home with what Claude and ChatGPT saved, in a real browser with real pointer presses (order F1).
 *
 *   · the question of an agent in the cloud, first, in its own words, also where nobody pressed Orchestrate
 *   · saves wait: the number the server gave; a server that says nothing is said as not read, never as "nothing"
 *   · what came in, with Look; gone once it was opened (the page itself: e2e-cloud-look.mjs)
 *   · Pro: "Claude & ChatGPT" with a cloud, "in the cloud", the legend; no "Unnamed computer" anywhere; 375 px and dark
 *
 * The saves are made by the app's own parts; the person's own server is a file. Offline, invented data. SHOTS=<dir> keeps pictures.
 */
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as kit from './test-helpers/press-kit.mjs';
import { S, homePage, serve, weddingWorld } from './test-helpers/cloud-home-world.mjs';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log; console.error = console.warn = () => {};
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 600)}`}`); } };
if (!kit.findBrowser()) { log('⊘ e2e-cloud-home: no browser found, skipped.'); process.exit(0); }
let b = null, srv = null;
try {
  b = await kit.openBrowser();   // before the world: that sets HOME, and a browser with an empty one hangs
  const w = await weddingWorld(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-cloud-home-')))); w.key();
  srv = await serve(w); const h = await homePage(kit, b.conn, srv.origin);
  const row = (k) => h.text(`.hn-need[data-need="${k}"]`).then((l) => l[0] || '');
  const snoozeOf = (k) => h.page.evaluate((key) => document.querySelector(`.hn-need[data-need="${key}"] [data-put-away]`)?.getAttribute('aria-label') || '', k);

  log('\nWhat came in, and the server says nothing');
  await h.open(); await h.shot('home-came');
  ok(/^1 new brain and \d+ pages from your phone/.test(await row('cloud:came')) && /Wedding season · today at/.test(await row('cloud:came')) && /Look$/.test(await row('cloud:came')) && await snoozeOf('cloud:came') === 'Not now · back in 3 days', 'one row: what came, which brain, when, Look', await h.text('.hn-need'));
  ok((await h.text('[data-hm-unread]')).some((t) => /Claude & ChatGPT could not be read/.test(t)), 'the server is silent: said, and no number', await h.text('[data-hm-unread]'));
  ok(!(await row('cloud:waits')), 'and no row of waiting saves is made up');

  log('\nSaves wait');
  srv.theirs({ saves: 7 }); await h.open(); await h.shot('home-waits');
  ok(/^7 saves from Claude & ChatGPT wait The automatic backup does not fetch them\. Back up now$/.test(await row('cloud:waits')) && await snoozeOf('cloud:waits') === 'Not now · back in 3 days', '7 saves wait, with Back up now', [await row('cloud:waits'), await snoozeOf('cloud:waits')]);
  const n = srv.asked(); await h.open(); ok(srv.asked() === n, 'Home opened again: the server is not asked again', [n, srv.asked()]);
  ok((await h.text('[data-hm-act="back-up-now"]')).length === 1, 'one Back up now on the page');

  log('\nA question, and nobody pressed Orchestrate');
  await w.add(S.note('Stuck at the logo', { scope: 'claude-night', args: { tasks: [{ id: 'T-003', state: 'blocked', note: 'Which <b>of</b> the two logos?' }] }, ago: 3 * 86400e3 }));
  await w.add(S.note('Town hall replied later', { app: 'chatgpt', ago: 1000 })); await w.press();
  await h.open(); await h.shot('home-question');
  const first = await h.page.evaluate(() => {
    const e = document.querySelector('.hn-need');
    return e ? { text: e.innerText.replace(/\s+/g, ' ').trim(), fullTitle: (e.querySelector('.hn-full-over')?.textContent || '').trim(), snooze: e.querySelector('[data-put-away]')?.getAttribute('aria-label') || '' } : null;
  });
  ok(!!first && /Letter to the growers/.test(first.fullTitle) && /“Which <b>of<\/b> the two logos\?”/.test(first.text) && /Claude in the cloud asks you/.test(first.text) && /Review…$/.test(first.text) && first.snooze === 'Not now · back tomorrow', 'it stands first: the task, the words as written, who asks', first);
  await h.press('.hn-need.is-question .hn-acts button');
  const qShown = await h.page.evaluate(() => ({ page: document.getElementById('prj-now-h') !== null, text: (document.getElementById('hd-text')?.innerText || '').replace(/\s+/g, ' ').trim(), folded: !!document.querySelector('#hd-text details:not([open])') }));
  ok(qShown.page && /Which <b>of<\/b> the two logos\?/.test(qShown.text) && !qShown.folded, 'Review… opens the asking handoff (even after a newer save) with the words of the question readable without opening a fold', qShown); await h.shot('project');
  ok(!/Unnamed computer|2 computers/.test((await h.text('body'))[0]), 'the project’s page names no unnamed computer and counts none', ((await h.text('body'))[0].match(/.{60}(Unnamed computer|2 computers).{40}/) || [])[0]);

  log('\nPro, dark, narrow');
  await h.open({ pro: true, ms: 2500 }); await h.shot('home-pro'); await h.press('#wk-day-all'); await new Promise((r) => setTimeout(r, 600)); const pro = (await h.text('body'))[0];
  ok(await h.page.evaluate(() => [...document.querySelectorAll('.hm-pc-node .hm-pc-title')].some((e) => e.textContent === 'Claude & ChatGPT')), 'Claude & ChatGPT stands among those who work');
  // The day shows today's saves: until about 3 at night Claude's own (3 hours old) is yesterday's, and only ChatGPT's stands there.
  ok(!/Unnamed computer/.test(pro) && !/on Claude & ChatGPT|cloud-abc123/.test(pro) && /(Claude|ChatGPT) · in the cloud/.test(pro), 'agents are “in the cloud”, never on a computer', (pro.match(/.{40}(Unnamed computer|on Claude & ChatGPT).{30}/) || [])[0]);
  ok((await h.text('.wk-key')).some((t) => /CL ?Claude in the cloud/.test(t) && /CH ?ChatGPT in the cloud/.test(t)), 'the legend: CL Claude in the cloud', await h.text('.wk-key'));
  ok((await h.text('.hn-need[data-need="cloud:came"]')).length === 1 && /Which <b>of/.test(pro), 'the same needs as in Simple');
  await h.open({ width: 375, theme: 'dark' }); await h.shot('home-375-dark');
  ok(await h.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.hn-need')].every((e) => e.scrollWidth <= e.clientWidth + 1)), 'at 375 px nothing is cut');
} catch (err) { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 600)); }
if (b) await b.close(); if (srv) srv.stop();
log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0);
