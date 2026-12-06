/**
 * shared/viz-live.js — THE ONE MOTION DRIVER (O8 L-1; built first by the Map
 * beside Ask; O8 extends this file, never replaces it).
 *
 * Pictures stay pure functions. Anything that moves asks THIS driver for
 * frames, and the driver only runs `requestAnimationFrame` while something is
 * awake (render on demand):
 *
 *   const d = createDriver({ onFrame(t, dt) { …draw…; return stillMoving; } });
 *   d.wake(2600)   // keep drawing for at least 2.6 s (a flight)
 *   d.wake()       // draw ONE frame (a reduced-motion jump, a repaint)
 *
 * It STOPS (no frame, no timer) when:
 *   · nothing is awake: the last wake has run out and onFrame returned falsy;
 *   · the document is hidden (a background tab, a minimised window);
 *   · the window has lost focus (the Electron shell's blur / minimise reach
 *     the page as the window's `blur` event) — it resumes on `focus`.
 * A wake that arrives while it is stopped for hidden/blur is REMEMBERED and
 * drawn once the page is visible and focused again.
 *
 * Reduced motion comes from the computer's setting ONLY (L-10:
 * `prefers-reduced-motion: reduce`), read live; no in-app switch. A caller
 * may pass `reducedMotion` (a test, or the host that already read the same
 * media query) and it wins over the media query.
 *
 * The timing helpers below are pure and shared (ease, span, the motion
 * vocabulary) so every moving picture speaks one motion language (P7-12).
 */

/** The motion vocabulary (P7-12): two short steps, plus the Map's one long
 *  flight (bend B5: it spans the real wait from retrieval to the first words),
 *  and `go` (CN-23): a move the person asked for — a double-click on a page,
 *  a step back, a breadcrumb — short enough to never make them wait. */
export const MOTION = Object.freeze({ fast: 120, base: 180, go: 650, flight: 2600, flare: 2500, trace: 900 });

/** Cubic ease in-out, x in [0, 1]. Pure. */
export function ease(x) {
  const v = x <= 0 ? 0 : x >= 1 ? 1 : x;
  return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
}

/** Progress of a span that started at t0 (ms) and lasts dur (ms), at time t:
 *  0 before, 1 after, linear between. dur ≤ 0 is already done. Pure. */
export function span(t0, dur, t) {
  if (!(dur > 0)) return 1;
  const x = (t - t0) / dur;
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

/** Linear interpolation. Pure. */
export function lerp(a, b, x) { return a + (b - a) * x; }

/** Is a span still running at t? Pure. */
export function spanRunning(t0, dur, t) { return dur > 0 && t >= t0 && t < t0 + dur; }

/** Does this computer ask for reduced motion? The media query only (L-10). */
export function prefersReducedMotion(win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  try { return !!(w && w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
}

/**
 * createDriver({ onFrame(t, dt) → boolean, reducedMotion?, win?, doc?, now? })
 * → { wake(ms), sleep(), isAwake, reduced, frames, destroy() }
 *   onFrame  called once per animation frame while awake; t = ms (the rAF
 *            timestamp), dt = ms since the previous frame of THIS run (0 on the
 *            first frame after a wake from sleep). Return true to ask for
 *            another frame (something is still moving).
 *   frames   how many frames this driver has drawn (a measuring stick for
 *            tests: idle must add none).
 */
export function createDriver(o) {
  const opts = o || {};
  const onFrame = typeof opts.onFrame === 'function' ? opts.onFrame : () => false;
  const win = opts.win || (typeof window !== 'undefined' ? window : null);
  const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
  const now = typeof opts.now === 'function' ? opts.now : () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const raf = (fn) => (win && win.requestAnimationFrame ? win.requestAnimationFrame(fn) : setTimeout(() => fn(now()), 16));
  const caf = (id) => (win && win.cancelAnimationFrame ? win.cancelAnimationFrame(id) : clearTimeout(id));
  const forced = typeof opts.reducedMotion === 'boolean' ? opts.reducedMotion : null;
  let mq = null;
  try { mq = win && win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch { mq = null; }

  let until = 0;          // keep drawing until this time (ms)
  let pending = false;    // a wake arrived (or is running)
  let handle = null;      // the scheduled rAF
  let last = -1;          // previous frame's timestamp in this run
  let blurred = false;
  let destroyed = false;
  let frames = 0;

  const stoppedByPage = () => (doc && doc.hidden === true) || blurred;

  function tick(ts) {
    handle = null;
    if (destroyed) return;
    if (stoppedByPage()) { last = -1; return; }     // pending stays: resume on show/focus
    const t = typeof ts === 'number' ? ts : now();
    const dt = last < 0 ? 0 : t - last;
    last = t;
    frames++;
    let more = false;
    try { more = !!onFrame(t, dt); } catch (e) { more = false; if (typeof console !== 'undefined') console.error('[viz-live] frame failed', e); }
    if (more || now() < until) { schedule(); return; }
    pending = false; last = -1;
  }
  function schedule() {
    if (handle !== null || destroyed || stoppedByPage()) return;
    handle = raf(tick);
  }
  function wake(ms) {
    if (destroyed) return;
    const d = typeof ms === 'number' && ms > 0 ? ms : 0;
    until = Math.max(until, now() + d);
    pending = true;
    schedule();
  }
  function sleep() {
    until = 0; pending = false; last = -1;
    if (handle !== null) { caf(handle); handle = null; }
  }
  const onVis = () => {
    if (doc && doc.hidden) { if (handle !== null) { caf(handle); handle = null; } last = -1; return; }
    if (pending) schedule();
  };
  const onBlur = () => { blurred = true; if (handle !== null) { caf(handle); handle = null; } last = -1; };
  const onFocus = () => { blurred = false; if (pending) schedule(); };
  if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', onVis);
  if (win && win.addEventListener) { win.addEventListener('blur', onBlur); win.addEventListener('focus', onFocus); }

  return {
    wake,
    sleep,
    get isAwake() { return handle !== null; },
    get pending() { return pending; },
    get reduced() { return forced !== null ? forced : !!(mq && mq.matches); },
    get frames() { return frames; },
    destroy() {
      sleep(); destroyed = true;
      if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', onVis);
      if (win && win.removeEventListener) { win.removeEventListener('blur', onBlur); win.removeEventListener('focus', onFocus); }
    },
  };
}
