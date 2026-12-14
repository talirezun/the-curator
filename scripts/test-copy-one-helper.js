#!/usr/bin/env node
/**
 * test-copy-one-helper.js — OFFLINE suite (v4.17.1, owner finding D10).
 *
 * Every copy control in the app answers ON THE PRESSED CONTROL through ONE
 * helper, src/public/next/shared/copy.js.
 *
 *   §1  No file under src/public/next other than shared/copy.js calls the
 *       clipboard itself (`clipboard.writeText(` or `execCommand('copy')`).
 *       Comments that only mention it are fine; the allow-list starts EMPTY.
 *   §2  The helper's behaviour, over a tiny hand-made fake DOM (no jsdom):
 *       a working clipboard → true, the "Copied ✓" face, the live region says
 *       so, the face goes back after the window; a refused clipboard → false,
 *       "Couldn’t copy" and the live region says so; copiedNow() is 'ok'
 *       inside the window and null after it; both labels share one cell.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = join(ROOT, 'src/public/next');
let passed = 0; let failed = 0;
function ok(cond, msg, detail) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.log('  ✗ ' + msg + (detail !== undefined ? ' — ' + String(detail).slice(0, 300) : '')); }
}
const section = (t) => console.log('\n' + t);

// ── §1  one helper, no raw clipboard call ───────────────────────────────────
section('§1  No raw clipboard call outside shared/copy.js');
const ALLOW = []; // repo-relative paths allowed to call the clipboard themselves. Starts EMPTY; it may only shrink.
const RAW = [/clipboard\s*\.\s*writeText\s*\(/, /execCommand\(\s*['"]copy['"]/];
function walk(dir, out) {
  for (const n of readdirSync(dir)) {
    if (n === 'vendor' || n === 'node_modules') continue;
    const p = join(dir, n);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (n.endsWith('.js')) out.push(p);
  }
  return out;
}
const files = walk(NEXT, []);
ok(files.length > 50, 'the scan sees the frontend (' + files.length + ' files)');
const offenders = [];
for (const f of files) {
  const rel = relative(ROOT, f).split(sep).join('/');
  if (rel === 'src/public/next/shared/copy.js' || ALLOW.includes(rel)) continue;
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((ln, i) => {
    const code = ln.replace(/^\s*(\/\/|\*|\/\*).*$/, '');
    if (RAW.some((re) => re.test(code))) offenders.push(rel + ':' + (i + 1));
  });
}
ok(offenders.length === 0, 'no file but shared/copy.js writes to the clipboard itself', offenders.join(', '));
ok(RAW.every((re) => re.test('await navigator.clipboard.writeText(x)') || re.test("document.execCommand('copy')")), 'the patterns match the calls they are meant to catch');
ok(readFileSync(join(NEXT, 'shared/copy.js'), 'utf8').includes('writeText('), 'shared/copy.js is the one that does write');

// ── §2  the helper over a fake DOM ──────────────────────────────────────────
section('§2  shared/copy.js behaviour');
class El {
  constructor(tag, cls) {
    this.tagName = String(tag).toUpperCase(); this.attrs = {}; this.cls = new Set(cls ? cls.split(' ') : []);
    this.children = []; this.textContent = ''; this.id = ''; this.isConnected = true; this.style = {};
    const self = this;
    this.classList = {
      add: (...c) => c.forEach((x) => self.cls.add(x)), remove: (...c) => c.forEach((x) => self.cls.delete(x)),
      contains: (c) => self.cls.has(c),
      toggle: (c, f) => { const on = f === undefined ? !self.cls.has(c) : !!f; if (on) self.cls.add(c); else self.cls.delete(c); return on; },
    };
  }
  set className(v) { this.cls = new Set(String(v).split(' ').filter(Boolean)); }
  get className() { return [...this.cls].join(' '); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { this.children.push(c); return c; }
  remove() {}
  select() {}
  querySelector(sel) {
    const cls = sel.slice(1);
    for (const c of this.children) { if (c.cls.has(cls)) return c; const d = c.querySelector(sel); if (d) return d; }
    return null;
  }
}
const body = new El('body');
const registry = new Map();
const fakeDoc = {
  body, activeElement: null, execCommand: undefined,
  getElementById: (id) => registry.get(id) || null,
  createElement: (t) => new El(t),
};
const origAppend = body.appendChild.bind(body);
body.appendChild = (c) => { if (c.id) registry.set(c.id, c); return origAppend(c); };
globalThis.document = fakeDoc;

let clipMode = 'ok'; let written = [];
Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: {
  clipboard: { writeText: async (t) => { if (clipMode === 'throw') throw new Error('refused'); written.push(t); } },
} });

// Timers and the clock are ours.
const timers = []; const realSetTimeout = globalThis.setTimeout; const realClear = globalThis.clearTimeout;
globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms, done: false }); return timers.length; };
globalThis.clearTimeout = (id) => { if (timers[id - 1]) timers[id - 1].done = true; };
const runTimers = (maxMs) => timers.forEach((t) => { if (!t.done && t.ms <= maxMs) { t.done = true; t.fn(); } });
const realNow = Date.now; let now = 1_000_000; Date.now = () => now;

const C = await import(pathToFileURL(join(NEXT, 'shared/copy.js')).href);
const { copyPress, copiedNow, copyLabelHtml, markCopied, writeClipboard, COPIED_WORD, COPY_FAILED_WORD, COPY_SAID, COPY_FEEDBACK_MS, COPY_LIVE_ID } = C;

function makeButton(id) {
  const btn = new El('button', 'btn'); btn.id = id;
  const face = new El('span', 'kit-copy'); face.setAttribute('data-copy-face', 'idle');
  const a = new El('span', 'kit-copy-a'); a.textContent = 'Copy';
  const b = new El('span', 'kit-copy-b is-off'); b.setAttribute('aria-hidden', 'true'); b.textContent = COPIED_WORD;
  face.children.push(a, b); btn.children.push(face);
  return { btn, face, a, b };
}
const live = () => registry.get(COPY_LIVE_ID);

// copyLabelHtml: both labels in ONE .kit-copy cell, exactly one not .is-off.
for (const st of [null, 'ok', 'failed']) {
  const h = copyLabelHtml('Copy', { state: st });
  const offs = (h.match(/is-off/g) || []).length;
  ok((h.match(/class="kit-copy"/g) || []).length === 1 && h.includes('kit-copy-a') && h.includes('kit-copy-b'), 'copyLabelHtml(' + st + '): both labels sit in one .kit-copy cell');
  ok(offs === 1, 'copyLabelHtml(' + st + '): exactly one label is not .is-off', offs);
  ok(h.includes('data-copy-face="' + (st || 'idle') + '"'), 'copyLabelHtml(' + st + '): the face is "' + (st || 'idle') + '"');
}
ok(copyLabelHtml('Copy', { state: 'failed' }).includes(COPY_FAILED_WORD), 'the failed face says the failure word');
ok(!copyLabelHtml('<b>', {}).includes('<b>'), 'a label is escaped, never markup');

// A working clipboard.
{
  const { btn, face, a, b } = makeButton('copy-1');
  clipMode = 'ok'; written = [];
  const res = await copyPress(btn, 'hello');
  ok(res === true, 'copyPress resolves true when the clipboard took the text');
  ok(written.length === 1 && written[0] === 'hello', 'the text reached the clipboard once');
  ok(face.getAttribute('data-copy-face') === 'ok' && btn.cls.has('kit-copied') && !btn.cls.has('kit-copy-failed'), 'the pressed button shows the Copied face (data-copy-face="ok", kit-copied)');
  ok(b.textContent === COPIED_WORD && !b.cls.has('is-off') && a.cls.has('is-off'), 'the label reads "' + COPIED_WORD + '" and the idle label is hidden in the same cell');
  runTimers(100);
  ok(live() && live().getAttribute('role') === 'status' && live().getAttribute('aria-live') === 'polite', 'a polite live region (role=status) exists');
  ok(live() && live().textContent === COPY_SAID.ok, 'the live region says "' + COPY_SAID.ok + '"');
  ok(copiedNow('copy-1') === 'ok', "copiedNow(id) is 'ok' inside the window");
  now += COPY_FEEDBACK_MS - 1;
  ok(copiedNow('copy-1') === 'ok', "…still 'ok' one millisecond before the window ends");
  now += 2;
  ok(copiedNow('copy-1') === null, '…and null after it');
  runTimers(COPY_FEEDBACK_MS + 10);
  ok(face.getAttribute('data-copy-face') === 'idle' && !btn.cls.has('kit-copied') && !a.cls.has('is-off') && b.cls.has('is-off'), 'after about 2 s the label returns (same cell, idle face)');
  ok(copiedNow('nope') === null && copiedNow('') === null, 'an unknown id is null');
}

// A refused clipboard, no execCommand.
{
  const { btn, face, b } = makeButton('copy-2');
  clipMode = 'throw'; written = [];
  const res = await copyPress(btn, 'hello');
  ok(res === false, 'copyPress resolves false when the clipboard refuses and there is no fallback');
  ok(face.getAttribute('data-copy-face') === 'failed' && btn.cls.has('kit-copy-failed') && !btn.cls.has('kit-copied'), 'the button shows the failed face (kit-copy-failed)');
  ok(b.textContent === COPY_FAILED_WORD, 'the label says "' + COPY_FAILED_WORD + '"');
  runTimers(100);
  ok(live() && live().textContent === COPY_SAID.failed, 'the live region says the copy failed');
  ok(copiedNow('copy-2') === 'failed', "a failure is kept as 'failed', never 'ok' (a repaint inside the window will not show Copied)");
  ok(await writeClipboard('') === false, 'empty text is never "copied"');
  ok(await writeClipboard('x') === false, 'writeClipboard never rejects: a refusal is false');
  runTimers(COPY_FEEDBACK_MS + 10);
  ok(face.getAttribute('data-copy-face') === 'idle', 'the failed face also goes back');
}

// markCopied alone (a caller that wrote itself) and the focus rule.
{
  const { btn, face } = makeButton('copy-3');
  markCopied(btn, true);
  ok(face.getAttribute('data-copy-face') === 'ok', 'markCopied(btn, true) answers without writing');
  markCopied(null, true); markCopied({}, false);
  ok(true, 'markCopied tolerates a missing or foreign node');
  runTimers(COPY_FEEDBACK_MS + 10);
}

Date.now = realNow; globalThis.setTimeout = realSetTimeout; globalThis.clearTimeout = realClear;
console.log(`\n${failed ? '✗' : '✓'} test-copy-one-helper: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
