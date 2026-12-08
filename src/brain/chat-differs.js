/**
 * src/brain/chat-differs.js — VALUES THAT DIFFER across the pages a planned
 * answer reads (fix round R2, 2026-12-08). Pure (no file, no network); never
 * writes stdout.
 *
 * WHY. Measured on the live evaluation (31 questions, a real 3,500-page
 * domain): pages that were READ disagreed — "367 commits" vs "~400", "17 read
 * + 7 write" vs "14 + 10", "by 2030" vs "by 2026" for one projection — and the
 * answer said they agree, or picked one, with a rule in its prompt telling it
 * not to (C2, C3, F4 hard fails). The rule alone works one time in four. So
 * the CODE finds the differing values in the text it sends and hands them to
 * the answer as a short list, each with its page; the answer's rule then says
 * to report each with its source.
 *
 *   findDiffering(pages, question, { titleOf, max }) → [{ label, kind, values: [{ text, paths, quote }] }]
 *   differsBlock(groups) → '' | the block the planned prompt carries after the pages
 *
 * PRECISE BEFORE COMPLETE. A value is a number with the word it counts
 * ("367 commits", "commits: 367", "seventeen that read", "60–80% accuracy",
 * "nearly 1,000 TWh"); two values are about the SAME quantity only when
 *   - their words match (the noun after the number, else the label before it;
 *     with its unit: %, a currency),
 *   - their lines share a word of the QUESTION that is not that noun (for a
 *     compare or a figures question: any content word; otherwise only a
 *     proper name, a version or an acronym of the question) — through the line
 *     itself or the page's title, and when only titles carry it on both sides
 *     the two lines must also share two other content words,
 *   - and they are not a time series: two different values each tied to a
 *     different year ("176 TWh in 2023", "1,000 TWh by 2030") differ by design.
 * The same value tied to two different target years IS a difference ("1,000
 * TWh by 2030" vs "by 2026"). Version numbers, article and generation numbers,
 * days of a month, years, "N of M" and identifiers ("GPT-3", "R2", "2024a")
 * are never values.
 */
import { tokenize } from './sharedbrain-delta.js';

export const DIFFERS_MAX_GROUPS = 4;
export const DIFFERS_MAX_VALUES = 4;
const QUOTE_MAX = 110;

export const DIFFERS_HEADER = '[Values that differ across the pages above — found by the app in the text sent; check each in its page]';
export const DIFFERS_RULE = '- The app lists values that differ across these pages (after the pages). For each one that bears on the question, give EVERY value with its own source and say that your pages differ on it — never say the pages agree on it and never pick one. If the pages show the values are about different times or different things, say which.';

// "changed" alone is not a comparison ("what changed in it?"); "do they agree", "disagree", "contradict" are.
const COMPARE_RE = /\b(?:agree|agrees|agreement|disagree\w*|differ\w*|consisten\w*|inconsisten\w*|contradict\w*|conflict\w*|same|match\w*|compare\w*|versus|vs)\b/i;
const FACT_RE = /\b(?:how (?:many|much|long|fast|big|often|large)|figures?|numbers?|statistics?|stats|costs?|price[sd]?|counts?|split|metrics?)\b/i;
/** Does the question compare sources, or ask for figures? */
export function isCompareAsk(text) { return COMPARE_RE.test(String(text || '')); }
export function isFactAsk(text) { return FACT_RE.test(String(text || '')); }

// Words of a question that never anchor two lines to one subject.
const GENERIC = new Set(('article articles note notes page pages wiki brain writing written write wrote '
  + 'cite cited mention mentioned say said number numbers figure figures agree agrees disagree differ different '
  + 'across everything anything something thing things ai many much often latest newest new old how what which '
  + 'when where who why does did do have has had my me mine your you yes no really change changed changes same '
  + 'compare position seem seems use used using split count counts statistics stats metric metrics').split(' '));

// Words after a number that are not what it counts ("80% might as well be 0%").
const NOT_A_NOUN = new Set(('might may can could would should will be is are was were has have had do does did get got '
  + 'than then so also only just still even like as if when while because since but yet not no well found').split(' '));
const STOP_AFTER = new Set(('that which the a an of in on for to per each more than are were is was and or with by its their his '
  + 'her our my your over about some all those these total roughly approximately nearly around almost at as from into '
  + 'across between within without during via through under after before against among inside outside toward towards until versus vs').split(' '));

const WORD_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
const MONTH_RE = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/i;
const MONTH_BEFORE_RE = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*$/i;
const ID_WORD_BEFORE_RE = /(?:^|\s)(?:v|version|versions|article|art\.?|chapter|part|step|phase|level|no\.?|number|gen|generation|series|issue|vol\.?|volume|page|pp?\.?|section|figure|table|top|rank|tier|day|week)\s*$/i;

const NUM = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
const APPROX = String.raw`(?:~|≈|about|around|roughly|approximately|approx\.?|nearly|almost|some|over|more than|at least|up to|under|less than|close to)`;
const CUR = String.raw`(?:\$|€|£|EUR\s?|USD\s?|GBP\s?)`;
const MULT = String.raw`(?:k|K|M|bn|million|billion|thousand)`;
// approx? currency? number (range)? multiplier? plus? percent?
const VALUE_RE = new RegExp(String.raw`(?<approx>${APPROX}\s*)?(?<cur>${CUR})?(?<n1>${NUM})(?:\s?(?<m1>${MULT})\b)?(?:\s*(?:–|—|-|to)\s*(?<cur2>${CUR})?(?<n2>${NUM})(?:\s?(?<m2>${MULT})\b)?)?(?<plus>\+)?(?<pct>\s?%|\s?percent\b)?`, 'gi');
const MULT_OF = { k: 1e3, K: 1e3, thousand: 1e3, M: 1e6, million: 1e6, bn: 1e9, billion: 1e9 };

const parseNum = (s) => (Object.prototype.hasOwnProperty.call(WORD_NUM, String(s).toLowerCase()) ? WORD_NUM[String(s).toLowerCase()] : Number(String(s).replace(/,/g, '')));
const singular = (w) => (w.length > 3 && /ies$/.test(w) ? w.slice(0, -3) + 'y' : w.length > 3 && /[^su]s$/.test(w) ? w.slice(0, -1) : w);
const normWord = (w) => singular(String(w).toLowerCase().replace(/[^a-z0-9À-ɏ-]/g, '').replace(/^-+|-+$/g, ''));
const curOf = (c) => (!c ? '' : /\$|USD/i.test(c) ? '$' : /€|EUR/i.test(c) ? '€' : '£');

/** The clauses of a line: split on ';' and on sentence ends ('. ' before a capital). */
function clausesOf(line) {
  return line.split(/;\s+|\.\s+(?=[A-Z0-9"“(])/).map((c) => c.trim()).filter(Boolean);
}

// Any date in a clause ("on 30 September 2026", "as of 26 Sep 2026", "2026-09-30", "September 2026").
const CLAUSE_DATE_RE = /\b(?:\d{4}-\d{2}(?:-\d{2})?|(?:\d{1,2}\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(?:\d{1,2},?\s+)?\d{4})\b/i;
function clauseDateOf(clause) { const m = CLAUSE_DATE_RE.exec(clause); return m ? m[0].toLowerCase().replace(/\s+/g, ' ') : null; }

/** A target year in a clause: "by 2030", "until 2028", "in 2026" → '2030'; null when none. */
function targetYearOf(clause) {
  const m = /\b(?:by|until|till|before|through|in)\s+((?:19|20)\d{2})\b(?![-–]\d)/i.exec(clause);
  return m ? m[1] : null;
}

/** The label words just before position `i` in `clause` (back to punctuation other than ':'). */
function labelBefore(clause, i) {
  let before = clause.slice(0, i);
  const colon = /([A-Za-z][A-Za-z\s-]{0,40}):\s*$/.exec(before);
  if (colon) before = colon[1];
  else {
    const cut = Math.max(before.lastIndexOf(','), before.lastIndexOf('('), before.lastIndexOf(':'));
    if (cut >= 0) before = before.slice(cut + 1);
  }
  // a verb is never the label ("listed all 24", "past 60–80%"), unless it names the figure ("commits: 367")
  const words = before.split(/\s+/).map(normWord).filter((w) => w && !STOP_AFTER.has(w) && !NOT_A_NOUN.has(w) && !/^\d/.test(w)
    && !/^(past|beyond|reach|hit|of|up)$/.test(w));
  const nouns = words.filter((w) => !/(?:ed|ing)$/.test(w));
  if (nouns.length) return nouns[nouns.length - 1];
  return colon && words.length ? words[words.length - 1] : null;
}

/** The noun right after a value (≤ 2 stop words skipped, never across punctuation). */
function labelAfter(rest) {
  const m = /^[^,;:()\n.]*/.exec(rest);
  const words = (m ? m[0] : '').trim().split(/\s+/).filter(Boolean).slice(0, 4);
  let skipped = 0;
  for (const w of words) {
    const n = normWord(w);
    if (!n) continue;
    if (STOP_AFTER.has(n) || MODIFIERS.has(n)) { if (++skipped > 2) return null; continue; }
    if (/^\d/.test(n) || MONTH_RE.test(n) || NOT_A_NOUN.has(n)) return null;
    if (/^[A-Z][a-z]/.test(w) && !UNIT_WORDS.has(n)) return null;   // a name ("24 Antigravity"), not what is counted
    // a compound's head noun: "300+ agent sessions" counts sessions, "400 AI agents significantly…" agents
    const i = words.indexOf(w);
    const nx = words[i + 1] ? normWord(words[i + 1]) : '';
    if (!skipped && nx && nx.length > 2 && /^[a-z]/.test(words[i + 1]) && !STOP_AFTER.has(nx) && !NOT_A_NOUN.has(nx) && !MODIFIERS.has(nx) && !/(?:ly|ed|ing)$/.test(nx)) return nx;
    return n;
  }
  return null;
}
// Words between a number and what it counts ("400 AI agents", "808 merged pull requests").
const MODIFIERS = new Set(['ai', 'merged', 'new', 'active', 'parallel', 'separate', 'different', 'distinct', 'total']);
// Units spelt with a capital ("TWh", "MWh", "GB").
const UNIT_WORDS = new Set(['twh', 'mwh', 'kwh', 'gwh', 'wh', 'gb', 'mb', 'tb', 'kb', 'ms', 'usd', 'eur', 'gbp', 'pr', 'prs', 'cpu', 'gpu']);
// What is counted, but too generic to be ONE quantity across pages ("two days", "six releases", "three models").
const GENERIC_LABELS = new Set(('day week month year hour minute second time step part model release version domain page '
  + 'word character session run item thing way point people person case example option one percent human '
  // counts that move over time — compared only on the same date, never across pages
  + 'star fork follower user download impression subscriber view visitor like reply').split(' '));

/** Every value of one clause: { lo, hi, approx, plus, label, year, quote }. */
export function valuesOfClause(clause) {
  const out = [];
  const year = targetYearOf(clause);
  const date = clauseDateOf(clause);
  const tok = contentTokens(clause);
  VALUE_RE.lastIndex = 0;
  let m;
  while ((m = VALUE_RE.exec(clause)) !== null) {
    if (!m[0].trim()) { VALUE_RE.lastIndex++; continue; }
    const g = m.groups;
    const start = m.index + (g.approx ? g.approx.length : 0);
    const end = m.index + m[0].length;
    const prev = clause.slice(0, start);
    const next = clause.slice(end);
    const isWord = !/\d/.test(g.n1);
    // identifiers and versions: "GPT-3", "v3.80.0", "R2", "2024a", "4.5" after a name, "Article 12"
    if (/[A-Za-z0-9\-./_#]$/.test(prev) && !g.cur) continue;
    if (/^[A-Za-z0-9]/.test(next) && !g.pct && !/^\s/.test(next)) continue;
    if (/^\.\d/.test(next) || /^[-–/]\d/.test(next) && !g.n2) continue;
    if (ID_WORD_BEFORE_RE.test(prev)) continue;
    if (!g.cur && /(?:^|[\s(])[A-Z][A-Za-z]*[A-Za-z]\s+$/.test(prev) && !/(?:^|[\s(])(?:The|A|An|In|On|At|By|For|With|From|To|Of|And|Or|About|Over|Under|Up|Some|Nearly|Roughly|Around|Approximately|Almost|More|Less|Only|Just|All|Each|Every|Its|Their|Our|My|Your|His|Her)\s+$/.test(prev)) continue;   // "Haiku 4.5", "Sonnet 5", "Gen 2"
    if (MONTH_RE.test(next.trim()) || MONTH_BEFORE_RE.test(prev)) continue;                  // a day of a month
    if (/^\s*of\s+(?:\d|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(next)) continue;  // "8 of 8"
    if (/^:\d/.test(next)) continue;                                                       // a time
    if (/(?:→|->|=>)\s*$/.test(prev) || /^\s*(?:→|->|=>)/.test(next)) continue;              // a before → after pair
    if (/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:out\s+)?of\s+$/i.test(prev)) continue;   // the M of "N of M"
    if (isWord && !/^\s+(?:that|which|in|of|the)?\s*[a-z]/i.test(next)) continue;           // a number word must count something
    let lo = parseNum(g.n1);
    let hi = g.n2 ? parseNum(g.n2) : lo;
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) continue;
    // a bare year is never a value
    if (!g.cur && !g.pct && !g.m1 && /^(?:19|20)\d{2}$/.test(g.n1) && (!g.n2 || /^(?:19|20)\d{2}$/.test(g.n2))) continue;
    if (g.m1) lo *= MULT_OF[g.m1] || 1;
    if (g.m2) { hi *= MULT_OF[g.m2] || 1; if (!g.m1 && g.n2 && parseNum(g.n1) < parseNum(g.n2)) lo *= MULT_OF[g.m2] || 1; }
    else if (g.m1 && g.n2) hi *= MULT_OF[g.m1] || 1;
    if (hi < lo || hi === 0) continue;
    const unit = g.pct ? '%' : curOf(g.cur || g.cur2);
    const noun = labelAfter(next) || labelBefore(clause, m.index);
    if (!noun) continue;
    const label = unit ? `${unit} ${noun}` : noun;
    const qa = Math.max(0, m.index - 60);
    const quote = (qa > 0 ? '…' : '') + clause.slice(qa, qa + QUOTE_MAX).trim() + (clause.length > qa + QUOTE_MAX ? '…' : '');
    out.push({ lo, hi, approx: !!g.approx, plus: !!g.plus, label, noun, year, date, tok, quote, raw: m[0].trim() });
  }
  // "of those commits: Kilnora / Project-12 ~400; Glassmith 167; …" — a list of named items under one label
  return out;
}

/** "label: Name value; Name value" items (a header's noun, each item's own name). */
function listItemsOf(line) {
  const m = /^(.*?\b([A-Za-z]{3,})):\s+(.+)$/.exec(line);
  if (!m) return [];
  const items = m[3].split(/;\s+/).map((s) => s.replace(/\.\s*$/, '').trim());
  if (items.length < 2 || items.some((it) => it.includes(':'))) return [];
  const label = normWord(m[2]);
  if (!label || STOP_AFTER.has(label) || NOT_A_NOUN.has(label) || /(?:ed|ing)$/.test(label)) return [];
  const out = [];
  for (const it of items) {
    const im = new RegExp(String.raw`^(.{2,50}?)\s+(${APPROX}\s*)?(${NUM})(\+)?$`, 'i').exec(it);
    if (!im || /[→=<>]/.test(it) || !/[A-Za-z]{2,}/.test(im[1]) || new RegExp(`^${APPROX}$`, 'i').test(im[1].trim())) return [];
    const v = parseNum(im[3]);
    if (!Number.isFinite(v)) return [];
    out.push({ lo: v, hi: v, approx: !!im[2] || /~/.test(it), plus: !!im[4], label, noun: label, year: null, date: null, tok: contentTokens(im[1]), subject: im[1], quote: it.slice(0, QUOTE_MAX), raw: im[0] });
  }
  return out;
}

const contentTokens = (s) => new Set(tokenize(String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '')).map(singular).filter((t) => !/^\d+$/.test(t)));

/** The question's anchor words (see the header). */
export function anchorsOf(question) {
  const q = String(question || '');
  const wide = isCompareAsk(q) || isFactAsk(q);
  const out = new Set();
  const words = q.normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^A-Za-z0-9.+-]+/).filter(Boolean);
  words.forEach((w, i) => {
    const low = w.toLowerCase().replace(/^[.+-]+|[.+-]+$/g, '');
    const t = singular(low);
    if (!t || t.length < 2 || GENERIC.has(t) || GENERIC.has(low)) return;
    const proper = (i > 0 && /^[A-Z]/.test(w)) || /^[A-Z0-9]{2,}$/.test(w) || /\d/.test(w);
    if (wide ? !STOP_AFTER.has(t) && tokenize(t).length > 0 : proper) out.add(t);
  });
  return out;
}

/** The question's NAMED subjects: proper names (not the first word), acronyms, words with a digit. */
export function properAnchorsOf(question) {
  const out = new Set();
  String(question || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9.+-]+/).filter(Boolean).forEach((w, i) => {
    const low = w.toLowerCase().replace(/^[.+-]+|[.+-]+$/g, '');
    const t = singular(low);
    if (!t || t.length < 2 || GENERIC.has(t) || GENERIC.has(low)) return;
    if ((i > 0 && /^[A-Z]/.test(w)) || /^[A-Z0-9]{2,}$/.test(w) || /\d/.test(w)) out.add(t);
  });
  return out;
}

function sameValue(a, b) {
  const tol = (x, y) => Math.abs(x - y) <= 0.05 * Math.max(Math.abs(x), Math.abs(y));
  const eq = (x, y) => (a.approx || b.approx || a.plus || b.plus ? tol(x, y) : x === y);
  return eq(a.lo, b.lo) && eq(a.hi, b.hi);
}
const fmt = (n) => (Number.isInteger(n) ? n.toLocaleString('en-US') : String(n));
function valueText(v) { return v.raw.replace(/\s+/g, ' '); }

/**
 * The differing values across `pages` ([{ path, content }] — the text SENT).
 * `titleOf(path)` → a display title (else the path). Deterministic.
 */
export function findDiffering(pages, question, { titleOf = null, max = DIFFERS_MAX_GROUPS } = {}) {
  // WHEN (precision first): a compare question ("do they agree", "changed",
  // "disagree") gets every differing value; a figures question ("how many",
  // "what figures", "cost") only values whose word the question names, plus the
  // same value tied to different years; any other question none.
  const compare = isCompareAsk(question);
  const fact = isFactAsk(question);
  if (!compare && !fact) return [];
  const qWords = new Set(tokenize(String(question || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')).map(singular));
  const anchors = anchorsOf(question);
  if (!anchors.size) return [];
  const mentions = [];
  for (const p of Array.isArray(pages) ? pages : []) {
    if (!p || typeof p.path !== 'string' || typeof p.content !== 'string') continue;
    let body = p.content.replace(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '');
    const h1 = /^#\s+(.+)$/m.exec(body);
    const title = (typeof titleOf === 'function' && titleOf(p.path)) || (h1 ? h1[1] : p.path);
    const titleTok = contentTokens(`${title} ${p.path.split('/').pop().replace(/\.md$/, '').replace(/-/g, ' ')}`);
    let fence = false;
    body.split('\n').forEach((raw, li) => {
      if (/^\s*```/.test(raw)) { fence = !fence; return; }
      if (fence || /^\s*#/.test(raw) || !/\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/i.test(raw)) return;
      // a link's own words only when it has an alias ("[[x|Kilnora]]"); a bare slug ("…-key-facts-2026-12-04-84f5") is no text
      const line = raw.replace(/^\s*(?:[-*+]|\d{1,3}[.)])\s+/, '').replace(/\[\[([^\]|#\n]+)(?:[|#]([^\]]*))?\]\]/g, (x, a, al) => (al && al.trim() ? al : /\d/.test(a) ? ' ' : a.split('/').pop().replace(/-/g, ' '))).replace(/[*_`]/g, '');
      const items = listItemsOf(line);
      const vals = items.length ? items : clausesOf(line).flatMap((c) => valuesOfClause(c));
      for (const v of vals) mentions.push({ ...v, path: p.path, title, line: li, key: `${p.path}#${li}`, lineTok: v.tok, titleTok });
    });
  }
  // related: a shared anchor (not the label's own word), see the header
  const proper = properAnchorsOf(question);
  const related = (a, b, needProper = false) => {
    if (a.key === b.key) return false;
    const labelWords = new Set([a.noun, b.noun]);
    let viaLine = false; let viaAny = false;
    for (const t of (needProper ? proper : anchors)) {
      if (labelWords.has(t)) continue;
      const inA = a.lineTok.has(t) || a.titleTok.has(t);
      const inB = b.lineTok.has(t) || b.titleTok.has(t);
      if (!inA || !inB) continue;
      viaAny = true;
      if (a.lineTok.has(t) || b.lineTok.has(t)) viaLine = true;
    }
    if (!viaAny) return false;
    if (viaLine) return true;
    let shared = 0;
    for (const t of a.lineTok) if (b.lineTok.has(t) && !labelWords.has(t) && !anchors.has(t)) shared++;
    return shared >= 2;
  };
  const byKey = new Map();
  for (const m of mentions) { if (!byKey.has(m.key)) byKey.set(m.key, []); byKey.get(m.key).push(m); }
  const byLabel = new Map();
  for (const m of mentions) {
    if (GENERIC_LABELS.has(m.noun)) continue;
    if (!byLabel.has(m.label)) byLabel.set(m.label, []);
    byLabel.get(m.label).push(m);
  }
  const groups = [];
  for (const [label, list] of byLabel) {
    if (list.length < 2) continue;
    const asked = qWords.has(list[0].noun);
    const valuesAllowed = compare || asked;
    for (const kind of ['value', 'year']) {
    if (kind === 'value' && !valuesAllowed) continue;
    const pairs = [];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]; const b = list[j];
        // a value the question does not name is compared only within a NAMED subject ("Kilnora", "RAG", "MCP")
        if (!related(a, b, kind === 'value' && !asked)) continue;
        const same = sameValue(a, b);
        if (!same && a.year && b.year && a.year !== b.year) continue;      // a time series
        if (!same && a.date && b.date && a.date !== b.date) continue;      // a time series ("on 20 / 30 September")
        // two values on ONE page are usually two things ("29 facts" in one test, "64" in another): only across pages;
        // and a line that states BOTH values contrasts them ("48 to 72 developer-months versus about 2"): no conflict
        const contrasted = (x, y) => byKey.get(x.key).some((m) => m.label === label && sameValue(m, y));
        if (kind === 'value' && !same && a.path !== b.path && !contrasted(a, b) && !contrasted(b, a)) pairs.push({ a, b });
        else if (kind === 'year' && same && a.year && b.year && a.year !== b.year) pairs.push({ a, b });
      }
    }
    if (!pairs.length) continue;
    const inPairs = [];
    for (const p of pairs) for (const x of [p.a, p.b]) if (!inPairs.includes(x)) inPairs.push(x);
    // one entry per distinct value (per year, for a year difference), its pages and the first quote
    const values = [];
    for (const m of inPairs) {
      const v = values.find((x) => (kind === 'year' ? x.m.year === m.year : sameValue(x.m, m)));
      if (v) { if (!v.paths.includes(m.path)) v.paths.push(m.path); continue; }
      values.push({ m, paths: [m.path], quote: m.quote });
    }
    if (values.length < 2) continue;
    const pageCount = new Set(inPairs.map((m) => m.path)).size;
    groups.push({
      label, kind, pageCount, asked: qWords.has(list[0].noun),
      values: values.slice(0, DIFFERS_MAX_VALUES).map((v) => ({
        text: kind === 'year' ? `${valueText(v.m)} by ${v.m.year}` : valueText(v.m),
        paths: v.paths.slice(0, 3),
        titles: v.paths.slice(0, 3).map((pp) => (mentions.find((x) => x.path === pp) || {}).title || pp),
        quote: v.quote,
      })),
    });
    }
  }
  groups.sort((a, b) => (a.kind === 'year') - (b.kind === 'year') ? (a.kind === 'year' ? -1 : 1) : (b.asked - a.asked) || b.pageCount - a.pageCount || b.values.length - a.values.length || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
  return groups.slice(0, Math.max(0, max));
}

/** The block a planned prompt carries after its pages ('' when nothing differs). */
export function differsBlock(groups) {
  if (!Array.isArray(groups) || !groups.length) return '';
  const lines = groups.map((g) => {
    const what = g.kind === 'year' ? `${g.label} — the same value with different years` : g.label;
    return `- ${what}: ` + g.values.map((v) => `${v.text} in ${v.paths.map((p) => `[source: ${p}]`).join(' ')} ("${v.quote.replace(/"/g, "'")}")`).join(' · ');
  });
  return `${DIFFERS_HEADER}\n${lines.join('\n')}`;
}

export const __testing = { valuesOfClause, listItemsOf, sameValue, fmt };
