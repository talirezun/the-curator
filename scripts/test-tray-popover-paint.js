#!/usr/bin/env node
/**
 * test-tray-popover-paint.js — OFFLINE guard for the Windows tray popover's
 * PAGE (P3, v4.1.0): src/public/next/tray-popover.html and its painter,
 * src/public/next/views/tray-popover-paint.js.
 *
 * The painter is a CLASSIC script (ES modules over file:// are not trusted), so
 * this suite runs the real file inside a `vm` context with a minimal fake DOM
 * and a fake `window.curatorTray` (the preload API in CONTRACT-tray-popover.md
 * §3), and drives it with payloads shaped exactly as the contract's §1.
 *
 * What it proves: the page's strict CSP and its one classic script; it is inert without
 * the preload; every row with its ARIA name; a label of `<img src=x onerror=…>` stays
 * TEXT; a press calls act(currentGen, id) and nothing else does; the key map; the
 * theme; a refresh in place keeps the row the person went to, and a node of an older
 * paint never acts; size() and painted().
 * Each guard that matters is proved by MUTATION in §M: the source is mutated in
 * memory and the same check must go red.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PAINT = path.join(ROOT, 'src/public/next/views/tray-popover-paint.js');
const HTML = path.join(ROOT, 'src/public/next/tray-popover.html');
const SRC = readFileSync(PAINT, 'utf8');

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}`); }
}
function section(t) { console.log(`\n${t}`); }

// ── A minimal fake DOM ─────────────────────────────────────────────────────
// Only what the painter uses. `innerHTML`/`outerHTML`/`insertAdjacentHTML` are
// TRAPS: any write is recorded, so §4 can prove they are never used.
class FakeEl {
  constructor(doc, tag) {
    this.ownerDocument = doc;
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.attrs = new Map();
    this.listeners = new Map();
    this._text = '';
    this.style = { props: new Map(), setProperty(k, v) { this.props.set(k, v); } };
    this.scrollHeight = 0;
  }
  setAttribute(k, v) { this.attrs.set(String(k), String(v)); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  hasAttribute(k) { return this.attrs.has(k); }
  removeAttribute(k) { this.attrs.delete(k); }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
  replaceChildren(...nodes) { for (const c of this.children) c.parentNode = null; this.children = []; for (const n of nodes) this.appendChild(n); }
  get textContent() { return this.children.length ? this.children.map(c => c.textContent).join('') : this._text; }
  set textContent(v) { for (const c of this.children) c.parentNode = null; this.children = []; this._text = String(v); }
  set innerHTML(v) { this.ownerDocument.htmlWrites.push(String(v)); }
  get innerHTML() { return ''; }
  set outerHTML(v) { this.ownerDocument.htmlWrites.push(String(v)); }
  insertAdjacentHTML(_p, v) { this.ownerDocument.htmlWrites.push(String(v)); }
  get className() { return this.getAttribute('class') || ''; }
  classes() { return this.className.split(/\s+/).filter(Boolean); }
  hasClass(c) { return this.classes().includes(c); }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(fn); }
  dispatch(type, ev = {}) { for (const fn of this.listeners.get(type) || []) fn(ev); }
  click() { this.dispatch('click', { type: 'click' }); }
  focus() { this.ownerDocument.activeElement = this; this.ownerDocument.focusLog.push(this); }
  scrollIntoView() {}
  getBoundingClientRect() { return { height: this.rectHeight || 0 }; }
  walk(fn) { fn(this); for (const c of this.children) c.walk(fn); }
  all(pred) { const out = []; this.walk(e => { if (pred(e)) out.push(e); }); return out; }
}
class FakeDoc {
  constructor() {
    this.htmlWrites = [];
    this.focusLog = [];
    this.listeners = new Map();
    this.documentElement = new FakeEl(this, 'html');
    this.body = new FakeEl(this, 'body');
    this.documentElement.appendChild(this.body);
    this.activeElement = this.body;
    this.pop = new FakeEl(this, 'div'); this.pop.setAttribute('id', 'pop');
    this.body.appendChild(this.pop);
    this.created = [];
  }
  createElement(tag) { const e = new FakeEl(this, tag); this.created.push(e); return e; }
  getElementById(id) { return this.documentElement.all(e => e.getAttribute('id') === id)[0] || null; }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(fn); }
  key(key, mods = {}) {
    const ev = { key, ...mods, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    for (const fn of this.listeners.get('keydown') || []) fn(ev);
    return ev;
  }
}

function fakeApi() {
  const api = {
    cb: null, acts: [], sizes: [], paintedLog: [], dismissed: 0,
    onModel(cb) { api.cb = cb; },
    act(gen, id) { api.acts.push([gen, id]); return Promise.resolve(true); },
    size(h) { api.sizes.push(h); },
    painted(gen, rows) { api.paintedLog.push([gen, rows]); },
    dismiss() { api.dismissed++; },
  };
  return api;
}

/** Run the painter source in a fresh context. `withApi` false = a plain browser. */
function load(src = SRC, { withApi = true } = {}) {
  const doc = new FakeDoc();
  const api = withApi ? fakeApi() : null;
  const winListeners = new Map();
  const win = {
    document: doc,
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, []); winListeners.get(t).push(fn); },
  };
  if (api) win.curatorTray = api;
  win.window = win;
  const ctx = vm.createContext(win);
  vm.runInContext(src, ctx, { filename: 'tray-popover-paint.js' });
  const send = (p) => { api.cb(JSON.parse(JSON.stringify(p))); };
  const fireWin = (t) => { for (const fn of winListeners.get(t) || []) fn({}); };
  return { doc, api, win, send, fireWin, paint: win.CuratorTrayPaint };
}

// ── A payload as tray-popover-model.js builds it ───────────────────────────
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const mark = () => ({ kind: 'dot', w: 14, h: 14, sources: [1, 2, 3].map((density) => ({ density, url: PNG })) });
const row = (key, kind, label, o = {}) => ({ kind, key, label, sublabel: o.sub || null, img: o.img || null, ...(kind === 'action' ? { id: o.id } : {}) });
const NEED = 'Project ticket-search';
function payload(gen = 7, theme = 'dark', o = {}) {
  return { v: 1, gen, theme, root: 'root', pages: { root: { id: 'root', rows: [
    row('k0', 'header', 'Needs you'),
    row('k1', 'action', o.label || NEED, { id: 'need:0', sub: 'T-007 waits for your merge', img: mark() }),
    row('k2', 'header', 'Who is working where'),
    row('k3', 'action', 'Codex · T-004 Results page', { id: 'work:1', sub: 'this computer · in use now', img: mark() }),
    row('k4', 'statement', 'Read 3 min ago'),
    { kind: 'separator', key: 'k5' },
    row('k6', 'action', 'Open The Curator', { id: 'open' }),
    row('k7', 'action', 'Quit The Curator', { id: 'quit' }),
  ] } } };
}

// helpers over the painted tree
const menuOf = (doc) => doc.pop.all(e => e.getAttribute('role') === 'menu')[0];
const items = (doc) => doc.pop.all(e => e.getAttribute('role') === 'menuitem');
const byLabel = (doc, label) => items(doc).find(e => e.all(x => x.hasClass('pop-label'))[0]?.textContent === label);
const shownTexts = (doc) => doc.pop.all(e => e.children.length === 0 && e._text).map(e => e._text);

// ═══════════════════════════════════════════════════════════════════════════
section('§1 the page: CSP, no remote font, a classic relative script');
{
  const html = readFileSync(HTML, 'utf8');
  const noComments = html.replace(/<!--[\s\S]*?-->/g, '');
  const csp = (/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(noComments) || [])[1] || '';
  const dirs = Object.fromEntries(csp.split(';').map(s => s.trim()).filter(Boolean).map(s => {
    const [k, ...v] = s.split(/\s+/); return [k, v.join(' ')];
  }));
  ok(dirs['default-src'] === "'none'", "CSP default-src 'none'");
  ok(dirs['script-src'] === "'self'", "CSP script-src 'self' only (no inline, no eval)");
  ok(dirs['style-src'] === "'self'", "CSP style-src 'self' only (no inline <style>/style=)");
  ok(dirs['img-src'] === 'data:', 'CSP img-src data: only');
  ok(!('connect-src' in dirs) && !('font-src' in dirs), 'CSP grants no connect-src and no font-src (default none)');
  ok(!/fonts\.css|fonts\.googleapis|https?:\/\//i.test(noComments), 'no remote URL and no tokens/fonts.css in the markup');
  const scripts = [...noComments.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  ok(scripts.length === 1 && /src="views\/tray-popover-paint\.js"/.test(scripts[0][1]) && scripts[0][2].trim() === '',
    'exactly one script: views/tray-popover-paint.js, relative, empty body (no inline script)');
  ok(!/type\s*=\s*"module"/i.test(scripts[0]?.[1] || ''), 'the script is CLASSIC (no type="module" over file://)');
  ok(!/<style\b/i.test(noComments) && !/\sstyle\s*=/i.test(noComments), 'no inline <style> and no style= attribute');
  const hrefs = [...noComments.matchAll(/<link\b[^>]*href="([^"]+)"/gi)].map(m => m[1]);
  ok(hrefs.length >= 2 && hrefs.every(h => !h.startsWith('/') && !/^[a-z]+:/i.test(h)), 'every stylesheet ref is relative');
  ok(hrefs.includes('views/tray-popover.css') && hrefs.includes('tokens/color.css'), 'links the tokens and views/tray-popover.css');
  ok(/id="pop"/.test(noComments), 'mount #pop');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 boot');
{
  const plain = load(SRC, { withApi: false });
  ok(plain.paint && plain.paint.instance === null, 'without window.curatorTray the page is INERT (no instance)');
  ok(plain.doc.pop.children.length === 0, 'and nothing is drawn');
  const t = load();
  ok(typeof t.api.cb === 'function', 'with the preload, onModel(cb) is registered at boot');
  ok(t.doc.pop.children.length === 0, 'nothing is drawn before the first payload');
  ok((t.doc.listeners.get('keydown') || []).length === 1, 'one keydown listener on the document');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 payload → nodes + ARIA');
{
  const t = load();
  t.send(payload());
  const menu = menuOf(t.doc);
  ok(!!menu, 'root is painted as role="menu"');
  ok(menu.getAttribute('aria-label') === 'The Curator', 'the root menu is named "The Curator"');
  const its = items(t.doc);
  const rootRows = payload().pages.root.rows.filter(r => r.kind !== 'separator');
  ok(its.length === rootRows.length, `every non-separator row is a menuitem (${its.length} of ${rootRows.length})`);
  ok(its.map(e => e.getAttribute('data-key')).join() === rootRows.map(r => r.key).join(), 'in payload order');
  ok(menu.all(e => e.getAttribute('role') === 'separator').length === 1, 'the separator is role="separator"');
  const need = byLabel(t.doc, NEED);
  ok(need && need.getAttribute('aria-label') === NEED + ', T-007 waits for your merge', 'a row\'s name is label + second line');
  ok(need && need.hasClass('pop-row--two') && need.all(e => e.hasClass('pop-sub'))[0]?.textContent === 'T-007 waits for your merge', 'two lines');
  for (const label of ['Needs you', 'Read 3 min ago']) ok(byLabel(t.doc, label)?.getAttribute('aria-disabled') === 'true', `"${label}" is aria-disabled`);
  ok(!byLabel(t.doc, 'Quit The Curator').hasAttribute('aria-disabled') && its.every((e) => !e.hasAttribute('aria-haspopup')), 'an action is a plain menuitem; nothing opens a submenu');
  const imgs = t.doc.pop.all(e => e.tagName === 'IMG');
  ok(imgs.length === 2 && imgs[0].getAttribute('srcset') === `${PNG} 1x, ${PNG} 2x, ${PNG} 3x` && imgs.every(e => e.getAttribute('alt') === ''), 'two marks, every density, decorative');
  ok(its.every(e => e.all(x => x.hasClass('pop-icon')).length === 1), 'every row keeps the mark\'s column, so nothing shifts when marks arrive');
  ok(t.doc.activeElement === need, 'focus lands on the first row that can be pressed');
  ok(its.filter(e => e.getAttribute('tabindex') === '0').length === 1, 'exactly one row is in the tab order (roving tabindex)');
  // Hostile image URLs never reach <img>.
  const p = payload(); p.pages.root.rows[1].img.sources = [{ density: 1, url: 'https://evil.example/x.png' }, { density: 2, url: 'javascript:alert(1)' }];
  const t2 = load(); t2.send(p);
  ok(t2.doc.pop.all(e => e.tagName === 'IMG').length === 1, 'a non-data:image/png source is never painted');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 escape-first: model text is text');
const XSS = '<img src=x onerror="window.pwned=1">';
function escapeCheck(src) {
  const t = load(src);
  const p = payload(7, 'dark', { label: XSS });
  p.pages.root.rows[3].sublabel = '<b>bold</b>';
  t.send(p);
  return { t, texts: shownTexts(t.doc) };
}
{
  const { t, texts } = escapeCheck(SRC);
  ok(t.doc.htmlWrites.length === 0, 'innerHTML / outerHTML / insertAdjacentHTML are never written');
  ok(t.doc.created.filter(e => e.tagName === 'IMG').length === 2, 'only the two marks became <img> elements');
  ok(texts.includes('<b>bold</b>') && texts.includes(XSS), 'markup in a name or a task title is shown as those characters');
  ok(t.win.pwned === undefined, 'nothing ran');
  ok(!/\binnerHTML\b|\bouterHTML\b|insertAdjacentHTML|document\.write/.test(SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')),
    'the painter source contains no HTML-string sink at all');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 every action id is clickable and calls act(currentGen, id)');
{
  const t = load();
  const p = payload(7);
  t.send(p);
  const acts = p.pages.root.rows.filter(r => r.kind === 'action');
  for (const r of acts) byLabel(t.doc, r.label).click();
  ok(JSON.stringify(t.api.acts) === JSON.stringify(acts.map(r => [7, r.id])), `each of ${acts.length} rows calls act(7, its id), once`);
  const t3 = load(); t3.send(p);
  for (const label of ['Needs you', 'Read 3 min ago']) byLabel(t3.doc, label).click();
  ok(t3.api.acts.length === 0, 'headers and statements never act');
  // a newer generation: the click carries the NEW gen
  const t4 = load(); t4.send(payload(7)); t4.send(payload(8));
  byLabel(t4.doc, 'Open The Curator').click();
  ok(JSON.stringify(t4.api.acts) === JSON.stringify([[8, 'open']]), 'after gen 8 arrives, a press sends gen 8 (the current one)');
  // Enter on an action
  const t5 = load(); t5.send(payload(3));
  t5.doc.key('End'); t5.doc.key('Enter');
  ok(JSON.stringify(t5.api.acts) === JSON.stringify([[3, 'quit']]), 'End then Enter sends act(3, "quit")');
  // A row with an invalid id is not painted as pressable.
  const bad = payload(4); bad.pages.root.rows.push({ kind: 'action', key: 'kx', id: 'x'.repeat(201), label: 'Too long', sublabel: null, img: null });
  const t6 = load(); t6.send(bad);
  ok(!byLabel(t6.doc, 'Too long'), 'an action whose id is over 200 characters is not painted');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 the key map');
function keyMap(src) {
  const t = load(src); t.send(payload(5));
  const label = () => t.doc.activeElement.all(e => e.hasClass('pop-label'))[0].textContent;
  const r = { first: label() };
  t.doc.key('ArrowDown'); r.down = label();
  t.doc.key('Home'); r.home = label();
  t.doc.key('ArrowUp'); r.upWrap = label();
  t.doc.key('ArrowDown'); r.downWrap = label();
  r.prevented = [t.doc.key('ArrowDown').defaultPrevented, t.doc.key('a').defaultPrevented, t.doc.key('Backspace').defaultPrevented, t.doc.key('ArrowDown', { ctrlKey: true }).defaultPrevented];
  t.doc.key('Enter', { altKey: true }); t.doc.key('ArrowRight'); t.doc.key('ArrowLeft'); r.quiet = t.api.acts.length;
  t.doc.key(' '); r.space = t.api.acts.length;
  t.doc.key('Escape'); r.dismissed = t.api.dismissed;
  return r;
}
{
  const r = keyMap(SRC);
  ok(r.first === NEED && r.down === 'Who is working where', 'ArrowDown from the first pressable row');
  ok(r.home === 'Needs you' && r.upWrap === 'Quit The Curator' && r.downWrap === 'Needs you', 'Home, and both ends wrap');
  ok(JSON.stringify(r.prevented) === '[true,false,true,false]', 'handled keys are kept from the browser, others and Ctrl pass', r.prevented);
  ok(r.quiet === 0 && r.space === 1, 'Alt+Enter and Left/Right do nothing; Space presses');
  ok(r.dismissed === 1, 'Esc closes');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 theme and invalid payloads');
{
  const t = load();
  t.send(payload(1, 'light'));
  ok(t.doc.documentElement.getAttribute('data-theme') === 'light', 'theme "light" → <html data-theme="light">');
  t.send(payload(2, 'dark'));
  ok(t.doc.documentElement.getAttribute('data-theme') === 'dark', 'theme "dark" → data-theme="dark"');
  t.send(payload(3, 'sepia'));
  ok(t.doc.documentElement.getAttribute('data-theme') === 'light', 'anything but "dark" → light (contract §1)');
  const paints = t.paint.instance.state().paints;
  for (const bad of [null, 42, {}, { ...payload(4), v: 2 }, { ...payload(4), gen: 0 }, { ...payload(4), gen: 1.5 },
    { ...payload(4), gen: '4' }, { ...payload(4), pages: {} }, { ...payload(4), pages: null }]) t.api.cb(bad);
  ok(t.paint.instance.state().paints === paints && t.paint.instance.state().gen === 3, 'invalid payloads are ignored: the last good paint stays');
  ok(t.paint.validPayload(payload(9)) !== null, 'CONTROL: a valid payload validates');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9 a refresh in place; stale nodes never act');
const focusAfter = (src, moves, next) => { const t = load(src); t.send(payload(7)); for (const k of moves) t.doc.key(k); t.send(next); return t.doc.activeElement.all(e => e.hasClass('pop-label'))[0].textContent; };
const reordered = () => { const p = payload(8); const rows = p.pages.root.rows; rows.splice(1, 0, row('k9', 'action', 'Another need', { id: 'need:9' })); rows.forEach((x, i) => { x.key = 'k' + i; }); return p; };
{
  ok(focusAfter(SRC, ['ArrowDown', 'ArrowDown'], reordered()) === 'Codex · T-004 Results page', 'the person moved: focus stays on the same line, wherever it now sits');
  ok(focusAfter(SRC, [], reordered()) === 'Another need', 'nobody moved: the first line of the new reading');
  // a node painted under gen 7 that somehow survives is never acted on under gen 8
  const t3 = load(); t3.send(payload(7));
  const oldNode = byLabel(t3.doc, 'Open The Curator');
  t3.send(payload(8));
  oldNode.click();
  ok(t3.api.acts.length === 0, 'a row node from an older paint never calls act');
  byLabel(t3.doc, 'Open The Curator').click();
  ok(JSON.stringify(t3.api.acts) === JSON.stringify([[8, 'open']]), 'CONTROL: the freshly painted row does');
  // window focus with focus lost to <body>: focus returns to a row
  t3.doc.activeElement = t3.doc.body;
  t3.fireWin('focus');
  ok(items(t3.doc).includes(t3.doc.activeElement), 'when the window regains focus with nothing focused, a row takes focus');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§9c the focus ring: only once a key is used');
{
  const css = readFileSync(path.join(ROOT, 'src/public/next/views/tray-popover.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]*\.pop-row:focus-visible)\s*\{/g)].map((m) => m[1].trim());
  ok(rules.length === 2 && rules.every((r) => r === ":root[data-input='key'] .pop-row:focus-visible"), 'both ring rules ask for the keyboard', rules);
  const ring = (src) => { const t = load(src); const at = () => t.doc.documentElement.getAttribute('data-input'); t.send(payload()); const open = [at(), !!t.doc.activeElement]; t.doc.key('ArrowDown'); const key = at(); t.fireWin('blur'); return JSON.stringify([open, key, at()]); };
  const want = JSON.stringify([['pointer', true], 'key', 'pointer']);
  ok(ring(SRC) === want, 'opened: the first line has the focus and no ring; a key: the ring; closed and opened again: none', ring(SRC));
  ok(ring(SRC.replace("by('key'); pop.onKey", 'pop.onKey')) !== want && ring(SRC.replace("    by('pointer');\n    api.onModel", '    api.onModel')) !== want, 'MUTATION: either half removed → red');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§10 size() and painted()');
{
  const t = load();
  t.doc.pop.scrollHeight = 444; t.doc.pop.rectHeight = 444.4;
  t.send(payload(6));
  ok(t.api.sizes.at(-1) === 445, 'size() reports the content height rounded UP (444.4 → 445)');
  ok(JSON.stringify(t.api.paintedLog.at(-1)) === JSON.stringify([6, 7]), 'painted(gen, rows) reports gen 6 and its 7 rows');
  const throwing = load();
  throwing.api.size = () => { throw new Error('dead'); };
  let threw = false;
  try { throwing.send(payload(1)); } catch { threw = true; }
  ok(!threw && items(throwing.doc).length > 0, 'a dead channel never breaks the paint');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§M mutations: each guard goes red when its line is broken');
function mutant(from, to) {
  if (!SRC.includes(from)) return null;
  return SRC.split(from).join(to);
}
function check(name, src, probe) {
  if (src === null) { ok(false, `MUTATION ${name}: the anchor text was not found (suite out of date)`); return; }
  let red;
  try { red = !probe(src); } catch { red = true; }
  ok(red, `MUTATION ${name} → the guard goes red`);
}
{
  // 1. textContent → an HTML sink
  check('label painted with innerHTML',
    mutant("e.textContent = s;                           // escape-first: text, never markup", 'e.innerHTML = s;'),
    (src) => { const { t } = escapeCheck(src); return t.doc.htmlWrites.length === 0; });
  // 2. act with a captured/stale gen instead of the current one
  check('act sends a fixed gen',
    mutant('var p = api.act(state.gen, id);', 'var p = api.act(1, id);'),
    (src) => { const t = load(src); t.send(payload(7)); t.send(payload(8)); byLabel(t.doc, 'Open The Curator').click();
      return JSON.stringify(t.api.acts) === JSON.stringify([[8, 'open']]); });
  // 3. the stale-node guard
  check('stale node guard removed',
    mutant('if (i < 0) return;', 'if (i < 0) { activate({ kind: "action", row: { id: e.getAttribute("data-key") } }); return; }'),
    (src) => { const t = load(src); t.send(payload(7)); const n = byLabel(t.doc, 'Open The Curator'); t.send(payload(8)); n.click();
      return t.api.acts.length === 0; });
  // 6. Up does not wrap
  check('ArrowUp without wrap',
    mutant('focusAt(((i + delta) % n + n) % n);', 'focusAt(Math.max(0, Math.min(n - 1, i + delta)));'),
    (src) => keyMap(src).upWrap === 'Quit The Curator');
  // 8. theme copied raw
  check('theme not normalised',
    mutant("var t = theme === 'dark' ? 'dark' : 'light';", 'var t = String(theme);'),
    (src) => { const t = load(src); t.send(payload(1, 'sepia')); return t.doc.documentElement.getAttribute('data-theme') === 'light'; });
  // 9. image URL filter dropped
  check('non-data image accepted',
    mutant("if (!isObj(s) || !isStr(s.url) || s.url.indexOf(DATA_PNG) !== 0) continue;", 'if (!isObj(s) || !isStr(s.url)) continue;'),
    (src) => { const p = payload(); p.pages.root.rows[1].img.sources = [{ density: 1, url: 'https://evil.example/x.png' }];
      const t = load(src); t.send(p); return t.doc.pop.all(e => e.tagName === 'IMG').length === 1; });
  check('focus kept by key, not by what the row says',
    mutant('cur ? keyOnPage(page(rootId()), cur) : null', 'cur ? cur.key : null'),
    (src) => focusAfter(src, ['ArrowDown', 'ArrowDown'], reordered()) === 'Codex · T-004 Results page');
  // 12. invalid payload accepted
  check('gen check dropped',
    mutant("if (!isObj(p) || p.v !== CONTRACT_VERSION || !isGen(p.gen)) return null;", "if (!isObj(p) || p.v !== CONTRACT_VERSION) return null;"),
    (src) => { const t = load(src); t.send(payload(3)); t.api.cb({ ...payload(4), gen: 0 }); return t.paint.instance.state().gen === 3; });
  // 13. statements lose aria-disabled
  check('statement not aria-disabled',
    mutant("if (kind === 'header' || kind === 'statement') {\n        e.setAttribute('aria-disabled', 'true');",
      "if (kind === 'header') {\n        e.setAttribute('aria-disabled', 'true');"),
    (src) => { const t = load(src); t.send(payload()); return byLabel(t.doc, 'Read 3 min ago').getAttribute('aria-disabled') === 'true'; });
  // 14. size not rounded up
  check('size rounded down',
    mutant("var rh = Math.ceil(Number(host.getBoundingClientRect().height) || 0);", "var rh = Math.floor(Number(host.getBoundingClientRect().height) || 0);"),
    (src) => { const t = load(src); t.doc.pop.scrollHeight = 444; t.doc.pop.rectHeight = 444.4; t.send(payload(6)); return t.api.sizes.at(-1) === 445; });
}

console.log(`\n${'─'.repeat(60)}`);
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ tray popover page: all assertions green');
