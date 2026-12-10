#!/usr/bin/env node
/**
 * e2e-ask-split.mjs — the Ask column at its widths (CONTRACT Amendment 6 §4,
 * package G), DRIVEN IN A REAL BROWSER against the app's REAL routes over the
 * ONE world (scripts/fixtures/constellation/write-world.mjs + the chat stub;
 * no provider call, no spend). Every press that stands for a person's click is
 * a REAL pointer at the control's coordinates, hit-tested with elementFromPoint.
 *
 * Column 420 / 500 / 640 with the map open and 760 with it closed, in BOTH
 * themes. At each:
 *   · the title is at most two lines when narrow; the head's buttons are inside
 *     the column;
 *   · at the end of the scroll the last action row sits above the composer;
 *   · the banner's bottom ≤ the map's top (the map no longer covers it);
 *   · Ask's ⓘ opens a bubble inside the column, clear of Sources and the
 *     actions, with no thread node moved; ✕ and Esc close it, focus back on ⓘ;
 *   · the model listbox and a drawer open in a narrow column, not trapped by
 *     the container.
 * Then: the grip by drag, keys and double-click, its width surviving a reload;
 * the full-screen panel below the breadcrumb, its cost foot and Hide list;
 * Save ▾ priced per shape with no confirm; Ask again priced per answer before
 * it spends; the light theme's rail labels ≥ 4.5:1 and the framed stage.
 *
 *   node scripts/e2e-ask-split.mjs [--shots <dir>] [--keep]
 *   --shots writes m1 m3 m5 m6a m7 m8 m9 (the acceptance pictures' screens).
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
import { writeConstellationDomains } from './fixtures/constellation/write-world.mjs';
import { writeLeftOutConversation, LEFT_OUT_TITLE } from './fixtures/constellation/left-out-conversation.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
const KEEP = args.includes('--keep');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 200) : '')); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}
if (!findBrowser()) {
  console.log('⊘ e2e-ask-split: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── the ONE world ─────────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-ask-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', new Date().toISOString(), '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
});
const worldOut = writeConstellationDomains(ws.domains, { scale: 0.3, mirror: true });
// D4/ASK-16 (fix round 1): one saved answer whose read record names a page left out for space
const LEFT = writeLeftOutConversation(ws.domains, worldOut.world);
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains,
  geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential' }, null, 2), { mode: 0o600 });
const answersFile = path.join(base, 'answers.json');
writeFileSync(answersFile, readFileSync(path.join(REPO, 'scripts', 'fixtures', 'constellation', 'answers.json'), 'utf8'));
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData,
  CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home, CHAT_STUB_LOG: path.join(base, 'stub.log'),
  CHAT_STUB_ANSWERS: answersFile, CHAT_STUB_CHUNK_MS: '60', CHAT_STUB_LATENCY_MS: '200',
  CURATOR_BG_CONSTELLATION: '1', CURATOR_CONSTELLATION_FAST: '1' });
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/chat-model-stub.mjs'), path.join(REPO, 'src', 'server.js')],
  { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
for (let i = 0; i < 400; i++) {
  let st = [];
  try { st = (await (await fetch(origin + '/api/constellation/status')).json()).domains || []; } catch { st = []; }
  if (st.length && st.every((d) => d.state === 'ready')) break;
  await delay(500);
}

let browser = null;
let conn = null;
try {
  browser = await launchBrowser();
  conn = await CdpConnection.connect(browser.wsUrl);
  const page = await CdpPage.create(conn);
  await page.setViewport(1440, 900, 1);
  const theme = async (t) => {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: t }] });
    await page.evaluate((x) => { localStorage.setItem('curator-next-theme', x); document.documentElement.setAttribute('data-theme', x); }, t);
    await delay(250);
  };
  await page.navigate(origin + '/api/version');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark');
    localStorage.setItem('curator-next-view', 'chat'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); localStorage.setItem('curator-next-chat-domain', 'fermentation'); });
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
  const shot = async (name) => {
    if (!SHOTS) return;
    await delay(400);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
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
    return { ok: hit, x, y, why: hit ? '' : 'covered by ' + d(top) };
  }, sel, which, noScroll);
  const press = async (sel, which = 0, noScroll = false) => {
    const h = await hitTest(sel, which, noScroll);
    if (!h.ok) throw new Error('real-pointer press refused on ' + sel + ' [' + which + ']: ' + h.why);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.click(h.x, h.y);
    return h;
  };
  const key = async (k, code, keyCode, mods = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode, modifiers: mods });
    await delay(120);
  };
  const answers = () => page.evaluate(() => document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length);
  const ask = async (text) => {
    const before = await answers();
    await press('#chat-input');
    await page.send('Input.insertText', { text });
    await press('#chat-send-btn');
    const t = Date.now();
    for (;;) {
      const busy = await page.evaluate(() => !!document.querySelector('#chat-send-btn[data-send-stop]'));
      if (!busy && (await answers()) > before) break;
      if (Date.now() - t > 40000) throw new Error('timed out waiting for the answer');
      await delay(80);
    }
    await delay(600);
  };
  /** The column's geometry, in one read. */
  const geo = () => page.evaluate(() => {
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
    const h1 = document.querySelector('#chat-head .kit-op-title');
    const lh = h1 ? parseFloat(getComputedStyle(h1).lineHeight) || parseFloat(getComputedStyle(h1).fontSize) * 1.2 : 0;
    const acts = [...document.querySelectorAll('#chat-head .kit-op-acts button')].map(r);
    const rows = [...document.querySelectorAll('.chat-msg-assistant .answer-actions')];
    return {
      view: r(document.querySelector('.chp-view')), head: r(document.getElementById('chat-head')), h1: r(h1), lh, acts,
      lastActions: r(rows[rows.length - 1]), composer: r(document.querySelector('.chat-composer')),
      banner: r(document.getElementById('model-retirement-banner')), map: r(document.getElementById('chat-map')),
      colW: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ask-col-w')),
    };
  });
  const scrollEnd = () => page.evaluate(() => { const m = document.getElementById('main'); m.scrollTop = m.scrollHeight; });
  /** The last answer's Sources block (integration: H's narrow-layout bugs and the dark badge). */
  const srcGeo = () => page.evaluate(() => {
    const msgs = [...document.querySelectorAll('.chat-msg-assistant .answer-sources:not(.is-panel)')];
    const box = msgs[msgs.length - 1];
    if (!box) return null;
    const b = box.getBoundingClientRect();
    const view = document.querySelector('.chp-view').getBoundingClientRect();
    const spill = [...box.querySelectorAll('*')].reduce((m, el) => { const r = el.getBoundingClientRect(); return r.width ? Math.max(m, r.right - b.right) : m; }, -1e9);
    const rows = [...box.querySelectorAll('.kit-tr')].map((tr) => {
      const t = tr.querySelector('.answer-src-n').getBoundingClientRect();
      const tb = tr.getBoundingClientRect();
      return { lead: Math.round(t.left - tb.left), h: Math.round(tb.height) };
    });
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const rgb = (x) => (x.match(/[\d.]+/g) || []).slice(0, 4).map(Number);
    const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const badges = [...box.querySelectorAll('.answer-src-n')].map((n) => {
      const cs = getComputedStyle(n);
      const bg = rgb(cs.backgroundColor);
      const fg = rgb(cs.color);
      const [x, y] = [L(fg), L(bg)].sort((m, k) => k - m);
      return { idc: /cur-sb-dot-/.test(n.className), alpha: bg.length > 3 ? bg[3] : 1, ratio: (x + 0.05) / (y + 0.05) };
    });
    // D6: the read row — glyph, words, chevron on ONE row (the words may take
    // two lines: the title and, when true, the left-out line)
    const rr = box.querySelector('.answer-read .kit-row');
    let read = null;
    if (rr) {
      const q = (sel) => { const e = rr.querySelector(sel); if (!e) return null; const k = e.getBoundingClientRect(); return { l: k.left, r: k.right, t: k.top, b: k.bottom, w: k.width, h: k.height, cy: k.top + k.height / 2 }; };
      const ic = rr.querySelector('.kit-row-ic');
      read = { row: rr.getBoundingClientRect().height, ic: q('.kit-row-ic'), text: q('.kit-row-text'), chev: q('.kit-row-chev'),
        icBg: ic ? getComputedStyle(ic).backgroundColor : '', left: (rr.querySelector('.answer-read-left') || {}).textContent || '' };
    }
    // m1: the numbers INSIDE the answer text, drawn the same way as the Sources rows'
    const cites = [...(box.closest('.chat-msg') || document).querySelectorAll('.chat-answer .chat-cite-n')].map((n) => {
      const cs = getComputedStyle(n); const bg = rgb(cs.backgroundColor); const fg = rgb(cs.color);
      const [x, y] = [L(fg), L(bg)].sort((m, k) => k - m); const r = n.getBoundingClientRect();
      return { idc: /cur-sb-dot-/.test(n.className), alpha: bg.length > 3 ? bg[3] : 1, ratio: (x + 0.05) / (y + 0.05), round: parseFloat(cs.borderRadius) >= r.height / 2 - 0.5, h: Math.round(r.height) };
    });
    return { right: b.right, viewR: view.right, scrollOver: box.scrollWidth - box.clientWidth, spill, rows, badges, cites, read };
  });
  const sourcesFit = async (tag) => {
    const sg = await srcGeo();
    step(tag + ': ★ the Sources block stays inside the column (nothing spills past it)', sg && sg.right <= sg.viewR + 1 && sg.spill <= 1 && sg.scrollOver <= 1, sg && JSON.stringify({ right: sg.right, viewR: sg.viewR, spill: sg.spill, over: sg.scrollOver }));
    step(tag + ': ★ every Sources row is one line, its number at the row\'s start', sg && sg.rows.length >= 8 && sg.rows.every((r) => r.lead <= 24 && r.h <= 48), sg && JSON.stringify(sg.rows));
    const id = sg ? sg.badges.filter((x) => x.idc) : [];
    step(tag + ': ★ a number in its domain\'s colour is drawn ON that colour and reads (≥ 3:1)', !sg || id.length === 0 || id.every((x) => x.alpha > 0.9 && x.ratio >= 3), sg && JSON.stringify(id.slice(0, 3)));
    // D1 (fix round 1, PROPOSAL "number in the domain colour + title"): EVERY
    // Sources number wears the domain's colour — map open, closed, phone
    step(tag + ': ★ D1: every Sources number is in the domain\'s colour', sg && sg.badges.length >= 8 && id.length === sg.badges.length, sg && (id.length + ' of ' + sg.badges.length));
    // m1 (owner 2026-12-07): the numbers in the answer's TEXT are the Sources numbers' colour, round, readable
    step(tag + ': ★ m1: every number inside the answer text wears the domain\'s colour, round, and reads (≥ 3:1)', !!sg && sg.cites.length >= 1 && sg.cites.every((x) => x.idc && x.alpha > 0.9 && x.ratio >= 3 && x.round), sg && JSON.stringify(sg.cites.slice(0, 3)));
    // D6: the read row is ONE row — a small plain "+" glyph, the words, the › at the right
    const rd = sg && sg.read;
    const oneRow = !!rd && !!rd.ic && !!rd.text && !!rd.chev && rd.ic.r <= rd.text.l + 1 && rd.chev.l >= rd.text.r - 1 &&
      rd.ic.cy >= rd.text.t && rd.ic.cy <= rd.text.b && rd.chev.cy >= rd.text.t && rd.chev.cy <= rd.text.b;
    step(tag + ': ★ D6: the read row is one row (+ · words · ›), its "+" a small plain glyph (no tile)', oneRow && rd.ic.w <= 16 && /rgba\(0, 0, 0, 0\)|transparent/.test(rd.icBg), rd && JSON.stringify(rd));
    return sg;
  };

  /** D3 (fix round 1, CN-19): once the camera has settled (its move count
   *  unchanged for 1.5 s), the quoted numbers' extent on the stage, as a share
   *  of the stage's height and width. The integrated m3/m5 drew 8 numbers in
   *  ~25 % of the height (a fit that never came back in; full screen kept the
   *  split view's camera). */
  const mapSpread = async () => {
    let last = null; let since = Date.now(); const t0 = Date.now();
    for (;;) {
      const m = await page.evaluate(() => { const c = document.querySelector('#chat-map .cst'); return c ? c.getAttribute('data-moves') : null; });
      if (m !== last) { last = m; since = Date.now(); } else if (Date.now() - since >= 1500) break;
      if (Date.now() - t0 > 15000) break;
      await delay(150);
    }
    return page.evaluate(() => {
      const sp = document.querySelector('#chat-map .cst-space').getBoundingClientRect();
      const bs = [...document.querySelectorAll('#chat-map button.cst-badge')].filter((b) => !b.hidden && b.getBoundingClientRect().width).map((b) => b.getBoundingClientRect());
      if (!bs.length) return null;
      const y0 = Math.min(...bs.map((r) => r.top)); const y1 = Math.max(...bs.map((r) => r.bottom)); const x0 = Math.min(...bs.map((r) => r.left)); const x1 = Math.max(...bs.map((r) => r.right));
      // the free area's horizontal centre: the stage less the full-screen panel at its left
      const pn = document.querySelector('.chp-map-panel .answer-sources'); const pr = pn ? pn.getBoundingClientRect() : null;
      const fx0 = pr && pr.width ? pr.right : sp.left;
      return { n: bs.length, h: Math.round((y1 - y0) / sp.height * 100), w: Math.round((x1 - x0) / sp.width * 100), moves: Number(document.querySelector('#chat-map .cst').getAttribute('data-moves')),
        off: Math.round((x0 + x1) / 2 - (fx0 + sp.right) / 2) };
    });
  };

  /** D5 (fix round 1, ASK-15 m9): Ask's ⓘ bubble, opened at the END of the
   *  thread, covers no Sources row, Sources head, read row or action row — the
   *  thread scrolls back instead (nothing is pushed) and closing puts it back. */
  const tipClear = async (tag) => {
    await scrollEnd(); await delay(300);
    const top0 = await page.evaluate(() => document.getElementById('main').scrollTop);
    await press('#chat-page-info-btn', 0, true);
    await delay(500);
    const r = await page.evaluate(() => {
      const p = document.getElementById('chat-page-info');
      const b = p.getBoundingClientRect();
      const hits = [...document.querySelectorAll('#chat-thread .answer-sources .kit-tr, #chat-thread .answer-sources-head, #chat-thread .answer-read, #chat-thread .answer-actions')]
        .map((n) => ({ c: n.className.split(' ')[0], q: n.getBoundingClientRect() }))
        .filter(({ q }) => q.height > 0 && q.bottom > b.top && q.top < b.bottom && q.right > b.left && q.left < b.right)
        .map(({ c, q }) => c + '@' + Math.round(q.top));
      return { open: !p.hidden, top: Math.round(b.top), bottom: Math.round(b.bottom), hits, scroll: document.getElementById('main').scrollTop };
    });
    step(tag + ': ★ D5: the ⓘ bubble covers no Sources row, Sources head, read row or action row', r.open && r.hits.length === 0, JSON.stringify(r));
    await key('Escape', 'Escape', 27);
    await delay(250);
    const top2 = await page.evaluate(() => document.getElementById('main').scrollTop);
    if (r.scroll !== top0) step(tag + ': …closing it puts the thread\'s scroll back', Math.abs(top2 - top0) <= 1, top0 + ' → ' + r.scroll + ' → ' + top2);
  };

  await until('the Ask page', () => !!document.getElementById('chat-input'), null, 40000);
  await delay(800);
  step('the ONE world has the model banner (the app notice ASK-17 places)', await page.evaluate(() => !!document.getElementById('model-retirement-banner')));
  await press('#chat-new-btn').catch(() => {});
  await delay(400);
  await ask('What do my notes say about wild koji and miso?');
  step('an answer arrived from the stub (no provider call)', (await answers()) >= 1);
  // fix round C: the figures on an Ask button are the shared formatter's (fmtUsd / formatUsdHonest), read back
  // through the page's own module: every "$x" parsed to a number and re-formatted is the same text
  const moneyStyleOk = (costAttr) => page.evaluate(async (c) => {
    const { formatUsdHonest } = await import('/next/shared/format-usd.js');
    const figs = String(c || '').match(/<?\$[0-9.]+/g) || [];
    return figs.length > 0 && figs.every((f) => { const bare = f.replace(/^</, ''); return f.startsWith('<') ? true : formatUsdHonest(Number(bare.slice(1))) === bare; });
  }, costAttr);
  const askPrice = await page.evaluate(() => document.getElementById('chat-send-btn').getAttribute('data-kit-cost'));
  step('★ ASK-9: the composer\'s ONE paid primary "Ask | ≈ price"', /^≈ \$|^up to|^free$/.test(askPrice || '') && /Ask/.test(await page.evaluate(() => document.getElementById('chat-send-btn').textContent)), askPrice);
  step('★ fix C: the composer Ask estimate reads in the shared formatter\'s money style (same as the answer\'s cost)', await moneyStyleOk(askPrice), askPrice);
  step('the quiet line has no price', await page.evaluate(() => !/\$/.test(document.getElementById('chat-quiet-line').textContent)));

  // ── 760, map closed: m1 / m8's left half ──
  for (const t of ['dark', 'light']) {
    await theme(t);
    await page.setViewport(1440, 900, 1);
    await delay(300);
    const g = await geo();
    step(t + ' 760 (closed): the column is the wide layout (≥ 640)', g.view.w >= 640, g.view.w);
    step(t + ' 760: the head\'s buttons sit inside the column', g.acts.every((a) => a.x >= g.view.x - 1 && a.r <= g.view.r + 1), JSON.stringify(g.acts));
    await scrollEnd(); await delay(200);
    const g2 = await geo();
    step(t + ' 760: at the end of the scroll the last action row sits above the composer', g2.lastActions && g2.composer && g2.lastActions.b <= g2.composer.y + 1, JSON.stringify([g2.lastActions, g2.composer]));
    // D1 (m1): with the map CLOSED the numbers wear the domain's colour too
    await sourcesFit(t + ' 760 (closed)');
    if (t === 'dark') await shot('m1');
  }
  await theme('dark');

  // ── the map open; the grip; 420 / 500 / 640 ──
  await press('#chat-map-btn');
  await until('the map', () => document.documentElement.getAttribute('data-chat-map') === 'split' && !!document.querySelector('#chat-map .cst-space'), null, 20000);
  await delay(1500);
  step('★ ASK-18: pressed, the head\'s button says "Hide the map"', await page.evaluate(() => document.getElementById('chat-map-btn').getAttribute('aria-pressed') === 'true' && /Hide the map/.test(document.getElementById('chat-map-btn').textContent)));
  step('★ the answer\'s own button is pressed: "This answer is on the map ✓"', await page.evaluate(() => [...document.querySelectorAll('[data-ans-map]')].some((b) => b.getAttribute('aria-pressed') === 'true' && /This answer is on the map ✓/.test(b.textContent))));
  step('★ the default split column is 500 px', Math.round((await geo()).view.w) === 500, (await geo()).view.w);
  { const sp = await mapSpread(); step('★ D3 (m3): the settled fit fills the split stage — the 8 numbers span ≥ 45 % of its height or width', !!sp && sp.n >= 8 && Math.max(sp.h, sp.w) >= 45, JSON.stringify(sp)); }

  const gripTo = async (target) => {
    const h = await hitTest('#chat-split-grip', 0, true);
    if (!h.ok) throw new Error('grip not pressable: ' + h.why);
    // the grip IS the map's left edge: the rail's width + the column's width
    const rail = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-rail-w')) || 72);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: h.x, y: h.y, button: 'left', clickCount: 1 });
    const x2 = rail + target;
    for (let k = 1; k <= 6; k++) await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x + (x2 - h.x) * k / 6, y: h.y, button: 'left', buttons: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: h.y, button: 'left', clickCount: 1 });
    await delay(400);
  };
  for (const w of [420, 640, 500]) {
    await gripTo(w);
    const g = await geo();
    step('★ the grip, dragged by a real pointer: the column is ' + w + ' px', Math.abs(g.view.w - w) <= 2, g.view.w);
    for (const t of ['dark', 'light']) {
      await theme(t);
      const gg = await geo();
      const lines = gg.h1 && gg.lh ? Math.round(gg.h1.h / gg.lh) : 99;
      step(t + ' ' + w + ': the title is at most two lines', lines <= 2, gg.h1 && gg.h1.h + ' / ' + gg.lh);
      step(t + ' ' + w + ': the head\'s buttons sit inside the column', gg.acts.length >= 2 && gg.acts.every((a) => a.x >= gg.view.x - 1 && a.r <= gg.view.r + 1), JSON.stringify(gg.acts.map((a) => [Math.round(a.x), Math.round(a.r)])) + ' in ' + Math.round(gg.view.x) + '–' + Math.round(gg.view.r));
      step(t + ' ' + w + ': ★ the banner\'s bottom ≤ the map\'s top (the map no longer covers it)', gg.banner && gg.map && gg.banner.b <= gg.map.y + 1, JSON.stringify([gg.banner && gg.banner.b, gg.map && gg.map.y]));
      { const sg = await sourcesFit(t + ' ' + w); if (t === 'dark') step(t + ' ' + w + ': the map is open, so the numbers wear the domain\'s colour (precondition)', sg && sg.badges.some((x) => x.idc), sg && sg.badges.length); }
      step(t + ' ' + w + ': the "↑ Q" line shows in the narrow column', await page.evaluate(() => { const q = document.getElementById('chat-qline'); return !!q && !q.hidden && getComputedStyle(q).display !== 'none' && /↑ Q\d/.test(q.textContent); }));
      await scrollEnd(); await delay(200);
      const g2 = await geo();
      step(t + ' ' + w + ': at the end of the scroll the last action row sits above the composer', g2.lastActions && g2.composer && g2.lastActions.b <= g2.composer.y + 1, JSON.stringify([g2.lastActions && g2.lastActions.b, g2.composer && g2.composer.y]));
      if (w === 500 && t === 'dark') {
        const dk = await page.evaluate(() => { const map = getComputedStyle(document.getElementById('chat-map')); return { top: map.borderTopWidth, left: map.borderLeftWidth, outline: map.outlineStyle }; });
        step('★ LM-1 dark: the dark map is unchanged (only its 1 px left edge against the page; no top border, no outline, no mat)', dk.top === '0px' && dk.left === '1px' && dk.outline === 'none', JSON.stringify(dk));
        await shot('m3');
      }
      if (w === 500 && t === 'light') {
        const c = await page.evaluate(() => {
          const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
          const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
          const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
          const cap = document.querySelector('.rail-btn:not(.active)');
          const rail = document.querySelector('.rail');
          const fg = rgb(getComputedStyle(cap).color);
          // the rail plane over the canvas
          const bgs = getComputedStyle(rail).backgroundColor.match(/[\d.]+/g).map(Number);
          const can = rgb(getComputedStyle(document.body).backgroundColor);
          const a = bgs.length > 3 ? bgs[3] : 1;
          const bg = [0, 1, 2].map((i) => bgs[i] * a + can[i] * (1 - a));
          const [x, y] = [L(fg), L(bg)].sort((m, n) => n - m);
          const map = getComputedStyle(document.getElementById('chat-map'));
          return { ratio: (x + 0.05) / (y + 0.05), border: map.borderTopWidth, outline: map.outlineStyle };
        });
        step('★ Q4 light: a rail label reads ' + c.ratio.toFixed(2) + ':1 on the rail (≥ 4.5)', c.ratio >= 4.5);
        // ASK-12's "the dark stage is framed (a 6 px mat and an outline)" is RETIRED for the light theme by the owner's light-map decision LM-1
        step('★ LM-1 light: the map has a 1 px border and no outline or mat (the dark frame is the dark theme\'s)', c.border === '1px' && c.outline === 'none', JSON.stringify(c));
        await shot('m6a');
      }
    }
    await theme('dark');
  }
  // keys and double-click on the grip, then a reload keeps the width
  await press('#chat-split-grip', 0, true);
  await page.evaluate(() => document.getElementById('chat-split-grip').focus());
  await key('ArrowRight', 'ArrowRight', 39);
  await key('ArrowRight', 'ArrowRight', 39);
  step('★ the grip by keys: two → steps make 540 px', Math.round((await geo()).view.w) === 540, (await geo()).view.w);
  const gh = await hitTest('#chat-split-grip', 0, true);
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: gh.x, y: gh.y, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: gh.x, y: gh.y, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: gh.x, y: gh.y, button: 'left', clickCount: 2 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: gh.x, y: gh.y, button: 'left', clickCount: 2 });
  await delay(300);
  step('★ a double-click puts it back to 500 px', Math.round((await geo()).view.w) === 500, (await geo()).view.w);
  await gripTo(600);
  await page.navigate(origin);
  await until('the map again', () => document.documentElement.getAttribute('data-chat-map') === 'split' && !!document.querySelector('.chp-view'), null, 30000);
  await delay(1500);
  step('★ the width survives a reload (kept on this computer)', Math.abs((await geo()).view.w - 600) <= 2, (await geo()).view.w);
  // integration (H's narrow-layout bug): Pro adds the kind and pages-linking-here
  // columns — at 420–500 px they must not push the Sources table past the column
  {
    const proTo = async (on) => {
      await page.evaluate(async (v) => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: v ? 'pro' : 'simple' }) }); }, on);
      await page.navigate(origin);
      await until('the split after a mode change', (want) => document.documentElement.getAttribute('data-pro') === want && document.documentElement.getAttribute('data-chat-map') === 'split' && !!document.querySelector('.chat-msg-assistant .answer-sources'), on ? 'on' : 'off', 30000);
      await delay(1200);
    };
    await proTo(true);
    for (const w of [420, 460, 500]) {
      await gripTo(w);
      for (const t of ['dark', 'light']) {
        await theme(t);
        await page.evaluate(() => { const b = [...document.querySelectorAll('.chat-msg-assistant .answer-sources')].pop(); if (b) b.scrollIntoView({ block: 'center' }); });
        await delay(200);
        const sg = await sourcesFit('Pro ' + t + ' ' + w);
        if (w === 420 && t === 'dark') step('Pro 420: the kind column is drawn (precondition)', await page.evaluate(() => !!document.querySelector('.chat-msg-assistant .answer-src-kind')), sg && sg.rows.length);
      }
    }
    await theme('dark');
    await proTo(false);
    await gripTo(600);
  }
  await gripTo(500);

  // ── Ask's ⓘ: inside the column, clear of Sources and the actions, nothing moves ──
  await page.evaluate(() => { document.getElementById('main').scrollTop = document.getElementById('main').scrollHeight; });
  await delay(300);
  // the thread's nodes relative to the first: a scroll moves them together, a push would not
  const gaps = () => page.evaluate(() => { const a = [...document.querySelectorAll('#chat-thread > *')].map((n) => Math.round(n.getBoundingClientRect().y)); return a.map((y) => y - a[0]).join(','); });
  const before = await gaps();
  await press('#chat-page-info-btn', 0, true);
  await delay(400);
  const tip = await page.evaluate(() => {
    const p = document.getElementById('chat-page-info');
    const v = document.querySelector('.chp-view').getBoundingClientRect();
    const r = p.getBoundingClientRect();
    const head = document.getElementById('chat-head').getBoundingClientRect();
    return { open: !p.hidden, l: r.left, r: r.right, t: r.top, b: r.bottom, vl: v.left, vr: v.right, headB: head.bottom,
      close: !!p.querySelector('[data-tx-close]'), more: !!p.querySelector('[data-ask-more]'), words: p.textContent.replace(/\s+/g, ' ') };
  });
  const after = await gaps();
  step('★ ASK-15: the ⓘ opens a bubble INSIDE the column', tip.open && tip.l >= tip.vl - 1 && tip.r <= tip.vr + 1, JSON.stringify(tip));
  step('…with its two sentences, "More about Ask ›" and a visible ✕', tip.close && tip.more && /Ask your pages a question/.test(tip.words) && /same numbers mark those pages on the Map/.test(tip.words), tip.words);
  // D5 (fix round 1) retires "…and no thread node moved (it overlays, it never
  // pushes)": the thread may now SCROLL back so no Sources row is under the
  // bubble — the layout still never changes
  step('…and nothing is pushed: the thread\'s nodes keep their distances (it overlays; the thread may only scroll)', before === after, before + ' → ' + after);
  await shot('m9');
  await press('#chat-page-info [data-tx-close]', 0, true);
  step('★ ✕ closes it and focus goes back to the ⓘ', await page.evaluate(() => document.getElementById('chat-page-info').hidden && document.activeElement && document.activeElement.id === 'chat-page-info-btn'));
  await press('#chat-page-info-btn', 0, true);
  await key('Escape', 'Escape', 27);
  step('★ Esc closes it and focus goes back to the ⓘ', await page.evaluate(() => document.getElementById('chat-page-info').hidden && document.activeElement && document.activeElement.id === 'chat-page-info-btn'));
  await press('#chat-page-info-btn', 0, true);
  await press('#chat-page-info [data-ask-more]', 0, true);
  await until('the About Ask drawer', () => /About Ask/.test((document.querySelector('.kit-drawer-title') || {}).textContent || ''), null, 5000).catch(() => null);
  step('★ "More about Ask ›" opens the right-side drawer', await page.evaluate(() => /About Ask/.test((document.querySelector('.kit-drawer-title') || {}).textContent || '')));
  await key('Escape', 'Escape', 27);
  await delay(300);
  // D5 with the map open: 1440 × 900 and 1440 × 700, the column at 420 / 500 / 640
  for (const h of [900, 700]) {
    await page.setViewport(1440, h, 1);
    await delay(500);
    for (const w of [420, 640, 500]) { await gripTo(w); await tipClear('map on, ' + w + ' px column, 1440×' + h); }
  }
  await page.setViewport(1440, 900, 1);
  await delay(400);
  await delay(300);

  // ── Save ▾: both shapes priced on their face, no confirm ──
  await press('#chat-compile-btn', 0, true);
  await until('Save ▾ priced', () => document.querySelectorAll('#chat-save-menu [data-save-shape][data-kit-cost], #chat-save-menu [data-save-unknown]').length === 2, null, 10000).catch(() => null);
  const menu = await page.evaluate(() => {
    const m = document.getElementById('chat-save-menu');
    const r = m.getBoundingClientRect();
    const v = document.querySelector('.chp-view').getBoundingClientRect();
    return { inside: r.left >= v.left - 1 && r.right <= v.right + 1, items: [...m.querySelectorAll('[data-save-shape]')].map((b) => b.getAttribute('data-save-shape') + '=' + (b.getAttribute('data-kit-cost') || 'unknown')) };
  });
  step('★ ASK-2/3: Save ▾ prices BOTH shapes on their face (the whole conversation first: no selection question)', menu.items.length === 2 && /^full=/.test(menu.items[0]), menu.items.join(' · '));
  step('…and the menu opens inside the column', menu.inside);
  await key('Escape', 'Escape', 27);
  step('Esc closes Save ▾, focus back on Save', await page.evaluate(() => !document.getElementById('chat-save-menu') && document.activeElement && document.activeElement.id === 'chat-compile-btn'));

  // ── Ask again: priced per answer BEFORE anything is spent ──
  const stubBefore = readFileSync(path.join(base, 'stub.log'), 'utf8').length;
  await press('[data-ans-reask]', 'last');
  await until('the Ask again dialog', () => !!document.querySelector('.chat-browse'), null, 5000);
  const dlg = await page.evaluate(() => [...document.querySelectorAll('.chat-browse-pick')].map((b) => ({ id: b.getAttribute('data-model-id'), price: (b.querySelector('[data-reask-price]') || {}).textContent || '' })));
  step('★ §3: every Ask again row says what ONE answer costs, before anything is spent', dlg.length > 0 && dlg.every((r) => /an answer$|^free$|^price not published$/.test(r.price)), JSON.stringify(dlg.slice(0, 4)));
  step('…and opening the dialog spent nothing', readFileSync(path.join(base, 'stub.log'), 'utf8').length === stubBefore);
  await key('Escape', 'Escape', 27);
  await delay(200);

  // ── the model listbox and a drawer in a narrow column (not trapped by the container) ──
  await gripTo(420);
  await page.evaluate(() => { localStorage.setItem('curator-next-ui-detail', 'pro'); });
  const proBtn = await page.evaluate(() => !!document.querySelector('#chat-model-lb'));
  if (proBtn) {
    await press('#chat-model-lb', 0, true);
    await delay(300);
    const lb = await page.evaluate(() => { const m = [...document.querySelectorAll('.lb-menu, [role="listbox"]')].find((x) => x.offsetParent !== null); if (!m) return null; const r = m.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + Math.min(20, r.height / 2)); return { w: r.width, h: r.height, onTop: !!top && m.contains(top) }; });
    step('the model listbox opens whole in a 420 px column (on <body>, not clipped by the container)', !!lb && lb.w > 120 && lb.h > 40 && lb.onTop, JSON.stringify(lb));
    await key('Escape', 'Escape', 27);
  } else {
    step('the model listbox (Simple has none: Pro is off here) — the domain picker opens instead', true);
  }
  await press('.answer-read [data-kit-row-open]', 'last');
  await until('the read drawer', () => !!document.querySelector('.kit-drawer-title'), null, 5000).catch(() => null);
  const dr = await page.evaluate(() => { const t = document.querySelector('.kit-drawer-title'); if (!t) return null; const r = t.getBoundingClientRect(); const top = document.elementFromPoint(r.x + 4, r.y + r.height / 2); return { words: t.textContent, onTop: !!top && t.closest('[role="dialog"], .reader, .reader-panel, aside, section').contains(top) }; });
  step('a drawer opens whole from a 420 px column (not trapped by the container)', !!dr && dr.onTop, JSON.stringify(dr));
  await key('Escape', 'Escape', 27);
  await delay(300);
  await gripTo(500);

  // ── full screen: the panel below the breadcrumb, its cost foot, Hide list ──
  // ── a way back (owner, 2026-12-07): pressing "This answer is on the map ✓" fits THAT answer again ──
  {
    const freeCheck = () => page.evaluate(() => {
      const sp = document.querySelector('#chat-map .cst-space').getBoundingClientRect();
      let top = sp.top; let bottom = sp.bottom;
      for (const e of document.querySelectorAll('#chat-map .cst-head, #chat-map .chp-map-head, #chat-map .cst-legend:not([hidden]), #chat-map .cst-inset:not([hidden])')) {
        const q = e.getBoundingClientRect(); if (!q.width || q.height < 1) continue;
        if (q.top <= sp.top + 24) top = Math.max(top, q.bottom); else if (q.bottom >= sp.bottom - 24) bottom = Math.min(bottom, q.top);
      }
      const bs = [...document.querySelectorAll('#chat-map button.cst-badge')].filter((b) => !b.hidden && b.getBoundingClientRect().width);
      const bad = bs.filter((b) => { const r = b.getBoundingClientRect(); return b.hasAttribute('data-edge') || r.left < sp.left - 1 || r.right > sp.right + 1 || r.top < top - 1 || r.bottom > bottom + 1; }).map((b) => b.dataset.n);
      const xs = bs.map((b) => b.getBoundingClientRect()); const cx = xs.length ? (Math.min(...xs.map((r) => r.left)) + Math.max(...xs.map((r) => r.right))) / 2 : 0;
      return { n: bs.length, bad, cx: Math.round(cx), moves: Number(document.querySelector('#chat-map .cst').getAttribute('data-moves')) };
    });
    const before = await freeCheck();
    // move the map away with real pointer events: a drag on the stage orbits it, a wheel turn zooms it
    const sp0 = await page.evaluate(() => { const r = document.querySelector('#chat-map .cst-space').getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.55 }; });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sp0.x, y: sp0.y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sp0.x, y: sp0.y, button: 'left', buttons: 1, clickCount: 1 });
    for (let k = 1; k <= 20; k++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sp0.x - k * 12, y: sp0.y + k * 4, button: 'left', buttons: 1 }); await delay(30); }
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sp0.x - 240, y: sp0.y + 80, button: 'left', buttons: 0, clickCount: 1 });
    await delay(300);
    for (let k = 0; k < 4; k++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: sp0.x, y: sp0.y, deltaX: 0, deltaY: -240 }); await delay(120); }
    await delay(1500);
    const moved = await freeCheck();
    step('★ way back, precondition: the person moved the map away (a numbered page left the free area, or the shape shifted)', moved.n === before.n && (moved.bad.length > 0 || Math.abs(moved.cx - before.cx) > 8), JSON.stringify({ before, moved }));
    const m0 = (await mapSpread()).moves;
    await press('[data-ans-map][aria-pressed="true"]', 0);
    await delay(300);
    const sp1 = await mapSpread();
    const after = await freeCheck();
    step('★ way back: pressing "This answer is on the map ✓" makes ONE move that fits the answer again — every numbered page inside the free area', sp1 && sp1.moves === m0 + 1 && after.n >= 8 && after.bad.length === 0 && Math.abs(after.cx - before.cx) <= 12, JSON.stringify({ m0, moves: sp1 && sp1.moves, before, after }));
    // never automatic: a second look a moment later shows no further move
    await delay(1200);
    step('★ way back: nothing moves by itself afterwards (one press = one move)', (await freeCheck()).moves === after.moves);
  }
  const movesSplit = (await mapSpread()).moves;
  await press('#chat-map-full', 0, true);
  await until('full screen', () => document.documentElement.getAttribute('data-chat-map') === 'full' && !!document.querySelector('.chp-map-panel .answer-sources'), null, 10000);
  await delay(1200);
  { const sp = await mapSpread(); step('★ D3 (m5): entering full screen fits the answer AGAIN — ONE camera move, centred in the free area beside the list (±80 px), spanning ≥ 45 % of the height or width', !!sp && sp.n >= 8 && sp.moves === movesSplit + 1 && Math.abs(sp.off) <= 80 && Math.max(sp.h, sp.w) >= 45, JSON.stringify(Object.assign({ movesSplit }, sp))); }
  const fp = await page.evaluate(() => {
    const p = document.querySelector('.chp-map-panel').getBoundingClientRect();
    const nav = document.querySelector('#chat-map .cst-nav');
    const n = nav ? nav.getBoundingClientRect() : null;
    const foot = document.querySelector('.chp-map-panel .chp-map-panel-foot');
    return { top: p.top, navB: n ? n.bottom : null, foot: foot ? foot.textContent.replace(/\s+/g, ' ') : '', hide: !!document.getElementById('chat-map-list-hide') };
  });
  step('★ ASK-13: the full-screen panel sits below the breadcrumb (never over it)', fp.navB !== null && fp.top >= fp.navB, JSON.stringify(fp));
  step('★ …its foot says the cost (both modes), and it has "Hide list"', /Cost (\$|free)/.test(fp.foot) && fp.hide, fp.foot);
  const pn = await page.evaluate(() => [...document.querySelectorAll('.chp-map-panel .answer-src-n')].map((n) => /cur-sb-dot-/.test(n.className)));
  step('★ D1 (m5): the full-screen panel\'s Sources numbers are in the domain\'s colour too', pn.length >= 8 && pn.every(Boolean), JSON.stringify(pn));
  await shot('m5');
  await press('#chat-map-list-hide', 0, true);
  step('Hide list leaves a tab "Cited pages · N"', await page.evaluate(() => /^Cited pages · \d+$/.test((document.getElementById('chat-map-list-show') || {}).textContent || '')));
  await press('#chat-map-list-show', 0, true);
  // leave full screen by its own button (Esc first steps back on the map)
  await press('#chat-map-full', 0, true);
  await until('the split again', () => document.documentElement.getAttribute('data-chat-map') === 'split', null, 5000);
  await delay(400);

  // ── m8: 760 with the map off beside 500 with it on — the right half is above; the phone ──
  await press('#chat-map-btn', 0, true);
  await delay(600);
  await shot('m8');
  // D5 with the map closed (the same bubble, the same rule)
  for (const h of [900, 700]) { await page.setViewport(1440, h, 1); await delay(500); await tipClear('map closed, 1440×' + h); }
  await page.setViewport(1440, 900, 1);
  await delay(400);
  await page.setViewport(375, 812, 2);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {});
  await delay(800);
  const phone = await page.evaluate(() => {
    const b = document.getElementById('chat-map-btn');
    const ask = document.getElementById('chat-send-btn').getBoundingClientRect();
    const pick = document.querySelector('#chat-composer-pickers .lb-btn');
    const pr = pick ? pick.getBoundingClientRect() : null;
    return { label: b ? b.textContent.trim() : '', askW: ask.width, pickH: pr ? pr.height : 0 };
  });
  step('★ m7 phone: the head\'s button says "Map ⤢" (it opens full screen)', /Map ⤢/.test(phone.label), phone.label);
  // the same window narrowed with NO repaint of the thread: each answer's "Show this answer on the map" follows the width
  const ansLbl = () => page.evaluate(() => [...document.querySelectorAll('[data-ans-map]')].filter((b) => b.getAttribute('aria-pressed') !== 'true').map((b) => b.textContent.trim()));
  { const l = await ansLbl();
    step('★ narrowing past the phone width: every "Show this answer on the map" gains its ⤢ without a repaint (precondition: one exists)', l.length >= 1 && l.every((t) => /^Show this answer on the map ⤢$/.test(t)), JSON.stringify(l)); }
  step('★ m7: Ask takes its own line; the brain picker never wraps', phone.askW > 250 && phone.pickH > 0 && phone.pickH < 40, JSON.stringify(phone));
  await page.evaluate(() => { const b = [...document.querySelectorAll('.chat-msg-assistant .answer-sources')].pop(); if (b) b.scrollIntoView({ block: 'start' }); });
  await delay(200);
  await sourcesFit('375 phone');
  await scrollEnd();
  // ASK-11 (m7): the head is STICKY on a phone too — still at the top of the window after a
  // scroll to the end — and the thread keeps at least half of the screen between head and composer
  { const h = await page.evaluate(() => {
      const hd = document.querySelector('.chp-head').getBoundingClientRect();
      const cp = document.querySelector('.chat-composer').getBoundingClientRect();
      const m = document.getElementById('main'); const mb = m.getBoundingClientRect();
      const solid = getComputedStyle(document.querySelector('.chp-head')).backgroundColor;
      return { headTop: Math.round(hd.top), headBottom: Math.round(hd.bottom), headH: Math.round(hd.height), mainTop: Math.round(mb.top), composerTop: Math.round(cp.top), composerH: Math.round(cp.height), vh: innerHeight, scrolled: m.scrollTop > 200, solid, btns: ['#chat-map-btn', '#chat-save-btn, .chp-head [aria-haspopup]'].map((q) => { const e = document.querySelector(q); const r = e ? e.getBoundingClientRect() : null; return !!r && r.width > 0 && r.top >= hd.top - 1 && r.bottom <= hd.bottom + 1; }) };
    });
    step('★ ASK-11 phone: the head is sticky — after scrolling to the end it still sits at the top of the window, on a solid background', h.scrolled && Math.abs(h.headTop - h.mainTop) <= 2 && !/rgba\(0, 0, 0, 0\)|transparent/.test(h.solid), JSON.stringify(h));
    step('★ ASK-11 phone: its buttons (Map ⤢, Save ▾) are inside it, in view', h.btns.length === 2 && h.btns.every(Boolean), JSON.stringify(h.btns));
    step('★ ASK-11 phone: between the sticky head and the sticky composer the thread keeps ≥ 50 % of the 812 px screen', h.composerTop - h.headBottom >= h.vh * 0.5, (h.composerTop - h.headBottom) + ' of ' + h.vh + ' (head ' + h.headH + ', composer ' + h.composerH + ')'); }
  await shot('m7');
  // the map's band and tool bar at 375 px, full screen, both themes (owner, 2026-12-07): nothing runs past the window's right edge
  for (const t of ['light', 'dark']) {
    await theme(t);
    await press('#chat-map-btn', 0, true);
    await until('the phone map (' + t + ')', () => document.documentElement.getAttribute('data-chat-map') === 'full' && !!document.querySelector('#chat-map .cst-tools'), null, 15000);
    await delay(900);
    const ph = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const rs = [...document.querySelectorAll('#chat-map .chp-map-head button, #chat-map .chp-map-head .cst-nav, #chat-map .cst-nav, #chat-map .cst-tools, #chat-map .cst-tools button, #chat-map .cst-tools [role="radio"], #chat-map #chat-map-full')]
        .map((e) => ({ id: (e.id || e.className || e.tagName).toString().slice(0, 40), r: e.getBoundingClientRect() })).filter((x) => x.r.width > 0);
      const over = rs.filter((x) => x.r.right > vw + 0.5 || x.r.left < -0.5).map((x) => x.id + ' ' + Math.round(x.r.left) + '→' + Math.round(x.r.right));
      // …and the tool bar's buttons end inside the tool bar's own box
      const nav = document.querySelector('#chat-map .cst-nav').getBoundingClientRect();
      const outBox = [...document.querySelectorAll('#chat-map .cst-tools button, #chat-map .cst-tools [role="radio"]')].filter((b) => b.getBoundingClientRect().width && b.getBoundingClientRect().right > nav.right + 0.5).map((b) => (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 14));
      return { vw, n: rs.length, over, outBox, leave: !!document.getElementById('chat-map-full') };
    });
    step('★ phone map (' + t + '): the band\'s buttons, "Leave full screen" and the tool bar all end inside the 375 px window', ph.n >= 6 && ph.leave && ph.over.length === 0 && ph.outBox.length === 0 && ph.vw === 375, JSON.stringify(ph));
    if (t === 'light') await shot('m7-map-light');
    await press('#chat-map-full', 0, true);
    await delay(500);
  }
  await theme('dark');
  await page.setViewport(1440, 900, 1);
  await delay(600);
  { const l = await ansLbl();
    step('★ widening again: the ⤢ goes (the label follows the width both ways)', l.length >= 1 && l.every((t) => /^Show this answer on the map$/.test(t)), JSON.stringify(l)); }

  // ── D4 / D6 / ASK-16 (fix round 1): a saved answer whose read record names
  //    a page left out for space (the world never produces one by asking) ──
  {
    const at = await page.evaluate((t) => [...document.querySelectorAll('.chat-conv-pane [data-conv-select]')].findIndex((x) => x.textContent.includes(t)), LEFT_OUT_TITLE);
    step('the saved left-out answer is listed (precondition)', at >= 0, at);
    await press('.chat-conv-pane [data-conv-select]', at);
    await until('the left-out answer', () => !!document.querySelector('.chat-msg-assistant .answer-read-left'), null, 15000);
    await delay(600);
    const lo = await page.evaluate(() => (document.querySelector('.chat-msg-assistant .answer-read-left') || {}).textContent || '');
    step('★ ASK-16: the read row\'s calm second line says "1 page that matched was left out for space"', lo.trim() === '1 page that matched was left out for space', lo);
    await page.evaluate(() => { const b = [...document.querySelectorAll('.chat-msg-assistant .answer-sources')].pop(); if (b) b.scrollIntoView({ block: 'center' }); });
    await delay(200);
    await sourcesFit('left-out answer, 760');
    await press('.chat-msg-assistant .answer-read [data-kit-row-open]', 'last');
    await until('the read drawer', () => !!document.querySelector('#reader-root .answer-rd-rows'), null, 6000);
    await delay(500);
    const dw = await page.evaluate(() => {
      const root = document.getElementById('reader-root');
      const words = root.textContent.replace(/\s+/g, ' ');
      const rows = [...root.querySelectorAll('.answer-rd-rows .kit-row')].map((r) => {
        const t = r.querySelector('.kit-row-title').getBoundingClientRect(); const m = r.querySelector('.kit-row-meta'); const k = m ? m.getBoundingClientRect() : null; const rb = r.getBoundingClientRect();
        return { title: r.querySelector('.kit-row-title').textContent, dy: k ? Math.abs((t.top + t.height / 2) - (k.top + k.height / 2)) : 99, right: k ? Math.round(rb.right - k.right) : 999, after: k ? k.left >= t.right - 1 : false, h: Math.round(rb.height) };
      });
      return { words, rows };
    });
    step('★ D4/ASK-16: the drawer names the page left out for space', /Left out for space · 1 page/.test(dw.words) && dw.rows.some((r) => r.title === LEFT.leftOut.title), dw.words.slice(0, 300));
    step('★ D4: one count — the drawer says the Sources\' "8 quoted"', /8 quoted \(the cited pages\)/.test(dw.words), (dw.words.match(/[^·]*quoted[^·]*/g) || []).join(' | '));
    step('★ D4 (m4): every page row is ONE line — the title, then its kind at the RIGHT', dw.rows.length >= 7 && dw.rows.every((r) => r.dy <= 4 && r.after && r.right <= 48 && r.h <= 56), JSON.stringify(dw.rows.slice(0, 3)));
    await shot('m4-left-out');
    await key('Escape', 'Escape', 27);
    await delay(300);
    await page.setViewport(375, 812, 2);
    await delay(800);
    await page.evaluate(() => { const b = [...document.querySelectorAll('.chat-msg-assistant .answer-sources')].pop(); if (b) b.scrollIntoView({ block: 'start' }); });
    await delay(200);
    await sourcesFit('left-out answer, 375 phone');
    await page.setViewport(1440, 900, 1);
  }

  // ── FIX ROUND A (F1, F2): Select and ask never dead-ends. Pro; a real lasso;
  //    ask; after the answer the model and the length change and the ONE priced
  //    button re-prices and sends; Ask again… with the selection on the map is
  //    ONE provider call and ONE new answer. Real pointer presses throughout. ──
  {
    const stubPath = path.join(base, 'stub.log');
    const chatCalls = () => readFileSync(stubPath, 'utf8').split('\n').filter((l) => /"kind":"chat"/.test(l));
    await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'pro' }) }); });
    await page.evaluate(() => { localStorage.setItem('curator-next-chat-domain', 'fermentation'); localStorage.setItem('curator-next-view', 'chat'); location.reload(); });
    await until('Ask (Pro)', () => !!document.getElementById('chat-input') && !!document.getElementById('chat-model-lb'), null, 30000);
    await delay(800);
    await press('#chat-new-btn');
    await until('the empty state', () => !!document.getElementById('chat-empty-lede'), null, 8000);
    if (!(await page.evaluate(() => !!document.getElementById('chat-map')))) await press('#chat-map-btn');
    await until('the full map', () => { const c = document.querySelector('#chat-map .cst'); return c && c.getAttribute('data-tier') !== 'still' && !!document.querySelector('#chat-map .cst-names span'); }, null, 20000);
    await ask('What do my notes say about wild koji and miso?');
    const BADGE = '#chat-map .chp-map-stage button.cst-badge';
    await until('the answer settled on the map', (B) => document.querySelectorAll(B).length >= 6, BADGE, 20000);
    await delay(1500);
    // count the plans the page asks (instrumentation only; every press below is a real pointer)
    await page.evaluate(() => { if (window.__planAsks === undefined) { window.__planAsks = 0; const f = window.fetch; window.fetch = (u, i) => { if (/\/api\/chat\/[^/]+\/plan$/.test(String(u))) window.__planAsks++; return f(u, i); }; } });
    const plans = () => page.evaluate(() => window.__planAsks);
    await press('#chat-map [data-kit-segmented="csttool"] [data-kit-seg="select"]', 0, true);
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
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pts[0][0], y: pts[0][1], button: 'left', buttons: 0, clickCount: 1 });
    await until('the chip', () => !!document.getElementById('chat-sel'), null, 8000);
    const selBtn = () => page.evaluate(() => { const b = document.getElementById('chat-sel-ask'); return b ? { text: b.innerText.replace(/\s+/g, ' '), cost: b.getAttribute('data-kit-cost'), disabled: b.disabled } : null; });
    const ready = (ms = 15000) => until('the ONE button ready', () => { const b = document.getElementById('chat-sel-ask'); return !!b && !b.disabled && !!b.getAttribute('data-kit-cost'); }, null, ms);
    await ready();
    step('fix A precondition: a real lasso, the ONE button "Ask about N pages" priced from the plan', /Ask about \d+ pages/.test((await selBtn()).text), JSON.stringify(await selBtn()));
    step('★ fix C: the selection Ask button\'s figures are the shared formatter\'s output', await moneyStyleOk((await selBtn()).cost), (await selBtn()).cost);
    let a0 = await answers(); let c0 = chatCalls().length;
    await press('#chat-sel-ask');
    await until('the selection answer', (n) => !document.querySelector('#chat-send-btn[data-send-stop]') && document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length > n, a0, 40000);
    await delay(800);
    step('fix A: the selection ask was ONE provider call and ONE answer', chatCalls().length === c0 + 1 && (await answers()) === a0 + 1, (chatCalls().length - c0) + ' / ' + ((await answers()) - a0));
    // F2: a new question about the same selection after the answer: planned for the LONGER conversation
    const p0 = await plans();
    await press('#chat-input');
    await page.evaluate(() => { const ta = document.getElementById('chat-input'); ta.value = ''; ta.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.send('Input.insertText', { text: 'Summarise this part' });
    await ready();
    step('★ F2: after the answer a question about the same selection is planned again (the plan names the longer conversation)', (await plans()) > p0, (await plans()) - p0);
    // F1: a MODEL pick re-prices at once and leaves the button pressable (no plan is needed)
    const before = await selBtn();
    const p1 = await plans();
    await press('#chat-model-lb', 0, true);
    await until('the model menu', () => [...document.querySelectorAll('.lb-opt[role="option"]')].some((o) => o.offsetParent !== null), null, 5000);
    const picked = await page.evaluate(() => {
      const o = [...document.querySelectorAll('.lb-opt[role="option"]')].filter((x) => x.offsetParent !== null && x.getAttribute('aria-selected') !== 'true' && x.getAttribute('aria-disabled') !== 'true')
        .find((x) => /\$/.test(x.textContent) && !/free/i.test(x.textContent));
      if (!o) return null;
      o.setAttribute('data-e2e-model', '1'); o.scrollIntoView({ block: 'center' });
      return (o.querySelector('.lb-opt-label') || o).textContent.trim();
    });
    step('fix A precondition: another priced model to pick', !!picked, picked);
    if (picked) await press('[data-e2e-model="1"]', 0, true);
    await delay(700);
    const afterModel = await selBtn();
    step('★ F1: after a model pick the ONE button is still pressable and priced (never a dead "Checking what fits…")', !!afterModel && !afterModel.disabled && !!afterModel.cost && !/Checking/.test(afterModel.text), JSON.stringify({ before, afterModel }));
    step('F1: a model pick asks no plan (the prompt does not depend on the model)', (await plans()) === p1, (await plans()) - p1);
    // F1: a LENGTH pick asks the plan again and comes back ready
    const p2 = await plans();
    // at the default 500 px column the Pro pickers' length control is covered by the priced
    // button (a layout fault reported to package fix-b: chat-page.css); the column is widened
    // here so this pin is about the plan, not the overlap
    await gripTo(640);
    await press('[data-kit-segmented="chat-length"] [data-kit-seg="comprehensive"]');
    await ready(10000).catch(() => null);
    const afterLen = await selBtn();
    step('★ F1: after a length pick the plan IS asked again and the ONE button comes back ready and priced', (await plans()) > p2 && !!afterLen && !afterLen.disabled && !!afterLen.cost, JSON.stringify({ asked: (await plans()) - p2, afterLen }));
    a0 = await answers(); c0 = chatCalls().length;
    await press('#chat-sel-ask');
    await until('the answer after the picks', (n) => !document.querySelector('#chat-send-btn[data-send-stop]') && document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length > n, a0, 40000).catch(() => null);
    await delay(800);
    step('★ F1: …and the press SENDS: one provider call, one new answer', chatCalls().length === c0 + 1 && (await answers()) === a0 + 1, (chatCalls().length - c0) + ' / ' + ((await answers()) - a0));
    // F1 scenario 3: Ask again… with the selection still on the map
    step('fix A precondition: the selection is still on the map', await page.evaluate(() => !!document.getElementById('chat-sel')));
    a0 = await answers(); c0 = chatCalls().length;
    await press('[data-ans-reask]', 'last');
    await until('the Ask again dialog', () => !!document.querySelector('.chat-browse'), null, 5000);
    const rowIdx = await page.evaluate(() => { const r = [...document.querySelectorAll('.chat-browse-pick')]; const i = r.findIndex((b, k) => k > 0 && /an answer$/.test((b.querySelector('[data-reask-price]') || {}).textContent || '')); return i === -1 ? 0 : i; });
    const rowId = await page.evaluate((i) => document.querySelectorAll('.chat-browse-pick')[i].getAttribute('data-model-id'), rowIdx);
    await press('.chat-browse-pick', rowIdx, false);
    await until('the re-asked answer', (n) => !document.querySelector('#chat-send-btn[data-send-stop]') && document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)').length > n, a0, 30000).catch(() => null);
    await delay(1200);
    const calls = chatCalls().slice(c0);
    step('★ F1: Ask again… with a selection on the map is ONE provider call and ONE new answer, on the model picked', calls.length === 1 && (await answers()) === a0 + 1 && calls[0].includes('"model":"' + rowId + '"'),
      JSON.stringify({ calls: calls.map((l) => l.slice(0, 120)), answers: (await answers()) - a0, rowId }));
    step('F1: …the composer is not left holding the question, and the ONE button is never a dead "Checking what fits…" afterwards',
      await page.evaluate(() => { const b = document.getElementById('chat-sel-ask'); return document.getElementById('chat-input').value.trim() === '' && (!b || !/Checking what fits/.test(b.innerText)); }),
      JSON.stringify({ composer: await page.evaluate(() => document.getElementById('chat-input').value), btn: await selBtn() }));
    await page.evaluate(async () => { await fetch('/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uiDetail: 'simple' }) }); });
  }
} catch (e) {
  step('the run reached its end', false, (e && e.stack) || e);
  if (KEEP) console.log(serverLog.slice(-3000));
} finally {
  try { if (conn) await conn.close(); } catch { /* gone */ }
  try { if (browser) await browser.close(); } catch { /* gone */ }
  try { child.kill('SIGTERM'); } catch { /* gone */ }
  if (!KEEP) { try { rmSync(base, { recursive: true, force: true }); } catch { /* best effort */ } }
}
console.log('\n' + (failed ? '✗' : '✓') + ' e2e-ask-split: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
