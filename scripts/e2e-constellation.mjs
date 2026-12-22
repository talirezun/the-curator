#!/usr/bin/env node
/**
 * e2e-constellation.mjs — the Map beside Ask (Constellation), DRIVEN IN A
 * REAL BROWSER against the app's REAL routes (LIVE_LOCAL).
 *
 * The app on a free port against an ISOLATED, SCALED demo workspace:
 * scripts/demo-domain.mjs's two domains plus the map's synthetic brain written
 * as real wiki pages (scripts/fixtures/constellation/write-world.mjs, six
 * domains, ≈1,500 pages at the default scale), its own user-data and domains
 * dirs, a FAKE HOME, CURATOR_NO_OPEN. The layouts are arranged by package A's
 * OWN background job (CURATOR_BG_CONSTELLATION=1 CURATOR_CONSTELLATION_FAST=1,
 * honoured only with CURATOR_TEST_USER_DATA_DIR); the stage is package B's;
 * Connect asks A's /path. The model is STUBBED
 * (scripts/test-helpers/chat-model-stub.mjs + scripts/fixtures/constellation/
 * answers.json: no provider call, no spend). No stand-in is served: every
 * reading is the server's. Every press that stands for a person's click is a
 * REAL POINTER at the control's coordinates, hit-tested with elementFromPoint.
 *
 *   T2  every badge n has Sources row n with the same title — split, full
 *       screen, mid-answer, settled, at the still drawing, closed, Off
 *   T4  settled to the FINAL Sources of each answer
 *   T7b the badges do not move from mid-answer to settled (±2 px)
 *   T14 a badge pressed at its coordinates opens the reader; Esc returns focus
 *   CN-6 Connect: two pickers (the kit's listbox), A's path drawn with steps
 *       numbered on the map AND in the list, "Free · worked out from your
 *       links on this computer", one paid follow-up priced with the composer's
 *       own estimate, sent as an ordinary Ask
 *   CN-9 Pro: the chips, the hover card ("linked from N pages" = Sources'),
 *       a non-default chip said in Simple's head line
 *   CN-17 the still drawing's grey line and its ⓘ
 *   the stale-layout refresh: a page written while the map is open is on the
 *       map after it is re-asked
 *   + one head band (the stage draws none in Ask), split view folds the list,
 *     full screen and Esc, Map remembered, Settings › General, Off.
 *
 *   CN-24/CN-26 (amendment 5, package F): a real lasso puts the chip in the
 *       composer; the truth line from the server's plan; the ONE priced button;
 *       Edit › removes a page and re-plans; the ask reads exactly the selection
 *       (the thread's chip, Sources' head, CN-24.11's note in Simple); Esc and
 *       ⌘Z; the breadcrumb and 0 keep the chip, Clear the map and ✕ clear it;
 *       Keep ▾ priced per shape, Copy, Save this view, the research page's card
 *       ("joins the map in a moment" → "on the map now"); T17 restore after a
 *       reload; T18 Show on the map on a pinned answer; the card's free Ask.
 *
 *   node scripts/e2e-constellation.mjs [--shots <dir>] [--keep] [--scale 0.3]
 *   --shots writes c1…c7 and s2, s3, k1, k2, the acceptance screens (1440×900, dark), and Amendment 7's k-m1…k-m6 + m2z.
 *   Amendment 7 (package K): the Layers panel, the map head and the pressed faces — scripts/test-helpers/e2e-layers-k.mjs, run in section 8b.
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync, appendFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';
import { writeConstellationDomains } from './fixtures/constellation/write-world.mjs';
import { datedSummaries, newestArticles } from '../src/brain/chat-recency.js';
import { buildCards } from '../src/brain/chat-cards.js';
import { dateAskOf, selectByDate } from '../src/brain/chat-date-select.js';
import { localDateStamp } from '../src/brain/local-date.js';
import { decodePng } from './visual/png.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
const SCALE = args.includes('--scale') ? Number(args[args.indexOf('--scale') + 1]) : 0.3;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 220) : '')); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}
if (!findBrowser()) {
  console.log('⊘ e2e-constellation: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── the isolated, scaled world ─────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-cst-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', new Date().toISOString(), '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
});
// THE ONE WORLD of CN-24..26 (amendment 5 §5), WITH its read-only Shared Brain mirror
const world = writeConstellationDomains(ws.domains, { scale: SCALE, mirror: true });
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains,
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });
// the stub's answers: the fixed ones, plus one that quotes 46 pages of the world (CN-20)
const BIG = world.world.answerMany(46, 300);
// 2026-12-08 (owner report: a recent ask, "N pages read, 0 quoted"): the stub
// answers "my latest five articles" with MARKDOWN LINKS to the three newest
// articles of Fermentation by the app's own date rule, the form a model used —
// the third without its `.md`.
// PRE-RELEASE (2026-12-08): the app's rule is fix round R3's code selection
// (chat-date-select.js selectByDate: a source's own date, else the day it was
// INGESTED; a page with neither is never "my latest"). The scaled world's
// summaries carry only a frontmatter `created:` and one aggregate log line, so
// R3 rightly selected nothing and the stub linked pages that were never read:
// no citation, no number, "timed out waiting for the map with numbers". Section
// 8d now records five sources the way a real ingest does (one log entry per
// source naming its summary, ingest.js's form) and takes the three linked
// articles from the app's own selection (recentLinks below), not from the
// retired chat-recency order.
const RECENT_Q = 'Can you check my latest five articles? List them from newest to oldest with a short note on each.';
const FERM_WIKI = path.join(ws.domains, 'fermentation', 'wiki');
const fermPages = (sub) => readdirSync(path.join(FERM_WIKI, sub)).filter((f) => f.endsWith('.md')).map((f) => ({ path: sub + '/' + f, content: readFileSync(path.join(FERM_WIKI, sub, f), 'utf8') }));
/** Five Fermentation sources entered as real ingests do: one dated `ingest` entry each, naming its summary. */
function ingestFiveSources() {
  const logPage = { path: 'log.md', content: readFileSync(path.join(FERM_WIKI, 'log.md'), 'utf8') };
  const five = newestArticles(datedSummaries([...fermPages('summaries'), logPage]), 5);
  const entries = five.map((r, i) => {
    const d = new Date(Date.now() - (i + 1) * 86400000);
    const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return '## [' + day + '] ingest | ' + ((/^# (.+)$/m.exec(r.page.content) || [null, r.path])[1]) + '\nPages created or updated:\n- ' + r.path + '\n';
  });
  appendFileSync(path.join(FERM_WIKI, 'log.md'), '\n' + entries.reverse().join('\n'));
}
/** The three newest by the APP'S selection (the same functions the server runs, on the same files). */
function recentLinks() {
  const pages = [...fermPages('entities'), ...fermPages('concepts'), ...fermPages('summaries'), { path: 'log.md', content: readFileSync(path.join(FERM_WIKI, 'log.md'), 'utf8') }];
  const today = localDateStamp();
  const cards = buildCards(pages, { today });
  const sel = selectByDate(cards, dateAskOf(RECENT_Q, today));
  return sel.paths.slice(0, 3).map((p) => ({ path: p, title: cards.cards.get(p).title }));
}
let RECENT_LINKS = [];
const recentAnswer = () => ({ match: 'my latest five articles', answer: 'Here are your newest articles, newest first:\n\n' + RECENT_LINKS.map((l, i) => (i + 1) + '. [' + l.title + '](' + (i === 2 ? l.path.replace(/\.md$/, '') : l.path) + ') — a short note.').join('\n') });
const answersFile = path.join(base, 'answers.json');
const writeAnswers = () => writeFileSync(answersFile, JSON.stringify([   // the first match wins: the big one before 'koji'
  recentAnswer(),
  { match: 'everything my notes say', answer: 'Your notes cover it widely. ' + BIG.cited.map((c) => c.title + ' [source: ' + c.ref.path + ']').join('; ') + '.' },
  ...JSON.parse(readFileSync(path.join(REPO, 'scripts', 'fixtures', 'constellation', 'answers.json'), 'utf8')),
]));
writeAnswers();   // the stub reads this file on every call: 8d rewrites it with the app's selection
const stubLog = path.join(base, 'stub.log');
writeFileSync(stubLog, '');

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData,
  CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home, CHAT_STUB_LOG: stubLog,
  CHAT_STUB_ANSWERS: answersFile,
  CHAT_STUB_CHUNK_MS: '450', CHAT_STUB_LATENCY_MS: '1200',
  // Package A's layout job, fast, on this isolated world (the routes' rules).
  CURATOR_BG_CONSTELLATION: '1', CURATOR_CONSTELLATION_FAST: '1' });
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/chat-model-stub.mjs'), path.join(REPO, 'src', 'server.js')],
  { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
const statusNow = async () => (await (await fetch(origin + '/api/constellation/status')).json()).domains || [];
const t0 = Date.now();
let st0 = [];
for (let i = 0; i < 400; i++) { st0 = await statusNow(); if (st0.length && st0.every((d) => d.state === 'ready')) break; await delay(500); }
step('A\'s own job arranged every domain of the scaled workspace (' + world.total + ' pages, ' + st0.length + ' domains)',
  st0.length >= 6 && st0.every((d) => d.state === 'ready'), (Date.now() - t0) + ' ms · ' + st0.map((d) => d.domain + ':' + d.state).join(' '));

let browser = null;
let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 900, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });

  const setDomain = (dom) => page.evaluate((d) => { localStorage.setItem('curator-next-chat-domain', d); }, dom);
  await page.navigate(origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'chat'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await setDomain('fermentation');
  await page.navigate(origin);

  const until = async (label, fn, arg, ms = 20000) => {
    const t = Date.now();
    for (;;) {
      let v = null;
      try { v = await page.evaluate(fn, arg); } catch { v = null; }
      if (v) return v;
      if (Date.now() - t > ms) throw new Error('timed out waiting for ' + label);
      await delay(120);
    }
  };
  // The screenshots leave out the model-retirement banner and the toasts. Hiding the banner
  // makes the stage TALLER (--app-banner-h → 0): a resize, not a camera move — so a step that
  // compares positions across a shot() hides them first too (hideChrome), with or without --shots
  // (A7: l2 "flaked" only with --shots, the banner hidden between its two readings; data-moves unchanged).
  const hideChrome = async () => {
    const changed = await page.evaluate(() => { let n = 0; document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast], .model-update-banner').forEach((t) => { if (t.style.display !== 'none') { t.style.display = 'none'; n++; } }); return n; });
    if (changed) await delay(350);
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    await hideChrome();
    await delay(350);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const key = async (k, code, keyCode) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode });
  };
  const hitTest = (sel, which = 0, noScroll = false) => page.evaluate((s, w, ns) => {
    const all = [...document.querySelectorAll(s)];
    const el = w === 'last' ? all[all.length - 1] : all[w];
    if (!el) return { ok: false, why: 'missing' };
    if (!ns) el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return { ok: false, why: 'no box' };
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    const top = document.elementFromPoint(x, y);
    const hit = !!top && (top === el || el.contains(top));
    const d = (n) => (n ? (n.tagName + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).join('.') : '')).slice(0, 90) : 'null');
    return { ok: hit, x, y, why: hit ? '' : 'covered by ' + d(top), target: d(el) };
  }, sel, which, noScroll);
  const press = async (sel, which = 0, noScroll = false) => {
    const h = await hitTest(sel, which, noScroll);
    if (!h.ok) throw new Error('real-pointer press refused on ' + sel + ' [' + which + ']: ' + h.why);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    return h;
  };
  /** Pick an option of a kit listbox by its label, with real presses. */
  const pickOption = async (triggerSel, label) => {
    await press(triggerSel);
    await until('the menu of ' + triggerSel, () => document.querySelectorAll('.lb-opt').length > 0, null, 5000);
    const found = await page.evaluate((t) => {
      const o = [...document.querySelectorAll('.lb-opt')].find((x) => (x.querySelector('.lb-opt-label') || x).textContent.trim() === t);
      if (!o) return false;
      o.setAttribute('data-e2e-pick', '1');
      o.scrollIntoView({ block: 'center' });
      return true;
    }, label);
    if (!found) throw new Error('no option "' + label + '" in ' + triggerSel);
    await press('[data-e2e-pick="1"]', 0, true);
  };
  const typeText = async (text) => { await page.send('Input.insertText', { text }); };
  const answers = () => page.evaluate(() => document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length);
  const sendAsk = async (text) => {
    await press('#chat-input');
    await page.evaluate(() => { const ta = document.getElementById('chat-input'); ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); });
    await typeText(text);
    await press('#chat-send-btn');
  };
  const waitAnswer = async (before, label) => {
    const t = Date.now();
    for (;;) {
      const sending = await page.evaluate(() => !!document.querySelector('#chat-send-btn[data-send-stop]'));
      if (!sending && (await answers()) > before) break;
      if (Date.now() - t > 40000) throw new Error('timed out waiting for the answer to "' + label + '"');
      await delay(60);
    }
    await delay(600);
  };
  const ask = async (text) => { const before = await answers(); await sendAsk(text); await waitAnswer(before, text); };
  const BADGE = '#chat-map .chp-map-stage button.cst-badge';
  /** The last answer's Sources rows (or the live ones while streaming), and the stage's badges. */
  const pairs = (live) => page.evaluate((B, lv) => {
    const host = lv ? document.getElementById('chat-map-live-sources') : [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop();
    // Amendment 6: settled rows are H's one-line kit rows ([data-src-row]); the live ones keep their chips
    // Amendment 6: the rows are H's one-line kit rows ([data-src-row]), live and settled
    const rows = host ? [...host.querySelectorAll('[data-src-row]')].map((b) => ({ n: Number(b.getAttribute('data-src-row')), title: b.querySelector('.answer-src-title').textContent })) : [];
    const badges = [...document.querySelectorAll(B)].map((b) => {
      const mm = /^(?:Source|Step) (\d+): (.*)$/.exec(b.getAttribute('aria-label') || '');
      const r = b.getBoundingClientRect();
      return { n: mm ? Number(mm[1]) : -1, title: mm ? mm[2] : '', hidden: b.hidden, x: Math.round(r.x), y: Math.round(r.y), unlinked: b.classList.contains('is-unlinked'), edge: b.hasAttribute('data-edge') };
    });
    return { rows, badges };
  }, BADGE, !!live);
  // a title shown on the map may carry its domain when two domains share it ("Acidity Index · Ocean Science")
  const sameTitle = (badge, row) => badge === row || badge.startsWith(row + ' · ');
  const badgesMatchRows = (p) => p.badges.length > 0 && p.badges.every((b) => p.rows.some((r) => r.n === b.n && sameTitle(b.title, r.title)));
  const band = () => page.evaluate(() => { const h = document.querySelector('#chat-map .chp-map-head'); return h ? h.innerText.replace(/\s+/g, ' ') : ''; });
  /** F5 (fix round 4): the quoted numbers a person can SEE and press — not hidden,
   *  inside the stage, and the element at each one's centre is the number itself. */
  const visibleNumbers = () => page.evaluate((B) => {
    const sp = document.querySelector('#chat-map .cst-space').getBoundingClientRect();
    const out = { total: 0, visible: 0, bad: [] };
    for (const b of document.querySelectorAll(B)) {
      out.total++;
      const cs = getComputedStyle(b); const r = b.getBoundingClientRect(); const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      if (b.hidden || cs.display === 'none' || cs.visibility === 'hidden' || r.width < 6) { out.bad.push(b.dataset.n + ':hidden'); continue; }
      if (cx < sp.left || cx > sp.right || cy < sp.top || cy > sp.bottom) { out.bad.push(b.dataset.n + ':outside'); continue; }
      const hit = document.elementFromPoint(cx, cy);
      if (hit !== b) { out.bad.push(b.dataset.n + ':under ' + (hit ? String(typeof hit.className === 'string' ? hit.className : hit.tagName).slice(0, 30) : 'nothing')); continue; }
      out.visible++;
    }
    return out;
  }, BADGE);
  const KOJI = 'What do my notes say about wild koji and miso?';
  /** CN-19 on an entry path: the map shows a FINISHED answer — wait until its
   *  camera is still, then no quoted number may be held at an edge. */
  const fittedOnEntry = async (label) => {
    await until('the map with numbers', (B) => document.querySelectorAll(B).length > 0 && !document.querySelector('#chat-map .cst[data-still]'), BADGE, 20000);
    let last = -1;
    for (let i = 0; i < 40; i++) { const m = await page.evaluate(() => Number(document.querySelector('#chat-map .cst').getAttribute('data-moves') || 0)); if (m === last && i > 3) break; last = m; await delay(300); }
    const r = await page.evaluate((B) => ({ n: document.querySelectorAll(B + ':not([hidden])').length, edge: [...document.querySelectorAll(B)].filter((b) => b.hasAttribute('data-edge')).map((b) => b.dataset.n) }), BADGE);
    step('★ N1 ' + label + ': the finished answer is drawn fitted — no quoted number held at an edge', r.n > 0 && r.edge.length === 0, JSON.stringify(r));
  };

  await until('the Ask page', () => !!document.getElementById('chat-input'), null, 40000);
  await delay(800);

  // ── 1. Map closed (c1): the button with its "new" word; an answer ──────
  step('Ask\'s header has a Map button with its neutral "new" word, not pressed', await page.evaluate(() => {
    const b = document.getElementById('chat-map-btn');
    // Amendment 6 (ASK-18): "Show the map", a kit button; the "new" word beside it
    return !!b && /new/i.test((b.closest('.chp-map-entry') || b).textContent) && /Show the map/.test(b.textContent) && b.getAttribute('aria-pressed') === 'false';
  }));
  await press('#chat-new-btn');
  await until('the empty state', () => !!document.getElementById('chat-empty-lede'));
  // a question of its own for c1 (the capture's two koji chats were two
  // deliberate chats with one title — the script, not a bug)
  await ask('What do my notes say about koji?');
  const head1 = await page.evaluate(() => { const s = [...document.querySelectorAll('.answer-sources')].pop(); return s ? s.innerText.replace(/\s+/g, ' ') : ''; });
  // Amendment 6 §5: re-pointed — the head "Sources · 8 quoted", the read row
  // says the pages read, the action row offers "Show this answer on the map"
  const act1 = await page.evaluate(() => { const m = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop(); const a = m && m.querySelector('.answer-actions'); return a ? a.innerText.replace(/\s+/g, ' ') : ''; });
  step('map closed: Sources say "8 quoted" with "N of the M pages read, not quoted", and the answer offers "Show this answer on the map"', /Cited pages · 8 quoted/i.test(head1) && /\d+ of the \d+ pages read, not quoted/i.test(head1) && /Show this answer on the map/i.test(act1), head1.slice(0, 160) + ' | ' + act1);
  step('map closed: the conversation list is there', await page.evaluate(() => getComputedStyle(document.getElementById('sidebar')).display !== 'none'));
  // c1 shows the answer's end: Sources with their key and Show on the map (gate d)
  await page.evaluate(() => { const s2 = [...document.querySelectorAll('.answer-sources')].pop(); if (s2) s2.scrollIntoView({ block: 'end' }); });
  // Amendment 6 (ASK-8): retired by name — "★ gate d: the Sources block
  // carries its colour key (map closed)": the key line and the type legend
  // moved into the Sources ⓘ.
  step('the Sources head carries its ⓘ (the colour key\'s words live there)', await page.evaluate(() => { const s2 = [...document.querySelectorAll('.answer-sources')].pop(); return !!(s2 && s2.querySelector('.answer-sources-head [data-tx-info]')); }));
  await shot('c1-ask-map-closed');
  // CN-19 entry path: Map pressed on an answer that is already finished, at both sizes
  for (const [vw, vh] of [[1440, 900], [1280, 800]]) {
    await page.setViewport(vw, vh, 1);
    await delay(300);
    await press('#chat-map-btn');
    await fittedOnEntry('(Map on a finished answer, ' + vw + '×' + vh + ')');
    await press('#chat-map-close');
    await until('closed', () => !document.getElementById('chat-map'), null, 5000);
  }
  await page.setViewport(1440, 900, 1);
  await delay(300);

  // ── 2. Open with a REAL press, a NEW question streams (c2), settles (c3) ─
  await press('#chat-new-btn');
  await until('the empty state', () => !!document.getElementById('chat-empty-lede'));
  await press('#chat-map-btn');
  await until('the map', () => document.documentElement.getAttribute('data-chat-map') === 'split' && !!document.querySelector('#chat-map .cst'), null, 15000);
  await until('the map\'s pages', () => !document.querySelector('#chat-map .cst-canvas[hidden]') && !!document.querySelector('#chat-map .cst-names span'), null, 20000);
  // Amendment 6 (ASK-18): retired by name — "the Map button is pressed and
  // keeps its word"; pressed, it says "Hide the map".
  step('the map button is pressed and says "Hide the map"', await page.evaluate(() => { const b = document.getElementById('chat-map-btn'); return b.getAttribute('aria-pressed') === 'true' && /Hide the map/.test(b.textContent); }));
  step('★ split view: the conversation list folds away while the map is open (B1)', await page.evaluate(() => getComputedStyle(document.getElementById('sidebar')).display === 'none'));
  step('★ ONE head band: Ask\'s band is drawn and the stage draws none of its own', await page.evaluate(() => {
    const own = document.querySelector('#chat-map .cst-head');
    return !!document.querySelector('#chat-map .chp-map-head') && (!own || getComputedStyle(own).display === 'none');
  }));
  step('the map\'s surface is the one space token (no second panel colour)', await page.evaluate(() => {
    const a = getComputedStyle(document.getElementById('chat-map')).backgroundColor;
    const b = getComputedStyle(document.querySelector('#chat-map .cst')).backgroundColor;
    return a === b;
  }));
  const before2 = await answers();
  await sendAsk(KOJI);
  await until('a provisional badge', (B) => document.querySelectorAll(B).length >= 2, BADGE, 20000);
  // mid-answer = once the camera has arrived (its flight spans the wait): two
  // readings 400 ms apart that agree, while the answer still streams
  let mid = await pairs(true);
  for (let i = 0; i < 30; i++) {
    await delay(400);
    const next = await pairs(true);
    const same = next.badges.length === mid.badges.length && next.badges.every((b) => { const m = mid.badges.find((x) => x.n === b.n); return m && Math.abs(m.x - b.x) <= 1 && Math.abs(m.y - b.y) <= 1; });
    mid = next;
    if (same && next.badges.length >= 2) break;
  }
  step('mid-answer reading taken while the answer still streams', await page.evaluate(() => !!document.querySelector('#chat-send-btn[data-send-stop]')));
  const movesMid = await page.evaluate(() => Number(document.querySelector('#chat-map .cst').getAttribute('data-moves') || 0));
  const midBand = await band();
  step('mid-answer: the band says "writing the answer" and counts "so far"', /WRITING THE ANSWER/i.test(midBand) && /quoted so far/.test(midBand), midBand);
  step('★ T2 mid-answer: every provisional badge has its live Sources row with the same title', badgesMatchRows(mid), JSON.stringify(mid).slice(0, 500));
  const draftMid = await page.evaluate(() => { const d = document.getElementById('chat-stream-answer'); return d ? d.textContent : ''; });
  step('★ gate 3: the streaming answer shows no raw "[source: …]" marker', draftMid.length > 0 && !/\[source:|\[sou/.test(draftMid), draftMid.slice(0, 160));
  await shot('c2-stage-mid-answer');
  await waitAnswer(before2, KOJI);
  await delay(1500);
  let p = await pairs();
  step('★ T4 settled: the stage shows EXACTLY the final Sources, number for number', p.badges.length === p.rows.length && badgesMatchRows(p), JSON.stringify(p).slice(0, 500));
  // T7b + CN-19: nothing moves while the answer streams; ONE reframe once it settles
  const movesEnd = await page.evaluate(() => Number(document.querySelector('#chat-map .cst').getAttribute('data-moves') || 0));
  step('★ T7b + CN-19: no camera move from the first citation to the end, then exactly one (the reframe)', movesEnd - movesMid === 1, movesMid + ' → ' + movesEnd);
  step('★ CN-19: after the reframe no quoted number is held at an edge', p.badges.length === 8 && p.badges.every((b) => !b.hidden && !b.edge), JSON.stringify(p.badges.map((b) => b.n + (b.edge ? 'E' : ''))));
  step('★ every quoted page keeps its number on the map (a far page sits on the edge, none hidden)', p.badges.length === 8 && p.badges.every((b) => !b.hidden), JSON.stringify(p.badges.map((b) => b.n + (b.hidden ? 'h' : ''))));
  const b5 = p.badges.find((b) => b.n === 5);
  const row5 = await page.evaluate(() => { const m = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop(); const r = m.querySelector('[data-src-row="5"]'); const tr = r && r.closest('tr'); return tr ? tr.innerText : ''; });
  step('★ CN-18 the page with no link to the others: a dashed ring on the map AND the words in Sources', !!b5 && b5.unlinked && /stands alone/.test(row5) && !/not linked/.test(row5), row5);
  const settledBand = await band();
  // retired pin (fix round 4, owner (b)): the band's "Whole brain" button — it is "Clear the map" now
  step('the band: "Map · the answer\'s pages", "… read, 8 quoted · in Fermentation", Connect two pages · Clear the map | Full screen (an icon, Amendment 7 MAP-13)',
    /MAP · THE ANSWER’S PAGES/i.test(settledBand) && /pages read, 8 quoted/.test(settledBand) && /Fermentation/.test(settledBand) && /Connect two pages/.test(settledBand) && /Clear the map/.test(settledBand) && !/Whole brain/.test(settledBand) && (await page.evaluate(() => { const f = document.getElementById('chat-map-full'); return !!f && f.getAttribute('aria-label') === 'Full screen' && f.getAttribute('data-kit-btn') === 'icon'; })), settledBand);
  step('the stage\'s canvas is hidden from assistive technology', await page.evaluate(() => [...document.querySelectorAll('#chat-map canvas')].every((c) => c.getAttribute('aria-hidden') === 'true')));
  step('the map is a labelled region', await page.evaluate(() => { const r = document.getElementById('chat-map'); return r.getAttribute('role') === 'region' && /same pages are listed in Cited pages/.test(r.getAttribute('aria-label')); }));
  // Amendment 6 (ASK-18): retired by name — "★ gate c: "Show on the map" is not
  // offered while the map is open"; the shown answer's own button is PRESSED.
  step('★ the shown answer\'s button is pressed: "This answer is on the map ✓"', await page.evaluate(() => { const b = [...document.querySelectorAll('.chat-msg-assistant [data-ans-map]')].pop(); return !!b && b.getAttribute('aria-pressed') === 'true' && /This answer is on the map ✓/.test(b.textContent); }));
  {
    const g = await page.evaluate(() => {
      const panels = [...document.querySelectorAll('#chat-map .cst-inset, #chat-map .cst-legend, #chat-map .chp-map-head')].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect());
      const st = document.querySelector('#chat-map .cst-space').getBoundingClientRect();
      const items = [...document.querySelectorAll('#chat-map .cst-badge:not([hidden]), #chat-map .cst-title')].map((e) => e.getBoundingClientRect());
      const under = items.filter((r) => panels.some((p) => r.left < p.right - 1 && r.right > p.left + 1 && r.top < p.bottom - 1 && r.bottom > p.top + 1)).length;
      const out = items.filter((r) => r.left < st.left - 1 || r.right > st.right + 1 || r.top < st.top - 1 || r.bottom > st.bottom + 1).length;
      return { under, out, n: items.length };
    });
    step('★ gate b: no number or title under the head, the legend or the inset, none past the edges', g.n > 0 && g.under === 0 && g.out === 0, JSON.stringify(g));
  }
  {
    // round V (item 1): every quoted (numbered, visible) page carries its title when the answer settles — the badge's
    // own words are in a drawn title (shortened with an ellipsis at worst), measured at the badge's coordinates
    const tt = await page.evaluate(() => {
      const bs = [...document.querySelectorAll('#chat-map .cst-badge:not([hidden])')].map((b) => ({ n: b.dataset.n, label: b.getAttribute('aria-label') || '' }));
      const titles = [...document.querySelectorAll('#chat-map .cst-title:not(.is-via)')].map((e) => ({ t: e.textContent, short: e.classList.contains('is-short'), w: e.getBoundingClientRect().width }));
      const missing = bs.filter((b) => { const name = b.label.replace(/^Source \d+: /, '').split(' · ')[0]; return !titles.some((t) => name.startsWith(t.t.replace(/…$/, '').trim().slice(0, 8)) || t.t === name); });
      return { badges: bs.length, titles: titles.length, missing: missing.map((m) => m.n), short: titles.filter((t) => t.short).length };
    });
    step('★ round V (1): every quoted page\'s title is drawn when the answer settles (' + tt.titles + ' titles for ' + tt.badges + ' numbers)', tt.badges > 0 && tt.missing.length === 0, JSON.stringify(tt));
  }
  await shot('c3-stage-settled');
  {
    // the space stays the space token's dark (#0B0E1C), never a washed
    // grey-blue: Full draws through the composer, whose colours were once
    // encoded twice (#3A425E). The median of an empty strip, stars and all.
    const tier = await page.evaluate(() => document.querySelector('#chat-map .cst').getAttribute('data-tier'));
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 1060, y: 110, width: 320, height: 60, scale: 1 } });
    const img = decodePng(Buffer.from(data, 'base64'));
    const ch = [0, 1, 2].map((c) => { const v = []; for (let i = 0; i < img.width * img.height; i++) v.push(img.data[i * img.channels + c]); v.sort((a, b) => a - b); return v[v.length >> 1]; });
    step('★ the ' + tier + ' map\'s space is dark like its token (median of an empty strip ' + ch.map((v) => v.toString(16).padStart(2, '0')).join('') + ', #0B0E1C; never #3A425E)', ch.every((v) => v <= 0x22), ch.join(','));
  }

  {
    // F3: the window loses focus (another app beside it) and an answer streams
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    const nB = await answers();
    await sendAsk(KOJI);
    await until('provisional badges while blurred', (B) => document.querySelectorAll(B).length >= 2, BADGE, 20000);
    await delay(400);
    const corner = await page.evaluate((B) => {
      const sp = document.querySelector('#chat-map .cst-space').getBoundingClientRect();
      return [...document.querySelectorAll(B)].filter((b) => !b.hidden).filter((b) => { const r = b.getBoundingClientRect(); return Math.abs(r.left - sp.left) < 2 && Math.abs(r.top - sp.top) < 2; }).length;
    }, BADGE);
    step('★ F3: with the window unfocused no number piles up at the corner (unplaced = hidden)', corner === 0, corner);
    await waitAnswer(nB, KOJI);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await delay(1200);
  }
  // ── 3. T14: a REAL press on a badge opens the reader; Esc gives focus back ─
  {
    const label = await page.evaluate((B) => document.querySelectorAll(B)[1].getAttribute('aria-label'), BADGE);
    const h = await hitTest(BADGE, 1, true);
    step('★ T14: the pointer HITS badge 2 at its coordinates (elementFromPoint)', h.ok, h.why || h.target);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    const title = label.replace(/^Source \d+: /, '');
    let opened = false;
    try { await until('the reader', (t) => { const s = document.getElementById('reader-scrim'); return !!s && s.innerText.includes(t); }, title, 8000); opened = true; } catch { opened = false; }
    step('★ T14: the press opens the reader drawer on that page ("' + title + '")', opened);
    await key('Escape', 'Escape', 27);
    await until('the reader closed', () => !document.getElementById('reader-scrim'), null, 8000).catch(() => {});
    await delay(250);
    const back = await page.evaluate(() => (document.activeElement ? document.activeElement.getAttribute('aria-label') : null));
    step('★ T14: Esc returns focus to the badge that was pressed', back === label, back);
  }

  // ── 4. Full screen; Connect two notes (c4); the paid follow-up ─────────
  await press('#chat-map-full');
  await until('full screen', () => document.documentElement.getAttribute('data-chat-map') === 'full', null, 5000);
  step('full screen covers the window inside the app (rail and thread under it)', await page.evaluate(() => {
    const r = document.getElementById('chat-map').getBoundingClientRect();
    return r.left === 0 && r.top === 0 && Math.round(r.width) === innerWidth;
  }));
  const panel = await page.evaluate(() => { const pn = document.querySelector('.chp-map-panel'); return pn ? [...pn.querySelectorAll('[data-src-row]')].map((b) => Number(b.getAttribute('data-src-row')) + ':' + b.querySelector('.answer-src-title').textContent) : []; });
  p = await pairs();
  step('★ T2 full screen: the answer\'s pages float on the stage with the same numbers and titles', panel.length === p.rows.length && p.rows.every((r) => panel.includes(r.n + ':' + r.title)), JSON.stringify(panel));
  step('focus moves to "Leave full screen" with its Esc key hint', await page.evaluate(() => document.activeElement && document.activeElement.id === 'chat-map-full' && /Leave full screen\s*Esc/.test(document.activeElement.textContent) && document.activeElement.getAttribute('aria-keyshortcuts') === 'Escape'));
  const fullBand = await band();
  step('full screen\'s kicker: "Full screen · Opened from Ask · ‹the chat› · All ' + st0.length + ' domains" (the ONE world: six and the read-only copy)', /FULL SCREEN · OPENED FROM ASK/i.test(fullBand) && new RegExp('ALL ' + st0.length + ' DOMAINS', 'i').test(fullBand), fullBand.slice(0, 160));

  await press('#chat-map-connect');
  await until('the Connect switch', () => !!document.querySelector('[data-kit-segmented="chat-map-view"]') && !!document.getElementById('chat-map-to'), null, 8000);
  step('Connect: the switch "The answer\'s pages · Connect two pages" and two page pickers', await page.evaluate(() =>
    /The answer’s pages/.test(document.querySelector('[data-kit-segmented="chat-map-view"]').innerText) && !!document.getElementById('chat-map-from') && !!document.getElementById('chat-map-to')));
  step('the path starts at the answer\'s first page', await page.evaluate(() => /Notes on Wild Miso/.test(document.getElementById('chat-map-from').textContent)));
  step('before the second note: the panel says to pick two notes', await page.evaluate(() => /Pick two pages/.test((document.querySelector('.chp-map-connect') || {}).innerText || '')));
  await pickOption('#chat-map-to', 'Deep Plankton');
  await until('the path', () => /steps ·/.test((document.querySelector('.chp-map-connect') || {}).innerText || ''), null, 15000);
  await delay(1200);
  const cpanel = await page.evaluate(() => {
    const pn = document.querySelector('.chp-map-connect');
    return { text: pn.innerText.replace(/\s+/g, ' '), steps: [...pn.querySelectorAll('[data-map-step]')].map((b) => b.getAttribute('aria-label')),
      cost: (document.getElementById('chat-map-ask-link') || { getAttribute: () => '' }).getAttribute('data-kit-cost'),
      quiet: (document.querySelector('.chat-composer-meta, .chp-quiet, [data-quiet-line]') || document.body).innerText };
  });
  const pathRes = await page.evaluate(async () => {
    const from = 'fermentation:summaries/notes-on-wild-miso.md';
    const to = 'ocean-science:concepts/deep-plankton.md';
    return (await fetch('/api/constellation/path?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to))).json();
  });
  step('★ CN-6 the list is A\'s path, step for step (GET /api/constellation/path)', pathRes.found === true && cpanel.steps.length === pathRes.steps.length
    && pathRes.steps.every((s, i) => cpanel.steps[i].startsWith('Step ' + (i + 1) + ': ' + s.title)), JSON.stringify({ steps: cpanel.steps, api: pathRes.steps && pathRes.steps.map((s) => s.title) }));
  p = await pairs();
  step('★ the map numbers the same steps (badges "Step n: title" = the list)', p.badges.length === cpanel.steps.length && p.badges.every((b) => cpanel.steps.some((s) => s.startsWith('Step ' + b.n + ': ') && s.includes(b.title.split(' · ')[0]))), JSON.stringify(p.badges.map((b) => b.n + ':' + b.title)));
  step('the path crosses domains only where two have a page with the same name, and says so', !pathRes.bridgeAt.length || /two pages with the same name/.test(cpanel.text), cpanel.text.slice(0, 300));
  step('★ "Free · worked out from your links on this computer"', /Free · worked out from your links on this computer/.test(cpanel.text));
  // Amendment 6 (ASK-9): the composer's estimate is ON its Ask button now
  const askCost = await page.evaluate(() => (document.getElementById('chat-send-btn') || { getAttribute: () => null }).getAttribute('data-kit-cost'));
  step('★ ONE paid follow-up, its price ON the button, the composer\'s own estimate (the Ask button\'s)',
    !!cpanel.cost && !!askCost && cpanel.cost === askCost && /Ask about this link/.test(cpanel.text), JSON.stringify({ cost: cpanel.cost, ask: askCost }));
  await page.evaluate(() => new Promise((r) => setTimeout(r, 900)));
  step('★ CN-19: the path is fitted beside the list — no step held at an edge, none under the list', await page.evaluate(() => {
    const list = document.querySelector('.chp-map-connect').getBoundingClientRect();
    return [...document.querySelectorAll('#chat-map .cst-badge:not([hidden])')].every((b) => { const r = b.getBoundingClientRect(); return !b.hasAttribute('data-edge') && (r.left >= list.right || r.right <= list.left || r.top >= list.bottom || r.bottom <= list.top); });
  }));
  await shot('c4-connect-fullscreen');
  {
    const title = await page.evaluate(() => document.querySelectorAll('[data-map-step]')[1].querySelector('.chp-map-step-title').textContent);
    await press('[data-map-step]', 1, true);
    let opened = false;
    try { await until('the reader on a step', (t) => { const s = document.getElementById('reader-scrim'); return !!s && s.innerText.includes(t); }, title, 8000); opened = true; } catch { opened = false; }
    step('pressing a step opens that page in the reader', opened, title);
    await key('Escape', 'Escape', 27);
    await until('the reader closed', () => !document.getElementById('reader-scrim'), null, 8000).catch(() => {});
  }
  await press('[data-kit-segmented="chat-map-view"] [data-kit-seg="answer"]');
  await until('the answer again', (B) => [...document.querySelectorAll(B)].some((b) => /^Source /.test(b.getAttribute('aria-label') || '')), BADGE, 8000);
  p = await pairs();
  step('"The answer\'s pages" brings the answer back: badges = Sources again', badgesMatchRows(p) && p.badges.length === p.rows.length, JSON.stringify(p.badges.map((b) => b.n)));
  await key('Escape', 'Escape', 27);
  await until('split again', () => document.documentElement.getAttribute('data-chat-map') === 'split', null, 5000);
  step('★ Esc leaves full screen; focus on Full screen', await page.evaluate(() => document.activeElement && document.activeElement.id === 'chat-map-full'));
  {
    // "Ask about this link" is an ORDINARY Ask through the composer (no new money path)
    await press('#chat-map-connect');
    await until('the path again', () => !!document.getElementById('chat-map-ask-link'), null, 15000);
    const calls = () => readFileSync(stubLog, 'utf8').split('\n').filter((l) => /"kind":"chat"/.test(l)).length;
    const c0 = calls();
    const n0 = await answers();
    await press('#chat-map-ask-link');
    await waitAnswer(n0, 'Ask about this link');
    const q = await page.evaluate(() => { const u = [...document.querySelectorAll('.chat-msg-user')].pop(); return u ? u.innerText : ''; });
    step('★ "Ask about this link" sends ONE ordinary Ask naming the two notes and the path', calls() === c0 + 1 && /Notes on Wild Miso/.test(q) && /Deep Plankton/.test(q), q.slice(0, 160));
    step('a new answer takes the map back to the answer\'s pages', await page.evaluate(() => !document.querySelector('[data-kit-segmented="chat-map-view"]')));
  }

  // ── 5. The still drawing (c5): the grey line and its ⓘ ─────────────────
  await page.evaluate(async () => { await fetch('/api/config/constellation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: { level: 'still', at: new Date().toISOString() } }) }); });
  await page.evaluate(() => { location.reload(); });
  await until('Ask', () => !!document.getElementById('chat-input'), null, 30000);
  await until('the map, remembered open', () => document.documentElement.getAttribute('data-chat-map') === 'split', null, 15000);
  step('★ Map on is remembered on this computer: the next visit opens it (CN-3)', true);
  // the first koji chat (one answer): the list is folded while the map is open, so close, pick, open
  await press('#chat-map-close');
  await until('closed', () => !document.getElementById('chat-map'), null, 5000);
  const convs = await page.evaluate(() => { const all = [...document.querySelectorAll('[data-conv-select]')]; const b = all.filter((x) => /koji/i.test(x.textContent)).pop(); if (b) b.setAttribute('data-e2e-conv', '1'); return all.map((x) => x.textContent.trim().slice(0, 60)); });
  if (!(await page.evaluate(() => !!document.querySelector('[data-e2e-conv="1"]')))) throw new Error('no koji chat in the list: ' + JSON.stringify(convs));
  await press('[data-e2e-conv="1"]');
  await until('the koji answer', () => /Haloth/.test(([...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop() || {}).innerText || ''), null, 15000);
  await press('#chat-map-btn');
  await until('the still drawing', () => document.querySelector('#chat-map .cst') && document.querySelector('#chat-map .cst').getAttribute('data-tier') === 'still' && !!document.querySelector('#chat-map .cst-still figure'), null, 15000);
  await delay(800);
  const stillBand = await band();
  step('★ the band says "Map · Light · still drawing" and the grey "Running lighter on this computer"', /LIGHT · STILL DRAWING/i.test(stillBand) && /Running lighter on this computer/.test(stillBand), stillBand);
  step('the line is the grey ○, never amber (CN-17)', await page.evaluate(() => !!document.querySelector('.chp-map-tier .kit-mk-off') && !document.querySelector('.chp-map-tier .kit-mk-needs-you')));
  await press('#chat-map-tier-info');
  step('its ⓘ opens why, with Open Settings', await page.evaluate(() => !document.getElementById('chat-map-tier-panel').hidden && !!document.getElementById('chat-map-open-settings')));
  p = await pairs();
  step('★ T2 at the still level: every badge has its Sources row', badgesMatchRows(p), JSON.stringify(p).slice(0, 400));
  {
    const g = await page.evaluate(() => {
      const tip = document.getElementById('chat-map-tier-panel').getBoundingClientRect();
      const badges = [...document.querySelectorAll('#chat-map .cst-badge')].filter((b) => !b.hidden).map((b) => b.getBoundingClientRect());
      const over = badges.filter((r) => r.left < tip.right && r.right > tip.left && r.top < tip.bottom && r.bottom > tip.top).length;
      return { over, lines: document.querySelectorAll('#chat-map .cst-still .cst-flat-line').length, badges: badges.length };
    });
    step('★ gate 5: the open ⓘ covers no number of the still drawing', g.badges > 0 && g.over === 0, JSON.stringify(g));
    step('★ gate 6: the still drawing keeps the answer\'s shape (the links between quoted pages and via pages)', g.lines > 0, JSON.stringify(g));
  }
  await shot('c5-light-tier-line');
  await press('#chat-map-tier-info');
  await page.evaluate(async () => { await fetch('/api/config/constellation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier: null }) }); });

  // ── 6. Pro (c6): the chips, the hover card, "linked from N pages" ──────
  await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'pro' }) }); });
  await setDomain('ocean-science');
  await page.evaluate(async () => { await fetch('/api/config/constellation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mapOpen: false }) }); location.reload(); });
  await until('Ask in Pro', () => document.documentElement.getAttribute('data-pro') === 'on' && !!document.getElementById('chat-input'), null, 30000);
  await delay(800);
  await press('#chat-new-btn');
  await until('the empty state', () => !!document.getElementById('chat-empty-lede'));
  await press('#chat-map-btn');
  await until('the map', () => document.documentElement.getAttribute('data-chat-map') === 'split' && !!document.querySelector('#chat-map .cst'), null, 15000);
  await until('the full map', () => { const c = document.querySelector('#chat-map .cst'); return c && c.getAttribute('data-tier') !== 'still' && !!document.querySelector('#chat-map .cst-names span'); }, null, 20000);
  await ask('What shapes the marine food web?');
  await ask('How do climate signal and ocean circulation shape the marine food web?');
  await delay(1500);
  // RETIRED (amendment 5, CN-25.1): "★ Pro: the chips Read pages · Earlier in this chat (1) · All links,
  // Read pages on by default" — Pro's chips are the stage's Layers panel now, in both modes
  step('★ CN-25: Ask\'s band draws no chips (they moved into the map\'s Layers panel)', await page.evaluate(() => !document.querySelector('#chat-map .chp-map-toggles, #chat-map [data-map-chip]')));
  {
    const h = await hitTest(BADGE, 0, true);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await until('the hover card', () => { const c = document.querySelector('#chat-map .cst-card'); return c && !c.hidden; }, null, 5000).catch(() => {});
    const card = await page.evaluate(() => { const c = document.querySelector('#chat-map .cst-card'); return c && !c.hidden ? c.innerText.replace(/\s+/g, ' ') : ''; });
    // Amendment 6 (ASK-4): Pro's "pages linking here" is a COLUMN of the row
    const row1 = await page.evaluate(() => { const m = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop(); const r = m.querySelector('[data-src-row="1"]'); const tr = r && r.closest('tr'); const td = tr ? [...tr.children].pop() : null; return td ? 'linked from ' + td.innerText.replace(/\s+/g, ' ').trim() + ' pages' : ''; });
    const nCard = (/linked from ([\d,]+) pages?/.exec(card) || [])[1];
    const nRow = (/linked from ([\d,]+) pages?/.exec(row1) || [])[1];
    step('★ Pro\'s hover card: type, "linked from N pages", file and Open', /concept|entity|summary/.test(card) && !!nCard && /\.md/.test(card) && /Open/.test(card), card);
    step('★ the card and Sources say the SAME "linked from N pages"', !!nCard && nCard === nRow, JSON.stringify({ card: nCard, row: nRow }));
    const cardOver = await page.evaluate(() => {
      const c = document.querySelector('#chat-map .cst-card'); if (!c || c.hidden) return -1;
      const k = c.getBoundingClientRect();
      return [...document.querySelectorAll('#chat-map .cst-badge')].filter((b) => !b.hidden).map((b) => b.getBoundingClientRect())
        .filter((r) => r.left < k.right && r.right > k.left && r.top < k.bottom && r.bottom > k.top).length;
    });
    step('★ gate 5: the hover card covers no other number', cardOver === 0, cardOver);
    const proHead = await band();
    const rq = /(\d+) pages? read, (\d+) quoted/.exec(proHead);
    const tableRead = await page.evaluate(() => { const m = /Page text[^\n]*?\s(\d+)\s/.exec(([...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop() || {}).innerText || ''); return m ? Number(m[1]) : null; });
    step('★ R1: "pages read" is the server\'s count (Pro\'s "Page text" row); quoted pages beyond it are said as quoted from their titles',
      !!rq && (tableRead === null || Number(rq[1]) === tableRead) && (Number(rq[1]) >= Number(rq[2]) || /quoted \((at least )?\d+ from (its title|their titles) only\)/.test(proHead)), proHead.slice(0, 160) + ' | table ' + tableRead);
    await shot('c6-pro');
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 700, y: 400 });
  }
  p = await pairs();
  step('★ T2 Pro: every badge has its Sources row', badgesMatchRows(p), JSON.stringify(p).slice(0, 300));
  // RETIRED: "a chip turns on with a real press" → the Layers panel's "Which links · All", pressed
  await press('#chat-map [data-cst-act="layers"]');
  await until('the Layers panel', () => !!document.querySelector('#chat-map [data-kit-segmented="cstlinks"] [data-kit-seg="all"]'), null, 5000);
  await press('#chat-map [data-kit-segmented="cstlinks"] [data-kit-seg="all"]');
  await until('the layers kept on this computer', async () => { const r = await (await fetch('/api/config/constellation')).json(); return r.layers && r.layers.on && r.layers.on.links === 'all'; }, null, 8000)
    .then(() => step('★ CN-25: a layer turned on with a real press is kept on this computer (POST /api/config/constellation layers)', true))
    .catch((e) => step('★ CN-25: a layer turned on with a real press is kept on this computer (POST /api/config/constellation layers)', false, String(e)));
  await key('Escape', 'Escape', 27);
  await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'simple' }) }); location.reload(); });
  await until('Ask in Simple', () => document.documentElement.getAttribute('data-pro') !== 'on' && !!document.getElementById('chat-input'), null, 30000);
  await until('the map', () => !!document.querySelector('#chat-map .chp-map-head'), null, 15000);
  await delay(1200);
  const simpleBand = await band();
  // RETIRED: "★ CN-9 a chip not at its default is said in Simple's head line ("all links shown")"
  // Amendment 7 (MAP-14), RETIRED by name: "Custom layers" — the head says the state's words now ("· Custom", "· Concepts only")
  step('★ CN-25.2 a Layers view that is not the Research view is said in Simple\'s head line, in the state words ("· Custom")',
    / · Custom\b/.test(simpleBand) && !/Custom layers/.test(simpleBand) && !(await page.evaluate(() => !!document.querySelector('.chp-map-toggles'))), simpleBand);
  // fix round R4: "Back to Research" beside the Layers button — ONE real press shows Research and keeps it on this computer
  await press('#chat-map [data-cst-act="layers-research"]');
  await until('Research kept', async () => { const r = await (await fetch('/api/config/constellation')).json(); return r.layers && r.layers.on && r.layers.on.links === 'answer' && r.layers.on.read === true; }, null, 8000)
    .then(() => step('★ R4: "Back to Research" (one press beside Layers · Custom) shows Research and keeps it on this computer', true))
    .catch((e) => step('★ R4: "Back to Research" (one press beside Layers · Custom) shows Research and keeps it on this computer', false, String(e)));
  await delay(400);
  step('★ R4: back at Research the head says nothing more and the button is gone', !/ · Custom\b/.test(await band()) && !(await page.evaluate(() => !!document.querySelector('#chat-map [data-cst-act="layers-research"]'))), await band());
  await page.evaluate(async () => { await fetch('/api/config/constellation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layers: { on: { titles: true, links: 'answer', read: true, earlier: false, domains: true, types: false, mostLinked: false, orphans: false, recent: 'off' } } }) }); });

  // ── 7. Close with ✕: the list returns, focus on Map ─────────────────────
  await press('#chat-map-close');
  await until('closed', () => !document.getElementById('chat-map'), null, 5000);
  step('closing brings the conversation list back', await page.evaluate(() => !document.documentElement.hasAttribute('data-chat-map') && getComputedStyle(document.getElementById('sidebar')).display !== 'none'));
  step('focus returns to the Map button', await page.evaluate(() => document.activeElement && document.activeElement.id === 'chat-map-btn'));
  p = await pairs();
  step('★ T2 map closed: Sources still list every page', p.rows.length > 0);

  // ── 8. The stale-layout refresh: a page written while the map is open ──
  {
    const NEW = 'Quorvel Probe Basin';
    const file = path.join(ws.domains, 'ocean-science', 'wiki', 'entities', 'quorvel-probe-basin.md');
    const key0 = (await statusNow()).find((d) => d.domain === 'ocean-science').key;
    await press('#chat-map-btn');
    await until('the map', () => !!document.querySelector('#chat-map .cst-names span'), null, 20000);
    // record what the layout route answers from here on (the stage's own fetches)
    await page.evaluate(() => {
      window.__layoutStates = [];
      const f0 = window.fetch;
      window.fetch = async (u, i) => { const r = await f0(u, i); if (/\/api\/constellation\/ocean-science\/layout/.test(String(u))) { try { const b = await r.clone().json(); window.__layoutStates.push(r.status + ':' + (b && b.state)); } catch { window.__layoutStates.push(r.status + ':-'); } } return r; };
    });
    writeFileSync(file, '---\ntype: entity\ntags: [demo, type/entity]\ncreated: 2026-12-05\n---\n# ' + NEW + '\n\n## Key Facts\n- Written while the map is open.\n\n## Related\n- [[marine-food-web]]\n');
    let key1 = key0;
    for (let i = 0; i < 120 && key1 === key0; i++) { await delay(500); const s = (await statusNow()).find((d) => d.domain === 'ocean-science'); if (s.state === 'ready') key1 = s.key; }
    step('the new page changed the layout\'s key and A\'s job re-arranged it', key1 !== key0, key0 + ' → ' + key1);
    const onMap = async () => {
      await press('#chat-map-connect');
      await until('the pickers', () => !!document.getElementById('chat-map-to'), null, 8000);
      await press('#chat-map-to');
      await until('the menu', () => document.querySelectorAll('.lb-opt').length > 0, null, 5000);
      const has = await page.evaluate((t) => [...document.querySelectorAll('.lb-opt')].some((o) => o.textContent.trim() === t), NEW);
      await key('Escape', 'Escape', 27);
      return has;
    };
    step('CONTROL: the map mounted before the write does not hold the new page', !(await onMap()));
    // the next open asks again (ETag revalidation): the new layout, never the old copy
    await press('#chat-map-close');
    await until('closed', () => !document.getElementById('chat-map'), null, 5000);
    await press('#chat-map-btn');
    await until('the map again', () => !!document.querySelector('#chat-map .cst-names span'), null, 20000);
    await delay(600);
    step('★ the stale-layout refresh: re-asked on the next open, the new page is on the map', await onMap(), JSON.stringify(await page.evaluate(() => window.__layoutStates)));
    await press('#chat-map-close');
    await until('closed', () => !document.getElementById('chat-map'), null, 5000);
  }

  // ── CN-20 many quoted pages; CN-21 going back to an earlier answer ────────
  {
    await setDomain('fermentation');
    await page.evaluate(() => location.reload());
    await until('Ask', () => !!document.getElementById('chat-input'), null, 30000);
    await delay(800);
    if (await page.evaluate(() => !!document.getElementById('chat-map'))) { await press('#chat-map-close'); await until('closed', () => !document.getElementById('chat-map'), null, 5000); }
    await press('#chat-new-btn');
    await until('the empty state', () => !!document.getElementById('chat-empty-lede'));
    await press('#chat-map-btn');
    await until('the map', () => !!document.querySelector('#chat-map .cst-names span'), null, 20000);
    await ask('Everything my notes say about koji, miso and their cellars');
    await delay(2500);
    const big = await page.evaluate(() => {
      const m = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop();
      return { rows: m.querySelectorAll('[data-src-row]').length, fold: (m.querySelector('.answer-sources-fold summary') || {}).textContent || '',
        legend: (document.querySelector('#chat-map .cst-legend') || {}).innerText || '', badges: document.querySelectorAll('#chat-map .cst-badge').length,
        titles: document.querySelectorAll('#chat-map .cst-title:not(.is-via)').length };
    });
    const vis46 = await visibleNumbers();
    // F5 (fix round 4): counted as VISIBLE, unobscured numbers — not merely .cst-badge elements
    step('★ CN-20 / F5: 46 quoted pages — all 46 in Sources (the first 12, then "and 34 more quoted pages"), 46 numbers VISIBLE and on top on the map, at most 12 titles, and the legend says so',
      big.rows === 46 && /and 34 more quoted pages/.test(big.fold) && big.badges === 46 && vis46.visible === 46 && big.titles <= 12 && /of 46 labelled · all in Cited pages/.test(big.legend), JSON.stringify({ ...big, vis46 }));
    // F1: zoomed in on the map (real wheel events), every one of the 46 numbers is still visible and on top
    {
      const c = await page.evaluate(() => { const r = document.querySelector('#chat-map .cst-space').getBoundingClientRect(); return [r.left + r.width * 0.6, r.top + r.height * 0.6]; });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c[0], y: c[1] });
      for (let i = 0; i < 30; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: c[0], y: c[1], deltaX: 0, deltaY: -240 }); await delay(30); }
      await delay(2500);
      const z46 = await visibleNumbers();
      step('★ F1: 46 quoted, zoomed in on the map — all 46 numbers visible, none under the band, the legend, the breadcrumb, the inset or another number', z46.visible === 46 && z46.bad.length === 0, JSON.stringify(z46));
      await shot('c9b-46-quoted-zoomed-in');
    }
    // F7: the fold opened with a real press stays open across the thread's repaints (the next answer repaints it)
    await press('.chat-msg-assistant:not(.chat-msg-thinking) .answer-sources-fold > summary', 'last');
    await delay(300);
    const foldOpen = () => page.evaluate(() => { const f = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking) .answer-sources-fold')][0]; return f ? f.open : null; });
    step('F7: a real press opens the "and 34 more" fold (the kit\'s cur-fold)', (await foldOpen()) === true && await page.evaluate(() => !!document.querySelector('.answer-sources-fold.cur-fold')));
    await shot('c9-many-quoted');
    await ask(KOJI);
    await delay(1800);
    step('★ F7: the fold the person opened is STILL open after the thread repainted for the next answer', (await foldOpen()) === true);
    // CN-21: back to the first answer from the band's list, with real presses
    await pickOption('#chat-map-history', await page.evaluate(() => { const o = document.getElementById('chat-map-history'); return o ? null : null; }) || 'Q1 · Everything my notes say about koji, miso and their cellars');
    await until('the first answer on the map', (B) => document.querySelectorAll(B).length === 46, BADGE, 15000);
    await delay(1500);
    const back = await page.evaluate(() => ({ latest: !!document.getElementById('chat-map-latest'), marked: (() => { const s0 = document.querySelector('.answer-sources.is-on-map'); return s0 ? s0.closest('[data-msg-index]').getAttribute('data-msg-index') : null; })(),
      band: document.querySelector('#chat-map .chp-map-head').innerText.replace(/\s+/g, ' ') }));
    step('★ CN-21: picking Q1 brings that answer back (46 numbers), marks its Sources in the thread and offers Back to latest', back.latest && back.marked === '1' && /46 quoted/.test(back.band), JSON.stringify(back));
    await shot('c10-going-back');
    await press('#chat-map-latest');
    await until('the latest again', (B) => document.querySelectorAll(B).length === 8, BADGE, 15000);
    step('★ CN-21: Back to latest returns to the newest answer', await page.evaluate(() => !document.getElementById('chat-map-latest')));
    // ── owner (b), fix round 4: 0 and the breadcrumb move the camera; Clear the map clears, and Ask follows ──
    await delay(1200);
    const bandBefore = await band();
    await page.evaluate(() => document.querySelector('#chat-map .cst-space').focus());
    await key('0', 'Digit0', 48);
    await until('the flight to end', () => { const s0 = document.querySelector('#chat-map .cst'); return s0 && !document.querySelector('#chat-map .cst-badge[hidden]'); }, null, 8000);
    await delay(2600);
    const after0 = { band: await band(), nums: await visibleNumbers(), shows: await page.evaluate(() => document.querySelectorAll('.chat-msg-assistant [data-ans-map][aria-pressed="false"]').length) };
    step('★ owner (b) / F2: the key 0 flies back but KEEPS the answer — the band still says it, its 8 numbers stay visible, nothing offers "Show on the map" for it', /8 quoted/.test(after0.band) && after0.band === bandBefore && after0.nums.visible === 8, JSON.stringify(after0));
    await shot('c11-clear-the-map-head');
    await press('#chat-map-clear');
    await until('the answer off the map', (B) => document.querySelectorAll(B).length === 0, BADGE, 8000);
    await delay(1500);
    const cleared = { band: await band(), shows: await page.evaluate(() => document.querySelectorAll('.chat-msg-assistant [data-ans-map][aria-pressed="false"]').length), marked: await page.evaluate(() => document.querySelectorAll('.answer-sources.is-on-map').length) };
    step('★ owner (b): "Clear the map" takes the answer off — no number, the band says no answer, every answer offers "Show on the map" again, none marked', !/quoted/.test(cleared.band) && cleared.shows === 2 && cleared.marked === 0, JSON.stringify(cleared));
    await press('.chat-msg-assistant [data-ans-map]', 'last');
    await until('the answer back', (B) => document.querySelectorAll(B).length === 8, BADGE, 15000);
    step('Show on the map puts it back after a clear', /8 quoted/.test(await band()));
    // ── F8 → LM-1 (owner 2026-12-07): the light theme — the map is the LIGHT stage now; its
    //    buttons, cards and focus ring are the light theme's own. RETIRED by name: "★ F8 (light
    //    theme): the kit's buttons on the map are drawn for the dark space (none white)" and
    //    "★ F8 (light theme): no light 1 px outline round the map's cards (their --shadow-pop edge
    //    is the dark border)" — both said the space stays dark in the light theme (bend B8). ──
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await delay(1500);
    const lt = await page.evaluate(() => {
      const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
      const ratio = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const cst = document.querySelector('#chat-map .cst');
      const probe = document.createElement('i'); probe.style.color = 'var(--border-focus)'; cst.appendChild(probe); const ring = getComputedStyle(probe).color; probe.remove();
      const sp = getComputedStyle(cst).backgroundColor;
      const btns = [...document.querySelectorAll('#chat-map .cst-zoom .btn, #chat-map .chp-map-acts .btn-secondary')].map((b) => getComputedStyle(b).backgroundColor);
      return { ring, space: sp, ringRatio: Math.round(ratio(ring, sp) * 100) / 100, btns, light: btns.filter((c) => lum(c) > 0.5).length, pop: getComputedStyle(cst).getPropertyValue('--shadow-pop') };
    });
    const lum2 = (c) => { const m = c.match(/\d+(\.\d+)?/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
    step('★ F8 (light theme): the focus ring on the map\'s stage is ≥ 3:1 (' + lt.ringRatio + ':1)', lt.ringRatio >= 3, JSON.stringify(lt));
    step('★ LM-1 (light theme): the map is the light stage (' + lt.space + ') and the kit\'s buttons on it are the light theme\'s (every one light)', lum2(lt.space) > 0.8 && lt.btns.length >= 3 && lt.light === lt.btns.length, JSON.stringify(lt));
    step('★ LM-1 (light theme): the map\'s cards wear the light theme\'s edge (no dark #22222F outline)', !/#22222F/i.test(lt.pop), lt.pop);
    await shot('c12-light-theme-map');
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await press('#chat-map-close');
    await until('closed', () => !document.getElementById('chat-map'), null, 5000);
  }

  // CN-19 entry path: a reload with the map open on a finished answer, at both sizes
  await press('#chat-map-btn');
  await until('the map', () => !!document.querySelector('#chat-map .cst'), null, 15000);
  for (const [vw, vh] of [[1440, 900], [1280, 800]]) {
    await page.setViewport(vw, vh, 1);
    await page.evaluate(() => location.reload());
    await until('Ask', () => !!document.getElementById('chat-input'), null, 30000);
    await until('the map, remembered open', () => !!document.querySelector('#chat-map .cst'), null, 15000);
    await fittedOnEntry('(reload with the map open, ' + vw + '×' + vh + ')');
  }
  await page.setViewport(1440, 900, 1);
  await press('#chat-map-close');
  await until('closed', () => !document.getElementById('chat-map'), null, 5000);

  // ── 10. CN-24 SELECT AND ASK · CN-26 KEEP (amendment 5, package F) ──────
  // Every press is a real pointer at the control's coordinates; the lasso is a
  // real drag. Screens s2 (chip), s3 (answer from a selection), k1 (Keep menu),
  // k2 (the research page's outcome).
  {
    await page.send('Browser.grantPermissions', { origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
    await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'simple' }) }); });
    await setDomain('fermentation');
    await page.evaluate(() => { localStorage.setItem('curator-next-view', 'chat'); location.reload(); });
    await until('Ask', () => !!document.getElementById('chat-input'), null, 30000);
    await delay(800);
    await press('#chat-new-btn');
    await until('the empty state', () => !!document.getElementById('chat-empty-lede'));
    if (!(await page.evaluate(() => !!document.getElementById('chat-map')))) await press('#chat-map-btn');
    await until('the full map', () => { const c = document.querySelector('#chat-map .cst'); return c && c.getAttribute('data-tier') !== 'still' && !!document.querySelector('#chat-map .cst-names span'); }, null, 20000);
    await ask(KOJI);
    await until('the answer settled on the map', (B) => document.querySelectorAll(B).length >= 6, BADGE, 20000);
    await delay(1500);
    const chipText = () => page.evaluate(() => { const c = document.getElementById('chat-sel'); return c ? c.innerText.replace(/\s+/g, ' ') : ''; });
    const selCount = () => page.evaluate(() => ((document.querySelector('#chat-map [data-cst-selcount]') || {}).innerText || '').trim());
    // Select (S) with a real press, then a real lasso around the answer's numbers
    await press('#chat-map [data-kit-segmented="csttool"] [data-kit-seg="select"]');
    const box = await page.evaluate((B) => {
      const sp = document.querySelector('#chat-map .cst-space').getBoundingClientRect();
      const rs = [...document.querySelectorAll(B)].filter((b) => !b.hidden).map((b) => b.getBoundingClientRect());
      const x0 = Math.max(sp.left + 6, Math.min(...rs.map((r) => r.left)) - 28); const x1 = Math.min(sp.right - 6, Math.max(...rs.map((r) => r.right)) + 28);
      const y0 = Math.max(sp.top + 60, Math.min(...rs.map((r) => r.top)) - 28); const y1 = Math.min(sp.bottom - 6, Math.max(...rs.map((r) => r.bottom)) + 28);
      return { x0, x1, y0, y1 };
    }, BADGE);
    const pts = [];
    for (let k = 0; k <= 8; k++) pts.push([box.x0 + (box.x1 - box.x0) * k / 8, box.y0]);
    for (let k = 1; k <= 8; k++) pts.push([box.x1, box.y0 + (box.y1 - box.y0) * k / 8]);
    for (let k = 1; k <= 8; k++) pts.push([box.x1 - (box.x1 - box.x0) * k / 8, box.y1]);
    for (let k = 1; k <= 8; k++) pts.push([box.x0, box.y1 - (box.y1 - box.y0) * k / 8]);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pts[0][0], y: pts[0][1] });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pts[0][0], y: pts[0][1], button: 'left', buttons: 1, clickCount: 1 });
    for (const [x, y] of pts.slice(1)) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 }); await delay(12); }
    // s1 (in the app, integration): the lasso held mid-drag, its live line beside it
    const liveLasso = await page.evaluate(() => ((document.querySelector('#chat-map .cst-lasso-label') || {}).innerText || '').replace(/\s+/g, ' '));
    step('s1 (in Ask): the live line while the lasso is held ("' + liveLasso + '")', /\d+ pages? · all in Fermentation/.test(liveLasso) && /let go to select/.test(liveLasso), liveLasso);
    await shot('s1-select-lasso');
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pts[0][0], y: pts[0][1], button: 'left', buttons: 0, clickCount: 1 });
    await until('the chip', () => !!document.getElementById('chat-sel'), null, 8000).catch(() => {});
    let ct = await chipText();
    const nSel = Number((/(\d+) pages? from the map/.exec(ct) || [])[1] || 0);
    step('★ CN-24: a real lasso in Select puts "N pages from the map" in the composer', nSel >= 6, ct);
    step('★ CN-24.7: the instruction is pre-filled and editable', await page.evaluate(() => document.getElementById('chat-input').value === 'How does this part relate to my question?'));
    await until('the plan\'s truth line', () => !!document.getElementById('chat-sel-fits-text') && !document.getElementById('chat-sel-ask').disabled, null, 15000).catch(() => {});
    ct = await chipText();
    const btn = await page.evaluate(() => { const b = document.getElementById('chat-sel-ask'); return b ? { text: b.innerText.replace(/\s+/g, ' '), cost: b.getAttribute('data-kit-cost'), disabled: b.disabled } : null; });
    step('★ T2 the truth line comes from the server\'s plan (read in full / in part / by title only)', /read in full|in part|by title only/.test(ct), ct);
    step('★ CN-24.8 the ONE priced button "Ask about N pages · ≈ $a–$b", priced from the plan', !!btn && !btn.disabled && new RegExp('Ask about ' + nSel + ' pages').test(btn.text) && /\$|free/.test(btn.cost || ''), JSON.stringify(btn));
    step('★ CN-24.11 the composer\'s line "Reads only the pages you selected · may refer to earlier answers in this conversation"', await page.evaluate(() => /Reads only the pages you selected · may refer to earlier answers in this conversation/.test((document.getElementById('chat-sel-line') || {}).innerText || '')));
    step('the icon Send gives way to the priced button (one send control)', await page.evaluate(() => getComputedStyle(document.getElementById('chat-send-btn')).display === 'none'));
    // Edit › and remove the oldest source, so the answer quotes a page outside the selection (CN-24.11)
    await press('#chat-sel [data-sel-edit]');
    await until('the list', () => !!document.getElementById('chat-sel-list'), null, 5000);
    const removed = await page.evaluate(() => { const li = [...document.querySelectorAll('#chat-sel-list li')].find((l) => /Haloth/.test(l.innerText)); if (!li) return false; li.querySelector('[data-sel-remove]').setAttribute('data-e2e-rm', '1'); return true; });
    if (removed) await press('[data-e2e-rm="1"]', 0, false);
    await until('the new plan', (n) => { const t = document.getElementById('chat-sel'); return t && new RegExp('^' + (n - 1) + ' pages? from the map').test(t.innerText.trim()) && !!document.getElementById('chat-sel-fits-text') && !document.getElementById('chat-sel-ask').disabled; }, nSel, 15000).catch(() => {});
    step('Edit › lists the selection; a page removed with a real press re-plans', removed && new RegExp('^' + (nSel - 1) + ' pages from the map').test(await chipText()), await chipText());
    await press('#chat-sel [data-sel-edit]');
    await shot('s2-selection-chip');
    // the press: the ask reads exactly the selection
    const beforeSel = await answers();
    await press('#chat-sel-ask');
    await waitAnswer(beforeSel, 'the selection ask');
    const s3 = await page.evaluate(() => {
      const last = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop();
      const q = [...document.querySelectorAll('.chat-msg-user')].pop();
      const rows = last ? [...last.querySelectorAll('[data-src-row]')].map((b) => (b.closest('tr') || b).innerText.replace(/\s+/g, ' ')) : [];
      return { head: last ? ((last.querySelector('.answer-sources-head') || {}).innerText || '').replace(/\s+/g, ' ') : '', rows, q: q ? q.innerText.replace(/\s+/g, ' ') : '' };
    });
    step('★ s3: the question wears its chip in the thread', /\d+ pages from the map/.test(s3.q), s3.q);
    step('★ CN-24.10: Sources\' head "N quoted · M selected, …"', /\d+ quoted(?: \(\d+ from the earlier answer[^)]*\))? · \d+ selected/i.test(s3.head), s3.head);
    step('★ T19 CN-24.11: the page quoted from the earlier answer says "from the earlier answer, not in your selection" (Simple)', s3.rows.some((r) => /Haloth/.test(r) && /from the earlier answer, not in your selection/.test(r)), JSON.stringify(s3.rows));
    step('★ the map\'s head "N selected · … · K quoted"', /\d+ selected · .* · \d+ quoted/.test(await band()), await band());
    step('CN-24.9: the chip stays for a follow-up', /pages from the map/.test(await chipText()));
    p = await pairs();
    step('★ T2 every badge of the selection answer has its Sources row', badgesMatchRows(p), JSON.stringify(p).slice(0, 300));
    await delay(300);
    const overlap = await page.evaluate(() => { const h = document.querySelector('#chat-map .chp-map-head'); const n = document.querySelector('#chat-map .cst-nav'); if (!h || !n) return null; const a = h.getBoundingClientRect(); const b = n.getBoundingClientRect(); return { headBottom: Math.round(a.bottom), navTop: Math.round(b.top) }; });
    step('★ E × F: the tool bar sits under Ask\'s band after the band grew a line (Move · Select never covered)', !!overlap && overlap.navTop >= overlap.headBottom, JSON.stringify(overlap));
    await shot('s3-answer-from-selection');
    // fix round B (B6): the selection answer's long side notes at three column widths
    { const FB = await import('./test-helpers/e2e-fixb.mjs'); await FB.runSplitNotes({ page, press, delay, step, key }); }
    // Esc on the map clears the selection (after the focus), ⌘Z brings it back
    await page.evaluate(() => document.querySelector('#chat-map .cst-space').focus());
    for (let k = 0; k < 4 && /pages from the map/.test(await chipText()); k++) { await key('Escape', 'Escape', 27); await delay(250); }
    step('★ Esc on the map clears the selection and the chip', !(await chipText()));
    await page.evaluate(() => document.querySelector('#chat-map .cst-space').focus());
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 4 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 4 });
    await until('the chip back', () => !!document.getElementById('chat-sel'), null, 5000).catch(() => {});
    step('⌘Z brings the selection (and the chip) back', /pages from the map/.test(await chipText()), await chipText());
    // the breadcrumb's "Whole brain" and the key 0 move only the camera: the chip stays
    if (await page.evaluate(() => !!document.querySelector('#chat-map [data-cst-crumb="brain"]'))) {
      await press('#chat-map [data-cst-crumb="brain"]');
      await delay(700);
      step('★ amendment §1: the breadcrumb\'s "Whole brain" keeps the selection and the chip', /pages from the map/.test(await chipText()), await chipText());
    } else {
      await page.evaluate(() => document.querySelector('#chat-map .cst-space').focus());
      await key('ArrowRight', 'ArrowRight', 39); await delay(800);
      const crumb = await page.evaluate(() => !!document.querySelector('#chat-map [data-cst-crumb="brain"]'));
      if (crumb) { await press('#chat-map [data-cst-crumb="brain"]'); await delay(700); }
      step('★ amendment §1: the breadcrumb\'s "Whole brain" keeps the selection and the chip', crumb && /pages from the map/.test(await chipText()), crumb ? await chipText() : 'no "Whole brain" crumb on screen');
    }
    await page.evaluate(() => document.querySelector('#chat-map .cst-space').focus());
    await key('0', 'Digit0', 48);
    await delay(700);
    step('★ amendment §1: the key 0 keeps the selection and the chip', /pages from the map/.test(await chipText()), await chipText());
    // Save ▾ (Amendment 6, ASK-2; was the band's Keep ▾ — "#chat-map-keep-btn"
    // retired by name): both shapes priced on their face, the default first
    await press('#chat-compile-btn');
    await until('Save ▾, priced', () => { const m = document.getElementById('chat-save-menu'); return m && !/Checking the cost/.test(m.innerText) && m.querySelectorAll('[data-save-shape][data-kit-cost]').length === 2; }, null, 15000).catch(() => {});
    const k1 = await page.evaluate(() => { const m = document.getElementById('chat-save-menu'); return m ? { text: m.innerText.replace(/\s+/g, ' '), first: (m.querySelector('[data-save-shape]') || {}).getAttribute ? m.querySelector('[data-save-shape]').getAttribute('data-save-shape') : '', prices: [...m.querySelectorAll('[data-save-shape]')].map((x) => x.getAttribute('data-kit-cost') || '') } : null; });
    step('★ k1 (Save ▾): with a selection question the research page is the default "Save to Fermentation", the whole conversation one choice away, each priced on its face; Save this view and Copy free',
      !!k1 && k1.first === 'research-page' && /Save to Fermentation/.test(k1.text) && /Save the whole conversation/.test(k1.text) && k1.prices.length === 2 && k1.prices.every((x) => /\$|free/.test(x)) && (k1.text.match(/free/g) || []).length >= 2, JSON.stringify(k1));
    await shot('k1-keep-menu');
    // Copy as Markdown: free, here
    await press('#chat-keep-copy');
    await until('copied', () => /Copied to the clipboard|Could not copy/.test((document.getElementById('chat-save-outcome') || {}).innerText || ''), null, 5000).catch(() => {});
    const clip = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch { return null; } });
    step('★ CN-26.3 Copy as Markdown: questions, answers and sources as [[links]], the selection as a list', clip === null
      ? await page.evaluate(() => /Copied to the clipboard/.test(document.getElementById('chat-save-outcome').innerText))
      : (/\[\[notes-on-wild-miso\]\]/.test(clip) && /## Selection/.test(clip)), clip === null ? 'clipboard not readable here' : clip.slice(0, 200));
    // Save this view (T17 is checked after a reload, below)
    const selBefore = await chipText();
    await press('#chat-keep-view');
    await until('the view saved', () => /View saved with this conversation/.test((document.getElementById('chat-save-outcome') || {}).innerText || ''), null, 8000).catch(() => {});
    step('★ CN-26.2 Save this view: saved with the conversation (PUT …/views), free', await page.evaluate(() => /View saved with this conversation/.test((document.getElementById('chat-save-outcome') || {}).innerText || '')));
    // the research page (k2): Save to Fermentation through the EXISTING compile, no confirm
    await press('#chat-save-menu [data-save-shape="research-page"]');
    await until('the research page\'s card', () => !!document.querySelector('[data-keep-card]'), null, 40000).catch(() => {});
    const k2a = await page.evaluate(() => { const c = document.querySelector('[data-keep-card]'); return c ? c.innerText.replace(/\s+/g, ' ') : ''; });
    step('★ k2: "Saved to Fermentation in Your brain · 1 page · cost $x", its links said, no file path in Simple', /Saved to Fermentation in Your brain · \d+ pages? · cost/.test(k2a) && /Links/.test(k2a) && !/\.md\b/.test(k2a), k2a);
    step('★ §6 Q3: "joins the map in a moment" until the map holds it', /joins the map in a moment|on the map now/.test(k2a), k2a);
    await until('on the map now', () => /on the map now/.test((document.querySelector('[data-keep-card]') || {}).innerText || ''), null, 30000).catch(() => {});
    const k2b = await page.evaluate(() => { const c = document.querySelector('[data-keep-card]'); return c ? c.innerText.replace(/\s+/g, ' ') : ''; });
    step('★ §6 Q3: then "on the map now", when the stage holds the page', /on the map now/.test(k2b), k2b);
    await page.evaluate(() => { const c = document.querySelector('[data-keep-card]'); if (c) c.scrollIntoView({ block: 'center' }); });
    await shot('k2-research-saved');
    // T17 e2e: reload, the same chat, restore the view
    await page.evaluate(() => location.reload());
    await until('Ask', () => !!document.getElementById('chat-input'), null, 30000);
    await delay(1500);
    if (!(await page.evaluate(() => document.querySelectorAll('.chat-msg-assistant').length >= 2))) {
      await press('.chat-conv-pane [data-conv-select]', 0).catch(() => {});
      await delay(1500);
    }
    if (!(await page.evaluate(() => !!document.getElementById('chat-map')))) await press('#chat-map-btn');
    await until('the map', () => !!document.querySelector('#chat-map .cst-names span'), null, 20000).catch(() => {});
    if (await page.evaluate(() => !!document.getElementById('chat-sel'))) await press('#chat-sel [data-sel-clear]');
    await press('#chat-compile-btn');
    await until('the saved view in the menu', () => !!document.querySelector('[data-keep-restore]'), null, 8000).catch(() => {});
    if (await page.evaluate(() => !!document.querySelector('[data-keep-restore]'))) await press('[data-keep-restore]', 'last');
    await until('the chip back', () => !!document.getElementById('chat-sel'), null, 8000).catch(() => {});
    const selAfter = await chipText();
    const nB = (/(\d+) pages? from the map/.exec(selBefore) || [])[1];
    step('★ T17 e2e: after a reload, the saved view restores the same selection', !!nB && new RegExp('^' + nB + ' pages? from the map').test(selAfter), selBefore.slice(0, 40) + ' → ' + selAfter.slice(0, 40));
    step('★ T17 e2e: and the map rings the same number', new RegExp('^' + nB + ' selected').test(await selCount()), await selCount());
    // the card's "Ask about this page ›" is FREE: a page focused from the keyboard, then its card's Ask pressed
    const nAns = await answers();
    // a page of THIS chat's domain (a page elsewhere is said by the chip as "not read · Ask in ‹domain› ›")
    const cardUp = () => page.evaluate(() => { const c = document.querySelector('#chat-map .cst-selcard'); return !!c && !c.hidden && !!c.querySelector('[data-cst-act="sel-ask"]') && /Fermentation/.test(c.innerText); });
    for (let k = 0; k < 10 && !(await cardUp()); k++) {
      // the keyboard walk: at the whole brain an arrow reaches a domain (Enter goes into it), inside one it reaches a page
      await page.evaluate(() => document.querySelector('#chat-map .cst-space').focus());
      await key('ArrowRight', 'ArrowRight', 39); await delay(500);
      if (!(await cardUp()) && await page.evaluate(() => { const c = document.querySelector('#chat-map .cst-selcard'); return !c || c.hidden; })) { await key('Enter', 'Enter', 13); await delay(1800); }
    }
    await until('the focus card', () => { const c = document.querySelector('#chat-map .cst-selcard'); return c && !c.hidden && !!c.querySelector('[data-cst-act="sel-ask"]'); }, null, 5000).catch(() => {});
    if (await cardUp()) {
      await press('#chat-map .cst-selcard [data-cst-act="sel-ask"]');
      await delay(600);
      step('★ owner Q1: the card\'s "Ask about this page ›" selects that page and focuses the composer — free, nothing sent',
        /^1 page from the map/.test(await chipText()) && await page.evaluate(() => document.activeElement && document.activeElement.id === 'chat-input') && (await answers()) === nAns, await chipText());
      // the view's selection again, for what follows
      await press('#chat-compile-btn');
      await until('the saved view', () => !!document.querySelector('[data-keep-restore]'), null, 8000).catch(() => {});
      if (await page.evaluate(() => !!document.querySelector('[data-keep-restore]'))) await press('[data-keep-restore]', 'last');
      await delay(800);
    } else step('★ owner Q1: the card\'s "Ask about this page ›" selects that page and focuses the composer — free, nothing sent', false, 'no focus card with Ask about this page');
    // Clear the map clears the chip; T18: Show on the map on the pinned answer brings its selection back
    await press('#chat-map-clear');
    await delay(500);
    step('★ amendment §1: "Clear the map" clears the selection and the chip', !(await chipText()) && !/^\d+ selected/.test(await selCount()), await selCount());
    const pinnedIdx = await page.evaluate(() => {
      const msgs = [...document.querySelectorAll('#chat-thread > *')];
      for (let k = 1; k < msgs.length; k++) if (/pages from the map/.test(msgs[k - 1].innerText || '') && msgs[k].hasAttribute('data-msg-index')) return msgs[k].getAttribute('data-msg-index');
      return null;
    });
    if (pinnedIdx) {
      await press('[data-msg-index="' + pinnedIdx + '"] [data-ans-map]');
      await until('the chip from the answer', () => !!document.getElementById('chat-sel'), null, 8000).catch(() => {});
      step('★ T18: Show on the map on a pinned answer restores its selection', /pages from the map/.test(await chipText()), await chipText());
    } else step('★ T18: Show on the map on a pinned answer restores its selection', false, 'no pinned answer found on screen');
    // the chip's ✕
    if (await page.evaluate(() => !!document.getElementById('chat-sel'))) await press('#chat-sel [data-sel-clear]');
    await delay(300);
    step('★ the chip\'s ✕ clears the selection and the chip', !(await chipText()) && !/^\d+ selected/.test(await selCount()), await selCount());

    // ── integration: l1 · l2 · l3 IN Ask (the stage mounted with head:false
    // under Ask's ONE band), and the ONE world's mirror ──────────────────────
    const lyOpen = () => page.evaluate(() => { const p = document.querySelector('#chat-map .cst-layers'); return !!p && !p.hidden; });
    await hideChrome(); // the same layout for both readings, --shots or not (A7)
    // fix round B (B1): a stage that grew (the banner hidden) is fitted again once it holds still
    // (stage.js refitAfterResize: 350 ms, then one 450 ms move) — the reading waits for that move to end
    await delay(1500);
    const badgesNow = () => page.evaluate(() => [...document.querySelectorAll('#chat-map .cst-badge')].filter((b) => !b.hidden).map((b) => { const r = b.getBoundingClientRect(); return [b.dataset.n, Math.round(r.left), Math.round(r.top)].join(':'); }).join('|'));
    const nBadges = await badgesNow();
    const chromeNow = () => page.evaluate(() => { const r = (sel) => { const e = document.querySelector(sel); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.left), Math.round(b.right)].join(','); }; return { head: r('#chat-map .chp-map-head'), space: r('#chat-map .cst-space'), nav: r('#chat-map .cst-nav'), legend: r('#chat-map .cst-legend'), inset: r('#chat-map .cst-inset'), rows: document.querySelectorAll('#chat-map .cst-lg-row').length,
      moves: (document.querySelector('#chat-map .cst') || {}).getAttribute ? document.querySelector('#chat-map .cst').getAttribute('data-moves') : null }; });
    const chrome0 = await chromeNow();
    await press('#chat-map .cst-tools [data-cst-act="layers"]');
    await until('the Layers panel', () => { const p = document.querySelector('#chat-map .cst-layers'); return !!p && !p.hidden; }, null, 5000).catch(() => {});
    const lyText = await page.evaluate(() => ((document.querySelector('#chat-map .cst-layers') || {}).innerText || '').replace(/\s+/g, ' '));
    // Amendment 7, RETIRED by name: l1's "Research view" / "Everything view" words and "the locked 'Always shown' switch (not-allowed)" —
    // three fixed tabs, and the always-shown FACT line (no control at all)
    step('l1 (in Ask): the Layers panel opens from the tool bar with the three fixed tabs, the always-shown fact line and every layer', (await lyOpen()) && /Research/.test(lyText) && /Everything/.test(lyText) && /Custom/.test(lyText) && /Always shown: quoted pages and your selection/.test(lyText) && /Nothing links here/.test(lyText) && /Added recently/.test(lyText), lyText.slice(0, 240));
    step('l1: "Always shown" is a FACT line — no switch, no disabled control, nothing that reads as broken (MAP-8)', await page.evaluate(() => { const r = document.querySelector('#chat-map [data-cst-row="always"]'); return !!r && !r.querySelector('button, [role="switch"], .cur-switch'); }));
    const readN = await page.evaluate(() => { const r = document.querySelector('#chat-map [data-cst-row="read"] .cst-ly-chip'); return r ? Number((r.innerText.match(/\d+/) || [])[0]) : NaN; });
    step('★ E × F: the answer\'s read pages reach the stage — "Read, not quoted" counts them (Ask hands {domain, path} refs to stage.read)', readN > 0, String(readN));
    await shot('l1-layers-panel');
    await shot('l2-research');
    await press('#chat-map .cst-layers [data-kit-seg="everything"]');
    await until('the facts read', () => { const p = document.querySelector('#chat-map .cst-layers'); return !!p && !/Reading the pages/.test(p.innerText) && !!p.querySelector('[data-cst-row="recent"] .cst-ly-chip'); }, null, 15000).catch(() => {});
    await delay(900);
    await shot('l2-everything');
    const evText = await page.evaluate(() => ((document.querySelector('#chat-map .cst-layers') || {}).innerText || '').replace(/\s+/g, ' '));
    await press('#chat-map .cst-tools [data-cst-act="layers"]');
    await delay(700);
    const chrome1 = await chromeNow();
    step('★ l2 (in Ask): Everything keeps every number in the same place (Research → Everything, panel closed)', nBadges.length > 0 && (await badgesNow()) === nBadges, nBadges.slice(0, 120) + ' → ' + (await badgesNow()).slice(0, 120) + ' | chrome ' + JSON.stringify(chrome0) + ' → ' + JSON.stringify(chrome1));
    // A7 (CN-19): ONE reframe at settle — the legend gaining its second line (and the inset lifting over it) is no camera move
    step('★ l2 / CN-19: no camera move after the settle while the legend gains its second line (data-moves unchanged, the stage the same size)', chrome0.rows === 1 && chrome1.rows === 2 && chrome0.moves != null && chrome1.moves === chrome0.moves && chrome1.space === chrome0.space, JSON.stringify({ chrome0, chrome1 }));
    step('★ D × E: the Everything view\'s counts come from the real facts route (Added recently\'s chip "Select the N pages", the undated line in the foot)', /Select the \d+ pages?/.test(await page.evaluate(() => { const c = document.querySelector('#chat-map [data-cst-row="recent"] .cst-ly-chip'); return c ? c.getAttribute('aria-label') : ''; })) && !/Reading the pages/.test(evText), evText.slice(0, 300));
    // l3: the whole brain with Added recently on (Everything carries it): a count under each domain's name
    // (as the mockup: the answer leaves the map with "Clear the map", the camera at the whole brain)
    await press('#chat-map-clear');
    await delay(2600);
    const names = await page.evaluate(() => [...document.querySelectorAll('#chat-map .cst-name')].map((e) => e.innerText.replace(/\s+/g, ' ')));
    step('★ l3 (in Ask): every domain\'s name at the whole brain says "✓ N added this week" or "none added this week" (the read-only copy included)', names.length >= 7 && names.every((t) => /added this week/.test(t)), JSON.stringify(names));
    await shot('l3-added-recently-whole-brain');
    // the mirror of the ONE world: on the map, its facts all undated (never a file time), and no write lands in it
    const mir = world.mirror && world.mirror.slug;
    const mf = mir ? await (await fetch(origin + '/api/constellation/' + mir + '/facts')).json() : null;
    step('★ ONE world: the read-only read-only copy is a domain of the map; its facts have no created date (none in its pages, never a file time)', !!mir && names.some((t) => /Cellar Circle/i.test(t)) && !!mf && Object.keys(mf.created || {}).length === 0 && (Array.isArray(mf.undated) ? mf.undated.length : mf.undated || 0) > 0, JSON.stringify(mf && { created: Object.keys(mf.created || {}).length, undated: mf.undated && (mf.undated.length ?? mf.undated) }));
    const mirConv = mir ? await fetch(origin + '/api/chat/' + mir + '/00000000-0000-4000-8000-000000000000/views', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ views: [] }) }) : null;
    step('★ ONE world: Save this view never writes into the read-only copy (409 read-only, or 404 for no such chat)', !!mirConv && (mirConv.status === 409 || mirConv.status === 404), mirConv && mirConv.status);
    // back to Research (this computer's layers) for the sections that follow
    await press('#chat-map .cst-tools [data-cst-act="layers"]');
    await until('the panel', () => { const p = document.querySelector('#chat-map .cst-layers'); return !!p && !p.hidden; }, null, 5000).catch(() => {});
    await press('#chat-map .cst-layers [data-kit-seg="research"]');
    await press('#chat-map .cst-tools [data-cst-act="layers"]');
    await delay(400);
  }

  // ── 8b. Amendment 7 (package K): the Layers panel, the map head and the pressed faces ──
  {
    const { runLayersChecks } = await import('./test-helpers/e2e-layers-k.mjs');
    await runLayersChecks({ page, press, until, delay, key, step, shot, ask, KOJI, outDir: SHOTS });
  }

  // ── 8c. Fix round B (B1 in Ask, B6 at 375, B7 the phone) ────────────────
  {
    const FB = await import('./test-helpers/e2e-fixb.mjs');
    await FB.runEnd({ page, press, until, delay, key, step, shot, ask, KOJI, decodePng });
  }

  // ── 8d. A recent ask answered with markdown links (2026-12-08) ──────────
  // The owner's report: "15 pages read, 0 quoted", nothing numbered or lit.
  // A link to a page READ for the answer is a citation: Sources number the
  // three, the map draws the same three numbers, fitted, and the band, the
  // read row and the drawer count the same pages.
  {
    // a new chat: the list folds away while the map is open, so close it, start one, open it again
    await page.setViewport(1440, 900, 1);
    await delay(400);
    if (await page.evaluate(() => !!document.getElementById('chat-map'))) {
      await press('#chat-map-close');
      await until('closed', () => !document.getElementById('chat-map'), null, 5000);
    }
    await press('#chat-new-btn');
    await until('the empty state', () => !!document.getElementById('chat-empty-lede'));
    await press('#chat-map-btn');
    await until('the map\'s pages', () => !!document.querySelector('#chat-map .cst') && !document.querySelector('#chat-map .cst-canvas[hidden]') && !!document.querySelector('#chat-map .cst-names span'), null, 20000);
    ingestFiveSources();
    RECENT_LINKS = recentLinks();
    writeAnswers();
    step('the world has five ingested Fermentation sources, and the app\'s own selection names the three the answer links', RECENT_LINKS.length === 3, JSON.stringify(RECENT_LINKS));
    await ask(RECENT_Q);
    await until('the map with numbers', (B) => document.querySelectorAll(B).length > 0, BADGE, 20000);
    let last = -1;
    for (let i = 0; i < 40; i++) { const m = await page.evaluate(() => Number(document.querySelector('#chat-map .cst').getAttribute('data-moves') || 0)); if (m === last && i > 3) break; last = m; await delay(300); }
    const pr = await pairs(false);
    const want = RECENT_LINKS.map((l) => l.title);
    step('★ recent ask with markdown links: Sources number the three linked articles in order', pr.rows.length === 3 && pr.rows.every((r, i) => r.n === i + 1 && r.title === want[i]), JSON.stringify({ rows: pr.rows, want }));
    step('★ the map draws the SAME three numbers with the same titles, none held at an edge (fitted)', pr.badges.length === 3 && badgesMatchRows(pr) && pr.badges.every((b) => !b.hidden && !b.edge), JSON.stringify(pr.badges));
    const inline = await page.evaluate(() => { const m = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop(); return { n: m.querySelectorAll('.chat-msg-text button.chat-cite-n, button.chat-cite-n').length, raw: /\]\(summaries\//.test(m.innerText) }; });
    step('the three links became numbered markers in the text (no raw "](summaries/" left)', inline.n >= 3 && !inline.raw, JSON.stringify(inline));
    const rb = await band();
    const rm = /(\d+) pages? read, (\d+) quoted/.exec(rb);
    const head = await page.evaluate(() => { const s2 = [...document.querySelectorAll('.answer-sources')].pop(); return s2 ? s2.innerText.replace(/\s+/g, ' ') : ''; });
    const rowM = /(\d+) of the (\d+) pages read, not quoted/.exec(head);
    // RETIRED by name (fix round V): "★ one count: the band 'N pages read, 3 quoted', Sources '3 quoted', the read row
    // 'N−3 of the N pages read, not quoted'" and "★ the drawer: 'Of the N pages read: 3 quoted · N−3 not quoted'" — they
    // assumed the retired recent intent, which read many pages and quoted three. Plan-then-read reads and quotes THE chosen
    // pages, so the row may say nothing "not quoted" at all. The pin is now the ARITHMETIC in the Sources' unit:
    // read = quoted + not quoted, the same N in the band, the read row and the drawer, with or without an unquoted page.
    const readTxt = await page.evaluate(() => { const m = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop(); const r = m && m.querySelector('[data-ans-read]'); return r ? r.innerText.replace(/\s+/g, ' ') : ''; });
    const rowM2 = /(\d+) of the (\d+) pages? read, not quoted/.exec(readTxt);
    const N = rm ? Number(rm[1]) : -1; const Q = rm ? Number(rm[2]) : -1;
    const notQ = rowM2 ? Number(rowM2[1]) : 0;
    step('★ one count (planned read): the band "N pages read, 3 quoted", Sources "3 quoted"; the read row says "K of the N pages read, not quoted" with K = N − 3, or nothing unquoted when N = 3',
      !!rm && Q === 3 && /Cited pages · 3 quoted/.test(head) && (rowM2 ? Number(rowM2[2]) === N && notQ === N - 3 : N === 3 && !/not quoted/.test(readTxt)), JSON.stringify({ band: rb, head: head.slice(0, 160), row: readTxt.slice(0, 120) }));
    // the drawer, opened with a REAL press on the read row: it keeps the list and counts the same
    await press('[data-ans-read] [id^="ans-read-"]:not([id^="ans-read-p-"])', 'last');
    await delay(600);
    const dr = await page.evaluate(() => { const r = document.getElementById('reader-root') || document.body; return r.innerText.replace(/\s+/g, ' '); });
    const dm = /OF THE (\d+) PAGES? READ: (\d+) QUOTED[^·]*(?:· (\d+) NOT QUOTED)?/i.exec(dr);
    step('★ the drawer adds up in the same unit: read N = quoted 3 + not quoted (N − 3), the same N as the band and the row; it lists them (never "did not keep the list")',
      !!dm && !!rm && Number(dm[1]) === N && Number(dm[2]) === 3 && N === 3 + Number(dm[3] || 0) && !/did not keep the list/.test(dr), JSON.stringify({ dm: dm && dm.slice(1), band: rm && rm.slice(1) }));
    await key('Escape', 'Escape', 27);
    await delay(400);
  }

  // ── 9. Settings › General (c7): "Map beside Ask"; Off ──────────────────
  await page.evaluate(() => { localStorage.setItem('curator-next-view', 'settings'); location.reload(); });
  await until('Settings › General', () => !!document.getElementById('stg-map-host') && !!document.querySelector('#stg-map-host [data-kit-seg="auto"]'), null, 30000);
  await delay(600);
  const sect = await page.evaluate(() => document.getElementById('stg-map').innerText.replace(/\s+/g, ' '));
  step('Settings › General has "Map beside Ask": Auto · Full · Light · Off, and one line for the chosen one (v4.21.0: the others are in its ⓘ)', /Map beside Ask/i.test(sect) && /Auto/.test(sect) && /Full/.test(sect) && /Light/.test(sect) && /Off/.test(sect) && /steps down by itself when it stays slow/.test(sect), sect.slice(0, 300));
  step('one line says what Auto does on this computer', /Auto is drawing it .* on this computer|Auto draws the full map while this computer keeps up/.test(sect), sect.slice(0, 300));
  await page.evaluate(() => document.getElementById('stg-map').scrollIntoView({ block: 'start' }));
  await shot('c7-setting');
  // F3: the Light level's resting network, on the real Ask page (the one world)
  await press('#stg-map-host [data-kit-seg="light"]');
  await until('Light saved', () => /Light (chosen|on this computer)/.test(document.getElementById('stg-map-host').innerText), null, 8000);
  await page.evaluate(() => { localStorage.setItem('curator-next-view', 'chat'); location.reload(); });
  await until('Ask', () => !!document.getElementById('chat-input'), null, 30000);
  if (!(await page.evaluate(() => !!document.getElementById('chat-map')))) await press('#chat-map-btn');
  await until('the map', () => !!document.querySelector('#chat-map .cst-names span'), null, 20000);
  if (await page.evaluate(() => !!document.getElementById('chat-map-clear'))) await press('#chat-map-clear');
  await delay(10000);
  step('F3: the map draws Light (the setting)', await page.evaluate(() => document.querySelector('#chat-map .cst').getAttribute('data-tier') === 'light'));
  await shot('c13-light-tier-resting');
  await page.evaluate(() => { localStorage.setItem('curator-next-view', 'settings'); location.reload(); });
  await until('Settings › General', () => !!document.getElementById('stg-map-host') && !!document.querySelector('#stg-map-host [data-kit-seg="auto"]'), null, 30000);
  await delay(600);
  await press('#stg-map-host [data-kit-seg="off"]');
  await until('Off saved', () => /Off on this computer/.test(document.getElementById('stg-map-host').innerText), null, 8000);
  const saved = await page.evaluate(async () => (await (await fetch('/api/config/constellation')).json()).mode);
  step('★ pressing Off saves it on this computer (the real route)', saved === 'off', saved);
  await page.evaluate(() => { localStorage.setItem('curator-next-view', 'chat'); location.reload(); });
  await until('Ask', () => !!document.getElementById('chat-input'), null, 30000);
  await delay(1200);
  step('★ Off: Ask has no Map button', await page.evaluate(() => !document.getElementById('chat-map-btn')));
  step('★ gate 4: Off says "Map is off · Turn on in Settings" where the button was', await page.evaluate(() => { const o = document.getElementById('chat-map-off'); return !!o && /Map is off/.test(o.innerText) && /Turn on in Settings/.test(o.innerText); }));
  await press('.chat-conv-pane [data-conv-select]', 0).catch(() => {});
  await delay(800);
  const offHead = await page.evaluate(() => { const s = [...document.querySelectorAll('.answer-sources')].pop(); return s ? s.innerText : ''; });
  step('★ T2 + gate 1 Off: Sources are there with the SAME head as with the map, and no map words', /Cited pages · \d+ quoted/i.test(offHead) && !/Show this answer on the map|stands alone|not linked/i.test(offHead), offHead.slice(0, 160));
  await page.evaluate(() => { const s2 = [...document.querySelectorAll('.answer-sources')].pop(); if (s2) s2.scrollIntoView({ block: 'center' }); });
  // Amendment 6: retired by name — "★ gate a: Off, "Map is off · Turn on in
  // Settings" is on screen by the Sources" (`after` is retired). Re-pointed:
  // it is in Ask's sticky head (always on screen) and Sources' ⓘ says it.
  step('★ Off: "Map is off · Turn on in Settings" is in Ask\'s sticky head (on screen at any scroll)', await page.evaluate(() => { const o = document.getElementById('chat-map-off'); if (!o) return false; const r = o.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; }));
  await shot('c8-off');

  step('no call reached any host but the stub', !readFileSync(stubLog, 'utf8').includes('blocked'));
  step('no page error in the browser', page.consoleErrors.filter((e) => !/favicon|ERR_ABORTED/.test(e)).length === 0, page.consoleErrors.join(' | ').slice(0, 400));
} catch (err) {
  step('the run finished', false, err && err.stack ? err.stack : String(err));
  console.log(serverLog.slice(-1500));
} finally {
  try { if (conn) conn.close(); } catch { /* */ }
  try { if (browser) await browser.close(); } catch { /* */ }
  child.kill();
  if (!KEEP) rmSync(base, { recursive: true, force: true });
  else console.log('kept: ' + base);
}
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-constellation: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
