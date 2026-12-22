#!/usr/bin/env node
/**
 * The one PDF reader (src/brain/pdf-text.js, v4.22.0): a figure drawn on its own
 * arrives on its own, a figure drawn in pieces arrives whole, words are not torn,
 * columns of prose are not woven together, and a page without text is named.
 *
 * Every PDF here is drawn by hand (test-helpers/tiny-pdf.mjs), so each case says how
 * the pieces lie on the page. On v4.21.1 the first table read `Team12500650`.
 *
 * Run: node scripts/test-pdf-text.js
 */
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { tinyPdf, t, tm, tj, widthOf } from './test-helpers/tiny-pdf.mjs';
import { readPdf, unreadPagesNotice, rightToLeftNotice, pageTextFromItems } from '../src/brain/pdf-text.js';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');

let passed = 0;
let failed = 0;
const ok = (c, label, extra = '') => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${extra ? `\n      ${extra}` : ''}`); } };
const eq = (a, b, label) => ok(a === b, label, `got  ${JSON.stringify(a)}\n      want ${JSON.stringify(b)}`);
const section = (s) => console.log(`\n── ${s}`);
const read = async (ops, o) => (await readPdf(tinyPdf([].concat(ops), o))).text.trim();
/** Right-aligned at x. */
const r = (x, y, size, s, font) => t(x - widthOf(s, size), y, size, s, font);

section('Tables');
eq(await read(t(50, 700, 10, 'Team') + t(150, 700, 10, '12') + t(200, 700, 10, '500') + t(250, 700, 10, '650')),
  'Team | 12 | 500 | 650', 'cell by cell');
eq(await read(tj(50, 700, 10, ['Team', -5000, '12', -3000, '500', -3000, '650'])), 'Team | 12 | 500 | 650', 'one string with wide gaps');
eq(await read(tj(50, 700, 10, ['12', -1000, '500', -1000, '650'])), '12 | 500 | 650', 'one string, gaps of one font size');
eq(await read(tj(50, 700, 10, ['12', -600, '500', -600, '650'])), '12 | 500 | 650', 'and gaps of 0.6 of it');
eq(await read(tj(50, 700, 10, ['Of ', -280, 'them ', -280, '1 ', -280, '234 ', -280, 'left'])), 'Of  them  1  234  left', 'in a stretched line the same gap is a word space');
eq(await read(t(50, 700, 10, '650') + t(20, 700, 10, '12')), '12 | 650', 'cells drawn right to left are read left to right');
eq(await read(t(50, 700, 10, 'Team') + t(150, 701.5, 10, '12') + t(200, 698.8, 10, '500')), 'Team | 12 | 500', 'cells a little higher or lower are one row');
eq(await read(t(50, 700, 10, 'Team A ') + t(150, 700, 10, '12 ') + t(200, 700, 10, '500')), 'Team A | 12 | 500', 'typed spaces at the end of a cell do not hide the gap');
for (const gap of [1.2, 2, 3, 5]) {
  let x = 100; let ops = '';
  for (const s of ['12', '500', '650']) { ops += t(x, 700, 10, s); x += widthOf(s, 10) + gap; }
  eq(await read(t(20, 700, 10, 'The word spaces here are typed') + `${t(20, 680, 10, 'Row')}${ops.replaceAll(' 700 Tm', ' 680 Tm')}`),
    'The word spaces here are typed\nRow | 12 | 500 | 650', `figures ${gap / 10} of a font size apart stay apart`);
}
eq(await read(r(200, 700, 10, '1,234.50') + r(260, 700, 10, '7') + r(200, 685, 10, '88') + r(260, 685, 10, '12,000')), '1,234.50 | 7\n88 | 12,000', 'right-aligned figures');
eq(await read(t(50, 700, 10, 'Fee') + t(150, 700, 10, '€') + r(230, 700, 10, '1,234.00') + t(260, 700, 10, '-£') + r(330, 700, 10, '70')),
  'Fee | € 1,234.00 | -£ 70', 'a currency sign at the other side of its cell stays with its figure');
eq(await read(t(50, 700, 10, 'Loss') + t(150, 700, 10, '-') + t(200, 700, 10, '500')), 'Loss | - | 500', 'a dash that marks an empty cell never makes the next figure negative');
eq(await read(['Name:50 Q1:150 Q2:200 Q3:250', 'A:50 1:155 2:205 3:255', 'B:50 17:200 9:255', 'Total:50 29:250']
  .map((row, i) => row.split(' ').map((c) => { const [s, x] = c.split(':'); return t(+x, 700 - i * 15, 10, s); }).join('')).join('')),
  'Name | Q1 | Q2 | Q3\nA | 1 | 2 | 3\nB |  | 17 | 9\nTotal |  |  | 29', 'an empty cell keeps the figures after it in their own column');
eq(await read(t(50, 700, 10, 'Year') + t(150, 700, 10, '2025 budget and actual') + t(50, 685, 10, 'A') + t(150, 685, 10, '1') + t(230, 685, 10, '2')),
  'Year | 2025 budget and actual\nA | 1 | 2', 'a heading over two columns is left as it is');
const turned = (x, y, s) => tm([0, 1, -1, 0, x, y], 10, s);
eq(await read(turned(100, 50, 'Team') + turned(100, 150, '12') + turned(100, 200, '500') + turned(115, 50, 'B') + turned(115, 150, '7'), { rotate: 90 }),
  'Team | 12 | 500\nB | 7', 'a table on a turned page');
eq(await read(['Team', '12', '500'].map((c, i) => tm([10, 0, 0, 10, 50 + i * 40, 700], 1, c)).join('')), 'Team | 12 | 500', 'size given by the matrix, not the font');
eq(await read(t(50, 100, 10, '650') + tm([0, -1, 1, 0, 100, 50], 10, '7')), '650\n7', 'a turned note in the margin is not a cell of the row');

section('One figure in pieces is one figure');
eq(await read(t(50, 700, 10, '1,') + t(50 + widthOf('1,', 10), 700, 10, '234', 'F2')), '1,234', 'half of it bold');
eq(await read(tj(50, 700, 10, ['1', 30, '2', -40, '3', 20, '.', -30, '4'])), '123.4', 'pushed closer and apart a little');
eq(await read(['1', '2', '3', '4'].map((c, i) => t(50 + i * 5.56, 700, 10, c)).join('')), '1234', 'drawn digit by digit');
eq(await read(['2', '0', '2', '6'].map((c, i) => t(50 + i * 7.2, 700, 10, c)).join('')), '2026', 'set a little wide');
eq(await read(['9', '8', '7'].map((c, i) => t(50 + i * 8.4, 700, 10, c)).join('')), '9 8 7', 'single digits further apart: as drawn, neither one figure nor cells');
eq(await read(t(50, 700, 10, '650') + t(50.3, 700, 10, '650')), '650', 'drawn twice to look bold');
for (const s of ['1\u00a0234\u00a0567', '1 234', '1.234,50', '-3.2%', '–70', '(45)', '€70', '12:30', '2026-12-22', '10–20', '3/4']) {
  eq(await read(t(50, 700, 10, 'Row') + t(150, 700, 10, s) + t(300, 700, 10, '9')), `Row | ${s.replaceAll('\u00a0', ' ')} | 9`, `${JSON.stringify(s)} arrives as written`);
}
{
  const words = 'The office had 1 234 people in 2020 and 150 of them left it for good'.split(' ');
  let x = 50; const place = (gap) => { x = 50; return words.map((w) => { const op = t(x, 700, 10, w); x += widthOf(w, 10) + gap; return op; }).join(''); };
  // Letters are measured roughly, so the gaps differ from word to word, as in justified text.
  const items = (gap) => { x = 50; return words.map((w) => { const i = { str: w, width: w.length * 5, transform: [10, 0, 0, 10, x, 700] }; x += i.width + gap; return i; }); };
  eq(pageTextFromItems(items(2.8)), words.join(' '), 'a page that places every word keeps "1 234" one figure');
  eq(pageTextFromItems(items(4.5)), words.join(' '), 'also when the line is stretched');
  ok(place(2.8).length > 0, 'fixture draws');
}

section('Marks and powers');
const base = t(50, 700, 10, '650'); const e650 = 50 + widthOf('650', 10);
eq(await read(base + t(e650, 704, 6, '1') + t(e650 + 6, 700, 10, 'more')), '650¹ more', 'a footnote mark is not one more digit');
eq(await read(base + t(e650, 703.5, 6, '1,2') + t(200, 700, 10, '70')), '650¹,² | 70', 'two marks, then the next cell');
eq(await read(t(50, 700, 10, '10') + t(50 + widthOf('10', 10), 704, 6, '–6')), '10⁻⁶', 'a power');
eq(await read(t(50, 700, 10, 'CO') + t(65, 698, 6, '2') + t(71, 700, 10, '412')), 'CO₂ 412', 'a lowered figure');
eq(await read(t(50, 704, 6, '1') + t(56, 700, 10, 'Restated')), '¹ Restated', 'a mark that opens a line');
eq(await read(t(50, 700, 10, '650') + t(50, 688, 10, '1')), '650\n1', 'the next line is the next line');
eq(await read(t(50, 700, 18, 'Costs 2026') + t(50, 685, 8, '12 of 40')), 'Costs 2026\n12 of 40', 'small text under a heading is not a mark');

section('Prose');
eq(await read(tj(50, 700, 10, ['A', 70, 'V', 90, 'o', -10, 'id'])), 'AVoid', 'a word pushed together stays whole');
eq(await read(t(50, 700, 10, '•') + t(65, 700, 10, '10 items') + t(50, 685, 10, '1.') + t(70, 685, 10, '500 grams')), '• 10 items\n1. 500 grams', 'a list mark is not a cell');
const left = ['Left one', 'left two', 'left three']; const right = ['Right one', 'right two', 'right three'];
eq(await read(left.map((s, i) => t(50, 700 - i * 12, 10, s)).join('') + right.map((s, i) => t(320, 700 - i * 12, 10, s)).join('')),
  [...left, ...right].join('\n'), 'two columns, drawn one after the other, are read one after the other');
eq(await read(left.map((s, i) => t(50, 700 - i * 12, 10, s) + t(320, 700 - i * 12, 10, right[i])).join('')),
  left.map((s, i) => `${s} | ${right[i]}`).join('\n'), 'drawn line across line, the order is as before and the columns stay apart');
eq(pageTextFromItems([{ str: 'שלום', dir: 'rtl', width: 20, transform: [10, 0, 0, 10, 100, 700] }, { str: 'עולם', dir: 'rtl', width: 20, transform: [10, 0, 0, 10, 77, 700] }]), 'שלום עולם', 'right-to-left words drawn in reading order stay in it');
{
  let x = 50; const items = [];
  for (const c of 'TOTAL') { items.push({ str: c, width: 6, transform: [10, 0, 0, 10, x, 700] }); x += 9; }
  items.push({ str: '1', width: 5.56, transform: [10, 0, 0, 10, x + 8, 700] }, { str: '2', width: 5.56, transform: [10, 0, 0, 10, x + 8 + 8.56, 700] });
  eq(pageTextFromItems(items), 'TOTAL | 12', 'widely set letters and figures are not torn');
}

section('Real prints: Chrome and macOS, justified, 7 to 18 points, left to right and right to left');
{
  // Made by printing a page of random words and figures and keeping what pdf.js hands the
  // reader: [text, x, y, width, size, right-to-left]. No font travels with it.
  const prints = JSON.parse(readFileSync(new URL('./test-helpers/printed-pdf-items.json', import.meta.url), 'utf8'));
  const items = (list) => list.map(([str, x, y, width, size, rtl]) => ({ str, width, dir: rtl ? 'rtl' : 'ltr', transform: [size, 0, 0, size, x, y] }));
  const line = (s) => s.replace(/(\d-)\n(?=\d)/g, '$1').replace(/\s*\n\s*/g, ' ').trim();
  const same = (s) => s.normalize('NFKC').replaceAll('\u06cc', '\u064a');   // the fonts name one yeh for both
  for (const p of prints) {
    const got = pageTextFromItems(items(p.items));
    if (p.kind === 'lines') {
      const lines = got.split('\n').map(same);
      for (const w of p.want) ok(lines.includes(same(w)), `${p.from}: ${w}`, got);
    } else eq(p.kind === 'text' ? line(got) : got.trim(), p.want, `${p.from}: a ${p.kind} of ${p.want.length} characters arrives word for word`);
  }
  ok(new Set(prints.map((p) => p.from)).size > 12, `${prints.length} prints`);
}

section('A typed space is a word space, a typed space at the end of a cell is not');
eq(pageTextFromItems([{ str: 'The office had 1 ', width: 80, transform: [10, 0, 0, 10, 50, 700] }, { str: '234 people came', width: 75, transform: [10, 0, 0, 10, 131.5, 700] }]), 'The office had 1 234 people came', 'a figure across two drawn pieces of a sentence');
eq(await read([['Name', 'Plan', 'Real'], ['Fish', '12', '500'], ['Bread', '7', '650']].map((g, i) => { let x = 50; return g.map((s) => { const op = t(x, 700 - i * 15, 10, `${s} `); x += widthOf(`${s} `, 10) + 3; return op; }).join(''); }).join('')).then((s) => s.split('\n')[1]),
  'Fish | 12 | 500', 'two figures with a typed space after each stay two');

section('Right to left: what cannot be known is said');
{
  const he = (str, x, width, dir = 'rtl') => ({ str, dir, width, transform: [10, 0, 0, 10, x, 700] });
  const doubts = [];
  eq(pageTextFromItems([he('567', 50, 17, 'ltr'), he(' ', 67, 3, 'ltr'), he('234', 70, 17, 'ltr'), he(' ', 87, 3, 'ltr'), he('שלום', 90, 20)], {}, doubts), 'שלום 234 567', 'groups of three are read from right to left');
  eq(doubts.length, 1, 'and counted, because the page may mean the other order');
  ok(/Check "234 567"\./.test(rightToLeftNotice('a.pdf', { eitherOrder: doubts, wrongLetters: [] })), 'the person is told which figure', rightToLeftNotice('a.pdf', { eitherOrder: doubts }));
  ok(/names wrong letters .*\(pages 2 and 3\)/.test(rightToLeftNotice('a.pdf', { eitherOrder: [], wrongLetters: [2, 3] })), 'and on which pages the file itself names wrong letters');
  // pdf.js takes the ready-made pointed bet for a Latin letter and leaves this piece as it looks.
  eq(pageTextFromItems([he('\ufb31 ,\u05dd', 100, 20, 'ltr'), he('\u05e2\u05d5\u05dc', 120, 15)]), '\u05e2\u05d5\u05dc\u05dd, \ufb31', 'a piece that opens with a ready-made pointed letter is read in order');
  const row = (y, ...cells) => cells.map(([str, x, dir]) => ({ ...he(str, x, 10, dir), transform: [10, 0, 0, 10, x, y] }));
  eq(pageTextFromItems([...row(700, ['12', 50, 'ltr'], ['34', 100, 'ltr'], ['\u05d0\u05d1', 150]), ...row(685, ['56', 50, 'ltr'], ['78', 100, 'ltr']), ...row(670, ['91', 50, 'ltr'], ['23', 100, 'ltr'], ['\u05d2\u05d3', 150])]),
    '\u05d0\u05d1 | 34 | 12\n | 78 | 56\n\u05d2\u05d3 | 23 | 91', 'a row without its name keeps the empty first cell, on the right');
  eq(rightToLeftNotice('a.pdf', { eitherOrder: [], wrongLetters: [] }), null, 'nothing to say, nothing said');
}

section('Every way to draw a table, 400 random ones');
{
  let seed = 4220; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const figure = () => [() => `${rnd(1000)}`, () => `${1 + rnd(99)},${String(rnd(1000)).padStart(3, '0')}`, () => `${1 + rnd(99)}\u00a0${String(rnd(1000)).padStart(3, '0')}`,
    () => `-${rnd(90)}.${rnd(10)}%`, () => `(${rnd(900)})`, () => `€${rnd(900)}`, () => `${1 + rnd(9)}.${String(rnd(1000)).padStart(3, '0')},${10 + rnd(89)}`, () => `${2000 + rnd(30)}`][rnd(8)]();
  let wrong = 0; let first = '';
  for (let n = 0; n < 400; n++) {
    const cols = 2 + rnd(5); const rows = 2 + rnd(5); const size = 7 + rnd(8);
    const grid = Array.from({ length: rows }, (_, i) => [`Row ${String.fromCharCode(65 + i)}`, ...Array.from({ length: cols }, figure)]);
    const wide = Array.from({ length: cols + 1 }, (_, c) => Math.max(...grid.map((g) => widthOf(g[c], size))));
    const narrow = rnd(2) === 1;      // figure columns down to 0.25 of a font size apart
    const pads = wide.map((_, c) => size * (narrow && c ? 0.25 + rnd(30) / 100 : 0.6 + rnd(20) / 10)); const rightAligned = rnd(2) === 1; const way = rnd(3);
    let ops = '';
    grid.forEach((g, i) => {
      const y = 780 - i * size * 1.5; let x = 40; const at = [];
      g.forEach((s, c) => { at.push(rightAligned && c ? x + wide[c] - widthOf(s, size) : x); x += wide[c] + pads[c]; });
      if (way === 0) g.forEach((s, c) => { ops += t(at[c], y, size, s); });
      else if (way === 1) g.map((s, c) => [s, c]).reverse().forEach(([s, c]) => { ops += t(at[c], y, size, s); });
      else ops += `BT /F1 ${size} Tf\n${g.map((s, c) => t(at[c], y, size, s).match(/1 0 0 1 .*Tj/)[0]).join('\n')}\nET\n`;
    });
    const got = await read(ops); const want = grid.map((g) => g.join(' | ')).join('\n');
    if (got !== want) { wrong++; first = first || `${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`; }
  }
  ok(wrong === 0, `every cell of all 400 is read exactly (${wrong} wrong)`, first);
}

section('Pages that were not read');
{
  const text = t(50, 700, 10, 'A typed cover with 12 figures');
  const one = await readPdf(tinyPdf([text, null, null, null]));
  eq(JSON.stringify(one.pagesWithoutText), '[2,3,4]', 'pages without text are counted');
  ok(/3 of 4 pages hold no text .*were not read \(pages 2 to 4\)/.test(unreadPagesNotice('a.pdf', one) || ''), 'and named', unreadPagesNotice('a.pdf', one));
  const num = await readPdf(tinyPdf([text, t(300, 20, 8, 'Page 2 of 2')]));
  eq(JSON.stringify(num.pagesWithoutText), '[2]', 'a page number alone is not text');
  eq(unreadPagesNotice('a.pdf', await readPdf(tinyPdf([text, t(50, 700, 10, '1 200 | 33 400 | 5 000')]))), null, 'a page of figures only is a page with text; nothing is said');
  ok(/1 of 9 pages could not be opened, and was not read \(page 7\)/.test(unreadPagesNotice('a.pdf', { pages: 9, pagesWithoutText: [], pagesNotOpened: [7] })), 'a page that cannot be opened is named too');
  // A page whose object is missing: the rest is read, and the gap is said.
  const hurt = Buffer.from(tinyPdf([text, text, text]).toString('latin1').replace('/Kids [5 0 R 7 0 R 9 0 R]', '/Kids [5 0 R 99 0 R 9 0 R]'), 'latin1');
  const h = await readPdf(hurt);
  ok(h.pagesNotOpened.includes(2) && /12 figures/.test(h.text), 'a damaged page is said, never swallowed', JSON.stringify(h));
}

section('A table of contents (xref) that is a few bytes off, as many real files have');
{
  const good = tinyPdf([t(50, 700, 10, 'Packed 12,500 EUR'), t(50, 700, 10, 'Second 1 234')]);
  const off = (by, only = null) => { let n = -1; return Buffer.from(good.toString('latin1').replace(/^(\d{10}) 00000 n /gm, (m, a) => { n++; return only !== null && n !== only ? m : `${String(+a + by).padStart(10, '0')} 00000 n `; }), 'latin1'); };
  const want = (await readPdf(good)).text;
  ok(/Packed 12,500 EUR/.test(want) && /Second 1 234/.test(want), 'CONTROL: the good file is read');
  for (const by of [1, 7, -3]) eq((await readPdf(off(by))).text, want, `every entry ${by} off`);
  for (const k of [4, 6]) { const r = await readPdf(off(5, k)); eq(r.text, want, `only object ${k + 1} off (one page)`); eq(r.pagesNotOpened.length, 0, '  and no page is called unreadable'); }
  let err = null; try { await readPdf(Buffer.from('%PDF-1.4\nnot a pdf at all '.repeat(40))); } catch (e) { err = e; }
  ok(err, 'a file that is no PDF is still refused');
}

section('Nothing on stdout (the MCP reads PDFs too)');
{
  const log = console.log; const said = []; console.log = (...a) => said.push(a);
  try { await readPdf(Buffer.concat([tinyPdf([t(50, 700, 10, 'x')]).subarray(0, 500)])); } catch { /* broken on purpose */ }
  console.log = log;
  eq(JSON.stringify(said), '[]', 'a broken file prints nothing');
}

section('The ingest, the gate, the MCP and the plan read through it');
{
  const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-pdf-')));
  const DOMAINS = path.join(TMP, 'domains');
  process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'user'); process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
  process.env.CURATOR_TEST_INSTANCE_DIR = path.join(TMP, 'instances'); process.env.CURATOR_NO_OPEN = '1';
  for (const k of ['LLM_MODEL', 'LLM_PROVIDER', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY']) delete process.env[k];
  process.env.GEMINI_API_KEY = 'placeholder-not-a-real-key';
  mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });
  for (const f of ['raw', 'wiki/entities', 'wiki/concepts', 'wiki/summaries']) mkdirSync(path.join(DOMAINS, 'd', f), { recursive: true });
  writeFileSync(path.join(DOMAINS, 'd', 'CLAUDE.md'), '# Test\n'); writeFileSync(path.join(DOMAINS, 'd', 'wiki', 'index.md'), '# Index\n\n| Page | Type | Summary |\n|---|---|---|\n');
  writeFileSync(path.join(DOMAINS, 'd', 'wiki', 'log.md'), '# Log\n');
  const { __setDomainsDirOverride } = await import('../src/brain/config.js'); __setDomainsDirOverride(DOMAINS);
  const ingest = await import('../src/brain/ingest.js');
  const { readRawSourceText, appendManifestRecord, readManifest, hashRawSource } = await import('../src/brain/raw-store.js');
  const quiet = async (fn) => { const e = console.error; const w = console.warn; console.error = () => {}; console.warn = () => {}; try { return await fn(); } finally { console.error = e; console.warn = w; } };

  const table = t(50, 760, 10, 'Prices per team and month, all figures in euro, valid for the whole of 2026 and all regions')
    + Array.from({ length: 12 }, (_, i) => t(50, 700 - i * 15, 10, `Team ${i}`) + t(150, 700 - i * 15, 10, `${12 + i}`) + t(200, 700 - i * 15, 10, '500') + t(250, 700 - i * 15, 10, '650')).join('');
  const file = path.join(TMP, 'prices.pdf'); writeFileSync(file, tinyPdf([table, null, null]));
  const events = [];
  const llm = async (schema, prompt, max, fmt, onWait, opts) => {
    events.push({ call: prompt }); opts?.onUsage?.({ inputTokens: 1, outputTokens: 1, provider: 'gemini', model: 'fake-1' });
    return JSON.stringify({ title: 'Prices', pages: [{ path: 'summaries/prices.md', content: '# Prices\n\n## Key Takeaways\n- one\n\n## Key Facts\n- Team 0: 12\n' }] });
  };
  const res = await quiet(() => ingest.ingestFile('d', file, 'prices.pdf', false, (p) => events.push({ said: JSON.stringify(p) }), { llm, buildModel: 'fake-1' }));
  const call = events.findIndex((e) => e.call); const said = events.findIndex((e) => e.said && /2 of 3 pages hold no text/.test(e.said));
  ok(events[call].call.includes('Team 3 | 15 | 500 | 650'), 'the AI is shown the row with its cells apart');
  ok(said >= 0 && said < call, 'the unread pages are said before the first paid call');
  ok(res.warnings.some((w) => /"prices\.pdf": 2 of 3 pages hold no text .*pages 2 and 3/.test(w)), 'and in the result');
  const raw = path.join(DOMAINS, 'd', 'raw', 'prices.pdf');
  ok((await ingest.sourceTextForGate(file, 'prices.pdf')).includes('Team 3 | 15 | 500 | 650'), 'the hard-data gate reads the same text');
  ok((await readRawSourceText(raw)).text.includes('Team 3 | 15 | 500 | 650'), 'and so does get_raw_source');

  const sha256 = await hashRawSource(raw);
  const plan = async () => (await ingest.planRepeatIngest('d', sha256, 'fake-1', { sourceText: () => ingest.sourceTextForGate(raw, 'prices.pdf') }));
  eq((await plan()).kind, 'nothing', 'read once with this reader: adding it again costs nothing');
  eq((await readManifest('d')).filter((x) => x.completed).pop().keyFacts, 2, 'its record says which reader read it');
  await appendManifestRecord('d', { filename: 'prices.pdf', sha256, bytes: 1, summaryPath: 'summaries/prices.md', ingestedAt: new Date().toISOString(), completed: true, model: 'fake-1', gaps: 0, keyFacts: 1 });
  const again = await plan();
  eq(again.kind, 'key-facts', 'a PDF table read by an older version earns one fresh reading');
  ok(/figures ran together/.test(again.reason), 'and the reason says why');
  const prose = path.join(DOMAINS, 'd', 'raw', 'prose.pdf');
  writeFileSync(prose, tinyPdf([Array.from({ length: 20 }, (_, i) => t(50, 760 - i * 14, 10, `In 2026 the harbour office moved 1${i}0 boats, 2${i}5 crates and 3${i} people.`)).join('')]));
  await appendManifestRecord('d', { filename: 'prose.pdf', sha256: await hashRawSource(prose), bytes: 1, summaryPath: 'summaries/prices.md', ingestedAt: new Date().toISOString(), completed: true, model: 'fake-1', gaps: 0, keyFacts: 1 });
  eq((await ingest.planRepeatIngest('d', await hashRawSource(prose), 'fake-1')).kind, 'nothing', 'a PDF with no table does not: nothing in it was joined');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
