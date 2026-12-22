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
//   lookUp(pages, question, opts)      → { hits: [{ path, line, section, original, figure, words, score }], more }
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
  [new RegExp(`(?<![\\d.,])${DAY}\\s+(?:of\\s+)?${MONTH},?\\s+(\\d{4})(?!\\d)`, 'g'), (x) => ymd(x[3], MONTH_OF.get(x[2]), x[1])],
  [new RegExp(`\\b${MONTH}\\s+${DAY},?\\s+(\\d{4})(?!\\d)`, 'g'), (x) => ymd(x[3], MONTH_OF.get(x[1]), x[2])],
  // 8.11.2026 is day first; 8/11/2026 may be either, so it is both
  [new RegExp('(?<![\\d.])(\\d{1,2})\\.\\s?(\\d{1,2})\\.\\s?(\\d{4})(?!\\d)', 'g'), (x) => ymd(x[3], x[2], x[1])],
  [new RegExp('(?<![\\d/])(\\d{1,2})/(\\d{1,2})/(\\d{4})(?![\\d/])', 'g'), (x) => [...ymd(x[3], x[2], x[1]), ...ymd(x[3], x[1], x[2])]],
  [new RegExp(`\\b${MONTH}\\s+(\\d{4})(?!\\d)`, 'g'), (x) => ymd(x[2], MONTH_OF.get(x[1]), 0)],
  [new RegExp('(?<![\\d.-])(\\d{4})-(\\d{2})(?![\\d-])', 'g'), (x) => ymd(x[1], x[2], 0)],
  [new RegExp(`(?<![\\d.,])${DAY}\\s+(?:of\\s+)?${MONTH}(?![\\p{L}\\p{N}])`, 'gu'), (x) => ymd(0, MONTH_OF.get(x[2]), x[1])],
  [new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\p{L}\\p{N}%]|[.,]\\d)`, 'gu'), (x) => ymd(0, MONTH_OF.get(x[1]), x[2])],
];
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
const PERCENT = "%|percent\\b|per\\s+cent\\b|pct\\b|odstot\\p{L}*|prozent\\b";
const THOUSAND = 'thousand|tisoc';
const MILLION = 'million|mio|mln|milijon\\p{L}*';
const BILLION = 'billion|bn|mrd|milijard\\p{L}*';
const NUMBER = new RegExp('(?<![\\p{L}\\p{N}]|\\d[.,])v?([$€£¥]\\s?)?'
  + "(\\d{1,3}(?:[ ’']\\d{3}(?!\\d))+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)*)(?!\\d)"
  + `(?:\\s?(${PERCENT})`
  + `|\\s?(${THOUSAND}|${MILLION}|${BILLION})(?![\\p{L}\\p{N}])`
  + '|(k|m|b)(?![\\p{L}\\p{N}])'
  + '|\\s?(eur|usd|gbp|chf|€|\\$|£|ms|s|sec|seconds?|kg|g|mg|mm|cm|ghz|mhz|x|×)(?![\\p{L}\\p{N}]))?', 'gu');
const TIMES = [[/^(?:thousand|tisoc|k)$/, 1e3], [/^(?:million|mio|mln|milijon.*|m)$/, 1e6], [/^(?:billion|mrd|bn|milijard.*|b)$/, 1e9]];
const plain = (v) => String(Number(v.toPrecision(12)));

/** Every value a written number may have, as digits with a point: ["1000", "1.000"] for "1.000". */
function valuesOf(raw, { small, commaDecimal }) {
  if (/[ ’']/.test(raw)) {
    const m = /^(\d+)(?:[.,](\d+))?$/.exec(raw.replace(/[ ’']/g, ''));
    const joined = m[2] ? `${m[1]}.${m[2]}` : m[1];
    // "1 000" is a thousand; "chapter 5 300 words" is not: its pieces count too
    return raw.includes(' ') ? [joined, ...raw.replace(/[.,]\d+$/, '').split(' ')] : [joined];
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
    return seps[0] === ',' ? parts : [raw];                // 1,2,3 is a list; 0.4.11 is a version
  }
  const decimal = `${parts[0]}.${parts[1]}`;
  if (!grouped) return [decimal];
  // ONE group of three: the unit or the line decides, else both readings match
  if (seps === '.') return small ? [decimal] : [parts.join(''), decimal];
  return small || commaDecimal ? [parts.join(''), decimal] : [parts.join('')];
}

/** The dates and numbers of one folded text: [{ kind, keys, at, end, date? }]. `asked`: a question's own. */
function figuresOf(folded, asked) {
  const out = [];
  if (!/\d/.test(folded)) return out;
  let text = folded;
  for (const [re, read] of DATE_FORMS) {
    text = text.replace(re, (...a) => {
      const k = a.findIndex((v) => typeof v === 'number');
      const at = a[k];
      const whole = a[0];
      const dates = read(a).filter(validDate);
      if (!dates.length) return whole;
      out.push({ kind: 'date', keys: [...new Set(dates.flatMap(asked ? askedDateKeys : heldDateKeys))], at, end: at + whole.length, dates });
      // a day without a year may be something else ("may 10"): its number stays readable
      return dates[0].y || asked ? ' '.repeat(whole.length) : whole;
    });
  }
  const commaDecimal = /\d,\d{1,2}(?![\d,])/.test(text) && !/\d\.\d{1,2}(?![\d.])/.test(text);
  for (const m of text.matchAll(NUMBER)) {
    const [whole, cur, raw, pct, word, letter, unit] = m;
    const measured = !!(cur || pct || word || letter || unit);
    const small = !!(pct || word || (unit && !/^(?:eur|usd|gbp|chf|€|\$|£)$/.test(unit)));
    // "3.10" and "3.1" are two versions, but "$3.10" and "$3.1" one price
    let keys = valuesOf(raw, { small, commaDecimal }).map((v) => (measured && /^\d+(?:\.\d+)?$/.test(v) ? plain(Number(v)) : v));
    const by = word || letter;
    if (by) {
      const f = TIMES.find(([re]) => re.test(by))[1];
      const big = keys.filter((v) => /^\d+(?:\.\d+)?$/.test(v)).map((v) => plain(Number(v) * f));
      keys = letter && letter !== 'k' && !cur ? [...big, ...keys] : big;       // "5m" may be five metres
    }
    if (pct) keys = keys.map((v) => `${v}%`);
    out.push({ kind: 'number', keys: [...new Set(keys)], at: m.index, end: m.index + whole.length });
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
const QUOTED = /["“„]([^"“”„]{3,60})["”“]|(?<![\p{L}\p{N}])'([^']{3,60})'(?![\p{L}\p{N}])/gu;
const NAME_VERSION = /(?<![\p{L}\p{N}])(\p{Lu}\p{Ll}+) \d+(?:\.\d+)*(?![\p{L}\p{N}%]|[.,]\d)/gu;
const JOINED = /[\p{L}\p{N}]+(?:[._/-][\p{L}\p{N}]+)*/gu;
const WORD = /[\p{L}\p{N}]+/gu;
/** "gpt-5.6", "GPT 5.6" and "gpt5.6" are one name; "gpt-5.6-sol" holds it, "gpt-5.61" does not; "v3.98.2" is "3.98.2". */
const spelled = (t) => new RegExp('(?<![\\p{L}\\p{N}]|\\d\\.)v?'
  + t.replace(/^v(?=\d)/, '').split(/[-_\s]+/).filter(Boolean).map(esc).join('[-_\\s]?')
  + 's?(?![\\p{L}\\p{N}]|\\.\\d)', 'u');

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
  for (const m of src.matchAll(QUOTED)) {
    const t = foldText(m[1] || m[2]).replace(/\s+/g, ' ').trim();
    if (t.length > 2) add(`p:${t}`, { kind: 'phrase', re: spelled(t), exact: true });
  }
  for (const m of src.matchAll(NAME_VERSION)) {
    const t = foldText(m[0]);
    if (!MONTH_OF.has(foldText(m[1])) && !STOP.has(foldText(m[1]))) add(`p:${t}`, { kind: 'phrase', re: spelled(t), exact: true, hard: true });
  }
  const names = new Set();   // the question's first word is a name only when it is all capitals
  [...src.matchAll(WORD)].forEach((m, i) => { if (/^[\p{Lu}\p{N}]{2,}$/u.test(m[0]) || (i > 0 && /^\p{Lu}/u.test(m[0]))) names.add(foldText(m[0])); });
  let rest = foldText(src);
  const blank = (at, end) => { rest = rest.slice(0, at) + ' '.repeat(end - at) + rest.slice(end); };
  const ids = (own) => {
    for (const m of [...rest.matchAll(JOINED)]) {
      if (m[0].length < 2 || !/\d/.test(m[0]) || (own && !/^(?!v\d)\p{L}/u.test(m[0]))) continue;
      blank(m.index, m.index + m[0].length);
      add(`i:${m[0]}`, { kind: 'id', re: spelled(m[0]), exact: true, hard: true });
    }
  };
  ids(true);                                               // "gpt-5.6" before its number is read alone
  for (const f of figuresOf(rest, true)) {
    blank(f.at, f.end);
    add(`${f.kind}:${f.keys.join('|')}`, { kind: f.kind, keys: f.keys, re: formsOf(f), exact: f.kind === 'date' || !/^\d$/.test(f.keys[0]), hard: true });
  }
  ids(false);
  for (const m of rest.matchAll(WORD)) {
    const w = m[0];
    if (w.length < 2 || STOP.has(w)) continue;
    const s = stem(w);
    // what a longer word must start with ("paginate" → "pagination", "story" → "stories")
    add(`w:${s}`, { kind: names.has(w) ? 'name' : 'word', stem: s, start: s.length > 4 && /[ey]$/.test(s) ? s.slice(0, -1) : s, exact: names.has(w) });
  }
  return out;
}

const isWordChar = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
/** Can this folded text hold the term? Never a false no; a word is held to a word's start. */
function mayHold(lower, t) {
  if (t.re) return t.re.test(lower);
  const p = t.start;
  for (let i = lower.indexOf(p); i !== -1; i = lower.indexOf(p, i + 1)) {
    if (i > 0 && isWordChar(lower[i - 1])) continue;
    if (p.length >= 4) return true;                      // a word's start is enough, as in search
    const e = i + p.length;
    if (!isWordChar(lower[e]) || (lower[e] === 's' && !isWordChar(lower[e + 1]))) return true;
  }
  return false;
}

/** How a line answers each term: 1 the term itself, 0.5 a longer word that starts with it, 0 not. `at` = where first, -1 nowhere. */
function matchLine(folded, terms) {
  const got = new Array(terms.length).fill(0);
  let at = -1;
  const mark = (i, v, where) => { got[i] = v; if (at < 0 || where < at) at = where; };
  let figs = null;
  let words = null;
  terms.forEach((t, i) => {
    if (!mayHold(folded, t)) return;
    if (t.keys) {
      figs = figs || figuresOf(folded, false);
      const f = figs.find((x) => x.keys.some((k) => t.keys.includes(k)));
      if (f) mark(i, 1, f.at);
    } else if (t.re) mark(i, 1, folded.search(t.re));
    else {
      words = words || [...folded.matchAll(WORD)].map((m) => ({ w: m[0], at: m.index }));
      const whole = words.find((x) => x.w === t.stem || stem(x.w) === t.stem);
      const start = whole || t.start.length < 4 ? null : words.find((x) => x.w.startsWith(t.start));
      if (whole) mark(i, 1, whole.at);
      else if (start) mark(i, 0.5, start.at);
    }
  });
  return { got, at };
}

// ── The lines of a page ──────────────────────────────────────────────────
const LINK_ONLY = /^\s*(?:[-*+]\s*)?(?:\[\[[^\]]+\]\][\s,;·]*)+$/;
const LONG_LINE = 400;
/** The line as a person reads it: list mark, heading marks, bold marks and link brackets out; every other character as written. */
function readable(line) {
  return line.replace(/^\s*(?:#{1,6}\s+|[-*+]\s+|>\s?)+/, '')
    .replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g, (m, a, b) => (b && b.trim() ? b.trim() : a.split('/').pop()))
    .replace(/\[([^\]\n]+)\]\([^)\n]*\)/g, '$1')
    .replace(/\*\*|__/g, '')
    // two spaces between digits are a gap between two numbers, never "1 000"
    .replace(/[ \t]+/g, (m, i, all) => (m.length > 1 && /\d/.test(all[i - 1] || '') && /\d/.test(all[i + m.length] || '') ? '  ' : ' ')).trim();
}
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

/** A page's lines: [{ text, section, head? }]: bookkeeping and bare link lists out, a very long line by its sentences, a table row with its header. */
function linesOf(content) {
  const out = [];
  let section = '';
  let head = null;
  for (const line of searchable(content).split(/\r?\n/)) {
    if (!line.trim()) { head = null; continue; }
    if (/^\s*\|/.test(line)) {
      if (/^[\s|:-]+$/.test(line)) continue;
      const text = readable(line);
      out.push(head === null ? { text, section } : { text, section, head });
      if (head === null) head = text;
      continue;
    }
    head = null;
    if (LINK_ONLY.test(line)) continue;
    const text = readable(line);
    if (!text) continue;
    if (text.length > LONG_LINE) for (const s of text.split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"“(])/u)) out.push({ text: s, section });
    else out.push({ text, section });
    if (/^#{1,6}\s/.test(line)) section = text;
  }
  return out;
}

/** At most `max` characters around `at`, cut at a space that is not inside a number ("1 000"), the cuts marked "…". */
function windowOf(text, at, max) {
  if (text.length <= max) return text;
  const cutAt = (i) => text[i] === ' ' && !(/\d/.test(text[i - 1] || '') && /\d/.test(text[i + 1] || ''));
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
const READ_PAGES_MAX = 150;

/**
 * The lines of `pages` ([{ path, content, lower?, original? }]) that
 * answer the question's details, best first, at most `perPage` a page and `max`
 * in all. A line is returned only when it holds
 *   - a rare exact term of the question (a figure, a date, an identifier, a
 *     quoted phrase, a proper name; rare = on at most 3 % of the pages, or 12), or
 *   - words that carry most of what the question asks (the page's own title
 *     counts in part) AND a figure of its own: two when the question asks for a
 *     figure in so many words or names one, else three. "Tell me about brine and miso" asks for
 *     no detail, and its prompt stays what it was.
 * Nothing that specific → no hits, and the caller's prompt stays what it was.
 *
 * TOO MANY LINES IS AS BAD AS NONE (a brain of 3,500 pages): the order is how much
 * of the question a line holds, a line that holds much less of it than the best one
 * is left out, and `more` counts the lines left out (at least that many exist).
 */
export function lookUp(pages, question, { max = 8, perPage = 2, lineMax = LOOK_LINE_MAX } = {}) {
  const terms = questionTerms(question);
  const list = (Array.isArray(pages) ? pages : []).filter((p) => p && typeof p.path === 'string' && typeof p.content === 'string');
  if (!list.length || !(terms.length > 1 || terms.some((t) => t.exact))) return { hits: [], more: 0 };
  const wordsMin = terms.some((t) => t.hard) || ASKS_FIGURE.test(foldText(question)) ? 2 : 3;
  const N = list.filter((p) => !p.original).length || list.length;
  const df = new Array(terms.length).fill(0);
  const cand = [];
  for (const p of list) {
    const body = searchable(typeof p.lower === 'string' ? p.lower : foldText(p.content));
    const bits = [];
    terms.forEach((t, i) => { if (mayHold(body, t)) { if (!p.original) df[i]++; bits.push(i); } });
    if (bits.length) cand.push({ p, bits });
  }
  const w = terms.map((t, i) => Math.log(1 + N / Math.max(1, df[i])) * (t.exact ? 1.5 : 1));
  const total = w.reduce((a, x) => a + x, 0);
  const rareMax = Math.max(RARE_MIN, Math.floor(N * RARE_SHARE));
  const rare = terms.map((t, i) => t.exact && (t.kind === 'phrase' || df[i] <= rareMax));
  for (const c of cand) c.w = c.bits.reduce((a, i) => a + w[i], 0);
  const read = cand.filter((c) => c.bits.length > 1 || rare[c.bits[0]])
    .sort((a, b) => b.w - a.w || (a.p.path < b.p.path ? -1 : a.p.path > b.p.path ? 1 : 0)).slice(0, READ_PAGES_MAX);
  const hits = [];
  let passed = 0;
  for (const { p, bits } of read) {
    const mine = bits.map((i) => terms[i]);
    const h1 = /^#\s+(.+)$/m.exec(p.content);
    const title = matchLine(foldText(`${h1 ? h1[1] : ''} ${p.path.split('/').pop().replace(/\.md$/, '').replace(/-/g, ' ')}`), mine).got;
    const best = [];
    for (const l of linesOf(p.content)) {
      const { got, at } = matchLine(foldText(l.text), mine);
      if (at < 0) continue;
      const under = l.section ? matchLine(foldText(l.section), mine).got : got;
      let line = 0; let named = 0; let words = 0; let hasRare = false;
      got.forEach((g, k) => {
        const i = bits[k];
        if (g > 0) { line += g * w[i]; words++; if (rare[i] && g === 1) hasRare = true; } else named += Math.max(title[k], under[k]) * w[i] * NAMED_SHARE;
      });
      const figure = holdsFigure(l.text);
      if (!hasRare && !(words >= wordsMin && figure && line + named >= total * WORDS_SHARE)) continue;
      best.push({ path: p.path, line: shown(l, at, lineMax), section: l.section, original: p.original === true, figure, words, score: line + named + (figure ? total * 0.1 : 0) });
    }
    passed += best.length;
    hits.push(...best.sort((a, b) => b.score - a.score).slice(0, perPage));
  }
  // equal lines keep the page order above, a page's own line before one of an original
  hits.sort((a, b) => b.score - a.score || Number(a.original) - Number(b.original));
  const kept = hits.filter((h, i) => h.score >= hits[0].score * NEAR_BEST && hits.findIndex((x) => x.path === h.path && x.line === h.line) === i).slice(0, Math.max(0, max));
  return { hits: kept, more: passed - kept.length };
}

// ── One page (search results on the computer and on the phone) ───────────
/**
 * The excerpt of a search result: the page's line that holds the most of the
 * query, weighed by the page's own text alone (a word on every line of it says
 * little), so the computer and the phone return the same characters. A page
 * matched by its name or tags only gives its opening.
 */
export function excerptFor(body, query, max) {
  const text = String(body === null || body === undefined ? '' : body);
  const lower = foldText(text);
  const terms = questionTerms(query).filter((t) => mayHold(lower, t));
  const lines = terms.length ? linesOf(text) : [];
  const seen = lines.map((l) => matchLine(foldText(l.text), terms));
  const weight = weightsOf(seen, terms);
  let best = -1;
  let top = 0;
  seen.forEach((m, k) => {
    if (m.at < 0) return;
    const s = m.got.reduce((a, g, i) => a + g * weight[i], 0) * (holdsFigure(lines[k].text) ? 1.15 : 1);
    if (s > top + 1e-9) { best = k; top = s; }
  });
  return best < 0 ? text.slice(0, max).replace(/\s+/g, ' ').trim() : shown(lines[best], seen[best].at, max);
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
  let out = '';
  const at = [];
  let i = 0;
  for (const ch of text) { const f = foldText(ch); for (let k = 0; k < f.length; k++) at.push(i); out += f; i += ch.length; }
  at.push(text.length);
  return { folded: out, at };
}
const NAMED = /(?<![\p{L}\p{N}])\p{Lu}[\p{L}\p{N}'’-]*(?: \p{Lu}[\p{L}\p{N}'’-]*)*/gu;
const idKey = (t) => t.replace(/^v(?=\d)/, '').replace(/[-_\s]+/g, '-');

/**
 * Every detail of `text` in reading order:
 *   [{ kind: 'date'|'figure'|'identifier'|'name', raw, keys, line, index }]
 * `raw` as written; `keys` its normalised values (two when it can be read two
 * ways: "1.000"); `line` the whole line it stands on, `index` its place in the
 * text. A name is one or more capitalised words that do not merely open a
 * sentence. The text is read as it is (no Markdown taken out).
 */
export function extractDetails(text) {
  const out = [];
  let from = 0;
  for (const line of String(text === null || text === undefined ? '' : text).split('\n')) {
    const { folded, at } = foldPlaces(line);
    let rest = folded;
    const add = (kind, keys, a, b) => {
      let start = at[a]; let end = at[b - 1] + 1;
      while (start < end && line[start] === ' ') start++;
      while (end > start && line[end - 1] === ' ') end--;
      out.push({ kind, raw: line.slice(start, end), keys, line, index: from + start });
      rest = rest.slice(0, a) + ' '.repeat(b - a) + rest.slice(b);
    };
    for (const m of folded.matchAll(JOINED)) if (/\d/.test(m[0]) && /^(?!v\d)\p{L}/u.test(m[0]) && !MONTH_OF.has(m[0].split(/[-./]/)[0])) add('identifier', [idKey(m[0])], m.index, m.index + m[0].length);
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
 * 2026". Each distinct detail once, where it first stands.
 */
export function detailsMissingFrom(text, pages) {
  const held = new Set();
  let all = '';
  for (const p of Array.isArray(pages) ? pages : []) {
    const folded = foldText(p);
    all += `\n${folded}`;
    for (const line of folded.split('\n')) {
      for (const f of figuresOf(line, false)) for (const k of f.keys) held.add(k);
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
