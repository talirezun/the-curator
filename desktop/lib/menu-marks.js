/**
 * menu-marks.js — the five small marks beside the widget's rows (v4.19.0),
 * generated as colour PNGs for a light or a dark menu: need ◆, done ✓, work (an
 * open ring), wait ●, off ○. The shapes and colours are the app's own status
 * marks. A mark is decoration: the row's words say the same.
 */
import { createCanvas, encodeRgbaPng, hexToRgb, paintShape } from './rgba-png.js';

export const MARK_POINTS = 14;
export const MARKS = Object.freeze(['need', 'done', 'work', 'wait', 'off']);
export const MARK_INK = Object.freeze({
  light: Object.freeze({ need: '#8A5A12', done: '#14714F', work: '#45455A', wait: '#66667B', off: '#66667B' }),
  dark: Object.freeze({ need: '#EDBB63', done: '#4FD3A4', work: '#BDBDD1', wait: '#8F8FA5', off: '#8F8FA5' }),
});

/** Distance from a point to a segment. */
function toSegment(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
// Each on a 14 × 14 field, centre 7,7.
const SHAPES = {
  need: (x, y) => Math.abs(x - 7) + Math.abs(y - 7) <= 5.4,
  done: (x, y) => Math.min(toSegment(x, y, 2.6, 7.4, 5.6, 10.4), toSegment(x, y, 5.6, 10.4, 11.4, 3.8)) <= 0.9,
  work: (x, y) => Math.abs(Math.hypot(x - 7, y - 7) - 4.6) <= 0.8 && !(y < 7 && x > 7),
  wait: (x, y) => Math.hypot(x - 7, y - 7) <= 3.2,
  off: (x, y) => Math.abs(Math.hypot(x - 7, y - 7) - 4.4) <= 0.7,
};

const made = new Map();
/** @returns {{points: number, at: (scale: number) => Buffer}|null} null for a row without a mark */
export function menuMark(mark, dark) {
  if (!Object.hasOwn(SHAPES, mark || '')) return null;
  const tone = dark ? 'dark' : 'light';
  return {
    points: MARK_POINTS,
    at(scale) {
      const key = mark + tone + scale;
      if (!made.has(key)) {
        const c = createCanvas(Math.round(MARK_POINTS * scale), Math.round(MARK_POINTS * scale));
        paintShape(c, hexToRgb(MARK_INK[tone][mark]), (x, y) => SHAPES[mark](x / scale, y / scale));
        made.set(key, encodeRgbaPng(c));
      }
      return made.get(key);
    },
  };
}
