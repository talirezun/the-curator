// views/chat/split.js — THE SPLIT'S GRIP (Amendment 6, ASK-11).
//
// With the map open beside Ask, the Ask column is 500 px by default; a grip on
// its right edge resizes it from 420 to 640 px — by pointer drag, by the arrow
// keys (Shift for a bigger step), Home/End, and a double-click puts it back to
// 500. The width is remembered on THIS computer (localStorage
// `curator-next-ask-split-v1`) and written as `--ask-col-w` on <html> (the
// map's left edge and the column read it) and on `.chp-view` (the container
// the column's layout follows).
//
// The grip is a `role="separator"` (a focusable, valued splitter — WAI-ARIA's
// window splitter), not a button: nothing here acts beyond the width.
//
// The pure half (clampWidth, readWidth, nextWidth) is DOM-free and run by
// scripts/test-ask-split.js; mountSplit is the small DOM part.

export const SPLIT_KEY = 'curator-next-ask-split-v1';
export const SPLIT_MIN = 420;
export const SPLIT_MAX = 640;
export const SPLIT_DEFAULT = 500;
export const SPLIT_STEP = 20;
export const SPLIT_STEP_BIG = 60;

/** A width, kept inside 420–640 and whole; anything unreadable is the default. */
export function clampWidth(w) {
  const n = typeof w === 'number' ? w : Number(w);
  if (!Number.isFinite(n)) return SPLIT_DEFAULT;
  return Math.round(Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, n)));
}

/** The kept width from a storage (a `getItem`), or the default. */
export function readWidth(storage) {
  let raw = null;
  try { raw = storage && typeof storage.getItem === 'function' ? storage.getItem(SPLIT_KEY) : null; } catch { raw = null; }
  if (raw === null || raw === undefined || raw === '') return SPLIT_DEFAULT;
  try {
    const v = JSON.parse(raw);
    return clampWidth(v && typeof v === 'object' ? v.width : v);
  } catch { return SPLIT_DEFAULT; }
}

export function writeWidth(storage, w) {
  try { if (storage && typeof storage.setItem === 'function') storage.setItem(SPLIT_KEY, JSON.stringify({ width: clampWidth(w) })); } catch { /* private mode: this session only */ }
}

/** The width a key press gives, or null for a key the grip does not take. */
export function nextWidth(w, key, shift) {
  const step = shift ? SPLIT_STEP_BIG : SPLIT_STEP;
  if (key === 'ArrowLeft' || key === 'ArrowDown') return clampWidth(w - step);
  if (key === 'ArrowRight' || key === 'ArrowUp') return clampWidth(w + step);
  if (key === 'Home') return SPLIT_MIN;
  if (key === 'End') return SPLIT_MAX;
  if (key === 'Enter') return SPLIT_DEFAULT;
  return null;
}

/**
 * Put the width on the page: `--ask-col-w` on <html> and on the view.
 * Returns the width written.
 */
export function applyWidth(w, doc) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  const v = clampWidth(w);
  if (!d) return v;
  d.documentElement.style.setProperty('--ask-col-w', v + 'px');
  const view = d.querySelector('.chp-view');
  if (view) view.style.setProperty('--ask-col-w', v + 'px');
  const g = d.getElementById('chat-split-grip');
  if (g) { g.setAttribute('aria-valuenow', String(v)); g.setAttribute('aria-valuetext', v + ' pixels'); }
  return v;
}

/**
 * Mount the grip (once per Ask mount). deps = { storage?, onResize?(w) }.
 * Returns { destroy, get width }.
 */
export function mountSplit(deps) {
  const d = deps || {};
  const storage = d.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  let width = readWidth(storage);
  applyWidth(width);
  const grip = document.createElement('div');
  grip.className = 'chp-grip';
  grip.id = 'chat-split-grip';
  grip.setAttribute('role', 'separator');
  grip.setAttribute('aria-orientation', 'vertical');
  grip.setAttribute('aria-label', 'Resize Ask beside the map');
  grip.setAttribute('aria-controls', 'chat-map');
  grip.setAttribute('aria-valuemin', String(SPLIT_MIN));
  grip.setAttribute('aria-valuemax', String(SPLIT_MAX));
  grip.setAttribute('aria-valuenow', String(width));
  grip.setAttribute('aria-valuetext', width + ' pixels');
  grip.setAttribute('title', 'Drag to resize · double-click resets');
  grip.tabIndex = 0;
  document.body.appendChild(grip);

  const set = (w, keep) => {
    width = applyWidth(w);
    if (keep) writeWidth(storage, width);
    if (typeof d.onResize === 'function') d.onResize(width);
  };
  let drag = null;
  const railW = () => {
    const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-rail-w'));
    return Number.isFinite(v) ? v : 72;
  };
  function onDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    drag = { id: e.pointerId };
    grip.setAttribute('data-dragging', '');
    try { grip.setPointerCapture(e.pointerId); } catch { /* fine */ }
  }
  function onMove(e) {
    if (!drag) return;
    set(e.clientX - railW(), false);
  }
  function onUp(e) {
    if (!drag) return;
    drag = null;
    grip.removeAttribute('data-dragging');
    try { grip.releasePointerCapture(e.pointerId); } catch { /* fine */ }
    writeWidth(storage, width);
  }
  function onKey(e) {
    const w = nextWidth(width, e.key, e.shiftKey);
    if (w === null) return;
    e.preventDefault();
    set(w, true);
  }
  function onDbl(e) { e.preventDefault(); set(SPLIT_DEFAULT, true); }
  grip.addEventListener('pointerdown', onDown);
  grip.addEventListener('pointermove', onMove);
  grip.addEventListener('pointerup', onUp);
  grip.addEventListener('pointercancel', onUp);
  grip.addEventListener('keydown', onKey);
  grip.addEventListener('dblclick', onDbl);
  return {
    destroy() { grip.remove(); },
    get width() { return width; },
    /** Re-apply the kept width (a repaint drew a new `.chp-view`). */
    reapply() { applyWidth(width); },
  };
}
