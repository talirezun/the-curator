#!/usr/bin/env node
/**
 * e2e-cloud-look.mjs: Look, the reader on the right with what came from Claude & ChatGPT, in a real browser with real pointer
 * presses (order F2). The saves are made by the app's own parts. Offline, invented data. SHOTS=<dir> keeps pictures.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as kit from './test-helpers/press-kit.mjs';
import { S, homePage, serve, weddingWorld } from './test-helpers/cloud-home-world.mjs';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log; console.error = console.warn = () => {};
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
if (!kit.findBrowser()) { log('⊘ e2e-cloud-look: no browser found, skipped.'); process.exit(0); }
let b = null, srv = null;
try {
  b = await kit.openBrowser();   // before the world: that sets HOME, and a browser with an empty one hangs
  const w = await weddingWorld(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-cloud-look-')))); w.key();
  await w.add(S.pages('Roses <i>for</i> the arch', [['roses-'.repeat(50), 'Roses']], { app: 'chatgpt', ago: 20 * 3600e3 }));   // no file can have such a name: this text cannot become a page
  await w.press();
  srv = await serve(w); srv.theirs({ saves: 0 }); const h = await homePage(kit, b.conn, srv.origin);
  const all = async () => (await h.text('#lk'))[0] || '', save = async (t) => (await h.text('.lk-save')).find((x) => x.includes(t)) || '';
  await h.open(); await h.press('.hn-need[data-need="cloud:came"] .hn-acts button'); await h.shot('look');
  const t = await all();
  ok((await h.text('.kit-drawer-title, #reader-root h2'))[0] === 'From Claude & ChatGPT' && /7 saves, the newest (today|yesterday) at \d\d:\d\d/.test((await h.text('#reader-root'))[0]), 'the reader on the right: From Claude & ChatGPT, how many, since when', (await h.text('#reader-root'))[0]?.slice(0, 200));
  ok(/The plan of Wedding season · not read by you yet/.test(t) && /T-003 · Letter to the growers · claude · T-001|T-003 · Letter to the growers · claude/.test(t) && /Until then agents see it as unread/.test(t), 'the plan on top, as a person reads it', t.slice(0, 500));
  ok(/Claude · today at|Claude · yesterday at/.test(await save('Table flowers and what they cost')) && /3 pages: Table flowers ?›? · Price per table ?›? · Peony/.test(await save('Table flowers and what they cost')) && /Undo$/.test(await save('Table flowers and what they cost')), 'the newest save: its name, app, time, its pages, Undo', await save('Table flowers and what they cost'));
  ok((await h.text('[data-lk="undo"]')).length === 1 && /ChatGPT .* handoff/.test(await save('Five town halls')), 'Undo stands once; a handoff of a brain started there is called one, with its headline', await save('Five town halls'));
  ok(/add only to brains you start there/.test(t), 'the limit stands in plain words');
  ok(/Nothing could be made of this text/.test(t), 'a text nothing became of is said');
  // From here on the page's own requests can be held, counted, or answered by us: answers a real server gives once in years.
  const between = () => h.page.evaluate(() => { const real = window.fetch; window.__one = 0; window.__say = null; window.fetch = async (u, o) => { const url = String(u && u.url || u); if (url.includes('/cloud-saves/one')) { window.__one++; await new Promise((r) => setTimeout(r, 1200)); } const say = window.__say; if (say && url.includes(say.of)) { return new Response(JSON.stringify(say.body), { status: say.status, headers: { 'content-type': 'application/json' } }); } return real(u, o); }; }); await between();
  const say = (o) => h.page.evaluate((x) => { window.__say = x; }, o);
  await kit.settled(h.page); await kit.pressSel(h.page, '[data-lk="text"]'); await kit.pressSel(h.page, '[data-lk="text"]'); await new Promise((r) => setTimeout(r, 1800)); const sent = await h.page.evaluate(() => window.__one);
  ok(sent === 1 && (await h.text('.lk-text')).length === 1, 'TWO QUICK PRESSES on its text: one request, and it is open', [sent, (await h.text('.lk-text')).length]);
  await h.press('[data-lk="text"]'); await h.press('[data-lk="text"]'); await new Promise((r) => setTimeout(r, 1300)); ok(/Roses <i>for<\/i> the arch/.test(await all()) && (await h.text('[data-lk="copy"]')).length === 1, 'its whole text, as written, with Copy', (await all()).slice(-500));

  log('\nA page, and back');
  await h.press('[data-lk="more"]'); ok(/Bridal bouquet.*Arch.*Ribbon/.test(await save('Ideas from the train')), 'and 2 more: all pages', await save('Ideas from the train'));
  await h.press('.lk-save [data-path="concepts/table-flowers.md"]'); ok(/About table flowers/.test((await h.text('#reader-root'))[0]), 'a page opens in the same reader');
  await h.press('[data-lk-return]'); ok(/The plan of Wedding season/.test(await all()), 'and a press leads back to Look');

  log('\nI have read it');
  await h.press('[data-lk="read"]'); ok(!/not read by you yet/.test(await all()) && !w.read('wedding-season/state/project.md.from-cloud') && /Letter to the growers/.test(w.read('wedding-season/state/project.md')), 'the plan is the brief now, and gone from Look');

  log('\nUndo, once by somebody else changed, once done');
  const f = 'wedding-season/wiki/concepts/table-flowers.md', was = w.read(f); w.write(f, `${was}\nHis own line.\n`);
  await h.press('[data-lk="undo"]'); ok(/Nothing was undone/.test(await save('Table flowers and what they cost')) && /His own line/.test(w.read(f)), 'he wrote in the page: refused, said at the save, his line stays', await save('Table flowers and what they cost'));
  w.write(f, was); const row = () => save('Table flowers and what they cost');
  const answered = async (status, body, of = '/undo') => { await say({ of, status, body }); await h.press('[data-lk="undo"]'); await say(null); return row(); };
  const mid = await answered(409, { error: 'Peony changed while the undo was unfinished.', code: 'undo-conflict' }), plain = await answered(409, { error: 'Peony was changed.', code: 'undo-conflict', conflicts: [{ page: 'Peony' }] }), twice = await answered(409, { error: 'This change was already undone.', code: 'undo-not-ready' });
  ok(/Nobody can say/.test(mid) && !/Nothing was undone/.test(mid) && /Nothing was undone/.test(plain), 'STOPPED IN THE MIDDLE is not "Nothing was undone"; refused before is', [mid, plain]);
  ok(/This change was already undone\./.test(twice) && !/Nothing was undone/.test(twice), 'already undone: just that', twice);
  await h.press('[data-lk="undo"]'); await h.shot('look-undone');
  ok(!w.read(f) && /Undone\. After the next Back up now its text is only in GitHub’s history/.test(await save('Table flowers and what they cost')), 'undone: the page is gone, and what becomes of the text is said', await save('Table flowers and what they cost'));

  log('\nHome afterwards');
  const W = await import('../src/brain/working-state.js');
  await W.saveWorkingState('wedding-season', { project: 'wedding-season', scope: 'codex', harness: 'Codex', headline: 'Ready here', nowState: 'Ready.', nextSteps: ['Start'] });
  await h.open(); ok(!(await h.text('.hn-need[data-need="cloud:came"]')).length, 'the row is gone once Look was opened');
  const planRow = (await h.text('.hn-need[data-need="cloud:plan:wedding-season"]'))[0] || '';
  const planSnooze = await h.page.evaluate(() => document.querySelector('.hn-need[data-need="cloud:plan:wedding-season"] [data-put-away]')?.getAttribute('aria-label') || '');
  ok(/^Project wedding-season has a plan 3 tasks, for Claude and ChatGPT Orchestrate it$/.test(planRow) && planSnooze === 'Not now · back in 3 days', 'the plan is read: it can start', [planRow, planSnooze]);
  await h.press('.hn-need[data-need="cloud:plan:wedding-season"] .hn-acts button'); await h.open(); ok(!(await h.text('.hn-need[data-need^="cloud:plan"]')).length, 'opened once, it is not said again');
  await w.add(S.pages('New roses', [['new-roses', 'New roses'], ['how-it-works', 'How it works']], { ago: 1000 })); await w.press(); await h.open({ width: 375, theme: 'dark' }); await h.press('.hn-need[data-need="cloud:came"] .hn-acts button'); await h.shot('look-375');
  ok(await h.page.evaluate(() => { const r = document.getElementById('lk'); return !!r && document.documentElement.scrollWidth <= innerWidth && r.scrollWidth <= r.clientWidth + 1; }), 'at 375 px, dark: nothing is cut');
  await h.press('[data-path="concepts/how-it-works.md"]'); ok(/About how it works/i.test((await h.text('#reader-root'))[0]), 'a page called "How it works" stands there, and opens', (await h.text('#reader-root'))[0]?.slice(0, 200));

  log('\nBring it back, stopped while it wrote');
  rmSync(w.at('wedding-season/wiki/concepts/new-roses.md')); await w.add(S.pages('One more', [['one-more', 'One more']], { ago: 500 })); await w.press(); await h.open(); await h.press('.hn-need[data-need="cloud:came"] .hn-acts button'); await between();
  await say({ of: '/bring-back', status: 409, body: { ok: false, why: 'io' } }); await h.press('[data-lk="back"]'); const back = await save('New roses');
  ok(/Nobody can say/.test(back) && !/Nothing was changed/.test(back), 'nobody can say what it wrote: never "Nothing was changed"', back);

  log('\nProject card, Undo-off wording, and no scroll jump');
  w.settings({ domains: ['wedding-season', 'flower-shop'] });
  await (await import('../src/brain/working-state.js')).createProject('flower-shop', 'web-shop', {});
  await w.add(['save_working_state', { domain: 'flower-shop', project: 'web-shop', headline: 'Cart ready', now_state: 'Cart works.' }, { brain: 'home:flower-shop', project: 'web-shop', scope: 'claude', app: 'claude', ago: 400 }]);
  await w.add(S.pages('Tulips', [['tulips', 'Tulips']], { ago: 350 }));
  await w.add(S.pages('Daisies', [['daisies', 'Daisies']], { ago: 300 }));
  await w.press(); await h.open(); await h.press('.hn-need[data-need="cloud:came"] .hn-acts button');
  const projHead = await h.page.evaluate(() => [...document.querySelectorAll('#lk .kit-drawer-card')].find((c) => c.innerText.includes('Cart ready'))?.querySelector('.kit-drawer-card-h')?.innerText.replace(/\s+/g, ' ').trim() || '');
  ok(/^web-shop\b/.test(projHead) && !/Flower shop/.test(projHead), 'a note stands under its project, not under the brain', projHead);
  await h.press('[data-lk="undo"]'); const tulips = await save('Tulips');
  ok(/This computer has no copy of how it was before\./.test(tulips) && !/renamed/.test(tulips), 'after Undo, the next save says there is no copy, without guessing a rename', tulips);
  const had = await h.page.evaluate(() => [...document.querySelectorAll('#lk [data-save]')].map((x) => x.dataset.save));
  const beforeMore = await h.page.evaluate(() => { const sc = document.querySelector('#reader-root .kit-drawer-scroll'), btn = document.querySelector('#lk [data-lk="more"][data-k^="brain "]'); btn.scrollIntoView({ block: 'center' }); return sc.scrollTop; });
  await h.press('#lk [data-lk="more"][data-k^="brain "]');
  const afterMore = await h.page.evaluate((prev) => { const sc = document.querySelector('#reader-root .kit-drawer-scroll'), firstNew = [...document.querySelectorAll('#lk [data-save]')].find((x) => !prev.includes(x.dataset.save)); return { top: sc.scrollTop, focused: document.activeElement === firstNew, active: document.activeElement?.dataset.save || document.activeElement?.id }; }, had);
  ok(beforeMore > 50 && Math.abs(afterMore.top - beforeMore) <= 2 && afterMore.focused, 'Show n more keeps scroll place and focuses the first new row', { beforeMore, afterMore });
  const beforeBack = await h.page.evaluate(() => { const sc = document.querySelector('#reader-root .kit-drawer-scroll'), link = document.querySelector('#lk [data-lk="page"][data-path="concepts/town-hall.md"]'); link.scrollIntoView({ block: 'center' }); return sc.scrollTop; });
  await h.press('#lk [data-lk="page"][data-path="concepts/town-hall.md"]'); await h.press('[data-lk-return]');
  const afterBack = await h.page.evaluate(() => { const sc = document.querySelector('#reader-root .kit-drawer-scroll'), link = document.querySelector('#lk [data-lk="page"][data-path="concepts/town-hall.md"]'); return { top: sc.scrollTop, focused: document.activeElement === link, active: document.activeElement?.dataset.path || document.activeElement?.id }; });
  ok(beforeBack > 50 && Math.abs(afterBack.top - beforeBack) <= 2 && afterBack.focused, 'back from a page restores scroll place and focuses the pressed link', { beforeBack, afterBack });
} catch (err) { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 600)); }
if (b) await b.close(); if (srv) srv.stop();
log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0);
