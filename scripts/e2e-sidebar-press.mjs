#!/usr/bin/env node
/**
 * e2e-sidebar-press.mjs: A PRESS ON A SIDEBAR ROW IS NOT LOST WHILE THE LIST IS READ AGAIN (LIVE_LOCAL; v4.26.1).
 *
 * The app's own row (shared/sidebar.js, sidebar.css) and its own patcher (shared/morph.js) on an empty page in a real
 * browser, no server of the app. The button goes down on each part of a row, the list is patched with new figures and a
 * new mark, the button comes up: the row must answer once. The names are what a folder can be called. It is the reading
 * of draft pull request 291: the mark at a row's end, and every part of a folder named by hand, still lost their press.
 *
 *   node scripts/e2e-sidebar-press.mjs
 */
import http from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as K from './test-helpers/press-kit.mjs';

if (!K.findBrowser()) { console.log('⊘ e2e-sidebar-press: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }
let passed = 0; let failed = 0;
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail) : '')); } };

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'public');
const PAGE = `<!doctype html><link rel="stylesheet" href="/next/shared/sidebar.css"><body><div id="sidebar" style="width:260px"></div><script type="module">
import { renderSidebarRow, renderSidebarGroup } from '/next/shared/sidebar.js';
import { patchInPlace } from '/next/shared/morph.js';
const NAMES = ['garden', 'My Notes', 'v2.docs', 'v2_docs', 'Café'];
const compose = (n) => { const e = document.createElement('div'); e.innerHTML = renderSidebarGroup({ eyebrow: 'KNOWLEDGE', alias: 'dm', rowsHtml: NAMES.map((name) => renderSidebarRow({ alias: 'dm', id: 'dm-row-' + name, name, dotClass: 'cur-sb-dot-1',
  figure: n + ' pages', age: n % 2 ? 'today' : 'yesterday', clock: false, data: { 'domain-slug': name },
  badgesHtml: n % 2 ? '<span class="dm-row-health" data-state="needs-you">◆ 2</span>' : '<span class="dm-row-unscanned-dot" style="width:8px;height:8px;border:1px solid"></span>' })).join('') }); return e; };
const live = compose(0); document.getElementById('sidebar').append(live); window.answers = []; let n = 0;
window.bind = () => live.querySelectorAll('button').forEach((b) => { if (!b.bound) { b.bound = true; b.addEventListener('click', () => window.answers.push(b.dataset.domainSlug)); } });
window.again = () => { const ok = patchInPlace(live, compose(++n)); window.bind(); return ok; };
window.bind(); window.ready = true;
</script>`;
const server = http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x').pathname;
  if (url === '/') { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(PAGE); return; }
  try { const body = readFileSync(path.join(PUBLIC, path.normalize(url))); r.setHeader('content-type', url.endsWith('.css') ? 'text/css' : 'text/javascript'); r.end(body); } catch { r.statusCode = 404; r.end(); }
});
await new Promise((go) => server.listen(0, '127.0.0.1', go));

let b = null;
try {
  b = await K.openBrowser();
  const page = await K.makePage(b.conn);
  await page.setViewport(800, 700, 1);
  await K.goto(page, `http://localhost:${server.address().port}/`);
  for (let i = 0; i < 100 && !(await K.evalSafe(page, () => window.ready === true)); i++) await new Promise((go) => setTimeout(go, 50));
  const ids = await page.evaluate(() => [...document.querySelectorAll('#sidebar button')].map((x) => x.id));
  step('every row has an id of its own', ids.every(Boolean) && new Set(ids).size === ids.length, ids);
  const names = await page.evaluate(() => [...document.querySelectorAll('#sidebar button')].map((x) => x.dataset.domainSlug));
  for (const name of names) {
    const lost = [];
    for (const part of ['.cur-sb-dot', '.cur-sb-name', '.cur-sb-figure', '.cur-sb-age', '.dm-row-health, .dm-row-unscanned-dot', null]) {
      const at = await page.evaluate((a) => {
        window.answers = [];
        const row = [...document.querySelectorAll('#sidebar button')].find((x) => x.dataset.domainSlug === a.name);
        const r = (a.part ? row.querySelector(a.part) : row).getBoundingClientRect();
        return a.part ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: r.right - 3, y: r.top + 3 };
      }, { name, part });
      const mouse = (type, buttons) => page.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1, buttons });
      await mouse('mousePressed', 1);
      const patched = await page.evaluate(() => window.again());
      await mouse('mouseReleased', 0);
      const got = await page.evaluate(() => window.answers);
      if (!patched || got.length !== 1 || got[0] !== name) lost.push([part || 'the edge', got]);
    }
    step(`“${name}”: a press on any part of its row answers once while the list is patched`, lost.length === 0, lost);
  }
} catch (err) { step('the suite ran to the end', false, String((err && err.stack) || err)); } finally {
  if (b) await b.close().catch(() => {});
  server.close();
}
console.log(`\ne2e-sidebar-press: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
