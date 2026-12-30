#!/usr/bin/env node
/**
 * e2e-chat.mjs — Chat on the kit (phase 4, CONTRACT-chat-v4), DRIVEN IN A
 * REAL BROWSER (LIVE_LOCAL).
 *
 * Starts the app on a free port against an ISOLATED world (scripts/demo-domain.mjs,
 * its own user-data and domains dirs, a FAKE HOME, CURATOR_NO_OPEN) with the
 * model STUBBED (scripts/test-helpers/chat-model-stub.mjs): every model call
 * is answered locally — no provider call and no spend is possible — and the
 * stub's refusal log is asserted empty. Then, the way a person does it:
 *
 *   · the empty state (one sentence, an example that fills the box); ask, the
 *     answer STREAMS, numbered citations, the cited pages as chips by title,
 *     the action row (Copy · Ask again… · Show on the map · What it read ›)
 *     with the cost; focus stays in the composer;
 *   · (Ask answer redesign, package H) REAL presses on the answer body: Copy
 *     (its outcome is said), Ask again… (the dialog prices each model per
 *     answer), Show on the map (it becomes PRESSED), a cited page (the reader
 *     opens), "What it read ›" (the drawer opens; Esc returns focus to it);
 *   · a source opens in the reader; Esc closes it and focus is not on <body>;
 *   · Save ▾ shows its price on its face (nothing is spent opening it), then a
 *     run against the stub: the button answers, a progress card (ring, phase,
 *     clock) sits in the thread, and the outcome replaces it in place with
 *     every message node kept (the owner's "blink", 2026-12-01);
 *   · a forced cut-off (MAX_TOKENS), a fallback and a provider error, each
 *     said;
 *   · search the chats; delete a chat through its confirm;
 *   · Options: the model, Short · Balanced · Long and the project, opened by one
 *     button that says what is not at its default; the list's filter and Select
 *     behind one button; the Pro switch changes nothing on this page;
 *   · 375 px with Options shut and open (no sideways scroll), both themes.
 *
 * EVERY PRESS THAT STANDS FOR A USER'S CLICK IS A REAL POINTER (v4.5.0 fix
 * round, audit B1): `press()` scrolls the control into view, HIT-TESTS its
 * centre (document.elementFromPoint must be the control or inside it) and
 * dispatches CDP mouse events at that coordinate (scripts/visual/cdp.js
 * CdpPage.click). A control covered by an overlay fails the press, the way it
 * fails for a person. `el.click()` never hit-tests — it passed with every
 * press in an answer dead (a copy button's ::before covered the message).
 *
 *   node scripts/e2e-chat.mjs [--shots <dir>] [--keep]
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 220) : '')); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}
if (!findBrowser()) {
  console.log('⊘ e2e-chat: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── the isolated world ─────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-chat-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', new Date().toISOString(), '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
});
// "Plan, then read": a domain of 60 source summaries (more than 50 pages), so an
// Ask there first chooses the pages (two priced calls); the demo domains are
// small and read whole (one call). Synthetic prose, no personal data.
{
  const big = path.join(ws.domains, 'archive-big');
  for (const d of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(big, 'wiki', d), { recursive: true });
  mkdirSync(path.join(big, 'raw'), { recursive: true });
  mkdirSync(path.join(big, 'conversations'), { recursive: true });
  writeFileSync(path.join(big, 'CLAUDE.md'), '# Archive\n\nA synthetic archive of reading notes for the e2e suite.\n');
  writeFileSync(path.join(big, 'wiki', 'log.md'), '# Log\n');
  const rows = [];
  for (let i = 0; i < 60; i++) {
    const n = String(i).padStart(3, '0');
    const date = new Date(Date.UTC(2026, 10, 30) - i * 86400000).toISOString().slice(0, 10);
    writeFileSync(path.join(big, 'wiki', 'summaries', 'archive-note-' + n + '.md'),
      '---\ntype: summary\nsource: Archive note ' + n + ' (synthetic)\ndate: ' + date + '\ntags: [archive, type/summary]\ncreated: ' + date + '\n---\n# Archive note ' + n + '\n\n## Summary\nReading note number ' + i + ' of the synthetic archive: ' +
      'a short account of one imaginary source, written for the e2e suite.\n\n## Key Points\n- Point one of note ' + n + '.\n- Point two of note ' + n + '.\n');
    rows.push('- [[archive-note-' + n + ']] — Archive note ' + n);
  }
  writeFileSync(path.join(big, 'wiki', 'index.md'), '# Index\n\n## Summaries\n' + rows.join('\n') + '\n');
}
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains,
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });
const stubLog = path.join(base, 'stub.log');
writeFileSync(stubLog, '');
// Robin's bug (integration): ONE long answer, asked by "LONGREAD", streamed in
// ~90-character pieces (about ten seconds), so a reader can scroll away mid-stream.
const LONG_PARA = 'The **Analytical Engine** was designed to read its program from punched cards [source: entities/analytical-engine.md], ' +
  'a technique borrowed from the Jacquard loom [source: concepts/punched-card.md]; a century later **ENIAC** computed with ' +
  'decimal counters at electronic speed [source: entities/eniac.md]. Each step kept what the one before had learned.\n\n';
// fix round A (F4): one answer that quotes 19 pages, so its Sources end in the
// fold "and N more quoted pages" — a control the reader presses AT THE END of the thread
const FOLD_CONCEPTS = ['algorithm', 'binary-arithmetic', 'compiler', 'computability', 'general-purpose-computer', 'punched-card', 'stored-program-computer', 'turing-machine'];
const FOLD_ENTITIES = ['ada-lovelace', 'alan-turing', 'analytical-engine', 'charles-babbage', 'colossus', 'difference-engine', 'eniac', 'grace-hopper', 'harvard-mark-i', 'john-von-neumann', 'konrad-zuse'];
const FOLDY = FOLD_ENTITIES.map((p, i) => 'Fact ' + i + ' is here [source: entities/' + p + '.md].').join(' ') + ' ' + FOLD_CONCEPTS.map((p, i) => 'Idea ' + i + ' [source: concepts/' + p + '.md].').join(' ');
const answersFile = path.join(base, 'answers.json');
writeFileSync(answersFile, JSON.stringify([{ match: 'LONGREAD', answer: LONG_PARA.repeat(10) }, { match: 'FOLDY', answer: FOLDY },
  { match: 'ARCHIVEQ', answer: 'The newest archive notes are the first three the cards list; each is a short reading note.' }]));

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData,
  CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home, CHAT_STUB_LOG: stubLog, CHAT_STUB_ANSWERS: answersFile });
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/chat-model-stub.mjs'), path.join(REPO, 'src', 'server.js')],
  { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

let browser = null;
let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1360, 1000, 1);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await page.navigate(origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'chat'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    localStorage.setItem('curator-next-chat-domain', 'early-computing');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); });
  await page.navigate(origin);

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
  const setTheme = async (theme) => {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    await page.evaluate((t) => { localStorage.setItem('curator-next-theme', t); document.documentElement.setAttribute('data-theme', t); }, theme);
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    await page.evaluate(() => document.querySelectorAll('#model-retirement-banner, .cur-toast, [data-toast]').forEach((t) => { t.style.display = 'none'; }));
    await delay(250);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  const key = async (k, code, keyCode) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode });
  };
  // ── THE REAL POINTER ──────────────────────────────────────────────────
  // `which` is an index into querySelectorAll(sel), or 'last'. Returns the
  // hit-test record; THROWS when the control is missing, has no box, or its
  // centre is covered by something else (the press a person makes would land
  // elsewhere, so the test must not pretend it landed).
  const hitTest = (sel, which = 0) => page.evaluate((s, w) => {
    const all = [...document.querySelectorAll(s)];
    const el = w === 'last' ? all[all.length - 1] : all[w];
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
  const typeText = async (text) => { await page.send('Input.insertText', { text }); };
  const notBody = () => page.evaluate(() => !!document.activeElement && document.activeElement !== document.body);
  const activeId = () => page.evaluate(() => (document.activeElement ? document.activeElement.id || document.activeElement.className || document.activeElement.tagName : null));
  const noSideways = () => page.evaluate(() => {
    const m = document.querySelector('main.main') || document.scrollingElement;
    return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
  });
  const toBottom = () => page.evaluate(() => { const m = document.querySelector('main.main') || document.scrollingElement; m.scrollTop = m.scrollHeight; });
  const toTop = () => page.evaluate(() => { const m = document.querySelector('main.main') || document.scrollingElement; m.scrollTop = 0; });
  const answers = () => page.evaluate(() => document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length);
  const ask = async (text) => {
    const before = await answers();
    await press('#chat-input');
    await page.evaluate(() => { const ta = document.getElementById('chat-input'); ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); });
    await typeText(text);
    await press('#chat-send-btn');
    let sawStream = false;
    const t0 = Date.now();
    for (;;) {
      const s = await page.evaluate(() => ({ live: !!document.querySelector('.chat-msg-thinking #chat-stream-answer, .chat-msg-thinking .chat-stream'), sending: !!document.querySelector('#chat-send-btn[data-send-stop]') }));
      if (s.live) sawStream = true;
      if (!s.sending && (await answers()) > before) break;
      if (Date.now() - t0 > 30000) throw new Error('timed out waiting for the answer to "' + text + '"');
      await delay(60);
    }
    await delay(400);
    return { sawStream };
  };
  const setPro = async (on) => {
    await page.evaluate(async (v) => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v ? 'pro' : 'simple' }) }); }, on);
    await page.evaluate(() => location.reload());
    await until('the page after a mode change', (want) => document.documentElement.getAttribute('data-pro') === want && !!document.getElementById('chat-input'), on ? 'on' : 'off', 30000);
    await delay(800);
  };

  // ★ THE B1 TEST. On the LAST answer: a source chip, a numbered citation,
  // the cost disclosure and Ask again, each hit-tested and pressed with the
  // mouse, and each must DO its thing (the reader opens, the cost panel
  // opens, the Ask again dialog opens). Before the fix every one was covered
  // by the copy button's ::before.
  async function realPointerAnswer(mode) {
    const last = '.chat-msg-assistant:not(.chat-msg-thinking):not(.chat-msg-error)';
    const lastIdx = await page.evaluate((s) => document.querySelectorAll(s).length - 1, last);
    const inLast = (sel) => page.evaluate((s, l, i) => {
      const m = document.querySelectorAll(l)[i];
      const all = [...document.querySelectorAll(s)];
      const own = all.findIndex((x) => m && m.contains(x));
      return own;
    }, sel, last, lastIdx);
    const tryPress = async (label, sel, check, undo) => {
      const i = await inLast(sel);
      if (i < 0) { step(mode + ': ' + label + ' is on the answer', false, sel); return; }
      const h = await hitTest(sel, i);
      step('★ ' + mode + ': the pointer HITS ' + label + ' (elementFromPoint at its centre)', h.ok, h.why || h.target);
      if (!h.ok) return;
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
      await page.click(h.x, h.y);
      let did = false;
      try { await until(label + ' doing its thing', check, null, 8000); did = true; } catch { did = false; }
      step('★ ' + mode + ': a mouse press on ' + label + ' does its thing', did);
      await undo();
    };
    const closeReader = async () => { await key('Escape', 'Escape', 27); await until('the reader closed', () => !document.getElementById('reader-scrim'), null, 8000).catch(() => {}); };
    await tryPress('a cited page', '.answer-sources [data-src-row]', () => !!document.getElementById('reader-scrim'), closeReader);
    await tryPress('a numbered citation', '[data-cite-n]', () => !!document.getElementById('reader-scrim'), closeReader);
    // Copy: the outcome is SAID (a live region), copied or refused — never silent
    await tryPress('Copy', '[data-ans-copy]', () => [...document.querySelectorAll('[data-copy-status]')].some((x) => /^(Copied|Could not copy)$/.test(x.textContent)),
      async () => { await delay(1700); });
    // Ask again…: the dialog prices each model PER ANSWER before anything is spent
    await tryPress('Ask again…', '[data-ans-reask]', () => !!document.querySelector('#reader-root .mdl') && /up to/.test(document.querySelector('#reader-root .mdl').textContent),
      async () => { await key('Escape', 'Escape', 27); await until('the dialog closed', () => !document.querySelector('#reader-root .mdl'), null, 5000).catch(() => {}); });
    // "What it read ›": the drawer; Esc returns focus to it
    await tryPress('What it read', '[data-ans-read]', () => !!document.querySelector('[data-kit-drawer]') && /What this answer read/.test(document.getElementById('reader-root').textContent),
      async () => {
        const id = await page.evaluate((l, i) => { const m = document.querySelectorAll(l)[i]; const b = m && m.querySelector('[data-ans-read]'); return b ? b.id : ''; }, last, lastIdx);
        await key('Escape', 'Escape', 27);
        await until('the drawer closed', () => !document.getElementById('reader-scrim'), null, 8000).catch(() => {});
        await delay(300);
        step('★ ' + mode + ': Esc out of the drawer returns focus to "What it read"', !!id && (await page.evaluate(() => document.activeElement && document.activeElement.id)) === id, id + ' / ' + await activeId());
      });
    step(mode + ': Esc out of Ask again leaves focus off <body> (audit minor 1)', await notBody(), await activeId());
  }
  // Show on the map: the SAME button becomes pressed ("On the map ✓")
  async function showOnMapPress(mode) {
    const sel = '.chat-msg-assistant:not(.chat-msg-thinking):not(.chat-msg-error) [data-ans-map]';
    const n = await page.evaluate((s2) => document.querySelectorAll(s2).length, sel);
    if (!n) { step(mode + ': Show on the map is on the answer (the map is available here)', false); return; }
    const h = await hitTest(sel, n - 1);
    step('★ ' + mode + ': the pointer HITS Show on the map', h.ok, h.why || h.target);
    if (!h.ok) return;
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    let pressed = null;
    try {
      pressed = await until('the answer\'s map button pressed', (s2) => { const all = document.querySelectorAll(s2); const b = all[all.length - 1];
        return b && b.getAttribute('aria-pressed') === 'true' ? b.textContent.trim() : null; }, sel, 15000);
    } catch { pressed = null; }
    step('★ ' + mode + ': it becomes PRESSED — "On the map ✓" (aria-pressed="true"), never a separate status text', pressed === 'On the map ✓', pressed);
  }

  await until('the Ask page', () => !!document.getElementById('chat-input') && !!document.getElementById('chat-quiet-line'), null, 40000);
  await delay(500);

  // ── 1. The empty state, then ask ──────────────────────────────────
  step('opens in Simple (Pro off)', await page.evaluate(() => document.documentElement.getAttribute('data-pro') === 'off'));
  await press('#chat-new-btn');
  await until('the empty state', () => !!document.getElementById('chat-empty-lede'));
  step('the empty state: ONE sentence and an example question', await page.evaluate(() =>
    /^Ask your Early Computing pages anything \(23 pages\)\. Each answer numbers the pages it cites/.test(document.getElementById('chat-empty-lede').textContent) && !!document.querySelector('[data-chat-example]')),
  await page.evaluate(() => document.getElementById('chat-empty-lede').textContent));
  // ── Ask with nothing typed: the box says it waits, and nothing is sent ──
  {
    const look = () => page.evaluate((b, t) => { const x = document.querySelector(b); const i = document.getElementById(t); const c = getComputedStyle(x); const r = x.getBoundingClientRect(); const l = document.getElementById('kit-copy-live');
    return { focus: document.activeElement === i, words: i.placeholder, border: c.borderTopColor, ring: c.boxShadow, ink: getComputedStyle(i, '::placeholder').color, at: [r.top - x.parentElement.getBoundingClientRect().top, r.width, r.height, x.querySelector('.btn-primary').getBoundingClientRect().top - r.top].map(Math.round).join(), said: l ? l.textContent : '' }; }, '#chat-composer', 'chat-input');
    await page.evaluate(() => { window.__posts = 0; const f = window.fetch; window.fetch = (u, o) => { if (o && o.method === 'POST') window.__posts++; return f(u, o); }; });
    const W = 'Type your question, then press Ask';
    const waits = (was, n) => n.focus && n.words === W && n.border !== was.border && n.ring !== was.ring && n.ink !== was.ink && n.at === was.at && n.said === W + '.';
    for (const t of ['light', 'dark']) for (const [w, hh] of [[1360, 1000], [375, 812]]) {
      await setTheme(t); await page.setViewport(w, hh, 1); await delay(700);
      await page.evaluate((x) => { const i = document.getElementById(x); i.scrollIntoView({ block: 'center' }); i.focus(); }, 'chat-input'); await delay(400);
      const was = await look();
      const asks = await page.evaluate(() => window.__posts);
      await press('#chat-send-btn'); await delay(500);
      const one = await look(); await shot('waits-' + w + '-' + t);
      step('★ ' + w + ' px, ' + t + ': Ask with nothing typed: the box says what it waits for, in place, and nothing is asked', waits(was, one) && await page.evaluate(() => window.__posts) === asks, JSON.stringify({ was, one }));
      await page.evaluate(() => { const l = document.getElementById('kit-copy-live'); if (l) l.textContent = ''; });
      await press('#chat-send-btn'); await delay(500);
      step('…a second press answers the same', waits(was, await look()), JSON.stringify(await look()));
      await page.evaluate((x) => document.getElementById(x).blur(), 'chat-input'); await delay(400);
      const left = await look();
      step('…leaving the box puts its usual words back', left.words === was.words && left.ring !== one.ring, JSON.stringify(left));
      await page.evaluate((x) => { const l = document.getElementById('kit-copy-live'); if (l) l.textContent = ''; document.getElementById(x).focus(); }, 'chat-input'); for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 2 }); await delay(500);
      step('…and the keyboard answers the same', waits(was, await look()), JSON.stringify(await look()));
      await page.send('Input.insertText', { text: 'W' }); await delay(400);
      const typed = await look();
      step('…the first letter ends it', typed.words === was.words && typed.border === was.border, JSON.stringify(typed));
      await page.evaluate((x) => { const i = document.getElementById(x); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }, 'chat-input');
    }
    await setTheme('dark'); await page.setViewport(1360, 1000, 1); await delay(500);
  }

  await press('[data-chat-example]');
  step('the example fills the composer and focus goes there', await page.evaluate(() => document.activeElement.id === 'chat-input' && /main ideas/.test(document.getElementById('chat-input').value)));
  step('the composer: the text box, the domain, Options (shut) and Ask', await page.evaluate(() =>
    document.querySelectorAll('#chat-composer .lb-btn').length === 1 && !document.querySelector('#chat-composer .kit-seg') && /^Options · \S/.test(document.getElementById('chat-options-btn').textContent.trim()) && !!document.getElementById('chat-send-btn')));
  step('nothing stands in the way, so there is no line under the composer', await page.evaluate(() => document.getElementById('chat-quiet-line').hidden && document.getElementById('chat-quiet-line').textContent === ''));
  const askCost = await page.evaluate(() => (document.getElementById('chat-send-btn') || { getAttribute: () => '' }).getAttribute('data-kit-cost') || '');
  step('Ask carries a typical answer\'s price on its face (audit M1)', /\$[\d.]+/.test(askCost), askCost);
  step('the list: no "From" filter and no Select until asked, and no age, domain or count drawn on a row', await page.evaluate(() =>
    !document.getElementById('chat-domain-filter-host') && !document.getElementById('chat-select-btn') && !!document.querySelector('.chat-conv-pane .cur-sb-row') && !document.querySelector('.chat-conv-pane .cur-sb-meta, .chat-conv-pane .cur-sb-event')));
  await shot('empty-dark');
  const r1 = await ask('How did the Analytical Engine read its program?');
  step('the answer STREAMS (a live draft was on screen before the end)', r1.sawStream);
  step('focus stays in the composer after Send and at the stream\'s end', (await activeId()) === 'chat-input');
  const a = await page.evaluate(() => {
    const m = [...document.querySelectorAll('.chat-msg-assistant')].pop();
    return { cites: m.querySelectorAll('[data-cite-n]').length, chips: [...m.querySelectorAll('.answer-sources .answer-src-title')].map((x) => x.textContent),
      foot: m.querySelector('.answer-actions') ? m.querySelector('.answer-actions').innerText.replace(/\s+/g, ' ') : '', meta: (m.querySelector('.answer-sources') || {}).innerText || '',
      table: !!m.querySelector('.kit-table') };
  });
  step('numbered citations in the text', a.cites === 3, a.cites);
  step('the cited pages are chips by title', JSON.stringify(a.chips) === '["Analytical Engine","Punched Card","ENIAC"]', JSON.stringify(a.chips));
  step('the action row: Copy · Ask again…, What it read › and the cost in $ at its right', /Copy/.test(a.foot) && /Ask again…/.test(a.foot) && /What it read/.test(a.foot) && /Cost \$[\d.]+/.test(a.foot), a.foot);
  step('no tokens, no paths and no table on the answer', !/tokens|in \d|out \d/.test(a.foot) && !/\.md\b/.test(a.meta) && !a.table);
  step('the head: the title, Show the map and Save ▾ (the composer names the domain)', await page.evaluate(() =>
    /How did the Analytical Engine/.test(document.querySelector('.kit-op-title').textContent)
    && !document.querySelector('.kit-op-kicker') && /Show the map/.test((document.getElementById('chat-map-btn') || {}).textContent || '') && /Early Computing/.test(document.getElementById('chat-domain-lb').textContent) && /Save/.test(document.getElementById('chat-compile-btn').textContent) && !document.querySelector('.kit-op-status')));
  await toTop();
  await shot('answer-dark');

  // ── 1b. A background paint never closes an open menu ─────────────────────
  await press('#chat-new-btn');
  await until('a new conversation', () => !!document.getElementById('chat-empty-lede'));
  await press('#chat-input');
  await typeText('What did Babbage design?');
  await press('#chat-send-btn');
  await until('the turn in flight', () => !!document.querySelector('#chat-send-btn[data-send-stop]'), null, 10000);
  step('focus is not on <body> while the answer streams (audit minor 1)', await notBody(), await activeId());
  await press('#chat-domain-lb');
  await until('the domain menu open', () => document.getElementById('chat-domain-lb') && document.getElementById('chat-domain-lb').getAttribute('aria-expanded') === 'true', null, 5000);
  await until('the answer landed', () => !document.querySelector('#chat-send-btn[data-send-stop]'), null, 30000);
  await delay(900);
  step('★ an answer landing (a new conversation: the list and the head repaint) does not close the open domain menu',
    await page.evaluate(() => document.getElementById('chat-domain-lb').getAttribute('aria-expanded') === 'true'));
  step('…while the answer itself is painted at once (the thread holds no menu)', await page.evaluate(() =>
    !document.querySelector('.chat-msg-thinking') && document.querySelectorAll('.chat-msg-assistant [data-src-row]').length === 3));
  await key('Escape', 'Escape', 27);
  // audit M3: the waiting repaint ran up to 700 ms after the menu closed and
  // wiped a follow-up the person had started typing (focus to <body>).
  await press('#chat-input');
  await typeText('my follow-up draft');
  await until('the menu closed and the waiting paint ran', () => !!document.getElementById('chat-compile-btn'), null, 5000);
  await delay(1200);
  step('…and once it closes, the waiting paint runs (the head gains Save ▾)', true);
  step('★ the waiting repaint keeps the draft typed after the menu closed, and focus in the composer (audit M3)',
    await page.evaluate(() => document.getElementById('chat-input').value === 'my follow-up draft' && document.activeElement === document.getElementById('chat-input')),
    JSON.stringify(await page.evaluate(() => ({ v: document.getElementById('chat-input').value, a: document.activeElement && (document.activeElement.id || document.activeElement.tagName) }))));
  await page.evaluate(() => { const ta = document.getElementById('chat-input'); ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); });

  // ── 1c. ★ REAL-POINTER HIT TEST (audit B1) ───────────────────────
  await realPointerAnswer('the answer');
  await showOnMapPress('the answer');
  // Close on the map takes it away (the rest of the run is the column alone); focus is on the head's button
  if (await page.evaluate(() => !!document.getElementById('chat-map-close'))) {
    await press('#chat-map-close');
    await until('the map closed', () => !document.getElementById('chat-map'), null, 8000).catch(() => {});
    await delay(400);
    step('★ closing the map puts focus on the head\'s "Show the map"', await page.evaluate(() => !!document.activeElement && document.activeElement.id === 'chat-map-btn' && document.activeElement.getAttribute('aria-pressed') === 'false'), await activeId());
  }
  // the light model's note: its one press opens the picker, which stands in Options (shut until now)
  if (step('the note about a more accurate model is under the answer (precondition)', await page.evaluate(() => !!document.querySelector('[data-light-pick]')))) {
    await press('[data-light-pick]', 'last'); await delay(400);
    step('★ "Choose a model" opens the list of models', await until('the list', () => document.querySelectorAll('#reader-root .mdl-item').length > 0, null, 8000).then(() => true, () => false));
    await key('Escape', 'Escape', 27); await delay(400);
    step('…and Esc shuts it', await page.evaluate(() => !document.querySelector('#reader-root .mdl')));
  }

  // ── 2. A source opens in the reader ──────────────────────────────────────
  await press('.chat-msg-assistant .answer-sources [data-src-row="1"]', 'last');
  await until('the reader', () => !!document.getElementById('reader-scrim') && /Analytical Engine/.test(document.getElementById('reader-root').textContent), null, 15000);
  step('a source opens its page in the reader', true);
  await key('Escape', 'Escape', 27);
  await until('the reader closed', () => !document.getElementById('reader-scrim'), null, 8000);
  step('Esc closes the reader and focus is not on <body>', await notBody(), await activeId());

  // ── 3. Save ▾ shows its price on its face (Amendment 6 §2.5: no confirm) ──
  await press('#chat-compile-btn');
  const priced = await until('the Save menu with its priced first choice', () => {
    const m = document.getElementById('chat-save-menu');
    const b = m && m.querySelector('[data-save-shape]');
    return b && b.getAttribute('data-kit-cost') ? { cost: b.getAttribute('data-kit-cost'), label: b.textContent } : null;
  }, null, 20000).catch(() => null);
  step('Save ▾: its first choice carries its price on its face (nothing is spent opening it)', !!priced && /\$|free/.test(priced.cost), priced && (priced.label + ' / ' + priced.cost));
  await shot('save-menu-dark');
  await key('Escape', 'Escape', 27);
  await until('the menu closed', () => document.getElementById('chat-compile-btn').getAttribute('aria-expanded') !== 'true', null, 8000).catch(() => {});
  step('Esc closes it, spends nothing, and focus is not on <body>', await notBody(), await activeId());

  // ── 3b. ★ Save to wiki RUN: progress, then the outcome with no blink ───────
  // Owner report (2026-12-01): no progress was visible while saving, and the
  // app "blinked" when it finished — the outcome card was painted by
  // rebuilding the whole thread. The model is stubbed (a canned JSON reply
  // after 2.5 s): no spend. Every message node on screen is marked first; a
  // MutationObserver counts thread items removed while the run lands.
  await page.evaluate(() => {
    document.querySelectorAll('#chat-thread > .chat-msg').forEach((n) => { n.__e2eKeep = true; });
    window.__e2eRemoved = 0;
    window.__e2eObs = new MutationObserver((recs) => {
      for (const r of recs) for (const n of r.removedNodes) if (n.nodeType === 1 && n.classList.contains('chat-msg')) window.__e2eRemoved++;
    });
    window.__e2eObs.observe(document.getElementById('chat-thread'), { childList: true });
  });
  const keptBefore = await page.evaluate(() => document.querySelectorAll('#chat-thread > .chat-msg').length);
  await press('#chat-compile-btn');
  await until('the priced first choice', () => { const b = document.querySelector('#chat-save-menu [data-save-shape]'); return !!b && !!b.getAttribute('data-kit-cost') && !b.disabled; }, null, 20000);
  await press('#chat-save-menu [data-save-shape]');
  const focusRun = [];
  focusRun.push(await page.evaluate(() => (document.activeElement && document.activeElement !== document.body ? document.activeElement.id || document.activeElement.tagName : 'BODY')));
  const live = await until('the progress card', () => {
    const c = document.getElementById('chat-compile-live');
    const b = document.getElementById('chat-compile-btn');
    return c ? { text: c.innerText, ring: !!c.querySelector('.pring-svg'), clock: !!document.getElementById('chat-compile-elapsed'),
      btn: b ? b.textContent.trim() : '', top: c.getBoundingClientRect().top, scroll: document.getElementById('main').scrollTop } : null;
  }, null, 8000).catch(() => null);
  await delay(150);
  focusRun.push(await page.evaluate(() => (document.activeElement && document.activeElement !== document.body ? document.activeElement.id || document.activeElement.tagName : 'BODY')));
  step('★ Save: the pressed control answers at once ("Saving… N%")', !!live && /^Saving… \d+%$/.test(live.btn), live && live.btn);
  step('★ Save to wiki: a progress card in the thread — the ring, what it is doing, and a clock', !!live && live.ring && live.clock && /^Saving to wiki · .+/.test(live.text), live && live.text);
  await delay(1150);
  const ticking = await page.evaluate(() => (document.getElementById('chat-compile-elapsed') || {}).textContent || '');
  focusRun.push(await page.evaluate(() => (document.activeElement && document.activeElement !== document.body ? document.activeElement.id || document.activeElement.tagName : 'BODY')));
  step('…the clock ticks while it runs', /^[1-9]\d*s$|^\d+m/.test(ticking), ticking);
  step('★ F5: a priced Save press by mouse leaves focus OFF <body> at once and for the whole run (on the progress card while Save is disabled)',
    focusRun.every((f) => f !== 'BODY') && focusRun.slice(1).every((f) => f === 'chat-compile-live'), JSON.stringify(focusRun));
  await until('the outcome card', () => !document.getElementById('chat-compile-live') && !!document.querySelector('#chat-thread > .chat-compile-card .chat-compile-change-summary'), null, 30000);
  await delay(300);
  const landed = await page.evaluate(() => {
    const cards = document.querySelectorAll('#chat-thread > .chat-compile-card');
    const card = cards[cards.length - 1];
    const msgs = [...document.querySelectorAll('#chat-thread > .chat-msg')];
    window.__e2eObs.disconnect();
    return { kept: msgs.filter((n) => n.__e2eKeep).length, removed: window.__e2eRemoved, title: card.querySelector('.chat-compile-change-title').textContent,
      top: card.getBoundingClientRect().top, scroll: document.getElementById('main').scrollTop,
      btn: document.getElementById('chat-compile-btn').textContent.trim() };
  });
  step('★ the outcome lands with NO thread rebuild: every message node on screen is the same node (no blink)',
    landed.kept === keptBefore && landed.removed === 0, JSON.stringify({ keptBefore, kept: landed.kept, removed: landed.removed }));
  step('★ …in the progress card\'s place, with the scroll where it was', !!live && Math.abs(landed.top - live.top) <= 2 && Math.abs(landed.scroll - live.scroll) <= 2,
    JSON.stringify({ liveTop: live && live.top, top: landed.top, liveScroll: live && live.scroll, scroll: landed.scroll }));
  step('the outcome names what was written, and the button is Save again', /^Saved to wiki: |^Saved/.test(landed.title) && landed.btn === 'Save', landed.title + ' / ' + landed.btn);
  step('focus is not on <body> after the run', await notBody(), await activeId());
  await shot('simple-save-outcome-dark');

  // ── 4. A cut-off, a fallback and a provider error — all said ────
  await ask('List every machine that used punched cards TRUNCATE');
  step('a cut-off answer says so', await page.evaluate(() => /This answer was cut off because it reached the response length limit/.test([...document.querySelectorAll('.chat-msg-assistant')].pop().textContent)));
  await ask('Which model is this? FALLBACK');
  // v4.24.0 (owner, decision 8): every other Gemini model costs more, so none of them answers unasked.
  const fb = await page.evaluate(() => { const m = [...document.querySelectorAll('.chat-msg-assistant')].pop(); return { error: m.classList.contains('chat-msg-error'), other: !!m.querySelector('.chat-msg-fallback'), text: m.textContent }; });
  step('★ a model that is gone, and only dearer ones left: said, and no other model answers', fb.error && !fb.other && /no longer (offers|available)|not available|is gone/i.test(fb.text), JSON.stringify(fb));
  await ask('This one should FAIL');
  step('a provider error is said in full, with Ask again', await page.evaluate(() => {
    const m = [...document.querySelectorAll('.chat-msg-assistant')].pop();
    return m.classList.contains('chat-msg-error') && /having problems/.test(m.textContent) && !!m.querySelector('[data-ans-reask]');
  }), await page.evaluate(() => [...document.querySelectorAll('.chat-msg-assistant')].pop().textContent.slice(0, 200)));
  step('focus is in the composer after the failure', (await activeId()) === 'chat-input');
  await toBottom();
  await shot('notices-dark');

  // ── 5. Search and delete ──────────────────────────────────────────────────
  await page.evaluate(() => { const i = document.getElementById('chat-search-input'); i.focus(); i.value = 'Polaris'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await until('the filtered list', () => document.querySelectorAll('.chat-conv-pane [data-conv-select]').length === 1, null, 10000);
  step('search narrows the chats and keeps the caret in the field', await page.evaluate(() => document.activeElement.id === 'chat-search-input'
    && /Polaris/.test(document.querySelector('.chat-conv-pane [data-conv-select]').textContent)));
  await page.evaluate(() => { const i = document.getElementById('chat-search-input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await until('the full list', () => document.querySelectorAll('.chat-conv-pane [data-conv-select]').length >= 5, null, 10000);
  const nBefore = await page.evaluate(() => document.querySelectorAll('.chat-conv-pane [data-conv-select]').length);
  const delIdx = await page.evaluate(() => [...document.querySelectorAll('[data-conv-delete]')].findIndex((x) => /Polaris/.test(x.getAttribute('data-conv-title'))));
  await page.evaluate((i) => { const row = document.querySelectorAll('[data-conv-delete]')[i].closest('.cur-sb-row, li, [data-conv-select]') || null; if (row) row.scrollIntoView({ block: 'center' }); }, delIdx);
  { const r = await page.evaluate((i) => { const b = document.querySelectorAll('[data-conv-delete]')[i]; const row = b.parentElement; const q = row.getBoundingClientRect(); return { x: q.x + 20, y: q.y + q.height / 2 }; }, delIdx);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y }); await delay(150); }
  await press('[data-conv-delete]', delIdx);
  // v4.26.0: the one delete card (shared/delete-card.js); e2e-delete-card presses its Undo.
  await until('the delete card', () => !!document.querySelector('.dc-card .dc-rows') && /^Delete this conversation\?$/.test(document.getElementById('dc-title').textContent), null, 8000);
  step('delete asks first: the card names the conversation, and nothing is gone yet', await page.evaluate((n) => /Polaris/.test(document.querySelector('.dc-rows').textContent)
    && document.querySelectorAll('.chat-conv-pane [data-conv-select]').length === n, nBefore), await page.evaluate(() => document.querySelector('.dc-card').textContent.slice(0, 200)));
  await press('#dc-go');
  await until('the row gone', (n) => document.querySelectorAll('.chat-conv-pane [data-conv-select]').length === n - 1, nBefore, 10000);
  step('the chat is deleted, and focus is not on <body>', await notBody(), await activeId());

  // ── 6. Options, the list's tools, and what an answer read ─────────────────
  await press('#chat-options-btn');
  await until('Options open', () => !!document.querySelector('#chat-options:not([hidden]) .kit-seg'), null, 5000);
  step('★ Options: one press, focus goes into it: the Project, Short · Balanced · Long and Model pickers', await page.evaluate(() =>
    !!document.getElementById('chat-project-lb') && !!document.getElementById('chat-model-btn') && document.getElementById('chat-options').contains(document.activeElement)
    && [...document.querySelectorAll('[data-kit-segmented="chat-length"] [data-kit-seg]')].map((b) => b.textContent).join(' · ') === 'Short · Balanced · Long'), await activeId());
  const nl = await page.evaluate(() => document.getElementById('chat-next-line').textContent);
  step('…and what goes with the next question: the model, the questions, the tokens (no id)', /^Runs on .+ · \d+ questions? · started .* tokens of this conversation go with your next question$/.test(nl) && !/\(id /.test(nl), nl);
  await press('[data-kit-segmented="chat-length"] [data-kit-seg="comprehensive"]');
  await delay(300);
  const optText = () => page.evaluate(() => document.getElementById('chat-options-btn').textContent.trim());
  step('★ picking Long is said on Options at once', /^Options · .+ · Long$/.test(await optText()), await optText());
  await shot('options-open-dark');
  await key('Escape', 'Escape', 27);
  await delay(200);
  step('★ Esc shuts Options, focus is on its button, and Long is still said', await page.evaluate(() => document.getElementById('chat-options').hidden && document.activeElement.id === 'chat-options-btn') && /^Options · .+ · Long$/.test(await optText()), await activeId());
  await press('.chat-msg-assistant:not(.chat-msg-error) [data-ans-read]', 0);
  const dr = await until('the drawer', () => { const d = document.querySelector('[data-kit-drawer]'); return d ? d.innerText.replace(/\s+/g, ' ') : null; }, null, 10000).catch(() => '');
  step('What it read: Pages read · Titles listed · Conversation so far, the model, the time and the tokens', /Pages read/.test(dr) && /Titles listed/.test(dr) && /Conversation so far/.test(dr) && /Flash.*· \d+(\.\d)? s/.test(dr) && /tokens in/.test(dr), dr.slice(-400));
  await shot('drawer-dark');
  await key('Escape', 'Escape', 27);
  await until('the drawer closed', () => !document.getElementById('reader-scrim'), null, 8000).catch(() => {});
  await press('#chat-list-tools');
  await until('the list tools', () => !!document.getElementById('chat-select-btn'), null, 5000);
  step('★ the "From" filter and Select: one press beside the search field', await page.evaluate(() => !!document.querySelector('#chat-domain-filter-host .lb-btn') && document.getElementById('chat-list-tools').getAttribute('aria-expanded') === 'true'));
  await press('#chat-select-btn');
  await until('Select mode', () => !!document.getElementById('chat-bulk-all'), null, 5000);
  await press('#chat-list-tools');
  await delay(300);
  step('…and pressed again: no selection and no filter is left working', await page.evaluate(() => !document.getElementById('chat-bulk-all') && !document.getElementById('chat-select-btn')) && await notBody(), await activeId());
  await toTop();
  await shot('answer-long-dark');
  await toBottom();
  await shot('bottom-dark');

  // v4.24.0 (owner): Pro shows the model, the length and the project in the box; a draft in the box stays.
  await press('#chat-input');
  await page.evaluate(() => { const ta = document.getElementById('chat-input'); ta.value = ''; });
  await typeText('a half-written question');
  const openly = () => page.evaluate(() => { const b = document.getElementById('chat-model-btn'); return !!b && b.getClientRects().length > 0 && !document.getElementById('chat-options-btn'); });
  const openBefore = await openly();
  const sw = await page.evaluate(() => { const all = [...document.querySelectorAll('[role="switch"]')]; const i = all.findIndex((x) => x.closest('.rail') || x.hasAttribute('data-pro-switch')); return i === -1 ? 0 : i; });
  await press('[role="switch"]', sw);
  await until('Pro on', () => document.documentElement.getAttribute('data-pro') === 'on', null, 10000);
  await delay(600);
  step('★ Pro puts the model, the length and the project into the box, without Options', !openBefore && await openly());
  step('…keeps the draft', await page.evaluate(() => document.getElementById('chat-input').value === 'a half-written question'));
  step('…and focus is not on <body>', await notBody(), await activeId());
  await setPro(false);
  step('★ after a reload the length that was picked is still said on Options', /^Options · .+ · Long$/.test(await optText()), await optText());
  await page.evaluate(() => { document.getElementById('chat-input').value = ''; });

  // ── 7. Both themes, 375 px ────────────────────────────────────
  await setTheme('light');
  await toTop();
  await shot('answer-light');
  for (const on of [true, false]) {
    await page.setViewport(375, 812, 2);
    await delay(700);
    if ((await page.evaluate(() => document.getElementById('chat-options-btn').getAttribute('aria-expanded') === 'true')) !== on) { await press('#chat-options-btn'); await delay(300); }
    for (const t of ['dark', 'light']) {
      await setTheme(t);
      await delay(300);
      // The scroll widths ride along, so a failure says by how much (v4.5.0
      // fix round: a stacked card overflowed by 15 px).
      step((on ? 'Options open' : 'Options shut') + ' 375 px ' + t + ': no sideways scroll', await noSideways(), await page.evaluate(() => {
        const m = document.querySelector('main.main') || document.scrollingElement;
        return 'main ' + m.scrollWidth + '/' + m.clientWidth + ', page ' + document.documentElement.scrollWidth + '/' + innerWidth;
      }));
      // Nothing in the composer lies under another control: each one's left,
      // centre and right hit-test to itself (v4.5.0 fix round: at 375 px the
      // Short · Balanced · Long segmented ran under Send, so a press on the
      // right of "Long" sent the message).
      const covered = await page.evaluate(() => {
        const bad = [];
        const els = document.querySelectorAll('#chat-options button, #chat-composer-pickers button, #chat-send-btn');
        for (const e of els) {
          e.scrollIntoView({ block: 'nearest' });
          const r = e.getBoundingClientRect();
          if (!r.width) continue;
          // a 3 × 3 grid at 20 / 50 / 80 %: an overlap can take one corner
          // only, and a pill's own rounded corner is not a point of it
          let hitBad = null;
          for (const x of [0.2, 0.5, 0.8].map((f) => r.left + r.width * f)) {
            for (const y of [0.2, 0.5, 0.8].map((f) => r.top + r.height * f)) {
              const h = document.elementFromPoint(x, y);
              if (!hitBad && (!h || !(h === e || e.contains(h)))) hitBad = h;
            }
          }
          if (hitBad !== null) bad.push((e.textContent || e.id).trim().slice(0, 20) + ' under ' + (hitBad.id || hitBad.className));
        }
        return bad;
      });
      step((on ? 'Options open' : 'Options shut') + ' 375 px ' + t + ': no composer control lies under another', covered.length === 0, covered.join(' | '));
      await toTop();
      await shot((on ? 'options' : 'answer') + '-375-' + t);
    }
    await page.setViewport(1360, 1000, 1);
    await delay(400);
  }
  await setTheme('dark');

  // Opening a chat from the list with the mouse: the row the press landed on
  // is replaced by the list's repaint, and focus must not fall to <body>
  // (audit minor 1; the behaviour behind test-chat-fix-v450's source pin).
  {
    const rows = await page.evaluate(() => document.querySelectorAll('.chat-conv-pane [data-conv-select]').length);
    const target = await page.evaluate(() => { const r = [...document.querySelectorAll('.chat-conv-pane [data-conv-select]')]; const i = r.findIndex((x) => !x.closest('[aria-current="true"], .is-active, [aria-selected="true"]')); return i === -1 ? 1 : i; });
    await page.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); });
    await press('.chat-conv-pane [data-conv-select]', target);
    await until('a conversation opened', () => document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length > 0, null, 10000);
    await delay(500);
    step('opening a chat from the list by mouse leaves focus off <body> (audit minor 1)', rows > 1 && await notBody(), await activeId());
  }

  // ── Robin's bug (v4.12.1, owner-approved fix): the end of an answer never
  // hides behind the sticky composer. 1440x900; nothing here scrolls the
  // thread itself except the reader's wheel in part 3.
  {
    await page.setViewport(1440, 900, 1);
    await delay(400);
    const endVsComposer = () => page.evaluate(() => {
      const m = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop();
      let last = m;
      while (last && last.lastElementChild && last.lastElementChild.getBoundingClientRect().height > 0) last = last.lastElementChild;
      const wrap = document.querySelector('.chat-composer-wrap');
      return { end: m ? Math.round(m.getBoundingClientRect().bottom) : null, last: last ? Math.round(last.getBoundingClientRect().bottom) : null, comp: wrap ? Math.round(wrap.getBoundingClientRect().top) : null };
    });
    const endBtn = () => page.evaluate(() => {
      const b = document.getElementById('chat-end-btn');
      if (!b || b.closest('[hidden]')) return null;
      const r = b.getBoundingClientRect();
      if (!r.width) return null;
      const x = r.x + r.width / 2; const y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      return { x, y, hit: !!top && (top === b || b.contains(top)), kit: b.getAttribute('data-kit-btn'), text: b.textContent.trim() };
    });
    await press('#chat-new-btn');
    await until('a new conversation', () => !!document.getElementById('chat-empty-lede'));
    await ask('LONGREAD: what do my notes say about the engines, from the cards to ENIAC?');
    await delay(1500);
    let g = await endVsComposer();
    step('★ Robin: after a long answer lands (1440×900), its last element ends above the composer', g.last !== null && g.comp !== null && g.last <= g.comp + 1, JSON.stringify(g));
    await press('#chat-input');
    await typeText('A four-line draft:\nline two\nline three\nline four');
    await delay(500);
    g = await endVsComposer();
    step('★ Robin: the composer grows (a 4-line draft) — the end stays above it', g.last <= g.comp + 1, JSON.stringify(g));
    await page.setViewport(1100, 900, 1);
    await delay(800);
    g = await endVsComposer();
    step('★ Robin: the window narrows to 1,100 px (the answer re-wraps taller) — the end stays above the composer', g.last <= g.comp + 1, JSON.stringify(g));
    await page.setViewport(1440, 900, 1);
    await page.evaluate(() => { const ta = document.getElementById('chat-input'); ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); });
    await delay(400);
    // part 3: scroll away WHILE it streams
    await press('#chat-input');
    await typeText('LONGREAD again: the engines, once more?');
    await press('#chat-send-btn');
    await until('the long answer streaming', () => { const a = document.getElementById('chat-stream-answer'); return !!a && a.textContent.length > 700; }, null, 20000);
    step('no "End of answer" button while the reader follows the stream', !(await endBtn()));
    const mid = await page.evaluate(() => { const r = document.getElementById('chat-thread').getBoundingClientRect(); return { x: r.x + r.width / 2 }; });
    for (let k = 0; k < 4; k++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mid.x, y: 300, deltaX: 0, deltaY: -400 }); await delay(80); }
    await delay(500);
    const away = await page.evaluate(() => { const m = document.getElementById('main'); return m.scrollHeight - m.scrollTop - m.clientHeight; });
    const b = await endBtn();
    step('★ Robin: scrolled up mid-stream, the reader is NOT dragged back, and "↓ End of answer" appears by the composer (a kit button)',
      away > 100 && !!b && b.kit === 'secondary' && /End of answer/.test(b.text), JSON.stringify({ away, b }));
    await delay(800);
    const still = await page.evaluate(() => { const m = document.getElementById('main'); return m.scrollHeight - m.scrollTop - m.clientHeight; });
    step('…and the stream keeps the reader\'s place (still away after more text arrived)', still > 100 && !!(await endBtn()), still);
    const b2 = await endBtn();
    step('★ the pointer HITS "↓ End of answer" (elementFromPoint at its centre)', !!b2 && b2.hit, JSON.stringify(b2));
    if (b2) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: b2.x, y: b2.y }); await page.click(b2.x, b2.y); }
    await delay(400);
    const gap = await page.evaluate(() => { const m = document.getElementById('main'); return m.scrollHeight - m.scrollTop - m.clientHeight; });
    step('★ a press goes to the end of the answer, and the button hides', gap <= 48 && !(await endBtn()), JSON.stringify({ gap }));
    await until('the long answer landed', () => !document.querySelector('#chat-send-btn[data-send-stop]'), null, 40000);
    await delay(1500);
    g = await endVsComposer();
    step('★ …following again, the landed answer\'s end is above the composer', g.last <= g.comp + 1 && !(await endBtn()), JSON.stringify(g));

    // ── fix round A (L1): "↓ End of answer" once the stream ends. DECIDED: a
    // reader who is AWAY keeps it (it still goes to the end of the answer they
    // left); a reader within the slack of the end loses it at once.
    const gapNow = () => page.evaluate(() => { const m = document.getElementById('main'); return Math.round(m.scrollHeight - m.scrollTop - m.clientHeight); });
    const longAgain = async (q) => {
      await press('#chat-input');
      await page.evaluate(() => { const ta = document.getElementById('chat-input'); ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); });
      await typeText(q);
      await press('#chat-send-btn');
      await until('the long answer streaming', () => { const a = document.getElementById('chat-stream-answer'); return !!a && a.textContent.length > 700; }, null, 20000);
      const m2 = await page.evaluate(() => { const r = document.getElementById('chat-thread').getBoundingClientRect(); return { x: r.x + r.width / 2 }; });
      for (let k = 0; k < 4; k++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: m2.x, y: 300, deltaX: 0, deltaY: -400 }); await delay(80); }
      await delay(400);
    };
    await longAgain('LONGREAD a third time: the engines?');
    step('L1 precondition: away mid-stream, "↓ End of answer" shown', !!(await endBtn()) && (await gapNow()) > 100);
    await until('landed (away)', () => !document.querySelector('#chat-send-btn[data-send-stop]'), null, 40000);
    await delay(1200);
    step('★ L1: the answer landed with the reader AWAY — "↓ End of answer" is kept (one press to the end they left)', !!(await endBtn()) && (await gapNow()) > 100, JSON.stringify({ gap: await gapNow() }));
    const b3 = await endBtn();
    if (b3) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: b3.x, y: b3.y }); await page.click(b3.x, b3.y); }
    await delay(400);
    step('L1: …and its press still goes to the end and hides it', (await gapNow()) <= 48 && !(await endBtn()), await gapNow());
    // the reader comes back WITHIN the slack while no scroll reaches the follow
    // state (the final answer can be shorter than its stream): the stream's end hides it
    await longAgain('LONGREAD a fourth time: the engines?');
    step('L1 precondition (2): away mid-stream, the button shown', !!(await endBtn()));
    await page.evaluate(() => {
      window.__e2eSwallow = (e) => { if (e.target && e.target.id === 'main') e.stopImmediatePropagation(); };
      window.addEventListener('scroll', window.__e2eSwallow, true);
      window.__e2eHold = setInterval(() => { const m = document.getElementById('main'); m.scrollTop = m.scrollHeight; }, 40);
    });
    await until('landed (at the end)', () => !document.querySelector('#chat-send-btn[data-send-stop]'), null, 40000);
    await page.evaluate(() => { clearInterval(window.__e2eHold); });
    await delay(300);
    const atEnd = { gap: await gapNow(), btn: !!(await endBtn()) };
    await page.evaluate(() => { window.removeEventListener('scroll', window.__e2eSwallow, true); });
    step('★ L1: the answer landed with the reader within the slack of the end — "↓ End of answer" is gone', atEnd.gap <= 48 && !atEnd.btn, JSON.stringify(atEnd));

    // ── fix round A (F4): the reader's own press at the end of the thread is
    // never answered by a re-stick — the pressed control stays where it was ──
    await ask('FOLDY: now an answer with many sources');
    await delay(1200);
    const SUM = '.chat-msg-assistant details.answer-sources-fold > summary';
    step('F4 precondition: the last answer\'s Sources end in the fold "and N more quoted pages"', await page.evaluate((q) => document.querySelectorAll(q).length > 0, SUM));
    await toBottom();
    await delay(400);
    const f0 = await page.evaluate((q) => { const all = document.querySelectorAll(q); const e = all[all.length - 1]; const r = e.getBoundingClientRect();
      const m = document.getElementById('main'); return { top: Math.round(r.top), x: r.x + 40, y: r.y + r.height / 2, gap: Math.round(m.scrollHeight - m.scrollTop - m.clientHeight) }; }, SUM);
    const hitF = await page.evaluate((p) => { const t = document.elementFromPoint(p.x, p.y); return !!t && !!t.closest('summary'); }, f0);
    step('F4: the reader is at the end, and the pointer HITS the fold (elementFromPoint)', f0.gap <= 48 && hitF, JSON.stringify(f0));
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: f0.x, y: f0.y });
    await page.click(f0.x, f0.y);
    await delay(800);
    const f1 = await page.evaluate((q) => { const all = document.querySelectorAll(q); const e = all[all.length - 1]; return { top: Math.round(e.getBoundingClientRect().top), open: e.parentElement.open }; }, SUM);
    step('★ F4: pressing "and N more quoted pages" at the end of the thread opens it and the pressed control does NOT move (no re-stick)', f1.open && Math.abs(f1.top - f0.top) <= 2, JSON.stringify({ before: f0.top, after: f1.top, open: f1.open }));
    // N9 (2026-12-08): a press that grows nothing leaves no lasting mark — a
    // thread-only growth that is NOT the reader's, past the press's moment, is
    // followed (a Save run's progress card). With the reader at the end: a real
    // press on the answer's text, 2 s, then the thread grows by 400 px.
    await toBottom(); await delay(400);
    // a plain, non-interactive spot of the thread that is ON SCREEN (the
    // last answer's text or Sources head nearest the end, hit-tested)
    const p9 = await page.evaluate(() => {
      const th = document.getElementById('chat-thread').getBoundingClientRect();
      for (let y = innerHeight - 60; y > 100; y -= 8) for (let x = th.left + 16; x < th.right - 16; x += 24) {
        const t = document.elementFromPoint(x, y);
        if (t && t.closest('#chat-thread') && !t.closest('button, a, summary, details, [role="button"], input, textarea, select, label')) return { x, y, what: (t.className && typeof t.className === 'string' ? t.className : t.tagName).slice(0, 40) };
      }
      return null;
    }) || { x: -1, y: -1 };
    const hit9 = p9.x >= 0;
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p9.x, y: p9.y });
    await page.click(p9.x, p9.y);
    await delay(2000);
    await page.evaluate(() => { const d = document.createElement('div'); d.id = 'e2e-n9-grow'; d.style.height = '400px'; document.getElementById('chat-thread').appendChild(d); });
    await delay(600);
    const gap9 = await gapNow();
    await page.evaluate(() => { const d = document.getElementById('e2e-n9-grow'); if (d) d.remove(); });
    step('★ N9: 2 s after a press that grew nothing, a growth of the thread that is not the reader\'s keeps a reader at the end (gap ≤ 48)', hit9 && gap9 <= 48, JSON.stringify({ p9, gap9 }));
    // and the composer still re-sticks a reader who follows the end (Robin's fix kept)
    await toBottom(); await delay(300);
    await press('#chat-input');
    await typeText('Four lines:\ntwo\nthree\nfour');
    await delay(500);
    g = await endVsComposer();
    step('F4 CONTROL: after the press, a growing composer still keeps a reader at the end above it (Robin)', g.last <= g.comp + 1, JSON.stringify(g));
    await page.evaluate(() => { const ta = document.getElementById('chat-input'); ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.setViewport(1360, 1000, 1);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // "PLAN, THEN READ" (2026-12-08): on a wiki too big to read whole an Ask first
  // CHOOSES the pages (call 1), then reads them and answers (call 2). The
  // button prices both; the thread says "Choosing pages…"; the cost is said in
  // two parts; the drawer says how the pages were chosen; a fallback is said.
  // ═══════════════════════════════════════════════════════════════════════
  {
    const toDomain = async (slug) => {
      await page.evaluate((d) => localStorage.setItem('curator-next-chat-domain', d), slug);
      await page.evaluate(() => location.reload());
      await until('the composer in ' + slug, () => !!document.getElementById('chat-send-btn') && !!document.getElementById('chat-input'), null, 30000);
      await delay(900);
    };
    const priceOf = () => page.evaluate(() => { const b = document.getElementById('chat-send-btn'); return b ? { cost: b.getAttribute('data-kit-cost'), title: b.getAttribute('title') || '', desc: b.getAttribute('aria-description') || '', two: b.hasAttribute('data-two-step') } : null; });
    const dollars = (c) => (String(c || '').match(/\$([\d.]+)/g) || []).map((x) => Number(x.slice(1)));
    const hi = (c) => { const m = dollars(c); return m.length ? m[m.length - 1] : NaN; };
    const lo = (c) => { const m = dollars(c); return m.length ? m[0] : NaN; };
    const lastFace = () => page.evaluate(() => { const m = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop(); return m ? m.textContent.replace(/\s+/g, ' ') : ''; });
    const planKinds = () => readFileSync(stubLog, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).kind).filter((k) => k === 'plan').length;
    await setPro(false);
    // the domain payload says which domain plans
    const flags = await page.evaluate(async () => (await (await fetch('/api/domains/stats')).json()).domains.map((d) => [d.slug, d.planned]));
    step('PLAN: /api/domains/stats says archive-big plans (60 pages) and early-computing does not',
      JSON.stringify(flags.filter((f) => f[0] === 'archive-big')) === '[["archive-big",true]]' && JSON.stringify(flags.filter((f) => f[0] === 'early-computing')) === '[["early-computing",false]]', JSON.stringify(flags));
    await toDomain('early-computing');
    const small = await priceOf();
    await toDomain('archive-big');
    const big = await priceOf();
    step('★ PLAN: a small brain\'s Ask is the one-call price (no note); the big domain\'s is the TWO-step range, higher at both ends',
      !!small && !small.two && small.title === '' && !!big && big.two && lo(big.cost) > lo(small.cost) && hi(big.cost) > hi(small.cost), JSON.stringify({ small, big }));
    step('★ PLAN: the Ask button\'s tooltip and accessible description say the price includes choosing the pages', /includes choosing the pages/.test(big.title) && /includes choosing the pages/.test(big.desc), JSON.stringify(big));
    const hitAsk = await hitTest('#chat-send-btn');
    step('PLAN: the pointer HITS the Ask button (elementFromPoint at its centre)', hitAsk.ok, hitAsk.why || hitAsk.target);

    // the ask, watched while step 1 runs (PLANSLOW holds the planner for ~2.5 s)
    await press('#chat-input');
    await typeText('ARCHIVEQ PLANSLOW which sources are the newest?');
    await press('#chat-send-btn');
    const seen = { choosing: false, stopPlanning: false, reading: false, clock: false };
    const t0p = Date.now();
    for (;;) {
      const st = await page.evaluate(() => {
        const th = document.querySelector('.chat-msg-thinking');
        const txt = th ? th.textContent.replace(/\s+/g, ' ') : '';
        const stop = document.querySelector('#chat-send-btn[data-send-stop]');
        return { choosing: /Choosing pages…/.test(txt), reading: /Reading \d+ pages?…/.test(txt) || !!document.querySelector('.chat-msg-thinking #chat-stream-answer'),
          stopPlanning: !!stop && stop.hasAttribute('data-planning') && /Choosing pages/.test(stop.getAttribute('title') || ''),
          clock: !!document.querySelector('.chat-msg-thinking #chat-think-elapsed'), done: !stop };
      });
      seen.choosing ||= st.choosing; seen.reading ||= st.reading; seen.stopPlanning ||= st.stopPlanning; seen.clock ||= st.clock;
      if (st.done && (await answers()) >= 1) break;
      if (Date.now() - t0p > 40000) break;
      await delay(60);
    }
    await delay(500);
    step('★ PLAN: while step 1 ran the thread said "Choosing pages…" with the live clock, and the Stop button carried the state', seen.choosing && seen.clock && seen.stopPlanning, JSON.stringify(seen));
    step('PLAN: then the reading/streaming state took over ("Reading N pages…" or the streamed text)', seen.reading, JSON.stringify(seen));
    const cost1 = await page.evaluate(() => { const c = document.querySelector('.chat-msg-assistant:not(.chat-msg-thinking) .answer-cost'); return c ? c.textContent.replace(/\s+/g, ' ').trim() : ''; });
    const m1 = /Cost (\$[\d.]+) \(choosing pages (\$[\d.]+) · answer (\$[\d.]+)\)/.exec(cost1);
    const num = (x) => Number(String(x).slice(1));
    step('★ PLAN: the answer\'s cost line is the total and its two parts — "' + cost1 + '"', !!m1 && Math.abs(num(m1[1]) - (num(m1[2]) + num(m1[3]))) < 0.00016, cost1);  // fix round R3: the parts are now on two models (planning, answer), each and the total rounded to 4 places: up to 1.5 units apart
    step('PLAN: the bill sits inside the price said before the press (both calls priced per call)', !!m1 && num(m1[2]) > 0 && num(m1[3]) > 0 && num(m1[1]) <= hi(big.cost) * 1.0001, JSON.stringify({ cost1, high: hi(big.cost) }));
    // the drawer, opened by a REAL press on "What it read"
    const ROW = '.chat-msg-assistant:not(.chat-msg-thinking) [data-ans-read]';
    await press(ROW, 'last');
    await until('the drawer', () => !!document.getElementById('reader-root') && /How the pages were chosen/.test(document.getElementById('reader-root').textContent), null, 8000);
    const dr = await page.evaluate(() => {
      const root = document.getElementById('reader-root');
      const t = root.textContent.replace(/\s+/g, ' ');
      const sec = root.querySelector('#answer-rd-chosen');
      const rows = sec ? [...sec.querySelectorAll('[data-kit-row-open]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()) : [];
      const secText = sec ? sec.textContent.replace(/\s+/g, ' ') : '';
      // each row's reason sits under its title: the titles and "stub reason k" appear in this order
      const order = rows.map((r, k) => secText.indexOf(r)).concat([1, 2, 3].map((k) => secText.indexOf('stub reason ' + k)));
      return { t, head: secText, rows, order, readHead: (/(\d+) of the (\d+) pages? read/.exec(t) || /Of the (\d+) pages? read/.exec(t) || [])[1] };
    });
    const ch = /Chose (\d+) pages? from the cards of (\d+)[^·]*· read (\d+) whole(?:, (\d+) in part)?/.exec(dr.head);
    step('★ PLAN: the drawer has "How the pages were chosen" — "' + dr.head.slice(0, 170) + '"', !!ch, dr.head);
    step('★ PLAN: the chosen pages are listed in order with the planner\'s short reason (3 rows, "stub reason 1…3")', dr.rows.length === 3 && dr.order.every((x) => x >= 0) && dr.order[0] < dr.order[3] && dr.order[3] < dr.order[1] && dr.order[1] < dr.order[4] && dr.order[4] < dr.order[2] && dr.order[2] < dr.order[5], JSON.stringify({ rows: dr.rows, order: dr.order }));
    step('★ PLAN: the counts agree — chose N = the rows; read whole + in part = the pages read the rest of the drawer counts', !!ch && Number(ch[1]) === dr.rows.length && Number(ch[3]) + Number(ch[4] || 0) >= Number(ch[1]), JSON.stringify({ ch: ch && ch.slice(1), readHead: dr.readHead }));
    step('PLAN: the drawer\'s Cost section says the two parts, and the tokens per step', /choosing pages \$[\d.]+ · answer \$[\d.]+/.test(dr.t) && /choosing pages: [\d,]+ tokens in · [\d,]+ out · answer: [\d,]+ tokens in/.test(dr.t), dr.t.slice(-300));
    await press('#reader-root [data-kit-row-open="rd-pl-0"]');
    await until('a chosen page opens', () => /Archive note/.test((document.getElementById('reader-root') || { textContent: '' }).textContent) && !/How the pages were chosen/.test(document.getElementById('reader-root').textContent), null, 8000);
    step('★ PLAN: a mouse press on a chosen page in the drawer opens that page', true);
    await key('Escape', 'Escape', 27);
    await until('the reader closed', () => !document.getElementById('reader-scrim'), null, 8000).catch(() => {});
    await shot('plan-read-1');

    // Ask again re-runs BOTH steps and prices both
    const planBefore = planKinds();
    await until('the answer after reload', () => document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length > 0, null, 20000).catch(() => {});
    await press('[data-ans-reask]', 'last');
    await until('the Ask again dialog', () => !!document.querySelector('#reader-root .mdl') && /up to/.test(document.querySelector('#reader-root .mdl').textContent), null, 8000);
    const rowPrice = await page.evaluate(() => { const m = /up to ([\d.]+) ¢\s*an answer/.exec(document.querySelector('#reader-root .mdl').textContent); return m ? '$' + Number(m[1]) / 100 : ''; });
    step('★ PLAN: Ask again\'s per-model rows say a two-step range, higher than a small brain\'s ("' + rowPrice + '")', rowPrice !== '' && hi(rowPrice) > hi(small.cost), JSON.stringify({ rowPrice, small: small.cost, big: big.cost }));
    await key('Escape', 'Escape', 27);
    await until('the dialog closed', () => !document.querySelector('#reader-root .mdl'), null, 5000).catch(() => {});

    // a fallback: the planner's reply cannot be read → matching words, said on the answer's face
    await ask('ARCHIVEQ PLANBAD what is in the archive?');
    const fbFace = await lastFace();
    step('★ PLAN: a planner reply that cannot be read → the fallback sentence is on the answer\'s face', fbFace.includes('Pages were chosen by matching words — choosing pages from the wiki’s cards failed (the reply could not be read).'), fbFace.slice(-400));
    step('PLAN: …and the failed step 1 was billed, so the cost line still says its part', /\(choosing pages \$[\d.]+ · answer \$[\d.]+\)/.test(fbFace), fbFace.slice(-300));
    await ask('ARCHIVEQ PLANDOWN what else is in the archive?');
    const fb2 = await lastFace();
    step('PLAN: a planner call that failed outright says so ("the AI call failed") and bills no first part', fb2.includes('(the AI call failed)') && !/choosing pages \$/.test(fb2), fb2.slice(-300));
    const planAfter = planKinds();
    // fix round R3: a failed planning model (Flash 3.8) is followed by ONE more try on the answer's model, never a third
    // (retired pin: "Ask again and both fallback asks each made exactly one page-choosing call (never re-asked)")
    const planModels = readFileSync(stubLog, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.kind === 'plan').slice(planBefore).map((x) => x.model);
    step('PLAN: both fallback asks each made exactly two page-choosing calls — the planning model, then the answer\'s model — never a third', planAfter - planBefore === 4
      && JSON.stringify(planModels) === JSON.stringify(['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.5-flash-lite']), 'plan calls since Ask again: ' + JSON.stringify(planModels));

    // a failure after step 1 was billed says what step 1 cost
    await press('#chat-input');
    await typeText('ARCHIVEQ FAIL answer fails after the pages were chosen');
    await press('#chat-send-btn');
    await until('the failed turn', () => document.querySelectorAll('.chat-msg-error').length > 0 && !document.querySelector('#chat-send-btn[data-send-stop]'), null, 60000);
    const failFace = await page.evaluate(() => { const all = [...document.querySelectorAll('.chat-msg-error')]; const l = all[all.length - 1]; return l ? l.textContent.replace(/\s+/g, ' ') : ''; });
    step('★ PLAN: an answer that fails after step 1 was billed says what choosing the pages cost', /Choosing the pages to read was already billed: \$[\d.]+\./.test(failFace), failFace.slice(0, 300));

    // a small brain is unchanged: one call, no parts, nothing about choosing pages
    await toDomain('early-computing');
    const smallBefore = planKinds();
    await ask('How did the Analytical Engine read its program?');
    const smallFace = await lastFace();
    step('★ PLAN: a small brain makes ONE call — no page-choosing call, no parts on the cost line, no "matching words" sentence', planKinds() === smallBefore && !/choosing pages|matching words/.test(smallFace), smallFace.slice(-200));
  }

  step('no call reached any host but the stub', !readFileSync(stubLog, 'utf8').includes('blocked'), readFileSync(stubLog, 'utf8').slice(0, 300));
  step('every model call was answered by the stub (chat turns, the page-choosing calls and the one Save to wiki run)', (() => {
    const kinds = readFileSync(stubLog, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).kind);
    return kinds.every((k) => k === 'chat' || k === 'compile' || k === 'plan') && kinds.filter((k) => k === 'compile').length === 1;
  })());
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
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-chat: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
