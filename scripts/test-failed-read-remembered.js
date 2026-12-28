#!/usr/bin/env node
/**
 * OFFLINE — a reading that failed is remembered: the repaint it causes asks nothing again.
 * Settings › AI model & keys (v4.25.0): a failed list of models cleared its own key, the
 * repaint wired the tab again, and an error whose words changed asked about 2,000 times a second.
 */
let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d === undefined ? '' : ' ' + JSON.stringify(d))); } };
const any = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : any()), apply: () => any(), construct: () => any() });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'matchMedia', 'addEventListener']) if (!(k in globalThis)) globalThis[k] = any();
const { aiTab } = await import('../src/public/next/views/settings/ai-tab.js');

let asked = 0;
globalThis.fetch = async () => { asked++; return new Response(JSON.stringify({ ok: false, error: 'trouble ' + asked }), { status: 500 }); };
let t = 1e6; const realNow = Date.now; Date.now = () => t;
const state = { section: 'providers', keys: { connected: {} } };
const root = { querySelectorAll: () => [], querySelector: () => null };
let tab;
const h = { state: () => state, token: () => 1, current: () => true, askPick: () => '',
  paintIdle: () => { if (asked < 50) tab.wire(root); } };   // every repaint wires the tab again
tab = aiTab(h);
const settle = () => new Promise((r) => setTimeout(r, 100));
tab.wire(root); await settle();
ok(asked === 1, 'Settings: the repaint after a failed list of models asks nothing', asked);
t += 31000; tab.wire(root); await settle();
ok(asked === 2, '30 s later a repaint asks again', asked);
Date.now = realNow;
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
