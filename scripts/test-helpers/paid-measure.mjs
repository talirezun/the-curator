// test-helpers/paid-measure.mjs — v4.11.2 (audit A5, O11 D1): every AI-paid
// button on the page, measured IN the page (pass `measurePaidButtons` to
// page.evaluate). For each button it returns:
//   contrast   the WORST text contrast of its label and its price against the
//              button's own painted background (WCAG relative luminance)
//   inside     every text box (label, price) lies inside the button's border box
//   padL/padR  the space between the border and the first/last text box
//   clipped    the button's content is wider than its box (scrollWidth)
// A paid button is `.kit-btn-paid` (the kit's AI-paid construction, which
// carries `data-kit-cost`).
export function measurePaidButtons() {
  const parse = (c) => {
    const m = /rgba?\(([^)]+)\)/.exec(c || '');
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const bgOf = (el) => {
    const stack = [];
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0) { stack.push(c); if (c.a >= 1) break; }
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    if (stack.length && stack[stack.length - 1].a >= 1) base = stack.pop();
    while (stack.length) base = over(stack.pop(), base);
    return base;
  };
  const ratio = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const out = [];
  for (const btn of document.querySelectorAll('.kit-btn-paid')) {
    const br = btn.getBoundingClientRect();
    if (br.width === 0 || br.height === 0) continue;
    const bg = bgOf(btn);
    const parts = [...btn.querySelectorAll('.kit-btn-label > span, .kit-btn-cost')].filter((e) => e.getBoundingClientRect().width > 0);
    let worst = Infinity; let inside = true;
    const boxes = [];
    for (const p of parts) {
      const col = parse(getComputedStyle(p).color);
      if (col) worst = Math.min(worst, ratio(over(col, bg), bg));
      const r = p.getBoundingClientRect();
      boxes.push(r);
      if (r.left < br.left - 0.5 || r.right > br.right + 0.5 || r.top < br.top - 0.5 || r.bottom > br.bottom + 0.5) inside = false;
    }
    const icon = btn.querySelector('.kit-btn-label svg');
    const first = icon ? icon.getBoundingClientRect() : boxes[0];
    const last = boxes[boxes.length - 1];
    out.push({
      text: btn.textContent.replace(/\s+/g, ' ').trim().slice(0, 60),
      cost: btn.getAttribute('data-kit-cost') || '',
      contrast: Number.isFinite(worst) ? Math.round(worst * 100) / 100 : null,
      inside,
      padL: first ? Math.round(first.left - br.left) : null,
      padR: last ? Math.round(br.right - last.right) : null,
      clipped: btn.scrollWidth > btn.clientWidth + 1,
    });
  }
  return out;
}
