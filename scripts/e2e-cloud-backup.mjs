#!/usr/bin/env node
/**
 * e2e-cloud-backup.mjs: Backup after a press that brought saves home, and its way back into Look, in a real browser with real
 * pointer presses (order F3). The app's real server; only /api/sync/* and /api/computers are answered in the page, in the shape
 * of the routes, so no GitHub is needed. Offline, invented data. SHOTS=<dir> keeps pictures.
 */
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as kit from './test-helpers/press-kit.mjs';
import { homePage, serve, weddingWorld } from './test-helpers/cloud-home-world.mjs';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log; console.error = console.warn = () => {};
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
if (!kit.findBrowser()) { log('⊘ e2e-cloud-backup: no browser found, skipped.'); process.exit(0); }
/** Runs in the page before the app: the answers of Backup, and which of its routes were asked. */
const STAND_IN = `(() => { const real = window.fetch, at = new Date().toISOString(); window.__asked = []; window.__cloud = { took: 3, more: false, held: null, made: [], left: [], waits: [], dropped: 0, stopped: null };
  const me = { key: 'install:t', name: 'Shop Mac', platform: 'darwin', installIds: ['t'], machineIds: [], publishable: true, published: { state: 'current' }, lastBackupAt: at, pending: 0 }, others = [{ key: 'install:a', name: 'Laptop', lastBackupAt: at, lastBackupKnown: true, waitingForIt: 0, savesWaiting: 0 }];
  const A = { '/api/sync/status': { configured: true, changesCount: 0, uncommittedCount: 0, unpushedCommits: 0, lastSync: at, repoUrl: 'https://github.com/you/x.git', workTreeShown: '~/Curator', needs: [], needsCount: 0, heldBack: 0, auto: { enabled: true }, job: null, lastHandoff: null },
    '/api/sync/overview': { ok: true, configured: true, headline: { wikiBackedUp: true, originals: { count: 3, bytes: 9 } }, thisComputer: me, remote: { repo: 'you/x', branch: 'main', domains: 2, files: 9, private: true, incoming: 0, incomingCheckedAt: at, incomingFrom: [] }, others, token: { state: 'works', checkedAt: at }, needs: [], primary: null, phone: { asOf: at, state: 'same', domains: 2, line: null } },
    '/api/computers': { ok: true, thisComputer: me, others, syncConfigured: true }, '/api/sync/remote-status': { configured: true, remoteChecked: true, behindFiles: 0, checkedAt: at }, '/api/sync/originals': { ok: true, count: 3, bytes: 9, domains: [], list: '', garbled: { count: 0 }, platform: 'darwin' },
    '/api/sync/pending': { configured: true, up: { total: 0, files: [], byDomain: {} }, down: { total: 0, files: [], byDomain: {} } }, '/api/sync/backup-report': { configured: true, nestedRepos: [], secretFiles: [] }, '/api/sync/auto': { ok: true, enabled: true }, '/api/sync/job': { running: null, last: null, phone: null } };
  window.fetch = async (u, o) => { const p = new URL(typeof u === 'string' ? u : u.url, location.href).pathname; window.__asked.push(p); const say = (x) => new Response(JSON.stringify(x), { headers: { 'content-type': 'application/json' } });
    if (p === '/api/sync/sync') { await new Promise((r) => setTimeout(r, 400)); return say({ pullResult: { pulled: true, filesChanged: 0, cloud: window.__cloud }, pushResult: { pushed: true, filesChanged: 13 } }); }
    return A[p] ? say(A[p]) : real(u, o); }; })();`;
let b = null, srv = null;
try {
  b = await kit.openBrowser();   // before the world: that sets HOME, and a browser with an empty one hangs
  const w = await weddingWorld(removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-cloud-backup-')))); w.key();
  srv = await serve(w); srv.theirs({ saves: 0 }); const h = await homePage(kit, b.conn, srv.origin), { page } = h;
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: STAND_IN });
  const open = async (o = {}) => { await h.open({ ms: 500, ...o }); await page.evaluate(() => localStorage.setItem('curator-next-view', 'sync')); await kit.reload(page); await new Promise((r) => setTimeout(r, 1500)); await kit.settled(page); };
  const line = async () => (await h.text('#syn-live'))[0] || '', row = async () => (await h.text('.syn-out[data-out="phone"]'))[0] || '';
  const until = async (re) => { for (let i = 0; i < 40 && !re.test(await line()); i++) await new Promise((r) => setTimeout(r, 200)); await kit.settled(page); };

  log('\nThe way back into Look');
  await open(); await h.shot('backup');
  ok(/^Claude & ChatGPT as of .* Look at what came in/.test(await row()) && (await h.text('#syn-look')).length === 1, 'the link stands in the row “Claude & ChatGPT”', await row());
  ok(!(await page.evaluate(() => window.__asked)).some((p) => p.startsWith('/api/cloud-saves')) && !(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /home\/look/.test(r.name)))), 'nothing of Look is asked or loaded before the press');
  await h.press('#syn-look'); ok((await h.text('#reader-root #lk')).length === 1, 'the press opens Look on the right', await h.text('#reader-root')); await h.shot('look');
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await kit.settled(page);
  ok(!(await h.text('#reader-root #lk')).length && await page.evaluate(() => !!document.querySelector('.syn-page')), 'closed, Backup is there as before');

  log('\nBack up now');
  await h.press('#btn-sync-now'); await until(/came home/); await h.shot('after');
  ok(/Your knowledge is backed up 3 saves from Claude & ChatGPT came home\. Sent 13, just now\./.test(await line()), 'three saves came home, and what was sent', await line());
  await page.evaluate(() => { window.__cloud = { ...window.__cloud, took: 120, more: true }; }); await h.press('#btn-sync-now'); await until(/more saves are waiting/); await h.shot('more');
  ok(/Backed up, but more saves are waiting 120 saves from Claude & ChatGPT came home\. More wait: press Back up now again\./.test(await line()) && (await h.text('#btn-sync-now')).length === 1, 'too many for one press: said, with the one button', await line());

  log('\nNarrow, dark');
  await open({ width: 375, theme: 'dark' }); await h.shot('backup-375');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.syn-out')].every((e) => e.scrollWidth <= e.clientWidth + 1)), 'at 375 px nothing is cut');
  await h.press('#syn-look'); ok((await h.text('#reader-root #lk')).length === 1, 'and the link can be pressed');
} catch (err) { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 600)); }
if (b) await b.close(); if (srv) srv.stop();
log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0);
