/**
 * A PDF written by hand: one string of drawing operators per page, two standard
 * fonts (F1 Helvetica, F2 Helvetica-Bold) with their real widths. Small enough to
 * read, so a test says exactly how a figure was drawn.
 *
 * `t(x, y, size, text, font)` draws one piece at one place, `tm(matrix, …)` one
 * turned or raised piece. A page of `null` is a picture: it draws a filled box.
 */
const WIN = { '€': 0x80, '–': 0x96, '•': 0x95, '\u00a0': 0xa0, '£': 0xa3, '%': 0x25, č: 0x63 };
const esc = (s) => [...s].map((c) => {
  const code = WIN[c] ?? c.charCodeAt(0);
  return code > 126 || '()\\'.includes(c) ? `\\${code.toString(8).padStart(3, '0')}` : c;
}).join('');

export const tm = (m, size, text, font = 'F1') => `BT /${font} ${size} Tf ${m.join(' ')} Tm (${esc(text)}) Tj ET\n`;
export const t = (x, y, size, text, font) => tm([1, 0, 0, 1, x, y], size, text, font);
/** One TJ array: strings, and numbers in thousandths of the font size (negative = a gap). */
export const tj = (x, y, size, parts) => `BT /F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm [${parts.map((p) => (typeof p === 'number' ? p : `(${esc(p)})`)).join(' ')}] TJ ET\n`;

// Helvetica's own widths for what the fixtures measure (thousandths of the size).
const W = { ' ': 278, '.': 278, ',': 278, '%': 889, '€': 556, '£': 556, '–': 556, '-': 333, '(': 333, ')': 333, '\u00a0': 278,
  R: 722, w: 722, A: 667, B: 667, C: 722, D: 722, E: 667, F: 611 };
export const widthOf = (text, size) => [...text].reduce((n, c) => n + (W[c] ?? 556), 0) * size / 1000;

export function tinyPdf(pages, { rotate = 0 } = {}) {
  const objs = [];
  const kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
  objs.push('<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  pages.forEach((ops, i) => {
    const body = ops === null ? '0.5 g 50 50 400 600 re f' : ops;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Rotate ${rotate} /Contents ${6 + i * 2} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`,
      `<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const at = objs.map((o, i) => { const n = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return n; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`
    + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
