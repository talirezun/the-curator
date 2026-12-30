// views/home/work/bars.js — THE BARS SPEAK (v4.24.1, the owner's picture WEEK.png): pointing at one, or standing on it with
// the keyboard, says when, who, how many and the newest headlines; a press opens those handoffs (page.js).
//
// A bar is five pixels wide and a hand is not: the nearest bar of a day within NEAR_PX answers. Beside every bar the press
// still chooses the day. Tab comes to a project's line once, ← → go along its bars, Enter opens.

import { monoTile } from '../../../shared/handoff.js';
import { markerShape } from '../../../shared/status.js';
import { fmtCount } from '../../../shared/format.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const NEAR_PX = 9;

/** The nearest of `bars` ([{ left, right }]) to x, within NEAR_PX; its place or -1. Pure. */
export function nearest(bars, x) {
  let best = -1; let far = NEAR_PX + 0.01;
  bars.forEach((r, i) => { const d = Math.max(r.left - x, x - r.right, 0); if (d < far) { far = d; best = i; } });
  return best;
}
/** The bar a pointer event means, or null. */
export function barAt(e) {
  const box = e.target && typeof e.target.closest === 'function' ? e.target.closest('.wk-box') : null;
  if (!box) return null;
  const l = [...box.querySelectorAll('[data-wk-bar]')];
  const i = nearest(l.map((b) => b.getBoundingClientRect()), e.clientX);
  return i < 0 ? null : l[i];
}

/** Letters that would lie on each other are left out, the newer kept (the bar's hover text says who). Run after every paint and resize. */
export const LETTERS_GAP_PX = 2;
export function fitLetters(host) {
  for (const line of host.querySelectorAll('.wk-boxes')) {
    const all = [...line.querySelectorAll('.wk-lt b')];
    for (const b of all) b.classList.remove('is-out');
    const at = all.map((b) => b.getBoundingClientRect());
    let left = Infinity;
    for (let i = all.length - 1; i >= 0; i--) { if (at[i].right > left - LETTERS_GAP_PX) all[i].classList.add('is-out'); else left = at[i].left; }
  }
}

/** What a bar says. b = model.js projectRow().boxes[].bars[]. */
export function popHtml(b) {
  return '<b class="wk-pop-h">' + esc(b.title) + '</b>'
    + b.who.map((w, i) => '<span class="wk-pop-who">' + monoTile(w.mono) + '<span>' + esc(w.words + (b.who.length === 1 && b.models ? ' · ' + b.models : '')) + (i === 0 && b.hands > b.who.length ? ' <small>and ' + fmtCount(b.hands - b.who.length) + ' changes before</small>' : '') + '</span></span>').join('')
    + b.marks.map((m) => '<span class="wk-pop-mk">' + markerShape(m.kind, 13) + '<span>' + esc(m.words) + '</span></span>').join('')
    + (b.top.length ? '<span class="wk-pop-l">' + b.top.map((t) => '<time>' + esc(t.time) + '</time><span>' + esc(t.title) + '</span>').join('') + '</span>' : '')
    + '<small>' + (b.more ? 'and ' + fmtCount(b.more) + ' more · ' : '') + 'Press to read</small>';
}

/** Wire the bars of `host`. `find(el)` → the bar's model. → a function that takes it all away. */
export function wireBars(host, find) {
  const pop = document.createElement('div');
  pop.className = 'wk-pop'; pop.id = 'wk-pop'; pop.setAttribute('role', 'tooltip'); pop.hidden = true;
  document.body.append(pop);
  let on = null;
  const hide = () => { if (on) { on.classList.remove('is-pointed'); on.removeAttribute('aria-describedby'); } on = null; pop.hidden = true; };
  const show = (el, again) => {
    if (el === on && !again) return;
    hide();
    const b = el && find(el);
    if (!b) return;
    on = el; el.classList.add('is-pointed'); el.setAttribute('aria-describedby', 'wk-pop');
    pop.innerHTML = popHtml(b); pop.hidden = false;
    const r = el.getBoundingClientRect(); const w = pop.offsetWidth; const h = pop.offsetHeight;
    const x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)); const y = r.top - h - 22 > 4 ? r.top - h - 22 : r.bottom + 20;
    pop.style.translate = Math.round(x) + 'px ' + Math.round(y) + 'px';
  };
  const barOf = (t) => (t && typeof t.closest === 'function' ? t.closest('[data-wk-bar], [data-dl-stop]') : null);
  const byKeys = () => document.documentElement.getAttribute('data-input') === 'key' && barOf(document.activeElement);
  const heard = [
    [host, 'pointermove', (e) => { if (e.pointerType === 'touch') return; const n = barAt(e) || (e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-dl-stop]') : null); if (n) show(n); else if (!byKeys()) hide(); }],
    [host, 'pointerleave', () => { if (!byKeys()) hide(); }],
    [host, 'focusin', (e) => { const b = barOf(e.target); if (b && document.documentElement.getAttribute('data-input') === 'key') show(b); else if (!b) hide(); }],
    [host, 'focusout', hide],
    [document, 'scroll', hide, true],
    [document, 'keydown', (e) => { if (e.key === 'Escape' && on) { hide(); e.stopPropagation(); } }, true],
    [host, 'keydown', (e) => {
      const b = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-wk-bar]') : null;
      if (!b || !/^(?:Arrow(?:Left|Right)|Home|End)$/.test(e.key)) return;
      const l = [...b.closest('.wk-boxes').querySelectorAll('[data-wk-bar]')]; const i = l.indexOf(b);
      const to = e.key === 'Home' ? l[0] : e.key === 'End' ? l[l.length - 1] : l[i + (e.key === 'ArrowRight' ? 1 : -1)];
      e.preventDefault(); if (!to) return;
      b.tabIndex = -1; to.tabIndex = 0; to.focus();
    }],
  ];
  for (const [t, name, fn, capture] of heard) t.addEventListener(name, fn, !!capture);
  // The page was drawn again: what the bar says is brought up to date, or goes with the bar.
  const refresh = () => { if (on) show(on.isConnected ? on : null, true); };
  return { hide, refresh, off: () => { hide(); for (const [t, name, fn, capture] of heard) t.removeEventListener(name, fn, !!capture); pop.remove(); } };
}
