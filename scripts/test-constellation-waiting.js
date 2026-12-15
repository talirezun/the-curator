#!/usr/bin/env node
/**
 * test-constellation-waiting.js — THE MAP IS NOT THERE YET (v4.19.0, owner
 * finding F23: on Windows "the map did not show for some time after opening",
 * and the owner thought it was broken).
 *   §1 the five states and their words, pure (shared/constellation/wait.js,
 *      model.js): every state of every place has words, none is a guarded word;
 *   §2 Ask, the REAL controller (views/chat/map.js) over a small document with a
 *      recording stage: while the map's code loads, when it does not load, and
 *      the band in split view and in full screen for a layout that is queued
 *      (and for what), arranging, stale, failed; Try again; off; one voice at a
 *      time (the stage's card or the band); it appears by itself;
 *   §3 the jobs' two rules, pure (the jobs themselves: test-constellation-worker.js §8,
 *      the routes: test-constellation-routes.js §3b).
 * The stage's own card in a browser: e2e-constellation-small.mjs §waiting.
 */
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeDocument } from './test-helpers/map-dom.js';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

// shared/markdown.js imports `icon` from ../app.js (the browser shell): a
// stand-in, so the REAL answer renderer and the controller load in Node.
const HOOK = `export async function resolve(s, c, n) {
  if (s === '../app.js' && c.parentURL && /\\/shared\\/[a-z-]+\\.js$/.test(c.parentURL)) {
    return { url: 'data:text/javascript,' + encodeURIComponent('export const icon = () => ""; export const escapeHtml = (s) => String(s == null ? "" : s).split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;").split(String.fromCharCode(34)).join("&quot;");'), shortCircuit: true };
  }
  return n(s, c);
}`;
register('data:text/javascript,' + encodeURIComponent(HOOK));

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const url = (p) => pathToFileURL(join(ROOT, p)).href;
let pass = 0; let fail = 0;
function ok(c, name, detail) { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 700) : '')); } }
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };
const tick = async (ms) => { await new Promise((r) => setTimeout(r, ms)); await flush(); };
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0); globalThis.cancelAnimationFrame = () => {};
globalThis.window = { innerWidth: 1440, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };

const W = await import(url('src/public/next/shared/constellation/model.js'));
const { waitOf, partWait, waitDelay, waitCardHtml } = await import(url('src/public/next/shared/constellation/wait.js'));
const { createMapController } = await import(url('src/public/next/views/chat/map.js'));
const P = await import(url('src/public/next/views/chat/page.js'));

section('§1 the states and their words');
{
  const dom = (o) => ({ count: 16, drawn: false, state: 'queued', waitingFor: null, ...o });
  const is = (o, want) => { const r = waitOf(o); return (r ? r.state : null) === want; };
  ok(is({ load: 'loading', scene: 'none', domains: [] }, 'opening'), 'loading → opening');
  ok(is({ load: 'ready', scene: 'none', domains: [dom()] }, 'queued') && is({ load: 'ready', scene: 'none', domains: [dom(), dom({ state: 'arranging' })] }, 'arranging'), 'queued, arranging');
  ok(is({ load: 'failed', scene: 'none', domains: [] }, 'failed') && is({ load: 'ready', scene: 'none', domains: [dom({ state: 'failed' })] }, 'failed') && is({ load: 'ready', scene: 'failed', domains: [dom({ drawn: true })] }, 'failed'), 'failed: the map did not load, the layout failed, the drawing did not build');
  ok(is({ load: 'ready', scene: 'none', domains: [] }, 'empty') && is({ load: 'ready', scene: 'none', domains: [dom({ count: 0, drawn: true })] }, 'empty'), 'no domain, or none with a page → empty, not a blank stage');
  ok(is({ load: 'ready', scene: 'drawn', domains: [dom({ drawn: true }), dom()] }, null) && partWait([dom({ drawn: true }), dom()]).missing === 1, 'part of it drawn: no card, one line');
  ok(partWait([dom({ drawn: true }), dom({ count: 0 })]) === null && partWait([dom()]) === null, 'an empty domain is not missing; nothing drawn is the card\'s');
  ok(is({ load: 'failed', scene: 'drawn', domains: [dom({ drawn: true })] }, null), 'a drawn map is not covered when one ask goes unanswered');
  for (const state of ['opening', 'arranging', 'queued', 'failed', 'empty']) {
    const h = waitCardHtml({ state }); const t = words(h);
    ok(/aria-live="polite"/.test(h) && /data-never-pro/.test(h) && t.length > 30 && !W.screenWordFaults(t).length && /Try again/.test(t) === (state === 'failed'), state + ': "' + t + '"', h);
  }
  ok(['opening', 'arranging', 'queued'].every((state) => /appears here by itself/.test(words(waitCardHtml({ state })))), 'the three that move say it appears by itself');
  const fors = ['ingest', 'backup', 'update', 'wiki-write', 'ai-comparison', 'health-scan'].map((waitingFor) => W.waitWords({ state: 'queued', waitingFor }).line);
  ok(new Set(fors).size === 6 && fors.every((t) => /as soon as/.test(t)) && !/as soon as/.test(W.waitWords({ state: 'queued', waitingFor: 'unknown' }).line), 'what it waits for is named; an unknown reason is not invented');
  ok(waitCardHtml(null) === '' && waitDelay(0) === 1000 && waitDelay(50) === 15000 && waitDelay(0, true) === 30000 && Array.from({ length: 60 }, (_, i) => waitDelay(i)).every((v, i, a) => !i || v >= a[i - 1]), 'asked again quickly, then calmly');
}

section('§2 Ask: the opening, the band, full screen');
const D = 'garden-notes';
const LAY = { domain: D, ready: true, state: 'ready', key: 'k', version: 1, count: 1, nodes: [{ id: 0, path: 'concepts/soil.md', title: 'Soil', kind: 'concept', degree: 0, linksIn: 0, hub: false, x: 0, y: 0, z: 0 }], edges: [], bridges: [] };
async function ask({ answer, importStage, mode = 'auto' }) {
  store.clear(); const asks = [];
  const doc = makeDocument('<div id="view-root"><div id="chat-head"><div class="kit-op-acts"></div></div><div id="chat-thread"></div></div>');
  globalThis.document = doc;
  globalThis.fetch = async (u) => {
    if (u === '/api/config/constellation') return { ok: true, status: 200, json: async () => ({ mode, mapOpen: false, tier: null }) };
    if (/\/layout/.test(u)) { asks.push(u); const a = answer(u, asks.length); if (!a) throw new Error('no answer'); return { ok: a[0] < 300, status: a[0], json: async () => a[1] }; }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const stage = { calls: [], opts: null, tier: 'full' };
  for (const k of ['showBrain', 'beginAnswer', 'read', 'cite', 'settle', 'connect', 'setEarlier', 'setSelection', 'clearSelection', 'setLayers', 'refresh', 'retry', 'setFullScreen', 'resize', 'destroy', 'refit', 'markNew']) stage[k] = (...a) => { stage.calls.push(k); return a.length ? undefined : undefined; };
  stage.getSelection = () => ({ refs: [], count: 0 }); stage.pageList = () => [];
  const state = { activeDomain: D, sending: false, thread: [], domains: [{ slug: D, displayName: 'Garden Notes', identitySlot: 2 }] };
  const ctl = createMapController({ state, repaintThread: () => {}, layoutRetryMs: 20, layoutRetryFirstMs: 20,
    importStage: importStage || (async () => ({ mountStage: async (host, opts) => { stage.opts = opts; return stage; } })) });
  await ctl.load(); if (mode !== 'off') ctl.open(); await flush(); await flush();
  return { doc, ctl, stage, asks, state, band: () => words(doc.querySelector('.chp-map-headhost').innerHTML), middle: () => words(doc.querySelector('.chp-map-stage').innerHTML),
    press: (sel) => { const b = doc.querySelector(sel); if (!b) return false; b.click(); return true; } };
}
{
  let go; const held = new Promise((r) => { go = r; });
  const w = await ask({ answer: () => [202, { ready: false, state: 'queued' }], importStage: () => held });
  ok(/Preparing your map… The map appears here by itself/.test(w.middle()), '★ while the map\'s code loads, the stage says the map is being prepared', w.middle());
  ok(!/Arranging|prepared/.test(w.band()), '… and the band does not say it a second time', w.band());
  go({ mountStage: async () => w.stage }); await flush(); await flush();
  ok(w.middle() === '', 'it goes when the stage is there', w.middle());
  w.ctl.destroy();
}
{
  let n = 0;
  const w = await ask({ answer: () => [200, LAY], importStage: async () => { if (++n === 1) throw new Error('offline'); return { mountStage: async () => { w0 = true; return { tier: 'full', destroy() {}, showBrain() {} }; } }; } });
  let w0 = false;
  ok(/could not load/.test(w.middle()) && /Try again/.test(w.middle()), '★ the map\'s code did not load: said, with Try again', w.middle());
  ok(w.press('[data-map-reload]'), 'Try again is there to press'); await flush(); await flush();
  ok(w0 && n === 2 && !/could not load/.test(w.middle()), '★ Try again loads it', w.middle());
  w.ctl.destroy();
}
{
  let a = [202, { ready: false, state: 'queued', waitingFor: 'ingest' }];
  const w = await ask({ answer: () => a });
  ok(/arranged as soon as the source being added is finished/.test(w.band()), '★ queued: the band names what it waits for', w.band());
  w.ctl.setFull ? w.ctl.setFull(true) : w.press('#chat-map-full'); await flush();
  ok(/as soon as the source being added/.test(w.band()), '★ full screen says it too', w.band());
  w.stage.opts.onWait({ card: { state: 'queued', waitingFor: 'ingest' }, part: null }); await flush();
  ok(!/as soon as/.test(w.band()), '★ the stage\'s own card says it: the band is silent (one voice)', w.band());
  w.stage.opts.onWait(null); a = [202, { ready: false, state: 'arranging' }]; await tick(45);
  ok(/Arranging your map of this domain/.test(w.band()), 'arranging', w.band());
  a = [200, LAY]; await tick(60);
  ok(!/rrang/.test(w.band()) && w.stage.calls.includes('refresh'), '★ ready: the words go and the map is read again, by itself', w.band());
  w.ctl.destroy();
}
{
  let a = [202, { ready: false, state: 'failed' }];
  const w = await ask({ answer: (u) => (/again=1/.test(u) ? [202, { ready: false, state: 'queued' }] : a) });
  ok(/could not be prepared/.test(w.band()) && /Try again/.test(w.band()), '★ failed: said, with Try again', w.band());
  a = [202, { ready: false, state: 'queued' }];
  ok(w.press('.chp-map-head [data-map-again]'), 'Try again is there to press'); await flush(); await flush();
  ok(w.asks.some((u) => /again=1/.test(u)) && !/could not/.test(w.band()) && w.stage.calls.includes('retry'), '★ Try again asks the server to try again', w.asks.join(' '));
  a = null; await tick(60);
  ok(/could not be prepared/.test(w.band()), 'no answer at all is said as well, and', w.band());
  a = [200, LAY]; await tick(60);
  ok(!/could not/.test(w.band()), '★ … asked again by itself until there is one', w.band());
  w.ctl.destroy();
}
{
  let a = [200, { ...LAY, state: 'stale' }];
  const w = await ask({ answer: () => a });
  ok(/newest pages are being added to the map/.test(w.band()), '★ stale: the newest pages are on their way', w.band());
  const before = w.stage.calls.filter((c) => c === 'refresh').length;
  a = null; await tick(40); ok(/newest pages/.test(w.band()) && !/could not/.test(w.band()), 'one unanswered ask takes nothing away', w.band());
  a = [200, LAY]; await tick(60);
  ok(!/newest pages/.test(w.band()) && w.stage.calls.filter((c) => c === 'refresh').length > before, '★ and then they are on it, by itself', w.band());
  w.stage.opts.onWait({ card: null, part: { state: 'queued', missing: 2, total: 6 } }); await flush();
  ok(/2 of 6 domains are still being added to the map/.test(w.band()), '★ other domains still missing: said', w.band());
  w.ctl.destroy();
}
{
  const w = await ask({ answer: () => [202, { ready: false, state: 'off' }], mode: 'off' });
  ok(/Map is off/.test(words(w.state.mapButtonHtml)) && /Turn on in Settings/.test(words(w.state.mapButtonHtml)), 'off: the place of the button says so, and where to turn it on', w.state.mapButtonHtml);
  w.ctl.destroy();
}
ok(P.mapHeadHtml({}).indexOf('chp-map-tier') === -1, 'CONTROL: nothing missing, no line');

section('§3 the jobs');
{
  const J = await import(url('src/brain/constellation-jobs.js'));
  const g = (n) => ({ nodes: Array.from({ length: n }, (_, i) => ({ path: 'concepts/p' + i + '.md' })), edges: [] });
  ok(J.hardlyMapped(null, g(3)) && J.hardlyMapped(g(0), g(16)) && J.hardlyMapped(g(7), g(16)) && !J.hardlyMapped(g(8), g(16)) && !J.hardlyMapped(g(0), g(0)), 'a map of none, or under half, of the pages is no map; an empty domain\'s empty one is whole');
  ok(await J.arrangeTiny('x', g(J.TINY_PAGES + 1), null) === null, 'a domain over TINY_PAGES is the job\'s');
}
console.log('\n' + '─'.repeat(60)); console.log('Passed: ' + pass + '   Failed: ' + fail);
process.exit(fail ? 1 : 0);
