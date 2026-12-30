#!/usr/bin/env node
/**
 * e2e-cloud-ideas.mjs: an idea from the phone and Home's fold, in a real browser with real pointer presses (v4.26.0).
 *
 *   · Home: a row for the idea with its project, a row for new pages, the fold with what has time and what was put off
 *   · Open: the project's page, the last handoff unchanged, the idea apart from it; Home asks for it no more
 *   · Give it: Continue with the words; copied it is quiet and stays; Delete takes it to the Trash, the rest stays
 *   · 1440 and 375, light and dark, Simple and Pro
 *
 * The saves are made by the app's own parts; the person's own server is a file. Offline, invented data. SHOTS=<dir> keeps pictures.
 */
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as kit from './test-helpers/press-kit.mjs';
import { S, homePage, serve, weddingWorld } from './test-helpers/cloud-home-world.mjs';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log; console.error = console.warn = () => {};
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
if (!kit.findBrowser()) { log('⊘ e2e-cloud-ideas: no browser found, skipped.'); process.exit(0); }
let b = null, srv = null; const GREY = { orphans: [{ path: 'concepts/a.md' }, { path: 'concepts/b.md' }] };
try {
  b = await kit.openBrowser();   // before the world: that sets HOME, and a browser with an empty one hangs
  const w = await weddingWorld(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-ideas-')))); w.key();
  const ws = await import('../src/brain/working-state.js'), CC = await import('../src/brain/cloud-config.js');
  CC.setCloudDomains(['flower-shop', ...(CC.readCloudSettings().domains || [])]);
  await ws.createProject('flower-shop', 'web-shop');
  await ws.saveWorkingState('flower-shop', { project: 'web-shop', scope: 'claude-code', harness: 'claude-code', headline: 'The order page stands', nowState: 'Orders arrive by mail.', nextSteps: ['Write the opening hours page'] });
  const idea = (headline, scope, ago, state) => w.add(S.note(headline, { brain: 'home:flower-shop', project: 'web-shop', scope, ago, args: { domain: 'flower-shop', project: 'web-shop', now_state: state, next_steps: [] } }));
  await idea('Ask for a balcony with evening sun', 'phone-note', 3e5, 'It matters more than the distance to the water.');
  await w.press();
  // A choice in Health and new agent instructions are grey: they stand only in the fold.
  const HS = await import('../src/brain/health-summary.js'); await HS.recordHealthSummary('flower-shop', GREY);
  srv = await serve(w); srv.theirs({ saves: 0 }); const h = await homePage(kit, b.conn, srv.origin);
  const ROW = 'cloud:idea:flower-shop/web-shop', wait = (ms) => new Promise((r) => setTimeout(r, ms)), CLOSE = '#reader-root [aria-label*="Close"]';
  const row = (k) => h.text(`#view-root .hn-need[data-need="${k}"]`).then((l) => l[0] || ''),
    snoozeOf = (k) => h.page.evaluate((key) => document.querySelector(`#view-root .hn-need[data-need="${key}"] [data-put-away]`)?.getAttribute('aria-label') || '', k),
    rowPress = (k) => h.press(`#view-root .hn-need[data-need="${k}"] .hn-acts button`);
  const sums = () => h.page.evaluate(() => ({ wide: document.documentElement.scrollWidth <= innerWidth, primaries: document.querySelectorAll('#view-root [data-kit-btn="primary"]').length }));
  const last = async () => (await h.text('.prj-last'))[0] || '', card = async () => (await h.text('#prj-ideas'))[0] || '';

  log('\nHome');
  await h.open(); await h.shot('home-simple-1440-light');
  ok((await row(ROW)) === 'An idea from your phone web-shop · Ask for a balcony with evening sun Open' && await snoozeOf(ROW) === 'Not now · back in 3 days', 'the idea has its row, with its project and its words', [await row(ROW), await snoozeOf(ROW)]);
  ok(/^1 new brain and \d+ pages from your phone .*Look$/.test(await row('cloud:came')) && await snoozeOf('cloud:came') === 'Not now · back in 3 days', 'what else came has its own', [await row('cloud:came'), await snoozeOf('cloud:came')]);
  ok(!/\bnotes?\b/i.test((await h.text('#view-root'))[0]), 'the word “note” stands nowhere on Home');
  const amber = await h.page.evaluate(() => document.querySelectorAll('#view-root .hn-need:not(.hn-put-item):not([data-level="grey"])').length);
  const count = await h.page.evaluate(() => [...document.querySelectorAll('#view-root .hn-count')].reduce((n, e) => n + Number(e.textContent.replace(/\D/g, '') || 0), 0));
  ok(amber === count, 'every row that needs him stands in the count on Home itself', [amber, count]);
  ok(await h.page.evaluate(() => document.querySelectorAll('#view-root .hn-card > .hn-list > .hn-need[data-level="grey"]').length === 0 && document.getElementById('hn-fold')?.getAttribute('data-open') === 'false'), '“When you have time” does not stand open on Home');
  const more = (await h.text('#hn-more'))[0]; ok(/\d+ when you have time/.test(more || ''), 'the fold button stands under Needs you', more);
  if (more) {
    await h.press('#hn-more'); await wait(400);
    const fold = await h.page.evaluate(() => ({
      open: document.getElementById('hn-fold')?.getAttribute('data-open') === 'true',
      btn: document.getElementById('hn-more')?.innerText.replace(/\s+/g, ' ').trim() || '',
      text: document.getElementById('hn-fold')?.innerText.replace(/\s+/g, ' ').trim() || '',
      grey: document.querySelectorAll('#hn-fold .hn-need[data-level="grey"]').length,
    }));
    const wantLater = Number((/(\d+) when you have time/.exec(more) || [])[1] || 0);
    ok(fold.open && fold.btn === 'Show fewer' && fold.grey === wantLater && /when you have time/i.test(fold.text), 'the fold opens with everything that has time, as many rows as its button says', { more, fold });
  }
  await rowPress(ROW);
  await wait(1500); await kit.settled(h.page);

  await h.open(); ok(/balcony/.test(await row(ROW)), 'Open is not dealing with it: the row is still there', await row(ROW));
  await rowPress(ROW); await wait(1500);

  log('\nThe project');
  await h.shot('project-simple-1440-light');
  ok(/The order page stands/.test(await last()) && !/balcony/.test(await last()), 'the last handoff is the work', await last());
  ok(/^An idea from your phone Claude · .*no agent has seen it Ask for a balcony with evening sun It matters more than the distance to the water\. Give it to my agent Delete$/.test(await card()), 'the idea stands apart, as in the picture', await card());
  ok((await sums()).primaries === 1, 'one filled press on the page', await sums());
  await h.page.evaluate(() => { window.__copied = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied = t; } } }); });
  await h.press('#prj-idea-0-give'); await wait(800); await h.shot('continue-1440-light');
  const own = await h.page.evaluate(() => ({ on: document.getElementById('ct-what-own')?.checked, text: document.getElementById('ct-own')?.value }));
  ok(own.on && own.text === 'Ask for a balcony with evening sun. It matters more than the distance to the water.', 'Continue is open on Something else… with its words', own);
  ok(/no agent has seen it/.test(await card()), 'opened is not copied');
  await h.press('[data-ct-copy]'); await wait(1500);
  ok(/What I want now: Ask for a balcony/.test(await h.page.evaluate(() => window.__copied || '')), 'Copy has the words', await h.page.evaluate(() => window.__copied));
  await h.press(CLOSE); await h.shot('project-copied-1440-light');
  ok(/copied today/.test(await card()) && /Give it again/.test(await card()) && !/no agent has seen it/.test(await card()), 'copied: it stays, quiet, and says when', await card());
  ok((await h.page.evaluate(() => document.querySelectorAll('#prj-ideas [data-kit-btn="primary"]').length)) === 0, 'without a filled press');
  await h.open(); ok(!(await row(ROW)), 'Home asks for it no more');

  log('\nSeveral, and Delete');
  await idea('Second idea', 'second', 2e5, 'Short.'); await idea('Third idea', 'third', 1e5, 'Also short.'); await w.press();
  await h.open();
  ok(/^2 ideas from your phone web-shop · Third idea Open$/.test(await row(ROW)) && await snoozeOf(ROW) === 'Not now · back in 3 days', 'two new ones: one row, the newest named', [await row(ROW), await snoozeOf(ROW)]);
  await rowPress(ROW); await wait(1500);
  ok(/^Ideas from your phone.*Third idea.*Second idea.*Show 1 more idea ›$/.test(await card()) && !/balcony/.test(await card()), 'the newest two, the copied one a press away', await card());
  await h.press('#prj-ideas-all'); ok(/balcony/.test(await card()), 'and there it is');
  await h.press('#prj-idea-0-ask'); await h.shot('project-delete-asks');
  const dc = async () => (await h.text('.dc-card'))[0] || '';
  ok(/Delete this idea\?.*Third idea.*Trash/s.test(await dc()) && await h.page.evaluate(() => document.activeElement?.id === 'dc-keep'), 'Delete asks once, in the one delete card, the focus on Keep it', await dc());
  await h.press('#dc-keep'); ok(!(await dc()) && /Third idea/.test(await card()), 'Keep it keeps it');
  await h.press('#prj-idea-0-ask');
  await h.page.send('Fetch.disable');   // the press kit answers every DELETE itself; here the server of this invented world shall
  await h.press('#dc-go'); await wait(1200);
  ok(!/Third idea/.test(await card()) && /Second idea/.test(await card()) && !readdirSync(path.join(w.dir, 'domains/flower-shop/state/web-shop')).some((d) => d.startsWith('third')), 'deleted: only this one', await card());
  await h.press('[data-toast-key="in-the-trash"] .cur-toast-act button'); await wait(1500); ok(/Third idea/.test(await card()), 'Undo in the line brings it back', await card());
  await h.press('#prj-idea-0-ask'); await h.press('#dc-go'); await wait(1200); ok(!/Third idea/.test(await card()), 'and Delete works once more', await card());
  ok(/The order page stands/.test(await last()), 'the last handoff is where it was');

  log('\nDeleted or changed elsewhere while the card is open');
  const places = path.join(w.dir, 'domains/flower-shop/state/web-shop'), second = readdirSync(places).find((d) => d.startsWith('second'));
  const theFile = path.join(places, second, readdirSync(path.join(places, second)).find((d) => !d.startsWith('.')), 'current.md');
  await h.press('#prj-idea-0-ask');
  writeFileSync(theFile, readFileSync(theFile, 'utf8').replace(/Saved: \S+/, 'Saved: 2026-12-28T23:59:00.000Z').replace('> Second idea', '> Second idea, said anew'));
  await h.press('#dc-go'); await wait(1500);
  ok(/saved here meanwhile.*Second idea, said anew/s.test(await dc()), 'a newer idea under the name: the card reads it again', await dc());
  rmSync(path.join(places, second), { recursive: true });
  await h.press('#dc-go'); await wait(1500);
  ok(!(await dc()) && !/Second idea/.test(await card()) && /This idea is not here any more\./.test((await h.text('[data-toast-key="idea-gone"]'))[0] || ''), 'gone: the card closes, a plain sentence, the row leaves', [await dc(), await card()]);

  log('\nTwo under one name');
  await idea('A red door', 'same-name', 9e4, 'Red.'); await idea('A blue door', 'same-name', 8e4, 'Blue.'); await w.press(); await h.open(); await rowPress(ROW); await wait(1500); await h.shot('project-two-under-one-name');
  ok(/A blue door Blue\. Give it to my agent Delete .*A red door Red\. Give it to my agent Delete/.test(await card()) && !/earlier/.test(await card()), 'both stand there, each with its text and its own presses', await card());

  log('\nLook clears what came, not the idea');
  await idea('Fourth idea', 'fourth', 5e4, 'For Look.'); await w.press(); await h.open(); ok(/Fourth idea/.test(await row(ROW)), 'a new one is on Home', await row(ROW));
  await rowPress('cloud:came'); await wait(1200); const look = (await h.text('#reader-root'))[0] || '';
  ok(/Fourth idea/.test(look) && !/\b[Nn]ote\b/.test(look), 'Look shows it, and calls nothing a note', look.slice(0, 300));
  await h.open(); ok(/Fourth idea/.test(await row(ROW)) && !(await row('cloud:came')), 'after Look the idea still has its row', await h.text('#view-root .hn-need'));
  await rowPress(ROW); await wait(1500); ok(/Fourth idea/.test(await card()), 'and the idea is still on its project’s page', await card());

  log('\nPro, dark, narrow');
  await idea('Fifth idea', 'fifth', 1e4, 'For the pictures.'); await w.add(S.pages('Roses', [['roses', 'Roses'], ['tulips', 'Tulips']], { ago: 9000 })); await w.press();
  for (const [pro, width, theme] of [[true, 1440, 'dark'], [true, 1440, 'light'], [false, 1440, 'dark'], [false, 375, 'dark'], [false, 375, 'light'], [true, 375, 'dark'], [true, 375, 'light']]) {
    const name = `${pro ? 'pro' : 'simple'}-${width}-${theme}`;
    await h.open({ pro, width, theme, ms: pro ? 2500 : 1500 }); await h.shot('home-' + name);
    const r = await row(ROW), pages = await row('cloud:came'), fits = (await sums()).wide; let panel = true;
    if ((await h.text('#hn-more')).length) {
      await h.press('#hn-more'); await wait(400); await h.shot('see-all-' + name);
      panel = await h.page.evaluate(() => document.getElementById('hn-fold')?.getAttribute('data-open') === 'true' && /When you have time/i.test(document.getElementById('hn-fold')?.innerText || ''));
      await h.press('#hn-more'); await wait(400);
    }
    ok(/Fifth idea/.test(r) && /^2 new pages from your phone/.test(pages) && fits && panel, `Home ${name}: the rows, the panel, nothing cut`, { r, pages, fits, panel });
    if (pro) {
      const box = (await h.text('.hw-cloud'))[0] || '';
      ok(/Claude & ChatGPT/.test(box) && /web-shop left an idea /.test(box), `Home ${name}: what the phone left stands in the box Claude & ChatGPT, as an idea`, box);
      const gap = await h.page.evaluate(() => { const t = document.getElementById('hm-presence-h'), i = t?.nextElementSibling; return i ? Math.round(i.getBoundingClientRect().left - t.getBoundingClientRect().right) : null; });
      ok(gap !== null && gap >= 0 && gap <= 24, `Home ${name}: the (i) of “Who is working where” stands beside its title`, gap);
    }
  }
  for (const [pro, width, theme] of [[true, 1440, 'dark'], [false, 1440, 'dark'], [false, 375, 'dark'], [false, 375, 'light'], [true, 375, 'light']]) {
    const name = `${pro ? 'pro' : 'simple'}-${width}-${theme}`;
    await idea('Idea ' + name, 'n-' + name, 5000 - width, 'For the pictures.'); await w.press();
    await h.open({ pro, width, theme }); await rowPress(ROW); await wait(1500);
    await h.page.evaluate(() => document.getElementById('prj-ideas')?.scrollIntoView({ block: 'center' })); await h.shot('project-' + name);
    const s = await sums(); ok(/no agent has seen it/.test(await card()) && s.wide && s.primaries <= 1, `the project ${name}: the ideas, one filled press at most, nothing cut`, { s, card: (await card()).slice(0, 160) });
  }
} catch (err) { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 600)); }
if (b) await b.close(); if (srv) srv.stop();
log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0);
