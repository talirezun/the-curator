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
 * a real press; Home's ⓘ never stands alone and gives focus back on Escape;
 * Pro's steps table has no per-computer or Next session column and its
 * "can't check here" says why in an ⓘ.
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
  const homeReady = () => !!document.querySelector('.hm-page .hm-cards') && !document.querySelector('.hm-card[aria-busy]') && !!document.querySelector('.hm-presence') && !document.querySelector('.hm-needs[aria-busy]');
  const prjReady = () => !!document.querySelector('.prj-page [role="tablist"]');
  const backupReady = () => !!document.querySelector('.syn-v412 [data-syn-glance]') && !!document.querySelector('.syn-v412 #syn-line');
  const tab = async (id) => { await pressAt('#prj-tab-' + id); await until('tab ' + id, (t) => !!document.querySelector('[data-prj-panel="' + t + '"]'), id); await delay(800); };
  const NOT_SIMPLE = /\bdated ahead\b|\bbranch\b|Sync complete|\bpushed\b|\bdemo-mac\b|\bsams-macbook\b|\bearly-computing\b|\bnight-sky\b/;

  // ═══ Home (h1, h2, p1) ════════════════════════════════════════════════════
  await page.navigate(origin);
  await until('Home', homeReady, null, 40000);
  await delay(1500);
  const h = await page.evaluate(() => ({
    status: ((document.querySelector('.hm-page .kit-op-status') || {}).textContent || '').replace(/\s+/g, ' '),
    needs: [...document.querySelectorAll('.hm-need')].map((n) => n.textContent.replace(/\s+/g, ' ').trim()),
    other: ((document.querySelector('.hm-presence .hm-pc-node:not(.is-here)') || {}).textContent || '').replace(/\s+/g, ' '),
    here: ((document.querySelector('.hm-presence .hm-pc-node.is-here') || {}).textContent || '').replace(/\s+/g, ' '),
    body: document.querySelector('.hm-page').textContent.replace(/\s+/g, ' '),
  }));
  // v4.22.0: 16, not 15 — previous.md is kept on EVERY overwrite, so Antigravity's save just now
  // changes one file more (current.md, journal.jsonl and previous.md).
  // v4.12.1 (F1): RETIRED BY NAME 'h1 G2: the header tells the backup state —
  // "last backup 4 days ago · 15 changes waiting", never "backed up"' — the
  // count is the backup chip's beside the sentence (said once).
  const sentenceOnly = await words('.hm-page .kit-op-status-text');
  // Fix round 1 (cold gate 4, m1): RETIRED BY NAME 'h1 G2: the header says "last backup 4 days ago"…' — the
  // chip says the whole fact, "15 changes since your last backup, 4 days ago"; the sentence says nothing of the backup.
  step('h1 G2: the chip says "16 changes since your last backup, 4 days ago"; the sentence never says "last backup" or "backed up" beside it', !/\b(last backup|backed up)\b/.test(sentenceOnly) && /16 changes since your last backup, 4 days ago/.test(h.status), JSON.stringify({ sentenceOnly, status: h.status }));
  step('h1 D5: the Backup need says what it counts — "16 changes not backed up · the oldest is 4 days old"', h.needs.some((n) => /16 changes not backed up · the oldest is 4 days old/.test(n)), JSON.stringify(h.needs));
  // v4.13.0 (N-5, §2 AS_OF_BACKUP): "as of its backup ‹age›".
  step('h1 G6: MacBook Pro "as of its backup 20 min ago"', /MacBook Pro/.test(h.other) && /as of its backup 20 min ago/.test(h.other), h.other);
  // v4.19.0 (F3, picture 01): RETIRED BY NAME 'MacBook Pro’s node says "1 newer handoff waiting on GitHub"': the Needs-you row says it.
  step('h1 F3: MacBook Pro’s node does not repeat what waits on GitHub', !/newer handoff/.test(h.other), h.other);
  step('h1 H8/E1: the newer handoffs are folded into ONE Backup row with Back up now — no "saved newer handoffs" row of its own', !h.needs.some((n) => /saved newer (notes|handoffs)/.test(n)) && h.needs.some((n) => /Back up now also brings in MacBook Pro’s newer handoffs/.test(n) && /Back up now$/.test(n)), JSON.stringify(h.needs));
  // v4.13.0 (N-6) retires E3's "CA chat chip": the Claude app is ONE row (its Code tab; its chat a
  // sub-line, never its own chip). In this world its only use is chat, so it is named once, set up later.
  step('h1 N-6 (was E3): the Claude app is named ONCE on Home — never a chat chip of its own', (h.here.match(/Claude app/g) || []).length === 1, h.here);
  // v4.21.0 (scale) re-pointed: at most four rows; this fifth, chat-only one folds into "+1 more". Its row's
  // words, "its chat only", are held by test-home.js §gate 8, where it is one of the four.
  step('h1 gate 8: the Claude app whose chat was used lately is folded into "+1 more", never under Set up later', /\+1 more, used earlier · Claude app/.test(h.here) && !/Set up later here:[^]*Claude app/.test(h.here), h.here);
  step('h1 E2: no "log covers less than 14 days" footnote', !/covers less than 14 days/.test(h.body));
  step('h1: Codex is in use now on the Mac mini', /Mac mini/.test(h.here) && /Codex[^·]*·?[^]*in use now/.test(h.here), h.here);
  step('h1 G1/G4/G5: no "dated ahead", no git words, no slug on Home (Simple)', !NOT_SIMPLE.test(h.body), (h.body.match(NOT_SIMPLE) || [])[0]);
  // v4.12.1 Q1 (N-2 / F2): the checkout the knowledge folder sits in is THIS Mac.
  const titles = await page.evaluate(() => [...document.querySelectorAll('.hm-presence .hm-pc-title')].map((t) => t.textContent.trim()));
  step('h1 Q1: ONE "Mac mini" on Home — the source checkout is never "Mac mini · 2"', titles.filter((t) => /^Mac mini/.test(t)).length === 1 && !titles.some((t) => / · \d$/.test(t)) && titles.includes('MacBook Pro'), JSON.stringify(titles));
  // v4.12.1 Q0 (F1): ONE count — the rail and Home's chip.
  const one = await page.evaluate(() => {
    const chip = document.querySelector('.hm-page [data-hm-backup-count]');
    const btn = chip && chip.querySelector('[data-hm-act="back-up-now"]');
    return { chip: chip ? Number(chip.getAttribute('data-hm-backup-count')) : null, chipState: chip ? chip.getAttribute('data-state') : null,
      chipWords: chip ? chip.textContent.replace(/\s+/g, ' ').trim() : '', secondary: !!btn && !/primary/.test(btn.className),
      // SIMPLIFY #5 (v4.17.0): ONE Back up now per screen — the Needs-you row's when it has one, else the chip's.
      backUpNow: [...document.querySelectorAll('.hm-page [data-hm-act="back-up-now"], .hm-page [data-fix-kind="back-up-now"]')].concat([...document.querySelectorAll('.hm-page button')].filter((b) => b.textContent.trim() === 'Back up now')).filter((b, i, a) => a.indexOf(b) === i).filter((b) => !/primary/.test(b.className)).length,
      backUpNowAll: [...document.querySelectorAll('.hm-page button')].filter((b) => b.textContent.trim() === 'Back up now').length,
      line: ((document.querySelector('.hm-pc-link') || {}).textContent || '').replace(/\s+/g, ' ') };
  });
  const rb = await railBadge();
  step('h1 Q0: Home’s chip says "◆ 16 changes since your last backup, 4 days ago" (a need: stale changes), and Home has ONE Back up now, secondary (v4.17.0 SIMPLIFY #5: the Needs-you row\'s when it has one)', one.chip === 16 && one.chipState === 'needs-you' && /16 changes since your last backup, 4 days ago/.test(one.chipWords) && one.backUpNowAll === 1 && one.backUpNow === 1, JSON.stringify(one));
  step('h1 Q0: the rail draws ◆ for the need, and its tooltip says the same 16', rb.state === 'needs-you' && /16 changes not backed up yet/.test(rb.tip), JSON.stringify(rb));
  // v4.19.0 (pictures 01, 09): RETIRED BY NAME '"Your backup" says the same 15': the chip says the count, once; the node says how the connection stands.
  step('h1: "Your backup" says how the connection stands, and repeats no count', /handoffs travel only when you back up/.test(one.line) && !/\d+ changes/.test(one.line), one.line);
  // Q4: the ⓘ of the other computer travels with its "as of" words.
  const tipGeo = await page.evaluate(() => {
    const w = document.querySelector('.hm-presence .hm-pc-node:not(.is-here) .hm-pc-asof-wrap');
    if (!w) return null;
    const a = w.querySelector('.hm-pc-asof').getBoundingClientRect(); const i = w.querySelector('[data-tx-info]').getBoundingClientRect();
    return { dy: Math.abs((a.top + a.bottom) / 2 - (i.top + i.bottom) / 2), left: i.left >= a.right - 1 };
  });
  step('h1 Q4: the other computer’s ⓘ sits on its "as of" line, never alone', !!tipGeo && tipGeo.dy < 12 && tipGeo.left, JSON.stringify(tipGeo));
  await shot('h1-home-simple');
  await shotRail('rail-b-need');
  await pressAt('.hm-presence .hm-pc-node:not(.is-here) [data-tx-info]');
  await until('the ⓘ open', () => !!document.querySelector('.hm-presence .hm-pc-node:not(.is-here) [data-tx-info][aria-expanded="true"]'), null, 5000);
  await key('Escape', 'Escape', 27);
  await delay(200);
  const back = await page.evaluate(() => { const a = document.activeElement; return { onTip: !!a && a.matches('.hm-presence .hm-pc-node:not(.is-here) [data-tx-info]'), open: !!document.querySelector('.hm-presence [data-tx-info][aria-expanded="true"]') }; });
  step('h1 Q4: Escape closes the ⓘ and gives focus back to it (never body)', back.onTip && !back.open, JSON.stringify(back));
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  await setPro(true);
  await go('home', homeReady);
  step('h2 G11: Pro\'s strip says its time (24 h ago · 12 h ago · now)', /24 h ago\s*12 h ago\s*now/.test(await words('.hm-activity')), await words('.hm-activity'));
  await shot('h2-home-presence-pro');
  await setPro(false);
  await page.setViewport(375, 812, 2);
  await go('home', homeReady);
  // Fix round 1 (cold gate 5): at 375 px the backup chip sits under the sentence, never over it.
  const chipGeo = await page.evaluate(() => { const c = document.querySelector('.hm-backup-chip'); const t = document.querySelector('.hm-page .kit-op-status-text'); if (!c || !t) return null; const a = c.getBoundingClientRect(); const b = t.getBoundingClientRect(); return { chipTop: Math.round(a.top), textBottom: Math.round(b.bottom), right: Math.round(a.right), vw: innerWidth }; });
  step('p1 gate 5: at 375 px the backup chip is below the headline sentence (no overlap) and inside the screen', !!chipGeo && chipGeo.chipTop >= chipGeo.textBottom - 1 && chipGeo.right <= chipGeo.vw + 1, JSON.stringify(chipGeo));
  const order = await page.evaluate(() => { const n = document.querySelector('.hm-needs'); const p = document.querySelector('.hm-presence'); return n && p ? n.getBoundingClientRect().top < p.getBoundingClientRect().top : null; });
  step('p1 G12: at 375 px Needs you comes above Who is working where', order === true, String(order));
  step('p1: no sideways scroll', await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1));
  await shot('p1-home-375');
  await page.setViewport(1440, 1000, 1);

  // ═══ Agents' brain (a1, n1, n3, a2, n2, p2) ══════════════════════════════
  await go('memory', prjReady);
  await tab('agents');
  await until('the grid', () => !!document.querySelector('.prj-grid [data-harness]'), null, 25000);
  const a1 = await page.evaluate(() => ({
    cols: [...document.querySelectorAll('.prj-grid-col-name')].map((x) => x.textContent.trim()),
    later: [...document.querySelectorAll('.prj-grid-tr.is-later')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()),
    rows: [...document.querySelectorAll('.prj-grid-tr')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()),
    body: document.querySelector('[data-prj-panel="agents"]').textContent.replace(/\s+/g, ' '),
  }));
  step('a1 G3/G8: the columns are friendly names — "Mac mini", "MacBook Pro"', a1.cols[0] === 'Mac mini' && a1.cols.includes('MacBook Pro') && !a1.cols.some((c) => /-|^[a-f0-9]{6}$/i.test(c)), JSON.stringify(a1.cols));
  step('a1 G7: Antigravity saved here just now — in use, never "Set up later"', !a1.later.some((r) => /Antigravity/.test(r)) && a1.rows.some((r) => /Antigravity/.test(r)), JSON.stringify(a1.later));
  step('a1 G6: MacBook Pro\'s last backup is the same as Home and Backup (20 min ago), never "isn\'t known here yet"', /MacBook Pro\s*as of its backup 2[01] min ago/.test(a1.body) && !/isn’t known here yet/i.test(a1.body), a1.body.slice(0, 400));
  step('a1: no git words or slugs in Simple', !NOT_SIMPLE.test(a1.body), (a1.body.match(NOT_SIMPLE) || [])[0]);
  step('a1 H1: Claude Code’s MacBook Pro cell says its newer save waits on GitHub', a1.rows.some((r) => /^CC\s*Claude Code/.test(r) && /1 newer handoff waiting on GitHub · Back up now brings it in/.test(r)), JSON.stringify(a1.rows));
  await shot('a1-harnesses-simple');
  await tab('now');
  await until('the handoff', () => !!document.querySelector('.kit-ho-note'), null, 20000);
  await delay(800);
  // v4.13.0 (P3): RETIRED BY NAME 'n1: one visible definition under Recent
  // sessions', 'n3: a session older than 7 days is under Past sessions' and
  // 'n3: the drawer lists …' (N-10: the sessions rows are gone; Older
  // handoffs and the timeline are k1–k4 below). n1's G8/G9 kept, in v4.13.0 words.
  const n1 = await page.evaluate(() => ({
    by: ((document.querySelector('.kit-ho-by') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
    line: ((document.querySelector('.kit-ho-line1') || {}).textContent || '').trim(),
    picks: ((document.querySelector('.kit-ho-picks-h') || {}).textContent || '').trim(),
    body: document.querySelector('[data-prj-panel="now"]').textContent.replace(/\s+/g, ' '),
  }));
  step('n1 G8: "Who can continue on this computer"; the handoff is "Antigravity · Mac mini · just now"', /^Who can continue on this computer$/i.test(n1.picks) && /Antigravity · Mac mini · (just now|1 min ago|2 min ago)/.test(n1.by), JSON.stringify({ p: n1.picks, b: n1.by }));
  step('n1 G9: the card points at nothing below and says the next step', !/below/.test(n1.line) && /Next: Print the machine labels\./.test(n1.line), n1.line);
  step('n1: no git words or slugs in Simple', !NOT_SIMPLE.test(n1.body), (n1.body.match(NOT_SIMPLE) || [])[0]);
  // v4.12.1 Q4 (owner F6): the "Picks it up" row's › is a real press.
  const pick = await page.evaluate(() => {
    const li = document.querySelector('.kit-ho-pick.is-open'); if (!li) return null;
    li.scrollIntoView({ block: 'center' });
    const c = li.querySelector(':scope > .kit-ho-chev').getBoundingClientRect();
    const x = c.left + c.width / 2; const y = c.top + c.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, hitsButton: !!hit && !!hit.closest('.kit-ho-pick-open') && li.contains(hit), name: li.querySelector('.kit-ho-pick-open').textContent.trim() };
  });
  step('n1 Q4: the › of "' + (pick && pick.name) + '" is covered by the row’s button (one press)', !!pick && pick.hitsButton, JSON.stringify(pick));
  if (pick) {
    await pressPoint(pick.x, pick.y);
    const opened = await until('the harness drawer', () => !!document.querySelector('#reader-root .reader-panel'), null, 8000).then(() => true).catch(() => false);
    step('n1 Q4: pressing the › opens that harness’s drawer', opened && new RegExp(pick.name).test(await words('#reader-root')), (await words('#reader-root')).slice(0, 200));
    await esc();
  }
  await setPro(true);
  await go('memory', prjReady);
  await tab('agents');
  await until('the steps table', () => !!document.querySelector('[data-prj-panel="agents"] [data-part="steps-table"]'), null, 20000);
  // v4.17.0 (owner A16/A17): Pro draws the steps TABLE instead of the grid; its column heads carry the computers.
  const a2cols = await page.evaluate(() => [...document.querySelectorAll('[data-prj-panel="agents"] [data-part="steps-table"] th, [data-prj-panel="agents"] [data-part="steps-table"] [role="columnheader"]')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
  step('a2 G3: Pro\'s column heads (the steps table, v4.17.0) are friendly names too', a2cols.some((c) => c.startsWith('MacBook Pro')) && !a2cols.some((c) => /^demo|-[a-f0-9]{6}\b/i.test(c)), JSON.stringify(a2cols));
  const a2heads = await page.evaluate(() => [...document.querySelectorAll('[data-prj-panel="agents"] [data-part="steps-table"] th')].map((x) => x.textContent.trim()));
  // v4.12.1 (N-7): RETIRED BY NAME 'a2 H5: the steps table never heads a column
  // with a raw host name' in its "a MacBook Pro column exists" form — the
  // table has no per-computer column now; the grid's heads (a2 G3) are named.
  step('a2 H5: the steps table never heads a column with a raw host name', !a2heads.some((x) => /sams-|macbook-pro|-[a-f0-9]{6}/i.test(x)), JSON.stringify(a2heads));
  // v4.12.1 Q5 (N-7, owner 2026-12-05): RETIRED BY NAME 'a2 H10: Claude Code’s
  // "can’t check here" says why it still resumes' (the why was prose in the
  // cell) — the cell is now a marker + ⓘ, the sentence inside the ⓘ.
  step('a2 Q5: no "its last save there" column and no "Next session" column (the grid above says both)', !a2heads.some((x) => /its last save there|^Next session$/.test(x)), JSON.stringify(a2heads));
  // v4.21.0 (owner H4, design B) re-pointed: skills and instruction files are said once, under
  // "Instructions and skills", so the table has no column for them and the cell that cannot be
  // judged from here is the connection's "entry not found": a marker + ⓘ, no prose line (audit F8).
  step('a2 H4: the table has the connection column and no skills or instruction-file column', a2heads.some((x) => /^Connected/.test(x)) && !a2heads.some((x) => /^Knows /.test(x)), JSON.stringify(a2heads));
  const a2cant = await page.evaluate(() => [...document.querySelectorAll('[data-prj-panel="agents"] .kit-st-cell')].filter((c) => /\(Unknown\)|can’t check here/.test(c.textContent))
    .map((c) => ({ col: c.getAttribute('data-label'), tip: !!c.querySelector('[data-tx-info]'), prose: [...c.querySelectorAll('.kit-st-line')].some((l) => l.textContent.trim().split(/\s+/).length > 3 || /\.$/.test(l.textContent.trim())), why: ((c.querySelector('.tx-vh-panel') || {}).textContent || '').trim() })));
  step('a2 Q5/F8: every cell that cannot be judged from here is a marker + ⓘ, no prose line, the ⓘ holds the sentence', a2cant.length >= 2 && a2cant.every((c) => c.tip && !c.prose && c.why.length > 10), JSON.stringify(a2cant));
  // Fix round 1 (audit F1): the ⓘ's panel is READABLE — pressed with real
  // pointer events at its coordinates, the panel is inside the viewport and
  // not clipped by the table box: elementFromPoint at its centre and just
  // above its bottom edge lands in the panel. (The hidden text above is not
  // proof — it was green while 7 px of 124 showed.)
  const tipSel = '[data-prj-panel="agents"] .kit-st-cell[data-label="Connected"] [data-tx-info]';
  const tipBtns = await page.evaluate((sel) => document.querySelectorAll(sel).length, tipSel);
  if (tipBtns) {
    const lastSel = '[data-prj-panel="agents"] .kit-st-row:last-of-type .kit-st-cell[data-label="Connected"] [data-tx-info]';
    const pick = (await page.evaluate((s) => !!document.querySelector(s), lastSel)) ? lastSel : tipSel;
    await pressAt(pick);
    await until('the tip open', (s) => { const b = document.querySelector(s); return !!b && b.getAttribute('aria-expanded') === 'true'; }, pick, 5000);
    await delay(400);
    const geo = await page.evaluate((s) => {
      const b = document.querySelector(s); const panel = document.getElementById(b.getAttribute('data-tx-info'));
      const r = panel.getBoundingClientRect();
      const inside = (x, y) => { const h = document.elementFromPoint(x, y); return !!h && (h === panel || panel.contains(h)); };
      const cx = r.left + r.width / 2;
      return { top: r.top, bottom: r.bottom, h: r.height, vh: innerHeight, centre: inside(cx, r.top + r.height / 2), nearBottom: inside(cx, r.bottom - 4), nearTop: inside(cx, r.top + 4),
        text: panel.textContent.replace(/\s+/g, ' ').trim().slice(0, 200) };
    }, pick);
    step('a2 F1: the pressed ⓘ’s panel is visible whole — elementFromPoint at its top, centre and bottom lands in it', geo.h > 40 && geo.bottom <= geo.vh && geo.top >= 0 && geo.centre && geo.nearBottom && geo.nearTop, JSON.stringify(geo));
    // v4.21.0 re-pointed: this ⓘ has no second "why" line (the lead-and-why cells left the table).
    step('a2 F5: the ⓘ holds whole sentences, never two run together', /\.$/.test(geo.text) && !/[.◆]\.?[A-Z]/.test(geo.text), geo.text);
    await shot('tip-open', { keepScroll: true });
    await key('Escape', 'Escape', 27);
    await delay(200);
    // Fix round 2 (re-audit R7): at ~900 px, where the table scrolls sideways,
    // an open ⓘ is readable AND the table stays inside its box (it kept its scroll).
    await page.setViewport(900, 1000, 1);
    await delay(800);
    await pressAt(pick);
    await until('the tip open at 900', (s) => { const b = document.querySelector(s); return !!b && b.getAttribute('aria-expanded') === 'true'; }, pick, 5000).catch(() => null);
    await delay(400);
    const g9 = await page.evaluate((s) => {
      const b = document.querySelector(s); const panel = document.getElementById(b.getAttribute('data-tx-info'));
      const w = b.closest('.kit-st-wrap'); const r = panel.getBoundingClientRect();
      const inside = (x, y) => { const h = document.elementFromPoint(x, y); return !!h && (h === panel || panel.contains(h)); };
      const cs = getComputedStyle(w);
      return { readable: inside(r.left + r.width / 2, r.top + r.height / 2) && inside(r.left + r.width / 2, r.bottom - 4) && r.right <= innerWidth && r.left >= 0,
        boxScrolls: cs.overflowX === 'auto', tableInBox: w.querySelector('table').getBoundingClientRect().right <= w.getBoundingClientRect().right + 1 || w.scrollWidth > w.clientWidth };
    }, pick);
    step('a2 R7: at 900 px the open ⓘ is readable and the table keeps its box and its sideways scroll', g9.readable && g9.boxScrolls && g9.tableInBox, JSON.stringify(g9));
    await key('Escape', 'Escape', 27);
    await page.setViewport(1440, 1000, 1);
    await delay(400);
  } else step('a2 F1: an ⓘ to press', false, 'no ⓘ in the Connected column');
  const a2meta = await page.evaluate(() => document.querySelector('[data-prj-panel="agents"]').textContent);
  step('a2 Q3: no raw host part where a computer is named (never "sams-mac-mini", "sams-macbook-pro")', !/sams-mac-mini|sams-macbook-pro|demo-mac\b/.test(a2meta), (a2meta.match(/.{30}(sams-mac|demo-mac).{20}/) || [''])[0]);
  await shot('a2-harnesses-pro');
  await tab('now');
  await until('the timeline', () => !!document.querySelector('[data-prj-panel="now"] [data-save-key]'), null, 20000);
  // v4.13.0: RETIRED BY NAME 'n2 G13: no harness id under a session title in
  // Pro' (the sessions table is gone, N-10 — re-pinned on Older handoffs in
  // k4) and 'n2 H7: "note", never "handoff"' (N-9 reverses H7/E4: k1's
  // stale-word step pins the reverse).
  const n2t = await page.evaluate(() => document.querySelector('.prj-page').textContent.replace(/\s+/g, ' '));
  step('n2 H11: no byte count on the handoff card, no "0 work-streams" in the sidebar', !/\d+ bytes\b/.test(n2t) && !/\b0 work-streams?\b/.test(n2t) && !/work-stream/.test(await page.evaluate(() => (document.querySelector('#sidebar, .sidebar, [data-sidebar]') || document.body).textContent)), (n2t.match(/\d+ bytes|0 work-streams?/) || [''])[0]);
  step('n2 H1: MacBook Pro\'s lane says "1 newer handoff waiting"', /1 newer handoff waiting/.test(await page.evaluate(() => (document.querySelector('[data-prj-panel="now"]') || document.body).innerHTML)));
  await setPro(false);
  await page.setViewport(375, 812, 2);
  await go('memory', prjReady);
  await tab('now');
  const chev = await page.evaluate(() => {
    const bad = [];
    for (const r of document.querySelectorAll('[data-prj-panel="now"] .kit-row')) {
      const c = r.querySelector(':scope > .kit-row-chev'); if (!c) continue;
      const rr = r.getBoundingClientRect(); const cr = c.getBoundingClientRect();
      if (rr.right - cr.right > 40) bad.push(Math.round(rr.right - cr.right));
    }
    return bad;
  });
  step('p2 G12: every row\'s chevron sits at the right edge at 375 px', chev.length === 0, JSON.stringify(chev));
  const p2o = await page.evaluate(() => { const st = document.querySelector('.prj-page .kit-op-status'); const ac = document.querySelector('.prj-page .kit-op-acts'); return st && ac ? ac.getBoundingClientRect().top >= st.getBoundingClientRect().bottom - 1 : null; });
  step('p2 H11: at 375 px "Connect an agent harness" sits below the state sentence', p2o === true, String(p2o));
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
  step('b2 H1: MacBook Pro’s node says its newer save waits on GitHub', /1 newer handoff waiting on GitHub · Back up now brings it in/.test(b2.glance), b2.glance.slice(0, 500));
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
  step('b5 G4: GitHub token works; "can’t undo a backup"; no branch, no git client prose in Simple', /GitHub token works/.test(b5) && /can’t undo a backup/.test(b5) && !/\bbranch\b|git client/i.test(b5), b5.slice(0, 400));
  step('b5 H4: no path and no "not recorded yet" in Simple; Show in Finder opens the folder', !/\/var\/folders|\/Users\/|not recorded yet/.test(b5) && /your knowledge folder/.test(b5) && /Show in Finder/.test(b5), b5.slice(0, 400));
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
  // v4.12.1 Q0 (F1): ONE fresh change, nothing wrong → a GREY count on the
  // rail, Home's grey chip and its "Your backup" line — the same number.
  appendFileSync(path.join(W.ws.domains, DOMAIN, 'wiki', 'concepts', readdirSync(path.join(W.ws.domains, DOMAIN, 'wiki', 'concepts')).filter((f) => f.endsWith('.md')).sort()[0]), '\nA fresh line, just now.\n');
  await go('home', homeReady);
  await until('the grey chip', () => !!document.querySelector('.hm-page [data-hm-backup-count][data-state="waiting"]'), null, 20000).catch(() => null);
  await delay(800);
  const a = await page.evaluate(() => {
    const chip = document.querySelector('.hm-page [data-hm-backup-count]');
    return { chip: chip ? Number(chip.getAttribute('data-hm-backup-count')) : null, state: chip ? chip.getAttribute('data-state') : null,
      // Fix round 1 (audit F2): the 'backup:incoming' filter is REMOVED — no row
      // tagged Backup at all when the backup has no need.
      needs: document.querySelectorAll('.hm-need[data-brain="backup"]').length,
      stale: [...document.querySelectorAll('.hm-need')].filter((n) => /saved newer notes/.test(n.textContent)).length, line: ((document.querySelector('.hm-pc-link') || {}).textContent || '').replace(/\s+/g, ' ') };
  });
  const ar = await railBadge();
  step('F2: after Back up now brought MacBook Pro’s notes in, no "saved newer notes" row is left on Home', a.stale === 0, JSON.stringify(a));
  // Fix round 2 (re-audit R1, R2): after Back up now, ONE count on Home and
  // no stale "newer handoff waiting" on the other computer's node.
  const after = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.hm-need')];
    const card = [...document.querySelectorAll('.hm-card[data-brain="agents"] .hm-row')].find((r) => /exhibit-site/.test(r.textContent));
    const homeBadge = document.querySelector('#rail .rail-btn[data-view="home"] .rail-need');
    // v4.17.1 (A31 rule 1, picture 01b): "N things need you" counts the red + amber rows (the rail's
    // Home badge too); grey rows ("When you have time") are listed, never counted there.
    return { rows: rows.length, urgent: document.querySelectorAll('.hm-lvl-red .hm-need, .hm-lvl-amber .hm-need').length,
      badge: homeBadge ? Number(homeBadge.textContent.replace(/\D/g, '')) || 0 : 0,
      header: ((document.querySelector('.hm-page .kit-op-status-text') || {}).textContent || '').trim(),
      card: card ? card.textContent.replace(/\s+/g, ' ').trim() : '', aStep: /needs? a step/.test((document.querySelector('.hm-page') || {}).textContent || ''),
      waiting: /newer handoff waiting/.test(((document.querySelector('.hm-presence') || {}).textContent || '')) };
  });
  const hn = (after.header.match(/^(\d+) things? needs? you/) || [])[1];
  step('R1: after Back up now the header\'s count, the red + amber rows and the rail\'s Home badge agree (no "needs a step" left)', Number(hn || 0) === after.urgent && after.badge === after.urgent && !after.aStep, JSON.stringify(after));
  step('R2: after Back up now no "newer handoff waiting on GitHub" is left on the other computer’s node', !after.waiting, JSON.stringify(after));
  step('Q0 (a): a fresh change, no need → Home’s chip is the GREY waiting chip, and no row tagged Backup in Needs you', a.state === 'waiting' && a.chip > 0 && a.needs === 0, JSON.stringify(a));
  step('Q0 (a): the rail draws a GREY count — the same number as the chip — never ◆, never amber', ar.state === 'waiting' && Number(ar.text) === a.chip && !/needs-you/.test(ar.state || ''), JSON.stringify({ ar, chip: a.chip }));
  step('Q0 (a): "Your backup" repeats no count (v4.19.0)', !/\d+ changes?/.test(a.line), a.line);
  await shot('h3-home-pending');
  await shotRail('rail-a-pending');
  await go('sync', backupReady);
  const bA = await page.evaluate(() => document.querySelector('.syn-v412 #syn-line .kl-words').innerText.replace(/\s+/g, ' ').trim());
  step('Q0 (a): the Backup page’s headline says the same number', new RegExp('^' + a.chip + ' changes? (here (is|are) )?not backed up').test(bA), bA);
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
  await tab('now');
  await until('the timeline', () => document.querySelectorAll('[data-prj-panel="now"] [data-save-key]').length >= 3, null, 25000);
  const k1 = await page.evaluate(() => {
    const p = document.querySelector('[data-prj-panel="now"]');
    const hits = [...p.querySelectorAll('.kit-relay-hit')];
    const nodes = p.querySelectorAll('circle.kit-relay-save').length;
    return { text: p.textContent.replace(/\s+/g, ' '), tab: (document.querySelector('#prj-tab-now') || {}).textContent || '', hits: hits.length, nodes,
      buttons: hits.every((b) => b.tagName === 'BUTTON' && b.tabIndex === 0 && !!b.getAttribute('aria-label')),
      order: ['.kit-ho-note', '[data-viz="relay"]', '[data-kit-row-open="history"]'].map((s) => { const e = p.querySelector(s); return e ? e.getBoundingClientRect().top : -1; }) };
  });
  step('k1: the tab is "Handoffs"; "Latest handoff", "Who can continue on this computer", "Handoffs · last 7 days", "Every save"', /Handoffs/.test(k1.tab)
    && /Latest handoff/.test(k1.text) && /Who can continue on this computer/.test(k1.text) && /Handoffs · last 7 days/.test(k1.text) && /Every save/.test(k1.text), k1.text.slice(0, 300));
  step('k1: the card, then the timeline, then the rows (the timeline is the picture in Simple too)', k1.order.every((y) => y >= 0) && k1.order[0] < k1.order[1] && k1.order[1] < k1.order[2], JSON.stringify(k1.order));
  step('k1: one press target per dot — a real, focusable <button> with a name', k1.hits > 0 && k1.hits === k1.nodes && k1.buttons, JSON.stringify({ hits: k1.hits, nodes: k1.nodes, buttons: k1.buttons }));
  step('k1: no retired word (note · session · Recent/Past sessions · work-stream) on the Handoffs tab', !/\b(notes?|sessions?|work-streams?)\b/i.test(k1.text.replace(/“[^”]*”/g, '')), (k1.text.match(/.{40}\b(notes?|sessions?|work-streams?)\b.{20}/i) || [''])[0]);
  step('k1: no git words or slugs in Simple', !NOT_SIMPLE.test(k1.text), (k1.text.match(NOT_SIMPLE) || [])[0]);
  { const picks = await page.evaluate(() => (() => {
    // Re-audit N1: each "Who can continue" row's name is ONE line (never a letter per line) and its action is whole.
    const rows = [...document.querySelectorAll('[data-prj-panel="now"] .kit-ho-pick')].map((r) => {
      const n = r.querySelector('.kit-ho-pick-open, .kit-ho-pick-name'); const a = r.querySelector('.kit-ho-pick-act button, .kit-ho-pick-act a');
      if (!n) return null;
      const lh = parseFloat(getComputedStyle(n).lineHeight) || 20; const nb = n.getBoundingClientRect(); const rb = r.getBoundingClientRect();
      const ab = a ? a.getBoundingClientRect() : null;
      // v4.21.0: the name gives way to the state's words and wraps BETWEEN words ("Claude Code (terminal)").
      const walk = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let broken = false; let words = 0;
      for (let t = walk.nextNode(); t; t = walk.nextNode()) for (const m of t.data.matchAll(/\S+/g)) {
        const g = document.createRange(); g.setStart(t, m.index); g.setEnd(t, m.index + m[0].length); words++;
        if (new Set([...g.getClientRects()].map((x) => Math.round(x.top))).size > 1) broken = true;
      }
      return { name: n.textContent.trim(), lines: Math.round(nb.height / lh), words, broken, actWhole: !ab || (ab.right <= rb.right + 1 && a.scrollWidth <= a.clientWidth + 1) };
    }).filter(Boolean);
    return rows;
  })());
    step('k1 N1: every “Who can continue” name wraps only between words at 1440, two lines at most (never a letter per line) and its action is whole', picks.length >= 2 && picks.every((r) => !r.broken && r.lines <= Math.min(2, r.words) && r.actWhole), JSON.stringify(picks)); }
  { const t1 = await page.evaluate(() => [...document.querySelectorAll('[data-prj-panel="now"] .kit-ho-pick')].map((r) => ({
      name: (r.querySelector('.kit-ho-pick-open, .kit-ho-pick-name') || {}).textContent || '', state: (r.querySelector('.kit-ho-pick-state') || {}).textContent || '',
      live: !!r.querySelector('[data-live="1"]'), open: /open now/.test((r.querySelector('.kit-ho-pick-sub') || {}).textContent || ''),
      tip: !!r.querySelector('.kit-ho-pick-tip [data-explainer="projects.entry-not-found"]'), need: r.getAttribute('data-state') === 'needs-you' })));
    // Owner T1: a harness PROVEN connected here ("in use now" or "open now") never reads "Not connected here".
    const proven = t1.filter((r) => r.live || r.open);
    step('k1 T1: a harness in use now or open now says “Connected · entry not found” with its ⓘ, never “Not connected here”, never ◆ for it',
      proven.length >= 2 && proven.every((r) => !/Not connected here/.test(r.state) && (/Connected · entry not found/.test(r.state) ? r.tip && !r.need : true))
        && proven.some((r) => /Connected · entry not found/.test(r.state)), JSON.stringify(t1)); }
  await shot('k1-handoffs-simple');
  // Review (T1 layout): EVERY "Who can continue" row stays inside its card,
  // nothing in it leaves the row, and its › is visible — at seven widths, in
  // Simple and Pro (r3 k1: the T1 rows ran past the card and lost their ›).
  { const geo = [];
    for (const pro of [false, true]) {
      await setPro(pro);
      await go('memory', prjReady);
      await tab('now');
      await until('the picks', () => document.querySelectorAll('[data-prj-panel="now"] .kit-ho-pick').length >= 2, null, 20000).catch(() => null);
      for (const w of [1440, 1280, 1024, 768, 481, 480, 375]) {
        await page.setViewport(w, 1000, 1);
        await delay(600);
        geo.push(...await page.evaluate((w, pro) => [...document.querySelectorAll('[data-prj-panel="now"] .kit-ho-pick')].map((r) => {
          const rb = r.getBoundingClientRect(); const card = (r.closest('.kit-ho') || r).getBoundingClientRect();
          const seen = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden]'); };
          const out = [...r.querySelectorAll('*')].filter(seen).filter((el) => { const b = el.getBoundingClientRect(); return b.right > rb.right + 1 || b.left < rb.left - 1 || b.bottom > rb.bottom + 1 || b.top < rb.top - 1; })
            .map((el) => (el.getAttribute('class') || el.tagName).toString().slice(0, 40));
          const ch = r.querySelector(':scope > .kit-ho-chev'); const cb = ch ? ch.getBoundingClientRect() : null;
          return { w, pro, name: ((r.querySelector('.kit-ho-pick-open, .kit-ho-pick-name') || {}).textContent || '').trim(), out,
            inCard: rb.right <= card.right + 1 && rb.left >= card.left - 1,
            chev: !ch || (cb.width > 0 && cb.left >= rb.left && cb.right <= rb.right + 1 && getComputedStyle(ch).display !== 'none'), hasChev: !!ch };
        }), w, pro));
      }
    }
    await page.setViewport(1440, 1000, 1);
    await setPro(false);
    await go('memory', prjReady);
    await tab('now');
    await until('the timeline', () => document.querySelectorAll('[data-prj-panel="now"] [data-save-key]').length >= 3, null, 25000).catch(() => null);
    const bad = geo.filter((g) => g.out.length || !g.inCard || !g.chev || !g.hasChev);
    step('k1 T1 layout: every “Who can continue” row (Connected · entry not found and ⓘ included) stays in its card with its › visible and nothing outside it — 1440/1280/1024/768/481/480/375, Simple and Pro',
      geo.length >= 4 * 14 && !bad.length, JSON.stringify(bad.slice(0, 6))); }
  // Audit A3 (T1 truth): Codex's drawer and the Connect drawer's pick list say the same word — never
  // "Not connected to The Curator", never "Connect" for a connection proven here.
  { await pressAt('#prj-pick-codex');
    await until('Codex’s drawer', () => /Codex/.test(((document.querySelector('#reader-root .kit-drawer-title') || {}).textContent) || ''), null, 10000).catch(() => null);
    await delay(400);
    const dr = await words('#reader-root');
    step('A3: Codex’s drawer says “Connected · entry not found” and why, never “Not connected to The Curator”, never “Connect”',
      /Connected · entry not found/.test(dr) && /its settings file was not found/.test(dr) && !/Not connected to The Curator|don’t name The Curator/.test(dr) && !(await page.evaluate(() => [...document.querySelectorAll('#reader-root button')].some((b) => b.textContent.trim() === 'Connect'))) && !(await page.evaluate(() => !!document.querySelector('#reader-root [data-prj-act="connect-tool"], #reader-root [data-prj-connect="plan"]'))), dr.slice(0, 500));
    await esc();
    // v4.17.0 (T2, owner A8): the project page's Connect drawer is gone — connecting is
    // Setup's. The same truth there: Setup › Connect your AI agent, opened from the
    // rail with real presses, never calls Codex "Not connected" while its drawer says Connected.
    await pressAt('#rail-setup');
    // v4.22.0 (Setup layers, owner-approved picture): wide, the agents are rows of the tree, one word each.
    await until('Codex in Setup', () => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden && !!document.getElementById('su-tn-harness-codex'); }, null, 15000).catch(() => null);
    const sc = await page.evaluate(() => { const b = document.getElementById('su-tn-harness-codex'); return b ? b.textContent.replace(/\s+/g, ' ').trim() : ''; });
    step('A3 (v4.22.0 re-pointed): Setup\'s Agents rows list Codex and never say it is not connected while its drawer says Connected',
      !!sc && !/Not connected/.test(sc), sc || '(no Codex line in Setup)');
    await pressAt('#setup-dock [data-su-close]');
    await esc(); }
  // k3: the OLDER gallery save's dot, pressed with real pointer events at its centre.
  const dot = await page.evaluate(() => {
    const hits = [...document.querySelectorAll('[data-prj-panel="now"] .kit-relay-hit')];
    const b = hits.find((h) => /first pass at the floor plan|Claude Code on Mac mini, 3 days ago/.test(h.getAttribute('aria-label') || '')) || null;
    if (!b) return { labels: hits.map((h) => h.getAttribute('aria-label')) };
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, key: b.getAttribute('data-save-key'), own: hit === b };
  });
  step('k3: the older save\'s dot is under the pointer (elementFromPoint at its centre is that button)', !!dot && dot.own === true, JSON.stringify(dot));
  if (dot && dot.own) {
    await pressPoint(dot.x, dot.y);
    await until('the save drawer', () => /a save/.test(((document.querySelector('#reader-root .reader-panel') || {}).textContent) || ''), null, 10000).catch(() => null);
    await until('its headline', () => /first pass at the floor plan/.test(((document.querySelector('#reader-root .reader-panel') || {}).textContent) || ''), null, 10000).catch(() => null);
    const k3 = await words('#reader-root');
    step('k3: the pressed dot opens THAT save — "Older handoff · only its headline is kept", its headline, who, where, the full date; no text', /Older handoff · only its headline is kept/.test(k3)
      && /Gallery map: first pass at the floor plan/.test(k3) && /Claude · Mac mini · this computer/.test(k3) && /saved\s*(Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+ [A-Z][a-z]{2}, \d\d:\d\d/.test(k3) && !/A first pass\./.test(k3), k3.slice(0, 400));
    step('k3: the pressed dot stays ringed while its drawer is open', await page.evaluate((k) => (document.querySelector('[data-save-key="' + k + '"]') || {}).getAttribute?.('aria-pressed') === 'true', dot.key));
    await shot('k3-handoff-drawer', { keepScroll: true });
    await esc();
    step('k3: Escape hands focus back to the dot', await page.evaluate((k) => (document.activeElement && document.activeElement.getAttribute('data-save-key')) === k, dot.key));
  }
  // k3a (v4.22.0): the one before the latest is kept in full, and is never called the latest.
  const beforeDot = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-prj-panel="now"] .kit-relay-hit')].find((x) => /doors marked|Claude on Mac mini, 2 days ago/.test(x.getAttribute('aria-label') || '')); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (beforeDot) {
    await pressPoint(beforeDot.x, beforeDot.y);
    await until('the handoff before', () => /The doors are marked/.test(((document.querySelector('#reader-root .reader-panel') || {}).textContent) || ''), null, 10000).catch(() => null);
    const k3a = await words('#reader-root');
    step('k3: the save before the latest says "The handoff before the latest · kept in full", shows its text and is never "Latest handoff"', /The handoff before the latest · kept in full/.test(k3a) && /The doors are marked/.test(k3a) && !/Latest handoff · kept/.test(k3a), k3a.slice(0, 300));
    await esc();
  } else step('k3: the dot before the latest to press', false, await page.evaluate(() => [...document.querySelectorAll('[data-prj-panel="now"] .kit-relay-hit')].map((x) => x.getAttribute('aria-label')).join(' | ')));
  // k3b: the latest dot (Antigravity, just now) is kept in full: its text.
  const latestDot = await page.evaluate(() => { const b = document.querySelector('[data-prj-panel="now"] .kit-relay-hit.is-latest'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (latestDot) {
    await pressPoint(latestDot.x, latestDot.y);
    await until('the latest handoff', () => /Print the machine labels/.test(((document.querySelector('#reader-root .reader-panel') || {}).textContent) || ''), null, 10000).catch(() => null);
    const k3b = await words('#reader-root');
    step('k3: the latest dot\'s drawer says "Latest handoff · kept in full" and shows its text', /Latest handoff · kept in full/.test(k3b) && /Print the machine labels/.test(k3b), k3b.slice(0, 300));
    await esc();
  } else step('k3: a ringed latest dot to press', false);
  // k4: Older handoffs, grouped by agent harness.
  await pressAt('[data-kit-row-open="older"]');
  await until('Earlier work', () => /Earlier work/.test(((document.querySelector('#reader-root .reader-panel') || {}).textContent) || ''), null, 10000).catch(() => null);
  await delay(500);
  const k4 = await words('#reader-root');
  // Fix round 1 (gate 1): "older" means a replaced save only (k3); this list is Earlier work, and
  // a stream that is its harness's latest on ANY computer (MacBook Pro's "Labels sent to the printer") is never in it.
  step('k4: Earlier work groups by agent harness and lists the earlier work ("Sources for the Colossus page gathered"), never another computer’s latest handoff', /Earlier work/.test(k4) && !/Older handoffs/.test(k4) && /Claude · \d+/.test(k4) && /Sources for the Colossus page gathered/.test(k4) && !/Labels sent to the printer/.test(k4) && !/saved under the name/.test(k4), k4.slice(0, 400));
  await shot('k4-older-handoffs', { keepScroll: true });
  await esc();
  // k2: Pro — lanes per agent harness × computer, 7 days · 30 days · All, saves per day.
  await setPro(true);
  await go('memory', prjReady);
  await tab('now');
  await until('the timeline', () => !!document.querySelector('[data-prj-panel="now"] [data-save-key]'), null, 25000);
  const k2 = await page.evaluate(() => {
    const p = document.querySelector('[data-prj-panel="now"]');
    return { text: p.textContent.replace(/\s+/g, ' '), chips: [...p.querySelectorAll('[data-kit-filter^="range-"]')].map((c) => c.textContent.trim()),
      lanes: [...p.querySelectorAll('.kit-relay .kit-viz-t-name')].length };
  });
  { const picks = await page.evaluate(() => (() => {
    // Re-audit N1: each "Who can continue" row's name is ONE line (never a letter per line) and its action is whole.
    const rows = [...document.querySelectorAll('[data-prj-panel="now"] .kit-ho-pick')].map((r) => {
      const n = r.querySelector('.kit-ho-pick-open, .kit-ho-pick-name'); const a = r.querySelector('.kit-ho-pick-act button, .kit-ho-pick-act a');
      if (!n) return null;
      const lh = parseFloat(getComputedStyle(n).lineHeight) || 20; const nb = n.getBoundingClientRect(); const rb = r.getBoundingClientRect();
      const ab = a ? a.getBoundingClientRect() : null;
      // v4.21.0: the name gives way to the state's words and wraps BETWEEN words ("Claude Code (terminal)").
      const walk = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let broken = false; let words = 0;
      for (let t = walk.nextNode(); t; t = walk.nextNode()) for (const m of t.data.matchAll(/\S+/g)) {
        const g = document.createRange(); g.setStart(t, m.index); g.setEnd(t, m.index + m[0].length); words++;
        if (new Set([...g.getClientRects()].map((x) => Math.round(x.top))).size > 1) broken = true;
      }
      return { name: n.textContent.trim(), lines: Math.round(nb.height / lh), words, broken, actWhole: !ab || (ab.right <= rb.right + 1 && a.scrollWidth <= a.clientWidth + 1) };
    }).filter(Boolean);
    return rows;
  })());
    step('k2 N1: in Pro too every “Who can continue” name wraps only between words and its action is whole', picks.length >= 2 && picks.every((r) => !r.broken && r.lines <= Math.min(2, r.words) && r.actWhole), JSON.stringify(picks)); }
  step('k2: Pro adds 7 days · 30 days · All, saves per day and one lane per agent harness × computer — same format', k2.chips.join('|') === '7 days|30 days|All' && /Saves per day/i.test(k2.text) && k2.lanes >= 3, JSON.stringify({ chips: k2.chips, lanes: k2.lanes }));
  await shot('k2-handoffs-pro');
  await pressAt('[data-kit-filter="range-30"]');
  await until('30 days', () => /Handoffs · last 30 days/.test((document.querySelector('[data-prj-panel="now"]') || {}).textContent || ''), null, 15000).catch(() => null);
  step('k2: pressing "30 days" redraws the timeline for 30 days', /Handoffs · last 30 days/.test(await words('[data-prj-panel="now"]')));
  await pressAt('[data-kit-row-open="older"]');
  await until('Earlier work', () => /Earlier work/.test(((document.querySelector('#reader-root .reader-panel') || {}).textContent) || ''), null, 10000).catch(() => null);
  await delay(500);
  const k4p = await words('#reader-root');
  step('k4 (Pro): a handoff saved under another name says that name; never a bare harness id', !/\b(antigravity|claude-code|codex)\b/.test(k4p.replace(/“[^”]*”/g, '')), k4p.slice(0, 300));
  await esc();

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
  const nightRow = '.hm-need[data-need="you:night-sky"]';
  step('m1 N-8: a changed need comes back early — Night Sky’s choice (now 1, snoozed at 3) is in Needs you with "Not now · back in 3 days"',
    await page.evaluate((s) => !!document.querySelector(s) && /Not now · back in 3 days/.test(document.querySelector(s).textContent), nightRow));
  if (await page.evaluate((s) => !!document.querySelector(s + ' [data-hm-act="snooze"]'), nightRow)) {
    await pressAt(nightRow + ' [data-hm-act="snooze"]');
    await until('the row left the count', (s) => !document.querySelector(s) && !!document.querySelector('.hm-snoozed'), nightRow, 15000).catch(() => null);
    await delay(600);
  }
  const m1 = await page.evaluate(() => ({
    presence: ((document.querySelector('.hm-presence') || {}).textContent || '').replace(/\s+/g, ' '),
    snoozed: ((document.querySelector('.hm-snoozed') || {}).textContent || '').replace(/\s+/g, ' '),
    backupRowsWithNotNow: [...document.querySelectorAll('.hm-need[data-brain="backup"]')].filter((r) => r.querySelector('[data-hm-act="snooze"]')).length,
    notNow: document.querySelectorAll('.hm-need [data-hm-act="snooze"]').length,
    body: document.querySelector('.hm-page').textContent.replace(/\s+/g, ' '),
  }));
  SCREEN_TEXT.home = m1.body;
  step('m1 N-4: Cursor is "open now" on the Mac mini (its bridge runs) and Codex "in use now"', /Cursor[^]*open now/.test(m1.presence) && /in use now/.test(m1.presence), m1.presence.slice(0, 400));
  step('m1 N-5: MacBook Pro says "as of its backup" and that it backs up automatically', /as of its backup/.test(m1.presence) && /automatic/i.test(m1.presence), m1.presence.slice(0, 500));
  step('m1 N-8: Night Sky’s snoozed choices leave the count but are said: "1 snoozed · back ‹day›"', /1 snoozed · back (Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+ [A-Z][a-z]{2}/.test(m1.snoozed) && !/Night Sky · \d+ choices?\s*Review/.test(m1.body.replace(m1.snoozed, '')), m1.snoozed);
  step('m1 N-8: no Backup row offers "Not now"', m1.backupRowsWithNotNow === 0);
  await shot('m1-home-presence-snooze');
  // The domain page says the same snooze in grey (domains.js → healthMark).
  await page.evaluate(async () => { const app = await import('/next/app.js'); app.requestDomain('night-sky'); app.navigate('domains'); });
  await until('Night Sky’s page', () => !!document.querySelector('#dmt-tab-health') && /Night Sky/.test((document.querySelector('#view-root h1, #view-root .kit-op-title') || {}).textContent || ''), null, 30000).catch(() => null);
  await delay(1500);
  const dmLine = await page.evaluate(() => (document.querySelector('#view-root') || {}).textContent.replace(/\s+/g, ' '));
  step('m1 N-8: the snoozed domain’s header says "· snoozed until ‹day›" (Your brain › Night Sky, grey)', /Night Sky/.test(dmLine) && /snoozed until (Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+ [A-Z][a-z]{2}/.test(dmLine), (dmLine.match(/.{60}snoozed.{30}/) || [dmLine.slice(0, 300)])[0]);
  // m2: the harness grid, Pro — the Claude app row, no prose in a cell.
  await setPro(true);
  await go('memory', prjReady);
  await tab('agents');
  await delay(1200);
  SCREEN_TEXT.agentsPro = await words('.prj-page');
  await shot('m2-harnesses-pro');
  // m6: What they read through the REAL tab (the seam), Simple; m7: the brief editor.
  await setPro(false);
  await go('memory', prjReady);
  SCREEN_TEXT.handoffsSimple = await words('.prj-page');
  await tab('agents');
  SCREEN_TEXT.agentsSimple = await words('.prj-page');
  await tab('kit');
  await until('What they read, mounted', () => !!document.querySelector('[data-prj-panel="kit"] #rd-slot > #rd-host .rd-row'), null, 25000);
  await until('the picture', () => !!document.querySelector('#rd-host [data-rd-total]'), null, 25000);
  await delay(600);
  const m6 = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#rd-host .rd-row .kit-row-title')].map((t) => t.textContent.trim()), text: document.getElementById('rd-host').textContent.replace(/\s+/g, ' ') }));
  SCREEN_TEXT.whatTheyRead = await words('.prj-page'); // the whole column: header, tab and the quiet line under it
  step('m6: What they read is the mounted tab — three rows: Brief · Foundations · Your brain and Team’s brain', JSON.stringify(m6.rows) === JSON.stringify(['Brief', 'Foundations', 'Your brain and Team’s brain']), JSON.stringify(m6.rows));
  await shot('m6-what-they-read');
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
  await pressAt('#syn-open-connection');
  await until('the automatic-backup switch', () => !!document.getElementById('syn-auto-switch'), null, 10000);
  const autoBefore = await page.evaluate(async () => (await fetch('/api/sync/auto')).json());
  await pressAt('#syn-auto-switch');
  await until('the switch is on', () => { const s = document.getElementById('syn-auto-switch'); return s && s.getAttribute('aria-checked') === 'true'; }, null, 10000).catch(() => null);
  const autoAfter = await page.evaluate(async () => (await fetch('/api/sync/auto')).json());
  const s1row = await page.evaluate(() => ((document.getElementById('syn-auto-switch') || {}).closest?.('.kit-drawer-row') || {}).textContent?.replace(/\s+/g, ' ') || '');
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
    await until('the paused row', () => /Automatic backup paused —/.test(((document.getElementById('syn-open-auto') || {}).closest?.('.kit-row') || document.body).textContent || ''), null, 15000).catch(() => null);
    const s2 = await page.evaluate(() => {
      const t = document.getElementById('syn-open-auto'); const r = t && (t.closest('.kit-row') || t.parentElement);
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
