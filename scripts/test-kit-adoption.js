#!/usr/bin/env node
/**
 * test-kit-adoption.js — OFFLINE. v4.17.0, package C (owner A25), guard G3 of
 * CONSISTENCY-AUDIT-FABLE.md §7: THE KIT-ADOPTION RATCHET.
 *
 * Audit §4 counted what is drawn OUTSIDE the kit (raw <button vs kit button():
 * settings.js 63/0, domains.js 55/2, …; inline styles in a notice; private
 * fold, row and chip classes). Rebuilding every view at once is not possible;
 * letting a count grow is not allowed. So, per frontend file
 * (src/public/next/**.js, vendor excluded), this suite counts:
 *
 *   rawButton    '<button' written by hand in a string literal
 *   btnClass     the bare `btn` class token in a literal ("btn btn-secondary"
 *                built by hand instead of shared/button.js)
 *   inlineStyle  `style=` in a literal, plus code that sets an element's
 *                style (`.style.x =`, `.style.cssText`, `.style.setProperty(`,
 *                `setAttribute('style'`)
 *   rawFold      '<details' in a literal (the kit's fold is cur-fold)
 *   rawNotice    role="alert" / role="status" written in a literal (the kit's
 *                notice.js and status.js own those roles)
 *   privateRow   a class token ending in `-row` that is not the kit's (kit-…) and no attribute's name (data-…)
 *   privateChip  a class token ending in `-chip`, `-badge` or `-pill` that is
 *                not the kit's
 *
 * …over STRING LITERALS (scripts/test-helpers/string-literals.js) and
 * comment-stripped code, so a comment never counts.
 *
 * The rule, against scripts/fixtures/consistency/kit-adoption-baseline.json
 * (today's numbers, recorded 2026-12-12 on v4170 @ ead35c38):
 *   - a count ABOVE its baseline fails (draw it with the kit instead);
 *   - a count BELOW its baseline is allowed and SAID, with the exact counts:
 *     lock the gain in with `node scripts/test-kit-adoption.js --lower`, which
 *     rewrites ONLY the counts that went down and never raises one (run it
 *     in the commit that lowered a count, or at release at the latest);
 *   - a NEW file starts at ZERO on every count;
 *     (one was let in by its own baseline row, v4.22.0: shared/constellation/overlay.js inlineStyle 1. A moving Map
 *     writes each word's and line's place in every frame, a position no class can hold; that one line took over seven
 *     such writes of stage.js, 35 → 28.)
 *     (and v4.24.1: views/home/work/bars.js inlineStyle 1: what a bar says floats beside the bar one points at.)
 *   - a baseline row for a file that no longer exists fails ("remove it").
 * The kit's own parts are counted too (they ARE the raw markup the kit
 * wraps) and held to their numbers like any file.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractStringLiterals } from './test-helpers/string-literals.js';
import { stripComments } from './test-helpers/source-scan.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FRONT = path.join(ROOT, 'src/public/next');
const BASELINE = path.join(ROOT, 'scripts/fixtures/consistency/kit-adoption-baseline.json');
export const METRICS = Object.freeze(['rawButton', 'btnClass', 'inlineStyle', 'rawFold', 'rawNotice', 'privateRow', 'privateChip']);

const count = (s, re) => (s.match(re) || []).length;
const CLASS_TOKEN = /(?<![\w-])[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?![\w-])/g;

/** The counts of one source text. Exported for the self-test below and for other suites. */
export function countsOf(src) {
  const lits = extractStringLiterals(src).map((l) => l.text).join('\n');
  const code = stripComments(src);
  const tokens = lits.match(CLASS_TOKEN) || [];
  return {
    rawButton: count(lits, /<button\b/gi),
    btnClass: count(lits, /(?<![\w-])btn(?![\w-])/g),
    inlineStyle: count(lits, /(?<![\w-])style\s*=/g)
      + count(code, /\.style\.(?:[a-zA-Z]+\s*=(?!=)|cssText\b|setProperty\s*\()/g)
      + count(code, /setAttribute\(\s*['"]style['"]/g),
    rawFold: count(lits, /<details\b/gi),
    rawNotice: count(lits, /role\s*=\s*\\?["']?(?:alert|status)\b/g),
    privateRow: tokens.filter((t) => /-row$/.test(t) && !/^(kit|data)-/.test(t)).length,
    privateChip: tokens.filter((t) => /-(?:chip|badge|pill)$/.test(t) && !/^kit-/.test(t)).length,
  };
}

function frontFiles(dir = FRONT, out = []) {
  for (const n of readdirSync(dir).sort()) {
    const p = path.join(dir, n);
    if (n === 'vendor') continue;
    if (statSync(p).isDirectory()) frontFiles(p, out);
    else if (n.endsWith('.js')) out.push(path.relative(FRONT, p).split(path.sep).join('/'));
  }
  return out;
}

export function measure() {
  const out = {};
  for (const f of frontFiles()) out[f] = countsOf(readFileSync(path.join(FRONT, f), 'utf8'));
  return out;
}

/** The baseline on disk, one line per file (so parallel packages rarely conflict). */
function writeBaseline(files) {
  const keys = Object.keys(files).sort();
  const body = keys.map((k) => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(files[k])).join(',\n');
  writeFileSync(BASELINE, '{\n  "_note": "G3 kit-adoption ratchet (scripts/test-kit-adoption.js). Counts only go DOWN; a new file starts at zero. Lower with --lower.",\n  "files": {\n' + body + '\n  }\n}\n');
}

// ── modes ────────────────────────────────────────────────────────────────
const now = measure();
if (process.argv.includes('--record')) {   // first recording only: refuses to overwrite
  if (existsSync(BASELINE)) { console.error('kit-adoption: the baseline exists; use --lower (the ratchet never raises)'); process.exit(2); }
  writeBaseline(now); console.log('recorded ' + Object.keys(now).length + ' files'); process.exit(0);
}
const base = JSON.parse(readFileSync(BASELINE, 'utf8')).files;
if (process.argv.includes('--lower')) {
  let lowered = 0;
  for (const [f, b] of Object.entries(base)) {
    if (!now[f]) { delete base[f]; lowered++; continue; }
    for (const m of METRICS) if (now[f][m] < b[m]) { b[m] = now[f][m]; lowered++; }
  }
  writeBaseline(base);
  console.log('lowered ' + lowered + ' count(s); nothing raised');
  process.exit(0);
}

let passed = 0, failed = 0;
function ok(c, m, d) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m); if (d !== undefined) console.log('      ' + String(d).slice(0, 2000)); }
}
const section = (t) => console.log('\n' + t);

section('§1 the counter, on hand-made sources (it must count, and must not count comments)');
{
  const c = countsOf([
    "// '<button class=\"btn\" style=\"x\">' in a comment never counts",
    "const a = '<button type=\"button\" class=\"btn btn-secondary my-row foo-chip kit-row kit-chip\" style=\"width:1px\">';",
    "el.style.width = '2px'; el.style.cssText = ''; el.style.setProperty('--x', 1); if (el.style.width === '2px') {}",
    "n.setAttribute('style', 'x');",
    "const b = `<details class=\"q\"><p role=\"alert\">x</p><span role=\"status\"></span></details>`;",
    "const k = button({ kind: 'secondary' }); // a kit call is not counted",
  ].join('\n'));
  ok(c.rawButton === 1, 'rawButton: one hand-written <button (not the one in a comment)', JSON.stringify(c));
  ok(c.btnClass === 1, 'btnClass: the bare btn token once (btn-secondary is not it)', JSON.stringify(c));
  ok(c.inlineStyle === 5, 'inlineStyle: style= in a literal + .style.width= + cssText + setProperty + setAttribute (a comparison is not a write)', JSON.stringify(c));
  ok(c.rawFold === 1 && c.rawNotice === 2, 'rawFold and rawNotice', JSON.stringify(c));
  ok(c.privateRow === 1 && c.privateChip === 1, 'privateRow / privateChip: the private ones, never kit-row / kit-chip', JSON.stringify(c));
  const zero = countsOf("import { button } from './button.js'; export const x = button({ label: 'Go' });");
  ok(METRICS.every((m) => zero[m] === 0), 'a view that draws through the kit counts zero everywhere', JSON.stringify(zero));
}

section('§2 the ratchet: no file above its baseline, none below it unrecorded, no new file above zero');
{
  const up = [], down = [], fresh = [], gone = [];
  for (const [f, c] of Object.entries(now)) {
    const b = base[f];
    if (!b) { if (METRICS.some((m) => c[m] > 0)) fresh.push(f + ' ' + METRICS.filter((m) => c[m] > 0).map((m) => m + '=' + c[m]).join(' ')); continue; }
    for (const m of METRICS) {
      if (c[m] > b[m]) up.push(f + ' · ' + m + ' ' + b[m] + ' → ' + c[m]);
      else if (c[m] < b[m]) down.push(f + ' · ' + m + ' ' + b[m] + ' → ' + c[m]);
    }
  }
  for (const f of Object.keys(base)) if (!now[f]) gone.push(f);
  ok(up.length === 0, 'no count ROSE above its baseline (' + Object.keys(now).length + ' files) — draw it with the kit (shared/button.js, row.js, notice.js, status.js, the cur-fold) instead',
    up.join('\n      '));
  ok(fresh.length === 0, 'every NEW file counts zero on every metric', fresh.join('\n      '));
  // Lowering is allowed (and is the point): the suite stays green and SAYS so,
  // so the next commit can lock the gain in.
  if (down.length) {
    console.log('  ↓ ' + down.length + ' count(s) fell below the baseline — well done. LOCK IT IN: node scripts/test-kit-adoption.js --lower');
    for (const d of down) console.log('      ' + d);
  }
  ok(gone.length === 0, 'every baseline row names a file that exists — remove the rows of deleted files (node scripts/test-kit-adoption.js --lower does)', gone.join('\n      '));
}

section('§3 the baseline is today’s audit, not an empty promise');
{
  const tot = (m) => Object.values(base).reduce((a, c) => a + c[m], 0);
  ok(Object.keys(base).length >= 100, 'the baseline covers the frontend (' + Object.keys(base).length + ' files)');
  ok(tot('rawButton') > 0 && tot('inlineStyle') > 0, 'control: the baseline holds real non-kit counts (raw buttons ' + tot('rawButton') + ', inline styles ' + tot('inlineStyle') + ')');
  // Audit §4's headline file, cross-checked by a dumb count: settings.js draws
  // dozens of raw buttons (63 per the audit's rendered census).
  const settingsRaw = (readFileSync(path.join(FRONT, 'views/settings.js'), 'utf8').match(/<button\b/g) || []).length;
  ok(base['views/settings.js'] && base['views/settings.js'].rawButton > 0 && base['views/settings.js'].rawButton <= settingsRaw,
    'cross-check: settings.js rawButton baseline (' + (base['views/settings.js'] || {}).rawButton + ') is real and ≤ a raw grep (' + settingsRaw + ')');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
