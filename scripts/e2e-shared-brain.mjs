#!/usr/bin/env node
/**
 * e2e-shared-brain.mjs — Shared Brains in TEAM'S BRAIN (view `shared`; the
 * domain page's hosted Shared Brain tab was retired at the integration,
 * 2026-12-02), DRIVEN IN A REAL BROWSER (LIVE_LOCAL).
 *
 * Starts the app on a free port against an ISOLATED world
 * (scripts/test-helpers/sb-world.mjs: its own user-data and domains dirs, a FAKE
 * HOME, CURATOR_NO_OPEN) with the model AND GitHub stubbed
 * (scripts/test-helpers/sb-model-stub.mjs): no provider call and no GitHub
 * call can leave the machine, and the stub's refusal log is asserted empty.
 * The local-folder brain makes a REAL push, Combine and pull possible
 * offline. Every press is a REAL pointer press: the control is hit-tested at
 * its centre with elementFromPoint and CDP mouse events are dispatched there —
 * never el.click() (v4.5.0's B1).
 *
 *   · Simple, a new admin brain (Early Computing → "Lab Notes"): Your brain's
 *     Goes to chip lands on its page in Team's brain with Send's priced
 *     confirm open; Cancel; the Send row (what leaves, the D9 price, the one
 *     primary), the steps rail before a first send; the page's Send… opens the
 *     same confirm → the real push; Combine (per-difference price) → the real
 *     Combine; Get updates → the real pull; Turn on Pro → Who wrote it as a
 *     table, the facts grid; rotate the admin token from This connection (the
 *     confirm and the shown-once token in the page, typed values surviving a
 *     Pro switch); remove a member from their drawer (a REAL revoke);
 *   · a member brain whose token GitHub rejects ("Star Club", from the list):
 *     skipped pages, the rejection notice on the page, Fix in Setup opens that
 *     Shared Brain's row in GitHub access, no token field on the page;
 *   · an admin GitHub brain ("Reading Group"): the Invite drawer (Collaborators
 *     link, the invite code sbi_…, never the admin token);
 *   · 375 px: no sideways scroll, both modes; focus never on body after a press;
 *   · Team's brain's list and Home (4b);
 *   · the flag OFF on a second server: Notes' "···" › Join a Shared Brain…
 *     opens Team's brain's Start or join drawer on the Join door; Continue
 *     turns the flag on and opens the join wizard (walked to the domains step);
 *     the Start door → the create wizard.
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
  const mainWords = () => page.evaluate(() => { const r = document.getElementById('view-root'); return r ? r.innerText.replace(/\s+/g, ' ') : ''; });
  const drawerWords = () => page.evaluate(() => ((document.getElementById('reader-root') || {}).innerText || '').replace(/\s+/g, ' '));
  const primaries = () => page.evaluate(() => [...document.querySelectorAll('#view-root .btn-primary')].filter((b) => b.getClientRects().length).length);
  const IN_SYNC = /\bin[\s-]+sync\b/i;
  /** One Shared Brain's page in Team's brain. */
  const brainSel = (id) => '.tb-page[data-tb-page="brain"] .tb-brain[data-conn-id="' + id + '"]';
  const noSideways = () => page.evaluate(() => {
    const m = document.querySelector('main.main') || document.scrollingElement;
    return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
  });
  const openDomain = async (slug) => {
    await press('.dm-row[data-domain-slug="' + slug + '"]');
    await until('the domain ' + slug, (s) => { const r = document.querySelector('.dm-row[data-domain-slug="' + s + '"]'); return r && (r.getAttribute('aria-current') || r.className.includes('active')) && !!document.querySelector('[data-kit-tabs="dmt"]'); }, slug, 20000);
    await delay(700);
  };
  /** The rail's Pro switch, by real pointer. */
  const proSwitch = async (on) => {
    await press('#rail [role="switch"], .rail [role="switch"]');
    await until('Pro ' + (on ? 'on' : 'off'), (v) => document.documentElement.getAttribute('data-pro') === (v ? 'on' : 'off'), on, 10000);
    await delay(600);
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

  // ── 1. Simple, a new admin brain — from Your brain's Goes to ────────────
  // Retired at the integration (2026-12-02), the hosted Shared Brain tab on the
  // domain page being gone (its Shared Brains live in Team's brain):
  //   · "the Next steps checklist: Send · Run a synthesis · Get updates" — the
  //     page draws the steps rail "Before your first send" instead (asserted);
  //   · "admin in Simple: the owner's sentence (rotate and remove are Pro's)" and
  //     "rotate and revoke stay in Pro" — Rotate (This connection's drawer) and
  //     Remove (a person's drawer) are on Team's brain in BOTH modes now;
  //   · "What leaves this computer is said once (no meta line repeating it)" —
  //     the row is gone; the Send row's reason line says it (asserted);
  //   · "the checklist's Send… is primary, the row's secondary" — one Send
  //     button, the page's one primary (asserted);
  //   · "Turn on Pro › (the admin sentence): focus on the Shared Brain tab" —
  //     no tab and no admin sentence; the quiet line's Turn on Pro is pressed;
  //   · "Pro: the figure strip (To send · Skipped · Contributors · Your share …)"
  //     — Pro draws the people TABLE and the connection's facts grid (asserted);
  //   · "Pro: Your shared brains, Join and Start" — the list's Start or join (4b).
  console.log('\n1. Simple — a new admin brain (Early Computing → Lab Notes), from its Goes to');
  const LAB_PAGE = brainSel(SB_IDS.lab);
  await openDomain('early-computing');
  const chip = '[data-dm-goes="shared"][data-dm-brain="' + SB_IDS.lab + '"]';
  await until('the Goes to chip', (s) => !!document.querySelector(s), chip, 15000);
  step('Your brain: Early Computing goes to Lab Notes, the chip carries the 23 pages waiting',
    await page.evaluate((s) => { const c = document.querySelector(s); return !!c && c.getAttribute('data-dm-pending') === '23' && /Lab Notes/.test(c.textContent); }, chip));
  await press(chip);
  await until("Lab Notes' page in Team's brain with Send's confirm open", (s) => !!document.querySelector(s + ' .sbp-confirm'), LAB_PAGE, 20000);
  await until('the price', (s) => /≈ /.test((document.querySelector(s + ' .tb-need-card') || {}).innerText || ''), LAB_PAGE, 15000);
  await delay(500);
  let t = await mainWords();
  let a = await active();
  step("Goes to (real pointer) lands on Lab Notes' page in Team's brain", await page.evaluate(() => document.querySelector('#rail [data-view="shared"]').getAttribute('aria-current') !== null || document.documentElement.hasAttribute('data-no-sidebar'))
    && /Team’s brain/.test(t) && /Lab Notes/.test(t), t.slice(0, 200));
  step('…with Send’s priced confirm open (pages wait; the confirm is never skipped)',
    /Send 23 pages from Early Computing\? Each is summarised with .+ — this spends API credits, about \$[\d.]+–\$[\d.]+ for 23 pages\. Nothing has been sent yet\./.test(t),
    (t.match(/Send 23 pages[^?]*\?[^]*?yet\./) || [''])[0]);
  step('…ONE confirm, under the Send row, focus never on body', await page.evaluate((s) => document.querySelectorAll('.sbp-confirm').length === 1 && !!document.querySelector(s + ' .tb-need-card .sbp-confirm'), LAB_PAGE) && a && !a.body, JSON.stringify(a));
  step('opens in Simple', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off'));
  await shot('simple-push-confirm-1440');
  await press('.sbp-confirm [data-sb-action="push-cancel"]');
  await delay(400);
  a = await active();
  step('Cancel: the confirm closes, focus never on body', a && !a.body && !(await page.evaluate(() => !!document.querySelector('.sbp-confirm'))), JSON.stringify(a));
  t = await mainWords();
  step('the header: name, admin, "◆ 23 to send" (v4.11.1, gate-3 #6)', /Lab Notes/.test(t) && /\badmin\b/.test(t) && /23 to send/.test(t), t.slice(0, 240));
  step('"N to send" twice only: the header and the Send row; the flow edge says "to send" (no number)',
    (t.match(/\b23 to send\b/g) || []).length === 1
    && await page.evaluate((s) => { const p = document.querySelector(s + ' .kit-flow-pill.kit-viz-need text'); return !!p && p.textContent === 'to send'; }, LAB_PAGE), t.slice(0, 300));
  step('the Send row: "23 pages from Early Computing are ready to send", what leaves, its D9 price on the button',
    /23 pages from Early Computing are ready to send/.test(t) && /The group gets an AI summary of each page, never your original files/.test(t)
    && await page.evaluate((s) => /≈ \$?[<\d]/.test((document.querySelector(s + ' .tb-need-card [data-sb-action="push-open"]') || {}).textContent || ''), LAB_PAGE),
    await page.evaluate((s) => (document.querySelector(s + ' .tb-need-card') || {}).innerText || '', LAB_PAGE));
  step('Send is the page’s ONE primary', (await primaries()) === 1 && await page.evaluate((s) => document.querySelector(s + ' .tb-need-card [data-sb-action="push-open"]').classList.contains('btn-primary'), LAB_PAGE), String(await primaries()));
  // v4.11.1 (t3): no first-send stepper; the Send row is the next step.
  step('no "Before your first send" stepper (gate-3 #6)', !/Before your first send/i.test(t) && !(await page.evaluate((s) => !!document.querySelector(s + ' .kit-viz-steps'), LAB_PAGE)));
  step('Combine has an ⓘ; the pull edge says "get updates"', await page.evaluate((s) => !!document.querySelector(s + ' [data-explainer="team.combine"]') || !!document.querySelector(s + ' [id^="tb-combine-info-"]'), LAB_PAGE)
    && await page.evaluate((s) => [...document.querySelectorAll(s + ' .kit-flow-pill text')].some((x) => x.textContent === 'get updates'), LAB_PAGE));
  step('the AI-paid Send is ONE shape: no divider inside it', await page.evaluate((s) => { const c = document.querySelector(s + ' .tb-need-card .kit-btn-cost'); return !!c && getComputedStyle(c).borderLeftStyle === 'none' && getComputedStyle(c, '::before').content.includes('·'); }, LAB_PAGE));
  // v4.11.1 (owner bug, live v4.11.0): every flow line fits its node and no
  // edge label covers a node — measured in the REAL renderer (getComputedTextLength).
  const flowFaults = (sel) => page.evaluate((s) => {
    const out = [];
    for (const svg of document.querySelectorAll(s + ' svg.kit-flow')) {
      const boxes = [...svg.querySelectorAll('rect.kit-flow-box')].map((r) => r.getBBox());
      for (const node of svg.querySelectorAll('g.kit-flow-node')) {
        const b = node.querySelector('rect.kit-flow-box').getBBox();
        for (const t of node.querySelectorAll('text')) {
          const right = t.getBBox().x + t.getComputedTextLength();
          if (right > b.x + b.width - 4) out.push('"' + t.textContent + '" runs past its node by ' + Math.round(right - b.x - b.width) + ' px');
        }
      }
      for (const p of svg.querySelectorAll('g.kit-flow-pill rect:first-child')) {
        const q = p.getBBox();
        const tx = p.parentNode.querySelector('text');
        if (tx && tx.getBBox().x + tx.getComputedTextLength() > q.x + q.width + 1) out.push('pill "' + tx.textContent + '" runs past its pill');
        for (const b of boxes) if (q.x < b.x + b.width && q.x + q.width > b.x && q.y < b.y + b.height && q.y + q.height > b.y) out.push('pill "' + (tx ? tx.textContent : '') + '" overlaps a node');
      }
    }
    return out;
  }, sel);
  const longFlow = (name) => page.evaluate(async (n) => {
    const viz = await import('/next/shared/viz.js');
    const tm = await import('/next/views/team/model.js');
    let host = document.getElementById('e2e-long-flow');
    if (!host) { host = document.createElement('div'); host.id = 'e2e-long-flow'; document.querySelector('#view-root').appendChild(host); }
    const conn = { label: n, local_domains: ['early-computing'], pending_pages: 23, fellow_id: 'f', estimate: null, last_pull_at: new Date().toISOString() };
    host.innerHTML = viz.flowDiagram({ ...tm.flowModel(conn, { otherNames: ['River', 'Sam'], pages: 1234 }), showText: false });
    const wiki = [...host.querySelectorAll('svg.kit-flow g.kit-flow-node title')].map((x) => x.textContent).find((x) => x.indexOf(n) === 0);
    return wiki || '';
  }, name);
  step('the flow picture: every line inside its node, no edge label over a node (1440, Simple)', (await flowFaults(LAB_PAGE)).length === 0, (await flowFaults(LAB_PAGE)).join('; '));
  for (const nm of ['Silver Harbor Shared Brain', 'The Northern Hemisphere Amateur Astronomy Collective Shared Brain']) {
    const title = await longFlow(nm);
    const f = await flowFaults('#e2e-long-flow');
    step('a LONG name ("' + nm + '"): it wraps inside its node, the full name on hover (<title>), labels clear of nodes (1440)', f.length === 0 && title.indexOf(nm) === 0, f.join('; ') + ' | ' + title);
  }
  await page.evaluate(() => { const h = document.getElementById('e2e-long-flow'); if (h) h.remove(); });
  step('the flow picture, Send and receive, Who wrote it, This connection', !!(await page.evaluate((s) => document.querySelector(s + ' [data-viz="flow"]'), LAB_PAGE)) && /Send and receive/i.test(t) && /Who wrote it/i.test(t) && /This connection/.test(t));
  step('no internal id, no "fellow", no "cohort", never "In sync"', !/\bfellow\b|\bcohort\b|aa11bb22/i.test(t) && !IN_SYNC.test(t));
  await shot('simple-admin-new-1440');
  await shot('t3-admin');

  // The page's own Send… opens the SAME confirm in the same place.
  await press(LAB_PAGE + ' .tb-need-card [data-sb-action="push-open"]');
  await until('the push confirm', () => !!document.querySelector('.sbp-confirm'), null, 5000);
  a = await active();
  step('the page’s Send: the same confirm under the Send row, focus never on body',
    await page.evaluate((s) => document.querySelectorAll('.sbp-confirm').length === 1 && !!document.querySelector(s + ' .tb-need-card .sbp-confirm'), LAB_PAGE)
    && /Send 23 pages from Early Computing\?/.test(await mainWords()) && a && !a.body, JSON.stringify(a));
  step('an open confirm owns the one primary', (await primaries()) <= 1, String(await primaries()));
  await press('.sbp-confirm [data-sb-action="push-confirm"]');
  await until('the push outcome', (s) => /Sent\./.test((document.querySelector(s) || {}).innerText || ''), LAB_PAGE, 60000);
  await until('the push settled', (s) => !/Sending…/.test((document.querySelector(s) || {}).innerText || ''), LAB_PAGE, 30000);
  await delay(800);
  t = await mainWords();
  a = await active();
  step('a REAL push through the stub: "Sent." under the Send row', /Sent\./.test(t) && /Pushed|sent|Sent/.test(t), (t.match(/Sent\.[^.]*\./) || [''])[0]);
  step('…focus never on body', a && !a.body, JSON.stringify(a));
  step('…the Send row follows the state: All sent, no "N to send" left', /All sent/.test(t) && !/Before your first send/i.test(t) && !/\b\d+ to send\b/.test(t), t.slice(0, 400));
  await shot('simple-after-push-1440');

  // Combine (the old "Run synthesis") IN SIMPLE, admin, free (v4.22.0).
  await until('the Combine button', (s) => !!document.querySelector(s + ' [data-sb-action="synthesize-open"]'), LAB_PAGE, 20000);
  step('Simple, admin: Combine is a row of Send and receive, and its button carries no price',
    /Combine what people sent/.test(await mainWords())
    && await page.evaluate((s) => !/\$|per difference/.test(document.querySelector(s + ' [data-sb-action="synthesize-open"]').textContent), LAB_PAGE));
  await press(LAB_PAGE + ' [data-sb-action="synthesize-open"]');
  await until('the Combine confirm', () => !!document.querySelector('.sbp-confirm'), null, 5000);
  a = await active();
  t = await mainWords();
  step('Combine…: its confirm says it is free, "Nothing has been written yet.", focus never on body',
    /Combine the new sends now\?/.test(t) && /It is free: no AI is asked/.test(t) && /Nothing has been written yet\./.test(t) && a && !a.body, JSON.stringify(a));
  step('…still Simple', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off'));
  await shot('simple-synthesis-confirm-1440');
  await press('.sbp-confirm [data-sb-action="synthesize-confirm"]');
  await until('the Combine outcome', (s) => /Combined\./.test((document.querySelector(s) || {}).innerText || ''), LAB_PAGE, 60000);
  await delay(600);
  t = await mainWords();
  step('a REAL Combine through the stub: its outcome (Combined: N pages written), focus never on body',
    /Combined: \d+ pages? written/.test(t) && await notBody(), (t.match(/Combined[^.]*\./g) || []).join(' | ') + ' ' + JSON.stringify(await active()));
  step('…the page never says "synthesis"', !/\bsynthesis\b/i.test(t), (t.match(/.{40}synthesis.{40}/i) || [''])[0]);
  await press(LAB_PAGE + ' [data-sb-action="pull"]');
  await until('the pull outcome', (s) => /Got the group’s updates\./.test((document.querySelector(s) || {}).innerText || ''), LAB_PAGE, 60000);
  await delay(800);
  t = await mainWords();
  a = await active();
  step('a REAL Get updates: "Got … new pages", "Updated …" on the row, no log words or slug, focus never on body', /Got \d+ new pages?/.test(t) && !/Pull complete|Local domain/.test(t) && /Updated /.test(t) && a && !a.body, JSON.stringify(a));
  step('…never "In sync"', !IN_SYNC.test(t));
  await shot('simple-after-synthesis-pull-1440');

  // A second member, written into the Lab Notes store the way a second
  // computer's push would (its own fellow id and display name), so "Who
  // wrote it" has someone to remove.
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
  {
    // R4 (v4.11.2 fix round): the Who wrote it legend starts where the rows' content does.
    await until('the Who wrote it legend', (s) => !!document.querySelector(s + ' .tb-people-key') && !!document.querySelector(s + ' .tb-person'), LAB_PAGE, 20000).catch(() => null);
    const r4 = await page.evaluate((s) => { const k = document.querySelector(s + ' .tb-people-key'); const r = document.querySelector(s + ' .tb-person');
      if (!k || !r) return { missing: [!!k, !!r] };
      const at = (e) => e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).paddingLeft);
      return { key: Math.round(at(k)), row: Math.round(at(r)) }; }, LAB_PAGE);
    step('R4: the Who wrote it legend ("Pages sent · Share of pages sent") starts on the rows\' inner padding', !r4.missing && Math.abs(r4.key - r4.row) <= 1, JSON.stringify(r4));
  }

  // Turn on Pro from the page's own quiet line.
  await press(LAB_PAGE.split(' .tb-brain')[0] + ' [data-tb-act="pro-on"]');
  await until('Pro on', () => document.documentElement.getAttribute('data-pro') === 'on', null, 10000);
  await delay(800);
  a = await active();
  step('Turn on Pro (the page’s quiet line): Pro on, focus never on body', a && !a.body, JSON.stringify(a));
  await press(LAB_PAGE + ' [data-tb-act="people-refresh"]');
  await until('River in Who wrote it', (s) => /River/.test((document.querySelector(s + ' .tb-people-table') || {}).innerText || ''), LAB_PAGE, 20000);
  await delay(500);
  t = await mainWords();
  step('Pro: Who wrote it is a table (Person · Pages · Share · Sends ⓘ · Last sent · First sent)',
    await page.evaluate((s) => { const h = [...document.querySelectorAll(s + ' .tb-people-table thead th')].map((x) => (x.firstChild && x.firstChild.nodeType === 3 ? x.firstChild.textContent : x.textContent).trim()).join('|'); return /Person\|Pages sent\|Share of pages sent\|Sends\|Last sent\|First sent/.test(h) && !!document.querySelector(s + ' .tb-people-table thead [data-explainer="team.sends"], ' + s + ' #tb-sends-info'); }, LAB_PAGE));
  // v4.11.2 (gate F5): a head with an ⓘ (Pages sent, Sends) sits on the same text line as the others.
  step('F5: every Who wrote it column head’s words share one baseline (± 1 px), ⓘ or not', await page.evaluate((s) => {
    const bottoms = [...document.querySelectorAll(s + ' .tb-people-table thead th')].map((th) => {
      const t = [...th.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()); if (!t) return null;
      const r = document.createRange(); r.selectNodeContents(t); return Math.round(r.getBoundingClientRect().bottom);
    }).filter((b) => b !== null);
    return (bottoms.length >= 5 && Math.max(...bottoms) - Math.min(...bottoms) <= 1) || JSON.stringify(bottoms);
  }, LAB_PAGE) === true);
  step('Pro: it names you as "You" and River, never by id; the You avatar reads "You"', /\bYou\b/.test(t) && /River/.test(t) && !/aa11bb22|dd44ee55/.test(t)
    && await page.evaluate((s) => { const a = document.querySelector(s + ' .tb-people-table .tb-avatar.is-you'); return !!a && a.textContent === 'You'; }, LAB_PAGE));
  step('Pro: the shares add up to 100% (largest remainder)', await page.evaluate((s) => [...document.querySelectorAll(s + ' .tb-people-table .tb-share-pct')].map((x) => parseInt(x.textContent, 10)).reduce((a, b) => a + b, 0) === 100, LAB_PAGE));
  step('Pro: This connection is ONE block — its row, then Repository owner/name · branch · Your copy by name · Last combine · Pages that failed to send · Admin code kept on this computer',
    (t.match(/This connection/g) || []).length === 1 && (/Repository [\w.-]+\/[\w.-]+ · \S+/.test(t) || /Where it lives a folder on this computer/.test(t)) && /Your copy [^·]+ · read-only, on this computer/.test(t) && !/Your copy shared-/.test(t) && /Last combine/.test(t)
    && /Pages that failed to send/.test(t) && /kept on this computer/.test(t) && !/not checked/i.test(t), (t.match(/This connection.{0,300}/) || [''])[0]);
  // Lab Notes in this world is kept in a folder on this computer: it has no
  // GitHub token, so This connection draws no token mark (V-3 is pinned on the
  // GitHub brain, Star Club, in §2).
  step('V-3: a local-folder brain draws no token mark (it has no GitHub token), never "not checked"',
    /Where it lives a folder on this computer/.test(t) ? !/GitHub token works|Can’t check now|Can’t tell yet|GitHub token rejected|not checked/i.test(t) : /GitHub token works · checked|Can’t check now|Can’t tell yet|GitHub token rejected/.test(t), (t.match(/This connection.{0,160}/) || [''])[0]);
  step('Pro: the last outcome (the pull) is still said after the switch', /Got the group’s updates\./.test(t));
  await shot('pro-admin-1440');
  await shot('t6-admin-pro');
  await proSwitch(false);
  step('Pro off: the pull outcome is still said in Simple, in plain words', /Got the group’s updates\./.test(await mainWords()) && /Got \d+ new pages?/.test(await mainWords()));

  // ── Rotate the admin token, by real pointer (audit M3 / M5; minors 2, 7) ──
  await proSwitch(true);
  await press('#tb-conn-open');
  await until('This connection’s drawer', () => /admin code/i.test((document.getElementById('reader-root') || {}).innerText || ''), null, 5000);
  step('This connection’s drawer: the admin code is kept on this computer, Rotate', /Kept on this computer/.test(await drawerWords()) && !!(await page.evaluate(() => document.querySelector('#reader-root [data-tb-act="rotate"]'))));
  await press('#reader-root [data-tb-act="rotate"]');
  await until('the rotate confirm', (id) => !!document.getElementById('sb-rotate-token-' + id), SB_IDS.lab, 5000);
  await delay(300);
  a = await active();
  step('Rotate: the drawer closes, the confirm opens IN THE PAGE under This connection, focus in its field',
    a && a.id === 'sb-rotate-token-' + SB_IDS.lab
    && await page.evaluate((id) => { const f = document.getElementById('sb-rotate-token-' + id); return !f.closest('#reader-root') && !!f.closest('.tb-panels'); }, SB_IDS.lab), JSON.stringify(a));
  await press('#sb-rotate-token-' + SB_IDS.lab);
  await page.send('Input.insertText', { text: SB_ADMIN_TOKEN });
  const fieldLen = (pre) => page.evaluate((id) => { const e = document.getElementById(id); return e ? e.value.length : -1; }, pre + SB_IDS.lab);
  await proSwitch(false);
  step('M3: Pro off with the rotate confirm open — it stays, and the typed token is still in its field', (await fieldLen('sb-rotate-token-')) === SB_ADMIN_TOKEN.length, await fieldLen('sb-rotate-token-'));
  await proSwitch(true);
  step('M3: Pro on again — still in its field', (await fieldLen('sb-rotate-token-')) === SB_ADMIN_TOKEN.length, await fieldLen('sb-rotate-token-'));
  await shot('pro-rotate-confirm-1440');
  await press(LAB_PAGE + ' [data-sb-action="rotate-confirm"]');
  await until('the shown-once token', () => !!document.querySelector('.sbp-once code'), null, 30000);
  await delay(400);
  const rotated = await page.evaluate(() => document.querySelector('.sbp-once code').textContent);
  a = await active();
  step('a REAL rotate by real pointer: a new admin code, shown once, in the page (never a drawer)',
    /^sbat_/.test(rotated) && rotated !== SB_ADMIN_TOKEN && await page.evaluate(() => !document.querySelector('.sbp-once').closest('#reader-root')), rotated.slice(0, 8) + '…');
  step('minor 2: …focus never on body', a && !a.body, JSON.stringify(a));
  t = await mainWords();
  step('minor 7: "Admin code rotated." is said once', (t.match(/Admin code rotated\./g) || []).length === 1, (t.match(/Admin token rotated[^]{0,80}/) || [''])[0]);
  step('the old token is nowhere on the page', !(await page.evaluate((x) => document.documentElement.outerHTML.includes(x), SB_ADMIN_TOKEN)));
  await shot('pro-rotated-shown-once-1440');
  await press(LAB_PAGE + ' .sbp-once [data-sb-action="token-hide"]');
  await delay(400);
  a = await active();
  step('I\'ve stored it — hide: the token leaves the page, focus never on body',
    !(await page.evaluate((x) => document.documentElement.outerHTML.includes(x), rotated)) && a && !a.body, JSON.stringify(a));

  // ── Remove a member, by real pointer (audit M3, M4, M5; minor 3) ─────────
  await press(LAB_PAGE + ' [data-tb-act="person"][aria-label="Open River"]');
  await until('River’s drawer', () => /Remove River/.test((document.getElementById('reader-root') || {}).innerText || ''), null, 5000);
  step('River’s drawer: pages, sends, and Remove River (it needs your admin code)', /Sends/.test(await drawerWords()) && /needs your admin code/.test(await drawerWords()));
  await press('#reader-root [data-tb-act="remove"]');
  await until('the revoke panel', (s) => !!document.querySelector(s + ' .tb-revoke'), LAB_PAGE, 5000);
  await until('the revoke fields', (id) => !!document.getElementById('sb-revoke-token-' + id), SB_IDS.lab, 20000);
  await delay(300);
  a = await active();
  step('M4: Remove River → the panel IN THE PAGE (never a drawer), focus never on body',
    a && !a.body && await page.evaluate(() => !document.querySelector('.tb-revoke').closest('#reader-root')), JSON.stringify(a));
  await press('#sb-revoke-token-' + SB_IDS.lab);
  await page.send('Input.insertText', { text: rotated });
  const code = await page.evaluate(() => { const m = document.querySelector('.tb-revoke .sb-admin-hint .mono'); return m ? m.textContent : ''; });
  step('the panel names River as the one picked, the code to type is REVOKE-…', /^REVOKE-/.test(code), code);
  await press('#sb-revoke-confirm-' + SB_IDS.lab);
  await page.send('Input.insertText', { text: code });
  await shot('pro-revoke-typed-1440');
  await proSwitch(false);
  const confirmVal = () => page.evaluate((id) => { const e = document.getElementById('sb-revoke-confirm-' + id); return e ? e.value : null; }, SB_IDS.lab);
  step('M3: Pro off with the revoke panel open — it stays, the typed admin code and the code are still in their fields',
    (await fieldLen('sb-revoke-token-')) === rotated.length && (await confirmVal()) === code, JSON.stringify([await fieldLen('sb-revoke-token-'), await confirmVal()]));
  const whoS = await page.evaluate(() => [...document.querySelectorAll('.tb-revoke .sb-member-who')].map((x) => x.textContent.trim()));
  step('minor 3: Simple names the members — no short id, never "fellow"', whoS.length >= 2 && whoS.every((x) => !/[0-9a-f]{8}…|\bfellow\b/i.test(x)) && whoS.some((x) => /River/.test(x)), whoS.join(' | '));
  await shot('simple-revoke-pinned-1440');
  await proSwitch(true);
  await until('the revoke button unlocked', () => { const b = document.querySelector('.tb-revoke [data-sb-action="revoke-run"]'); return b && !b.disabled; }, null, 5000);
  await press('.tb-revoke [data-sb-action="revoke-run"]');
  await until('the revoke outcome', (s) => /Revocation complete/.test((document.querySelector(s) || {}).innerText || ''), LAB_PAGE, 90000)
    .catch(async (e) => { console.log('    page at timeout: ' + (await mainWords()).slice(0, 1500)); throw e; });
  await delay(600);
  t = await mainWords();
  a = await active();
  step('a REAL revoke by real pointer: the outcome is said, focus never on body', /Revocation complete/.test(t) && a && !a.body, (t.match(/Revocation[^.]*\./) || [t.slice(0, 200)])[0] + ' ' + JSON.stringify(a));
  await shot('pro-revoked-1440');
  await proSwitch(false);
  step('Pro off: the revoke\'s outcome is still said in Simple', /Revocation complete/.test(await mainWords()));

  // ── 2. a member whose token GitHub rejects ──────────────────────────────
  // Retired at the integration: "Simple draws the Shared Brain tab for a second
  // domain opened in the same visit (the lens fix in mountHostedSections)" —
  // there is no hosted tab any more; the brain is reached from the list.
  console.log('\n2. a member brain whose token GitHub rejects (Star Club), from the list');
  const STAR_PAGE = brainSel(SB_IDS.star);
  await press('#tb-crumb-list');
  await until('the list', () => !!document.querySelector('.tb-page[data-tb-page="list"] .tb-table'), null, 10000);
  await press('#tb-open-' + SB_IDS.star);
  await until('Star Club’s page', (s) => !!document.querySelector(s), STAR_PAGE, 10000);
  await delay(600);
  {
    // R3 (v4.11.2 fix round; the F4 rule): opened with the pointer, focus is
    // on the breadcrumb (for a screen reader) and it draws NO ring.
    const r3 = await page.evaluate(() => { const c = document.getElementById('tb-crumb-list'); const cs = c ? getComputedStyle(c) : null;
      // The ring is base.css's :focus-visible box-shadow (or an outline).
      const ring = (st) => (st.boxShadow && st.boxShadow !== 'none') || (st.outlineStyle !== 'none' && st.outlineWidth !== '0px');
      const out = { focused: !!c && document.activeElement === c, ring: cs ? ring(cs) : null, input: document.documentElement.getAttribute('data-input') };
      // The case the screen capture met: the browser judged the script's
      // focus "visible" although the last input was the pointer. Forced
      // here (focusVisible), the crumb must still draw no ring.
      if (c) { c.blur(); c.focus({ focusVisible: true }); const f = getComputedStyle(c); out.forcedVisible = c.matches(':focus-visible'); out.forcedRing = ring(f); out.shadow = f.boxShadow; }
      return out; });
    step('R3: after opening a brain with the pointer the breadcrumb has focus and draws no ring (also when the browser calls that focus visible)',
      r3.focused && r3.ring === false && r3.forcedVisible === true && r3.forcedRing === false, JSON.stringify(r3));
  }
  t = await mainWords();
  await until('the token verdict', (s) => /GitHub token rejected|GitHub token works|Can’t check now|Can’t tell yet/.test((document.querySelector(s) || {}).innerText || ''), STAR_PAGE, 20000).catch(() => null);
  t = await mainWords();
  step('V-3 (a): the GitHub token is checked when the page opens, in the people read — the stub rejects it: "GitHub token rejected" on This connection, no Check now pressed, and never "not checked"',
    /This connection[^]*GitHub token rejected/.test(t) && !/not checked/i.test(t), (t.match(/This connection.{0,160}/) || [''])[0]);
  step('member: the role says member; no Combine, no Invite', /\bmember\b/.test(t) && !(await page.evaluate((s) => !!document.querySelector(s + ' [data-sb-action="synthesize-open"]'), STAR_PAGE)) && !(await page.evaluate(() => !!document.getElementById('tb-invite'))));
  step('skipped pages: the row (needs you) with Retry on next send, its file named',
    /1 page failed to send/.test(t) && /light-pollution/.test(t) && /Retry on next send/.test(t)
    && await page.evaluate((s) => !!document.querySelector(s + ' .tb-row.is-need [data-sb-action="unskip"]'), STAR_PAGE));
  await press('#tb-conn-open');
  await until('This connection’s drawer', () => /GitHub token/.test((document.getElementById('reader-root') || {}).innerText || ''), null, 5000);
  t = await mainWords();
  step('the rejection is a notice ON THE PAGE with its support line, in Simple (v4.20.0: opening the page checks, no Check now)', /GitHub rejected the stored GitHub token\./.test(t) && /Technical detail \(for support\)/.test(t) && !/Check now/.test(t + await drawerWords()));
  step('…the drawer says GitHub token rejected, with Open GitHub access', /GitHub token rejected/.test(await drawerWords()) && /Open GitHub access/.test(await drawerWords()));
  step('…no token field on the page or in the drawer', await page.evaluate(() => !document.querySelector('#view-root input[type="password"], #reader-root input[type="password"]')));
  await press('#reader-root [data-setup-door]');
  await until('that Shared Brain’s row in GitHub access', () => !!document.querySelector('#setup-dock [data-su-flow="github-token"]'), null, 15000);
  await delay(500);
  step('…Open GitHub access: the drawer is gone, Setup shows the one step with one password field, focus not on body',
    await page.evaluate(() => document.querySelectorAll('#setup-dock input[type="password"]').length === 1 && !!document.activeElement && document.activeElement !== document.body), JSON.stringify(await active()));
  await shot('simple-member-rejected-token-1440');
  await key('Escape', 'Escape', 27);
  await delay(500);

  // ── 3. an admin GitHub brain: the invite drawer ─────────────────────────
  // Retired at the integration: "a real GitHub brain shows the Invite step, at
  // 2", "the helper opens UNDER the Invite someone row", "Close → focus on the
  // Invite someone row's Invite…", "the permanent Invite someone row stays in
  // Simple" and "minor 6: Another group?" — Invite is the page header's button
  // and the helper is its drawer (asserted below); Start or join is the list's.
  console.log('\n3. an admin GitHub brain (Reading Group): the invite drawer');
  const RG_PAGE = brainSel(SB_IDS.reading);
  await press('#tb-crumb-list');
  await until('the list', () => !!document.querySelector('.tb-page[data-tb-page="list"] .tb-table'), null, 10000);
  await press('#tb-open-' + SB_IDS.reading);
  await until('Reading Group’s page', (s) => !!document.querySelector(s) && !!document.getElementById('tb-invite'), RG_PAGE, 10000);
  step('an admin GitHub brain: Invite in the header, in Simple', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off' && !!document.getElementById('tb-invite')));
  step('…its repository is said', /example-reader\/reading-group/.test(await mainWords()));
  await page.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], origin: A.origin }).catch(() => null);
  await press('#tb-invite');
  await until('the invite code ready', () => { const b = document.querySelector('#reader-root [data-tb-act="invite-copy"]'); return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true'; }, null, 15000);
  await delay(300);
  let ivw = await drawerWords();
  step('Invite: three steps, the Collaborators row with Open GitHub, the invite code', /Invite someone to Reading Group/.test(ivw) && /Add them on GitHub/.test(ivw) && /Settings › Collaborators/.test(ivw) && /Open GitHub/.test(ivw) && /Copy the invite code/.test(ivw), ivw.slice(0, 300));
  step('the Collaborators link points at the repo\'s settings', await page.evaluate(() => [...document.querySelectorAll('#reader-root a')].some((x) => x.href === 'https://github.com/example-reader/reading-group/settings/access')));
  step('…the invite code is said not to be the admin code; no admin code in the drawer or on the page',
    /not your admin code/.test(ivw) && !/sbat_/.test(ivw) && !(await page.evaluate(() => /sbat_/.test(document.getElementById('view-root').innerHTML + document.getElementById('reader-root').innerHTML))));
  a = await active();
  step('…focus is in the drawer, never on body', a && !a.body, JSON.stringify(a));
  await shot('t4-invite');
  await press('#reader-root [data-tb-act="invite-copy"]');
  await until('Copied', () => /Copied ✓/.test((document.getElementById('reader-root') || {}).innerText || ''), null, 5000).catch(() => null);
  const clip = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return 'ERR ' + e.message; } });
  step('Copy the invite code: the clipboard holds an invite code (sbi_…), never the admin code', /^sbi_/.test(clip) && !/sbat_/.test(clip), clip.slice(0, 12));
  ivw = await drawerWords();
  step('…the button says Copied ✓ and the first two steps are done', /Copied ✓/.test(ivw)
    && await page.evaluate(() => document.querySelectorAll('#reader-root [data-step-state="done"]').length === 2), ivw.slice(0, 200));
  await shot('simple-invite-helper-1440');
  await key('Escape', 'Escape', 27);
  await delay(500);
  a = await active();
  step('minor 2: Esc closes the drawer and focus returns to Invite, never body', a && a.id === 'tb-invite', JSON.stringify(a));
  await press('#tb-invite');
  await until('the drawer again', () => { const b = document.querySelector('#reader-root [data-tb-act="invite-copy"]'); return b && b.getAttribute('aria-disabled') !== 'true' && !b.disabled; }, null, 10000);
  step('Invite again: the same drawer, the invite code ready to copy at once (it is kept)', /Invite someone to Reading Group/.test(await drawerWords()));

  // ── 3b. v4.19.0 (U3): the Team projects in this brain's repository, with Join… ──
  await key('Escape', 'Escape', 27); await delay(400);
  await page.evaluate(() => { const of = window.fetch; window.__finds = 0; window.__findOf = of;
    window.fetch = async (u, o) => (String(u) === '/api/team/find' ? (window.__finds++, new Response(JSON.stringify({ ok: true, projects: [{ key: 'u100-7f3c9a21', name: 'ticket-search', owner: 'Ana Kos', joined: false }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })) : of(u, o)); });
  await press('#tb-crumb-list');
  await until('the list', () => !!document.querySelector('.tb-page[data-tb-page="list"] .tb-table'), null, 10000);
  step('the list asks for no Team project', await page.evaluate(() => window.__finds) === 0);
  await press('#tb-open-' + SB_IDS.reading);
  await until('Join…', () => !!document.getElementById('tb-join-u100-7f3c9a21'), null, 10000);
  step('opening the page asks once; the row says who works on what, with one Join…', await page.evaluate(() => window.__finds === 1 && /Ana Kos works on the project “ticket-search” with this team/.test(document.querySelector('[data-tb-rowkey="project-u100-7f3c9a21"]').textContent) && document.querySelectorAll('[id^="tb-join-"]').length === 1));
  await delay(3000);
  step('…and never again by itself', await page.evaluate(() => window.__finds) === 1);
  await press('#tb-join-u100-7f3c9a21');
  await until('Setup', () => !!document.querySelector('.su-dock'), null, 10000);
  step('Join… opens Setup beside the page; focus never on body', await notBody());
  await page.evaluate(() => { const b = document.querySelector('.su-dock [aria-label="Close Setup"]'); if (b) b.setAttribute('data-e2e-close', '1'); });
  await press('[data-e2e-close="1"]'); await delay(400);
  await page.evaluate(() => { window.fetch = window.__findOf; });

  // ── 4. 375 px ──────────────────────────────────────────────────────────
  // Retired at the integration: "minor 8: at 375 px 'What leaves this computer'
  // is not cut off" — that row is gone; every row title of the page is held to
  // the same rule instead.
  console.log('\n4. 375 px');
  await page.setViewport(375, 812, 1);
  await delay(700);
  step('375 px, Simple, the invite drawer open: no sideways scroll', await noSideways());
  await shot('simple-invite-helper-375');
  await key('Escape', 'Escape', 27);
  await delay(400);
  await press('#tb-crumb-list');
  await until('the list', () => !!document.querySelector('.tb-page[data-tb-page="list"] .tb-table'), null, 10000);
  await press('#tb-open-' + SB_IDS.lab);
  await until('Lab Notes’ page', (s) => !!document.querySelector(s), LAB_PAGE, 10000);
  await delay(700);
  const wide = () => page.evaluate(() => [...document.querySelectorAll('#view-root *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(-3).map((e) => e.tagName + '.' + String(e.className).slice(0, 60) + ' ' + Math.round(e.getBoundingClientRect().right)).join(' | '));
  step('375 px, Simple, Lab Notes: no sideways scroll', await noSideways(), await wide());
  step('375 px, Simple: the flow picture\'s lines fit their nodes', (await flowFaults(LAB_PAGE)).length === 0, (await flowFaults(LAB_PAGE)).join('; '));
  {
    const title = await longFlow('Silver Harbor Shared Brain');
    const f = await flowFaults('#e2e-long-flow');
    step('375 px, Simple: the long-name flow fits its nodes (the picture scrolls in its own box, never the page)', f.length === 0 && title.indexOf('Silver Harbor Shared Brain') === 0, f.join('; '));
    await page.evaluate(() => { const h = document.getElementById('e2e-long-flow'); if (h) h.remove(); });
  }
  step('at 375 px no row title of the page is cut off', await page.evaluate((s) => [...document.querySelectorAll(s + ' .tb-row-title')].filter((e) => e.getClientRects().length).every((e) => e.scrollWidth <= e.clientWidth + 1), LAB_PAGE));
  await shot('simple-admin-375');
  // v4.11.1 (V-2 a) at 375 px, in the mode named: Start or join's paste field fits and reads a real invite.
  const joinAt375 = async (mode) => {
    await press('#tb-crumb-list');
    await until('the list', () => !!document.querySelector('.tb-page[data-tb-page="list"] .tb-table'), null, 10000);
    await press('#tb-start-join');
    await until('the Start or join drawer', () => !!document.querySelector('#reader-root #tb-invite-code'), null, 8000);
    const fits = await page.evaluate(() => { const f = document.getElementById('tb-invite-code').getBoundingClientRect(); return f.left >= 0 && f.right <= innerWidth + 1 && f.width > 200; });
    step('375 px, ' + mode + ': the invite code\'s paste field fits the drawer', fits && await noSideways());
    const code = 'sbi_' + Buffer.from(JSON.stringify({ v: 1, repo: 'e2e-owner/e2e-brain', name: 'E2E Group', shared_domain: 'e2e-group', branch: 'main', storage_type: 'github' })).toString('base64url');
    await press('#tb-invite-code');
    await page.send('Input.insertText', { text: code });
    await until('the invite read', () => /Invite for: E2E Group/.test((document.getElementById('tb-invite-status') || {}).textContent || ''), null, 5000).catch(() => null);
    step('375 px, ' + mode + ': a pasted invite reads ✓ and lights Continue to join', await page.evaluate(() => /Invite for: E2E Group/.test(document.getElementById('tb-invite-status').textContent) && document.getElementById('tb-continue').getAttribute('aria-disabled') !== 'true'));
    await shot((mode === 'Pro' ? 'pro' : 'simple') + '-join-paste-375');
    await key('Escape', 'Escape', 27);
    await delay(400);
    await press('#tb-open-' + SB_IDS.lab);
    await until('Lab Notes’ page', (s) => !!document.querySelector(s), LAB_PAGE, 10000);
    await delay(500);
  };
  await joinAt375('Simple');
  await setProServer(A.origin, true);
  await page.evaluate(() => location.reload());
  await until('Pro after reload', () => document.documentElement.getAttribute('data-pro') === 'on', null, 30000);
  await until('Team’s brain after reload', () => !!document.querySelector('.tb-page'), null, 30000).catch(async () => {
    await press('#rail [data-view="shared"]');
    await until('Team’s brain', () => !!document.querySelector('.tb-page'), null, 20000);
  });
  if (!(await page.evaluate((s) => !!document.querySelector(s), LAB_PAGE))) {
    await until('the list', () => !!document.querySelector('.tb-page[data-tb-page="list"] .tb-table'), null, 20000);
    await press('#tb-open-' + SB_IDS.lab);
    await until('Lab Notes’ page', (s) => !!document.querySelector(s), LAB_PAGE, 10000);
  }
  await until('the people', (s) => !!document.querySelector(s + ' .tb-people-table'), LAB_PAGE, 20000).catch(() => null);
  await delay(800);
  step('375 px, Pro: no sideways scroll (the people table stacks)', await noSideways(), await wide());
  await joinAt375('Pro');
  await until('the people', (s) => !!document.querySelector(s + ' .tb-people-table'), LAB_PAGE, 20000).catch(() => null);
  {
    const t375 = await mainWords();
    step('375 px, Pro: This connection is ONE block (said once), its facts by name', (t375.match(/This connection/g) || []).length === 1 && (/Repository [\w.-]+\/[\w.-]+/.test(t375) || /Where it lives a folder on this computer/.test(t375)) && !/Your copy shared-/.test(t375), (t375.match(/This connection.{0,200}/) || [''])[0]);
    step('375 px, Pro: the flow picture\'s lines fit their nodes', (await flowFaults(LAB_PAGE)).length === 0, (await flowFaults(LAB_PAGE)).join('; '));
    const title = await longFlow('Silver Harbor Shared Brain');
    step('375 px, Pro: the long-name flow fits its nodes', (await flowFaults('#e2e-long-flow')).length === 0 && title.indexOf('Silver Harbor Shared Brain') === 0);
    await page.evaluate(() => { const h = document.getElementById('e2e-long-flow'); if (h) h.remove(); });
  }
  await shot('pro-admin-375');
  // Leave's question is in This connection's drawer: its Cancel by real pointer.
  await press('#tb-conn-open');
  await until('This connection’s drawer', () => !!document.querySelector('#reader-root [data-tb-act="leave"]'), null, 5000);
  await press('#reader-root [data-tb-act="leave"]');
  await until('the leave question', () => !!document.querySelector('#reader-root .tb-leave-ask'), null, 5000);
  const hit = await hitTest('#reader-root [data-tb-act="leave-cancel"]');
  step('375 px: the leave question’s Cancel is hit by a real pointer at its centre', hit.ok, hit.why);
  await press('#reader-root [data-tb-act="leave-cancel"]');
  await delay(300);
  await key('Escape', 'Escape', 27);
  await delay(400);
  await page.setViewport(1440, 1000, 1);
  await setProServer(A.origin, false);
  await page.evaluate(() => location.reload());
  await until('Simple after reload', () => document.documentElement.getAttribute('data-pro') === 'off', null, 30000);
  await delay(800);

  const stubA = readFileSync(A.stubLog, 'utf8');
  step('no provider or GitHub call left the machine (the stub refused nothing)', !/"blocked"/.test(stubA), stubA.split('\n').filter((l) => /blocked/.test(l)).slice(0, 3).join(' '));
  step('the push and the token check went to the STUB (model deltas, GitHub 401)', /"what":"delta"/.test(stubA) && /"kind":"github"/.test(stubA));

  // ── 4b. TEAM'S BRAIN and HOME (2026-12-02, B-11…B-18, B-24) ─────────────
  console.log("\n4b. Team's brain (the rail's place) and Home");
  await press('#rail [data-view="shared"]');
  await until('the Shared Brains list', () => !!document.querySelector('.tb-page[data-tb-page="list"] .tb-table'), null, 20000);
  await delay(600);
  let tw = await mainWords();
  step("Team's brain: the list's columns are the legend: You send · You get (V-6 a)", /From your domain/i.test(tw) && /You send/i.test(tw) && /You get/i.test(tw) && !/Your pages → group|Group → your copy/i.test(tw), tw.slice(0, 300));
  step("Team's brain: no sidebar (data-no-sidebar)", await page.evaluate(() => document.documentElement.hasAttribute('data-no-sidebar')));
  step("Team's brain: at most ONE primary on the list", (await primaries()) <= 1, String(await primaries()));
  step('never "In sync" on the list', !IN_SYNC.test(tw));
  step('Start or join is a header button', /Start or join/.test(tw));
  await shot('t1-list');
  // Gate final #3c (t1 "All sent" vs t3 "23 to send"): the list and the
  // brain's page read ONE send state at the same moment. (t3 was taken
  // before the first send and t1 after it: two moments, not two answers.)
  {
    const listWord = await page.evaluate((id) => { const r = document.querySelector('#tb-open-' + id); const row = r && r.closest('tr, .tb-row, li'); return row ? row.innerText.replace(/\s+/g, ' ') : ''; }, SB_IDS.lab);
    await press('#tb-open-' + SB_IDS.lab);
    await until("Lab Notes' page", (s) => !!document.querySelector(s), LAB_PAGE, 20000);
    await delay(600);
    const pageWords = await mainWords();
    const sentL = /All sent/.test(listWord);
    const waitL = /(\d+) to send/.exec(listWord);
    const waitP = /(\d+) (?:pages? )?(?:to send|are ready to send|is ready to send)/.exec(pageWords);
    step('one send state: the list row and the brain\'s page agree (gate final #3c)',
      (sentL && !waitP) || (!!waitL && !!waitP && waitL[1] === waitP[1]) || (!sentL && !waitL && !waitP), listWord.slice(0, 160) + ' | ' + pageWords.slice(0, 200));
    await shot('t3-after-send');
    await press('#rail [data-view="shared"]');
    await until('the Shared Brains list', () => !!document.querySelector('.tb-page[data-tb-page="list"] .tb-table'), null, 20000);
    await delay(400);
  }
  await press('#tb-start-join');
  await until('the Start or join drawer', () => !!document.querySelector('#reader-root .tb-doors'), null, 5000);
  const sj = await page.evaluate(() => document.getElementById('reader-root').innerText.replace(/\s+/g, ' '));
  step('Start or join: two doors, a wizard rail "Step 1 of 4", the invite code\'s paste field (not a password)', /Join/.test(sj) && /Start a new one/.test(sj) && /Step 1 of 4/.test(sj) && /The invite code/i.test(sj) && /not a password/.test(sj), sj.slice(0, 260));
  // v4.11.2 (screen compare E7): the wizard rail's ring is in Team's brain's
  // colour, the later steps are dimmed but readable (≥ 3:1), and "Step 1 of 4"
  // is a small tag on the box's edge (not a line of its own).
  step('E7: the ring is Team’s brain’s colour, later labels are dimmer than the current one and ≥ 3:1, "Step 1 of 4" sits on the box’s top edge', await page.evaluate(() => {
    const r = document.getElementById('reader-root');
    const ring = r.querySelector('.kit-steps-item.is-now .kit-steps-now'); const box = r.querySelector('.kit-steps-box'); const tag = r.querySelector('.kit-steps-count');
    if (!ring || !box || !tag) return 'missing';
    const probe = document.createElement('span'); probe.style.color = 'var(--brain-team)'; document.body.appendChild(probe);
    const team = getComputedStyle(probe).color; probe.remove();
    const rgb = (c) => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const lum = (c) => { const v = rgb(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const ratio = (a, b) => { const A = lum(a); const B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
    let bg = null; for (let e = box; e && !bg; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && !/rgba\([^)]*,\s*0\)$/.test(c) && c !== 'transparent') bg = c; }
    const nowL = getComputedStyle(r.querySelector('.kit-steps-item.is-now .kit-steps-label')).color;
    const later = [...r.querySelectorAll('.kit-steps-item.is-later .kit-steps-label')].map((e) => getComputedStyle(e).color);
    const tb = tag.getBoundingClientRect(); const bb = box.getBoundingClientRect();
    const ok = getComputedStyle(ring).color === team && later.length === 3 && later.every((c) => c !== nowL && ratio(c, bg) >= 3)
      && tb.top < bb.top + 2 && tb.bottom > bb.top && tb.right <= bb.right && tb.height < 30 && tb.height < (bb.bottom - bb.top) / 3;
    return ok || JSON.stringify({ ring: getComputedStyle(ring).color, team, later, nowL, bg, tag: [tb.top, tb.bottom, tb.right], box: [bb.top, bb.right] });
  }).then((v) => { if (v !== true) console.log('    E7 detail: ' + v); return v === true; }));
  step('V-2: the drawer holds the invite field only — never a GitHub token field', await page.evaluate(() => { const r = document.getElementById('reader-root'); return r.querySelectorAll('input, textarea').length === 1 && !!r.querySelector('#tb-invite-code') && !r.querySelector('input[type="password"]'); }));
  await shot('t5-start-join');
  await key('Escape', 'Escape', 27);
  await delay(500);
  step('Esc closes the drawer and focus returns to Start or join', (await active()).id === 'tb-start-join', JSON.stringify(await active()));
  await press('#tb-open-' + SB_IDS.lab);
  await until('the Lab Notes page', () => !!document.querySelector('.tb-page[data-tb-page="brain"] .tb-brain'), null, 10000);
  step('E8: the Shared Brain page body is not a box around boxes (no border, shadow, background or padding on .tb-brain)', await page.evaluate(() => {
    const b = getComputedStyle(document.querySelector('.tb-page[data-tb-page="brain"] .tb-brain'));
    return b.borderTopWidth === '0px' && b.borderLeftWidth === '0px' && b.boxShadow === 'none' && b.paddingTop === '0px' && /rgba\(0, 0, 0, 0\)|transparent/.test(b.backgroundColor);
  }));
  await delay(800);
  tw = await mainWords();
  step('one Shared Brain page: the flow, Send and receive, Who wrote it, This connection', !!(await page.evaluate(() => document.querySelector('.tb-glance [data-viz="flow"]'))) && /Send and receive/i.test(tw) && /Who wrote it/i.test(tw) && /This connection/.test(tw), tw.slice(0, 400));
  step('Get updates says when it last updated, never "In sync"', /Updated|No updates yet/.test(tw) && !IN_SYNC.test(tw));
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
  step('Invite: three steps, Open GitHub, Copy the invite code, no admin code', /Add them on GitHub/.test(iw) && /Open GitHub/.test(iw) && /Copy the invite code/.test(iw) && !/sbat_/.test(iw), iw.slice(0, 300));
  await key('Escape', 'Escape', 27);
  await delay(400);
  // Fix round A (audit M1, its own repro): every return to Team's brain asks
  // again who wrote it — the kept reading first, then a background re-read.
  await page.evaluate(() => {
    window.__membersReads = [];
    if (!window.__membersCounted) {
      const f = window.fetch.bind(window);
      window.fetch = (u, i) => { const m = /\/api\/sharedbrain\/([^/]+)\/members/.exec(String(u)); if (m) window.__membersReads.push(m[1]); return f(u, i); };
      window.__membersCounted = true;
    }
  });
  for (let lap = 1; lap <= 2; lap++) {
    await press('#rail [data-view="home"]');
    await until('Home', () => !!document.querySelector('.hm-page'), null, 20000);
    await delay(500);
    const before = await page.evaluate(() => window.__membersReads.length);
    await press('#rail [data-view="shared"]');
    await until('the Shared Brains list', () => !!document.querySelector('.tb-page[data-tb-page="list"] .tb-table'), null, 20000);
    await delay(1500);
    const reads = await page.evaluate((n) => window.__membersReads.slice(n), before);
    step("revisit " + lap + ": Team's brain asks again who wrote it (cache first, then a refresh)", reads.includes(SB_IDS.lab), JSON.stringify(reads));
  }
  await page.setViewport(375, 800, 1);
  await delay(600);
  step("375 px: Team's brain has no sideways scroll", await noSideways());
  await page.setViewport(1440, 1000, 1);
  await press('#rail [data-view="home"]');
  await until('Home', () => !!document.querySelector('.hm-page .kit-band-quiet') && !document.querySelector('.hm-page [aria-busy]'), null, 20000);
  await delay(600);
  await shot('h1-running');
  const hw = await mainWords();
  const hm = await page.evaluate(() => ({ rows: document.querySelectorAll('.hm-lvl-red .hm-need, .hm-lvl-amber .hm-need').length, badge: ((document.querySelector('#rail [data-view="home"] .rail-need') || {}).textContent || '').trim() }));
  step('Home: the rail ◆ N equals the Needs you rows', hm.rows === 0 ? hm.badge === '' : hm.badge === String(hm.rows), JSON.stringify(hm));
  step('Home: Ask is the one filled button of the page\'s size', await page.evaluate(() => [...document.querySelectorAll('.hm-page .btn-primary:not(.btn-xs)')].map((b) => b.id).join()) in { '': 1, 'hm-ask': 1 });
  step('Home never says "In sync"', !IN_SYNC.test(hw));
  if (await page.evaluate(() => !!document.querySelector('.hm-need [data-hm-act="send"]'))) {
    await press('.hm-need [data-hm-act="send"]');
    await until('the Shared Brain page with Send’s confirm open', () => !!document.querySelector('.tb-brain .sbp-confirm'), null, 15000);
    step('Home’s Send opens the Shared Brain page with its priced confirm open (never skipped)', /Nothing has been sent yet/.test(await mainWords()));
    await press('.sbp-confirm [data-sb-action="push-cancel"]');
  } else {
    step('Home: no send waits, so no Send row (nothing invented)', !/ready to send/.test(hw));
  }

  // ── 5. the flag off: "···" › Join / Start open Team's brain's drawer ────
  // Retired at the integration (2026-12-02), the in-place wizard over the
  // domain page being gone:
  //   · "flag off, Simple: no Shared Brain tab on a domain in none" — no domain
  //     has a Shared Brain tab any more (Notes has no Goes to chip: asserted);
  //   · "…the join wizard is open IN PLACE, over the Notes domain page" and
  //     "…and the Shared Brain tab is drawn and selected beneath it" — Join opens
  //     Team's brain's Start or join drawer on the Join door (asserted);
  //   · "…walked to the domains step with real presses: Notes, and only Notes,
  //     is pre-ticked" — RESTORED in fix round A: the "···" item carries the
  //     domain through the Start or join drawer to the wizard (D16);
  //   · "Start a new Shared Brain… (the tab, Simple): the create wizard opens in
  //     place over Notes" — Start is the drawer's other door (asserted).
  console.log('\n5. Shared Brain off: "···" › Join a Shared Brain… opens Team’s brain’s Start or join drawer');
  B = await boot({ flagOff: true });
  await page.navigate(B.origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'domains'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await page.navigate(B.origin);
  await until('the Domain page', () => !!document.querySelector('[data-kit-tabs="dmt"]'), null, 40000);
  await delay(800);
  await openDomain('notes');
  step('flag off: Notes, in no Shared Brain, has no Goes to Shared Brain chip', !(await page.evaluate(() => !!document.querySelector('[data-dm-goes="shared"]'))));
  await press('#dm-more');
  await until('the menu', () => !!document.querySelector('[role="listbox"]'), null, 5000);
  const opts = await page.evaluate(() => [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent.trim()));
  step('"···" offers Join a Shared Brain… and Start a new Shared Brain…', opts.includes('Join a Shared Brain…') && opts.includes('Start a new Shared Brain…'), opts.join(' · '));
  await shot('simple-more-menu-1440');
  await press('[role="option"][data-lb-value="join-shared"]');
  await until('the Start or join drawer', () => !!document.querySelector('#reader-root .tb-doors'), null, 15000);
  await delay(600);
  let sj5 = await drawerWords();
  step('"···" › Join a Shared Brain…: Team’s brain opens with its Start or join drawer', await page.evaluate(() => !!document.querySelector('.tb-page[data-tb-page="list"]')) && /Start or join a Shared Brain/.test(sj5), sj5.slice(0, 200));
  step('…on the Join door (pressed, tinted, ✓), its step 1 the invite code',
    await page.evaluate(() => { const d = document.querySelector('#reader-root [data-tb-act="door-join"]'); return !!d && d.getAttribute('aria-pressed') === 'true' && d.classList.contains('is-on') && !!d.querySelector('.tb-door-chosen'); })
    && /The invite code/i.test(sj5) && /Continue to join/.test(sj5));
  step('…the list behind says Shared Brain is off on this computer', /Shared Brain is off on this computer/.test(await mainWords()));
  a = await active();
  step('…focus is in the drawer, never on body', a && !a.body, JSON.stringify(a));
  await shot('simple-join-drawer-1440');
  // V-2 (a): paste a REAL invite in the drawer (real keyboard input); it is read
  // with no request, says ✓, and Continue lights up.
  const joinRepo = 'e2e-owner/e2e-brain';
  const joinInvite = 'sbi_' + Buffer.from(JSON.stringify({ v: 1, repo: joinRepo, name: 'E2E Group', shared_domain: 'e2e-group', branch: 'main', storage_type: 'github' })).toString('base64url');
  step('…Continue to join waits for the code (aria-disabled)', await page.evaluate(() => (document.getElementById('tb-continue') || {}).getAttribute && document.getElementById('tb-continue').getAttribute('aria-disabled') === 'true'));
  await page.evaluate(() => { window.__sbReqs = []; const of = window.fetch; window.__ofr = of; window.fetch = (u, o) => { window.__sbReqs.push(String(u)); return of(u, o); }; });
  await press('#tb-invite-code');
  await page.send('Input.insertText', { text: joinInvite });
  await until('the invite read', () => /Invite for: E2E Group/.test((document.getElementById('tb-invite-status') || {}).textContent || ''), null, 5000);
  const reqs = await page.evaluate(() => { const r = window.__sbReqs || []; if (window.__ofr) window.fetch = window.__ofr; return r; });
  step('the pasted invite reads in place: "✓ Invite for: E2E Group · e2e-owner/e2e-brain", with NO request', await page.evaluate(() => /Invite for: E2E Group · e2e-owner\/e2e-brain/.test(document.getElementById('tb-invite-status').textContent) && !!document.querySelector('#tb-invite-status [data-state="ready"]')) && reqs.length === 0, JSON.stringify(reqs));
  step('…Continue to join lights up; focus stays in the field', await page.evaluate(() => document.getElementById('tb-continue').getAttribute('aria-disabled') !== 'true' && document.activeElement && document.activeElement.id === 'tb-invite-code'));
  await shot('t5-join-paste-1440');
  await press('#reader-root [data-tb-act="continue"]');
  await until('the wizard', () => !!document.querySelector('[role="dialog"]') && /Join/i.test(document.querySelector('[role="dialog"]').innerText), null, 15000);
  await delay(600);
  const flag = await page.evaluate(async () => (await (await fetch('/api/sharedbrain/feature-flag')).json()).enabled);
  step('Continue to join: the flag is turned on in the same press', flag === true);
  step('…and the join wizard is open', await page.evaluate(() => /Join/i.test(document.querySelector('[role="dialog"]').innerText)));
  await until('the token step', () => { const i = document.getElementById('sbw-pat-input'); return i && i.getClientRects().length; }, null, 10000);
  step('V-2 (a): the wizard opens AT the token step with the drawer\'s invite, focus in the token field',
    await page.evaluate((code) => /Step 2 of 4/.test((document.getElementById('sbw-stepcount') || {}).textContent || '') && document.getElementById('sbw-invite-token').value === code && document.activeElement && document.activeElement.id === 'sbw-pat-input', joinInvite));
  await shot('simple-join-in-place-1440');
  // Walk the join wizard to its domains step with real presses. The PAT check
  // is answered IN THE PAGE (no GitHub).
  {
    const repo = joinRepo;
    await page.evaluate((r) => {
      const of = window.fetch; window.__ofw = of;
      window.fetch = async (u, o) => (String(u) === '/api/sharedbrain/validate-pat'
        ? new Response(JSON.stringify({ valid: true, hasWriteAccess: true, repoFullName: r }), { status: 200, headers: { 'Content-Type': 'application/json' } })
        : of(u, o));
    }, repo);
    // The invite came from the drawer; the wizard is already at the token step.
    await press('#sbw-pat-input');
    await page.send('Input.insertText', { text: 'github_pat_E2E' + 'x'.repeat(40) });
    await press('#sbw-pat-check');
    await until('the token accepted', () => { const b = document.getElementById('sbw-step3-next'); return b && !b.disabled; }, null, 10000);
    await press('#sbw-step3-next');
    await until('the domains', () => document.querySelectorAll('[role="dialog"] input.cur-check[value]').length > 0, null, 10000);
    const offered = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] input.cur-check[value]')].map((x) => x.value + (x.checked ? '✓' : '')));
    step('…walked to the domains step with real presses: Notes is offered', offered.some((x) => /^notes/.test(x)), JSON.stringify(offered));
    // Restored (fix round A; retired in the integration without a decision):
    // opened from Notes's "···", the wizard pre-ticks Notes and ONLY Notes.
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
  // Start: the list's Start or join, the Start door, Continue to start.
  await until('Start or join', () => { const b = document.getElementById('tb-start-join'); return b && b.getAttribute('aria-disabled') !== 'true'; }, null, 15000);
  await press('#tb-start-join');
  await until('the Start or join drawer', () => !!document.querySelector('#reader-root [data-tb-act="door-start"]'), null, 5000);
  await press('#reader-root [data-tb-act="door-start"]');
  await until('the Start door', () => /Continue to start/.test((document.getElementById('reader-root') || {}).innerText || ''), null, 5000);
  sj5 = await drawerWords();
  step('Start a new one: its steps (make the repository first, the admin code shown once)', /Make the repository on GitHub/.test(sj5) && /Your admin code/.test(sj5), sj5.slice(0, 200));
  await press('#reader-root [data-tb-act="continue"]');
  await until('the create wizard', () => !!document.querySelector('[role="dialog"]') && /Set up a new Shared Brain/.test(document.querySelector('[role="dialog"]').innerText), null, 15000);
  step('Continue to start: the create wizard opens (the owner\'s case, B-SB1)',
    await page.evaluate(() => /Set up a new Shared Brain/.test(document.querySelector('[role="dialog"]').innerText)));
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
