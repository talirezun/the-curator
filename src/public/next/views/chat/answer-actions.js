// views/chat/answer-actions.js — the answer body's PRESSES (CONTRACT
// Amendment 6, package H): the copy mechanics (moved out of views/chat.js)
// and ONE delegated wiring for every hook the answer body draws.
//
// ── THE INTERFACE (frozen in H's first commit; G calls it) ───────────────────
//   copyText(text) → Promise<boolean>   true when the clipboard took it; never
//                                       rejects (no Clipboard API → false)
//   markCopyOutcome(btn, ok)            the outcome ON the pressed button (its
//                                       glyph, nothing moves) and in the live
//                                       region after it; reset after 1.5 s
//   wireAnswerBody(threadEl, deps) → unbind
//     Bound once per element (a second call replaces the deps). deps:
//       copy(i, btn)        optional; default: copyText(thread()[i].content)
//                           + markCopyOutcome
//       reask(i, btn)       Ask again… (G opens its priced dialog)
//       showOnMap(i, btn)   Show on the map
//       openPage(path, title, backId, i, n)   a cited page (its answer and number) or a drawer row (neither)
//       sourceOf(i, n)      → { path, title } | null — answer i's source n
//                           (G's answerSources + sourceByNumber)
//       flyTo(i, path)      optional: the map is open, fly to that page
//       openReader(content) → epoch   app.js openReader bound to the mount
//       thread()            → the messages
//       titleOf(path)       → a page title or ''
//       drawerOpts(i)       optional → extra openAnswerReadDrawer options
//                           ({ costText, modelLabel, sources, readList })
//     Hooks: `data-ans-copy`, `data-ans-reask`, `data-ans-map`,
//     `data-ans-read`, and a cited page (`data-src-row="<n>"`: a chip under the
//     answer, a kit table row in the panel, pressed anywhere). The answer's index is
//     the hook's value, or — for a cited page — the nearest
//     `[data-msg-index]` (the thread) or `[data-ans-index]` (the full-screen
//     panel, which G marks with the shown answer's index).

import { openAnswerReadDrawer } from './read-drawer.js';
import { writeClipboard } from '../../shared/copy.js';

export const COPY_FEEDBACK_MS = 1500;
/** What carries a cited page's number (shared/answer.js). */
const SRC_ATTR = 'data-src-row';

/** Put text on the clipboard. Never rejects: a host with no Clipboard API,
 *  an unfocused document or a refused permission all resolve false. */
export function copyText(text) {
  return writeClipboard(typeof text === 'string' ? text : '');
}

const GLYPH = {
  ok: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" data-copy-glyph="ok"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  fail: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" data-copy-glyph="fail"><circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5M12 15.8h.01"/></svg>',
};
// Per-button state: the glyph it had and the reset timer. A WeakMap, so a
// thread repaint (which discards the buttons) lets the entry go with them.
const copyState = new WeakMap();

/**
 * The outcome of one copy, ON the button that was pressed: its glyph swaps in
 * place (same 15 px box — nothing on the row moves) and the live region after
 * it says "Copied" / "Could not copy". A failure is shown, never swallowed.
 */
export function markCopyOutcome(btn, ok) {
  if (!btn || typeof btn.querySelector !== 'function') return;
  const host = btn.parentNode;
  const status = host && typeof host.querySelector === 'function' ? host.querySelector('[data-copy-status]') : null;
  let st = copyState.get(btn);
  if (!st) {
    const svg = btn.querySelector('svg');
    st = { svg: svg ? svg.outerHTML : '', timer: null };
    copyState.set(btn, st);
  }
  if (st.timer) clearTimeout(st.timer);
  const svgNow = btn.querySelector('svg');
  if (svgNow) svgNow.outerHTML = ok ? GLYPH.ok : GLYPH.fail;
  btn.classList.remove('is-copied', 'is-failed');
  btn.classList.add(ok ? 'is-copied' : 'is-failed');
  if (status) status.textContent = ok ? 'Copied' : 'Could not copy';
  st.timer = setTimeout(() => {
    st.timer = null;
    btn.classList.remove('is-copied', 'is-failed');
    const g = btn.querySelector('svg');
    if (g && st.svg) g.outerHTML = st.svg;
    // cleared, not left standing: a stale "Copied" is a claim read back later
    if (status) status.textContent = '';
  }, COPY_FEEDBACK_MS);
}

/** The question an answer at `i` answers, and its number (Q2). */
function questionOf(thread, i) {
  const list = Array.isArray(thread) ? thread : [];
  let n = 0; let q = '';
  for (let k = 0; k < list.length && k <= i; k++) {
    const m = list[k];
    if (m && m.role === 'user') { n++; q = typeof m.content === 'string' ? m.content : ''; }
  }
  return { question: q, questionNo: n || null };
}

const WIRED = new WeakMap();

export function wireAnswerBody(threadEl, deps) {
  const el = threadEl;
  if (!el || typeof el.addEventListener !== 'function') return () => {};
  const had = WIRED.get(el);
  if (had) { had.deps = deps || {}; return had.unbind; }
  const rec = { deps: deps || {}, unbind: null };
  const call = (fn, ...a) => (typeof fn === 'function' ? fn(...a) : undefined);
  const indexOf = (node) => {
    const host = node && node.closest ? node.closest('[data-msg-index], [data-ans-index]') : null;
    if (!host) return null;
    const v = Number(host.getAttribute(host.hasAttribute('data-msg-index') ? 'data-msg-index' : 'data-ans-index'));
    return Number.isInteger(v) && v >= 0 ? v : null;
  };
  const thread = () => { const t = call(rec.deps.thread); return Array.isArray(t) ? t : []; };
  const openDrawer = (i, opener) => {
    const d = rec.deps;
    const m = thread()[i];
    if (!m) return;
    const q = questionOf(thread(), i);
    const extra = typeof d.drawerOpts === 'function' ? (d.drawerOpts(i) || {}) : {};
    openAnswerReadDrawer(Object.assign({
      message: m, index: i, question: q.question, questionNo: q.questionNo,
      titleOf: d.titleOf, openReader: d.openReader, openPage: d.openPage,
      returnFocusTo: opener && opener.id ? opener.id : undefined,
    }, extra));
  };
  const click = (e) => {
    const t = e && e.target;
    if (!t || typeof t.closest !== 'function') return;
    const d = rec.deps;
    // ── the action row ──
    const b = t.closest('[data-ans-copy], [data-ans-reask], [data-ans-map]');
    if (b && el.contains(b)) {
      if (b.disabled) return;
      const attr = b.hasAttribute('data-ans-copy') ? 'data-ans-copy' : b.hasAttribute('data-ans-reask') ? 'data-ans-reask' : 'data-ans-map';
      const i = Number(b.getAttribute(attr));
      if (!Number.isInteger(i) || i < 0) return;
      if (attr === 'data-ans-copy') {
        if (typeof d.copy === 'function') { d.copy(i, b); return; }
        const m = thread()[i];
        copyText(m && typeof m.content === 'string' ? m.content : '').then((ok) => markCopyOutcome(b, ok));
      } else if (attr === 'data-ans-reask') call(d.reask, i, b);
      else call(d.showOnMap, i, b);
      return;
    }
    // ── "What it read ›" under an answer; the read row in the full-screen map's panel ──
    const rd = t.closest('[data-ans-read]');
    if (rd && el.contains(rd)) {
      const open = rd.hasAttribute('data-kit-link') ? rd : t.closest('[data-kit-row-open]');
      if (!open) return;
      const i = Number(rd.getAttribute('data-ans-read'));
      if (!Number.isInteger(i) || i < 0) return;
      if (typeof e.preventDefault === 'function') e.preventDefault();
      openDrawer(i, open);
      return;
    }
    // ── a cited page: its chip, or anywhere on its row in the panel but another control ──
    const chip = t.closest('.answer-sources button[' + SRC_ATTR + ']');
    const tr = chip ? null : t.closest('.answer-sources .kit-tr-opens');
    const at = chip || tr;
    if (at && el.contains(at)) {
      const control = tr ? t.closest('button, a, input, select, textarea, summary, [role="button"]') : null;
      if (control && !control.hasAttribute('data-kit-row-open')) return;
      const mark = chip || tr.querySelector('[' + SRC_ATTR + ']');
      const n = mark ? Number(mark.getAttribute(SRC_ATTR)) : NaN;
      const i = indexOf(at);
      if (!Number.isInteger(n) || i === null) return;
      const src = call(d.sourceOf, i, n);
      if (!src || typeof src.path !== 'string') return;
      if (typeof e.preventDefault === 'function') e.preventDefault();
      // focus goes back to the pressed page when the reader closes
      const btn = chip || tr.querySelector('[data-kit-row-open]');
      if (btn && !btn.id) btn.id = 'ans-src-' + i + '-' + n + (at.closest('[data-ans-index]') ? '-p' : '');
      call(d.openPage, src.path, src.title || null, btn ? btn.id : undefined, i, n);
      call(d.flyTo, i, src.path);
    }
  };
  el.addEventListener('click', click);
  rec.unbind = () => { el.removeEventListener('click', click); WIRED.delete(el); };
  WIRED.set(el, rec);
  return rec.unbind;
}
