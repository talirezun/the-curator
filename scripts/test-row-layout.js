#!/usr/bin/env node
/**
 * test-row-layout.js — v4.21.0 (owner pictures): two rows that drew a name
 * and its state on top of each other or letter by letter.
 *
 *   Setup's tree: "Claude Code (terminal)" beside a long state wrapped ONE
 *   LETTER PER LINE (the name had `overflow-wrap: anywhere` and `min-width: 0`,
 *   the state `flex: none`, so the state took the row and the name was left
 *   with 0 to 14 px).
 *   "Who can continue on this computer": the state's column shrank below its
 *   own words (`min-width: 0`) and, set to the end, they spilled LEFT over the
 *   name.
 *
 * Measured in a real browser on the real CSS (widths 220 to 1240 px, the
 * longest names and states): before, 15 to 20 lines for a three-word name and
 * an overlap in every wide card; after, a name never takes more lines than it
 * has words (a single unbroken word excepted), and no name and state overlap.
 * This offline suite holds the CSS facts that produce that result, so the
 * rules cannot quietly return. Pure: reads two CSS files.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0; let failed = 0;
function ok(c, m, d) { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '  ' + JSON.stringify(d).slice(0, 300) : '')); } }

const css = (f) => readFileSync(path.join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** The declarations of every rule whose selector list is exactly `sel` (inside `scope`, an @media prelude, or top level). */
function decls(text, sel, scope = null) {
  let body = text;
  if (scope) {
    // every @media block with this prelude, joined
    const parts = [];
    for (let i = text.indexOf(scope); i !== -1; i = text.indexOf(scope, i + 1)) {
      let depth = 0; let j = text.indexOf('{', i);
      const start = j + 1;
      for (; j < text.length; j++) { if (text[j] === '{') depth++; else if (text[j] === '}' && --depth === 0) break; }
      parts.push(text.slice(start, j));
    }
    if (!parts.length) return null;
    body = parts.join('\n');
  } else {
    // top level only: drop every @media block
    body = text.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  }
  const out = {};
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m; let found = false;
  while ((m = re.exec(body))) {
    if (m[1].trim().replace(/\s+/g, ' ') !== sel) continue;
    found = true;
    for (const d of m[2].split(';')) { const k = d.indexOf(':'); if (k > 0) out[d.slice(0, k).trim()] = d.slice(k + 1).trim(); }
  }
  return found ? out : null;
}

console.log('\n§1 Setup\'s tree row: a long name beside a long state');
const setup = css('src/public/next/views/setup/setup.css');
const name = decls(setup, '.su-tn > b') || {};
const state = decls(setup, '.su-tn-st > em') || {};
const row = decls(setup, '.su-tn:not(.su-ly-h)') || {};
ok(name['overflow-wrap'] !== 'anywhere', 'the name breaks between words, never anywhere (break-word: a letter only when one word is wider than the row)', name);
ok(row['flex-wrap'] === 'wrap', 'the row wraps: when name and state do not fit on one line, the state takes the next line', row);
ok(state.flex && state.flex !== 'none' && /^0 1 /.test(state.flex) && state['min-width'] === '0', 'the state may shrink and wrap (never `flex: none` beside a name with no width)', state);
const both = decls(setup, '.su-tn-st') || {};
const treeSrc = readFileSync(new URL('../src/public/next/views/setup/tree.js', import.meta.url), 'utf8');
ok(both.display === 'flex' && !both['flex-wrap'] && both['margin-left'] === 'auto' && /su-tn-st">' \+ readyHtml\(r\) \+ wordHtml\(r\) \+ markHtml\(r\)/.test(treeSrc), 'the state and its mark are one thing that never wraps apart: no mark alone on a line', both);
ok(/calc\(100% - 16px/.test(name['max-width'] || ''), 'the name stays beside its mark (it never drops under it on its own line)', name);

console.log('\n§2 "Who can continue on this computer": the state never spills over the name');
const ho = css('src/public/next/shared/handoff.css');
const wide = decls(ho, '.kit-ho-pick:not(.is-two) > .kit-ho-pick-state', '@media (min-width: 481px)') || {};
ok(wide['min-width'] === 'min-content', 'above the phone width, a one-line row\'s state keeps the width of its own words', wide);
const nm = decls(ho, '.kit-ho-pick-open, .kit-ho-pick-name') || {};
ok(nm['overflow-wrap'] === 'break-word' && nm['min-width'] === 'min-content', 'control: the name gives way between words, never letter by letter', nm);

console.log(`\n${failed ? '✗' : '✓'} test-row-layout: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
