// views/home/map-wire.js — v4.21.0: the map's wires, its pointing and its one
// event, in the browser. Called by views/home.js after every paint (a repaint
// clears the wire layer) — no timer, no read, no observer of its own beyond
// the resize the wires need. A press is the node's own door (data-hm-act or
// data-setup-door, bound like every other press on Home).
//
//   · pointing (hover or focus) lights the node's routes and says, in the line
//     under the map, what travels there and where a press goes;
//   · Enter or Space on a node is its press;
//   · a real event (a backup that just ran) lights its wire ONCE; never with
//     reduced motion, never while the page is hidden.

import { edge } from './motion.js';

const SVGNS = 'http://www.w3.org/2000/svg';

function box(el, map) {
  const a = el.getBoundingClientRect();
  const m = map.getBoundingClientRect();
  return { l: a.left - m.left, t: a.top - m.top, r: a.right - m.left, b: a.bottom - m.top, cx: (a.left + a.right) / 2 - m.left, cy: (a.top + a.bottom) / 2 - m.top, w: a.width, h: a.height };
}
const shown = (el) => !!el && el.getClientRects().length > 0;
function edgesOf(map) {
  try { return JSON.parse(map.getAttribute('data-map-edges') || '[]'); } catch { return []; }
}
function nodeEl(map, id) { return map.querySelector('[data-map-node="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); }

/** Lay the wires from the real boxes. */
export function drawMapWires(map) {
  if (!map) return;
  const svg = map.querySelector(':scope > .hm-map-wires');
  if (!svg) return;
  let out = '';
  for (const e of edgesOf(map)) {
    const a = nodeEl(map, e.from), b = nodeEl(map, e.to);
    if (!shown(a) || !shown(b)) continue;
    out += '<path class="hm-map-wire" data-edge="' + e.id + '" data-from="' + e.from + '" data-to="' + e.to + '" data-state="' + e.state + '" d="' + edge(box(a, map), box(b, map)) + '"/>';
  }
  // A paint empties the layer (home.js patches it back to its drawn form): what was drawn is what stands in it, never a note of it.
  if (svg.__d !== out || (out && !svg.firstElementChild)) { svg.innerHTML = out; svg.__d = out; }
  if (!map.__mapObserved && typeof ResizeObserver === 'function') {
    map.__mapObserved = true;
    new ResizeObserver(() => drawMapWires(map)).observe(map);
  }
}

/** Light a node's routes and say what travels there (null: the legend again). */
function point(sec, id) {
  const map = sec.querySelector('.hm-map');
  const cap = sec.querySelector('[data-map-cap]');
  if (!map || !cap) return;
  map.querySelectorAll('.is-lit').forEach((x) => x.classList.remove('is-lit'));
  if (!id) { map.classList.remove('is-pointing'); if (cap.__legend) cap.innerHTML = cap.__legend; return; }
  if (!cap.__legend) cap.__legend = cap.innerHTML;
  const n = nodeEl(map, id);
  if (!n) return;
  map.classList.add('is-pointing');
  n.classList.add('is-lit');
  const lit = new Set([id]);
  // The folder's own routes also start at the brains inside it.
  const inFolder = !!n.closest('.hm-map-folder') && id !== 'folder';
  for (const p of map.querySelectorAll('.hm-map-wire')) {
    const f = p.getAttribute('data-from'), t = p.getAttribute('data-to');
    if (f === id || t === id || (inFolder && (f === 'folder' || t === 'folder'))) { p.classList.add('is-lit'); lit.add(f); lit.add(t); }
  }
  lit.forEach((x) => { const el = nodeEl(map, x); if (el) el.classList.add('is-lit'); });
  const text = document.createElement('span');
  text.className = 'hm-map-said';
  text.textContent = n.getAttribute('data-cap') || '';
  cap.replaceChildren(text);
  const door = map.querySelector('[data-map-door="' + id + '"]');
  const goes = n.getAttribute('data-goes') || (door ? door.getAttribute('data-goes') : '');
  if (goes) { const g = document.createElement('span'); g.className = 'hm-map-goes'; g.textContent = 'Press to open ' + goes + ' ›'; cap.appendChild(g); }
}

/** Pointing and keys, bound once per section element (a patch keeps the element). */
export function bindMap(root) {
  const sec = root && root.querySelector('.hm-map-sec');
  if (!sec) return;
  drawMapWires(sec.querySelector('.hm-map'));
  if (sec.__mapBound) return;
  sec.__mapBound = true;
  const at = (e) => (e.target && e.target.closest ? e.target.closest('[data-map-node], [data-map-door]') : null);
  const idOf = (n) => n.getAttribute('data-map-node') || n.getAttribute('data-map-door');
  sec.addEventListener('mouseover', (e) => { const n = at(e); if (n) point(sec, idOf(n)); });
  sec.addEventListener('mouseleave', () => point(sec, null));
  sec.addEventListener('focusin', (e) => { const n = at(e); if (n) point(sec, idOf(n)); });
  sec.addEventListener('focusout', (e) => { if (!sec.contains(e.relatedTarget)) point(sec, null); });
  sec.addEventListener('keydown', (e) => {
    const n = at(e);
    if (!n || n !== e.target || n.getAttribute('role') !== 'link') return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); n.click(); }
  });
}

/** One real event: its wire lights once (CSS, 1.2 s). Never with reduced motion or a hidden page. */
export function playMapEvent(root, edgeId, reduced) {
  if (reduced || (typeof document !== 'undefined' && document.visibilityState !== 'visible')) return false;
  const p = root && root.querySelector('.hm-map-wire[data-edge="' + edgeId + '"]');
  if (!p) return false;
  p.classList.remove('is-moved');
  void p.getBoundingClientRect();
  p.classList.add('is-moved');
  p.addEventListener('animationend', () => p.classList.remove('is-moved'), { once: true });
  return true;
}
