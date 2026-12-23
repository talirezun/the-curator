// views/home/pictures/motion.js — v4.18.0 (contract §8; pictures 01, 01c): Home's ONE
// authored motion, drawn. The plan is who-model.js motionPlan's (pure):
// this file only lays the wires from the real boxes and sends a token along
// them. It never decides that something happened — a step exists only for a
// REAL event in GET /api/presence `events`, and each plays once.
//
//   · wires: one SVG layer (`.hm-pc-wires`) under the nodes — this computer →
//     your backup → each other computer; static, dashed; the wire a token is
//     on goes solid while it travels.
//   · travel: a token "T-006" leaves the sender's task line, follows the wire
//     (`offset-path`, a Web Animation), lands on the receiver's line in 1.5 s (--ease-in-out,
//     the approved strip 01c);
//     the receiver's line waits quietly and lands with a soft wash.
//   · reduced motion: NO token is ever made and no offset-path is set; the
//     receiver's line fades in (200 ms, pictures.css).
//   · nothing plays while the page is hidden (document.visibilityState).
//
// Absolutely placed over the map: no box moves, so Home's CLS rule holds.

import { markerShape } from '../../../shared/status.js';

const SVGNS = 'http://www.w3.org/2000/svg';
/** The travel's length (TRAVEL_MS), and the landing wash's. */
export const TRAVEL_MS = 1500;   // v4.24.0: the Backup page's runner's own journey (live-steps.css kl-x)
export const LAND_MS = 600;

let running = false;
/** True while a token is in flight or landing: the view holds its repaints till it lands. */
export function motionBusy() { return running; }

/** prefers-reduced-motion, read at the moment of playing (the person may change it). */
export function prefersReducedMotion() {
  try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

function box(el, map) {
  const a = el.getBoundingClientRect();
  const m = map.getBoundingClientRect();
  const ox = m.left + (map.clientLeft || 0);
  const oy = m.top + (map.clientTop || 0);
  return { l: a.left - ox, t: a.top - oy, r: a.right - ox, b: a.bottom - oy, cx: (a.left + a.right) / 2 - ox, cy: (a.top + a.bottom) / 2 - oy, w: a.width, h: a.height };
}
const shown = (el) => !!el && el.getClientRects().length > 0 && el.offsetParent !== null;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r1 = (n) => Math.round(n * 10) / 10;

/**
 * A wire from box a to box b, along the side they face. It starts on a's own edge and ends on b's: when the
 * two do not overlap in height (a card lower than the box), it goes to the middle of the gap, then across
 * (B5: it used to start in the air, below the box). `stacked` (a narrow map, v4.24.0): a place in a lower row is
 * reached from above, so the wire never runs through the card beside it.
 */
export function edge(a, b, stacked = false) {
  const horiz = (x0, x1) => {
    const y = clamp(a.cy, b.t + 12, b.b - 12);
    const y0 = clamp(y, a.t + 8, a.b - 8);
    return y0 === y ? 'M' + r1(x0) + ' ' + r1(y) + ' H' + r1(x1) : 'M' + r1(x0) + ' ' + r1(y0) + ' H' + r1((x0 + x1) / 2) + ' V' + r1(y) + ' H' + r1(x1);
  };
  const vert = (y0, y1) => {
    const x = clamp(a.cx, b.l + 12, b.r - 12);
    const x0 = clamp(x, a.l + 8, a.r - 8);
    return x0 === x ? 'M' + r1(x) + ' ' + r1(y0) + ' V' + r1(y1) : 'M' + r1(x0) + ' ' + r1(y0) + ' V' + r1((y0 + y1) / 2) + ' H' + r1(x) + ' V' + r1(y1);
  };
  if (stacked && b.t >= a.b - 1) return vert(a.b, b.t);
  if (b.l >= a.r - 1) return horiz(a.r, b.l);
  if (b.r <= a.l + 1) return horiz(a.l, b.r);
  if (b.t >= a.b - 1) return vert(a.b, b.t);
  return vert(a.t, b.b);
}

/**
 * Lay the wires from the real boxes: this computer → your backup → each other
 * computer. Called after every paint (a repaint clears the layer) and on resize.
 * No backup node on screen (one computer, or a phone) → no wire.
 */
export function drawWires(map) {
  if (!map || typeof map.querySelector !== 'function') return;
  const svg = map.querySelector(':scope > .hm-pc-wires');
  if (!svg) return;
  const here = map.querySelector('.hm-pc-node.is-here');
  const parts = [];
  // v4.19.0: one way to travel per route, each with its own node (your backup, a team's Shared Brain).
  [...map.querySelectorAll('.hm-pc-route')].forEach((route, i) => {
    const link = route.querySelector('.hm-pc-link-node');
    if (!here || !shown(link)) return;
    const k = box(link, map);
    parts.push({ d: edge(k, box(here, map)), to: 'here', route: i });
    for (const n of route.querySelectorAll('.hm-pc-node')) parts.push({ d: edge(k, box(n, map)), to: whereOf(n), route: i });
  });
  const live = [...svg.querySelectorAll('path')];
  parts.forEach((p, i) => {
    const el = live[i] || svg.appendChild(document.createElementNS(SVGNS, 'path'));
    if (el.getAttribute('d') !== p.d) el.setAttribute('d', p.d);
    el.setAttribute('data-to', p.to);
    el.setAttribute('data-route', String(p.route));
  });
  live.slice(parts.length).forEach((el) => el.remove());
  if (!map.__hmWiresObserved && typeof ResizeObserver === 'function') {
    map.__hmWiresObserved = true;
    new ResizeObserver(() => drawWires(map)).observe(map);
  }
}

/** The place a node stands for: 'here', a computer's key or a person's. */
function whereOf(n) { return n.classList.contains('is-here') ? 'here' : n.getAttribute('data-computer') || n.getAttribute('data-person') || ''; }
function rowOf(map, side) {
  if (!side) return null;
  const node = [...map.querySelectorAll('.hm-pc-node')].find((n) => whereOf(n) === side.where);
  if (!node) return null;
  const sc = side.agent.split('/')[0];
  const rows = [...node.querySelectorAll('[data-pc-agent]')];
  const row = side.agent ? (rows.find((r) => r.getAttribute('data-pc-agent') === side.agent) || rows.find((r) => !r.getAttribute('data-pc-agent') && r.getAttribute('data-pc-harness') === sc)) : null;
  return { node, row };
}
function lineIn(row, id) {
  if (!row) return null;
  return (id && row.querySelector('.hm-pc-task[data-task="' + id + '"]')) || row.querySelector('.hm-pc-task');
}

/** One S-curve from P to Q, along the longer axis. */
function curve(P, Q) {
  const dx = Q.x - P.x;
  const dy = Q.y - P.y;
  if (Math.abs(dx) >= Math.abs(dy)) { const mx = P.x + dx / 2; return ' C' + r1(mx) + ' ' + r1(P.y) + ' ' + r1(mx) + ' ' + r1(Q.y) + ' ' + r1(Q.x) + ' ' + r1(Q.y); }
  const my = P.y + dy / 2;
  return ' C' + r1(P.x) + ' ' + r1(my) + ' ' + r1(Q.x) + ' ' + r1(my) + ' ' + r1(Q.x) + ' ' + r1(Q.y);
}

/**
 * The token's path, from the real boxes. Crossing computers it goes through
 * your backup (the route it really takes); within one computer it arcs out and
 * back along the node's edge. → path string, or '' when it cannot be drawn.
 */
export function tokenPath(map, from, to, lane) {
  const route = routeOf(from) || routeOf(to);
  const link = (route || map).querySelector('.hm-pc-link-node');
  const fb = box(from, map);
  const tb = box(to, map);
  if (lane && shown(link)) {
    const k = box(link, map);
    const K = { x: k.cx, y: k.cy };
    const P = { x: clamp(K.x, fb.l + 18, fb.r - 18), y: fb.cy };
    const Q = { x: clamp(K.x, tb.l + 18, tb.r - 18), y: tb.cy };
    return 'M' + r1(P.x) + ' ' + r1(P.y) + curve(P, K) + curve(K, Q);
  }
  const node = from.closest('.hm-pc-node');
  const out = node ? box(node, map).r - 10 : Math.max(fb.r, tb.r) + 16;
  const P = { x: fb.r - 18, y: fb.cy };
  const Q = { x: tb.r - 18, y: tb.cy };
  return 'M' + r1(P.x) + ' ' + r1(P.y) + ' C' + r1(out) + ' ' + r1(P.y) + ' ' + r1(out) + ' ' + r1(Q.y) + ' ' + r1(Q.x) + ' ' + r1(Q.y);
}

/** The route a node is on (null: this computer's own side). */
function routeOf(el) { return el && typeof el.closest === 'function' ? el.closest('.hm-pc-route') : null; }

const wait = (ms) => new Promise((res) => setTimeout(res, ms));
/** The system's curve for a move between two places on screen (tokens/motion.css --ease-in-out). */
function easeInOut() {
  try { const v = getComputedStyle(document.documentElement).getPropertyValue('--ease-in-out').trim(); if (v) return v; } catch { /* the default below */ }
  return 'cubic-bezier(0.45, 0, 0.15, 1)';
}
function onEnd(el, ms) {
  return new Promise((res) => {
    let done = false;
    const fin = () => { if (!done) { done = true; res(); } };
    el.addEventListener('animationend', fin, { once: true });
    setTimeout(fin, ms + 250);
  });
}

function landOn(line, fresh) {
  if (line) { line.classList.remove('is-awaiting'); line.classList.add('is-landed'); }
  if (fresh) fresh.classList.add('is-fresh');
}

async function playStep(map, step, reduced) {
  const from = rowOf(map, step.from);
  const to = rowOf(map, step.to);
  const toLine = to ? lineIn(to.row, step.id) : null;
  const freshNode = step.fresh ? rowOf(map, { where: step.fresh, agent: '' }) : null;
  const freshWrap = freshNode ? freshNode.node.querySelector('.hm-pc-asof-wrap') : null;
  const fromEl = from ? (lineIn(from.row, step.id) || from.row || from.node.querySelector('.hm-pc-head')) : null;
  const toEl = toLine || (to ? (to.row || to.node.querySelector('.hm-pc-head')) : null);
  // Under reduced motion (or with nothing to travel between) the line simply lands: no token, no offset-path.
  if (reduced || step.kind !== 'travel' || !fromEl || !toEl) {
    landOn(toLine, freshWrap);
    if (toLine) await onEnd(toLine, 200);
    return;
  }
  const d = tokenPath(map, fromEl, toEl, step.lane);
  if (!d) { landOn(toLine, freshWrap); return; }
  const on = routeOf(fromEl) || routeOf(toEl);
  const routeNo = on ? String([...map.querySelectorAll('.hm-pc-route')].indexOf(on)) : null;
  const wires = step.lane ? [...map.querySelectorAll(':scope > .hm-pc-wires path')].filter((w) => routeNo === null || w.getAttribute('data-route') === routeNo) : [];
  const token = document.createElement('span');
  token.className = 'hm-pc-token';
  token.setAttribute('aria-hidden', 'true');
  token.setAttribute('data-pc-token', step.id || '');
  const kind = toLine ? toLine.getAttribute('data-k') : 'waiting';
  token.innerHTML = markerShape(kind || 'waiting', 10) + '<span>' + (step.id || '').replace(/[^A-Za-z0-9-]/g, '') + '</span>';
  if (toLine) toLine.classList.add('is-awaiting');
  wires.forEach((w) => w.classList.add('is-on'));
  map.appendChild(token);
  // The path is this moment's geometry, so the travel is a Web Animation on it,
  // not an inline style: the kit gate (test-kit-adoption) refuses inline styles
  // in a new file, and a per-event path cannot be a kit class — the coordinator
  // accepted this (v4.18.0). 1.5 s on the system's --ease-in-out, fading at the ends.
  const path = "path('" + d + "')";
  let anim = null;
  try {
    anim = typeof token.animate === 'function' ? token.animate([
      { offsetPath: path, offsetDistance: '0%', opacity: 0 },
      { offsetPath: path, opacity: 1, offset: 0.1 },
      { offsetPath: path, opacity: 1, offset: 0.9 },
      { offsetPath: path, offsetDistance: '100%', opacity: 0 },
    ], { duration: TRAVEL_MS, easing: easeInOut(), fill: 'both' }) : null;
  } catch { anim = null; }
  if (anim && anim.finished) await Promise.race([anim.finished.catch(() => {}), wait(TRAVEL_MS + 250)]);
  token.remove();
  wires.forEach((w) => w.classList.remove('is-on'));
  landOn(toLine, freshWrap);
  if (toLine) await onEnd(toLine, LAND_MS);
}

/**
 * Play a plan (who-model.js motionPlan) over the map, one step after another.
 * Resolves when the last one has landed. Nothing plays while the page is
 * hidden: the steps are simply not drawn (their end state is already there).
 */
export async function playMotion(map, plan) {
  if (!map || !Array.isArray(plan) || !plan.length || running) return false;
  if (typeof document !== 'undefined' && document.visibilityState && document.visibilityState !== 'visible') return false;
  running = true;
  try {
    for (const step of plan) {
      if (!map.isConnected) break;
      await playStep(map, step, prefersReducedMotion());
      await wait(60);
    }
  } finally { running = false; }
  return true;
}
