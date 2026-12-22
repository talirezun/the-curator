/**
 * The ONE PDF reader. Everything The Curator knows about a PDF starts as the
 * text this file returns: the hard-data gate, the ingest, and get_raw_source.
 *
 * WHY NOT pdf-parse's OWN PAGE READER (v4.22.0). It joined every piece on one
 * line with nothing between, so a table row "Team | 12 | 500 | 650" reached the
 * AI as `Team12500650`, and a raised footnote mark or a cell 0.01 pt lower
 * started a new line. It also swallowed a page it could not read. This file
 * uses the same pdf.js (the copy inside pdf-parse) and places the pieces itself.
 *
 * WHAT IT PROMISES, in this order:
 *   1. Two figures drawn apart never become one figure, and one figure drawn in
 *      pieces never becomes two.
 *   2. Words drawn in pieces stay whole.
 *   3. Pieces stay in the order the file draws them. Only pieces on ONE line are
 *      put left to right, so two-column prose is never woven together.
 *
 * Cells on a line are kept apart by ` | `, not by spaces: a reader that folds
 * white space would turn "12   500" into "12 500", which is also how twelve
 * thousand five hundred is written in half of Europe.
 *
 * Must stay free of stdout: the MCP reads PDFs too, and pdf.js prints its
 * warnings with console.log unless told otherwise.
 */

const CELL = ' | ';

/** Pieces closer than this (in font sizes) are one word. */
const TOUCHING = 0.15;
/** Digits of one figure are drawn exactly side by side, so less is needed to tell two apart. */
const TOUCHING_DIGITS = 0.1;

// A gap nobody typed, in font sizes, from which two pieces are two cells.
// `typed`: the page types its word spaces, so a gap is a position someone chose.
// `placed`: the page places every word (OCR layers, some layout programs), so a
// gap is usually just a word space, and a justified line stretches it.
const CELL_GAP = {
  typed: { digits: TOUCHING_DIGITS, mixed: 0.55, words: 1 },
  placed: { digits: 0.6, mixed: 1, words: 1.4 },
};

const RAISED = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '–': '⁻' };
const LOWERED = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };

const DIGIT_END = /\d$/;
const DIGIT_START = /^\d/;
const FIGURE_END = /[\d%‰)€$£¥]$/;
const FIGURE_WHOLE = /[\d%‰)]$/;
const FIGURE_START = /^[-−–+(€$£¥~≈<>≤≥±]{0,3}[.,]?\d/;
const CURRENCY_ONLY = /^[-−–(]?\s?(?:[€$£¥₹]|EUR|USD|GBP|CHF)$/;
const LIST_MARK = /^(?:[•◦▪●○■‣·*]|\(?(?:\d{1,3}|[a-zA-Z]|[ivxIVX]{1,4})[.)])$/;

/** One piece of text, measured along and across the direction it is written in. */
function toPiece(item, styles) {
  const t = item.transform || [1, 0, 0, 1, 0, 0];
  const run = Math.hypot(t[0], t[1]) || 1;
  const cos = t[0] / run;
  const sin = t[1] / run;
  // Not item.height: pdf.js 1.10 multiplies it by the text scale a second time.
  const size = Math.hypot(t[2], t[3]) || run;
  const start = t[4] * cos + t[5] * sin;
  return {
    str: item.str,
    size,
    start,
    end: start + Math.abs(item.width || 0),
    base: t[5] * cos - t[4] * sin,
    angle: Math.round(Math.atan2(sin, cos) * 100),
    rtl: item.dir === 'rtl',
    vertical: !!(styles && styles[item.fontName] && styles[item.fontName].vertical),
  };
}

/** Does this page place every word on its own, instead of typing the spaces? */
function placesEveryWord(pieces) {
  let placed = 0;
  let typed = 0;
  for (let i = 0; i < pieces.length; i++) {
    typed += (pieces[i].str.match(/\p{L} (?=\p{L})/gu) || []).length;
    const a = pieces[i - 1];
    const b = pieces[i];
    if (!a || a.angle !== b.angle || Math.abs(a.base - b.base) > 0.05 * b.size) continue;
    if (/^\s+$/.test(b.str) || (/\s$/.test(a.str) && /^\p{L}/u.test(b.str))) { typed++; continue; }
    const gap = (b.start - a.end) / b.size;
    if (gap >= TOUCHING && gap < 0.6 && /\p{L}[,.;:]?$/u.test(a.str) && /^\p{L}/u.test(b.str)) placed++;
  }
  return placed > 5 && placed > typed;
}

/**
 * Where `b` stands against the line's main piece `main`: 'line', 'raised',
 * 'lowered', 'main-was-raised' (a mark opened the line, its text follows), or
 * null for another line.
 */
function placeOnLine(main, last, b) {
  if (main.angle !== b.angle || main.vertical || b.vertical) return null;
  const up = b.base - main.base;
  const big = Math.max(main.size, b.size);
  const beside = Math.abs(b.start - last.end) < 0.5 * big;
  if (beside && b.size < 0.85 * main.size) {
    if (up > 0.12 * big && up < 0.8 * big) return 'raised';
    if (up < -0.05 * big && up > -0.4 * big) return 'lowered';
  }
  if (beside && last === main && main.size < 0.85 * b.size && -up > 0.12 * big && -up < 0.8 * big) return 'main-was-raised';
  // Cells of one row are not always on exactly one height.
  return Math.abs(up) <= 0.3 * Math.min(main.size, b.size) ? 'line' : null;
}

const swap = (str, table) => ([...str.trim()].every((c) => c in table || /[,*†‡§ ]/.test(c))
  ? [...str].map((c) => table[c] || c).join('') : str);

/** Text set with wide letters, drawn letter by letter: the space between two of them. */
function letterSpacing(pieces) {
  const g = [];
  for (let i = 1; i < pieces.length; i++) {
    if (/^\p{L}$/u.test(pieces[i - 1].str) && /^\p{L}$/u.test(pieces[i].str)) g.push((pieces[i].start - pieces[i - 1].end) / pieces[i].size);
  }
  g.sort((a, b) => a - b);
  const mid = g[g.length >> 1];
  return g.length >= 3 && mid > 0 && g.filter((x) => Math.abs(x - mid) < 0.03).length > g.length / 2 ? mid : 0;
}

/** The cells of one line, left to right. */
function lineCells(line, gaps) {
  // Pieces drawn right to left keep the file's order; otherwise a stretch that
  // lies wholly to the left of what is there already is read first.
  let pieces = line;
  if (!line.some((p) => p.rtl)) {
    const runs = [];
    for (const p of line) {
      const run = runs[runs.length - 1];
      if (run && p.start >= run.end - 0.3 * p.size) { run.pieces.push(p); run.end = Math.max(run.end, p.end); }
      else runs.push({ start: p.start, end: p.end, pieces: [p] });
    }
    const sorted = [...runs].sort((a, b) => a.start - b.start);
    if (sorted.every((r, i) => i === 0 || r.start >= sorted[i - 1].end - 0.05 * r.pieces[0].size)) pieces = sorted.flatMap((r) => r.pieces);
  }

  const tracking = letterSpacing(pieces);
  const cells = [];
  let cell = null;
  let last = null;
  const open = (p) => { cell = { text: p.str, start: p.start, end: p.end }; cells.push(cell); };
  for (const p of pieces) {
    if (!last) { open(p); last = p; continue; }
    // Drawn twice to look bold.
    if (p.str === last.str && p.str.trim() && Math.abs(p.start - last.start) < 0.12 * p.size) continue;
    const size = Math.min(p.size, last.size);
    const gap = (last.rtl && p.rtl ? last.start - p.end : p.start - last.end) / size - (last.str.length === 1 ? tracking : 0);
    const before = cell.text.trim();
    const after = p.str.trim();
    const spaced = /\s$/.test(cell.text) || /^\s/.test(p.str);
    const digits = DIGIT_END.test(before) && DIGIT_START.test(after);
    const figure = FIGURE_END.test(before) || FIGURE_START.test(after);
    // Beside a mark the gap must be a clear one: 650¹ 70 is one cell only when it touches.
    // Two whole figures, "(45)" and "€70", need little more than two bare ones.
    const two = FIGURE_WHOLE.test(before) && FIGURE_START.test(after);
    const limit = last.mark || !two ? gaps[figure || last.mark ? 'mixed' : 'words'] : Math.max(gaps.digits, digits ? 0 : 0.2);
    // One digit, a sliver, one digit: a widely set figure up to 0.2 ("2026" in a heading);
    // above that it may be narrow columns too. Nobody can tell, so it is shown as drawn,
    // "9 8 7": neither one figure nor cells.
    const singles = digits && last.str.trim().length === 1 && after.length === 1 && gap < 0.4;
    const newCell = after && before && gap >= limit && !p.mark && !singles
      && !(cells.length === 1 && LIST_MARK.test(before));
    if (newCell && !(CURRENCY_ONLY.test(before) && DIGIT_START.test(after))) open(p);
    else {
      const space = !spaced && after && (newCell || gap >= (singles ? 0.2 : digits ? TOUCHING_DIGITS : TOUCHING));
      cell.text += (space ? ' ' : '') + p.str;
      cell.start = Math.min(cell.start, p.start);
      cell.end = Math.max(cell.end, p.end);
    }
    last = p;
  }
  // pdf.js writes a gap inside one drawn string as spaces: figure, wide gap, figure.
  // Two spaces are a gap too, unless the line's words are stretched the same way.
  // Where such a cell ends is not known, so the line takes no part in fillEmptyCells.
  const stretched = cells.some((c) => /\p{L} {2,}\p{L}/u.test(c.text));
  const split = new RegExp(`([\\d%‰)€$£¥]) {${stretched ? 3 : 2},}(?=[-−–+(€$£¥]{0,3}[.,]?\\d)`, 'g');
  return {
    angle: line[0].angle,
    cells: cells.map((c) => ({ ...c, text: c.text.trimEnd().replace(split, `$1${CELL}`) })),
  };
}

/**
 * An empty cell draws nothing, so the figures after it would seem to stand one
 * column to the left. Lines of one table are laid over its fullest lines, and a
 * line whose cells each fall under exactly one column gets its empty cells back.
 */
function fillEmptyCells(lines) {
  let block = [];
  let since = 0;
  const flush = () => {
    const most = Math.max(0, ...block.map((l) => l.cells.length));
    const full = block.filter((l) => l.cells.length === most);
    if (most >= 3 && full.length < block.length) {
      const columns = full[0].cells.map((_, i) => ({
        start: Math.min(...full.map((l) => l.cells[i].start)), end: Math.max(...full.map((l) => l.cells[i].end)),
      }));
      const apart = columns.every((c, i) => i === 0 || c.start > columns[i - 1].end);
      for (const l of apart ? block : []) {
        if (l.cells.length === most) continue;
        const at = l.cells.map((c) => {
          const under = columns.flatMap((k, i) => (c.start < k.end && c.end > k.start ? [i] : []));
          return under.length === 1 ? under[0] : -1;
        });
        if (at.some((k, i) => k < 0 || (i > 0 && k <= at[i - 1]))) continue;
        const row = Array.from({ length: at[at.length - 1] + 1 }, () => ({ text: '' }));
        at.forEach((k, i) => { row[k] = l.cells[i]; });
        l.cells = row;
      }
    }
    block = [];
    since = 0;
  };
  for (const l of lines) {
    if (l.cells.length < 2) { if (++since > 2) flush(); continue; }   // a wrapped cell's other lines
    if (block.length && block[0].angle !== l.angle) flush();
    block.push(l);
    since = 0;
  }
  flush();
  return lines;
}

/**
 * One page's text from pdf.js's text pieces. Pure.
 * @param {Array<{str:string, dir?:string, width:number, transform:number[], fontName?:string}>} items
 * @param {object} [styles]
 */
export function pageTextFromItems(items, styles = {}) {
  const pieces = (items || []).filter((i) => i && typeof i.str === 'string' && i.str !== '').map((i) => toPiece(i, styles));
  const gaps = placesEveryWord(pieces) ? CELL_GAP.placed : CELL_GAP.typed;
  const lines = [];
  let line = null;
  let main = null;
  for (const p of pieces) {
    const place = line ? placeOnLine(main, line[line.length - 1], p) : null;
    if (!place) { line = [p]; lines.push(line); main = p; continue; }
    if (place === 'raised' || place === 'lowered') {
      // A small raised figure is a mark or a power, never more digits of the figure beside it.
      const table = place === 'raised' ? RAISED : LOWERED;
      p.str = swap(p.str, table);
      p.mark = true;
    } else if (place === 'main-was-raised') {
      main.str = swap(main.str, RAISED);
      main.mark = true;
      main = p;
    } else if (p.size > main.size) main = p;
    line.push(p);
  }
  return fillEmptyCells(lines.map((l) => lineCells(l, gaps)))
    .map((l) => l.cells.map((c) => c.text).join(CELL).trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n');
}

/** A page that says nothing but its own number, or the name of the program that scanned it. */
function hasNoText(text) {
  const rest = text.replace(/scanned (?:by|with) \S+/gi, '').replace(/\b(?:page|stran|seite|of|od|von)\b/gi, '');
  return !/\p{L}/u.test(rest) && (rest.match(/\d/g) || []).length <= 8;
}

/**
 * @param {Buffer|Uint8Array} buffer
 * @returns {Promise<{ text: string, pages: number, pagesWithoutText: number[], pagesNotOpened: number[] }>}
 *   Throws when the file is not a PDF that can be opened at all.
 */
export async function readPdf(buffer) {
  const mod = await import('pdf-parse/lib/pdf.js/v1.10.100/build/pdf.js');
  const pdfjs = mod.default || mod;
  pdfjs.PDFJS.verbosity = pdfjs.PDFJS.VERBOSITY_LEVELS.errors;
  pdfjs.PDFJS.disableWorker = true;       // no worker file: it reads in this process
  pdfjs.PDFJS.isEvalSupported = false;    // a file is never a reason to compile code
  // The reading half keeps its own level, so it is told too, before it opens the file.
  const worker = new pdfjs.PDFWorker();
  let doc;
  try {
    await worker.promise;
    worker.messageHandler.send('configure', { verbosity: pdfjs.PDFJS.verbosity });
    doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), worker });
  } catch (err) { worker.destroy(); throw err; }
  const pagesWithoutText = [];
  const pagesNotOpened = [];
  let text = '';
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      let page = '';
      try {
        const content = await (await doc.getPage(n)).getTextContent({ disableCombineTextItems: true });
        page = pageTextFromItems(content.items, content.styles);
        if (hasNoText(page)) pagesWithoutText.push(n);
      } catch { pagesNotOpened.push(n); }
      text += `\n\n${page}`;
    }
    return { text, pages: doc.numPages, pagesWithoutText, pagesNotOpened };
  } finally { await doc.destroy(); worker.destroy(); }
}

/** "2", "2 and 3", "2 to 5 and 9". */
function pageList(numbers) {
  const spans = [];
  for (const n of numbers) {
    const s = spans[spans.length - 1];
    if (s && n === s[1] + 1) s[1] = n; else spans.push([n, n]);
  }
  const words = spans.flatMap(([a, b]) => (b === a ? [`${a}`] : b === a + 1 ? [`${a}`, `${b}`] : [`${a} to ${b}`]));
  return words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** What the person must know when part of a PDF was not read, or null. */
export function unreadPagesNotice(originalName, pdf) {
  const say = (list, why) => (list && list.length
    ? `${list.length} of ${pdf.pages} pages ${list.length === 1 ? why[0] : why[1]} (page${list.length === 1 ? '' : 's'} ${pageList(list)}).` : '');
  const parts = [
    say(pdf.pagesWithoutText, ['holds no text (a scan, a picture or a blank page), and was not read', 'hold no text (scans, pictures or blank pages), and were not read']),
    say(pdf.pagesNotOpened, ['could not be opened, and was not read', 'could not be opened, and were not read']),
  ].filter(Boolean);
  if (!parts.length) return null;
  return `"${originalName}": ${parts.join(' ')} If something is missing, run text recognition (OCR) on the PDF and add it again.`;
}
