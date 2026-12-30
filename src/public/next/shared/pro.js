// shared/pro.js — the app-wide Pro switch (v4.2, build contract 2026-11-26).
//
// ── WHAT PRO IS ─────────────────────────────────────────────────────────────
// One switch, two first pages (v4.23.0, owner 2026-12-22). Off (the default,
// for everyone): Home shows your knowledge and the next thing to do. On: Home
// shows the work of all your agents over time (views/home/work/). EVERY OTHER
// SCREEN HAS ONE VERSION, complete for everyone, so only Home and the switch
// itself read this state (scripts/test-pro-guard.js §5 holds that line), and a
// warning, a cost, an outcome, a refusal, a confirm or a need stands on both
// Homes alike: Home draws its needs once and hands them to the Pro page.
//
// ── HOW HOME USES IT ────────────────────────────────────────────────────────
// `isPro()` when it paints, `onProChange` to paint again. Nobody stores a Pro
// state of their own.
//
// ── ONE STATE, TWO CONTROL SHAPES (the Setup release, owner §D C2-final) ────
// The rail draws Pro as a framed TILE (app.js proTileHtml: the whole tile is
// the <button role="switch" data-pro-switch>); Settings › General draws the
// plain switch (proSwitchHtml). Both carry [data-pro-switch], so paint()
// keeps every copy's aria-checked in step and the one delegated listener
// turns either into setPro(!on). Neither stores a state of its own.
//
// ── WHERE THE STATE LIVES ───────────────────────────────────────────────────
// On the server: `.curator-config.json` → `uiDetail` ('simple' | 'pro'),
// through GET/POST /api/config/ui-detail, so the Electron window and a browser
// tab on the same computer agree. This computer only (never synced).
//
// A localStorage MIRROR (`curator-next-pro`) exists only for the FIRST PAINT:
// initPro() paints from it synchronously, then reconciles with the server.
// Its fail-safe direction is OFF — an unreadable store shows the simple view,
// which hides no warning, so the worst failure is cosmetic.
//
// DOM-free AT IMPORT: every browser global is read inside a function, so
// suites import this module in plain Node and drive it with fakes.

import { showToast, dismissToast } from './toast.js';
import { PRO_VIEW_TIP, PRO_ON_ELSEWHERE } from './words.js';

// v4.15.1 (cold gate on Setup): "PRO" read as a paid plan. The tooltip AND
// the accessible description say it is a free view, from ONE source.
export const PRO_TOOLTIP = PRO_VIEW_TIP;
export const PRO_MIRROR_KEY = 'curator-next-pro';
const ROUTE = '/api/config/ui-detail';
const TOAST_ON_KEY = 'pro-mode-on';
const TOAST_FAIL_KEY = 'pro-mode-failed';

let _on = false;          // what the screen shows now
let _confirmed = false;   // what the server last said (the revert target)
let _seq = 0;             // bumps on every setPro, so a late answer never wins
let _initPromise = null;
let _savePromise = Promise.resolve(false);
let _delegated = false;
const _subs = new Set();

// ── Test seams (unset in the app) ───────────────────────────────────────────
let _env = null;
/** Tests only: inject {document, window, localStorage, fetch, toast, dismissToast, raf}. */
export function __setProEnv(env) { _env = env || null; }
/** Tests only: forget all state, as a fresh page load would. */
export function __resetPro() {
  _on = false; _confirmed = false; _seq = 0; _initPromise = null; _savePromise = Promise.resolve(false); _delegated = false; _subs.clear(); _shimmerTimer = null;
}

function g(name) {
  if (_env && Object.prototype.hasOwnProperty.call(_env, name)) return _env[name];
  return typeof globalThis !== 'undefined' ? globalThis[name] : undefined;
}
function doc() { const d = g('document'); return d && typeof d === 'object' ? d : null; }

function toastApi() {
  if (_env && (_env.toast || _env.dismissToast)) return { showToast: _env.toast || (() => null), dismissToast: _env.dismissToast || (() => false) };
  return { showToast, dismissToast };
}

function readMirror() {
  try {
    const ls = g('localStorage');
    return !!ls && ls.getItem(PRO_MIRROR_KEY) === 'on';
  } catch { return false; }
}
function writeMirror(on) {
  try { const ls = g('localStorage'); if (ls) ls.setItem(PRO_MIRROR_KEY, on ? 'on' : 'off'); } catch { /* cosmetic only */ }
}

/** Paint <html data-pro> and every Pro switch on the page from `_on`. */
function paint() {
  const d = doc();
  if (!d) return;
  try { if (d.documentElement) d.documentElement.setAttribute('data-pro', _on ? 'on' : 'off'); } catch { /* no root */ }
  try {
    const sw = typeof d.querySelectorAll === 'function' ? d.querySelectorAll('[data-pro-switch]') : [];
    for (const el of sw) el.setAttribute('aria-checked', _on ? 'true' : 'false');
  } catch { /* nothing to paint */ }
}

/** Set what the screen shows; notify only on a real change. */
function apply(on, { byPress = false } = {}) {
  const changed = on !== _on;
  _on = on;
  writeMirror(on);
  paint();
  if (!changed) return;
  if (on && byPress) shimmer();
  for (const cb of Array.from(_subs)) {
    try { cb(_on); } catch (err) { try { console.error('[pro] listener failed', err); } catch { /* */ } }
  }
}

// ── The switch-on moment (owner, 2026-11-26) ───────────────────────────────
// Turning Pro ON by a press sends ONE light shimmer down the rail: pro.css
// animates `.rail::before` while <html data-pro-shimmer> is set, and this
// clears the attribute after the run, so it plays once per press. Never on
// boot, never when the server's answer or a revert turns it on, never when
// turning it off — and not at all under prefers-reduced-motion (pro.css also
// switches the animation off there, so either guard alone holds).
export const SHIMMER_MS = 900;
let _shimmerTimer = null;
function reducedMotion() {
  try {
    const w = g('window');
    const mm = (w && w.matchMedia) || g('matchMedia');
    return typeof mm === 'function' && !!mm('(prefers-reduced-motion: reduce)').matches;
  } catch { return false; }
}
function shimmer() {
  const d = doc();
  if (!d || !d.documentElement || reducedMotion()) return;
  const root = d.documentElement;
  const st = g('setTimeout'), ct = g('clearTimeout');
  try {
    if (_shimmerTimer !== null && typeof ct === 'function') ct(_shimmerTimer);
    root.setAttribute('data-pro-shimmer', '');
    if (typeof st === 'function') {
      _shimmerTimer = st(() => { _shimmerTimer = null; try { root.removeAttribute('data-pro-shimmer'); } catch { /* */ } }, SHIMMER_MS + 100);
    }
  } catch { /* decoration only */ }
}

// ── The API (contract) ──────────────────────────────────────────────────────

/**
 * Once, in app.js boot, BEFORE first paint. Its synchronous prologue (an async
 * function runs synchronously up to its first await) paints <html data-pro>
 * from the mirror, so the first frame is already right; then it asks the
 * server and reconciles. Calling it again returns the same promise.
 */
export async function initPro() {
  if (_initPromise) return _initPromise;
  _initPromise = (async () => {
    const mirror = readMirror();
    _on = mirror;
    _confirmed = mirror;
    paint();
    installDelegation();
    const seqAtStart = _seq;
    try {
      const f = g('fetch');
      if (typeof f !== 'function') return _on;
      const res = await f(ROUTE, { headers: { Accept: 'application/json' } });
      const j = await res.json();
      if (j && (j.uiDetail === 'pro' || j.uiDetail === 'simple')) {
        _confirmed = j.uiDetail === 'pro';
        // A press that happened while the read was in flight wins: the read
        // answered a question asked before it.
        if (_seq === seqAtStart) apply(_confirmed);
      }
    } catch { /* keep the mirror's answer; OFF if there was none */ }
    return _on;
  })();
  return _initPromise;
}

/** Synchronous: is Pro on right now. */
export function isPro() { return _on; }

/** Promise of the newest setPro save (resolved before the first). */
export function proSaved() { return _savePromise; }

/**
 * Turn Pro on or off. The screen changes at once (and listeners hear it
 * before the request is made), then the server's answer is applied. On
 * failure the switch reverts to what the server last confirmed and a toast
 * says so. Resolves to the state in force afterwards.
 */
export function setPro(on) {
  const want = !!on;
  const seq = ++_seq;
  apply(want, { byPress: true });
  const p = (async () => {
    let failure = null;
    try {
      const f = g('fetch');
      if (typeof f !== 'function') throw new Error('No network here.');
      const res = await f(ROUTE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ uiDetail: want ? 'pro' : 'simple' }),
      });
      let j = null;
      try { j = await res.json(); } catch { j = null; }
      if (res.ok && j && (j.uiDetail === 'pro' || j.uiDetail === 'simple')) {
        _confirmed = j.uiDetail === 'pro';
        if (seq === _seq) apply(_confirmed);
        return _on;
      }
      failure = (j && typeof j.error === 'string' && j.error) || 'The Curator could not save it.';
    } catch (err) {
      failure = (err && err.message) || 'The Curator could not save it.';
    }
    if (seq === _seq) {
      apply(_confirmed);
      const t = toastApi();
      try {
        t.showToast({ key: TOAST_FAIL_KEY, tone: 'attention',
          title: _confirmed ? 'Pro is still on' : 'Pro is still off', lines: [String(failure).slice(0, 240)] });
      } catch { /* the switch itself already shows the truth */ }
    }
    return _on;
  })();
  _savePromise = p;
  return p;
}

/** Subscribe to changes; cb(isPro). Returns the unsubscribe function. */
export function onProChange(cb) {
  if (typeof cb !== 'function') return () => {};
  _subs.add(cb);
  return () => { _subs.delete(cb); };
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * The switch itself (shared/switch.css), for the rail and Settings › General.
 * Not in the contract's list; additive (amendment 1). `role="switch"`,
 * `aria-checked` from the current state, accessible name "Pro", the tooltip
 * as its description. pro.js keeps every copy's aria-checked in step.
 */
export function proSwitchHtml(o = {}) {
  const id = typeof o.id === 'string' && /^[A-Za-z][\w-]*$/.test(o.id) ? o.id : '';
  const extra = typeof o.className === 'string' && /^[\w -]*$/.test(o.className) ? ' ' + o.className.trim() : '';
  return '<button type="button" role="switch" class="cur-switch' + extra + '"' +
      (id ? ' id="' + id + '"' : '') +
      ' data-pro-switch aria-checked="' + (_on ? 'true' : 'false') + '"' +
      ' aria-label="Pro" aria-description="' + escapeHtml(PRO_TOOLTIP) + '" title="' + escapeHtml(PRO_TOOLTIP) + '">' +
      '<span class="cur-switch-knob"></span>' +
    '</button>';
}

// ── One delegated listener for every switch ─────────────────────────────────

function installDelegation() {
  if (_delegated) return;
  const d = doc();
  if (!d || typeof d.addEventListener !== 'function') return;
  _delegated = true;
  d.addEventListener('click', onDocClick);
}

function closestOf(target, sel) {
  return target && typeof target.closest === 'function' ? target.closest(sel) : null;
}

/** Only Home changes. Pressed on another page, the switch would seem to do nothing, so it says what it did. */
function sayWhatChanged(on) {
  const t = toastApi();
  try {
    if (!on) { t.dismissToast(TOAST_ON_KEY); return; }
    const d = doc();
    if (d && typeof d.querySelector === 'function' && d.querySelector('.rail-btn[data-view="home"]:not(.active)')) t.showToast({ key: TOAST_ON_KEY, tone: 'neutral', title: 'Pro is on', lines: [PRO_ON_ELSEWHERE] });
  } catch { /* the switch itself shows the state */ }
}

function onDocClick(e) {
  const t = e && e.target;
  const el = closestOf(t, '[data-pro-switch], [data-pro-toggle]');
  if (!el) return;
  // A switch, or the rail item that holds one (its caption is part of it).
  if (typeof el.hasAttribute === 'function' && el.hasAttribute('disabled')) return;
  const on = !_on;
  setPro(on);
  sayWhatChanged(on);
}
