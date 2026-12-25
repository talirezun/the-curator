#!/usr/bin/env node
/**
 * e2e-map-doors.mjs — v4.24.1: THE MAP IS EASY TO REACH, driven in a real browser with real pointer presses against the
 * app's real routes over the ONE invented world (scripts/fixtures/constellation/write-world.mjs, the chat stub; no
 * provider call, no spend).
 *   §1 the button at Ask's head stands at the SAME PLACE before the first question, while the answer runs, after it and
 *      in an old conversation; Save comes in beside it
 *   §2 the doors: a domain, a Shared Brain, Simple's ask box, Pro's Home; each opens the whole map of that brain, large;
 *      "Back to …" returns to the page and the door; the conversation that was open is there again
 *   §3 nothing of the map is loaded before the press; no copy yet, no pages yet, map switched off
 *   §4 900 and 375 px: the sign alone, with its name; the head keeps its one row
 *
 *   node scripts/e2e-map-doors.mjs [--shots <dir>]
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
if (!findBrowser()) { console.log('⊘ e2e-map-doors: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-doors-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), ws.domains, '--now', new Date().toISOString(), '--workspace', ws.userData], {
  cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData } });
const world = writeConstellationDomains(ws.domains, { scale: 0.3, mirror: true });
const MIRROR = world.mirror.slug;
{ // a domain with no page yet
  const dir = path.join(ws.domains, 'empty-shelf');
  for (const d of ['wiki/entities', 'wiki/concepts', 'wiki/summaries', 'raw']) mkdirSync(path.join(dir, d), { recursive: true });
  writeFileSync(path.join(dir, 'CLAUDE.md'), '# Empty Shelf\n\nA synthetic domain.\n'); writeFileSync(path.join(dir, 'wiki', 'index.md'), '# Index\n'); writeFileSync(path.join(dir, 'wiki', 'log.md'), '# Log\n');
}
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: ws.domains, geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential', sharedBrainEnabled: true, uiDetail: 'simple' }, null, 2), { mode: 0o600 });
const brain = (id, label, slug, from) => ({ id, label, storage_type: 'local', local_storage_path: path.join(base, 'store-' + slug), fellow_id: id.replace(/^./, 'a'), fellow_display_name: 'Ada Demo', shared_domain: slug, shared_brain_slug: slug,
  local_domains: [from], attribute_by_name: true, last_push_at: null, last_pull_at: null, pending_retry: {}, permanent_skip: [], enabled: true, read_only: false, data_handling_terms: 'contributor_retains' });
const CIRCLE = '0f5c1a2e-7d4b-4c3a-9e1f-2b3c4d5e6f70'; const FRESH = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
mkdirSync(path.join(base, 'store-' + MIRROR.replace(/^shared-/, '')), { recursive: true }); mkdirSync(path.join(base, 'store-new-circle'), { recursive: true });
writeFileSync(path.join(ws.userData, '.sharedbrain-config.json'), JSON.stringify({ connections: [brain(CIRCLE, 'Cellar Circle', MIRROR.replace(/^shared-/, ''), 'fermentation'), brain(FRESH, 'New Circle', 'new-circle', 'fermentation')] }, null, 2), { mode: 0o600 });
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
    if (!h.ok) throw new Error('real-pointer press refused on ' + sel + ': ' + h.why);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y }); await page.click(h.x, h.y);
  };
  const place = () => ev(() => { const b = document.getElementById('chat-map-btn'); if (!b) return null; const r = b.getBoundingClientRect(); const s = document.getElementById('chat-compile-btn'); const q = s && s.getBoundingClientRect();
    return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), text: b.textContent.trim(), save: q ? { l: Math.round(q.left), r: Math.round(q.right), t: Math.round(q.top) } : null }; });
  const same = (a, b) => !!a && !!b && Math.abs(a.l - b.l) <= 1 && Math.abs(a.t - b.t) <= 1 && a.w === b.w;
  const goto = async (view, ready) => { await press('.rail-btn[data-view="' + view + '"]'); await until(view, (s) => !!document.querySelector(s), ready); await delay(500); };
  const big = () => until('the whole map', () => document.documentElement.getAttribute('data-chat-map') === 'full' && !!document.querySelector('#chat-map .cst-canvas:not([hidden])'), null, 30000);

  await page.setViewport(1440, 900, 1);
  await page.navigate(origin + '/api/version');
  await ev(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); localStorage.setItem('curator-next-chat-domain', 'fermentation'); });
  await page.navigate(origin);
  await until('Home', () => !!document.getElementById('hm-map'), null, 40000); await delay(1500);

  console.log('\n§3 nothing is loaded before the press');
  const loaded = () => ev(() => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /constellation\/(stage|landmarks)|three|\/api\/constellation|api\/config\/constellation/.test(n)).length);
  step('★ Home asked for nothing of the map: no stage, no layout, no setting', (await loaded()) === 0, await loaded());

  console.log('\n§2 the doors');
  const door = await ev(() => { const b = document.getElementById('hm-map'); return { word: b.textContent.trim(), tip: b.title, sign: b.querySelector('.kit-ic').getAttribute('data-icon') }; });
  step('Simple\'s ask box has it: “Map”, and the hover says Constellation', door.word === 'Map' && /^Constellation:/.test(door.tip) && door.sign === 'you', door);
  await shot('home-simple');
  const picked = await ev(() => document.getElementById('hm-map').getAttribute('data-open-map'));
  await press('#hm-map'); await big(); await delay(2500);
  const head = () => ev(() => ({ line: document.querySelector('.chp-map-titles').textContent, back: document.getElementById('chat-map-close').textContent.trim(), crumb: (document.querySelector('#chat-map .cst-crumbs') || {}).textContent || '', here: document.querySelectorAll('#chat-map-close').length }));
  const h1 = await head();
  step('★ it opens the whole map at once, large, on the domain the box shows', picked === 'fermentation' && /pages/.test(h1.line) && /Fermentation/.test(h1.line) && /Fermentation/i.test(h1.crumb), h1);
  await shot('map-open');
  step('one way back, by its name', h1.back === 'Back to Home' && h1.here === 1, h1);
  await press('#chat-map-close'); await until('Home again', () => !!document.getElementById('hm-map') && !document.documentElement.hasAttribute('data-chat-map')); await delay(400);
  step('★ back on Home, focus on the door', await ev(() => document.activeElement && document.activeElement.id === 'hm-map'), await ev(() => document.activeElement && document.activeElement.id));

  await goto('domains', '#dm-map-btn'); await shot('domain');
  const dom = await ev(() => document.getElementById('dm-map-btn').getAttribute('data-open-map')); const title = await ev(() => document.querySelector('.kit-op-title').textContent.trim());
  await press('#dm-map-btn'); await big(); await delay(1500);
  step('★ a domain: its own map, and back to it', (await head()).line.includes(title) && (await head()).back === 'Back to ' + title, { dom, title, h: await head() });
  await press('#chat-map-close'); await until('the domain again', (d) => (document.getElementById('dm-map-btn') || { getAttribute() {} }).getAttribute('data-open-map') === d, dom);

  await goto('shared', '[id^="tb-open-"]');
  await press('[id^="tb-open-"][id$="' + CIRCLE + '"]'); await until('the Shared Brain', () => !!document.getElementById('tb-map')); await delay(600); await shot('shared-brain');
  step('★ a Shared Brain: the door leads to its read-only copy here', (await ev(() => document.getElementById('tb-map').getAttribute('data-open-map'))) === MIRROR);
  await press('#tb-map'); await big(); await delay(1500);
  step('★ the map of the copy, large', /Cellar Circle/i.test((await head()).line) && (await head()).back === 'Back to Cellar Circle', await head()); await shot('shared-map');
  await press('#chat-map-close'); await until('the same Shared Brain again', () => !!document.getElementById('tb-map')); await delay(300);
  step('back on the same Shared Brain', await ev(() => /Cellar Circle/.test(document.querySelector('.kit-op-title').textContent)));
  await press('#tb-crumb-list').catch(() => {}); await until('the list', (id) => !!document.querySelector('[id^="tb-open-"][id$="' + id + '"]'), FRESH);
  await press('[id^="tb-open-"][id$="' + FRESH + '"]'); await until('the new one', () => /New Circle/.test((document.querySelector('.kit-op-title') || {}).textContent || '')); await delay(500);
  const none = await ev(() => { const b = document.getElementById('tb-map'); return { word: b.textContent.trim(), off: b.disabled }; });
  step('★ before the first Combine: the door says why there is no map yet', none.off && none.word === 'Map · after the first Combine', none); await shot('shared-new');

  console.log('\n§1 the button at Ask\'s head stays where it is');
  // this world's model banner stands over the page and scrolls away with the first question: it is not what is measured here
  await ev(() => { const st = document.createElement('style'); st.textContent = '#model-retirement-banner { display: none !important; }'; document.head.appendChild(st); });
  for (const w of [1440, 900, 375]) {
    await page.setViewport(w, w === 375 ? 812 : 900, 1); await delay(500);
    await ev(() => { document.querySelector('.rail-btn[data-view="home"]').click(); }); await delay(600);
    await page.evaluate(async () => { const { goToChatScoped } = await import('/next/shared/chat-scope.js'); goToChatScoped('fermentation'); }); await until('Ask', () => !!document.getElementById('chat-input')); await delay(900);
    await page.evaluate(() => { const b = document.getElementById('chat-new-btn'); if (b) b.click(); }); await until('a new conversation', () => !!document.getElementById('chat-empty-lede')); await delay(400);
    const before = await place(); if (w === 1440) await shot('ask-before');
    await press('#chat-input'); await page.send('Input.insertText', { text: 'What do my notes say about wild koji and miso?' }); await press('#chat-send-btn');
    await until('the answer running', () => !!document.querySelector('#chat-send-btn[data-send-stop]')); const during = await place(); if (w === 1440) await shot('ask-during');
    await until('the answer', () => !document.querySelector('#chat-send-btn[data-send-stop]') && !!document.querySelector('.chat-msg-assistant [data-ans-map]'), null, 40000); await delay(900);
    const after = await place(); if (w === 1440) await shot('ask-after');
    await ev(() => { document.querySelector('.rail-btn[data-view="home"]').click(); }); await delay(600);
    await page.evaluate(async () => { const { navigate } = await import('/next/app.js'); navigate('chat'); }); await until('the old conversation', () => !!document.querySelector('.chat-msg-assistant [data-ans-map]')); await delay(900);
    const old = await place();
    step(`★ ${w} px: the same place before, during and after the answer, and in the old conversation`, same(before, during) && same(before, after) && same(before, old), { before, during, after, old });
    step(`${w} px: Save stands beside it, on its row, and does not take its place`, !before.save && !!after.save && after.save.r <= after.l && Math.abs(after.save.t - after.t) <= 2, after);
    if (w === 375) step('★ 375 px: its sign alone, and the word is still its name', after.w < 60 && /Map/.test(after.text), after);
  }

  { // the word NEW on the Map button goes when the map was opened once: Save and the button stay where they are
    await page.setViewport(1440, 900, 1);
    await ev(() => localStorage.removeItem('curator-next-map-seen-v1'));
    await ev(() => { document.querySelector('.rail-btn[data-view="home"]').click(); }); await delay(600);
    await page.evaluate(async () => { const { navigate } = await import('/next/app.js'); navigate('chat'); }); await until('the word', () => !!document.querySelector('.chp-map-new')); await delay(900);
    const was = await place(); await shot('ask-new');
    const word = await ev(() => { const w = document.querySelector('.chp-map-new').getBoundingClientRect(); const b = document.querySelector('#chat-map-btn > span').getBoundingClientRect(); return { h: w.height, over: w.bottom > b.top && w.left < b.right }; });
    await press('#chat-map-btn'); await until('the map', () => document.documentElement.hasAttribute('data-chat-map')); await delay(800);
    await press('#chat-map-btn'); await until('no map, no word', () => !document.documentElement.hasAttribute('data-chat-map') && !document.querySelector('.chp-map-new')); await delay(800);
    const now = await place(); await shot('ask-new-gone');
    step('★ when NEW goes, neither Save nor the Map button moves', same(was, now) && !!was.save && was.save.l === now.save.l && was.save.t === now.save.t, { was, now });
    step('the word covers nothing of the button’s name', word.h > 8 && !word.over, word);
  }

  console.log('\n§2 the open conversation is there again');
  await page.setViewport(1440, 900, 1); await delay(500);
  const convo = await ev(() => document.querySelector('.kit-op-title').textContent);
  await goto('domains', '#dm-map-btn'); await press('#dm-map-btn'); await big(); await delay(500); await press('#chat-map-close'); await until('the domain', () => !!document.getElementById('dm-map-btn'));
  await page.evaluate(async () => { const { navigate } = await import('/next/app.js'); navigate('chat'); }); await until('Ask', () => !!document.querySelector('.chat-msg-assistant')).catch(() => {}); await delay(800);
  step('★ a look at a map does not lose the conversation that was open', (await ev(() => (document.querySelector('.kit-op-title') || {}).textContent)) === convo, convo);
  step('and the map is not left open beside it', await ev(() => !document.documentElement.hasAttribute('data-chat-map')));

  console.log('\n§2 Pro\'s Home');
  await fetch(origin + '/api/config/ui-detail', { method: 'POST', headers: { 'Content-Type': 'application/json', origin }, body: JSON.stringify({ detail: 'pro', uiDetail: 'pro' }) }).catch(() => {});
  await ev(() => { const s = document.querySelector('.rail [role="switch"], #rail-pro'); if (s && s.getAttribute('aria-checked') === 'false') s.click(); }); await delay(500);
  await goto('home', '#wk-map'); await delay(900); await shot('home-pro');
  { // Home's own map has a door too, "your knowledge folder" (v4.24.0): it once opened Ask as well, and lost its words at 900 px.
    const path = '.hm-map-path[role="link"]'; await until('the folder on Home\'s map', (s) => !!document.querySelector(s), path);
    const seen = () => ev((s) => { const x = document.querySelector(s + ' > span'); const r = x.getBoundingClientRect(); return { text: x.textContent.trim(), w: Math.round(r.width) }; }, path);
    await page.setViewport(900, 900, 1); await delay(500); const narrow = await seen();
    step('★ 900 px: “your knowledge folder” keeps its words', narrow.text.length > 5 && narrow.w > 60, narrow); await shot('home-folder-900');
    await page.setViewport(1440, 900, 1); await delay(500);
    await press(path); await until('Setup at Start', () => !!document.getElementById('su-folder-change') && !document.getElementById('setup-dock').hidden); await delay(1200);
    step('★ a press on it opens Setup › Start, and nothing else', await ev(() => !!document.querySelector('.wk-page') && !document.querySelector('.chp-view') && !document.documentElement.hasAttribute('data-chat-map')), await ev(() => document.documentElement.getAttribute('data-chat-map')));
    await ev(async () => { (await import('/next/views/setup/wire.js')).closeSetup(); }); await delay(400);
  }
  step('★ at the top, beside Ask, with the same sign and word', await ev(() => { const b = document.getElementById('wk-map'); return b.previousElementSibling.id === 'wk-ask' && b.textContent.trim() === 'Map'; }));
  await press('#wk-map'); await big(); await page.pressKey('Escape'); await delay(600); await page.pressKey('Escape'); await delay(600);
  step('Leave full screen: Ask stands beside the map, so one can ask', await ev(() => document.documentElement.getAttribute('data-chat-map') === 'split' && !!document.getElementById('chat-input')));
  await press('#chat-map-btn'); await delay(500);
  step('“Hide the map” stays in Ask; “Back to Home” was the other press', await ev(() => !document.documentElement.hasAttribute('data-chat-map') && !!document.getElementById('chat-input')));

  console.log('\n§4 narrow');
  for (const w of [900, 375]) {
    await page.setViewport(w, 812, 1); await delay(400);
    await ev(() => { document.querySelector('.rail-btn[data-view="domains"]').click(); }); await until('a domain', () => !!document.getElementById('dm-map-btn')); await delay(600);
    const n = await ev(() => { const m = document.getElementById('dm-map-btn').getBoundingClientRect(); const a = document.getElementById('dm-ask-btn').getBoundingClientRect(); const s = document.querySelector('#dm-map-btn > span').getBoundingClientRect(); return { w: m.width, word: s.width, row: Math.abs(m.top - a.top) <= 2, name: document.getElementById('dm-map-btn').textContent.trim(), over: document.documentElement.scrollWidth - innerWidth }; });
    step(`★ ${w} px: the sign alone, on the row of Ask, named “Map”`, n.w < 50 && n.word <= 1 && n.row && n.name === 'Map' && n.over <= 0, n); await shot('domain-' + w);
  }

  console.log('\n§3 no pages yet, and the map switched off');
  await page.setViewport(1440, 900, 1); await delay(400);
  await page.evaluate(async () => { const a = await import('/next/app.js'); a.requestDomain('empty-shelf'); a.navigate('domains'); }); await until('the empty domain', () => /Empty Shelf/.test((document.querySelector('.kit-op-title') || {}).textContent || '')); await delay(500);
  const em = await ev(() => { const b = document.getElementById('dm-map-btn'); return { t: b.textContent.trim(), d: b.disabled }; });
  step('★ a domain with no page: “add a source first”', em.d && em.t === 'Map · add a source first', em);
  await fetch(origin + '/api/config/constellation', { method: 'POST', headers: { 'Content-Type': 'application/json', origin }, body: JSON.stringify({ mode: 'off' }) });
  await ev(() => { localStorage.setItem('curator-next-map-setting-v1', JSON.stringify({ mode: 'off' })); document.querySelector('.rail-btn[data-view="home"]').click(); }); await until('Home', () => !!document.getElementById('wk-map')); await delay(500);
  const off = await ev(() => { const b = document.getElementById('wk-map'); return { t: b.textContent.trim(), tip: b.title }; });
  await press('#wk-map'); await until('Settings', () => !!document.querySelector('[data-stg-map]')); await delay(400);
  step('★ switched off: the door says so and leads to the setting', off.t === 'Map is off' && off.tip === 'Turn on in Settings', off);
  step('no error on the page', page.consoleErrors.filter((x) => !/favicon|Failed to load resource/.test(x)).length === 0, page.consoleErrors.slice(0, 3));
} catch (err) {
  failed++; console.log('  ✗ the run stopped: ' + ((err && err.stack) || err)); if (serverLog) console.log(serverLog.slice(-800));
} finally {
  if (browser) await browser.close().catch(() => {});
  child.kill('SIGTERM'); await delay(300);
  rmSync(base, { recursive: true, force: true, maxRetries: 5 });
}
console.log(`\n${failed ? '✗' : '✓'} e2e-map-doors: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
