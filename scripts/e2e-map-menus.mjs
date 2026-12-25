#!/usr/bin/env node
/**
 * e2e-map-menus.mjs — v4.24.1, point 6: THE MAP'S MENUS AND BUTTONS, pressed one by one in a real browser with real
 * pointer and key events, on the app's real Ask page over the invented world (write-world.mjs, the chat stub: no
 * provider call, no spend). A press counts only when its EFFECT is read, never its own mark.
 *   §1 the bar: Move, Select, Layers, zoom, the place; V S L ⌘Z with Layers open (they were dead); the plate
 *   §2 Layers: every switch lies under the pointer and works; Custom changes nothing and says how a mix begins
 *   §3 the selection card: every row, Undo, Clear, a page found by its words
 *   §4 Connect: one panel, lists as wide as their field, × and Esc and the button again, Layers over it
 *   §5 large: one left panel at a time; Hide list stays as it was
 *   §6 no two of {head, bar, left panel, card, legend} lie on each other: split 1440 and 1000, large 1440, 900, 375 px
 *   §7 words ≥ 4.5:1 and the plate's line ≥ 3:1 in both themes; nothing moves with "reduce motion"
 *   §8 a selection kept while the map was closed is announced by the domain's name, not its folder
 *
 *   node scripts/e2e-map-menus.mjs [--shots <dir>]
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

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
function step(name, ok, detail) {
  if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail === undefined ? '' : ' — ' + JSON.stringify(detail).slice(0, 600))); }
  return !!ok;
}
if (!findBrowser()) { console.log('⊘ e2e-map-menus: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-menus-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', new Date().toISOString(), '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData } });
writeConstellationDomains(ws.domains, { scale: 0.3 });
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains, geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential', uiDetail: 'simple' }, null, 2), { mode: 0o600 });
const answersFile = path.join(base, 'answers.json');
writeFileSync(answersFile, readFileSync(path.join(REPO, 'scripts', 'fixtures', 'constellation', 'answers.json'), 'utf8'));
const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_INSTALL_HOME: ws.home,
  CHAT_STUB_LOG: path.join(base, 'stub.log'), CHAT_STUB_ANSWERS: answersFile, CHAT_STUB_CHUNK_MS: '60', CHAT_STUB_LATENCY_MS: '400', CURATOR_BG_CONSTELLATION: '1', CURATOR_CONSTELLATION_FAST: '1' });
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/chat-model-stub.mjs'), path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = ''; child.stdout.on('data', (d) => { serverLog += d; }); child.stderr.on('data', (d) => { serverLog += d; });
const origin = `http://localhost:${port}`;
let browser = null;
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }
  for (let i = 0; i < 400; i++) {
    let st = []; try { st = (await (await fetch(origin + '/api/constellation/status')).json()).domains || []; } catch { st = []; }
    if (st.length && st.every((d) => d.state === 'ready')) break;
    await delay(500);
  }
  browser = await launchBrowser();
  const page = await CdpPage.create(await CdpConnection.connect(browser.wsUrl));
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const until = async (label, fn, arg = null, ms = 20000) => { const t = Date.now(); for (;;) { const v = await ev(fn, arg).catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error('timed out waiting for ' + label); await delay(80); } };
  const shot = async (name) => { if (!SHOTS) return; await delay(300); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const press = async (sel, which = 0) => {
    const h = await ev((s, w) => { const all = [...document.querySelectorAll(s)]; const el = w === 'last' ? all[all.length - 1] : all[w]; if (!el) return { why: 'missing' }; el.scrollIntoView({ block: 'nearest' });
      const r = el.getBoundingClientRect(); const x = r.x + r.width / 2; const y = r.y + r.height / 2; const t = document.elementFromPoint(x, y); return { ok: !!t && (t === el || el.contains(t)), x, y, why: t ? t.tagName + '#' + t.id + '.' + t.className : 'null' }; }, sel, which);
    if (!h.ok) { await shot('refused'); console.log('    ' + JSON.stringify(await ev(() => ({ w: innerWidth, map: (document.getElementById('chat-map') || { getBoundingClientRect() {} }).getBoundingClientRect(), at: document.documentElement.outerHTML.slice(0, 260) })))); } if (!h.ok) throw new Error('real-pointer press refused on ' + sel + ': ' + h.why);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y }); await page.click(h.x, h.y);
  };
  const key = async (k, mod = 0) => { const code = { Escape: 27, Enter: 13, ArrowDown: 40, ArrowRight: 39, Tab: 9 }[k] || k.toUpperCase().charCodeAt(0); const c = { key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k, windowsVirtualKeyCode: code, modifiers: mod };
    await page.send('Input.dispatchKeyEvent', { type: k.length === 1 && !mod ? 'keyDown' : 'rawKeyDown', ...c, ...(k.length === 1 && !mod ? { text: k } : {}) }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...c }); await delay(260); };
  const M = '#chat-map ';
  /** What the map says of itself now. */
  const now = () => ev(() => { const q = (s) => document.querySelector('#chat-map ' + s); const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0; const tx = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
    const st = q('.cst').__cstStage; const d = st.debug(); const seg = q('[data-kit-segmented="cstview"] [aria-checked="true"]');
    return { tool: st.tool, layers: st.layers.on, panel: vis(q('.cst-layers')), view: seg && seg.getAttribute('data-kit-seg'), line: tx(q('.cst-ly-tabline')), n: st.getSelection().count, card: vis(q('.cst-selbox')) ? tx(q('.cst-selbox')) : null, bar: tx(q('.cst-tools')), place: tx(q('.cst-crumbs')),
      cam: d.camera, moves: d.moves, connect: vis(q('.chp-map-connect')), cited: vis(q('.chp-map-panel .answer-sources')), tab: vis(document.getElementById('chat-map-list-show')), full: document.documentElement.getAttribute('data-chat-map'),
      focus: document.activeElement === document.body ? 'BODY' : (document.activeElement.id || document.activeElement.getAttribute('data-cst-act') || document.activeElement.getAttribute('data-kit-seg') || document.activeElement.className), head: tx(q('.chp-map-line')), pressed: document.getElementById('chat-map-connect').getAttribute('aria-pressed') }; });
  const act = (a) => press(M + '[data-cst-act="' + a + '"]');
  const steady = () => delay(500);
  /** The boxes that must not lie on each other. */
  const overlaps = () => ev(() => { const B = {}; const add = (k, s) => { const e = document.querySelector('#chat-map ' + s); if (!e || e.hidden) return; const r = e.getBoundingClientRect(); if (r.width && r.height) B[k] = r; };
    add('title', '.chp-map-titles'); add('buttons', '.chp-map-acts'); add('bar', '.cst-nav'); add('layers', '.cst-layers'); add('card', '.cst-selbox'); add('left', '.chp-map-panel'); add('legend', '.cst-legend');
    const ks = Object.keys(B); const bad = []; const m = document.getElementById('chat-map').getBoundingClientRect();
    for (let a = 0; a < ks.length; a++) { const p = B[ks[a]]; if (p.left < m.left - 0.5 || p.right > m.right + 0.5 || p.bottom > m.bottom + 0.5) bad.push(ks[a] + ' outside');
      for (let b = a + 1; b < ks.length; b++) { const q = B[ks[b]]; const w = Math.min(p.right, q.right) - Math.max(p.left, q.left); const h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (w > 1 && h > 1) bad.push(ks[a] + ' × ' + ks[b] + ' ' + Math.round(w) + '×' + Math.round(h)); } }
    const nav = B.bar; if (nav) for (const e of document.querySelectorAll('#chat-map .cst-tools button')) { const r = e.getBoundingClientRect(); if (r.right > nav.right + 0.5) bad.push('out of the bar: ' + (e.textContent || e.getAttribute('aria-label'))); }
    return { bad, seen: ks }; });

  await page.setViewport(1440, 900, 1);
  await page.navigate(origin + '/api/version');
  await ev(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'chat'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); localStorage.setItem('curator-next-chat-domain', 'fermentation'); });
  await fetch(origin + '/api/config/constellation', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify({ mode: 'full' }) });
  await page.navigate(origin);
  await until('Ask', () => !!document.getElementById('chat-input') && !!document.getElementById('chat-map-btn'), null, 40000);
  await ev(() => { const st = document.createElement('style'); st.textContent = '#model-retirement-banner { display: none !important; }'; document.head.appendChild(st); });
  const ask = async (t) => { const n = await ev(() => document.querySelectorAll('.chat-msg-assistant [data-ans-map]').length); 
    // Ask's first paint may still replace the field under the press: typed only once the field holds the focus and the words
    for (let i = 0; i < 20; i++) { await press('#chat-input'); await delay(250); if (await ev(() => document.activeElement && document.activeElement.id === 'chat-input')) { await page.send('Input.insertText', { text: t }); await delay(120); if (await ev((x) => document.getElementById('chat-input').value === x, t)) break; } }
    await press('#chat-send-btn');
    await until('the answer', (k) => !document.querySelector('#chat-send-btn[data-send-stop]') && document.querySelectorAll('.chat-msg-assistant [data-ans-map]').length > k, n, 40000); await delay(600); };
  await ask('What do my notes say about wild koji and miso?'); await ask('What do my notes say about wild koji and miso?');
  await press('#chat-map-btn');
  const drawn = () => until('the map', () => { const c = document.querySelector('#chat-map .cst'); return c && !c.hasAttribute('data-waiting') && !document.querySelector('#chat-map .cst-nav').hidden && c.__cstStage.debug().nav; }, null, 40000);
  await drawn(); await delay(2500);

  console.log('\n§1 the bar');
  let s = await now();
  step('★ one bar: Move, Select, Layers · Research, zoom, the place', /^Move ?V ?Select ?S ?Layers · Research$/.test(s.bar) && /Whole brain/.test(s.place) && await ev(() => !!document.querySelector('#chat-map .cst-nav [aria-label="Zoom out"] svg') && !!document.querySelector('#chat-map .cst-nav [aria-label="Zoom in"] svg')), s);
  await press(M + '[data-kit-seg="select"]'); const glide = await ev(() => document.getAnimations().filter((a) => a.effect && a.effect.pseudoElement === '::before' && a.effect.target.closest('[data-kit-segmented="csttool"]')).length); s = await now();
  step('★ Select: a drag selects now, and the plate glides there once', s.tool === 'select' && glide === 1, { tool: s.tool, glide });
  step('Select with nothing selected: said once, on the card', !/selected/.test(s.bar) && /Nothing selected.*Drag around pages/.test(s.card || ''), s.card);
  await delay(600); step('at rest nothing of the bar moves', (await ev(() => document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest('.cst-nav')).length)) === 0);
  await press(M + '[data-kit-seg="move"]'); step('Move', (await now()).tool === 'move');
  const dist = (c) => Math.hypot(...c); const c0 = (await now()).cam; await act('zoom-in'); await steady(); const c1 = (await now()).cam; await act('zoom-out'); await steady(); const c2 = (await now()).cam;
  step('+ and − zoom', JSON.stringify(c0) !== JSON.stringify(c1) && JSON.stringify(c1) !== JSON.stringify(c2), { c0: dist(c0), c1: dist(c1), c2: dist(c2) });
  await act('layers'); s = await now(); step('Layers opens under the bar, the focus in it', s.panel && s.focus === 'research', s.focus);
  await key('l'); s = await now(); step('★ fault 4: L closes it again, the focus back on its button', !s.panel && s.focus === 'layers', s.focus);
  await key('l'); step('L opens it', (await now()).panel);
  await key('s'); s = await now(); step('★ S chooses Select while Layers is open and has the focus', s.tool === 'select' && s.panel, s);
  await key('v'); step('★ V chooses Move there too', (await now()).tool === 'move');

  console.log('\n§2 Layers');
  const covered = await ev(() => [...document.querySelectorAll('#chat-map .cst-layers [data-cst-layer], #chat-map .cst-layers [data-kit-seg]')].filter((e) => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(t && (t === e || e.contains(t))); }).length);
  step('every switch lies under the pointer', covered === 0, covered);
  const sent = () => ev(async () => (await (await fetch('/api/config/constellation')).json()).layers);
  const before = JSON.stringify(await sent());
  await press(M + '[data-kit-seg="custom"]'); s = await now();
  step('★ fault 1: Custom on Research: Research stays marked, nothing changes, and the line says how a mix begins', s.view === 'research' && /Change a layer below/.test(s.line) && /Layers · Research/.test(s.bar) && JSON.stringify(await sent()) === before, s);
  for (const k of ['read', 'earlier', 'summaries', 'entities', 'concepts', 'types', 'titles', 'domains', 'mostLinked', 'orphans', 'recent']) {
    const a = (await now()).layers[k]; await press(M + '.cst-layers [data-cst-layer="' + k + '"]'); const b = await now(); await press(M + '.cst-layers [data-cst-layer="' + k + '"]'); const c = await now();
    if (a === b.layers[k] || a !== c.layers[k] || b.view !== 'custom' || /Change a layer below/.test(b.line)) step('the switch ' + k, false, { a, b: b.layers[k], c: c.layers[k], view: b.view, line: b.line }); else passed++;
  }
  console.log('  ✓ eleven switches: each changes its layer, the view says Custom, and pressed again it is back');
  await press(M + '[data-kit-segmented="cstlinks"] [data-kit-seg="all"]'); s = await now(); step('Links · All, and the way back in the bar', s.layers.links === 'all' && /Back to Research/.test(s.bar), s.bar);
  await act('layers-research'); s = await now(); step('Back to Research', s.view === 'research' && s.layers.links === 'answer' && !/Back to Research/.test(s.bar), s.bar);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...(await ev(() => { const r = document.querySelector('#chat-map [data-cst-row="concepts"]').getBoundingClientRect(); return { x: r.x + 60, y: r.y + 10 }; })) });
  await press(M + '[data-cst-only="concept"]'); s = await now(); step('Only: Concepts only, said on the button and in the head', /Layers · Concepts only/.test(s.bar) && /Concepts only/.test(s.head) && s.layers.summaries === false, s.head);
  await press(M + '[data-kit-seg="everything"]'); await until('the dates', () => !!document.querySelector('#chat-map [data-cst-recent] .lb-btn')); s = await now(); step('Everything', s.view === 'everything' && s.layers.recent === 'week', s.layers);
  await press(M + '[data-cst-recent] .lb-btn'); await press('.cst-recent-menu [data-lb-value="month"]'); step('Added recently: this month', (await now()).layers.recent === 'month');
  await press(M + '[data-kit-seg="research"]');
  await press(M + '.cst-layers [data-explainer="map.layers"]').catch(async () => press(M + '.cst-layers [data-tx-info]')); step('an ⓘ opens inside the panel', await ev(() => !!document.querySelector('#chat-map .cst-layers [data-tx-info][aria-expanded="true"]')));
  await key('Escape'); s = await now(); step('Esc closes the ⓘ only', s.panel && await ev(() => !document.querySelector('#chat-map [data-tx-info][aria-expanded="true"]')));
  await press(M + '[data-cst-layer-sel="mostLinked"]'); s = await now(); step('a count selects its pages', s.n > 0, s.n);
  await key('z', 4); if ((await now()).n) await key('z', 2); step('★ ⌘Z undoes it, with the focus in Layers', (await now()).n === 0, (await now()).n);
  await act('layers-close'); s = await now(); step('× closes, the focus on the Layers button', !s.panel && s.focus === 'layers', s.focus);

  await act('layers'); const at = () => ev(() => Math.round(document.querySelector('#chat-map .cst-nav').getBoundingClientRect().top)); const a0 = await at();
  const slid = await ev(() => { const k = document.querySelector('#chat-map .cst-layers [data-cst-layer="recent"]'); const tall = document.createElement('i'); tall.style.cssText = 'position:absolute;top:0;width:1px;height:3000px'; k.closest('.cst').appendChild(tall); // a word placed far below, as a big brain has them
    k.scrollIntoView({ block: 'center' }); k.focus(); let n = 0; for (let e = k.closest('.cst'); e && e.id !== 'chat-map'; e = e.parentElement) { e.scrollTop = 200; n += e.scrollTop; } tall.remove(); return n; });
  step('★ a control of the panel brought into view never slides the map: the bar stays', slid === 0 && (await at()) === a0, { slid, a0, a1: await at() }); await act('layers-close');

  console.log('\n§3 the selection card');
  await press(M + '[data-kit-seg="select"]');
  await act('sel-answer'); s = await now(); const nAns = s.n; step('The answer\'s pages', nAns > 1 && new RegExp('^' + nAns + ' selected').test(s.card) && !/selected/.test(s.head) && !/selected/.test(s.bar), s);
  await act('sel-links'); s = await now(); step('Pages they link to', s.n > nAns, s.n); const more = s.n;
  await act('sel-undo'); step('Undo', (await now()).n === nAns);
  await press(M + '.cst-sc-list .lb-btn'); await until('the search field', () => document.activeElement && document.activeElement.closest('.cst-add-menu'), null, 4000).catch(async (e) => { console.log(JSON.stringify(await ev(() => ({ a: document.activeElement.outerHTML.slice(0, 300), menu: (document.querySelector('.lb-menu') || { outerHTML: '' }).outerHTML.slice(0, 500), n: document.querySelectorAll('.lb-menu').length, t: (document.querySelector('.cst-sc-list') || { outerHTML: '' }).outerHTML }))), page.consoleErrors.slice(0, 3)); throw e; });
  const rowsAll = await ev(() => document.querySelectorAll('.cst-add-menu .lb-opt').length); await page.send('Input.insertText', { text: 'plankton deep' }); await delay(150);
  const list = await ev(() => { const m = document.querySelector('.cst-add-menu').getBoundingClientRect(); const t = document.querySelector('#chat-map .cst-sc-list .lb-btn').getBoundingClientRect(); return { n: document.querySelectorAll('.cst-add-menu .lb-opt').length, first: document.querySelector('.cst-add-menu .lb-opt-label').textContent, w: Math.round(m.width - t.width), active: document.activeElement.getAttribute('aria-activedescendant') === document.querySelector('.cst-add-menu .lb-opt.is-active').id }; });
  step('★ Add pages: every page is there, a few words find one, the list is as wide as its field', rowsAll > 500 && list.n >= 1 && list.n < 20 && /Deep Plankton/.test(list.first) && Math.abs(list.w) <= 1 && list.active, { rowsAll, ...list });
  await key('Enter'); s = await now(); step('…Enter adds it; now two domains', s.n === nAns + 1 && /in 2 domains/.test(s.card) && s.focus !== 'BODY', s);
  await press(M + '.cst-sc-list .lb-btn'); await key('Escape'); s = await now(); step('Esc closes the list only', s.n === nAns + 1 && await ev(() => !document.querySelector('.lb-menu')), s.n);
  await act('sel-clear'); s = await now(); step('Clear on the card', s.n === 0 && s.focus !== 'BODY', s.focus);
  await act('sel-answer'); for (let i = 0; i < 60 && await ev(() => { const u = document.querySelector('#chat-map [data-cst-act="sel-undo"]'); return !!u && !u.disabled; }); i++) await act('sel-undo');
  s = await now(); step('★ Undo pressed to its end: the focus stays on the map', s.focus !== 'BODY', s.focus);
  await act('sel-answer'); await press(M + '[data-kit-seg="move"]'); await act('sel-clear'); s = await now();
  step('★ Clear in Move: the card goes, the focus stays on the map', s.n === 0 && s.card === null && s.focus !== 'BODY', { n: s.n, card: s.card, focus: s.focus });
  await press(M + '[data-kit-seg="move"]'); s = await now(); step('nothing selected, Move: no card', s.card === null, s.card);

  console.log('\n§4 Connect');
  await press('#chat-map-connect'); await delay(500); s = await now();
  step('★ one panel, the button pressed, the first page filled in', s.connect && s.pressed === 'true' && await ev(() => /Notes on Wild Miso/.test(document.getElementById('chat-map-from').textContent) && /Pick two pages/.test(document.querySelector('.chp-map-connect').textContent)), s);
  await press('#chat-map-to'); await until('the list', () => !!document.querySelector('.lb-menu input')); await page.send('Input.insertText', { text: 'Deep Plankton' }); await delay(150);
  await ev(() => { document.querySelector('.lb-menu .lb-opt-label').textContent = 'A very long title '.repeat(20); }); // a real brain has such names; this world has none
  const w = await ev(() => Math.round(document.querySelector('.lb-menu').getBoundingClientRect().width - document.getElementById('chat-map-to').getBoundingClientRect().width));
  step('★ fault 3: the page list is as wide as its field', Math.abs(w) <= 1, w);
  await key('Enter'); await until('the way', () => document.querySelectorAll('[data-map-step]').length > 2, null, 15000); await delay(1200); await shot('connect');
  const way = await ev(() => { const p = document.querySelector('.chp-map-connect'); return { text: p.innerText.replace(/\s+/g, ' '), steps: p.querySelectorAll('[data-map-step]').length, badges: [...document.querySelectorAll('#chat-map .cst-badge')].filter((b) => !b.hidden).length, ask: (document.getElementById('chat-map-ask-link') || { getAttribute() {} }).getAttribute('data-kit-cost') }; });
  step('the way: steps, a crossing, Free, a price on the question; the same steps on the map', /\d+ steps · \d+ pages · 2 domains/.test(way.text) && /same name/.test(way.text) && /Free · worked out/.test(way.text) && way.badges === way.steps && /\$/.test(way.ask || ''), way);
  let o = await overlaps(); step('★ fault 3: the panel hangs under the bar and covers nothing', o.bad.length === 0 && o.seen.includes('left'), o);
  await act('layers'); s = await now(); step('★ Layers over it: one left panel, and the way stays on the map', s.panel && !s.connect && s.pressed === 'true' && (await ev(() => document.querySelector('#chat-map .cst').getAttribute('data-view'))) === 'connect', s);
  await press('#chat-map-connect'); s = await now(); step('…its button brings it forward again', !s.panel && s.connect, s);
  await press(M + '[data-kit-seg="select"]'); await act('sel-path'); step('This path selects its pages', (await now()).n > 1); await act('sel-clear'); await press(M + '[data-kit-seg="move"]');
  await press('[data-map-step]', 1); await until('the reader', () => !!document.querySelector('.reader-scrim, #reader-root .kit-drawer, .cur-drawer[open]')); await key('Escape'); await delay(500); step('a step opens its page; Esc closes the reader only', (await now()).connect);
  await press('#chat-map-from'); await key('Escape'); step('Esc in a list closes the list only', (await now()).connect);
  await press('#chat-map-connect-close'); await delay(400); s = await now(); step('★ × : back to the answer\'s pages, the focus on the button', !s.connect && s.pressed === 'false' && s.focus === 'chat-map-connect' && /quoted/.test(s.head), s);
  await press('#chat-map-connect'); await delay(300); await press('#chat-map-from'); await key('Escape'); await key('Escape'); s = await now(); step('★ Esc in the panel does the same', !s.connect && s.focus === 'chat-map-connect', s);
  await press('#chat-map-connect'); await delay(300); await press('#chat-map-connect'); step('…and so does the button pressed again', !(await now()).connect);

  console.log('\n§5 large');
  await press('#chat-map-full'); await delay(1500); s = await now(); step('large, with the cited pages', s.full === 'full' && s.cited, s);
  await act('layers'); s = await now(); step('★ fault 2: Layers open: the list waits, every switch can be pressed', s.panel && !s.cited && (await ev(() => [...document.querySelectorAll('#chat-map .cst-layers [data-cst-layer]')].every((e) => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return t && (t === e || e.contains(t)); }))), s);
  await key('l'); step('closed: the list is back', (await now()).cited);
  await press('#chat-map-list-hide'); s = await now(); step('Hide list leaves its tab', !s.cited && s.tab && s.focus === 'chat-map-list-show', s.focus);
  await act('layers'); await act('layers-close'); s = await now(); step('a hidden list stays hidden after Layers', !s.cited && s.tab, s); await press('#chat-map-list-show'); step('and comes back by its tab', (await now()).cited);
  await key('Escape'); await delay(700); if ((await now()).full === 'full') { await key('Escape'); await delay(500); } step('Esc leaves full screen', (await now()).full === 'split', (await now()).full);

  console.log('\n§6 nothing lies on anything');
  const scene = { plain: async () => {}, layers: async () => { await act('layers'); }, card: async () => { await press(M + '[data-kit-seg="select"]'); await ev(() => document.querySelector('#chat-map .cst').__cstStage.clearSelection()); if (await ev(() => !document.querySelector('#chat-map [data-cst-act="sel-answer"]'))) await act('sel-fold'); await act('sel-answer'); },
    both: async () => { await scene.card(); await act('layers'); }, mix: async () => { await act('layers'); await press(M + '.cst-layers [data-cst-layer="mostLinked"]'); await press(M + '.cst-layers [data-kit-seg="everything"]'); }, connect: async () => { await press('#chat-map-connect'); } };
  const reset = async () => { await ev(() => { const st = document.querySelector('#chat-map .cst').__cstStage; st.setLayersOpen(false); st.clearSelection(); st.setTool('move'); const x = document.getElementById('chat-map-connect-close'); if (x) x.click(); }); await ev(() => { const b = document.querySelector('#chat-map [data-cst-act="layers-research"]'); if (b) b.click(); }); await delay(250); };
  for (const [name, vw, full] of [['beside the answer 1440', 1440, false], ['beside the answer 1000', 1000, false], ['large 1440', 1440, true], ['large 900', 900, true], ['large 375', 375, true]]) {
    if ((await ev(() => !!document.getElementById('chat-map')))) { await press('#chat-map-close').catch(async () => { await press('#chat-map-full'); await delay(300); if (await ev(() => !!document.getElementById('chat-map-close'))) await press('#chat-map-close'); }); }
    await page.setViewport(vw, vw === 375 ? 812 : 900, 1); await delay(500); await press('.chat-msg-assistant [data-ans-map]', 'last'); await drawn(); await delay(1500);
    if (full && vw > 1000) { await press('#chat-map-full'); await delay(900); }
    for (const th of ['dark', 'light']) {
      await ev((t) => { document.documentElement.dataset.theme = t; }, th); await delay(500);
      for (const k of Object.keys(scene)) { let r; try { await scene[k](); await delay(350); r = await overlaps(); } catch (e) { r = { bad: [String(e.message)] }; } await shot([vw, full ? 'large' : 'split', th, k].join('-')); if (r.bad.length) step(name + ', ' + th + ', ' + k, false, r); else passed++; await reset(); }
    }
    await ev(() => { document.documentElement.dataset.theme = 'dark'; }); console.log('  · ' + name + ': six scenes in two themes looked at');
  }

  console.log('\n§7 it can be read');
  await page.setViewport(1440, 900, 1); await delay(500); await press('#chat-map-full').catch(() => {}); await delay(500); if (!(await ev(() => !!document.getElementById('chat-map')))) { await press('#chat-map-btn'); await drawn(); await delay(1500); }
  const contrast = () => ev(() => { const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
    const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; }; const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
    const bg = (el) => { const ch = []; for (let n = el; n && n.nodeType === 1; n = n.parentElement) ch.push(rgba(getComputedStyle(n).backgroundColor)); let c = [255, 255, 255, 1]; for (let i = ch.length - 1; i >= 0; i--) c = over(ch[i], c); return c; };
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }; const ratio = (a, b) => { const x = lum(a); const y = lum(b); return Math.round((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) * 100) / 100; };
    const low = []; let n = 0; const seen = document.querySelectorAll('#chat-map .cst-nav *, #chat-map .cst-layers *, #chat-map .cst-selbox *, #chat-map .cst-legend *, #chat-map .chp-map-head *');
    for (const e of seen) { if (![...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) || !e.getClientRects().length || e.disabled || e.closest('[disabled],[hidden]') || getComputedStyle(e).opacity === '0' || (e.closest('.cst-ly-only'))) continue; n++; const b = bg(e); const r = ratio(over(rgba(getComputedStyle(e).color), b), b); if (r < 4.5) low.push(e.textContent.trim().slice(0, 24) + ' ' + r); }
    const on = document.querySelector('#chat-map .cst-tools [aria-checked="true"]'); const p = getComputedStyle(on, '::before'); const nav = bg(document.querySelector('#chat-map .cst-nav')); const tab = document.querySelector('#chat-map .cst-layers [data-kit-segmented="cstview"] [aria-checked="true"]');
    return { n, low, plate: ratio(over(rgba(p.borderTopColor), nav), nav), panelPlate: tab ? ratio(over(rgba(getComputedStyle(tab, '::before').borderTopColor), bg(tab.parentElement)), bg(tab.parentElement)) : null }; });
  await act('layers'); await press(M + '[data-kit-seg="select"]'); await act('sel-answer');
  for (const th of ['dark', 'light']) { await ev((t) => { document.documentElement.dataset.theme = t; }, th); await delay(500); const c = await contrast(); step('★ ' + th + ': every word ≥ 4.5:1 (' + c.n + '), the chosen one\'s line ≥ 3:1 (' + c.plate + ', in Layers ' + c.panelPlate + ')', c.n > 30 && !c.low.length && c.plate >= 3 && c.panelPlate >= 3, c); }
  await ev(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await delay(400); await drawn(); await press(M + '[data-kit-seg="move"]');
  step('"Reduce motion": the plate stands there at once', (await ev(() => document.getAnimations().filter((a) => a.effect && a.effect.pseudoElement === '::before').length)) === 0 && (await now()).tool === 'move');
  await page.send('Emulation.setEmulatedMedia', { features: [] });

  console.log('\n§8 the name, not the folder');
  await ev(() => { window.__said = []; new MutationObserver(() => { const e = document.querySelector('#chat-map .cst-live'); if (e && e.textContent) window.__said.push(e.textContent); }).observe(document.body, { subtree: true, childList: true, characterData: true }); });
  const kept = (await now()).n; await act('layers-close').catch(() => {}); await press('#chat-map-close'); await delay(300); await press('#chat-map-btn'); await drawn(); await delay(1500);
  const said = await ev(() => window.__said.filter((t) => /selected/.test(t))); s = await now();
  step('★ fault 7: the selection comes back with the map and is announced as "all in Fermentation"', kept > 0 && s.n === kept && said.length > 0 && said.every((t) => /in Fermentation/.test(t) && !/in fermentation/.test(t)), { kept, n: s.n, said });
  await press('#chat-map-clear'); s = await now(); step('Clear the map: said, the list of answers and the way back stay', /Map cleared/.test(s.head) && await ev(() => !!document.getElementById('chat-map-history') && !!document.getElementById('chat-map-latest') && !document.getElementById('chat-map-clear')) && s.focus === 'chat-map-latest', s);
  await press('#chat-map-history'); await press('.lb-menu [data-lb-value]', 0); await delay(800); step('the title opens the list; an earlier answer is on the map', await ev(() => /^Q1 · /.test(document.getElementById('chat-map-history').textContent)));
  await press('#chat-map-latest'); await delay(600); step('Back to latest', await ev(() => /^Q2 · /.test(document.getElementById('chat-map-history').textContent) && !document.getElementById('chat-map-latest')));
  step('no error on the page', page.consoleErrors.filter((x) => !/favicon|Failed to load resource/.test(x)).length === 0, page.consoleErrors.slice(0, 3));
} catch (err) {
  failed++; console.log('  ✗ the run stopped: ' + ((err && err.stack) || err)); if (serverLog) console.log(serverLog.slice(-800));
} finally {
  if (browser) await browser.close().catch(() => {});
  child.kill('SIGTERM'); await delay(300);
  rmSync(base, { recursive: true, force: true, maxRetries: 5 });
}
console.log(`\n${failed ? '✗' : '✓'} e2e-map-menus: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
