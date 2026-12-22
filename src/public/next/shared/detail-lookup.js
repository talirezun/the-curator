// THE ONE LOOK-UP OF A DETAIL AS TEXT (v4.22.0). Pure: no imports, no DOM, no
// Node, no clock. Served to the browser (the reader's marked line) and
// re-exported by src/brain/detail-lookup.js for Ask, the MCP's search and the
// phone's search, so all four agree on what a question's words and figures match.
//
// WHY. Nothing in Ask or the MCP looked a detail up as text: a card showed the
// asked-for figure for 10 % of sampled details, a search excerpt for 15 %, and
// each side missed other written forms (1,000 / 1.000 / 1000, 12% / 12 percent,
// 2026-11-08 / 8 November 2026, a plural).
//
// WHAT IT NEVER DOES. It never rewrites a figure: every line it returns is the
// page's own text (Markdown marks taken out, the ends cut at a word with "…").
// "1.000" with nothing beside it may be one or a thousand: it matches both and is
// shown as written. It ranks no page: both scorers are untouched.
//
//   foldText(s)                        lower case, accents folded
//   questionTerms(question)            what the question asks for, normalised
//   lookUp(pages, question, opts)      → { hits: [{ path, line, section, original, figure, words, score }], more, absent }
//   excerptFor(body, query, max)       → the line of ONE page that answers the query
//   blockFor(claim, texts)             → index of the text that states the claim's figure, or -1
//   extractDetails(text)               → every figure, date, identifier and name of a text
//   detailsMissingFrom(text, pages)    → those of them that stand on none of the pages

const MARKS = /[\u0300-\u036f]/g;
// A raised footnote mark or power ("650¹", "10⁻⁶") is not a digit of the number before it.
const RAISED = /[\u00b9\u00b2\u00b3\u2070-\u207f]/g;
/** Lower case, accents and compatibility forms folded, raised marks out (a no-break space becomes a space). Line breaks are kept. */
export function foldText(s) {
  const t = String(s === null || s === undefined ? '' : s);
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7f]*$/.test(t)) return t.toLowerCase();
  return t.replace(RAISED, '').normalize('NFKD').replace(MARKS, '').toLowerCase().replace(/đ/g, 'd').replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/ß/g, 'ss');
}

/** One trailing plural off a folded word ("agents" → "agent", "boxes" → "box", "stories" → "story"). */
function stem(w) {
  if (w.length <= 3 || !w.endsWith('s') || w.endsWith('ss')) return w;
  if (/(?:x|ch|sh|ss|z)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  return w.slice(0, -1);
}
// The letters and digits of a word are written below as a-z, 0-9 and the ranges from À on, not
// as \p{L}\p{N}: compiling those classes took most of the 10 ms a cold phone server has for a search.
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ── Dates ────────────────────────────────────────────────────────────────
// English, Slovenian and German month names, as they stand after foldText.
const MONTHS = [
  'january|januarja|januar|jan', 'february|februarja|februar|feb', 'march|marec|marca|marz|mar', 'april|aprila|apr',
  'may|maja|maj|mai', 'june|junija|junij|juni|jun', 'july|julija|julij|juli|jul', 'august|avgusta|avgust|aug',
  'september|septembra|sept|sep', 'october|oktober|oktobra|oct|okt', 'november|novembra|nov', 'december|decembra|dezember|dec|dez',
];
const MONTH_OF = new Map(MONTHS.flatMap((list, i) => list.split('|').map((w) => [w, i + 1])));
const MONTH = `(${MONTHS.join('|')})\\b\\.?`;
const two = (n) => String(n).padStart(2, '0');
const DAY = '(\\d{1,2})(?:st|nd|rd|th|\\.)?';
const ymd = (y, m, d) => [{ y: Number(y), m: Number(m), d: Number(d) }];
const DATE_FORMS = [
  [new RegExp('(?<![\\d.])(\\d{4})-(\\d{2})-(\\d{2})(?!\\d)', 'g'), (x) => ymd(x[1], x[2], x[3])],
  [new RegExp(`(?<![\\d.,])${DAY}\\s+(?:of\\s+)?${MONTH},?\\s+(\\d{4})(?!\\d)`, 'g'), (x) => ymd(x[3], MONTH_OF.get(x[2]), x[1]), true],
  [new RegExp(`\\b${MONTH}\\s+${DAY},?\\s+(\\d{4})(?!\\d)`, 'g'), (x) => ymd(x[3], MONTH_OF.get(x[1]), x[2]), true],
  // 8.11.2026 is day first; 8/11/2026 may be either, so it is both
  [new RegExp('(?<![\\d.])(\\d{1,2})\\.\\s?(\\d{1,2})\\.\\s?(\\d{4})(?!\\d)', 'g'), (x) => ymd(x[3], x[2], x[1])],
  [new RegExp('(?<![\\d/])(\\d{1,2})/(\\d{1,2})/(\\d{4})(?![\\d/])', 'g'), (x) => [...ymd(x[3], x[2], x[1]), ...ymd(x[3], x[1], x[2])]],
  [new RegExp(`\\b${MONTH}\\s+(\\d{4})(?!\\d)`, 'g'), (x) => ymd(x[2], MONTH_OF.get(x[1]), 0), true],
  [new RegExp('(?<![\\d.-])(\\d{4})-(\\d{2})(?![\\d-])', 'g'), (x) => ymd(x[1], x[2], 0)],
  [new RegExp(`(?<![\\d.,])${DAY}\\s+(?:of\\s+)?${MONTH}(?![a-zA-Z0-9\\u00c0-\\u1fff\\u2c00-\\ud7ff])`, 'gu'), (x) => ymd(0, MONTH_OF.get(x[2]), x[1]), true],
  [new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![a-zA-Z0-9\\u00c0-\\u1fff\\u2c00-\\ud7ff%]|[.,]\\d)`, 'gu'), (x) => ymd(0, MONTH_OF.get(x[1]), x[2]), true],
];
const SOME_MONTH = /jan|feb|mar|apr|ma[ijy]|jun|jul|aug|avg|sep|o[ck]t|nov|de[cz]/;
const validDate = (x) => x.m >= 1 && x.m <= 12 && x.d <= 31 && (x.y ? x.y >= 1000 && x.y <= 2999 : x.d > 0);
const dayMonth = (x) => `${two(x.m)}-${two(x.d)}`;
/** What a date in a QUESTION asks for: that day (a page that gives it without its year counts), or that month. */
function askedDateKeys(x) {
  if (!x.d) return [`${x.y}-${two(x.m)}`];
  return x.y ? [`${x.y}-${dayMonth(x)}`, `?-${dayMonth(x)}`] : [`*-${dayMonth(x)}`, `?-${dayMonth(x)}`];
}
/** What a date on a PAGE answers: its day, its month, its year. */
function heldDateKeys(x) {
  if (!x.y) return [`?-${dayMonth(x)}`];
  return [...(x.d ? [`${x.y}-${dayMonth(x)}`, `*-${dayMonth(x)}`] : []), `${x.y}-${two(x.m)}`, String(x.y)];
}

// ── Numbers ──────────────────────────────────────────────────────────────
const PERCENT = "%|percent\\b|per\\s+cent\\b|pct\\b|odstot[a-z]*|prozent\\b";
const THOUSAND = 'thousand|tisoc';
const MILLION = 'million|mio|mln|milijon[a-z]*';
const BILLION = 'billion|bn|mrd|milijard[a-z]*';
const NUMBER = new RegExp('(?<![a-zA-Z0-9\\u00c0-\\u1fff\\u2c00-\\ud7ff]|\\d[.,])v?([$€£¥]\\s?)?'
  + "(\\d{1,3}(?:[ ’']\\d{3}(?!\\d))+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)*)(?!\\d)"
  + `(?:\\s?(${PERCENT})`
  + `|\\s?(${THOUSAND}|${MILLION}|${BILLION})(?![a-zA-Z0-9\\u00c0-\\u1fff\\u2c00-\\ud7ff])`
  + '|(k|m|b)(?![a-zA-Z0-9\\u00c0-\\u1fff\\u2c00-\\ud7ff])'
  + '|\\s?(eur|usd|gbp|chf|€|\\$|£|ms|s|sec|seconds?|kg|g|mg|mm|cm|ghz|mhz|x|×)(?![a-zA-Z0-9\\u00c0-\\u1fff\\u2c00-\\ud7ff]))?', 'gu');
const TIMES = [[/^(?:thousand|tisoc|k)$/, 1e3], [/^(?:million|mio|mln|milijon.*|m)$/, 1e6], [/^(?:billion|mrd|bn|milijard.*|b)$/, 1e9]];
const plain = (v) => String(Number(v.toPrecision(12)));

/**
 * Every value a written number may have, as digits with a point: ["1000", "1.000"] for "1.000".
 * `whole`: only values of the figure as one figure. Else its pieces count too, for a page's line only:
 * a piece must never answer for the figure ("1 234 567" is not on a page that says "Step 1").
 */
function valuesOf(raw, { small, commaDecimal, whole }) {
  if (/[ ’']/.test(raw)) {
    const m = /^(\d+)(?:[.,](\d+))?$/.exec(raw.replace(/[ ’']/g, ''));
    const joined = m[2] ? `${m[1]}.${m[2]}` : m[1];
    // "1 000" is a thousand; "chapter 5 300 words" is not
    return raw.includes(' ') && !whole ? [joined, ...raw.replace(/[.,]\d+$/, '').split(' ')] : [joined];
  }
  const seps = raw.replace(/\d/g, '');
  if (!seps) return [raw];
  const parts = raw.split(/[.,]/);
  const grouped = parts[0].length <= 3 && parts[0] !== '0' && parts.slice(1).every((p) => p.length === 3);
  if (/^(?:,+\.|\.+,)$/.test(seps)) {                      // 1,234.5 · 1.234,56
    const last = parts.pop();
    return [`${parts.join('')}.${last}`];
  }
  if (seps.length > 1) {
    if (grouped && /^(?:\.+|,+)$/.test(seps)) return seps[0] === '.' ? [parts.join(''), raw] : [parts.join('')];
    return seps[0] === ',' && !whole ? [raw, ...parts] : [raw];   // 1,2,3 is a list; 0.4.11 is a version
  }
  const decimal = `${parts[0]}.${parts[1]}`;
  if (!grouped) return [decimal];
  // ONE group of three: the unit or the line decides, else both readings match
  if (seps === '.') return small ? [decimal] : [parts.join(''), decimal];
  return small || commaDecimal ? [parts.join(''), decimal] : [parts.join('')];
}

/** The dates and numbers of one folded text: [{ kind, keys, at, end, date? }]. `asked`: a question's own; `whole`: see valuesOf. */
function figuresOf(folded, asked, whole = asked) {
  const out = [];
  if (!/\d/.test(folded)) return out;
  let text = folded;
  const named = SOME_MONTH.test(folded);
  const joined = /\d[-./]\s?\d/.test(folded);
  for (const [re, read, month] of DATE_FORMS) {
    if (month ? !named : !joined) continue;                // a form that cannot stand here costs nothing
    text = text.replace(re, (...a) => {
      const k = a.findIndex((v) => typeof v === 'number');
      const at = a[k];
      const found = a[0];
      const dates = read(a).filter(validDate);
      if (!dates.length) return found;
      out.push({ kind: 'date', keys: [...new Set(dates.flatMap(asked ? askedDateKeys : heldDateKeys))], at, end: at + found.length, dates });
      // a day without a year may be something else ("may 10"): its number stays readable
      return dates[0].y || asked ? ' '.repeat(found.length) : found;
    });
  }
  const commaDecimal = /\d,\d{1,2}(?![\d,])/.test(text) && !/\d\.\d{1,2}(?![\d.])/.test(text);
  for (const m of text.matchAll(NUMBER)) {
    const [found, cur, raw, pct, word, letter, unit] = m;
    const measured = !!(cur || pct || word || letter || unit);
    const small = !!(pct || word || (unit && !/^(?:eur|usd|gbp|chf|€|\$|£)$/.test(unit)));
    // "3.10" and "3.1" are two versions, but "$3.10" and "$3.1" one price
    let keys = valuesOf(raw, { small, commaDecimal, whole }).map((v) => (measured && /^\d+(?:\.\d+)?$/.test(v) ? plain(Number(v)) : v));
    const by = word || letter;
    if (by) {
      const f = TIMES.find(([re]) => re.test(by))[1];
      const big = keys.filter((v) => /^\d+(?:\.\d+)?$/.test(v)).map((v) => plain(Number(v) * f));
      keys = letter && letter !== 'k' && !cur ? [...big, ...keys] : big;       // "5m" may be five metres
    }
    if (pct) keys = keys.map((v) => `${v}%`);
    out.push({ kind: 'number', keys: [...new Set(keys)], at: m.index, end: m.index + found.length });
  }
  return out;
}

/** A pattern that stands on every page holding the figure in any written form (the exact test is by value, line by line). */
function formsOf(f) {
  if (f.kind === 'date') {
    return new RegExp('(?<!\\d)(?:' + f.dates.map(({ y, m, d }) => {
      const name = `(?:${MONTHS[m - 1]})\\b\\.?`;
      if (!d) return `${y}-${two(m)}|${name}\\s+(?:\\d{1,2}(?:st|nd|rd|th)?,?\\s+)?${y}|0?${m}\\.\\s?${y}|\\d{1,2}/0?${m}/${y}|0?${m}/\\d{1,2}/${y}`;
      const yy = y || '\\d{4}';
      return `${yy}-${two(m)}-${two(d)}|0?${d}(?:st|nd|rd|th|\\.)?\\s+(?:of\\s+)?${name}|0?${d}\\.\\s?0?${m}\\.\\s?${yy}|0?${d}/0?${m}/${yy}|0?${m}/0?${d}/${yy}|${name}\\s+0?${d}(?!\\d)`;
    }).join('|') + ')', 'u');
  }
  const forms = [];
  for (const key of f.keys) {
    const pct = key.endsWith('%');
    const [int, dec] = key.replace('%', '').split('.');
    const after = pct ? `(?:[.,]0+)?\\s?(?:${PERCENT})` : '(?!\\d)';
    if (key.split('.').length > 2) { forms.push(`${esc(key)}(?!\\d)`); continue; }
    const digits = int.length > 3 ? int.replace(/\B(?=(\d{3})+$)/g, "[ .,’']?") : int;
    forms.push(dec === undefined ? `${digits}${after}` : `${digits}[.,]${dec}0*${after}`);
    if (pct) continue;
    for (const [n, words] of [[1e3, `k|${THOUSAND}`], [1e6, `m|${MILLION}`], [1e9, `b|${BILLION}`]]) {
      const v = Number(`${int}.${dec || 0}`) / n;
      if (v >= 0.1 && plain(v).length <= 6) forms.push(`${plain(v).replace('.', '[.,]')}0*\\s?(?:${words})`);
    }
  }
  return new RegExp(`(?<!\\d)(?:${forms.join('|')})`, 'u');
}

// ── What a question asks for ─────────────────────────────────────────────
const STOP = new Set(('i me my mine you your we our us the a an and or of in on at to for from by with about into over per what which who whom whose '
  + 'when where why how is are was were be been being do does did have has had can could would should will may might must '
  + 'that this these those it its as than then so not no yes all any some every each latest newest recent current last first '
  + 'much many there their they them he she his her if but also just only more most other between during '
  + 'article articles note notes page pages wiki writing written write wrote mention mentioned say said tell list show give find know '
  // Slovenian, as folded
  + 'kaj kdo kdaj kje kako koliko kateri katera katero je so bil bila bilo sem smo za na v z s ob pri iz in ali da ki se po od moj moja moje').split(' '));
const QUOTED = /["“„]([^"“”„]{3,60})["”“]|(?<![a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff])'([^']{3,60})'(?![a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff])/gu;
const NAME_VERSION = /(?<![a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff])(\p{Lu}\p{Ll}+) \d+(?:\.\d+)*(?![a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff%]|[.,]\d)/gu;
const JOINED = /[a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff]+(?:[._/-][a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff]+)*/gu;
const WORD = /[a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff]+/gu;
/** "gpt-5.6", "GPT 5.6" and "gpt5.6" are one name; "gpt-5.6-sol" holds it, "gpt-5.61" does not; "v3.98.2" is "3.98.2". */
const spelled = (t) => new RegExp('(?<![a-zA-Z0-9\\u00c0-\\u1fff\\u2c00-\\ud7ff]|\\d\\.)v?'
  + t.replace(/^v(?=\d)/, '').split(/[-_\s]+/).filter(Boolean).map(esc).join('[-_\\s]?')
  + 's?(?![a-zA-Z0-9\\u00c0-\\u1fff\\u2c00-\\ud7ff]|\\.\\d)', 'u');

/**
 * The terms of a question, distinct:
 *   { kind: 'date'|'number', keys, re }  matched by value (`re` only finds the pages that may hold it)
 *   { kind: 'phrase'|'id', re }          a quoted phrase, a name with its version, an identifier
 *   { kind: 'name'|'word', stem }        a word (a proper name when written with a capital)
 * `exact` marks everything but a plain word; a single digit is too common to be exact.
 */
export function questionTerms(question) {
  const src = String(question === null || question === undefined ? '' : question).normalize('NFC');
  const out = [];
  const seen = new Set();
  const add = (id, term) => { if (!seen.has(id)) { seen.add(id); out.push(term); } };
  for (const m of /["“„']/.test(src) ? src.matchAll(QUOTED) : []) {
    const t = foldText(m[1] || m[2]).replace(/\s+/g, ' ').trim();
    if (t.length > 2) add(`p:${t}`, { kind: 'phrase', re: spelled(t), exact: true, raw: m[1] || m[2] });
  }
  for (const m of /\d/.test(src) ? src.matchAll(NAME_VERSION) : []) {
    const t = foldText(m[0]);
    if (!MONTH_OF.has(foldText(m[1])) && !STOP.has(foldText(m[1]))) add(`p:${t}`, { kind: 'phrase', re: spelled(t), exact: true, hard: true, raw: m[0] });
  }
  const names = new Set();   // the question's first word is a name only when it is all capitals
  [...src.matchAll(WORD)].forEach((m, i) => { if ((m[0].length > 1 && m[0] === m[0].toUpperCase()) || (i > 0 && m[0][0] !== m[0][0].toLowerCase())) names.add(foldText(m[0])); });
  let rest = foldText(src);
  const written = rest.length === src.length ? src : rest;   // the question's own spelling, where folding kept its places
  const blank = (at, end) => { rest = rest.slice(0, at) + ' '.repeat(end - at) + rest.slice(end); };
  const ids = (own) => {
    for (const m of [...rest.matchAll(JOINED)]) {
      if (m[0].length < 2 || !/\d/.test(m[0]) || (own && !/^(?!v\d)\D/.test(m[0]))) continue;
      blank(m.index, m.index + m[0].length);
      add(`i:${m[0]}`, { kind: 'id', re: spelled(m[0]), exact: true, hard: true, raw: written.slice(m.index, m.index + m[0].length) });
    }
  };
  ids(true);                                               // "gpt-5.6" before its number is read alone
  for (const f of figuresOf(rest, true)) {
    blank(f.at, f.end);
    add(`${f.kind}:${f.keys.join('|')}`, { kind: f.kind, keys: f.keys, ...(f.dates ? { dates: f.dates } : {}), re: formsOf(f), exact: f.kind === 'date' || !/^\d$/.test(f.keys[0]), hard: true, raw: written.slice(f.at, f.end).trim() });
  }
  ids(false);
  for (const m of rest.matchAll(WORD)) {
    const w = m[0];
    if (w.length < 2 || STOP.has(w)) continue;
    const s = stem(w);
    // what a longer word must start with ("paginate" → "pagination", "story" → "stories")
    add(`w:${s}`, { kind: names.has(w) ? 'name' : 'word', stem: s, start: s.length > 4 && /[ey]$/.test(s) ? s.slice(0, -1) : s, exact: names.has(w), raw: written.slice(m.index, m.index + w.length) });
  }
  return out;
}

const isWordChar = (c) => {
  if (c === undefined) return false;
  const n = c.charCodeAt(0);
  return n < 128 ? (n > 96 && n < 123) || (n > 47 && n < 58) || (n > 64 && n < 91) : /[a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff]/u.test(c);
};
/** Where a term's word first stands whole (`whole`) and where a word starts with it (`start`), -1 for neither; a short word only whole. */
function placesOf(lower, t) {
  const p = t.start;
  let start = -1;
  for (let i = lower.indexOf(p); i !== -1; i = lower.indexOf(p, i + 1)) {
    if (i > 0 && isWordChar(lower[i - 1])) continue;
    if (start < 0) start = i;
    let e = i + p.length;
    while (isWordChar(lower[e])) e++;
    if (stem(lower.slice(i, e)) === t.stem || lower.slice(i, e) === t.stem) return { whole: i, start };
  }
  return { whole: -1, start: p.length >= 4 ? start : -1 };
}
/** Can this folded text hold the term? Never a false no; a word is held to a word's start, as in search. */
const mayHold = (lower, t) => gradeOf(lower, t) > 0;
/** The quick grade of a text for one term: 1 it holds it (a figure in one of its written forms), 0.5 a longer word that starts with it, 0 not. */
function gradeOf(lower, t) {
  if (t.re) return t.re.test(lower) ? 1 : 0;
  if (!lower.includes(t.start)) return 0;
  const x = placesOf(lower, t);
  return x.whole >= 0 ? 1 : x.start >= 0 ? 0.5 : 0;
}
const placeOf = (lower, t) => { if (t.re) return lower.search(t.re); const x = placesOf(lower, t); return x.whole >= 0 ? x.whole : x.start; };

/** How a line answers each term: 1 the term itself, 0.5 a longer word that starts with it, 0 not. `at` = where first, -1 nowhere. */
function matchLine(folded, terms) {
  const got = new Array(terms.length).fill(0);
  let at = -1;
  const mark = (i, v, where) => { got[i] = v; if (at < 0 || where < at) at = where; };
  let figs = null;
  terms.forEach((t, i) => {
    if (!mayHold(folded, t)) return;
    if (t.keys) {
      figs = figs || figuresOf(folded, false);
      const f = figs.find((x) => x.keys.some((k) => t.keys.includes(k)));
      if (f) mark(i, 1, f.at);
    } else if (t.re) mark(i, 1, folded.search(t.re));
    else mark(i, gradeOf(folded, t), placeOf(folded, t));
  });
  return { got, at };
}

// ── The lines of a page ──────────────────────────────────────────────────
const LINK_ONLY = /^\s*(?:[-*+]\s*)?(?:\[\[[^\]]+\]\][\s,;·]*)+$/;
const LONG_LINE = 400;
const WIKILINK = /\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g;
const WEBLINK = /\[([^\]\n]+)\]\([^)\n]*\)/g;
/** A text without the targets of its links: a file name or an address says where a link leads, not what the line says. */
const withoutTargets = (text) => (text.includes('](') || text.includes('[[') ? text.replace(WIKILINK, (m, a, b) => b || ' ').replace(WEBLINK, '$1') : text);
/**
 * A line that is links and next to nothing else ("- [[a-page]] — source"): it says nothing itself.
 * The linked page's own title says nothing either, so words of the link's target are not counted
 * ("[[how-i-built-a-tool]] — How I Built a Tool"), nor a title that a shortened target begins.
 * "[[a-page]] — raised the limit to 5,000" does say something.
 */
function isLinkLine(line) {
  if (!/\[\[|\]\(/.test(line)) return false;
  const slugs = [...line.matchAll(WIKILINK)].map((m) => foldText(m[1].split('/').pop()).match(WORD) || []);
  const rest = foldText(line.replace(WIKILINK, ' ').replace(WEBLINK, ' ')).match(WORD) || [];
  return rest.filter((w) => !slugs.some((s) => s.includes(w))).length < 3
    || slugs.some((s) => s.length >= 4 && s.every((w, i) => rest[i] === w));
}
// A link's target inside a readable line, until the line is cut into its sentences.
const TARGET = /\ue000([^\ue001]*)\ue001/g;
/** The line as a person reads it: list mark, heading marks, bold marks and link brackets out; every other character as written (a bare link's target between two marks, see TARGET). */
function marked(line) {
  return line.replace(/^\s*(?:#{1,6}\s+|[-*+]\s+|>\s?)+/, '')
    .replace(WIKILINK, (m, a, b) => (b && b.trim() ? b.trim() : `\ue000${a.split('/').pop()}\ue001`))
    .replace(WEBLINK, '$1')
    .replace(/\*\*|__/g, '')
    // two spaces between digits are a gap between two numbers, never "1 000"
    .replace(/[ \t]+/g, (m, i, all) => (m.length > 1 && /\d/.test(all[i - 1] || '') && /\d/.test(all[i + m.length] || '') ? '  ' : ' ')).trim();
}
const readable = (line) => marked(line).replace(TARGET, '$1');
/** Does the line hold a figure, a date or an identifier (a list's own number aside)? */
const holdsFigure = (text) => /\d/.test(text.replace(/^\d{1,3}[.)]\s+/, ''));

const FRONTMATTER = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
/** A page without its frontmatter's bookkeeping: the wiki's own days, type and tags say nothing about the source; `published:`, `version:` … stay. */
function searchable(text) {
  const m = FRONTMATTER.exec(text);
  if (!m) return text;
  const kept = m[1].split(/\r?\n/).filter((l) => /^[\w-]+\s*:\s*\S/.test(l) && !/^(?:type|tags|aliases|date|created|updated|modified|cssclass\w*)\s*:/i.test(l));
  return (kept.length ? `${kept.join('\n')}\n` : '') + text.slice(m[0].length);
}

/**
 * A page's lines: [{ text, own, n, link, section, head? }] (`n`: its row; `own`: without the targets of
 * its links; `link`: isLinkLine): bookkeeping and bare link lists out,
 * a very long line by its sentences, a table row with its header. `only(i)` picks
 * the lines worth reading by their number (the phone has 10 ms for a search).
 */
function linesOf(content, only = null) {
  const out = [];
  let section = '';
  let head = null;
  content.split('\n').forEach((line, i) => {
    if (!line.trim()) { head = null; return; }
    const heading = line.startsWith('#') && /^#{1,6}\s/.test(line);
    const cells = !heading && /^\s*\|/.test(line);
    const mine = cells ? head : null;
    if (cells) { if (head === null) head = line; } else head = null;
    if (!only || only(i)) {
      const text = (cells && /^[\s|:-]+$/.test(line)) || (line.includes('[[') && LINK_ONLY.test(line)) ? '' : marked(line);
      if (text) {
        const one = (t) => (t.includes('\ue000') ? { text: t.replace(TARGET, '$1'), own: t.replace(TARGET, ' ') } : { text: t, own: t });
        const at = { n: i, link: isLinkLine(line), section: section && readable(section), ...(mine === null ? {} : { head: readable(mine) }) };
        if (text.length > LONG_LINE && !cells) for (const t of text.split(/(?<=[.!?])\s+(?=[A-Z0-9\u00c0-\u00de\u0100-\u1fff"“(])/)) out.push({ ...one(t), ...at });
        else out.push({ ...one(text), ...at });
      }
    }
    if (heading) section = line;
  });
  return out;
}

// ── A sentence that stands on two or three lines of an original ───────────
// A PDF's text breaks where its page did, so the subject can stand on one line and the
// figure on the next. Such a sentence is read as well as its lines, never instead of
// them: joining the lines themselves lost details that one line held on its own.
const SOFT_MIN = 40;        // a shorter line ended because it was finished: a label, a cell, a heading
const SPANS_MAX = 4;        // sentences read closely in one original
const SOFT_LINES = 2;       // on each side of a line that holds a word of the question
const BLOCK_START = /^\s*(?:#{1,6}\s|[-*+•◦▪●–]\s|>|\d{1,3}[.)]\s|\|)/;
/** Does the text of line `a` run on in line `b`? Not over a table's cells, nor into a new item or heading. */
const runsOn = (a, b) => a.trim().length >= SOFT_MIN && !!b && !BLOCK_START.test(b) && !/^#{1,6}\s/.test(a) && !/\||\t/.test(a + b);

// A FIGURE CUT BY THE LINE'S END ("…falls due on 2026-" / "11-08…") is never handed over cut:
// such a line of an original is read with its neighbour. The rows below are folded.
const HYPHENED = /[a-z0-9\u00c0-\u1fff\u2c00-\ud7ff][-\u2010\u2011\u2013/]$/;
const GOES_ON = new RegExp(`^(?:\\d|[%\u20ac$\u00a3]|(?:${PERCENT}|${THOUSAND}|${MILLION}|${BILLION}|eur|usd|gbp|chf)(?![a-z])|${MONTH})`);
const LEADS_IN = new RegExp(`(?:^|[^a-z])(?:eur|usd|gbp|chf|[\u20ac$\u00a3]|${MONTHS.join('|')})\\.?$`);
/** What a text ends with, or where its next word starts, by one character: 1 a digit, 2 a hyphen or a slash, 0 anything else (asked for every line of every original). */
const kindOf = (n) => (n > 47 && n < 58 ? 1 : n === 45 || n === 47 || n === 0x2010 || n === 0x2011 || n === 0x2013 ? 2 : 0);
const endOf = (text) => { let i = text.length - 1; while (i >= 0 && text.charCodeAt(i) <= 32) i--; return i < 0 ? 0 : kindOf(text.charCodeAt(i)); };
const startOf = (text) => { let i = 0; while (i < text.length && text.charCodeAt(i) <= 32) i++; return kindOf(text.charCodeAt(i)); };
/** The break between two rows: 0 no figure is cut there; 1 the first needs the second (its last figure may have its unit there); 2 each needs the other. */
function cutBetween(a, b) {
  if (!b) return 0;
  const end = endOf(a);
  if (!end && startOf(b) !== 1) return 0;
  const from = a.trimEnd();
  const to = b.trimStart();
  if (end === 2) {
    if (!HYPHENED.test(from) || /[|\t]/.test(a + b) || /^#{1,6}\s/.test(a) || !/^[a-z0-9\u00c0-\ud7ff]/.test(to)) return 0;
    const word = /\S+$/.exec(from)[0] + /^\S+/.exec(to)[0];
    return /\d$/.test(from.slice(0, -1)) || /^\d/.test(to) || /[\d_]|[-/].*[-/]/.test(word) ? 2 : 0;   // not "well-" / "known"
  }
  const digit = end === 1;
  if (!digit && !(/^\d/.test(to) && LEADS_IN.test(from))) return 0;
  // "300. " may close a sentence; "12. " opens an item
  if (!runsOn(a, /^\d{3}\.\s/.test(to) ? 'x' : b)) return 0;
  return !digit || GOES_ON.test(to) ? 2 : 1;
}
/** Two rows as one text: nothing after a hyphen, else a space. `gap`: what parts two digits ("5" and "300" are not "5 300"). */
const glue = (a, b, gap) => (HYPHENED.test(foldText(a.slice(-2))) ? a + b : a + (/\d$/.test(a) && /^\d/.test(b) ? gap : ' ') + b);
/** Row `n` with the neighbours its figures need, about `max` characters in all. `cuts[i]`: cutBetween rows i and i + 1. */
function wholeRow(rows, n, cuts, gap, max) {
  const back = n > 0 && cuts[n - 1] === 2;
  const on = cuts[n] > 0;
  if (!back && !on) return rows[n];
  const room = Math.max(40, Math.floor((max - rows[n].length) / (back && on ? 2 : 1)) - 2);
  let text = rows[n];
  if (on) text = glue(text.trimEnd(), windowOf(rows[n + 1].trim(), 0, room), gap);
  if (back) { const a = rows[n - 1].trimEnd(); text = glue(windowOf(a, a.length, room), text.trimStart(), gap); }
  return text;
}
/** The sentences of these lines that stand on more than one of them, as written (a line break becomes a space, or nothing after a hyphen). */
function sentencesAcross(lines, gap) {
  let text = '';
  const breaks = [];
  for (const line of lines) {
    const t = readable(line);
    if (text) { breaks.push(text.length); text = glue(text, t, gap); } else text = t;
  }
  const out = [];
  let from = 0;
  for (const m of [...text.matchAll(/(?<=[.!?])\s+(?=[A-Z\u00c0-\u00de\u0100-\u1fff"“(])/g), { index: text.length, 0: '' }]) {
    if (breaks.some((b) => b > from && b < m.index)) out.push(text.slice(from, m.index));
    from = m.index + m[0].length;
  }
  return out;
}

/** At most `max` characters around `at`, cut at a space that is not inside a number ("1 000"), the cuts marked "…". */
function windowOf(text, at, max) {
  if (text.length <= max) return text;
  const cutAt = (i) => text[i] === ' ' && !(/\d ?$/.test(text.slice(Math.max(0, i - 2), i)) && /^ ?\d/.test(text.slice(i + 1, i + 3)));
  let a = Math.max(0, Math.min(at - Math.floor(max / 3), text.length - max + 2));
  while (a > 0 && a < at && !cutAt(a)) a++;
  let b = Math.min(text.length, a + max - 2);
  if (b < text.length) { let k = b; while (k > a + max / 2 && !cutAt(k)) k--; if (cutAt(k)) b = k; }
  return (a > 0 ? '…' : '') + text.slice(a, b).trim() + (b < text.length ? '…' : '');
}
/** A line as it is shown; a table's row carries its header, where the unit and the period often are. */
function shown(l, at, max) {
  const head = l.head && l.head.length < max / 2 ? `${l.head} → ` : '';
  return head + windowOf(l.text, at, max - head.length);
}

// ── Across the pages (Ask) ───────────────────────────────────────────────
export const LOOK_LINE_MAX = 260;
const RARE_SHARE = 0.03;
const RARE_MIN = 12;
const WORDS_SHARE = 0.6;
/** A question that asks for a figure, a date or a version in so many words (English, Slovenian as folded). */
const ASKS_FIGURE = /\b(?:how (?:many|much|long|often|big|large|old|far|fast|high|deep|heavy|soon)|when|costs?|prices?|fees?|budget|deadline|figures?|numbers?|percent\w*|versions?|dates?|(?:what|which) (?:year|month|day|time|size|share|rate|amount)|koliko|kdaj|cena|stane)\b/;
const NAMED_SHARE = 0.6;
const NEAR_BEST = 0.7;
const ABSENT_MAX = 5;
const READ_PAGES_MAX = 150;
const READ_SPANS_MAX = 30;
const READ_LINES_MAX = 16;

/**
 * Where a sentence of an original may stand on several lines: around each line with a word of
 * the question, the lines that run on into it and out of it, when they add a word of the question
 * or the figure that line does not have. [{ from, to, x }], the most of the question first.
 */
function spansOf(rows, held, w, cuts) {
  const out = [];
  const on = new Map(held);
  for (const [n, own] of held) {
    let from = n;
    let to = n;
    while (from > 0 && n - from < SOFT_LINES && runsOn(rows[from - 1], rows[from])) from--;
    while (to - n < SOFT_LINES && runsOn(rows[to], rows[to + 1])) to++;
    while (from > 0 && cuts[from - 1] === 2) from--;      // the sentence's own ends are whole too
    while (cuts[to]) to++;
    if (from === to) continue;
    const all = new Set(own);
    let digit = false;
    for (let i = from; i <= to; i++) { for (const t of on.get(i) || []) all.add(t); digit = digit || /\d/.test(rows[i]); }
    if (all.size > own.length || (digit && !/\d/.test(rows[n]))) out.push({ from, to, x: [...all].reduce((sum, i) => sum + w[i], 0) });
  }
  return out.sort((a, b) => b.x - a.x || a.from - b.from).slice(0, SPANS_MAX);
}

/**
 * The rows that may hold one of these words, their own or their cut neighbour's (1 for each),
 * or null for "read them all": the text is searched once a word instead of row by row.
 */
function rowsNear(body, rows, cuts, mine) {
  if (mine.some((t) => t.re)) return null;
  const near = new Uint8Array(rows.length + 1);
  for (const { start } of mine) {
    let n = 0;
    let end = rows[0].length;
    for (let i = body.indexOf(start); i !== -1; i = body.indexOf(start, end)) {
      while (end < i) end += rows[++n].length + 1;
      near[n] = 1;
      if (cuts && n > 0 && cuts[n - 1]) near[n - 1] = 1;
      if (cuts && cuts[n] === 2) near[n + 1] = 1;
    }
  }
  return near;
}
/** The rows of a page's folded text and the figures cut between them, worked out once a question. */
function cutsOf(c) {
  if (!c.rows) { c.rows = c.body.split('\n'); c.cuts = c.rows.map((row, n) => cutBetween(row, c.rows[n + 1])); }
  return c;
}

/**
 * The lines of `pages` ([{ path, content, lower?, original? }]) that
 * answer the question's details, best first, at most `perPage` a page and `max`
 * in all. A line is returned only when it holds
 *   - a rare exact term of the question (a figure, a date, an identifier, a
 *     quoted phrase, a proper name; rare = on at most 3 % of the pages, or 12), or
 *   - words that carry most of what the question asks (those of the page's title
 *     and of its heading count in part) AND a figure of its own: two when the question asks for a
 *     figure in so many words or names one, else three. "Tell me about brine and miso" asks for
 *     no detail, and its prompt stays what it was.
 * Nothing that specific → no hits, and the caller's prompt stays what it was.
 *
 * TOO MANY LINES IS AS BAD AS NONE (a brain of 3,500 pages): the order is how much
 * of the question a line holds, a line that holds much less of it than the best one
 * is left out, and `more` counts the lines left out (at least that many exist).
 *
 * `absent`: the question's figures, dates, identifiers and quoted phrases that stand on
 * no page and in no original, as the question writes them. Only when it is CERTAIN (a
 * wrong "it is not in your notes" is the worst answer there is): never a bare name, which
 * a page may write in another case ("v Ljubljani"), and never what mayStand() finds.
 * A figure cut by a line's end is read whole in an original, and never denied anywhere.
 * `p.also`: what else belongs to a page and is not in `content` (its data block).
 */
export function lookUp(pages, question, { max = 8, perPage = 2, lineMax = LOOK_LINE_MAX } = {}) {
  const terms = questionTerms(question);
  const list = (Array.isArray(pages) ? pages : []).filter((p) => p && typeof p.path === 'string' && typeof p.content === 'string');
  if (!list.length || !(terms.length > 1 || terms.some((t) => t.exact))) return { hits: [], more: 0, absent: [] };
  const wordsMin = terms.some((t) => t.hard) || ASKS_FIGURE.test(foldText(question)) ? 2 : 3;
  const N = list.length;
  const df = new Array(terms.length).fill(0);
  const cand = [];
  const originals = [];
  for (const p of list) {
    const body = searchable(typeof p.lower === 'string' ? p.lower : foldText(p.content));
    const bits = [];
    terms.forEach((t, i) => { if (mayHold(body, t)) { df[i]++; bits.push(i); } });
    const c = { p, bits, body };
    if (bits.length) cand.push(c);
    if (p.original === true) originals.push(c);
  }
  // a figure, a date or an identifier that stands nowhere whole may stand across a line's end of an original
  let gap = '  ';
  const unseen = terms.map((t, i) => i).filter((i) => terms[i].hard && !df[i]);
  for (const c of unseen.length ? originals : []) {
    const { rows, cuts } = cutsOf(c);
    const text = cuts.some(Boolean) ? rows.map((r, n) => (cuts[n] ? glue(r.trimEnd(), rows[n + 1].trim(), ' ') : '')).join('\n') : '';
    const here = text ? unseen.filter((i) => mayHold(text, terms[i])) : [];
    if (!here.length) continue;
    gap = ' ';
    if (!c.bits.length) cand.push(c);
    for (const i of here) { df[i]++; c.bits.push(i); }
  }
  const w = terms.map((t, i) => Math.log(1 + N / Math.max(1, df[i])) * (t.exact ? 1.5 : 1));
  // a plain word no page holds ("figures", "saw") must not outweigh what the pages do hold; a
  // figure or a name no page holds must: then the detail is not here, and no line pretends it is
  const known = w.filter((x, i) => df[i] > 0);
  const usual = known.length ? known.reduce((a, x) => a + x, 0) / known.length : 0;
  terms.forEach((t, i) => { if (!t.exact && !df[i]) w[i] = Math.min(w[i], usual / 2); });
  const total = w.reduce((a, x) => a + x, 0);
  const rareMax = Math.max(RARE_MIN, Math.floor(N * RARE_SHARE));
  const rare = terms.map((t, i) => t.exact && (t.kind === 'phrase' || df[i] <= rareMax));
  // the pages worth reading line by line: those with the best single line, by the cheap test
  const read = cand.filter((c) => c.bits.length > 1 || rare[c.bits[0]]);
  // a question for no detail keeps the prompt it had, so its sentences are not read
  const across = wordsMin === 2 || rare.some((r, i) => r && df[i] > 0);
  for (const c of read) {
    const by = [];
    const held = across && c.p.original === true ? [] : null;   // [n, the terms on line n]
    const { rows, cuts } = c.p.original === true ? cutsOf(c) : { rows: c.body.split('\n'), cuts: null };
    const near = rowsNear(c.body, rows, cuts, c.bits.map((i) => terms[i]));
    rows.forEach((row, n) => {
      if (near && !near[n]) return;
      const line = held ? wholeRow(rows, n, cuts, gap, lineMax) : row;
      let x = 0;
      const on = [];
      for (const i of c.bits) if (mayHold(line, terms[i])) { x += w[i]; on.push(i); }
      if (x > 0) { by.push({ n, x }); if (held) held.push([n, on]); }
    });
    by.sort((a, b) => b.x - a.x || a.n - b.n);
    c.w = by.length ? by[0].x : 0;
    c.spans = held ? spansOf(rows, held, w, cuts) : [];
    c.cuts = cuts;
    c.lines = new Set(by.slice(0, READ_LINES_MAX).map((l) => l.n));
  }
  read.sort((a, b) => b.w - a.w || (a.p.path < b.p.path ? -1 : a.p.path > b.p.path ? 1 : 0));
  // the pages read for their lines stay the same ones; beyond them, originals that have a sentence
  const beyond = read.splice(READ_PAGES_MAX).filter((c) => c.spans.length).sort((a, b) => b.spans[0].x - a.spans[0].x);
  read.push(...beyond.slice(0, READ_SPANS_MAX));
  const hits = [];
  let passed = 0;
  for (const { p, bits, lines, spans, cuts } of read) {
    const mine = bits.map((i) => terms[i]);
    const h1 = p.content.includes('#') ? /^#\s+(.+)$/m.exec(p.content) : null;
    const title = matchLine(foldText(`${h1 ? h1[1] : ''} ${p.path.split('/').pop().replace(/\.md$/, '').replace(/-/g, ' ')}`), mine).got;
    const best = [];
    const text = searchable(p.content);
    const joined = [];
    if (spans.length) {
      const rows = text.split('\n');
      const once = new Set(spans.flatMap(({ from, to }) => sentencesAcross(rows.slice(from, to + 1), gap)).filter((t) => t.length <= lineMax));
      // a part of a longer sentence that is there too says nothing more
      for (const t of once) if (![...once].some((o) => o !== t && o.includes(t))) joined.push({ text: t, own: t, link: false, section: '', joined: true });
    }
    const rows = cuts && text.split('\n');
    const whole = (n) => wholeRow(rows, n, cuts, gap, lineMax);
    // a question for no detail finds the lines it found before; only what is shown of them is whole
    const read = rows && across ? rows.map((row, n) => (lines.has(n) ? whole(n) : row)).join('\n') : text;
    for (const l of [...linesOf(read, (n) => lines.has(n)), ...joined]) {
      const { got, at } = matchLine(foldText(l.text), mine);
      if (at < 0) continue;
      // a link's target: its words count where the line is a sentence, its figures never
      if (l.own !== l.text) { const own = matchLine(foldText(l.own), mine).got; got.forEach((g, k) => { if (l.link || mine[k].hard) got[k] = own[k]; }); if (!got.some((g) => g > 0)) continue; }
      const under = l.section ? matchLine(foldText(l.section), mine).got : got;
      let line = 0; let named = 0; let words = 0; let about = 0; let hasRare = false;
      got.forEach((g, k) => {
        const i = bits[k];
        if (g > 0) { line += g * w[i]; words++; if (rare[i] && g === 1) hasRare = true; } else if (Math.max(title[k], under[k]) > 0) { named += Math.max(title[k], under[k]) * w[i] * NAMED_SHARE; about++; }
      });
      const figure = holdsFigure(l.own);
      if (!hasRare && !(words + about >= wordsMin && figure && line + named >= total * WORDS_SHARE)) continue;
      let said = shown(l, at, lineMax);
      if (rows && !across && l.text.length <= LONG_LINE && whole(l.n) !== rows[l.n]) { const text = readable(whole(l.n)); said = windowOf(text, Math.max(0, matchLine(foldText(text), mine).at), lineMax); }
      best.push({ path: p.path, line: said, section: l.section, original: p.original === true, figure, words, score: line + named + (figure ? total * 0.1 : 0), ...(l.joined ? { joined: true } : {}) });
    }
    best.sort((a, b) => b.score - a.score);
    // one sentence a page, beside its lines and only when it holds more than each of them; a line that stands whole in it is not said twice
    const top = best.find((h) => h.joined);
    // two lines of one cut figure are the same text, or one holds the other: said once
    const own = best.filter((h, i) => !h.joined && !(cuts && best.some((o, k) => !o.joined && k !== i && o.line.includes(h.line) && (o.line !== h.line || k < i))));
    const sentence = top && !(own.length && own[0].score >= top.score - 1e-9) ? top : null;
    const rest = sentence ? own.filter((h) => !sentence.line.includes(h.line)) : own;
    passed += rest.length + (sentence ? 1 : 0);
    hits.push(...(sentence ? [sentence] : []), ...rest.slice(0, perPage));
  }
  // equal lines keep the page order above, a page's own line before one of an original
  hits.sort((a, b) => b.score - a.score || Number(a.original) - Number(b.original));
  // a line is measured against the best line, so a sentence never pushes it out
  const bar = (joined) => (hits.find((h) => joined || !h.joined) || { score: 0 }).score * NEAR_BEST;
  const bars = [bar(false), bar(true)];
  const kept = hits.filter((h, i) => h.score >= bars[h.joined ? 1 : 0] && hits.findIndex((x) => x.path === h.path && x.line === h.line) === i).slice(0, Math.max(0, max)).map(({ joined, ...h }) => h);
  return { hits: kept, more: passed - kept.length, absent: terms.filter((t, i) => t.exact && (t.hard || t.kind === 'phrase') && !df[i] && !mayStand(t, list)).map((t) => t.raw).slice(0, ABSENT_MAX) };
}

// ── Is it certain that a detail stands nowhere? ──────────────────────────
// Looser than the look-up on purpose: asked only for a detail the look-up found nowhere, and any
// doubt keeps "it is on no page" unsaid. It never finds a line.
const TENS = ['', 'teen|najst|zehn', 'twent|dvajset|zwanzig', 'thirt|trideset|dreissig', 'fort|stirideset|vierzig', 'fift|petdeset|funfzig', 'sixt|sestdeset|sechzig', 'sevent|sedemdeset|siebzig', 'eight[iy]|osemdeset|achtzig', 'ninet|devetdeset|neunzig'];
// How a month may begin, in the Latin languages too.
const MONTH_START = ['jan|ene|gen', 'fe[bv]', 'mar', 'a[pbv]r', 'ma[iyjg]', 'ju[in]|giu', 'jul|juil|lug', 'a[uv]g|ago|aou', 'se[pt]', 'o[ckt]t|out', 'nov', 'de[czs]|dic'];
const DOUBT = /.?/;
/** Where a figure may stand after all: without its percent sign or scale (a table's header has them), in words, as a short year. */
function looseFigure(t) {
  const keys = [];
  const words = [];
  for (const key of t.keys) {
    const v = key.replace('%', '');
    if (!/^\d+(?:\.\d+)?$/.test(v)) { keys.push(v); continue; }
    let n = Number(v);
    for (const by of [1, 1e3, 1e6, 1e9]) if (by === 1 || plain(n / by).length <= 7) keys.push(by === 1 ? v : plain(n / by));
    if (/^(?:19|20)\d\d$/.test(v)) words.push(`['’/.–-]${v.slice(2)}(?!\\d)`);
    while (n >= 1000) n /= 1000;
    const lead = Number(plain(n).replace('.', '').replace(/^0+|0+$/g, ''));
    // a small or round number may be written as a word, in any language
    if (lead <= 12 || (n < 13 && /\.(?:25|5|75)$/.test(plain(n)))) return DOUBT;
    if (lead < 100) words.push(TENS[Math.floor(lead / 10)]);
  }
  return new RegExp([formsOf({ kind: 'number', keys }).source, ...words].join('|'), 'u');
}
const looseDate = ({ y, m, d }) => {
  const yy = `(?:${y || '\\d{4}'}|${y ? two(y % 100) : '\\d\\d'})(?!\\d)`;
  return [new RegExp(`(?<![a-z])(?:${MONTH_START[m - 1]})|${y || '\\d{4}'}[-./]\\s?0?${m}(?!\\d)|(?<!\\d)0?${m}[-./]\\s?(?:\\d{1,2}[-./]\\s?)?${yy}`),
    new RegExp([...(y ? [`(?<!\\d)${y}(?!\\d)`, `['’/.-]\\s?${two(y % 100)}(?!\\d)`] : []), ...(d ? [`(?<!\\d)0?${d}(?!\\d)`] : [])].join('|'))];
};
/** A word whatever its ending: "ljubljani" → "ljublj…". */
const looseWord = (w) => (w.length < 4 ? w : w.slice(0, Math.max(3, w.length - 3)));
/** The patterns that, all found on one page, leave a doubt whether the term stands there: a list of such lists. */
function doubtsOf(t) {
  if (t.kind === 'date') return t.dates.map(looseDate);
  if (t.kind === 'number') return [[looseFigure(t)]];
  const chunks = foldText(t.raw).match(/\d+(?:[.,]\d+)*|[a-z\u00c0-\u1fff\u2c00-\ud7ff]+/g) || [];
  // a name or an identifier with its number: both on one page, in whatever order
  if (chunks.some((c) => /\d/.test(c))) return [chunks.map((c) => (!/^\d/.test(c) ? new RegExp(esc(looseWord(c))) : /^0\d/.test(c) ? new RegExp(`(?<!\\d)${esc(c)}(?!\\d)`) : looseFigure({ keys: valuesOf(c, { whole: true }) })))];
  return [[new RegExp(chunks.map((c) => esc(looseWord(c))).join('[a-z\\u00c0-\\u1fff\\u2c00-\\ud7ff]{0,7}[^a-z0-9\\u00c0-\\u1fff\\u2c00-\\ud7ff]{1,12}'))]];
}
function mayStand(t, pages) {
  const doubts = doubtsOf(t);
  return pages.some((p) => {
    const whole = `${p.path} ${p.also ? foldText(p.also) : ''}\n${typeof p.lower === 'string' ? p.lower : foldText(p.content)}`;
    const text = (whole.includes('\u00ad') ? whole.replace(/\u00ad\s*\n\s*/g, '') : whole).replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '');
    const all = text + acrossBreaks(text);
    return doubts.some((each) => each.every((re) => re.test(all)));
  });
}
/** What stands on both sides of every line end (a page's end too) where a figure or a hyphened word may be cut, put together in each way it may be read. */
function acrossBreaks(text) {
  let out = '';
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) {
    let a = i;
    while (a > 0 && (text[a - 1] === ' ' || text[a - 1] === '\r')) a--;
    const last = a > 0 ? text.charCodeAt(a - 1) : 0;
    if (!kindOf(last) && last !== 44 && last !== 46) continue;            // a digit, a hyphen, "," or "."
    let b = i + 1;
    while (b < text.length && (text.charCodeAt(b) <= 32 || text[b] === '>')) b++;
    if (kindOf(last) !== 2 && kindOf(text.charCodeAt(b)) !== 1) continue;
    const before = text.slice(Math.max(0, a - 60), a);
    const after = text.slice(b, b + 60);
    if (/\d[.,]?$/.test(before) ? /^\d/.test(after) : HYPHENED.test(before)) out += `\n${before}${after}\n${before} ${after}`;
    if (HYPHENED.test(before)) out += `\n${before}${after}\n${before.slice(0, -1)}${after}`;
  }
  return out;
}

// ── One page (search results on the computer and on the phone) ───────────
const TITLED_SHARE = 0.25;
/**
 * The excerpt of a search result: the page's line that holds the most of the
 * query, weighed by the page's own text alone (a word on every line of it says
 * little), so the computer and the phone return the same characters. A link's
 * target does not choose the line, and a heading or a line of links gives way to a
 * line that says something. A page matched by its name or tags only gives its opening.
 */
export function excerptFor(body, query, max) {
  const text = String(body === null || body === undefined ? '' : body);
  const lower = foldText(text);
  const terms = termsOnce(query).filter((t) => mayHold(lower, t));
  const opening = (from) => from.slice(0, max).replace(/\s+/g, ' ').trim();
  if (!terms.length) return opening(text);
  const lines = text.split('\n');
  const grade = (all) => all.split('\n').map((line, i) => ({ i, line, got: terms.map((t) => gradeOf(line, t)) }));
  const holds = (x) => x.got.some((g) => g > 0);
  // a link's target does not choose the line, unless nothing else on the page holds a word of the query
  let own = true;
  let rough = grade(withoutTargets(lower));
  if (!rough.some(holds)) { own = false; rough = grade(lower); }
  const first = rough.find((x) => /^#\s/.test(x.line));
  // every line of a page is about its title: a word of the title says little about WHICH line
  const weight = weightsOf(rough, terms).map((w, k) => (first && first.got[k] ? w * TITLED_SHARE : w));
  const scoreOf = (got, line) => got.reduce((a, g, k) => a + g * weight[k], 0) * (/\d/.test(line) ? 1.15 : 1);
  // a heading or a line of links comes after every line that says something itself
  const isHeading = (i) => /^#{1,6}\s/.test(lines[i]);
  const ranked = rough.filter(holds).map((x) => ({ i: x.i, s: scoreOf(x.got, x.line), says: !isHeading(x.i) && !isLinkLine(lines[x.i]) })).sort((a, b) => b.says - a.says || b.s - a.s || a.i - b.i);
  // only the line that is shown is made readable (the phone has 10 ms for a search); a bare list of links is not one
  for (const { i } of ranked.slice(0, CLOSE_LINES)) {
    if (isHeading(i)) return opening(lines.slice(i).join('\n'));   // with what stands under it
    let best = null;
    for (const l of linesOf(text, (k) => k === i)) {
      const folded = foldText(own ? l.own : l.text);
      const got = terms.map((t) => gradeOf(folded, t));
      const x = scoreOf(got, folded);
      const shownAs = foldText(l.text);
      if (x > (best ? best.x : 0) + 1e-9) best = { x, l, at: Math.min(...terms.filter((t, k) => got[k] > 0).map((t) => placeOf(shownAs, t))) };
    }
    if (best) return shown(best.l, best.at, max);
  }
  return opening(text);
}
const CLOSE_LINES = 5;
let once = { q: null, terms: [] };
/** One search asks for many excerpts of the same query. */
function termsOnce(query) {
  if (once.q !== query) once = { q: query, terms: questionTerms(query) };
  return once.terms;
}
function weightsOf(seen, terms) {
  return terms.map((t, i) => Math.log(1 + seen.length / Math.max(1, seen.filter((m) => m.got[i] > 0).length)) * (t.kind === 'word' || t.kind === 'name' ? 1 : 2));
}

// ── A claim of an answer, back to the page (the reader) ──────────────────
/**
 * Which of `texts` (the page's blocks as shown) states what `claim` (the words
 * before a citation) says: it holds one of the claim's own figures, dates or
 * identifiers, and the most of its words. -1 when the claim has no such detail
 * or no text holds one: a line nobody can point to is not pointed at.
 */
export function blockFor(claim, texts) {
  const terms = questionTerms(claim);
  if (!terms.some((t) => t.hard)) return -1;
  const seen = (Array.isArray(texts) ? texts : []).map((t) => matchLine(foldText(t), terms));
  const weight = weightsOf(seen, terms);
  let best = -1;
  let top = 0;
  seen.forEach((m, k) => {
    if (!m.got.some((g, i) => g === 1 && terms[i].hard)) return;
    // a bare figure ("5") is not enough: one more of the claim's words, unless the claim is that figure
    if (terms.length > 1 && m.got.filter((g) => g > 0).length < 2) return;
    const s = m.got.reduce((a, g, i) => a + g * weight[i], 0);
    if (s > top + 1e-9) { best = k; top = s; }
  });
  return best;
}

// ── Every detail of a text (what an agent's pages left out) ──────────────
/** foldText with, for every folded character, its place in the text as written. */
function foldPlaces(text) {
  const same = foldText(text);
  // every character folded in its place (the usual line): the places are the numbers themselves
  if (same.length === text.length && text.search(MARKS) < 0 && text.search(RAISED) < 0) return { folded: same, at: null };
  let out = '';
  const at = [];
  let i = 0;
  for (const ch of text) { const f = foldText(ch); for (let k = 0; k < f.length; k++) at.push(i); out += f; i += ch.length; }
  at.push(text.length);
  return { folded: out, at };
}
const NAMED = /(?<![a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff])\p{Lu}[a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff'’-]*(?: \p{Lu}[a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff'’-]*)*/gu;
const CODE = /`([^`]{2,80})`/g;
const SNAKE = /(?<![a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff_])[a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff]+(?:[._][a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff]+)*_[a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff]+(?:[._][a-zA-Z0-9\u00c0-\u1fff\u2c00-\ud7ff]+)*/gu;
const idKey = (t) => t.replace(/^v(?=\d)/, '').replace(/[-_\s]+/g, '-');

/**
 * Every detail of `text` in reading order:
 *   [{ kind: 'date'|'figure'|'identifier'|'name', raw, keys, line, index }]
 * `raw` as written; `keys` its normalised values (two when it can be read two
 * ways: "1.000"); `line` the whole line it stands on, `index` its place in the
 * text. An identifier is a word that joins letters and digits ("gpt-5.6"), a
 * word with an underscore, or what stands between backticks. A name is one or more capitalised words that do not merely open a
 * sentence. The text is read as it is (no Markdown taken out).
 */
export function extractDetails(text) {
  const out = [];
  let from = 0;
  for (const line of String(text === null || text === undefined ? '' : text).split('\n')) {
    const { folded, at } = foldPlaces(line);
    let rest = folded;
    const add = (kind, keys, a, b) => {
      let start = at ? at[a] : a;
      let end = (at ? at[b - 1] : b - 1) + 1;
      while (start < end && line[start] === ' ') start++;
      while (end > start && line[end - 1] === ' ') end--;
      out.push({ kind, raw: line.slice(start, end), keys, line, index: from + start });
      rest = rest.slice(0, a) + ' '.repeat(b - a) + rest.slice(b);
    };
    for (const m of folded.matchAll(JOINED)) if (/\d/.test(m[0]) && /^(?!v\d)\D/.test(m[0]) && !MONTH_OF.has(m[0].split(/[-./]/)[0])) add('identifier', [idKey(m[0])], m.index, m.index + m[0].length);
    // what stands in backticks, and snake_case: named whole, their figures still read on their own
    const coded = [];
    const code = (raw, a) => {
      const key = idKey(foldText(raw).trim());
      if (!/\p{L}/u.test(key) || coded.some(([x, y]) => a < y && a + raw.length > x) || out.some((d) => d.index === from + a && d.keys[0] === key)) return;
      coded.push([a, a + raw.length]);
      out.push({ kind: 'identifier', raw, keys: [key], line, index: from + a });
    };
    for (const m of line.matchAll(CODE)) code(m[1], m.index + 1);
    for (const m of line.matchAll(SNAKE)) code(m[0], m.index);
    const dated = [];
    for (const f of figuresOf(rest, true)) {
      if (dated.some(([a, b]) => f.at < b && f.end > a)) continue;     // the number inside a day without a year
      if (f.kind === 'date') dated.push([f.at, f.end]);
      add(f.kind === 'date' ? 'date' : 'figure', f.keys, f.at, f.end);
    }
    for (const m of line.matchAll(NAMED)) {
      const opens = /(?:^|[.!?:|]\s+|^\s*(?:[-*+#>]+|\d{1,3}[.)])\s+)$/.test(line.slice(0, m.index));
      if (opens && !m[0].includes(' ') && !/^[\p{Lu}\p{N}-]{2,}$/u.test(m[0])) continue;
      const key = foldText(m[0]);
      if (/\d/.test(key) || MONTH_OF.has(key) || STOP.has(key)) continue;
      out.push({ kind: 'name', raw: m[0], keys: [key], line, index: from + m.index });
    }
    from += line.length + 1;
  }
  return out.sort((a, b) => a.index - b.index);
}

/**
 * The details of `text` that stand on none of `pages` (their texts), in any
 * written form: a page's "2026-11-08" answers "8 November 2026" and "November
 * 2026". Whole values only: a page's "1 234" does not answer "234", nor the other
 * way round. Each distinct detail once, where it first stands.
 */
export function detailsMissingFrom(text, pages) {
  const held = new Set();
  let all = '';
  for (const p of Array.isArray(pages) ? pages : []) {
    const folded = foldText(p);
    all += `\n${folded}`;
    for (const line of folded.split('\n')) {
      for (const f of figuresOf(line, false, true)) for (const k of f.keys) held.add(k);
    }
  }
  const seen = new Set();
  return extractDetails(text).filter((d) => {
    const id = `${d.kind}:${d.keys.join('|')}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return d.kind === 'name' || d.kind === 'identifier' ? !spelled(d.keys[0]).test(all) : !d.keys.some((k) => held.has(k));
  });
}
