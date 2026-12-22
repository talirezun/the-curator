#!/usr/bin/env node
/**
 * test-page-language.js — OFFLINE. THE PAGE-LANGUAGE CONTRACT, kit v2
 * (phase 6, release 6.0; the visual system the owner approved on 2026-12-01).
 *
 * "If two things mean the same, they look the same." For 6.0 the contract
 * holds the KIT PARTS themselves — pages are held to it as they migrate
 * (6.1–6.5). Every check drives the REAL renderers and reads what they emit
 * (parsed by test-helpers/kit-dom.js), or recomputes a measurement from the
 * token files; none of them greps a source file for a line.
 *
 *   §1  tokens — the three brains and the five states are defined in BOTH
 *       themes; the brain accents measure ≥ 4.5:1 on --surface (recomputed);
 *       --st-work is neutral (resolves to --text-2, not the accent);
 *       --st-need IS the amber status ink.
 *   §2  AMBER ONLY FROM NEEDS-YOU — in every kit v2 stylesheet, a rule that
 *       takes --st-need / --status-attn* names `need` in its selector; and
 *       behaviourally, each part emits a need mark iff its data says a person
 *       must act.
 *   §3  the state marker — closed vocabulary (unknown kind / word THROWS),
 *       one distinct shape per kind, the word always in the markup (even the
 *       shape-only form), working is a spinning arc.
 *   §4  tag · count · filter chip — a tag carries no state colour; a count is
 *       amber only with need: true; a chip is a pressed toggle.
 *   §5  buttons — closed kinds and sizes; AI-paid ALWAYS carries its cost on
 *       the button (no price THROWS); the solid red face only inside a
 *       confirm; "…" for asks; an icon button has a name; a link navigates.
 *   §6  the ⓘ toggletip — the one info mechanism (renderInfoMark), a glyph
 *       never a word, 1–3 sentences (more THROWS).
 *   §7  icons — every icon is from the set (unknown THROWS); every glyph a v2
 *       part emits is tagged from the set.
 *   §8  the seven visuals — each emits a text alternative carrying EVERY fact
 *       of its input (numbers and words), its picture aria-hidden; bad data
 *       THROWS; "not known" is said, never drawn as 0; the readiness grid's
 *       truth rule for another computer.
 *   §9  the five bands — order, ≤ 3 figures, exactly one visual, one fix per
 *       needs-you item, the needs-you fix wins the primary, one primary per
 *       view, the record is the one fold (closed), the quiet line carries the
 *       markdown glyph and the path; the brain identity is data (labels
 *       override; the rail is Home + the three brains + Sync + Settings).
 *   §10 THE HOSTILE-STRING BATTERY (6.0 fix round, audit F4) — one hostile
 *       string through EVERY text and attribute input of EVERY new part: it
 *       must arrive escaped (proved present) and never become markup.
 *
 * The 6.0 fix round added, in place: §2 the state ↔ colour binding read
 * through a small CSS cascade both ways (needs-you is the only amber, amber
 * is only needs-you; working is neutral; each brain maps to its own accent;
 * no raw colour literal and no page-type ink outside its type), the flow
 * pill's ◆ really amber; §5 the protocol-relative href, the real `disabled`,
 * no information-worded button or link; §6 infoTip's words from the explainer
 * deck; §7 the icon set as an exact list with meanings; §8 the grid's one
 * `here` and Resumes rule, flow's "not known", the relay's whole text and its
 * window, the bars' visible floor, stackBar's purity; §9 the fix beats a
 * primary in the content, a raw glance counted, a page with no brain.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from './test-helpers/kit-dom.js';
import { marker, markerShape, MARKER_WORDS, MARKER_SHAPES, STATUS_KINDS, MARKER_KINDS } from '../src/public/next/shared/status.js';
import { tag, count, filterChip, TAG_TYPES } from '../src/public/next/shared/labels.js';
import { button, iconButton, linkButton, infoTip, costText, tipText, BUTTON_KINDS } from '../src/public/next/shared/button.js';
import { EXPLAINERS } from '../src/public/next/shared/explainers.js';
import { icon, iconBody, ICON_NAMES, ICON_MEANS, isIcon } from '../src/public/next/shared/icons.js';
import { BRAINS, BRAIN_IDS, brainTile, brainKicker, brainRail } from '../src/public/next/shared/brains.js';
import { healthRing, activityBars, stackBar, relay, stepsRail, readinessGrid, flowDiagram, cellState, singular, VIZ_KINDS, STACK_TONES, STEPS_MAX, STEP_STATES, RAIL_KINDS } from '../src/public/next/shared/viz.js';
import { pageBands, glanceBand, needsBand, recordBand, quietLine, primaryCount, GLANCE_MAX_FIGURES } from '../src/public/next/shared/bands.js';
import { row } from '../src/public/next/shared/row.js';
import { placeKitTip, KIT_TIP_MARGIN } from '../src/public/next/shared/text.js';
import { drawerContent, drawerMarkup, drawerSection, drawerFacts, trapTab, DRAWER_CLOSE } from '../src/public/next/shared/drawer.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = path.join(ROOT, 'src', 'public', 'next');
const read = (rel) => readFileSync(path.join(NEXT, rel), 'utf8');
const stripCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

let passed = 0, failed = 0;
function ok(c, m, detail) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m + (detail !== undefined ? ' — ' + String(detail).slice(0, 500) : '')); }
}
function throws(fn, m) { let t = false; try { fn(); } catch { t = true; } ok(t, m); }
function section(t) { console.log('\n' + t); }
const text = (html) => parse(html).textContent.replace(/\s+/g, ' ').trim();
/** The text a visual offers instead of its picture (the figcaption, or the words already in its markup). */
const altText = (html) => {
  const d = parse(html);
  const cap = d.querySelector('.kit-viz-alt');
  return (cap ? cap.textContent : d.textContent).replace(/\s+/g, ' ').trim();
};
const NEED_RE = /class="[^"]*\b[\w-]*need[\w-]*\b/;

const V2_CSS = ['shared/marker.css', 'shared/button.css', 'shared/viz.css', 'shared/bands.css'];

// ═══════════════════════════════════════════════════════════════════════════
section('§1  TOKENS — three brains, five states, both themes');
const colorCss = stripCss(read('tokens/color.css'));
const lightAt = colorCss.indexOf('[data-theme="light"]');
const block = (s) => { const m = {}; for (const x of s.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) m[x[1]] = x[2].trim(); return m; };
const darkOwn = block(colorCss.slice(0, lightAt));
const lightOwn = block(colorCss.slice(lightAt));
const dark = darkOwn;
const light = { ...darkOwn, ...lightOwn };
const resolve = (t, name) => {
  let v = t[name];
  if (v === undefined) throw new Error('undefined token ' + name);
  for (let i = 0; i < 10 && /^var\(/.test(v); i++) v = t[/^var\((--[a-z0-9-]+)\)$/.exec(v)[1]];
  return v;
};
const chain = (t, name) => { const out = [name]; let v = t[name]; for (let i = 0; i < 10 && v && /^var\(/.test(v); i++) { const n = /^var\((--[a-z0-9-]+)\)$/.exec(v)[1]; out.push(n); v = t[n]; } return out; };
const rgb = (v) => { const m = /^#([0-9a-f]{6})$/i.exec(v); if (!m) throw new Error('not a hex: ' + v); return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)); };
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
{
  ok(Math.abs(ratio([0, 0, 0], [255, 255, 255]) - 21) < 0.01, 'control: black on white is 21:1');
  const BRAIN_TOKENS = BRAIN_IDS.flatMap((b) => ['--brain-' + b, '--brain-' + b + '-tint', '--brain-' + b + '-line']);
  const STATE_TOKENS = ['--st-done', '--st-need', '--st-work', '--st-fail', '--st-off', '--st-wait'];
  for (const name of [...BRAIN_TOKENS, ...STATE_TOKENS]) {
    ok(darkOwn[name] !== undefined && lightOwn[name] !== undefined, name + ' is defined in BOTH theme blocks');
  }
  const want = { dark: { you: 7.13, team: 7.65, agents: 7.78 }, light: { you: 6.57, team: 5.55, agents: 6.29 } };
  for (const [theme, t] of [['dark', dark], ['light', light]]) {
    const surface = rgb(resolve(t, '--surface'));
    for (const b of BRAIN_IDS) {
      const r = ratio(rgb(resolve(t, '--brain-' + b)), surface);
      ok(r >= 4.5 && Math.abs(r - want[theme][b]) < 0.02, theme + ' --brain-' + b + ' measures ' + r.toFixed(2) + ':1 on --surface (the hand-off measured ' + want[theme][b] + ')');
    }
  }
  for (const [theme, t] of [['dark', dark], ['light', light]]) {
    ok(chain(t, '--st-work').includes('--text-2') && !chain(t, '--st-work').some((n) => /accent|violet|status-work/.test(n)),
      theme + ': working is NEUTRAL (--st-work → --text-2), not the violet accent', chain(t, '--st-work').join(' → '));
    ok(resolve(t, '--st-need') === resolve(t, '--status-attn'), theme + ': --st-need is the amber status ink');
    ok(resolve(t, '--st-done') === resolve(t, '--status-ok') && resolve(t, '--st-fail') === resolve(t, '--status-err'), theme + ': done is teal, failed is red (the measured status inks)');
  }
  ok(resolve(light, '--brain-you') !== resolve(dark, '--brain-you'), 'control: the light theme really has its own brain inks');
  // V-1 (a): the WAITING mark is a neutral grey shape at ≥ 3:1 on --surface in BOTH themes (a non-text graphic).
  for (const [theme, t] of [['dark', dark], ['light', light]]) {
    const r = ratio(rgb(resolve(t, '--st-wait')), rgb(resolve(t, '--surface')));
    ok(r >= 3, theme + ': --st-wait (the waiting dot) measures ' + r.toFixed(2) + ':1 on --surface (≥ 3:1 for a shape)');
    ok(resolve(t, '--st-wait') !== resolve(t, '--st-need') && resolve(t, '--st-wait') !== resolve(t, '--st-done'), theme + ': waiting is neither amber nor teal (neutral)');
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2  AMBER ONLY FROM NEEDS-YOU');
/** Every rule (selector + body) in a stylesheet, flat (media blocks opened). */
function rules(css) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css)) !== null) out.push({ sel: m[1].replace(/@media[^{]*\{/g, '').trim(), body: m[2] });
  return out;
}
const AMBER = /var\(--(st-need|status-attn[a-z-]*|attention[a-z-]*|summary-[0-9]+)\)/;
function amberLeaks(css) {
  return rules(stripCss(css)).filter((r) => AMBER.test(r.body) && !/need/i.test(r.sel)).map((r) => r.sel);
}
{
  ok(amberLeaks('.kit-x { color: var(--st-need); }').length === 1 && amberLeaks('.kit-x-need { color: var(--st-need); }').length === 0,
    'control: the detector flags amber on a non-need rule and passes it on a need rule');
  for (const f of V2_CSS) {
    const leaks = amberLeaks(read(f));
    ok(leaks.length === 0, f + ': every rule that paints amber names `need` in its selector', leaks.join(' | '));
  }
  // Behaviour: each part emits a need mark iff its data says so.
  ok(!NEED_RE.test(count(5)) && NEED_RE.test(count(5, { need: true })), 'count: amber only with need: true');
  ok(!NEED_RE.test(healthRing({ healthy: 20, free: 3, choice: 0 })) && NEED_RE.test(healthRing({ healthy: 20, free: 3, choice: 1 })), 'health ring: amber only when a page needs your choice');
  ok(!NEED_RE.test(stackBar({ parts: [{ label: 'a', value: 1, tone: 'summary' }] })) && NEED_RE.test(stackBar({ parts: [{ label: 'a', value: 1, tone: 'need' }] })),
    'stack bar: the summary type is a data colour, not the need mark; only the `need` tone is');
  const fl = (waiting) => flowDiagram({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A', brain: 'you' }, { id: 'b', col: 1, row: 0, title: 'B', brain: 'team' }], edges: [{ from: 'a', to: 'b', verb: 'feeds', waiting, what: 'to send' }] });
  ok(!NEED_RE.test(fl(0)) && NEED_RE.test(fl(4)), 'flow: an edge is amber only when something waits on you');
  const NOW = Date.parse('2026-12-01T12:00:00Z');
  const rl = (outside) => relay({ now: NOW, lanes: [{ id: 'm', name: 'Mac' }], saves: [{ lane: 'm', at: NOW - 3600e3, harness: 'CC', harnessName: 'Claude Code' }, { lane: 'm', at: NOW - 60e3, harness: 'AG', harnessName: 'Antigravity', outside }] });
  ok(!NEED_RE.test(rl(false)) && NEED_RE.test(rl(true)), 'relay: amber only for a save outside the chain');
  // V-1 (a): ◆ means needs you and nothing else — it is NEVER on a rail, in any kind, in any state.
  for (const st of STEP_STATES) ok(!NEED_RE.test(stepsRail({ kind: st === 'todo' ? 'preview' : 'todo', steps: [{ label: 'a', state: st }] })), 'steps rail: a "' + st + '" step is never amber');
  ok(!NEED_RE.test(stepsRail({ kind: 'wizard', steps: [{ label: 'a', state: 'done' }, { label: 'b', state: 'now' }, { label: 'c', state: 'todo' }] })), 'steps rail: a wizard is never amber');
  for (const k of MARKER_KINDS) ok(NEED_RE.test(marker(k)) === (k === 'needs-you'), 'marker "' + k + '": ' + (k === 'needs-you' ? 'amber' : 'not amber'));
}

// ── The state ↔ colour binding, read through the cascade, BOTH WAYS ────────
// A small cascade over the kit v2 sheets: an element is described by its tag,
// classes and attributes (with its ancestors); every rule whose selector
// matches it is ranked by specificity, then source order, and the winning
// value of one property is returned. Rules with a state pseudo-class (:hover,
// :focus…) never match: they are not the at-rest colour.
function cssParts(sel) {
  const tokens = sel.replace(/\s*>\s*/g, ' ').trim().split(/\s+/);
  return tokens.map((t) => {
    const pseudo = [...t.matchAll(/::?([a-z-]+)(\([^)]*\))?/g)].map((m) => m[1]);
    const base = t.replace(/::?[a-z-]+(\([^)]*\))?/g, '');
    const m = /^([a-zA-Z][a-zA-Z0-9-]*)?((?:\.[\w-]+)*)((?:\[[^\]]+\])*)$/.exec(base);
    if (!m) return null;
    return { tag: m[1] || '', cls: (m[2].match(/\.[\w-]+/g) || []).map((c) => c.slice(1)),
      attrs: (m[3].match(/\[[^\]]+\]/g) || []).map((a) => { const x = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(a); return x ? [x[1], x[2]] : ['?', '?']; }), pseudo };
  });
}
function compoundMatches(c, el) {
  if (!c) return false;
  if (c.pseudo.some((p) => !['first-child', 'before', 'after', 'not'].includes(p))) return false;
  if (c.tag && c.tag !== el.tag) return false;
  if (!c.cls.every((k) => (el.cls || []).includes(k))) return false;
  return c.attrs.every(([n, v]) => el.attrs && Object.prototype.hasOwnProperty.call(el.attrs, n) && (v === undefined || el.attrs[n] === v));
}
function selMatches(parts, chain) {
  const el = chain[chain.length - 1];
  if (!compoundMatches(parts[parts.length - 1], el)) return false;
  let i = parts.length - 2;
  for (let j = chain.length - 2; j >= 0 && i >= 0; j--) if (compoundMatches(parts[i], chain[j])) i--;
  return i < 0;
}
const specificity = (parts) => parts.reduce((s, c) => s + (c ? (c.cls.length + c.attrs.length + c.pseudo.filter((p) => p !== 'before' && p !== 'after').length) * 100 + (c.tag ? 1 : 0) : 0), 0);
/** The winning value of `prop` for the element at the end of `chain`, over `files`. */
function cascade(files, chain, prop) {
  let best = null;
  let order = 0;
  for (const f of files) {
    for (const r of rules(stripCss(read(f)))) {
      order++;
      const decl = [...r.body.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)].reverse().find((d) => d[1] === prop);
      if (!decl) continue;
      for (const one of r.sel.split(',')) {
        const parts = cssParts(one.trim());
        if (parts.some((x) => x === null) || /::(before|after)/.test(one)) continue;
        if (!selMatches(parts, chain)) continue;
        const sp = specificity(parts);
        if (!best || sp > best.sp || (sp === best.sp && order >= best.order)) best = { sp, order, value: decl[2].trim(), sel: one.trim(), file: f };
      }
    }
  }
  return best;
}
const tokenOf = (v) => { const m = /^var\((--[a-z0-9-]+)/.exec(String(v || '')); return m ? m[1] : null; };
{
  // control: the cascade ranks by specificity, not by order alone.
  ok(cascade(['shared/viz.css'], [{ tag: 'g', cls: ['kit-flow-pill', 'kit-viz-need'] }, { tag: 'rect', cls: ['kit-viz-need-fill'] }], 'fill') !== null, 'control: the cascade finds a rule');
  // F6: the ◆ inside a waiting pill is really amber (the generic pill rect rule used to win).
  const diamond = cascade(['shared/viz.css'], [{ tag: 'g', cls: ['kit-flow-pill', 'kit-viz-need'] }, { tag: 'rect', cls: ['kit-viz-need-fill'] }], 'fill');
  ok(diamond && tokenOf(diamond.value) === '--st-need', 'flow: the ◆ in a waiting pill paints --st-need (it beats `.kit-flow-pill rect`)', diamond && diamond.sel + ' → ' + diamond.value);
  const plainPill = cascade(['shared/viz.css'], [{ tag: 'g', cls: ['kit-flow-pill'] }, { tag: 'rect', cls: [] }], 'fill');
  ok(plainPill && tokenOf(plainPill.value) !== '--st-need', 'flow: a plain pill is not amber');
  // m1, state → colour: each marker kind wears ITS state token.
  const WANT = { ready: '--st-done', 'needs-you': '--st-need', working: '--st-work', off: '--st-off', unknown: '--st-off', error: '--st-fail', waiting: '--st-wait', update: '--text-2', info: '--st-off' };
  for (const k of MARKER_KINDS) {
    const c = cascade(['shared/marker.css'], [{ tag: 'span', cls: ['kit-mk', 'kit-mk-' + k] }], 'color');
    ok(c && tokenOf(c.value) === WANT[k], 'marker "' + k + '" is painted ' + WANT[k], c ? c.sel + ' → ' + c.value : 'no rule');
  }
  // …and the other way: amber belongs to needs-you ALONE. Every token that
  // resolves to the amber ink in either theme is found; across the kit v2
  // sheets, every rule that paints with one names `need` in its selector, and
  // the marker kinds that are not needs-you never resolve to it.
  const amberHex = new Set([resolve(dark, '--status-attn'), resolve(light, '--status-attn')].map((x) => x.toLowerCase()));
  const amberTokens = Object.keys(light).filter((n) => { try { return amberHex.has(String(resolve(dark, n)).toLowerCase()) || amberHex.has(String(resolve(light, n)).toLowerCase()); } catch { return false; } });
  ok(amberTokens.includes('--st-need') && amberTokens.includes('--status-attn'), 'control: the amber tokens are found by VALUE (' + amberTokens.join(', ') + ')');
  const amberByValue = (css) => rules(stripCss(css)).filter((r) => [...r.body.matchAll(/var\((--[a-z0-9-]+)/g)].some((m) => amberTokens.includes(m[1])) && !/need/i.test(r.sel)).map((r) => r.sel);
  for (const f of V2_CSS) ok(amberByValue(read(f)).length === 0, f + ': no rule outside a need selector paints with a token that IS amber', amberByValue(read(f)).join(' | '));
  for (const k of MARKER_KINDS.filter((x) => x !== 'needs-you')) {
    const c = cascade(['shared/marker.css'], [{ tag: 'span', cls: ['kit-mk', 'kit-mk-' + k] }], 'color');
    const tok = c && tokenOf(c.value);
    ok(tok && !amberHex.has(String(resolve(dark, tok)).toLowerCase()) && !amberHex.has(String(resolve(light, tok)).toLowerCase()), 'marker "' + k + '" is never amber in either theme');
  }
  const work = cascade(['shared/marker.css'], [{ tag: 'span', cls: ['kit-mk', 'kit-mk-working'] }], 'color');
  ok(work && chain(dark, tokenOf(work.value)).includes('--text-2') && chain(light, tokenOf(work.value)).includes('--text-2'), 'working is NEUTRAL in the rule as well as the token (it resolves to --text-2)');
  // No raw colour in a kit v2 sheet: every colour is a token, so the binding above is the whole story.
  const RAW = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;
  for (const f of V2_CSS) {
    const raw = rules(stripCss(read(f))).filter((r) => RAW.test(r.body)).map((r) => r.sel);
    ok(raw.length === 0, f + ': no raw colour literal (every colour is a token)', raw.join(' | '));
  }
  ok(RAW.test('fill: #FFB020') && RAW.test('color: rgb(255 0 0)') && !RAW.test('fill: var(--st-need)'), 'control: the raw-colour reader sees a hex and an rgb()');
  // The page-type inks are DATA colours: --type-X only in a rule about type X.
  for (const f of V2_CSS) {
    const stray = [];
    for (const r of rules(stripCss(read(f)))) for (const m of r.body.matchAll(/var\(--type-(entity|concept|summary)\)/g)) if (!new RegExp('-' + m[1] + '\\b').test(r.sel)) stray.push(r.sel + ' uses --type-' + m[1]);
    ok(stray.length === 0, f + ': a page-type ink appears only on its own type', stray.join(' | '));
  }
  // Each brain maps to ITS OWN accent (the accent's one switch).
  for (const id of BRAIN_IDS) {
    const el = [{ tag: 'article', cls: [], attrs: { 'data-brain': id } }];
    const got = ['--brain', '--brain-tint', '--brain-line'].map((p) => cascade(['shared/bands.css'], el, p));
    ok(got[0] && got[0].value === 'var(--brain-' + id + ')' && got[1] && got[1].value === 'var(--brain-' + id + '-tint)' && got[2] && got[2].value === 'var(--brain-' + id + '-line)',
      'data-brain="' + id + '" wears --brain-' + id + ' (accent, tint and line)', got.map((g) => g && g.value).join(', '));
  }
  // m9: the wide pictures are never scaled down (their words would shrink below the ramp); they scroll in their figure.
  for (const k of ['relay', 'flow']) {
    const mw = cascade(['shared/viz.css'], [{ tag: 'figure', cls: ['kit-viz', 'kit-viz-' + k] }, { tag: 'svg', cls: ['kit-viz-svg'] }], 'max-width');
    const ox = cascade(['shared/viz.css'], [{ tag: 'figure', cls: ['kit-viz', 'kit-viz-' + k] }], 'overflow-x');
    ok(mw && mw.value === 'none' && ox && ox.value === 'auto', k + ': its picture keeps 1:1 size (max-width: none) and scrolls inside its figure', (mw && mw.value) + ' / ' + (ox && ox.value));
  }
  const ringSvg = cascade(['shared/viz.css'], [{ tag: 'figure', cls: ['kit-viz', 'kit-viz-ring'] }, { tag: 'svg', cls: ['kit-viz-svg'] }], 'max-width');
  ok(ringSvg && ringSvg.value === '100%', 'control: a small picture still fits its cell (max-width: 100%)');
  // Words drawn inside a picture measure ≥ 4.5:1 on --surface in BOTH themes (m9: the relay's day labels).
  for (const cls of ['kit-viz-t-fig', 'kit-viz-t-cap', 'kit-viz-t-name', 'kit-viz-t-tick', 'kit-viz-t-mono', 'kit-viz-need-text']) {
    const c = cascade(['shared/viz.css'], [{ tag: 'text', cls: [cls] }], 'fill');
    const tok = c && tokenOf(c.value);
    for (const [theme, t] of [['dark', dark], ['light', light]]) {
      const r = tok ? ratio(rgb(resolve(t, tok)), rgb(resolve(t, '--surface'))) : 0;
      ok(r >= 4.5, theme + ': ' + cls + ' (' + tok + ') measures ' + r.toFixed(2) + ':1 on --surface');
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3  THE STATE MARKER — shape + colour + word, closed');
{
  // v4.11.1 (V-1 a): the marker kinds are the chip's six PLUS the marker-only `waiting` (the v1 chip is not widened).
  ok(JSON.stringify(MARKER_KINDS) === JSON.stringify(STATUS_KINDS.concat(['waiting', 'update', 'info'])) && JSON.stringify(Object.keys(MARKER_WORDS)) === JSON.stringify(MARKER_KINDS),
    'the marker kinds are the status kinds plus the marker-only "waiting", "update" and "info" (v4.17.0 §3.7)', MARKER_KINDS.join());
  ok(Object.isFrozen(MARKER_WORDS) && MARKER_KINDS.every((k) => Object.isFrozen(MARKER_WORDS[k])), 'the words are frozen');
  ok(new Set(MARKER_KINDS.map((k) => MARKER_SHAPES[k])).size === MARKER_KINDS.length, 'every state has its own SHAPE (never colour alone)');
  {
    // The waiting mark: a FILLED dot with no tick and no ring — told from ready (✓ cut) and off (hollow ring) by shape.
    const w = MARKER_SHAPES.waiting;
    ok(/<circle[^>]*fill="currentColor"/.test(w) && !/kit-mk-cut|stroke=/.test(w) && !/<path/.test(w), 'waiting: a filled dot — no tick cut, no ring stroke', w);
    ok(/fill="none"/.test(MARKER_SHAPES.off) && /kit-mk-cut/.test(MARKER_SHAPES.ready), 'control: off is a hollow ring and ready carries the tick cut');
    ok(text(marker('waiting', { word: 'people sent since', count: 2, countFirst: true })) === '2 people sent since' && text(marker('waiting', { word: 'person sent since', count: 1, countFirst: true })) === '1 person sent since', 'waiting: the caller’s count form reads "2 people sent since"');
    ok(text(marker('needs-you', { count: 3 })) === 'Needs you 3', 'control: a count still follows the word by default');
    throws(() => marker('waiting', { word: 'Nothing wrong' }), 'waiting: an off-list word THROWS');
    throws(() => marker('waiting', { word: 'Needs you' }), 'waiting: another kind’s word THROWS');
  }
  for (const k of MARKER_KINDS) {
    for (const w of MARKER_WORDS[k]) ok(text(marker(k, { word: w })) === w, k + ' says "' + w + '"');
    const solo = parse(marker(k, { solo: true }));
    ok(solo.querySelector('.visually-hidden') && solo.textContent.trim() === MARKER_WORDS[k][0], k + ': the shape-only form still carries its word for a screen reader');
  }
  throws(() => marker('done'), 'an unknown kind THROWS');
  throws(() => marker('ready', { word: 'All good' }), 'a word outside the kind THROWS');
  throws(() => marker('error', { word: 'Ready' }), 'another kind’s word THROWS');
  throws(() => markerShape('amber'), 'an unknown shape THROWS');
  ok(text(marker('needs-you', { count: 3 })) === 'Needs you 3', 'needs you with a count: "Needs you 3"');
  throws(() => marker('needs-you', { count: -1 }), 'a negative count THROWS');
  throws(() => marker('needs-you', { count: 1.5 }), 'a fractional count THROWS');
  ok(/kit-mk-spin/.test(marker('working')) && !/is-running/.test(marker('working', { word: 'In progress' })) && /is-running/.test(marker('working', { word: 'Checking…' })), 'a state (In progress) stands still; work in flight (Checking…) is marked running');
  ok(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.kit-mk\.is-running \.kit-mk-spin\s*\{\s*animation:\s*none/.test(stripCss(read('shared/marker.css'))),
    'the running arc stands still under reduced motion');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4  TAG · COUNT · FILTER CHIP — one job each');
{
  ok(JSON.stringify(TAG_TYPES) === '["entity","concept","summary"]', 'a tag may carry only the page-type data dot');
  throws(() => tag({ label: 'x', type: 'needs-you' }), 'a tag with a state THROWS');
  throws(() => tag({ label: 'x', type: 'ready' }), 'a tag with another state THROWS');
  throws(() => tag({}), 'a tag with no label THROWS');
  ok(text(tag({ label: '<b>admin</b>' })) === '<b>admin</b>' && !parse(tag({ label: '<b>x</b>' })).querySelector('b'), 'a tag label is escaped');
  ok(text(count(3527)) === '3,527', 'a count is a fmtCount figure');
  ok(text(count(3, { need: true })) === '3 need you', 'a need count says "need you" to a screen reader');
  throws(() => count(-1), 'a negative count THROWS');
  throws(() => count(2.5), 'a fractional count THROWS');
  throws(() => count('3'), 'a count that is not a number THROWS');
  const chip = parse(filterChip({ id: 'need', label: 'Needs you', on: true }));
  const b = chip.querySelector('button');
  ok(b && b.getAttribute('aria-pressed') === 'true' && b.getAttribute('data-kit-filter') === 'need', 'a chip is a pressed toggle button (aria-pressed)');
  ok(parse(filterChip({ id: 'a', label: 'All' })).querySelector('button').getAttribute('aria-pressed') === 'false', 'an off chip says so');
  throws(() => filterChip({ label: 'x' }), 'a chip with no id THROWS');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5  BUTTONS — five kinds, two sizes, the price ON the button');
{
  ok(JSON.stringify(BUTTON_KINDS) === '["primary","secondary","destructive","quiet"]', 'the kinds (AI-paid is a modifier, icon and link their own parts)');
  const face = (o) => parse(button(o)).querySelector('button').getAttribute('class');
  ok(/\bbtn-primary\b/.test(face({ kind: 'primary', label: 'Fix' })) && /\bbtn-secondary\b/.test(face({ kind: 'secondary', label: 'x' }))
    && /\bbtn-danger\b/.test(face({ kind: 'destructive', label: 'x' })) && /\bbtn-ghost\b/.test(face({ kind: 'quiet', label: 'x' })), 'each kind takes the shell’s tier face');
  ok(/\bbtn-xs\b/.test(face({ kind: 'secondary', size: 'sm', label: 'x' })) && !/\bbtn-xs\b/.test(face({ kind: 'secondary', label: 'x' })), 'sm is 28 px (btn-xs), md the default 32');
  throws(() => button({ kind: 'danger', label: 'x' }), 'an unknown kind THROWS');
  throws(() => button({ kind: 'primary', size: 'lg', label: 'x' }), 'an unknown size THROWS');
  throws(() => button({ kind: 'primary' }), 'a button with no label THROWS');
  // AI-paid
  const paid = button({ kind: 'secondary', label: 'Suggest links', paid: { usd: 0.003 } });
  ok(/^Suggest links\s*≈ \$0\.003$/.test(text(paid)) && /data-icon="spark"/.test(paid), 'AI-paid: the spark, the label and the price ON the button ("≈ $0.003")', text(paid));
  ok(text(button({ kind: 'primary', label: 'Send 23', paid: { low: 0.02, high: 0.11 } })).endsWith('≈ $0.020–$0.11'), 'AI-paid: a range says both ends');
  throws(() => button({ kind: 'secondary', label: 'Suggest', paid: {} }), 'AI-paid with no price THROWS');
  throws(() => button({ kind: 'secondary', label: 'Suggest', paid: true }), 'AI-paid given as a bare flag (no price object) THROWS');
  throws(() => button({ kind: 'secondary', label: 'Suggest', paid: 0.003 }), 'AI-paid given as a bare number THROWS (the price is {usd} or {low, high})');
  throws(() => button({ kind: 'secondary', label: 'Suggest', paid: { usd: NaN } }), 'AI-paid with an unreadable price THROWS');
  throws(() => button({ kind: 'secondary', label: 'Suggest', paid: { usd: -1 } }), 'AI-paid with a negative price THROWS');
  throws(() => button({ kind: 'secondary', label: 'Suggest', paid: { low: 0.2, high: 0.1 } }), 'AI-paid with low > high THROWS');
  throws(() => button({ kind: 'quiet', label: 'x', paid: { usd: 0.01 } }), 'AI-paid on a quiet button THROWS');
  throws(() => button({ kind: 'destructive', label: 'x', paid: { usd: 0.01 } }), 'AI-paid on a destructive button THROWS');
  // L6 (v4.11.2 fix round): the zero reads "free" and a bound gains no ≈ (costReadout's rule);
  // a TINY price is still never "free".
  ok(costText({ usd: 0 }) === 'free' && costText({ usd: 0.00002 }) === '< $0.0001', 'a tiny price is never shown as free ("< $0.0001"); a free model\'s zero reads "free"');
  // Destructive
  throws(() => button({ kind: 'destructive', label: 'Delete', solid: true }), 'the solid red face outside a confirm THROWS');
  ok(/\bbtn-danger-solid\b/.test(face({ kind: 'destructive', label: 'Delete', solid: true, inConfirm: true })), 'the solid red face inside its confirm');
  throws(() => button({ kind: 'primary', label: 'x', solid: true, inConfirm: true }), 'only a destructive button has a solid face');
  ok(text(button({ kind: 'destructive', label: 'Remove', asks: true })) === 'Remove…' && text(button({ kind: 'primary', label: 'Fix it…', asks: true })) === 'Fix it…', '"…" says it asks first (never doubled)');
  // Icon button and link
  throws(() => iconButton({ icon: 'more' }), 'an icon button with no name THROWS');
  ok(parse(iconButton({ icon: 'more', label: 'More' })).querySelector('button').getAttribute('aria-label') === 'More', 'an icon button is named');
  throws(() => iconButton({ icon: 'nope', label: 'x' }), 'an icon button with an unknown icon THROWS');
  const ln = parse(linkButton({ label: 'GitHub', href: 'https://github.com/', external: true })).querySelector('a');
  ok(ln && ln.getAttribute('rel') === 'noopener noreferrer' && /data-icon="ext"/.test(linkButton({ label: 'GitHub', href: 'https://github.com/', external: true })), 'an external link is a real link with ↗');
  throws(() => linkButton({ label: 'x', href: 'javascript:alert(1)' }), 'an unsafe href THROWS');
  ok(!/btn-primary|btn-secondary/.test(linkButton({ label: 'Open Backup' })), 'a link never wears a button face');
  // m6: a "relative" href may not leave the app.
  for (const h of ['//evil.example/x', '/\\evil.example', '/\\/evil.example', 'javascript:alert(1)', 'data:text/html,x', 'vbscript:x', 'evil.example']) {
    throws(() => linkButton({ label: 'x', href: h }), 'an off-site or script href THROWS: ' + JSON.stringify(h));
  }
  for (const h of ['/next/#sync', './guide.html', '../docs/x', '#section', 'https://github.com/']) {
    ok(parse(linkButton({ label: 'x', href: h })).querySelector('a').getAttribute('href') === h, 'a safe href is kept: ' + JSON.stringify(h));
  }
  // m9: disabled is the REAL attribute (a press cannot fire), plus aria-disabled for the face.
  const dis = parse(button({ kind: 'primary', label: 'Send', disabled: true })).querySelector('button');
  ok(dis && dis.hasAttribute('disabled') && dis.getAttribute('aria-disabled') === 'true', 'disabled: true sets the real `disabled` attribute (and aria-disabled)');
  ok(!parse(button({ kind: 'primary', label: 'Send' })).querySelector('button').hasAttribute('disabled'), 'control: an enabled button has no disabled attribute');
  // m8: a button or link is never an information affordance.
  for (const w of ['How this works', 'Learn more', 'What is this?', 'About this', 'Why?', 'How it works ›']) {
    throws(() => linkButton({ label: w }), 'a link labelled "' + w + '" THROWS (information is the ⓘ)');
    throws(() => button({ kind: 'secondary', label: w }), 'a button labelled "' + w + '" THROWS');
  }
  ok(!!linkButton({ label: 'Open the user guide' }) && !!button({ kind: 'secondary', label: 'Show how' }), 'control: an ordinary navigation or action label renders');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6  THE ⓘ TOGGLETIP — the one information affordance');
{
  const html = infoTip({ id: 'tip-a', key: 'context.memory', more: { label: 'More' } });
  const d = parse(html);
  const btn = d.querySelector('[data-tx-info="tip-a"]');
  const panel = d.querySelector('[id="tip-a"]');
  ok(btn && btn.getAttribute('aria-expanded') === 'false' && btn.getAttribute('aria-controls') === 'tip-a' && btn.getAttribute('aria-label') === EXPLAINERS['context.memory'].label,
    'the ⓘ is shared/text.js’s one mechanism (data-tx-info, aria-expanded, aria-controls) and is named by its explainer entry');
  // m8: the words are the explainer deck's, never free prose.
  const lead = EXPLAINERS['context.memory'].lead.replace(/\*\*/g, '');
  ok(panel && panel.querySelector('[data-explainer="context.memory"]') && panel.querySelector('[data-explainer="context.memory"]').textContent === lead,
    'the toggletip says its explainer entry’s lead, word for word');
  throws(() => infoTip({ id: 'x', text: 'Free prose, even a cost: $4.' }), 'infoTip with free `text` THROWS (no prose, no cost behind an ⓘ)');
  throws(() => infoTip({ id: 'x', key: 'context.memory', text: 'x' }), 'infoTip with a key AND text THROWS');
  throws(() => infoTip({ id: 'x', key: 'context.memory', label: 'Mine' }), 'infoTip with its own label THROWS (the entry names it)');
  throws(() => infoTip({ id: 'x', key: 'no.such-entry' }), 'infoTip with an unknown key THROWS');
  throws(() => infoTip({ id: 'x', key: 'toString' }), 'infoTip with a prototype key THROWS');
  ok(Object.keys(EXPLAINERS).every((k) => !!infoTip({ id: 'tip-' + k.replace(/\./g, '-'), key: k })), 'every explainer entry can be a toggletip (its lead is 1–3 sentences)');
  ok(btn && btn.textContent.trim() === '' && /<svg/.test(html), 'it is a glyph, never a word');
  ok(panel && panel.getAttribute('hidden') !== null && panel.getAttribute('role') === 'group', 'the panel starts closed');
  ok(d.querySelector('.kit-tip') && /\.kit-tip > \[role="group"\]\s*\{[^}]*position:\s*absolute/.test(stripCss(read('shared/button.css'))), 'it floats in a kit-tip anchor (never sends the page down)');
  ok(d.querySelector('[data-kit-tip-more]') && /More/.test(d.querySelector('[data-kit-tip-more]').textContent), '"More ›" continues in the drawer');
  // m9: the floating toggletip is kept inside the window (placeKitTip, on open and restore).
  const stand = (left, width, inTip = true) => {
    const p = { style: { left: '', maxWidth: '' }, parentElement: { classList: { contains: (c) => inTip && c === 'kit-tip' } } };
    p.getBoundingClientRect = () => ({ left, right: left + width, width });
    return p;
  };
  const nearRight = stand(300, 300);
  ok(placeKitTip(nearRight, 375) === 300 + 300 - (375 - KIT_TIP_MARGIN) && /calc\(-8px - 233px\)/.test(nearRight.style.left) && nearRight.style.maxWidth === (375 - 2 * KIT_TIP_MARGIN) + 'px',
    'toggletip: an ⓘ near the right edge at 375 px moves its panel left by exactly the overflow, width capped', JSON.stringify(nearRight.style));
  const tooWide = stand(20, 500);
  ok(placeKitTip(tooWide, 375) === 20 - KIT_TIP_MARGIN, 'toggletip: it never moves past the left margin');
  const fits = stand(40, 300);
  ok(placeKitTip(fits, 1440) === 0 && fits.style.left === '', 'toggletip: a panel that fits is left where it is');
  ok(placeKitTip(stand(300, 300, false), 375) === 0, 'toggletip: a panel outside a kit-tip anchor (the header’s, in flow) is never moved');
  throws(() => tipText('One. Two. Three. Four.'), 'four sentences THROWS (1–3, the rest goes in the drawer)');
  ok(!!tipText('One. Two. Three.'), 'three sentences render');
  throws(() => tipText(''), 'no text THROWS');
  ok(!/<img/.test(tipText('<img src=x>')) && tipText('**Now** is `x`.') === '<b>Now</b> is <code>x</code>.', 'its words are escaped first, then the explainer’s micro-markup');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7  ICONS — one set, closed');
{
  ok(ICON_NAMES.length >= 30 && ICON_NAMES.every((n) => typeof ICON_MEANS[n] === 'string'), 'every icon has its meaning (' + ICON_NAMES.length + ' icons)');
  // m2: THE SET IS CLOSED BY THIS LIST. A new icon is added here, with its
  // meaning, in the same change — or this check is red.
  const ICON_SET = {
    you: 'your brain', team: 'team’s brain', agents: 'agents’ brain', page: 'page', source: 'source', domain: 'domain', project: 'project',
    harness: 'agent harness', curator: 'the Curator', folder: 'folder', computer: 'computer', phone: 'phone and web', cloud: 'your cloud',
    server: 'your server', storage: 'storage', globe: 'web address', ask: 'a question', tick: 'an answer',   // v4.22.0: what stands in your cloud, and what travels there (shared/live-steps.js)
    handoff: 'save / handoff', repair: 'repair', spark: 'AI suggestion', choice: 'your choice',
    sync: 'sync', markdown: 'markdown', git: 'git', person: 'person', invite: 'invite', key: 'key', lock: 'lock', send: 'send', pull: 'pull',
    chat: 'chat', home: 'home', gear: 'settings', merge: 'merge', undo: 'undo', link: 'link', info: 'info', chev: 'opens', down: 'expand',
    more: 'more', x: 'close', plus: 'add', copy: 'copy', ext: 'external', clock: 'time', search: 'search',
    lasso: 'select pages',   // Amendment 7 (owner Q2, 2026-12-06): the ONE added entry
    // v4.17.0 (§3.6, package K): `curator` — the route mark for "through The Curator" — sits after `harness`.
    // v4.21.0 (owner H4): `folder` — a skills folder on the Agent harnesses tab — sits after `curator`.
    widen: 'make wider', narrow: 'make narrower',   // A33 (v4.17.1): the Setup panel's one width toggle
  };
  ok(JSON.stringify(ICON_NAMES) === JSON.stringify(Object.keys(ICON_SET)), 'the icon set is EXACTLY the listed ' + Object.keys(ICON_SET).length + ' names, in order', ICON_NAMES.join(','));
  ok(JSON.stringify(ICON_MEANS) === JSON.stringify(ICON_SET), 'and each means exactly what the list says');
  for (const n of ['you', 'team', 'agents', 'page', 'source', 'domain', 'project', 'harness', 'computer', 'handoff', 'repair', 'spark', 'choice', 'sync', 'markdown', 'git', 'person', 'invite', 'key', 'send', 'pull', 'chat', 'home', 'merge', 'undo', 'link', 'info', 'chev', 'more', 'copy', 'ext', 'clock']) {
    ok(isIcon(n), 'the set has "' + n + '" (system.md §5)');
  }
  for (const n of ICON_NAMES) {
    const s = icon(n, { size: 20 });
    ok(/viewBox="0 0 24 24"/.test(s) && /stroke-width="1.6"/.test(s) && /aria-hidden="true"/.test(s) && s.includes('data-icon="' + n + '"'), n + ': 24 grid, 1.6 stroke, decorative, tagged');
  }
  ok(/role="img" aria-label="Your brain"/.test(icon('you', { label: 'Your brain' })), 'a labelled icon is an image with a name');
  throws(() => icon('rocket'), 'an unknown icon THROWS');
  throws(() => iconBody(''), 'an empty name THROWS');
  throws(() => row({ title: 'x', icon: 'rocket' }), 'a row with an unknown icon THROWS');
  ok(/class="kit-row-ic"/.test(row({ title: 'x', icon: 'page' })) && row({ title: 'x' }) === row({ title: 'x', icon: undefined }), 'a row’s icon tile is from the set; without one the row is unchanged');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8  THE SEVEN VISUALS — every fact is also text');
const NOW = Date.parse('2026-12-01T12:00:00Z');
const H = 3600e3, D = 24 * H;
const GRID = {
  computers: [{ id: 'mac', name: 'This Mac', here: true }, { id: 'mini', name: 'Studio Mini', here: false }],
  harnesses: [{ id: 'cc', name: 'Claude Code' }, { id: 'ag', name: 'Antigravity' }],
  cells: {
    cc: { mac: { connected: 'done', skills: 'done', project: 'done', saved: 'done' }, mini: { connected: 'done', skills: 'unknown', project: 'done', saved: 'done' } },
    ag: { mac: { connected: 'done', skills: 'needs-you', project: 'done', saved: 'off' }, mini: null },
  },
};
{
  const all = {
    ring: healthRing({ healthy: 17, free: 4, choice: 2 }),
    bars: activityBars({ unit: 'saves', buckets: [{ label: 'Mon', n: 2 }, { label: 'Tue', n: null }, { label: 'today', n: 5 }] }),
    stack: stackBar({ unit: 'pages', parts: [{ label: 'Entities', value: 12, tone: 'entity' }, { label: 'Concepts', value: 7, tone: 'concept' }] }),
    relay: relay({ now: NOW, lanes: [{ id: 'mac', name: 'This Mac' }], saves: [{ lane: 'mac', at: NOW - 8 * 60e3, harness: 'CC', harnessName: 'Claude Code' }] }),
    steps: stepsRail({ steps: [{ label: 'Send', state: 'done' }, { label: 'Invite', state: 'now' }] }),
    grid: readinessGrid(GRID),
    flow: flowDiagram({ nodes: [{ id: 'a', col: 0, row: 0, title: 'Early Computing', brain: 'you' }], edges: [] }),
  };
  ok(JSON.stringify(Object.keys(all)) === JSON.stringify(VIZ_KINDS), 'the seven, by name');
  for (const k of VIZ_KINDS) {
    const d = parse(all[k]);
    const root = d.querySelector('[data-viz="' + k + '"]');
    const svgs = d.querySelectorAll('svg.kit-viz-svg');
    ok(root && [...svgs].every((s) => s.getAttribute('aria-hidden') === 'true'), k + ': a kit-viz figure whose picture (if any) is aria-hidden');
    ok(altText(all[k]).length > 10, k + ': carries a text alternative', altText(all[k]));
  }
  // 1 · ring
  const r = altText(all.ring);
  ok(/17 of 23 pages healthy/.test(r) && /4 pages can be repaired for free/.test(r) && /2 pages need your choice/.test(r), 'ring: all three figures and the total, in words', r);
  ok(/Not checked yet\.$/.test(altText(healthRing({ unknown: true }))) && !/healthy/.test(altText(healthRing({ unknown: true }))) && !/0 of/.test(altText(healthRing({ unknown: true }))), 'ring: not checked is SAID, never a ring of zeros');
  throws(() => healthRing({ healthy: -1, free: 0, choice: 0 }), 'ring: a negative count THROWS');
  throws(() => healthRing({ healthy: 1, free: 0 }), 'ring: a missing count THROWS');
  // 1b · THE CENTRE ALWAYS FITS (owner bug, v4.11.1: "3,521/3,537" on a 3,537-page
  // domain crossed the ring's stroke). The centre is the FLOORED share of pages
  // that are fine — never 100% unless all are, "<1%" (never 0%) when some are —
  // over "healthy"; at most 4 characters at ANY count; the exact numbers live
  // in the legend and the text alternative, never in the centre.
  {
    const centreOf = (h) => [...String(h).matchAll(/<text class="kit-viz-t-fig kit-ring-c-fig"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1].replace(/&lt;/g, '<'));
    const capOf = (h) => (/<text class="kit-viz-t-cap kit-ring-c-cap"[^>]*>([^<]*)<\/text>/.exec(String(h)) || [])[1];
    const bad = [];
    for (const total of [5, 999, 3537, 120000]) {
      const splits = [[total, 0, 0], [total - 1, 1, 0], [total - 1, 0, 1], [Math.floor(total / 2), total - Math.floor(total / 2), 0], [1, 0, total - 1], [0, total, 0], [0, 0, total], [Math.floor(total * 0.999), 0, total - Math.floor(total * 0.999)]];
      if (total === 3537) splits.push([3521, 10, 6]);
      for (const [healthy, free, choice] of splits) {
        const h = healthRing({ healthy, free, choice });
        const c = centreOf(h);
        const want = healthy === total ? '100%' : healthy === 0 ? '0%' : (Math.floor(healthy * 100 / total) === 0 ? '<1%' : Math.floor(healthy * 100 / total) + '%');
        const okk = c.length === 1 && c[0] === want && c[0].length <= 4 && /^(100|[1-9]?\d|<1)%$/.test(c[0]) && !(c[0] === '100%' && healthy !== total)
          && !/\//.test(c[0]) && capOf(h) === 'healthy'
          && new RegExp(healthy.toLocaleString('en-US') + ' of ' + total.toLocaleString('en-US') + ' pages? healthy').test(altText(h));
        if (!okk) bad.push(total + ':' + [healthy, free, choice].join('/') + ' → ' + JSON.stringify(c) + ' want ' + want);
      }
    }
    ok(!bad.length, 'ring centre: the floored share of fine pages, ≤ 4 characters, never 100% unless all fine, "<1%" not "0%" when some are — at 5, 999, 3,537 and 120,000 pages (exact figures in the text alternative)', bad.slice(0, 4).join(' | '));
    ok(centreOf(healthRing({ healthy: 3521, free: 10, choice: 6 }))[0] === '99%' && centreOf(healthRing({ healthy: 1, free: 0, choice: 119999 }))[0] === '<1%' && centreOf(healthRing({ healthy: 119999, free: 1, choice: 0 }))[0] === '99%',
      'ring centre: the owner\'s domain reads "99%", one fine page in 120,000 reads "<1%", 119,999 of 120,000 reads "99%" (never a rounded-up 100%)');
    // Geometry: the widest centre ("100%") at the ring's own 16-unit size stays inside the inner circle.
    const css = readFileSync(path.join(ROOT, 'src/public/next/shared/viz.css'), 'utf8');
    const figPx = Number((/\.kit-viz-ring \.kit-ring-c-fig \{ font-size: (\d+(?:\.\d+)?)px; \}/.exec(css) || [])[1]);
    const capPx = Number((/\.kit-viz-ring \.kit-ring-c-cap \{ font-size: (\d+(?:\.\d+)?)px; \}/.exec(css) || [])[1]);
    // r = 88/2 − 9 = 35, stroke 11 → inner radius 29.5. A generous sans advance: digits 0.62 em, "%" 0.9 em, letters 0.6 em.
    const inner = 29.5;
    const figW = figPx * (3 * 0.62 + 0.9);
    const figTop = 0.51 * 88 - figPx * 0.75;
    const capW = capPx * 7 * 0.6;
    const capBot = 0.66 * 88 + capPx * 0.25;
    const halfChord = (y) => Math.sqrt(Math.max(0, inner * inner - (y - 44) * (y - 44)));
    ok(figPx > 0 && capPx > 0 && figW / 2 < halfChord(figTop) && capW / 2 < halfChord(capBot),
      'ring centre: "100%" (' + figW.toFixed(1) + ' units) and "healthy" (' + capW.toFixed(1) + ') fit the inner circle at their own heights (chords ' + (2 * halfChord(figTop)).toFixed(1) + ' / ' + (2 * halfChord(capBot)).toFixed(1) + ') — sized in the ring\'s own units, not the app\'s font scale');
  }
  // 2 · bars
  const b = altText(all.bars);
  ok(/Mon: 2 saves/.test(b) && /Tue: not known/.test(b) && /today \(newest\): 5 saves/.test(b) && /7 saves/.test(b), 'bars: every bucket, an unknown one as "not known", and the total', b);
  ok(/kit-bar-unk/.test(all.bars) && /kit-bar-new/.test(all.bars), 'bars: the unknown bucket is drawn dashed; the newest wears the brain');
  ok(/At least/.test(altText(activityBars({ unit: 'saves', lowerBound: true, buckets: [{ label: 'x', n: 3 }] }))), 'bars: a tail read says "at least"');
  throws(() => activityBars({ unit: 'saves', buckets: [{ label: 'x', n: -2 }] }), 'bars: a negative count THROWS');
  throws(() => activityBars({ buckets: [{ label: 'x', n: 1 }] }), 'bars: no unit THROWS');
  // 3 · stack
  const s = altText(all.stack);
  ok(/Entities: 12 pages \(63%\)/.test(s) && /Concepts: 7 pages \(37%\)/.test(s) && /19 pages/.test(s), 'stack: every part with its share, and the whole', s);
  ok(/Brief: ≈50k tokens \(25%\)\. ?Of ≈200k tokens; ≈150k tokens left\./.test(altText(stackBar({ unit: 'tokens', total: 200000, parts: [{ label: 'Brief', value: 50000, tone: 'brain' }] }))), 'stack: a budget says each part, the whole and what is left');
  throws(() => stackBar({ parts: [{ label: 'x', value: 1, tone: 'amber' }] }), 'stack: an unknown tone THROWS (' + STACK_TONES.join(', ') + ')');
  throws(() => stackBar({ total: 1, parts: [{ label: 'x', value: 2, tone: 'done' }] }), 'stack: parts over the total THROW');
  // 4 · relay
  const relayFull = relay({ now: NOW, lanes: [{ id: 'mac', name: 'This Mac' }, { id: 'mini', name: 'Studio Mini' }], saves: [
    { lane: 'mac', at: NOW - 3 * D, harness: 'CC', harnessName: 'Claude Code' },
    { lane: 'mini', at: NOW - 2 * D, harness: 'CX', harnessName: 'Codex' },
    { lane: 'mini', at: NOW - D, harness: 'AG', harnessName: 'Antigravity', outside: true, note: 'handoffs of “main”' },
    { lane: 'mac', at: NOW - 8 * 60e3, harness: 'CC', harnessName: 'Claude Code' }], next: { label: 'next session' } });
  const rt = altText(relayFull);
  // RE-POINTED (6.1 fix round, S2): a note never "resumes" (that is a
  // harness's state on a computer); the latest is the note the next session opens.
  ok(/Latest save: Claude Code on This Mac, 8 min ago — the handoff the next agent continues from\./.test(rt) && !/resumes/.test(rt), 'relay: the latest is DERIVED (newest save in the chain) and said — the handoff the next agent continues from', rt);
  ok(/3 saves in the chain/.test(rt) && /Codex on Studio Mini, 2 days ago/.test(rt) && /Claude Code on This Mac, 3 days ago/.test(rt), 'relay: every save in the chain, with harness, computer and age');
  ok(/Needs you: Antigravity on Studio Mini saved outside the chain, 1 day ago \(handoffs of “main”\)/.test(rt), 'relay: the save outside the chain is said as needs-you with why');
  ok(/At least 1 save/.test(altText(relay({ now: NOW, partial: true, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'm', at: NOW - H, harness: 'CC', harnessName: 'Claude Code' }] }))), 'relay: a partial read says "at least"');
  ok(/starts fresh/.test(altText(relay({ now: NOW, lanes: [{ id: 'm', name: 'M' }], saves: [] }))), 'relay: no save yet is said');
  throws(() => relay({ now: NOW, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'x', at: NOW, harness: 'CC', harnessName: 'C' }] }), 'relay: a save on an unknown lane THROWS');
  throws(() => relay({ now: NOW, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'm', at: NOW, harness: 'CLAUDE', harnessName: 'C' }] }), 'relay: a monogram over 3 letters THROWS');
  throws(() => relay({ lanes: [{ id: 'm', name: 'M' }], saves: [] }), 'relay: no `now` THROWS');
  // S1 / F1 (audit 2026-12-01): THE RELAY'S GEOMETRY, read off the generated
  // SVG. An off-chain save is drawn OFF its lane's line, never under or over
  // another node, and no caption prints over another — for a save under
  // another name 1 minute, 1 hour and 1 day before the latest, on ONE
  // computer (the common case) and at a phone's width.
  {
    const geom = (html) => {
      const svg = (/<svg[\s\S]*?<\/svg>/.exec(html) || [''])[0];
      const nodes = [...svg.matchAll(/<circle class="kit-relay-save([^"]*)" cx="([-\d.]+)" cy="([-\d.]+)" r="([\d.]+)"/g)]
        .map((m) => ({ out: /kit-viz-need/.test(m[1]), latest: /is-latest/.test(m[1]), x: +m[2], y: +m[3], r: +m[4] }));
      const lines = [...svg.matchAll(/<line class="kit-relay-lane"[^>]* y1="([-\d.]+)"/g)].map((m) => +m[1]);
      const caps = [...svg.matchAll(/<text class="kit-viz-t-(cap|tick)([^"]*)" x="([-\d.]+)" y="([-\d.]+)"(?: text-anchor="(\w+)")?>([^<]*)<\/text>/g)].map((m) => {
        const tw = m[6].replace(/&[a-z#0-9]+;/g, '_').length * (m[1] === 'tick' ? 6.6 : 6.4);
        const x = +m[3]; const y = +m[4]; const a = m[5] || 'start';
        const x0 = a === 'end' ? x - tw : a === 'middle' ? x - tw / 2 : x;
        return { t: m[6], x0, x1: x0 + tw, y0: y - 10, y1: y + 3 };
      });
      return { nodes, lines, caps };
    };
    const faults = [];
    for (const width of [660, 480]) {
      for (const [gap, name] of [[60e3, '1 minute'], [3600e3, '1 hour'], [D, '1 day']]) {
        const latestAt = NOW - 8 * 60e3;
        const html = relay({ now: NOW, width, from: NOW - 7 * D, lanes: [{ id: 'mac', name: 'This Mac' }], next: { label: 'next session' },
          ticks: [{ at: NOW - 5 * D, label: 'Wed' }, { at: NOW - 3 * D, label: 'Fri' }, { at: NOW, label: 'now' }], saves: [
            { lane: 'mac', at: NOW - 3 * D, harness: 'CC', harnessName: 'Claude Code' },
            { lane: 'mac', at: latestAt - gap - 4 * 3600e3, harness: 'AG', harnessName: 'Antigravity' },
            { lane: 'mac', at: latestAt - gap, harness: 'AG', harnessName: 'Antigravity', outside: true, note: 'handoffs of “main”' },
            { lane: 'mac', at: latestAt, harness: 'CC', harnessName: 'Claude Code' }] });
        const g = geom(html);
        const tag = width + ' px, ' + name + ' before the latest: ';
        const out = g.nodes.filter((n) => n.out);
        if (out.length !== 1) faults.push(tag + 'the off-chain node is not drawn (' + out.length + ')');
        for (const n of out) if (g.lines.some((y) => Math.abs(y - n.y) < n.r + 2)) faults.push(tag + 'the off-chain node sits ON a lane\'s line');
        for (let i = 0; i < g.nodes.length; i++) for (let j = i + 1; j < g.nodes.length; j++) {
          const a = g.nodes[i]; const b = g.nodes[j];
          if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r) faults.push(tag + 'two nodes cover each other ' + JSON.stringify([a, b]));
        }
        for (let i = 0; i < g.caps.length; i++) for (let j = i + 1; j < g.caps.length; j++) {
          const a = g.caps[i]; const b = g.caps[j];
          if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) faults.push(tag + 'captions "' + a.t + '" and "' + b.t + '" print over each other');
        }
        if (!g.caps.some((c) => /handoffs of/.test(c.t))) faults.push(tag + 'the note under the off-chain save is not drawn');
      }
    }
    ok(faults.length === 0, 'relay geometry: an off-chain save is OFF the line, no node covers another, no caption prints over another (1 min / 1 hr / 1 day before the latest; 660 and 480 px)', faults.join('\n'));
    // A crowd of off-chain saves (two harnesses under another name an hour
    // apart): the nodes stand apart, no note prints over another, and the
    // text alternative still says both.
    const two = relay({ now: NOW, width: 660, from: NOW - 7 * D, lanes: [{ id: 'mac', name: 'This Mac' }], next: { label: 'next session' }, saves: [
      { lane: 'mac', at: NOW - 3 * D, harness: 'CC', harnessName: 'Claude Code' },
      { lane: 'mac', at: NOW - 3 * 3600e3, harness: 'AG', harnessName: 'Antigravity', outside: true, note: 'handoffs of “main”' },
      { lane: 'mac', at: NOW - 2 * 3600e3, harness: 'CX', harnessName: 'Codex', outside: true, note: 'handoffs of “antigravity”' },
      { lane: 'mac', at: NOW - 10 * 60e3, harness: 'CC', harnessName: 'Claude Code' }] });
    const g2 = geom(two);
    const over = [];
    for (let i = 0; i < g2.caps.length; i++) for (let j = i + 1; j < g2.caps.length; j++) {
      const a = g2.caps[i]; const b = g2.caps[j];
      if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) over.push(a.t + ' / ' + b.t);
    }
    const near = g2.nodes.filter((n) => n.out);
    ok(over.length === 0 && near.length === 2 && Math.abs(near[0].x - near[1].x) >= near[0].r + near[1].r
      && /handoffs of “main”/.test(altText(two)) && /handoffs of “antigravity”/.test(altText(two)),
      'relay: two off-chain saves an hour apart stand apart; no note prints over another; the text says both', over.join(' | ') + ' ' + JSON.stringify(near));
    // R1 (re-audit 2026-12-02): A BURST OF SAVES. Agents save every few
    // minutes; on a 7-day line a node is hours wide. Read off the generated
    // SVG, for 3, 5 and 13 saves inside an hour, 30 in a day and a realistic
    // week of 18, at 660 and 480 px: no node covers another; the latest is
    // drawn at its own time and is the rightmost; read right to left, the
    // nodes hold the saves newest to oldest (x order is time order); a count
    // node ("×k") holds k saves and the text alternative names each of them;
    // the nodes hold every save exactly once, and the text lists every save.
    {
      const burst = (mins, width) => {
        const saves = mins.map((m, i) => ({ lane: 'mac', at: NOW - m * 60e3, harness: 'S' + String(i).padStart(2, '0'), harnessName: 'H' + String(i).padStart(2, '0') }));
        const html = relay({ now: NOW, width, from: NOW - 7 * D, lanes: [{ id: 'mac', name: 'This Mac' }], next: { label: 'next session' },
          ticks: [{ at: NOW - 5 * D, label: 'Wed' }, { at: NOW, label: 'now' }], saves });
        const svg = (/<svg[\s\S]*?<\/svg>/.exec(html) || [''])[0];
        const nodes = [...svg.matchAll(/<circle class="kit-relay-save([^"]*)" cx="([-\d.]+)" cy="([-\d.]+)" r="([\d.]+)"[^>]*?(?: data-count="(\d+)")?\/>\s*<text[^>]*>([^<]*)<\/text>/g)]
          .map((m) => ({ latest: /is-latest/.test(m[1]), count: /kit-relay-count/.test(m[1]), x: +m[2], y: +m[3], r: +m[4], k: m[5] ? +m[5] : 1, label: m[6] }));
        const facts = [...parse(html).querySelectorAll('.kit-viz-facts li')].map((li) => li.textContent);
        const countFacts = facts.filter((t) => /^Drawn as one node marked/.test(t));
        return { mins, saves, html, nodes, facts, countFacts };
      };
      const faults = [];
      const worlds = [['3 in an hour', [5, 25, 45]], ['5 in an hour', [3, 15, 27, 39, 51]],
        ['13 in an hour', Array.from({ length: 13 }, (_, i) => 2 + i * 4.5)], ['30 in a day', Array.from({ length: 30 }, (_, i) => 5 + i * 47)],
        ['a week of 18', [8, 40, 95, 300, 1500, 1520, 1560, 2900, 2930, 4300, 4310, 4340, 4400, 5800, 7200, 7230, 8600, 9900]]];
      let counted = 0;
      for (const width of [660, 480]) {
        for (const [name, mins] of worlds) {
          const b = burst(mins, width);
          const tag = width + ' px, ' + name + ': ';
          const N = mins.length;
          for (let i = 0; i < b.nodes.length; i++) for (let j = i + 1; j < b.nodes.length; j++) {
            const p = b.nodes[i]; const q = b.nodes[j];
            if (Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r) faults.push(tag + 'two nodes cover each other ' + JSON.stringify([p, q]));
          }
          const lat = b.nodes.filter((n) => n.latest);
          const pwid = width - (width < 560 ? 104 : 132) - 110;
          const natLatest = (width < 560 ? 104 : 132) + ((7 * D - Math.min(...mins) * 60e3) / (7 * D)) * pwid;
          if (lat.length !== 1 || Math.abs(lat[0].x - natLatest) > 0.5) faults.push(tag + 'the latest is not drawn at its own time');
          if (b.nodes.some((n) => n.x > lat[0].x)) faults.push(tag + 'a node is drawn right of the latest');
          // No save drawn on its own sits more than about a day (or one node's
          // width, whichever is more) left of its time: the rest go into a count.
          const L0 = width < 560 ? 104 : 132; const dayPx = pwid / 7;
          for (const n of b.nodes.filter((q) => !q.count && !q.latest)) {
            const i = +n.label.slice(1); const nat = L0 + ((7 * D - mins[i] * 60e3) / (7 * D)) * pwid;
            if (nat - n.x > Math.max(dayPx, 40) + 0.5) faults.push(tag + 'save ' + i + ' is drawn ' + Math.round(nat - n.x) + ' px left of its time (a day is ' + Math.round(dayPx) + ' px)');
          }
          // The saves each node holds, read right to left.
          const counts = b.nodes.filter((n) => n.count);
          if (counts.length !== b.countFacts.length) { faults.push(tag + counts.length + ' count nodes, ' + b.countFacts.length + ' count facts'); continue; }
          let ci = 0;
          const held = b.nodes.map((n) => {
            if (!n.count) return { x: n.x, ids: [+n.label.slice(1)] };
            const fact = b.countFacts[ci++];
            const ids = [...fact.matchAll(/H(\d\d) 1\b/g)].map((m) => +m[1]);
            if (n.label !== '×' + n.k) faults.push(tag + 'a count node reads "' + n.label + '" for ' + n.k + ' saves');
            if (!fact.includes('“×' + n.k + '”') || !fact.includes(n.k + ' saves') || ids.length !== n.k) faults.push(tag + 'the text does not name the count node\'s ' + n.k + ' saves: ' + fact);
            if (!/from .+ to .+/.test(fact)) faults.push(tag + 'the count node\'s span is not said: ' + fact);
            counted++;
            return { x: n.x, ids };
          }).sort((p, q) => q.x - p.x);
          const order = held.flatMap((hh) => hh.ids.sort((p, q) => p - q));
          const want = mins.map((_, i) => i); // index 0 is the newest
          if (JSON.stringify(order) !== JSON.stringify(want)) faults.push(tag + 'right to left the nodes do not hold the saves newest to oldest, each once: ' + JSON.stringify(order));
          if (b.nodes.reduce((a, n) => a + n.k, 0) !== N) faults.push(tag + 'the nodes hold ' + b.nodes.reduce((a, n) => a + n.k, 0) + ' saves, not ' + N);
          const listed = b.facts.filter((t) => /^H\d\d on This Mac, /.test(t)).length;
          if (listed !== N || !b.facts.some((t) => t.startsWith(N + ' saves in the chain'))) faults.push(tag + 'the text lists ' + listed + ' of ' + N + ' saves');
        }
      }
      ok(faults.length === 0 && counted >= 8, 'relay burst (R1): 3, 5, 13 saves in an hour, 30 in a day, a week of 18, at 660 and 480 px — no node covers another, the latest at its time and rightmost, x order is time order, count nodes sum to every save and the text names each (' + counted + ' count nodes)', faults.slice(0, 8).join('\n'));
      // The latest at the very start of its line (every save at one instant):
      // the time line starts a node in, so the count still has room on its left.
      const same = relay({ now: NOW, width: 480, lanes: [{ id: 'mac', name: 'This Mac' }], saves: [0, 1, 2, 3].map((i) => ({ lane: 'mac', at: NOW - 6 * H, harness: 'CC', harnessName: 'Claude Code' })) });
      const sx = [...same.matchAll(/<circle class="kit-relay-save([^"]*)" cx="([-\d.]+)"[^>]*?(?: data-count="(\d+)")?\/>/g)].map((m) => ({ x: +m[2], k: m[3] ? +m[3] : 1 }));
      ok(sx.length === 2 && sx.every((n) => n.x >= 104) && Math.abs(sx[0].x - sx[1].x) >= 27 && sx[0].k + sx[1].k === 4,
        'relay burst (R1): four saves at one instant at the line\'s start — the latest and a "×3" both on the line, apart', JSON.stringify(sx));
    }
    // A save ahead of this computer's clock is drawn at "now", never over the "next" node (m11).
    const ahead = geom(relay({ now: NOW, width: 660, lanes: [{ id: 'm', name: 'M' }], next: { label: 'next session' }, saves: [
      { lane: 'm', at: NOW - D, harness: 'CC', harnessName: 'Claude Code' }, { lane: 'm', at: NOW + D, harness: 'CX', harnessName: 'Codex' }] }));
    ok(ahead.nodes.every((n) => n.x <= 660 - 110 + 0.5), 'relay: a save dated ahead of this computer\'s clock is drawn at "now", never right of it (m11)', JSON.stringify(ahead.nodes));
    // Time marks never print over each other: a crowd of day marks on a narrow figure keeps "now".
    const crowd = geom(relay({ now: NOW, width: 480, from: NOW - 30 * D, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'm', at: NOW - 6 * D, harness: 'CC', harnessName: 'C' }],
      ticks: Array.from({ length: 8 }, (_, i) => ({ at: NOW - (8 - i) * D, label: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon'][i] })).concat([{ at: NOW, label: 'now' }]) }));
    const ticks = crowd.caps.filter((c) => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun|now)$/.test(c.t));
    ok(ticks.some((c) => c.t === 'now') && ticks.every((a, i) => ticks.every((b, j) => i === j || !(a.x0 < b.x1 && b.x0 < a.x1))), 'relay: time marks that would touch are left out, "now" kept', ticks.map((c) => c.t).join());
  }
  // 5 · steps
  const st = text(stepsRail({ steps: [{ label: 'Send', state: 'done' }, { label: 'Invite', state: 'now' }, { label: 'Combine', state: 'todo' }, { label: 'Get updates', state: 'working' }] }));
  ok(/Step 1 of 4, Send: done/.test(st) && /Step 2 of 4, Invite: you are here/.test(st) && /Step 3 of 4, Combine: to do/.test(st) && /Get updates: working/.test(st), 'steps: each step says its place, label and state in words', st);
  throws(() => stepsRail({ steps: Array.from({ length: STEPS_MAX + 1 }, (_, i) => ({ label: 's' + i, state: 'todo' })) }), 'steps: more than ' + STEPS_MAX + ' THROWS');
  throws(() => stepsRail({ steps: [{ label: 'a', state: 'green' }] }), 'steps: an unknown state THROWS');
  // ── V-1 (a), v4.11.1: ONE rail part, three kinds, its own box (picture s1) ──
  ok(JSON.stringify(RAIL_KINDS) === JSON.stringify(['todo', 'wizard', 'preview']) && JSON.stringify(STEP_STATES) === JSON.stringify(['done', 'now', 'working', 'error', 'todo', 'unseen']), 'steps: the kinds and the step states are the closed lists');
  const S4 = [{ label: 'The invite', state: 'done' }, { label: 'Your GitHub token', state: 'now' }, { label: 'What you share', state: 'todo' }, { label: 'Join', state: 'todo' }];
  for (const kind of RAIL_KINDS) {
    const h = stepsRail({ kind, steps: kind === 'preview' ? S4.map((x) => ({ ...x, state: 'todo' })) : S4 });
    const d = parse(h);
    const box = d.querySelector('.kit-steps-box');
    ok(box && box.getAttribute('data-rail-kind') === kind && box.querySelector('ol[data-viz="steps"]'), kind + ': the rail draws its OWN box around the list');
  }
  const boxB = cascade(['shared/viz.css'], [{ tag: 'div', cls: ['kit-steps-box'] }], 'border');
  const boxR = cascade(['shared/viz.css'], [{ tag: 'div', cls: ['kit-steps-box'] }], 'border-radius');
  const boxP = cascade(['shared/viz.css'], [{ tag: 'div', cls: ['kit-steps-box'] }], 'padding');
  ok(boxB && /solid var\(--border/.test(boxB.value) && boxR && /var\(--radius/.test(boxR.value) && boxP, 'steps: the box has a border, a radius and padding (shared/viz.css)', [boxB && boxB.value, boxR && boxR.value, boxP && boxP.value].join(' / '));
  // RETIRED and refused shapes.
  throws(() => stepsRail({ vertical: true, steps: [{ label: 'a', state: 'todo' }] }), 'steps: `vertical` THROWS (retired: one shape)');
  throws(() => stepsRail({ vertical: false, steps: [{ label: 'a', state: 'todo' }] }), 'steps: `vertical` THROWS even when false');
  throws(() => stepsRail({ steps: [{ label: 'a', state: 'now' }, { label: 'b', state: 'now' }] }), 'steps: two `now` steps THROW');
  throws(() => stepsRail({ steps: [{ label: 'a', state: 'done' }, { label: 'b', state: 'needs-you' }] }), 'steps: a ◆ (needs-you) step THROWS');
  throws(() => stepsRail({ steps: [{ label: 'a', state: 'needs-you' }, { label: 'b', state: 'needs-you' }] }), 'steps: two ◆ steps THROW');
  throws(() => stepsRail({ kind: 'checks', steps: [{ label: 'a', state: 'todo' }] }), 'steps: an unknown kind THROWS');
  for (const bad of ['done', 'now', 'working', 'error']) throws(() => stepsRail({ kind: 'preview', steps: [{ label: 'a', state: bad }, { label: 'b', state: 'todo' }] }), 'steps: a preview with a "' + bad + '" step THROWS');
  throws(() => stepsRail({ kind: 'wizard', steps: [{ label: 'a', state: 'done' }, { label: 'b', state: 'todo' }] }), 'steps: a wizard with no `now` THROWS');
  // The step now: a RING in the brain colour, never ◆.
  const todoH = stepsRail({ steps: S4 });
  const nowLi = parse(todoH).querySelector('li[data-step-state="now"]');
  ok(nowLi && nowLi.querySelector('svg.kit-steps-now') && nowLi.getAttribute('aria-current') === 'step' && !/kit-mk-needs-you|kit-viz-need/.test(todoH), 'todo: the step now is a ring (aria-current="step"), never ◆');
  const ringC = cascade(['shared/viz.css'], [{ tag: 'svg', cls: ['kit-steps-now'] }], 'color');
  ok(ringC && /^var\(--brain, var\(--accent\)\)$/.test(ringC.value), 'the ring wears the brain colour', ringC && ringC.value);
  ok(/stroke="currentColor"/.test(todoH) && /r="3.2" fill="currentColor"/.test(todoH), 'the ring has a filled centre (picture s1)');
  ok(!/is-later/.test(todoH) && !/kit-steps-count/.test(todoH) && !/Step \d of \d/.test(text(todoH).replace(/Step \d of \d, /g, '')), 'todo: every step at full contrast (nothing dimmed) and no visible "Step N of M"');
  ok(parse(todoH).querySelector('li.is-done svg.kit-mk-ready'), 'todo: a done step is ✓');
  // Preview: numbers only, nothing marked, no ring.
  const prevH = stepsRail({ kind: 'preview', steps: S4.map((x) => ({ ...x, state: 'todo' })) });
  ok(!/kit-steps-now|aria-current|is-later|kit-mk-/.test(prevH) && (prevH.match(/kit-steps-num/g) || []).length === 4, 'preview: four numbers, no ring, nothing marked');
  // Wizard: "Step N of M" on the rail, and the steps AFTER now dimmed.
  const wizH = stepsRail({ kind: 'wizard', steps: S4 });
  const wd = parse(wizH);
  const cnt = wd.querySelector('.kit-steps-count');
  ok(cnt && cnt.textContent.trim() === 'Step 2 of 4' && cnt.parent.classList.contains('kit-steps-box'), 'wizard: a visible "Step 2 of 4" on the rail, inside its box');
  const lis = [...wd.querySelectorAll('li.kit-steps-item')];
  ok(lis.map((li) => li.classList.contains('is-later')).join() === 'false,false,true,true', 'wizard: only the steps after the step now are dimmed', lis.map((li) => li.className).join(' | '));
  const dimC = cascade(['shared/viz.css'], [{ tag: 'li', cls: ['kit-steps-item', 'is-later'] }, { tag: 'span', cls: ['kit-steps-label'] }], 'color');
  const fullC = cascade(['shared/viz.css'], [{ tag: 'li', cls: ['kit-steps-item', 'is-todo'] }, { tag: 'span', cls: ['kit-steps-label'] }], 'color');
  ok(dimC && fullC && dimC.value !== fullC.value && /--text-3/.test(dimC.value) && /^var\(--text\)$/.test(fullC.value), 'the dimmed label is --text-3; a to-do step stays --text (full contrast)', (dimC && dimC.value) + ' vs ' + (fullC && fullC.value));
  ok(/Step 3 of 4, What you share: to do/.test(text(wizH)), 'wizard: the screen-reader words stay');
  // 6 · grid
  const g = text(all.grid);
  ok(/Claude Code/.test(g) && /This Mac/.test(g) && /Studio Mini/.test(g), 'grid: every harness and computer named');
  ok(/Connected: done\. Knows The Curator: unknown here\. Knows this project: done\. Read or saved here: done\./.test(g), 'grid: every pip of a cell said in words', g);
  ok(/Needs you/.test(g) && /Knows The Curator: needs you/.test(g), 'grid: a cell that needs you says which check');
  ok(/No record of Antigravity on Studio Mini/.test(g), 'grid: an empty cell is said, not left blank');
  ok(parse(all.grid).querySelector('table caption') && parse(all.grid).querySelectorAll('th[scope="row"]').length === 2, 'grid: a real table with a caption and row headers');
  ok(cellState({ connected: 'done', skills: 'done', project: 'done', saved: 'done' }).word === 'Can continue' && cellState({ connected: 'unknown', skills: 'unknown', project: 'unknown', saved: 'unknown' }).word === 'Unknown'
    && cellState({ connected: 'done', skills: 'done', project: 'done', saved: 'off' }).word === 'Not yet' && cellState({ connected: 'needs-you', skills: 'done', project: 'done', saved: 'done' }).kind === 'needs-you',
    'grid: the cell’s state is DERIVED from its pips (needs you wins; saved = Can continue)');
  const elsewhere = (cell) => () => readinessGrid({ computers: [{ id: 'm', name: 'Mini', here: false }], harnesses: [{ id: 'h', name: 'H' }], cells: { h: { m: cell } } });
  throws(elsewhere({ connected: 'done', skills: 'done', project: 'done', saved: 'done' }), 'grid TRUTH: another computer’s skills cannot be known (B2 deferred) — THROWS');
  throws(elsewhere({ connected: 'done', skills: 'unknown', project: 'unknown', saved: 'off' }), 'grid TRUTH: "connected" elsewhere without a save there THROWS');
  throws(elsewhere({ connected: 'done', skills: 'unknown', project: 'done', saved: 'needs-you' }), 'grid TRUTH: "knows this project" elsewhere from a save under another name THROWS');
  ok(!!elsewhere({ connected: 'done', skills: 'unknown', project: 'unknown', saved: 'needs-you' })(), 'grid: a save under another name elsewhere proves only "connected"');
  ok(!!elsewhere({ connected: 'unknown', skills: 'unknown', project: 'unknown', saved: 'unknown' })(), 'grid: all-unknown elsewhere renders (said "Unknown")');
  // F4 (audit 2026-12-01): another computer never "Resumes" — what a save
  // there proves is said in the past tense, with its age.
  {
    const old = elsewhere({ connected: 'done', skills: 'unknown', project: 'done', saved: 'done', at: NOW - 61 * D })();
    const t0 = text(old);
    ok(!/Can continue/.test(t0) && /Saved\s*2 months ago/.test(t0), 'grid: another computer\'s cell says "Saved ‹age›" (its last save), never "Can continue"', t0);
    const here = text(readinessGrid({ computers: [{ id: 'h', name: 'This Mac', here: true }], harnesses: [{ id: 'x', name: 'X' }], cells: { x: { h: { connected: 'done', skills: 'done', project: 'done', saved: 'done' } } } }));
    ok(/Can continue/.test(here), 'CONTROL: this computer\'s cell with all four checks says "Can continue"', here);
  }
  throws(() => readinessGrid({ ...GRID, cells: { cc: { mac: { connected: 'yes', skills: 'done', project: 'done', saved: 'done' } } } }), 'grid: an unknown pip THROWS');
  // 7 · flow
  const fd = flowDiagram({ nodes: [{ id: 'd', col: 0, row: 0.5, title: 'Early Computing', brain: 'you' }, { id: 't', col: 1, row: 0, title: 'Lab Notes', brain: 'team' }, { id: 'p', col: 1, row: 1, title: 'exhibit-site', brain: 'agents', sub: 'reads it' }],
    edges: [{ from: 'd', to: 't', verb: 'feeds', waiting: 23, what: 'to send' }, { from: 'd', to: 'p', verb: 'is read by' }] });
  const ft = altText(fd);
  ok(/Early Computing \(Your brain\)/.test(ft) && /Lab Notes \(Team’s brain\)/.test(ft) && /exhibit-site \(Agents’ brain\): reads it/.test(ft), 'flow: every node with its brain', ft);
  ok(/Early Computing feeds Lab Notes\. Needs you: 23 to send\./.test(ft) && /Early Computing is read by exhibit-site\./.test(ft), 'flow: every edge as a sentence; the waiting one says needs you and the count');
  throws(() => flowDiagram({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A', brain: 'brand' }] }), 'flow: an unknown brain THROWS');
  throws(() => flowDiagram({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A', icon: 'rocket' }] }), 'flow: an icon outside the set THROWS');
  throws(() => flowDiagram({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A' }], edges: [{ from: 'a', to: 'b', verb: 'feeds' }] }), 'flow: an edge to an unknown node THROWS');
  throws(() => flowDiagram({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A' }, { id: 'b', col: 1, row: 0, title: 'B' }], edges: [{ from: 'a', to: 'b', verb: 'loves' }] }), 'flow: an unknown verb THROWS');
  // ── 6.0 fix round pins ──
  // 1 · ring with no pages: no "0/0 healthy" in the picture.
  ok(!/0\/0/.test(healthRing({ healthy: 0, free: 0, choice: 0 })) && /No pages yet/.test(altText(healthRing({ healthy: 0, free: 0, choice: 0 }))), 'ring: no pages draws no "0/0 healthy" and says "No pages yet"');
  // 2 · bars (m4): a floor is marked in the PICTURE and the words.
  const exact = activityBars({ unit: 'saves', buckets: [{ label: 'Mon', n: 2 }, { label: 'Tue', n: 0 }] });
  const floor = activityBars({ unit: 'saves', lowerBound: true, buckets: [{ label: 'Mon', n: 2 }, { label: 'Tue', n: 0 }] });
  const pic = (h) => h.slice(h.indexOf('<svg'), h.indexOf('</svg>'));
  ok(pic(exact) !== pic(floor) && /kit-bar-floor/.test(floor) && !/kit-bar-floor/.test(exact), 'bars: a floor (lowerBound) is marked in the picture, so it never looks exact');
  ok((floor.match(/kit-bar-floor/g) || []).length === 2, 'bars: every counted bucket of a floor carries the mark');
  const ft2 = altText(floor);
  ok(/Mon: at least 2 saves\./.test(ft2) && /Tue \(newest\): none in what was read\./.test(ft2) && !/at least 0/i.test(ft2), 'bars: per bucket "at least N", a zero bucket "none in what was read", never "at least 0"', ft2);
  ok(/Mon: 2 saves\./.test(altText(exact)) && /Tue \(newest\): 0 saves\./.test(altText(exact)), 'control: an exact read says exact figures');
  ok(singular('entries') === 'entry' && singular('saves') === 'save' && singular('pushes') === 'push' && singular('ingests') === 'ingest' && singular('boxes') === 'box',
    'bars: the singular of a unit ("entries" → "entry", not "entrie")');
  ok(/1 entry\./.test(altText(activityBars({ unit: 'entries', buckets: [{ label: 'x', n: 1 }] }))), 'bars: "1 entry"');
  // 3 · stack (m7): a PURE function — the same data, the same markup.
  const sb = { label: 'L', unit: 'tokens', total: 200000, parts: [{ label: 'Brief', value: 2100, tone: 'brain' }] };
  ok(stackBar(sb) === stackBar(sb), 'stack: the same data draws byte-identical markup (no module counter)');
  ok(stackBar(sb) !== stackBar({ ...sb, parts: [{ label: 'Brief', value: 2200, tone: 'brain' }] }), 'control: different data draws different markup');
  throws(() => stackBar({ unit: 'toString', parts: [{ label: 'x', value: 1, tone: 'done' }] }), 'stack: a prototype key is not a unit');
  // 4 · relay (m3): the text says everything drawn; the window holds every save.
  const rlx = relay({ now: NOW, lanes: [{ id: 'mac', name: 'This Mac', sub: 'studio-laptop' }, { id: 'mini', name: 'Studio Mini' }],
    saves: [{ lane: 'mac', at: NOW - 2 * H, harness: 'CC', harnessName: 'Claude Code' }],
    ticks: [{ at: NOW - D, label: 'Mon' }, { at: NOW, label: 'today' }], next: { label: 'next session' }, from: NOW - 2 * D });
  const rxt = altText(rlx);
  ok(/Lane This Mac \(studio-laptop\): 1 save\./.test(rxt) && /Lane Studio Mini: no save\./.test(rxt), 'relay: each lane is said with its sub line, and a lane with no save is named', rxt);
  ok(/Time marks: Mon, today\./.test(rxt) && /Next: next session\./.test(rxt), 'relay: the time marks and the "next" label are in the text');
  throws(() => relay({ now: NOW, from: NOW - D, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'm', at: NOW - 3 * D, harness: 'CC', harnessName: 'Claude Code' }] }), 'relay: a save older than `from` THROWS (never drawn at a negative x)');
  const xs = [...relay({ now: NOW, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'm', at: NOW - 3 * D, harness: 'CC', harnessName: 'C' }, { lane: 'm', at: NOW - D, harness: 'AG', harnessName: 'A', outside: true }] }).matchAll(/ c?x="(-?[\d.]+)"/g)].map((m) => Number(m[1]));
  ok(xs.length > 0 && xs.every((x) => x >= 0), 'relay: without `from`, nothing is drawn left of the figure');
  // 6 · grid (F2): one `here`, strict boolean; Resumes only when nothing is off.
  const g2 = (computers, cell) => () => readinessGrid({ computers, harnesses: [{ id: 'h', name: 'H' }], cells: { h: Object.fromEntries(computers.map((c) => [c.id, cell])) } });
  const ALL = { connected: 'done', skills: 'done', project: 'done', saved: 'done' };
  throws(g2([{ id: 'mac', name: 'Mac', here: true }, { id: 'mini', name: 'Mini', here: true }], ALL), 'grid TRUTH: two computers marked `here: true` THROWS (the app runs on one)');
  // A non-boolean `here` THROWS even with cells that would be truthful
  // elsewhere — it is refused for what it is, not caught by the truth rule.
  const UNK = { connected: 'unknown', skills: 'unknown', project: 'unknown', saved: 'unknown' };
  ok(!!g2([{ id: 'mac', name: 'Mac', here: false }], UNK)() && !!g2([{ id: 'mac', name: 'Mac' }], UNK)(), 'control: here false or left out, with unknown cells, renders');
  throws(g2([{ id: 'mac', name: 'Mac', here: 'true' }], UNK), 'grid TRUTH: `here: "true"` (a string) THROWS');
  throws(g2([{ id: 'mac', name: 'Mac', here: 'false' }], UNK), 'grid TRUTH: `here: "false"` (a string) THROWS');
  throws(g2([{ id: 'mac', name: 'Mac', here: 1 }], UNK), 'grid TRUTH: `here: 1` THROWS');
  throws(g2([{ id: 'mac', name: 'Mac', here: null }], UNK), 'grid TRUTH: `here: null` THROWS');
  throws(g2([{ id: 'mini', name: 'Mini' }], ALL), 'grid TRUTH: `here` left out is ANOTHER computer — the truth rule applies (skills known there THROWS)');
  ok(!!g2([{ id: 'mac', name: 'Mac', here: true }, { id: 'mini', name: 'Mini' }], { connected: 'unknown', skills: 'unknown', project: 'unknown', saved: 'unknown' })(), 'control: one here, one left out, renders');
  ok(cellState({ connected: 'off', skills: 'off', project: 'off', saved: 'done' }).kind !== 'ready', 'grid: a save with every check off does NOT read Can continue');
  ok(cellState({ connected: 'off', skills: 'done', project: 'done', saved: 'done' }).word === 'Not connected', 'grid: an old save after the connection was removed reads "Not connected", never green');
  ok(cellState({ connected: 'done', skills: 'off', project: 'done', saved: 'done' }).word === 'Not set up' && cellState({ connected: 'done', skills: 'done', project: 'off', saved: 'done' }).kind === 'off', 'grid: a save with skills or instructions off reads "Not set up"');
  ok(cellState({ connected: 'done', skills: 'unknown', project: 'done', saved: 'done' }).word === 'Can continue', 'control: a save elsewhere with the unknowable check unknown still Can continue');
  const offHere = text(readinessGrid({ computers: [{ id: 'mac', name: 'Mac', here: true }], harnesses: [{ id: 'h', name: 'H' }], cells: { h: { mac: { connected: 'off', skills: 'done', project: 'done', saved: 'done' } } } }));
  ok(/Not connected/.test(offHere) && !/Can continue/.test(offHere), 'grid: the rendered cell says "Not connected", not "Can continue"');
  // 7 · flow (F3): waiting null is NOT KNOWN — drawn and said differently from 0 and from absent.
  const fw = (waiting) => flowDiagram({ nodes: [{ id: 'd', col: 0, row: 0, title: 'Domain', brain: 'you' }, { id: 't', col: 1, row: 0, title: 'Lab', brain: 'team' }], edges: [{ from: 'd', to: 't', verb: 'feeds', what: 'to send', ...(waiting === 'absent' ? {} : { waiting }) }] });
  const fNull = fw(null), fZero = fw(0), fAbsent = fw('absent');
  ok(fNull !== fZero && fZero !== fAbsent && fNull !== fAbsent, 'flow: null, 0 and absent draw three different figures');
  ok(pic(fNull) !== pic(fZero) && pic(fNull) !== pic(fAbsent), 'flow: not known differs in the PICTURE, not only the words');
  ok(/kit-flow-edge is-unknown/.test(fNull) && /stroke-dasharray/.test(pic(fNull).split('kit-flow-node')[0]) && !NEED_RE.test(fNull), 'flow: not known is a dashed grey edge, never amber');
  ok(/How many are to send is not known\./.test(altText(fNull)) && />not known</.test(fNull), 'flow: not known is SAID ("How many are to send is not known.") and the pill reads "not known"', altText(fNull));
  ok(/Nothing to send\./.test(altText(fZero)) && !/not known/.test(altText(fZero)) && !/Needs you/.test(altText(fZero)), 'flow: 0 is said "Nothing to send."');
  ok(/Domain feeds Lab\.$/.test(altText(fAbsent)) && !/not known|Nothing|Needs you/.test(altText(fAbsent)), 'flow: absent says only the edge', altText(fAbsent));
  throws(() => fw(-1), 'flow: a negative waiting THROWS');
  throws(() => fw('3'), 'flow: a string waiting THROWS');
  // Every glyph a v2 part emits is from the set.
  const emitted = Object.values(all).join('') + fd + button({ kind: 'secondary', label: 'x', paid: { usd: 0.01 } }) + brainRail({}) + quietLine({ path: 'x/' });
  const tagged = [...emitted.matchAll(/data-icon="([^"]*)"/g)].map((m) => m[1]);
  ok(tagged.length > 5 && tagged.every(isIcon), 'every glyph the v2 parts emit is from the set (' + tagged.length + ' checked)');
  ok(!/<svg class="kit-ic"(?![^>]*data-icon=)/.test(emitted), 'no kit icon is emitted without its set name');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9  THE FIVE BANDS, AND THE BRAINS AS DATA');
{
  const ring = healthRing({ healthy: 1, free: 0, choice: 0 });
  const fix = button({ kind: 'primary', size: 'sm', label: 'Fix it', asks: true });
  const base = {
    brain: 'agents', place: 'Projects', title: 'exhibit-site', sentence: 'Claude Code saved 8 min ago.',
    info: infoTip({ id: 'pi', key: 'context.page' }),
    actions: button({ kind: 'secondary', label: 'Connect an agent harness' }),
    glance: glanceBand({ visual: ring, figures: [{ label: 'Saves', value: 6 }] }),
    needs: needsBand({ items: [{ reason: 'Antigravity saved under another name', fix }] }),
    tabs: '<div class="kit-tabs-probe">tabs</div>', content: '<div class="kit-content-probe">rows</div>',
    record: recordBand({ label: 'History', count: 4, bodyHtml: 'x' }),
    quiet: quietLine({ path: 'domains/work/state/' }),
  };
  const html = pageBands(base);
  const at = (needle) => html.indexOf(needle);
  const order = [at('kit-band-kicker'), at('kit-op-status'), at('kit-band-glance'), at('kit-band-needs'), at('kit-tabs-probe'), at('kit-content-probe'), at('kit-band-record'), at('kit-band-quiet')];
  ok(order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1])), 'header → glance → needs you → tabs → content → record → quiet line, in that order', order.join(','));
  ok(/data-brain="agents"/.test(html) && /Agents’ brain/.test(text(html)) && /Projects/.test(text(html)), 'the page declares its brain once and the kicker names it');
  ok(parse(html).querySelectorAll('h1').length === 1 && /data-tx-info="pi"/.test(html), 'one <h1>, the ⓘ after it');
  // glance
  throws(() => glanceBand({ visual: '<p>no visual</p>' }), 'glance: no visual THROWS');
  throws(() => glanceBand({ visual: ring + ring }), 'glance: two visuals THROW (exactly one)');
  throws(() => glanceBand({ visual: ring, figures: [1, 2, 3, 4].map((n) => ({ label: 'f' + n, value: n })) }), 'glance: a ' + (GLANCE_MAX_FIGURES + 1) + 'th figure THROWS');
  ok(!!glanceBand({ visual: ring, figures: [1, 2, 3].map((n) => ({ label: 'f' + n, value: n })) }), 'glance: three figures render');
  // needs
  ok(needsBand({ items: [] }) === '', 'needs you: nothing to do → the band is not drawn');
  throws(() => needsBand({ items: [{ reason: 'x' }] }), 'needs you: an item without a fix THROWS');
  throws(() => needsBand({ items: [{ reason: 'x', fix: fix + fix }] }), 'needs you: an item with two fixes THROWS (ONE fix)');
  throws(() => needsBand({ items: [{ fix }] }), 'needs you: an item without its reason THROWS');
  ok(/Needs you 1 item/.test(text(base.needs)), 'needs you: the head says how many, amber');
  // primary rules
  // Isolated from the one-primary rule: the needs-you fix here is a SECONDARY,
  // so the page holds ONE primary (the header's) and only this rule can refuse it.
  const softNeeds = needsBand({ items: [{ reason: 'Antigravity saved under another name', fix: button({ kind: 'secondary', size: 'sm', label: 'Fix it' }) }] });
  let why = '';
  try { pageBands({ ...base, needs: softNeeds, actions: button({ kind: 'primary', label: 'Connect an agent harness' }) }); } catch (e) { why = e.message; }
  ok(/needs-you fix wins the primary/.test(why), 'with a needs-you item, a header primary THROWS (the fix wins the primary; the header steps down)', why || 'no throw');
  ok(!!pageBands({ ...base, needs: '', actions: button({ kind: 'primary', label: 'Connect' }) }), 'with nothing needing you, the header may hold the one primary');
  throws(() => pageBands({ ...base, needs: '', actions: button({ kind: 'primary', label: 'A' }), content: button({ kind: 'primary', label: 'B' }) }), 'two primaries on one view THROW');
  throws(() => pageBands({ ...base, brain: 'brand' }), 'an unknown brain THROWS');
  // m5: the fix wins over a primary ANYWHERE outside the needs-you band.
  let why2 = '';
  try { pageBands({ ...base, needs: softNeeds, content: button({ kind: 'primary', label: 'Combine' }) }); } catch (e) { why2 = e.message; }
  ok(/needs-you fix wins the primary/.test(why2), 'with a needs-you item, a primary in the CONTENT THROWS too', why2 || 'no throw');
  ok(!!pageBands({ ...base, content: button({ kind: 'secondary', label: 'Combine' }) }), 'control: the fix as the one primary, the content secondary, renders');
  ok(primaryCount("<button class='btn btn-primary'>x</button>") === 1 && primaryCount('<button class="btn btn-primary">x</button>') === 1 && primaryCount('<button class="btn btn-secondary">x</button>') === 0,
    'a primary is counted whichever quotes its class attribute uses');
  throws(() => pageBands({ ...base, needs: '', actions: "<button type='button' class='btn btn-primary'>A</button>", content: button({ kind: 'primary', label: 'B' }) }), 'two primaries, one single-quoted, THROW');
  // m5: a raw glance string is counted like glanceBand's output.
  throws(() => pageBands({ ...base, glance: '<section class="kit-band-glance">' + ring + ring + '</section>' }), 'a raw glance with two visuals THROWS');
  throws(() => pageBands({ ...base, glance: '<section class="kit-band-glance">' + ring + [1, 2, 3, 4].map((n) => '<div class="kit-band-cell kit-band-fig"><p>' + n + '</p></div>').join('') + '</section>' }), 'a raw glance with four figures THROWS');
  throws(() => pageBands({ ...base, glance: '<section class="kit-band-glance"><p>numbers only</p></section>' }), 'a raw glance with no visual THROWS');
  // m5: Home, Sync and Settings belong to no brain — the five-band page still draws.
  const home = pageBands({ ...base, brain: undefined, place: 'Sync' });
  ok(!/data-brain=/.test(home.slice(0, home.indexOf('kit-band-glance'))) && /<p class="kit-op-kicker"><span>Sync<\/span><\/p>/.test(home), 'a page with no brain draws the plain kicker and no data-brain');
  // record + quiet line
  const rec = parse(base.record);
  ok(rec.querySelector('details.cur-fold') && rec.querySelector('details').getAttribute('open') === null, 'record: the one fold (cur-fold), closed');
  const q = quietLine({ path: 'domains/work/wiki/' });
  ok(/data-icon="markdown"/.test(q) && /Plain markdown: domains\/work\/wiki\//.test(text(q)), 'quiet line: the markdown glyph and the path, said');
  ok(/data-icon="git"/.test(quietLine({ path: 'x', kind: 'git' })), 'quiet line: a git repository takes the git glyph');
  throws(() => quietLine({}), 'quiet line: no path THROWS');
  // brains as data
  ok(JSON.stringify(BRAIN_IDS) === '["you","team","agents"]' && Object.isFrozen(BRAINS), 'three brains, frozen');
  const rail = parse(brainRail({ active: 'team' }));
  const words = [...rail.querySelectorAll('.kit-rail-word')].map((e) => e.textContent);
  ok(JSON.stringify(words) === JSON.stringify(['Home', 'Your brain', 'Team’s brain', 'Agents’ brain', 'Setup', 'Backup', 'Settings']), 'the rail: Home · Your brain · Team’s brain · Agents’ brain · Setup · Backup · Settings (B-25/B-26, 2026-12-02; Setup joined the footer in the Setup release, owner §C/§D)', words.join(' · '));
  ok(rail.querySelector('[aria-current="page"]') && rail.querySelector('[aria-current="page"]').getAttribute('data-brain') === 'team', 'the active brain is aria-current');
  const renamed = [...parse(brainRail({ labels: { team: 'Shared' } })).querySelectorAll('.kit-rail-word')].map((e) => e.textContent);
  ok(renamed[2] === 'Shared', 'a rail label is DATA: an override renames it without code');
  ok(/Our brain/.test(text(brainKicker('you', 'Domains', { labels: { name: 'Our brain' } }))), 'a kicker’s brain name is data too');
  throws(() => brainTile('brand'), 'an unknown brain tile THROWS');
  ok(!/logo/i.test(brainRail({})), 'no logo is drawn by the kit (the app keeps its own brain mark)');
  ok(BRAINS.you.places.includes('Ask') && BRAINS.team.places.includes('Start or join') && BRAINS.agents.places.includes('New project'), 'each brain holds what the owner decided (Ask + domains · Shared Brains + Start or join · projects + New project)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§10  THE HOSTILE-STRING BATTERY — every text and attribute input, every part');
{
  // One string that breaks out of an attribute AND opens a tag in text. Each
  // case must (a) carry it — its escaped form is in the output, so the input
  // really reached the markup — and (b) never turn it into markup: no <img>
  // or <b> element, no element with the planted attributes.
  const P = 'Q"><img data-pwn src=x>\'<b data-pwq>&amp;';
  const walkAll = (n, out = []) => { for (const c of n.children) { out.push(c); walkAll(c, out); } return out; };
  const clean = (what, html) => {
    const d = parse(html);
    const els = walkAll(d);
    const injected = els.filter((e) => e.tagName === 'IMG' || e.tagName === 'B' || e.hasAttribute('data-pwn') || e.hasAttribute('data-pwq') || e.hasAttribute('src'));
    const carried = html.includes('&lt;img data-pwn src=x&gt;');
    ok(injected.length === 0 && carried, what + ': escaped, never markup', injected.length ? 'INJECTED ' + injected.map((e) => e.tagName).join(',') : carried ? '' : 'the input never reached the markup');
  };
  const NOWb = Date.parse('2026-12-01T12:00:00Z');
  const fig = (o) => ({ showText: true, ...o });
  const cases = {
    // labels.js
    'tag label': () => tag({ label: P }),
    'count label': () => count(2, { label: P }),
    'filter chip label': () => filterChip({ id: 'a', label: P }),
    'filter chip id': () => filterChip({ id: P, label: 'x' }),
    // button.js
    'button label': () => button({ kind: 'secondary', label: P }),
    'button attrs value': () => button({ kind: 'secondary', label: 'x', attrs: { 'data-x': P } }),
    'AI-paid button label': () => button({ kind: 'primary', label: P, paid: { usd: 0.01 } }),
    'icon button label': () => iconButton({ icon: 'more', label: P }),
    'icon button attrs value': () => iconButton({ icon: 'more', label: 'x', attrs: { 'aria-describedby': P } }),
    'link label (button form)': () => linkButton({ label: P }),
    'link label (a form)': () => linkButton({ label: P, href: '/x' }),
    'link href': () => linkButton({ label: 'x', href: '/' + P }),
    'link attrs value': () => linkButton({ label: 'x', attrs: { 'data-to': P } }),
    'toggletip More label': () => infoTip({ id: 'h', key: 'context.page', more: { label: P } }),
    'toggletip More attrs': () => infoTip({ id: 'h', key: 'context.page', more: { label: 'More', attrs: { 'data-x': P } } }),
    // icons.js
    'icon accessible name': () => icon('page', { label: P }),
    // brains.js
    'kicker place': () => brainKicker('you', P),
    'kicker brain name override': () => brainKicker('you', 'x', { labels: { name: P } }),
    'rail label override': () => brainRail({ labels: { team: P } }),
    // viz.js
    'ring label': () => healthRing(fig({ label: P, healthy: 1, free: 0, choice: 0 })),
    'bars label': () => activityBars(fig({ label: P, unit: 'saves', buckets: [{ label: 'x', n: 1 }] })),
    'bars unit': () => activityBars(fig({ unit: P + 's', buckets: [{ label: 'x', n: 1 }] })),
    'bars bucket label': () => activityBars(fig({ unit: 'saves', buckets: [{ label: P, n: 1 }] })),
    'stack label': () => stackBar(fig({ label: P, parts: [{ label: 'x', value: 1, tone: 'done' }] })),
    'stack part label': () => stackBar(fig({ parts: [{ label: P, value: 1, tone: 'done' }] })),
    'relay label': () => relay(fig({ label: P, now: NOWb, lanes: [{ id: 'm', name: 'M' }], saves: [] })),
    'relay lane name': () => relay(fig({ now: NOWb, lanes: [{ id: 'm', name: P }], saves: [{ lane: 'm', at: NOWb - 6e4, harness: 'CC', harnessName: 'C' }] })),
    'relay lane sub': () => relay(fig({ now: NOWb, lanes: [{ id: 'm', name: 'M', sub: P }], saves: [] })),
    'relay harness name (text alternative)': () => relay(fig({ now: NOWb, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'm', at: NOWb - 6e4, harness: 'CC', harnessName: P }] })),
    'relay note': () => relay(fig({ now: NOWb, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'm', at: NOWb - 6e4, harness: 'CC', harnessName: 'C', outside: true, note: P }] })),
    'relay tick label': () => relay(fig({ now: NOWb, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'm', at: NOWb - 6e4, harness: 'CC', harnessName: 'C' }], ticks: [{ at: NOWb, label: P }] })),
    'relay next label': () => relay(fig({ now: NOWb, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'm', at: NOWb - 6e4, harness: 'CC', harnessName: 'C' }], next: { label: P } })),
    'steps label (aria-label)': () => stepsRail({ label: P, steps: [{ label: 'x', state: 'todo' }] }),
    'step label': () => stepsRail({ steps: [{ label: P, state: 'done' }] }),
    'step sub': () => stepsRail({ steps: [{ label: 'x', state: 'done', sub: P }] }),
    'grid label (caption)': () => readinessGrid({ label: P, computers: [{ id: 'c', name: 'C', here: true }], harnesses: [{ id: 'h', name: 'H' }], cells: {} }),
    'grid computer name': () => readinessGrid({ computers: [{ id: 'c', name: P, here: true }], harnesses: [{ id: 'h', name: 'H' }], cells: {} }),
    'grid harness name': () => readinessGrid({ computers: [{ id: 'c', name: 'C', here: true }], harnesses: [{ id: 'h', name: P }], cells: { h: { c: { connected: 'done', skills: 'done', project: 'done', saved: 'done' } } } }),
    'flow label': () => flowDiagram(fig({ label: P, nodes: [{ id: 'a', col: 0, row: 0, title: 'A' }] })),
    'flow node title (picture + text)': () => flowDiagram(fig({ nodes: [{ id: 'a', col: 0, row: 0, title: P, brain: 'you' }] })),
    'flow node sub': () => flowDiagram(fig({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A', sub: P }] })),
    'flow edge label': () => flowDiagram(fig({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A' }, { id: 'b', col: 1, row: 0, title: 'B' }], edges: [{ from: 'a', to: 'b', verb: 'feeds', label: P }] })),
    'flow edge what (waiting)': () => flowDiagram(fig({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A' }, { id: 'b', col: 1, row: 0, title: 'B' }], edges: [{ from: 'a', to: 'b', verb: 'feeds', waiting: 3, what: P }] })),
    'flow edge what (not known)': () => flowDiagram(fig({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A' }, { id: 'b', col: 1, row: 0, title: 'B' }], edges: [{ from: 'a', to: 'b', verb: 'feeds', waiting: null, what: P }] })),
    // bands.js
    'glance figure label': () => glanceBand({ visual: healthRing({ healthy: 1, free: 0, choice: 0 }), figures: [{ label: P, value: 1 }] }),
    'glance figure value': () => glanceBand({ visual: healthRing({ healthy: 1, free: 0, choice: 0 }), figures: [{ label: 'x', value: P }] }),
    'glance figure sub': () => glanceBand({ visual: healthRing({ healthy: 1, free: 0, choice: 0 }), figures: [{ label: 'x', value: 1, sub: P }] }),
    'needs-you reason': () => needsBand({ items: [{ reason: P, fix: button({ kind: 'primary', label: 'Fix' }) }] }),
    'needs-you detail': () => needsBand({ items: [{ reason: 'x', detail: P, fix: button({ kind: 'primary', label: 'Fix' }) }] }),
    'record label': () => recordBand({ label: P, bodyHtml: 'x' }),
    'record meta (6.1)': () => recordBand({ label: 'x', meta: P, bodyHtml: 'x' }),
    'glance eyebrow label (6.1)': () => glanceBand({ visual: healthRing({ healthy: 1, free: 0, choice: 0 }), eyebrow: { label: P } }),
    'glance aside label (6.1)': () => glanceBand({ visual: healthRing({ healthy: 1, free: 0, choice: 0 }), aside: { label: P, items: [{ name: 'n', kind: 'ready' }] } }),
    'glance aside name (6.1, who resumes)': () => glanceBand({ visual: healthRing({ healthy: 1, free: 0, choice: 0 }), aside: { label: 'x', items: [{ name: P, kind: 'needs-you' }] } }),
    'glance aside empty line (6.1)': () => glanceBand({ visual: healthRing({ healthy: 1, free: 0, choice: 0 }), aside: { label: 'x', items: [], empty: P } }),
    // drawer.js (6.1)
    'drawer title': () => drawerMarkup(drawerContent({ title: P, body: '' })),
    'drawer kicker': () => drawerMarkup(drawerContent({ title: 't', kicker: P, body: '' })),
    'drawer line': () => drawerMarkup(drawerContent({ title: 't', line: P, body: '' })),
    'drawer footer label': () => drawerMarkup(drawerContent({ title: 't', body: '', footer: { end: [{ kind: 'secondary', label: P }] } })),
    'drawer footer attrs value': () => drawerMarkup(drawerContent({ title: 't', body: '', footer: { start: [{ kind: 'destructive', label: 'Remove', asks: true, attrs: { 'data-x': P } }] } })),
    'drawer section label': () => drawerSection({ label: P, body: '' }),
    'drawer facts key': () => drawerFacts([{ k: P, v: 'v' }]),
    'drawer facts value': () => drawerFacts([{ k: 'k', v: P }]),
    'quiet line path': () => quietLine({ path: P }),
    'page title': () => pageBands({ brain: 'you', place: 'x', title: P, sentence: 's' }),
    'page sentence': () => pageBands({ brain: 'you', place: 'x', title: 't', sentence: P }),
    'page place (brain kicker)': () => pageBands({ brain: 'you', place: P, title: 't', sentence: 's' }),
    'page place (no brain)': () => pageBands({ place: P, title: 't', sentence: 's' }),
  };
  for (const [what, fn] of Object.entries(cases)) {
    let html = '';
    try { html = fn(); } catch (e) { ok(false, what + ': rendered', e.message); continue; }
    clean(what, html);
  }
  ok(Object.keys(cases).length >= 50, 'the battery covers ' + Object.keys(cases).length + ' inputs');
  // control: the detector sees an unescaped one.
  let caught = false;
  try { const d = parse('<span>' + P + '</span>'); caught = walkAll(d).some((e) => e.tagName === 'IMG' || e.hasAttribute('data-pwn')); } catch { caught = true; }
  ok(caught, 'control: an unescaped hostile string IS seen as markup by the detector');
}

section('§10b THE DRAWER — the one detail surface (release 6.1, shared/drawer.js)');
{
  throws(() => drawerContent({ body: '' }), 'a drawer with no title THROWS');
  // A marker word is from the closed vocabulary — free text THROWS (so a
  // hostile word can never reach the drawer's head or the aside).
  throws(() => drawerContent({ title: 't', body: '', marker: { kind: 'ready', word: 'Q"><img src=x>' } }), 'a drawer marker word outside the closed vocabulary THROWS');
  throws(() => glanceBand({ visual: healthRing({ healthy: 1, free: 0, choice: 0 }), aside: { label: 'x', items: [{ name: 'n', kind: 'ready', word: 'Q"><img src=x>' }] } }), 'an aside marker word outside the closed vocabulary THROWS');
  throws(() => glanceBand({ visual: healthRing({ healthy: 1, free: 0, choice: 0 }), aside: { label: 'x', items: [{ kind: 'ready' }] } }), 'an aside line with no name THROWS');
  throws(() => drawerContent({ title: '   ', body: '' }), 'a blank title THROWS');
  throws(() => drawerContent({ title: 't' }), 'a drawer with no body THROWS');
  throws(() => drawerContent({ title: 't', body: '', footer: { start: [{ kind: 'secondary', label: 'Back' }] } }), 'the footer\'s START holds destructive outlines only (anything else THROWS)');
  throws(() => drawerContent({ title: 't', body: '', footer: { end: [{ kind: 'primary', label: 'A' }, { kind: 'primary', label: 'B' }] } }), 'two primaries in one drawer THROW');
  const one = drawerContent({ title: 'Claude Code', kicker: 'agent harness', brain: 'agents', marker: { kind: 'needs-you', word: 'Needs you' }, line: 'Has not saved yet.', body: '<p>b</p>',
    footer: { start: [{ kind: 'destructive', label: 'Remove…', asks: true, attrs: { 'data-x': '1' } }], end: [{ kind: 'primary', label: 'Done' }] }, returnFocusTo: 'mem-setup-tool-claude-code' });
  const d = parse(drawerMarkup(one));
  ok(one.drawer && one.hideBacklinks === true && one.title === 'Claude Code', 'a drawer is a READER payload (no second overlay): title, no backlinks, a `drawer` part');
  ok(d.querySelector('[id="kit-drawer-title"]') && d.querySelector('[id="kit-drawer-title"]').getAttribute('tabindex') === '-1' && d.querySelectorAll('h2').length === 1, 'ONE heading, #kit-drawer-title, focusable by script (focus lands on it when it opens)');
  ok(one.returnFocusTo === 'mem-setup-tool-claude-code', 'returnFocusTo is carried (Esc / Close hand focus back to the opener)');
  ok(drawerContent({ title: 't', body: '', returnFocusTo: 'x" onfocus="y' }).returnFocusTo === undefined, 'a returnFocusTo that is not a plain id is dropped (never a selector from text)');
  const closes = d.querySelectorAll('[data-drawer-close]');
  ok(closes.length === 1 && /Close/.test(closes[0].textContent), 'a quiet Close is added at the end of the footer');
  ok(parse(drawerMarkup(drawerContent({ title: 't', body: '', footer: { end: [{ ...DRAWER_CLOSE, label: 'Cancel' }] } }))).querySelectorAll('[data-drawer-close]').length === 1, '…and not a second one when the caller gave its own');
  const start = d.querySelector('.kit-drawer-foot-start');
  const end = d.querySelector('.kit-drawer-foot-end');
  ok(start && start.querySelectorAll('[data-kit-btn="destructive"]').length === 1 && /Remove…/.test(start.textContent) && end && /Done/.test(end.textContent), 'the destructive outline sits at the footer\'s START, the rest at its end');
  ok(primaryCount(drawerMarkup(one)) === 1, 'at most ONE primary in a drawer');
  ok(/Needs you/.test(d.textContent) && /Has not saved yet\./.test(d.textContent) && /agent harness/.test(d.textContent), 'the state is said in words beside its marker, with the line and the kicker');
  ok(drawerMarkup({ title: 'x', bodyHtml: 'y' }) === '' && drawerMarkup(null) === '', 'a payload without a drawer part draws no drawer markup (the reader draws a page)');
  throws(() => drawerSection({ label: '', body: '' }), 'a drawer section with no label THROWS');
  ok(drawerFacts([]) === '' && /<dl class="kit-drawer-facts"><dt>k<\/dt><dd>v<\/dd><\/dl>/.test(drawerFacts([{ k: 'k', v: 'v' }])), 'facts: a definition list, nothing for none');

  // trapTab — Tab stays inside the panel. A fake panel (kit-dom has no :not()).
  const mkEl = (id, o = {}) => ({ id, hidden: !!o.hidden, closest: () => (o.inHidden ? {} : null), focus() { doc.activeElement = this; } });
  const doc = { activeElement: null };
  const a = mkEl('a'); const hid = mkEl('h', { hidden: true }); const b = mkEl('b'); const c = mkEl('c'); const inHid = mkEl('ih', { inHidden: true });
  const els = [a, hid, b, inHid, c];
  const panel = { querySelectorAll: () => els, contains: (x) => els.includes(x) };
  const key = (k, shift) => { const e = { key: k, shiftKey: !!shift, prevented: false, preventDefault() { this.prevented = true; } }; return e; };
  doc.activeElement = c; let e = key('Tab');
  ok(trapTab(e, panel, doc) === true && e.prevented && doc.activeElement === a, 'Tab on the LAST control wraps to the first (never out of the drawer)');
  doc.activeElement = a; e = key('Tab', true);
  ok(trapTab(e, panel, doc) === true && e.prevented && doc.activeElement === c, 'Shift+Tab on the first wraps to the last');
  doc.activeElement = { id: 'outside' }; e = key('Tab');
  ok(trapTab(e, panel, doc) === true && doc.activeElement === a, 'focus outside the panel: Tab brings it in, to the first control');
  doc.activeElement = b; e = key('Tab');
  ok(trapTab(e, panel, doc) === false && !e.prevented && doc.activeElement === b, 'Tab in the middle is left to the browser (it moves to the next one)');
  doc.activeElement = c; e = key('Enter');
  ok(trapTab(e, panel, doc) === false && doc.activeElement === c, 'any other key is not touched');
  ok(trapTab(key('Tab'), { querySelectorAll: () => [], contains: () => false }, doc) === false, 'a panel with nothing focusable: nothing to trap');
  // …and the shell uses it while a DRAWER is open (app.js) — read where it is wired.
  const app = read('app.js');
  ok(/import \{ drawerMarkup, trapTab \} from '\.\/shared\/drawer\.js'/.test(app) && /if \(e\.key !== 'Tab' \|\| !state\.reader \|\| !state\.reader\.drawer\) return;[\s\S]{0,200}trapTab\(e, panel, document\)/.test(app),
    'the shell traps Tab inside an open drawer (keydown → trapTab on the reader panel)');
  ok(/\[data-drawer-close\][\s\S]{0,120}dismissReader\(\)/.test(app) && /kit-drawer-panel/.test(app) && /aria-label="' \+ \(isDrawer \? escapeHtml\(title\)/.test(app),
    'Close closes like Esc (dismissReader, focus back to the opener); the dialog is named by the drawer\'s title');
}

section('§11 PAGES HELD TO THE CONTRACT: Projects (round 3, P7) — the REAL tabbed page, both modes, every tab');
{
  const PM = await import('../src/public/next/views/projects/model.js');
  const PP = await import('../src/public/next/views/projects/page.js');
  const SS = await import('../src/public/next/views/setup-step.js');
  // Retired v4.13.0 (What they read → read-wire.js): PP.kitPanel and PM.readBarModel, deleted with the old tab; the kit tab is P4's
  // whatTheyReadHtml over read-model (read-page.js imports listbox/markdown, which import app.js: stubbed as test-what-they-read does).
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
  const RM = await import('../src/public/next/views/projects/read-model.js');
  const RP = await import('../src/public/next/views/projects/read-page.js');
  const KIT_SS = { ok: true, window: { tokens: 200000, set: false, choices: [200000, 400000, 1000000] }, harness: { tokens: null, set: false },
    meter: { layers: [{ key: 'framing', label: 'framing', tokens: 2000 }, { key: 'brief', label: 'brief', tokens: 1300 }] } };
  const KIT_READ = { ok: true, project: 'harbor-api', domain: 'software', readonly: false, brief: { present: true, text: '# harbor-api\n', bytes: 120 },
    foundations: { budgetBytes: 204800, totalBytes: 300, documents: [{ slug: 'architecture.md', title: 'Architecture', bytes: 300, readFirst: true, atStart: 'read-first', source: { kind: 'curator' } }] },
    knowledgeDomains: ['software'] };
  const kitTab = (pro) => RP.whatTheyReadHtml({ picture: RM.pictureModel({ ss: KIT_SS, pro }), rows: RM.rowsModel({ read: KIT_READ, ss: KIT_SS, pro }) });
  const fx = (n) => JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/agents-setup', n + '.json'), 'utf8'));
  const MW = { machineWord: 'Mac' };
  const ago = (ms) => new Date(Date.now() - ms).toISOString();
  const READ = { scopes: [
    { scope: 'claude-code', machine: 'demo-mac-4d3e2f', headline: 'Checkout flow', harness: 'claude-code', harnessLabel: 'Claude Code', bytes: 1800, writtenAt: ago(27 * 60e3) },
    { scope: 'antigravity', machine: 'studio', headline: 'Setup', harness: 'antigravity', harnessLabel: 'Antigravity', bytes: 900, writtenAt: ago(3 * 86400e3) }] };
  // RETIRED BY NAME (round 3, P7-5): "the five bands in order" and "ONE
  // visual, with its text alternative" for the glance — a tabbed page has no
  // page-level glance or needs band; each tab's picture sits under the tab
  // strip. "nothing needs you — Connect an agent harness is the one primary"
  // — P7-10: Connect is always secondary; Copy "continue" prompt is the
  // primary when nothing needs you.
  const build = (data, pro, tab, calm) => {
    const rows = PM.harnessRows(data, MW);
    const needs = calm ? [] : PM.needsItems(data, { pro, machineWord: 'Mac' });
    const files = PM.instructionFiles(data);
    const panel = tab === 'agents'
      ? PP.agentsPanel({ pro, state: 'ok', machineWord: 'Mac', table: PM.stepsTableModel(data, { ...MW, pro }), files, filesNeed: files.some((f) => f.kind === 'needs-you'), notices: [] })
      : tab === 'kit' ? kitTab(pro)
        : PP.nowPanel({ pro, hasSave: true, notices: [], needs, primary: PM.primaryByState({ hasSave: true, needs: needs.length }),
          note: { title: 'Checkout flow', by: 'Claude Code · this Mac · 27 min ago', mono: 'CC', line: 'Cart is done.', counts: ['2 next steps'] },
          picks: PM.harnessPicks(data, { ...MW, pro }), picksLabel: 'Picks it up on this Mac', others: PM.earlierNotes(READ.scopes, READ.scopes[0], {}), history: { line: '2 saves in 30 days' } });
    return PP.renderProjectsPage({ pro, tab, title: 'harbor-api',
      sentence: PM.statusSentence({ read: READ, harnessRows: rows, thisNames: PM.thisComputerNames(data), machineWord: 'Mac' }),
      needs: needs.length, panelHtml: PP.stepDownPrimaries(panel, 1),
      counts: { harnesses: rows.length }, quietPath: 'software/state/harbor-api/' });
  };
  const busy = fx('saved-both');
  const calm = fx('ready'); calm.tools = calm.tools.filter((t) => SS.agentKind(t, calm) === 'ready'); calm.toFix = []; calm.otherCopies = [];
  ok(PM.needsItems(busy, MW).length > 0 && calm.tools.length > 0 && PM.needsItems(calm, MW).length === 0, 'control: one real payload with needs-you items, one with none');
  for (const pro of [false, true]) for (const tab of ['now', 'agents', 'kit']) for (const [which, data, isCalm] of [['needs', busy, false], ['calm', calm, true]]) {
    const m = (pro ? 'Pro ' : 'Simple ') + tab + ' (' + which + ')';
    let html = '';
    try { html = build(data, pro, tab, isCalm); } catch (e) { ok(false, m + ': renders', e.message); continue; }
    const at = (re) => { const x = re.exec(html); return x ? x.index : -1; };
    const order = [at(/<h1 /), at(/data-kit-tabs="prj"/), at(/data-prj-panel=/), at(/class="kit-band-quiet"/)];
    ok(order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), m + ': header → tabs → the tab’s content → quiet line (the tabbed variant)', JSON.stringify(order));
    ok(!/class="kit-band-glance|class="kit-band-needs"/.test(html), m + ': no page-level glance band, no page-level needs band');
    ok(primaryCount(html) <= 1, m + ': at most ONE primary', primaryCount(html));
    ok(!/btn-primary[^"]*"\s+id="prj-connect"/.test(html), m + ': Connect an agent harness is never the primary (P7-10)');
    if (tab === 'now') {
      // v4.17.0 (owner A8, package P1): RETIRED BY NAME 'Next session has its ONE primary' and 'the first
      // needs-you fix wins the primary' — a need's fix is a secondary door ("Fix in Setup") or a run that stays.
      if (!isCalm) {
        const home = (/<section class="kit-home-needs"[\s\S]*?<\/section>/.exec(html) || [''])[0];
        ok(home && primaryCount(home) === 0, m + ': no needs-you fix is the primary (the doors are secondary)');
      } else {
        ok(/btn-primary[^"]*"\s+id="prj-copy-continue"/.test(html), m + ': nothing needs you — Copy “continue” prompt is the one primary');
      }
    } else {
      ok(!/kit-home-needs/.test(html), m + ': the needs-you rows are not repeated on this tab (one home, P7-3)');
    }
    const amber = (html.match(/kit-mk-needs-you|kit-count-need|kit-home-needs|kit-viz-need/g) || []).length;
    const anyNeedKind = data.tools.some((t) => SS.agentKind(t, data) === 'needs-you');
    ok(isCalm && !anyNeedKind ? amber === 0 : amber > 0, m + ': amber ' + (isCalm ? 'nowhere (nothing needs you)' : 'where a needs-you item / kind is'), amber);
    // R-e (audit p7, restored): outside the needs-you home, a marker, a count,
    // a steps cell and a handoff line (each a needs-you STATE), nothing is amber.
    if (!isCalm) {
      // v4.21.0 (owner rule): the ACTION CHIP (a state door that carries its state word, data-said) is a needs-you state too.
      const rest = html.replace(/<section class="kit-home-needs"[\s\S]*?<\/section>/, '')
        .replace(/ kit-mk-need-act" data-state="needs-you" data-said="[^"]+"/g, '"').replace(/class="kit-mk-need-act-word"/g, '')
        .replace(/kit-mk-needs-you|kit-count-need|kit-viz-need-cell|kit-home-need[\w-]*|class="kit-ho-line is-need kit-viz-need"|kit-ho-pick is-need|kit-file is-needs-you|kit-st-cell is-needs-you|kit-st-row is-need|is-needs-you|prj-needs-line|prj-needs-link/g, ''); // prj-needs-link: v4.11.2 F2, the count that links to the home
      ok(!NEED_RE.test(rest), m + ': no other need mark outside the home, the markers, the counts, the cells and the lines', (rest.match(/class="[^"]*need[^"]*"/) || [''])[0]);
    }
    ok(!/How this works|Learn more/.test(text(html)), m + ': no "How this works" / "Learn more" word marks');
    // v4.17.0 (A8): RETIRED BY NAME '"Connect an agent harness", never a bare "Connect an agent" button' — the header's ONE door is "Setup for this project".
    ok(!/Connect an agent/.test(text(html)) && /Setup for this project/.test(text(html)), m + ': the header says "Setup for this project"; no "Connect an agent…" button on the page');
    const strip =html.slice(html.indexOf('data-kit-tabs="prj"'), html.indexOf('data-kit-tabs="prj"') + 2000);
    ok(/Handoffs/.test(text(strip)) && /Agent harnesses/.test(text(strip)) && /What they read/.test(text(strip)) && !/>Agents</.test(html) && !/Starting kit/.test(text(html)), m + ': the tabs are Handoffs · Agent harnesses · What they read (v4.13.0 N-9)');
  }
}

// Fix round A (picture t3): a node's second line never runs out of its box.
{
  const long = 'shared wiki · not on this computer yet';
  const fd = flowDiagram({ nodes: [{ id: 'y', col: 0, row: 0, title: 'You', brain: 'you' }, { id: 'w', col: 1, row: 0, title: 'Lab Notes', icon: 'domain', sub: long }],
    edges: [{ from: 'y', to: 'w', verb: 'sends to', waiting: 3, what: 'to send' }] });
  const node = (/<g class="kit-flow-node">[^]*?(?=<g class="kit-flow-node|<g class="kit-flow-pill|<\/svg>)/.exec(fd) || [''])[0];
  const caps = [...node.matchAll(/<text class="kit-viz-t-cap" x="([\d.]+)" y="([\d.]+)">([^<]*)<\/text>/g)];
  const bx = /<rect class="kit-flow-box" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(node);
  ok(caps.length === 2 && caps.map((c) => c[3]).join(' ').replace(/ · /g, ' ') === 'shared wiki not on this computer yet', 'a long second line wraps to two lines, every word kept', JSON.stringify(caps.map((c) => c[3])));
  ok(!!bx && caps.every((c) => Number(c[1]) + c[3].length * 6.4 <= Number(bx[1]) + Number(bx[3]) - 8 && Number(c[2]) <= Number(bx[2]) + Number(bx[4]) - 6),
    'each line fits inside its node box (width at 6.4 px a character, and height)', JSON.stringify({ box: bx && bx.slice(1), caps: caps.map((c) => [c[1], c[2], c[3].length]) }));
  const short = flowDiagram({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A', icon: 'domain', sub: 'reads it' }], edges: [] });
  ok(/height="60"/.test(short) && (short.match(/kit-viz-t-cap/g) || []).length === 1, 'control: a short line stays one line in a 60 px box');
}


section('§12 v4.13.0 WORDS — shared/words.js says the contract’s §2 words, verbatim');
{
  const W = await import('../src/public/next/shared/words.js');
  const want = {
    HANDOFF: 'handoff', LATEST_HANDOFF: 'Latest handoff', HANDOFFS_TAB: 'Handoffs', HANDOFFS_WEEK: 'Handoffs · last 7 days',
    OLDER_HANDOFFS: 'Older handoffs', EARLIER_WORK: 'Earlier work', EVERY_SAVE: 'Every save', SAVE: 'save', OPEN_NOW: 'open now', IN_USE_NOW: 'in use now',
    USED: 'used', SET_UP_LATER: 'Set up later', NOT_NOW: 'Not now · back in 3 days',
    AUTO_BACKUP: 'Back up automatically while The Curator is open · every 15 min · sends only',
    WHO_CAN_CONTINUE: 'Who can continue on this computer', ASK_AGENT_DRAFT: 'Ask your agent to draft them',
    FIT_TO_BUDGET: 'Fit them to the budget', ADD_A_DOCUMENT: 'Add a document…', ADD_A_BRAIN: 'Add a brain…',
    BRAINS_ROW: 'Your brain and Team’s brain', FOUNDATIONAL: 'Foundations',
  };
  for (const [k, v] of Object.entries(want)) ok(W[k] === v, `words.js ${k} = "${v}"`, W[k]);
  ok(W.SNOOZED(2, 'Tue 8 Dec') === '2 snoozed · back Tue 8 Dec', 'SNOOZED(n, day)', W.SNOOZED(2, 'Tue 8 Dec'));
  ok(W.AS_OF_BACKUP('12 min ago') === 'as of its backup 12 min ago', 'AS_OF_BACKUP(age)', W.AS_OF_BACKUP('12 min ago'));
  ok(Array.isArray(W.RETIRED_AGENTS_WORDS) && ['note', 'Next session', 'Recent sessions', 'Past sessions', 'stream', 'run', 'Knowledge',
    'Copy the drafting request', 'Suggest a reading plan'].every((w) => W.RETIRED_AGENTS_WORDS.includes(w)) && !W.RETIRED_AGENTS_WORDS.includes('session')
    && Array.isArray(W.RETIRED_WORDS) && ['Sync', 'Ingest', 'Documents', 'Session start', 'Next session'].every((w) => W.RETIRED_WORDS.includes(w)) && !W.RETIRED_WORDS.includes('session'),
    'the retired words are listed for the stale-word scans (v4.15.0: RETIRED_WORDS app-wide; bare "session" is allowed — an agent\'s run)');
  // The words themselves are page words: no retired word inside any of them.
  const all = Object.values(want).join(' | ');
  ok(!/\bnote\b|\bsession\b|\bstream\b/i.test(all), 'no retired word hides inside the new words', all);
}

// ═══ §13 (v4.13.0 fix round, audit F6) — the retired words in the SOURCE of every
// Agents' brain and Home screen ════════════════════════════════════════════════
// The world e2e scans what it draws; empty states, errors and refusals are not
// in that world, so this scans every sentence literal (a quoted string with a
// space in it) of the screens' files for note / session / Next session /
// Recent or Past sessions / "Domains → Projects". Markup literals (class and
// role attributes, selectors) are not words on screen and are skipped.
{
  console.log('\n§13 retired words in the sentences of the Agents’ brain and Home source');
  const FILES = ['views/memory.js', 'views/projects/model.js', 'views/projects/page.js', 'views/projects/read-model.js', 'views/projects/read-page.js',
    'views/projects/read-wire.js', 'views/home/model.js', 'views/home/page.js', 'views/home/carry.js', 'views/home/ask-box.js', 'views/home.js', 'views/setup-step.js', 'views/ws-delete.js'];
  const RETIRED = /\b(notes?|sessions?)\b|Next session|Recent sessions|Past sessions|Domains → Projects/;
  // An old component default that page.js rewrites on its way out (not shown).
  const REWRITTEN = new Set(['Open the latest handoff: ']);
  const hits = [];
  for (const f of FILES) {
    const src = readFileSync(path.join(NEXT, f), 'utf8');
    const lines = src.split('\n');
    for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) {
      const t = m[1];
      if (!/\s/.test(t) || !/[A-Za-z]{3}/.test(t) || /[<\[]|class=|role=|^\s*[.#]/.test(t) || REWRITTEN.has(t)) continue;
      const line = src.slice(0, m.index).split('\n').length;
      if (/^\s*(\/\/|\*)/.test(lines[line - 1])) continue;
      if (RETIRED.test(t)) hits.push(f + ':' + line + ' “' + t.slice(0, 80) + '”');
    }
  }
  ok(hits.length === 0, 'no sentence in the Agents’ brain or Home source says note, session, Next session or Domains → Projects (' + FILES.length + ' files)', hits.join(' | '));
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
