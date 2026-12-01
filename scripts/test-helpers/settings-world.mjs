// scripts/test-helpers/settings-world.mjs — a Settings page in plain Node,
// mounted the way the shell mounts it, over FIXTURE answers to its reads
// (v4.6.0). Used by scripts/test-settings-behaviour.js. See
// settings-harness.mjs for what is real (nearly everything) and what is not.

import { installSettingsHarness, escapeHtml, fakeDocument, jsonResponse } from './settings-harness.mjs';

installSettingsHarness();

const views = {};
const paints = { main: [], sidebar: [] };
let pendingSection = null;
let mountToken = 0;
let currentToken = 0;
const writeGate = { busy: false };

globalThis.document = globalThis.document || fakeDocument();
globalThis.window = globalThis.window || globalThis;
if (!globalThis.navigator) {
  try { globalThis.navigator = { platform: 'MacIntel', userAgent: 'node', clipboard: null }; } catch { /* read-only in this Node */ }
}
const store = new Map();
globalThis.localStorage = globalThis.localStorage || {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};
if (typeof globalThis.requestIdleCallback !== 'function') globalThis.requestIdleCallback = (fn) => setTimeout(fn, 0);

globalThis.__SETTINGS_APP = {
  registerView: (name, v) => { views[name] = v; },
  setMain: (html, token) => { if (token === currentToken) paints.main.push(html); },
  setSidebar: (html, token) => { if (token === currentToken) paints.sidebar.push(html); },
  eyebrow: (t) => '<p class="eyebrow">' + escapeHtml(t) + '</p>',
  escapeHtml,
  icon: () => '',
  isCurrentMount: (t) => t === currentToken,
  reportAsyncMountFailure: (t, err) => { throw err; },
  reportAsyncActionFailure: (err) => { throw err; },
  isAnyWriteBusy: () => writeGate.busy,
  getDomainWriteLabel: () => null,
  onWriteGateChange: () => () => {},
  preserveMainScroll: (fn) => fn(),
  resetMainScroll: () => {},
  revealInMain: () => {},
  currentFontScale: () => 'default',
  fontScaleOptions: () => [['compact', 'Compact', ''], ['default', 'Default', ''], ['large', 'Large', ''], ['largest', 'Largest', '']],
  setFontScale: () => {},
  consumeSettingsSection: () => { const s = pendingSection; pendingSection = null; return s; },
  requestSettingsSection: (s) => { pendingSection = s; },
  refreshSyncBadge: () => {},
  navigate: (v) => { world.navigated.push(v); },
  afterViewMount: (fn) => fn(),
};
globalThis.__SETTINGS_MEMORY = { requestProject: (...a) => { world.projectRequests.push(a); } };
globalThis.__SETTINGS_ONBOARDING = { openOnboardingPanel: () => { world.guideOpened++; } };

/** The fixture world: answers by path; a suite swaps entries per case. */
export const world = {
  answers: Object.create(null),
  requests: [],
  navigated: [],
  projectRequests: [],
  guideOpened: 0,
  writeGate,
  paints,
};

globalThis.fetch = async (url, opts) => {
  const path = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  world.requests.push({ path, method: (opts && opts.method) || 'GET', body: opts && opts.body });
  const a = world.answers[path];
  if (typeof a === 'function') return a(opts);
  if (a === undefined) return jsonResponse({ error: 'no fixture for ' + path }, 404);
  return jsonResponse(a);
};

const pro = await import('../../src/public/next/shared/pro.js');
pro.__setProEnv({ fetch: async (u, o) => jsonResponse({ uiDetail: JSON.parse(o.body).uiDetail }), toast: () => null, dismissToast: () => false,
  document: null, localStorage: globalThis.localStorage });

export const settingsModule = await import('../../src/public/next/views/settings.js');

/** Turn Pro on or off as the switch does. */
export async function setPro(on) { await pro.setPro(!!on); }

const tick = () => new Promise((r) => setTimeout(r, 0));
export async function settle(n = 25) { for (let i = 0; i < n; i++) await tick(); }

/**
 * Mount Settings: optional door (`section`), then onEnter; wait for the reads.
 * Returns the last main-column HTML.
 */
export async function mount(o = {}) {
  if (world.teardown) { try { world.teardown(); } catch { /* ignore */ } }
  pendingSection = o.section || null;
  currentToken = ++mountToken;
  paints.main.length = 0;
  world.teardown = views.settings.onEnter(currentToken);
  await settle(o.ticks || 40);
  return lastMain();
}

export function lastMain() { return paints.main[paints.main.length - 1] || ''; }
export function token() { return currentToken; }
export function view() { return views.settings; }
