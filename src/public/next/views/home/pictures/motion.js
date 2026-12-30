// views/home/pictures/motion.js — orthogonal wire geometry for "How your knowledge moves" (map-wire.js).
// The old presence wires, token and chain were replaced by shared/live-flow.js and who-flow.js (v4.26.0).

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r1 = (n) => Math.round(n * 10) / 10;

/**
 * A wire from box a to box b, along the side they face. It starts on a's own edge and ends on b's: when the
 * two do not overlap in height (a card lower than the box), it goes to the middle of the gap, then across.
 * `stacked` (a narrow map, v4.24.0): a place in a lower row is reached from above, so the wire never runs
 * through the card beside it.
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
