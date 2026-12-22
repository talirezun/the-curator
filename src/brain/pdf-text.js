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
// In a right-to-left line a sign may stand on either side of its figure.
const RTL_FIGURE_END = /\d[-−–+%‰()€$£¥₪]{0,3}$/;
const RTL_FIGURE_START = /^[-−–+%‰()€$£¥₪]{0,3}[.,]?\d/;
const CURRENCY_ONLY = /^[-−–(]?\s?(?:[€$£¥₹]|EUR|USD|GBP|CHF)$/;
/** A word that starts small stands in the same drawn piece: running text, not a cell. */
const PROSE = /(?:^|\s)\p{Ll}{2,}/u;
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
    // As it looks, left to right (see "Right-to-left writing").
    str: RTL.test(item.str) ? turn(item.str, item.dir === 'rtl', { by: DRAWN }) : item.str,
    size,
    start,
    end: start + Math.abs(item.width || 0),
    base: t[5] * cos - t[4] * sin,
    angle: Math.round(Math.atan2(sin, cos) * 100),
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

// ── Right-to-left writing ───────────────────────────────────────────────────
//
// A PDF says where each glyph stands, not in which order it is read, and pdf.js puts
// only the letters of ONE drawn piece in reading order. So a line that holds Hebrew or
// Arabic is first taken as it looks, left to right, split into cells like any other line,
// and each cell is then put in reading order by the Unicode rules turned round.

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const ARABIC = /[\u0600-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/;
const LTR_LETTER = /(?![\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff])\p{L}/u;
/** What to look for when letters of `R` run right to left: a word of another script, and a stretch of `R`. */
const scripts = (R, bracket = '') => ({
  R,
  word: new RegExp(`(?!${R.source})\\p{L}(?:(?!${R.source})[\\p{L}\\p{M}\\p{Nd}])*`, 'gu'),
  stretch: new RegExp(`${bracket}(?:${R.source}(?:[^\\p{L}]|${R.source})*${R.source}|${R.source})`, 'gu'),
});
const READ = scripts(RTL, '[([{]?');
/** pdf.js 1.10 takes Hebrew's ready-made pointed letters for Latin ones, so its turning is undone the same way. */
const DRAWN = scripts(/[\u0590-\u08ff]/);
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«', '‹': '›', '›': '‹' };
/** What stands after its figure: seen as "kg 12", it was written "12 kg". */
const UNIT_FIRST = /(?<![\p{L}\p{N}])((?:[kcm]?m|[kmµ]?g|[kmgt]b|[kmg]?hz|[km]?wh?|ml|l|ms|eur|usd|gbp|chf|ils|nis|sar|aed)[²³]?) (\d[\d.,]*)(?![\p{L}\p{N}%])/giu;
/** One figure: digits with their separators, and the signs the rules keep beside it. */
const FIGURE_RUN = '\\p{Nd}+(?:[.,:/\\u00a0]\\p{Nd}+)*';
const HEBREW_FIGURE = new RegExp(`[%‰€$£¥₪]*${FIGURE_RUN}(?:[-+]${FIGURE_RUN})*[%‰€$£¥₪]*`, 'gu');
const ARABIC_FIGURE = new RegExp(FIGURE_RUN, 'gu');
/**
 * Turn a string between "as it looks, left to right" and "as it is read". Turning
 * twice gives it back. `rtl`: the line as a whole is read from right to left. `arabic`:
 * it goes on from Arabic words, after which % and € are no part of the figure beside them.
 */
function turn(str, rtl, { mirror = false, arabic = false, by = READ } = {}) {
  if (!rtl && !by.R.test(str)) return str;
  // Character by character: a point or accent is drawn before the letter it sits on.
  const flip = (x) => [...x].reverse().map((c) => (mirror && MIRROR[c]) || c).join('');
  // The stretches that run left to right inside a right-to-left one: figures, and
  // words of another script with whatever stands between them.
  const inner = (x) => {
    const at = [];
    const units = mirror ? [...x.matchAll(UNIT_FIRST)].map((m) => [m.index, m.index + m[0].length]) : [];
    const free = (a) => !units.some((u) => a >= u[0] && a < u[1]);
    for (const m of x.matchAll(HEBREW_FIGURE)) {
      if (!free(m.index)) continue;
      const word = /\p{L}/u.exec(x.slice(m.index + m[0].length));       // the word read before it
      if (!(word ? ARABIC.test(word[0]) : arabic)) at.push([m.index, m.index + m[0].length, false]);
      else for (const d of m[0].matchAll(ARABIC_FIGURE)) at.push([m.index + d.index, m.index + d.index + d[0].length, false]);
    }
    for (const m of x.matchAll(by.word)) if (free(m.index)) at.push([m.index, m.index + m[0].length, true]);
    for (const u of units) at.push([...u, null]);
    at.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const runs = [];
    for (const [a, b, word] of at) {
      const last = runs[runs.length - 1];
      const joins = last && word !== null && last[2] !== null && (a <= last[1] || ((word || last[2]) && !by.R.test(x.slice(last[1], a))));
      if (joins) { last[1] = Math.max(last[1], b); last[2] = last[2] || word; } else runs.push([a, b, word]);
    }
    let out = '';
    let end = x.length;
    for (const [a, b] of runs.reverse()) {
      out += flip(x.slice(b, end)) + (mirror ? x.slice(a, b).replace(UNIT_FIRST, '$2 $1') : x.slice(a, b));
      end = a;
    }
    return out + flip(x.slice(0, end));
  };
  if (rtl) return inner(str);
  // A right-to-left stretch inside a left-to-right line: from its first letter to its last,
  // and the bracket in front of it when its partner stands inside.
  return str.replace(by.stretch, (m) => {
    const inside = m.slice(1);
    return '([{'.includes(m[0]) && (inside.match(/[)\]}]/g) || []).length <= (inside.match(/[([{]/g) || []).length
      ? m[0] + inner(inside) : inner(m);
  });
}

/**
 * "1 234" with an ordinary space LOOKS like "234 1" in a right-to-left line, with a
 * no-break space like "1 234"; the page does not say which was typed. Where only one of
 * the two is a figure, that one is meant. "234 567" could be either: counted, and said.
 */
const SPACED_GROUPS = /(?<![\d.,:/+-])\d[\d.,]*(?: \d[\d.,]*)+(?![\d+-])/g;
function readCell(text, rtl, arabic, doubts) {
  if (!rtl && !RTL.test(text)) return text;
  const whole = !rtl ? text : text.replace(SPACED_GROUPS, (m) => {
    if (/^\d{3}(?: \d{3})+$/.test(m)) doubts.push(m);
    return /^\d{1,2}(?: \d{3})+(?:[.,]\d+)?$/.test(m) ? m.replaceAll(' ', '\u00a0') : m;
  });
  return turn(whole, rtl, { mirror: true, arabic }).replaceAll('\u00a0', ' ').replace(/(?<![\p{L}\p{N}])([%‰])(\p{Nd}[\p{Nd}.,]*)(?!%)/gu, '$2$1');
}

const letters = (str, re) => (str.match(re) || []).length;
const RTL_ALL = new RegExp(RTL.source, 'g');
const LTR_ALL = new RegExp(LTR_LETTER.source, 'gu');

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

/** The pieces of one line, left to right: a stretch that lies wholly to the left of what is there already goes first. */
function leftToRight(line) {
  const rtl = line.some((p) => RTL.test(p.str));
  const runs = [];
  let marks = '';
  for (const p of line) {
    // A point or accent drawn on its own stays in front of the letter it is drawn before.
    if (rtl && /^\s*\p{M}+$/u.test(p.str)) { marks = [...p.str.trim()].reverse().join('') + marks; continue; }
    if (marks) { p.str = marks + p.str; marks = ''; }
    const run = runs[runs.length - 1];
    if (run && p.start >= run.end - 0.3 * p.size) { run.pieces.push(p); run.end = Math.max(run.end, p.end); }
    else runs.push({ start: p.start, end: p.end, pieces: [p] });
  }
  if (!runs.length) return line;
  if (marks) runs[runs.length - 1].pieces[0].str += marks;
  const sorted = [...runs].sort((a, b) => a.start - b.start);
  return rtl || sorted.every((r, i) => i === 0 || r.start >= sorted[i - 1].end - 0.05 * r.pieces[0].size) ? sorted.flatMap((r) => r.pieces) : line;
}

/**
 * How a line's words stand apart, to tell a justified line from a table row.
 * `gaps`: how far the next word is pushed on, over the space that is typed (or, on a page
 * that places every word, over nothing). `runs`: the same inside a drawn string, where
 * pdf.js writes the push as more spaces. `prose` counts those in front of a word that
 * starts small and behind another word: running text has them, a row of figures does not.
 */
function wordGaps(pieces, placed) {
  const gaps = { all: [], prose: [] };
  const runs = { all: [], prose: [] };
  for (let i = 0; i < pieces.length; i++) {
    const b = pieces[i];
    for (const m of b.str.matchAll(/(?<=(\S)[,.;:)]?)( +)(?=(\S))/g)) {
      const prose = /\p{L}/u.test(m[1]) && SMALL.test(m[3]);
      if (m[2].length === 1) { if (prose) { gaps.all.push(0); gaps.prose.push(0); } continue; }
      runs.all.push(m[2].length);
      if (prose) runs.prose.push(m[2].length);
    }
    let a = pieces[i - 1];
    if (!a || !b.str.trim()) continue;
    const gap = (b.start - a.end) / Math.min(a.size, b.size);
    if (!(/\s$/.test(a.str) || /^\s/.test(b.str)) && !(placed && gap >= TOUCHING)) continue;
    if (!a.str.trim() && i > 1) a = pieces[i - 2];
    gaps.all.push(gap);
    if (/\p{L}[,.;:)]?\s*$/u.test(a.str) && SMALL.test(b.str.trim()[0])) gaps.prose.push(gap);
  }
  const mid = (list) => [...list].sort((x, y) => x - y)[list.length >> 1];
  const even = gaps.all.length > 0 && gaps.all.every((x) => Math.abs(x - mid(gaps.all)) <= 0.08);
  const words = gaps.prose.filter((x) => Math.abs(x - mid(gaps.prose)) <= 0.08).length;
  const drawn = pieces.filter((p) => p.str.trim());
  return {
    start: Math.min(...drawn.map((p) => p.start)), end: Math.max(...drawn.map((p) => p.end)), size: drawn.length ? drawn[0].size : 1,
    small: runs.prose.length > 0 || gaps.prose.some((x) => x > 0.03), gaps: gaps.all.length, even, gap: mid(gaps.prose.length ? gaps.prose : gaps.all),
    shows: (even && words >= 1 && gaps.all.length > 1) || (words >= 2 && words >= 0.8 * gaps.prose.length),
    runs: runs.all.length, runsProse: runs.prose.length, runsEven: Math.max(...runs.all) - Math.min(...runs.all) <= 1,
    run: Math.max(0, ...runs.prose, ...(runs.prose.length ? [] : runs.all)),
  };
}
const SMALL = /[\p{Ll}\u0590-\u08ff]/u;

/**
 * Which lines are running text pushed apart to one width. A line shows it by its own small
 * words, or a line above or below does, or a line of the same block does: lines one under
 * another that all begin and end at the same place. A block shows it too when every line
 * of it is evenly spaced and their numbers of words differ: rows of a table have the same
 * number of cells, and a row with an empty one has a hole.
 */
function markStretched(rows) {
  const sameEdges = (a, b) => a.angle === b.angle && Math.abs(a.apart.start - b.apart.start) < 0.4 * a.apart.size
    && Math.abs(a.apart.end - b.apart.end) < 0.4 * a.apart.size;
  const shows = (g) => (g.shows && g.gap > 0.03) || g.runsProse >= 2;
  rows.forEach((r, i) => {
    const g = r.apart;
    const b = i && sameEdges(rows[i - 1], r) ? rows[i - 1].block : { shows: false, even: true, small: false, counts: new Set() };
    r.block = b;
    b.even = b.even && (!g.gaps || g.even) && (!g.runs || g.runsEven);
    b.small = b.small || g.small;
    if (g.gaps + g.runs) b.counts.add(g.gaps + g.runs);
    b.shows = b.shows || shows(g);
  });
  const isText = (b) => b.shows || (b.even && b.small && b.counts.size > 1);
  rows.forEach((r, i) => {
    const g = r.apart;
    const near = [rows[i - 1], rows[i + 1]].filter((x) => x && x.angle === r.angle).map((x) => x.apart);
    if (g.shows || (g.even && (isText(r.block) || (g.gaps > 1 && near.some((x) => x.shows))))) r.wordGap = g.gap + 0.1;
    if (g.runsProse >= 2 || (g.runs && g.runsEven && (isText(r.block) || near.some((x) => x.runsProse >= 2)))) {
      r.wordRun = g.run + (g.runsEven ? 1 : 0);
      r.wordGap = Math.max(r.wordGap || 0, g.run * 0.3 + 0.1);
    }
  });
}

/** The cells of one line, left to right. */
function lineCells({ pieces, angle, wordGap = -1, wordRun = 0, rtl = false }, gaps) {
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
    const gap = (p.start - last.end) / size - (last.str.length === 1 ? tracking : 0);
    const before = cell.text.trim();
    const after = p.str.trim();
    const spaced = /\s$/.test(cell.text) || /^\s/.test(p.str);
    const digits = DIGIT_END.test(before) && DIGIT_START.test(after);
    const figure = FIGURE_END.test(before) || FIGURE_START.test(after);
    // Beside a mark the gap must be a clear one: 650¹ 70 is one cell only when it touches.
    // Two whole figures, "(45)" and "€70", need little more than two bare ones.
    const two = rtl ? RTL_FIGURE_END.test(before) && RTL_FIGURE_START.test(after) : FIGURE_WHOLE.test(before) && FIGURE_START.test(after);
    const limit = last.mark || !two ? gaps[figure || last.mark ? 'mixed' : 'words'] : Math.max(gaps.digits, digits ? 0 : 0.2);
    // One digit, a sliver, one digit: a widely set figure up to 0.2 ("2026" in a heading);
    // above that it may be narrow columns too. Nobody can tell, so it is shown as drawn,
    // "9 8 7": neither one figure nor cells.
    const singles = digits && last.str.trim().length === 1 && after.length === 1 && gap < 0.4;
    // A space someone typed, or the gap every word of a justified line has, is a word
    // space, also between two figures: "had 1 234 people" is not "had 1 | 234 people".
    const prose = spaced && two && gap < gaps.words && PROSE.test(last.str) && PROSE.test(p.str);
    const wordSpace = prose || ((spaced || gaps === CELL_GAP.placed) && gap <= wordGap);
    const newCell = after && before && gap >= limit && !wordSpace && !p.mark && !singles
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
  const split = new RegExp(`([\\d%‰)€$£¥]) {${wordRun ? wordRun + 1 : stretched ? 3 : 2},}(?=[-−–+(€$£¥]{0,3}[.,]?\\d)`, 'g');
  return {
    angle,
    cells: cells.map((c) => {
      const text = c.text.trimEnd().replace(split, `$1${CELL}`);
      return { ...c, text: wordRun ? text.replace(new RegExp(`(?<=\\S) {2,${wordRun}}(?=\\S)`, 'g'), ' ') : text };
    }),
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
        const row = Array.from({ length: l.rtl ? most : at[at.length - 1] + 1 }, () => ({ text: '' }));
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
 * @param {string[]} [doubts]  gets each figure whose groups could be read in either order
 */
export function pageTextFromItems(items, styles = {}, doubts = []) {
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
  const rows = lines.map((l) => {
    const sorted = leftToRight(l);
    return { pieces: sorted, angle: l[0].angle, apart: wordGaps(sorted, gaps === CELL_GAP.placed) };
  });
  markStretched(rows);
  const all = pieces.map((p) => p.str).join('');
  const mostlyRtl = RTL.test(all) && letters(all, RTL_ALL) > letters(all, LTR_ALL);
  const edge = { start: Math.min(...rows.map((r) => r.apart.start)), end: Math.max(...rows.map((r) => r.apart.end)) };
  const read = rows.map((r) => {
    const own = r.pieces.map((p) => p.str).join('');
    const [right, left] = [letters(own, RTL_ALL), letters(own, LTR_ALL)];
    // Mostly Latin letters: which side it is set against says how it is read, and the
    // page where that says nothing. Latin at both ends is a Latin line with a quotation.
    const ends = [...own].filter((c) => /\p{L}/u.test(c));
    const latinEnds = left > 0 && !RTL.test(ends[0]) && !RTL.test(ends[ends.length - 1]);
    const atLeft = r.apart.start < edge.start + r.apart.size;
    const atRight = r.apart.end > edge.end - r.apart.size;
    const rtl = right > left || (right > 0 && !latinEnds && atLeft !== atRight ? atRight : mostlyRtl && !latinEnds);
    return { ...lineCells({ ...r, rtl }, gaps), rtl, arabic: ARABIC.test(right ? own : all) };
  });
  const said = fillEmptyCells(read).map((l) => {
    const cells = l.cells.map((c) => readCell(c.text, l.rtl, l.arabic && l.cells.length === 1, doubts));
    return (l.rtl ? cells.reverse() : cells).join(CELL).trimEnd();
  });
  // A date that goes on in the next line ends with its hyphen, which looks like a minus there.
  return said.map((text, i) => (read[i].rtl && /^\d\d(?!\d)/.test(said[i + 1] || '') ? text.replace(/-(\d{4}(?:-\d\d)?)$/, '$1-') : text)).join('\n').replace(/\n{3,}/g, '\n\n');
}

/** A page that says nothing but its own number, or the name of the program that scanned it. */
function hasNoText(text) {
  const rest = text.replace(/scanned (?:by|with) \S+/gi, '').replace(/\b(?:page|stran|seite|of|od|von)\b/gi, '');
  return !/\p{L}/u.test(rest) && (rest.match(/\d/g) || []).length <= 8;
}

/**
 * A figure or a sign INSIDE a Hebrew or Arabic word, or a letter without its dots: the
 * file's own table says so (some fonts printed by a Mac), and no reader can know better.
 */
const WRONG_LETTER_RE = /(?<=[\u05d0-\u05ea\u0620-\u064a]\p{M}*)(?:[\d!#$%&(+=<>*]+-?)(?=[\u05d0-\u05ea\u0620-\u064a])|[\u066e\u066f\u06a1]/gu;

/**
 * @param {Buffer|Uint8Array} buffer
 * @returns {Promise<{ text: string, pages: number, pagesWithoutText: number[], pagesNotOpened: number[],
 *   eitherOrder: string[], wrongLetters: number[] }>}
 *   `eitherOrder`: figures in right-to-left text whose groups could be read in either order;
 *   `wrongLetters`: pages where the file names wrong letters for its Hebrew or Arabic words.
 *   Throws when the file is not a PDF that can be opened at all.
 */
export async function readPdf(buffer) {
  // A plain copy, never the Buffer: pdf.js would copy a small Buffer into Node's shared
  // pool and then read from the pool's start.
  const bytes = new Uint8Array(buffer);
  let first = null;
  let failed = null;
  try { first = await readOnce(bytes); } catch (err) { failed = err; }
  if (first && !first.pagesNotOpened.length) return first;
  if (failed && failed.name === 'PasswordException') throw failed;
  // Many real files have a table of contents (xref) that is a few bytes off. pdf.js 1.10
  // finds the objects itself only when it cannot read that table at all, so it is shown
  // one that points nowhere.
  let second = null;
  try {
    const end = Buffer.from(`\nstartxref\n${bytes.length}\n%%EOF\n`, 'latin1');
    const without = new Uint8Array(bytes.length + end.length);
    without.set(bytes);
    without.set(end, bytes.length);
    second = await readOnce(without);
  } catch { /* the first answer stands */ }
  if (second && (!first || second.pagesNotOpened.length < first.pagesNotOpened.length)) return second;
  if (first) return first;
  throw failed;
}

async function readOnce(data) {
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
    doc = await pdfjs.getDocument({ data, worker });
  } catch (err) { worker.destroy(); throw err; }
  const pagesWithoutText = [];
  const pagesNotOpened = [];
  const eitherOrder = [];
  const wrongLetters = [];
  let text = '';
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      let page = '';
      try {
        const content = await (await doc.getPage(n)).getTextContent({ disableCombineTextItems: true });
        page = pageTextFromItems(content.items, content.styles, eitherOrder);
        if ((page.match(WRONG_LETTER_RE) || []).length >= 2) wrongLetters.push(n);
        if (hasNoText(page)) pagesWithoutText.push(n);
      } catch { pagesNotOpened.push(n); }
      text += `\n\n${page}`;
    }
    return { text, pages: doc.numPages, pagesWithoutText, pagesNotOpened, eitherOrder, wrongLetters };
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

/** What the person must know when right-to-left text could not be read for certain, or null. */
export function rightToLeftNotice(originalName, pdf) {
  const say = [];
  const wrong = pdf.wrongLetters || [];
  if (wrong.length) {
    say.push(`the file itself names wrong letters for some Hebrew or Arabic words (page${wrong.length === 1 ? '' : 's'} ${pageList(wrong)}), so those words were read wrong. `
      + 'Save the document as PDF from another program, or run text recognition (OCR) on it, and add it again.');
  }
  const unsure = [...new Set(pdf.eitherOrder || [])];
  if (unsure.length) {
    // As read: the groups from right to left.
    const seen = unsure.slice(0, 3).map((m) => `"${m.split(' ').reverse().join(' ')}"`).join(', ');
    say.push(`in right-to-left text a figure written with spaces can be read in two orders. Check ${seen}${unsure.length > 3 ? ` and ${unsure.length - 3} more` : ''}.`);
  }
  return say.length ? `"${originalName}": ${say.join(' Also, ')}` : null;
}
