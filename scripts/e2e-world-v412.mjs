#!/usr/bin/env node
/**
 * e2e-world-v412.mjs — the v4.12.0 screens from ONE consistent world, through
 * the REAL routes (LIVE_LOCAL; fix round 1, GATE-real-screens.md).
 *
 * scripts/fixtures/world-v412/world.mjs builds the world (Mac mini here,
 * MacBook Pro elsewhere, GitHub a local bare repository, 12 changes 4 days
 * old, Antigravity's note just now, Codex in use now, 97 originals, two
 * garbled names); the server is the real one (Time Machine, Show in Finder
 * and the network answered by world-v412/server-stub.mjs). No shim, no
 * fixture reading: every screen below is drawn by what the routes answer,
 * and the checks compare the SAME fact across screens:
 *   · Home's header and Backup tell the same backup state (G2, D5);
 *   · another computer's last backup reads the same on Home, Agents' brain
 *     and Backup (G6), never "dated ahead" (D1/G1), always by its friendly
 *     name (G3, G8);
 *   · an agent harness that saved here just now is in use, never "Set up
 *     later" (G7, C-3); no harness id under a title in Pro (G13);
 *   · Simple says no git words, no slugs (G4, G5/D4); the note card points
 *     at nothing below (G9); Needs you leads on a narrow screen (G12);
 *   · Back up now ends "Backed up — sent N changes to GitHub, brought in M"
 *     (D2/V-4); a garbled name is fixed from Health (H9: never from Backup).
 *
 *   node scripts/e2e-world-v412.mjs [--shots <dir>] [--keep]
 *   --shots writes the 16 pictures: h1 h2 p1 a1 a2 n1 n2 n3 p2 b1 b2 b3 b4 b5 e1 p3,
 *   and v4.12.1's: h3-home-pending, rail-a-pending, rail-b-need, rail-c-zero.
 *
 * v4.12.1 (quick truths): the knowledge folder sits inside a source checkout
 * with a second install id (world.mjs 1b) — Home shows ONE "Mac mini"; the
 * rail, Home's backup chip, its "Your backup" line and Backup say ONE count
 * (grey while waiting, ◆ for a need, nothing at 0); the "Picks it up" row is
 * a real press; Home's ⓘ never stands alone and gives focus back on Escape.
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { buildWorld, SERVER_PRELOAD, DOMAIN, PROJECT } from './fixtures/world-v412/world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}

if (!findBrowser()) {
  console.log('⊘ e2e-world-v412: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-world-'));
const W = buildWorld(base);
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
// Re-audit F6: the automatic-backup timer runs in this world (every 8 s; each tick reads the setting, off unless s2 turns it on).
Object.assign(env, W.env, { PORT: String(port), CURATOR_NO_OPEN: '1', CURATOR_AUTO_BACKUP_TIMER: '1', CURATOR_TEST_AUTO_BACKUP_MS: '8000' });
const child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
// The remote check (what the rail's badge makes): GitHub's 2 incoming files are known.
await fetch(origin + '/api/sync/remote-status').catch(() => null);
// Each project's setup check, as Projects makes it (the reading Home keeps and
// counts): Home and Agents' brain then count the same needs (gate final #1).
for (const p of ['exhibit-site', 'lecture-series']) await fetch(origin + '/api/setup/projects/' + DOMAIN + '/' + p).catch(() => null);

let browser = null;
let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 1000, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await page.navigate(origin + '/api/version');
  await page.evaluate((d) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    localStorage.setItem('curator-memory-last-project-v1', JSON.stringify({ [d]: 'exhibit-site' }));
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, DOMAIN);

  const until = async (label, fn, arg, ms = 25000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null;
      try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(120);
    }
  };
  const shot = async (name, { keepScroll = false } = {}) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast]').forEach((t) => { t.style.display = 'none'; }));
    if (!keepScroll) await page.evaluate(() => { const m = document.getElementById('main'); if (m && !document.querySelector('#reader-root .reader-panel')) m.scrollTop = 0; });
    // A drawer shot starts at the drawer's top (its kicker and title shown).
    await page.evaluate(() => { const b = document.querySelector('#reader-root .kit-drawer-body, #reader-root .reader-body'); if (b) b.scrollTop = 0; });
    await delay(250);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const shotRail = async (name) => {
    if (!SHOTS) return;
    const r = await page.evaluate(() => { const b = document.querySelector('#rail').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: Math.min(b.height, innerHeight) }; });
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const railBadge = () => page.evaluate(() => {
    const b = document.querySelector('#rail .rail-btn[data-view="sync"]');
    const g = b && b.querySelector('.rail-badge');
    return { state: g ? g.getAttribute('data-state') : null, text: g ? g.textContent.trim() : '', tip: b ? (b.getAttribute('data-tip') || b.getAttribute('title') || '') : '',
      color: g ? getComputedStyle(g).color : '' };
  });
  const pressPoint = async (x, y) => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await page.click(x, y);
  };
  const pressAt = async (sel) => {
    const h = await page.evaluate((x) => {
      const el = document.querySelector(x); if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { x: cx, y: cy, ok: !!hit && (hit === el || el.contains(hit)) };
    }, sel);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
  };
  const key = async (k, code, keyCode) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode });
  };
  const esc = async () => { await key('Escape', 'Escape', 27); await until('the drawer to close', () => !document.querySelector('#reader-root .reader-panel'), null, 8000).catch(() => null); await delay(300); };
  const words = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, sel);
  const setPro = async (on) => { await page.evaluate(async (v) => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v ? 'pro' : 'simple' }) }); }, on); };
  const go = async (view, ready) => {
    await page.evaluate((v) => { localStorage.setItem('curator-next-view', v); location.reload(); }, view);
    await until(view, ready, null, 40000);
    await delay(1500);
  };
  const homeReady = () => !!document.querySelector('.hm-page .kit-band-quiet') && !document.querySelector('.hm-page [aria-busy]');
  // v4.23.0: a project is ONE page (its last handoff and its tiles are drawn); the harness grid, every save and the figures are panels.
  const prjReady = () => !!document.querySelector('.prj-page .prj-last-text') && !!document.querySelector('.prj-page .rd-tile');
  const backupReady = () => !!document.querySelector('.syn-v412 [data-syn-glance]') && !!document.querySelector('.syn-v412 #syn-line');
  const panel = async (sel, ready) => { await pressAt(sel); await until('the panel behind ' + sel, ready, null, 20000); await delay(700); };
  const agentsPanel = () => panel('#prj-open-agents', () => !!document.querySelector('#reader-root .prj-grid [data-harness]'));
  const everySave = () => panel('#prj-history-open', () => !!document.querySelector('#reader-root .hd-item') && !!document.querySelector('#reader-root .hd-line'));
  const NOT_SIMPLE = /\bdated ahead\b|\bbranch\b|Sync complete|\bpushed\b|\bdemo-mac\b|\bsams-macbook\b|\bearly-computing\b|\bnight-sky\b/;

  // ═══ Home (h1, h2, p1) ════════════════════════════════════════════════════
  await page.navigate(origin);
  await until('Home', homeReady, null, 40000);
  await delay(1500);
  const h = await page.evaluate(() => ({
    status: ((document.querySelector('.hm-page .kit-op-status') || {}).textContent || '').replace(/\s+/g, ' '),
    needs: [...document.querySelectorAll('.hn-need')].map((n) => n.textContent.replace(/\s+/g, ' ').trim()),
    body: document.querySelector('.hm-page').textContent.replace(/\s+/g, ' '),
  }));
  // v4.22.0: 16, not 15 — previous.md is kept on EVERY overwrite, so Antigravity's save just now
  // changes one file more (current.md, journal.jsonl and previous.md).
  // v4.24.1 (owner, point 7): every handoff is also kept in full, so that save changes a fourth file,
  // the day's file in the project's folder `handoffs`: 17.
  // v4.12.1 (F1): RETIRED BY NAME 'h1 G2: the header tells the backup state —
  // "last backup 4 days ago · 15 changes waiting", never "backed up"' — the
  // count is the backup chip's beside the sentence (said once).
  const sentenceOnly = await words('.hm-page .kit-op-status-text');
  // Fix round 1 (cold gate 4, m1): RETIRED BY NAME 'h1 G2: the header says "last backup 4 days ago"…' — the
  // chip says the whole fact, "15 changes since your last backup, 4 days ago"; the sentence says nothing of the backup.
  // v4.22.0 (release review): RETIRED BY NAME 'h1 G2: the chip says "16 changes since your last backup, 4 days ago"' — Needs you holds
  // these old changes 40 px below, with the press, so the chip is away while it does (a waiting change with no need: §Q0 (a)).
  step('h1 G2: the sentence never says "last backup" or "backed up", and no chip repeats what Needs you says', !/\b(last backup|backed up)\b/.test(sentenceOnly) && !/since your last backup/.test(h.status), JSON.stringify({ sentenceOnly, status: h.status }));
  step('h1 D5: the Backup need says what it counts — "17 changes not backed up · the oldest is 4 days old"', h.needs.some((n) => /17 changes not backed up · the oldest is 4 days old/.test(n)), JSON.stringify(h.needs));
  step('h1 H8/E1: the newer handoffs are folded into ONE Backup row with Back up now — no "saved newer handoffs" row of its own', !h.needs.some((n) => /saved newer (notes|handoffs)/.test(n)) && h.needs.some((n) => /Back up now also brings in MacBook Pro’s newer handoffs/.test(n) && /Back up now/.test(n)), JSON.stringify(h.needs));
  // v4.23.0: RETIRED BY NAME every check of Who is working where: the picture left Home. test-presence-view.js holds what it said.
  step('h1 G1/G4/G5: no "dated ahead", no git words, no slug on Home (Simple)', !NOT_SIMPLE.test(h.body), (h.body.match(NOT_SIMPLE) || [])[0]);
  // v4.12.1 Q0 (F1): ONE count — the rail, and the need on Home.
  const one = await page.evaluate(() => {
    return {
      // SIMPLIFY #5 (v4.17.0): ONE Back up now per screen — the Needs-you row's.
      backUpNow: [...document.querySelectorAll('.hm-page [data-hm-act="back-up-now"], .hm-page [data-fix-kind="back-up-now"]')].concat([...document.querySelectorAll('.hm-page button')].filter((b) => b.textContent.trim() === 'Back up now')).filter((b, i, a) => a.indexOf(b) === i).filter((b) => !/primary/.test(b.className)).length,
      backUpNowAll: [...document.querySelectorAll('.hm-page button')].filter((b) => b.textContent.trim() === 'Back up now').length };
  });
  const rb = await railBadge();
  step('h1 Q0: the 17 old changes are said once, in Needs you, with the ONE Back up now', one.backUpNowAll === 1, JSON.stringify(one));
  step('h1 Q0: the rail draws ◆ for the need, and its tooltip says the same 17', rb.state === 'needs-you' && /17 changes not backed up yet/.test(rb.tip), JSON.stringify(rb));
  await shot('h1-home-simple');
  await shotRail('rail-b-need');
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  await page.setViewport(375, 812, 2);
  await go('home', homeReady);
  step('p1: no sideways scroll', await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1));
  await shot('p1-home-375');
  await page.setViewport(1440, 1000, 1);

  // ═══ Agents' brain (a1, n1, n3, a2, n2, p2) ══════════════════════════════
  await go('memory', prjReady);
  await until('the setup check', () => /Which agent can continue here: \d+ of \d+/.test(document.querySelector('.prj-foot').textContent), null, 25000);
  await agentsPanel();
  const a1 = await page.evaluate(() => ({
    cols: [...document.querySelectorAll('.prj-grid-col-name')].map((x) => x.textContent.trim()),
    later: [...document.querySelectorAll('.prj-grid-tr.is-later')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()),
    rows: [...document.querySelectorAll('.prj-grid-tr')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()),
    body: document.querySelector('#reader-root [data-prj-section="agents"]').textContent.replace(/\s+/g, ' '),
  }));
  step('a1 G3/G8: the columns are friendly names — "Mac mini", "MacBook Pro"', a1.cols[0] === 'Mac mini' && a1.cols.includes('MacBook Pro') && !a1.cols.some((c) => /-|^[a-f0-9]{6}$/i.test(c)), JSON.stringify(a1.cols));
  step('a1 G7: Antigravity saved here just now — in use, never "Set up later"', !a1.later.some((r) => /Antigravity/.test(r)) && a1.rows.some((r) => /Antigravity/.test(r)), JSON.stringify(a1.later));
  step('a1 G6: MacBook Pro\'s last backup is the same as Home and Backup (20 min ago), never "isn\'t known here yet"', /MacBook Pro\s*as of its backup 2[01] min ago/.test(a1.body) && !/isn’t known here yet/i.test(a1.body), a1.body.slice(0, 400));
  step('a1: no git words or slugs in Simple', !NOT_SIMPLE.test(a1.body), (a1.body.match(NOT_SIMPLE) || [])[0]);
  step('a1 H1: Claude Code’s MacBook Pro cell says its newer save waits on GitHub', a1.rows.some((r) => /^CC\s*Claude Code/.test(r) && /1 newer handoff waiting on GitHub · Back up now brings it in/.test(r)), JSON.stringify(a1.rows));
  step('a1 Q3: no raw host part where a computer is named', !/sams-mac-mini|sams-macbook-pro|demo-mac\b/.test(a1.body));
  await shot('a1-harnesses');
  await esc();
  const n1 = await page.evaluate(() => ({ by: document.querySelector('.prj-last-by').textContent, body: document.querySelector('.prj-page').textContent.replace(/\s+/g, ' '),
    foot: document.querySelector('.prj-foot').textContent.replace(/\s+/g, ' '), last: document.querySelector('.prj-last').textContent.replace(/\s+/g, ' ') }));
  step('n1 G8: the last handoff is "Antigravity · Mac mini · ‹when›", and its next step is said', /^Antigravity · Mac mini · /.test(n1.by) && /Next: Print the machine labels\./.test(n1.last), JSON.stringify(n1));
  step('n1: which agent can continue here, as a count', /Which agent can continue here: \d+ of \d+/.test(n1.foot), n1.foot);
  step('n1 H1: MacBook Pro’s newer handoffs are a need, before you start an agent', /MacBook Pro saved newer handoffs/.test(n1.body) && /Back up now before you start the agent/.test(n1.body), n1.body.slice(0, 600));
  step('n1: no git words or slugs, no byte count, no work-stream', !NOT_SIMPLE.test(n1.body) && !/\d+ bytes\b|work-stream/.test(n1.body), (n1.body.match(NOT_SIMPLE) || [])[0]);
  await shot('n1-project');
  await setPro(false);
  await page.setViewport(375, 812, 2);
  await go('memory', prjReady);
  step('p2: no sideways scroll at 375 px', await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1));
  const p2o = await page.evaluate(() => { const st = document.querySelector('.prj-page .kit-op-status'); const ac = document.querySelector('.prj-page .kit-op-acts'); return st && ac ? ac.getBoundingClientRect().top >= st.getBoundingClientRect().bottom - 1 : null; });
  step('p2 H11: at 375 px the header’s presses sit below the state sentence', p2o === true, String(p2o));
  await shot('p2-next-375');
  await page.setViewport(1440, 1000, 1);

  // ═══ Backup (b2, b3, b4, b5, e1, then Back up now → b1, p3) ═══════════════
  await go('sync', backupReady);
  const b2 = await page.evaluate(() => ({
    status: document.querySelector('.syn-v412 #syn-line .kl-words').innerText.replace(/\s+/g, ' ').trim(),
    needs: ((document.querySelector('.syn-v412 #syn-line') || {}).textContent || '').replace(/\s+/g, ' '),
    glance: document.querySelector('.syn-v412 [data-syn-glance]').textContent.replace(/\s+/g, ' '),
    rows: [...document.querySelectorAll('.syn-v412 [data-kit-row]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()),
    body: document.querySelector('.syn-v412').textContent.replace(/\s+/g, ' '),
  }));
  step('b2: "N changes not backed up"', /^\d+ changes not backed up/.test(b2.status), b2.status);
  step('b2 D5: the need counts the oldest change, the node says the last backup', /\d+ changes not backed up · the oldest is 4 days old/.test(b2.needs) && /Last backup 4 days ago/.test(b2.glance), JSON.stringify({ n: b2.needs.slice(0, 200), g: b2.glance.slice(0, 300) }));
  step('b2 G6: MacBook Pro "Backed up 20 min ago" — the same as Home and Agents\' brain', /MacBook Pro[^]*Backed up 20 min ago/.test(b2.glance), b2.glance.slice(0, 400));
  // RETIRED BY NAME (fix round 2, H3): 'b2 D3: its edge says "↓ 2 not here yet" (never cut)'.
  step('b2 H3: "N to bring in" is said once, on the Mac mini link — never again on MacBook Pro’s side', /\d+ to bring in/.test(b2.glance) && !/not here yet/.test(b2.glance), b2.glance.slice(0, 400));
  step('b2 H1: MacBook Pro’s node says that a newer save of it is on GitHub', /1 newer handoff from it · Back up now brings it in/.test(b2.glance), b2.glance.slice(0, 500));
  step('b2 H6: GitHub’s node shows no file count in Simple', !/\d+ files/.test(b2.glance), b2.glance.slice(0, 400));
  step('b2 D4: no Changes row; "N to send" opens them', !b2.rows.some((r) => /changes here/.test(r)) && /\d+ to send/.test(b2.glance), JSON.stringify(b2.rows));
  step('b2 G1/G4: no "dated ahead", no git words, no slugs (Simple)', !NOT_SIMPLE.test(b2.body), (b2.body.match(NOT_SIMPLE) || [])[0]);
  await shot('b2-backup-needs-you');
  await setPro(true);
  await go('sync', backupReady);
  await shot('b3-backup-pro');
  await setPro(false);
  await go('sync', backupReady);
  await pressAt('#syn-open-originals');
  await until('the originals drawer', () => /Original files on this computer only/.test((document.querySelector('#reader-root') || {}).textContent || ''), null, 10000);
  await delay(600);
  const b4 = await page.evaluate(() => ({
    kicker: ((document.querySelector('#reader-root .kit-drawer-kicker') || {}).textContent || '').trim(),
    t: document.querySelector('#reader-root').textContent.replace(/\s+/g, ' '),
    offRows: document.querySelectorAll('#reader-root .kit-drawer-row[data-state="off"]').length,
  }));
  step('b4: 97 files in 2 domains, by NAME; Time Machine "no backup disk"', /97 files/.test(b4.t) && /in 2 domains/.test(b4.t) && /Early Computing/.test(b4.t) && /Night Sky/.test(b4.t) && /no backup disk/.test(b4.t), b4.t.slice(0, 400));
  step('b4 H9: the drawer opens on ONE verdict — "Only on Mac mini — a lost disk loses them."; no garbled-names fix here (Health only)', /Only on Mac mini — a lost disk loses them\./.test(b4.t) && !/garbled/i.test(b4.t), b4.t.slice(0, 300));
  step('b4 G10: the drawer has its kicker; no domain line is a hollow ○', /Backup/.test(b4.kicker) && b4.offRows <= 1, JSON.stringify({ k: b4.kicker, off: b4.offRows }));
  await shot('b4-keep-a-copy-drawer', { keepScroll: true });
  await esc();
  await pressAt('#syn-open-connection');
  await until('the connection drawer', () => /Connected to/.test((document.querySelector('#reader-root') || {}).textContent || ''), null, 10000);
  await delay(600);
  const b5 = await words('#reader-root');
  step('b5 G4: GitHub token works; "can’t undo a backup"; no git client prose', /GitHub token works/.test(b5) && /can’t undo a backup/.test(b5) && !/git client/i.test(b5), b5.slice(0, 400));
  step('b5 H4: the folder has its row; with no path recorded it is “your knowledge folder”, never “not recorded yet”; Show in Finder is Setup › Start’s (v4.24.0)', /This folder\s*your knowledge folder/.test(b5) && !/not recorded yet/.test(b5) && !/\/var\/folders|\/Users\//.test(b5) && !/Show in Finder/.test(b5), b5.slice(0, 400));
  await shot('b5-connection-drawer', { keepScroll: true });
  await esc();
  await pressAt('#syn-cn-rename');
  await until('the name drawer', () => !!document.getElementById('cn-name-input'), null, 10000);
  await delay(600);
  const e1 = await words('#reader-root');
  step('e1: "Mac mini" in the field, the OS-name hint, MacBook Pro listed — no "dated ahead"', await page.evaluate(() => document.getElementById('cn-name-input').value === 'Mac mini') && /Sam’s Mac mini/.test(e1) && /MacBook Pro/.test(e1) && !/dated ahead/.test(e1), e1.slice(0, 400));
  await shot('e1-name-this-computer', { keepScroll: true });
  await esc();

  // Back up now: sends this computer's 15, brings MacBook Pro's 2 in.
  await pressAt('#btn-sync-now');
  await until('the run to settle', () => { const b = document.getElementById('btn-sync-now'); return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && !/Backing up/.test(b.textContent); }, null, 90000);
  await until('the page to re-read', () => /Your knowledge is backed up/.test((document.querySelector('.syn-v412 #syn-line') || {}).textContent || ''), null, 30000).catch(() => null);
  await delay(1200);
  const b1 = await page.evaluate(() => ({
    status: document.querySelector('.syn-v412 #syn-line .kl-words').innerText.replace(/\s+/g, ' ').trim(),
    body: document.querySelector('.syn-v412').textContent.replace(/\s+/g, ' '),
    rail: !!document.querySelector('#rail .rail-btn[data-view="sync"] .rail-need'),
    glance: document.querySelector('.syn-v412 [data-syn-glance]').textContent.replace(/\s+/g, ' '),
    otherState: (() => { const m = document.querySelector('.syn-v412 .syn-out .syn-out-state .kit-mk-ready'); return m ? 'ready' : null; })(),
  }));
  step('b1 D2/V-4/H6: the outcome is "Sent N, brought in M, just now."', /Your knowledge is backed up\s*Sent \d+, brought in \d+, just now\./.test(b1.body) && !/Sync complete|pushed/.test(b1.body), (b1.body.match(/Backed up[^.]*\./) || [b1.body.slice(0, 200)])[0]);
  step('b1 H2 (fix round 3): after the send, the GitHub → MacBook Pro link says what was sent since its last backup; its mark is neutral', /up to \d+ waiting/.test(b1.glance) && !/nothing waiting|waiting for MacBook Pro/.test(b1.glance) && b1.otherState === null, JSON.stringify({ g: b1.glance.slice(0, 500), st: b1.otherState }));
  step('b1 H4: no raw path in Simple', !/\/var\/folders|\/Users\//.test(b1.body), (b1.body.match(/\/var\/folders\S*/) || [''])[0]);
  step('b1: "Your knowledge is backed up", 97 original files in their row; the rail ◆ is gone', /^Your knowledge is backed up/.test(b1.status) && /97 original files are only on this computer/.test(b1.body) && !b1.rail, b1.status);
  await shot('b1-backup-safe');
  await shotRail('rail-c-zero');
  const zeroRail = await railBadge();
  // H9 (fix round 2): the garbled names are fixed from Health (the domain's
  // quiet row, OQ-5), never from the backup drawer — real route, F1/F5.
  await go('domains', () => !!document.querySelector('#dmt-tab-health'));
  await pressAt('#dmt-tab-health');
  await until('the garbled-names row', () => !!document.getElementById('yh-open-garbled'), null, 30000).catch(() => null);
  const gbRow = await words('#yh-open-garbled');
  step('H9: Health holds the quiet row "1 original file name is garbled · Repair… · free"', /1 original file name is garbled/.test(gbRow), gbRow);
  if (gbRow) {
    await pressAt('#yh-open-garbled');
    await until('the preview door', () => !!document.getElementById('syn-gb-open'), null, 10000);
    await pressAt('#syn-gb-open');
    await until('the preview', () => !!document.getElementById('syn-gb-fix'), null, 10000);
    await pressAt('#syn-gb-fix');
    await until('the outcome', () => /Fixed \d+ file names?\.|could not|Something changed/.test((document.querySelector('#reader-root') || {}).textContent || ''), null, 15000).catch(() => null);
    const fixed = await words('#reader-root');
    const raws = [readdirSync(path.join(W.ws.domains, DOMAIN, 'raw')), readdirSync(path.join(W.ws.domains, 'night-sky', 'raw'))];
    step('F1/F5 (real route, from Health): Fix renames that domain’s garbled name', /Fixed 1 file name\./.test(fixed) && (raws[0].includes('Block Labs’ notes.md') || raws[1].includes('Star’s chart.md')), fixed.slice(0, 300));
    await esc();
  }
  // v4.12.1 Q0 (F1): ONE fresh change, nothing wrong → a GREY count on the rail, and nothing about it on Home.
  appendFileSync(path.join(W.ws.domains, DOMAIN, 'wiki', 'concepts', readdirSync(path.join(W.ws.domains, DOMAIN, 'wiki', 'concepts')).filter((f) => f.endsWith('.md')).sort()[0]), '\nA fresh line, just now.\n');
  await go('home', homeReady);
  await until('the grey count', () => !!document.querySelector('#rail [data-view="sync"] [data-state="waiting"]'), null, 20000).catch(() => null);
  await delay(800);
  const a = await page.evaluate(() => {
    return {
      // Fix round 1 (audit F2): the 'backup:incoming' filter is REMOVED — no row
      // tagged Backup at all when the backup has no need.
      needs: document.querySelectorAll('.hn-need[data-brain="backup"]').length,
      stale: [...document.querySelectorAll('.hn-need')].filter((n) => /saved newer notes/.test(n.textContent)).length,
      foot: document.querySelector('.hm-page [data-hm-note]')?.textContent?.trim() || '', body: document.querySelector('.hm-page').innerText };
  });
  const ar = await railBadge();
  step('F2: after Back up now brought MacBook Pro’s notes in, no "saved newer notes" row is left on Home', a.stale === 0, JSON.stringify(a));
  // Fix round 2 (re-audit R1): after Back up now, ONE count.
  const after = await page.evaluate(() => {
    const homeBadge = document.querySelector('#rail .rail-btn[data-view="home"] .rail-need');
    // v4.17.1 (A31 rule 1, picture 01b): "N things need you" counts the red + amber rows (the rail's
    // Home badge too); grey rows ("When you have time") are listed, never counted there.
    return { urgent: document.querySelectorAll('.hn-need[data-level="red"], .hn-need[data-level="amber"]').length,
      badge: homeBadge ? Number(homeBadge.textContent.replace(/\D/g, '')) || 0 : 0,
    };
  });
  step('R1: after Back up now the red + amber rows and the rail\'s Home badge agree', after.badge === after.urgent, JSON.stringify(after));
  step('Q0 (a): a fresh change, no need → no row tagged Backup, foot says the waiting count', a.needs === 0 && /\d+ changes? not backed up/.test(a.foot), JSON.stringify(a));
  step('Q0 (a): the rail draws a GREY count, never ◆, never amber', ar.state === 'waiting' && Number(ar.text) > 0, JSON.stringify(ar));
  await shot('h3-home-pending');
  await shotRail('rail-a-pending');
  await go('sync', backupReady);
  const bA = await page.evaluate(() => document.querySelector('.syn-v412 #syn-line .kl-words').innerText.replace(/\s+/g, ' ').trim());
  step('Q0 (a): the Backup page’s headline says the rail’s number', new RegExp('^' + Number(ar.text) + ' changes? (here (is|are) )?not backed up').test(bA), bA);
  step('Q0 (c): after Back up now (0 waiting, no need) the rail drew NOTHING', zeroRail.state === null && zeroRail.text === '', JSON.stringify(zeroRail));
  await page.setViewport(375, 812, 2);
  await go('sync', backupReady);
  step('p3: 375 px — no sideways scroll', await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1));
  await shot('p3-backup-375');
  await page.setViewport(1440, 1000, 1);

  // ═══ v4.13.0 (P3) — the Handoffs tab: k1 Simple, k2 Pro, k3 a pressed dot, k4 Older handoffs ═══
  // Two saves of one more piece of work, 3 and 2 days ago, on this computer:
  // the older is REPLACED (only its headline is kept, N-11). Made by the app's
  // own store (save-as.mjs), AFTER the backup screens, so their counts stand.
  const saveHere = (o) => execFileSync(process.execPath, [path.join(REPO, 'scripts/fixtures/world-v412/save-as.mjs'), JSON.stringify(o)], {
    cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, HOME: W.ws.home, CURATOR_TEST_DOMAINS_DIR: W.ws.domains, CURATOR_TEST_USER_DATA_DIR: W.ws.userData, CURATOR_NO_OPEN: '1' } });
  saveHere({ at: new Date(W.T - 3 * 86400e3).toISOString(), domain: DOMAIN, project: PROJECT, scope: 'gallery', harness: 'Claude Code', model: 'claude-opus-5-5',
    headline: 'Gallery map: first pass at the floor plan', nowState: 'A first pass.', nextSteps: [] });
  // v4.22.0: the handoff BEFORE the latest is kept too, so only a third save makes the first one headline-only.
  saveHere({ at: new Date(W.T - 2 * 86400e3).toISOString(), domain: DOMAIN, project: PROJECT, scope: 'gallery', harness: 'Claude Code', model: 'claude-opus-5-5',
    headline: 'Gallery map: doors marked', nowState: 'The doors are marked.', nextSteps: [] });
  saveHere({ at: new Date(W.T - 1 * 86400e3).toISOString(), domain: DOMAIN, project: PROJECT, scope: 'gallery', harness: 'Claude Code', model: 'claude-opus-5-5',
    headline: 'Gallery map: legend placed', nowState: 'The legend is placed.', nextSteps: [] });
  await setPro(false);
  await go('memory', prjReady);
  const k1 = { text: await words('.prj-page') };
  step('k1: no retired word (note · session · work-stream) on the page', !/\b(notes?|sessions?|work-streams?)\b/i.test(k1.text.replace(/“[^”]*”/g, '')), k1.text.slice(0, 400));
  // T1 (owner): a harness PROVEN connected here never reads "Not connected here"; every row stays in its panel, at seven widths.
  await agentsPanel();
  { const cells = await page.evaluate(() => [...document.querySelectorAll('#reader-root .prj-grid-tr[data-harness]')].map((r) => { const c = r.querySelector('.prj-grid-slot'); return { name: r.querySelector('.prj-grid-name').textContent, said: c.textContent.replace(/\s+/g, ' '), live: c.dataset.live === '1', need: c.dataset.state === 'needs-you', tip: !!c.querySelector('[data-explainer="projects.entry-not-found"]') }; }));
    const proven = cells.filter((r) => r.live || /open now/.test(r.said));
    step('k1 T1: a harness in use now or open now says “Connected · entry not found” with its ⓘ, never “Not connected here”, never ◆ for it',
      proven.length >= 2 && proven.every((r) => !/Not connected here/.test(r.said) && (/Connected · entry not found/.test(r.said) ? r.tip && !r.need : true)) && proven.some((r) => /Connected · entry not found/.test(r.said)), JSON.stringify(cells));
    const geo = [];
    for (const w of [1440, 1280, 1024, 768, 481, 480, 375]) {
      await page.setViewport(w, 1000, 1); await delay(500);
      geo.push(...await page.evaluate((x) => [...document.querySelectorAll('#reader-root .prj-grid-tr[data-harness]')].map((r) => { const b = r.getBoundingClientRect(); const seen = (el) => { const q = el.getBoundingClientRect(); return q.width > 1 && q.height > 1 && !el.closest('[hidden], .visually-hidden'); };
        return { w: x, name: r.dataset.harness, out: [...r.querySelectorAll('*')].filter(seen).filter((el) => { const q = el.getBoundingClientRect(); return q.right > b.right + 1 || q.left < b.left - 1; }).map((el) => String(el.getAttribute('class') || el.tagName).slice(0, 40)) }; }), w));
    }
    await page.setViewport(1440, 1000, 1); await delay(400);
    step('k1 T1 layout: nothing in a harness row leaves it — 1440 to 375 px', geo.length >= 14 && geo.every((g) => !g.out.length), JSON.stringify(geo.filter((g) => g.out.length).slice(0, 6))); }
  // Audit A3 (T1 truth): Codex's drawer and Setup say the same word.
  { await pressAt('#reader-root [data-kit-row-open="harness:codex"]');
    await until('Codex’s drawer', () => /Codex/.test(((document.querySelector('#reader-root .kit-drawer-title') || {}).textContent) || ''), null, 10000).catch(() => null);
    await delay(400);
    const dr = await words('#reader-root');
    step('A3: Codex’s drawer says “Connected · entry not found” and why, never “Not connected to The Curator”',
      /Connected · entry not found/.test(dr) && /its settings file was not found/.test(dr) && !/Not connected to The Curator|don’t name The Curator/.test(dr), dr.slice(0, 500));
    await esc(); await esc();
    await pressAt('#rail-setup');
    await until('Codex in Setup', () => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden && !!document.getElementById('su-tn-harness-codex'); }, null, 15000).catch(() => null);
    const sc = await words('#su-tn-harness-codex');
    step('A3: Setup’s Agents rows list Codex and never say it is not connected while its drawer says Connected', !!sc && !/Not connected/.test(sc), sc || '(no Codex line in Setup)');
    await pressAt('#setup-dock [data-su-close]'); await esc(); }
  // k3: every save, one save: the latest, the one before it, and an older one read from Backup's history.
  // v4.24.1 (owner, point 7): "Older texts come from Backup's history on this computer where it still has them",
  // so no handoff of this world is left with its headline only (e2e-handoff-days holds the headline-only words).
  await everySave();
  const k2 = await words('#reader-root');
  step('k2: All handoffs: the days, the search, how many there are', /in the last 30 days = \d+ in full \+ \d+ headline only/.test(k2) && (await page.evaluate(() => document.querySelectorAll('#reader-root .hd-day').length)) >= 10, k2.slice(0, 300));
  step('k2: Backup’s history has every replaced text here, so none is headline only', /\+ 0 headline only/.test(k2), k2.slice(-400));
  await shot('k2-every-save', { keepScroll: true });
  // v4.24.1: through the search, on whichever day it stands.
  const openSave = async (q) => {
    await pressAt('#hd-q'); await page.evaluate(() => { document.getElementById('hd-q').select(); }); await page.send('Input.insertText', { text: q });
    await until('found: ' + q, (x) => new RegExp(x).test((document.querySelector('#reader-root .hd-list [aria-selected="true"]') || {}).textContent || '') && !!document.querySelector('#reader-root .hd-line'), q, 10000).catch(() => null);
    await delay(500); return words('#reader-root .hd-text');
  };
  const k3 = await openSave('first pass at the floor plan');
  step('k3: a replaced handoff shows its own text, found in Backup’s history, and not “only the headline”', /A first pass\./.test(k3) && !/Only the headline was kept/.test(k3) && !/The doors are marked\./.test(k3), k3.slice(0, 400));
  const k3p = await openSave('doors marked');
  step('k3: the one before the latest has its text', /The doors are marked\./.test(k3p), k3p.slice(0, 400));
  await pressAt('#hd-older');
  await until('Earlier work', () => /Claude · \d+/.test(document.querySelector('#reader-root').textContent), null, 10000).catch(() => null);
  const k4 = await words('#reader-root');
  step('k4: Earlier work groups by agent harness and lists the earlier work, never another computer’s latest handoff', /Earlier work/.test(k4) && /Claude · \d+/.test(k4) && /Sources for the Colossus page gathered/.test(k4) && !/Labels sent to the printer/.test(k4), k4.slice(0, 500));
  await shot('k4-earlier-work', { keepScroll: true });
  await esc(); await esc();

  // ═══ v4.13.0 integration — m1, m2, m6, m7 and s1 on the ONE world, and ONE stale-word scan ═══
  // The acceptance pictures m1–m7 (k1/k2/k3 above are m3/m4/m5). Every screen
  // is the real app on this world: Cursor's bridge open on the Mac mini (the
  // stub process list), Codex in use now, Night Sky's Health choices snoozed
  // here, MacBook Pro's file saying it backs up automatically.
  const SCREEN_TEXT = {};
  // ONE optional need, made the way a person meets one: a page named the same
  // in two folders of Night Sky is a Health choice; the free local scan
  // records it (as e2e-home does). The world's own snooze entry for Night
  // Sky (world.mjs §9, count 3) no longer matches the count (1), so the need
  // is BACK (its fingerprint differs) — then it is snoozed by a real press.
  {
    const ent = path.join(W.ws.domains, 'night-sky', 'wiki', 'entities');
    const first = readdirSync(ent).filter((f) => f.endsWith('.md')).sort()[0];
    writeFileSync(path.join(W.ws.domains, 'night-sky', 'wiki', 'concepts', first), readFileSync(path.join(ent, first)));
    await fetch(origin + '/api/health/night-sky').catch(() => null);
  }
  await setPro(false);
  await go('home', homeReady);
  const beforeFold = await page.evaluate(() => ({
    put: !!document.querySelector('.hm-page .hn-put-item'),
    more: !!document.querySelector('#hn-more'),
  }));
  step('m1 N-8: before anything is pressed, Home has no put-off row and has #hn-more', !beforeFold.put && beforeFold.more, JSON.stringify(beforeFold));
  const nightRow = '.hn-need[data-need="you:night-sky"]:not(.hn-put-item)';
  await pressAt('#hn-more');
  await until('Night Sky row in the fold', (s) => document.getElementById('hn-fold')?.getAttribute('data-open') === 'true' && !!document.querySelector(s), nightRow, 15000).catch(() => null);
  step('m1 N-8: a changed need comes back early — Night Sky’s choice (now 1, snoozed at 3) is in the fold with "Not now · back in 3 days"',
    await page.evaluate((s) => !!document.querySelector(s) && /Not now · back in 3 days/.test(document.querySelector(s + ' [data-put-away]')?.getAttribute('aria-label') || ''), nightRow));
  if (await page.evaluate((s) => !!document.querySelector(s + ' [data-put-away]'), nightRow)) {
    await pressAt(nightRow + ' [data-put-away]');
    await until('Home shows put-off row in fold', () => !!document.querySelector('.hm-page .hn-put-item[data-need="you:night-sky"]'), null, 15000).catch(() => null);
    await delay(600);
  }
  const m1 = await page.evaluate(() => ({
    snoozed: ((document.querySelector('.hm-page .hn-put-item[data-need="you:night-sky"]') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
    body: document.querySelector('.hm-page').textContent.replace(/\s+/g, ' '),
  }));
  SCREEN_TEXT.home = m1.body;
  step('m1 N-8: Night Sky’s snoozed choice moves to Put off with its day and Show again', /Night Sky.*back (Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+ [A-Z][a-z]{2}.*Show again/.test(m1.snoozed), m1.snoozed);
  // v4.26.0: every warning can be put away, so 'no Backup row offers "Not now"' is retired; the press put off this one need only.
  const putKeys = await page.evaluate(async () => (await (await fetch('/api/needs/snooze')).json()).items.map((x) => x.key));
  step('m1 N-8: the press put off this one need and nothing else', JSON.stringify(putKeys) === '["you:night-sky:health-choices"]', JSON.stringify(putKeys));
  await shot('m1-home-presence-snooze');
  // The domain page says the same snooze in grey (domains.js → healthMark).
  await page.evaluate(async () => { const app = await import('/next/app.js'); app.requestDomain('night-sky'); app.navigate('domains'); });
  await until('Night Sky’s page', () => !!document.querySelector('#dmt-tab-health') && /Night Sky/.test((document.querySelector('#view-root h1, #view-root .kit-op-title') || {}).textContent || ''), null, 30000).catch(() => null);
  await delay(1500);
  const dmLine = await page.evaluate(() => (document.querySelector('#view-root') || {}).textContent.replace(/\s+/g, ' '));
  step('m1 N-8: the snoozed domain’s header says "· snoozed until ‹day›" (Your brain › Night Sky, grey)', /Night Sky/.test(dmLine) && /snoozed until (Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+ [A-Z][a-z]{2}/.test(dmLine), (dmLine.match(/.{60}snoozed.{30}/) || [dmLine.slice(0, 300)])[0]);
  // The project page, its agents' panel, and what they know at the start.
  await setPro(false);
  await go('memory', prjReady);
  SCREEN_TEXT.project = await words('.prj-page');
  await agentsPanel();
  SCREEN_TEXT.agents = await words('#reader-root');
  await esc();
  const m6 = await page.evaluate(() => [...document.querySelectorAll('#rd-slot .rd-tile')].map((t) => t.id.replace('rd-row-', '')));
  step('m6: What they know at the start — Brief · Plan · documents · brains · Add', m6[0] === 'brief' && m6.at(-1) === 'add' && m6.length >= 4, JSON.stringify(m6));
  await pressAt('#rd-row-brief');
  await until('the brief reader', () => !!document.querySelector('#reader-root [data-rd-dr="brief-edit"]'), null, 10000);
  // The brief is the person's own document (data): only the drawer's chrome is the app's.
  SCREEN_TEXT.briefDrawer = await page.evaluate(() => { const r = document.querySelector('#reader-root'); const c = r.cloneNode(true); c.querySelectorAll('.kit-drawer-body .md, .kit-drawer-body .mem-reader-doc, .kit-drawer-body article, .rd-doc').forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, ' '); });
  await pressAt('#reader-root [data-rd-dr="brief-edit"]');
  await until('the editor', () => !!document.querySelector('#reader-root textarea'), null, 10000);
  await delay(500);
  step('m7: Edit turns the drawer into the Markdown editor (Write · Preview · Side by side, the size meter)', /Write/.test(await words('#reader-root')) && /Preview/.test(await words('#reader-root')) && /Side by side/.test(await words('#reader-root')), (await words('#reader-root')).slice(0, 300));
  await shot('m7-brief-editor', { keepScroll: true });
  await esc();
  await esc();
  // s1: the automatic-backup switch, the REAL route on a connected computer.
  await go('sync', backupReady);
  await until('the automatic-backup switch', () => !!document.getElementById('syn-auto-switch'), null, 10000);
  const autoBefore = await page.evaluate(async () => (await fetch('/api/sync/auto')).json());
  await pressAt('#syn-auto-switch');
  await until('the switch is on', () => { const s = document.getElementById('syn-auto-switch'); return s && s.getAttribute('aria-checked') === 'true'; }, null, 10000).catch(() => null);
  const autoAfter = await page.evaluate(async () => (await fetch('/api/sync/auto')).json());
  const s1row = await page.evaluate(() => ((document.getElementById('syn-auto-switch') || {}).closest?.('.kit-row') || {}).textContent?.replace(/\s+/g, ' ') || '');
  step('s1: the switch turns automatic backup on through the REAL PUT /api/sync/auto (off by default)', autoBefore.enabled === false && autoAfter.enabled === true && /within 15 min/.test(s1row), JSON.stringify({ autoBefore: autoBefore.enabled, autoAfter: autoAfter.enabled, s1row }));
  await shot('s1-auto-backup-on', { keepScroll: true });
  await pressAt('#syn-auto-switch');
  await until('the switch is off', () => { const s = document.getElementById('syn-auto-switch'); return s && s.getAttribute('aria-checked') === 'false'; }, null, 10000).catch(() => null);
  step('s1: …and off again (this computer only; nothing left running)', (await page.evaluate(async () => (await fetch('/api/sync/auto')).json())).enabled === false);
  await esc();
  // s2 (re-audit F6): a PAUSED automatic backup says WHY on the page, in Simple — the real tick (8 s in this
  // world) meets clash marks in a changed page and pauses with the refusal's own (long) sentence.
  { const cdir = path.join(W.ws.domains, DOMAIN, 'wiki', 'concepts');
    const cfile = path.join(cdir, readdirSync(cdir).filter((f) => f.endsWith('.md')).sort()[0]);
    const before = readFileSync(cfile);
    writeFileSync(cfile, before.toString('utf8') + '\n<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> other\n');
    await setPro(false);
    await page.evaluate(async () => { await fetch('/api/sync/auto', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true }) }); });
    let why = null;
    for (let i = 0; i < 40 && !why; i++) { await delay(1000); why = (await page.evaluate(async () => (await fetch('/api/sync/auto')).json())).pausedWhy; }
    await go('sync', backupReady);
    await until('the paused row', () => /Automatic backup paused —/.test(((document.getElementById('syn-auto-switch') || {}).closest?.('.kit-row') || document.body).textContent || ''), null, 15000).catch(() => null);
    const s2 = await page.evaluate(() => {
      const t = document.getElementById('syn-auto-switch'); const r = t && (t.closest('.kit-row') || t.parentElement);
      if (!r) return null;
      const rb = r.getBoundingClientRect(); const card = (r.closest('[data-syn-list]') || r).getBoundingClientRect();
      const out = [...r.querySelectorAll('*')].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && (b.right > rb.right + 1 || b.left < rb.left - 1); }).length;
      const meta = r.querySelector('.kit-row-meta'); const clipped = meta ? meta.scrollWidth > meta.clientWidth + 1 : false;
      r.scrollIntoView({ block: 'center' });
      return { text: r.textContent.replace(/\s+/g, ' ').trim(), out, clipped, inCard: rb.right <= card.right + 1 && rb.left >= card.left - 1 };
    });
    step('s2 (F6/A5): the paused Automatic backup row says WHY in Simple — the refusal’s own sentence with the file — and the long line stays in its row and card',
      !!why && !!s2 && /Automatic backup paused — /.test(s2.text) && s2.text.includes(path.basename(cfile)) && s2.out === 0 && !s2.clipped && s2.inCard, JSON.stringify({ why, s2 }));
    await shot('s2-auto-paused-why', { keepScroll: true });
    writeFileSync(cfile, before);
    await page.evaluate(async () => { await fetch('/api/sync/auto', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: false }) }); });
  }
  // THE ONE STALE-WORD SCAN (N-9, CONTRACT §2): Home and every Agents' brain
  // screen above, Simple and Pro. A person's own words (a headline in “…”) are
  // data, not the app's. Agents' brain also never says the other retired words.
  const strip = (t) => String(t || '').replace(/“[^”]*”/g, '“…”');
  const NOTE_SESSION = /\b(notes?|sessions?|work-streams?)\b|Next session|Recent sessions|Past sessions/i;
  const OTHER = /\bKnowledge\b|Copy the drafting request|Suggest a reading plan|\bstreams?\b/;
  const staleHits = [];
  for (const [k, t] of Object.entries({ ...SCREEN_TEXT, k1: k1.text, k2: k2.text })) {
    const s = strip(t);
    const m = s.match(NOTE_SESSION) || (k === 'home' ? null : s.match(OTHER));
    if (m) staleHits.push(k + ': …' + s.slice(Math.max(0, m.index - 40), m.index + 30) + '…');
  }
  step('the ONE stale-word scan: no note/session/Next session (Home and Agents’ brain), no Knowledge/stream/old door names (Agents’ brain)', staleHits.length === 0, staleHits.join(' | '));
  await setPro(false);
} catch (err) {
  step('the run finished', false, err && err.stack ? err.stack : String(err));
  console.log(serverLog.slice(-2000));
} finally {
  try { if (conn) conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
  child.kill();
  if (!KEEP) rmSync(base, { recursive: true, force: true });
  else console.log('kept: ' + base);
}
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-world-v412: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
