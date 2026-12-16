#!/usr/bin/env node
/**
 * test-app-starts.js — OFFLINE. v4.20.0: THE WHOLE APP'S MODULES EVALUATE, in the order a browser evaluates them.
 *
 * Found by a photograph on 2026-12-16: one new import changed the order in which two modules that import each other
 * are evaluated, a module called a function whose own `let` did not exist yet, and the app showed "The Curator could
 * not finish loading". Every suite was green, because each imports its own part and so starts elsewhere in the circle.
 *
 * This suite imports the real app.js, with nothing lifted, over a page that answers everything with an empty element.
 * It proves that the modules evaluate. It draws no view: the e2e files do that.
 */
const el = () => {
  const node = new Proxy(function () {}, {
    get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : k === 'length' ? 0 : k === 'nodeType' ? 1 : k === 'readyState' ? 'loading'   // boot() waits: only the modules are under test
      : k === 'matches' || k === 'contains' || k === 'hasAttribute' ? () => false : k === 'querySelectorAll' || k === 'children' || k === 'childNodes' ? (k === 'querySelectorAll' ? () => [] : [])
        : k === 'getAttribute' || k === 'closest' ? () => null : node),
    set: () => true, apply: () => node, construct: () => node, has: () => true,
  });
  return node;
};
const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, clear: () => m.clear() }; };
const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
const doc = el();
put('document', doc); put('localStorage', store()); put('sessionStorage', store());
put('navigator', { platform: 'MacIntel', userAgent: 'test', language: 'en' }); put('location', { hash: '', href: 'http://localhost/', origin: 'http://localhost', search: '', pathname: '/', reload() {} });
put('history', { pushState() {}, replaceState() {}, state: null }); put('matchMedia', () => ({ matches: false, addEventListener() {}, addListener() {} }));
for (const k of ['MutationObserver', 'ResizeObserver', 'IntersectionObserver']) put(k, class { observe() {} disconnect() {} unobserve() {} });
for (const k of ['HTMLElement', 'Element', 'Node']) put(k, class {});
put('requestAnimationFrame', () => 0); put('cancelAnimationFrame', () => {}); put('getComputedStyle', () => el()); put('addEventListener', () => {}); put('removeEventListener', () => {}); put('innerWidth', 1440); put('innerHeight', 900);
put('window', globalThis); put('self', globalThis);
put('fetch', () => new Promise(() => {}));   // nothing answers: only the start is under test
put('setInterval', () => 0);
const late = []; process.on('unhandledRejection', (e) => late.push(e)); process.on('uncaughtException', (e) => late.push(e));

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d ? '\n    └─ ' + String(d).slice(0, 900) : '')); } };
let threw = null;
try { await import('../src/public/next/app.js'); } catch (e) { threw = e; }
ok(!threw, 'app.js and everything it imports evaluate', threw && threw.stack);
const D = await import('../src/public/next/views/projects/door-wire.js').catch(() => null);
ok(!!D && typeof D.wireSetupDoors === 'function', 'CONTROL: the circle that broke is part of it');
const early = late.filter((e) => /before initialization/.test(String(e && e.message)));
ok(!early.length, 'nothing was used before it existed', early[0] && early[0].stack);
console.log(`\n${failed ? '✗' : '✓'} test-app-starts: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
