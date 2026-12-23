/**
 * shared/viz.js — THE VISUAL COMPONENTS (kit v2, phase 6 release 6.0;
 * owner decision P6-V5, 2026-12-01). The app's ONLY charts.
 *
 *   #  part             answers                                 data it takes
 *   1  healthRing       "mostly fine, a sliver needs me"        pages healthy · free repairs · your choice
 *   2  activityBars     rhythm and staleness                    a count per day/week (null = not known)
 *   3  stackBar         a whole in parts                        parts of a total (type triad, a budget, a share)
 *   4  stepsRail        "where am I"                            ≤ 5 ordered steps, each a state
 *   5  readinessGrid    harness × computer readiness            four checks per cell + the cell's state
 *   6  flowDiagram      how the brains connect                  nodes (brains, things) and what moves between them
 *
 * EVERY ONE IS A PURE FUNCTION FROM PLAIN DATA TO ACCESSIBLE MARKUP:
 *   · the picture is an <svg aria-hidden="true">, and the SAME FACTS are
 *     written out as text beside it — a list in the figure's <figcaption>
 *     (visually hidden unless `showText: true`), or, for the steps rail and
 *     the grid, words that are already in the markup. Every fact the picture
 *     shows is in that text (scripts/test-page-language.js §7 proves it per
 *     part, from the input data).
 *   · A VISUAL NEVER CARRIES A WARNING ALONE. The page that hosts one still
 *     says the same thing on a row with its word (never-hide). The text here
 *     is the screen-reader path, not that row.
 *   · AMBER (--st-need) appears only where the data says a person must act:
 *     a "choice" arc, a `need` part, a pip or cell
 *     that needs you, an edge with something waiting. Every amber mark carries
 *     a `kit-viz-need` / `-need` class, and nothing else does.
 *   · "Not known" is drawn as not known (a dashed mark, the word Unknown),
 *     never as 0 or as fine.
 *   · Bad data THROWS (a negative count, an unknown tone, a save on a lane
 *     that does not exist) — a broken figure in development, never a
 *     plausible wrong picture in production.
 *
 * Sizes are drawn 1:1 (an svg's width = its viewBox width), so the CSS type
 * ramp reaches the words inside them. DOM-free: returns strings.
 */

import { markerShape, marker } from './status.js';
import { iconBody, icon } from './icons.js';
import { fmtCount, fmtTokens, fmtSize, fmtAge } from './format.js';
import { brainOf } from './brains.js';
import { placeLabels } from './constellation/labels.js';
import { UNLINKED as CST_UNLINKED, stillLabel as cstStillLabel } from './constellation/model.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const isWhole = (n) => Number.isInteger(n) && n >= 0;
const num = (n) => (Math.round(n * 10) / 10).toString();
const plural = (n, one, many) => fmtCount(n) + ' ' + (n === 1 ? one : many);
/** The singular of a plural unit word: "entries" → "entry", "pushes" → "push", "saves" → "save". */
export function singular(unit) {
  const u = String(unit);
  if (/ies$/.test(u)) return u.slice(0, -3) + 'y';
  if (/(ss|x|z|ch|sh)es$/.test(u)) return u.slice(0, -2);
  if (/s$/.test(u) && !/ss$/.test(u)) return u.slice(0, -1);
  return u;
}
/** A short, stable id from the input (FNV-1a, 32 bit): the same data always
 *  draws the same markup, so a repaint is byte-stable. */
function stableId(prefix, data) {
  const t = JSON.stringify(data);
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return prefix + h.toString(36);
}

/** The seven, in the order the system names them. */
export const VIZ_KINDS = Object.freeze(['ring', 'bars', 'stack', 'steps', 'grid', 'flow']);

/** One figure: the picture (aria-hidden) and its facts as text. */
function figure(kind, label, svg, facts, opts) {
  const shown = opts && opts.showText === true;
  return '<figure class="kit-viz kit-viz-' + kind + '" data-viz="' + kind + '">' + svg +
    '<figcaption class="kit-viz-alt' + (shown ? ' is-shown' : ' visually-hidden') + '">' +
      '<span class="kit-viz-alt-title">' + escapeHtml(label) + '</span>' +
      '<ul class="kit-viz-facts">' + facts.map((f) => '<li>' + escapeHtml(f) + '</li>').join('') + '</ul>' +
    '</figcaption></figure>';
}
const svgOpen = (w, h, cls) => '<svg class="kit-viz-svg' + (cls ? ' ' + cls : '') + '" width="' + num(w) + '" height="' + num(h) +
  '" viewBox="0 0 ' + num(w) + ' ' + num(h) + '" aria-hidden="true" focusable="false">';

// ═══ 1 · HEALTH RING ═══════════════════════════════════════════════════════
/**
 * healthRing({ healthy, free, choice, unknown?, size?, label?, showText? })
 *   healthy  pages with no issue          → teal
 *   free     pages a free repair fixes    → pale teal
 *   choice   pages that need your choice  → amber (the only amber)
 *   unknown  true when Health has not been checked: a dashed ring and the
 *            words "Not checked yet" — never a ring of zeros.
 *   size     'lg' (88 px, with the "74% healthy" centre) | 'sm' (18 px, the
 *            sidebar mark)
 * THE CENTRE (owner bug, v4.11.1: "3,521/3,537" on a 3,537-page domain was
 * wider than the ring and crossed its stroke): a SHORT figure that always fits
 * — the share of pages that are fine, FLOORED, so it never says 100% unless
 * every page is fine, and "<1%" (never "0%") when some are — over "healthy".
 * At most 4 characters at any count. The exact numbers are said once, by the
 * legend beside the ring and by the text alternative.
 */
export function healthRing(o) {
  const opts = o || {};
  const lg = opts.size !== 'sm';
  const s = lg ? 88 : 18;
  const r = s / 2 - (lg ? 9 : 2.5);
  const sw = lg ? 11 : 4;
  const c = 2 * Math.PI * r;
  const label = str(opts.label) || 'Page health';
  const ring = (cls, extra) => '<circle class="' + cls + '" cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + num(r) + '" fill="none" stroke-width="' + sw + '"' + (extra || '') + '/>';
  if (opts.unknown === true) {
    return figure('ring', label, svgOpen(s, s) + ring('kit-ring-track kit-ring-unk', ' stroke-dasharray="3 3"') + '</svg>', ['Not checked yet.'], opts);
  }
  for (const k of ['healthy', 'free', 'choice']) {
    if (!isWhole(opts[k])) throw new Error('healthRing: "' + k + '" must be a whole number ≥ 0 (got ' + opts[k] + ')');
  }
  const total = opts.healthy + opts.free + opts.choice;
  const segs = [['healthy', 'kit-ring-done'], ['free', 'kit-ring-pale'], ['choice', 'kit-ring-need kit-viz-need']].filter(([k]) => opts[k] > 0);
  const gap = segs.length > 1 ? (lg ? 3 : 1.2) : 0;
  let off = 0;
  let arcs = ring('kit-ring-track');
  for (const [k, cls] of segs) {
    const len = (opts[k] / total) * c;
    const dash = Math.max(len - gap, 0.5);
    arcs += ring(cls, ' stroke-dasharray="' + num(dash) + ' ' + num(c - dash) + '" stroke-dashoffset="' + num(-off) + '" transform="rotate(-90 ' + s / 2 + ' ' + s / 2 + ')" data-seg="' + k + '"');
    off += len;
  }
  // Honest percent: floored; 100% only when all are fine; "<1%" when some are.
  const share = total === 0 ? '' : opts.healthy === total ? '100%'
    : opts.healthy === 0 ? '0%'
    : Math.floor((opts.healthy / total) * 100) === 0 ? '<1%' : Math.floor((opts.healthy / total) * 100) + '%';
  const centre = !lg ? ''
    : total === 0
      ? '<text class="kit-viz-t-cap" x="50%" y="55%" text-anchor="middle">no pages</text>'
      : '<text class="kit-viz-t-fig kit-ring-c-fig" x="50%" y="51%" text-anchor="middle">' + escapeHtml(share) + '</text>' +
        '<text class="kit-viz-t-cap kit-ring-c-cap" x="50%" y="66%" text-anchor="middle">healthy</text>';
  const facts = total === 0 ? ['No pages yet.'] : [
    fmtCount(opts.healthy) + ' of ' + plural(total, 'page', 'pages') + ' healthy.',
    opts.free ? plural(opts.free, 'page', 'pages') + ' can be repaired for free.' : 'Nothing to repair for free.',
    opts.choice ? plural(opts.choice, 'page needs', 'pages need') + ' your choice.' : 'Nothing needs your choice.',
  ];
  return figure('ring', label, svgOpen(s, s) + arcs + centre + '</svg>', facts, opts);
}

// ═══ 2 · ACTIVITY BARS ═════════════════════════════════════════════════════
/**
 * activityBars({ label, unit, buckets: [{ label, n }], lowerBound?, width?, height?, showText? })
 *   n        a whole number ≥ 0, or null when that bucket is NOT KNOWN (a
 *            dashed bar, said "not known" — never 0).
 *   unit     what is counted, plural ("saves", "ingests", "sends").
 *   lowerBound  true when the record read is a tail (the working-state index
 *            reads the last 16 KB of a journal): the words say "at least" for
 *            every bucket that has any, a bucket with none says "none in what
 *            was read" (never "at least 0"), and the PICTURE says it too —
 *            every bar carries a dashed cap above it (`kit-bar-floor`: "could
 *            be higher"), so a floor never looks like an exact count.
 *   The newest (last) bucket wears the brain accent when it has any.
 */
export function activityBars(o) {
  const opts = o || {};
  const unit = str(opts.unit);
  if (!unit) throw new Error('activityBars: a unit is required ("saves", "ingests"…)');
  const b = Array.isArray(opts.buckets) ? opts.buckets : [];
  if (b.length < 1 || b.length > 60) throw new Error('activityBars: 1–60 buckets');
  for (const x of b) {
    if (!x || !str(x.label)) throw new Error('activityBars: every bucket needs a label');
    if (x.n !== null && !isWhole(x.n)) throw new Error('activityBars: a bucket count is a whole number ≥ 0 or null (not known)');
  }
  const w = Number.isFinite(opts.width) ? opts.width : 160;
  const h = Number.isFinite(opts.height) ? opts.height : 36;
  const n = b.length;
  const bw = (w - (n - 1) * 2) / n;
  const max = Math.max(1, ...b.map((x) => x.n || 0));
  const lb = opts.lowerBound === true;
  let o2 = '';
  b.forEach((x, i) => {
    const xx = i * (bw + 2);
    if (x.n === null) {
      o2 += '<rect class="kit-bar-unk" x="' + num(xx + 0.5) + '" y="' + num(h - 10.5) + '" width="' + num(Math.max(bw - 1, 1)) + '" height="10" rx="1.5" fill="none" stroke-dasharray="2 2"/>';
      return;
    }
    const bh = x.n ? Math.max(3, (x.n / max) * (h - 2)) : 2;
    const cls = !x.n ? 'kit-bar-zero' : i === n - 1 ? 'kit-bar-new' : 'kit-bar';
    o2 += '<rect class="' + cls + '" x="' + num(xx) + '" y="' + num(h - bh) + '" width="' + num(bw) + '" height="' + num(bh) + '" rx="1.5"/>';
    // A floor: a dashed cap above the bar says "could be higher" in the picture.
    if (lb) o2 += '<path class="kit-bar-floor" d="M' + num(xx) + ' ' + num(Math.max(h - bh - 3, 0.5)) + ' H' + num(xx + bw) + '" stroke-dasharray="2 1.5" stroke-width="1"/>';
  });
  const known = b.filter((x) => x.n !== null);
  const total = known.reduce((s, x) => s + x.n, 0);
  const one = singular(unit);
  const say = (x) => (x.n === null ? 'not known'
    : lb ? (x.n === 0 ? 'none in what was read' : 'at least ' + plural(x.n, one, unit))
    : plural(x.n, one, unit));
  const facts = b.map((x, i) => x.label + (i === n - 1 ? ' (newest)' : '') + ': ' + say(x) + '.');
  facts.push((lb ? 'At least ' : 'In all: ') + plural(total, one, unit) + (known.length < n ? ' in the ' + plural(known.length, 'bucket', 'buckets') + ' that are known' : '') + '.' +
    (lb ? ' Only the newest part of the record was read, so every figure is a floor.' : ''));
  return figure('bars', str(opts.label) || 'Activity', svgOpen(w, h, lb ? 'is-floor' : '') + o2 + '</svg>', facts, opts);
}

// ═══ 3 · STACK BAR ═════════════════════════════════════════════════════════
/** The tones a part may take. `need` is amber and means "needs you". */
export const STACK_TONES = Object.freeze(['entity', 'concept', 'summary', 'done', 'need', 'off', 'brain', 'neutral', 'brain-soft', 'brain-dim']);
const UNIT_FMT = {
  pages: (v) => plural(v, 'page', 'pages'),
  tokens: (v) => fmtTokens(v) + ' tokens',
  bytes: (v) => fmtSize(v),
  count: (v) => fmtCount(v),
  // Projects round 3 (P7-9): Simple says what an agent reads in WORDS — an
  // estimate, always "≈" (no token arithmetic in Simple, principle 7).
  words: (v) => '≈' + fmtCount(Math.round(v)) + ' words',
};
/**
 * stackBar({ label, parts: [{ label, value, tone }], total?, unit?, width?, height?, showText? })
 *   total    the whole (a budget, a window). Absent = the sum of the parts.
 *            Must be ≥ the sum; the rest is drawn as empty track and said as
 *            "left".
 *   unit     'pages' | 'tokens' | 'bytes' | 'count' (default) — the ONE
 *            formatter (shared/format.js) says the figures.
 */
export function stackBar(o) {
  const opts = o || {};
  const parts = Array.isArray(opts.parts) ? opts.parts : [];
  if (!parts.length) throw new Error('stackBar: at least one part');
  const unit = opts.unit === undefined ? 'count' : opts.unit;
  if (typeof unit !== 'string' || !Object.prototype.hasOwnProperty.call(UNIT_FMT, unit)) throw new Error('stackBar: unknown unit "' + unit + '"');
  for (const p of parts) {
    if (!p || !str(p.label)) throw new Error('stackBar: every part needs a label');
    if (STACK_TONES.indexOf(p.tone) === -1) throw new Error('stackBar: unknown tone "' + (p && p.tone) + '" (' + STACK_TONES.join(', ') + ')');
    if (typeof p.value !== 'number' || !Number.isFinite(p.value) || p.value < 0) throw new Error('stackBar: a part value is a number ≥ 0');
  }
  const sum = parts.reduce((s, p) => s + p.value, 0);
  const hasTotal = opts.total !== undefined;
  if (hasTotal && (typeof opts.total !== 'number' || !(opts.total >= sum) || opts.total <= 0)) throw new Error('stackBar: the total must be ≥ the sum of the parts');
  const tot = hasTotal ? opts.total : sum;
  const w = Number.isFinite(opts.width) ? opts.width : 240;
  const h = Number.isFinite(opts.height) ? opts.height : 10;
  let x = 0;
  let bars = '<rect class="kit-stack-track" width="' + w + '" height="' + h + '" rx="' + h / 2 + '"/>';
  // The clip's id is DERIVED from the input (never a module counter): the same
  // data draws the same markup, so a repaint is byte-stable.
  const clip = stableId('kit-stack-', [str(opts.label), parts.map((p) => [p.label, p.value, p.tone]), hasTotal ? opts.total : null, unit, w, h]);
  bars += '<clipPath id="' + clip + '"><rect width="' + w + '" height="' + h + '" rx="' + h / 2 + '"/></clipPath><g clip-path="url(#' + clip + ')">';
  for (const p of parts) {
    const pw = tot ? (p.value / tot) * w : 0;
    if (pw > 0) bars += '<rect class="kit-stack-' + p.tone + (p.tone === 'need' ? ' kit-viz-need' : '') + '" x="' + num(x) + '" y="0" width="' + num(Math.max(pw - 1.5, 0.5)) + '" height="' + h + '"/>';
    x += pw;
  }
  bars += '</g>';
  const say = UNIT_FMT[unit];
  const pct = (v) => (tot ? Math.round((v / tot) * 100) : 0) + '%';
  const facts = parts.map((p) => p.label + ': ' + say(p.value) + ' (' + pct(p.value) + ').');
  facts.push(hasTotal ? 'Of ' + say(tot) + '; ' + say(tot - sum) + ' left.' : 'In all: ' + say(tot) + '.');
  // P7-9 (owner 2026-12-02): a VISIBLE legend under the bar — each part's
  // swatch, name, figure and a plain sub-label ("how to use The Curator") —
  // and the scale's two ends. The legend repeats the text alternative's
  // facts on screen; it is not aria-hidden (it is the words).
  let legend = '';
  if (opts.legend === true) {
    const fig = typeof opts.legendValue === 'function' ? opts.legendValue : say;
    legend = (opts.scale && typeof opts.scale === 'object'
      ? '<p class="kit-stack-scale" aria-hidden="true"><span>' + escapeHtml(str(opts.scale.start) || '0') + '</span><span>' + escapeHtml(str(opts.scale.end)) + '</span></p>' : '') +
      '<ul class="kit-stack-legend">' + parts.map((p) => '<li class="kit-stack-lg"><span class="kit-stack-lg-name"><span class="kit-stack-sw kit-stack-' + p.tone + (p.tone === 'need' ? ' kit-viz-need' : '') + '" aria-hidden="true"></span>' +
        escapeHtml(p.label) + ' <span class="kit-stack-lg-v">' + escapeHtml(fig(p.value)) + '</span></span>' +
        (str(p.sub) ? '<small>' + escapeHtml(p.sub) + '</small>' : '') + '</li>').join('') + '</ul>';
  }
  const fw = opts.fluid === true ? '<svg class="kit-viz-svg kit-stack-fluid" width="100%" height="' + num(h) + '" viewBox="0 0 ' + num(w) + ' ' + num(h) + '" preserveAspectRatio="none" aria-hidden="true" focusable="false">' : svgOpen(w, h);
  return figure('stack', str(opts.label) || 'Parts of a whole', fw + bars + '</svg>' + legend, facts, opts);
}

// ═══ 4 · RELAY ═════════════════════════════════════════════════════════════

// ═══ 5 · STEPS RAIL ════════════════════════════════════════════════════════
/**
 * A step's states (v4.11.1, V-1 a). `now` is the step you are on — a RING in
 * the brain's colour, never ◆: ◆ means "needs you" and nothing else, so a
 * `needs-you` step THROWS (say what needs you on the row, not on the rail).
 */
// v4.18.0 (P12): 'unseen' — a fact this computer cannot check (the Claude app's skills, in your Claude account): the neutral dashed ring, never a number, never undone.
export const STEP_STATES = Object.freeze(['done', 'now', 'working', 'error', 'todo', 'unseen']);
/** The three ways a rail is used (one part, one box). */
export const RAIL_KINDS = Object.freeze(['todo', 'wizard', 'preview']);
const STEP_WORD = { done: 'done', now: 'you are here', working: 'working', error: 'failed', todo: 'to do', unseen: 'can’t be checked here' };
const STEP_KIND = { done: 'ready', working: 'working', error: 'error', unseen: 'unknown' };
export const STEPS_MAX = 5;
/** The step you are on: a ring with a filled centre, in currentColor (the brain's). */
const NOW_RING = '<svg class="kit-steps-now" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
  '<circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="8" cy="8" r="3.2" fill="currentColor"/></svg>';
/**
 * stepsRail({ label, kind?, steps: [{ label, state, sub? }] })
 *   ONE rail part, and it draws its OWN box (callers never wrap it in a card).
 *   kind 'todo' (default) — what you do, often outside the app: every step at
 *     full contrast, a connecting line, done steps ✓, the step now a ring.
 *   kind 'wizard' — what you fill in, in order: the same box plus a visible
 *     "Step N of M" (N = the `now` step; exactly one, else THROWS) and every
 *     step AFTER it dimmed.
 *   kind 'preview' — before a pick: numbers only, nothing marked; any state
 *     but `todo` THROWS.
 *   THROWS on: no step or more than 5; a state outside STEP_STATES (a
 *   `needs-you` step included); more than one `now`; `vertical` (retired:
 *   one shape); an unknown kind. The words ARE the text: each step says its
 *   number, its label and its state ("Step 2 of 4, Invite: you are here").
 */
export function stepsRail(o) {
  const opts = o || {};
  if (opts.vertical !== undefined) throw new Error('stepsRail: `vertical` is retired (v4.11.1, V-1) — one horizontal rail');
  const kind = opts.kind === undefined ? 'todo' : opts.kind;
  if (RAIL_KINDS.indexOf(kind) === -1) throw new Error('stepsRail: unknown kind "' + kind + '" (' + RAIL_KINDS.join(', ') + ')');
  const steps = Array.isArray(opts.steps) ? opts.steps : [];
  if (steps.length < 1 || steps.length > STEPS_MAX) throw new Error('stepsRail: 1–' + STEPS_MAX + ' steps (got ' + steps.length + ')');
  const n = steps.length;
  for (const st of steps) {
    if (!st || !str(st.label)) throw new Error('stepsRail: every step needs a label');
    if (st.state === 'needs-you') throw new Error('stepsRail: ◆ (needs-you) is never drawn on a rail — the step you are on is `now`');
    if (STEP_STATES.indexOf(st.state) === -1) throw new Error('stepsRail: unknown step state "' + (st && st.state) + '" (' + STEP_STATES.join(', ') + ')');
    if (kind === 'preview' && st.state !== 'todo' && st.state !== 'unseen') throw new Error('stepsRail: a preview marks nothing (every step `todo`, got "' + st.state + '")');
  }
  const nowAt = steps.reduce((acc, st, i) => (st.state === 'now' ? acc.concat(i) : acc), []);
  if (nowAt.length > 1) throw new Error('stepsRail: at most one step is `now` (got ' + nowAt.length + ')');
  if (kind === 'wizard' && nowAt.length !== 1) throw new Error('stepsRail: a wizard needs exactly one `now` step');
  const cur = nowAt.length ? nowAt[0] : -1;
  const items = steps.map((st, i) => {
    const mark = st.state === 'todo'
      ? '<span class="kit-steps-num" aria-hidden="true">' + (i + 1) + '</span>'
      : st.state === 'now' ? NOW_RING : markerShape(STEP_KIND[st.state], 16);
    const later = kind === 'wizard' && i > cur;
    return '<li class="kit-steps-item is-' + st.state + (later ? ' is-later' : '') + '" data-step-state="' + st.state + '"' + (st.state === 'now' ? ' aria-current="step"' : '') + '>' +
      '<span class="kit-steps-mark">' + mark + '</span>' +
      '<span class="kit-steps-label"><span class="visually-hidden">Step ' + (i + 1) + ' of ' + n + ', </span>' + escapeHtml(st.label) +
        '<span class="visually-hidden">: ' + STEP_WORD[st.state] + '</span></span>' +
      (str(st.sub) ? '<span class="kit-steps-sub">' + escapeHtml(st.sub) + '</span>' : '') +
    '</li>';
  }).join('');
  const count = kind === 'wizard' ? '<p class="kit-steps-count" aria-hidden="true">Step ' + (cur + 1) + ' of ' + n + '</p>' : '';
  return '<div class="kit-steps-box is-' + kind + '" data-rail-kind="' + kind + '">' + count +
    '<ol class="kit-viz kit-viz-steps" data-viz="steps" aria-label="' + escapeHtml(str(opts.label) || 'Steps') + '">' + items + '</ol></div>';
}

// ═══ 6 · READINESS GRID ════════════════════════════════════════════════════
/** The four checks, in pip order. The fourth is a read or a save from here (since v4.19.0 a read is enough). */
export const GRID_CHECKS = Object.freeze([
  Object.freeze({ key: 'connected', word: 'Connected' }),
  Object.freeze({ key: 'skills', word: 'Knows The Curator' }),
  Object.freeze({ key: 'project', word: 'Knows this project' }),
  Object.freeze({ key: 'saved', word: 'Read or saved here' }),
]);
export const PIP_STATES = Object.freeze(['done', 'needs-you', 'off', 'unknown']);
const PIP_WORD = { done: 'done', 'needs-you': 'needs you', off: 'not yet', unknown: 'unknown here' };
/**
 * A cell's one state, derived from its pips — never passed in.
 *   needs you   any pip needs you (it wins).
 *   Resumes     a save here AND no pip is `off`. A save is the proof only
 *               while the rest still holds: a harness whose connection (or
 *               skills, or instructions) was removed after an old save does
 *               NOT resume — it reads "Not connected" / "Not set up", the
 *               way v4.9.0's agentKind calls it, never green.
 *   Unknown     every pip unknown.
 *   Not yet     otherwise.
 */
export function cellState(cell) {
  const v = GRID_CHECKS.map((c) => cell[c.key]);
  if (v.includes('needs-you')) return { kind: 'needs-you', word: 'Needs you' };
  if (cell.saved === 'done') {
    if (!v.includes('off')) return { kind: 'ready', word: 'Can continue' };
    return cell.connected === 'off' ? { kind: 'off', word: 'Not connected' } : { kind: 'off', word: 'Not set up' };
  }
  if (v.every((x) => x === 'unknown')) return { kind: 'unknown', word: 'Unknown' };
  return { kind: 'off', word: 'Not yet' };
}
/**
 * ANOTHER COMPUTER'S CELL (F4, audit 2026-12-01). "Resumes" is a state of an
 * agent harness on a computer where all four checks HOLD — known only on this
 * computer. About another one the app knows what a save from there proves,
 * and when: the cell says "Saved" and that save's age (`cell.at`, ms or ISO),
 * in the past tense, never "Resumes". A save there under another name needs
 * you only when a caller marks it so; the app's own grid passes it as
 * `saved: 'off'` with `under` (the name it went under), drawn neutral:
 * "Unknown · saved ‹age› under “main”" (R5). No save there is unknown.
 */
export function otherCellState(cell) {
  const v = GRID_CHECKS.map((c) => cell[c.key]);
  if (v.includes('needs-you')) return { kind: 'needs-you', word: 'Needs you' };
  const t = typeof cell.at === 'number' ? cell.at : Date.parse(cell.at);
  const age = Number.isFinite(t) ? (fmtAge(t) || '') : '';
  if (cell.saved === 'done') return { kind: 'ready', word: 'Saved', age };
  // A save from there under another name (`under`, R5 re-audit): said in
  // neutral ink — "Unknown · saved ‹age› under “main”" — never amber, because
  // the band holds no needs-you item for another computer (F6; its line is a
  // notice), and never "Saved" with a tick, because it proves nothing there.
  if (cell.saved === 'off' && typeof cell.under === 'string') {
    return { kind: 'unknown', word: 'Unknown', age: age ? 'saved ' + age : 'saved', under: str(cell.under) ? 'under “' + str(cell.under) + '”' : 'under another name' };
  }
  return { kind: 'unknown', word: 'Unknown' };
}
/**
 * readinessGrid({ label, computers: [{ id, name, here }], harnesses: [{ id, name }],
 *                 cells: { [harnessId]: { [computerId]: { connected, skills, project, saved } | null } } })
 *   Each pip is 'done' | 'needs-you' | 'off' | 'unknown'.
 *   `here`   true for THIS computer — a strict boolean (true, false or left
 *            out, which means false); anything else THROWS, and so does a
 *            second computer with `here: true` (the app runs on one).
 *   TRUTH RULE FOR ANOTHER COMPUTER (`here` not true): the app reads setup on
 *   THIS computer only (v4.9.0, B2 deferred); about another computer it knows
 *   only what a save proves. So there `skills` must be 'unknown', and
 *   `connected` may be 'done' only when a save from there exists (`saved`
 *   'done'; or 'off' with `under`, the name a save there went under, R5;
 *   or 'needs-you' when a caller marks such a save so), and `project`
 *   only when `saved` is 'done' (a save under the harness's own name proves
 *   the instructions); otherwise 'unknown'. Anything else THROWS.
 */
export function readinessGrid(o) {
  const opts = o || {};
  const comps = Array.isArray(opts.computers) ? opts.computers : [];
  const hs = Array.isArray(opts.harnesses) ? opts.harnesses : [];
  if (!comps.length || !hs.length) throw new Error('readinessGrid: at least one computer and one harness');
  const cells = opts.cells || {};
  const label = str(opts.label) || 'Agent harnesses on each computer';
  for (const c of comps) {
    if (c && c.here !== undefined && typeof c.here !== 'boolean') throw new Error('readinessGrid: `here` is true or false (got ' + JSON.stringify(c.here) + ')');
  }
  if (comps.filter((c) => c && c.here === true).length > 1) throw new Error('readinessGrid: at most ONE computer is this computer (`here: true`)');
  const head = '<tr><th scope="col"><span class="visually-hidden">Agent harness</span></th>' + comps.map((c) => {
    if (!c || !str(c.id) || !str(c.name)) throw new Error('readinessGrid: every computer needs an id and a name');
    return '<th scope="col" class="kit-grid-comp">' + icon('computer', { size: 14 }) + escapeHtml(c.name) + (c.here === true ? '<span class="visually-hidden"> (this computer)</span>' : '') + '</th>';
  }).join('') + '</tr>';
  const body = hs.map((h) => {
    if (!h || !str(h.id) || !str(h.name)) throw new Error('readinessGrid: every harness needs an id and a name');
    return '<tr><th scope="row" class="kit-grid-harness">' + icon('harness', { size: 15 }) + escapeHtml(h.name) + '</th>' + comps.map((c) => {
      const cell = cells[h.id] ? cells[h.id][c.id] : null;
      if (cell === null || cell === undefined) return '<td class="kit-grid-cell is-none"><span aria-hidden="true">—</span><span class="visually-hidden">No record of ' + escapeHtml(h.name) + ' on ' + escapeHtml(c.name) + '.</span></td>';
      for (const ck of GRID_CHECKS) {
        if (PIP_STATES.indexOf(cell[ck.key]) === -1) throw new Error('readinessGrid: "' + ck.key + '" is ' + PIP_STATES.join(' | ') + ' (got ' + cell[ck.key] + ')');
      }
      if (c.here !== true) {
        if (cell.skills !== 'unknown') throw new Error('readinessGrid: on another computer "skills" cannot be known (only this computer is read; B2 deferred)');
        // Any save from there proves it was connected; only a save under the
        // harness's OWN name proves it knows this project.
        if (cell.connected !== 'unknown' && !(cell.connected === 'done' && (cell.saved === 'done' || cell.saved === 'needs-you' || (cell.saved === 'off' && typeof cell.under === 'string')))) {
          throw new Error('readinessGrid: on another computer "connected" is known only from a save there, else unknown');
        }
        if (cell.project !== 'unknown' && !(cell.project === 'done' && cell.saved === 'done')) {
          throw new Error('readinessGrid: on another computer "project" is known only from a save under the harness’s own name, else unknown');
        }
      }
      const st = c.here === true ? cellState(cell) : otherCellState(cell);
      const pips = GRID_CHECKS.map((ck) => '<span class="kit-pip kit-pip-' + cell[ck.key] + '"></span>').join('');
      const words = GRID_CHECKS.map((ck) => ck.word + ': ' + PIP_WORD[cell[ck.key]] + '.').join(' ');
      return '<td class="kit-grid-cell is-' + st.kind + (st.kind === 'needs-you' ? ' kit-viz-need-cell' : '') + '" data-cell-state="' + st.kind + '">' +
        '<span class="kit-grid-pips" aria-hidden="true">' + pips + '</span>' + marker(st.kind, { word: st.word }) +
        (st.age || st.under ? ' <span class="kit-grid-age">' + escapeHtml([st.age, st.under || ''].filter(Boolean).join(' ')) + '</span>' : '') +
        '<span class="visually-hidden"> ' + words + '</span></td>';
    }).join('') + '</tr>';
  }).join('');
  const legend = '<p class="kit-grid-legend"><span class="kit-grid-pips" aria-hidden="true"><span class="kit-pip kit-pip-done"></span><span class="kit-pip kit-pip-done"></span><span class="kit-pip kit-pip-done"></span><span class="kit-pip kit-pip-done"></span></span>' +
    '<span>' + GRID_CHECKS.map((c) => escapeHtml(c.word)).join(' · ') + '</span>' +
    '<span class="kit-grid-key"><span class="kit-pip kit-pip-needs-you" aria-hidden="true"></span>needs you</span>' +
    '<span class="kit-grid-key"><span class="kit-pip kit-pip-off" aria-hidden="true"></span>not yet</span>' +
    '<span class="kit-grid-key"><span class="kit-pip kit-pip-unknown" aria-hidden="true"></span>unknown here</span></p>';
  return '<div class="kit-viz kit-viz-grid" data-viz="grid"><table class="kit-grid"><caption class="visually-hidden">' + escapeHtml(label) + '</caption>' +
    '<thead>' + head + '</thead><tbody>' + body + '</tbody></table>' + legend + '</div>';
}

// ═══ 7 · FLOW DIAGRAM ══════════════════════════════════════════════════════
/** What moves along an edge — the verbs the thesis uses, closed. */
export const FLOW_VERBS = Object.freeze(['feeds', 'reads', 'is read by', 'sends to', 'gets updates from', 'flows into']);
/**
 * flowDiagram({ label, nodes: [{ id, col, row, title, sub?, brain?, icon? }],
 *               edges: [{ from, to, verb, label?, waiting?, what? }], showText? })
 *   node.brain  'you' | 'team' | 'agents' — a brain CONTAINER (its accent line
 *               and tile, the one place a brain colour frames content).
 *   node.icon   otherwise, an icon from the set names its kind.
 *   col, row    a grid position (row may be fractional to centre a node).
 *   edge.waiting  how many things wait ON YOU along this edge — three
 *               states, each drawn and said differently:
 *                 > 0     the edge and its count turn amber ("◆ 23 to send");
 *                         said "Needs you: 23 to send."
 *                 0       counted, none: a neutral pill "nothing to send";
 *                         said "Nothing to send."
 *                 null    NOT KNOWN (the count could not be read): a DASHED
 *                         grey edge and a dashed pill "not known"; said "How
 *                         many are to send is not known." — never 0, never fine.
 *                 absent  the edge carries no count (e.g. "is read by").
 *               `what` names the things ("to send"; default "waiting").
 *   edge.quiet  true: a waiting edge (> 0) says only `what` ("◆ to send"),
 *               no number, where the page says the count elsewhere (Team's
 *               brain: the header and the Send row, gate-3 #6). Still amber.
 */
export function flowDiagram(o) {
  const opts = o || {};
  const nodes = Array.isArray(opts.nodes) ? opts.nodes : [];
  const edges = Array.isArray(opts.edges) ? opts.edges : [];
  if (!nodes.length) throw new Error('flowDiagram: at least one node');
  const NW = 176, PAD = 8;
  // TEXT INSIDE ITS NODE (owner bug, live v4.11.0: "Silver Harbor Shared
  // Brain" ran past its node's border and under the edge's label). Every line
  // is measured against the node: the caption face is ~6.4 px a character and
  // starts 12 px in; the name face (semibold, a size up) ~7.4 px and starts
  // 42 px in (after the icon). Both keep 12 px clear of the right edge. A
  // name wraps to a second line (at " · " or a space) and the second line is
  // cut with "…"; the FULL name is the node's <title> (hover) and is in the
  // text alternative, so nothing is lost.
  const SUB_CHARS = Math.floor((NW - 24) / 6.4);
  const TITLE_CHARS = Math.floor((NW - 54) / 7.4);
  const wrap = (t, max) => {
    const text = str(t);
    if (!text || text.length <= max) return text ? [text] : [];
    const cut = (s) => {
      // At the " · " between two facts when the rest then fits, else at a space.
      const dot = s.lastIndexOf(' · ', max);
      if (dot > 0 && s.length - dot - 3 <= max) return [s.slice(0, dot), s.slice(dot + 3)];
      const at = s.lastIndexOf(' ', max);
      return at > 0 ? [s.slice(0, at), s.slice(at + 1)] : [s.slice(0, max), s.slice(max)];
    };
    const [x, y] = cut(text);
    return [x.length > max ? x.slice(0, max - 1) + '…' : x, y.length > max ? y.slice(0, max - 1) + '…' : y];
  };
  const subLines = (t) => wrap(t, SUB_CHARS);
  const titleLines = (t) => wrap(t, TITLE_CHARS);
  // ONE height for every node: the tallest node's lines.
  const extra = Math.max(0, ...nodes.map((n) => (n ? Math.max(0, titleLines(n.title).length - 1) * 16 + Math.max(0, subLines(n.sub).length - 1) * 15 : 0)));
  const NH = 60 + extra, RH = NH + 24;
  // EDGE LABELS NEVER OVERLAP A NODE: the gap between columns is at least the
  // widest label plus 12 px on each side (a long count, "get updates").
  const pillWords = (e) => {
    if (!e) return '';
    const what = str(e.what) || 'waiting';
    if (e.waiting > 0) return e.quiet === true ? what : fmtCount(e.waiting) + ' ' + what;
    if (e.waiting === null) return 'not known';
    if (e.waiting === 0) return 'nothing ' + what;
    return str(e.label);
  };
  const pillWidth = (e) => { const w = pillWords(e); return w ? w.length * 6.6 + (e.waiting > 0 ? 30 : 18) : 0; };
  const GX = Math.max(96, Math.ceil(Math.max(0, ...edges.map(pillWidth)) + 24));
  const N = new Map();
  for (const n of nodes) {
    if (!n || !str(n.id) || !str(n.title)) throw new Error('flowDiagram: every node needs an id and a title');
    if (!(n.col >= 0) || !(n.row >= 0)) throw new Error('flowDiagram: a node needs col ≥ 0 and row ≥ 0');
    if (n.brain !== undefined) brainOf(n.brain);
    else iconBody(n.icon || 'domain');
    N.set(n.id, { ...n, x: PAD + n.col * (NW + GX), y: PAD + n.row * RH });
  }
  const w = Math.max(...[...N.values()].map((n) => n.x + NW)) + PAD;
  const h = Math.max(...[...N.values()].map((n) => n.y + NH)) + PAD + 6;
  let paths = '', pills = '';
  const facts = [];
  const nodeFacts = [];
  for (const e of edges) {
    const a = N.get(e && e.from), b = N.get(e && e.to);
    if (!a || !b) throw new Error('flowDiagram: an edge between unknown nodes');
    if (FLOW_VERBS.indexOf(e.verb) === -1) throw new Error('flowDiagram: unknown verb "' + e.verb + '" (' + FLOW_VERBS.join(', ') + ')');
    if (e.waiting !== undefined && e.waiting !== null && !isWhole(e.waiting)) throw new Error('flowDiagram: `waiting` is a whole number ≥ 0, or null when it is not known');
    const what = str(e.what) || 'waiting';
    const need = e.waiting > 0;
    const unknown = e.waiting === null;
    const none = e.waiting === 0;
    const x1 = a.x + NW, y1 = a.y + NH / 2, x2 = b.x, y2 = b.y + NH / 2, mx = (x1 + x2) / 2;
    const cls = 'kit-flow-edge' + (need ? ' kit-viz-need' : unknown ? ' is-unknown' : '');
    const dash = unknown ? ' stroke-dasharray="4 4"' : '';
    paths += '<path class="' + cls + '" d="M' + x1 + ' ' + y1 + ' C' + mx + ' ' + y1 + ' ' + mx + ' ' + y2 + ' ' + (x2 - 4) + ' ' + y2 + '" fill="none" stroke-width="' + (need ? 2 : 1.6) + '"' + dash + '/>' +
      '<path class="' + cls + '" d="M' + (x2 - 9) + ' ' + (y2 - 4.5) + ' l5 4.5 -5 4.5" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
    const words = pillWords(e);
    if (words) {
      const pw = pillWidth(e), px = mx - pw / 2, py = (y1 + y2) / 2 - 11;
      pills += '<g class="kit-flow-pill' + (need ? ' kit-viz-need' : unknown ? ' is-unknown' : '') + '"' + (unknown ? ' data-waiting="unknown"' : none ? ' data-waiting="0"' : '') + '>' +
        '<rect x="' + num(px) + '" y="' + num(py) + '" width="' + num(pw) + '" height="22" rx="11"' + (unknown ? ' stroke-dasharray="3 3"' : '') + '/>' +
        (need ? '<rect class="kit-viz-need-fill" x="' + num(px + 11) + '" y="' + num(py + 8) + '" width="6" height="6" transform="rotate(45 ' + num(px + 14) + ' ' + num(py + 11) + ')"/>' : '') +
        '<text class="kit-viz-t-cap" x="' + num(px + (need ? 22 : 9)) + '" y="' + num(py + 15) + '">' + escapeHtml(words) + '</text></g>';
    }
    const why = str(e.label) ? ' ' + str(e.label) + '.' : '';
    facts.push(a.title + ' ' + e.verb + ' ' + b.title + '.' +
      (need ? ' Needs you: ' + (e.quiet === true ? 'some are ' + what : fmtCount(e.waiting) + ' ' + what) + '.'
        : unknown ? ' How many are ' + what + ' is not known.' + why
        : none ? ' Nothing ' + what + '.' + why
        : why));
  }
  let boxes = '';
  for (const n of N.values()) {
    const b = n.brain !== undefined ? brainOf(n.brain) : null;
    const tl = titleLines(n.title);
    const sl = subLines(n.sub);
    const subTop = n.y + 48 + (tl.length - 1) * 16;
    boxes += '<g class="kit-flow-node' + (b ? ' is-brain' : '') + '"' + (b ? ' data-brain="' + b.id + '"' : '') + '>' +
      // The full name on hover (the picture is aria-hidden; the text
      // alternative below says it for a screen reader).
      '<title>' + escapeHtml(n.title + (str(n.sub) ? ' — ' + n.sub : '')) + '</title>' +
      (b ? '<rect class="kit-flow-halo" x="' + (n.x - 4) + '" y="' + (n.y - 4) + '" width="' + (NW + 8) + '" height="' + (NH + 8) + '" rx="15"/>' : '') +
      '<rect class="kit-flow-box" x="' + n.x + '" y="' + n.y + '" width="' + NW + '" height="' + NH + '" rx="12"/>' +
      (b ? '<rect class="kit-flow-tile" x="' + (n.x + 12) + '" y="' + (n.y + 10) + '" width="22" height="22" rx="6"/>' : '') +
      '<g class="' + (b ? 'kit-flow-glyph' : 'kit-flow-ic') + '" transform="translate(' + (n.x + (b ? 15.5 : 13)) + ' ' + (n.y + (b ? 13.5 : 12)) + ') scale(' + (b ? 0.625 : 0.75) + ')" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
        iconBody(b ? b.glyph : (n.icon || 'domain')) + '</g>' +
      tl.map((line, i) => '<text class="kit-viz-t-name" x="' + (n.x + 42) + '" y="' + (n.y + 26 + i * 16) + '">' + escapeHtml(line) + '</text>').join('') +
      sl.map((line, i) => '<text class="kit-viz-t-cap" x="' + (n.x + 12) + '" y="' + (subTop + i * 15) + '">' + escapeHtml(line) + '</text>').join('') +
    '</g>';
    nodeFacts.push(n.title + (b ? ' (' + b.name + ')' : '') + (str(n.sub) ? ': ' + n.sub : '') + '.');
  }
  return figure('flow', str(opts.label) || 'How the brains connect', svgOpen(w, h, 'kit-flow') + paths + boxes + pills + '</svg>', nodeFacts.concat(facts), opts);
}

// ═══ 8 · THE MAP'S STILL DRAWING (constellationFlat) ═══════════════════════
/**
 * constellationFlat(o) — the Map beside Ask drawn STILL (Constellation; bend
 * B2: an eighth part beside the seven, so it is NOT in VIZ_KINDS). The
 * reduced-power and no-WebGL baseline, and Light's "still drawing" (CN-15):
 * the same pages, the same numbers, the same dashed rings as the moving map.
 * Pure: plain data in, accessible markup out (the picture aria-hidden, the
 * facts as text). Words from shared/constellation/model.js; label places
 * from shared/constellation/labels.js (no title over a line, a badge,
 * another title or a domain name — T7).
 *
 *   width, height   the drawing's size in px (drawn 1:1)
 *   view            'answer' | 'connect' | 'brain'
 *   nodes           [{ id, x, y, kind: 'quoted'|'via'|'read', n?, title,
 *                     colour: '#hex', unlinked?, ring? }] — x/y in any units
 *                     (fitted into the box, y down); a node with no x/y is
 *                     placed on a circle (a domain still being arranged)
 *   edges           [[idA, idB, weight?]]
 *   landmarks       [{ id, label, x, y, colour, count? }] — domain names
 *   box             { x0, y0, x1, y1 } where the pages go (default 40 px in)
 *   obstacles       panels no title may cover ({x0,y0,x1,y1})
 *   drawBadges      false when the host lays real buttons over the numbers
 *   measure(text)   px width of a 12 px title (default ≈ 6.6 px a character)
 *   prev            the last placement's `prev` (stability)
 * The geometry it drew is constellationFlatLayout(o).
 */
const CST_HEX = /^#[0-9a-fA-F]{6}$/;
/** The pages far from the rest (integration, 2026-12-05): with at least four
 *  pages, a page more than CST_FAR × the median distance from the median
 *  centre. The drawing is fitted to the others, so one far page (an unlinked
 *  quoted page) cannot squeeze the answer into a corner; it is drawn at the
 *  box's edge, toward where it is, with a short dashed leader pointing on. */
const CST_FAR = 3;
function cstFarIds(points) {
  if (points.length < 4) return new Set();
  const med = (v) => { const a = v.slice().sort((p, q) => p - q); return a[a.length >> 1]; };
  const cx = med(points.map((p) => p.x)); const cy = med(points.map((p) => p.y));
  const d = points.map((p) => Math.hypot(p.x - cx, p.y - cy));
  const md = med(d);
  if (!(md > 0)) return new Set();
  const far = new Set(points.filter((p, k) => d[k] > CST_FAR * md).map((p) => p.id));
  return points.length - far.size >= 3 ? far : new Set();
}
function cstFit(points, box) {
  const out = new Map();
  if (!points.length) return out;
  const far = cstFarIds(points);
  const core = far.size ? points.filter((p) => !far.has(p.id)) : points;
  let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity;
  for (const p of core) { mnx = Math.min(mnx, p.x); mxx = Math.max(mxx, p.x); mny = Math.min(mny, p.y); mxy = Math.max(mxy, p.y); }
  const bw = Math.max(1, box.x1 - box.x0); const bh = Math.max(1, box.y1 - box.y0);
  const sx = mxx > mnx ? bw / (mxx - mnx) : Infinity; const sy = mxy > mny ? bh / (mxy - mny) : Infinity;
  const k = Math.min(sx, sy);
  const kk = isFinite(k) && k > 0 ? k : 0;
  const ox = box.x0 + (bw - (mxx - mnx) * kk) / 2; const oy = box.y0 + (bh - (mxy - mny) * kk) / 2;
  for (const p of core) out.set(p.id, [Math.round((ox + (p.x - mnx) * kk) * 10) / 10, Math.round((oy + (p.y - mny) * kk) * 10) / 10]);
  if (far.size) {
    // toward the far page from the core's centre, stopped at the box's edge
    const cx = (mnx + mxx) / 2; const cy = (mny + mxy) / 2;
    const fx = ox + (cx - mnx) * kk; const fy = oy + (cy - mny) * kk;
    const far2 = [];
    for (const p of points) {
      if (!far.has(p.id)) continue;
      let dx = p.x - cx; let dy = p.y - cy; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
      const tx = dx > 0 ? (box.x1 - fx) / dx : dx < 0 ? (box.x0 - fx) / dx : Infinity;
      const ty = dy > 0 ? (box.y1 - fy) / dy : dy < 0 ? (box.y0 - fy) / dy : Infinity;
      const t = Math.max(0, Math.min(tx, ty));
      const x = fx + dx * t; const y = fy + dy * t;
      out.set(p.id, [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
      far2.push({ id: p.id, leader: [Math.round((x + dx * 14) * 10) / 10, Math.round((y + dy * 14) * 10) / 10, Math.round((x + dx * 30) * 10) / 10, Math.round((y + dy * 30) * 10) / 10] });
    }
    out.far = far2;
  }
  return out;
}
export function constellationFlatLayout(o) {
  const x = o || {};
  const view = x.view === 'connect' || x.view === 'brain' ? x.view : 'answer';
  const W = Math.max(40, +x.width || 0); const H = Math.max(40, +x.height || 0);
  const box = x.box || { x0: 40, y0: 40, x1: W - 40, y1: H - 40 };
  const nodes = (Array.isArray(x.nodes) ? x.nodes : []).filter((nd) => nd && nd.id != null);
  const measure = typeof x.measure === 'function' ? x.measure : (t) => String(t).length * 6.6;
  const known = nodes.filter((nd) => isFinite(nd.x) && isFinite(nd.y));
  const unknown = nodes.filter((nd) => !(isFinite(nd.x) && isFinite(nd.y)));
  const xy = cstFit(known, box);
  if (unknown.length) {
    const cx = (box.x0 + box.x1) / 2; const cy = (box.y0 + box.y1) / 2;
    const R = Math.max(20, Math.min(box.x1 - box.x0, box.y1 - box.y0) / 2 - 20);
    unknown.forEach((nd, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / unknown.length; xy.set(nd.id, [Math.round((cx + Math.cos(a) * R) * 10) / 10, Math.round((cy + Math.sin(a) * R) * 10) / 10]); });
  }
  const at = (id) => xy.get(id);
  const edges = (Array.isArray(x.edges) ? x.edges : []).filter((e) => Array.isArray(e) && at(e[0]) && at(e[1]));
  const lines = edges.map((e) => [...at(e[0]), ...at(e[1])]);
  const items = [];
  const quoted = nodes.filter((nd) => nd.kind === 'quoted').sort((a, b) => (a.n || 0) - (b.n || 0));
  // `noLabel` (CN-20, many quoted pages): the number stays, its title is in Sources and the text alternative
  for (const nd of quoted) { const [px, py] = at(nd.id); const t = str(nd.title); items.push({ id: nd.id, x: px, y: py, w: t && !nd.noLabel ? Math.ceil(measure(t)) + 8 : 0, h: 18, badge: true }); }
  for (const nd of nodes.filter((v) => v.kind === 'via')) { const [px, py] = at(nd.id); const t = str(nd.title); items.push({ id: nd.id, x: px, y: py, w: t ? Math.ceil(measure(t)) + 8 : 0, h: 18, badge: false }); }
  const lms = (Array.isArray(x.landmarks) ? x.landmarks : []).filter((l) => l && isFinite(l.x) && isFinite(l.y));
  const lmBox = view === 'brain' ? { x0: box.x0 + 60, y0: box.y0 + 40, x1: box.x1 - 60, y1: box.y1 - 40 } : box;
  const lmXY = view === 'brain' ? cstFit(lms, lmBox) : new Map(lms.map((l) => [l.id, [l.x, l.y]]));
  const marks = lms.map((l) => ({ id: l.id, x: lmXY.get(l.id)[0], y: lmXY.get(l.id)[1], w: Math.ceil(measure(str(l.label).toUpperCase()) * 1.1) + 8, h: 16 }));
  const placed = placeLabels({ items, lines, obstacles: x.obstacles || [], landmarks: view === 'brain' ? [] : marks, width: W, height: H, prev: x.prev });
  const markOut = view === 'brain' ? marks.map((m) => ({ ...m, hidden: false })) : marks.map((m, i) => ({ ...m, hidden: placed.landmarks[i].hidden }));
  return { width: W, height: H, view, at, edges, lines, placed, marks: markOut, far: xy.far || [] };
}

export function constellationFlat(o) {
  const x = o || {};
  const L = constellationFlatLayout(x);
  const view = L.view;
  const nodes = (Array.isArray(x.nodes) ? x.nodes : []).filter((nd) => nd && nd.id != null);
  const byId = new Map(nodes.map((nd) => [nd.id, nd]));
  const lmById = new Map((Array.isArray(x.landmarks) ? x.landmarks : []).filter(Boolean).map((l) => [l.id, l]));
  const col = (c) => (typeof c === 'string' && CST_HEX.test(c) ? c : '#A8A8BC');
  const drawBadges = x.drawBadges !== false;
  let svg = '';
  for (const m of L.marks) {
    const l = lmById.get(m.id) || {};
    if (view === 'brain') {
      const r = Math.min(90, 18 + Math.sqrt(Math.max(0, +l.count || 0)) * 0.6);
      svg += '<circle class="cst-flat-cloud" cx="' + num(m.x) + '" cy="' + num(m.y) + '" r="' + num(r) + '" style="--cst-c:' + col(l.colour) + '"/>';
    }
    if (!m.hidden) svg += '<text class="cst-flat-dom' + (view === 'brain' ? '' : ' is-quiet') + '" x="' + num(m.x) + '" y="' + num(m.y + 4) + '" text-anchor="middle" style="--cst-c:' + col(l.colour) + '">' + escapeHtml(str(l.label).toUpperCase()) + '</text>';
  }
  // a far page sits on the edge: a short dashed leader points on toward it
  for (const f of L.far) svg += '<line class="cst-flat-far" x1="' + num(f.leader[0]) + '" y1="' + num(f.leader[1]) + '" x2="' + num(f.leader[2]) + '" y2="' + num(f.leader[3]) + '"/>';
  for (const e of L.edges) {
    const [x1, y1] = L.at(e[0]); const [x2, y2] = L.at(e[1]);
    const w = typeof e[2] === 'number' ? e[2] : 1;
    svg += '<line class="cst-flat-line' + (w < 1 ? ' is-via' : '') + '" x1="' + num(x1) + '" y1="' + num(y1) + '" x2="' + num(x2) + '" y2="' + num(y2) + '"/>';
  }
  for (const nd of nodes) {
    if (nd.kind !== 'read') continue;
    const [px, py] = L.at(nd.id);
    svg += '<circle class="cst-flat-read" cx="' + num(px) + '" cy="' + num(py) + '" r="2.5" style="--cst-c:' + col(nd.colour) + '"/>';
    if (nd.ring) svg += '<circle class="cst-flat-ring" cx="' + num(px) + '" cy="' + num(py) + '" r="7"/>';
  }
  for (const it of L.placed.items) {
    const nd = byId.get(it.id);
    for (const s of it.leaders) svg += '<line class="cst-flat-leader" x1="' + num(s[0]) + '" y1="' + num(s[1]) + '" x2="' + num(s[2]) + '" y2="' + num(s[3]) + '"/>';
    if (!it.badge) svg += '<circle class="cst-flat-via" cx="' + num(it.x) + '" cy="' + num(it.y) + '" r="3.5" style="--cst-c:' + col(nd.colour) + '"/>';
    else {
      // the dashed ring: here, or on the host's own button (drawBadges false)
      if (nd.unlinked && drawBadges) svg += '<circle class="cst-flat-unlinked" cx="' + num(it.bx) + '" cy="' + num(it.by) + '" r="15" style="--cst-c:' + col(nd.colour) + '"/>';
      if (drawBadges) svg += '<circle class="cst-flat-badge" cx="' + num(it.bx) + '" cy="' + num(it.by) + '" r="10" style="--cst-c:' + col(nd.colour) + '"/><text class="cst-flat-num" x="' + num(it.bx) + '" y="' + num(it.by + 4) + '" text-anchor="middle">' + escapeHtml(String(nd.n)) + '</text>';
    }
    if (!it.hidden) {
      svg += '<rect class="cst-flat-tag" x="' + num(it.tx) + '" y="' + num(it.ty) + '" width="' + num(it.w) + '" height="' + num(it.h) + '" rx="4"/>' +
        '<text class="cst-flat-title' + (it.badge ? '' : ' is-via') + '" x="' + num(it.tx + 4) + '" y="' + num(it.ty + 13) + '">' + escapeHtml(str(nd.title)) + '</text>';
    }
  }
  const facts = [];
  if (view === 'brain') for (const l of x.landmarks || []) facts.push(str(l.label) + (isWhole(l.count) ? ' · ' + plural(l.count, 'page', 'pages') : ''));
  else {
    for (const nd of nodes.filter((v) => v.kind === 'quoted').sort((a, b) => (a.n || 0) - (b.n || 0))) facts.push(nd.n + ' ' + str(nd.title) + (nd.unlinked ? ' — ' + CST_UNLINKED : ''));
    for (const nd of nodes.filter((v) => v.kind === 'via')) facts.push(str(nd.title));
  }
  if (!facts.length) facts.push(cstStillLabel({ view }));
  return figure('constellation', str(x.label) || cstStillLabel({ view }), svgOpen(L.width, L.height, 'cst-flat') + svg + '</svg>', facts, x);
}
