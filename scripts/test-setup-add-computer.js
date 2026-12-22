#!/usr/bin/env node
/**
 * test-setup-add-computer.js — OFFLINE. v4.17.0 (package F; owner A2 + A3,
 * picture r3 WITHOUT its fast-lane card): "Add this computer" and the Backup
 * section.
 *
 *   §1 three steps: Backup → agent harness → project folders (the rail).
 *   §2 step 1 on a computer without Backup: the same GitHub repository and
 *      "Start from GitHub's copy" (mode `pull`, sent to the existing route);
 *      with Backup: "Connected to your backup on GitHub" and How it travels
 *      (GET /travel: this computer live, the other "as of its backup", the
 *      app-closed note). NO fast-lane card ("Keep your computers in step") —
 *      a later step (contract §1.2).
 *   §3 step 2: what never travels — each harness here with ONE "Connect…"
 *      (it opens the harness flow and comes BACK here), and the API key
 *      (keys never travel; "Only using agents?"), §9.5.
 *   §4 step 3: each project's folder here ("Set the folder…" → the folder
 *      flow, back here); Done says it.
 *   §5 A3: Backup is under More until Backup has seen a second computer, then
 *      counted in the main list; its item opens "Add this computer".
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { flow as AC, STEPS, backupConnected, folderNeeds, harnessRows } from '../src/public/next/views/setup/flows/add-computer.js';
import { setupTarget } from '../src/public/next/views/setup/target.js';
import { setupScreen } from './test-helpers/setup-screen.mjs';
import { anotherFlow } from '../src/public/next/views/setup/flows/add-computer.js';
import { setStrictVocab } from '../src/public/next/shared/status.js';

setStrictVocab(true);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fx = (n) => JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/setup-api/v2', n + '.json'), 'utf8'));
let passed = 0, failed = 0;
function ok(c, m, d) { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? ' — ' + JSON.stringify(d).slice(0, 500) : '')); } }
const section = (t) => console.log('\n' + t);
const FIRST = fx('overview-first-run');
const MINI = fx('overview-macmini');
function fakeApi(ov, routes, values) {
  const log = { req: [], open: [], changed: [], page: [] };
  const ans = (m, u, b) => { log.req.push({ m, u, b }); const k = Object.keys(routes || {}).find((r) => u.indexOf(r) === 0); return Promise.resolve(k ? routes[k] : null); };
  return { log, api: { get: (u) => ans('GET', u), post: (u, b) => ans('POST', u, b), put: (u, b) => ans('PUT', u, b), del: (u) => ans('DELETE', u),
    render() {}, refresh: async () => ov, clear() {}, set() {}, changed: (d) => log.changed.push(d), finish() {}, focus: () => false, open: (t, o) => log.open.push([t, o]),
    page: (k) => log.page.push(k), copy: async () => true, download() {}, value: (id) => (values || {})[id] || '', overview: () => ov, isCurrent: () => false, hidden: () => true } };
}
const el = (a) => ({ getAttribute: (k) => (a && k in a ? a[k] : null) });
const T = setupTarget({ section: 'backup', item: 'backup', flow: 'add-computer' });

section('§1 three steps');
ok(STEPS.join() === 'Backup,Agent harness,Project folders' && T.valid && T.section === 'backup', 'Backup → agent harness → project folders, from the Backup section');

section('§2 step 1');
{
  const st = AC.init(T);
  ok(!backupConnected(FIRST) && backupConnected(MINI), 'Backup connected is the overview\'s backup item');
  for (const pro of [false, true]) {
    const h = AC.html(st, { pro, overview: FIRST });
    ok(/Start from GitHub’s copy/.test(h) && /id="su-bk-repo"/.test(h) && /type="password"[^>]*id="su-bk-token"|id="su-bk-token"/.test(h) && !/su-bk-mode-push/.test(h), (pro ? 'Pro' : 'Simple') + ': the same repository, a GitHub token, and "Start from GitHub\'s copy" — no other start offered');
    ok(!/Keep your computers in step|fast lane|kept in step/i.test(h), (pro ? 'Pro' : 'Simple') + ': NO fast-lane card (a later step)');
  }
  ok(/This only downloads your knowledge folder: nothing on GitHub changes\./.test(AC.html(AC.init(T), { pro: false, overview: FIRST })), 'P13: the step says that it only downloads (proved in test-sync-connect-safety 12b)');
  const { api, log } = fakeApi(MINI, { '/api/sync/preflight': { ok: true, overwriteCount: 0 }, '/api/sync/setup': { success: true, settled: 'This computer’s “a.pdf” is kept beside GitHub’s.' }, '/api/setup/connect/travel': fx('travel-two-computers') },
    { 'su-bk-repo': 'https://github.com/you/brain', 'su-bk-token': 'ghp_' + 'y'.repeat(36) });
  await AC.press('bk-connect', el({}), st, api);
  const setup = log.req.find((r) => r.u === '/api/sync/setup');
  ok(setup && setup.b.mode === 'pull' && setup.b.confirmOverwrite === false, 'connect sends mode "pull" and never confirms an overwrite', setup && setup.b);
  ok(/Connected to your backup on GitHub[^]*“a\.pdf” is kept beside/.test(AC.html(st, { pro: false, overview: { ...MINI, sections: MINI.sections.map((s) => (s.id === 'backup' ? { ...s, state: 'ready' } : s)) } })), 'copies the connect kept are said under it');
  ok(!JSON.stringify(st).includes('ghp_'), 'the token is not kept');
  ok(st.travel && st.travel.ok, 'then How it travels is read (GET /travel)');
  const h = AC.html(st, { pro: false, overview: MINI });
  ok(/Connected to your backup on GitHub/.test(h) && /How it travels/.test(h) && /Mac mini/.test(h) && /MacBook Pro/.test(h), 'r3: "Connected to your backup on GitHub" and How it travels, both computers');
  ok(/carries changes while it is open/.test(h), 'the view says when the app is closed (always)');
  ok(/never travel, so each computer sets them once/.test(h) && /id="su-continue"/.test(h), 'the next step is said, with Continue');
}

section('§3 step 2');
{
  const st = Object.assign(AC.init(T), { step: 2 });
  const h = AC.html(st, { pro: false, overview: MINI });
  const hs = harnessRows(MINI);
  ok(hs.length === 3 && /Antigravity/.test(h) && (h.match(/>Connect…</g) || []).length === hs.filter((x) => x.state !== 'ready').length, 'each harness on this computer, ONE "Connect…" for each not connected', (h.match(/>Connect…</g) || []).length);
  const { api, log } = fakeApi(MINI);
  await AC.press('harness', el({ 'data-su-value': 'antigravity' }), st, api);
  ok(log.open.length === 1 && log.open[0][0].flow === 'harness' && log.open[0][0].args.harness === 'antigravity' && log.open[0][1].returnTo === true, 'it opens the harness flow and comes BACK here (returnTo)', log.open);
  const f = Object.assign(AC.init(T), { step: 2 });
  const hf = AC.html(f, { pro: false, overview: FIRST });
  ok(/Keys never travel\. Only using agents\? You don’t need one\./.test(hf) && /Add an API key…/.test(hf), '§9.5: the API key step, skippable');
}

section('§4 step 3');
{
  const st = Object.assign(AC.init(T), { step: 3 });
  const needs = folderNeeds(MINI);
  const h = AC.html(st, { pro: false, overview: MINI });
  ok(needs.length >= 1 && (h.match(/>Set the folder…</g) || []).length === needs.length, 'each project whose folder is not set here, ONE "Set the folder…"');
  const { api, log } = fakeApi(MINI);
  await AC.press('folder', el({ 'data-su-value': 'exhibit/exhibit-site' }), st, api);
  ok(log.open[0][0].flow === 'folder' && log.open[0][0].args.project === 'exhibit-site' && log.open[0][1].returnTo, 'the folder flow, then back here');
  await AC.press('done', el({}), st, api);
  ok(st.done && log.changed.length === 1 && /This computer is added/.test(AC.html(st, { pro: false, overview: MINI })), 'Done: said, and setup-changed once');
}

section('§0 A2: a first run, and a computer that has its backup');
{
  const h = setupScreen(FIRST, { at: 'backup' });
  const yes = /id="su-from-github"[^>]*data-su-target="([^"]+)"/.exec(h);
  const t = yes ? setupTarget(JSON.parse(yes[1].replace(/&quot;/g, '"'))) : null;
  ok(/Already using The Curator on another computer\?/.test(h) && t && t.flow === 'add-computer' && /Get it from GitHub…/.test(h), '“Already using The Curator on another computer?” stands on GitHub and your computers, and opens Add this computer');
  ok(/href="https:\/\/github\.com\/new\?[^"]*visibility=private"/.test(h) && /Needs a free private repository/.test(h), 'C1 F7: Backup says that a private repository comes first, with the link to make one');
  const mini = setupScreen(MINI, { at: 'backup' });
  ok(!/su-from-github|su-backup-connect/.test(mini) && /id="su-add-computer"/.test(mini), 'connected: neither is offered; another computer is');
  const p = anotherFlow.html({}, { overview: MINI });
  ok(/on the other computer/.test(p) && /press <b>Get it from GitHub<\/b>/.test(p) && /example\/knowledge-backup/.test(p) && /data-su-value="https:\/\/github\.com\/example\/knowledge-backup"/.test(p), 'Add another computer: what to do there, with the repository’s address to copy');
  // P15: just connected, the fast lane's question is asked as when the step opens connected.
  const st = AC.init(T);
  const { api, log } = fakeApi(MINI, { '/api/sync/preflight': { ok: true, overwriteCount: 0 }, '/api/sync/setup': { success: true }, '/api/setup/connect/travel': fx('travel-two-computers'), '/api/sync/lane': { ok: true, on: false } }, { 'su-bk-repo': 'https://github.com/you/brain', 'su-bk-token': 'ghp_' + 'y'.repeat(36) });
  await AC.press('bk-connect', el({}), st, api);
  ok(log.req.some((r) => r.u === '/api/sync/lane') && /Keep your computers in step automatically\?/.test(AC.html(st, { pro: false, overview: MINI })), '★ P15: right after Connect “Keep your computers in step automatically?” is asked');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
