#!/usr/bin/env node
/**
 * scripts/test-explainer-adoption.js — OFFLINE
 *
 * THE APP-WIDE ADOPTION GUARD for the explainer model (v3.71.1).
 *
 * v3.71.0 moved Context onto one explainer shape and guarded that ONE view
 * (test-next-memory-view.js §26). v3.71.1 moves every other ⓘ, and removes
 * the two duplicate ⓘ implementations (views/settings.js's and
 * views/domains.js's local `infoMark`) plus chat.js's hand-rolled project
 * button. A guard that proves a mechanism exists proves nothing about
 * adoption (the v3.20.0 lesson), so this suite walks the WHOLE /next tree:
 *
 *   §1  ONE IMPLEMENTATION — the ⓘ button and panel markup are emitted by
 *       shared/text.js alone; no local `infoMark`, no glyph copy on a mark;
 *       `renderInfoMark` is called only by the kits (and one named exception)
 *   §2  EVERY ⓘ PANEL IS AN EXPLAINER — every header `info`, overview
 *       `infoText`, block ⓘ and standalone mark resolves to a key in
 *       shared/explainers.js; no ⓘ on a sidebar title
 *   §3  THE KITS, EXECUTED — explainerMark and shared/block.js render, for
 *       every key the app uses, a panel byte-equal to explainerHtml(key)
 *   §4  THE DUMB CROSS-CHECK — every entry in explainers.js is used somewhere
 *       in the app, and every key the app names is an entry
 *   §5  WHAT LEFT THE ⓘ IS ON THE PAGE — the warnings, refusals and state
 *       lines the old panels carried are rendered unfolded, and the false
 *       "never both" note is gone
 *   §6  SELF-TEST — the scanners are fed broken sources and must flag each
 *
 * KIT v2 (6.0 fix round, audit m8). shared/button.js infoTip() is the ⓘ
 * toggletip; its words come ONLY from an explainer entry (`key`), never free
 * text — infoTip THROWS on `text`, and §2 here holds every infoTip call in
 * the tree to a literal key (collected with the others, so §4's cross-check
 * covers it). §1 also refuses an information affordance spelled as a WORD in
 * hand-written markup — `>How this works<`, `>Learn more<`… as element text
 * in a string literal — and shared/button.js refuses such a label on a v2
 * button or link at run time. KNOWN GAP, recorded: the static scan reads
 * string literals, so a word composed at run time from variables (`'>' + w`)
 * is not seen; kit v1's explainerWordMark (Settings', Projects' and the
 * Domain page's "How this works", required by §2 for Settings) is the one
 * sanctioned word form until those pages move to kit v2 (6.1–6.4).
 *
 * THE ONE NAMED EXCEPTION. views/ingest.js's `ing-estimate-basis` mark folds
 * the SERVER's own 140–226-word account of how a spend estimate was derived.
 * It is dynamic and it is about money, so it can never be an explainer (an
 * explainer is static and may not carry a cost). The visible lede beside it
 * carries the spend caveat (v3.54.0). It is listed here by id, so a second
 * prose panel anywhere is still red. chat.js's per-message cost figure is a
 * `data-tx-info` DISCLOSURE on the figure itself, not an ⓘ, and is likewise
 * named rather than waved through.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { EXPLAINERS } from '../src/public/next/shared/explainers.js';
import { explainerHtml, explainerMark } from '../src/public/next/shared/explainer.js';
import { renderBlock } from '../src/public/next/shared/block.js';
import { renderInfoMark } from '../src/public/next/shared/text.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = join(ROOT, 'src', 'public', 'next');

let passed = 0;
let failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.log('  ✗ ' + msg); }
}
function section(t) { console.log('\n' + t); }

// ── helpers ──────────────────────────────────────────────────────────────
function walk(dir, out) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (n.endsWith('.js')) out.push(p);
  }
  return out;
}
const FILES = walk(NEXT, []).map((p) => ({ rel: relative(NEXT, p), src: readFileSync(p, 'utf8') }));
const byRel = Object.fromEntries(FILES.map((f) => [f.rel, f]));

/** Drop full-line comments. Code in this tree comments on its own lines. */
function code(src) {
  let inBlock = false;
  return src.split('\n').map((line) => {
    const t = line.trim();
    if (inBlock) { if (t.includes('*/')) inBlock = false; return ''; }
    if (t.startsWith('/*')) { if (!t.includes('*/')) inBlock = true; return ''; }
    if (t.startsWith('//') || t.startsWith('*')) return '';
    return line;
  }).join('\n');
}

/** Every `name(` call → its raw argument text, balanced, strings respected. */
function calls(src, name) {
  const out = [];
  const re = new RegExp('(^|[^A-Za-z0-9_$.])' + name.replace(/[$]/g, '\\$') + '\\s*\\(', 'g');
  let m;
  while ((m = re.exec(src))) {
    const start = m.index + m[0].length;
    let depth = 1; let i = start; let q = null;
    for (; i < src.length && depth > 0; i++) {
      const c = src[i];
      if (q) { if (c === '\\') { i++; continue; } if (c === q) q = null; continue; }
      if (c === '\'' || c === '"' || c === '`') { q = c; continue; }
      if (c === '(' || c === '{' || c === '[') depth++;
      else if (c === ')' || c === '}' || c === ']') depth--;
    }
    out.push({ args: src.slice(start, i - 1), at: m.index });
  }
  return out;
}
/** Split argument text on top-level commas. */
function splitTop(s) {
  const out = []; let depth = 0; let q = null; let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === '\\') { cur += s[++i]; continue; } if (c === q) q = null; continue; }
    if (c === '\'' || c === '"' || c === '`') { q = c; cur += c; continue; }
    if (c === '(' || c === '{' || c === '[') depth++;
    if (c === ')' || c === '}' || c === ']') depth--;
    if (c === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
/** The value text of `prop:` at the top level of an object literal's text. */
function propValue(objText, prop) {
  const inner = objText.trim().replace(/^\{/, '').replace(/\}$/, '');
  for (const part of splitTop(inner)) {
    const m = /^([A-Za-z_$][\w$]*)\s*:\s*([\s\S]*)$/.exec(part);
    if (m && m[1] === prop) return m[2].trim();
  }
  return null;
}
const LIT = /^'([a-z]+(?:\.[a-z-]+)+)'$/;
const keyOf = (s) => { const m = LIT.exec(String(s || '').trim()); return m ? m[1] : null; };

/** Module-level names bound to an explainer: `const X = explainerHtml('k')` / explainerMark(…, 'k'). */
function explainerBindings(src) {
  const names = new Set();
  const re = /^(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*explainer(?:Html|Mark)\(/gm;
  let m; while ((m = re.exec(src))) names.add(m[1]);
  return names;
}

/** Is a header `info:` expression an explainer? Returns '' or the reason it is not. */
function infoExprProblem(expr, bindings) {
  const e = expr.trim();
  if (/^explainerHtml\(\s*'[a-z.-]+'\s*(,\s*\{[^}]*\})?\s*\)$/.test(e)) return '';
  if (/^[A-Za-z_$][\w$]*$/.test(e)) return bindings.has(e) ? '' : 'identifier ' + e + ' is not bound to an explainer';
  if (e === 'null' || e === 'undefined' || e === "''") return '';
  // `infoKey ? explainerHtml(infoKey) : null` — a key map, checked separately.
  if (/^infoKey\s*\?\s*explainerHtml\(infoKey\)\s*:\s*null$/.test(e)) return '';
  const t = /^([^?]+)\?([^:]+):(.+)$/.exec(e);
  if (t) return infoExprProblem(t[2], bindings) || infoExprProblem(t[3], bindings);
  return 'not an explainer: ' + e.slice(0, 60);
}

// ── the scanners, as functions, so §6 can feed them broken sources ─────────
const MARK_ALLOWED = new Set(['shared/text.js']);
// shared/button.js (kit v2, 6.0): infoTip() IS the ⓘ toggletip's one public address — renderInfoMark inside a floating kit-tip anchor, the same mechanism, no second glyph or panel.
const RENDER_INFO_MARK_ALLOWED = new Set(['shared/text.js', 'shared/explainer.js', 'shared/overview.js', 'shared/button.js']);
const GLYPH_PATH = 'M12 11v5M12 8h.01';

function scanMarkup(rel, src) {
  const c = code(src);
  const problems = [];
  if (!MARK_ALLOWED.has(rel)) {
    if (/class="tx-vh-info|class="tx-vh-panel/.test(c)) problems.push('emits tx-vh-info/tx-vh-panel markup itself');
    const n = (c.match(/data-tx-info="/g) || []).length;
    // The one named disclosure that is NOT an ⓘ: chat's cost figure.
    const allowed = rel === 'views/chat.js' ? 1 : 0;
    if (n > allowed) problems.push(n + ' hand-written data-tx-info emitter(s)');
    if (rel === 'views/chat.js' && n === 1 && !/function costMarkHtml[\s\S]*?class="chat-msg-cost"[\s\S]*?data-tx-info="/.test(c)) {
      problems.push("chat.js's one data-tx-info is not the cost figure's");
    }
  }
  if (/function\s+infoMark\s*\(/.test(c)) problems.push('declares a local infoMark');
  // An information affordance spelled as a word in hand-written markup
  // (kit v2's rule: information is the ⓘ). explainer.js/explainers.js hold
  // the deck itself; shared/text.js owns the mechanism.
  if (!['shared/explainers.js', 'shared/explainer.js', 'shared/text.js'].includes(rel)) {
    const w = /['"`][^'"`\n]*>\s*(How (?:this|it) works|Learn more|What is this\??|What’s this\??|About this)\s*(?:<|['"`])/i.exec(c);
    if (w) problems.push('writes an information word as element text ("' + w[1] + '") — information is the ⓘ (infoTip / explainerMark)');
  }
  if (/\b(TX_INFO_GLYPH|CHAT_PROJECT_INFO_GLYPH)\b/.test(c)) problems.push('carries a local ⓘ glyph copy');
  if (c.includes(GLYPH_PATH) && !['shared/text.js', 'shared/explainer.js', 'views/ingest.js'].includes(rel)) {
    problems.push('carries the circled-i glyph path');
  }
  for (const k of calls(c, 'renderInfoMark')) {
    if (RENDER_INFO_MARK_ALLOWED.has(rel)) continue;
    const id = splitTop(k.args)[0];
    if (rel === 'views/ingest.js' && id === "'ing-estimate-basis'") continue;
    problems.push('calls renderInfoMark directly (' + String(id).slice(0, 40) + ')');
  }
  return problems;
}

function scanPanels(rel, src) {
  const c = code(src);
  const binds = explainerBindings(c);
  const problems = [];
  const keys = [];
  for (const k of calls(c, 'renderViewHeader')) {
    if (rel === 'shared/text.js' || rel === 'shared/explainer.js') continue;
    const obj = k.args.trim();
    if (!obj.startsWith('{')) continue;
    const info = propValue(obj, 'info');
    const variant = propValue(obj, 'variant');
    if (variant === "'sidebar'" && info) problems.push('an ⓘ on a sidebar title');
    if (info && !['null', 'undefined'].includes(info)) {
      const p = infoExprProblem(info, binds);
      if (p) problems.push('header info ' + p);
      if (propValue(obj, 'infoHtml') !== 'true') problems.push('header info without infoHtml: true');
    }
  }
  for (const k of calls(c, 'renderOverview')) {
    if (rel === 'shared/overview.js') continue;
    const t = propValue(k.args, 'infoText');
    if (t && !/^explainerHtml\(\s*'[a-z.-]+'\s*\)$/.test(t)) problems.push('overview infoText is not an explainer');
  }
  for (const k of calls(c, 'settingsBlock')) {
    const a = splitTop(k.args);
    if (/^num\b/.test(a[0] || '')) continue; // the declaration itself
    const info = a[5];
    if (info === undefined || info === 'null') continue;
    const key = keyOf(info);
    if (!key) problems.push('settingsBlock ⓘ is not a key literal: ' + String(info).slice(0, 40));
    else keys.push(key);
  }
  // explainerWordMark (kit v1) is explainerMark with a visible word ("Why?"),
  // so it is held to the same rule: its key is a literal or a named kit
  // parameter. shared/notice.js passes its caller's `why` (`opts.why`), and
  // every view's `why: '<key>'` literal is collected below like `infoKey:`.
  for (const name of ['explainerMark', 'explainerWordMark', 'explainerHtml', 'explainerLabel']) {
    for (const k of calls(c, name)) {
      if (rel === 'shared/explainer.js') continue;
      const a = splitTop(k.args);
      const arg = name === 'explainerMark' || name === 'explainerWordMark' ? a[1] : a[0];
      const key = keyOf(arg);
      if (key) { keys.push(key); continue; }
      const cond = /^[\w.$]+\s*\?\s*('[^']+')\s*:\s*('[^']+')$/.exec(String(arg || '').trim());
      if (cond) { keys.push(keyOf(cond[1]), keyOf(cond[2])); continue; }
      // A parameter carrying a key: settingsBlock / renderBlock / memStep / the section map.
      if (['infoKey', 'o.infoKey', 'key'].includes(String(arg).trim())) continue;
      if (rel === 'shared/notice.js' && String(arg).trim() === 'opts.why') continue;
      problems.push(name + ' with a non-literal key: ' + String(arg).slice(0, 40));
    }
  }
  for (const m of c.matchAll(/infoKey:\s*('[a-z.-]+')/g)) keys.push(keyOf(m[1]));
  // Kit v2's toggletip (shared/button.js infoTip): its words are an explainer
  // entry named by a LITERAL key — never `text`, never a computed key.
  if (rel !== 'shared/button.js') {
    for (const k of calls(c, 'infoTip')) {
      const obj = k.args.trim();
      if (!obj.startsWith('{')) { problems.push('infoTip with a non-literal argument: ' + obj.slice(0, 40)); continue; }
      if (propValue(obj, 'text') !== null || propValue(obj, 'label') !== null) problems.push('infoTip with its own words (text/label) — an ⓘ says an explainer entry');
      const key = keyOf(propValue(obj, 'key'));
      if (key) keys.push(key);
      else problems.push('infoTip with a non-literal key: ' + String(propValue(obj, 'key')).slice(0, 40));
    }
  }
  // A kit notice's "Why?" (shared/notice.js `why:`), kit v1.
  for (const m of c.matchAll(/\bwhy:\s*('[a-z.-]+')/g)) keys.push(keyOf(m[1]));
  return { problems, keys: keys.filter(Boolean) };
}

// ═════════════════════════════════════════════════════════════════════════
section('§1  ONE ⓘ IMPLEMENTATION IN THE WHOLE /next TREE');
ok(FILES.length > 40, 'walked ' + FILES.length + ' modules under src/public/next');
for (const f of FILES) {
  const p = scanMarkup(f.rel, f.src);
  if (p.length) ok(false, f.rel + ': ' + p.join('; '));
}
ok(FILES.every((f) => scanMarkup(f.rel, f.src).length === 0),
  'no module but shared/text.js emits the mark or its panel, declares an infoMark or copies the glyph onto a mark');
const textSrc = code(byRel['shared/text.js'].src);
ok((textSrc.match(/data-tx-info="/g) || []).length === 2,
  'shared/text.js emits the mark in exactly two places (renderViewHeader, renderInfoMark)');
ok(/export function renderInfoMark\(/.test(textSrc) && (textSrc.match(/function renderInfoMark\(/g) || []).length === 1,
  'renderInfoMark is declared once');
ok(/renderInfoMark\(id, e\.label, explainerHtml\(key, opts\), \{ html: true \}\)/.test(code(byRel['shared/explainer.js'].src)),
  'explainerMark IS renderInfoMark over the explainer body');
ok(/explainerMark\(/.test(code(byRel['shared/block.js'].src)) && !/renderInfoMark\(/.test(code(byRel['shared/block.js'].src)),
  'shared/block.js marks its block through explainerMark, never with prose');
const ingestCalls = calls(code(byRel['views/ingest.js'].src), 'renderInfoMark');
// 2026-12-02 ("Your brain" B-9): the Add tab draws the SAME panel (same id, same
// title) under its staged files, so ingest.js has two call sites of the one
// panel. The rule is unchanged — the only prose panel is the estimate basis —
// and is now asserted over EVERY call (retired: "exactly one call site").
// v4.11.1 (gate #13): its title is "How this estimate was worked out" (one
// figure is not a range; the Add tab's visible note is the short one).
ok(ingestCalls.length >= 1 && ingestCalls.every((c) => splitTop(c.args)[0] === "'ing-estimate-basis'"
    && splitTop(c.args)[1] === "'How this estimate was worked out'"),
  'the ONE named prose panel left is ingest’s estimate basis (server-authored money account; lede visible) — every call site draws that one panel');
ok(/VERBATIM_INFO_GLYPH\s*\+\s*\n?\s*'<span>/.test(byRel['views/ingest.js'].src) &&
   !/<button[^>]*>'\s*\+\s*VERBATIM_INFO_GLYPH/.test(byRel['views/ingest.js'].src),
  'ingest’s VERBATIM_INFO_GLYPH is a decorative note icon, never on a button');

// ═════════════════════════════════════════════════════════════════════════
section('§2  EVERY ⓘ PANEL IN THE APP IS AN EXPLAINER');
const APP_KEYS = new Set();
for (const f of FILES) {
  const { problems, keys } = scanPanels(f.rel, f.src);
  for (const k of keys) APP_KEYS.add(k);
  if (problems.length) ok(false, f.rel + ': ' + problems.join('; '));
}
ok(FILES.every((f) => scanPanels(f.rel, f.src).problems.length === 0),
  'every header info, overview infoText, block ⓘ and standalone mark names an explainer; no sidebar-title ⓘ');
// The Settings section map: every value an entry.
const settingsCode = code(byRel['views/settings.js'].src);
const secMap = /const SECTION_INFO = Object\.freeze\(\{([\s\S]*?)\}\);/.exec(settingsCode);
ok(!!secMap, 'Settings SECTION_INFO is a frozen map of keys');
const secKeys = secMap ? [...secMap[1].matchAll(/^\s*([a-z]+):\s*'([a-z.-]+)'/gm)] : [];
ok(secKeys.length === 6 && secKeys.every((m) => !!EXPLAINERS[m[2]]),
  'its six sections each name an entry (Trash since v3.76.0): ' + secKeys.map((m) => m[1] + '→' + m[2]).join(', '));
for (const m of secKeys) APP_KEYS.add(m[2]);
// v4.6.0: Settings is the kit's object page; each TAB's "How this works" is
// its settings.* key, through the ONE word-mark (views/settings/page.js).
{
  const pageCode = code(readFileSync(join(ROOT, 'src/public/next/views/settings/page.js'), 'utf8'));
  const tabKeys = [...pageCode.matchAll(/^\s*[a-z]+:\s*'(settings\.[a-z.-]+)',/gm)].map((m) => m[1]);
  // v4.21.0: the tab's ⓘ beside the title (retired by name: "…through the one How-this-works mark").
  ok(tabKeys.length === 4 && tabKeys.every((k) => !!EXPLAINERS[k]) && /explainerMark\('stg-why-' \+ x\.tab, key\)/.test(pageCode),
    'each Settings tab opens its section’s key through the one ⓘ beside the title (' + tabKeys.join(', ') + ')');
  for (const k of tabKeys) APP_KEYS.add(k);
}
// The Shared Brain section on the domain page has NO header of its own, so
// the domain page's ④ ⓘ is the only one there (the possible double ⓘ).
const sharedCode = code(byRel['views/shared.js'].src);
const sm = /function renderMain\(token\) \{([\s\S]*?)\n\}/.exec(sharedCode);
ok(!!sm && /if \(inSection\(\)\) \{\s*hostSetMain\(renderSharedTab\(\), token\);\s*return;\s*\}/.test(sm[1]) &&
   sm[1].indexOf('return;') < sm[1].indexOf('renderViewHeader'),
  'hosted on the domain page, Shared Brain renders no header ⓘ of its own (no double ⓘ under ④)');
// v4.7.0: the tab body is renderSharedTab (renderSection retired with the old
// section body); it and the page module it calls draw no view header.
ok(!/renderViewHeader/.test(/function renderSharedTab\(\)[\s\S]*?\n\}/.exec(sharedCode)[0]) &&
   !/renderViewHeader/.test(code(byRel['views/shared-brain/page.js'] ? byRel['views/shared-brain/page.js'].src : 'renderViewHeader')),
  '…and renderSharedTab (and views/shared-brain/page.js) carry no view header');

// ═════════════════════════════════════════════════════════════════════════
section('§3  THE KITS, EXECUTED, FOR EVERY KEY THE APP USES');
const panelBody = (panel) => {
  const m = /^<div class="tx-vh-panel" id="[^"]+" role="group" aria-label="[^"]*" hidden>([\s\S]*)<\/div>$/.exec(panel);
  return m ? m[1] : null;
};
let markOk = 0; let blockOk = 0;
for (const k of APP_KEYS) {
  if (!EXPLAINERS[k]) continue;
  const mk = explainerMark('adopt-' + k.replace(/\./g, '-'), k);
  if (panelBody(mk.panel) === explainerHtml(k) && mk.btn.includes('aria-label="' + EXPLAINERS[k].label.replace(/&/g, '&amp;') + '"')) markOk++;
  else ok(false, 'explainerMark(' + k + ') panel is not explainerHtml(' + k + ')');
  const b = renderBlock({ id: 'adopt', title: 'T', ledeHtml: 'L', infoKey: k });
  const pm = /<div class="settings-block-info">(<div class="tx-vh-panel"[\s\S]*?)<\/div><div class="settings-block-body">/.exec(b);
  if (pm && panelBody(pm[1]) === explainerHtml(k)) blockOk++;
  else ok(false, 'renderBlock infoKey ' + k + ' panel is not explainerHtml');
}
ok(markOk === APP_KEYS.size, 'explainerMark renders explainerHtml(key) for all ' + APP_KEYS.size + ' keys the app names');
ok(blockOk === APP_KEYS.size, 'shared/block.js renders the same panel for every key');
ok(renderBlock({ id: 'none', title: 'T', ledeHtml: 'L' }).indexOf('data-tx-info') === -1,
  'a block with no key has no ⓘ at all');
ok(renderBlock({ id: 'p', title: 'T', ledeHtml: 'L', infoText: 'prose', infoHtml: true }).indexOf('prose') === -1,
  'shared/block.js no longer accepts prose for its ⓘ (infoText is ignored)');
// Cross-check the kit against the mechanism, independently of explainer.js.
const direct = renderInfoMark('x', EXPLAINERS['backup.page'].label, explainerHtml('backup.page'), { html: true });
const viaKit = explainerMark('x', 'backup.page');
ok(direct.btn === viaKit.btn && direct.panel === viaKit.panel, 'explainerMark is byte-identical to renderInfoMark(label, explainerHtml, html)');

// ═════════════════════════════════════════════════════════════════════════
section('§4  THE DUMB CROSS-CHECK — NO ORPHAN COPY, NO UNKNOWN KEY');
const unknown = [...APP_KEYS].filter((k) => !EXPLAINERS[k]);
ok(unknown.length === 0, 'every key the app names is an entry' + (unknown.length ? ' — unknown: ' + unknown.join(', ') : ''));
// v4.12.0 integration: the seven new entries are all rendered (the
// PENDING_V412 set of the package builds is retired, CONTRACT A16).
// v4.17.0 (owner A8): Settings › Agents left with its five explainers, and
// D1 deleted them from shared/explainers.js. They must not come back.
const RETIRED_AGENTS_KEYS = ['settings.mcp-connect', 'settings.mcp-skills', 'settings.mcp-bridge', 'settings.mcp-overview', 'settings.mcp-tool-map'];
ok(RETIRED_AGENTS_KEYS.every((k) => !EXPLAINERS[k]),
  'the retired Settings › Agents explainers are gone from explainers.js',
  RETIRED_AGENTS_KEYS.filter((k) => EXPLAINERS[k]).join(', '));
const RETIRED_PENDING_D1 = [];
// Kept but rendered nowhere, each with its reason. v4.22.0 (cbcb1e6a, "Setup in
// layers"): Setup's old head carried the ⓘ 'onboarding.frame'; that head went and
// the approved new one has none. The entry stays as the frame drawing's reference
// (test-explainers, test-explainer-kit, test-next-view-header read it).
const KEPT_UNRENDERED = ['onboarding.frame'];
const unrenderedOk = [...RETIRED_PENDING_D1, ...KEPT_UNRENDERED];
ok(KEPT_UNRENDERED.every((k) => EXPLAINERS[k] && !APP_KEYS.has(k)), 'each kept-unrendered entry exists and really is rendered nowhere (else drop it from the list)');
const orphans = Object.keys(EXPLAINERS).filter((k) => !APP_KEYS.has(k) && !unrenderedOk.includes(k));
ok(orphans.length === 0, 'every entry is rendered somewhere in the app' + (orphans.length ? ' — orphans: ' + orphans.join(', ') : ''));
ok(APP_KEYS.size === Object.keys(EXPLAINERS).length - unrenderedOk.length,
  'the app names exactly as many keys (' + APP_KEYS.size + ') as explainers.js holds (' + Object.keys(EXPLAINERS).length + ')');
// A raw count, independent of the parser: each literal key string appears in app code.
const allCode = FILES.filter((f) => f.rel !== 'shared/explainers.js').map((f) => code(f.src)).join('\n');
ok(Object.keys(EXPLAINERS).filter((k) => !unrenderedOk.includes(k)).every((k) => allCode.includes("'" + k + "'")),
  'grep agrees: each entry’s key appears as a literal in app code');

// ═════════════════════════════════════════════════════════════════════════
section('§5  WHAT LEFT THE ⓘ IS ON THE PAGE, UNFOLDED');
const fnBody = (src, name) => {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return '';
  const j = src.indexOf('\n}\n', i);
  return src.slice(i, j + 2);
};
const allExplainerText = Object.keys(EXPLAINERS).map((k) => explainerHtml(k)).join('\n');
// Health: the refusal.
ok(/const SCAN_LIMIT_REFUSAL = '[^']*does not start when the estimate is over the ceiling/.test(settingsCode),
  'Health: the refusal sentence exists…');
ok(/'<p class="settings-block-footnote">' \+ escapeHtml\(SCAN_LIMIT_REFUSAL\) \+ '<\/p>'/.test(fnBody(settingsCode, 'renderHealthLimits')),
  '…and renderHealthLimits prints it in the block body');
ok(!/over the ceiling/.test(allExplainerText), '…and no explainer carries it');
// Default domain: the consequence.
ok(/const MCP_DOMAIN_CONSEQUENCE = [\s\S]{0,200}Ask every time[\s\S]{0,60}name the domain/.test(settingsCode) &&
   /renderDescription\(MCP_DOMAIN_CONSEQUENCE\)/.test(settingsCode),
  'MCP default domain: the mis-aimed-write consequence is printed under the listbox');
// Shared Brain token: expiry.
ok(/const TOKEN_EXPIRY_NOTE = 'When the GitHub token ends, Send and Get updates stop\. Setup › GitHub access shows how long it still works\.'/.test(sharedCode) &&
   /escapeHtml\(TOKEN_EXPIRY_NOTE\)/.test(fnBody(sharedCode, 'sbBlock')),
  'Shared Brain: the token-expiry consequence is printed on the tab\'s GitHub token row, with the place that shows the date (v4.20.0)');
ok(!/expire without notice|sends no warning|does not tell The Curator/.test(Object.values(byRel).map((x) => x.src || '').join('\n')),
  '…and no screen says that a GitHub token ends without a word: GitHub names the date (v4.20.0)');
// Wizard attribution: irreversibility.
const wizCode = code(byRel['views/shared-brain-wizard.js'].src);
ok(/const ATTRIBUTION_FIXED_NOTE = 'Fixed when you join: changing it means leaving and joining again\. ' \+\s*'It applies only to future sends and cannot remove a name already published\.'/.test(wizCode) &&
   /escapeHtml\(ATTRIBUTION_FIXED_NOTE\)/.test(fnBody(wizCode, 'panelStep4')),
  'wizard step 4: what is irreversible about attribution is in the visible hint');
// Sync: no in-app revert, and the git route back, beside the actions.
const syncCode = code(byRel['views/sync.js'].src);
// Phase 5: the line is the page model's (views/sync/model.js), drawn by the
// page's foot under every tab in both modes (views/sync/page.js footChild),
// and renderConfigured draws that foot.
{
  const syncModel = readFileSync(join(NEXT, 'views/sync/model.js'), 'utf8');
  const syncPage = readFileSync(join(NEXT, 'views/sync/page.js'), 'utf8');
  // v4.12.0 (C-11, picture b5): the no-undo note moved from the page's foot
  // into the Connection drawer, beside Replace token… and Disconnect…; the
  // git route back stays in the same sentence. (Retired pin: footChild drawn
  // by renderConfigured.)
  void syncModel;
  // Fix round 1 (G4): the git route back moved into the ⓘ (backup.page says
  // it); the drawer keeps the plain sentence. (Retired pin: the git sentence
  // printed in connectionDrawerBody.)
  ok(/The Curator can’t undo a backup\./.test(fnBody(syncPage, 'connectionDrawerBody')) && !/git client/.test(fnBody(syncPage, 'connectionDrawerBody'))
     && /key: 'backup\.page'/.test(fnBody(syncPage, 'connectionDrawerBody')) &&
     /SP\.connectionDrawerBody\(/.test(fnBody(syncCode, 'openBackupDrawer')),
    'Backup: "can’t undo a backup" is printed in the Connection drawer, the git route in its ⓘ');
}
// Chat: the state line.
const chatCode = code(byRel['views/chat.js'].src);
ok(/its knowledge lives in another domain \\u2014 this conversation reads only ' \+ state\.activeDomain/.test(fnBody(chatCode, 'projectKnowledgeReadout')),
  'Ask: "its knowledge lives in another domain" is in the picker’s footer reading');
ok(/parts\.push\(k\.defaulted\s*\?\s*'this conversation is reading ' \+ state\.activeDomain/.test(fnBody(chatCode, 'projectKnowledgeReadout')),
  '…gated on a CHOSEN list, as the old panel note was (a defaulted project\u2019s knowledge is its own domain)');
ok(!/another domain|not on this computer/.test(fnBody(chatCode, 'projectInfoPanelHtml')),
  '…and the project ⓘ appends no state line any more');
// Domains: the false note is gone; "the brief".
const domCode = code(byRel['views/domains.js'].src);
ok(!/never both|never a mix|Set once/i.test(domCode), 'Domains: the false "Set once — never both" note is gone from the page');
ok(!/'Standing brief'|>Standing brief /.test(domCode), 'Domains: no "Standing brief" on screen (pill, form label)');
// Phase 3: the project row is a kit Row whose meta line is decided in
// views/domain/model.js (projectRowModel) — "Brief written" moved there.
const dmModel = code(readFileSync(join(NEXT, 'views', 'domain', 'model.js'), 'utf8'));
ok(/'Brief written'/.test(dmModel), '…the project row says "brief"');

// ═════════════════════════════════════════════════════════════════════════
section('§6  SELF-TEST — EACH SCANNER CATCHES ITS BREAK');
const bad = [
  ['a local infoMark', 'views/x.js', "function infoMark(id, l, i) { return 1; }", scanMarkup],
  ['a hand-written mark', 'views/x.js', "const b = '<button data-tx-info=\"p\">';", scanMarkup],
  ['a tx-vh-panel copy', 'views/x.js', "const p = '<div class=\"tx-vh-panel\" id=\"p\">';", scanMarkup],
  ['a glyph copy', 'views/x.js', "const G = '<path d=\"M12 11v5M12 8h.01\"/>';", scanMarkup],
  ['a direct renderInfoMark', 'views/x.js', "const m = renderInfoMark('p', 'About', 'prose');", scanMarkup],
  ['a second ingest prose panel', 'views/ingest.js', "renderInfoMark('ing-other', 'x', 'prose');", scanMarkup],
];
for (const [what, rel, src, fn] of bad) ok(fn(rel, src).length > 0, 'flags ' + what);
const badPanels = [
  ['prose in a header', "renderViewHeader({ title: 'X', info: 'Some prose.', infoHtml: true });"],
  ['an ⓘ on a sidebar title', "renderViewHeader({ variant: 'sidebar', title: 'X', info: explainerHtml('backup.page'), infoHtml: true });"],
  ['header info without infoHtml', "renderViewHeader({ title: 'X', info: explainerHtml('backup.page') });"],
  ['prose overview infoText', "renderOverview({ id: 'o', infoText: '<p>hi</p>', infoHtml: true });"],
  ['prose settingsBlock ⓘ', "settingsBlock(1, 'a', 'A', lede, body, 'Some prose here.');"],
  ['a computed mark key', "explainerMark('x', someVar);"],
  ['an unbound identifier', "renderViewHeader({ title: 'X', info: HINT, infoHtml: true });"],
  ['a free-prose infoTip (audit X1)', "const t = infoTip({ id: 'p', text: 'free prose, even a cost: $4' });"],
  ['an infoTip with a key AND text', "const t = infoTip({ id: 'p', key: 'backup.page', text: 'more prose' });"],
  ['an infoTip with a computed key', "const t = infoTip({ id: 'p', key: someKey });"],
];
for (const [what, src] of badPanels) ok(scanPanels('views/x.js', src).problems.length > 0, 'flags ' + what);
ok(scanPanels('views/x.js', "const A = explainerHtml('backup.page');\nrenderViewHeader({ title: 'X', info: A, infoHtml: true });").problems.length === 0,
  'accepts a module const bound to an explainer (negative control)');
ok(scanMarkup('views/x.js', "import { explainerMark } from '../shared/explainer.js';\nconst m = explainerMark('p', 'backup.page');").length === 0,
  'accepts an explainerMark call (negative control)');
for (const [what, src] of [
  ['raw "How this works" link text (audit X2)', "const l = '<button type=\"button\" class=\"kit-link\">How this works</button>';"],
  ['raw "Learn more" link text', "const l = '<a href=\"/docs\">Learn more<span aria-hidden=\"true\">›</span></a>';"],
  ['a raw "What is this?" word', "const l = `<span class=\"x\">What is this?</span>`;"],
]) ok(scanMarkup('views/x.js', src).length > 0, 'flags ' + what);
ok(scanMarkup('views/x.js', "const W = 'How this works';\nconst m = explainerWordMark('w', 'backup.page', W);").length === 0,
  'accepts kit v1’s explainerWordMark word (negative control: the sanctioned word form)');
ok(scanPanels('views/x.js', "const t = infoTip({ id: 'p', key: 'backup.page' });").problems.length === 0 &&
   scanPanels('views/x.js', "const t = infoTip({ id: 'p', key: 'backup.page' });").keys.includes('backup.page'),
  'accepts an infoTip with a literal key and collects it (negative control)');

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
