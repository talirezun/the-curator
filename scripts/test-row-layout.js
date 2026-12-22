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

console.log('\n§3 Agents\' brain › a project › Agent harnesses: the table, wide and narrow (owner pictures 23, 24)');
// Measured in a real browser on the app's own page (invented data) and on the real views with every
// fixture: no sideways overflow at any width from 320 to 1700 px; at 1700 px every head is one or
// two lines (was four or five). These are the CSS facts behind it.
const st = css('src/public/next/shared/steps-table.css');
// v4.21.0 (owner H4): the table holds two checks, so below 760 px a row is ONE flex card: the harness name
// and its outcome on one line, then a forced break, then the facts on one line (each its label beside its
// value). The old 1000 px grid card and the 420 px "label above value" rule are retired with it.
const NARROW = '@container kitst (max-width: 760px)';
ok(!/@container kitst \(max-width: (1000|420)px\)/.test(st) && (st.match(/@container kitst /g) || []).length === 1, 'narrow: ONE narrow rule (760 px); the 1000 px and 420 px cards are gone', (st.match(/@container kitst [^{]*/g) || []));
const nRow = decls(st, '.kit-st-row', NARROW) || {};
ok(nRow.display === 'flex' && nRow['flex-wrap'] === 'wrap', 'narrow: the row is a card that wraps its parts, never a line that runs off sideways', nRow);
const kids = decls(st, '.kit-st-row > *', NARROW) || {};
ok(kids['min-width'] === '0', 'narrow: every part of the card may shrink to the card (nothing runs off its right edge)', kids);
const nLead = decls(st, '.kit-st-row > th.kit-st-lead, .kit-st tbody th.kit-st-lead', NARROW) || {};
const nEnd = decls(st, '.kit-st-end', NARROW) || {};
const brk = decls(st, '.kit-st-row::after', NARROW) || {};
const nCell = decls(st, '.kit-st-cell', NARROW) || {};
ok(nLead.order === '0' && nLead['min-width'] === '0' && /^1 1 /.test(nLead.flex || '') && nEnd.order === '0' && /^0 1 /.test(nEnd.flex || '') && nEnd['white-space'] === 'normal',
  'narrow: the name and the outcome share the first line; the name gives way, the outcome\'s words may wrap (never `nowrap`)', { nLead, nEnd });
ok(brk.order === '1' && brk['flex-basis'] === '100%' && nCell.order === '2', 'narrow: a full-width break, then the facts on their own line', { brk, nCell });
ok(nCell.display === 'inline-flex' && nCell['flex-wrap'] === 'wrap' && (decls(st, '.kit-st-cell[data-label]::before', NARROW) || {}).content === 'attr(data-label)',
  'narrow: each fact is its label beside its value, both able to wrap', nCell);
ok(!/nowrap/.test((() => { const i = st.indexOf(NARROW); return i < 0 ? 'nowrap' : st.slice(i); })()), 'narrow: nothing in the card is `nowrap`');
const sub = decls(st, '.kit-st-sub', NARROW) || {};
ok(sub['overflow-wrap'] === 'break-word', 'narrow: a long sub line breaks between words inside the card', sub);
const lead = (() => { const top = st.replace(/@container[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, ''); return decls(top, '.kit-st-h.kit-st-lead') || {}; })();
ok(lead.width === '30%', 'wide: the harness column takes about a third, so the check columns\' heads keep one or two lines', lead);

console.log('\n§4 one status sentence per harness');
{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s);}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
  const M = await import('../src/public/next/views/projects/model.js');
  const appOnly = { id: 'claude-code', bridge: { state: 'none', word: 'not connected in the terminal', appOnly: true } };
  const row = { end: { kind: 'off', word: 'Not connected in the terminal' } };
  const said = M.oneStatusSentence('Gets no tasks on Mac mini M1 · Not connected here; the Claude app has its own connection. — Mac mini M1 · saved 4 days ago', row, appOnly);
  ok(said === 'Gets no tasks on Mac mini M1 — Mac mini M1 · saved 4 days ago', 'the sub line keeps its facts and drops the state the outcome already says', said);
  ok(M.oneStatusSentence('Not connected in the terminal · Runs in Terminal', row, { id: 'codex' }) === 'Runs in Terminal', 'a part that holds the outcome\'s own word is never said twice');
  ok(M.oneStatusSentence('Its instructions don’t mention this project yet. — this computer · saved 2 weeks ago', { end: { word: 'No instructions' } }, { id: 'codex' }) === 'Its instructions don’t mention this project yet. — this computer · saved 2 weeks ago', 'control: a reason that is not the outcome\'s words stays');
  const d = JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/agents-setup/ready.json'), 'utf8'));
  const t = d.tools.find((x) => x.id === 'claude-code');
  t.bridge = { ...appOnly.bridge }; if (t.parts) t.parts.mcp = { ...t.bridge };
  // Its CLAUDE.md is current (the owner's case): its only trouble is the connection, so the outcome says it.
  const cur = d.tools.find((x) => x.id === 'antigravity').block;
  t.block = { ...cur, files: [{ ...cur.files[0], name: 'CLAUDE.md' }] }; if (t.parts) t.parts.block = { ...(t.parts.block || {}), state: 'ok' };
  t.toFix = []; d.toFix = (d.toFix || []).filter((f) => !(f && f.tool === 'claude-code'));
  const r = M.stepsTableModel(d, { machineWord: 'Mac', pro: true }).rows.find((x) => x.tool === 'claude-code');
  const words = [r.sub, ...Object.values(r.cells).map((c) => (c && c.text) || ''), r.end.word].join(' | ');
  const times = (words.match(/not connected in the terminal|has its own connection|claude app only/gi) || []).length;
  ok(times === 1, 'Claude Code (terminal), named only in the Claude app\'s file: its state is said ONCE in its row', words);
}

console.log(`\n${failed ? '✗' : '✓'} test-row-layout: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
