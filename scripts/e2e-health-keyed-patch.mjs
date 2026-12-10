#!/usr/bin/env node
/**
 * Wiki health keeps its nodes across a paint: the browser half.
 * LIVE_LOCAL: it needs a browser, not a key, and self-skips at exit 0 without one.
 *
 * Real Chrome over CDP, real mouse events at viewport coordinates, the real
 * server on an isolated workspace with a fake HOME. The model is stubbed
 * (test-helpers/health-model-stub.mjs): no provider call is possible, and the
 * stub's refusal log is asserted empty.
 *
 * The offline half, scripts/test-next-health-morph.js, holds the matching logic.
 * This holds what only a browser can say: node identity through real paints,
 * focus through a real focus fixup, real clicks on a disabled button, the real
 * drawer layer (a row's ›, Review…, the drawer's own buttons), and exactly one
 * request per press through every action in the section. It walks the ONE-list
 * Health tab (v4.13.0: rows, one button each, details in a drawer; no lanes, no folds).
 */

import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { launchBrowser, findBrowser } from './visual/browser.js';
import { CdpConnection, CdpPage } from './visual/cdp.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;
let failed = 0;
function ok(cond, msg, detail) {
  if (cond) { passed++; console.log('  ✓ ' + msg + (detail ? ' — ' + String(detail).slice(0, 160) : '')); }
  else { failed++; console.log('  ✗ FAILED: ' + msg + (detail !== undefined ? ' — ' + String(detail).slice(0, 500) : '')); }
}
const section = (t) => console.log('\n' + t);

if (!findBrowser()) {
  console.log('⊘ e2e-health-keyed-patch: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

// ── The real files, fingerprinted ──────────────────────────────────────────
const REAL = [path.join(REPO, '.curator-config.json'), path.join(os.homedir(), 'Library/Application Support/The Curator/.curator-config.json')];
const fingerprint = () => REAL.map((f) => { try { const b = readFileSync(f); return createHash('sha256').update(b).digest('hex') + ' ' + b.length; } catch { return 'absent'; } }).join('|');
const before = fingerprint();

// ── The isolated world ─────────────────────────────────────────────────────
const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-health-'));
const ws = { domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home') };
mkdirSync(ws.home); mkdirSync(ws.userData, { recursive: true });
execFileSync(process.execPath, [path.join(REPO, 'scripts/demo-domain.mjs'), ws.domains], {
  cwd: REPO, stdio: 'ignore', env: { ...process.env, HOME: ws.home, CURATOR_TEST_DOMAINS_DIR: ws.domains, CURATOR_TEST_USER_DATA_DIR: ws.userData },
});
const WORDS = ['ledger', 'quorum', 'tidal', 'sonar', 'prism', 'cobalt', 'meridian', 'harbor', 'lattice', 'ember', 'vector', 'glacier', 'orbit', 'canopy', 'saffron', 'basalt', 'quartz', 'willow', 'falcon', 'marble', 'onyx', 'juniper', 'aurora', 'cedar', 'delta', 'fjord', 'gantry', 'hollow', 'indigo', 'jasper', 'kelvin', 'lumen', 'mosaic', 'nimbus', 'opal', 'pylon', 'quill', 'rivet', 'summit', 'thistle', 'umbra', 'vellum', 'wharf', 'xenon', 'yarrow', 'zephyr', 'anvil', 'beacon', 'cinder', 'dune'];
function buildDomain(name, { readonly = false } = {}) {
  const w = path.join(ws.domains, name, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(w, f), { recursive: true });
  writeFileSync(path.join(ws.domains, name, 'CLAUDE.md'), readonly ? '---\nreadonly: true\n---\n# ' + name + '\n' : '# ' + name + '\n');
  const page = (t, opening) => `---\ntype: concept\ntags: [type/concept]\n---\n\n# ${t}\n\n${opening}\n\n## Key Facts\n\n- A fact recorded about ${t}.\n\n## Related\n\n- [[wiki-hub]]\n`;
  const linked = [];
  const concept = (s, opening) => writeFileSync(path.join(w, 'concepts', s + '.md'), page(s, opening || 'Notes about ' + s + '.'));
  // 60 topic pairs, past the 50-card page, so Show more is real.
  for (let i = 0; i < 60; i++) {
    const a = WORDS[i % WORDS.length] + (i >= WORDS.length ? '-two' : '') + '-method';
    concept(a); concept(a + '-notes'); linked.push(a, a + '-notes');
  }
  // Spelling variants, for the batch.
  for (const [a, b] of [['hand-off', 'handoff'], ['e-mail', 'email'], ['open-ai', 'openai']]) { concept(a); concept(b); linked.push(a, b); }
  // One name in two folders, for the Merge that deletes a page and so still asks.
  concept('shared-name'); linked.push('shared-name');
  writeFileSync(path.join(w, 'entities', 'shared-name.md'), '---\ntype: entity\n---\n\n# Shared name\n\nA company.\n\n## Related\n\n- [[wiki-hub]]\n');
  // Pages nothing links to, for Dismiss and Rescue.
  const orphans = ['stray-one', 'stray-two', 'stray-three', 'stray-four'];
  for (const s of orphans) writeFileSync(path.join(w, 'concepts', s + '.md'), `---\ntype: concept\n---\n\n# ${s}\n\nAlone.\n\n## Key Facts\n\n- A fact about ${s}.\n`);
  writeFileSync(path.join(w, 'concepts', 'wiki-hub.md'), `---\ntype: concept\n---\n\n# Hub\n\nAn index page.\n\n## Related\n\n${linked.map((s) => `- [[${s}]]`).join('\n')}\n- [[concepts/wiki-hub]]\n- [[nowhere-at-all]]\n- [[ledger-methodd]]\n`);
  writeFileSync(path.join(w, 'summaries', 'a-summary.md'), `---\ntype: summary\n---\n\n# A summary\n\nA summary.\n\n## Key Takeaways\n\n- One point.\n\n## Concepts Introduced or Referenced\n\n- [[wiki-hub]]\n- [[wiki-hub]]\n`);
  writeFileSync(path.join(w, 'index.md'), `# Wiki Index — ${name}\n\n| Page | Summary |\n|---|---|\n| [[wiki-hub]] | hub |\n`);
  writeFileSync(path.join(w, 'log.md'), '# Log\n');
}
for (const d of ['alpha', 'beta', 'gamma']) buildDomain(d);
buildDomain('mirror', { readonly: true });
writeFileSync(path.join(ws.userData, '.curator-config.json'), JSON.stringify({
  activeProvider: 'gemini', domainsPath: ws.domains, geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential',
  aiHealth: { semanticDupeMaxPairs: 500, costCeilingTokens: 2000000 },
}, null, 2), { mode: 0o600 });
const stubLog = path.join(base, 'stub.log');
writeFileSync(stubLog, '');

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
Object.assign(env, { PORT: String(port), CURATOR_NO_OPEN: '1', HOME: ws.home, CURATOR_TEST_USER_DATA_DIR: ws.userData, CURATOR_TEST_DOMAINS_DIR: ws.domains, HEALTH_STUB_LOG: stubLog });
const child = spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/health-model-stub.mjs'), path.join(REPO, 'src/server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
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
  await page.setViewport(1280, 900, 1);
  const exceptions = [];
  const warnings = [];
  await page.send('Runtime.enable');
  conn.on(page.sessionId, 'Runtime.exceptionThrown', (p) => exceptions.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text));
  conn.on(page.sessionId, 'Runtime.consoleAPICalled', (p) => { if (p.type === 'warning') warnings.push(p.args.map((a) => a.value || a.description).join(' ')); });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const f = window.fetch; window.__reqs = [];
    window.fetch = (...a) => { const o = a[1] || {}; window.__reqs.push({ m: o.method || 'GET', u: typeof a[0] === 'string' ? a[0] : a[0].url, b: typeof o.body === 'string' ? o.body : '' }); return f(...a); };
  })();` });

  const openDomain = async (slug) => {
    await page.navigate(origin + '/api/version');
    await page.evaluate(() => {
      localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-view', 'domains'); localStorage.setItem('curator-domain-tab-v2', 'health');
      localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); localStorage.setItem('curator-ai-health-disclosure-seen-v1', 'yes');
      sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1');
    });
    await page.navigate(origin);
    for (let i = 0; i < 100 && !(await page.evaluate(() => !!window.__curatorBooted)); i++) await delay(100);
    await page.evaluate(() => document.querySelector('#rail .rail-btn[data-view="domains"]').click());
    await delay(400);
    await pick(slug);
  };
  const pick = async (slug) => {
    await page.evaluate((s) => { [...document.querySelectorAll('.dm-row[data-domain-slug]')].find((n) => n.dataset.domainSlug === s).click(); }, slug);
    await delay(150);
    await quiet();
  };
  const quiet = async (max = 60000) => {
    let last = ''; let same = 0; const t0 = Date.now();
    while (Date.now() - t0 < max) {
      const cur = await page.evaluate(() => { const s = document.querySelector('.dm-health'); if (!s) return 'BUSY'; const h = s.outerHTML; return (/dm-btn-ring|dm-ai-progress|Counting the pairs|Scanning…/.test(h) ? 'BUSY' : '') + h; });
      if (cur === last && !cur.startsWith('BUSY')) { if (++same >= 6) return true; } else same = 0;
      last = cur; await delay(100);
    }
    throw new Error('the section never settled');
  };
  const place = (sel, y = 320) => page.evaluate((s, yy) => { const e = document.querySelector(s); const m = document.getElementById('main'); m.scrollTop += e.getBoundingClientRect().top - yy; }, sel, y);
  // A real press at the element's own coordinates.
  const press = async (sel, { y, settle = true, at, noPlace = false } = {}) => {
    if (!(await page.evaluate((s) => !!document.querySelector(s), sel))) throw new Error('no target: ' + sel);
    // A control in the drawer stands in the fixed reader layer: nothing to scroll to.
    if (!noPlace) { await place(sel, y); await delay(60); }
    const r = await page.evaluate((s, a) => { const n = a ? document.querySelector(s).querySelector(a) : document.querySelector(s); const b = n.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, sel, at || null);
    await page.evaluate(() => { window.__reqs.length = 0; });
    await page.click(r.x, r.y, { settleMs: 30 });
    if (settle) await quiet();
  };
  const reqs = (re, method) => page.evaluate((src, m) => window.__reqs.filter((q) => new RegExp(src).test(q.u) && (!m || q.m === m)), re.source, method || null);
  const mark = () => page.evaluate(() => { const s = document.querySelector('.dm-health'); s.__mark = 1; s.querySelectorAll('*').forEach((n) => { n.__mark = 1; }); });
  const kept = () => page.evaluate(() => { const s = document.querySelector('.dm-health'); const all = [...s.querySelectorAll('*')]; return { section: !!s.__mark, nodes: all.filter((n) => n.__mark).length, total: all.length }; });
  const focus = () => page.evaluate(() => { const a = document.activeElement; return a === document.body || !a ? 'BODY' : (a.id || (a.innerText || '').trim().slice(0, 30)); });
  const text = (sel) => page.evaluate((s) => document.querySelector(s)?.innerText || null, sel);

  section('§1 The patch, on the real DOM: random trees to random trees');
  await openDomain('alpha');
  const morphUrl = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).find((n) => /shared\/morph\.js/.test(n)));
  ok(!!morphUrl, 'shared/morph.js is loaded by the running page');
  const fuzz = await page.evaluate(async (url) => {
    const { patchInPlace } = await import(url);
    let x = 987654; const rnd = (n) => { x = (x * 1664525 + 1013904223) >>> 0; return x % n; };
    const TAGS = ['div', 'span', 'button', 'details', 'summary', 'p', 'ul', 'li', 'section', 'input'];
    let ids = 0;
    const gen = (d) => {
      const t = TAGS[rnd(TAGS.length)];
      let at = '';
      if (rnd(3) === 0) at += ' class="' + ['row', 'card a', 'row b', 'x'][rnd(4)] + '"';
      if (rnd(4) === 0) at += ' id="i' + (ids++ % 7) + '"';
      if (t === 'details' && rnd(2)) at += ' open';
      if (t === 'button' && rnd(3) === 0) at += ' disabled';
      if (t === 'input') return '<input' + at + ' value="v' + rnd(3) + '">';
      const inner = d > 3 ? '' : Array.from({ length: rnd(5) }, () => (rnd(3) === 0 ? 'text ' + rnd(4) + ' ' : rnd(9) === 0 ? '<svg viewBox="0 0 2 2"><path d="M0 0"></path></svg>' : gen(d + 1))).join('');
      return '<' + t + at + '>' + inner + '</' + t + '>';
    };
    const parse = (html) => { const t = document.createElement('div'); t.innerHTML = html; return t; };
    // The dumb reading: a serialiser of its own, so the patch's isEqualNode is not marking its own work.
    const canon = (n) => (n.nodeType === 3 ? JSON.stringify(n.nodeValue)
      : '<' + n.nodeName + ' ' + [...n.attributes].map((a) => a.name + '=' + a.value).sort().join(' ') + '>' + [...n.childNodes].map(canon).join('') + '</>');
    const host = document.createElement('div'); document.body.appendChild(host);
    let bad = 0; let falsy = 0; let n = 0; let identity = 0; let first = null;
    for (let i = 0; i < 600; i++) {
      ids = 0;
      const live = parse(gen(0) + gen(0));
      host.replaceChildren(live);
      const next = parse(gen(0) + gen(0));
      const snap = next.innerHTML;
      n++;
      const r = patchInPlace(live, next);
      if (r !== true) falsy++;
      if (next.innerHTML !== snap || canon(live) !== canon(parse(snap))) { bad++; first = first || [canon(live), snap]; }
    }
    // A row leaving keeps the rest of the rows, on the real DOM.
    const rows = (names) => parse(names.map((s) => '<div class="row"><span>' + s + '</span></div>').join(''));
    const live = rows(['a', 'b', 'c', 'd']); host.replaceChildren(live);
    const [a, , c, d] = [...live.children];
    patchInPlace(live, rows(['a', 'c', 'd']));
    if (live.children[0] === a && live.children[1] === c && live.children[2] === d) identity = 1;
    host.remove();
    return { n, bad, falsy, identity, first };
  }, morphUrl);
  ok(fuzz.bad === 0, fuzz.n + ' random pairs end equal to the target', JSON.stringify(fuzz.first));
  ok(fuzz.falsy === 0, 'and every one reported true', fuzz.falsy);
  ok(fuzz.identity === 1, 'a row leaving keeps the rows after it as the same nodes');

  section('§2 Nodes and focus across real paints');
  // One list now (no folds, no lanes): the orphans row is a row node like any other.
  const orphansRow = await page.evaluate(() => !!document.querySelector('.dm-health .yh-row[data-group-key="orphans"]'));
  ok(orphansRow, 'the pages-nothing-links-to choice is a row of the one list');
  await mark();
  await press('#dm-rescan-btn');
  let k = await kept();
  ok(k.section, 'Rescan: the section is the same node');
  ok(k.nodes >= k.total * 0.9, 'and nearly everything in it', k.nodes + ' of ' + k.total);
  ok((await focus()) === 'dm-rescan-btn', 'and focus is back on Rescan after it was disabled while it ran', await focus());
  ok(await page.evaluate(() => { const r = document.querySelector('.dm-health .yh-row[data-group-key="orphans"]'); return !!r && r.__mark === 1; }), 'a row is the same node through a rescan');
  ok((await reqs(/\/api\/health\/alpha(\?|$)/, 'GET')).length === 1, 'one press, one scan');

  await mark();
  // A merge that deletes a page still asks; a free repair runs on the press (the press
  // rule, owner's decision 2026-11-05). On the one list the deleting row's button opens
  // its drawer, the drawer's Merge closes it and the question opens ON THE ROW.
  const reviewBtn = '.dm-health [data-group-key="crossFolderDupes"] .yh-review-btn';
  const mergeBtn = '#reader-root .kit-drawer [data-health-do="merge-type"][data-type="crossFolderDupes"]';
  const drawerOpen = () => page.evaluate(() => !!document.querySelector('#reader-root .kit-drawer'));
  const askMerge = async () => {
    await press(reviewBtn, { y: 500, settle: false });
    for (let i = 0; i < 40 && !(await page.evaluate((s) => !!document.querySelector(s), mergeBtn)); i++) await delay(50);
    ok(await drawerOpen() && await page.evaluate((s) => !!document.querySelector(s), mergeBtn), 'a deleting row\'s button opens its drawer, with a Merge that names what it deletes');
    await press(mergeBtn, { noPlace: true, settle: false });
    await delay(400);
  };
  ok(await page.evaluate((s) => !!document.querySelector(s), reviewBtn), 'this wiki has a deleting choice (the same name in two folders), to ask about');
  await askMerge();
  k = await kept();
  ok(k.section && !!(await text('.dm-confirm-card')), 'a deleting Merge: the question opens on the row, nothing was replaced');
  ok(!(await drawerOpen()), 'and the drawer closed on the press');
  ok((await focus()) === 'dm-confirm-no', 'focus moves into it, onto Cancel, so a held Enter cannot answer it', await focus());
  ok((await reqs(/\/api\/health\/alpha\/fix$/, 'POST')).length === 0, 'and nothing was sent yet');
  await press('#dm-confirm-no');
  await delay(400);
  ok(!(await text('.dm-confirm-card')), 'Cancel closes it');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.id === 'yh-open-crossFolderDupes'), 'and focus returns to the row\'s button that asked', await focus());
  ok((await kept()).section, 'and the section is still the same node');

  section('§3 One press is one request, after many paints');
  await askMerge();
  await press('#dm-confirm-yes');
  await delay(1600);
  ok((await reqs(/\/api\/health\/alpha\/fix$/, 'POST')).length === 1, 'a deleting Merge, answered, after many paints of the same section: exactly one POST', JSON.stringify(await reqs(/\/fix$/)));
  const FREE = 'missingBacklinks';
  const openFree = '.dm-health [data-group-key="' + FREE + '"] #yh-open-' + FREE;
  const repairBtn = '#reader-root .kit-drawer [data-health-do="repair-type"][data-type="' + FREE + '"]';
  if (await page.evaluate((s) => !!document.querySelector(s), openFree)) {
    await press(openFree, { y: 500, settle: false });
    for (let i = 0; i < 40 && !(await page.evaluate((s) => !!document.querySelector(s), repairBtn)); i++) await delay(50);
    await press(repairBtn, { noPlace: true, settle: false });
    ok(!(await page.evaluate(() => !!document.getElementById('dm-confirm-yes'))), 'a free repair asks nothing');
    await delay(1600);
    ok((await reqs(/\/api\/health\/alpha\/fix$/, 'POST')).length === 1, 'a free repair from its drawer: one press, one POST, no question');
  }
  if (await page.evaluate(() => !!document.getElementById('dm-repair-all-btn'))) {
    await press('#dm-repair-all-btn');
    ok(!(await page.evaluate(() => !!document.getElementById('dm-confirm-yes'))), 'Repair all asks nothing');
    await delay(1600);
    const sent = await reqs(/\/api\/health\/alpha\/fix$/, 'POST');
    ok(sent.length >= 2 && sent.length <= 4, 'Repair all: one POST per free row', JSON.stringify(sent));
  }
  ok((await reqs(/\/fix-all-safe$/, 'POST')).length === 0, 'and the route that also deletes is never called');
  ok((await kept()).section, 'and the section survived all of it');

  // Compare wears its cost, and waits for it: the row has to be on screen first.
  const compareReady = async () => {
    await place('[data-group-key="compare"]');
    for (let i = 0; i < 400 && await page.evaluate(() => { const b = document.querySelector('.dm-quick-btn[data-action="semanticDupes"]'); return !b || b.disabled; }); i++) await delay(50);
    await delay(100);
  };
  section('§4 A press inside a disabled button');
  await compareReady();
  const control = await page.evaluate(() => {
    const b = document.querySelector('.dm-quick-btn[data-action="semanticDupes"]');
    const svg = b.querySelector('svg');
    b.disabled = true;
    window.__sawPress = 0;
    document.querySelector('.dm-health').addEventListener('click', () => { window.__sawPress++; }, { once: true });
    return !!svg;
  });
  ok(control, 'the button has an icon inside it to press');
  await press('.dm-quick-btn[data-action="semanticDupes"]', { at: 'svg', settle: false });
  await delay(250);
  const saw = await page.evaluate(() => window.__sawPress);
  console.log('    (a real click reached the section ' + saw + ' time(s) in this browser)');
  ok(!(await text('.dm-confirm-card')), 'a real click on its icon opens nothing');
  ok((await reqs(/semantic-dupes/)).length === 0, 'and sends nothing');
  // A click that does get through to the delegate: the control proves it arrived.
  const scripted = await page.evaluate(() => {
    window.__sawPress = 0;
    document.querySelector('.dm-health').addEventListener('click', () => { window.__sawPress++; }, { once: true });
    document.querySelector('.dm-quick-btn[data-action="semanticDupes"] svg').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return window.__sawPress;
  });
  ok(scripted >= 1, 'a scripted click on the icon does reach the section (the control)');
  await delay(250);
  ok(!(await text('.dm-confirm-card')), 'and the delegate still does nothing, because the button is disabled');
  await page.evaluate(() => { document.querySelector('.dm-quick-btn[data-action="semanticDupes"]').disabled = false; });

  section('§5 Duplicates: every action, once');
  await compareReady();
  await press('.dm-quick-btn[data-action="semanticDupes"]');
  await press('#dm-confirm-yes');
  ok((await reqs(/semantic-dupes\/scan/, 'POST')).length === 1, 'Compare the next: one run');
  await mark();
  await press('.dm-review-btn', { settle: false });
  ok(await page.evaluate(() => !!document.querySelector('.hr-desk')), 'Review opens the desk');
  ok((await kept()).section, 'in the same section');
  ok((await focus()) === 'hr-title', 'focus lands on the pair title', await focus());
  ok(await page.evaluate(() => document.getElementById('hr-merge').disabled), 'Merge is shut on arrival');
  await press('#hr-merge', { settle: false }); await delay(100);
  ok((await reqs(/\/api\/health\/alpha\/fix$/)).length === 0, 'and a press on it sends nothing');
  const armed = async () => { for (let i = 0; i < 200; i++) { if (await page.evaluate(() => { const m = document.getElementById('hr-merge'); return !!m && !m.disabled; })) return true; await delay(25); } return false; };
  ok(await armed(), 'the comparison, seen for 500 ms, opens the gate');
  ok((await reqs(/semantic-dupes\/preview/, 'POST')).length === 0, 'and it is not asked for again while it waits');

  // Reported, not asserted: a timing here would be a flake. On this size of list
  // a paint must stay far under a frame's worth of a press's feedback.
  const cost = await page.evaluate(async (url) => {
    const { patchInPlace } = await import(url);
    const sec = document.querySelector('.dm-health');
    const a = sec.cloneNode(true); const b = sec.cloneNode(true);
    b.querySelector('.hr-pane-goes').remove();
    const host = document.createElement('div'); host.style.display = 'none'; host.appendChild(a); document.body.appendChild(host);
    const t0 = performance.now(); patchInPlace(a, b); const ms = performance.now() - t0;
    host.remove();
    return { ms: Math.round(ms * 10) / 10, nodes: sec.querySelectorAll('*').length };
  }, morphUrl);
  console.log('    (patching ' + cost.nodes + ' nodes took ' + cost.ms + ' ms)');

  const nameOf = (side) => text('.hr-pane-' + side + ' .hr-pane-name');
  const before = await nameOf('stays');
  await page.evaluate(() => { document.getElementById('hr-flip').__flipBtn = 1; });
  await press('#hr-flip', { settle: false });
  ok((await focus()) === 'hr-flip', 'Keep this one instead keeps focus', await focus());
  ok(await page.evaluate(() => document.getElementById('hr-flip').__flipBtn === 1), 'and is the same button');
  ok((await nameOf('goes')) === before, 'the pair now reads the other way round');
  ok(await page.evaluate(() => document.getElementById('hr-merge').disabled), 'and the gate closed again');
  ok(await armed(), 'and opens again, for this direction');
  // Leave the spelling variants for the batch below: walk to a pair the batch would not take.
  for (let i = 0; i < 80 && /Spelling variant/.test(await text('.hr-facts')); i++) {
    await press('#hr-next', { settle: false });
    await delay(60);
  }
  ok(await armed(), 'and on the next pair too');
  const stays = await nameOf('stays'); const goes = await nameOf('goes');
  await press('#hr-merge', { y: 600 });
  const merges = await reqs(/\/api\/health\/alpha\/fix$/, 'POST');
  ok(merges.length === 1, 'Merge: exactly one POST', merges.length);
  ok(merges[0] && merges[0].b.includes(stays) && /"basis":"[0-9a-f]+"/.test(merges[0].b), 'and it merges in the direction on screen, with its basis');
  const fileOf = async (name) => { for (const f of ['concepts', 'entities']) if (existsSync(path.join(ws.domains, 'alpha/wiki', f, name + '.md'))) return true; return false; };
  ok(!(await fileOf(goes)), 'the page it said it deletes is gone');
  ok(await fileOf(stays), 'the page it said it keeps is there');
  ok((await kept()).section, 'and the section survived all of it');
  ok((await focus()) === 'hr-title', 'focus goes to the pair title', await focus());
  await armed();
  for (let i = 0; i < 80 && /Spelling variant/.test(await text('.hr-facts')); i++) {
    await press('#hr-next', { settle: false });
    await delay(60);
  }
  await armed();
  await press('#hr-keep');
  ok((await reqs(/\/dismiss$/, 'POST')).length === 1, 'Keep both: one POST');
  await armed();
  await press('#hr-done');
  ok(await page.evaluate(() => !document.querySelector('.hr-desk') && document.querySelectorAll('.dm-health .yh-row').length > 0), 'Done: back to the list');
  await delay(600);
  // The spelling batch: the row's Review… opens its drawer; the drawer's Merge asks on the row.
  await press('.dm-health [data-group-key="spelling"] .yh-review-btn', { y: 500, settle: false });
  await delay(400);
  await press('#reader-root .kit-drawer [data-health-do="merge-spelling"]', { noPlace: true, settle: false });
  await delay(400);
  ok(!!(await text('.dm-confirm-card')), 'Merge N spelling variants asks on its row first');
  await press('#dm-confirm-yes');
  ok((await reqs(/merge-batch/, 'POST')).length === 1, 'Merge N spelling variants: one POST');
  await delay(600);
  if (await page.evaluate(() => !!document.querySelector('.dm-quick-btn[data-action="semanticDupes"]'))) {
    await compareReady();
    await press('.dm-quick-btn[data-action="semanticDupes"]');
    ok(!!(await text('.dm-confirm-card')), 'Compare the next opens its confirm');
    await press('#dm-confirm-no');
  }
  // Surviving nodes hand the browser's scroll anchoring something to hold. This
  // press sits under the list and the confirm opens above it, so with anchoring
  // on, the browser moves scrollTop and carries the confirm further off screen.
  await place('[data-group-key="compare"]', 500); await delay(60);
  await press('.dm-health #yh-open-compare', { y: 500, settle: false });
  await delay(400);
  const scrollBefore = await page.evaluate(() => document.getElementById('main').scrollTop);
  await press('#reader-root .kit-drawer [data-health-do="forget"]', { noPlace: true, settle: false });
  await delay(400);
  const scrollAfter = await page.evaluate(() => document.getElementById('main').scrollTop);
  ok(Math.abs(scrollAfter - scrollBefore) <= 1, 'a confirm opening above the press leaves scrollTop alone', scrollAfter + ' from ' + scrollBefore);
  ok(!!(await text('.dm-confirm-card')), 'Forget all comparisons opens its confirm');
  await press('#dm-confirm-yes');
  ok((await reqs(/semantic-dupes\/forget/, 'POST')).length === 1, 'and its Confirm sends one forget');

  section('§6 Rows and plans');
  await pick('beta');
  // Leave as is, in the orphans drawer: the drawer is patched in place, so the rows
  // the person did not press are the very nodes they were.
  await press('.dm-health #yh-open-orphans', { y: 450, settle: false });
  await delay(500);
  const drawerRows = '#reader-root .kit-drawer .dm-dismiss-btn';
  const rowsBefore = await page.evaluate((q) => document.querySelectorAll(q).length, drawerRows);
  ok(rowsBefore >= 3, 'the orphans drawer lists the pages, each with Leave as is', rowsBefore);
  await page.evaluate(() => { document.querySelectorAll('#reader-root .kit-drawer *').forEach((n) => { n.__mark = 1; }); });
  await press('#reader-root .kit-drawer .dm-dismiss-btn', { noPlace: true, settle: false });
  await delay(1600);
  ok((await reqs(/\/dismiss$/, 'POST')).length === 1, 'Leave as is: one POST');
  ok(await page.evaluate(() => !!document.querySelector('#reader-root .kit-drawer .dm-left-undo-btn')), 'the row stays in place, with Undo');
  ok(await page.evaluate((q) => { const b = [...document.querySelectorAll(q)]; return b.length > 0 && b.every((x) => x.__mark === 1); }, drawerRows), 'and the other rows are the same nodes');
  await press('#reader-root [data-drawer-close]', { noPlace: true, settle: false });
  await delay(500);
  ok(!(await drawerOpen()), 'the drawer closes');
  await press('.dm-health #yh-open-left', { y: 500, settle: false });
  for (let i = 0; i < 60 && !(await page.evaluate(() => !!document.querySelector('#reader-root .dm-restore-btn'))); i++) await delay(50);
  ok(!!(await page.evaluate(() => document.querySelector('#reader-root .dm-restore-btn'))), 'opening Left as is, with a real press, loads its list');
  await press('#reader-root .dm-restore-btn', { noPlace: true, settle: false });
  await delay(1200);
  ok((await reqs(/\/undismiss$/, 'POST')).length === 1, 'Bring back: one POST');
  await press('#reader-root [data-drawer-close]', { noPlace: true, settle: false });
  await delay(500);
  await press('.dm-quick-btn[data-action="orphans"]');
  await press('#dm-confirm-yes');
  ok((await reqs(/orphans\/plan/, 'POST')).length === 1, 'Rescue: one plan');
  await press('#dm-plan-discard-btn');
  ok(!(await text('.dm-plan-card')), 'Discard closes the plan');
  await press('.dm-quick-btn[data-action="orphans"]');
  await press('#dm-confirm-yes');
  await press('#dm-plan-apply-btn');
  ok((await reqs(/orphans\/apply/, 'POST')).length === 1, 'Apply this plan: one POST');
  await press('.dm-quick-btn[data-action="indexPlan"]');
  ok((await reqs(/index\/plan/, 'POST')).length === 1, 'Rebuild index: one plan');
  await press('#dm-plan-apply-btn');
  ok((await reqs(/index\/apply/, 'POST')).length === 1, 'and one apply');

  section('§7 The drawer, with real presses');
  const rowOpen = '.dm-health [data-group-key="missingBacklinks"] #yh-open-missingBacklinks, .dm-health [data-group-key="orphans"] #yh-open-orphans';
  const which = await page.evaluate((s) => document.querySelector(s)?.id || '', rowOpen);
  ok(!!which, 'a row has a › to press', which);
  await press('.dm-health #' + which, { y: 450, settle: false });
  await delay(500);
  ok(await drawerOpen(), 'a press on a row\'s › opens its drawer');
  await page.evaluate(() => { document.querySelector('#reader-root .kit-drawer').__mark = 1; });
  // The race itself. A paint from the same task as the press composes the section
  // from state; the drawer is another layer and must neither close nor be replaced.
  const race = await page.evaluate(() => new Promise((res) => {
    document.getElementById('dm-rescan-btn').click();
    setTimeout(() => { const d = document.querySelector('#reader-root .kit-drawer'); res({ open: !!d, same: !!d && d.__mark === 1 }); }, 1500);
  }));
  await quiet();
  ok(race.open && race.same, 'a paint landing while it is open neither closes it nor replaces it', JSON.stringify(race));
  await press('#reader-root [data-drawer-close]', { noPlace: true, settle: false });
  await delay(500);
  ok(!(await drawerOpen()), 'and it closes on its own close');
  ok(await page.evaluate((id) => document.activeElement && document.activeElement.id === id, which), 'focus goes back to the › that opened it', await focus());

  section('§8 A read-only read-only copy');
  await pick('mirror');
  ok(await page.evaluate(() => document.querySelectorAll('.dm-health .yh-row').length > 0), 'a read-only copy still lists its rows');
  ok(await page.evaluate(() => document.querySelectorAll('.dm-health .dm-quick-btn, .dm-health .yh-review-btn, .dm-health #dm-repair-all-btn, .dm-health .dm-review-btn, .dm-health [data-health-do]').length === 0), 'no action on a read-only copy');
  await press('#dm-rescan-btn');
  ok((await reqs(/\/api\/health\/mirror(\?|$)/, 'GET')).length === 1, 'Rescan still works there, once');

  section('§9 A section never survives a domain switch');
  await mark();
  await pick('gamma');
  ok(!(await kept()).section, 'switching domains replaces the section whole');
  await press('#dm-rescan-btn');
  const gammaScans = await reqs(/\/api\/health\/gamma(\?|$)/, 'GET');
  const mirrorScans = await reqs(/\/api\/health\/mirror(\?|$)/, 'GET');
  ok(gammaScans.length === 1 && mirrorScans.length === 0, 'Rescan on the new section scans the new domain, once');

  section('§10 Leaving during a run');
  await press('.dm-quick-btn[data-action="semanticDupes"]');
  await page.evaluate(() => { document.getElementById('dm-confirm-yes').click(); });
  await delay(60);
  await page.evaluate(() => document.querySelector('#rail .rail-btn[data-view="home"]').click());
  await delay(1200);
  ok(!(await page.evaluate(() => !!document.querySelector('.dm-health'))), 'the Home view holds no Health section, and no paint from the abandoned mount put one back');
  await page.evaluate(() => document.querySelector('#rail .rail-btn[data-view="domains"]').click());
  await delay(600);
  await pick('gamma');
  await press('#dm-rescan-btn');
  ok((await reqs(/\/api\/health\/gamma(\?|$)/, 'GET')).length === 1, 'back on the page, one press is one scan');

  section('§11 The patch failing degrades to today\'s replacement');
  await pick('beta');
  await mark();
  await page.evaluate(() => {
    const real = Element.prototype.setAttribute;
    window.__restoreAttr = () => { Element.prototype.setAttribute = real; };
    Element.prototype.setAttribute = function (...a) {
      if (this.closest && this.closest('.dm-health')) throw new Error('forced for this test');
      return real.apply(this, a);
    };
  });
  warnings.length = 0;
  await press('#dm-rescan-btn', { settle: false });
  await delay(800);
  await page.evaluate(() => window.__restoreAttr());
  await quiet();
  ok(warnings.some((w) => /patch failed/.test(w)), 'the failure is on the console, not silent', warnings.join(' | '));
  ok(!(await kept()).section, 'the section was replaced whole');
  ok(await page.evaluate(() => !!document.querySelector('.dm-health #dm-rescan-btn') && !document.querySelector('.dm-health #dm-rescan-btn').disabled), 'and the screen works: Rescan is there and enabled');
  await press('#dm-rescan-btn');
  ok((await reqs(/\/api\/health\/beta(\?|$)/, 'GET')).length === 1, 'the replacement bound itself once: one press, one scan');
  await mark();
  await press('#dm-rescan-btn');
  ok((await kept()).section, 'and the next paint keeps nodes again');

  section('§12 Clean exit');
  ok(exceptions.length === 0, 'no uncaught exception in the page', exceptions.join(' | '));
  ok(!readFileSync(stubLog, 'utf8').includes('blocked'), 'no call reached for any host but the stub');
  ok(!/patch did not match/.test(warnings.join(' ')), 'the patch never reported a mismatch');
} catch (e) {
  ok(false, 'the walk finished', e.stack);
  console.log(serverLog.slice(-800));
} finally {
  try { await conn?.close(); } catch { /* closing */ }
  try { await browser?.close(); } catch { /* closing */ }
  child.kill('SIGTERM');
  await delay(200);
  rmSync(base, { recursive: true, force: true });
}
ok(fingerprint() === before, 'the real config files are byte-identical');
console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
process.exit(0);
