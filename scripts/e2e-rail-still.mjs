#!/usr/bin/env node
/**
 * e2e-rail-still.mjs — LIVE_LOCAL. v4.22.0, the owner's test T12: "the left section where we have your brain, shared
 * brain, backup is flickering" while a long backup ran on a busy computer.
 *
 * The real app in a real browser over the synthetic world: Back up now is held for a while, every other answer takes
 * SLOW ms, and the readings a person's own window makes (its focus, Setup's) come again and again. Every change in the
 * rail is counted.
 *   1  the press: the Backup item starts to turn, once
 *   2  while the backup runs and nothing new is read: the rail does not change at all
 *   3  readings that fail: the count stays
 *   4  the rail has no blur to redo in every frame of the turning icon
 *   5  a new number is still painted
 */
import { openIdlePages } from './test-helpers/idle-page.mjs';
import { setTimeout as delay } from 'node:timers/promises';

const SLOW = 700;
let passed = 0; let failed = 0;
const ok = (c, m, x) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 1200) : '')); } };
const I = await openIdlePages();
if (!I) { console.log('⊘ e2e-rail-still: no Chrome / Chromium / Edge found — skipped.'); process.exit(0); }
try {
  const { page } = I;
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const real = window.fetch; const T = window.__t = { slow: 0, fail: false, pending: null, reads: 0 };
    window.fetch = async (u, o) => {
      const s = String(u && u.url ? u.url : u); const post = o && o.method === 'POST';
      if (post && /api\\/sync\\/sync$/.test(s)) await new Promise(() => {});
      if (T.slow) await new Promise((r) => setTimeout(r, T.slow));
      if (/api\\/sync\\/status$/.test(s)) {
        T.reads++;
        if (T.fail) return new Response('{"error":"busy"}', { status: 500, headers: { 'Content-Type': 'application/json' } });
        if (T.pending !== null) { const j = await (await real(u, o)).json(); return new Response(JSON.stringify({ ...j, needsCount: 0, needs: [], changesCount: T.pending }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
      }
      return real(u, o);
    };
  })();` });
  await I.open('backup');
  // Setup's first check since the app started ends once, and its ring then says so ("checking…" → its number): that is
  // news, not flicker. So it is over before anything is counted.
  const settled = await page.evaluate(async () => {
    const W = await import('/next/views/setup/wire.js');
    for (const end = Date.now() + 60000; Date.now() < end; await new Promise((r) => setTimeout(r, 500))) {
      const j = await (await fetch('/api/setup/connect/overview')).json();
      if (Array.isArray(j.sections) && !j.sections.some((s) => s && s.firstCheck)) { await W.refreshSetup(); return document.getElementById('rail-setup').getAttribute('aria-label'); }
    }
    return null;
  });
  ok(!!settled && / — /.test(settled) && !/checking/.test(settled), '0  Setup\'s first check has ended before the measured time', settled);
  await page.evaluate((slow) => {
    window.__t.slow = slow;
    window.__m = [];
    const name = (n) => { const e = n.nodeType === 1 ? n : n.parentElement; return e ? e.tagName + '.' + (e.getAttribute('class') || '') : '?'; };
    new MutationObserver((l) => { for (const r of l) window.__m.push(r.type + ' ' + (r.attributeName || '') + ' ' + name(r.target) + (r.type === 'attributes' ? ': ' + r.oldValue + ' → ' + r.target.getAttribute(r.attributeName) : '')); })
      .observe(document.getElementById('rail'), { subtree: true, childList: true, attributes: true, attributeOldValue: true, characterData: true });
  }, SLOW);
  const take = () => page.evaluate(() => window.__m.splice(0));
  /** What an open window asks by itself: its focus (the shell's reading) and Setup's own reading. */
  const readings = async (n) => {
    const before = await page.evaluate(() => window.__t.reads);
    for (let i = 0; i < n; i++) {
      await page.evaluate(async () => { window.dispatchEvent(new Event('focus')); (await import('/next/views/setup/wire.js')).refreshSetup().catch(() => {}); });
      await delay(SLOW * 2 + 600);
    }
    return (await page.evaluate(() => window.__t.reads)) - before;
  };
  const badge = () => page.evaluate(() => { const b = document.querySelector('#rail [data-view="sync"] .rail-badge'); return b ? b.textContent : null; });

  await I.press('#btn-sync-now');
  await delay(500);
  const start = await take();
  ok(await page.evaluate(() => document.querySelector('#rail [data-view="sync"]').classList.contains('is-syncing')), '1  the Backup item turns');
  ok(start.length > 0 && start.length <= 6, `1  the press changes the rail once (${start.length} changes)`, start);

  const n = await readings(5);
  const during = await take();
  ok(n >= 5, `2  the status was read ${n} times meanwhile, each answer ${SLOW} ms late`);
  ok(during.length === 0, `2  ★ the rail did not change at all (${during.length} changes)`, during);

  const was = await badge();
  await page.evaluate(() => { window.__t.fail = true; });
  await readings(3);
  const failing = await take();
  ok(was !== null && (await badge()) === was, '3  ★ readings that fail leave the count where it was', { was, now: await badge() });
  ok(failing.length === 0, `3  and change nothing while it turns (${failing.length} changes)`, failing);
  await page.evaluate(() => { window.__t.fail = false; });

  ok(await page.evaluate(() => getComputedStyle(document.getElementById('rail')).backdropFilter) === 'none', '4  no blur behind the turning icon');

  await page.evaluate(() => { window.__t.pending = 41; });
  await readings(1);
  ok((await badge()) === '41', '5  a new number is painted', await badge());
} finally { await I.close(); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
