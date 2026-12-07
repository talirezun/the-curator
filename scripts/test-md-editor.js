#!/usr/bin/env node
/**
 * test-md-editor.js — shared/md-editor.js, the Markdown editor the brief is
 * edited in (v4.13.0, P4, owner N-15).
 *
 *   §1 the toolbar's text transforms (wrap / unwrap, line prefixes)
 *   §2 the outline (headings outside code fences)
 *   §3 the size: UTF-8 bytes (the route's measure), Simple and Pro words; the
 *      Simple count never reads above the limit while the text still fits
 *   §4 the over-size refusal says BOTH numbers
 *   §5 Esc's decision: clean closes, changes ask, asking keeps, busy stays
 *   §6 the wiring, in a small fake document: ⌘S saves the text, an over-size
 *      text never reaches onSave, Esc with changes asks (and is consumed),
 *      Esc clean is left to the drawer, Discard calls onDiscard, Keep editing
 *      keeps the text
 *   §7 the brief's limit: BRIEF_LIMIT_BYTES is the store's MAX_BRIEF_BODY_BYTES
 *      (32,768), and the route still measures against the store's constant
 *   §8 the markup: toolbar, Write · Preview · Side by side, outline, meter
 *
 * Offline: markdown.js and listbox.js import app.js for an icon, which
 * touches `document` at load, so app.js is answered by a two-function stub
 * through a module hook (nothing else is replaced).
 */
import { register } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STUB = 'export function icon(){return "<svg></svg>";} export function escapeHtml(s){return String(s==null?"":s);}';
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ED = await import(path.join(ROOT, 'src/public/next/shared/md-editor.js'));
const RM = await import(path.join(ROOT, 'src/public/next/views/projects/read-model.js'));

let passed = 0;
let failed = 0;
function ok(name, cond, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); }
}

console.log('§1 the toolbar');
{
  const t = ED.applyTool('hello world', 6, 11, 'bold');
  ok('bold wraps the selection and keeps it selected', t.text === 'hello **world**' && t.text.slice(t.start, t.end) === 'world', t);
  const u = ED.applyTool(t.text, t.start, t.end, 'bold');
  ok('bold again unwraps it', u.text === 'hello world' && u.text.slice(u.start, u.end) === 'world', u);
  ok('italic with nothing selected inserts a placeholder, selected', (() => { const r = ED.applyTool('ab', 1, 1, 'italic'); return r.text === 'a*text*b' && r.text.slice(r.start, r.end) === 'text'; })());
  ok('code on one line is inline, on several lines a fence', ED.applyTool('x y', 2, 3, 'code').text === 'x `y`' && ED.applyTool('a\nb', 0, 3, 'code').text === '```\na\nb\n```');
  ok('link selects the URL to type over', (() => { const r = ED.applyTool('see docs', 4, 8, 'link'); return r.text === 'see [docs](https://)' && r.text.slice(r.start, r.end) === 'https://'; })());
  const b = ED.applyTool('a\nb\n\nc', 0, 6, 'bullet');
  ok('bullet prefixes every touched line, blank lines left alone', b.text === '- a\n- b\n\n- c', b);
  ok('bullet again removes the prefixes', ED.applyTool(b.text, b.start, b.end, 'bullet').text === 'a\nb\n\nc');
  ok('numbered counts 1. 2. 3.', ED.applyTool('a\nb\nc', 0, 5, 'numbered').text === '1. a\n2. b\n3. c');
  ok('heading makes a ## line and replaces a list prefix', ED.applyTool('- Goal', 0, 0, 'heading').text === '## Goal');
  ok('an unknown tool changes nothing', ED.applyTool('abc', 0, 3, 'nope').text === 'abc');
}

console.log('§2 the outline');
{
  const h = ED.headingsOf('# A\ntext\n```\n# not a heading\n```\n## B ##\n### C');
  ok('headings outside fences, with level and line', JSON.stringify(h) === JSON.stringify([{ level: 1, title: 'A', line: 1 }, { level: 2, title: 'B', line: 6 }, { level: 3, title: 'C', line: 7 }]), h);
}

console.log('§3 the size');
{
  const s = ED.sizeOf('é', 10);
  ok('bytes are UTF-8 (é is 2), as the route measures', s.bytes === 2 && s.words === 1);
  const m = ED.meterWords(ED.sizeOf('word '.repeat(3074) + 'x'.repeat(19822 - 3074 * 5), 32768), { what: 'the brief’s limit' });
  ok('Simple: "about N words · about N of 32,700 characters" and the share', m.size === 'about 3,070 words · about 19,800 of 32,700 characters' && m.pct === '60% of the brief’s limit', m);
  const p = ED.meterWords(ED.sizeOf('x'.repeat(19822), 32768), { pro: true });
  ok('Pro: the exact bytes "19,822 of 32,768 bytes"', p.size === '1 words · 19,822 of 32,768 bytes', p);
  let bad = null;
  for (let n = 32000; n <= 32768 && !bad; n += 7) {
    const w = ED.meterWords(ED.sizeOf('x'.repeat(n), 32768), {}).size;
    const [count, limit] = w.match(/about ([\d,]+) of ([\d,]+) characters/).slice(1).map((v) => Number(v.replace(/,/g, '')));
    if (count > limit) bad = { n, w };
  }
  ok('a text that fits never reads above the limit in Simple (32,000…32,768 bytes)', !bad, bad);
}

console.log('§4 the over-size refusal');
{
  const w = ED.overSizeWords(ED.sizeOf('x'.repeat(33104), 32768), { noun: 'This brief' });
  ok('it says both numbers and the difference', /33,104 bytes/.test(w.line) && /32,768/.test(w.line) && /336 bytes shorter/.test(w.line), w);
}

console.log('§5 Esc');
{
  ok('clean → close (the drawer closes as any drawer)', ED.escapeDecision({ dirty: false }) === 'close');
  ok('changes → ask', ED.escapeDecision({ dirty: true }) === 'ask');
  ok('asking → keep editing', ED.escapeDecision({ dirty: true, asking: true }) === 'keep');
  ok('saving → stay', ED.escapeDecision({ dirty: true, busy: true }) === 'stay');
  ok('dirty is byte-exact', ED.isDirty('a', 'a') === false && ED.isDirty('a ', 'a') === true);
}

// ── §6 a small fake document: exactly the calls mountMdEditor makes ────────
function fakeDoc() {
  const byId = new Map();
  const mk = (id, tag) => {
    const el = {
      id, tagName: (tag || 'div').toUpperCase(), hidden: false, children: [], _l: {}, attrs: {}, style: {},
      value: '', defaultValue: '', selectionStart: 0, selectionEnd: 0, readOnly: false, scrollTop: 0, offsetParent: null, textContent: '',
      classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, toggle(c, on) { if (on === undefined ? !this._s.has(c) : on) this._s.add(c); else this._s.delete(c); }, contains(c) { return this._s.has(c); } },
      getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = String(v); },
      addEventListener(t, f) { (this._l[t] = this._l[t] || []).push(f); }, removeEventListener(t, f) { this._l[t] = (this._l[t] || []).filter((x) => x !== f); },
      querySelector() { return null; }, querySelectorAll() { return []; }, contains() { return true; },
      focus() { D.activeElement = this; }, setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; },
      appendChild(c) { this.children.push(c); return c; }, remove() { byId.delete(this.id); },
      closest() { return null; },
      set innerHTML(h) { this._html = h; const ids = [...String(h).matchAll(/id="([^"]+)"/g)].map((m) => m[1]); this.firstChild = null; for (const i of ids) { const e = mk(i); byId.set(i, e); if (!this.firstChild) this.firstChild = e; } },
      get innerHTML() { return this._html || ''; },
    };
    return el;
  };
  const D = {
    activeElement: null, body: mk('body'),
    getElementById: (i) => byId.get(i) || null,
    createElement: (t) => mk('', t),
    defaultView: { getComputedStyle: () => ({}), requestAnimationFrame: (f) => setTimeout(f, 0) },
    execCommand: () => false,
    _mk: (i, t) => { const e = mk(i, t); byId.set(i, e); return e; },
  };
  return D;
}
const fire = (el, type, e) => { for (const f of el._l[type] || []) f(e); };
const keyEvent = (k, mods = {}) => { const e = { key: k, metaKey: !!mods.meta, ctrlKey: !!mods.ctrl, altKey: false, defaultPrevented: false, stopped: false,
  preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; } }; return e; };

console.log('§6 the wiring');
{
  const D = fakeDoc();
  const root = { ownerDocument: D };
  const box = D._mk('t'); box.attrs['data-md-mode'] = 'write';
  const ta = D._mk('t-text', 'textarea'); ta.value = '# Brief\n\nhello'; ta.defaultValue = ta.value;
  ['t-size', 't-pct', 't-dirty', 't-over', 't-outline', 't-gutter', 't-preview'].forEach((i) => D._mk(i));
  const saves = [];
  let discarded = 0;
  const ctl = ED.mountMdEditor(root, { id: 't', loaded: ta.value, limitBytes: 64, onSave: async (t) => { saves.push(t); return { ok: true, text: t }; }, onDiscard: () => { discarded++; } });
  ok('it mounts on the markup', !!ctl);
  ok('a clean editor: Esc is left for the drawer to close (not consumed)', (() => { const e = keyEvent('Escape'); fire(box, 'keydown', e); return !e.defaultPrevented && !e.stopped && !D.getElementById('t-ask'); })());
  ta.value += ' world';
  fire(ta, 'input', {});
  ok('typing marks "changes not saved"', D.getElementById('t-dirty').hidden === false && ctl.dirty() === true);
  const esc1 = keyEvent('Escape'); fire(box, 'keydown', esc1);
  ok('Esc with changes ASKS and is consumed (the shell never sees it)', esc1.defaultPrevented && esc1.stopped && !!D.getElementById('t-ask'));
  fire(D.getElementById('t-keep'), 'click', {});
  ok('Keep editing closes the question and keeps the text', !D.getElementById('t-ask') && ta.value.endsWith(' world') && discarded === 0);
  const s1 = keyEvent('s', { meta: true }); fire(box, 'keydown', s1);
  await new Promise((r) => setTimeout(r, 5));
  ok('⌘S saves the text (and is consumed)', s1.defaultPrevented && saves.length === 1 && saves[0] === '# Brief\n\nhello world', saves);
  ok('after a save nothing is unsaved, and the field’s default is the saved text', ctl.dirty() === false && ta.defaultValue === ta.value);
  const s2 = keyEvent('s', { ctrl: true }); ta.value += '!'; fire(ta, 'input', {}); fire(box, 'keydown', s2);
  await new Promise((r) => setTimeout(r, 5));
  ok('Ctrl+S saves too', saves.length === 2);
  ta.value = 'x'.repeat(65); fire(ta, 'input', {});
  ok('over the limit: the refusal shows, with both numbers', D.getElementById('t-over').hidden === false && /65 bytes and the limit is 64/.test(D.getElementById('t-over').innerHTML));
  const out = await ctl.save();
  ok('…and an over-size text never reaches onSave', out.refused === 'over' && saves.length === 2);
  ta.value = 'changed'; fire(ta, 'input', {});
  fire(box, 'keydown', keyEvent('Escape'));
  fire(D.getElementById('t-discard'), 'click', {});
  ok('Discard calls onDiscard (the caller goes back to reading)', discarded === 1);
  ctl.destroy();
  ok('destroy removes the listeners', (box._l.keydown || []).length === 0);
}

console.log('§7 the brief’s limit');
{
  // The REAL store, isolated (nothing here reads or writes user data): its
  // MAX_BRIEF_BYTES is the cap the route's briefTooBig refuses over
  // (behaviour pinned by test-next-memory-projects.js, "an over-budget brief
  // is REFUSED"). This suite pins that the cap is unchanged and that the
  // editor measures against it, never a second number.
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'md-editor-'));
  process.env.CURATOR_TEST_USER_DATA_DIR = path.join(tmp, 'u');
  process.env.CURATOR_TEST_DOMAINS_DIR = path.join(tmp, 'd');
  const { __setDomainsDirOverride } = await import(path.join(ROOT, 'src/brain/config.js'));
  __setDomainsDirOverride(path.join(tmp, 'd'));
  const store = await import(path.join(ROOT, 'src/brain/working-state.js'));
  ok('the store’s MAX_BRIEF_BYTES is still 32,768 (unchanged)', store.MAX_BRIEF_BYTES === 32768, store.MAX_BRIEF_BYTES);
  // v4.13.0 (audit F2): the limit is the largest BODY the store keeps whole
  // (MAX_BRIEF_BODY_BYTES, the file's cap less its provenance line) — the
  // number the route's briefTooBig refuses over. The browser cannot import the
  // brain module, so read-model.js carries it as a literal, pinned EQUAL here.
  ok('the store’s MAX_BRIEF_BODY_BYTES is below the file cap', Number.isInteger(store.MAX_BRIEF_BODY_BYTES) && store.MAX_BRIEF_BODY_BYTES < store.MAX_BRIEF_BYTES, store.MAX_BRIEF_BODY_BYTES);
  ok('★ the editor’s limit is the store’s body limit, never a second number', RM.BRIEF_LIMIT_BYTES === store.MAX_BRIEF_BODY_BYTES, `${RM.BRIEF_LIMIT_BYTES} vs ${store.MAX_BRIEF_BODY_BYTES}`);
  const big = ED.sizeOf('x'.repeat(store.MAX_BRIEF_BODY_BYTES + 1), RM.BRIEF_LIMIT_BYTES);
  const fits = ED.sizeOf('x'.repeat(store.MAX_BRIEF_BODY_BYTES), RM.BRIEF_LIMIT_BYTES);
  ok('one byte over the store’s body limit is over in the editor; exactly the limit fits', big.over === true && fits.over === false);
  rmSync(tmp, { recursive: true, force: true });
}

console.log('§8 the markup');
{
  const h = ED.mdEditorHtml({ id: 'x', text: '# A\n## B\nbody', limitBytes: 32768, mode: 'split', dirty: true });
  ok('toolbar with the seven tools', (h.match(/data-md-tool="/g) || []).length === 7);
  ok('Write · Preview · Side by side, with the chosen one checked', /Write/.test(h) && /Preview/.test(h) && /Side by side/.test(h) && /aria-checked="true"[^>]*data-kit-seg="split"/.test(h));
  ok('the outline lists the headings', (h.match(/data-md-line="/g) || []).length === 2);
  ok('the meter and the unsaved mark', /about [\d,]+ of 32,700 characters/.test(h) && /changes not saved/.test(h) && !/id="x-dirty" hidden/.test(h));
  ok('the text is escaped in the textarea', ED.mdEditorHtml({ text: '</textarea><script>' }).includes('&lt;/textarea&gt;&lt;script&gt;'));
  const over = ED.mdEditorHtml({ text: 'x'.repeat(40), limitBytes: 32 });
  ok('an over-size text shows the refusal in the markup (both modes)', /Too long to save/.test(over) && /40 bytes and the limit is 32/.test(over) && ED.mdEditorHtml({ text: 'x'.repeat(40), limitBytes: 32, pro: true }).includes('40 bytes and the limit is 32'));
}

console.log('\n' + (failed ? '✗' : '✓') + ' test-md-editor: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
