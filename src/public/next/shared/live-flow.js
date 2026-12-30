/**
 * shared/live-flow.js — the browser half of shared/live-steps.js.
 *
 * Draws lines between boxes, sends a travelling sign along a line, glows a receiving box,
 * slides in a new item, and filters out first-paint or unchanged readings.
 * Never mutates a box's class or size: repaints can patch boxes at any time while
 * shared/morph.js leaves data-morph-owned flow layers intact.
 */
import { icon } from './icons.js';
import { reducedMotion, tokenMs, tokenEase } from './row-motion.js';
import { LINE_TONES } from './live-steps.js';

export const TRIP_ONCE_MS = 1500;   // the Backup runner's own journey (live-steps.css kl-x)
export const BREATH_MS = 1500;      // kl-breathe
export const MOST = 3;              // more signs than this at once: the rest stand at their end

const MAX_KEYS = 200;
const playedKeys = new Set();   // module-level so re-mounted views do not replay an event
export function forgetPlayed() { playedKeys.clear(); }
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r1 = (n) => Math.round(n * 10) / 10;

const isHidden = () => typeof document !== 'undefined' && !!document.hidden;
const hasRects = (el) => !!(el && typeof el.getClientRects === 'function' && el.getClientRects().length > 0);
const hasWidth = (layer) => {
  const r = layer && typeof layer.getBoundingClientRect === 'function' ? layer.getBoundingClientRect() : null;
  return !!(r && r.width > 0);
};
const canAnimate = (layer) => {
  if (typeof Element !== 'undefined' && Element.prototype && typeof Element.prototype.animate === 'function') return true;
  return !!(layer && typeof layer.animate === 'function');
};

function box(el, rect) {
  const a = el.getBoundingClientRect();
  return {
    l: a.left - rect.left,
    t: a.top - rect.top,
    r: a.right - rect.left,
    b: a.bottom - rect.top,
    cx: (a.left + a.right) / 2 - rect.left,
    cy: (a.top + a.bottom) / 2 - rect.top,
  };
}

function flowState(layer) {
  if (!layer.__flow) layer.__flow = { chain: Promise.resolve(), pending: 0, glows: new WeakSet() };
  return layer.__flow;
}

function findLine(layer, id) {
  const key = String(id);
  const paths = layer.querySelectorAll('.kl-lines path.kl-line');
  for (const p of paths) if (p.getAttribute('data-line') === key) return p;
  return null;
}

function raceTimeout(promise, ms) {
  let t = null;
  return Promise.race([
    promise,
    new Promise((res) => { t = setTimeout(res, ms); }),
  ]).finally(() => { if (t !== null) clearTimeout(t); });
}

/** Orthogonal wire between boxes a and b, along the facing edges (motion.js edge()). */
export function elbowPath(a, b, stacked = false) {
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

/** Cubic S-curve from box a (on the left) to box b (on the right). */
export function curvePath(a, b) {
  const x0 = Math.round(a.r);
  const y0 = Math.round(a.cy ?? (a.t + a.b) / 2);
  const x1 = Math.round(b.l);
  const y1 = Math.round(b.cy ?? (b.t + b.b) / 2);
  const m = Math.round((x0 + x1) / 2);
  return 'M' + x0 + ' ' + y0 + 'C' + m + ' ' + y0 + ' ' + m + ' ' + y1 + ' ' + x1 + ' ' + y1;
}

/** Measure boxes relative to `layer` and draw curves/elbows into `.kl-lines`. Returns count drawn. */
export function layLines(layer, lines) {
  if (!layer || typeof layer.querySelector !== 'function') return 0;
  const rect = typeof layer.getBoundingClientRect === 'function' ? layer.getBoundingClientRect() : null;
  if (!rect || !(rect.width > 0)) return 0;
  const svg = layer.querySelector('.kl-lines');
  if (!svg) return 0;

  const ends = new Map();
  const seenFrom = new Set();
  const circles = [];
  const items = [];

  for (const l of lines || []) {
    if (!l || !hasRects(l.from) || !hasRects(l.to)) continue;
    const a = box(l.from, rect);
    const b = box(l.to, rect);
    const tone = LINE_TONES.includes(l.tone) ? l.tone : 'idle';
    const isElbow = l.shape === 'elbow';
    const d = isElbow ? elbowPath(a, b, !!l.stacked) : curvePath(a, b);
    if (!isElbow && !seenFrom.has(l.from)) {
      seenFrom.add(l.from);
      circles.push('<circle class="kl-from" cx="' + Math.round(a.r) + '" cy="' + Math.round(a.cy) + '" r="4"/>');
    }
    const id = String(l.id);
    ends.set(id, { from: l.from, to: l.to });
    items.push({ id, tone, d });
  }

  layer.__ends = ends;
  const html = circles.join('') + items.map((x) => '<path class="kl-line" data-line="' + esc(x.id) + '" data-tone="' + x.tone + '" data-k="' + x.tone + '" d="' + x.d + '"/>').join('');
  const geom = circles.join('') + items.map((x) => x.id + '\0' + x.d).join('\n');

  if (html === layer.__drawn) return items.length;
  if (geom === layer.__geom) {
    const paths = [...svg.querySelectorAll('path.kl-line')];
    if (paths.length === items.length) {
      paths.forEach((p, i) => {
        const t = items[i].tone;
        if (p.getAttribute('data-tone') !== t) {
          p.setAttribute('data-tone', t);
          p.setAttribute('data-k', t);
        }
      });
      layer.__drawn = html;
      return items.length;
    }
  }

  svg.innerHTML = html;
  layer.__drawn = html;
  layer.__geom = geom;
  return items.length;
}

// Half a sign ahead at start -> half a sign behind at end so the sign never overlaps the target box.
function pathDelta(d, vertical, back) {
  let x0 = 0, y0 = 0, x = 0, y = 0, first = true;
  for (const m of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const cmd = m[1].toUpperCase();
    const nums = (m[2].match(/-?\d*\.?\d+/g) || []).map(Number);
    if (cmd === 'M' || cmd === 'L' || cmd === 'C') {
      if (nums.length >= 2) { x = nums[nums.length - 2]; y = nums[nums.length - 1]; }
    } else if (cmd === 'H') {
      if (nums.length >= 1) x = nums[nums.length - 1];
    } else if (cmd === 'V') {
      if (nums.length >= 1) y = nums[nums.length - 1];
    }
    if (first) { x0 = x; y0 = y; first = false; }
  }
  const diff = vertical ? (y - y0) : (x - x0);
  return back ? -diff : diff;
}

function tripShift(d, ends, back, sign) {
  const cmds = d.match(/[A-Za-z]/g);
  const vertical = !!(cmds && cmds[cmds.length - 1].toUpperCase() === 'V');
  let delta, gap;
  const src = ends && (back ? ends.to : ends.from);
  const dst = ends && (back ? ends.from : ends.to);
  if (hasRects(src) && hasRects(dst)) {
    const sr = src.getBoundingClientRect();
    const dr = dst.getBoundingClientRect();
    delta = vertical
      ? ((dr.top + dr.bottom) / 2) - ((sr.top + sr.bottom) / 2)
      : ((dr.left + dr.right) / 2) - ((sr.left + sr.right) / 2);
    gap = vertical
      ? (delta >= 0 ? dr.top - sr.bottom : sr.top - dr.bottom)
      : (delta >= 0 ? dr.left - sr.right : sr.left - dr.right);
  } else {
    delta = pathDelta(d, vertical, !!back);
    gap = Math.abs(delta);
  }
  const fn = vertical ? 'translateY' : 'translateX';
  const forward = delta >= 0;
  const tZ = fn + '(' + (forward ? '-50%' : '50%') + ')';
  const size = sign ? (vertical ? sign.offsetHeight : sign.offsetWidth) : 0;
  // Narrow gap: starting half a sign ahead would push it over the target and move backwards.
  if (size > 0 && gap < size) return [tZ, tZ];
  return [fn + '(' + (forward ? '50%' : '-50%') + ')', tZ];
}

/** Send one sign along a drawn line, queued one after another on `layer`. */
export function journey(layer, o) {
  if (!layer || !o || o.line == null || typeof layer.querySelector !== 'function') return Promise.resolve(false);
  if (layer.isConnected === false || !hasWidth(layer) || isHidden() || reducedMotion() || !canAnimate(layer)) return Promise.resolve(false);
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return Promise.resolve(false);

  const path = findLine(layer, o.line);
  const signs = layer.querySelector('.kl-signs');
  if (!path || !signs || !path.getAttribute('d')) return Promise.resolve(false);

  const st = flowState(layer);
  if (st.pending >= MOST) return Promise.resolve(false);
  if (o.key != null) {
    const k = String(o.key);
    if (playedKeys.has(k)) return Promise.resolve(false);
    if (playedKeys.size >= MAX_KEYS) playedKeys.delete(playedKeys.values().next().value);
    playedKeys.add(k);
  }

  st.pending++;
  const run = async () => {
    try {
      if (layer.isConnected === false || !hasWidth(layer) || isHidden() || reducedMotion()) return false;
      const curPath = findLine(layer, o.line);
      const curSigns = layer.querySelector('.kl-signs');
      const d = curPath && curPath.getAttribute('d');
      if (!curPath || !curSigns || !d) return false;

      const sign = document.createElement('span');
      if (typeof sign.animate !== 'function') return false;
      sign.className = 'kl-sign';
      sign.setAttribute('data-sign', String(o.line));
      if (o.icon) sign.innerHTML = icon(o.icon, { size: 16 });
      if (o.label != null && String(o.label) !== '') {
        const b = document.createElement('b');
        b.textContent = String(o.label);
        sign.appendChild(b);
      }

      curSigns.appendChild(sign);
      curPath.classList.add('is-lit');

      const A = o.back ? '100%' : '0%';
      const Z = o.back ? '0%' : '100%';
      const pathVal = "path('" + d + "')";
      const ease = tokenEase('--ease-in-out');
      const opts = { duration: TRIP_ONCE_MS, fill: 'both' };

      const ends = layer.__ends && layer.__ends.get(String(o.line));
      const [tA, tZ] = tripShift(d, ends, o.back, sign);
      const target = ends ? (o.back ? ends.from : ends.to) : null;
      let glowTimer = null;
      if (target) {
        glowTimer = setTimeout(() => {
          glowTimer = null;
          if (layer.isConnected !== false) glow(layer, target);
        }, Math.round(TRIP_ONCE_MS * 0.8));
      }

      try {
        const a1 = sign.animate([
          { offsetPath: pathVal, offsetDistance: A, transform: tA, easing: ease },
          { offsetPath: pathVal, offsetDistance: Z, transform: tZ, offset: 0.8 },
          { offsetPath: pathVal, offsetDistance: Z, transform: tZ, offset: 1 },
        ], opts);
        const a2 = sign.animate([
          { opacity: 0 },
          { opacity: 1, offset: 0.15 },
          { opacity: 1, offset: 0.8 },
          { opacity: 0, offset: 1 },
        ], opts);
        const d1 = a1 && a1.finished ? a1.finished.catch(() => {}) : Promise.resolve();
        const d2 = a2 && a2.finished ? a2.finished.catch(() => {}) : Promise.resolve();
        await raceTimeout(Promise.all([d1, d2]), TRIP_ONCE_MS + 250);
      } finally {
        if (glowTimer !== null) clearTimeout(glowTimer);
        sign.remove();
        curPath.classList.remove('is-lit');
      }
      return true;
    } finally {
      st.pending--;
    }
  };

  const p = st.chain.then(run, run);
  st.chain = p.then(() => {}, () => {});
  return p;
}

/** Brief counted glow over `el`'s box when it receives something or works. */
export async function glow(layer, el, times = 1) {
  if (!layer || !el || layer.isConnected === false) return false;
  if (!hasWidth(layer) || !hasRects(el) || isHidden() || reducedMotion() || !canAnimate(layer)) return false;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return false;

  const st = flowState(layer);
  if (st.glows.has(el)) return false;

  const node = document.createElement('i');
  if (typeof node.animate !== 'function') return false;
  node.className = 'kl-glow';

  const lr = layer.getBoundingClientRect();
  const er = el.getBoundingClientRect();
  let borderRadius = '';
  try { borderRadius = (typeof getComputedStyle === 'function' && getComputedStyle(el).borderRadius) || ''; } catch { borderRadius = ''; }
  Object.assign(node.style, {
    left: Math.round(er.left - lr.left) + 'px',
    top: Math.round(er.top - lr.top) + 'px',
    width: Math.round(er.width) + 'px',
    height: Math.round(er.height) + 'px',
    ...(borderRadius ? { borderRadius } : {}),
  });

  const raw = Number(times);
  const iters = Math.min(Math.max(1, raw > 0 ? Math.floor(raw) : 1), 4);

  st.glows.add(el);
  layer.appendChild(node);
  try {
    const anim = node.animate(
      [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }],
      { duration: BREATH_MS, iterations: iters, easing: tokenEase('--ease-in-out') }
    );
    const done = anim && anim.finished ? anim.finished.catch(() => {}) : Promise.resolve();
    await raceTimeout(done, BREATH_MS * iters + 250);
    return true;
  } finally {
    node.remove();
    st.glows.delete(el);
  }
}

/** Something new arrives softly, once (live.js arrive()). */
export function slideIn(el, { slide = true } = {}) {
  if (!el || typeof el.animate !== 'function' || isHidden() || reducedMotion()) return;
  const d = tokenMs('--dur-slower', 400);
  if (!d) return;
  el.animate(
    [
      { opacity: 0, ...(slide ? { transform: 'translateX(-14px)' } : {}) },
      { opacity: 1, ...(slide ? { transform: 'none' } : {}) },
    ],
    { duration: d, easing: tokenEase('--ease-out') }
  );
}

/** Track facts per `where`; first look learns silently, only real changes afterwards are new. Pure. */
export function createNews() {
  let at = null;
  let seen = null;
  return {
    see(where, facts) {
      const list = Array.isArray(facts) ? facts : [];
      if (seen === null || where !== at) {
        at = where;
        seen = new Map();
        for (const f of list) if (f && f.id != null) seen.set(f.id, f.is);
        return [];
      }
      const out = [];
      for (const f of list) {
        if (!f || f.id == null) continue;
        const blank = f.is === '' || f.is == null;
        if (seen.has(f.id)) {
          if (!blank && f.is !== seen.get(f.id)) out.push(f);
        } else if (!blank && f.fresh === true) {
          out.push(f);
        }
        seen.set(f.id, f.is);
      }
      return out;
    },
    reset() { at = null; seen = null; },
  };
}
