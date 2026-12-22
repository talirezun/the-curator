#!/usr/bin/env node
/**
 * e2e-setup-left.mjs — v4.17.1, package UI (owner approval A31; findings
 * C1–C6, D1, D3, D10). LIVE_LOCAL: a real browser, REAL pointer presses
 * (elementFromPoint hit-test + CDP mouse events, never el.click()), on the
 * isolated demo world (scripts/fixtures/world-v412: fake HOME, own user-data
 * and knowledge folder, CURATOR_NO_OPEN). Nothing is written to a harness:
 * every press stops before the press that writes, and that button is asserted.
 *
 *   §1 COUNTS AGREE: Setup's head "N left" = the rail's Setup figure = Home's
 *      rows that open Setup; the rail's Home badge = Home's red + amber rows.
 *   §2 ≤ 3 PRESSES, every row kind on Home: Fix in Setup (1) lands on THAT
 *      item's card at level 2 with Back (one landing); its verb (2) opens the
 *      card's step; the press that does it (3) is on screen and enabled.
 *      The commit row (B6): Fix in Setup (1) → Copy the request (2).
 *   §3 NO FLICKER: a quiet refresh removes no element from the panel
 *      (MutationObserver), and only "Checking…" appears at the end of the
 *      head's sentence; the × does not move.
 *   §4 COPY FEEDBACK (D10): every copy control met on these screens is
 *      pressed: its own label reads "Copied ✓" (or "Couldn’t copy"), the
 *      button keeps its width and focus, a live region says it.
 *   §5 THE SIMPLE CARD (UI2, pictures 07a → 03a → 03b → 06a) over the owner's
 *      MacBook state, its READS and the card's writes answered in the browser
 *      (CDP Fetch; fixtures/setup-left/stubs.mjs — nothing is written here):
 *      a verb opens what changes IN the card (no steps rail, no two
 *      directions), ONE verb, "Let my agent do it" one quiet copy link; the
 *      press that writes leaves an outcome line with Undo and the next card;
 *      the first instructions card is one project, the next covers the rest.
 *   §6 AGENTS' BRAIN › Agent harnesses (07a/07b): Simple one line per agent
 *      (Setup's words), a line opens its card in Setup; Pro the table; the
 *      project sidebar says Setup's word per project; no "need a step".
 *   §6b (v4.19.0) SETUP FOLLOWS THE PROJECT (F16) and the sidebar's status word
 *      leads to its fix (F18): focus, the race, a typed path kept, Simple and Pro.
 *   §7 WINDOWS (08, 09): "Copy what happened" is the ONE press; Antigravity's
 *      card: numbered steps and "Copy the entry" (the entry is on the clipboard).
 *   --shots <dir> writes the approved pictures' states from this build.
 *
 *   node scripts/e2e-setup-left.mjs [--shots <dir>] [--keep]
 */
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { buildWorld, SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';
import { macWorld, winWorld } from './fixtures/setup-left/stubs.mjs';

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
if (!findBrowser()) { console.log('⊘ e2e-setup-left: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const cleanEnv = () => {
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL', 'CODEX_HOME', 'XDG_CONFIG_HOME']) delete env[k];
  return env;
};

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-left-'));
const W = buildWorld(base);
// v4.21.0 (F1): the commit row (B6) is read from FACTS, never from a note in the browser: Setup's run log says a
// press wrote exhibit-site's CLAUDE.md, the file still holds those bytes, and git says it is tracked and not committed.
{
  const ud = W.env.CURATOR_TEST_USER_DATA_DIR;
  const repo = path.join(base, 'code', 'exhibit-site');
  mkdirSync(repo, { recursive: true });
  const g = (args) => execFileSync('git', args, { cwd: repo, env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'The Curator', GIT_AUTHOR_EMAIL: 'thecurator@local', GIT_COMMITTER_NAME: 'The Curator', GIT_COMMITTER_EMAIL: 'thecurator@local' } });
  g(['init', '-q']); writeFileSync(path.join(repo, 'CLAUDE.md'), '# exhibit-site\n'); g(['add', '-A']); g(['commit', '-q', '-m', 'one']);
  const written = '# exhibit-site\n\nThe Curator section, as a Setup press wrote it.\n';
  writeFileSync(path.join(repo, 'CLAUDE.md'), written);
  const cfgFile = path.join(ud, '.curator-config.json');
  const cfg = existsSync(cfgFile) ? JSON.parse(readFileSync(cfgFile, 'utf8')) : {};
  cfg.projectRepos = { ...(cfg.projectRepos || {}), 'early-computing/exhibit-site': repo };
  writeFileSync(cfgFile, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
  mkdirSync(path.join(ud, '.setup-install'), { recursive: true });
  writeFileSync(path.join(ud, '.setup-install', 'runs.jsonl'), JSON.stringify({ runId: '20261220T090000Z-a1b2c3', kind: 'apply', state: 'done', at: new Date(Date.now() - 3600000).toISOString(),
    items: [{ part: 'instructions', outcome: 'written', file: path.join(repo, 'CLAUDE.md'), shaAfter: createHash('sha256').update(written).digest('hex') }] }) + '\n', { mode: 0o600 });
}
let browser = null; let conn = null; let srv = null;
const COMMIT = { count: 2, projects: [{ domain: 'early-computing', project: 'exhibit-site', folder: 'exhibit-site', files: ['CLAUDE.md'] }, { domain: 'early-computing', project: 'lecture-series', folder: 'lecture-series', files: ['AGENTS.md'] }],
  prompt: 'In each project folder below, commit ONLY the file(s) named.\n- exhibit-site: CLAUDE.md\n- lecture-series: AGENTS.md\n' };
try {
  const port = await freePort();
  const child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env: { ...cleanEnv(), ...W.env, PORT: String(port), CURATOR_NO_OPEN: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  srv = { child, log: () => log };
  const O = `http://localhost:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(O + '/api/version')).ok) break; } catch { /* */ } await delay(200); }

  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 900, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  try { await page.send('Browser.grantPermissions', { origin: O, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }); } catch { /* the face says "Couldn’t copy" then — still feedback */ }

  const until = async (label, fn, arg, ms = 20000) => {
    const t0 = Date.now();
    for (;;) {
      let v = null; try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + label);
      await delay(120);
    }
  };
  let presses = 0;
  const pressAt = async (sel) => {
    const h = await page.evaluate((x) => {
      const el = document.querySelector(x); if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { x: cx, y: cy, ok: !!hit && (hit === el || el.contains(hit)), hit: hit ? hit.tagName + '.' + hit.className : null };
    }, sel);
    if (!h || !h.ok) throw new Error('press refused (covered or missing): ' + sel + (h ? ' hit ' + h.hit : ''));
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    presses++;
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast]').forEach((t) => { t.hidden = true; }));
    await delay(250);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const closeSetup = async () => { if (await page.evaluate(() => !document.getElementById('setup-dock').hidden)) await pressAt('#setup-dock [data-su-close]'); await delay(200); };
  const goHome = async () => { await pressAt('#rail .rail-btn[data-view="home"]'); await until('Home', () => !!document.querySelector('.hm-page')); await delay(600); };

  await page.navigate(O + '/api/version');
  await page.evaluate((c) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'home'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); localStorage.setItem('curator-setup-commit-v1', JSON.stringify(c)); }, COMMIT);
  // v4.21.0: exhibit-site now has a folder (its commit row is read from facts), so the server checks it first; wait for that
  // check, as Home itself does, before the counts are compared.
  for (let i = 0; i < 100; i++) {
    const st = await page.evaluate(async () => { try { const j = await (await fetch('/api/setup/connect/overview')).json(); const it = (j.sections || []).flatMap((x) => x.items || []).find((x) => /exhibit-site$/.test(x.id || '')); return it ? it.state : 'none'; } catch { return 'error'; } });
    if (st !== 'checking') break;
    await delay(600);
  }
  await page.navigate(O + '/');
  await until('Home with its levels', () => !!document.querySelector('.hm-page') && !!document.querySelector('.hm-lvl'), null, 40000);
  await delay(1500);

  // ── §1 counts agree ─────────────────────────────────────────────────────
  console.log('\n§1 counts agree');
  const homeRows = await page.evaluate(() => [...document.querySelectorAll('.hm-need[data-opens-setup="1"]')].map((r) => ({ key: r.getAttribute('data-need'), title: r.querySelector('.hm-need-title').textContent, level: r.getAttribute('data-level') })));
  const railN = await page.evaluate(() => { const s = document.querySelector('#rail-setup [data-setup-left]'); return s ? Number(s.getAttribute('data-setup-left')) : 0; });
  const badge = await page.evaluate(() => { const b = document.querySelector('#rail .rail-btn[data-view="home"] .rail-need'); return b ? Number(b.textContent.replace(/\D+/g, '')) : 0; });
  const redAmber = await page.evaluate(() => document.querySelectorAll('.hm-need[data-level="red"], .hm-need[data-level="amber"]').length);
  await pressAt('#rail-setup');
  await until('Setup', () => /left|nothing left/.test((document.getElementById('su-title') || {}).textContent || ''));
  const head = await page.evaluate(() => document.getElementById('su-title').textContent);
  const headN = /nothing left/.test(head) ? 0 : Number((head.match(/(\d+) left/) || [])[1]);
  step('Setup\'s head (' + head + ') = the rail\'s Setup figure (' + railN + ') = Home\'s rows that open Setup (' + homeRows.length + ')', headN === railN && railN === homeRows.length && headN > 0, JSON.stringify(homeRows));
  step('the rail\'s Home badge (' + badge + ') = Home\'s red + amber rows (' + redAmber + ')', badge === redAmber);
  const ovItem = await page.evaluate(async () => { try { const j = await (await fetch('/api/setup/connect/overview')).json(); const it = j.sections.flatMap((x) => x.items || []).find((i) => /exhibit-site$/.test(i.id || '')); return it ? { commit: it.commit || null, folderSet: it.folderSet, needs: it.needs, state: it.state } : null; } catch (e) { return String(e); } });
  step('the commit row (B6) is ONE row under Needs you, as Setup counts it', homeRows.filter((r) => /changes to commit/.test(r.title)).length === 1 && homeRows.find((r) => /changes to commit/.test(r.title)).level === 'amber', JSON.stringify({ rows: homeRows.map((r) => r.title), exhibitSite: ovItem }));
  const l1 = await page.evaluate(() => ({ primaries: document.querySelectorAll('#setup-dock .btn-primary').length, closes: document.querySelectorAll('#setup-dock [data-su-close]').length, linesWithButtons: [...document.querySelectorAll('#setup-dock .su-li')].filter((l) => l.querySelector('button')).length, level: document.querySelector('#setup-dock .su-panel').getAttribute('data-su-level') }));
  step('level 1: at most one primary (the next card is the only doer), one ×, every line is one press that only opens', l1.primaries <= 1 && l1.closes === 1 && l1.linesWithButtons === 0 && l1.level === '1', JSON.stringify(l1));
  await shot('02-setup-next-dark-1440');

  // ── §3 no flicker ──────────────────────────────────────────────────────
  console.log('\n§3 no flicker');
  await until('a quiet head (no read in flight)', () => { const c = document.querySelector('#setup-dock .su-checking'); return !!c && c.classList.contains('is-off'); }, null, 20000).catch(() => null);
  const xBefore = await page.evaluate(() => document.querySelector('#setup-dock [data-su-close]').getBoundingClientRect().x);
  await page.evaluate(() => {
    window.__removed = 0; window.__sawChecking = false;
    const dock = document.getElementById('setup-dock');
    window.__mo = new MutationObserver((ms) => { for (const m of ms) for (const n of m.removedNodes) if (n.nodeType === 1) window.__removed++; });
    window.__mo.observe(dock, { childList: true, subtree: true });
    window.__mo2 = new MutationObserver(() => { const c = dock.querySelector('.su-checking'); if (c && !c.classList.contains('is-off')) window.__sawChecking = true; });
    window.__mo2.observe(dock, { attributes: true, subtree: true, attributeFilter: ['class'] });
  });
  await page.evaluate(async () => { const m = await import('/next/views/setup/wire.js'); await m.refreshSetup({ plan: true }); });
  await delay(400);
  const fl = await page.evaluate(() => { window.__mo.disconnect(); window.__mo2.disconnect(); return { removed: window.__removed, checking: window.__sawChecking, x: document.querySelector('#setup-dock [data-su-close]').getBoundingClientRect().x }; });
  step('a quiet refresh removes NO element from the panel (MutationObserver: ' + fl.removed + ' removed)', fl.removed === 0, JSON.stringify(fl));
  step('…"Checking…" appeared at the end of the head\'s sentence while it read', fl.checking === true);
  step('…and the × did not move', Math.abs(fl.x - xBefore) < 0.5, JSON.stringify([xBefore, fl.x]));

  // ── §2 ≤ 3 presses from Home, every row kind ──────────────────────────
  console.log('\n§2 ≤ 3 presses from Home to done, every row kind');
  await closeSetup();
  const kinds = new Map();
  for (const r of homeRows) { const k = /^left:commit$/.test(r.key) ? 'commit' : /^left:harness:/.test(r.key) ? 'agent' : /^left:project:/.test(r.key) ? 'project' : 'section'; if (!kinds.has(k)) kinds.set(k, r); }
  const copySeen = [];
  for (const [kind, r] of kinds) {
    await goHome();
    presses = 0;
    const sel = '.hm-need[data-need="' + r.key + '"] [data-setup-door]';
    await pressAt(sel);
    await until('level 2 of ' + r.title, () => (document.querySelector('#setup-dock .su-panel') || {}).getAttribute && document.querySelector('#setup-dock .su-panel').getAttribute('data-su-level') === '2').catch(() => null);
    const land = await page.evaluate(() => ({ back: !!document.getElementById('su-level-back'), crumb: (document.querySelector('.su-crumb-t') || {}).textContent || '', go: !!document.getElementById('su-card-2-go'), copy: !!document.getElementById('su-commit-copy') }));
    step(kind + ' · "' + r.title + '": Fix in Setup lands on ITS card at level 2 with a real Back (one landing)', land.back && (kind === 'commit' || kind === 'section' || land.crumb === r.title || (kind === 'project' && land.crumb === r.title.replace(/^Project /, ''))), JSON.stringify(land));
    if (kind === 'commit') {
      const w0 = await page.evaluate(() => document.getElementById('su-commit-copy').getBoundingClientRect().width);
      await pressAt('#su-commit-copy');
      await delay(150);
      const c = await page.evaluate(() => ({ face: document.querySelector('#su-commit-copy .kit-copy').getAttribute('data-copy-face'), text: document.querySelector('#su-commit-copy .kit-copy-b').textContent, focus: document.activeElement && document.activeElement.id, w: document.getElementById('su-commit-copy').getBoundingClientRect().width, live: (document.getElementById('kit-copy-live') || {}).textContent }));
      await delay(100);
      const live = await page.evaluate(() => (document.getElementById('kit-copy-live') || {}).textContent || '');
      step('commit · ' + presses + ' presses to done: "Copy the request for my agent" answers on itself (' + c.text + '), same width, focus kept, said aloud', presses <= 2 && (c.face === 'ok' || c.face === 'failed') && Math.abs(c.w - w0) < 0.5 && c.focus === 'su-commit-copy' && /Copied|Couldn/.test(live), JSON.stringify({ c, live, presses }));
      copySeen.push('Copy the request for my agent');
      await shot('06c-commit-copied-dark-1440');
      continue;
    }
    if (kind === 'section') { step('section · ' + r.title + ': its page opens at level 2 in 1 press', presses === 1); continue; }
    await pressAt('#su-card-2-go');
    await until('the card\'s step', () => !!document.querySelector('#setup-dock .su-card-flow'), null, 20000).catch(() => null);
    await until('the card\'s plan', () => !document.querySelector('#setup-dock .su-card-flow [aria-busy="true"]'), null, 20000).catch(() => null);
    await delay(400);
    // The simple card (UI2): the ONE verb (primary) where The Curator can write here, else "Let my agent do it".
    const doer = await page.evaluate(() => { const b = document.querySelector('#setup-dock .su-card-flow #su-card-do, #setup-dock .su-card-flow .btn-primary') || document.querySelector('#setup-dock .su-card-flow #su-card-agent'); return b ? { label: b.textContent.trim(), disabled: b.disabled } : null; });
    step(kind + ' · ' + r.title + ': ' + presses + ' presses so far; the press that does it ("' + (doer && doer.label) + '") is on the card, enabled → ' + (presses + 1) + ' presses to done', presses === 2 && doer && !doer.disabled, JSON.stringify(doer));
    const simple = await page.evaluate(() => { const f = document.querySelector('#setup-dock .su-card-flow'); return { rail: !!f.querySelector('.su-rail'), dirs: !!f.querySelector('.su-dirs'), primaries: f.querySelectorAll('.btn-primary').length, what: f.querySelectorAll('.su-card-what li').length }; });
    step(kind + ' · the card stays a card: what changes in it (' + simple.what + ' lines), no steps rail, no two directions, at most ONE verb', !simple.rail && !simple.dirs && simple.primaries <= 1 && simple.what >= 1, JSON.stringify(simple));
    if (kind === 'agent') await shot('04b-setup-item-card-dark-1440');
    // §4: every copy control on this card answers on itself.
    const copies = await page.evaluate(() => [...new Set([...document.querySelectorAll('#setup-dock button')].map((b) => b.textContent.trim()).filter((t) => /^Copy\b|^Let my agent do it/.test(t)).map((t) => t.replace(/Copied ✓$/, '')))]);
    const byLabel = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('#setup-dock button')].find((x) => x.textContent.trim() === l || x.textContent.trim().startsWith(l)); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, hit: (() => { const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === b || b.contains(h)); })() }; }, label);
    for (const label of copies) {
      const p0 = await byLabel(label);
      if (!p0 || !p0.hit) { step('D10 · "' + label + '" is pressable', false, JSON.stringify(p0)); continue; }
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p0.x, y: p0.y });
      await page.click(p0.x, p0.y);
      await delay(200);
      const c = await page.evaluate((l) => { const a = document.activeElement; const f = a && a.querySelector ? a.querySelector('.kit-copy') : null; return { face: f ? f.getAttribute('data-copy-face') : null, focusIsIt: !!a && a.tagName === 'BUTTON' && a.textContent.includes(l) || !!(f && f.textContent.includes(l)), w: a ? a.getBoundingClientRect().width : 0 }; }, label);
      const live = await page.evaluate(() => (document.getElementById('kit-copy-live') || {}).textContent || '');
      step('D10 · "' + label + '" answers on itself (' + c.face + '), focus kept, same width, said aloud', (c.face === 'ok' || c.face === 'failed') && c.focusIsIt && Math.abs(c.w - p0.w) < 0.5 && /Copied|Couldn/.test(live), JSON.stringify({ c, live, w0: p0.w }));
      copySeen.push(label);
      await delay(2300);
      const back = await page.evaluate(() => { const a = document.activeElement; const f = a && a.querySelector ? a.querySelector('.kit-copy') : null; return f ? f.getAttribute('data-copy-face') : 'gone'; });
      step('…and returns to its label after about 2 s', back === 'idle' || back === 'gone', back);
    }
    await pressAt('#su-level-back');
    await delay(300);
    step(kind + ' · Back returns to level 1', await page.evaluate(() => document.querySelector('#setup-dock .su-panel').getAttribute('data-su-level') === '1'));
    await closeSetup();
  }
  step('D10: at least one copy control was pressed on these screens (' + copySeen.join(' · ') + ')', copySeen.length >= 1);

  // ── §5–§7: the approved pictures' states, reads answered in the browser ──
  let world = null;
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/setup/*', requestStage: 'Request' }] });
  conn.on(page.sessionId, 'Fetch.requestPaused', async (ev) => {
    let ans = null;
    try { ans = world ? world.answer(ev.request.method, ev.request.url, ev.request.postData ? JSON.parse(ev.request.postData) : null) : null; } catch { ans = null; }
    try {
      if (ans) await page.send('Fetch.fulfillRequest', { requestId: ev.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(JSON.stringify(ans)).toString('base64') });
      else await page.send('Fetch.continueRequest', { requestId: ev.requestId });
    } catch { /* the page moved on */ }
  });
  const reload = async (theme) => {
    await page.evaluate((t) => { localStorage.setItem('curator-next-theme', t); localStorage.removeItem('curator-setup-commit-v1'); localStorage.removeItem('curator-setup-instructions-seen-v1'); localStorage.removeItem('curator-setup-team-settled-v1'); localStorage.setItem('curator-next-view', 'home'); }, theme);
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    await page.navigate(O + '/');
    await until('Home with its levels', () => !!document.querySelector('.hm-lvl'), null, 40000);
    await delay(1200);
  };
  const cardNow = () => page.evaluate(() => { const c = document.querySelector('#setup-dock .su-nextcard'); return c ? { title: (c.querySelector('.su-card-t') || {}).textContent || '', k: (c.querySelector('.su-card-k') || {}).textContent || '', text: c.textContent } : null; });
  const doneLines = () => page.evaluate(() => [...document.querySelectorAll('#setup-dock .su-done-line')].map((l) => ({ text: l.textContent.trim(), undo: !!l.querySelector('[data-su-act="undo-done"]') })));
  const pressCopy = async (sel, label) => {
    const w0 = await page.evaluate((x) => document.querySelector(x).getBoundingClientRect().width, sel);
    await pressAt(sel);
    await delay(200);
    const c = await page.evaluate((x) => { const b = document.querySelector(x); const f = b && b.querySelector('.kit-copy'); return { face: f ? f.getAttribute('data-copy-face') : null, focus: document.activeElement === b, w: b.getBoundingClientRect().width }; }, sel);
    const live = await page.evaluate(() => (document.getElementById('kit-copy-live') || {}).textContent || '');
    step('D10 · "' + label + '" answers on itself (' + c.face + '), focus kept, same width, said aloud', (c.face === 'ok' || c.face === 'failed') && c.focus && Math.abs(c.w - w0) < 0.5 && /Copied|Couldn/.test(live), JSON.stringify({ c, live, w0 }));
    return c.face;
  };

  console.log('\n§5 the simple card over the owner\'s MacBook state (07a → 03a → 03b → 06a)');
  world = macWorld();
  await reload('light');
  await pressAt('#rail-setup');
  await until('Setup · 3 left', () => /3 left/.test((document.getElementById('su-title') || {}).textContent || ''));
  await delay(500);
  let card = await cardNow();
  step('the next card is OpenCode · Failed, its verb "Connect…"; beside it “2 more · 4 updates” (v4.22.0: an update is no need)', card && card.title === 'OpenCode' && /Failed/.test(card.k) && await page.evaluate(() => /^2 more · 4 updates/.test((document.getElementById('su-li-left') || {}).textContent || '')) && await page.evaluate(() => /Connect…/.test(document.getElementById('su-card-go').textContent)), JSON.stringify(card));
  step('…it says what is wrong (a half-written entry)', /incomplete/.test(card.text), card.text);
  await shot('07a-agents-simple-light-1440');
  presses = 0;
  await pressAt('#su-card-go');
  await until('what changes, in the card', () => !!document.querySelector('#su-card .su-card-what li'), null, 20000);
  const c5 = await page.evaluate(() => { const c = document.getElementById('su-card'); return { rail: !!c.querySelector('.su-rail'), dirs: !!c.querySelector('.su-dirs'), what: [...c.querySelectorAll('.su-card-what li')].map((l) => l.textContent.trim()), verb: (c.querySelector('#su-card-do') || {}).textContent || '', primaries: c.querySelectorAll('.btn-primary').length, agent: !!c.querySelector('#su-card-agent'), level: document.querySelector('#setup-dock .su-panel').getAttribute('data-su-level') }; });
  step('"Connect…" opens what changes IN the card (level 1): one sentence per part, no steps rail, no two directions', c5.level === '1' && !c5.rail && !c5.dirs && c5.what.length === 1 && /^OpenCode's settings: update My Curator/.test(c5.what[0]), JSON.stringify(c5));
  step('…ONE verb ("Connect") and "Let my agent do it" as one quiet link', c5.primaries === 1 && c5.verb.trim() === 'Connect' && c5.agent, JSON.stringify(c5));
  await pressCopy('#su-card-agent', 'Let my agent do it');
  step('…the link copied and the card stayed (no second screen)', await page.evaluate(() => !!document.querySelector('#su-card #su-card-do')));
  await pressAt('#su-card-do');
  await until('the outcome line', () => document.querySelectorAll('#setup-dock .su-done-line').length === 1, null, 20000);
  await until('the next card', () => /kite-relay/.test((document.querySelector('#setup-dock .su-card-t') || {}).textContent || ''), null, 20000);
  let dl = await doneLines();
  step('Connect → ONE outcome line "OpenCode connected" with its Undo, in place (' + (presses) + ' presses from the card)', dl.length === 1 && /OpenCode connected/.test(dl[0].text) && dl[0].undo, JSON.stringify(dl));
  card = await cardNow();
  step('…and the next card appears: the two team repositories together, Needs you; the head says 2 left', card.title === 'kite-relay and silver-harbor · agent instructions' && /Needs you/.test(card.k) && await page.evaluate(() => /2 left/.test(document.getElementById('su-title').textContent)), JSON.stringify(card));
  await pressAt('#su-card-go');
  await until('the team choices', () => document.querySelectorAll('#su-card .su-pick').length === 2, null, 20000);
  const c6 = await page.evaluate(() => ({ go: (document.getElementById('su-ia-go') || {}).textContent || '', picks: [...document.querySelectorAll('#su-card .su-pick')].map((p) => [...p.querySelectorAll('[aria-checked="true"], .is-on, input:checked')].length), text: document.getElementById('su-card').innerText.replace(/\s+/g, ' ') }));
  step('06a: each team repository is asked on the card; no other project is named or changed', c6.picks.length === 2 && !/cedar-notes|lantern|river-gate/.test(c6.text), JSON.stringify(c6));
  await shot('06a-team-choices-light-1440');
  // What can wait stands behind the line "4 updates": each on its own page.
  await pressAt('#su-li-left');
  await until('What is left', () => !!document.querySelector('#su-go-project-projects-cedar-notes, [id^="su-go-project"][id$="cedar-notes"]'), null, 20000);
  await pressAt('[id^="su-go-project"][id$="cedar-notes"]');
  await until('its page', () => (document.querySelector('.su-crumb-t') || {}).textContent === 'cedar-notes' && !!document.getElementById('su-card-2-go'), null, 20000);
  await pressAt('#su-card-2-go');
  await until('the section diff', () => !!document.querySelector('#su-card-2 .su-diff') && !!document.getElementById('su-ia-go'), null, 20000);
  const c3a = await page.evaluate(() => ({ go: document.getElementById('su-ia-go').textContent.trim(), primaries: document.querySelectorAll('#su-card-2 .btn-primary').length, file: (document.querySelector('#su-card-2 .su-card-file') || {}).textContent || '', list: document.querySelectorAll('#su-card-2 .su-steps li').length }));
  step('03a: "Update…" shows the diff in the card — "CLAUDE.md · The Curator’s section only", ONE "Update", no other project listed', c3a.go === 'Update' && c3a.primaries === 1 && /^CLAUDE\.md · The Curator’s section only$/.test(c3a.file.trim()) && c3a.list === 0, JSON.stringify(c3a));
  await shot('03a-card-what-changes-light-1440');
  await pressAt('#su-ia-go');
  await until('two outcome lines', () => document.querySelectorAll('#setup-dock .su-done-line').length === 2, null, 20000);
  dl = await doneLines();
  step('03b: outcome lines stack newest first, each with Undo (cedar-notes updated · OpenCode connected)', dl.length === 2 && /cedar-notes updated/.test(dl[0].text) && /OpenCode connected/.test(dl[1].text) && dl.every((d) => d.undo), JSON.stringify(dl));
  await shot('03b-card-done-undo-light-1440');
  // Undo in place: the cedar-notes line's own Undo.
  await pressAt('#setup-dock .su-done-line [data-su-act="undo-done"]');
  await until('put back', () => /put back/.test((document.querySelector('#setup-dock .su-done-line') || {}).textContent || ''), null, 20000);
  step('Undo on an outcome line puts it back, in place ("· put back")', true);
  // ≤ 3 presses from Home for every Setup row of this state.
  await closeSetup();
  world = macWorld();
  await reload('light');
  const rows5 = await page.evaluate(() => [...document.querySelectorAll('.hm-need[data-opens-setup="1"]')].map((r) => ({ key: r.getAttribute('data-need'), title: r.querySelector('.hm-need-title').textContent, level: r.getAttribute('data-level') })));
  // v4.19.0 (owner: a name is introduced by what it is, shared/words.js projectRow): a project's row reads "Project ‹name›".
  step('Home: 7 rows open Setup; 3 need the person, the updates wait: the projects, then Codex (01b order)', rows5.length === 7 && rows5.filter((r) => r.level !== 'grey').length === 3 && rows5.filter((r) => r.level === 'grey').map((r) => r.title).join(',') === 'Project cedar-notes,Project lantern,Project river-gate,Codex', JSON.stringify(rows5));
  for (const r of rows5) {
    presses = 0;
    await pressAt('.hm-need[data-need="' + r.key + '"] [data-setup-door]');
    await until('level 2', () => (document.querySelector('#setup-dock .su-panel') || {}).getAttribute && document.querySelector('#setup-dock .su-panel').getAttribute('data-su-level') === '2', null, 20000);
    await pressAt('#su-card-2-go');
    await until('the doer', () => !!document.querySelector('#su-card-2 #su-card-do, #su-card-2 #su-ia-go'), null, 20000).catch(() => null);
    const d = await page.evaluate(() => { const b = document.querySelector('#su-card-2 #su-card-do, #su-card-2 #su-ia-go'); return b ? { label: b.textContent.trim(), disabled: b.disabled } : null; });
    step(r.title + ': Fix in Setup → its card → its verb: the press that does it ("' + (d && d.label) + '") is the 3rd', presses === 2 && d && !d.disabled, JSON.stringify(d));
    await closeSetup();
  }

  console.log('\n§6 Agents\' brain › Agent harnesses (07a Simple, 07b Pro); the sidebar says Setup\'s word');
  await pressAt('#rail .rail-btn[data-view="memory"]');
  await until('the agents row', () => !!document.querySelector('[data-mem-agents-here]'), null, 30000);
  await pressAt('[data-mem-agents-here]');
  await until('the agents page', () => !!document.querySelector('.prj-agents-page'), null, 20000);
  await delay(400);
  const ag = await page.evaluate(() => [...document.querySelectorAll('.prj-agents-page .kit-row')].map((r) => ({ title: r.querySelector('.kit-row-title').textContent.trim(), word: (r.querySelector('.kit-mk-word') || {}).textContent || '', btns: r.querySelectorAll('button').length })));
  step('Simple: one line per agent (5), Setup\'s one word each (OpenCode · Failed, Codex · Update available), only the line opens (one button)',
    ag.length === 5 && ag.find((a) => a.title === 'OpenCode').word === 'Failed' && ag.find((a) => a.title === 'Codex').word === 'Update available' && ag.every((a) => a.btns === 1), JSON.stringify(ag));
  await shot('07a-agents-page-simple-light-1440');
  // v4.21.0 colour table: a word with a fix is the action chip, its meaning in data-said; both are read.
  const side = await page.evaluate(() => [...document.querySelectorAll('#sidebar .mem-row[data-mem-project]')].map((r) => { const at = r.closest('.cur-sb-pair') || r; return { p: r.getAttribute('data-mem-project'), word: [...at.querySelectorAll('.kit-mk-word, .visually-hidden')].map((x) => x.textContent).concat([...at.querySelectorAll('[data-said]')].map((x) => x.getAttribute('data-said'))).join('|') }; }));
  // v4.19.0 (F18): a need only the project's own page can answer raises its word over Setup's calm one, so exhibit-site's word is
  // compared with its own tab in §6b (an amber count on the tab beside a calm word in the sidebar was the owner's finding).
  const want = { 'exhibit-site': '', 'lecture-series': 'Folder not set' };
  const bad6 = Object.entries(want).filter(([p, w]) => { const r = side.find((x) => x.p === p); return !r || !r.word.includes(w); });
  step('the project sidebar says Setup\'s ONE word per project (lecture-series Folder not set) — never a ◆ count', bad6.length === 0 && side.every((x) => /^(Ready|Needs you|Update available|Folder not set|Not committed yet|Not pushed yet)(\||$)/.test(x.word)) && !side.some((x) => /need/.test(x.word)), JSON.stringify({ bad6, side }));
  // v4.21.1 (P4): with the longest names and the chip beside them, the name, the agent and the age stay readable and nothing overlaps.
  for (const [w, pro] of [[1440, false], [1440, true], [900, false]]) {
    await page.setViewport(w, 900, 1);
    await page.evaluate(async (p) => { const m = await import('/next/shared/pro.js'); m.setPro(p); }, pro); await delay(400);
    const geo = await page.evaluate(() => {
      const chipOf = (label) => { const b = document.createElement('button'); b.className = 'cur-sb-fix kit-mk-need-act'; b.innerHTML = '<svg width="14" height="14"></svg><span class="kit-mk-need-act-word">' + label + '</span><svg class="kit-mk-door-go" width="11" height="11"></svg>'; return b; };
      const like = document.querySelector('#sidebar .cur-sb-pair'); const out = [];
      for (const label of ['Commit', 'Push', 'Set folder']) {
        const row = like.cloneNode(true); for (const x of row.querySelectorAll('.cur-sb-fix, .kit-mk')) x.remove();
        row.querySelector('.cur-sb-name').textContent = 'museum-ticket-search-api'; row.querySelector('.cur-sb-age').textContent = '15 hr ago';
        const f = row.querySelector('.cur-sb-figure'); if (f) f.textContent = 'Claude Code · 14 handoffs';
        row.querySelector('.cur-sb-row').after(chipOf(label)); like.after(row);
        const b = (s) => { const el = row.querySelector(s); return el ? el.getBoundingClientRect() : null; }; const hit = (p, q) => !!p && !!q && p.width > 1 && q.width > 1 && p.left < q.right - 0.5 && q.left < p.right - 0.5 && p.top < q.bottom - 0.5 && q.top < p.bottom - 0.5;
        const name = b('.cur-sb-name'); const chip = b('.cur-sb-fix'); const age = b('.cur-sb-age'); const more = b('.prj-more');
        out.push({ label, name: Math.round(name.width), figure: f && b('.cur-sb-figure').width > 1 ? Math.round(b('.cur-sb-figure').width) : null, over: [hit(name, chip), hit(age, chip), hit(more, chip), hit(more, age)].some(Boolean), out: age.right > row.getBoundingClientRect().right + 0.5 });
        row.remove();
      }
      return out;
    });
    step('P4 at ' + w + (pro ? ' Pro' : '') + ': a long name beside its chip: at least 90 px of it, its age whole, no overlap', geo.length === 3 && geo.every((x) => x.name >= 90 && !x.over && !x.out), JSON.stringify(geo));
  }
  await page.setViewport(1440, 900, 1);
  await page.evaluate(async () => { const m = await import('/next/shared/pro.js'); m.setPro(false); }); await delay(300);
  step('no "need a step" anywhere on Agents\' brain or Home (C3/C5)', !(await page.evaluate(() => /needs? a step/.test(document.body.innerText))));
  await pressAt('.prj-agents-page [data-kit-row-open="here:opencode"]');
  await until('OpenCode\'s card in Setup', () => (document.querySelector('.su-crumb-t') || {}).textContent === 'OpenCode', null, 20000);
  step('a line opens THAT agent\'s card in Setup (level 2, Back)', await page.evaluate(() => !!document.getElementById('su-level-back') && /Connect…/.test((document.getElementById('su-card-2-go') || {}).textContent || '')));
  await closeSetup();
  await page.evaluate(async () => { const m = await import('/next/shared/pro.js'); m.setPro(true); });
  await until('the Pro table', () => !!document.querySelector('.prj-agents-page table'), null, 20000);
  await delay(300);
  const tb = await page.evaluate(() => ({ rows: document.querySelectorAll('.prj-agents-page tbody tr').length, head: [...document.querySelectorAll('.prj-agents-page thead th')].map((t) => t.textContent.trim()), door: !!document.querySelector('.prj-agents-page tbody [data-setup-door]'), claudeSkills: (() => { const r = [...document.querySelectorAll('.prj-agents-page tbody tr')].find((x) => /Claude app/.test(x.textContent)); return r ? r.children[3].textContent.trim() : null; })() }));
  step('Pro: the same 5 agents as a table (Connection, Settings file, Skills, Reads, Last asked), and a state with a fix is the press that opens it (v4.20.0)', tb.rows === 5 && tb.head.join('|').includes('Settings file') && tb.head.join('|').includes('Last asked') && tb.door, JSON.stringify(tb));
  step('…the Claude app\'s Skills cell reads "Not checked here" (v4.19.0, F15)', tb.claudeSkills === 'Not checked here', tb.claudeSkills);
  await shot('07b-agents-pro-light-1440');
  await page.evaluate(async () => { const m = await import('/next/shared/pro.js'); m.setPro(false); });

  console.log('\n§6b Setup follows the project, and the sidebar\'s status word (v4.19.0, F16 + F18)');
  {
    const ROW = (n) => '#mem-row-early-computing--' + n;
    const WORD = (n) => '#mem-fix-early-computing--' + n;
    const now = () => page.evaluate(() => { const a = document.activeElement; const d = document.getElementById('setup-dock'); return {
      crumb: ((d.querySelector('.su-crumb-t') || {}).textContent || '').trim(), focus: a ? a.id : '', hidden: d.hidden, main: ((document.querySelector('.prj-page h1, .prj-page .kit-op-title') || {}).textContent || '').trim(),
      path: (document.getElementById('su-folder-path') || {}).value || '', top: (d.querySelector('.su-scroll') || {}).scrollTop || 0 }; });
    for (const pro of [false, true]) {
      const mode = pro ? 'Pro' : 'Simple';
      await page.evaluate(async (on) => { const m = await import('/next/shared/pro.js'); m.setPro(on); }, pro);
      await delay(300);
      await pressAt(ROW('exhibit-site'));
      await until('exhibit-site', () => !!document.querySelector('#mem-row-early-computing--exhibit-site[aria-current="true"]') && !!document.getElementById('prj-setup'), null, 20000);
      const f18 = await page.evaluate((s) => { const r = document.querySelector(s); const t = document.getElementById('prj-tab-now');
        return { word: [...(r.closest('.cur-sb-pair') || r).querySelectorAll('.kit-mk-word, .visually-hidden')].map((x) => x.textContent).join('|'), tabNeeds: !!(t && t.querySelector('.kit-count-need')), tab: t ? t.textContent : '' }; }, ROW('exhibit-site'));
      step(mode + ': the sidebar and the project agree: exhibit-site is “Needs you” exactly when its first tab counts a need', !!f18.tab && /Needs you/.test(f18.word) === f18.tabNeeds, JSON.stringify(f18));
      await pressAt('#prj-setup');
      await until('its setup', () => (document.querySelector('.su-crumb-t') || {}).textContent === 'exhibit-site', null, 20000);
      const y0 = await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top, ROW('lecture-series'));
      await pressAt(ROW('lecture-series'));
      await until('the panel follows', () => (document.querySelector('.su-crumb-t') || {}).textContent === 'lecture-series', null, 20000).catch(() => null);
      await delay(600);
      const a = await now();
      const y1 = await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top, ROW('lecture-series'));
      step(mode + ': choosing lecture-series in the sidebar shows its setup; focus stays on the row; the row does not move', a.crumb === 'lecture-series' && a.focus === ROW('lecture-series').slice(1) && Math.abs(y1 - y0) < 1, JSON.stringify({ ...a, y0, y1 }));
      await pressAt(ROW('exhibit-site')); await pressAt(ROW('lecture-series')); await pressAt(ROW('exhibit-site'));
      await delay(1500);
      step(mode + ': three quick presses end on the last one', (await now()).crumb === 'exhibit-site', JSON.stringify(await now()));
      const size = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { w: r.width, h: r.height }; }, WORD('lecture-series'));
      step(mode + ': the status word is a comfortable target (≥ 28 × 28)', size.w >= 28 && size.h >= 28, JSON.stringify(size));
      await pressAt(WORD('lecture-series'));
      await until('its folder step', () => /^lecture-series/.test((document.querySelector('.su-crumb-t') || {}).textContent) && !!document.getElementById('su-folder-path'), null, 20000).catch(() => null);
      const b = await now();
      step(mode + ': “Folder not set” in the sidebar selects the project and opens its folder step, focus in Setup', /^lecture-series/.test(b.crumb) && await page.evaluate((s) => document.querySelector(s).getAttribute('aria-current') === 'true' && document.getElementById('setup-dock').contains(document.activeElement), ROW('lecture-series')), JSON.stringify(b));
      await shot('f18-folder-step-' + mode.toLowerCase());
      // A closed fold's field still has an offsetParent (Chrome hides it by content-visibility): ask the fold itself.
      if (await page.evaluate(() => !!document.getElementById('su-folder-path').closest('details:not([open])'))) await pressAt('#setup-dock .su-fold summary');
      await delay(250);
      await pressAt('#su-folder-path');
      await page.send('Input.insertText', { text: '/tmp/typed-not-applied' });
      await pressAt(ROW('exhibit-site'));
      await delay(900);
      const c = await now();
      step(mode + ': a typed path is never lost: the panel stays on lecture-series', /^lecture-series/.test(c.crumb) && c.path === '/tmp/typed-not-applied', JSON.stringify(c));
      await pressAt('#su-level-back');
      await delay(300);
      step(mode + ': Back leads from the step to its project', (await now()).crumb === 'lecture-series', JSON.stringify(await now()));
      await pressAt('#su-level-back');
      await delay(300);
      step(mode + ': Back goes to the first level', await page.evaluate(() => document.querySelector('#setup-dock .su-panel').getAttribute('data-su-level') === '1'));
      const before = await page.evaluate(() => document.querySelector('#setup-dock .su-body').innerHTML);
      await pressAt(ROW('lecture-series'));
      await delay(900);
      step(mode + ': on the first level, choosing a project changes nothing in the panel', await page.evaluate((h) => document.querySelector('#setup-dock .su-body').innerHTML === h, before));
      await closeSetup();
    }
    await page.evaluate(async () => { const m = await import('/next/shared/pro.js'); m.setPro(false); });
  }

  console.log('\n§7 Windows (08, 09)');
  world = winWorld();
  await reload('light');
  const red = await page.evaluate(() => { const r = document.querySelector('.hm-need[data-level="red"]'); return r ? { title: r.querySelector('.hm-need-title').textContent, detail: (r.querySelector('.hm-need-detail, .hm-need-sub') || {}).textContent || r.textContent } : null; });
  step('Home: OpenCode · "Failed · it didn’t confirm the connection" (red)', red && red.title === 'OpenCode' && /Failed · it didn’t confirm the connection/.test(red.detail), JSON.stringify(red));
  await pressAt('#rail-setup');
  await until('Setup · 1 left', () => /1 left/.test((document.getElementById('su-title') || {}).textContent || ''), null, 20000);
  await delay(400);
  card = await cardNow();
  const b8 = await page.evaluate(() => [...document.querySelectorAll('#su-card button')].map((b) => b.textContent.trim().replace(/Copied ✓$/, '')));
  step('08: the card "OpenCode didn’t confirm the connection": what was tried, nothing left behind, "This is rare…"', card.title === 'OpenCode didn’t confirm the connection' && /asked OpenCode to show the settings it reads/.test(card.text) && /Nothing was left behind/.test(card.text) && /This is rare/.test(card.text), JSON.stringify(card));
  step('…ONE button, "Copy what happened" (no Connect, no Try again); no Fix-everything line (it would cover 1)', b8.length === 1 && b8[0] === 'Copy what happened' && !(await page.evaluate(() => !!document.getElementById('su-fixall'))), JSON.stringify(b8));
  await shot('08-windows-opencode-failed-light-1440');
  await closeSetup();
  presses = 0;
  await pressAt('.hm-need[data-level="red"] [data-setup-door]');
  await until('its card at level 2', () => !!document.getElementById('su-card-2-report'), null, 20000);
  await pressCopy('#su-card-2-report', 'Copy what happened');
  step('08: Fix in Setup → Copy what happened: 2 presses to a known outcome', presses === 2, presses);
  const clip8 = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  step('…what was copied says what happened, content-free', /OpenCode \(opencode\)/.test(clip8) && /nothing was left behind/.test(clip8), clip8.slice(0, 200));
  await shot('08b-copied-light-1440');
  await pressAt('#su-level-back');
  await delay(300);
  await pressAt('#su-tn-harness-antigravity');
  await until('Antigravity\'s card', () => !!document.getElementById('su-entry-copy'), null, 20000);
  await delay(600);
  const c9 = await page.evaluate(() => { const c = document.getElementById('su-card-2'); return { t: c.querySelector('.su-card-t').textContent, steps: c.querySelectorAll('ol.su-num li').length, k: c.querySelector('.su-card-k').textContent, btns: [...c.querySelectorAll('button')].map((b) => b.textContent.trim().replace(/Copied ✓$/, '')), text: c.textContent }; });
  step('09: "Antigravity can’t be connected automatically yet", why (Windows), Not connected, 3 numbered steps, ONE "Copy the entry"', /can’t be connected automatically yet/.test(c9.t) && /on Windows/.test(c9.text) && /Not connected/.test(c9.k) && c9.steps === 3 && c9.btns.length === 1 && c9.btns[0] === 'Copy the entry', JSON.stringify(c9));
  step('…never counted: the head still says 1 left', /1 left/.test(await page.evaluate(() => document.getElementById('su-title').textContent)));
  await shot('09-windows-antigravity-manual-light-1440');
  await pressCopy('#su-entry-copy', 'Copy the entry');
  const clip9 = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  step('…the entry on the clipboard is the my-curator MCP entry', /"mcpServers"/.test(clip9) && /my-curator/.test(clip9), clip9.slice(0, 120));
  await shot('09b-copied-light-1440');
  world = null;
  await page.send('Fetch.disable');
  await closeSetup();

  // ── Light-theme pictures ──────────────────────────────────────────────
  if (SHOTS) {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    await page.evaluate(() => localStorage.setItem('curator-next-theme', 'light'));
    await page.navigate(O + '/');
    await until('Home', () => !!document.querySelector('.hm-lvl'), null, 40000);
    await delay(1200);
    await shot('01b-home-after-light-1440');
    await pressAt('#rail-setup');
    await delay(1500);
    await shot('02-setup-next-light-1440');
  }
  console.log('\n§8 "Leave it as it is" is kept by The Curator on this computer (a fresh browser profile is not asked again)');
  {
    world = macWorld();
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/setup/*', requestStage: 'Request' }] });
    // An older build kept it in this browser only: the list is moved to the server on the next load, once.
    await page.evaluate(() => { localStorage.setItem('curator-setup-team-settled-v1', JSON.stringify(['projects/kite-relay'])); localStorage.setItem('curator-next-view', 'home'); });
    await page.navigate(O + '/');
    await until('Home', () => !!document.querySelector('.hm-lvl'), null, 40000);
    const moved = await until('the old list moved to the server', async () => {
      const j = await (await fetch('/api/setup/instructions-all/team-left')).json();
      return j.left.includes('projects/kite-relay') && localStorage.getItem('curator-setup-team-settled-v1') === null ? j.left : null;
    }, null, 15000).catch(() => null);
    step('the browser\'s older list is moved to The Curator once, then leaves the browser', !!moved, JSON.stringify(moved));
    // A FRESH browser profile: nothing in this browser at all.
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); });
    await page.navigate(O + '/');
    await until('Home', () => !!document.querySelector('.hm-lvl'), null, 40000);
    await delay(1200);
    await pressAt('#rail-setup');
    const ids = await until('the Projects lines', () => { const l = [...document.querySelectorAll('#setup-dock .su-tn[id^="su-tn-project"]')].map((x) => x.id); return l.length ? l : null; }, null, 20000).catch(() => []);
    step('Setup lists the projects', ids.includes('su-tn-project-projects-kite-relay'), JSON.stringify(ids));
    const al = await page.evaluate(() => (document.querySelector('#setup-dock #su-tn-project-projects-kite-relay') || {}).textContent || '');
    step('a fresh browser profile: kite-relay needs nothing (never asked again)', /kite-relay/.test(al) && !/Needs you|Update available/.test(al), al);
    const card = await cardNow();
    step('…and the team card asks only about silver-harbor', !!card && !/kite-relay/.test(card.text), JSON.stringify(card));
    await closeSetup();
    world = null;
    await page.send('Fetch.disable');
  }

  const errs = srv.log().split('\n').filter((l) => /Unhandled|TypeError|ReferenceError/.test(l));
  step('the server logged no TypeError/ReferenceError', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (err) {
  step('the run finished', false, err && err.stack);
} finally {
  try { if (conn) await conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
  if (srv) srv.child.kill();
  if (!KEEP) rmSync(base, { recursive: true, force: true });
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
