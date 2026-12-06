#!/usr/bin/env node
/**
 * test-viz-live.js — OFFLINE (T5, T1; O8 L-1, L-10; the motion driver's API). The
 * one motion driver, shared/viz-live.js, over a fake window and document
 * whose clock and frames this test turns by hand.
 *
 *   §1  render on demand: no frame without a wake; wake() draws ONE frame;
 *       wake(ms) draws until ms has passed and then stops by itself; a frame
 *       that says it still moves gets another; idle adds 0 frames
 *   §2  hidden: no frame while document.hidden; a wake that arrives hidden is
 *       remembered and drawn once shown
 *   §3  blur / minimise (the window's blur): no frame until focus
 *   §4  reduced motion comes from the computer (the media query, live), or
 *       from the host's explicit flag; never from anywhere else
 *   §5  destroy: listeners gone, no frame after
 *   §6  the pure timing helpers (ease, span, lerp, the vocabulary)
 */
import { createDriver, ease, span, lerp, spanRunning, MOTION, prefersReducedMotion } from '../src/public/next/shared/viz-live.js';

let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); }
}

function world({ reduce = false } = {}) {
  const w = { now: 0, q: new Map(), id: 0, listeners: { win: {}, doc: {} } };
  const mq = { matches: reduce };
  w.win = {
    requestAnimationFrame(fn) { const id = ++w.id; w.q.set(id, fn); return id; },
    cancelAnimationFrame(id) { w.q.delete(id); },
    addEventListener(t, fn) { (w.listeners.win[t] ||= new Set()).add(fn); },
    removeEventListener(t, fn) { w.listeners.win[t] && w.listeners.win[t].delete(fn); },
    matchMedia: () => mq,
  };
  w.doc = {
    hidden: false,
    addEventListener(t, fn) { (w.listeners.doc[t] ||= new Set()).add(fn); },
    removeEventListener(t, fn) { w.listeners.doc[t] && w.listeners.doc[t].delete(fn); },
  };
  w.mq = mq;
  /** Advance one display frame (16 ms) and run what was scheduled. */
  w.frame = () => { w.now += 16; const due = [...w.q.entries()]; w.q.clear(); for (const [, fn] of due) fn(w.now); return due.length; };
  w.frames = (n) => { let ran = 0; for (let i = 0; i < n; i++) ran += w.frame(); return ran; };
  w.fire = (who, t) => { for (const fn of [...(w.listeners[who][t] || [])]) fn(); };
  return w;
}
const make = (w, onFrame, extra) => createDriver({ onFrame, win: w.win, doc: w.doc, now: () => w.now, ...(extra || {}) });

console.log('§1 render on demand');
{
  const w = world(); let n = 0;
  const d = make(w, () => { n++; return false; });
  ok(w.frames(60) === 0 && n === 0, 'no wake, no frame (60 display frames idle: 0 drawn)');
  d.wake();
  ok(w.frames(10) === 1 && n === 1, 'wake() draws exactly ONE frame');
  ok(!d.isAwake, 'and the driver is asleep after it');
  n = 0; d.wake(160);
  const ran = w.frames(40);
  ok(n >= 9 && n <= 12 && ran === n, 'wake(160 ms) draws ~10 frames at 16 ms and then stops by itself (' + n + ')', n);
  n = 0; let left = 5;
  d.wake();
  const d2 = make(w, () => { n++; return --left > 0; });
  d2.wake(); w.frames(30);
  ok(n === 1 + 5, 'a frame that says it still moves gets another, until it says no (' + n + ')', n);
  n = 0; ok(w.frames(300) === 0 && n === 0, 'idle afterwards: 0 frames in 300 display frames');
  ok(d.frames === 1 + 10 + 1 || d.frames > 10, 'frames counts what was drawn', d.frames);
  const dts = []; const w3 = world(); const d3 = make(w3, (t, dt) => { dts.push(dt); return false; });
  d3.wake(64); w3.frames(10);
  ok(dts[0] === 0 && dts.slice(1).every((x) => x === 16), 'dt is 0 on the first frame after a wake, then the frame time', dts);
}

console.log('§2 hidden');
{
  const w = world(); let n = 0;
  const d = make(w, () => { n++; return true; }); // something always moving
  d.wake(); w.frames(5);
  ok(n === 5, 'moving: a frame every display frame');
  w.doc.hidden = true; w.fire('doc', 'visibilitychange');
  n = 0; w.frames(120);
  ok(n === 0, 'document hidden: 0 frames in 120 display frames, while something was moving', n);
  d.wake(500); w.frames(60);
  ok(n === 0, 'a wake while hidden draws nothing …');
  w.doc.hidden = false; w.fire('doc', 'visibilitychange'); w.frames(3);
  ok(n === 3, '… and resumes once shown', n);
}

console.log('§3 blur and minimise');
{
  const w = world(); let n = 0;
  const d = make(w, () => { n++; return true; });
  d.wake(); w.frames(3);
  w.fire('win', 'blur'); n = 0; w.frames(100);
  ok(n === 0, 'the window lost focus: 0 frames', n);
  w.fire('win', 'focus'); w.frames(4);
  ok(n === 4, 'focus: frames again', n);
  w.fire('win', 'blur'); d.sleep(); w.fire('win', 'focus'); n = 0; w.frames(20);
  ok(n === 0, 'focus with nothing awake draws nothing (no frame for its own sake)', n);
}

console.log('§4 reduced motion');
{
  const w = world({ reduce: true });
  const d = make(w, () => false);
  ok(d.reduced === true, 'reduced from the computer\'s media query');
  w.mq.matches = false;
  ok(d.reduced === false, 'read live (the setting changed while open)');
  const forced = make(world({ reduce: false }), () => false, { reducedMotion: true });
  ok(forced.reduced === true, 'the host\'s explicit flag (it read the same media query) wins');
  ok(prefersReducedMotion({ matchMedia: () => ({ matches: true }) }) === true && prefersReducedMotion({}) === false, 'prefersReducedMotion');
}

console.log('§5 destroy');
{
  const w = world(); let n = 0;
  const d = make(w, () => { n++; return true; });
  d.wake(); w.frames(2); d.destroy();
  n = 0; d.wake(); w.frames(30);
  ok(n === 0, 'no frame after destroy');
  const left = Object.values(w.listeners.win).reduce((s, x) => s + x.size, 0) + Object.values(w.listeners.doc).reduce((s, x) => s + x.size, 0);
  ok(left === 0, 'every listener removed', left);
}

console.log('§6 the pure timing helpers');
{
  ok(ease(0) === 0 && ease(1) === 1 && Math.abs(ease(0.5) - 0.5) < 1e-9 && ease(-1) === 0 && ease(2) === 1, 'ease: ends, middle, clamps');
  let mono = true; for (let x = 0; x < 1; x += 0.01) if (ease(x + 0.01) < ease(x)) mono = false;
  ok(mono, 'ease never goes back');
  ok(span(100, 200, 50) === 0 && span(100, 200, 200) === 0.5 && span(100, 200, 400) === 1 && span(0, 0, 5) === 1, 'span');
  ok(lerp(2, 4, 0.5) === 3 && spanRunning(0, 10, 5) && !spanRunning(0, 10, 10), 'lerp, spanRunning');
  ok(MOTION.fast === 120 && MOTION.base === 180 && MOTION.flight === 2600, 'the vocabulary: 120 / 180 ms (P7-12) and the one 2.6 s flight (B5)');
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
