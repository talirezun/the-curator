#!/usr/bin/env node
/**
 * test-setup-key-door.js — OFFLINE. v4.24.1 (owner, 2026-12-24): Setup › Start's row "API key" leads to the keys in
 * Settings, and back. The REAL panel (views/setup/wire.js) over a small document; no server, no real data.
 *   §1 the press: the keys are asked for, Settings opens, Setup makes room (wide: narrow beside it; no room: it closes)
 *   §2 the way back: Setup at Start, as wide as it was
 *   §3 another step's own press (another computer) stays in its step
 * What Settings does with it: test-settings-doors.js §8, test-settings-behaviour.js §C.
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { miniDocument } from './test-helpers/mini-dom.js';
import { WORLDS } from './fixtures/setup-layers/worlds.mjs';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + JSON.stringify(d).slice(0, 600) : '')); } };
const section = (t) => console.log('\n' + t);
const tick = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

const APP = `export const navigate = (v) => { globalThis.__nav.push(v); }; export const afterViewMount = () => {}; export const requestDomain = () => {}; export const requestDomainFold = () => {};
export const ADD_SOURCES_FOLD = 'x'; export const requestSettingsSection = (s) => { globalThis.__asked.push(s); }; export const currentMountToken = () => 1; export const closeReader = () => {}; export const openReader = () => 1; export const isCurrentReader = () => true;
export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
const MEM = `export const VIEWED_PROJECT = 'curator:viewed-project'; export const viewedProject = () => globalThis.__viewed; export const requestProject = () => {};`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ const own = c.parentURL && c.parentURL.includes("/src/public/next/");'
  + 'if (own && /(^|\\/)app\\.js$/.test(s)) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(APP) + '), shortCircuit: true };'
  + 'if (own && /(^|\\/)memory\\.js$/.test(s)) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(MEM) + '), shortCircuit: true }; return n(s,c); }'));

const doc = miniDocument('<aside id="sidebar"></aside><main id="view-root"></main><button id="rail-setup" data-setup-toggle></button><div id="setup-dock" hidden></div>');
globalThis.__nav = []; globalThis.__viewed = null; globalThis.__asked = [];
globalThis.document = doc;
globalThis.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '0' });
let width = 1440;
globalThis.window = globalThis.window || globalThis;
globalThis.window.matchMedia = (q) => { const m = /\(min-width: (\d+)px\)/.exec(q); return { matches: m ? width >= Number(m[1]) : false, addEventListener() {}, addListener() {} }; };
let dockIs = 'normal'; const posts = [];
const kept = new Map();
globalThis.window.localStorage = { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } };
const answer = (b) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => JSON.parse(JSON.stringify(b)) });
globalThis.fetch = async (url, o = {}) => {
  const u = String(url);
  if (o.method && o.method !== 'GET') { posts.push([u, o.body || '']); return answer({ ok: true }); }
  if (u.startsWith('/api/setup/connect/overview')) return answer(WORLDS.team.overview());
  if (u.startsWith('/api/config/setup-dock')) return answer({ setupDock: dockIs });
  if (u.startsWith('/api/setup/instructions-all/plan')) return answer(WORLDS.team.plan());
  return answer({ ok: false });
};
const SU = await import('../src/public/next/views/setup/wire.js');
const dock = () => doc.getElementById('setup-dock');
const isWide = () => doc.body.classList.contains('setup-wide');
const atStart = () => !dock().hidden && !!doc.getElementById('su-start-key-open') && !!doc.getElementById('su-folder-change');
async function start(w, form) {
  width = w; dockIs = form; kept.set(SU.DOCK_PREF_MIRROR_KEY, form);
  SU.closeSetup(); SU.__resetSetup(); await tick();
  await SU.openSetupAt({ section: 'get-started', from: 'rail-setup' }); await tick();
  globalThis.__asked.length = 0; globalThis.__nav.length = 0; posts.length = 0;
}
const press = async (id) => { const b = doc.getElementById(id); b.press(); await tick(); };

section('§1 the press, and §2 the way back');
for (const [w, form] of [[1440, 'normal'], [1440, 'wide'], [1000, 'normal'], [1000, 'wide'], [375, 'normal']]) {
  const at = w + ' px, ' + (form === 'wide' ? 'wide' : 'docked');
  await start(w, form);
  ok(atStart() && isWide() === (form === 'wide'), 'control: ' + at + ': Setup stands at Start', [atStart(), isWide()]);
  await press('su-start-key-open');
  // What app.js navigate() does for every page that opens.
  SU.setupStepAside('settings'); await tick();
  ok(globalThis.__asked.join() === 'keys-from-setup' && globalThis.__nav.join() === 'settings', at + ': the keys are asked for, and Settings opens', [globalThis.__asked, globalThis.__nav]);
  if (w >= 1132) ok(atStart() && !isWide(), '★ ' + at + ': Setup stands narrow beside Settings, still at Start', [dock().hidden, isWide()]);
  else ok(dock().hidden === true, '★ ' + at + ': there is no room beside the keys, so Setup makes room', dock().hidden);
  ok(!posts.some(([u, b]) => /dismissed/.test(b)), at + ': and it is not written down as dismissed', posts);
  await SU.openSetupAt({ section: 'get-started', back: true }); await tick();
  ok(atStart() && isWide() === (form === 'wide'), '★ ' + at + ': back: Setup at Start, as it stood', [atStart(), isWide()]);
}
ok(readFileSync(new URL('../src/public/next/shell.css', import.meta.url), 'utf8').includes('@media (min-width: 1132px) and (max-width: 1403px)'), 'the width is shell.css’s own number (the panel beside a page without a list)');

section('§3 another step’s press');
{
  const W = readFileSync(new URL('../src/public/next/views/setup/wire.js', import.meta.url), 'utf8');
  ok(/pageDoorOf\(kind, args\), null\)/.test(W) && /if \(t && !roomBeside\(\)\) closeSetup/.test(W) && /t && door\.section === 'keys'/.test(W), 'WEAK (source scan): a step that is open hands in no target, so it stays open and gets no way back');
}

console.log(`\n${failed ? '✗' : '✓'} test-setup-key-door: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
