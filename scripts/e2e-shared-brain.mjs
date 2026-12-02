#!/usr/bin/env node
/**
 * e2e-shared-brain.mjs — the Domain page's Shared Brain TAB on the kit
 * (v4.7.0, CONTRACT-sharedbrain-v470), DRIVEN IN A REAL BROWSER (LIVE_LOCAL).
 *
 * Starts the app on a free port against an ISOLATED world
 * (scripts/test-helpers/sb-world.mjs: its own user-data and domains dirs, a FAKE
 * HOME, CURATOR_NO_OPEN) with the model AND GitHub stubbed
 * (scripts/test-helpers/sb-model-stub.mjs): no provider call and no GitHub
 * call can leave the machine, and the stub's refusal log is asserted empty.
 * The local-folder brain makes a REAL push, synthesis and pull possible
 * offline. Every press is a REAL pointer press: the control is hit-tested at
 * its centre with elementFromPoint and CDP mouse events are dispatched there —
 * never el.click() (v4.5.0's B1).
 *
 *   · Simple, a new admin brain (Early Computing → "Lab Notes"): the identity
 *     row, the ONE sentence, the Next steps checklist, What leaves, Send with
 *     its D9 price; the checklist's Send… and the row's open ONE confirm under
 *     the Send row (focus on Cancel, back to the opener) → Send → the real
 *     push through the stub, its outcome on the row, focus on Send…, step 1 ✓;
 *     Run synthesis… IN SIMPLE from step 3 (owner, 2026-11-29) → confirm with
 *     the per-pair price → the real synthesis; Pull → the real pull; the
 *     checklist leaves; Turn on Pro › → the figure strip, members, the Admin
 *     card; Pro off again keeps every outcome;
 *   · a member brain whose token GitHub rejects (Night Sky → "Star Club"):
 *     skipped pages, Check now → the rejection notice, Replace token open and
 *     focused;
 *   · an admin GitHub brain (Reading → "Reading Group"): Invite… opens the
 *     Invite step at 2; the helper (Collaborators link, the invite token, the
 *     token advice), step 2 ✓;
 *   · a domain in none (Notes), the flag OFF on a second server: "···" › Join a
 *     Shared Brain… turns the flag on and opens the wizard IN PLACE (B-SB1),
 *     this domain pre-ticked (walked to the domains step); "···" › Start a new Shared Brain… the same in
 *     create mode;
 *   · 375 px: no sideways scroll, both modes; focus never on body after a press.
 *
 *   node scripts/e2e-shared-brain.mjs [--shots <dir>] [--keep]
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { buildSbWorld, startSbServer, SB_IDS, SB_ADMIN_TOKEN } from './test-helpers/sb-world.mjs';

const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 220) : '')); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 900) : '')); }
  return !!ok;
}
if (!findBrowser()) {
  console.log('⊘ e2e-shared-brain: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
async function boot(opts) {
  const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-sb-'));
  const w = buildSbWorld(base, opts);
  const stubLog = path.join(base, 'stub.log');
  writeFileSync(stubLog, '');
  const port = await freePort();
  const child = startSbServer(w, port, { SB_STUB_LOG: stubLog });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const origin = `http://localhost:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  return { w, base, stubLog, child, origin, log: () => log };
}

const A = await boot({});
let B = null;
let browser = null;
let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 1000, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });

  const until = async (label, fn, arg, ms = 20000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null;
      try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(120);
    }
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast], .model-gone-banner').forEach((t) => { t.style.display = 'none'; }));
    await delay(250);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const key = async (k, code, keyCode) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode });
  };
  // ── THE REAL POINTER (e2e-chat's press rule) ────────────────────────────
  const hitTest = (sel, which = 0) => page.evaluate((s, wi) => {
    const all = [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length);
    const el = wi === 'last' ? all[all.length - 1] : all[wi];
    if (!el) return { ok: false, why: 'missing' };
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return { ok: false, why: 'no box' };
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    const top = document.elementFromPoint(x, y);
    const hit = !!top && (top === el || el.contains(top));
    const d = (n) => (n ? (n.tagName + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).join('.') : '')).slice(0, 90) : 'null');
    return { ok: hit, x, y, why: hit ? '' : 'covered by ' + d(top), target: d(el) };
  }, sel, which);
  const press = async (sel, which = 0) => {
    const h = await hitTest(sel, which);
    if (!h.ok) throw new Error('real-pointer press refused on ' + sel + ' [' + which + ']: ' + h.why);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    return h;
  };
  const active = () => page.evaluate(() => { const a = document.activeElement; return a ? { body: a === document.body, id: a.id || '', key: a.getAttribute && a.getAttribute('data-sb-key'), text: (a.textContent || '').trim().slice(0, 40) } : null; });
  const notBody = async () => { const a = await active(); return !!a && !a.body; };
  const tabWords = () => page.evaluate(() => { const h = document.getElementById('dm-shared-host'); return h ? h.innerText.replace(/\s+/g, ' ') : ''; });
  const noSideways = () => page.evaluate(() => {
    const m = document.querySelector('main.main') || document.scrollingElement;
    return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
  });
  const LAB = '[data-conn-id="' + SB_IDS.lab + '"]';
  const openDomain = async (slug) => {
    await press('.dm-row[data-domain-slug="' + slug + '"]');
    await until('the domain ' + slug, (s) => { const r = document.querySelector('.dm-row[data-domain-slug="' + s + '"]'); return r && (r.getAttribute('aria-current') || r.className.includes('active')) && !!document.querySelector('[data-kit-tabs="dmt"]'); }, slug, 20000);
    await delay(700);
  };
  const openSharedTab = async () => {
    await until('the Shared Brain tab', () => !!document.getElementById('dmt-tab-shared'), null, 15000);
    await press('#dmt-tab-shared');
    await until('the Shared Brain panel', () => { const p = document.getElementById('dm-shared-fold'); return p && !p.hidden && !!document.querySelector('#dm-shared-host .sbp'); }, null, 15000);
    await delay(400);
  };
  const setProServer = async (origin, on) => {
    await page.evaluate(async (v) => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v ? 'pro' : 'simple' }) }); }, on);
  };

  await page.navigate(A.origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'domains'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await page.navigate(A.origin);
  await until('the Domain page', () => !!document.querySelector('[data-kit-tabs="dmt"]') && !!document.querySelector('.kit-op-status'), null, 40000);
  await delay(800);

  // ── 1. Simple, a new admin brain ─────────────────────────────────────────
  console.log('\n1. Simple — a new admin brain (Early Computing → Lab Notes)');
  await openDomain('early-computing');
  await openSharedTab();
  await until('the price', () => /about \$/.test(document.getElementById('dm-shared-host').innerText), null, 15000);
  let t = await tabWords();
  step('opens in Simple', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off'));
  step('the identity row: name, role, "23 to send", where it goes', /Lab Notes/.test(t) && /\badmin\b/.test(t) && /23 to send/.test(t) && /a folder on this computer/.test(t), t.slice(0, 200));
  step('ONE status sentence from real state', /You have 23 pages ready to send\. You have not run a synthesis yet, so the shared wiki is empty until you do\./.test(t));
  step('the Next steps checklist: Send · Run a synthesis · Get updates (no invite step on a local-folder brain)',
    await page.evaluate((s) => [...document.querySelectorAll(s + ' [data-sb-step]')].map((x) => x.getAttribute('data-sb-step')).join() === 'send,synth,pull', LAB));
  step('What leaves this computer, in words', /never your sources, and never your other domains/.test(t));
  step('Send: the D9 price as a range, said it spends credits', /Push summarises each page with .+, which spends API credits: about \$[\d.]+–\$[\d.]+ for 23 pages\./.test(t), (t.match(/Push summarises[^.]*\.[^.]*\./) || [''])[0]);
  step('no internal id and no "cohort" on the tab', !/\bfellow\b|\bcohort\b|aa11bb22/i.test(t));
  step('admin in Simple: the owner\'s sentence (rotate and remove are Pro\'s) + Turn on Pro ›', /You are this brain’s admin\. Rotating the admin token and removing a member are in Pro\./.test(t));
  step('What leaves this computer is said once (no meta line repeating it)', (t.match(/never your sources/g) || []).length === 1, (t.match(/never your sources/g) || []).length);
  step('owner decision: Run synthesis is a row in Simple, right after Send',
    await page.evaluate((s) => [...document.querySelectorAll(s + ' .sbp-rows [data-sb-item]')].map((x) => x.getAttribute('data-sb-item')).join().startsWith('leaves,send,synth,pull'), LAB)
    && await page.evaluate((s) => !!document.querySelector(s + ' .sbp-rows [data-sb-item="synth"] [data-sb-action="synthesize-open"]'), LAB));
  step('…and the checklist\'s step 3 runs it in Simple (no Turn on Pro there)',
    await page.evaluate((s) => !!document.querySelector(s + ' [data-sb-step="synth"] [data-sb-action="synthesize-open"]') && !document.querySelector(s + ' [data-sb-step="synth"] [data-sb-act="pro-on"]'), LAB));
  step('rotate and revoke stay in Pro', !/Rotate admin token…|Revoke…/.test(t));
  step('the checklist\'s Send… is primary, the row\'s secondary',
    await page.evaluate((s) => document.querySelector(s + ' [data-sb-step="send"] .btn').classList.contains('btn-primary')
      && document.querySelector(s + ' [data-sb-item="send"] .kit-row-act').classList.contains('btn-secondary'), LAB));
  await shot('simple-admin-new-1440');

  // Item 2: the checklist's Send… and the row's open the SAME confirm, in the same place.
  const confirmPlace = () => page.evaluate((s) => {
    const all = [...document.querySelectorAll('.sbp-confirm')];
    const c = all[0];
    return all.length === 1 && !!c.closest(s + ' [data-sb-item="send"]') ? c.textContent.replace(/\s+/g, ' ').trim() : '';
  }, LAB);
  await press(LAB + ' [data-sb-step="send"] .btn');
  await until('the push confirm', () => !!document.querySelector('.sbp-confirm'), null, 5000);
  let a = await active();
  const fromStep = await confirmPlace();
  step('checklist Send…: ONE confirm, under the Send row, focus on its Cancel', !!fromStep && a && /:push-cancel$/.test(a.key || ''), JSON.stringify(a));
  await press('.sbp-confirm [data-sb-action="push-cancel"]');
  await delay(300);
  a = await active();
  step('…Cancel gives focus back to the checklist\'s Send…', a && /:step-send$/.test(a.key || '') && !(await page.evaluate(() => !!document.querySelector('.sbp-confirm'))), JSON.stringify(a));

  await press(LAB + ' [data-sb-item="send"] .kit-row-act');
  await until('the push confirm', () => !!document.querySelector('.sbp-confirm'), null, 5000);
  a = await active();
  step('row Send…: opens the confirm at the press, focus on Cancel (never body)', a && a.key && /:push-cancel$/.test(a.key), JSON.stringify(a));
  step('…the SAME confirm in the same place as the checklist\'s', (await confirmPlace()) === fromStep, fromStep.slice(0, 120));
  t = await tabWords();
  step('the confirm: pages, domain, model, price, "Nothing has been sent yet."', /Send 23 pages from Early Computing\? Each is summarised with .+ — this spends API credits, about \$[\d.]+–\$[\d.]+ for 23 pages\. Nothing has been sent yet\./.test(t),
    (t.match(/Send 23 pages[^?]*\?[^]*?yet\./) || [''])[0]);
  await shot('simple-push-confirm-1440');
  await press('.sbp-confirm [data-sb-action="push-cancel"]');
  await delay(300);
  a = await active();
  step('Cancel: the confirm closes, focus back on the row\'s Send…', a && /:push-open$/.test(a.key || '') && !(await page.evaluate(() => !!document.querySelector('.sbp-confirm'))), JSON.stringify(a));
  await press(LAB + ' [data-sb-item="send"] .kit-row-act');
  await until('the push confirm', () => !!document.querySelector('.sbp-confirm'), null, 5000);
  await press('.sbp-confirm [data-sb-action="push-confirm"]');
  await until('the push outcome', (s) => /Sent\./.test((document.querySelector(s + ' [data-sb-item="send"]') || {}).innerText || ''), LAB, 60000);
  await delay(600);
  t = await tabWords();
  a = await active();
  step('a REAL push through the stub: the outcome on the Send row', /Sent\. Pushed 23 pages\./.test(t) || /Sent\./.test(t), (t.match(/Sent\.[^.]*\./) || [''])[0]);
  step('…focus stays on Send… (never body)', a && !a.body && /:push-open$/.test(a.key || ''), JSON.stringify(a));
  step('…step 1 ticks (✓) and the sentence follows the state', await page.evaluate((s) => document.querySelector(s + ' [data-sb-step="send"]').classList.contains('is-done'), LAB) && /Everything you wrote has been sent\./.test(t));
  await shot('simple-after-push-1440');

  // Run synthesis IN SIMPLE from the checklist's step 3 (owner decision).
  await press(LAB + ' [data-sb-step="synth"] [data-sb-action="synthesize-open"]');
  await until('the synthesis confirm', () => !!document.querySelector('.sbp-confirm'), null, 5000);
  a = await active();
  t = await tabWords();
  step('Simple, step 3 Run synthesis…: its confirm under the Run synthesis row, with the per-pair price, focus on Cancel',
    /Run a synthesis now\?/.test(t) && /for each such pair/.test(t) && a && /:synthesize-cancel$/.test(a.key || '')
    && await page.evaluate((s) => !!document.querySelector(s + ' [data-sb-item="synth"] .sbp-confirm'), LAB), JSON.stringify(a));
  step('…still Simple', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off'));
  await shot('simple-synthesis-confirm-1440');
  await press('.sbp-confirm [data-sb-action="synthesize-confirm"]');
  await until('the synthesis outcome', () => /Synthesis finished\./.test(document.getElementById('dm-shared-host').innerText), null, 60000);
  await delay(500);
  step('a REAL synthesis in Simple through the stub: its outcome under its row, focus not on body',
    /Synthesis complete: \d+ pages? written/.test(await tabWords()) && await notBody()
    && await page.evaluate((s) => /Synthesis finished\./.test(document.querySelector(s + ' [data-sb-item="synth"]').innerText), LAB), JSON.stringify(await active()));
  step('…step 3 ticks', await page.evaluate((s) => { const x = document.querySelector(s + ' [data-sb-step="synth"]'); return !!x && x.classList.contains('is-done'); }, LAB));
  await press(LAB + ' [data-sb-item="pull"] .kit-row-act');
  await until('the pull outcome', () => /Updates pulled\./.test(document.getElementById('dm-shared-host').innerText), null, 60000);
  await delay(800);
  t = await tabWords();
  step('a REAL pull: its outcome, the mirror\'s pages, focus on Pull updates', /Pull complete:/.test(t) && /The shared wiki has \d+ pages/.test(t) && /:pull$/.test((await active()).key || ''), JSON.stringify(await active()));
  step('every step done: the checklist leaves (a whole new brain finished in Simple)', !(await page.evaluate((s) => !!document.querySelector(s + ' .sbp-next'), LAB)));
  await shot('simple-after-synthesis-pull-1440');

  // A second member, written into the Lab Notes store the way a second
  // computer's push would (its own fellow id and display name), so Pro's
  // members table has someone to revoke.
  const RIVER = 'dd44ee55-ff66-4a77-8b88-223344556677';
  {
    const walk = (d) => readdirSync(d).flatMap((n) => { const q = path.join(d, n); return statSync(q).isDirectory() ? walk(q) : [q]; });
    let forged = 0;
    for (const f of walk(A.w.store)) {
      const txt = readFileSync(f, 'utf8');
      if (!f.includes(SB_IDS.labFellow) && !txt.includes(SB_IDS.labFellow)) continue;
      const sid = path.basename(f, '.json');
      const nsid = 'ee55ff66-0a0b-4c0d-8e0f-334455667788';
      const nf = f.split(SB_IDS.labFellow).join(RIVER).split(sid).join(nsid);
      mkdirSync(path.dirname(nf), { recursive: true });
      writeFileSync(nf, txt.split(SB_IDS.labFellow).join(RIVER).split(sid).join(nsid).split('Ada Demo').join('River'));
      forged++;
    }
    step('(fixture) a second member, River, is in the Lab Notes store', forged > 0, forged);
  }

  // Turn on Pro from the admin sentence.
  await press(LAB + ' .sbp-admin-line [data-sb-act="pro-on"]');
  await until('Pro on', () => document.documentElement.getAttribute('data-pro') === 'on' && !!document.querySelector('#dm-shared-host [data-sb-mode="pro"]'), null, 10000);
  await delay(800);
  a = await active();
  step('Turn on Pro › (the admin sentence): Pro on, focus on the Shared Brain tab (never body)', a && a.id === 'dmt-tab-shared', JSON.stringify(a));
  await until('the members', () => /Members/.test(document.getElementById('dm-shared-host').innerText) && !/Reading the members/.test(document.getElementById('dm-shared-host').innerText), null, 20000);
  t = await tabWords();
  step('Pro: the figure strip (To send · Skipped · Contributors · Your share · Mirror · Synthesis)', /TO SEND|To send/i.test(t) && /Contributors/i.test(t) && /Your share/i.test(t) && /\d+%/.test(t), t.slice(0, 400));
  step('Pro: the members table names you as "you", never by id', /\byou\b/.test(t) && !/aa11bb22/.test(t));
  step('Pro: the Admin card — Run synthesis with its price per pair, Admin token', /Run synthesis/.test(t) && /for each such pair/.test(t) && /Rotate admin token…/.test(t)
    && await page.evaluate((s) => !!document.querySelector(s + ' .sbp-col [data-sb-action="synthesize-open"]'), LAB));
  step('Pro: the last outcome (the pull) is still said after the switch', /Updates pulled\./.test(t));
  step('Pro: Your shared brains, Join and Start', /Your shared brains/i.test(t) && /Start a new Shared Brain…/.test(t));
  await shot('pro-admin-1440');
  // Pro off again (the rail switch): the outcomes stay.
  await press('#rail [role="switch"], .rail [role="switch"]');
  await until('Pro off', () => document.documentElement.getAttribute('data-pro') === 'off' && !!document.querySelector('#dm-shared-host [data-sb-mode="simple"]'), null, 10000);
  await delay(500);
  t = await tabWords();
  step('Pro off: the pull outcome is still said in Simple', /Updates pulled\./.test(t));

  // ── Rotate the admin token, by real pointer (audit M3 / M5; minors 2, 7) ──
  await press('#rail [role="switch"], .rail [role="switch"]');
  await until('Pro on', () => document.documentElement.getAttribute('data-pro') === 'on' && !!document.querySelector('#dm-shared-host [data-sb-mode="pro"]'), null, 10000);
  await until('the members', () => /River/.test(document.getElementById('dm-shared-host').innerText), null, 20000);
  await press(LAB + ' [data-sb-action="rotate-open"]');
  await until('the rotate confirm', (id) => !!document.getElementById('sb-rotate-token-' + id), SB_IDS.lab, 5000);
  a = await active();
  step('Rotate admin token…: its confirm opens, focus on Cancel (never body)', a && /:rotate-cancel$/.test(a.key || ''), JSON.stringify(a));
  await press('#sb-rotate-token-' + SB_IDS.lab);
  await page.send('Input.insertText', { text: SB_ADMIN_TOKEN });
  const fieldLen = (pre) => page.evaluate((id) => { const e = document.getElementById(id); return e ? e.value.length : -1; }, pre + SB_IDS.lab);
  await press('#rail [role="switch"], .rail [role="switch"]');
  await until('Pro off', () => document.documentElement.getAttribute('data-pro') === 'off' && !!document.querySelector('#dm-shared-host [data-sb-mode="simple"]'), null, 10000);
  await delay(500);
  step('M3: Pro off with the rotate confirm open — it stays, and the typed token is still in its field', (await fieldLen('sb-rotate-token-')) === SB_ADMIN_TOKEN.length, await fieldLen('sb-rotate-token-'));
  await press('#rail [role="switch"], .rail [role="switch"]');
  await until('Pro on', () => document.documentElement.getAttribute('data-pro') === 'on' && !!document.querySelector('#dm-shared-host [data-sb-mode="pro"]'), null, 10000);
  await delay(500);
  step('M3: Pro on again — still in its field', (await fieldLen('sb-rotate-token-')) === SB_ADMIN_TOKEN.length, await fieldLen('sb-rotate-token-'));
  await shot('pro-rotate-confirm-1440');
  await press(LAB + ' [data-sb-action="rotate-confirm"]');
  await until('the shown-once token', () => !!document.querySelector('.sbp-once code'), null, 30000);
  await delay(400);
  const rotated = await page.evaluate(() => document.querySelector('.sbp-once code').textContent);
  a = await active();
  step('a REAL rotate by real pointer: a new admin token, shown once', /^sbat_/.test(rotated) && rotated !== SB_ADMIN_TOKEN, rotated.slice(0, 8) + '…');
  step('minor 2: …focus on the shown-once box\'s Copy (not the first row)', a && /:token-copy$/.test(a.key || ''), JSON.stringify(a));
  t = await tabWords();
  step('minor 7: "Admin token rotated." is said once', (t.match(/Admin token rotated\./g) || []).length === 1, (t.match(/Admin token rotated[^]{0,80}/) || [''])[0]);
  step('the old token is nowhere on the page', !(await page.evaluate((x) => document.documentElement.outerHTML.includes(x), SB_ADMIN_TOKEN)));
  await shot('pro-rotated-shown-once-1440');
  await press(LAB + ' .sbp-once [data-sb-action="token-hide"]');
  await delay(400);
  a = await active();
  step('I\'ve stored it — hide: the token leaves the page, focus on Rotate admin token… (never body)',
    !(await page.evaluate((x) => document.documentElement.outerHTML.includes(x), rotated)) && a && /:rotate-open$/.test(a.key || ''), JSON.stringify(a));

  // ── Revoke a member, by real pointer (audit M3, M4, M5; minor 3) ──────────
  await press('[data-sb-revoke-member="' + RIVER + '"]');
  await until('the revoke panel', () => !!document.querySelector('[aria-label="Remove a member"]'), null, 5000);
  a = await active();
  step('M4: Revoke… → focus IN the panel (its Close), never body', a && /:revoke-close$/.test(a.key || ''), JSON.stringify(a));
  await until('the revoke fields', (id) => !!document.getElementById('sb-revoke-token-' + id), SB_IDS.lab, 20000);
  await press('#sb-revoke-token-' + SB_IDS.lab);
  await page.send('Input.insertText', { text: rotated });
  const code = await page.evaluate(() => { const m = document.querySelector('[aria-label="Remove a member"] .sb-admin-hint .mono'); return m ? m.textContent : ''; });
  await press('#sb-revoke-confirm-' + SB_IDS.lab);
  await page.send('Input.insertText', { text: code });
  await shot('pro-revoke-typed-1440');
  await press('#rail [role="switch"], .rail [role="switch"]');
  await until('Pro off', () => document.documentElement.getAttribute('data-pro') === 'off' && !!document.querySelector('#dm-shared-host [data-sb-mode="simple"]'), null, 10000);
  await delay(500);
  const confirmVal = () => page.evaluate((id) => { const e = document.getElementById('sb-revoke-confirm-' + id); return e ? e.value : null; }, SB_IDS.lab);
  step('M3: Pro off with the revoke panel open — it stays, the typed admin token and the code are still in their fields',
    (await fieldLen('sb-revoke-token-')) === rotated.length && (await confirmVal()) === code, JSON.stringify([await fieldLen('sb-revoke-token-'), await confirmVal()]));
  const whoS = await page.evaluate(() => [...document.querySelectorAll('[aria-label="Remove a member"] .sb-member-who')].map((x) => x.textContent.trim()));
  step('minor 3: Simple names the members — no short id, never "fellow"', whoS.length >= 2 && whoS.every((x) => !/[0-9a-f]{8}…|\bfellow\b/i.test(x)) && whoS.some((x) => /River/.test(x)), whoS.join(' | '));
  await shot('simple-revoke-pinned-1440');
  await press('#rail [role="switch"], .rail [role="switch"]');
  await until('Pro on', () => document.documentElement.getAttribute('data-pro') === 'on' && !!document.querySelector('#dm-shared-host [data-sb-mode="pro"]'), null, 10000);
  await delay(500);
  await until('the revoke button unlocked', () => { const b = document.querySelector('[data-sb-action="revoke-run"]'); return b && !b.disabled; }, null, 5000);
  await press('[data-sb-action="revoke-run"]');
  await until('the revoke outcome', () => !!document.querySelector('#dm-shared-host .sbp-outcome .sb-outcome, #dm-shared-host .sb-outcome'), null, 90000)
    .catch(async (e) => { console.log('    tab at timeout: ' + (await tabWords()).slice(0, 1500)); throw e; });
  await delay(600);
  t = await tabWords();
  a = await active();
  step('a REAL revoke by real pointer: the outcome is said, focus not on body', /Revocation complete/.test(t) && a && !a.body, (t.match(/Revocation[^.]*\./) || [t.slice(0, 200)])[0] + ' ' + JSON.stringify(a));
  await shot('pro-revoked-1440');
  await press('#rail [role="switch"], .rail [role="switch"]');
  await until('Pro off', () => document.documentElement.getAttribute('data-pro') === 'off' && !!document.querySelector('#dm-shared-host [data-sb-mode="simple"]'), null, 10000);
  await delay(500);
  step('Pro off: the revoke\'s outcome is still said in Simple', /Revocation complete/.test(await tabWords()));

  // ── 2. a member whose token GitHub rejects ──────────────────────────────
  console.log('\n2. a member brain whose token GitHub rejects (Night Sky → Star Club)');
  await openDomain('night-sky');
  await openSharedTab();
  t = await tabWords();
  step('Simple draws the Shared Brain tab for a second domain opened in the same visit (the lens fix in mountHostedSections)',
    await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off' && !!document.getElementById('dmt-tab-shared')));
  step('member: Send · Get updates checklist, no admin sentence', /Send your pages/.test(t) && !/You are this brain’s admin/.test(t));
  step('skipped pages: the row with Retry on next push', /1 page skipped after repeated failures: concepts\/light-pollution\.md/.test(t) && /Retry on next push/.test(t));
  const STAR = '[data-conn-id="' + SB_IDS.star + '"]';
  await press(STAR + ' [data-sb-item="token"] .kit-row-act');
  await until('the verdict', () => /GitHub rejected the stored token\./.test(document.getElementById('dm-shared-host').innerText), null, 20000);
  await delay(400);
  a = await active();
  step('Check now → the rejection is a notice with its support line, in Simple', /GitHub rejected the stored token\./.test(await tabWords()) && /Technical detail \(for support\)/.test(await tabWords()));
  step('…Replace token opens under it and takes the focus', a && /^sb-token-input-/.test(a.id), JSON.stringify(a));
  await shot('simple-member-rejected-token-1440');

  // ── 3. an admin GitHub brain: the invite helper ──────────────────────────
  console.log('\n3. an admin GitHub brain (Reading → Reading Group): the invite helper');
  await openDomain('reading');
  await openSharedTab();
  const RG = '[data-conn-id="' + SB_IDS.reading + '"]';
  step('a real GitHub brain shows the Invite step, at 2 (REVIEW-screen-v470 item 3)',
    await page.evaluate((s) => [...document.querySelectorAll(s + ' [data-sb-step]')].map((x) => x.getAttribute('data-sb-step')).join() === 'send,invite,synth,pull', RG)
    && /example-reader\/reading-group/.test(await tabWords()));
  await press(RG + ' [data-sb-step="invite"] .btn');
  await until('the invite helper', () => !!document.querySelector('.sbp-invite code'), null, 15000);
  a = await active();
  t = await tabWords();
  step('Invite… opens the helper: Collaborators link, the invite token, both token cases', /Add collaborators on GitHub/.test(t) && /sbi_/.test(t) && /fine-grained token/.test(t) && /classic token with the repo scope/.test(t));
  step('owner 2026-11-30: the helper opens UNDER the Invite someone row (one helper), in Simple',
    await page.evaluate((s) => !!document.querySelector(s + ' [data-sb-item="invite"] .sbp-invite') && document.querySelectorAll('.sbp-invite').length === 1, RG));
  step('…focus on Copy invite token; opening does NOT tick step 2', a && /:helper-copy$/.test(a.key || '') && !(await page.evaluate((s) => document.querySelector(s + ' [data-sb-step="invite"]').classList.contains('is-done'), RG)), JSON.stringify(a));
  step('…the invite token is said not to be the admin token; no admin token on the page', /It is not your admin token/.test(t) && !(await page.evaluate(() => /sbat_/.test(document.getElementById('dm-shared-host').innerHTML))));
  await press(RG + ' .sbp-invite [data-sb-act="invite-copy"]');
  await until('step 2 ticked', (s) => document.querySelector(s + ' [data-sb-step="invite"]').classList.contains('is-done'), RG, 5000).catch(() => null);
  step('Copy invite token ticks step 2', await page.evaluate((s) => document.querySelector(s + ' [data-sb-step="invite"]').classList.contains('is-done'), RG));
  step('the Collaborators link points at the repo\'s settings', await page.evaluate(() => [...document.querySelectorAll('.sbp-invite a')].some((x) => x.href === 'https://github.com/example-reader/reading-group/settings/access')));
  await shot('simple-invite-helper-1440');
  await press(RG + ' .sbp-invite [data-sb-act="invite-helper-close"]');
  await delay(300);
  a = await active();
  step('minor 2: Close (step 2 ticked, its button gone) → focus on the Invite someone row\'s Invite…, never the first row', a && /:invite-row$/.test(a.key || ''), JSON.stringify(a));
  step('the permanent Invite someone row stays in Simple', /Invite someone/.test(await tabWords()) && await page.evaluate((s) => !!document.querySelector(s + ' [data-sb-item="invite"] [data-sb-act="invite-helper"]'), RG));
  step('minor 6: Simple, a domain in a brain — Join or Start another, quietly', /Another group\?/.test(await tabWords()) && await page.evaluate(() => !!document.querySelector('#dm-shared-host [data-sb-key=":join-another"]')));
  await press(RG + ' [data-sb-item="invite"] [data-sb-act="invite-helper"]');
  await until('the helper again', () => !!document.querySelector('.sbp-invite code'), null, 10000);
  step('the row\'s Invite… opens the same helper, with the invite token ready to copy', /sbi_/.test(await tabWords()));

  // ── 4. 375 px ──────────────────────────────────────────────────────────
  console.log('\n4. 375 px');
  await page.setViewport(375, 812, 1);
  await delay(700);
  step('375 px, Simple: no sideways scroll', await noSideways());
  await shot('simple-invite-helper-375');
  // The domain list is a drawer at 375 px: switch at desktop width, then narrow.
  await page.setViewport(1440, 1000, 1);
  await delay(400);
  await openDomain('early-computing');
  await openSharedTab();
  await page.setViewport(375, 812, 1);
  await delay(700);
  const wide = () => page.evaluate(() => [...document.querySelectorAll('#dm-shared-host *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(-3).map((e) => e.tagName + '.' + String(e.className).slice(0, 60) + ' ' + Math.round(e.getBoundingClientRect().right)).join(' | '));
  step('375 px, Simple, Lab Notes: no sideways scroll', await noSideways(), await wide());
  step('minor 8: at 375 px "What leaves this computer" is not cut off', await page.evaluate((s) => { const e = document.querySelector(s + ' [data-sb-item="leaves"] .kit-row-title'); return !!e && e.scrollWidth <= e.clientWidth + 1; }, LAB));
  await shot('simple-admin-375');
  await setProServer(A.origin, true);
  await page.evaluate(() => location.reload());
  await until('Pro after reload', () => document.documentElement.getAttribute('data-pro') === 'on' && !!document.querySelector('[data-kit-tabs="dmt"]'), null, 30000);
  await delay(800);
  await openSharedTab();
  await delay(800);
  step('375 px, Pro: no sideways scroll (members table stacks)', await noSideways());
  await shot('pro-admin-375');
  // Nothing is waiting now (Send… cannot run, minor 1), so the 375 px
  // confirm is Leave's.
  await press(LAB + ' [data-sb-item="leave"] .kit-row-act');
  await until('the leave confirm', () => !!document.querySelector('.sbp-confirm'), null, 5000);
  const hit = await hitTest('.sbp-confirm [data-sb-action="leave-cancel"]');
  step('375 px: the confirm\'s Cancel is hit by a real pointer at its centre', hit.ok, hit.why);
  await press('.sbp-confirm [data-sb-action="leave-cancel"]');
  await page.setViewport(1440, 1000, 1);
  await setProServer(A.origin, false);

  const stubA = readFileSync(A.stubLog, 'utf8');
  step('no provider or GitHub call left the machine (the stub refused nothing)', !/"blocked"/.test(stubA), stubA.split('\n').filter((l) => /blocked/.test(l)).slice(0, 3).join(' '));
  step('the push and the token check went to the STUB (model deltas, GitHub 401)', /"what":"delta"/.test(stubA) && /"kind":"github"/.test(stubA));

  // ── 4b. TEAM'S BRAIN and HOME (2026-12-02, B-11…B-18, B-24) ─────────────
  console.log("\n4b. Team's brain (the rail's place) and Home");
  const primaries = () => page.evaluate(() => [...document.querySelectorAll('#view-root .btn-primary')].filter((b) => b.getClientRects().length).length);
  const mainWords = () => page.evaluate(() => document.getElementById('view-root').innerText.replace(/\s+/g, ' '));
  const IN_SYNC = /\bin[\s-]+sync\b/i;
  await press('#rail [data-view="shared"]');
  await until('the Shared Brains list', () => !!document.querySelector('.tb-page[data-tb-page="list"] .tb-table'), null, 20000);
  await delay(600);
  let tw = await mainWords();
  step("Team's brain: the list's columns are the legend", /From your domain/i.test(tw) && /Your pages → group/i.test(tw) && /Group → your copy/i.test(tw), tw.slice(0, 300));
  step("Team's brain: no sidebar (data-no-sidebar)", await page.evaluate(() => document.documentElement.hasAttribute('data-no-sidebar')));
  step("Team's brain: at most ONE primary on the list", (await primaries()) <= 1, String(await primaries()));
  step('never "In sync" on the list', !IN_SYNC.test(tw));
  step('Start or join is a header button', /Start or join/.test(tw));
  await press('#tb-start-join');
  await until('the Start or join drawer', () => !!document.querySelector('#reader-root .tb-doors'), null, 5000);
  const sj = await page.evaluate(() => document.getElementById('reader-root').innerText.replace(/\s+/g, ' '));
  step('Start or join: two doors and the join steps', /Join/.test(sj) && /Start a new one/.test(sj) && /Paste the invite/.test(sj), sj.slice(0, 200));
  await key('Escape', 'Escape', 27);
  await delay(500);
  step('Esc closes the drawer and focus returns to Start or join', (await active()).id === 'tb-start-join', JSON.stringify(await active()));
  await press('#tb-open-' + SB_IDS.lab);
  await until('the Lab Notes page', () => !!document.querySelector('.tb-page[data-tb-page="brain"] .tb-brain'), null, 10000);
  await delay(800);
  tw = await mainWords();
  step('one Shared Brain page: the flow, Send and receive, Who wrote it, This connection', !!(await page.evaluate(() => document.querySelector('.tb-glance [data-viz="flow"]'))) && /Send and receive/i.test(tw) && /Who wrote it/i.test(tw) && /This connection/.test(tw), tw.slice(0, 400));
  step('Get updates says when it last pulled, never "In sync"', /Pulled|Not pulled yet/.test(tw) && !IN_SYNC.test(tw));
  step('the page has at most ONE primary', (await primaries()) <= 1, String(await primaries()));
  step('Leave is not on the page (it is in This connection’s drawer)', !/\bLeave\b/.test(tw));
  await press('#tb-conn-open');
  await until('This connection’s drawer', () => /This connection/.test((document.getElementById('reader-root') || {}).innerText || ''), null, 5000);
  const cw = await page.evaluate(() => document.getElementById('reader-root').innerText.replace(/\s+/g, ' '));
  step('This connection’s drawer holds what is shared and Leave Lab Notes…', /What is shared/i.test(cw) && /Leave Lab Notes…/.test(cw), cw.slice(0, 300));
  await press('#reader-root [data-tb-act="leave"]');
  await until('the leave question in the drawer', () => !!document.querySelector('#reader-root .tb-leave-ask'), null, 5000);
  step('Leave asks first, in the drawer, and says what it removes', /only the connection is removed/.test(await page.evaluate(() => document.getElementById('reader-root').innerText)));
  await press('#reader-root [data-tb-act="leave-cancel"]');
  await delay(300);
  await key('Escape', 'Escape', 27);
  await delay(500);
  step('closing the drawer returns focus to This connection’s ›', (await active()).id === 'tb-conn-open', JSON.stringify(await active()));
  await press('#tb-crumb-list');
  await until('back on the list', () => !!document.querySelector('.tb-page[data-tb-page="list"]'), null, 5000);
  await press('#tb-open-' + SB_IDS.reading);
  await until('the Reading Group page', () => !!document.getElementById('tb-invite'), null, 10000);
  await press('#tb-invite');
  await until('the invite drawer', () => /Copy the invite code|Copied/.test((document.getElementById('reader-root') || {}).innerText || ''), null, 10000);
  const iw = await page.evaluate(() => document.getElementById('reader-root').innerText.replace(/\s+/g, ' '));
  step('Invite: three steps, Open GitHub, Copy the invite code, no admin token', /Add them on GitHub/.test(iw) && /Open GitHub/.test(iw) && /Copy the invite code/.test(iw) && !/sbat_/.test(iw), iw.slice(0, 300));
  await key('Escape', 'Escape', 27);
  await delay(400);
  await page.setViewport(375, 800, 1);
  await delay(600);
  step("375 px: Team's brain has no sideways scroll", await noSideways());
  await page.setViewport(1440, 1000, 1);
  await press('#rail [data-view="home"]');
  await until('Home', () => !!document.querySelector('.hm-page .hm-cards') && !document.querySelector('.hm-card[aria-busy]'), null, 20000);
  await delay(600);
  const hw = await mainWords();
  const hm = await page.evaluate(() => ({ rows: document.querySelectorAll('.hm-need').length, badge: ((document.querySelector('#rail [data-view="home"] .rail-need') || {}).textContent || '').trim() }));
  step('Home: three brain cards', /Your brain/.test(hw) && /Team’s brain/.test(hw) && /Agents’ brain/.test(hw));
  step('Home: the rail ◆ N equals the Needs you rows', hm.rows === 0 ? hm.badge === '' : hm.badge === String(hm.rows), JSON.stringify(hm));
  step('Home: at most ONE primary', (await primaries()) <= 1, String(await primaries()));
  step('Home never says "In sync"', !IN_SYNC.test(hw));
  if (await page.evaluate(() => !!document.querySelector('.hm-need [data-hm-act="send"]'))) {
    await press('.hm-need [data-hm-act="send"]');
    await until('the Shared Brain page with Send’s confirm open', () => !!document.querySelector('.tb-brain .sbp-confirm'), null, 15000);
    step('Home’s Send opens the Shared Brain page with its priced confirm open (never skipped)', /Nothing has been sent yet/.test(await mainWords()));
    await press('.sbp-confirm [data-sb-action="push-cancel"]');
  } else {
    step('Home: no send waits, so no Send row (nothing invented)', !/ready to send/.test(hw));
  }

  // ── 5. the flag off: Join / Start from "···", in place ──────────────────
  console.log('\n5. Shared Brain off: "···" › Join / Start open the wizard in place');
  B = await boot({ flagOff: true });
  await page.navigate(B.origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'domains'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await page.navigate(B.origin);
  await until('the Domain page', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 40000);
  await delay(800);
  await openDomain('notes');
  step('flag off, Simple: no Shared Brain tab on a domain in none', !(await page.evaluate(() => !!document.getElementById('dmt-tab-shared'))));
  await press('#dm-more');
  await until('the menu', () => !!document.querySelector('[role="listbox"]'), null, 5000);
  const opts = await page.evaluate(() => [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent.trim()));
  step('"···" offers Join a Shared Brain… and Start a new Shared Brain…', opts.includes('Join a Shared Brain…') && opts.includes('Start a new Shared Brain…'), opts.join(' · '));
  await shot('simple-more-menu-1440');
  await press('[role="option"][data-lb-value="join-shared"]');
  await until('the wizard', () => !!document.querySelector('[role="dialog"]') && /Join/i.test(document.querySelector('[role="dialog"]').innerText), null, 15000);
  await delay(600);
  const flag = await page.evaluate(async () => (await (await fetch('/api/sharedbrain/feature-flag')).json()).enabled);
  step('"···" › Join a Shared Brain…: the flag is turned on in the same press', flag === true);
  step('…the join wizard is open IN PLACE, over the Notes domain page', await page.evaluate(() => !!document.querySelector('[role="dialog"]') && document.querySelector('.kit-op-title').textContent === 'Notes'));
  step('…and the Shared Brain tab is drawn and selected beneath it', await page.evaluate(() => { const t = document.getElementById('dmt-tab-shared'); return !!t && t.getAttribute('aria-selected') === 'true'; }));
  await shot('simple-join-in-place-1440');
  // The pre-tick, end to end (the wizard's D16 option, passed by views/shared.js
  // from the domain page's "···"): walk the join wizard to its domains step
  // with real presses. The PAT check is answered IN THE PAGE (no GitHub).
  {
    const repo = 'e2e-owner/e2e-brain';
    const invite = 'sbi_' + Buffer.from(JSON.stringify({ v: 1, repo, name: 'E2E Group', shared_domain: 'e2e-group', branch: 'main', storage_type: 'github' })).toString('base64url');
    await page.evaluate((r) => {
      const of = window.fetch; window.__ofw = of;
      window.fetch = async (u, o) => (String(u) === '/api/sharedbrain/validate-pat'
        ? new Response(JSON.stringify({ valid: true, hasWriteAccess: true, repoFullName: r }), { status: 200, headers: { 'Content-Type': 'application/json' } })
        : of(u, o));
    }, repo);
    await press('#sbw-invite-token');
    await page.send('Input.insertText', { text: invite });
    await until('the invite parsed', () => { const b = document.getElementById('sbw-step1-next'); return b && !b.disabled; }, null, 10000);
    await press('#sbw-step1-next');
    await until('join step 2', () => { const b = document.getElementById('sbw-step2-next'); return b && b.getClientRects().length; }, null, 10000);
    await press('#sbw-step2-next');
    await until('join step 3', () => { const i = document.getElementById('sbw-pat-input'); return i && i.getClientRects().length; }, null, 10000);
    await press('#sbw-pat-input');
    await page.send('Input.insertText', { text: 'github_pat_E2E' + 'x'.repeat(40) });
    await press('#sbw-pat-check');
    await until('the token accepted', () => { const b = document.getElementById('sbw-step3-next'); return b && !b.disabled; }, null, 10000);
    await press('#sbw-step3-next');
    await until('the domains', () => document.querySelectorAll('[role="dialog"] input.cur-check[value]').length > 0, null, 10000);
    const ticked = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] input.cur-check[value]')].filter((x) => x.checked).map((x) => x.value));
    step('…walked to the domains step with real presses: Notes, and only Notes, is pre-ticked', ticked.join() === 'notes', JSON.stringify(ticked));
    await shot('simple-join-pretick-1440');
    await page.evaluate(() => { if (window.__ofw) window.fetch = window.__ofw; });
  }
  // Close it the way a person does (Close ×), then Start.
  await press('[role="dialog"] [aria-label="Close"], [role="dialog"] .sbw-close');
  await delay(500);
  if (await page.evaluate(() => !!document.querySelector('[role="dialog"]'))) {
    const discard = await page.evaluate(() => { const b = [...document.querySelectorAll('[role="dialog"] button')].find((x) => /^Discard$/.test(x.textContent.trim())); if (b) b.setAttribute('data-e2e-discard', '1'); return !!b; });
    if (discard) await press('[data-e2e-discard="1"]');
    await delay(400);
  }
  a = await active();
  step('closing the wizard: focus returns to the page, never body', a && !a.body, JSON.stringify(a));
  // The tab is drawn now (Join opened it), so "···" no longer repeats Join /
  // Start: Start is the tab's own quiet second action in Simple.
  await until('the empty tab', () => !!document.getElementById('sbp-start'), null, 10000);
  await press('#sbp-start');
  await until('the create wizard', () => !!document.querySelector('[role="dialog"]') && /Set up a new Shared Brain/.test(document.querySelector('[role="dialog"]').innerText), null, 15000);
  step('Start a new Shared Brain… (the tab, Simple): the create wizard opens in place over Notes (the owner\'s case, B-SB1)',
    await page.evaluate(() => /Set up a new Shared Brain/.test(document.querySelector('[role="dialog"]').innerText) && document.querySelector('.kit-op-title').textContent === 'Notes'));
  await shot('simple-start-in-place-1440');
  const stubB = readFileSync(B.stubLog, 'utf8');
  step('second world: no provider or GitHub call left the machine', !/"blocked"/.test(stubB));
} catch (err) {
  step('the run finished without an exception', false, err && err.stack ? err.stack : String(err));
} finally {
  try { if (conn) conn.close(); } catch { /* closed */ }
  try { if (browser) await browser.close(); } catch { /* closed */ }
  for (const S of [A, B]) {
    if (!S) continue;
    try { S.child.kill('SIGTERM'); } catch { /* gone */ }
    if (!KEEP) { try { rmSync(S.base, { recursive: true, force: true }); } catch { /* best effort */ } }
  }
}
console.log('\n' + passed + ' passed, ' + failed + ' failed' + (SHOTS ? ' · shots in ' + SHOTS : ''));
process.exit(failed ? 1 : 0);
