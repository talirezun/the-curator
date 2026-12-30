#!/usr/bin/env node
/**
 * test-kit-parts.js — OFFLINE. The shared kit, v1 (2026-11-27): the parts
 * every view rebuilt from phase 2 on must use, driven through their REAL
 * markup and wire functions in a small DOM (test-helpers/kit-dom.js).
 *
 *   §1  status chip — the vocabulary is CLOSED (an unknown kind or word
 *       throws), every chip has a word and a mark, the count form, a CSS
 *       rule and a distinct SHAPE per kind, reduced motion
 *   §2  status tones — ≥ 4.5:1 for the chip's word in BOTH themes, against
 *       --surface and against the chip's own tint, recomputed from
 *       tokens/color.css (with a control that the old light tones fail)
 *   §3  notice — three tones only, the two-action cap, roles, the ≤ 12-word
 *       title warning (once), "Why?" through the one ⓘ mechanism
 *   §4  row — the whole row is the target (one open control per row), the
 *       action never opens it, Space on the link form, no nested control
 *   §5  tabs + segmented — roving tabindex and arrows/Home/End, aria,
 *       2–4 choices
 *   §6  data table — sorting (numbers, text, nulls last, stable), aria-sort
 *       on the sorted head only, right-aligned tabular numbers,
 *       a row opens (but not from another control), the stacked labels
 *   §7  the fold rule — `cur-fold` is the one fold: no kit part emits a
 *       <details> or a fold class of its own
 *   §8  page anatomy, verbs, prefix ownership, the dev-only kit page gate
 *   §9  checklist (Agents setup, owner decision 1) — ONE action per item,
 *       the instructions item's fixed pair the single named exception; a
 *       closed state list said in words; the proof line unnumbered; one
 *       to-do line tinted; the folded (Ready) form
 */

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from './test-helpers/kit-dom.js';
import { statusChip, STATUS_KINDS, STATUS_WORDS } from '../src/public/next/shared/status.js';
import { notice, NOTICE_TONES, __resetNoticeWarnings } from '../src/public/next/shared/notice.js';
import { row, wireRows } from '../src/public/next/shared/row.js';
import { tabs, segmented, wireTabs, patchTabs, wireSegmented, resumeSegmented, tabPanelAttrs, nextIndex } from '../src/public/next/shared/tabs.js';
import { table, wireTable, sortRows, nextSort } from '../src/public/next/shared/table.js';
import { objectPage } from '../src/public/next/shared/object-page.js';
import { checklist, CHECKLIST_STATES, CHECKLIST_LEADS, CHECKLIST_PAIR, ROUTE_KEYS } from '../src/public/next/shared/checklist.js';
import * as VERBS from '../src/public/next/shared/verbs.js';
import { iconButton } from '../src/public/next/shared/button.js';
import { explainerHtml } from '../src/public/next/shared/explainer.js';
import { kitPageAllowed } from '../src/routes/kit-page.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = path.join(ROOT, 'src', 'public', 'next');
const read = (rel) => readFileSync(path.join(NEXT, rel), 'utf8');
const stripCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

let passed = 0, failed = 0;
function ok(c, m, detail) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m + (detail !== undefined ? ' — ' + String(detail).slice(0, 400) : '')); }
}
function throws(fn, m) { let t = false; try { fn(); } catch { t = true; } ok(t, m); }
function section(t) { console.log('\n' + t); }
const text = (html) => parse(html).textContent.replace(/\s+/g, ' ').trim();

// ═══════════════════════════════════════════════════════════════════════════
section('§1  STATUS CHIP — a closed vocabulary');
{
  ok(JSON.stringify(STATUS_KINDS) === JSON.stringify(['ready', 'needs-you', 'working', 'off', 'unknown', 'error']),
    'the kinds are exactly the six of decision D9', STATUS_KINDS.join(','));
  ok(Object.isFrozen(STATUS_WORDS) && STATUS_KINDS.every((k) => Object.isFrozen(STATUS_WORDS[k])), 'the vocabulary is frozen');
  const WANT = { ready: 'Ready', 'needs-you': 'Needs you', working: 'Working', off: 'Not connected', unknown: 'Unknown', error: 'Failed' };
  for (const k of STATUS_KINDS) {
    const d = parse(statusChip(k));
    const chip = d.querySelector('.kit-chip');
    ok(chip && chip.classList.contains('kit-chip-' + k) && chip.getAttribute('data-status') === k
       && chip.querySelector('.kit-chip-mark') && chip.querySelector('.kit-chip-mark').getAttribute('aria-hidden') === 'true'
       && chip.querySelector('.kit-chip-label').textContent === WANT[k],
      k + ': shape mark (aria-hidden) + the word "' + WANT[k] + '" + its tone class');
  }
  ok(text(statusChip('off', { label: 'Off' })) === 'Off', 'off may also say "Off"');
  throws(() => statusChip('done'), 'an unknown kind THROWS');
  throws(() => statusChip(''), 'an empty kind THROWS');
  throws(() => statusChip('ready', { label: 'All good' }), 'a word outside the kind\'s list THROWS');
  throws(() => statusChip('error', { label: 'Ready' }), 'another kind\'s word THROWS');
  ok(text(statusChip('needs-you', { count: 21, label: 'to review' })) === '21 to review', 'the count form: "21 to review"');
  ok(text(statusChip('ready', { count: 3527, label: 'pages checked' })) === '3,527 pages checked', 'the count is a fmtCount figure');
  throws(() => statusChip('needs-you', { count: 3 }), 'a count with no label THROWS');
  throws(() => statusChip('needs-you', { count: NaN, label: 'x' }), 'a count that is not a number THROWS');
  ok(text(statusChip('ready', { count: 2, label: '<b>x</b>' })) === '2 <b>x</b>' && !/<b>/.test(statusChip('ready', { count: 2, label: '<b>x</b>' })),
    'the count label is escaped');

  const css = stripCss(read('shared/status.css'));
  const rule = (sel) => { const m = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}').exec(css); return m ? m[1] : null; };
  const defined = [...css.matchAll(/\.kit-chip-([a-z-]+)\s*[{,]/g)].map((m) => m[1]).filter((k) => !['mark', 'label'].includes(k));
  ok(STATUS_KINDS.every((k) => defined.includes(k)) && defined.every((k) => STATUS_KINDS.includes(k)),
    'the stylesheet styles every kind and no other (both directions)', defined.join(','));
  ok(/rotate\(45deg\)/.test(rule('.kit-chip-needs-you .kit-chip-mark') || ''), 'needs you: a DIAMOND');
  ok(/border-radius:\s*1px/.test(rule('.kit-chip-error .kit-chip-mark') || '') && !/rotate/.test(rule('.kit-chip-error .kit-chip-mark') || ''), 'failed: a SQUARE');
  ok(/background:\s*transparent/.test(rule('.kit-chip-off .kit-chip-mark') || '') && /solid/.test(rule('.kit-chip-off .kit-chip-mark') || ''), 'off: a HOLLOW ring');
  ok(/dashed/.test(rule('.kit-chip-unknown .kit-chip-mark') || ''), 'unknown: a DASHED ring');
  ok(/animation:\s*curator-spin/.test(rule('.kit-chip-working .kit-chip-mark') || ''), 'working: a turning ring');
  ok(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.kit-chip-working \.kit-chip-mark\s*\{[^}]*animation:\s*none/.test(css), '…which stands still under reduced motion');
  for (const [k, tok] of [['ready', 'status-ok'], ['needs-you', 'status-attn'], ['error', 'status-err'], ['working', 'status-work'], ['off', 'status-off'], ['unknown', 'status-off']]) {
    ok(new RegExp('color:\\s*var\\(--' + tok + '\\)').test(rule('.kit-chip-' + k) || ''), k + ': its word takes --' + tok);
  }
  ok(!/--id-\d|cur-sb-dot/.test(css), 'no identity colour on a chip (D9: identity stays on the identity dot)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2  STATUS TONES — ≥ 4.5:1 in both themes, recomputed from the tokens');
{
  const colorCss = stripCss(read('tokens/color.css'));
  const lightAt = colorCss.indexOf('[data-theme="light"]');
  const block = (s) => { const m = {}; for (const x of s.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) m[x[1]] = x[2].trim(); return m; };
  const dark = block(colorCss.slice(0, lightAt));
  const light = { ...dark, ...block(colorCss.slice(lightAt)) };
  const resolve = (t, name, depth = 0) => {
    let v = t[name];
    if (v === undefined) throw new Error('undefined token ' + name);
    for (let i = 0; i < 10 && /^var\(/.test(v); i++) v = t[/^var\((--[a-z0-9-]+)\)$/.exec(v)[1]];
    return v;
  };
  const rgba = (v) => {
    let m = /^#([0-9a-f]{6})$/i.exec(v);
    if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16), 1];
    m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(v);
    if (m) return [+m[1], +m[2], +m[3], +m[4]];
    throw new Error('unparsed colour ' + v);
  };
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (fg, bg) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
  ok(Math.abs(ratio([0, 0, 0], [255, 255, 255]) - 21) < 0.01 && Math.abs(ratio([9, 9, 9], [9, 9, 9]) - 1) < 0.001, 'control: black on white is 21.00, a colour on itself 1.00');
  const TONES = [['--status-ok', '--status-ok-tint'], ['--status-attn', '--status-attn-tint'], ['--status-err', '--status-err-tint'], ['--status-work', '--status-work-tint'], ['--status-off', null]];
  for (const [theme, t] of [['dark', dark], ['light', light]]) {
    const surface = rgba(resolve(t, '--surface'));
    for (const [fgName, tintName] of TONES) {
      const fg = rgba(resolve(t, fgName));
      const onSurface = ratio(fg, surface);
      const onTint = tintName ? ratio(fg, over(rgba(resolve(t, tintName)), surface)) : onSurface;
      const worst = Math.min(onSurface, onTint);
      ok(worst >= 4.5, theme + ' ' + fgName + ': ' + onSurface.toFixed(2) + ' on --surface, ' + onTint.toFixed(2) + ' on its tint (≥ 4.5)');
    }
  }
  // Anti-vacuity: the tokens the light theme could NOT reuse really fail.
  const surfL = rgba(resolve(light, '--surface'));
  ok(ratio(rgba(resolve(light, '--success-text')), surfL) < 4.5 && ratio(rgba(resolve(light, '--attention-text')), surfL) < 4.5,
    'control: light --success-text and --attention-text measure under 4.5 (why --status-* exist)');
  for (const name of ['--status-ok', '--status-attn', '--status-err', '--status-work', '--status-off', '--status-ok-tint', '--status-attn-tint', '--status-err-tint', '--status-work-tint', '--status-attn-border', '--status-err-border']) {
    ok(dark[name] !== undefined && block(colorCss.slice(lightAt))[name] !== undefined, name + ' is defined in BOTH themes');
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3  NOTICE');
{
  ok(JSON.stringify(NOTICE_TONES) === '["info","attention","error"]', 'three tones');
  throws(() => notice({ tone: 'warning', title: 'x' }), 'an unknown tone THROWS');
  throws(() => notice({ tone: 'info' }), 'a notice with no title THROWS');
  const two = notice({ tone: 'attention', title: 'Two choices', actions: [{ label: 'A', primary: true }, { label: 'B' }] });
  ok(parse(two).querySelectorAll('button').length === 2, 'two actions render as two buttons');
  throws(() => notice({ tone: 'info', title: 'Three', actions: [{ label: 'A' }, { label: 'B' }, { label: 'C' }] }), 'a THIRD action THROWS (the cap is two)');
  const roles = Object.fromEntries(NOTICE_TONES.map((t) => [t, parse(notice({ tone: t, title: 'x' })).querySelector('.kit-notice').getAttribute('role')]));
  ok(roles.info === 'status' && roles.attention === 'status' && roles.error === 'alert', 'roles: status, status, alert', JSON.stringify(roles));
  // Final round (sync-v8, O3): a hostile `detail` (a server's error text) is escaped, never markup.
  const hostile = notice({ tone: 'error', title: 'Failed', line: 'x', detail: '<img src=x onerror="alert(1)"><script>bad()</script>' });
  const hd = parse(hostile);
  ok(!hd.querySelector('img') && !hd.querySelector('script') && /&lt;img src=x/.test(hostile)
    && hd.querySelector('.kit-notice-detail code').textContent === '<img src=x onerror="alert(1)"><script>bad()</script>',
    'O3: a hostile detail is escaped — no element made, the text shown as written', hostile);
  const glyphs = NOTICE_TONES.map((t) => /<svg[\s\S]*?<\/svg>/.exec(notice({ tone: t, title: 'x' }))[0]);
  ok(new Set(glyphs).size === 3, 'each tone has its own glyph SHAPE');
  ok(!glyphs[0].includes('M12 11v5M12 8h.01'), 'the info glyph is not the ⓘ (the explainer\'s control)');
  const warns = [];
  const orig = console.warn;
  console.warn = (m) => warns.push(String(m));
  __resetNoticeWarnings();
  const long = 'This title has far more than twelve words in it so it should warn once';
  notice({ tone: 'info', title: long }); notice({ tone: 'info', title: long });
  notice({ tone: 'info', title: 'Exactly twelve words are fine here and so this one never warns' });
  console.warn = orig;
  ok(warns.length === 1 && warns[0].includes(long), 'a title over 12 words warns ONCE; twelve does not', JSON.stringify(warns));
  ok(text(notice({ tone: 'info', title: long })).includes(long), '…and is still rendered in full (a warning is never dropped)');
  const why = parse(notice({ tone: 'attention', title: 'Why test', why: 'context.setup', id: 'w1' }));
  const btn = why.querySelector('[data-tx-info]');
  ok(btn && btn.textContent === 'Why?' && btn.getAttribute('data-tx-info') === 'w1' && btn.getAttribute('aria-expanded') === 'false'
     && btn.classList.contains('tx-vh-info') && !btn.hasAttribute('aria-label'),
    '"Why?" is the one ⓘ mechanism (data-tx-info, aria-expanded), named by its visible word');
  const panel = why.querySelector('.tx-vh-panel');
  ok(panel && panel.getAttribute('id') === 'w1' && panel.hasAttribute('hidden')
     && notice({ tone: 'attention', title: 'Why test', why: 'context.setup', id: 'w1' }).includes(explainerHtml('context.setup')),
    '…and opens the explainer entry itself, closed until pressed');
  throws(() => notice({ tone: 'info', title: 'x', why: 'no.such-key' }), 'an unknown explainer key THROWS');
  ok(!/<script|onerror/.test(notice({ tone: 'info', title: '<script>x</script>', line: '<img onerror=1>' }).replace(/&lt;[^&]*&gt;/g, '')), 'title and line are escaped');
  const attrs = parse(notice({ tone: 'info', title: 'x', actions: [{ label: 'Go', attrs: { 'data-go': '1', onclick: 'evil()' } }] })).querySelector('button');
  ok(attrs.getAttribute('data-go') === '1' && !attrs.hasAttribute('onclick'), 'an action takes data-/aria- attributes only');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4  ROW — the whole row is the target');
{
  const html = row({ id: 'r1', dot: 'cur-sb-dot-2 bad"class', title: 'Claude Code', meta: 'Last note 27 min ago', status: statusChip('ready'), action: { label: 'Update', attrs: { 'data-up': 'r1' } }, opens: true }) +
    row({ id: 'r2', title: 'Linked', opens: true, href: '/next/#x' }) +
    row({ id: 'r3', title: 'Plain', meta: 'not a door' });
  const d = parse(html);
  const r1 = d.querySelector('[data-kit-row="r1"]');
  const targets = r1.querySelectorAll('[data-kit-row-open]');
  ok(targets.length === 1 && targets[0].tagName === 'BUTTON' && targets[0].textContent === 'Claude Code',
    'ONE open target per row, a <button> named by the title (Enter and Space are a button\'s own)');
  ok(r1.classList.contains('kit-row-opens') && r1.querySelector('.kit-row-chev'), 'a row that opens carries the chevron');
  ok(r1.querySelector('.kit-row-dot').getAttribute('class') === 'kit-row-dot cur-sb-dot cur-sb-dot-2', 'the identity dot class is filtered to the class alphabet', r1.querySelector('.kit-row-dot').getAttribute('class'));
  ok(!targets[0].querySelector('button, a'), 'no control inside the open target (no nested interactive content)');
  ok(r1.querySelectorAll('button').length === 2, 'the row has its open target and its ONE action, nothing else');
  ok(d.querySelector('[data-kit-row="r3"]').querySelectorAll('button, a').length === 0 && !d.querySelector('[data-kit-row="r3"] .kit-row-chev'), 'a row that does not open has no control and no chevron');
  const opened = [];
  wireRows(d, (id, el, e) => { opened.push(id); if (e && e.preventDefault) e.preventDefault(); });
  targets[0].click();
  d.querySelector('[data-up="r1"]').click();
  r1.querySelector('.kit-row-meta').click();
  ok(JSON.stringify(opened) === '["r1"]', 'pressing the title opens; pressing the action does NOT; a press on the meta reaches the stretched target in a browser (scripts/kit-shots.mjs measures that)', JSON.stringify(opened));
  const link = d.querySelector('[data-kit-row="r2"] a[data-kit-row-open]');
  ok(link && link.getAttribute('href') === '/next/#x', 'the link form is a real <a href>');
  const ev = link.dispatch('keydown', { key: ' ' });
  ok(ev.defaultPrevented && opened[1] === 'r2', 'Space on the link form opens it (and does not scroll the page)', JSON.stringify(opened));
  throws(() => row({ title: 'x', opens: true, href: 'javascript:alert(1)' }), 'an unsafe href THROWS');
  throws(() => row({ title: '' }), 'a row with no title THROWS');
  const css = stripCss(read('shared/row.css'));
  ok(/\.kit-row-open\s*\{[^}]*cursor:\s*pointer/.test(css), 'the open target shows the pointer');
  ok(/\.kit-row-wrap \.kit-row-title\s*\{[^}]*white-space:\s*normal/.test(css) && /kit-row-wrap/.test(row({ title: 'x', wrap: true })) && !/kit-row-wrap/.test(row({ title: 'x' })),
    'row `wrap` (v4.7.0): opt-in, the title wraps instead of being ellipsised; off by default');
  {
    const plain = row({ id: 'q', title: 'x', meta: 'm', icon: 'plus', opens: true });
    ok(/kit-row-quiet/.test(row({ id: 'q', title: 'x', meta: 'm', icon: 'plus', opens: true, quiet: true })) && /kit-row-meta-end/.test(row({ id: 'q', title: 'x', meta: 'm', opens: true, metaEnd: true })) &&
      !/kit-row-quiet|kit-row-meta-end/.test(plain) && plain === row({ id: 'q', title: 'x', meta: 'm', icon: 'plus', opens: true, quiet: false, metaEnd: false }),
      'row `quiet` and `metaEnd` (Ask fix round 1, D6/D4): opt-in classes; byte-identical without them');
    ok(/\.kit-row-quiet\s*\{[^}]*flex-wrap:\s*nowrap/.test(css) && /\.kit-row-quiet \.kit-row-ic\s*\{[^}]*background:\s*none/.test(css) && /\.kit-row-meta-end \.kit-row-text\s*\{[^}]*flex-direction:\s*row/.test(css),
      '…a quiet row never wraps and its icon is a plain glyph; metaEnd puts the meta on the title\'s line');
  }
  ok(/\.kit-row-open::after\s*\{[^}]*position:\s*absolute[^}]*inset:\s*0/.test(css) && /\.kit-row\s*\{[^}]*position:\s*relative/.test(css), 'its ::after is stretched over the row');
  ok(/\.kit-row-opens:hover\s*\{[^}]*var\(--mat-row-hover\)/.test(css), 'a visible hover, on the alpha overlay');
  ok(/\.kit-row-act\s*\{[^}]*z-index:\s*1/.test(css.replace(/\.kit-row-status,\s*/, '')), 'the action sits ABOVE the stretch');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5  TABS and SEGMENTED');
{
  const ITEMS = [{ id: 'now', label: 'Now' }, { id: 'agents', label: 'Agents', count: 3 }, { id: 'kit', label: 'Starting kit' },
    { id: 'history', label: 'History', count: 1045 }];
  const strip = parse(tabs({ id: 'p', label: 'Project', items: ITEMS.slice(0, 3), active: 'agents' }));
  const four = parse(tabs({ id: 'p', label: 'Project', items: ITEMS, active: 'no-such-tab' }));
  ok(four.querySelectorAll('[role="tab"]').length === 4 && four.querySelector('[aria-selected="true"]').getAttribute('data-kit-tab') === 'now', 'an active id that names no tab falls back to the first');
  const list = strip.querySelector('[role="tablist"]');
  ok(list.getAttribute('aria-label') === 'Project', 'role="tablist" with its name');
  const ts = strip.querySelectorAll('[role="tab"]');
  ok(ts.every((t) => t.getAttribute('aria-controls') === 'p-panel-' + t.getAttribute('data-kit-tab') && t.getAttribute('id') === 'p-tab-' + t.getAttribute('data-kit-tab')),
    'every tab controls its panel by id');
  ok(ts.map((t) => t.getAttribute('aria-selected') + t.getAttribute('tabindex')).join(',') === 'false-1,true0,false-1', 'ROVING: only the selected tab is in the tab order');
  ok(four.querySelector('[data-kit-tab="history"] .kit-tab-count').textContent === '1,045', 'a tab count is a fmtCount figure');
  ok(tabPanelAttrs('p', 'agents') === ' role="tabpanel" id="p-panel-agents" aria-labelledby="p-tab-agents" tabindex="0"', 'the panel attributes match the tab');
  // v4.24.0: the one tab bar. State, need, sign; the same tabs patched in place.
  const LIVE = [{ id: 'a', label: 'Handoffs', icon: 'handoff', state: '3 min ago' }, { id: 'b', label: 'Agents', icon: 'agents', need: 2, needWord: 'need you', stateHtml: '<b>2</b> of 4' }];
  const bar = parse(tabs({ id: 'l', label: 'P', items: LIVE, active: 'a', brain: 'agents' }));
  const barEl = bar.querySelector('[role="tablist"]');
  ok(barEl.classList.contains('kit-tabs-live') && barEl.getAttribute('data-brain') === 'agents' && !list.classList.contains('kit-tabs-live') && list.classList.contains('kit-tabs-bar'), 'a state makes the bar live (equal widths); names alone keep their own widths');
  ok(bar.querySelectorAll('.kit-tab-state').map((e) => e.textContent).join('|') === '3 min ago|2 of 4' && /kit-count-need/.test(tabs({ id: 'l', items: LIVE })) && (tabs({ id: 'l', items: LIVE }).match(/<svg/g) || []).length === 2, 'each tab: its sign, its state, ◆ only where something needs you');
  ok(/&lt;i&gt;/.test(tabs({ id: 'l', items: [{ id: 'a', label: 'A', state: '<i>' }] })), 'a state is escaped (stateHtml is the trusted form)');
  ok(!/kit-tabs-bar|kit-tabs-live/.test(tabs({ id: 'l', plain: true, items: LIVE })), 'plain: names only, no bar and no plate');
  const kept = bar.querySelectorAll('[role="tab"]');
  ok(patchTabs(bar, { id: 'l', items: [{ ...LIVE[0], state: 'just now' }, { ...LIVE[1], need: 0 }] }) === true && bar.querySelectorAll('[role="tab"]').every((t, i) => t === kept[i])
    && kept[0].querySelector('.kit-tab-state').textContent === 'just now' && !kept[1].querySelector('.kit-count-need') && kept[0].getAttribute('aria-selected') === 'true', 'patchTabs: a new state, a need that is gone; the same nodes, the same tab chosen');
  ok(patchTabs(bar, { id: 'l', items: LIVE.slice(0, 1) }) === false && patchTabs(bar, { id: 'l', items: [LIVE[1], LIVE[0]] }) === false && patchTabs(bar, { id: 'zz', items: LIVE }) === false && patchTabs(bar, { id: 'l', items: LIVE.map(({ id, label }) => ({ id, label })) }) === false, 'patchTabs refuses other tabs: the caller paints the strip again');
  const changes = [];
  wireTabs(strip, (id) => changes.push(id));
  const key = (el, k) => el.dispatch('keydown', { key: k });
  ts[1].focus(); key(ts[1], 'ArrowRight');
  ok(strip.doc.activeElement === ts[2] && ts[2].getAttribute('aria-selected') === 'true' && ts[2].getAttribute('tabindex') === '0'
     && ts[1].getAttribute('tabindex') === '-1' && changes[0] === 'kit', 'ArrowRight moves focus AND selection (automatic activation)');
  key(ts[2], 'ArrowRight');
  ok(strip.doc.activeElement === ts[0] && changes[1] === 'now', 'ArrowRight from the last WRAPS to the first');
  key(ts[0], 'ArrowLeft');
  ok(strip.doc.activeElement === ts[2], 'ArrowLeft from the first wraps to the last');
  key(ts[2], 'Home'); ok(strip.doc.activeElement === ts[0], 'Home → first');
  key(ts[0], 'End'); ok(strip.doc.activeElement === ts[2], 'End → last');
  const before = changes.length;
  const e = key(ts[2], 'a');
  ok(changes.length === before && !e.defaultPrevented, 'another key is left alone');
  ts[0].click();
  ok(ts[0].getAttribute('aria-selected') === 'true' && changes[changes.length - 1] === 'now', 'a click selects');
  ok(nextIndex(3, 0, 'ArrowLeft') === 2 && nextIndex(3, 2, 'ArrowRight') === 0 && nextIndex(0, 0, 'Home') === null, 'nextIndex: wrap both ways, nothing to move in an empty strip');

  throws(() => segmented({ id: 's', items: [{ id: 'a', label: 'A' }] }), 'segmented: one choice THROWS');
  throws(() => segmented({ id: 's', items: 'abcde'.split('').map((c) => ({ id: c, label: c })) }), 'segmented: five choices THROW (use the listbox)');
  const seg = parse(segmented({ id: 's', label: 'Window', items: [{ id: 'auto', label: 'Automatic' }, { id: '200k', label: '200k' }, { id: '1m', label: '1M' }], active: '200k' }));
  ok(seg.querySelector('[role="radiogroup"]').getAttribute('aria-label') === 'Window', 'role="radiogroup", named');
  const rs = seg.querySelectorAll('[role="radio"]');
  ok(rs.map((r) => r.getAttribute('aria-checked') + r.getAttribute('tabindex')).join(',') === 'false-1,true0,false-1', 'aria-checked, roving tabindex');
  const segChanges = [];
  wireSegmented(seg, (id) => segChanges.push(id));
  rs[1].focus(); key(rs[1], 'ArrowRight');
  ok(seg.doc.activeElement === rs[2] && rs[2].getAttribute('aria-checked') === 'true' && segChanges[0] === '1m', 'arrows move and select');
  // v4.24.1: the plate, a sign, a key, a press the page refuses
  const TOOLS = [{ id: 'move', label: 'Move', icon: 'move', key: 'V', title: 'Drag turns' }, { id: 'select', label: 'Select' }];
  ok(segmented({ id: 's', label: 'L', items: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], active: 'a' })
    === '<div class="kit-seg" role="radiogroup" data-kit-segmented="s" aria-label="L"><button type="button" role="radio" class="kit-seg-opt is-active" aria-checked="true" tabindex="0" data-kit-seg="a">A</button><button type="button" role="radio" class="kit-seg-opt" aria-checked="false" tabindex="-1" data-kit-seg="b">B</button></div>',
  'without the new options a segmented control is byte for byte what it was');
  const pl = segmented({ id: 't', plate: true, frame: false, items: TOOLS, active: 'move' });
  ok(/class="kit-seg kit-seg-plate kit-seg-bare"/.test(pl) && /title="Drag turns" aria-keyshortcuts="V" data-kit-seg="move"><svg[^>]*data-icon="move"/.test(pl) && /<kbd class="kit-seg-key" aria-hidden="true">V<\/kbd>/.test(pl), 'plate, no frame, a sign, hover words and a key');
  const made = (o) => { const el = parse(segmented({ id: 't', plate: true, ...o, items: TOOLS, active: 'move' })); const bs = el.querySelectorAll('[role="radio"]'); const runs = [];
    bs.forEach((b, i) => { b.offsetLeft = i * 60; b.offsetWidth = 60; b.animate = (f, t) => { runs.push([b.getAttribute('data-kit-seg'), f[0].transform, t.pseudoElement]); return {}; }; }); return { el, bs, runs }; };
  const g = made({}); wireSegmented(g.el, () => {}); g.bs[1].click();
  ok(g.runs.length === 1 && g.runs[0].join() === 'select,translateX(-60px),::before', 'a press lets the plate glide once, from where it was', JSON.stringify(g.runs));
  const g2 = made({}); g2.bs[0].setAttribute('aria-checked', 'false'); g2.bs[1].setAttribute('aria-checked', 'true'); resumeSegmented(g2.el);
  ok(g2.runs.length === 1 && g2.runs[0][0] === 'select', 'painted again on the way: it goes on');
  const no = made({}); const said = []; wireSegmented(no.el, (id) => said.push(id), { refuses: (id) => id === 'select' }); no.bs[1].click(); key(no.bs[0], 'ArrowRight');
  ok(!said.length && !no.runs.length && no.bs[0].getAttribute('aria-checked') === 'true' && no.bs[1].getAttribute('aria-checked') === 'false' && no.el.doc.activeElement === no.bs[1], 'a refused press: the mark stays, nothing moves, the keyboard still walks on');
  const old = parse(segmented({ id: 'o', items: TOOLS, active: 'move' })); const om = []; old.querySelectorAll('[role="radio"]').forEach((b, i) => { b.offsetLeft = i; b.offsetWidth = 1; b.animate = () => om.push(1); }); wireSegmented(old, () => {}); old.querySelectorAll('[role="radio"]')[1].click();
  ok(!om.length, 'a segmented control without a plate does not move');
  ok(/ disabled aria-disabled="true"/.test(iconButton({ icon: 'undo', label: 'Undo', disabled: true })) && !/disabled/.test(iconButton({ icon: 'undo', label: 'Undo' })), 'iconButton: the real disabled attribute, only when asked');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6  DATA TABLE');
{
  const COLS = [{ id: 'name', label: 'Name', sort: true }, { id: 'size', label: 'Size', numeric: true, sort: true },
    { id: 'model', label: 'Model' }, { id: 'note', label: 'Note' }];
  const ROWS = [
    { id: 'a', cells: { name: 'beta', size: { text: '2 KB', sort: 2048 }, model: 'm1', note: '<b>x</b>' } },
    { id: 'b', cells: { name: 'alpha', size: { text: '10 KB', sort: 10240 }, model: 'm2' } },
    { id: 'c', cells: { name: 'Gamma', size: null, model: 'm3' } },
    { id: 'd', cells: { name: 'alpha', size: { text: '1 KB', sort: 1024 } } },
  ];
  const ids = (rows) => rows.map((r) => r.id).join('');
  ok(ids(sortRows(ROWS, COLS, { id: 'size', dir: 'desc' })) === 'badc', 'numbers sort as numbers, descending; an unknown value LAST');
  ok(ids(sortRows(ROWS, COLS, { id: 'size', dir: 'asc' })) === 'dabc', '…ascending; the unknown still last');
  ok(ids(sortRows(ROWS, COLS, { id: 'name', dir: 'asc' })) === 'bdac', 'text sorts case-insensitively and STABLY (alpha, alpha keep their order)');
  ok(ids(sortRows(ROWS, COLS, { id: 'note', dir: 'asc' })) === 'abcd', 'a column that does not sort leaves the order alone');
  // v4.5.1 fix round (audit M3, f02): the ONE cached collator is numeric, so
  // "Page 2" sorts before "Page 10" in every kit table, as it did before the
  // collator was cached.
  {
    const NUM = [{ id: 'p10', cells: { name: 'Page 10' } }, { id: 'p2', cells: { name: 'page 2' } }, { id: 'p9', cells: { name: 'Page 9' } }];
    ok(sortRows(NUM, COLS, { id: 'name', dir: 'asc' }).map((r) => r.id).join() === 'p2,p9,p10',
      'text with numbers sorts numerically and without case ("page 2", "Page 9", "Page 10")');
  }
  ok(JSON.stringify(nextSort(null, 'size', COLS)) === '{"id":"size","dir":"desc"}' && JSON.stringify(nextSort(null, 'name', COLS)) === '{"id":"name","dir":"asc"}'
     && JSON.stringify(nextSort({ id: 'size', dir: 'desc' }, 'size', COLS)) === '{"id":"size","dir":"asc"}',
    'nextSort: numbers start largest-first, text A–Z, a second press flips');
  const html = table({ id: 't1', columns: COLS, rows: ROWS, sortBy: { id: 'size', dir: 'desc' }, opens: true });
  const d = parse(html);
  const ths = d.querySelectorAll('th');
  ok(ths.length === 4, 'every column is drawn');
  ok(ths[1].getAttribute('aria-sort') === 'descending' && !ths[0].hasAttribute('aria-sort') && !ths[2].hasAttribute('aria-sort'),
    'aria-sort on the SORTED head only');
  ok(ths[0].querySelector('button[data-kit-sort="name"]') && !ths[2].querySelector('button'), 'a sortable head is a button; the others are text');
  ok(ths[1].classList.contains('kit-num') && d.querySelectorAll('td.kit-num').length === 4, 'the numeric column is right-aligned (head and cells)');
  ok(d.querySelectorAll('td').every((td) => td.hasAttribute('data-label')), 'every cell carries data-label (the stacked layout)');
  ok(html.includes('&lt;b&gt;x&lt;/b&gt;'), 'a plain cell is escaped');
  ok(d.querySelectorAll('tbody tr').map((tr) => tr.getAttribute('data-kit-row')).join('') === 'badc', 'the rows render in sorted order');
  const firstCells = d.querySelectorAll('tbody tr').map((tr) => tr.querySelector('td'));
  ok(firstCells.every((td) => td.querySelector('button[data-kit-row-open]')), 'a row that opens has ONE keyboard target, in its first cell');
  const seen = { sort: [], open: [] };
  wireTable(d, { onSort: (c, t) => seen.sort.push(c + '@' + t), onOpen: (id) => seen.open.push(id) });
  ths[0].querySelector('button').click();
  d.querySelector('tr[data-kit-row="b"] td.kit-num').click();
  d.querySelector('tr[data-kit-row="a"] button[data-kit-row-open]').click();
  ok(seen.sort.join() === 'name@t1', 'a head press asks for that sort', seen.sort.join());
  ok(seen.open.join() === 'b,a', 'a press anywhere on the row, or on its first-cell button, opens it', seen.open.join());
  const withBtn = parse(table({ id: 't2', columns: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }], opens: true,
    rows: [{ id: 'r', cells: { x: 'a', y: { html: '<button type="button" data-other>Do</button>' } } }] }));
  const got = [];
  wireTable(withBtn, { onOpen: (id) => got.push(id) });
  withBtn.querySelector('[data-other]').click();
  ok(got.length === 0, 'a press on ANOTHER control in the row does not open it');
  throws(() => table({ id: '1bad', columns: COLS, rows: [] }), 'a bad table id THROWS');
  const css = stripCss(read('shared/table.css'));
  ok(/\.kit-num\s*\{[^}]*text-align:\s*right[^}]*font-variant-numeric:\s*var\(--numeric-tabular\)/.test(css), 'numbers: right-aligned, tabular figures');
  ok(/@media \(max-width: 900px\)[\s\S]*display:\s*block[\s\S]*content:\s*attr\(data-label\)/.test(css), 'below 900 px the rows stack with their labels');
  ok(/\.kit-tr-opens\s*\{[^}]*cursor:\s*pointer/.test(css) && /\.kit-th-btn\s*\{[^}]*cursor:\s*pointer/.test(css), 'an opening row and a sort head show the pointer');
  // `line` (opt-in, Ask's Sources — integration of Amendment 6): one-line rows at every width
  const plainT = table({ id: 't3', columns: COLS, rows: ROWS });
  ok(table({ id: 't3', columns: COLS, rows: ROWS, line: false }) === plainT && !/kit-table-line/.test(plainT), 'without `line` the table is byte-identical (no kit-table-line)');
  ok(/class="kit-table-wrap kit-table-line"/.test(table({ id: 't3', columns: COLS, rows: ROWS, line: true })), '`line: true` adds kit-table-line to the wrap');
  ok(/@media \(max-width: 900px\)\s*\{[^@]*\.kit-table-line \.kit-table \.kit-td\s*\{[^}]*display:\s*table-cell[^@]*\.kit-table-line \.kit-table \.kit-td::before\s*\{\s*content:\s*none/.test(css),
    'below 900 px a `line` table stays a table (cells, no stacked labels)');
  ok(/\.kit-table-line \.kit-td:first-child\s*\{[^}]*width:\s*100%[^}]*max-width:\s*0/.test(css), 'its first column takes the room left and may shrink (the ellipsis, never a spill)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7  THE FOLD RULE — `cur-fold` is the one fold');
const KIT_JS = ['format.js', 'status.js', 'notice.js', 'row.js', 'tabs.js', 'table.js', 'object-page.js', 'verbs.js', 'checklist.js',
  // kit v2 (phase 6, release 6.0)
  'icons.js', 'labels.js', 'button.js', 'brains.js', 'viz.js', 'bands.js',
  // kit v2 (release 6.1): the drawer
  'drawer.js'];
const KIT_CSS = ['status.css', 'notice.css', 'row.css', 'tabs.css', 'table.css', 'object-page.css', 'checklist.css',
  // kit v2 (phase 6, release 6.0)
  'marker.css', 'button.css', 'viz.css', 'bands.css',
  // kit v2 (release 6.1): the drawer
  'drawer.css',
  // kit v2 additions (Projects round 3, P7): the handoff, the diff, the skeletons
  'handoff.css',  'diff.css', 'skeleton.css',
  // v4.11 (harness setup, D1/D2): the two Connect drawers' pick step
  'harness-pick.css',
  // v4.17.0 (package K): the route mark and the "how it travels" view
  'route-mark.css', 'travel.css'];
{
  for (const f of KIT_JS) {
    const src = read('shared/' + f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    ok(!/<details|<summary/.test(src), 'shared/' + f + ' emits no <details>/<summary> (a fold is shared/section.js renderFoldRow, cur-fold)');
  }
  // A fold is a 'fold' class or a details/summary ELEMENT selector; the page-type word "summary" inside a name (--type-summary, kit-stack-summary — kit v2's type triad) is not one.
  for (const f of KIT_CSS) { const c = stripCss(read('shared/' + f)); ok(!/fold/i.test(c) && !/(^|[^-\w])(details|summary)\b/i.test(c), 'shared/' + f + ' styles no fold of its own'); }
  ok(/(^|[^-\w])(details|summary)\b/i.test('.x > summary { }') && !/(^|[^-\w])(details|summary)\b/i.test('.a { fill: var(--type-summary); }'), 'control: the fold detector sees a summary selector and not the page-type token');
  ok(/class="' \+ cls\('cur-fold'/.test(read('shared/section.js')), 'control: the one fold really is shared/section.js\'s cur-fold');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8  PAGE ANATOMY, VERBS, PREFIX OWNERSHIP, THE KIT PAGE GATE');
{
  const html = objectPage({ identityDot: 'cur-sb-dot-1', kicker: 'Work · project', title: 'my-<app>', statusSentence: 'Claude Code saved a note 27 minutes ago.',
    primaryAction: '<button type="button" class="btn btn-primary">Connect</button>', moreMenu: '<button type="button">···</button>',
    tabs: tabs({ id: 'op', items: [{ id: 'now', label: 'Now' }], active: 'now', pro: false }), body: '<div' + tabPanelAttrs('op', 'now') + '>b</div>' });
  const order = ['kit-op-head', 'kit-op-status', 'kit-op-tabs', 'kit-op-body'].map((c) => html.indexOf('class="' + c));
  ok(order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1])), 'header → one status sentence → tab strip → body, in that order');
  ok((html.match(/<h1/g) || []).length === 1 && html.includes('my-&lt;app&gt;'), 'one <h1>, the title escaped');
  ok(!/<section|cur-section-num|settings-block-num/.test(html), 'no numbered sections');
  throws(() => objectPage({}), 'a page with no title THROWS');
  ok(VERBS.CHECK_AGAIN === 'Check again' && VERBS.BACK_UP_NOW === 'Back up now' && VERBS.CONNECT === 'Connect' && VERBS.ADD === 'Add' && VERBS.OPEN === 'Open'
     && Object.isFrozen(VERBS.VERBS), 'the verb list');

  // Prefix ownership: the kit sheets define kit- classes only (the ⓘ word form
  // lives in shared/text.css, which owns tx-), and no other sheet defines kit-.
  for (const f of KIT_CSS) {
    const classes = [...stripCss(read('shared/' + f)).matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]);
    const foreign = classes.filter((c) => !c.startsWith('kit-') && !/^is-/.test(c) && !/^\d/.test(c));   // `is-` = a state (listbox's convention)
    ok(foreign.length === 0, 'shared/' + f + ' styles only `kit-` classes (and `is-` states)', foreign.join(','));
  }
  // SELECTOR OWNERSHIP (6.0 fix round, audit F5). Reading `.class` tokens
  // alone could not see `:root { --accent: … }`, `button { … }`, or
  // `.kit-row, .kit-brain-tile { … }` in a kit v2 sheet — each restyles the
  // shipped app. So every rule's WHOLE selector is read: each selector in the
  // list must hold, in at least one compound, a class of a prefix THIS sheet
  // owns. The only exceptions are named: bands.css's three `[data-brain]`
  // rules (the accent's one switch, which set custom properties only).
  const OWNS = {
    'status.css': ['kit-chip'], 'notice.css': ['kit-put', 'kit-said', 'kit-notice'], 'row.css': ['kit-row', 'kit-set'], 'tabs.css': ['kit-tab', 'kit-tabs', 'kit-seg'],
    'table.css': ['kit-table', 'kit-th', 'kit-tr', 'kit-td', 'kit-num', 'kit-wide'], 'object-page.css': ['kit-op'], 'checklist.css': ['kit-cl'],
    'marker.css': ['kit-mk', 'kit-tag', 'kit-count', 'kit-filter', 'kit-ic', 'kit-all', 'kit-find'], 'button.css': ['kit-btn', 'kit-link', 'kit-tip', 'kit-copy'],   // v4.17.1 (D10, approved A31 style 9): the copy face
    'viz.css': ['kit-viz', 'kit-ring', 'kit-bar', 'kit-stack', 'kit-steps', 'kit-grid', 'kit-pip', 'kit-flow'],
    'bands.css': ['kit-brain', 'kit-band', 'kit-rail', 'kit-home'],
    'drawer.css': ['kit-drawer'],
    'handoff.css': ['kit-ho'], 'diff.css': ['kit-diff'], 'skeleton.css': ['kit-sk'],
    'harness-pick.css': ['kit-pick'],
    'route-mark.css': ['kit-route'], 'travel.css': ['kit-travel', 'kit-lane'],
  };
  const BRAIN_SWITCH = new Set(['[data-brain="you"]', '[data-brain="team"]', '[data-brain="agents"]']);
  const cssRules = (css) => {
    const out = [];
    const re = /([^{}]+)\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(css)) !== null) {
      const sel = m[1].replace(/@media[^{]*$/, '').trim();
      if (sel && !sel.startsWith('@')) out.push({ sel, body: m[2] });
    }
    return out;
  };
  const owned = (cls, prefixes) => prefixes.some((p) => cls === p || cls.startsWith(p + '-'));
  const strayRules = (f, css) => {
    const bad = [];
    // A @keyframes block's stops (0%, 50%) are not selectors (v4.12.0's live pulse).
    for (const r of cssRules(stripCss(css).replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, ''))) {
      for (const one of r.sel.split(',').map((x) => x.trim())) {
        if (f === 'bands.css' && BRAIN_SWITCH.has(one) && /^\s*(--brain[a-z-]*\s*:[^;]+;\s*)+$/.test(r.body)) continue;
        // Strip :not(…) and other pseudo arguments, then read the compounds' classes.
        const classes = [...one.replace(/\([^()]*\)/g, '').matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]);
        if (!classes.some((c) => owned(c, OWNS[f]))) bad.push(one);
      }
    }
    return bad;
  };
  ok(KIT_CSS.every((f) => Array.isArray(OWNS[f])), 'every kit sheet names the prefixes it owns');
  for (const f of KIT_CSS) {
    const bad = strayRules(f, read('shared/' + f));
    ok(bad.length === 0, 'shared/' + f + ': every selector holds a class it owns (no :root, no element-only, no other sheet’s class alone)', bad.join(' | '));
  }
  ok(strayRules('bands.css', ':root { --accent: #f00; }').length === 1 && strayRules('viz.css', 'button { letter-spacing: 1px; }').length === 1
     && strayRules('bands.css', '.kit-row, .kit-brain-tile { color: red; }').length === 1 && strayRules('viz.css', '.btn { color: red; }').length === 1
     && strayRules('bands.css', '[data-brain="you"] { color: red; }').length === 1 && strayRules('viz.css', '.kit-grid th .kit-ic { color: red; }').length === 0,
    'control: the selector reader refuses :root, an element, another sheet’s class and a [data-brain] rule that styles; it passes an owned compound');
  // A v1 sheet that reads a kit v2 token ALWAYS falls back to the v1 one, so
  // a shipped page (no data-brain) keeps its look: tabs.css's active line.
  for (const f of ['status.css', 'notice.css', 'row.css', 'tabs.css', 'table.css', 'object-page.css', 'checklist.css']) {
    const uses = [...stripCss(read('shared/' + f)).matchAll(/var\(\s*(--(?:brain|st-)[a-z-]*)\s*(,[^)]*)?\)/g)];
    ok(uses.every((u) => u[2] && /var\(--[a-z]/.test(u[2])), 'shared/' + f + ': every kit v2 token it reads falls back to a v1 token', uses.map((u) => u[0]).join(' '));
  }
  ok(/border:\s*1px solid var\(--brain-line, var\(--accent-border\)\)/.test(stripCss(read('shared/tabs.css'))), 'tabs.css: the plate wears its brain’s colour, else the app’s violet');
  // V1 GOLDENS: objectPage / row / statusChip, rendered from the v4.9.0 modules
  // (d7374dc) and stored verbatim in scripts/fixtures/kit-v1/goldens.json —
  // the doc's "byte-identical to v1 without the v2 fields" is what this proves.
  const GOLD = JSON.parse(readFileSync(path.join(ROOT, 'scripts', 'fixtures', 'kit-v1', 'goldens.json'), 'utf8'));
  const now = {
    op: objectPage({ identityDot: 'cur-sb-dot-3', kicker: 'Work · project', title: 'my-<app>', statusSentence: 'Saved 2 min ago.', statusMark: '<span class="m">·</span>', primaryAction: '<button type="button" class="btn btn-primary">Connect</button>', moreMenu: '<button type="button">···</button>', strip: '<div class="s">strip</div>', tabs: '<div class="t">tabs</div>', body: '<div class="b">body</div>' }),
    op2: objectPage({ title: 'Plain' }),
    row: row({ id: 'r1', title: 'Claude <Code>', meta: 'saved 2 min ago', dot: 'cur-sb-dot-2', status: statusChip('ready'), action: { label: 'Open', attrs: { 'data-x': '1' } }, opens: true, href: '/next/#projects', wrap: true, targetId: 't1' }),
    row2: row({ title: 'x' }),
    chips: ['ready', 'needs-you', 'working', 'off', 'unknown', 'error'].map((k) => statusChip(k)).join(''),
  };
  for (const k of Object.keys(GOLD)) ok(now[k] === GOLD[k], 'v1 golden "' + k + '": byte-identical to v4.9.0', now[k]);
  ok(Object.keys(GOLD).length === 5, 'control: five v1 goldens are held');
  const walk = (dir, rel = '') => readdirSync(path.join(NEXT, dir), { withFileTypes: true })
    .flatMap((e) => e.isDirectory() ? walk(path.join(dir, e.name), path.join(rel, e.name)) : e.name.endsWith('.css') ? [path.join(rel, e.name)] : []);
  const others = walk('.').filter((r) => !KIT_CSS.includes(path.basename(r)) || !r.startsWith('shared'));
  // Pro's Home lines the kit's day tabs up with its boxes, column by column (v4.23.0): its sheet alone may place
  // kit parts, and only inside its own page (every such selector starts at a wk- class).
  // v4.24.0: so do the sheets of Pro's pictures, each inside its own parts.
  const PLACES = new Map([[path.join('views', 'home', 'work', 'work.css'), /^\.wk-/], [path.join('views', 'home', 'pictures', 'pictures.css'), /^\.hm-/], [path.join('views', 'projects', 'pictures', 'pictures.css'), /^\.pp-/],
    [path.join('views', 'projects', 'all', 'all.css'), /^\.ap-/], [path.join('views', 'projects', 'day', 'day.css'), /^\.(?:hd-|reader-panel-day )/]]);
  const kitSel = (r) => [...stripCss(read(r)).matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(',')).map((x) => x.trim()).filter((x) => /\.kit-[a-z]/.test(x));
  const leak = others.filter((r) => (PLACES.has(r) ? kitSel(r).some((x) => !PLACES.get(r).test(x)) : /\.kit-[a-z]/.test(stripCss(read(r)))));
  ok(leak.length === 0, 'no other stylesheet defines a `kit-` rule (Pro’s Home places them inside its own page only)', leak.join(','));
  const index = read('index.html');
  ok(KIT_CSS.every((f) => index.includes('<link rel="stylesheet" href="/next/shared/' + f + '">')), 'index.html links every kit sheet');

  // The dev-only kit page.
  ok(kitPageAllowed({ env: {} }) === false, 'kit page: NOT served without the flag (any install)');
  ok(kitPageAllowed({ env: { CURATOR_KIT_PAGE: '1' } }) === true, 'kit page: served with CURATOR_KIT_PAGE=1');
  ok(kitPageAllowed({ env: { CURATOR_KIT_PAGE: 'true' } }) === false && kitPageAllowed({ env: null }) === false, 'kit page: only the exact flag value "1"');
  ok(!/isRepoInstall|isBundleInstall|getInstallMode/.test(readFileSync(path.join(ROOT, 'src', 'routes', 'kit-page.js'), 'utf8').replace(/\/\/[^\n]*/g, '')),
    'kit page: the gate does not branch on the install form (test-install-mode.js\'s rule)');
  ok(existsSync(path.join(ROOT, 'src', 'dev', 'kit', 'kit.html')) && !existsSync(path.join(NEXT, 'kit.html')) && !existsSync(path.join(NEXT, 'kit.js')),
    'the kit page lives OUTSIDE src/public (the static mount can never serve it)');
  const app = read('app.js');
  ok(!/kit\.html/.test(app) && !/kit\.html/.test(index), 'nothing in the app links to the kit page');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9  CHECKLIST — one action per item; the instructions pair is the one exception');
{
  const PAIR = [{ label: 'Copy the instructions', attrs: { 'data-setup-act': 'copy-block' } }, { label: 'Show the file', attrs: { 'data-setup-act': 'file-open', 'data-name': 'AGENTS.md' } }];
  const items = [
    { key: 'connect', title: 'Connected to The Curator', where: 'its settings', route: { key: 'this-computer', word: 'this Mac only' }, state: 'done', reason: 'It can reach your notes.', action: { label: 'Show the entry', attrs: { 'data-setup-act': 'reveal' } } },
    { key: 'skills', title: 'Knows how to use The Curator', state: 'cant', reason: 'In your account.' },
    { key: 'instructions', title: 'Knows this project', route: { key: 'project-git', word: 'project’s git' }, state: 'done', reason: '<b>x</b>', pair: 'instructions', actions: PAIR },
    { key: 'save', title: 'Has saved from this Mac', proof: true, next: true, route: { key: 'personal-sync', word: 'Back up now' }, state: 'todo', reason: 'Open the folder.', action: { label: 'Copy the first message', primary: true, attrs: { 'data-setup-act': 'copy-first-task' } } },
  ];
  const html = checklist({ id: 'cl1', title: 'Antigravity', status: statusChip('needs-you'), reason: 'Has not saved from this Mac yet.', items });
  const d = parse(html);
  const lis = [...d.querySelectorAll('.kit-cl-item')];
  ok(lis.length === 4 && lis.every((li) => li.getAttribute('id') && li.getAttribute('tabindex') === '-1'), 'one line per condition, each focusable by id (a press inside returns to it)');
  ok(lis.map((li) => li.querySelectorAll('button').length).join() === '1,0,2,1', 'ONE action per item; the instructions item carries exactly its pair', lis.map((li) => li.querySelectorAll('button').length).join());
  ok(text(html).includes('Done. It can reach your notes.') && text(html).includes('To do. Open the folder.') && text(html).includes('Can’t check here. In your account.'),
    'the state is said in WORDS first ("Done." / "To do." / "Can’t check here."), never colour alone');
  ok(JSON.stringify(Object.keys(CHECKLIST_LEADS)) === JSON.stringify([...CHECKLIST_STATES]) && Object.isFrozen(CHECKLIST_STATES), 'every state has its lead word; the list is closed and frozen');
  ok(d.querySelector('[data-cl-item="save"]').getAttribute('data-cl-proof') !== null && !/the proof/.test(d.querySelector('[data-cl-item="save"]').textContent)
    && d.querySelector('[data-cl-item="save"] .kit-cl-mark').textContent === '○', 'the result line is never labelled "the proof" (a read is enough) and never numbered with the setup steps (decision 3)');
  ok(lis.filter((li) => li.classList.contains('is-next')).length === 1 && d.querySelector('[data-cl-item="save"]').classList.contains('is-next'), 'the ONE to-do line is tinted');
  ok(d.querySelectorAll('.kit-cl-route').length === 3 && d.querySelector('[data-route="project-git"]') && /project’s git/.test(text(html)), 'a route pill says what carries the condition, in words');
  ok(!/<b>x<\/b>/.test(html) && /&lt;b&gt;x&lt;\/b&gt;/.test(html), 'a reason is text, escaped');
  throws(() => checklist({ id: 'c', title: 'A', items: [{ ...items[0], actions: PAIR, action: undefined }] }), 'two actions on any item but the instructions pair THROWS');
  throws(() => checklist({ id: 'c', title: 'A', items: [{ ...items[2], actions: [PAIR[0]] }] }), 'the pair with one action THROWS (it is always both)');
  throws(() => checklist({ id: 'c', title: 'A', items: [{ ...items[2], actions: [PAIR[1], PAIR[0]] }] }), 'the pair in another order THROWS');
  throws(() => checklist({ id: 'c', title: 'A', items: [{ ...items[2], actions: [PAIR[0], { label: 'Change folder', attrs: { 'data-setup-act': 'change-repo' } }] }] }), 'the pair with another action THROWS');
  throws(() => checklist({ id: 'c', title: 'A', items: [{ ...items[0], state: 'green' }] }), 'an unknown state THROWS');
  throws(() => checklist({ id: 'c', title: 'A', items: [{ ...items[0], next: true }, { ...items[3], next: true }] }), 'two to-do lines THROW');
  throws(() => checklist({ title: 'A', items }), 'a checklist with no id THROWS');
  ok(CHECKLIST_PAIR === 'instructions' && JSON.stringify(ROUTE_KEYS) === '["this-computer","project-git","personal-sync"]', 'the one named exception and the three routes');
  // The folded form (decision 10): ticks and ONE action, no items.
  const f = checklist({ id: 'cl2', title: 'Claude Code', status: statusChip('ready'), reason: 'Saved 8 min ago.', ticks: [{ state: 'done', label: 'Connected' }, { state: 'cant', label: 'Skills · can’t check here' }],
    action: { label: 'Copy the instructions', attrs: { 'data-setup-act': 'copy-block' } } });
  const fd = parse(f);
  ok(!fd.querySelector('.kit-cl-item') && fd.querySelectorAll('.kit-cl-tick').length === 2 && fd.querySelectorAll('button').length === 1, 'folded: one line of ticks and ONE action, no items');
  ok(/Done\. Connected/.test(text(f)) && /Can’t check here\. Skills/.test(text(f)), '…each tick says its state in words (for a screen reader)');
  throws(() => checklist({ id: 'c', title: 'A', items, ticks: [{ state: 'done', label: 'x' }] }), 'ticks AND items THROWS');
  throws(() => checklist({ id: 'c', title: 'A', items, action: { label: 'x' } }), 'a card action without the folded form THROWS');
  const css = stripCss(read('shared/checklist.css'));
  ok(/\.kit-cl-item\.is-next\s*\{[^}]*background:\s*var\(--status-attn-tint\)/.test(css), 'the to-do line takes the attention tint');
  ok(/@media \(max-width: 700px\)/.test(css), 'below 700 px the reason and the actions wrap under the title');
}

// v4.11.2 (O11 D1): ONE price format on every AI-paid button — ≤ 2 significant
// figures (1 under a cent), ranges by the same rule — and the price inside the
// button, in its cost segment, the same words as data-kit-cost.
{
  const BTN = await import('../src/public/next/shared/button.js');
  const cases = [[{ usd: 0.0034 }, '≈ $0.003'], [{ low: 0.021, high: 0.12 }, '≈ $0.021–$0.12'], [{ usd: 12.4 }, '≈ $12.40'],
    // L6 (v4.11.2 fix round): costReadout's rule — free is "free", a bound never gains ≈.
    [{ usd: 0 }, 'free'], [{ low: 0, high: 0 }, 'free'], [{ usd: 0.00004 }, '< $0.0001'], [{ usd: 0.0000001 }, '< $0.0001'], [{ usd: 0, per: 'difference' }, 'free'],
    // v4.12.0 (re-audit low C-1): L6 at EACH end of a range — the two examples the re-audit named.
    [{ low: 0, high: 0.5 }, 'up to ≈ $0.50'], [{ low: 0.00004, high: 0.004 }, 'up to ≈ $0.004'], [{ low: 0.00001, high: 0.00009 }, '< $0.0001']];
  for (const [paid, want] of cases) {
    const html = BTN.button({ kind: 'primary', label: 'Find targets', paid });
    const seg = /<span class="kit-btn-cost">([^<]*)<\/span>/.exec(html);
    const wantHtml = want.replace(/</g, '&lt;');
    ok(BTN.costText(paid) === want && seg && seg[1] === wantHtml && html.includes('data-kit-cost="' + wantHtml + '"'),
      'D1: ' + JSON.stringify(paid) + ' reads "' + want + '" on the button and in data-kit-cost', html);
  }
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
