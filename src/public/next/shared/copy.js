// shared/copy.js — THE ONE COPY HELPER (v4.17.1, owner finding D10).
//
// Every copy control in the app answers ON ITSELF: pressed, its label reads
// "Copied ✓" for about two seconds, then returns. Both labels share one grid
// cell (`.kit-copy`), so the button keeps the width of the longer one and
// nothing beside it moves; focus stays on the button (the node is never
// replaced); a polite live region says it once for a screen reader. A copy
// that did not reach the clipboard SAYS SO on the same button ("Couldn’t
// copy") and in the live region — never silent, never a toast.
//
//   writeClipboard(text) → Promise<boolean>   never rejects
//   copyPress(btn, text) → Promise<boolean>   write + answer on `btn`
//   markCopied(btn, ok)                       the answer alone (a caller that wrote itself)
//   copyLabelHtml(label, o)                   the two-label face for a button a view draws
//   copiedNow(id)                             'ok' | 'failed' | null — a repaint draws the same face
//
// A view that repaints its markup from a string (Setup) draws its copy
// buttons with copyLabelHtml(label, { state: copiedNow(id) }) so a paint in
// the two seconds keeps "Copied ✓". Any other button is converted in place
// the first time it is pressed (markCopied wraps its label).

const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const COPIED_WORD = 'Copied ✓';
export const COPY_FAILED_WORD = 'Couldn’t copy';
export const COPY_FEEDBACK_MS = 2000;
export const COPY_LIVE_ID = 'kit-copy-live';
/** What the live region says. */
export const COPY_SAID = Object.freeze({ ok: 'Copied to the clipboard.', failed: 'Couldn’t copy. Select the text and copy it yourself.' });

const states = new Map();   // button id → { state: 'ok'|'failed', until }
const timers = new WeakMap();
const recent = new Map();   // a pressed button with no id → { state, until } (a patch keeps the node)

/** Put text on the clipboard. Never rejects: no Clipboard API, an unfocused
 *  document or a refused permission resolve false (then the old
 *  execCommand path is tried once). */
export async function writeClipboard(text) {
  const t = typeof text === 'string' ? text : String(text == null ? '' : text);
  if (!t) return false;
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  try {
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') { await nav.clipboard.writeText(t); return true; }
  } catch { /* try the old way */ }
  try {
    if (typeof document === 'undefined' || !document.body) return false;
    const ta = document.createElement('textarea');
    ta.value = t; ta.setAttribute('readonly', ''); ta.className = 'kit-copy-ta';
    const had = document.activeElement;
    document.body.appendChild(ta); ta.select();
    const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
    ta.remove();
    if (had && typeof had.focus === 'function') { try { had.focus({ preventScroll: true }); } catch { /* */ } }
    return ok === true;
  } catch { return false; }
}

/** The kept state of a copy button by id (a repaint inside the 2 s draws the same face). */
export function copiedNow(id) {
  if (typeof id !== 'string' || !id) return null;
  const s = states.get(id);
  if (!s) return null;
  if (s.until <= Date.now()) { states.delete(id); return null; }
  return s.state;
}

/**
 * A copy button's face: the label and "Copied ✓" in one grid cell.
 *   o.state  'ok' | 'failed' | null   which label shows
 *   o.icon   the leading icon's markup (optional)
 */
export function copyLabelHtml(label, o) {
  const opts = o || {};
  const st = opts.state === 'ok' || opts.state === 'failed' ? opts.state : null;
  const own = typeof opts.done === 'string' && opts.done ? opts.done : '';
  const done = st === 'failed' ? COPY_FAILED_WORD : own || COPIED_WORD;
  return '<span class="kit-copy" data-copy-face="' + (st || 'idle') + '"' + (own ? ' data-copied="' + escapeHtml(own) + '"' : '') + '>' +
    '<span class="kit-copy-a' + (st ? ' is-off' : '') + '"' + (st ? ' aria-hidden="true"' : '') + '>' + (opts.icon || '') + '<span>' + escapeHtml(label) + '</span></span>' +
    '<span class="kit-copy-b' + (st ? '' : ' is-off') + '"' + (st ? '' : ' aria-hidden="true"') + '>' + escapeHtml(done) + '</span></span>';
}

function liveRegion() {
  if (typeof document === 'undefined' || !document.body) return null;
  let el = document.getElementById(COPY_LIVE_ID);
  if (!el) {
    el = document.createElement('p');
    el.id = COPY_LIVE_ID; el.className = 'visually-hidden';
    el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  return el;
}

/** Say one line to a screen reader (the app's one hidden status line). */
export function say(words) {
  const el = liveRegion();
  if (!el) return;
  // A new text node each time, so the same words are said again on a second press.
  el.textContent = '';
  setTimeout(() => { el.textContent = words; }, 30);
}
const announce = (ok) => say(ok ? COPY_SAID.ok : COPY_SAID.failed);

/** Wrap a plain button's label in the two-label face, once. */
function ensureFace(btn) {
  let face = btn.querySelector('.kit-copy');
  if (face) return face;
  // The button's own text (its last <span>, else every text node) becomes the first label.
  const spans = Array.from(btn.children).filter((c) => c.tagName === 'SPAN');
  const lab = spans.length ? spans[spans.length - 1] : null;
  const text = (lab ? lab.textContent : btn.textContent).trim() || 'Copy';
  const lead = Array.from(btn.querySelectorAll(':scope > svg')).map((s) => s.outerHTML).join('');
  if (lab) lab.remove();
  btn.querySelectorAll(':scope > svg').forEach((s) => s.remove());
  if (!lab) btn.textContent = '';
  btn.insertAdjacentHTML('beforeend', copyLabelHtml(text, { icon: lead }));
  face = btn.querySelector('.kit-copy');
  return face;
}

function paintFace(btn, st) {
  const face = ensureFace(btn);
  if (!face) return;
  const a = face.querySelector('.kit-copy-a');
  const b = face.querySelector('.kit-copy-b');
  face.setAttribute('data-copy-face', st || 'idle');
  if (b) b.textContent = st === 'failed' ? COPY_FAILED_WORD : face.getAttribute('data-copied') || COPIED_WORD;
  if (a) { a.classList.toggle('is-off', !!st); if (st) a.setAttribute('aria-hidden', 'true'); else a.removeAttribute('aria-hidden'); }
  if (b) { b.classList.toggle('is-off', !st); if (st) b.removeAttribute('aria-hidden'); else b.setAttribute('aria-hidden', 'true'); }
  btn.classList.toggle('kit-copied', st === 'ok');
  btn.classList.toggle('kit-copy-failed', st === 'failed');
}

/** The answer on the pressed button (and in the live region); back after ~2 s. */
export function markCopied(btn, ok) {
  if (!btn || typeof btn.querySelector !== 'function') return;
  const st = ok ? 'ok' : 'failed';
  if (btn.id) states.set(btn.id, { state: st, until: Date.now() + COPY_FEEDBACK_MS });
  else recent.set(btn, { state: st, until: Date.now() + COPY_FEEDBACK_MS });
  paintFace(btn, st);
  announce(ok);
  const prev = timers.get(btn);
  if (prev) clearTimeout(prev);
  timers.set(btn, setTimeout(() => {
    // A repaint may have replaced the node: reset the one on screen with the same id.
    const live = btn.isConnected ? btn : (btn.id && typeof document !== 'undefined' ? document.getElementById(btn.id) : null);
    if (btn.id) states.delete(btn.id);
    recent.delete(btn);
    if (live) paintFace(live, null);
  }, COPY_FEEDBACK_MS));
}

/** Write `text` and answer on `btn`. → Promise<boolean>. */
export async function copyPress(btn, text) {
  const ok = await writeClipboard(text);
  markCopied(btn, ok);
  return ok;
}

/** TEST-ONLY: forget every kept face. */
export function __resetCopy() { states.clear(); }

/** After a view repainted from a string: draw the kept "Copied ✓" face again
 *  on every button inside `root` whose id is still in its 2 s (no announcement). */
export function repaintCopied(root) {
  if (!root || typeof root.querySelector !== 'function') return;
  for (const [id] of states) {
    const st = copiedNow(id);
    if (!st) continue;
    const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
    if (el && root.contains(el)) paintFace(el, st);
  }
  for (const [el, v] of recent) {
    if (v.until <= Date.now() || !el.isConnected) { recent.delete(el); continue; }
    if (root.contains(el)) paintFace(el, v.state);
  }
}
