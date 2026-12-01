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
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from './test-helpers/kit-dom.js';
import { marker, markerShape, MARKER_WORDS, MARKER_SHAPES, STATUS_KINDS } from '../src/public/next/shared/status.js';
import { tag, count, filterChip, TAG_TYPES } from '../src/public/next/shared/labels.js';
import { button, iconButton, linkButton, infoTip, costText, BUTTON_KINDS } from '../src/public/next/shared/button.js';
import { icon, iconBody, ICON_NAMES, ICON_MEANS, isIcon } from '../src/public/next/shared/icons.js';
import { BRAINS, BRAIN_IDS, brainTile, brainKicker, brainRail } from '../src/public/next/shared/brains.js';
import { healthRing, activityBars, stackBar, relay, stepsRail, readinessGrid, flowDiagram, cellState, VIZ_KINDS, STACK_TONES, STEPS_MAX } from '../src/public/next/shared/viz.js';
import { pageBands, glanceBand, needsBand, recordBand, quietLine, GLANCE_MAX_FIGURES } from '../src/public/next/shared/bands.js';
import { row } from '../src/public/next/shared/row.js';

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
  const STATE_TOKENS = ['--st-done', '--st-need', '--st-work', '--st-fail', '--st-off'];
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
  ok(!NEED_RE.test(stepsRail({ steps: [{ label: 'a', state: 'done' }, { label: 'b', state: 'todo' }] })) && NEED_RE.test(stepsRail({ steps: [{ label: 'a', state: 'needs-you' }] })), 'steps rail: amber only for a step that needs you');
  for (const k of STATUS_KINDS) ok(NEED_RE.test(marker(k)) === (k === 'needs-you'), 'marker "' + k + '": ' + (k === 'needs-you' ? 'amber' : 'not amber'));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3  THE STATE MARKER — shape + colour + word, closed');
{
  ok(JSON.stringify(Object.keys(MARKER_WORDS)) === JSON.stringify(STATUS_KINDS), 'the marker kinds are the status kinds (one list of kinds app-wide)');
  ok(Object.isFrozen(MARKER_WORDS) && STATUS_KINDS.every((k) => Object.isFrozen(MARKER_WORDS[k])), 'the words are frozen');
  ok(new Set(STATUS_KINDS.map((k) => MARKER_SHAPES[k])).size === STATUS_KINDS.length, 'every state has its own SHAPE (never colour alone)');
  for (const k of STATUS_KINDS) {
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
  ok(/kit-mk-spin/.test(marker('working')) && /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.kit-mk-spin\s*\{\s*animation:\s*none/.test(stripCss(read('shared/marker.css'))),
    'working is a spinning arc that stands still under reduced motion');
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
  ok(costText({ usd: 0 }) === '≈ $0.00' && costText({ usd: 0.00002 }) === '≈ < $0.0001', 'a tiny price is never shown as free ("< $0.0001")');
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
  ok(!/btn-primary|btn-secondary/.test(linkButton({ label: 'Open Sync' })), 'a link never wears a button face');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6  THE ⓘ TOGGLETIP — the one information affordance');
{
  const html = infoTip({ id: 'tip-a', label: 'About the relay', text: 'Every save. The next harness resumes from the last.', more: { label: 'More' } });
  const d = parse(html);
  const btn = d.querySelector('[data-tx-info="tip-a"]');
  const panel = d.querySelector('[id="tip-a"]');
  ok(btn && btn.getAttribute('aria-expanded') === 'false' && btn.getAttribute('aria-controls') === 'tip-a' && btn.getAttribute('aria-label') === 'About the relay',
    'the ⓘ is shared/text.js’s one mechanism (data-tx-info, aria-expanded, aria-controls) and is named');
  ok(btn && btn.textContent.trim() === '' && /<svg/.test(html), 'it is a glyph, never a word');
  ok(panel && panel.getAttribute('hidden') !== null && panel.getAttribute('role') === 'group', 'the panel starts closed');
  ok(d.querySelector('.kit-tip') && /\.kit-tip > \[role="group"\]\s*\{[^}]*position:\s*absolute/.test(stripCss(read('shared/button.css'))), 'it floats in a kit-tip anchor (never pushes the page down)');
  ok(d.querySelector('[data-kit-tip-more]') && /More/.test(d.querySelector('[data-kit-tip-more]').textContent), '"More ›" continues in the drawer');
  throws(() => infoTip({ id: 'x', text: 'One. Two. Three. Four.' }), 'four sentences THROWS (1–3, the rest goes in the drawer)');
  ok(!!infoTip({ id: 'x', text: 'One. Two. Three.' }), 'three sentences render');
  throws(() => infoTip({ id: 'x', text: '' }), 'no text THROWS');
  ok(!parse(infoTip({ id: 'x', text: '<img src=x>' })).querySelector('img'), 'its text is escaped');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7  ICONS — one set, closed');
{
  ok(ICON_NAMES.length >= 30 && ICON_NAMES.every((n) => typeof ICON_MEANS[n] === 'string'), 'every icon has its meaning (' + ICON_NAMES.length + ' icons)');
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
    steps: stepsRail({ steps: [{ label: 'Send', state: 'done' }, { label: 'Invite', state: 'needs-you' }] }),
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
    { lane: 'mini', at: NOW - D, harness: 'AG', harnessName: 'Antigravity', outside: true, note: 'saved as “main”' },
    { lane: 'mac', at: NOW - 8 * 60e3, harness: 'CC', harnessName: 'Claude Code' }], next: { label: 'next session' } });
  const rt = altText(relayFull);
  ok(/Latest save: Claude Code on This Mac, 8 min ago — the next agent harness resumes from it/.test(rt), 'relay: the latest is DERIVED (newest save in the chain) and said', rt);
  ok(/3 saves in the chain/.test(rt) && /Codex on Studio Mini, 2 days ago/.test(rt) && /Claude Code on This Mac, 3 days ago/.test(rt), 'relay: every save in the chain, with harness, computer and age');
  ok(/Needs you: Antigravity on Studio Mini saved outside the chain, 1 day ago \(saved as “main”\)/.test(rt), 'relay: the save outside the chain is said as needs-you with why');
  ok(/At least 1 save/.test(altText(relay({ now: NOW, partial: true, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'm', at: NOW - H, harness: 'CC', harnessName: 'Claude Code' }] }))), 'relay: a partial read says "at least"');
  ok(/starts fresh/.test(altText(relay({ now: NOW, lanes: [{ id: 'm', name: 'M' }], saves: [] }))), 'relay: no save yet is said');
  throws(() => relay({ now: NOW, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'x', at: NOW, harness: 'CC', harnessName: 'C' }] }), 'relay: a save on an unknown lane THROWS');
  throws(() => relay({ now: NOW, lanes: [{ id: 'm', name: 'M' }], saves: [{ lane: 'm', at: NOW, harness: 'CLAUDE', harnessName: 'C' }] }), 'relay: a monogram over 3 letters THROWS');
  throws(() => relay({ lanes: [{ id: 'm', name: 'M' }], saves: [] }), 'relay: no `now` THROWS');
  // 5 · steps
  const st = text(stepsRail({ steps: [{ label: 'Send', state: 'done' }, { label: 'Invite', state: 'needs-you' }, { label: 'Synthesis', state: 'todo' }, { label: 'Pull', state: 'working' }] }));
  ok(/Step 1 of 4, Send: done/.test(st) && /Step 2 of 4, Invite: needs you/.test(st) && /Step 3 of 4, Synthesis: to do/.test(st) && /Pull: working/.test(st), 'steps: each step says its place, label and state in words', st);
  throws(() => stepsRail({ steps: Array.from({ length: STEPS_MAX + 1 }, (_, i) => ({ label: 's' + i, state: 'todo' })) }), 'steps: more than ' + STEPS_MAX + ' THROWS');
  throws(() => stepsRail({ steps: [{ label: 'a', state: 'green' }] }), 'steps: an unknown state THROWS');
  // 6 · grid
  const g = text(all.grid);
  ok(/Claude Code/.test(g) && /This Mac/.test(g) && /Studio Mini/.test(g), 'grid: every harness and computer named');
  ok(/Connected: done\. Knows The Curator: unknown here\. Knows this project: done\. Saved here \(the proof\): done\./.test(g), 'grid: every pip of a cell said in words', g);
  ok(/Needs you/.test(g) && /Knows The Curator: needs you/.test(g), 'grid: a cell that needs you says which check');
  ok(/No record of Antigravity on Studio Mini/.test(g), 'grid: an empty cell is said, not left blank');
  ok(parse(all.grid).querySelector('table caption') && parse(all.grid).querySelectorAll('th[scope="row"]').length === 2, 'grid: a real table with a caption and row headers');
  ok(cellState({ connected: 'done', skills: 'done', project: 'done', saved: 'done' }).word === 'Resumes' && cellState({ connected: 'unknown', skills: 'unknown', project: 'unknown', saved: 'unknown' }).word === 'Unknown'
    && cellState({ connected: 'done', skills: 'done', project: 'done', saved: 'off' }).word === 'Not yet' && cellState({ connected: 'needs-you', skills: 'done', project: 'done', saved: 'done' }).kind === 'needs-you',
    'grid: the cell’s state is DERIVED from its pips (needs you wins; saved = Resumes)');
  const elsewhere = (cell) => () => readinessGrid({ computers: [{ id: 'm', name: 'Mini', here: false }], harnesses: [{ id: 'h', name: 'H' }], cells: { h: { m: cell } } });
  throws(elsewhere({ connected: 'done', skills: 'done', project: 'done', saved: 'done' }), 'grid TRUTH: another computer’s skills cannot be known (B2 deferred) — THROWS');
  throws(elsewhere({ connected: 'done', skills: 'unknown', project: 'unknown', saved: 'off' }), 'grid TRUTH: "connected" elsewhere without a save there THROWS');
  throws(elsewhere({ connected: 'done', skills: 'unknown', project: 'done', saved: 'needs-you' }), 'grid TRUTH: "knows this project" elsewhere from a save under another name THROWS');
  ok(!!elsewhere({ connected: 'done', skills: 'unknown', project: 'unknown', saved: 'needs-you' })(), 'grid: a save under another name elsewhere proves only "connected"');
  ok(!!elsewhere({ connected: 'unknown', skills: 'unknown', project: 'unknown', saved: 'unknown' })(), 'grid: all-unknown elsewhere renders (said "Unknown")');
  throws(() => readinessGrid({ ...GRID, cells: { cc: { mac: { connected: 'yes', skills: 'done', project: 'done', saved: 'done' } } } }), 'grid: an unknown pip THROWS');
  // 7 · flow
  const fd = flowDiagram({ nodes: [{ id: 'd', col: 0, row: 0.5, title: 'Early Computing', brain: 'you' }, { id: 't', col: 1, row: 0, title: 'Lab Notes', brain: 'team' }, { id: 'p', col: 1, row: 1, title: 'exhibit-site', brain: 'agents', sub: 'reads it' }],
    edges: [{ from: 'd', to: 't', verb: 'feeds', waiting: 23, what: 'to send' }, { from: 'd', to: 'p', verb: 'is read by' }] });
  const ft = altText(fd);
  ok(/Early Computing \(Your brain\)/.test(ft) && /Lab Notes \(Your team’s brain\)/.test(ft) && /exhibit-site \(Your agents’ brain\): reads it/.test(ft), 'flow: every node with its brain', ft);
  ok(/Early Computing feeds Lab Notes\. Needs you: 23 to send\./.test(ft) && /Early Computing is read by exhibit-site\./.test(ft), 'flow: every edge as a sentence; the waiting one says needs you and the count');
  throws(() => flowDiagram({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A', brain: 'brand' }] }), 'flow: an unknown brain THROWS');
  throws(() => flowDiagram({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A', icon: 'rocket' }] }), 'flow: an icon outside the set THROWS');
  throws(() => flowDiagram({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A' }], edges: [{ from: 'a', to: 'b', verb: 'feeds' }] }), 'flow: an edge to an unknown node THROWS');
  throws(() => flowDiagram({ nodes: [{ id: 'a', col: 0, row: 0, title: 'A' }, { id: 'b', col: 1, row: 0, title: 'B' }], edges: [{ from: 'a', to: 'b', verb: 'loves' }] }), 'flow: an unknown verb THROWS');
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
    info: infoTip({ id: 'pi', text: 'A project.' }),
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
  ok(/data-brain="agents"/.test(html) && /Your agents’ brain/.test(text(html)) && /Projects/.test(text(html)), 'the page declares its brain once and the kicker names it');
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
  ok(JSON.stringify(words) === JSON.stringify(['Home', 'Your brain', 'Team’s brain', 'Agents’ brain', 'Sync', 'Settings']), 'the rail: Home · Your brain · Team’s brain · Agents’ brain · Sync · Settings', words.join(' · '));
  ok(rail.querySelector('[aria-current="page"]') && rail.querySelector('[aria-current="page"]').getAttribute('data-brain') === 'team', 'the active brain is aria-current');
  const renamed = [...parse(brainRail({ labels: { team: 'Shared' } })).querySelectorAll('.kit-rail-word')].map((e) => e.textContent);
  ok(renamed[2] === 'Shared', 'a rail label is DATA: an override renames it without code');
  ok(/Our brain/.test(text(brainKicker('you', 'Domains', { labels: { name: 'Our brain' } }))), 'a kicker’s brain name is data too');
  throws(() => brainTile('brand'), 'an unknown brain tile THROWS');
  ok(!/logo/i.test(brainRail({})), 'no logo is drawn by the kit (the app keeps its own brain mark)');
  ok(BRAINS.you.places.includes('Ask') && BRAINS.team.places.includes('Start or join') && BRAINS.agents.places.includes('New project'), 'each brain holds what the owner decided (Ask + domains · Shared Brains + Start or join · projects + New project)');
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
